# Vérification V7a — assemblage `claude/scr-integration` (2026-10-26)

Aucune correction de code. Seuls ce rapport et la fiche V7a sont modifiés.

## Base vérifiée

- **SHA vérifié : `d21f0844f7dd7526cafbf5796b2bd70cfdad8a04`** (`Fiches REP-IMP-3, V7a, V7b1, V7b2 …`), tête de `origin/claude/scr-integration` (re-fetchée) et `HEAD` de `claude/v7a-vitest` au démarrage.
- Remarque : la branche locale `claude/scr-integration` de ce conteneur était périmée (`d5e10ad`, non ancêtre de la tête) ; c'est la version distante qui a été vérifiée.
- Environnement : Linux, Node v22.22.0, sans composants facultatifs préparés (OneNote, ODB).

## Commandes et résultats (réellement exécutés)

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | réussi |
| `npm run typecheck` | aucune erreur (tsc node + web) |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `node scripts/controle/check-overlaps.mjs --statique` | « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | **0 écart** : liens et images valides (119 images, 42 états identiques à STATUS.md, 45 citations, 25 extraits, référence 0b22c44) |
| `npx vitest run` (tâche de fond, sortie intégrale attendue, code de sortie 1) | durée 927,8 s |

## Suite vitest complète

- Fichiers : **626 passés, 4 échoués, 3 ignorés** (633).
- Essais : **6841 passés, 7 échoués, 141 ignorés, 5 échecs attendus (`it.fails`)** (6994).

## Échecs (7) — tous connus, aucun nouveau

| # | Essai | Cause (message réel) | Statut |
|---|---|---|---|
| 1-4 | `tests/integration/documents-one.test.ts` : l.41 (assertion `expected false to be true`), l.68, l.88, l.100 | `Le lecteur OneNote facultatif est absent. Préparez le composant…` levé à `src/backend/modules/documents/one.ts:122` (manifeste du composant introuvable) | connu (×4) |
| 5 | `tests/integration/formats-pieces.test.ts:76` (« faux ONE ») | même message | connu |
| 6 | `tests/unit/formats-pieces.test.ts:49` (« ONE passe par le vrai lecteur asynchrone ») | même message | connu |
| 7 | `tests/unit/formats-matrix.test.ts:128` (cases « couvertes » prouvées) | `expected [3 entrées] to deeply equal []` : repères `formats:one:import`, `formats:one:preview` (documents-one, conséquence de 1-4) et `formats:odb:import` (`tests/integration/imports-odb.test.ts`) non exécutés | connu (1 essai), voir réserve |

Réserve (point ouvert) : l'essai n° 7 est connu en tant qu'essai, mais la fiche ne mentionne que les causes OneNote. Ici une 3ᵉ entrée vient d'ODB : `imports-odb.test.ts` est entièrement ignoré par `describe.skipIf(!realOdbTests)` (`tests/fixtures/imports/odb/runtime.ts:10` : Linux **et** runtime préparé), faute de composant ODB préparé dans ce conteneur. Je l'attribue à l'environnement, sans l'avoir vérifié sur une machine où ODB est préparé ; je n'ai pas cherché dans l'historique (`git log -S`) si cette exigence est antérieure aux vagues 21-23. Le décompte (7) concorde avec la liste connue (4+2+1).

## Non exécuté / limites

- **E2E Playwright/Electron** (dont `documents-one.spec.ts:18`, échec connu) : hors mission (« suite vitest »), non lancés ; aucune conclusion sur eux. L'instabilité de lancement d'Electron n'a donc pas été observée.
- Essais ignorés (141) : non listés un à un ; une partie dépend de composants facultatifs absents (OneNote, ODB, Access) ou de la plateforme.
- Aucun essai ONE/ODB « réel » n'a tourné : ces lecteurs ne sont **pas vérifiés** ici.
- Une seule exécution : pas de relance pour mesurer l'instabilité.
- Cette vérification précède la passe finale après REP-IMP-3.

## Conclusion

Sur `d21f084` : typecheck, frontières, chevauchements statiques et guide sont propres ; la suite vitest n'a que les 7 échecs connus liés aux composants facultatifs absents, aucune régression nouvelle détectée dans ce qui a tourné.
