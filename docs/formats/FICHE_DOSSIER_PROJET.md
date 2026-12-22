# Fiche d'identité d'un dossier de projet (`projet-project-os.json`)

Décision D-485 (réponses du propriétaire du 22/12/2026 ; étude « Espace de travail et projets », forme 1).
Code : `src/core/contracts/project-folder.ts` (format, états, phrases), `src/backend/modules/projectfolder/` (accès au dossier).

État : **contrat et états construits, sans écran**. Le déplacement des documents, des comptes rendus et des pièces jointes dans le
dossier n'est pas encore construit : aucun projet ne quitte l'Espace de travail pour l'instant.

## À quoi elle sert

Un projet peut avoir son propre dossier, où la personne veut. La fiche, posée à la racine de ce dossier, dit à quel projet il
appartient. Elle permet de reconnaître le dossier après un déplacement ou un renommage, et de refuser celui d'un autre projet.

```
<dossier choisi>/
  projet-project-os.json      la fiche
  Documents/                  documents du projet, lisibles
  Comptes rendus/             comptes rendus validés, lisibles
  Pièces jointes/             pièces des cartes et des réunions, lisibles
  .project-os/                réservé à l'application
```

Le dossier peut déjà contenir des fichiers, et même un sous-dossier du même nom. L'application n'écrit que la fiche et dans ces
quatre sous-dossiers. Elle ne remplace, ne déplace et n'efface jamais un fichier qu'elle n'a pas posé. Si un fichier ou un lien
porte le nom d'un des quatre sous-dossiers, le dossier est refusé.

`.project-os/` est réservé aux anciennes versions et à la copie complète du projet, qui seront chiffrées (chantiers suivants).
Aujourd'hui, seuls y passent des fichiers provisoires (essai d'écriture, préparation de la fiche), retirés aussitôt.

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
- `projectName` sert à la personne qui ouvre la fiche. Il n'est jamais comparé, et ne suit pas un changement de nom du projet.
- La fiche s'écrit dans un fichier provisoire, puis se publie d'un seul coup et se relit. Une fiche déjà présente n'est remplacée
  que par la reprise d'un dossier (voir plus bas).

## Ce que garde l'Espace de travail

Table `project_folders` : le projet, l'identifiant du dossier, son chemin sur ce poste, la date du choix et celle du dernier
« Retrouver le dossier… ». Le chemin ne vaut que sur ce poste : il n'est ni dans la fiche, ni dans le fichier d'un projet, ni dans
un export, ni au Journal, ni dans une sauvegarde : un projet restauré est rangé dans l'Espace de travail.

## États d'un projet

| État | Quand |
| --- | --- |
| Rangé dans l'Espace de travail | le projet n'a pas de dossier propre |
| Dossier joignable | le dossier répond, sa fiche est la bonne, on peut y écrire |
| Dossier en lecture seule | même chose, mais on ne peut pas y écrire (droits, disque plein, `.project-os` occupé) |
| Dossier injoignable | lecteur ou serveur absent ou muet, accès refusé, fiche illisible ou d'une version plus récente |
| Dossier introuvable | l'emplacement répond, mais le dossier ou sa fiche n'y est plus |
| Dossier d'un autre projet | la fiche est celle d'un autre projet, ou le dossier a été repris par un autre Espace de travail |

Le contrôle attend cinq secondes au plus, attente derrière d'autres contrôles comprise. Un emplacement muet n'est plus sollicité tant que son dernier appel n'est pas revenu :
l'ouverture de l'Espace de travail et les autres projets n'attendent pas. Les hypothèses sur les dossiers partagés sont réunies dans
`src/backend/modules/projectfolder/shared-folder-rules.ts` ; **aucune n'a été vérifiée sur un vrai serveur Windows**.

## Choisir, retrouver, reprendre

- **Refusés** : dossier du système ou trop large (D-425, D-461) ; dans l'Espace de travail, ou qui le contient ; qui recoupe le
  dossier des documents commun (D-33) ou le dossier d'un autre projet ; qui porte déjà une fiche ; situé sous un dossier qui en porte
  une. Un dossier de serveur ou synchronisé est signalé, jamais refusé.
- **« Retrouver le dossier… »**, même `folderId` et même Espace de travail : seul le chemin connu change, rien n'est écrit dans le dossier.
- **Reprise** : quand l'Espace de travail ne connaît pas (ou plus) le dossier, par exemple après une restauration, la fiche est
  réécrite avec un **nouveau** `folderId`. Un dossier ne sert ainsi qu'à un Espace de travail à la fois : le précédent voit
  « Dossier d'un autre projet ». Si la fiche nomme un autre Espace de travail, ou un autre dossier du même projet, la personne doit
  d'abord l'accepter.
- **« Remettre la fiche »** : si la fiche a été effacée ou renommée, elle est réécrite avec le même `folderId`.

## Limites

- Un dossier de projet situé **sous** le dossier choisi, et inconnu de cet Espace de travail, n'est pas cherché.
- Deux copies du même dossier portent la même fiche : l'application se sert de celle dont elle connaît le chemin.
- Un Espace de travail copié à la main (sans Project OS) garde son identité : l'original et la copie se servent du même dossier.
- La fiche n'est pas signée : une personne qui peut écrire dans le dossier peut la modifier.
