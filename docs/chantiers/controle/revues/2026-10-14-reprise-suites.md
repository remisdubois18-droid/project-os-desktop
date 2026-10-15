# Reprise du 2026-10-14 — suites données aux constats

Coordination reprise par Claude, seul agent sur le projet depuis le 2026-10-14. Codex et Devin ont été arrêtés par le
propriétaire. Base reprise : `132e18f3` (ligne `codex/qualification-one-windows`). Branche de travail :
`claude/cool-curie-c6snmd`. Les revues en lecture seule du même jour sont publiées à côté de ce document :
`2026-10-14-reprise-audit.md`, `2026-10-14-reprise-plan.md` et `2026-10-14-reprise-zone-1-securite.md` à
`…-zone-4-formats-paquet-windows.md`. Elles décrivent l'état **avant** correctifs.

Légende des statuts :
- **corrigé** : correctif commité, essai qui échoue sur l'ancien code (« rouge avant ») puis réussit, sous Linux ;
- **corrigé, Windows non vérifié** : même chose, mais le comportement Windows réel n'a pas été exécuté ;
- **décision** : réservé au propriétaire, proposition faite, rien de décidé à sa place ;
- **décidé le 2026-10-15** : tranché par le propriétaire (R-53, `docs/coordination/REGISTRE_DECISIONS.md`), puis
  corrigé avec la même exigence de preuve (« rouge avant », puis vert) ;
- **ouvert** : non traité dans cette reprise ;
- **sans effet** : relu et vérifié, pas de défaut observable ;
- **accepté** : limite connue, consignée, sans correctif prévu.

## Zone 1 — sécurité (SEC-01, CH-78 à CH-103)

| Constat | Statut | Commit | Preuve |
|---|---|---|---|
| M-1 contrôle de schéma D-2 contourné par un nom « sqlite? » (`LIKE` et `_` joker) | corrigé | `e352dffa` | `sec-d2-objets-schema.test.ts` (déclencheur `sqlitez_parasite`, vue `sqlite1vue`) |
| M-2 jetons « grand-père » sans échéance (= zone 2 m7) | décidé le 2026-10-15 (1B), corrigé | `89fc01a7` | `grandfatherUntil` posé une fois à la migration, à 90 jours ; `sync-jetons-b16.test.ts` |
| M-3 SID Entra ID (`S-1-12-1-…`) jamais reconnus : aucune ACL posée | corrigé, Windows non vérifié | `489a1080` | `acl-ntfs.test.ts` (sorties `whoami` reconstituées) ; échec du dossier des réglages affiché en bannière (`vault.status.storageWarnings`, e2e `vault.spec.ts`) |
| M-4 jeton neuf perdu si l'écriture au coffre échoue (= zone 2 M2) | corrigé | `8e0d3a5e` | rotation en deux temps : l'ancien jeton reste valable jusqu'au premier usage du nouveau ; `sync-jetons-b16.test.ts` (réponse perdue, jeton déjà remplacé) |
| m-1 frein du coffre contourné par un alias de chemin | corrigé, Windows non vérifié | `b1eecd33` | clé = chemin réel, casse repliée sous Windows ; `vault-throttle.test.ts` (lien symbolique) |
| m-2 en-tête POSENC hostile : ~7 s de dérivation synchrone | corrigé | `b1eecd33` | borne N·r·p ≤ 2^17·8 en synchrone ; `appvault.test.ts` (7,1 s avant, refus immédiat après) |
| m-3 ouverture bloquante d'une FIFO | corrigé, Windows non vérifié | `b1eecd33` | `O_NONBLOCK` + contrôle du type ; `ouverture-non-bloquante.test.ts` (processus enfant borné : 8 s bloqué avant) |
| m-4 `vault.create`/`declare` : chemin non confiné, méthodes « always » | accepté | — | réglage du poste ; à garder dans le modèle de menace |
| m-5 coffre, réglages, protections, jetons écrits sans `fsync` | corrigé | `b1eecd33` | `writePrivateFileDurable` ; `files.test.ts`, `workspace-droits.test.ts` |
| m-6 démarrage en échec : processus sans fenêtre ni message | corrigé | `b1eecd33` | application construite lancée avec un registre corrompu : boîte « Project OS n'a pas pu démarrer », fichier intact (capture prise) |
| m-7 `vault.json` illisible remis à zéro en silence | corrigé | `b1eecd33` | copie `vault.json.illisible-*` gardée, motif dans `storageWarnings` ; `vault-manager.test.ts` |
| m-8 première pose de code libre ; frein en mémoire | accepté | — | documenté (SEC-B-15) |
| m-9 `shell.copySecret` copie une chaîne du rendu | accepté | — | borne 1-4096, effacement à 60 s |
| m-10 options affaiblissantes seulement journalisées ; aucun fusible Electron | décidé le 2026-10-15 (3B), corrigé | `52f7acea` | `NODE_OPTIONS` coupé, `OnlyLoadAppFromAsar` actif, `RunAsNode` et inspection gardés ; contrôle au paquetage (`check-package`) ; vérifié sur un exécutable Electron 44 basculé |
| m-11 `showItemInFolder` et dossiers `PREVIEW_PREFIX*` | accepté | — | révéler n'est pas exécuter |
| m-12 paramètres KDF sous la recommandation OWASP | décidé le 2026-10-15 (4C), corrigé | `1f3ed12a`, `641c5bed` | N = 2^17 pour tout fichier POSENC écrit ; lecture d'un fichier 2^15 vérifiée (`tests/fixtures/posenc/ancien-n15.posbackup`). Régression e2e corrigée : sous Electron, une dérivation prend environ 1 s ; le coffre garde son contenu déverrouillé et la temporisation part de l'échec (`appvault.test.ts`, `vault-throttle.test.ts`) |
| m-13 jetons du point : mode non appliqué si le temporaire préexiste | corrigé | `b1eecd33` | temporaire recréé en 0600 (`writePrivateFileDurable`) |
| m-14 catalogue d'intégrité indisponible : repli muet | corrigé | `4e428615` | `audit-lignes-poste.test.ts` |
| i-6 `depth++` avant `SAVEPOINT` | sans effet | — | le `finally` de la transaction extérieure remet le compteur à zéro ; aucun effet observable |
| i-1 à i-5, i-7 à i-9 | ouvert (information) | — | voir la revue |

## Zone 2 — synchronisation et R-48

| Constat | Statut | Commit | Preuve |
|---|---|---|---|
| M1 copies notées « servies » avant réception : perte silencieuse, retraits jamais livrés | corrigé | `a9598639` | capacité `copies-ack` ; `sync-copies-accuse.test.ts` (réponse perdue réémise, retrait perdu réémis, ancien poste inchangé) |
| M2 rotation du jeton : réponse perdue = poste verrouillé | corrigé | `8e0d3a5e` | voir zone 1 M-4 |
| M3 réalignement face à un point au schéma plus ancien : perte silencieuse | corrigé | `c9c47588` | copie servie mise à niveau par les migrations du poste, sinon réalignement refusé et copie gardée ; `realign-report.test.ts` |
| M4 cinq cas `sync-conflicts` sous 20 s, contrôle de non-perte trop faible | corrigé | `1e8fbdb1` | délai propre de 60 s ; `conflictsDropped` et saisie hors ligne vérifiés (mutation détectée par les 5 cas) |
| m1 conflit « droit retiré » parti avec le projet perdu | corrigé (essais) | `1e8fbdb1` | compte rendu `sync.realigned` et saisie gardée dans `sync_ops` vérifiés ; guide utilisateur à compléter |
| m2 troncature à 1000 copies : remise oubliée, retrait jamais émis | corrigé | `96a83dfd` | `copies-partielles.test.ts` (1005 objets modifiés puis 5 supprimés) |
| m3 cache des pièces jugé sur la taille seule | corrigé | `96a83dfd` | empreinte SHA-256 vérifiée ; `copies-v2.test.ts` |
| m4 une copie illisible fait échouer toute la liste | corrigé | `96a83dfd` | `GuestMeetingSummary.unreadable` ; `meetings-copies.test.ts` |
| m5 filtre du journal sur le nom ou l'identifiant | sans effet | — | l'acteur est reposé (nommé) à chaque appel de l'API : un acteur avec identifiant mais sans nom n'est pas atteignable ; l'essai écrit pour le démontrer passait aussi sur l'ancien code, il n'a pas été gardé |
| m6 DDL de `sync.0013` hors du gel | corrigé | `96a83dfd` | `migrations-frozen.test.ts` (texte de `upgradeStationRangesForRealign`, `sync.0013`, `sync.0015`) |
| m7 jeton grand-père | décidé le 2026-10-15 (1B), corrigé | `89fc01a7` | voir zone 1 M-2 |
| m8 portée des objets non retrouvés | décidé le 2026-10-15 (8C), corrigé avec un résidu | `9297ffa4` | portée de l'opération de création, pour les seules créations reçues avant `sync.0012` ; `sync-pull-filtre.test.ts`. Résidu servi à tous (objet de projet né dans la copie initiale du point, supprimé avant `sync.0012`) : « servi à personne » retiendrait aussi les objets de l'espace ; écart à confirmer (rapport R-53) |
| m9 `produced` d'une copie de réunion et règles de masquage | décidé le 2026-10-15 (10A), corrigé | `b513e216` et suite de la revue indépendante | `produced` filtré par les règles du compte invité ; compte rendu retenu dès qu'un élément produit est masqué (il le nomme) ; portée incalculable : ni l'un ni l'autre ; `meetings-copies.test.ts`. Articulation avec Q-21 (b) à confirmer |
| m10 fusion à trois points limitée au poste qui enregistre | accepté | — | décision MA48-9 |

## Zone 3 — moment C des chantiers G, K, L, M, N, U (MC90)

| Constat | Statut | Commit | Preuve |
|---|---|---|---|
| `expectedAccountId` absent du pont, garde U-16 (a) non construite | corrigé | `7eb61fb8` puis `23808de2` | `access-compte-attendu.test.ts` (5 cas) ; client : `compte-attendu-client.test.ts` (4 cas) ; e2e accès et équipe |
| Régression introduite par `7eb61fb8` : relectures refusées au changement de compte (le backend notifie avant de répondre) | corrigé | `23808de2` | constatée par la recette e2e complète de `1e8fbdb1` (3 parcours rouges) ; vert après |
| MC88-U-9 opération mixte (K) | décidé le 2026-10-15 (9A), corrigé | `49a6686a` | écart consigné au point, capacité `realign-signal`, réalignement du poste ; `sync-pull-filtre.test.ts` |
| MC88-M-5, M-6, U-4, U-8, L-7, L-9 | ouvert (mineur ou information) | — | voir la revue |
| Verdicts : G, L, M, N, U levables ; K levable sous réserves | constat | — | la levée formelle revient à la coordination, pas à un chantier |

## Zone 4 — formats, paquet, Windows

| Constat | Statut | Commit | Preuve |
|---|---|---|---|
| `build/sheetjs` non préparé, contrôle du paquet permissif | corrigé | `d848508a`, `5e9be660`, `7ff4b5fa` | `build.mjs` prépare le composant ; `check-package` l'exige ; l'essai du paquet le prépare lui-même |
| Version 0.8.0 sans garde avant installateur | corrigé | `7ff4b5fa` | version 0.9.0 ; `dist:win` refuse une version déjà remise (`distributed-versions.mjs`) |
| Worker XLSB sans confinement, dépendance au fusible `RunAsNode` non écrite | corrigé (Node), Windows non vérifié | `0fdc2390` | `--permission` limité au dossier de travail ; `documents-xlsb.test.ts` (sonde : lecture et écriture hors du dossier et lancement refusés) ; e2e XLSB sous Electron 44 ; dépendance consignée dans `DEPENDENCIES.md` |
| Recette de nuit : pointe mouvante exécutée, « compte jetable » déclaratif | corrigé, Windows non vérifié | `0fd4910a` | révision épinglée par défaut, `-SuivreLaPointe` explicite, refus sous jeton administrateur ; analyse PowerShell 7.4.6 et refus vérifiés hors Windows |
| Compte jetable laissé si la suppression du profil échoue | corrigé, Windows non vérifié | `0fdc2390` | deux blocs séparés, nouvelles tentatives |
| Délais des essais Windows (3 nuits rouges) | corrigé (cause), Windows non vérifié | `1e8fbdb1` | ~2 000 insertions en validation automatique regroupées (MC43-M-3 : 3 s → 0,17 s sous Linux) ; délais propres pour les essais qui écrivent réellement |
| « Qualification composée » sur d'autres révisions que la tête | constat | — | vérification complète rejouée sur la tête de cette branche (sous Linux, voir plus bas) ; Windows : zéro essai |
| Export XLSB commencé avant `checkAccess` | sans effet | — | `Dispatcher.execute` passe les gardes, dont le contrôle d'accès, avant tout gestionnaire ; l'export revérifie l'accès et la session après la conversion (`office-export.ts`) |
| Licence SheetJS hors de `npm run licenses` | corrigé | `43895f2a` | l'inventaire prépare et inspecte SheetJS CE 0.20.3 (Apache-2.0, avis, provenance, empreintes) |
| ONE sans bac à sable OS | décidé le 2026-10-15 (11A), corrigé | `fe8dc924` | profil Bubblewrap comme ODB, sans repli non confiné ; `one-isolation.test.ts` (témoins réels), `documents-one` réel |
| corpus ONE fictif ; 20 cases « couvertes » avec convertisseur simulé | ouvert | — | voir la revue |

## Vérification sur le produit assemblé (Linux)

- Tête `1e8fbdb1` : Vitest 4 299 réussis, 1 échec, 89 ignorés. L'échec est la matrice des formats, qui exige
  `imports-odb` ; ODB réel indisponible ici (Debian 13, bwrap, LibreOffice Base). Ce cas environnemental est déjà
  connu. e2e : 134 réussis, 3 échecs (la régression de `7eb61fb8`, corrigée par `23808de2`), 4 ignorés.
- Tête finale : voir le paragraphe du 2026-10-14 dans `docs/STATUS.md`.

## Décisions du propriétaire du 2026-10-15 (R-53)

Réponse du propriétaire : « 1B, 2B, 3B, 4C, 5C, 6A+B, 7A, 8C, 9A, 10A, 11A, 12B ». Options et suites :
`docs/coordination/reponses/REP-20261015-R-53.md`.

1. (1B) Jetons sans échéance : date limite à 90 jours — fait, `89fc01a7`.
2. (2B) Valeur égale au nom de compte (audit S1) : remplacée par une valeur fictive, historique non réécrit — fait,
   `ca9fede8`, puis son nom court 8.3 (`81643bf6`). Reste dans la pointe publiée de `claude/recette-windows`
   (journal de recette) : à décider par le propriétaire.
3. (3B) Fusibles Electron — fait, `52f7acea`. (4C) KDF N = 2^17 — fait, `1f3ed12a`, `641c5bed`.
4. (5C) Recette de nuit : non réinstallée ; lancement à la demande seulement. Aucune tâche n'a été relancée.
5. (6A+B) Qualification Windows : GitHub Actions Windows pour les essais automatiques, machine virtuelle Windows 11
   locale pour l'installateur, l'audio et la recette. Les exécutions Windows facturables restent à lancer avec
   l'accord du propriétaire : proposition chiffrée dans le rapport R-53.
6. (7A) Pas de signature ; diffusion de test restreinte jusqu'à la qualification Windows. (12B) Recette humaine sous
   Windows 11, après la qualification de l'installateur.
7. (8C, 9A, 10A, 11A) Corrigés : `9297ffa4`, `49a6686a`, `b513e216`, `fe8dc924`. Pour 8C, la seconde moitié de
   l'option (« introuvable : servi à personne ») n'est pas appliquée : écart expliqué dans le rapport, à confirmer.
8. Inchangé et réservé au propriétaire : distribution, licence, données réelles, validation finale.

## Limites

- Aucun essai Windows. Non exécutés : ACL, `whoami` d'un compte Entra ID, périphériques et canaux nommés, modèle de
  permissions Node avec les noms courts 8.3, tâche planifiée, compte jetable.
- Les revues de zone ont été faites en lecture seule le même jour. Les correctifs n'ont pas fait l'objet d'une revue
  indépendante par un autre agent : le propriétaire a arrêté les autres agents.
