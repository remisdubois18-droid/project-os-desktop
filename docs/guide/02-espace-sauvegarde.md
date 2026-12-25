# 2. Espace de travail et sauvegarde

[Retour au sommaire](README.md)

## Où sont mes données ?

Vos données sont à trois endroits. Rien n’est envoyé ailleurs sans que vous l’ayez choisi.

| Endroit | Ce qu’il contient | Sans Project OS |
|---|---|---|
| **Espace de travail**, un dossier de votre PC | tous vos projets, le Journal, le son et les transcriptions des réunions, et les documents des projets qui n’ont pas leur propre dossier | les documents en cours, les pièces jointes et les fichiers échangés s’ouvrent avec leur logiciel habituel ; les données des projets, le Journal, les anciennes versions, les modèles, le son des réunions et les fichiers importés sont chiffrés |
| **Dossier du projet**, facultatif, là où vous le choisissez | les documents, les pièces jointes et les comptes rendus validés de ce projet | ces fichiers se lisent ; la copie du projet et les anciennes versions des documents, dans `.project-os`, sont chiffrées |
| **Sauvegardes**, là où vous les rangez | tout l’Espace de travail, avec les documents et pièces jointes des Dossiers de projet | rien ne se lit : il faut Project OS et le mot de passe, ou la clé de secours imprimée |

- **Pour partager les documents d’un projet**, donnez-lui son [propre dossier](08-documents-modeles.md#donner-son-propre-dossier-à-un-projet).
  Toute personne qui a accès à ce dossier peut les lire.
- **Pour remettre un projet complet à lire**, faites-en une [archive](#exporter-une-archive-du-projet-à-lire).
- **Pour ne rien perdre**, sauvegardez : l’Espace de travail n’existe que sur votre PC.
- **Si vous avez réglé un [dossier partagé de l’entreprise](08-documents-modeles.md#ranger-les-documents-dans-un-dossier-partagé-de-lentreprise)**, les
  documents y sont, anciennes versions et modèles compris. Tout y est lisible, et la sauvegarde ne les prend pas.

## L’Espace de travail

Un **Espace de travail** est un dossier de votre PC qui contient tous vos projets, méthodes, documents et l’historique. Il
fonctionne sans réseau.

- À chaque démarrage, l’application **rouvre le dernier Espace de travail utilisé**.
- **Changer** (ou **Changer d’Espace de travail** dans une petite fenêtre), en bas de la barre de gauche, affiche les **Espaces de travail récents** et permet d’ouvrir un autre dossier
  (**Chemin d’un Espace de travail existant**, puis **Ouvrir**). Un dossier qui ne contient pas d’Espace de travail est refusé avec un
  message. Avant de quitter l’Espace de travail, l’application consulte la **garde de sortie** : si l’écran ouvert a une saisie
  non enregistrée (par exemple un brouillon de méthode au Studio), une confirmation est demandée, et refuser laisse
  l’écran en place.
- **Verrouillage automatique.** Si vous vous éloignez, l’Espace de travail se ferme tout seul et son mot de passe est redemandé :
  quand vous **verrouillez l’ordinateur** (Windows + L), quand il se **met en veille**, ou après **15 minutes sans
  activité**. Cette durée se règle dans **Paramètres > Coffre à mots de passe**, **Verrouiller l’Espace de travail sans activité** (de 5
  à 60 minutes, ou **Jamais** ; le verrouillage de l’ordinateur et la veille comptent toujours).
  - **Votre saisie est mise à l’abri d’abord.** Un document, un schéma ou un brouillon de méthode en cours est enregistré comme une
    nouvelle version ou un brouillon ; la fiche ouverte d’un élément est enregistrée aussi. Les autres textes pas encore enregistrés sont gardés dans l’Espace de travail, chiffrés : à la
    réouverture, un encadré **« Saisie retrouvée »** les montre, avec le nom de la fiche, **Copier** et **Ouvrir la page**. Rien n’est créé ni
    envoyé à votre place, et la mise en forme (gras, listes) est à refaire. Un mot de passe tapé n’est jamais gardé.
  - **Votre texte reste à vous.** Il n’est proposé qu’à vous, sur le poste où vous l’avez écrit. Si une autre personne ouvre l’Espace de travail,
    elle voit qu’un texte non enregistré de votre part attend. Elle peut le lire ou le supprimer, chaque fois après une confirmation ; le
    Journal note la suppression, sans le texte. Tant que l’Espace de travail est ouvert sur votre poste, personne d’autre ne peut l’ouvrir ni y toucher. Sur un autre de vos postes, **Le reprendre ici** le montre.
  - **L’Espace de travail ne se verrouille pas** pendant un enregistrement, une projection sur l’écran public,
    l’exécution d’une extension ou une sauvegarde : il
    se verrouille ensuite. Il reste aussi ouvert, et l’écran vous le dit à votre retour, quand votre travail en cours tient à des
    listes et des boutons qu’une copie ne rendrait pas : analyse modifiée, import en préparation, création d’une méthode pas à
    pas, « Mes jours de travail », migration d’un projet, simulation de charge, vote ouvert. Enregistrez avant de vous éloigner.
  - **Sans effet avec « Se souvenir sur ce poste »** : l’Espace de travail se rouvrirait sans rien demander. Décochez ce choix pour que
    le verrouillage serve.
  - Un Espace de travail verrouillé n’affiche plus de rappels : à l’heure du rappel du jour, ou d’un rappel que vous avez posé, une notification
    vous invite seulement à l’ouvrir. Une sauvegarde programmée manquée est faite à la réouverture.
- Un Espace de travail s’utilise **par une seule personne à la fois**. S’il est resté ouvert sur un autre poste (par exemple
  après une coupure), l’application l’indique et vous demande de confirmer que l’autre poste ne l’utilise plus avant
  de le reprendre. La reprise est inscrite au journal. Un Espace de travail placé dans un dossier réseau est signalé, sans
  blocage.
- **Espace de travail resté « déjà ouvert » sur ce poste** après un arrêt brutal (coupure, plantage) : si l’application prouve que
  le PC a redémarré depuis (sans se fier à l’heure du PC, qu’une remise à l’heure peut décaler), l’Espace de travail se rouvre sans
  question. Sinon, quand l’application ne peut pas prouver que l’ancienne fenêtre est
  fermée, elle affiche **« Espace de travail peut-être encore ouvert sur ce poste »** : vérifiez qu’aucune autre fenêtre du
  logiciel n’est ouverte (y compris dans une autre session Windows), cochez la confirmation puis **Reprendre
  l’Espace de travail**. La reprise est inscrite au journal. Il n’est plus nécessaire de supprimer à la main le dossier caché
  `.project-os.lock`.
- **Dossier synchronisé** (OneDrive, Dropbox, Google Drive, iCloud Drive, Nextcloud, Box…). Si le dossier choisi pour
  un Espace de travail, à la création comme à la restauration, est sous un tel service, l’écran le signale sous le champ du
  dossier : le service copie les fichiers pendant que le logiciel les modifie, ce qui peut créer des conflits ou abîmer
  l’Espace de travail. Le bouton **Utiliser …** remplace le dossier par un dossier du PC (`Project OS` dans votre dossier
  personnel). Ce n’est jamais un refus : vous pouvez garder votre choix. Pour garder une copie hors du PC, faites plutôt
  une sauvegarde chiffrée. Quand votre dossier **Documents** est lui-même synchronisé (par exemple redirigé vers OneDrive
  par le service informatique), l’accueil propose d’emblée ce dossier du PC pour un nouvel Espace de travail, au lieu de
  `Documents\Project OS`. Un service non reconnu n’est pas signalé.
- **Dossier profond (Windows).** Si le chemin du dossier de l’Espace de travail dépasse 90 signes, l’écran de création, de
  restauration et l’Espace de travail ouvert le signalent : Word et l’Explorateur refusent les chemins de plus de 260 signes, et
  certaines pièces rangées dessous pourraient ne pas s’ouvrir. Ce n’est jamais un refus ; un dossier proche de la racine
  du disque (par exemple `C:\ProjectOS`) l’évite. Les nouveaux documents reçoivent un nom de fichier de 60 signes au plus
  (les documents existants gardent le leur).
- **Dossier du système refusé.** Un Espace de travail ne peut être créé ni restauré, et le dossier des documents ne peut
  pas être réglé, dans un dossier du système (Windows, Program Files, ProgramData ; `/etc`, `/usr`…) ou dans un dossier
  qui contient votre dossier personnel (`C:\`, `C:\Users`, votre dossier personnel lui-même) ; un Espace de travail ne peut pas
  non plus être à la racine d’un disque (`D:\`). Un message le dit et rien n’est créé. Choisissez un dossier à vous,
  par exemple dans vos Documents ou `D:\Projets\Mon Espace de travail`. Le dossier des documents, lui, peut être la racine d’un
  disque à part (disque USB dédié `E:\`, disque de données `D:\`) ou d’un partage, jamais celle du disque de Windows.

![Espace de travail ouvert sur un autre poste](images/ec24-reprise-verrou.webp)

- **Fichiers à vérifier.** À chaque ouverture, l’application contrôle les fichiers qu’elle conserve (versions de
  documents, modèles, enregistrements, fichiers importés, extensions, pièces jointes des cartes et des réunions) avec
  leur empreinte. Si l’un d’eux a disparu ou a changé (antivirus qui le met en quarantaine, outil de synchronisation,
  modification à la main), **l’Espace de travail s’ouvre quand même** : un panneau **Fichiers à vérifier** en tête de l’écran nomme
  chaque pièce (document, version, projet, date) et dit si elle est **absente** ou **endommagée**. Le reste du travail
  s’utilise normalement ; la pièce signalée, elle, ne s’ouvre pas. Pour chaque ligne : **Remplacer depuis une
  sauvegarde…** (choisir un fichier `.posbackup` et son mot de passe ; seule cette pièce en est extraite) ou **Remplacer
  par un fichier…** (une copie du fichier d’origine). Le remplacement n’est accepté que si l’empreinte est exactement
  celle enregistrée ; sinon rien ne change. Chaque remplacement est inscrit au journal. Tant qu’une pièce est signalée,
  la sauvegarde de l’Espace de travail est refusée (une pièce abîmée n’est jamais enregistrée comme bonne).
- **Fichiers gardés, chiffrés.** L’application garde pour elle l’original de chaque pièce jointe, chaque version enregistrée d’un
  document, les fichiers des modèles, le son des réunions et le fichier de chaque import. Ils sont **chiffrés**, et leur nom ne dit rien. La pièce et le document en cours restent
  lisibles à leur place, et Word peut les ouvrir. **Consulter** une ancienne version en ouvre une copie en lecture seule, dans
  le dossier temporaire de ce poste ; elle part à la fermeture de l’Espace de travail. Un original de pièce abîmé n’empêche
  pas la sauvegarde : elle se fait sans lui et le nomme ; ajoutez de nouveau le fichier pour le réparer. Le son est chiffré
  dès l’enregistrement, morceau par morceau : après un arrêt brutal, vous pouvez garder ce qui était écrit. Si le disque
  a abîmé un morceau, lui seul manque, et la fiche du son le dit. Les fichiers d’avant
  cette version, ou venus d’une sauvegarde restaurée, sont chiffrés tout seuls, en arrière-plan, après l’ouverture de l’Espace de travail.
  Vous pouvez travailler ou fermer pendant ce temps : le reste se fait à l’ouverture suivante. Le journal le note à la fin, avec le
  nombre de fichiers. Six limites :
  - un ancien fichier modifié ou abîmé reste tel quel, à sa place, et paraît dans « Fichiers à vérifier » ;
  - un enregistrement interrompu avant cette version reste lisible sur le disque tant que vous n’avez pas choisi de le conserver ou de le supprimer ;
  - un très ancien fichier importé, d’avant le contrôle des empreintes, reste lisible à sa place ;
  - avec un dossier des documents commun, les versions qui y sont rangées restent lisibles par toute personne qui a accès à ce dossier ;
  - dans un Espace de travail **sans mot de passe**, la clé est gardée sur ce poste : toute personne qui ouvre votre session peut lire ces fichiers ;
  - effacer un ancien fichier ne nettoie pas le disque : seul le chiffrement du disque (BitLocker) couvre les traces qui restent.
- **Fichiers gardés sans usage.** Un fichier gardé que plus rien ne cite n’est jamais supprimé tout seul. Cela arrive après un arrêt brutal,
  ou quand le dossier de l’Espace de travail a été remis à un état plus ancien, par OneDrive par exemple : le travail fait depuis est encore là. La page **Sauvegarde**,
  sous **Autres gestes**, en montre le nombre et la taille après un jour. **Supprimer…** les efface **définitivement**, après une confirmation :
  ils ne sont dans aucune sauvegarde. Un fichier qu’une donnée de l’Espace de travail cite encore est gardé, et l’écran le dit.
- **Ouverture rapide, quel que soit le volume.** À l’ouverture, l’application regarde seulement si chaque
  fichier est là et a la bonne taille ; leur contenu est relu **ensuite, en arrière-plan** (une ligne discrète
  « Vérification des fichiers conservés en arrière-plan » en tête de l’écran), sauf pour les fichiers que ce poste a
  déjà vérifiés et qui n’ont pas changé depuis. Un écart trouvé ainsi s’ajoute à « Fichiers à vérifier ». Une
  sauvegarde relit toujours tout. Sur la page **Sauvegarde**, **Vérifier les fichiers** relit tout sur demande.
- **Fichiers sans propriétaire.** Un arrêt brutal pendant une copie (import de plusieurs documents, PC
  éteint) peut laisser dans le dossier de l’Espace de travail un fichier que plus rien ne cite. Ces fichiers ne partent plus dans
  les sauvegardes. À une ouverture, ceux qui ont plus de 24 heures sont **déplacés, jamais effacés**, dans le dossier
  `fichiers-mis-de-cote` de l’Espace de travail (un sous-dossier par date et heure), et le journal dit combien. Seuls sont concernés les pièces jointes des cartes et
  des réunions, les versions et originaux des documents et les versions des modèles ; vos propres fichiers posés dans
  le dossier d’un document, les enregistrements, les fichiers importés et les connecteurs ne sont jamais touchés. Quand
  il y en a, la page **Sauvegarde**, sous **Autres gestes**, montre **Fichiers mis de côté** (combien, quelle taille) et
  **Vider…** : après une confirmation, ces fichiers sont supprimés **définitivement** (ils ne sont dans aucune
  sauvegarde) et le journal le dit ; l’application ne le fait jamais d’elle-même. Un fichier de version resté
  sans sa version après un arrêt brutal, qui empêchait d’enregistrer la version suivante, est mis de côté tout de suite
  à l’enregistrement suivant, dès qu’il est prouvé que plus rien ne le cite.
- Si l’Espace de travail range ses documents dans un **dossier partagé** non réglé sur ce poste, l’accueil demande ce dossier ;
  **Ouvrir sans ces documents** ouvre l’Espace de travail et liste les pièces absentes dans « Fichiers à vérifier ».
- Seule une **base de données réellement abîmée** empêche encore l’ouverture. Le message dit quoi faire : ne pas
  toucher au dossier de l’Espace de travail, en faire une copie complète, puis **Restaurer une sauvegarde** depuis l’accueil.

- Quand une nouvelle version de l’application doit **mettre à jour** un Espace de travail ancien, elle crée d’abord une
  **sauvegarde de sécurité** en affichant la progression (fenêtre « Mise à jour de l’Espace de travail »). Vous pouvez **Annuler
  l’ouverture** : rien n’est modifié. S’il **manque un fichier** gardé, ou s’il a changé, l’écran le nomme. Remettez-le à sa place
  si vous le pouvez ; sinon **Mettre à jour sans ce fichier** continue quand même, et « Fichiers à vérifier » le montre ensuite.
- **Après la mise à jour**, un bandeau dit une fois que l’Espace de travail a été mis à jour, avec la date de la copie d’avant.
  **Voir les sauvegardes** mène à cette copie. Ces sauvegardes de sécurité sont rangées dans le dossier `files/backup/auto` de
  l’Espace de travail et listées dans **Sauvegarde et restauration**, sous **Autres gestes**, carte **Sauvegardes automatiques**.
  Les **3 plus récentes** sont gardées : les plus anciennes sont effacées après une mise à jour réussie (jamais une copie
  mise en lecture seule). **Supprimer…** en retire une, après confirmation. Elles ne s’ouvrent que sur ce PC : elles ne
  remplacent pas une sauvegarde gardée hors du PC.
- **Revenir à la version précédente** : un Espace de travail mis à jour ne se rouvre plus avec une version plus ancienne. Pour revenir
  en arrière, réinstallez la version précédente, puis, avec elle et sur ce même PC, **Restaurer une sauvegarde** dans un
  dossier vide en choisissant la sauvegarde de sécurité « avant-migration-… » ou votre dernière sauvegarde faite avant la
  mise à jour. Ce qui a été saisi depuis la mise à jour n’y est pas. Un projet rangé dans son propre dossier garde ses fichiers
  dans ce dossier : la sauvegarde de sécurité ne les contient pas.

![Mise à jour d’un Espace de travail ancien](images/ec25-mise-a-jour-espace.webp)

## Clé de secours à imprimer

Une **clé de secours** est une feuille de treize mots qui rouvre l’Espace de travail quand son mot de passe est oublié. Trois choses à
savoir :

- cette feuille **ouvre tout l’Espace de travail**, sans le mot de passe : rangez-la comme la clé d’un coffre ;
- elle **ouvre aussi les sauvegardes** faites après sa création, mais **ne les remplace pas** ; qui trouve la feuille et une
  sauvegarde peut tout lire : gardez-les à deux endroits ;
- **personne ne peut la refaire à votre place** si vous la perdez avec le mot de passe.

**La créer.** Dans **Paramètres > Coffre à mots de passe**, partie **Clé de secours à imprimer**, cliquez **Créer la clé de
secours…** et saisissez le mot de passe de l’Espace de travail. La feuille s’affiche **une seule fois** : cliquez **Imprimer la feuille…**, ou
recopiez-la à la main. Si vous choisissez un fichier PDF au lieu d’une imprimante, ce fichier ouvre tout l’Espace de travail : ne le
laissez pas sur le poste. Cliquez ensuite **J’ai ma feuille** et recopiez trois mots, pour vérifier qu’elle est lisible : la clé
de secours n’est créée qu’après. L’application ne garde jamais ces mots. Si l’Espace de travail se verrouille pendant l’affichage, les mots
quittent l’écran et tout est à recommencer.

**S’en servir.** À l’accueil, ouvrez l’Espace de travail, cliquez **Mot de passe oublié ?**, puis **J’ai ma clé de secours**. Recopiez les mots
dans l’ordre ; majuscules et accents ne comptent pas, et un mot mal recopié est signalé à sa place. L’Espace de travail s’ouvre et vous
choisissez aussitôt un nouveau mot de passe. **Renoncer et fermer l’Espace de travail** ne change rien : l’ancien mot de passe reste
valable. Le Journal note que la clé de secours a servi. La feuille reste valable ensuite.

Si le poste ouvre l’Espace de travail sans rien demander (**Se souvenir sur ce poste**) et que vous avez oublié le mot de passe, passez par
**Paramètres > Coffre à mots de passe** : **Mot de passe oublié ?**, puis **Fermer l’Espace de travail et utiliser la feuille**.

**Ordinateur perdu.** La feuille et une sauvegarde suffisent, même sans aucun mot de passe : voir [Restaurer](#restaurer).

**La garder.** Changer le mot de passe, renouveler la clé ou restaurer une sauvegarde ne périme pas la feuille. Son **repère**
(par exemple « K7MQ-2R ») dit laquelle est la bonne.

**La refaire ou la retirer.** Au même endroit : **Refaire la feuille…** ou **Retirer la clé de secours…**, mot de passe exigé.
L’ancienne feuille ouvre encore les anciennes copies du fichier de clé, tant que la clé des données n’est pas renouvelée : cochez
**Renouveler aussi la clé des données** si la feuille a pu être vue ou perdue. Les anciennes sauvegardes et les anciennes copies du
dossier de l’Espace de travail s’ouvrent toujours avec l’ancienne feuille, même après.

**Bon à savoir.** Un Espace de travail qui a une clé de secours ne s’ouvre plus avec une version de Project OS antérieure à la 0.9.1 : elle
demande de mettre le logiciel à jour et ne modifie rien. Si la clé de secours est modifiée hors de l’application, celle-ci refuse la
modification, remet la bonne et vous le dit.

## Renouveler la clé des projets

Une personne a pu garder une ancienne sauvegarde, avec son mot de passe ou sa feuille ? Elle ouvre encore les projets dont elle voit le dossier.
Pour lui fermer la suite :

1. Dans **Paramètres > Coffre à mots de passe**, changez le mot de passe et cochez **Renouveler aussi la clé**. La même case existe quand vous
   refaites ou retirez la feuille de secours. Si la feuille a pu être vue, refaites-la : la case seule la laisse valable.
2. L’écran nomme les projets qui **perdront leur mot de passe**. Choisissez-en ensuite un nouveau dans leur Fiche projet, ou cliquez
   **Je ne le partage plus**.
3. Suivez l’avancement au même endroit : « Clé changée dans 3 dossiers sur 5 ». Un dossier absent est nommé, et se met à jour à son retour.
4. **Faites une sauvegarde juste après** : celles d’avant n’ouvriront plus seules ces dossiers.

**Ce que ce geste ne reprend pas.** Les copies déjà faites restent lisibles pour cette personne. Les documents, comptes rendus et pièces jointes
aussi : retirez-lui l’accès au dossier. Si un collègue a repris un projet, c’est à lui de changer sa clé ; l’écran vous le nomme.

**Retour à une sauvegarde d’avant.** Vos dossiers demandent alors la feuille de secours du moment, ou le mot de passe du projet. Sans l’un des deux,
**Retrouver le dossier…** vous rend les documents, mais pas les changements faits depuis la sauvegarde. Repris, un projet partagé attend un nouveau mot de passe. Ensuite,
renouvelez de nouveau la clé.

## Sauvegarder

La partie **Paramètres** s’ouvre sur la rubrique **Sauvegarde et restauration**. En tête, une ligne dit de quand date la dernière
sauvegarde, en jaune si elle est trop ancienne. Dessous, **Sauvegarder cet Espace de travail** ; les autres gestes (vérifier, restaurer, exporter, sauvegarde programmée, sauvegardes automatiques) sont sous
**Autres gestes**, qui les déplie. Choisissez un **mot de passe de la sauvegarde** (12 caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés,
confirmé), **Créer une sauvegarde…**, puis l’emplacement (hors du dossier de l’Espace de travail). L’application vérifie la
sauvegarde aussitôt : « Sauvegarde créée et vérifiée ». La sauvegarde est **toujours chiffrée** : sans ce mot de passe, ni [clé de secours](#clé-de-secours-à-imprimer) imprimée, le fichier est illisible et **aucune récupération n’est
possible** — il n’est gardé ni affiché nulle part.

![Sauvegarde créée et vérifiée](images/a-01-sauvegarde.webp)

**Vérifier une sauvegarde…** contrôle un fichier existant (empreintes) sans rien restaurer. Pour une sauvegarde
chiffrée, son mot de passe est demandé ; un mot de passe faux, un fichier qui n’est pas une sauvegarde Project OS,
un fichier tronqué ou altéré sont refusés sans rien laisser. Le message « Ce fichier est abîmé ou incomplet… » veut dire que
le mot de passe n’est pas en cause : prenez une autre copie du fichier. « Mot de passe incorrect ou fichier modifié/endommagé »
reste affiché quand l’application ne peut pas savoir lequel des deux est en cause. Une clé USB au format FAT32 n’accepte
pas de fichier de 4 Go ou plus : l’application le dit, choisissez alors un dossier du PC ou un support exFAT ou NTFS. Les sauvegardes faites à la main ne sont **jamais purgées** automatiquement (pour les sauvegardes
programmées, voir « Anciennes sauvegardes » ci-dessous ; pour les sauvegardes de sécurité d’avant mise à jour, voir plus
haut). Les anciennes sauvegardes en
clair (versions antérieures) restent vérifiables et restaurables sans mot de passe.

> **Contenu complet — fichier sensible** : la sauvegarde contient **toutes les données de l’Espace de travail**
> (historique, transcriptions) **et le journal des
> opérations du poste** (paramètres des appels, envois aux assistants, destinataires des courriels, appels
> d’extensions). Elle est écrite **chiffrée** : le mot de passe est à transmettre séparément du fichier, et à une
> seule personne de confiance, qui pourra tout lire. L’export JSON suit le même principe, sauf si
> l’option d’anonymisation est cochée (voir [Exporter](#exporter)). Les secrets d’accès (clés, jetons) n’y sont
> jamais : ils restent dans le coffre chiffré du poste, hors de l’Espace de travail.
>
> **Données propres à ce poste** : la sauvegarde complète (manuelle ou programmée) contient aussi les réponses brutes
> d’un sondage anonyme encore ouvert, les notes privées des réunions, vos tâches personnelles et votre plan du jour. Un export n’en contient pas. L’écran le
> rappelle sous **Sauvegarder cet Espace de travail** et sous **Sauvegarde programmée**. Pour qu’aucune réponse brute ne parte avec une sauvegarde, clôturez le sondage
> avant de la créer : à la clôture, seuls les résultats figés restent.
>
> **Authenticité** : le chiffrement authentifié garantit que le fichier n’est ni tronqué ni altéré ; il ne prouve
> pas son origine — une sauvegarde peut être fabriquée de toutes pièces. Ne restaurez que des fichiers dont vous
> connaissez la provenance.

## Sauvegarde programmée

La carte **Sauvegarde programmée** est en haut de l’écran **Sauvegarde et restauration**, au-dessus des quatre cartes
(sauvegarder, vérifier, restaurer, exporter). Elle écrit d’elle-même une copie chiffrée de l’Espace de travail dans le dossier
choisi (clé USB, disque externe), **tant que l’application est ouverte**. Hors de l’application de bureau, rien ne se
lance seul : l’écran le dit et propose **Sauvegarder maintenant**.

**Sur un dossier partagé.** La copie est d’abord préparée sur cet ordinateur, puis envoyée : il faut donc la place d’une
sauvegarde sur le disque de l’ordinateur, et l’écran dit s’il en manque. Si le serveur ne répond plus, l’envoi s’arrête et
l’écran le dit. Vous pouvez continuer à travailler, et la sauvegarde précédente reste intacte. Il en va de même quand vous
vérifiez ou restaurez une sauvegarde rangée là.

**Régler**

1. **Dossier des sauvegardes** : saisissez le chemin ou cliquez sur **Parcourir…**. Un chemin saisi fait apparaître, à
   l’enregistrement, une fenêtre « Autoriser Project OS à écrire dans ce dossier ? » : **Autoriser** pour continuer.
   Ensuite, ce dossier réglé est reconnu et la fenêtre ne revient pas.
2. **Rythme** : **Chaque jour** ou **Chaque semaine** (avec le jour), puis l’heure. C’est l’heure de ce PC. Au premier
   réglage, l’écran propose chaque vendredi à 12:00.
3. **Anciennes sauvegardes** : **Garder seulement les … dernières** (de 1 à 99 ; **10** proposé au premier réglage),
   ou **Tout garder (rien n’est jamais effacé)**. Avec « Garder seulement les 10 dernières », dès que 10 sauvegardes
   sont dans le dossier, la plus ancienne est effacée à chaque nouvelle ; l’écran le dit sous le choix. Un réglage
   déjà fait garde son choix. Seules les sauvegardes écrites par cette programmation peuvent être retirées. Vos
   sauvegardes manuelles et les autres fichiers du dossier ne sont jamais touchés. Une exception est décrite plus bas,
   dans « Projets qui ont leur dossier ».
4. **Mot de passe de la programmation** (12 caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés, confirmé), puis **Enregistrer la programmation**. Le mot
   de passe est gardé dans le coffre de ce PC. Sans lui ni clé de secours imprimée, les fichiers sont illisibles : aucune récupération n’est
   possible. Notez-le ailleurs.

Le réglage et le mot de passe restent sur ce PC : ils ne figurent ni dans les sauvegardes, ni dans les exports. Si le dossier est synchronisé par un service en ligne, l’écran le signale : le fichier chiffré
reste utilisable, mais il est envoyé dans le nuage.

**Échéance.** L’écran montre **Programmée**, **Dernière réussite** (avec son âge, par exemple « il y a 3 jours ») et
**Prochaine échéance**. Si le PC était éteint ou l’Espace de travail fermé à l’heure prévue, **une seule** sauvegarde est faite à la
reprise, dans les minutes qui suivent l’ouverture, même si plusieurs échéances ont été manquées. En attendant, un cadre
jaune **Sauvegarde programmée en retard.** le dit en haut de chaque écran, avec la date de l’échéance manquée et l’âge de
la dernière sauvegarde réussie ; s’il ne peut pas la faire de lui-même (coffre verrouillé, Espace de travail déplacé, hors de
l’application de bureau), il dit pourquoi. Si le rattrapage échoue (support débranché, par exemple), le cadre reste et
donne la cause ; il disparaît dès qu’une sauvegarde est faite, et un message confirme le rattrapage. Rien n’est dit
pendant qu’une sauvegarde programmée est en cours, ni après une sauvegarde annulée par vous (elle attend l’échéance
suivante). Un changement de fuseau horaire du PC ne compte qu’après le redémarrage de l’application.

**Sauvegarder maintenant** lance une sauvegarde tout de suite ; le bouton n’est actif que si la programmation est
prête. Le message de réussite est « Sauvegarde programmée créée et vérifiée ».

**Si elle échoue.** Un cadre rouge donne la cause (par exemple « Le dossier des sauvegardes est inaccessible », « Le
support est plein ou refuse l’écriture », « Le mot de passe est introuvable dans le coffre »), l’heure et le nombre de
tentatives. L’application réessaie d’elle-même, tant qu’elle est ouverte : après 30 minutes, puis 1 heure, 2 heures,
4 heures, et ensuite toutes les 4 heures. **Sauvegarder maintenant** réessaie tout de suite. D’autres états suspendent
la programmation, avec un message : coffre du poste verrouillé, réglage fait sur un autre
poste, Espace de travail déplacé, réglage écrit par une version plus récente.

**Annuler.** Pendant une sauvegarde, la barre de progression a un bouton **Annuler** ; aucun fichier partiel n’est
conservé. Pendant une sauvegarde programmée, y compris lancée par **Sauvegarder maintenant**, la barre porte la
mention **Sauvegarde programmée**. Tant qu’elle dure, la même barre, avec **Annuler**, apparaît aussi en tête des
autres écrans de l’Espace de travail, dans les secondes qui suivent son départ ; le nom du fichier en cours de copie n’y figure
pas. Un lecteur d’écran annonce son arrivée et la fin de la sauvegarde ; si vous étiez sur son bouton **Annuler**,
vous revenez au titre de l’écran quand elle disparaît. Une sauvegarde annulée par vous n’est pas retentée avant
l’échéance suivante.
Une fermeture brutale de l’application n’écrit rien : la
sauvegarde reste due à la réouverture.

**Retirer la programmation…** (avec confirmation) arrête les sauvegardes d’elles-mêmes et retire le mot de passe du
coffre de ce PC. Les fichiers déjà écrits restent dans le dossier : gardez le mot de passe pour les relire.

**Ce qui est sauvegardé, ou non.** Le fichier a le même contenu qu’une sauvegarde manuelle : toutes les données de
l’Espace de travail et le journal des opérations du poste. Il n’y a jamais de secret de
coffre. Les documents rangés dans le « Dossier des documents » partagé de l’entreprise n’y sont pas : l’écran le
signale, ils sont à sauvegarder avec ce dossier. Les sauvegardes automatiques de mise à jour (dossier
`files/backup/auto` de l’Espace de travail) sont exclues. Pour le rappel ci-dessous, une sauvegarde chiffrée faite à la main
(par exemple avec **Créer une sauvegarde…**) compte aussi. Elle ne remplace pas la sauvegarde programmée suivante, qui
est faite comme prévu.

**Projets qui ont leur dossier.** Chaque sauvegarde, programmée ou faite à la main, prend aussi les documents et les pièces
jointes rangés dans les dossiers des projets. Après chacune, l’écran le dit **projet par projet** : ce qui est sauvegardé, ce
qui ne l’est pas, et pourquoi. Un fichier n’est dit sauvegardé que s’il a été relu dans la sauvegarde.

- **Dossier absent ou trop lent.** Le projet est nommé et la sauvegarde continue avec les autres. Un dossier qui met plus de
  30 minutes est abandonné pour cette fois. Vous pouvez travailler, annuler ou fermer l’application pendant ce temps.
- **Dernière copie gardée.** Quand le dossier d’un projet manque, la dernière sauvegarde qui contient ses fichiers n’est pas
  effacée. Elle reste en plus du nombre choisi, et l’écran dit laquelle et pour quel projet. C’est vrai aussi pour un seul
  fichier manquant, et pour une pièce jointe perdue dans l’Espace de travail. Quand une nouvelle sauvegarde a repris les fichiers, elle s’efface comme les autres. Si ces fichiers ne
  doivent pas revenir, supprimez cette sauvegarde vous-même : elle garde aussi tout ce que l’Espace de travail contenait ce jour-là.
- **Reprendre sans le dossier.** Le projet repart de ses dernières versions enregistrées. Un travail fait dans Word et jamais
  enregistré comme version n’est alors que dans vos anciennes sauvegardes, qui s’effacent à leur tour. Mettez-en une de côté
  si vous en avez besoin.
- **Projet effacé définitivement.** Aucune sauvegarde n’est gardée pour lui : elles partent à leur tour.
- **Rappel.** Un cadre jaune **Fichiers de projet non sauvegardés.** nomme les projets dont le dossier manque aux sauvegardes
  depuis plus de 7 jours. Il apparaît même si la dernière sauvegarde est récente.

**Taille.** Un même contenu présent plusieurs fois n’est écrit qu’une fois : par exemple une pièce jointe ajoutée à
plusieurs cartes. Une version précédente de Project OS n’ouvre pas une telle sauvegarde : elle demande de mettre le logiciel
à jour et ne modifie rien.

**Rappel « Sauvegarde ancienne ».** Quand une programmation est réglée et que la dernière sauvegarde réussie
(programmée ou faite à la main) date de plus de 7 jours, un cadre jaune **Sauvegarde ancienne.** apparaît, dès le
réglage si la dernière sauvegarde faite à la main est déjà ancienne. Sans aucune sauvegarde réussie, il apparaît 7 jours
après le réglage.
Il s’affiche **en haut de chaque écran** de l’Espace de travail, sans prendre la main sur le clavier. Il invite à brancher le support puis à ouvrir **Sauvegarde et restauration**. Quand une échéance est aussi manquée, le cadre **Sauvegarde programmée en retard.** (voir « Échéance ») s’affiche en
plus, au-dessus.

**Où garder une copie ? (sans programmation).** Juste après la création d’un Espace de travail, un cadre **Où garder une copie de
cet Espace de travail ?** s’affiche en haut de l’écran. **Choisir le dossier de la copie…** puis le choix d’un dossier (clé USB,
disque externe, lecteur réseau) suffisent : une sauvegarde programmée est réglée chaque vendredi à 12 h 00 ; les 10
dernières copies sont gardées (à chaque nouvelle, la plus ancienne est effacée). Si vous avez
coché **Se souvenir sur ce poste**, elle est protégée par le mot de passe de l’Espace de travail que vous venez de choisir (gardé
dans le coffre de ce PC, comme tout mot de passe de programmation) ; si vous changez plus tard le mot de passe de
l’Espace de travail, les copies gardent l’ancien. Sinon, ou si l’application a été relancée entre-temps, le cadre demande un mot de
passe pour la copie. Le rythme
et le dossier se changent ensuite dans **Sauvegarde et restauration**. **Plus tard** retire le cadre. Il ne bloque rien
et disparaît aussi de lui-même dès qu’une sauvegarde chiffrée est faite à la main, ou 7 jours après la création.

**Rappel « jamais sauvegardé » (sans programmation).** Un Espace de travail qui existe depuis au moins 7 jours, sans programmation
ni sauvegarde chiffrée faite à la main, affiche en haut de chaque écran **Cet Espace de travail n’a jamais été sauvegardé.** Après
une sauvegarde faite à la main sans programmation, le rappel devient **Dernière sauvegarde il y a N jours.** au-delà de
30 jours. Trois boutons : **Sauvegarder maintenant** (ouvre la carte **Sauvegarder cet Espace de travail**), **Programmer** (ouvre
la carte **Sauvegarde programmée**) et **Me le rappeler dans 30 jours**. Une sauvegarde chiffrée faite à la main
l’éteint aussitôt ; un export ou l’instantané en clair ne comptent pas. Les réponses (**Plus tard**, report) sont
propres à ce PC.

## Restaurer

Depuis l’accueil (nouvelle installation) ou le rubrique **Sauvegarde et restauration** (partie **Paramètres**) : **Restaurer une sauvegarde…**,
**Parcourir…**, saisissez le **mot de passe de la sauvegarde** si le fichier est chiffré, vérifiez, puis choisissez
le **Dossier du nouvel Espace de travail** (un dossier synchronisé y est signalé, avec un dossier du PC proposé : voir
[L’Espace de travail](#lespace-de-travail)) et le mode :

- **Comme copie** (proposé par défaut) : nouvel identifiant d’Espace de travail et nom distinct (par exemple « … (copie) ») ;
  l’historique est conservé et la restauration est inscrite au journal ;
- **À l’identique** : l’Espace de travail est restitué tel qu’il était.

![Restaurer une sauvegarde](images/a-02-restauration.webp)

**Mot de passe de la sauvegarde oublié.** Cliquez **Mot de passe oublié ?**, puis **J’ai ma clé de secours**. L’écran dit quelle
feuille prendre, par son repère et sa date ; recopiez ses mots. Une fois l’Espace de travail restauré, **Ouvrir l’Espace de travail restauré** l’ouvre avec
la même feuille, et vous choisissez aussitôt un nouveau mot de passe.

- Une sauvegarde faite **avant** la clé de secours ne s’ouvre qu’avec son mot de passe.
- Une feuille **refaite** n’ouvre pas les sauvegardes d’avant : gardez l’ancienne feuille tant que vous gardez ces sauvegardes, ou
  refaites une sauvegarde puis détruisez l’ancienne feuille.

**Projets qui avaient leur dossier.** Leurs fichiers sont remis dans le nouvel Espace de travail. Rien n’est écrit dans les
dossiers d’origine, même s’ils sont encore là. Pour reprendre un dossier, ouvrez la **Fiche projet** puis **Retrouver le
dossier…**. Si ce dossier sert encore à l’Espace de travail d’origine, l’application demande votre accord : l’autre Espace de travail ne pourra plus
s’en servir. **Choisir un autre dossier…** range le projet ailleurs. Un projet dont la sauvegarde n’avait pas pris les fichiers
est signalé sur sa fiche.

**Documents dans un dossier partagé.** Si l’Espace de travail rangeait ses documents dans le « Dossier des documents » partagé de
l’entreprise, la sauvegarde ne contient pas ces documents. Le mode **À l’identique** est alors présélectionné et
**Comme copie** est refusé : une copie ne pourrait pas retrouver ces documents.

Sur un PC neuf, le champ **Dossier des documents partagé de l’entreprise** apparaît quand vous cliquez sur
**Restaurer**. Indiquez où se trouve ce dossier sur ce PC (par exemple `Z:\Documents ProjectOS`). Il doit être joignable
et vous devez pouvoir y écrire. Sinon, la restauration est refusée et l’écran le dit : « Rien n’a été créé ».
Aujourd’hui, si le dossier indiqué à la restauration est injoignable, la restauration reste refusée. Si le dossier était
déjà réglé sur ce PC mais qu’il est injoignable, la restauration se fait et ses pièces sont dites « non vérifiées ».

**Espace de travail restauré.** L’écran dit ce qui est revenu, pièce par pièce (une pièce est le fichier d’une version de
document ou de modèle) :

- les pièces restaurées depuis la sauvegarde ;
- les pièces présentes dans le dossier partagé, relues en entier et identiques à la version enregistrée ;
- les pièces manquantes ou différentes, avec leur liste : projet, document, version et état (« introuvable », « autre
  contenu que la version enregistrée », ou « non vérifiée » si la lecture a été impossible : dossier injoignable, accès
  refusé, lien). La liste montre 50 lignes au plus et dit combien il en reste.

Ce contrôle est fait pendant la restauration ; il ne bloque rien. Pour une pièce introuvable ou d’un autre contenu,
demandez au responsable du dossier partagé de la restaurer : tant qu’elle manque, ouvrir sa version dans Project OS dira
qu’elle est introuvable. Pour une pièce non vérifiée, rétablissez l’accès au dossier partagé : elle n’a pas pu être lue et
elle est peut-être intacte.

**Date de la sauvegarde du partage à demander.** Quand des pièces sont introuvables ou d’un autre contenu, l’écran dit
aussi : « Demandez à la DSI une restauration du dossier partagé depuis une sauvegarde faite après le … ». C’est la date de
création de la plus récente de ces pièces, arrondie à la minute suivante. Une sauvegarde du partage plus ancienne ne peut
pas toutes les contenir ; une plus récente ne garantit pas de les rendre intactes, si une pièce a été remplacée ou retirée
ensuite. Les pièces non vérifiées ne changent pas cette date.

**Même PC.** Si ce PC range déjà les documents de cet Espace de travail dans un dossier partagé, alors que la sauvegarde contient ses
documents, l’écran le signale : à l’ouverture, les pièces sont lues dans ce dossier partagé, pas dans l’Espace de travail restauré.
Rejouez alors le diagnostic (ci-dessous) pour les contrôler.

**Rejouer le diagnostic des pièces.** Une fois l’Espace de travail ouvert, par exemple après que la DSI a rétabli ou restauré le
dossier partagé : rubrique **Sauvegarde et restauration** (partie **Paramètres**), carte **Pièces des documents**, **Rejouer le diagnostic des
pièces**. Chaque pièce rangée dans le dossier partagé est de nouveau comparée à son empreinte enregistrée, avec la même
liste et la même date à demander. Le contrôle ne change rien, ni dans l’Espace de travail ni dans le dossier partagé, et il peut être
annulé. Si le dossier partagé est encore injoignable, l’écran le dit, sans rien d’autre : rétablissez l’accès, puis
rejouez le diagnostic.

**Ouvrir l’Espace de travail restauré** : projets, versions, relations et historique sont présents.

![Restauration comme copie tracée au journal](images/a-04-restauration-copie.webp)

## Exporter

Rubrique **Sauvegarde et restauration** (partie **Paramètres**), carte **Exporter les données** : fichier JSON reprenant l’Espace de travail (méthodes,
projets, éléments, liens, propositions, historique et tables des modules) **ainsi que les journaux du poste**
(tests et exécutions des assistants, envois des connecteurs, appels d’extensions —
aucun secret de coffre n’y figure jamais). Un export, complet ou anonymisé, ne contient ni les réponses brutes d’un
sondage anonyme encore ouvert, ni les notes privées des réunions, ni vos tâches personnelles, ni votre plan du jour : ces données propres au poste ne sont que dans la sauvegarde
complète. À ne pas confondre avec la sauvegarde `.posbackup`, toujours complète et
toujours chiffrée, qui sert à restaurer l’Espace de travail. Deux formes au choix (**Forme de l’export**) :

- **Chiffré par un mot de passe (recommandé, choisi au départ)** : choisissez un **mot de passe de l’export**
  (12 caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés, confirmé), puis **Exporter les données (chiffré)…**. Le fichier `.posexport`
  est illisible sans son mot de passe : aucune récupération possible. Il se rouvre avec Project OS : voir
  [Ouvrir un export chiffré](#ouvrir-un-export-chiffré).
- **En clair, lisible par un autre logiciel** : **Exporter les données en clair…**, puis confirmez l’avertissement
  « Exporter en clair ? » avec **Exporter en clair**. Le fichier `.json` est lisible par quiconque l’obtient : aucun
  mot de passe ne le protège. Il contient les données de tous les comptes (cochez l’anonymisation pour remplacer leurs
  noms) et les journaux de ce PC. Un nom en `.posexport` ou `.posbackup` est refusé pour un export en clair :
  il paraîtrait protégé. Si l’application s’arrête pendant l’écriture, supprimez le fichier temporaire dont le nom
  finit par « .project-os-tmp », resté dans le dossier choisi. Le Journal note l’export sans dire où il a été rangé.

Les deux formes suivent la même règle sur les autres comptes :

- **Export complet** (par défaut) : contient les noms et identifiants de tous les comptes — comme la sauvegarde,
  à ne remettre qu’à une personne de confiance.
- **« Anonymiser les données des autres comptes »** (recommandé pour transmettre l’export) : les noms et
  identifiants des autres comptes sont remplacés par des pseudonymes stables — « Personne 1 », « Personne 2 »…,
  le même libellé partout pour un même compte — y compris dans les transcriptions et les textes qui les citent.
  Votre nom reste (c’est vous qui exportez) ; le fichier le déclare lui-même (`anonymized: true`). Votre nom reste
  entier même si l’un de ses mots est par ailleurs un nom ou un titre remplacé (vous êtes « Noémie Durand », une partie
  prenante s’appelle « Durand ») — quelle que soit sa casse et quel que soit le blanc entre ses mots s’il a plusieurs
  mots (« NOÉMIE DURAND »), dans son écriture exacte s’il n’en a qu’un. Ne sont pas protégés : ce mot écrit seul ; votre
  nom collé à un trait d’union, devant ou derrière (« Anne-Noémie Durand », « Noémie Durand-Petit ») ; ses mots dans un
  autre ordre (« Durand, Noémie ») ; votre nom à cheval sur un nom remplacé qui commence plus à gauche (« Marie Noémie
  Durand » quand une partie prenante s’appelle « Marie Noémie »). Les noms de
  personnes qui ne sont pas des comptes de l’Espace de travail et n’apparaissent que dans des textes libres peuvent subsister.
  Les adresses électroniques (destinataires des courriels envoyés, adresses des comptes Microsoft 365 et de messagerie,
  identifiants de connexion, adresses citées dans un texte ou un lien) sont remplacées par des adresses fictives
  cohérentes, de la forme `personne-3@anonyme.invalid` : la même adresse reçoit partout la même adresse fictive. Le
  libellé d’un compte de courriel ou d’une connexion est remplacé lui aussi, partout où il est écrit.
  Limites restantes : le nom de session dans le chemin d’un fichier local (`C:\Users\<nom>\…`), un nom venu d’un outil
  relié (Jira, Trello) rangé dans un champ de texte, et une adresse d’une forme inhabituelle (sans point après « @ »)
  citée seulement dans un texte libre restent tels quels.
  Le nom écrit devant une adresse (« Zoé Lambert <zoe.lambert@…> », par exemple l’expéditeur d’un message proposé au
  projet) est remplacé lui aussi, avec le même numéro que l’adresse. Un libellé ou un identifiant de connexion fait
  d’un seul signe, d’un nombre, d’un mot réservé (« true », « null ») ou d’un petit mot courant (« de », « le ») n’est
  remplacé que dans sa propre case : ailleurs (titre et résumé de l’historique, adresse d’un fichier distant), il
  reste, car le remplacer partout abîmerait tout le document — préférez un libellé distinctif. Autres limites : devant
  une adresse entre chevrons, un nom d’un seul mot ou à particule (« de », « van ») peut rester en partie ; une adresse
  à apostrophe (« o'brien@… ») citée seulement dans un texte libre garde ce qui précède l’apostrophe.
  Formes « Nom <adresse> » non reconnues — l’adresse est toujours remplacée, mais le nom peut rester, en entier ou en
  partie : un nom d’un seul mot (« Zoé <zoe@…> ») ; un nom tout en minuscules (« zoé lambert <…> ») ; un nom à particule
  (« Jean de La Tour <…> » : seul « La Tour » est remplacé) ; un nom à virgule sans guillemets (« Lambert, Zoé <…> » ;
  entre guillemets, il est reconnu) ; un nom écrit après l’adresse (« <paul.morel@…> (Paul Morel) ») ; un nom de plus
  de quatre mots. Un nom déjà connu de l’Espace de travail (compte, liste des personnes, champ « personne ») est remplacé dans
  tous les cas.
  Un identifiant de connexion fait d’un nombre n’est gardé hors de sa case que s’il a un à trois chiffres : un matricule
  ou un numéro de téléphone est remplacé partout — sauf là où ce nombre est autre chose. Formes protégées, exactement :
  - **date**, pour un nombre de quatre chiffres : « 19/11/2026 », « 2026/11/19 » (aussi avec des points) ; mois en toutes
    lettres ou abrégé, avec ou sans point, devant l’année (« 19 novembre 2026 », « 19 nov. 2026 », « Sept. 2026 »,
    « févr. 2026 », « déc 2026 ») ; mois et année en chiffres (« 11/2026 », mois de 1 à 12) ; deux années (« 2025/2026 »,
    années 19xx ou 20xx) ; trimestre « T1 » à « T4 » devant l’année (« T4 2026 ») ; une à trois espaces, insécables
    comprises, entre le mois ou le trimestre et l’année (« mars  2026 ») ; année puis mois (« 2026/11 », année 19xx ou
    20xx, mois de 1 à 12) ; deux années séparées par un tiret demi-cadratin sans espace (« 2026–2027 », années 19xx ou
    20xx) ; année, mois et jour séparés par « _ », dans cet ordre ou dans l’ordre inverse (« export_2026_11_19.json »,
    « export_19_11_2026.json » : année 19xx ou 20xx, mois de 1 à 12, jour de 1 à 31) — année et mois seuls
    (« export_2026_11.json ») ne sont pas reconnus : le nombre y est remplacé. Les formes à barre oblique ou à tiret
    demi-cadratin ne sont pas reconnues dans un chemin (« /dav/11/2026/ », « /dav/2026/11/ ») : le nombre y est
    remplacé. Collé à un trait d’union, devant ou derrière, un nombre n’est jamais remplacé (« 19-11-2026 »,
    « 2025-2026 », « REF-104233 », « 104233-fiche.pdf ») ;
  - **montant** : un ou deux chiffres après la virgule ou le point (« 2026,50 ») ; derrière le nombre, avec au plus une
    espace : €, k€, M€, EUR, euro ou euros, $, £, CHF, USD, GBP, HT, TTC, % ; devant le nombre : €, $, £, CHF, USD, GBP, EUR.
    Trois chiffres après la virgule (« 104233,125 ») ne sont pas un montant reconnu : le nombre est remplacé. Limite :
    dans une liste de matricules (« 104233,12, 15 »), « 104233,12 » est lu comme un montant et le matricule reste ;
  - **port d’une adresse** : « https://hôte:8080/ », et sans « :// » après un nom à point, « localhost » ou une adresse
    IP (« smtp.exemple-sa.fr:1430 », « localhost:1430 »), pour un nombre d’au plus 65535 ;
  - **valeur nue d’une donnée technique rangée en JSON** (« "size":104233 »), qui reste lisible — aussi quand l’objet
    JSON est écrit dans un texte, après un préfixe (« Réponse : {"size":104233} ») ou une ligne par objet. Une liste de
    nombres entre crochets dans une phrase n’est pas reconnue comme un JSON : le nombre y est remplacé. Dans un même
    texte, au plus 200 lectures d’objet sont tentées, accolades ouvertes jamais refermées comprises : au-delà, la suite
    est lue comme un texte libre (le nombre y est remplacé).

  Conséquences : un matricule enregistré comme un nombre nu dans une telle donnée y reste ; une année écrite seule
  (« Budget 2026 ») est remplacée si « 2026 » est le libellé d’un compte, y compris quand elle est le texte entier
  d’une valeur ou d’une clé d’une donnée technique (« "annee":"2026" ») — préférez un libellé distinctif ; un autre
  nombre (« "cp":"01234" » à côté de l’identifiant « 1234 ») n’est pas touché. Un nom entre guillemets devant une adresse
  est reconnu dans une donnée technique jusqu’à deux niveaux d’imbrication ; plus profond, seule l’adresse est
  remplacée. Dans l’export anonymisé, sont aussi **retirés** : le montant du taux
  d’une personne (onglet Ressources) et l’empreinte de son nom ; les paramètres des opérations du journal de ce poste
  restées sur ce poste (saisies propres au poste : taux, temps passés d’une personne, liste des personnes ; opérations
  interrompues ou en attente d’envoi). Les
  temps passés et les affectations restent, rattachés au pseudonyme de la personne. Le nom du répondant d’un sondage
  nominatif est remplacé ; le texte de ses réponses reste (un nom inconnu de l’Espace de travail écrit dans une réponse subsiste).
  Les choix du diaporama d’un point (notes de l’orateur, légendes) sont traités comme un texte libre ; une photo ou un schéma
  ajouté au diaporama reste tel quel : une personne visible sur une photo reste reconnaissable.
  Un nom saisi à la main dans un champ « personne », puis remplacé, est aussi remplacé là où il reste écrit : l’historique de
  l’élément et le nom du responsable d’un retard gardé par un point.
  Les intervenants d’une transcription (le nom donné à chaque passage, par exemple « Paul Durand » dans un fichier VTT importé)
  sont remplacés comme les autres noms, partout où ils sont écrits : la transcription, le brouillon du compte rendu et ses
  versions publiées (« Personne N : … »). Un libellé n’est pas un nom et reste tel quel : un libellé de moins de deux lettres
  (« 1 », « A »), un nombre, une date, ou un libellé générique d’un outil de réunion (« Intervenant 1 », « Speaker 2 »,
  « Salle », « Hôte », « Invité »). Les intervenants repris par le texte parlé sont gardés avec le brouillon et chaque version
  publiée : ils restent remplacés après la suppression de la transcription par la conservation, et une régénération ajoute
  les nouveaux intervenants sans retirer les précédents. Un brouillon régénéré à partir des seules notes, qui ne garde plus
  rien du texte parlé, ne garde plus cette liste. Limite : un brouillon généré ou une version publiée avant cette mise à
  jour de Project OS ne garde pas ses intervenants (le brouillon les reçoit s’il est de nouveau généré à partir du texte
  parlé, tant que la transcription existe) ; une fois la transcription supprimée, un intervenant qui n’est ni un compte ni
  un participant, et qu’aucun autre brouillon ni aucune autre version ne garde, reste alors écrit en clair dans ce texte.
  Les noms écrits dans les rôles du projet sont aussi remplacés partout où ils sont écrits : le titulaire de chaque rôle, le
  titulaire et les délégataires relevés dans une absence, et le titulaire absent nommé par le rôle tenu au moment d’un visa
  (« par délégation de … »). Les libellés des rôles (« Responsable du budget ») et les dates des absences restent. Un
  titulaire écrit comme un mot courant ou un nom de service (« DSI », « Direction ») est remplacé partout où ce mot est écrit
  (« Validation DSI » devient « Validation Personne N ») ; un titulaire fait d’un petit mot gardé (« Ma », « Le », « De »)
  reste écrit en clair. Préférez le nom de la personne.
  Le titre d’une « partie prenante » est traité comme un nom, y compris dans une proposition (en attente ou refusée) et
  dans l’historique. Règle : le titre est remplacé **partout où il est écrit**, quelle que soit sa forme (« Octave
  Lemarchand », « Durand », « Durand (riverain) », « Jean de La Fontaine », « Dupont, Jean », « jean dupont »), sous le
  même pseudonyme : l’élément, son historique, une proposition, l’historique d’une étiquette, d’une carte du tableau ou
  d’une affectation, les opérations du journal, les textes libres. Conséquence à connaître : un titre de groupe
  (« Presse », « Usagers », « Direction ») est lui aussi remplacé partout où ce mot apparaît, dans tout le document
  (« le dossier de Presse » devient « le dossier de Personne N »). Exceptions, toutes : un titre fait d’un seul signe,
  d’un nombre d’un à trois chiffres, d’un mot réservé (« true », « false », « null ») ou d’un petit mot courant
  (« de ») n’est remplacé que là où il sert de titre ; un titre qui est « Project OS », un identifiant technique (UUID)
  ou votre propre nom n’est pas traité comme un nom (il reste, sauf s’il est par ailleurs le nom ou l’identifiant d’un
  autre compte).
  Écriture reconnue. Un nom, un titre ou un libellé de **plusieurs mots** est remplacé quelle que soit sa casse
  (« OCTAVE LEMARCHAND », « octave lemarchand ») et quel que soit le blanc entre ses mots : espace, espace insécable,
  plusieurs espaces, tabulation, retour à la ligne (quarante blancs au plus). Un nom d’**un seul mot** n’est remplacé
  que dans son écriture exacte : le titre « Presse » ne remplace pas « presse » ni « PRESSE », sauf si cette autre
  écriture est elle-même connue de l’Espace de travail. Un nombre et un identifiant gardent aussi leur écriture exacte, blancs
  compris : un numéro de téléphone enregistré « 04 65 71 55 55 » reste en clair s’il est écrit ailleurs avec d’autres
  espaces (« 04  65 71 55 55 », « 0465715555 ») ; seul l’identifiant technique d’un compte est aussi remplacé quand il
  est écrit tout en majuscules. Attention : un titre ou un libellé fait de **mots courants** fait remplacer ces mots
  partout où ils se suivent, dans toutes les casses — avec une partie prenante intitulée « Le Directeur », « le directeur a
  dit » devient « Personne 4 a dit » dans tout le fichier ; préférez un titre distinctif. La même
  personne écrite autrement (mots dans un autre ordre, prénom abrégé, sans la parenthèse du titre) n’est remplacée que
  si cette écriture est elle-même connue de l’Espace de travail. Une autre casse que le nom d’un compte (« Jean Dupont » à côté du
  compte « Jean DUPONT »), écrite dans un titre ou dans un champ « personne », reçoit le **même numéro** que ce compte ;
  exception : une écriture rangée à part dans la liste des personnes ou dans les jours de travail (« sophie roy » à
  côté du compte « Sophie Roy ») garde son propre numéro.
  Bornes. Un nom ou un titre est remplacé entre deux bornes de mot, et aussi :
  - juste après une élision — l’, d’, j’, m’, n’, s’, t’, c’, qu’, jusqu’, lorsqu’, puisqu’, quoiqu’, presqu’, quelqu’,
    majuscules ou minuscules, avec l’apostrophe droite, courbe ou « ʼ » ; l’élision reste écrite (« l’avis d’Personne 2 ») ;
  - entre apostrophes (« le dossier 'Octave Lemarchand' », « ‘Octave Lemarchand’ »), quand l’apostrophe ouvrante suit une
    espace, une ponctuation ou le début du texte ;
  - suivi d’une apostrophe, quand celle-ci est suivie d’autre chose qu’un mot, ou de « s » en fin de mot
    (« Octave Lemarchand’s » devient « Personne 2’s ») ; suivi d’une apostrophe puis d’un autre mot, il reste ;
  - collé derrière ou devant « _ » ou un trait d’union : « CR_Octave Lemarchand.docx », « Octave Lemarchand_CR.docx »,
    « CR-Octave Lemarchand-v2.docx ». Conséquence à connaître : un nom composé dont une partie est un nom remplacé est
    coupé — avec le titre « Lemarchand », « Lemarchand-Dupuis » devient « Personne N-Dupuis » ; avec le titre « Martin »,
    « Saint-Martin » devient « Saint-Personne N ». Un nombre est remplacé collé à « _ », jamais collé à un trait d’union ;
  - dans une donnée technique rangée en JSON, juste après un retour à la ligne ou une tabulation écrits « \n », « \t »
    (« \nl’Association des riverains »), et quand les mots du nom sont séparés par un tel signe.

  Un nom remplacé qui commence à l’intérieur d’un autre (« Octave Lemarchand Vasseur », avec « Octave Lemarchand » et
  « Lemarchand Vasseur ») l’est lui aussi : « Personne 2 Personne 3 », l’espace gardée.
  Toute valeur écrite dans le fichier est traitée, quelle que soit sa case : une valeur technique (nom d’une table ou
  d’une colonne, clé d’un type de la méthode, état) égale à un nom ou à un titre remplacé l’est elle aussi, de même
  qu’un **segment** d’un identifiant technique égal à ce nom : avec un titre comme « people » ou « action », la table
  « people_aliases » devient « Personne N_aliases » — un tel titre abîme donc ces valeurs. Les **noms des cases** (clés)
  suivent la même règle : une clé qui porte un nom remplacé est remplacée (« "Octave Lemarchand": 3 » devient
  « "Personne 2": 3 ») ; si deux clés d’un même objet tombent sur le même texte, la deuxième reçoit le suffixe « (2) »,
  la suivante « (3) » — sauf dans une donnée technique rangée en texte, où les deux clés portent alors le même texte.
  Seuls les contenus binaires ne changent pas. Un titre plus long que la personne
  choisie (« Inès Rochebrune (riveraine) ») est remplacé
  en entier, sous le numéro de cette personne. Dans un
  commentaire, « @Nom » est remplacé quand ce nom est connu de l’Espace de travail ; sinon il reste.

L’export du journal en CSV est décrit au [chapitre 14](14-historique.md).

### Ouvrir un export chiffré

Pour relire un export chiffré de Project OS : les données de l’Espace de travail, le Journal, ou « Tout ce qui la concerne ». Rubrique
**Sauvegarde et restauration**, carte **Ouvrir un export chiffré**. Le **Journal** y conduit, sous **Exporter en CSV…**. Sans Espace de
travail ouvert, le même bouton est à l’accueil, sous « Autres façons de commencer ».

1. **Choisir le fichier…**, puis saisissez le **mot de passe de l’export** et choisissez **Ouvrir**. La fenêtre dit ce que le fichier
   contient ; rien n’est écrit.
2. **Enregistrer en clair…** écrit une copie là où vous le choisissez : `.json` pour les données, `.csv` pour le Journal, `.html` pour une
   personne. Toute personne qui obtient cette copie peut la lire.

La copie est refusée dans le dossier d’un Espace de travail, sur l’export lui-même et sous un nom de fichier chiffré. Un export du Journal
enregistré sous `.csv` par une version antérieure s’ouvre de la même façon. Une sauvegarde (`.posbackup`) ou une archive de projet
(`.posdossier`) est refusée : le message dit quel bouton l’ouvre.

### Exporter une archive du projet (à lire)

Pour remettre à un auditeur ou à un tiers tout ce que contient **un** projet : ses documents et **toutes leurs
versions** avec leur pièce (y compris celles rangées dans le dossier partagé de l’entreprise), les **pièces jointes des
cartes et des réunions**, les visas, le journal du projet et un index lisible sans Project OS. Menu **Sauvegarde et
restauration**, carte **Exporter une archive du projet (à lire)**, sous « Exporter les données ». Raccourci : dans la fiche du
projet, près de « Clôturer », **Exporter une archive du projet (à lire)…** ouvre la même fenêtre, projet déjà choisi.

1. Choisissez le projet dans la liste (les projets à la corbeille n’y sont pas ; un projet prêté ou donné peut être
   exporté, l’index le dit).
2. **Forme de l’archive** :
   - **Archive chiffrée par un mot de passe (recommandé, choisi au départ)** : saisissez le **mot de passe de l’archive**
     et confirmez-le (12 caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés), puis **Exporter l’archive…**. Le fichier `.posdossier` est illisible sans
     ce mot de passe : aucune récupération possible. Le mot de passe n’est jamais gardé.
   - **Archive en clair, lisible sans Project OS** : **Exporter l’archive en clair…**, puis lisez l’avertissement
     « Toute personne qui obtient le fichier lit toute l’archive, documents compris. » et confirmez par **Exporter en
     clair** (**Annuler** n’écrit rien). Le fichier est une archive `.zip` ordinaire ; un nom en `.posdossier`,
     `.posexport` ou `.posbackup` est refusé pour une archive en clair.
3. Choisissez l’emplacement (nom proposé : `AAAAMMJJ-<projet>-dossier`). La barre de progression dit les étapes
   « Données du projet », « Pièces des documents », « Journal » et « Index » ; **Annuler** arrête l’écriture entre deux
   pièces et ne laisse aucun fichier partiel. Le résultat donne les nombres de documents, versions, pièces, visas et
   événements, et dit les pièces introuvables ou différentes.

L’archive est **nominative** : elle nomme les personnes du projet et contient les pièces. Le Journal de l’Espace de travail note
« Export d’une archive de projet » ; pour une archive en clair, il ne dit pas où le fichier a été rangé. Rien n’est écrit
dans l’historique du projet.

**Lecture par un tiers.** Sous Windows, clic droit sur l’archive en clair, « Extraire tout », puis ouvrez
`index.html` dans un navigateur, sans connexion : projet, éléments par type (actions, risques, décisions…) avec leurs
champs, réunions avec leur ordre du jour, leurs notes et leur compte rendu publié, documents avec leur dossier, versions avec leur
auteur et leur empreinte, état de chaque pièce, lignes de visa, lien « Ouvrir la pièce », lien vers `journal.csv` (à ouvrir dans un tableur). Pour
vérifier une pièce, comparez son empreinte avec celle de l’index. Une archive
chiffrée se lit dans Project OS, sur n’importe quel poste : voir « Ouvrir et vérifier une archive de projet » ci-dessous ; à une
personne qui n’a pas Project OS, remettez la forme en clair. Les pièces sont copiées telles qu’enregistrées : une pièce HTML, SVG ou un programme s’ouvre comme un
fichier ordinaire, hors de l’index, avec le logiciel du poste du tiers.

**Ce qui n’est pas dans l’archive** (l’index le compte, section « Ce qui n’est pas dans cette archive ») : le son des
réunions, les transcriptions, les brouillons de compte rendu qui reprennent du texte parlé, la messagerie du projet, les
modèles de documents (seul leur nom est cité), les liens vers d’autres projets, le **lien d’accès d’une réunion** (il
peut porter un code) et toutes les données propres à ce PC (par exemple vos rappels, les canaux de discussion ou vos notes privées),
chacune nommée avec son nombre. Un schéma est copié, mais il s’ouvre seulement avec Project OS. Les commentaires, les cases à cocher et
les liens entre éléments sont dans `dossier.json`, pas dans l’index. La liste des intervenants du texte parlé, gardée avec le
compte rendu pour l’export anonymisé et jamais affichée, n’y est pas non plus (elle n’est pas comptée). Les pièces jointes des cartes et des réunions sont
copiées, rangées dans `cartes/` et `reunions/`, avec leur empreinte et leur état, comme les versions.

**Pièce en panne.** Une pièce introuvable, d’une autre taille, illisible ou remplacée par un lien n’est pas copiée ;
l’export se fait quand même et l’index la cite dans « Pièces manquantes ou différentes ». Une pièce de même taille mais
d’un autre contenu est copiée et marquée « autre contenu que la version enregistrée, ne vaut pas preuve ».
Si une pièce change ou devient illisible pendant sa propre copie (dossier partagé coupé à cet instant), l’export
s’arrête sans rien laisser et le message nomme la pièce : recommencez.

Si l’application s’arrête brutalement pendant l’écriture d’une archive en clair, un fichier temporaire en clair dont
le nom finit par « .project-os-tmp » peut rester dans le dossier choisi : supprimez-le. 

### Ouvrir et vérifier une archive de projet

Pour lire une archive reçue (`.posdossier` chiffré ou `.zip` en clair) et vérifier qu’aucune pièce n’a changé depuis
l’export. Menu **Sauvegarde et restauration**, carte **Ouvrir une archive de projet**, bouton **Ouvrir une archive
de projet…**. La fenêtre ne lit ni n’écrit rien dans l’Espace de travail. Sur un poste sans Espace de travail ouvert, le même bouton est à
l’accueil, sous « Autres façons de commencer ».

1. **Choisir le fichier de l’archive…** ; pour un `.posdossier`, saisissez le **mot de passe de l’archive**. Un mot de passe
   faux est refusé, un fichier abîmé est dit abîmé, et rien n’est écrit.
2. **Que faire de l’archive ?**
   - **L’extraire dans un dossier (recommandé)** : donnez le nom d’un dossier nouveau (ou vide) ; vous y trouvez
     `index.html`, `LISEZMOI.txt`, `journal.csv`, `dossier.json` et les pièces. Ouvrez `index.html` dans un navigateur :
     la fenêtre en donne le chemin.
   - **Enregistrer l’archive déchiffrée (.zip)** (archive chiffrée seulement) : la même qu’une archive exportée en
     clair.
   - **Le vérifier seulement, sans copie.**
   La copie est **en clair** : toute personne qui l’obtient lit l’archive. Elle est refusée dans le dossier d’un Espace de travail
   Project OS (ouvert ou non), et un lien n’est jamais suivi.
3. **Ouvrir et vérifier…** : chaque pièce est contrôlée contre l’empreinte enregistrée dans l’archive. Le résultat dit,
   par exemple, « 12 pièces conformes, 1 altérée, 0 manquante » et nomme les pièces à vérifier : **altérée** (contenu
   différent de celui exporté) ou **manquante** (absente de l’archive). Les pièces déjà absentes à l’export sont
   rappelées (l’index les nomme) ; un fichier inattendu dans l’archive est compté, jamais extrait.

**Annuler** (barre de progression) arrête la lecture sans rien laisser. Examiner ou restaurer un `.posdossier` comme
une sauvegarde est refusé : le message dit que c’est l’archive d’un projet. Avant toute lecture, la taille est
contrôlée : une archive qui se déclare démesurée, ou qui ne tient pas dans la place libre, est refusée sans rien écrire ;
une pièce d’une autre taille que celle de l’export est dite altérée sans être extraite. Une pièce altérée de même taille
est extraite à côté des autres, sans marque dans le dossier extrait : seul le résultat de la fenêtre la nomme. Limite :
l’empreinte prouve qu’une pièce
n’a pas changé depuis l’export, pas qui a exporté l’archive (`dossier.json` n’est pas signé) ; l’index et le journal
eux-mêmes ne sont pas couverts par une empreinte.

## Durées de conservation des projets clos

**Paramètres**, groupe **Avancé**, rubrique **Durées de conservation** : combien d’années garder un projet après sa clôture ou
son archivage. **Au départ, aucune durée n’est choisie : rien n’est signalé, rien n’est effacé.** Project OS n’en conseille
aucune ; votre délégué à la protection des données ou le service des archives peut vous la donner.

**Choisir une durée.** **Choisir une durée…** demande un nombre d’années (une au moins) et montre aussitôt les projets clos
qui la dépassent **aujourd’hui**. Une fois la durée enregistrée, Project OS **signale** ces projets dans « Mon travail » ; il
n’efface rien tout seul.

**Activer l’effacement.** **Activer l’effacement à l’échéance…** est un second geste, avec le même aperçu. Chaque projet
dépassé est alors annoncé par un bandeau **30 jours** à l’avance, puis rappelé **7 jours** avant. Le dernier rappel doit avoir
été affiché devant vous : une application fermée ou réduite n’efface rien. Raccourcir la durée fait repartir les 30 jours.

**Devant un effacement annoncé**, trois gestes dans le tableau **Vos projets clos** :

- **Ouvrir pour exporter** : la fiche du projet permet d’en exporter une archive
  ([voir plus haut](#exporter-une-archive-du-projet-à-lire)) ;
- **Geler…** : un motif est obligatoire (contentieux, versement aux archives) ; le projet n’est plus ni annoncé ni effacé tant
  que vous ne choisissez pas **Dégeler**, et ne s’efface pas non plus à la main. Le gel ne vaut que sur cet ordinateur : un projet
  partagé peut encore être effacé chez tout le monde par un responsable. Faites d’abord arrêter le partage ;
- **Effacer maintenant…** : proposé pour un projet dont la durée est dépassée ; il faut taper son nom.

**Ce qui part.** Le projet, ses éléments, réunions, enregistrements, documents et fichiers, et la fiche d’une personne qui
n’est plus citée nulle part ailleurs. **Ce qui n’est jamais touché** : un projet en cours ou rouvert, un projet gelé, un projet
prêté, donné ou rendu, un projet partagé avec votre équipe (arrêtez d’abord le partage), et le texte d’un autre projet qui cite la personne. Le Journal garde la date, l’auteur et la nature de ses
lignes, sans leur contenu.

**La copie de sécurité.** Juste avant chaque effacement, une copie chiffrée de l’Espace de travail est écrite dans son dossier
`files/backup/auto`, gardée 30 jours, puis retirée à l’utilisation suivante. Elle figure dans **Sauvegardes automatiques**. Si elle ne peut pas être faite, rien n’est effacé et un bandeau dit
pourquoi. Elle demande un coffre à mots de passe.

**Les autres sauvegardes** ne sont jamais modifiées : elles gardent les projets effacés. La rubrique vous prévient quand vos
sauvegardes programmées sont gardées plus longtemps que la durée choisie. Une sauvegarde restaurée applique de nouveau la
durée, avec un délai de 30 jours entier. Le son et les transcriptions ont leur propre durée ([chapitre 9](09-reunions-enregistrements.md)).
