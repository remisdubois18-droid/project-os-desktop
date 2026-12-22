# Dossier partagé qui ne répond plus : où faire les accès

Page de choix du chantier `partage-coupe`, écrite le 22/12/2026, avant le code. Elle part des mesures de
[DOSSIER_RESEAU_ESSAIS.md](DOSSIER_RESEAU_ESSAIS.md) et applique ses douze règles (D-490).

Chaque point est marqué **[vérifié]** (essai ou lecture du code), **[hypothèse]** ou **[proposition]**.

## La réponse courte

**[proposition]** Les accès aux dossiers partagés passent dans un **programme à part**, un par serveur, que la partie locale
arrête et relance. Une écriture liée à la base se fait en quatre temps, avec un **carnet** sur le disque du poste : la base ne dit
« enregistré » qu'après la réponse du serveur, et un fichier arrivé après un « échec » est retiré au retour du partage.

Un fil de travail ne suffit pas : on ne peut pas l'abandonner. L'essai ci-dessous le montre.

## Ce que l'essai montre

**[vérifié]** Essai du 22/12/2026 sous Linux, Node 22. Un dossier monté par un petit programme (FUSE) prend les demandes puis ne répond
plus, comme un serveur figé.

| Geste, dossier muet | Fil de travail | Programme à part |
|---|---|---|
| La partie locale lit son propre disque, un appel **synchrone** bloqué à côté | 2 ms | 2 ms |
| Même lecture, quatre appels **asynchrones** bloqués à côté | **toujours pas revenue après 4 s** | sans effet |
| Arrêter ce qui est bloqué | `terminate()` **ne revient pas** avant le retour du dossier | ordre donné tout de suite ; arrêt confirmé au retour du dossier |
| En relancer un neuf pendant la panne | possible, l'ancien reste | prêt en 32 ms, l'ancien ne gêne pas |
| Fermer l'application | `process.exit` **reste bloqué** jusqu'au retour | se ferme |
| Au retour : ce qui avait été demandé avant l'arrêt | **le fichier provisoire est écrit après l'abandon** | rien n'est écrit |

Trois raisons d'écarter le fil :

1. Les fils d'un même programme partagent les quatre fils de Node pour le disque. C'est le gel déjà mesuré sous Windows.
2. Un fil bloqué empêche l'application de se fermer. L'Espace de travail resterait verrouillé.
3. Un fil abandonné finit son travail plus tard. La personne a lu « échec », et le fichier apparaît.

**À mesurer sous Windows**, au premier passage du flux « Essai dossier partagé » : les mêmes gestes, avec la coupure muette du relais.
**[hypothèse]** Windows annule l'appel en cours d'un programme arrêté, ou garde ce programme jusqu'au retour. Le choix tient dans les deux cas :
la partie locale ne partage rien avec lui.

## Les solutions comparées

| Solution | Pour | Contre |
|---|---|---|
| A. Rester dans la partie locale, tout rendre asynchrone avec un délai | Peu de code neuf | Quatre appels muets gèlent le disque du poste. On cesse d'attendre, mais l'appel continue. |
| B. Un fil de travail | Se lance vite | Ne s'abandonne pas (voir l'essai). |
| C. Un programme à part, **attendu sans rendre la main** (1 s au plus) | Le code des documents ne change presque pas | L'application gèle à chaque attente. Un serveur lent mais vivant (VPN) serait dit « injoignable » : une copie y prend 0,4 à 3 s par petit fichier. |
| **D. Un programme à part, attendu en rendant la main** | L'application répond toujours. Un serveur lent garde un délai large (30 s de silence). | Les écritures liées à une transaction changent de forme. |

**[proposition]** D.

## Le programme des dossiers partagés

- **Lancement** : comme la transcription, par le processus principal (`utilityProcess`), à la demande de la partie locale.
  `src/backend/process/` offre déjà ce relais (`node.fork`, `node.kill`) et l'échange de demandes et de réponses (`RpcPeer`). Il manque
  l'envoi d'un message au programme lancé : c'est le seul ajout.
- **Un programme par emplacement** (`\\serveur\partage`, ou lettre de lecteur). Un serveur muet ne bloque que le sien.
- **Un seul contrôle « joignable » à la fois** par emplacement : les autres demandes attendent la même réponse (règle 2).
- **Délais, comptés en silence** : 5 s pour un relevé, 30 s pour un morceau de 1 Mo. Tant que le programme avance, rien n'est coupé.
- **Silence trop long** : le programme est arrêté, l'emplacement est dit « ne répond pas ». Les demandes suivantes sont refusées tout de
  suite, et un nouveau contrôle part au plus toutes les 5 s.
- **Programmes qui ne finissent pas** : deux au plus. Ensuite, plus aucun lancement tant qu'aucun n'est fini.
- **Au repos** : arrêté après deux minutes sans demande.
- **Contenus** : ils ne passent jamais par les messages. Le programme copie entre le partage et un dossier de passage de l'Espace de
  travail, et rend taille et empreinte.
- **Gestes entiers, pas appels un à un** : « relever ces fichiers », « apporter ce fichier », « poser ces fichiers sous un nom
  provisoire », « publier », « retirer si l'empreinte est celle-ci », « lister ». Un aller-retour par geste, et les contrôles contre les
  liens restent collés à l'accès qu'ils protègent.

## Écrire un fichier et le dire dans la base

La transaction de la base reste courte et ne contient plus aucun accès au partage.

1. **Carnet.** Sur le disque du poste : quels fichiers vont être posés, où, avec quelle empreinte. Pour un fichier remplacé, son
   ancien contenu est d'abord gardé dans le dossier de passage.
2. **Pose.** Le programme écrit chaque fichier sous un nom provisoire propre au poste, le vide sur le disque, le relit.
3. **Publication.** Sur un ordre séparé, il donne aux fichiers leur vrai nom. Un fichier remplacé doit encore avoir le contenu connu ;
   sinon rien n'est touché et la personne lit que le document a changé.
4. **Base.** La transaction inscrit les lignes. Le carnet est ensuite effacé.

La base fait foi : au retour du partage, ou à l'ouverture suivante, chaque ligne restée au carnet est réglée en regardant si la base
cite le fichier.

| Coupure ou arrêt | La personne lit | Au retour du partage |
|---|---|---|
| Pendant 1 | échec | rien n'a été posé |
| Pendant 2 | échec | noms provisoires de ce poste retirés |
| Pendant 3, réponse jamais reçue | échec : « injoignable, rien n'est enregistré » | la base ne cite pas le fichier : le neuf est retiré, le remplacé retrouve son ancien contenu |
| Entre 3 et 4, ou base refusée | échec | même chose |
| Après 4, avant l'effacement du carnet | enregistré | la base cite le fichier : il reste, le carnet s'efface |

- **Jamais « enregistré » pour un fichier absent** : l'étape 4 n'a lieu qu'après la réponse du serveur à l'étape 3.
- **Un fichier écrit après « échec »** : il peut exister le temps de la panne, car le serveur a pu exécuter un ordre sans répondre. Aucun
  programme ne peut l'empêcher. Il est retiré dès le retour, sauf si quelqu'un l'a modifié : il reste alors, et l'écran le dit.
- **Le carnet est un fichier, pas une table** : dans une opération en plusieurs étapes, la base est tenue par une seule transaction, et
  une annulation effacerait le carnet avec elle. Il est chiffré avec la clé de l'Espace de travail, car il porte des noms de documents.

C'est la forme déjà acceptée pour les pièces jointes (`FolderAccess.place` : noter, copier, inscrire), étendue aux documents.

## Lire

Un service des documents est synchrone et lit la base et le disque dans le même geste. **[proposition]** Avant chaque appel qui touche un
partage, la partie locale demande **un relevé** au programme : présence, date, taille et empreinte des fichiers utiles. Un contenu
nécessaire (aperçu, texte, export) est apporté dans le dossier de passage. Le service travaille ensuite sur ce relevé, sans toucher au
partage. Un fichier absent du relevé est une erreur de programmation : l'appel s'arrête et l'essai le voit. Il n'y a jamais de lecture
directe de secours.

Dossier muet : le relevé dit « injoignable ». Les listes et les fiches s'affichent depuis la base, sans dire qu'un fichier manque (règle 3).

## Opérations en plusieurs étapes

**[vérifié]** Aujourd'hui, `BatchGate` fait attendre toute l'application dans deux cas : un appel lent à l'intérieur d'une opération en
plusieurs étapes, et le début d'une telle opération pendant qu'un appel lent est en cours. Sans changement, un partage muet bloquerait
encore l'application par ce chemin, même avec le programme à part.

**[proposition]**

- Un appel qui attend un partage **sort de la file** pendant l'attente, puis y revient avant de toucher la base.
- **À l'intérieur** d'une opération en plusieurs étapes, le silence toléré est de 1 s. Au-delà, l'opération entière est annulée et ce
  qu'elle avait publié est retiré. Une création de documents en série demande donc un partage qui répond bien.

## Ce qui reste synchrone, et pourquoi

| Accès | Pourquoi |
|---|---|
| L'Espace de travail lui-même, base comprise | SQLite est synchrone. Un Espace de travail posé sur un partage reste signalé et déconseillé. |
| Le dossier de passage et le carnet | Disque du poste. |
| Une exportation, une sauvegarde ou un import vers un endroit choisi une fois | Hors de ce chantier. Les sauvegardes suivent avec `sauvegarde-ensemble`. Limite écrite. |
| La fenêtre « Enregistrer sous » (`shell-handlers.ts`, processus principal) | Regarde si le fichier existe déjà. Même limite. |
| Le texte des chemins (confinement, recoupement) | Ne touche à aucun disque. |

## Un seul passage obligé

- Module neuf « shared » de `src/backend/`. Lui seul connaît le programme.
- `lint:boundaries` refuse `node:fs` dans les fichiers qui servent un dossier partagé (`projectfolder/`, `projectfile/shared.ts`,
  `write.ts`, `list.ts`, `documents/folder.ts`). Les exceptions sont nommées, comme aujourd'hui.
- Un essai de garde complète ce contrôle : l'application entière tourne avec un dossier partagé dont tout accès direct échoue.

## Sécurité

- Le programme est livré **dans** l'archive de l'application, comme la partie locale, et jamais recopié ailleurs : l'archive est contrôlée
  au lancement. Il ne charge aucun module natif. Les moteurs, eux, vivent hors de l'archive, d'où leur empreinte à part.
- Il ne reçoit ni clé, ni mot de passe, ni accès à la base.
- Un dossier qui n'a pas été accepté sur ce poste n'est toujours jamais contacté : le contrôle reste avant l'envoi de la demande.

## Pour les chantiers voisins

- **`etat-depose`** : la copie chiffrée est préparée sur le disque du poste. Le dépôt utilise « poser » et « publier ». Le chantier
  n’appelle que ce module.
- **`sauvegarde-ensemble`** : les mêmes gestes, en file de fond, avec avancement, arrêt et reprise (règle 12). Un second programme par
  emplacement évite qu'une longue copie retarde un contrôle. Il sera ajouté par ce chantier-là.

## Ordre proposé

1. Le module, le programme, les délais, la sortie de file, avec leurs essais.
2. Ce qui est déjà asynchrone : contrôles, fiche, déplacement et retraits d'un dossier de projet, `projets-partages`.
3. Le carnet, puis les écritures : documents, modèles, pièces jointes.
4. Les lectures par relevé.
5. Le contrôle qui interdit un accès direct, puis le passage sur le vrai partage.

Chaque étape laisse l'application en état de marche.

## Accords demandés

1. Le choix D, un programme par emplacement, plutôt que C.
2. Le carnet sur le disque du poste, et la règle « la base fait foi ».
3. Le silence de 1 s dans une opération en plusieurs étapes.
4. Quelques lignes hors des fichiers attribués : `src/backend/app/batch-gate.ts` (sortie de file), `src/main/node-process-host.ts` et
   `src/main/backend-client.ts` (envoi d'un message au programme), `scripts/build.mjs` et `scripts/check-boundaries.mjs`,
   `src/backend/modules/cardfiles/` et `meetings/` (pièces jointes).
