# D233-RECEPTION-SIGNAL — version reçue non posée : signal à l'écran, jamais un refus

- **UC** : UC-42, UC-26
- **État** : « actif » (lancement immédiat après le versement du moment A, D-233) ; base `integ-g48` `605b8de2` ; session sous Sonnet en arbre isolé, branche `claude/d233-reception-signal`.
- **Décision confirmée (propriétaire, texte exact)** : réponse du 2026-11-15, section D-226, point 13 (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 125). D-233 « (même réponse) » que le point 12 : « fait toute tes recommandations ». Option (a) : « un signal à l’écran, sans jamais refuser l’opération reçue ». Cette tranche relève du seul point 13, option (a). Les réponses sont versées l. 124-128. D-232 est consignée (`docs/DECISIONS.md` l. 240). D-233 n'y est pas encore : aucune ligne « | D-233 » (vérifié à `605b8de2`). Lancement : D-233 (ORCH).
- **Cette tranche ne refuse rien** (plan d'ORCH, lu dans le texte du point 13). Elle ne bloque pas le logiciel. Elle n'arrête pas le cycle. Elle ne retient aucun envoi. Elle informe seulement. L'opération reçue reste appliquée (« le point fait foi », l. 125).
- **Contexte, hors de cette tranche** : le point 14 (l. 126) relève de `D233-DISQUE-SANS-LETTRE`. Texte exact : d'abord « a juste la 14 explique toi car sa peut être bloquant de refuser directement » (l'option (a) proposée d'abord est retirée), puis « 14c, fait comme tu recommandes mais en laissant le choix car on peut pas ce permettre que suite a une erreur tout le logiciel est bloqué ».
- **Constat (résultat vérifié, à `605b8de2`, `src/backend/modules/sync/contents.ts`)** :
  - dossier du chemin remplacé par un lien ou pas à sa place : `if (found.at === 'refused') continue;` (l. 1274). C'est le refus silencieux voulu par la relance 1 de `D231-RECEPTION-PLACE` (commentaire l. 1270-1272 : « pas de compteur : le contrat du cycle est inchangé »). Le texte de `folderRefusal` (l. 284-286, qui porte le chemin du dossier) est construit puis perdu ;
  - pose qui échoue (`placeLocated`, l. 1185-1206) : refus ou erreur de dossier par `foldersInPlace` (l. 1186), copie (l. 1187), « pas un fichier ordinaire » (l. 1190), « remplacée avant sa vérification » (l. 1192), « n'a pas pu être vérifiée à ce cycle » (l. 1193), « contenu posé différent » (l. 1196-1198). Tout est avalé par `catch { /* nouvel essai à la passe suivante */ }` (l. 1291-1293) ;
  - erreur du relevé des dossiers autre qu'un refus (par exemple un `lstat` refusé) : lue comme `absent` par `existingAt` (l. 1219-1220), puis pose qui échoue en silence ;
  - fichier déjà présent non vérifiable (`presentHasContent` rend `null`, l. 250-272, issue l. 256 ; `openPlaced` à trois issues, l. 157-174) : rien n'est signalé (l. 1282-1283 : seul `false` est compté) ;
  - seul cas visible : un fichier déjà présent qui est un lien ou qui a un autre contenu. Il est compté dans `filesAltered` (l. 1283, clé : l'empreinte) et dit « d'un autre contenu » (`sync/service.ts` l. 3256, `files-summary.ts` l. 41), jamais « lien » ;
  - **l'historique ne dit rien d'une version reçue non posée** : `receive` n'écrit aucune ligne d'historique. La prémisse « l'historique le dit » ne vaut que pour `documents.version_displaced` (`documents/service.ts` l. 3805), une autre fonction ;
  - la limite est déjà renvoyée à cette tranche : commentaire de `presentHasContent` (l. 238-240, relance 4 `a7255d30`) « limite écrite, signalée à l'écran par `D233-RECEPTION-SIGNAL` » ; D-232 (`docs/DECISIONS.md` l. 240) : « fichier reçu durablement illisible non signalé » ; ligne `D231-RECEPTION-PLACE` du registre (l. 340) : « fichier durablement illisible : limite, signal par `D233-RECEPTION-SIGNAL` ».
- **Résultat attendu** : sur la page « Point de synchronisation de l'équipe », carte « Fichiers » (`data-testid="sync-files"`, `src/renderer/features/sync/SyncPage.tsx` l. 274-290), un bandeau d'avertissement. Il dit combien de versions reçues ne sont pas posées ou pas vérifiées, ce que Project OS n'a pas fait, que la modification reçue est gardée, et quoi faire. Le compte reste lu après une réouverture de l'espace (cas d'intégration 1, à éprouver). Le bandeau disparaît au premier cycle complet où tout est posé. L'opération reçue reste appliquée. Le cycle continue pour les autres versions. Aucune fenêtre, aucun bouton désactivé, aucun envoi retenu.
- **Hors périmètre** :
  - la cause « dossier sur un disque sans lettre » (point 14, option (c)), ajoutée par l'étape 2 de `D233-DISQUE-SANS-LETTRE`, avec sa phrase « quoi faire » (donner une lettre au disque, déplacer le dossier, lever le refus pour ce dossier) ;
  - tout signal par document (liste des versions) ;
  - toute ligne d'historique ;
  - `materialize` du magasin (fichiers des cartes et des réunions, hors `locate`, l. 1289), qui reste silencieux ;
  - le dépôt (`deposit`), déjà compté « en attente » ;
  - la phrase `altered`, inchangée.
- **Base (résultat vérifié)** : D-232 intégrée (`605b8de2`) : base de lancement.
  - Les commits du « rang 0 » des brouillons (`180fe6f3`, `b0e1dc70`, `17d3bfce`) sont des ancêtres de `605b8de2`. Le sont aussi les relances intégrées (`a7255d30` en `be9a45cb`, `b991d7f3` en `feee23ce`, `d70f52a6` en `b70e5008`) et les correctifs d'ORCH (`a617a2ec`, `beb95686`, `a2cfa1bf`, `1ea03ffb`, `7cbc13af`, `6bac8d62`, `bfbd5fb7`, `a83ba773`).
  - Lignes du registre `D231-RECEPTION-PLACE`, `D231-MODELES-SANS-LIEN`, `D231-PAQUET-WX` et `D231-PLACE-NFD` : « clos » (l. 340-343).
  - Entre `180fe6f3` et `605b8de2` (`git diff --quiet`, refait au second tour), quatre fichiers cités changent : `sync/contents.ts`, l'essai D231, `util/bounded-file.ts` (cité au cas 4 b) et `documents/service.ts` (cité, l. 3805). Leurs numéros sont relus à `605b8de2`. Sont identiques à `180fe6f3` et à `53070bd3` : `sync/service.ts`, `files-summary.ts`, `api/sync.ts`, `SyncPage.tsx`, `ReceivedDivergence.tsx`, `domain/text.ts`, `util/files.ts`, `core/extensions/plan.ts`, `fin-a-fichiers-phrases.test.ts`, `aud-7-fichiers-refuses.test.ts`, `w4-3-mots.ts`, `tests/helpers/backend.ts`, `klibre-deux-postes.test.ts`, `fin-a-collaboration.spec.ts`, `docs/CONTRACTS.md`.
  - Les numéros de ligne de cette fiche renvoient à `605b8de2`.
- **Plan relu sur le code de `605b8de2` (résultat vérifié)** : rien n'est renommé ni déplacé hors des numéros. `ContentCycle` (l. 66-128, `filesAltered?` l. 119), `FolderRefusal` (l. 283, classe locale non exportée), l'erreur « non vérifiable » (toujours un `Error` simple, l. 1193), `receive` (l. 1249-1296), `summarizeFiles` (`files-summary.ts` l. 9-26) et `SyncFilesSummary` (`api/sync.ts` l. 42-56) collent au plan : deux champs facultatifs, un type d'erreur local, le compte dans `receive`. Ajustements :
  1. **Décision d'ORCH (second tour, A)** : les commentaires que le signal rend faux sont attribués, texte seul : `Placed` (l. 134-138, « rien n'est signalé »), `presentHasContent` (l. 236-240, même mention), `placeLocated` (l. 1182-1183, « l'erreur remonte sans rien signaler »), `receive` (l. 1270-1272 et 1276-1280).
  2. **Proposition d'ORCH** : essai du cas 4. Depuis la relance 3, une version déjà vérifiée et en lecture seule n'est pas rouverte (tampon mémorisé, l. 251-254). L'essai la rend d'abord inscriptible, comme D231 (`d231-reception-place.test.ts` l. 1139-1140). Sinon l'injection ne sert pas.
  3. **Résultat vérifié** : `last_files` est effacé en quittant le point (`leaveTeam`, l. 3790, appelée par `leave`, l. 3730-3732) et à l'ouverture d'une copie d'un espace inscrit ailleurs (`ensureCopy`, l. 582).
  4. **Décision d'ORCH (second tour, J ; étendue au dernier tour, 13-i)** : titres et commentaires d'essais de D231 devenus inexacts, dont l'en-tête (6) l. 14-15 (« refus silencieux ») : passage étroit accordé à cette tranche, texte seul (voir « Fichiers attribués »).
- **Session** : développement sous Sonnet, en arbre isolé, branche `claude/d233-reception-signal`, base `605b8de2`. Essais d'abord rouges ; rouge et vert cités dans le compte rendu. Aucune variable d'environnement d'essai lue par le produit : paramètres injectables seulement (`RECEPTION_PLACE`, l. 280 ; espions de `node:fs` dans l'essai).
- **Partage accepté avec SD (revue du moment A : aucun fichier commun avec la branche en pause, résultat vérifié ; décision d'ORCH)** : branche en pause `claude/chantier-sd-documents` (zone SD, registre l. 88 : `src/backend/modules/sync/**`, `src/core/sync/**`, `src/core/contracts/api/sync.ts`, `src/renderer/features/sync/**`), comme les tranches D231. Base commune `8df60d85` (2026-10-25), tête `36705141`. Fichiers de la branche depuis sa base : `docs/DECISIONS.md`, `docs/conception/propositions-2026-10-17/sync-documents.md`, `docs/conception/propositions-2026-10-17/sync-documents-chiffrage-2026-10-23.md`, `src/backend/modules/documents/{index,migrations,service}.ts`, `src/backend/modules/sync/recovery-fields.ts`, `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/{DocumentView,DocumentsTab}.tsx`. Aucun fichier de cette tranche. L'annonce P-6 va dans `sync-documents.md`, que la branche modifie aussi : documentation écrite par ORCH, à fusionner avec soin à la reprise de SD, comme les annonces de D-231.
- **Zone CF (résultat vérifié ; décision d'ORCH, second tour, H)** : CF est « actif » au registre (l. 87). Sa ligne lui donne `src/backend/modules/sync/**` « (CF8, avec SD) ». CF8 n'est pas lancée (aucune trace de lancement ni d'intégration dans la fiche de CF ni au registre). La branche `origin/claude/chantier-cf-connecteurs` (base commune `4e343c4a`, tête `9c7c513f` du 2026-10-25, « PAUSE (non livré) ») ne change que sa fiche, aucun fichier sous `sync/`. `sync/contents.ts` et `sync/service.ts` sont donc aussi des fichiers d'un chantier actif autre que SD (P-6). Une annonce P-6 est écrite aussi dans `docs/conception/propositions-2026-10-17/connecteurs-familles.md`. Les tranches D231 ne l'avaient pas fait (aucune mention de D-231 dans cette fiche, vérifié).
- **Zone K (résultat vérifié au contrôle du versement ; décision d'ORCH, réversible)** : K est « actif » au registre (l. 68) et sa fiche garde `src/renderer/features/sync/**` dans ses fichiers attribués, donc `SyncPage.tsx`. CH-113 (zone synchronisation tenue par SD, « accepté », registre l. 1296) ne couvre pas ce chemin : c'est une attribution double antérieure (K et SD), déjà « à examiner » avant ce versement. K n'a aucune session. Une annonce P-6 est donc versée aussi dans `docs/chantiers/K-collaboration.md`, pour `SyncPage.tsx` (carte « Fichiers » seulement).
- **Branches non intégrées (moment A, P-8 ; résultat vérifié à `605b8de2`, refait au second tour ; références lues sans `git fetch`, l'arbre d'intégration étant en lecture seule)** : `git branch -r --no-merged HEAD` donne 129 branches. Pour chacune, `git diff --name-only $(git merge-base HEAD <br>) <br>` sur les neuf fichiers attribués (dont l'essai D231, passage étroit J) :
  - aucune ne touche `src/core/sync/files-summary.ts` ni les trois essais nouveaux ; aucune branche `d233` locale ni distante ;
  - aucune branche ne touche `tests/integration/d231-reception-place.test.ts` (vérifié au dernier tour, 2026-11-16, sur les 129 refs distantes non intégrées, sans `git fetch` ; `origin/claude/recette-windows` n'a aucune base commune) ;
  - `origin/claude/chantier-sd-documents` : aucun fichier commun (ci-dessus) ;
  - `origin/claude/recette-windows` : aucune base commune ; branche orpheline de rapports (`DERNIER.txt`, `rapports/**`), sans fichier du produit ;
  - **103 branches** touchent en apparence `sync/contents.ts`, `sync/service.ts`, `api/sync.ts` et `SyncPage.tsx` (102 les quatre ; `claude/friendly-hamilton-aga5r7` : les trois derniers). Toutes ont pour base `a168adf8` (2026-09-26). C'est un effet du clone superficiel : ses bornes datent du 2026-10-20 au 2026-10-24 et cachent la vraie base. Leurs têtes datent du **2026-09-30 au 2026-10-14**, avant FIN-A, AUD-7 et D-229 à D-232 ;
  - **contrôle par contenu des têtes** : `git grep -E 'notPlaced|filesNotPlaced|filesUnverified|describeNotPlaced|last_files|summarizeFiles|sync-files|\bunverified\b'` sur les 103 têtes, dans les cinq fichiers du produit : **0 occurrence**. Leurs lignes absentes de l'historique visible sont des états anciens, réécrits depuis (échantillon relu au premier tour : `SHARED_CONTENT_MAX_BYTES`, `GET` sans flux, clés de `sync_state` sans `last_files`). **Verdict : aucun travail concurrent sur les fonctions de la tranche.** Hypothèse que git ne prouve pas ici : ce travail ancien est intégré (sa vraie base est cachée) ; elle ne change pas le verdict ;
  - parmi elles, `origin/claude/chantier-k-collaboration` (K, « actif » au registre l. 68, non relancé ; zone sync tenue par SD, CH-113) : même constat ;
  - **à refaire au lancement, après `git fetch --all --prune`** (décompte et contrôle par contenu des têtes).
- **Contrôle statique (moment A, 2026-11-16, à `605b8de2`, refait au second tour)** : `node scripts/controle/check-overlaps.mjs --statique` depuis `/home/user/wt-g48`, code 0, « **Verdict : aucun chevauchement trouvé** » ; 0 bloquant nouveau, 0 bloquant connu, 102 points « à examiner », tous antérieurs. Aucun ne nomme cette tranche, qui n'est pas encore au registre. Parmi eux, l'attribution double K et SD (connue, CH-113). Le mode statique ne lit ni branches ni symboles : la revue des branches ci-dessus le complète.
- **Contrôle statique au versement (dernier tour, 2026-11-16, arbre isolé sur `605b8de2` avec les lignes D233 inscrites)** : `node scripts/controle/check-overlaps.mjs --statique` : code 0, « **Verdict : aucun chevauchement trouvé** », 0 bloquant nouveau, 0 bloquant connu, 114 « à examiner », 59 informations. `--statique --chantier D233-RECEPTION-SIGNAL` : code 0, « aucun chevauchement trouvé », 3 « à examiner » (attribution double « K et D233-RECEPTION-SIGNAL » sur `src/renderer/features/sync/**`, antérieure, non couverte par CH-113 : annonce P-6 versée à K ; UC-42 et UC-26 sans découpage au registre), 13 informations (attributions conditionnelles partagées avec K et SD, CH-113).

## Ce que la personne voit (proposition)

- **Où** : en tête de la carte « Fichiers », un bandeau sur le modèle de `ContentProblems` (`src/renderer/features/sync/ReceivedDivergence.tsx` l. 44-64) : `div.banner.banner-warning`, `role="note"`, `aria-label="Versions reçues non posées ou non vérifiées"` (nom valable aussi quand seules des versions non vérifiées sont comptées ; décision d'ORCH 13-f, réversible), puis le `<strong>`, qui porte la **première ligne** rendue par `describeNotPlaced` (pas de titre nommé ; décision d'ORCH 13-e), puis une liste `ul.small` des lignes suivantes, s'il y en a. Accords par `plural` de `src/core/domain/text.ts` (l. 42-45, déjà importé par `sync/service.ts` l. 88), jamais par un nouvel outil local (CH-12) et jamais « (s) ». Apostrophe typographique. Aucun mot proscrit (`motsInterdits` de `tests/e2e/helpers/w4-3-mots.ts` l. 18). Aucun chemin, nom de document ni identifiant affiché.
- **Textes du bandeau** (phrase des versions non posées : texte de la décision d'ORCH E pour ses deux premières phrases ; le reste : proposition d'ORCH) :
  - versions non posées, singulier : « 1 version reçue (document ou modèle) n’est pas posée à sa place : un dossier de son chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et la modification reçue est gardée : le point fait foi. »
  - versions non posées, pluriel : « 2 versions reçues (document ou modèle) ne sont pas posées à leur place : un dossier de leur chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et les modifications reçues sont gardées : le point fait foi. »
  - versions non vérifiées, singulier : « 1 version reçue n’a pas pu être vérifiée à sa place (fichier occupé ou illisible pour ce poste, par exemple ouvert dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation. »
  - versions non vérifiées, pluriel : « 2 versions reçues n’ont pas pu être vérifiées à leur place (fichiers occupés ou illisibles pour ce poste, par exemple ouverts dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation. »
  - aucune phrase ne promet que la version sera posée.
  - la phrase « Project OS n’a rien lu… » est placée après le texte de la décision E, pour garder ce texte d'un seul tenant ; le résultat attendu l'exige (ce que Project OS n'a pas fait, modification gardée). Proposition d'ORCH, réversible.
- **Message du cycle** (bandeau après « Synchroniser maintenant », `SyncPage.tsx` l. 267-271 ; bouton l. 242). **Proposition d'ORCH (second tour, E)** : deux morceaux distincts ajoutés aux `parts` de `syncNowCycle`, à côté de la phrase `filesAltered` (`service.ts` l. 3255-3256), sans promesse :
  - versions non posées : « 1 version reçue non posée à sa place : modification reçue gardée, détail dans Fichiers » (pluriel : « 2 versions reçues non posées à leur place : modifications reçues gardées, détail dans Fichiers ») ;
  - versions non vérifiées (oui, le message du cycle les couvre aussi, par ce morceau distinct) : « 1 version reçue non vérifiée à sa place : rien n’a été écrasé, détail dans Fichiers » (pluriel : « 2 versions reçues non vérifiées à leur place : rien n’a été écrasé, détail dans Fichiers ») ;
  - ces morceaux ne contiennent jamais « d’un autre contenu » : les essais D231 le vérifient sur le message, notamment le cas EBUSY (`d231-reception-place.test.ts` l. 1134, contrôles l. 1151 et 1154) et le dossier du chemin remplacé par un lien (l. 546, contrôle l. 562).
- **Apparition** : à la fin d'un cycle où un compteur n'est pas nul. `status()` relit `last_files` (`service.ts` l. 676-684) et la page le lit à son ouverture (`SyncPage.tsx` l. 44, carte l. 277). Le compte après réouverture de l'espace est éprouvé par le cas d'intégration 1 ; l'écran après un redémarrage reste lu dans le code (voir « Limites »).
- **Disparition** :
  - au premier cycle complet où toutes les versions présentes au magasin sont posées et vérifiées : `receive` reparcourt toutes les lignes à chaque cycle (`rowsOf`, l. 801 ; boucle l. 1253), sans mémoire d'un cycle à l'autre ;
  - en quittant le point (`leaveTeam`, `service.ts` l. 3790, via `leave` l. 3730) et à l'ouverture d'une copie d'un espace inscrit ailleurs (`ensureCopy`, l. 582), qui effacent déjà `last_files`.

## Donnée et contrat (proposition)

- **Aucun nouveau stockage, aucune migration** : le bilan du dernier cycle, clé `last_files` de `sync_state` (propre au poste, jamais répliquée), écrit par `summarizeFiles` (`service.ts` l. 3262-3272, dans `syncNowCycle`, l. 2637, après `managed.receive` l. 3182, sous `CONTENT_RECEPTION_IN_CYCLE`, `contents.ts` l. 35). `syncNow` (l. 2621) n'est que l'enveloppe qui évite deux cycles en même temps.
- **Interne au module** : `ContentCycle` (`contents.ts` l. 66-128) gagne `filesNotPlaced?: Set<string>` et `filesUnverified?: Set<string>`, remplis comme `filesAltered ??= new Set()` (l. 1283). `newContentCycle` (`service.ts` l. 439-441) est inchangé. Les clés sont le **chemin absolu** de la version (`r.abs`), pas l'empreinte comme `filesAltered` : deux versions de même contenu restent deux versions. Dans `receive`, **pour les déclarations à `locate` seulement** (le même `catch` couvre `materialize`, l. 1289, hors périmètre) :
  - `found.at === 'refused'` (l. 1274) va dans `filesNotPlaced` ;
  - une exception de `placeLocated` (appel l. 1288, `catch` l. 1291-1293) va dans `filesNotPlaced`, sauf l'erreur « non vérifiable » (l. 1193). Celle-ci est levée sous un type d'erreur local distinct, sur le modèle de `FolderRefusal` (l. 283), et va dans `filesUnverified` ;
  - un fichier présent pour lequel `presentHasContent` rend `null` (l. 1282) va dans `filesUnverified` ;
  - un cas `altered` n'entre dans aucun des deux : pas de double compte ;
  - **règle (décision d'ORCH, second tour, C)** : le signal compte **toutes** les lignes à `locate` refusées dans le cycle, jamais les seules nouvelles. Une version déjà posée dont un dossier devient ensuite un lien est comptée ;
  - les commentaires l. 134-138, 236-240, 1182-1183, 1270-1272 et 1276-1280 sont mis à jour (texte seul).
- **Contrat partagé** : `src/core/contracts/api/sync.ts`, `SyncFilesSummary` (l. 42-56), gagne `notPlaced?: number` et `unverified?: number`. Ce sont des ajouts facultatifs, sur le précédent de `deniedTemplates?` (l. 55 ; AUD-7, `docs/CONTRACTS.md` l. 1021). **Champ absent quand rien n'est compté** (lu comme 0), jamais `0` écrit : `tests/unit/fin-a-fichiers-phrases.test.ts` (l. 60 et 67) compare la sortie de `summarizeFiles` par `toEqual` exact et doit rester vert sans être modifié. Un seul modificateur du contrat pendant la tranche : D233-RECEPTION-SIGNAL. Le journal de `docs/CONTRACTS.md` est écrit par ORCH à l'intégration.
- **Phrases** : `src/core/sync/files-summary.ts`. `summarizeFiles` (l. 9-26, entrées l. 10) reçoit les deux ensembles. Une fonction nouvelle `describeNotPlaced(s): string[]` donne les lignes du bandeau. Elle accorde par `plural` de `src/core/domain/text.ts`, importé comme ailleurs dans le noyau (`../domain/text`, par exemple `core/extensions/plan.ts` l. 24 ; CH-12). L'outil local `fichiers` (l. 3), antérieur (FIN-A), n'est ni étendu ni recopié, ni touché (décision d'ORCH, second tour, K). Ses phrases ne contiennent ni « d’un autre contenu » ni « introuvable » (`d231-reception-place.test.ts` l. 799, cas l. 779). `describeFiles` (l. 32-43) est inchangée.
- **Pas de ligne d'historique** : choix d'ORCH, réversible. L'historique ne fait qu'ajouter des lignes : il ne peut pas « disparaître quand la version est posée ». Une ligne à chaque cycle se répéterait ; une ligne au premier constat seulement demanderait une mémoire d'un cycle à l'autre.

## Essais (d'abord rouges)

- **Intégration** : `tests/integration/d233-reception-signal.test.ts`. Même montage que `d231-reception-place.test.ts` (deux postes, un vrai point, `RECEPTION_PLACE` injecté, deux contextes de plate-forme, aides `spyFs`, `dirLink` et voisines), recopié localement, jamais importé du fichier de D231. Le montage recopié garde le coffre de jetons par nom, comme `tests/integration/klibre-deux-postes.test.ts` (l. 50-62), pour qu'une nouvelle instance retrouve ses jetons. Rouge avant la tranche : `files.notPlaced` et `files.unverified` sont `undefined`.
  1. Dossier du document remplacé par un lien vers un dossier hors de l'espace, avant la première réception sur B (une seule version). Cycle sur B. On contrôle :
     - `sync.status().files.notPlaced === 1` et le message du cycle contient le morceau « non posée » ;
     - la ligne de version reçue est présente sur B (opération appliquée, non retenue) ;
     - le dossier visé est vide ;
     - **réouverture (décision d'ORCH, second tour, I)** : B est fermé (`dispose`), puis l'espace de B est rouvert dans une nouvelle instance (`testEnv().makeApp` de `tests/helpers/backend.ts` l. 16-37, même `settingsDir`, même coffre ; `workspace.open`, `access.selectAccount`, comme `klibre-deux-postes.test.ts` l. 141-147). Sans nouveau cycle : `sync.status().files.notPlaced === 1`. L'aide d'essai le permet (lu dans le code, à éprouver par la session) ;
     - lien retiré, au cycle suivant : `notPlaced` absent, version posée et en lecture seule.
  1 b. **Version déjà posée dont le dossier devient un lien (décision d'ORCH, second tour, C)** : B reçoit et pose v1. Le dossier du document est ensuite remplacé par un lien.
     - sans nouvelle version, cycle sur B : `notPlaced === 1` (v1 comptée, alors que rien de nouveau n'est reçu) ;
     - puis v2 sur A, cycle sur B : `notPlaced === 2` (v1 privée de sa place, et v2) ;
     - c'est le garde de la règle « toutes les lignes refusées, jamais les seules nouvelles ».
  2. Jonction simulée (chemin réel injecté, plate-forme `win32`, comme D231 l. 470) : `notPlaced === 1`.
  3. Pose qui échoue sans lien. Échec injecté par espion de `node:fs`, par exemple sur `mkdirSync` d'un dossier du chemin (`foldersInPlace` l. 380) ou sur la copie (`copyFileAtomic` de `util/files.ts` l. 127). Jamais par les droits du dossier, qui ne tiennent pas sous `root`. Attendu : `notPlaced === 1`.
  4. Fichier présent non vérifiable : `EBUSY` injecté sur `openSync` du chemin, comme D231 l. 1134-1156. La version est rendue d'abord inscriptible (l. 1139-1140), sinon la vérification mémorisée ne l'ouvre pas. Attendu : `unverified === 1`, `notPlaced` absent ; au cycle suivant, sans injection : rien.
  4 b. Version posée, mais son ouverture juste après la copie est refusée (`EBUSY` injecté sur l'ouverture de `placeLocated`, par `openNoFollowSync` de `util/bounded-file.ts` l. 58-76). Attendu : `unverified === 1` et `notPlaced` absent ; au cycle suivant, sans injection, la version est vérifiée et rien n'est compté.
  5. Fichier présent remplacé par un lien : `altered === 1`, aucun des deux nouveaux champs.
  6. Version de **modèle** dont le dossier est refusé : comptée.
  7. Deux versions sous un même dossier refusé (verdict gardé le temps de l'appel, comme D231 l. 992) : `notPlaced === 2`.
  8. Cas sain : une version de document et une version de modèle reçues et posées (premier cycle), puis un second cycle où les fichiers sont déjà présents et vérifiés : aucun des deux champs aux deux cycles (décision d'ORCH 13-g ; c'est ce cas qui rend la mutation « compter chaque ligne à `locate` » rouge).
  9. Mutations (chacune rend rouge le cas cité ; rouge cité dans le compte rendu) :
     - retirer l'ajout dans `receive` : cas 1 rouge ;
     - envoyer le « non vérifiable » dans `notPlaced` : cas 4 b rouge (le cas 4, fichier déjà présent, passe par `presentHasContent` et ne lève pas l'erreur typée : il ne peut pas servir à cette mutation) ;
     - **(décision d'ORCH, second tour, D)** compter aussi `same === false` (lien ou autre contenu, l. 1283) dans `filesNotPlaced` : cas 5 rouge ;
     - **(décision d'ORCH, second tour, D)** compter chaque ligne à `locate` dans `filesNotPlaced` : cas 8 rouge.
- **Unitaire** : `tests/unit/d233-reception-signal-phrases.test.ts`. Phrases de `describeNotPlaced` au singulier et au pluriel, sans « (s) », sans mot proscrit (`motsInterdits` de `tests/e2e/helpers/w4-3-mots.ts`, éprouvé par vitest). Aucune phrase ne contient « sera posée ». Bilan sans les champs : aucune ligne.
- **Parcours à l'écran** : `tests/e2e/d233-reception-signal.spec.ts`, sur le modèle de `tests/e2e/fin-a-collaboration.spec.ts` (deux applications Electron réelles, point réel en boucle locale ; montage recopié).
  1. A dépose une version de document (v1). B la reçoit et la pose.
  2. Sur B, le dossier du document est remplacé par un lien (`symlinkSync`). Le chemin est trouvé sous le dossier de l'espace de B, sans passer par `DocumentView`.
  3. Nouvelle version sur A (v2), puis « Synchroniser maintenant » sur B. On contrôle :
     - B liste deux versions du document (lues par `invoke`) ;
     - **compte attendu : 2 (décision d'ORCH, second tour, C)** : v1 déjà posée puis privée de sa place, et v2. Le bandeau `role="note"` nommé « Versions reçues non posées ou non vérifiées » est visible, et une ligne du bandeau commence par « 2 versions reçues (document ou modèle) ne sont pas posées à leur place » ;
     - aucun mot proscrit dans la carte ;
     - le dossier visé est vide.
  4. Lien retiré, nouveau clic : le bandeau disparaît et les deux fichiers sont posés.

## Vérification (commandes)

- `node scripts/controle/check-overlaps.mjs --statique` (moments A et C, après `git fetch --all --prune` ; une fois la ligne inscrite au registre, `--statique --chantier D233-RECEPTION-SIGNAL`). Jamais le mode complet (il sature la mémoire), jamais `--chantier` sans `--statique`. La revue des branches non intégrées se fait à la main (voir plus haut).
- `npm test -- tests/integration/d233-reception-signal.test.ts tests/unit/d233-reception-signal-phrases.test.ts tests/integration/d231-reception-place.test.ts tests/integration/aud-7-fichiers-refuses.test.ts tests/unit/fin-a-fichiers-phrases.test.ts tests/unit-web/sync-page-empreinte.test.ts tests/unit-web/sync-titulaire.test.ts tests/unit-web/sync-divergence-recue.test.ts`
- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` (le contrôle statique)
- `npm run test:e2e -- tests/e2e/d233-reception-signal.spec.ts tests/e2e/fin-a-collaboration.spec.ts tests/e2e/w3-5-equipe-deux-postes.spec.ts tests/e2e/sync.spec.ts`
- à l'intégration (moment C) : fusion à blanc puis `npm run verify` sur l'assemblage.
- **Statut visé** : UC-42 et UC-26, pour ce signal : « intégré (Linux) », jamais « vérifié ». La jonction Windows réelle reste pour la troisième recette Windows (point 10 a).

## Limites (écrites)

- Linux seulement : la jonction est simulée par injection.
- La synchronisation se lance à la main (`SyncPage.tsx` l. 242 et 353, seuls appelants de `sync.syncNow`) : le signal n'est mis à jour qu'à chaque « Synchroniser maintenant ».
- Cycle en échec avant l'écriture du bilan : l'ancien bilan reste affiché, daté (« Fichiers joints du dernier cycle, le … », `SyncPage.tsx` l. 279). Lu dans le code (retours en échec avant `service.ts` l. 3262), non éprouvé.
- Bandeau à l'écran après un redémarrage de l'application : lu dans le code (`status()` relit `last_files`, l. 676-684 ; la page le lit à son ouverture, `SyncPage.tsx` l. 44), non éprouvé à l'écran. Le parcours e2e ne relance pas B ; seul le compte après réouverture est éprouvé (cas 1).
- Une version dont le contenu n'est pas encore au magasin n'est pas comptée (`if (!have) continue`, l. 1269).
- Une version posée mais restée inscriptible (lecture seule refusée, `readOnlyOf` l. 208-215) reste comptée « posée » (`filesMaterialized`, l. 1290), sans signal.
- **Erreur de lecture pendant une vérification** (et non à l'ouverture) : `sameContentFd` (l. 182-198) rend `false` (l. 195-196), jamais `null`. Lu dans le code, non éprouvé :
  - après la copie (`placeLocated`, l. 1196-1198) : la version est retirée et comptée « non posée », pas « non vérifiée » ;
  - pour un fichier déjà présent (`presentHasContent` l. 261, puis `receive` l. 1283) : la version est comptée « d'un autre contenu » (`altered`), pas « non vérifiée » ;
  - hypothèse non éprouvée : sous Windows, un verrou de plage posé par une autre application peut donner ce cas. L'exemple « ouvert dans une autre application » de la phrase « non vérifiée » ne le couvre donc pas toujours.
- La carte peut dire à la fois « Aucun fichier joint échangé au dernier cycle. » (`describeFiles` inchangée) et le bandeau : c'est vrai (rien d'échangé à ce cycle), mais à relire à l'écran.
- `receiveContents()` (`service.ts` l. 804-812) n'écrit pas `last_files` : seul `syncNowCycle` (par `syncNow`) alimente l'écran.
- `materialize` (hors `locate`) reste silencieux.
- **Relevées à l'intégration (2026-11-16, revues de la relance 1 et des correctifs d'ORCH ; lues dans le code, non éprouvées)** :
  - `files/` remplacé par un lien vers sa propre copie (même contenu au bout du lien) : rien n'est signalé, la version est vue comme déjà posée ;
  - course entre `foldersInPlace` et `copyFileAtomic` (un dossier remplacé par un lien entre le relevé des dossiers et la copie) : la pose échoue et la version est comptée par le second relevé (`countFailedPlacement`), mais l'écart de quelques instants n'est pas fermé par cette tranche (même limite que `D231-RECEPTION-PLACE`) ;
  - sous Windows, sur un partage SMB, le cache négatif du client peut faire voir un fichier absent juste après sa pose : un faux « non posée » reste possible pendant un cycle ; il disparaît au cycle suivant. À regarder à la troisième recette Windows.

## Décisions d'ORCH du second tour (appliquées ici ; aucune n'est une décision du propriétaire)

- A : commentaires de `contents.ts` attribués, texte seul (l. 134-138, 236-240, 1182-1183, 1270-1272, 1276-1280).
- B : ligne de registre : base `605b8de2` et contenu de D-232 ; la tranche relève du seul point 13, option (a) ; « cette tranche ne refuse rien ».
- C : compte de 2 au parcours e2e et au cas 1 b ; toutes les lignes refusées sont comptées, jamais les seules nouvelles.
- D : deux mutations ajoutées (cas 5 et 8).
- E : phrase des versions non posées ; message du cycle aussi pour les versions non vérifiées, par un morceau distinct, sans promesse.
- F : limite `sameContentFd` étendue au fichier déjà présent ; `null` sur erreur de lecture : point ouvert, non fait.
- G : références corrigées (base, `leaveTeam`, `sameContentFd`, 103 branches).
- H : annonce P-6 aussi dans la fiche de CF.
- I : lecture du compte après réouverture de l'espace (cas 1).
- J : passage étroit sur les titres et commentaires de l'essai D231 (étendu au dernier tour à l'en-tête (6) l. 14-15, 13-i).
- K : outil local `fichiers` non touché.
- L : ligne `UC42.signal-reception-non-posee` inscrite ; la ligne de la tranche dit les parties de `receive` et `placeLocated` modifiées.
- M : points 1 à 9 ci-dessous : la proposition écrite est prise par la session.

## Décisions d'ORCH du dernier tour (moment A, 2026-11-16 ; appliquées ici ; aucune n'est une décision du propriétaire)

- 13-a : puce commune de l'annonce de SD : la zone CF est dite touchée (`sync/**`, « CF8, avec SD », CF8 non lancée ; `catalog.ts`, file partagée), annonces aussi dans `connecteurs-familles.md` ; zone propre de CF non touchée.
- 13-b : « Passages P-6 » renvoie au texte exact de l'annonce versée, sans liste recopiée.
- 13-c : l'annonce de SD dit que `receive` et `placeLocated` sont des fonctions de `D231-RECEPTION-PLACE` (close, D-232) : si elle est relancée, elle passe d'abord.
- 13-d : revue des branches sur neuf fichiers (dont l'essai D231) ; aucune branche ne touche l'essai D231 ; à refaire au lancement après `git fetch`.
- 13-e : le `<strong>` du bandeau porte la première ligne de `describeNotPlaced` ; le parcours e2e contrôle qu'une ligne du bandeau commence par la phrase attendue.
- 13-f : nom accessible « Versions reçues non posées ou non vérifiées ».
- 13-g : cas 8 précisé (deux versions reçues et posées, puis un second cycle déjà vérifié).
- 13-h : citations exactes de D-232 et du registre.
- 13-i : passage étroit J étendu à l'en-tête (6) l. 14-15 de l'essai D231 (texte seul) ; dit dans la fiche, au registre et dans l'annonce de SD.

## Propositions d'ORCH retenues pour la session (réversibles ; aucune n'est une décision du propriétaire)

1. Signal par document dans la liste des versions : **non, pas dans cette tranche**. Il toucherait `DocumentView.tsx`, en conflit avec `sd-FUITE-PC` : à la reprise de SD seulement.
2. Signal hors de la page Synchronisation (shell, zone COORD) : **non**. Le signal reste dans la carte « Fichiers ».
3. Phrase `altered` : **inchangée**. Elle ne dit pas « lien ».
4. Version posée mais restée inscriptible : **pas de signal** (limite écrite).
5. Ligne d'historique : **non** (aucune mémoire d'un cycle à l'autre).
6. Libellé de `documents.version_displaced` à l'écran : **non touché** (règle par défaut aujourd'hui).
7. Mise à jour à la main seulement : **gardée** (pas de cycle automatique ; limite écrite).
8. Rôle du bandeau : **`note`** (`alert`, comme `ReceivedDivergence`, reste possible).
9. Ordre sur `contents.ts` avec `D233-DISQUE-SANS-LETTRE` : **cette tranche d'abord**, puis l'étape 2 de DISQUE-SANS-LETTRE. Son refus devrait rester un `FolderRefusal` (ou un type dérivé), pour être compté ici sans réécrire le signal. Sa cause et sa phrase « quoi faire » viennent ensuite, par un passage annoncé dans cette fiche, après l'intégration de cette tranche. Aucun champ n'est prévu ici pour elle.

## Points ouverts (non tranchés)

1. `presentHasContent` : rendre `null` (non vérifiable) sur une erreur de lecture, au lieu de `false` (autre contenu). Code de D231, hors attribution : non fait ici (décision d'ORCH F).
2. Outil d'accord local `fichiers` (`files-summary.ts` l. 3), antérieur (FIN-A), qui double `plural` (CH-12) : non touché ; à reprendre plus tard dans une tranche à part (décision d'ORCH K).
3. Les 103 branches de base `a168adf8` : leur classement durable relève d'ORCH. Leur intégration réelle reste une hypothèse (clone superficiel).

## Passages P-6 (annonces versées par ORCH le 2026-11-16, moment A de D-233)

- **Fiche de SD** (`docs/conception/propositions-2026-10-17/sync-documents.md`, à la fin du fichier, après les annonces D-231) : annonce commune avec `D233-DISQUE-SANS-LETTRE`, versée une fois (« 2026-11-16 — **Annonce d’ORCH (P-6) : passages accordés à D233-RECEPTION-SIGNAL et à D233-DISQUE-SANS-LETTRE** »). La partie de cette tranche est la puce « **D233-RECEPTION-SIGNAL** » de cette annonce et ses sous-puces : **c'est le texte exact qui fait foi** (décision d'ORCH 13-b) ; la fiche n'en recopie pas de liste. Partage accepté avec la branche en pause, qui ne touche aucun de ces fichiers.
- **Fiche de CF** (`docs/conception/propositions-2026-10-17/connecteurs-familles.md`, à la fin du fichier ; décision d'ORCH H) : annonce pour `sync/contents.ts` et `sync/service.ts`, mêmes parties, versée le 2026-11-16 (« **Annonce d'ORCH (P-6) : passages accordés à D233-RECEPTION-SIGNAL** »).
- **Fiche de `D233-DISQUE-SANS-LETTRE`** : étape 1 sans fichier commun ; étape 2 après l'intégration de cette tranche, partage de `contents.ts` (fonctions disjointes), ordre ci-dessus.
- **`D231-RECEPTION-PLACE`** : clos en D-232 (registre l. 340), aucune annonce dans sa fiche (P-6 vise un chantier actif). Ses parties touchées sont écrites à la ligne de registre de cette tranche (décision d'ORCH L). L'essai D231 est à ORCH : passage étroit écrit au registre (décision d'ORCH J).
- **Titulaires durcis par passage**, qui restent à leurs responsables : `UC42.fichiers-c5` (COORD, registre l. 589), `UC42.replication-documents` (DOC-1, l. 685), `UC42.contenu-espace-point` (K (SD) via DOC-2-MODELES, l. 688) ; la carte « Fichiers » (FIN-A F1 et AUD-7, clos, l. 300 et 298).
- **Zone CF** : touchée par `sync/contents.ts` et `sync/service.ts` (part CF de `sync/**`, CF8 non lancée, avec SD) ; annonce ci-dessus. **Grille des droits** : non touchée.

## Fichiers attribués

- `src/backend/modules/sync/contents.ts` (seulement : deux champs facultatifs de `ContentCycle` ; le compte des versions non posées et non vérifiées dans `receive` pour les déclarations à `locate` ; un type d'erreur local « non vérifiable » levé par `placeLocated` ; et le texte seul des commentaires devenus inexacts : `Placed` l. 134-138, `presentHasContent` l. 236-240, `placeLocated` l. 1182-1183, `receive` l. 1270-1272 et 1276-1280)
- `src/backend/modules/sync/service.ts` (seulement : les morceaux ajoutés aux `parts` de `syncNowCycle` et les deux entrées ajoutées à l'appel de `summarizeFiles`)
- `src/core/contracts/api/sync.ts` (seulement : les champs facultatifs `notPlaced` et `unverified` de `SyncFilesSummary` et leur commentaire)
- `src/core/sync/files-summary.ts` (seulement : les deux entrées et sorties de `summarizeFiles` et la fonction nouvelle `describeNotPlaced`)
- `src/renderer/features/sync/SyncPage.tsx` (seulement : le bandeau en tête de la carte « Fichiers »)
- `tests/integration/d231-reception-place.test.ts` (seulement : titres et commentaires de l'en-tête (6) l. 14-15, par exemple « signalé à l’écran pour la réception, silencieux pour la reprise de l’existant du dépôt », de l'en-tête (15) l. 34-35, du cas l. 546 et du cas l. 1134 ; aucun contrôle changé ; ORCH titulaire du fichier, tranche close ; passage étroit, décision d'ORCH J, étendue au dernier tour, 13-i)
- `tests/integration/d233-reception-signal.test.ts` (nouveau)
- `tests/unit/d233-reception-signal-phrases.test.ts` (nouveau)
- `tests/e2e/d233-reception-signal.spec.ts` (nouveau)
- `tests/unit-web/d233-reception-signal-bandeau.test.ts` (nouveau ; ajouté par la session, attribué par ORCH à l'intégration : la configuration des essais d'écran n'exécute que les fichiers `.test.ts`)

## Non touchés (hors attribution)

- essais existants, sauf le passage étroit ci-dessus : `tests/integration/d231-reception-place.test.ts` hors des quatre passages cités (en-têtes (6) et (15), cas l. 546 et l. 1134), `tests/unit/fin-a-fichiers-phrases.test.ts` (doit rester vert tel quel) ;
- dans `contents.ts`, le code de `openPlaced`, `sameContentFd`, `presentHasContent`, `readOnlyOf`, `unlinkIfSame`, `foldersInPlace`, `existingAt` et `deposit` (seuls les commentaires cités changent) ;
- `folderAtItsPlace` et `RECEPTION_PLACE` de `contents.ts` (`D233-DISQUE-SANS-LETTRE`) ;
- l'outil local `fichiers` de `files-summary.ts` (l. 3) ;
- `src/backend/util/bounded-file.ts` (ORCH) et `src/backend/util/files.ts` ;
- `src/backend/modules/documents/**` et `src/renderer/features/documents/**` (dont `DocumentView.tsx`, `DocumentsTab.tsx`) ;
- `src/renderer/shell/**`, `src/renderer/components/toast.tsx`, `src/renderer/components/ui.tsx` ;
- `src/renderer/features/projects/history-text.ts`, `src/core/journal/action-labels.ts` ;
- la zone propre de CF (`src/core/connectors/**`, `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**`), les fichiers de la grille des droits.

## Intégration (2026-11-16, D-234)

Intégrée localement dans `integ-g48` en `944221f7` : livraison `35ccab1b`, relance 1 `7f750822`, correctifs d'ORCH `c0ee9a66` (relecture « conforme », sans constat). Fonctions nouvelles de `contents.ts` : la classe locale `NotVerifiable`, l'aide unique `classifyPresent` (classement d'un fichier présent, posé ou trouvé au chemin) et `countFailedPlacement` (second relevé `existingAt` après l'échec d'une pose). Contrôles faits après la fusion : `npm run typecheck` sans erreur ; `npx vitest run` sur les cinq fichiers d'essais de la tranche et voisins : 328 réussis, 5 ignorés, aucun échec. La vérification complète de l'assemblage (`verif-shard.sh`, e2e) suit au moment C de D-234 ; jusque-là, statut « intégré localement », jamais « vérifié ».

À ORCH, à l'intégration : registre (état et commit, ligne `UC42.signal-reception-non-posee`), journaux des annonces P-6 (fiches de SD et de CF), `docs/CONTRACTS.md`, `docs/DECISIONS.md` (D-233), `docs/STATUS.md` (UC-26, UC-42), README des chantiers.

2026-11-16 — **Annonce d’ORCH (P-6) : passage de D233-DISQUE-SANS-LETTRE, étape 2, sur les fichiers de cette tranche** (moment A de l’étape 2, lu sur `integ-g48` `8d3602eb`) : dans `src/backend/modules/sync/contents.ts`, la cause « disque monté sans lettre » est ajoutée aux deux seules lignes qui comptent « non posée » (branche `refused` de `receive` et dernière ligne de `countFailedPlacement`), par un ensemble facultatif `filesNotPlacedUnlettered` de `ContentCycle`, inclus dans `filesNotPlaced` par construction ; `classifyPresent` et `NotVerifiable` ne sont pas touchées ; `src/core/contracts/api/sync.ts` : champ facultatif `notPlacedUnlettered` (sous-ensemble ; `notPlaced` garde le total) ; `src/core/sync/files-summary.ts` : une entrée et une sortie de `summarizeFiles`, et dans `describeNotPlaced` une phrase de plus, la phrase générique ne comptant que les autres versions ; `src/backend/modules/sync/service.ts` : une entrée de l’appel de `summarizeFiles` (le morceau des `parts` garde le total) ; `SyncPage.tsx` non touché ; `tests/integration/d233-reception-signal.test.ts` : seulement le titre du cas (7) (l. 510, « verdict gardé le temps de l’appel » devient faux : plus aucun verdict de place n’est gardé), aucun contrôle changé ; les autres essais de cette tranche restent des témoins, inchangés. « Uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », section « Étape 2 ». Les fonctions du signal restent à cette tranche (ligne `UC42.signal-reception-non-posee`).
