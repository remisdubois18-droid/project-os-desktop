> **BROUILLON v0 de la Phase 0 (2026-11-03), NON VALIDÉ.** Contrôle final de cohérence : **non atteinte** (3 incohérences bloquantes, une vingtaine d'importantes, maquette non produite). Document conservé pour la passe de mise en cohérence ; ne pas s'en servir pour construire. Version de référence à venir dans `docs/studio/`.

# État actuel du Studio de méthodes (Phase 0, étape B)

Mission du propriétaire : `docs/studio/MISSION_STUDIO.md` (§59 étape B ; contenu exigé par §6.1, §6.2, §6.3). Décision de lancement : D-133 (`docs/DECISIONS.md:141`).

- **Base relevée.** Branche `claude/scr-integration`, tête **`eecede93`** [V]. La première rédaction était faite sur `81a2546e`. Entre les deux, 21 fichiers de `src/` ont changé, **aucun du Studio ni du moteur de méthodes** : Règles automatiques (T12c), fichier du projet, synchronisation, catalogue des droits (lignes `rule.*` seulement), Kanban, relais (`git diff --stat 81a2546e HEAD -- src`) [V]. Les nombres qui ont bougé (essais, migrations, lignes) sont remesurés à `eecede93`. Le clone est superficiel : on ne peut pas prouver ici l'ascendance des branches anciennes.
- **Révision.** Ce texte corrige la première version après quatre relectures adversariales (vérité du code, couverture, règles du propriétaire, faisabilité). Chaque correction a été vérifiée dans le code ou rejouée (annexe B).
- **Sources.** Neuf inventaires de Phase 0 : architecture, modèle des méthodes, moteur, écrans du Studio, codé en dur, chantiers et décisions, dette-sécurité-performance, marché UX, marché technique. J'ai rejoué hors du dépôt les sondes P1 à P5 et M1 à M4, et les sondes R1 et R2 d'une relecture. **Seules les valeurs relevées comptent** : les sondes M1 à M4, P5, R1 et R2 n'ont aucune assertion et « réussissent » quel que soit le résultat (§10).
- **Lecture seule.** `git status --porcelain` est identique avant et après : deux fiches non suivies, présentes avant moi (`docs/chantiers/CAL-JOURS-DE-TRAVAIL.md`, `docs/chantiers/F3D-RETOUR-LECTURE-SEULE.md`). Aucun fichier du dépôt n'a été créé ni modifié ; `node_modules/.vite` est inchangé.

**Légende**

| Marque | Sens |
|---|---|
| **[V]** | Vérifié. « lu » : lu dans le code. « exécuté » ou « rejoué » : lancé en rédigeant. « (inv. *nom*) » : mesure lancée par l'inventaire nommé, non relancée. |
| **[H]** | Hypothèse. |
| **[D]** | Décision du propriétaire (citée). |
| **[C]** | Choix ou lecture d'ORCH ou de la coordination : ce n'est pas une décision du propriétaire. |
| **[O]** | Point ouvert. |
| **[P]** | Proposition. Aucune n'est appliquée. |

### 0. Contradictions entre inventaires, tranchées dans le code

| Sujet | Ce que disaient les inventaires | Constat [V] |
|---|---|---|
| Tête | `2b7d6f00` (contexte) / `81a2546e` | `eecede93` aujourd'hui. Aucun fichier du Studio ni du moteur n'a changé depuis `2b7d6f00`. |
| Fichiers e2e du Studio | 7 (architecture), 14 (écrans), 17 (dette) | **15 fichiers** par leur nom : `studio`, `studio-2`, `studio-garde-sortie`, `e-methode-assistant`, `e-methode-essai`, `method-deprecation`, `migration`, `packs`, et `stu-*` ×7. L'inventaire des écrans en a lancé 14 ; `packs.spec.ts` n'a pas été lancé. **9 autres e2e ouvrent l'éditeur du Studio** (§10). |
| `tests/security` | « vide » / « charges d'essai » | Le dossier contient `extensions/` : un README et des scripts de charge pour les extensions. **Aucun fichier d'essai.** |
| `partial-write.ts` sans appelant | Présenté comme un défaut | C'est **voulu** : l'en-tête dit « sans appelant à ce stade », car l'appelant est la tranche RO-2, à venir (`src/core/access/partial-write.ts:8-11`). Ce n'est pas un défaut du Studio. |
| Onglet « Étapes » | `mots-methodes.ts:51` / `:54` | `steps: 'Étapes'` est à `src/renderer/features/studio/mots-methodes.ts:54`. Il est utilisé par l'onglet `workflows` (`DraftEditor.tsx:44`). |
| Texte d'abandon d'un brouillon | `:188-192` / `:43-47` | `mots-methodes.ts:43-47` : « Il sera supprimé définitivement ». |
| Liste de la bibliothèque | `index.ts:21-39`, `:29-38`, `:30-39`, `:31-40` | Préfixe `pret.` en `src/core/methods/library/index.ts:21` ; `METHOD_LIBRARY` en `:30-39`. |
| Seuil de profondeur des conditions | 2 000 (dette) / 3 000 ou 5 000 (technique) | Le seuil dépend du chemin et de la pile. Dans une définition complète, 1 500 niveaux passent et 2 000 font lever `RangeError` dans la validation et dans `parsePack` (inv. dette, `robust2-resultats.txt`). Une condition isolée tient plus longtemps. |
| « Mettre de côté » ou « Déprécier » | Deux mots relevés | **Les deux existent à l'écran.** Le texte de publication dit « on peut seulement la mettre de côté » (`mots-methodes.ts:14`). Les boutons disent « Déprécier… » et « Remettre en service » (`StudioPage.tsx:67-68`), et le statut affiché est « Dépréciée » (`method-choices.ts:14`). L'écran est donc lui-même incohérent. |
| Nombre de fichiers d'essai | 1 421 / environ 1 403 | À `eecede93` : 370 + 210 + 618 (`.test.ts`) + 221 (e2e) + 17 (qualité) = **1 436** fichiers. À `81a2546e`, 1 420. |
| Sondes « réussies » | « 5 sur 5 », « 4 sur 4 » | M1 à M4, P5, R1 et R2 n'ont **aucune assertion** : le nombre de réussites ne prouve rien. Seules les valeurs écrites au journal comptent (§10). |

---

## 1. Résumé

1. **[V]** Le dépôt contient l'application entière : environ 225 000 lignes TS/TSX (Electron, React, SQLite). La phrase « sans code applicatif initial » de `CLAUDE.md` est historique.
2. **[V]** Le principe « une méthode est une donnée » est déjà largement appliqué :
   - une définition JSON est validée par zod (`src/core/contracts/method.ts:486-515`) ;
   - une version publiée est immuable (déclencheurs SQL et empreinte SHA-256) ;
   - chaque projet est épinglé sur sa version ;
   - la migration est volontaire, avec retour arrière.
3. **[V]** Un Studio existe : la rubrique « Méthodes ». Il comprend :
   - un catalogue ;
   - Copier et Nouvelle version ;
   - l'assistant « Créer ma méthode » ;
   - un éditeur expert en 9 onglets ;
   - les jalons et leurs prérequis ;
   - la simulation et « Essayer ma méthode » ;
   - les packs ;
   - 8 méthodes prêtes à l'emploi.

   Résultat : 25 e2e réussis (inv. écrans).
4. **[V]** Le moteur ne contient aucune règle DSI ni Exempleville. Le dépôt ne contient **aucune méthode DSI**, et le propriétaire n'a désigné aucune source de référence : la question est « reportée » au registre (R-15, `docs/coordination/REGISTRE_DECISIONS.md:1056`).
5. **[V]** Ce qui manque :
   - l'éditeur en frise et le panneau d'étape ;
   - le livrable nommé et la réunion rattachée à une étape ;
   - la criticité du projet ;
   - les règles « SI… ALORS… devient obligatoire » et leur bibliothèque ;
   - un essai qui joue les phases et les jalons, et la comparaison de scénarios ;
   - l'état « Archivée » et la note de version ;
   - les différences par étape et par jalon dans le plan de migration.
6. **[V]** Les phases sont **strictement linéaires** : un seul jalon de sortie par phase, plus la clôture. Tous les prérequis bloquent. La dérogation vaut pour le jalon entier.
7. **[V]** Défauts prouvés :
   - un retour arrière de migration perd la date prévue d'un jalon (M1, rejoué : 2027-03-01 → `null`) ;
   - **après une migration, une phase non passée peut devenir inatteignable depuis la phase courante** : insertion avant la phase courante (P1), déplacement avant (R2), ajout à la fin quand toutes les phases sont passées (R1). Le plan ne signale rien, et la clôture ne passe plus que par une exception justifiée, ou plus du tout si la méthode ne la permet pas (§7, rejoués) ;
   - un prérequis impossible passe la validation (P3, rejouée ; publication déduite du code, non exécutée) ;
   - les conditions n'ont aucune borne de profondeur (inv. dette) ;
   - un import publie des blocs de modules invalides (lu) ;
   - les textes des prérequis et le nombre de projets d'une méthode comptent des objets qu'un compte à lecture partielle ne lit pas (lu, §8).
8. **[V]** Collisions de vocabulaire :
   - « Étape » (l'écran dit « Étapes » pour l'avancement d'une carte) ;
   - « Statut » (déjà le volet de la fiche d'une carte, et aussi la colonne d'état d'une version de méthode, de document et de modèle) ;
   - « Avancement » (indicateur du tableau de bord et du portefeuille) ;
   - « Règle » (déjà pris par les Règles automatiques du Kanban, T12) ;
   - « Jalon » face à « Point de validation » ;
   - « Déprécier » face à « Archiver » ;
   - « Clôture » (une phase de `builtin.phases` et la clôture du projet) ;
   - « Pack » ;
   - « Simulation » face à « Essayer ma méthode ».
9. **[V]** Contraintes fortes :
   - le contrat `method.ts` a un seul responsable, COORD ;
   - les schémas sont stricts, et sept fichiers hors du Studio relisent ou figent le format v1 (§12) ;
   - les empreintes des méthodes fournies sont épinglées ;
   - `method_versions` est répliquée entre postes ;
   - 576 fichiers d'essais citent une méthode fournie (inv. moteur).
10. **[O]** Trois questions sont posées au propriétaire : ce que devient une phase devenue inatteignable après une migration (« Migration »), la source de la méthode DSI, et le mot pour l'avancement d'une carte. « Archiver » n'est plus une question : le renommage applique la mission, et l'archivage d'un brouillon est une hypothèse réversible (H6). Les droits à l'écran suivent REV-ST-3 (b), déjà décidé (H4). Les autres incertitudes sont traitées en hypothèses documentées (annexe A).

---

## 2. Architecture actuelle (§6.1)

### 2.1 Technologies [V]

- **Produit.** Version 0.9.0 (`package.json:4`), licence `UNLICENSED` (`:9`), Node ≥ 22.13 (`:32`).
- **Pile.**
  - Electron 44.7.0 (épinglé) ;
  - React et React DOM ^19.3 ;
  - TypeScript ^7.0.2 ;
  - Vite ^8.3.1 et esbuild ^0.28.2 ;
  - zod ^4.6.5.
- **Essais et empaquetage.** vitest 5.0.2, Playwright 1.63, electron-builder ^26.15.3.
- **Base.** SQLite par `node:sqlite`, sans module natif (`src/backend/db/sqlite.ts:6`).
- **Bibliothèques absentes.** `package.json:37-65` ne contient aucune bibliothèque de frise, de glisser-déposer, de graphe ni de moteur de règles (inv. marché technique). Aucune des 374 références git n'en ajoute.
- **Dépendances admises par couche.** La règle est unique, dans `scripts/dependency-scopes.mjs:3-27`. L'interface n'admet que react et react-dom (`:3-9`).
- **Âge des composants.** Voir §7, « Composants obsolètes ».
- **Contrôles lancés.** `check-boundaries` → « conformes » ; `check-overlaps --statique` → aucun chevauchement (inv. architecture). Remarque : `check-boundaries` ne détecte pas les cycles (`scripts/check-boundaries.mjs:80-125`).

### 2.2 Structure [V, `eecede93`]

| Dossier | Fichiers | Lignes |
|---|---|---|
| `src/backend` | 263 | 85 426 |
| `src/renderer` | 469 | 75 046 |
| `src/core` | 338 | 61 966 |
| `src/main` | 15 | 2 527 |
| `src/preload` | 2 | 41 |

Ce qui concerne le Studio (inchangé depuis `81a2546e`) :

| Partie | Fichiers | Lignes |
|---|---|---|
| `src/renderer/features/studio` (interface) | 27 | 7 796 |
| `src/core/studio` (noyau pur du Studio) | 16 | 3 981 |
| `src/core/methods` (méthodes fournies et bibliothèque : **données** seulement) | 24 | 6 798 |
| `src/backend/modules/studio` (packs seulement) | 2 | 209 |

**Le moteur d'interprétation est dans `src/core/domain/`**, pas dans `src/core/methods/` :
- `workflow.ts`, `conditions.ts`, `fields.ts`, `phases.ts`, `expressions.ts`, `rules.ts` ;
- `method-model.ts`, `method-validation.ts`, `migration.ts`.

### 2.3 Composants principaux [V]

- **Processus principal.**
  - instance unique (`src/main/main.ts:290`) ;
  - rendu en `contextIsolation`, `sandbox` et sans `nodeIntegration` (`:115-117`) ;
  - nouvelles fenêtres et navigation refusées (`:128-129`) ;
  - IPC `pos:invoke` réservé à la fenêtre principale (`:426-433`) ;
  - **le dorsal tourne dans ce processus** (`:343`) : une validation lourde bloque toutes les fenêtres.
- **Pont.** Seul `window.projectOs` est exposé (`src/preload/preload.ts:26`).
- **Dorsal.**
  - 30 modules enregistrés (`src/backend/modules/registry.ts:36-67`) ;
  - 536 méthodes d'API à `81a2546e`, dont 10 `methods.*`, 3 `studio.*` et 8 `packs.*` (inv. architecture). T12c en a ajouté depuis au module `rules` (`rule.listFired`, `rule.claimFired`), non recompté ;
  - contrat de module : `BackendModule` (`src/backend/modules/types.ts:726-814`), dont `validateMethodBlock` (`:749`), qui contrôle le bloc `modules.<id>` d'une méthode.
- **Interface.**
  - modules `FeatureModule` ;
  - le Studio est la rubrique « Méthodes » (`src/renderer/features/studio/index.tsx:10`).
- **Processus annexes.** Point de synchronisation, hôte d'extensions isolé, transcription, LibreOffice facultatif et jamais redistribué.

### 2.4 Persistance [V]

- Un espace = un fichier `workspace.sqlite`.
- Réglages de la connexion : `foreign_keys ON`, `journal_mode DELETE`, `synchronous FULL`, `secure_delete ON` (`src/backend/db/sqlite.ts:62-71`).
- `quick_check` à l'ouverture (`workspace/manager.ts:258`).
- Migrations par module :
  - identifiants `<module>.NNNN_nom`, une transaction unique ;
  - une migration inconnue de l'espace donne `WORKSPACE_TOO_NEW` (`db/migrations.ts:37-44`) ;
  - **104 migrations dans 25 modules** à `eecede93` (103 à `81a2546e` ; T12c a ajouté `rules.0003_due_markers`, `rules/migrations.ts:65`).
- **Le module `studio` n'a aucune migration** (`src/backend/modules/studio/index.ts:12`, `migrations: []`).

### 2.5 Modèle de données (vue d'ensemble ; détail au §4) [V]

- **`method_versions`** (`src/backend/modules/core/migrations.ts:22-36`, compléments `:240-248` et `:332-375`) :
  - clé primaire (`method_key`, `version`) ;
  - `status` ∈ {draft, published, deprecated} ;
  - `origin` ∈ {builtin, user, imported} ;
  - `definition` en JSON, `checksum` ;
  - auteurs et dates ;
  - `derived_from_key`.

  Cette table est **répliquée**, de portée espace (`src/backend/modules/core/index.ts:18`, `:42`).
- **`projects.method_key` + `method_version`**, avec clé étrangère vers `method_versions` (`migrations.ts:62-63`, `:71`). `projects.deleted_at` (corbeille, `core.0013_project_trash`, `:397-402`).
- **`project_phases`**, avec `planned_end` ajouté en `:254`. Également répliquée (`core/index.ts:25`, `:48`). Lue directement par le portefeuille (`portfolio/service.ts:465-480`).
- **`milestone_decisions`**, en ajout seul (`:195-212`) ; **`project_migrations`** ; **`events`**, en ajout seul.
- **Hors définition de méthode :**
  - `document_templates`, rattachée à `method_key` + `type_key`, sans version (`documents/migrations.ts:11-24`) ;
  - `extension_contributions` ;
  - `packs_versions`.

### 2.6 Système de fichiers [V]

- Disposition d'un espace (`workspace/layout.ts:1-33`) :
  - `project-os-workspace.json` (format `project-os/workspace` v1) ;
  - `workspace.sqlite` ;
  - `files/`, avec le magasin `files/.contents` adressé par SHA-256 ;
  - le verrou `.project-os.lock`.
- Sous-dossiers : documents, réunions, enregistrements, `backup/auto`, imports, extensions.
- Le Studio n'écrit aucun fichier dans l'espace. Un pack est exporté vers un chemin choisi par la personne (`src/backend/modules/studio/packs.ts:34-35`, `:52-60`).

### 2.7 Moteur de méthodes [V]

- **Format.** `project-os/method`, `formatVersion` littéral 1 (`method.ts:17-18`, `:488`). Les blocs `modules` sont libres (`:514`).
- **Capacités fixes du noyau.**
  - 10 types de champ (`:41-52`) ;
  - 4 catégories d'état (`:214`) ;
  - 9 traits (`:266-276`) ;
  - 4 genres de vue (`:415`) ;
  - 3 genres de prérequis de jalon (`:350-367`) ;
  - statuts brouillon, publiée, dépréciée (`:573`).
- **Conditions.** Un interpréteur fermé, sans `eval` (`src/core/domain/conditions.ts:172-238`). Les motifs d'échec sont rendus en français.
- **Méthodes fournies**, installées dans chaque espace à l'ouverture (`src/backend/modules/core/methods.ts:135-163`) :
  - `builtin.simple` : 5 versions, sans phase ;
  - `builtin.phases` : 2 versions, 3 phases ;
  - `builtin.blank` : 2 versions, sans phase ;
  - `builtin.board` : 2 versions, sans phase.
- **Bibliothèque.** 8 méthodes `pret.*`, **jamais installées d'office** (`library/index.ts:1-8`, `:30-39`).
- **Clôture des méthodes fournies [V lu].** Les 10 versions qui ont des phases (`builtin.phases` et les 8 méthodes `pret.*`) ont une clôture dérogeable (`closure.derogable: true`). Une clôture absente vaut « non dérogeable » (`def.closure?.derogable ?? false`, `core/phases.ts:407`, `:426`).

### 2.8 Système de documents [V]

- Module `documents` : 23 fichiers, 8 701 lignes, 4 migrations, 51 méthodes d'API.
- Formats : DOCX/DOTX, ODT, RTF, XLSX, PPTX, VSDX, ONE, MSPDI.
- Versions immuables, copies de travail, aperçu et export PDF.
- Analyseur XML sans DTD ; contenu actif détecté.
- Le cycle documentaire « recommandé » n'est qu'un exemple non validé (`src/core/documents/recommended.ts:1-40`).
- Le statut d'un document est le flux d'états de son type (trait `document`, `method.ts:275`). Les versions d'un document et d'un modèle ont une colonne « Statut » (`DocumentView.tsx:370`, `TemplateView.tsx:538`).

### 2.9 Sécurité (vue d'ensemble ; détail au §8) [V]

- **Coffre.** Trousseau du système ou coffre applicatif chiffré (`src/backend/app/vault.ts:1-25`).
- **Droits.**
  - une capacité correspond à une méthode d'API (`src/core/access/catalog.ts:1-8`) ;
  - Studio : lecture pour tout compte, écriture pour les brouillons, administration pour publier, déprécier, remettre en service et importer (`catalog.ts:183-192`, `:275`).
- **Signatures.** `.posprojet` en Ed25519 ; extensions signées.

### 2.10 Gestion des versions [V]

- **Version publiée immuable.**
  - déclencheurs `method_versions_immutable` et `no_delete_published` (`core/migrations.ts:39-55`, refaits en `:361-373`) ;
  - **empreinte vérifiée à la première lecture de chaque version non brouillon dans la session, puis définition mise en cache** (`core/methods.ts:119-133`). Le service des méthodes est unique par session (`workspace/session.ts:464-465`). Un brouillon n'a pas d'empreinte contrôlée.
- **Méthodes fournies figées.** Empreintes épinglées par `tests/unit/builtin-frozen.test.ts` et `tests/unit/stu-bibliotheque.test.ts`.
- **Migrations SQL figées** par `tests/unit/migrations-frozen.test.ts`, qui contient déjà `rules.0001` à `rules.0003` (`:298-302`). Trois migrations intégrées **n'y figurent pas** (0 occurrence, contrôlé) : `meetings.0004_minutes_source_fingerprint`, `meetings.0005_minutes_choice` et `recordings.0010_transcript_correction` (`meetings/migrations.ts:129`, `:140` ; `recordings/migrations.ts:360`).

### 2.11 Sauvegarde [V lu, inv. architecture]

- Archive `.posbackup` :
  - ZIP en flux ;
  - SHA-256 par entrée ;
  - instantané `VACUUM INTO` ;
  - chiffrement facultatif.
- Sauvegarde automatique avant migration. Restauration seulement dans un dossier vide.
- [H] Les méthodes, versions et historiques vivent dans `workspace.sqlite` : ils sont donc inclus par construction. Les modèles documentaires sont dans `files/`. **Aucun essai de restauration propre au Studio n'a été relevé** [O].

### 2.12 Import et export [V]

- **Pack de méthode** `project-os/method-pack` v1 :
  - 5 Mo au plus ;
  - `dependencies` toujours vide (`src/core/studio/pack.ts:11`, `:22-25`, `:56`) ;
  - import sans remplacement silencieux (`modules/studio/packs.ts:88-191`).
- **Pack d'éléments** `project-os/element-pack` v1 : workflows et formulaires, références de modèles par empreinte (`src/core/packs/format.ts:1-20`).
- **Fichier de projet** `.posprojet`, `formatVersion` 2, signé. Il **embarque la définition de la méthode** (`src/core/contracts/project-file.ts:221-222`).
  - Un projet dont la méthode `builtin.` ou `pret.` diffère de celle du logiciel installé est refusé avec le message « mettez Project OS à jour » (`src/backend/modules/projectfile/verify.ts:303-313`, relu). Une méthode `pret.*` est donc liée à la version du logiciel, comme une méthode `builtin.*`.
  - Une version locale de même clé restée en brouillon fait refuser le projet : « publiez-la ou supprimez-la » (`verify.ts:315`).

### 2.13 Essais existants (détail au §10) [V]

1 436 fichiers d'essai à `eecede93` : unit 370, unit-web 210, intégration 618, e2e 221, qualité 17 (cette dernière hors de `verify`).

### 2.14 Empaquetage [V lu, inv. architecture]

- `electron-builder.yml` :
  - `asar` ;
  - fusibles Electron ;
  - `publish: null` : aucune mise à jour automatique ;
  - NSIS par utilisateur, non signé (`:91`).
- `scripts/build.mjs` contrôle les licences après regroupement.
- Les versions 0.4.0 à 0.8.0 ont déjà été remises et sont gelées.

### 2.15 Processus de publication [V lu, inv. architecture]

- `npm run verify` (contrôles + e2e) est exigé avant intégration (`docs/DEVELOPMENT.md:23`).
- Recette Windows : GitHub Actions `windows-2022` sur demande (`cost_authorized`), puis recette humaine sous Windows 11 (`docs/VERIFICATION_WINDOWS.md:19-31`).
- C'est cohérent avec D-62 (essai Windows à la fin).

### 2.16 Documentation périmée (§52) [V]

| Document | Ce qui y est écrit | Ce qui est vrai |
|---|---|---|
| `docs/ARCHITECTURE.md:202` | « Droits et rôles : Non implémentés » | Le module `access` existe. |
| `docs/ARCHITECTURE.md:79` | phases « déclaratives (exécution prévue) » | Elles sont exécutées. |
| `docs/ARCHITECTURE.md:84` | 8 traits | Il y en a 9. |
| `docs/ARCHITECTURE.md:38` | « modules à venir » | — |
| `docs/CONTRACTS.md:24` | — | Il manque `builtin.phases` et `builtin.board`, ainsi que les contrats de STU. |
| `docs/DEVELOPMENT.md:66` | Ancienne branche de coordination | — |
| `docs/STATUS.md:51` et `:61` | Constats déjà corrigés (STU-16, STU-19) | — |
| En-tête de `docs/chantiers/STU-studio-methodes.md:11-13` | « Aucune ligne de code modifiée » | Faux : tout STU est intégré. |
| Registre, fonction `UC42.replication-packs` (ligne 587 à `eecede93`) | « prévu » | DOC-3 est clos. |
| `docs/chantiers/SCR-F5-e2e-studio.md:5` | « actif » | Clos au registre. |

**`STUDIO_ARCHITECTURE.md` (§52) n'existe pas encore.**

---

## 3. État actuel du Studio

| Attente de la mission | État | Où (fichier:ligne) | Essai existant |
|---|---|---|---|
| §13 Galerie : méthodes fournies, de l'espace, importées | **Partiel** | Tableau, pas des cartes. Colonne Origine (`StudioPage.tsx:278-356`, `:315` ; libellés `ORIGIN_LABELS`, `labels.ts:51-55`). Ni section ni filtre. | `studio.spec.ts` |
| §13 Méthodes archivées | **Partiel** | « Dépréciée », mêlée aux autres versions, sans filtre (`method-choices.ts:11-15`). | `method-deprecation.spec.ts` |
| §13 Action « Utiliser » | **Absent** | Le choix se fait seulement dans `NewProjectWizard.tsx:404-428`. | — |
| §13 Ouvrir, dupliquer, créer, exporter | **Présent** | Consulter ou Modifier, Copier, Nouvelle méthode, Exporter (`StudioPage.tsx:264-347`). Export des versions publiées seulement (`packs.ts:31`). | `studio.spec.ts`, `stu-export-anonyme.spec.ts` |
| §13 Archiver | **Partiel** | « Déprécier… », par version, avec motif, réversible (`StudioPage.tsx:67-68`, `methods.ts:453-499`). **Un brouillon abandonné est effacé** (`methods.ts:336`, `mots-methodes.ts:43-47`). | `method-deprecation.spec.ts` ; M3 (rejoué) : brouillon plus listé |
| §14 Adapter une méthode (recommandé) | **Présent, pas mis en avant** | « Copier » existe, mais le bouton principal est « Créer ma méthode » (`StudioPage.tsx:259-272`). | `studio.spec.ts`, `stu-migration-copie.spec.ts` |
| §14 Créer avec un assistant | **Partiel** | Voir §15. | `e-methode-assistant.spec.ts` |
| §14 Importer | **Partiel** | Pack `.json` Project OS seulement (`PackDialogs.tsx:18`, `:241`). Pas d'import depuis un document. | `stu-partage-import.spec.ts`, `integration/studio.test.ts` |
| §14 Créer vide | **Présent** | « Nouvelle méthode » (`StudioPage.tsx:272`). | `studio.spec.ts` |
| §15 Questions de l'assistant | **Partiel, autre objet** | 7 pages : nom, ce que l'on suit, étapes **d'un élément**, informations, documents, vues, récapitulatif (`guided-flow.ts:38-46`). **Produit `phases: []`** (`src/core/studio/guided.ts:644`). Aucune question sur les validations, réunions, niveaux d'importance, règles, ni sur les projets visés. Ne publie jamais. | `e-methode-assistant.spec.ts` |
| §16 Frise | **Absent** | Cartes verticales en `<ol>` (`ViewsPhasesEditor.tsx:263-397`). | — |
| §16 Ajout, déplacement, renommage | **Présent** | `ViewsPhasesEditor.tsx:380-390`, `:367-372`, `:289` | `stu-jalons.spec.ts` |
| §16 Duplication d'une étape | **Absent** | — | — |
| §16 Suppression contrôlée | **Partiel** | « Retirer » une phase **sans confirmation** (`ViewsPhasesEditor.tsx:373`). La validation signale ensuite les références cassées. | — |
| §16 Contenu de l'étape sélectionnée | **Partiel** | Pas de sélection : toutes les phases sont dépliées. | — |
| §17 Documents / Livrables | **Partiel** | « Éléments attendus » = types cochés (`MilestoneEditor.tsx:27-51`, `method.ts:399`), pas des documents nommés. | `stu-jalons.spec.ts` |
| §17 Points de validation | **Présent, sous le mot « jalon »** | Jalon de sortie et prérequis (`MilestoneEditor.tsx:245-331`). Décision humaine (`:272`). | `stu-jalons.spec.ts`, `integration/phases.test.ts` |
| §17 Réunions | **Partiel, ailleurs** | Seulement des éléments de départ typés, dans l'onglet Modules (`StarterItemsEditor.tsx:59-102`). | `stu-depart.spec.ts` |
| §17 « Plus d'options » | **Absent** | 9 onglets visibles d'emblée (`DraftEditor.tsx:40-50`), bandeau « mode expert » (`:533-536`). | — |
| §18 Règles SI / ALORS (élément devient obligatoire) | **Absent** | Aucun effet « devient obligatoire » dans le contrat. Une condition porte sur un seul sujet (`conditions.ts:10-16`). Un prérequis porte sur des éléments **ou** sur la fiche projet (`method.ts:350-367`). | Sonde P4 (rejouée) : refusée, « utilise un champ inconnu : criticite_projet » |
| §18 ET, OU, conditions multiples | **Partiel** | Un seul combinateur pour toute la liste (`ConditionsEditor.tsx:171-180`). L'imbrication n'est pas modifiable (`:150-161`), alors que le contrat sait imbriquer (`method.ts:94-104`). | `unit/conditions-linked.test.ts` (moteur) |
| §19 Bibliothèque de règles | **Absent** | Modèles d'étapes seulement (`src/core/studio/workflow-models.ts:25-90`). | — |
| §20 Mode graphique avancé | **Absent (conforme : non prioritaire)** | Transitions = graphe (`method.ts:205-245`). Phases linéaires (`:393-411`). | — |
| §21 « Essayer ma méthode » sans vrai projet | **Présent pour les cartes** | Essai en mémoire avec les vraies règles (`src/core/studio/trial.ts:1-13`). | `e-methode-essai.spec.ts`, `integration/e-methode-essai-parite.test.ts` |
| §21 Réponses de scénario ; étapes, jalons, documents, réunions et obligations affichés | **Absent** | L'essai exclut les phases, les jalons et les modules (`trial.ts:11-13`, `trial-view.ts:23-24`). | — |
| §21 Comparer deux scénarios | **Absent** | — | — |
| §22 Erreurs bloquantes | **Partiel** | Validation du noyau (`method-validation.ts`) et blocs de modules (`methods.ts:427-438`). | `unit/studio-simulation.test.ts`, `integration/methods.test.ts` |
| §22 Avertissements | **Partiel** | 13 règles de simulation `warning` ou `info` (`simulation.ts:39-56`). Absents : étape vide, aucune validation, règle jamais exécutée, document non associé, phase trop complexe. Un cycle est une alerte, pas un bloquant. | `unit/studio-simulation.test.ts` (30 cas) |
| §22 « N problèmes, X bloquants, Y à vérifier » | **Partiel** | Deux blocs séparés (`DraftEditor.tsx:541-559`). | — |
| §22 Problème cliquable | **Partiel** | Oui dans l'éditeur (`DraftEditor.tsx:108-121`, `paths.ts:28-50`). **Non dans la fenêtre de publication** (`:189-191`, `:200`). | `studio-2.spec.ts` [H] |
| §23 Brouillon / Publiée / Archivée | **Partiel** | Brouillon / Publiée / Dépréciée (`method.ts:573`). | `integration/methods.test.ts` |
| §23 « Version actuelle 2.1 / Brouillon 2.2 » | **Partiel** | Version mineure suivante proposée (`CreateDialogs.tsx:45`). Pas d'affichage côte à côte. | — |
| §23 Jamais modifiée silencieusement | **Présent** | `IMMUTABLE` (`methods.ts:298`) ; déclencheurs ; empreinte vérifiée à la première lecture (§2.10). | M4 (rejoué) : `updateDraft` sur une version publiée → `IMMUTABLE` |
| §23 Brouillon jamais écrasé | **Présent sur un poste** | `baseChecksum` (`methods.ts:312-317`, `DraftEditor.tsx:338-417`). Entre deux PC, la dernière écriture gagne au rejeu (`methods.ts:310-311`). | `stu-brouillon-conflit.spec.ts` |
| §24 Le projet garde sa version | **Présent** | `projects.method_version`. | M2 (rejoué) : après publication de 1.1.0, le projet reste en 1.0.0 ; `integration/studio.test.ts:189-220` |
| §25 Migration volontaire avec différences | **Partiel** | Types, champs, usages, états, contrôles violés, pertes (`entities.ts:201-244`, `domain/migration.ts:98-201`). **Phases, jalons, prérequis, réunions, règles, rôles et vues ne sont pas comparés.** | `integration/project-migration.test.ts`, `migration.spec.ts` ; M2 (rejoué) : tous les types « kept », 0 champ, `blocking = []` alors que des phases et des prérequis ont changé |
| §25 Ne jamais perdre de données | **Écart vérifié** | Le retour arrière perd `planned_end` (`project-migration.ts:33-39`, `:132-139`, `:308-320`). | M1 (rejoué) : 2027-03-01 → `null` |
| §25 Le projet reste clôturable après migration | **Écart vérifié** | Une phase non passée placée derrière la phase courante n'est plus jamais atteinte (§7, bloquant 2). | P1, R1, R2 (rejoués) : `blocking = []`, puis `phasesComplete = false` |
| §26 Nouvelle version depuis une ancienne | **Présent (données) ; partiel (écran)** | Depuis la page d'une version (`StudioPage.tsx:65`). Dans le catalogue, seulement depuis la plus récente (`:339`). | M2 (rejoué) : brouillon 1.2.0 tiré de 1.0.0, même contenu hors version |
| §27 Format portable | **Partiel** | Définition et version présentes. Ni dépendances, ni modèles documentaires (`pack.ts:11`, `:108-113`). | `integration/studio.test.ts:136`, `unit/studio-pack-editing.test.ts:58` |
| §27 Avant import : vérifier, prévisualiser, collisions | **Présent** | `packs.ts:88-191`, empreinte relue (`:168-172`). | `stu-partage-import.spec.ts` |
| §28 Droits | **Partiel** | Le noyau applique les droits (`catalog.ts:183-192`). À l'écran, 3 boutons du catalogue dépendent du droit (`StudioPage.tsx:137-143`), plus 3 contrôles : abandon d'un brouillon dans l'éditeur (`DraftEditor.tsx:255`), remise en service dans la bibliothèque (`LibraryDialog.tsx:112`), partage à l'import (`PackDialogs.tsx:171`). Le reste des boutons (Publier, Déprécier…) est montré à tous ; le refus vient du noyau. `UC13.boutons-droits` est « prévu » (registre, ligne 533). Décision applicable : REV-ST-3 (b) « boutons absents sans droit » [D] (H4). | — |
| §29 Contrôles dans la couche métier | **Partiel** | La publication revalide (`methods.ts:418-451`), mais ne lance pas la simulation. L'import publie avec des blocs invalides (`methods.ts:385-386`). | P3 (rejouée) : validation OK ; publication **non exécutée**, déduite de `methods.ts:418-451` |
| §30 Sauvegarde | **[H] couverte par construction** | Méthodes dans `workspace.sqlite`. | Aucun essai propre au Studio [O] |
| §31-§32 Accessibilité, petit écran | **Non inventorié [O]** | Réordonnancement par boutons « Monter » et « Descendre », utilisables au clavier (`FieldsEditor.tsx:103-106`, etc.). | — |
| §33 Performance | **Partiel, mesuré dans le noyau** | Voir §9. | Aucun essai de performance dans `tests/` |

---

## 4. Modèle actuel des méthodes

### 4.1 Objets de la définition [V]

`MethodDefinitionSchema` (`src/core/contracts/method.ts:486-515`) est un objet zod **strict**. Ses champs de premier niveau :

- `format`, `formatVersion` ;
- `key`, `version`, `name`, `description` ;
- `projectFields`, `projectForm` ;
- `objectTypes`. Chaque type a une clé, un libellé, un préfixe, des traits, des champs, un flux d'états, des rôles de champ, des contrôles `rules` et un formulaire (`:323-338`) ;
- `workflows`. Les états ont une catégorie ; les transitions ont des conditions, `commentRequired`, `derogable` et `typeKeys` (`:217-257`) ;
- `phases`. Chaque phase a une clé, un libellé, une description, des `deliverableTypes`, un jalon `exit`, une durée `suggestedDurationDays` et un `ownerRole` (`:394-410`) ;
- `projectRoles` (information seulement, ADR-R7, `:371-379`) ;
- `views`, `dashboard`, `closure` (`:509`) ;
- `modules`, libres (`:514`) : `meetings`, `risks`, `finance`, `starter`.

Détails :

- **Jalon** (`MilestoneSchema`, `:383-390`) : `label`, `checks[]`, `derogable`, `deciderRole`.
- **Prérequis** (`PhaseCheckSchema`, `:350-367`) : `all_items`, `min_items` ou `project`, avec un message. Aucune gravité.
- **Ce qui n'est pas dans la définition :** l'auteur, les dates, l'état, l'origine et la filiation. Ce sont des colonnes de `method_versions`, absentes du pack exporté.

### 4.2 Version de schéma et version de méthode (§11) [V]

- Les deux notions existent déjà, séparées :
  - version de schéma = `formatVersion` (`method.ts:18`, `:488`) ;
  - version de méthode = `version` (MAJEUR.MINEUR.CORRECTIF, `:24`, `:490`) ;
  - le pack a son propre `formatVersion` (`pack.ts:22-23`).
- Le mot `schemaVersion` n'apparaît nulle part, branches comprises.
- **Limites :**
  - aucune migration de définition n'existe : la règle n'est écrite qu'en commentaire (`method.ts:9-11`) ;
  - le bloc `modules.starter` n'a pas de marqueur de format (O-STU-12).

### 4.3 Identifiants (§12) [V]

- **Clé de méthode.**
  - générée à la création : `user.<nom simplifié>`, avec un suffixe en cas de doublon local (`CreateDialogs.tsx:16-22`, `methods.ts:252`) ;
  - elle ne change plus ensuite (`methods.ts:307`) ;
  - préfixes réservés `builtin.` et `pret.` (`:235`, `:237`) ;
  - **aucun identifiant universel** : deux espaces qui créent « Ma méthode » obtiennent tous deux `user.ma_methode`. L'import est alors refusé (`CONFLICT`) si les contenus diffèrent (`:362-368`).
- **Clés de phase, type, champ, état et vue.**
  - dérivées du libellé à la création (`src/core/studio/editing.ts:24-31`) ;
  - renommer ne change que le libellé (`ViewsPhasesEditor.tsx:289`). M2 (rejoué) : renommer une phase laisse le projet et le plan intacts.
  - [H] Une phase supprimée puis recréée sous le même nom reprend la même clé, donc l'historique des projets.
- **Sans identifiant propre :** les prérequis et les transitions. Un jalon n'est identifié que par la clé de sa phase. On ne peut donc pas suivre « 1 validation modifiée » d'une version à l'autre (§25).
- **Côté projet :** tout pointe par clé (`items.type_key`, `items.phase`, `items.state`, `projects.current_phase`, `project_phases.phase_key`, `milestone_decisions.phase_key`).

### 4.4 États et immuabilité (§23) [V]

| État | Situation |
|---|---|
| `draft` | Présent. |
| `published` | Présent. |
| `deprecated` | Écran : « Dépréciée » / « mettre de côté ». Motif obligatoire, réversible (`methods.ts:453-499`). Exclu des nouveaux projets (`projects.ts:297-300`) et des cibles de migration (`project-migration.ts:79-82`). Porté **par version**. |
| « Archivée » | **Absente.** |

- **Abandon d'un brouillon : effacement réel.** `DELETE` (`methods.ts:336`). Seul l'événement `draft_deleted` reste, sans le contenu. M3 (rejoué) : le brouillon n'est plus listé.
- **Numérotation.**
  - une nouvelle version prend la version mineure suivante, calculée sur **toutes** les lignes de la clé, brouillons compris (`methods.ts:247-248`) ;
  - créer une version déjà présente est refusé (`CONFLICT`, `:261-263`) ;
  - la publication exige une version supérieure à la dernière diffusée (`:436-439`).
- **Limite.** Le déclencheur ne protège pas les colonnes `name`, `description`, `origin`, `created_by` ni `published_*` d'une version publiée. Aucun code ne les modifie, mais la base le permet.

### 4.5 Lien projet–méthode (§24) [V]

- Le projet porte `method_key` + `method_version`, avec clé étrangère. La définition n'est pas copiée dans la base : elle est figée par l'immuabilité de la version et par son empreinte.
- Création d'un projet :
  - seulement sur une version publiée et non dépréciée (`projects.ts:297-300`) ;
  - par défaut, la dernière version en vigueur (`methods.ts:180-186`) ;
  - méthode proposée par défaut : la constante `builtin.simple` (`NewProjectWizard.tsx:24`, relu).
- Le fichier `.posprojet` embarque la définition (`project-file.ts:221-222`).
- M2 (rejoué) : après publication de 1.1.0, le projet reste en 1.0.0.

### 4.6 Filiation et auteur [V]

- **Filiation.**
  - `derived_from_key` ne garde que la **clé** du parent direct (`methods.ts:266-269`) ;
  - la version copiée n'est notée qu'au Journal (`:289`) ;
  - la filiation n'est pas exportée dans le pack (`pack.ts:47-57`) ; c'est O-STU-7.
- **Auteur.**
  - `created_by` et `published_by` sont stockés, mais non exposés par l'API. M2 (rejoué) : l'enregistrement rendu n'a pas de champ d'auteur.
  - à l'import, l'auteur devient la personne qui importe (`methods.ts:371-384`) ;
  - le champ `author` du pack désigne celui qui exporte (`studio/packs.ts:46-50`).

### 4.7 Changement de version ou de méthode (UC-14) [V]

- **Cible possible :** la même clé, ou une copie descendante (`project-migration.ts:59-71`).
- **Le plan** (`src/core/domain/migration.ts:98-201`) couvre les types, les champs, les usages, les états, les contrôles violés, les valeurs perdues et la disparition de la phase courante (`:134-136`). Il ne reçoit que `currentPhase`, pas l'état des lignes `project_phases`. **Il ne couvre pas** :
  - les phases ajoutées, retirées ou déplacées, ni leur position par rapport à la phase courante ;
  - une phase non passée qui deviendrait inatteignable (P1, R1, R2 : `blocking = []`) ;
  - les prérequis ;
  - les transitions ;
  - les réunions, rôles, vues, tableau de bord et éléments de départ.
- **Application.** La migration garde la phase courante du projet (`project-migration.ts:175`) ; à la lecture suivante, les phases neuves sont insérées « à venir » (`core/phases.ts:107-112`).
- **Instantané et retour arrière :** possibles tant que rien n'a bougé (`:231-235`). L'instantané des phases (`PhaseRowSnapshot`, `project-migration.ts:33-39`) omet `planned_end` (relu, `:132-139`, `:308-320`).

### 4.8 Objets de la mission (§7) comparés à l'existant [V]

| Objet (§7) | Ce qui est présent | Ce qui manque |
|---|---|---|
| Méthode | Clé stable (locale), nom, description, origine, version, dates par version | Auteur (stocké, non exposé), « Archivée », parent avec sa version |
| Étapes (= `phases`) | Nom, description, ordre (ordre du tableau), conditions de sortie (`exit.checks`) | Couleur ; conditions d'entrée. Le modèle admet **0 étape**, ce qu'utilisent les méthodes simple, vierge et tableau libre : à garder (écart au « 1 à N » du §7, raison §49). |
| Points de validation | Au plus un par étape, plus la clôture ; bloquant ; dérogeable pour tout le jalon (`method.ts:387`) ; décision humaine à 4 issues (`migrations.ts:195-212`) | Plusieurs points par étape ; gravité « informatif » ou « obligatoire » par point ; dérogation par point |
| Livrables | Un livrable est un *type* (trait `deliverable` ou `document`) désigné par `deliverableTypes`, qui ne sert qu'à l'affichage (`PhasesTab.tsx:369-386`). Un livrable nommé se reconstitue par convention : option `nature`, prérequis `min_items` et élément de départ (`library/cycle-v-1.0.0.ts:476`, `:659-666`). | Objet livrable (nom, étape, point de validation, catégorie, obligation, modèle documentaire) |
| Réunions | Types de réunion (`src/core/meetings/config.ts:55-65`), trait `meeting` | Objectif, étape, point de validation, participants ou rôles, obligation |
| Criticité | Niveaux de **risque** seulement (`src/core/risks/config.ts:17-36`) ; un champ de projet « criticité » est possible, avec des formules (`method.ts:176-206`) | Criticité du projet qui commande des obligations |
| Règles | Conditions de transition, contrôles de cohérence d'un type (`RuleSchema`, `:296-303`), prérequis de jalon | « Si [champ du projet] alors [élément] devient obligatoire » (sonde P4, rejouée) |
| Champs de projet | `projectFields` (10 types) | Aucune règle ne peut s'en servir, sauf un prérequis de genre `project` |
| Versions | Immuables | — |

---

## 5. Cartographie Méthode → Projet → Phase → Jalons → Livrables → Réunions → Règles → Documents (§6.2)

**Spécifique à la méthode DSI : rien, à tous les maillons** [V].

- La recherche de « exemplevil », « DSI », « cadrage », « COPIL », « RSSI », « DPO », « MEP » et « Expression_Besoin » dans `src/` ne trouve **aucune règle ni aucun nom propre à la DSI** [V, grep] :
  - « Exempleville » n'apparaît qu'en commentaire (`phases-1.0.0.ts:4`, `phases-1.3.0.ts:7` : « aucune règle Exempleville ») ; « DSI » dans un commentaire « PMO/DSI » (`MembersPage.tsx:542`) ;
  - « cadrage » est un libellé générique de phase et de jalon (clé `cadrage`, « Validation du cadrage », messages de prérequis, `builtin/phases-1.3.0.ts:249-258`, de même dans `phases-1.0.0.ts` et `library/hybride-1.0.0.ts`) et un texte d'exemple (« note de cadrage », `src/core/documents/recommended.ts:15`) ;
  - « MEP » est le préfixe de référence du type d'exemple « Mise en production » de la méthode de bibliothèque `pret.services` (`library/services-1.0.0.ts:80-83`) ;
  - « COPIL », « RSSI », « DPO » et « Expression_Besoin » : aucune occurrence.
- Aucune comparaison à une clé de phase ou de type dans le moteur ni dans les écrans : le moteur lit les traits et les catégories d'état.
- Le seul contenu dérivé de la DSI est un brouillon hors code, `docs/packs/reunions-projet-brouillon.pack.json`, non validé (D-36).

| Maillon | Fonctionnement (fichier:ligne) [V] | Générique, configurable | Codé en dur | Incomplet | Fragile |
|---|---|---|---|---|---|
| **Méthode** | JSON validé par zod puis contrôle croisé (`method-validation.ts:34-46`) ; blocs `modules.*` validés par chaque module (`methods.ts:205-219`) ; publication (`:418-451`) | Oui | Format v1, listes fermées (types de champ, traits, catégories, vues) | Pas de migration de définition | La publication **ne lance pas la simulation** : un prérequis impossible passe la validation (P3, rejouée ; publication déduite). Les schémas stricts font refuser un ajout facultatif par un poste plus ancien [H, non exécuté]. |
| **Méthode → Projet** | `projects.ts:280-339` ; dernière version publiée par défaut ; éléments de départ créés **par l'écran, appel par appel** (`NewProjectWizard.tsx:138-146`) | Oui | Méthode recommandée `builtin.simple` (`NewProjectWizard.tsx:24`) ; `builtin.board` = tableau libre (`board-copy.ts:52-55`) | — | Création des éléments de départ non atomique [V lu] |
| **Projet → Phase** | Première phase active (`core/phases.ts:81-93`) ; seule la phase courante se décide (`:344`) ; suivante = `def.phases[index + 1]` (`:358`) ; refus = on reste dans la phase ; aucun autre module n'appelle `phases.decide` (D-66, D-69 respectées) | Aucun nom ni nombre figé | **Séquence linéaire** | Ni condition d'entrée, ni couleur, ni phase facultative, parallèle ou de retour | `overview()` et `closureOverview()` écrivent par `sync()` dans `project_phases`, table répliquée, pendant une lecture (`:136-138`, `:394-398`) [H : effet entre postes à vérifier, D-61]. Le portefeuille lit `project_phases` directement, sans `sync()` (`portfolio/service.ts:465-480`). **Après migration, une phase non passée placée derrière la phase courante n'est plus jamais atteinte** (P1, R1, R2, rejouées ; §7). |
| **Phase → Jalons** | `MilestoneSchema` + `PhaseCheck` ; évaluation `domain/phases.ts:37-69`, `:170-214` ; 4 genres de décision (`core/phases.ts:50-55`) ; clôture : bilan obligatoire et toutes phases passées (`:400`, `:424-426`) | Dans la limite de 3 genres de prérequis | Décisions, motifs obligatoires, bilan de clôture | Aucune gravité par point ; dérogation par jalon ; un seul jalon par phase | `all_items` est vrai sans aucun élément (P2, rejouée, `domain/phases.ts:48`). `closure.deciderRole` est validé mais **ignoré** (`core/phases.ts` ne lit que `phase.exit?.deciderRole`, `:168`, `:353`). Deux sens de « jalon » : sortie de phase et trait `milestone`, que n'utilise aucune des 19 méthodes fournies (inv. codé en dur). |
| **Jalons → Livrables** | `deliverableTypes` = clés de types, affichage seulement (`method.ts:399`, `PhasesTab.tsx:369-386`) ; trait `deliverable` presque sans effet (`milestone-editing.ts:100`) | Oui | — | Pas d'objet livrable | Renommer une option rend le prérequis impossible sans erreur de validation (P3) |
| **Livrables → Documents** | Modèle documentaire rattaché à la **clé** de méthode + type (`documents/service.ts:801-819`) ; refus si la clé du projet diffère (`:1408`, `:1975`, `:3435`, relus) | Oui | Égalité stricte des clés | Le pack de méthode ne transporte pas les modèles (`pack.ts:11`, `:108-113`) | Après le passage vers une copie, les modèles ne servent plus (STU-5 b, non faite) |
| **Réunions** | Types dans `modules.meetings` (`meetings/config.ts:55-65`), type générique par défaut (`:68-81`) ; `meeting_type` hors des champs de l'élément (`meetings/migrations.ts:14`) | Oui | Refus de passer à « terminé » tant qu'une présence n'est pas qualifiée (`src/core/meetings/closure.ts:10-17`, `meetings/service.ts:1373-1387`), non désactivable par la méthode ; compte rendu généré (`:1396-1411`) | Pas d'objectif, d'étape, de point de validation, de participants ni d'obligation ; un prérequis ne peut pas viser un genre de réunion | L'essai du Studio ne joue pas ce contrôle (`trial.ts:11-13`) |
| **Règles** | Conditions (`method.ts:94-167`) évaluées par un `switch` fermé (`conditions.ts:172-238`) ; transitions (`workflow.ts:37-106`) ; contrôles de type (`RuleSchema`, `method.ts:296-302`, évalués par `evaluateRules`, `domain/rules.ts:11`) ; formules (`expressions.ts:20-163`) | Oui, déterministe, sans `eval` | Opérateurs et pseudo-champs `title`, `state`, `category` (`conditions.ts:124-129`) | Aucune action « devient obligatoire » ; pas de mélange projet + éléments (P4) ; pas de contrôles sur la fiche projet | Le pseudo-champ `category` est ambigu avec un vrai champ du même nom (`:127`). Un champ de clé `constructor` passe la validation et `filled` le croit rempli (`valueOf` sans `Object.hasOwn`, `:124-129`, inv. marché technique). |
| **Formulaires, champs** | 10 types (`method.ts:41-52`), sections (`:310-321`) | Oui | Liste fermée des types | Pas de visibilité ni d'obligation conditionnelles | — |
| **Criticité** | Risques : niveaux à seuil ; note par défaut = rang × rang (`risks/register.ts:30-34`, `:53-54`, `:123-127`) | Oui (bloc `modules.risks`) | Note par défaut | Aucune criticité de projet | — |
| **Vues, tableau de bord** | 4 genres de vue, encarts fixes (`method.ts:415-451`) | Oui | Listes fermées | — | « Avancement » = tout type ayant un flux, sauf traits `risk` et `cost` (`cockpit.ts:108-125`) : réunions, décisions et documents comptent toujours (inv. codé en dur) |

---

## 6. Éléments codés en dur

Gravité :
- **B** : bloquant pour « toute méthode valide s'exécute sans code », ou pour une phase de la mission ;
- **I** : important ;
- **A** : amélioration ;
- **L** : légitime (primitive du moteur ou décision existante), à ne pas toucher sans raison.

| Où | Ce qui est figé | Gravité |
|---|---|---|
| `src/backend/modules/core/phases.ts:81-93`, `:344`, `:358-367`, `:394-426` ; `method.ts:394-410`, `:509` | Phases linéaires, un jalon de sortie par phase, seule la phase courante se décide, clôture à part, clôture seulement après toutes les phases | **I** (devient **B** si la méthode DSI de référence a des jalons à l'intérieur d'une étape ou des étapes selon la criticité) [O] |
| `method.ts:350-367` | 3 genres de prérequis, sans gravité | **I** |
| `core/phases.ts:50-55`, `entities.ts:343`, `PhasesTab.tsx:20-25` | 4 issues de décision ; libellés écrits deux fois | **A** (L pour UC-20) |
| `core/phases.ts:322-324`, `:424` | Bilan de clôture et motifs obligatoires | **A** (L pour UC-22) |
| `src/core/meetings/closure.ts:10-17`, `meetings/service.ts:1370-1389` | Contrôle des présences pour toute méthode ; il vient de la première version FPD, liée à la DSI (`SCR-A2-cloture.md:6`, `:13`) | **I** [O] contrôle universel ou option ? |
| `cockpit.ts:108-125`, `portfolio/indicators.ts:78`, `:129`, `communications/context.ts:85-86` | Ce qui compte dans l'avancement | **I** (le changer modifie les nombres des projets existants) |
| `cockpit.ts:149-175`, `CockpitView.tsx:327-355` | « Prochain jalon » : date de la phase courante, sinon trait `milestone` | **I** |
| `portfolio/indicators.ts:209-214` | Indicateur « position / nombre de phases » | **A** |
| `NewProjectWizard.tsx:24`, `:266` | Méthode recommandée = constante `builtin.simple` | **I** (§1 : la méthode de référence fournie) |
| `board-copy.ts:52-55`, `NewBoardField.tsx:44`, `NewFromModelDialog.tsx:38`, `:74` | La clé `builtin.board` identifie le tableau libre | **A** (L, D-64 (2)) |
| `core/methods.ts:136-158`, `workspace/manager.ts:129`, `library/*.ts` | Méthodes fournies et bibliothèque = littéraux TypeScript compilés (environ 6 800 lignes), également embarqués dans l'interface (`LibraryDialog.tsx`) | **I** pour la future méthode DSI |
| `projectfile/verify.ts:303-313` | Méthode `builtin.` ou `pret.` couplée à la version du logiciel | **I** |
| `methods.ts:235`, `:244`, `:353` ; `studio/packs.ts:96`, `:126`, `:179` ; `CreateDialogs.tsx:53` ; `PackDialogs.tsx:197` ; `documents/field-controls.ts:70-74` ; `extensions/CreateDialog.tsx:33` | Préfixes réservés recopiés en plusieurs endroits | **A** (duplication) |
| `method.ts:214`, `:266-276`, `:415`, `:440-451`, `:41-52` | Catégories d'état, traits, vues, encarts, types de champ | **L** |
| `method.ts:18`, `:488` | `formatVersion` littéral 1, sans chemin de migration | **I** |
| `method.ts:486`, `:323`, `:394` | Schémas stricts ; seul `modules.starter` est lu de façon tolérante (`:568-570`) | **I** |
| `method.ts:573`, `core/migrations.ts:25` | États `draft`, `published`, `deprecated` (contrainte CHECK) | **I** (§23) |
| `method.ts:34` | `RESERVED_FIELD_KEYS` sans `constructor` ni `category` | **I** |
| `method.ts:564` ; `meetings/config.ts:64` | 50 éléments de départ au plus ; 50 types de réunion au plus | **A** |
| `core/studio/module-blocks.ts:24`, `:69-81` ; `ModulesEditor.tsx:694-744` | Studio limité aux blocs risques, finance et réunions (documents absent) ; valideurs appelés en dur | **A** |
| `core/studio/guided.ts:644` ; `:27` | L'assistant produit toujours `phases: []` ; sortes du questionnaire figées | **I** (§3, §15) |
| `DraftEditor.tsx:40-50` | 9 onglets techniques fixes | **I** (§3, §16, §17) |
| `ConditionsEditor.tsx:171-180` | Un seul combinateur ET ou OU | **A** |
| `contracts/api/core.ts:234` | `methods.publish` ne reçoit que la clé et la version : aucune note de version | **A** |
| `trial.ts:11-13` | Ce que l'essai ne joue pas : phases, jalons, modules, droits… | **I** (§21) |
| `documents/service.ts:1408`, `:1975`, `:3435` ; `documents/migrations.ts:15-24` | Modèle documentaire lié à la clé, sans version | **I** (§25) |
| `method.ts:403` | « Durée indicative en jours **calendaires** » | **A** [O] face à D-132 (2) : « partout dans le produit on compte que les jours de travail » |
| `risks/recommended.ts:46-58`, `:115-131` ; `fields-help.tsx:31-57` ; `communications/library.ts:12-351` ; `workflow-models.ts:25-90` ; `documents/recommended.ts:11-39` | Données d'exemple marquées « exemple » | **L** |
| `access/presets.ts:28-71` | Rôles d'accès de l'espace ; les rôles de projet de la méthode ne donnent aucun droit (`method.ts:371-374`) | **L** (sécurité ; propriétaire seul) |
| `library/etapes-1.0.0.ts`, `services-1.0.0.ts`, `cinq-temps-1.0.0.ts` | Noms avec PRINCE2®, ITIL® et PMBOK® dans des versions immuables ; avis juridique en attente (O-STU-6) | **I** [D] Q-STU-1 « Mention tout de suite » |

---

## 7. Dette technique (§6.3)

### Bloquant

1. **[V] Aucune méthode DSI ni source de référence.** Le propriétaire n'a désigné aucune source : la question A7 a été classée « reportée » au registre (R-15, `REGISTRE_DECISIONS.md:1056`), ce qui veut dire « rien n'est construit tant que vous n'avez pas répondu » (`:6`). La mission interdit de « reconstruire approximativement les données » (§41) et `CLAUDE.md` interdit de tirer une règle Exempleville d'une ancienne archive. Cela bloque §38 (non-régression) et §41 (migration de la méthode DSI).
2. **[V, rejoué : P1, R1, R2] Après une migration, une phase non passée peut devenir inatteignable depuis la phase courante.** Une nouvelle version place une phase « à venir » derrière la phase courante du projet. Trois cas exécutés ; dans les trois, le plan de migration ne signale rien (`blocking = []`) :
   - **P1, insertion avant la phase courante.** « etude » est insérée avant « realisation », phase courante. Après migration : cadrage passée, etude à venir, realisation active, cloture à venir. Après les décisions : etude reste à venir, toutes les autres sont passées, phase courante nulle.
   - **R1, ajout à la fin quand tout est passé.** Les trois phases sont passées (phase courante nulle) ; la version ajoute « bilan » à la fin. Résultat : cadrage, realisation et cloture passées, bilan à venir, phase courante nulle.
   - **R2, déplacement avant.** La version met « cloture » en tête. Résultat : cloture à venir, cadrage passée, realisation active ; après la décision de realisation, la phase courante devient nulle.

   Dans les trois cas : `phasesComplete = false`, `canClose = false`.

   **Causes [V lu]** :
   - la migration garde la phase courante du projet (`project-migration.ts:175`) ;
   - une phase neuve est insérée « à venir » (`core/phases.ts:109`) ;
   - seule la phase courante se décide (`:344`), et la suivante est celle d'après dans l'ordre (`:358`) : une phase placée avant n'est jamais rejointe ;
   - la clôture exige que toutes les phases soient passées (`:400`) ;
   - le plan ne bloque que la disparition de la phase courante (`domain/migration.ts:134-136`) et ne lit pas l'état des lignes `project_phases`.

   **Conséquence.** La clôture ne passe plus que par une **exception justifiée**, si la méthode la permet (`validateDecision`, `core/phases.ts:310-324`). Les 10 versions fournies qui ont des phases ont une clôture dérogeable (§2.7) : le chef de projet doit alors justifier une exception qui n'en est pas une. Si la clôture n'est pas dérogeable, ou si la méthode n'a pas de bloc `closure` (`def.closure?.derogable ?? false`, `:426`), **le refus est définitif**. P1 (clôture non dérogeable) : « Des prérequis ne sont pas remplis. », puis « La méthode n'autorise pas d'exception justifiée pour ce jalon. ». De plus, l'écran dit « Toutes les phases sont passées. Le projet peut être clôturé depuis la fiche projet. » (`PhasesTab.tsx:376`), ce qui est faux. C'est bloquant pour les lots de versionnement et de migration.
3. **[V, rejoué M1] Perte de donnée au retour arrière d'une migration.** La date prévue d'un jalon (`planned_end`) passe de 2027-03-01 à `null` (`project-migration.ts:33-39`, `:308-320`). C'est contraire au §25 (« ne jamais perdre »).

### Important

- **[V] Formats difficiles à migrer.**
  - `formatVersion` est un littéral, sans migration ;
  - les empreintes des versions publiées portent sur le JSON canonique (`methods.ts:127`) ;
  - les schémas stricts font refuser à un poste ancien une propriété ajoutée [H sur l'effet entre postes] ;
  - sept fichiers hors du Studio relisent toute la définition avec le schéma v1 strict ou figent la version de format (§12) ;
  - `method_versions` est répliquée et le `.posprojet` embarque la définition : une évolution du format touche la synchronisation, les fichiers de projet, les packs et les sauvegardes.
- **[V] Deux langages de « règles ».**
  - `Condition` de la méthode (`method.ts:94-123`, `conditions.ts:172`) ;
  - `RuleCondition` des Règles automatiques du Kanban (`domain/automation-rules.ts`).

  Les phrases des opérateurs sont aussi écrites deux fois (`conditions.ts:163-170` ; `condition-builder.ts:12-20`). [O] La bibliothèque de règles du §19 devra s'appuyer sur l'un des deux.
- **[V] Deux enveloppes de pack incohérentes.**
  - pack de méthode : empreinte sur `method` seulement, 5 Mo, aucune borne de nombre (`pack.ts:25`, `:54`) ;
  - pack d'éléments : empreinte sur toute l'enveloppe, bornes chiffrées (`core/packs/format.ts:14-15`, `:44-45`).
- **[V] Aucune borne de profondeur ni de nombre** sur les conditions, expressions et listes d'une méthode. Voir §8.
- **[V lu] Intégrité.**
  - une méthode importée est publiée avec des blocs de modules invalides (`methods.ts:385-386`, relu) ;
  - une règle « erreur » impossible passe la validation : la simulation ne fait qu'avertir (`simulation.ts:15`), et la publication ne la lance pas.
- **[V lu] Confidentialité (D-60 (14)).** Les textes des prérequis et le nombre de projets d'une méthode comptent des objets qu'un compte à lecture partielle ne lit pas, contre une garantie écrite dans le code (§8).
- **[V] Plan de migration aveugle** sur les phases, jalons, prérequis, réunions et règles. M2 (rejoué) : tous les types « kept », 0 champ, `blocking = []`, alors que des phases et des prérequis ont changé.
- **[V] Modèles documentaires liés à la clé sans version.** Ils sont perdus après le passage vers une copie (STU-5 b).
- **[V] Trois migrations SQL intégrées non figées :** `meetings.0004`, `meetings.0005` et `recordings.0010`. Hors Studio, mais contraire à la règle des migrations figées.

### Amélioration

- **[V] Trois outils « essayer » dans le même onglet** :
  - le rapport statique `simulateMethod` ;
  - l'élément d'exemple `runSandbox` ;
  - l'essai en mémoire (`DraftEditor.tsx:26-29`).

  La mission interdit de retirer l'existant : c'est une question de présentation [O].
- **[V] Deux listes de modules à aiguiller** : `module-blocks.ts:24` et le registre du dorsal (`workspace/manager.ts:118`).
- **[V] Lecture « par devinette » de l'intérieur des blocs** `modules.*` (`starter-items.ts:52-56`, `library.ts:55`).
- **[V] Un contrat qui dépend d'une implémentation** : `contracts/api/studio.ts:14` importe `core/studio/simulation`.
- **[V, inv. dette] Un cycle d'imports à l'exécution de 15 fichiers** entre le registre de l'interface et le Studio (`DraftEditor.tsx:34`). Il est sans effet aujourd'hui, car l'appel est tardif (`:706`). Aucun cycle n'existe dans `core/studio`, `core/methods`, `core/domain`, `core/packs` ou `core/contracts`.
- **[V] Doublons de règles** :
  - `ROLE_TYPES` (`method-validation.ts:206-213`) et `labels.ts:35-42` ;
  - `CATEGORY_LABELS` (`conditions.ts:132`) et `labels.ts:20-25`.
- **[V] Jargon visible** :
  - chemin technique des erreurs (`DraftEditor.tsx:116`) ;
  - « format project-os/method v1 » et « Clé » (`:580`) ;
  - bloc brut en JSON pour un bloc inattendu (`ModulesEditor.tsx:191`) ;
  - clés en `<code>` sur la plupart des écrans ;
  - messages zod en anglais (« Unrecognized key »).
- **[V] `canonicalJson` recalculé à chaque rendu** de l'éditeur (`DraftEditor.tsx:259`).
- **[H, non exécuté] Fermer l'application fait perdre un brouillon non enregistré.** Il n'y a ni gestionnaire `beforeunload` ou `close` (`main.ts:149`, `:280`), ni enregistrement automatique.

### Composants obsolètes

Méthode : marques `deprecated` du fichier de verrouillage [V lu, `package-lock.json`, 458 paquets] ; versions installées comparées aux dernières publiées [V exécuté, `npm view`, registre public, 2026-11-03, aucune écriture]. Classement : **Amélioration**, hors Studio.

- **Studio.** Aucune de ses dépendances n'est marquée obsolète : l'interface n'emploie que react et react-dom, le noyau zod (`scripts/dependency-scopes.mjs:3-9`).
- **5 paquets marqués `deprecated`**, tous dans la chaîne d'empaquetage, pas dans le code livré :
  - `glob` 7.2.3 et `inflight` 1.0.6 (via `@electron/asar` et `rimraf`) ;
  - `rimraf` 2.6.3 (via `electron-winstaller` → `temp`) ;
  - `boolean` 3.2.0 et `string-similarity` 4.0.4 (via `app-builder-lib` → `global-agent` → `roarr`).
- **Retards de version** (installée → dernière publiée) :
  - electron 44.7.0 → 45.2.1 ; la branche 44 a des correctifs jusqu'à 44.10.1. Ces correctifs ne sont pas lus ; ceux d'Electron portent souvent des correctifs de sécurité de Chromium [H] ;
  - electron-builder 26.15.3 → 26.18.0 ; vite 8.3.1 → 8.3.5 ; vitest 5.0.2 → 5.1.0 ; @playwright/test 1.63.0 → 1.64.1 ;
  - zod 4.6.5 → 4.6.7 ; react et react-dom 19.3.0 → 19.3.1 ; lucide-react 1.52.0 → 1.67.0 ; pdfjs-dist 6.4.299 → 6.5.438 ;
  - typescript 7.0.2 et esbuild 0.28.2 sont à jour.
- **Hors maintenance.** Aucun composant n'est relevé hors maintenance [H : la politique de support d'Electron n'est pas relue ici].
- **Non fait** [O] : aucun relevé des vulnérabilités connues des dépendances (par exemple `npm audit`).

---

## 8. Sécurité (§28, §29)

### Protections constatées [V lu]

- **Aucune exécution de code venu d'une méthode.** La seule occurrence de `new Function` est `src/main/extension-host/sandbox-page.ts:161` : elle concerne les extensions et tourne dans un Worker sous CSP `connect-src 'none'`.
- **Pas de XSS côté Studio.**
  - aucun `dangerouslySetInnerHTML` dans le Studio ;
  - CSP `script-src 'self'` (`src/renderer/index.html:7`) ;
  - `contextIsolation`, `sandbox`, sans `nodeIntegration`.
- **Chemins.** `requireAbsolute` et `refuseInsideDirectory` (`studio/packs.ts:34-35`) ; écriture atomique (`:52-60`).
- **Couche métier.**
  - la publication revalide (`methods.ts:422-435`) ;
  - une version publiée est immuable ;
  - l'empreinte est vérifiée à la première lecture de la session (§2.10) ;
  - l'import ne remplace jamais une version ;
  - l'empreinte de l'aperçu est comparée à l'import (`packs.ts:168-172`).
- **Erreur inattendue.** Elle est convertie en `INTERNAL`, sans arrêt du processus (`backend/api/dispatcher.ts:373-378`).
- **Droits dans le noyau** (`catalog.ts:183-192`, `:273-275`, relu).

### Défauts et risques

| Gravité | Constat |
|---|---|
| Important [V, inv. dette] | **Aucune borne de profondeur.** Une condition imbriquée sur 2 000 niveaux (environ 98 Kio, bien sous les 5 Mo) fait lever `RangeError` dans la validation et `parsePack`. Résultat : un refus `INTERNAL` incompréhensible. Une garde existe déjà mais ne sert qu'au fichier de projet : `findForbiddenKey` (profondeur 64, rejet de `__proto__` et `constructor`, `src/core/domain/project-file.ts:32`, relu). La borne IPC de 64 (`src/main/trust.ts:91`) ne couvre pas un fichier lu sur le disque. |
| Important [V lu] | **Aucune borne de nombre** sur les champs, types, options, transitions, phases, vues, contrôles et conditions (`method.ts:69`, `:148`, `:254`, `:256`, `:330`, `:335`, `:494-505`). `Condition.message` n'a pas de longueur maximale. |
| Important [V lu] | **L'empreinte du pack n'authentifie rien** : un SHA-256 sans secret se recalcule. Le message « Le pack a été modifié après son export » (`pack.ts:102-106`) promet davantage. L'auteur et la date sont hors empreinte (`:54`). |
| Important [V lu] | **Import publié malgré des blocs de modules invalides** (`methods.ts:385-386`). Le même chemin sert au fichier de projet (`projectfile/take.ts:176`, `apply.ts:74`). C'est contraire au §29. |
| Important [V lu ; garantie écrite non tenue] | **Prérequis : textes `detail` et drapeau `ok` calculés sur tous les éléments.** `all_items` écrit « N sur M conforme(s) » (`domain/phases.ts:48`) ; `min_items` écrit « N élément(s) pour M attendu(s) » (`:60`) ; `ok` est calculé sur tous les éléments (`:47`, `:59`). Seule la liste `failing` est filtrée selon les droits (`access/service.ts:1409-1411`). Or le texte des droits promet, pour les « contrôles des phases » : « un objet non lu n'est ni nommé ni compté » (`access/service.ts:155`). Un compte qui ne lit qu'une partie des éléments voit donc « Non rempli », une liste vide et un nombre qui révèle des éléments qu'il ne lit pas. Contraire à D-60 (14), « confirmée par le propriétaire » comme règle en vigueur (D-114, `DECISIONS.md:122`). Aucun essai ne le couvre. |
| Important [V lu ; écart probable avec D-60 (14), H] | **`projectCount`.** `methods.list` et `methods.get`, permis à tout compte (`catalog.ts:183-184`), rendent un `COUNT(*)` de **tous** les projets de la version (`core/methods.ts:49`, rendu `:83`), **corbeille comprise** : aucun filtre sur `projects.deleted_at` (`core.0013`). Aucun filtre d'accès ne le masque. Il est affiché par le catalogue (`StudioPage.tsx:318`), la fenêtre de dépréciation (`:115`), la page d'une version (`MethodViewer.tsx:267`) et la page des extensions (`ExtensionsPage.tsx:182`). L'événement `deprecated` le porte aussi (`methods.ts:474`). Le texte des droits range les méthodes parmi les « définitions de l'espace » non filtrées (`access/service.ts:155`), mais un nombre de projets n'est pas une définition. Compter ou non les projets à la corbeille est à dire [O]. |
| Important [V lu] | **`deleteDraft` est définitif** (`methods.ts:336`). Ce droit d'écriture est accordé au préréglage « Responsable de projet » sur tout brouillon, sans notion de propriétaire. À confronter à D-64 (1) (H6). |
| Amélioration [V, inv. dette] | **`sortKeys` ignore une clé propre `__proto__`** (`canonical.ts:12`) : « même empreinte » ne garantit pas « même contenu » dans un bloc ouvert, par exemple un élément de départ. |
| Amélioration [V lu] | **Contrôles levés au rejeu d'un autre poste** (`methods.ts:237`, `:312`, `:408`, `:426-427`). C'est voulu, mais c'est une surface d'attaque si un pair est hostile. |
| Amélioration [V lu] | **Chemin local complet**, avec le nom d'utilisateur, inscrit au Journal de l'export (`studio/packs.ts:65-67`). |
| Amélioration [V lu] | **Fenêtre de course** entre la mesure de taille et la lecture du fichier (`packs.ts:76-81`). |
| Amélioration [V, inv. dette] | **Export sans borne alors que l'import est borné.** L'export n'a aucune borne de taille ; l'import est limité à 5 Mo, et le JSON indenté grossit de 2,4 à 2,8 fois. Un pack exporté peut donc être refusé à l'import. |

Moteur de règles : l'inventaire du marché technique (licences lues, `comp/lic/`) conclut qu'il faut **garder le moteur existant**. Les solutions écartées et leurs raisons :

| Composant | Licence | Raison |
|---|---|---|
| json-logic-js | MIT | Aucun motif d'échec, égalité lâche, prototype exposé |
| json-logic-engine | MIT | Compile par `globalThis.eval`, contraire à la CSP et au §28 |
| json-rules-engine | ISC | Asynchrone, et ajoute un second langage d'expressions |
| Node-RED | Apache-2.0 | C'est un serveur : 437 paquets de dépendances, 41 alertes, licences hors liste permise |

---

## 9. Performance (§33)

**Mesuré dans le noyau** [V, inv. dette, `perf-resultats.txt`, non relancé] : Node 22.22, 4 cœurs, vrais types et fonctions du noyau. Jeu de mesure : 30 phases, 200 livrables, 100 règles, 50 types de réunion, 50 éléments de départ, 4 niveaux de criticité des risques. Deux variantes :
- **A**, 165 Kio : 11 types, **260 prérequis** ;
- **B**, 282 Kio : 210 types, **30 prérequis**.

| Opération | A | B |
|---|---|---|
| Validation de la méthode | 24,6 ms | 21,1 ms |
| Simulation | 2,6 ms | 4,0 ms |
| Publication métier | 28,5 ms | 36,7 ms |
| `parsePack` | 28,6 ms | 32,3 ms |
| `evaluateMilestone` × 30 jalons + clôture, 4 000 éléments | **756 ms** | 5,7 ms |

- **Calcul des jalons.** Le coût suit le nombre de **prérequis × éléments candidats**, pas la recherche des types : A (11 types, 260 prérequis) prend 756 ms, B (210 types, 30 prérequis) 5,7 ms. Si les recherches linéaires `findType` et `findState` (`domain/phases.ts:39-58`, `method-model.ts:6-19`) dominaient, B serait la plus lente. Ces mesures ne justifient donc pas de remplacer ces recherches [H, à mesurer par un banc].
- **Usage réel.** `evaluateMilestone` n'a qu'un appelant (`core/phases.ts:126`), qui évalue un seul jalon par appel : la phase courante (`:142`), la décision (`:347`) ou la clôture (`:401`). Les 756 ms couvrent 31 évaluations : un jalon de A sur 4 000 éléments prend environ 24 ms [H, 756 / 31, extrapolé, non mesuré].
- **Méthode hostile.** Une méthode de 9,8 Mio se valide en 373 ms, pendant lesquels le processus principal reste bloqué.
- **Conditions.** 20 000 évaluations prennent 38,5 ms (inv. marché technique).
- **Non mesuré** [O] : ouverture du Studio, déplacement d'une phase à l'écran, ouverture d'un projet complexe, un jalon seul. Il faudrait lancer Electron, or la construction e2e écrit dans `dist/` du dépôt. Aucun script de mesure à l'écran n'existe, ni aucun essai de performance du moteur dans `tests/`.

---

## 10. Essais existants (§36 à §40)

**Fichiers** [V, `eecede93`] : `tests/unit` 370, `tests/unit-web` 210, `tests/integration` 618, `tests/e2e` 221, `tests/qualite` 17 (hors `verify`). Au total, environ 11 230 cas à `81a2546e` (inv. dette). Le dossier `tests/security` ne contient que des charges d'essai des extensions.

**Ce qui vise le Studio** (inv. dette, comptage des imports) :
- 37 fichiers importent `core/studio` (environ 344 cas) ;
- 107 importent `core/methods` ;
- 25 importent `method-validation` ;
- 13 appellent `studio.*` ;
- 38 appellent la migration ;
- aucun n'importe directement `backend/modules/studio`.

**e2e qui passent par le Studio** [V grep] : les 15 fichiers nommés (§0), plus **au moins 9 autres qui ouvrent l'éditeur** (marqueurs « Enregistrer le brouillon », « Retour au catalogue », « Créer le brouillon », « Publier définitivement ») : `dashboard`, `milestone-suggestion`, `phase-roles`, `pil-champ-personne`, `project-form`, `transition-scope`, `ux-gains-rapides`, `view-columns`, `workflow-models`. La non-régression d'un changement de l'éditeur porte donc sur au moins 24 fichiers e2e.

**Ampleur** (inv. moteur) : 576 fichiers d'essais citent une méthode fournie, dont 49 `builtin.phases`. Le mot « étape », tous sens confondus, figure dans 147 fichiers source et 397 fichiers d'essais [V grep].

**Exécutions de la Phase 0**

| Qui | Quoi | Résultat |
|---|---|---|
| inv. architecture | 6 fichiers ciblés (empreintes, bibliothèque, Studio, méthodes, packs) | 215 réussis, 1 ignoré |
| inv. moteur | 19 fichiers du moteur | 194 sur 194 |
| inv. dette | 28 fichiers | 361 sur 361 |
| inv. marché technique | 5 fichiers | 69 sur 69 |
| inv. écrans | 14 fichiers e2e du Studio, Linux, sur un instantané de la tête | 25 sur 25 en 2,8 min, après une première passe en échec d'environnement (« Socket path too long ») |
| Sondes P1 à P5 (inv. moteur ; **rejouées à `eecede93`**) | moteur et service des phases | P1 à P4 ont des assertions ; **P5 n'en a pas**. Valeurs ci-dessous. |
| Sondes M1 à M4 (inv. modèle ; **rejouées**) | versions et migration | **Aucune assertion** : « 4 réussites » ne prouve rien. Valeurs ci-dessous. |
| Sondes R1, R2 (relecture adversariale ; **rejouées**) | impasses de clôture hors P1 | Aucune assertion. Valeurs au §7. |

**Valeurs relevées en rejouant** (`TMPDIR` et cache dans le dossier de travail ; `git status` identique, `node_modules/.vite` inchangé) :
- **P1** : plan `blocking = []`, `dataLoss = []` ; après les décisions, etude reste « à venir », phase courante nulle ; clôture `phasesComplete = false`, `canClose = false`, `derogable = false` ; `projects.close` : « Des prérequis ne sont pas remplis. » (VALIDATION), puis par exception : « La méthode n'autorise pas d'exception justifiée pour ce jalon. » (FORBIDDEN).
- **P2** : `all_items` sans élément → `ok: true`, « Aucun élément concerné. ».
- **P3** : validation `ok = true` ; seule la simulation signale « ne peut jamais être rempli … ne propose pas l'option « faute_de_frappe » ». **La publication n'est pas exécutée** : qu'elle passe est déduit de `methods.ts:418-451`, qui revalide sans lancer la simulation.
- **P4** : validation `ok = false` : « Le prérequis … utilise un champ inconnu : criticite_projet. ».
- **P5** : validation `ok = false` : « Le contrôle « r » utilise un champ inconnu : category. » ; `evaluateRules` sans catégorie → aucune erreur.
- **M1** : `planned_end` de « realisation » : 2027-03-01 avant, 2027-03-01 après migration, `null` après retour arrière.
- **M2** : copie `user.ma_methode` 1.0.0, `derivedFromKey = builtin.phases` ; après publication de 1.1.0, le projet reste en 1.0.0 ; plan : six types « kept », 0 champ, `blocking = []` ; brouillon 1.2.0 tiré de 1.0.0, même contenu hors version ; l'enregistrement rendu n'a aucun champ d'auteur.
- **M3** : le brouillon abandonné n'est plus listé (`user.brouillon_jete`).
- **M4** : `updateDraft` sur une version publiée → `IMMUTABLE` ; statut après dépréciation `deprecated`.
- **R1, R2** : voir §7, bloquant 2.

- La suite complète vitest et l'e2e complet n'ont pas été relancés pour ce document. Dernier résultat complet consigné : « e2e complets 455 réussis, 6 ignorés, 0 échec » (D-134).
- **Rien n'a été essayé sous Windows**, et aucune recette humaine n'a eu lieu (O-STU-5).

**Ce que les essais figent** (comportements à ne pas casser sans décision) :
- première phase active, refus = on reste dans la phase, dérogation seulement si elle est déclarée (`integration/phases.test.ts`) ;
- empreintes des méthodes fournies et de la bibliothèque ;
- parité de l'essai avec le moteur ;
- condition `linked` interdite hors des transitions ;
- immuabilité ;
- projet resté en 1.0.0 après la publication de 1.1.0 (`integration/studio.test.ts:189-220`, §37 couvert).

**Zones sans essai** [V, inv. dette] :
- 13 écrans du Studio n'ont aucun essai unitaire direct, dont ConditionsEditor, MilestoneEditor, TypesEditor, PackDialogs, StudioPage et MethodViewer ;
- aucun essai de profondeur, de `__proto__` dans un pack de méthode, de pack de plus de 5 Mo, ni de fermeture pendant une modification ;
- aucun essai D-60 (14) sur `detail`, `ok` ou `projectCount` ;
- aucun essai de clôture après une migration qui réordonne ou ajoute des phases ;
- la criticité de projet est sans essai, puisque le concept n'existe pas ;
- §39 : aucun parcours automatique unique des 20 étapes ; les briques existent en e2e [H].

---

## 11. Chantiers, décisions du propriétaire et branches non intégrées

### 11.1 Décisions du propriétaire qui touchent le Studio [D]

| Code | Contenu | Source |
|---|---|---|
| D-03 | Méthodologies fournies mais totalement personnalisables | `DECISIONS.md:11` |
| D-09 | Exempleville = configuration possible ; aucune phase ou règle Exempleville dans le noyau | `:17` |
| D-18 | Aucun seuil ni cycle imposé (R-06, R-07) ; packs d'utilisateurs sans appartenance obligatoire (R-15) | `:26` |
| D-36 | Le pack SCR-P reste en brouillon non validé | `:44` |
| D-59 | Simple et clair | `:67` |
| D-60 (14), par D-114 | « La règle en vigueur » : un compte à lecture partielle n'apprend rien d'un objet qu'il ne lit pas. D-60 est un choix d'ORCH ; D-114 la note **confirmée par le propriétaire**. | `:68`, `:122` |
| D-61 | Un poste, un écrivain (relais par paquet) | `:69` |
| D-62 | Essai Windows à la fin | `:70` |
| D-64 (1) | « Archiver » : un seul mot, restaurable, pas de suppression définitive (« D-60 (2) maintenu », choix d'ORCH confirmé). Décidé pour le Kanban. | `:72` |
| D-64 (3) | Colonnes libres partout : « la méthode ne prend pas en compte les tableaux du Kanban, c'est le chef de projet qui s'organise comme il le souhaite ». C'est la seule part du propriétaire dans ce point. | `:72` |
| D-66, D-69 | Le Kanban est facultatif et ne fait jamais avancer le projet | `:74`, `:77` |
| D-132 (2) | « Partout dans le produit on compte que les jours de travail » | `:140` |
| D-133 | Mission confirmée. Rappel : Exempleville reste un pack facultatif. | `:141` |
| REV-PI-4 | Méthodes complètes et réputées (ITIL, PRINCE2, agile…) | `REVUE_2026-10-20.md:117` |
| REV-ST-1 | Changement de méthode : « vers une copie de sa méthode » | `REVUE_2026-10-20.md:147` |
| REV-ST-2 | Droits du Studio : « laisser le choix mais de base suit tes recommandation » | `REVUE_2026-10-20.md:148` |
| REV-ST-3 a à g | « Tout acter », dont (b) **boutons absents sans droit** | `REVUE_2026-10-20.md:149` |
| Q-STU-1 à Q-STU-7 | Mentions des marques, les huit méthodes, valeurs d'exemple, éléments décochables, types propres, bibliothèque **sur demande**, relecture par l'IA | `DECISIONS.md:352-358` |
| RC-2, RC-3 | « on a surement plus besoin de droit » ; équipe et connecteurs arrêtés | `RECADRAGE_2026-10-25.md:15-16` |
| RC-4, RC-23 | Trois cas d'accès : chacun modifie ses projets, relais en modification ou en lecture, PMO ou DSI en lecture sur tout ; le N+1 voit les projets de son équipe en lecture seule | `RECADRAGE_2026-10-25.md:17`, `:128` |

**Ce qui n'est pas une décision du propriétaire [C]** :
- D-60 dans son ensemble : « choix d'ORCH, réversibles » (`DECISIONS.md:68`), sauf les points confirmés ensuite ; D-60 (13) (E1 lancé par ORCH, « STU en pause ») ;
- dans D-64, la phrase « les étapes de la méthode et leurs règles de passage ne disparaissent pas » : elle est dans la partie « Proposition d'ORCH » (`:72`) ;
- D-73 : résultat d'intégration de K-LIBRE ; l'expression « volet « Statut » de la fiche » vient d'ORCH (`:81`) ;
- le glossaire d'A1 et `GLOSSAIRE_METHODES.md` : « Statut provisoire : ces choix sont ceux d'ORCH … le propriétaire n'a pas encore relu » (`GLOSSAIRE.md:46-47`) ; « le propriétaire ne les a pas relus » (`GLOSSAIRE_METHODES.md:4`). Le mot « étape » pour l'état d'une carte y est « proposé » (`GLOSSAIRE.md:10`) ;
- A7 : proposition de la coordination (« Ne rien construire tant qu'une source officielle n'est pas désignée », colonne « Proposition de la coordination », `ANALYSE.md:116`, `:124`). Le registre l'a classée R-15 « reporté » (`REGISTRE_DECISIONS.md:1056`) ;
- la lecture « stu-T2b sans objet v1 » (`RECADRAGE_2026-10-25.md:28`, « Lecture de la coordination »).

### 11.2 Chantiers [V]

| Chantier | État au registre | Livré | Reste |
|---|---|---|---|
| B (Studio v1) | clos (ligne 59) | Catalogue, éditeurs, simulation, bac d'essai, pack v1, formules guidées | — |
| G (Studio 2) | « actif » (ligne 64), aucune session en cours | Formulaires, blocs de modules, impact documentaire, packs d'éléments | Appel côté extensions (part de N) |
| STU | « actif » (ligne 92), **à l'arrêt depuis le 2026-10-25** | T1, C1, T3a/b, T7, T7-b, T2a, T6, C2, T4 (non finie), T4-c, T5a | T2b (`UC13.boutons-droits`, « prévu », ligne 533) ; T5b (`UC13.brouillon-conflit`, « en développement », ligne 535, dépend de SD, arrêté par RC-3) ; STU-5 b ; O-STU-1 à O-STU-13 |
| E1 | clos | Assistant, essai, mots simples | Phases et jalons dans l'assistant (« à décider après usage ») |
| A2, D1B/TL1, M1, SCR-F5, SCR-P, DOC-3, SCR-A1 | clos ou intégrés | Type Document, tableau libre, mots du moteur, sélecteur e2e, pack brouillon, réplication des packs, condition `linked` | `UC10.mots-moteur` non inscrit ; `UC42.replication-packs` est resté « prévu » (ligne 587) |
| COORD | actif (ligne 78) | **Responsable du contrat `method.ts`**, du noyau et des fichiers du Studio (CTRL-10) | — |
| UC08, SEC | « actifs » (lignes 89, 91) | — | Tiennent `access/service.ts` (voir §11.3) |

### 11.3 Branches non intégrées [V]

- `chantier-stu-studio-methodes` : 1 commit absent de l'intégration, `2e95846c` « PAUSE », qui ne touche que la fiche.
- `a2-methodes-document`, `doc-3-packs`, `e1-methode-guidee`, `scr-a1c-packs`, `scr-f5-e2e-studio`, `scr-p-pack-brouillon`, `m1-mots-moteur*` : 0 commit absent.
- `chantier-b-studio` et `chantier-g-studio-2` : pas de base commune dans ce clone superficiel. Leurs fonctions sont présentes sur la tête : fichiers et commits de fusion `d8c6f531`, `0f3b248`, `66c9be8`, `89561c8`.
- `d3-ancien-d66-abandonne` : abandonnée.
- **`chantier-uc08-visibilite`** (hors Studio, même principe que D-60 (14)) : commit `abc36fbd` « PAUSE (non livré) — uc08-LST : construite et vérifiée par le constructeur, NON relue (une liste ne rend que ce que le compte lit) ». +403 lignes sur `src/backend/modules/access/service.ts` depuis la base commune `8df60d85`. Elle ne touche ni `projectCount`, ni `methods.*`, ni les contrôles des phases [V grep sur le diff]. Toute correction D-60 (14) du Studio dans ce fichier doit d'abord régler son sort.
- **Aucune implémentation concurrente du Studio en attente.** Aucune extension de `method.ts`, aucune bibliothèque de règles, de frise ni de graphe dans les branches (inv. chantiers, codé en dur, marché technique).

---

## 12. Contraintes

- **[D] Garde-fous de la maison.** Aucune règle Exempleville dans le noyau (D-09, D-133) ; `Expression_Besoin` ne revient pas (garde `tests/unit/stu-bibliotheque.test.ts:116-118`) ; aucune dépendance obligatoire à un serveur, un cloud ou une IA ; aucune validation officielle prise à la place d'un humain.
- **[D] Interdits de la mission (§49).** Ne supprimer aucune fonction existante ; ne pas commencer par un canvas ; ne pas exposer le JSON ; ne pas faire avancer le projet par le Kanban (D-66, D-69). À garder :
  - la bibliothèque `pret.*` et les éléments de départ ;
  - l'éditeur des jalons ;
  - le changement vers une copie ;
  - `baseChecksum` ;
  - l'export anonyme et l'import partagé ;
  - l'assistant, l'essai, la simulation et le bac d'essai ;
  - les deux sortes de packs ;
  - l'impact documentaire ;
  - les formules guidées ;
  - la méthode à 0 étape.
- **[V] Un seul responsable par contrat.** `method.ts` et le noyau sont à COORD (registre, ligne 78). Toute évolution du format passe par la procédure de contrôle des chevauchements (`docs/chantiers/controle/PROCEDURE.md`).
- **[V] Consommateurs du format v1 hors du Studio** (grep `MethodDefinitionSchema` et `METHOD_FORMAT_VERSION`) :
  - relisent toute la définition avec le schéma strict : `risks/config.ts:114`, `finance/config.ts:132`, `core/projects.ts:61`, `domain/method-validation.ts:35`, `core/methods.ts:299` ;
  - figent la version de format 1 : `extensions/manifest.ts:55`, `extensions/service.ts:2280`, `packs/format.ts:142`, `core/studio/guided.ts:636`, `core/methods.ts:55`.

  Une évolution du format touche ces fichiers, dont plusieurs relèvent d'autres responsables.
- **[V] Immuabilité.** Les versions publiées et les méthodes fournies sont figées par empreinte. Une évolution est une nouvelle version, jamais une correction en place ; les 1.0.0 restent dans les espaces et dans les packs exportés.
- **[V] Compatibilité entre postes.** `method_versions` et `project_phases` sont répliquées ; les schémas sont stricts ; le `.posprojet` embarque la définition.
- **[V] Ampleur de la non-régression.** 576 fichiers d'essais citent une méthode fournie ; au moins 24 fichiers e2e passent par le Studio (§10).
- **[V] Politique de dépendances.** Règles 0 à 4 de `docs/DEPENDENCIES.md:171-181` ; liste `PERMISSIVE` (`scripts/licences-lib.mjs:6`) ; interface limitée à react et react-dom.
- **[V] Environnement d'essai.** e2e sous Linux seulement ; chemin du dossier temporaire limité (« Socket path too long ») ; Windows à la fin (D-62).

---

## 13. Risques

| Gravité | Risque |
|---|---|
| Élevé [V] | Phase devenue inatteignable après une migration (P1, R1, R2) : clôture par une exception qui n'en est pas une, ou impossible ; perte de date prévue (M1). À corriger avant d'ouvrir largement les nouvelles versions de méthode. |
| Élevé [V] | Méthode DSI sans source : appliquer §41 à la lettre ferait inventer des règles d'après une archive (interdit par `CLAUDE.md`) ou les coder dans le noyau (D-09). L'archive FPD V1.96.0 n'est pas dans le dépôt et contient un mot de passe administrateur par défaut (`COMPARAISON_FPD_V19600_2026-10-25.md:3-5`). Une source candidate existe dans l'environnement de travail du propriétaire, hors dépôt : la compétence « methodo-projet » (« Méthodologie projet IT en 10 phases de la DSI Mairie de Exempleville ») [V : liste des compétences de la session ; contenu non lu]. Elle ne vaut source que si le propriétaire la désigne. |
| Élevé [V] | Collision « Étape » : la mission dit « Étape » pour les grandes étapes, l'écran dit « Étapes » pour l'avancement d'une carte. Changer le mot de la carte touche des textes dans de nombreux fichiers (147 fichiers source et 397 fichiers d'essais contiennent « étape », tous sens confondus), le glossaire proposé par ORCH (`GLOSSAIRE_METHODES.md:12`, jamais relu par le propriétaire) et les textes du Kanban. « Statut » et « Avancement » ont déjà d'autres sens à l'écran (§1, point 8). Ne rien changer contredit le §4. |
| Élevé [V] | Évolution du format de méthode (livrable, réunion rattachée, gravité par point, criticité, règles conditionnelles) : contrat partagé, schémas stricts, empreintes, réplication, `.posprojet`, consommateurs hors Studio (§12). Il faut un lot de contrat unique, à responsable unique, avant tout module dépendant. |
| Moyen [V] | Collision « Règle » avec les Règles automatiques du Kanban (T12), qui portent la consigne « jamais « règles » seul » (`kanban-rules-messages.ts:3`). Une phrase « Si… alors… » identique pour deux notions différentes prêtera à confusion. |
| Moyen [V] | Pack hostile peu volumineux (au moins 2 000 niveaux) : refus `INTERNAL` incompréhensible. Bloc de module invalide figé dans une version importée. |
| Moyen [V lu] | D-60 (14) : les textes des prérequis et `projectCount` révèlent des éléments ou des projets qu'un compte ne lit pas (§8). La branche non intégrée uc08-LST tient le même fichier (§11.3). |
| Moyen [V] | Perte définitive d'un brouillon abandonné, en tension avec D-64 (1) (H6). |
| Moyen [V] | Registre : STU et G sont « actifs » sans session, et STU détient encore des fichiers en propre (`library/**`, `milestone-editing.ts`, `MilestoneEditor.tsx`…). Un nouveau chantier Studio déclencherait `ATTRIBUTION_DOUBLE` ou `RESPONSABLE_CLOS` sans transfert préalable. |
| Moyen [H] | « Lecture qui écrit » : `phases.overview` écrit dans une table répliquée. Effet entre postes non vérifié (D-61). Le portefeuille lit la même table sans passer par `sync()`. |
| Moyen [V] | Noms de marques dans des versions immuables, avis juridique en attente. |
| Faible [V] | Calcul des jalons proportionnel aux prérequis × éléments ; dorsal dans le processus principal. |
| Faible [V] | Documentation périmée (§2.16) : un nouveau chantier pourrait raisonner sur un état faux. |
| Faible [V] | Contenu métier des huit méthodes jamais relu par un humain (Q-STU-7 « Relecture par l'IA suffit »). À rappeler si elles servent de référence. |
| Faible [V] | Composants en retard de version, dont Electron (§7) ; aucun relevé de vulnérabilités des dépendances. |

---

## 14. Écarts avec la cible (mission §-par-§)

| § | Attente | État | Écart principal (fichier:ligne) |
|---|---|---|---|
| §1 | Une méthode est une donnée ; le moteur ne dépend ni du nombre ni du nom des phases et jalons ; méthode DSI = référence fournie | **Partiel** | Aucun nom ni code DSI dans le moteur [V]. En revanche : un jalon par phase, phases linéaires (`core/phases.ts:358`) ; méthode DSI absente ; méthode recommandée figée sur `builtin.simple` (`NewProjectWizard.tsx:24`). |
| §2 | Aucun JSON, identifiant ou syntaxe visible | **Partiel** | Clés en `<code>`, chemins d'erreur (`DraftEditor.tsx:116`), format (`:580`), messages zod en anglais. |
| §3 | Simple par défaut, divulgation progressive | **Partiel** | 9 onglets d'emblée (`DraftEditor.tsx:40-50`) ; l'assistant ne crée ni étape ni validation (`guided.ts:644`). |
| §4 | Vocabulaire simple | **Écart** | Neuf collisions (Étape, Statut, Avancement, Règle, Jalon / Point de validation, Archiver / Déprécier, Clôture, Pack, Simulation / Essayer) ; jargon visible. |
| §5-§6 | Inventaire avant de coder | **En cours** | Ce document ; `STUDIO_TARGET_ARCHITECTURE.md`, `STUDIO_IMPLEMENTATION_PLAN.md` et `STUDIO_PARCOURS.md` à ranger et à mettre en cohérence (§59). |
| §6.3 | Dette, dont composants obsolètes | **Fait (noyau)** | §7 ; vulnérabilités des dépendances non relevées [O]. |
| §7 | Objets du Studio | **Partiel** | Voir §4.8. |
| §8-§9 | Études des solutions et propriété intellectuelle | **Partiel** | Marché UX : WebFetch refusé par le réseau ; contenus marqués [W] (résumés de recherche, **pages non vérifiées**). Marché technique : 15 fichiers de licence lus dans les paquets (`comp/lic/`). Les études ne sont **pas dans le dépôt** : elles n'existent que dans le dossier temporaire de session (annexe B). Ni fiche par solution selon §8 (mécanismes, à ne pas reproduire, transposable, licence), ni fiche par composant selon §9 (projet, URL, licence, version, usage, contraintes, obligations de redistribution). Aucun code repris. |
| §10 | Architecture cible | **À faire** | — |
| §11 | Modèle générique, versionné, migrable ; `schemaVersion` et `methodVersion` séparés | **Partiel** | Séparation déjà faite (`formatVersion` / `version`) ; aucune migration de définition (`method.ts:9-11`) ; permissions hors méthode (ADR-R7, voulu). |
| §12 | Identifiants stables indépendants du nom | **Partiel** | Stables après création, mais dérivés du libellé ; prérequis et transitions sans clé ; clé de méthode non universelle. |
| §13 | Galerie | **Partiel** | Tableau ; ni « Utiliser » ni section « archivées » (`StudioPage.tsx:278-356`). |
| §14 | Quatre chemins, « Adapter » recommandé | **Partiel** | Les quatre existent, mais l'assistant est le bouton principal (`StudioPage.tsx:267-269`) ; pas d'import depuis un document. |
| §15 | Questions métier, brouillon jamais publié | **Partiel** | Brouillon jamais publié : oui. Questions 2, 3 (grandes étapes), 4, 6, 7 et 8 : non. |
| §16 | Frise ; ajout, déplacement, duplication, renommage, suppression contrôlée | **Partiel** | Pas de frise ni de duplication ; « Retirer » sans confirmation (`ViewsPhasesEditor.tsx:373`). |
| §17 | Panneau d'étape : documents, validations, réunions, « Plus d'options » | **Partiel** | Livrables = types ; réunions dans l'onglet Modules ; pas de « Plus d'options ». |
| §18 | Règles SI / ALORS en phrases | **Absent** | Aucun effet « devient obligatoire » ; combinateur unique. |
| §19 | Bibliothèque de règles | **Absent** | — |
| §20 | Mode graphique préparé, non prioritaire | **Conforme (absent)** | [P] Si un jour : @xyflow/react + dagre, licence MIT (inv. marché technique), sans positions dans la définition. Candidats, à présenter au propriétaire avant toute adoption. |
| §21 | Essayer avec des réponses de scénario, comparer | **Partiel** | Essai des cartes seulement (`trial.ts:11-13`). |
| §22 | Bloquants, avertissements, synthèse, problèmes cliquables | **Partiel** | Contrôles manquants ; pas de synthèse ; problèmes non cliquables dans la fenêtre de publication. |
| §23 | Brouillon / Publiée / Archivée | **Partiel** | « Dépréciée » par version ; brouillon effacé (`methods.ts:336`). |
| §24 | Le projet garde sa version | **Présent** | — |
| §25 | Différences avant migration ; rien n'est perdu | **Partiel + défauts** | Phases, jalons, réunions et règles non comparés ; M1 (perte) ; P1, R1, R2 (phase devenue inatteignable). |
| §26 | Nouvelle version depuis une ancienne | **Présent (données)** | Accessible seulement depuis la page de la version. |
| §27 | Format portable avec dépendances et documents | **Partiel** | `dependencies` vide ; modèles non transportés ; filiation perdue. |
| §28 | Moteur contrôlé, entrées validées, droits | **Partiel** | Aucun `eval` [V] ; profondeur et nombre non bornés ; empreinte du pack non signée ; boutons montrés sans droit, contre REV-ST-3 (b) ; fuites D-60 (14). |
| §29 | Méthode invalide impossible à publier | **Partiel** | Import avec blocs invalides ; prérequis impossible validé (publication déduite). |
| §30 | Sauvegarde et restauration | **[H] couvert** | Restauration propre au Studio non essayée [O]. |
| §31-§32 | Accessibilité, petit écran | **Non inventorié [O]** | — |
| §33 | Performance | **Partiel** | Noyau mesuré ; écran et jalon seul non mesurés. |
| §34-§35 | Plan par lots | **À faire** | — |
| §36-§37 | Essais unitaires et d'intégration | **Partiel** | §37 couvert (`integration/studio.test.ts:189-220`) ; 13 écrans sans essai direct. |
| §38 | Non-régression de la méthode DSI | **Impossible aujourd'hui** | Ni méthode ni résultats de référence (aucune source désignée). |
| §39 | Scénario de recette en 20 étapes | **Absent [H]** | Briques e2e seulement. |
| §40 | Robustesse | **Partiel** | Import corrompu et version future couverts (`studio.test.ts:136`, `studio-pack-editing.test.ts:58`) ; fermeture, volume et profondeur non couverts ; une méthode vide est publiable [O]. |
| §41 | Migrer la méthode DSI depuis les sources | **Bloqué** | Aucune source désignée (R-15 « reporté »). |
| §45 | Recette finale réelle | **Jamais faite** | Ni recette humaine, ni Windows, ni deux vrais PC (O-STU-5). |
| §49 | Ne rien supprimer, pas de BPMN, pas de JSON | **Respecté, sauf JSON** | JSON d'un bloc inattendu (`ModulesEditor.tsx:191`) ; clés visibles. |
| §50 | Arbitrage des décisions difficiles à défaire | **Questions posées** | Trois questions ; hypothèses en annexe A. |
| §52 | `STUDIO_ARCHITECTURE.md` à jour | **Absent** | `ARCHITECTURE.md` est en partie périmé (§2.16). |
| §53 | Traçabilité | **Partiel** | Sondes et études de la Phase 0 hors du dépôt : à ranger ou à convertir en essais (annexe B). |

---

## Annexe A — Hypothèses retenues (§50) et points ouverts

**Hypothèses** : décisions mineures et réversibles, prises pour avancer. Aucune n'est appliquée dans le code.

- **H1 — « Règle ».**
  - À l'écran du Studio, on écrira « Règle de la méthode » ou on emploiera la phrase « Si… alors… », jamais « règle » seul. C'est la consigne déjà écrite pour le Kanban (`kanban-rules-messages.ts:3`).
  - Le nom de module `rules` reste aux Règles automatiques (T12).
  - Les « Contrôles de cohérence » gardent leur nom.
- **H2 — Forme de la méthode DSI.** Une fois sa source désignée, la méthode DSI sera livrée comme **donnée**, jamais comme une règle du noyau (D-09, rappel de D-133), proposée sur demande (Q-STU-6). Deux canaux existent, aux conséquences différentes [V lu] :
  - une entrée de bibliothèque `pret.*` : compilée dans le logiciel ; pas de nouvelle version sous la même clé, seulement une copie (`methods.ts:237`, `:244`) ; un projet qui la porte est refusé par un poste dont le logiciel n'a pas la même entrée (`verify.ts:306-312`) ;
  - un fichier de méthode à clé non réservée, importé : il évolue par nouvelles versions et voyage avec le projet.

  Le choix revient au propriétaire (question « Méthode DSI » de l'architecture cible), seulement si une source est désignée. [O] En faire la méthode proposée par défaut reste au propriétaire.
- **H3 — Versions.** `formatVersion` tient lieu de `schemaVersion`, et `version` de `methodVersion`. Rien n'est renommé.
- **H4 — Droits à l'écran.** On applique **REV-ST-3 (b) [D]** : un bouton dont le compte n'a pas le droit est **absent** (« Tout acter », `REVUE_2026-10-20.md:149`). Le noyau garde les droits actuels (REV-ST-2 [D]). Raisons :
  - RC-2 [D] (« on a surement plus besoin de droit ») ne retire aucun droit existant, et RC-4 et RC-23 [D] gardent des comptes en lecture seule (relais, PMO ou DSI, N+1) : un tel compte ne doit voir ni « Publier » ni « Déprécier » ;
  - si un jour tous les comptes reçoivent tous les droits, la règle ne masque rien : elle reste juste quelle que soit la portée de RC-2 ;
  - la lecture « stu-T2b sans objet v1 » est de la coordination [C], pas du propriétaire : elle règle une priorité, pas le comportement.

  Le point ouvert précédent (« REV-ST-2 et RC-2 se contredisent ») est fermé pour le Studio. La portée de RC-2 sur la grille des droits en général reste un point du recadrage (« à vérifier par un essai », `RECADRAGE_2026-10-25.md:28`), hors Studio.
- **H5 — Contrôles à la publication.** Les prérequis de jalon impossibles deviennent bloquants à la publication. C'est un durcissement : il ne change aucune version publiée. [P], à confirmer dans `STUDIO_TARGET_ARCHITECTURE.md`.
- **H6 — « Archiver » au Studio.**
  - Le renommage « Déprécier… » → « Archiver… », « Dépréciée » → « Archivée », « Remettre en service » → « Restaurer » **applique la mission** (§4 « Archiver », §13 « archiver » et « méthodes archivées », §23 « Archivée »), confirmée par D-133 [D]. Ce n'est pas une hypothèse.
  - L'abandon d'un brouillon devient un **archivage restaurable** au lieu d'un effacement : c'est l'extension au Studio de D-64 (1) [D, décidé pour le Kanban] [H]. Réversible : une colonne nulle par défaut, et un brouillon archivé peut toujours être effacé plus tard si le propriétaire le demande.
  - Coûts à traiter par la cible et le plan [V lu] : la ligne archivée garde sa clé primaire (`method_key`, `version`) ; recréer la même version est refusé (`methods.ts:261-263`) ; la numérotation compte toutes les lignes (`:247-248`) et sauterait une version ; importer la même clé et la même version est refusé « avec un contenu différent » (`:362-368`) alors que la personne ne voit aucun brouillon ; un `.posprojet` est refusé par « publiez-la ou supprimez-la » (`verify.ts:315`), ce qui ne serait plus possible ; au rejeu, un poste ancien effacerait.

**Points ouverts** [O] :
- portée de D-132 (2) (jours de travail) sur la durée indicative des phases (`method.ts:403`, jours calendaires) ;
- contrôle des présences : universel ou option de la méthode ?
- quels types comptent dans l'avancement ?
- libellés des décisions de jalon (par exemple GO / NO GO) ;
- clôture ou transfert de STU et de G au registre avant tout lot ;
- trois migrations à figer dans `migrations-frozen.test.ts` ;
- essais D-60 (14) sur `detail`, `ok` et `projectCount`, et sort des projets à la corbeille dans ce nombre ;
- sort de la branche uc08-LST avant toute correction dans `access/service.ts` ;
- effet entre postes de `phases.overview` ;
- études de marché et sondes de la Phase 0 à ranger dans le dépôt, ou sondes à convertir en essais (§14, §53) ;
- relevé des vulnérabilités des dépendances ;
- mesures d'écran (§33).

## Annexe B — Provenance

- **Inventaires.** Leurs scripts et sorties sont sous `/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/`, **hors du dépôt et propres à cette session** : sondes (`probe/interpretation.test.ts`, `modele.scratch.test.ts`, `relecture/impasses.relecture.test.ts`), bancs (`perf.ts`, `perf-resultats.txt`, `robust2.ts`, `robust2-resultats.txt`), licences lues (`comp/lic/`). Les rapports des inventaires UX et technique n'existent que comme sorties de session. Ils sont perdus à la fin de la session s'ils ne sont pas rangés.
- **Rejoué en rédigeant**, à `eecede93`, avec `TMPDIR=…/studio-phase0/tmp-relance-B2` et le cache dans le dossier de travail :

  ```
  node_modules/.bin/vitest run --config …/studio-phase0/vitest.probe.config.mjs --reporter=verbose --silent=false
  ```
  → P1 à P5 ; valeurs au §10.

  ```
  node_modules/.bin/vitest run --config …/studio-phase0/vitest.scratch.config.mjs --reporter=verbose --silent=false
  ```
  → M1 à M4 ; valeurs au §10.

  ```
  node_modules/.bin/vitest run --config …/studio-phase0/relecture/vitest.relecture.config.mjs impasses --reporter=verbose --silent=false
  ```
  → R1, R2 ; valeurs au §7.

  `git status --porcelain` identique avant et après ; `node_modules/.vite` inchangé (horodatage du 2026-10-26).
- **Exécuté en lecture seule** :
  - `git rev-parse --short HEAD` → `eecede93` ; `git diff --stat 81a2546e HEAD -- src` → 21 fichiers, aucun du Studio ni du moteur ;
  - comptages `git ls-tree` des essais (370, 210, 618, 221, 17) et `git ls-files` des sources ;
  - recherches `grep` : `isAllowed(` dans le Studio (6 emplacements), « Statut », « Avancement », « étape » (147 fichiers source, 397 d'essais), marqueurs DSI, `MethodDefinitionSchema` et `METHOD_FORMAT_VERSION`, lecteurs de `project_phases`, migrations (104 dans 25 modules), e2e qui ouvrent l'éditeur ;
  - `git log` et `git diff` de `origin/claude/chantier-uc08-visibilite` (uc08-LST) ;
  - lecture de `package-lock.json` (marques `deprecated`, chaîne des dépendances) ;
  - `npm view <paquet> version` et `npm view electron time`, registre public, lancés hors du dépôt, sans rien écrire dans le dépôt.
- **Relu dans le code en rédigeant :**
  - `method.ts:15-36`, `:212-216`, `:264-278`, `:296-303`, `:345-412` ;
  - `core/methods.ts:40-52`, `:80-85`, `:116-134`, `:225-300`, `:328-342`, `:358-390`, `:400-416`, `:416-452` ;
  - `project-migration.ts:28-42`, `:130-140`, `:168-180`, `:300-325` ;
  - `core/phases.ts:48-56`, `:100-145`, `:310-326`, `:338-370`, `:392-430` ;
  - `domain/phases.ts:36-70` ; `domain/migration.ts:128-140` ; `domain/rules.ts` (20 lignes) ;
  - `conditions.ts:120-131` ;
  - `catalog.ts:180-195`, `:270-290` ;
  - `access/service.ts:150-158`, `:1400-1415` ;
  - `documents/service.ts:1408`, `:1975`, `:3435` ;
  - `verify.ts:300-315` ;
  - `workspace/session.ts:460-467` ; `portfolio/service.ts:465-480` ;
  - `DraftEditor.tsx:38-52`, `:116`, `:255`, `:580` ; `StudioPage.tsx:135-145`, `:282-290` ; `LibraryDialog.tsx:112` ; `PackDialogs.tsx:171` ; `labels.ts` (67 lignes) ; `ConditionsEditor.tsx:140-150` ;
  - `ItemEditor.tsx:415-423` ; `history-text.ts:176-183` ; `CockpitView.tsx:116`, `:277` ; `kanban-columns-messages.ts:14` ; `PhasesTab.tsx:370-380` ;
  - `mots-methodes.ts` ; `method-choices.ts:8-16` ; `library/index.ts:1-45` ; `builtin/phases-1.3.0.ts:245-295` ; `library/services-1.0.0.ts:78-86` ; `documents/recommended.ts:12-17` ; `src/core/meetings/closure.ts` ;
  - `modules/studio/index.ts` ; `partial-write.ts:1-30` ; `migrations-frozen.test.ts` ;
  - `docs/DECISIONS.md` (D-09, D-18, D-59 à D-64, D-73, D-114, D-133) ; `docs/ANALYSE.md:116-126` ; `docs/coordination/REGISTRE_DECISIONS.md:1-12`, `:1056` ; `docs/ergonomie/GLOSSAIRE.md:8-12`, `:44-48` ; `GLOSSAIRE_METHODES.md:1-20` ; `docs/revue/REVUE_2026-10-20.md:145-149` ; `docs/revue/RECADRAGE_2026-10-25.md:10-30`, `:100-130` ; registre (lignes 59, 64, 78, 89, 91, 92, 533, 535, 587) ;
  - `MISSION_STUDIO.md` §1 à §9, §11 à §41, §49, §50, §52, §59.
