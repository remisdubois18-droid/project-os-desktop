# Dossier partagé qui ne répond plus : où faire les accès

Page de choix du chantier `partage-coupe`, écrite le 22/12/2026, avant le code, acceptée le même jour par la coordination avec les
précisions reportées ici. Où en est le code : voir « Ordre et état ». Elle part des mesures de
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

**[vérifié] Sous Windows** (vrai partage SMB, coupure muette, passage 51168059144 du flux « Essai dossier partagé ») :

| Geste | Constaté |
|---|---|
| Arrêter un programme bloqué dans une écriture | **pas fini après 20 s** : Windows le garde tant que le serveur se tait |
| Programme neuf prêt, puis une écriture sur le disque du poste | 0,6 s ; l'ancien ne gêne pas |
| Au retour du partage | rien sous le vrai nom ; le provisoire reste, à retirer |
| Fermer l'application pendant ce temps | 30 ms |
| La relancer aussitôt | 150 ms |
| Mise à jour : renommer `electron.exe` | possible tout de suite |
| Mise à jour : le réécrire sur place | **refusé** (`EBUSY`) pendant 15 s, dernier essai avant le retour du partage |

La relève ne dépend donc jamais de la fin de l'ancien programme, et leur nombre est borné. **[hypothèse]** L'installateur renomme les
fichiers avant de les remplacer : une mise à jour pendant une panne passe. À essayer avec le vrai installateur.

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
- **Programmes qui ne finissent pas** : deux au plus par emplacement, huit en tout. Ensuite, plus aucun lancement tant qu'aucun n'est fini.
- **Au repos** : arrêté après deux minutes sans demande.
- **Contenus** : ils ne passent jamais par les messages, sauf les petits fichiers de l'application (fichier de clé d'un projet, déjà
  chiffré : `small-files.ts`, 64 Kio). Le programme copie entre le partage et un dossier de passage de l'Espace de
  travail, et rend taille et empreinte.
  Un projet partagé que l'on regarde y est ainsi copié en entier, tel qu'il est sur le partage, le temps du geste : 64 Mo au plus,
  retiré aussitôt. Après un arrêt brutal, il l'est à l'ouverture suivante de l'Espace de travail.
- **Gestes entiers, pas appels un à un** : « relever ces fichiers », « apporter ce fichier », « poser ces fichiers sous un nom
  provisoire », « publier », « retirer si l'empreinte est celle-ci », « lister ». Un aller-retour par geste, et les contrôles contre les
  liens restent collés à l'accès qu'ils protègent.

## Écrire un fichier et le dire dans la base

**[vérifié]** Les services des documents lisent, contrôlent et écrivent d'un trait, avec beaucoup de contrôles. Les réécrire un à un aurait
été long et risqué. Ils sont donc menés, tels quels, sur une **vue** du partage tenue sur le disque du poste.

1. **Essai.** Le geste est mené dans une transaction annulée à la fin. Un fait qui manque (ce fichier est-il là, que contient-il ?)
   l'arrête ; le programme à part l'apporte, et le geste recommence. Ce qu'il écrit reste dans la vue.
2. **Carnet.** Dans l'Espace de travail (`.carnet`), hors des sauvegardes : quels fichiers vont être posés, où, avec quelle empreinte.
   L'ancien contenu d'un fichier remplacé y est gardé.
3. **Pose.** Le programme écrit chaque fichier sous un nom provisoire propre au poste, le vide sur le disque, le relit.
4. **Publication.** Sur un ordre séparé, il donne aux fichiers leur vrai nom. Le partage doit être resté tel que l'essai l'a vu ; sinon tout
   est remis et le geste est refait, trois fois au plus.
5. **Base.** Le geste est refait à l'identique : mêmes identifiants, même heure, mêmes fichiers. La transaction inscrit les lignes **et la
   preuve** que le carnet attend (`ecriture_partagee:…` dans `workspace_meta`). La ligne du carnet est ensuite retirée.

La base fait foi : au retour du partage, ou à l'ouverture suivante, chaque ligne restée au carnet est réglée en cherchant sa preuve.

| Coupure ou arrêt | La personne lit | Au retour du partage |
|---|---|---|
| Pendant 1 ou 2 | échec | rien n'a été posé |
| Pendant 3 | échec | noms provisoires de ce poste et dossiers vides retirés |
| Pendant 4, réponse jamais reçue | échec : « injoignable » | pas de preuve : le neuf est retiré, le remplacé retrouve son ancien contenu |
| Entre 4 et 5, ou base refusée | échec | même chose |
| Après 5, avant le retrait de la ligne | enregistré | la preuve est là : le fichier reste, la ligne est retirée |

- **Jamais « enregistré » pour un fichier absent** : l'étape 5 n'a lieu qu'après la réponse du serveur à l'étape 4.
- **Un fichier écrit après « échec »** : il peut exister le temps de la panne, car le serveur a pu exécuter un ordre sans répondre. Aucun
  programme ne peut l'empêcher. Il est retiré dès le retour, sauf si quelqu'un l'a modifié : il reste alors, et le Journal le dit.
- **Le carnet est un fichier, pas une table** : dans une opération en plusieurs étapes, la base est tenue par une seule transaction, et
  une annulation effacerait le carnet avec elle. Il est chiffré, avec une clé tirée au hasard et gardée dans la base (D-485).
- **Un seul poste règle le carnet** : celui qui tient le verrou de l'Espace de travail (`requireLockOwned`).
- **Plusieurs écritures du même fichier dans une opération annulée** sont défaites la dernière d'abord.
- **Le dossier est reconnu avant d'être touché** : le même chemin peut mener à un autre partage. Sous Windows, il l'est au numéro de série
  du disque ou du partage et à son propre numéro ; à défaut de l'un des deux, à sa date de création. Absent ou remplacé, rien n'est oublié
  et la ligne attend. Remplacé depuis plus de 30 jours, elle est fermée. Un projet donné attend toujours, et n'est jamais déposé ailleurs.
  Une copie du dossier remise à sa place n'est pas reconnue.
- **La date de création seule ne suffit pas. [vérifié]** Samba 4.19 sans « store dos attributes » la tire des autres dates du dossier : elle
  a changé à chaque fichier ajouté (23/12/2026, lue par `smbclient`). Avec ce réglage, elle ne bouge pas. Le numéro de série du partage est
  resté le même dans les deux cas, écritures et relance du serveur comprises. Aucun repère n'est donc écrit dans le dossier de la personne.
- **Un document en attente reste utilisable** : il se lit, s'ouvre et s'exporte depuis la base et ses versions. Si le dossier n'est pas
  reconnu, une nouvelle version est refusée, et le message dit pourquoi. Changer de dossier des documents ou déplacer le projet
  reste possible ; les restes de l'enregistrement coupé ne suivent pas. Si un fichier est seulement tenu ouvert, ces deux gestes attendent.
- **L'ancien contenu n'est jamais perdu** : s'il ne peut pas reprendre sa place (dossier effacé, fichier modifié depuis), il est mis de côté
  dans `fichiers-mis-de-cote`, sauf s'il est celui d'une version enregistrée. Le Journal dit où.
- **Une seule écriture à la fois par emplacement**, règlement du carnet compris (`share-traffic.ts`) ; une lecture faite pendant ce temps
  recommence.
- **Un projet ou un document effacé définitivement** ne laisse aucun contenu au carnet, même si le dossier ne répond pas, et une écriture
  coupée ne le remet jamais dans le dossier. Un projet donné ou rendu dont le fichier attend encore ne s'efface pas : ce fichier est le seul.
- **Limite connue** : un fichier vide apparu au nom exact que nous allions poser est tenu pour notre place retenue, et retiré.
- **Une pièce jointe** ne passe pas par la vue : sa copie est notée au carnet, faite, puis inscrite avec sa preuve.
- **Un projet donné ou rendu** : la ligne garde le fichier du projet. Coupé, le don reste donné, l'écran dit « Fichier en attente », et le
  fichier est déposé au retour. Repris en main avant cela, il est retiré.
- **Sans dossier partagé réglé**, rien de tout cela n'a lieu : le service est appelé directement.

Ce que le code doit respecter : un geste mené par `onShares` peut l'être plusieurs fois. Il ne tire donc ni heure, ni nom, ni identifiant
hors de `s.now()`, `newId()`, `gestureTime()` et `freshTemporary()`, et ne garde rien en mémoire d'un fait qui manque (`isMissingFact`).
`partage-coupe-identique.test.ts` mène chaque enregistrement deux fois, à un jour d'écart, dans sept formats de fichier : une production
PowerPoint tirait son sceau au hasard et ne pouvait jamais s'enregistrer. Un tel défaut a maintenant son propre message.

## Lire

Les mêmes gestes servent aux lectures : la vue répond, et ce qui manque est apporté par le programme à part, jamais lu directement. Un fichier
à montrer ou à exporter est copié dans le dossier de passage, et y reste jusqu'à la fin de l'appel.

**Abandonner un geste** n'a qu'une forme : son `signal` (`GestureOptions`). Le programme à part s'arrête au morceau suivant et retire son
fichier provisoire. Un ordre déjà parti vers un serveur muet ne finit qu'à son retour, comme pour un geste sans réponse.

**[vérifié]** 500 documents dans un dossier où chaque accès coûte 1 ms, avant puis après (23/12/2026, serveur joué sur le poste) :

| Geste | Avant | Après | Plus long arrêt de l'application, avant puis après |
|---|---|---|---|
| Première liste | 5,9 s | 2,8 s | 5,9 s, puis 0,2 s |
| Ouvrir une fiche | 16 ms | 29 ms | 16 ms, puis 7 ms |
| Importer un document | 74 ms | 104 ms | 74 ms, puis 14 ms |
| Enregistrer une version | 133 ms | 178 ms | 133 ms, puis 17 ms |
| Produire un document | 151 ms | 158 ms | 151 ms, puis 18 ms |

Les lectures partent par quatre à la fois (`side-by-side.ts`). Dans l'Espace de travail, avec 300 documents, rien ne change (liste :
environ 0,1 s ; import : 10 ms).

Dossier muet : la vue rend le code d'un serveur coupé, et le service dit ce qu'il a l'habitude de dire. Les listes et les fiches s'affichent
depuis la base, sans dire qu'un fichier manque (règle 3).

## Fichiers choisis, exports et changement de dossier

- **Fichier choisi sur un serveur** : le programme à part l'apporte dans un dossier privé du poste, et le module travaille là. **Export** : il
  est fini sur le poste, puis posé à sa place par le programme (`process/chosen-files.ts`). La réponse à l'écran porte le chemin choisi.
  Pendant cette attente l'Espace de travail ne se verrouille pas. S'il est fermé ou changé, l'appel est refusé avant d'avoir commencé.
- **Changement du dossier des documents** : la copie entière est menée par le programme à part, élément par élément. Un serveur muet
  l'arrête, l'ancien dossier reste en usage, et rien n'est à moitié changé. Un serveur coupé net aussi : avant de dire un fichier
  « illisible », le programme relit le dossier entier, et s'arrête s'il ne répond plus, ou si un autre
  dossier a pris sa place. Un dossier déjà introuvable, ou vide, au moment d'en changer est dit à la personne : « Changer quand même »
  reste possible, car il est peut-être perdu pour de bon. Les anciennes versions que l'Espace de travail garde chiffrées (D-500) lui sont
  prêtées en clair, dans le dossier privé du poste : le programme n'a pas la clé. Ces copies partent à la fin du geste, réussi ou
  non ; celle qu'un autre programme retient (antivirus) part au plus tard à la fermeture ou au lancement suivant.
- **Sauvegardes et dossiers de projet exportés** (`WAYS`, `own`) : le module mène lui-même l'attente (`backup/away.ts`). L'archive est finie sur
  le poste, puis posée par le programme ; à la lecture, elle est apportée entière sur le poste. Voir `SAUVEGARDE_PARTAGE.md`.
- **Restent directs, après un essai de 5 s au plus** (`WAYS`, `probe`) : fichiers des connecteurs, quand on les choisit (leur lecture ensuite
  n'est précédée d'aucun essai) ; dossiers parcourus par un import ; modèle d'IA locale. Un serveur qui se tait
  **pendant** l'un de ces gestes peut encore figer l'application.

## Opérations en plusieurs étapes

**[vérifié]** Aujourd'hui, `BatchGate` fait attendre toute l'application dans deux cas : un appel lent à l'intérieur d'une opération en
plusieurs étapes, et le début d'une telle opération pendant qu'un appel lent est en cours. Sans changement, un partage muet bloquerait
encore l'application par ce chemin, même avec le programme à part.

**[proposition]**

- Un appel qui attend un partage **sort de la file** pendant l'attente, puis y revient avant de toucher la base.
- **Juste avant** une telle opération, les partages déjà utilisés sont essayés hors de la file, 0,8 s au plus. Un serveur muet est alors
  connu, et les gestes de l'opération y sont refusés sans attendre.
- **À l'intérieur**, le silence toléré est de 5 s, une seule fois : l'emplacement est alors dit « ne répond pas » et l'opération entière est
  annulée. C'est la limite acceptée : si le serveur se tait pendant l'opération, l'application peut attendre 5 s.
- Le silence n'est pas la durée : cinq documents créés en série sur un partage qui met 3 s par fichier réussissent.

## Ce qui reste synchrone, et pourquoi

| Accès | Pourquoi |
|---|---|
| L'Espace de travail lui-même, base comprise | SQLite est synchrone. Un Espace de travail posé sur un partage reste signalé et déconseillé. |
| Le dossier de passage et le carnet | Disque du poste. |
| Un connecteur, un dossier parcouru, le modèle d'IA locale | Hors de ce chantier (voir ci-dessus). |
| Restaurer **vers** un serveur | Le nouvel Espace de travail y serait tout entier : même raison que la première ligne. |
| Une sauvegarde vers une clé USB ou un disque branché au poste | Le programme à part dit d'abord que ce n'est pas un serveur ; ensuite l'accès est celui d'avant. |
| La fenêtre « Enregistrer sous », « Ouvrir » et « Montrer dans le dossier » (processus principal) | Windows ouvre lui-même le fichier. |
| Un raccourci du poste qui mène à un serveur | Un chemin est jugé sur son seul texte : le suivre serait déjà un accès. |
| Le texte des chemins (confinement, recoupement) | Ne touche à aucun disque. |

## Un seul passage obligé

- Module « shared » de `src/backend/`. Lui seul connaît le programme.
- `lint:boundaries` refuse `node:fs` dans les modules `documents`, `projectfile` et `projectfolder`, et dans tout fichier de la partie locale
  qui demande le chemin d'un dossier partagé (`holdsSharedPath`). Chaque exception nomme le fichier et les fonctions permises ; une exception
  devenue inutile est refusée.
- Un essai de garde complète ce contrôle : l'application entière tourne avec un dossier partagé dont tout accès direct échoue
  (`partage-coupe-garde.test.ts`). Il a trouvé ce que la lecture du code n'avait pas vu : un chemin réel cherché au-dessus du partage.

## Sécurité

- Le programme est livré **dans** l'archive de l'application, comme la partie locale, et jamais recopié ailleurs : l'archive est contrôlée
  au lancement. Il ne charge aucun module natif. Les moteurs, eux, vivent hors de l'archive, d'où leur empreinte à part.
- Il ne reçoit ni clé, ni mot de passe, ni accès à la base.
- Un dossier qui n'a pas été accepté sur ce poste n'est toujours jamais contacté : le contrôle reste avant l'envoi de la demande.

## Pour les chantiers voisins

- **`etat-depose`** : le fichier de clé passe par `readSmallFile`, `writeSmallFile` et `listKeyFiles`, demandés par `FolderAccess.ask`. Ce
  qui est trouvé est jugé par la partie locale, qui relit la base et contrôle le verrou juste avant d'écrire. La copie chiffrée est
  préparée sur le disque du poste, puis déposée par `depositNew` (nom neuf) ou `putBack` (remplacement si rien n'a changé).
- **`sauvegarde-partage`** : écrit (`SAUVEGARDE_PARTAGE.md`). Une longue copie a son propre programme, qui ne retarde pas un contrôle.

## Ordre et état

| Ordre | Contenu | État |
|---|---|---|
| 1 | Le module, le programme, les délais, la sortie de file | écrit, première demande |
| 2 | Contrôles, fiche, déplacement et retraits d'un dossier de projet ; `projets-partages` ; contrôle du dossier des documents | écrit, première demande |
| 3 | Le carnet, puis les écritures : projets donnés et rendus, documents, modèles, pièces jointes | écrit, deuxième demande |
| 4 | Les lectures : celles des documents avec l'ordre 3 ; fichiers choisis, changement de dossier, exports | écrit, troisième demande |
| 5 | Le contrôle qui interdit un accès direct, puis le second passage sur le vrai partage | contrôle écrit, troisième demande |

**Condition de livraison levée par l'ordre 3** : un projet donné ou rendu pendant une coupure ne peut plus être tenu par deux personnes.

## Précisions de la coordination (22/12/2026)

Le choix D, le carnet avec « la base fait foi » et les quelques lignes hors des fichiers attribués sont acceptés. Le silence d'une seconde
dans une opération en plusieurs étapes est remplacé par le contrôle préalable et les 5 s ci-dessus.
