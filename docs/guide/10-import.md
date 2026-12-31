# 10. Importer un projet déjà commencé

[Retour au sommaire](README.md)

L’import reprend ce que vous suivez déjà ailleurs : un tableau Excel, un planning, l’export d’un autre outil, des documents.
Vous vérifiez d’abord un aperçu : rien n’est enregistré avant votre accord. Un import peut ensuite s’annuler.

- **Dans un projet** : volet **Documents**, rubrique **Imports** (au besoin sous **Voir … de plus**), bouton **Importer un fichier…**.
- **Avec un nouveau projet** : **Paramètres**, groupe **Services branchés**, puis **Import**.

## Ce que vous pouvez importer

| Vous avez | Format | Ce qui est repris |
|---|---|---|
| Un tableau de suivi, l’export d’un outil | Excel `.xlsx` ou CSV | Un élément par ligne |
| Un tableau Trello | L’export `.json` | Le tableau entier (voir plus bas) |
| Un plan Planner | L’export Excel `.xlsx` | Le tableau entier (voir plus bas) |
| Un planning Microsoft Project | `.xml`, `.mpp` ou `.mpx` | Les tâches, ou les ressources |
| Des contacts | `.vcf` | Un élément par contact |
| Un agenda | `.ics` | Les événements, si aucun ne se répète |
| Une base Access | `.mdb` ou `.accdb` | Une table par import |
| Une base LibreOffice | `.odb` | Une table par import |
| Des documents | Un dossier du poste | Les fichiers, avec leurs versions |

**À savoir :**

- **Fichier invisible dans la fenêtre de choix.** Changez le type de fichier dans cette fenêtre. Pour un `.mpp`, prenez « Tous les fichiers ».
- **Taille.** 10 Mo, 5 000 lignes et 500 colonnes au plus par fichier, sauf pour les documents. Au-delà, découpez-le.
- **Autres tableurs.** Enregistrez un fichier `.xls`, `.xlsm`, `.xlsb` ou `.ods` en `.xlsx` ou en CSV.
- **Base LibreOffice `.odb`.** Project OS lit les tables lui-même, sans LibreOffice. Il ne reprend ni les formulaires, ni les requêtes, ni les macros.
  Fermez la base dans LibreOffice avant de l’importer. Une base protégée par un mot de passe est refusée.
- **CSV refusé ou accents illisibles.** Enregistrez-le de nouveau au format « CSV UTF-8 ».
- **Bouton absent.** La rubrique **Imports** dit pourquoi : projet clôturé ou archivé, ou droit qui vous manque dans un projet partagé.

## Importer un tableau de suivi

La première ligne remplie du tableau donne le nom des colonnes. Chaque ligne suivante donne un élément.

### Choisir le fichier et relier les colonnes

1. Depuis **Paramètres**, choisissez **Projet existant**, ou **Nouveau projet (créé au moment de l’import)** avec son nom et sa **Méthode**.
   Dans la rubrique **Imports**, le projet est déjà choisi.
2. Choisissez le fichier avec **Parcourir…**, puis le **Type d’élément à importer** : actions, risques, décisions…
3. Cliquez sur **Analyser le fichier**. Choisissez ensuite la **Feuille du classeur** Excel ou la table de la base (« Table de la base Access » ou « Table de la base ODB »).
4. Vérifiez la **Donnée de destination** proposée pour chaque colonne. « — Ne pas importer — » laisse la colonne de côté.
5. Reliez les valeurs que la méthode ne connaît pas, par exemple un statut « Suspendue », à une valeur existante.
6. Cliquez sur **Voir l’aperçu**.

![Chaque colonne du tableau reçoit une destination, chaque statut une valeur](images/img-import-colonnes.webp)

**À savoir :**

- Reliez toujours une colonne à **Titre**. Un « * » signale une donnée obligatoire.
- L’**Encodage** et le **Séparateur** d’un CSV sont détectés. Changez-les si les exemples affichés sont illisibles. Une première
  ligne `sep=;`, ajoutée par certains logiciels, est comprise et n’est pas importée.
- « Terminé » dans le fichier est lu « Terminée » si votre méthode l’écrit ainsi.
- Une valeur laissée sans correspondance met ses lignes en erreur. Vous pouvez aussi choisir « Laisser vide ».

### Lire l’aperçu et importer

1. Regardez les totaux : à créer, à mettre à jour, inchangées, ignorées, en erreur.
2. Dans **Afficher**, choisissez « En erreur » et lisez l’explication de chaque ligne.
3. Pour corriger, cliquez sur **Retour aux correspondances**. Si vous corrigez le fichier lui-même, analysez-le de nouveau.
4. Au besoin, changez la **Décision** d’une ligne : **Créer**, **Mettre à jour** ou **Ignorer**.
5. Cliquez sur **Importer N lignes**. Les lignes ignorées ou en erreur ne sont pas importées.
6. Gardez une trace, si vous le voulez, avec **Exporter le compte rendu…**. Cliquez ensuite sur **Ouvrir le projet** ou **Fermer**.

![Compte rendu de l’import : résultat de chaque ligne, motif de l’erreur](images/img-import-bilan.webp)

![Aperçu de l’import : une mise à jour, une erreur, trois créations](images/img-import-apercu.webp)

**À savoir :**

- **Mise à jour.** Une ligne retrouve l’élément par sa référence dans le projet (« A-1 »), puis par son titre.
  Si plusieurs éléments ont ce titre, elle est proposée à **Créer**.
- **Doublons.** Une ligne en double est proposée à **Ignorer**. **Voir les lignes ignorées** les montre toutes.
- **Cases vides.** Une case vide du fichier n’efface pas une valeur déjà saisie.
- **Statuts.** Un changement de statut que la méthode ne permet pas met la ligne en erreur.
- **Changement entre-temps.** Si le projet ou le fichier a changé depuis l’aperçu, l’import est refusé.
  Cliquez sur **Retour aux correspondances**, puis sur **Retour**, et analysez de nouveau le fichier.

### Vérifier les dates

- Écrivez les dates en JJ/MM/AAAA ou en AAAA-MM-JJ, avec l’année sur quatre chiffres et sans l’heure.
- « 1.500 » peut dire mille cinq cents ou un et demi. L’aperçu vous le signale, avec la valeur retenue, sauf si c’est un vrai nombre d’Excel. En cas de doute, écrivez « 1500 » ou « 1,5 ».
- « 10/09/2026 » est toujours lu 10 septembre. Si l’export est américain, mettez ses dates en AAAA-MM-JJ.
- L’aperçu signale les dates qui peuvent se lire des deux façons. Une date impossible, ou écrite autrement, met la ligne en erreur.

### Importer un élément confié à plusieurs personnes

Une case peut nommer plusieurs personnes, par exemple « Camille Martin ; Hugo Bernard ». Un élément n’a qu’un responsable :

- **La première personne** devient responsable. À la mise à jour, le responsable actuel le reste si le fichier le cite encore.
- **Les autres** reçoivent une part égale de la charge. L’aperçu écrit par exemple « charge partagée : Camille Martin 50 %, Hugo Bernard 50 % ».
- **Un partage réglé à la main** reste, si le fichier cite les mêmes personnes sans donner leur part.

Les parts se lisent et se changent dans **Affectations des éléments** (voir le [chapitre 6](06-risques-budget.md)).

**À savoir :**

- Séparez les noms par un point-virgule ou un retour à la ligne : c’est le plus sûr. Une virgule est comprise entre deux noms complets.
- « Martin, Camille » reste une seule personne. Quand la lecture n’est pas sûre, l’aperçu prévient : lisez l’avertissement avant d’importer.
- Pour un élément sans charge, comme un risque, seule la première personne est reprise. L’aperçu nomme les autres.
- Si votre méthode a un champ « Plusieurs personnes », reliez-lui la colonne : il garde tous les noms.
- La liste **Mon travail** montre l’élément au responsable seulement.

### Retrouver d’où vient un élément

Ouvrez la fiche d’un élément créé par l’import. À droite, sous l’historique, le cadre **Provenance** donne le fichier et la ligne.

Le projet donne ses propres références, par exemple « A-1 ». Celle du fichier est gardée dans la provenance.
Un exemplaire du fichier est gardé dans l’Espace de travail.

## Reprendre un tableau Planner ou Trello

Le tableau arrive entier : colonnes, cartes, étiquettes, cases à cocher, personnes, dates et, pour Trello, commentaires.
Un compte gratuit suffit. Rien n’est modifié dans Trello ni dans Planner.

### Obtenir le fichier

- **Trello** : menu du tableau, « Imprimer, exporter et partager », puis « Exporter en JSON ».
- **Planner** : menu « … » du plan, puis « Exporter le plan vers Excel ».

### Reprendre le tableau

1. Ouvrez **Paramètres**, groupe **Services branchés**, puis **Import**, ou la rubrique **Imports** d’un projet. Cliquez sur **Reprendre un tableau Planner ou Trello…**.
2. Choisissez le fichier avec **Parcourir…**. Depuis **Paramètres**, choisissez aussi un nouveau projet ou un projet existant.
3. Cliquez sur **Lire le tableau**. Un bilan dit ce qui sera créé. Rien n’est encore enregistré.
4. Vérifiez le statut proposé pour chaque colonne (Trello) ou pour chaque avancement (Planner). Changez-le au besoin.
5. Ouvrez la liste des personnes si le bilan signale un nom à vérifier : est-ce quelqu’un que vous avez déjà ?
6. Cliquez sur **Reprendre N cartes**, puis sur **Ouvrir le tableau**.

**À savoir :**

- **Dates de Planner.** « 02/05/2027 » peut dire 2 mai ou 5 février. Le bilan montre comment il lit un exemple : changez **Ordre des dates dans le fichier** si c’est l’inverse.
- **Cartes archivées de Trello.** Elles ne sont reprises que si vous cochez la case. Elles vont alors dans les archives du tableau.
  Dans un projet partagé, ce choix demande le droit **Suppression**.
- **Rien ne se perd en silence.** Ce qui n’a pas de place dans une fiche est écrit dans un commentaire « Repris de Trello » ou « Repris de Planner » :
  deuxième responsable, adresse d’une pièce jointe, champ personnalisé.
- **Ce que le fichier ne contient pas.** Planner n’exporte ni les commentaires, ni les pièces jointes, ni quelles cases sont cochées quand elles ne le sont pas toutes.
  Trello n’exporte que ses 1 000 dernières actions : des commentaires anciens peuvent manquer, et le bilan le dit.
- **Projet qui a déjà des tâches.** Une étiquette au nom du tableau garde les cartes reprises à part, dans leur propre tableau.
- **Seconde reprise.** Un nouvel export du même tableau n’ajoute que les cartes nouvelles. Les cartes déjà reprises ne changent pas.
- **Taille.** 10 Mo et 2 000 cartes au plus en une fois.

La reprise s’annule comme un import (voir plus bas). Le tableau et ses étiquettes partent aussi, sauf ce qui sert encore ailleurs.

## Importer des décisions déjà prises

Une décision peut avoir, dans votre fichier, un statut qui dit qu’elle est prise.
L’aperçu la marque alors « Décision importée comme prise ».

Avant d’importer, cochez la case qui confirme ces décisions. Votre confirmation est gardée, à votre nom.

## Annuler un import

Chaque import forme un lot, qui s’annule en entier.

1. Ouvrez le volet **Documents**, rubrique **Imports**, au besoin sous **Voir … de plus**. Chaque lot y figure avec sa date et son auteur.
2. Cliquez sur **Voir le détail** pour relire ce qui a été importé.
3. Cliquez sur **Annuler ce lot…**, donnez le motif, puis cliquez sur **Annuler le lot**.

Ce que fait l’annulation :

- Les éléments créés vont dans **Éléments supprimés**, volet **Fiche projet**, au besoin sous **Voir … de plus**. Les liens créés sont retirés.
- Ce que vous avez ajouté depuis sur ces éléments créés part avec eux : commentaires, pièces jointes, temps passé, listes à cocher, liens. La fenêtre
  le dit avant. Restaurer un élément rend tout cela, sauf les liens créés par l’import.
- Un sous-élément que vous avez ajouté sous l’un d’eux reste, sans son élément parent.
- Les éléments mis à jour retrouvent leur titre, leurs champs, leur étape, leurs dates imposées et le partage de leur charge.
- Un avancement, une date imposée ou un lien que quelqu’un a changé depuis l’import reste tel quel.
- Un projet créé par l’import reste. Vous pouvez le supprimer à part (voir le [chapitre 4](04-projets-vues.md)).

L’annulation est refusée dans ces cas :

- un élément ou un document du lot a été modifié ou supprimé depuis l’import ;
- l’import a changé le statut d’un élément déjà présent : changez alors ce statut dans la fiche ;
- le projet est clôturé ou archivé.

**Pourquoi ce lot ne peut-il plus être annulé ?** nomme les éléments en cause.
Avant une grosse mise à jour, faites une sauvegarde (voir le [chapitre 2](02-espace-sauvegarde.md)).

## Refaire le même import chaque mois

Dans un projet existant, vous enregistrez vos correspondances pour les retrouver au prochain export.

1. À l’étape Correspondances, tapez un **Nom de la correspondance**, puis cliquez sur **Enregistrer sous…**.
2. Le mois suivant, choisissez-la dans **Correspondance enregistrée**, puis cliquez sur **Appliquer…**.

**À savoir :**

- **Colonnes.** Elles sont reconnues par leur nom, dans n’importe quel ordre. Une colonne absente ou nouvelle est signalée.
- **Classeur.** L’onglet est retrouvé par son nom. S’il a changé de nom, l’onglet ouvert est lu à sa place, et l’écran le dit.
- **Numéros de lignes.** Si votre fichier donne un numéro fixe à chaque ligne, reliez cette colonne à **Clé externe**.
  L’élément est alors retrouvé même si son titre change.
- **Portée.** La correspondance sert pour ce projet et ce type d’élément. Elle garde aussi les valeurs reliées, l’onglet lu et, pour un
  fichier texte, son encodage et son séparateur.
- **Changer ou retirer.** Enregistrez sous le même nom pour la remplacer. **Supprimer** la retire.
- **Pas de total.** Une ligne du fichier donne un élément : plusieurs lignes ne s’additionnent pas.

## Importer l’export d’un autre outil

Un profil relie d’un coup les colonnes et les statuts d’un outil connu.

1. Dans l’outil, exportez la liste, puis analysez le fichier dans l’import.
2. Choisissez le **Profil d’outil**, puis cliquez sur **Appliquer le profil**.
3. Corrigez les destinations si besoin et vérifiez l’aperçu : les noms de colonnes varient selon la version de l’outil.

| Outil | Export à faire | Colonne à garder |
|---|---|---|
| Jira (Cloud ou Data Center) | Tickets | « Issue key » ou « Clé de ticket » |
| Microsoft Project ou Project Server | Tâches, en CSV ou Excel | « Unique ID » ou « Identifiant unique » |
| Smartsheet | Feuille, en CSV ou Excel | « Row ID » ou « ID de ligne » |
| Asana | Projet, en CSV | « Task ID » ou « ID de la tâche » |
| monday.com | Tableau, en Excel | « ID » ou « Item ID » |
| Redmine | Demandes, en CSV | « # » |
| OpenProject | Lots de travaux, en CSV | « ID » |
| GitLab auto-hébergé | Tickets d’un projet, en CSV | « URL » |
| Azure DevOps Server | Requête, en CSV | « ID » |
| GLPI 9.5, 10 et 11 | Recherche de tickets, en CSV | « ID » |

La colonne à garder permet de retrouver un ticket à l’import suivant, même s’il a changé de titre. Reprenez alors le même profil.
Sans elle, l’élément est cherché par sa référence, puis par son titre.

**À savoir :**

- **Autre outil.** Si le vôtre n’est pas dans la liste, exportez en CSV ou en Excel, puis reliez les colonnes à la main.
- **Statuts.** Un statut sans équivalent dans votre méthode, ou renommé dans l’outil, reste à relier à la main.
- **Langue.** Redmine, OpenProject et GLPI sont reconnus en français et en anglais, GitLab en anglais.
- **Autres colonnes.** Une colonne non reconnue est listée. Donnez-lui une destination pour l’importer.
- **GLPI.** Les personnes, les groupes et les textes libres ne sont pas repris d’office. Gardez toujours le même format de nombre.
- **GitLab.** Si le projet change d’adresse, ses tickets sont retrouvés par leur titre seulement.
- **Référence.** Pour retrouver un élément par sa référence, ajoutez à l’export une colonne nommée « Référence Project OS ».
- **Numéro en double.** Il est signalé dans l’aperçu, et les lignes ne sont pas fusionnées.

Rien n’est renvoyé à l’outil. Pour un échange suivi, voyez le [chapitre 12](12-connecteurs-assistants.md).

## Importer un planning Microsoft Project

L’import reprend les tâches avec leur hiérarchie, leurs liens, leur avancement et leurs dates imposées.

1. Dans Microsoft Project, enregistrez de préférence le planning avec le type « Format XML » : c’est le plus complet.
2. Dans l’import, choisissez ce fichier et le type d’élément, par exemple les actions. Cliquez sur **Analyser le fichier**.
3. Vérifiez que **Table du fichier de planification** est sur « Tâches ».
4. Choisissez le profil **Microsoft Project** et cliquez sur **Appliquer le profil** : noms, dates et responsables sont reliés.
5. Laissez cochées les trois cases décrites plus bas, sauf besoin contraire.
6. Cliquez sur **Voir l’aperçu**, vérifiez-le, puis importez.

| Ce que donne le fichier | `.xml` | `.mpp` | `.mpx` |
|---|---|---|---|
| Tâches, dates et hiérarchie | Oui | Oui | Oui |
| Liens entre les tâches | Oui | Oui | Avec les colonnes « N° » et « Prédécesseurs » |
| Avancement et référence | Oui | Non | Selon les colonnes du fichier |
| Contraintes et dates limites | Oui | Non | Non |
| Jalons | Oui | Oui | Avec la colonne « Jalon » |
| Tâches désactivées | Oui | Oui | Non |
| Personnes affectées, avec leur part | Oui | Oui | Avec la colonne des ressources |
| Tâches interrompues, signalées | Oui | Oui | Non |

**À savoir :**

- Une tâche confiée à plusieurs personnes garde un responsable : la première. Les autres reçoivent leur part du travail prévu dans le fichier.
- Le matériel et les coûts affectés à une tâche ne sont pas repris comme des personnes. L’aperçu le dit.
- Pour importer les ressources au lieu des tâches, choisissez « Ressources » dans **Table du fichier de planification**.
- Les calendriers, les coûts, les champs personnalisés et les sous-projets ne sont pas repris.
- Un `.mpp` protégé par un mot de passe est refusé. S’il ne peut pas être lu, enregistrez-le en XML.

### Garder la hiérarchie

La case **Garder la hiérarchie** range chaque tâche sous sa tâche parente, sur 10 niveaux au plus.
L’aperçu l’annonce : « sous la ligne 4 ». Sans cette case, toutes les tâches sont au même niveau.

- Si la tâche parente n’est pas importée, la tâche va sous la parente importée la plus proche.
- Une tâche déjà présente dans le projet garde sa place.

### Reprendre l’avancement, les dates imposées et la référence

La case **Reprendre l’avancement, les dates imposées et la référence** reprend trois choses :

- **L’avancement** : pourcentage achevé, début réel et fin réelle. S’il n’est pas repris, l’aperçu dit pourquoi.
- **Les dates imposées** : la contrainte et la date limite de chaque tâche, dans le cadre **Dates imposées** de la fiche.
- **La référence** : les dates prévues au départ, gardées dans le fichier. Elles deviennent une nouvelle référence du planning.

L’aperçu montre chaque changement, par exemple « Finir au plus tard le 24/10/2025, date limite le 31/10/2025 ».

**À savoir :**

- « Ne pas commencer avant le » n’est pas repris si sa date est le début de la tâche. Microsoft Project pose cette contrainte tout seul.
- Une tâche qui a des sous-éléments reprend la date limite, mais pas la contrainte. Son avancement est calculé.
- Au réimport, les dates imposées du fichier remplacent les vôtres. Si le fichier n’en a pas, les vôtres restent.
- **Exporter vers MS Project…**, dans le Gantt, écrit aussi les contraintes et les dates limites.

Leur effet sur le planning est expliqué au [chapitre 20](20-planning-calendrier.md).

### Choisir le type des jalons

Si le planning contient des jalons, le champ **Type des jalons** paraît sous les cases. Un jalon tient sur une seule date, sans durée.

- Le type « jalon » de votre méthode est proposé, par exemple « Mise en production ». Dans l’aperçu, chaque jalon porte le nom de son type.
- **Comme les autres tâches** les reprend en tâches d’un jour. La suite commence alors un jour plus tard, et la fin du planning peut reculer.
- Une méthode sans jalon ne propose que ce second choix. Pour en ajouter un, voyez le [chapitre 3](03-methodes-studio.md).
- Un jalon de démarrage tombe le matin dans Microsoft Project, le soir dans Project OS. Le lien qui le suit reçoit un jour de moins : les dates ne changent pas.

### Vérifier ce qui change dans l’aperçu

Project OS compte des demi-journées. Une tâche qui commence après midi, ou qui finit à midi, garde sa place.
L’aperçu prévient quand une tâche du fichier ne tombe pas juste :

| Dans le fichier | Dans Project OS |
|---|---|
| Une tâche de 2 heures | Elle occupe une demi-journée. |
| Deux tâches qui se suivent dans la même matinée | La seconde sera repoussée à l’après-midi par **Recalculer le planning…**. |
| Une tâche marquée « Jalon » qui a une durée | Elle est reprise comme une tâche. |
| Une tâche interrompue puis reprise | Elle est reprise d’un seul tenant, du premier au dernier jour. L’aperçu donne les jours d’arrêt, si le fichier les contient. |
| Une tâche désactivée | Elle n’est pas importée. Choisissez **Créer** sur sa ligne pour la reprendre. |

### Recréer les liens entre les tâches

La case **Recréer les liens entre les tâches** reprend les quatre types de lien, avec leur décalage en jours de travail.
Dans l’aperçu, **Voir le détail des liens ignorés ou ajustés** explique chaque cas.

| Lien du fichier | Ce que fait l’import |
|---|---|
| Vers une tâche absente ou non importée | Ignoré |
| En double, vers la tâche elle-même ou en dépendance circulaire | Ignoré |
| Déjà présent, avec un autre type ou un autre décalage | Ignoré : le lien du projet ne change pas |
| Décalage en heures ou en fraction de jour | Arrondi au jour le plus proche |
| Après un jalon qui tombe en cours de journée | Un jour de moins, pour garder les dates |
| Décalage en pourcentage, en temps écoulé ou de plus de 365 jours | Créé sans décalage |

### Importer de nouveau le même planning

Gardez le même nom de fichier : chaque tâche est retrouvée, même renommée, et rien n’est créé en double.

- **Liens.** Les liens manquants sont ajoutés, même ceux que vous aviez retirés. Décochez la case des liens pour l’éviter.
- **Liens retirés du fichier.** Ils restent dans le projet : retirez-les à la main.
- **Liens seuls.** Si seuls des liens manquent, le bouton devient **Créer N liens**.
- **Tâches de même nom.** Deux tâches « Recette » restent deux tâches distinctes.
- **Autre planning, même nom de fichier.** L’aperçu le signale, et les tâches sont alors cherchées par leur titre.

## Importer des documents existants

Vous reprenez d’un coup les fichiers d’un dossier de votre poste.

1. Dans le volet **Documents**, rubrique **Imports** (au besoin sous **Voir … de plus**), cliquez sur **Importer des documents…**.
2. Choisissez le **Dossier** avec **Parcourir…** : ses fichiers s’affichent. Si vous tapez son chemin, cliquez sur **Lister les fichiers**.
3. Choisissez le **Type de document**, si la méthode en a plusieurs.
4. Cochez les fichiers à reprendre. Chaque document prend le nom de son fichier : changez-le ensuite dans sa fiche, si besoin.
5. Cliquez sur **Importer N documents**, puis sur **Voir les documents**.

**À savoir :**

- Le bouton n’apparaît que si la méthode du projet a un type de document.
- Les sous-dossiers ne sont pas parcourus. Les fichiers temporaires, cachés ou vides sont écartés.
- Un fichier dont le titre existe déjà dans le projet n’est pas coché.
- Après une annulation, les documents sont dans **Éléments supprimés**, volet **Fiche projet**. Vous pouvez les restaurer.

### Réunir les versions d’un même document

Les fichiers `Compte rendu v1.docx`, `Compte rendu v2.docx` et `Compte rendu final.docx` deviennent un seul document.
Ils sont proposés ensemble sous **Versions d’un même document**.

1. Vérifiez l’ordre. Le premier fichier coché crée le document, les autres s’y ajoutent comme versions.
2. Changez l’ordre avec **Monter** et **Descendre**.
3. Avec **Séparer**, faites d’un fichier un document à part. **Rétablir les groupes proposés** revient à la proposition.

**À savoir :**

- **Fins de nom reconnues.** `v1`, `ver 2`, `version 3`, `v1.2`, `final`, `définitif` ou `VF`, avec ou sans parenthèses.
- **Même nom, même extension.** Un `.docx` et un `.pdf` restent deux documents.
- **Ordre douteux.** Un fichier plus ancien que la version précédente est signalé.
- **Titre déjà pris.** Si vous cochez ces fichiers, un nouveau document est créé. L’ancien ne change pas.
- **Fichier en erreur.** Les versions suivantes du même document ne sont pas importées.
- **Fichiers `.doc`.** Le fichier d’origine est gardé avec sa conversion (voir le [chapitre 8](08-documents-modeles.md)).
