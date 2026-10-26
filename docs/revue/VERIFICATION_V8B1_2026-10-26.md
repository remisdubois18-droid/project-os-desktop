# Vérification V8b1 — e2e, fichiers de spec A à L (2026-10-26)

**SHA vérifié** : `067d757323b0656a70447b0ae4ab2af38fe8c7d8` (tête de `claude/scr-integration`, identique à `origin/claude/scr-integration` au démarrage). Aucun code modifié.

## Commandes exécutées
- `npm ci --ignore-scripts` : code 0 ; `node scripts/build.mjs` : code 0.
- `node scripts/run-e2e.mjs tests/e2e/<fichier>` pour chacun des **62** fichiers `tests/e2e/[a-l]*.spec.ts`, un par un.

## Résultat [vérifié]
| Fichiers | Passés | Échoués | Ignorés |
|---|---|---|---|
| 62 | 83 | 1 | 4 |

- **Échec** : `documents-one.spec.ts:18` — `documents.oneStatus` renvoie `available: false` (`expect(status.available).toBe(true)`, ligne 35). **Connu** (composant OneNote absent). Relancé seul : même échec, donc échec réel et non une instabilité.
- **Aucun échec nouveau.**
- **Ignorés (4)** : `extensions-host` ×1 (`POS_E2E_SANDBOX_USER` non défini, demande N-3) ; `imports-access` ×1 (composant Access non préparé, JDK 21 requis) ; `imports-odb` ×2 (runtime Base Linux `PROJECT_OS_ODB_TEST_RUNTIME` absent). Ces parcours ne sont **pas prouvés**.

## Rejeux isolés (stabilité)
`imports-profils` 3/3 passés ; `connectors-sources` 2/2 passés ; `documents-dossier-poste-neuf` 1/1 passé ; `documents-one` 1 échoué (connu). Chacun a donné le même résultat que dans la passe principale.

## Instabilité de lancement d'Electron (E2E-ELEC)
Au tout premier lancement (`access-code.spec.ts`), `scripts/ensure-electron.mjs` a lancé `install.js` (binaire absent) qui s'est arrêté par `AssertionError [ERR_ASSERTION]: assert(!this.paused)` dans `undici/lib/dispatcher/client-h1.js:374` (socket TLS fermé pendant le téléchargement ; le proxy de l'environnement journalisait des 403 sur `redirector.gvt1.com`). Message final du lanceur : « install.js d'Electron s'est terminé avec le code 1 (réseau ou contrôle de somme refusé ?). Le contrôle de somme n'est pas contourné… ». Le message « failed to install correctly » **n'est pas apparu**. Le binaire était ensuite présent (« déjà prêt ») ; la passe complète a été relancée depuis le début (la première passe, interrompue après ce fichier, est écartée) et aucun autre échec de lancement n'a eu lieu. Je n'ai pas établi si le binaire a été achevé par le premier `install.js` ou autrement : point ouvert pour E2E-ELEC (le lanceur n'a pas retenté de lui-même).

## Limites
Seuls les fichiers A à L ont tourné (M à Z : autre session). Les 4 essais ignorés ne prouvent rien. Environnement : conteneur Linux, sortie réseau filtrée.
