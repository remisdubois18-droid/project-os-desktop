# Revue indépendante : export du graphe des dépendances en .vsdx (coordination, L-13 (2))

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-01 (vers 12:05Z à 12:35Z).
- Tête relue : `1b3fa90` (branche locale `coord-vsdx`, un commit), base `ad77849` (assemblage poussé).
- Worktree jetable `$SP/rv18-vsdx` (détaché sur `1b3fa90`, `node_modules` lié à `$SP/wt-ec25/node_modules`), retiré en fin de revue (`git worktree remove --force`, `git worktree prune`). Aucune écriture dans le dépôt principal. Journaux : `$SP/gen/mc20/rv-vsdx-logs/` ; essais non versionnés et leurs sorties : `$SP/gen/mc20/essais-vsdx.txt` ; script des mutations : `$SP/gen/mc20/rv-vsdx-mut.py`.
- Légende : [V] vérifié (commande ou ligne de code), [H] hypothèse, [P] proposition.

## Commandes et résultats exacts

| N° | Commande | Résultat |
|---|---|---|
| 1 | `git show --stat 1b3fa90` ; `git diff --name-only ad77849 1b3fa90` | 11 fichiers, +415 −1 ; `src/backend/modules/portfolio/service.ts` **absent** du diff |
| 2 | `npm run typecheck` | sortie 0 (8 s) |
| 3 | `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| 4 | `npm run lint:overlaps` (statique) | « Verdict : aucun chevauchement trouvé » (seuls les FICHIER_PARTAGE connus de CH-33) ; les trois fichiers nouveaux ne figurent pas au registre, le contrôle statique ne peut donc rien en dire (MC18-VSDX-2) |
| 5 | `npx vitest run --no-cache` sur `tests/unit/portfolio-dependency-graph.test.ts`, `tests/integration/portfolio-export-vsdx.test.ts`, `tests/unit/formats-vsdx-writer.test.ts`, `tests/unit/access.test.ts`, `tests/integration/portfolio.test.ts` | 5 fichiers, **37 réussis**, 0 échec (`vitest-cible.log`) |
| 6 | Essais E1–E3, E3b, E5–E9 (`TMPDIR` dans `$SP`, `--reporter=verbose`) | voir « Points vérifiés » ; un échec au premier passage d’E2 venait de mon essai (références `A-1` identiques dans les deux projets d’exemple), corrigé et rejoué (`essais-1.log`, `essais-2.log`) |
| 7 | Essais E4a/E4b/E4c (bornes, 2 001 éléments ; 2 000 éléments ; 10 100 liens) | refus `VALIDATION` en 72 ms et 169 ms, export de 2 000 éléments en 120 ms (`essais-E4.log`) |
| 8 | Essai E11 (`includeClosed`, projet aval clôturé) | export 1 lien sans, 3 avec ; égal à `portfolio.dependencies` dans les deux cas (`essais-E11.log`) |
| 9 | Campagne de 8 mutations (`rv-vsdx-mut.py`), détecteurs : test unitaire et test d’intégration du commit | témoin 7/7 ; **6 sur 8 détectées** ; `git status --short --untracked-files=no` vide après chacune (`mut/mutations.json`) |
| 10 | `soffice --headless --convert-to pdf` (profil jetable dans `$SP`) sur le graphe exporté, puis sur le témoin `tests/fixtures/formats/pieces/processus.vsdx` | « Error: source file could not be loaded » **pour les deux** : LibreOffice présent (`libreoffice-core` 24.2.7) mais sans Draw (`libreoffice-draw` non installé) ; ouverture par LibreOffice **non vérifiable ici** |
| 11 | `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/portfolio-export-vsdx.spec.ts` (parcours 1, `TMPDIR` dans `$SP`) | échec de lancement d’Electron : « Socket path too long » (chemin de `$SP` trop long pour le `SingletonSocket`) : défaut de mon environnement, pas un constat |
| 12 | même parcours, dossier temporaire par défaut (parcours 2) | **1 réussi** (2,0 s) ; captures `l13-export-vsdx-projet.png`, `l13-export-vsdx-portefeuille-refus.png` copiées dans les journaux |
| 13 | parcours 3 : mutation VM8 (interface, `overwrite: true`), reconstruction, même e2e | **1 réussi** : VM8 non détectée par l’e2e ; fichier restauré, `git status` vide ; `dist/`, `test-results/` supprimés |
| 14 | `git diff --name-only ad77849...<branche>` sur toutes les branches locales, limité aux fichiers du commit, au catalogue de K et aux fichiers vsdx de L | seules `coord-vsdx` (ce commit) et `mc17-essai` (`src/core/formats/pieces.ts`, branche d’essai) ; aucune autre action d’export vsdx ni déclaration au catalogue dans une branche non intégrée |
| 15 | `df -h /` avant chaque build et e2e | 20 Go libres |

## Points vérifiés

| Point | État | Preuve |
|---|---|---|
| (a) Une forme par objet | fait | [V] `dependency-graph.ts:16-19` (table par `itemId`) ; E2 : objet `prep` aux deux bouts de deux liens, `up` amont et aval → 3 formes, 3 liens |
| (a) Sens des flèches | fait | [V] `dependency-graph.ts:24` `from: e.upstream.itemId, to: e.downstream.itemId` ; E2 `Connect` : lien 4 `BeginX→1 (amont)`, `EndX→2 (aval)`, `EndArrow` sur la fin. Sémantique du noyau : `links.create` `fromId`=aval `depends_on` `toId`=amont (`core/links.ts`, onglet « Élément aval / dépend de (amont) ») ; flèche amont → aval = convention habituelle d’un diagramme de précédence (prédécesseur → successeur). Aucune légende dans le fichier (MC18-VSDX-6) |
| (a) Libellés | fait en partie | [V] projet ajouté seulement si plusieurs projets (`:13-15`), `[supprimé]` (E3), conflits comptés (« 1 conflit ») ; caractères XML spéciaux échappés et relus à l’identique (E2 : `Installer & <tester> "x" 'y' ]]>`, projet `Infra & <Réseau> "A"`) ; parties bien formées (`parseXml` sur les 7 parties). **Mais** la coupe à 300 caractères de l’écrivain retire le projet et `[supprimé]` d’un titre long (E2, E3b) : MC18-VSDX-3 |
| (a) Titre de page | fait | [V] `export-vsdx.ts:29-30` ; E3 : `Name="Dépendances — Infra &amp; &lt;Réseau&gt; &quot;A&quot;"` ; « Dépendances du portefeuille » sinon (test d’intégration) |
| (a) Cycle | fait | [V] création refusée (`core/links.ts:81-83`, E3b « Dépendance circulaire : A-2 dépend déjà… ») ; [H] un cycle pourrait venir d’une synchronisation de deux postes ; l’écrivain le place sans erreur (E3, cycle a↔b, `vsdxParts` ne lève rien) |
| (a) Bornes `VSDX_LIMITS` | fait | [V] E4a : « Export du graphe en .vsdx impossible : plus de 2000 éléments. » (fichier existant intact même avec `overwrite`) ; E4c : « … plus de 10000 liens. », rien d’écrit ; E4b : 2 000 éléments exportés en 120 ms. Message clair ; il n’indique ni le nombre réel ni l’alternative (exporter un projet) : information |
| (b) Archive identique à `documents/vsdx.ts` | fait | [V] E1 : à date figée (`vi.setSystemTime`), 2 848 octets des deux côtés, `Buffer.equals` vrai ; même ordre des 7 parties, `[Content_Types].xml` en tête |
| (b) Relue par le lecteur vsdx | fait | [V] test d’intégration du commit et E2/E3 (`readerFor(out).paragraphs`) |
| (b) LibreOffice | non fait (environnement) | [V] commande 10 : Draw absent, le témoin du dépôt échoue de la même façon. [H] L’archive étant identique octet pour octet à celle de `writeGraphVsdx`, l’ouverture par Draw affirmée par L (`formats-libreoffice.test.ts`) vaudrait aussi ; non rejouée ici ni à MC17. Visio : recette |
| (c) Jamais dans l’espace | fait | [V] `export-vsdx.ts:21-26` → `prepareExportTarget` (chemin réel) ; E5a dossier lien → espace : refus ; E5b fichier lien → fichier de l’espace avec `overwrite` : refus, fichier intact ; E5d `…/../workspaces/ws/x.vsdx` : refus ; E5c lien pendant vers l’espace : `CONFLICT`, rien écrit dans l’espace |
| (c) Remplacement seulement confirmé | fait | [V] `ExportDependenciesAction.tsx:31` `overwrite: target.replaceConfirmed` ; `export-vsdx.ts:24` `overwrite: p.overwrite` ; test d’intégration (`CONFLICT` sans confirmation, fichier intact) ; e2e (« fichier existant remplacé ») |
| (c) Atomique, protégé, droits | fait | [V] `writeExportFile` → `writeFileAtomic` (temporaire, `fsync`, renommage) ou création par lien (`publishWithoutReplace`) ; E6a fichier 0444 + `overwrite` : `CONFLICT` « protégé en écriture », contenu intact ; E6e droits 0640 gardés ; aucun temporaire laissé (E7) |
| (c) Dossier absent, chemin relatif, dossier | fait | [V] test d’intégration (`NOT_FOUND`, « chemin complet ») ; E6b dossier : `VALIDATION` |
| (c) Course contrôle / écriture | fait | [V] E7a (service factice qui crée la cible entre contrôle et écriture, sans `overwrite`) : `CONFLICT`, fichier apparu intact ; E7b (même chose avec `overwrite` mais cible absente au contrôle) : `CONFLICT`, intact |
| (d) Mode équipe | fait (règle par défaut), réserve | [V] E9 : propriétaire (« toutes les capacités ») OK ; compte avec les groupes `portfolio` et `projects` : `portfolio.dependencies` OK mais export **FORBIDDEN** (« … n’a pas la permission « portfolio.exportDependenciesVsdx » (portfolio.exportDependenciesVsdx) … ») ; groupe `default` : OK. Catalogue : `status: default`, `nature: write`, libellé = nom technique. Méthodes sous la règle par défaut : `documents.exportProjectXml`, `portfolio.exportDependenciesVsdx`, `shell.clearCopiedSecret`, `shell.copySecret`. MC18-VSDX-1 |
| (d) Capture | fait | [V] `localPathKeys({ today, targetPath })` = `["targetPath"]` → raison `local-path` (`dispatcher.ts:73`), jamais captée ; E8 : 17 événements avant, 17 après un export réussi et un refus dans l’espace : aucune écriture en base. R-41 ne demande la trace d’un remplacement que « quand l’export l’est déjà » (`REP-20260930-1430-R-41.md`) : cet export n’étant pas tracé, l’absence de trace est conforme |
| (e) `service.ts` (R, CH-40) non modifié | fait | [V] commande 1 ; `export-vsdx.ts` n’appelle que `svc.dependencies` (lecture) |
| (e) Duplication de L | fait en partie | [V] seule la composition de l’archive est reprise (`export-vsdx.ts:32-34` ≈ `package.ts:291-294` de `writeEntries`, sans l’écriture) ; nécessaire car `writeEntries` écrit sans R-41. Conséquence : `writeGraphVsdx` n’est plus appelé que par des tests et son en-tête (`documents/vsdx.ts:4`) devient faux : MC18-VSDX-5 |
| (e) Lints, types | fait | [V] commandes 2 à 4 |
| (f) Bouton désactivé sans dépendance (projet) | fait | [V] `DependenciesTab.tsx:125` `disabled={q.data.edges.length === 0}` ; e2e (projet « Isolé ») |
| (f) Panneau du Portefeuille | fait | [V] `PortfolioPage.tsx:32` (bouton présent seulement s’il y a des dépendances, `includeClosed` transmis) ; e2e ; E11 |
| (f) Messages | fait | [V] e2e et captures : « Graphe exporté : 2 élément(s), 1 dépendance(s) — <chemin> », « … ; fichier existant remplacé — … », bandeau « Graphe non exporté. » + « … doit être situé(e) en dehors du dossier de l’espace ouvert. » |
| (f) Accessibilité | fait | [V] nom accessible = texte du bouton « Exporter le graphe (.vsdx)… » ; `title` explicatif (`ExportDependenciesAction.tsx:48`) ; bouton désactivé pendant l’appel (`busy`). [H] l’infobulle d’un bouton désactivé n’est pas lue par tous les lecteurs d’écran : information |
| (g) Mutations | fait | 6 sur 8 détectées (section « Mutations ») |
| (g) Tests versionnés | fait en partie | [V] couvrent graphe, refus R-41 principaux, relecture, archive, e2e réel ; ne couvrent pas `includeClosed` (VM7), le passage `replaceConfirmed` → `overwrite` de l’écran (VM8), les libellés longs, le mode équipe : MC18-VSDX-4 |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC18-VSDX-1 | réserve | Méthode absente du catalogue de K (`src/core/access/catalog.ts`) : règle par défaut (`nature: write`, groupe `default`, portée espace). En mode équipe, un compte qui lit le portefeuille voit le bouton mais reçoit `FORBIDDEN`, avec un libellé technique (« portfolio.exportDependenciesVsdx ») ; seuls « toutes les capacités », le nom de la méthode ou le groupe `default` l’accordent (E9). Comportement sûr (refus), mais fonction inutilisable par les membres ; même état que `documents.exportProjectXml` (L). | [P] Demande à K (seul responsable des précisions, RC-03) : `'portfolio.exportDependenciesVsdx': r('Exporter le graphe des dépendances', 'portfolio', optProject())`, calquée sur `portfolio.dependencies` (`catalog.ts:297`) et sur `documents.exportView` (lecture, fichier écrit hors de l’espace). D’ici là, limite écrite dans `STATUS.md`. |
| MC18-VSDX-2 | réserve | Documentation et registre non mis à jour par le commit : aucune ligne au registre pour la fonction (règle P-1, décision CTRL-5) ni pour l’écrivain de L (demande L-14) ; aucune ligne au journal des contrats `docs/CONTRACTS.md` pour la méthode additive ; `docs/STATUS.md` (UC-23 : « action d’export à ajouter par la coordination ») et `src/core/formats/pieces.ts:35` → `docs/formats/MATRICE.md` (« action d’export … : à faire (coordination, L-13) ») deviennent faux à l’intégration. [V] `grep -c vsdx` : 0 au registre et dans `CONTRACTS.md`. | [P] Avant ou avec l’intégration : ligne de registre (par exemple `UC21.export-graphe-vsdx`, COORD, fichiers `src/core/portfolio/dependency-graph.ts`, `src/backend/modules/portfolio/export-vsdx.ts`, `src/renderer/features/portfolio/ExportDependenciesAction.tsx`, méthode `portfolio.exportDependenciesVsdx`), ligne de L pour l’écrivain, ligne de `CONTRACTS.md` (additif), `STATUS.md` ; texte de `pieces.ts` par L (ou branchement et régénération de la matrice par la coordination, comme V7-09). |
| MC18-VSDX-3 | mineur | La coupe à 300 caractères (`vsdx-writer.ts:56-58`) porte sur le libellé entier composé par `dependency-graph.ts:15` : pour un titre d’environ 285 caractères ou plus (titres admis jusqu’à 500), le nom du projet et `[supprimé]` disparaissent (E2 : « projet visible dans le libellé long : false » ; E3b : « contient [supprimé] : false »). Les références se répètent d’un projet à l’autre (`A-1` dans les deux projets d’exemple, E2) : deux formes peuvent alors être indiscernables, et un objet supprimé n’est plus signalé. | [P] Dans `dependency-graph.ts`, couper le **titre** seul pour que référence, projet et marque tiennent dans 300 caractères (titre raccourci par « … », suffixes gardés) ; cas ajouté au test unitaire. |
| MC18-VSDX-4 | mineur | Tests versionnés incomplets sur deux chemins : `includeClosed` de l’export (VM7 non détectée ; E11 montre le bon comportement : 1 lien sans, 3 avec) ; correspondance `replaceConfirmed` → `overwrite` de l’écran (VM8 non détectée, ni par vitest ni par l’e2e ; quasi équivalente en pratique, sauf course où le fichier apparaît après la fenêtre). | [P] Ajouter au test d’intégration un projet aval clôturé exporté avec et sans `includeClosed` ; ajouter à l’e2e une destination qui apparaît après la fenêtre (fenêtre factice rendant un chemin absent, fichier créé avant le clic de l’appel) ou un essai `unit-web` de l’action. |
| MC18-VSDX-5 | mineur | Composition de l’archive reprise de `writeEntries` (`export-vsdx.ts:32-34`) : résultat identique octet pour octet (E1), mais `writeGraphVsdx` (L) n’a plus d’appelant hors des tests et son en-tête (`documents/vsdx.ts:4` : « L’action d’export du graphe des dépendances appelle cette fonction ») est faux. | [P] Relance de L : exposer `graphVsdxBytes(graph): Buffer` (ou une variante en mémoire de `writeEntries`) appelée par l’export de la coordination, et corriger l’en-tête ; ou consigner le choix au registre des choix réversibles. |
| MC18-VSDX-6 | information | Le fichier ne dit pas le sens des flèches (amont → aval), inverse de la lecture « A dépend de B » de l’onglet ; seule l’infobulle du bouton l’explique. Les explications des conflits restent dans l’onglet (choix écrit en tête de `dependency-graph.ts`). | [P] Titre de page « … (flèches : amont → aval) » ou forme de légende (demande à L si l’écrivain doit porter un texte libre). |
| MC18-VSDX-7 | information | Extension non imposée : `sans-extension` et `graphe.txt` acceptés et écrits (E6c, E6d) ; sous Linux, la fenêtre GTK n’ajoute pas l’extension du filtre. Même règle pour les autres exports (`documents.exportView`, `exportProjectXml`). | [P] À traiter, si souhaité, dans le mécanisme commun (R) : ajouter l’extension attendue quand elle manque, pour tous les exports. |
| MC18-VSDX-8 | information | Lien symbolique pendant comme destination (vers l’espace ou ailleurs) : `CONFLICT` « Un fichier existe déjà à cet emplacement » (E5c, E5e). Sûr (rien écrit), message un peu trompeur ; règle du mécanisme commun. | aucune pour ce commit |
| MC18-VSDX-9 | information | Ouverture par LibreOffice non vérifiable ici (Draw absent, témoin du dépôt refusé aussi) ; ouverture dans Visio : recette Windows. | Rejouer `formats-libreoffice` sur un poste où Draw est installé, avec ce graphe. |

## Mutations

Détecteurs : `tests/unit/portfolio-dependency-graph.test.ts`, `tests/integration/portfolio-export-vsdx.test.ts` (témoin : 7 réussis). Restauration par `git checkout -- <fichier>`, `git status --short --untracked-files=no` vide après chacune (seul fichier non suivi : mes essais).

| N° | Mutation | Fichier | Résultat |
|---|---|---|---|
| VM1 | dossier de l’espace non transmis (`workspaceDir: null`) | `export-vsdx.ts` | détectée (1 échec) |
| VM2 | remplacement toujours accepté (`overwrite: true`) | `export-vsdx.ts` | détectée (1) |
| VM3 | refus « aucune dépendance » retiré | `export-vsdx.ts` | détectée (1) |
| VM4 | flèche inversée (aval → amont) | `dependency-graph.ts` | détectée (2) |
| VM5 | nom du projet jamais ajouté | `dependency-graph.ts` | détectée (3) |
| VM6 | objet supprimé non signalé | `dependency-graph.ts` | détectée (1) |
| VM7 | `includeClosed` ignoré par l’export | `export-vsdx.ts` | **non détectée** (MC18-VSDX-4) |
| VM8 | écran : `overwrite: true` au lieu de `replaceConfirmed` | `ExportDependenciesAction.tsx` | **non détectée**, ni par vitest ni par l’e2e (parcours 3) ; quasi équivalente en pratique (MC18-VSDX-4) |

Bilan : **6 sur 8 détectées** ; les garde-fous R-41 du service (VM1, VM2) et l’exactitude du graphe (VM4 à VM6) sont tenus par les tests versionnés.

## Vérité du message de commit

- « Contrat additif … (mêmes paramètres que `portfolio.dependencies`, plus `targetPath` et `overwrite`) » : **vrai** [V] `api/portfolio.ts`.
- « une forme par objet, flèche de l’amont vers l’aval, projet nommé si plusieurs, objet supprimé signalé, conflits comptés » : **vrai**, avec la limite des titres longs (MC18-VSDX-3).
- « parties écrites par l’écrivain pur de L, archive en mémoire, écriture par le mécanisme commun des exports (R-41 : hors de l’espace, remplacement seulement confirmé, atomique) » : **vrai** [V] E5 à E7.
- « `service.ts` (confié à R, CH-40) non modifié : lecture seule » : **vrai** [V] commande 1.
- « Bouton … dans les deux écrans Dépendances, destination par `shell.chooseSaveTarget` » : **vrai** [V] e2e, captures.
- « Tests : unitaire, intégration (relu par le lecteur vsdx, archive identique à `documents/vsdx.ts`, refus), e2e réel » : **vrai** ; le test compare noms et textes des parties (pas les octets), l’identité octet pour octet est établie par E1.
- Omissions : la méthode n’est pas déclarée au catalogue de K (règle par défaut en mode équipe, MC18-VSDX-1) ; registre, `CONTRACTS.md`, `STATUS.md` et matrice non mis à jour (MC18-VSDX-2). Le message n’affirme rien de faux.

## Verdict : accepté sous réserves

Aucun constat bloquant : le graphe est exact (une forme par objet, flèche amont → aval, libellés échappés, bornes refusées clairement), l’archive est identique octet pour octet à celle de L, les règles R-41 tiennent sur chemin réel, liens symboliques, fichier protégé et course, aucune écriture en base ni capture, `service.ts` intact, lints et types propres, e2e réel réussi. Réserves à lever avant ou avec l’intégration : **MC18-VSDX-1** (déclaration au catalogue à demander à K, limite écrite d’ici là) et **MC18-VSDX-2** (registre, journal des contrats, statut, matrice). Mineurs MC18-VSDX-3 à 5 en relance ; informations 6 à 9 pour mémoire. Limites de la revue : LibreOffice Draw et Visio non disponibles ; un premier passage de vitest (commande 5) et les parcours e2e 2 et 3 ont utilisé le dossier temporaire du système (dossiers retirés par les outils d’essai ; le chemin de `$SP` est trop long pour Electron).

## Suites données par la coordination (2026-10-01)

- **Intégré** au moment C MC18 (`1b3fa90`, verdict « accepté sous réserves »).
- **MC18-VSDX-1** : demande à K, responsable du catalogue (`src/core/access/catalog.ts`), de déclarer `portfolio.exportDependenciesVsdx` comme lecture du portefeuille, portée de projet facultative (proposition du relecteur : `r('Exporter le graphe des dépendances', 'portfolio', optProject())`) : livraisons de ce moment C. D'ici là, en mode équipe, seul un compte qui a toutes les capacités peut exporter (limite écrite dans `STATUS.md`, UC-21).
- **MC18-VSDX-2** : registre (ligne `UC21.export-graphe`, coordination), `docs/CONTRACTS.md` (méthode additive) et `STATUS.md` (UC-21, UC-23) mis à jour à l'intégration ; `src/core/formats/pieces.ts` et `docs/formats/MATRICE.md` (fichiers de L) disent encore « à faire (coordination) » à la tête `30698db` : demande à L de les mettre à jour (action faite : bouton « Exporter le graphe (.vsdx)… » de l'onglet « Dépendances » d'un projet et du Portefeuille, `portfolio.exportDependenciesVsdx`, règles R-41 ; ouverture dans Visio non vérifiée) dans les livraisons de ce moment C.
- **MC18-VSDX-3, -6** : suite de la coordination, prochain passage : libellé coupé sur le titre seul (projet et « [supprimé] » toujours gardés) ; sens des flèches dit dans le nom de la page. **MC18-VSDX-5** : la composition propre de l'archive est gardée : le module `portfolio` n'a pas le droit d'importer le module `documents` (`scripts/check-boundaries.mjs`, constat MC18-L-2 de la revue de L), donc `graphVsdxBytes` (L) n'est pas utilisable ici ; l'égalité des deux archives reste gardée par `tests/integration/portfolio-export-vsdx.test.ts`. Demande à L : corriger l'en-tête de `documents/vsdx.ts` (MC18-L-2). **MC18-VSDX-4** : test de `includeClosed` ajouté au même passage ; la correspondance `replaceConfirmed` → `overwrite` n'est distinguable que lors d'une course (limite de test notée).
- **MC18-VSDX-7, -8** : règles du mécanisme commun des exports (R, `export-target.ts`) : transmis à R pour information (extension attendue ajoutée quand elle manque ; message d'un lien symbolique pendant). **MC18-VSDX-9** : ouverture par LibreOffice Draw et Visio à vérifier en recette.
