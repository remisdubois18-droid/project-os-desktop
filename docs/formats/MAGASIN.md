# Contenus gardés par l'application dans l'Espace de travail

Format des fichiers de `files/.contents/` (D-500). Choix et mesures : [MAGASIN_CHIFFRE.md](../conception/MAGASIN_CHIFFRE.md). Code :
`src/backend/content-store/sealed-content.ts`, `src/backend/workspace/contents-key.ts`, `src/backend/workspace/stored-contents.ts`.

## Clé

- 32 octets tirés au sort, et un identifiant, dans la ligne `cle_du_magasin` de `workspace_meta`. Tirés par la migration
  `core.0023_stored_contents`, donc avant le premier fichier chiffré.
- Jamais dans un export, un fichier de projet ou la copie d'un projet (`isSecretRow`). Présente dans une sauvegarde complète.
- Indépendante du mot de passe, de la clé de la base et de la clé de secours : les changer ne touche à aucun fichier. Une
  sauvegarde d'avant ce changement porte donc la même clé, et ouvre encore les fichiers à qui a accès au dossier.
- Absente, elle n'est jamais remplacée par une neuve : l'erreur est dite, et la sauvegarde est le recours.
- Espace de travail sans mot de passe : la base est chiffrée, et sa clé est gardée sur le poste (`workspace-keys.json`) : qui ouvre la session lit les fichiers.

## Fichier

Une première ligne en JSON, en clair, puis des blocs de 1 Mio chiffrés en AES-256-GCM, chacun suivi de son étiquette de 16 octets.

| Champ | Contenu |
|---|---|
| `format`, `formatVersion` | `project-os/workspace-content`, 1 |
| `name` | nom du fichier, voir ci-dessous |
| `keyId` | identifiant de la clé |
| `salt` | 32 octets au hasard, propres à ce fichier |
| `cipher`, `blockBytes` | `aes-256-gcm`, 1 048 576 |
| `size` | taille du contenu |

- **Nom** : HMAC-SHA-256 de l'empreinte SHA-256 du contenu, avec une clé tirée de celle du magasin. Un même contenu a donc un seul nom.
- **Clé du fichier** : HKDF-SHA-256 de la clé du magasin, avec le sel, liée à tout l'en-tête. Le numéro du bloc sert de nonce.
- **Chaque bloc** est lié à la première ligne, à son numéro et au fait d'être le dernier.
- **Pas de compression** : la taille du fichier se vérifie sans déchiffrer.

## Refus

| Cas | Ce qui se passe |
|---|---|
| Un bit changé, fichier coupé, allongé, blocs intervertis | refusé avant de rendre le bloc touché |
| Autre contenu du même magasin posé sous ce nom | refusé à l'ouverture |
| Fichier d'un autre Espace de travail | refusé à l'ouverture, sauf entre un Espace de travail et ses copies restaurées, qui ont la même clé |
| Version de format plus récente | dite plus récente, jamais abîmée |

Ce qui se voit sans la clé : le nombre de fichiers, leur taille et leur date.

## Lire, prêter, sauvegarder

- Un contenu d'avant D-500, ou posé par une restauration, porte son empreinte pour nom et est en clair. Il se lit ainsi jusqu'au passage
  (ci-dessous). L'application n'en écrit plus.
- Les modules lisent par `keptContentsOf(db)` (`workspace/kept-contents.ts`), bloc par bloc, chaque bloc contrôlé avant d'être rendu. Un
  programme extérieur reçoit une copie en clair par `FilesPort.lend`, dans un dossier privé du poste, retirée à la fin du geste. Après un
  arrêt brutal, elle part au lancement suivant.
- Dans une sauvegarde, qui est elle-même chiffrée, un contenu cité est écrit sous `files/.contents/<empreinte>`, comme avant. Il est relu en
  entier d'abord : abîmé, il reste à sa place, la sauvegarde se fait sans lui, nomme la pièce à l'écran et en note le nombre au Journal.

## Versions, modèles et fichiers d'origine des documents

- La base garde le chemin d'avant (`relative_path`). C'est le nom du fichier dans une sauvegarde et dans le dossier commun. Dans l'Espace
  de travail, le fichier est lu dans le magasin par son empreinte (`keptDocument`, `workspace/document-contents.ts`), sinon en clair à ce chemin.
- Le code qui lit un fichier reçoit `files/.contents/<empreinte>/<nom>`. Ce chemin n'existe pas sur le disque : seul `util/fs.ts` sait le
  lire, bloc par bloc, et refuse d'y écrire. `node:fs` et un programme extérieur ne voient rien. Pour eux : `realFileToOpen` (copie
  gardée jusqu'à la fermeture) ou `withRealFile` (copie retirée après usage).
- Dossier commun réglé (D-33) : les nouveaux fichiers des projets sans dossier propre, et les modèles, y vont en clair.
- `keepContent` range un contenu dans la transaction qui le cite. Annulée, elle ne laisse que ce qui était déjà là.

## Passage des fichiers déjà là

`ExistingFilesSeal` (`workspace/seal-existing.ts`), à chaque ouverture, en arrière-plan, après le contrôle de fond des fichiers. Pour chaque
contenu cité et encore en clair dans l'Espace de travail :

1. le fichier est lu, comparé à l'empreinte de la base, et écrit chiffré sous un nom provisoire vidé sur le disque ; une copie déjà
   chiffrée est relue en entier, et refaite si elle est abîmée ;
2. le provisoire est relu et comparé ;
3. l'application au repos (aucun appel de l'écran, aucune sauvegarde, aucun lot), la citation est relue, puis le nom est donné ;
4. le nom est vidé sur le disque ; refusé, le clair reste jusqu'au passage suivant ; puis les fichiers en clair sont retirés, s'ils n'ont pas changé, avec les
   dossiers restés vides.

Aucun avancement n'est noté. Un fichier modifié, un lien, ou un fichier que rien ne cite reste à sa place. Un fichier refusé (antivirus, secteur illisible) n'arrête pas
les suivants : il est repris deux fois, puis à l'ouverture suivante. Un disque plein ou un Espace de travail repris ailleurs arrêtent le passage. À la
fin, le Journal reçoit une ligne avec le nombre de fichiers (`files_sealed`), ceux de cette ouverture seulement ; ce qui reste va au journal technique
(`FILES_NOT_SEALED`).

## Ce que rien ne cite

`backup.uncitedFiles` rapproche les noms du magasin et ceux que la base cite. Un fichier est montré après un jour. Cité par une colonne sans l'être
par la table, il est compté à part, gardé, et part dans les sauvegardes. `backup.removeUncitedFiles` retire les autres, à la demande de la personne seulement.

`fichiers-verifies.json`, dans les réglages du poste, ne garde plus d'empreinte simple : ses marques sont calculées avec une clé tirée de
celle du magasin. Le fichier d'avant est effacé à l'ouverture, donc tout est relu une fois.

## À qui sert un contenu

`stored_contents` : empreinte, usage, propriétaire, taille. Des déclencheurs des tables `card_files`,
`meeting_attachments`, `document_versions`, `document_template_versions` et `project_files_aside` (fichiers d'une suite mise de côté à la
reprise d'un projet) la tiennent. L'empreinte d'un fichier d'origine n'est que dans
l'événement de son import : c'est lui qui le cite, tant que la version existe.
Un contenu n'est retiré que si cette table et toutes les colonnes d'empreinte de la base ne le citent plus.
