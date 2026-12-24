# 4. Projets, actions et vues

[Retour au sommaire](README.md)

La création d’un projet est décrite au [chapitre 1](01-installer-demarrer.md).

## Le menu du projet

Un projet s’ouvre dans la partie **Projet** de l’application (voir le [chapitre 1](01-installer-demarrer.md#les-cinq-parties-de-lapplication)).
Il n’a plus de barre d’onglets : son **menu de gauche**, sous le nom du projet ouvert et le lien **Changer de projet**, montre
**huit volets** au plus, chacun réservé à un seul sujet :

| Volet | À quoi il sert | Rubriques possibles (selon la méthode et les modules du projet) |
|---|---|---|
| **Tableau de bord** | Voir ce qui demande votre attention. | **Tableau de bord**, **Points d’avancement**, **Analyses**, **Propositions** (quand des propositions attendent) |
| **Tâches** | Suivre le travail à faire. | Les vues de travail de la méthode (**Actions**, **Livrables**, **Kanban**, **Calendrier**…), **Suivi des sprints**, **Temps** |
| **Planning** | Voir et ajuster les dates. | Les vues de planning de la méthode (**Planning** : frise et Gantt), **Étapes et jalons** (si la méthode a des étapes), **Références**, **Dépendances**, **Charge**, **Ressources**, **Lissage** |
| **Risques et décisions** | Suivre les risques, les décisions et les changements. | **RAID**, **Registre des décisions**, **Impacts et fins réelles**, **Changements** |
| **Réunions et communication** | Préparer les réunions et informer. | **Réunions** (la liste des réunions de la méthode, **Registre des réunions**, y est un onglet), **Parties prenantes**, **Communications**, **Sondages** |
| **Budget et achats** | Suivre l’argent prévu, commandé et payé. | **Budget**, **Marchés et achats** |
| **Documents** | Ranger et produire les documents, recetter, mettre en production. | **Documents** et les vues de documents, **Suivi des livrables** (si la méthode a des livrables), **Schémas**, **Recette**, **Imports**, **Mises en production** |
| **Fiche projet** | Décrire le projet et retrouver son historique. | **Fiche projet**, **Historique**, **Assistant IA**, **Connecteurs**, **Éléments supprimés** |

**Seul le volet ouvert montre ses rubriques**, juste sous son nom : dans **Planning**, on ne voit que ce qui touche au
planning. Cliquer un autre volet l’ouvre sur la dernière rubrique qu’on y avait ouverte pendant la session (la première
sinon). Un volet d’une seule rubrique (par exemple **Budget et achats** dans un projet de la **Méthode simple**) s’ouvre
directement, sans sous-liste. Un volet vide n’est pas affiché, et une rubrique n’apparaît que si la méthode du projet la
prévoit. Le nom des vues (**Actions**, **Kanban**…) vient de la méthode ; la rubrique **Actions** du texte ci-dessous est la
vue qui liste les actions. Une rubrique ajoutée par une extension rejoint le volet qui correspond à ce qu’elle déclare :
jamais un neuvième volet. Le volet **Planning** n’a pas de bouton de création dans l’en-tête : on y ajuste les dates.

Cliquer une rubrique l’affiche à droite ; la rubrique affichée est marquée dans le menu (elle est annoncée comme « page
actuelle » par les lecteurs d’écran). Si vous avez une saisie commencée et pas enregistrée, l’application demande avant de
changer de rubrique. Les liens qui mènent à une rubrique (une ligne de « Mon travail », un encart du tableau de bord, un
résultat de recherche, une réunion du portefeuille…) ouvrent le projet sur cette rubrique. Dans ce guide, « la rubrique
« Charge » du projet » désigne toujours une entrée de ce menu.

![Un projet ouvert et son menu](images/d348-03-projet-menu.webp)

Les **repères de session** vous évitent de repartir de zéro : quand vous rouvrez le même projet dans la même session,
l’application reprend la dernière rubrique ouverte et les options de la vue en cours (recherche, éléments terminés
masqués, tri). Ces repères sont gardés **en mémoire seulement** : ils sont effacés au changement de projet ou de
compte, et ne sont **pas** retrouvés après une fermeture complète de l’application.

**« 1 fiche de ce projet ne peut pas être lue en entier. »** Cette phrase, en haut du projet, ne paraît que si une donnée enregistrée est
abîmée ou ne correspond pas à la méthode. **Voir laquelle** donne la référence, la raison et quoi faire. Rien n’est effacé, et les
autres fiches restent utilisables. L’export des vues, des registres et du budget est refusé en attendant,
les rapports aussi.

## Créer et modifier des actions

Onglet **Actions**, **+ Action** : **Titre**, **Responsable**, **Début**, **Échéance**, **Priorité**, puis **Créer**.
L’action reçoit une référence (A-1). Les autres types (décision, réunion, livrable…) se créent par le bouton **Autre…** placé à côté (Échap ferme le menu).

![Liste des actions](images/03-liste.webp)

Cliquez sur un titre pour ouvrir la fiche et la modifier : **tout s’enregistre seul**, il n’y a pas de bouton
**Enregistrer**. Un texte s’enregistre quand vous quittez son champ, une liste, une case ou une date dès votre choix, un
long texte aussi pendant une pause de frappe. En bas de la fiche, une phrase dit où vous en êtes : « Enregistré à
14 h 32 », « Enregistrement… », ou ce qui empêche d’enregistrer. **Fermer** suffit pour quitter.

- **Valeur à corriger** (une échéance avant le début, un titre vide) : elle reste à l’écran, avec un message sous son
  champ, et n’est pas enregistrée. Les autres champs s’enregistrent quand même. Si vous fermez sans corriger, la fiche
  vous prévient.
- **Revenir en arrière** : Ctrl+Z défait votre frappe dans le champ. **Annuler la dernière modification**, en bas de la
  fiche, remet la valeur d’avant ; plusieurs clics remontent plusieurs modifications faites depuis l’ouverture.
- **Retrouver une valeur plus ancienne** : la rubrique **Historique** de la fiche montre chaque valeur d’avant
  (les 200 dernières modifications ; au-delà, l’**Historique** du projet les garde toutes).
  Les modifications rapprochées y sont réunies sur une ligne ; ouvrez « … modifications, une par une » pour les lire toutes.
- **Champ changé ailleurs pendant votre saisie** : la fiche nomme le champ et montre les deux valeurs. Choisissez **Garder
  ma saisie** ou **Prendre la version à jour** ; rien n’est remplacé sans votre accord.
- **L’Espace de travail se verrouille pendant que vous écrivez** : le champ en cours est enregistré d’abord. Une valeur à corriger est mise
  de côté : à la réouverture, l’encadré **« Saisie retrouvée »** la montre. Une date à moitié tapée y est signalée, à retaper.

Les champs calculés (par exemple une durée) s’affichent en lecture seule.

La partie **Totaux** paraît quand la méthode en a prévu : elle additionne ou compte les éléments reliés à la fiche, et dit
lesquels. Sur les cartes d’un Kanban, choisissez les totaux à montrer dans **Affichage**.

Sous le titre, une ligne donne le **statut** et les changements possibles. Si l’élément est bloqué, **Ce qui bloque** reprend le
motif écrit à ce moment-là et dit depuis quand. Viennent ensuite les informations courtes, chacune dans une case : responsable,
échéance (avec les jours de retard), priorité, début, étape, étiquettes. Changez une valeur directement dans sa case. La barre de mise en forme de la description apparaît quand vous
écrivez dedans. Dans la colonne de droite, les gestes plus rares (copier l’élément, le garder comme modèle, ajouter un
sous-élément, automatismes) sont sous **Plus d’options**. À la création, rien n’est enregistré avant **Créer** ;
sous un **Créer** grisé, la raison est écrite (« Donnez un titre »). Après **Supprimer**, la notification propose
**Annuler** (pendant au moins 10 secondes) et **Voir les éléments supprimés** ; le lien **Corbeille du projet**, sous le
menu du projet, y mène aussi.

Dans la fiche, un bouton de **Statut** enregistre d’abord le champ en cours, vérifie les conditions, puis change le statut,
sans fermer la fiche.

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

**Dans la fiche**, la section **Découpage** donne le parent (à choisir parmi les éléments du projet, ou « aucun »), la
liste des sous-éléments et leur avancement. Chaque sous-élément montre son statut, son échéance et sa personne ; la case ronde
le termine, son titre ouvre sa fiche. **Ajouter un sous-élément** : saisissez un titre puis Entrée, et continuez avec le
suivant. Une liste collée crée un sous-élément par ligne (50 au plus).

La section **Dépendances** dit ce que l'élément **attend** et ce qu'il **bloque**. Choisissez « Attend », « Bloque » ou
« Reliée à », cherchez l'autre élément par son titre ou sa référence, puis Entrée. La croix retire le lien ; « Annuler » le
remet. Ce sont les mêmes dépendances que dans le Planning.

### Travailler dans la liste

Dans un projet modifiable, la vue **Liste** se remplit et se corrige sans ouvrir de fiche.

- **Terminer** : cochez la case ronde devant le titre. « Annuler » rend le statut d'avant.
- **Modifier une information** : cliquez dans sa case. Un choix fait à la souris s'enregistre aussitôt. Le reste s'enregistre
  avec Entrée, ou en quittant la case. Échap garde l'ancienne valeur. Au clavier, les flèches passent d'une case à l'autre
  depuis le titre.
- **Choisir plusieurs lignes** : une case à cocher paraît à gauche au survol ; Majuscule prend toutes les lignes entre deux
  clics. Une barre propose alors le statut, le responsable, l'échéance (nouvelle date, ou décaler d'un nombre de jours) et
  « Autres gestes » : étiquette, autre information, étape, parent, corbeille. Les lignes que le geste ne peut pas changer
  sont nommées, avec la raison. Un seul « Annuler » défait tout le geste.
- **Ajouter une ligne** : sous la liste, un titre et Entrée. Dans un groupe, « Ajouter » donne à la nouvelle ligne la
  personne, la priorité ou l'étiquette de ce groupe.
- **Vue réglée par la méthode** : une ligne sous la barre dit ce que la vue montre et combien d’éléments elle cache.
  **Tout montrer** les affiche jusqu’à la fermeture de l’application ou au changement de projet.
- **Affichage…** : regroupez les lignes (par statut, échéance, personne, étape, étiquette…), choisissez les colonnes et leur
  ordre, et gardez cet affichage sous un nom. Ces choix sont les vôtres : ils ne changent ni la méthode ni le projet. L'export
  reprend les colonnes affichées et l'ordre des groupes.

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
- Le Gantt montre l'arbre (voir « Le Gantt ») ; pas d'arbre dans les exports pour l'instant.
- La rubrique **Charge** compte encore la charge d'un parent **et** celle de ses sous-éléments (double compte possible).
- L'historique du tableau de bord et le Journal écrivent encore le changement de parent avec un identifiant ; l'historique
  de la fiche l'écrit en clair (« Parent : A-3 → A-7 »).

## Les vues

La même action apparaît, **sous la même référence**, dans toutes les vues. Un élément ouvert dont l’échéance est
passée est **En retard** : la liste, le Kanban, le planning et le calendrier écrivent son nombre de jours, par exemple
« 5 j de retard », en jaune. Un élément **bloqué** porte une main et le mot de son statut, en rouge : dans le planning
et le calendrier, ce mot remplace le nombre de jours. Le mot est toujours écrit, la couleur ne suffit pas.

- **Kanban** : glissez une carte pour la **ranger où vous voulez**, dans sa colonne ou dans une autre (un trait montre
  où elle ira) ; au clavier, **Alt + flèches** ; **+ Ajouter une carte** au bas de chaque colonne ; un tableau large ou
  haut défile de lui-même près du bord (voir « Ordre des cartes et ajout rapide »). **Les colonnes sont à vous** : vous les
  créez, nommez, déplacez et archivez, quelle que soit la méthode du projet (voir « Les colonnes du tableau sont à vous »).
  **Le tableau est facultatif et ne fait jamais avancer le projet** : ranger une carte ne change ni son étape, ni
  l’avancement, ni le tableau de bord, ni les rappels. Pour changer le statut d’une carte, ouvrez-la (cadre « Statut ») ;

![Kanban](images/04-kanban.webp)

- **Planning** : barres de début à échéance, avec une échelle du temps (automatique, par jour, par semaine, par mois) et un regroupement par responsable, étiquette ou colonne ; à l’échelle « par jour », l’en-tête et les colonnes grisent les **jours non travaillés de l’équipe** et la barre d’un élément est **hachurée** aux jours non travaillés de sa personne responsable (voir « Calendrier, Planning, Liste et tableau de bord ») ;

![Planning](images/05-planning.webp)

**Exporter la frise en PDF.** Sur la vue Planning, le bouton **« Exporter la frise en PDF… »** (dans la fenêtre qu’ouvre « Exporter… ») imprime la frise **telle que vous la voyez** : l'échelle du temps choisie (par jour, par semaine ou par mois), le regroupement (responsable, étiquette, colonne) et le filtre actif. Le PDF est en **A4 paysage** (l'A3 n'est pas offert) : une ligne par élément (numéro, titre, dates de début et de fin) et une barre « █ » sur les jours, semaines ou mois qu'il couvre ; une frise plus large qu'une page est coupée en plusieurs pages dans l'ordre du temps. Les éléments sans date sont listés à la fin, sous « Non planifiés ». Chaque page porte le titre du projet, la date de production et son numéro (« Page 1 / 3 »). La fenêtre dit ce qui sera imprimé avant le clic, vous choisissez l'emplacement du fichier, et un fichier existant n'est remplacé que si vous le confirmez. La même fenêtre « Exporter… » exporte aussi la **vue en tableau** (classeur ou PDF) : les deux ne se remplacent pas. **Limites** : une frise de plus de 400 jours, semaines ou mois est refusée (choisissez une échelle plus large ou filtrez) ; au plus 2 000 éléments ; les éléments dont les dates sont trop éloignées pour être dessinés à l'écran ne sont pas imprimés (la fenêtre le dit) ; la barre ne distingue ni le retard ni les jours non travaillés. L'impression ne modifie rien dans le projet.

- **Équipe** (dans la vue Planning) : une ligne par personne, ses tâches et ses absences (voir « Le plan de l'équipe ») ;
- **Calendrier** : éléments à leur date, par mois, par semaine ou en liste ; « +N autres » ouvre la liste complète du jour. La **Liste** montre aussi les étiquettes.

**Beaucoup d’éléments ?** Le Kanban et la Liste montrent d’abord 200 cartes par colonne ou 200 lignes. La suite s’affiche quand vous descendez, ou avec
**« Afficher plus »**. Les comptes, le tri, le filtre et l’export portent toujours sur tous les éléments.

![Calendrier](images/06-calendrier.webp)

Quand une transition est interdite par la méthode, l’application **explique pourquoi** (par exemple « Le champ
« Décideur » doit être renseigné. ») au lieu de l’appliquer. Ces règles se jouent dans la fiche de la carte, sur la ligne du statut.

![Transition bloquée expliquée](images/07-transition-bloquee.webp)

## Exporter une vue

Le bouton d’export d’une vue (**Exporter…**) enregistre la vue (voir plus bas le paragraphe sur l’ordre du fichier)
en `.xlsx`, `.ods`, `.csv` ou `.pdf`, hors du dossier de l’Espace de travail. Les valeurs sont écrites en texte, sans formule ; un
fichier existant n’est remplacé qu’après votre confirmation.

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

En haut, en rouge avec une main, ce qui est bloqué, avec ses jours de retard. Un élément bloqué n’est pas répété plus bas. Dessous, les tâches en retard puis les tâches à venir, dessinées dans le
temps : la barre va du début à l’échéance, sa partie jaune montre le retard, et le trait vertical est aujourd’hui. Viennent
ensuite les décisions attendues, la prochaine réunion, le prochain jalon et la prochaine action (jamais une action déjà
« En retard ») ; puis l’avancement (le détail des mesures sous **Voir le
détail**), ce qui est à vérifier et les propositions à valider. La météo, les risques, le budget, les documents et
l’activité récente sont sous **Voir le détail**, en bas. Un tableau composé par la méthode ou personnalisé garde sa
disposition.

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
« Aucun point d’avancement. ». Le bouton **Points d’avancement** ouvre la rubrique du même nom (volet « Tableau de bord » du menu du projet).

La météo est **choisie par la personne** qui fait le point : le logiciel ne la calcule jamais et n’en propose aucune
d’avance ; les retards et l’avancement restent à côté, dans les autres encarts. Pour faire un point : **Nouveau point**,
la date (aujourd’hui par défaut), la météo, un commentaire facultatif (2 000 signes au plus), puis **Enregistrer le
point**. Plusieurs points le même jour sont permis ; le plus récent donne la météo du projet.

À l’enregistrement, le logiciel garde un **cliché** du projet à cette date : pour chaque élément non supprimé, sa
référence, son titre, son type, s’il est à faire, en cours, terminé ou annulé, et son échéance — aucun autre champ, aucun
nom. Ce cliché ne change plus. **Modifier la météo** ne change que la météo et le commentaire ; si quelqu’un l’a modifiée
entre-temps, l’enregistrement est refusé et il faut recharger. S’il n’y a rien de comparable, la partie « fait
depuis le dernier point » reste « à compléter ».

Un projet clos ne reçoit plus de point, mais ses points se lisent.

Chaque point propose **Préparer le rapport** : la rubrique « Communications » (voir le [chapitre 15](15-communications.md)) s’ouvre
sur ce point et en reprend seulement les valeurs, avec le bandeau « Rapport du point du JJ/MM/AAAA » et le texte « Rapport d’avancement
ou de comité » déjà choisi (ou prêt à ajouter) ; ouvert directement, il reprend le dernier point. Les retards, éléments bloqués, décisions attendues, risques ouverts et écarts à la référence
(en jours de travail de l’équipe, comme la rubrique « Références ») sont gardés au jour du point et ne changent plus ; un point plus
ancien qui ne les a pas porte la mention **Historique incomplet** et ces parties restent « à compléter », jamais remplies avec les
données du jour. Le point garde un seul nom : celui de la **personne
responsable de chaque élément en retard**, tel qu’il est écrit dans l’élément le jour du point (une personne de l’équipe ou un nom
saisi). Le Word et le PDF disent « responsable : Marie Martin », le tableau « Retards » du diaporama a sa colonne
« Responsable », et « Préparer le rapport » propose la relance de cette personne. Si l’action est réaffectée après le point, le point
garde le nom du jour du point. Aucun autre nom n’est gardé (ni pour les blocages ni pour les décisions). Un point fait avant cette
règle n’a pas ces noms : son diaporama n’a pas de colonne « Responsable » et les retards d’un responsable y restent « à compléter ».
Dans un export anonymisé, ce nom prend le même pseudonyme que dans
l’élément ; limite : un nom saisi à la main (qui n’est pas une personne de l’équipe) puis remplacé dans l’élément reste en clair
dans l’export anonymisé, comme il le reste déjà dans l’historique de l’élément. Chaque point propose aussi **Exporter en Word** et **Exporter le diaporama**. Le diaporama est une présentation PowerPoint neutre produite par le
logiciel, avec les mêmes données que le rapport, une diapositive par partie : titre et météo, fait depuis le dernier point,
avancement, retards (tableau), éléments bloqués, écarts, risques ouverts, décisions attendues, prochaines échéances. Il
n’utilise pas le modèle PowerPoint de votre organisation : pour cela, la génération de documents depuis un modèle reste
disponible (rubrique « Documents »). Le fichier est enregistré à l’endroit choisi, hors du dossier de l’Espace de travail ; il ne contient
ni lien ni macro, et des images seulement si vous en ajoutez (ci-dessous). L’avancement y est une tuile datée : « Arrêté au » jour du point (valeur de ce jour-là), avec sa
source.

**Notes et images du diaporama…** prépare le diaporama de ce point : vos notes de l’orateur, diapositive par diapositive (et, si vous
le cochez, la provenance des données), la frise des jalons du point, le graphique du budget, une photo ou un schéma du projet. Chaque
image demande un texte de remplacement, lu par un lecteur d’écran. Ces choix servent à « Exporter le diaporama » et à « Diffuser… »
en diaporama (voir ci-dessous). Une photo de plus de 1 Mio, ou un fichier qui n’est pas une image PNG ou JPEG, est refusé.
Sans ces choix, le diaporama est celui d’avant, sans notes d’orateur. Ces choix sont gardés avec le point : vous les retrouvez en
rouvrant « Notes et images du diaporama… ». Une fois le point diffusé en diaporama, ils sont ceux de la diffusion et se lisent
seulement ; corrigez alors le diaporama diffusé dans « Documents », « Modifier dans Project OS » (ordre des diapositives, notes, texte).

**Préparer la réunion de comité…** ouvre la rubrique « Réunions » sur ce point : la prochaine réunion ouverte à venir est proposée (choisissez-en
une autre, ou une nouvelle réunion). Les décisions attendues du point sont ajoutées à l’ordre du jour, et ses pièces sont jointes au
dossier de séance à leur version du point (d’un document diffusé plusieurs fois, la dernière édition diffusée, à sa version). Voir le
[chapitre 9](09-reunions-enregistrements.md).

En faisant le point, vous pouvez cocher des **pièces** (documents du projet) : le point garde un lien vers chacune et
le numéro de sa version, sans copier son contenu. **Voir la photographie** montre, datés du jour du point et sans plus changer, ses
indicateurs de comité (valeur, unité, date d’arrêté, règle, exclusions et sources) et ses pièces, repris à la
fin du Word et du PDF et dans le diaporama ; le tableau de bord, lui, montre le pilotage du jour (« Aujourd’hui »). Une pièce
supprimée après le point y est dite « supprimée depuis le point », sans son titre ; un document coché qui disparaît pendant que
vous remplissez le point reste affiché avec ce qui lui arrive : décochez-le pour enregistrer.

**Diffuser…**, sur chaque point, garde l’**édition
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
choisi pour ce point) »), avec le même avertissement. Si le document est archivé ou supprimé entre-temps, ou si son fichier a été modifié hors de Project OS
(ouvert dans Word, par exemple), la diffusion est refusée avant que le fichier ne soit écrit. Si la lecture des points du projet échoue, rien n’est retiré et
l’encart le dit. Un point fait avant cette règle garde ses comptes tels qu’ils étaient. L’« Avancement global » du **portefeuille** (et la
ligne du projet) et les nombres d’éléments terminés et ouverts repris à la **génération des documents** appliquent la même règle : ils
donnent le même nombre que l’encart « Avancement » du projet. Si un point est supprimé, ses éditions
redeviennent des documents ordinaires et comptent de nouveau. Ne changez l’état de l’édition que si c’est votre décision ; une fois validé, une nouvelle diffusion le fait apparaître dans « Documents à examiner ». Si le rattachement échoue (point modifié entre-temps,
par exemple), le fichier reste rangé et **Réessayer le rattachement** le rattache sans exporter ni ranger de nouveau. Dans **Voir la
photographie**, la partie « Éditions diffusées » donne chaque version (fichier, date, début de l’empreinte) et **Consulter** l’ouvre
dans la visionneuse. **Ajouter des pièces…** lie au point, après coup, d’autres documents du projet : ce sont les « Pièces ajoutées
après le point », à part des pièces cochées en faisant le point, reprises à la fin du Word et du PDF et dans le diaporama. Une édition dont le document a été supprimé est dite
« 1 édition supprimée », sans son titre.

### Exporter ou imprimer le tableau de bord

**Exporter…**, en haut à droite du tableau de bord, enregistre le tableau de bord du jour dans un fichier : choisissez
**PDF** (page A4 en hauteur, à imprimer ou à joindre) ou **Excel (.xlsx)** (une feuille, les tableaux l’un sous
l’autre, toutes les valeurs écrites comme du texte), puis l’emplacement. Le fichier reprend l’avancement par type, la
prochaine action, la prochaine réunion, le prochain jalon, les éléments en retard, les blocages et les décisions
attendues — **listes complètes**, alors que l’écran n’en montre que les premières —, puis les encarts des modules que
l’écran affiche : la **météo du projet** (météo, date et auteur du dernier point, commentaire, comme l’encart), les
**risques principaux**, le **budget**, les **marchés et achats** (marchés ouverts, consommé, facturé et toutes les
alertes, mêmes chiffres que l’encart) et les **documents à examiner**. Les nombres sont recalculés au moment de l’export. Le fichier suit **la disposition
que vous voyez** : les encarts de la méthode (listes de vues comprises, en entier), dans votre ordre, sans ceux que vous avez
masqués par « Personnaliser le tableau de bord », avec « À vérifier », les propositions à valider (avec leur origine),
les dernières modifications (huit au plus, comme l’écran) et les documents à examiner (tous, l’écran n’en montre que
cinq). Le graphique du budget est dans le PDF, après les tableaux, suivi de son tableau de valeurs ; dans le
classeur Excel, ses valeurs sont un tableau (sans image ni formule). Si la méthode suit la charge, le tableau « Avancement » est suivi des **quatre mesures** de l’encart (éléments
terminés, part de la charge prévue portée par les éléments terminés, charge réalisée, reste à faire), chacune avec sa
valeur, son unité, sa date d’arrêté (jour de l’export), sa règle, ses exclusions et ses sources, puis des remarques de
l’encart ; si les temps saisis ne se lisent pas, la charge réalisée et le reste à faire sont dits non lus, jamais 0.
Limite : la section « Répartition des cartes du tableau », sous les encarts, n’est pas dans le fichier. Le fichier est
enregistré hors du dossier de l’Espace de travail ; un fichier existant n’est remplacé que si vous l’avez confirmé.

**Imprimer**, à côté, imprime l’écran du tableau de bord par la fenêtre d’impression de votre système (choix de
l’imprimante, ou « Enregistrer au format PDF ») : seule la partie du tableau de bord est imprimée, sous un titre avec le
nom du projet et la date ; le menu, la barre des parties et les boutons ne sortent pas. Les graphiques sont imprimés,
avec leurs tableaux de données ouverts. En thème sombre, le texte est imprimé en foncé sur la page claire. Un tableau de
bord plus long qu’une page continue sur les pages suivantes. L’impression ne lit et n’écrit rien.

## Automatismes d’un projet

Un automatisme fait à votre place un geste répété : « Quand une action est créée, si son échéance est vide, alors la fixer dans
7 jours. »

Ouvrez un projet, puis **Fiche projet** et **Automatismes**. Cliquez sur un **modèle prêt**, ou sur **Nouvel automatisme** :

1. **Quand** : un élément est créé, son statut ou un champ change, son échéance approche ou est passée, ou tous ses sous-éléments
   sont terminés.
2. **Seulement si** (facultatif) : trois conditions au plus, sur le statut, une personne ou un champ.
3. **Alors** : cinq actions au plus. Vous prévenir, changer le statut, désigner une personne, fixer une date, remplir un champ,
   écrire un commentaire ou créer un élément.

L’interrupteur de chaque ligne l’arrête ou le relance. **Tout mettre en pause** arrête tous les automatismes du projet, y compris ceux
du Kanban ; à la reprise, les échéances passées pendant la pause sont traitées. **Ce qui s’est passé** montre les dernières fois où ils ont agi, avec la raison quand rien n’a pu être fait.

À savoir :

- Un automatisme n’en déclenche jamais un autre, et un projet en exécute 100 par heure au plus.
- Une validation reste la vôtre : le statut et les champs d’une décision, d’un livrable, d’un document, d’un jalon, d’une réunion ou d’une
  demande de changement ne changent jamais tout seuls.
- Les échéances sont vérifiées à l’ouverture, puis tous les quarts d’heure. Si Project OS était fermé, elles le sont à l’ouverture
  suivante.
- « Avant l’échéance » n’agit plus une fois la date passée. Rien n’est rattrapé pour ce qui était déjà en retard.
- Un import ne déclenche rien sur le moment. Les échéances à venir des éléments importés comptent ensuite.
- Un champ de texte long ne déclenche rien : il s’enregistre pendant que vous écrivez.
- Les automatismes ne suivent pas la copie d’un projet. Ils suivent son fichier.
- Dans un projet partagé avec une équipe, un seul ordinateur vérifie les échéances : celui où l’automatisme a été réglé en
  dernier. Son nom est écrit sous l’automatisme. S’il reste fermé longtemps, **Vérifier depuis cet ordinateur** prend le relais.
  Il attend d’avoir échangé avec l’équipe, pour ne rien refaire.
- Dans un projet partagé, un automatisme ne fait que ce que vos droits permettent. Sinon il n’agit pas, et la raison est écrite.
- Les cartes d’un Kanban sans statut gardent leurs propres règles : voir « Règles automatiques ».

## Fiche projet et historique

La rubrique **Fiche projet** regroupe les informations du projet (code, objectif, dates…), éventuellement en sections, et
les commandes de changement de version, de clôture et de suppression. La rubrique **Historique** retrace chaque modification avec son auteur ; cet historique
est conservé après redémarrage. Dans l’Historique, la case **Commentaires uniquement** n’affiche que les commentaires et le bouton
**Afficher plus** lit plus loin dans le passé (voir le guide de l’historique).

![Fiche projet en sections](images/ec10-02-fiche.webp)

![Historique après redémarrage](images/08-historique-apres-redemarrage.webp)

## Éléments supprimés

Quand vous supprimez un élément depuis sa fiche, rien n’est effacé : il quitte les vues et le tableau de bord, et se
retrouve dans la rubrique **Éléments supprimés** du projet (volet « Fiche projet » du menu du projet). Le message de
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
- Dans un projet supprimé, aucune fiche ne s’ouvre : restaurez d’abord le projet ; la fiche ouverte pendant que le projet
  est supprimé est fermée et ne se rouvre pas toute seule.
- Cette rubrique réunit les éléments supprimés depuis leur fiche, ainsi que les points d’avancement et les sondages
  mis à la corbeille ; chacun a son bouton **Restaurer**. Les dépendances retirées, les cases à cocher retirées, les
  points d’ordre du jour, les participants et les pièces jointes d’une réunion supprimés n’y passent pas.
- Rien ne s’efface tout seul. **Supprimer définitivement** (sur une ligne) et **Vider la corbeille** (toute la rubrique)
  effacent pour de bon les éléments choisis, leurs pièces jointes, commentaires et fichiers ; l’Historique garde la ligne
  de chaque geste, sans son contenu. Un projet clôturé, archivé ou prêté se rouvre d’abord ; la corbeille d’un projet
  supprimé (resté actif) se vide aussi. Un projet entier s’efface depuis « Projets supprimés » : voir
  « Supprimer un projet » ci-dessous.
- L’Historique du projet garde la suppression puis la restauration.

**Suppression définitive.** Chaque ligne de la rubrique a aussi un bouton **Supprimer définitivement** (nommé avec la
référence, par exemple « Supprimer définitivement A-1 »), et le bouton **Vider la corbeille** efface d’un coup tout ce que
la rubrique affiche pour le projet. Les deux demandent une confirmation (« Supprimer définitivement ? » ou « Vider la
corbeille ? ») qui rappelle ce qui est effacé avec l’élément (commentaires, pièces jointes, listes, temps, réponses…), que
son contenu est retiré du journal et que **ce geste ne se défait pas** ; les sauvegardes déjà faites en gardent une copie
jusqu’à leur remplacement. Les boutons de confirmation sont **Supprimer définitivement** et **Garder dans la
corbeille** (**Vider la corbeille** et **Garder la corbeille** pour le vidage) ; après coup, un message dit « « … »
supprimé définitivement » ou « Corbeille vidée », et l’encadré **Et les sauvegardes ?** dit quelles sauvegardes en gardent
encore une copie et quand les sauvegardes programmées seront remplacées (chapitre 9, « Effacement et sauvegardes »). Dans un projet clôturé ou archivé, ces boutons sont désactivés comme
**Restaurer**.
![Rubrique « Éléments supprimés » : Restaurer ou Supprimer définitivement](images/a4-corbeille-01-liste.webp)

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
supprimé pendant que vous le regardez, n’affiche qu’un avis avec **Restaurer le projet** et
**Retour aux projets**.

**L’effacer définitivement.** Dans la rubrique **Supprimés**, **Effacer définitivement…** (nommé avec le projet)
ouvre une fenêtre qui dit ce qui part ; le bouton **Effacer définitivement** n’agit qu’une fois le **nom du projet tapé**
exactement. Le projet, ses éléments, documents, pièces jointes, réunions, enregistrements et le contenu de son historique
sont effacés de l’Espace de travail et du disque, en un seul geste (tout ou rien, même en cas de panne au milieu) ; les liens d’autres
projets vers lui partent aussi, comme le fichier d’origine de ses imports ; son **code redevient libre**. Le
portefeuille garde ses demandes et arbitrages, sans le projet : la demande devenue ce projet redevient « acceptée », et
l’arbitrage perd la ligne du projet et ses entrées de priorité (le texte de la décision, écrit par vous, n’est pas
réécrit). Le Journal garde la suite de ses lignes sans leur contenu,
et une ligne « Projet effacé définitivement » avec la date, la personne et le nombre d’éléments, **sans le nom**. Les
sauvegardes déjà faites gardent leur copie jusqu’à leur remplacement : après l’effacement, l’encadré **Et les
sauvegardes ?** dit lesquelles et quand les sauvegardes programmées seront remplacées. Les documents rangés dans un
dossier partagé hors de l’Espace de travail ne sont pas touchés. Un projet clôturé ou archivé se restaure et se rouvre avant de pouvoir être effacé.

**Ce qui n’est pas fait.** Un projet supprimé reste supprimé jusqu’à ce que vous le restauriez ou l’effaciez. Seul un projet
clôturé ou archivé peut être effacé à l’échéance, si vous l’avez demandé
([durées de conservation](02-espace-sauvegarde.md#durées-de-conservation-des-projets-clos)). Tant qu’il est seulement supprimé, les dépendances d’autres projets vers lui ne sont pas retirées. Tant que le projet est
supprimé, la fiche d’un de ses éléments supprimés ne s’ouvre pas (restaurez d’abord le projet) ; ensuite, elle s’ouvre par
l’Historique, la rubrique « Éléments supprimés » ou un lien direct, comme décrit dans « Éléments supprimés ».

## Favoris, récents et recherche d'un projet

La page « Projets » garde pour vous trois raccourcis. Ils ne changent rien aux projets.

**Favoris.** Sous chaque projet, le bouton « Mettre en favori » (devenu « Retirer des favoris » une fois le projet gardé) l'ajoute au bloc « Favoris », tout en haut de la page. Vous pouvez garder 30 projets au plus. Un projet clôturé ou archivé reste dans vos favoris et s'y montre avec son statut, même quand le choix « Actifs » est pris.

**Récents.** Le bloc « Récents » montre les 8 derniers projets que vous avez ouverts, le dernier en tête. Un projet compte quand vous entrez dans sa page ; le rouvrir quand il est déjà en tête ne change rien. Le bouton « Vider les récents » vide la liste.

**Chercher un projet.** Dès que la liste compte 6 projets, un champ « Chercher un projet » apparaît. Il cherche dans le nom et dans le code du projet, sans tenir compte des majuscules ni des accents ; tous les mots tapés doivent s'y trouver, dans l'ordre que vous voulez. Il s'ajoute au choix « Actifs / Clôturés / Archivés / Tous ». Pendant la recherche, les blocs « Favoris » et « Récents » sont cachés ; la touche Échap vide le champ. Il ne cherche pas dans les cartes, les réunions ni les commentaires.

**Ce qui ne change pas.** Ni le projet, ni son avancement, ni le tableau de bord, ni les rappels, ni les nombres, ni le Journal : un favori ou un récent n'écrit rien dans un projet.

**À qui sont-ils ?** À vous seul, dans cet Espace de travail. Ils ne partent
pas avec le fichier d'un projet. Un projet supprimé disparaît de vos blocs et y revient quand vous le restaurez.

## Les schémas

Les cartes d’idées, les procédures et le tableau blanc sont décrits au [chapitre 18](18-schemas.md).

## Dupliquer un projet

Sur la page **Projets**, sous **Autres façons de créer**, le bouton **Dupliquer un projet…** crée un projet neuf à partir d’un projet existant, de **la même méthode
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
références (lignes de base), le budget, les temps passés, les automatisations et les répétitions, les rôles de projet
(le projet neuf est à vous), les colonnes propres du tableau (le projet neuf a les colonnes de départ), les **cartes archivées du
tableau** (elles ne reviennent pas sur le tableau du projet neuf, comme dans « Copier le tableau ») et les dépendances vers un autre
projet.

Pendant la duplication, une barre dit l’avancement ; **Arrêter** l’interrompt. À la fin, un bilan dit ce qui est créé et ce qui ne
l’a pas été (éléments des types non cochés, cartes archivées, étiquettes posées sur aucun élément dupliqué, éléments rangés à la
racine parce que leur parent n’est pas dupliqué, informations vidées parce qu’elles renvoyaient à un élément non dupliqué,
dépendances non reprises). **Ouvrir le projet** ouvre le projet neuf.

### Limites à connaître

- La duplication n’est pas d’un seul tenant : si elle s’arrête (vous l’arrêtez, une erreur survient), le projet
  neuf reste **en partie créé** ; ouvrez-le pour le compléter ou le supprimer. Le projet d’origine n’est **jamais** modifié.
- **500 éléments** au plus des types cochés (la copie d’un tableau libre en garde 200). Au-delà, rien n’est créé : décochez des types.
- Ne se dupliquent pas, et la fenêtre dit pourquoi : un projet que vous avez **rendu**, un
  projet qui vous est **prêté** (son contenu n’est que prêté), un projet supprimé, un projet dont la version de méthode est
  **archivée**, et un **tableau libre** (utilisez « Copier le tableau » dans le menu du tableau).
- Les liens d’un autre genre qu’une dépendance ne sont pas repris ; le bilan les compte.

## Enseignements des projets clos, à la création d’un projet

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

- Les éléments d’un registre des enseignements (type « Enseignement » de certaines méthodes) ne sont pas listés, ni un document dont
  le titre ne dit que « enseignements » : seuls les bilans et les retours d’expérience.
- Un document archivé n’est pas listé.
