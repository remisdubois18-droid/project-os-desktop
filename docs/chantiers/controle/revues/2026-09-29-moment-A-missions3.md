# Revue indépendante — moment A des missions 3 (K, L, M, N) et de la mission 2 de G (EC-39) — 2026-09-29

Agent de revue indépendant du contrôle des chevauchements, **lecture seule** (aucun fichier du dépôt modifié, aucun
commit, aucun push, aucun message à une session). Base : `origin/claude/cool-curie-c6snmd` = `968023d`. Document revu :
`docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (version 1), lignes « prévu » du registre ajoutées par
`968023d`, section « Mission 2 » et fichiers attribués de `docs/chantiers/G-studio-2.md`.

Convention des identifiants : `A3-G-n` = constat général (consigne) ; comme la lettre G désigne aussi un chantier, les
constats **propres au chantier G** portent `A3-GP-n` (G, packs) pour éviter toute confusion.

## VERDICT : chevauchement à résoudre

Limité à **une partie** du chantier G : le transport des **modèles documentaires dans un pack** (§7 points 1 et 4),
qui, tel qu'écrit, conduit à un second format d'archive de contenu à côté de l'extension déclarative de N et du champ
`dependencies` réservé du pack de méthode (A3-GP-1). Tout le reste peut être attribué selon P-4, sous réserve des
constats majeurs (dépendances manquantes et précisions à écrire avant le lancement de la partie concernée).

---

## 1. Faits vérifiés — branches et contrôle automatique

**Commande** `git fetch --all --prune` puis `git rev-list --count origin/claude/cool-curie-c6snmd..<branche>` :

| Branche | Tête | Commits non intégrés | Retard sur `968023d` |
|---|---|---|---|
| `claude/chantier-k-collaboration` | `db26f82` | 0 | 60 |
| `claude/chantier-l-formats` | `3b69295` | 0 | 4 |
| `claude/chantier-m-fournisseurs` | `eab58c0` | 0 | 60 |
| `claude/chantier-n-extensions-code` | `6c7a83e` | 0 | 50 |
| `claude/chantier-g-studio-2` | `c28c9ca` | 0 | 524 |
| `claude/chantier-a…j`, `youthful-brown-6f5hvz` | — | 0 | 332 à 571 |
| `main`, `origin/main`, `coord-ec25` (local) | — | 0 | — |

Aucun travail poussé non intégré (P-8) : la recherche de doublons porte donc sur l'assemblage `968023d`.
Sessions (lecture `get_session`, sans message) : K, L, M, N, G à l'état `IDLE`, non archivées, relançables ; G :
`session_01EH1Lst7xDfpzM5mu6YJLm1`, contexte 326 k / 1 M ; K, L, M, N : quota « seven_day » en `allowed_warning`
(information).

**Contrôle automatique** (sorties conservées dans `scratchpad/gen/check_chantiers.txt`) :

| Commande | Verdict | Bloquants | À examiner | Informations |
|---|---|---|---|---|
| `check-overlaps.mjs --statique` | aucun chevauchement trouvé (0) | 0 | 0 | 5 (CH-33 ×4, CH-08) |
| `check-overlaps.mjs` (complet) | aucun chevauchement trouvé (0) | 0 | 0 | 13 (CH-33, CH-08, CH-11, CH-22, CH-28, CH-27, CH-34, CH-16) |
| `--chantier G`, `K`, `L`, `M`, `N` | aucun chevauchement trouvé (0) | 0 | 0 | 0 |

Conclusion écrite sur les constats du contrôle : aucun « bloquant » ni « à examiner » ; les 13 informations sont toutes
rattachées à des chevauchements connus **acceptés** (homonymies ou dette consignée) et ne touchent aucune fonction du
périmètre. Limite constatée : le contrôle est **aveugle** sur une partie du périmètre, parce que les lignes
`UC23.export-vues` (« fichiers de L, noms fixés au lancement »), `UC31.moteur-local` (« fichiers de M ») et
`UC38.extensions-x3-partie2` (« fichiers de N ») n'ont aucun chemin, et que les fiches K, L, M, N n'ont pas de section
« Mission 3 » (A3-G-3). Le script lit bien la seule section `## Fichiers attribués (mission 2 …)` de G et ignore
`## Fichiers de la mission 1` (`scripts/controle/overlaps-lib.mjs:300-303`), et G, passé à `prévu`, est bien compté
comme chantier non clos (`overlaps-lib.mjs:510`).

## 2. Recherche des fonctions du périmètre dans le code (faits vérifiés)

| Fonction du périmètre | Existant dans l'assemblage (fichier:ligne) | Conclusion |
|---|---|---|
| Propositions de modification ou de transition (P3-6, N point 4) | `src/backend/modules/core/proposals.ts:79-111` : `proposals.create` = création seule (`target_type_key`, `payload {title, fields}`) ; contrat `core.ts:214-234` : `list`, `create`, `accept`, `reject` seulement | **Absent** : aucun doublon ; travail neuf de la coordination |
| Table d'une vue réutilisable (P3-4) | Logique dans le rendu : `src/renderer/features/projects/views/ListView.tsx:20-78` (colonnes par défaut, libellés, filtre, tri, colonnes de module via `useModuleColumnValues`) ; voisin pur : `viewCardEntries` (`src/core/domain/cockpit.ts:78-96`) ; catalogue des colonnes de module `src/core/domain/view-columns.ts:17-24` | **Aucune fonction pure** de table ; la future fonction doit remplacer la logique de `ListView.tsx`, pas s'y ajouter (A3-L-2) |
| Export CSV des vues (« `.csv` existant », §4 point 4) | Exports existants : `backup.exportData`, `documents.exportTemplateFile`, `imports.exportReport`, `studio.exportPack`, export CSV du journal ; écrivain CSV `src/core/domain/csv.ts` (TECH.csv-ecriture) | **Aucun export de vue**, CSV compris (A3-L-3) |
| Point d'extension de l'écran de réunion (P3-3 b) | `src/renderer/features/types.ts:63-68` : `FeatureModule` = `sections`, `projectTabs`, `cockpitCards` seulement ; `MeetingView.tsx:67` affiche « aucun enregistrement audio ni transcription » ; M n'a qu'une section d'espace (`recordings/index.tsx:13`) | **Absent** : pré-câblage neuf, nécessaire |
| Gestionnaire de permissions du micro | `src/main/main.ts:144-149` : refus de toute demande et de toute vérification (D2-3), e2e `permissions.spec.ts` | Existant, à ouvrir au seul parcours d'enregistrement (P3-3 a) |
| Liste d'opérations sensibles hors `policy.ts` | Seule liste : `src/core/connectors/policy.ts:19-45` (`SENSITIVE_DECISIONS` + conditions : première synchronisation, conflits, décisions terminées, retraits, périmètre changé) ; aucune autre (`git grep -il sensitive` : connecteurs seulement) | Pas de doublon ; la « liste » de M est une **logique**, pas une constante (A3-M-5) |
| Format de pack, bibliothèque de workflows ou formulaires | Pack de méthode `src/core/studio/pack.ts` (`dependencies` « réservé aux futurs modèles documentaires », l.11, refusé l.108) ; 5 modèles de workflow fournis `src/core/studio/workflow-models.ts` (copie par `workflowFromModel`, l.126) ; extension déclarative `src/core/extensions/manifest.ts:6-10` (`methods/`, `templates/`), `EXTENSION_CONTRIBUTION_KINDS = ['method','template']` (`contracts/api/extensions.ts:51`) ; service `extensions/service.ts:4-16` (inspecter, installer par `studio.importPack` et `documents.importTemplate`, désactiver, désinstaller sans retrait, créer par `studio.exportPack` + `documents.exportTemplateFile` + ZIP partagé) ; aucun `src/core/packs`, `src/backend/modules/packs`, `src/renderer/features/packs`, `contracts/api/packs.ts` | **Pas de pack de workflow ni de formulaire** ; mais le cycle « créer / inspecter / importer sans remplacement / modèles vers la bibliothèque par `documents.*` » existe déjà dans l'extension de N (A3-GP-1) |
| Crochet proche du contrat de capture | `session.ts:83-111` : `tx()`, `record()` (acteur = `session.actor`), `onChange` (notifications après validation), `correlationId` ; aucun `onOperation`, aucune déclaration de tables ; `types.ts:75-127` : `guardApi`, `resolveAccessTarget`, `viewColumnValues`… ; dispatcher `dispatcher.ts:57-102` (paramètres validés disponibles, aucun contexte d'appel transmis à la session) | **Absent** ; `onChange` est voisin mais d'un autre rôle (après validation, sans méthode ni paramètres) |
| Forme d'une opération de synchronisation | `src/core/sync/operations.ts:9-21` (K) : `SyncOperation` = entité, `baseRev`, **`changes`**, compte — forme « jeu de changements » | Diffère de la forme retenue (appel d'API validé, K-9, ADR-0012) (A3-K-3) |
| Stockage « réglages du poste, par espace » (D3-1) | `src/backend/app/settings.ts:11-17` : `profile`, `recent`, `lastWorkspace` seulement ; `ModuleContext` (`types.ts:63-73`) = `app`, `requireSession`, `secrets` | **Aucun** accès d'un module à des réglages du poste (A3-K-2) |
| Planificateur (N, `schedule`) | Seul `setInterval` : `extensions/service.ts:1330` (surveillance) | Absent : travail neuf dans les fichiers de N |
| Écritures des services au nom d'un connecteur ou d'un assistant (EC-44) | `connectors/service.ts:1223-1248` (`this.s.items.create/update/transition/delete`), `providers/service.ts:764` (`this.s.proposals.create`), import `imports/service.ts:366-397` | Écritures directes par les services : le crochet D3-3 changera le comportement de M (A3-M-1) |

## 3. Constats

| Id | Type | UC | Chantiers | Branches et commits | Fichiers | Tests | Comportement comparé | Réutilisation ou seconde implémentation | Action proposée | Gravité |
|---|---|---|---|---|---|---|---|---|---|---|
| A3-GP-1 | responsabilité ambiguë (seconde implémentation probable) | UC-13, UC-23, UC-38 | G, N, L, COORD | assemblage `968023d` ; aucune branche en avance | Doc. §7 points 1 et 4 (« références de modèles documentaires » puis « ajoutés à la bibliothèque générique par l'API de L ») ; `src/core/extensions/manifest.ts:6-10` ; `src/backend/modules/extensions/service.ts:4-16` ; `src/core/studio/pack.ts:11,35,108` | `tests/integration/extensions.test.ts`, e2e `extensions.spec.ts`, `tests/integration/studio.test.ts` | Ajouter des modèles à la bibliothèque exige leurs **fichiers** : un pack de G qui les transporte devient une archive (manifeste, empreintes, chemins sûrs, bornes, contenu actif, relecture, retrait des métadonnées à l'export) — exactement ce que fait déjà l'extension déclarative de N (`create` : `documents.exportTemplateFile` + ZIP ; `install` : `documents.importTemplate` sans association, sans retrait) ; le pack de méthode (COORD) réserve en plus `dependencies` pour les mêmes modèles | **Seconde implémentation** si G transporte des fichiers ; réutilisation légitime si G ne garde que des références | **Bloquer cette partie** jusqu'à une décision écrite de la coordination : (a) le pack de G ne contient que des **références** (clé de la bibliothèque de l'espace + empreinte, « modèle absent » signalé à l'insertion), le transport des fichiers restant l'extension de N (demande moment B, déjà prévue « hors mission ») ; ou (b) workflows et formulaires deviennent de nouvelles natures de contribution de l'extension (fichiers de N) et G ne fait que le format unitaire et l'insertion au Studio. Dans les deux cas, dire que `dependencies` du pack de méthode n'est pas un troisième chemin | **bloquant (partie)** |
| A3-GP-2 | dépendance manquante (réutilisations non imposées) | UC-10, UC-08, UC-13 | G, COORD | `968023d` | Doc. §7 point 3 ; `src/core/studio/workflow-models.ts:126` (`workflowFromModel`), `editing.ts:24,34,86` (`uniqueKey`, `uniqueFieldKey`, `newField`), `form-layout.ts:73,120` (`addSection`, `placeField`), `method-validation.ts:25,41,62` (`validateMethodDefinition` ; `checkFormLayout`, `checkFields` **privés**), `contracts/method.ts:62,210,280` (schémas), `expression-editing.ts:447` (`formulaInputs`), `backend/util/hash.ts:9` (`checksumOf`) | `tests/unit/workflow-models.test.ts`, `studio-form-layout.test.ts`, `studio-2.test.ts` | Insérer un workflow ou une section avec ses champs demande : clés uniques, remappage des champs cités par les formules et les conditions, validation croisée. Ces règles existent au Studio (COORD) ; les contrôles croisés des formulaires sont privés → un validateur « formulaire seul » écrit par G recopierait la validation du noyau (risque CH-02, CH-01) | Réutilisation obligatoire ; sinon seconde implémentation des aides d'édition et de la validation | Ajouter à §7 une liste « Réutilisation imposée » (comme la fiche L) : insertion par les aides du Studio en lecture seule, validation du brouillon résultant par `validateMethodDefinition` (ou exports demandés à la coordination), empreinte par `checksumOf` ; fixer au pré-câblage P3-8 le contrat entre le composant de G et le brouillon du Studio (ce que G rend, qui applique) | majeur |
| A3-GP-3 | dépendance manquante (contrat d'interface) | UC-13 | G, COORD | `968023d` | `src/renderer/features/types.ts:63-68`, `registry.ts` ; `scripts/check-boundaries.mjs:56-57` (un module d'interface n'importe pas un autre, sauf `projects`) ; registre `UC13.emplacements-packs` (chemins : `features/studio/**`, « registres ») | — | Le Studio (COORD) ne peut afficher un composant de `features/packs` que par un point d'extension du contrat d'interface ; `FeatureModule` n'en a aucun pour le Studio | — | Nommer `src/renderer/features/types.ts` (et `registry.ts`) dans P3-8 et dans la ligne `UC13.emplacements-packs` ; même remarque pour P3-3 b (écran de réunion) | mineur |
| A3-GP-4 | responsabilité ambiguë (frontière et vocabulaire) | UC-10, UC-13 | G, COORD | `968023d` | `src/core/studio/workflow-models.ts` (EC-37, COORD) ; `src/renderer/features/studio/PackDialogs.tsx`, `studio.exportPack/readPack/importPack` | `workflow-models.spec.ts` | Deux listes de départ d'un workflow (« Modèle de départ » fourni, COORD ; « Insérer depuis un pack », G) et deux sens de « pack » (pack de méthode ; module `packs`) | Partage acceptable si la frontière est écrite | Écrire : modèles fournis = COORD, packs de l'espace = G, même fonction de copie ; libellé et nom de format distincts du « pack de méthode » ; dire si les tables du module `packs` sont répliquées (D3-2) et que ses libellés de journal seront demandés à la coordination | information |
| A3-L-1 | dépendance manquante | UC-23, UC-16, UC-08 | L, COORD | `968023d` | Doc. D3-5 (l.53-57), §4 point 4 (l.128-129), P3-4 ; `ListView.tsx` (COORD) ; `types.ts:63-68` | — | P3-4 ne pré-câble que la fonction pure ; l'action « Exporter » d'une vue vit dans les écrans des vues (COORD), sans point d'extension ; la méthode d'API d'export n'a pas de contrat désigné (`documents.*` ?) | — | Compléter P3-4 : entrée d'export dans les vues (point d'extension ou bouton de la coordination appelant la méthode de L), contrat et nom de la méthode fixés, portée d'accès demandée à K ; sinon le point 4 de L ne peut être prouvé en e2e sans toucher des fichiers de la coordination | majeur |
| A3-L-2 | fonction en double (risque) | UC-16, UC-08 | COORD, L | `968023d` | `ListView.tsx:20-78` ; `cockpit.ts:78-96` | `tests/unit/view-columns.test.ts`, e2e `view-columns.spec.ts`, `tranche1.spec.ts` | La table « telle qu'affichée » est calculée aujourd'hui dans le rendu ; une fonction pure ajoutée à côté ferait deux calculs (colonnes par défaut, libellés, valeurs affichées, tri) | Seconde implémentation si `ListView` ne l'adopte pas | P3-4 : `ListView` consomme la fonction pure (un seul calcul) ; dire si la recherche, le filtre « terminés » et le tri de l'écran sont exportés ; réutiliser `displayValue`, `moduleColumnsFor` | mineur |
| A3-L-3 | statut contradictoire (inexactitude) | UC-23, UC-16 | L | `968023d` | Doc. §4 point 4 et D3-5 (« `.csv` existant ») ; registre `UC23.export-vues` | — | Aucun export de vue n'existe, CSV compris ; seul l'écrivain CSV existe ; « registres » non défini (le registre des risques n'est pas une vue) | — | Corriger : « export CSV à écrire sur l'écrivain commun `src/core/domain/csv.ts` » ; définir « registres » (vues de la méthode seulement, ou aussi registres des modules et par quelle fonction) | mineur |
| A3-M-1 | dépendance manquante | UC-36, UC-39, UC-41 | M, K, COORD | `968023d` | Doc. D3-3, D3-9, §5 ; `connectors/service.ts:1223-1248` ; `providers/service.ts:764` | `tests/integration/connectors.test.ts`, `providers*.test.ts` | Le crochet d'autorisation « dans la session, appelé par les services d'écriture du noyau avec le compte qui a configuré ou lancé l'opération » s'appliquera aux écritures de M, faites directement par les services ; en mode équipe, un refus par objet au milieu d'une application annulerait la transaction, et M doit fournir le compte qui a configuré la connexion | — | Ajouter à la mission de M (et à D3-9 : après P3-2) l'adaptation des connecteurs et de l'assistant (compte transmis, refus par objet présentés à l'analyse, jamais une annulation surprise) ; même point pour l'import (COORD) ; test en mode équipe | majeur |
| A3-M-2 | dépendance manquante (à préciser au pré-câblage) | UC-30 | M, COORD | `968023d` | Doc. D3-6 (l.58-62), §5 point 1 ; `contracts/bridge.ts:18-25` (`invoke` seul) ; `backend/util/files.ts` (`writeFileAtomic`, `copyFileAtomic` seulement) ; `MeetingView.tsx:67` | `permissions.spec.ts` | La capture se fait dans l'interface ; le pré-câblage ne dit pas le transport des morceaux d'audio vers le backend, l'écriture en flux (« reprise sans perte de ce qui est déjà écrit »), ni le signal « parcours d'enregistrement actif » entre backend et processus principal | — | P3-3 : fixer le canal (méthode `recordings.*` à morceaux bornés, ou pont de la coordination), l'écrivain en flux (fichiers de M ou aide commune de la coordination), le signal d'armement du micro, la mise à jour du texte de `MeetingView` | mineur |
| A3-M-3 | responsabilité ambiguë | UC-30, UC-33 | M, COORD | `968023d` | Doc. §5 point 2 (l.152-153) contre D3-6 c (l.61) et registre `UC30.ecran-reunion` (COORD) | — | L'affichage des propositions d'IA de la réunion est écrit à la fois comme pré-câblage de la coordination et comme contenu de M | — | Réécrire le point 2 de M : « utilise l'affichage pré-câblé (D3-6 c) », sans le réaliser | mineur |
| A3-M-4 | dépendance manquante | UC-31 | M, COORD | `968023d` | Doc. D3-7, §5 point 3, §9 point 2 ; `package.json` (CH-13), `electron-builder.yml` | `npm run licenses` | Un moteur local livré demande une dépendance ou un binaire empaqueté (fichiers de la coordination) ; §9 ne traite que le **modèle** | — | Dire que l'adoption du programme (dépendance, empaquetage, mentions de licence) est une demande à la coordination après l'ADR ; option « programme déjà installé sur le poste » à évaluer comme pour les convertisseurs de L | mineur |
| A3-M-5 | fonction en double (transitoire) | UC-39, UC-38 | M, N, COORD | `968023d` | Doc. D3-4, P3-5 ; `src/core/connectors/policy.ts:19-45` | `tests/unit/connectors*.test.ts` | La constante commune sera initialisée depuis la logique de M ; tant que M ne l'a pas adoptée (mission 3 point 5), deux listes coexistent, et N peut la lire avant M | Seconde implémentation temporaire | Soit ordonner « M adopte avant que N consomme », soit inscrire un chevauchement connu « accepté » temporaire ; test d'équivalence du comportement de `policyVerdict` avant et après ; constante = identifiants et libellés de catégories, chaque consommateur gardant sa correspondance | mineur |
| A3-N-1 | dépendance manquante ; contradiction interne | UC-38, UC-42 | N, K, COORD | `968023d` | Doc. D3-9 (l.78-80) contre §6 préalables (l.175-177) ; D3-1 | — | D3-9 : « N points 1 à 3 sans pré-câblage ; 4 et 5 après D3-4 » ; §6 : point 2 attend P3-7, point 4 attend D3-4 **et** P3-6, point 5 attend D3-2. Et l'accord propre au poste suppose l'identifiant de nœud attribué **par le point à l'inscription** (D3-1), donc le point 2 de la mission 3 de K intégré, pas seulement le contrat D3-2 | — | Aligner D3-9 sur §6 et ajouter « N point 5 après l'intégration de l'inscription d'un poste (K, mission 3 point 2) » ; dire le comportement en mode individuel (aucun nœud) | majeur |
| A3-N-2 | responsabilité ambiguë | UC-38, UC-36 | N, K | `968023d` | `extensions/broker.ts:150,183-185` ; doc. D3-3, §6 point 3 | `extensions-x3*.test.ts` | Une exécution s'exécute sous l'acteur courant et s'arrête s'il change ; une exécution planifiée (`schedule`) n'a pas de « personne présente » ; EC-44 parle du « compte qui a configuré ou lancé » | — | Fixer dans l'ADR de N, avec K, le compte d'une exécution planifiée et sa règle en mode équipe | mineur |
| A3-K-1 | dépendance manquante (portée de P3-1) | UC-42, UC-36 | K, COORD | `968023d` | Doc. D3-2 (l.37-43) ; `session.ts:97-111` (acteur = `session.actor`) ; `access/index.ts:55-61` (décision sur le compte choisi sur le poste) ; `dispatcher.ts:57-102` ; services du noyau `src/backend/modules/core/**` (identifiants par `newId`) ; ADR-K3 complément point 1 | `api-guard.test.ts`, `access*.test.ts` | Le rejeu « par le dispatcher sous le compte auteur » exige (a) d'exécuter un appel et d'écrire l'historique au nom d'un autre compte, (b) de faire descendre l'identifiant imposé jusqu'aux services du noyau (non cités dans D3-2), (c) de préciser « réservé au point » alors que le rejeu a lieu aussi sur chaque poste, (d) de dire si les appels imbriqués (`ctx.app.call`) sont captés | — | Inclure (a) à (d) dans P3-1 et sa revue (fichiers `src/backend/modules/core/**` et contrat `core.ts` si l'identifiant devient un paramètre) | majeur |
| A3-K-2 | dépendance manquante | UC-42, UC-38 | K, N, COORD | `968023d` | Doc. D3-1 (« réglages du poste, par espace ») ; `backend/app/settings.ts:11-17` ; `types.ts:63-73` | — | Aucun module ne peut écrire dans les réglages du poste ; K ne peut réaliser D3-1 tel qu'écrit sans fichier de la coordination | — | Soit pré-câbler une vue des réglages du poste par module (comme `ctx.secrets`), soit écrire que l'identifiant de nœud est gardé dans le coffre (`ctx.secrets`, clé `sync/…`) | majeur |
| A3-K-3 | responsabilité ambiguë (forme de l'opération) | UC-42 | K, COORD | `968023d` | `src/core/sync/operations.ts:9-21` ; réponse K-9 ; ADR-0012 | `tests/unit/sync.test.ts` | `SyncOperation` (K) = entité + changements ; contrat retenu = méthode + paramètres validés + identifiants créés ; P3-1 définira aussi un type d'opération | Deux types d'opération possibles | Un seul type défini par le contrat P3-1 ; `SyncOperation` aligné ou dérivé par K ; `COLLABORATION.md` §5 mis à jour (voir A3-G-8) | mineur |
| A3-K-4 | dépendance manquante (faisabilité C3) | UC-42 | K | `968023d` | `src/backend/sync-server/server.ts:15-21` (n'embarque ni dispatcher ni services) ; doc. §3 hors mission (promotion C7, créations concurrentes C4) ; ADR-K3 points 2, 6 | — | « Deux instances et un point : modifications croisées » suppose un état initial commun et une autorité qui rejoue par les mêmes services ; la promotion et les créations concurrentes (collisions `UNIQUE (project_id, ref)`) sont hors mission | — | Faire trancher par l'ADR de K l'état initial de l'espace d'équipe en C3 et l'embarquement du backend dans le point ; écrire la limite « créations concurrentes refusées, conservées, présentées » | mineur |
| A3-G-1 | dépendance manquante | UC-36 (et UC-13, UC-23, UC-30, UC-38) | K, G, L, M, N | `968023d` | `src/core/access/catalog.ts:1-8,409-418` ; RC-03 ; D2-10 révisée | `tests/unit/access.test.ts:56-62`, `tests/integration/access-precisions-m.test.ts:81-84` | Les méthodes neuves (`packs.*`, export de L, capture de M, `schedule`/`ui.panel`/écritures de N) tomberont sous la règle par défaut (écriture, portée espace, permission explicite) : prudent, mais inutilisable en équipe sans permission explicite ; aucune mission 3 ne prévoit les précisions | — | Ajouter à K une relance de précisions après chaque intégration (ordre de D2-10 révisée) et une demande par chantier ; `resolveAccessTarget` du module `packs` par G | mineur |
| A3-G-2 | statut contradictoire (P-10) | UC-30, UC-23, UC-42, UC-38, UC-06 | COORD, M, L, K, N, G | `968023d` | `docs/coordination/ECARTS.md` EC-04, EC-05, EC-34, EC-40 (colonne « Responsable ») contre registre `UC30.ecran-reunion`, `UC08.table-vue`, `TECH.capture-operations`, `TECH.propositions-modification` (COORD) ; README ligne G (« **clos** … mission 2 prévue ») contre registre (G `prévu`) ; EC-45 ouvert alors que `src/core/formats/declarations.ts:5-14` branche import, journal et connecteurs | — | EC-04 donne « écran de réunion » à M ; EC-05, EC-34, EC-40 ne citent pas les pré-câblages de la coordination ; EC-45 décrit un état dépassé | — | Mettre à jour la colonne « Responsable » de ces écarts (coordination pour P3-1, P3-3, P3-4, P3-6, P3-7) ; README G : « prévu (mission 2) » ; fermer ou réécrire EC-45 (reste : attribution des imports `.mpp`, `.odb`, `.accdb`, `.vcf`) | mineur |
| A3-G-3 | oubli (procédure) | UC-23, UC-30, UC-31, UC-36, UC-38, UC-42 | K, L, M, N, COORD | `968023d` (fiches non modifiées) | `docs/chantiers/{K,L,M,N}-*.md` (aucune section « Mission 3 ») ; `PROCEDURE.md` moment A étape 2, P-7 ; R-32 (« prochaines fiches ») ; registre `UC23.export-vues`, `UC31.moteur-local`, `UC38.extensions-x3-partie2` sans chemin ; ligne UC de L sans UC-16 ni UC-08 | contrôle automatique | Le précédent des missions 2 (sections écrites au lancement) existe, mais ce document ne le redit pas ; le contrôle ne peut pas vérifier les fichiers de la mission 3 | — | Écrire les sections « Mission 3 » (UC, fichiers attribués nommés, limites de R-32) avant le lancement, puis rejouer `check-overlaps --chantier <Id>` | mineur |
| A3-G-4 | oubli (limites de mission 2 non reprises) | UC-36, UC-39, UC-40, UC-41, UC-23 | K, M, L, COORD | `968023d` | Fiche K bilan et journal 21:41Z (R2-K-3 casse sous macOS ; M2R7-K-2) ; fiche M bilan (M2R4-M-6 « à K » ; M2-M-9 secrets WebDAV à ressaisir ; m6 listes de modèles : première page) ; fiche L relance 6 (budget de nœuds qui compte les parties binaires ; refus en ~15 s) ; D2-2 (passerelle audio pièce jointe → décision de la coordination) | — | M2R4-M-6 n'est attribué à aucune mission (exclu de M point 6, absent de K) ; K point 5 ne cite que Windows ; M2-M-9, m6 et les deux limites de L ne sont ni dans ECARTS ni dans une mission ; la décision D2-2 n'est ni datée ni inscrite aux travaux §8 | — | Attribuer M2R4-M-6 (K), ajouter macOS à K point 5 ou l'écrire comme limite ; reporter M2-M-9, m6 (EC-41/EC-42) et les limites de L (EC-49) dans ECARTS ; inscrire la décision D2-2 aux travaux de la coordination | mineur |
| A3-G-5 | contradiction avec une décision ou un document | UC-42, UC-23 | COORD, K, L | `968023d` | `docs/conception/COLLABORATION.md` §5 (opération = entité, champs changés) contre ADR-0012 et K-9 ; `docs/conception/FORMATS.md` §5 (FMT-5 : « variantes avec macros, par conversion ») contre §4 point 3 (traitement natif) | — | Documents de conception en retard sur les choix retenus | — | Mettre à jour `COLLABORATION.md` §5 et `FORMATS.md` §5 au lancement (choix réversibles de la coordination) | mineur |
| A3-G-6 | oubli (traçabilité P-10) | — | COORD | `968023d` | `docs/coordination/LIVRAISONS.md` (dernière entrée LIV-20260929-0010-L) ; REP-20260929-0725-R-32 « Livraison : … ou `sans envoi` » | — | Aucune entrée pour R-32 (avis de clôture aux sessions ou « sans envoi ») | — | Consigner la livraison ou « sans envoi » avant le lancement | information |
| A3-G-7 | information (arbitrages §9) | — | COORD, propriétaire | `968023d` | Doc. §9 | — | Les points 1 à 5 relèvent bien du propriétaire (lancement ; modèle livré avec l'installateur, R-25 ; confidentialité, ADR-0014 ; recette Windows, R-10 ; avant diffusion, R-24, R-25). Aucun arbitrage réel oublié trouvé : D3-1 à D3-9, EC-44, EC-46, EC-47 sont techniques et réversibles (R-29 déléguée). Le point 4 est une action plutôt qu'un arbitrage | — | — | Aucune ; préciser au point 2 qu'il porte sur le modèle et que le programme suit A3-M-4 | information |

## 4. Cohérence avec les décisions (vérifiée)

- **R-32** : missions préparées, aucune lancée, EC-39 attribué à G (chantier existant, session existante,
  `session_01EH1Lst7xDfpzM5mu6YJLm1`) : conforme à « chantiers existants, sans coordination parallèle ». Écarts :
  « prochaines fiches » non écrites pour K, L, M, N (A3-G-3) ; limites partiellement reportées (A3-G-4).
- **R-15** : format additif, sans appartenance, import par copie, rien retiré, évolution choisie : conforme ; la partie
  « modèles » doit passer par A3-GP-1.
- **R-17, R-29, RC-02** : `ui.panel` après ADR et pré-câblage, Windows et macOS non activés : conforme.
- **R-31, D2-3** : micro refusé par défaut, ouvert au seul parcours d'enregistrement, rien par défaut : conforme.
- **RC-01, RC-04, D2-8** : écritures d'extension par politique avec confirmation des opérations sensibles, propositions
  de modification après pré-câblage du noyau : conforme ; ordre à préciser (A3-M-5).
- **RC-03, D2-10** : précisions d'accès des méthodes neuves non planifiées (A3-G-1).
- **D2-1** : écriture XLSX par `TECH.xlsx-ecriture` en lecture seule (`minimalWorkbook`, `editSheetXml`,
  `xlsx-sheet.ts:136,342`) : faisable pour l'export de L.
- **D2-2** : passerelle audio pièce jointe → décision de la coordination non planifiée (A3-G-4).
- **D2-5 → D3-1** : identité du poste attribuée par le point : cohérent avec la proposition de K (ADR-K3 complément
  point 4) ; stockage à préciser (A3-K-2).
- **D2-6** : sorties d'IA en propositions du noyau, affichage à la réunion par la coordination : conforme (P3-3 c),
  rédaction de M à corriger (A3-M-3).
- **D2-7** : types de `catalog.ts` étendus par M pour le moteur local : conforme.
- **K-9, ADR-0012** : forme (a) retenue ; P3-1 incomplet (A3-K-1) ; type d'opération à unifier (A3-K-3).
- Aucune règle métier d'organisation, aucun achat, aucune diffusion, aucune dépendance obligatoire à un serveur, un
  cloud, un abonnement ou une IA dans les missions : vérifié sur le texte.

## 5. Statuts (P-10), vérifiés

- Registre : 13 lignes « prévu » cohérentes avec le document (responsables uniques, aucun doublon d'identifiant) ;
  G `prévu`, K, L, M, N `actif` (« relançable ») : conformes au vocabulaire.
- `STATUS.md` : UC-13 « packs autonomes … non commencés ; mission 2 du chantier G prévue » : conforme au code (aucun
  module `packs`). Aucun statut d'UC changé par `968023d` : conforme (rien de livré).
- `QUESTIONS.md` : R-32 `répondue`, « aucun lancement sans votre accord » : conforme.
- `REGISTRE_DECISIONS.md` : R-32 consignée ; la ligne R-15 « reporté » de la section « Archive » est historique
  (section l.548) : pas une contradiction.
- Contradictions trouvées : A3-G-2 (ECARTS « Responsable », README G, EC-45), A3-G-6 (LIVRAISONS).

## 6. Parties bloquées ; parties libres

**Parties bloquées (P-4)** :
- **G, modèles documentaires d'un pack** : §7 point 1 (partie « références de modèles documentaires ») et point 4,
  dans `src/core/packs/**`, `src/backend/modules/packs/**`, `src/renderer/features/packs/**`,
  `src/core/contracts/api/packs.ts` pour cette seule partie ; levée par la décision écrite d'A3-GP-1.

**Déjà en attente d'un pré-câblage prévu par le document** (non bloqués par cette revue, mais les constats majeurs
doivent entrer dans ces pré-câblages) : K entier (P3-1, P3-2 + A3-K-1, A3-K-2) ; L point 4 (P3-4 + A3-L-1) ; M points 1
et 2 (P3-3 + A3-M-2) et point 5 (P3-5) ; N point 2 (implémentation, P3-7), point 4 (P3-5, P3-6), point 5 (P3-1 **et**
inscription d'un poste par K, A3-N-1) ; G points 2 et 3 (P3-8 + A3-GP-2, A3-GP-3).

**Parties libres** : G, format et bibliothèque des **workflows et formulaires** (points 1 à 3 hors modèles) après P3-8,
avec les réutilisations d'A3-GP-2 ; L points 1, 2, 3 et 5 (ADR de conversion) ; M point 3 (évaluation écrite du moteur
local, tout de suite), points 4 et 6 ; N points 1 et 3 (avec la règle d'A3-N-2), ADR de `ui.panel` (point 2) ;
travaux de la coordination P3-1 à P3-8 (avec les compléments ci-dessus).

## 7. Non vérifié

- `npm run verify` et `npm run licenses` non exécutés : moment A sans code nouveau ; aucune vérification précise ne
  l'exigeait (assemblage de référence : `npm run verify` vert sur `a215458` selon REP-20260929-0725-R-32, non rejoué).
- Pré-câblages P3-1 à P3-8 : n'existent pas encore ; leur forme exacte relève de leurs revues propres.
- Faisabilité réelle d'un e2e de capture du micro sous Linux avec une source audio simulée (options de Chromium) : non
  essayée.
- Composants de transcription locale et corpus français libre de droits : non évalués (ADR de M).
- Windows, macOS : hors de portée du Cloud.
- Rapports de revue détaillés des missions 2 (`docs/chantiers/controle/revues/*.md`) : non relus un par un ; les limites
  ont été prises dans les bilans des fiches, le registre et `ECARTS.md`.
- `QUESTIONS.md`, `LIVRAISONS.md` et `REGISTRE_DECISIONS.md` : lus pour R-15, R-32, RC-01 à RC-04 et les dernières
  entrées seulement.
