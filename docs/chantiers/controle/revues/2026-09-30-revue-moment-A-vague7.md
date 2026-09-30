# Revue indépendante — moment A de la vague 7 (chantiers O, P, Q, R, S)

Revue faite en lecture seule le 2026-09-30, vers 14:50Z, sur le commit de publication `e9875fa`
(`origin/claude/cool-curie-c6snmd`). Aucun fichier du dépôt n'a été modifié. Aucun commit, aucune poussée, aucun
message à une autre session.

Marques utilisées : **[V]** fait vérifié (commande, fichier ou ligne), **[H]** hypothèse, **[P]** proposition. Rien
n'est marqué « résolu ».

## VERDICT

- **O (Hébergement du point, C6)** : **aucun chevauchement trouvé**. Des conditions non bloquantes s'appliquent :
  NOUVEAU-V7-06, -07 et -15.
- **P (Mise en place de l'équipe, C7 (a) à (c))** : **chevauchement à résoudre**. Le blocage est partiel :
  NOUVEAU-V7-01, -03 et -04.
- **Q (Qualité)** : **aucun chevauchement trouvé**. Condition non bloquante : NOUVEAU-V7-14.
- **R (Noyau)** : **chevauchement à résoudre**. Le blocage est partiel : NOUVEAU-V7-08 (lot R3) et NOUVEAU-V7-09
  (déclarations d'import et matrice du lot R6). Le registre est à compléter avant le lancement (NOUVEAU-V7-11).
- **S (Guide utilisateur)** : **aucun chevauchement trouvé**. Condition sur les statuts : NOUVEAU-V7-13.
- **Verdict global** : **chevauchement à résoudre**. Seules les parties citées plus bas sont bloquées (règle P-4).
  Tout le reste peut être lancé.

## 1. État des branches (après `git fetch --all --prune`) [V]

| Branche | Tête | Commits non intégrés | Fichiers touchés par ces commits (depuis la base commune) |
|---|---|---|---|
| `claude/cool-curie-c6snmd` (coordination) | `e9875fa` | — | — |
| `claude/chantier-g-studio-2` | `b17f472` | 7 | `docs/chantiers/G-studio-2.md`, `src/core/packs/insert.ts`, `tests/unit/packs.test.ts` |
| `claude/chantier-k-collaboration` | `4d05a1a` | 5 | fiche K, `src/backend/modules/sync/{index,service,station}.ts`, `tests/integration/sync-relance-lk3.test.ts`, `tests/integration/sync-station-verrou.test.ts` |
| `claude/chantier-l-formats` | `05c914c` | 2 | fiche L, `tests/fixtures/formats/timing-alloc.ts`, `tests/unit/formats-mission3-relance2.test.ts` |
| `claude/chantier-m-fournisseurs` | `538d1c2` | 6 | fiche M, `src/backend/modules/recordings/service.ts`, `src/core/contracts/api/recordings.ts`, `tests/fixtures/recordings/stt-eval/windows/**`, `tests/integration/recordings.test.ts`, `tests/unit/providers.test.ts` |
| `claude/chantier-n-extensions-code` | `e1a6b21` | 2 | fiche N, `src/backend/modules/extensions/service.ts`, `src/core/contracts/api/extensions.ts`, `src/renderer/features/extensions/{AppliedWrites,CodePanel}.tsx`, `tests/e2e/extensions-applied.spec.ts`, `tests/fixtures/extensions/ui-harness/entry.jsx`, `tests/integration/extensions-writes.test.ts`, `tests/unit/extensions-panel.test.ts` |
| A, B, C, D, E, F, H, I, J, CTRL (`youthful-brown-6f5hvz`), `main` | — | 0 | — |
| O, P, Q, R, S | absentes | — | le chantier est prévu, la branche n'existe pas encore |

- [V] Aucun commit non intégré ne touche un fichier attribué à O, P, Q, R ou S. J'ai comparé chaque liste ci-dessus
  aux sections « Fichiers attribués » des cinq fiches.
- [V] Les chemins nouveaux (`tests/qualite/`, `docs/qualite/`, `docs/guide/`, `deploy/`, `docs/exploitation/`,
  `src/core/hosting/`, `src/backend/point-admin/`, `scripts/bench/`, `scripts/build-point.mjs`,
  `src/core/imports/{vcard,mpx,mspdi}.ts` et les tests nommés dans les fiches) n'existent sur aucune branche. Seuls les
  quatre fichiers vides du pré-câblage P7-1 existent, et seulement sur la coordination.

## 2. Contrôle automatique et vérifications exécutées [V]

- `node scripts/controle/check-overlaps.mjs --chantier O|P|Q|R|S` :
  - chaque commande sort avec le code 0, sans constat bloquant ;
  - nombre de constats « à examiner » : O 4, P 3, Q 42, R 16, S 42 ;
  - informations : R 13.
- `--statique` : code 0, 56 à examiner, 19 informations. Ces chiffres sont ceux du document de la coordination.
- Sans option : code 0, 57 à examiner. Le constat supplémentaire, `SYMBOLE_DOUBLE_ASSEMBLAGE` sur `CATEGORY_LABELS`,
  est hors du périmètre O à S et n'est pas conclu ici.
- `npm run typecheck` : sans erreur.
- `npm run lint:boundaries` : « conformes ».
- `npx vitest run` sur 5 fichiers : 70 tests réussis. Fichiers : `capture-precablage`, `api-guard`, `access`
  (intégration), `capture-declarations`, `access` (unitaire).
- `npm run verify` n'a pas été lancé, comme demandé.

### Conclusions sur les constats « à examiner »

- **`FICHIER_ATTRIBUE_AILLEURS` sur `TECH.precablage-vague7`** (4 constats : 3 pour O, 1 pour P).
  - Il s'agit d'un pré-câblage de la coordination destiné à passer ensuite à O ou à P (« puis O », « puis P »).
  - Aucune double responsabilité tant que O et P sont « prévu ».
  - La ligne est à mettre à jour au lancement : voir NOUVEAU-V7-15.
- **`FICHIER_ATTRIBUE_AILLEURS` pour R, non couverts par CH-40** (10 constats).
  - Fichiers concernés : `src/core/domain/method-validation.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`
    (3 lignes), `src/core/studio/simulation.ts` (2 lignes), `src/renderer/features/studio/ModulesEditor.tsx`,
    `src/renderer/features/projects/PhasesTab.tsx` (2 lignes), `src/core/finance/workload.ts`.
  - Ces fichiers de la coordination sont confiés à R sans être couverts par CH-40.
  - Aucune modification concurrente aujourd'hui : aucune branche non intégrée ne les touche [V].
  - Le registre est incomplet : voir NOUVEAU-V7-11.
- **Informations CH-40 (12) et CH-33 (1) pour R** : ces constats sont reconnus et acceptés, sous réserve de
  NOUVEAU-V7-11.
- **`UC_PARTAGE`** :
  - **UC-42** (K, O, P, Q, S) et **UC-36** (K, P, Q, S) : les lignes du registre sont distinctes (K : C4, C5, C7 (d) et
    (e) ; O : `UC42.hebergements-c6` ; P : `UC42.promotion-c7`). Au niveau de l'interface, il existe pourtant un
    chevauchement réel entre P et K, et un risque entre O et K : voir NOUVEAU-V7-01, -02, -05 et -07.
  - **UC-25 et UC-27** (L, Q, R, S) : chevauchement réel entre R3 et les exports de L et de N (NOUVEAU-V7-08).
  - **UC-06** (L, Q, R, S) : les fonctions sont distinctes (provenance chez L, formats restants chez R), mais la matrice
    et le lecteur MPX posent problème (NOUVEAU-V7-09 et -10).
  - **UC-09** (G, Q, R, S) : couplage de comportement par `method-validation.ts` (NOUVEAU-V7-12).
  - **UC-19 et UC-21** (Q, R, S) : relèvent de CH-40 et NOUVEAU-V7-11.
  - **Autres UC** où Q et S figurent avec un chantier actif : Q et S restent en lecture seule ou ne produisent que de la
    documentation (lignes `QUAL.anomalies`, `DOC.guide-utilisateur`). Aucun chevauchement de fonction (NOUVEAU-V7-16).

## 3. Points à risque demandés

### (a) P double-t-il l'écran du point de K ou ses méthodes ?

- **Fichiers** : non [V]. P n'a que `src/renderer/features/team-setup/**` et ses tests.
- **Méthodes** : non [V]. P appelle des méthodes existantes (`access.*`, `sync.*`, `backup.*`), ce qui est une
  réutilisation légitime.
- **Interface : oui, en partie [V].**
  - `src/renderer/features/access/MembersPage.tsx` (K) contient déjà :
    - l'entrée « Passer en espace d'équipe… » et son dialogue (`EnableTeamDialog`, lignes 38 à 71), qui appelle
      `access.enableTeam({ confirm: true, accountName })` ;
    - les conséquences, écrites en dur (lignes 61 à 69) ;
    - « Créer le compte » (`access.createAccount`).
  - `src/renderer/features/sync/SyncPage.tsx` (K) contient déjà l'adresse du point, le jeton du poste (avec le contrôle
    `token.length < 24`) et l'inscription.
  - Ces écrans sont couverts par les e2e de K : `access.spec.ts:35-43`, `access-consequences.spec.ts:28-36`,
    `sync.spec.ts:26-27`.
- La fiche P dit « conséquences affichées (celles que `access` calcule déjà) ». **Aucune méthode ne calcule ces
  conséquences** [V].
  - `AccessPreview.consequences` concerne un compte (M2R2-K-6).
  - `access.enableTeam` rend un `AccessStatus`.
  - `scripts/check-boundaries.mjs` interdit à `team-setup` d'importer `features/access` ou `features/sync`.
  - P devrait donc réécrire le dialogue et ses textes : ce serait une seconde implémentation, en interface, d'une
    fonction existante (NOUVEAU-V7-01).

### (b) O touche-t-il des fichiers de K ?

- **Non** [V]. Aucun motif de la fiche O ne recouvre `src/backend/sync-server/**`, `src/core/sync/**`,
  `src/backend/modules/sync/**`, `src/core/contracts/api/sync.ts` ou `src/renderer/features/sync/**`.
- L'entrée du point se construit sans modifier K. `src/backend/sync-server/main.ts` ne dépend ni de `__dirname` ni de
  `import.meta` [V], et les tests le construisent déjà par esbuild (`tests/integration/sync.test.ts:23`).
- `scripts/build.mjs` n'est pas un fichier de K : il appartient à la coordination et reste en lecture seule pour O. Or :
  - il ne construit que `main` et `preload` ;
  - il vide `dist/` à la ligne 8 ;
  - `electron-builder.yml` n'inclut aucun point.

  L'entrée empaquetée et l'e2e du « point lancé sur ce poste » dépendent donc d'un pré-câblage de la coordination qui
  n'est pas fait (NOUVEAU-V7-06).
- Les faits et l'état des profils (`HOSTING_PROFILES`, tous `designed`) restent dans le fichier de K
  (`src/backend/modules/sync/service.ts:45-73`) : voir NOUVEAU-V7-07.

### (c) R : fichiers libres ? CH-40 cohérent et suffisant ?

- **Recouvrement textuel avec K, L, M, N ou G** (attributions et relances non intégrées comprises) : aucun [V].
- **Chevauchements fonctionnels** :
  - **R3** : la règle « jamais remplacé » vit dans les services de L et de N ; voir le détail ci-dessous et
    NOUVEAU-V7-08.
  - **R6** : la matrice `docs/formats/MATRICE.md` appartient à L et son test impose qu'elle soit régénérée
    (NOUVEAU-V7-09) ; risque de double lecteur MPX/MSPDI avec la mission 4 de L (NOUVEAU-V7-10).
  - **R2 et R7** : couplage de comportement avec G et M (NOUVEAU-V7-12).
- **R3, trois comportements coexistent aujourd'hui [V]** :
  - **refus `CONFLICT`** d'un fichier existant :
    - `documents/export-view.ts:78` (L) ;
    - `documents/service.ts:858`, `exportTemplateFile` (L) ;
    - `extensions/service.ts:1863` et `:2013` (N) ;
  - **remplacement seulement avec `overwrite: true`**, après une confirmation propre à l'application :
    - `packs/service.ts:177-192` et `LibraryPage.tsx:215-224` (G) ;
    - `studio/packs.ts:41` et `PackDialogs.tsx:30-39` (coordination) ;
  - **remplacement sans marque particulière** : `backup.create`, par un renommage sur la destination
    (`backup/archive.ts:213` et `:319`, coordination).

  Le lot R3 n'a que `src/main/shell-handlers.ts`. La décision R-41 demande un remplacement atomique, tracé, pour tous les
  exports : c'est irréalisable dans ces seuls fichiers. L'hypothèse de l'inventaire (« Les appelants de L, M, N … restent
  inchangés si la règle reste dans le gestionnaire ») est contredite par le code.
- **CH-40 est cohérent pour les 5 fichiers qu'il nomme** : l'outil le reconnaît avant CH-19 et CH-25 [V].
- **CH-40 n'est pas suffisant** (NOUVEAU-V7-11) :
  - il ne couvre ni les lots R2 et R4, ni les fichiers de R3 et de R7 ;
  - il ne couvre pas les fichiers de chantiers clos (C, E, F, H) confiés à R ;
  - la ligne `UC21.mesure-electron-windows` dit « le banc de F reste à F », alors que R4 s'attribue
    `tests/integration/portfolio-perf*.test.ts`, motif qui couvre le banc de F ;
  - l'interdiction faite à la coordination de modifier ces fichiers ne vise que les 5 fichiers listés.

### (d) Q et S

- **Fichiers disjoints** [V] : Q a `tests/qualite/**` et `docs/qualite/**` ; S a `docs/guide/**`. Aucun guide n'existe
  encore [V]. `docs/VERIFICATION_WINDOWS.md` est une recette, pas un guide.
- **Q peut casser `npm run check`** [V].
  - `tsconfig.node.json` inclut `tests`, donc `tests/qualite/**` entre dans le typage, `playwright.config.ts` de Q
    compris. Une erreur de typage casserait `npm run check` pour tout le monde. La fiche Q le prévoit
    (`npm run typecheck` avant chaque poussée).
  - Vitest ne lit que `tests/unit/**`, `tests/unit-web/**` et `tests/integration/**`. Playwright par défaut a
    `testDir: 'tests/e2e'`. Les parcours de Q restent donc hors de `verify`.
  - `run-e2e.mjs` transmet bien `--config`.
- **Captures de S** : `shot()` écrit dans `test-results/screens`, qui est ignoré par git. On compte 125 captures dans 44
  specs [V]. S les recopiera sans modifier les e2e.

### (e) Lignes abandonnées du registre

- **`UC08.tableaux-de-bord` : abandon justifié** [V].
  - C'est un doublon de `UC08.tableau-de-bord` (coordination, vérifié). Les fichiers `src/core/domain/dashboard.ts`
    et `DashboardEditor.tsx` existent, ainsi que `tests/unit/dashboard.test.ts` et l'e2e `dashboard.spec.ts`.
  - EC-13 est fermé.
  - Le reste réel, les droits, reste écrit dans `STATUS.md` (UC-08 « vérifié (Linux), hors droits »).
- **`UC19.dates-jalons-references` : abandon justifié** [V].
  - C'est un doublon de `UC19.jalons-references` : `snapshotMilestones` et `compareMilestones`
    (`src/core/domain/baselines.ts:63` et `:68`), e2e `baselines.spec.ts:31-34`.
  - EC-27 est fermé.
  - Petite incohérence : la ligne abandonnée cite encore `src/backend/modules/core/baselines.ts`, ce qui produit une
    information CH-40 inutile.
- **`UC18.capacite-reference` : abandon justifié** [V].
  - R-12 est confirmée (`REGISTRE_DECISIONS.md:167`). EC-36 et EC-26 sont fermés. `UC18.capacite-appliquee` est
    vérifiée.
  - Le responsable est « — » alors que les deux autres lignes abandonnées gardent COORD : le contrôle émet une
    information `RESPONSABLE_MANQUANT · CH-08`.
  - [H] Reste possible, non consigné : le lien entre une ressource et un compte (E-5).

## 4. Constats

| Id | Type | UC | Chantiers | Branches et commits | Fichiers | Tests | Comportement comparé | Réutilisation ou seconde implémentation | Action proposée |
|---|---|---|---|---|---|---|---|---|---|
| NOUVEAU-V7-01 | fonction en double (interface) ; responsabilité ambiguë | UC-36, UC-42 | P, K | coordination `e9875fa` (fiche P) ; K intégré (aucun commit de K en attente sur ces fichiers) | K : `src/renderer/features/access/MembersPage.tsx` (lignes 38 à 71 ; `AccountsTab`) ; P : `src/renderer/features/team-setup/**` | e2e de K : `access.spec.ts:35-43`, `access-consequences.spec.ts:28-36`, `sync.spec.ts:26-27` | [V] K : passage en équipe confirmé, conséquences en dur, création de compte. [V] P prévoit la même étape (« promotion (`access.*`) », « conséquences affichées (celles que `access` calcule déjà) », « création des comptes »). Aucune API ne fournit ces conséquences, et les frontières interdisent d'importer le composant de K. La fiche P dit « UC-36 (comptes, lecture) » alors qu'elle crée des comptes. | Appeler `access.enableTeam` et `access.createAccount` est une réutilisation légitime. Réécrire le dialogue, ses conséquences et la création de compte serait une **seconde implémentation** en interface. | [P] Décision de la coordination avant que P code cette étape. Soit l'assistant renvoie à « Membres et rôles » de K pour le passage en équipe et les comptes. Soit K, au moment B, place les conséquences dans `src/core/access/**`, que l'interface peut importer, et les deux écrans s'en servent. Libellé distinct de « Passer en espace d'équipe… » : les sélecteurs e2e de K portent sur toute la page et correspondent par sous-chaîne [H]. Corriger « lecture » dans la fiche P. |
| NOUVEAU-V7-02 | responsabilité ambiguë (risque de copie) | UC-42 | P, K | K `4d05a1a` (LK5 : messages de `sync.join` et reprises, non intégrés) | K : `SyncPage.tsx:118-197` ; contrat `src/core/contracts/api/sync.ts:146-197` | K : `tests/integration/sync-replication.test.ts:71` (déjà par l'API : passage en équipe, sauvegarde, point en processus séparé, inscription, second poste qui rejoint, révocation) | [V] L'assistant enchaîne `sync.configure`, `sync.setToken`, `sync.register` et `sync.join`, déjà présentés par l'écran de K (sauf `join`). [V] Dans l'Electron du conteneur, le coffre est indisponible (fiche K, lignes 1315 et 1902) : l'inscription ne peut pas être exercée en e2e. | Réutilisation légitime si P valide par les schémas du contrat (`syncParams`, `min(24)`) et ne recopie aucune règle de l'écran de K. Le test d'intégration par l'API prévu par P **doublerait** celui de K. | [P] P valide avec les schémas du contrat. Sa preuve est un e2e de l'interface, dont la limite du coffre est écrite ; pas de second test du parcours d'API de K. Ses tests d'intégration couvrent seulement ce que P ajoute. |
| NOUVEAU-V7-03 | responsabilité ambiguë (contrat non stabilisé) | UC-42 | P, O, COORD | coordination `e9875fa` (P7-1) | `src/core/contracts/api/hosting.ts` (« aucune méthode ») | — | [V] P dépend de `hosting.*` (étape « point sur ce poste »), mais le contrat est vide et attribué à O, lancé en même temps. R-39 (conséquences consignées) et `CLAUDE.md` demandent d'écrire d'abord les contrats partagés. L'analyse C4-C7 §3.3 point 5 proposait des signatures. [V] Le jeton d'amorçage est rendu une seule fois. Si le point a été démarré depuis l'écran de O, l'assistant de P ne l'a plus, alors qu'il en a besoin pour `sync.issueAccountToken(bootstrapToken)`. | Aucune implémentation aujourd'hui. Risque que O et P conçoivent chacun leur part (démarrage, remise du jeton) de façon incompatible, et que P présente une seconde fois l'écran de démarrage de O. | [P] Avant que P utilise `hosting.*` : un commit « contrat seul » de `hosting.*` (par O dès son lancement, ou par la coordination), revu. Il fixe les signatures, qui reçoit et affiche le jeton d'amorçage, et le renvoi de P vers l'écran de O plutôt qu'un second bouton « Démarrer ». |
| NOUVEAU-V7-04 | responsabilité ambiguë (pré-câblage manquant) | UC-42 | P, COORD | coordination `e9875fa` | `src/renderer/shell/Welcome.tsx` (coordination) ; `src/renderer/features/types.ts:153-166` | — | [V] « Rejoindre une équipe » vise un second poste, souvent sans espace ouvert. Or `FeatureModule` n'a aucun point d'extension sur l'accueil, et `Welcome.tsx` n'importe que `features/backup`. P7-1 n'a rien pré-câblé ici. | — | [P] La coordination pré-câble un emplacement d'accueil (par exemple `welcomeActions`) ou décide où se trouve l'entrée. Sinon, P modifierait un fichier de la coordination (`HORS_ATTRIBUTION`). |
| NOUVEAU-V7-05 | statut contradictoire (à venir) ; responsabilité ambiguë | UC-42 | P, K, COORD | K `4d05a1a` (fiche) | `SyncPage.tsx:292-297` (K) ; `docs/STATUS.md:82` ; fiche K, ADR-K3 point 6 (ligne 699) ; ligne `UC42.promotion-c7` | — | [V] L'écran de K dit « rejoindre un espace et émettre ou révoquer un jeton ne se font que par l'API et les tests » : ce sera faux après P. [V] L'ADR-K3 place la promotion « après C5 », alors que P arrive avant C5 : les fichiers ne seront pas synchronisés. [V] Le titre de la fiche P dit « (a) à (c) », mais la mission ne cite pas la révocation des jetons (C7 (c)), ni le registre non plus. | — | [P] Au moment B de K : texte de l'écran et note dans l'ADR (promotion (a) à (c) confiée à P, limite « fichiers non synchronisés » affichée par P). Préciser dans la fiche P et au registre qui a l'écran « révoquer un jeton ». Corriger `STATUS.md` à l'intégration de P. |
| NOUVEAU-V7-06 | responsabilité ambiguë (pré-câblage de construction) | UC-42 | O, COORD | coordination `e9875fa` | `scripts/build.mjs` (ligne 8 : `rmSync('dist')` ; seulement `main` et `preload`), `electron-builder.yml`, `package.json` ; `src/backend/modules/types.ts` (aucun crochet d'arrêt de l'application pour un module : seulement `onSessionOpen` et `beforeMigrate`) | futur e2e `tests/e2e/hosting*.spec.ts` | [V] Le point n'est construit que dans les tests. L'application empaquetée et l'e2e « point lancé sur ce poste » demandent qu'il soit construit par `build.mjs` (lancé par `test:e2e`) et inclus dans l'installateur. Rien n'arrête le point du poste quand l'application se ferme. | — (fonction nouvelle, aucune implémentation existante [V] : aucun `spawn`, `utilityProcess` ni `ELECTRON_RUN_AS_NODE` dans `src/` sur aucune branche) | [P] La coordination pré-câble (appel de `build-point.mjs` ou construction de `dist/point/main.js` dans `build.mjs`, fichiers d'`electron-builder.yml`, crochet d'arrêt), ou O l'écrit dès le départ dans « Demandes au coordinateur ». Non bloquant pour le reste de O. |
| NOUVEAU-V7-07 | responsabilité ambiguë ; statut contradictoire (à venir) | UC-42 | O, K | K `4d05a1a` | `src/backend/modules/sync/service.ts:45-73` (K) ; `src/backend/sync-server/authority.ts:340-346` (K) ; O : `src/backend/point-admin/**` | — | [V] `HOSTING_PROFILES` reste `designed` dans le fichier de K : il contredira un point du poste « testé » par O. [V] Le « déménagement » de C7 (d) (K, file R-40) recopie le dossier du point, c'est-à-dire le même objet que la sauvegarde et la restauration du point de O. [V] `openPointWorkspace` retire les tables propres au poste, dont `sync_authority_log`. [H] Une restauration de O par ce chemin remettrait donc la numérotation à 0. | Risque de double procédure (copie du dossier du point) entre O et K ; risque d'un troisième moteur ZIP (CH-07 : « aucun troisième »). | [P] Registre : sauvegarde et restauration du dossier du point à O, réutilisées par C7 (d) de K. K met à jour l'état des profils sur la preuve de O (moment B de K). O réutilise `backup.create` ou `stream-zip.ts`, et restaure le dossier tel quel. O déclare ses tables comme propres au poste (sinon l'état « point lancé ici » voyagerait avec l'état envoyé par `sync.join`). |
| NOUVEAU-V7-08 | responsabilité ambiguë ; seconde implémentation possible ; modification concurrente (risque) | UC-25, UC-27, UC-03, UC-38, UC-13 | R (lot R3), L, N, G, M, COORD | L `05c914c` et N `e1a6b21` actifs (ces lignes ne sont pas modifiées par leurs commits en attente) ; G `b17f472` | L : `src/backend/modules/documents/export-view.ts:78`, `src/backend/modules/documents/service.ts:858` ; N : `src/backend/modules/extensions/service.ts:1863` et `:2013` ; G : `src/backend/modules/packs/service.ts:177-192`, `src/renderer/features/packs/LibraryPage.tsx:215-224` ; COORD : `src/backend/modules/studio/packs.ts:41`, `src/renderer/features/studio/PackDialogs.tsx:30-39`, `src/backend/modules/backup/archive.ts:213` et `:319`, `src/backend/util/files.ts:56`, `src/core/contracts/api/shell.ts` ; R3 : `src/main/shell-handlers.ts` seulement | tests de L, N, G et de la sauvegarde touchés par tout changement de règle | [V] Trois comportements différents (voir §3 (c)). « Remplacer si confirmé » existe déjà deux fois (paramètre `overwrite`, G et coordination). La décision R-41 exige un remplacement atomique et tracé pour tous les exports. Le seul gestionnaire de la fenêtre ne peut pas l'obtenir : les services refusent eux-mêmes, et supprimer la cible avant l'écriture ne serait pas atomique. | Un mécanisme au niveau de la fenêtre système serait une **troisième implémentation** à côté d'`overwrite`. Étendre la règle touche les fichiers de L, N (actifs), M et de la coordination. | [P] **Bloquer R3** jusqu'à une décision de la coordination sur : (1) le mécanisme, avec réutilisation du motif `overwrite: true` et une confirmation passée dans le résultat de `shell.chooseSaveFile` (contrat `shell.ts`, coordination) ; (2) la liste des exports concernés ; (3) les moments B de L (vues, modèles) et de N (extensions), avec M si ses fichiers sont concernés ; (4) ce que garde R (aide commune, gestionnaire, tests). Ajouter UC-03 à la ligne UC de la fiche R et du README. |
| NOUVEAU-V7-09 | fichier attribué deux fois (en pratique) ; modification concurrente (risque) ; responsabilité ambiguë | UC-06, UC-23 à UC-28 | R (lot R6), L, COORD | L `05c914c` (mission 4 à venir : FMT-4, FMT-5, FMT-6) | `docs/formats/MATRICE.md` (L : `docs/formats/**`) ; `src/core/imports/formats.ts` ; `src/core/formats/declarations.ts:10,15` | `tests/unit/formats-matrix.test.ts:187-191` (matrice commitée identique à la matrice produite) | [V] La matrice est produite à partir des déclarations, dont `IMPORTS_FORMATS`, et sa limite « UTF-16 refusé » figure aux lignes 347 et 353. Toute modification de `formats.ts` par R6 (ajout de `vcf`, `mpx`, XML de projet ; texte UTF-16) fait échouer `npm run check` sur la branche R si R ne régénère pas le fichier de L. [V] Contradiction : la fiche R6 dit « correction de la matrice pour l'UTF-16 », le §7 du document du moment A la donne à la coordination. | — | [P] **Bloquer, dans R6, la modification des déclarations existantes et la régénération de la matrice** jusqu'à ce qu'on choisisse entre deux voies. Voie 1 : R déclare ses formats dans un fichier nouveau, non branché ; la coordination branche et régénère à l'intégration (règle de `FMT.declarations`) et corrige elle-même la limite UTF-16. Voie 2 : une entrée CH acceptée autorise R à régénérer `MATRICE.md`, L étant prévenu (P-6). Les lecteurs et l'import restent libres. |
| NOUVEAU-V7-10 | fonction en double (risque futur) | UC-06, UC-23 à UC-28 | R (lot R6), L (mission 4) | — (rien n'existe [V] : aucun lecteur vCard, MPX ou MSPDI sur aucune branche) | `src/core/formats/inventory.ts:101` (`mpp`/`mpx` attendus par l'import **et** par le module Documents : aperçu F1, export « XML de projet ») ; R : `src/core/imports/{mpx,mspdi}.ts` | — | [V] Deux modules doivent lire MPX et MSPDI. La part de L dans FMT-6 est annoncée au §4 du document du moment A. | Risque de second lecteur si L écrit son propre aperçu. | [P] Écrire dès maintenant sur la ligne `UC06.formats-restants` : « lecture unique `src/core/imports/{vcard,mpx,mspdi}.ts` (R), réutilisée en lecture seule par L (aperçu) et M (CardDAV) ». Le rappeler au moment B de L. |
| NOUVEAU-V7-11 | responsabilité ambiguë ; statut contradictoire (registre) | UC-06, UC-09, UC-18, UC-19, UC-21 ; transversal | R, COORD, F, E, C, H (clos) | coordination `e9875fa` | 10 constats `FICHIER_ATTRIBUE_AILLEURS` non couverts (voir §2) ; fichiers de la coordination sans ligne : `ProjectHistory.tsx`, `text.ts`, `editing.ts`, `shell-handlers.ts` ; fichiers de chantiers clos : `meetings/similarity.ts`, `meetings/config.ts` (C), `src/core/finance/**` et `finance/service.ts` (E), `portfolio/indicators.ts`, `portfolio/service.ts`, `portfolio/workload.ts` et `tests/integration/portfolio-perf.test.ts` (F), `renderer/features/imports/**` (H) | — | [V] CH-40 annonce « lots R1, R3, R5, R6, R7 » et « R modifie seulement ces fichiers », mais n'en liste que 5 (ni R2 ni R4). L'interdiction faite à la coordination ne vaut que pour ces 5 fichiers. La ligne 216 dit « le banc de F reste à F », alors que la fiche R4 s'attribue `portfolio-perf*.test.ts`. Le motif `src/core/finance/**` englobe `workload.ts` (CH-08, CH-33, `UC18.capacite-unite`). | — | [P] Avant la livraison du lancement de R : compléter CH-40, ou ouvrir CH-41, avec tous les fichiers de la fiche R par lot, R2 et R4 compris, et l'engagement de la coordination de ne pas les modifier pendant que R est actif. Pour le banc de F : R4 crée seulement des fichiers nouveaux, ou le fichier est transféré. Restreindre R5 aux fichiers du budget. Mettre UC-18 dans la ligne UC de R. Rejouer le contrôle pour qu'il ne reste aucun « à examiner » sur R. |
| NOUVEAU-V7-12 | modification concurrente (comportement, type CH-03) | UC-09, UC-13, UC-39 ; transversal | R (R2, R7), G, M, N | G `b17f472` (`39d8861` modifie `src/core/packs/insert.ts`) | G : `src/core/packs/format.ts:39`, `src/core/packs/insert.ts:12` (`validateMethodDefinition`), `src/renderer/features/packs/LibraryPage.tsx:11` (`uniqueKey`) ; M : `src/core/connectors/spreadsheet.ts:44` (`normalizeLabel`), `src/backend/modules/connectors/files.ts:14` (`slugify`) ; N : `src/backend/modules/extensions/service.ts:66` (`slugify`) | `tests/unit/packs*.test.ts`, `tests/integration/packs*.test.ts`, `connectors*`, `imports*` | [V] R2 (`text.ts`, `editing.ts`) et R7 (`method-validation.ts`) sont lus par du code actif de G, M et N. Un changement de règle modifierait leur comportement sans conflit textuel. | Réutilisation légitime aujourd'hui ; le risque vient d'un changement de sémantique. | [P] R2 procède par ajouts seulement : sémantique de `normalizeLabel`, `slugify` et `uniqueKey` inchangée, prouvée par des tests d'équivalence. R7 n'ajoute de règle qu'après l'ADR et le contrat, G consulté (sa fiche, point 6 : validation de chaque élément par `validateMethodDefinition`). La revue du moment C de R rejoue les tests de G, M et N. |
| NOUVEAU-V7-13 | statut contradictoire | UC-10, UC-15, UC-19, UC-30, UC-31, UC-42 ; parcours 3 et 5 | S, COORD | coordination `e9875fa` (`STATUS.md` inchangé depuis `561a63e`) | `docs/STATUS.md` (par exemple ligne 82 : « lots C1 à C7, non commencés », alors que C3 est intégré au registre) | — | [V] S prend les états dans `STATUS.md`. Les 16 incohérences de l'inventaire (§4) sont listées au §7 du document du moment A « à faire », et ne sont pas encore corrigées. | — | [P] La coordination applique les corrections du §7 avant que S rédige les chapitres concernés. S signale toute contradiction par une demande au coordinateur, sans trancher. |
| NOUVEAU-V7-14 | statut contradictoire (risque, P-10) | transversal | Q, COORD | — | `docs/qualite/ANOMALIES.md` (futur) ; `docs/coordination/ECARTS.md`, registre | — | [H] Un quatrième registre, avec « responsable selon le registre » et une gravité, pourrait contredire `ECARTS.md` et le registre. | — | [P] `ANOMALIES.md` décrit et prouve, mais ne tient ni l'état de correction ni l'attribution. La coordination recopie chaque anomalie retenue dans `ECARTS.md` et `LIVRAISONS.md`. |
| NOUVEAU-V7-15 | statut contradictoire (registre) | UC-42 | COORD, O, P | coordination `e9875fa` | ligne `TECH.precablage-vague7` (« en développement ») ; `src/backend/modules/hosting/index.ts` | `capture-declarations`, `access` : réussis [V] | [V] Le pré-câblage est dans l'assemblage (`e9875fa`) : l'état « en développement » est inexact. À l'état « actif », O et P hériteraient de fichiers que COORD revendique encore. | — | [P] Au lancement : ligne passée à « intégré » (`e9875fa`), fichiers cédés à O et à P. [P] O déclare `uncapturedMethods` et ses tables propres au poste dans son `index.ts`. |
| NOUVEAU-V7-16 | responsabilité ambiguë (bruit du contrôle) | UC-01 à UC-42 | Q, S (et les chantiers actifs cités) | — | registre (`QUAL.anomalies`, `DOC.guide-utilisateur`, UC « transversal ») | `check-overlaps` : 42 « à examiner » par passage | [V] Ces signes sont légitimes (lecture seule, documentation) mais masquent les vrais signes du contrôle. | — | [P] Une entrée CH « acceptée » limitée à `UC_PARTAGE` pour Q et S, ou une option de l'outil. |

## 5. Réutilisation, seconde implémentation, partage accepté

- **Réutilisation légitime** :
  - P appelle `access.enableTeam`, `access.createAccount`, `sync.*` et `backup.create`.
  - O construit l'entrée `sync-server/main.ts` et lit `sync.profiles`.
  - R6 fournit `vcard.ts` à M (CardDAV) et, par proposition, MPX et MSPDI à L.
  - G et M lisent `method-validation.ts` et `text.ts`.
- **Seconde implémentation, prévue ou possible** :
  - dialogue de passage en équipe et création de compte (P contre K, NOUVEAU-V7-01) ;
  - troisième mécanisme de remplacement d'un export (R3 contre `overwrite`, NOUVEAU-V7-08) ;
  - double lecteur MPX (R contre L, NOUVEAU-V7-10) ;
  - double procédure de copie du dossier du point (O contre K, NOUVEAU-V7-07) ;
  - test d'intégration d'API redondant (P contre K, NOUVEAU-V7-02).
- **Partage accepté au registre** : CH-40 (R et COORD), incomplet (NOUVEAU-V7-11) ; CH-33 et CH-08, sans changement.

## 6. Statuts contrôlés [V]

- **Chantiers O à S** : « prévu » au registre et au README (branche « à créer »). Aucune livraison de lancement dans
  `LIVRAISONS.md`, aucune branche distante. C'est cohérent.
- **`ECARTS.md`** : la colonne « Responsable » d'EC-14, EC-19, EC-45, EC-51 et EC-55 désigne bien R (lots R1, R4, R6,
  R3, R5), comme le registre. EC-19 ajoute « propriétaire (mesure sous Windows) ». EC-45 ajoute « `.mpp`, `.odb`,
  `.accdb` : non attribués ».
- **`QUESTIONS.md`** : aucune question ouverte ne vise O à S.
- **`STATUS.md`** : pas de mise à jour pour la vague 7, et les incohérences connues restent (NOUVEAU-V7-13).
- **Registre** :
  - `TECH.precablage-vague7` est « en développement » alors que le pré-câblage est intégré (NOUVEAU-V7-15) ;
  - la ligne abandonnée `UC19.dates-jalons-references` cite encore un fichier ;
  - la ligne `UC18.capacite-reference` n'a pas de responsable ;
  - l'en-tête dit encore « `UC31.transcription` non attribué » (incohérence n° 14, connue).
- **README** : la ligne R ne cite ni UC-03 (R3) ni UC-18 (R5).

## 7. Parties bloquées et parties libres

**Parties bloquées** (P-4 : ni attribuées ni codées avant résolution) :

- **P** :
  - l'étape « passage en équipe » de l'assistant « Passer en équipe », c'est-à-dire la présentation de
    `access.enableTeam`, de ses conséquences et de `access.createAccount` (NOUVEAU-V7-01) ;
  - toute étape qui utilise `hosting.*` (démarrage du point du poste, remise du jeton d'amorçage), jusqu'au commit du
    contrat `hosting.*` revu (NOUVEAU-V7-03) ;
  - l'entrée « Rejoindre une équipe » sur l'accueil sans espace ouvert (`src/renderer/shell/Welcome.tsx`), jusqu'au
    pré-câblage (NOUVEAU-V7-04).
- **R** :
  - le lot R3 entier (`src/main/shell-handlers.ts`, `tests/e2e/save-dialog*.spec.ts`, `tests/unit/save-dialog*.test.ts`)
    (NOUVEAU-V7-08) ;
  - dans le lot R6, la modification des déclarations existantes de `src/core/imports/formats.ts` (limite UTF-16 comprise)
    et toute régénération de `docs/formats/MATRICE.md` (NOUVEAU-V7-09).

**Parties libres** :

- **O** : tout ce qui est attribué. Conditions : demandes de construction et d'arrêt (NOUVEAU-V7-06), réutilisation
  d'un moteur de sauvegarde existant, tables propres au poste (NOUVEAU-V7-07), mise à jour du registre au lancement
  (NOUVEAU-V7-15).
- **P** :
  - le squelette de l'assistant ;
  - le composant « Rejoindre » (`sync.join`, dossier nouveau ou vide) dans une section ;
  - l'émission des jetons de compte (`sync.issueAccountToken`, aucune interface n'existe [V]) ;
  - la configuration, le jeton et l'inscription, validés par les schémas du contrat (NOUVEAU-V7-02) ;
  - les e2e de l'interface.
- **Q** : tout ce qui est attribué (condition : NOUVEAU-V7-14).
- **R** :
  - R1 ;
  - R2, par ajouts seulement (NOUVEAU-V7-12) ;
  - R4, avec des fichiers de banc nouveaux (NOUVEAU-V7-11) ;
  - R5, restreint au budget ;
  - R6 : lecteurs `vcard.ts`, `mpx.ts` et `mspdi.ts`, service d'import, interface d'import, tests nouveaux, déclarations
    placées dans un fichier nouveau non branché ;
  - R7 : ADR seulement, le code restant subordonné à la revue et au contrat (déjà prévu).

  Ces parties ne démarrent qu'après la mise à jour de CH-40 (NOUVEAU-V7-11).
- **S** : tout ce qui est attribué. Les chapitres des UC dont le statut est contradictoire attendent les corrections du
  §7 (NOUVEAU-V7-13).

## 8. Non vérifié

- `npm run verify` (vitest complet et e2e) : non lancé, sur consigne (d'autres relecteurs tournent). Seuls ont été
  exécutés `typecheck`, `lint:boundaries`, 5 fichiers vitest et `check-overlaps`.
- Collision réelle des sélecteurs e2e de K (`getByRole` par sous-chaîne) avec un futur libellé de P : c'est une
  hypothèse, rien n'existe à tester.
- Empaquetage du point (`ELECTRON_RUN_AS_NODE` ou `utilityProcess`, archive `asar`, `node:sqlite` sous Windows),
  construction d'une image de conteneur, licences d'une enveloppe de service Windows (WinSW, NSSM) : non essayés.
- Épinglage d'un certificat autosigné (contrat de K à venir) et effet de `NODE_EXTRA_CA_CERTS` : non vérifiés.
- Comportement de `restoreWithoutStationData` et d'`openPointWorkspace` sur une copie complète du dossier du point :
  lu en partie seulement (`authority.ts:340-346`), non exécuté.
- Contenu futur des missions de moment B (K, L, M, N, G) : non livré ; seules les intentions du document du moment A
  (§4) ont été lues.
- Fiches K, L, M, N et G : lues sur leurs branches pour les sections « Fichiers attribués » et « Demandes au
  coordinateur », et par recherche de mots-clés (EC-51, normalisation, vCard, MPX, hébergement, promotion). Les journaux
  complets (plus de 2 000 lignes pour K) n'ont pas été lus en entier. Les fiches closes (A à J) n'ont été lues que
  par le registre et le README.
- Windows : rien n'est vérifiable ici.
