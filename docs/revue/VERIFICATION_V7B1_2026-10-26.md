# Vérification V7b1 — essais de bout en bout, fichiers de spec A à L (2026-10-26)

**Base vérifiée** : tête de `claude/scr-integration`, SHA exact `d21f0844f7dd7526cafbf5796b2bd70cfdad8a04` (`git log -1` ; identique à `origin/claude/scr-integration`). Aucun code modifié.

## Commandes exécutées
- `npm ci --ignore-scripts` : réussi.
- `node scripts/build.mjs` : réussi (27 paquets regroupés).
- `node node_modules/electron/install.js` : le binaire Electron est absent après `--ignore-scripts` (`node_modules/electron/dist` inexistant) ; l'installation du binaire a été faite avec le script d'installation d'Electron lui-même. Aucune instabilité « failed to install correctly » n'a ensuite été observée (recherche dans les 62 sorties).
- Passe : `node scripts/run-e2e.mjs tests/e2e/<fichier>` un fichier à la fois, en tâche de fond, sortie dans un fichier par fichier ; passe attendue jusqu'à la fin (62/62 fichiers terminés).

## Résultat [vérifié, sorties lues]
- **Fichiers exécutés : 62** (tous les `tests/e2e/*.spec.ts` de a à l, sur 132 au total) : access-code, access-consequences-reach, access-consequences, access, audit-audio-interruption, audit-formats, audit-unsaved-forms, barre-laterale-compte, baselines-cost, baselines, budget-import, checklist, cockpit, communications, connectors-equipe-bandeau, connectors-lignes-signalees, connectors-mail, connectors-rapprochement, connectors-sources, connectors-webdav, connectors, copie-partielle, dashboard, document-active-content, documents-dossier-accueil, documents-dossier-partage, documents-dossier-poste-neuf, documents-exemple, documents-export-pdf, documents-export-vues, documents-macros, documents-one, documents-pdf, documents-pieces, documents-xlsb, documents, export-au-choix, extension-origin, extensions-applied, extensions-apply, extensions-code, extensions-host, extensions-panel, extensions-panels-droit, extensions-schedule, extensions-x3, extensions, finance-capacity-unit, finance, formats, forms, guide-captures, history-amont, hosting, imports-access, imports-formats-extra, imports-odb, imports-profils, imports-refus, imports, kanban-scroll, local-stt (`.spec.ts` chacun).
- **Essais : 83 passés, 1 échoué, 4 ignorés** (somme des lignes de bilan de Playwright de chaque fichier).
- Fichiers à code de sortie 0 : 61 ; code 1 : 1 (`documents-one.spec.ts`).

## Échec
- `tests/e2e/documents-one.spec.ts:18` — « ONE réel : import de dossier, refus, pages et pertes visibles… » : `Error: Le lecteur OneNote facultatif est absent. Préparez le composant avec l'application ; aucun téléchargement n'est effectué à l'import.` Relancé seul une fois : même échec. **Échec connu** (annoncé dans la fiche), cause : composant facultatif absent. Aucun échec nouveau.

## Essais ignorés (4) et pourquoi
- `extensions-host.spec.ts:293` (1) — bac à sable avec utilisateur non root : `POS_E2E_SANDBOX_USER` non défini ou lancement hors root (garde ligne 295).
- `imports-access.spec.ts:25` (1) — composant Access non préparé (garde ligne 24).
- `imports-odb.spec.ts:24` (2) — `PROJECT_OS_ODB_TEST_RUNTIME` non défini (garde ligne 9) : parcours ODB réel et refus « bwrap interne absent ».
Ces 4 essais n'ont **pas tourné** : rien n'est prouvé pour eux.

## Limites
- Un seul passage par fichier, sauf `documents-one` (relancé). Passage en root sous xvfb ; composants facultatifs (OneNote, Access, runtime ODB) absents, donc les parcours qui en dépendent ne sont pas prouvés.
- Fichiers `m` à `z` hors périmètre (autre session).
- Pas de capture des 7 essais vitest connus (hors périmètre de cette fiche).
