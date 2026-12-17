# 4. Projets, actions et vues

Cas d’usage : UC-05, UC-08, UC-15, UC-16. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Actions en Liste, Kanban, Planning, Calendrier — UC-16 | Vérifié sous Linux (e2e `tranche1.spec.ts`, `kanban-scroll.spec.ts`) |
| Transition bloquée expliquée | Vérifié sous Linux (e2e `tranche1.spec.ts`, `studio.spec.ts`) |
| Tableau de bord (cockpit) — UC-15 | Vérifié sous Linux (e2e `cockpit.spec.ts`, `dashboard.spec.ts`) |
| Formulaires en sections, fiche projet — UC-08 | Vérifié sous Linux (e2e `forms.spec.ts`, `project-form.spec.ts`) |
| Export d’une vue en `.xlsx`, `.ods`, `.csv` — UC-16 | Vérifié sous Linux (e2e `documents-export-vues.spec.ts`) ; ouverture réelle dans Excel et Calc non vérifiée |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Tableau de bord du projet personnalisable (lot U3) | `STATUS.md`, paragraphe sur l’ergonomie : « tableau de bord du projet personnalisable » ; vérifié sous Linux seulement (e2e `ux-personnalisation.spec.ts`) ; **Windows non vérifié** |
| Menu du projet rangé en Piloter, Gouverner et Produire (D-348, remplace la barre d’onglets, ses six familles et le menu « Plus ») ; repères de session entre les vues, aide « Comprendre les champs » | Vérifié sous Linux (e2e `d348-cinq-parties.spec.ts`, essais unitaires `projectNavAdapter`) ; aucun test avec de vraies personnes ; **Windows non vérifié** |

La création d’un projet est décrite au [chapitre 1](01-installer-demarrer.md).

## Le menu du projet

Un projet s’ouvre dans la partie **Projet** de l’application (voir le [chapitre 1](01-installer-demarrer.md#les-cinq-parties-de-lapplication)).
Il n’a plus de barre d’onglets : ses rubriques forment le **menu de gauche**, sous le nom du projet ouvert et le lien
**Changer de projet**. Elles sont rangées en trois familles, dans cet ordre :

| Famille | Ce qu’elle réunit | Rubriques possibles (selon la méthode et les modules du projet) |
|---|---|---|
| **Piloter** | Suivre et décider de la marche du projet. | **Tableau de bord**, **Étapes et jalons** (si la méthode a des étapes), les vues de planning de la méthode (**Planning**…), **Références**, puis **Points d’avancement**, **Impacts et fins réelles**, **Budget**, **Charge**, **Ressources**, **Lissage**, **Temps**, **Marchés et achats**, **Suivi des sprints**, **Analyses**, **Dépendances** |
| **Gouverner** | Le cadre et les instances du projet. | **Fiche projet**, **RAID**, **Registre des décisions**, **Propositions** (quand des propositions attendent), **Parties prenantes**, **Réunions** (la liste des réunions de la méthode, **Registre des réunions**, y est un onglet à côté de « Suivi des réunions »), **Communications**, **Sondages**, **Recette**, et **Historique**, toujours en dernier |
| **Produire** | Le travail et ses livrables. | Les vues de travail de la méthode (**Actions**, **Kanban**, **Calendrier**…), **Documents** et les vues de documents, **Schémas**, **Assistant IA**, **Imports**, **Connecteurs**, **Éléments supprimés** |

Une famille vide n’est pas affichée, et une rubrique n’apparaît que si la méthode du projet la prévoit : un projet de la
**Méthode simple** montre par exemple **Tableau de bord**, **Planning**, **Points d’avancement** et **Dépendances** sous
« Piloter ». Le nom des vues (**Actions**, **Kanban**…) vient de la méthode ; la rubrique **Actions** du texte ci-dessous
est la vue qui liste les actions. Une rubrique ajoutée par une extension suit la famille qu’elle déclare.

**Rubriques montrées d’emblée et bouton « Plus »** (D-370). Pour que le travail de tous les jours tienne dans la fenêtre sans
faire défiler le menu, chaque famille montre d’abord ses rubriques courantes : **Tableau de bord**, **Étapes et jalons**, les
vues de planning ; **Fiche projet**, **RAID**, **Registre des décisions**, **Propositions**, **Réunions** ; toutes les vues de
la méthode (**Actions**, **Kanban**, **Calendrier**…) et **Documents** ; **Suivi des sprints** et les rubriques ajoutées par une
extension. Les autres (**Budget**, **Charge**, **Points d’avancement**, **Références**, **Parties prenantes**, **Historique**,
**Schémas**, **Imports**, **Éléments supprimés**…) sont rangées derrière le bouton **Plus (n)** en bas de leur famille. Il
déplie toute la famille, dans son ordre, et devient **Moins**. Ce choix est gardé sur ce poste. La rubrique affichée reste
toujours visible dans le menu, même quand sa famille est repliée (par exemple après un lien vers **Budget**).

Cliquer une rubrique l’affiche à droite ; la rubrique affichée est marquée dans le menu (elle est annoncée comme « page
actuelle » par les lecteurs d’écran). Si vous avez une saisie commencée et pas enregistrée, l’application demande avant de
changer de rubrique. Les liens qui mènent à une rubrique (une ligne de « Mon travail », un encart du tableau de bord, un
résultat de recherche, une réunion du portefeuille…) ouvrent le projet sur cette rubrique. Dans ce guide, « la rubrique
« Charge » du projet » désigne toujours une entrée de ce menu.

![Un projet ouvert : son menu Piloter, Gouverner, Produire](images/d348-03-projet-menu.webp)

Les **repères de session** vous évitent de repartir de zéro : quand vous rouvrez le même projet dans la même session,
l’application reprend la dernière rubrique ouverte et les options de la vue en cours (recherche, éléments terminés
masqués, tri). Ces repères sont gardés **en mémoire seulement** : ils sont effacés au changement de projet ou de
compte, et ne sont **pas** retrouvés après une fermeture complète de l’application.

## Créer et modifier des actions

Onglet **Actions**, **+ Action** : **Titre**, **Responsable**, **Début**, **Échéance**, **Priorité**, puis **Créer**.
L’action reçoit une référence (A-1). Les autres types (décision, réunion, livrable…) se créent par le bouton **Autre… ▾** placé à côté (Échap ferme le menu).

![Liste des actions](images/03-liste.webp)

Cliquez sur un titre pour ouvrir la fiche, modifier, puis **Enregistrer**. Les champs calculés (par exemple une durée)
s’affichent en lecture seule. Si un champ obligatoire d’une section repliée manque, la section s’ouvre.

Dans la fiche, les boutons de **Statut** restent utilisables pendant une saisie non enregistrée : ils enregistrent
d’abord vos modifications, vérifient à nouveau les conditions, puis changent le statut, sans fermer la fiche. Pendant
cette saisie, les raisons d’un statut refusé sont précédées de « Selon la version enregistrée : ». Un compte qui ne peut pas enregistrer
change le statut de la version enregistrée, et la fiche le dit.

Sur les fiches qui ont des champs de risque ou de budget, le lien **Comprendre les champs** ouvre une aide hors ligne
par-dessus la fiche (votre saisie et le focus sont conservés) : elle nomme le rôle de chaque champ **dans votre
méthode** (probabilité, impact, criticité ; prévu, commandé, payé…), avec les libellés et options réels, puis un
exemple générique de cotation et de seuils — marqué « Exemple », car il ne vaut pas pour toutes les méthodes. La
même aide est accessible depuis l’entrée **Aide** du menu, onglet **Comprendre les champs**.

![Formulaire en sections](images/16-formulaire-sections.webp)

## Sous-éléments et découpage du projet

Un élément peut avoir un **parent** dans le même projet : un lot et ses tâches, une tâche et ses sous-tâches. Le découpage
compte **10 niveaux au plus**, et une boucle (un élément placé sous l'un de ses propres sous-éléments) est refusée avec une
phrase qui le dit. C'est le même élément partout : il garde sa référence, ses champs et sa place dans le Kanban.

**Voir l'arbre.** Dans chaque vue Liste, la bascule **Liste | Arbre** (en haut à droite) affiche les mêmes éléments en
arbre ; la liste reste la vue par défaut et ne change pas. L'arbre montre les colonnes de la liste, le **numéro
hiérarchique** (« 1.2.3 ») et des **cumuls**. La recherche, le masquage des éléments terminés et le filtre sont ceux de la
liste ; un élément retenu garde ses parents visibles, marqués « hors filtre ». Un clic sur un en-tête trie les éléments
d'un même parent entre eux, jamais à travers les niveaux. Le choix « Arbre » est gardé jusqu'à la fermeture du logiciel.

**Au clavier** (lecteur d'écran compris : niveau, position et état « déplié » sont annoncés) :
- **↑ ↓** changent de ligne, **Début** et **Fin** vont à la première et à la dernière ;
- **→** déplie une ligne, puis descend sur son premier sous-élément ; **←** replie, puis remonte au parent ;
- **Entrée** ouvre la fiche ;
- **Alt + Maj + →** « abaisse » la ligne : elle devient sous-élément de la ligne de même niveau juste au-dessus ;
- **Alt + Maj + ←** la « remonte » d'un niveau (même raccourci que Microsoft Project).

Chaque déplacement est annoncé, avec un bouton **Annuler** atteignable au clavier. Si l'élément a été déplacé ailleurs entre
temps, l'annulation ne force rien et dit pourquoi. Pour changer l'ordre de deux frères, utilisez l'ordre des cartes du
Kanban : c'est **le même ordre** (monter une carte dans le Kanban la monte aussi dans l'arbre).

**Dans la fiche**, la section **Découpage** donne le parent (à choisir parmi les éléments du projet, ou « aucun »), la liste
des sous-éléments, et **Ajouter un sous-élément** : saisissez un titre, l'élément est créé sous celui-ci et sa fiche
s'ouvre. Les gestes n'apparaissent que si votre compte a le droit « Changer le parent d'un objet » (ou « Créer un objet »
pour l'ajout) et que le projet est modifiable.

**Cumuls** (calculés à l'affichage, jamais écrits dans les champs) :
- **charge** : somme des sous-éléments, dans l'unité de la méthode ; la valeur propre du parent est rappelée à côté
  quand elle diffère. Sans réglage de la charge dans la méthode, l'arbre le dit et n'affiche pas de cumul de charge ;
- **dates** : début le plus tôt et fin la plus tardive des sous-éléments ; une mention signale des dates propres du
  parent qui ne les couvrent pas ;
- **avancement** : sous-éléments sans enfants terminés, en nombre (et pondéré par la charge si la méthode la suit).
Les éléments annulés et supprimés sont hors des cumuls. Les cumuls portent sur les éléments **que vous voyez** dans la vue.

**Supprimer un parent** est permis : la confirmation dit combien de sous-éléments remontent à la racine. Ils gardent leur
parent, marqué « parent supprimé ou hors de votre vue » ; restaurer le parent les remet à leur place.

**Limites.**
- Le Gantt montre l'arbre (voir « Le Gantt ») ; pas d'arbre dans les exports pour l'instant ; une copie partielle montre l'arbre à plat.
- Équipe : mettez à jour le point de synchronisation d'abord, puis tous les postes, **avant** de créer des sous-éléments ;
  un poste plus ancien refuse ces opérations (« reçue non appliquée ici »).
- Si deux personnes placent en même temps A sous B et B sous A, aucune boucle n'est créée : le second déplacement est
  refusé et signalé ; le poste qui l'a fait garde sa propre disposition jusqu'à ce que vous rechangiez le parent.
  **Aucun conflit n'est présenté** dans la liste des conflits : tant que personne n'agit, ce poste montre un arbre différent
  des autres. Sur ce poste, remettez le parent tel que le montrent les autres postes (deux changements suffisent).
- Si une personne supprime un élément pendant qu'une autre crée un sous-élément sous lui, le sous-élément est gardé sur
  tous les postes, rangé à la racine avec « parent supprimé » ; restaurer le parent le remet à sa place.
- En équipe, le parent d'un élément peut être un élément que votre compte ne lit pas : l'élément est alors rangé à la
  racine (« parent supprimé ou hors de votre vue ») ; l'historique cite la référence du parent.
- La rubrique **Charge** compte encore la charge d'un parent **et** celle de ses sous-éléments (double compte possible).
- L'historique du tableau de bord et le Journal écrivent encore le changement de parent avec un identifiant ; l'historique
  de la fiche l'écrit en clair (« Parent : A-3 → A-7 »).

## Les vues

La même action apparaît, **sous la même référence**, dans toutes les vues. Un élément ouvert dont l’échéance est
passée porte la pastille **En retard** dans la liste, le Kanban et le planning, et le mot « En retard » dans le
calendrier ; le mot est toujours écrit, la couleur ne suffit pas.

- **Kanban** : glissez une carte pour la **ranger où vous voulez**, dans sa colonne ou dans une autre (un trait montre
  où elle ira) ; au clavier, **Alt + flèches** ; **+ Ajouter une carte** au bas de chaque colonne ; un tableau large ou
  haut défile de lui-même près du bord (voir « Ordre des cartes et ajout rapide »). **Les colonnes sont à vous** : vous les
  créez, nommez, déplacez et archivez, quelle que soit la méthode du projet (voir « Les colonnes du tableau sont à vous »).
  **Le tableau est facultatif et ne fait jamais avancer le projet** : ranger une carte ne change ni son étape, ni
  l’avancement, ni le tableau de bord, ni les rappels. Pour changer le statut d’une carte, ouvrez-la (volet « Statut ») ;

![Kanban](images/04-kanban.webp)

- **Planning** : barres de début à échéance, avec une échelle du temps (automatique, par jour, par semaine, par mois) et un regroupement par responsable, étiquette ou colonne ; à l’échelle « par jour », l’en-tête et les colonnes grisent les **jours non travaillés de l’équipe** et la barre d’un élément est **hachurée** aux jours non travaillés de sa personne responsable (voir « Calendrier, Planning, Liste et tableau de bord ») ;

![Planning](images/05-planning.webp)

**Exporter la frise en PDF.** Sur la vue Planning, le bouton **« Exporter la frise en PDF… »** (dans le coin en haut à gauche de la frise, qui reste visible quand on la fait défiler) imprime la frise **telle que vous la voyez** : l'échelle du temps choisie (par jour, par semaine ou par mois), le regroupement (responsable, étiquette, colonne) et le filtre actif. Le PDF est en **A4 paysage** (l'A3 n'est pas offert) : une ligne par élément (numéro, titre, dates de début et de fin) et une barre « █ » sur les jours, semaines ou mois qu'il couvre ; une frise plus large qu'une page est coupée en plusieurs pages dans l'ordre du temps. Les éléments sans date sont listés à la fin, sous « Non planifiés ». Chaque page porte le titre du projet, la date de production et son numéro (« Page 1 / 3 »). La fenêtre dit ce qui sera imprimé avant le clic, vous choisissez l'emplacement du fichier, et un fichier existant n'est remplacé que si vous le confirmez. Le bouton **« Exporter… »** voisin reste l'export de la **vue en tableau** (classeur ou PDF) : les deux ne se remplacent pas. **Limites** : une frise de plus de 400 jours, semaines ou mois est refusée (choisissez une échelle plus large ou filtrez) ; au plus 2 000 éléments ; les éléments dont les dates sont trop éloignées pour être dessinés à l'écran ne sont pas imprimés (la fenêtre le dit) ; la barre ne distingue ni le retard ni les jours non travaillés. L'impression ne modifie rien dans le projet. Vérifié sous Linux (essais `plan-pdf-*`, PDF réel relu par l'e2e `plan-pdf-frise.spec.ts`) ; pas essayé sous Windows ; le regroupement imprimé est vérifié par l'essai d'intégration, pas à l'écran réel.

- **Calendrier** : éléments à leur date, par mois ou par semaine ; « +N autres » ouvre la liste complète du jour. La **Liste** montre aussi les étiquettes.

![Calendrier](images/06-calendrier.webp)

Quand une transition est interdite par la méthode, l’application **explique pourquoi** (par exemple « Le champ
« Décideur » doit être renseigné. ») au lieu de l’appliquer. Ces règles se jouent dans la fiche de la carte, volet « Statut ».

![Transition bloquée expliquée](images/07-transition-bloquee.webp)

### Ordre des cartes et ajout rapide

**Placer une carte.** Dans le Kanban, glissez une carte et lâchez-la entre deux cartes, au-dessus de la première ou en
bas d’une colonne : un trait bleu terminé par deux carrés montre l’endroit. Lâchée dans sa propre colonne, la carte
change de place ; lâchée dans une autre, elle est **rangée dans cette colonne, à la place choisie, sans changer d’étape**.
Lâchée à sa place, elle ne bouge pas et rien n’est écrit. L’ordre est gardé quand vous fermez puis rouvrez l’application. Il est propre au Kanban : la
Liste, le Planning et le Calendrier gardent leur tri (par colonne choisie, par référence, par date). Une carte créée
arrive toujours **en bas**.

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
(volet « Statut ») : un passage que la méthode ne prévoit pas est refusé avec « Le passage de « … » à « … » n’est pas prévu par les statuts du type. » ; un passage bloqué par une condition garde ses explications (« Le champ
« Responsable » doit être renseigné. ») ; quand la méthode permet de passer outre, **Exception justifiée…** demande un motif,
tracée dans l’historique ; un passage qui demande un commentaire ouvre, dans le volet « Statut », un champ « Commentaire pour « … » » à remplir puis à valider par **Confirmer**.

**Les droits.** Changer la place d’une carte est une écriture du groupe « Objets » (« Changer la place d’une carte ») :
le rôle Contributeur l’a ; le rôle Valideur change l’étape par la fiche mais ne range ni ne réordonne les cartes ;
l’Observateur et un compte à lecture partielle ne les déplacent pas. Un projet clôturé, archivé ou une copie reçue est en lecture seule (aucune carte glissable, aucun
ajout).

**Ce qui n’est pas essayé.** Windows (le glisser natif n’y a jamais été mesuré), une vraie personne devant l’écran,
un lecteur d’écran, un écran tactile, de grands tableaux (des centaines de cartes), et deux postes réels (la
synchronisation de l’ordre n’a été essayée qu’avec deux postes simulés dans un seul processus). Deux postes qui
déplacent **la même carte** en même temps ne se mettent pas d’accord tout de suite : un déplacement suivant de cette
carte les remet d’accord.

### Les colonnes du tableau sont à vous

Le tableau Kanban est un **outil de rangement, facultatif**. Sur tous les projets, quelle que soit leur méthode, vous
**créez, renommez, déplacez et archivez** les colonnes comme vous voulez, pour ce projet seulement et pour toutes les
personnes qui y travaillent. Sur un tableau dont les cartes ont des statuts, **les colonnes qui portent le nom d’un statut
suivent ce statut** (paragraphe suivant) ; une colonne que vous ajoutez ne fait que ranger : une carte déposée dans une colonne
libre ne change ni son statut, ni l’avancement du projet. Au-dessus des colonnes, une ligne « Vos colonnes : à votre idée. » le
rappelle, avec un bouton **Pourquoi ?** et le **Menu du tableau** (voir « Menus du tableau et de la colonne »).

**Le statut suit la colonne, sauf si le chef de projet choisit « Non ».** Dès la création du projet, déposer une carte dans la
colonne « Terminée » la passe au statut « Terminé » : l’avancement, le tableau de bord et les rappels suivent. Aucune question
n’est posée. La ligne du tableau dit le mode (« Déplacer une carte change son statut ») ; **Changer…** permet de choisir
**Non, le tableau reste un rangement** pour tout le projet, et la fenêtre dit quelles cartes reviendraient dans la colonne où
elles sont rangées. Un compte qui ne règle pas le projet ne voit pas « Changer… » ; la ligne lui dit le mode.

Avec **Oui**, les **colonnes de départ** (celles qui portent le nom d’un statut de la méthode, créées avec le projet ou à la
mise à jour) suivent ce statut : une carte s’y affiche dans la colonne de son statut, et la **déposer** (ou **Alt + ←/→**) dans
la colonne d’un autre statut **change son statut**, exactement comme le volet **Statut** de la fiche — mêmes droits, mêmes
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

**Limites du choix.** Aucune colonne ne suit un statut quand les colonnes ont été créées par **Commencer avec les statuts de
la méthode**, quand le tableau avait déjà ses propres colonnes avant que les colonnes deviennent libres, ou pour un statut
ajouté par une nouvelle version de la méthode : le « Pourquoi ? » le dit, et aucune question n’est posée. **En équipe**,
mettez **tous les postes et le point à jour avant de répondre « Oui »** : un poste plus ancien ignore le choix et garde un
tableau de rangement (les statuts changés depuis un poste à jour lui arrivent quand même) ; un espace mis à jour ne se rouvre
plus avec une version plus ancienne, et une version plus ancienne refuse tout fichier de projet fabriqué par cette version, que
le projet porte ce choix ou non.

**Changer le statut d’une carte.** Ouvrez la carte (clic ou Entrée), puis le volet **Statut** de la fiche : un bouton par statut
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
dans le dossier `files/backup/auto/` de l’espace) ; pour revenir en arrière, restaurez-la (voir « Restaurer » dans le
chapitre sur l’espace et la sauvegarde). Un espace mis à jour ne se rouvre plus avec une version plus ancienne.

**Lecture limitée et copie reçue.** Un compte dont la lecture est limitée (à un type, à des objets ou par une règle
« seulement mes éléments ») et une copie partielle voient un **repli en lecture seule** : les cartes à étapes rangées par
étape (colonnes d’après les étapes de la méthode, sans réglage), les autres dans une colonne « Cartes », aucune commande de
colonne, et une phrase qui le dit : l’organisation du chef de projet ne leur est pas montrée. Un projet clôturé ou archivé est
en lecture seule : aucun réglage, aucune carte déplaçable.

**Les droits.** Ranger une carte est une écriture du groupe « Objets » (rôle Contributeur) ; régler les colonnes est une
configuration du projet (groupe « Projets » : Responsable de projet et administrateur, pas le Contributeur) ; le Valideur
change l’étape par la fiche sans ranger ni régler.

**Limites.** La colonne d’une carte ne se voit que sur le tableau (ni la Liste, ni le Planning, ni le Calendrier, ni la fiche).
**En équipe, tous les postes doivent être à jour, et synchronisés au même point, avant de créer un projet ou de toucher aux
colonnes d’un projet à étapes** : une opération de colonne reçue par un poste pas encore mis à jour est refusée chez lui et ne
lui est pas rejouée ensuite, et une carte créée ou changée d’étape sur un poste avant sa mise à jour peut apparaître dans la
première colonne chez un autre jusqu’à ce qu’elle soit rangée de nouveau. Deux postes qui renomment **la même colonne** en même
temps ne se mettent pas d’accord tout de suite : une écriture suivante de cette colonne les remet d’accord. Créer une colonne
ou ranger une carte après un changement de méthode empêche d’**annuler** ce changement de méthode d’un clic.

**Ce qui n’est pas essayé.** Windows (le glisser natif n’y a jamais été mesuré), une vraie personne devant le tableau, un
lecteur d’écran, **la mise à jour d’un espace réel** (elle n’a été jouée que sur des espaces d’essai construits par les
versions précédentes), deux PC réels (seulement des postes simulés dans un seul processus), de grands tableaux (des
centaines de cartes, plus de 30 colonnes).

### Menus du tableau et de la colonne

Le tableau a deux menus, atteignables au clavier (Tab jusqu’au bouton, Entrée ou ↓ pour l’ouvrir, ↑ ↓ Début Fin pour circuler,
Échap pour fermer, le focus revient au bouton) et à la souris. Une entrée n’apparaît que si votre compte peut faire ce qu’elle
fait ; un menu sans entrée n’est pas affiché. **« Filtrer » et « Exporter » ne sont pas dans ces menus** : ils restent dans la
barre du tableau et celle de la vue.

- **Menu de la colonne** (bouton **Menu ▾** dans l’en-tête de chaque colonne) : **Renommer la colonne** (vous pouvez aussi cliquer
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
- **Menu du tableau** (ligne « Vos colonnes : à votre idée. ») : **Colonnes…**, **Tout replier sauf la première** et **Tout déplier** (voir « Replier, insérer, déplacer et glisser une colonne » ;
  ces deux entrées restent offertes même quand le projet est clos, archivé ou une copie reçue : elles n’écrivent rien), **Étiquettes…** (créer, renommer, recolorer et
  retirer les étiquettes du projet sans passer par une carte ; pour en poser une, ouvrez les étiquettes depuis une carte),
  **Choisir des cartes** (voir « Copier une carte, choisir plusieurs cartes » ; absent d’un projet clôturé ou archivé, d’une copie reçue et d’un
  compte qui ne peut rien faire sur plusieurs cartes), **Modèles de carte…** (voir « Coller des lignes, modèles de carte » ; absente d’un projet clôturé ou archivé,
  d’une copie reçue et d’un compte qui ne lit pas tout le projet), **Automatisations…** (les boutons du tableau, voir « Boutons de carte et de tableau » ; offerte aussi en lecture seule, absente d’une copie reçue et d’un compte qui ne lit pas les boutons), **Règles automatiques…** (les règles « Quand… alors… », voir « Règles automatiques » ; la mention « (en pause) » s’ajoute quand les automatisations sont en pause ; offerte aussi en lecture seule, absente d’une copie reçue et d’un compte qui ne lit pas les règles), **Éléments archivés (N)…** (le panneau des cartes archivées, voir « Archiver une carte » ; absent d’un projet clôturé ou archivé, d’une
  copie reçue et d’un compte qui ne lit pas l’archive), **Historique du projet** (ouvre la rubrique Historique), **Clôturer le projet…** ou **Rouvrir le projet…**.

**Clôturer et rouvrir depuis le tableau.** Ces deux entrées ouvrent **les mêmes fenêtres que la fiche du projet**, avec les
mêmes règles : le bilan de clôture est obligatoire, toutes les étapes doivent être passées, les prérequis de la méthode doivent
être remplis (sinon la fenêtre le dit et propose « Voir les contrôles »), et la réouverture demande un motif. Le libellé dit
« le projet » parce que clôturer ferme tout le projet, pas seulement le tableau. Déplacer, cocher ou ajouter une carte ne clôture
jamais rien, et aucun menu ne change l’étape, l’avancement, le tableau de bord ni les rappels. Un projet archivé n’offre ni l’une
ni l’autre, et l’écran le dit.

**Limites.** Il n’y a aucune entrée « bientôt » : une entrée absente n’existe pas, ou votre compte ne peut pas la faire. Le repli, l’insertion, le déplacement et le glisser des colonnes
sont décrits dans la section suivante, le tri et la copie d’une colonne dans « Trier et copier une colonne ». La **copie d’une carte** se fait depuis sa fiche ou depuis « Choisir des cartes » (voir « Copier une carte, choisir plusieurs cartes »). Le menu et la fenêtre ouverts ne sont prouvés que sous Linux, au clavier par essais automatiques ; aucun
lecteur d’écran ni Windows n’a été essayé.

### Replier, insérer, déplacer et glisser une colonne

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
  Le repli est offert **même en lecture seule** (projet clos ou archivé, copie reçue, compte sans droit de ranger).
- Les colonnes dépliées gardent leur largeur ; la bande est plus étroite qu’une colonne. Sans colonne repliée, la mise en page est exactement celle d’avant.

**Insérer une colonne.** **Ajouter une colonne à gauche…** ou **à droite…** (menu de la colonne) demande le nom, puis place la nouvelle colonne juste à côté de celle du menu,
et non plus seulement à la fin du tableau. Un tableau compte **30 colonnes au plus, archivées comprises**. Une colonne archivée garde sa place et compte dans le calcul : une colonne placée entre deux colonnes
visibles peut se retrouver d’un côté ou de l’autre d’une colonne archivée qui se trouve entre elles ; à la restauration, l’archivée réapparaît à sa place, à côté.

**Déplacer et glisser.** Une colonne se déplace de trois façons, toutes équivalentes : **glisser son en-tête** (le curseur devient une main ; un trait vertical montre
où elle ira), **Déplacer à gauche** / **Déplacer à droite** (menu de la colonne ; absents au bord du tableau),
ou **Alt + Maj + flèche gauche ou droite** quand l’en-tête a le focus (Tab y arrive ; la touche est ignorée dans un champ de saisie ou pendant un renommage ; Alt + flèches
seules restent aux cartes). Le focus reste sur l’en-tête déplacée et une phrase annonce sa place (« Colonne « En cours » : 2e sur 5 »). Les boutons **Monter** et **Descendre** de la
fenêtre « Colonnes… » calculent leur place de la même façon. Glisser une colonne n’est jamais lu comme le glisser d’une carte, et inversement.
**Ces gestes demandent le droit de ranger les colonnes** : sans lui, ou en lecture seule, l’en-tête n’est pas une prise et aucune de ces entrées n’est proposée.

**La colonne des cartes nouvelles ne bouge pas sans que vous le sachiez.** Les cartes qui n’ont pas de colonne (créées depuis une fiche, un import, une réunion) arrivent dans la
**première colonne**, sauf si vous avez choisi une autre colonne pour elles. Quand la première colonne **change** (vous en ajoutez une à sa gauche, vous glissez ou déplacez une autre colonne
en tête, ou vous déplacez la première ailleurs) et que vous n’avez encore rien choisi, l’application **garde comme colonne des cartes nouvelles celle qui était première**, range ses cartes qui n’avaient
pas de colonne, et le dit en une phrase (« « À faire » reste la colonne des cartes nouvelles : aucune carte n’a changé de colonne. »). Si vous aviez déjà choisi une colonne, rien n’est touché.
Ce réglage s’écrit **avant** le déplacement, en plusieurs écritures (deux appels au réglage, puis le déplacement) : si le déplacement échoue, la colonne gardée reste celle des cartes nouvelles
(un choix explicite, dit à l’écran) et aucune carte n’a bougé. En équipe, **tous les postes doivent être à jour d’abord** : un poste qui ne rejoue que le déplacement, sans le réglage,
verrait les cartes sans colonne changer de colonne tant que les deux écritures ne sont pas arrivées ensemble.

### Trier et copier une colonne

Deux gestes du menu de la colonne. Comme le reste du tableau, ils ne changent **ni l’étape d’une carte, ni l’avancement, ni le tableau de bord, ni les rappels, ni la clôture, ni un seul nombre du projet** :
le tableau reste facultatif et ne fait jamais avancer le projet.

**Trier…** ouvre une fenêtre à quatre choix : **Par titre**, **Par échéance** (la plus proche d’abord ; les cartes sans échéance restent à la fin), **Par date de création, la plus récente d’abord**
et **Par date de création, la plus ancienne d’abord**. À égalité, la carte dont le numéro de référence est le plus petit passe d’abord. L’échéance est la date « échéance » de la carte, sinon sa date ; le choix
est inactif, avec sa raison, quand aucune carte de la colonne n’en a. Les accents et les majuscules sont ignorés, et « Tâche 2 » vient avant « Tâche 10 ».

- **Trier range vraiment les cartes** : la colonne se met dans l’ordre choisi et y reste, sur tous les postes ; ce n’est pas un affichage. Vous pouvez ensuite **glisser une carte à la main** : elle reste où vous la mettez.
- **« Annuler »** est proposé juste après, dans un message (« Colonne « À faire » triée par titre. Annuler ») qui reste affiché jusqu’à ce que vous le fermiez ou changiez de projet, et qui s’atteint au clavier.
  Annuler rétablit **l’ordre relatif d’avant** pour les cartes qui sont encore dans la colonne ; les autres (archivées, supprimées ou déplacées depuis) **ne sont pas remises**, et la phrase le dit.
  Une carte qui n’avait pas de rang d’ordre en reçoit un à l’annulation : l’absence de rang ne se rétablit pas.
- **Le filtre est ignoré** : toutes les cartes de la colonne sont triées, même celles qu’il masque (la fenêtre le dit quand un filtre est actif). **Les cartes archivées ne sont pas déplacées.**
- Si la colonne est **déjà dans cet ordre**, rien n’est écrit et l’écran le dit.
- Tout ou rien : si une seule carte de la colonne n’est pas modifiable par votre compte, **aucune** n’est triée. Un compte qui ne lit pas le tableau n’a pas l’entrée, et le Journal du tableau ne cite jamais un titre ni un
  nombre de cartes (« Colonne « À faire » triée par titre »).
- Une colonne d’une seule carte n’a pas d’entrée « Trier… » ; on ne trie pas plus de 500 cartes à la fois. Une **colonne repliée** n’a pas de menu : dépliez-la d’abord.
- En équipe, **deux postes qui trient la même colonne en même temps** peuvent finir avec deux ordres différents (comme deux déplacements simultanés de la même carte) : le dernier tri synchronisé gagne, relancez le tri si besoin.

**Copier la colonne…** demande le **nom** de la copie (« Copie de … » est proposé, 60 signes au plus) et offre deux choix :

- **Seulement la colonne** (proposé d’abord) : une colonne neuve se place **juste à droite** de l’originale, avec sa **limite de cartes**, sans aucune carte. Elle n’est ni archivée ni la colonne des cartes nouvelles.
- **La colonne avec ses cartes** : après la colonne, les cartes sont copiées **une par une**, dans l’ordre de la colonne, **exactement comme « Copier la carte »** (voir « Copier une carte, choisir plusieurs cartes » : titre, champs saisis,
  étiquettes et cases décochées ; pas de commentaires, de pièces jointes ni de marque « Terminé »). Les mêmes bornes s’appliquent : **25 cartes au plus** (au-delà, le choix est inactif et la raison est dite). **Ce n’est pas tout ou rien** :
  si une copie échoue au milieu, les cartes déjà copiées restent et la phrase le dit ; **la copie des cartes ne s’annule pas d’un geste**. Les cartes archivées ne sont pas copiées, le filtre est ignoré.
- Une colonne archivée ne se copie pas (restaurez-la d’abord). Un tableau compte 30 colonnes au plus, archivées comprises : à 30, l’entrée n’est plus offerte. La copie demande le même droit que d’ajouter une colonne.
  Une colonne ne se copie pas vers un autre tableau ni un autre projet.
- Le Journal garde une ligne (« Colonne « À faire » copiée sous le nom « Copie de À faire » »), sans nombre de cartes ni titre.

En équipe, **tous les postes doivent être à jour d’abord** : un poste pas encore à jour refuse ces opérations et ne les rejoue pas ensuite.

### Étiquettes, filtres et limite de cartes

Trois aides du **tableau Kanban**, pensées pour une personne seule qui suit ses cartes : des étiquettes colorées, un filtre
pour ne voir qu’une partie des cartes, et une limite de cartes par colonne. Elles se règlent sans quitter le tableau.

**Étiquettes.** Sur chaque carte, le bouton **Étiquettes** ouvre la fenêtre « A-3 — Étiquettes » : on y **pose** ou on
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
  celles dont le responsable porte exactement votre nom (le nom du compte choisi en équipe, sinon le nom de session de ce poste) ;
  la case n'est proposée que si ce nom est connu ;
- l'**échéance**, par plages : « Sans échéance », « En retard », « Aujourd’hui », « Dans les 7 jours » (aujourd'hui et les six jours
  suivants), « Cette semaine » (du lundi au dimanche) et « Ce mois-ci » (du premier au dernier jour du mois en cours) ;
- les cartes **terminées** : « Masquer les cartes terminées » ou « Seulement les terminées » (l'un exclut l'autre), proposés quand
  le tableau porte la case « Terminé » ; la Liste, le Calendrier et le Planning ne montrent pas cette case, et la fenêtre le dit.

Plusieurs critères se combinent par **ET** (« étiquette Urgent **et** personne Marie ») ; plusieurs cases d'un même critère par
**OU** (« Urgent **ou** Client », « Sans échéance **ou** Aujourd'hui »). **Le filtre ne change aucune de vos données** : il cache
seulement des cartes sur cet écran, il n'est ni écrit dans l'historique ni envoyé, et il n'entre dans aucun nombre ni aucun rappel
du projet. Tant qu'il est actif, un bandeau dit « 4 cartes masquées par le filtre · Effacer » (« éléments » hors du Kanban), et
l'en-tête d'une colonne écrit « 2 sur 5 » ; les colonnes vides restent affichées. Un compte qui ne lit pas toutes les cartes ne
compte que celles qu'il lit.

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
import, une réunion, la synchronisation d’un autre poste ; l’en-tête dit alors l’état après coup. Deux chemins de l’ajout rapide
échappent aussi à la confirmation : un type de carte à champ obligatoire (fiche complète) et une colonne autre que la première (la
carte est d’abord créée dans la colonne qui reçoit les cartes nouvelles, qui peut dépasser sa propre limite le temps du geste). La limite se règle par
colonne ; renommer ou déplacer une colonne ne la change pas ; **archiver une colonne garde sa limite** (elle ne compte plus rien tant que la colonne est
archivée, et revient avec elle). Les cartes archivées ne comptent pas dans la limite. Les cartes cochées
« Terminé » ne comptent pas dans la limite. La limite est un réglage du **projet**, pas de la méthode : la méthode
« Kanban : flux continu » garde son champ « limite d’en-cours » tel quel, qui n’est pas lu.

**Les droits.** Lire les étiquettes, en créer et les poser relèvent du groupe « Objets » (le rôle Contributeur le peut) ;
**renommer, recolorer et retirer** une étiquette, et **régler une limite**, relèvent du groupe « Projets » (Responsable de
projet et administrateur). Un compte dont la lecture est limitée (à un type, à des objets, ou par une règle « seulement mes
éléments ») **ne voit ni étiquettes ni limites** : le tableau le dit en une phrase (« Les étiquettes de ce projet ne vous
sont pas montrées. »). Un projet clôturé ou archivé reste lisible (pastilles, limites) sans aucune commande ; une copie reçue
n’a pas de vue Kanban.

**Ce qui n’est pas essayé.** Windows, une vraie personne devant l’écran, un lecteur d’écran, une personne daltonienne (les
contrastes sont calculés, jamais vus), un écran tactile, de grands tableaux (des centaines de cartes, 30 étiquettes, des
dizaines de colonnes), deux PC réels (la synchronisation n’a été essayée qu’avec deux postes simulés dans un seul processus ; deux
postes qui posent et enlèvent **la même** étiquette, ou règlent **la même** limite, en même temps ne se mettent pas d’accord tout de
suite : une écriture suivante les remet d’accord), et **les deux migrations de données** (étiquettes, limites), ainsi que la
sauvegarde restaurée, **jamais jouées sur un espace réel**, seulement sur des espaces d’essai. En équipe, **tous les postes
doivent être à jour avant d’employer les étiquettes ou les limites**, et un espace migré ne se rouvre pas avec une version plus
ancienne.

### Commentaires et pièces jointes d’une carte

Dans la fiche d’une carte, deux blocs gardent ce qu’il faut savoir : des **commentaires** et des **pièces jointes**. Sur la carte
du tableau, un mot dit combien il y en a : « 3 commentaires », « 2 pièces jointes » (rien quand il n’y en a pas).

**Commentaires.** Écrivez dans « Votre commentaire », puis **Publier** (ou Ctrl + Entrée). Un commentaire est du **texte simple** de
2 000 signes au plus, 500 par carte : les retours à la ligne sont gardés, aucune mise en forme n’est lue, et une adresse écrite
n’est pas cliquable (l’application n’ouvre aucun site). **Seul l’auteur** modifie ou supprime son commentaire (« Modifier »,
« Supprimer ») ; il n’y a pas de modération, un administrateur ne supprime pas le commentaire d’un autre. Supprimer demande une
confirmation sur place : le commentaire disparaît de la carte et laisse la ligne « Commentaire supprimé par … le … ». **Le texte
d’avant et celui d’après se lisent à la page Journal** (« Texte avant », « Texte après »). **Ce que la suppression n’efface pas** :
le texte reste dans le Journal, dans le journal des opérations du point de synchronisation et celui des postes, dans le dossier de
récupération d’un poste qui y a versé un travail refusé, et dans les sauvegardes et exports faits avant. Écrire un commentaire ne
change pas la carte : sa date de dernière modification et sa version restent celles d’avant, et une collègue qui commente ne fait
pas échouer l’enregistrement de votre fiche ouverte. Le **Contributeur** et le **Responsable de projet** commentent ; le Valideur,
l’Observateur et une personne qui ne lit qu’une partie du projet lisent sans écrire. **Limite de l’espace d’une personne seule** :
l’auteur est le profil de cette installation ; après une réinstallation, sur un nouveau PC ou avec une sauvegarde restaurée
ailleurs, vous ne pouvez plus modifier ni supprimer vos anciens commentaires (ils restent lisibles). Un commentaire tapé mais pas
publié est perdu quand on ferme la fiche. L’ordre du fil suit l’horloge de l’ordinateur de chaque auteur, pas l’ordre d’arrivée.

**Pièces jointes.** **Ajouter un fichier…** copie le fichier choisi dans le dossier de l’espace (l’original n’est pas touché) :
**128 Mo au plus** par fichier, **20 fichiers au plus** par carte. **Ouvrir** lance le fichier dans le programme de votre poste ;
**Retirer** (avec confirmation sur place) l’enlève de la carte et des autres postes, avec une trace dans l’historique, mais **ne
supprime pas l’octet** : le contenu reste dans le stockage de chaque poste, **sans nettoyage automatique** ; le point de
synchronisation, lui, le balaie après un délai (168 heures par défaut) quand plus rien ne s’y rapporte. Une personne seule qui
retire un fichier sensible doit donc savoir que son contenu reste dans le dossier de l’espace de ce poste. **Un programme n’est jamais ajouté ni ouvert** (fichiers .exe, .bat, scripts,
raccourcis…). Mais un fichier **à macros** (.docm, .xlsm, .pptm) joint par un autre membre **s’ouvre sans l’avertissement** que
l’application donne pour une version de document : « jamais un programme ouvert » ne dit pas « pièce inoffensive ». Une réunion et
un document n’ont pas de pièces jointes de carte : la réunion garde les siennes dans l’onglet « Tenue », le document ses versions
dans la rubrique « Documents ». Un fichier modifié sur votre poste depuis son ajout le dit ; **les autres postes gardent la version
jointe**. Il n’y a pas de « Voir » dans l’application pour une pièce de carte (prévu plus tard) : seulement « Ouvrir ».

**Ce que ces deux blocs ne font pas.** Les compteurs ne se voient **que sur le tableau** (ni la Liste, ni le Planning, ni le
Calendrier, ni l’export des vues) ; le texte des commentaires n’est pas dans la recherche du tableau ; pas de réponse à un
commentaire, pas de « @nom », pas de rappel ni de notification.

**Ce qui n’est pas essayé.** Windows (chemins de 260 signes, ouverture dans un programme), un vrai fichier Word, Excel ou
PowerPoint, un lecteur d’écran, deux PC réels, un fichier de 128 Mo transporté par le point (seul un fichier creux de cette taille
est joint sur un poste), un compte d’équipe réel devant l’écran (les droits sont essayés par l’API). **Deux postes qui modifient le
même commentaire en même temps ne se mettent pas d’accord tout de suite** : l’un garde la version de l’autre jusqu’à la prochaine
écriture de ce commentaire. Les deux fonctions s’ajoutent par une **migration de données à sens unique** : un espace migré ne se
rouvre pas avec une version plus ancienne, et en équipe **tous les postes doivent être à jour** avant d’y écrire des commentaires
ou d’y joindre des fichiers.

**Mentionner une personne.** Dans « Votre commentaire » (et en modifiant un commentaire), tapez **@** : une liste propose les
personnes de l’écran (les comptes actifs de l’équipe, ou votre nom hors équipe, complétés par la liste des personnes). Elle se
resserre à mesure que vous tapez ; **flèches haut et bas** pour choisir, **Entrée** (ou Tab) pour écrire le nom, **Échap** pour fermer
la liste sans fermer la fiche ; Ctrl + Entrée publie toujours. Le choix écrit **« @Nom » en clair** dans le texte : le commentaire
reste du texte simple, rien d’autre n’est gardé, la limite de 2 000 signes ne change pas. À l’affichage, une mention reconnue est
**en gras et soulignée** (ce n’est ni un lien ni une mise en forme). Une mention ne compte que si le nom suit « @ » **exactement**
(même casse, mêmes accents) ou si c’est une autre écriture confirmée de la personne dans la liste des personnes ; « @ » au milieu
d’une adresse (« lucie@exemple.fr ») n’est pas une mention ; un nom inconnu, ou porté par deux personnes, n’est pas reconnu : rien
n’est deviné. La personne mentionnée la retrouve dans **« Pour vous »**, dans le panneau du bouton « Rappels » (voir « Pour vous »
plus bas). **Limites** : la mention n’est pas gardée à part, elle est relue dans le texte avec les noms d’aujourd’hui — un compte
renommé perd ses mentions passées et un compte créé plus tard sous le même nom en hérite (dans la période affichée) ; une personne
mentionnée qui ne lit pas la carte ne reçoit rien. La liste ne s’ouvre que dans les écrans des projets (pas dans le Studio).

### Listes à cocher d'une carte

Une **action** (une carte qui suit un type d'action) peut porter **plusieurs listes à cocher** : par exemple « Avant la réunion » et « Après la réunion ». Dans la fiche, le bloc **Liste à cocher** montre chaque liste avec son titre, son compteur (« 2/5 ») et ses cases ; en bas, un champ « Nom de la nouvelle liste » et le bouton **Créer la liste** (100 signes au plus). Une carte porte **20 listes** au plus et **200 cases en tout**.

- **Une liste** se renomme (bouton **Renommer**, Entrée enregistre, Échap annule), se monte, se descend et se retire. **Retirer une liste retire aussi ses cases** : une confirmation dit combien. Leur texte reste lisible dans le Journal.
- **Une case** se coche, se renomme, se monte, se descend et se retire, **dans sa liste** : il n'y a pas de glisser d'une liste à l'autre (retirez la case, puis recréez-la dans l'autre liste).
- **Les cartes qui avaient déjà des cases** les retrouvent dans une liste nommée « Liste à cocher », que vous pouvez renommer ou retirer. Une première case ajoutée à une carte sans liste crée cette liste.
- **Le tableau.** La carte du tableau affiche **« Cases 2/5 »** (toutes les listes additionnées) quand elle a au moins une case, rien sinon. C'est un **repère** : cocher toutes les cases **ne termine pas la carte** et ne change ni son étape, ni la marque « Terminé », ni le cockpit, le tableau de bord, le portefeuille ou les rappels (le Kanban ne fait jamais avancer le projet). Un compte qui ne lit pas les listes ne voit pas le repère.
- **Copier une carte** reprend **les listes avec leur titre et leurs cases, décochées**, dans le même ordre. Un **modèle de carte**, lui, garde les cases **à la suite, dans une seule liste « Liste à cocher »** : les titres de listes ne sont pas gardés.
- **Droits.** Un compte à droits partiels ne coche pas (règle de sécurité inchangée). Une carte supprimée garde ses listes en lecture seule ; restaurée, elle les retrouve.
- **Ce qui change dans le Journal.** Chaque geste (case ajoutée, cochée, renommée, déplacée, retirée ; liste ajoutée, renommée, déplacée, retirée) a son libellé. **Le résumé ne cite plus le texte de la case ni le titre de la liste** : il dit « Case cochée sur A-4 » ; le texte avant et après est dans le détail de l'événement. Les événements écrits avant cette version gardent leur ancienne phrase (rien n'est jamais purgé).
- **Deux postes.** Deux personnes qui posent deux titres pour la même liste en même temps : **la dernière écriture, par l'heure du geste, l'emporte** partout. (Cocher et décocher la même case, ou renommer la même case, en même temps sur deux postes garde le comportement d'avant : chaque poste applique les gestes dans son ordre d'arrivée, un nouveau geste les remet d'accord.) Si deux postes ajoutent en même temps la première case à une carte sans liste, une seule liste est créée. Si l'on retire une liste pendant que l'autre y ajoute une case, l'ajout est refusé chez le poste qui reçoit.
- **Mise à jour.** L'ajout des listes est une **migration à sens unique** : en équipe, **tous les postes doivent être à jour** avant d'employer les listes (un poste plus ancien refuse ces opérations et le dit). **Les fichiers de projet déjà déposés ou donnés** avant la mise à jour sont refusés et doivent être refaits. Une sauvegarde d'avant la mise à jour se restaure puis migre.

### Responsable et échéance d'une case

Sous chaque case de la fiche, deux champs facultatifs : **Responsable** (un nom, comme pour une carte : la liste des personnes de l'équipe est proposée, une saisie libre reste permise) et **Pour le** (une date, **sans heure**). Ils s'enregistrent **quand vous quittez le champ** : il n'y a pas de bouton par case, et une erreur (date qui n'existe pas, nom trop long) est dite en français sous la liste. Dans un champ de date, Tab passe d'un morceau de la date au suivant : quittez le champ pour enregistrer.

- **« En retard ».** Une case **non cochée** dont la date est passée affiche **En retard**, écrit en mots (jamais la couleur seule). Une case cochée garde sa date, sans « En retard ». Le jour même n'est pas en retard. Le calcul se fait sur votre poste avec la date du jour : le serveur ne connaît pas « aujourd'hui ».
- **Sur le tableau.** La carte affiche **« 1 case en retard »** (« 2 cases en retard »…) à côté de « Cases 2/5 », sauf si la carte est marquée « Terminé ». C'est un repère : **les rappels du projet, le cockpit et le tableau de bord ne changent pas**. Les échéances des cases n'entrent **pas** (encore) dans le centre de rappels du Kanban : le propriétaire a demandé qu'elles y entrent plus tard, à part (décision D-112).
- **Deux postes.** Deux personnes qui changent le responsable ou la date de la même case en même temps : **la dernière écriture l'emporte**, partout (les deux valeurs d'une même écriture vont ensemble : si l'une change la date et l'autre le responsable, la dernière écriture garde son responsable **et** sa date). Elle est choisie par l'heure du geste.
- **Journal.** « Responsable de case changé sur A-4 », « Échéance de case changée sur A-4 » : le résumé **ne cite ni le nom ni la date** ; l'ancienne et la nouvelle valeur sont dans le détail de l'événement.
- **Mise à jour.** Ces champs s'ajoutent par une **migration à sens unique** (comme les listes) : tous les postes à jour avant de s'en servir, fichiers de projet déjà déposés à refaire.

### Créer une carte depuis une case

Sur une case, le bouton **Créer une carte** (visible si votre compte peut créer une carte et noter la carte sur la case) ouvre une fenêtre qui dit : **le titre** de la carte (le texte de la case, tel quel), **la colonne** où elle sera rangée (juste sous la carte d'origine, dans son tableau), l'**échéance** et le **responsable** repris quand le type de carte a ces champs (sinon la fenêtre le dit), et que **les trois gestes se suivent l'un après l'autre : s'il en échoue un, les précédents restent faits** et la phrase le dit. Il n'y a pas d'« Annuler » après coup.

- **Ce qui est repris.** Le texte de la case (titre), son responsable et son échéance. **Rien d'autre** : ni étiquette, ni commentaire, ni autre case.
- **La case** n'est ni retirée ni cochée : elle affiche **« Carte créée : A-12 »** et un bouton **Ouvrir**. Elle ne peut pas être convertie deux fois. Si votre compte ne lit pas la carte créée, ou si elle est supprimée, la case dit seulement « Carte créée », sans référence ni bouton ; restaurée, la référence revient.
- **Les nombres du projet.** La carte créée compte **comme toute carte neuve** : +1 carte. Si l'échéance reprise est passée et que le type a une échéance de tâche, c'est **+1 retard au cockpit** (la fenêtre le dit avant de créer) ; pour une carte de tableau sans échéance de tâche, elle entre dans « Cartes du tableau » des rappels. Aucun autre nombre ne bouge.
- **Deux postes.** Deux personnes qui créent une carte depuis la même case en même temps : **deux cartes peuvent exister** ; la case ne garde **qu'une** référence (la même partout). Rangez ou archivez l'autre carte.
- **Limites.** Pas de case retirée à la conversion (refusée ici pour ne rien perdre), pas de glisser de la case sur le tableau.

### Description d'une carte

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

**Modifier le texte avec ses marques.** Ce bouton de la barre remplace l'éditeur par une zone de texte simple, où l'on voit et écrit les marques elles-mêmes, avec sa barre et le bouton **Voir la mise en forme**. Utile au clavier, avec un lecteur d'écran, ou pour coller un texte déjà préparé. Le même bouton ramène à l'éditeur. **Passer de l'un à l'autre ne change rien au texte.**

- **Rien d'exécutable.** Ni image, ni HTML : une balise écrite (`<b>x</b>`) s'affiche telle quelle.
- **Une marque non fermée reste du texte** (`**ouvert`, `++ouvert`). Les marques ne s'imbriquent pas. `C++` et `i++` restent du texte : `++` ne souligne que s'il entoure un passage, sans lettre ni chiffre collé devant ou derrière.
- **Pas d'échappement.** Un texte tapé comme `**a**`, `++a++` ou `- a` en début de ligne **redeviendra** du gras, du souligné ou une puce à la prochaine ouverture de la fiche. Deux passages mis en forme collés l'un à l'autre, sans espace, peuvent se relire autrement : séparez-les d'une espace. Le texte d'un lien ne peut pas contenir de crochet fermant `]`.
- **Les marques ne sont pas retirées** : elles restent visibles dans le fichier du projet, dans les exports de la Liste et dans les documents produits, où **un lien n'est pas cliquable** (on y lit le texte entre crochets, suivi de l'adresse entre parenthèses). Un texte reçu d'un autre poste ou importé s'affiche avec la même mise en forme.
- **Export.** Une description qui commence par `- ` ou par `++` reçoit une apostrophe en CSV (protection contre les formules des tableurs). En classeur et en PDF, une cellule est coupée à 32 767 signes alors que la description peut en compter 100 000.
- **Recherche.** La description d'une carte est cherchée **sans ses marques**, dans la recherche globale comme dans le filtre du tableau : l'extrait montre le texte sans `**` ni `++`, d'un lien seulement son texte ; un mot coupé par une marque (`**ré**union`, gras sur « ré ») se trouve sous « réunion » ; **l'adresse d'un lien ne se cherche pas** (cherchez son texte). Le nom, le code et la description d'un projet sont cherchés tels qu'ils sont écrits. *(FINITIONS-D280, demande EDITEUR-D4.)*
- **Export anonymisé.** Un nom entièrement souligné ou porté par un lien est remplacé comme ailleurs. **Limites connues** : un nom coupé par une marque (`++Jean++ Dupont`) n'est pas reconnu, et l'adresse de courriel d'un lien `mailto:` reste en clair. Relisez l'export avant de le transmettre.
- **Tous les types de carte** qui ont un champ « description » (méthodes fournies : tableau libre, hybride, flux, finance…) reçoivent l'éditeur. Un texte déjà écrit avec `- `, `*`, `#`, `++…++` ou `[…](https://…)` s'y affichera mis en forme.
- La carte du tableau affiche « Description » quand le champ n'est pas vide.

### La case « Terminé » d’une carte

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
- **Qui peut cocher.** Le Contributeur, le Responsable de projet et l’administrateur (c’est le droit de placer une carte). Ni le
  Valideur, ni l’Observateur, ni un compte à lecture partielle. Un projet clôturé, archivé ou supprimé est en lecture seule : le mot
  « Terminée » reste, la case disparaît.
- **La trace.** Chaque geste est écrit au Journal avec la personne, l’heure, l’ancien et le nouvel état (« A-3 : case « Terminé »
  cochée (non → oui) »). La date affichée sur la carte est celle du geste ; le nom de la personne est au Journal.

**Ce que la case ne fait pas.** Ni la **Liste**, ni le **Planning**, ni le **Calendrier** ne la montrent : elle ne se voit que sur le
tableau et dans la fiche. Un **import** ou un **connecteur** ne coche jamais une carte. Un compte dont la lecture est limitée (à un
type, à des objets ou par une règle « seulement mes éléments ») ne voit pas la marque, ni le compteur, ni le critère. Deux postes qui
cochent et décochent **la même carte** en même temps ne se mettent pas d’accord tout de suite : l’un peut garder l’état de l’autre
jusqu’à la prochaine écriture de cette carte. Une carte supprimée puis restaurée garde sa case. Cette fonction s’ajoute par une
**migration de données à sens unique** : un espace migré ne se rouvre pas avec une version plus ancienne, et en équipe **tous les
postes doivent être à jour** avant d’utiliser la case.

**Ce qui n’est pas essayé.** Windows, une vraie personne devant l’écran, un lecteur d’écran (les annonces et le nom de la case),
une personne daltonienne, un écran tactile, deux PC réels (la synchronisation n’a été essayée qu’avec deux postes simulés dans un
seul processus) et la migration sur un espace réel (elle n’est jouée que sur des espaces construits par les essais).

### Archiver une carte

**Archiver** range une carte **hors du tableau et des autres vues** (Liste, Calendrier, Planning), sans rien retirer du projet : la
carte reste dans le projet, et on peut toujours la **restaurer**. Il n’y a pas de suppression définitive. La phrase de l’écran : « Archiver une
carte la range hors du tableau et des autres vues ; elle reste dans le projet et ne change ni son avancement ni ses rappels. Pour la
retirer du projet, utilisez Supprimer. »

- **Où.** Un bouton **Archiver** (texte visible) à la fin de chaque carte du tableau, après « Étiquettes » dans l’ordre de tabulation, et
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
  « Rien n’est archivé sur ce tableau. » ; la lecture en cours ou en échec est dite par une phrase ; sans le droit de restaurer, ou dans un
  projet en lecture seule, le bouton est absent et la raison est écrite. Après une restauration, le focus passe à la ligne suivante, sinon au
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
- **Les rappels des cartes du tableau.** Une carte archivée ne rappelle plus ; restaurée, elle rappelle de nouveau. L’archive n’est lue que si
  votre compte a le droit de la lire ; sinon rien ne change pour lui.
- **Qui peut quoi.** Archiver et restaurer relèvent du droit d’écrire sur les cartes : l’administrateur, le Responsable de projet et le
  Contributeur le peuvent, pas le Valideur ni l’Observateur. Une liste de cartes est refusée **en entier** si une seule ne peut pas être
  modifiée par votre compte. Un compte **qui ne lit pas l’archive** (lecture partielle) n’a ni bouton, ni panneau, ni mention : il voit les cartes
  qu’il lit déjà, archivées ou non, comme avant ; en équipe, le poste d’un compte à lecture partielle ne reçoit aucune ligne d’archive ni aucun
  événement d’archive. Une copie reçue, un projet clôturé, archivé ou supprimé est en lecture seule.
- **En équipe.** L’archive est répliquée entre les postes. Une migration de l’espace est nécessaire (comme pour les colonnes libres) : elle
  est à sens unique, un espace migré ne se rouvre plus avec une version plus ancienne ; **tous les postes doivent être à jour avant d’archiver**
  (un poste pas à jour refuse l’archivage et ne le rejoue pas ensuite). Le dernier qui écrit l’emporte sur la même carte. Archiver une carte déjà
  archivée, ou restaurer une carte non archivée, ne fait rien.

**Limites.** Le reclassement d’une carte archivée par l’API (`items.reorder`) n’est pas refusé : l’écran ne l’offre pas. Les tableaux d’un projet partagent
l’archive d’une carte (toutes les vues Kanban du projet la masquent). **Pas essayé** : Windows, une vraie personne devant l’écran, un lecteur
d’écran, deux PC réels, de grands tableaux (centaines de cartes).

### Archiver une colonne, tout archiver, tout déplacer, la colonne des cartes nouvelles

Quatre gestes du **menu de la colonne** (bouton **Menu ▾**), tous au clavier comme à la souris. Ils rangent ; **aucun ne change une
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
- **Qui peut quoi.** Archiver, restaurer une colonne et choisir la colonne des cartes nouvelles sont des réglages du projet : l’administrateur et le
  Responsable de projet. « Archiver toutes les cartes » et « Déplacer toutes les cartes » demandent le droit d’écrire sur **chaque** carte de la
  colonne (une seule carte interdite refuse tout, rien n’est écrit). Un compte à lecture partielle, une copie reçue, un projet clôturé, archivé ou
  supprimé n’ont aucune de ces entrées : un compte à lecture partielle ne voit ni le nom, ni le nombre de cartes d’une colonne archivée, ni la mention
  « archivée », et son poste ne reçoit aucune ligne d’archive.
- **En équipe.** Tout est répliqué entre les postes ; deux migrations de l’espace sont nécessaires (à sens unique : un espace migré ne se rouvre plus avec
  une version plus ancienne) et **tous les postes doivent être à jour avant d’archiver une colonne**. Une opération reçue qui désigne une carte ou
  une colonne d’un autre projet est refusée **en entier**, rien n’est appliqué. Si, pendant le réglage de la colonne des cartes nouvelles, un autre
  poste crée une carte sans colonne, elle suit la nouvelle colonne chez tous les postes. Un poste ancien qui retirait encore une colonne la retire
  avec son archive et son réglage, puis tout converge.

**Limites.** Une carte rangée dans une colonne archivée est masquée dans la Liste, le Calendrier et le Planning dès qu’**un** tableau Kanban du
projet a archivé cette colonne. Un compte qui ne lit pas l’archive mais lit le tableau voit encore les colonnes archivées (le droit de lire
l’archive est celui de lire le tableau, sauf règle sur mesure). Le contrôle du droit d’écrire sur 500 cartes d’un coup n’a pas été mesuré en équipe.
**Pas essayé** : Windows, une vraie personne devant l’écran, un lecteur d’écran, deux PC réels, de grands tableaux (centaines de cartes).

### Copier une carte, choisir plusieurs cartes

**Copier la carte** crée une **carte neuve** à partir d’une carte du tableau ; **Choisir des cartes** permet d’agir sur plusieurs cartes d’un coup. Ni l’un ni
l’autre ne change l’étape d’une carte, l’avancement, le tableau de bord ni la clôture : le tableau ne fait jamais avancer le projet.

**Copier la carte depuis sa fiche.** La section **Réutiliser cette carte** de la fiche (une carte supprimée, une copie reçue, un projet clôturé ou archivé
et un compte qui ne peut pas créer de carte n’ont pas cette section ; une carte archivée y lit « restaurez-la d’abord pour la copier »). La phrase de
l’écran : « Copier la carte reprend le titre, tous les champs saisis, les étiquettes et les listes à cocher avec leur titre (cases décochées, sans responsable ni échéance). Elle ne reprend ni les
commentaires, ni les pièces jointes, ni la marque « Terminé ». La carte d’origine ne change pas. Les dates sont reprises : changez-les si
besoin. » Pour un type à étapes, elle ajoute : « La nouvelle carte commence à l’étape de départ. »

- **Ce qui est repris.** Le titre **tel quel** (sans « Copie de »), les champs saisis (pas les champs calculés), les étiquettes et les listes à
  cocher (titres compris, cases décochées). **Ce qui ne l’est pas** : commentaires, pièces jointes, marque « Terminé », archive, historique. La carte nouvelle **ne garde aucun lien**
  avec l’original ; son numéro de référence est le suivant du projet.
- **Où elle arrive.** Juste **sous son original**, dans le premier tableau du projet qui contient le type de la carte (la fiche ne sait pas de quel
  tableau elle a été ouverte : avec deux tableaux pour le même type, c’est le premier). Sans tableau lisible par votre compte, elle n’est pas rangée
  et la phrase le dit. Si la colonne est à sa limite de cartes, **une fenêtre le dit avant d’écrire** : copier quand même, ou annuler ; jamais un refus.
- **Le résultat.** Un message annoncé aux lecteurs d’écran, qui reste jusqu’à ce que vous le fermiez : **« Carte copiée : A-14 »** avec le bouton
  **Ouvrir la copie** (la fiche de la nouvelle carte remplace celle-ci, le focus va au titre). Le bouton « Copier la carte » est inactif tant que la fiche a des
  modifications non enregistrées (« Enregistrez d’abord la carte : la copie reprend l’état enregistré. »).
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
  À zéro carte, les actions restent là mais sont inactives et la barre dit « Choisissez au moins une carte. » ; une action dont votre compte n’a pas le droit est absente.
- **Le choix suit l’affichage.** Une carte que le filtre masque, ou qui est archivée ou supprimée par un autre poste, sort du choix et une phrase le dit
  (« 2 cartes ne sont plus affichées : elles ne sont plus choisies. ») : une action ne s’applique jamais à une carte que vous ne voyez pas.
- **Déplacer vers…** Une colonne d’arrivée (jamais une colonne archivée) ; les cartes arrivent **à la fin**, dans l’ordre du tableau, et gardent leur étape. La limite de la colonne
  d’arrivée est dite dans la fenêtre, jamais un refus. **Étiqueter…** : **une** étiquette du projet, **Poser** ou **Enlever** sur toutes les cartes choisies ; au plus 10 étiquettes
  par carte (sinon rien n’est posé, et c’est dit). **Archiver** : comme pour une carte, les cartes se retrouvent dans « Éléments archivés ».
- **Tout ou rien, et Annuler.** Ces trois actions sont une seule opération : si une carte ne peut pas être modifiée par votre compte, **aucune** ne l’est. Un message **« … · Annuler »**
  reste affiché (même après « Terminer ») : Annuler remet les cartes à leur place d’avant, ôte ou repose l’étiquette **seulement sur les cartes qui ont réellement changé**, ou restaure
  les cartes archivées. L’annulation d’un déplacement est refusée en entier si, entre-temps, une colonne d’origine a été archivée.
- **Copier** crée les cartes **une par une** (25 au plus à la fois), chacune sous son original, avec **une seule fenêtre** de confirmation si une ou plusieurs colonnes dépasseraient leur limite.
  Le résultat est dit (« 12 cartes copiées sur 12. » ou « 7 cartes copiées sur 12 : la carte A-8 n’a pas pu être copiée (…) ; les suivantes ne sont pas faites. ») et il n’y a **pas d’Annuler** :
  pour retirer des copies, choisissez-les puis Archiver. Une copie masquée par le filtre actif est dite. Après une action, le choix est vidé, le mode reste ouvert et le focus va à **Terminer**.
- **Qui peut quoi.** Les mêmes droits que pour déplacer, étiqueter, archiver et créer une carte : le droit est contrôlé **carte par carte**. Un compte à **lecture partielle** ne
  choisit que les cartes qu’il lit ; un compte qui ne lit pas les étiquettes n’a pas « Étiqueter… » ; une copie reçue, un projet clôturé, archivé ou supprimé n’ont pas le mode.
  Les lignes du Journal (« A-12 déplacée dans « Fini » », « A-12 posée… ») sont rattachées à la carte et ne citent jamais un titre : un compte qui ne lit pas la carte ne les voit pas.
- **En équipe.** Déplacer et étiqueter plusieurs cartes sont des opérations rejouées sur les autres postes ; **tous les postes doivent être à jour avant de les employer** (un poste pas à jour refuse
  l’opération et ne la rejoue pas ensuite). Une opération reçue qui désigne une carte ou une colonne d’un autre projet est refusée en entier. Ces actions ne demandent aucune migration de l’espace (les modèles de carte, eux, en demandent une : voir la section suivante).

**Limites.** La copie ne reprend pas les commentaires ni les pièces jointes et ne garde aucun lien avec l’original ; elle n’offre ni destination, ni titre modifiable, ni choix de ce qui est repris
(écarts avec les outils de tableau habituels, à trancher par le propriétaire). Une seule étiquette à la fois. Pas de choix par plage ni de « Supprimer », « Terminé » ou changement d’étape groupés.
Un compte à écriture limitée à une carte précise ne peut pas déplacer ni étiqueter plusieurs cartes (le droit est celui du projet, puis contrôlé carte par carte). **Pas essayé** : Windows, une vraie
personne devant l’écran, un lecteur d’écran, deux PC réels, de grands tableaux.

### Coller des lignes, modèles de carte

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

- **Enregistrer.** Dans la fiche d’une carte, section **Réutiliser cette carte**, **Garder comme modèle de carte** : une petite fenêtre demande **le nom du modèle** (le titre de la future carte, prérempli avec le titre de la carte).
  Le modèle reprend l’état **enregistré** de la carte (le bouton est inactif tant que la fiche a des modifications non enregistrées). Les champs calculés ne sont pas repris ; les commentaires, pièces jointes et la marque « Terminé » non plus.
  Si votre compte ne peut pas lire les étiquettes ou la liste à cocher, le modèle est enregistré sans elles et la phrase le dit.
- **Créer une carte depuis un modèle.** Menu de la colonne, **Ajouter une carte depuis un modèle…** (offerte seulement s’il existe un modèle utilisable dont le type est dans ce tableau, et à qui peut créer et ranger une carte) :
  un choix du modèle (type, nombre de cases, étiquettes) et un **titre prérempli et modifiable**. La carte arrive **en bas de la colonne**, à l’étape de départ de son type ; **les champs du modèle sont repris, dates comprises**
  (une carte créée avec une échéance passée compte donc comme en retard, comme pour une copie : changez la date dans la fiche si besoin). Les cases arrivent dans l’ordre, décochées. Chaque étiquette est retrouvée par son **nom exact** :
  une étiquette renommée ou retirée depuis n’est **pas posée** et la phrase la nomme (« Cette étiquette n’existe plus et n’a pas été posée : « Urgent ». »). La limite de la colonne est dite dans la fenêtre, jamais un refus.
- **La liste.** Menu du tableau, **Modèles de carte…** : les modèles du projet, **Archiver**, puis la section **Modèles archivés** avec **Restaurer**. Un modèle **ne se modifie pas** : « Un modèle de carte ne se modifie pas : enregistrez-en un nouveau,
  puis archivez l’ancien. » Il n’existe **aucune suppression définitive**. Un modèle archivé n’est plus proposé pour créer une carte. Un modèle illisible est signalé et ne peut pas servir.
- **Les bornes.** 50 modèles actifs par projet, un titre de 500 signes, 200 cases de 500 signes, 10 étiquettes de 40 signes ; un dépassement refuse l’enregistrement en entier et le dit.
- **Qui peut quoi.** Enregistrer, archiver et restaurer demandent le droit de **créer une carte de ce type** (administrateur, Responsable de projet et Contributeur : oui ; Valideur et Observateur : non). Lire les modèles demande de **lire tout le projet** :
  un compte à lecture partielle ne voit ni le nom ni le nombre des modèles, n’a aucune des entrées de menu et son poste ne reçoit même pas leurs lignes. L’écran ne propose les commandes qu’à un compte dont le droit est acquis pour tous les types
  (un compte limité à un type peut appeler l’opération pour son type, mais l’écran ne la propose pas).
- **Le Journal.** Une ligne par modèle enregistré, archivé ou restauré (« Modèle de carte enregistré »), **sans nom, sans titre, sans nombre**.
- **Le fichier du projet, la sauvegarde.** Les modèles font partie des informations du projet : ils sont dans le **fichier du projet** (signé) donné ou rendu, dans la sauvegarde et dans le projet supprimé puis restauré. Un fichier fabriqué
  **avant** cette fonction n’est plus applicable (l’application le refuse avec la phrase habituelle) ; un fichier dont une ligne de modèle désigne un modèle absent ou un autre projet est refusé **en entier**. Les textes d’un fichier
  fabriqué à la main ne sont pas tous contrôlés à l’entrée : l’application les nettoie et les borne à la lecture (un modèle dont les champs sont illisibles ou trop gros est marqué « illisible » et ne sert pas).
- **En équipe.** Les modèles ajoutent trois tables à l’espace : **tous les postes doivent être à jour avant de les employer**, et un espace ainsi migré ne se rouvre plus avec une version plus ancienne de l’application.
  Deux postes qui archivent le même modèle en même temps ne se refusent rien : la date et l’auteur enregistrés sont ceux du geste le plus récent (l’écran ne les montre pas).
- **Ce qui ne change pas.** Ni l’étape, ni l’avancement, ni le tableau de bord, ni les rappels, ni la clôture : enregistrer, archiver et restaurer un modèle ne change **aucun nombre** du projet ; créer une carte depuis un modèle ajoute **une carte**, comme l’ajout rapide.

**Limites.** Un modèle n’est pas partagé entre projets ni modifiable sur place ; la création d’une carte depuis un modèle n’est pas atomique (la carte existe même si une étiquette ou une case échoue, et la phrase le dit) ;
le collage n’a pas été essayé avec le vrai presse-papiers du système (l’essai le simule) ; **pas essayé** : Windows, une vraie personne devant l’écran, un lecteur d’écran, deux PC réels, de grands tableaux, une migration sur un espace réel.

### Copier un tableau et garder des modèles de tableau

Le menu du tableau (« Menu du tableau ▾ ») offre, pour un **tableau libre** (un projet de la méthode « Tableau libre »), deux entrées :
« Copier le tableau… » et « Garder comme modèle de tableau… ». Elles ne sont offertes qu’à une personne qui lit tout le projet et qui peut
créer un projet ; un projet clos ou archivé se copie aussi (c’est une lecture : le projet d’origine n’est pas modifié). Un projet qui suit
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

**Garder comme modèle de tableau.** Le modèle garde les colonnes et leurs limites, les étiquettes, les modèles de carte et, si vous le
demandez, jusqu’à 50 cartes d’exemple. Il est à vous (à votre compte, sur cet ordinateur), jamais au projet : il ne part pas avec le fichier
du projet ni vers un autre ordinateur. Il est dans la sauvegarde de l’espace et revient avec sa restauration ; **il disparaît si cet
ordinateur rejoint une équipe**, et les modèles gardés en espace individuel ne suivent pas le premier compte d’équipe. Un autre compte ne
voit pas vos modèles. Garder un modèle n’écrit rien dans le projet ni dans son Journal.

**Créer à partir d’un modèle ou d’un tableau.** Sur la page « Projets », « Créer à partir d’un modèle ou d’un tableau… » ouvre une
fenêtre : « Mes modèles » (les vôtres, avec « Archiver » ; « Archivés » replié, avec « Restaurer » — un modèle ne se supprime jamais),
trois **modèles fournis** volontairement neutres (« Suivi simple » : À faire, En cours, Fait ; « Idées à trier » : Idées, À étudier,
Retenues ; « Cinq jours » : Lundi à Vendredi), qu’on ne modifie pas et qu’on peut garder comme les siens, et le choix d’un tableau
existant à copier. Le tableau créé suit la même suite que la copie : mêmes limites, même arrêt possible.

### Boutons de carte et de tableau

*Lot T11a (« intégré (Linux) » au mieux, jamais « vérifié » : rien vu par une personne, rien sous Windows). Les points « liste fermée de gestes », « 20 cartes au plus », « aperçu et Appliquer », « pause par projet », « rien ne tourne application fermée » sont des réponses du propriétaire (D-112) ; le reste (droit de créer un bouton, annulation, archivage par l’aperçu) est une recommandation d’ORCH, réversible, non confirmée.*

Un **bouton** enchaîne quelques gestes que vous feriez à la main, en un seul appui. Il agit **seulement quand vous l’appuyez, sur ce poste, application ouverte** : rien ne se fait application fermée, rien ne se fait sur un autre poste, et aucun bouton ne tourne seul. Les gestes portent votre nom dans le Journal (« Bouton utilisé » avant, « Bilan du bouton » après).

- **Les gestes (liste fermée, choisis dans un menu, jamais un script).** Déplacer la carte dans une colonne ; cocher « Terminé » ou décocher ; poser ou retirer une étiquette (par son nom exact) ; mettre l’échéance à « dans N jours de travail » (N de 0 à 365 ; aujourd’hui n’est pas compté, 0 donne aujourd’hui tel quel ; les jours sont ceux de la personne nommée responsable de la carte, sinon ceux de l’équipe ; l’aperçu et le message qui suit disent d’où viennent les jours, et « tombe un jour non travaillé » quand la date n’en est pas un, sans jamais la déplacer ; si votre compte ne lit pas les jours de cette personne (compte limité : la carte d’une autre personne) ou s’ils ne se lisent pas, l’échéance n’est pas posée, le reste du bouton se fait et la phrase le dit ; au contraire des rappels, l’équipe ne sert pas de repli) ou la retirer ; mettre le responsable (moi, personne, ou une personne nommée) ; archiver la carte ; ajouter un commentaire de texte fixe (2 000 signes au plus, refusé et jamais coupé). Un bouton fait **10 gestes au plus** ; un tableau porte **30 boutons actifs au plus**.
- **Ce qu’un bouton ne fait jamais.** Changer le statut d’une carte, clôturer ou rouvrir le projet, supprimer, toucher un autre projet, changer un nombre du projet (avancement, retards, tableau de bord, portefeuille, rappels du projet). **Il ne s’applique jamais à une carte qui suit les étapes de la méthode** : l’aperçu la range dans « pas touchées » avec la raison. Le Kanban ne fait jamais avancer le projet.
- **Un bouton de carte** se trouve dans la **fiche de la carte**, section « Boutons » : « Appuyer » l’applique tout de suite, puis un message reste affiché avec « Annuler ». Un bouton qui **archive** passe par l’aperçu (« Appliquer » vaut confirmation). Rien de nouveau sur la carte du tableau (les colonnes gardent leurs 154 px).
- **Un bouton de tableau** agit sur « les cartes d’une colonne », « les cartes terminées d’une colonne », ou crée une carte neuve depuis un modèle de carte dans une colonne. Il se trouve dans la fenêtre **Automatisations…** (menu du tableau, une entrée de plus, après Modèles de carte…). « Appuyer » montre d’abord l’**aperçu** (« 7 cartes seront modifiées : … ; 2 cartes ne seront pas touchées : … ») et attend **Appliquer** ou **Ne rien faire**. **20 cartes au plus** sont touchées d’un seul appui ; les autres sont dites et restent pour un second appui.
- **Annuler.** Juste après l’appui, le message propose « Annuler » ; la fenêtre garde « Annuler cette exécution » pour les exécutions récentes. L’annulation remet les valeurs d’avant, carte par carte, **seulement si la carte est encore dans l’état que le bouton a laissé** : une carte déplacée à la main depuis n’est pas touchée et la phrase le dit. Une carte créée par un bouton s’annule en l’**archivant** (rien n’est supprimé). **Un commentaire ajouté ne s’annule pas tout seul** : il se retire à la main, par son auteur.
- **Pause.** L’interrupteur « Mettre les automatisations en pause » du projet arrête les exécutions automatiques des lots suivants (échéance qui se répète, cartes qui se répètent : pas encore là) ; **un bouton reste utilisable**, puisque c’est vous qui l’appuyez. Chaque bouton a aussi sa « Mise en pause » (le bouton « Mettre en pause »). Un bouton retiré est **mis de côté**, jamais supprimé.
- **Qui peut quoi.** Créer, modifier, mettre de côté ou mettre en pause un bouton : le droit de régler le tableau. Appuyer : il faut pouvoir faire soi-même **chacun** des gestes du bouton ; sinon il est grisé avec « Ce bouton fait aussi : … — que votre compte ne peut pas faire », jamais appliqué à moitié. Un droit « selon l’élément » compte comme « non ». Un compte à lecture limitée ne voit ni la section ni l’entrée.
- **Plantage.** Une exécution est d’abord notée « démarrée », puis les gestes, puis le bilan. Si l’application plante entre les deux, la ligne reste **« Interrompue »** : « Reprendre » ou « Laisser », seulement pour la personne et le poste qui l’ont démarrée ; ailleurs, « En cours chez un autre poste », sans action. Jamais une exécution relancée en silence. Un échec au milieu laisse une exécution notée « en partie » et la phrase le dit.
- **Projet prêté, clos, archivé.** Les boutons se lisent ; rien ne s’appuie. Sur un projet prêté depuis ce poste, l’appui suit la confirmation de prêt habituelle, et s’arrête au premier refus au lieu de le répéter.
- **Deux postes.** Chez un second poste, vous recevez les lignes et les écritures ordinaires du bouton, comme toute écriture ; **le second poste n’exécute rien**. Deux postes qui pressent le même bouton en même temps font deux exécutions (deux appuis). Le dernier qui écrit l’emporte pour le nom d’un bouton et ses gestes.
- **Limites.** Le Journal montre les gestes d’un bouton comme vos gestes, entre « Bouton utilisé » et « Bilan du bouton » (pas d’étiquette « par le bouton » sur chaque ligne). Un bouton n’est pas repris par une copie de tableau ou de projet. Pas de condition, pas de calcul, pas de « quand… alors… » (c’est une tranche à part).

### L'échéance qui se répète

*Lot T11b (« intégré (Linux) » au mieux, jamais « vérifié » : rien vu par une personne, rien sous Windows). Le fonctionnement décrit ici est la réponse du propriétaire (D-112, modifiée) : l'occurrence terminée est rangée telle quelle et une seule carte propre reste sur le tableau. Le reste (cadences, jour d'ancrage, saut des périodes passées) est une recommandation d'ORCH, réversible, non confirmée.*

Une carte dont l'échéance **revient** (une réunion mensuelle, un rapport hebdomadaire) se règle dans sa **fiche**, section « Échéance qui se répète » : cochez **« Répéter l'échéance »** après avoir choisi la cadence : choisissez « tous les N jours, jours de travail, semaines ou mois ». La carte doit être sans étapes, dans un tableau, et avoir une échéance : la répétition part de cette date. Pour les mois, le **jour du mois** de l'échéance est gardé (le 31 janvier + 1 mois donne le 28 ou le 29 février, puis le 31 mars). **La façon de compter se choisit à la création** : « tous les N jours, semaines ou mois » compte en jours du calendrier ; « **tous les N jours de travail** » compte les jours de travail de la personne responsable de la carte suivante (celle de la carte, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe, et pour un projet emprunté les jours portés par le prêt : la date suivante vient N jours de travail après l'échéance précédente ; le début de la carte garde son écart en jours du calendrier avec l'échéance, et peut donc tomber un jour non travaillé. Une répétition réglée avant cette mise à jour garde sa façon de compter. **« Changer la façon de compter… »** (bouton de la section, absent sans le droit de régler la carte) la change à partir d'aujourd'hui : l'échéance de la carte ne bouge pas, et la prochaine avance (« Terminé ») compte avec la nouvelle façon depuis elle. Un compte qui ne lit pas les jours de la personne de la carte peut changer la façon de compter, mais l'échéance n'avance pas depuis son compte, et le message le dit. Le Journal note chaque changement, sans date. Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition en jours de travail ou de changer sa façon de compter (guide « Comptes et équipe »).

- **Ce qui se passe quand vous cochez « Terminé »** (depuis le tableau, sur ce poste, application ouverte). L'**occurrence du mois est rangée telle quelle** (ses commentaires, ses cases cochées, ses informations : elle reste consultable et restaurable, comme une carte archivée ; **rien n'est supprimé**). **Une seule carte propre** la remplace sur le tableau : même titre, mêmes étiquettes et mêmes champs, **l'échéance suivante** (et le début, avec le même écart), **aucun commentaire**, **cases décochées**. Elle se range juste sous l'occurrence, dans la même colonne. Un message reste affiché : « Occurrence rangée telle quelle. Échéance avancée au 10/12/2026. » avec **« Annuler »**.
- **Le calcul part de l'ancienne échéance**, pas du jour où vous cochez. Si la carte était en retard de plusieurs périodes, l'échéance saute jusqu'à la première date qui n'est pas passée, et le message le dit (« 3 périodes passées ont été sautées »).
- **Quand la date suivante tombe un jour non travaillé** (de la personne responsable de la carte créée, sinon de l'équipe), le message le dit (« Cette date tombe un jour non travaillé (jours de Claire) : elle n'est pas déplacée. ») ; la date n'est jamais déplacée, et rien n'est dit si elle tombe un jour travaillé ou si ces jours ne se lisent pas depuis votre compte.
- **« Mois précédents »** (« Occurrences précédentes » pour les jours et les semaines), dans la fiche de la carte propre, ouvre les occurrences rangées **en lecture** : échéance, commentaires, cases. Pour en reprendre une sur le tableau, restaurez-la depuis les cartes archivées du tableau (ou « Annuler » juste après l'avance).
- **« Annuler »** remet l'occurrence rangée sur le tableau, range la carte propre à son tour (archivée, jamais supprimée) et remet la répétition sur l'occurrence. « Annuler » défait l'**avance**, pas votre geste : la carte reste cochée « Terminé ». Une occurrence plus ancienne ne s'annule pas tant qu'une plus récente existe (la phrase le dit, rien n'est écrit).
- **Cocher deux fois la même échéance n'avance qu'une fois.** Une exécution est d'abord notée, puis la carte propre est créée, puis l'occurrence est rangée, puis le bilan est écrit. Si l'application plante entre les deux, la ligne reste « Interrompue » dans la fenêtre « Automatisations… » : jamais une seconde carte créée en silence. Si la carte propre n'a pas pu être entièrement recopiée (étiquettes, cases), **l'occurrence reste sur le tableau** et le message vous dit de la ranger à la main.
- **Ce qui n'avance rien** (la carte reste cochée « Terminé » comme d'habitude, le message dit pourquoi) : le projet ou la répétition est en **pause** ; la répétition est mise de côté ; votre compte ne peut pas créer la carte suivante et ranger l'occurrence ; la carte n'a plus d'échéance valide ; le projet est prêté sans confirmation, clos ou archivé, ou reçu en lecture seule.
- **Qui peut quoi.** Régler la répétition d'une carte : le droit de modifier cette carte. Un compte à lecture limitée ne voit ni la section ni les occurrences.
- **Deux postes.** Chez un second poste, vous recevez les écritures ordinaires (la carte propre, l'occurrence rangée) et la ligne d'exécution ; **il ne recalcule ni n'exécute rien**. S'il coche la même échéance **après** avoir reçu l'avance, c'est refusé. Si deux postes la cochent **en même temps**, avant de s'être reçus, chacun peut avoir créé sa carte propre : les tables convergent sur une seule avance (le plus petit nom l'emporte partout), mais la carte propre de l'autre poste reste une carte ordinaire du tableau, à ranger à la main.
- **Limites.** L'avance se fait quand on coche « Terminé » **depuis le tableau** (pas depuis la Liste, le Calendrier ou le Planning) ; rien ne se fait application fermée ; pas de « tous les lundis et jeudis », pas d'heure. Un type de carte qui a une échéance de tâche (rôle « échéance ») reste lu par les rappels du projet : l'occurrence rangée y compte comme avant, la carte propre est une carte de plus. L'avance ne change jamais l'étape d'une carte ni l'avancement du projet. Les répétitions ne sont pas reprises par une copie de tableau ou de projet.

### L'échéance qui se répète sur une action à statuts

*Chantier BAO-18, étape A (« intégré (Linux) » au mieux, jamais « vérifié » : rien vu par une personne, rien sous Windows). Le fonctionnement décrit ici suit la réponse du propriétaire (D-259) : l'action suivante est une vraie action du projet, l'action terminée reste visible avec son historique, rien n'est créé sans le geste d'une personne. Le reste (le bouton « Créer l'action suivante », « Annuler » vers la corbeille) est une proposition du chantier, réversible, non confirmée.*

La section précédente dit que la carte doit être sans étapes ; **une action qui suit des statuts** (« À faire », « Fait »…) a désormais, elle aussi, une section « Échéance qui se répète » dans sa **fiche**, à condition que son type soit dans un tableau et ait au moins un statut **terminé**. Le réglage est le même que pour une carte : « Répéter l'échéance », tous les N jours, jours de travail, semaines ou mois, pause, « Changer la façon de compter… ». Un type sans statut terminé est refusé : « Ce type n'a pas de statut terminé : son échéance ne se répète pas. »

- **Ce qui se passe quand vous passez l'action à un statut terminé** depuis sa fiche (volet « Statut », sur ce poste, application ouverte) : **l'action suivante est créée** par votre écran. Elle a le même titre, les mêmes informations, les mêmes étiquettes et la même liste à cocher (cases décochées), **l'échéance suivante** (calculée comme pour une carte, à partir de l'ancienne échéance), **aucun commentaire**, et le **statut de départ** de la méthode. Elle se range juste sous l'action terminée dans le tableau. Un message dit « Action suivante créée : A-5, échéance le 10/04/2026, au statut de départ. L’action terminée reste telle quelle. » avec **« Annuler »**.
- **Une sous-tâche garde son élément parent** : l'action suivante a le même parent que l'action terminée (vue Arbre). Si ce parent a été supprimé entre-temps, l'action suivante est créée sans parent, à la racine, et le message le dit. *(FINITIONS-D280, demande BAO-18-D4.)*
- **Ce que l'action suivante ne reprend pas** : l'**étape** (elle prend l'étape courante du projet, comme toute action créée), les **pièces jointes**, les **dépendances** et les **commentaires**. Ajoutez-les à la main si vous en avez besoin.
- **L'action terminée reste telle quelle** : son statut, ses commentaires, ses cases cochées, son historique. Elle n'est **ni archivée ni changée**, et compte comme terminée dans l'avancement. **L'action suivante compte comme une action du projet** : avancement, retards, rappels, tableau de bord, portefeuille. Le logiciel ne change le statut d'aucune action.
- **Une action terminée ailleurs que dans la fiche (tableau de réunion, proposition acceptée…)**, ou sur un autre poste, ou par un import, ne crée rien toute seule : à l'ouverture de sa fiche, la section propose **« Créer l'action suivante »**, tant que cette échéance n'a pas avancé ni été réclamée par une création interrompue (voir « Automatisations… »).
- **« Annuler »** juste après la création remet la répétition sur l'action terminée et met l'action suivante **à la corbeille du projet** (restaurable), **seulement si elle n'a pas été modifiée depuis sa création** (titre, informations ou statut ; un commentaire, une étiquette, une case cochée ou un déplacement sur le tableau ne comptent pas comme une modification) ; sinon elle reste en place et le message le dit. Après une annulation, la même échéance n'avance plus : changez l'échéance de l'action terminée pour en créer une autre.
- **La même échéance n'avance qu'une fois**, même depuis deux postes. Ce qui ne crée rien, et le message le dit : pause du projet ou de la répétition, répétition mise de côté, compte qui ne peut pas créer l'action, échéance vide, projet prêté sans confirmation, clos, archivé, copie reçue (la section se lit seulement).
- **Deux postes.** Comme pour une carte : le second poste reçoit l'action suivante comme toute écriture et n'exécute rien ; deux postes qui créent la même action suivante en même temps, avant de s'être reçus, convergent sur une seule avance, mais l'autre action reste une action ordinaire, à supprimer à la main.
- **Limites.** Rien ne se fait application fermée ni en arrière-plan. Un changement de statut fait ailleurs que dans la fiche (tableau de réunion, proposition acceptée…) ne crée rien tout de suite : ouvrez la fiche. « Annuler » se trouve aussi dans « Automatisations… » (exécutions récentes) : pour une action à statuts, il fait la même chose que dans la fiche (corbeille, jamais les archives). Un type à statuts absent de tout tableau ne se répète pas. Les répétitions ne sont pas reprises par une copie de tableau ou de projet.

### Cartes qui se répètent

*Lot T11c (« intégré (Linux) » au mieux, jamais « vérifié » : rien vu par une personne, rien sous Windows). « Une seule carte au rattrapage, la liste des dates manquées et un bouton pour créer les manquées (10 au plus) » est une réponse du propriétaire (D-112, P7) ; le reste (modèle comme source, jamais sur un projet prêté sans confirmation, les plafonds) est une recommandation d'ORCH, réversible, non confirmée.*

Une **carte qui se répète** est une carte faite d'un **modèle de carte** (voir « Coller des lignes, modèles de carte »), créée **à l'ouverture du tableau** quand sa date est venue : un point hebdomadaire, un rapport du mois. Elle se règle dans la fenêtre **Automatisations…** (menu du tableau), section « Cartes qui se répètent » : le **modèle**, la **colonne** (par défaut celle des cartes nouvelles), « tous les N jours, jours de travail, semaines ou mois », la **première date**, et l'**échéance de la carte créée** (aucune, le jour même, ou N **jours de travail** après sa date, avec les jours de la personne responsable de la carte créée (celle du modèle, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe ; le bandeau d'ouverture dit d'où viennent les jours, et la carte est créée sans échéance, avec la raison, si votre compte ne lit pas les jours de cette personne (compte limité : la carte d’une autre personne) ou s'ils ne se lisent pas). **La façon de compter se choisit à la création.** « Tous les N jours, semaines ou mois » compte en jours du calendrier ; « **tous les N jours de travail** » compte les jours de travail de la personne responsable de la carte créée (celle du modèle, ou la valeur par défaut du champ « Responsable » du type), sinon ceux de l'équipe, et pour un projet emprunté les jours portés par le prêt : chaque date vient N jours de travail après la précédente (la dernière carte faite, ou la première date). La première date choisie est gardée telle quelle, même un jour non travaillé, et le bandeau le dit (« tombe un jour non travaillé »). Une carte déjà créée n'est jamais recalculée : une fermeture ou une absence saisie après coup ne déplace aucune carte déjà faite, et la série continue depuis la dernière carte faite. Une demi-journée compte 1 jour.

- **Tous les N jours de travail.** Le bandeau d'ouverture dit la date comptée et d'où viennent les jours (« La date de « Point » (10/08/2026) est comptée en jours de travail (jours de l'équipe). »). Si votre compte ne lit pas les jours de la personne du modèle (compte limité : le modèle d'une autre personne), il **ne crée pas** la carte, ne liste aucune date et le dit : un compte qui lit ces jours la crée à son ouverture du tableau ; si les jours ne se lisent pas du tout, la carte n'est pas créée non plus. Deux postes qui n'ont pas reçu le même changement de jours peuvent créer chacun une carte, à deux dates voisines : « Annuler » range celle de trop. Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter (guide « Comptes et équipe »).
- **Changer la façon de compter.** Sur la ligne de chaque répétition (absent sans le droit de la régler), « Changer la façon de compter… » fait compter les prochaines dates autrement, à partir d'aujourd'hui, et rien de ce qui est fait ne bouge : la prochaine carte est la première date de la nouvelle façon comptée depuis la **dernière carte faite** (ou depuis la première date, si elle a été reportée après), et devient la date « À partir du ». Les dates de l'ancienne façon qui n'ont pas donné de carte ne sont plus proposées après le changement : la fenêtre les liste avant, et dit qu'elles se créent à une ouverture du tableau si l'on annule ; celles que le bandeau propose encore se créent d'abord par « Créer aussi les cartes manquées ». En semaines et en mois, le jour de la semaine ou du mois devient celui de la prochaine date (après un février raccourci, le 28) ; le geste ne s'annule pas, et « Modifier » règle un autre jour par la date « À partir du ». Un compte qui ne lit pas les jours de la personne ne peut pas passer en jours de travail (il ne peut pas dire la prochaine date) et l'écran le dit. Le Journal note chaque changement, sans date. Si le point refuse votre changement (une carte a été faite ailleurs entre-temps, par exemple), la synchronisation le dit et remet votre copie dans l'état du point. Si ce réalignement aboutit, ce que vous aviez écrit est gardé dans le dossier de récupération, avec les autres écritures de votre poste que le point a refusées, et les conflits de valeur encore ouverts sur ce poste sont tranchés en faveur du point (votre valeur va aussi au dossier). S'il n'aboutit pas, votre copie garde le changement jusqu'au prochain réalignement, essayé à chaque synchronisation. Une fois la copie réalignée, refaites le changement. Un poste qui n'a pas reçu le changement et qui modifie ou met en pause la répétition est refusé au point, avec une phrase qui dit de la rouvrir : le point refuse ce réglage quand il porte l’autre façon de compter que celle enregistrée au point ; si un geste suivant a ramené la répétition dans la façon de compter de l’auteur, sa modification est acceptée et réécrit la répétition avec ses valeurs.

- **Quand la carte est créée.** Seulement quand vous **affichez le tableau** du projet (la première fois dans cette session de l'application), **sur ce poste**. **Rien ne se crée tant que l'application est fermée**, ni pour un projet que vous n'affichez pas, ni sur un autre poste : un autre poste qui reçoit ensuite la carte la reçoit comme toute écriture. Il n'y a ni minuterie ni service de fond.
- **Après une absence.** Si plusieurs dates sont venues pendant que l'application était fermée, **une seule carte est créée** (la plus récente) et le bandeau dit les autres dates : « 3 dates passées n'ont pas donné de carte : 2, 9 et 16 novembre. » avec **« Créer aussi les cartes manquées »** (dix au plus ; les dates plus anciennes sont comptées, pas proposées). Ces dates ne sont proposées qu'à cette ouverture.
- **Annuler.** Le bandeau (« 2 cartes ont été créées à l'ouverture : Point hebdo, Rapport du mois. ») propose **« Annuler »** : les cartes créées sont **rangées** (archivées, restaurables, jamais supprimées) et la date reste faite (elle n'est pas recréée à la prochaine ouverture).
- **Une répétition n'archive jamais** et ne supprime jamais rien : seule l'annulation, que vous décidez, range la carte créée.
- **Jamais deux cartes pour une date.** Chaque création est d'abord notée (répétition + date) : rouvrir le tableau, ou le rouvrir chez un autre poste qui a reçu la ligne, ne crée pas de seconde carte. Si l'application plante entre la note et la fin, la ligne reste « Interrompue » dans la fenêtre « Automatisations… » : jamais une carte recréée en silence.
- **Ce qui ne crée rien** (le bandeau dit ce qui n'a pas été fait et pourquoi, sans ouvrir aucune fenêtre de confirmation) : le projet ou la répétition est en **pause** ; le projet est **donné ou prêté depuis ce poste** (« Projet prêté : 1 carte devait être créée, elle ne l'a pas été. ») ; le projet est **clos, archivé** ou reçu en lecture seule ; votre compte ne peut pas créer de carte. Un modèle de carte mis de côté ou une colonne archivée rendent la répétition « Pas applicable » : rien n'est écrit pour elle.
- **Plafonds.** **10 cartes** au plus à une ouverture, toutes répétitions confondues (le reste attend l'ouverture suivante) ; **30** répétitions actives au plus par tableau. Aucun quota mensuel.
- **Qui peut quoi.** Créer, modifier, mettre de côté ou en pause une répétition : le droit de régler le tableau, comme pour les boutons. Une répétition retirée est **mise de côté**, jamais supprimée.
- **Deux postes.** Chez un second poste, vous recevez la carte créée et la ligne d'exécution comme toute écriture ; **il n'exécute rien**. Si deux postes ouvrent le tableau **en même temps**, avant de s'être reçus, chacun peut avoir créé sa carte : les lignes d'exécution convergent sur une seule, mais l'autre carte reste une carte ordinaire du tableau, à ranger à la main.
- **Limites.** La carte créée est faite du modèle (titre, champs, étiquettes retrouvées par leur nom exact, cases) : pas de commentaires ni de pièces jointes, comme les modèles de carte. Une colonne pleine n'empêche pas la création (signalée par les limites habituelles, jamais un refus). Les répétitions ne sont pas reprises par une copie de tableau ou de projet. Une date passée dans la fenêtre d'une absence très longue est comptée mais pas proposée au-delà de dix. L'heure n'existe pas : seul le jour compte.

### Règles automatiques

Une **règle automatique** fait toute seule, à votre place, un petit geste que vous répétez : « **Quand** une carte arrive dans « Fait », **alors** la cocher « Terminé » ». Elle se règle dans la fenêtre **Règles automatiques…** (menu du tableau, une entrée de plus, après Automatisations…). Une règle compte :

- **Un « Quand… »** : une carte arrive dans une colonne (créée par l'ajout rapide, ou rangée là), une étiquette est posée sur une carte, une carte est cochée « Terminé », ou — règles d'échéance, voir plus bas — l'échéance d'une carte est dans N jours ou moins (N de 1 à 30), est aujourd'hui, ou est dépassée.
- **Jusqu'à deux « Seulement si… »** (facultatif) : la carte est (ou n'est pas) dans une colonne, a (ou n'a pas) une étiquette, n'est pas terminée.
- **De une à trois actions « Alors… »** : ranger la carte dans une colonne (en bas de la colonne), poser ou enlever une étiquette, la cocher ou la décocher « Terminé », ajouter un commentaire (toujours le même texte), l'archiver.

**Ce qu'une règle ne fait jamais.** Elle ne change **ni l'échéance, ni le responsable, ni l'étape** d'une carte, et elle ne touche **jamais une carte à étapes** (la ligne « n'a pas pu agir : la carte a des étapes » le dit au Journal). Elle ne change donc rien à l'avancement, aux rappels, au tableau de bord ni au portefeuille : seule la place, les étiquettes, la case « Terminé », les commentaires et l'archive de la carte bougent.

**Ce que fait une règle ne réveille pas une autre règle.** Seul **votre geste** réveille les règles d'événement (les règles d'échéance, elles, agissent à l'ouverture de l'application) : ranger une carte (glisser-déposer, Alt+flèches, y compris quand le chef de projet a choisi que le statut suit la colonne et que le dépôt change le statut : une seule fois par dépôt), en ajouter une par l'ajout rapide, poser une étiquette (depuis la fiche ou la fenêtre des étiquettes), cocher « Terminé ». Une règle qui range une carte dans une colonne n'en réveille donc aucune autre, et une règle qui pose l'étiquette qui la réveille n'agit qu'une fois.

**Ce qui ne réveille aucune règle** : choisir plusieurs cartes et les déplacer ou les étiqueter d'un coup, copier une carte ou une colonne, coller des lignes, restaurer une carte archivée ou supprimée, trier une colonne et annuler le tri, appuyer sur un bouton, et ce que votre poste reçoit d'un autre poste. Une règle n'agit que **sur ce poste, au moment où vous faites le geste** (ou, pour une règle d'échéance, quand vous ouvrez l'application) : rien ne tourne quand l'application est fermée, et rien ne part de l'ordinateur.

**Une règle agit avec vos droits.** Elle ne fait pas ce que vous ne pouvez pas faire vous-même : si vous ne pouvez pas archiver, une règle « archiver » est sautée pour vous (le Journal le dit : « n'a pas pu agir : vos droits ne le permettent pas »), et votre geste, lui, reste fait. Une règle sautée ou faite en partie dit pourquoi dans la fenêtre (« Règles sautées »), avec une raison parmi : vos droits ne le permettent pas, la carte n'existe plus, la colonne n'existe plus, l'étiquette n'existe plus, la carte a des étapes, le plafond est atteint, le projet est prêté (confirmez d'abord). Une règle dont la colonne ou l'étiquette a disparu passe en **« À corriger »** : elle n'agit pas tant qu'on ne l'a pas modifiée. Qui règle les colonnes (le Responsable de projet, l'administrateur, ou vous seul en mode individuel) écrit les règles ; qui lit le projet les lit seulement.

**Pause et plafond.** Le bouton **Mettre en pause les automatisations** (en tête de la fenêtre, un clic) arrête toutes les règles ; c'est **la même pause** que dans la fenêtre « Automatisations… » : elle arrête aussi les cartes qui se répètent, et les boutons restent utilisables. La pause voyage avec le projet. Le menu dit « Règles automatiques (en pause)… » tant qu'elle est posée. Les règles font **100 actions par heure et par projet au plus** (une heure glissante, comptée sur ce que ce poste voit). Ce plafond se règle dans la fenêtre, de **10 à 500** ; il voyage avec le projet. Au-delà, les règles n'agissent plus jusqu'à ce que l'heure ait glissé : la fenêtre le dit (« Plafond atteint… »), **une seule ligne** le dit au Journal, vos gestes continuent, et les cartes sautées ne sont **pas retentées** plus tard (une règle d'échéance, elle, n'a pas marqué les cartes qu'elle n'a pas traitées : elles le seront à la prochaine ouverture). Les nombres de la fenêtre (« 12 sur 100 actions depuis une heure ») ne sont qu'un texte d'information : ils ne sont écrits nulle part.

**Règles d'échéance.** Une règle dont le « Quand… » est « l'échéance d'une carte est dans N jours de travail ou moins », « est aujourd'hui » ou « est dépassée » agit **quand vous ouvrez l'application sur le projet**, puis si le jour change pendant qu'elle reste ouverte : **un seul tour par projet et par jour**, jamais en tâche de fond. Elle agit **une seule fois par carte et par échéance** : une marque (l'échéance de la carte et le seuil de la règle) est posée, et la règle ne refait rien tant que l'échéance de la carte et le seuil de la règle ne changent pas ; si l'échéance de la carte change, ou si le nombre de jours de la règle change, elle peut agir de nouveau. Une carte sans échéance, une carte à étapes, archivée ou supprimée est ignorée. Une règle d'échéance **ne change jamais l'échéance elle-même** et **ne réveille aucune règle d'événement**. Elle n'agit pas — et la phrase « Règles d'échéance non appliquées sur N cartes » le dit à l'écran, sans rien écrire au Journal — quand les automatisations sont en pause, quand le projet est clos, archivé ou reçu en lecture seule, ou quand le projet est **prêté depuis ce poste** : une règle d'échéance ne confirme **jamais** à votre place un projet prêté, et ne vous ouvre aucune fenêtre ; elle reprend dès que le projet est revenu, à la prochaine ouverture de son tableau. Quand vous levez la pause, les règles d'échéance font leur tour tout de suite. Un compte qui ne peut pas écrire la carte n'a ni phrase ni ligne de refus. Les actions d'une règle d'échéance comptent dans les 100 actions par heure ; si le plafond coupe le tour, les cartes restantes seront traitées à la prochaine ouverture. Application fermée, rien ne se passe : à l'ouverture suivante, une règle « est dépassée » traite une seule fois les cartes devenues en retard entre-temps, alors qu'une règle « est aujourd'hui » ne voit que les cartes dont l'échéance tombe ce jour-là (une journée où l'application n'a pas été ouverte est donc manquée). Deux postes qui ouvrent le projet avant de s'être reçus l'un l'autre peuvent chacun agir une fois : les marques se rejoignent en une seule, mais un commentaire ajouté par la règle peut alors exister en double (à ranger à la main).

**Règles d'échéance : « dans N jours de travail ».** Cette règle compte les **jours de travail** qui restent, du jour de la carte au jour d'échéance, **les deux compris**, selon les jours de la **personne nommée responsable de la carte** (rubrique « Mes jours de travail »), sinon ceux de l'équipe. Exemple : semaine du lundi au vendredi, échéance un lundi : « dans 3 jours » agit le **jeudi**. La règle agit dès que ce nombre vaut N **ou moins**, y compris 0 (échéance un jour non travaillé) : une règle n'est donc jamais manquée un jour où l'application est fermée. « Dans 1 jour » n'agit ainsi que le jour d'échéance, s'il est travaillé, comme « aujourd'hui ». La règle agit aussi **après l'échéance**, une seule fois, si elle existait déjà avant l'échéance (une règle créée après n'agit pas sur les cartes déjà en retard) : elle peut donc agir au même tour qu'une règle « est dépassée ». « Est aujourd'hui » et « est dépassée » restent des comparaisons de dates. C'est le **serveur** qui refait le compte, avec les jours qu'il lit lui-même : un calendrier venu de l'écran n'est jamais cru. Si les jours de travail ne se lisent pas depuis ce poste, la règle « dans N jours » n'agit pas et la phrase « Les règles « dans N jours » n'ont pas agi » le dit. **Limites actuelles** : chaque jour compté prend le rythme en vigueur ce jour-là (celui d'une personne comme celui de l'équipe, tous deux datés) ; un compte limité à un projet ne lit que ses propres jours (pour les cartes confiées à d'autres, son écran propose avec ceux de l'équipe et le serveur décide) ; les rappels, les messages, les boutons d’échéance, l'échéance d'un prêt (jamais avec les jours d'une personne : voir le chapitre 16), la charge, le planning et les écarts des références comptent aussi ces jours ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier. **Projet emprunté** : un projet que l'on vous a prêté compte avec les jours de travail portés par le prêt (ceux de l'équipe qui prête et des personnes nommées dans le projet), et avec eux seuls : aucun jour noté sur votre poste n'y sert, pas même les vôtres (un prêt fait avant cette mise à jour n'en porte aucun : voir le chapitre 16). Cela vaut pour les règles d'échéance, les rappels, les messages, les boutons, l'échéance qui se répète, l'échéance des cartes qui se répètent, la charge du projet, le planning (en-tête, colonnes et barres) et les écarts des références ; la charge partagée du portefeuille compte un projet emprunté avec les jours portés par le prêt, comme sa rubrique « Charge » (la capacité de chaque personne et les jours dits sous chaque nom restent ceux de votre espace ; voir le [chapitre 16](16-partage-de-projet.md), « Jours de travail portés par un prêt »).

**Au Journal.** Chaque exécution laisse deux lignes : sur la carte, « Une règle automatique a agi sur cette carte » (lue par qui lit la carte, sans nom ni nombre) ; sur la règle, « Une règle automatique a été appliquée » avec **le nom de la règle** (lue par qui lit le projet entier). Les écritures ordinaires que la règle fait (déplacer, étiqueter, cocher) restent des écritures de **votre** compte. Écrire, changer, désactiver, mettre de côté ou remettre une règle laisse aussi une ligne.

**Mettre de côté, jamais supprimer.** Une règle mise de côté sort de la liste et se **remet en service** ; une règle désactivée reste écrite. Rien n'est supprimé. **Copier un tableau ou un projet ne copie pas les règles** (une copie qui agirait toute seule dès son ouverture surprendrait) ; elles voyagent avec le **fichier du projet** et le prêt, puisque c'est le même projet. Une exécution **ne s'annule pas d'un clic** : si une règle a rangé une carte à tort, remettez-la à la main (ou désactivez la règle).

### Un tableau avec dates et responsable

**Où.** Sur la page « Projets », le bouton **« Nouveau tableau »** (à côté de « Nouveau projet ») ouvre un champ : tapez un nom, puis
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

**« Échéance dépassée ».** Quand l'échéance d'une carte est passée, la carte l'écrit en toutes lettres. C'est une **indication du
tableau**, pas le retard du projet : elle disparaît dès que vous cochez la case « Terminé » de la carte, et le filtre « En retard »
retient ces cartes tant qu'elles ne sont pas cochées. Elle n'est pas montrée dans le Calendrier ni dans le Planning. **Cela va avec ce que dit la
section précédente** : une carte cochée reste « en retard » seulement quand son échéance est une échéance de tâche ; sur ce tableau, rien n'est « en retard » pour le projet. Si vous n'avez pas le droit de lire
la case « Terminé », la mention n'est pas affichée non plus.

**Le responsable et les comptes.** Le responsable est un nom libre. En équipe, **un nom identique (même casse, mêmes espaces) à celui
d'un compte désigne ce compte** : la carte lui apparaît dans « Ce qui me concerne » et une règle « seulement mes éléments » peut lui
ouvrir la carte.

**Un tableau déjà créé.** Il reste en version 1.0.0 (sans ces champs) tant que vous n'acceptez pas la migration : « Fiche projet »,
**Version de la méthode**. L'examen annonce « aucune valeur retirée » ; le retour à la 1.0.0 est possible, mais une fois des dates saisies
il retirerait ces valeurs et le dit avant d'agir.

**Limites.** Pas d'heure d'échéance, un seul responsable par carte, un début après l'échéance est accepté. Deux postes qui modifient la
même date avant de se synchroniser présentent un conflit « même champ » à arbitrer. En équipe, un poste pas encore mis à jour ne
connaît pas la version 1.2.0 : mettez tous les postes à jour avant de créer un tableau (le fichier d'un projet de cette version est
refusé en clair sur un poste qui ne l'a pas). **Pas essayé** : Windows, une vraie personne devant l'écran, un lecteur d'écran (annonce
de « Échéance dépassée » et du champ « Nom du tableau »), deux PC réels, la migration sur un espace réel.

### Rappels des cartes du tableau

Les cartes d’un tableau (Kanban) ont **leurs propres rappels**, à part de ceux du projet : le Kanban est un outil facultatif, il ne
fait jamais avancer le projet.

**Quelles cartes.** Celles d’un type qui **ne suit pas d’étapes** et qui figure dans une vue Kanban, avec une **échéance en « date »**
(c’est le cas d’un « Tableau libre »), **y compris dans un projet à étapes dont la méthode contient un tel type**. Elles sont rappelées
quand l’échéance est **passée** (« En retard ») ou **proche** (« Échéance proche », de aujourd’hui jusqu’à l’avance choisie). Le début
d’une carte et son responsable ne comptent pas : toutes les cartes que **votre compte peut lire** sont rappelées. Une carte reste « en
retard » tant qu’elle n’est pas cochée « Terminé », archivée ou supprimée.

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
fois par jour et par espace**, au premier moment de la journée où l’application est ouverte (au lancement, ou au passage de minuit si
elle reste ouverte), **seulement s’il y a quelque chose à signaler**. Elle ne contient que des nombres. **Rien n’est envoyé application
fermée** : aucun service, aucun démarrage automatique. Elle est **séparée** de la notification des rappels du projet : le même jour, vous
pouvez recevoir les deux. Si le poste ne sait pas afficher de notification, une phrase le dit à l’écran.

**Ce que ces rappels ne font pas.** Ils **ne changent aucun nombre, retard ni alerte** du tableau de bord, de « Mon travail », de la liste
des projets, du portefeuille ni de l’agenda exporté, ni les rappels du projet. **Ne rappellent rien** : une carte cochée « Terminé », une carte archivée (voir « Archiver une carte »), une
carte supprimée, une carte d’un projet clos ou archivé, une carte que votre compte ne lit pas (en équipe, un compte à lecture partielle
ne voit ni ligne, ni nombre, ni titre de cette carte). Un compte qui ne lit pas la marque « Terminé » d’un projet n’est **pas rappelé des
cartes de ce projet**, même de celles qu’il lit, et le panneau le dit : « Votre compte ne lit pas les cartes terminées de N projets :
leurs cartes ne sont pas rappelées. » (rappeler une carte cochée serait une fausse alerte). Les tâches des types qui **suivent des
étapes**, ou dont la méthode range l’échéance comme une **échéance de tâche** (cochées « Terminé » comprises), **restent dans les rappels du
projet** : une carte n’est jamais comptée deux fois. **L’encart « Cartes » du tableau de bord, les références de planning et les
dépendances montrent la date d’une carte** (sans la compter), comme le dit la section « Un tableau avec dates et responsable ».

**Limites.** Pas d’heure, pas de report ni d’acquittement, ni courriel ; un seul délai pour tout le poste, et en équipe il vaut pour tous
les comptes du poste (un compte limité peut couper cette notification). Au lancement, la notification est émise sur l’état local, avant
qu’une synchronisation éventuelle ait tiré les changements des autres postes : une carte cochée ailleurs peut être signalée à tort ce
jour-là. **Pas essayé** : Windows et macOS, l’affichage par un vrai système (seul l’appel est prouvé par un double d’essai), une vraie
personne devant l’écran, un lecteur d’écran, deux PC réels, le projet supprimé (corbeille des projets) pour ce groupe.

### Calendrier, Planning, Liste et tableau de bord : semaine, échelle du temps, regrouper, étiquettes, répartitions

Ces nouveautés ne changent que ce que vous voyez : rien n'est écrit dans le projet, l'avancement, les rappels, le fichier exporté et les nombres du projet restent exactement ce qu'ils étaient.

**Calendrier : mois ou semaine.** Deux boutons, « Mois » et « Semaine », choisissent l'affichage. La semaine va du lundi au dimanche. Les boutons ‹ et › avancent ou reculent d'un mois ou d'une semaine selon l'affichage ; « Aujourd'hui » revient au jour courant. Quand vous passez du mois à la semaine et retour, le jour que vous regardiez est gardé. Quand un jour compte plus d'éléments que la grille n'en montre, « +N autres » est un bouton : il ouvre une petite fenêtre « Jeudi 5 novembre : 7 éléments » qui liste tous les éléments de ce jour que le filtre retient ; un clic sur l'un d'eux ouvre sa fiche, Échap ferme la fenêtre et vous revenez où vous étiez. Le filtre commun agit en mois, en semaine et dans la fenêtre. Changer de mois, de semaine ou ouvrir la fenêtre ne change pas ce que l'export « seulement ce qui est affiché » contient.

**Planning : échelle du temps et regroupement.** Deux séries de boutons radio sous le filtre. « Échelle du temps » : « Automatique » (le choix de départ, identique à ce que le Planning faisait déjà), « Par jour », « Par semaine », « Par mois ». Quand la durée à montrer est très longue, les échelles trop fines sont inactives et le disent. La date qui se trouve au bord gauche y reste quand vous changez d'échelle. « Regrouper par » : « Aucun regroupement », « Responsable », « Étiquette », « Colonne ». Chaque groupe porte un titre avec son nombre d'éléments (« Responsable : Marie · 4 éléments ») ; « Sans responsable », « Sans étiquette » ou « Dans aucune colonne » viennent en dernier ; un groupe sans élément n'existe pas. Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes ; l'export et le nombre d'éléments de la vue le comptent une seule fois. « Colonne » n'est proposé que si le projet a un seul tableau pour ces éléments ; sinon l'entrée est inactive et dit pourquoi. « Non planifiés » reste une liste unique en bas. **Jours non travaillés.** À l'échelle « Par jour » (celle d'« Automatique » pour une durée courte), l'**en-tête** et les **colonnes** grisent les jours non travaillés de l'**équipe**, tels que l'administrateur les a réglés ; sans réglage, l'équipe compte lundi à vendredi hors fériés, jours de départ : le samedi et le dimanche sont donc grisés. Les jours fériés et les fermetures de l'équipe sont grisés aussi ; une demi-journée est grisée sur une moitié de la case. Sur chaque **barre**, les jours non travaillés de la **personne responsable** de l'élément sont **hachurés**, pendant la période de l'élément seulement (en dehors, ce sont les colonnes de l'équipe) ; sans responsable, ou pour un nom dont aucun jour n'est noté, ce sont ceux de l'équipe. Le titre et l'étiquette de la barre disent d'où viennent les jours (« jours de Claire », « jours de l'équipe », « lundi à vendredi hors fériés, jours de départ ») et listent les plages. Ce qui est vu : un compte qui **lit le projet** voit les hachures de ses éléments (c'est l'exception accordée par le propriétaire pour ces seules dates, voir le guide « Comptes et équipe ») ; un compte qui n'a que des capacités nommées voit les barres **sans hachure**, avec une phrase qui le dit, et ne provoque aucun refus au Journal. Un compte dont le droit dépend de l'élément (limité à un type, ou par une règle) n'a **pas de Planning** pour ce projet : la page du projet lui dit « Votre compte ne lit qu’une partie de ce projet. La vue partielle n’est pas encore disponible sur ce poste. » Si les jours de travail ne se lisent pas depuis ce poste, rien n'est grisé et la phrase le dit. À l'échelle « Par semaine » ou « Par mois », rien n'est grisé. **Jalon posé un jour non travaillé.** Un jalon (losange) dont la date tombe un jour où l'on ne travaille pas — jours de la personne responsable, sinon ceux de l'équipe : week-end, fermeture, férié — porte le mot « Jour non travaillé » devant son titre, à toutes les échelles ; son infobulle le dit aussi (« jalon le 3 mars 2027, jour non travaillé »). C'est la même règle que « Mon travail » (« tombe un jour non travaillé ») ; un jour où l'on travaille une demi-journée n'est pas signalé. La date n'est jamais déplacée. Si les jours de travail ne se lisent pas depuis ce poste, ou si les jalons s'étalent sur plus de 1 200 jours, rien n'est signalé.

**Liste : étiquettes.** Une colonne « Étiquettes » s'ajoute après les colonnes de la méthode, à l'écran seulement : on ne peut pas trier dessus et le fichier exporté de la Liste n'a pas cette colonne. Elle n'apparaît que si un élément affiché porte une étiquette. Un compte qui ne lit pas les étiquettes voit une phrase à la place.

**Tableau de bord : répartition des cartes du tableau.** Sous les encarts, une section (un bloc par tableau Kanban de la méthode ; rien si la méthode n'en a pas) compte les cartes du tableau par colonne, par responsable et par étiquette. Ces nombres sont propres au tableau : ils ne changent ni l'avancement, ni les rappels, ni les nombres du projet, et aucun nombre des encarts n'est modifié. Pour un compte qui lit l'archive, les cartes archivées ne sont pas comptées ; un compte qui ne la lit pas les voit comptées et une phrase le dit. Le filtre commun des vues ne restreint pas cette section. Une carte à plusieurs étiquettes compte dans chacune. Un compte qui ne lit pas les colonnes ou les étiquettes voit une phrase à leur place, sans aucun nom. La section est **repliée** quand vous ouvrez le tableau de bord, et ne lit rien tant qu'elle l'est : le bouton « Afficher la répartition des cartes du tableau » la déplie, « Replier la répartition des cartes » la replie.

**Tableau de bord : quatre mesures de l'encart « Avancement ».** Quand la méthode suit la charge, l'encart donne sous quatre libellés distincts les **éléments terminés (en nombre)**, la **part de la charge prévue portée par les actions terminées** (deux actions prévues à 1 j et 9 j, la première terminée : 50 % des actions, 10 % de la charge ; ce n'est pas la valeur acquise en euros du budget ; une action découpée compte pour ses sous-actions chargées, ou pour sa propre charge si aucune ne l'est), la **charge réalisée** (somme des temps saisis dans la rubrique « Temps », qui ne fait jamais avancer le projet) et le **reste à faire** ; un élément sans charge prévue, un reste inconnu, un temps d'une autre unité ou une méthode qui ne suit pas la charge sont dits par une phrase, jamais comptés comme un zéro ; une phrase dit aussi quand la part ne se compte pas sur le même prévu que la rubrique « Temps », d'où vient le reste à faire. Vérifié sous Linux seulement (e2e `mandat-l3-3-kpi.spec.ts`) ; **Windows non vérifié**.

**Ce qui est gardé.** Le mode et le jour du Calendrier, l'échelle et le regroupement du Planning, le repli de la section sont gardés tant que l'application reste ouverte et que vous restez dans ce projet (changer de vue puis revenir les retrouve). Changer de projet ou de compte les remet à zéro ; ils ne sont jamais écrits sur le disque ni partagés.

### Glisser une date dans le calendrier

Dans la vue **Calendrier**, une pastille se change de jour **à la souris** ou **au clavier** ; la phrase sous la grille le rappelle.

- **À la souris** : glissez la pastille sur un autre jour (en mois comme en semaine). Un clic sur la pastille ouvre toujours sa fiche.
- **Au clavier** : placez-vous sur la pastille, puis **Alt + flèche gauche / droite** la déplace d'un jour, **Alt + flèche haut / bas** d'une semaine (le même geste que pour déplacer une carte du Kanban). Le curseur reste sur la pastille à sa nouvelle place ; si la nouvelle date sort du mois ou de la semaine affichés, il va sur « Annuler » et la phrase le dit.

**Quelle date change.** Celle que le calendrier montre : la date de l'élément (une réunion, une décision, un jalon), sinon son échéance. Elle prend **exactement** le jour choisi, même un jour qui n'est pas travaillé : la date n'est jamais déplacée par le logiciel, et la phrase le dit (« Le 13/03/2027 n’est pas un jour de travail (…) : la date est gardée telle quelle. »). Si l'élément a aussi une **date de début**, elle suit : sa **durée en jours de travail est gardée**, comptée sur les jours de la personne responsable de l'élément, sinon sur ceux de l'équipe (la phrase dit lesquels, comme dans le Gantt) ; si les jours de l'équipe ne se lisent pas depuis ce poste, la durée est gardée en jours du calendrier, et la phrase le dit.

**Chaque changement** est enregistré dans l'élément (il figure à l'historique du projet), annoncé par une phrase lue par les lecteurs d'écran, et suivi d'un bouton **« Annuler »**, atteignable au clavier. « Annuler » remet la date d'avant, sauf si quelqu'un l'a changée entre-temps : il le dit et ne touche à rien. La Liste, le Planning et la fiche montrent la nouvelle date sous la même référence.

**Les éléments qui suivent.** **Dans le calendrier, les suivantes ne bougent que par le bouton** (dans le Gantt, elles sont repoussées dans le même geste). Si l'élément déplacé a des éléments qui en dépendent et que leurs liens ne sont plus respectés, la phrase le dit (« 1 suivante ne respecte plus son lien : A-2. ») et un bouton **« Repousser les suivantes »** les repousse, avec les règles du Gantt (repoussées juste assez, jamais avancées, durée gardée, terminées et annulées jamais déplacées). Le geste et les suivantes repoussées forment alors **une seule action** : un seul « Annuler » remet tout. Sans ce bouton, aucune autre date ne change. Règle appliquée en attendant la réponse du propriétaire (question 2 de la fiche du chantier BAO-26).

**Lecture seule.** Dans une copie partielle, un projet qui n'est pas modifiable (clos, par exemple), ou pour un compte qui ne peut pas modifier les éléments du projet, les pastilles ne se glissent pas et Alt + flèches ne change rien : une phrase le dit sous la grille. Un élément masqué par le filtre commun n'est pas sur la grille et ne se glisse donc pas ; glisser ne change pas le filtre.

### Le Gantt

Chaque vue **Planning** propose deux affichages, au choix par les boutons « Frise » et « Gantt » à droite du bouton « Filtrer ». La **frise reste l'affichage de départ** et ne change pas. Le choix est gardé tant que l'application reste ouverte, pour ce projet et cette vue ; il n'est jamais écrit sur le disque.

**Ce que montre le Gantt.** Une barre par élément daté (sa période est la même que sur la frise : début, échéance, date) ; un **jalon** (losange) pour un élément qui n'a qu'une date ou dont le type est un jalon ; les **jalons d'étape** prévus, en lecture (leurs dates se changent dans la rubrique « Étapes et jalons ») ; une **flèche** pour chaque dépendance (« dépend de ») entre deux éléments du projet. Les jours non travaillés de l'**équipe** sont hachurés (une demi-journée plus légèrement). Les éléments sans date sont listés sous « Non planifiés ». Le filtre commun des vues s'applique aussi au Gantt.

**Chemin critique et marges.** Sous le diagramme, une liste donne pour chaque ligne le début, la fin, la durée en jours de travail, la **marge totale**, la **marge libre**, « critique » (oui ou non) et les prédécesseurs. Un élément **critique** (marge nulle ou négative) a une barre à bord épais marquée « ! », pas seulement une couleur. Les marges se comptent en **jours de travail de la personne en charge** de chaque élément (son responsable), au plus près de la réalité : ses jours de la semaine, ses absences, ses demi-journées et ses changements de rythme datés. La colonne **« Jours comptés »** dit d'où viennent les jours de chaque ligne (« jours de Paule », « jours de l'équipe », « jours du projet » pour un projet prêté). Un élément sans responsable, ou dont le responsable n'a pas de jours renseignés, compte sur les jours de l'équipe. Si votre compte ne peut pas lire les jours de cette personne, la ligne compte sur les jours de l'équipe et le dit (« jours de l'équipe : jours de Paule non lus »). Dans une chaîne, la marge de chaque élément se compte sur ses propres jours, et un retard sur une dépendance se compte sur les jours de l'élément dont on dépend. Si les jours de l'équipe ne se lisent pas depuis ce poste, aucune marge n'est affichée et une phrase le dit. Les hachures du diagramme restent celles de l'équipe. Le calcul **ne déplace aucune date** : il compare les dates prévues. Une marge négative veut dire qu'un élément commence avant la fin de celui dont il dépend : la section « Retards sur une dépendance » le dit. Règles proposées, écrites aussi à l'écran : les éléments **annulés** sont hors du calcul ; les éléments **terminés** gardent leurs dates et comptent ; une dépendance vers un autre projet, dans un sens comme dans l'autre (« dépend de » un élément d'ailleurs, ou un élément d'ailleurs en dépend), est montrée comme une mention sous la liste et n'entre pas dans le calcul ; des dépendances en boucle sont écartées et listées.

**Déplacer et allonger.** À la souris : glissez une barre pour la déplacer, tirez son bord droit pour l'allonger ou la raccourcir ; la barre se pose sur un **jour de travail de la personne en charge** (lâchée sur un jour qu'elle ne travaille pas, elle va au jour de travail suivant dans le sens du geste). Au clavier : placez-vous sur un élément de la liste, puis **Alt + flèche droite / gauche** le déplace d'un jour de travail de la personne en charge, **Alt + Maj + flèche droite / gauche** l'allonge ou le raccourcit d'un jour de travail (mêmes touches que pour déplacer une carte du Kanban). Plusieurs appuis de suite s'enchaînent. Seules les dates réellement écrites changent : un élément qui n'a qu'une échéance garde un début vide. Un type d'élément sans date de début ne s'allonge pas, et l'écran le dit. Chaque changement est enregistré dans l'élément (il figure à l'historique du projet), annoncé par une phrase lue par les lecteurs d'écran, et suivi d'un bouton **« Annuler »**, atteignable au clavier. « Annuler » remet les dates d'avant, sauf si quelqu'un les a changées entre-temps : il le dit et ne touche à rien. Un geste refusé ou qui échoue laisse « Annuler » sur le changement précédent.

**Dépendances.** À la souris : tirez d'un rond au bout d'une barre vers un bout d'une autre barre ; le type du lien vient des bouts choisis : du bout droit vers le début (**fin → début**, « B dépend de A » : B commence après la fin de A), du début vers le début (**début → début**), du bout droit vers le bout droit (**fin → fin**), du début vers le bout droit (**début → fin**). Au clavier : le formulaire « Ajouter une dépendance » sous la liste (« Élément », « Dépend de », « Type », « Décalage (jours de travail) », « Ajouter le lien ») ; le bouton « Changer… » d'un prédécesseur ouvre les deux mêmes champs pour changer le type ou le décalage d'un lien existant ; le bouton « × » retire le lien. Une dépendance en boucle est refusée, quel que soit son type. « Annuler » retire le lien ajouté, remet le type et le décalage d'avant d'un lien changé, ou recrée le lien retiré avec son type et son décalage.

**Types de lien et décalage.** Quatre types : **fin → début** (B commence après la fin de A), **début → début** (B commence au plus tôt quand A commence), **fin → fin** (B finit au plus tôt quand A finit), **début → fin** (B ne finit pas avant que A commence ; B peut finir la veille du début de A). Le **décalage** se compte en jours de travail, de −365 à 365 : positif, c'est une attente (« fin → début, + 2 j » : B commence au plus tôt le deuxième jour de travail après la fin de A) ; négatif, un chevauchement permis (« fin → début, − 2 j » : B peut commencer deux jours de travail avant la fin de A). Les jours du décalage sont ceux de la **personne en charge de l'élément qui attend** (B), sinon ceux de l'équipe ; un lien « fin → début » sans décalage se compte comme avant, sur les jours de l'élément dont on dépend. Un jalon est à la fin de sa journée : un élément « début → début » après un jalon commence le jour de travail suivant. Dans la liste, chaque prédécesseur écrit son type et son décalage en toutes lettres, par exemple « R-12 (début → début, + 2 j) » ; un lien « fin → début, 0 jour » s'écrit seulement « R-12 », comme avant. Le diagramme dessine la flèche du bon type mais ne dessine pas le décalage : la liste le dit. Les marges, le chemin critique et les « Retards sur une dépendance » tiennent compte du type et du décalage. Les liens existants valent « fin → début, 0 jour ». Il n'y a qu'**un lien entre deux mêmes éléments** : pour en changer le type, employez « Changer… » (ajouter le même lien avec un autre type est refusé : « Ce lien existe déjà : changez son type par « Changer… » »).

**Successeurs repoussés.** Quand un geste du Gantt bouge un élément (souris, Alt + flèches), ou quand vous ajoutez ou changez un lien dans le Gantt, les éléments qui en dépendent (directement ou en chaîne), **non terminés et non annulés**, sont **repoussés juste assez** pour respecter leurs liens, et rien de plus. Ils ne sont **jamais avancés** : si l'élément recule, ses successeurs gardent leurs dates (avancer reste un geste à faire vous-même ; décision du propriétaire). Chaque successeur garde sa durée en jours de travail : il est repoussé de jours de travail de **sa** personne en charge, sinon de l'équipe, avec la mention de la colonne « Jours comptés » quand les jours de la personne ne se lisent pas. Un successeur atteint par plusieurs liens prend le plus grand repoussement. Ne bougent jamais, et la phrase le dit : un élément terminé ou annulé (ses propres successeurs suivent alors ses dates réelles ; un retard qui reste est montré dans « Retards sur une dépendance »), un élément hors de cette vue, un élément d'un autre projet, un élément sans dates. La phrase annoncée dit tout, par exemple : « R-12 déplacé : du … au …. 3 éléments repoussés : R-13 (+ 2 j), R-15 (+ 1 j), R-16 (+ 1 j). 1 élément non déplacé : R-14 est terminé. » Des dépendances en boucle entre les successeurs, ou plus de 200 éléments à repousser, refusent le geste entier : rien n'est écrit, et la phrase le dit. Si les jours de l'équipe ne se lisent pas, aucun successeur n'est repoussé (la phrase le dit). Un compte qui peut changer les liens mais pas les dates : le lien est écrit, aucun successeur n'est repoussé, et la phrase le dit. Le repoussement ne vient que du Gantt : une date changée dans la fiche, la liste, le Kanban ou le calendrier ne repousse rien (le Gantt montre alors le retard).

**Recalculer le planning.** Le bouton **« Recalculer le planning… »**, au-dessus du diagramme, place chaque tâche d'après ses dépendances (type et décalage de chaque lien), en gardant sa durée en jours de travail de la personne en charge, selon les règles de calcul de Microsoft Project (touche F9). Il montre d'abord ce qui changerait : pour chaque tâche, ses dates avant et après et l'écart, la fin du planning avant et après, les tâches non déplacées et pourquoi, et le nombre de liens ignorés. **Rien n'est écrit avant « Appliquer »** ; « Appliquer » écrit tout d'un coup (ou rien, en cas d'échec), et un seul « Annuler » remet toutes les dates. Deux façons de recalculer, au choix à chaque fois : **« Les laisser à leur date »** (par défaut : seules les tâches en retard sur leurs dépendances sont repoussées, aucune n'est avancée, comme les gestes du Gantt) ; **« Les avancer aussi »** (« dès que possible », comme Microsoft Project : une tâche qui a des prédécesseurs se place dès que ses liens le permettent, plus tôt s'il le faut, jamais avant la première date du planning). Une tâche sans prédécesseur reste à sa date. Une tâche écrite à partir d'un jour non travaillé commence au jour de travail suivant, avec le même nombre de jours de travail. Ne sont jamais déplacées, et la liste le dit : les tâches **terminées** ou **commencées** (leur début réel est acquis ; leurs successeurs partent de leurs dates), les tâches qui ont des **sous-éléments** (leur barre suit ses sous-éléments), les tâches dont les dates ne se changent pas ici, les jalons d'étape. Les tâches **annulées** sont hors du calcul. Si le planning a changé entre l'ouverture de la fenêtre et « Appliquer », rien n'est écrit : la proposition à jour est remontrée. Les liens vers un autre projet ou vers un élément hors de cette vue sont ignorés. Des dépendances en boucle empêchent le recalcul, et la phrase nomme les éléments de la boucle. Après « Appliquer », les marges et le chemin critique se recalculent sur les nouvelles dates.

**Lien posé sur une tâche qui a des sous-éléments (comme Microsoft Project).** Un lien « fin → début » ou « début → début » posé sur un parent vaut pour **chacun de ses sous-éléments**, à toute profondeur : au recalcul, ceux qui commencent trop tôt sont repoussés (le parent, lui, n'est jamais écrit : sa barre suit ses sous-éléments). Un parent placé **avant** un autre élément finit avec son dernier sous-élément : son successeur part de là, et la marge de chaque sous-élément en tient compte. Un lien « fin → fin » ou « début → fin » vers un parent ne contraint que sa barre ; s'il n'est pas tenu, la proposition le dit. Un lien entre un parent et l'un de ses propres sous-éléments est ignoré, de même qu'un lien posé sur un élément annulé. Un **jalon relié au début** d'une tâche (« début → début » ou « début → fin ») se place le jour où elle commence, et non plus la veille. Dans « Retards sur une dépendance », seul le lien écrit sur le parent est listé.

**Marges, chemin critique et référence dans le diagramme.** Au-dessus du diagramme, une phrase donne la **fin du planning** et le nombre d'éléments critiques. Un **trait pointillé** après une barre montre sa marge totale (jusqu'à sa fin au plus tard). La case **« Chemin critique seulement »** ne montre que les éléments critiques, dans le diagramme et dans la liste (un élément sous un parent replié reste caché : dépliez-le). **« Enregistrer une référence… »** garde l'état actuel du projet comme référence (planning de référence de Microsoft Project), sous le nom de votre choix ; elle n'est jamais modifiée et se retrouve dans la rubrique « Références » quand elle existe. Dès qu'une référence existe, **« Comparer à la référence »** (la plus récente par défaut, ou « aucune ») dessine une **barre grise** sous chaque barre aux dates de la référence, ajoute à la liste les colonnes **« Début réf. »**, **« Fin réf. »** et **« Écart de fin »** (en jours de travail : « 2 jours de retard », « à l'heure », « 1 jour d'avance » ; « ajouté depuis » pour un élément créé après la référence), et la phrase du haut dit la fin à la référence et l'écart. La barre grise d'un parent va de son premier à son dernier sous-élément à la référence. Un **jalon** a lui aussi son trait de marge et, sous le losange, un petit **repère gris** au jour du jalon à la référence ; la barre d'un parent montre sa barre grise et son trait comme une tâche.

**Suivre le réel (comme Microsoft Project).** Dans la liste sous le diagramme, les colonnes **« % achevé »**, **« Début réel »** et **« Fin réelle »** donnent l'avancement de chaque élément. Le bouton **« Avancement »** de la colonne « % achevé » ouvre la saisie : pourcentage achevé (0 à 100), début réel, fin réelle (AAAA-MM-JJ). Dès que vous tapez un pourcentage, les dates exigées sont **proposées**, comme Microsoft Project : au-dessus de 0 %, le début réel au début prévu ; à 100 %, la fin réelle à la fin prévue (jamais après aujourd'hui) ; changez-les si la réalité est autre (une date que vous tapez n'est jamais remplacée). Règles, dites au bon champ : une fin réelle exige un début réel, le même jour ou avant, et vaut 100 % ; 100 % exige une fin réelle ; un pourcentage au-dessus de 0 exige un début réel ; aucune date réelle après aujourd'hui ni hors de 2000 à 2999. « Annuler » remet l'avancement d'avant (si personne ne l'a changé entre-temps). Dans le diagramme, un **trait sombre en bas de la barre** montre la part achevée. L'avancement d'une tâche qui a des **sous-éléments** n'est pas saisi : il est **calculé** (pondéré par la durée en jours de travail de chacun, annulés exclus), avec le début réel le plus tôt et la fin réelle quand tous sont finis. Avec une référence, **« Écart de fin »** compare la référence à la **fin réelle** quand elle est saisie (sinon à la fin prévue). **« Recalculer le planning… »** respecte le réel, quel que soit le mode : une tâche qui a un début réel est placée à ses dates réelles (« aligné sur le réel » dans la proposition, même vers le passé) — avec sa fin réelle si elle est finie, sinon avec sa durée en jours de travail depuis son début réel — et ses successeurs partent de là ; un lien qui voudrait la repousser ne la déplace pas, la proposition le dit. L'avancement saisi n'est jamais changé par le recalcul ni par les gestes du Gantt. Limites : le reste d'une tâche en retard n'est pas reporté après aujourd'hui (comme Microsoft Project par défaut) ; la saisie se fait dans la liste du Gantt, pas dans la fiche de l'élément ; l'avancement d'un fichier MS Project importé n'est pas repris ; la valeur acquise de la rubrique Budget ne lit pas encore le pourcentage achevé ; glisser une barre au Gantt peut encore repousser une tâche commencée qui n'est pas « terminée » (le recalcul la remet sur son réel) ; la phrase « Référence n° … : fin le … » compare la fin prévue du planning.

**Un seul « Annuler ».** Un geste et ses successeurs repoussés (ou un lien ajouté ou changé et ses successeurs repoussés) forment **une seule action** : un seul « Annuler » remet toutes les dates, en commençant par le dernier élément écrit, puis le lien. Un élément que quelqu'un a changé entre-temps n'est pas touché, et la phrase le dit (« 3 remis, 1 gardé : R-15 changé à la main depuis. »). Les éléments s'écrivent un par un ; si une écriture échoue en cours de route (élément changé entre-temps, droit), l'écriture s'arrête, la phrase dit ce qui n'a pas été écrit et pourquoi, et « Annuler » remet ce qui a été écrit.

**Limites des liens typés.** Un type ou un décalage ne se donne qu'à une dépendance entre deux éléments du **même projet** : une dépendance vers un autre projet reste « fin → début, 0 jour ». La rubrique « Dépendances » et le portefeuille ne comparent pas les dates d'un lien typé (« dates contrôlées dans le Gantt du projet ») ; ils signalent toujours un amont supprimé, annulé ou en retard. La fiche d'un élément ne montre pas le type d'un lien. Les « types » et « décalages » des liens d'un fichier MS Project importé restent des colonnes de texte : ils ne deviennent pas des liens typés. Un compte qui n'a reçu que le droit « Créer un lien » ne peut pas changer un type (droit « Modifier un lien »). Deux liens de types différents entre les deux mêmes éléments sont impossibles.

**Même lien sur deux postes.** Si deux personnes posent, chacune sur son poste et avant de synchroniser, une dépendance entre les deux mêmes éléments, un seul lien reste après la synchronisation, le même sur tous les postes ; s'ils n'avaient pas le même type ou le même décalage, c'est celui de l'un des deux postes qui est gardé (le logiciel le choisit, pas la date) : relisez-le dans la liste et changez-le par « Changer… » au besoin. Une modification faite hors ligne sur le lien qui n'est pas gardé peut être refusée à la synchronisation : refaites-la sur le lien gardé. Un même lien retiré sur deux postes est simplement retiré.

**Lien posé d'un côté, retiré de l'autre.** Quand un lien est retiré sur un poste pendant qu'un autre poste pose le même lien (les deux avant de synchroniser), la règle est la même partout, quel que soit l'ordre dans lequel les postes synchronisent : **le retrait efface tout lien de ces deux éléments posé avant lui** (à l'heure de l'opération) ; un lien posé **après** le retrait reste. Parmi les liens qui restent, c'est toujours celui que le logiciel choisit (le même partout, sans lien avec l'heure) qui est gardé, avec son type et son décalage ; l'autre est gardé de côté et revient si le premier est retiré par une opération plus ancienne. L'historique du projet dit « lien retiré » pour un lien remplacé ainsi. « Annuler » dans le Gantt, après l'ajout d'un lien remplacé, retire le lien qui l'a remplacé et le dit. Limites : la règle compare les heures des postes ; un poste dont l'horloge retarde ne peut pas reposer tout de suite un lien qui vient d'être retiré ailleurs (un message demande de vérifier l'heure). Ces règles de départage restent à confirmer par le propriétaire (question 7 de la fiche du chantier).

**Équipe aux versions mêlées.** Un lien simple (« fin → début, 0 jour ») reste lisible par une version plus ancienne du logiciel. Un lien typé, ou un changement de type, ne l'est pas : **mettez à jour le point d'abord, puis tous les postes, avant d'employer un type ou un décalage.** Limite : un poste resté à une version ancienne ne sait pas rejouer un lien typé ni un changement de type ; il n'affiche pas encore de message dédié (demande faite pour qu'il dise « Ce poste doit être mis à jour »). Un fichier du projet fait par une version plus ancienne est refusé par un poste à jour (« version plus ancienne ») : demandez à son auteur de mettre son logiciel à jour et de refaire le fichier.

**Sous-éléments (Gantt en arbre).** Quand des éléments du Planning ont des sous-éléments (voir « Sous-éléments et découpage du projet »), le Gantt les montre en arbre : chaque parent est suivi de ses sous-éléments, **en retrait** dans la liste sous le diagramme, et une phrase le rappelle au-dessus du diagramme. Entre frères, l'ordre reste celui du Gantt (numéro de la référence). La **barre d'un parent est calculée** à partir de ses sous-éléments : début le plus tôt, fin la plus tardive, sous-éléments annulés exclus (même règle que la colonne « Dates cumulées » de la vue Arbre). Elle est dessinée à part (barre sombre aux bouts en crochet) et, dans la liste, la colonne « Fin » dit « dates calculées des sous-éléments » avec les **dates propres** du parent (celles de sa fiche, ou « sans dates propres »). Quand ces dates propres ne couvrent pas les sous-éléments, la barre et la liste portent la mention **« dates propres plus courtes »**. Ces dates calculées ne sont **jamais écrites** dans le parent. La barre d'un parent **ne se déplace pas et ne s'allonge pas** : à la souris comme au clavier (Alt + flèches, Alt + Maj + flèches), le geste est refusé, rien n'est écrit, et une phrase dit de changer les dates des sous-éléments, ou les dates propres du parent dans sa fiche. Un parent sans aucune date (ni propre, ni sous-élément daté) est listé sous « Non planifiés ».

Un bouton **▾ / ▸** devant chaque parent plie ou déplie ses sous-éléments (atteignable au clavier : Tab, puis Entrée ou Espace ; il dit « Replier R-12 » ou « Déplier R-12 » et s'il est ouvert). Le pli ne vaut que pour l'écran ouvert : il n'est enregistré nulle part. La barre d'un parent plié reste celle de tous ses sous-éléments. Aucun raccourci nouveau : abaisser ou remonter un élément se fait dans la vue Arbre de la Liste, pas dans le Gantt. Avec le filtre, un élément retenu garde ses parents visibles, marqués « hors filtre » ; la barre d'un parent reste celle de tous ses sous-éléments, filtrés ou non.

Les liens ne changent pas : un lien vers ou depuis un parent reste une flèche, comme avant. Le **chemin critique et les marges** se calculent toujours sur les **dates propres** de chaque élément, parent compris : la durée, les marges et « critique » de la ligne d'un parent sont celles de ses dates propres, pas de sa barre calculée. Un parent **successeur** d'un lien voit ses **dates propres repoussées** comme tout successeur ; sa **barre affichée reste celle de ses sous-éléments**, qui, eux, ne sont pas repoussés par ce lien. Un projet sans sous-élément s'affiche exactement comme avant.

Ces règles appliquent une **proposition** encore ouverte chez le propriétaire (dates d'un parent calculées et montrées, jamais écrites ; question 2 du chantier des sous-tâches). L'autre choix, des dates de parent qui suivent toujours les sous-éléments par écriture automatique, n'est pas fait. Le calcul du chemin critique n'est pas changé pour les parents (la proposition « seules les feuilles comptent » attend aussi la réponse du propriétaire).

**Lecture seule.** Dans une copie partielle, un projet qui n'est pas modifiable (clos, par exemple) ou pour un compte qui ne peut pas modifier les éléments (ou seulement certains), le Gantt se lit sans rien changer et une phrase le dit. Un compte qui ne lit pas les dépendances voit les barres sans flèche, avec une phrase.

Le Gantt fonctionne sans réseau : il n'appelle aucun serveur et n'emploie que les polices du logiciel. Il suit le thème clair ou sombre.

### Les sprints

La rubrique **« Suivi des sprints »** (famille « Piloter » du menu du projet) apparaît seulement si la méthode du projet déclare son **suivi agile**. Aucune méthode n'est agile « par défaut » : c'est la méthode qui dit quel type d'élément est le sprint, quel type porte des points, par quel champ, et quel champ range un élément dans un sprint. Les méthodes fournies ne le déclarent pas d'office : pour l'ajouter, créez un brouillon de la méthode dans **Méthodes**, ouvrez l'onglet « Types d'éléments », dépliez **« Suivi agile (sprints et points) »**, choisissez le type du sprint (il doit avoir une date de début, une date de fin et des statuts), le type qui porte les points, son champ de points (un nombre) et son champ « Sprint » (une référence vers le type du sprint). L'unité affichée (« points », « jours »…) et le nombre de sprints terminés pris dans la vélocité moyenne sont des **valeurs d'exemple, modifiables**. « Écrire le suivi agile dans le brouillon » ne fait que modifier le brouillon : rien n'est enregistré avant « Enregistrer le brouillon », et une méthode dont le suivi agile est incohérent ne se publie pas (« Vérifier » dit pourquoi). Si une méthode reçue d'ailleurs porte un suivi agile incohérent, la rubrique reste masquée, sans erreur.

**Totaux.** Pour chaque sprint : ses dates, son avancement, les points **engagés** (éléments rangés dans le sprint), **faits** (statut de catégorie « terminé ») et **restants**, et le nombre d'éléments sans points. Un élément **annulé** sort des totaux, et une phrase le dit. Sous le tableau, la liste des éléments de chaque sprint ; un clic sur un sprint ou un élément ouvre sa fiche. Pour ranger un élément dans un sprint, remplissez son champ « Sprint » dans sa fiche : la rubrique ne modifie rien. **Carnet hors sprint** : les points des éléments ni faits ni annulés qui ne sont rangés dans aucun sprint.

**Vélocité.** Points faits des sprints **terminés** (statut de catégorie « terminé »), en tableau et en barres « engagé / fait » (avec le tableau équivalent sous « Voir les données du graphique »), et la moyenne des derniers sprints terminés (leur nombre vient de la méthode). La vélocité se calcule d'après l'appartenance **actuelle** des éléments aux sprints.

**Burndown.** Choisissez un sprint (par défaut, celui en cours) : la courbe donne les points restants à la fin de chaque **jour de travail de l'équipe**, du début à la fin du sprint, et la **ligne idéale** (en pointillé, nommée dans la légende) descend du total à zéro. L'état de chaque jour est relu dans l'historique du projet : une transition, une migration de méthode, un retour arrière, une suppression ou une restauration comptent le jour où elles ont eu lieu (jour de votre poste). Les jours à venir ne sont pas dessinés (« À venir » dans le tableau). Une phrase sous le graphique résume le sprint et rappelle que le calcul porte sur les éléments et les points **actuels** du sprint. Si les jours de l'équipe ne se lisent pas, les jours calendaires sont pris et la phrase le dit. Un statut que la méthode actuelle ne connaît plus est compté comme restant, et la phrase le dit.

**Droits et copies.** Le burndown n'est lu que par un compte qui lit tout l'historique et tous les éléments du projet ; sinon, la phrase « Burndown indisponible : historique partiel » s'affiche et rien n'est demandé. Dans une copie partielle, les totaux ne portent que sur les éléments visibles dans votre périmètre, et une phrase le dit.

La rubrique fonctionne sans réseau et suit le thème clair ou sombre ; à l'impression, les tableaux des graphiques sont ouverts.

## Exporter une vue

Le bouton d’export d’une vue (**Exporter…**) enregistre la vue (voir plus bas le paragraphe sur l’ordre du fichier)
en `.xlsx`, `.ods`, `.csv` ou `.pdf`, hors du dossier de l’espace. Les valeurs sont écrites en texte, sans formule ; un
fichier existant n’est remplacé qu’après votre confirmation (décision R-41, `STATUS.md` UC-23).

**Dans les quatre vues, vous choisissez ce que vous exportez.** Quand ce que la vue affiche diffère de tout — un **filtre** est actif, ou des **cartes archivées** sont masquées —, la fenêtre pose la question « Que voulez-vous exporter ? » avec deux réponses et leur nombre de lignes (le nom de la vue change : « du tableau » pour le Kanban, « de la liste », « du calendrier », « du planning ») :

- **Toutes les lignes de la vue** (réponse proposée à chaque ouverture). Dans la **Liste**, ce sont les lignes **avec sa recherche et son masquage des éléments terminés ou annulés** (le libellé les nomme quand ils sont actifs), **sans le filtre**, cartes archivées comprises. Dans le **Kanban, le Calendrier et le Planning**, ce sont **toutes les lignes de la vue**, sans le filtre, cartes archivées comprises. Sans filtre actif ni carte archivée, le fichier est identique à celui d’avant.
- **Seulement ce qui est affiché** : exactement les lignes que le filtre retient. Cette réponse est grisée, avec sa raison, quand aucune ligne n’est affichée ou quand il y en a plus de 20 000.

Ce que « affiché » veut dire dans chaque vue : **Kanban** — les cartes dessinées dans les colonnes (une carte qui n’est dans aucune colonne affichée n’est pas comptée comme affichée) ; **Liste** — les lignes du tableau ; **Planning** — les lignes de la frise et celles de « Non planifiés » que le filtre retient ; **Calendrier** — tous les éléments que le filtre retient, **quel que soit le mois affiché** et même s’ils dépassent les quatre pastilles d’un jour, **éléments sans date compris** (ils ne sont pas dans la grille, mais ils sont dans le fichier : la phrase de tête le dit). Changer de mois ne change donc pas l’export.

La phrase de tête dit le nombre de lignes de chaque cas. Les nombres sont ceux de l’écran **au moment où vous ouvrez la fenêtre** : ils ne bougent pas fenêtre ouverte. Le choix revient à « tout » à chaque ouverture, et n’est pas gardé. Sans écart (ni filtre, ni cartes archivées), aucun choix n’est montré : la fenêtre dit combien de lignes seront exportées. Le texte du filtre n’est écrit ni dans le fichier ni dans son nom. Exporter ne change aucune donnée du projet ni aucun nombre.

**L’ordre du fichier.** Dans la Liste, le fichier suit les colonnes, l’ordre et les valeurs de l’écran. Dans le Kanban, le Calendrier et le Planning, le fichier est **la table de la vue** (références, titres, statuts…), **rangée par référence** : ce n’est ni l’ordre des colonnes du tableau ni celui des jours. Une vue qui n’a rien à dire de ses lignes (le Kanban d’un projet à méthode mixte, par exemple) exporte toutes ses lignes et ne promet rien sur le filtre.

![Exporter une vue, avec un filtre actif : deux réponses, deux nombres](images/l03-export-vue-choix.webp)

![Exporter une vue](images/l03-export-vue.webp)

## Le tableau de bord

Le **Tableau de bord** du projet est calculé sur les données réelles : avancement, éléments en retard, blocages,
prochaine action, décisions attendues, prochaine réunion, prochain jalon (méthodes à étapes), propositions en
attente, activité récente. Chaque élément cité s’ouvre d’un clic.

![Tableau de bord](images/09-cockpit.webp)

La méthode peut composer ce tableau de bord (encarts choisis, listes filtrées : voir le [chapitre 3](03-methodes-studio.md)).

Sous les encarts, la section **Répartition des cartes du tableau** compte les cartes de chaque tableau Kanban par colonne, par responsable et par étiquette ; elle ne change aucun nombre du projet (voir « Calendrier, Planning, Liste et tableau de bord »).

Vous pouvez aussi l’adapter pour vous : **Personnaliser le tableau de bord** permet de retirer un encart (case à
cocher) ou de le réordonner (**↑** / **↓**) ; **Enregistrer le tableau de bord** applique votre choix à tous vos
projets de cette méthode — la méthode elle-même reste inchangée —, **Revenir à la méthode** annule votre
personnalisation. Un encart que la méthode a ajouté depuis votre enregistrement est signalé « Nouveau dans la
méthode » ; si la méthode a changé de version depuis votre personnalisation, un bandeau vous invite à vérifier votre
tableau de bord. Si le nom interne de la méthode est trop long, la personnalisation n’est pas proposée et l’écran le
dit.

![Tableau de bord composé par la méthode](images/ec13-02-projet.webp)

### Météo et points d’avancement

L’encart **Météo du projet** montre la météo du dernier **point d’avancement** : un symbole et un mot — « ☀ Bon »,
« ⛅ À surveiller » ou « ⛈ En difficulté » —, la date du point, la dernière personne qui l’a modifié (à défaut, celle qui
l’a fait) et son commentaire. Sans point, il affiche
« Aucun point d’avancement. ». Le bouton **Points d’avancement** ouvre la rubrique du même nom (famille « Piloter » du menu du projet).

La météo est **choisie par la personne** qui fait le point : le logiciel ne la calcule jamais et n’en propose aucune
d’avance ; les retards et l’avancement restent à côté, dans les autres encarts. Pour faire un point : **Nouveau point**,
la date (aujourd’hui par défaut), la météo, un commentaire facultatif (2 000 signes au plus), puis **Enregistrer le
point**. Plusieurs points le même jour sont permis ; le plus récent donne la météo du projet.

À l’enregistrement, le logiciel garde un **cliché** du projet à cette date : pour chaque élément non supprimé, sa
référence, son titre, son type, s’il est à faire, en cours, terminé ou annulé, et son échéance — aucun autre champ, aucun
nom. Ce cliché ne change plus. **Modifier la météo** ne change que la météo et le commentaire ; si quelqu’un l’a modifiée
entre-temps, l’enregistrement est refusé et il faut recharger. Une personne ne voit du cliché que les éléments qu’elle
peut lire aujourd’hui. Le cliché garde aussi ce que son auteur pouvait lire : si deux points ont été faits par des personnes
aux droits différents, « fait depuis le dernier point » ne compare que les éléments lisibles lors des deux points et le dit ;
s’il n’y a rien de comparable, ou si vous ne lisez aucun élément du projet, la partie reste « à compléter ».

Faire ou modifier un point demande le droit de modifier le projet ; un projet clos ne reçoit plus de point, mais ses
points se lisent. En équipe, un point fait sur un poste arrive sur les autres avec son cliché, tel qu’il a été pris.

Chaque point propose **Préparer le rapport** : la rubrique « Communications » (voir le [chapitre 15](15-communications.md)) s’ouvre
sur ce point et en reprend seulement les valeurs, avec le bandeau « Rapport du point du JJ/MM/AAAA » et le texte « Rapport d’avancement
ou de comité » déjà choisi (ou prêt à ajouter) ; ouvert directement, il reprend le dernier point. Les retards, éléments bloqués, décisions attendues, risques ouverts et écarts à la référence
(en jours de travail de l’équipe, comme la rubrique « Références ») sont gardés au jour du point et ne changent plus ; un point plus
ancien qui ne les a pas porte la mention **Historique incomplet** et ces parties restent « à compléter », jamais remplies avec les
données du jour. Un point fait par une personne qui ne lisait pas tout le projet laisse de même « à compléter » les parties qu’elle
ne pouvait pas voir entières, pour tout lecteur, et le rapport le dit. Le point garde un seul nom : celui de la **personne
responsable de chaque élément en retard**, tel qu’il est écrit dans l’élément le jour du point (une personne de l’équipe ou un nom
saisi, sans compte). Le Word et le PDF disent « responsable : Marie Martin », le tableau « Retards » du diaporama a sa colonne
« Responsable », et « Préparer le rapport » propose la relance de cette personne. Si l’action est réaffectée après le point, le point
garde le nom du jour du point. Aucun autre nom n’est gardé (ni pour les blocages ni pour les décisions). Un point fait avant cette
règle n’a pas ces noms : son diaporama n’a pas de colonne « Responsable » et les retards d’un responsable y restent « à compléter ».
Vous ne voyez que le nom des éléments que vous lisez. Dans un export anonymisé, ce nom prend le même pseudonyme que dans
l’élément ; limite : un nom saisi à la main (qui n’est pas une personne de l’équipe) puis remplacé dans l’élément reste en clair
dans l’export anonymisé, comme il le reste déjà dans l’historique de l’élément. Chaque point propose aussi **Exporter en Word** et **Exporter le diaporama**. Le diaporama est une présentation PowerPoint neutre produite par le
logiciel, avec les mêmes données que le rapport, une diapositive par partie : titre et météo, fait depuis le dernier point,
avancement, retards (tableau), éléments bloqués, écarts, risques ouverts, décisions attendues, prochaines échéances. Il
n’utilise pas le modèle PowerPoint de votre organisation : pour cela, la génération de documents depuis un modèle reste
disponible (rubrique « Documents »). Le fichier est enregistré à l’endroit choisi, hors du dossier de l’espace ; il ne contient
ni lien ni macro, et des images seulement si vous en ajoutez (ci-dessous). L’avancement y est une tuile datée : « Arrêté au » jour du point (valeur de ce jour-là), avec sa
source.

**Notes et images du diaporama…** prépare le diaporama de ce point : vos notes de l’orateur, diapositive par diapositive (et, si vous
le cochez, la provenance des données), la frise des jalons du point, le graphique du budget, une photo ou un schéma du projet. Chaque
image demande un texte de remplacement, lu par un lecteur d’écran. Ces choix servent à « Exporter le diaporama » et à « Diffuser… »
en diaporama (voir ci-dessous). Une photo de plus de 1 Mio, ou un fichier qui n’est pas une image PNG ou JPEG, est refusé.
Sans ces choix, le diaporama est celui d’avant, sans notes d’orateur. Ces choix sont gardés avec le point : vous les retrouvez en
rouvrant « Notes et images du diaporama… ». Une fois le point diffusé en diaporama, ils sont ceux de la diffusion et se lisent
seulement ; corrigez alors le diaporama diffusé dans « Documents », « Modifier dans Project OS » (ordre des diapositives, notes, texte).
Un compte qui ne lit pas tout le projet et ses totaux du budget ne voit pas ces choix et ne peut pas les changer.

**Préparer la réunion de comité…** ouvre la rubrique « Réunions » sur ce point : la prochaine réunion ouverte à venir est proposée (choisissez-en
une autre, ou une nouvelle réunion). Les décisions attendues du point sont ajoutées à l’ordre du jour, et ses pièces sont jointes au
dossier de séance à leur version du point (d’un document diffusé plusieurs fois, la dernière édition diffusée, à sa version). Voir le
[chapitre 9](09-reunions-enregistrements.md).

En faisant le point, vous pouvez cocher des **pièces** (documents du projet que vous lisez) : le point garde un lien vers chacune et
le numéro de sa version, sans copier son contenu. **Voir la photographie** montre, datés du jour du point et sans plus changer, ses
indicateurs de comité (valeur, unité, date d’arrêté, règle, exclusions et sources que votre compte lit) et ses pièces, repris à la
fin du Word et du PDF et dans le diaporama ; le tableau de bord, lui, montre le pilotage du jour (« Aujourd’hui »). Une pièce
supprimée après le point y est dite « supprimée depuis le point », sans son titre ; un document coché qui disparaît pendant que
vous remplissez le point reste affiché avec ce qui lui arrive : décochez-le pour enregistrer.

**Diffuser…**, sur chaque point (si votre compte peut changer le point et ranger des documents dans le projet), garde l’**édition
diffusée** avec le point : choisissez le format (PDF par défaut, Word ou diaporama) et l’emplacement du fichier ; Project OS écrit
l’export, le range comme document du projet (le premier type « document » de la méthode ; une nouvelle diffusion du même point
**dans le même format** en fait une nouvelle version du même document, sauf s’il est archivé ; dans un autre format, c’est un nouveau
document, la fenêtre le dit), vérifie que le fichier rangé a la même empreinte que le fichier écrit, puis le rattache au point. Ce
n’est pas une approbation : aucun état, aucun visa ni aucune décision n’est posé. Le document rangé est un document ordinaire,
créé à l’état initial de son type (« En rédaction » dans les méthodes de la bibliothèque), mais ce n’est **pas un document prévu par
la méthode** : il **ne compte pas** dans l’**avancement** : ni dans l’encart « Avancement », à l’écran et dans l’export du tableau de
bord, ni dans les valeurs figées des points suivants (s’il a une échéance dépassée, le tableau de bord le compte encore parmi les retards) ; la fenêtre le rappelle, et sous « Avancement » une phrase le dit (« 1 édition
diffusée d’un point n’est pas comptée : ce n’est pas un document prévu par la méthode ») ; le fichier exporté du tableau de bord (PDF ou classeur) reprend cette phrase sous le tableau « Avancement », ou, si la lecture des points a échoué, la phrase de l’écran pour ce cas. Si le projet a un document prévu par la méthode qui a déjà un fichier du format choisi (par exemple « Rapport de comité » en Word), la
fenêtre propose une case « Ranger comme nouvelle version de « Rapport de comité » (document prévu par la méthode) », décochée par
défaut. Cochée, elle prévient avant d’écrire : la nouvelle version fait apparaître le document dans « Documents à examiner » s’il était
validé, et si la méthode exige le visa de la version courante, le jalon attendra le visa de cette version. L’édition devient alors la
nouvelle version de ce document : elle compte dans l’avancement, et aucun document n’est ajouté. Un document prévu par la méthode qui
n’a pas encore de fichier, ou un fichier d’un autre format, est dit « non proposé ». Si vous diffusez de nouveau le même point dans le
même format, la fenêtre reprend ce document, case cochée et grisée (« Rangée comme nouvelle version de « Rapport de comité » (déjà
choisi pour ce point) »), avec le même avertissement ; si votre compte ne peut plus y ranger une version, la fenêtre le dit et range le
fichier comme nouveau document. Si le document est archivé ou supprimé entre-temps, ou si son fichier a été modifié hors de Project OS
(ouvert dans Word, par exemple), la diffusion est refusée avant que le fichier ne soit écrit. Si la lecture des points du projet échoue, rien n’est retiré et
l’encart le dit. Un point fait avant cette règle garde ses comptes tels qu’ils étaient. L’« Avancement global » du **portefeuille** (et la
ligne du projet) et les nombres d’éléments terminés et ouverts repris à la **génération des documents** appliquent la même règle : ils
donnent le même nombre que l’encart « Avancement » du projet. Si un point est supprimé, ses éditions
redeviennent des documents ordinaires et comptent de nouveau. Ne changez l’état de l’édition que si c’est votre décision ; une fois validé, une nouvelle diffusion le fait apparaître dans « Documents à examiner ». Si le rattachement échoue (point modifié entre-temps,
par exemple), le fichier reste rangé et **Réessayer le rattachement** le rattache sans exporter ni ranger de nouveau. Dans **Voir la
photographie**, la partie « Éditions diffusées » donne chaque version (fichier, date, début de l’empreinte) et **Consulter** l’ouvre
dans la visionneuse. **Ajouter des pièces…** lie au point, après coup, d’autres documents du projet : ce sont les « Pièces ajoutées
après le point », à part des pièces cochées en faisant le point, reprises à la fin du Word et du PDF et dans le diaporama. Vous ne
voyez que les éditions et pièces des documents que vous lisez ; une édition dont le document a été supprimé est dite « 1 édition
supprimée » au seul compte qui lit tout le projet, sans son titre.

### Exporter ou imprimer le tableau de bord

**Exporter…**, en haut à droite du tableau de bord, enregistre le tableau de bord du jour dans un fichier : choisissez
**PDF** (page A4 en hauteur, à imprimer ou à joindre) ou **Excel (.xlsx)** (une feuille, les tableaux l’un sous l’autre,
toutes les valeurs écrites comme du texte), puis l’emplacement. Le fichier reprend l’avancement par type, la prochaine
action, la prochaine réunion, le prochain jalon, les éléments en retard, les blocages et les décisions attendues —
**listes complètes**, alors que l’écran n’en montre que les premières —, puis les encarts des modules que l’écran affiche :
la **météo du projet** (météo, date et auteur du dernier point, commentaire, comme l’encart), les **risques principaux**, le
**budget**, les **marchés et achats** (marchés ouverts, consommé, facturé et toutes les alertes, mêmes chiffres que l’encart)
et les **documents à examiner**. Un encart affiché que votre compte ne lit pas est bien dans le fichier, avec la phrase de
l’écran (par exemple « Votre compte ne lit pas le budget de ce projet. ») ; rien n’est lu à sa place. Les nombres sont
recalculés au moment de l’export, sur les seuls éléments
que votre compte lit : un élément que vous ne voyez pas n’est jamais dans le fichier. Le fichier suit **la disposition que
vous voyez** : les encarts de la méthode (listes de vues comprises, en entier), dans votre ordre, sans ceux que vous avez
masqués par « Personnaliser le tableau de bord », avec « À vérifier », les propositions à valider (avec leur origine), les
dernières modifications (huit au plus, comme l’écran) et les documents à examiner (tous, l’écran n’en montre que cinq).
Le graphique du budget est dans le PDF, après les tableaux, suivi de son tableau de valeurs ; dans le classeur Excel, ses
valeurs sont un tableau (sans image ni formule) ; si votre compte ne lit pas le budget, ni le graphique ni ses valeurs ne
sont dans le fichier. Si la méthode suit la charge, le tableau « Avancement » est suivi des **quatre mesures** de l’encart
(éléments terminés, part de la charge prévue portée par les éléments terminés, charge réalisée, reste à faire), chacune avec sa
valeur, son unité, sa date d’arrêté (jour de l’export), sa règle, ses exclusions et ses sources, puis des remarques de l’encart ;
si les temps saisis ne se lisent pas, la charge réalisée et le reste à faire sont dits non lus, jamais 0. Limite : la section « Répartition des cartes du tableau », sous les encarts, n’est pas dans le fichier. Le fichier est enregistré hors du dossier de l’espace ; un fichier
existant n’est remplacé que si vous l’avez confirmé. Le bouton n’apparaît que si votre compte peut exporter.

**Imprimer**, à côté, imprime l’écran du tableau de bord par la fenêtre d’impression de votre système (choix de
l’imprimante, ou « Enregistrer au format PDF ») : seule la partie du tableau de bord est imprimée, sous un titre avec le
nom du projet et la date ; le menu, la barre des parties et les boutons ne sortent pas. Les graphiques sont imprimés,
avec leurs tableaux de données ouverts. En thème sombre, le texte est imprimé en foncé sur la page claire. Un tableau de
bord plus long qu’une page continue sur les pages suivantes. L’impression ne lit et n’écrit rien. Essayé sous Linux par le
chantier (fenêtre d’impression remplacée par une sonde, rendu imprimé de Chromium relu) ; la fenêtre d’impression réelle
sous Windows n’est pas encore vérifiée.

## Fiche projet et historique

La rubrique **Fiche projet** regroupe les informations du projet (code, objectif, dates…), éventuellement en sections, et
les commandes de migration, de clôture et de suppression. La rubrique **Historique** retrace chaque modification avec son auteur ; cet historique
est conservé après redémarrage. Dans l’Historique, la case **Commentaires uniquement** n’affiche que les commentaires et le bouton
**Afficher plus** lit plus loin dans le passé (voir le guide de l’historique).

![Fiche projet en sections](images/ec10-02-fiche.webp)

![Historique après redémarrage](images/08-historique-apres-redemarrage.webp)

## Éléments supprimés

Quand vous supprimez un élément depuis sa fiche, rien n’est effacé : il quitte les vues et le tableau de bord, et se
retrouve dans la rubrique **Éléments supprimés** du projet (famille « Produire » du menu du projet). Le message de
confirmation de la suppression le rappelle : « Vous pourrez le restaurer depuis la rubrique « Éléments supprimés » du
projet. »

Chaque ligne indique la référence, le titre, le type, puis « le … par … » (la date et le nom de la personne qui l’a
supprimé). Le bouton **Restaurer** (nommé avec la référence, par exemple « Restaurer A-1 ») remet l’élément en place en
un clic, sans confirmation : il retrouve sa référence, son état, ses valeurs, ses cases à cocher et ses dépendances, et
reparaît dans toutes ses vues. Un message dit où il est revenu : « A-1 « Titre » est revenu dans le projet « Nom ». ».
Les boutons **Ce projet** et **Tous les projets** choisissent l’étendue de la liste.

**Ouvrir la fiche d’un élément supprimé.** Trois chemins mènent à sa fiche, qui montre « Cet élément a été supprimé le … »
et le bouton **Restaurer** (« Restaurer A-1 »). Depuis la rubrique, le bouton **Ouvrir** (« Ouvrir A-1 ») de la ligne.
Depuis l’**Historique** du projet, la ligne de l’élément supprimé est un bouton. Par un lien direct (une référence ouverte
depuis un autre écran), la fiche s’ouvre si l’élément appartient au projet demandé. Restaurer depuis la fiche remet
l’élément en place : la ligne disparaît de la rubrique et le focus passe à la ligne suivante, ou au titre de la rubrique
quand il n’en reste plus. Ouvrir une fiche n’écrit rien. Dans la fiche d’un élément supprimé, enregistrer un changement
est refusé : « Cet élément est supprimé : restaurez-le avant de le modifier. »

- Dans un projet clôturé ou archivé, « Restaurer » est désactivé et l’écran en dit la raison : rouvrez ou désarchivez le
  projet d’abord.
- Si votre compte n’a pas le droit de restaurer, le bouton est désactivé et l’écran le dit ; la lecture de la rubrique
  n’inscrit aucun refus au Journal. Dans la fiche d’un élément supprimé, un compte qui ne peut pas restaurer voit la phrase
  « Votre compte ne peut pas restaurer d’élément dans ce projet. » et n’a pas le bouton.
- Seul un compte qui lit **tout le projet** peut ouvrir la fiche d’un élément supprimé. Un compte à lecture partielle ou
  limitée à un type n’a ni bouton ni lien pour cela ; pour un lien direct qui échoue (élément d’un autre projet,
  inexistant ou refusé), l’écran affiche le même message habituel, sans dire si l’élément existe. Une copie partielle ne
  reçoit jamais d’élément supprimé.
- Dans un projet supprimé, aucune fiche ne s’ouvre : restaurez d’abord le projet ; la fiche ouverte pendant que le projet
  est supprimé est fermée et ne se rouvre pas toute seule.
- Seuls les éléments supprimés depuis leur fiche se retrouvent ici. Les dépendances retirées, les cases à cocher
  retirées, les points d’ordre du jour, les participants et les pièces jointes d’une réunion supprimés ne passent pas
  par cette rubrique.
- Rien ne s’efface tout seul. **Supprimer définitivement** (sur une ligne) et **Vider la corbeille** (toute la rubrique)
  effacent pour de bon les éléments choisis, leurs pièces jointes, commentaires et fichiers ; l’Historique garde la ligne
  de chaque geste, sans son contenu. Un projet clôturé, archivé ou prêté se rouvre d’abord ; la corbeille d’un projet
  supprimé (resté actif) se vide aussi (D-326, D-379). Un projet entier s’efface depuis « Projets supprimés » : voir
  « Supprimer un projet » ci-dessous.
- L’Historique du projet garde la suppression puis la restauration.

## Supprimer un projet

Pour retirer un projet de vos listes, ouvrez sa **Fiche projet** et descendez à la section **Supprimer ce projet**. Le
bouton **Supprimer le projet…** (nommé avec le projet) ouvre une fenêtre qui rappelle ce qui disparaît et ce qui reste ;
elle s’ouvre sur **Annuler**, et **Échap** la ferme sans rien faire. Un projet actif, clôturé ou archivé peut être
supprimé : il garde son statut, et le retrouve quand vous le restaurez.

**Ce qui disparaît.** Le projet n’apparaît plus dans la page « Projets » (rubriques « Actifs », « Clôturés »,
« Archivés » et « Tous »), le menu des projets, « Mon travail », les rappels, le portefeuille, les réunions, la liste
des enregistrements et les formulaires qui proposent des projets. Il ne peut plus être modifié tant qu’il est
supprimé : toute écriture est refusée avec la phrase « Ce projet est supprimé : restaurez-le avant de le modifier. ».
Son code reste pris tant qu’il n’est pas effacé définitivement : créer un autre projet avec le même code est refusé, et la
phrase le dit.

**Ce qui reste.** **Supprimer n’efface rien.** L’historique du projet et du Journal, les éléments, les documents du
dossier partagé (jamais touchés), les enregistrements et les transcriptions (ils restent sur le poste ; seul le réglage de
conservation en efface), la place sur le disque, les sauvegardes déjà faites et l’exportation complète : tout y est encore.
Une capture audio en cours doit être arrêtée avant la suppression, ou après la restauration du projet : tant que le
projet est supprimé, elle ne peut pas être arrêtée en enregistrement (le fichier de la capture reste intact).

**Le retrouver et le restaurer.** Dès qu’au moins un projet est supprimé, la page « Projets » montre une rubrique
**Supprimés (N)** après « Tous ». Elle liste chaque projet avec « le … par … » (la date et la personne), son statut écrit
en toutes lettres, et un bouton **Restaurer** nommé avec le projet. Le bouton agit en un clic, sans confirmation ; un
message dit où le projet est revenu et il retrouve son statut. Un lien direct vers un projet supprimé, ou un projet
supprimé pendant que vous le regardez (même depuis un autre poste), n’affiche qu’un avis avec **Restaurer le projet** et
**Retour aux projets**.

**En équipe.** Comme pour archiver, la suppression et la restauration sont réservées à l’administrateur, au
« Responsable de projet », au partage « Modification » et au « Propriétaire » **de ce projet** ; le Contributeur, le
Valideur et l’Observateur n’ont ni la section ni la rubrique, et l’écran le dit sans inscrire de refus au Journal. Un compte
à lecture limitée ne reçoit ni le nom ni la copie d’un projet supprimé. **Tous les postes doivent être à jour** avant
d’employer la suppression d’un projet : un poste plus ancien ne sait pas la rejouer.

**L’effacer définitivement** (D-379). Dans la rubrique **Supprimés**, **Effacer définitivement…** (nommé avec le projet)
ouvre une fenêtre qui dit ce qui part ; le bouton **Effacer définitivement** n’agit qu’une fois le **nom du projet tapé**
exactement. Le projet, ses éléments, documents, pièces jointes, réunions, enregistrements et le contenu de son historique
sont effacés de l’espace et du disque, en un seul geste (tout ou rien, même en cas de panne au milieu) ; les liens d’autres
projets vers lui partent aussi, comme le fichier d’origine de ses imports ; son **code redevient libre**. Le
portefeuille garde ses demandes et arbitrages, sans le projet : la demande devenue ce projet redevient « acceptée », et
l’arbitrage perd la ligne du projet et ses entrées de priorité (le texte de la décision, écrit par vous, n’est pas
réécrit). Le Journal garde la suite de ses lignes sans leur contenu,
et une ligne « Projet effacé définitivement » avec la date, la personne et le nombre d’éléments, **sans le nom**. Les
sauvegardes déjà faites gardent leur copie jusqu’à leur remplacement ; les documents rangés dans un dossier partagé hors
de l’espace ne sont pas touchés. Un projet clôturé ou archivé se restaure et se rouvre avant de pouvoir être effacé.

**Ce qui n’est pas fait.** Aucun délai d’effacement automatique : un projet supprimé reste supprimé jusqu’à ce que vous
le restauriez ou l’effaciez. Tant qu’il est seulement supprimé, les dépendances d’autres projets vers lui ne sont pas retirées. Tant que le projet est
supprimé, la fiche d’un de ses éléments supprimés ne s’ouvre pas (restaurez d’abord le projet) ; ensuite, elle s’ouvre par
l’Historique, la rubrique « Éléments supprimés » ou un lien direct, comme décrit dans « Éléments supprimés ».

**Ce qui n’est pas essayé.** Windows, une vraie personne devant l’écran, un lecteur d’écran, deux postes réels (les
essais simulent deux postes et un point dans un seul processus) et la migration de la base d’un espace réel : seuls des
espaces construits par les essais ont été migrés.

## Favoris, récents et recherche d'un projet

La page « Projets » garde pour vous trois raccourcis. Ils ne changent rien aux projets.

**Favoris.** Sous chaque projet, le bouton « Mettre en favori » (devenu « Retirer des favoris » une fois le projet gardé) l'ajoute au bloc « Favoris », tout en haut de la page. Vous pouvez garder 30 projets au plus. Un projet clôturé ou archivé reste dans vos favoris et s'y montre avec son statut, même quand le choix « Actifs » est pris.

**Récents.** Le bloc « Récents » montre les 8 derniers projets que vous avez ouverts, le dernier en tête. Un projet compte quand vous entrez dans sa page ; le rouvrir quand il est déjà en tête ne change rien. Le bouton « Vider les récents » vide la liste.

**Chercher un projet.** Dès que la liste compte 6 projets, un champ « Chercher un projet » apparaît. Il cherche dans le nom et dans le code du projet, sans tenir compte des majuscules ni des accents ; tous les mots tapés doivent s'y trouver, dans l'ordre que vous voulez. Il s'ajoute au choix « Actifs / Clôturés / Archivés / Tous ». Pendant la recherche, les blocs « Favoris » et « Récents » sont cachés ; la touche Échap vide le champ. Il ne cherche pas dans les cartes, les réunions ni les commentaires.

**Ce qui ne change pas.** Ni le projet, ni son avancement, ni le tableau de bord, ni les rappels, ni les nombres, ni le Journal : un favori ou un récent n'écrit rien dans un projet.

**À qui sont-ils ?** À vous seul : une autre personne qui se sert du même espace a ses propres favoris. Ils ne partent pas avec le fichier d'un projet. Un projet supprimé disparaît de vos blocs et y revient quand vous le restaurez ; un projet que votre compte ne peut pas voir n'y apparaît jamais.

## Imprimer un tableau en colonnes

Dans le menu du tableau, **« Imprimer en colonnes… »** écrit un fichier PDF en paysage où chaque colonne du tableau est une colonne de la page. Les colonnes sont imprimées **cinq par cinq** : un tableau titré « Colonnes 1 à 5 », puis, dessous, « Colonnes 6 à 10 », et ainsi de suite (« Colonne 6 » quand il ne reste qu'une colonne). Chaque carte porte son **numéro**, son **titre** et son **échéance** écrite en date lisible (« 15 octobre 2031 ») ; une colonne plus courte laisse des cases vides. Aucun saut de page n'est forcé entre deux tableaux : ils s'enchaînent tant que cela tient sur la page.

**Ce que le PDF contient : ce que l'écran montre.** La fenêtre le dit avant le clic : « Seront imprimées : 12 cartes dans 4 colonnes. »
- les cartes **masquées par le filtre** ne sont pas imprimées (la fenêtre donne leur nombre quand un filtre est actif) ;
- les cartes **archivées** ne sont pas imprimées ;
- les colonnes **repliées** sont imprimées (replier n'est pas filtrer).

On imprime 30 colonnes, 500 cartes par colonne et 2 000 cartes au plus à la fois ; au-delà, la fenêtre le dit et propose de filtrer. S'il n'y a aucune carte à imprimer, elle le dit aussi.

**Où est le fichier.** Vous choisissez l'emplacement dans la fenêtre d'enregistrement du système. L'impression ne remplace un fichier existant que si vous l'avez confirmé dans cette fenêtre ; elle n'écrit jamais dans le dossier de l'espace.

**Ce qui ne change pas.** L'impression est une lecture : aucune carte, aucun nombre, aucun événement du Journal ne change. Elle est offerte aussi sur un projet clos ou archivé, pas sur une copie reçue en lecture seule. Un compte qui ne peut pas lire le tableau lui-même (l'écran est alors en repli, sans colonne) n'a pas l'entrée ; une carte que le compte ne lit pas n'est jamais imprimée.

**Ce qui n'est pas essayé.** Windows, une imprimante réelle, un tableau de plusieurs milliers de cartes.

## Les schémas

La rubrique **Schémas** d’un projet sert à dessiner, au choix :

- une **carte d’idées** : une idée centrale et ses branches ;
- une **procédure** : des étapes, des décisions, un début et une fin, rangés par acteur ;
- un **tableau blanc** : des formes, des notes, du texte, des flèches et des tracés à main levée, posés librement (voir
  « Le tableau blanc », plus bas).

Il est présent dès que la méthode du projet a un type de document.

Un schéma est un **document du projet**. Il se retrouve donc aussi dans la rubrique « Documents », avec ses versions.
**Chaque enregistrement fait une nouvelle version** ; les versions précédentes sont gardées.

### Créer un schéma

1. Ouvrez la rubrique **Schémas**, puis cliquez sur **Nouveau schéma**.
2. Donnez un titre et choisissez la sorte : **Carte d’idées**, **Procédure** ou **Tableau blanc**. Si la méthode a
   plusieurs types de document, choisissez-en un.
3. Cliquez sur **Créer le schéma** : il s’ouvre avec son premier nœud (le titre, pour une carte ; « Début », pour une
   procédure) ; un tableau blanc s’ouvre vide.

### Ce que montre l’écran

- À gauche, le **dessin**. Un nœud se déplace à la souris ; un lien se tire d’un nœud vers un autre.
- À droite, le **plan du schéma** : la même carte, en liste. Il est toujours présent et se lit avec un lecteur
  d’écran. C’est lui qui porte la sélection.
- Sous le plan, le **nœud choisi** : son libellé, sa couleur, la tâche reliée, ses liens.

### Tout faire au clavier

Placez-vous dans le plan du schéma (touche Tab), puis :

| Geste | Touches |
|---|---|
| Choisir un nœud | flèches haut et bas |
| Ajouter une branche sous le nœud choisi | Alt + N, saisir le libellé, Entrée |
| Renommer | F2, saisir, Entrée (Échap abandonne) |
| Relier à un autre nœud | Alt + L, choisir le nœud, puis « Relier » |
| Déplacer | Alt + flèches (avec Maj : grand pas) |
| Supprimer | Suppr |
| Annuler le dernier changement | Ctrl + Z |
| Enregistrer | Ctrl + S |

Chaque changement est annoncé par une courte phrase au-dessus du dessin. **Disposer automatiquement** range la carte
de gauche à droite.

Supprimer une branche supprime aussi ses sous-branches ; l’application le demande d’abord.

### Relier une branche à une tâche

Dans « Nœud choisi », la liste **Tâche reliée** propose les tâches du projet. La branche montre alors la référence et
le titre de la tâche, et **ce titre suit la tâche** quand elle est renommée.

- Le schéma ne garde qu’un **lien** vers la tâche, jamais son titre. Le plan rangé pour la recherche ne le contient pas
  non plus.
- Une tâche supprimée, ou que votre compte ne peut pas lire, s’affiche « Tâche non accessible », sans rien dire de plus.
- Une branche peut rester libre : « Aucune (branche libre) ».
- Une branche « fille » ne crée pas de sous-tâche : le lien dit seulement « cette branche désigne cette tâche ».

**Créer une tâche depuis une branche.** Pour une branche libre, « Créer une tâche depuis cette branche » propose de créer
la tâche dans le projet : choisissez son type, puis « Créer la tâche et relier la branche ». Le libellé de la branche
devient le titre de la tâche. Deux opérations se suivent : la tâche est créée, puis le schéma est enregistré avec son
lien (et avec vos changements en cours). Elles ne forment pas un tout : si l’enregistrement du schéma est refusé, **la
tâche existe quand même** ; l’écran le dit, montre la branche reliée et vous laisse enregistrer de nouveau.

### Dessiner une procédure

Une procédure se lit par ses liens, dans le sens des flèches.

- **Ajouter une étape** (Alt + N) crée l’étape suivante, reliée à l’étape choisie et placée dans le même couloir.
- **Forme** donne son rôle à un nœud : **Début** et **Fin** sont arrondis (la fin a un trait épais), **Décision** est un
  losange, **Étape** un rectangle.
- Une décision a plusieurs sorties : reliez-la à chaque suite (« Relier à »), puis donnez un libellé à chaque lien
  (« Oui », « Non »). Un lien peut revenir à une étape précédente.
- **Couloirs** : ajoutez un couloir par acteur dans le panneau « Couloirs », puis rangez chaque étape dans le sien
  (« Couloir (acteur) »). Retirer un couloir garde ses étapes, sans couloir.
- **Disposer automatiquement** range la procédure de gauche à droite et chaque couloir en bande.

Le plan numérote les étapes dans l’ordre de lecture et écrit les décisions en clair : « 7. Décision : Avis favorable ?
(couloir : Direction) — si « Oui » alors étape 8 ; si « Non » alors étape 4 ».

### Le tableau blanc

Un tableau blanc se dessine librement : rien n’est rangé automatiquement. Il est enregistré, versionné, exporté et
imprimé comme les autres schémas.

**Ce que montre l’écran.** En haut, **Ajouter** (note, texte, rectangle, ellipse, losange) et les **outils** :

- **Sélection** : choisir un élément, le déplacer, le redimensionner par ses poignées, tirer une flèche d’un élément vers
  un autre ; glisser le fond déplace la vue ; la molette et les boutons en bas du dessin zooment.
- **Rectangle**, **Ellipse**, **Losange**, **Note**, **Texte** : un clic dans le dessin pose l’élément ; l’outil revient
  ensuite sur « Sélection » et le texte de l’élément est prêt à être tapé.
- **Flèche** : un clic sur un élément, puis sur un autre.
- **Crayon** : un tracé à main levée, à la souris, au stylet ou au doigt, avec la couleur et l’épaisseur choisies
  (fin, moyen, épais). Un tracé très long est coupé et l’écran le dit sous le dessin.
- **Gomme** : un clic sur un tracé le retire entier.

À droite, le **plan du tableau blanc** : les textes des éléments de haut en bas, puis de gauche à droite ; les flèches
(« A → B ») ; puis le nombre de tracés à main levée, qui n’ont pas d’équivalent en texte. Sous le plan, l’**élément
choisi** : son texte, sa couleur, la tâche reliée (pour une note), ses flèches.

**Notes.** Une note est jaune tant qu’on ne lui donne pas d’autre couleur, et son texte peut tenir sur plusieurs lignes
(30 lignes et 2 000 signes au plus). Dans le texte d’une note, **Entrée fait un retour à la ligne** ; **Ctrl + Entrée**
valide, Échap abandonne. Les lignes vides au début et à la fin d’une note sont retirées à l’enregistrement. Une note peut
désigner une tâche du projet (« Tâche reliée »), comme une branche de carte d’idées : seul le lien est rangé, et le
titre suit la tâche. Une forme ou un texte reste libre.

**Au clavier**, depuis le plan du tableau blanc :

| Geste | Touches |
|---|---|
| Choisir un élément | flèches haut et bas |
| Ajouter une note, un texte ou une forme | Alt + N, flèches gauche et droite pour choisir, Entrée |
| Modifier le texte | F2, saisir, Entrée (dans une note : Ctrl + Entrée) |
| Tirer une flèche vers un autre élément | Alt + L, choisir l’élément, puis « Relier » |
| Déplacer | Alt + flèches (avec Maj : grand pas) |
| Supprimer (avec ses flèches) | Suppr |
| Annuler le dernier changement | Ctrl + Z |
| Enregistrer | Ctrl + S |

**Le crayon n’a pas d’équivalent au clavier** : un tracé se dessine à la souris, au stylet ou au doigt. Tout le reste se
fait aussi au clavier. L’écran le rappelle sous les outils.

**Exports.** **SVG**, **PDF** et **PNG**, comme les autres schémas. L’export pour Visio (.vsdx) n’est pas proposé pour
un tableau blanc.

**Limites.**

- **Images** : un tableau blanc reçoit des images **PNG** et **JPEG**, par collage (Ctrl + V) ou par dépôt d’**un seul
  fichier** à la fois. L’image est posée au centre de la vue (collage) ou là où elle est déposée, sous les notes, les
  formes et les tracés. Elle se choisit dans le plan ou à la souris, se décrit (F2 : la description est lue par le
  lecteur d’écran et écrite dans le plan), se déplace (Alt + flèches, souris), change de taille (largeur et hauteur, dans
  le panneau), se supprime (Suppr) et s’annule (Ctrl + Z). Aucune flèche ne part d’une image ni n’y arrive.
- **Bornes des images** : 1 Mio par image, 2 Mio et 20 images par tableau blanc, 4 096 points de côté par image, et
  environ 33 millions de points en tout (deux images de 4 096 × 4 096). Le type est jugé par le contenu du fichier, pas
  par son nom : un SVG, un GIF, un WebP ou un PDF sont refusés, et l’application dit pourquoi (« Collage refusé : … »,
  « Dépôt refusé : … »).
- **Métadonnées retirées** : l’image est redessinée avant d’être rangée. L’auteur, la date, la position GPS, le profil
  de couleur et les commentaires du fichier d’origine ne sont pas gardés. Un JPEG reste un JPEG (qualité 90 %), un PNG
  reste un PNG. Comme le profil de couleur est retiré, les couleurs d’une photo à profil large peuvent changer très
  légèrement.
- **Aucune image distante** : une adresse collée ou déposée, ou une image copiée depuis une page web (elle porte son
  adresse), n’est jamais suivie ni chargée. Enregistrez d’abord l’image, ou faites une capture d’écran, puis collez le
  fichier.
- **Une image peut montrer des noms** (une capture d’écran, une photo de tableau) : l’application ne les voit pas. Seule
  sa description est un texte, remplacé comme les autres par l’export anonymisé. L’image voyage avec le document :
  elle est dans la sauvegarde complète et dans le fichier de projet, jamais dans l’export des données.
- Un tableau blanc qui porte une image est écrit dans un format plus récent encore : un poste qui n’a pas cette version
  de l’application dit « écrit par une version plus récente » et l’ouvre en lecture seule sur sa dernière version
  lisible. Sans image, rien ne change. Dans un SVG exporté, l’image est incluse dans le fichier ; un logiciel ancien
  peut ne pas l’afficher.
- Tout autre fichier ne se colle ni ne se dépose sur un tableau blanc.
- Un tableau blanc compte au plus 2 000 éléments, 2 000 tracés et 100 000 points de tracé en tout ; son fichier, 4 Mio.
- **Image PNG d’un grand tableau blanc** : elle est réduite comme celle des schémas, et l’application le dit (« Schéma
  trop grand pour une image à sa taille : il a été réduit pour tenir dans 16 384 points de côté… »). Le SVG et le PDF
  gardent tout le détail. Pour un tableau blanc aux bornes, l’image est réduite au 1/25 et ses textes ne se lisent
  plus : exportez alors en SVG. Un tel tableau blanc peut mettre une demi-minute à s’ouvrir, et son image autant à se
  faire ; si le poste ne peut pas la faire, l’application le dit et propose le SVG ou le PDF.
- **Impression (PDF) d’un très grand tableau blanc** : au-delà de 20 Mio, elle est refusée (« Impression impossible : le
  document dépasse 20 Mio. Réduisez le contenu, puis recommencez. ») ; rien n’est écrit, et l’export en **SVG** reste
  possible (jusqu’à 34 Mio environ pour un tableau blanc aux bornes).
- À l’écran, une flèche part du côté droit d’un élément et arrive au côté gauche de l’autre ; dans l’image exportée,
  elle va de bord à bord. Le lien est le même.
- Un tableau blanc est écrit dans un format plus récent que la carte et la procédure : une version de l’application
  antérieure aux tableaux blancs ne sait pas le lire. **En équipe**, tous les postes doivent être à jour pour qu’un
  tableau blanc s’y range et s’y ouvre.

### Enregistrer

**Enregistrer** fait la version suivante. Si quelqu’un a enregistré une version depuis que vous avez ouvert le schéma,
l’enregistrement est refusé et rien n’est écrasé : fermez, rouvrez le schéma, puis refaites vos changements sur la
dernière version.

Sans le droit de modifier le document, le schéma s’ouvre en **lecture seule**.

### Exporter

Les exports partent de la **version enregistrée** : enregistrez d’abord. Le fichier est écrit à l’emplacement de votre
choix ; un fichier existant n’est remplacé qu’après votre confirmation.

- **Exporter en SVG…** : une image vectorielle, fidèle au dessin.
- **Exporter pour Visio (.vsdx)…** : un dessin Visio **simplifié**. Il garde les nœuds, les liens et leurs libellés. Il
  **ne garde pas** la disposition (les formes sont rangées en colonnes), ni les losanges de décision, ni les couleurs,
  ni les couloirs dessinés : la forme et le couloir d’une étape sont écrits dans son libellé (« Décision : Avis
  favorable ? [Direction] »). L’application le rappelle avant d’exporter.
- **Exporter en PDF…** : le dessin, puis le **plan textuel** du schéma, sur une page A4 en paysage, avec la référence
  du document, sa version et la date de production. Un grand schéma est réduit pour tenir dans la largeur de la page.
- **Exporter en PNG…** : une image du dessin, sur fond blanc, deux fois plus fine que l’affichage (une fois pour un
  grand schéma). L’image a au plus 16 384 points de côté et 67 108 864 points de surface : seul un schéma qui ne
  tient pas à sa taille dans ces bornes (une procédure d’une soixantaine d’étapes en ligne, par exemple) est **réduit**
  pour y tenir, et l’application le dit ; ses libellés peuvent alors être
  petits. Pour un très grand schéma, préférez le **SVG** ou le **PDF**, qui gardent tout le détail. Si l’image ne peut
  pas être faite sur le poste, ou si elle est refusée pour sa taille, l’application le dit et renvoie à ces deux formats.

### Limites à connaître

- Un libellé est du **texte simple** : 300 caractères au plus, sans saut de ligne (sauf le texte d’une note de tableau
  blanc, qui peut tenir sur plusieurs lignes). Une image ou un fichier ne se colle
  pas dans une carte d’idées ni une procédure (le tableau blanc reçoit des images PNG et JPEG) ; d’un texte mis en
  forme, seul le texte est gardé.
- Un schéma compte au plus 2 000 nœuds et 10 000 liens ; son fichier, 4 Mio.
- Dans l’image exportée, un libellé trop long pour son nœud est coupé et fini par « … » ; le plan le garde en entier.
- Les liens sont des traits droits : deux liens de sens opposés entre les mêmes nœuds se superposent (une flèche à
  chaque bout) ; leurs libellés et le plan les distinguent.
- Un fichier de schéma modifié hors de l’application est relu avec méfiance. Si la dernière version n’est plus un
  schéma valide, l’application ouvre la **dernière version valide** (parmi les vingt précédentes) **en lecture seule**
  et le dit en haut de l’éditeur ; rien n’est considéré comme modifié. Pour repartir de cette version, choisissez
  **Repartir de cette version** : **Enregistrer** fait alors la version suivante à partir d’elle, rien d’ancien n’est
  réécrit. Les exports reviennent après cet enregistrement. Si aucune n’est valide, ou si le fichier a été altéré sur le
  disque, l’application refuse de l’ouvrir et dit pourquoi ; les versions restent dans la rubrique « Documents ».
- Un schéma **écrit par une version plus récente de l’application** (sur un autre poste, par exemple) n’est pas lu par
  une version plus ancienne. L’application le dit, ouvre la dernière version qu’elle sait lire **en lecture seule** et
  n’enregistre rien : le travail fait sur l’autre poste n’est jamais masqué. Mettez l’application à jour pour modifier ce
  schéma.
- Échap, pendant la saisie d’un libellé, l’abandonne ; le bouton **Enregistrer** est actif dès qu’un libellé est tapé,
  même avant Entrée.
- Un libellé en cours de saisie compte : ajouter un nœud (Alt + N), enregistrer (Ctrl + S) ou créer une tâche depuis
  la branche le prennent tel qu’il est tapé, sans attendre Entrée.
- **En équipe** (quand le partage est actif), un schéma créé ou enregistré sur un poste est repris sur les autres
  **comme un document importé**. Si les droits sont attribués capacité par capacité, le droit « Créer un schéma » ou
  « Enregistrer une version d’un schéma » ne suffit pas à cette reprise : la personne doit aussi avoir le droit
  d’importer un document (ou d’en générer un) pour une création, et d’importer une version (ou de générer le
  document) pour une nouvelle version. Sinon, la reprise est refusée sur les autres postes.
- Dans la rubrique « Documents », le bouton **Ouvrir dans Schémas** mène au schéma. « Ouvrir pour modifier » lancerait un
  programme du poste, qui ne connaît pas ce format.
- La mention « React Flow », en bas du dessin, nomme la bibliothèque qui l’affiche. Un clic dessus n’ouvre rien.

## Rappels et notifications

Le bouton **Rappels**, en haut de l’écran de l’espace, affiche le nombre de rappels du jour. Il ouvre le panneau
« Rappels du jour », qui donne la date en toutes lettres puis les éléments à regarder, en cinq groupes (un groupe vide
n’est pas affiché) :

- **En retard** : les éléments ouverts dont l’échéance est passée ;
- **Jalons** : les jalons de la méthode proches ou dépassés, et la sortie de l’étape courante quand sa date prévue est
  dépassée ou proche (sans date prévue, rien) ;
- **Réunions** : celles d’aujourd’hui et du prochain jour de travail, ni tenues ni annulées ;
- **Échéances proches** : aujourd’hui et les 3 jours de travail suivants ;
- **Décisions à prendre** : les décisions encore ouvertes.

Ces cinq groupes sont ceux **du projet** ; les cartes d’un tableau ont leur propre groupe, sous eux (voir « Rappels des cartes du
tableau »). Un élément n’apparaît qu’une fois, dans le premier groupe qui le concerne. Chaque ligne donne la référence, le titre, le
projet et l’échéance en toutes lettres (« en retard de 3 jours de travail », « aujourd’hui », « demain », « dans 3 jours de travail ») ; un clic
ouvre l’élément (ou la rubrique « Étapes et jalons »). Échap ferme le panneau. Un élément supprimé n’est pas compté ; restauré,
il l’est de nouveau. Les copies partielles reçues n’ont pas de rappel. Quand votre compte ne lit pas un projet, le panneau
le dit au lieu d’afficher une liste vide.

**Les nombres de jours sont des jours de travail.** « Dans 3 jours de travail » compte les jours travaillés d’aujourd’hui à l’échéance, les deux compris (échéance le lundi 10, aujourd’hui le jeudi 6 : jeudi, vendredi, lundi) ; « en retard de N jours de travail » compte les jours travaillés après l’échéance jusqu’à aujourd’hui, sans aucun nombre tant qu’aucun jour travaillé n’a suivi l’échéance. « En retard » ne change pas : c’est toujours une échéance passée. Une échéance qui tombe un jour non travaillé le dit (« tombe un jour non travaillé ») et sa date n’est jamais déplacée. Les jours comptés sont ceux de la personne écrite dans « Responsable » si votre compte les lit, sinon ceux de l’équipe ; il en va de même pour les cartes du tableau (« Me prévenir » compte aussi des jours de travail) et pour les retards des communications (« 3 jours de travail de retard »). Si vos jours de travail ne peuvent pas être lus, le panneau le dit et les nombres restent en jours du calendrier. La préparation de réunion et les durées d’étape restent en jours du calendrier.

Dans le même panneau, **Réglages des rappels** : la case **Notification de bureau** (l’interrupteur), deux choix,
**Une fois par jour à 9 h** (par défaut ; l’heure se règle dans la liste, de 0 h à 23 h : une notification par jour et
par espace, dès que l’heure est atteinte ; si l’application est lancée plus tard, aussitôt) et **Au lancement de
l’application** (une notification à chaque lancement), puis la case **Garder Project OS dans la zone de notification et le
lancer à l’ouverture de session Windows** (cochée par défaut). « Ce réglage vaut pour ce poste. » Hors de l’application de
bureau, ces réglages sont grisés.

À savoir :

- **Les rappels arrivent même fenêtre fermée.** Avec la case de la zone de notification cochée, la croix de la fenêtre la
  range dans la zone de notification (près de l’horloge) au lieu de quitter : rien n’est perdu, et un message le dit la
  première fois. Un clic sur l’icône rouvre la fenêtre ; clic droit, puis **Quitter Project OS**, ou **Fichier > Quitter**,
  ferme vraiment l’application. À l’ouverture de votre session Windows, Project OS démarre sans fenêtre et rouvre votre
  dernier espace : la notification du jour arrive à l’heure réglée. Décochez la case pour revenir à l’ancien comportement
  (la croix quitte, rien ne démarre avec Windows, rien n’est rappelé application fermée). Aucun service ni tâche planifiée
  n’est installé, et rien n’est envoyé hors de ce poste.
- Quand l’espace demande son mot de passe, Project OS montre sa fenêtre à l’ouverture de session pour que vous le saisissiez ;
  il reste ensuite ouvert dans la zone de notification. Si le mot de passe n’est pas saisi à l’heure du rappel, une seule
  notification vous y invite, sans aucun nombre : « Ouvrez Project OS et saisissez le mot de passe de l’espace pour voir vos
  rappels du jour. »
- La notification de bureau ne contient que des nombres (par exemple « 1 élément en retard, 1 échéance proche »), jamais
  un titre : les titres ne se lisent que dans l’application. Elle ne compte jamais les cartes d’un tableau, qui ont la leur.
- Il n’y a ni report ni acquittement d’un rappel, ni courriel : la liste du jour est recalculée à chaque lecture.
- Le réglage vaut pour le poste, pas pour un compte, et n’est jamais synchronisé.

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
« Rappels » et la notification de bureau ne changent pas.

À savoir :

- **Tout est calculé à partir de l’historique que votre compte peut lire** (les 14 derniers jours, et au plus les 200 derniers
  changements de chaque projet actif) ; rien n’est envoyé hors du poste. Seule la marque « vu » est gardée, **sur ce poste et pour
  votre compte** : elle n’est pas synchronisée et n’entre pas dans le fichier d’un projet.
- En équipe, « Pour vous » marche avec la synchronisation actuelle : les gestes des autres arrivent avec leur historique.
- **Sur un poste seul, « Pour vous » est normalement vide** : tous les gestes y sont les vôtres (sauf un projet reçu d’une autre
  personne).
- Une personne mentionnée sur une carte qu’elle ne lit pas ne reçoit rien. Un projet dont votre compte ne lit pas l’historique en
  entier (par exemple s’il ne lit qu’une carte) n’est pas lu : le panneau le dit, au lieu d’une liste vide.
- Si la liste des personnes ne peut pas être lue, les mentions ne sont pas comptées, et le panneau le dit.
- Une action dont la création est plus ancienne que la période lue n’est reconnue comme vous désignant que si un changement de
  son champ « personne » a été lu dans la période : rien n’est deviné.
- Si la marque « vu » ne peut pas être lue, toutes les lignes sont montrées comme nouvelles, et le panneau le dit.
- Gestes faits **avant le passage en équipe** : sur un poste seul, l’historique retient l’identifiant du poste, pas celui d’un
  compte. Le compte créé au passage en équipe reprend cet identifiant : ses gestes d’avant restent les siens. Mais une personne
  qui a travaillé seule sur **un autre poste** puis a reçu un compte n’est pas reconnue dans ses gestes d’avant : dans la période
  lue, ils peuvent apparaître dans son « Pour vous » comme venant d’une autre personne.
- **Visas d’un document** : « Pour vous » montre aussi une ligne quand une autre personne vous **demande votre visa** (vous êtes
  relecteur nommé par votre compte, le circuit est ouvert et vous n’avez pas encore visé) et quand un relecteur **pose ou change
  son visa** sur un circuit que vous avez ouvert. La ligne ouvre la fiche du document. Un circuit clos ou retiré ne demande plus
  rien ; un circuit dont l’ouverture est plus ancienne que la période lue ne fait pas de ligne. Voir « Visas d’un document »
  (guide des documents).

## Mon travail : « À faire cette semaine »

L’écran d’arrivée **Mon travail** compte un encart **À faire cette semaine**, à côté de « En retard », « Réunions de la semaine » et
« Décisions à prendre ». Il liste les éléments **non terminés** dont l’**échéance** tombe **aujourd’hui ou dans les six jours
suivants** (jours du calendrier, la même fenêtre que « Réunions de la semaine »). Un élément déjà **en retard** n’y figure pas :
il reste dans « En retard » seulement. Un élément sans échéance, terminé ou annulé n’y figure pas non plus ; une date de réunion
n’est pas une échéance.

Le bouton **Ce qui me concerne** n’y garde que les éléments qui vous sont attribués ; **Tous mes projets** montre ceux de tous vos
projets actifs lisibles. Chaque ligne donne la référence, le titre, le projet, la personne et l’échéance ; un clic ouvre la fiche.
Au-delà de douze lignes, **Voir les N éléments** ouvre la liste complète. L’encart se masque, se déplace ou se remet en place
par **Personnaliser** comme les autres ; une disposition enregistrée avant son arrivée le reçoit en dernière position.

Dans **Décisions à prendre**, chaque décision dit son **décideur** et sa **date attendue** ; un projet à étapes y ajoute une ligne
**fin d’étape à décider** (jalon de l’étape en cours, décideur attendu, date prévue), qui ouvre « Étapes et jalons ». « Ce qui me
concerne » y montre aussi les décisions dont vous êtes le décideur : c’est un affichage, il ne change aucun droit.

L’encart **Jalons à surveiller**, placé juste après « Décisions à prendre », dit quel jalon risque de glisser : jalon **dépassé**, jalon
**proche** (mêmes jours que le centre « Rappels »), fin d’étape dépassée ou proche, et jalon **menacé par un prédécesseur en retard**
(même conflit que la rubrique « Dépendances ») ; chaque ligne donne le projet et le responsable, et le prédécesseur s’ouvre depuis la ligne.
Un objet que votre compte ne lit pas n’y apparaît jamais ; si votre compte ne lit pas les dépendances, l’encart le dit.
Chaque ligne dit aussi l’échéance en toutes lettres, comme le centre « Rappels » : « dans 3 jours de travail », « demain », « au prochain
jour de travail », « en retard de 2 jours de travail »… Ce sont les jours de travail de la personne responsable du jalon, sinon ceux de
l’équipe ; si votre compte ne les lit pas, l’échéance est comptée en jours du calendrier, et l’encart le dit.

Une fiche ouverte depuis « Mon travail » (une ligne d’un encart, la liste complète ou un panneau) vous y ramène quand vous la fermez ; si
des modifications ne sont pas enregistrées, « Quitter sans enregistrer ? » est posée une seule fois. Si vous passez de cette fiche à une
autre, ou si vous ouvrez une fiche depuis le projet, vous restez sur le projet. Une fin d’étape ouvre « Étapes et jalons » du projet, sans
retour.

## Dupliquer un projet

Sur la page **Projets**, le bouton **Dupliquer un projet…** crée un projet neuf à partir d’un projet existant, de **la même méthode
et de la même version**. Un projet **clos** ou **archivé** sert de **modèle** : choisissez-le dans la liste, il se duplique comme
les autres (il n’y a pas de galerie de modèles de projet).

Dans la fenêtre, choisissez le projet, puis :

- le **nom** du projet neuf (proposé : « Copie de … », 200 signes au plus) ;
- les **types d’éléments** à dupliquer (tous cochés au départ ; les réunions ne sont jamais proposées) ;
- les **dates** : les garder, les **décaler de N jours** ou les **vider**. Le choix vaut pour les dates des éléments et pour les fins
  prévues des étapes ; la fiche du projet garde ses propres dates. Le décalage compte les **jours du calendrier**, pas les jours de
  travail (de −3650 à 3650). Une date obligatoire n’est jamais vidée : le bilan le dit.

**Ce qui est dupliqué** : la fiche du projet et sa description (sans le code) ; les fins prévues des étapes ; les étiquettes
**posées sur un élément dupliqué** (les autres étiquettes du projet ne sont pas recréées) ; pour chaque élément des types cochés,
son titre, ses informations saisies, son étape, ses étiquettes et ses listes à cocher (cases **décochées**) ; le rangement des éléments sous leur parent ; les dépendances entre éléments dupliqués, avec leur type et leur
décalage. Une information qui renvoie à un autre élément est réécrite vers l’élément dupliqué.

**Ce qui n’est jamais dupliqué** : les statuts (chaque élément part au **statut de départ** de la méthode, même s’il était terminé),
l’historique, les commentaires, les pièces jointes, les documents et leurs versions, les réunions, les décisions de jalon, les
références (lignes de base), le budget, les temps passés, les automatisations et les répétitions, les rôles de projet et les droits
(le projet neuf est à vous), les colonnes propres du tableau (le projet neuf a les colonnes de départ), les **cartes archivées du
tableau** (elles ne reviennent pas sur le tableau du projet neuf, comme dans « Copier le tableau ») et les dépendances vers un autre
projet.

Pendant la duplication, une barre dit l’avancement ; **Arrêter** l’interrompt. À la fin, un bilan dit ce qui est créé et ce qui ne
l’a pas été (éléments des types non cochés, cartes archivées, étiquettes posées sur aucun élément dupliqué, éléments rangés à la
racine parce que leur parent n’est pas dupliqué, informations vidées parce qu’elles renvoyaient à un élément non dupliqué,
dépendances non reprises). **Ouvrir le projet** ouvre le projet neuf.

### Limites à connaître

- La duplication n’est pas d’un seul tenant : si elle s’arrête (vous l’arrêtez, un droit manque, une erreur survient), le projet
  neuf reste **en partie créé** ; ouvrez-le pour le compléter ou le supprimer. Le projet d’origine n’est **jamais** modifié.
- **500 éléments** au plus des types cochés (la copie d’un tableau libre en garde 200). Au-delà, rien n’est créé : décochez des types.
- Ne se dupliquent pas, et la fenêtre dit pourquoi : une **copie partielle** reçue du point, un projet que vous avez **rendu**, un
  projet qui vous est **prêté** (son contenu n’est que prêté), un projet supprimé, un projet dont la version de méthode est
  **archivée**, et un **tableau libre** (utilisez « Copier le tableau » dans le menu du tableau).
- En équipe, il faut pouvoir créer un projet et **lire tout** le projet d’origine (éléments, étapes, liens, étiquettes, listes à
  cocher, cartes archivées). Un compte qui n’en lit qu’une partie ne le duplique pas : rien n’est créé et aucun refus n’est inscrit au Journal.
- Les liens d’un autre genre qu’une dépendance ne sont pas repris ; le bilan les compte.

## Enseignements des projets clos, à la création d’un projet

*État : livré sur la branche de la tranche x-e (mandat D-288, EXT-E4), vérifié sous Linux (e2e `mandat-x-e.spec.ts`) ; pas encore
intégré au produit assemblé ; Windows non vérifié.*

Quand vous créez un projet (**Nouveau projet**), l’encart **« Enseignements des projets clos de cette méthode »** apparaît sous le
choix de la méthode, puis sous les informations du projet. Il liste les **bilans** et **retours d’expérience** des projets **clos ou
archivés** qui suivent la **même méthode** (toutes versions), les plus récents d’abord, dix au plus : le nom du projet, la référence
et le titre du document, et sa version. Un document y figure quand son titre ou son modèle contient « bilan », « REX » ou « retour
d’expérience », et qu’il a au moins une version. Seuls les bilans et les retours d’expérience sont listés.

**Ouvrir** mène à la rubrique **Documents** du projet clos, sur ce document et sa dernière version. Si vous aviez commencé à remplir le
nouveau projet, Project OS vous demande d’abord si vous gardez votre saisie. Rien n’est recopié dans le nouveau projet : l’encart
sert à lire avant de démarrer.

Sans projet clos de cette méthode, ou sans bilan lisible, l’encart le dit : « Aucun bilan ni retour d’expérience dans les projets
clos de cette méthode que vous pouvez lire. »

### Limites à connaître

- En équipe, un projet clos que votre compte ne lit pas, ou dont il ne peut pas lister les documents, n’apparaît pas ; aucun refus
  n’est inscrit au Journal.
- Les éléments d’un registre des enseignements (type « Enseignement » de certaines méthodes) ne sont pas listés, ni un document dont
  le titre ne dit que « enseignements » : seuls les bilans et les retours d’expérience.
- Un document archivé n’est pas listé.
