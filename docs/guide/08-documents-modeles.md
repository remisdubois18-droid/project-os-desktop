# 8. Documents et modèles

[Retour au sommaire](README.md)


> Les méthodes fournies ont un type « Document » depuis leurs versions **1.6.0** (méthode simple), **1.3.0** (méthode par
> étapes) et **1.1.0** (méthode vierge) : un projet créé avec ces versions a la rubrique **Documents**, sans rien configurer.
> Un projet créé **avant** garde sa version, ses données et l’absence de cet onglet jusqu’à ce que vous examiniez puis
> confirmiez le changement de version dans **Fiche projet**, **Version de la méthode** (« Examiner le passage à la version 1.6.0 ») : rien
> ne change tout seul, et ce changement n’enlève aucune donnée du projet.

Le type « Document » des méthodes fournies a trois champs facultatifs (rédacteur, échéance, description), deux sections repliées
pour le procès-verbal de mise en production et le dossier d’exploitation dans les versions récentes, et **deux états**,
« En cours » et « Terminé » : aucun cycle de validation n’est imposé. Vous pouvez en construire un autre dans votre propre
méthode (rubrique **Méthodes** (partie **Studio**)).

## Écrire une page

Dans la rubrique **Documents** du projet, **Écrire une page** ouvre une page neuve dans Project OS. Donnez-lui un titre et un
point de départ : page vide, note, mode d’emploi, comparaison ou liste de contrôle. La page est un vrai fichier Word (.docx),
rangé avec les autres documents : elle s’ouvre sans Project OS.

- **Ajouter un bloc.** Tapez « / » au début d’une ligne vide, puis quelques lettres : titre, liste, case à cocher, citation,
  encadré, code, tableau, image, trait ou saut de page. Le bouton **Insérer** donne la même liste.
- **Aller plus vite.** Au début d’une ligne, « # » puis une espace fait un titre (« ## » et « ### » pour les suivants), « - »
  une liste, « 1. » une liste numérotée, « [] » une case à cocher et « > » une citation.
- **Mettre en forme.** Gras, italique, souligné, barré et lien se trouvent au-dessus de la page.
- **Couleur et alignement.** **Couleur** change la couleur des mots choisis ou les surligne ; **Sans couleur** l’enlève. Le bouton
  suivant place le texte à gauche, au centre, à droite, ou le justifie. Un titre s’aligne mais ne se colore pas.
- **Image.** **Insérer**, puis **Image**, ajoute une photo ou une capture (PNG ou JPEG). Vous pouvez aussi la coller ou la déposer
  dans la page. Sous l’image, écrivez ce qu’elle montre, puis choisissez sa taille et sa place. Une grande photo est réduite, et les
  informations cachées du fichier (lieu, appareil) sont retirées.
- **Déplacer, dupliquer, supprimer.** Passez sur un bloc : une poignée apparaît à gauche. Glissez-la pour déplacer le bloc,
  ou cliquez dessus pour voir les gestes. Alt et les flèches haut ou bas déplacent aussi le bloc.
- **Tableau.** Écrivez dans les cases. Entrée passe à la ligne du dessous, et en ajoute une à la fin. Les lignes et les colonnes
  s’ajoutent sous le tableau.
- **Plan.** Les titres de la page sont listés à gauche ; un clic y mène.
- **Annuler** et **Rétablir** valent pour toute la page, tableaux compris.
- **Coller.** Un texte venu d’ailleurs est collé sans sa mise en forme ; ses listes, ses cases (« ☐ », « ☑ », « ☒ ») et ses tableaux
  sont reconnus.
- **Copier un passage verrouillé.** Son texte entier est copié. Dans un tableau, les cellules restent séparées. Collé dans une autre page, il
  arrive en texte simple, et l’écran le dit.

**Enregistrer comme version N** garde la page. Les versions d’avant ne changent pas. Une image dans une ligne de
texte, flottante ou rognée se change dans l’éditeur du poste.

**Ctrl + S** enregistre une version et vous laisse écrire. Une fois tout enregistré, **Terminer** montre la page en lecture.

**Si l’application s’arrête pendant que vous écrivez.** Votre texte est gardé toutes les cinq secondes environ, dans
l’Espace de travail protégé. À la réouverture, un message cite le document. Ouvrez-le, puis choisissez **Reprendre ce
texte** ou **Supprimer…**. Le texte repris n’est pas encore enregistré : relisez-le, puis enregistrez une version. Vous
seul le voyez. Un document lourd, avec beaucoup d’images, est gardé toutes les vingt secondes. Il en va de même pour une
présentation, un classeur, un tableau blanc ou un schéma.

## Ajouter un document

Dans la rubrique **Documents** du projet, **Ajouter un document…** range un fichier que vous avez déjà (PDF, image, Word,
Excel, PowerPoint, texte…) :

1. Désignez le fichier (champ ou **Parcourir…**). Le titre est proposé d’après le nom du fichier ; vous pouvez le changer
   (500 signes au plus). Si la méthode a plusieurs types de document, choisissez le type.
2. **Ajouter**. Le fichier est **copié dans l’Espace de travail** ; l’original n’est pas modifié. Le document devient la version 1 ;
   il est sélectionné dans la liste et **Voir** l’affiche dans l’application.

- **Chemin tapé ou collé.** Un fichier choisi par **Parcourir…** est ajouté directement. Un chemin tapé ou collé dans le
  champ, hors de l’Espace de travail, fait d’abord apparaître une fenêtre du système « Autoriser Project OS à lire ce fichier ? »
  avec le chemin complet : **Autoriser** l’ajoute, **Annuler** (choix proposé par défaut) ne lit rien. La même fenêtre
  apparaît partout où un chemin hors de l’Espace de travail est tapé (sauvegarde, export, import, extension…), une fois par
  emplacement et par session.
- Un **lien** (raccourci symbolique vers un autre fichier) n’est pas ajouté : l’écran le dit, choisissez le fichier
  lui-même.
- Un **programme ou un script** (`.exe`, `.bat`, `.lnk`, `.js`…) n’est ni ajouté ni ouvert par l’application, même sous un nom trompeur (`facture.pdf.exe`) : pour le consulter, retrouvez-le dans son dossier.
- Il n’y a pas de limite de taille d’un document ; au-delà de ce que l’outil de lecture sait lire, le fichier est gardé en
  entier mais son texte n’est pas cherchable (la note de version le dit).
- Les **anciens formats** (`.doc`, `.dot`, `.xls`, `.xlt`, `.xlsb`, `.ppt`, `.pot`, `.pps`) sont **convertis par LibreOffice**
  (ou, sous Windows sans LibreOffice, par Word, Excel ou PowerPoint du poste) avant d’être rangés (en `.docx`, `.xlsx`,
  `.pptx`) ; sans convertisseur, l’ajout est refusé avec une explication et rien n’est créé. Project OS
  n’installe pas LibreOffice : avec Word, Excel et PowerPoint sur le poste, vous n’en avez pas besoin.
- **Le fichier d’origine est gardé** (`.doc`, `.xls`, `.ppt`…) : la ligne de la version le dit (« Fichier d’origine
  gardé : « cadrage.doc » ») et, dans son menu « … », **Exporter l’original (.doc)…** le réécrit à l’identique, à l’octet, à l’emplacement
  choisi (jamais dans l’Espace de travail ; l’extension doit rester celle de l’original). C’est vrai pour la version 1 comme pour
  une version importée ensuite par **Importer une version…** (menu « … » en haut du document). Si le fichier gardé a été altéré sur le disque, l’export
  est refusé et rien n’est écrit. Une version ajoutée avant cette fonction n’a pas d’original gardé.
- Un fichier **programme ou script** (`.exe`, `.bat`, `.cmd`, `.ps1`, `.js`, `.lnk`, `.sh`, `.app`…) est **refusé à l’ajout**,
  par la fenêtre comme par l’assistant « Importer des documents… » et par l’interface de programmation : l’ouvrir le
  lancerait. Il n’est jamais ouvert non plus par l’application.
- Un fichier absent, un dossier ou un projet archivé donnent un message clair ; la fenêtre reste ouverte avec votre saisie
  et rien n’est créé. Un double clic ne crée qu’un document.
- L’assistant **Importer des documents…** de la rubrique **Imports** est lui aussi disponible pour les méthodes fournies (il
  range un dossier entier, sans formulaire de valeurs).
- Pour voir un fichier Word, Excel ou PowerPoint dans l’application, il faut un convertisseur sur le poste : LibreOffice
  s’il est installé, sinon (sous Windows) Word, Excel et PowerPoint du poste, utilisés sans fenêtre et en lecture seule. Un PDF ou une image s’affichent sans eux. Les dessins (`.odg`, Visio, Publisher) demandent LibreOffice. Sans
  convertisseur, ouvrez le fichier dans l’éditeur de votre poste.

## Essayer avec le modèle d’exemple

Tant qu’aucun modèle n’est publié pour la méthode du projet, la rubrique **Documents** propose **Ajouter le modèle d’exemple**
(en une simple ligne dès que le projet a des documents).
Il ajoute à l’Espace de travail une copie du « Tableau de suivi » (modèle générique), le relie aux données du projet, le publie, puis
ouvre **Générer un document** avec ce modèle : vous obtenez un Word qui liste les actions du projet avec leur
responsable, leur échéance et leur statut (une ligne « Aucun élément » s’il n’y a pas d’action).

- Le modèle se retrouve dans **Modèles de documents**, sous le nom « Tableau de suivi (exemple) » ; il n’est jamais ajouté
  deux fois (si une étape échoue, relancez : l’ajout reprend là où il s’est arrêté ; le modèle déjà ajouté reste visible).
- Il n’est pas proposé pour la **méthode vierge** (son action n’a pas de champ « responsable » à relier) : l’onglet le dit.
- C’est un exemple : pour vos propres modèles, voir « Importer un modèle » et « Relier le modèle aux données » plus bas.

## Importer un modèle

1. Préparez un fichier dans votre traitement de texte, avec des **champs à remplir** entre doubles accolades, par
   exemple `Projet : {{projet}}`. Le nom d’un champ est fait de lettres, **accentuées ou non**, de chiffres et de « _ »
   (`{{échéance}}` convient) ; pas d’espace ni de tiret. « Échéance » et « echeance » sont deux champs différents.
2. Menu **Modèles de documents**, **Ajouter un modèle…**, **Importer un modèle…**, **Parcourir…**. Formats acceptés : Word, Excel, PowerPoint
   et LibreOffice (la liste exacte s’affiche dans le dialogue).
3. Choisissez la **Méthode** et le **Type de document**, ou importez le modèle **sans méthode** : le choix de la
   méthode est facultatif et peut se faire plus tard.
4. La case **Retirer les métadonnées identifiantes** est cochée par défaut ; l’application montre ce qui sera retiré.
   **Cela ne rend pas le modèle anonyme** : relisez le contenu visible (texte, noms, logos, images) avant de le
   partager.
5. Si le fichier contient du **contenu actif** (macros, modèle attaché externe, objets incorporés), il est signalé ;
   l’import demande une confirmation explicite. Project OS **n’exécute jamais les macros**.

### Montrer une partie seulement dans certains cas

Dans un modèle Word ou LibreOffice (`.odt`), écrivez une condition seule sur sa ligne, avant et après la partie :

```text
{{si budget}}
Le budget prévu est de {{budget}}.
{{sinon}}
Le budget reste à chiffrer.
{{fin si}}
```

- `{{si budget}}` : la donnée a une valeur (et n’est pas « Non »), ou la liste a au moins une ligne.
- `{{si pas budget}}` : l’inverse. `{{si statut = Validée}}` et `{{si statut ≠ Validée}}` : comparaison avec un texte, sans tenir
  compte des accents ni des majuscules.
- Si une liste ne sert que dans une condition, donnez une de ses colonnes : `{{si risques.titre}}`.
- `{{sinon}}` est facultatif. Une partie peut en contenir une autre.
- Pour des lignes de tableau, mettez chaque condition seule dans sa propre ligne du tableau.
- Une ligne de condition ne porte ni image, ni saut de page, ni note. Dans LibreOffice, elle ne se place pas dans une liste à puces.

La donnée de la condition se relie comme un autre champ. Après la création du document, le compte rendu dit quelles parties ne sont pas
montrées. Une condition mal écrite est signalée à l’import et empêche la publication. Les classeurs, les présentations et les fichiers
`.rtf` n’ont pas de conditions.

## Modèle de compte rendu de réunion

Le compte rendu **publié** d’une réunion peut être rempli dans un modèle de l’organisation (par exemple « CR du service »).
C’est un modèle **sans méthode** : il ne lit que la réunion et sa version publiée, **jamais un élément du projet**.

1. Menu **Modèles de documents**, **Ajouter un modèle…**, partie **Compte rendu de réunion**, **Importer un modèle de compte rendu…** :
   fichier Word (`.docx`) ou ODT (`.odt`) avec des champs `{{nom}}`. Les variantes à macros (`.docm`…) et les autres formats
   sont refusés pour cet usage. **Ajouter le modèle neutre de compte rendu** donne un modèle prêt à adapter. Les modèles de compte rendu figurent dans la
   liste unique des modèles, marqués **Compte rendu**.
2. Sur la fiche du modèle, **Utiliser comme modèle de compte rendu de réunion** (le modèle neutre est déjà reconnu). Dans
   **Réunion d’exemple**, choisissez une réunion : ses champs et chaque section de son compte rendu s’ajoutent aux données à choisir. Puis
   reliez chaque champ à une donnée de la liste : référence, objet, date, statut et type de la réunion, champs de la
   réunion (hors champs de type référence), participants, sections, version, date de publication, auteur et motif de la
   version publiée, nom et code du projet. Toute autre donnée est refusée à la publication, et ces données sont refusées
   dans les autres modèles.
3. **Aperçu** : choisissez une réunion dont le compte rendu est publié ; le texte montre la dernière version publiée.
4. **Publier la version** : c’est la dernière version **publiée** du modèle qui sert à l’export, jamais un brouillon.

Le modèle est reconnu comme modèle de compte rendu **d’après ses correspondances** (rien n’est stocké de plus). Pour l’exporter,
voir le chapitre 9, « Exporter un compte rendu publié ».

## Relier le modèle aux données

Pour chaque champ à remplir, choisissez la **Donnée** correspondante (par exemple « Projet — Nom ») ; une liste
d’éléments peut alimenter un tableau. **Enregistrer les liens**. L’**aperçu** peut utiliser les données d’un projet
réel. **Publier la version 1** rend cette version utilisable pour générer des documents ; ses liens avec les données
ne changent plus, et toute évolution crée une nouvelle version.

**Relier automatiquement les champs de même nom** (brouillon seulement) propose un lien pour chaque champ qui porte le
nom d’une donnée, sans tenir compte des accents ni de la casse : `{{redacteur}}`, `{{Rédacteur}}` ou `{{REDACTEUR}}`
sont reliés au champ « Rédacteur » du document. C’est une **proposition** : un résumé dit ce qui a été relié et ce
qu’il reste à relier vous-même, la mention « Modifications non enregistrées » apparaît, et rien n’est enregistré avant
**Enregistrer les liens**. Un lien déjà choisi n’est jamais remplacé. Deux limites : quand **plusieurs données** portent
le même nom (par exemple « Description » du projet et du document), rien n’est relié et le résumé donne les choix ; les
**listes** et les noms écrits dans un autre alphabet (cyrillique, grec, chinois…) ou avec des lettres comme `ß`, `ø` ou
`ł` se relient à la main.

Le panneau **Champs du document** montre, pour le type de document de la méthode, chaque champ avec son type, s’il est
**obligatoire**, ses **valeurs permises** et s’il est utilisé par le modèle ; une ligne sous chaque champ relié rappelle
son contrôle. Il **ne règle rien** : « Régler ces champs dans Méthodes » ouvre la rubrique Méthodes (si des liens ne sont pas
enregistrés, une confirmation demande d’abord si vous voulez quitter), et le panneau dit la marche à suivre — pour une
méthode de votre Espace de travail : créer une nouvelle version, modifier le type, la publier et passer les projets à cette
version ; pour une méthode fournie avec l’application : la copier (la copie reçoit un autre nom), modifier la copie, la
publier, passer les projets à la copie, puis copier les modèles vers la copie (leurs liens ne sont pas repris : « Relier
automatiquement » aide). Le panneau nomme la méthode et sa version : celle validée à la publication pour un modèle
publié, la dernière version publiée de la méthode pour un brouillon ; un projet resté sur une version plus ancienne suit
les réglages de sa propre version.

![Modèle et correspondances](images/d01-modele-correspondances.webp)

Si une nouvelle version de la méthode renomme ou supprime un champ utilisé, l’impact est affiché **avant la
publication** de la méthode et dans l’écran de changement de version.

## Récupérer, renommer et corriger un modèle

- **Récupérer le fichier…**, sur la ligne de chaque version : une copie du fichier est écrite à l’endroit que vous
  choisissez (jamais dans l’Espace de travail ; un fichier existant n’est remplacé qu’après votre confirmation). Modifiez-la dans
  votre logiciel, puis importez-la : **Nouvelle version** pour un modèle publié, **Remplacer le fichier** pour un brouillon.
  **Consulter** ouvre le fichier conservé : pour un brouillon, ne l’enregistrez pas là, il deviendrait inutilisable.
- **Renommer…** change le nom et la description du modèle ; le nouveau nom apparaît aussi sur les documents déjà générés.
- **Remplacer le fichier…** (brouillon à une seule version) : le modèle est **recréé** avec le fichier corrigé — même
  nom, même description, même méthode, métadonnées identifiantes retirées comme à tout import — les liens des champs
  conservés (même nom, même nature) sont repris, puis l’ancien brouillon est abandonné. Le modèle recréé a un **autre
  identifiant interne** et son origine devient « Importé » ; si l’opération s’interrompt après l’import, les deux
  modèles restent (rien n’est perdu) et l’écran le dit. Un fichier à macros s’accepte comme à l’import (même
  avertissement, même case). Pour un brouillon de la version 2 ou plus : **Abandonner le brouillon**, puis importez la
  version corrigée (**Nouvelle version**).

## Bibliothèque générique

**Modèles de documents**, bouton **Ajouter un modèle…**, partie **Partir d’un exemple fourni** : dix modèles neutres, sans
appartenance. **Aperçu**, puis **Ajouter à mes modèles** : la copie rejoint vos modèles, dans le champ **Afficher**
de la liste à « Tous les modèles » ou « Sans méthode » (badge « Bibliothèque générique » qui rappelle son
origine), sans méthode ; vous pouvez ensuite lui **Choisir la méthode**, la
**Retirer**, l’**Archiver** et la **Restaurer**. Rien n’est retiré automatiquement.

Sept de ces dix modèles sont des **livrables** ; quatre sont décrits ici : **Note de cadrage** (contexte, besoin et objectifs, périmètre,
parties prenantes, contraintes et hypothèses, risques initiaux, jalons, moyens, décisions attendues, critères de
réussite), **Fiche projet** (identité, responsable, dates, objectifs, budget envisagé, étape en cours, prochaines
actions), **Procès-verbal de recette** et **Bilan de projet** (objectifs, livrables, écarts, décisions, risques,
enseignements, suites). Ils se relient par le nom : un emplacement qui porte le nom d’une donnée de la méthode
(`nom`, `code`, `objectifs`, `date_debut`…) est relié seul ; responsable, dates, objectifs et budget n’existent que si la
méthode a ces champs de projet, sinon le document généré indique « À compléter : … » : rien n’est inventé. Le
bilan est prérempli par la fiche projet et par les listes d’éléments terminés et ouverts ; le reste est à rédiger. Le
procès-verbal fournit le modèle seulement : la **décision**, les **réserves**, les **signataires** et la **date de la
décision** sont saisis par une personne (jamais préremplis) ; la préparation et le suivi de la recette sont l’objet de
la rubrique **Recette**, qui ouvre la génération du procès-verbal depuis une campagne (guide 05). Aucune
signature électronique. La version 2 du procès-verbal ajoute la liste « Réserves » de la campagne (emplacement
`reserves_campagne` : référence, intitulé, statut) ; une copie déjà ajoutée garde sa version.

Les deux autres livrables sont le **Relevé de décisions** (liste `decisions` : référence, intitulé, décideur, date,
statut ; reliée aux décisions avec le filtre « Tous », elle reprend aussi les décisions prises ou abandonnées) et le
**Procès-verbal de mise en production**, calqué sur celui de recette (fenêtre, mises en production et changements, retour
arrière prévu, réserves, visas ; la décision « go » ou « no-go », sa date et les signataires sont saisis par une personne,
jamais préremplis ni reliés par le nom). Chaque emplacement doit être relié avant de publier. Dans la version la plus récente de chaque méthode
fournie ou prête à l’emploi (sauf « Tableau libre »), le type « Document » porte l’objet, la version, la fenêtre, les participants,
le retour arrière et les réserves du procès-verbal, ainsi que les rubriques du dossier d’exploitation : tout est facultatif. (Dans
« Services et changements » et « Kanban », le service remis se remplit dans la Fiche projet.) La
décision, sa date et les signataires n’ont pas de champ : reliez-les à **À rédiger dans le document** (voir plus bas) ou ajoutez
ces champs dans **Studio** (sur une copie de la méthode). « Services et changements », la Méthode simple et la Méthode par phases
ont aussi un type « Mise en production », repris dans le tableau du procès-verbal ; ailleurs, ce tableau se remplit à la main.

Depuis le projet, rubrique **Documents**, **Créer un livrable (note de cadrage…)** puis **Créer ce livrable** (note de cadrage,
relevé de décisions, procès-verbal de mise en production) : la copie du modèle fourni est ajoutée à vos modèles si elle manque,
associée au type Document, reliée **par le nom** (valeurs simples, puis liste et colonnes) sans jamais remplacer un lien déjà
choisi, publiée, puis générée **dans la même fenêtre** ; le document généré est sélectionné et **Modifier dans Project OS**
permet de le compléter et d’enregistrer la version 2. Tant que le projet n’a aucun modèle prêt, ce bouton est le bouton bleu de
la rubrique, et la fenêtre **Générer un document** propose **Créer une note de cadrage**. Avant de générer, si des rubriques de
la **Fiche projet** reprises par le document sont vides, la fenêtre les nomme : **Remplir la fiche projet** ouvre la fiche, la
section concernée (par exemple « Cadrage ») dépliée ; **Générer quand même** les laisse signalées à compléter dans le document.
La fenêtre **Générer un document** ne s’ouvre que si la génération vous demande une saisie (signataires d’un procès-verbal à
vérifier, champ obligatoire du document, champs du document que le modèle reprend, comme ceux du procès-verbal de mise
en production et du dossier d’exploitation). Une copie déjà prête dans vos modèles est reprise telle quelle si ses liens valent pour la version de
la méthode du projet ; sinon **Créer ce livrable** s’arrête, sans rien écrire, et dit quoi faire dans **Modèles de documents**.

**Le livrable et son jalon.** Quand la méthode du projet a un type « Livrable » (Méthode par phases, par exemple),
**Créer ce livrable** crée aussi, dans la rubrique **Livrables**, un élément du même nom (« Note de cadrage »), rattaché à
l’étape en cours et relié au document (section **Éléments reliés** des deux fiches) ; s’il existe déjà un livrable ouvert du
même nom, c’est lui qui est relié. Passer le document à **Terminé** valide le livrable, avec une trace qui nomme le document :
le prérequis du jalon (« au moins un livrable validé ») est rempli sans rien ressaisir. Un livrable relié à plusieurs documents
attend qu’ils soient tous terminés ; un document rouvert ne rouvre pas le livrable. La rubrique et les statuts portent les noms de
votre méthode (« Produits », « Exigences », « Validé »…). Rien n’est créé dans un **carnet de produit** (Scrum, Agile itératif,
Hybride) : il sert au travail à planifier, pas aux documents.

**Dossier d'exploitation.** « Créer ce livrable » propose aussi le **dossier d'exploitation**, à remettre au support :
service remis, contacts, exploitation courante, réserves suivies avec, sur la ligne de chaque réserve, l'action qui la
lève, son responsable et son échéance, pièces à remettre. Ce qui n'a pas de donnée dans le projet est « à rédiger ».
Une fois le dossier complété et enregistré, remettez-le au support, puis inscrivez son accusé comme **visa reçu daté**
sur la version remise : « Fiche et statut », encart « Visas », « Ouvrir un circuit de visa » avec la personne du
support comme relecteur, puis « Inscrire le visa reçu : … », avec la date du visa reçu (jamais dans le futur) et sa
source.

Les trois livrables aboutissent sur les méthodes fournies. Un emplacement **sans aucune donnée de même nom** dans la méthode
(les sections libres de la note de cadrage, les pièces à remettre du dossier d’exploitation, le
responsable d’une méthode sans champ « chef de projet »…) est relié à **À rédiger dans le document** : il reste toujours
vide à la génération, marqué au nom de sa section (« À rédiger : contexte »), n’est jamais rempli par une
donnée du projet et n’est jamais comparé aux données (aucun écart) ; le compte rendu de génération nomme les **sections à
rédiger** à part des valeurs vraiment absentes ; la notification de **Générer** et le Journal du document les comptent aussi à
part (« 2 valeurs absentes signalées, 13 sections à rédiger »). Une liste sans type de même nom devient un **Tableau à remplir dans le
document** : les colonnes du modèle, sans aucune ligne (« Aucun élément »). Exception : la liste « réserves suivies » du
procès-verbal de mise en production reprend les réserves suivies du projet (référence, intitulé, statut) quand la méthode a un
type « Réserve » ; l’action qui lève chaque réserve, son responsable et son échéance n’y sont pas encore. La décision, sa date, les signataires et les
réserves restent saisis par une personne : un champ du document s’il existe, sinon « à rédiger ». Après **Générer**, le
document s’ouvre **d’office** dans Project OS (le même éditeur que **Modifier dans Project OS**) : cliquez **Modifier dans
Project OS** en tête de cet éditeur (le bouton de même nom de la barre du document revient quand l’éditeur est fermé),
rédigez, remplissez le tableau (**Ajouter une ligne**), puis **Enregistrer comme version 2** ; les exports DOCX et PDF
et les commentaires de la page sont ceux de tout document. **Régénérer depuis le modèle** (menu « … » en haut du document) repart du modèle : les sections rédigées ne sont
pas reprises (elles restent dans la version enregistrée). Le geste s’arrête encore, en nommant les emplacements, **avant
toute écriture**, quand une donnée de même nom existe mais ne peut pas être reprise seule (plusieurs données de ce nom, une
saisie réservée à une personne qui n’est pas un champ du document, un tableau dont une colonne ne se relie pas), ou quand
vous avez déjà associé et commencé à relier votre propre copie du modèle : elle n’est jamais complétée par le geste,
reliez-la vous-même dans **Modèles de documents** (une copie associée sans aucun lien, comme celle d’un geste interrompu,
est reprise et reliée par le geste) (la liste des données y propose aussi « À rédiger dans le document » et « Tableau à remplir dans
le document »).

Le **Bilan de projet** (version 2 du catalogue) reprend aussi les **étapes et jalons** du projet : la liste **Étapes
du projet** (une ligne par étape de la méthode : étape, statut « À venir », « En cours » ou « Passée », jalon de
sortie, fin prévue, date de validation ; filtre « ouverts » = à venir et en cours, « terminés » = passées), l’**étape
actuelle** et le **jalon à franchir**, et trois **nombres d’éléments** (en retard, terminés, ouverts : ceux de la
synthèse du projet, à la date de génération ; le bilan lui-même, élément « Document » du projet, compte parmi les
ouverts). Ces données se relient par le nom (`etape_actuelle`, `jalon_a_franchir`, `en_retard`, `termines`, `ouverts`,
`totaux_du_budget`) ; la liste se choisit dans **Éléments listés**, « Étapes du projet » (proposée seulement si la
méthode a des étapes ; sur une méthode sans étape, une liste reliée aux étapes est signalée comme type absent).
Les **totaux du budget** (« Budget : prévu …, commandé …, payé … », dans la devise du budget) sont repris. Le bilan garde les chiffres du jour de sa génération (comme tout document généré). Les copies déjà ajoutées gardent leur version.

**Copier…** propose aussi la destination « Bibliothèque générique de l’Espace de travail » : la copie y perd ses
métadonnées identifiantes (ce qui ne la rend pas anonyme) et **n’a pas de méthode** : copiez-la pour lui en
choisir une. Le champ **Afficher** de la liste, à « Bibliothèque générique de l’Espace de travail », la montre.

![Copie reliée à une méthode](images/d05-bibliotheque.webp)

## Générer un document

Dans le projet, rubrique **Documents**, **Générer un document**. La fenêtre demande, **en un seul formulaire**, les
champs du document que la méthode du projet exige (marqués d’une étoile) et ceux que le modèle utilise ; les autres sont
rangés dans « Autres informations (facultatif) », et un champ calculé n’est jamais demandé. Un champ obligatoire resté
vide **ne désactive pas le bouton en silence** : la fenêtre reste ouverte, chaque champ à corriger dit « Ce champ est
obligatoire. », un résumé nomme les champs et le curseur va au premier. Pour un oui/non obligatoire, répondez « Oui » ou
« Non » (« Non » est une réponse). Si le serveur refuse malgré tout (valeur hors bornes, choix inconnu), son message
s’affiche sous le champ et votre saisie est conservée. La régénération d’un document existant n’affiche aucun
formulaire. Le document reçoit une référence et une **version 1**. Une valeur absente n’est **jamais inventée** : elle est signalée dans le compte rendu et marquée dans le fichier
(« À compléter : responsable du projet », surligné en jaune dans un document texte). Remplacez ce texte par votre réponse, dans
Project OS ou dans Word. Les documents produits avant la version 0.9.1 portent « [Valeur absente : …] » : ils se lisent et se
complètent de la même façon. Si le modèle reprend des rubriques vides de la fiche projet, la fenêtre le dit avant la génération, avec un
lien **Remplir la fiche projet**.

![Document généré](images/d02-document-genere.webp)

## Modifier dans Project OS (document Word généré)

Pour un document Word (.docx) écrit comme ceux de la bibliothèque (titre, intertitres, champs « libellé : valeur », paragraphes, tableaux), **Modifier dans Project OS** ouvre l’éditeur intégré : vous saisissez la décision, la date et les signataires (jamais préremplis), complétez les tableaux (**Ajouter une ligne**, **Ajouter une colonne**), écrivez, mettez en forme et déplacez les blocs comme dans **Écrire une page**, puis **Enregistrer comme version N** crée une nouvelle version DOCX sans remplacer les précédentes (un visa posé sur la version 1 reste sur la version 1) ; si une version plus récente est arrivée entre-temps, rien n’est écrit, votre brouillon reste à l’écran et vous pouvez **Voir la version N** puis **Enregistrer mon brouillon comme version N+1** ; de même si la copie de travail a été modifiée dans l’éditeur du poste pendant la saisie : cette modification est d’abord enregistrée comme version à part, puis votre brouillon s’enregistre après elle. Un passage que Project OS ne sait pas réécrire sans perte (image flottante ou rognée, passages de polices différentes, révision, commentaire, cellule fusionnée…) est montré « verrouillé » avec son motif et gardé tel quel ; la langue notée par Word (un texte en anglais, par exemple) n’empêche pas la modification : chaque passage la garde à l’enregistrement, et seul un paragraphe qui mélange deux langues reste verrouillé ; **Lire la version N dans Project OS** (menu « … » d’une version) relit n’importe quelle version, et le menu **Exporter** (**Document Word (.docx)…**, **PDF (.pdf)…**), ou **PDF sans LibreOffice…** dans le menu « … » d’une version, écrit une copie sans programme tiers — l’ouverture dans l’éditeur du poste reste proposée. Une section encore à rédiger s’appelle « Paragraphe N (à rédiger) » ; une valeur reliée aux données du projet s’appelle « Paragraphe N (valeur reliée) » et porte le badge « reliée à la donnée ».

**Comparer et fusionner**, proposé avec ce refus, met votre brouillon et la version arrivée côte à côte, bloc par bloc (puis ligne par ligne et cellule par cellule dans un tableau) : ce qui n’a changé que d’un côté est repris, ce qui a changé des deux côtés est un conflit que vous tranchez vous-même (**Garder mon brouillon**, **Garder la version N**), et les passages verrouillés sont toujours gardés tels quels ; une fois chaque conflit tranché, **Enregistrer la fusion comme version N+1** crée une nouvelle version, sans toucher aux précédentes. Pour voir ce qu’apporte une version reçue et importée, **Comparer avec la version N-1** (menu « … » d’une version ouverte en lecture) montre seulement ce qui diffère de la précédente, bloc par bloc et ligne par ligne dans un tableau, sans rien fusionner ni enregistrer.

**Comparer ou fusionner deux versions** (page du document, sous la liste des versions, dès qu’un document Word a deux versions lisibles dans Project OS) : choisissez deux versions quelconques, consécutives ou non. **Comparer** montre, sans rien changer, ce qui diffère de la plus ancienne à la plus récente, bloc par bloc et ligne par ligne dans un tableau. **Fusionner ces deux versions…** les réunit à partir d’une **version commune** (par défaut celle qui précède la plus ancienne des deux ; vous pouvez en choisir une plus ancienne) : ce qu’une seule des deux versions a changé est repris, ce que les deux ont changé est un conflit que vous tranchez vous-même (**Garder la version A**, **Garder la version B**), et l’enregistrement reste grisé tant qu’un choix manque. Les passages que Project OS ne sait pas modifier (image, mise en forme particulière, révision) sont gardés tels quels ; si chacune des deux versions en ajoute, en change ou en retire un, la fusion n’est pas proposée et se fait dans l’éditeur du poste. **Enregistrer la fusion comme version N** crée une nouvelle version, notée « Fusion dans Project OS des versions A et B (version commune C) », avec le badge **Fusion des versions A et B** ; les versions existantes ne changent pas. Si une version arrive pendant la fusion, rien n’est enregistré : **Relire les versions** garde vos choix, et la fusion s’enregistre après la version arrivée, qui n’y est pas reprise et reste une version à part.

**Document Word reçu annoté, en-tête et pied de page.** Un document Word annoté par un partenaire (commentaires de relecture, révisions suivies non acceptées) s’ouvre aussi par **Lire dans Project OS** ou **Modifier dans Project OS**, sans Word : la liste **Commentaires et révisions du fichier** donne pour chaque commentaire son auteur, sa date, le passage visé et son texte, et pour chaque révision sa nature (« Insertion », « Suppression », « Déplacement », « Mise en forme modifiée »), son auteur, sa date et le texte concerné. Sur la page du document, la section **Commentaires et révisions (version N)** donne la même liste pour la version montrée : **Lire les commentaires et révisions de la version N** la lit à la demande. Project OS ne les accepte, ne les refuse ni ne les retire : les passages qui en portent restent verrouillés, le disent, et sont gardés tels quels dans la version enregistrée ; traitez-les dans l’éditeur du poste. L’en-tête et le pied de page du document sont montrés en dessous (« [n° de page] », « [nombre de pages] ») et l’export PDF de Project OS (**Exporter**, puis **PDF (.pdf)…** dans l’éditeur ; **PDF sans LibreOffice…** dans le menu « … » d’une version) les imprime sur chaque page, numéro de page compris — pour un document dont aucun passage n’est verrouillé et dont l’en-tête et le pied ne portent pas de révision, ce que l’écran dit d’avance (un fichier annoté n’est donc pas concerné) ; seuls l’en-tête et le pied « par défaut » de la dernière section sont repris, en texte, 5 lignes de 200 caractères au plus (« … » au-delà ; une image ou un logo d’en-tête n’est pas imprimé).

## Modifier dans Project OS (présentation ou classeur reçu)

Une présentation PowerPoint (.pptx) ou un classeur Excel (.xlsx) reçu d’un partenaire et importé se corrige aussi sans quitter Project OS : **Modifier dans Project OS** (en haut de la page du document) ou **Lire la version N dans Project OS** (menu « … » d’une version). Un bandeau dit d’abord, avant toute saisie, ce qui ne se modifie pas ici ou n’est pas gardé : la disposition n’est pas recalculée (un texte plus long peut déborder de sa zone), les marques de vérification orthographique des paragraphes réécrits sont retirées, le texte hérité du masque ne se modifie pas ; pour un classeur, les résultats des formules ne sont recalculés qu’à l’ouverture dans Excel ou LibreOffice Calc, les listes de validation ne sont pas contrôlées et les valeurs sont montrées sans leur format d’affichage (monnaie, séparateurs).

Les notes de l’orateur se corrigent ici, sous chaque diapositive ; le titre de chaque diapositive apparaît comme «
Titre de la diapositive ».

Un diaporama diffusé depuis un point d’avancement se corrige ici comme une présentation reçue : titres, puces et cellules de tableau
sont modifiables ; chaque enregistrement fait une nouvelle version, et l’édition rattachée au point reste celle qui a été diffusée. Les notes de l’orateur se corrigent ici, sous chaque diapositive ; le titre de chaque diapositive apparaît comme « Titre de la diapositive ».

- **Présentation** : chaque diapositive (une diapositive masquée est signalée) montre son titre, ses paragraphes, les cellules de ses tableaux et les notes de l’orateur. Un paragraphe dont les passages n’ont pas tous la même mise en forme, un champ (numéro de diapositive, date) ou une cellule couverte par une fusion est montré « verrouillé » avec son motif et gardé tel quel ; masques, dispositions, thème, graphiques, SmartArt et images ne changent jamais.
- **Ordre des diapositives** : en modification, chaque diapositive porte **Monter**, **Descendre**, **Dupliquer** et **Retirer**. La copie se place juste après son original, avec ses notes de l’orateur ; son texte se corrige après l’enregistrement. Une diapositive retirée est listée sous les autres et **Remettre (à la fin)** la reprend tant que rien n’est enregistré ; une présentation garde au moins une diapositive. Une diapositive qui porte une partie que Project OS ne sait pas recopier sans perte (graphique, SmartArt, vidéo ou son, média lié, contrôle, objet incorporé, commentaires, partie inconnue) est montrée « verrouillée pour la duplication » avec son motif : elle se déplace et se retire comme les autres. À l’enregistrement, tout suit : liste des diapositives, notes, sections (une diapositive se déplace à l’intérieur de sa section), diaporamas personnalisés ; une image que seule la diapositive retirée portait est retirée avec elle. Une diapositive encore visée par un lien d’une autre diapositive ne se retire pas (le motif est dit). Les renvois écrits dans le texte (« voir la diapositive 3 ») ne sont pas mis à jour.
- **Classeur** : chaque feuille est une grille, nombres et dates écrits à la française (1 234,5 ; 15/03/2026). Une cellule calculée (formule), une cellule masquée par une fusion, l’en-tête d’un tableau Excel, un texte mis en forme par passages, une valeur VRAI/FAUX ou d’erreur, un nombre affiché en pourcentage ou en fraction restent verrouillés, avec leur motif dans la liste **cellules verrouillées** ; une feuille protégée, masquée ou de graphique n’est pas modifiable ici ; une saisie qui commence par un zéro (« 01234 ») reste du texte, et un nombre s’écrit avec une virgule (« 12,5 », jamais « 12.5 »).

**Enregistrer comme version N** crée une nouvelle version (.pptx ou .xlsx) ; la version reçue reste intacte, à l’octet, et seules les parties touchées du fichier sont réécrites. Une version plus récente arrivée entre-temps, ou une copie de travail modifiée dans l’éditeur du poste, fait refuser l’enregistrement comme pour un document Word : votre brouillon reste à l’écran et **Enregistrer mon brouillon comme version N+1** le reprend (**Comparer et fusionner** est réservé au document Word). Une présentation ou un classeur avec macros (.pptm, .xlsm), un modèle (.potx, .xltx), un diaporama (.ppsx) ou un fichier de plus de 16 Mio ne se modifie pas ici : le motif est dit et **Ouvrir pour modifier** reste le chemin.

**Exporter une copie (.xlsx)…** (l’extension est celle de la version : .docx, .pptx, .pdf…), dans le menu « … » d’une version, écrit une copie à l’identique de cette version à l’emplacement choisi, pour un destinataire, sans programme tiers ; seule une présentation générée sort sans ses repères invisibles. Le bloc **Commentaires** de la page du document est le fil de la fiche : un commentaire peut y être rattaché à une version (« À propos de la version N : … »).

## Modifier avec l’éditeur du poste

**Ouvrir pour modifier** ouvre une copie de travail avec l’éditeur installé sur le poste. À votre retour,
l’application détecte la modification et crée une **nouvelle version** « Modifiée hors application » (sinon :
**Vérifier les fichiers modifiés**, dans le menu « … » en haut de l’écran). Dans le menu « … » d’une version (par exemple la version 1), **Ouvrir la version 1 dans l’éditeur du poste** ouvre une copie en lecture seule de cette ancienne version, retirée à la fermeture de l’Espace de travail. Les
versions ne sont jamais remplacées.

- Au retour dans l’application, le relevé est automatique et rapide : une copie dont la taille et les dates n’ont pas
  bougé n’est pas relue. **Vérifier les fichiers modifiés** relit chaque copie en entier ; sans nouvelle version, le
  message le dit et rappelle qu’une copie encore ouverte ou verrouillée dans l’éditeur n’a pas pu être relue.
- Un document que le relevé ne peut pas enregistrer (copie OneNote refusée par le lecteur ou illisible, copie OneNote
  qui a grossi pendant le relevé) n’empêche pas le relevé des autres : il est nommé avec son motif, suivi des versions enregistrées.
- Il n’y a pas de taille maximale d’un document : au-delà de 50 Mo, le fichier est enregistré
  en entier, mais son texte n’est pas indexé et son aperçu est indisponible (« trop gros pour le lecteur »). Si le disque
  de l’Espace de travail est plein, rien n’est remplacé et le message le dit. Un fichier OneNote de plus de 16 Mio est accepté de
  même, sans passer par le lecteur OneNote : texte non indexé, aperçu indisponible, et sa version porte la mention
  « texte non extrait : fichier trop gros pour le lecteur ».

## Voir un document dans l’application

Dans la page d’un document, **Voir** (en haut pour la dernière version, ou sur la ligne d’une version) ouvre un
panneau « Visionneuse » sous la barre d’outils : vous lisez le fichier sans quitter Project OS ni
ouvrir PowerPoint, Word ou Excel. **Fermer la visionneuse** le referme ; un seul fichier est ouvert à la fois, et changer
de version ou de document ferme le panneau. La visionneuse ne modifie jamais le fichier : pour le modifier, **Modifier dans Project OS** (document Word généré, présentation ou classeur reçu) ou
**Ouvrir pour modifier** (l’éditeur du poste).

- **PDF** : les pages se feuillettent avec **Page précédente** et **Page suivante**, par la colonne de vignettes, par
  **Aller à la page** ou au clavier (flèches gauche et droite, Page haut et Page bas, Début, Fin, quand le panneau a le
  focus). Un PDF protégé par un mot de passe n’est pas affiché : le message dit de l’ouvrir dans votre lecteur de PDF.
- **Images** (PNG, JPEG, GIF, WebP) : l’image est ajustée à la fenêtre ; **Taille réelle** puis **Ajuster à la fenêtre**.
  Les autres formats d’image (SVG, BMP, TIFF, HEIC) ne sont pas lus.
- **Présentations, textes, classeurs et dessins** (par exemple `.pptx`, `.docx`, `.xlsx`, `.odt`, `.ods`, `.odp`,
  `.odg`) : le fichier est converti en pages par **LibreOffice** s’il est installé, sinon (sous Windows) par **Word, Excel ou
  PowerPoint** du poste, puis montré comme un PDF. Pour une présentation, les
  notes de l’orateur d’un `.pptx` s’affichent sous la diapositive. La première conversion peut prendre quelques secondes
  (mesure sur le poste de développement : environ 3 secondes pour un document Word d’une page, démarrage à froid compris) ;
  rien n’est gardé ensuite, rouvrir convertit de nouveau.
- **LibreOffice** est un logiciel libre et gratuit, **installé à part** : Project OS ne l’installe pas et ne l’ouvre jamais
  de lui-même. Sans lui ni Word, Excel ou PowerPoint, la visionneuse l’écrit simplement — « Pour voir ce fichier dans l’application, installez
  LibreOffice (gratuit). » — avec la marche à suivre en quatre pas ; l’adresse de téléchargement s’affiche **en texte à
  copier** (aucun lien ne s’ouvre). Après l’installation, **Vérifier de nouveau** reprend l’affichage, sans fermer
  Project OS. Les PDF et les images s’affichent sans LibreOffice. Le même texte d’aide figure dans « Formats pris en
  charge » et dans le bandeau d’erreur des diapositives de la séance.
- **Si ça ne s’affiche pas** : chaque échec donne une phrase et la suite possible. Les secours restent : **Ouvrir dans
  l’éditeur du poste**, **Aperçu du texte** (texte seul), **Aperçu fidèle (PDF)** et **Exporter en PDF…** (menu « … » de la version). Un fichier plus
  gros que la capacité de l’outil de lecture (50 Mo) n’est pas affiché ; le document reste conservé en entier. Une version
  dont le fichier a été altéré sur le disque n’a pas de bouton **Voir** actif.
- **Copie de travail modifiée** : la visionneuse montre la version enregistrée et le dit (« Vous voyez la version N
  enregistrée… ») ; les modifications non enregistrées de votre copie ne sont pas montrées.

**Limites** : quand LibreOffice est installé, l’affichage est
le sien, pas celui de PowerPoint, Word ou Excel (polices remplacées, graphiques et SmartArt possiblement différents ;
ni animations, ni transitions, ni vidéos ; un classeur est montré tel qu’il s’imprime). Un
LibreOffice installé hors des dossiers habituels n’est pas trouvé. Il n’y a pas de visionneuse pour un invité de réunion.

## Reprendre les valeurs d’un document

Dans la fenêtre « Générer un document » ou « Régénérer le document », le bloc **Reprendre les valeurs d’un autre
document (facultatif)** permet de ne pas tout ressaisir. Par défaut, « Ne rien reprendre » est choisi. Rien n’est repris
sans que vous le voyiez dans ce bloc, ligne par ligne, **avant** de cliquer sur « Générer » ; annuler ne change rien.

**Trois cas sont disponibles.**

- **La version précédente du même document** (« Régénérer depuis le modèle », dans le menu « … » du document, puis « La version précédente de ce
  document »). Le bloc propose les valeurs que vous avez **saisies dans le fichier** (par exemple dans Word) à la place
  de celles des données du projet. Elles sont cochées : décochez une ligne pour que la nouvelle version reprenne la donnée.
  Cette fenêtre n’a pas de formulaire de champs, car les champs du document sont déjà ceux du document.
- **Un autre document du même projet** (« Générer un document », puis « Un autre document de ce projet », puis le document
  d’origine). Les **champs du document** de même nom et de même type sont préremplis dans le formulaire, visibles et
  modifiables, avec la mention « Repris du document N-1 ». Si une valeur reprise est dans « Autres informations
  (facultatif) », cette section s’ouvre et le bloc compte ces valeurs. Les valeurs saisies dans le fichier du document
  d’origine sont reprises de la même façon, **d’après la donnée du projet** à laquelle elles sont liées, pas d’après le nom
  de l’emplacement.
- **Un document d’un autre projet de la même méthode** (« Générer un document », puis « Un document d’un autre projet de
  la même méthode », puis le « Projet d’origine » et le « Document d’origine »). Par exemple le plan de projet de l’an
  dernier, dans un projet clôturé ou archivé : il reste une source valide, il n’est jamais modifié. **Seuls les champs du
  document sont repris**, avec la même règle (même nom, même type) ; les versions de la méthode peuvent différer, et un
  champ qui n’existe plus d’un côté est dit « Manque » ou « Ne peut pas être repris ». **Ne sont pas repris** : les données
  de l’autre projet, ses éléments, les valeurs saisies dans le fichier de l’autre document (le fichier n’est même pas
  ouvert), les champs qui désignent un élément. Ce cas n’existe que pour un **nouveau** document, pas pour une
  régénération. S’il n’y en a aucun, la fenêtre dit « Aucun autre projet de la même
  méthode ne contient de document. ». Un projet d’une **autre méthode** est refusé. Le compte rendu et le journal disent « N valeurs
  reprises d’un document d’un autre projet de la même méthode (version N) », **sans** nom de projet, de document ni de
  valeur.

**Cinq états, avec leur raison.** « Sera repris » (coché), « Déjà identique », « Manque dans le document d’origine »
(jamais inventé), « Diffère » (la valeur d’origine n’est pas celle que le nouveau document aurait : à vous de choisir,
décoché) et « Ne peut pas être repris ».

**Ce qui n’est pas repris, et qui est dit** : un champ calculé ; un champ qui désigne un élément du projet (choisissez-le
vous-même) ; une valeur d’option qui n’existe plus ou hors des bornes du champ ; une valeur de plus de 10 000 signes
(jamais coupée) ; au-delà de 200 valeurs par reprise ; un emplacement lié à un champ du document (la nouvelle version le
relit dans la fiche du document : reportez-le d’abord avec « Reporter dans la donnée ») ; une liste (ses lignes viennent
des données du projet) ; une donnée liée à plusieurs emplacements du document d’origine qui portent des valeurs
différentes. La mise en forme et les images ne sont pas reprises.

**Les données du projet ne sont jamais modifiées par la reprise.** La valeur reprise est écrite dans le nouveau fichier ;
elle apparaît ensuite comme écart « Modifiée dans le document » ; pour qu’elle devienne la donnée du projet, utilisez
**Reporter dans la donnée**. La version reprise reste intacte : une nouvelle version ne remplace jamais une version
existante. Le compte rendu de la version et le journal disent « N valeurs reprises du document N-1 (version 2) » avec le
nom des valeurs, jamais leur texte.

**Limites.** Les valeurs saisies dans le fichier ne sont lues que dans les fichiers que l’application a elle-même
produits, aux formats qui se relisent (Word, RTF, Excel, texte et classeur ODF, présentation PowerPoint `.pptx`) ; pas dans
une autre présentation (`.odp`, `.pptm`), ni dans un fichier importé : seuls les champs du document sont alors repris, et le bloc le dit. Si le fichier du document a été
modifié hors de l’application et pas encore enregistré, enregistrez-le d’abord (« Enregistrer comme version N »). Pour
reprendre depuis un document, il faut pouvoir le lire, ainsi que tout ce que lit le modèle.

## Divergences

Quand un document et les données du projet ne disent plus la même chose, l’écart est présenté avec sa **provenance**
(modifié dans le document, ou donnée de référence modifiée). Rien n’est corrigé automatiquement : vous pouvez
**Reporter dans la donnée** (confirmation, tracé) ou régénérer ; pour régénérer en gardant les valeurs saisies dans le
document, voir « Reprendre les valeurs d’un document ».

**Présentations PowerPoint (`.pptx`).** Une présentation produite par l’application se relit aussi : chaque valeur
générée y est encadrée de repères invisibles (des caractères qui ne s’affichent pas, écrits dans le texte de la
diapositive, des notes de l’orateur ou d’une cellule de tableau). Modifiez la valeur dans l’éditeur : l’écart apparaît
avec sa provenance et se reporte comme pour un document Word. Si une saisie a effacé le début ou la fin d’une valeur
(par exemple en retapant la valeur et la suite de la phrase d’un seul geste), l’application ne devine pas la valeur :
elle dit quelle valeur est concernée et propose de régénérer le document ou de le comparer dans son éditeur. Il en va
de même d’une présentation qui n’a plus aucun repère (produite avant cette relecture, ou repères retirés par
l’éditeur) et d’une valeur collée depuis une autre présentation générée : rien n’est comparé, l’écran dit pourquoi. Ce
qui sort de l’Espace de travail par l’application est **sans repères** : export en PDF, aperçu fidèle, visionneuse (texte copié
depuis le PDF), diapositives d’une réunion, copie exportée en `.ppt`, `.pot` ou `.pps`, copie du fichier d’un modèle.
Une présentation sans repère sort telle quelle, quelle que soit sa taille ; une présentation qui porte des repères
mais que l’application ne peut pas nettoyer (trop grosse pour son outil de lecture, partie illisible) n’est pas
exportée : le message nomme l’export concerné et dit que rien n’a été écrit. Le fichier gardé dans l’Espace de travail conserve ses repères, y compris dans le dossier des documents
partagé et la sauvegarde : sans eux, la relecture ne marche plus. Un document exporté depuis le dossier de
récupération garde aussi ses repères : il est destiné à être repris. Ce que vous copiez ou enregistrez depuis
l’éditeur du poste (copier-coller, « Enregistrer sous », PDF ou envoi depuis PowerPoint ou Impress) emporte les
repères, sans les afficher ; l’application n’a pas d’export d’une copie `.pptx` sans repères. Un classeur ou un objet
incorporé dans la présentation n’est pas nettoyé. Les présentations `.pptm` et `.odp` ne sont pas relues : l’écran le dit.

![Divergence](images/d03-divergence.webp)

## Ce qui a changé d’une version à l’autre (Word, Excel, PowerPoint)

Dans le menu « … » d’une version 2 ou suivante d’un `.docx`, `.xlsx` ou `.pptx`, **Ce qui a changé depuis la version N-1** montre,
partie par partie du fichier, si elle est **identique**, **modifiée**, **ajoutée** ou **retirée** : texte, styles et thème,
en-têtes et pieds de page, commentaires, médias (images, graphiques, objets), propriétés du document, structure et réglages du
paquet. Les parties non identiques sont nommées (par exemple `word/header1.xml : modifiée`). C’est une **lecture** : rien n’est
écrit, et aucun contenu du document n’est montré, seulement les parties et leur état. Vous voyez ainsi, après un enregistrement
dans Project OS ou un fichier renvoyé par un partenaire, que les styles, en-têtes, commentaires ou images n’ont pas bougé.

- La comparaison porte sur les octets de chaque partie : une partie réécrite à l’identique en apparence mais avec d’autres octets
  est dite « modifiée ».
- Un fichier trop gros (plus de 16 Mio), anormal ou fabriqué (contenu décompressé démesuré, trop de parties, partie en double ou
  illisible) n’est pas relevé : la fenêtre dit « Relevé impossible » et pourquoi, aussitôt, sans bloquer l’application. Une
  première version, ou un autre format, le dit aussi.

## Classer les documents dans des dossiers

- **Créer un dossier.** Dans le menu « … » en haut de l’écran, choisissez **Nouveau dossier…**. Le bouton « … » d’un dossier permet d’en créer
  un dedans, de le renommer, de le déplacer ou d’y écrire une page.
- **Ranger un document.** Glissez-le sur un dossier, ou ouvrez-le et cliquez **Ranger dans un dossier…** sous
  le titre. Pour l’en sortir, glissez-le sur la zone qui apparaît sous la liste.
- **Supprimer un dossier.** Son contenu remonte d’un niveau. Aucun document n’est supprimé.
- **Trier.** La liste se trie avec **Trier par**. Le choix **Statut** ne montre que les documents dans ce statut.
- **Chercher.** Le résultat est une seule liste ; chaque ligne dit dans quel dossier est le document.
- **Lier deux documents.** Dans un document, **Lier un document…** le relie à un autre. Le lien se voit des deux côtés.

Les dossiers servent à s’y retrouver dans Project OS. Les fichiers, eux, ne bougent pas sur le disque.

## Statut, recherche, versions à examiner

**Fiche et statut** fait avancer le document dans le cycle défini par la méthode (aucun cycle n’est imposé). La
recherche porte sur le titre, le statut et le texte. Une version postérieure à une version validée est signalée « à
examiner », dans l’onglet et au tableau de bord.

![Version à examiner](images/d06-a-examiner.webp)

## Formats ouverts

Une page est un fichier Word. Elle s’enregistre aussi dans un format qui se lit partout. Ouvrez-la dans Project OS, puis choisissez
**Exporter** : OpenDocument (`.odt`), page web (`.html`), Markdown (`.md`) ou texte simple (`.txt`).
Le message final dit ce que le format ne reprend pas, par exemple une image, un commentaire ou un pied de page.

Dans l’autre sens, **Écrire une page**, puis **Partir d’un fichier…** reprend un fichier de Notion, de Confluence ou d’un autre
outil : Markdown (`.md`), texte (`.txt`), page web (`.html`) ou OpenDocument (`.odt`). Les titres, listes, cases, tableaux, liens et
couleurs simples sont repris. Les images ne le sont pas : leur description les remplace. L’écran dit ce qui n’est pas repris. Le
fichier de départ n’est pas modifié. Il pèse 2 Mio au plus, ou 20 Mio pour un fichier OpenDocument. Un fichier vide ou sans texte est refusé.
Dans un fichier OpenDocument enregistré par LibreOffice, un titre, une citation, un encadré ou du code mis en forme à la main est aussi reconnu.
Deux listes numérotées qui se suivent n’en font qu’une dans la page : ses numéros continuent, et l’écran le dit.

## Visas d'un document

Dans la fiche d’un document (**Fiche et statut**), l’encart **Visas** sert à demander l’avis de relecteurs sur **une version**
du document et à garder leurs réponses. **Le logiciel ne pose aucun visa et ne change jamais l’état du
document** : chaque relecteur donne son visa lui-même, le circuit informe sans rien bloquer, et valider le document reste votre
geste, par son état.

Quand le document a des sections encore « à rédiger », l’encart le dit près de la version à viser et sur chaque
circuit (« 3 sections à rédiger dans la version 2 — le visa reste possible ») : c’est une information, le visa reste
possible. Rien n’est dit si la version n’est pas un document Word lisible. Si la méthode indique qu’un visa « Favorable avec réserves » ne suffit pas pour ce document, un tel visa ne
fait pas la preuve du jalon : changez-le en « Favorable » quand les réserves sont levées (l’ancien visa et la cause
restent dans l’historique).

- **Ouvrir un circuit de visa** : choisissez la version à viser (la version courante est proposée), les relecteurs et, si vous
  le voulez, une date souhaitée. Un relecteur est une personne dont vous écrivez le nom (collègue, prestataire, personne extérieure). Un document n’a qu’un circuit ouvert à la fois. Les relecteurs
  sont nommés à l’ouverture : pour en changer, retirez le circuit et ouvrez-en un autre.
- **Inscrire un visa reçu** : chaque visa est un visa reçu, que vous inscrivez
  quand le relecteur vous l’a donné. Trois mots : **Favorable**, **Favorable avec réserves**, **Défavorable**. Un motif est
  obligatoire pour une réserve ou un refus (2 000 caractères au plus). Vous dites la **source** (courriel du…, papier signé, réunion du… ; 200 caractères au plus). L’encart écrit alors
  « Visa de X, inscrit par Y le …, source : … », jamais « posé par X ». **Date du visa reçu** : le jour où le visa a été
  donné, aujourd’hui par défaut ; jamais dans le futur, jamais avant l’ouverture du circuit (le refus est dit dans le
  formulaire, qui reste ouvert). La date d’inscription reste gardée à côté : l’encart dit « visa du 19/12, inscrit le 21/12 »
  et l’historique « … — visa donné le 19/12/2026 ». C’est la date du visa qui compte pour l’absence d’un titulaire (visa par
  délégation, [chapitre 5](05-phases-jalons.md)). Pour **changer** un visa reçu daté, le champ part de sa date (« Gardée telle
  quelle (date du visa reçu : 19/12/2026) ») : corriger la source ne le déplace pas ; changez la date seulement si le visa a été
  redonné un autre jour.
- **Changer un visa reçu** : possible tant que le circuit est ouvert, par la personne qui l’avait inscrit. La **cause du changement est obligatoire**. L’encart montre le visa en place et « Changé le … —
  cause : … » ; l’historique de l’élément garde chaque changement : l’ancien visa, le nouveau, la cause, l’auteur et la date,
  pour une trace en cas de désaccord. Un visa changé prend une nouvelle date (celle du changement, ou, pour un visa reçu, la date
  du visa saisie) et un nouveau rôle au moment du visa ; les anciens restent à l’historique.
- **Clore** ou **Retirer** le circuit : ses visas ne peuvent plus être posés ni changés ; il reste lisible sous « Circuits
  précédents ». Le document ne change pas d’état.

**L’un après l’autre.** À l’ouverture du circuit, cochez **L’un après l’autre, dans cet ordre**. Chaque relecteur attend alors le visa
du précédent. **Monter** change l’ordre avant l’ouverture. Un visa défavorable n’arrête rien : vous décidez de la suite.

**Nouvelle version, mêmes relecteurs.** Quand le document a changé, **Faire viser la version 3 par les mêmes relecteurs** ouvre un
circuit sur la nouvelle version. L’ancien est clos en même temps : ses visas restent lisibles, aucun n’est repris.

**Visas attendus.** Dans la liste des documents, une ligne dit « Visas : 1 sur 3, pour le 12/01/2027 ». Elle compte aussi les réserves et
les avis défavorables (« Visas : 1 sur 3, 1 défavorable »). Elle passe en jaune après la date souhaitée, ou dès un avis défavorable.
Le choix **Visas attendus**, dans **Statut**, ne montre que ces documents.

**Projet clos ou document supprimé.** L’encart reste lisible, sans aucun bouton, et dit pourquoi. C’est pareil pour un projet archivé ou
rendu. La liste garde « Visas : 1 sur 3 », sans parler de retard. Un document archivé n’est plus dit en retard non plus.

**Avis de nature différente (avis SSI, visa métier…).** La nature d’un avis est le **rôle du projet** de la personne
qui le donne : la méthode déclare un rôle par nature d’avis (par exemple « RSSI » et « Référent métier ») et peut
exiger leurs visas sur un document (« Visas nominatifs »). Nommez chaque personne dans **Rôles du projet** (rubrique
**Étapes et jalons**), puis suivez les avis de l’une de ces deux façons : deux circuits successifs sur la même version
(un circuit pour l’avis SSI, clos une fois l’avis inscrit, puis un second pour le visa métier), ou un seul circuit à
deux relecteurs. Sur chaque ligne de relecteur, l’encart dit le rôle à côté de son visa, y compris dans les circuits
précédents. **Rôle au moment du visa** : sur un visa donné, c’est le rôle que la
personne tenait **le jour du visa**, gardé avec le visa (« rôle « RSSI » au moment du visa ») ; par délégation, il dit
aussi pour qui et pendant quelle absence (« rôle « Suppléant » au moment du visa ; par délégation de Marie Martin («
Responsable du budget »), absence du 10/12 au 20/12 »). Ce texte ne change plus si le rôle passe ensuite à une autre
personne. Limites : pour un visa reçu daté d’un jour passé, la délégation est lue au jour du visa, mais les rôles dits
sont ceux tenus le jour de l’inscription (Project OS ne garde pas l’historique des attributions). Un visa donné avant
cette mise à jour de Project OS, sans rôle gardé, dit le rôle d’aujourd’hui et l’écrit comme tel (« rôle d’aujourd’hui
: « RSSI » ») ; un relecteur qui n’a pas encore donné son visa : son rôle d’aujourd’hui (« rôle « RSSI » »). Rien
n’est dit si la personne ne tenait aucun rôle de la méthode. Si l’absence est retirée après le visa, l’encart garde le
rôle tenu ce jour-là (avec la délégation), mais le jalon ne compte plus le visa. L’avis d’un rôle que la méthode
n’exige pas pour ce document informe et ne bloque rien.

L’encart écrit l’état en toutes lettres, par exemple « Circuit ouvert — 2 visas sur 3, 1 réserve ». Ce décompte n’est pas une
décision. Dans un projet partagé, **Rappels** montre les visas attendus de vous et les compte dans le nombre du bouton.

Limites connues :

- **Nouvelle version** : un visa porte sur la version numérotée du circuit. Une version plus récente ne reprend pas les visas ;
  l’encart le dit (« Ces visas portent sur la version 2 ; la version 3 n’est pas visée »).
- **Visa reçu** : chaque visa est inscrit sur ce poste, sous le profil du poste,
  avec sa source (« Visa de X, inscrit sur ce poste par Y (nom du profil) le …, source : … »). Le logiciel ne peut pas prouver
  que le relecteur a lui-même donné son visa.
- **Fichier du projet** : les circuits de visa font partie des données du projet et **partent avec son fichier** («
  Exporter le projet », dépôt, relais), visas, motifs, causes et historique compris : la personne qui le reçoit voit qui
  a visé, comment et pourquoi. Chez elle, **personne ne peut poser, inscrire ni changer un visa reçu** ; elle peut
  retirer le circuit reçu et en ouvrir un nouveau à son nom.
- Le motif, la cause et la source sont du texte libre : ils sont lus par toute personne qui lit le document et son historique.
- Aucune relance et aucune notification de bureau : la date souhaitée informe seulement.

## Donner son propre dossier à un projet

**Fiche projet**, carte **Dossier du projet**. Par défaut, un projet est rangé dans l’Espace de travail. Vous pouvez lui
donner un dossier, où vous voulez : sur le PC, sur un serveur ou dans un dossier déjà utilisé.

1. **Choisir le dossier de ce projet…** : l’application dit d’abord ce qu’il faut savoir (dossier de serveur, dossier
   synchronisé, fichiers déjà présents). Rien n’est écrit avant votre accord.
2. Chaque fichier est copié puis contrôlé. Le projet ne change de place qu’à la fin. Les anciens
   fichiers sont mis de côté dans l’Espace de travail.
3. Vos documents s’ouvrent alors depuis Project OS, Word ou l’Explorateur. Vos modifications deviennent des versions,
   comme avant.

| Sous-dossier | Ce qu’il contient |
| --- | --- |
| `Documents` | les documents du projet |
| `Comptes rendus` | un fichier Word par compte rendu validé ; une correction validée en ajoute un autre |
| `Pièces jointes` | les pièces des cartes et des réunions, au nom de l’élément ou de la réunion |

À savoir :

- **Toute personne qui a accès au dossier peut lire tous ces fichiers**, même sans Project OS.
- Les notes privées, le son, les transcriptions et les comptes rendus non validés n’y vont jamais.
- Un compte rendu modifié ou effacé dans le dossier ne change rien dans Project OS, et n’est pas récrit.
- Si le dossier est absent quand vous validez un compte rendu, la validation se fait. Le fichier est écrit au retour du dossier.
- Vos fichiers déjà présents ne sont ni remplacés, ni déplacés, ni effacés.
- Les anciennes versions des documents restent dans l’Espace de travail, chiffrées. Le dossier en reçoit une copie, qui ne se lit pas sans
  Project OS.
- Fermez Word avant de déplacer un projet : un document ouvert est nommé, et rien ne commence.

| Ce que vous voyez | Que faire |
| --- | --- |
| **Dossier injoignable** | Branchez le lecteur ou rétablissez la connexion, puis **Réessayer**. Rien n’est écrit ailleurs en attendant. |
| **Dossier à confirmer** | Il a été choisi sur un autre ordinateur. Si vous le reconnaissez : **Utiliser ce dossier**. Sinon, ne l’acceptez pas : il n’est pas contacté. |
| **Dossier introuvable** | Le dossier a été déplacé ou renommé : **Retrouver le dossier…**. Il est perdu : **Reprendre sans le dossier…**. |
| **Fichier introuvable** | **Retrouver le fichier…** s’il a été renommé, **Le recréer** s’il a été effacé. |
| **Déplacement arrêté** | **Reprendre** ou **Annuler le déplacement**. Vos documents sont toujours là. |

**Ramener dans l’Espace de travail** fait le chemin inverse, avec les mêmes contrôles. Vos autres fichiers restent dans le
dossier.

**Reprendre sans le dossier…** sert quand le dossier est perdu. Chaque document repart de sa dernière version enregistrée. Si le
dossier revient, **Retrouver le dossier…** le rattache.

**Sauvegarde.** La sauvegarde de l’Espace de travail prend aussi les documents et les pièces jointes des dossiers de projet. Si un dossier est
absent, elle se fait quand même et le projet est nommé. Après une restauration, choisissez **Retrouver le dossier…**.

**Copie du projet.** Le dossier contient vos fichiers, mais pas vos tâches, vos réunions ni vos décisions. Project OS y garde donc aussi
une copie du projet, dans `.project-os`. Elle se fait toute seule :

- deux minutes après votre dernier changement, ou toutes les trente minutes si vous travaillez sans pause ;
- quand vous quittez le projet, quand vous verrouillez l’Espace de travail et quand vous fermez Project OS (cinq secondes au plus).

La carte **Dossier du projet** donne la date de la dernière copie. **Mettre à jour la copie maintenant** en fait une tout de suite, et relit
en entier celle du dossier. Les trois dernières sont gardées.

- **Elle ne se lit pas sans Project OS.** Il faut votre Espace de travail, ou la feuille de sa [clé de
  secours](02-espace-sauvegarde.md#clé-de-secours-à-imprimer), ou le mot de passe du projet s’il en a un. Sans aucun des trois, la copie est
  perdue.
- **Elle ne remplace pas une sauvegarde** : elle ne contient que ce projet, et pas tout (point suivant).
- Le son, les transcriptions, les notes privées, les temps passés, les affectations et les taux n’y sont jamais.
- Dossier absent : vous travaillez comme d’habitude. La copie se fait au retour du dossier.

**Anciennes versions des documents.** Elles suivent la copie, peu à peu, chacune dans un fichier chiffré à part. La carte dit combien y sont
déjà. Un document supprimé définitivement les emporte. Celles qui étaient dans le dossier des documents commun y restent, sans être copiées ici. Le dossier grossit donc avec le temps : il garde tout l’historique des documents.

| Ce que vous voyez | Ce que cela veut dire |
| --- | --- |
| **En attente** | La copie n’a pas pu se faire. La raison est à côté. Project OS réessaie tout seul. |
| **Deux copies différentes** | Le projet a été changé sur deux ordinateurs, ou depuis une ancienne sauvegarde. Rien n’est mélangé ni retiré. **Ouvrir ce dossier pour comparer…** montre les deux, et vous choisissez. |
| **« … » a aussi écrit dans ce dossier** | Un autre compte Windows, ou un autre ordinateur, sert à ce projet. C’est un avis : il n’empêche personne d’ouvrir le projet, et chacun peut changer ce fichier. |
| **Dossier repris ailleurs** | Un autre Espace de travail tient maintenant le projet dans ce dossier. Vos changements restent ici, mais n’y sont plus copiés. |
| **Le fichier qui sert à rouvrir les copies…** | Ce fichier a été remplacé ou abîmé. **Remettre le bon fichier** garde l’autre à côté. |
| **Fichiers d’anciennes copies** | Ils datent d’avant la dernière reprise du dossier. Ils restent tant que vous ne les retirez pas. |

Ne rangez rien dans `.project-os` et n’en retirez rien : ce dossier est réservé à Project OS.

### Partager un projet

Un collègue doit pouvoir ouvrir ce projet sur son ordinateur ? Il lui faut l’accès au dossier et un mot de passe.

1. Dans la **Fiche projet**, carte **Dossier du projet**, cliquez **Partager ce projet…**.
2. Choisissez un mot de passe, avec la même règle que celui de votre Espace de travail, et confirmez-le. Le dossier doit être joignable.
3. Donnez-le de vive voix, jamais dans le dossier. Project OS ne le garde pas et ne pourra pas vous le redire : oublié, choisissez-en un autre.

Votre collègue choisit alors **Ouvrir le projet d’un dossier…** (point suivant). Un seul Espace de travail à la fois tient le projet : s’il le reprend, le
vôtre n’y dépose plus de copie.

**Un mot de passe donné ne se reprend pas.** Le changer ou le retirer n’écarte pas une personne qui l’a eu : elle a pu garder de quoi ouvrir aussi
les copies suivantes. Pour l’écarter :

1. **Partager ce projet…**, puis **Changer la clé du projet…**. Si vous partagez encore le projet, donnez un mot de passe qui n’a jamais servi
   pour lui. Sinon, laissez vide.
2. Faites retirer à cette personne l’accès au dossier.

Les copies faites ensuite ne s’ouvrent plus avec l’ancien mot de passe. Les copies déjà faites, et ce qu’elle a lu ou copié, restent lisibles pour
elle. Votre Espace de travail et sa feuille de secours ouvrent toujours le projet.

**Une personne garde une ancienne sauvegarde de votre Espace de travail ?** Ce geste ne suffit pas : renouvelez la clé de tous vos projets
([Renouveler la clé des projets](02-espace-sauvegarde.md#renouveler-la-clé-des-projets)).

**Des copies « faites avec une autre clé », à l’ouverture d’un dossier.** L’ancienne clé du projet a pu être remise dans le dossier. Il peut manquer des changements récents. Demandez à la personne qui tenait le projet. Si vous le reprenez, changez ensuite sa clé.

**Les documents, comptes rendus et pièces jointes du dossier se lisent sans mot de passe** : seuls les droits d’accès au dossier les protègent.

### Ouvrir le projet d’un dossier

Votre ordinateur est perdu, vous travaillez sur deux ordinateurs, ou un collègue prend la suite : le dossier du projet suffit, avec de quoi
prouver que vous pouvez l’ouvrir.

1. Choisissez **Ouvrir le projet d’un dossier…** : à l’accueil, sous la création de l’Espace de travail, ou dans **Projets**, **Autres façons de créer**.
   Sur un ordinateur neuf, créez d’abord votre Espace de travail : le dossier vous est demandé juste après.
2. Montrez le dossier du projet. Project OS dit de quel projet il s’agit et qui y est passé en dernier.
3. Si votre Espace de travail ne peut pas l’ouvrir seul, recopiez la **feuille de secours** de l’Espace de travail qui tenait le projet, ou donnez le mot de passe
   du projet s’il en a un.
4. Une copie faite sur un ordinateur inconnu vous est signalée. Comparez son **repère** avec celui que la personne vous donne, puis cliquez
   **C’est bien cette personne**.
5. Lisez ce qui sera repris et ce qui ne le sera pas, puis cliquez **Reprendre ce projet**. Si le dossier sert à un autre Espace de travail, dites pourquoi
   vous le reprenez : c’est écrit au Journal.

Vos fichiers ne bougent pas : ils restent dans le dossier. **Ne reviennent pas** : le son, les transcriptions, les notes privées, les temps passés,
les affectations et les taux. Les anciennes versions des documents reviennent du dossier dans les minutes qui suivent ; celles que l’autre
ordinateur n’avait pas encore copiées y restent, et l’écran dit combien. Les fiches de personnes, les jours de travail, les modèles, les connexions et
les extensions se règlent sur chaque ordinateur.

**Le projet a changé des deux côtés ?** Les deux suites sont montrées côte à côte, avec leurs dates et ce que chacune a de plus. Vous choisissez
celle qui continue. Une copie de l’autre reste dans le dossier, et se reprend par ce même geste. Project OS ne mélange jamais deux suites.
**Supprimer définitivement** quelque chose dans ce projet retire aussi les copies mises de côté, qui le contiennent peut-être encore : l’écran vous
prévient avant. La copie d’un autre ordinateur que vous n’avez jamais reprise, elle, reste dans le dossier.
Si vous laissez la vôtre, l’écran compte d’abord ce qui restera sur cet ordinateur sans être dans le projet : temps passés, notes privées, liens
vers d’autres projets, documents que l’autre suite n’a pas.

**Sur l’autre ordinateur**, rien n’est perdu : la carte **Dossier du projet** dit que le dossier a été repris, et n’y dépose plus de copie. Cette
personne peut encore lire le dossier si elle y a accès.

Les deux ordinateurs doivent avoir la même version de Project OS. Sinon, un message dit lequel mettre à jour, et rien n’est commencé.

**Effacement définitif du projet.** Project OS efface les fichiers qu’il a posés dans le dossier, copies du projet comprises. Les vôtres y restent.
Un ancien dossier quitté par **Reprendre sans le dossier…** garde ses fichiers : effacez-les vous-même.

## Ranger les documents dans un dossier partagé de l’entreprise

Rubrique **Dossier des documents** (partie **Paramètres**). Par défaut, les fichiers des documents et des
modèles sont dans l’Espace de travail. Vous pouvez les ranger dans un dossier partagé de l’entreprise :

1. **Choisir un dossier…** : un dossier **vide**, en dehors du dossier de l’Espace de travail. ProjectOS le contrôle (joignable, droit d’écrire, de renommer et de retirer un fichier) puis **copie** les documents existants en vérifiant leur empreinte.
   Il n’écrase rien et ne supprime rien : en cas de fichier différent déjà présent, la copie est refusée et le réglage
   reste inchangé. Les anciennes copies restent dans l’Espace de travail.
   Les versions et les modèles rangés dans ce dossier y sont **lisibles sans Project OS** par toute personne qui y a accès : ils ne sont pas chiffrés.
   Les versions d’un projet partagé avec une équipe n’y vont pas : elles restent dans l’Espace de travail, et vos collègues les reçoivent par l’équipe.
   - **Éléments refusés.** ProjectOS ne lit ni n’écrit jamais à travers un lien, un dossier qui mène ailleurs, un fichier
     qui a un autre nom sur le disque (lien physique) ou un disque monté sans lettre de lecteur qui n’est pas autorisé sur
     ce poste. Un tel élément, dans l’ancien dossier ou dans le nouveau, n’est pas copié : il est **listé à l’écran**, avec
     ce qu’il faut faire. Les autres fichiers sont copiés et vérifiés, et l’ancien dossier n’est jamais vidé.
   - **Si un élément refusé contient un document enregistré** qui n’est pas déjà, à l’identique, dans le nouveau dossier,
     le dossier des documents **n’est pas changé**. Corrigez ce qui est indiqué puis recommencez (les fichiers déjà copiés
     sont reconnus), ou cochez la case et choisissez **Changer quand même** : ces documents sont alors introuvables depuis
     ce poste jusqu’à ce que leurs fichiers soient remis en place.
   - **Pour les retrouver ensuite** : revenez à l’ancien dossier (**Changer de dossier…**), où leurs fichiers sont restés ;
     corrigez le nouveau dossier ; puis changez de nouveau vers lui : les fichiers manquants sont copiés. Si l’élément
     refusé est le dossier d’un document, ProjectOS vous redemande de cocher la case pour revenir : il n’a pas pu lire la
     copie de travail qui s’y trouve peut-être.
   - **Disque monté sans lettre de lecteur dans le nouveau dossier** : tant que ce dossier n’est pas en usage, il ne peut
     pas y être autorisé. Retirez le point de montage et remettez un dossier ordinaire ; ou changez quand même, autorisez
     ce dossier sur ce poste (partie **Paramètres**, rubrique **Dossiers à autoriser**), revenez à l’ancien dossier, puis
     au nouveau : ses documents y sont alors copiés.
2. Les documents générés, importés ou versionnés sont ensuite écrits dans ce dossier, et lus depuis lui.
3. **Ranger de nouveau les documents dans l’Espace de travail** : les fichiers sont recopiés dans l’Espace de travail, avec les mêmes contrôles.
   Le retour est **refusé s’il manque dans l’Espace de travail une version enregistrée**, par exemple parce que son fichier a été
   refusé : la liste le dit, et « Changer quand même » n’y change rien. Si seule une copie de travail est refusée, la case
   et « Changer quand même » sont proposés. Après un « Changer quand même » depuis l’Espace de travail, le retour réussit sans rien
   demander : les fichiers étaient restés dans l’Espace de travail.

Seuls les documents et les modèles sont concernés : les pièces jointes de réunion, les fichiers d’import et les
enregistrements restent dans l’Espace de travail. ProjectOS ne synchronise aucun fichier.

**Si le dossier est injoignable** (lecteur réseau coupé, dossier déplacé) : l’Espace de travail s’ouvre quand même, l’écran signale
« dossier injoignable », les documents ne peuvent pas être lus, et **toute écriture de document est refusée** — rien
n’est jamais écrit dans l’Espace de travail à la place.

**Si le serveur se coupe pendant un enregistrement**, le message dit que rien n’est enregistré. Un fichier a pu arriver quand même dans
le dossier. Dès que le dossier répond, Project OS le retire ou remet l’ancien contenu. Un fichier que quelqu’un a modifié entre-temps
reste tel quel. L’ancien contenu est alors mis de côté dans l’Espace de travail. Le Journal le dit, et dit où.

**Limites** :

- **Pas de coédition ni de verrou entre postes** : deux postes qui modifient le même fichier en même temps ne sont pas
  protégés l’un de l’autre.
- **Le dossier est sauvegardé par l’entreprise, pas par ProjectOS.** Une sauvegarde de l’Espace de travail n’inclut pas ces
  fichiers (message « N documents non inclus »). Restaurer une sauvegarde ne les rend pas : la restauration est refusée sur un
  poste qui n’a pas réglé le « Dossier des documents » de cet Espace de travail (et refusée en « copie »).
  Une sauvegarde d’un Espace de travail dont les documents sont dans le dossier partagé ne se restaure pas « comme copie ».
  Les chemins prévus sont la restauration « à l’identique » et l’ouverture du dossier sur un poste neuf (le dossier est
  demandé à l’accueil).
- Les **droits** sur les fichiers sont ceux du partage de l’entreprise : ProjectOS n’empêche pas l’Explorateur de lire ou de
  modifier le dossier.
- Avec un chemin réseau Windows (`\\serveur\partage`), essayez d’abord avec un dossier vide, puis **Contrôler le dossier**. La casse et
  les chemins longs demandent de l’attention. Importer un
  fichier choisi sur un serveur qui se coupe peut encore faire attendre Project OS.
- Poste neuf : quand la sauvegarde restaurée range les documents dans
  le dossier partagé de l’entreprise, l’écran **demande ce dossier sur ce poste** (choix du dossier, contrôle : joignable
  et inscriptible, hors de l’Espace de travail), le règle pour l’Espace de travail créé, puis l’ouvre en relisant les documents dans le
  partage. Sans ce dossier, la restauration est refusée : rien n’est créé.
- Accueil : quand l’ouverture d’un Espace de travail déjà présent sur ce poste échoue parce que ses fichiers de
  documents manquent dans son dossier, l’écran d’accueil propose « Les documents de cet Espace de travail sont-ils dans un dossier
  partagé de l’entreprise ? » (champ et « Parcourir… ») au lieu de l’impasse ; le message d’origine reste lisible dans
  l’invite. Le dossier est refusé s’il ne contient pas le fichier de document manquant (un fichier réellement perdu n’est
  pas pris pour un dossier non réglé), puis contrôlé comme ailleurs ; il n’est écrit dans les réglages du poste qu’après
  l’ouverture réussie. Avec un dossier réglé, il ne recrée plus de copie locale des documents dans l’Espace de travail (le réglage est conservé) ;
  sans réglage, rien ne change. Le refus de la restauration en copie est **gardé**, avec un avertissement avant la validation ; la réouverture automatique du dernier Espace de travail au démarrage n’affiche pas
  l’invite (elle passe par l’accueil, où l’Espace de travail s’ouvre alors par le chemin ci-dessus).

## Formats pris en charge

Rubrique **Types de fichiers lus** (partie **Paramètres**, ancien nom « Formats pris en charge ») : ce que l’application sait importer, prévisualiser, générer, exporter, modifier dans
Project OS et diffuser, format par format, avec son état (« pris en charge », « partiellement pris en charge », « à faire »,
« écart bloquant »). Une opération indispensable que Project OS ne sait pas encore faire serait marquée « écart bloquant » ; la
ligne au-dessus des tableaux dit aujourd’hui « Aucun écart bloquant » : modifier un classeur Excel et une présentation
PowerPoint est « partiellement pris en charge » (valeurs des cellules sans formule ; texte des diapositives, des tableaux et
des notes). « Diffuser » est pour l’instant le geste « Exporter une
copie… » du menu « … » de la version, sur la page du document (par exemple « Exporter une copie (.xlsx)… ») : une copie à
l’identique de la version, à l’emplacement choisi, sans envoi par messagerie. Dans un document Word, les commentaires et les
révisions sont listés en lecture seule (auteur, date, texte) et les passages qui en portent sont montrés verrouillés avec leur
motif ; ils ne sont ni acceptés ni refusés dans Project OS. Avant de diffuser un fichier produit ici, ouvrez-le une fois dans Word,
Excel ou LibreOffice. Cet écran fait foi.

![Formats pris en charge](images/l02-formats.webp)
