# 4. Projets, actions et vues

[Retour au sommaire](README.md)

Ce chapitre montre comment travailler dans un projet ouvert. Pour créer un projet, lisez le [chapitre 1](01-installer-demarrer.md).

## Le menu du projet

Le menu de gauche vous mène à chaque partie du projet. Il montre le nom du projet ouvert, puis **huit volets** au plus :

| Volet | À quoi il sert | Rubriques possibles |
|---|---|---|
| **Tableau de bord** | Voir ce qui demande votre attention. | Tableau de bord, Points d’avancement, Analyses, Propositions |
| **Tâches** | Suivre le travail à faire. | Actions, Kanban, Calendrier, Livrables, Suivi des sprints, Réserves et visites, Journal de chantier, Temps |
| **Planning** | Voir et ajuster les dates. | Planning, Étapes et jalons, Programme, Références du planning, Déploiement, Dépendances, Charge, Ressources, Déroulés, Matériel et salles |
| **Risques et décisions** | Suivre les risques et les décisions. | RAID, Registre des décisions, Changements, Exigences et preuves |
| **Réunions et communication** | Préparer les réunions et informer. | Réunions, Parties prenantes, Communications, Invités et programme, Formations, Sondages, Formulaires |
| **Budget et achats** | Suivre l’argent. | Budget, Marchés et achats, Argent à recevoir |
| **Documents** | Ranger et produire les documents. | Documents, Registre des documents, Schémas, Recette, Imports, Mises en production |
| **Fiche projet** | Décrire le projet, le régler et retrouver son passé. | Fiche projet, Historique, Enseignements, Suites du projet, Assistant IA, Connecteurs, Automatismes, Éléments supprimés |

- Cliquez un volet : ses rubriques paraissent sous son nom, et la dernière consultée s’affiche.
- Cliquez une autre rubrique pour l’afficher à droite.
- **Voir … de plus**, sous les rubriques d’un volet, montre celles qui servent moins souvent. Votre choix est gardé sur ce poste. Le menu
  **Complet** les montre toujours, et **Rechercher ou demander** les ouvre aussi.
- Le lien **Autre projet**, à côté du nom du projet, ouvre un autre projet.
- Le bouton **+ Action**, en haut à droite, crée un élément. Son nom suit la rubrique, par exemple **+ Livrable** ou **+ Risque**.
- Certaines rubriques ont leur propre bouton, comme **Planifier une réunion** ou **Ajouter** dans **Documents**. D’autres n’en ont pas.
- **Ajouter une rubrique…**, sous le menu, ajoute ce qui manque au projet : voir « Ajouter une rubrique » plus bas.
- **Éléments supprimés**, sous le menu, montre les éléments supprimés.

Le menu **Complet** montre trois rubriques de plus : **Suivi des changements** dans **Risques et décisions**, **Suivi des livrables** dans
**Documents** et **Lissage** dans **Planning**. Dans les autres menus, ce sont des affichages de **Changements**, de **Livrables** et de **Charge**.

Une liste peut montrer les mêmes éléments qu’une autre rubrique, par exemple **Sprints** et **Suivi des sprints**. Une phrase en haut le dit, avec le
lien vers l’autre.
Si la méthode n’a pas de liste **Livrables**, **Suivi des livrables** est dans tous les menus.

Au clavier, **Ctrl + Maj + 1 à 8** ouvre un volet, dans l’ordre du menu. **Ctrl + N** fait comme le bouton **+ Action**.

**À savoir :**

- Vous ne voyez que les volets et les rubriques utiles à la méthode du projet. La méthode choisit aussi le nom des vues.
- Un volet qui n’a qu’une rubrique l’ouvre directement.
- Une rubrique ajoutée par une extension se range dans l’un des huit volets.
- L’application retient votre dernière rubrique, votre recherche, votre tri et votre filtre.
  Elle les oublie à sa fermeture, ou quand vous changez de projet.
- Si une saisie n’est pas enregistrée, l’application vous demande quoi faire avant de changer de rubrique.

### Ajouter une rubrique

Un projet commencé simplement peut avoir besoin, plus tard, de suivre ses achats, un déploiement ou des visites.

1. Cliquez sur **Ajouter une rubrique…**, sous le menu du projet.
2. Cochez ce que vous voulez suivre en plus.
3. Lisez **Ce qui change** : ce que vous pourrez créer, et la méthode que suivra le projet.
4. Cliquez sur **Ajouter cette rubrique**. La rubrique paraît dans le menu et s’ouvre. Si vous en ajoutez plusieurs, la première s’ouvre. Les risques, les problèmes et les hypothèses sont sous **RAID**.

**À savoir :**

- Vos éléments et leur historique sont gardés.
- Si la méthode vient de Project OS, ou si d’autres projets la suivent, ce projet reçoit sa propre copie. Les prochaines versions de la méthode d’origine ne lui sont plus proposées.
- Si la méthode est à vous et que d’autres projets la suivent, choisissez : pour ce projet seulement, ou pour la méthode.
- Pour revenir en arrière, ouvrez la **Fiche projet** et cliquez en haut, à côté de « Aller à », sur **Version de la méthode**. Puis **Annuler le changement de version**. Si vous avez travaillé depuis, le bouton **Revenir à … en gardant le travail…** le remplace.
- Une rubrique ne peut pas être ajoutée si la méthode a déjà un type du même nom, réglé autrement. La fenêtre le dit.
- Dans un projet partagé, seule la personne responsable du projet peut ajouter une rubrique.

### Ajouter un champ

Une information manque à la fiche d’une action, d’un risque ou du projet ? Ajoutez-la sans ouvrir le Studio.

1. Ouvrez la fiche, puis cliquez sur **Ajouter un champ à cette fiche…**, en bas.
2. Donnez un nom au champ et choisissez son genre. Pour une liste, écrivez un choix par ligne.
3. Lisez **Ce qui change**, puis cliquez sur **Ajouter ce champ**. La fiche se rouvre avec son champ.

**À savoir :** le champ paraît dans toutes les fiches de ce type. La méthode du projet change comme pour une rubrique ajoutée, et le
retour en arrière est le même. Un calcul ou une référence à un autre élément se règle dans le [Studio](03-methodes-studio.md).

### Regarder deux projets côte à côte

Pour comparer deux projets, ou lire l’un pendant que vous remplissez l’autre :

1. Ouvrez le projet où vous travaillez.
2. En haut de son menu, cliquez **Regarder un autre projet à côté**, le bouton aux deux colonnes.
3. Dans la seconde fenêtre, choisissez le projet à regarder dans la liste, puis ses rubriques dans **Menu**.

La seconde fenêtre sert à lire : rien ne s’y modifie. Elle se met à jour quand vous changez quelque chose dans la première.
**Ouvrir dans la fenêtre principale** y ouvre ce projet, sur la même rubrique.

**À savoir :**

- Le bouton paraît dès que vous avez deux projets actifs.
- L’écran se partage en deux. Fermez la seconde fenêtre, et la première reprend sa place.
- Pour exporter, imprimer, copier un lien ou demander à l’assistant, passez par la fenêtre principale.
- Le thème ou les colonnes que vous changez dans la seconde fenêtre ne sont pas gardés.

## Créer et modifier des actions

Une action est un travail à faire, avec une personne et une échéance.

1. Ouvrez le volet **Tâches**, rubrique **Actions**, puis cliquez **+ Action**.
2. Donnez un titre. Ajoutez si vous voulez le responsable, le début, l’échéance et la priorité.
3. Cliquez **Créer**. L’action reçoit une référence, par exemple A-1.

Le bouton **Autre élément…**, juste à côté, crée une décision, une réunion, un livrable ou un autre type d’élément.

**À savoir :** rien n’est enregistré avant **Créer**. Si ce bouton est grisé, la raison est écrite à côté, par exemple
« Remplissez « Titre » ».
Si le responsable ou la date manque, le message de création propose **Compléter**.
Une date à plus de vingt ans est acceptée, avec un avertissement : « Dans 34 ans : vérifiez l’année. »

![La liste des actions : statut, retard, responsable, priorité et échéance](images/img-liste-actions.webp)

### La fiche d’une tâche

Cliquez un titre pour ouvrir la fiche. Changez une information directement dans sa case.

![La fiche d’une action : statuts, champs, description ; commentaires à droite](images/img-fiche-action.webp)

| Où regarder | Ce que vous y trouvez |
|---|---|
| En haut | Le titre, le statut, ce qui bloque, les rappels |
| Au centre | Responsable, échéance, priorité, début, étape, étiquettes, puis la description |
| Plus bas | Totaux, liste à cocher, **Découpage**, **Dépendances**, éléments reliés, pièces jointes |
| À droite | Commentaires, avancement, dates imposées, temps passé, répétition, historique, **Archiver**, provenance |
| **Plus d’options**, en bas à droite | **Copier l’élément**, **Garder comme modèle de carte**, **Vers un autre projet…**, **Fusionner avec un doublon…** et, sur une carte sans statut, ses boutons |

**À savoir :**

- Une partie encore vide est repliée : cliquez sur son nom pour l’ouvrir. Dès qu’elle a un contenu, elle s’ouvre seule.
- La méthode choisit les champs. Certains champs ne paraissent que dans une situation donnée.
- Un champ calculé, comme une durée, se lit mais ne se modifie pas.
- **Totaux** additionne ou compte les éléments reliés et dit lesquels, si la méthode l’a prévu.
  Sur les cartes du Kanban, le bouton **Affichage** choisit les totaux à montrer.
- **Temps passé** paraît si la méthode suit la charge. Vous y démarrez un minuteur ou ajoutez un temps (voir le [chapitre 6](06-risques-budget.md)).
- Un fichier ou un courriel glissé sur la fiche rejoint ses **pièces jointes**, ou devient une tâche reliée
  (voir le [chapitre 8](08-documents-modeles.md#glisser-des-fichiers-ou-un-courriel)).
- Le cadre **Dates imposées** est décrit au [chapitre 20](20-planning-calendrier.md) et les rappels au [chapitre 21](21-ma-journee-rappels.md).
- **Archiver** retire l’élément du Kanban et des autres vues, mais le garde dans le projet (voir le [chapitre 19](19-kanban.md)).
- Un champ peut citer plusieurs personnes, 50 au plus. Chacune retrouve l’action dans « Mon travail », mais une seule reste responsable.
- Dans un projet clôturé, archivé ou en lecture seule, la fiche se lit sans se modifier. Elle en donne la raison.

### Passer d’une fiche à l’autre

Les deux flèches en haut de la fiche ouvrent la précédente ou la suivante. L’ordre est celui de l’écran d’où vous venez :
la liste triée, une colonne du Kanban, le Gantt. Un nombre dit où vous en êtes, par exemple « 3 / 12 ».
Au clavier : **Alt** et **Page suivante** ou **Page précédente**.

Pour garder la liste sous les yeux, cliquez **Mettre la fiche à côté de la page**, en haut de la fiche. La page reste utilisable :

- cliquez un autre titre pour voir sa fiche ; la ligne ouverte est marquée ;
- cochez, triez ou filtrez, la fiche reste ;
- **Échap** ferme la fiche quand le curseur est dedans.

Si vous passez à une autre fiche avec un commentaire commencé, l’application vous demande quoi en faire, comme quand vous fermez.
Si vous changez de rubrique, la fiche posée à côté reste, avec ce que vous écrivez.

Le même bouton remet la fiche au centre. Votre choix vaut pour toutes les fiches, et se retrouve dans **Paramètres**, rubrique **Apparence**.

### Tout s’enregistre seul

La fiche n’a pas de bouton pour enregistrer. Un texte s’enregistre quand vous quittez son champ,
et un long texte dès que vous cessez d’écrire un instant. Une date, une case ou un choix s’enregistre aussitôt.
En bas, une phrase vous le confirme : « Enregistré à 14 h 32 ». **Fermer** suffit pour quitter.

- **Revenir en arrière** : **Ctrl + Z** défait votre frappe dans le champ. **Annuler la dernière modification**, en bas, remet la valeur
  précédente. Cliquez plusieurs fois pour remonter plus loin.
- **Corriger une valeur refusée** : elle reste à l’écran avec un message, mais n’est pas enregistrée. Les autres champs le sont.
  Si vous fermez sans corriger, la fiche vous prévient.
- **Retrouver une ancienne valeur** : l’**Historique** de la fiche montre les 200 dernières modifications.
  L’**Historique** du projet les garde toutes.
- **Champ changé ailleurs pendant votre saisie** : choisissez **Garder ma saisie** ou **Prendre la version à jour**.
- **Espace de travail verrouillé pendant la saisie** : une valeur à corriger est mise de côté.
  À la réouverture, le cadre « Saisie retrouvée » vous la montre.
- **Supprimer** : l’application demande confirmation, puis propose **Annuler** pendant au moins 10 secondes.
  Ensuite, passez par **Éléments supprimés**, sous le menu du projet.
- **Commentaire commencé mais pas publié** : fermer ou archiver la fiche pose d’abord une question. **Supprimer** le signale aussi.

### Changer le statut

Le statut dit où en est l’élément. Cliquez l’un des boutons placés sous le titre : la fiche reste ouverte.

- Un bouton grisé n’est pas encore possible. La raison est écrite dessous, par exemple « Le champ « Décideur » doit être renseigné. »
- Certains statuts demandent un commentaire ou une information. Remplissez, puis cliquez **Confirmer**.
- **Exception justifiée…** paraît si la méthode permet de passer outre.
  Écrivez pourquoi, puis cliquez **Passer avec une exception justifiée** : l’historique garde votre raison.
- Pour un élément bloqué, **Ce qui bloque** rappelle le motif et depuis combien de jours.

![Un bouton de statut grisé : ce qui manque est écrit dessous](images/img-condition.webp)

### Relier des tâches

Le cadre **Dépendances** de la fiche dit ce que la tâche attend et ce qu’elle bloque.

1. Choisissez **Attend**, **Bloque** ou **Reliée à**.
2. Tapez le titre ou la référence de l’autre tâche.
3. Choisissez-la avec les flèches, puis **Entrée**.

La case ronde termine la tâche liée. Son titre ouvre sa fiche. La croix retire le lien, et **Annuler** le remet.

**À savoir :** ce sont les mêmes liens que dans le Planning. Deux tâches qui s’attendent l’une l’autre sont refusées.
Un lien « Reliée à » se lit et se retire dans le cadre **Éléments reliés**.
Les liens vers un autre projet se lisent dans le volet **Planning**, rubrique **Dépendances** (au besoin, sous **Voir … de plus**).

### Faire revenir une action

Le cadre **Échéance qui se répète** recrée une action chaque semaine, chaque mois ou au rythme de votre choix.

1. Donnez d’abord une échéance à l’action.
2. Réglez **Tous les** : un nombre, puis des jours, des jours de travail, des semaines, des mois ou des ans.
   Vous pouvez aussi choisir des jours de la semaine, ou un jour du mois comme « le 2e mardi ».
3. Cochez **Répéter l’échéance**.

Quand vous terminez l’action, l’application crée la suivante avec la nouvelle échéance. Un message propose **Annuler**.
Si l’action est terminée ailleurs, par exemple par un import, cliquez **Créer l’action suivante** dans sa fiche.

**À savoir :**

- L’action suivante garde le partage du travail entre les personnes. Si vous suiviez l’action terminée, vous suivez la suivante.
  Vos rappels ne sont pas repris : posez-les sur la nouvelle action.
- Pour changer le rythme ensuite, réglez-le, puis cliquez **Enregistrer**.
- **Mettre cette répétition en pause** l’arrête, **Reprendre cette répétition** la relance.
- Ce cadre paraît si la méthode montre ces actions dans un Kanban. Le détail est au [chapitre 19](19-kanban.md).

### Comprendre les champs

Sur une fiche de risque ou de budget, le lien **Comprendre les champs** explique chaque champ de votre méthode.
Vous y lisez le rôle de chacun : probabilité, impact, criticité ; prévu, commandé, payé.
L’aide s’ouvre par-dessus la fiche, sans toucher à votre saisie.

**À savoir :** l’exemple chiffré est général et porte la mention « Exemple ». Il se lit aussi dans **Aide**, onglet **Comprendre les champs**.

### Agir d’un clic droit

Faites un clic droit sur une ligne, une carte de la galerie, une barre du planning ou un élément du calendrier. Le même menu s’ouvre partout :

- **Ouvrir la fiche** et **Copier le lien** ;
- **Terminer**, ou **Rouvrir** si l’élément est terminé ;
- **Changer le statut…**, **Changer le responsable…**, **Changer l’échéance…** et **Ranger sous…** ;
- **Mettre à la corbeille…**, après confirmation.

Un geste qui ne vous est pas permis est grisé, et le menu dit pourquoi.

Au clavier, placez-vous sur l’élément et faites **Maj + F10**, ou appuyez sur la touche **Menu**. **Échap** ferme le menu.
Chaque changement s’annule par **Annuler** ou **Ctrl + Z**.

**À savoir :** le menu ne propose que ce que la méthode permet. Dans un projet clôturé, il dit pourquoi un geste ne sert pas.
Dans le Kanban d’un projet, la carte garde son propre menu ([chapitre 19](19-kanban.md)). Dans « Toutes les tâches », le menu vaut dans les quatre affichages.

## Sous-éléments et découpage du projet

Un élément peut en contenir d’autres : un lot et ses tâches, une tâche et ses sous-tâches.
Chaque sous-élément garde sa référence, sa fiche et sa place dans le Kanban.

Dans la fiche, allez au cadre **Découpage** :

- **Ajouter un sous-élément** : tapez un titre, puis **Entrée**, et continuez avec le suivant.
- **En ajouter plusieurs** : collez une liste. Chaque ligne devient un sous-élément, 200 au plus.
- **Ranger l’élément sous un autre** : choisissez-le dans **Parent**. Le choix « (aucun : à la racine) » l’en sort.
- **Suivre l’avancement** : chaque ligne montre le statut, l’échéance et la personne. Le cadre dit aussi, par exemple, « 2 sur 5 terminés ».
- **Agir sur un sous-élément** : la case ronde le termine, son titre ouvre sa fiche.

![Le cadre Découpage : trois sous-éléments, puis les dépendances de la tâche](images/img-fiche-decoupage.webp)

**À savoir :** un sous-élément créé ici prend le type et l’étape de son parent. Le découpage compte 10 niveaux au plus.
Un élément ne peut pas être rangé sous l’un de ses propres sous-éléments.

### Terminer le parent

Quand le dernier sous-élément se termine, une notification propose de terminer aussi le parent. Sa fiche le propose tant qu’il
reste ouvert. **Toujours le faire** ajoute un automatisme au projet, réglable dans la rubrique **Automatismes**. Rien ne se
termine sans votre accord.

### Voir l’arbre

En haut à droite d’une liste, la bascule **Liste | Arbre | Galerie** propose trois présentations. **Arbre** montre les mêmes éléments rangés sous leur parent.
L’arbre numérote chaque ligne (« 1.2.3 ») et ajoute des cumuls :

| Colonne | Ce qu’elle calcule |
|---|---|
| **Charge cumulée** | La somme des sous-éléments, si la méthode suit la charge |
| **Dates cumulées** | Du début le plus tôt à la fin la plus tardive |
| **Avancement** | Les éléments terminés du dernier niveau, en nombre et en pourcentage, et selon leur charge si la méthode la suit |

Les cumuls portent sur les éléments visibles, sans les annulés ni les supprimés. Ils ne changent aucun champ.
La charge propre du parent est rappelée quand elle est différente.
Si les dates du parent sont plus courtes que celles des sous-éléments, l’arbre le dit.

![L’arbre : numéros, dates cumulées et avancement de chaque parent](images/img-arbre.webp)

Pour ranger les lignes, glissez le titre d’une ligne :

- **entre deux lignes** : elle prend cette place, au même niveau que la ligne visée ;
- **sur une ligne** : elle passe dessous, avec ses propres sous-éléments.

Le Gantt montre le même ordre : une ligne rangée ici l’est aussi là-bas, et l’inverse.

Au clavier :

- **↑** et **↓** changent de ligne, **Début** et **Fin** vont à la première et à la dernière. **Entrée** ouvre la fiche.
- **→** déplie une ligne, puis descend dans ses sous-éléments. **←** la replie, puis remonte à son parent.
- **Alt + ↑** et **Alt + ↓** montent ou descendent la ligne parmi celles du même niveau.
- **Alt + Maj + →** range la ligne sous la précédente du même niveau. **Alt + Maj + ←** la remonte d’un niveau.

Chaque déplacement est annoncé, avec un bouton **Annuler**. **Ctrl + Z** l’annule aussi.

**À savoir :**

- Recherche, filtre et éléments masqués sont ceux de la liste. Un parent gardé pour situer ses enfants porte la mention « hors filtre ».
- Un clic sur un en-tête trie les éléments d’un même parent entre eux. Le troisième clic retire ce tri.
- Tant qu’une colonne est triée, une ligne ne se glisse que sous une autre. Retirez le tri pour la poser entre deux lignes.
- L’arbre montre les colonnes prévues par la méthode, pas celles de votre affichage. L’export se fait depuis **Liste**.
- Le choix **Arbre** est gardé jusqu’à la fermeture de l’application.
- Le Gantt montre aussi le découpage (voir le [chapitre 20](20-planning-calendrier.md)).

### Supprimer un parent

La confirmation dit combien de sous-éléments remontent à la racine. Ils ne sont pas supprimés.
Restaurez le parent depuis la corbeille : ils reprennent leur place.

## Les vues

Une vue montre les mêmes éléments d’une autre façon. Une action garde partout la même référence.

- **Liste** : une ligne par élément, à corriger sur place (voir plus bas).
- **Galerie** : une fiche par élément, avec son image (voir plus bas).
- **Kanban** : des cartes à glisser dans vos colonnes (voir le [chapitre 19](19-kanban.md)).
- **Planning** : des barres dans le temps, en **Frise**, en **Gantt**, en **Réseau** ou par **Équipe** (voir le [chapitre 20](20-planning-calendrier.md)).
- **Calendrier** : les éléments à leur date (même chapitre).

**À savoir :**

- Un élément dont l’échéance est passée est **En retard**. Chaque vue écrit le nombre de jours en jaune, par exemple « 5 jours de travail de retard », « 5 j de retard » sur une carte et dans le calendrier, ou « 5 j » à côté d’un nom dans le Planning.
- Un élément bloqué porte une main et le mot de son statut, en rouge.
- La Liste montre d’abord 200 lignes et le Kanban 200 cartes par colonne. La suite s’affiche quand vous descendez,
  ou avec le bouton placé à la fin. Les comptes, le tri, le filtre et l’export portent sur tout.

### Travailler dans la liste

La liste se remplit et se corrige sans ouvrir de fiche.

- **Terminer** : cochez la case ronde devant le titre. **Annuler** rend le statut précédent.
- **Modifier** : cliquez dans une case et changez la valeur, puis **Entrée** ou un clic ailleurs. **Échap** garde l’ancienne valeur.
  Si la valeur a changé ailleurs pendant ce temps, la case le dit : **Entrée** la remplace, **Échap** la garde.
- **Ajouter** : cliquez **Ajouter une ligne** sous la liste, tapez un titre, puis **Entrée**.
  Collez plusieurs lignes pour créer plusieurs éléments, 200 au plus. **Annuler** les retire.
- **Revenir en arrière** : **Ctrl + Z** annule le dernier geste, puis les précédents, dix au plus. Ils sont oubliés quand vous quittez la liste.
- **Trier** : cliquez un en-tête de colonne. Un second clic inverse l’ordre. Les titres restent en haut quand vous descendez.
  **Maj** et un clic sur un autre en-tête ajoutent un tri, trois au plus : par responsable, puis par échéance.
- **Ranger les colonnes** : glissez un en-tête vers sa place. Tirez son bord droit pour élargir la colonne.
- **Rechercher** : tapez un titre ou une référence. La case **Masquer les terminés** allège la liste : elle cache aussi les éléments annulés.
- **Filtrer** : le bouton **Filtrer** est le même dans toutes les vues (voir le [chapitre 19](19-kanban.md)).

Pour changer plusieurs lignes d’un coup :

1. Passez la souris à gauche d’une ligne et cochez sa case. La case de l’en-tête prend toutes les lignes.
2. Pour prendre une suite de lignes, cochez la première, puis la dernière avec **Maj** enfoncée.
3. Choisissez un geste dans la barre : **Changer le statut…**, **Changer le responsable…** ou **Changer l’échéance…**.
4. Cliquez **Appliquer**.

![Trois lignes cochées et, au-dessus, les boutons pour les changer ensemble](images/img-actions-lot.webp)

**Changer l’échéance…** pose une nouvelle date, efface la date ou la décale d’un nombre de jours. Un nombre négatif l’avance.
**Autres gestes** change une étiquette, l’étape, le parent ou une autre information, comme la priorité ou le sprint. Il met aussi à la corbeille.
**Vers un autre projet…** y déplace ou y copie les lignes (voir [plus bas](#envoyer-un-élément-dans-un-autre-projet)).
Avec deux lignes du même type, **Fusionner les deux…** en fait une seule (voir [plus bas](#fusionner-deux-éléments-en-double)).
**Ne plus choisir** décoche toutes les lignes.

**À savoir :**

- Si une ligne ne peut pas changer, elle est laissée de côté. Le message donne sa référence et la raison.
- Un seul **Annuler** défait tout le geste.
- Une case à plusieurs choix ou plusieurs personnes reste ouverte pendant que vous cochez. **Entrée** ou un clic ailleurs enregistre.
- Sur plusieurs lignes, **Ajouter à la liste** garde ce que chaque ligne porte déjà. **Remplacer la liste** ne garde que votre choix.
- Un long texte, un fichier, ou un champ à plusieurs éléments se modifie dans la fiche.
- Au clavier, les flèches passent d’une case à l’autre depuis le titre.
- Le changement de statut suit les règles de la méthode. Un motif peut vous être demandé.
- Ces gestes demandent un projet que vous pouvez modifier.

### Remplir la liste comme un tableur

Vous pouvez choisir un bloc de cases, y coller un tableau copié d’Excel, ou recopier une valeur vers le bas.

1. Appuyez sur une case et glissez jusqu’à la dernière. **Majuscule** + clic, ou **Majuscule** + flèches, étend le bloc.
2. Une barre paraît sous la liste. Choisissez le geste :
   - **Ctrl + V** colle le tableau copié d’Excel, à partir de la première case du bloc.
   - **Recopier vers le bas** (Ctrl + D) met la première ligne du bloc dans les suivantes.
   - **Copier** (Ctrl + C) prend le bloc pour un tableur.
3. **Annuler**, dans le message, défait tout le geste.

![Un bloc de cases choisi, et la barre qui propose de le copier ou de le recopier](images/img-bloc-cases.webp)

Pour coller sans choisir de bloc, cliquez la première case à remplir, puis **Ctrl + V**.

**À savoir :**

- Une personne, un choix et un statut se collent par leur nom. Une date s’écrit avec l’année entière, comme 31/12/2026.
- Si une valeur ne se lit pas, une fenêtre le dit avant d’écrire. Vous pouvez changer le reste ou tout laisser.
- Aucune ligne n’est créée. Le titre et la référence ne changent pas.
- Une valeur seule remplit tout le bloc. Une case vide efface la valeur.
- 500 lignes au plus à la fois. Un statut qui demande un motif se change seul.
- **Échap** ou **Ne plus choisir** abandonne le bloc.

### Choisir l’affichage de la liste

Le bouton **Affichage…** adapte la liste à votre façon de lire. Il ne change ni la méthode ni le projet.

1. Dans **Regrouper par**, choisissez statut, échéance, responsable, priorité, étape, étiquette, élément relié ou un autre champ à liste.
   **Puis, dans chaque groupe** range chaque groupe à son tour : par responsable, puis par statut.
2. Dans **Trier par**, choisissez l’ordre des lignes. **Puis par** départage celles qui sont à égalité.
3. Cochez les colonnes à montrer. Les flèches changent leur ordre.
4. Pour retrouver cet affichage plus tard, donnez-lui un nom, puis cliquez **Enregistrer la vue**.

La vue garde les colonnes et leur largeur, les regroupements, les tris, les éléments masqués et le filtre en cours. Son nom paraît au-dessus de la liste :
cliquez-le pour la retrouver. **Supprimer**, dans la fenêtre **Affichage…**, l’enlève.
**Revenir à l’affichage de départ** efface vos choix.

**À savoir :**

- Un clic sur le titre d’un groupe le replie. Si un groupe a un bouton **Ajouter**, la ligne créée y est déjà rangée.
- Un élément qui a deux étiquettes, ou qui cite deux personnes, deux éléments ou deux choix, paraît dans deux groupes.
- Un double clic sur le bord d’un en-tête rend toutes les largeurs automatiques.
- Au clavier, depuis un en-tête : **Alt** et une flèche déplacent la colonne. Avec **Maj** en plus, elle change de largeur.
- Vos colonnes et vos regroupements restent d’une ouverture à l’autre. Pour garder aussi le tri et les éléments masqués, enregistrez la vue.
- La colonne **Étiquettes** paraît dès qu’un élément en porte une. Elle ne va pas dans l’export.
- Vous pouvez garder 20 affichages par liste.

### Faire un total au pied de la liste

Sous chaque colonne de nombres, le menu **Calculer…** propose **Somme**, **Moyenne**, **Plus petit** et **Plus grand**.

- Le calcul porte sur toutes les lignes que le filtre laisse, même celles qui ne sont pas encore à l’écran.
- Si la liste est regroupée, chaque groupe montre aussi son résultat.
- Une ligne sans nombre ne compte pas.
- Quand le projet gère la TVA, un total de montants compte en HT ou en TTC, comme le budget, et il le dit.
- Le choix est gardé avec l’affichage de la liste, et dans une vue enregistrée.

### Colorer selon une condition

Une couleur fait ressortir ce qui compte pour vous, par exemple les actions de priorité haute.

1. Cliquez **Couleurs…**, au-dessus de la liste, du Kanban, du Planning ou du Calendrier.
2. Cliquez **Ajouter une couleur** et choisissez-la.
3. Sous **Quand**, ajoutez une ou plusieurs conditions. La vue change tout de suite.
4. Cliquez **Fermer**.

![Les actions de priorité haute en rouge, avec la légende au-dessus de la liste](images/img-couleurs.webp)

**À savoir :**

- L’affichage **Équipe** du Planning n’a pas de couleurs.
- Vos couleurs sont à vous seul et valent pour ces quatre vues du projet. Une ligne au-dessus de la vue dit ce que chacune veut dire.
- Si un élément remplit plusieurs conditions, la première donne sa couleur. Glissez une couleur par sa poignée pour changer l’ordre.
- Dans le Planning et le Calendrier, un élément bloqué garde son rouge. Un jalon et une tâche qui en regroupe d’autres gardent leur aspect.
- Vous pouvez poser 8 couleurs par projet.

### Voir en galerie

La galerie montre une fiche par élément, avec son image en haut. Elle convient à des lieux, des équipements ou des maquettes.

- Cliquez sur **Galerie**, en haut à droite d’une liste. Une méthode peut aussi avoir sa propre vue Galerie.
- Cliquez une fiche pour l’ouvrir.
- Recherche, tri, **Filtrer**, **Affichage…** et **Exporter…** sont ceux de la liste. Les colonnes choisies s’écrivent sous le titre.

L’image vient d’un champ **Fichier ou image**, sinon de la couverture de la carte, sinon de la première image jointe.

**À savoir :**

- L’image est un fichier PNG, JPEG, GIF ou WebP de 5 Mo au plus. Sans image, la fiche garde un cadre gris.
- Le choix **Galerie** est gardé jusqu’à la fermeture de l’application.

### Quand une vue ne montre pas tout

La méthode peut limiter une vue, par exemple aux échéances des 30 prochains jours.
Une ligne dit alors ce que la vue montre et combien d’éléments elle cache.

- **Tout montrer** affiche tous les éléments, jusqu’à la fermeture de l’application ou au changement de projet.
- **Appliquer la condition de la vue** revient en arrière.

Un élément créé depuis cette vue reçoit ce qu’il faut pour y rester. Si ce n’est pas possible, un message vous prévient.
Ces limites se règlent dans le Studio (voir le [chapitre 3](03-methodes-studio.md)).

## Exporter une vue

L’export enregistre la vue dans un fichier, pour la partager ou l’imprimer.

1. Dans la vue, cliquez **Exporter…**.
2. Si la question « Que voulez-vous exporter ? » paraît, choisissez une réponse.
3. Choisissez le **Format** : `.xlsx`, `.ods`, `.csv` ou `.pdf`.
4. Cliquez **Choisir l’emplacement et exporter**, puis un dossier hors de celui de l’Espace de travail.

La question de l’étape 2 paraît si un filtre ou la condition de la vue est actif, ou si des cartes sont archivées :

- **Toutes les lignes** : sans le filtre et avec les cartes archivées. Dans la Liste, votre recherche et les éléments masqués comptent toujours.
- **Seulement ce qui est affiché** : les lignes que le filtre retient, 20 000 au plus.

![Exporter une liste filtrée : deux réponses, puis le format](images/img-exporter-vue.webp)

| Vue | Ce qui compte comme affiché | Ordre du fichier |
|---|---|---|
| Liste | Les lignes de la liste | Vos colonnes, votre tri et vos groupes |
| Kanban | Les cartes des colonnes affichées | Par référence |
| Planning | La frise et les éléments non planifiés | Par référence |
| Calendrier | Tous les mois, et les éléments sans date | Par référence |

**À savoir :**

- L’export ne change rien dans le projet.
- Dans un classeur, un nombre et une date sont de vraies valeurs : ils s’additionnent et se trient. Le reste est du texte, sans formule.
  Un montant y est écrit sans sa devise.
- Vos couleurs, leur sens et les totaux du pied de la liste sont dans le fichier, sauf en `.csv`. Les totaux de chaque groupe n’y sont pas.
  Un PDF qui dessine le Kanban ou le planning n’a pas les couleurs.
- Un fichier existant n’est remplacé qu’après votre confirmation.
- Les nombres de lignes sont ceux du moment où vous ouvrez la fenêtre.

### Imprimer la frise en PDF

Ce PDF reprend la frise du Planning comme vous la voyez : échelle, regroupement et filtre.

1. Dans **Planning**, affichez la **Frise**, puis cliquez **Exporter…**.
2. Cliquez **Exporter la frise en PDF…** et lisez ce qui sera imprimé.
3. Cliquez **Choisir l’emplacement et imprimer**.

Les pages sont en A4 paysage, avec le titre du projet, la date et le numéro de page.
Une frise large est coupée en plusieurs pages. Les éléments sans date sont listés à la fin, sous « Non planifiés ».

**À savoir :**

- La frise compte 400 jours, semaines ou mois au plus, et 2 000 éléments. Au-delà, prenez une échelle plus large ou filtrez.
- Les éléments dont les dates sont trop éloignées ne sont pas imprimés. La fenêtre le dit.
- Les barres ne montrent ni le retard ni les jours non travaillés.

## Le tableau de bord

Le tableau de bord dit où en est le projet et ce qui demande votre attention. Il se calcule seul, à partir des éléments du projet.

Ouvrez le volet **Tableau de bord**, puis la rubrique du même nom. Un clic sur un élément ouvre sa fiche.

![Tableau de bord : le blocage, les retards, puis ce qui vient](images/img-tableau-bord.webp)

### Lire le tableau de bord

Les encarts se lisent de haut en bas, du plus urgent au moins urgent.

| Encart | Ce qu’il montre |
|---|---|
| **Blocages** | Ce qui est bloqué, en rouge avec une main, et ses jours de retard |
| **En retard** | Les éléments non terminés dont l’échéance est passée |
| **À venir** | Les prochaines actions qui ont une échéance |
| **Décisions à prendre** | Les décisions qui ne sont pas encore prises |
| **Prochaine réunion** | La réunion à venir la plus proche |
| **Prochain jalon** | Le jalon de l’étape en cours, sa date et ses prérequis remplis. Sans étapes, le prochain jalon daté |
| **Prochaine action** | La première action à faire qui n’est pas déjà en retard |
| **Avancement** | Les éléments terminés, type par type |
| **À vérifier** | Les alertes de la méthode, par exemple une action en cours sans responsable |
| **Propositions à valider** | Ce qui attend votre accord dans la rubrique **Propositions** |

**En retard** et **À venir** sont dessinés dans le temps. La barre va du début à l’échéance et le trait jaune montre le retard.
Le trait vertical marque aujourd’hui.

En haut, le tableau de bord rappelle la date visée du projet et le temps qui reste, par exemple « Date de l’événement : 12/03/2027, dans
12 jours ». Elle vient de la **Fiche projet**. Rien ne paraît si la fiche n’a pas cette date.

Tout en bas, **Voir le détail** ouvre le reste : météo, risques, budget, marchés, documents à examiner et dernières modifications.
Si un de ces encarts contient une alerte, le titre le dit.

**À savoir :**

- Un élément bloqué n’est montré qu’une fois, dans **Blocages**, même s’il est en retard.
- Une liste montre ses premiers éléments, six en général. Le nombre total est à côté de son titre.
- Un encart vide est masqué : budget, marchés, invités ou réservations sans rien de saisi, par exemple. Il revient dès qu’il a quelque chose à montrer.
- Dans un projet qui débute, **Commencez par** propose d’ajouter un élément, de planifier une réunion et de compléter la fiche.
  Le cadre reste jusqu’au dernier geste.

### Comprendre l’avancement

L’encart **Avancement** compte les éléments terminés, parmi ceux qui ne sont pas annulés. Il suit le travail : actions, livrables,
documents et jalons. Les risques, les réunions, les décisions et le budget n’y entrent pas.

- Les actions et les livrables viennent en premier. **Voir tout** montre les autres types.
- S’il y a plusieurs types, une ligne **Total** les réunit. Passez la souris dessus pour lire ce qui compte.
- **Voir le détail**, dans cet encart, donne le nombre d’éléments terminés. Si la méthode suit la charge, il ajoute les trois mesures ci-dessous.

| Mesure | Ce qu’elle dit |
|---|---|
| **Part de la charge prévue** | Le poids des éléments terminés dans la charge prévue |
| **Charge réalisée** | La somme des temps saisis |
| **Reste à faire** | La charge qui reste, d’après la rubrique **Temps** |

Dès que la méthode a un type d’action, de livrable, de jalon ou de document, seuls ces types comptent. Pour compter un type créé dans
**Méthodes**, cochez **Livrable**, **Jalon** ou **Action suivie** sous **Usages transverses**. Quand les autres éléments sont plus nombreux que ceux qui comptent, l’encart le dit.

Pour savoir comment une mesure est calculée, ouvrez **Unité, date d’arrêté, exclusions et sources**.

**À savoir :** le portefeuille et la liste des projets donnent le même total.

### Personnaliser le tableau de bord

La méthode peut choisir les encarts, leur place et leur taille, et ajouter une liste ou un graphique
(voir le [chapitre 3](03-methodes-studio.md)).

Vous pouvez aussi l’adapter pour vous :

1. Cliquez sur **Personnaliser**, en haut à droite.
2. Glissez un encart pour le déplacer. Tirez son coin, en bas à droite, pour l’étirer.
3. **Ajouter un encart** propose des graphiques et les encarts que vous aviez retirés.
4. Le bouton **…** d’un encart permet de le **Retirer**, de le déplacer ou de choisir sa largeur sans glisser.
5. Cliquez sur **Enregistrer le tableau de bord**.

Le bouton **…** de la barre propose deux autres gestes :

- **Enregistrer pour tous mes projets de cette méthode** ;
- **Revenir à la méthode**, qui annule vos choix.

Les deux flèches courbes défont ou remettent le dernier geste. **Ctrl + Z** et **Ctrl + Y** font de même.

Au clavier, les flèches déplacent l’encart depuis sa poignée, ou l’étirent depuis son coin. **Début** rend la hauteur au contenu.

#### Ajouter un graphique

1. Dans **Ajouter un encart**, prenez un graphique tout prêt, comme **Qui fait quoi**, ou **Nouveau graphique…**.
2. **Régler…**, dans le menu de l’encart, change ce qu’il compte. Les réglages sont ceux des [Rapports](07-portefeuille.md).

Un graphique range et compte aussi avec les champs du projet, comme le budget par lot.
Un graphique ne compte que le projet ouvert. Cliquez sur une barre ou un nombre pour voir ses lignes.

**À savoir :**

- Vos choix valent pour ce projet. Vos autres projets et la méthode ne changent pas.
- **Exporter** revient une fois le tableau de bord enregistré.
- Un tableau de bord composé par la méthode montre tous ses encarts côte à côte. **À venir** et le repli **Voir le détail** du bas n’y sont
  pas. C’est le cas de la plupart des méthodes prêtes à l’emploi.
- Pour avoir **À venir** malgré tout, ajoutez cet encart dans une méthode à vous, onglet **Tableau de bord** de « Méthodes ».
- Si la méthode change de version, un message vous invite à vérifier votre tableau de bord. Cliquez sur **Compris** pour le fermer.
- Un encart ajouté par la méthode est entouré d’un trait. Il porte la mention **Nouveau dans la méthode** pendant la personnalisation.

### Voir la répartition des cartes

Si la méthode a un Kanban, le bouton **Afficher la répartition des cartes du tableau** est sous les encarts. Il ouvre, pour chaque
Kanban, le nombre de cartes par colonne, par responsable et par étiquette. Ces nombres ne changent ni l’avancement ni les rappels.

### Exporter ou imprimer le tableau de bord

**Exporter…** enregistre dans un fichier le tableau de bord du jour.

1. Cliquez sur **Exporter…**, en haut à droite.
2. Choisissez le format, puis cliquez sur **Exporter**.
3. Choisissez l’emplacement, hors du dossier de l’Espace de travail.

| Format | Ce que vous obtenez |
|---|---|
| **PDF** | Un document A4, à imprimer ou à joindre, avec le graphique du budget s’il y en a un |
| **Excel (.xlsx)** | Une feuille de tableaux. Les valeurs sont du texte, sans formule |

**À savoir :**

- Le fichier reprend vos encarts, dans votre ordre, même ceux de **Voir le détail**. Un encart que vous avez retiré n’y est pas.
- Ses listes sont complètes. Seules les dernières modifications s’arrêtent à huit, comme à l’écran.
- Si la méthode suit la charge, les mesures de l’avancement y sont, avec leur règle et leurs sources.
- La répartition des cartes n’y est pas.
- Un fichier qui existe déjà n’est remplacé qu’avec votre accord.

**Imprimer**, à côté, ouvre la fenêtre d’impression de votre ordinateur. Seul le tableau de bord sort, sous le nom du projet et la
date, sans menu ni boutons. Les parties repliées sont imprimées ouvertes. La répartition des cartes sort si vous l’avez affichée.

## Suivre un déploiement par vagues

La rubrique **Déploiement**, dans le volet **Planning**, suit chaque site, poste, service ou application, étape par étape. Elle
sert aussi à une migration ou à un inventaire. Elle est facultative : la méthode du projet doit l’avoir.

Pour l’ajouter à une méthode : **Studio**, **Méthodes**, ouvrez un brouillon, puis **Réglages avancés**, **Types d’éléments**. En bas,
dépliez **Ajouts prêts à l’emploi et réglages des modules**, puis **Déploiement par vagues**. Pour un projet déjà commencé, utilisez **Ajouter une rubrique…**, sous son menu. Dans la méthode, cliquez sur **Partir de l’exemple recommandé**. Renommez, ajoutez, déplacez ou retirez les étapes.

### Remplir la grille

1. Créez vos vagues avec **Ajouter une vague**, chacune avec ses dates. Les vagues sont facultatives.
2. Cliquez sur **Ajouter plusieurs lignes…** et collez une liste de noms. Depuis un tableur, une seconde colonne donne le lieu.
3. Cliquez sur une case pour noter l’étape : faite, prévue ou sans objet.

Pour noter la même chose sur plusieurs lignes, cochez-les, puis cliquez sur **Noter une étape…**. **Annuler** défait tout le
geste.

Le statut suit les étapes : en cours dès la première faite, terminé après la dernière, rouvert si une étape n’est plus faite. Décochez **Mettre aussi le statut à
jour** pour le laisser.

Au clavier, les flèches passent d’une case à l’autre. **Entrée** ouvre la case.

Sur un long projet, seules les premières vagues sont ouvertes. Les suivantes et les vagues terminées sont repliées : cliquez sur leur
nom pour les ouvrir. La recherche et **Choisir toutes les lignes montrées** portent aussi sur les lignes repliées.

### Décaler les dates

Une vague change de date ? Ses lignes gardent les leurs, et un message propose de les décaler d’autant. Sinon, cochez les lignes, puis **Décaler les dates…**.
Écrivez un nombre de jours, négatif pour avancer. Seules les étapes encore à faire bougent, et une étape prévue un jour de travail y reste.

Une case en pointillé est prévue avant ou après sa vague. La ligne de la vague compte ces dates.

### Suivre le matériel reçu

Si la méthode suit le matériel de ses achats, **Ajouter plusieurs lignes…** montre d’abord **Matériel reçu, pas encore suivi ici**. Cochez ce que
vous déployez : chaque matériel a sa ligne.

La grille écrit, sous le nom de la ligne, son matériel et où il en est : reçu, remis ou retiré. Pour le remettre à quelqu’un, ouvrez
**Marchés et achats**, onglet **Matériel**.

Pour une grille déjà là, choisissez **Champ du matériel reçu** dans les réglages de la méthode.

### Signaler un blocage

Cochez les lignes, puis **Signaler un blocage…** et écrivez la raison. Elle s’affiche dans la grille et au tableau de bord.
**Lever le blocage** rend à chaque ligne le statut que ses étapes appellent.

### Lire l’avancement

- Chaque vague montre ses lignes finies, en retard et bloquées. Quand tout est fini, **Terminer la vague** apparaît.
  La terminer avant, depuis sa fiche, demande une confirmation qui compte les lignes ouvertes.
- **Prévu et fait** compare, jour après jour, ce qui devait être fini et ce qui l’est.
- Une étape sans objet ne compte pas. Une ligne abandonnée non plus.
- **Exporter…** écrit la grille entière dans un document ou un classeur.

## Météo et points d’avancement

Un **point d’avancement** garde l’état du projet à une date : votre météo, votre commentaire et les chiffres du jour. Vous en tirez le
rapport et le diaporama du comité.

### Faire un point

1. Ouvrez le volet **Tableau de bord**, puis la rubrique **Points d’avancement**.
2. Cliquez sur **+ Point d’avancement**.
3. Vérifiez la **Date du point** : c’est aujourd’hui par défaut.
4. Choisissez la météo : **Bon**, **À surveiller** ou **En difficulté**.
5. Au besoin, écrivez un commentaire et cochez des **Pièces du point**. Ce sont des documents du projet.
6. Cliquez sur **Enregistrer le point**.

![Un nouveau point : date, météo, commentaire, pièces ; dessous, le point précédent](images/img-points-avancement.webp)

La météo est votre avis : Project OS ne la calcule pas. Celle du dernier point s’affiche à deux endroits :

- dans l’encart **Météo du projet**, sous **Voir le détail** du tableau de bord, avec la date, la personne et le commentaire ;
- dans le portefeuille (voir le [chapitre 7](07-portefeuille.md)).

Vous pouvez corriger ou retirer un point :

- **Modifier la météo** corrige la météo et le commentaire d’un point, rien d’autre.
- **Mettre à la corbeille** retire le point. Vous le restaurez depuis **Éléments supprimés**, sous le menu du projet.

**À savoir :**

- Faites le point le jour même. Un point daté d’hier garde les éléments tels qu’ils sont aujourd’hui.
- Plusieurs points le même jour sont possibles. Le plus récent donne la météo du projet.
- Un projet clos ne reçoit plus de point. Ses points se lisent et s’exportent toujours.

### Ce qu’un point garde

Le point garde ces valeurs, qui ne changent plus :

- l’avancement, la prochaine action et la prochaine réunion ;
- les retards, avec le nom de la personne responsable ce jour-là ;
- les éléments bloqués, les décisions attendues et les risques ouverts ;
- les écarts avec la dernière référence, en jours de travail de l’équipe, et les totaux du budget ;
- les pièces cochées et leur numéro de version, sans copie du fichier.

**Voir la photographie** montre les mesures de ce jour-là, leur règle et leurs sources, puis les pièces. Le tableau de bord, lui,
montre toujours la situation d’aujourd’hui.

**Ajouter des pièces…**, dans la photographie, joint d’autres documents après coup. Ils sont listés à part, sous **Pièces ajoutées après
le point**.

**À savoir :** un élément supprimé ensuite n’apparaît plus dans le point. Une pièce supprimée est signalée, sans son titre.

### Préparer le comité

Chaque point a ses boutons :

| Bouton | Ce qu’il fait |
|---|---|
| **Préparer le rapport** | Ouvre **Communications** sur ce point, avec le texte du rapport ([chapitre 15](15-communications.md)) |
| **Préparer la réunion de comité…** | Prépare la prochaine réunion avec les décisions attendues et les pièces du point ([chapitre 9](09-reunions-enregistrements.md)) |
| **Exporter en Word** ou **Exporter en PDF** | Enregistre le rapport du point |
| **Exporter le diaporama** | Enregistre une présentation PowerPoint, une diapositive par partie |
| **Diffuser…** | Enregistre le fichier et en garde une version dans le projet |

Le rapport et le diaporama donnent les mêmes informations : météo, avancement, retards, blocages, écarts, risques, décisions,
prochaines échéances et pièces. La partie « Fait depuis le dernier point » donne les éléments terminés, nouveaux, commencés, rouverts
ou annulés, et les échéances déplacées. Elle compte ce qui n’est plus dans le projet, sans nommer ce que vous avez supprimé.

**À savoir :**

- Une information qui manque est écrite « à compléter ».
- Le Word et le PDF suivent le texte du rapport enregistré dans **Communications**. Vous pouvez donc l’adapter à votre comité.
- La présentation du diaporama est neutre. Pour utiliser le modèle PowerPoint de votre organisation, générez un document
  (voir le [chapitre 8](08-documents-modeles.md)).
- Une liste de plus de 40 lignes est coupée dans le diaporama. Le rapport Word la donne en entier.
- Le fichier s’enregistre hors du dossier de l’Espace de travail.

### Ajouter des notes et des images au diaporama

1. Sur le point, cliquez sur **Notes et images du diaporama…**.
2. Écrivez vos **Notes de l’orateur**, diapositive par diapositive. Une case y ajoute la provenance des données.
3. Au besoin, cochez la frise des jalons du point.
4. Ajoutez une photo, un schéma du projet ou le graphique du budget.
5. Pour chaque image, vérifiez le titre, la place et le **Texte de remplacement**, lu par un lecteur d’écran.
6. Cliquez sur **Fermer**. Vos choix sont gardés avec le point.

**À savoir :**

- Les notes partent avec le fichier. Relisez-les avant de l’envoyer.
- Une photo est au format PNG ou JPEG et pèse 1 Mio au plus. Un diaporama a 20 images au plus.
- Une fois le point diffusé en diaporama, ces choix ne changent plus. Corrigez alors le diaporama dans la rubrique **Documents**, avec
  **Modifier dans Project OS**.

### Diffuser un point

**Diffuser…** garde dans le projet le fichier que vous remettez au comité. Vous le retrouvez plus tard, tel qu’il était. Rien n’est
envoyé : vous transmettez le fichier vous-même.

1. Sur le point, cliquez sur **Diffuser…**.
2. Choisissez le format : **PDF**, **Word (DOCX)** ou **Diaporama (PPTX)**.
3. Lisez où le fichier sera rangé, puis cliquez sur **Diffuser**.
4. Choisissez l’emplacement du fichier.

Pour le relire, ouvrez **Voir la photographie**. Sous **Éditions diffusées**, cliquez sur **Consulter**.

Le fichier est aussi rangé dans les documents du projet :

| Situation | Où il est rangé |
|---|---|
| Première diffusion | Dans un nouveau document |
| Nouvelle diffusion du même point, au même format | Dans une nouvelle version de ce document |
| Un document prévu par la méthode a déjà un fichier au même format | Dans ce document, si vous cochez **Ranger comme nouvelle version** |

**À savoir :**

- Diffuser n’est pas approuver. Aucun statut, aucun visa et aucune décision ne changent.
- Un document prévu par la méthode compte dans l’avancement. Un document créé par la diffusion n’y compte pas.
- Un document déjà validé qui reçoit une nouvelle version revient dans **Documents à examiner**. Son visa peut être à redemander.
- Si le document prévu est ouvert dans Word, enregistrez-le et fermez-le d’abord.
- Si le fichier est rangé mais pas encore lié au point, cliquez sur **Réessayer le rattachement**.
- Il faut une méthode qui a des documents. « Tableau libre » n’en a pas : exportez alors le fichier sans le diffuser.

### Tenir une page de suivi pour une personne extérieure

La page de suivi montre où en est le projet à une personne qui n’a pas Project OS. C’est un fichier à ouvrir dans un navigateur.

1. Dans **Points d’avancement**, sous **Page de suivi**, cliquez sur **Préparer la page…**.
2. Écrivez votre texte si vous le souhaitez, puis cochez ce que la page montre.
3. Relisez les lignes et décochez celles qui ne doivent pas sortir.
4. Cliquez sur **Enregistrer la page…** et choisissez un dossier que l’autre personne ouvre déjà.

Plus tard, **Mettre la page à jour** récrit le même fichier. Si un titre ou le commentaire de la météo a changé, le bouton devient **Relire et
mettre à jour…** : rien de nouveau ne part sans que vous l’ayez vu.

**À savoir :**

- Project OS n’envoie rien et ne met pas la page à jour tout seul.
- Toute personne qui a le fichier peut le lire, sans mot de passe.
- Le commentaire de la météo et les actions sont décochés au départ, car vous les écrivez pour votre équipe.
- Si quelqu’un a changé le fichier, Project OS refuse de l’écraser.
- Dans un déploiement, la partie **Déploiement** montre les vagues, puis chaque site : à venir, en cours ou terminé. Un blocage n’y est pas dit.
  Si votre page existe déjà, cochez cette partie pour l’ajouter.

## Automatismes d’un projet

Un automatisme fait à votre place un geste répété. Par exemple, il donne une échéance de sept jours à chaque action créée sans date.

![Deux automatismes actifs, les modèles prêts et ce qui s’est passé](images/img-automatismes.webp)

### Créer un automatisme

1. Dans le projet, ouvrez le volet **Fiche projet**, puis la rubrique **Automatismes** (au besoin, sous **Voir … de plus**).
2. Cliquez sur un des **Modèles prêts**, ou sur **+ Automatisme**.
3. Réglez les parties ci-dessous.
4. Relisez la phrase écrite en bas de la fenêtre. Au besoin, donnez un nom à l’automatisme.
5. Cliquez sur **Essayer sans rien changer** pour voir ce qu’il ferait.
6. Cliquez sur **Enregistrer**. Pour le garder sans qu’il agisse, décochez d’abord **Actif dès l’enregistrement**.

| Partie | Vos choix |
|---|---|
| **Quand** | **un élément** : son type, puis ce qui arrive. Il est créé, son statut change, un de ses champs change, son échéance approche ou est passée, tous ses sous-éléments sont terminés |
| **Quand** | **une heure fixe arrive** : des jours de la semaine ou un jour du mois, puis l’heure |
| **Seulement si** | Facultatif. Trois conditions au plus, sur le statut, une personne, un champ ou le retard |
| **Alors** | Une à cinq actions : vous prévenir, changer le statut, désigner une personne, fixer une date, remplir un champ, écrire un commentaire, préparer un message, créer un élément |
| **Sinon** | Facultatif, dès qu’il y a une condition. Une à cinq actions quand une condition n’est pas remplie |

Les modèles prêts couvrent les besoins courants :

- être prévenu 3 jours avant une échéance, ou le lendemain d’une échéance dépassée ;
- se faire rappeler chaque lundi ce qui est en retard ;
- préparer le point d’avancement chaque vendredi ;
- donner une échéance de 7 jours à un élément créé sans échéance ;
- terminer un élément quand tous ses sous-éléments le sont ;
- créer une vérification quand un élément est terminé.

**À savoir :**

- « Me prévenir » pose un rappel dans la partie **Rappels** (voir le [chapitre 21](21-ma-journee-rappels.md)).
- Dans un texte, `{titre}`, `{référence}` et `{échéance}` sont remplacés par ceux de l’élément. `{date}` donne le jour même.
- Un élément créé peut garder le même responsable, être rangé sous l’élément de départ et recevoir une échéance.
- Une échéance fixée « dans 3 jours » qui tombe un jour non travaillé passe au jour de travail suivant.
- Un modèle déjà ajouté tel quel n’est plus proposé.
- Avec un service d’IA, vous pouvez aussi décrire l’automatisme en une phrase ([chapitre 12](12-connecteurs-assistants.md#décrire-son-besoin-et-laisser-lia-proposer)).

### Essayer un automatisme avant de l’activer

**Essayer sans rien changer**, dans la fenêtre d’un automatisme, montre les éléments qu’il toucherait et ce qu’il y changerait.
Rien n’est gardé. Le bouton **Essayer** de chaque ligne fait la même chose, même pour un automatisme arrêté.

![L’essai nomme l’action qui recevrait une échéance](images/img-essai-automatisme.webp)

- Pour une échéance, l’essai donne le jour où l’automatisme agirait. Pour une heure fixe, il donne la prochaine fois.
- Pour une création, un statut ou un champ, rien n’est encore arrivé : l’essai montre les éléments ouverts, comme si cela leur arrivait maintenant.
- Une action impossible est signalée avec sa raison.
- Les éléments laissés de côté sont comptés à part.
- Tous les éléments sont comptés, mais seuls les 20 premiers sont essayés un par un.
- Après un changement dans la fenêtre, relancez l’essai.

### Agir à heure fixe

1. Dans **Quand**, choisissez **une heure fixe arrive**.
2. Choisissez **chaque semaine** et cochez les jours, ou **chaque mois** et le jour du mois.
3. Réglez l’heure.
4. Choisissez **une seule fois, pour tout le projet** ou **pour chaque élément encore ouvert**.

La ligne de l’automatisme montre la **Prochaine fois**.

- Une seule fois pour tout le projet, il peut vous prévenir, préparer un message ou créer un élément. Il n’a ni condition ni « Sinon ».
- Pour chaque élément, il laisse de côté ce qui est terminé, ce qui est écarté et ce qui a été créé après l’heure.
- Dans un mois trop court, le 30 ou le 31 devient le dernier jour du mois.
- Les jours fériés comptent comme les autres jours.
- Project OS doit être ouvert. Sinon, l’automatisme agit à l’ouverture suivante, une seule fois, même après plusieurs semaines.
- S’il n’a pas pu agir, il attend la fois suivante.

### Préparer un message

L’action **préparer un message** écrit un message dans la rubrique **Communications** du projet. **Il n’est jamais envoyé tout seul.**

1. Dans **Alors**, choisissez **préparer un message**.
2. Écrivez l’objet et le texte, ou choisissez un texte dans **Partir d’un modèle**, puis **Reprendre ce modèle**.
3. Avec **Insérer une valeur du projet**, ajoutez par exemple l’avancement ou les retards.

Quand le message est prêt, un avis le dit. Cliquez sur **Ouvrir**, relisez, puis copiez ou envoyez vous-même
(voir le [chapitre 15](15-communications.md)). Les valeurs du projet sont celles du moment où vous l’ouvrez.

### Suivre et arrêter les automatismes

- L’interrupteur de chaque ligne arrête l’automatisme ou le relance. Relancé, il ne rattrape ni les échéances ni les heures passées entre-temps.
- **Mettre les automatismes en pause** arrête tous les automatismes du projet, y compris ceux du Kanban. **Reprendre les automatismes** les relance
  et traite les échéances passées pendant la pause. À heure fixe, seule la dernière fois manquée est rattrapée.
- **Modifier** rouvre la fenêtre. Après **Supprimer**, le message propose **Annuler**.
- **Ce qui s’est passé** montre les dernières fois où ils ont agi. Si rien n’a pu être fait, la raison est écrite.
- Pour un automatisme qui a un « Sinon », cette liste dit quelle partie a joué.
- « Ce qu’il fait ne lance pas… » signale deux automatismes qui semblent s’enchaîner. Le second n’agira pas à la suite du premier.
- « N’agit plus » signale un automatisme à corriger, par exemple si la méthode n’a plus le statut choisi.

### Ce qu’un automatisme ne fait pas

Une validation reste la vôtre. Un automatisme ne change jamais le statut ni les champs de ces éléments : décision, livrable,
document, jalon, réunion et demande de changement. Pour eux, il peut vous prévenir, écrire un commentaire ou créer un élément.

- Un automatisme n’en déclenche jamais un autre.
- Un projet en exécute 100 par heure au plus.
- Un import ne déclenche rien sur le moment. Les échéances à venir des éléments importés comptent ensuite.
- Une modification dans un champ de texte long ne déclenche rien.
- Dupliquer un projet ne copie pas ses automatismes. Un [modèle de projet](#partir-dun-modèle-de-projet) et le fichier du projet
  ([chapitre 16](16-partage-de-projet.md)) les gardent.
- Les cartes d’un Kanban sans statut ont leurs propres règles (voir le [chapitre 19](19-kanban.md)).

### Quand les échéances sont vérifiées

Project OS vérifie les échéances à son ouverture, puis tous les quarts d’heure. S’il était fermé, il le fait à l’ouverture suivante.

- Pour une même échéance, un automatisme agit une seule fois. Si vous changez l’échéance de l’élément, il peut agir de nouveau.
- S’il n’a pas pu agir, il réessaie le lendemain, pendant une semaine.
- Un nouvel automatisme ne revient pas sur les jours déjà passés.
- « Avant l’échéance » n’agit plus une fois la date passée.
- Un « Sinon » ajouté plus tard ne vaut que pour les échéances à venir.

### Dans un projet partagé avec une équipe

Quand une personne fait un geste, les automatismes agissent sur son ordinateur. Les échéances et les heures fixes, elles, sont
suivies par un seul ordinateur de l’équipe, pour ne rien faire en double.

- Une phrase sous l’automatisme nomme cet ordinateur : « Échéances vérifiées par l’ordinateur de Hugo Bernard (Portable du bureau). »
- C’est celui où l’automatisme a été créé. Si vous le relancez, ou si vous changez son **Quand**, c’est le vôtre qui s’en charge.
- Cet ordinateur doit être ouvert. S’il reste fermé longtemps, cliquez sur **Vérifier depuis cet ordinateur** pour prendre le relais.
- À heure fixe, la phrase dit « Lancé par l’ordinateur de… », et le bouton est **Lancer depuis cet ordinateur**.
- Installez la même version de Project OS sur tous les ordinateurs. Une version plus ancienne ne lit pas ces nouveaux automatismes.
- Il attend d’avoir échangé avec l’équipe avant d’agir, pour ne rien refaire.
- « Me prévenir » prévient la personne dont l’ordinateur a agi.

**Les droits :**

- Pour créer ou changer un automatisme, il faut le droit de modifier **Projet et étapes**, et aussi ce que l’automatisme modifie.
- Pour le supprimer, il faut le droit **Suppression** sur **Projet et étapes**.
- Un automatisme ne fait que ce que permettent les droits de la personne dont l’ordinateur agit. Sinon il n’agit pas, et la raison
  est écrite.
- « Aucun ordinateur ne vérifie ces échéances. » : une personne qui a les droits clique sur **Vérifier depuis cet ordinateur**.

Le partage avec une équipe est décrit au [chapitre 17](17-equipe.md).

## Fiche projet et historique

La fiche projet décrit le projet : son nom, son code, ses objectifs, ses dates et ce que la méthode demande. L’historique dit qui a changé quoi, et
quand. Les deux sont dans le volet **Fiche projet** du menu du projet.

### Remplir la fiche

1. Ouvrez le volet **Fiche projet**, puis la rubrique **Fiche projet**.
2. Remplissez les informations. Si une section est repliée, cliquez sur son nom.
3. Passez au champ suivant : celui que vous quittez est déjà enregistré.

La fiche s’enregistre toute seule, comme celle d’une tâche. La phrase du bas le confirme : **Enregistré à 14 h 32**. **Annuler la dernière
modification** remet la valeur d’avant.

![La Fiche projet remplie, avec la phrase d’enregistrement en bas](images/img-fiche-projet.webp)

**À savoir :**

- Le code est facultatif. Deux projets ne peuvent pas avoir le même.
- **À corriger**, en haut de la fiche, signale une information contraire à une règle de la méthode : rien n’est enregistré tant qu’elle reste.
  **À vérifier** est un simple avertissement.
- Si le même champ a changé ailleurs pendant que vous écriviez, la fiche vous demande quelle valeur garder.
- La fiche d’un projet clôturé ou archivé se lit, mais ne se modifie plus.

En haut de la fiche, **Aller à** mène droit à **Version de la méthode**, **Clôture** ou **Suppression**.

Plus bas, la même page réunit les gestes qui touchent tout le projet. Le partage et la clôture sont visibles. Cliquez sur **Autres réglages du
projet** pour les autres :

| Cadre | À quoi il sert |
|---|---|
| **Version de la méthode** | Passer à une autre version, ou comparer avec un autre projet ([chapitre 3](03-methodes-studio.md)) |
| **Partage avec l’équipe** | Voir vos droits et ouvrir le projet à des collègues, si vous êtes dans une équipe ([chapitre 17](17-equipe.md)) |
| **Dossier du projet** | Donner au projet son propre dossier ([chapitre 8](08-documents-modeles.md)) |
| **Ce que l’IA peut recevoir** | Interdire ce projet aux IA en ligne, ou choisir les mots toujours masqués ([chapitre 12](12-connecteurs-assistants.md)) |
| **Modèle de projet** | Garder ses tâches et leur ordre pour en créer d’autres : voir « Partir d’un modèle de projet » plus bas |
| **Archive du projet** | Enregistrer une archive à lire sans Project OS ([chapitre 2](02-espace-sauvegarde.md)) |
| **Clôture du projet** | Clôturer, archiver ou rouvrir le projet ([chapitre 5](05-phases-jalons.md)) |
| **Supprimer ce projet** | Retirer le projet de vos listes : voir « Supprimer un projet » plus bas |

### Lire l’historique

Ouvrez la rubrique **Historique**, dans le volet **Fiche projet** (au besoin, sous **Voir … de plus**). Chaque ligne donne la date, l’auteur, l’élément, l’action et le détail. Cliquez sur un élément pour ouvrir sa
fiche, même s’il est dans la corbeille.

- **Commentaires uniquement** ne montre que les commentaires.
- **Exceptions justifiées uniquement** ne montre que les changements de statut acceptés malgré un contrôle non rempli, avec leur motif.
- **Afficher plus**, sous la liste, montre les changements plus anciens.

![L’historique : qui a changé quoi, et quand](images/img-historique.webp)

Le [chapitre 14](14-historique.md) explique chaque ligne en détail. Il décrit aussi le Journal, qui couvre tout l’Espace de travail.

## Retrouver un projet

Tous vos projets sont dans la partie **Portefeuille**, rubrique **Projets**. Cliquez sur un projet pour l’ouvrir. Sa carte donne sa méthode, le
travail à faire ou terminé et le nombre d’éléments en retard. Le projet modifié en dernier est en tête.

Le menu de gauche montre aussi vos projets actifs, 12 au plus, dans **Portefeuille** et dans **Ma journée**. S’il n’en montre que trois, un bouton placé dessous montre les autres.

Trois raccourcis vous évitent de parcourir la liste :

| Raccourci | Comment il marche |
|---|---|
| **Favoris** | Cliquez sur **Mettre en favori** sous un projet. Il reste en haut de la page, même clôturé ou archivé. |
| **Récents** | À partir de six projets. Vos 8 derniers projets ouverts s’y rangent seuls, le dernier en tête. **Vider les récents** remet la liste à zéro. |
| **Rechercher un projet** | Tapez des mots du nom ou du code, dans l’ordre que vous voulez. Le champ paraît dès que la liste compte 6 projets. |

La page montre d’abord les projets actifs. Dès qu’un projet est clôturé, archivé ou supprimé, des boutons paraissent en haut : **Actifs**,
**Clôturés**, **Archivés** et **Tous**.

**À savoir :**

- Vous gardez 30 favoris au plus. **Retirer des favoris** libère une place.
- La recherche ne lit que le nom et le code, parmi les projets montrés. Elle ignore les majuscules et les accents.
- Pendant une recherche, les favoris et les récents sont cachés. Échap vide le champ.
- Pour chercher dans le contenu des projets, utilisez **Rechercher ou demander** ([chapitre 1](01-installer-demarrer.md)).
- Vos favoris et vos récents sont à vous seul, dans cet Espace de travail. Ils ne changent rien aux projets et ne suivent pas un projet partagé.
- Un projet supprimé quitte vos favoris et vos récents. Il y revient si vous le restaurez.

## Envoyer un élément dans un autre projet

Une tâche notée au mauvais endroit, ou qui change de projet, se déplace avec ses sous-éléments.

1. Dans la fiche, dépliez **Plus d’options**. Dans une liste, cochez les lignes et ouvrez **Autres gestes**.
2. Cliquez sur **Vers un autre projet…**.
3. Choisissez **Déplacer** ou **Copier**, puis le **Projet d’arrivée**.
4. Si l’autre projet n’a pas le même type d’élément, dites ce qu’il devient.
5. Lisez ce qui ne suivra pas, puis cliquez sur **Déplacer** ou **Copier**.

- **Ce qui suit** : le titre, les informations que l’autre projet connaît aussi, les dates, les étiquettes, les listes à cocher et les
  dépendances entre les éléments choisis. Un déplacement garde aussi le statut et les cases cochées.
- **Une facture déplacée** garde ses paiements et sa TVA. Une facture copiée repart à payer.
- **Ses déroulés** partent aussi, remis en préparation. Lors d’un déplacement, celui qui est déjà lancé ne part pas,
  et l’original des autres reste ici, avec l’élément mis à la corbeille.
- **Le partage du travail** entre plusieurs personnes suit, si l’autre projet compte la charge de ce type d’élément.
- **Ses réservations** de salles et de matériel suivent un déplacement, à la même heure. Une copie n’en prend pas.
- **Ce que vous y avez posé pour vous** suit un déplacement : **Suivre**, sa place dans votre journée et vos rappels.
  Ce que vos collègues ont posé pour eux-mêmes reste avec l’élément d’origine.
- **Ce qui reste** : les commentaires, les pièces jointes, le temps passé, l’historique et ses dates dans les variantes du planning.
  Après un déplacement, ils sont dans la corbeille du projet d’origine, avec l’élément.
- **Après le geste**, un élément déplacé depuis sa fiche s’ouvre dans le projet d’arrivée. Sinon, vous restez où vous êtes : **Ouvrir**, dans le
  message, y mène.
- **Annuler**, dans le message, défait tout, tant que rien n’a changé dans l’autre projet.
- Une réunion reste dans son projet.

## Fusionner deux éléments en double

La même tâche a été notée deux fois ? Gardez-en une, sans perdre ce que l’autre contient. Un risque se fusionne de la même façon.

1. Dans une liste, cochez les deux lignes, ouvrez **Autres gestes** et cliquez sur **Fusionner les deux…**.
   Dans la fiche, dépliez **Plus d’options**, cliquez sur **Fusionner avec un doublon…**, puis choisissez l’autre élément.
2. Choisissez **Lequel garder ?**. L’autre part à la corbeille.
3. Quand les deux ne disent pas la même chose, choisissez la bonne valeur. Un long texte ou une liste de choix peut garder les deux.
4. Lisez ce qui suit et ce qui ne suit pas, puis cliquez sur **Fusionner**.

- **Ce qui suit** : les informations qui manquaient, les étiquettes, les cases à cocher, les commentaires et leurs réponses avec leur auteur et leur date,
  les pièces jointes, les personnes affectées, les liens, les déroulés, les réservations et les sous-éléments.
  Aussi ce que vous y avez posé pour vous : **Suivre**, vos rappels et sa place dans votre journée.
- **Ce qui reste** : l’historique, l’avancement, le reste à faire, la couverture, les points de réunion de l’élément retiré, ses dates
  dans les variantes du planning et les rappels de vos collègues. Ils partent avec lui à la corbeille.
- L’élément gardé conserve son statut.
- Le temps passé ne change pas d’élément. L’application vous fait donc garder celui qui en a. Si les deux en ont, elle refuse et le dit.
- **Annuler**, dans le message, défait tout, tant que rien n’a changé depuis. Chaque commentaire recopié laisse alors une ligne « supprimé ».
- Les deux éléments doivent être du même type. Une réunion, un document ou une décision ne se fusionne pas.

## Partir d’un modèle de projet

Un modèle prépare les tâches d’un futur projet : leur durée, leur ordre et le rôle qui les tient. Il apporte aussi
ses réunions, ses déroulés et ses automatismes. Il ne contient ni date ni personne.

### Garder un projet comme modèle

1. Ouvrez la **Fiche projet**. En bas, dépliez **Autres réglages du projet**, puis cliquez sur **Garder comme modèle…**.
2. Sous **Que garder ?**, cochez les types utiles. Les actions, les jalons, les livrables, les réunions et les automatismes le sont déjà.
3. Sous **Rôles**, nommez le rôle de chaque personne, par exemple « Technicien ». Le même nom réunit deux rôles.
4. Cliquez sur **Garder le modèle**.

Le nom des personnes n’est pas gardé. S’il est écrit dans un titre ou un texte, la fenêtre dit où. Corrigez-le dans le modèle.
Un automatisme qui nomme une personne laissée sans rôle n’est pas gardé. Les jours de travail propres au projet non plus.

### Composer un modèle

1. Dans la partie **Studio**, ouvrez **Modèles**, cliquez sur **Projet**, puis sur **À partir d’une méthode**.
2. Donnez un nom, choisissez la méthode, puis cliquez sur **Créer et composer**.
3. Cliquez sur **Ajouter un rôle** et nommez-le.
4. Sous le planning, tapez un titre puis **Entrée**, et recommencez. Chaque élément commence après le précédent, sauf si vous décochez la case.
5. Réglez les barres du planning :
   - glissez une barre pour la déplacer ;
   - tirez son bord droit pour changer sa durée ;
   - tirez le rond qui paraît à sa droite jusqu’à une autre ligne : celle-ci commencera après.
6. Cliquez sur un titre pour ouvrir l’élément : rôle, délai, rangement sous un autre.
7. Cliquez sur **Enregistrer**.

![Un modèle de projet composé sur un planning compté en jours](images/d992-02-planning.webp)

Les éléments qui suivent sont repoussés s’il le faut, jamais avancés. Cliquez sur un trait pour retirer l’enchaînement. Au clavier, les
flèches déplacent la barre, **Maj** et les flèches changent sa durée, **Entrée** ouvre l’élément. **Tableau** montre les mêmes
éléments en liste ; ses flèches changent leur ordre.

**Annuler** (Ctrl + Z) défait le dernier geste, **Rétablir** (Ctrl + Y) le remet, même après un enregistrement.

**Jour 1** est le début du projet. Les jours sont des jours de travail. Un nombre négatif place l’élément avant le début.
Dans un modèle tiré d’un projet, **Jour 1** est la première date du projet : celle d’une tâche, d’une décision à prendre, d’une réunion ou
d’une fin d’étape. L’ordre des lignes du planning est gardé.

**Réunions et automatismes d’un modèle**

- **Ajouter une réunion** prépare son jour, ses heures, sa répétition, ses participants par rôle et son ordre du jour. Elle paraît aussi sur le planning.
- Les automatismes viennent du projet gardé, ou de la méthode si elle en propose. Décochez **En marche** pour qu’un automatisme soit créé arrêté.

### Créer le projet

1. Dans **Projets**, cliquez sur **Nouveau projet**, puis choisissez le modèle sous son type. **Autres façons de créer** propose aussi
   **Partir d’un modèle de projet…**.
2. Donnez le nom du projet et sa **Date de début**.
3. Choisissez qui tient chaque rôle. **À pourvoir plus tard** inscrit un profil à pourvoir, à confier ensuite ([chapitre 6](06-risques-budget.md)).
4. Vérifiez les dates, en bas de la fenêtre : elle prévient si le modèle prévoit quelque chose avant le début. Puis cliquez sur **Créer le projet**.

Pas de modèle ? L’IA peut proposer un plan à partir de votre description : voir le [chapitre 12](12-connecteurs-assistants.md).

**À savoir :**

- Le projet prend une copie. Changer le modèle ne change pas les projets déjà créés.
- Si la création s’arrête, rien n’est créé.
- Statuts, commentaires, fichiers et temps passés ne viennent pas du modèle, ni les notes et les liens d’accès des réunions.
- Les automatismes sont créés en dernier : ils n’agissent pas sur ce que le modèle apporte. Vous pouvez les décocher.
- **Archiver**, dans le menu **…** de la page **Modèles**, retire un modèle des choix sans l’effacer.
- En équipe, un modèle reste sur votre ordinateur jusqu’à **Proposer à l’équipe…**.

## Dupliquer un projet

Un projet terminé peut servir de modèle au suivant. La duplication crée un projet neuf, avec la même méthode dans la même version.

1. Dans **Portefeuille**, ouvrez **Projets**, puis dépliez **Autres façons de créer**.
2. Cliquez sur **Dupliquer un projet…**.
3. Choisissez le **Projet à dupliquer**. Un projet clôturé ou archivé convient aussi.
4. Changez au besoin le **Nom du projet neuf**.
5. Sous **Éléments à dupliquer**, décochez les types inutiles. Tous sont cochés au départ, sauf les factures : dupliquées, elles seraient à payer une seconde fois.
6. Sous **Dates**, choisissez **Garder les dates**, **Faire commencer le projet le**, **Décaler les dates de** ou **Vider les dates**.
   Avec une date de début, la première date du planning tombe ce jour-là. Les autres suivent, et un jour de travail reste un jour de travail.
7. Cliquez sur **Dupliquer**, puis sur **Ouvrir le projet**.

Pendant la duplication, une barre montre l’avancement. À la fin, un bilan dit ce qui est créé et ce qui a été laissé de côté.

### Ce qui est repris

- **Du projet** : sa description, les informations de sa fiche, les fins prévues des étapes et ses
  [jours de travail propres](13-jours-de-travail.md).
- **Des éléments cochés** : leur titre, leurs informations, leur étape et leur couleur. Actions, livrables, risques, décisions et parties prenantes en font partie.
- **De leurs dates** : aussi la contrainte de date et la date limite.
- **Des listes à cocher** : toutes les cases, décochées, avec leur responsable et leur échéance.
- **Des étiquettes** : celles qui sont **posées sur un élément dupliqué**.
- **Des liens** : le rangement des éléments sous leur parent, et les dépendances entre eux, avec leur type et leur décalage.
- **Des déroulés** : leurs étapes, leurs durées et leurs responsables, remis en préparation. Ils se décalent comme les dates.

Chaque élément repart au **statut de départ** de la méthode, même s’il était terminé.

### Ce qui n’est pas repris

- **Du projet** : code, historique, personnes des rôles, décisions de jalon, références et variantes de planning, points d’avancement, sondages,
  formulaires et automatismes.
- **Des éléments** : les commentaires, les pièces jointes, les temps passés, les affectations de personnes et les répétitions.
- **De ce qui est arrivé** : les accords donnés, les motifs des décisions, les résultats de tests, les bilans, les constats, les paiements,
  les étapes faites, les réserves levées et les formations suivies.
- **Les réservations** de salles et de matériel : le projet neuf fait les siennes.
- **Des documents** : le fichier et ses versions. Seule leur fiche est reprise.
- **Du tableau** : les colonnes que vous avez créées, les tableaux ajoutés et les cartes archivées du tableau.
- **Des liens** : ceux qui mènent à un autre projet, et les liens simples, comme « Reliée à ».
- **Les réunions**, toujours.

### Relire le projet neuf

- **Les responsables.** Chaque élément garde la personne inscrite dans le projet d’origine.
  Un nom presque pareil à celui d’une personne de votre liste, à un accent ou une majuscule près, reste vide. Le bilan dit où le choisir.
- **Les montants.** Les lignes budgétaires et les commandes sont reprises. Pour partir d’un budget vide, décochez-les.
- **Les informations de la fiche projet.** Dates et montants restent ceux du projet d’origine. Votre choix sous **Dates** ne vaut que pour les
  éléments et les étapes.
- **Les dates obligatoires.** Elles ne sont jamais vidées.
- **Les éléments sans leur parent.** Si le parent n’est pas dupliqué, l’élément est rangé au premier niveau.
- **Les informations qui citent un autre élément.** Elles sont vidées si cet élément n’est pas dupliqué.

**À savoir :**

- **500 éléments** au plus, parmi les types cochés. Au-delà, rien n’est créé : décochez des types.
- Le décalage compte les jours du calendrier, de −3650 à 3650, et non les jours de travail.
- **Arrêter** interrompt la duplication. Dans ce cas, comme en cas d’erreur, rien n’est créé.
- Le projet d’origine ne change jamais. Le projet neuf est à vous seul, même si l’original est partagé.
- La fenêtre refuse un projet qui vous est prêté, un projet que vous avez rendu et un projet dont la version de méthode est archivée.
- Un tableau libre se copie autrement : ouvrez-le, puis choisissez « Copier le tableau » dans son menu ([chapitre 19](19-kanban.md)).

## Enseignements des projets clos

Avant de démarrer un projet, relisez ce que les précédents vous ont appris.

1. Cliquez sur **Nouveau projet** et choisissez un type de projet ou une méthode.
2. Lisez le cadre **Enseignements des projets clos de cette méthode**, sous les méthodes. Il montre ce qu’ont appris les projets
   clôturés ou archivés qui suivent la même méthode : d’abord leur registre des enseignements, puis leurs bilans et retours d’expérience.
3. Cliquez sur **Ouvrir** : le projet clos s’affiche sur cet enseignement ou ce document. Si vous aviez commencé votre saisie, l’application demande d’abord
   quoi en faire.

**À savoir :**

- Le cadre reste affiché à l’étape suivante, sous les informations du projet. Il ne paraît pas quand il n’y a rien à lire.
- Il montre 10 enseignements et 10 documents au plus, en commençant par les projets modifiés le plus récemment.
- Un projet y montre quatre enseignements au plus. **Ouvrir son registre** mène aux autres. Une fois les dix places prises, les projets plus anciens ne sont pas cités.
- Un enseignement écarté ou supprimé n’y est pas. Un enseignement partagé passe avant un enseignement seulement noté.
- Un document y figure si son titre ou son modèle contient « bilan », « REX » ou « retour d’expérience ». Il lui faut au moins une version.
- Un document archivé n’y est pas.
- Rien n’est recopié dans le nouveau projet.

### Noter un enseignement

La **Méthode simple**, la **Méthode par phases** et les méthodes prêtes à l’emploi ont un registre dans leur version la plus récente.

1. Dans le volet **Fiche projet**, ouvrez **Enseignements**, puis cliquez **+ Enseignement**.
2. Écrivez ce que vous avez appris, et ce que vous recommandez au projet suivant.
3. Passez-le à **Partagé** quand il est relu, ou à **Écarté** s’il ne sert à personne.

Un projet en cours garde sa méthode. Pour avoir le registre, changez de version dans la **Fiche projet** : rien ne se perd. Dans vos propres
méthodes, créez un type dont le nom contient « Enseignement », « Leçon » ou « REX » : il sera proposé de la même façon.

## Éléments supprimés

Supprimer un élément ne l’efface pas : il part dans la corbeille de son projet, où vous pouvez le restaurer.

### Supprimer un élément

- **Un seul** : ouvrez sa fiche, cliquez sur **Supprimer**, puis sur **Supprimer l’élément**.
- **Plusieurs à la fois** : dans une liste, cochez les lignes. Sous **Autres gestes**, choisissez **Mettre à la corbeille…**, puis confirmez.

Un message paraît en bas à droite, pendant au moins 10 secondes. Son bouton **Annuler** remet tout en place.

Si l’élément a une réservation à venir, la fenêtre le dit : la salle ou le matériel **reste réservé**. Pour le libérer, annulez la réservation
dans la rubrique **Matériel et salles**.

### Restaurer un élément

1. Cliquez sur **Éléments supprimés**, sous le menu du projet. C’est aussi une rubrique du volet **Fiche projet**.
2. Pour voir les éléments supprimés de tous vos projets, cliquez sur **Tous les projets**.
3. Pour relire la fiche d’abord, cliquez sur **Ouvrir**. Elle se lit sans se modifier.
4. Cliquez sur **Restaurer**, sur la ligne ou dans la fiche.

L’élément retrouve sa place, sa référence, son statut, ses informations, ses listes à cocher et ses dépendances.

![Trois éléments supprimés, avec Ouvrir, Restaurer et Supprimer définitivement](images/img-corbeille.webp)

### Effacer pour de bon

- **Supprimer définitivement**, sur une ligne, efface cet élément.
- **Vider la corbeille** efface tout ce que la liste montre pour ce projet.

L’application demande toujours de confirmer. **Ce geste ne se défait pas.** Les commentaires, les pièces jointes, les listes et les temps de l’élément
partent avec lui. L’historique garde la date et l’auteur de chaque ligne, sans son contenu.

Le cadre **Et les sauvegardes ?** dit ensuite quelles sauvegardes en gardent une copie ([chapitre 9](09-reunions-enregistrements.md)).

**À savoir :**

- Rien ne quitte la corbeille tout seul.
- Les points d’avancement et les sondages y vont aussi.
- Une pièce jointe retirée d’une fiche ou d’une réunion y va aussi, mais seulement sur l’ordinateur où vous l’avez retirée. Restaurée, elle revient
  dans sa fiche ; si elle servait d’image à la carte, choisissez l’image de nouveau.
- Un commentaire, une dépendance ou une case à cocher n’y va pas. Un participant ou un point de l’ordre du jour non plus.
- Dans un projet clôturé, rouvrez d’abord le projet. S’il est archivé, sortez-le des archives, puis rouvrez-le.
- Dans un projet partagé avec une équipe, restaurer demande le droit **Suppression** ([chapitre 17](17-equipe.md)). Effacer pour de bon le demande
  sur tous les éléments.

## Supprimer un projet

Supprimer un projet le retire de vos listes, sans rien effacer. Vous pouvez le restaurer à tout moment.

1. Ouvrez la **Fiche projet**. En haut, à côté de « Aller à », cliquez sur **Suppression** : la fiche se place sur **Supprimer ce projet**.
2. Cliquez sur **Supprimer le projet…**. La fenêtre rappelle ce qui disparaît et ce qui reste.
3. Cliquez sur **Supprimer le projet**.

Le projet quitte la page **Projets**, **Mon travail**, les rappels, le portefeuille et les listes de réunions et d’enregistrements. Il ne se modifie
plus. Ses éléments, son historique et ses fichiers restent.

**Si le projet est partagé avec votre équipe,** il disparaît chez tout le monde. La fenêtre nomme les personnes et propose d’arrêter d’abord le
partage ([chapitre 17](17-equipe.md#supprimer-un-projet-partagé)).

### Restaurer un projet

1. Dans **Portefeuille**, ouvrez **Projets**.
2. Cliquez sur **Supprimés**, en haut de la page. Ce bouton paraît dès qu’un projet est supprimé, avec leur nombre.
3. Cliquez sur **Restaurer**. Le projet retrouve son statut : actif, clôturé ou archivé.

Si vous suivez un lien vers un projet supprimé, l’application propose aussi **Restaurer le projet**.

### Effacer un projet pour de bon

1. Dans **Projets**, cliquez sur **Supprimés**.
2. Cliquez sur **Effacer définitivement…** et lisez ce qui part.
3. Tapez le nom du projet, puis cliquez sur **Effacer définitivement**.

**Ce geste ne se défait pas.**

| Ce qui part | Ce qui reste |
|---|---|
| Les éléments, documents, pièces jointes, réunions et enregistrements | Les documents d’un dossier partagé, hors de l’Espace de travail |
| Les fichiers posés par Project OS dans le dossier du projet | Vos autres fichiers dans ce dossier |
| Le contenu de l’historique du projet | Au Journal : la date, la personne et le nombre d’éléments effacés, sans le nom du projet |
| Les liens des autres projets vers lui | Au Portefeuille : les demandes, les arbitrages et les objectifs, sans ce projet |
| Le fichier d’origine de ses imports | Les sauvegardes déjà faites, jusqu’à leur remplacement |

Le cadre **Et les sauvegardes ?** dit quelles sauvegardes en gardent une copie.

**À savoir :**

- Le code d’un projet supprimé reste pris. Il redevient libre après l’effacement définitif.
- Un projet clôturé ou archivé ne s’efface pas ainsi. Restaurez-le, rouvrez-le, puis supprimez-le de nouveau.
- Un projet clos peut aussi s’effacer à l’échéance, si vous le demandez. Un projet gelé ne s’efface pas
  ([durées de conservation](02-espace-sauvegarde.md#durées-de-conservation-des-projets-clos)).
- Arrêtez un enregistrement audio en cours avant de supprimer le projet. Sinon, restaurez le projet pour pouvoir l’arrêter.
- La demande qui a donné naissance au projet redevient « Acceptée ». Un texte que vous avez écrit ailleurs sur ce projet n’est pas modifié.
- Si vous aviez quitté l’ancien dossier du projet, ses fichiers y restent : effacez-les vous-même ([chapitre 8](08-documents-modeles.md)).
- Dans un projet partagé avec une équipe, ces gestes sont réservés à la personne responsable du projet.

## Une fiche qui ne peut pas être lue

En haut du projet, une phrase peut dire « 1 fiche de ce projet ne peut pas être lue en entier. » Rien n’est effacé.
Les autres fiches restent utilisables.

1. Cliquez **Voir laquelle** : l’application donne la référence, le titre et la raison.
2. Faites une sauvegarde avant toute autre chose : **Paramètres**, puis **Sauvegarde et restauration**.
3. Restaurez une sauvegarde plus ancienne dans un autre Espace de travail, pour y retrouver la fiche.

La restauration est décrite au [chapitre 2](02-espace-sauvegarde.md).

**À savoir :** cette fiche ne peut plus être modifiée ni supprimée. En attendant, l’application refuse
d’exporter les vues, les registres et le budget, et de produire les rapports.

## Les schémas

Les cartes d’idées, les procédures et le tableau blanc sont décrits au [chapitre 18](18-schemas.md).
