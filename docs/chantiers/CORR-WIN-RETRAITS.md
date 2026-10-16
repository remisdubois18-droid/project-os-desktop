# CORR-WIN-RETRAITS — Retraits de dossiers à fichiers en lecture seule sous Windows (Electron)

- **Branche** : `claude/cool-curie-c6snmd`
- **Responsable** : COORD (seul agent du projet depuis le 2026-10-14) ; chantiers délégués à fichiers disjoints, chacun
  relu de façon indépendante avant intégration (procédure de contrôle des chevauchements, CTRL-5).
- **UC touchés** : UC-03 (sauvegarde, restauration), UC-06 (import Access), UC-23 à UC-28 (documents, exports, XLSB),
  UC-38 (création d'extension), UC-42 (synchronisation : jonction, réalignement, point).
- **Fonction transversale** : `TECH.retrait-lecture-seule` (registre), contrat `src/backend/util/files.ts`.

## Constat d'origine (vérifié sur Windows réel)

Recette hébergée `windows-2022` du 2026-10-15 (runs 38751321900 et 38866734044), application assemblée et application
installée : l'export XLSB restait sur « Erreur interne inattendue » avec, au journal de l'application,
`documents.exportOfficeFile Error: EPERM, Permission denied … at rmSync`, et le dossier de travail restait avec ses
fichiers écrits en lecture seule (`request.json`, `source.xlsx`, `worker.mjs`, `xlsx.mjs`). Le lecteur Access n'était
jamais « disponible » dans Electron, alors que les mêmes essais passaient sous `node`.

## Cause (déduite des sources, à confirmer par la sonde de la recette)

Audit en lecture seule du 2026-10-16 (sources de Node 24.21.0, des correctifs d'Electron 44.7.0 et de libc++) :
`fs.rmSync` passe toujours par `std::filesystem` (`remove_all` en récursif, `remove` sinon) ; sous Windows, libc++
refuse un fichier à l'attribut lecture seule (`permission_denied`, rendu `EPERM`) et peut s'arrêter à mi-chemin. Le
correctif embarqué par Electron (nodejs/node#64453) ne réagit qu'à `operation_not_permitted` : il ne couvre pas ce cas.
`node` (bâti avec la STL de Microsoft), `unlinkSync` et `fs.promises.rm` (libuv, rimraf de Node) ne sont pas concernés.
Le point de synchronisation, lancé par le binaire d'Electron en mode Node, l'est aussi. La recette Windows exécute
désormais une sonde témoin (`scripts/windows/sonde-rmsync-lecture-seule.mjs`, codes fermés) sous `node` puis sous le Node
d'Electron, et rejoue les essais à vrais fichiers en lecture seule sous Electron : tant que ce rejeu n'a pas été lu, les
corrections B1 à M4 ne sont prouvées que sous Linux (imitation du `rmSync` d'Electron).

## Corrections intégrées

| Constat | Site | Effet sous Windows (avant) | Correction | Commit | Relecture |
|---|---|---|---|---|---|
| Export XLSB, sonde Access | `documents/xlsb.ts`, `imports/access.ts` | export « erreur interne », Access jamais disponible | contrat `removeWorkDirectory` / `runInWorkDirectory` | `0887b14f` | approuvé, 5 mineures |
| Contrat synchrone | `util/files.ts` | — | `removeTreeSync` (unlinkSync/rmdirSync, liens jamais suivis ; noms parcourus en octets depuis `bb6a04c6`) | `782719c9` | essai dédié |
| B1 | `documents/service.ts` (export de modèle), `package.ts` | création d'extension impossible | `runInWorkDirectory` ; copie écrite comme un fichier neuf | `1e56b245` | approuvé, 4 mineures |
| M3 | `documents/converter.ts` | copie du document laissée à chaque export/aperçu | contrat commun, trace si le dossier reste | `1e56b245` | idem |
| M1 | `backup/archive.ts` | refus d'origine masqué, copie des données laissée | retrait sans lever, `details.leftoverDirectory` ; écran : jamais « aucun fichier partiel » si un dossier reste | `a02833aa` | approuvé, 5 mineures |
| M2, M4 | `backup/operation.ts`, `content-store/store.ts` | restes accumulés, temporaires comptés à tort | `removeTreeSync`, `unlinkSync`, comptage exact | `a02833aa` | idem |
| B2 | `sync/station.ts` (`rmWithRetry`) | 2ᵉ réalignement refusé, jonction et 1ᵉʳ démarrage du point refusés (« antivirus ? »), gel 1,4 s | `removeTreeSync` ; reprises gardées pour les vrais verrous | `ed5a219e` | approuvé, 7 mineures |
| Avertissements perdus | `imports/access.ts`, `imports/service.ts`, `documents/office-export.ts` | import refusé pour une raison fausse ; refus sans avertissement | avertissement hors de l'empreinte de l'aperçu, joint aux refus | `ed5a219e` (*) | approuvé, 6 mineures |
| B3 | `sync-server/authority.ts` (état réduit) | jonction à portée partielle et réalignement impossibles | `removeWorkDirectory` sans lever ; état servi, reste consigné `[point]` | `2b12a76f` (chantier sync-timeout-v2, même fichier) | produit jugé sain ; essai allégé à l'intégration |

(*) Traçabilité : les fichiers du chantier « avertissements perdus » (`office-export.ts`, `imports/access.ts`,
`imports/service.ts`, `tests/integration/documents-xlsb-export-leftover.test.ts`,
`tests/integration/imports-access-leftover.test.ts`) sont entrés par erreur dans le commit `ed5a219e`, dont le message
ne décrit que B2 (index déjà rempli par `git apply --3way`). Le contenu est celui que la relecture a approuvé ; l'historique
publié n'a pas été réécrit.

## Vérifications

- Linux (vérifié) : pour chaque chantier, essai rouge avant (imitation du `rmSync` d'Electron) et vert après ; suites
  existantes des modules touchés vertes (documents 171, sauvegarde et magasin 200, synchronisation et imports 485) ;
  e2e Electron complet : 138 réussis, 4 ignorés, 0 échec (Electron 44.4.5 local à ce moment ; aligné ensuite sur 44.7.0).
- Windows : recette intermédiaire du 2026-10-16 (run 38888241556, avant ce lot) : e2e sur les sources et application
  installée sans échec (export XLSB et lecteur Access compris). Rejeu sous le Node d'Electron : à lire à la prochaine
  recette.

## Points ouverts

- Contrats d'API sans champ d'avertissement (`documents.exportTemplateFile`, `exportPdf`, `previewPdf`,
  `ImportBatchDetail`) : un dossier resté après un succès n'est tracé que sur la sortie d'erreur du poste (aucun fichier
  journal). Ajouter un champ `warnings` est un changement de contrat (COORD) avec écran à prévoir (décision proposée au
  propriétaire, `OPEN_QUESTIONS.md`).
- Réglé par le chantier sync-station-suite (2026-10-16) : attente asynchrone des reprises dans les quatre appels du
  réalignement (fil principal non gelé) ; message exact, sans « antivirus », pour un dossier choisi qui contient des
  éléments ; copie précédente restée après un réalignement dite dans le bilan. Reste : `removeStationData` et
  `pruneUndesignatedContents` gardent l'attente synchrone (appelants synchrones), y compris pendant `sync.join` au poste et
  le service de l'état réduit au point ; N contenus verrouillés coûtent N × 1,4 s.
- `LOCKED` classe encore EPERM, EACCES et ENOTEMPTY comme verrous (nécessaire pour les vrais verrous Windows) : un dossier
  choisi qui paraît vide peut encore afficher le message « antivirus » (hypothèse d'un effacement en attente, non vérifiée).

## Empreintes des documents (chantiers docs-sha-cache `fdfaf4bc` et docs-sha-suite)

Même famille de constat Windows (métadonnées NTFS qui ne distinguent pas une modification de même taille dans le même
pas d'horloge, mécanisme établi par élimination) : toute **décision** relit les octets (version créée par « Relire »,
conservation avant génération ou import, archivage, contrôle d'un modèle, ouverture, aperçu, export, divergences) ;
l'**affichage** et le **relevé d'un projet au retour dans l'application** admettent une identité réutilisable (appareil,
nœud, taille, dates de modification et de changement, mémorisée seulement si les deux dates précèdent la lecture de
10 s). Une modification que cette identité ne distingue pas (dates remises à dessein) n'est que différée.

- Comportement précisé : l'archivage d'un document dont la copie de travail diffère de sa dernière version enregistre
  d'abord cette copie comme version « hors application » (la règle existait ; elle ne dépend plus d'une empreinte
  mémorisée). Sur un document validé, cette version apparaît « à examiner » sur le document archivé.
- Coût mesuré (Linux, disque en mémoire) : relecture complète ≈ 60 ms par copie de 20 Mo ; sur un partage réseau, en
  proportion du débit (hypothèse).
- Points ouverts : une copie présente mais illisible s'affiche « supprimée » faute d'état `unreadable` dans le contrat
  `WorkingCopyStatus` (changement de contrat, COORD) ; l'archivage d'une copie OneNote modifiée la fige sans la relever
  (la génération, elle, la refuse) ; la clôture et la validation ne relèvent pas les copies de travail.
