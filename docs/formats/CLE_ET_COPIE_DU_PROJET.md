# Clé d'un projet et fichiers chiffrés de son dossier (`.project-os/`)

Décision D-485 (constat FDP-01, seconde moitié). Contrat : `src/core/contracts/project-copy.ts`. Code : `src/backend/modules/projectcopy/`.
Dossier du projet et fiche d'identité : `FICHE_DOSSIER_PROJET.md`. Contenu de la copie : `POSPROJET.md`. Clé de secours : `WORKSPACE_KEY.md`.

**État.** Le format, la lecture et l'écriture sont faits et essayés. L'application ne tire encore aucune clé et ne dépose encore aucune
copie : ce sera l'étape suivante (dépôt automatique et écran). Le mot de passe d'un projet et le renouvellement de sa clé sont dans le
format, pas encore à l'écran.

## À quoi cela sert

Les documents, comptes rendus et pièces d'un projet se lisent dans son dossier avec les outils habituels, sans Project OS. Le reste du projet
(éléments, planning, risques, Journal) vit dans la base de l'Espace de travail. Sa copie complète est déposée, chiffrée, dans `.project-os/` :
le dossier suffit alors à retrouver le projet.

**N'y vont jamais, même chiffrés** : le son, les transcriptions, les notes privées, les temps passés, les affectations et les taux. La copie
porte exactement ce que porte un fichier `.posprojet`, lignes propres au poste exclues (`POSPROJET.md`).

## Qui voit quoi, qui ouvre quoi

| Personne | Voit | Ouvre |
|---|---|---|
| Accès au dossier seulement | documents, comptes rendus, pièces ; fiche d'identité ; taille et date des fichiers chiffrés ; s'il y a une clé de secours et un mot de passe de projet | rien de chiffré |
| Espace de travail ouvert | tout son contenu | la clé de chacun de ses projets |
| Feuille de secours et dossier | — | la clé de ce projet, sans aucune base ; donc sa copie complète et ses anciennes versions |
| Mot de passe du projet et dossier | — | la même chose, pour ce projet seul |

Le fichier de clé et les en-têtes ne portent ni nom, ni titre, ni compte, ni date. Ils portent des identifiants tirés au hasard. Deux projets du
même Espace de travail montrent le même identifiant de clé des projets et la même clé publique de secours : on voit qu'ils vont ensemble.

## Les clés

- **Clé du projet** : 32 octets au hasard, tirés une fois par dossier. Elle ne chiffre jamais un contenu : chaque usage en tire sa propre clé.
- **Clé des projets** : 32 octets au hasard, tirés une fois par Espace de travail. Elle ouvre la clé de chaque projet. Elle n'est que dans la
  base chiffrée (`workspace_meta`, ligne `cle_des_projets`). Elle ne sort ni par un fichier de projet, ni par l'archive à lire, ni par
  l'export des données (complet ou anonymisé), ni par « Tout ce qui la concerne ». Une sauvegarde complète l'emporte, avec la base.
- Changer le mot de passe de l'Espace de travail, ou renouveler sa clé, ne change donc rien dans les dossiers.

## Le fichier de clé : `.project-os/cle-<folderId>.json`

```json
{
  "format": "project-os/project-key",
  "formatVersion": 1,
  "folderId": "uuid du dossier (fiche d'identité)",
  "projectId": "uuid du projet",
  "keyId": "uuid de la clé",
  "envelopes": {
    "workspace": { "projectsKeyId": "uuid", "salt": "32 octets", "iv": "12 octets", "data": "32 octets", "tag": "16 octets" },
    "recovery": { "publicKey": "clé publique de la feuille", "envelope": { "kind": "x25519-hkdf-sha256-aes-256-gcm", "…": "voir WORKSPACE_KEY.md" } },
    "password": { "kdf": "scrypt", "N": 131072, "r": 8, "p": 1, "salt": "16 octets", "iv": "12 octets", "data": "32 octets", "tag": "16 octets" }
  },
  "previous": [{ "keyId": "uuid", "iv": "12 octets", "data": "32 octets", "tag": "16 octets" }],
  "seal": "32 octets"
}
```

Les octets sont en base64. `recovery` et `password` valent `null` s'il n'y en a pas. Aucun autre champ n'est admis. Une version supérieure à 1
est refusée sans rien modifier.

**Écriture commune.** `[a, b, …]` est le texte JSON sans espace, en UTF-8. `lien` = `"project-os/project-key", 1, folderId, projectId, keyId`.
Chiffrement : AES-256-GCM. Dérivation : HKDF-SHA-256, 32 octets.

| Élément | Clé de chiffrement | Données associées |
|---|---|---|
| `workspace` | HKDF(clé des projets, sel `salt`, info `["project-os/projet/enveloppe-espace/1", lien]`) | `["espace", lien, projectsKeyId]` |
| `recovery` | enveloppe de `WORKSPACE_KEY.md`, avec `format` = `project-os/project-key` et `workspaceId` = `dossier:<folderId>:<projectId>` | les mêmes, et `keyId` |
| `password` | scrypt(mot de passe normalisé NFC, sel `salt`, N, r, p) | `["mot-de-passe", lien, kdf, N, r, p, salt]` |
| `previous` | HKDF(clé d'aujourd'hui, sel vide, info `["project-os/projet/ancienne-cle/1", lien, keyId ancien]`) | `["ancienne", lien, keyId ancien]` |

**Sceau.** HMAC-SHA-256 du fichier sans `seal`, en JSON canonique (clés triées, sans espace). Clé : HKDF(clé du projet, sel vide, info
`["project-os/projet/sceau/1", lien]`). Il se contrôle dès qu'une enveloppe est ouverte ; faux, le fichier n'est pas suivi.

**Bornes à la lecture** : 64 Kio ; 64 anciennes clés ; scrypt N de 2^15 à 2^18, r = 8, p de 1 à 4, soit 256 Mio au plus.

**Renouvellement.** Clé neuve, `keyId` neuf, enveloppes refaites. Les clés d'avant sont enfermées par la neuve dans `previous` : les fichiers
déjà déposés se lisent encore, sans être rechiffrés. Le mot de passe du projet est à redonner.

## Un fichier chiffré

Une ligne JSON en clair, terminée par un saut de ligne, puis des blocs.

```json
{"format":"project-os/project-sealed","formatVersion":1,"kind":"state","id":"uuid","folderId":"uuid","projectId":"uuid","keyId":"uuid","salt":"32 octets, base64","cipher":"aes-256-gcm","chunkBytes":1048576,"compression":"gzip"}
```

- `kind` : `state` pour la copie complète, `version` pour l'ancienne version d'un document (étape à venir). Un genre inconnu est dit « plus
  récent », pas « abîmé » : en ajouter un ne change pas la version du format.
- Un fichier `version` n'est pas signé : le chiffrement prouve seulement que son auteur avait la clé du projet, même une ancienne. Son contenu se
  contrôle donc contre l'empreinte de cette version, prise dans la base ou dans la copie signée.
- **Clé du fichier** : HKDF(clé du projet `keyId`, sel `salt`, info
  `["project-os/projet/fichier/1", format, formatVersion, kind, id, folderId, projectId, keyId]`). Le sel est neuf à chaque fichier.
- **Blocs** : le contenu, compressé si `compression` vaut `gzip`, est coupé tous les `chunkBytes`. Chaque bloc est suivi de son étiquette de
  16 octets. Nonce : numéro du bloc à partir de 0, sur 12 octets gros-boutistes. Données associées : la première ligne (saut de ligne compris),
  le numéro du bloc sur 8 octets, puis 1 pour le dernier bloc et 0 pour les autres. Un contenu vide a un bloc vide.

Un octet changé, un bloc déplacé, retiré ou ajouté, un en-tête modifié ou un fichier coupé est donc refusé en entier.

**Contenu de `state`** : les octets d'un fichier `.posprojet`, signé par le poste **avant** le chiffrement. Le domaine de signature est propre au
dossier : `project-os/project-copy-signature/v1\n<folderId>\n`. Une copie déchiffrée ne passe donc pas pour un fichier d'échange, ni pour la
copie d'un autre dossier. L'Espace de travail garde l'empreinte de ses propres clés de signature (`project_copy_own_signatures`) : sur un
ordinateur neuf, il reconnaît ses copies. Ouverte avec la feuille seule, une copie est d'un signataire inconnu : elle est refusée avant que son
contenu soit regardé, avec le nom et l'empreinte à montrer, puis relue si la personne accepte cette empreinte.

**Bornes de la copie** (`PROJECT_COPY_LIMITS`) : 128 Mio de contenu, 500 000 lignes, 400 000 par table. Le fichier chiffré est mesuré avant tout
déchiffrement, et la décompression s'arrête à la même borne. Les listes et les valeurs du contenu sont comptées avant d'être décodées. Première ligne : 4 Kio. Blocs de 4 Kio à 4 Mio. Au-delà, la copie est refusée en
entier et le refus est dit : **jamais de copie coupée**, et la copie d'avant reste.

**Mesuré** (session Linux à 4 cœurs, projet d'essai de 5 000 éléments et 60 000 événements, fait de textes répétitifs) : 16 Mio de contenu,
0,4 Mio une fois compressé et chiffré ; 0,7 à 0,9 s et 80 à 135 Mio de mémoire en plus pour fabriquer la copie ; 0,3 s pour la relire. Un vrai
projet se compresse moins. Près des bornes, un contenu fabriqué de 113 Mio a figé la partie locale 2,7 s et pris 1,4 Gio : à mesurer sur un vrai
projet avant tout dépôt automatique. Non mesuré sous Windows.

## La base est la référence

La base garde le fichier de clé voulu (`project_copy_keys`). Celui du dossier n'en est qu'un exemplaire.

| Trouvé dans le dossier | Ce que fait l'application |
|---|---|
| rien | le fichier est réécrit |
| le fichier voulu | rien |
| un contenu que cette base a déjà voulu, ou le fichier voulu sans une de ses enveloppes | remplacé par celui d'aujourd'hui |
| un fichier inconnu, que la clé des projets ouvre et dont le sceau est bon | laissé ; « plus récent que cet Espace de travail » (`ahead`) |
| toute autre chose (enveloppe changée ou ajoutée, autre projet, fichier abîmé, lien, version plus récente) | laissé, dit, jamais suivi ni remplacé |

Dès que la base a une clé pour ce dossier, les copies sont fermées avec elle, quoi que porte le dossier. Une clé n'est tirée que si le dossier
est là et n'en a pas déjà une. Sinon rien n'est tiré, donc aucune copie ne peut être faite avant un geste de la personne. Dans tous ces cas, le
projet est nommé d'après la base (`pending`), avec la raison.

**Base plus ancienne que le dossier** (poste remis dans un état antérieur) : l'état `ahead` se règle par un geste de la personne (`adopt`). La clé
et le mot de passe du projet sont repris, les deux autres enveloppes sont refaites d'après la base, et les clés que la base avait sont
gardées. Pour une clé connue des deux côtés, la base l'emporte : une autre valeur fait refuser le fichier. La reprise refuse aussi un fichier
qui porterait à plus de 32 le nombre d'anciennes clés : il reste toujours de quoi changer la clé. Si la base est d'avant la clé des projets, il faut en plus la feuille de secours.

**Sauvegarde restaurée par Project OS** : elle ne rend jamais les dossiers. Le projet reprend le sien sous un nouvel identifiant, donc avec un
nouveau fichier de clé. L'ancien reste à côté ; `former` rend les clés de ces anciens fichiers que l'on sait ouvrir. Ceux que la base connaît sont lus d'abord, puis 32 autres au plus ; s'il en reste, c'est dit.
Une sauvegarde restaurée « comme copie » ne dépose rien tant que la personne n'a pas repris un dossier.

**Dossier repris par un autre Espace de travail** : même règle. L'ancien fichier de clé et ses copies restent, car eux seuls permettent à la
personne d'avant de les relire. Rien ne les retire tout seul. L'écran proposera de les effacer, en disant ce qui sera perdu. **À faire avec le
dépôt** : l'effacement définitif du projet, demandé par la personne, devra retirer aussi les fichiers de clé et les fichiers chiffrés ; il ne
retire aujourd'hui de `.project-os/` que les fichiers provisoires.

**Clé de secours créée, refaite ou retirée** : l'enveloppe de chaque dossier est refaite dans la même opération que celle de l'Espace de travail,
puis posée. Un dossier absent est nommé et mis à jour à son retour.

## Ce qui reste fragile

- **Retour à une ancienne copie.** Qui peut écrire dans le dossier peut remettre une copie d'avant, ou tout effacer. Une copie ancienne est
  authentique : seules sa date et la tête de son Journal, lues après ouverture, disent son âge.
- **Ancienne feuille.** Refaite ou retirée, elle ouvre encore un ancien fichier de clé gardé ailleurs, et avec lui les copies présentes et à venir
  tant que la clé du projet n'est pas renouvelée. Elle ouvre aussi les fichiers de clé laissés par d'anciens rattachements, et un dossier
  absent jusqu'à son retour.
- **Ancienne sauvegarde de l'Espace de travail.** Qui en garde une, avec son mot de passe, a la clé des projets. Changer le mot de passe de
  l'Espace, renouveler sa clé ou celle d'un projet ne l'écarte pas des dossiers auxquels il a accès. Il faudra renouveler la clé des projets :
  le format le permet (`projectsKeyId`), l'application ne sait pas encore le faire (chantier `reprise-projet`).
- **Mot de passe du projet.** Qui le connaît, comme qui a une ancienne feuille et un ancien fichier de clé, a la clé : il peut fabriquer un fichier de clé au sceau juste, avec un autre mot de passe. La base ne
  le suit pas, mais le dit « plus récent » : le geste de reprise doit le rappeler. Il ne peut pas signer une copie à la place du poste.
- **Copie lue sans base.** Avec la feuille ou le mot de passe seuls, rien ne prouve qui a signé : l'application doit montrer le signataire.
- **Place occupée.** Un fichier étranger ou illisible à la place du fichier de clé n'est pas remplacé. Si la base a déjà une clé, les copies
  restent lisibles par l'Espace de travail, mais ni par la feuille ni par le mot de passe. Si elle n'en a pas encore, aucune copie n'est faite.
  Le projet est nommé dans les deux cas ; le geste pour remettre le bon fichier viendra avec l'écran.
- **Dossier et base perdus**, sans feuille ni mot de passe de projet ni sauvegarde : la copie chiffrée est irrécupérable.
- La clé et la copie déchiffrée passent par la mémoire de l'application ; JavaScript ne permet pas de les y effacer à coup sûr.
