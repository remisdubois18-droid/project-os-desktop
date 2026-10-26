# E2E-ELEC — Le binaire d'Electron est préparé avant les essais (cause des « failed to install correctly »)

- **Branche** : `claude/e2e-elec-binaire` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : transversal (qualité des essais)
- **État** : réalisé et poussé sur `claude/e2e-elec-binaire` le 2026-10-26 (voir Journal) ; en attente d'intégration par ORCH
- **Source** : constat des vérifications V6 et V7 : « Electron failed to install correctly » en tête de passe e2e et, une fois, au chargement de la suite vitest `documents-dossier-partage.test.ts` ; cause établie par V7b1 et V7b2 : `npm ci --ignore-scripts` ne télécharge pas le binaire (`node_modules/electron/dist` absent) et le premier `require('electron')` tente de le télécharger en plein essai (`node_modules/electron/index.js`, `downloadElectron()`), ce qui échoue ou dépasse le délai ; `node node_modules/electron/install.js` avant la passe supprime l'instabilité (observé : aucune instabilité dans les passes où il a été lancé)
- **Estimation** [H] : 1 à 2,5 $; arrêt à 4 $.

## Mission

Le lanceur `scripts/run-e2e.mjs` (et la commande `npm test` / vitest) ne préparent pas le binaire d'Electron : après `npm ci --ignore-scripts` (la commande de référence des sessions), le **premier** essai déclenche le téléchargement et échoue de façon intermittente. **Mission** :
1. Un script `scripts/ensure-electron.mjs` **idempotent** : si `node_modules/electron/dist` (ou le fichier `path.txt` que lit `electron/index.js`) manque, il exécute `node node_modules/electron/install.js`, **attend la fin**, vérifie que le binaire existe, et sinon **échoue avec un message clair en français** (jamais un échec muet, jamais de contournement du contrôle de somme d'Electron) ; s'il est déjà prêt, il ne fait rien et le dit en une ligne. Aucun réseau n'est ouvert hors de ce que `install.js` fait déjà.
2. `scripts/run-e2e.mjs` l'appelle avant `playwright test` (une fois par passage, avant le dossier temporaire). `package.json` : un script `pretest` (ou équivalent) qui l'appelle avant `vitest run` **sans changer les dépendances ni les autres scripts** ; si un `pretest` change le comportement de `npm run verify`, dis-le.
3. Un essai unitaire `tests/unit/ensure-electron.test.ts` du script (système de fichiers et lancement injectés ou simulés : binaire présent → rien ; absent → installation appelée puis contrôle ; installation en échec → code de sortie non nul et message), écrit d'abord et constaté rouge.
4. **Preuve réelle** : supprime `node_modules/electron/dist` (sauvegarde-le d'abord ou laisse l'installation le recréer), lance `node scripts/ensure-electron.mjs` puis `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/sec2b-import-dossier.spec.ts` : passé, sans l'erreur. Dis dans la fiche si le réseau de la session a permis le téléchargement ; sinon arrête-toi et écris-le.
5. Une phrase dans `docs/guide/01-installer-demarrer.md` ou le fichier de développement approprié (cherche où `npm ci --ignore-scripts` est cité) pour dire que le binaire d'Electron est préparé par ces commandes.

## Fichiers attribués (seuls modifiables)

- `scripts/ensure-electron.mjs` (nouveau), `scripts/run-e2e.mjs` (uniquement l'appel du script avant `playwright test` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `package.json` (uniquement le script de préparation avant `vitest run` ; aucune dépendance, aucun autre script)
- `tests/unit/ensure-electron.test.ts` (nouveau)
- `docs/guide/01-installer-demarrer.md` (uniquement la phrase sur le binaire d'Electron ; passage accordé le 2026-10-26 par ORCH, P-6) ou le fichier de développement qui cite `npm ci --ignore-scripts` (à dire dans la fiche)
- `docs/chantiers/E2E-ELEC-binaire.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B). Parallèle à SEC-D1 et SCR-E6. Preuve exigée : voir la mission (essai rouge d'abord, preuve réelle avec suppression du binaire, e2e rejoué) ; `typecheck`, `lint:boundaries`.
2026-10-26 — Étape 0 : base `77a8c32` (fiche présente) ; `npm ci --ignore-scripts` ok ; `node_modules/electron/dist` et `path.txt` absents au départ.
2026-10-26 — Étape 1 : `tests/unit/ensure-electron.test.ts` écrit d'abord, constaté rouge (module `scripts/ensure-electron.mjs` absent).
2026-10-26 — Étape 2 : `scripts/ensure-electron.mjs` (fonction `preparerElectron` à dépendances injectées ; `assurerElectron` pour le dépôt) ; essai unitaire vert (8 essais ; un essai « installateur introuvable » ajouté).
2026-10-26 — Étape 3 : appel dans `scripts/run-e2e.mjs` (avant le dossier temporaire) et script `pretest` dans `package.json` (aucune dépendance, aucun autre script).
2026-10-26 — Étape 4 (preuve réelle) : le réseau de la session a permis le téléchargement. Binaire absent au départ → `node scripts/ensure-electron.mjs` l'installe (code 0) ; 2e appel : « déjà prêt » sans rien lancer ; `dist` supprimé puis script relancé : réinstallé ; `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/sec2b-import-dossier.spec.ts` : 2 passés, sans l'erreur. `dist` supprimé encore, puis le seul lanceur e2e : il prépare le binaire lui-même, 2 passés.
2026-10-26 — Étape 5 : phrase ajoutée dans `docs/DEVELOPMENT.md` (c'est là que `npm ci` est cité ; `docs/guide/01-installer-demarrer.md` ne cite pas `npm ci`, donc non modifié). Effet sur `npm run verify` : `check` → `npm run test` déclenche `pretest` ; sans effet de plus que « déjà prêt » quand le binaire existe, sinon l'installation a lieu avant vitest.
2026-10-26 — Étape 6 : `typecheck`, `lint:boundaries`, `lint:overlaps` conformes ; `npm test -- tests/unit/ensure-electron.test.ts` vert avec `pretest` exécuté. Suite complète non lancée (règle d'économie).

## Demandes au coordinateur

(aucune) — Point ouvert : `docs/DEVELOPMENT.md` n'est pas dans les fichiers attribués ; choisi car la fiche prévoit « le fichier de développement qui cite `npm ci` » (à confirmer par ORCH).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
