# Vérification e2e finale — seconde moitié (V6b2) — 2026-10-25

Session SCR-V6b2. Base : `claude/scr-integration` @ `9ba3788` (conforme à la consigne). Aucun code modifié ; seul ce fichier est ajouté.

## Résultat (vérifié, exécuté)

- `npm ci --ignore-scripts` : OK. `node scripts/build.mjs` : OK (26 paquets regroupés).
- Tranche : fichiers `tests/e2e/*.spec.ts` dont le nom commence par M–Z ou un chiffre = **67 fichiers**, lancés par `node scripts/run-e2e.mjs` en 2 groupes (34 + 33 fichiers), un seul passage, 1 worker, aucun processus mort, aucune relance nécessaire.
- **98 specs, 98 essais** (aucun essai supplémentaire : pas de reprise automatique ni d'instabilité observée) : **97 réussis, 1 ignoré, 0 échec, 0 instable.**
- Durée : groupe 1 = 5 min 26 s (48 specs), groupe 2 = 4 min 37 s (50 specs) ; total ≈ 10 min de tests (≈ 10 min 08 s mur).
- **Aucun échec nouveau.** L'e2e OneNote connu (`documents-one.spec.ts:18`) relève de la tranche A–L (V6b1), non exécuté ici.
- Les 4 specs corrigées par F7b passent : `team-setup`, `tranche1` (4/4), `ux-six-familles` (2/2), `ux-mon-travail-liste` (3/3).

## Couverture des tranches

- Fichiers `*.spec.ts` à la racine de `tests/e2e` : 126. Comptage par initiale : A–L = 59, M–Z = 67, total 126 → les deux tranches couvrent tout sans recouvrement (si V6b1 a pris exactement A–L).
- Aucun nom ne commence par autre chose qu'une lettre minuscule (ni chiffre, ni majuscule). Aucune spec dans un sous-dossier : `tests/e2e/helpers` ne contient que des aides, et `app.ts` est une aide, pas une spec.

## Fichiers de la tranche et résultat

| Fichier | Specs | Ignorées | Résultat |
|---|---|---|---|
| `meetings-invite.spec.ts` | 2 |  | ✓ réussi |
| `meetings.spec.ts` | 3 |  | ✓ réussi |
| `method-deprecation.spec.ts` | 1 |  | ✓ réussi |
| `migration.spec.ts` | 3 |  | ✓ réussi |
| `milestone-suggestion.spec.ts` | 1 |  | ✓ réussi |
| `module-data.spec.ts` | 1 |  | ✓ réussi |
| `opening-progress.spec.ts` | 1 |  | ✓ réussi |
| `packs.spec.ts` | 1 |  | ✓ réussi |
| `partage-projet.spec.ts` | 2 |  | ✓ réussi |
| `permissions.spec.ts` | 3 |  | ✓ réussi |
| `phase-roles.spec.ts` | 1 |  | ✓ réussi |
| `phases.spec.ts` | 1 |  | ✓ réussi |
| `pil-boutons-droits.spec.ts` | 1 |  | ✓ réussi |
| `pil-champ-personne.spec.ts` | 1 |  | ✓ réussi |
| `pil-mon-travail.spec.ts` | 1 |  | ✓ réussi |
| `pil-voir-tout.spec.ts` | 1 |  | ✓ réussi |
| `portfolio-export-vsdx.spec.ts` | 1 |  | ✓ réussi |
| `portfolio.spec.ts` | 1 |  | ✓ réussi |
| `print-port.spec.ts` | 1 |  | ✓ réussi |
| `project-form.spec.ts` | 1 |  | ✓ réussi |
| `proposals.spec.ts` | 1 |  | ✓ réussi |
| `providers-meeting-source.spec.ts` | 1 |  | ✓ réussi |
| `providers.spec.ts` | 1 |  | ✓ réussi |
| `rappels.spec.ts` | 3 |  | ✓ réussi |
| `recordings-micro.spec.ts` | 1 |  | ✓ réussi |
| `recordings-shares.spec.ts` | 2 |  | ✓ réussi |
| `recordings.spec.ts` | 2 |  | ✓ réussi |
| `resilience.spec.ts` | 1 |  | ✓ réussi |
| `risks.spec.ts` | 2 |  | ✓ réussi |
| `rules.spec.ts` | 1 |  | ✓ réussi |
| `sauvegarde-programmee.spec.ts` | 1 |  | ✓ réussi |
| `save-dialog.spec.ts` | 1 |  | ✓ réussi |
| `scr-seance-compte-rendu.spec.ts` | 1 |  | ✓ réussi |
| `sec2b-import-dossier.spec.ts` | 2 |  | ✓ réussi |
| `sec2c-journal.spec.ts` | 1 |  | ✓ réussi |
| `securite-ipc.spec.ts` | 3 |  | ✓ réussi |
| `stu-bibliotheque.spec.ts` | 1 |  | ✓ réussi |
| `stu-brouillon-conflit.spec.ts` | 1 |  | ✓ réussi |
| `stu-depart.spec.ts` | 1 |  | ✓ réussi |
| `stu-export-anonyme.spec.ts` | 1 |  | ✓ réussi |
| `stu-jalons.spec.ts` | 1 |  | ✓ réussi |
| `stu-migration-copie.spec.ts` | 2 |  | ✓ réussi |
| `stu-partage-import.spec.ts` | 1 |  | ✓ réussi |
| `studio-2.spec.ts` | 2 |  | ✓ réussi |
| `studio-garde-sortie.spec.ts` | 1 |  | ✓ réussi |
| `studio.spec.ts` | 3 |  | ✓ réussi |
| `sync-capacites.spec.ts` | 4 |  | ✓ réussi |
| `sync-conflicts.spec.ts` | 1 |  | ✓ réussi |
| `sync-dossier-recuperation.spec.ts` | 1 |  | ✓ réussi |
| `sync-move-leave.spec.ts` | 1 |  | ✓ réussi |
| `sync.spec.ts` | 1 |  | ✓ réussi |
| `team-setup.spec.ts` | 1 |  | ✓ réussi |
| `tranche1.spec.ts` | 4 |  | ✓ réussi |
| `transition-scope.spec.ts` | 1 |  | ✓ réussi |
| `uc08-copie-regle.spec.ts` | 1 |  | ✓ réussi |
| `uc08-lecture-limitee.spec.ts` | 1 |  | ✓ réussi |
| `ux-charte-captures.spec.ts` | 1 |  | ✓ réussi |
| `ux-droits-sans-trace.spec.ts` | 1 |  | ✓ réussi |
| `ux-gains-rapides.spec.ts` | 1 |  | ✓ réussi |
| `ux-garde-sortie.spec.ts` | 1 |  | ✓ réussi |
| `ux-mon-travail-liste.spec.ts` | 3 |  | ✓ réussi |
| `ux-personnalisation.spec.ts` | 1 |  | ✓ réussi |
| `ux-six-familles.spec.ts` | 2 |  | ✓ réussi |
| `vault.spec.ts` | 3 | 1 ignoré | ✓ réussi |
| `view-columns.spec.ts` | 1 |  | ✓ réussi |
| `workflow-models.spec.ts` | 1 |  | ✓ réussi |
| `workspace-lock.spec.ts` | 1 |  | ✓ réussi |

## Spec ignorée (pas un échec)

- `vault.spec.ts:89` « empaqueté : trousseau du système (DPAPI)… » : `test.skip` volontaire, car il exige `PROJECT_OS_E2E_EXECUTABLE` (exécutable empaqueté, CH-93), absent ici. Ce parcours **n'a donc pas été joué** sur cet environnement Linux (DPAPI = Windows). Les deux autres specs de `vault.spec.ts` sont passées (les variantes « aiguillage de développement » sont jouées en mode dev).

## Limites et points ouverts

- Environnement : Linux sous xvfb, build de développement ; aucun test sur exécutable empaqueté ni sous Windows (DPAPI, NTFS réel).
- Un passage unique : l'absence d'instabilité est constatée sur un seul passage, pas démontrée.
- « Parcours encore sans e2e » : non établi par cette session. Je n'ai pas fait le recoupement UC ↔ specs ; la seule lacune constatée est le parcours empaqueté du coffre ci-dessus. À compléter par la revue UC-01…UC-42 si elle est attendue.
- La couverture de la tranche A–L (dont l'e2e OneNote connu) reste à lire dans le rapport V6b1.
