# Vérification V8b2 — essais e2e, fichiers de spec M à Z (2026-10-26)

Passe sans correctif. Aucun fichier de code modifié.

## Résultat vérifié

- **SHA vérifié** : `067d757323b0656a70447b0ae4ab2af38fe8c7d8` (tête de `claude/scr-integration`, identique à `origin/claude/scr-integration` ; fiche présente ; arbre propre au départ).
- Commandes : `npm ci --ignore-scripts` ; `node scripts/build.mjs` (« Build terminé : dist/ (27 paquets regroupés) ») ; puis, pour chacun des **70 fichiers** `tests/e2e/*.spec.ts` dont le nom commence par m à z, `node scripts/run-e2e.mjs tests/e2e/<fichier>` (un fichier à la fois, sortie dans un fichier, passe menée jusqu'à la fin).
- **70 fichiers exécutés, 70 sorties avec le code 0.**
- Essais (somme des lignes de bilan de Playwright) : **102 passés / 0 échoué / 1 ignoré / 0 instable**.
- Ignoré : `vault.spec.ts:89` « empaqueté : trousseau du système (DPAPI) » — `test.skip` voulu, nécessite `PROJECT_OS_E2E_EXECUTABLE` (exécutable empaqueté, CH-93), absent ici.
- **Rejeu isolé exigé** (seconde exécution) de `sec2b-import-dossier`, `meetings-slides`, `meetings-slide-page`, `meetings-public-screen` et `scr-seance-compte-rendu` (aucun fichier `slides*` ni `seance*` n'existe ; ce sont les équivalents `meetings-*` et `scr-seance-*`) : **8 passés / 0 échoué** (exit 0).
- Aucun échec connu de la zone M–Z n'est apparu ; aucun échec nouveau.

## Incident d'installation d'Electron (E2E-ELEC) — à rapporter

Au tout premier lancement (`meetings-invite.spec.ts`), `scripts/ensure-electron.mjs` a lancé `install.js` d'Electron (binaire absent après `npm ci --ignore-scripts`). Le téléchargement a échoué, sortie complète :

```
Binaire d'Electron absent : exécution de node_modules/electron/install.js (téléchargement, contrôle de somme compris).
AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:
  assert(!this.paused)
    at Parser.finish (node_modules/undici/lib/dispatcher/client-h1.js:374:5)
    at TLSSocket.onHttpSocketEnd (node_modules/undici/lib/dispatcher/client-h1.js:959:30)
    ...
Node.js v22.22.0
Échec : install.js d'Electron s'est terminé avec le code 1 (réseau ou contrôle de somme refusé ?). Le contrôle de somme n'est pas contourné ; corriger la cause puis relancer « node scripts/ensure-electron.mjs ».
```

Il ne s'agit pas du message « Electron failed to install correctly ». Cause probable (hypothèse, non prouvée) : connexion TLS coupée en cours de téléchargement via le proxy sortant de l'environnement (le proxy a journalisé un refus 403 vers `redirector.gvt1.com:443` à ce moment, hôte vraisemblablement distinct de celui d'Electron). Une relance de `node scripts/ensure-electron.mjs` a ensuite réussi (binaire prêt) ; je n'ai pas lancé `install.js` à la main. Cette première boucle, interrompue après un seul fichier en échec d'installation, a été écartée ; **la passe comptée ci-dessus est la seconde, complète, sur 70 fichiers**. Classement : instabilité d'installation d'Electron en début de passe (réseau), le lanceur n'est pas capable de la réessayer lui-même.

## Limites

- Linux, Xvfb, non root ; exécutable empaqueté non disponible (1 essai ignoré, voir ci-dessus).
- Les comptes viennent du bilan Playwright de chaque fichier ; fichiers lancés séparément, pas en parallèle.
- La ligne de journal préexistante de la fiche (« 70 fichiers … sur 2147f29 … ») était une copie de la passe V7b2-final, non une exécution de cette passe ; elle a été remplacée.

## Points ouverts

- Suggestion pour E2E-ELEC (hors périmètre ici) : `ensure-electron.mjs` pourrait réessayer une fois le téléchargement après une erreur réseau.
