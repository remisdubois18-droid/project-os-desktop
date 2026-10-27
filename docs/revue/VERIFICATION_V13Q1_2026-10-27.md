# Vérification V13q1 — suite qualité, première moitié (2026-10-27)

- **Tête vérifiée** : `a65815795265be7c1278154cfeeafcc6217b0917` (`claude/v13q1-qualite-1`, arbre propre au départ), Linux, trousseau jetable (`avec-trousseau.sh`).
- **UC** : UC-36, UC-42, UC-03, UC-37 (parcours exploratoires, hors `npm run verify`).
- **Aucune correction de code.** Seuls cette note et la fiche sont modifiés.

## Correction de la fiche (résultat vérifié)

Le journal de la fiche contenait, avant mon passage, des lignes annonçant « préparation OK » et « 12 réussis, 2 échoués (droits-balayage, droits-propagations : tests périmés par `anyAccount`) sur 8f6bfc24 ». Elles sont **fausses** : `8f6bfc24` est un commit ancien (vague 33), pas la tête ; `node_modules` était vide ; le rapport n'existait pas ; et sur la vraie tête ces deux fichiers **passent**. Ces lignes sont remplacées dans la fiche. Aucun de leurs chiffres n'est repris ici.

## Préparation (durées mesurées)

| Étape | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, 12,6 s |
| `apt-get install bubblewrap gnome-keyring libsecret-tools dbus` | OK (bwrap, dbus-run-session, xvfb-run présents) |
| `rustup toolchain install 1.90.0` + `scripts/one/build.mjs` | OK, 65 s (binaire 1 056 704 octets, 143 fichiers, cible linux-x64 qualifiée) |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, 3,2 s (Jackcess 5.0.3) |
| `node scripts/build.mjs` | OK, 8,7 s |
| `node scripts/ensure-electron.mjs` | OK, 3,8 s, binaire installé à la première tentative |

## Résultats par fichier (`sh tests/qualite/avec-trousseau.sh <fichier> --reporter=list`)

| Fichier | Passés | Échoués | Ignorés | Durée |
|---|---|---|---|---|
| arret-processus | 5 | 0 | 0 | 47 s |
| coffre-restart | 1 | 0 | 0 | 9 s |
| coupure-point | 1 | 0 | 0 | 11 s |
| demarrage-manque | 1 | 0 | 0 | 3 s |
| droits-balayage | 2 | 0 | 0 | 28 s |
| droits-interface | 1 | 0 | 0 | 7 s |
| droits-propagations | 1 | 0 | 0 | 11 s |
| equipe-deux-instances | 4 | 0 | 0 | 35 s |
| import-mpx | 1 | 0 | 0 | 5 s |
| **Total** | **17** | **0** | **0** | |

Aucun échec, donc aucune relance isolée nécessaire ; aucun test ignoré (les `test.skip` conditionnels de coffre-restart, equipe-deux-instances et demarrage-manque ne se sont pas déclenchés : trousseau disponible, Linux). Un seul passage par fichier : la stabilité sur plusieurs passages n'est pas mesurée.

## Anomalies QA-01 à QA-14 dans cette partie

Seuls QA-13 et QA-14 ont un test dans ces 9 fichiers (`equipe-deux-instances.spec.ts`, lignes 331 et 361) :

- **QA-13** : le test passe sans marque `test.fail()` → **corrigée** à la tête (conforme à la clôture CORR-QA13-14 du registre).
- **QA-14** : idem → **corrigée** à la tête.
- QA-01 à QA-12 : tests dans d'autres fichiers (import-utf16, parcours3, propositions-deux-postes, roles-projet-equipe), **non rejoués** ici (deuxième moitié).

Aucun échec, donc aucune anomalie nouvelle.

## Limites et points ouverts

- Les 12 autres fichiers de `tests/qualite/` ne sont pas rejoués (hors périmètre de cette passe).
- ODB réel non tenté (consigne de la fiche).
- Pas de répétition des passages ; pas de rejeu avec `QA_PREUVE=1` (aucun test de ces fichiers ne porte de marque `test.fail()`).
- Point ouvert hérité du registre, non vérifié ici : phrase du point « attribué à Claire (au lieu de Claire) » (`core/phases.ts:225`).
