# Vérification V7a-final — 2026-10-26

**SHA vérifié** : `2147f2997ee15bc43bae63fc92c83c9becf16503` (tête de `origin/claude/scr-integration`, fiche V7a-final présente ; la branche locale `claude/scr-integration` était en retard sur `d5e10ad`, non utilisée). Aucun correctif de code.

## Commandes et résultats (résultats vérifiés)

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | réussi |
| `npm run typecheck` | sortie 0 |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` | « aucun chevauchement trouvé » (sortie 0) |
| `node docs/guide/verifier-guide.mjs` | **0 écart** (119 images, 42 états identiques à STATUS.md, 45 citations, 25 extraits) |
| `npx vitest run` (fond, sortie fichier, attendue jusqu’à `EXIT=`) | sortie 1 ; durée 1020 s |

Vitest : **Fichiers** 5 échoués / 626 passés / 3 ignorés (634). **Essais** 7 échoués / 6851 passés / 141 ignorés / 5 échecs attendus (`it.fails`) (7004).

## Échecs

**Connus (7 essais, exactement la liste attendue)** — cause commune : `PosError: Le lecteur OneNote facultatif est absent` (`src/backend/modules/documents/one.ts:277`), composant non préparé ici.
- `tests/integration/documents-one.test.ts` ×4 (assertion ligne 41 : `status.available` faux, etc.)
- `tests/integration/formats-pieces.test.ts` ×1 (« faux ONE ») et `tests/unit/formats-pieces.test.ts:49` ×1 (« ONE passe par le vrai lecteur asynchrone ») — soit ×2 pour `formats-pieces`
- `tests/unit/formats-matrix.test.ts` ×1 (cases `formats:one:import` etc. non prouvées car `documents-one` échoue ; conséquence des précédents)

**Nouveau : aucun essai.** Un échec de *suite* (fichier non chargé, 0 essai exécuté) : `tests/integration/documents-dossier-partage.test.ts` — `Error: Electron failed to install correctly` (`node_modules/electron/index.js:43`). C’est l’instabilité d’Electron annoncée dans la fiche, pas une régression : relancé seul, **11/11 passés**.

`controle-chevauchements-portee.test.ts` : n’apparaît pas dans les échecs de la suite complète (passé).

## Limites / non exécuté
- **e2e Playwright/Electron non lancés** (`npm run test:e2e`) : la fiche ne les met pas dans la mission ; donc `documents-one.spec.ts:18` (échec connu) non revérifié, et rien n’est affirmé sur les e2e.
- `node node_modules/electron/install.js` non lancé avant la passe : `node_modules/electron/dist` était absent au début (npm ci --ignore-scripts) ; il était présent à la fin de la suite (origine non élucidée).
- Les 7 échecs OneNote ne sont pas qualifiés comme « passants » ici : le lecteur facultatif est absent de cet environnement (hypothèse sur la plate-forme ; non testé avec le composant).
- La fiche contient deux consignes contradictoires (« ne lance pas la suite complète » dans les règles d’économie vs mission) ; la mission et la demande explicite ont prévalu.
