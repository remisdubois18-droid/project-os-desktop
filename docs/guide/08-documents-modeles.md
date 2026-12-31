# 8. Documents et modèles

[Retour au sommaire](README.md)

Le volet **Documents** d’un projet garde ses notes, ses livrables et ses fichiers, avec toutes leurs versions.
Un **modèle** est un document à trous que Project OS remplit avec les données du projet.

Dans la rubrique **Documents** du projet, tout part du bouton **Ajouter**, en haut à droite. Il ouvre une liste :

| Vous voulez… | Dans la liste, choisissez |
|---|---|
| Écrire un texte dans l’application | **Écrire une page** |
| Ranger un fichier que vous avez déjà | **Ajouter un document…** |
| Ranger plusieurs fichiers, ou faire une tâche d’un courriel | Rien : glissez-les sur la page |
| Faire une note de cadrage ou un autre livrable courant | **Créer un livrable (note de cadrage…)** |
| Remplir un de vos modèles | **Générer un document** |
| Faire un document par ligne d’une liste | Pas dans cette liste : le menu « … » au-dessus des documents, puis **Générer depuis une liste…** |

Vos modèles se créent et se rangent dans la partie **Studio** du menu, rubrique **Modèles** :
voir [Tous vos modèles au même endroit](#tous-vos-modèles-au-même-endroit).

**À savoir :** la rubrique **Documents** paraît si la méthode du projet a un type de document. Parmi les méthodes fournies, seul
« Tableau libre » n’en a pas. Un projet resté sur une ancienne version de sa méthode peut aussi ne pas en avoir.
Changez alors la version de sa méthode : voir [Méthodes et Studio](03-methodes-studio.md).

## Écrire une page

Vous écrivez une note, un mode d’emploi ou une liste de contrôle sans quitter Project OS.

1. Cliquez sur **Ajouter**, puis sur **Écrire une page**, et donnez le **Titre de la page**.
2. Choisissez un **Point de départ** : page vide, note, mode d’emploi, comparaison ou liste de contrôle.
   Vos propres modèles de page suivent.
3. Cliquez sur **Créer la page**. Elle s’ouvre, prête à écrire.
4. Écrivez, puis cliquez sur **Enregistrer comme version 2** ou tapez Ctrl + S. Le bouton porte le numéro de la version suivante.

Pour reprendre la page un autre jour :

1. Dans la liste des documents, cliquez sur la page.
2. Cliquez sur **Modifier dans Project OS** : la page s’affiche plus bas, prête à écrire.

Pour la relire sans l’ouvrir en écriture : menu **…** au bout de la ligne de sa version, puis **Lire dans Project OS**.

**À savoir :**

- La page est un vrai fichier Word (`.docx`) : elle s’ouvre aussi sans Project OS.
- Les versions précédentes ne changent pas. La **Note de version** est facultative.
- Après Ctrl + S, vous continuez d’écrire. **Terminer** revient à la lecture.
- **Fermer sans enregistrer** demande confirmation, puis abandonne ce que vous venez d’écrire.
- L’application s’est arrêtée pendant que vous écriviez ? À la réouverture, cliquez sur **Reprendre ce texte**.
- Selon le projet, la fenêtre demande aussi le **Type de document** et le dossier (**Rangée dans**).

### Ajouter un bloc

Une page est une suite de blocs : titres, paragraphes, listes, tableaux, images.

- Tapez « / », puis quelques lettres, par exemple « /tab ». Choisissez le bloc avec les flèches et Entrée.
- Ou cliquez sur **Insérer**, au-dessus de la page : la liste est la même.

![Page en cours d’écriture, avec « /tab » et le choix Tableau](images/img-page.webp)

Vous pouvez aussi taper un signe au début d’une ligne, puis une espace :

| Signe | Résultat |
|---|---|
| `#`, `##` ou `###` | Un titre, du plus grand au plus petit |
| `-` | Une liste à puces |
| `1.` | Une liste numérotée |
| `[]` | Une case à cocher |
| `>` | Une citation |
| `---` | Un trait de séparation |

La liste propose aussi un encadré, du code et un saut de page.

Pour changer un bloc déjà écrit, placez-vous dedans et ouvrez le premier menu au-dessus de la page. Il montre la forme du bloc :
**Texte**, **Titre 1**, **Liste à puces**… Choisissez-en une autre.

Pour cocher une case, cliquez dessus ou tapez Ctrl + Entrée.

### Citer une tâche, un risque ou un jalon

1. Dans un paragraphe ou une liste, tapez « @ », puis le début d’un titre ou une référence.
2. Choisissez la fiche avec les flèches et Entrée.

![Une page où « @ » propose une action du projet](images/d1080-01-choix.webp)

À la lecture, un clic sur la citation ouvre la fiche. Pendant l’écriture, faites Ctrl + clic.
La fiche montre à son tour, sous **Cité dans**, les pages du projet qui la citent.

**À savoir :** la page garde le titre du jour où vous l’avez citée. Un export en PDF ou une impression n’en gardent que le texte.

### Déplacer, dupliquer ou supprimer un bloc

Passez la souris sur un bloc : une poignée apparaît à sa gauche.

- Glissez la poignée pour déplacer ce bloc.
- Cliquez dessus pour **Ajouter une ligne dessous**, **Dupliquer**, **Monter**, **Descendre** ou **Supprimer**.
- Au clavier, Alt et les flèches haut ou bas déplacent le bloc.
- Tab décale un élément de liste vers la droite, Maj + Tab vers la gauche.

Pour déplacer plusieurs blocs à la fois, sélectionnez-les, puis servez-vous du menu de la poignée ou du clavier.

### Mettre en forme

Les boutons sont au-dessus de la page.

- **Gras, italique, souligné, barré.** Sélectionnez les mots, puis cliquez. Ctrl + B, Ctrl + I et Ctrl + U font de même.
- **Lien.** Sélectionnez les mots, cliquez sur **Lien** ou faites Ctrl + K, puis donnez l’adresse.
- **Couleur.** Le menu **Couleur** colore les mots choisis ou les surligne. **Sans couleur** enlève les deux.
- **Alignement.** Le menu suivant montre le choix du moment, par exemple **À gauche**. Ouvrez-le pour prendre **Au centre**, **À droite** ou
  **Justifié**.
- **Annuler et rétablir.** Les deux flèches de la barre, ou Ctrl + Z et Ctrl + Y, valent pour toute la page, tableaux compris.

À partir de deux titres, un **Plan** s’affiche à gauche : un clic mène à la partie.
Sous la page, vous lisez le nombre de mots, et **Raccourcis** rappelle les touches utiles.

**À savoir :** un titre s’aligne, mais ne se colore pas. Les liens et les couleurs se posent dans un paragraphe ou une liste.

### Images et tableaux

Pour ajouter une image PNG ou JPEG, cliquez sur **Insérer**, puis **Image**. Vous pouvez aussi la coller ou la déposer dans la page.
Sous l’image, remplissez trois champs :

- **Description de l’image** : ce qu’elle montre, pour qui ne la voit pas.
- **Taille de l’image** : du quart de la page à toute la largeur.
- **Place de l’image** : à gauche, au centre ou à droite.

Dans un tableau, écrivez dans les cases. Entrée passe à la case du dessous et ajoute une ligne à la fin.
**Ajouter une ligne** et **Ajouter une colonne** sont sous le tableau. Une croix enlève une ligne ou une colonne.

**À savoir :**

- Une grande photo est réduite. Le lieu et l’appareil, cachés dans le fichier, sont retirés.
- Une image peut peser 20 Mo au plus.
- Une image placée dans une ligne de texte, flottante ou rognée se change dans Word ou LibreOffice.

### Placer une liste ou un graphique du projet

Votre page montre les données du projet sans les recopier : les tâches encore ouvertes, les risques, ou un graphique.

1. Placez le curseur où la liste doit venir.
2. Cliquez sur **Insérer**, puis **Liste du projet** ou **Graphique du projet**. Ou tapez « / », puis « liste » ou « graph ».
3. Choisissez ce qu’elle montre. L’aperçu suit chaque choix.
4. Cliquez sur **Ajouter**.

Pour une liste, choisissez une **Vue** du projet, les colonnes, l’ordre et le nombre de lignes.
Pour un graphique, les réglages sont ceux du tableau de bord : des barres, une courbe, un nombre ou un tableau.
**Régler…** change ces choix plus tard, pendant que vous écrivez.

Quand le projet change :

- La dernière version de la page montre les données du moment, dès que vous l’ouvrez.
- Un bandeau vous prévient que le fichier Word garde les anciennes. **Mettre le fichier à jour** enregistre une nouvelle version.
- Enregistrer la page met aussi ces données à jour.

**À savoir :**

- Dans Word, la liste est un vrai tableau et le graphique un vrai graphique. La date des données est écrite dessous.
- Dans Word, ces données ne se retouchent pas : elles se changent dans le projet.
- Une version ancienne garde ses données. Un export aussi : il reprend celles du fichier.
- Vous ne pouvez pas modifier la page, ou le projet est clôturé ? Vous voyez les données du fichier, avec leur date.
- Dans LibreOffice, gardez le titre et la date du bloc : ils servent à le reconnaître au retour.
- Le fichier contient ce que vous voyez, vous. Relisez-le avant de le donner à quelqu’un.
- Une page reprise dans un autre projet garde ses anciennes données. **Régler…** la relie à ce projet.
- Une page contient au plus 30 listes et graphiques, et une liste 200 lignes.

### Coller un texte

Un texte copié ailleurs arrive sans sa mise en forme. Ses listes, ses cases et ses tableaux sont reconnus.
Un passage copié d’une page Project OS garde sa mise en forme.

### Partir d’un fichier

Vous transformez un texte existant en page : Markdown, texte simple, page web ou OpenDocument (`.odt`).

1. Dans la fenêtre **Écrire une page**, cliquez sur **Partir d’un fichier…**.
2. Lisez ce que la fenêtre annonce sous le nom du fichier.
3. Vérifiez le titre, puis cliquez sur **Créer la page**.

La mise en forme courante est reprise : titres, listes, tableaux, gras et liens. Votre fichier n’est pas modifié.

**À savoir :** ce qui ne peut pas être repris est annoncé avant la création. Par exemple, une image est remplacée par sa description.

Pour enregistrer une page dans l’un de ces formats, voir « Formats ouverts », plus loin dans ce chapitre.

## Ajouter un document

Vous rangez dans le projet un fichier que vous avez déjà : PDF, image, Word, Excel, PowerPoint, texte…

1. Cliquez sur **Ajouter**, puis sur **Ajouter un document…**. Choisissez le fichier avec **Parcourir…**.
2. Corrigez le **Titre du document** si besoin. Il est proposé d’après le nom du fichier.
3. Choisissez le **Type de document**, si la méthode en a plusieurs.
4. Cliquez sur **Ajouter**.

Le fichier est copié dans l’Espace de travail et devient la version 1. Votre original n’est pas modifié.
**Voir ici** l’affiche.

Pour ranger tout un dossier d’un coup, voir [Importer un projet déjà commencé](10-import.md).

**À savoir :**

- **Chemin tapé à la main.** Une fenêtre demande « Autoriser Project OS à lire ce fichier ? » : cliquez sur **Autoriser**.
  Un fichier du réseau se choisit avec **Parcourir…**.
- **Raccourci.** Choisissez le fichier lui-même : un raccourci est refusé.
- **Programme ou script.** Un fichier comme `.exe`, `.bat`, `.js` ou `.lnk` est refusé et jamais ouvert.
- **Taille.** Il n’y a pas de limite. Le texte d’un très gros fichier n’est pas trouvé par la recherche.
- **Aperçu.** Un PDF ou une image PNG ou JPEG s’affiche sans autre logiciel. Pour un fichier Word, Excel ou PowerPoint, il faut
  LibreOffice ou Microsoft Office sur votre poste. Un dessin Visio, Publisher ou `.odg` demande LibreOffice.

### Glisser des fichiers ou un courriel

Glissez un ou plusieurs fichiers, ou un courriel, depuis un dossier de l’ordinateur. Cela marche sur la page **Documents**, sur la fiche
d’un élément et sur une réunion. Le cadre « Déposez ici » montre l’endroit.

1. Déposez. Une fenêtre montre ce qui a été reçu. Rien n’est encore enregistré.
2. Décochez ce que vous ne voulez pas garder. Pour un courriel, chaque pièce jointe a sa case.
3. Choisissez **Ranger dans les documents** (ou **Joindre…**), ou bien **Créer une tâche**.
4. Pour une tâche, vérifiez le **Titre**, le **Responsable**, l’**Échéance** et la **Description**, puis cliquez sur **Créer la tâche**.
   Les fichiers cochés deviennent ses pièces jointes.

![Un courriel déposé : ses pièces à cocher et la tâche à créer](images/d930-02-courriel-en-tache.webp)

Sans glisser : en bas de la page, cliquez sur **choisissez-le sur l’ordinateur…**. La même fenêtre s’ouvre.

**À savoir :**

- **Courriel.** Un fichier `.eml` ou `.msg` est lu : l’objet devient le titre, le texte devient la description. Les images du texte, comme
  un logo de signature, ne sont pas cochées.
- **Courriel joint à un autre.** Cliquez sur **Lire ce courriel**, à côté de son nom : la fenêtre passe à ce message, et vous en faites une
  tâche. **Revenir au courriel déposé** ramène au premier.
- **Depuis la messagerie.** Si rien n’arrive, enregistrez d’abord le courriel dans un dossier, puis glissez ce fichier.
- **Depuis une fiche ou une réunion.** La tâche créée lui est reliée.
- **Contenu reçu de l’extérieur.** Un programme est refusé, même joint à un courriel. Un fichier Office s’ouvre d’abord en mode protégé.
- **Bornes.** 20 fichiers à la fois, 100 Mo par fichier, 200 Mo en tout. Un élément porte 20 pièces jointes au plus.
- **Un fichier refusé** n’arrête pas les autres : il est nommé, avec la raison. **Réessayer** ne refait que ce qui manque.

### Les anciens formats de Microsoft Office

Un fichier `.doc`, `.xls` ou `.ppt` est converti en `.docx`, `.xlsx` ou `.pptx` au moment de l’ajout.
La conversion utilise LibreOffice ou, sous Windows, Word, Excel ou PowerPoint. Sans eux, l’ajout est refusé et rien n’est créé.

Le fichier d’origine est gardé avec la version. Dans le tableau **Versions** de la page du document, ouvrez le menu
**…** de la ligne, puis **Exporter l’original (.doc)…**. Project OS en écrit une copie identique où vous voulez, hors de l’Espace de travail.

**À savoir :** `.dot`, `.xlt`, `.xlsb`, `.pot` et `.pps` sont convertis de la même façon.

## Créer un livrable

Project OS prépare un modèle fourni, le remplit avec les données du projet et ouvre le document à compléter.

1. Cliquez sur **Ajouter**, puis sur **Créer un livrable (note de cadrage…)**.
2. Choisissez le livrable, puis cliquez sur **Créer ce livrable**.
3. La fenêtre nomme parfois des parties vides de la fiche projet. **Générer quand même** les laisse à compléter dans le document.
   **Remplir la fiche projet** ouvre la fiche.
4. Dans le document ouvert, cliquez sur **Modifier dans Project OS**.
5. Remplacez les mentions « À rédiger : … » et « À compléter : … », puis enregistrez la nouvelle version.

| Livrable | Ce qu’il contient |
|---|---|
| **Note de cadrage** | Contexte, objectifs, périmètre, parties prenantes, risques, jalons, moyens, critères de réussite |
| **Relevé de décisions** | Chaque décision, avec son décideur, sa date et son statut |
| **Procès-verbal de mise en production** | Version, fenêtre, changements, retour arrière prévu, réserves et visas |
| **Dossier d’exploitation** | Service remis, contacts, exploitation courante, réserves suivies, pièces à remettre |

**À savoir :**

- Après avoir rempli la fiche projet, revenez dans **Documents** et choisissez de nouveau **Ajouter**, **Créer un livrable (note de cadrage…)**.
- « À compléter » signale une donnée du projet restée vide. Dans une liste, la case reste vide et le compte rendu la nomme. « À rédiger » signale une partie que vous écrivez vous-même.
- Une donnée absente n’est jamais inventée. Dans un procès-verbal, la décision, sa date et les signataires sont toujours écrits par
  une personne.
- Le procès-verbal et le dossier d’exploitation vous demandent d’abord quelques informations.
- Le tableau des mises en production se remplit seul avec la Méthode simple, la Méthode par phases et « Services et changements ».
  Avec les autres méthodes, remplissez-le dans le document.
- Les réserves sont reprises si la méthode en suit. Le dossier d’exploitation donne pour chacune l’action qui la lève, son responsable et
  son échéance.
- Le modèle utilisé est rangé dans **Modèles de documents**. Si vous l’avez déjà relié et publié, il est repris tel quel.
- Si la fenêtre ne peut pas relier un champ seule, elle le nomme et ne crée rien. Suivez la marche écrite, puis recommencez.

### Le livrable et son jalon

Si la méthode suit des livrables, comme la **Méthode par phases**, le geste crée aussi le livrable du même nom.
Il est rattaché à l’étape en cours et relié au document. Un livrable du même nom encore ouvert est repris.
Selon la méthode, cet élément est un « Livrable », un « Produit », une « Exigence »… La fenêtre le dit.

Avec **Fiche et statut**, passez le document à « Terminé ». Le livrable est validé et compte dans les prérequis du jalon.
Selon la méthode, ce statut s’appelle aussi « Validé » ou « Fourni ».

**À savoir :** un livrable relié à plusieurs documents attend qu’ils soient tous terminés. Rouvrir un document ne rouvre pas le livrable.

Pour suivre et valider vos livrables, voir [Étapes, jalons, changements et clôture](05-phases-jalons.md).

### Remettre le dossier d’exploitation

1. Complétez le dossier, enregistrez-le, puis remettez-le au support.
2. Cliquez sur **Fiche et statut**. Dans le cadre **Visas**, cliquez sur **Ouvrir un circuit de visa**.
3. Ajoutez la personne du support comme relecteur.
4. À sa réponse, cliquez sur **Inscrire le visa reçu : …**, puis donnez la date et la source.

La date ne peut pas être dans le futur. Les visas sont expliqués plus loin dans ce chapitre.

## Générer un document

Vous remplissez un modèle publié avec les données du projet.

1. Cliquez sur **Ajouter**, puis sur **Générer un document**, et choisissez le **Modèle**.
2. Vérifiez le **Titre du document**.
3. Remplissez les champs demandés. Une étoile marque ceux qui sont obligatoires.
4. Cliquez sur **Générer**.

Le document reçoit une référence et une version 1. Le **Compte rendu de génération** liste ce qui manque.
Dans un document texte, ces manques sont surlignés en jaune : remplacez-les par votre réponse.

![Document généré : son statut, ses boutons et ses deux versions](images/img-document.webp)

**À savoir :**

- **Autres informations (facultatif)** contient les champs que le modèle n’utilise pas.
- Si le modèle reprend des parties vides de la fiche projet, la fenêtre les nomme. **Remplir la fiche projet** y mène.
- **Reprendre les valeurs d’un autre document (facultatif)** évite de ressaisir : voir « Reprendre les valeurs d’un document », plus loin.
- **Version du modèle** paraît si plusieurs versions sont publiées. La dernière est choisie.
- Sans modèle prêt, la fenêtre propose **Créer une note de cadrage** ou **Autre modèle fourni…**.
- **Régénérer depuis le modèle**, dans le menu **…** à droite de **Fiche et statut**, crée une nouvelle version avec les données du jour. Vos parties rédigées restent dans la version
  précédente.

### Un document par ligne d’une liste

Vous faites d’un coup dix invitations ou vingt fiches, à partir d’un classeur (`.xlsx`, `.ods`) ou d’un fichier CSV.
Il faut d’abord un modèle : voir « Préparer un modèle », plus bas.

1. Dans le modèle, donnez aux champs le nom des colonnes, par exemple `{{Nom}}`. Pour « Code postal », écrivez `{{Code_postal}}`.
2. Sur la fiche du modèle, cliquez sur **Remplir les autres champs depuis une liste**, enregistrez les liens, puis publiez.
3. Dans le projet, ouvrez le menu « … » au-dessus des documents, puis **Générer depuis une liste…**.
4. Choisissez le **Modèle**, la **Liste (classeur ou CSV)** et, s’il y en a plusieurs, la **Feuille**.
5. Choisissez la colonne du **Titre de chaque document** et relisez les premières lignes.
6. Cliquez sur **Générer 12 documents**. Le bouton dit le nombre.

**À savoir :**

- La fenêtre dit quelle colonne remplit quel champ, et quelles colonnes ne servent pas.
- Chaque document s’appelle comme le modèle, suivi de la valeur de la colonne choisie.
- Les autres champs demandés dans la fenêtre valent pour tous les documents.
- Une date, une heure, un pourcentage ou un code postal s’écrit comme votre classeur l’affiche.
- Une cellule vide est signalée dans le document. Si le champ est aussi relié au projet, la donnée du projet est gardée.
- Une liste a 500 lignes au plus. Tous les documents sont créés, ou aucun.

## Tous vos modèles au même endroit

La page **Modèles** de la partie **Studio** crée et range tout ce que vous réutilisez d’un projet à l’autre.

![Page « Modèles » : ce qu’on peut créer, puis la liste de tous les modèles](images/img-creer.webp)

**En haut**, cliquez sur ce que vous voulez créer :

| Carte | Pour | Où en lire plus |
|---|---|---|
| **Word**, **Excel**, **PowerPoint** | Un document à trous, rempli par le projet | [Créer un modèle dans Project OS](#créer-un-modèle-dans-project-os) |
| **Message** | Un mail ou un message Teams | [Créer un modèle de message](#créer-un-modèle-de-message) |
| **Projet** | Les tâches, les durées et les rôles d’un futur projet | [Chapitre 4](04-projets-vues.md#partir-dun-modèle-de-projet) |
| **Schéma** | Une carte d’idées, une procédure, un organigramme, un tableau blanc | [Chapitre 18](18-schemas.md#préparer-des-modèles-de-schémas) |
| **Page**, **Rapport**, **Sondage**, **Tâche** | Un point de départ pour chaque projet | [Plus bas](#modèles-de-page-de-rapport-de-sondage-et-de-tâche) |
| **Abaque** | Estimer la charge d’un travail d’après sa taille et sa complexité | [Plus bas](#abaques--estimer-une-charge) |

**Dessous**, tous vos modèles sont dans une seule liste. Cherchez un mot, cliquez sur une sorte, ou rangez-les par nom.
Un clic sur un modèle l’ouvre. Son menu **…** propose :

| Geste | Ce qu’il fait |
|---|---|
| **Renommer…** | Change son nom |
| **Dupliquer** | Ajoute une copie à la liste |
| **Versions précédentes…** | Montre ce qu’il contenait avant. **Reprendre cette version** y revient ; **Tout effacer…** les retire de cet ordinateur |
| **Exporter…** | Écrit le modèle dans un fichier, pour un autre ordinateur |
| **Proposer à l’équipe…** | Le donne à vos collègues, si vous travaillez en équipe |
| **Archiver** | Le retire des choix, sans l’effacer. **Afficher les modèles archivés** permet de le restaurer |

**Pour reprendre un modèle venu d’un autre ordinateur :**

1. Cliquez sur **Importer un modèle…**, puis sur **Un modèle de Project OS…**.
2. Choisissez le fichier `.posmodele`.
3. Lisez ce qu’il contient, puis cliquez sur **Garder ce modèle**.

**À savoir :**

- Les vingt dernières versions d’un modèle sont gardées, sur cet ordinateur seulement.
- Pour Word, Excel et PowerPoint, les versions et l’export du fichier sont dans la fiche du modèle.
- Un modèle de projet ou de tâche a besoin de sa méthode. Si elle manque sur l’autre ordinateur, Project OS le dit.

## Préparer un modèle

Un modèle se prépare une fois, puis sert à tous les projets qui suivent sa méthode.

1. Créez un modèle dans Project OS, ou ajoutez-en un, fourni ou à vous.
2. Placez-y les données du projet.
3. Relisez l’aperçu, puis publiez.

### Créer un modèle dans Project OS

1. Dans la partie **Studio**, ouvrez **Modèles** et cliquez sur **Word**, **Excel** ou **PowerPoint**.
2. Donnez le **Nom du modèle** et choisissez un **Point de départ**. La méthode de la plupart de vos projets est déjà choisie.
3. Cliquez sur **Créer et écrire**, puis écrivez le modèle.
4. Pour ajouter un bloc, glissez-le depuis la gauche, ou cliquez dessus.
5. Pour une donnée du projet, cherchez-la à gauche, puis glissez-la à sa place. Un clic la pose au curseur.
6. Cliquez sur **Voir avec un vrai projet** pour lire le modèle rempli, avec un exemple ou un de vos projets.
7. Cliquez sur **Publier**. Le modèle est proposé dans les projets de sa méthode, et des méthodes copiées d’elle.

L’écran a trois zones, les mêmes dans Word, Excel et PowerPoint :

- à gauche, les blocs et les données du projet ;
- au centre, la vraie page, la feuille ou la diapositive ;
- à droite, les réglages de ce que vous avez choisi, puis ceux de tout le modèle.

| Modèle | Blocs à glisser | Réglages à droite |
|---|---|---|
| Word | Titre, texte, tableau, image, colonnes, encadré, saut de page | Format et marges, polices et couleurs, taille et place d’une image, aspect d’un tableau |
| Excel | Titre, tableau, total, graphique, couleurs, logo | Aspect, écriture et fond d’une case, largeur, impression en portrait ou en paysage |
| PowerPoint | Titre, texte, tableau, image, graphique, frise, forme, trait, chiffre, schéma | Place, taille et couleurs d’un bloc, fond de la diapositive, notes de l’orateur |

Pour une liste du projet, comme les risques, ouvrez-la à gauche, cochez ses colonnes, puis cliquez sur
**Placer ce tableau**. La ligne se répète pour chaque élément.

![Modèle Word en cours d’écriture, avec le nom du projet placé](images/img-modele-word.webp)

**À savoir :**

- **Enregistrer**, ou Ctrl + S, garde un brouillon. **Terminer** revient à la fiche du modèle, sans publier.
- Les deux flèches du haut, ou Ctrl + Z et Ctrl + Y, annulent et rétablissent vos gestes, même après un enregistrement.
- Pour corriger un modèle, cliquez sur **Modifier dans Project OS** sur sa fiche. Une version publiée ne change pas : un brouillon la suit.
- L’application s’est arrêtée pendant que vous écriviez ? Rouvrez le modèle, puis cliquez sur **Reprendre ce texte**.
- Le modèle est un vrai fichier : il s’ouvre aussi sans Project OS.
- Une donnée s’affiche par son nom, entre « ‹ » et « › ». Dans le document produit, sa valeur la remplace.
- L’aperçu a besoin de LibreOffice ou d’Office pour montrer les pages. Sans eux, il montre le texte rempli.
- Une longue liste continue sur les diapositives suivantes, avec son en-tête. Chaque diapositive porte son numéro.
- Dans Word, un tableau rempli par une liste donne à chaque colonne la place de son contenu. Si les mots ne tiennent pas, son texte se
  réduit un peu, jusqu’à 7,5 points. Une largeur, une taille ou un style choisis restent. Pour des colonnes égales, choisissez le tableau et décochez
  **Adapter les colonnes et la taille du texte au contenu d’une liste**.
- Dans Word et Excel, les titres d’un long tableau reviennent en haut de chaque page imprimée. Un classeur tient dans la largeur de la page.
- Un modèle Word, Excel ou PowerPoint importé se modifie aussi ici : son texte et ses cases, pas toute sa mise en page.

### Ajouter un logo, un en-tête ou des images

**Dans un modèle Word :**

1. Au-dessus de la page, cliquez sur **Ajouter un en-tête**. Au-dessous, cliquez sur **Ajouter un pied de page**.
2. Écrivez à gauche, au centre ou à droite. Une donnée du projet s’y place comme dans la page.
3. Appuyez sur Entrée pour une nouvelle ligne.
4. **Numéro de page** ajoute le numéro, seul ou sous la forme « Page … sur … ». **Ajouter un logo** pose une image à gauche.

**Dans un modèle PowerPoint :**

- Sous **Toute la présentation**, **Ajouter un logo** le met sur toutes les diapositives.
- **+ Diapositive**, puis **Image**, donne une diapositive avec une image et sa légende.
- **Ajouter une image à côté** pose une image près du texte.

**Dans un modèle Excel :** glissez **Logo** sur une case. Déplacez-le ensuite à la souris.

**À savoir :**

- Une image est en PNG ou en JPEG. Une présentation en compte 20 au plus, logo compris.
- Un en-tête venu de Word reste tel quel tant que vous ne cliquez pas sur **Le remplacer par un texte écrit ici**.

### Composer une diapositive libre

Sur une diapositive libre, vous placez chaque bloc où vous voulez.

1. Dans un modèle PowerPoint, cliquez sur **+ Diapositive**, puis sur **Diapositive libre**.
2. Choisissez une disposition toute prête, ou glissez un bloc depuis la gauche.
3. Glissez un bloc pour le déplacer. Tirez un de ses coins pour l’agrandir.
4. Cliquez sur un bloc : ses réglages s’affichent à droite. Un second clic ouvre son texte.

Un bloc lâché sur une diapositive toute prête la rend libre : son contenu garde sa place, et se déplace à son tour.
Pour changer l’ordre des diapositives, glissez leurs vignettes, en bas.

| Bloc | Ce qu’il montre |
|---|---|
| **Texte** | Vos phrases et les données du projet, avec une taille, une couleur et un fond |
| **Titre**, **Chiffre** | Un texte déjà grand et en couleur |
| **Image** | Une image PNG ou JPEG |
| **Forme** | Un rectangle, un ovale ou une flèche, avec du texte |
| **Trait** | Une ligne ou une flèche fine |
| **Tableau** | Un tableau que vous remplissez |
| **Graphique** | Les risques, les actions ou une autre liste, comptés par statut, par responsable… |
| **Frise** | Les étapes et leurs dates, sur une ligne |
| **Schéma** | Un de vos modèles de schéma, sous forme d’image |

Le graphique et la frise se remplissent avec le projet, à chaque création du document. À l’écran, vous en voyez un exemple.

![Diapositive libre : trois messages et la frise des étapes](images/img-diapositive-libre.webp)

**Au clavier :** les flèches déplacent le bloc choisi, et Maj avec une flèche change sa taille. Entrée ouvre son texte. Suppr le retire.

**À savoir :**

- Une diapositive compte 40 blocs au plus, et une frise 12 étapes, moins si son bloc est étroit. Au-delà, la frise dit combien d’étapes ne sont pas montrées.
- Dans PowerPoint, l’aspect du graphique se change, mais pas ses chiffres : ils viennent du projet.
- Gardez de la place sous un tableau du projet : il grandit avec la liste. Au-delà, il continue sur une autre diapositive.
- Un schéma placé est une image. S’il change ensuite, placez-le de nouveau.

### Donner la même allure à tous vos documents

La charte réunit le logo, les couleurs, les polices, l’en-tête et le pied de page de vos documents.

1. Dans la partie **Studio**, ouvrez **Charte**.
2. Partez d’une allure : **Sobre**, **Classique** ou **Affirmé**.
3. Changez les couleurs et les polices, puis ajoutez votre logo. L’aperçu suit vos choix.
4. Écrivez l’en-tête et le pied de page.
5. Cliquez sur **Enregistrer la charte**.

![Page « Charte » : les réglages, et leur aperçu sur une page et une diapositive](images/img-charte.webp)

La charte s’applique ensuite :

- aux nouveaux modèles Word, Excel et PowerPoint, sauf si vous décochez **Avec la charte de vos documents** ;
- aux PDF que Project OS produit ;
- au diaporama d’un point d’avancement.

Un modèle déjà écrit garde son aspect. Pour en changer un seul, ouvrez-le, puis cliquez sur **Appliquer la charte…**. Pour les changer tous,
cliquez sur **Appliquer à tous vos modèles…**, dans la page de la charte. Un modèle publié reste en service tel quel : relisez son brouillon, ou
cliquez sur **Publier avec la charte**. Ces boutons ne valent que pour les modèles créés dans Project OS.

**À savoir :**

- Dans Excel, seules la couleur et les polices changent.
- Une police absente d’un ordinateur y est remplacée par une autre.
- Une liste exportée en Excel prend la couleur et les polices sur sa première ligne.
- Les pages écrites dans un projet ne prennent pas la charte.
- En équipe, la charte est commune. Un administrateur la règle.
- En rejoignant une équipe, vous perdez votre propre charte. Gardez votre logo dans un fichier.

### Calculer dans un modèle Excel

Les nombres, les montants, les pourcentages et les dates du projet arrivent dans Excel comme de vraies valeurs : ils se trient et s’additionnent.

1. Choisissez une case au-dessus de la liste, ou sous des nombres.
2. Cliquez sur **Calcul**, puis sur **Total de la colonne**, ou écrivez le calcul : `=SOMME(C6:C6)`. Dans une liste, il compte toutes les
   lignes ajoutées.
3. À droite, dans **Écriture**, choisissez au besoin un montant, un pourcentage ou une date.

| Vous voulez | Écrivez |
|---|---|
| L’écart entre deux colonnes | `=B6-C6` |
| La part d’un total | `=B6/SOMME(B6:B6)` |
| Un mot selon la valeur | `=SI(C6>B6;"Dépassé";"")` |
| Le nombre de lignes terminées | `=NB.SI(D6:D6;"Terminé")` |
| Le montant d’une seule catégorie | `=SOMME.SI(A6:A6;"Matériel";B6:B6)` |

Dans la ligne d’une liste, le calcul se refait sur chaque ligne. Les fonctions acceptées sont `SOMME`, `MOYENNE`, `NB`, `NBVAL`, `MIN`, `MAX`,
`NB.SI`, `SOMME.SI`, `MOYENNE.SI`, `SI`, `ET`, `OU`, `ARRONDI` et `ABS`. Une autre formule reste du texte, et l’écran vous le dit. Ajoutez-la
dans Excel, puis importez le fichier. Un tableau copié d’Excel se colle case par case.

### Colorer des cases selon leur valeur

1. Dans un modèle Excel, choisissez une case de la colonne, puis cliquez à gauche sur **Couleurs**.
2. Dans **Quand la valeur**, choisissez la condition : au-dessus d’un nombre, égale à un mot, date dépassée, et d’autres.
3. Écrivez la **Valeur**. Une case fonctionne aussi : `=B6` compare chaque ligne à sa colonne B.
4. Choisissez la **Couleur**. Cochez **Toute la ligne** pour colorer la ligne entière.

Un dégradé ou une barre montre d’un coup d’œil les plus grandes valeurs. Quand deux couleurs conviennent, la première de la liste l’emporte.

### Ajouter un graphique dans un modèle Excel

1. Choisissez une case de la colonne à montrer, puis cliquez à gauche sur **Graphique**.
2. Choisissez sa **Forme** : colonnes, barres, courbe ou secteurs. Donnez-lui un **Titre**.
3. Vérifiez **Cases des noms** et **Cases des valeurs**. Pour comparer deux colonnes voisines, citez-les ensemble, comme `B6:C6`.
4. Glissez le graphique à sa place sur la feuille, puis cliquez sur **Voir avec un vrai projet**.

C’est un vrai graphique Excel : changez un nombre dans le fichier, il se redessine. Dans une liste, il montre toutes les lignes ajoutées.

**À savoir :**

- Un calcul, une couleur ou un graphique ne lit que sa propre feuille.
- Une date est dépassée par rapport au jour où le fichier est ouvert.

### Créer un modèle de message

1. Dans la partie **Studio**, ouvrez **Modèles** et cliquez sur **Message**.
2. Donnez un nom, puis partez d’un message vide ou d’un exemple fourni.
3. Écrivez l’**Objet** et le **Message**. Cliquez sur une donnée, à droite, pour la placer.
4. Relisez l’aperçu : il montre un projet imaginaire, en mail, pour Teams ou pour Word.
5. Cliquez sur **Enregistrer et terminer**.

![Modèle de message : l’objet, le texte et les données à placer](images/img-modele-message.webp)

Le modèle est proposé dans la rubrique **Communications** de chaque projet, volet **Réunions et communication**, au besoin sous **Voir … de plus** : voir
[Communications](15-communications.md).
Pour le retrouver, ouvrez **Modèles** dans la partie **Studio**.

Dans une équipe, il reste sur votre ordinateur tant que vous n’avez pas cliqué sur **Proposer à l’équipe…**.

### Essayer avec un exemple

Tant qu’aucun modèle n’est prêt, la rubrique **Documents** du projet propose **Ajouter le modèle d’exemple**.
Ce « Tableau de suivi (exemple) » est déjà relié et publié. Il liste les actions avec leur responsable, leur échéance et leur statut.
La fenêtre **Générer un document** s’ouvre ensuite : il ne reste qu’à générer.

**À savoir :** avec la **Méthode vierge**, l’exemple n’est pas proposé, car ses actions n’ont pas de responsable.

### Partir d’un modèle fourni

1. Dans **Modèles**, ouvrez **Modèles de documents**, puis cliquez sur **Partir d’un fichier ou d’un exemple…**.
2. Sous **Partir d’un exemple fourni**, regardez un modèle avec **Aperçu**.
3. Cliquez sur **Ajouter à mes modèles**. Vous obtenez une copie à vous, sans méthode.
4. Sous **Méthode du modèle**, désignez la méthode et cliquez sur **Choisir la méthode**. Reliez ensuite ses champs.

| Modèle fourni | À quoi il sert |
|---|---|
| Note | Un texte court : objet et contenu |
| Compte rendu | Un texte suivi d’une liste d’éléments |
| Tableau de suivi | Une liste avec responsable, échéance et statut |
| Note de cadrage | Lancer un projet |
| Fiche projet | Présenter le projet : dates, objectifs, budget envisagé, étape en cours, prochaines actions |
| Procès-verbal de recette | Conclure une campagne de recette |
| Bilan de projet | Clore un projet : objectifs, étapes, écarts, budget, enseignements |
| Relevé de décisions | Lister les décisions |
| Procès-verbal de mise en production | Tracer une mise en production et la décision prise |
| Dossier d’exploitation | Remettre un service au support |

**À savoir :**

- Le procès-verbal de recette se crée depuis la rubrique **Recette** : voir
  [Étapes, jalons, changements et clôture](05-phases-jalons.md).
- Le bilan reprend les étapes, le budget et le nombre d’éléments en retard, terminés et ouverts. Il garde les chiffres du jour où vous
  le générez.
- Pour un relevé complet, gardez le filtre **Tous** sur la liste des décisions.

### Importer votre propre modèle

Dans Word ou LibreOffice, écrivez le nom d’un champ entre doubles accolades là où une donnée doit venir, par exemple `Projet : {{projet}}`.
Pour une liste, écrivez `{{actions.titre}}` et `{{actions.echeance}}` dans une ligne de tableau : elle se répète pour chaque action.

1. Dans **Modèles**, ouvrez **Modèles de documents**, puis cliquez sur **Partir d’un fichier ou d’un exemple…**, puis **Importer un modèle…**.
2. Choisissez le fichier et vérifiez le **Nom du modèle**.
3. Choisissez la **Méthode** et le **Type de document**, ou laissez ce choix pour plus tard.
4. Cliquez sur **Importer**.

**À savoir :**

- Les fichiers Word, Excel, PowerPoint et LibreOffice sont acceptés. La fenêtre donne la liste exacte.
- Un nom de champ commence par une lettre. Il contient des lettres, des chiffres et « _ », sans espace ni tiret.
- « Échéance » et « echeance » sont deux champs différents.
- La case **Retirer les métadonnées identifiantes** enlève l’auteur et la société cachés dans le fichier. Relisez quand même le texte,
  les noms et les logos avant de partager le modèle.
- Un fichier qui contient des macros ou des objets incorporés est signalé, et l’import demande votre accord. Project OS n’exécute
  jamais une macro.
- Sous **Destination**, gardez « Modèle privé », ou choisissez la bibliothèque de l’Espace de travail, décrite plus bas.

### Montrer une partie selon le cas

Une partie du modèle peut ne paraître que si une donnée est remplie. Écrivez chaque condition seule sur sa ligne :

| Ligne du modèle | Effet |
|---|---|
| `{{si budget}}` | La suite paraît si le budget est rempli |
| `Le budget prévu est de {{budget}}.` | Le texte de la partie |
| `{{sinon}}` | La suite paraît dans le cas contraire (facultatif) |
| `Le budget reste à chiffrer.` | L’autre texte |
| `{{fin si}}` | La fin de la partie |

Trois autres conditions sont possibles :

- `{{si pas budget}}` : la donnée est vide, ou vaut « Non ».
- `{{si statut = Validée}}` ou `{{si statut ≠ Validée}}` : le texte est le même, ou non. Les accents et les majuscules ne comptent pas.
- `{{si risques.titre}}` : la liste des risques a au moins une ligne.

**À savoir :**

- Les conditions marchent dans un document Word ou `.odt`. Elles ne marchent pas dans un classeur, une présentation ou un fichier `.rtf`.
- La donnée d’une condition se relie comme les autres champs. Une partie peut en contenir une autre.
- Dans un tableau, mettez la condition seule dans sa propre ligne. Dans LibreOffice, ne la mettez pas dans une liste à puces.
- La ligne d’une condition ne porte ni image, ni note, ni saut de page.
- Une condition mal écrite est signalée à l’import et empêche la publication.
- Après la génération, le compte rendu nomme les parties qui ne sont pas montrées.

### Relier les champs aux données

Ouvrez le modèle : **Champs à remplir** montre chaque champ avec la donnée qui le remplit.

1. Cliquez sur **Relier automatiquement les champs de même nom**. Un résumé dit ce qui reste à relier.
2. Pour chaque champ restant, choisissez une donnée, par exemple « Projet — Nom ».
3. Pour une liste, choisissez les éléments, un **Filtre** si besoin, puis la donnée de chaque colonne.
4. Cliquez sur **Enregistrer les liens**.

![Chaque champ du modèle et la donnée qui le remplit](images/img-modele-champs.webp)

Une donnée peut être vide dans certains projets. **Si elle est vide, écrire** dit alors ce que montre le document :

| Choix | Effet |
|---|---|
| « À compléter » | Une mention surlignée, avec le nom de la donnée |
| Rien | La place reste vide |
| Un tiret | Un « — » |

Sans choix de votre part, une case de liste reste vide, et un en-tête ou un pied de page aussi. Ailleurs, le document dit « À compléter ».

Si aucune donnée ne convient, trois choix sont possibles :

| Choix | Effet |
|---|---|
| « À rédiger dans le document » | La partie reste à écrire dans chaque document |
| « Tableau à remplir dans le document » | Le tableau garde ses colonnes, sans ligne |
| « Colonne de la liste (Générer depuis une liste) » | La valeur vient de votre classeur |

**À savoir :**

- Le lien automatique ne remplace jamais un choix déjà fait. Rien n’est gardé tant que vous n’enregistrez pas les liens.
- Si plusieurs données portent le même nom, le résumé les cite et vous choisissez.
- Si la méthode a des étapes, la liste « Étapes du projet » donne chaque étape, son jalon et ses dates.
- Le lien automatique ignore les accents et les majuscules. Une liste se relie toujours à la main.
- Un montant s’écrit comme à l’écran, par exemple « 1 430,90 € ».
- La description d’une tâche ou d’une fiche garde son gras, son italique et ses puces dans Word et PowerPoint. Un lien s’écrit avec son
  adresse entre parenthèses. Dans Excel et LibreOffice, le texte arrive sans mise en forme.

### Vérifier les champs du document

Le cadre **Champs du document** montre les champs du type de document : type, valeurs permises, obligatoire ou non, utilisé ou non.
Il ne sert qu’à lire. Pour les changer, cliquez sur **Régler ces champs dans Méthodes** et suivez la marche écrite dans le cadre.

- **Méthode à vous** : créez une nouvelle version, modifiez le type, publiez, puis passez vos projets à cette version.
- **Méthode fournie** : copiez-la, modifiez la copie, publiez-la, puis passez vos projets à la copie. Vos modèles
  servent aussi aux projets de la copie : il n’y a rien à recopier.

Si une nouvelle version de la méthode renomme ou supprime un champ utilisé, l’écran vous montre l’effet avant la publication.
Il le montre aussi avant le changement de version d’un projet.

### Publier

1. Sous **Données de l’aperçu**, gardez les données d’exemple ou choisissez un projet, puis relisez le texte. **Voir la mise en page** montre les pages.
2. Cliquez sur **Publier la version 1**.

Le modèle est maintenant proposé dans les projets de sa méthode. Une version publiée ne change plus : pour la corriger, importez une
nouvelle version, ou cliquez sur **Modifier dans Project OS**.

## Gérer vos modèles

Dans **Modèles de documents**, le champ **Afficher** choisit les modèles montrés : « Tous les modèles », « Sans méthode »,
« Avec une méthode »… Cochez **Afficher les modèles archivés** pour les revoir.

![Modèles de documents : la liste et la fiche du modèle choisi](images/img-bibliotheque.webp)

### Corriger le fichier d’un modèle

Pour un modèle Word, Excel ou PowerPoint, le plus simple est **Modifier dans Project OS**. Pour le changer dans votre logiciel :

1. Dans la fiche du modèle, ouvrez **Versions et fichiers**. Sur la ligne de la version, cliquez sur **Récupérer le fichier…** et choisissez où l’écrire, hors de l’Espace de travail.
2. Modifiez cette copie dans votre logiciel et enregistrez-la.
3. Importez-la, selon l’état du modèle :

| Le modèle est… | Faites |
|---|---|
| Publié | Choisissez le fichier sous **Nouvelle version**, puis publiez de nouveau |
| En brouillon, version 1 | **Remplacer le fichier…** |
| En brouillon, version 2 ou suivante | **Abandonner le brouillon**, puis **Nouvelle version** |

Sous **Nouvelle version**, le fichier doit avoir le même format que l’ancien : un `.docx` pour un `.docx`.
Les liens des champs qui gardent leur nom sont repris.

**À savoir :** **Ouvrir dans l’éditeur du poste** ouvre le fichier gardé par Project OS. N’y enregistrez rien : travaillez toujours sur la copie récupérée.

### Renommer, copier, archiver, supprimer

- **Renommer…** change le nom et la description. Le nouveau nom paraît aussi sur les documents déjà générés.
- **Copier…** crée un modèle séparé : même méthode, autre méthode ou sans méthode. Avec la même méthode, les liens sont repris.
- **Retirer la méthode** est possible tant que le modèle n’a jamais été publié.
- **Archiver** retire le modèle des choix. **Restaurer** le remet.
- **Supprimer ce modèle…** efface un modèle jamais publié, après confirmation.

### La bibliothèque de l’Espace de travail

Vous y gardez des modèles neutres, prêts à copier pour n’importe quelle méthode.

- **Copier…** propose aussi la destination « Bibliothèque générique de l’Espace de travail ». La copie perd sa méthode et ses métadonnées
  identifiantes.
- Pour la retrouver, réglez le champ **Afficher** de la liste, à « Bibliothèque générique de l’Espace de travail ».
- Pour l’utiliser, copiez-la, puis choisissez une méthode pour la copie.

## Modèles de page, de rapport, de sondage et de tâche

### Créer un modèle

1. Dans la partie **Studio**, ouvrez **Modèles**.
2. Cliquez sur **Page**, **Rapport**, **Sondage** ou **Tâche**.
3. Donnez un nom et choisissez un point de départ. Pour une tâche, choisissez sa **Méthode** et la **Sorte d’élément**. Cliquez sur **Créer et écrire**.
4. Écrivez le modèle, puis cliquez sur **Enregistrer** ou tapez Ctrl + S.

![Modèle de tâche : la tâche, ce qui est rangé dessous, les jours et les rôles](images/img-modele-tache.webp)

### Garder ce qui est déjà fait

Une page, un rapport, un sondage ou une tâche d’un projet peut aussi devenir un modèle.

| Quoi | Où cliquer | Ce qui reste de côté |
|---|---|---|
| Une page | Ouvrez-la dans Project OS, menu **…**, **Garder comme modèle…** | Les valeurs du projet, le style propre à Word |
| Un rapport | **Modifier**, puis **Autres gestes** et **Garder comme modèle…** | Les filtres sur un projet, un programme ou un service |
| Un sondage | **Garder comme modèle…**, à côté de **Copier** | Les réponses, le mode et le seuil |
| Une tâche | Sa fiche, **Plus d’options**, **Garder pour tous les projets…** | Les statuts, commentaires, fichiers et temps passés |

1. Donnez un nom au modèle.
2. Lisez ce que la fenêtre annonce : elle dit ce qui n’est pas repris.
3. Pour une tâche, nommez le rôle de chaque personne, par exemple « Technicien ».
4. Cliquez sur **Garder le modèle**.

Un nom, une date ou un montant écrit dans un texte y reste. Relisez avant de garder.

### S’en servir

- **Page** : **Ajouter**, **Écrire une page**, puis choisissez votre modèle comme point de départ.
- **Rapport** : **Nouveau rapport**, puis cliquez sur votre modèle.
- **Sondage** : **+ Sondage**, puis choisissez votre modèle.
- **Tâche** : **Autre élément…**, puis **Depuis un modèle…**. Donnez la **Date de début** et qui tient chaque rôle.

La tâche arrive avec ses sous-tâches, leurs dates et leur ordre. Si quelque chose bloque, rien n’est créé.

**À savoir :**

- Pour corriger un modèle, ouvrez-le dans la page **Modèles**. Ce qui en a déjà été tiré ne change pas.
- Une page garde ses images. Un modèle de page pèse 8 Mio au plus, les autres 2 Mio.
- Une liste ou un graphique du projet se place dans une page du projet, pas dans un modèle vide. Gardez ensuite cette page comme modèle.

## Abaques : estimer une charge

Un abaque est une grille qui dit combien de travail demande une chose, selon sa **taille** et sa **complexité**. Vous la remplissez une fois,
avec vos chiffres. Elle sert ensuite dans tous les projets.

**Pour créer un abaque :**

1. Dans la partie **Studio**, ouvrez **Modèles** et cliquez sur **Abaque**.
2. Donnez le **Nom du modèle** et choisissez un point de départ : **Grille à remplir** ou **Exemple en jours**. Cliquez sur **Créer et écrire**.
3. Renommez les tailles et les complexités comme vous les appelez. **Ajouter une taille** et **Ajouter une complexité** agrandissent la grille.
4. Écrivez une charge dans chaque case. Une case vide n’est pas proposée.
5. Dites dans **Unité des charges** en quoi vous comptez : j, h, points.
6. Cliquez sur **Enregistrer**.

Les chiffres de l’**Exemple en jours** sont inventés. Remplacez-les par les vôtres.

**Pour estimer une tâche :**

1. Ouvrez la fiche. Sous la charge, cliquez sur **Estimer avec un abaque…**.
2. Cliquez sur la case qui décrit le travail. Vous pouvez en choisir plusieurs.
3. Dites combien de fois chaque case compte. Le total s’affiche.
4. Cliquez sur **Reprendre cette charge**. Elle remplace celle de la fiche.

**À savoir :**

- Le lien **Estimer avec un abaque…** paraît quand il existe au moins un abaque et que la méthode du projet suit la charge.
- Le détail du calcul est gardé en commentaire de la fiche. Décochez **Garder le détail en commentaire** pour ne pas l’écrire.
- Changer un abaque ne change aucune charge déjà saisie.
- Des heures et des jours se convertissent, avec le nombre d’heures par jour que vous donnez. Les autres unités doivent être les mêmes.
- Un abaque reste sur votre ordinateur. **Proposer à l’équipe…** le donne à vos collègues.

## Modèle de compte rendu de réunion

Vos comptes rendus publiés peuvent prendre la présentation de votre organisation.

1. Dans **Modèles**, ouvrez **Modèles de documents**, puis cliquez sur **Partir d’un fichier ou d’un exemple…**.
2. Sous **Compte rendu de réunion**, cliquez sur **Ajouter le modèle neutre de compte rendu** ou sur
   **Importer un modèle de compte rendu…**.
3. Pour un modèle importé, reliez les champs aux données de la réunion, puis enregistrez les liens. Le modèle neutre est déjà relié.
4. Relisez l’aperçu sur une réunion dont le compte rendu est publié.
5. Publiez le modèle.

Les données proposées viennent de la réunion et de son compte rendu :

- la référence, l’objet, la date, le statut, le type et les participants ;
- les sections, sous forme de liste ;
- le numéro de version, la date et l’auteur de la publication, le motif de la correction ;
- le nom et le code du projet.

**À savoir :**

- Le fichier est un document Word (`.docx`) ou OpenDocument (`.odt`), sans macros.
- Vous avez déjà un modèle sans méthode ? Sur sa fiche, **Utiliser comme modèle de compte rendu de réunion** en fait un modèle de compte
  rendu.
- Ce modèle n’a pas de méthode et ne reprend jamais un élément du projet, comme une action ou un risque.
- L’export utilise la dernière version publiée du modèle, jamais un brouillon.

Pour l’utiliser, voir [Exporter un compte rendu publié](09-reunions-enregistrements.md).

## Le type « Document » des méthodes fournies

Ses champs sont tous facultatifs : rédacteur, échéance, description, puis ceux du procès-verbal de mise en production et du dossier
d’exploitation.

| Méthode | Statuts d’un document |
|---|---|
| Méthode simple, Méthode par phases, Méthode vierge, méthodes par type de projet | « En cours », puis « Terminé » |
| Méthodes prêtes par façon de gérer | « En rédaction », « À valider », puis « Validé » ou « Fourni » ; ou « Abandonné » |

Pour d’autres champs ou un autre circuit de validation, adaptez une méthode dans le Studio : voir [Méthodes et Studio](03-methodes-studio.md).

## Ranger et retrouver les documents

Dans la rubrique **Documents**, la liste se cherche, se trie, se filtre et se range en dossiers.

| Pour | Utilisez |
|---|---|
| Trouver un document | **Rechercher (titre, statut, texte)**, qui lit aussi la référence et le texte de la dernière version |
| Changer l’ordre | **Trier par** : modifiés récemment, titre, référence ou statut |
| Ne voir qu’un statut | **Statut** ; **Visas attendus** montre les documents qui attendent un visa |
| Revoir les anciens | **Afficher les documents archivés** |

Une recherche ou un filtre donne une seule liste. Chaque ligne dit alors dans quel dossier est le document.
**Trier par** apparaît à partir de deux documents. **Statut** apparaît à partir de deux statuts différents, ou dès qu’un visa est attendu.

![Documents d’un projet rangés en trois dossiers, avec leurs statuts](images/img-documents.webp)

### Créer un dossier et y ranger un document

1. Dans le menu « … » au-dessus de la liste, choisissez **Nouveau dossier…**.
2. Donnez son nom, puis cliquez sur **Créer le dossier**.
3. Glissez un document sur le dossier. Vous pouvez aussi ouvrir le document et cliquer sur **Ranger dans un dossier…**, sous le titre.

Le bouton « … » d’un dossier permet d’y écrire une page, d’y créer un dossier, de le renommer, de le déplacer ou de le supprimer.

**À savoir :**

- Pour sortir un document de son dossier, glissez-le sur la zone qui apparaît sous la liste.
  Ou ouvrez-le, cliquez sur **Dossier : …** sous son titre, choisissez **Aucun dossier**, puis cliquez sur **Ranger**.
- Supprimer un dossier ne supprime aucun document : son contenu remonte d’un niveau.
- Les dossiers s’emboîtent sur six niveaux au plus.
- Ces dossiers n’existent que dans Project OS. Les fichiers ne bougent pas sur le disque.

### Relier deux documents

Ouvrez un document. Dans **Documents liés**, cliquez sur **Lier un document…** et choisissez l’autre document.
Le lien se voit des deux côtés : « Ce document cite » et « Cité par ». **Retirer** enlève le lien, jamais le document.

### Montrer un document dans tous les projets

Une charte, un modèle de courrier ou une liste de contacts sert souvent partout. Sur le document, ouvrez le menu et choisissez **Montrer dans
tous les projets**. Pour une page neuve, cochez **Montrer cette page dans tous les projets**.

Chaque projet le montre alors dans **Documents**, sous **Communs à tous les projets**. Le document reste rangé dans son projet : il n’est pas
copié, et une nouvelle version se voit partout. **Montrer dans ce projet seulement** le retire de la liste commune.

**À savoir :** dans une équipe, une personne ne voit que les documents des projets auxquels elle a accès.

## Modifier un document Word dans Project OS

Vous corrigez un fichier `.docx` sans ouvrir Word. Chaque enregistrement crée une nouvelle version, et les anciennes ne changent pas.

1. Ouvrez le document, puis cliquez sur **Modifier dans Project OS**. La dernière version s’affiche plus bas, prête à écrire.
2. Écrivez, mettez en forme et déplacez les blocs comme dans **Écrire une page**.
3. Dans un tableau, utilisez **Ajouter une ligne** ou **Ajouter une colonne**.
4. Complétez les champs vides. Project OS ne remplit jamais à votre place une décision, une date ou un signataire.
5. Ajoutez au besoin une note, puis cliquez sur **Enregistrer comme version 2**.

Ce que vous pouvez rencontrer dans la page :

| À l’écran | Ce que cela veut dire |
|---|---|
| « Paragraphe 3 (à rédiger) » | Une section qui attend votre texte |
| « reliée à la donnée » | Une valeur qui vient du projet |
| « Passage verrouillé » | Un passage que Project OS ne sait pas réécrire sans perte. Il est gardé tel quel, et le motif est écrit |

Pendant la saisie, **Mettre à jour depuis les données** reprend les valeurs du projet qui ont changé. Votre texte n’est pas touché.

**À savoir :**

- **Lire dans Project OS**, dans le menu **…** d’une version, la relit sans la modifier. **Comparer avec la version 1** y montre ce qui a changé.
- Un passage est verrouillé, par exemple, par des cellules fusionnées, une image flottante ou plusieurs polices dans un paragraphe.
- **Fermer sans enregistrer** abandonne votre saisie.
- Un visa reste sur la version où il a été donné.

### Si une autre version arrive pendant que vous écrivez

Rien n’est enregistré et votre brouillon reste à l’écran. Vous choisissez la suite :

| Bouton | Effet |
|---|---|
| **Voir la version 5** | Montre la version arrivée, sans la modifier |
| **Comparer et fusionner** | Met votre brouillon et la version arrivée côte à côte |
| **Enregistrer mon brouillon comme version 6** | Enregistre votre texte seul, sans reprendre la version 5 |
| **Abandonner mon brouillon** | Efface votre saisie |

Dans la fusion, ce qui n’a changé que d’un côté est repris. Pour le reste, choisissez **Garder mon brouillon** ou **Garder la version 5**.
Si chacun a ajouté un texte au même endroit, vous pouvez aussi garder les deux.
Cliquez ensuite sur **Enregistrer la fusion comme version 6**. **Revenir à mon brouillon** quitte la fusion.

Vous avez changé ce document dans Word pendant ce temps ? Ce changement devient d’abord une version, puis le même choix s’affiche.

### Comparer ou fusionner deux versions

Cette partie est sous la liste des versions, dès qu’un document Word en a deux.

1. Choisissez la **Première version** et la **Seconde version**.
2. **Comparer** montre les différences, sans rien changer.
3. Pour les réunir, vérifiez la **Version commune** : la version dont les deux sont parties. Project OS en propose une.
4. Cliquez sur **Fusionner ces deux versions…**.
5. Là où les deux versions ont changé, choisissez laquelle garder.
6. Cliquez sur **Enregistrer la fusion comme version 4**. Le bouton reste grisé tant qu’un choix manque.

**À savoir :**

- La version commune est toujours plus ancienne que les deux autres. Les versions 1 et 2 se comparent donc, mais ne se fusionnent pas.
- La nouvelle version porte le badge « Fusion des versions 2 et 3 ». Les autres versions ne changent pas.
- Une version arrive entre-temps ? **Relire les versions (vos choix sont gardés)** reprend la fusion, sans y ajouter cette version.
- Si un passage verrouillé a changé dans chacune des deux versions, faites la fusion dans Word ou LibreOffice.

### Commentaires, révisions, en-tête et pied de page

Un document Word annoté s’ouvre aussi dans Project OS. La liste des commentaires et des révisions s’affiche au-dessus du texte.

- Chaque ligne donne l’auteur, la date, le passage et le texte.
- Pour la lire sans ouvrir le document, cliquez sur **Lire les commentaires et révisions de la version 2**, sous la liste des versions.
- Project OS n’accepte et ne refuse aucune révision. Faites-le dans Word ou LibreOffice.
- Un passage annoté reste verrouillé et il est gardé tel quel.
- L’en-tête et le pied de page suivent cette liste. Le PDF fait par Project OS les reprend en texte, avec les numéros de page, sans logo.

## Modifier une présentation ou un classeur

**Modifier dans Project OS** corrige aussi une présentation `.pptx` ou un classeur `.xlsx`, même reçu d’un partenaire.
Cliquez une première fois pour lire le fichier, puis une seconde, au-dessus de son contenu, pour le modifier.
Un bandeau dit ce qui ne se modifie pas ici. Si une autre version arrive, vous avez les mêmes choix que pour Word, sauf la fusion.

### Une présentation

- Corrigez les titres, les paragraphes, les tableaux et les notes de l’orateur.
- **Monter** et **Descendre** changent l’ordre des diapositives.
- **Dupliquer** place la copie juste après l’original, avec ses notes. Enregistrez avant de corriger le texte de la copie.
- **Retirer** met la diapositive en bas de la page. **Remettre (à la fin)** la reprend tant que vous n’avez pas enregistré.

**À savoir :**

- Un texte plus long peut déborder de son cadre : la mise en page n’est pas recalculée.
- Un paragraphe est verrouillé s’il mélange plusieurs mises en forme, ou s’il contient un numéro de diapositive ou une date automatique.
- Une valeur écrite par un modèle est verrouillée aussi : changez-la dans PowerPoint.
- Le thème, les masques, les graphiques, les SmartArt et les images ne changent pas.
- Une diapositive avec un graphique, une vidéo ou des commentaires se déplace et se retire, mais ne se duplique pas.
- Une diapositive ne sort pas de sa section. Si une autre diapositive pointe vers elle par un lien, elle ne se retire pas.
- Un texte comme « voir la diapositive 3 » n’est pas mis à jour.
- Un diaporama diffusé depuis un point d’avancement se corrige de même. Le point garde l’édition qui a été diffusée.

### Un classeur

- Chaque feuille est une grille : cliquez dans une cellule et changez sa valeur.
- Écrivez les nombres avec une virgule (12,5) et les dates comme 15/03/2026.
- La liste des cellules verrouillées, sous la grille, donne le motif de chacune.

Ces cellules restent verrouillées :

- les formules, les valeurs d’erreur et VRAI ou FAUX ;
- les en-têtes de tableau et les cellules cachées par une fusion ;
- les textes à plusieurs mises en forme ;
- les pourcentages, les fractions et les dates avec une heure.

**À savoir :**

- Les formules se recalculent quand vous ouvrez le fichier dans Excel ou LibreOffice Calc.
- Les listes de validation ne sont pas contrôlées, et les monnaies s’affichent sans leur symbole.
- Dans une cellule vide ou de texte, « 01234 » garde son zéro.
- Une feuille protégée, masquée ou de graphique ne se modifie pas ici. De même au-delà de 2 000 lignes ou de 30 colonnes.

### Les fichiers à modifier ailleurs

Pour ces fichiers, utilisez **Ouvrir pour modifier** :

- un fichier avec macros : `.docm`, `.pptm`, `.xlsm` ;
- un modèle Office ou un diaporama : `.dotx`, `.potx`, `.xltx`, `.ppsx` ;
- un fichier d’un autre format, comme `.odt`, `.ods` ou `.rtf` ;
- un fichier de plus de 16 Mio.

## Modifier avec l’éditeur du poste

Vous modifiez le document dans Word, Excel, PowerPoint ou LibreOffice, et Project OS en garde chaque version.

1. Sur la page du document, cliquez sur **Ouvrir pour modifier**.
2. Modifiez le fichier, enregistrez-le et fermez-le.
3. Revenez dans Project OS. Une nouvelle version « Modifiée hors application » est créée.

Rien n’apparaît ? Au-dessus de la liste, ouvrez le menu « … », puis cliquez sur **Vérifier les fichiers modifiés**. Un fichier encore ouvert ne
peut pas être relu.

**À savoir :**

- Vous avez reçu une version corrigée par un partenaire ? **Importer une version…** l’ajoute à la suite, si elle a la même extension.
- **Ouvrir la version 1 dans l’éditeur du poste**, dans le menu « … » de cette version, ouvre une copie en lecture seule.
- Pour certains fichiers, comme une page web ou une archive `.rar`, le bouton est **Afficher dans le dossier**. Project OS ne les ouvre pas.
- Si le document contient des macros ou des liens, Project OS vous prévient avant de l’ouvrir. Continuez seulement si vous connaissez sa source.
- Un document n’a pas de taille maximale. Au-delà de 50 Mo (16 Mio pour OneNote), son texte n’est ni cherché ni aperçu.
- Un document archivé, ou d’un projet clôturé, ne reçoit plus de version.

## Quand deux personnes modifient le même document

Les deux versions sont gardées, et l’une d’elles est marquée **à part**. Pour un document Word, **Comparer et fusionner la version 4**
réunit les deux textes. **Garder la version 5** règle la question sans rien effacer.
La mention **fichier en chemin** dit que le fichier d’un collègue n’est pas encore arrivé. Voir le [chapitre 17](17-equipe.md).

## Voir un document dans l’application

**Voir ici** montre la dernière version sans ouvrir Word, Excel ou PowerPoint. Le même bouton, sur la ligne d’une version, montre
celle-là. **Fermer la visionneuse** referme le cadre.

| Fichier | Ce que vous voyez |
|---|---|
| PDF | Les pages, avec vignettes et **Aller à la page**. Les flèches du clavier tournent les pages |
| Image PNG, JPEG, GIF ou WebP | L’image ajustée à la fenêtre, ou en **Taille réelle** |
| Word, Excel, PowerPoint, OpenDocument | Le fichier converti en pages, avec les notes de l’orateur d’un `.pptx` |
| Dessin Visio, Publisher ou Draw | Le dessin converti en pages, seulement avec LibreOffice |

Un long document met du temps à se convertir en pages. L’écran dit alors depuis combien de temps ; la conversion s’arrête au bout de deux minutes.

Un courriel enregistré se lit avec **Aperçu du texte**, dans le menu **…** de la version. Un fichier `.txt`, `.md` ou `.csv` se lit dans le
logiciel du poste : **Ouvrir pour modifier**.

### Si l’écran demande LibreOffice

Les fichiers convertis en pages demandent LibreOffice, un logiciel gratuit à installer à part.
Sous Windows, Word, Excel et PowerPoint conviennent aussi, sauf pour les dessins.

1. Suivez les étapes affichées. L’adresse de téléchargement est un texte à copier.
2. Gardez le dossier d’installation proposé : ailleurs, LibreOffice n’est pas trouvé.
3. Revenez dans Project OS et cliquez sur **Vérifier de nouveau**.

**À savoir :**

- La visionneuse montre la version enregistrée, pas ce que vous êtes en train de changer dans Word.
- L’affichage peut différer de l’original : polices, graphiques. Les animations et les vidéos ne sont pas jouées.
- Un classeur s’affiche comme il s’imprime. La conversion peut prendre quelques secondes.
- Un PDF avec mot de passe, une image SVG, BMP, TIFF ou HEIC et un fichier de plus de 50 Mo ne s’affichent pas.
- Si rien ne s’affiche, essayez **Ouvrir dans l’éditeur du poste** ou **Aperçu du texte**.

## Commenter un endroit d’un PDF ou d’une image

1. Ouvrez le PDF ou l’image avec **Voir ici**, puis cliquez sur **Commenter un endroit**.
2. Cliquez à l’endroit voulu. Au clavier, les flèches déplacent la cible et **Entrée** la pose.
3. Écrivez, puis cliquez sur **Publier**. Un repère numéroté reste sur la page.
4. Continuez ailleurs, ou cliquez sur **Terminer**.

Cliquez sur un repère pour retrouver son texte, ou sur **Repère 2** à côté du texte pour retrouver l’endroit.
Le commentaire est aussi dans **Commentaires**, avec le reste de l’échange. **Voir l’endroit** y rouvre la bonne version, à la bonne page.
**Répondre** et **Réglé** marchent comme sur une carte ([chapitre 19](19-kanban.md)). Le repère d’un commentaire réglé reste, en plus pâle.

**À savoir :**

- Un repère reste sur la version commentée. Une nouvelle version s’ouvre sans repère.
- L’endroit ne change plus après la publication. Pour le changer, supprimez le commentaire et refaites-le.
- Le fichier n’est pas modifié : une copie donnée à quelqu’un ne porte pas les repères.
- Un fichier Word, Excel ou PowerPoint ne se commente pas ainsi : ses pages changent d’un ordinateur à l’autre. Exportez-le d’abord en PDF.

## Revenir à une ancienne version

1. Ouvrez le document, puis la liste de ses versions.
2. Dans le menu **…** de la version voulue, cliquez sur **Reprendre cette version**.

Son contenu devient une version nouvelle, la version en cours. Les autres versions restent dans la liste.

Pour un schéma, suivez le [chapitre 18](18-schemas.md#revenir-à-une-version-précédente).

### Si le fichier est abîmé

Une copie interrompue ou un disque plein peut laisser un fichier Word, Excel, PowerPoint ou PDF qui ne s’ouvre plus. Project OS le voit et garde
la dernière version saine en cours. Un message rouge l’explique dans la page du document.

| Vous voulez | Cliquez sur |
|---|---|
| Retrouver le dernier fichier enregistré | **Rétablir depuis la version…** |
| Garder le fichier tel qu’il est | **Enregistrer quand même** |

Si le fichier est encore en cours de copie, attendez la fin : le message disparaît seul.

## Donner une copie à quelqu’un

Ouvrez le menu **…**, au bout de la ligne de la version. Une copie exportée ne crée jamais de nouvelle version.

| Bouton | Ce que vous obtenez |
|---|---|
| **Exporter une copie (.docx)…** | Le même fichier, à l’endroit choisi. L’extension est celle du document |
| **Exporter en PDF…** | Un PDF fait par LibreOffice ou par le logiciel Office du poste |
| **PDF sans LibreOffice…** | Un PDF d’un document Word, fait par Project OS seul |
| **Aperçu fidèle (PDF)** | Un PDF prêt à relire, montré dans son dossier |
| **Exporter dans un autre format…** | Un ancien format, comme `.doc`, `.xls` ou `.ppt`. LibreOffice ou Office est nécessaire |
| **Exporter l’original (.doc)…** | Le fichier d’origine, si l’ajout l’a converti |
| **Exporter en XML de projet…** ou **Exporter le planning en PDF…** | Pour un fichier de planning seulement |

**À savoir :**

- Pour un document Word, **Lire dans Project OS** a aussi un bouton **Exporter**, en Word ou en PDF, sans autre logiciel.
- Project OS seul ne fait pas de PDF si un passage est verrouillé ou porte une mise en forme propre à Word. L’écran le dit.
- Un petit classeur sans formule s’exporte en `.xlsb` sans autre logiciel. L’écran donne ses limites.

### Un fichier qui contient du texte écrit par une IA

Quand un fichier produit par Project OS reprend du texte écrit par une IA, il porte une marque dans ses propriétés. Elle est posée
sans rien vous demander et ne change rien à la page. Elle concerne Word, Excel, PowerPoint, OpenDocument et PDF.

**Pour la voir :**

- dans Word, Excel ou PowerPoint : **Fichier**, **Informations**, **Propriétés**, **Propriétés avancées**, onglet **Personnalisation** ;
- dans LibreOffice : **Fichier**, **Propriétés**, onglet **Propriétés personnalisées** ;
- dans Adobe Acrobat : **Fichier**, **Propriétés**, onglet **Personnalisé**.

Vous y lisez « Contenu IA : Contient du texte écrit par une IA (Project OS) ». La propriété « DigitalSourceType » dit la même chose aux
logiciels, avec un code reconnu par les métiers de l’information.

**Sont reconnus :** une proposition d’une IA que vous avez acceptée, un champ rempli par l’assistant et le résumé d’un compte rendu
rédigé par une IA.

**À savoir :**

- Une phrase gardée telle quelle suffit. Si vous récrivez tout le texte, les fichiers produits ensuite n’ont plus la marque.
- Une page Word déjà marquée garde sa marque dans ses versions suivantes. Si plus rien n’y vient d’une IA, retirez-la dans les propriétés
  du fichier.
- Un titre ou un texte de quelques mots n’est pas reconnu, ni un texte copié à la main depuis une réponse de l’assistant.
- Un plan, un schéma ou une méthode proposés par une IA ne sont pas reconnus non plus.
- Une page web, un fichier CSV, un message ou un fichier Visio n’ont pas cette marque.
- Dans un projet partagé, un champ rempli par l’assistant n’est reconnu que sur l’ordinateur où il a été rempli.
- Certains PDF faits avec un autre logiciel ne peuvent pas recevoir la marque. Le fichier Word, lui, la porte.
- Un document déjà produit garde ses propriétés. Il reçoit la marque à sa version suivante.
- La marque aide, elle ne remplace pas votre jugement : si vous publiez un texte écrit par une IA, dites-le aussi à vos lecteurs.

## Statut, versions à examiner et archives

- **Fiche et statut** fait avancer le document dans les statuts prévus par la méthode. Project OS ne change jamais un statut seul.
- Une version arrive après une version validée ? Le document est marqué « Version 3 à examiner ».
- Ces documents sont aussi au tableau de bord, dans **Documents à examiner**. La version validée reste consultable.
- **Archiver**, dans le menu **…** à droite de **Fiche et statut**, fige le document et garde toutes ses versions. **Désarchiver** le rouvre.
- Dans **Commentaires**, **Rattacher le commentaire** dit de quelle version vous parlez.

![Version 2 à examiner, arrivée après la version 1 validée](images/img-version-examiner.webp)

## Quand le document et le projet ne disent plus la même chose

La page d’un document généré compare ses valeurs à celles du projet. Chaque écart dit s’il vient du document ou de la donnée.
Rien n’est corrigé sans vous.

| Vous voulez garder | Faites ceci |
|---|---|
| La valeur du document | **Reporter dans la donnée**, puis **Confirmer le report** |
| La nouvelle valeur du projet, et votre texte (Word) | **Modifier dans Project OS**, puis **Mettre à jour depuis les données**, et enregistrez |
| La valeur du projet, en repartant du modèle | **Régénérer depuis le modèle**. Le texte ajouté à la main reste dans la version précédente |
| Vos saisies, dans un document remis à jour | Régénérez en reprenant ces valeurs : voir « Reprendre les valeurs d’un document », plus bas |

![Écarts entre le document et le projet, à reporter ou non](images/img-document-ecarts.webp)

**À savoir :**

- **Ouvrir la fiche** montre l’élément du projet d’où vient la valeur.
- **Voir les écarts avec les données**, dans le menu **…** d’une version, montre les écarts de cette version.
- Si une liste du projet a gagné ou perdu des lignes, régénérez le document : la mise à jour ne les ajoute pas.
- Un document qui ne vient pas d’un modèle n’a rien à comparer. Les présentations `.pptm` et `.odp` ne sont pas relues non plus.
- Dans PowerPoint, changez la valeur seule, sans retaper la phrase autour : des repères invisibles l’entourent.
- Si un repère est effacé, l’écran nomme la valeur qu’il ne sait plus lire. Régénérez le document ou comparez-le à la main.
- Les copies exportées par Project OS partent sans ces repères. Une copie faite depuis PowerPoint les garde, sans les montrer.

## Reprendre les valeurs d’un document

Pour ne pas tout ressaisir, vous reprenez les valeurs d’un document existant au moment d’en générer un.

1. Ouvrez **Ajouter**, **Générer un document**, ou **Régénérer depuis le modèle** sur un document existant.
2. Dans **Reprendre les valeurs d’un autre document (facultatif)**, choisissez d’où reprendre.
3. Relisez les valeurs proposées, ligne par ligne. Cochez celles que vous voulez, décochez les autres.
4. Générez le document.

| Reprendre depuis | Ce qui est repris |
|---|---|
| **La version précédente de ce document** (en régénérant) | Les valeurs que vous avez saisies dans le fichier |
| **Un autre document de ce projet** | Les champs de même nom et de même type, et les valeurs saisies dans le fichier |
| **Un document d’un autre projet de la même méthode** | Les champs de même nom et de même type seulement |

Une ligne « Diffère » n’est pas cochée : cochez-la pour prendre la valeur du document d’origine.
Une valeur qui manque ou ne peut pas être reprise reste affichée, avec la raison.

**À savoir :**

- L’autre projet peut être clôturé ou archivé.
- Les données du projet et le document d’origine ne changent jamais. Pour changer la donnée, utilisez **Reporter dans la donnée**.
- Ne sont pas repris : la mise en forme, les images, les listes, les champs calculés et les champs qui désignent un élément.
- Une reprise porte sur 200 valeurs au plus, de 10 000 signes au plus chacune.
- Les valeurs saisies ne se relisent que dans un fichier généré par Project OS : Word, RTF, Excel, OpenDocument texte ou classeur, `.pptx`.
- Vous venez de modifier le fichier dans Word ? Cliquez d’abord sur **Enregistrer comme version 3**, en haut de la page du document.
- Vous avez complété le document dans Project OS ? Utilisez d’abord **Reporter dans la donnée** : la nouvelle version prendra ces valeurs.
- Le compte rendu de génération nomme les valeurs reprises, sans montrer leur contenu. Le Journal dit combien, et de quel document.

## Voir ce qui a changé dans le fichier

**Ce qui a changé depuis la version 1**, dans le menu **…** d’une version Word, Excel ou PowerPoint, compare les parties du fichier.
Vous vérifiez ainsi qu’un partenaire n’a pas touché aux styles, aux en-têtes ou aux images.

- Chaque partie est identique, modifiée, ajoutée ou retirée : texte, styles, en-têtes, commentaires, images, propriétés.
- Le contenu n’est pas montré. Pour lire les différences d’un document Word, utilisez **Comparer**.
- Une partie peut être dite « modifiée » sans différence visible, si un logiciel l’a réécrite autrement.
- Un fichier de plus de 16 Mio ou abîmé n’est pas comparé : l’écran dit pourquoi.

## Formats ouverts

Une page ou un document Word s’enregistre aussi dans un format qui se lit partout.

1. Dans le menu **…** de la version, cliquez sur **Lire dans Project OS**.
2. Cliquez sur **Exporter**, puis choisissez OpenDocument (`.odt`), page web (`.html`), Markdown (`.md`) ou texte simple (`.txt`).
3. Lisez le message final : il dit ce que le format ne reprend pas.

Dans l’autre sens, une page de Notion, de Confluence ou d’un autre outil devient une page du projet.
Voir « Partir d’un fichier », plus haut dans ce chapitre.

## Visas d’un document

Un visa est l’avis d’un relecteur sur une version du document. Project OS garde chaque avis, sa date et ses réserves.

Dans la page du document, cliquez sur **Fiche et statut**, puis allez au cadre **Visas**. Vous y ouvrez un **circuit de visa** : une version à viser
et la liste de ses relecteurs.

Un visa ne change jamais le statut du document. Le valider reste votre geste.

### Demander des visas

1. Cliquez sur **Ouvrir un circuit de visa**.
2. Choisissez la **Version à viser**. La version courante est proposée.
3. Dans **Relecteur**, écrivez un nom, puis cliquez sur **Ajouter ce relecteur**. Recommencez pour chaque personne.
4. Avec plusieurs relecteurs, l’ordre compte ? Cochez **L’un après l’autre, dans cet ordre**. **Monter** change l’ordre.
5. Si vous le voulez, donnez une **Date souhaitée pour les visas**.
6. Cliquez sur **Ouvrir le circuit**.

**À savoir :**

- Un relecteur peut être un collègue, un prestataire ou une personne extérieure.
- Project OS n’envoie aucun message : prévenez vous-même les relecteurs.
- L’un après l’autre, chacun attend le visa du précédent. Un visa défavorable n’arrête rien : vous décidez de la suite.
- Un document a un seul circuit ouvert à la fois. Pour changer ses relecteurs, retirez-le et ouvrez-en un autre.
- Si le document Word a encore des parties à écrire, le cadre le dit, par exemple « 3 sections à rédiger ». Le visa reste possible.

### Inscrire un visa reçu

Le relecteur vous a répondu par courriel, sur papier ou en réunion ? Notez sa réponse.

1. Sous son nom, cliquez sur le bouton « Inscrire le visa reçu : Nadia Leroy ».
2. Choisissez **Favorable**, **Favorable avec réserves** ou **Défavorable**.
3. Écrivez le **Motif**. Il est obligatoire pour une réserve ou un refus.
4. Vérifiez la **Date du visa reçu**. Le jour même est proposé.
5. Remplissez la **Source du visa reçu**, par exemple « courriel du 3 mars » ou « papier signé ».
6. Cliquez sur **Inscrire ce visa reçu**.

Le cadre écrit alors qui a donné l’avis, qui l’a inscrit, quand, et d’où il vient.

![Cadre Visas : un favorable, un avec réserves, un attendu](images/img-visas.webp)

**À savoir :**

- La date du visa ne peut pas être dans le futur, ni avant l’ouverture du circuit.
- Un visa noté plus tard garde ses deux dates : « visa du 19/12, inscrit le 21/12 ».
- Seule la personne qui a ouvert le circuit inscrit les visas reçus. Dans une équipe, une personne responsable du projet le peut aussi.
- Notez une source précise : Project OS ne vérifie pas que le relecteur a bien donné ce visa.
- Toute personne qui peut lire le document lit aussi le motif et la source.

### Donner son visa dans une équipe

Dans un projet [partagé avec une équipe](17-equipe.md), chaque membre donne son visa lui-même, depuis son ordinateur.

1. À l’ouverture du circuit, choisissez le nom du membre dans la liste proposée sous **Relecteur**.
2. Le membre ouvre le document, puis **Fiche et statut**.
3. Il clique sur **Donner mon visa**, choisit son avis, puis clique sur **Donner ce visa**.

| Relecteur | Qui enregistre son visa |
|---|---|
| Membre de l’équipe | Lui-même, ou une personne responsable du projet qui a reçu son avis |
| Personne extérieure | La personne qui a ouvert le circuit, ou une personne responsable du projet |

**À savoir :** ces gestes demandent le droit de modifier les documents du projet. Retirer un circuit demande le droit de les supprimer.

### Changer un visa

Un relecteur a changé d’avis, ou vous corrigez une erreur ?

1. Cliquez sur « Changer le visa reçu : Nadia Leroy ». Pour votre propre visa dans une équipe, le bouton est **Changer mon visa**.
2. Choisissez le nouvel avis et écrivez la **Cause du changement**. Elle est obligatoire.
3. Cliquez sur **Enregistrer le changement**.

**À savoir :**

- L’ancien visa, le nouveau, la cause, l’auteur et la date restent dans l’historique du document.
- Un visa se change tant que son circuit est ouvert, par la personne qui l’a donné ou inscrit.
- Dans une équipe, le relecteur peut aussi corriger un visa inscrit à sa place.
- La date du visa reçu est gardée. Changez-la seulement si l’avis a été redonné un autre jour.

### Terminer un circuit

- **Clore le circuit** : vous avez les visas voulus.
- **Retirer le circuit** : la demande n’a plus lieu d’être, ou les relecteurs changent.

Dans les deux cas, plus aucun visa ne s’ajoute ni ne change. Les visas donnés restent lisibles sous **Circuits précédents**.

### Faire viser une nouvelle version

Un visa vaut pour une seule version. Quand le document a une version plus récente, le cadre dit qu’elle n’est pas visée.

1. Cliquez sur le bouton « Faire viser la version 3 par les mêmes relecteurs ».
2. Cliquez sur **Demander ces visas**.

Un nouveau circuit s’ouvre avec les mêmes personnes, dans le même ordre. L’ancien est clos et reste lisible. Aucun visa n’est repris, et la date
souhaitée non plus.

### Suivre les visas attendus

- Dans la liste des documents, une mention dit par exemple « Visas : 1 sur 3, pour le 12/01/2027 ». Passez la souris dessus pour lire les noms.
- Un avis défavorable s’y lit aussi, en jaune.
- Une fois la date passée, cette mention devient jaune et dit « en retard ».
- Le choix **Visas attendus**, dans **Statut**, ne montre que ces documents.
- Quand une autre personne donne ou change un visa sur votre circuit, **Pour vous** le dit. Ouvrez-le avec le bouton **Rappels**.
- Les visas donnés sont aussi dans le [registre des décisions](06-risques-budget.md).

### Demander des avis de nature différente

Vous avez besoin d’un avis de sécurité et d’un avis métier ? L’avis prend le **rôle du projet** de la personne qui le donne.

1. Dans **Étapes et jalons**, allez à **Rôles du projet** et nommez une personne pour chaque rôle.
2. Ouvrez un seul circuit avec les deux relecteurs. Vous pouvez aussi clore un premier circuit, puis en ouvrir un second sur la même version.

Le cadre écrit, à côté du visa, le rôle tenu à ce moment, par exemple « Responsable de la sécurité ». Il reste le même si le rôle passe ensuite à une
autre personne. Si le relecteur remplaçait quelqu’un ce jour-là, le cadre dit qui, et pendant quelle absence.

**À savoir :**

- Les rôles viennent de la méthode du projet. Il en manque un ? Ajoutez-le dans le [Studio](03-methodes-studio.md).
- La méthode peut exiger ces visas pour passer un jalon : voir [Étapes et jalons](05-phases-jalons.md).
- La méthode n’accepte pas de réserve ? Changez le visa en **Favorable** quand les réserves sont levées.
- Le visa d’un rôle que la méthode n’exige pas informe, sans rien bloquer.

### Visas dans le fichier du projet

Le [fichier du projet](16-partage-de-projet.md) emporte les circuits, les motifs, les causes et l’historique. La personne qui le reçoit lit tout.
Elle ne peut ni changer ces visas, ni en inscrire dans vos circuits. Elle peut retirer un circuit et en ouvrir un à son nom.

## Donner son propre dossier à un projet

Un projet est d’abord rangé dans l’Espace de travail. Donnez-lui un dossier pour ouvrir ses fichiers dans l’Explorateur, ou pour le retrouver sur un
autre ordinateur. Ce dossier peut être sur le PC, sur un serveur, ou déjà utilisé.

1. Ouvrez la **Fiche projet**. En bas, dépliez **Autres réglages du projet**, puis allez à la carte **Dossier du projet**.
2. Cliquez sur **Choisir le dossier de ce projet…** et montrez le dossier.
3. Lisez ce que dit la fenêtre : dossier de serveur, dossier synchronisé, fichiers déjà présents.
4. Cliquez sur **Ranger le projet ici**.

Chaque fichier est copié puis contrôlé. Le projet change de place seulement à la fin. Vos documents s’ouvrent ensuite depuis Project OS, Word ou
l’Explorateur, et vos modifications deviennent des versions.

![Dossier du projet : son emplacement, sa copie et ses boutons](images/img-dossier-projet.webp)

| Sous-dossier | Ce qu’il contient |
|---|---|
| `Documents` | Les documents du projet. À côté de chaque schéma `.posschema`, son dessin `.svg` s’ouvre dans un navigateur |
| `Comptes rendus` | Un fichier Word par compte rendu validé |
| `Pièces jointes` | Les fichiers joints aux cartes et aux réunions, avec le nom de la carte ou de la réunion |
| `.project-os` | La copie du projet. N’y rangez rien et n’en retirez rien |

**À savoir :**

- **Toute personne qui a accès au dossier peut lire ces fichiers**, même sans Project OS.
- Les notes privées, le son, les transcriptions et les comptes rendus non validés n’y vont jamais.
- Vos fichiers déjà présents ne sont ni remplacés, ni déplacés, ni effacés.
- Le dessin d’un schéma est refait à chaque version. Pour changer le schéma, passez par Project OS : modifier le dessin n’y change rien.
- Le dossier doit être hors de l’Espace de travail, et hors du dossier d’un autre projet.
- Fermez d’abord les documents du projet dans Word ou Excel. Un document resté ouvert est nommé, et rien ne démarre.
- Modifier ou effacer un compte rendu dans le dossier ne change rien dans Project OS. Une correction validée ajoute un nouveau fichier.
- Gardez le fichier `projet-project-os.json` : il dit à quel projet appartient le dossier.
- Dans une équipe, ce choix ne vaut que pour votre ordinateur. Chaque membre prend un dossier différent.

**Montrer le dossier** l’ouvre dans l’Explorateur. **Ramener dans l’Espace de travail** fait le chemin inverse, et laisse vos autres fichiers dans le
dossier. Pour choisir un autre dossier, ramenez d’abord le projet dans l’Espace de travail.

### Quand le dossier pose problème

La carte **Dossier du projet** dit ce qui ne va pas, et pourquoi. Rien n’est écrit ailleurs en attendant.

| Ce que vous voyez | Que faire |
|---|---|
| **Dossier injoignable** | Branchez le disque ou rétablissez la connexion, puis **Réessayer** |
| **Dossier en lecture seule** | Demandez le droit d’y écrire ou libérez de la place, puis **Réessayer** |
| **Dossier à confirmer** | Il a été choisi sur un autre ordinateur. Vous le reconnaissez ? **Utiliser ce dossier**. Sinon, n’acceptez pas |
| **Dossier introuvable** | S’il a été déplacé ou renommé, **Retrouver le dossier…** |
| **Dossier d’un autre projet** | **Retrouver le dossier…** et montrez le bon |
| Un fichier est introuvable dans le dossier | **Retrouver le fichier…** s’il a été renommé, **Le recréer** s’il a été effacé |
| Un document a deux contenus différents | Celui du dossier est utilisé. Comparez avec l’autre, puis **J’ai comparé** |
| Le déplacement s’est arrêté | **Reprendre** ou **Annuler le déplacement**. Vos documents sont toujours là |
| **Remettre la fiche** est proposé | Cliquez dessus : le fichier `projet-project-os.json` manque |

**Le dossier est perdu pour de bon ?** Cliquez sur **Reprendre sans le dossier…**. Chaque document repart de sa dernière version enregistrée. Ce qui a
changé depuis dans le dossier n’est pas repris.

**Le dossier perdu revient ?** Cliquez sur **Choisir le dossier de ce projet…** et montrez-le. **Reprendre ce dossier** le rattache avec ses fichiers.

**Compte rendu validé pendant une absence du dossier.** La validation se fait. Le fichier Word s’écrit au retour du dossier.

La sauvegarde prend aussi les documents et les pièces jointes de ce dossier, mais pas vos autres fichiers : voir
[Espace de travail et sauvegarde](02-espace-sauvegarde.md#projets-qui-ont-leur-dossier).

### La copie du projet

Le dossier garde aussi vos tâches, vos réunions et vos décisions, dans une copie du projet. Elle ne se lit que dans Project OS.

Elle se fait toute seule :

- deux minutes après votre dernier changement, ou toutes les trente minutes si vous travaillez sans pause ;
- quand vous quittez le projet, verrouillez l’Espace de travail ou fermez Project OS.

La carte donne la date de la dernière copie. **Mettre à jour la copie maintenant** en fait une tout de suite.

**À savoir :**

- Pour rouvrir la copie, il faut votre Espace de travail, sa [feuille de secours](02-espace-sauvegarde.md#clé-de-secours-à-imprimer) ou le mot de
  passe du projet. Sans aucun des trois, elle est perdue.
- Elle ne remplace pas une sauvegarde : elle contient ce seul projet, et pas tout.
- Le son, les transcriptions, les notes privées, les temps passés, les affectations et les taux n’y sont jamais.
- Les trois dernières copies sont gardées.
- Les anciennes versions des documents suivent peu à peu, et le dossier grossit avec le temps. Celles rangées dans le dossier partagé de l’entreprise
  n’y sont pas copiées.

| Ce que vous voyez | Ce que cela veut dire |
|---|---|
| « En attente. » | La copie n’a pas pu se faire. La raison est à côté, et Project OS réessaie tout seul |
| Le coffre à mots de passe est fermé | La copie en a besoin. **Mettre à jour la copie maintenant** vous demande de l’ouvrir |
| Vos changements ne sont plus copiés depuis plusieurs jours | Vérifiez que le dossier répond. L’Espace de travail, lui, a bien tout enregistré |
| « Deux copies différentes. » | Le projet a changé à deux endroits. **Ouvrir ce dossier pour comparer…** montre les deux, et vous choisissez |
| La dernière copie n’était plus dans le dossier | Elle a été effacée ou modifiée hors de Project OS. Il en fait une nouvelle |
| Une autre personne ou un autre ordinateur a aussi écrit dans ce dossier | C’est un simple avis : quelqu’un d’autre se sert de ce projet |
| **Dossier repris ailleurs** | Un autre Espace de travail tient maintenant le projet. Vos changements restent ici, sans être copiés |
| « Le fichier qui sert à rouvrir les copies… » | Il a changé ou il est abîmé. Lisez la raison, puis cliquez sur le bouton proposé |
| Des fichiers d’anciennes copies sont restés | Ils datent d’avant la dernière reprise. **Retirer les anciennes copies…** les efface pour de bon |

### Partager un projet

Un collègue doit ouvrir ce projet sur son ordinateur ? Il lui faut l’accès au dossier et un mot de passe.

1. Dans la carte **Dossier du projet**, cliquez sur **Partager ce projet…**. Le dossier doit être joignable.
2. Écrivez le **Nouveau mot de passe du projet**, puis la **Confirmation**. Il faut 12 caractères au moins.
3. Cliquez sur **Mettre ce mot de passe**.
4. Donnez-le de vive voix. Ne l’écrivez jamais dans le dossier.

Votre collègue suit ensuite [Ouvrir le projet d’un dossier](#ouvrir-le-projet-dun-dossier).

**À savoir :**

- Un seul Espace de travail tient le projet à la fois. Si votre collègue le reprend, le vôtre n’y dépose plus de copie.
- Pour travailler à plusieurs en même temps, créez plutôt une [équipe](17-equipe.md). La carte **Partage avec l’équipe** a un bouton du même nom.
- Project OS ne garde pas le mot de passe. Oublié ? Choisissez-en un autre dans la même fenêtre, avec **Changer le mot de passe**.
- **Les documents, comptes rendus et pièces jointes se lisent sans mot de passe.** Seuls les droits d’accès au dossier les protègent.

### Écarter une personne

Un mot de passe donné ne se reprend pas. Le changer ou le retirer ne suffit pas pour écarter une personne qui l’a eu.

1. Cliquez sur **Partager ce projet…**, puis sur **Changer la clé du projet…**.
2. Si vous partagez encore le projet, choisissez un mot de passe qui n’a jamais servi. Sinon, laissez vide.
3. Cliquez sur **Changer la clé du projet**.
4. Faites retirer à cette personne l’accès au dossier.

Les copies suivantes ne s’ouvrent plus avec l’ancien mot de passe. Ce que la personne a déjà lu ou copié reste lisible pour elle.

**À savoir :**

- Votre Espace de travail et sa feuille de secours ouvrent toujours le projet.
- Vous avez repris le projet d’une personne qui ne doit plus le suivre ? Faites les mêmes gestes.
- La personne garde une ancienne sauvegarde de votre Espace de travail ? Suivez plutôt
  [Renouveler la clé des projets](02-espace-sauvegarde.md#renouveler-la-clé-des-projets).
- Après ce renouvellement, le projet n’a plus de mot de passe. La carte propose **Choisir un nouveau mot de passe…** ou **Je ne le partage plus**.

### Ouvrir le projet d’un dossier

Votre ordinateur est perdu, vous en utilisez deux, ou un collègue prend la suite ? Le dossier du projet suffit pour continuer.

1. À l’accueil, cliquez sur **Ouvrir le projet d’un dossier…**. Le même bouton est dans **Projets**, sous **Autres façons de créer**.
2. Cliquez sur **Choisir le dossier…** et montrez le dossier du projet.
3. Si l’écran le demande, donnez le mot de passe du projet ou les mots de la feuille de secours. **J’ai la feuille de secours** passe à la feuille.
4. Cliquez sur **Ouvrir**, puis lisez ce qui sera repris et ce qui ne le sera pas.
5. Si le dossier sert à un autre Espace de travail, écrivez pourquoi vous le reprenez. Votre réponse va dans le Journal du projet.
6. Cliquez sur **Reprendre ce projet**. Vos fichiers restent dans le dossier.

**À savoir :**

- Sur un ordinateur neuf, créez d’abord votre Espace de travail. Le dossier vous est demandé juste après.
- La feuille de secours est celle de l’Espace de travail qui tenait le projet.
- Une copie vient d’un ordinateur inconnu ? Demandez à son propriétaire le repère affiché chez lui dans **Partage de projets**. S’il est le même,
  cliquez sur **C’est bien cette personne**.
- Les deux ordinateurs doivent avoir la même version de Project OS. Sinon, un message dit lequel mettre à jour.
- Un projet dans la corbeille se restaure d’abord. Un projet supprimé pour de bon ne peut pas revenir dans le même Espace de travail.

| Contenu | Après la reprise |
|---|---|
| Tâches, réunions, décisions, documents | Repris |
| Anciennes versions des documents | Reprises dans les minutes qui suivent, si l’autre ordinateur les avait copiées |
| Son, transcriptions, notes privées, temps passés, affectations, taux | Non repris |
| Fiches de personnes, jours de travail, modèles, connexions, extensions | À régler sur chaque ordinateur |

**Sur l’autre ordinateur**, rien n’est perdu. La carte **Dossier du projet** dit que le dossier a été repris.

**Ni mot de passe, ni feuille de secours ?** Sur l’autre ordinateur, créez la clé de secours dans **Paramètres**, **Protection et mots de passe**. S’il est
perdu, restaurez une de ses sauvegardes.

**Des copies ont été « faites avec une autre clé » ?** Des changements récents peuvent manquer. Demandez à la personne qui tenait le projet. Si vous
le reprenez, changez ensuite sa clé.

### Quand le projet a changé des deux côtés

Project OS ne mélange jamais deux suites. Il les montre côte à côte, avec leurs dates et ce que chacune a de plus.

1. Lisez les deux colonnes. L’une dit aussi ce qui restera sur cet ordinateur, hors du projet, par exemple vos notes privées ou vos temps passés.
2. Choisissez **Continuer avec cette copie** ou **Continuer avec ce qui est sur cet ordinateur**.
3. Cliquez sur **Reprendre ce projet**.

Une copie de l’autre suite reste dans le dossier. Vous la reprenez par le même geste.

### Quand vous supprimez pour de bon

- **Supprimer définitivement** un document retire aussi ses anciennes versions du dossier.
- Ce geste retire aussi les copies mises de côté après un choix entre deux suites. L’écran vous prévient avant.
- La copie d’un autre ordinateur que vous n’avez jamais reprise reste dans le dossier.
- Si vous supprimez définitivement le projet, Project OS retire du dossier les fichiers qu’il y a posés. Les vôtres y restent.
- Un ancien dossier quitté par **Reprendre sans le dossier…** garde ses fichiers : effacez-les vous-même.

## Ranger les documents dans un dossier partagé de l’entreprise

Ce réglage range les documents et les modèles de tous vos projets dans un même dossier de l’entreprise. Sans lui, ils restent dans l’Espace de
travail. Un projet qui a son propre dossier n’est pas concerné.

1. Ouvrez **Paramètres**, groupe **Avancé**, rubrique **Dossier des documents**.
2. Cliquez sur **Choisir un dossier…**.
3. Montrez un dossier vide, hors de l’Espace de travail. Un dossier déjà réglé sur un autre poste convient aussi.

Project OS contrôle le dossier, y copie les documents, puis vérifie chaque copie. Les nouveaux documents vont ensuite dans ce dossier.

Rien n’est écrasé ni supprimé : les anciennes copies restent où elles étaient. Si un fichier différent est déjà à la place d’un document, le réglage
ne change pas.

**Contrôler le dossier** dit s’il répond. **Changer de dossier…** en choisit un autre. **Ranger de nouveau les documents dans l’Espace de travail**
fait le chemin inverse.

**À savoir :**

- **Toute personne qui a accès au dossier peut lire les documents**, même sans Project OS. Seuls les droits du partage les protègent.
- L’entreprise doit sauvegarder ce dossier : vos sauvegardes ne le contiennent pas.
- Si deux personnes changent le même document en même temps, l’une peut écraser l’autre.
- Chaque poste règle son propre dossier.
- Ce dossier sert aussi à prêter ou à donner un projet : voir [Partager un projet par fichier](16-partage-de-projet.md).
- Les pièces de réunion, les imports et les enregistrements restent dans l’Espace de travail.
- Un chemin réseau du type `\\serveur\partage` n’a pas encore été essayé en vrai. Faites un essai avant d’y ranger vos documents.

### Quand un fichier n’est pas copié

Project OS laisse de côté les liens, les fichiers qu’il n’arrive pas à lire et les disques sans lettre. Un disque sans lettre s’ouvre comme un simple
dossier, au lieu de `D:` par exemple. L’écran donne la liste et dit quoi faire.

- **Aucun document enregistré n’est touché.** Le dossier change, et la liste vous informe.
- **Un document enregistré est touché.** Le dossier ne change pas. Corrigez ce qui est indiqué, puis recommencez.
- **Vous voulez changer malgré tout.** Cochez la case qui dit que ces documents seront introuvables, puis cliquez sur **Changer quand même**. Pour les
  retrouver, revenez à l’ancien dossier : leurs fichiers y sont restés.

Un disque sans lettre que Project OS utilise déjà s’autorise dans **Paramètres**, groupe **Avancé**, rubrique **Dossiers à autoriser**.
Faites-le seulement si vous avez branché ce disque vous-même.

Le retour dans l’Espace de travail est refusé quand il y manque une version enregistrée. La liste dit laquelle.

### Quand le dossier partagé ne répond pas

- L’Espace de travail s’ouvre quand même. La rubrique **Dossier des documents** dit « dossier injoignable ».
- Les documents ne se lisent pas et ne s’enregistrent pas. Rien n’est écrit ailleurs à la place.
- Si la coupure arrive pendant un enregistrement, le message dit que rien n’est enregistré. Project OS remet le dossier en ordre à son retour.
- Un fichier changé entre-temps par quelqu’un reste tel quel. Le Journal dit où l’ancien contenu est gardé.

**L’Espace de travail ne s’ouvre pas parce qu’il manque des documents ?** L’accueil demande s’ils sont dans un dossier partagé de l’entreprise :

- Montrez ce dossier avec **Parcourir…**, puis cliquez sur **Ouvrir l’Espace de travail avec ce dossier**.
- Sinon, **Ouvrir sans ces documents** donne accès au reste. Les fichiers absents sont listés dans
  [Fichiers à vérifier](02-espace-sauvegarde.md#fichiers-à-vérifier).

Pour restaurer une sauvegarde, voir [Restaurer](02-espace-sauvegarde.md#restaurer). Pour changer de PC, voir
[Changer d’ordinateur](02-espace-sauvegarde.md#changer-dordinateur).

## Types de fichiers lus

Cet écran dit ce que Project OS sait faire de chaque type de fichier.

1. Ouvrez **Paramètres**, groupe **Avancé**, rubrique **Types de fichiers lus**.
2. Dans **Quel fichier ?**, écrivez un nom ou une extension, par exemple « Excel » ou « .mpp ».

La réponse s’affiche aussitôt. Elle dit si vous pouvez importer, prévisualiser, exporter, générer, modifier ou diffuser ce type de fichier.

| Type de fichier | Dans Project OS |
|---|---|
| Word `.docx` | Lire, créer, et modifier les titres, les paragraphes et les tableaux simples |
| Excel `.xlsx` | Lire, créer, et modifier les cellules sans formule |
| PowerPoint `.pptx` | Lire, créer, et modifier le texte des diapositives, des tableaux et des notes |
| OpenDocument `.odt`, `.ods`, `.odp` | Lire et créer |
| PDF `.pdf` | Voir, et créer à partir d’un document |
| Anciens fichiers `.doc`, `.xls`, `.ppt` | Ajouter : ils sont convertis au format actuel |

**Convertir un fichier** demande un logiciel sur le poste, pour l’afficher en pages, en faire un PDF ou ajouter un ancien format. Sous Windows, Word,
Excel et PowerPoint suffisent.

Installez LibreOffice, gratuit, si l’un d’eux manque, ou pour un dessin Visio, Publisher ou Draw. L’écran dit ce qu’il a trouvé sur le poste. Après
une installation, cliquez sur **Détecter de nouveau**. Il dit aussi si les fichiers OneNote `.one` peuvent être lus.

Pour reprendre un courriel, un agenda ou un planning, voir [Importer](10-import.md).

**Tous les formats et leur détail** ouvre la liste complète. Vous la filtrez par **Famille** et par **État**. Chaque case dit « pris en charge »,
« partiellement pris en charge » ou « à faire ». La mention « avec convertisseur » veut dire qu’il faut Office ou LibreOffice.

**À savoir :**

- Dans un document Word, les commentaires et les révisions se lisent sans se modifier. Les passages qui en portent sont verrouillés.
- Dans la liste complète, « Diffuser » veut dire enregistrer une copie du fichier. Le geste, par exemple
  **Exporter une copie (.xlsx)…**, est sur la page du document, dans le menu **…** de la version.
