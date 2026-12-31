# Architecture — Project OS Desktop

Statut : **proposition de la coordination, réalisée et vérifiée pour la tranche 1**. La stack (ADR-0001) reste une
hypothèse de travail réversible tant que vous ne l'avez pas confirmée (voir `ANALYSE.md` §5, point A1).
Les décisions datées sont dans [ARCHITECTURE_DECISIONS.md](ARCHITECTURE_DECISIONS.md) ; les contrats partagés et leurs
responsables dans [CONTRACTS.md](CONTRACTS.md).

## 1. Vue d'ensemble

```
┌──────────────────────────── Application desktop (trois sortes de processus) ──────────────────────────────────┐
│                                                                                                               │
│  Rendu (Chromium, bac à sable)        Processus principal (Electron)        Partie locale (utilityProcess)    │
│  ┌───────────────────────────────┐    ┌──────────────────────────────┐     ┌────────────────────────────────┐ │
│  │ src/renderer (React, français)│IPC │ src/main  fenêtre, menus,    │canal│ src/backend/process (entrée)   │ │
│  │  shell/ accueil, navigation   │◄──►│  dialogues, notifications,   │◄───►│ src/backend application locale │ │
│  │  features/<module>            │pos:│  permissions, impression,    │ordon│   api/dispatcher  zod          │ │
│  │  api/client  appel typé       │invo│  hôte des extensions,        │-né  │   modules/<id>  services       │ │
│  └──────────────▲────────────────┘ke  │  zone de notification ;      │     │   workspace/  espace, tx       │ │
│                 │ window.projectOs    │  miroir de la partie locale  │     │   db/  SQLite chiffré (D-315)  │ │
│                 │ (preload)           └──────────────────────────────┘     └───────────────┬────────────────┘ │
│        src/core  noyau pur TypeScript : contrats, validation, workflow, conditions, méthodes fournies         │
└────────────────────────────────────────────────────────────────────────────────────────────┼──────────────────┘
                                                                                             ▼
                                                                Dossier de l'espace de travail (sur le disque)
                                                                project-os-workspace.json · workspace.sqlite · files/
```

**Partie locale dans un processus séparé (US-017, D-331).** `src/backend` ne tourne plus dans le processus principal mais
dans un `utilityProcess` (`dist/main/backend.js`, entrée `src/backend/process/entry.ts`) : une requête longue (import,
recherche, génération) ne fige plus la fenêtre. Le principal relaie `pos:invoke` sans rien parcourir (une grande réponse
voyage en octets JSON, `src/core/contracts/bridge-pack.ts`) et garde un **miroir** de ce qu'il doit savoir sans attendre
(réglages du poste, espace ouvert, ouverture en cours, armement du micro, dossier des documents ;
`src/main/backend-client.ts`). En retour il sert à la partie locale ce qui n'existe que chez lui : méthodes `shell.*` et
`communications.copy` (appelées dans la partie locale comme les autres, lot atomique et gardes compris, puis relayées),
impression en PDF, hôte des extensions à code, lancement des processus Node séparés, lecture du texte des PDF reçus dans
une fenêtre cachée **en bac à sable**, sans réseau ni fichiers, à qui la partie locale passe les octets du PDF et jamais son
chemin (SAP-06, audit du 21/12/2026 : `src/main/sealed-page.ts`, `src/main/pdf-text-host.ts`, page `src/renderer/components/viewer/pdf-text-page.ts`,
résultat revérifié par `src/core/documents/pdf-text-extract.ts` ; la même page lit les fichiers XML joints au PDF, pour les factures
électroniques, revérifiés par `src/core/documents/pdf-xml-extract.ts`, D-1330 ; sous Node, dans les essais, le processus séparé
`src/backend/pdf-text-worker.ts` reste employé), sections OneNote sous Windows et conversion XLSB dans des pages du même genre
(`src/main/received-file-hosts.ts`, pages `src/renderer/sealed/`), et la **clé du poste** ouverte par la
protection du système (`src/main/station-key.ts`, `src/backend/app/station-cipher.ts`). Échanges : un seul canal ordonné,
forme tenue par `src/backend/process/protocol.ts` ; essais `tests/integration/us017-processus-separe.test.ts` et
`tests/e2e/us017-fenetre-reactive.spec.ts`.

Correspondance avec les frontières des garde-fous (`ARCHITECTURE_GUARDRAILS.md`) :

| Frontière recherchée | Réalisation |
|---|---|
| Noyau technique | `src/backend/workspace`, `src/backend/db`, `src/backend/modules/core`, `src/core/contracts` |
| Définitions configurables | `src/core/contracts/method.ts` (format de méthode), table `method_versions` |
| Exécution projet | tables `projects`, `items`, `links`, `proposals`, `events` ; services du module `core` |
| Modules de présentation | `src/renderer/features/*` (vues Liste, Kanban, Planning, Calendrier ; modules à venir) |
| Fournisseurs et connecteurs | contrat `shell.*` (capacités natives) ; contrat de capacités à définir (vague 5) |

**Chargement de l'interface (US-018, D-327).** L'interface n'est plus un paquet unique : chaque écran d'une rubrique ou d'un
onglet (et le cadre de l'espace lui-même) est déclaré par `lazyScreen(() => import('./X'), 'X')`
(`src/renderer/components/lazy-screen.tsx`) **à la place de son ancien import**, et devient un morceau lu à son premier
affichage (« Chargement… » le temps de la lecture ; « Réessayer » si la lecture échoue). Une fois le premier écran monté, les
autres morceaux sont lus en tâche de fond, un à un, quand l'interface est au repos. Les feuilles de style, elles, restent
lues au démarrage dans l'ordre du paquet unique : le greffon `project-os-lazy-screen-styles` de `vite.config.mts` importe, à
la ligne de chaque déclaration, les seules feuilles de l'écran et de ses modules. Un nouvel écran lourd suit la même forme ;
un module partagé importé de façon statique depuis le registre ou le cadre revient dans le démarrage (la construction le
signale par `INEFFECTIVE_DYNAMIC_IMPORT`).

## 2. Couches et règles de dépendance

| Couche | Peut importer | Dépendances externes autorisées |
|---|---|---|
| `src/core` | `core` | `zod` ; `node-diff3` |
| `src/backend` | `core`, `backend` | `zod`, modules `node:*` ; `node-diff3` ; `imapflow` dans `backend/modules/connectors/` seulement (nodemailer retiré, D-353) |
| `src/main` | `core`, `backend`, `main` | `electron`, `node:*`, `zod` |
| `src/preload` | `core` (contrat du pont) | `electron` |
| `src/renderer` | `core`, `renderer` | `react`, `react-dom` ; `lucide-react` dans `renderer/components/icons.tsx` seulement |

**Dossiers partagés** (D-490, `docs/conception/DOSSIER_PARTAGE_ACCES.md`) : `src/backend/shared` est le chemin des accès aux dossiers rangés
hors de l'Espace de travail. La partie locale demande un geste entier (`folders.ts`, `gestures.ts`) à un programme à part
(`dist/main/shared-program.js`), un par emplacement, qu'elle arrête quand l'emplacement se tait. Un appel de l'écran sort de la file des
opérations pendant cette attente (`call-place.ts`, `app/batch-gate.ts`). Les accès des documents n'y passent pas encore.

**Travaux longs sur la base** (D-1120) : `src/backend/db/apart.ts` confie la copie, le compactage et le contrôle d'une grosse base à un programme
à part (`dist/main/db-program.js`), lancé pour ce seul travail ; la partie locale continue de répondre. Sans lui, le travail se fait sur place.

Règles d'isolement pour le travail parallèle : `backend/modules/<a>` n'importe que `modules/core` et `modules/types` ;
`renderer/features/<a>` n'importe que `features/projects`, `features/types` et le registre. Exceptions nominatives,
chacune fixée par un contrat, fichier → fichier et pour les seuls noms permis par `import { … }` (jamais une
réexportation) : `backup/audit.ts` → `sync/station.ts` (`retiredStationEventRanges`, `RetiredStationEventRange` ;
`docs/CONTRACTS.md` §9.1 point 8, moment C MC36), liste tenue dans `scripts/check-boundaries.mjs` et vérifiée par
`tests/unit/check-boundaries.test.ts`. Bibliothèques reprises sur décision Q-23 du propriétaire (2026-10-06), permises
seulement là où leur usage est prévu (revue de licence dans `docs/DEPENDENCIES.md`), règle unique dans
`scripts/dependency-scopes.mjs` (avec les dépendances par couche), vérifiée sur les sources et, après regroupement, par
`scripts/bundle-net.mjs` (appelé par `scripts/build.mjs`) ; élargir une
portée passe par une demande au coordinateur.
**Vérification automatique** : `npm run lint:boundaries` (échoue au moindre écart, y compris l'usage de `process`,
`window`, `document` ou `Buffer` dans le noyau pur).

## 3. Modèle de données

### 3.1 Méthode (définition configurable, versionnée)

Une méthode est un document JSON au format `project-os/method` v1 (`src/core/contracts/method.ts`) :

- `projectFields` : champs de la fiche projet ;
- `objectTypes` : types d'objets (action, décision, réunion… ou tout type créé dans le Studio), chacun avec
  `fields` (10 types de champ), `refPrefix` (références lisibles), `workflow`, `traits`, `roles` ;
- `workflows` : états (avec une **catégorie** `todo | active | done | cancelled` et un indicateur facultatif
  `blocked` signalant un blocage), état initial, transitions
  facultatives avec **conditions déclaratives** et commentaire obligatoire ;
- `views` : vues `list | kanban | timeline | calendar` et leurs types/colonnes ; une colonne peut être calculée par un
  module (`<module>.<colonne>` : niveau de risque, document à examiner), le module appliquant sa propre règle
  (catalogue `src/core/domain/view-columns.ts`, valeurs par `projects.columnValues`, écarts EC-09 et EC-16) ;
- `phases` : déclaratives (exécution prévue avec UC-09/UC-20) ;
- `modules` : blocs de configuration propres à chaque module (réunions, documents…).

Le noyau ne connaît **aucun libellé métier**. Il ne comprend que :
- les catégories d'état (pour « ouvert / terminé » dans le cockpit et les vues) ;
- les **traits** (`action`, `decision`, `meeting`, et réservés : `risk`, `milestone`, `deliverable`, `change`, `cost`)
  qui indiquent à quel usage transverse un type participe ;
- les **rôles de champs** (`start`, `due`, `date`, `assignee`, `priority`, `description`) qui disent aux vues
  génériques quel champ utiliser (planning, calendrier, cartes) ;
- les **conditions** (`all`, `any`, `not`, `filled`, `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, y compris la
  comparaison entre deux champs), évaluées de façon déterministe, sans exécution de code, avec explication en
  français de chaque échec ;
- les **expressions de calcul** des champs calculés (arithmétique, écarts de dates, correspondances d'options,
  conditions), recalculées par le noyau à chaque écriture, sans accès à l'heure courante (résultat reproductible) ;
- les **contrôles** par type (bloquants ou simples alertes) et les **dérogations** justifiées sur les transitions
  déclarées dérogeables, tracées dans l'historique avec les conditions non remplies.

### 3.2 Exécution

| Entité | Clé | Points clés |
|---|---|---|
| Projet | UUID v7 | épingle `methodKey` + `methodVersion` ; champs selon la méthode ; statut `active/closed/archived` (clôturé = lecture seule) |
| Objet (`Item`) | UUID v7 + `ref` lisible (`A-12`) | type, titre, état, champs validés, **provenance** (`manual`, `proposal`, `import`), `rev` (concurrence optimiste), suppression logique |
| Lien | UUID v7 | relation typée entre deux objets du même projet (`relates`, `depends_on`, `produced_by`, `decided_in`, ou `module.genre`) |
| Proposition | UUID v7 | objet proposé (réunion, import, IA) ; n'entre au registre qu'après **acceptation humaine** ; garde source et extrait |
| Événement | `seq` + UUID v7 | historique en **ajout seul** : acteur, date, avant/après, données, corrélation |

### 3.3 Stockage

Tables SQLite du module `core` (migration `core.0001_init`) : `workspace_meta`, `actors`, `method_versions`,
`projects`, `ref_counters`, `items`, `links`, `proposals`, `events`, plus `_migrations`.
Les valeurs de champs sont stockées en JSON (schéma défini par la méthode, pas par la base) : un nouveau champ
configuré dans le Studio ne demande aucune migration de schéma.

## 4. Persistance locale et format d'espace

- Un espace = un **dossier** (sauvegardable, déplaçable) : manifeste `project-os-workspace.json`
  (`format`, `formatVersion`, `id` ; absent ou abîmé, il se refait à la demande d'après la base, D-1284), base `workspace.sqlite` (abîmée, elle se relit page par page dans un espace neuf, D-1403), dossier `files/` pour les fichiers gérés,
  verrou `.project-os.lock` pendant l'ouverture.
- SQLite chiffré (SQLite3 Multiple Ciphers via `better-sqlite3-multiple-ciphers`, module natif précompilé, D-315) derrière
  le port `Db` (`src/backend/db/sqlite.ts`), seul moteur de base ; `node:sqlite` est refusé dans `src/` (D-342) ; clé par espace : `src/backend/workspace/keys.ts`, `docs/formats/WORKSPACE_KEY.md`.
- Un projet peut avoir son propre dossier, hors de l'espace (D-485, contrat et états seulement pour l'instant) : module `projectfolder`,
  fiche d'identité et règles : `docs/formats/FICHE_DOSSIER_PROJET.md`. Clé de chaque dossier et copie chiffrée du projet (format prêt, rien
  n'est encore déposé) : module `projectcopy`, `docs/formats/CLE_ET_COPIE_DU_PROJET.md`.
- `journal_mode = TRUNCATE` et `synchronous = FULL` (D-842) : un geste confirmé est attendu sur le disque, fonctionnement sur lecteur réseau
  (le mode WAL y est déconseillé) ; `foreign_keys = ON` ; `quick_check` à chaque ouverture.
- **Migrations par module**, identifiants `module.NNNN_nom`, jamais modifiées après livraison. Un espace contenant une
  migration inconnue est refusé (`WORKSPACE_TOO_NEW`) sans être modifié. Avant toute migration d'un espace existant,
  le module `backup` crée une **sauvegarde automatique** (`files/backup/auto/avant-migration-<horodatage>.posbackup`,
  exclue des sauvegardes suivantes) ; si elle échoue, l'ouverture est annulée. L'ouverture est asynchrone (écart
  EC-25) : la sauvegarde rend la main entre deux blocs, l'écran « Mise à jour de l'espace » en montre la progression
  (événement `workspace.opening`) et l'utilisateur peut l'annuler jusqu'au début des migrations, sans rien modifier.
- **Sauvegarde** : archive `.posbackup` (ZIP standard lisible par tout outil, manifeste `project-os/backup` v1 ou v2
  (`docs/formats/SAUVEGARDE.md`) avec empreinte SHA-256 de chaque entrée, instantané `VACUUM INTO`), relue et contrôlée avant d'être conservée ;
  **restauration** uniquement dans un dossier vide, après contrôle complet, sans jamais toucher l'espace ouvert.
- **Verrou** : une seule instance écrit dans un espace ; un verrou orphelin (processus disparu) est repris. Un verrou
  posé par un autre poste (espace dans un dossier réseau) n'est repris qu'après une confirmation explicite qui cite ce
  verrou (poste, personne, date) ; la reprise est tracée (`lock_taken_over`). Un espace dans un dossier réseau reconnu
  est signalé (`WorkspaceInfo.networkShare`), jamais refusé : une seule personne à la fois (écart EC-24, réponse A-6).
- **Réglages du poste** (profil local, espaces récents, dernier espace) hors de l'espace, dans le dossier utilisateur
  de l'application ; écriture atomique.

## 5. API interne

- Un seul canal IPC `pos:invoke` ; chaque appel `{ method, params }` est validé par le schéma zod du contrat
  (`src/core/contracts/api/*.ts`) avant d'atteindre un service. Réponse `{ ok: true, data }` ou
  `{ ok: false, error: { code, message, details } }` (codes stables, `src/core/contracts/errors.ts`).
- Notifications `pos:event` : `data.changed` (après validation de la transaction) et `workspace.changed`.
  L'interface recharge ses données à chaque notification pertinente : **une seule source de vérité**, le backend.
- Les méthodes sont regroupées par module : `app.*`, `profile.*`, `workspace.*`, `methods.*`, `projects.*`, `items.*`,
  `links.*`, `proposals.*`, `history.*` (noyau), `shell.*` (capacités desktop), puis `backup.*`, `studio.*`,
  `meetings.*`… (un fichier de contrat par module).
- Le même dispatcher sert l'application et les tests d'intégration (`BackendApp.call`) : les tests passent par la même
  frontière que l'interface.
- **Le répartiteur n'est pas une porte publique** (SEC-D1, D-46) : `BackendApp.dispatcher` est `private` ; le reste du produit passe par `invoke`, `call`, `checkAccess` et `registerHandlers`, et le module `sync` n'atteint `replay` que par le port de capture que `BackendApp` lui fournit. **Garanti** : tout accès écrit en code typé est refusé à la compilation, et l'essai `tests/unit/backend-dispatcher-prive.test.ts` échoue si un fichier de `src/` autre que `backend-app.ts` l'atteint ; les essais passent par l'unique assistant `tests/helpers/backend-internals.ts`. **Non garanti** : `private` de TypeScript est effacé à la compilation ; ce n'est pas une barrière contre un code déjà exécuté dans le processus principal (qui possède de toute façon l'application). Passage à un champ `#` possible dès que l'essai d'intégration des enregistrements (zone M) utilise l'assistant au lieu d'une conversion de type.

## 6. Invariants : mécanisme et preuve

| Invariant (garde-fous) | Mécanisme | Preuve automatisée |
|---|---|---|
| Démarrage, édition, sauvegarde sans réseau ni IA | Aucun appel réseau dans le code ; tout est local | e2e `tranche1.spec.ts` (exécuté sans service externe) |
| Identité stable, pas de copie par vue | Un seul enregistrement `items` ; vues = lectures | e2e : A-1 modifiée dans le Kanban, vue modifiée dans la liste, le planning, le calendrier |
| Champs et règles versionnés ; publication sans changement silencieux | `method_versions` immuable (déclencheurs SQL) ; projet épinglé | `methods.test.ts` (projet resté en 1.0.0 après publication de 1.1.0 ; modification refusée) |
| Aucune décision officielle issue directement d'une proposition | Propositions → acceptation humaine explicite → objet avec provenance | `items.test.ts` (propositions acceptées/rejetées) |
| Historique non modifiable | Table `events` en ajout seul (déclencheurs SQL) | `items.test.ts` (UPDATE/DELETE refusés) |
| Divergences visibles | Contrôle de révision (`rev`) : refus explicite `CONFLICT` | `items.test.ts` (révision obsolète refusée) |
| Données exportables, restaurables, intégrité vérifiée | Espace = dossier ; archive de sauvegarde vérifiée (SHA-256, CRC, `quick_check`) ; export JSON lisible | `backup.test.ts`, `resilience.spec.ts` (restauration sur nouvelle installation) |
| Échec externe sans corruption | Transactions atomiques ; manifeste écrit en dernier à la création | `workspace.test.ts` (base endommagée, dossier invalide, verrou) |

## 7. Sécurité du poste

- Rendu isolé : `contextIsolation`, `sandbox`, pas de `nodeIntegration`, politique CSP stricte, navigation et
  ouverture de fenêtres bloquées, expéditeur IPC vérifié.
- Interface servie par son propre protocole, `app://project-os/` (SAP-11, D-465 : `src/main/interface-protocol.ts`), jamais par
  `file:` : origine exacte pour le canal privilégié et les permissions, une seule page par session (fenêtre principale, écran
  public), règle de contenu en en-tête de chaque réponse, aucun fichier du poste lisible depuis une page. Le fusible
  `GrantFileProtocolExtraPrivileges` est coupé et contrôlé dans le paquet. Ce que l'interface gardait dans le profil sous `file:`
  est repris une fois (`src/main/interface-storage.ts`).
- Toute entrée de l'interface est validée par schéma ; l'ouverture de fichiers (`shell.openPath`) est limitée au
  dossier de l'espace ouvert, sur le chemin réel (liens résolus : `src/backend/util/paths.ts`, écart EC-32).
- Extensions (UC-38, chantier I) : **déclaratives seulement** en v1 — une extension apporte des méthodes (packs du
  Studio) et des modèles de documents, jamais de code ; toute nature, tout champ ou tout fichier exécutable est refusé
  avec explication (code exécutable : décision R-17 du propriétaire). Archive contrôlée avant toute écriture (chemins
  sûrs, tailles, empreintes SHA-256, champs connus) ; aucune permission accordée en v1. Un futur accès à des capacités
  passerait par le même dispatcher (contrôle des droits centralisé à ajouter avec UC-36).
- Modèles de documents : le contenu actif d'un DOCX (macros, objets incorporés ou ActiveX, ressources externes chargées à
  l'ouverture) n'est jamais exécuté par l'application ; il est détecté à l'inspection et n'entre dans l'espace que sur
  confirmation explicite (écart EC-31), faute de quoi l'import est refusé sans rien écrire ; une extension qui apporte un tel
  modèle est refusée dès son inspection (aucune confirmation possible par ce chemin).

## 7 bis. Modules intégrés

| Module | Rôle | Particularités |
|---|---|---|
| `backup` (chantier A) | Sauvegarde, inspection, restauration, export, sauvegarde avant migration, journal d'audit | Lit en **lecture seule** certaines tables du noyau pour le journal et l'export (couplage toléré, voir `CONTRACTS.md`) |
| `meetings` (chantier C) | Préparation, tenue, propositions, compte rendu, examen | Tables `meeting_*` ; pièces jointes sous `files/meetings/` ; événements `entityKind: 'meeting'` avec résumé `data.summary` |
| `studio` (chantier B) | Édition, simulation, publication et packs de méthodes | Aucune table propre : brouillons et versions dans `method_versions` (noyau) |
| `documents` (chantier D) | Modèles DOCX/DOTX, correspondances, génération, copies de travail, versions, divergences | Tables `document_*` (versions de modèle publiées et versions de document immuables par déclencheurs) ; copies de travail sous `files/documents/` ; versions, modèles et fichiers d'origine dans le magasin chiffré (D-500), ou en clair dans le dossier commun s'il est réglé (`workspace/document-contents.ts`) ; analyseur XML maîtrisé sans DTD ; événements `document` / `document_template` avec `data.summary` |
| `risks` (chantier E) | Registre et matrice des risques calculés à la lecture | Aucune table : un risque est un objet ; configuration par le bloc `modules.risks` |
| `finance` (chantier E) | Budget expliqué, charge et capacités | Table `finance_capacities` (capacité avec l'unité et la période de sa saisie, EC-26 : une capacité d'une autre unité n'est ni appliquée ni convertie) ; configuration par le bloc `modules.finance` ; événements `finance_capacity` ; table répliquée en équipe depuis le 2026-10-17 (T6 : écritures concurrentes présentées en conflit, unité et période figées par le point) |
| `portfolio` (chantier F) | Indicateurs consolidés, dépendances entre projets, charge partagée | Recalcule à la lecture par les services du noyau (aucune donnée recopiée) ; dépendances = liens `depends_on` du noyau ; table `portfolio_capacities` (capacité partagée, répliquée en équipe depuis le 2026-10-17, T6) ; événements `portfolio_capacity` |
| `extensions` (chantier I) | Extensions déclaratives : inspection sans écriture, installation confirmée, désactivation réversible, désinstallation sans retrait, création depuis l'espace | Tables `extensions`, `extension_versions`, `extension_contributions` (suppression interdite par déclencheurs : une désinstallation est un changement d'état) ; contributions installées **par l'API des autres modules** (`studio.readPack` / `studio.importPack`, `documents.inspectFile` / `documents.importTemplate`, `methods.deprecate` / `methods.reinstate`, `documents.updateTemplate`, `studio.exportPack`, `documents.exportTemplateFile`), jamais par import de code ; origine des contributions par `extensions.origins` ; événements `entityKind: 'extension'` avec `data.summary` |
| `connectors` (chantier J) | Connexions par fichier : tableur d'échange CSV bidirectionnel (système maître par champ, conflits tranchés un à un), agenda ICS sortant | Tables `connector_connections`, `connector_links` (dernier état synchronisé), `connector_syncs` (trace immuable par déclencheurs) ; analyse sans écriture puis application confirmée (empreinte d'analyse) ; fichier écrit en dernier (temporaire puis renommage, version précédente sous `files/connectors/<connexion>/`) ; enregistrements et cellules conservés réécrits à l'identique (séparateur, encodage, BOM et fins de ligne d'origine), réécritures restantes montrées avant confirmation ; événements `connector` et `connector_sync` avec `data.summary`, corrélés à la synchronisation ; provenance `connector` ; confirmation de l'application = acceptation humaine (`CONTRACTS.md` §2 règle 5) ; aucun réseau (connecteur réseau : décision R-18) |
| `imports` (chantier H) | Import d'un projet déjà commencé (CSV, XLSX simple) : aperçu, correspondances, conversions, rapprochement, exécution confirmée, lots annulables, import de documents existants | Tables `import_batches`, `import_rows` (résultats de ligne immuables par déclencheurs) ; fichiers sources dans le magasin chiffré (D-500) ; événements `entityKind: 'import'` (`created`, `imports.reverted`) avec `data.summary` ; provenance `import` sur les objets ; confirmation de l'aperçu = acceptation humaine (`CONTRACTS.md` §2 règle 5) |

## 8. Limites connues et dette assumée

| Sujet | État | Suite prévue |
|---|---|---|
| La partie locale reste synchrone dans son processus (SQLite synchrone) : deux appels de l'écran s'y suivent | La fenêtre ne se fige plus (US-017, D-331 : banc de 20 000 éléments, boucle principale < 20 ms) ; un appel long retarde l'appel suivant de l'écran | Traitements lourds en fils de travail dans la partie locale si un écran le demande |
| Module natif de SQLite chiffrant (D-315) absent ou différent dans le paquet | Contrôlé par `scripts/check-package.mjs` (`resources/sqlite`) | Version figée dans `package.json` ; module N-API, indépendant de la version d'Electron |
| Droits et rôles | Retirés de la V1 (D-312, D-313) : un seul utilisateur par poste | Aucune tant que le travail en équipe n'est pas rouvert |
| Moteur Electron 44.13.3 (Chromium 152) | Corrigé par son éditeur jusqu'au 2 mars 2027 environ (date provisoire du calendrier d'Electron) ; Dependabot propose chaque semaine les versions correctives | Passage à Electron 46 (stable annoncée le 5 janvier 2027) à planifier en janvier 2027, avec la recette Windows |
| Glisser-déposer du Kanban | Alternative clavier par la fiche de l'objet (boutons de transition) | Raccourcis clavier dédiés à étudier |
| Internationalisation | Interface en français uniquement | Non demandé à ce stade |
| Installateur Windows | Construit dans le Cloud avec Wine (`npm run dist:win`) ou sous Windows ; numéro 0.9.N et étiquette `v<version>` par installateur remis (OPS-N01) ; non signé | Recette Windows : `.github/workflows/recette-windows.yml` ; signature : lot C de l'audit du 16/12 |
