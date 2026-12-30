# Sauvegarde de l'Espace de travail (`.posbackup`)

Décisions D-315, D-485 (question 6), D-497, D-501, D-1281, D-1282. Code : `src/core/backup/format.ts`, `src/backend/modules/backup/`. L'enveloppe chiffrée est
décrite dans [POSENC](POSENC.md) ; ce document décrit ce qu'elle contient.

## Contenu

Une archive ZIP standard qui reproduit le dossier de l'Espace de travail :

| Entrée | Rôle |
|---|---|
| `project-os-backup.json` | manifeste : version, date, espace, migrations, et la liste des éléments avec leur taille et leur empreinte SHA-256 ; écrit en dernier |
| `project-os-workspace.json`, `project-os-key.json` | manifeste et fichier de clé de l'espace, copiés tels quels |
| `project-os-dbkey.json` | clé de la base ; seulement dans une sauvegarde chiffrée |
| `workspace.sqlite` | instantané de la base, chiffré avec la clé de l'espace |
| `files/…` | documents, versions et pièces jointes |

Les documents et pièces jointes des dossiers de projet y sont rangés sous le chemin qu'ils auraient dans l'Espace de travail. La
base archivée ne contient aucun chemin de dossier de projet. Elle garde seulement le nom de l'ancien dossier, pour le proposer.

## Versions

- **Version 1** : chaque élément du manifeste a son entrée dans l'archive.
- **Version 2** (22/12/2026, constat FSE-10) : un contenu présent à plusieurs places de `files/` n'est écrit qu'une fois. Les autres
  places portent `sameAs`, le chemin de l'élément écrit, et n'ont pas d'entrée dans l'archive.

La version 2 n'est écrite **que s'il y a au moins un contenu en double**. La copie de sécurité d'avant une mise à jour reste toujours
en version 1 : elle sert à revenir à l'application précédente.

Règles d'un renvoi `sameAs`, contrôlées à la lecture (sinon le manifeste est refusé) :

- la version annoncée est 2 ou plus ;
- les deux chemins sont sous `files/`, et l'élément visé est écrit dans l'archive, sans renvoi lui-même ;
- la taille et l'empreinte des deux éléments sont égales.

## Sauvegarde incomplète (D-1032)

Une pièce que la base exige (version de document ou de modèle, enregistrement, fichier importé, extension) peut manquer sur le disque, ou ne plus
avoir son empreinte. La sauvegarde se fait alors sans elle et porte `leftOut` dans son manifeste : les noms lisibles des pièces qui n'y sont pas.
Le champ est facultatif et ne change pas la version : une application plus ancienne l'ignore et restaure la sauvegarde.

La base archivée note ces pièces dans `pieces_declarees_perdues`, avec `by: "backup"` : la restauration réussit sans elles, puis l'ouverture de
l'Espace de travail restauré retire ces notes et les réclame dans « Fichiers à vérifier ». Un instantané interne, sans mot de passe, reste entier ou refusé.

## Restaurer avec la clé de secours (D-501)

`backup.inspect` et `backup.restore` acceptent les mots de la feuille (`passphrase`) à la place du mot de passe de la sauvegarde ; l'enveloppe
est décrite dans [POSENC](POSENC.md). La clé de la base vient ensuite de `project-os-dbkey.json`. Une copie automatique n'a pas cette
entrée : la clé vient alors de l'enveloppe du fichier de clé, que la même feuille ouvre. Une copie automatique d'avant D-501 s'ouvre par le
coffre du poste, puis sa base par la feuille ; ailleurs, elle ne s'ouvre pas.

Le mot de passe de l'espace étant oublié, la clé n'est pas tenue sur le poste après la restauration : l'espace restauré s'ouvre avec la
feuille (`workspace.openWithRecovery`), qui fait choisir un nouveau mot de passe. Avant de publier le dossier, la restauration vérifie que la feuille
l'ouvre ; si le fichier de clé avait été modifié avant la sauvegarde, sa clé de secours est remise d'après la base.

« Remplacer par une sauvegarde » (une seule pièce) demande toujours le mot de passe de la sauvegarde.

## Compatibilité

- Les sauvegardes en version 1 restent vérifiables et restaurables, y compris celles des versions 0.9.0 et 0.9.1 et les anciennes
  sauvegardes en clair. Témoins : `tests/fixtures/espaces-livres/`.
- Une application qui ne connaît que la version 1 refuse la version 2 : « Mettez le logiciel à jour ». Elle ne modifie rien.
- Un outil ZIP suffit à relire une archive en version 1 déchiffrée. En version 2, il manque les contenus en double : passer par
  « Restaurer une sauvegarde… ».

## Contrôle et restauration

La vérification relit toute l'archive et recalcule chaque empreinte. La restauration écrit chaque élément, recopie les contenus en
double à leur place, puis recalcule l'empreinte de chaque copie. Elle n'écrit dans aucun dossier de projet.

Elle se prépare dans un dossier caché voisin, `.<nom>.restauration-XXXXXX`, marqué par `.operation-project-os.json`. Le manifeste de l'espace y
reste nommé `project-os-workspace.json.partiel` jusqu'à la fin. Le dossier prend son nom en une fois ; la fin n'est annoncée qu'une fois ce nom
sur le disque (D-1281). Les restes d'une restauration coupée sont retirés à la suivante, ou signalés (D-1282).

## Mesure

Même espace de 300 Mio de fichiers, dont 135 Mio de contenus différents, sur le même poste Linux :

| | Avant (version 1) | Après (version 2) |
|---|---|---|
| Taille du fichier | 302,6 Mio | 137,6 Mio |
| Création | 2,4 s | 1,9 s |
| Vérification | 1,3 s | 0,9 s |
| Restauration | 1,7 s | 1,7 s |

## Réglage de la sauvegarde programmée

`backup/programmation.json`, dans les réglages du poste, passe en version 3 **seulement tant qu'une sauvegarde suivie est
incomplète**. Il note alors, pour chaque sauvegarde, les projets ou les fichiers absents, d'après la liste de ce qu'elle contient vraiment. Aucun nom
de fichier n'y figure : chacun est désigné par une empreinte. C'est ce qui
désigne la dernière copie à garder. Une application plus ancienne suspend la programmation et le dit, sans rien effacer.
