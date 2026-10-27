# Vérification V11q1 — suite qualité, première moitié (2026-10-27)

Aucune correction de code. Fichiers modifiés : ce rapport et la fiche `docs/chantiers/V11q1-qualite-1.md` (journal).

## 1. Base vérifiée

- **SHA vérifié** : `8f6bfc242a1ab7660517c564ee7a9bbc00e45231` = tête de `origin/claude/scr-integration` (`git fetch` puis `git rev-parse`), fiche présente. Commit « Vague 33 : fiches et registre… » : docs seulement au-dessus de `6fe716e4` que cite la fiche (non revérifié ligne à ligne : le dernier commit n'ajoute que des fiches).
- Linux, conteneur, Xvfb, application construite par `node scripts/build.mjs` (sources, pas l'application empaquetée).

## 2. Préparation (toutes réussies)

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, 9 s |
| `apt-get install bubblewrap gnome-keyring libsecret-tools dbus` | OK, 15 s (dbus-run-session, xvfb-run déjà présents) |
| `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | OK, 33 s (`build/one/linux-x64`, cible qualifiée) |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, 2 s (Jackcess 5.0.3) |
| `node scripts/build.mjs` + `node scripts/ensure-electron.mjs` | OK, 11 s ; Electron installé du premier coup |

## 3. Résultats par fichier

Commande : `sh tests/qualite/avec-trousseau.sh <fichier>`, trousseau gnome-keyring réel et jetable (aucun essai ignoré : 0 « skipped » partout).

| Fichier | Passés | Échoués | Ignorés | Durée |
|---|---|---|---|---|
| `arret-processus` | 5 | 0 | 0 | 42 s |
| `coffre-restart` | 1 (N2 : jeton et nœud gardés après redémarrage, aucun secret en clair) | 0 | 0 | 7 s |
| `coupure-point` | 1 (N1 : coupure, travail gardé, reprise sans perte) | 0 | 0 | 8 s |
| `demarrage-manque` | 1 | 0 | 0 | 1,4 s |
| `droits-balayage` | 1 (responsable d'Alpha seulement) | **1** (compte sans attribution) | 0 | 21 s |
| `droits-interface` | 1 | 0 | 0 | 5 s |
| `droits-propagations` | 0 | **1** (N3) | 0 | 6–8 s |
| `equipe-deux-instances` | 1 | 0 | 0 | 8 s |
| `import-mpx` | 1 | 0 | 0 | 3 s |
| **Total** | **12** | **2** | **0** | |

Chaque échec a été relancé seul : même résultat (reproductible, pas un aléa).

## 4. Anomalies QA-01 à QA-12

Aucune n'a de test dans ces 9 fichiers (`grep QA-` : 0 occurrence). QA-01, 02, 03, 05 relèvent de `import-utf16`, QA-04 de `parcours3-reunion-assistee`, QA-06 de `roles-projet-equipe`, QA-07 à QA-12 de `propositions-deux-postes` : **non rejouées ici, ce sont des fichiers de la seconde moitié**. Aucun état à la tête n'est donc affirmé pour elles.

## 5. Échecs : tous deux sans anomalie QA correspondante → **nouveaux**

Les deux ont la même cause racine : le contrat d'accès a changé (indicateur `anyAccount`, P1a, décision RC-16 « tout compte crée ses projets ») après l'écriture des tests ; le fichier de test n'a pas été mis à jour. Introduit par `3c8b0b6` (fusion `p4e-dossier-copie-realignement`, 2026-10-26).

### NOUVEAU-V11Q1-1 — `droits-balayage` « compte sans attribution » : 4 méthodes exécutées au lieu d'être refusées

- **Étapes** : espace d'équipe, Camille crée Alpha, Beta et une action ; compte Bob sans attribution ; balayage de `access.catalog` (capacités non « always ») avec paramètres valides.
- **Attendu (selon le test, `droits-balayage.spec.ts:93`)** : toutes refusées (`FORBIDDEN`) avant exécution.
- **Obtenu** : 317 refusées, 13 non sondées, et 4 suspectes : `methods.list` et `projects.list` **exécutées** ; `methods.get` NOT_FOUND ; `projects.create` VALIDATION (« Aucune version publiée de cette méthode »), donc passées du contrôle d'accès.
- **Cause** : `src/core/access/catalog.ts:166,167,178,181` portent `anyAccount: true` (commentaire lignes 22-27 : accordé à tout compte actif, « aucune méthode toujours permise en plus »). Comportement voulu par RC-16.
- **Lecture** : écart test / décision, pas de fuite constatée par cette preuve (la sortie du test ne montre pas de données de Beta ; je n'ai pas vérifié le contenu renvoyé par `projects.list`/`methods.list`, le test ne le contrôle pas). Le test devrait exclure les méthodes `anyAccount`.
- **Gravité** : mineure (suite de test périmée ; à confirmer par le responsable du contrat d'accès que `projects.list` ne renvoie que les projets permis).

### NOUVEAU-V11Q1-2 — `droits-propagations` N3 : liste des projets non refusée à un compte sans portée

- **Étapes** : deux postes A/B ; Lou reçoit un rôle sur Alpha ; A retire toutes ses attributions et synchronise ; B synchronise ; sur B, appel de `projects.list`.
- **Attendu (`droits-propagations.spec.ts:45`)** : `{ ok:false, code:'FORBIDDEN' }`.
- **Obtenu** : `{"ok":true,"data":[]}`. La propagation elle-même a fonctionné : « 1 reçue(s) et appliquée(s), réalignement effectué… 1 projet(s) retiré(s) ». Les assertions suivantes du test (permissions effectives, réattribution) **n'ont pas été exécutées** à cause de l'arrêt à cette ligne ; le reste de N3 n'est donc pas vérifié.
- **Cause** : `projects.list` est `anyAccount` (`catalog.ts:178`) ; liste filtrée vide pour un compte sans portée. Le commentaire du test (lignes 38-41) décrit l'ancien comportement.
- **Lecture** : aucune donnée retirée n'est visible (liste vide). Écart test / décision.
- **Gravité** : mineure (test périmé), mais le reste du parcours N3 reste à rejouer après mise à jour du test.

## 6. Limites

- Seulement 9 fichiers sur 20 ; la seconde moitié et les anomalies QA-01 à QA-12 ne sont pas couvertes.
- `droits-balayage` : un seul jeu de paramètres par méthode, 13 méthodes non sondées (paramètres non générés), comme au passage du 2026-09-30.
- `equipe-deux-instances` : point réel en processus séparé sur 127.0.0.1 ; C4/C5, réinscription et coupure réseau non rejouées ici (autres fichiers ou tests d'intégration). **Jamais « UC-42 vérifié ».**
- Un seul passage par fichier hors relances des échecs ; pas de répétition pour détecter l'instabilité.
- ODB réel non tenté (consigne).

## 7. Points ouverts

- Mettre à jour `droits-balayage.spec.ts` et `droits-propagations.spec.ts` selon `anyAccount` (fichiers hors périmètre de cette fiche) ; rejouer N3 en entier ensuite.
- Faire confirmer par le responsable du registre que le résultat filtré de `projects.list` est contrôlé par un test.
