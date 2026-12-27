# Fiche d'identité d'un dossier de projet (`projet-project-os.json`)

Décision D-485 (réponses du propriétaire du 22/12/2026 ; étude « Espace de travail et projets », forme 1).
Code : `src/core/contracts/project-folder.ts` (format, états, phrases), `src/backend/modules/projectfolder/` (accès au dossier).

État : **documents, pièces jointes et comptes rendus validés construits, avec leur écran** (carte « Dossier du projet » de la Fiche
projet), ainsi que la copie complète du projet et les anciennes versions des documents (`CLE_ET_COPIE_DU_PROJET.md`).

## À quoi elle sert

Un projet peut avoir son propre dossier, où la personne veut. La fiche, posée à la racine de ce dossier, dit à quel projet il
appartient. Elle permet de reconnaître le dossier après un déplacement ou un renommage, et de refuser celui d'un autre projet.

```
<dossier choisi>/
  projet-project-os.json      la fiche
  Documents/                  documents du projet, lisibles ; à côté d'un schéma « .posschema », son dessin « .svg »
  Comptes rendus/             comptes rendus validés, lisibles
  Pièces jointes/             pièces des cartes et des réunions, lisibles, sous le nom de l'élément ou de la réunion
  .project-os/                réservé à l'application
```

Le dossier peut déjà contenir des fichiers, et même un sous-dossier du même nom. L'application n'écrit que la fiche et dans ces
quatre sous-dossiers. Elle ne remplace, ne déplace et n'efface jamais un fichier qu'elle n'a pas posé. Si un fichier ou un lien
porte le nom d'un des quatre sous-dossiers, le dossier est refusé.

`.project-os/` est réservé à la copie complète du projet, chiffrée et déposée toute seule (`CLE_ET_COPIE_DU_PROJET.md`), et aux anciennes versions, dans `versions/`.
Y passent aussi des fichiers provisoires (essai d'écriture, préparation de la fiche), retirés aussitôt.

## Format

```json
{
  "format": "project-os/project-folder",
  "formatVersion": 1,
  "folderId": "identifiant propre au dossier (UUID)",
  "projectId": "identifiant du projet (UUID)",
  "projectName": "nom du projet au jour où la fiche a été écrite",
  "workspaceId": "identifiant de l'Espace de travail qui s'en sert (UUID)",
  "createdAt": "date ISO, temps universel"
}
```

- Texte UTF-8 en clair, 16 Kio au plus. Ni nom de compte, ni nom d'ordinateur, ni chemin.
- Contrat strict : un champ en plus, en moins ou mal formé rend la fiche **illisible**. Elle n'est jamais réécrite d'office.
- `formatVersion` plus grand que celui connu : le dossier est refusé et la fiche n'est pas modifiée ; il faut mettre Project OS à
  jour. Tout changement de champ augmente ce numéro.
- **Projet partagé avec une équipe (D-538)** : `formatVersion` vaut 2, et un champ de plus, `teamId`, nomme l'équipe (UUID). Une fiche au format 1
  reste celle d'un projet tenu seul. Une version de Project OS d'avant refuse le format 2, sans y toucher.
- `projectName` sert à la personne qui ouvre la fiche. Il n'est jamais comparé, et ne suit pas un changement de nom du projet.
- La fiche s'écrit dans un fichier provisoire, puis se publie d'un seul coup et se relit. Une fiche déjà présente n'est remplacée
  que par la reprise d'un dossier (voir plus bas).

## Ce que garde l'Espace de travail

Table `project_folders` : le projet, l'identifiant du dossier, son chemin sur ce poste, la date du choix et celle du dernier
« Retrouver le dossier… ». Le chemin ne vaut que sur ce poste : il n'est ni dans la fiche, ni dans le fichier d'un projet, ni dans
un export, ni au Journal, ni dans une sauvegarde : un projet restauré est rangé dans l'Espace de travail.

Autres tables, toutes propres au poste : `project_folder_files` (fichiers suivis et leur nom dans le dossier), `project_folder_moves` et
`project_folder_move_files` (déplacement en cours), `project_folder_removals` (retraits à finir dans un dossier absent),
`project_folder_asides` (anciens fichiers mis de côté), `project_folder_minutes` (comptes rendus écrits et leur nom) et `project_folder_traces` (seule gardée par une sauvegarde : identifiant et nom
du dossier, fichiers pris ou non, sans chemin).

## Dossiers acceptés sur ce poste

Les réglages du poste (`settings.json`, `projectFolders`) gardent les dossiers que la personne a choisis, retrouvés ou acceptés ici : par
Espace de travail puis `folderId`, avec le chemin choisi et le chemin réel. Un dossier écrit dans la base et absent de cette liste, ou
inscrit avec un autre chemin, n'est **jamais contacté** : ni état, ni ouverture, ni sauvegarde, ni retrait, ni reprise d'un déplacement.
La raison : un Espace de travail reçu peut nommer un serveur inconnu et, sous Windows, le seul fait de le joindre lui donne de quoi
chercher le mot de passe du compte.

L'écran dit « Dossier à confirmer » et propose « Utiliser ce dossier » ou « Retrouver le dossier… ». « Reprendre sans le dossier… »
attend cet accord. Des réglages perdus demandent de nouveau l'accord pour chaque dossier ; aucun fichier n'est touché.

## Déplacement

1. Chaque fichier est copié dans le dossier sous un nom provisoire, relu, comparé à l'original par son empreinte, puis publié sous un
   nom libre. Un fichier déjà présent n'est jamais remplacé : le nouveau prend un autre nom.
2. Tant que tout n'est pas copié et contrôlé, le projet reste où il était. La bascule est une seule écriture dans la base.
3. Ensuite seulement, les originaux sont rangés dans `fichiers-mis-de-cote/` de l'Espace de travail (à l'aller), ou retirés du dossier
   (au retour) si leur contenu n'a pas changé depuis.

Un arrêt, une coupure ou un disque plein laisse le déplacement en attente : il se reprend ou s'annule. Un document ouvert dans Word
est nommé, et rien ne commence. Au retour, un fichier modifié dans le dossier juste après la bascule est repris. S'il a changé des deux
côtés, il reste dans le dossier et l'écran le dit. Les anciennes versions restent dans l'Espace de travail ; le dossier en reçoit une copie chiffrée.

## Pièces jointes

Elles suivent les mêmes règles que les documents : copie contrôlée, bascule, retour, jamais de remplacement. Leur nom dit à quoi elles
appartiennent : « A-3 Choisir le lieu - plan.pdf ». Il ne suit pas un changement de titre.

- En réunion, seuls les gestes sur une pièce attendent le dossier. Notes, ordre du jour et journal s'enregistrent sans l'attendre, et
  une pièce garde alors son dernier état connu.
- Le contenu d'origine reste aussi dans l'Espace de travail, chiffré ([MAGASIN.md](MAGASIN.md)). La recherche, la conversion des diapositives et « Le
  recréer » s'en servent : dossier absent, le texte d'une pièce se cherche encore.
- La marque « venu d'Internet » (D-377) est posée sur chaque pièce, au déplacement comme à l'ajout. Les types refusés sur une carte le
  restent. Une pièce de réunion garde ses règles : tout type s'ajoute, l'application n'ouvre que ceux de sa liste.
- Une pièce modifiée dans le dossier ne devient pas une version : l'application la dit modifiée, comme dans l'Espace de travail.
- Retirée de l'application après une modification, une pièce reste dans le dossier, et l'écran le dit. Elle n'est plus suivie :
  l'effacement du projet ne la retirera pas. Une modification qui garde la même taille n'est pas annoncée.
- Une copie coupée est notée avant de commencer. Elle est retirée tout de suite, ou à la prochaine ouverture.
- Une extension de plus de onze lettres devient `.fichier` : coupée, elle pourrait être celle d'un programme.
- « Reprendre sans le dossier… » remet chaque pièce depuis son contenu d'origine, contrôlé. Une pièce perdue est nommée au Journal.

## Comptes rendus validés

Un fichier Word par version validée, nommé « R-4 Revue du 10 octobre - Compte rendu v1.docx ». Il est écrit après la validation. Une
correction validée ajoute un fichier ; l'ancien reste. Ceux validés avant le choix du dossier sont écrits au déplacement.

- **Rendu** : l'export Word simple existant, à l'octet près, sans modèle de document. Il ne dépend d'aucun logiciel ni réglage du poste,
  se refait à l'identique et s'ouvre partout. Le PDF demande un convertisseur, absent de certains postes.
- **Jamais dans le dossier** : brouillons, notes privées, son, transcriptions.
- **Dossier absent à la validation** : la validation se fait. La carte dit combien restent à écrire. L'application les écrit
  dès qu'un contrôle trouve le dossier revenu. Tant qu'il en reste, chaque contrôle refait l'essai d'écriture.
- **Fichier modifié, renommé ou effacé par la personne** : il n'est ni réécrit ni signalé, car le compte rendu fait foi dans
  l'application. « Retrouver le
  dossier… » à un autre emplacement réécrit ceux qui n'y sont sous aucun nom : ce peut être une copie plus ancienne.
  Au retour dans l'Espace de travail, un fichier modifié reste dans le dossier. À l'effacement définitif, il est retiré,
  sauf s'il a changé de nom.

## Dessins des schémas

Un schéma ou un tableau blanc est un fichier « .posschema », que seule l'application ouvre. Son dessin est donc écrit à côté, sous le
même nom, en SVG : un navigateur l'affiche (D-658).

- **Un dessin par document**, celui de la dernière version. Il est refait après chaque version, et disparaît avec le document
  effacé pour de bon, même modifié.
- **Reconnu à sa marque** : la dernière ligne du fichier porte l'identifiant du document et l'empreinte SHA-256 de ce qui la précède. Un SVG
  sans cette marque n'est jamais remplacé ni retiré.
- **Dessin modifié par la personne** : il est gardé, et le nouveau prend un nom libre, comme « Réseau (2).svg ». Effacé, il ne revient
  qu'à la version suivante.
- **Dossier absent** : les dessins attendent le prochain contrôle qui trouve le dossier revenu.
- **Projet tenu par plusieurs personnes** : seul l'ordinateur qui tient le dossier écrit les dessins.
- **Jamais écrits** : ceux d'un document archivé ou à la corbeille.

## Fichier introuvable

Un fichier renommé, déplacé ou effacé dans l'Explorateur est dit introuvable. Il n'est jamais recréé sans demande : « Retrouver le
fichier… » ou « Le recréer » depuis la dernière version.

## Sauvegarde, restauration, effacement

- La sauvegarde de l'Espace de travail prend les documents et les pièces jointes des dossiers de projet. Les comptes rendus sont dans la base. Un dossier absent est nommé, et la sauvegarde se fait.
  Si des fichiers changent pendant la prise, elle recommence, trois fois au plus. Ensuite, le projet est nommé comme non pris.
- La restauration range tout dans le nouvel Espace de travail, sans rien écrire dans un dossier de projet. L'écran nomme les fichiers
  absents et propose « Retrouver le dossier… ». Si le dossier et la sauvegarde diffèrent, celui du dossier sert et l'autre est gardé.
- L'effacement définitif du projet retire la fiche, `.project-os/` et les fichiers suivis. Les fichiers de la personne restent. Sans fiche, ou
  avec celle d'un autre, rien n'est retiré et la phrase demande à la personne de les effacer. Un dossier quitté par « Reprendre sans le
  dossier… » garde ses fichiers : la fenêtre d'effacement le dit.

## États d'un projet

| État | Quand |
| --- | --- |
| Rangé dans l'Espace de travail | le projet n'a pas de dossier propre |
| Dossier joignable | le dossier répond, sa fiche est la bonne, on peut y écrire |
| Dossier à confirmer | le dossier est écrit dans l'Espace de travail, mais n'a jamais été choisi ni accepté sur ce poste |
| Dossier en lecture seule | même chose, mais on ne peut pas y écrire (droits, disque plein, `.project-os` occupé) |
| Dossier injoignable | lecteur ou serveur absent ou muet, accès refusé, fiche illisible ou d'une version plus récente, lien à la place d'un sous-dossier |
| Dossier introuvable | l'emplacement répond, mais le dossier ou sa fiche n'y est plus |
| Dossier d'un autre projet | la fiche est celle d'un autre projet, ou le dossier a été repris par un autre Espace de travail |

Le contrôle attend cinq secondes au plus sans nouvelle de l'emplacement. Un emplacement muet n'est essayé de nouveau que toutes les cinq
secondes ; l'ouverture de l'Espace de travail et les autres projets n'attendent pas. Les hypothèses sur les dossiers partagés, et ce qui a
été mesuré sur un partage Windows de GitHub, sont réunis dans `src/backend/shared/rules.ts` ; **un vrai serveur d'entreprise reste à essayer**. L'essai d'écriture
n'a lieu qu'à l'ouverture, avant un geste qui écrit, et sur « Réessayer ».

## Choisir, retrouver, reprendre

- **Refusés** : dossier du système ou trop large (D-425, D-461) ; dans l'Espace de travail, ou qui le contient ; qui recoupe le
  dossier des documents commun (D-33) ou le dossier d'un autre projet ; qui porte déjà une fiche ; situé sous un dossier qui en porte
  une. Un dossier de serveur ou synchronisé est signalé, jamais refusé.
- **« Retrouver le dossier… »**, même `folderId` et même Espace de travail : seul le chemin connu change, rien n'est écrit dans le dossier.
- **Reprise** (hors équipe) : quand l'Espace de travail ne connaît pas (ou plus) le dossier, par exemple après une restauration, la fiche est
  réécrite avec un **nouveau** `folderId`. Un dossier ne sert ainsi qu'à un Espace de travail à la fois : le précédent voit
  « Dossier repris ailleurs ». Si la fiche nomme un autre Espace de travail, ou un autre dossier du même projet, ses copies sont d'abord
  ouvertes et comparées à ce qui est ici.
- **« Ouvrir le projet d'un dossier… »** : reprise d'un projet, connu ici ou non, à partir de ses copies (`CLE_ET_COPIE_DU_PROJET.md`). La
  fiche passe à cet Espace de travail avec le **même** `folderId` : la clé et les copies restent lisibles.
- **« Reprendre sans le dossier… »** : le dossier ne reviendra pas. Le projet repart dans l'Espace de travail, avec la dernière version
  enregistrée de chaque document. Refusé tant que le dossier répond. S'il revient, « Retrouver le dossier… » le rattache.
- **Projet clôturé ou rendu** : seuls « Retrouver le dossier… », « Remettre la fiche », « Utiliser ce dossier » et la fin d'un déplacement
  commencé restent permis. Les autres gestes sont refusés par la partie locale, pas seulement cachés.
- **« Remettre la fiche »** : si la fiche a été effacée ou renommée, elle est réécrite avec le même `folderId`.

## Dossier tenu à plusieurs (D-538)

Tous les ordinateurs d'une équipe qui ont ce projet partagé acceptent une fiche qui nomme cette équipe, quel que soit `workspaceId`. Celui que
`workspaceId` nomme **tient** le dossier : il y dépose la copie chiffrée du projet et y range ce que personne n'a rangé.

- **La fiche passe au format 2** quand les fichiers d'un projet partagé sont tous rangés dans le dossier choisi, ou au premier passage de l'ordinateur qui
  la tient si le partage vient après. D'ici là, un collègue est prévenu : annuler le rangement ne lui retire donc rien.
- **« Retrouver le dossier… »** chez un collègue rattache les fichiers sans rien écrire. **« Prendre le relais… »** écrit une fiche neuve, avec un nouveau
  `folderId` : l'ancien ordinateur voit qu'il n'y dépose plus rien, et garde l'usage du dossier.
- **« Ramener dans l'Espace de travail »** ne retire rien du dossier. L'effacement du projet par toute l'équipe le vide, depuis l'ordinateur qui le tient.
- **Partage arrêté** : les autres lisent que le projet n'est plus partagé avec eux, et peuvent « Reprendre sans le dossier… ». La fiche garde son format.
  Tant qu'elle nomme l'équipe, « Ramener » laisse le dossier entier et le dit. « Retrouver le dossier… » reconnaît ensuite ses fichiers, sans double.
- Un compte rendu s'écrit depuis l'ordinateur où il a été validé ; celui qui tient le dossier écrit les autres.
- Colonnes propres au poste, dans `project_folders` : `kept` (cet ordinateur tient le dossier) et `team` (équipe que nomme la fiche).

## Limites

- Un dossier de projet situé **sous** le dossier choisi, et inconnu de cet Espace de travail, n'est pas cherché.
- Deux copies du même dossier portent la même fiche : l'application se sert de celle dont elle connaît le chemin.
- Un Espace de travail copié à la main (sans Project OS) garde son identité : l'original et la copie se servent du même dossier.
- Un serveur coupé moins de deux secondes après un contrôle réussi peut figer l'application le temps de l'appel en cours (de 10 s à
  plus de 4 minutes, mesuré sur un partage Samba).
- Une modification du dossier jamais enregistrée comme version, avec un dossier des documents commun (D-33) : elle n'est pas dans la
  sauvegarde. Elle reste dans le dossier du projet.
- La fiche n'est pas signée : une personne qui peut écrire dans le dossier peut la modifier.
