# Vérification V13q2 — suite qualité, seconde moitié (2026-10-27)

- **Branche** : `claude/v13q2-qualite-2`. **SHA vérifié (tête réelle au démarrage)** : `a65815795265be7c1278154cfeeafcc6217b0917` (a658157).
- **Poste** : conteneur Linux, Electron sous `xvfb`/trousseau gnome-keyring via `sh tests/qualite/avec-trousseau.sh <fichier> --reporter=list`. Aucun code modifié.
- Note de traçabilité : la fiche portait déjà une ligne de journal « Passage sur `8f6bfc2` … 27 essais » et aucun rapport n'existait. `8f6bfc2` est un commit ancestral (vague 33), pas la tête ; ce rapport est le passage fait sur `a658157`.

## Préparation (exécutée)

| Étape | Commande | Résultat | Durée |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | OK | 12,5 s |
| 2 | `apt-get install bubblewrap` + `gnome-keyring libsecret-tools dbus` | OK | 20 s |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` + `node scripts/one/build.mjs …` | OK (rustc 1.90.0 ; 143 fichiers, `qualified: true`) | 57 s |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK (Jackcess 5.0.3) | 5,6 s |
| 5 | `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` | OK, Electron installé (aucune erreur « failed to install correctly ») | 14 s |

## Résultats par fichier

| Fichier | Passés | Échoués | Ignorés |
|---|---|---|---|
| import-utf16 | 5 | 0 | 0 |
| parcours3-reunion-assistee | 3 | 0 | 0 |
| parcours5-extension | 1 | 0 | 0 |
| point-sur-ce-poste | 1 | 0 | 0 |
| propositions-deux-postes | 13 | 0 | 0 |
| reinscription-poste | 1 | 0 | 0 |
| roles-projet-equipe | 2 | 0 | 0 |
| sauvegarde-equipe | 1 | 0 | 0 |
| **Total** | **27** | **0** | **0** |

Aucun échec, donc aucune relance isolée nécessaire ; aucun `test.fail()` dans ces 8 fichiers (`QA_PREUVE` sans objet). Aucun nouvel échec.

## État des anomalies à la tête (ANOMALIES.md)

Toutes : **corrigée — le test passe sans marque**.
- QA-01 : `import-utf16.spec.ts:70` ; QA-02 : `:84` ; QA-05 : `:109` ; QA-03 : `:128`.
- QA-04 : `parcours3-reunion-assistee.spec.ts:94` (garde) et `:112` (témoin).
- QA-06 : `roles-projet-equipe.spec.ts:100`.
- QA-07 : `propositions-deux-postes.spec.ts:121` ; QA-08 : `:152` (4 variantes mine/theirs/manual/acknowledge) ; QA-09 : `:186` ; QA-10 : `:217`, `:240`, `:260` ; QA-11 : `:286` ; QA-12 : `:377` et `:386`.
- QA-13 et QA-14 : tests dans `equipe-deux-instances.spec.ts` (première moitié), **non rejouées ici**.

## Limites et points ouverts

- Message vu à l'exécution, sans échec de test : `sauvegarde-equipe` journalise deux « [renderer error] Le compte de ce poste a changé : rechargez l'écran » après restauration (compte courant `null`) ; le test passe. À juger par le coordinateur (comportement attendu ou bruit ?). Hypothèse, non analysée.
- Une seule passe par fichier (pas de répétition pour détecter l'instabilité). Sortie de `propositions-deux-postes` tronquée à la fin ; les essais 1–2 (parcours principal, QA-07 garde) sont comptés dans les « 13 passed » rapportés par Playwright.
- ODB réel, Windows, hors périmètre. Aucun correctif tenté.
