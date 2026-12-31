# 13. Jours de travail

[Retour au sommaire](README.md)

Dites à Project OS quels jours vous et votre équipe travaillez. Il en tient compte dans les rappels, le planning et la charge : un congé
ou un pont n’est plus compté comme un jour de travail.

Ouvrez **Paramètres**, groupe **Application**, rubrique **Mes jours de travail**. La page a trois parties :

- en haut, les jours d’**une personne** : ses congés, son temps partiel ;
- plus bas, les **Jours de travail de l’équipe** : la semaine commune, les fermetures et les jours fériés ;
- tout en bas, **Compter un retard** : en jours de travail ou en jours du calendrier.

Les deux premières parties ont chacune leur bouton pour enregistrer. Le choix du retard s’enregistre dès le clic. Si vous partez avant d’enregistrer, Project OS vous prévient.

Tant que personne n’a rien réglé, l’équipe travaille du lundi au vendredi, sauf les jours fériés. Les écrans écrivent alors
« lundi à vendredi hors fériés, jours de départ ».

## Noter les jours où une personne ne travaille pas

1. Dans **Personne**, choisissez la personne. La page s’ouvre sur vous, avec la mention « (moi) ».
2. Sous **Jours non travaillés**, cliquez sur **Ajouter une ligne**.
3. Choisissez les dates **Du** et **au**. Pour un seul jour, la date **Du** suffit.
4. Gardez **Journée entière**, ou choisissez **Matin** ou **Après-midi**.
5. Cliquez sur **Enregistrer les jours**.

La liste montre vous et les personnes qui ont déjà des jours notés. Pour quelqu’un d’autre, choisissez **Une autre personne…** et écrivez
son nom, exactement comme dans la **Liste des personnes**. C’est ce nom qui relie les jours à ses tâches.

**À savoir :**

- Aucun motif n’est demandé ni gardé. Le [Journal](14-historique.md) note qui a changé les jours de qui, jamais les dates.
- Un export anonymisé remplace les noms ([chapitre 2](02-espace-sauvegarde.md)). L’archive d’un projet n’emporte pas les jours notés ici.
- « Moi » est votre fiche dans la **Liste des personnes** : celle où vous avez cliqué sur **C’est moi**, sinon celle qui porte votre nom.
- Des jours sont notés sous un autre de vos noms ? La page le dit. Notez-les aussi sur votre fiche, pour qu’ils comptent partout.

### Temps partiel et rythme de la semaine

Le rythme dit quels jours de la semaine une personne travaille. Sans rythme propre, elle suit les jours de l’équipe. Pour un temps partiel :

1. Ouvrez **Rythme de la semaine et jours travaillés quand même**, puis cliquez sur **Ajouter un rythme**.
2. Dans **À partir du**, donnez la date où ce rythme commence.
3. Pour chaque jour, choisissez **Journée entière**, **Matin seulement**, **Après-midi seulement** ou **Ne travaille pas**.
4. Cliquez sur **Enregistrer les jours**.

![Mes jours de travail : absences notées, mercredi travaillé le matin seulement](images/img-jours-travail.webp)

Deux cas particuliers :

- **Une semaine sur deux** : cochez **Rythme de deux semaines**, puis donnez le **Lundi de la première semaine**.
- **Retour au rythme commun** : ajoutez un rythme à la date voulue et cochez **Comme l’équipe**.

Un nouveau rythme vaut à partir de sa date. Les jours d’avant gardent l’ancien.

### Un jour travaillé quand même

La personne travaille un jour férié, un samedi ou un jour de fermeture ? Au même endroit, ajoutez une ligne sous **Jours travaillés quand
même**, puis enregistrez. Ce jour compte alors pour elle seule.

### Retirer ou rétablir des jours

1. Cliquez sur **Retirer** au bout de la ligne, puis sur **Enregistrer les jours**.
2. La ligne n’est pas perdue : elle passe dans la liste **Jours retirés**, sous le bouton.
3. Pour la remettre, cliquez sur **Rétablir**, puis de nouveau sur **Enregistrer les jours**.

Un rythme retiré n’a pas de bouton **Rétablir** : saisissez-le de nouveau, à la même date.

## Régler les jours de l’équipe

Ce calendrier est commun à tous les projets de l’Espace de travail. Terminez toujours par **Enregistrer pour l’équipe**. Le Journal note
chaque changement, avec ses dates.

### La semaine

1. Sous **Jours de la semaine**, cochez les jours travaillés et décochez les autres.
2. Dessous, dans **Rythme dans le temps**, choisissez la date **À partir du**. La date d’aujourd’hui est proposée.
3. Cliquez sur **Enregistrer pour l’équipe**.

Les jours d’avant cette date gardent l’ancien rythme. La liste **Rythme dans le temps** montre ensuite chaque rythme, avec sa date de début.
**Retirer** l’enlève, **Rétablir** le remet.

**À savoir :**

- Tant que vous n’avez rien coché ni décoché, les cases montrent la semaine en vigueur à la date choisie.
- Une date passée est permise, pour corriger une erreur. Les jours écoulés depuis cette date sont alors recomptés, et l’écran le dit.
- C’est vrai aussi quand vous retirez un rythme déjà commencé.

### Les fermetures

Une fermeture est une période où personne ne travaille : un pont, la fermeture annuelle.

1. Sous **Fermetures de l’équipe**, cliquez sur **Ajouter une fermeture**.
2. Donnez les deux dates. Pour un seul jour, mettez deux fois la même.
3. Gardez **Journée entière**, ou choisissez **Matin** ou **Après-midi**.
4. Cliquez sur **Enregistrer pour l’équipe**.

Elle vaut pour tout le monde, sauf pour la personne qui a noté ce jour dans **Jours travaillés quand même**.

### Les jours fériés

Les jours fériés de métropole sont déjà comptés comme non travaillés.

- **Vous travaillez un jour férié** : choisissez l’année dans **Année des jours fériés**, puis décochez ce jour. Il reste férié les autres années.
- **Alsace-Moselle** : cochez la case, qui ajoute le Vendredi saint et le 26 décembre.
- **Outre-mer, ou jour propre à votre structure** : notez-le comme une fermeture, chaque année.

## Donner ses propres jours à un projet

Un projet suit les jours de l’équipe. S’il est différent, par exemple des travaux qui avancent aussi le samedi ou pendant la fermeture d’août, réglez ses
propres jours :

1. Ouvrez la rubrique **Planning** du projet et choisissez **Gantt**.
2. Ouvrez **…**, puis cliquez **Jours de travail du projet…**.
3. Réglez seulement ce qui change :
   - **Travaille pendant les fermetures de l’équipe** ;
   - **Travaille les jours fériés** ;
   - **A sa propre semaine**, pour choisir chaque jour : journée entière, matin, après-midi ou rien ;
   - **Fermetures du projet**, en plus de celles de l’équipe ;
   - **Jours travaillés quand même**, pour un jour isolé.
4. Cliquez **Enregistrer**.

Tout ce que vous ne réglez pas reste comme pour l’équipe. Un bouton **Jours propres au projet** apparaît alors au-dessus du planning. Pour revenir en
arrière, ouvrez-le et cliquez **Suivre de nouveau l’équipe**.

Une personne garde son propre rythme et ses absences dans ce projet. Pour que la semaine du projet vaille aussi pour elle, cochez **Vaut aussi pour les
personnes qui ont leur propre rythme** : seules ses absences comptent encore.

**À savoir :**

- Ces jours comptent dans ce projet seulement : dates, liens, retards, charge et rappels. La capacité d’une personne, elle, suit les jours communs, car
  elle travaille aussi ailleurs.
- La semaine du projet vaut pour tout le projet, passé compris.
- Ces jours suivent le projet quand vous le dupliquez, le prêtez ou le partagez avec une équipe. Un modèle tiré du projet ne les garde pas.

## Garder la durée des tâches déjà prévues

Une fermeture ou un congé ajouté après coup ne déplace aucune date. Une tâche qui passe par ces jours a donc moins de temps pour le même travail.

Juste après l’enregistrement, Project OS le dit, par exemple : « 4 tâches perdent des jours de travail dans 2 projets ».

1. Cliquez sur **Garder leur durée…**. Chaque tâche montre ses dates d’aujourd’hui et ses dates avec la même durée.
2. Décochez les tâches qui doivent garder leurs dates. Les tâches repoussées parce qu’elles en attendent une autre sont listées dessous.
3. Cliquez sur **Garder la durée de…**. **Annuler** remet toutes les dates d’avant.

**Laisser ainsi** ne change rien aux tâches.

**À savoir :**

- Faites-le tout de suite : après avoir quitté la page, Project OS ne sait plus combien de jours la tâche avait.
- Sont comptées les tâches qui ont un début et une fin, dans les projets en cours. Une tâche finie, un jalon et une date passée ne le sont pas.
- Une tâche déjà commencée garde son début : seule sa fin recule.
- Retirer une fermeture ne raccourcit aucune tâche.

## Compter un retard

Tout en bas de la page, choisissez comment s’écrit un retard. Exemple pour une tâche prévue vendredi et regardée lundi :

| Choix | Ce qui compte | Ce que vous lisez |
|---|---|---|
| **En jours de travail**, au départ | Ni les week-ends, ni les jours fériés, ni les absences | « 1 jour de travail de retard » |
| **En jours du calendrier** | Tous les jours | « 3 jours de retard » |

**À savoir :**

- Ce choix est le vôtre, dans cet Espace de travail et sur cet ordinateur. Il vaut pour vos écrans, vos rappels, vos messages et vos exports.
- Un élément est en retard dès le lendemain de son échéance, dans les deux cas. Les listes et les totaux ne changent donc pas.
- « En retard », sans nombre, veut dire qu’aucun jour de travail n’a passé depuis l’échéance.

## Où ces jours comptent

Project OS prend les jours de la **personne responsable**. Si elle n’en a pas de propres, il prend ceux de l’équipe. Cela vaut pour :

- les rappels, les jalons à surveiller et les retards cités dans les messages ;
- les règles d’échéance et les boutons du Kanban, comme « dans 5 jours de travail » ;
- les actions et les cartes qui se répètent « tous les N jours de travail » ;
- le planning : durées, marges et jours hachurés sur les barres de la frise ;
- la charge et les temps passés, avec les jours de la personne qui fait le travail ;
- les revues des risques et le temps qui reste avant la date limite de préavis d’un marché.

Le calendrier et l’affichage **Équipe** du planning montrent aussi les absences ([chapitre 20](20-planning-calendrier.md)).

Certains nombres prennent toujours les jours de l’**équipe** :

- les écarts de la rubrique **Références du planning** (dans le Gantt, ce sont les jours de la personne en charge) ;
- la courbe d’un sprint ;
- l’échéance d’un projet prêté.

Un projet qui a ses propres jours compte avec les siens à la place de ceux de l’équipe.

Un projet que l’on vous prête garde les jours de la personne qui prête ([chapitre 16](16-partage-de-projet.md)).

**À savoir :**

- Changer ces jours ne déplace aucune date sans votre accord. Si une échéance tombe un jour non travaillé, le rappel le dit.
- Une période peut couvrir deux rythmes : chaque jour est compté avec le rythme en vigueur ce jour-là.
- Une demi-journée travaillée compte comme un jour pour une échéance, et comme un demi-jour pour la charge.
- Les autres répétitions comptent tous les jours du calendrier : « tous les N jours », « toutes les N semaines », chaque mois, chaque année.
- Les **Automatismes** comptent aussi tous les jours du calendrier. Si la date trouvée tombe un jour non travaillé, elle passe au jour de
  travail suivant.

## Quand vous travaillez en équipe

Si votre Espace de travail fait partie d’une équipe ([chapitre 17](17-equipe.md)), ces jours sont les mêmes sur tous les ordinateurs. Chaque
membre les reçoit, dates comprises.

| Geste | Qui peut le faire |
|---|---|
| Changer les jours de l’équipe | Un administrateur |
| Changer les jours d’un projet | Une personne qui peut modifier son planning |
| Noter ses propres jours | Chacun, sous son nom dans l’équipe |
| Noter les jours d’une autre personne | Un administrateur |

- **Un administrateur change vos jours** : **Rappels** vous dit qui, ce qui a été ajouté et ce qui a été retiré, jusqu’à ce que vous cliquiez sur **J’ai vu ce changement**.
- **Deux personnes enregistrent en même temps** : les changements de l’une et de l’autre sont gardés.
