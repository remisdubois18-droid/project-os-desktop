# Revue indépendante — moment A des missions 2 de K, L, M, N (2026-09-28)

Revue en lecture seule (aucun fichier du dépôt modifié, aucun commit). Objet : brouillon
`scratchpad/gen/missions2.md` (K : C3 puis C4 ; L : FMT-2 puis FMT-3 ; M : P3 puis P4 ; N : X3 partie 1).

**VERDICT GLOBAL : chevauchement à résoudre**

Le contrôle automatique ne trouve aucun fichier attribué deux fois. En revanche, la lecture du code montre
plusieurs secondes implémentations probables et des contrats partagés à fixer avant le lancement : écriture XLSX
(L contre M), inclusion des portées (N contre K), choix de fichier (N contre la coordination), stockage de l'audio
(M contre la réunion de la coordination et de C), identité du poste et données propres au poste (K et N). Ces parties
sont bloquées (règle P-4). Le reste peut partir une fois les corrections faites (liste plus bas).

## Ce qui a été vérifié (faits)

- `git fetch origin` : têtes `cool-curie` `8b98a64` ; K `b632831` (4 commits non intégrés, relance 1) ; L `9f2b0c1`
  (8, relance 1) ; M `98c46ee` (12, mission 1 et relance 1) ; N `4f8d22e` (11, mission 1 et relance 1). A à J, CTRL :
  0 commit non intégré.
- Lus : `CLAUDE.md`, `PROCEDURE.md`, registre (254 lignes), fiches K, L, M, N **dans leur version de branche**,
  `COLLABORATION.md`, `FORMATS.md`, `FOURNISSEURS.md`, `EXTENSIONS_CODE.md`, `REGISTRE_DECISIONS.md` (R-20 à R-31,
  RC-01 à RC-04), `CONTRACTS.md` (§1, §2, journal), ADR-0012 à ADR-0015, revue du moment C du 2026-09-28,
  `ECARTS.md` (EC-43 à EC-45), réponses `REP-20260928-0900-*`.
- `node scripts/controle/check-overlaps.mjs --statique` : 0 bloquant, 8 informations (CH-08, CH-33, CH-35 à CH-37).
  `--chantier K|L|M|N` : 0 constat nouveau ; les constats déjà connus sont rappelés (CH-35 pour K et N, CH-36 pour M,
  CH-37 pour L).
- **Simulation des attributions des missions 2.** J'ai fait une copie hors dépôt (`git archive` vers le scratchpad),
  j'y ai mis les fiches des branches et ajouté les motifs nouveaux (K : `src/core/sync/**`,
  `src/backend/modules/sync/**`, `src/sync-server/**`, `src/renderer/features/sync/**`, `tests/**/sync*` ; L :
  `src/core/spreadsheets/**`, `src/core/presentations/**` ; M : `src/core/recordings/**`,
  `src/backend/modules/recordings/**`, `src/renderer/features/recordings/**`) et les lignes UC (L : UC-16 à UC-18 ;
  M : UC-30, UC-31). Résultat avec `--statique --racine <copie>` : **aucun `ATTRIBUTION_DOUBLE`**, code de sortie 0.
  Aucun de ces chemins n'existe sur aucune branche.
- J'ai cherché dans le code, avec `git grep` sur l'assemblage et les cinq branches actives : écriture et lecture
  XLSX, transport HTTP, modèle de portée, identifiant de poste, audio, conservation, gestionnaire de permissions
  Electron, dialogues de fichier, déclarations de formats, pièces jointes des réunions. Les preuves sont citées dans
  chaque constat.

## Ordre de dépendance et contrats à stabiliser d'abord (proposition)

1. **Intégrer d'abord (moments C)** : relance 1 de K (`scopeContains`, K `delegation.ts:37`) ; relance 1 de M
   (`boundedFetch`, M `src/core/providers/transport.ts:53` ; `CONNECTORS_FORMATS`) ; relance 1 de N (CH-35, N-1,
   N-4) ; relance 1 de L. Les missions 2 de N (qui dépend de K et M), de K (qui dépend de M) et de L (qui dépend de M
   et de EC-45) utilisent ce code.
2. **Préparer côté coordination (responsable unique : COORD)** :
   - contrats vides et modules `sync` et `recordings` ;
   - contrat de capture et de réplication, avec la déclaration des tables propres au poste et l'identifiant du poste ;
   - point d'extension « panneau de réunion » ;
   - couche ou emplacement du point de synchronisation ;
   - gestionnaire de permissions du processus principal (micro) ;
   - harnais e2e avec périphérique audio simulé ;
   - EC-44, si des écritures passent par les services.
3. **Contrats partagés, un responsable chacun** :
   - transport HTTP : M (nouvelle ligne `TECH.transport-http`) ;
   - primitives d'écriture XLSX : M (nouvelle ligne `TECH.xlsx`), ou transfert à L décidé explicitement ;
   - inclusion des portées : K ;
   - liste des suffixes de modèles : L publie `templateExtensions()`, N la lit ;
   - panneau de réunion, identité du poste, tables locales : COORD.

## Transversal

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2-G-1 | Procédure (P-2 étape 2, règle 13) | `missions2.md:4-6` ; `PROCEDURE.md` Moment A, étapes 2 à 4 | Le brouillon fait écrire la section « Mission 2 » par le chantier lui-même, après le lancement. Le contrôle automatique du moment A ne peut donc pas voir les attributions nouvelles (le chantier s'attribuerait lui-même ses fichiers). J'ai dû les simuler. | La coordination écrit dans les quatre fiches, sur sa branche, la ligne UC, la section « Mission 2 » et les « Fichiers attribués » (motifs de tests précis, pas « tests associés »). Elle ajoute les lignes du registre à l'état `prévu`, puis relance `check-overlaps --chantier <Id>`. |
| A2-G-2 | Dépendance (P-8) | têtes et nombres de commits ci-dessus ; `IMPORTS_FORMATS` et `AUDIT_FORMATS` absents de toutes les branches | Les missions 2 reposent sur du code non intégré : K `scopeContains`, M `boundedFetch` et `CONNECTORS_FORMATS`, branchement N-1. La règle « après la relance 2 éventuelle » (`missions2.md:4-5`) ne nomme pas ces préalables. | Écrire dans chaque mission : « commence après l'intégration de … » (voir l'ordre ci-dessus). |
| A2-G-3 | Contrat non pré-câblé | `src/core/contracts/api/index.ts:7-45` ; `src/backend/modules/registry.ts:21-35` ; précédent : `CONTRACTS.md:274` (pré-câblage de `access` et `providers`) | Les nouveaux modules `sync` (K) et `recordings` (M) ont besoin d'un contrat d'API (`src/core/contracts/api/{sync,recordings}.ts`, absent des fichiers attribués) et d'une inscription dans trois registres de la coordination. | La coordination pré-câble les contrats vides et les modules avant le lancement, puis attribue les fichiers de contrat à K et à M. |
| A2-G-4 | Fonction devenue partagée sans ligne au registre | registre l.168 (XLSX dans UC39.connecteurs) ; l.252 (CH-36 « un seul transport ») ; M `transport.ts:53, 113` ; M `src/core/providers/status.ts` | `boundedFetch` et `scrubSecrets` (M) serviront à M, N et K. `src/core/connectors/xlsx-sheet.ts` (M) servira à L. Le vocabulaire des états « conçu », « testé », « vérifié » (M) servira à K. | Ajouter les lignes `TECH.transport-http` et `TECH.xlsx` (responsable M), avec la règle de `TECH.xml` (l.177) : modifications additives seulement, tests des utilisateurs rejoués au moment C. |
| A2-G-5 | Responsabilité ambiguë, sécurité (bloquant pour l'accord local de N et la réplication de K) | Aucun `deviceId`, `posteId` ou équivalent sur les branches ; identifiant de profil du poste : `backend-app.ts:139-146` ; la sauvegarde copie tous les fichiers (`archive.ts:153`, `:274`) ; l'export et la sauvegarde copient toutes les tables (fiche K, critère « Secrets ») | K (poste dans chaque opération, tables jamais répliquées) et N (accord propre au poste, « table locale ») ont chacun besoin d'un identifiant de poste et d'un stockage propre au poste. Or une table dans la base de l'espace part avec les sauvegardes, les copies restaurées et l'ouverture depuis un lecteur réseau par un autre poste : celui-ci hériterait des accords, ce qui contredit R-29. | Décision de la coordination avant le lancement : identifiant du poste (identifiant du profil, ou nouvel identifiant tenu par COORD) ; mécanisme de déclaration des tables propres au poste dans le contrat des modules (par exemple `localTables`), exclues de la réplication et neutralisées à la restauration et à la copie (ou stockage hors de l'espace) ; tests associés. |
| A2-G-6 | Dépendance EC-44 | `ECARTS.md:54` ; `REP-20260928-0900-K-5` | La revalidation « avec les mêmes services » (K) et le texte de N « écritures par le noyau (dispatcher, services, …) » supposent un contrôle objet par objet. Ce crochet n'est pas pré-câblé. | N écrit seulement par le dispatcher (`ctx.app.call`), donc sous `guardApi`. Pour K, le point est à traiter dans l'ADR de capture (A2-K-1). |

## K — Collaboration (C3, puis C4)

**Verdict : chevauchement à résoudre.** Parties bloquées : capture et réplication des opérations, références créées
hors ligne, promotion. Le reste peut partir après correction.

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2-K-1 | Contrat manquant, responsabilité ambiguë (bloquant) | `missions2.md:14-19` ; `session.ts:97-116` (`record` n'écrit les `changes` que s'ils sont fournis) ; `meetings/service.ts:710` (données limitées à `{attachmentId, fileName}`) ; `types.ts:75-127` (aucun crochet de réplication) ; ADR-0012 « Proposée » (`ARCHITECTURE_DECISIONS.md:142-149`) | Un journal d'opérations « dérivé de l'historique » ne suffit pas à reconstruire les tables des modules. Capturer et appliquer des opérations touche `session.ts` et `types.ts` (fichiers de la coordination) et **tous** les modules. Le brouillon ne liste ni `session.ts` ni `types.ts` et ne dit pas ce qui est répliqué. | Avant le code : compléter l'ADR-0012 et la faire accepter par la coordination. Elle doit fixer le mécanisme (crochet de session, rejeu des appels d'API, ou jeux de modifications SQLite — hypothèse : `createSession` et `applyChangeset` existent dans `node:sqlite` de Node 22.22, pas vérifié dans Electron 44) et le périmètre de C3 (entités du noyau d'abord, ou tous les modules). Le contrat des modules est pré-câblé par la coordination (responsable unique) et implémenté par K. Sinon, limiter C3 aux tables du noyau et l'écrire comme limite. |
| A2-K-2 | Responsabilité ambiguë (K contre le noyau de la coordination) | `core/migrations.ts:97` `UNIQUE (project_id, ref)`, `:59` `code TEXT UNIQUE` ; `items.ts:128-132` (`nextRef`) ; `missions2.md:34-35` | Des créations faites sur deux postes entreront en collision dès le test « modifications croisées ». L'ADR-K4 n'est donc pas « facultative sauf demande » : elle touche `nextRef` et `ref_counters` (coordination). | Décider maintenant : ADR-0013 réalisée dans C3 (changement du noyau par la coordination, ou transfert à K au moment B), ou C3 sans créations concurrentes, avec un test qui montre le refus expliqué. |
| A2-K-3 | Incohérence de périmètre, seconde implémentation possible | `missions2.md:21-22` contre `:34` ; `COLLABORATION.md:167` (C7 = promotion ; « aucune donnée perdue ») et `:165` (C5 = fichiers) | Le brouillon garde la promotion (qui fait partie de C7) mais exclut C7 et C5. Un espace promu arriverait sur les autres postes sans ses documents ni ses pièces jointes. « Envoi de sa copie » risque aussi de créer un nouveau format de copie à côté de l'archive de sauvegarde (UC03). | Déplacer la promotion après C5, ou la garder sans fichiers avec une limite affichée. Dans les deux cas, réutiliser l'archive et le flux de sauvegarde existants (`backup.*`, `stream-zip.ts`) pour la copie initiale. |
| A2-K-4 | Troisième transport HTTP probable | registre l.252 (CH-36) ; M `transport.ts:53` | Le poste appellera le point de synchronisation en HTTP, mais le brouillon ne cite pas le transport commun. | Imposer `boundedFetch` et `scrubSecrets` (M, lecture seule) côté poste. Tout besoin de plus (flux, notifications) passe par une demande. |
| A2-K-5 | Hors des couches, construction | `check-boundaries.mjs:7` (`LAYERS`) et `:38` (`continue`) ; `tsconfig.node.json:7-11` ; `scripts/build.mjs:21-22` | `src/sync-server/**` ne serait ni soumis aux frontières, ni typé, ni construit. Le brouillon ne cite que `electron-builder.yml` et `package.json`. | Placer le point sous la couche backend (par exemple `src/backend/sync-server/**`), qui est typée, contrôlée et peut réutiliser les services. Sinon, la coordination ajoute d'abord la couche et l'entrée de construction. Citer `check-boundaries.mjs`, `tsconfig.node.json`, `build.mjs` et `vitest.config.mts` dans les demandes. |
| A2-K-6 | Sécurité non spécifiée | `missions2.md:19-20` ; `COLLABORATION.md:146-155` (décisions techniques ouvertes) | Seul le jeton du poste dans le coffre est prévu. Manquent : HTTPS en dehors du poste (et refus du HTTP ailleurs qu'en local, comme ADR-M3) ; stockage des identifiants côté point (jamais dans l'espace répliqué ni dans les sauvegardes) ; inscription du premier administrateur et invitations ; limites d'essais et de taille des requêtes ; exposition du protocole seulement (jamais l'API générique ni `shell.*`) ; clé du jeton par espace (`sync/<espace>/…`). | En faire une ADR préalable et des tests : authentification refusée ; jeton absent de l'espace, de la sauvegarde, de l'export et de l'historique ; HTTP refusé hors du poste. |
| A2-K-7 | Taille, critère non tenable | `missions2.md:8`, `:25-26` | C3 et C4 dans une même mission, avec C4 conditionné à « C3 vérifié ». Or « vérifié » exige une intégration par la coordination (`CLAUDE.md`). | Faire de C4 une mission 3, après le moment C de C3. Si besoin, découper C3 : protocole, point et entités du noyau d'un côté ; promotion et écran de l'autre. |
| A2-K-8 | Critères incomplets | `missions2.md:27-29` | Manquent : espace individuel ou non synchronisé strictement inchangé (suite existante sans modification) ; lancement du point comme processus séparé, au moins une fois ; créations concurrentes (A2-K-2) ; `npm run licenses`. | Les ajouter. |
| A2-K-9 | Travail de K non planifié | `REP-20260928-0900-M-2` (« Relance de K suivant l'intégration de M ») ; `REGISTRE_DECISIONS.md:367` (R-31 : capacité de K) | Les précisions de capacités pour M, N et les enregistrements (`src/core/access/**`, K seul, RC-03) ne sont ni dans la mission 2 ni dans une relance nommée. | Les inscrire dans la relance 2 ou la mission 2 de K. |

## L — Formats (FMT-2, puis FMT-3)

**Verdict : chevauchement à résoudre.** Parties bloquées : écriture XLSX et API d'export. ODS, ODP et PPTX, le
contenu actif et la matrice sont libres.

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2-L-1 | Seconde implémentation probable (bloquant) | `missions2.md:52-53` ; `check-boundaries.mjs:66` (le module backend « documents » ne peut pas importer « connectors ») ; `src/core/connectors/xlsx-sheet.ts:65-342` (`encodeXstring`, `columnLetters`, `dateToSerial`, `editSheetXml`, `requestRecalcOnLoad`, `sheetHasFormula`, `minimalWorkbook`) ; `connectors/files.ts:197` (`renderWorkbook`) ; registre l.168 | Le fichier que le brouillon demande de réutiliser (`files.ts`, backend) n'est pas importable depuis le module Documents. Les vraies primitives pures (cellules, styles, formules protégées, classeur minimal) sont dans `src/core/connectors/xlsx-sheet.ts`, que le brouillon ne cite pas. Une « fonction pure de rendu » table → classeur dans `src/core/spreadsheets/**` referait `renderWorkbook`. | Nommer `src/core/connectors/xlsx-sheet.ts` (M) et `src/core/imports/xlsx.ts` (coordination, dernier responsable H) comme réutilisation obligatoire, importables de noyau à noyau. Ajouter la ligne `TECH.xlsx` (A2-G-4). Toute extension (plusieurs feuilles, styles d'en-tête) se demande à M, par ajout seulement. Ou décider au moment B le transfert de `xlsx-sheet.ts` à L, avec l'accord de M. Pour le corpus, réutiliser `tests/fixtures/imports/xlsx-builder.ts`. |
| A2-L-2 | Responsabilité ambiguë | `missions2.md:43-44` ; registre l.119 (UC16.multi-vues : COORD), l.124 (colonnes de vues : COORD) | Aucune méthode d'API n'est nommée pour écrire le fichier, et on ne sait pas qui calcule la table d'une vue (colonnes, valeurs formatées, colonnes de modules). | La coordination construit la table depuis la vue. L fournit le rendu pur et une méthode `documents.*` qui écrit, via `writeFileAtomic`, vers une destination choisie avec `shell.chooseSaveFile`. Ajouter des lignes au registre (rendu et méthode pour L, bouton pour la coordination). L'e2e d'export s'écrit après le branchement du bouton. |
| A2-L-3 | Sécurité | `missions2.md:47` (le contenu actif n'est prévu que pour FMT-3) ; `FORMATS.md:122-123` | Pour les classeurs modèles : macros (`vbaProject.bin`, `.xlsm`), liens externes (`xl/externalLinks/`), DDE, connexions de données, objets OLE, macros ODS. Pour les exports : injection de formules (valeurs qui commencent par `=`, `+`, `-`, `@`). | Ajouter à FMT-2 : détection et confirmation (règle EC-31) ; valeurs toujours écrites typées, jamais comme formule ; tests. |
| A2-L-4 | Interface entre L et N | branche N `src/core/extensions/manifest.ts:56` (suffixes `.docx`, `.dotx`, `.odt`, `.ott` écrits en dur) ; `src/core/formats/matrix.ts:199` (`templateExtensions`) | Les modèles `.xlsx`, `.ods`, `.pptx`, `.odp` seraient refusés dans une extension : même défaut que L-1. | N lit la liste depuis `templateExtensions()` de L, dans sa mission 2. À écrire dans les deux missions. |
| A2-L-5 | Dépendance | `IMPORTS_FORMATS` et `AUDIT_FORMATS` introuvables (`git grep`, toutes branches) ; `CONNECTORS_FORMATS` sur la branche M seulement (`src/core/connectors/formats.ts:15`) ; `ECARTS.md:55` (EC-45, coordination) | Le point 3 de la relance 2 (`missions2.md:48-49`) n'est pas réalisable aujourd'hui. | Le faire après l'intégration de M et la livraison d'EC-45 par la coordination. |
| A2-L-6 | Registre, critères | registre l.119 et lignes UC17 et UC18 (E, clos) | UC-16, UC-17 et UC-18 sont revendiqués sans ligne limitée au rendu. Manquent aussi : une normalisation F3 des classeurs (équivalent d'ADR-L-4), `npm run licenses`, et le rejeu des tests des autres utilisateurs de `xml.ts`, des primitives XLSX et de l'inventaire (dont `connectors-formats.test.ts` de M). | Ajouter des lignes `prévu` bornées et ces critères. |

## M — Fournisseurs (P3, puis P4)

**Verdict : chevauchement à résoudre.** Parties bloquées : stockage de l'audio et branchement dans l'écran de réunion.
Accords, notice, réglages de conservation, contrat de moteur et moteurs simulés sont libres.

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2-M-1 | Responsabilité ambiguë, seconde implémentation possible (bloquant) | `missions2.md:68` ; `meetings/service.ts:658-716` (`addAttachment` : copie dans `files/meetings/<réunion>/`, empreinte sha256, 100 Mo, fichier `.part`, trace) ; registre l.152 (UC30.fiabilite, C), l.227 (CH-11) | « Fichier dans l'espace » n'est pas défini, alors que le rattachement d'un fichier à une réunion existe déjà. La règle de K pour les fichiers ne connaît que `files/documents`, `files/meetings` et `files/imports` (fiche K, ADR-K2). | Décider : stockage propre au module `recordings`, avec réutilisation imposée de `writeFileAtomic`, `sha256` et `portableFileName`, sans recopier la logique des pièces jointes. Demander à K la règle pour `files/recordings/…`. Autre option : pièce jointe par le dispatcher, mais la conservation supprimerait alors des pièces jointes (fonction de la coordination). |
| A2-M-2 | Contrat d'interface manquant (bloquant) | `check-boundaries.mjs:60` (« meetings » ne peut pas importer « recordings ») ; `features/types.ts:63-68` (seulement `sections`, `projectTabs`, `cockpitCards`) ; `MeetingView.tsx:67` | « La coordination les branche » est impossible sans point d'extension : les modules d'interface sont isolés entre eux. | La coordination pré-câble un point d'extension (par exemple `meetingPanels`, rendu par l'écran de réunion) avant le lancement, et met à jour la mention « aucun enregistrement audio » au moment du branchement. |
| A2-M-3 | Seconde implémentation interne | branche M `src/core/providers/assistants.ts:14-34` (assistant « Réunion — actions ») ; registre l.157 (UC33.examen, C) | « Extraction d'actions = propositions » (P4) doublerait l'assistant P5. Deux écrans d'examen sont aussi possibles : l'examen de réunion et l'onglet « Assistants ». | Réutiliser l'assistant `meeting-actions`, avec la transcription en entrée et l'aperçu des données envoyées. Désigner un seul parcours d'examen, avec des propositions rattachées à la réunion. |
| A2-M-4 | Dépendance vers K, précondition de R-31 | `FOURNISSEURS.md:138-139` et `:174` (précondition de P3 : « capacité de conservation au catalogue de K ») ; `REGISTRE_DECISIONS.md:367` | Le brouillon n'en dit rien. Avec la règle par défaut (portée espace, écriture), un membre limité à un projet ne pourra pas enregistrer en mode équipe. | M écrit `resolveAccessTarget` (réunion → projet) dans son module. Les précisions (`recordings.*` : portée du projet ; conservation : administration de l'espace) passent par la coordination vers K. À ajouter aux demandes prévisibles. |
| A2-M-5 | Point ouvert (possible décision du propriétaire) | `archive.ts:153`, `:274` (la sauvegarde contient tous les fichiers) ; R-14 (aucune purge automatique) ; `FOURNISSEURS.md:136` | Après application de la conservation, l'audio reste dans les sauvegardes existantes. « Sauvegarde et export cohérents » est ambigu. L'application automatique activable par le responsable n'est ni incluse ni exclue. | Écrire la règle : exclure l'audio des sauvegardes (crochet de la coordination, décision), ou afficher la limite dans l'aperçu de la conservation. Inclure ou exclure explicitement l'application automatique. |
| A2-M-6 | Sécurité | `src/main/main.ts` (aucun `setPermissionRequestHandler` ; selon la documentation d'Electron, toute demande est alors accordée — non testé ici) ; aucun `child_process` sur les branches | La demande à la coordination doit être « refus par défaut, micro seulement pour l'origine de confiance », pas seulement « autoriser le micro ». Le moteur local lancera un programme externe. | Pour le moteur local : programme choisi explicitement, sans interpréteur de commandes, durée et sortie bornées, jamais lancé automatiquement depuis le `PATH` sans confirmation. Proposer une aide commune (`src/backend/util/`, coordination), que réutiliseront les convertisseurs de L (FMT-4, FMT-5). |
| A2-M-7 | Critères, registre | `missions2.md:80-81` ; registre l.151 (UC30.tenue « sans audio », C) et l.153 (`UC31.transcription` non attribué) | Manquent : aucun fragment de clé dans les messages (comme m7) ; refus d'accord qui n'enregistre rien ; arrêt brutal pendant un enregistrement ; accès en mode équipe ; état « testé sur serveur simulé » justifié par un test (ADR-M2) ; moteur local absent signalé ; `npm run licenses`. | Les ajouter. Déplacer `UC31.transcription` vers M et créer `UC30.enregistrement` (M). |

## N — Extensions à code (X3, partie 1)

**Verdict : chevauchement à résoudre.** Parties bloquées : fichier choisi, plafond et accord propre au poste.
`data.write` (par le dispatcher) et `network.hosts` (après l'intégration de M) sont libres.

| Id | Type | Preuve | Constat | Correction proposée |
|---|---|---|---|---|
| A2-N-1 | Fonction existante (bloquant) | `missions2.md:95-96` ; `src/core/contracts/api/shell.ts:12-14` ; `src/main/shell-handlers.ts:18` ; `src/core/access/catalog.ts:96` | Une « boîte de dialogue du processus principal » existe déjà : `shell.chooseFile`. | Le courtier appelle `shell.chooseFile` par le dispatcher, sans nouveau dialogue ni nouveau canal dans `src/main/**`. Contrôle des liens et des chemins par `src/backend/util/paths.ts` (registre l.181). Aligner la description « Lire ou écrire » du catalogue de N : lecture seule dans cette mission. |
| A2-N-2 | Seconde implémentation probable, CH-35 bis (bloquant) | branche K `src/core/access/delegation.ts:37` (`scopeContains`) ; `decision.ts:36` (`intersectScope`) ; registre l.251 (CH-35) | « Accord propre au poste dans ce plafond » revient à tester qu'une portée en contient une autre, ce que fait déjà `scopeContains`. L'écrit de NOUVEAU-KLMN-5 n'avait pas empêché CH-35. | Imposer `scopeContains` et `intersectScope` (K, lecture seule), après l'intégration de la relance 1 de K. Interdire toute logique d'inclusion dans `src/core/extensions/**`. |
| A2-N-3 | Sécurité, responsabilité ambiguë (bloquant) | branche N `extensions/migrations.ts:75-88` (`extension_grants` sans poste ni compte) ; A2-G-5 | Un accord « propre au poste » stocké dans l'espace voyage avec les sauvegardes, les copies et le lecteur réseau. | Accord indexé par poste et par compte, ignoré sur un autre poste (ou stocké hors de l'espace), selon la décision de la coordination (A2-G-5). Tests : copie restaurée et autre profil sans accord. |
| A2-N-4 | Ambiguïté RC-01 | `missions2.md:92-94` | « Sorties d'IA toujours propositions » : le courtier ne sait pas distinguer une sortie d'IA. | Règle technique à fixer par la coordination avant le code. Exemples : déclaration dans le manifeste, ou écritures en propositions par défaut pour une extension qui a accès au réseau. |
| A2-N-5 | Contrôle objet par objet | `missions2.md:92` ; `ECARTS.md:54` ; branche M `src/core/connectors/policy.ts` (liste de M des opérations sensibles) | Les écritures « par les services » ne passent pas par `guardApi`. La liste minimale des opérations sensibles (RC-04) serait réécrite une deuxième fois. | Écrire seulement par le dispatcher (`items.*`, `proposals.create`). Lire la liste minimale RC-04 d'une source commune (constante du noyau par la coordination, partagée avec M). |
| A2-N-6 | Sécurité réseau | `EXTENSIONS_CODE.md:129` | Manquent : HTTPS seulement ; hôte comparé après normalisation (IDN, port) ; adresses IP, `localhost`, plages privées et 169.254.169.254 refusées sauf déclaration explicite (sinon l'extension peut viser le point de synchronisation ou le réseau local) ; aucun identifiant ambiant ; réponses masquées par `scrubSecrets`. | Les ajouter au contenu et aux tests. |
| A2-N-7 | Critères | `missions2.md:103-104` ; `EXTENSIONS_CODE.md:121-132` | Les lignes du plan §4 qui concernent X3 (écriture, sortie d'IA, mise à jour, réseau, fichiers) ne sont pas exigées. | En faire des extensions malveillantes dans `tests/security/extensions/**`. Ajouter `npm run licenses` et « aucune diffusion avant X4 ». |

## À corriger avant lancement

1. **Fiches** : la coordination écrit « Mission 2 », les fichiers attribués et la ligne UC. Registre : lignes
   `prévu` (dont `UC30.enregistrement` et `UC31.transcription` pour M, lignes d'export pour L, `TECH.xlsx`,
   `TECH.transport-http`). Relancer ensuite le contrôle (A2-G-1, A2-G-4, A2-L-6, A2-M-7).
2. **Intégrations préalables** : relances 1 de K, M, N (avec N-1 et N-4) et L ; EC-45 avant le point 3 de la
   relance 2 de L (A2-G-2, A2-L-5).
3. **Pré-câblage de la coordination** : contrats et modules `sync` et `recordings` (A2-G-3) ; point d'extension de
   l'écran de réunion (A2-M-2) ; identité du poste et tables propres au poste (A2-G-5) ; emplacement ou couche du
   point de synchronisation (A2-K-5) ; gestionnaire de permissions « refus par défaut » (A2-M-6).
4. **K** : ADR-0012 complétée et acceptée, avec le contrat de capture (A2-K-1) ; références hors ligne (A2-K-2) ;
   promotion (A2-K-3) ; transport commun (A2-K-4) ; sécurité du point (A2-K-6) ; C4 en mission 3 (A2-K-7) ; précisions
   de capacités planifiées (A2-K-9).
5. **L** : bon fichier XLSX à réutiliser et responsable unique (A2-L-1) ; API d'export et répartition des rôles avec
   la coordination (A2-L-2) ; contenu actif des classeurs et injection de formules (A2-L-3) ; suffixes lus par N
   (A2-L-4).
6. **M** : stockage de l'audio (A2-M-1) ; réutilisation de l'assistant P5 (A2-M-3) ; cible d'accès et précisions de K
   (A2-M-4) ; conservation face aux sauvegardes, en question au propriétaire si nécessaire (A2-M-5).
7. **N** : `shell.chooseFile` (A2-N-1) ; `scopeContains` (A2-N-2) ; accord local sûr (A2-N-3) ; règle des sorties
   d'IA (A2-N-4) ; écritures par le dispatcher seulement (A2-N-5) ; règles réseau (A2-N-6).

## Mineurs

- **K**
  - Réutiliser `PROVIDER_STATUSES` et la règle de preuve d'ADR-M2 (branche M `src/core/providers/status.ts`) pour les
    états d'hébergement, plutôt qu'un troisième vocabulaire.
  - Terme « synchronisation » déjà employé par les connecteurs (`features/connectors/SyncPanel.tsx`,
    `SyncHistory.tsx`) : préférer « point de synchronisation de l'équipe ».
  - Motif `tests/**/sync*` trop large : préférer `tests/{unit,integration}/sync*.test.ts` et
    `tests/e2e/sync*.spec.ts`.
  - Restaurer une sauvegarde sur place dans un espace synchronisé : limite à écrire.
- **L**
  - FMT-3 conditionnel : mission lourde (deux familles).
  - Toute modification de l'inventaire XLSX, CSV ou ICS doit rester additive (test de cohérence de M).
- **M**
  - Motifs de tests à préciser (`tests/{unit,integration}/recordings*.test.ts`, `tests/e2e/recordings*.spec.ts`,
    `tests/fixtures/recordings/**`).
  - Délai de `boundedFetch` à régler pour les longues transcriptions.
  - La transcription brute n'est pas un compte rendu : son passage au compte rendu se fait par proposition.
- **N**
  - Dans le mode individuel, le propriétaire fixe le plafond et l'accord du poste en une seule étape.
  - L'accord du poste est-il par poste ou par poste et par compte ? R-29 dit « chaque utilisateur … sur son poste ».
- **Statuts contradictoires (P-10)**
  - M-1 à M-4 et N-1 à N-4 restent « en attente d'une réponse » dans les fiches des branches, alors que
    `QUESTIONS.md:46`, `:250` et `:254` les disent « répondue ».
  - L-4 est absente de `QUESTIONS.md`.

## Parties bloquées et parties libres

- **Bloquées** (jusqu'à l'attribution et la correction) :
  - K : capture et réplication, références hors ligne, promotion ;
  - L : écriture XLSX, API d'export ;
  - M : stockage de l'audio, panneau dans l'écran de réunion ;
  - N : fichier choisi, plafond et accord du poste.
- **Libres** :
  - K : ADR, horodatage logique hybride (logique pure), squelette du point sous la couche backend, conception de
    l'authentification, écran de configuration ;
  - L : ODS, ODP et PPTX (lecture, aperçu, génération) dans ses fichiers, contenu actif, matrice ;
  - M : accords, notice, réglages et aperçu de la conservation, contrat de moteur, moteurs simulés ;
  - N : `data.write` par le dispatcher et les propositions, `network.hosts` par `boundedFetch` (après l'intégration
    de M), nouvel accord à chaque mise à jour qui élargit.

## Non vérifié

- Fusion à blanc et `npm run verify` : non exécutés. C'est un moment A et aucun code des missions 2 n'existe encore.
- Fiches A à J : non relues en entier. Leurs branches n'ont aucun commit non intégré ; j'ai utilisé le registre et le
  README. `LIVRAISONS.md` n'a pas été lu en entier.
- Comportement d'Electron sans gestionnaire de permissions : tiré de la documentation, non testé ici.
- Présence de `createSession` dans le Node d'Electron 44 : non vérifiée (seulement Node 22.22).
- Collisions sur les contraintes d'unicité lors d'un rejeu : déduites du schéma, non testées.
