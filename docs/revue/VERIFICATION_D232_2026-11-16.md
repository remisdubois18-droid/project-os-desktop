# Vérification de D-232 : trois tranches de D-231 intégrées (2026-11-16)

Arbre vérifié : `integ-g48` sur `bfbd5fb7`. Après la vérification, un seul commit, `a83ba773`, qui ne touche que des essais et un commentaire (voir plus bas).

Ce qui est vérifié :

- `D231-RECEPTION-PLACE` (UC-26, UC-42) : relance 4, `a7255d30`, intégrée en `be9a45cb`, avec les correctifs d'ORCH `a617a2ec` et `beb95686` ;
- `D231-PAQUET-WX` (UC-23, UC-24) : relance 4, `b991d7f3`, intégrée en `feee23ce`, avec le correctif d'ORCH `a2cfa1bf` ;
- `D231-MODELES-SANS-LIEN` (UC-23, UC-24) : relance 5, `d70f52a6`, intégrée en `b70e5008`, avec les correctifs d'ORCH `1ea03ffb`, `7cbc13af`, `6bac8d62` et `bfbd5fb7`.

Environnement : Linux, conteneur du Cloud, Electron sous Xvfb. Composants OneNote et SheetJS présents (`build/`), LibreOffice présent.

Commandes (script de tranches d'ORCH) :

- `npm run typecheck`, `npm run lint:boundaries`, contrôle des chevauchements en mode statique ;
- `npx vitest run --shard=i/10`, pour i = 1 à 10 ;
- `node scripts/build.mjs` ;
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`, en 12 tranches.

Le passage a été lancé vers 03:19 UTC et a fini à 04:52.

## Contrôles statiques

- typecheck : 0 erreur ;
- frontières : conformes ;
- chevauchements : « aucun chevauchement trouvé ».

## vitest (10 tranches, `bfbd5fb7`)

| Tranche | Résultat |
|---|---|
| 1 | 1551 passed ; 2 skipped (1553) |
| 2 | 1495 passed ; 4 skipped (1499) |
| 3 | 2003 passed ; 16 skipped (2019) |
| 4 | 1605 passed ; 3 skipped (1608) |
| 5 | 1940 passed ; 1 expected fail ; 1 skipped (1942) |
| 6 | 1 failed ; 1529 passed ; 29 skipped (1559) |
| 7 | 1786 passed ; 6 skipped (1792) |
| 8 | 1690 passed ; 3 skipped (1693) |
| 9 | 1629 passed ; 5 skipped (1634) |
| 10 | 1480 passed ; 21 skipped (1501) |

Total : **16 708 réussis, 1 échec, 90 ignorés, 1 échec attendu**. Pour comparaison, D-229 comptait 16 127 réussis et 84 ignorés. Les ignorés en plus sont des essais propres à Windows des fichiers D-231, qui s'ignorent d'eux-mêmes sous Linux.

Le seul échec est `tests/unit/formats-matrix.test.ts`, case `formats:odb:import`. C'est la preuve ODB, qui ne passe que sous Debian 13 (`PROJECT_OS_ODB_TEST_RUNTIME` absent : `imports-odb.test.ts` s'ignore entier). Rejoué seul 3 fois : 3 échecs, au même endroit. Il est **inchangé depuis g48** (question Q10 au propriétaire).

## Construction

`node scripts/build.mjs` : 0 erreur, 27 paquets regroupés, avis dans `dist/THIRD_PARTY_NOTICES.txt`.

## e2e (12 tranches, `bfbd5fb7`)

| Tranche | Résultat |
|---|---|
| 1 | 56 passed |
| 2 | 3 skipped, 52 passed |
| 3 | 45 passed |
| 4 | 1 skipped, 76 passed |
| 5 | 3 skipped, 69 passed |
| 6 | 1 skipped, 59 passed |
| 7 | 37 passed |
| 8 | 1 skipped, 64 passed |
| 9 | 58 passed |
| 10 | 45 passed |
| 11 | 50 passed |
| 12 | 1 failed, 47 passed |

Total : **658 réussis, 1 échec, 9 ignorés** (668 essais).

Les 9 ignorés sont les mêmes qu'en D-228 et D-229 :

- bac à sable non root : `fin-b2-extension-isolee` ×2 et `extensions-host` ;
- `imports-odb` ×2 ;
- `vault` empaqueté (DPAPI) ;
- `c2-moteur-reel`, sans voix ;
- `b1-visionneuse`, à lancer avec `B1_SANS_LIBREOFFICE=1` ;
- demande `w3-5` 526.

### Échec : `t6-inserer-colonne.spec.ts:60`

**Constat.** Après « Alt + Maj + flèche droite » sur la dernière colonne, l'essai attendait l'annonce « Cette colonne est déjà la dernière. ». Il a lu, pendant 10 s, l'annonce précédente : « Colonne « En cours » : 3e sur 3 ».

**Rejeu.** Joué seul 3 fois par le même lanceur : 3 fois 3 réussis (9 à 12 s).

**Classement.** Échec sous la charge des tranches parallèles, cause non établie. Ni le Kanban ni ce parcours ne sont touchés par D-232 : depuis g48, l'interface n'a changé que par le correctif de focus du partage `8b394026` (D-229).

## Après la vérification : `a83ba773` (essais et commentaire)

La quatrième relecture adverse des correctifs d'ORCH, sur `bfbd5fb7`, a conclu « conforme » avec deux mineurs et une hypothèse. Le commit `a83ba773` les traite sans changer une ligne exécutée du produit :

- **Rôle propre de chaque marche refaite.** Deux essais, chacun rouge si l'on retire la marche des dossiers qu'il vise : la première voit un lien encore présent au relevé final et retiré juste après ; la seconde voit un lien remis après la première. Un crochet est placé juste après le relevé final (`lstat` bigint). Mutations rejouées : première marche retirée, 8 échecs ; seconde marche retirée, 4 échecs.
- **Texte exact du refus** dans l'essai du dossier remplacé par un lien entre la marche et l'ouverture : « Le fichier choisi est un lien, ou se trouve dans un dossier qui est un lien (« partage ») … ».
- **Commentaire de `readChosenSource`** : ordre des contrôles après la lecture, repli du numéro 0 (taille et date), limite du relevé en retard.

Preuves : `d231-modeles-sans-lien.test.ts` et `bounded-file.test.ts` rejoués, 243 réussis, 0 échec ; `d231-modeles-sans-lien.test.ts` vert en ordre aléatoire ; typecheck 0.

## Essais propres à D-232 (dans les tranches ci-dessus)

Chaque correctif a suivi le même chemin : essai rouge d'abord, mutations observées, revue adverse, corrections d'ORCH sur les constats.

- `D231-RECEPTION-PLACE` : une revue adverse à chaque livraison (première version, relances 1 à 4), puis correctifs d'ORCH. Lecture d'une version déjà présente bornée à la taille relevée (4 cas d'abord rouges, mutation « sans borne » tuée) ; numéros de nœud au-delà de 2^53 imités de façon déterministe, mutation « identités en Number » d'`openPlaced` tuée ; tampon de vérification en bigint, mutation tuée. Fichier d'essais : 256 réussis, 5 ignorés.
- `D231-PAQUET-WX` : une revue adverse à chaque livraison (première version, relances 1 à 4), aucun constat bloquant ni important à la dernière. Processus Windows simulé sans réglage (mutation « ANON_PLACE.platform seul » tuée) ; essai réel d'overlayfs.
- `D231-MODELES-SANS-LIEN` : une revue adverse à chaque livraison (première version, relances 1 à 5), puis **quatre relectures adverses des correctifs d'ORCH**. La deuxième a trouvé une régression bloquante dans `7cbc13af` : un second nom d'un fichier hors de l'espace, dont le nom de l'espace est retiré juste après l'ouverture, était importé. Elle est corrigée en `6bac8d62` (relevé final du chemin rétabli, 20 cas d'abord rouges). La troisième a conduit à `bfbd5fb7` (marches refaites, `chosenNodeVerdict`, essais de `bounded-file` indépendants de l'ordre). La quatrième est conforme ; sa sonde de faux refus (18 cas sains, deux plates-formes, import de modèle et de version) a tout importé.

## Limites

- **Rien n'a tourné sous Windows.** La troisième recette, autorisée une fois par le propriétaire (point 10 a), est lancée seulement après l'intégration et la vérification de D-233.
- **Vraie course du second nom** (ext4) : un second nom posé puis retiré en boucle par un autre processus passe encore, 531 fois sur 200 000 essais du relecteur. Le nombre de noms peut se lire 1 pendant le retrait. Node n'offre ni `openat` ni lecture par descripteur de dossier. Au propriétaire (point 15).
- `documents.importFile` (import d'un fichier comme document) suit encore un lien sous la racine des documents : hors du périmètre de la tranche des modèles. Au propriétaire (point 16).
- Un échange de nom suivi d'un retour du nœud d'origine avant le relevé final ne change pas ce qui est lu (le nœud ouvert, sous la racine).
- Au numéro 0 (système de fichiers qui n'en donne pas), un relevé en retard (cache d'un volume réseau) peut donner un refus « Réessayez » : hypothèse de la relecture, non éprouvée, rien n'est écrit dans ce cas.
- Le réalignement du magasin peut laisser un second nom à un fichier de modèle : sous Windows, la publication, la source ou l'abandon refusent alors à tort, avec le message « Retirez l'autre nom ».
- La mutation « identités en Number » de `unlinkIfSame` (réception) n'est gardée par aucun essai : code relu.
- Fichier reçu durablement illisible : la version n'est pas posée et rien ne le dit encore. Ce cas sera signalé à l'écran par `D233-RECEPTION-SIGNAL` (point 13).
- Copie anonymisée : l'ouverture exclusive suit un dossier de `out` lié (protection par l'appelant) ; deux volumes au même numéro de série ne sont pas distingués.
- `documents/service.ts` et `sync/contents.ts` sont aussi modifiés par la branche en pause `claude/chantier-sd-documents` (annonce P-6 dans sa fiche). Il faudra fusionner avec soin à sa reprise.
- `actionlint` n'a pas été exécuté par ORCH : l'exécution a été refusée par le classeur de sécurité, et ORCH ne l'a pas contourné.

Rien n'a été vu par une personne.
