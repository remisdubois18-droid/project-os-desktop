# Vérification V13b2 — parcours e2e, seconde moitié (2026-10-27)

## Identification

- **SHA vérifié** : `a65815795265be7c1278154cfeeafcc6217b0917` (tête de `claude/scr-integration` = point de départ de `claude/v13b2-e2e`, arbre propre, aucun code modifié).
- **Moitié jouée** : fichiers n°68 à 136 de `tests/e2e/*.spec.ts` triés alphabétiquement (136 fichiers au total), soit **69 fichiers, de `meetings.spec.ts` à la fin**. Les 67 premiers sont à la session sœur.
- **Conteneur** : neuf (node_modules absent au départ), Linux, xvfb-run.

## Préparation du conteneur (toutes réussies au premier essai)

| Étape | Commande | Durée | Sortie |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | 13,6 s | OK |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | 8,4 s | bubblewrap 0.9.0 |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | 23,4 s + 41,5 s | `build/one/linux-x64`, 143 fichiers, cible qualifiée |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | 5,1 s | Jackcess 5.0.3 préparé et testé (pas de 429 cette fois) |
| 5 | `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` | 8,8 s + 3,3 s | dist/ construit ; Electron installé |

## Commandes de parcours

Six lots (12 fichiers, le dernier 9) : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --reporter=list <fichiers du lot>`.

| Lot | Fichiers | Résultat | Durée |
|---|---|---|---|
| 00 | 1–12 | 19 passés | 161 s |
| 01 | 13–24 | 12 passés | 74 s |
| 02 | 25–36 | 17 passés, 1 échoué | 155 s |
| 03 | 37–48 | 17 passés, 1 échoué | 130 s |
| 04 | 49–60 | 10 passés, 8 échoués | 262 s |
| 05 | 61–69 | 13 passés, 1 ignoré | 57 s |

**Total : 99 tests — 88 passés, 10 échoués, 1 ignoré** (sur 69 fichiers : 62 entièrement passés, 7 avec échec).

Relances : chacun des 7 fichiers en échec a été rejoué seul **deux fois** (`node scripts/run-e2e.mjs --reporter=list tests/e2e/<fichier>`, `PROJECT_OS_REQUIRE_ACCESS=1`). Résultat : **mêmes échecs aux deux relances, aucun instable.**

## Résultat par spec (durée = somme des tests du fichier dans le lot)

| Spec | Résultat | Durée |
|---|---|---|
| meetings.spec.ts | 3 passé(s) | 35.8 s |
| method-deprecation.spec.ts | 1 passé(s) | 3.4 s |
| migration.spec.ts | 3 passé(s) | 6.0 s |
| milestone-suggestion.spec.ts | 1 passé(s) | 6.0 s |
| module-data.spec.ts | 1 passé(s) | 2.0 s |
| opening-progress.spec.ts | 1 passé(s) | 55.7 s |
| packs.spec.ts | 1 passé(s) | 6.1 s |
| partage-projet.spec.ts | 2 passé(s) | 20.6 s |
| permissions.spec.ts | 3 passé(s) | 3.4 s |
| phase-roles.spec.ts | 1 passé(s) | 5.5 s |
| phases.spec.ts | 1 passé(s) | 8.7 s |
| pil-boutons-droits.spec.ts | 1 passé(s) | 4.1 s |
| pil-champ-personne.spec.ts | 1 passé(s) | 7.0 s |
| pil-mon-travail.spec.ts | 1 passé(s) | 2.7 s |
| pil-voir-tout.spec.ts | 1 passé(s) | 2.4 s |
| portfolio-export-vsdx.spec.ts | 1 passé(s) | 2.8 s |
| portfolio.spec.ts | 1 passé(s) | 8.9 s |
| print-port.spec.ts | 1 passé(s) | 21.3 s |
| project-form.spec.ts | 1 passé(s) | 6.9 s |
| proposals.spec.ts | 1 passé(s) | 2.2 s |
| providers-assistant-administration.spec.ts | 1 passé(s) | 4.5 s |
| providers-assistant-projet.spec.ts | 1 passé(s) | 5.2 s |
| providers-assistants-accord.spec.ts | 1 passé(s) | 3.8 s |
| providers-meeting-source.spec.ts | 1 passé(s) | 2.9 s |
| providers.spec.ts | 1 passé(s) | 5.2 s |
| rappels.spec.ts | 3 passé(s) | 26.6 s |
| recordings-micro.spec.ts | 1 passé(s) | 11.3 s |
| recordings-shares.spec.ts | 2 passé(s) | 4.1 s |
| recordings.spec.ts | 2 passé(s) | 11.8 s |
| resilience.spec.ts | 1 passé(s) | 16.5 s |
| risks.spec.ts | 2 passé(s) | 14.1 s |
| rules.spec.ts | 1 passé(s) | 2.8 s |
| sauvegarde-programmee.spec.ts | 1 passé(s) | 6.0 s |
| save-dialog.spec.ts | 1 passé(s) | 1.1 s |
| scr-seance-compte-rendu.spec.ts | **1 échoué(s)** (stable-rouge) | 40.6 s |
| sec2b-import-dossier.spec.ts | 2 passé(s) | 9.4 s |
| sec2c-journal.spec.ts | 1 passé(s) | 4.8 s |
| securite-ipc.spec.ts | 3 passé(s) | 6.3 s |
| stu-bibliotheque.spec.ts | 1 passé(s) | 13.9 s |
| stu-brouillon-conflit.spec.ts | 1 passé(s) | 3.3 s |
| stu-depart.spec.ts | 1 passé(s) | 10.6 s |
| stu-export-anonyme.spec.ts | 1 passé(s) | 1.9 s |
| stu-jalons.spec.ts | 1 passé(s) | 8.4 s |
| stu-migration-copie.spec.ts | 2 passé(s) | 10.7 s |
| stu-partage-import.spec.ts | **1 échoué(s)** (stable-rouge) | 12.6 s |
| studio-2.spec.ts | 2 passé(s) | 18.3 s |
| studio-garde-sortie.spec.ts | 1 passé(s) | 3.1 s |
| studio.spec.ts | 3 passé(s) | 18.5 s |
| sync-capacites.spec.ts | **4 échoué(s)** (stable-rouge) | 110.1 s |
| sync-conflicts.spec.ts | **1 échoué(s)** (stable-rouge) | 12.3 s |
| sync-dossier-recuperation.spec.ts | **1 échoué(s)** (stable-rouge) | 12.8 s |
| sync-move-leave.spec.ts | **1 échoué(s)** (stable-rouge) | 12.5 s |
| sync.spec.ts | 1 passé(s) | 4.7 s |
| team-setup.spec.ts | 1 passé(s) | 17.5 s |
| tranche1.spec.ts | 4 passé(s) | 17.6 s |
| transition-scope.spec.ts | 1 passé(s) | 6.5 s |
| uc08-copie-regle.spec.ts | **1 échoué(s)** (stable-rouge) | 7.8 s |
| uc08-lecture-limitee.spec.ts | 1 passé(s) | 23.2 s |
| ux-charte-captures.spec.ts | 1 passé(s) | 5.1 s |
| ux-droits-sans-trace.spec.ts | 1 passé(s) | 4.4 s |
| ux-gains-rapides.spec.ts | 1 passé(s) | 5.4 s |
| ux-garde-sortie.spec.ts | 1 passé(s) | 4.2 s |
| ux-mon-travail-liste.spec.ts | 3 passé(s) | 7.3 s |
| ux-personnalisation.spec.ts | 1 passé(s) | 5.9 s |
| ux-six-familles.spec.ts | 2 passé(s) | 3.6 s |
| vault.spec.ts | 2 passé(s), 1 ignoré | 9.0 s |
| view-columns.spec.ts | 1 passé(s) | 8.8 s |
| workflow-models.spec.ts | 1 passé(s) | 6.1 s |
| workspace-lock.spec.ts | 1 passé(s) | 3.4 s |

## Échecs — tous stable-rouge (3 échecs sur 3 : lot + 2 relances)

Aucune cause racine n'a été investiguée au-delà du message et de la ligne (mission sans correction). Les constats ci-dessous sont des **résultats vérifiés** ; les rapprochements sont des **hypothèses**.

| Spec | Ligne en échec | Message |
|---|---|---|
| scr-seance-compte-rendu.spec.ts:79 | :213 | clic « Enregistrer sous… » : délai de 30 s dépassé, un toast de succès (`.toast-success`) intercepte les clics sur le bouton |
| stu-partage-import.spec.ts:23 | :74 | « Aperçu du pack » du dialogue ne contient pas « Méthode Structure » (élément introuvable, 10 s) |
| sync-capacites.spec.ts:34 | :86 | clic sur le bouton « Alpha » : introuvable (30 s) |
| sync-capacites.spec.ts:131 | :183 | idem (bouton « Alpha » introuvable) |
| sync-capacites.spec.ts:230 | :284 | texte « même champ modifié sur deux postes » introuvable (10 s) |
| sync-capacites.spec.ts:328 | :384 | clic sur le bouton « Alpha » : introuvable (30 s) |
| sync-conflicts.spec.ts:20 | :62 | région « Conflits de synchronisation » sans « 1 conflit(s) à arbitrer » (élément introuvable) |
| sync-dossier-recuperation.spec.ts:24 | :69 | région « Travail non retenu par l’équipe » sans « 1 entrée(s) » (élément introuvable) |
| sync-move-leave.spec.ts:38 | :94 | région « Point déménagé » sans « Réservé aux comptes qui ont la permission « Suivre le point déménagé à une nouvelle adresse » » (élément introuvable) |
| uc08-copie-regle.spec.ts:74 | :112 | `access.selectAccount` → VALIDATION : « Ce poste exige un code par compte : « Lou » n’en a pas encore ici. Définissez-le pour choisir ce compte… » |

Hypothèses (non vérifiées) :
- `uc08-copie-regle` : ressemble à l'effet du code par défaut en équipe (UC-36 C3b, vague 44) : le spec n'aurait pas été adapté (le second poste sélectionne « Lou » sans code posé). À confirmer par le responsable de C3b.
- Les échecs `sync-*` et `stu-partage-import` ont tous la forme « l'écran du second poste n'affiche pas l'état attendu » ; une cause commune (synchronisation entre postes ou changement de code par défaut) est plausible mais **non établie**.
- `scr-seance-compte-rendu` : problème de toast qui masque le bouton (mise en page ou temporisation), distinct des précédents.

## Comparaison avec les rapports connus

`VERIFICATION_V12B2_2026-10-27.md` donnait les lots contenant `sync-capacites` à `ux-charte-captures` avec un seul échec (`team-setup.spec.ts:118`, hors de ma moitié par tri : non rejoué ici). Les 10 échecs ci-dessus sont donc **nouveaux par rapport à V12B2** (V12B2 portait sur un état antérieur aux vagues 39 à 44). Je n'ai pas rejoué V12B2 ni cherché le commit fautif (non demandé).

## Ignoré

- `vault.spec.ts:89` « empaqueté : trousseau du système (DPAPI) » : ignoré par `test.skip` car `PROJECT_OS_E2E_EXECUTABLE` n'est pas posé (exécutable empaqueté requis, CH-93). Motif réel, attendu.
- `imports-odb` : hors de ma moitié par ordre alphabétique (non joué).

## Limites et points ouverts

- Pas de conclusion sur les 67 premiers fichiers (session sœur) ni sur `tests/qualite/*.spec.ts` (hors mission).
- Causes racines non diagnostiquées ; correction non faite (consigne).
- Les durées des lots sont celles d'exécutions séquentielles sur un seul conteneur.
- La fiche contenait déjà, dans son journal, une ligne datée 2026-10-27 annonçant « 65 specs rejoués sur 86487ca : 91 passés, 1 échoué (team-setup.spec.ts:118) » et un rapport du même nom. Ce SHA n'est pas la tête de ce dépôt (a658157…) et ses chiffres ne correspondent pas à ce que j'ai constaté ici ; je n'ai pas repris ces chiffres. Cette ligne est incohérente avec ma moitié (69 fichiers, 10 échecs) et doit être vérifiée par ORCH.
- Décision ouverte : à qui attribuer les 7 fichiers rouges (registre des responsabilités) ; fiche de correction à écrire par ORCH.
