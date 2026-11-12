# FIN-B1-VERIF-PROJET — Vérifier sous Linux les fonctions de projet encore « intégré » (UC-09 rôles, UC-10 objets liés, UC-19 coût, UC-22 archivage, UC-26 éditeur)

- **Branche** : `claude/fin-b1-verif-projet`, depuis la tête `43fbdd8e` (D-214, ORCH, 2026-11-12). Dépôt : dépendances installées par `npm ci` (absentes au départ), `node scripts/build.mjs` réussi, lanceur e2e vérifié (`phase-roles`, `baselines-cost`, `documents` : 5/5 verts avant mon travail).
- **UC** : UC-09 (rôles de projet), UC-10 (condition « objets liés »), UC-19 (coût dans les références), UC-22 (archivage), UC-26 (ouvrir avec un éditeur). Couverts **seulement sur preuve** e2e (voir « Journal »).
- **Décisions** : D-214 (lot) ; D-133 (une méthode est une donnée) ; ADR-R7 (rôles = information, aucun droit) ; RC-16 / RC-17 du recadrage du 2026-10-25 (droits : Lecture ou Modification sur tout le projet, propriétaire seul gère les accès) ; D-UC… des chantiers d’origine cités ci-dessous. Aucune décision nouvelle demandée.
- **Chantiers d’origine** : UC-09 → chantier R lot R7 (`docs/chantiers/R-noyau.md`) ; UC-10 → SCR-A1 / A1b / A1c (`claude/scr-a1-condition-objets-lies`, déjà reprise dans l’assemblage : `scr-a1-linked.test.ts` présent à la tête) ; UC-19 → chantier R lot R5 ; UC-22 → T5 (coordination) ; UC-26 → chantier D (`docs/chantiers/D-documents.md`).

## Cartographie de départ ([V] lu à `43fbdd8e`)

| UC | Ce qui existe (code) | Essais qui existent | Ce qui manque pour « vérifié (Linux) » |
|---|---|---|---|
| UC-09 rôles | `phases.assignRole` (`core/phases.ts`), `ProjectRoles` (`PhasesTab.tsx:287`), badge « absent de la version de la méthode », bouton « Retirer » seulement pour un rôle absent, historique `role_assigned` | e2e `phase-roles.spec.ts` (Studio → attribution → rappel de phase → historique) ; intégration `phase-roles.test.ts` (5), `access-phase-roles.test.ts` | e2e : **retrait** par l’écran, **rôle absent de la version** (migration puis affichage), **persistance après relance** (dit explicitement non prouvée par STATUS), **droits réduits** (compte en Lecture : tableau sans saisie ; compte en Modification : attribue), deux postes (hors Linux monoposte : limite) |
| UC-10 objets liés | `linked` dans le contrat, résolveur pur, `items.transition` / `availableTransitions`, carte « Éléments liés » de `WorkflowsEditor.tsx` | intégration `conditions-linked.test.ts`, `scr-a1-linked.test.ts`, `scr-a1b-linked-sheet.test.ts` ; **aucun e2e** | e2e : transition refusée et expliquée à l’écran tant qu’un objet lié est dans l’état gardé, acceptée une fois l’objet traité, état conservé après relance |
| UC-19 coût | `baselines.capture` (budget), onglet « Références » `[data-baseline="budget"]`, `baselines.compare` | e2e `baselines-cost.spec.ts` (capture et comparaison par l’API, une seule session), intégration `baselines-cost.test.ts` | e2e : **relance de l’application** puis relecture de la référence (persistance), **changement majeur** réel (demande de changement approuvée → nouvelle référence → coût comparé) par l’écran, budget **non configuré = aucune valeur, jamais 0** |
| UC-22 archivage | `projects.archive` / `projects.unarchive`, boutons « Archiver » / « Sortir des archives » (`ClosurePanel.tsx:140-162`), filtre « Archivés » (`ProjectsPage.tsx:194`) | intégration `phases.test.ts:172-203`, e2e `phases.spec.ts` (clôture, relance, réouverture) | e2e : archiver depuis un projet clôturé, **retrouver** par le filtre « Archivés », **lire** (lecture seule : aucun « + », pas de réouverture), relance, **désarchiver**, historique |
| UC-26 éditeur | `documents.openForEdit` / bouton « Ouvrir pour modifier », détection au retour (focus) → version « Modifiée hors application », « Vérifier les fichiers modifiés » | e2e `documents.spec.ts` (parcours complet avec `shell.openPath` simulé : vert à l’état de départ) | e2e dédié : cas **d’erreur** de l’ouverture (l’éditeur renvoie un message : le produit le dit, aucune version), **contenu de la version enregistrée relu sur les octets** après relance, empreinte identique = aucune version, deux retours successifs |

**Aucune seconde implémentation** : tous les essais passent par l’API et les écrans existants ; aucune fonction nouvelle. Branches non intégrées regardées (`git fetch --all --prune`, 425 branches distantes) : `claude/scr-a1-condition-objets-lies`, `claude/collab-s1-roles`, `claude/t4-archiver` ne sont pas ancêtres de la tête mais leur contenu utile (condition `linked`, archivage de cartes/colonnes, tableaux) est déjà dans l’assemblage sous d’autres commits ; `t4-archiver*` concerne l’archivage des **cartes** du Kanban, pas du **projet** (UC-22) : sans lien.

## Fichiers attribués (D-214 ; liste FERMÉE)

- Essais neufs : `tests/e2e/fin-b1-*.spec.ts`, `tests/integration/fin-b1-*.test.ts`.
- Correctifs de défauts trouvés par ces essais : `src/backend/modules/core/**` (sauf `methods.ts`, `phases.ts`, `obligations.ts`, `project-migration.ts` du Studio : Demande), `src/renderer/features/projects/**` (sauf écrans du Studio et des attendus), module des changements majeurs.
- Cette fiche. **Pas de migration** (aucune prévue ; si un défaut l’exige : ajout à `tests/unit/migrations-frozen.test.ts`).

**Non attribués — Demande** : `documents/**` et formats (FIN-D) ; `access/**`, extensions, fournisseurs, assistants, transcription (FIN-B2) ; `sync/**`, `recordings/**` (FIN-A) ; `methods.ts`, `phases.ts`, `obligations.ts`, `project-migration.ts` (Studio : Demande).

**Jamais** : modifier une migration figée ; changer le comportement d’un projet existant ; coder une règle propre à une organisation ; toucher grille des droits, équipe complète (SD), connecteurs par familles (CF) ; réintroduire `Expression_Besoin` ; écrire « vérifié (Linux) » sans un e2e qui joue le parcours réel ; simuler autre chose que l’appel système d’ouverture (UC-26).

## Critères vérifiables

1. Un fichier `tests/e2e/fin-b1-<uc>.spec.ts` par UC (UC-09 : `roles`, UC-10 : `objets-lies`, UC-19 : `cout-references`, UC-22 : `archivage`, UC-26 : `editeur`), chacun joué sur l’application construite, avec relance de l’application quand la persistance est en jeu.
2. Pour chaque essai vert à l’écriture : une mutation du produit constatée rouge, puis annulée, notée au journal.
3. `npm run typecheck` à 0, `npm run lint:boundaries` et `npm run lint:overlaps` propres à chaque commit.
4. Fin : `npx vitest run` et `node scripts/run-e2e.mjs` complets, résultats exacts ci-dessous.

## Demandes

(aucune à ce jour)

## Journal

- 2026-11-12 — Étape 0 : fiche écrite sur le code réel ; environnement préparé (`npm ci`, build, lanceur e2e). Rien à restituer encore comme « vérifié ».
