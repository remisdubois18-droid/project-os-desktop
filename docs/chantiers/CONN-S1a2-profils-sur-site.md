# CONN-S1a2 — Profils d'export des outils sur site (Redmine, OpenProject, GitLab auto-hébergé, Azure DevOps Server)

- **Branche** : `claude/conn-s1a2-profils-sur-site` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
- **Source** : décisions D-39, D-40, D-43 (2026-10-26 : sur site libres et Microsoft : Redmine, OpenProject, GitLab auto-hébergé, Azure DevOps Server ; Jira Data Center et Microsoft Project Server = mêmes exports que Jira et Microsoft Project, déjà couverts par CONN-S1a) ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md` ; fiche `CONN-S1a-profils-export.md` (mécanisme) et `CONN-S1b-cle-externe.md` (cible `externalKey`)
- **Estimation** [H] : 3 à 5 $.

## Mission

Ajoute à l'assistant d'import **quatre profils d'export fournis** (même mécanisme que CONN-S1a : `ToolProfile` dans `src/core/imports/profiles.ts`, constantes, même `settings.mapping` que les correspondances enregistrées, aucun stockage, aucune migration, aucun contrat partagé) pour les outils **sur site** que le propriétaire a retenus :

- **Redmine** (liste des demandes exportée en CSV depuis l'écran « Demandes » → « CSV » : colonnes `#`, `Projet`, `Tracker`, `Statut`, `Priorité`, `Sujet`, `Auteur`, `Assigné à`, `Mis à jour`, `Début`, `Échéance`, `% réalisé`… selon la langue de l'interface et les colonnes choisies ; **l'export suit la langue** : prévoir variantes français et anglais) ;
- **OpenProject** (export CSV / Excel d'une liste de lots de travaux : `ID`, `Subject` / `Sujet`, `Type`, `Status` / `Statut`, `Assignee` / `Assigné à`, `Start date`, `Finish date` / `Date de fin`, `% Complete`…) ;
- **GitLab auto-hébergé** (export CSV des tickets d'un projet, envoyé par courriel : `Title`, `Description`, `Issue ID`, `URL`, `State`, `Author`, `Author Username`, `Assignee`, `Created At (UTC)`, `Due Date`, `Milestone`, `Labels`…) ;
- **Azure DevOps Server** (export CSV d'une requête de work items : `ID`, `Work Item Type`, `Title`, `State`, `Assigned To`, `Area Path`, `Iteration Path`, `Tags`, `Start Date`, `Target Date`…).

Le numéro de ticket de l'outil (`#`, `ID`, `Issue ID`) alimente la cible **`externalKey`** (D-41, CONN-S1b) : `externalSource` est la clé du profil, donc une clé n'est jamais comparée à celle d'un autre outil. Les statuts de chaque outil sont rattachés aux catégories existantes (`todo`, `active`, `blocked`, `done`, `cancelled`) par les noms **par défaut** de l'outil, tolérants aux variantes ; un administrateur peut renommer ses statuts : ce qui n'est pas reconnu reste une valeur à faire correspondre à la main (jamais une valeur fausse). Rien n'est renvoyé à l'outil : lecture de fichier uniquement.

**Honnêteté des sources (D-40).** Le web est inaccessible depuis les sessions, sauf `raw.githubusercontent.com` : **lis le code de l'outil libre** (Redmine : `app/helpers/queries_helper.rb`, `lib/redmine/export/csv.rb`, `config/locales/en.yml` et `fr.yml` pour les libellés de colonnes ; OpenProject : `app/models/work_package/exports/` et locales `config/locales/en.yml` / `js-en.yml` ; GitLab : `app/services/issuable/csv_export/`, `app/presenters/issue_presenter` et `lib/gitlab/…` pour les en-têtes du CSV ; Azure DevOps Server : code fermé, donc **[N]** sauf extrait lisible) et **cite dans la fiche et dans l'en-tête de `profiles.ts` ce que tu as réellement lu (chemin, branche, date)**. Toute liste de colonnes non lue à la source est marquée **[N]** (le type `sources` du profil accepte aujourd'hui seulement `'[N]'` ; étends-le à `'[N]' | 'lu dans le code'` si une liste est établie, avec le test qui l'exige). **N'invente aucun nom de colonne** que tu n'as ni lu ni signalé [N].

**Hors mission** : Jira Data Center et Microsoft Project Server (mêmes exports que Jira / Microsoft Project : le menu l'indique déjà ; ne les double pas), toute connexion directe à une API (suite éventuelle, après décision), OAuth, écriture, `convert.ts` (règle commune CH-06/CH-31), `plan.ts`, `mapping.ts` hors `SYNONYMS`, contrats partagés (`contracts/api/imports.ts`, `entities.ts`), `src/core/finance/**`.

**Première étape** : lis `profiles.ts` (mécanisme et forme des cinq profils existants), `tests/unit/imports-profils.test.ts`, `tests/e2e/imports-profils.spec.ts` et la clé externe (`docs/chantiers/CONN-S1b-cle-externe.md`) ; `git grep` des fichiers touchés ; inscris tout fichier non listé dans « Demandes au coordinateur » et continue sans.

**Preuve exigée** : essais unitaires par profil (en-têtes de la fixture → mapping attendu ; colonne inconnue ignorée ; le numéro de ticket va à `externalKey`, jamais à `ref` ; variantes de langue) écrits d'abord et constatés **rouges** ; fixtures fabriquées d'après les listes lues ou [N], un fichier par outil, portant la mention « fabriqué » ; e2e dans l'application assemblée pour **un** nouvel outil (par exemple Redmine) : premier import, second export modifié (statut changé, ligne ajoutée), mise à jour sans doublon par la clé externe, annulation du lot ; `tests/e2e/imports-profils.spec.ts` et les essais d'import existants rejoués verts ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/imports/profiles.ts` (ajout de quatre profils et de leurs clés ; passage accordé le 2026-10-26 par ORCH, P-6 ; CONN-S1a et CONN-S1b clos)
- `src/core/imports/mapping.ts` (uniquement `SYNONYMS`, si une variante manque ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/imports/SavedMappingBar.tsx`, `src/renderer/features/imports/ImportWizard.tsx` (uniquement le menu « Profil d'outil » et ses textes, si le menu doit nommer les nouveaux outils ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/unit/imports-profils.test.ts`, `tests/e2e/imports-profils.spec.ts` (ajouts), `tests/fixtures/imports/` (uniquement les nouveaux sous-dossiers `redmine/`, `openproject/`, `gitlab/`, `azure-devops/`)
- `docs/guide/10-import.md` (uniquement la section « Importer l'export d'un outil de gestion de projet » : quatre outils ajoutés, mention de la langue d'export ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S1a2-profils-sur-site.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de CONN-S1b-2 (`3bea5314`). Parallèle à CONN-S2d (zone écran des connecteurs, fichiers disjoints).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
