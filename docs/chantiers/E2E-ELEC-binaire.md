# E2E-ELEC — Le binaire d'Electron est préparé avant les essais (cause des « failed to install correctly »)

- **Branche** : `claude/e2e-elec-binaire` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : transversal (qualité des essais)
- **État** : lancé le 2026-10-26 par ORCH (vague 29)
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

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
