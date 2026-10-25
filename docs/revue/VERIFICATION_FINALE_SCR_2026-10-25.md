# Vérification finale de l'assemblage SCR (avec S1 et F1) — 2026-10-25

Chantier SCR-V2. Assemblage : `claude/scr-integration` (7b78efb, identique au point de départ de `claude/scr-v2-suite-finale`). Base de comparaison : résultats de `VERIFICATION_SCR_2026-10-25.md` (base `claude/orchestration-base` : 6 226 essais passés, 7 échecs OneNote). Linux x64, Node 22.22.0, `npm ci --ignore-scripts`. La base n'a pas été ré-exécutée ; on s'appuie sur le rapport précédent.

## Résultat

- **Vitest : 7 échecs, tous OneNote (les 7 connus), aucun échec nouveau.**
- **E2E : 1 échec nouveau** (`tests/e2e/meetings.spec.ts:17`), causé par le changement voulu de SCR-S1 (un seul point d'ordre du jour visible en tenue) ; le test n'a pas suivi. Demande consignée, pas de correctif (voir plus bas).
- Les deux régressions d'accès du rapport précédent (`acces-canaux-reunion` G1 et C8) n'échouent plus : correctifs apportés par SCR-F1 (`tests/integration/acces-canaux-reunion.test.ts` modifié).
- Les 7 bloquants `RESPONSABLE_CLOS` du registre ont disparu.

## Commandes et sorties

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | ok |
| `npm run typecheck` | exit 0 |
| `npm run lint:boundaries` | « conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` (= `npm run lint:overlaps`) | exit 0, « aucun chevauchement trouvé » ; « Assemblage : non déterminé » (mode statique) |
| `npx vitest run` (complet, jusqu'au résumé) | Test Files : 4 échoués, 583 passés, 3 ignorés (590). Tests : **7 échoués**, 6 296 passés, 5 « expected fail », 141 ignorés (6 449). 824 s |
| `node scripts/build.mjs` | exit 0 (nécessaire avant l'e2e : sans `dist/`, tous les e2e échouent en 130 ms, « Cannot find module dist/main/main.js » — problème d'environnement, pas de code) |
| `node scripts/run-e2e.mjs` sur 38 fichiers (réunions, providers-meeting-source, connecteurs, documents, extensions, imports, sec2b, team-setup, ux-gains-rapides, pil-voir-tout, recordings-micro) + recordings, recordings-shares | 64 essais : **58 passés, 2 échoués, 4 ignorés** (4,1 min) |

## Échecs vitest (7), tous connus

« Le lecteur OneNote facultatif est absent » : `tests/integration/documents-one.test.ts` (4), `tests/integration/formats-pieces.test.ts` (faux ONE), `tests/unit/formats-pieces.test.ts` (ONE lecteur asynchrone), `tests/unit/formats-matrix.test.ts` (preuves ONE manquantes). Identiques à la base.

## E2E

- Échec connu d'environnement : `documents-one.spec.ts:18` (lecteur OneNote absent, `documents.oneStatus` indisponible).
- **Échec nouveau : `tests/e2e/meetings.spec.ts:17`** (« réunion manuelle … »). Rejoué seul : échoue de la même façon (reproductible, pas un aléa). Il passait (6/6 e2e réunions) sur l'assemblage précédent.
  - Cause : `tests/e2e/meetings.spec.ts:89` attend `li.meetings-point` n° 2 avec une zone de texte saisissable ; or `src/renderer/features/meetings/SessionPanel.tsx:25` (`hidden={!current}`) et `SessionConsole.tsx` (SCR-S1, commits d97fc133 et ef7fb197) n'affichent plus que le point courant, avec Précédent / Suivant. Le comportement est voulu (en-tête de `SessionConsole.tsx`).
  - Pas de correctif de code : le défaut est dans le test, qui n'est pas parmi les fichiers modifiés par SCR (`git diff --name-only origin/claude/orchestration-base...HEAD`, 75 fichiers). **Demande consignée** : adapter `meetings.spec.ts` (cliquer « Suivant » avant de saisir les points 2 et 3, et revenir au besoin ; contrôler les assertions suivantes qui lisent les trois points) — à confier au responsable des e2e réunions.
- Ignorés (4) : `extensions-host.spec.ts:293` (bac à sable réel, utilisateur non root désigné absent), `imports-access.spec.ts:25` (Access), `imports-odb.spec.ts:24` ×2 (ODB / bwrap interne) : composants facultatifs absents dans cet environnement.
- Passés notamment : `meetings.spec.ts:244` et `:371`, `meetings-invite` ×2, `providers-meeting-source`, `recordings-micro` (micro simulé), `recordings`, `recordings-shares`, `sec2b-import-dossier`, `team-setup`, `ux-gains-rapides`, `pil-voir-tout`, connecteurs, documents (hors ONE), extensions, imports.

## Limites

- Non lancés ici : e2e hors liste demandée (le reste de `tests/e2e`), la base (ni vitest ni e2e) : comparaison faite avec le rapport précédent.
- Après correction de `meetings.spec.ts`, le parcours « saisie en séance » reste couvert par `essai-saisie-seance.test.ts` et `scr-s1-saisie.test.ts` (vitest, passés), mais **aucun e2e dédié à la console de séance / « Saisir un objet… »** n'a été exécuté : le parcours assemblé n'est donc pas prouvé de bout en bout par Electron.
- Composants facultatifs (OneNote, Access/ODB, bac à sable, micro réel, LibreOffice, Windows) non qualifiés ici.
- Sorties brutes conservées hors dépôt (scratchpad de la session) ; seul ce résumé est versionné.
