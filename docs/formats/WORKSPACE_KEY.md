# Clé de chiffrement d'un espace (`project-os-key.json`)

Décision D-315 (constat SEC-01 de l'audit du 2026-12-11 ; choix du propriétaire du 2026-12-14 : « mot de passe de l'espace »).
Code : `src/backend/workspace/keys.ts`, `src/backend/db/sqlite.ts` ; clé de secours à imprimer (D-485, question 4) :
`src/backend/workspace/recovery-key.ts`, `recovery-file.ts`, `src/backend/app/recovery.ts`.

## Ce qui est chiffré

- La base de l'espace, `workspace.sqlite`, est chiffrée page par page par SQLite3 Multiple Ciphers
  (`better-sqlite3-multiple-ciphers`, schéma SQLCipher 4 : AES-256-CBC et HMAC-SHA512 par page, clé brute de 32 octets).
  Sans la clé, le fichier n'est pas une base SQLite lisible (`SQLITE_NOTADB`).
- Les copies faites par le logiciel (sauvegardes, `VACUUM INTO`) sont chiffrées avec la même clé.
- **Chiffrés aussi, avec une autre clé gardée dans la base** (D-500, [MAGASIN.md](MAGASIN.md)) : les anciennes versions des documents, les
  fichiers des modèles, les originaux, le son des réunions et les fichiers importés. Dans un dossier des
  documents partagé de l'entreprise, les modèles, et les versions des
  projets sans dossier propre, restent lisibles.
- **Ne sont pas chiffrés** : les documents en cours et les pièces jointes du dossier `files/`, les fichiers d'échange de projet
  (`.posprojet`) et les sorties produites pour d'autres logiciels. Ils doivent rester lisibles par Word et les autres outils. L'écran le dit
  à la création de l'espace, à la protection d'un espace antérieur et dans « Chiffrement de l'espace » (constat SEC-N03 de l'audit du
  2026-12-16, `src/renderer/components/protection-scope.ts`) ; il conseille le chiffrement du disque de Windows (BitLocker).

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

   **Copie de secours (D-385, DATA-N15)** : `project-os-key.copie.json`, même contenu, réécrite à chaque écriture du
   fichier de clé et recréée à l'ouverture si elle manque ou diffère. Elle ne change rien à la sécurité (même clé, même
   mot de passe) et ne voyage pas dans les sauvegardes (recréée à la première ouverture). Sa seule présence suffit, comme
   celle du fichier, à faire refuser une base en clair (SEC-N02).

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
  Les données associées couvrent `format`, la version de cette enveloppe (toujours 1, dans les deux versions du fichier),
  `keyId`, `cipher` et les paramètres de dérivation : un en-tête modifié fait échouer le déchiffrement. Ajouter, refaire ou
  retirer la clé de secours ne demande donc pas de refaire cette enveloppe.
- `password: null` : aucun mot de passe choisi (espace converti, ou créé par l'API sans mot de passe). L'espace ne s'ouvre
  alors que sur le poste qui garde sa clé ; les réglages (rubrique « Coffre des secrets ») invitent à en choisir un.
- Le mot de passe n'est jamais écrit, ni dans l'espace ni sur le poste. Le changer ne rechiffre pas la base : seule
  l'enveloppe `password` est refaite (journal `password_set` ou `password_changed`).
- `formatVersion` supérieure à celle connue (2) : l'ouverture est refusée (`WORKSPACE_TOO_NEW`), rien n'est modifié.

### Version 2 : clé de secours à imprimer

La version 2 n'est écrite **que si l'espace a une clé de secours** ; sinon la version 1 reste écrite, et elle s'ouvre toujours.
Une application antérieure (0.9.0) refuse un fichier en version 2 (« version plus récente du logiciel ») sans rien modifier.
La version 2 ajoute une seule entrée :

```json
  "recovery": {
    "publicKey": "clé publique X25519 de la feuille, 32 octets, base64",
    "createdAt": "date ISO de la feuille",
    "workspaceId": "espace pour lequel l'enveloppe a été fermée",
    "envelope": {
      "kind": "x25519-hkdf-sha256-aes-256-gcm",
      "ephemeral": "clé publique éphémère, 32 octets, base64",
      "iv": "12 octets, base64",
      "data": "clé de données de 32 octets chiffrée, base64",
      "tag": "étiquette GCM de 16 octets, base64"
    }
  }
```

- **Les mots.** Douze mots tirés au hasard dans une liste française de 2 048 mots (132 bits), puis un mot de contrôle : somme
  pondérée dans le corps à 2 048 éléments (x¹¹ + x² + 1), qui repère à coup sûr un mot remplacé et deux mots échangés. La
  liste est celle de BIP-39 (licence MIT, `resources/LOGICIELS-LIBRES.txt`) ; son ordre fait partie du format. À la saisie,
  accents, majuscules, numéros et espaces en trop ne comptent pas.
- **La paire.** Les douze rangs (16 bits chacun, gros-boutiste) passent par HKDF-SHA-256 (`project-os/cle-de-secours/1`) et
  donnent la clé privée X25519. Pas de dérivation lente : 132 bits au hasard ne se devinent pas par essais. Ni les mots ni
  la clé privée ne sont écrits, nulle part.
- **La preuve.** Seconde valeur de 32 octets tirée des mêmes rangs (`project-os/cle-de-secours/preuve/1`), notée **seulement dans la
  base chiffrée**. La clé publique étant lisible de tous, n'importe qui pourrait sinon fermer une enveloppe pour la feuille et lui faire
  ouvrir une base fabriquée. La preuve ne redonne ni les mots ni la clé privée, et n'ouvre rien.
- **L'enveloppe.** Paire éphémère neuve à chaque fermeture ; secret X25519 suivi de la preuve, puis HKDF-SHA-256 (sel : les deux clés publiques ;
  `project-os/enveloppe-de-secours/1`), puis AES-256-GCM. Données associées : le format du fichier, `workspaceId` et
  `keyId`. Une enveloppe portée dans un autre espace ou près d'une autre clé ne s'ouvre pas ; seule
  exception, une copie restaurée sous une nouvelle identité, quand sa base elle-même note l'ancien espace. Primitives de `node:crypto` seules.
- **Le repère** (« K7MQ-2R ») vient de l'empreinte SHA-256 de la clé publique : il dit de quelle feuille il s'agit, rien des mots.

**La base fait foi.** Le fichier de clé est en clair : qui écrit dans le dossier pourrait y mettre sa propre clé publique, et le
renouvellement suivant lui livrerait la clé neuve. La clé publique, la preuve, la date et l'empreinte de la dernière enveloppe sont donc
notées dans la base chiffrée (`workspace_meta`, `cle_de_secours`). Toute enveloppe est fermée d'après la base. Si le fichier en
diffère, un changement de mot de passe, un renouvellement, une création ou un retrait est refusé (`CONFLICT`,
`recoveryDiffers: true`). À l'ouverture suivante, la clé de secours de la base est remise dans le fichier, inscrite au Journal
(`recovery_key_restored`) et dite à l'écran. Une enveloppe seulement périmée (copie restaurée sous une nouvelle identité,
renouvellement terminé à l'ouverture) est refermée sans alerte.

**Création** (`workspace.recoveryPrepare`, puis `workspace.recoveryConfirm`) : le mot de passe est exigé, les mots sont rendus une
seule fois à l'écran, et rien n'est écrit avant que la personne ait recopié trois mots de sa feuille. **Retrait** :
`workspace.recoveryRemove`, mot de passe exigé, retour à la version 1. Journal : `recovery_key_created`, `recovery_key_replaced`,
`recovery_key_removed`, avec le repère, jamais les mots.

**Ouverture avec la feuille** (`workspace.openWithRecovery`) : la saisie est contrôlée d'abord (mot inconnu signalé à sa place).
Puis le fichier de clé, sa copie de secours et le fichier d'un renouvellement interrompu sont essayés en lecture seule sur la base,
avant de toucher au verrou, même si ce poste garde la clé. Une feuille refusée compte comme un essai manqué du mot de passe
(même attente) ; une faute de recopie, non. La clé n'est tenue qu'en mémoire. Journal : `recovery_key_used`. L'écran demande aussitôt
un nouveau mot de passe (`workspace.recoverySetPassword`, permis une seule fois et seulement dans cette session) ; y renoncer
referme l'espace, l'ancien mot de passe reste valable.

## Ouverture d'un espace

Le fichier lu est `project-os-key.json`, sinon sa copie de secours s'il est absent ou abîmé ; le fichier est alors remis
une fois l'espace ouvert (Journal `key_file_repaired`). Si **les deux** sont perdus ou abîmés, chaque clé gardée sur ce
poste (ou tenue en mémoire) est essayée en lecture seule sur la base ; seule celle qui l'ouvre et y lit l'identifiant de
l'espace est retenue. L'espace s'ouvre, le fichier de clé est recréé **sans mot de passe** (l'ancien ne peut plus être
vérifié), inscrit au Journal (`key_file_recreated`) ; la personne en choisit un de nouveau dans le Coffre. Sans clé sur
le poste : refus `WORKSPACE_INVALID` qui dit de remettre le fichier d'origine, d'ouvrir l'espace sur le poste qui garde sa
clé, ou de restaurer une sauvegarde ; rien n'est écrit.

Ordre de recherche de la clé :

1. clé gardée sur ce poste pour ce `keyId`, ou tenue en mémoire (espace ouvert dans cette session, ou restauré juste
   avant) ;
2. pour une restauration d'une sauvegarde chiffrée : clé jointe à la sauvegarde (`project-os-dbkey.json`, voir plus bas) ;
3. mot de passe de l'espace fourni (`workspace.open` : `password` ; `backup.inspect`/`backup.restore` : `workspacePassword`) ;
4. sinon : erreur `WORKSPACE_KEY_NEEDED`, détails `{ directory, passwordSet, wrongPassword }`. L'accueil demande alors le
   mot de passe si l'espace en a un ; sinon il explique que l'espace ne s'ouvre que sur le poste qui garde sa clé.

### Base en clair (constat SEC-N02 de l'audit du 2026-12-16)

Une base en clair n'est jamais prise pour celle d'un espace chiffré. Le tri se fait avant le verrou et le durcissement du
dossier : un refus n'écrit rien dans l'espace.

- **Fichier de clé présent** (`project-os-key.json`) à côté d'une base en clair : la base a pu être remplacée par quelqu'un
  qui peut écrire dans le dossier. Refus `WORKSPACE_INVALID`, détails `{ directory, replacedDatabase: true }`, message qui
  propose de restaurer une sauvegarde.
- **Espace déjà ouvert chiffré sur ce poste** : chaque poste inscrit les espaces qu'il a créés ou ouverts chiffrés dans
  `protected-workspaces.json` (réglages du poste, privé au compte : identifiant de l'espace, chemin de son dossier et
  date ; ni clé ni nom d'espace), dès que la base chiffrée a été ouverte. Pour eux, une base en clair est refusée de la
  même façon, même si le fichier de clé a été retiré ou si le manifeste a été réécrit avec un autre identifiant (le dossier
  compte aussi), et aucun fichier de clé n'est recréé. Cette liste ne bloque jamais une ouverture normale : illisible,
  elle fait seulement refuser par prudence toute base en clair ; une écriture impossible est ignorée. La restauration,
  demandée par la personne, d'une sauvegarde antérieure au chiffrement (base en clair) retire l'inscription de l'espace
  restauré : son ouverture demande alors un mot de passe pour le protéger (accueil et fenêtre de restauration).
- **Sinon** (espace créé avant D-315, ou poste qui ne connaît pas l'espace) : refus `WORKSPACE_NOT_PROTECTED`, rien n'est
  modifié. L'accueil explique que l'espace n'est pas protégé, avertit que si la personne l'avait déjà protégé sa base a pu
  être remplacée, et propose de choisir un mot de passe. `workspace.open` avec `protectWithPassword` (12 caractères au
  moins, pas un mot de passe courant, D-396) le protège alors : clé tirée, enveloppée par ce mot de passe, journal `encrypted`.

La clé tirée à la conversion n'est gardée (sur le poste si la case est cochée, sinon en mémoire) qu'une fois la base
ouverte avec elle ; si le chiffrement échoue et que la base est restée en clair, le fichier de clé provisoire est retiré.

Ordre de la conversion : fichier de clé provisoire `project-os-key.json.conversion`, puis base chiffrée (la base en clair
est ouverte, un journal de reprise laissé par un arrêt est rejoué, une copie `workspace.sqlite.chiffrement` est chiffrée,
contrôlée, puis renommée à la place de la base), puis renommage du fichier de clé provisoire en `project-os-key.json`.
Un arrêt avant le renommage de la base laisse un espace antérieur intact (accord redemandé) ; un arrêt entre les deux
renommages laisse une base chiffrée et le fichier provisoire, qui sert de fichier de clé (mot de passe demandé) et devient
définitif une fois la base ouverte avec lui. Un fichier de clé définitif à côté d'une base en clair ne peut donc venir que
d'un remplacement.

La clé ouverte par un mot de passe, ou jointe à une sauvegarde, n'est gardée (sur le poste si la case est cochée, sinon en
mémoire) qu'après l'ouverture réussie de la base (ouverture de l'espace, restauration) ; une simple vérification de sauvegarde n'écrit rien sur le poste. Les tables
temporaires de SQLite sont gardées en mémoire (`temp_store = MEMORY`) : aucun fichier temporaire en clair.

## Règle du mot de passe (D-396)

Un mot de passe choisi (création, protection d'un espace antérieur, changement) fait au moins 12 caractères et n'est pas
un mot de passe courant (`src/core/domain/workspace-password.ts` : petite liste écrite à la main, suites du clavier,
motifs répétés, variantes à chiffres ajoutés ou lettres remplacées). Un mot de passe déjà choisi, plus court, ouvre
toujours son espace. Après trois essais manqués (ouverture, mot de passe actuel demandé par « Protection et mots de passe »),
chaque échec impose une attente avant l'essai suivant (1 s, 2 s, 4 s… 30 s), pendant laquelle l'essai est refusé sans
calcul (`retryAfterMs`). Le compte suit l'espace (identifiant du manifeste), pas le chemin : passer par un autre chemin
du même dossier ne le remet pas à zéro.

## Renouvellement de la clé (D-396)

`workspace.setPassword` avec `renewKey: true` tire une clé de données neuve (nouvel identifiant `keyId`) :

1. fichier de clé neuf écrit à part, `project-os-key.json.renouvellement` (chiffré par le nouveau mot de passe) ; clé neuve
   gardée sur le poste comme l'ancienne (écrite si la case est cochée, sinon en mémoire) ;
2. copie de la base `workspace.sqlite.renouvellement`, rechiffrée avec la clé neuve, contrôlée (`quick_check`, même
   identifiant d'espace, l'ancienne clé ne l'ouvre plus), mise sur disque ; la clé des projets et celle de chaque dossier de
   projet sont changées dans cette copie ([`CLE_ET_COPIE_DU_PROJET.md`](CLE_ET_COPIE_DU_PROJET.md), D-506) ;
3. bascule : la copie remplace la base par un renommage, la connexion de la session est rouverte avec la clé neuve ;
   La clé de secours, si l'espace en a une, est fermée pour la clé neuve dès l'étape 1 : la feuille imprimée reste valable ;
4. l'ancienne clé gardée sur le poste est oubliée, puis `project-os-key.json` et sa copie de secours prennent le contenu
   neuf ; le fichier à part est retiré. Journal : `key_renewed`. Si l'écriture de cette étape échoue, l'espace est fermé
   (`INTERNAL`, `keyRenewed: true`) : l'ouverture suivante, avec le nouveau mot de passe, termine le renouvellement.

Un arrêt avant l'étape 3 laisse l'espace tel qu'avant (restes retirés à l'ouverture suivante, clé neuve oubliée). Si le
mot de passe saisi ouvre le fichier à part mais que sa clé n'ouvre pas la base (arrêt avant la bascule, sans clé gardée),
le fichier à part est retiré et `WORKSPACE_KEY_NEEDED` (`renewalAbandoned: true`) redemande l'ancien mot de passe. Après
l'étape 3, l'ouverture essaie d'abord le fichier à part (clé gardée sur le poste, sinon mot de passe saisi) ; s'il ouvre
la base, il devient le fichier de clé (journal `key_renewal_completed`) et l'ancienne clé du poste est oubliée. Sinon, et
si l'ancien fichier n'ouvre pas la base, `WORKSPACE_KEY_NEEDED` (`renewalInterrupted: true`) demande le nouveau mot de
passe (ou, quand l'étape atteinte est inconnue, « le nouveau ; s'il est refusé, l'ancien »), jamais « base endommagée ».
Un échec de lecture passager de la base ne retire jamais le fichier à part : seul un refus net de la clé (« pas une base
de données ») le fait.

## Sauvegardes

- Toute sauvegarde contient `project-os-key.json` (enveloppe par mot de passe seulement) : le fichier, ou sa copie de
  secours s'il est abîmé ; aucun exemplaire lisible : la sauvegarde est refusée (jamais une clé abîmée dans une archive).
- Une sauvegarde chiffrée (`.posbackup`, format POSENC, mot de passe de la sauvegarde) contient aussi
  `project-os-dbkey.json` : la clé de données elle-même, protégée par le chiffrement de la sauvegarde. Elle se restaure
  ainsi sur n'importe quel poste avec le seul mot de passe de la sauvegarde. Cette entrée n'est jamais écrite sur le disque
  à la restauration : la clé est tenue en mémoire pour l'ouverture qui suit (oubliée si un autre espace est ouvert ou créé
  avant), et écrite sur le poste seulement si l'espace n'a pas de mot de passe.
- Une sauvegarde non chiffrée (zip) ne contient pas la clé : sa restauration ailleurs demande le mot de passe de l'espace.

## Clés des projets (D-485)

La base garde aussi la « clé des projets » (`workspace_meta`, `cle_des_projets`), qui ouvre la clé de chaque dossier de projet. Elle ne dépend ni
du mot de passe ni de la clé de la base. La feuille de secours ouvre aussi ces dossiers : `CLE_ET_COPIE_DU_PROJET.md`.

## Limites (D-315)

- Mot de passe de l'espace perdu et poste perdu : l'espace est irrécupérable, sauf par sa clé de secours imprimée ou par une
  sauvegarde chiffrée dont on a le mot de passe ou la feuille.
- Clé de secours : qui tient la feuille et le dossier de l'espace ouvre tout. Refaite ou retirée, l'ancienne feuille ouvre
  encore une ancienne copie du fichier de clé, qui ouvre la base actuelle tant que la clé des données n'est pas renouvelée ;
  une ancienne sauvegarde ou une ancienne copie du dossier la garde, même après. L'écran le dit et propose le renouvellement.
- La feuille ouvre aussi une sauvegarde (`.posbackup`) faite pendant qu'elle était la clé de secours de l'espace (D-501, [POSENC](POSENC.md)) :
  qui tient les deux peut tout lire. Une sauvegarde faite avant la feuille ne s'ouvre qu'avec son mot de passe. Refaire ou retirer la
  feuille ne change rien aux sauvegardes déjà faites : l'ancienne feuille les ouvre toujours, la nouvelle non.
- Les mots passent par la mémoire de l'application pendant l'affichage et la saisie ; JavaScript ne permet pas de les y effacer
  à coup sûr. L'impression passe par la file d'impression du système, que l'application ne maîtrise pas.
- Délai entre deux essais de mot de passe dans l'application seulement (D-396 : après trois échecs, 1 s, 2 s, 4 s… jusqu'à
  30 s, en mémoire, remis à zéro au redémarrage) ; seul le coût de scrypt freine un essai en série sur une copie du dossier.
- Sous Linux sans trousseau, la clé d'un espace à mot de passe n'est plus gardée sur le poste (D-396 : « Se souvenir sur
  ce poste » refusé) ; un espace sans mot de passe y garde encore sa clé sans protection du système.
- Des restes en clair d'avant la conversion peuvent subsister sur le disque (anciens fichiers, secteurs non réécrits).
- Changer le mot de passe sans « renouveler aussi la clé » ne change pas la clé de la base : une ancienne copie de
  `project-os-key.json` s'ouvre encore avec l'ancien mot de passe. Avec l'option (voir « Renouvellement de la clé »), elle
  ne l'ouvre plus ; une ancienne sauvegarde ou une ancienne copie du dossier, qui portent l'ancienne base, restent
  ouvrables avec l'ancien mot de passe. Les blocs de l'ancien fichier de base libérés sur le disque ne sont pas effacés.
- Base en clair déposée et fichier de clé retiré, ouverte sur un poste qui n'a jamais ouvert l'espace : ce poste ne peut pas
  la distinguer d'un espace d'avant D-315 ; il ne l'ouvre qu'après accord, en avertissant d'un remplacement possible
  (SEC-N02). Le manifeste reste en clair et non scellé.
- Quelqu'un qui peut écrire dans le dossier peut rendre la feuille inutile (fichier de clé modifié) jusqu'à la prochaine
  ouverture par mot de passe ; il n'y gagne aucun accès. Quelqu'un qui a déjà ouvert l'espace (il en a lu la preuve) pourrait
  en revanche fabriquer une enveloppe pour cette feuille : refaire la feuille y met fin.
- Une version du logiciel antérieure à D-315 voit un espace chiffré comme endommagé.
- Case décochée : pendant que l'espace est ouvert, sa clé est dans la mémoire du logiciel ; un poste laissé ouvert et
  déverrouillé donne accès à l'espace (comme KeePass ouvert). La fermeture de l'espace ou du logiciel l'oublie.
- La clé d'un espace restauré mais jamais ouvert reste en mémoire jusqu'à la prochaine ouverture ou création d'espace, ou
  jusqu'à la fermeture du logiciel.
