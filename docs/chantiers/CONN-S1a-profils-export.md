# CONN-S1a — Profils d'export des outils de gestion de projet (import par fichier)

- **Branche** : `claude/conn-s1a-profils-export` (depuis `claude/scr-integration` (tête `0f0b2a9d` ou plus récente))
- **UC** : UC-06
- **État** : réalisé et poussé le 2026-10-26 (CONN-S1a), en attente d'intégration et de recette du propriétaire sur export réel
- **Source** : décisions D-39 et D-40 (2026-10-26 : leaders Jira, Microsoft Project, Smartsheet, Asana, monday.com par fichier ; fichiers d'essai fabriqués d'après la documentation) ; `docs/conception/CONNECTEURS_LEADERS_MARCHE_2026-10-26.md` ; `docs/revue/cadrages/REVUE_CONN-L1.md` (constat 4, session S1a)
- **Estimation** [H] : 4 à 7 $.

## Mission

Passerelle d'import **par fichier** (lecture seule, aucun réseau) d'un outil de gestion de projet : ajoute à l'assistant d'import des **profils d'export** fournis, c'est-à-dire une correspondance de colonnes et de valeurs de statut **pré-remplie** pour l'export CSV / Excel de **cinq outils : Jira (Atlassian, Cloud et Data Center : même export), Microsoft Project (export CSV / Excel de la liste des tâches ; les fichiers XML / MPX sont déjà lus par ProjectOS, ne pas les doubler), Smartsheet, Asana, monday.com**. Le profil n'est qu'une **suggestion** : la personne peut tout corriger dans l'assistant (une erreur de nom de colonne dégrade en « colonne non reconnue », jamais en données fausses). Mécanisme (contre-revue, constat 4) : `src/core/imports/profiles.ts` (constantes, un objet par outil, qui produisent le **même `settings.mapping`** que `saved-mappings.ts` ; aucun stockage nouveau, aucune migration, aucun contrat) ; élargir `SYNONYMS` de `mapping.ts` (« summary », « issue key », « assignee », « due date », « status », « task name », « % complete », « duration »… en anglais et français, sans casser les cas existants : rejoue les essais d'import) ; menu « Profil d'outil » dans `ImportWizard.tsx` / `SavedMappingBar.tsx` ; valeurs de statut via les correspondances de valeurs existantes. Les cibles `field:*` dépendent de la méthode du projet : un profil ne vise que `title`, `ref`, `state`, `phase` et les champs que la méthode a (`mapping.ts:31-41`). **Honnêteté des sources (D-40)** : établis, pour chaque outil, la liste des colonnes d'un export type d'après la documentation de l'outil (cite la page et la date dans la fiche ; si aucune page n'est accessible depuis la session, ou si seule une liste partielle est disponible, **marque la liste [N] dans la fiche et dans le fichier de profil** et rends le profil tolérant) ; **les noms de colonnes sont à confirmer sur un export réel lors d'une recette du propriétaire**. Fixtures **fabriquées** : `tests/fixtures/imports/<outil>/**`. **Écran** : dire que le rapprochement se fait par référence ProjectOS ou par titre (un titre modifié crée un doublon, annulable par lot, jusqu'à la tranche suivante CONN-S1b), que rien n'est renvoyé à l'outil, et « essayé sur fichier fabriqué ». Pas de nom de marque autrement que descriptif, aucun logo.

**Hors mission** : API, OAuth, écriture, clé externe (CONN-S1b), profils des outils sur site libres (Redmine, OpenProject, GitLab, Azure DevOps : tranche suivante), `convert.ts` (règle commune CH-06/CH-31), `plan.ts`, `src/core/finance/**`, contrats partagés (`contracts/api/imports.ts`, `entities.ts`).

**Première étape** : `git grep` des fichiers touchés ; inscris tout fichier non listé dans « Demandes au coordinateur » et continue sans.

**Preuve exigée** : essais unitaires par profil (en-têtes de la fixture → mapping attendu ; colonne inconnue ignorée) ; e2e dans l'application assemblée sur la fixture d'**un** outil au choix puis d'un second : premier import, second export modifié (statut changé, ligne ajoutée), mises à jour sans doublon quand la référence ProjectOS est présente, annulation du lot ; `tests/e2e/budget-import.spec.ts` et les essais d'import existants rejoués verts ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/imports/profiles.ts` (uniquement ce fichier nouveau ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/imports/mapping.ts` (uniquement `SYNONYMS` et l'application d'un profil ; H clos, DATA intégré ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/imports/ImportWizard.tsx`, `src/renderer/features/imports/SavedMappingBar.tsx` (uniquement le menu « Profil d'outil » et les textes d'avertissement ; H clos, DATA intégré ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/unit/imports-profils.test.ts`, `tests/e2e/imports-profils.spec.ts` (uniquement ces fichiers nouveaux)
- `tests/fixtures/imports/` (uniquement les sous-dossiers nouveaux `jira/`, `microsoft-project/`, `smartsheet/`, `asana/`, `monday/` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/guide/10-import.md` (uniquement une section « Importer l'export d'un outil de gestion de projet » ; passage accordé le 2026-10-26 par ORCH, P-6)
- `docs/chantiers/CONN-S1a-profils-export.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A), sur validation du propriétaire (D-39, D-40). Parallèle à CONN-S2b (connexion directe à Redmine, zone connecteurs, fichiers disjoints). Suivront CONN-S1b (numéro de ticket) et CONN-S1a2 (profils des outils sur site).

2026-10-26 — CONN-S1a : étape 1 : fiche et code lus ; web inaccessible, cinq profils [N]. Étape 2 : essais unitaires rouges (module absent) puis `profiles.ts` + `SYNONYMS` élargis, 14 essais verts. Étape 3 : menu « Profil d'outil » (`ToolProfileBar` dans `SavedMappingBar.tsx`, branché dans `ImportWizard.tsx`). Étape 4 : e2e `imports-profils.spec.ts` (Jira : 3 exports ; Asana : 2), deux passes vertes. Étape 5 : guide, relecture du diff, commit et envoi.
Constat : un changement de statut apporté par un import n'est pas annulable par lot (`service.ts`, règle existante) : l'e2e le vérifie et prouve l'annulation sur un export sans changement de statut.

## Sources par outil (D-40)

Accès web refusé depuis la session (curl : CONNECT 403 ; WebFetch : DNS introuvable, 2026-10-26). **Les cinq listes de colonnes sont [N]** : non établies à la source, écrites de mémoire de la documentation, tolérantes (plusieurs variantes d'en-tête, anglais et français). Aucune page citée. Jira [N], Microsoft Project [N], Smartsheet [N], Asana [N], monday.com [N]. À confirmer sur un export réel (recette du propriétaire).

## Demandes au coordinateur

(aucune : aucun fichier hors liste modifié)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
