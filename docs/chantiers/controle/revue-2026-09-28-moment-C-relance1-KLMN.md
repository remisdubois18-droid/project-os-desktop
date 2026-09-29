# Moment C des relances 1 des chantiers K, L, M, N — 2026-09-28

Relances livrées à 09:32Z (LIV-20260928-0915-K, -L, -M, -N). Têtes examinées : K `b632831`, L `9f2b0c1`, M `98c46ee`,
N `4f8d22e` ; base de coordination `8b98a64`.

## Contrôles et fusion à blanc (coordination)

- `node scripts/controle/check-overlaps.mjs --chantier K|L|M|N` : aucun bloquant nouveau ; seuls les constats déjà
  connus CH-35 (N), CH-36 (M), CH-37 (L), que les relances devaient corriger.
- Fusion à blanc K+L+M+N (arbre temporaire, `c440a80`) **avec le branchement de l'hôte isolé dans `main.ts`** (N-1) :
  **sans conflit** ; `npm run verify` : 966 tests réussis (4 ignorés), 56 e2e réussis, 1 ignoré (parcours non root,
  rejoué ci-dessous) ; code 0.
- Parcours positif de l'hôte isolé rejoué avec l'utilisateur non root `ubuntu` du conteneur (N-3) :
  `tests/e2e/extensions-host.spec.ts` 2 réussis sur la fusion d'essai (sonde durcie positive).

## Revues indépendantes (quatre agents distincts, lecture seule)

Rapports complets, publiés tels quels : `revues/2026-09-28-moment-C-relance1-{K,L,M,N}.md` (essais reproductibles de K
et N à côté).

| Chantier | Verdict | Bloquant | À corriger | Décision de la coordination |
|---|---|---|---|---|
| K | aucun chevauchement trouvé | **R1-K-1** (régression démontrée) : après la règle anti-élévation, le dernier détenteur de « toutes les capacités » peut se retirer ou se désactiver ; plus personne ne peut alors rétablir l'administration ni revenir au mode individuel | R1-K-2 renommage d'un compte et règle `@moi` ; R1-K-3 portée des fichiers ouverts contournable (`..`, majuscules) ; R1-K-4 `documents.inspectFile` ; R1-K-5 refus d'autres projets visibles par `history.list` ; R1-K-6 `portfolio.targets` non filtré | **Non intégré** ; relance 2 (LIV-20260928-1025-K) ; R1-K-2 : option (a) retenue (renommage réservé à « toutes les capacités » quand la règle `@moi` est en jeu), l'option (b) relevant de R-12, ouverte |
| L | aucun chevauchement trouvé ; CH-37 corrigé dans le code | **R1-L-1** (régression démontrée) : les parties Basic telles que LibreOffice les écrit (déclaration de type) deviennent des « parties illisibles » ; un ODT à macros accepté ne peut plus être importé avec retrait des métadonnées, ni versé à la bibliothèque générique | R1-L-2 (adresses externes non vues : `..` dans une adresse interne, objet OLE en ligne, adresses de formulaires et XForms) ; R1-L-3 (partie DOCX en UTF-16 refusée, pseudo-métadonnées « Partie illisible » dans `identifying`) | **Non intégré** ; relance 2 (LIV-20260928-1040-L) ; « contenu actif ODF complet » non reporté avant correction ; attribution de l'aperçu et de l'export « XML de projet » d'un `.mpp` : module Documents (L), import des tâches : import de projets (coordination) |
| M | aucun chevauchement trouvé ; CH-36 corrigé sur branche | aucun | R1-M-1 (démontré, sécurité) : un secret suit un changement d'hôte fait sur un autre poste ; R1-M-2 : authentification WebDAV par jeton affichée « testée » sans test (R-26) | **Non intégré** (correctifs courts avant intégration) ; relance 2 (LIV-20260928-1030-M) |
| N | aucun chevauchement trouvé ; CH-35 corrigé sur branche ; aucun contournement de l'isolation | aucun | R1-N-1 (mode équipe : existence d'objets et texte du contrôle d'accès révélés au code isolé) ; R1-N-2 (accords conservés après désinstallation, repris par un autre paquet non signé) ; R1-N-3 (même version, contenu différent : ancien code en service, historique inexact) | **Non intégré** (correctifs avant intégration) ; relance 2 (LIV-20260928-1035-N) ; R1-N-2 tranché par la coordination au titre de R-29 (décision déléguée) : accords retirés à la désinstallation, reconfirmation pour une mise à jour non signée, accords gardés pour une mise à jour signée par la même clé ; écart N-5 accepté (pas d'espace `mnt` distinct sous Chromium, racine de fichiers contrôlée) |

## Suites

- Chaque chantier pousse sa relance 2 ; la coordination refait alors un moment C ciblé (contrôle, fusion à blanc,
  `npm run verify`, revue indépendante des seuls correctifs) et intègre.
- Missions 2 (moment A, revue indépendante en cours) : envoyées après l'intégration de chaque chantier.
- Travaux de la coordination prêts, intégrés avec K : EC-43 (cible d'accès des identifiants des réunions ; test qui
  échoue sans le correctif) ; EC-45 (déclarations des formats de l'import et du journal ; branchement demandé à L).

## Relances 2 (moment C ciblé, 2026-09-28)

Têtes examinées : K `3125df3`, M `3ccf5bb`, N `2bbf24a` ; base de coordination `336c731`. L a poussé sa relance 2 plus
tard (`7c0d97e`) : revue en cours, consignée à part.

- Contrôle automatique `--chantier K|M|N` : aucun chevauchement nouveau trouvé par le script ; la revue de K en a
  trouvé un (R2-K-1, ci-dessous), que le script ne peut pas voir (même règle réécrite dans un autre fichier).
- Assemblage d'essai K+M+N avec les travaux de la coordination (`relativeWithin`, refus des permissions du
  navigateur, figement des migrations de M et N) : `npm run verify` : 987 tests réussis (4 ignorés), 57 e2e réussis,
  1 ignoré (parcours non root) ; parcours non root rejoué avec `ubuntu` : 2 réussis sur 2.

| Chantier | Verdict de la revue | Bloquant | À corriger | Décision de la coordination |
|---|---|---|---|---|
| K | chevauchement à résoudre | **R2-K-1** : `relativeToWorkspace` réécrit `TECH.chemin-dans-dossier` avec un comportement différent (`<espace>/..x/…` classé hors de l'espace) | R2-K-2 (régression : historique vide d'un objet lisible pour une lecture limitée), R2-K-3 (Windows, formes alternatives de chemin), R2-K-4 (renommage plus restrictif que la décision (a)), R2-K-5 (chemin source d'un fichier copié non contrôlé) | **Non intégré** ; aide commune `relativeWithin` ajoutée par la coordination (`58eb7e5`) ; relance 3 (LIV-20260928-1055-K) |
| M | R1-M-1 et R1-M-2 corrigés et démontrés ; aucun chevauchement | aucun | aucun ; mineurs R2-M-1 à R2-M-7 | **Intégré** (fusion `e716b89`, ADR-0016, CH-36 résolu) |
| N | aucun chevauchement ; isolation sans régression | aucun | R2-N-1 (une première signature reprend les accords sans reconfirmation) | **Non intégré** ; interprétation de R-29 (décision déléguée) : accords gardés seulement si la version en service est signée valide avec la même empreinte de clé ; réinstallation d'un paquet identique : accords gardés ; relance 3 (LIV-20260928-1100-N) |

- Intégration de M sur l'assemblage (fusion `e716b89`, refus des permissions du navigateur, migrations de M figées) :
  `npm run verify` : 86 fichiers de tests, 922 tests réussis (4 ignorés), 55 e2e réussis (dont
  `permissions.spec.ts`), contrôle des chevauchements « aucun chevauchement trouvé » ; code 0. Parcours de recette
  Windows du coffre des secrets ajouté (`VERIFICATION_WINDOWS.md` §7).

## Relances 3 (moment C ciblé, 2026-09-28)

- **K** (tête `9f89b97`) : revue indépendante `revues/2026-09-28-moment-C-relance3-K.md` : « K peut être intégré en
  l'état », aucun chevauchement ; R2-K-1 (règle commune `relativeWithin`), R2-K-2, R2-K-4, R2-K-5 corrigés et prouvés
  (un test échoue quand on annule chaque correction). **Intégré** (fusion `4c7b629`) avec EC-43 (cible d'accès des
  identifiants du module Réunions, coordination) et le correctif de la coordination R3-K-2 (`refuseInsideDirectory` :
  une destination d'export dans l'espace est refusée ; `imports.exportReport` pouvait remplacer `workspace.sqlite` par
  une capacité de lecture ; défaut antérieur aux relances). `npm run verify` sur l'assemblage : 90 fichiers, 962 tests
  réussis (4 ignorés), 55 e2e réussis ; après la correction de `copyFileAtomic` (A2c-1), `npm run check` : 965 tests
  réussis. Suites confiées à la mission 2 de K : R3-K-1 (tests des fichiers sources de 13 méthodes), mineurs R3-K-3 à
  R3-K-6.
- **L** (relance 2, tête `7c0d97e`) : revue `revues/2026-09-28-moment-C-relance2-L.md` : « à corriger avant
  intégration » (R2-L-1 : refus du retrait limité à une liste de parties ; aucun chevauchement, CH-37 constaté
  corrigé) ; relance 3 courte.
- **N** (relance 3, tête `e9030c8`) : revue `revues/2026-09-28-moment-C-relance3-N.md` : « à corriger avant
  intégration » ; R2-N-1 à R2-N-7 corrigés et prouvés ; aucun chevauchement ; isolation sans régression ; parcours non
  root réussi ; **R3-N-1** : des accords donnés à une version non signée sont repris par un détour (version sans code
  signée par une clé neuve, puis code signé par la même clé) ; relance 4 courte (correctif esquissé de deux lignes).

- **L** (relance 3, tête `702f4e2`) : revue `revues/2026-09-28-moment-C-relance3-L.md` : « à corriger avant
  intégration » ; R2-L-1 à R2-L-7, `CONNECTORS_FORMATS` et destination d'export corrigés et prouvés (mutations) ; aucun
  chevauchement ; `npm run verify` vert (1 007 tests, 55 e2e) ; **R3-L-1** (régression de la relance 3) : l'exemption des
  parties `Basic/`, `Scripts/`… filtre aussi la détection et le retrait des métadonnées de parties lisibles ; relance 4
  courte.

- **N** (relance 4, tête `5a44bba`) : revue `revues/2026-09-28-moment-C-relance4-N.md` : « N peut être intégré en
  l'état » ; R3-N-1 corrigé (une version sans code retire les accords ; 13 autres chemins essayés sans reprise
  d'accord) ; mineurs R4-N-1 à R4-N-3 confiés à la mission 2. **Intégré** (fusion `ecedcf3`) avec le branchement de
  l'hôte isolé dans `src/main/main.ts` (N-1), la migration `extensions.0002_code` figée, ADR-0017 ; CH-35 résolu.
  `npm run verify` sur l'assemblage (`ce4dced`) : 93 fichiers, 1 014 tests réussis (4 ignorés), 57 e2e réussis, 1 ignoré ;
  parcours de l'hôte isolé rejoué avec l'utilisateur non root `ubuntu` (N-3) sur `ce4dced` : 2 réussis sur 2 (bac à
  sable réellement actif).

- **L** (relance 4, tête `3639216`) : revue `revues/2026-09-28-moment-C-relance4-L.md` : « L peut être intégré en
  l'état » ; R3-L-1 corrigé (détection et retrait sur toute partie lisible ; exemption des seules parties illisibles, en
  ODF, casse exacte), chaque correction prouvée par mutation ; 190 bibliothèques Basic réelles sans faux constat ;
  **intégré** (fusion `04c80c2`) ; CH-37 résolu ; L-5 répondue (REP-20260928-1300-L-5) ; mineur R4-L-1 confié à la
  mission 2.

## Missions 2 (moment C)

- **M** (mission 2, tête `27bc3ff`) : revue `revues/2026-09-28-moment-C-mission2-M.md` : « à corriger avant
  intégration » ; rien n'est enregistré ni envoyé sans accord (jetons d'accord refusés en rejeu, pour un autre
  enregistrement, une autre réunion, un autre moteur, après expiration) ; aucun chevauchement ; `npm run verify` vert
  (986 tests, 56 e2e). À corriger : M2-M-1 (transcription effacée encore lisible dans la base : **effacement sécurisé
  activé par la coordination**), M2-M-2 (accord retiré pendant la copie d'un import), M2-M-3 (types de transcription
  redéclarés, D2-7), M2-M-4 (demande M-5 incomplète : `providers.transcribe`, fichier source de `importAudio`).
  Décisions de la coordination : D2-10 révisée (M intégré avec la règle par défaut, précisions de K ensuite) ; envoi
  refusé après le retrait de l'accord d'enregistrement (suite de R-31, révisable). Relance 1 de la mission 2.
- **K** (mission 2, tête `d5b96ea`) : revue `revues/2026-09-28-moment-C-mission2-K.md` : « à corriger avant
  intégration » ; **bloquant M2-K-1** (régression de la correction R3-K-3 : une lecture quelconque servait de preuve de
  lecture d'un fichier source ; copie d'un document non lisible ou de `workspace.sqlite`) ; M2-K-2 (jeton en clair si la
  liaison non chiffrée est cochée : **HTTPS toujours exigé hors de la boucle locale**, décision de la coordination) ;
  M2-K-3 (test fragile au nombre de méthodes) ; précisions de N à ajouter, celles de M après l'intégration de M ;
  réponses K-8 à K-10 ; relance 1 de la mission 2. Le reste est vérifié sans constat (horodatage, aucun identifiant de
  poste, jeton absent de l'espace et des sauvegardes, fonctions de M réutilisées).

- **M** (relance 1 de la mission 2, tête `1072359`) : revue `revues/2026-09-28-moment-C-mission2r1-M.md` : M2-M-1 à
  M2-M-12 traités (8 mutations sur 10 détectées ; essais E1 à E12 conformes) ; aucun chevauchement ; fusion avec
  l'assemblage et K sans conflit (le test de K ne compte plus de total) ; à corriger : **M2R1-M-1** (retrait pendant
  une extraction en plusieurs parties : les parties restantes partaient) ; décisions de la coordination : résultat reçu
  après le retrait non conservé (suite de R-31) ; `providers.transcribe` et `recordings.redeemSendConsent` toujours
  permises, l'autorisation étant portée par le jeton à usage unique émis par `recordings.transcribe` (contrôlé à la
  portée du projet) ; relance 2 de la mission 2.

- **K** (relance 1 de la mission 2, tête `2d1838c`) : revue `revues/2026-09-28-moment-C-mission2r1-K.md` : « K peut être
  intégré en l'état » ; bloquant M2-K-1 corrigé (U1, U2 refusés ; aucun autre contournement : type, objet, `@moi`,
  historique, liens symboliques, casse) ; aucune méthode sous la règle par défaut (230) ; aucun chevauchement ;
  `npm run verify` vert sur K et sur la fusion (1 087 tests, 58 e2e) ; fusion avec M sans conflit (`check` vert).
  **Intégré** `367ac74` (migration `sync.0001_point` figée). Réserves pour la relance 2 : M2R1-K-1 (un compte à
  permission d'espace sans lecture des projets voit nommé un projet masqué dans sa liste), M2R1-K-2 (`*.localhost`
  jugé « ce poste » sur le nom : jeton en clair si le résolveur pointe ailleurs), M2R1-K-3 (message renvoyant à une
  case retirée), M2R1-K-4 (5 corrections sans test). Décisions de la coordination (réversibles) : M2R1-K-1 (a),
  « visible » = même règle que la liste des projets ; « Lire un objet » sur le projet suffit pour copier le fichier
  d'un document ou une pièce jointe de réunion (lecture de l'élément ; la copie sort de l'espace) ; même faiblesse
  `*.localhost` signalée à M (`endpoint.ts`).
- **N** (mission 2, tête `b7dc725`) : revue `revues/2026-09-28-moment-C-mission2-N.md` : « à corriger avant
  intégration » ; R4-N-1 à R4-N-3 corrigés ; lot X3 conforme sur l'essentiel (propositions de création seulement,
  source fixée par le courtier, choix de fichier par `shell.chooseFile`, adresse contrôlée à la connexion, aucune
  forme littérale ni changement DNS ne passe, aucun mandataire, plafond par `scopeContains`) ; aucun chevauchement ;
  classification des adresses dans un seul fichier (`addresses.ts`, inscrit au registre). À corriger : **M2-N-1**
  (sécurité : une mise à jour de même clé rend « local » un hôte accordé sans nouvel accord), M2-N-2 (e2e instable,
  `verify` rouge une fois sur deux), M2-N-3 (modèle à partie illisible porteuse de métadonnées annoncé installable,
  refusé ensuite ; P-9 avec L), M2-N-4 (la durée maximale court pendant le choix de fichier). Libellé « extension » des
  propositions ajouté par la coordination. Relance 1 de la mission 2.
- **M** (relance 2 de la mission 2, tête `a8c0f8d`) : revue `revues/2026-09-28-moment-C-mission2r2-M.md` : « intégrable
  avec réserves écrites » ; M2R1-M-1 à M2R1-M-5 conformes (accord relu avant chaque partie et après la réception ;
  rien de conservé si le retrait tombe pendant la dernière partie ou avant l'écriture ; ordre par `rowid`, stable après
  sauvegarde, restauration et `VACUUM`) ; 10 mutations sur 10 détectées ; `recordings.0001_init` inchangée ; aucun
  chevauchement ; `npm run verify` vert sur la fusion avec l'assemblage `1d9d72a` (1 125 tests, 59 e2e). **Intégré**
  `f523345` (migration `recordings.0001_init` figée). Réserves (relance 3) : M2R2-M-1 (`recordings.sendAllowed`,
  ajoutée par M : **décision de la coordination** « lecture », portée projet, cible par la transcription, transmise à
  K), M2R2-M-2 (retrait puis nouvel accord pendant un envoi : **décision** résultat non conservé, suite de R-31),
  M2R2-M-3 (transcription supprimée par la conservation pendant une extraction), M2R2-M-4 (dernière relecture hors du
  bloc tracé) ; plus la faiblesse `*.localhost` de `endpoint.ts` signalée par la revue de K (M2R1-K-2).
- **L** (mission 2, tête `b0fc457`) : revue `revues/2026-09-28-moment-C-mission2-L.md` : « à corriger avant
  intégration » ; réutilisations imposées respectées (lecture XLSX par `imports/xlsx.ts`, écriture par
  `xlsx-sheet.ts`, détecteur unique) ; formules toujours écrites comme texte ; aucun chevauchement ; `npm run verify`
  vert (1 158 tests ; 1 185 et 58 e2e sur la fusion avec `1d9d72a`). À corriger : M2-L-1 (nom `_POS.` du modèle :
  divergence plantée, génération bloquée), M2-L-2 (mémoire non bornée : ODS de 2 761 octets et XLSX de 104 Ko font
  tomber le processus), M2-L-3 (actions PowerPoint « programme » et « macro » non signalées ; extension installée sans
  constat), M2-L-4 (contenu actif Excel repéré par le nom des parties), M2-L-5 (ligne de liste), M2-L-6 (métadonnées
  restantes), M2-L-7 (test de N en échec sur la fusion, P-9 : transmis à N), M2-L-8 (11 mutations sur 34 non
  détectées). **Borne ajoutée par la coordination** dans `readSheet` (lecteur de l'import, H clos) : 2 000 000 cellules
  rendues au plus, refus explicite ; protège aussi l'import et les connecteurs. L-6 répondue (report à l'intégration,
  textes corrigés). Relance 1 de la mission 2.
- **K** (relance 2 de la mission 2 et complément, tête `285b918`) : revue `revues/2026-09-28-moment-C-mission2r2-K.md` :
  « intégrable avec réserves écrites » ; liste des projets et refus concordent (8 comptes, 58 refus) ; jeton du point
  jamais envoyé en clair hors du poste (15 adresses sur 16 ; `localhost` résolu par son nom : M2R2-K-2) ; précisions
  des 17 méthodes de M conformes, 247 méthodes, aucune sous la règle par défaut ; E25 conforme ; aucun chevauchement ;
  `npm run verify` vert sur la fusion (1 135 tests, 59 e2e). **Intégré** `8c384fe`. Décisions de la coordination
  (réversibles) : M2R2-K-2 : le point contacte `127.0.0.1` pour `localhost` (plus aucune résolution de nom pour une
  liaison en clair) ; M2R2-K-5 : deux règles uniques, inscrites au registre : « ce poste » pour un nom d'hôte saisi
  (`isLoopbackHost`, M ; `isLiteralLoopback` de K la rejoindra) et classification d'une adresse IP (`addresses.ts`, N ;
  `checkBoundAddress` de K la réutilisera). Réserves : M2R2-K-1 (tests), M2R2-K-3 (limite à écrire), M2R2-K-4 (jeton
  d'accord au porteur : signal pour M, défense en profondeur).
- **M** (relance 3 de la mission 2, tête `99d7be8`) : revue `revues/2026-09-28-moment-C-mission2r3-M.md` : « intégrable
  avec réserves écrites » ; M2R2-M-1 à M2R2-M-4 et règle `*.localhost` faits et prouvés (46 essais ; 19 mutations sur
  19 détectées, 18 par un test de M) ; aucun chevauchement ; `npm run verify` vert sur la fusion (1 133 tests, 59 e2e) ;
  fusion avec K vert (`check`, 1 141). **Intégré** `720cbd9`. Décision de la coordination (réversible, suite de R-31) :
  M2R3-M-4, donnée supprimée par la conservation pendant son envoi : résultat non conservé (règle uniforme avec
  M2R2-M-3). Réserves (relance 4) : M2R3-M-1 (repère d'accord inconnu donnant « permis », latent), M2R3-M-2 (taille
  « envoyée » inexacte dans la trace d'un envoi arrêté), M2R3-M-3 (test « refus puis nouvel accord »), M2R3-M-5
  (libellé neutre), jeton d'accord lié au compte émetteur (M2R2-K-4).
- **L** (relance 1 de la mission 2, tête `609ac13`) : revue `revues/2026-09-28-moment-C-mission2r1-L.md` : « à corriger
  avant intégration » ; M2-L-1, 5, 6, 10 et 11 corrigés et prouvés (les 41 essais précédents passent une fois
  inversés) ; la présentation piégée de l'essai X1 est bloquée sur la fusion avec N ; 61 mutations sur 69 détectées ;
  aucun chevauchement ; `npm run verify` vert (1 255 tests, 59 e2e). À corriger : M2R1-L-1 (borne en cellules
  seulement : l'aperçu d'un `.ods` de 2 772 octets ou d'un `.xlsx` de 7 063 octets épuise la mémoire), M2R1-L-2 (motif
  de formule externe quadratique : inspection bloquée 56 s par un fichier de 1 534 octets), M2R1-L-3 (action au survol
  `a:hlinkMouseOver` non signalée ; extension installée sans blocage), M2R1-L-4 (parties non nommées `*.xml` hors du
  détecteur). Relance 2 de la mission 2.
- **N** (relance 1 de la mission 2 et complément P-9, tête `7598c63`) : revue `revues/2026-09-28-moment-C-mission2r1-N.md` :
  « intégrable avec réserves écrites » ; M2-N-1 à M2-N-4 corrigés et démontrés (essai N4 : 0, 0 puis 1 connexion ;
  aucun contournement par accord ancien, sauvegarde, reconduction, réinstallation, casse, port, point final,
  rétrogradation ; e2e X3 10 sur 10 ; choix de 12 s réussi et calcul sans fin arrêté sur l'hôte isolé réel non root) ;
  53 mutations sur 58 détectées ; aucun chevauchement ; `npm run verify` vert sur les fusions (1 170 tests, 60 e2e).
  **Intégré** `27098fa` (migration `extensions.0003_x3` figée, empreinte `8244d8e2…853a`). Décision de la coordination
  (réversible, M2R1-N-1) : l'élargissement se juge sur la déclaration de la version en service : une origine accordée
  qui passe de « non local » (ou non déclarée) à « local » exige un nouvel accord explicite, même si un accord « local »
  ancien existe (cas A7 : redemandé) ; plus de retrait à tort quand la déclaration ne change pas (cas A8). Réserves
  (relance 2) : M2R1-N-1 à M2R1-N-5. À l'intégration, un test antérieur à la mission 2 (`extensions-code.test.ts`,
  essai E6, `0e7b8ec`) a échoué une fois : le paquet de test prend l'heure courante (ZIP à 2 secondes près), deux paquets
  « identiques » construits de part et d'autre d'une frontière n'ont pas la même empreinte. Cause établie ; essai isolé
  5 fois sur 5 ; `npm run verify` vert au second passage (1 171 tests, 60 e2e) ; date fixe demandée à N (fichier de N).
  Parcours non root de l'hôte isolé rejoué par la coordination sur l'assemblage `8b5107d` : 2 réussis (bac à sable
  réellement actif).
- **K** (relance 3 de la mission 2, tête `b67214d`) : revue `revues/2026-09-28-moment-C-mission2r3-K.md` : « intégrable
  avec réserves écrites » ; aucun jeton hors du poste ni résolution de nom en http (19 adresses) ; règle unique « ce
  poste » vérifiée sur 22 hôtes ; W9 conforme sans élévation ; 18 mutations sur 20 détectées ; aucun chevauchement ;
  `npm run verify` vert sur la fusion avec `8b5107d` (1 180 tests, 60 e2e). **Intégré** `5d13d02`. Décisions de la
  coordination (réversibles) : M2R3-K-1, préparer ou envoyer à un assistant reste une permission du projet (les
  propositions sont créées dans le projet) : limite écrite ; M2R3-K-3, le point lui-même écoute sur `127.0.0.1` quand
  `localhost` est demandé ; M2R3-K-2, une réponse de module qui contredit le projet de l'objet donne une cible prudente
  (tout l'espace). Réserves (relance 4) : M2R3-K-1 à M2R3-K-5 ; `checkBoundAddress` sur `addresses.ts` (N intégré).
  Disque plein pendant les revues : 6 922 dossiers temporaires e2e jamais supprimés, nettoyés (EC-48 ouvert).
- **L** (relance 2 de la mission 2, tête `fdc2863`) : revue `revues/2026-09-28-moment-C-mission2r2-L.md` : « à corriger
  avant intégration » ; M2R1-L-1 à M2R1-L-8 corrigés et prouvés (69 essais précédents conformes ; bombes rejouées :
  ODS de 2 772 octets en 19 ms, XLSX refusés en 81 ms, formule de 1 534 octets en 106 ms au lieu de 56 s) ; 91 mutations
  sur 102 détectées ; aucun chevauchement ; `npm run verify` vert (1 320 tests, 60 e2e sur la fusion). À corriger :
  M2R2-L-1 (détection par type déclaré contournée par la casse du nom ou une partie nommée `.rels` ; extension installée
  sans blocage), M2R2-L-2 (quatre motifs quadratiques hors du détecteur, dont un déjà dans l'assemblage depuis FMT-1),
  M2R2-L-3 (`text:s` borné par élément, pas par document : un `.odt` de 148 Ko épuise la mémoire ; défaut déjà dans
  l'assemblage pour l'ODT), M2R2-L-4 (plages calculées vérifiées en temps quadratique). **Correction de la
  coordination** : parcours itératif dans le lecteur XLSX commun (M2R2-L-6 ; test qui échoue avec l'ancien code).
  Relance 3 de la mission 2.
- **N** (relance 2 de la mission 2, tête `25c39f0`) : revue `revues/2026-09-28-moment-C-mission2r2-N.md` : « intégrable
  avec réserves écrites » ; M2R1-N-1 corrigé (A7 : l'accord « local » ancien est retiré et redemandé ; A8 : rien retiré ;
  aucun contournement parmi 9 essais) ; M2R1-N-2 à M2R1-N-5 corrigés (paramètres bornés à 48 Kio : 49 152 octets passent,
  49 153 refusés) ; test E6 stable (20 sur 20) ; parcours non root 2 réussis ; aucun chevauchement ; `npm run verify` vert
  sur les fusions (1 189 tests, 60 e2e). **Intégré** `360c1af`. Réserves mineures (relance 3) : M2R2-N-1 (trois mutations
  survivantes, textes du dialogue non testés), M2R2-N-2 (libellé « 10 s de calcul » après une pause), M2R2-N-3 (contrôle
  avant l'envoi contourné par un accesseur ou un nom de capacité trop long : seule l'extension s'arrête).
- **M** (relance 4 de la mission 2, tête `422eb77`) : revue `revues/2026-09-28-moment-C-mission2r4-M.md` : « intégrable
  avec réserves écrites » ; six demandes faites et prouvées (audio supprimé pendant l'envoi : non conservé ; causes
  exactes ; repère inconnu refusé ; taille réellement envoyée ; test « refus puis nouvel accord » ; jeton refusé pour un
  autre compte, rien n'est envoyé) ; 31 mutations sur 32 détectées ; 62 essais conformes ; aucun chevauchement ;
  `npm run verify` vert sur la fusion avec K et N (1 184 tests, 60 e2e). **Intégré** `ac3b764`. Réserves mineures :
  M2R4-M-1 (message qui accuse « ce compte » quand l'audio a été supprimé entre l'émission et la remise du jeton),
  M2R4-M-2 (deux libellés testés seulement par la revue).
- **K** (relance 4 de la mission 2, tête `5a3c5b2`) : revue `revues/2026-09-28-moment-C-mission2r4-K.md` : « intégrable
  avec réserves écrites » ; six demandes faites et prouvées (limite de l'extraction écrite dans l'ADR-K2, W9 étendu,
  rien n'est envoyé ni proposé ; point sur `127.0.0.1` pour `localhost` ; cible prudente si un module contredit le
  projet ; adresse liée classée par `addresses.ts` non modifié ; W3 ignoré avec sa raison sans interface externe) ;
  11 essais conformes ; 17 mutations sur 21 détectées par les tests de K (3 des 4 survivantes par l'essai Y2) ; aucun
  chevauchement ; `npm run verify` vert sur la fusion avec `77a86ae` (1 198 tests, 60 e2e). **Intégré** `6b5b23c`.
  Réserves mineures : M2R4-K-1 (tests de `checkBoundAddress` limités à la classe « interdite »), M2R4-K-2 (hôte « ce
  poste » non IP résolu par nom, arrêt non géré) ; information : M2R4-K-3 (décision : laissé tel quel, le chemin se
  ferme avec M2R4-K-2 ; pas de seconde règle chez K), M2R4-K-4 (textes).
- **N** (relance 3 de la mission 2, tête `3d22cf3`) : revue `revues/2026-09-28-moment-C-mission2r3-N.md` : « intégrable
  avec réserves écrites » ; quatre demandes faites et prouvées (MQ2, MQ5, MQ13, MQ14 détectées par les tests de N ;
  message d'arrêt exact après une pause mesurée, 13,1 s dans l'hôte réel ; accesseur, `toJSON` et `toString` lus une
  seule fois ; nom de capacité vide ou trop long refusé avant l'envoi ; EC-48 : 0 dossier restant) ; 37 essais
  conformes, aucun contournement du bac à sable ni de l'accord ; 12 mutations sur 18 détectées par les tests de N (les
  6 autres par la revue) ; aucun chevauchement ; `npm run verify` vert sur la fusion avec `a04d6df` (1 195 tests,
  61 e2e) ; parcours non root 2 réussis (bac à sable actif). **Intégré** `dbe2755`. Réserves mineures : M2R3-N-1 (le message
  entier, enveloppe comprise, est mesuré contre la borne des paramètres), M2R3-N-4 (tests de la borne du nom) ;
  information : M2R3-N-2, M2R3-N-3, M2R3-N-5.
- **M** (relance 5 de la mission 2, tête `9630da3`) : revue `revues/2026-09-28-moment-C-mission2r5-M.md` : « intégrable »
  (aucune réserve) ; M2R4-M-1 fait (refus « L'audio a été supprimé (conservation) le … : rien n'est envoyé. », repris dans
  la trace, accord d'envoi non consommé) ; M2R4-M-2 fait (mutations PF, PM, PO détectées par M, quatre causes vérifiées) ;
  70 essais conformes ; 20 mutations sur 20 détectées (17 par M) ; aucun chevauchement ; `npm run verify` vert sur la
  fusion avec `77a86ae` (1 197 tests, 60 e2e). **Intégré** `50845c8`. Informations M2R5-M-1 à M2R5-M-5 (suites facultatives).
- **L** (relance 3 de la mission 2, tête `3b76bcc`) : revue `revues/2026-09-28-moment-C-mission2r3-L.md` : « à corriger
  avant intégration » ; M2R2-L-1 à M2R2-L-10 corrigés et prouvés pour les cas cités (100 essais précédents conformes,
  22 « DÉFAUT » inversés ; `.odt`, `.odp`, `.ods` de 148 Ko refusés en moins d'une seconde ; aperçu `.xlsx` 1,0 s au lieu
  de 63 s ; aucun motif quadratique parmi 116 expressions) ; 117 mutations sur 137 détectées ; aucun chevauchement ;
  `npm run verify` vert sur la fusion avec `1d555e6` (1 379 tests, 60 e2e). À corriger : M2R3-L-1 (parties binaires
  `openxmlformats` lues comme XML : classeur ordinaire refusé, régression du DOCX intégré), M2R3-L-2 (exclusion des
  images avant les autres règles, casse Unicode : feuille lue par L soustraite au détecteur), M2R3-L-3 (macros,
  objets incorporés, ActiveX repérés par le seul nom de dossier ; préexistant pour le DOCX, EC-31). Écart ouvert :
  EC-49 (bornes génériques de lecture, préexistant, responsable L).
- **K** (relance 5 de la mission 2, tête `d79a0fc`) : revue `revues/2026-09-28-moment-C-mission2r5-K.md` : « intégrable
  avec réserves écrites » ; M2R4-K-1, M2R4-K-2 et M2R4-K-4 faits et prouvés (point réellement lancé pour 18 valeurs de
  `POS_SYNC_HOST` : refus lisibles, sortie 2, sans pile ni résolution de nom ; M7, M8, M10 détectées) ; M2R4-K-3 fermé ;
  aucune élévation ni régression ; 15 essais conformes ; 41 mutations sur 43 détectées ; aucun chevauchement ;
  `npm run verify` vert sur la fusion avec `a821afa` (1 205 tests, 61 e2e). **Intégré** `1b36e99`. Réserve mineure :
  M2R5-K-1 (test du gestionnaire d'erreur dépendant de l'absence d'IPv6) ; information : M2R5-K-2, M2R5-K-3.
- **N** (relance 4 de la mission 2, tête `662378d`) : revue `revues/2026-09-28-moment-C-mission2r4-N.md` : « intégrable
  avec réserves écrites » ; M2R3-N-1 à M2R3-N-5 faits (paramètres mesurés seuls : 49 152 octets acceptés, 49 153 refusés
  avec le nombre exact, dans l'hôte réel, au courtier et dans le prélude ; R5, R6, R9, R10, R12, R14 détectées ; M2R3-N-2,
  -3, -5 corrigés, pas seulement écrits) ; aucun contournement du bac à sable ni de l'accord ; 52 essais conformes et
  7 scénarios dans l'hôte réel ; 19 mutations sur 28 détectées par N ; aucun chevauchement ; `npm run verify` vert sur
  la fusion avec `2547e48` (1 205 tests, 61 e2e) ; parcours non root 2 réussis. **Intégré** `dd14b9d`. Réserves mineures :
  M2R4-N-1 (motif du nom contournable en remplaçant `RegExp.prototype.exec` : le courtier refuse, fiche inexacte),
  M2R4-N-2 (9 mutations survivent aux tests de N). Clôture de la mission 2 proposable (revue).
- **M** (relance 6 de la mission 2, tête `b7be10e`) : revue `revues/2026-09-28-moment-C-mission2r6-M.md` : « intégrable
  avec réserves écrites » ; M2R5-M-1, -2, -4, -5 faits (QD, QF, QG détectées ; cause de la trace `failed` dans une liste
  fermée de 9 valeurs, sans donnée personnelle ; contrat identique sans commentaires) ; R-31 sans régression ; 81 essais
  conformes ; 18 mutations sur 18 détectées (14 par M) ; aucun chevauchement ; `npm run verify` vert sur la fusion avec
  `a5ba245` (1 204 tests, 61 e2e). **Intégré** `615d1a2`. Réserves mineures : M2R6-M-1 (bilan : écran d'envoi et
  d'extraction et contrôles du fichier remis dits vérifiés sans test de M), M2R6-M-2 (bilan : point ouvert déjà fait,
  hors lot incomplet), M2R6-M-3 (commentaire du contrat : « fichier audio introuvable » sans cause). **Mission 2 de M
  proposée à la clôture** (avis de la revue ; décision du propriétaire).
- **L** (relance 4 de la mission 2, tête `ee73e78`) : revue `revues/2026-09-28-moment-C-mission2r4-L.md` : « à corriger
  avant intégration » ; M2R3-L-1 et M2R3-L-2 corrigés et prouvés (126 essais précédents conformes une fois inversés ;
  X7, X8, X9 corrects sur la fusion ; plus de régression du DOCX intégré) ; M2R3-L-3 fait, mais contourné par un dossier
  `_RELS/` (M2R4-L-1 : cible cherchée au mauvais endroit ; correctif d'un caractère essayé par la revue) ; EC-49 en
  partie (bombes DOCX 176 Ko et ODT 352 Ko refusées en moins d'une seconde ; restent : nœuds autres que les éléments,
  `[Content_Types].xml` et dessins analysés sans borne, aucune borne par fichier, aperçu rendu) ; 34 mutations sur 58
  détectées ; aucun motif quadratique nouveau ; aucun chevauchement ; `npm run verify` vert sur la fusion avec `108b637`
  (1 426 tests, 61 e2e).
- **K** (relance 6 de la mission 2, tête `f948956`) : revue `revues/2026-09-28-moment-C-mission2r6-K.md` : « intégrable
  avec réserves écrites » ; M2R5-K-1 fait (point lancé sur un port déjà pris : `EADDRINUSE`, sortie 2, sans pile ; retrait
  du gestionnaire détecté sur un poste IPv6 simulé) ; M2R5-K-2 fait ; 19 essais conformes ; 16 mutations sur 21
  détectées par K ; aucun chevauchement ; `npm run verify` vert sur la fusion avec `cdc59c5` (1 212 tests, 61 e2e).
  **Intégré** `b556182`. Réserves mineures : M2R6-K-1 (`[]` sous TLS : écoute sur toutes les interfaces), M2R6-K-2 (cinq
  textes du bilan faux ou périmés). **Mission 2 de K proposée à la clôture** (avis favorable de la revue ; décision du
  propriétaire) ; textes périmés d'EC-03, de `STATUS.md` (UC-36) et de l'ADR-0011 corrigés par la coordination (M2R6-K-3,
  M2R6-K-4).
- **K** (complément de clôture de la mission 2, tête `da04e70`) : revue `revues/2026-09-28-moment-C-mission2r7-K.md` :
  « intégrable » ; M2R6-K-1 fait (point lancé avec un vrai certificat : `[]`, `[ ]`, `[::1`, `::1]` refusés avant l'écoute,
  plus de connexion depuis l'adresse externe), M2R6-K-2 fait (cinq textes exacts), M2R6-K-3 fait (M45 détectée) ;
  24 essais conformes ; 19 mutations sur 23 détectées par K ; aucun chevauchement ; `npm run verify` vert sur l'arbre
  intégré (1 215 tests, 61 e2e). **Intégré** `6b24e9e`. **Avis de clôture de la mission 2 : favorable, sans condition
  bloquante** (clôture proposée au propriétaire). Information : M2R7-K-1 (`[0]` sous TLS : toutes les interfaces),
  M2R7-K-2 (deux formulations de la fiche).
- **M** (complément de clôture de la mission 2, tête `bc48a07`) : revue `revues/2026-09-28-moment-C-mission2r7-M.md` :
  « intégrable » ; M2R6-M-1 à M2R6-M-3 faits (E45a devenu test de M ; bilan corrigé ; cause du fichier introuvable,
  jeton non consommé) ; liste fermée de 10 causes sans texte libre ; R-31 sans régression ; 92 essais conformes ;
  26 mutations sur 26 détectées (19 par M) ; aucun chevauchement ; `npm run verify` vert sur la fusion avec `a689ae5`
  (1 218 tests, 61 e2e). **Intégré** `7853827`. **Avis de clôture de la mission 2 : favorable** (clôture proposée au
  propriétaire). Mineur : M2R7-M-1 (« 36 tests » au lieu de 40 dans le bilan) ; informations M2R7-M-2 à M2R7-M-5.
- **N** (relance 5 de la mission 2, tête `36d2ed1`) : revue `revues/2026-09-28-moment-C-mission2r5-N.md` : « intégrable
  avec réserves écrites » ; M2R4-N-1 à M2R4-N-3 faits (85 remplacements d'objets globaux sur 85 refusés dans l'hôte réel
  non root ; 9 mutations demandées détectées ; test unitaire du code d'appel) ; 51 essais précédents conformes, 7
  nouveaux, 13 scénarios de l'hôte réel ; 16 mutations sur 22 détectées ; aucun chevauchement ; `npm run verify` vert
  (1 218 tests, 61 e2e) ; parcours non root 2 réussis. **Intégré** `c733179`. Réserves mineures : M2R5-N-1 (message de fin
  réécrit par `Object.prototype.toJSON` : message forgé refusé par le courtier ; fiche inexacte), M2R5-N-2 (tests).
  **Avis de clôture de la mission 2 (X3 partie 1) : favorable avec réserves** (clôture proposée au propriétaire).
- **L** (relance 5 de la mission 2 : préalables `ada12cb`, suite d'EC-49 `a2e9ae3`) : revue
  `revues/2026-09-28-moment-C-mission2r5-L.md` : « à corriger avant intégration » ; M2R4-L-1 à M2R4-L-3 faits et prouvés
  (U3f conforme en DOCX, XLSX, PPTX ; 14 bombes refusées en moins d'une seconde ; 141 essais conformes ; aucune
  régression X7 à X9) ; **M2R5-L-1** (régression de l'assemblage : `_rels/.rels` de la racine jamais lu comme relations,
  ressource externe de la racine plus signalée ; correctif `[^/]*` à deux endroits essayé par la revue) ; EC-49 : toutes
  les bombes d'origine refusées sans épuisement mémoire, aucun faux refus sur 41 modèles réels de LibreOffice, mais
  **M2R5-L-2** (budget contourné par 64 blancs avant la racine) et **M2R5-L-3** (refus de modèles plausibles : estimation
  du rendu grossière) ; M2R5-L-4 (valeurs répétées, préexistant) ; 29 mutations sur 36 détectées ; aucun
  chevauchement ; `npm run verify` vert sur les fusions avec `a689ae5` (1 438 tests ; un test de temps de N rejoué seul
  sous charge) et avec `6ff374c` (1 445 tests).
- **N** (complément de clôture de la mission 2, tête `d59ce53`) : revue `revues/2026-09-28-moment-C-mission2r6-N.md` :
  « intégrable » ; M2R5-N-1 fait (`tojson_fin*` se terminent normalement dans l'hôte réel non root, aucun message hors de
  `pos.call` ; 16 essais sous `node:vm`, 14 scénarios dans l'hôte réel ; jeton inobservable) ; M2R5-N-2 fait (U3, U6, U8
  à U11 détectées) ; `npm run verify` vert sur la fusion (1 228 tests, 61 e2e) ; parcours non root 2 réussis ; X3 20 sur
  20 ; aucun chevauchement. **Intégré** `34d66b4`. **Avis de clôture de la mission 2 (X3 partie 1) : favorable** (clôture
  proposée au propriétaire). Réserves mineures : M2R6-N-1 (rédaction de la fiche), M2R6-N-2 (5 mutations sans effet de
  sécurité).
- **L** (relance 6 de la mission 2, tête `551e7f5`) : revue `revues/2026-09-28-moment-C-mission2r6-L.md` : « intégrable » ;
  M2R5-L-1 et M2R5-L-5 faits (ressource externe et objet OLE de la racine signalés) ; M2R5-L-2 fait (toutes les parties
  comptées : 5 bombes de contournement refusées en 0,2 à 0,4 s, tas 5 à 28 Mo) ; M2R5-L-3 et M2R5-L-4 faits (borne du
  texte et des nœuds réellement produits au rendu ; aucun faux refus : DOCX 2,2 Mo/500 lignes, XLSX 2,5 Mo/400 lignes,
  classeur de 300 000 cellules, `Candy.otp`/2 000 lignes, 49 modèles réels) ; 162 essais conformes ; 18 mutations sur 21
  détectées ; aucun motif quadratique nouveau ; aucun chevauchement ; `npm run verify` vert sur la fusion avec `4b9b269`
  (1 481 tests, 61 e2e). **Mission 2 intégrée** `da2e6d4` ; textes L-6 appliqués (FORMATS, STATUS, CONTRACTS, registre,
  EC-49 en partie). Réserves mineures : M2R6-L-5 (pic de tas ~1 Go au refus d'une bombe de valeurs répétées),
  M2R6-L-7 (deux trous de test). **Avis de clôture de la mission 2 : favorable** (clôture proposée au propriétaire).

## Non vérifié

Windows et macOS ; `safeStorage` réel ; serveurs WebDAV et API de fournisseurs réels ; ouverture réelle des formats ;
évasion par code natif du bac à sable (lot X4) ; deux postes réels sur un même espace.
