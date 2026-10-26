# Vérification V7b1-final — e2e, fichiers de spec A à L (2026-10-26)

**Base vérifiée** : `2147f2997ee15bc43bae63fc92c83c9becf16503` (tête de `claude/scr-integration`, identique à `origin/claude/scr-integration` au démarrage). Aucun code modifié.

## Commandes exécutées
- `npm ci --ignore-scripts` ; `node node_modules/electron/install.js` (`dist` absent au départ, installé) ; `node scripts/build.mjs` (27 paquets, OK).
- `node scripts/run-e2e.mjs tests/e2e/<fichier>` pour chacun des **62** fichiers `tests/e2e/*.spec.ts` commençant par a à l (un par un, en tâche de fond, sorties complètes relues).
- Rejeu isolé : `documents-one`, `imports-profils`, `connectors-sources`, `documents-dossier-poste-neuf`.

## Résultats (passe complète)
- Fichiers : 62 exécutés, 61 sans échec, 1 en échec.
- Essais : **83 passés, 1 échoué, 4 ignorés**, 0 instable (flaky), 0 non exécuté.
- Aucune instabilité de lancement d'Electron observée.

## Échec
- `tests/e2e/documents-one.spec.ts:18` (assertion ligne 35) : « Le lecteur OneNote facultatif est absent. Préparez le composant avec l'application ; aucun téléchargement n'est effectué à l'import. » **Connu**. Rejoué seul : échoue à l'identique, donc échec réel (composant absent), non une instabilité.
- Aucun échec nouveau.

## Ignorés (4 essais, 3 fichiers)
- `extensions-host.spec.ts:293` (2 lignes de rapport) : `POS_E2E_SANDBOX_USER` non défini.
- `imports-access.spec.ts:25` : composant Access non préparé (JDK 21 / `npm run prepare:access`). Rien n'est prouvé pour Access.
- `imports-odb.spec.ts:24` : runtime Base Linux qualifié non fourni (`PROJECT_OS_ODB_TEST_RUNTIME`). Rien n'est prouvé pour ODB.

## Stabilité (seconde exécution isolée)
- `imports-profils` : 3 passés. `connectors-sources` : 2 passés. `documents-dossier-poste-neuf` : 1 passé. (Ils avaient aussi passé dans la passe complète.)

## Limites
- Seuls les fichiers a à l ont été exécutés ; m à z sont hors périmètre de cette fiche.
- Les essais vitest (OneNote, formats) n'ont pas été lancés (hors mission).
- Les parcours ignorés ci-dessus ne sont pas vérifiés.
