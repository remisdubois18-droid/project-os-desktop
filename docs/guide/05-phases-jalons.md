# 5. Étapes, jalons, changements et clôture

[Retour au sommaire](README.md)

Un projet avance par **étapes**. Chaque étape se termine par un **jalon** : une personne décide si le projet passe à la suite.
Ce chapitre montre comment suivre les étapes, décider un jalon et réunir ce qu’il demande.
Il explique ensuite les demandes de changement, les références, la recette, les livrables et la clôture.

Les exemples viennent de la **Méthode par phases** : Cadrage, puis Réalisation, puis Clôture. Votre méthode peut avoir d’autres étapes.

Cette méthode ne prévoit ni points de validation, ni documents ou réunions attendus, ni rôles. Pour en avoir, vous avez deux choix :

- prendre une méthode prête à l’emploi qui en a, par exemple « Étapes contrôlées » ;
- copier une méthode et y ajouter ce qu’il vous faut. Voir le [chapitre 3](03-methodes-studio.md).

## Suivre les étapes

Le bandeau en haut du projet montre les étapes. Celles qui sont passées sont cochées, et l’étape en cours est mise en valeur.

Pour le détail, ouvrez le volet **Planning**, puis la rubrique **Étapes et jalons**. Vous y trouvez, dans l’ordre :

1. l’étape en cours : ce qu’elle attend, ses documents, ses réunions, ses points de validation et son jalon ;
2. **Planning des jalons** : la date prévue de chaque jalon ;
3. **Rôles du projet** : qui décide et qui pilote, si la méthode prévoit des rôles ;
4. **Décisions de jalon** : toutes les décisions déjà prises.

Sous le jalon, chaque **prérequis** est marqué « Rempli » ou « Non rempli ». Un prérequis est une condition à remplir avant de valider.
Exemple : « Au moins un livrable du cadrage est validé. » Les éléments en cause sont cités : cliquez sur l’un d’eux pour ouvrir sa fiche.

![L’étape en cours, ses prérequis et la date suggérée du jalon](images/img-etapes.webp)

**À savoir :**

- La rubrique n’apparaît que si la méthode du projet a des étapes.
- Un nouvel élément est rattaché à l’étape en cours. Pour en changer, utilisez le champ **Étape** de sa fiche.
- Dans un projet partagé, décider un jalon, le dater ou nommer un rôle demande le droit « Modification » sur « Projet et étapes ».
  Voir le [chapitre 17](17-equipe.md).

### Donner une date à un jalon

Une date prévue vous prévient quand un jalon approche ou prend du retard. Elle est facultative.

1. Dans **Planning des jalons**, écrivez la date dans la colonne **Date prévue**.
2. Appuyez sur Entrée, ou cliquez ailleurs : la date est enregistrée.

Si la méthode donne une durée à l’étape, une **date suggérée** s’affiche avec son calcul. **Utiliser cette date** la reprend.
Vous pouvez ensuite la changer.

**À savoir :**

- La date s’affiche aussi dans le bandeau du projet et dans le Gantt.
- Une date dépassée est signalée au tableau de bord, au portefeuille et dans les rappels.
- **Mon travail** montre les jalons proches ou dépassés, sous **Jalons à surveiller**.
- Pour retirer une date, videz la case. La date d’une étape passée ne se modifie plus.
- Dans la méthode **Événement**, l’étape **Jour de l’événement** prend la date écrite dans la **Fiche projet**, et la suit si elle change.
  Une date que vous choisissez vous-même pour ce jalon reste.

### Les éléments restés ouverts

Une action ouverte pendant le cadrage peut rester ouverte après cette étape. Elle compte alors dans le jalon de l’étape en cours.
Elle peut donc empêcher de choisir **Validé**.

Ces éléments sont listés sous **Éléments ouverts restés dans une étape passée**. Vous avez deux choix :

- les terminer ou les annuler ;
- les confier à l’étape suivante, avec **Reporter à l’étape « … » les N éléments exigés par le jalon…**, puis confirmer.

**À savoir :** le report concerne tous les éléments encore ouverts que ce jalon compte, ceux de l’étape en cours compris.
Leur statut ne change pas.
Le bouton n’existe pas à la dernière étape.

## Décider un jalon

La décision fait passer le projet à l’étape suivante, ou la refuse. C’est toujours une personne qui décide.

1. Dans **Étapes et jalons**, sous le jalon, cliquez sur **Décider le jalon…**.
2. Choisissez la décision.
3. Écrivez les réserves ou le motif, s’ils sont demandés.
4. Cliquez sur **Enregistrer la décision**.

![Décider un jalon : validé avec une réserve et un commentaire](images/img-jalon-decision.webp)

| Décision | Quand elle est proposée | Ce qu’il faut écrire | Effet |
|---|---|---|---|
| **Validé** | Tout est rempli | Rien d’obligatoire | L’étape passe |
| **Validé avec réserves** | Tout est rempli | Les réserves | L’étape passe |
| **Refusé** | Toujours | Le motif | L’étape ne change pas |
| **Passage par exception justifiée** | Un prérequis manque, et la méthode le permet | Le motif | L’étape passe |

Si « Validé » n’est pas proposé, la fenêtre dit pourquoi. Elle cite les prérequis non remplis et les points obligatoires à décider.
La clôture du projet cite aussi les étapes non passées.

**À savoir :**

- Une décision ne se modifie plus. Elle garde son auteur, sa date, son motif et l’état des prérequis.
- Un jalon sans prérequis se passe par simple décision.
- Passer un jalon par exception justifiée ne dispense pas de décider les points obligatoires de l’étape.
- Après la dernière étape, le projet se clôture dans la rubrique **Fiche projet**.
- **Mon travail** liste les jalons à décider, sous **Décisions à prendre**. **Ce qui me concerne** garde ceux où votre décision est
  attendue, **Tous mes projets** les montre tous.

### Demander la décision à quelqu’un

Project OS écrit pour vous le message à envoyer à la personne qui décide. Vous l’envoyez depuis votre messagerie.

1. Cliquez sur **Préparer la demande de décision…**, sous le jalon, sur un point de validation ou à la clôture.
2. Vérifiez le destinataire et le texte : jalon, documents à joindre, preuve demandée, ce qui manque.
3. Pour chaque document à joindre, cliquez sur **Ouvrir le document**. La fenêtre cite le bouton qui en exporte la bonne version.
4. Choisissez le **Format de copie**, puis cliquez sur **Copier**.
5. Collez le texte dans votre messagerie et joignez les documents.

**À savoir :**

- Rien n’est envoyé ni enregistré par Project OS.
- Le bouton apparaît si la méthode dit quel rôle décide. La **Méthode par phases** ne le dit pas.
- Si personne ne tient ce rôle, l’écran vous demande de nommer le décideur dans **Rôles du projet**.
- Un point déjà accordé n’a plus ce bouton.

Le message est décrit au [chapitre 15](15-communications.md).

### Suivre les réserves une à une

Une réserve est une remarque à traiter après l’accord. Project OS peut la transformer en une fiche à suivre et une action à faire.

Après un **Validé avec réserves**, la fenêtre **Suivre ces réserves ?** s’ouvre toute seule :

1. Relisez la liste : une ligne par réserve. Vous pouvez corriger chaque texte.
2. Décochez ce qui n’a pas besoin de suivi.
3. S’il vous est demandé, choisissez le **Type de l’action**.
4. Cliquez sur **Suivre les N réserves**, ou sur **Ne rien suivre**.

Chaque ligne cochée crée deux fiches reliées :

- une **réserve**, qui rappelle la décision dont elle vient ;
- une **action** « Lever la réserve : … ». Donnez-lui ensuite une personne et une échéance.

Dans **Décisions de jalon**, la ligne **Réserves suivies** montre où en est chacune. **Suivre ces réserves…** reprend celles qui restent.
La rubrique **Recette** les liste aussi. La section **Éléments reliés** d’une fiche mène à la réserve, à l’action et à la décision.

**À savoir :**

- La fenêtre suit 20 réserves au plus à la fois. Les suivantes sont proposées ensuite.
- Si vous avez tout écrit sur une seule ligne, séparez les réserves par des « ; » pour qu’elles soient découpées.
- **Annuler** met à la corbeille ce qui vient d’être créé, sauf ce que vous avez déjà modifié.
- Si l’enregistrement échoue, rien n’est créé. Cliquez sur **Recommencer**.
- Gardez, dans la description de la réserve, la phrase qui cite la décision. Sans elle, la réserve n’est plus rattachée.
- Une réserve bloquante compte dans les blocages. L’avancement compte l’action, pas la réserve.
- Une clôture avec réserves ne crée rien. Rouvrez le projet pour les suivre une à une.

Si la méthode n’a pas de type de fiche pour les réserves, elles restent en texte. Un avis dit pourquoi et ce que vous pouvez faire.
La **Méthode par phases** et les méthodes prêtes à l’emploi en ont un. Voir le [chapitre 3](03-methodes-studio.md).

## Points de validation d’une étape

Un point de validation est une décision à prendre pendant l’étape, avant son jalon de sortie. Une étape peut en avoir plusieurs.

| Niveau | Effet | Décisions possibles |
|---|---|---|
| **Obligatoire** | L’étape ne se passe pas tant qu’il n’est pas accordé | Les mêmes que pour un jalon |
| **Pour information** | Il n’arrête rien, même si un prérequis manque | Validé, Validé avec réserves, Refusé |

1. Dans **Étapes et jalons**, cherchez le point dans la liste **Points de validation de l’étape**.
2. Lisez son état et ses prérequis.
3. Cliquez sur **Décider le point « … »…** et choisissez votre décision.

L’état d’un point est « Non décidé », « Validé », « Validé avec réserves », « Refusé » ou « Passé par exception justifiée ».

**À savoir :**

- Décider un point ne fait pas avancer l’étape. Il reste à décider le jalon de sortie.
- Vous pouvez décider un point plusieurs fois : la dernière décision compte. Les autres restent dans l’historique.
- Un point obligatoire refusé bloque l’étape jusqu’à une nouvelle décision. Le jalon de sortie peut seulement être refusé.
- L’exception justifiée d’un point n’est possible que si la méthode la permet pour ce point.
- Seuls les points de l’étape en cours se décident.

## Documents attendus

La méthode peut demander des documents à une étape ou à la fin du projet. La liste **Documents à fournir** dit où en est chacun.

1. À côté du document, cliquez sur **Créer ce document**. Sa fiche est créée dans le projet et s’ouvre.
2. Travaillez le document : déposez son fichier, faites-le relire.
3. Passez sa fiche à un statut terminé, par exemple « Validé ». La ligne dit alors « Fourni ».

Chaque ligne donne l’obligation, la catégorie et l’endroit du contrôle : un point de validation, la sortie de l’étape ou la clôture.
Un document **Obligatoire** qui manque bloque ce contrôle, sauf exception justifiée. Un document **Facultatif** ne bloque rien.

**À savoir :**

- La méthode peut créer des documents d’office : voir plus bas, « Ce que la méthode crée d’office ».
- Un document abandonné ou annulé ne compte pas. Vous pouvez en créer un autre.
- La coche « Terminé » d’une carte et l’archivage ne comptent pas non plus : seul le statut compte.
- Si l’étape n’a ni jalon de sortie réglé ni point de validation, le document est un simple rappel.

### La preuve demandée

La méthode peut demander plus qu’un statut terminé. La ligne du document dit alors « preuve exigée », puis ce qui manque et où le fournir.

| Preuve | Ce qu’il faut en plus du statut |
|---|---|
| **Déclaration simple** | Rien |
| **Pièce obligatoire** | Un fichier déposé |
| **Version identifiée** | Une version validée, sans version plus récente à examiner |
| **Visas nominatifs** | Une version validée, et le visa favorable de chaque rôle demandé |

**À savoir :**

- Un visa vaut pour une seule version. Si la méthode demande la version courante, une nouvelle version doit être validée et visée à son tour.
- La méthode peut refuser un visa « Favorable avec réserves ». Il faut alors le changer en « Favorable » dans la fiche du document.
- L’historique garde la version qui a servi de preuve.
- La ligne peut aussi compter les sections encore « à rédiger » dans un fichier Word. C’est une information : elle ne bloque rien.

Les visas sont décrits au [chapitre 8](08-documents-modeles.md).

## Réunions attendues

La méthode peut aussi demander des réunions à une étape ou à la fin du projet, par exemple un « Comité de suivi ».

1. Dans la liste **Réunions à tenir**, donnez la date de la réunion. Les méthodes fournies la rendent obligatoire.
2. Cliquez sur **Planifier cette réunion**. La réunion est créée dans le projet et sa fiche s’ouvre.
3. Après la réunion, passez-la à un statut terminé. La ligne dit alors « Tenue ».

Chaque ligne rappelle l’objectif de la réunion et les rôles attendus. Une réunion **Obligatoire** est contrôlée comme un document.
Tant qu’elle n’est pas tenue, le passage est bloqué, sauf exception justifiée.

**À savoir :**

- Une réunion seulement planifiée ou annulée ne compte pas. Une réunion annulée peut être planifiée de nouveau.
- La coche « Terminé » d’une carte et l’archivage ne comptent pas.

Pour tenir la réunion et noter les présences, voir le [chapitre 9](09-reunions-enregistrements.md).

## Ce que la méthode crée d’office

Une méthode peut créer elle-même des documents et des réunions attendus. Ce choix se fait dans le Studio, pour chacun d’eux. Aucune méthode
fournie ne le fait au départ : adaptez-en une ([chapitre 3](03-methodes-studio.md#documents-et-réunions-attendus)).

| Quand | Ce qui se passe |
|---|---|
| Le projet est créé | Les éléments de la première étape sont créés avec lui |
| Une étape est passée | Ceux de l’étape suivante sont créés |
| Un élément devient obligatoire | Il est créé si la méthode l’a prévu ainsi, par exemple après une réponse dans la fiche du projet |
| La dernière étape commence | Ceux de la fin du projet sont créés |

Un message dit combien d’éléments viennent d’être créés. **Ouvrir** mène à **Étapes et jalons**.

Une réunion créée d’office a une **date proposée**, un jour de travail. La ligne dit « à vérifier » tant que vous gardez cette date.
Ouvrez la réunion pour la changer. Personne n’est invité d’office.

Si un élément prévu manque, un encadré le dit en haut de la page. Cliquez sur **Les créer**. S’il ne peut pas être créé, la raison est à côté de son nom.

**À savoir :**

- Un élément que vous supprimez ne revient pas. Si vous videz la corbeille, l’encadré le propose de nouveau.
- Un projet créé par un import de données ne reçoit rien d’office : l’encadré propose les éléments.
- Un élément déjà créé reste, même si votre réponse change ensuite.
- Un document créé d’office est une fiche vide, comme avec **Créer ce document**. Un jalon qui demande de terminer tous les documents attend aussi celui-ci.
- Dans un projet partagé, il faut le droit d’écrire dans la rubrique. Sinon l’étape passe quand même, et l’encadré le dit.

## Rôles du projet

Un rôle dit qui pilote une étape et qui est attendu pour décider, par exemple « Sponsor ». C’est une information, sauf si la méthode
refuse la décision des autres personnes.

1. Dans **Étapes et jalons**, allez à **Rôles du projet**.
2. Sur la ligne du rôle, choisissez ou écrivez la personne.
3. Cliquez sur **Enregistrer**.

La colonne **Dans la méthode** dit ce que le rôle pilote et ce qu’il décide. L’étape en cours affiche ensuite son pilote et le décideur
attendu.

La mention « approbation réservée » veut dire que la méthode attend la décision de ce rôle. L’écran le rappelle, avec les
**délégataires prévus** : les personnes qui peuvent le remplacer.

**À savoir :**

- L’approbation réservée seule ne bloque aucune décision. Si une autre personne décide, l’historique le note.
- L’historique note aussi quand personne ne tient le rôle.
- Un rôle retiré de la méthode reste affiché, avec un bouton **Retirer**.

### Quand seul le décideur peut valider

La méthode peut refuser la décision des autres personnes, pour un point, un jalon ou la clôture. L’écran dit alors à qui la décision
revient.

| Vous êtes… | Ce que vous pouvez faire |
|---|---|
| La personne qui tient le rôle | Décider, comme d’habitude |
| Un délégataire prévu | Décider pendant l’absence déclarée du titulaire |
| La personne responsable du projet | Inscrire la décision reçue |
| Une autre personne | Rien : le bouton est grisé |

Si vous travaillez seul sur votre ordinateur, vous êtes la personne responsable de vos projets.

Pour inscrire une décision reçue :

1. Cliquez sur **Décider le jalon…**, sur **Décider le point…** ou sur **Clôturer le projet…**.
2. Vérifiez le nom dans **Décision prise par**.
3. Remplissez **Où et quand**, par exemple « comité du 12 janvier ».
4. Choisissez la décision, puis cliquez sur **Enregistrer la décision**.

L’historique garde les deux noms : qui a décidé, et qui a inscrit.

**À savoir :**

- Un refus et une exception justifiée suivent la même règle.
- Si personne ne tient le rôle, rien ne peut être décidé : nommez d’abord la personne dans **Rôles du projet**.
- Dans un projet partagé, seule la personne responsable attribue ces rôles, déclare les absences et clôture le projet.

### Déclarer une absence

Déclarez l’absence d’une personne pour savoir qui peut décider à sa place.

1. Dans **Rôles du projet**, sur la ligne du rôle, cliquez sur **Absence du titulaire…**.
2. Donnez les dates **Du** et **Au**. Les deux jours sont compris.
3. Cliquez sur **Enregistrer**.

La fenêtre montre le délégataire prévu, par exemple « Hugo Bernard ». La méthode choisit le rôle qui remplace. Le délégataire est la
personne qui tient ce rôle : nommez-la avant de déclarer l’absence.

Pendant l’absence, le jalon et **Mon travail** disent qui peut décider.

**À savoir :**

- Chaque absence affiche son état : « En vigueur », « À venir », « Passée », « Retirée » ou « Sans effet ».
- « Sans effet » veut dire que la personne ne tient plus le rôle. L’absence compte de nouveau si elle le reprend.
- **Retirer** annule une absence. Elle reste affichée, marquée « Retirée ».
- Seul un rôle dont l’approbation est réservée peut avoir un délégataire. Les méthodes fournies n’en prévoient aucun, et la fenêtre le dit.
  Pour en ajouter, voyez [Régler les jalons dans le Studio](#régler-les-jalons-dans-le-studio).
- Aucun motif n’est demandé.
- Le bouton **Absence du titulaire…** n’apparaît que si une personne tient le rôle.
- Les délégataires sont ceux du jour de la déclaration. Pour les mettre à jour, retirez l’absence puis déclarez-la de nouveau.

### Quand un délégataire vise un document

Le visa d’un délégataire peut remplacer celui du titulaire absent. Il faut trois conditions :

- l’absence du titulaire est déclarée et n’a pas été retirée ;
- le visa est daté pendant cette absence ;
- la personne est un délégataire nommé dans l’absence, et le jalon qui contrôle le document est réservé à ce rôle.

La ligne du document le dit : « Fourni (version 2) — visé par Hugo Bernard pour Nadia Leroy, absence du 10/12 au 20/12 ».
Si le visa ne compte pas, la ligne dit pourquoi.

**À savoir :** pour un visa reçu, la date retenue est celle que vous avez saisie. Si le titulaire a visé la même version, son visa l’emporte.

## Régler les jalons dans le Studio

Les étapes, les jalons et les rôles se règlent dans la méthode. Une méthode fournie ne se modifie pas : copiez-la d’abord.

Dans **Studio**, rubrique **Méthodes**, ouvrez un brouillon. Deux endroits se complètent :

| Où | Ce que vous y réglez |
|---|---|
| **Schéma** | Étapes, documents, réunions, points de validation, jalon de sortie, clôture du projet, rôles |
| **Réglages avancés**, onglet **Étapes** | Les mêmes jalons et rôles, en liste, et les durées de toutes les étapes |

Le [chapitre 3](03-methodes-studio.md) décrit le **Schéma**. Voici l’onglet **Étapes**.

### Le jalon de sortie d’une étape

1. Choisissez l’étape dans la liste de gauche.
2. Dépliez **Éléments attendus dans l’étape**, puis cochez les types à produire, par exemple les livrables.
3. Donnez un **Libellé** au jalon, si vous voulez.
4. Cochez **Exception justifiée permise** pour autoriser le passage quand un prérequis manque.
5. Ajoutez les prérequis, puis cliquez sur **Enregistrer le brouillon**.

| Prérequis | Exemple |
|---|---|
| **+ Tous les éléments…** | Toutes les actions de l’étape sont terminées ou annulées |
| **+ Au moins N éléments…** | Au moins un livrable est validé |
| **+ Fiche du projet…** | Le budget du projet est renseigné |

Pour chaque prérequis, choisissez les types comptés et la condition à remplir. Comptez les éléments de l’étape, ou ceux de tout le projet.
Le **Texte affiché** est la phrase que lira la personne qui décide.

La fiche **Clôture du projet** se règle de la même façon. Ses prérequis comptent les éléments de tout le projet.

**À savoir :**

- Après le retrait d’un type, d’un champ, d’un statut ou d’une option, relisez les prérequis qui le citaient.
- L’onglet **Simulation** signale un prérequis qui ne pourra jamais être rempli.
- **Fin de l’étape, reprise de la fiche du projet** donne au jalon une date de la fiche, par exemple une ouverture. Ce choix paraît si la
  fiche a un champ de type **Date**.

### Les rôles et les durées

- **Rôles de projet** : écrivez un nom, puis cliquez sur **Ajouter le rôle**. Un rôle utilisé dans la méthode ne se retire pas.
- Dans la fiche d’une étape, choisissez ensuite le rôle pilote et le rôle décideur du jalon.
- **Approbation** : gardez le rôle indicatif, réservez l’approbation au rôle, ou refusez la décision des autres personnes. Cochez les
  délégataires prévus.
- **Durées des étapes** : comptez en jours du calendrier ou en jours de travail.
- La durée indicative d’une étape sert à suggérer la date de son jalon. En jours de travail, le calcul suit le calendrier de la
  personne qui pilote l’étape, sinon celui de l’équipe.

## Règles de la méthode « Si… alors… »

Une règle adapte la méthode à chaque projet. Exemple : si le projet contient des données personnelles, alors un document devient obligatoire.

Une règle lit une réponse de la fiche du projet, ou la décision prise sur un point, un jalon de sortie ou la clôture.
Elle peut avoir plusieurs effets :

| Élément visé | Ce que la règle peut faire |
|---|---|
| Un document ou une réunion | Le rendre obligatoire ou facultatif, l’ajouter, le retirer |
| Une question de la fiche du projet | La rendre obligatoire ou facultative |
| Un point de validation | L’ajouter, le retirer |

Dans le projet, les règles s’appliquent seules. Quand vous changez une réponse, les documents, les réunions et les points demandés
se mettent à jour.

**À savoir :**

- Une règle ne change jamais l’étape du projet ni une décision déjà prise.
- Un élément devenu obligatoire après la décision de son point est demandé au contrôle suivant : point obligatoire, jalon ou clôture.
  Sa ligne dit « devenu obligatoire le », avec la date.
- Si deux règles se contredisent, « obligatoire » l’emporte sur « facultatif » et sur « retiré ». « Ajouté » l’emporte sur « retiré ».

### Écrire une règle

Les règles s’écrivent dans le Studio : **Réglages avancés**, onglet **Règles de la méthode**. Tout se choisit dans des listes.
Le [chapitre 3](03-methodes-studio.md) montre chaque étape.

- **Choisir un modèle…** part d’une règle courante : criticité, type de projet, budget, fournisseur, données personnelles, décision d’un point.
- Pour une décision, choisissez « est accordé », « est refusé », « est passé par exception » ou « n’est pas encore décidé ».
- **En clair** redit la règle en une phrase. Relisez-la avant d’enregistrer.
- **Dupliquer** copie une règle, **Retirer** l’enlève.

**À savoir :**

- Un point lu par une règle ne peut être ni ajouté ni retiré par une autre.
- Une question citée par une règle ne se retire pas : modifiez d’abord la règle.

## Demander un changement

Une demande de changement garde ce qui est demandé, son effet sur le projet et la décision prise.
La **Méthode par phases** est déjà réglée pour cela.

1. Dans **Risques et décisions**, ouvrez **Changements**, puis cliquez sur **+ Demande de changement**.
2. Donnez un titre. Juste dessous, indiquez **Qui décide** et **Réponse attendue avant le** : le suivi signale les réponses en retard.
3. Sous **La demande**, écrivez qui demande, quoi, pourquoi, et avec quelle **Urgence**.
4. Sous **Les impacts**, écrivez l’effet sur le délai, le coût et le périmètre. Le délai se compte en jours de travail.
5. Cliquez sur **Créer**.

La demande avance ensuite depuis sa fiche :

| Vous cliquez sur | La demande devient | Ce qu’il faut |
| --- | --- | --- |
| **Instruire** | En instruction | Rien de plus |
| **Approuver** | Approuvée | Une demande en instruction, au moins un impact rempli (délai, coût ou périmètre) et un commentaire |
| **Rejeter** | Rejetée | Un commentaire |

Une demande approuvée ou rejetée ne change plus de statut. Pour revenir sur la décision, créez une autre demande.

**À savoir :** la méthode « Management de projet » a aussi des demandes de changement. Leurs impacts restent à régler dans le Studio, comme
expliqué plus bas. Une méthode sans demande de changement ne montre ni **Changements**, ni **Références du planning**.

### Suivre les demandes et leur effet

Dans **Risques et décisions**, ouvrez **Changements**, affichage **À décider et effets**. Il montre ce qui attend une réponse et ce que les
changements coûtent. Le menu **Complet** l’appelle **Suivi des changements**.

En tête :

- **À décider** : les demandes en attente, dont celles qui ont dépassé la date de réponse.
- **Coût accepté** et **Délai accepté** : le total des demandes approuvées, puis ce que les demandes en attente ajouteraient.
- **Enveloppe** : l’enveloppe du projet, et son montant si toutes les hausses étaient acceptées et reportées au budget.
  Ce chiffre paraît quand **Budget envisagé** est rempli dans la **Fiche projet**.

Dessous, les demandes en attente viennent en premier : la réponse la plus en retard, puis la plus urgente.
Chaque ligne rappelle l’urgence, qui décide, l’âge de la demande et les actions reliées.
Une étiquette signale une réponse en retard, ou attendue dans les trois jours.

![Demandes de changement : coût, délai, enveloppe et réponse en retard](images/img-changements.webp)

- **Montrer** ne garde que les demandes en attente, approuvées, ou refusées et annulées.
- **Détail du cumul** montre le calcul, avec les demandes en attente à part.
- **Éléments concernés** : choisissez un élément du projet, puis **Lier**. **Délier** le retire.
- **Créer une action**, sous une demande approuvée, crée une action reliée pour l’appliquer.
- **Exporter…** écrit toutes les demandes en PDF ou en Excel, quel que soit le choix fait dans **Montrer**.

**À savoir :**

- Un impact laissé vide est dit « non chiffré ». Il n’est jamais compté comme zéro.
- Une économie ou un gain de délai se saisit avec un nombre négatif. Il est déduit des totaux en tête, et nommé à part dans le détail.
- Les montants sont dans la devise du budget.
- Cette page ne décide rien : vous approuvez ou rejetez sur la fiche de la demande.

### Comparer deux options

Quand un problème a deux solutions, comparez-les avant de décider. Il faut au moins deux demandes dans le projet.

1. Créez une demande par option. Par exemple : « Décaler la recette » pour 10 jours de plus, « Renfort externe » pour 1 000 € de plus.
2. Si une option allonge le délai, liez-lui les éléments à repousser, dans **Éléments concernés**.
3. Sous **Comparer deux options**, choisissez **Option A** et **Option B**.
4. Lisez les deux colonnes, puis cliquez sur **Ouvrir C-1 pour décider** dans la colonne de l’option retenue.
5. Approuvez-la, puis rejetez l’autre sur sa fiche : elle garde ainsi la trace « non retenue ».

Le tableau montre chaque option comme si elle était approuvée :

- les éléments et les jalons repoussés, et la nouvelle fin du projet ;
- la ligne de budget à créer et la nouvelle enveloppe ;
- qui approuve : la personne qui porte la lettre « A » dans la **Matrice RACI** ;
- ce qui manque pour décider.

**À savoir :**

- La comparaison ne change rien au projet. Vos deux choix ne sont pas gardés quand vous quittez la page.
- La **Matrice RACI** se remplit dans le volet **Réunions et communication**, rubrique **Parties prenantes** (au besoin, sous **Voir … de plus**). Voir [Communications](15-communications.md),
  aussi pour ajouter une matrice à une méthode qui n’en a pas.
- Tant que rien n’est décidé, les deux options comptent dans les demandes en attente.

### Reporter un délai au planning

Une fois la demande approuvée, **Report au planning** repousse d’un coup les éléments concernés et ceux qui en dépendent.

1. Liez les éléments touchés dans **Éléments concernés**.
2. Sous **Report au planning**, cliquez sur **Aperçu du report**.
3. Relisez les nouvelles dates, et la raison pour chaque élément qui ne bouge pas.
4. Cliquez sur **Confirmer le report**. **Annuler** remet les dates.

Le début et l’échéance sont repoussés ensemble, du nombre de jours de la demande.
Les éléments qui en dépendent sont repoussés juste assez.
Le calcul suit les [jours de travail](13-jours-de-travail.md) de la personne en charge, sinon ceux de l’équipe.

**À savoir :**

- L’impact sur le délai doit être un nombre entier de jours, supérieur à zéro. Le report ne rapproche jamais une date.
- Les éléments terminés, annulés ou sans date ne bougent pas. Les jalons d’étape et les références non plus.
- Un élément découpé en sous-éléments : ce sont ceux qui restent à faire qui reculent, puis ce qui le suit.
- Un report va jusqu’à 200 éléments. Il est enregistré en entier ou pas du tout.
- **Annuler** est proposé tant que vous restez sur la page. Un élément modifié entre-temps garde ses dates.
- Une demande ne se reporte qu’une fois au planning.

### Reporter un coût au budget

**Report au budget** ajoute au budget le coût d’une demande approuvée et relève l’enveloppe du même montant.

1. Sous **Report au budget**, cliquez sur **Aperçu du report au budget**.
2. Relisez la ligne à créer et l’effet sur l’enveloppe. Remplissez le type de ligne et les champs obligatoires, si la page les demande.
3. Cliquez sur **Confirmer le report au budget**. **Annuler** met la ligne à la corbeille et remet l’enveloppe.

Exemple : une demande de 1 000 € sur une enveloppe de 10 000 € crée la ligne « Changement C-1 : Renfort externe », prévue à 1 000 €.
L’enveloppe passe à 11 000 €. Les autres lignes du [budget](06-risques-budget.md) ne changent pas.

**À savoir :**

- Si l’enveloppe du projet n’est pas remplie, seule la ligne est créée. La page le dit.
- **Annuler** est proposé tant que vous restez sur la page. Une ligne modifiée depuis est gardée, avec l’enveloppe relevée.
- Une enveloppe changée à la main entre-temps n’est pas touchée.
- Une demande ne se reporte qu’une fois au budget. Pour recommencer, supprimez d’abord la ligne créée.

### Choisir l’effet d’une économie

Une demande approuvée au coût négatif fait gagner de l’argent. Sous **Report au budget**, **Choisir l’effet** propose trois choix :

| Choix | Effet |
| --- | --- |
| **Constater plus tard** | Rien ne change. C’est le choix coché au départ. |
| **Libérer** | L’enveloppe baisse du montant économisé. Vous désignez la ligne qui porte l’économie. |
| **Réaffecter** | Le prévu d’une ligne baisse et celui d’une autre monte. L’enveloppe ne change pas. |

L’aperçu donne chaque montant. Rien n’est enregistré avant **Confirmer l’effet**.

**À savoir :**

- **Choisir l’effet** demande au moins une ligne de budget avec un montant prévu.
- Avec **Libérer**, le prévu de la ligne reste le même, sauf si vous cochez **Baisser aussi le prévu de …**.
- **Libérer** demande une enveloppe remplie, au moins égale à l’économie.
- **Réaffecter** demande deux lignes de budget. Le prévu de la première doit couvrir l’économie.
- Aucun montant ne devient négatif. Quand un choix n’est pas possible, la page dit pourquoi.
- **Annuler** est proposé tant que vous restez sur la page. Une économie ne reçoit qu’un seul effet.

### Expliquer les écarts au budget

**Écarts au budget et décisions**, sous **Report au budget**, compare le budget d’aujourd’hui à celui de la première référence.
Le bloc paraît dès qu’une demande est approuvée.

Pour chaque montant, il donne la valeur initiale, la valeur actuelle et l’écart. Il sépare ensuite deux parts de cet écart :

- **Dont décisions posées depuis** : ce qui vient des changements approuvés ;
- **Reste sans décision** : ce qu’aucun changement approuvé n’explique.

Sous le tableau, une ligne par demande approuvée dit ce qui a été fait au budget.
Sans référence, le bloc vous invite à en prendre une.

### Voir les dates réelles de fin

**Dates réelles de fin**, en bas de la même page, compare la date de fin de chaque élément terminé à sa date prévue.

- La fin réelle est le jour où une personne a passé l’élément à un statut terminé pour la dernière fois.
- La date prévue est donnée deux fois : dans la dernière référence et dans le planning actuel. Les écarts sont en jours de travail.
- Un élément importé déjà terminé est marqué « date réelle inconnue ».

### Régler les impacts dans le Studio

Faites-le une fois si votre méthode affiche « Impacts non réglés pour cette méthode ». La page liste alors les demandes, sans leurs chiffres.

1. Dans le brouillon de la méthode, ouvrez **Réglages avancés**, onglet **Types d’éléments**.
2. En bas, dépliez **Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)**.
3. Cliquez sur **Impacts des demandes de changement…**.
4. Choisissez les champs du délai, du coût, de l’urgence, de la réponse attendue et de la personne qui décide.
5. Cliquez sur **Appliquer au brouillon**, puis sur **Enregistrer le brouillon**, et publiez.

Les choix du champ d’urgence doivent aller du plus faible au plus fort : le suivi s’en sert pour ranger les demandes.

[Méthodes et Studio](03-methodes-studio.md) explique comment copier une méthode et faire passer un projet à sa nouvelle version.

## Garder une référence

Une référence est une photo du projet à une date : périmètre, dates, statuts, jalons et budget. Elle sert à mesurer les écarts par la suite.

1. Dans le volet **Planning**, ouvrez **Références du planning** (au besoin, sous **Voir … de plus**).
2. Cliquez sur **Créer une référence…**.
3. Sous **Demande de changement approuvée**, gardez la demande proposée, ou choisissez « Aucune ».
4. Relisez le **Libellé**, ou écrivez-le s’il est vide. Cliquez sur **Enregistrer la référence**.

Prenez la première référence quand le planning est arrêté.
Les suivantes peuvent s’appuyer sur une **demande de changement approuvée**, dont elles gardent le lien.

Une référence de simple constat est permise à tout moment, sans demande de changement.
Par exemple, Camille Martin en prend une sur « Refonte du site » avant ses congés, puis une autre à son retour.

![Deux références, puis les écarts entre la première et aujourd’hui](images/img-references.webp)

La plus récente est comparée d’office à l’état actuel. **Comparer** en choisit une autre. Vous voyez :

- le budget de la référence, à côté de celui d’aujourd’hui ;
- les dates des jalons qui ont changé ;
- les éléments modifiés, ajoutés ou retirés ;
- les écarts en jours de travail : « +10 jours de travail » veut dire deux semaines. Une demi-journée compte pour un jour.

**À savoir :**

- Une référence ne se modifie pas et ne se supprime pas.
- Une demande approuvée ne sert qu’à une seule référence. Un bandeau nomme celles qui n’en ont pas encore.
- Si les jours de travail ne sont pas lisibles, les écarts sont en jours du calendrier. La page le dit.

## La recette

La recette vérifie que ce qui est livré fonctionne.
La rubrique **Recette**, dans **Documents**, réunit les campagnes, les anomalies et les réserves.

Ce que la rubrique contient dépend de la méthode :

| Méthode | Recette |
| --- | --- |
| **Méthode par phases** | Complète : exigences, cas de test, campagnes, exécutions, anomalies et réserves |
| **Cycle en V** | Complète, elle aussi, depuis sa version 2.7.0 ; les versions d’avant n’ont pas de campagnes |
| Autres méthodes prêtes à l’emploi | Les réserves seulement |
| Méthode simple, Méthode vierge, Tableau libre | Pas de rubrique **Recette** |

Votre projet est déjà commencé, et sa recette n’a pas de campagnes ? Cliquez sur **Ajouter une rubrique…**, sous le menu du projet,
puis choisissez **Recette : campagnes et résultats**. Vos exigences, vos cas de test et vos anomalies restent en place.

### Les mots de la recette

- Un **cas de test** dit ce qu’il faut vérifier et le résultat attendu.
- Une **campagne** est la période où vous passez une série de cas de test, par exemple sur une version livrée.
- Une **exécution** est le passage d’un cas de test dans une campagne, avec le résultat obtenu.
- Une **anomalie** est un écart constaté pendant une exécution.

### Préparer et dérouler une campagne

Tout se crée depuis **Recette** : le bouton **+ Campagne de recette**, puis **Autre élément…** pour un cas de test, une exigence ou une anomalie.

1. Créez vos **Cas de test** : ce qui est vérifié, le scénario et le **Résultat attendu**.
2. Créez une **Campagne de recette**, avec ses dates et son périmètre. Dans le **Cycle en V**, elle s’appelle **Campagne de tests**.
3. Dans **Recette**, sous **Préparer une campagne**, choisissez la campagne et cochez les cas de test.
4. Cliquez sur **Préparer 5 exécutions**. Le bouton dit le nombre. La page donne ensuite leurs références, par exemple « EX-1, EX-2 ».
5. Cliquez sur **Dérouler les tests**. Le même bouton se trouve sous le nom de la campagne, dans le tableau **Campagnes**.
6. La fenêtre montre le scénario et le résultat attendu. Faites le test, puis écrivez le **Résultat obtenu**.
7. Cliquez sur **Réussi et suivant** : le résultat est noté, et le test suivant s’ouvre.
8. En cas d’échec, cliquez sur **En échec…**. L’anomalie est déjà remplie : relisez-la, choisissez sa gravité,
   puis cliquez sur **Noter l’échec et suivant**.

![Un test en échec, avec son anomalie déjà remplie](images/d950-2-echec.webp)

Le tableau **Campagnes** compte alors les exécutions réussies, en échec, à exécuter et abandonnées.
Il compte aussi les anomalies et les réserves ouvertes.

Plus bas, **Anomalies ouvertes** les compte par gravité. Cliquez sur un nombre pour lire ces anomalies, puis sur l’une d’elles pour ouvrir sa fiche.

**À savoir :**

- **En échec** demande le résultat obtenu. **Rejouer** remet l’exécution à faire.
- **Annuler**, dans la fenêtre des tests, défait le dernier résultat pendant dix minutes, avec l’anomalie créée.
- Vous pouvez fermer la fenêtre et revenir plus tard : le bouton s’appelle alors **Reprendre les tests**.
  Quand tous sont joués, il s’appelle **Revoir les tests**.
- Une anomalie déjà ouverte sur le même test est montrée. **En échec** n’en crée une seconde que si vous cochez la case.
- Une pièce jointe ou un abandon se note dans la fiche de l’exécution : **Ouvrir la fiche** y mène.
- Il faut une méthode qui a des campagnes, comme la **Méthode par phases** ou le **Cycle en V**.
- Dans le **Cycle en V**, le résultat obtenu est demandé aussi quand le test réussit.
- Pour retrouver toutes les exécutions, choisissez le type **Exécution** dans la fenêtre de recherche.
- Un cas de test déjà présent dans la campagne n’est pas ajouté une seconde fois. Un cas de test abandonné n’est pas proposé.
- Quand vous terminez une campagne, Project OS dit ce qu’il y reste : tests en échec, tests à exécuter, anomalies ouvertes. Vous pouvez
  la terminer quand même.
- **Annuler**, après la préparation, met les exécutions à la corbeille, sauf celles déjà modifiées.

**Dans le Cycle en V, le cas de test suit.** Un cas de test y porte aussi un statut, que les fins d’étape lisent.
Quand vous notez un résultat dans la fenêtre des tests, le cas de test prend le même statut et le même **Résultat obtenu**. La fenêtre le dit.

- Seule compte la campagne la plus récente où ce test a déjà un résultat. Un résultat noté dans une campagne plus ancienne laisse le cas de
  test comme il est.
- La fiche du cas de test a une erreur, par exemple une exigence supprimée ? Le résultat est noté quand même, et la fenêtre dit ce qu’il faut
  corriger.
- **Annuler** rend aussi au cas de test son statut d’avant, sauf si quelqu’un l’a modifié depuis.
- Un résultat noté depuis la fiche de l’exécution ne change pas le cas de test. Changez alors son statut dans sa fiche.

### Suivre les réserves de la recette

Une réserve est un point qui reste à corriger. Le tableau **Réserves** les montre ouvertes, bloquantes et levées, avec leur origine.

- **Exécutions en échec** liste ce qui a échoué. **Ouvrir une réserve** crée une réserve reliée à l’exécution et à sa campagne.
  **Créer une anomalie…** ouvre une anomalie déjà remplie. Si une autre est ouverte sur ce test, la fenêtre vous la montre d’abord.
- Pour lever une réserve ou la rendre bloquante, ouvrez sa fiche et cliquez sur **Levée** ou **Bloquante**.
- **Réserves des décisions de jalon** reprend les réserves écrites dans une décision.
  **Suivre ces réserves…** en fait des réserves à lever une à une, chacune avec son action.

Une réserve ne compte pas dans l’avancement du projet. Une réserve bloquante compte dans les blocages.

L’entreprise, les photos et l’endroit sur le plan se suivent dans **Réserves et visites** : voir le [chapitre 24](24-reserves-visites-suites.md).

### Faire le procès-verbal

1. Dans le tableau **Campagnes**, cliquez sur **Procès-verbal** sur la ligne de la campagne.
2. Écrivez la version recettée, la période, la décision, sa date et les signataires. Une case laissée vide devient « À rédiger » dans le document.
3. Générez le document. Ses trois tableaux se remplissent tout seuls : vérifications, anomalies et réserves de cette campagne seulement.

Le modèle « Procès-verbal de recette » est préparé tout seul la première fois. Voir [Documents et modèles](08-documents-modeles.md).

**À savoir :**

- Une réserve bloquante ouverte empêche le procès-verbal favorable. Levez-la, ou choisissez **Procès-verbal de refus ou d’ajournement**.
- Chaque procès-verbal est un nouveau document. Aucune décision n’est proposée à votre place.
- Une liste du modèle sans rapport avec la campagne reste vide. La fenêtre le dit.
- Vous comptez faire un export anonymisé ? Dans le modèle, reliez « signataires » à un champ « personne » du document.
  Sinon, les noms restent visibles. La fenêtre le rappelle.
- Sur un projet clôturé ou archivé, la recette se lit seulement.

### Régler la recette dans le Studio

Votre méthode peut avoir sa propre recette.

1. Dans le brouillon, ouvrez **Réglages avancés**, onglet **Types d’éléments**.
2. En bas, dépliez **Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)**, puis **Recette et qualité**.
3. Choisissez le type qui tient chaque rôle : exigences, cas de test, campagnes, exécutions, anomalies, réserves.
4. Cochez les statuts qui valent réussi et ceux qui valent en échec.
5. S’il vous manque un type de campagne, d’exécution ou de réserve, ajoutez un type d’exemple et relisez-le.
6. Cliquez sur **Insérer dans le brouillon**, enregistrez et publiez. Un réglage incomplet est refusé, avec la raison.

Pour changer un réglage déjà en place, choisissez de nouveau tous les rôles : le nouveau réglage remplace l’ancien en entier.

### Lire la matrice de traçabilité

Une exigence est ce que le projet doit respecter. La **Matrice de traçabilité** montre si chaque exigence est vérifiée.
Elle paraît dans **Recette** dès que vous créez une exigence. Le **Cycle en V** et la **Méthode par phases** sont déjà réglés.

1. Dans **Recette**, cliquez sur **Autre élément…**, puis sur **Exigence**, et écrivez ce que le résultat doit faire ou respecter.
2. Dans la fiche d’un cas de test, choisissez l’exigence qu’il vérifie.

Pour chaque exigence, vous y lisez les cas de test, le dernier résultat, les anomalies, les actions et les réserves.
Elle signale aussi les exigences sans cas de test et les cas de test sans exigence.

**À savoir :**

- Un cas de test jamais exécuté reste **À exécuter**. Dans le **Cycle en V**, son propre statut donne alors le résultat.
- Une exigence abandonnée ne paraît plus. Un cas de test abandonné ne compte pas.
- Le dernier résultat vient de la campagne la plus récente, d’après sa date de fin, sinon sa date de début.
- Une campagne sans date passe après toutes les autres : son résultat peut rester caché. Donnez une date à chaque campagne.
- Votre méthode peut relier les anomalies au cas de test, et non à l’exécution. Une anomalie compte alors dans chaque campagne qui a ce cas.
  La colonne le dit : « Anomalies ouvertes sur ses cas de test (toutes campagnes) ».
- Dans le **Cycle en V**, une anomalie créée depuis un test en échec garde son **Exécution**. Elle compte dans cette campagne seulement, aussi dans le procès-verbal.

## Suivre les livrables

Dans **Tâches**, ouvrez **Livrables**, affichage **À valider et à produire**. Il montre où en est chaque livrable : à produire, à valider,
validé, avec des réserves. Dans le menu **Complet**, et avec certaines méthodes, c’est **Suivi des livrables**, dans **Documents**.
Vous y remettez et validez un livrable sans ouvrir sa fiche.

### Préparer un livrable

1. Cliquez sur **+ Livrable** et donnez-lui un titre.
2. Remplissez **Responsable** (qui le produit), **Échéance** et **Qui valide**.
3. Vérifiez l’**Étape** : c’est son jalon qui attendra ce livrable. Sans choix, le livrable va dans l’étape en cours.
4. Dans **Critères de validation**, écrivez ce que le livrable doit respecter pour être accepté.
5. Cliquez sur **Créer**.

Les critères sont rappelés au moment de valider.

### Lire la liste

En tête, vous voyez les livrables **À valider** et **Validés** et, s’il y en a, ceux **En retard** et les **Réserves à lever**.

La liste commence par les livrables à valider. Viennent ensuite ceux à produire, par échéance, puis les livrables validés et abandonnés.

![Suivi des livrables : un à valider, un en retard, une réserve](images/img-livrables.webp)

- **Montrer** ne garde que les livrables à valider, en retard, ou avec des réserves à lever.
- **Détail** ouvre les critères, les documents et les réserves. Il garde chaque remise, validation et refus, avec date, auteur et commentaire.
- **Exporter…** écrit tous les livrables en PDF ou en Excel.

### Remettre, puis valider

Quand le livrable est prêt, la personne qui le produit clique sur **Remettre**. Il passe à « À valider ».

La personne qui valide a trois réponses :

| Réponse | Ce que vous écrivez | Résultat |
| --- | --- | --- |
| **Valider** | Un commentaire, si vous voulez | Le livrable est « Validé ». |
| **Avec réserves** | Les réserves, une par ligne | Le livrable est « Validé ». Chaque ligne devient une réserve à lever. |
| **Refuser** | Ce qui doit être repris | Le livrable revient « En rédaction ». Il pourra être remis de nouveau. |

Exemple : Camille Martin remet la « Maquette du site ». Nadia Leroy clique sur **Avec réserves** et écrit deux lignes.
La maquette est validée, avec « 2 réserves à lever ».

**À savoir :**

- **Qui valide** dit qui est attendu. Une autre personne peut répondre à sa place : **Détail** garde le nom de celle qui a répondu.
- Une réponse est enregistrée en entier, réserves comprises, ou pas du tout.
- Pour corriger une erreur, changez le statut sur la fiche du livrable.
- Un livrable validé, même avec réserves, compte comme validé dans les prérequis d’un jalon.

### Lever les réserves

Une réserve née d’un livrable a sa propre fiche, reliée au livrable. Vous la retrouvez aussi dans **Recette**.

1. Dans **Détail**, cliquez sur la réserve.
2. Sur sa fiche, cliquez sur **Levée**.

La réserve ne compte plus dans les réserves à lever. Le livrable reste validé.

Si votre méthode n’a pas de type Réserve, chaque ligne crée une action à la place.

### Relier un livrable à son document

Dans **Documents**, **Ajouter** puis **Créer un livrable (note de cadrage…)** crée le document et le relie au livrable du même nom.
Si ce livrable n’existe pas, il est créé.

Quand tous les documents reliés sont terminés, le livrable passe seul à « Validé », même s’il n’a pas été remis.
Voir [Documents et modèles](08-documents-modeles.md).

### Dans une autre méthode

Trois méthodes sont déjà réglées :

- **Méthode par phases** : les livrables, comme ci-dessus.
- **Achat de matériel** : une demande retenue se remet, puis la personne qui a demandé le matériel confirme.
- **Travaux et aménagement** : un lot fini se réceptionne. **Qui réceptionne** et **À vérifier à la réception** sont sur la fiche du lot.

Dans une autre méthode, le livrable peut porter un autre nom : Produit, Exigence, Fonctionnalité…
La liste paraît, mais sans les boutons pour remettre et valider. Pour les avoir, réglez votre propre méthode dans le Studio :

1. Dans le brouillon, ouvrez **Réglages avancés**, onglet **Types d’éléments**.
2. En bas, dépliez **Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)**.
3. Dans le cadre **Remise et validation des livrables**, cochez **Remettre et valider les « Livrables »**.
4. Choisissez les trois statuts : remis et à valider, validé, à reprendre.
5. Choisissez les champs **Qui valide** et **Critères de validation**, puis enregistrez et publiez.

Une méthode sans livrables ne montre pas la rubrique : c’est le cas de la **Méthode simple**.

## Clôturer, archiver, rouvrir

Clôturer enregistre la fin du projet et son bilan. Le projet reste consultable, mais plus rien ne s’y modifie, sauf ses
[suites](24-reserves-visites-suites.md#suites-du-projet) : garanties, contrats et réserves que vous choisissez de garder.

1. Dans la **Fiche projet**, descendez au cadre **Clôture du projet**.
2. Lisez les contrôles, par exemple « Aucune action ne reste ouverte. ». Terminez ou annulez ce qui bloque.
   **Ce qui reste avant la clôture** donne la liste des éléments ouverts : cliquez sur l’un d’eux pour l’ouvrir.
3. Cliquez sur **Clôturer le projet…**. La fenêtre rappelle ce qui est encore ouvert.
   Si une salle ou du matériel est réservé plus tard, cochez la case pour annuler ces réservations avec la clôture.
4. Choisissez la décision et écrivez le **Bilan de clôture**, obligatoire.
5. Cliquez sur **Enregistrer la décision**. Elle reste lisible sous **Décisions de clôture**, avec le bilan.

![Clôturer un projet : ce qui reste ouvert, la décision, le bilan](images/img-cloture.webp)

Toutes les étapes doivent avoir passé leur jalon, et chaque contrôle doit être rempli.
Sinon, la **Méthode par phases** propose seulement **Passage par exception justifiée**. La fenêtre dit pourquoi.
Si votre méthode ne permet pas d’exception, le bouton reste grisé et l’écran dit ce qui manque.

Une fois le projet clôturé, vous avez deux boutons au même endroit :

| Bouton | Ce qu’il fait |
| --- | --- |
| **Rouvrir le projet…** | Le projet redevient modifiable. Vous écrivez le motif, gardé dans l’historique. |
| **Archiver** | Le projet passe des projets clôturés aux projets archivés. |

**À savoir :**

- Dans **Portefeuille**, rubrique **Projets**, les boutons **Actifs**, **Clôturés**, **Archivés** et **Tous** retrouvent ces projets.
- **Sortir des archives** remet le projet parmi les projets clôturés. Rouvrez-le ensuite pour y travailler.
- Les éléments d’un projet clôturé ne paraissent plus dans **Mon travail** ni dans les rappels, sauf les suites que vous avez gardées.
- Dans un [projet partagé](17-equipe.md), seule la personne responsable peut clôturer, rouvrir ou archiver.
- Le menu du tableau [Kanban](19-kanban.md) permet aussi de clôturer et de rouvrir le projet.
- Pour remettre le projet à lire, ou régler combien d’années le garder, voir [Espace de travail et sauvegarde](02-espace-sauvegarde.md).
