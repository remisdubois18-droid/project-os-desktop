# Vérification V7b2 — essais e2e, fichiers M à Z (2026-10-26)

## Résultat vérifié

- **Base vérifiée** : tête de `claude/scr-integration` = `d21f0844f7dd7526cafbf5796b2bd70cfdad8a04` (`git rev-parse origin/claude/scr-integration` identique à `HEAD` de la branche de travail au démarrage).
- **Commandes** : `npm ci --ignore-scripts` ; `node scripts/build.mjs` (réussi) ; puis, pour chacun des 70 fichiers, `node scripts/run-e2e.mjs tests/e2e/<fichier>` (un fichier à la fois, passe complète attendue jusqu'à `DONE`).
- **Fichiers exécutés** : 70 sur 70 (`tests/e2e/*.spec.ts` commençant par m à z, insensible à la casse) ; aucun omis.
- **Comptes d'essais (après relance des échecs)** : **100 passés, 2 échoués, 1 ignoré** (103 essais).
  - Première passe : 99 passés, 3 échoués, 1 ignoré.
  - `meetings-invite.spec.ts` : échec en première passe, **2 passés à la relance seul** (voir ci-dessous).
  - `sec2b-import-dossier.spec.ts` : 2 échoués en première passe, **2 échoués à la relance seul**.
- **Ignoré** : `vault.spec.ts:89` (« empaqueté : trousseau du système (DPAPI) … ») — `test.skip` si `PROJECT_OS_E2E_EXECUTABLE` absent (exécutable empaqueté non fourni, CH-93). **Non vérifié.**

## Échecs

### 1. Instabilité de lancement d'Electron (connue) — `meetings-invite.spec.ts:63`
Première passe : `electron.launch: Electron failed to install correctly` (`app.ts:63`), sur le tout premier essai (le binaire se téléchargeait : « Downloading Electron binary... »). Relancé seul : 2 passés. **Instabilité, pas un échec réel.**

### 2. NOUVEAU — `sec2b-import-dossier.spec.ts:118` et `:244` (échec réel, persistant après relance)
- Message : `electronApplication.evaluate: TypeError: Cannot read properties of undefined (reading 'id')`, à `dist/main/main.js:143561`, ligne `isMainWindowSender(event.sender.id, …)`, appelé depuis `asOwner` (`tests/e2e/sec2b-import-dossier.spec.ts:69`, via `:180`).
- Cause probable [hypothèse, lecture du code et de l'historique, non corrigée] : le test fabrique un événement IPC factice `{ senderFrame: … }` sans `sender` (spec `:~96`), alors que le gestionnaire `pos:invoke` lit désormais `event.sender.id`. Le contrôle d'expéditeur correspondant a été ajouté par le commit `08a2e20` « SCR-E4 : écran public de la séance (UC-30, D-42) » (2026-10-26) ; le fichier de spec date de `a6656ba` (2026-10-25) et n'a pas été adapté. Donc écart test/code, pas nécessairement régression produit.
- Statut : **nouveau** (non listé parmi les échecs connus). Aucun correctif appliqué (règle de la mission). À traiter par le responsable de SCR-E4 ou du fichier de spec.

## Échecs connus de la fiche
Aucun des échecs connus (OneNote : `documents-one.spec.ts:18`) n'appartient aux fichiers M à Z concernés ; `documents-*` commence par d, hors périmètre.

## Limites
- Un essai ignoré (ci-dessus), non exécuté.
- Journaux bruts dans le scratchpad de la session (non versionnés) ; chiffres relevés des lignes de synthèse de Playwright.
- Les fichiers A à L sont couverts par une autre session.
