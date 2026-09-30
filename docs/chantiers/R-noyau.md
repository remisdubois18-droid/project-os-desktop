# Chantier R — Noyau : petites fonctions et écarts de la coordination

- **Branche** : `claude/chantier-r-noyau` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-21 (EC-14, EC-19), UC-19 (coût dans les références, EC-55), UC-25 et UC-27 (EC-51, décision R-41),
  UC-06 (EC-45, formats d'import restants), UC-09 (rôles de phase, `UC09.roles`), transversal (`TECH.normalisation-texte`,
  CH-12, CH-15) ; décisions R-12, R-39, R-41
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : contrats partagés (`src/core/contracts/**`, coordination : tout besoin de contrat va
  dans « Demandes au coordinateur ») ; `src/backend/modules/types.ts`, les `index.ts` et `migrations.ts` des modules,
  `src/renderer/features/history/JournalPage.tsx`, `src/core/history-text.ts` (coordination) ; conversions d'import
  lues par M (`src/core/imports/convert.ts`, `plan.ts` : **ajouts seulement** dans `src/core/imports/**`).

## Principes (décidés)

- Un lot = une fonction du registre, avec ses tests ; ordre ci-dessous ; poussée après chaque lot.
- Aucune règle métier propre à une organisation ; aucune valeur d'exemple présentée comme validée.
- Les copies de normalisation situées dans des fichiers d'autres chantiers actifs (L : `src/backend/modules/documents/service.ts`,
  `src/core/documents/sources.ts`) ne sont **pas** touchées : demande à la coordination.

## Mission (vague 7), dans l'ordre

1. **R1 — EC-14 (`UC21.trace-amont`)** : une dépendance entre projets apparaît aussi dans l'historique du projet
   amont (paramètre de lecture demandé à la coordination si le contrat `history.*` l'exige).
2. **R2 — `TECH.normalisation-texte` (CH-12, CH-15)** : une seule fonction `src/core/domain/text.ts` pour comparer des
   textes sans accents ni casse ; les copies des fichiers attribués la réutilisent ; tests d'équivalence.
3. **R3 — EC-51 (décision R-41)** : un export enregistré sous un nom existant est **remplacé si la personne a confirmé**
   dans la fenêtre d'enregistrement ; jamais un fichier du dossier de l'espace (chemin réel) ; remplacement atomique ;
   e2e.
4. **R4 — EC-19** : optimisation du portefeuille sur de gros espaces (mesure dans Electron : 229 et 537 ms, au-dessus du
   seuil de 200 ms) ; banc reproductible ; la mesure sous Windows reste au propriétaire.
5. **R5 — EC-55 (coût dans les références, UC-19)** : les références (baselines) capturent aussi le coût prévu quand le
   module Finances est configuré ; comparaison affichée ; aucun montant inventé.
6. **R6 — EC-45 (formats d'import restants)** : `.vcf` (lecture vCard commune `src/core/imports/vcard.ts`, que M
   réutilisera pour CardDAV), `.mpx`, XML de projet (MSPDI) ; correction de la matrice pour l'UTF-16 (le décodage UTF-16
   LE avec BOM est testé : vérifier de bout en bout). `.mpp`, `.odb`, `.accdb` : hors mission (convertisseur et licence).
7. **R7 — `UC09.roles` (rôles de phase)** : **conception d'abord** (ADR dans cette fiche : rôles d'une phase, lien avec
   les rôles de comptes de K, attention au nom `RolesSchema` déjà pris par les rôles de champs) ; revue de la
   coordination ; contrat écrit par la coordination ; puis code.

**Critères** : `npm run verify` vert après chaque lot ; tout ce qui n'est vérifiable que sous Windows écrit « non
vérifié ».

## Fichiers attribués (seuls modifiables)

- R1 : `src/backend/modules/core/history.ts`, `src/renderer/features/projects/ProjectHistory.tsx`, `tests/integration/history-amont*.test.ts`, `tests/e2e/history-amont*.spec.ts`
- R2 : `src/core/domain/text.ts`, `src/core/studio/editing.ts`, `src/core/meetings/similarity.ts`, `src/core/meetings/config.ts`, `src/renderer/features/studio/ModulesEditor.tsx`, `src/core/portfolio/workload.ts`, `tests/unit/text*.test.ts`
- R3 : `src/main/shell-handlers.ts`, `tests/e2e/save-dialog*.spec.ts`, `tests/unit/save-dialog*.test.ts`
- R4 : `src/core/portfolio/indicators.ts`, `src/backend/modules/portfolio/service.ts`, `tests/integration/portfolio-perf*.test.ts`, `scripts/bench/**`
- R5 : `src/core/domain/baselines.ts`, `src/backend/modules/core/baselines.ts`, `src/renderer/features/projects/BaselinesTab.tsx`, `src/core/finance/**`, `src/backend/modules/finance/service.ts`, `tests/integration/baselines-cost*.test.ts`, `tests/e2e/baselines-cost*.spec.ts`
- R6 : `src/core/imports/vcard.ts`, `src/core/imports/mpx.ts`, `src/core/imports/mspdi.ts` (nouveaux), `src/core/imports/formats.ts` (ajouts), `src/backend/modules/imports/service.ts`, `src/renderer/features/imports/**`, `tests/unit/imports-*.test.ts`, `tests/integration/imports-*.test.ts`, `tests/e2e/imports-*.spec.ts` (nouveaux fichiers seulement)
- R7 (après la revue de l'ADR et le contrat) : `src/core/domain/method-validation.ts`, `src/core/studio/simulation.ts`, `src/renderer/features/studio/ViewsPhasesEditor.tsx`, `src/backend/modules/core/phases.ts`, `src/renderer/features/projects/PhasesTab.tsx`, `tests/unit/phase-roles*.test.ts`, `tests/integration/phase-roles*.test.ts`, `tests/e2e/phase-roles*.spec.ts`
- `docs/chantiers/R-noyau.md`

## Demandes au coordinateur

(aucune)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décisions R-39, R-41).
