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
d'Electron, et rejoue sous Electron les essais à vrais fichiers en lecture seule (étape « Read-only removals under
Electron's Node », ajoutée par `8eafef90` ; liste réduite par `12ef80ed`, complétée par le chantier rejeu-electron, voir
« Rejeu sous le Node d'Electron » ci-dessous) :

- rejoués, verts sous Windows (run 38948936384) : contrat synchrone (`files-remove-tree`), export XLSB
  (`documents-xlsb-cleanup`, `documents-xlsb-export-leftover`), M1 et M2 (`backup-restore-lecture-seule`), M4
  (`content-store-temporaires-lecture-seule`), B2 (`station-rm-lecture-seule`, `station-rm-lecture-seule-reel`,
  `sync-station-lecture-seule`) ;
- remis dans le rejeu par le chantier rejeu-electron, **pas encore rejoués sous Windows** (vérifiés sous Linux avec le
  Node d'Electron local seulement) : lecteur Access (`imports-access-cleanup`, `imports-access-leftover`), B1 et M3
  (`documents-readonly-real`, `documents-readonly-cleanup`), B3 (`sync-point-etat-lecture-seule`, essai dédié nouveau).
  Ils en étaient exclus parce que sous `ELECTRON_RUN_AS_NODE`, `process.defaultApp` n'est pas posé : le produit se croit
  installé, cherche le composant Access dans les ressources et ignore le convertisseur d'essai (CH-79). Tant qu'une
  recette ne les a pas rejoués, ces corrections ne sont prouvées que sous Linux (imitation du `rmSync` d'Electron).

Le parcours de l'application installée (job « Installateur ») ne remplace pas le rejeu Access : il attend seulement
« Lecteur Access disponible ». Il prouve que la sonde du lecteur finit sans erreur bloquante dans l'application
installée (le symptôme d'origine, « jamais disponible », est levé), pas que ses dossiers de travail sont retirés : un
dossier resté laisse le lecteur « disponible » avec un avertissement, que le parcours ne contrôle pas.

## Rejeu sous le Node d'Electron (chantier rejeu-electron, 2026-10-16 ; proposition A de `OPEN_QUESTIONS.md`)

- **Montage** `tests/setup-rejeu-electron.ts`, chargé par `vitest.config.mts` seulement sous `POS_TEST_REJEU_ELECTRON=1`,
  posée par l'étape pour la seule commande Vitest du rejeu (retirée ensuite). Effet unique : `process.defaultApp = true`
  dans les processus d'essai, la valeur qu'Electron pose pour un lancement `electron <chemin>` (développement, e2e). Ni le
  produit, ni `appIsPackaged`, ni aucune variable d'environnement ne changent : la règle CH-79 (aiguillages refusés en
  mode installé) reste entière, éprouvée par `packaged-env`. Refus avant tout essai si la variable est posée hors du Node
  d'Electron (`process.versions.electron` absent, ou `ELECTRON_RUN_AS_NODE` différent de 1 : le rejeu ne prouverait
  rien), si elle vaut autre chose que `1`, ou si `appIsPackaged()` reste vrai malgré le montage. Sans la variable, la
  configuration résolue est l'historique, à l'identique (vérifié).
- **Rejoués** (13 fichiers) : les 8 d'avant, plus :
  - lecteur Access (`imports-access-cleanup`, `imports-access-leftover`) : composant de `build/access` et Java 21 de
    l'étape « Optional Access reader », qui pose `PROJECT_OS_REQUIRE_ACCESS=1` ; absence du composant = échec, jamais un
    essai ignoré (trace `[recette] … lecteur Access exigé` dans le journal et l'extrait) ;
  - B1 et M3 (`documents-readonly-real`, `documents-readonly-cleanup`) : ces essais n'ont jamais dépendu de LibreOffice ;
    ils désignent un convertisseur **simulé** (`PROJECT_OS_CONVERTER`, script relancé par le Node d'Electron). Sans le
    montage, le produit l'ignorait et retenait le LibreOffice du poste, ou aucun : essais en **échec**, pas ignorés. Ils
    éprouvent la chaîne du produit (copie d'entrée inscriptible, dossier de travail, retrait), jamais une conversion
    réelle ;
  - B3 (`sync-point-etat-lecture-seule`, nouveau) : jonction d'un compte à portée partielle et deux demandes de l'état
    réduit, vrais fichiers en lecture seule, aucune panne injectée ; une observation transparente du retrait
    (`rmSync` ou `fs.promises.rm`, appel transmis tel quel) relève que le dossier retiré contenait bien la copie
    restaurée en 0o400 (non-vacuité), puis rien ne doit rester ni être consigné « non retiré ».
- **Correction d'essai** : `imports-access-cleanup` retirait ses dossiers restés (fichiers en 0o400) par le vrai
  `rmSync`, que le Node d'Electron refuse sous Windows : `removeTreeSync`, comme `imports-access-leftover`, plus un retrait
  en fin de fichier.
- **Journal** : reporter détaillé ; chaque essai ignoré y figure (avec son motif quand il est ignoré à l'exécution,
  `context.skip` ; sans motif quand il l'est d'avance, `skipIf`), et l'extrait borné les nomme (« skipped tests (never
  counted as proof) ») ; ce reporter remplace ceux de Vitest, l'étape ne produit donc pas d'annotations GitHub. Attendu sous Windows (hypothèse) : 105 essais dont 1 ignoré
  (`files-remove-tree`, nom non UTF-8, Linux seulement, déjà ignoré au run 38948936384).
- **Reste non rejoué, et pourquoi** : la résolution des composants installés (ressources de l'application ; le rejeu
  tourne en mode développement), éprouvée par le job « Installateur » ; une conversion réelle (aucun LibreOffice sur la
  machine hébergée) ; le point lancé comme processus séparé par `point-admin/process.ts` (B3 est éprouvé dans le
  processus de l'essai, même Node d'Electron) ; `sync-point-etat-retrait` (imitation, nettoyage par `rmSync`) et
  `imports-access-leftover-interne` restent hors de la liste (hors du périmètre de ce chantier).
- **Hypothèses Windows, non vérifiées** : `soffice.cmd` lancé par `cmd.exe` relance `electron.exe` (application
  graphique) et en rend la sortie (`--version`), comme `cmd /c` le fait pour Vitest dans cette étape ; durée : 50 s pour
  8 fichiers au run 38948936384, délai de 25 min gardé.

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
- Windows, **recette entièrement verte** : run 38980506888 (`644fd500`) : suite sous `node` 4 485 essais réussis,
  211 ignorés, 0 échec ; rejeu sous le Node d'Electron 8 fichiers, 72 réussis, 1 ignoré, 0 échec ; sonde identique
  (`node-24.21.0` « rmSync=ok », `electron-44.7.0` « rmSync=EPERM resteApresRmSync=true », libuv « ok ») ; tâche des
  essais 67 min de bout en bout. Cette tête précède le rejeu à 13 fichiers (`c1ceb05e`) : il reste à l'éprouver sous
  Windows.
- Linux, rejeu complété (chantier rejeu-electron, exécuté sous Electron 44.7.0 local en mode Node) :
  `POS_TEST_REJEU_ELECTRON=1 ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/electron node_modules/vitest/vitest.mjs run
  --reporter=verbose <les 13 fichiers de l'étape>` : 13 fichiers, 105 réussis, 0 ignoré (composant Access préparé, Java
  21) ; profil lent (`POS_TEST_PROFIL=lent`, comme sous Windows) : les 5 fichiers ajoutés verts (32 essais). Sans la
  variable : les 4 fichiers remis en échec (Access : « composant non préparé », cherché dans les ressources d'Electron ;
  conversions : convertisseur simulé ignoré, LibreOffice du poste retenu). Variable posée sous `node` : refus du montage,
  aucun essai lancé.
- Linux, le rejeu voit le défaut (exécuté) : imitation du `rmSync` de libc++ préchargée par `NODE_OPTIONS=--import`
  (essai local non versionné ; reproduit la sonde Windows : `rmSync=EPERM`, dossier resté, retrait par libuv « ok »).
  Produit corrigé : 13 fichiers verts (105). Rouge avant la correction d'essai : `imports-access-cleanup` 5 échecs (EPERM
  au nettoyage de ses dossiers restés), vert après. Produit ramené temporairement à l'état d'avant, puis rétabli
  (`git diff` vide sur `src/`) : contrat `removeWorkDirectory` par `rmSync` → 19 échecs sur les 5 fichiers ajoutés, dont
  les 5 qui éprouvent le défaut lui-même (Access : témoin et lecture sous imitation, import sans panne aux fichiers
  réellement en 0o400 ; B3 : 2/2), les autres parce que leurs pannes injectées visent `fs.promises.rm`, contourné ; copie
  de B1 et M3 par `copyFileSync` en plus → `documents-readonly-real` 5/5 en échec (dossier `project-os-modele-*` laissé,
  copie non inscriptible) ; site B3 seul (`finally rmSync`) → `sync-point-etat-lecture-seule` 2/2 en échec (« Le point
  refuse de fournir son état (HTTP 500) », le symptôme d'origine), vert sans imitation (Linux retire ces fichiers).
  Filtres de l'extrait simulés sous Linux sur des journaux détaillés (vert, rouge, Access non préparé) ; la partie
  PowerShell n'a pas pu être exécutée ici.
- Durée de l'étape « Unit and integration tests » sous le profil lent (API de GitHub) : 57 min (run 38900323237) puis
  67 min (run 38912913209) pour `timeout-minutes: 70` ; 61 min (run 38948936384, délai porté à 110 min). Le plafond de 10 min d'un délai majoré ne garantit donc pas que
  l'étape finisse après un blocage (`tests/helpers/echelle-delais.mts`).

## Points ouverts

- Rejeu sous Electron complété par le montage du chantier rejeu-electron (Access, B1, M3, B3 remis ou ajoutés) : à
  éprouver par une recette Windows avant toute preuve Windows de ces corrections ; `OPEN_QUESTIONS.md` (proposition A)
  et `STATUS.md` à mettre à jour par la coordination selon son issue. Le parcours Access
  (`tests/e2e/imports-access.spec.ts`) pourrait aussi exiger l'absence de l'avertissement « n’a pas pu être supprimé ».
  À décider par la coordination.
- Délai de l'étape « Unit and integration tests » : porté de 70 à 110 min et celui de la tâche de 90 à 150 min à
  l'intégration (67 min de base mesurés, plus deux plafonds de 10 min et une marge pour les essais ajoutés) ; à revoir
  si la durée de base continue de croître.
- Contrats d'API sans champ d'avertissement (`documents.exportTemplateFile`, `exportPdf`, `previewPdf`,
  `ImportBatchDetail`) : un dossier resté après un succès n'est tracé que sur la sortie d'erreur du poste (aucun fichier
  journal). Ajouter un champ `warnings` est un changement de contrat (COORD) avec écran à prévoir (décision proposée au
  propriétaire, `OPEN_QUESTIONS.md`).
- Réglé par le chantier sync-station-suite (2026-10-16) : attente asynchrone des reprises dans les quatre appels du
  réalignement (fil principal non gelé) ; message exact, sans « antivirus », pour un dossier choisi qui contient des
  éléments ; copie précédente restée après un réalignement dite dans le bilan. Réglé ensuite par le chantier
  retraits-async (2026-10-16, relu et approuvé) : `removeStationData`, `pruneUndesignatedContents` et `reduceToScope`
  attendent leurs reprises de façon asynchrone (`sync.join`, premier démarrage du point, état réduit servi) ; essai
  `tests/integration/sync-station-retraits-asynchrones.test.ts` (rouge avant : aucune attente avec battement, ≈ 1,1 s de
  blocage ; vert après) et essai d'ordre de l'état réduit (`sync-point-etat-retrait.test.ts`). Les reprises de N contenus
  verrouillés coûtent toujours du temps, sans geler le fil. Reste synchrone : `recoverRealignResidues` (`rmWithRetry`,
  `renameSyncWithRetry`), à l'ouverture d'un espace (crochet synchrone `onSessionOpen`) et au démarrage — le rendre
  asynchrone toucherait le contrat des crochets de modules (chantier à part).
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
