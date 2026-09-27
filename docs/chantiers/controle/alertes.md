# Alertes immédiates du contrôle des chevauchements

Journal en ajout seul. Chaque alerte signale un conflit qui peut faire travailler une session pour rien **pendant
qu'elle tourne**. Elle n'attribue rien : l'attribution et la levée relèvent de la coordination. Aucune alerte n'est
close tant que les sessions concernées n'ont pas reçu une consigne claire et que l'intégration n'a pas été vérifiée.

## 2026-09-27 00:10 UTC — à transmettre sans attendre

Instantané : `git fetch` du 2026-09-26 à 23:59 UTC ; coordination `63c344c`, G `c28c9ca`, H `87b6e1a`,
F `27ee8a4`. État des sessions lu à 00:00 UTC : H et coordination **en cours** ; A, C, D, E, F, G inactives.
Fusion à blanc = fusion de la branche sur `63c344c` dans un arbre temporaire, puis `tsc`, `check-boundaries.mjs`
et `vitest run` (sans e2e) ; rien n'a été poussé ailleurs que sur la branche de ce contrôle.

### A-1 — H (en cours) et G : tests bâtis sur des versions de méthodes fournies retirées

- Fait : `63c344c` (coordination, 23:54 UTC) retire `builtin.simple` 1.4.0 / 1.5.0 et `builtin.phases`
  1.1.0 / 1.2.0 (champ `charge`, type « Document », blocs `modules.risks` / `modules.finance`).
- Preuve : fusion à blanc de H → typage et frontières conformes, **4 tests en échec** (`tests/integration/imports.test.ts`
  × 3, dont « La méthode de ce projet n'a pas de type de document géré », `tests/unit/imports.test.ts` × 1) ;
  fusion à blanc de G → **5 tests en échec** dans `tests/unit/studio-2.test.ts` (champ `charge`, exemples de blocs).
  L'e2e de H en cours d'écriture (`tests/e2e/imports.spec.ts`, `87b6e1a`) sélectionne « Méthode simple (1.5.0) »,
  la colonne « Charge (j) » et l'import de documents.
- Consigne proposée : H et G fusionnent `origin/claude/cool-curie-c6snmd` avant d'écrire d'autres tests et bâtissent
  leurs jeux d'essai sur `tests/fixtures/example-methods.ts` ou sur les exemples appliqués explicitement
  (`src/core/{risks,finance,documents}/recommended.ts`).

### A-2 — F : conflit de fusion sur un fichier de F modifié par la coordination

- Preuve : `git merge-tree` de F (`27ee8a4`) sur `63c344c` → `CONFLICT (content)` dans `tests/e2e/portfolio.spec.ts`,
  modifié par `63c344c` (coordination) et par F (`5f60854`, `27ee8a4`).
- Consigne proposée : la coordination, auteur de la modification croisée, résout ce conflit à l'intégration de F (ou
  demande à F de fusionner la coordination avant la prochaine relance).

### A-3 — H : compte rendu CSV sans neutralisation des formules

- Preuve : `src/core/imports/csv.ts` (H) déclare `csvCell` et `toCsv`, mêmes noms que `src/core/backup/csv.ts` (A,
  intégré), sans le préfixe `'` des cellules commençant par `=`, `+`, `-`, `@` ; le compte rendu (`report.ts`) écrit
  des titres et messages issus du fichier importé.
- Consigne proposée : H réutilise la règle d'A (import de `csvCell` depuis `src/core/backup/csv.ts`, dépendance
  noyau → noyau autorisée) ou applique la même neutralisation, avec un test, avant son intégration.

### Pour mémoire — doublon de l'éditeur de formules (B / G)

Détecté et recadré par la coordination à 23:47 UTC ; G a abandonné `expression-builder.ts` et `FormulaEditor.tsx`
(`21dc934`) et ne garde qu'une implémentation (`expression-editing.ts`, `ExpressionEditor.tsx`). **Non résolu** au
sens du contrôle tant que l'intégration de G n'est pas vérifiée (voir A-1).

## 2026-09-27 00:30 UTC — suivi des alertes du 00:10

- A-1 : **H l'avait déjà traitée seul** à 00:09 (`8e963aa`, `ab510bf` : fusion de `63c344c`, tests sur
  `tests/fixtures/example-methods.ts` ; fusion à blanc conforme, 330 tests) — entrée CH-20 « corrigé sur branche ».
  **Toujours ouverte pour G** (CH-03 : `c28c9ca` inchangé, 5 tests en échec sur l'assemblage).
- A-2 : inchangée (CH-04, conflit de F).
- A-3 : inchangée (`csvCell` de H à `ab510bf` sans neutralisation) ; H est inactif, en attente de la décision H-5.
- Nouvelle : H-5 (CH-19) — la règle 5 de `CONTRACTS.md` et la fiche H se contredisent ; la session H attend la
  réponse de la coordination.
