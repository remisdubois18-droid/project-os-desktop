# Vérification V8a — 2026-10-26 (sans correctif)

**SHA vérifié** : `067d757323b0656a70447b0ae4ab2af38fe8c7d8` (tête de `claude/scr-integration` = `origin/claude/v8a-vitest` au démarrage, arbre propre). Node v22.22.0. Aucun code modifié.

## Résultats vérifiés (commandes exécutées)

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK (exit 0) |
| `npm run typecheck` | OK (exit 0) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `node scripts/controle/check-overlaps.mjs --statique` | « aucun chevauchement trouvé » ; bloquants nouveaux 0, bloquants connus du registre 0 (mode statique : branches et symboles non contrôlés) |
| `node docs/guide/verifier-guide.mjs` | OK, **0 écart** (119 images, 42 états identiques à STATUS.md, 45 citations, 25 extraits ; référence a3cf35e) |
| `node scripts/ensure-electron.mjs` | Binaire absent → `install.js` exécuté par le script → « installé et prêt ». **Aucune erreur « failed to install correctly »** (0 occurrence dans la sortie vitest) |
| `npx vitest run` (complet, une seule exécution, sortie attendue jusqu’au bilan) | 636 fichiers : **629 passés, 4 échoués, 3 ignorés** ; 7029 tests : **6876 passés, 7 échoués, 141 ignorés, 5 échecs attendus (`it.fails`)** ; durée 851,7 s |

## Échecs (7, tous connus ; aucun nouveau)

Cause commune : le composant facultatif du lecteur OneNote est absent sur ce poste (`documents.oneStatus` → `available: false`, message « Le lecteur OneNote facultatif est absent. Préparez le composant avec l’application… »). Échec de `src/backend/modules/documents/one.ts:277` (`readOne`).

- `tests/integration/documents-one.test.ts:41` ×4 (import/aperçu Unicode, tableau, encre, synchronisation) : `expect(status.available).toBe(true)` reçoit `false`. Connu.
- `tests/integration/formats-pieces.test.ts` ×1 (« faux ONE : import refusé… ») et `tests/unit/formats-pieces.test.ts:49` ×1 (« ONE passe par le vrai lecteur asynchrone ») : même `PosError`. Connu.
- `tests/unit/formats-matrix.test.ts:128` ×1 : preuves « manquantes » `formats:one:import`, `formats:one:preview` (conséquence du lecteur absent) **et** `formats:odb:import` (`tests/integration/imports-odb.test.ts`, description ignorée car `realOdbTests` exige Linux et une exécution ODB préparée, `tests/fixtures/imports/odb/runtime.ts:10`). Le test est dans la liste connue, mais la troisième preuve (ODB) n’y est pas mentionnée : **point à confirmer par ORCH** (composant ODB non préparé ici, même nature « composant facultatif absent »).

## Relance isolée

`npx vitest run` sur `documents-one`, les deux `formats-pieces`, `formats-matrix` et `controle-chevauchements-portee` : 5 fichiers, 70 passés, **7 échoués (les mêmes)**, 1 ignoré. Les 7 sont donc **reproductibles = échecs réels** (composant absent), pas une instabilité. `controle-chevauchements-portee.test.ts` passe, y compris dans la suite complète.

## Non exécuté / limites

- **e2e Playwright** (`npm run test:e2e`, dont `documents-one.spec.ts:18`) : non lancé, hors de la commande demandée ; non vérifié.
- Composants facultatifs (OneNote, ODB/Access) non préparés : leurs tests réels n’ont pas tourné ; ni LibreOffice ni autre plateforme évalués.
- Contrôle des chevauchements en mode statique seulement.
- Sans pull request ; fiche et rapport seuls modifiés.
