# Clé d'un projet et fichiers chiffrés de son dossier (`.project-os/`)

Décision D-485 (constat FDP-01, seconde moitié). Contrat : `src/core/contracts/project-copy.ts`. Code : `src/backend/modules/projectcopy/`.
Dossier du projet et fiche d'identité : `FICHE_DOSSIER_PROJET.md`. Contenu de la copie : `POSPROJET.md`. Clé de secours : `WORKSPACE_KEY.md`.

**État.** Tout projet rangé dans son propre dossier a sa clé et sa copie, déposée toute seule ; la Fiche projet en montre l'état. Un projet
se **reprend** depuis ce dossier (« Reprendre un projet », plus bas). Son mot de passe et le
changement de sa clé se règlent à l'écran (« Partager un projet », plus bas).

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

La marque `dernier-passage.json`, en clair, porte un compte du système et une date (voir plus bas).

Le fichier de clé et les en-têtes ne portent ni nom, ni titre, ni compte, ni date. Ils portent des identifiants tirés au hasard. Deux projets du
même Espace de travail montrent le même identifiant de clé des projets et la même clé publique de secours : on voit qu'ils vont ensemble.

## Les clés

- **Clé du projet** : 32 octets au hasard, tirés une fois par dossier. Elle ne chiffre jamais un contenu : chaque usage en tire sa propre clé.
- **Clé des projets** : 32 octets au hasard, tirés une fois par Espace de travail. Elle ouvre la clé de chaque projet. Elle n'est que dans la
  base chiffrée (`workspace_meta`, ligne `cle_des_projets`). Elle ne sort ni par un fichier de projet, ni par l'archive à lire, ni par
  l'export des données (complet ou anonymisé), ni par « Tout ce qui la concerne ». Une sauvegarde complète l'emporte, avec la base.
- Changer le mot de passe de l'Espace de travail ne change rien dans les dossiers. **Renouveler aussi la clé des données** change la clé des
  projets et celle de chaque dossier (« Renouveler toutes les clés », plus bas).
- La ligne `cle_des_projets` garde aussi, sous `former`, les clés des projets d'avant. Elles ne ferment plus rien. `opens: false` : remplacée par
  un renouvellement ; elle lit seulement ce que d'anciens rattachements ont laissé. `opens: true` : remplacée après le retour à une
  sauvegarde ; elle ouvre encore un dossier sans preuve.

## Le fichier de clé : `.project-os/cle-<folderId>.json`

```json
{
  "format": "project-os/project-key",
  "formatVersion": 2,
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

Les octets sont en base64. `recovery` et `password` valent `null` s'il n'y en a pas. Aucun autre champ n'est admis. Une version supérieure à 2
est refusée sans rien modifier.

**Version 2** (D-619) : même contenu que la version 1, qui se lit toujours. Elle dit aux versions 0.9 de Project OS que les copies du dossier ne sont
plus pour elles : sans quoi elles proposeraient la dernière copie qu'elles savent lire, périmée, et prendraient le dossier. Un fichier en version 1 est
réécrit avant la première copie faite après la mise à jour. Aucune enveloppe ne change : `lien` garde son `1`, le mot de passe n'est pas à redonner.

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

## Partager un projet

« Partager ce projet… », sur la carte « Dossier du projet ». Code : `keys.ts` (`setPassword`, `renew`), `deposit.ts` (`changeKey`).

| Geste | Ce qui change | Ce que garde une personne qui avait l'ancien mot de passe |
|---|---|---|
| Choisir ou changer le mot de passe | la seule enveloppe `password` ; même règle que celui de l'Espace de travail | la clé du projet, si elle a gardé un ancien fichier de clé : elle ouvre aussi les copies à venir |
| Retirer le mot de passe | cette enveloppe disparaît | la même chose |
| « Changer la clé du projet » | clé neuve, enveloppes refaites, mot de passe nouveau ou aucun ; une copie fermée avec elle est faite tout de suite | les copies d'avant, qu'elle pouvait déjà lire ; aucune copie faite après |

- Le mot de passe n'est ni gardé, ni écrit au Journal. Au changement de clé, celui du moment est refusé. Un plus ancien ne peut pas être
  reconnu : l'écran demande donc un mot de passe qui n'a jamais servi pour ce projet.
- Les deux gestes ne commencent que si le dossier répond et porte le bon fichier de clé ; sinon rien ne change, et c'est dit.
- La base est écrite d'abord, puis le fichier du dossier est remplacé d'un coup. Coupure entre les deux : le dossier garde l'ancien fichier et les
  copies qu'il ouvre ; le nouveau est posé au passage suivant, et l'écran le dit (`sharing.waiting`). Coupure avant la nouvelle copie : celles
  d'avant s'ouvrent avec le nouveau fichier de clé, et l'état reste « pas à jour » jusqu'à ce que la nouvelle soit faite, même après un arrêt.
- 64 changements au plus par dossier. Au-delà, le geste est refusé et dit quoi faire : ramener le projet dans l'Espace de travail, puis le ranger de
  nouveau, ce qui tire une clé neuve.
- Les copies d'avant quittent le dossier à leur tour, quand trois plus récentes existent. D'ici là, qui a gardé l'ancienne clé les ouvre ; l'écran le dit.
- Ce geste ne change pas la clé des projets : une personne qui garde une ancienne sauvegarde de l'Espace de travail ouvre encore ce projet. Pour elle,
  il faut le geste suivant.
- Les documents, comptes rendus et pièces du dossier restent lisibles par qui a accès au dossier. Aucun de ces gestes ne les protège.

## Renouveler toutes les clés

Décision D-506 ; raisons et choix écartés : [`CLE_DES_PROJETS.md`](../conception/CLE_DES_PROJETS.md). Le geste est « Renouveler aussi la clé des
données », au changement du mot de passe, à la réfection et au retrait de la feuille de secours. Code : `projects-key.ts` (`renewEveryKey`), appelé par
`workspace/key-renewal.ts`.

- **Tout ou rien.** La clé des projets et celle de chaque dossier sont tirées dans la copie rechiffrée de la base, avant qu'elle prenne la place de
  l'ancienne. Les anciens dossiers et les projets à la corbeille changent aussi. Les enveloppes sont refaites pour la feuille du moment.
- **Les dossiers suivent**, un par un : fichier de clé, puis copie neuve, relue. `project_copy_keys.renewal` vaut `due` jusque-là, puis `done`. L'écran
  nomme ceux qui restent et pourquoi (`projectcopy.keys`), même après un arrêt. Un dossier absent garde l'ancien fichier et ses copies ; rien de
  neuf n'y est posé sous l'ancienne clé.
- **Une copie ne compte que fermée avec la clé d'aujourd'hui** (`project_copies.key_id`). Un dépôt en cours pendant le geste est arrêté ; sa copie, si elle
  est arrivée, est inscrite et part à son tour.
- **Le mot de passe d'un projet disparaît** : Project OS ne le connaît pas. L'écran nomme les projets avant, puis les signale jusqu'à un nouveau
  mot de passe ou « Je ne le partage plus » (`password_dropped_at`).
- **Projet qui a déjà 64 anciennes clés** : geste refusé avant toute écriture, avec son nom. À la corbeille ou dans un ancien dossier, il ne bloque
  rien : les 64 plus récentes sont gardées.
- **Dossier tenu à plusieurs (D-538)** : seul l'ordinateur que la fiche nomme y dépose la copie du projet et en a la clé. Les autres n'y déposent rien.
- **Dossier tenu par un autre Espace de travail** : laissé tel quel et nommé à part. Seule la personne qui le tient peut en changer la clé.

Ce qui reste lisible pour une personne écartée : les copies faites avant, les documents en clair, et un dossier absent tant qu'il n'est pas revenu.

## Un fichier chiffré

Une ligne JSON en clair, terminée par un saut de ligne, puis des blocs.

```json
{"format":"project-os/project-sealed","formatVersion":1,"kind":"state","id":"uuid","folderId":"uuid","projectId":"uuid","keyId":"uuid","salt":"32 octets, base64","cipher":"aes-256-gcm","chunkBytes":1048576,"compression":"gzip"}
```

- `kind` : `state` pour la copie complète, `version` pour l'ancienne version d'un document (« Les anciennes versions »). Un genre inconnu est dit « plus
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

Écart avec un fichier `.posprojet` ordinaire, sans effet sur sa lecture : le contenu est fabriqué par morceaux, donc le corps a ses membres
dans l'ordre `tables`, `method`, `files`, `notCarried`, `meta`, et le `gzip` est fait de deux membres à la suite (en-tête, corps). La copie ne
cherche pas les fichiers du projet sur le disque : tous y portent `presentAtOrigin: "unreachable"`.

**Bornes de la copie** (`PROJECT_COPY_LIMITS`) : 128 Mio de contenu, 500 000 lignes, 400 000 par table. Le fichier chiffré est mesuré avant tout
déchiffrement, et la décompression s'arrête à la même borne. Les listes et les valeurs du contenu sont comptées avant d'être décodées. Première ligne : 4 Kio. Blocs de 4 Kio à 4 Mio. Au-delà, la copie est refusée en
entier et le refus est dit : **jamais de copie coupée**, et la copie d'avant reste.

**Mesuré** (session Linux à 4 cœurs, projet d'essai de 5 000 éléments et 60 000 événements, 16 Mio de contenu, 0,4 Mio dans le dossier) :
0,9 s pour fabriquer, écrire, relire et déchiffrer la copie, et 40 ms au plus sans que la partie locale réponde. Temps ajouté à la fermeture :
0,01 s si rien n'a changé, 0,85 s avec une copie à faire, 0,03 s si le dossier est absent. Un contenu de 113 Mio, près de la borne : 7 s, et
0,1 s au plus sans répondre. Non mesuré sous Windows ni sur un vrai serveur.

## Le dépôt

**Noms.** `.project-os/copie-<poste>-<id>.project-os`. `<poste>` : 12 chiffres hexadécimaux, empreinte de l'identifiant du poste et du dossier
(deux dossiers ne disent pas qu'ils servent au même ordinateur). `<id>` : l'identifiant du fichier chiffré. Deux postes n'écrivent donc
jamais le même fichier. Seuls ces noms exacts comptent : une copie en double faite par OneDrive (« … (1) », « …-PC2 ») n'est ni lue ni effacée.

**Quand** (`COPY_TIMES`, durées proposées) :

| Moment | Durée | Pourquoi |
|---|---|---|
| après le dernier changement du projet | 2 min | une série de petites modifications ne fait qu'une copie, jamais pendant la frappe |
| travail sans pause | 30 min, au premier calme de 10 s | borner ce qui manquerait dans le dossier |
| copie interrompue par du travail, même dans un autre projet | au premier calme de 10 s | la copie doit montrer un seul état de la base |
| projet quitté, dossier choisi ou revenu | 2 s | le geste en cours finit d'abord |
| fermeture de l'Espace de travail ou de l'application | 5 s au plus ; un dossier qui ne répond pas en 0,5 s est laissé | au-delà, on croit l'application bloquée |
| verrouillage, veille | 2 s au plus | le système n'attend pas |
| après l'ouverture | 15 s | rendre l'écran d'abord |
| Espace de travail mis à jour par une version plus récente | comme après l'ouverture | la copie d'avant ne porte pas tout ce que cette version sait lire (`project_copies.structure`, D-619) |
| copie en attente | 10 min, ou dès que le dossier répond | ne pas harceler un serveur absent |
| alerte à l'écran | 3 jours sans copie d'un changement | un week-end débranché n'est pas une alerte |

Rien n'est copié si l'historique du projet n'a pas avancé, ou si le contenu est le même. Un seul dépôt à la fois. Une opération en
plusieurs étapes est attendue : ce qui peut encore être annulé n'est jamais copié. Ce qui n'est pas fini à la fermeture est abandonné, et
repris à l'ouverture suivante. **À la fin d'une session Windows, aucune copie n'est tentée** : le système n'attend pas ; elle se fait aussi à
l'ouverture suivante.

**Comment.** Le projet est lu dans une même vue de la base, par tranches. Le fichier est écrit sous un nom provisoire, vidé sur le disque,
publié d'un geste sans rien remplacer, puis **relu dans le dossier, déchiffré et contrôlé en entier** : alors seulement l'écran dit « à jour ».
Il est inscrit dans la base avant d'être écrit : un arrêt au milieu ne laisse pas un fichier inconnu. Le nom provisoire porte l'empreinte du
poste (`provisoire-copie-<poste>-<id>.project-os.project-os-tmp`) : un arrêt brutal peut en laisser un, que ce poste retire au passage
suivant. Aux passages suivants, seules sa présence et sa taille sont contrôlées ; le bouton « Mettre à jour la copie maintenant » relit tout.

**Par où.** Tout accès au dossier passe par le programme à part des dossiers partagés (`src/backend/shared`, D-490), que l'application arrête
quand un serveur se tait. Il ne reçoit ni clé ni contenu en clair : la copie est chiffrée d'abord dans le dossier de passage de l'Espace de
travail (`.passage`, vidé à la fin de chaque geste), puis portée dans le dossier ; la relecture fait le chemin inverse. Il faut donc sur
l'ordinateur la place d'une copie. Un silence est une attente, jamais une copie perdue. Un fichier qui semble absent n'est dit disparu
qu'après un nouveau contrôle du dossier.

**Combien.** Trois copies par Espace de travail. Seule part une copie que cette base a posée, inchangée, et dont le dernier événement est
dans son historique. Après un effacement définitif depuis la corbeille, quel qu'en soit le genre, toutes les copies d'avant partent dès que la
suivante est relue. Une copie de ce poste que la base ne suit plus (publiée après coup par un geste abandonné) est relue, inscrite de nouveau, et
part à son tour.

**Deux suites différentes** (deux ordinateurs, ou une ancienne sauvegarde rouverte). Une copie dont le dernier événement est inconnu ici est
montrée, avec sa date et son auteur. Rien n'est fusionné, choisi ni retiré par le dépôt : la personne choisit en ouvrant le dossier.

**Marque de passage** : `.project-os/dernier-passage.json`, en clair, 4 Kio au plus.

```json
{ "format": "project-os/project-holder", "formatVersion": 1, "folderId": "uuid", "account": "compte du système", "stationTag": "12 hex", "at": "ISO 8601" }
```

Écrite à chaque dépôt, et une fois par jour au plus sinon. Celle d'avant une reprise du dossier est remplacée ; celle d'une version plus
récente est laissée. Elle nomme le compte du système, jamais l'ordinateur (D-471). **C'est un avis, pas une
protection** : chacun peut l'écrire, et elle n'empêche personne d'ouvrir le projet.

**Retrait.** Projet effacé pour de bon : la clé, toutes ses copies, même posées par un autre poste, et la marque partent, y compris des
anciens dossiers que la base connaît. Un dossier absent est repris à son retour. Projet ramené dans l'Espace de travail : seulement ce que
cette base a posé ; s'il reste une copie inconnue, le fichier de clé reste avec elle. Le dossier n'a alors plus de fiche : effacer ensuite le
projet n'y retire plus rien, et l'écran invite à le faire soi-même. Un fichier au nom inconnu n'est jamais effacé.

## Les anciennes versions

`.project-os/versions/<64 signes>.project-os` (D-500, `modules/projectcopy/versions.ts`). Chaque version enregistrée d'un document, son fichier
d'origine et les versions d'une suite mise de côté y sont, un fichier par contenu, du genre `version`. L'Espace de travail les garde dans son
magasin et fait foi ; le dossier en porte un second exemplaire.

**Le nom** est un HMAC-SHA-256 de l'empreinte du contenu, avec une clé dérivée de celle du projet (`nom-version`, dossier, projet, clé). Il ne dit
rien sans elle. Un contenu cité deux fois est déposé une fois. Après un changement de clé, les fichiers déjà là gardent leur nom et s'ouvrent
avec l'ancienne clé, que le fichier de clé conserve ; si elle en sort, ils sont refaits.

**Quand** : juste après la copie du projet, une minute au plus à la fois, puis ce qui attend des autres projets. Le dépôt laisse la place à tout
geste sur ce dossier. À la fermeture, aucune version n'est commencée : l'Espace de travail a tout, la suite se reprend à l'ouverture. Seuls
partent, dans le même temps, les fichiers des versions effacées. Un fichier que le dossier refuse n'arrête pas les autres, qui
passent ensuite avant lui. Le dossier est relevé une fois par ouverture, puis une fois par jour, et à chaque « Mettre à jour la copie maintenant ».

**Une version n'est comptée** qu'une fois relue dans le dossier, déchiffrée et comparée à son empreinte. La ligne (`project_copy_versions`) est
inscrite avant l'écriture : après un arrêt au milieu, un effacement sait encore quoi retirer. Un fichier qui manque est redéposé. Une version que le
contrôle des fichiers dit abîmée dans l'Espace de travail est reprise du dossier, si son fichier y est bon,
même posé sous un ancien rattachement de ce dossier.

**Reprise sur un autre poste** : la copie du projet donne les empreintes, le nom se calcule. Chaque fichier est relu, contrôlé, puis rangé dans le
magasin, en arrière-plan. L'écran dit d'abord combien viendront, et combien l'autre poste n'avait pas encore déposées.

**Retrait** : au moment d'un effacement définitif, tous les noms que les contenus effacés ont pu recevoir, avec chaque clé du projet, sont notés
(`gone:<nom>`, sans rien de la version), sauf si autre chose cite encore ce contenu. Ces fichiers partent au passage suivant, même si cette base ne les avait jamais inscrits. Les noms sont
encore cherchés 30 jours : une synchronisation peut les remettre. Projet effacé : toutes les siennes partent, même posées par un autre
poste. Projet ramené dans l'Espace de travail : celles que cette base a inscrites. Une version encore citée ne quitte le dossier qu'une fois son
contenu relu en entier dans l'Espace de travail, rapporté du dossier s'il le faut. Ce qui ne peut pas l'être y reste, avec le fichier de clé.
« Retirer les anciennes copies » suit la même règle, et le dit.

**Limites** :

- Un fichier abîmé après son contrôle n'est vu que le jour où il est relu : à la reprise, sur un autre poste.
- Une version illisible des deux côtés est comptée à part à l'écran. Elle n'est relue qu'à la demande, à une ouverture ou le lendemain.
- Dossier introuvable, quitté par « Reprendre sans le dossier… » : une version effacée ensuite y reste, jusqu'à ce que ce dossier
  soit repris ici ou le projet effacé. De même
  pour celle qu'un poste a effacée après qu'un autre a repris le dossier : il n'y écrit plus.
- Un lien ou un fichier nommé `versions` n'est ni suivi ni retiré : aucune version n'est déposée, et le reste continue.
- Dossier des documents commun (D-33) : les versions qu'un projet y avait avant d'avoir son propre dossier y restent, en clair, et ne sont pas
  déposées. L'écran dit que ces versions ne sont pas sur cet ordinateur, et où elles peuvent être.
- Une version commencée va jusqu'au bout, sauf geste ou fermeture : très grosse sur un partage lent, elle retient d'autant la copie automatique
  des autres projets.
- Le nombre de fichiers, leur taille et leur date se voient.
- Un effacement ne retire pas ce qu'un serveur garde dans ses propres sauvegardes.

## Reprendre un projet

« Ouvrir le projet d'un dossier… » (accueil, « Projets », Fiche projet). Code : `take-over.ts`, `survey.ts`. Trois appels, sans mémoire de l'un à
l'autre ; seul le dernier écrit.

1. **Regarder** (`projectcopy.look`) : la fiche dit le projet ; la marque de passage, le dernier compte et sa date ; le fichier de clé, les preuves
   possibles. Rien n'est déchiffré : la date de la copie n'est connue qu'après l'ouverture.
2. **Ouvrir** (`projectcopy.open`) avec la clé de cet Espace de travail si elle ouvre, sinon le mot de passe du projet ou la feuille de secours.
   Une preuve n'est jamais gardée, ni écrite au Journal. Une copie signée par un inconnu n'est lue en entier qu'après l'accord de la personne,
   qui voit le repère du signataire. Chaque copie passe ensuite tous les contrôles d'un fichier reçu (`POSPROJET.md`).
3. **Reprendre** (`projectcopy.take`) : tout est relu et contrôlé de nouveau ; la fiche passe à cet Espace de travail ; puis une seule transaction
   écrit le projet, son dossier, sa clé et le motif. Un échec avant la fin remet la fiche d'avant. Si le dossier est parti entre-temps, la reprise
   reste notée comme pas finie (`project_takes_begun`) : elle se refait, et le motif est de nouveau demandé.

| La copie, comparée à ce qui est ici | Ce qui est proposé |
|---|---|
| projet inconnu ici | il est créé avec son identifiant et sa méthode, à sa version |
| elle contient tout l'historique d'ici, et plus | elle met le projet à jour ; continuer sans elle est refusé |
| chacune a des événements que l'autre n'a pas | les deux sont montrées, avec leurs dates et ce que chacune a de plus ; rien n'est choisi d'office |
| plus ancienne, ou déjà connue | elle n'est pas montrée |
| faite par un inconnu, pas encore reconnu | rien n'est choisi d'office ; continuer sans elle demande de le dire |

**Deux suites.** Celle qui n'est pas choisie reste dans le dossier. Si c'est celle d'ici, sa copie y est d'abord écrite et relue. Ses événements
restent au Journal chaîné, dont rien n'est jamais retiré, mais ne comptent plus dans le projet (`project_events_aside`). Le même geste rouvre
cette copie, « mise de côté », et peut la faire continuer.

**Suppression définitive et copies mises de côté.** Quand la personne supprime quelque chose pour de bon dans le projet, l'écran la prévient,
puis toutes les copies mises de côté jusque-là quittent le dossier : elles le contiennent peut-être encore. Leur suite ne se reprend plus
(`dropped`), même si le dossier est absent à ce moment-là ; ses copies partent alors à son retour. Une copie tenue par un autre programme est
dite sur la carte du dossier, et un nouvel essai a lieu dix minutes plus tard. Le dossier vu en entier sans elles, le retrait est fini : une
copie posée ensuite par un poste qui suit encore cette suite est la sienne, elle reste et se montre. Leurs lignes restent au Journal, sauf le
contenu supprimé, et leurs fichiers dans l'Espace de travail jusqu'à l'effacement du projet. Restent dans le dossier : la copie d'un autre poste
que la personne a choisi de ne pas reprendre, car elle porte un travail que rien d'autre ne garde ici ; les copies d'un ancien dossier, ou d'un
dossier repris par un autre, que l'écran nomme avant la suppression ; et les copies mises de côté quand la suppression vient de la suite reprise,
car l'avertissement n'a été montré que sur l'autre poste.

Ce qu'une copie ne porte jamais reste sur le poste, et l'écran le compte avant le choix : liens avec un autre projet, brouillons tirés d'un
enregistrement et place du fichier d'un import (`project_rows_aside`, remis en place si la suite revient), temps, notes privées, affectations et
enregistrements des éléments retirés. Les documents que seule cette suite connaît ne sont pas copiés : leurs fichiers restent où ils sont, et ceux
de l'Espace de travail sont inscrits (`project_files_aside`) pour ne pas passer pour des fichiers sans propriétaire. Tout part avec l'effacement
du projet.

Une version enregistrée fait exception : les deux suites donnent le même numéro, donc le même nom, à deux versions différentes. Le fichier de celle
qui part est renommé `files/documents/<document>/a-part/<version>` après la transaction, et reprend sa place si sa suite revient. Il n'est déplacé
que reconnu à son contenu. Une coupure, ou un fichier retenu par un autre programme, est rattrapée peu après, ou à l'ouverture suivante, avant la
vérification des fichiers. Avec un dossier de documents commun, la version qui revient y est déposée, sans rien y remplacer.

**Suppressions définitives.** Faite dans la suite reprise, elle est rappelée avant le choix, avec le titre, puis s'applique ici : le contenu et
ses traces au Journal partent, puis ses fichiers, même ceux d'une version gardée à part. Une ligne protégée (référence de planning, version, compte
rendu) n'est retirée ou retouchée que de ce qui citait l'élément ; tout autre écart fait refuser la copie. Ce que ce poste seul avait attaché à l'élément (notes privées, temps, enregistrements) n'est pas effacé : l'écran le
compte, et l'effacement du projet l'emporte. Faite ici alors que
la copie choisie contient encore l'élément, elle est rappelée avant le choix, avec le titre : il reviendra. Un projet supprimé pour de bon ici ne
peut plus y revenir.

**Fichiers.** Aucun n'est copié ni déplacé : ceux du dossier sont rattachés par leur contenu. Un fichier absent est nommé. Les anciennes versions
des documents sont reprises du dossier en arrière-plan. D'ici là, et pour celles que l'autre poste n'a pas déposées, la sauvegarde ne les réclame pas.

**Qui tient le projet.** La fiche nomme l'Espace de travail. Reprendre le dossier d'un autre demande un motif, écrit au Journal et vu par l'autre s'il
revient. À son contrôle suivant, le poste d'avant voit que la fiche a changé : il ne dépose plus, le dit, et garde tout ce qu'il a.

**La clé reste la même** après une reprise : le poste d'avant peut donc encore lire les copies suivantes, s'il a accès au dossier. « Changer la clé du projet »
l'en empêche. L'enveloppe de secours devient celle du nouvel Espace de travail : la feuille de l'ancien n'ouvre plus ce fichier de clé.

**Refusés** : projet à la corbeille, donné, prêté ou rendu ; copie abîmée, d'un autre dossier ou d'une autre clé ; postes de versions différentes,
avec la version à installer et sur quel poste ; plus de 200 copies ou de 6 suites différentes : elles ne sont pas toutes regardées, et c'est dit.

## La base est la référence

La base garde le fichier de clé voulu (`project_copy_keys`). Celui du dossier n'en est qu'un exemplaire.

| Trouvé dans le dossier | Ce que fait l'application |
|---|---|
| rien | le fichier est réécrit |
| le fichier voulu | rien |
| un contenu que cette base a déjà voulu, une clé qu'elle a déjà remplacée, ou le fichier voulu sans une de ses enveloppes | remplacé par celui d'aujourd'hui |
| un fichier inconnu, que la clé des projets ouvre et dont le sceau est bon | laissé ; « plus récent que cet Espace de travail » (`ahead`) |
| un fichier bien formé, pour ce dossier, dont ni la clé ni la clé des projets ne sont connues ici | laissé ; **aucune copie n'est faite** avant un geste (`unknown`) |
| toute autre chose (enveloppe changée ou ajoutée, autre projet, fichier abîmé, lien, version plus récente) | laissé, dit, jamais suivi ni remplacé |

Dès que la base a une clé pour ce dossier, les copies sont fermées avec elle, quoi que porte le dossier. Une exception : le dossier porte une
**autre** clé, que la base ne connaît pas (`ahead`, `unknown`). La clé a été changée depuis l'état où la base est revenue : aucune copie n'est
faite avec l'ancienne avant le geste de la personne. Une clé n'est tirée que si le dossier
est là et n'en a pas déjà une. Sinon rien n'est tiré, donc aucune copie ne peut être faite avant un geste de la personne. Dans tous ces cas, le
projet est nommé d'après la base (`pending`), avec la raison.

**Base plus ancienne que le dossier** (poste remis dans un état antérieur) : l'état `ahead` se règle par un geste de la personne (`adopt`). La clé
et le mot de passe du projet sont repris, les deux autres enveloppes sont refaites d'après la base, et les clés que la base avait sont
gardées. Pour une clé connue des deux côtés, la base l'emporte : une autre valeur fait refuser le fichier. La reprise refuse aussi un fichier
qui porterait à plus de 63 le nombre d'anciennes clés : il reste de quoi changer la clé. Si la base est d'avant la clé des projets, il faut en plus la feuille de secours.

**Clé inconnue** (`unknown`). Deux gestes. Ouvrir ce dossier avec la feuille de secours ou le mot de passe du projet : tout revient, sous une clé neuve, sans mot de passe. Sinon « Remettre le bon
fichier » : l'autre est mis de côté, et le projet reçoit une clé neuve sous une clé des projets neuve, sans mot de passe. La clé de la base n'est
jamais reposée telle quelle : elle est peut-être celle qu'un renouvellement avait remplacée.

**Clé des projets d'une base revenue en arrière.** Refermer un dossier avec elle annulerait un renouvellement. Une neuve est donc tirée ; les clés de
dossier et les mots de passe restent :

- à la première ouverture d'une base sortie d'une sauvegarde : marque `cle_des_projets_a_tirer`, écrite dans la base de la sauvegarde, ou par la
  migration `projectcopy.0005_renewal` si la sauvegarde est plus ancienne ;
- à la reprise d'un dossier fermé avec une clé des projets inconnue, s'il est ou a été à cet Espace de travail.

Un dossier qui s'ouvre avec la clé des projets d'avant une restauration est signalé : une autre personne a pu la garder.

**Un fichier inconnu sert à lire, jamais à fermer** (`onlyReads`). Une preuve l'ouvre, mais aucune clé d'ici, alors que le dossier ou le projet est ou a
été à cet Espace de travail, que l'enveloppe est faite pour sa feuille, ou que le fichier cite une de ses clés des projets. Il peut venir d'une personne
écartée, qui le ferme avec une clé à elle. La reprise lit donc les copies avec lui, puis donne au dossier une clé neuve ; le mot de passe est à
redonner. La suite d'ici gardée à part est déjà fermée avec cette clé neuve. Ni la fiche du dossier ni les numéros écrits dans le fichier ne sont crus.

**Sauvegarde restaurée par Project OS** : elle ne rend jamais les dossiers. Le projet reprend le sien sous un nouvel identifiant, donc avec un
nouveau fichier de clé. L'ancien reste à côté ; `former` rend les clés de ces anciens fichiers que l'on sait ouvrir. Ceux que la base connaît sont lus d'abord, puis 32 autres au plus ; s'il en reste, c'est dit.
Une sauvegarde restaurée « comme copie » ne dépose rien tant que la personne n'a pas repris un dossier.

**Dossier repris sans lire ses copies** (« Retrouver le dossier… » sur un dossier dont le fichier de clé manque, ne se lit pas, ou ne s'ouvre par aucune preuve) : nouvel
identifiant aussi. L'ancien fichier de clé et ses copies restent, car eux seuls permettent à la personne d'avant de les relire. Rien ne les retire tout seul. L'écran propose de les
effacer, une fois la copie d'aujourd'hui relue, en disant ce qui sera perdu.

**Clé de secours créée, refaite ou retirée** : l'enveloppe de chaque dossier est refaite dans la même opération que celle de l'Espace de travail,
puis posée. Un dossier absent est nommé et mis à jour à son retour.

## Ce qui reste fragile

- **Retour à une ancienne copie.** Qui peut écrire dans le dossier peut remettre une copie d'avant, ou tout effacer. Une copie ancienne est
  authentique : seules sa date et la tête de son Journal, lues après ouverture, disent son âge.
- **Ancienne feuille.** Refaite ou retirée, elle ouvre encore un ancien fichier de clé gardé ailleurs, et avec lui les copies présentes et à venir
  tant que la clé du projet n'est pas renouvelée. Elle ouvre aussi les fichiers de clé laissés par d'anciens rattachements, et un dossier
  absent jusqu'à son retour.
- **Ancienne sauvegarde de l'Espace de travail.** Qui en garde une, avec son mot de passe ou la feuille qui l'ouvre (D-501), a la clé des projets : il ouvre
  les dossiers auxquels il a accès jusqu'à « Renouveler aussi la clé des données ». Après, il garde ce qui est dit dans « Renouveler toutes les clés ».
- **Projet inconnu de cette base, avec un faux fichier** ouvert par un mot de passe, ou par une feuille refaite depuis la sauvegarde. Rien ne le distingue du dossier d'un autre Espace de travail :
  l'écran dit qu'il est tenu par un autre et demande un motif.
- **Retour à une sauvegarde d'avant un renouvellement**, alors qu'un dossier était absent pendant ce geste : rien ne montre que sa clé devait
  changer. Renouveler de nouveau.
- **Ancien fichier de clé remis dans le dossier**, après un changement de clé. L'Espace de travail qui l'avait changée remet le sien, ou garde sa
  clé en reprenant le projet. Un autre Espace de travail qui reprend le projet à ce moment-là reçoit l'ancienne clé : l'écran compte les copies
  faites avec une autre (`otherKey`) et conseille de changer la clé après la reprise. S'il ne reste aucune copie récente, rien ne le montre. De
  même, une base et un dossier revenus **ensemble** au même état d'avant s'accordent : rien ne dit que la clé avait changé.
- **Base remise telle quelle dans un état d'avant** (image du poste, copie de ses fichiers ; pas une sauvegarde restaurée par Project OS, qui prend
  une clé neuve), alors que le fichier de clé du dossier manque ou est abîmé : la base ne peut pas savoir que sa clé avait été changée, et dépose
  avec l'ancienne. Après un tel retour, changer de nouveau la clé des projets partagés.
- **Fichier de clé rempli de fausses anciennes clés** par qui avait le mot de passe : la reprise l'accepte jusqu'à 64, et la clé ne peut alors plus
  être changée. Ramener le projet dans l'Espace de travail, puis le ranger de nouveau, tire une clé neuve ; le refus le dit.
- **Mot de passe du projet.** Qui le connaît, comme qui a une ancienne feuille et un ancien fichier de clé, a la clé : il peut fabriquer un fichier de clé au sceau juste, avec un autre mot de passe. La base ne
  le suit pas, mais le dit « plus récent » : le geste de reprise doit le rappeler. Il ne peut pas signer une copie à la place du poste.
- **Copie lue sans base.** Avec la feuille ou le mot de passe seuls, rien ne prouve qui a signé : l'application montre le nom et le repère du
  signataire, et la personne les reconnaît ou non.
- **Place occupée.** Un fichier étranger ou illisible à la place du fichier de clé n'est pas remplacé. Si la base a déjà une clé, les copies
  restent lisibles par l'Espace de travail, mais ni par la feuille ni par le mot de passe. Si elle n'en a pas encore, aucune copie n'est faite.
  L'écran le dit dans les deux cas. « Remettre le bon fichier » garde l'autre à côté (`cle-mise-de-cote-…json`), sans le détruire.
- **Dossier et base perdus**, sans feuille ni mot de passe de projet ni sauvegarde : la copie chiffrée est irrécupérable.
- La clé et la copie déchiffrée passent par la mémoire de l'application ; JavaScript ne permet pas de les y effacer à coup sûr.
