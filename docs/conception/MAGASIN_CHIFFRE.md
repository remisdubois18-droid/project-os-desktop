# Les anciennes versions chiffrées : où, comment, et le passage

Page de choix du chantier `magasin-chiffre`, écrite le 23/12/2026, avant le code, acceptée le même jour par la coordination avec les
précisions reportées ici (D-500). Format des fichiers : [MAGASIN.md](../formats/MAGASIN.md). Elle applique
D-485 : les documents, les comptes rendus et les pièces jointes d'un projet se lisent sans Project OS ; ses anciennes versions et sa copie
complète sont chiffrées. Constats visés : FDP-03 et RCD-13.

Chaque point est marqué **[vérifié]** (mesure, essai ou lecture du code), **[hypothèse]** ou **[proposition]**.

## La réponse courte

**[proposition]**

1. Toutes les versions d'un document sont gardées **aux deux endroits**. L'Espace de travail sert tous les jours. Le dossier du projet en
   reçoit une copie, en arrière-plan. Les deux sont chiffrés.
2. L'Espace de travail range ce que l'application garde pour elle dans **un seul magasin chiffré**. Un même contenu y est une seule fois.
3. Les noms ne disent rien : ni titre, ni empreinte simple.
4. Un seul module lit et écrit le magasin, et une table dit à qui sert chaque contenu. L'aperçu, la
   comparaison et la recherche n'écrivent plus aucune copie en clair.
5. Le passage des fichiers existants se fait seul, en arrière-plan. Mesuré sur un disque rapide : **moins d'une minute pour 5 Go**, 61 Mo de place en plus au pire.

Les quatre points laissés ouverts ont reçu leur réponse : voir « Tranché ».

## Ce que les mesures montrent

**[vérifié]** Maquette hors du produit, le 23/12/2026 : Linux, 4 cœurs, disque rapide (environ 900 Mo/s), moteur d'Electron 44.13.3.
Chiffrement AES-256-GCM par blocs de 1 Mio, comme la copie d'un projet.

| Vitesse, sur un cœur | Par seconde |
|---|---|
| Calculer l'empreinte (le contrôle fait aujourd'hui) | 1 083 Mio |
| Chiffrer | 551 Mio |
| Déchiffrer, contrôler et calculer l'empreinte | 552 Mio |

**Aperçu et recherche**, avec les vrais lecteurs du produit, temps médian en millisecondes. « Mémoire » : le contenu est déchiffré sans être
écrit sur le disque.

| Fichier | Taille | Aperçu aujourd'hui | Aperçu chiffré, mémoire | Recherche aujourd'hui | Recherche chiffrée (calculé) |
|---|---|---|---|---|---|
| Word | 1 Mo | 15 | 17 | 17 | 18 |
| Word avec images | 9,5 Mo | 166 | 159 | 154 | 169 |
| Word avec images | 44 Mo | 433 | 507 | 444 | 518 |
| PowerPoint avec images | 44 Mo | 412 | 443 | 379 | 457 |
| Excel, 60 000 lignes | 3,6 Mo | 986 | 1 134 | 1 193 | 1 198 |
| PDF | 12 Mo | 1 157 | 1 156 (avec copie) | 1 135 | 1 142 |
| PDF | 47 Mo | 1 255 | 1 402 (avec copie) | 1 311 | 1 337 |

L'écart est de 150 ms au plus, sur les plus gros fichiers. Le texte rendu est identique dans tous les cas. Les PDF ont été mesurés sous
Node 22, avec un programme de lecture séparé ; l'application, elle, lit déjà les PDF depuis la mémoire (SAP-06). La recherche chiffrée est
calculée : temps d'aujourd'hui, plus l'écart de lecture mesuré à part.

**Passage de 4,89 Go**, 3 505 fichiers : 2 400 versions, 900 contenus joints, 60 modèles, 120 imports, 25 enregistrements.

| Mesure | Résultat |
|---|---|
| Durée | 40,7 s pour les derniers 4,43 Go, soit 109 Mo/s ; **environ 45 s pour le tout** (calculé) |
| Par fichier | 9 ms (médiane), 361 ms au plus |
| Place en plus, au pire | 61 Mo : le plus gros fichier |
| Attente la plus longue imposée au reste de l'application | 14 ms |
| Arrêts brutaux | cinq : après l'écriture, la relecture, le nommage, l'effacement, et un au hasard. Repris chaque fois, 3 505 contenus égaux à la fin |
| Contrôle à l'ouverture (présence et taille) | 62 ms pour 3 505 fichiers |
| Tout relire et contrôler | 254 Mo/s |

**[hypothèse]** Sur un poste plus lent, à 100 Mo/s : environ 3 min, calculé sur une lecture et une écriture de 5 Go et deux vidages sur le
disque par fichier. La relecture vient en partie de la mémoire du système : elle contrôle le chiffrement, pas chaque secteur du disque.

**Sécurité**, sur la maquette : un fichier avec un bit changé, coupé, échangé avec un autre, échangé avec son nom réécrit, ou lu avec une
autre clé est **refusé**. Le titre, le texte et l'empreinte simple ne se trouvent ni dans les fichiers ni dans leurs noms.

**Compresser ne sert à rien** : moins de 1 % gagné sur Word, Excel et PowerPoint, déjà compressés. Sans compression, la taille attendue est
connue, et le contrôle à l'ouverture reste rapide.

**Non mesuré** : Windows, un disque mécanique, un antivirus, un vrai serveur, l'écran de l'application assemblée.

## 1. Où vivent les anciennes versions

| | A. Dossier du projet seulement | B. Espace de travail seulement | **C. Les deux** |
|---|---|---|---|
| Dossier absent : relire, comparer | impossible | possible | **possible** |
| Dossier absent : « Le recréer » | les anciennes versions sont perdues | possible, sans les remettre au dossier | **possible, les versions y sont remises** |
| Serveur perdu | historique perdu, sauf sauvegarde | rien n'est perdu | **rien n'est perdu** |
| Projet repris sur un autre poste | complet | **sans ses anciennes versions** | **complet** |
| Enregistrer une version | attend le serveur | immédiat | **immédiat, le dossier suit** |
| Place | une fois | une fois | une fois par endroit |

**[proposition]** C. La base et l'Espace de travail font foi. Le dossier reçoit chaque version comme il reçoit déjà la copie du projet
(D-498) : en arrière-plan, relue après écriture, reprise après une coupure.

- **Dans le dossier** : `.project-os/versions/<nom>.project-os`, genre `version` déjà prévu par le format, avec **la clé du projet**. Aucune
  autre clé n'est créée pour un projet.
- **La version en cours est déposée aussi.** Word a pu modifier le fichier de travail : lui seul ne prouve rien.
- **Les pièces jointes ne sont pas déposées** : elles sont déjà lisibles dans le dossier.
- **Reprise sur un autre poste** : la copie du projet donne la liste des versions et leurs empreintes. Chaque fichier est retrouvé par son
  nom calculé, contrôlé, puis rangé dans l'Espace de travail du nouveau poste. Une version pas encore déposée est dite manquante.
- **Effacement** : un document effacé définitivement emporte ses versions dans le dossier ; un projet effacé ou ramené dans l'Espace de
  travail, toutes les siennes. Dossier absent : le retrait est noté et fait à son retour, comme pour les pièces jointes. Le nettoyage de
  `.project-os` ne connaît aujourd'hui que les clés et les copies **[vérifié]** : il doit apprendre ces fichiers.
- **Lenteur** : sur un partage à 10 ms, un fichier prend 1,3 s (mesure de [DOSSIER_RESEAU_ESSAIS.md](DOSSIER_RESEAU_ESSAIS.md)). Un projet de
  100 versions met donc environ 2 min la première fois, sans gêner le travail.
- **Prix à payer** : la consigne dit « gardées une fois ». Ici, c'est une fois **par endroit**. Le dossier grossit de la taille de l'historique.

## 2. Ce qui est chiffré dans l'Espace de travail

**[proposition]** Tout ce que l'application garde pour elle et ne modifie plus :

| Contenu | Aujourd'hui | Ensuite |
|---|---|---|
| Versions et originaux des documents, avec ou sans dossier de projet (sauf dossier commun, ci-dessous) | en clair, titre dans le nom | chiffré |
| Contenus d'origine des pièces jointes (`files/.contents`) | en clair, empreinte simple pour nom | chiffré |
| Versions des modèles de documents | en clair | chiffré |
| Fichiers importés | en clair | chiffré |
| Son des réunions | en clair | chiffré, y compris pendant l'enregistrement, morceau par morceau |

**La clé** : 32 octets tirés au sort, gardés dans la base, elle-même chiffrée. Changer le mot de passe, renouveler la clé de la base ou refaire
la clé de secours ne touche donc à aucun fichier. Elle voyage dans les sauvegardes complètes. Elle ne doit sortir ni dans un export ni
dans la copie d'un projet : la liste des lignes secrètes (`isSecretRow`) la recevra, avec un essai.

**Limites** :

- Base perdue, magasin illisible. Les recours sont la sauvegarde et, pour un projet avec dossier, sa copie déposée.
- **Espace de travail sans mot de passe** : la base est en clair, la clé s'y lit donc aussi. Ses fichiers ne sont protégés que par les droits
  du dossier. Le guide le dira.

**Ce qui reste en clair, et pourquoi** :

| Contenu | Raison |
|---|---|
| Documents en cours | Word doit les ouvrir |
| Pièces jointes et fichiers de réunion d'un projet **sans** dossier | Règle de D-485 : la documentation se lit sans Project OS là où elle est rangée |
| Versions et modèles rangés dans le **dossier commun des documents** (D-33) | Un projet prêté par fichier y fait lire ses versions à l'autre poste, qui n'a pas la clé : voir « Tranché » |
| Extensions | Du code, pas des données de projet |
| Fichiers d'échange des connecteurs | Lus par un autre logiciel |
| `fichiers-mis-de-cote/` | Fait pour que la personne y récupère ses fichiers, puis le vide |

FDP-03 n'est donc **pas entièrement fermé** : ces fichiers restent protégés par la seule session Windows et le chiffrement du disque.

## 3. Le nom des fichiers

**[proposition]** `files/.contents/<64 signes>.project-os` : le dossier d'aujourd'hui et ses protections restent. Le nom est une empreinte calculée avec une clé, à partir de l'empreinte du contenu.
Elle vient de la clé du magasin dans l'Espace de travail, de celle du projet dans son dossier. Dans l'Espace de travail, le nom est aussi scellé
dans le fichier : un fichier échangé est refusé dès le premier bloc.

- Un même contenu dans deux projets est une seule fois dans l'Espace de travail.
- **Clé de projet renouvelée** : les versions déjà déposées gardent leur nom. Elles sont cherchées avec la clé du moment, puis avec les
  anciennes, que le fichier de clé conserve. Le format de D-492 ne change pas.
- Dans le dossier, un échange est vu à la fin de la lecture : le contenu est comparé à son empreinte avant d'être rendu.
- **Ce qui se devine encore** : le nombre de fichiers, leur taille exacte et leur date.
- `fichiers-verifies.json`, dans les réglages du poste, gardait l'empreinte simple de chaque contenu. Il garde maintenant une marque calculée
  avec une clé (demande 2).

## 4. Lire à travers le chiffrement

**[proposition]** Un module neuf, seul à connaître le magasin. Il offre : ranger, lire tout ou partie, contrôler, prêter une copie, retirer.

- **Les lignes des versions ne changent pas.** Le chemin inscrit reste le nom de la version pour l'application ; la place réelle se calcule
  depuis l'empreinte.
- **Une table neuve : à qui sert chaque contenu** (empreinte, usage, propriétaire). **[vérifié]** Elle est nécessaire :
  - l'empreinte d'un original importé n'est que dans un événement de l'historique : un nettoyage qui regarde les colonnes le croirait
    inutile et le perdrait ;
  - l'effacement garde aujourd'hui un contenu dès qu'une colonne cite son empreinte, or la fiche d'un son supprimé la cite encore : ce son
    ne partirait jamais.
- **La table est tenue par la base elle-même** : un déclencheur sur chaque table qui cite un contenu. Aucune écriture ne peut l'oublier.
- **Avant tout retrait, deux contrôles** : cette table, puis toutes les colonnes d'empreinte de la base. En cas de désaccord, le contenu est
  gardé et montré. Seul le son supprimé suit une règle écrite. Un essai compare la table et les colonnes sur un Espace de travail complet.
- **Un contenu que la base ne cite pas est gardé et montré**, jamais retiré seul à l'ouverture. C'est le cas après un retour à une sauvegarde
  plus ancienne : le magasin contient alors des versions plus récentes que la base.
- **Branchement** : la deuxième demande de `partage-coupe` fait passer les accès des documents par un seul fichier (`fs.ts`, dans
  `src/backend/util/`). Présence, taille et liste s'y posent. **Le contenu, non** : cette vue rend un vrai fichier ouvert, donc en clair
  sur le disque. Les lecteurs recevront les octets du module. **[vérifié]** Sur la maquette, Word, Excel et PowerPoint se lisent ainsi en
  remplaçant la seule ouverture de l'archive ZIP.
- **Lecture par morceaux** : un lecteur Word ne lit que les parties utiles du fichier. Chaque bloc est contrôlé avant d'être rendu.

| Usage | Comment |
|---|---|
| Aperçu, comparaison, recherche dans les pièces | en mémoire, sans copie sur le disque, 50 Mo au plus comme aujourd'hui |
| Conversion, formats lus par un autre programme, transcription | copie prêtée, voir le point 5 |
| Écouter une réunion | par morceaux |
| « Fichiers à vérifier » (D-372) | présence et taille à l'ouverture, contenu ensuite. Un fichier refusé y paraît comme un fichier modifié aujourd'hui, et se remplace par un fichier de même empreinte |
| Sauvegarde | lit par le module et garde les contenus en clair **dans** son archive chiffrée. Le format 2 ne change pas, et un contenu identique reste écrit une fois. Elle prend déjà les dossiers des projets : `.project-os/versions` n'y entre pas, ce serait le magasin une seconde fois |

**Modules voisins à modifier, chaque fil prévenu avant** **[vérifié]** :

| Module | Pourquoi |
|---|---|
| Sauvegarde | Lecture des fichiers et restauration |
| Corbeille et effacement définitif | Retirent un contenu par son chemin |
| Dossier du projet | Reprend, prête et sauvegarde les contenus d'origine |
| Copie du projet | Dépôt des versions, nettoyage de `.project-os` |
| Publication d'une méthode, prêt d'un projet, diagnostic du dossier commun | Cherchent un fichier à son chemin : ils le diraient introuvable |

**Contrôle** : `lint:boundaries` refuse le nom du magasin hors du module. Un essai de garde fait tourner l'application avec un magasin dont
tout accès direct échoue.

## 5. La copie en clair le temps d'un geste

**[vérifié]** Aujourd'hui, la recherche écrit une copie en clair de chaque pièce dans le dossier temporaire. Une trentaine d'endroits du code
font de même, et la plupart ne sont pas nettoyés après un arrêt brutal. Le point 4 supprime les plus fréquentes.

**[proposition]** Pour les autres, des dossiers privés sur le disque du poste, jamais dans l'Espace de travail (il peut être synchronisé). Le
code en crée un par geste, par une seule fonction (`temporaryFolder`) : le nom porte le numéro du processus, et le lancement suivant retire ceux d'un processus disparu.
Les originaux de pièces jointes prêtés aujourd'hui depuis `.passage`, dans l'Espace de travail, y passent aussi. Les copies en transit vers un
partage restent dans `.passage`, vidé à l'ouverture suivante.

| Geste | Durée de la copie |
|---|---|
| Conversion ou lecture par un autre programme | celle du geste |
| Transcription | celle de la transcription |
| Ancienne version, ou document figé, ouvert dans Word | jusqu'à la fermeture de l'Espace de travail |

- **Qui efface** : la fin du geste ; sinon la fermeture ou le verrouillage ; sinon le **lancement suivant**, avant toute ouverture, grâce à une
  marque de processus déjà employée pour les aperçus (FDP-05).
- **Fichier tenu par Word** : Windows refuse l'effacement. Il est repris au lancement suivant.
- **Une ancienne version ouverte** est une copie en lecture seule. La modifier ne change pas l'historique.

**Limites, à écrire dans le guide** : pendant ce temps, un antivirus peut lire la copie, et l'indexation de Windows aussi. Word garde ses
propres fichiers provisoires et sa liste de fichiers récents. Effacer ne nettoie pas le disque : des traces peuvent rester, surtout sur un SSD.
C'est aussi vrai des **anciens fichiers en clair** retirés par le passage. Seul le chiffrement du disque (BitLocker) couvre ce cas.

## 6. La version en cours

**[proposition]** Ses deux exemplaires restent. Celui que Word modifie reste en clair, à sa place. Celui qui fait preuve est chiffré comme les
autres versions. Les réunir ferait dépendre la preuve d'un fichier que n'importe quel logiciel peut changer.

## 7. Le passage des fichiers existants

**[proposition]** Il commence seul après l'ouverture et n'empêche pas de travailler. Pour chaque fichier cité par la base :

1. l'écrire chiffré sous un nom provisoire, puis le vider sur le disque ;
2. le relire, le déchiffrer, et comparer à **l'empreinte inscrite dans la base** ;
3. relire la ligne de la base, pour ne pas ranger un contenu effacé entre-temps, puis lui donner son nom ;
4. seulement alors, retirer l'ancien.

- **Arrêt à n'importe quel moment** : aucune liste d'avancement à tenir. Une version est cherchée dans le magasin, sinon à son ancienne place.
- **Fichier abîmé ou manquant** : laissé tel quel, et montré dans « Fichiers à vérifier ».
- **Fichier que la base ne cite pas** : le passage n'y touche pas. Un fichier sans propriétaire reste donc en clair, jusqu'à ce qu'il soit mis de
  côté puis vidé, ou supprimé par la personne.
- **Dossier commun des documents** : rien n'y est déplacé ni retiré. Les copies restées dans l'Espace de travail après ce choix sont
  citées : elles sont chiffrées comme les autres (écart avec la première rédaction, qui les laissait en clair).
- **Empreinte absente** (possible pour un ancien import) : le fichier reste en clair, à sa place. Toute version de document a la sienne.
- **Place** : celle du plus gros fichier.
- **Version plus ancienne de l'application** : elle refuse l'Espace de travail, par le numéro de la base, sans rien toucher.
- **Retour en arrière** : la copie de sécurité faite avant un changement de structure de la base contient les fichiers, sauf ceux du
  dossier commun. La demande qui porte le passage aura donc un tel changement. **Cette copie prend la taille de
  l'Espace de travail.** Ce n'est pas nouveau, mais « sans doubler la place » ne vaut que pour le passage lui-même.
- **Sauvegardes, anciennes ou neuves** : la restauration pose les contenus à leur ancienne place, en clair, comme avant. L'application les lit
  ainsi. Le passage les chiffre à l'ouverture qui suit.

## Tranché

Réponses de la coordination, le 23/12/2026, réversibles :

1. **Les deux endroits**, chiffrés, une fois par endroit (C du point 1).
2. **Dossier commun des documents (D-33)** : rien ne change. Le prêt d'un projet entre postes marche comme avant. Le guide dira que les
   versions y restent lisibles par qui a accès au dossier. Un projet qui reçoit son propre dossier sort de ce cas.
3. **Son et fichiers importés** : dans ce chantier, en dernière demande.
4. **Fichiers en clair que la base ne cite pas** : montrés seulement.

La mesure sous Windows se fait une seule fois, avec la recette d'avant la remise.

## Étape 2, en quatre demandes

La première peut être coupée en deux : le magasin et les contenus d'origine des pièces jointes d'abord, les documents ensuite. Le branchement
attend l'arrivée dans `main` de la deuxième demande de `partage-coupe`.

**État** : les quatre demandes sont écrites. La première couvre le module, la clé, le format, la table, l'effacement, la sauvegarde,
les contenus joints, les versions, les modèles et les fichiers d'origine des documents. La deuxième couvre le passage des fichiers déjà
là, les fichiers que rien ne cite, `fichiers-verifies.json` et les dossiers temporaires. La troisième couvre le dossier du projet : voir « Les anciennes versions » dans
[CLE_ET_COPIE_DU_PROJET.md](../formats/CLE_ET_COPIE_DU_PROJET.md). La quatrième couvre le son, pendant l'enregistrement compris, et les fichiers
importés. Limites :

- Un fichier posé par une restauration est en clair jusqu'au passage qui suit l'ouverture. Si un dossier commun est réglé, il se lit dans l'Espace de travail,
  mais ni l'ouverture ni la liste des fichiers à vérifier ne le contrôle avant ce passage.
- Une copie abîmée du magasin passe avant un fichier d'avant resté en clair, jusqu'au passage, qui la refait.
- Un fichier de version que rien ne cite, resté en clair, n'est pas montré quand un dossier commun est réglé.
- Un contenu chiffré que la base ne cite plus n'entre pas dans une sauvegarde : son empreinte n'est plus connue. Il est montré à la page Sauvegarde.
- Coupure de courant pendant le passage, sur une clé en FAT32 ou exFAT : le nom du fichier chiffré est vidé sur le disque avant le retrait du
  clair ; si Windows refuse ce vidage, le clair reste jusqu'au passage suivant. Raisonné, jamais essayé.
- Un dossier temporaire laissé par une version d'avant ne porte pas de numéro de processus : il n'est pas retiré.
- La première ouverture après cette mise à jour relit tous les fichiers une fois, puis les nouveaux fichiers chiffrés à l'ouverture d'après.
- Un original abîmé est nommé à la fin d'une sauvegarde faite à la main. Une sauvegarde programmée n'en note que le nombre, au Journal.
- Un projet donné à un autre poste par fichier garde ses versions sur le poste de départ : l'autre poste ne les lit que dans un dossier commun.
- Dossier commun abandonné : les versions rapatriées reviennent en clair dans l'Espace de travail, jusqu'au passage de l'ouverture suivante.
- Un lien posé à la place d'un contenu chiffré est dit « absent ».
- Une copie prêtée demande de la place sur le disque du dossier temporaire, autant que le fichier. Choisir un dossier commun les prête toutes
  à la fois : il y faut la taille des anciennes versions, le temps du changement.
- Un son en cours, resté en clair d'une version d'avant, l'est jusqu'à ce que la personne le garde ou le supprime.
- Le son du micro est écrit deux fois à l'arrêt : il faut sur le disque la place d'un second exemplaire, le temps du rangement.
- **La clé du magasin ne change jamais**, même avec un nouveau mot de passe ou une clé de la base renouvelée. Une vieille sauvegarde et son
  mot de passe la donnent : avec un accès au dossier de l'Espace de travail, elle ouvre encore tous les fichiers gardés, neufs compris.

| Demande | Contenu | L'application après |
|---|---|---|
| 1 | Module, clé, format, table des contenus. Effacement définitif. Versions, originaux, modèles et contenus joints y sont écrits et lus ; l'ancien rangement se lit encore. Dossier privé des copies prêtées. Sauvegarde et restauration. Refus par une version plus ancienne | toute nouvelle version est chiffrée |
| 2 | Passage des fichiers existants, `fichiers-verifies.json`, anciens dossiers temporaires regroupés | plus aucune version citée en clair, sauf dossier commun et fichiers que la base ne cite pas |
| 3 | Dépôt dans le dossier du projet, retrait, « Le recréer », lecture pour `reprise-projet` | un projet repris garde son historique |
| 4 | Son et fichiers importés | le reste du magasin est chiffré |

Les scripts de mesure sont gardés hors du dépôt, avec les livrables du chantier.
