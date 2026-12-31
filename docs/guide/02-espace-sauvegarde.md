# 2. Espace de travail et sauvegarde

[Retour au sommaire](README.md)

## Où sont mes données ?

Vos données sont à trois endroits. Rien n’est envoyé ailleurs sans que vous l’ayez choisi.

- **L’Espace de travail** est un dossier de votre PC. Il contient tous vos projets, le Journal, le son et les transcriptions des réunions. Les
  documents y sont aussi, sauf ceux d’un projet qui a son propre dossier.
- **Le dossier du projet** est facultatif : vous choisissez où il se trouve. Il contient les documents, les pièces jointes et les comptes
  rendus validés de ce projet.
- **Les sauvegardes** sont là où vous les rangez. Chacune contient l’Espace de travail, avec les documents et les pièces
  jointes des dossiers de projet.

Pour voir où est votre Espace de travail, passez la souris sur son nom, dans la barre de gauche.

### Ce qui est chiffré, ce qui reste lisible

Le mot de passe de l’Espace de travail chiffre les données de vos projets : projets, actions, décisions, notes, journal. Pour les
lire, il faut ce mot de passe, votre [clé de secours](#clé-de-secours-à-imprimer) ou un poste qui s’en souvient. Il ne chiffre pas tous les
fichiers.

| Endroit | Lisible sans Project OS | Chiffré |
|---|---|---|
| **Espace de travail** | documents en cours, pièces jointes, fichiers échangés | données des projets, anciennes versions, son, fichiers importés |
| **Dossier du projet** | documents, pièces jointes, comptes rendus validés | copie du projet, anciennes versions des documents |
| **Sauvegarde** | rien | tout |

- **Sur votre PC**, activez le chiffrement de l’appareil de Windows (BitLocker) pour protéger aussi les fichiers lisibles. Ne rangez pas
  l’Espace de travail dans un dossier synchronisé.
- **Dans le dossier d’un projet**, seuls les droits d’accès au dossier protègent les fichiers lisibles.

### Que faire selon votre besoin

- **Pour ne rien perdre**, faites des [sauvegardes](#sauvegarder) : l’Espace de travail n’existe que sur votre PC.
- **Pour partager les documents d’un projet**, donnez-lui son [propre dossier](08-documents-modeles.md#donner-son-propre-dossier-à-un-projet).
  Toute personne qui a accès à ce dossier peut les lire.
- **Pour remettre un projet complet à lire**, faites-en une [archive](#exporter-une-archive-du-projet-à-lire).
- **Pour changer de PC**, suivez [Changer d’ordinateur](#changer-dordinateur).
- **Pour travailler à plusieurs**, créez une [équipe](17-equipe.md). Les échanges passent, chiffrés, par un dossier partagé ou un petit serveur.

**À savoir :**

- Les documents peuvent aussi aller dans un
  [dossier partagé de l’entreprise](08-documents-modeles.md#ranger-les-documents-dans-un-dossier-partagé-de-lentreprise). Tout y est lisible par
  ceux qui y ont accès, anciennes versions et modèles compris, et la sauvegarde ne prend pas ces fichiers.
- Les réglages de ce poste et les mots de passe de vos services restent sur ce PC, hors de l’Espace de travail. La sauvegarde ne les prend pas.

## L’Espace de travail

L’Espace de travail réunit vos projets, vos méthodes, vos documents et leur historique. Il fonctionne sans réseau.

### Ouvrir ou changer d’Espace de travail

Au démarrage, l’application rouvre le dernier Espace de travail utilisé. Pour en prendre un autre :

1. Cliquez sur **Changer**, en bas de la barre de gauche. Si une saisie n’est pas enregistrée, **Continuer la saisie** vous laisse la finir.
2. Cliquez sur son nom dans **Mes Espaces de travail**, puis donnez son mot de passe s’il est demandé.
3. S’il n’est pas dans la liste, ouvrez **Ouvrir un autre Espace de travail ou en créer un**, puis **Choisir le dossier d’un Espace de travail…**.

**À savoir :**

- **Retirer** enlève un Espace de travail de la liste. Son dossier n’est pas effacé.
- « Dossier introuvable » veut dire que le dossier a été déplacé ou supprimé. S’il a été déplacé, montrez-le avec l’étape 3.
- Si les documents sont dans un dossier partagé que ce poste ne connaît pas, l’accueil vous le demande. **Ouvrir sans ces documents** ouvre quand
  même l’Espace de travail et liste les fichiers absents.

### Choisir un bon dossier

Prenez un dossier à vous, sur le PC, avec un chemin court : par exemple `C:\ProjectOS`. L’application contrôle le dossier choisi.

| Dossier choisi | Ce que fait l’application |
|---|---|
| Synchronisé : OneDrive, SharePoint, Dropbox, Google Drive, iCloud Drive, Nextcloud, Box… | Elle propose un dossier du PC : **Utiliser …** |
| Chemin de plus de 90 signes | Elle le signale : Word ou l’Explorateur pourraient ne pas ouvrir certains fichiers. |
| Dossier réseau | Elle le signale : l’Espace de travail s’utilise par une seule personne à la fois. |
| Dossier de Windows ou des programmes, racine d’un disque, dossier contenant votre dossier personnel | Elle le refuse. |

Un service de synchronisation copie les fichiers pendant que vous travaillez, ce qui peut abîmer l’Espace de travail. Pour garder une copie
hors du PC, faites plutôt une [sauvegarde](#sauvegarder).

**À savoir :** pour créer quand même l’Espace de travail dans ce dossier, cochez **Je garde ce dossier quand même**. Un service que
l’application ne connaît pas n’est pas signalé.

### Changer le mot de passe

1. Ouvrez **Paramètres**, **Protection et mots de passe**, partie **Changer de mot de passe**.
2. Tapez le mot de passe actuel, puis deux fois le nouveau. Il faut 12 caractères au moins.
3. Si quelqu’un a pu connaître l’ancien, cochez **Renouveler aussi la clé** : voir [Renouveler la clé des projets](#renouveler-la-clé-des-projets).
4. Cliquez sur **Changer le mot de passe**, et notez le nouveau en lieu sûr.

**À savoir :**

- Un Espace de travail restauré depuis une ancienne sauvegarde garde le mot de passe de ce jour-là.
- Sur votre PC personnel, **Se souvenir sur ce poste** évite de taper le mot de passe à chaque ouverture. **Oublier ce poste** fait l’inverse.
  Ces boutons sont dans la même page, et demandent le mot de passe.

### Verrouillage automatique

Si vous vous éloignez, l’Espace de travail se ferme et redemande son mot de passe. Cela arrive dans trois cas :

- vous verrouillez l’ordinateur (Windows + L) ;
- l’ordinateur se met en veille ;
- vous ne faites rien pendant 15 minutes.

Pour le verrouiller vous-même, cliquez sur le cadenas, en bas du menu de gauche, à côté du nom de l’Espace de travail.

Après le mot de passe, vous retrouvez la page où vous étiez.

Pour changer cette durée, allez dans **Paramètres**, **Protection et mots de passe**, **Verrouiller l’Espace de travail sans activité**. Choisissez
de 5 à 60 minutes, ou **Jamais**. Le verrouillage de l’ordinateur et la veille comptent toujours.

**À savoir :**

- Si ce poste se souvient du mot de passe, l’Espace de travail ne se verrouille pas, et le cadenas n’est pas là. Pour qu’il se verrouille, tapez-le au
  même endroit, puis cliquez sur **Oublier ce poste**.
- Pendant un enregistrement, une projection, une sauvegarde ou l’exécution d’une extension, le verrouillage attend la fin. Si vous avez cliqué sur le cadenas, l’écran vous le dit : cliquez de nouveau après.
- Certaines saisies ne peuvent pas être gardées : analyse modifiée, import en préparation, simulation de charge, vote ouvert. L’Espace de travail
  reste alors ouvert, et l’écran vous le dit à votre retour. Enregistrez avant de vous éloigner.
- Une fois verrouillé, il n’affiche plus vos rappels : une notification vous invite seulement à l’ouvrir. Une sauvegarde programmée manquée se
  fait à la réouverture.

### Retrouver un texte non enregistré

Avant le verrouillage, l’application enregistre le document, le schéma, le brouillon de méthode ou la fiche en cours. Vos autres textes sont
gardés, chiffrés, dans l’Espace de travail. À la réouverture, un encadré **Saisie retrouvée** les montre :

- **Copier** ou **Tout copier** reprend le texte ;
- **Ouvrir la page** vous ramène là où vous l’écriviez ;
- **Supprimer cette saisie…** l’efface.

**À savoir :**

- Rien n’est créé ni envoyé à votre place. Le gras et les listes sont à refaire, et un mot de passe tapé n’est jamais gardé.
- Votre texte n’est proposé qu’à vous, sur le poste où vous l’avez écrit. Sur un autre de vos postes, cliquez sur **Le reprendre ici**.
- Une autre personne voit seulement qu’un texte de votre part attend. Elle peut le lire, puis le supprimer, après une confirmation chaque fois.
  Le Journal note la suppression, sans le texte.

### Après un arrêt brutal

Coupure de courant, panne de Windows : ce que vous écriviez est gardé toutes les 5 secondes environ, chiffré, dans l’Espace de travail. À la
réouverture, un encadré le propose :

- pour un document, un schéma, une méthode, un commentaire, un formulaire, un sondage, une analyse ou un modèle, **Reprendre** remet tout en place ;
- pour les autres écrans, **Saisie retrouvée** montre le texte à recopier.

**À savoir :**

- Rien n’est enregistré à votre place. Tant que vous n’avez pas répondu, la dernière version enregistrée reste la bonne.
- Un mot de passe n’est jamais gardé, ni une réponse à un sondage anonyme.
- Si vous quittez en choisissant de ne pas enregistrer, la copie est effacée aussi.

### Une seule personne à la fois

Un Espace de travail s’ouvre sur un seul poste à la fois. S’il est resté ouvert sur un autre poste, l’accueil dit quel compte l’utilise et depuis
quand.

1. Vérifiez que l’autre poste ne l’utilise plus, puis cochez la case qui le confirme.
2. Cliquez sur **Reprendre l’Espace de travail sur ce poste**, puis donnez le mot de passe s’il est demandé.

![Espace de travail resté ouvert ailleurs : case cochée, reprise possible](images/img-espace-ouvert-ailleurs.webp)

Après une coupure de courant, l’écran peut afficher **Espace de travail peut-être encore ouvert sur ce poste**. Vérifiez qu’aucune autre fenêtre de
Project OS n’est ouverte, même dans une autre session Windows. Cochez la case, puis cliquez sur **Reprendre l’Espace de travail**. Si l’application ne sait plus qui l’utilisait, elle affiche **Espace de travail
peut-être encore ouvert** : vérifiez aussi les autres postes.

Chaque reprise est inscrite au Journal.

Si le message nomme un fichier qui ne vient pas de Project OS dans le dossier `.project-os.lock`, fermez Project OS sur tous vos ordinateurs. Sortez
ensuite ce fichier de ce dossier, puis recommencez.

### Fichiers à vérifier

L’application contrôle les fichiers qu’elle garde : versions, modèles, enregistrements, fichiers importés, extensions, pièces jointes. Si l’un
d’eux manque ou a changé, l’Espace de travail s’ouvre quand même. En haut de l’écran, le panneau **Fichiers à vérifier** nomme chaque fichier et
dit s’il est absent, endommagé ou illisible.

Vous pouvez continuer à travailler : seul le fichier signalé ne s’ouvre pas. Pour le réparer :

| Vous avez… | Cliquez sur |
|---|---|
| une sauvegarde qui contient ce fichier | **Remplacer depuis une sauvegarde…**. Choisissez-la, donnez son mot de passe, puis **Remplacer la pièce** |
| une copie du fichier d’origine | **Remplacer par un fichier…**. Choisissez-la, puis **Remplacer la pièce** |
| aucune copie | **Je n’ai aucune copie…**, puis **Déclarer la pièce perdue** (ou **Déclarer la pièce perdue et sauvegarder le reste**) |

**À savoir :**

- Un fichier n’est accepté que s’il est identique à celui qui avait été enregistré. Le Journal note chaque remplacement.
- Une pièce déclarée perdue ne s’ouvrira plus, et les sauvegardes ne la réclament plus. Si une sauvegarde est programmée, elle se fait
  aussitôt, sauf si un autre fichier la bloque.
- Un fichier illisible est peut-être retenu par un autre programme, comme l’antivirus. Attendez un peu, puis vérifiez de nouveau.
- Tant qu’un fichier est absent ou modifié, la sauvegarde se fait sans lui et se dit **incomplète** : elle nomme ce qui manque, aussi au moment
  de la restaurer. Elle ne remplace jamais un fichier existant : choisissez un nom nouveau.
- Les sauvegardes programmées gardent, en plus du nombre choisi, la dernière qui contient encore le fichier.
- Un fichier illisible, ou remplacé par un lien, empêche la sauvegarde.
- Si une sauvegarde nomme une pièce jointe abîmée, ajoutez de nouveau ce fichier au même endroit.
- Le contenu des fichiers est relu en arrière-plan. Pour tout relire maintenant, ouvrez **Paramètres**, **Sauvegarde et restauration**, puis
  **Autres gestes**, et cliquez sur **Vérifier les fichiers**.

### Fichiers sans usage

Après un arrêt brutal, des fichiers peuvent rester sans servir à rien. L’application ne les efface jamais d’elle-même. S’il y en a, la page
**Sauvegarde et restauration** les compte, sous **Autres gestes** :

- **Fichiers mis de côté** : ils sont dans le dossier `fichiers-mis-de-cote` de l’Espace de travail. Pour les effacer, cliquez sur **Vider…**.
- **Fichiers gardés sans usage** : plus aucun document ni projet ne les utilise. Pour les effacer, cliquez sur **Supprimer…**.

**À savoir :** ces fichiers ne sont dans aucune sauvegarde, et les effacer est définitif. Si le dossier de l’Espace de travail est revenu à un état
plus ancien, ils contiennent peut-être votre travail récent. Dans le doute, gardez-les.

### Si l’Espace de travail ne s’ouvre pas

Un fichier essentiel du dossier est peut-être absent ou abîmé. Le message à l’écran le nomme. Si vous avez déplacé ce fichier, remettez-le à sa place.

Pour le petit fichier `project-os-workspace.json`, vos projets n’y sont pas : ils sont dans un autre fichier. Cliquez sur **Refaire ce fichier et
ouvrir**. Le mot de passe vous est demandé comme d’habitude, et vous retrouvez votre travail.

Pour un autre fichier, ou si cela échoue :

1. Ne changez rien dans le dossier de l’Espace de travail, et faites-en une copie complète.
2. À l’accueil, cliquez sur **Restaurer une sauvegarde…** et choisissez la plus récente : voir [Restaurer](#restaurer).

### Récupérer une base abîmée

Aucune sauvegarde, ou une sauvegarde trop ancienne ? Sous le message de l’accueil, cliquez sur **Récupérer ce qui se lit encore…**.

1. Vérifiez le dossier proposé pour le nouvel Espace de travail.
2. Cliquez sur **Récupérer**. Donnez votre mot de passe, ou votre clé de secours, s’ils sont demandés.
3. Lisez ce qui manque, puis cliquez sur **Ouvrir l’Espace de travail récupéré**.

L’application relit la base morceau par morceau. Un élément qui ne se lit plus est refait d’après son historique quand c’est possible.

**À savoir :**

- L’Espace de travail abîmé n’est jamais modifié. Gardez-le jusqu’à ce que vous ayez vérifié l’autre.
- Le compte rendu nomme les projets et les éléments perdus ou refaits. Quand l’application ne peut pas savoir s’il manquait autre chose, elle le dit.
- Une sauvegarde récente reste préférable : elle rend tout.
- Les projets qui ont leur propre dossier y restent rangés. Ne vous servez plus de l’ancien Espace de travail.
- En équipe, l’Espace de travail récupéré ne fait plus partie de l’équipe. Demandez un code d’invitation à un administrateur pour y revenir.
- Si le tout début du fichier est détruit, rien ne se relit : seule une sauvegarde aide.

### Mise à jour de l’Espace de travail

Une nouvelle version de l’application peut devoir mettre à jour votre Espace de travail. Elle fait d’abord une sauvegarde de sécurité. Pendant ce
temps, **Annuler l’ouverture** arrête tout, et rien n’est modifié. Ensuite, un bandeau donne la date de cette sauvegarde. **Voir les sauvegardes** y
mène.

S’il manque un fichier, l’écran le nomme. Remettez-le à sa place si vous le pouvez. Sinon, cliquez sur **Mettre à jour sans ce fichier**.

Ces sauvegardes sont dans **Sauvegarde et restauration**, sous **Autres gestes**, carte **Sauvegardes automatiques**. Vous pouvez les vérifier, les
restaurer ou les supprimer.

**À savoir :** l’application garde les 3 plus récentes. Elles ne s’ouvrent que sur ce PC et ne remplacent pas une sauvegarde rangée ailleurs.

### Revenir à la version précédente

Un Espace de travail mis à jour ne s’ouvre plus avec une version plus ancienne de l’application. Pour revenir en arrière :

1. Réinstallez la version précédente sur ce même PC.
2. À l’accueil, cliquez sur **Restaurer une sauvegarde…**. Si besoin, ouvrez d’abord **Ouvrir un autre Espace de travail ou en créer un**.
3. Choisissez la sauvegarde de sécurité, dans le dossier `files/backup/auto` de l’Espace de travail. Son nom porte la date de la mise à jour.
4. Choisissez un dossier vide pour l’Espace de travail restauré.

Votre dernière sauvegarde faite avant la mise à jour convient aussi. Ce que vous avez saisi depuis n’y sera pas.

## Clé de secours à imprimer

La **clé de secours** est une feuille de treize mots. Elle rouvre l’Espace de travail si vous oubliez son mot de passe.

- Cette feuille **ouvre tout l’Espace de travail**, sans le mot de passe : rangez-la comme la clé d’un coffre.
- Elle **ouvre aussi vos prochaines sauvegardes**, sans les remplacer. Qui trouve la feuille et une sauvegarde peut tout lire : gardez-les à deux
  endroits.
- **Personne ne peut la refaire à votre place** si vous la perdez avec le mot de passe.

### La créer

Elle vous est proposée dès la création de l’Espace de travail. Pour la créer plus tard :

1. Dans **Paramètres**, **Protection et mots de passe**, partie **Clé de secours à imprimer**, cliquez sur **Créer la clé de secours…**.
2. Donnez le mot de passe de l’Espace de travail, puis cliquez sur **Montrer la feuille**.
3. Cliquez sur **Imprimer la feuille…**, ou recopiez-la à la main.
4. Cliquez sur **J’ai ma feuille** et recopiez les trois mots demandés, pour vérifier qu’elle est lisible.
5. Cliquez sur **Créer la clé de secours**. Rien n’est enregistré avant ce dernier clic.

![Clé de secours à imprimer : repère, date et treize mots numérotés](images/img-cle-secours.webp)

**À savoir :**

- Imprimez sur du papier. Un fichier PDF de la feuille ouvre tout l’Espace de travail et ses sauvegardes : ne le laissez pas sur le poste.
- L’application ne garde pas ces mots. Une fois la fenêtre fermée, elle ne peut plus vous les montrer.
- Si l’Espace de travail se verrouille avant la fin, recommencez et jetez la feuille déjà imprimée.

### S’en servir

1. À l’accueil, cliquez sur l’Espace de travail. Ouvrez **Mot de passe oublié ?**, puis cliquez sur **J’ai ma clé de secours**.
2. Prenez la feuille dont l’écran donne le **repère** et la date. Un repère ressemble à « K7MQ-2R ».
3. Recopiez les mots dans l’ordre. Majuscules et accents ne comptent pas, et un mot mal recopié est signalé.
4. Cliquez sur **Ouvrir avec la clé de secours**.
5. Choisissez un nouveau mot de passe. **Renoncer et fermer l’Espace de travail** garde l’ancien.

La feuille reste valable ensuite, et le Journal note qu’elle a servi.

**À savoir :**

- L’Espace de travail est déjà ouvert ? Dans **Protection et mots de passe**, ouvrez **Mot de passe oublié ?**, puis cliquez sur **Fermer l’Espace de
  travail et utiliser la feuille**.
- Votre ordinateur est perdu ? La feuille et une sauvegarde faite après sa création suffisent : voir [Restaurer](#restaurer).

### La refaire ou la retirer

La feuille reste valable quand vous changez le mot de passe. Pour la remplacer :

1. Dans la partie **Clé de secours à imprimer**, cliquez sur **Refaire la feuille…**.
2. Donnez le mot de passe de l’Espace de travail.
3. Si l’ancienne feuille a pu être vue ou perdue, cochez **Renouveler aussi la clé des données**.
4. Cliquez sur **Montrer la feuille**, puis imprimez-la et vérifiez-la comme la première fois.
5. Cliquez sur **Refaire la clé de secours**. Jusque-là, l’ancienne feuille reste la bonne.

Pour ne plus en avoir, cliquez sur **Retirer la clé de secours…**, donnez le mot de passe, puis cliquez sur **Retirer**. La même case vous est
proposée. Un mot de passe oublié ne pourra plus être remplacé.

**À savoir :**

- L’ancienne feuille ouvre toujours les anciennes sauvegardes et les anciennes copies du dossier de l’Espace de travail.
- Une feuille refaite n’ouvre pas les sauvegardes faites avant elle.

## Renouveler la clé des projets

Une personne ne doit plus suivre vos projets, mais elle a pu garder une ancienne sauvegarde ? Renouvelez la clé. Elle n’ouvrira pas les prochaines
copies de vos projets rangés dans leur dossier.

1. Dans **Paramètres**, **Protection et mots de passe**, remplissez **Changer de mot de passe** et cochez **Renouveler aussi la clé**.
2. Lisez la liste des projets qui n’auront plus de mot de passe, puis cliquez sur **Changer le mot de passe**.
3. Suivez l’avancement au même endroit, sous **Clé des projets**. Un dossier absent est nommé, et se met à jour à son retour.
4. Cliquez sur **Faire une sauvegarde…** aussitôt : celles d’avant n’ouvriront plus seules ces dossiers.
5. Pour partager encore un projet, choisissez un nouveau mot de passe dans sa **Fiche projet**, sous **Autres réglages du projet**,
   carte **Dossier du projet**. Sinon, cliquez sur **Je ne le partage plus**.

**À savoir :**

- Les copies déjà faites restent lisibles pour cette personne. Les documents, comptes rendus et pièces jointes du dossier aussi : retirez-lui
  l’accès au dossier.
- La feuille de secours reste valable. Si elle a pu être vue, refaites-la : vous y trouverez la même case.
- Si un autre Espace de travail tient un dossier, l’écran le dit. Demandez à la personne qui le tient de changer sa clé.

### Après un retour à une sauvegarde d’avant

Vous avez renouvelé la clé, puis restauré une sauvegarde plus ancienne ? Vos dossiers de projet demandent alors la feuille de secours du moment, ou
le mot de passe du projet.

- **Avec l’un des deux**, choisissez **Ouvrir le projet d’un dossier…** : les changements faits depuis la sauvegarde reviennent. Les étapes sont
  dans [Documents et modèles](08-documents-modeles.md#ouvrir-le-projet-dun-dossier).
- **Sans l’un ni l’autre**, après une restauration **À l’identique**, **Retrouver le dossier…** rend les documents, mais pas ces changements.

Ensuite, renouvelez de nouveau la clé. Un projet partagé attend aussi un nouveau mot de passe.

## Sauvegarder

Une sauvegarde est un fichier chiffré qui contient tout votre Espace de travail. Elle sert à tout retrouver après une panne, une perte ou un
changement d’ordinateur.

1. Ouvrez **Paramètres**, rubrique **Sauvegarde et restauration**. L’écran dit de quand date votre dernière sauvegarde.
2. Dans **Sauvegarder cet Espace de travail**, saisissez deux fois un **Mot de passe de la sauvegarde** d’au moins 12 caractères. Les mots de passe
   courants sont refusés : une phrase de quatre mots convient bien.
3. Cliquez sur **Créer une sauvegarde…**, puis choisissez où ranger le fichier : clé USB, disque externe ou dossier partagé.
4. Attendez le message **Sauvegarde créée et vérifiée**.

![Sauvegarde créée et vérifiée, avec son fichier et la date](images/img-sauvegarde.webp)

**Notez ce mot de passe ailleurs que sur ce PC.** Personne ne peut le retrouver. Sans lui, seule votre
[clé de secours](#clé-de-secours-à-imprimer) imprimée ouvre la sauvegarde.

**À savoir :**

- Le fichier ne peut pas aller dans le dossier de l’Espace de travail.
- Une clé USB au format FAT32 refuse un fichier de 4 Go ou plus. Choisissez un dossier du PC, ou un support au format exFAT ou NTFS.
- L’application n’efface jamais une sauvegarde faite à la main.
- **Annuler** arrête une sauvegarde en cours. Aucun fichier incomplet ne reste.
- Si un fichier abîmé empêche la sauvegarde, l’écran le nomme : voir [Fichiers à vérifier](#fichiers-à-vérifier).

### Ce que contient une sauvegarde

| Élément | Dans la sauvegarde ? |
|---|---|
| Projets, réunions, enregistrements, transcriptions, tâches personnelles, historique | Oui |
| Documents et pièces jointes, même rangés dans le dossier d’un projet | Oui |
| Autres fichiers que vous avez posés vous-même dans le dossier d’un projet | Non |
| Journal des opérations de ce poste : envois aux assistants, destinataires des courriels, appels d’extensions | Oui |
| Documents du « Dossier des documents » partagé de l’entreprise | Non : ils se sauvegardent avec ce dossier |
| Mots de passe et clés d’accès du coffre de ce PC | Non |
| Réglage de la sauvegarde programmée, sauvegardes automatiques | Non |

Elle contient aussi les réponses brutes d’un sondage anonyme encore ouvert, les notes privées des réunions, vos tâches
personnelles et votre plan du jour. Un export n’en contient pas. Pour ne pas emporter ces réponses, clôturez d’abord le sondage : seuls ses résultats restent.

**Un fichier à protéger.** Avec le fichier et son mot de passe, on peut tout lire. Transmettez-les séparément, et seulement à une personne de
confiance.

### Vérifier une sauvegarde

Contrôlez un fichier sans rien restaurer, par exemple après l’avoir copié ailleurs.

1. Dans **Sauvegarde et restauration**, dépliez **Autres gestes** et cliquez sur **Vérifier une sauvegarde…**.
2. Choisissez le fichier, donnez son mot de passe, puis cliquez sur **Vérifier**.

L’écran répond **Sauvegarde valide** et propose **Restaurer cette sauvegarde…**. Sinon, il donne la raison :

| Message | Ce que vous faites |
|---|---|
| « Ce fichier est abîmé ou incomplet… » | Le mot de passe n’est pas en cause. Prenez une autre copie du fichier. |
| « Mot de passe incorrect ou fichier modifié/endommagé » | Vérifiez le mot de passe, puis essayez une autre copie. |

### Projets qui ont leur dossier

Chaque sauvegarde prend aussi les documents et les pièces jointes rangés dans les [dossiers des projets](08-documents-modeles.md). L’écran dit
ensuite, projet par projet, ce qui est sauvegardé, ce qui ne l’est pas, et pourquoi.

**Vos autres fichiers posés dans ce dossier ne sont dans aucune sauvegarde de Project OS.** Ajoutez-les au projet, ou copiez-les vous-même ailleurs.
L’écran le rappelle après chaque sauvegarde qui concerne un tel dossier.

**Les fichiers Word du sous-dossier « Comptes rendus » n’y sont pas non plus**, mais le texte des comptes rendus est sauvegardé avec l’Espace de travail.

- **Dossier absent ou trop lent.** Le projet est nommé et la sauvegarde continue avec les autres. Un dossier qui met plus de 30 minutes est laissé de
  côté pour cette fois.
- **Copie gardée en plus.** Si des fichiers manquent, la dernière sauvegarde programmée qui les contient est gardée, et l’écran la nomme. Elle partira
  quand une nouvelle sauvegarde aura repris ces fichiers.
- **Fichiers dont vous ne voulez plus.** Supprimez cette copie vous-même. Elle contient aussi tout l’Espace de travail de ce jour-là.
- **Dossier perdu.** Dans la **Fiche projet**, sous **Autres réglages du projet**, **Reprendre sans le dossier…** repart des dernières versions enregistrées dans Project OS. Ce que vous
  avez tapé dans Word sans l’enregistrer comme version n’y est pas : gardez la dernière sauvegarde qui contient ces fichiers.

### Quand vous travaillez en équipe

Chaque personne fait ses propres sauvegardes. La vôtre contient tout ce que votre ordinateur a reçu, donc aussi les projets que vos collègues
partagent avec vous.

Elle ne contient pas :

- un fichier encore « en chemin » vers votre ordinateur ;
- le dossier partagé ou le serveur de l’équipe : le serveur a [sa propre sauvegarde](SERVEUR-EQUIPE.md) ;
- l’inscription de votre ordinateur dans l’équipe.

**À savoir :** jusqu’au prochain échange, vos modifications « à envoyer » n’existent que sur votre ordinateur et dans vos sauvegardes.

## Sauvegarde programmée

L’application peut faire une sauvegarde d’elle-même, chaque jour ou chaque semaine, tant qu’elle est ouverte.

### La régler

1. Dans **Sauvegarde et restauration**, dépliez **Autres gestes** et descendez jusqu’à la carte **Sauvegarde programmée**.
2. **Dossier des sauvegardes** : cliquez sur **Parcourir…** et choisissez une clé USB, un disque externe ou un dossier réseau.
3. **Rythme** : prenez **Chaque jour** ou **Chaque semaine**, puis l’heure. L’écran propose le vendredi à 12:00.
4. **Anciennes sauvegardes** : gardez les 10 dernières, un autre nombre de 1 à 99, ou **Tout garder (rien n’est jamais effacé)**.
5. Saisissez deux fois le **Mot de passe de la programmation**, puis cliquez sur **Enregistrer la programmation**.

La carte montre alors **Programmée**, **Dernière réussite** et **Prochaine échéance**. **Sauvegarder maintenant** en lance une tout de suite.

![Sauvegarde programmée chaque vendredi à 12:00, les 10 dernières gardées](images/img-sauvegarde-programmee.webp)

**À savoir :**

- Le mot de passe est gardé dans le coffre de ce PC. Notez-le ailleurs : sans lui ni clé de secours imprimée, les fichiers sont illisibles.
- Pour changer un réglage plus tard, laissez le mot de passe vide : l’actuel est gardé.
- Si vous tapez le chemin du dossier, une fenêtre demande « Autoriser Project OS à écrire dans ce dossier ? ». Cliquez sur **Autoriser**.
- Un dossier réseau ne se tape pas : choisissez-le avec **Parcourir…**.
- Une fois le nombre choisi atteint, chaque nouvelle sauvegarde efface la plus ancienne. Vos sauvegardes faites à la main et vos autres fichiers ne
  sont jamais touchés.
- Si vous baissez ce nombre, l’écran demande votre accord : **Enregistrer et effacer les plus anciennes**. Les fichiers en trop partent à la prochaine
  sauvegarde réussie.
- Pour un dossier réseau, la copie est d’abord préparée sur ce PC : il y faut assez de place libre. Si le serveur ne répond plus, la sauvegarde
  précédente reste intacte.
- Un dossier synchronisé, par exemple par OneDrive, est signalé : la sauvegarde y reste utilisable, mais elle part aussi en ligne.

### Quand elle se fait

- Elle se fait à l’heure prévue, à quelques minutes près, si l’Espace de travail est ouvert. Vous pouvez continuer à travailler.
- Si le PC était éteint, elle se fait dans les minutes qui suivent l’ouverture. Une seule suffit, même après plusieurs semaines d’absence.
- Une barre **Sauvegarde programmée** montre l’avancement en haut des écrans, avec un bouton **Annuler**. Une sauvegarde annulée attend l’échéance
  suivante.
- Une sauvegarde faite à la main ne remplace pas la suivante.

### Si elle ne se fait pas

La carte **Sauvegarde programmée** donne la cause. Après un échec, l’application réessaie d’elle-même : au bout de 30 minutes, puis de plus en plus
rarement, jusqu’à toutes les 4 heures. **Sauvegarder maintenant** réessaie tout de suite.

| Ce que dit l’écran | Ce que vous faites |
|---|---|
| « Le dossier des sauvegardes est inaccessible » | Branchez le support, ou retrouvez l’accès au réseau. |
| « Le support est plein ou refuse l’écriture » | Libérez de la place, ou choisissez un autre dossier. |
| « Le système refuse l’écriture dans ce dossier » | Choisissez un dossier où vous pouvez écrire. |
| « Le mot de passe est introuvable dans le coffre » | Saisissez-le de nouveau dans la carte et enregistrez. |
| « La dernière sauvegarde programmée a échoué » | Lisez la phrase en dessous : elle donne la raison, par exemple un fichier abîmé. |
| Le coffre du poste est verrouillé | Déverrouillez-le dans **Paramètres**, **Protection et mots de passe**. |
| Aucun coffre chiffré n’est utilisable sur ce poste | Créez-en un au même endroit, puis refaites le réglage. |
| Réglage fait sur un autre poste, ou Espace de travail déplacé ou copié | Refaites le réglage sur ce PC. |

### L’arrêter

Cliquez sur **Retirer la programmation…**, puis sur **Retirer**. Le mot de passe quitte le coffre de ce PC, mais les sauvegardes déjà faites restent
dans leur dossier. Gardez le mot de passe pour les ouvrir.

### Les rappels

L’application vous prévient en haut de l’écran quand vos données ne sont pas assez protégées.

| Message | Quand il apparaît |
|---|---|
| **Où garder une copie de cet Espace de travail ?** | Une seule fois, dans **Mon travail**, quand vous avez créé votre premier projet |
| **Cet Espace de travail n’a jamais été sauvegardé.** | Après 7 jours sans programmation ni sauvegarde |
| **Dernière sauvegarde il y a … jours.** | Sans programmation, plus de 30 jours après votre dernière sauvegarde |
| **Sauvegarde programmée en retard.** | Une sauvegarde prévue n’a pas été faite. Le message dit si elle va se faire seule, ou ce qui l’empêche |
| **Sauvegarde ancienne.** | Avec une programmation, après plus de 7 jours sans sauvegarde réussie |
| **Fichiers de projet non sauvegardés.** | Le dossier d’un projet manque aux sauvegardes depuis plus de 7 jours |

**Le premier message** règle tout pour vous :

1. Cliquez sur **Faire une copie…**.
2. Saisissez deux fois un mot de passe pour ces copies. Le bouton suivant reste grisé avant.
3. Cliquez sur **Choisir le dossier de la copie…**.

Une sauvegarde se fera chaque vendredi à 12 h 00, et les 10 dernières seront gardées. **Plus tard** ferme la proposition.

Si vous venez de créer l’Espace de travail avec **Se souvenir sur ce poste**, les copies prennent
le même mot de passe : le choix du dossier est proposé tout de suite.
Si vous changez ce mot de passe plus tard, les copies gardent l’ancien.

**Les deux suivants** proposent **Sauvegarder maintenant**, **Programmer** ou **Me le rappeler dans 30 jours**.

**À savoir :** un export ne compte pas comme une sauvegarde. Vos réponses à ces rappels valent pour ce PC.

## Restaurer

Restaurer recrée un Espace de travail à partir d’une sauvegarde. L’application en crée toujours un nouveau : elle ne remplace jamais celui qui existe.

1. À l’accueil, cliquez sur **Restaurer une sauvegarde…**. Si vous ne le voyez pas, ouvrez **Ouvrir un autre Espace de travail ou en créer un**.
2. Choisissez le **Fichier de sauvegarde**, donnez son mot de passe, puis cliquez sur **Vérifier la sauvegarde**.
3. Choisissez le **Mode de restauration** (tableau ci-dessous). Un mode est déjà coché : contrôlez que c’est le bon.
4. Gardez le **Dossier du nouvel Espace de travail** proposé, ou choisissez-en un autre. Il doit être vide, ou ne pas exister encore.
5. Cliquez sur **Restaurer**, puis sur **Ouvrir l’Espace de travail restauré**.

Si l’écran demande le **Mot de passe de l’Espace de travail**, donnez celui de l’Espace de travail sauvegardé, pas celui de la sauvegarde.

![Restaurer une sauvegarde : fichier vérifié, mode et dossier choisis](images/img-restauration.webp)

| Mode | À choisir pour | Résultat |
|---|---|---|
| **À l’identique** | reprendre votre travail après une perte, ou sur un nouveau PC | L’Espace de travail revient tel qu’il était |
| **Comme copie** | relire un état ancien à côté de l’Espace de travail actuel | Un Espace de travail distinct, avec tout l’historique |

- Si l’Espace de travail d’origine existe encore, préférez **Comme copie**. Le **Nom de la copie** proposé finit par « (copie) » : vous pouvez le
  changer.
- Après une restauration **À l’identique**, ne travaillez plus dans l’ancien Espace de travail.

Le Journal d’une copie indique qu’elle vient d’une restauration.

**À savoir :**

- Vous pouvez aussi restaurer depuis **Sauvegarde et restauration**, sous **Autres gestes**.
- Un dossier synchronisé est signalé : voir [Choisir un bon dossier](#choisir-un-bon-dossier).
- Sur un nouveau PC, installez la même version de Project OS, ou une plus récente. Une version plus ancienne peut refuser la sauvegarde.
- Ne restaurez que des fichiers dont vous connaissez la provenance.
- Une coupure de courant a arrêté la restauration ? Recommencez-la au même endroit : ce qu’elle avait laissé est retiré. Si un dossier résiste,
  l’écran le nomme. Il peut contenir une copie de vos données : supprimez-le, sauf si une autre restauration est en cours.

### Mot de passe de la sauvegarde oublié

1. Dans la fenêtre de restauration, ouvrez **Mot de passe oublié ?**, puis cliquez sur **J’ai ma clé de secours**.
2. Prenez la feuille dont l’écran donne le repère et la date, puis recopiez ses mots.
3. Restaurez, ouvrez l’Espace de travail avec la même feuille, puis choisissez un nouveau mot de passe.

**À savoir :**

- Une sauvegarde faite avant la clé de secours ne s’ouvre qu’avec son mot de passe.
- Une feuille refaite n’ouvre pas les sauvegardes d’avant. Gardez l’ancienne feuille aussi longtemps que ces sauvegardes.

### Après la restauration

- **Sauvegarde programmée.** Contrôlez sa carte : il faut en général la régler de nouveau.
- **Projets qui avaient leur dossier.** Leurs fichiers sont remis dans l’Espace de travail restauré. Rien n’est écrit dans les anciens dossiers.

**Vous continuez un projet dont l’ancien dossier existe encore ?** Ce dossier peut contenir une copie plus récente que votre sauvegarde. Commencez par
[Ouvrir le projet d’un dossier](08-documents-modeles.md#ouvrir-le-projet-dun-dossier) : l’écran montre ce qui change avant de reprendre.

**Pour seulement relire un ancien état,** laissez le dossier à l’Espace de travail qui s’en sert.

Dans les autres cas, ouvrez la **Fiche projet**. Tout en bas, dépliez **Autres réglages du projet**. Dans la carte **Dossier du projet** :

- **Retrouver le dossier…** reprend l’ancien dossier et ses fichiers. S’il sert encore à un autre Espace de travail, l’écran demande votre accord :
  l’autre ne pourra plus s’en servir.
- **Choisir un autre dossier…** range le projet ailleurs.

Un projet dont la sauvegarde n’avait pas pris les fichiers est signalé au même endroit.

### Changer d’ordinateur

1. Sur l’ancien PC, faites une [sauvegarde](#sauvegarder) sur une clé USB ou un disque. Vérifiez que votre Espace de travail a un mot de passe :
   sans lui, il ne s’ouvre que sur son PC d’origine.
2. Un projet a son propre dossier sur l’ancien PC ? Copiez aussi ce dossier : la sauvegarde ne le remplace pas.
3. Installez Project OS sur le nouveau PC, dans la même version ou une plus récente.
4. À l’accueil, suivez [Restaurer](#restaurer) et gardez **À l’identique**.
5. Ouvrez l’Espace de travail et contrôlez vos projets. Gardez l’ancien PC jusque-là, sans plus y travailler.

**À refaire sur le nouveau PC :**

- la [sauvegarde programmée](#sauvegarde-programmée) et les réglages de ce poste, comme l’apparence ;
- les mots de passe et les clés de vos connexions : ils ne sont jamais dans une sauvegarde ;
- le dossier d’un projet : **Retrouver le dossier…**, comme ci-dessus ;
- le [dossier partagé de l’entreprise](#documents-dans-un-dossier-partagé-de-lentreprise), si vos documents y sont.

Vous êtes dans une équipe ? Suivez plutôt [Changer d’ordinateur](17-equipe.md#changer-dordinateur) au chapitre 17.

### Restaurer quand vous êtes dans une équipe

Rien n’est effacé chez vos collègues. Chez vous, le résultat dépend du mode et de l’ordinateur.

| Vous restaurez | Ce qui se passe |
|---|---|
| **À l’identique**, sur le même ordinateur | Les échanges reprennent. Les projets partagés reviennent à l’état actuel de l’équipe. |
| **Comme copie**, sur le même ordinateur | La copie n’échange rien. Vous pouvez y relire l’ancien état d’un projet partagé. |
| Sur un autre ordinateur | Vous retrouvez tout le contenu. Il faut un code pour échanger de nouveau avec l’équipe. |

Dans une copie, l’écran **Équipe** propose **Indiquer l’endroit…**. Laissez ce bouton de côté pour garder l’ancien état.

**À l’identique, sur le même ordinateur :**

- Ce que vous avez saisi après la sauvegarde et jamais envoyé n’y est pas.
- Votre ordinateur peut apparaître deux fois sous le même nom, dans **Équipe**, onglet **Membres**. Celui de l’Espace de travail restauré porte
  « (celui-ci) ».
- Quand l’ancien Espace de travail ne sert plus, dépliez « 2 ordinateurs » sur votre ligne. Retirez l’autre ordinateur du même nom avec
  **Retirer…**.

**Sur un autre ordinateur,** pour travailler de nouveau avec l’équipe :

1. Ouvrez **Équipe**. La page dit **Cet ordinateur n’est pas relié à l’équipe**. Vos modifications attendent.
2. Obtenez un code avec **Ajouter un ordinateur…**, depuis un autre de vos ordinateurs. Sinon, demandez-le à un administrateur de l’équipe.
3. Cliquez sur **J’ai reçu un code…** et comparez les trois mots. Les échanges reprennent.

Les détails sont au [chapitre 17](17-equipe.md#changer-dordinateur).

Si l’ancien ordinateur est perdu ou volé, faites-le retirer de l’équipe : voir le [chapitre 17](17-equipe.md).

### Documents dans un dossier partagé de l’entreprise

La sauvegarde ne contient pas les documents rangés dans le « Dossier des documents » partagé de l’entreprise. Seul le mode **À l’identique** est alors
possible.

Sur un nouveau PC, le champ **Dossier des documents partagé de l’entreprise** apparaît quand vous cliquez sur **Restaurer**. Indiquez où se trouve ce
dossier, par exemple `Z:\Documents ProjectOS`. Vous devez pouvoir y écrire, sinon la restauration est refusée.

L’écran **Espace de travail restauré** liste ensuite les fichiers à revoir :

| État | Ce que vous faites |
|---|---|
| « introuvable » ou « autre contenu que la version enregistrée » | Demandez au responsable du dossier partagé de restaurer le fichier. |
| « non vérifiée, lecture impossible » | Retrouvez l’accès au dossier partagé : le fichier n’a pas pu être lu, il est peut-être intact. |

L’écran donne aussi une date : demandez une sauvegarde du dossier partagé faite après elle.

Une fois le dossier rétabli, contrôlez de nouveau. Dans **Sauvegarde et restauration**, sous **Autres gestes**, carte **Pièces des documents**,
cliquez sur **Rejouer le diagnostic des pièces**. Ce contrôle ne change rien.

**À savoir :** si ce PC range déjà les documents de cet Espace de travail dans un dossier partagé, il continue de les lire là. L’écran le signale :
rejouez alors le diagnostic.

## Exporter

Un export est un fichier que vous sortez de Project OS, pour le remettre à quelqu’un ou le lire ailleurs. Choisissez-le selon votre besoin :

| Vous voulez… | Utilisez | Fichier obtenu |
|---|---|---|
| Retrouver votre travail après une panne | une [sauvegarde](#sauvegarder), pas un export | `.posbackup` |
| Lire toutes vos données dans un autre logiciel | **Exporter les données**, forme en clair | `.json` |
| Remettre un projet à lire, documents compris | **Exporter une archive du projet (à lire)** | `.zip`, ou `.posdossier` si elle est chiffrée |
| Continuer un projet dans Project OS, sur un autre poste | le fichier du projet ([chapitre 16](16-partage-de-projet.md)) | `.posprojet` |
| Obtenir une liste ou un tableau en PDF ou Excel | **Exporter…** dans une vue ([chapitre 4](04-projets-vues.md)) | `.pdf`, `.xlsx`, `.ods` ou `.csv` |
| Répondre à une personne qui demande ses données | **Tout ce qui la concerne** ([chapitre 6](06-risques-budget.md)) | `.posexport` |

Le Journal a son propre export, toujours chiffré ([chapitre 14](14-historique.md)).

### Exporter toutes les données

**Exporter les données** réunit dans un seul fichier les données de tout l’Espace de travail, sans le contenu des documents. Vous pouvez continuer à
travailler : le fichier montre l’Espace de travail tel qu’il était au début de l’export.

1. Dans **Paramètres**, ouvrez **Sauvegarde et restauration**, puis dépliez **Autres gestes**.
2. Dans la carte **Exporter les données**, cochez au besoin **Anonymiser les données des autres personnes**
   ([voir plus bas](#remplacer-les-noms-des-autres-personnes)).
3. Choisissez la **Forme de l’export**, puis suivez la ligne du tableau.
4. Choisissez où ranger le fichier, hors du dossier de l’Espace de travail.

| Forme de l’export | Ce que vous faites | Qui peut lire le fichier |
|---|---|---|
| **Chiffré par un mot de passe (recommandé)** : fichier `.posexport` | Saisissez deux fois le mot de passe, puis cliquez sur **Exporter les données (chiffré)…** | Personne sans le mot de passe |
| **En clair, lisible par un autre logiciel** : fichier `.json` | Cliquez sur **Exporter les données en clair…**, puis sur **Exporter en clair** | Toute personne qui obtient le fichier |

Le mot de passe compte 12 caractères au moins, et les mots de passe courants sont refusés. Notez-le : sans lui, le fichier est perdu.
Pour relire ce fichier, voyez [Ouvrir un export chiffré](#ouvrir-un-export-chiffré).

**Ce que l’export contient :**

- les méthodes, les projets, leurs éléments, leurs liens et leur historique, éléments supprimés compris ;
- les réunions et leurs transcriptions ;
- la trace des demandes aux assistants, des envois des connecteurs et des appels d’extensions ;
- les noms des autres personnes, sauf si vous avez coché l’anonymisation.

**Ce qu’il ne contient pas :**

- le contenu des fichiers (documents, pièces jointes, son) : seule leur liste y figure ;
- les mots de passe et les clés d’accès gardés dans votre coffre ;
- les réponses brutes d’un sondage anonyme encore ouvert ;
- vos notes privées de réunion, vos tâches personnelles et votre plan de **Ma journée**.

Ces réponses, ces notes et ces tâches sont dans vos sauvegardes.

**À savoir :**

- Un export ne recrée pas un Espace de travail : pour cela, il faut une sauvegarde. Un export chiffré se relit avec
  [Ouvrir un export chiffré](#ouvrir-un-export-chiffré).
- Pour lire vos données dans un autre logiciel, choisissez la forme en clair.
- **Annuler** arrête l’export. Aucun fichier incomplet ne reste.
- Si l’application s’arrête pendant un export en clair, regardez dans le dossier choisi. Supprimez-y le fichier dont le nom finit par
  `.project-os-tmp`.
- Le **Journal** note l’export et le nom du fichier, mais pas l’endroit où vous l’avez rangé.

### Remplacer les noms des autres personnes

Cochez **Anonymiser les données des autres personnes** quand l’export est destiné à quelqu’un d’autre. Voici ce qui change dans le fichier :

| Dans l’Espace de travail | Dans l’export anonymisé |
|---|---|
| Le nom d’une autre personne | « Personne 1 », « Personne 2 »… : le même numéro partout pour une même personne |
| Une adresse électronique | Une adresse inventée, par exemple `personne-3@anonyme.invalid` |
| Le nom donné à un compte ou à une connexion | Un numéro aussi, par exemple « Personne 4 » |
| Votre nom | Rien ne change |

Les noms sont remplacés dans les champs, les commentaires, l’historique, les comptes rendus et les transcriptions. Sont aussi remplacés les
parties prenantes, les titulaires des rôles, les relecteurs des visas et les personnes qui ont répondu à un sondage nominatif.

Les temps passés et les affectations restent dans le fichier, sous le numéro de la personne.

**Sont retirés du fichier :**

- le montant du taux de chaque personne, c’est-à-dire le prix de son travail ;
- les notes des temps passés, le motif d’un temps refusé et les notes de vos rappels ;
- les liens pour rejoindre une réunion et l’adresse électronique des participants ;
- l’adresse d’un dossier Nextcloud relié.

**Relisez toujours le fichier en clair avant de le remettre.** Certaines informations peuvent y rester :

- un nom écrit seulement dans un texte libre et inconnu de Project OS, comme un surnom ou un prénom seul ;
- un nom écrit autrement que dans vos fiches : faute de frappe, prénom abrégé, mots dans un autre ordre ;
- un nom d’un seul mot écrit avec d’autres majuscules, comme « DURAND » pour « Durand » ;
- un nom venu d’un outil relié, comme Jira ou Trello ;
- votre nom de session Windows dans le chemin d’un fichier, comme `C:\Users\cmartin` ;
- une personne reconnaissable sur une photo ajoutée au diaporama d’un point d’avancement.

**Attention aux titres faits d’un mot courant.** Le titre d’une partie prenante et le titulaire d’un rôle comptent comme des noms. Si une partie
prenante s’appelle « Direction », ce mot est remplacé partout dans le fichier. Écrivez plutôt le nom de la personne.

### Exporter une archive du projet (à lire)

Une archive contient un seul projet, avec ses documents. Remettez-la à un auditeur, ou à toute personne qui doit lire ces documents sans avoir
Project OS.

1. Ouvrez le projet, volet **Fiche projet**. Tout en bas, dépliez **Autres réglages du projet**. Dans le cadre **Archive du projet**, cliquez sur
   **Exporter une archive du projet (à lire)…**.
2. Choisissez la **Forme de l’archive**, puis suivez la ligne du tableau.
3. Choisissez où ranger le fichier, hors du dossier de l’Espace de travail. Le nom proposé contient la date et le nom du projet.
4. Lisez le résultat : il compte les documents, les versions, les pièces et les visas. Il signale aussi les pièces introuvables.

| Forme de l’archive | Ce que vous faites | Qui peut la lire |
|---|---|---|
| **Archive chiffrée par un mot de passe (recommandé)** : fichier `.posdossier` | Saisissez deux fois le mot de passe, puis cliquez sur **Exporter l’archive…** | Une personne qui a Project OS et le mot de passe |
| **Archive en clair, lisible sans Project OS** : fichier `.zip` | Cliquez sur **Exporter l’archive en clair…**, puis sur **Exporter en clair** | Toute personne qui obtient le fichier |

La règle du mot de passe est la même que pour l’export des données. Il n’est jamais gardé : notez-le.

Vous pouvez aussi partir de **Paramètres**, **Sauvegarde et restauration**, **Autres gestes**. La carte du même nom vous fait choisir le projet.

**Dans l’archive :**

- les documents et toutes leurs versions, y compris ceux du dossier partagé de l’entreprise ;
- les pièces jointes des cartes et des réunions ;
- les visas et le journal du projet ;
- le dessin de chaque schéma et de chaque tableau blanc, à côté du fichier `.posschema` ;
- un index, `index.html`, qui se lit dans un navigateur sans connexion ;
- toutes les données du projet dans `dossier.json`, un fichier fait pour un logiciel.

**Pas dans l’archive :**

- le son des réunions, les transcriptions et les brouillons de compte rendu qui en reprennent le texte ;
- vos notes privées, la messagerie reliée au projet, les temps passés et les affectations ;
- les liens d’accès aux réunions et les liens vers d’autres projets ;
- les modèles de documents : seul leur nom est cité.

L’index le rappelle, avec les nombres, sous « Ce qui n’est pas dans cette archive ».

**Lire une archive en clair.** Sous Windows, faites un clic droit sur le fichier et choisissez « Extraire tout ». Ouvrez ensuite `index.html`.

- Vous y trouvez les actions, les risques et les autres éléments, les réunions, les points d’avancement, les analyses, les communications et
  les sondages. Un sondage anonyme n’y est que par sa synthèse.
- Vous y trouvez aussi les documents, les visas et les pièces jointes. « Ouvrir la pièce » ouvre chaque fichier, « Voir le dessin » montre un
  schéma.
- Le journal, `journal.csv`, s’ouvre dans un tableur.
- Pour remettre une liste dans un tableur, exportez sa vue ([chapitre 4](04-projets-vues.md)).

**À savoir :**

- L’archive nomme les personnes du projet. Remettez-la seulement à quelqu’un qui a le droit de la lire.
- Un projet supprimé ne s’exporte pas : restaurez-le d’abord. Un projet prêté ou donné s’exporte, et l’index le dit.
- Une pièce introuvable ou différente n’empêche pas l’export. L’index la nomme sous « Pièces manquantes ou différentes ».
- Dans l’index, « ne vaut pas preuve » veut dire que le fichier n’a plus le contenu enregistré.
- Si un fichier change pendant sa copie, l’export s’arrête et le message le nomme. Recommencez.
- **Annuler** arrête l’export sans laisser de fichier. Si l’application s’arrête d’elle-même, supprimez le fichier en `.project-os-tmp` resté dans
  le dossier choisi.
- Le **Journal** note « Export d’une archive de projet ». Rien n’est ajouté à l’historique du projet.

### Ouvrir et vérifier une archive de projet

Vous avez reçu une archive ? Project OS la déchiffre et vérifie que ses pièces n’ont pas changé depuis l’export. Rien ne change dans votre
Espace de travail.

1. Dans **Paramètres**, ouvrez **Sauvegarde et restauration**, dépliez **Autres gestes**, puis cliquez sur **Ouvrir une archive de projet…**.
   Sans Espace de travail ouvert, le même bouton est à l’accueil : dépliez **Autres façons de commencer**, en bas de la page.
2. Cliquez sur **Choisir le fichier de l’archive…** et prenez le fichier `.posdossier` ou `.zip`. Pour une archive chiffrée, saisissez le
   **Mot de passe de l’archive**.
3. Sous **Que faire de l’archive ?**, faites votre choix (tableau ci-dessous).
4. Cliquez sur **Ouvrir et vérifier…**. Si vous voulez une copie, choisissez où la ranger.

| Choix | Résultat |
|---|---|
| **L’extraire dans un dossier (recommandé)** | Vous donnez le nom d’un dossier nouveau ou vide. Ouvrez-y `index.html` dans un navigateur. |
| **Enregistrer l’archive déchiffrée (.zip)** | Vous obtenez la même archive en clair. Ce choix n’existe que pour une archive chiffrée. |
| **La vérifier seulement, sans copie** | Vous lisez le résultat. Aucun fichier n’est créé. |

Le résultat donne le projet, la personne et la date de l’export. Il compte les pièces, par exemple « 12 pièces conformes, 1 altérée, 0 manquante »,
et nomme celles à vérifier :

- **altérée** : son contenu n’est plus celui qui a été exporté ;
- **manquante** : elle n’est pas dans l’archive.

Il rappelle aussi les pièces déjà absentes au moment de l’export. Un fichier inattendu est compté, mais il n’est ni vérifié ni extrait.

**À savoir :**

- La copie est en clair : toute personne qui l’obtient peut la lire. Elle s’écrit toujours hors d’un Espace de travail.
- Si le mot de passe est faux ou l’archive illisible, un message le dit et rien n’est écrit. **Annuler** arrête la lecture sans rien laisser.
- Notez le nom des pièces altérées avant de fermer la fenêtre : seul ce résultat les nomme.
- La vérification porte sur les pièces : documents, versions et pièces jointes. Elle ne remplace pas une signature.
- Une archive se lit seulement. Elle ne sert ni à restaurer un Espace de travail, ni à continuer le projet.

## Ouvrir un export chiffré

Relisez un export `.posexport` : les données, le Journal ou « Tout ce qui la concerne ». Aucun Espace de travail n’est modifié.

1. Dans **Sauvegarde et restauration**, sous **Autres gestes**, ouvrez **Ouvrir un export chiffré**. L’accueil le propose aussi,
   sous **Autres façons de commencer**.
2. Cliquez sur **Choisir le fichier…**, puis saisissez le mot de passe de l’export.
3. Cliquez sur **Ouvrir**. L’écran dit ce que le fichier contient.
4. Pour en garder une copie lisible, cliquez sur **Enregistrer en clair…**. Toute personne qui obtient cette copie peut la lire.

## Durées de conservation des projets clos

Cette rubrique règle combien d’années garder un projet après sa clôture, et combien de mois garder certaines données d’un
[projet qui dure](#données-personnelles-dun-projet-qui-dure). Elle est dans **Paramètres**, groupe **Avancé**, rubrique
**Durées de conservation**.

**Au départ, aucune durée n’est choisie : rien n’est signalé, rien n’est effacé.** Project OS n’en conseille aucune. Demandez-la à votre délégué à
la protection des données ou au service des archives.

**Ouvrir les modèles RGPD** mène à trois textes à compléter : la fiche du registre, l’analyse d’impact et l’information des participants. Ils sont
aussi [dans ce guide](MODELES-RGPD.md). **Enregistrer la fiche du registre remplie…** écrit la première en Word, d’après vos réglages.

### Choisir une durée

1. Cliquez sur **Choisir une durée…** et indiquez un nombre d’années, de 1 à 50.
2. Lisez la liste des projets clos qui dépassent cette durée aujourd’hui.
3. Cliquez sur **Enregistrer la durée**.

Project OS signale ensuite les projets concernés dans **Mon travail**. Il n’efface rien tout seul.

Vous pouvez à tout moment **Changer la durée…** ou **Retirer la durée…**. Sans durée, plus rien n’est signalé ni effacé.

### Effacer les projets à l’échéance

L’effacement est un second réglage, que vous activez vous-même :

1. Cliquez sur **Activer l’effacement à l’échéance…**.
2. Relisez les projets concernés et la date du premier effacement possible, puis cliquez sur **Activer l’effacement**.

Pour chaque projet qui a dépassé la durée, voici la suite :

1. Un bandeau annonce l’effacement **30 jours** à l’avance. **Voir les projets** ouvre la rubrique : vous pouvez encore exporter ou geler le projet.
2. Un dernier rappel s’affiche **7 jours** avant.
3. Le jour venu, l’application fait une copie de sécurité, puis efface le projet. Un bandeau vous dit ce qui a été effacé.

**À savoir :**

- Sans dernier rappel affiché devant vous, rien n’est effacé. Vous gardez toujours 7 jours après l’avoir vu.
- Rien ne s’efface tant que votre Espace de travail n’est pas ouvert.
- Raccourcir la durée fait repartir les 30 jours pour tous les projets.
- **Ne plus effacer, signaler seulement…** arrête les effacements et garde la durée.

### Garder ou effacer un projet précis

Le tableau **Vos projets clos ou gelés** donne la date de clôture de chaque projet et ce qui l’attend. Trois gestes sont possibles :

| Geste | Effet |
|---|---|
| **Ouvrir pour exporter** | Ouvre le projet. Dans **Fiche projet**, enregistrez son [archive](#exporter-une-archive-du-projet-à-lire). |
| **Geler…** | Le projet, ses sons et ses transcriptions ne sont plus ni annoncés ni effacés. Indiquez un motif, par exemple un contentieux : il est noté au Journal. |
| **Effacer maintenant…** | Efface le projet sans attendre. Tapez le nom du projet pour confirmer. |

**Effacer maintenant…** paraît dès que la durée est dépassée, même si vous n’avez pas activé l’effacement à l’échéance.

Un projet gelé ne peut pas être effacé, même à la main. Ses enregistrements et sa corbeille non plus. **Dégeler** lui applique de nouveau la durée, et
les 30 jours d’annonce repartent.

**Projet en cours :** cliquez sur **Geler un projet en cours…**, sous le tableau, et choisissez-le. Vous continuez à y travailler, mais ses
sons et ses transcriptions ne s’effacent plus, et sa corbeille ne se vide plus.

**Projet partagé avec votre équipe :** le gel ne vaut que sur votre ordinateur. Un responsable du projet peut encore l’effacer chez tout le monde.
Une réunion que quelqu’un supprime, puis retire de la corbeille, part aussi de votre ordinateur, avec ses sons.
Pour garder votre copie, faites d’abord arrêter le partage.

### Ce qui part et ce qui reste

L’effacement est définitif.

| Ce qui part | Ce qui reste |
|---|---|
| Les éléments, réunions, enregistrements, documents et fichiers du projet | Les documents rangés dans un dossier partagé de l’entreprise |
| Les fichiers posés par Project OS dans le dossier du projet | Vos autres fichiers dans ce dossier, et ceux que vous avez exportés |
| La fiche d’une personne qui n’est plus citée ailleurs | Le texte d’un autre projet qui cite cette personne |
| Le contenu des lignes du projet au **Journal** | La date, l’auteur et la nature de ces lignes |

**Ne sont jamais effacés par cette règle :**

- un projet en cours ou rouvert : le compte reprend à sa nouvelle clôture ;
- un projet gelé, prêté, donné ou rendu ;
- un projet partagé avec votre équipe, tant que le partage n’est pas arrêté ;
- un projet dont la date de clôture est inconnue.

Dans un projet partagé avec une équipe, seul un responsable du projet peut l’effacer. Le projet s’efface alors chez tous les membres
([chapitre 17](17-equipe.md)).

### Les sauvegardes après un effacement

**La copie de sécurité.** Avant chaque effacement, Project OS fait une copie chiffrée de tout l’Espace de travail et la garde 30 jours. Elle est dans
la liste **Sauvegardes automatiques** (**Sauvegarde et restauration**, **Autres gestes**).

Si la copie échoue, rien n’est effacé et l’écran dit pourquoi. Elle a besoin du coffre à mots de passe : créez-le si l’application vous le demande.

**Vos autres sauvegardes** ne sont jamais modifiées : elles gardent les projets effacés.

- Après un effacement, le bouton **Et les sauvegardes ?** dit lesquelles en gardent une copie.
- La rubrique vous prévient si vos sauvegardes programmées sont gardées plus longtemps que la durée choisie.
- Dans une sauvegarde restaurée, la durée s’applique de nouveau, avec un délai entier de 30 jours.

Le son et les transcriptions ont leur propre durée ([chapitre 9](09-reunions-enregistrements.md)). Le gel d’un projet les garde aussi.

### Données personnelles d’un projet qui dure

Un projet peut durer des années, pas les données de ses invités. Dans **Durées de conservation**, la carte **Dans un projet qui dure** donne une
durée à quatre sortes de données, de 1 mois à 3 ans :

| Données | La durée part |
|---|---|
| **Invités d’un événement** | du dernier jour du programme, ou du jour où l’invité a été ajouté s’il est plus tardif |
| **Réponses aux sondages et aux formulaires** | de la clôture du sondage, ou de la réponse si la fiche créée est terminée |
| **Courriels et invitations envoyés** | de l’envoi |
| **Questions à l’assistant et ses réponses** | de la question |

1. Ouvrez **Choisir les durées** et choisissez une durée. Au départ, il n’y en a aucune.
2. Cliquez sur **Revoir…** pour lire ce qui la dépasse. **Mon travail** vous le signale aussi.
3. Cochez ce qui ne sert plus, puis cliquez sur **Effacer définitivement**.

Rien ne s’efface tout seul, et rien n’est coché d’avance.

**Ne sont jamais proposés :**

- un projet clos, gelé ou prêté ;
- les invités d’un événement dont le programme n’a pas de date, ou pas pour tous ses temps ;
- la fiche d’un formulaire tant qu’elle n’est pas terminée ;
- une fiche qui en porte d’autres ;
- l’invitation à une réunion, à un événement ou à une formation à venir ;
- les courriels d’un projet partagé avec votre équipe.

**À savoir :**

- L’effacement est définitif : il ne passe pas par la corbeille. Vos sauvegardes gardent ce qu’elles contenaient déjà.
- Effacer un envoi retire ses destinataires et son objet de Project OS. Le message reste dans votre messagerie.
- Dans un projet partagé, ce que vous effacez l’est chez tous ceux qui y ont accès.
- Ces durées valent sur cet ordinateur.

### Photos jointes

Un téléphone écrit dans chaque photo l’endroit où elle a été prise. Quand vous joignez une photo à un élément, à une réunion ou à une visite,
Project OS retire ce lieu de la copie qu’il garde. Votre fichier d’origine n’est pas touché.

Pour garder le lieu, cochez **Garder le lieu de la prise de vue (sur cet ordinateur)**, dans **Durées de conservation**.

**À savoir :**

- L’image, sa date et le nom de l’appareil ne changent pas.
- Les photos déjà jointes gardent leur lieu. Pour l’enlever, retirez la photo et joignez-la de nouveau.
- Une photo ajoutée dans la rubrique **Documents** reste identique à votre fichier, lieu compris.
- Une vidéo garde son lieu. Un lieu écrit à la main dans une légende reste aussi.
