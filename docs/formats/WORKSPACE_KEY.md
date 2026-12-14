# Clé de chiffrement d'un espace (`project-os-key.json`)

Décision D-315 (constat SEC-01 de l'audit du 2026-12-11 ; choix du propriétaire du 2026-12-14 : « mot de passe de l'espace »).
Code : `src/backend/workspace/keys.ts`, `src/backend/db/sqlite.ts`.

## Ce qui est chiffré

- La base de l'espace, `workspace.sqlite`, est chiffrée page par page par SQLite3 Multiple Ciphers
  (`better-sqlite3-multiple-ciphers`, schéma SQLCipher 4 : AES-256-CBC et HMAC-SHA512 par page, clé brute de 32 octets).
  Sans la clé, le fichier n'est pas une base SQLite lisible (`SQLITE_NOTADB`).
- Les copies faites par le logiciel (sauvegardes, `VACUUM INTO`) sont chiffrées avec la même clé.
- **Ne sont pas chiffrés** : les documents du dossier `fichiers/`, les enregistrements, les fichiers d'échange de projet
  (`.posprojet`) et les sorties produites pour d'autres logiciels. Ils doivent rester lisibles par Word et les autres outils.

## Les deux exemplaires de la clé

Chaque espace a une clé de données de 256 bits tirée au hasard à sa création (ou à la conversion d'un espace en clair).

1. **Sur le poste, seulement si la case « Se souvenir sur ce poste » est cochée** : `workspace-keys.json` dans le dossier des réglages du poste (`userData` d'Electron), une entrée par
   espace (`keyId` → clé). La clé y est protégée par `safeStorage` d'Electron : protection des données de Windows (DPAPI,
   liée au compte Windows), trousseau sous macOS, libsecret sous Linux. Sans protection disponible (Linux sans trousseau,
   essais), la clé est gardée telle quelle dans ce fichier privé au compte ; l'écran le signale (`protection: "none"`).
   C'est cet exemplaire qui ouvre l'espace au quotidien, sans rien demander. La case est **décochée par défaut** (décision
   du propriétaire du 2026-12-14, comme KeePass) : sans elle, la clé ouverte par le mot de passe n'est tenue qu'en mémoire
   tant que l'espace est ouvert, puis oubliée à sa fermeture (ou si l'ouverture échoue) ; le mot de passe est demandé à
   chaque ouverture et rien ne reste sur un poste prêté. Un espace **sans** mot de passe garde toujours sa clé sur le
   poste (sinon il ne se rouvrirait plus). La case se coche à la création, à la saisie du mot de passe, ou plus tard
   dans « Coffre des secrets » (`workspace.rememberOnStation`, mot de passe exigé) ; « Oublier ce poste » l'efface
   (mot de passe exigé aussi, pour vérifier qu'on le connaît encore).
2. **Dans le dossier de l'espace** : `project-os-key.json`, décrit ci-dessous. Il voyage avec l'espace (copie du dossier,
   sauvegarde) et permet de l'ouvrir sur un autre poste, ou après réinstallation de Windows, avec le mot de passe de
   l'espace.

## Format de `project-os-key.json`

```json
{
  "format": "project-os/workspace-key",
  "formatVersion": 1,
  "keyId": "uuid v4 de la clé",
  "cipher": "sqlcipher-4",
  "createdAt": "date ISO",
  "password": {
    "kdf": "scrypt", "N": 131072, "r": 8, "p": 1,
    "salt": "16 octets, base64",
    "iv": "12 octets, base64",
    "data": "clé de 32 octets chiffrée, base64",
    "tag": "étiquette GCM de 16 octets, base64"
  }
}
```

- `password` : clé de données chiffrée en AES-256-GCM par une clé dérivée du mot de passe (scrypt, mémoire bornée à 256 Mio).
  Les données associées couvrent `format`, `formatVersion`, `keyId`, `cipher` et les paramètres de dérivation : un en-tête
  modifié fait échouer le déchiffrement.
- `password: null` : aucun mot de passe choisi (espace converti, ou créé par l'API sans mot de passe). L'espace ne s'ouvre
  alors que sur le poste qui garde sa clé ; les réglages (rubrique « Coffre des secrets ») invitent à en choisir un.
- Le mot de passe n'est jamais écrit, ni dans l'espace ni sur le poste. Le changer ne rechiffre pas la base : seule
  l'enveloppe `password` est refaite (journal `password_set` ou `password_changed`).
- `formatVersion` supérieure à celle connue : l'ouverture est refusée (`WORKSPACE_TOO_NEW`).

## Ouverture d'un espace

Ordre de recherche de la clé :

1. clé gardée sur ce poste pour ce `keyId`, ou tenue en mémoire (espace ouvert dans cette session, ou restauré juste
   avant) ;
2. pour une restauration d'une sauvegarde chiffrée : clé jointe à la sauvegarde (`project-os-dbkey.json`, voir plus bas) ;
3. mot de passe de l'espace fourni (`workspace.open` : `password` ; `backup.inspect`/`backup.restore` : `workspacePassword`) ;
4. sinon : erreur `WORKSPACE_KEY_NEEDED`, détails `{ directory, passwordSet, wrongPassword }`. L'accueil demande alors le
   mot de passe si l'espace en a un ; sinon il explique que l'espace ne s'ouvre que sur le poste qui garde sa clé.

Un espace dont la base est encore en clair (créé avant D-315) est chiffré à sa première ouverture : clé tirée,
`project-os-key.json` écrit sans mot de passe, journal `encrypted`. La conversion ouvre d'abord la base en clair (un journal
de reprise laissé par un arrêt est rejoué), chiffre une copie (`workspace.sqlite.chiffrement`), la contrôle, puis la renomme
à la place de la base : un arrêt pendant la conversion laisse la base en clair intacte.

La clé ouverte par un mot de passe, ou jointe à une sauvegarde, n'est gardée (sur le poste si la case est cochée, sinon en
mémoire) qu'après l'ouverture réussie de la base (ouverture de l'espace, restauration) ; une simple vérification de sauvegarde n'écrit rien sur le poste. Les tables
temporaires de SQLite sont gardées en mémoire (`temp_store = MEMORY`) : aucun fichier temporaire en clair.

## Sauvegardes

- Toute sauvegarde contient `project-os-key.json` (enveloppe par mot de passe seulement).
- Une sauvegarde chiffrée (`.posbackup`, format POSENC, mot de passe de la sauvegarde) contient aussi
  `project-os-dbkey.json` : la clé de données elle-même, protégée par le chiffrement de la sauvegarde. Elle se restaure
  ainsi sur n'importe quel poste avec le seul mot de passe de la sauvegarde. Cette entrée n'est jamais écrite sur le disque
  à la restauration : la clé est tenue en mémoire pour l'ouverture qui suit (oubliée si un autre espace est ouvert ou créé
  avant), et écrite sur le poste seulement si l'espace n'a pas de mot de passe.
- Une sauvegarde non chiffrée (zip) ne contient pas la clé : sa restauration ailleurs demande le mot de passe de l'espace.

## Limites (D-315)

- Mot de passe de l'espace perdu et poste perdu : l'espace est irrécupérable, sauf par une sauvegarde chiffrée dont on a
  le mot de passe.
- Aucun délai entre deux essais de mot de passe ; seul le coût de scrypt freine un essai en série sur une copie du dossier.
- Sous Linux sans trousseau, la clé du poste n'est pas protégée par le système.
- Des restes en clair d'avant la conversion peuvent subsister sur le disque (anciens fichiers, secteurs non réécrits).
- Changer le mot de passe ne change pas la clé de la base : une ancienne copie de `project-os-key.json` s'ouvre encore avec
  l'ancien mot de passe.
- Une base en clair déposée à la place de la base chiffrée est acceptée et chiffrée comme un espace d'avant D-315 (journal
  `encrypted`).
- Une version du logiciel antérieure à D-315 voit un espace chiffré comme endommagé.
- Case décochée : pendant que l'espace est ouvert, sa clé est dans la mémoire du logiciel ; un poste laissé ouvert et
  déverrouillé donne accès à l'espace (comme KeePass ouvert). La fermeture de l'espace ou du logiciel l'oublie.
- La clé d'un espace restauré mais jamais ouvert reste en mémoire jusqu'à la prochaine ouverture ou création d'espace, ou
  jusqu'à la fermeture du logiciel.
