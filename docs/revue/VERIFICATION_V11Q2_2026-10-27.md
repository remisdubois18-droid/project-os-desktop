# Vérification V11q2 — suite qualité `tests/qualite/`, seconde moitié (2026-10-27)

Session de vérification sans correctif. Aucun fichier de code modifié.

## SHA vérifié

`8f6bfc242a1ab7660517c564ee7a9bbc00e45231` (« Vague 33 : fiches et registre de V11b1, V11b2, V11q1, V11q2, V11c »), égal à `origin/claude/scr-integration` au moment du passage (fiche présente). Le fichier `claude/scr-integration` local était en retard (`77a8c32`), non utilisé.
Remarque : la fiche parle de « tête finale `6fe716e4` » ; ce n'est pas la tête réelle constatée ci-dessus, c'est `8f6bfc2` qui a été rejouée.

## Préparation (durée, résultat)

| Étape | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, 10 s |
| `apt-get install bubblewrap gnome-keyring libsecret-tools dbus` | OK, 16 s |
| `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | OK, 20 s + 36 s (cible linux-x64 qualifiée) |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, 5 s (Jackcess 5.0.3) |
| `node scripts/build.mjs` | OK, 7 s |
| `node scripts/ensure-electron.mjs` | OK après 2 tentatives (tentative 1/3 échouée, automatique), 7 s |

## Commandes et résultats par fichier

Chaque fichier : `sh tests/qualite/avec-trousseau.sh <fichier>`. Trousseau gnome-keyring réel actif (secret-tool OK dans chaque passage).

| Fichier | Passés | Échoués | Ignorés | Durée |
|---|---|---|---|---|
| `import-utf16` | 5 | 0 | 0 | 18 s |
| `parcours3-reunion-assistee` | 3 | 0 | 0 | 13 s |
| `parcours5-extension` | 1 | 0 | 0 | 6 s |
| `point-sur-ce-poste` | 1 | 0 | 0 | 40 s |
| `propositions-deux-postes` | 13 | 0 | 0 | 74 s |
| `reinscription-poste` | 1 | 0 | 0 | 8 s |
| `roles-projet-equipe` | 2 | 0 | 0 | 14 s |
| `sauvegarde-equipe` | 1 | 0 | 0 | 10 s |
| **Total** | **27** | **0** | **0** | |

Aucun échec, donc aucune relance isolée. Aucun essai ignoré (le seul `test.skip` du lot, coffre indisponible, `roles-projet-equipe.spec.ts:62` et `aides.ts:284`, ne s'est pas déclenché : trousseau disponible).

## État à la tête des anomalies QA

`grep test.fail` sur les 8 fichiers : aucune marque `test.fail()` ne subsiste (seule l'aide `aides.ts:66-71` existe). Les tests QA sont donc devenus des tests de garde (« QA-xx garde … ») qui passent **sans** marque. Je n'ai pas lancé `QA_PREUVE=1`, puisque plus aucun test n'est marqué. La preuve de correction est donc : le test passe sans marque à `8f6bfc2`. Je n'ai pas relu le code de correction.

| Anomalie | Test (ligne) | État à la tête |
|---|---|---|
| QA-01 UTF-16 BE avec BOM | `import-utf16.spec.ts:70` | Corrigée : le test passe sans marque |
| QA-02 UTF-16 LE sans BOM | `import-utf16.spec.ts:84` | Corrigée : passe sans marque |
| QA-03 écran « Formats pris en charge » | `import-utf16.spec.ts:128` | Corrigée : passe sans marque |
| QA-04 action validée non reliée à la réunion | `parcours3-reunion-assistee.spec.ts:94` (garde) et `:112` (témoin) | Corrigée : passent sans marque |
| QA-05 UTF-16 refusé mais aperçu de la lecture refusée | `import-utf16.spec.ts:109` | Corrigée : passe sans marque. Sortie observée : aperçu « aucune ligne lue (voir le problème signalé) », alerte « Ce fichier contient des octets nuls : texte UTF-16 non reconnu avec certitude… ». Le texte de l'aperçu contient encore les libellés des listes d'encodage et de séparateur (« Automatique (—) / UTF-8 / Windows-1252 … ») sans valeur détectée affichée ; le test l'accepte, non jugé anomalie. |
| QA-06 rôles de projet, responsable de projet | `roles-projet-equipe.spec.ts:100` | Corrigée : passe sans marque |
| QA-07 proposition acceptée, état sur B | `propositions-deux-postes.spec.ts:121` | Corrigée : passe sans marque |
| QA-08 deux conflits pour une divergence (4 variantes mine/theirs/manual/acknowledge) | `propositions-deux-postes.spec.ts:152` | Corrigée : les 4 passent sans marque |
| QA-09 acceptation hors ligne, valeurs différentes | `propositions-deux-postes.spec.ts:186` | Corrigée : passe sans marque |
| QA-10 (RJ2t, RJ2c, T3e) | `propositions-deux-postes.spec.ts:217`, `:240`, `:260` | Corrigée : les 3 passent sans marque |
| QA-11 refus pour droit retiré | `propositions-deux-postes.spec.ts:286` | Corrigée : passe sans marque |
| QA-12 (12a, 12b) | `propositions-deux-postes.spec.ts:377`, `:386` | Corrigée : les 2 passent sans marque |

## Anomalies nouvelles

Aucune : aucun échec dans la seconde moitié.

## Essais ignorés

Aucun.

## Limites

- Seule la seconde moitié (8 fichiers) a été passée ; la première moitié relève de V11q1.
- Un seul passage par fichier : pas de répétition pour détecter l'instabilité. Tous passés du premier coup.
- Linux seulement, sous Xvfb, avec un trousseau jetable ; aucune exécution Windows. ODB réel non tenté (consigne).
- « Corrigée » signifie ici : le test de garde passe sans marque. Le code des correctifs n'a pas été relu, l'historique des corrections n'a pas été vérifié.
- Le journal des anomalies (`ANOMALIES.md`) décrit toujours les anomalies avec les états du 2026-09-30 ; il ne porte pas leur état de correction (NOUVEAU-V7-14), je ne l'ai pas modifié (fichier non attribué).
- Les journaux bruts sont dans `/tmp/claude-0/run/*.log` (session, non versionnés).
- Cette vérification ne dit rien de `npm run verify` ni des autres UC hors des 8 fichiers.

## Points ouverts

- Écart de SHA : la fiche cite `6fe716e4`, la tête réelle est `8f6bfc2` ; à faire corriger par ORCH si la fiche sert de référence.
