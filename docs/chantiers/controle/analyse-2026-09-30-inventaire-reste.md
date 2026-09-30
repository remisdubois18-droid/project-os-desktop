# Inventaire vérifié du travail restant, hors collaboration multi-postes C4 à C7

Rédigé le 2026-09-30, en lecture seule. Base : coordination `d8ea387` (2026-09-30 14:03Z, décision R-39), après
`git fetch --all --prune`. Commits non intégrés : G `b17f472` (+7), K `4d05a1a` (+5), L `05c914c` (+2),
M `538d1c2` (+6), N `e1a6b21` (+2) ; A à J et CTRL : 0.
Légende : [V] vérifié (fichier, ligne, commande), [H] hypothèse, [P] proposition. Aucun `npm run verify` n'a été lancé.

## 1. Lignes du registre « non attribué » ou « prévu »

Registre : `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`. 7 lignes, dont 3 doublons périmés.

**1.1 `UC08.tableaux-de-bord`** (ligne 98, non attribuée, « écart EC-13 »)
- [V] Doublon périmé : EC-13 est fermé depuis le 2026-09-27 et la ligne 123 `UC08.tableau-de-bord` (COORD, vérifiée) le
  couvre (`src/core/domain/dashboard.ts`, `src/renderer/features/studio/DashboardEditor.tsx`, e2e `dashboard.spec.ts`).
- Reste réel, d'après les limites d'EC-13 et le critère d'UC-08 « respecte visibilité, lecture et modification » :
  [V] le filtrage selon les droits ne couvre que `projects.list`, `history.list` et `portfolio.targets`
  (`src/backend/modules/access/service.ts:428-460`) ; `items.list` est contrôlé par projet ou par type
  (`src/core/access/catalog.ts:156`) ; aucune visibilité par champ. [H] Aucun besoin de visibilité par champ ni de
  tableau de bord par utilisateur n'a été exprimé.
- [P] La coordination retire la ligne ; si le besoin est confirmé, elle ouvre `UC08.visibilite-droits`, confiée à K.
  Taille : petit (registre), gros (visibilité par champ). Faisable sans Windows.

**1.2 `UC09.roles`** (ligne 102, non attribuée, « avec UC-36 (R-03) »)
- Besoin : UC-09 « composer … jalons et rôles » ; `docs/conception/COLLABORATION.md` l. 97 : « les rôles déclarés par une
  méthode (UC-09) peuvent être associés à des rôles de l'espace ». Ni écart ni décision R dédiés.
- Existant [V] : rôles d'espace de K, dont le préréglage « valideur » avec `phases.decide` (`src/core/access/presets.ts:46`) ;
  aucun rôle déclaré par une méthode. **Collision de nom** : `RolesSchema` (`src/core/contracts/method.ts:244`) désigne
  déjà les rôles de *champs* (`start`, `due`…).
- Reste [P] : (1) ADR courte sur le sens d'un « rôle de phase » [H : non décidé] ; (2) contrat écrit par la coordination
  d'abord (nom distinct, par exemple `projectRoles`), référencé depuis une phase, un livrable ou un jalon ; (3) Studio :
  édition et règle de simulation « rôle jamais attribué » ; (4) projet : attribution personne ou compte ↔ rôle, affichage
  dans « Phases et jalons » ; (5) en option, association à un rôle d'espace, par K.
- Fichiers : `src/core/contracts/method.ts`, `src/core/domain/method-validation.ts`, `src/core/studio/simulation.ts`,
  `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/backend/modules/core/phases.ts` (et une migration du noyau),
  `src/renderer/features/projects/PhasesTab.tsx`. Dépendances : contrat de la coordination ; K pour les droits.
  Taille : gros. Faisable sans Windows.

**1.3 `UC18.capacite-reference`** (ligne 130, non attribuée ; demandes F-4 et E-8, R-12, CH-08)
- [V] Question tranchée : R-12 est confirmée, les deux capacités coexistent (`REGISTRE_DECISIONS.md` l. 167) ; EC-26 et
  EC-36 fermés, CH-08 accepté.
- Reste [H] : lien entre une ressource et un compte (E-5, A5). Une ressource est aujourd'hui un « nom libre » (limite de
  la ligne UC-18 de `STATUS.md`) ; aucun écart ne le consigne.
- [P] Passer la ligne à « abandonné (tranché par R-12) » ; ouvrir un écart seulement si ce lien est demandé. Taille : petit.

**1.4 `UC21.trace-amont`** (COORD, prévue depuis le 2026-09-27 ; EC-14, demande F-6)
- [V] Rien d'implémenté : `includeIncomingLinks` n'existe ni dans l'assemblage ni dans les 5 branches actives ;
  `src/backend/modules/core/links.ts:103,125` ne trace que dans le projet aval, avec `toProjectId`.
- Reste : liens entrants en lecture seule dans l'historique du projet amont, sans stockage en double. EC-14 dit « si le
  besoin est confirmé » ; [P] le faire, puisque R-39 demande de tout continuer.
- Fichiers : `src/core/contracts/api/core.ts` (paramètre additif de `history.list`, écrit par la coordination),
  `src/backend/modules/core/history.ts`, `src/renderer/features/projects/ProjectHistory.tsx`, tests nouveaux.
  [H] Le filtre de K sur `history.list` (par `e.projectId`) devrait masquer un lien d'un projet non lisible : à tester.
  Taille : petit. Faisable sans Windows.

**1.5 `TECH.normalisation-texte`** (ligne 182, non attribuée ; CH-12)
- [V] `src/core/domain/text.ts` contient `slugify` et `normalizeLabel`. Il reste 6 copies de `normalize('NFD')` : chez L,
  `src/backend/modules/documents/service.ts:187` et `src/core/documents/sources.ts:100` ; tenues par la coordination,
  `src/core/meetings/similarity.ts:23`, `src/core/portfolio/workload.ts:31`, `src/backend/modules/portfolio/service.ts:60`,
  `src/core/studio/editing.ts:39`. Mêmes copies sur K, L, M, N et G.
- Les règles diffèrent (espaces réduits ou non, majuscules, découpage en mots) : fonction commune paramétrée et tests
  d'équivalence. Les 2 copies de L passent par un moment B ou restent en dette acceptée. Taille : petit. Sans Windows : oui.

**1.6 `UC19.dates-jalons-references`** (ligne 210, prévue)
- [V] Doublon périmé : EC-27 est fermé et la ligne 168 `UC19.jalons-references` est vérifiée. [P] Retirer la ligne.
- Travail voisin non inscrit [V] : `STATUS.md`, ligne UC-19, dit « pas de coût consolidé tant que le module finance n'est
  pas intégré ». E est intégré depuis le 2026-09-26, mais aucun coût n'apparaît dans `src/core/domain/baselines.ts`,
  `src/backend/modules/core/baselines.ts` ni `BaselinesTab.tsx` (recherche vide).
- [P] Ouvrir l'écart « coût dans les références » : crochet de module pré-câblé par la coordination (instantané du budget
  prévu, engagé et réalisé), rempli dans `src/backend/modules/finance/**` (E clos, fichiers tenus par la coordination).
  Taille : moyen. Faisable sans Windows.

**1.7 `UC21.mesure-electron-windows`** (ligne 211, prévue, « banc à écrire »)
- [V] En partie périmé : EC-19 consigne une mesure du 2026-09-27 dans le moteur d'Electron (`ELECTRON_RUN_AS_NODE`) :
  229 ms pour 12 000 objets, 537 ms pour 30 000, au-dessus du seuil de 200 ms (F-11). Banc :
  `tests/integration/portfolio-perf.test.ts` (`PORTFOLIO_BENCH=1`). Aucune étape de mesure dans
  `docs/VERIFICATION_WINDOWS.md` ni dans `scripts/windows/verifier-windows.ps1`.
- Reste : (a) ajouter la mesure à la recette Windows (document de la coordination) ; (b) optimiser en commençant par les
  indicateurs (`src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`). F-11 conditionne (b) à un
  espace réel ; [P] la faire quand même sur les jeux générés. Taille : moyen. Sans Windows : (b) oui ; (a) non (propriétaire).

## 2. Écarts ouverts : coordination responsable, ou non attribués

Fermés exclus. Hors périmètre : propriétaire (EC-02, EC-12, EC-18) et collaboration (EC-17, EC-34, EC-52, EC-54).

- **EC-01, part de la coordination** : nouvel installateur après la finalisation des chantiers (R-37). `npm run dist:win`
  passe dans le Cloud (wine) ; non délégable (version tenue par la coordination, CH-13). Exécution sous Windows
  impossible ici : le poste professionnel refuse une application non signée, il faut le PC personnel. Taille : petit.
- **EC-04, décision D3-10** (audio entré comme pièce jointe ou document → enregistrement). [V] Jamais écrite : aucune
  trace hors du moment A (P3-9) et de la fiche de M. La coordination décide (petit), puis M code, avec la pièce jointe
  du module Réunions (coordination) et [H] le module Documents (L) si un document est concerné. Sans Windows : oui.
- **EC-14** : voir 1.4. **EC-19** : voir 1.7.
- **EC-23, non attribué (« à décider plus tard »)** : continuité des versions d'un modèle publié qui change d'association
  (D-Q14 ; la copie est le choix provisoire). La coordination décide, puis L code (`src/backend/modules/documents/**`).
  Taille : moyen. Sans Windows : oui.
- **EC-44** — [V] réalisé mais non fermé. `session.runServiceOperation` et `checkServiceWrite`
  (`src/backend/workspace/session.ts:251-270`) servent à l'import, aux connecteurs, à l'assistant et au courtier de N
  (`broker.ts:521`). La revue de levée est faite (`revues/2026-09-29-precablage-P3-1-P3-2-levee.md`, réserves LP31-1,
  LP31-2, LP31-8), mais l'écart dit encore « vérification de levée à faire ». Reste : contrôler les réserves, fermer. Petit.
- **EC-45, reste reporté dans EC-05 (import de projets, coordination)** — [V] `.vcf`, `.mpp`/`.mpx`, `.odb`,
  `.accdb`/`.mdb` sont « à faire » (`docs/formats/MATRICE.md` l. 76, 77, 90, 102) ; `src/core/imports/formats.ts` ne
  déclare que CSV et XLSX.
  - [H] `.vcf`, `.mpx` et le XML de projet se lisent nativement (petit à moyen). `.mpp`, `.odb` et `.accdb` exigent un
    convertisseur facultatif avec revue de licence (bibliothèques connues sous LGPL ou GPL), sinon une limite écrite : gros.
  - Fichiers : `src/core/imports/**` (ajouts seulement : M réutilise `convert.ts` et `plan.ts`, CH-26 et CH-31),
    `src/backend/modules/imports/service.ts`, `src/renderer/features/imports/**`. Sans Windows : oui.
- **EC-46** — [V] état périmé (« aucun identifiant de poste ») : le nœud du poste est gardé dans le coffre
  (`src/backend/modules/sync/service.ts:334`), et des tables propres au poste sont déclarées pour access, core, recordings
  et sync. Reste : accords des extensions propres au poste (module Extensions sans déclaration `replication` ; point 5
  de N, « en attente »). Taille : moyen, pour N.
- **EC-47** — [V] réalisé mais non fermé : `src/core/contracts/sensitive-operations.ts` est lu par
  `src/core/connectors/policy.ts` et `src/core/extensions/sensitive.ts` ; au registre, `TECH.operations-sensibles` est
  intégré et CH-39 résolu. Reste : fermer. Petit.
- **EC-51** — [V] ouvert : `shell.chooseSaveFile` appelle `dialog.showSaveDialog` sans autre traitement
  (`src/main/shell-handlers.ts:27-31`), puis les services refusent avec `CONFLICT`.
  - Décision d'abord : dialogue qui annonce « jamais remplacé » et redemande un nom, ou remplacement explicite et tracé.
  - Fichiers : `shell-handlers.ts`, plus `src/core/contracts/api/shell.ts` selon l'option. Les appelants de L, M, N et
    de la sauvegarde restent inchangés si la règle reste dans le gestionnaire.
  - [H] La boîte de Windows demande de toute façon « remplacer ? ». Petit ; comportement sous Windows : recette.

## 3. Suites prévues des chantiers actifs, au-delà des relances en cours

Poussées, non intégrées [V] : G, LG5 `39d8861` (puis clôture R-38 écrite par la coordination) ; K, ADR-K8 révision 3
`f678c97` ; L, suites de la relance 4 `bdc5e68` ; M, trousse TW4, ADR-K8 partie M et EC-54 (`03472bf`, `538d1c2`) ;
N, relance 4 de la mission 3 `e1a6b21` (EC-53 se ferme à son intégration).

- **L** (`UC23.formats-suites` et `UC40.fournisseurs-documents` « en développement »), tout faisable sans Windows :
  - FMT-4 (PDF, aperçu fidèle) et FMT-5 (`.doc`, `.xls`, `.ppt`…) par convertisseur : ADR-L3-2 en conception seulement ;
    `.rtf` (FMT-5) et `.xml` Word 2003 (FMT-6).
  - Part de L dans FMT-6 : `.odg`/`.fodg`, `.odf`, `.msg`/`.eml`, aperçu et export XML de `.mpp`/`.mpx`, `.vsdx`, `.one`, `.pub`.
  - Aperçu fidèle (texte seul aujourd'hui, F1) ; reste d'EC-49 (parties binaires comptées dans le budget de nœuds) ;
    code d'EC-23 après la décision.
  - [V] Le conteneur n'a que `libreoffice-core` (ni Writer, ni Calc, ni Impress) : conversions réelles non vérifiables
    ici, preuves par convertisseur simulé [H].
- **M** :
  - Moteur de transcription locale (`UC31.moteur-local`) : trousse remise, mesure et choix par le propriétaire (R-34),
    puis intégration dans l'installateur. Bloqué côté propriétaire ; Windows nécessaire.
  - 10 connecteurs « conçus » (`src/core/connectors/catalog.ts:68-77`) : CalDAV (avec l'import `.ics`), IMAP/SMTP,
    CardDAV, LDAP, Graph, Google, Jira, Trello, GitHub/GitLab, Confluence/Notion.
  - Assistants « Projet » et « Administration » : prévus par `FOURNISSEURS.md` l. 166, alors que le seul assistant
    présent est « Réunion — actions » (`src/core/providers/assistants.ts:27`).
  - M2R2-M-5 (`providers.run` sans garde), m6 (listes de modèles : première page seulement), M2-M-9 (secrets WebDAV à
    ressaisir) ; code d'EC-54 après revue et de D3-10 après décision. Sans Windows : oui, sauf le moteur local.
- **N** : point 5, accord propre au poste (EC-46 ; [H] débloqué depuis que K a intégré l'inscription d'un poste) ;
  X4 (plan de vérification de sécurité exécuté en entier, puis revue indépendante d'ensemble avant toute diffusion) ;
  activation sous Windows et macOS (RC-02, Windows nécessaire) ; transport des packs d'éléments par extension (moment B
  avec G ; [V] `CONTRIBUTION_FILES` n'accepte que `method` et `template`, `src/core/extensions/manifest.ts:58`).
- **G** : après la clôture R-38, seulement des questions ouvertes : retirer une version de pack par l'interface ; faire
  d'un type d'objet entier un élément de pack (hors périmètre demandé) ; rejouer un pack importé par la synchronisation
  (M2-G-12, collaboration) ; apporter un pack par extension (avec N).
- **K** (UC-36, hors collaboration) : [V] M2R2-K-6 et M2R7-K-1 sont faits et intégrés (`consequences`,
  `src/core/contracts/api/access.ts:156` ; `src/backend/sync-server/server.ts:97`). Restent R2-K-3 (formes de chemin
  Windows, Windows nécessaire) et, si le besoin est confirmé, la visibilité par champ (voir 1.1).

## 4. Incohérences de statut, avec preuve

1. **`STATUS.md` l. 70, UC-30** : « capture du micro et panneau de réunion : plus tard », « enregistrement audio absent
   (lot P3 … non commencé) », état « audio importé (sans capture) ». [V] Contredit par `MeetingRecordingPanel.tsx:114`
   (`getUserMedia`), l'e2e `recordings.spec.ts:148` (« capture du micro depuis l'écran de la réunion (source audio
   simulée) ») et la ligne `UC30.capture-micro` du registre, « intégré ».
2. **`STATUS.md` l. 71, UC-31** : « rien d'implémenté » dans la même ligne qu'« Intégré le 2026-09-28 ».
3. **`STATUS.md` l. 55, UC-15** : « Reste : tableaux de bord configurables (UC-08) », alors qu'EC-13 est fermé (voir 1.1).
4. **`STATUS.md` l. 13, T2** : « hors jalons, faute de type jalon fourni », alors qu'UC-15 dit « prochain jalon issu des phases ».
5. **`STATUS.md` l. 59, UC-19** : la cause « tant que … E n'est pas intégré » est périmée ; le manque est réel (voir 1.6).
6. **`STATUS.md` l. 50 (UC-10) et `ECARTS.md` EC-37** : « contenu … à valider (R-28) », alors que R-28 est confirmée
   (`REGISTRE_DECISIONS.md` l. 289).
7. **`STATUS.md` l. 90 et 92, parcours de recette** : « transcription et assistance IA à venir », « 5. Extension : Non
   commencé », alors qu'UC-31 et UC-41 sont intégrés et qu'UC-38 est vérifié en e2e.
8. **`STATUS.md` l. 11, T1** : « 722 tests, 48 e2e » ; les dernières vérifications des branches L et N donnent 1 870 à
   1 873 tests et 74 à 76 e2e (fiches, `verify` du 2026-09-30, non rejoué ici).
9. **`DELIVERY_PLAN.md` l. 61** : « 0.6.0 aujourd'hui », alors que `package.json` est à `0.7.0`.
10. **`ECARTS.md` EC-08** : « UC-40, UC-41 : non commencés », alors qu'ils sont intégrés depuis `e716b89`.
11. **`ECARTS.md` EC-03 et EC-34** : M2R2-K-6 et M2R7-K-1 encore listés parmi les restes, alors qu'ils sont faits (voir 3, K).
12. **`ECARTS.md` EC-04** : « Restent : capture du micro ; panneau … » contredit la suite de la cellule, qui les dit
    intégrés. **EC-39** : « restent : relance 1 », alors que les relances 3 à 5 sont intégrées.
13. **EC-44, EC-46, EC-47** : états périmés (voir 2).
14. **Registre** : doublons (lignes 98 et 123, lignes 210 et 168) ; ligne 130 tranchée par R-12 ; ligne 211 (mesure dans
    Electron déjà faite) ; l'en-tête (l. 25) dit « `UC31.transcription` reste non attribué », alors que la ligne 154 donne M, intégré.
15. **Matrice des formats** : l'import CSV porte la limite « UTF-16 refusé » (`src/core/imports/formats.ts`,
    `MATRICE.md` l. 347), copiée des connecteurs. [V] L'import décode pourtant l'UTF-16 LE avec BOM
    (`src/core/imports/encoding.ts:67`, `tests/unit/imports.test.ts:41`), et `STATUS.md` UC-06 annonce UTF-16 ;
    comportement de bout en bout non rejoué.
16. **Pour l'inventaire de la collaboration** : `STATUS.md` UC-42 « lots C1 à C7, non commencés », alors que C1 à C3 sont intégrés.

## 5. Regroupement proposé en missions [P]

Règles communes :
- La coordination garde : `STATUS.md`, `ECARTS.md`, le registre, `README.md`, `VERIFICATION_WINDOWS.md`, `package.json`,
  `electron-builder.yml`, les contrats partagés et les corrections du §4. Elle écrit les contrats additifs avant les lancements.
- Elle coordonne avec le découpage C4 à C7, qui réserve `src/backend/modules/types.ts`, `src/core/contracts/capture.ts`,
  le module Réunions et les déclarations `replication` des `index.ts` de modules.
- Lettres des nouveaux chantiers à choisir avec la collaboration, pour éviter une collision (O, P…).

**(a) Chantiers existants**
- **L, mission 4** : FMT-4, FMT-5 (dont `.rtf`), puis la part de L dans FMT-6, dans l'ordre du coût ; fichiers de la fiche L
  inchangés. Préalables : décision de la coordination sur l'emplacement du réglage du convertisseur ; précisions d'accès
  des nouvelles méthodes `documents.*` demandées à K. Risques : aucune conversion réelle vérifiable dans ce conteneur ;
  `.mpp`/`.mpx` partagé avec l'import (lignes distinctes au registre : aperçu et export pour L, import pour le noyau).
- **M, mission 4** : CalDAV avec l'import `.ics`, IMAP/SMTP, CardDAV ; assistants « Projet » et « Administration » ;
  M2R2-M-5 et m6 ; EC-54 et D3-10 après leurs préalables ; moteur local dès le choix du propriétaire. Risque : CardDAV
  et l'import `.vcf` (noyau) doivent partager une seule lecture vCard, par exemple `src/core/imports/vcard.ts` écrit par
  le noyau et lu par M.
- **N, mission 4** : point 5 (EC-46), X4 (exécution du plan, puis revue par un agent distinct), pack apporté par
  extension côté manifeste et installation. Risque : moment B avec G ; G fournit la fonction d'import de ses fichiers,
  N l'appelle.
- **G** : clôture de la mission 2 (R-38), puis au choix : retrait tracé d'une version de pack (si la coordination le
  décide), pack apporté par extension côté packs. Aucun transfert des fichiers du Studio.
- **K** : collaboration (autre inventaire) ; visibilité par champ seulement si le besoin est confirmé.

**(b) Nouveau chantier « noyau »** : petites fonctions de la coordination. Fichiers tenus aujourd'hui par la coordination
ou issus de chantiers clos. [V] Aucun n'est cité par les fiches actives ni par le découpage C4 à C7 (recherche faite).

| Lot | Fonctions | Fichiers attribués |
|---|---|---|
| N1 | EC-14 `UC21.trace-amont` | `src/backend/modules/core/history.ts`, `src/renderer/features/projects/ProjectHistory.tsx`, `tests/integration/history-amont*.test.ts`, `tests/e2e/history-amont*.spec.ts` (paramètre de contrat : coordination) |
| N2 | `TECH.normalisation-texte`, CH-15 | `src/core/domain/text.ts`, `src/core/studio/editing.ts`, `src/core/meetings/similarity.ts`, `src/core/meetings/config.ts` (libellés), `src/renderer/features/studio/ModulesEditor.tsx`, `src/core/portfolio/workload.ts`, `tests/unit/text*.test.ts` |
| N3 | EC-51 (après décision) | `src/main/shell-handlers.ts`, `tests/e2e/save-dialog*.spec.ts` |
| N4 | EC-19 optimisation | `src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`, `tests/integration/portfolio-perf.test.ts`, `scripts/bench/**` (nouveau) |
| N5 | Coût dans les références (écart à ouvrir) | `src/core/domain/baselines.ts`, `src/backend/modules/core/baselines.ts`, `src/renderer/features/projects/BaselinesTab.tsx`, `src/core/finance/**`, `src/backend/modules/finance/service.ts` (crochet : coordination) |
| N6 | EC-45 reste, correction UTF-16 | `src/core/imports/{formats,vcard,mpx,mspdi}.ts` (ajouts), `src/backend/modules/imports/service.ts`, `src/renderer/features/imports/**`, `tests/*/imports-*.{test,spec}.ts` (nouveaux) |
| N7 | `UC09.roles` (en dernier, après l'ADR et le contrat de la coordination) | `src/core/domain/method-validation.ts`, `src/core/studio/simulation.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx` |

Risques de chevauchement :
- `index.ts` et `migrations.ts` des modules finance, portfolio et imports restent à la coordination (déclarations de
  réplication prévues par la collaboration).
- `history-text.ts` et `JournalPage.tsx` restent à la coordination : tous les chantiers lui demandent des libellés
  (dette CH-11 conservée).
- `src/core/imports/**` : ajouts seulement, car M dépend de `convert.ts` et `plan.ts`. Copies de normalisation de L non touchées.
- N7 touche le Studio et le noyau des phases : la coordination n'y touche plus pendant ce lot.
- Taille : moyenne à grosse (N7 seul est gros). Tout est faisable sans Windows.

**(c) Chantier « qualité »** : chasse aux anomalies sur le produit assemblé.
- Fichiers : `tests/qualite/**` (nouveau : `playwright.config.ts` propre, `*.spec.ts`, aides) et `docs/qualite/**`
  (registre `ANOMALIES.md`, un rapport par passage), plus sa fiche. Lecture seule : `tests/e2e/app.ts`, `tests/helpers/**`.
- Lancement : `node scripts/build.mjs && node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts`.
  [V] `run-e2e.mjs` transmet ses arguments, et `testDir: 'tests/e2e'` n'inclut pas `tests/qualite` : `verify` n'est pas touché.
- Fiche d'anomalie : identifiant, étapes, attendu et obtenu, preuve (test, capture), commit testé, responsable selon le
  registre, gravité. Un test qui prouve une anomalie est marqué `test.fail()` : la suite reste verte et se retourne à la
  correction. Aucune correction ; chaque rapport est une demande à la coordination.
- Risques : [V] `tsconfig.node.json` inclut `tests`, donc une erreur de typage casse `npm run check` pour tous
  (`npm run typecheck` avant chaque poussée) ; tester seulement la tête de la coordination, aucun réseau réel, ne jamais
  conclure « cas d'usage vérifié ». Pistes : droits en mode équipe (items, portefeuille), import UTF-16, parcours 3 et 5.

**(d) Chantier « guide utilisateur »** (documentation en français)
- Fichiers : `docs/guide/**` (nouveau ; [V] aucun guide n'existe) et sa fiche ; le lien depuis `README.md` est ajouté par la coordination.
- Contenu : un chapitre par famille de cas d'usage, fondé sur `STATUS.md` et les e2e d'un commit cité ; chaque fonction
  porte son état (« vérifié sous Linux », « Windows non vérifié », « conçu, non disponible ») ; captures tirées de
  `test-results/screens` (`shot()`, `tests/e2e/app.ts:49`).
- Interdits : aucune règle propre à Exempleville, aucun `Expression_Besoin`, aucune fonction présentée sans preuve.
- Risques : l'interface change pendant les 2 à 3 jours, d'où un décalage (relecture finale sur la dernière intégration) ;
  l'aide dans l'application (UC-05, « aide minimale ») est hors de ce chantier, car elle touche les fichiers d'interface.

## 6. Non vérifié

- Aucun `npm run verify` ni e2e lancé (nombres de tests tirés des fiches) ; aucun essai sous Windows.
- Import d'un CSV UTF-16 de bout en bout.
- Fuite éventuelle de projets non lisibles dans `portfolio.overview` ([H] la lecture est exigée sur tout l'espace, donc probablement sans objet).
- Contenu détaillé des commits non intégrés (G, K, L, M, N) : seuls les messages et les listes de fichiers ont été lus.
  Fiche de K lue en partie seulement (collaboration exclue).
- Faisabilité de `.mpp`, `.odb` et `.accdb` sans dépendance, et licences des convertisseurs.
- Écarts sémantiques exacts entre les copies de normalisation ; recherche de D3-10 limitée à `docs/` ; absence d'un
  besoin de visibilité par champ dans des échanges hors dépôt.
