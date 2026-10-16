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

## Cause (déduite des sources ; sonde de la recette concordante, run 38900323237, voir « Vérifications »)

Audit en lecture seule du 2026-10-16 (sources de Node 24.21.0, des correctifs d'Electron 44.7.0 et de libc++) :
`fs.rmSync` passe toujours par `std::filesystem` (`remove_all` en récursif, `remove` sinon) ; sous Windows, libc++
refuse un fichier à l'attribut lecture seule (`permission_denied`, rendu `EPERM`) et peut s'arrêter à mi-chemin. Le
correctif embarqué par Electron (nodejs/node#64453) ne réagit qu'à `operation_not_permitted` : il ne couvre pas ce cas.
`node` (bâti avec la STL de Microsoft), `unlinkSync` et `fs.promises.rm` (libuv, rimraf de Node) ne sont pas concernés.
Le point de synchronisation, lancé par le binaire d'Electron en mode Node, l'est aussi. La recette Windows exécute
désormais une sonde témoin (`scripts/windows/sonde-rmsync-lecture-seule.mjs`, codes fermés) sous `node` puis sous le Node
d'Electron, et rejoue sous Electron une partie des essais à vrais fichiers en lecture seule (étape « Read-only removals
under Electron's Node », ajoutée par `8eafef90` ; liste réduite par `12ef80ed`) :

- rejoués (aucun rejeu vert à ce jour, voir « Vérifications ») : contrat synchrone (`files-remove-tree`), export XLSB
  (`documents-xlsb-cleanup`, `documents-xlsb-export-leftover`), M1 et M2 (`backup-restore-lecture-seule`), M4
  (`content-store-temporaires-lecture-seule`), B2 (`station-rm-lecture-seule`, `station-rm-lecture-seule-reel`,
  `sync-station-lecture-seule`) ;
- **non rejoués sous Electron** : lecteur Access (`imports-access-cleanup`, `imports-access-leftover`), B1 et M3
  (`documents-readonly-real`, `documents-readonly-cleanup`), B3 (aucun essai dédié ; exercé indirectement par la jonction
  à portée partielle de `sync-station-lecture-seule` en mode réel, retrait du dossier non contrôlé). Sous
  `ELECTRON_RUN_AS_NODE`, `process.defaultApp` n'est pas posé : le produit se croit installé, cherche le composant Access
  dans les ressources et ignore le convertisseur d'essai (CH-79) ; la machine hébergée n'a pas LibreOffice. Ces
  corrections ne sont prouvées que sous Linux (imitation du `rmSync` d'Electron).

Le parcours de l'application installée (job « Installateur ») ne remplace pas le rejeu Access : il attend seulement
« Lecteur Access disponible ». Il prouve que la sonde du lecteur finit sans erreur bloquante dans l'application
installée (le symptôme d'origine, « jamais disponible », est levé), pas que ses dossiers de travail sont retirés : un
dossier resté laisse le lecteur « disponible » avec un avertissement, que le parcours ne contrôle pas.

## Corrections intégrées

| Constat | Site | Effet sous Windows (avant) | Correction | Commit | Relecture |
|---|---|---|---|---|---|
| Export XLSB, sonde Access | `documents/xlsb.ts`, `imports/access.ts` | export « erreur interne », Access jamais disponible | contrat `removeWorkDirectory` / `runInWorkDirectory` | `0887b14f` | approuvé, 5 mineures |
| Contrat synchrone | `util/files.ts` | — | `removeTreeSync` (unlinkSync/rmdirSync, liens symboliques et jonctions vers un chemin jamais suivis ; noms parcourus en octets depuis `bb6a04c6` ; un seul système de fichiers depuis `cc586189`, voir plus bas) | `782719c9` | essai dédié |
| B1 | `documents/service.ts` (export de modèle), `package.ts` | création d'extension impossible | `runInWorkDirectory` ; copie écrite comme un fichier neuf | `1e56b245` | approuvé, 4 mineures |
| M3 | `documents/converter.ts` | copie du document laissée à chaque export/aperçu | contrat commun, trace si le dossier reste | `1e56b245` | idem |
| M1 | `backup/archive.ts` | refus d'origine masqué, copie des données laissée | retrait sans lever, `details.leftoverDirectory` ; écran : jamais « aucun fichier partiel » si un dossier reste | `a02833aa` | approuvé, 5 mineures |
| M2, M4 | `backup/operation.ts`, `content-store/store.ts` | restes accumulés, temporaires comptés à tort | `removeTreeSync`, `unlinkSync`, comptage exact | `a02833aa` | idem |
| B2 | `sync/station.ts` (`rmWithRetry`) | 2ᵉ réalignement refusé, jonction et 1ᵉʳ démarrage du point refusés (« antivirus ? »), gel 1,4 s | `removeTreeSync` ; reprises gardées pour les vrais verrous | `ed5a219e` | approuvé, 7 mineures |
| Avertissements perdus | `imports/access.ts`, `imports/service.ts`, `documents/office-export.ts` | import refusé pour une raison fausse ; refus sans avertissement | avertissement hors de l'empreinte de l'aperçu, joint aux refus | `ed5a219e` (*) | approuvé, 6 mineures |
| B3 | `sync-server/authority.ts` (état réduit) | jonction à portée partielle et réalignement impossibles | `removeWorkDirectory` sans lever ; état servi, reste consigné `[point]` | `2b12a76f` (chantier sync-timeout-v2, même fichier) | produit jugé sain ; essai allégé à l'intégration |
| Relecture croisée : dossiers créés par une restauration | `backup/archive.ts` | annulation ou échec : un fichier enregistré par la personne dans un dossier tout juste créé était effacé (`rm` récursif) | retrait un à un, seulement vides, jamais au-dessus du plus haut créé ; chemin rendu par `mkdirSync` sous Windows (`\\?\C:\…`) ramené à sa forme ordinaire ; reprises bornées sous Windows | `cc586189` | refusé (défaut Windows), corrigé à l'intégration |
| Relecture croisée : montage dans un arbre retiré | `util/files.ts` (`removeTreeSync`), `sync/realign.ts` | dossier NTFS monté (jonction `\??\Volume{GUID}\`) parcouru et vidé (déduit des sources de libuv) ; montage Linux idem (vérifié) | `EXDEV` qui nomme le montage, rien lu ni effacé dedans ; bilan du réalignement exact | `cc586189` | idem ; Windows démontré par imitation seulement |
| Relecture croisée : avertissement Access sur erreur interne | `imports/service.ts`, `util/errors.ts` | dossier resté signalé sur la console seulement | traduction de la frontière (`toErrorData`, déplacée dans `util/errors.ts`) puis avertissement | `cc586189` | idem |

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
  installée sans échec (export XLSB et lecteur Access compris ; pour Access, voir la portée de ce parcours ci-dessus).
- Windows, rejeu sous le Node d'Electron (relu le 2026-10-16) : jamais vert à ce jour. Run 38900323237 (`11e181eb`, journal
  du job 116970745455 conservé par la relecture croisée) : sonde `node` « rmSync=ok », sonde Electron 44.7.0
  « rmSync=EPERM resteApresRmSync=true » (concordant avec la cause ci-dessus) ; essais : 7 fichiers en échec sur 12
  (45 essais), dont Access (composant cherché dans les ressources) et conversions (pas de convertisseur). Run 38912913209
  (`a3ec42d1`) : étape en échec (état lu par l'API de GitHub ; journal non relu ici, absence de blocage supposée). Aucune recette sur `12ef80ed` ou
  après. Correctif de la relecture croisée du 2026-10-16, non encore éprouvé sous Windows : l'extrait borné et l'artefact
  de la tâche gardent aussi le journal de ce rejeu (sonde et code de sortie compris), à part de celui de la suite sous
  `node` (filtres de l'extrait simulés sous Linux sur le journal du job 116970745455 : résumé « 7 failed | 5 passed »,
  sonde et code de sortie extraits).
- Windows, rejeu sous le Node d'Electron, **premier vert** : run 38948936384 (`1ddaf658`, après les corrections de la
  relecture croisée), étape « Read-only removals under Electron's Node » réussie : 8 fichiers, 72 essais réussis, 1 ignoré,
  0 échec (contrat synchrone, export XLSB, M1, M2, M4, B2 sous Electron 44.7.0, vrais fichiers en lecture seule) ; sonde
  identique aux runs précédents : `node` « rmSync=ok », Electron « rmSync=EPERM resteApresRmSync=true », retrait par libuv
  « ok » dans les deux cas. Extrait borné et journal conservé par la tâche (correctif rc-essais) : vérifiés sur ce run.
- Durée de l'étape « Unit and integration tests » sous le profil lent (API de GitHub) : 57 min (run 38900323237) puis
  67 min (run 38912913209) pour `timeout-minutes: 70` ; 61 min (run 38948936384, délai porté à 110 min). Le plafond de 10 min d'un délai majoré ne garantit donc pas que
  l'étape finisse après un blocage (`tests/helpers/echelle-delais.mts`).

## Points ouverts

- Rejeu sous Electron incomplet (Access, B1, M3, B3) : piste de la relecture croisée, hors du périmètre du correctif de
  recette (fichiers de montage des essais) : poser `process.defaultApp` pour cette seule étape, puis y remettre ces
  fichiers. Le parcours Access (`tests/e2e/imports-access.spec.ts`) pourrait aussi exiger l'absence de l'avertissement
  « n’a pas pu être supprimé ». À décider par la coordination.
- Délai de l'étape « Unit and integration tests » : porté de 70 à 110 min et celui de la tâche de 90 à 150 min à
  l'intégration (67 min de base mesurés, plus deux plafonds de 10 min et une marge pour les essais ajoutés) ; à revoir
  si la durée de base continue de croître.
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
- Relecture croisée du 2026-10-16 (chantier rc-documents, `3baf1f36`) : seul le **relevé automatique** au retour
  (`documents.syncExternal` avec `automatic: true`, paramètre facultatif ajouté au contrat) admet l'identité
  réutilisable ; le bouton « Vérifier les fichiers modifiés » et « Relire » relisent chaque copie en entier. Un document
  OneNote refusé (lecteur, ou copie illisible à l'ouverture) n'arrête plus le relevé du projet : il est nommé à la fin,
  avec les versions enregistrées. Une copie de travail est lue avec une borne (`MAX_DOCUMENT_BYTES`, 50 Mo, comme
  l'import) : au-delà, refus au motif exact (jamais « verrouillé »), passée sans erreur par le relevé automatique.
  Choix prudent à confirmer par le propriétaire : une version « hors application » de plus de 50 Mo, possible avant,
  ne l'est plus (génération, import et archivage de ce document refusés tant que la copie n'est pas réduite).
- Points ouverts : une copie présente mais illisible s'affiche « supprimée » faute d'état `unreadable` dans le contrat
  `WorkingCopyStatus` (changement de contrat, COORD) ; l'archivage d'une copie OneNote modifiée la fige sans la relever
  (la génération, elle, la refuse) ; la clôture et la validation ne relèvent pas les copies de travail.
