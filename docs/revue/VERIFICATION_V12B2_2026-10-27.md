# Vérification V12b2 — parcours e2e, seconde moitié (68e fichier et suivants) (2026-10-27)

Session de vérification, **aucune correction de code**. Branche `claude/v12b2-e2e`. UC : preuve d'intégration sur l'application assemblée (aucun UC clos par ce rapport seul).

## SHA vérifié

`86487caca8361ba3bbf0c899f840627f23f1e7b0` : tête de `origin/claude/scr-integration` au démarrage (identique à `origin/claude/v12b2-e2e`). La branche locale `claude/scr-integration` était en retard (`77a8c32`) et n'a pas servi.

## Préparation du conteneur (dans l'ordre, toutes en succès)

| Étape | Commande | Durée | Sortie |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | 12 s | installé |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | 6 s | bubblewrap 0.9.0 |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | 55 s | `build/one/linux-x64` (143 fichiers, cible qualifiée) |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | 1 s (1er essai), ~21 s avec attente | 1er essai : `Téléchargement Jackcess refusé : HTTP 429` (limitation du site, environnement) ; 2e essai après 20 s : « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3, Java 21+ requis) » |
| 5 | `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` | 12 s | `dist/` construit ; Electron installé |

## Parcours exécutés

Liste : `ls tests/e2e/*.spec.ts | LC_ALL=C sort | tail -n +68` (132 fichiers au total, 65 dans ma moitié, de `method-deprecation` à `workspace-lock` ; l'ordre `sort` simple donne la même liste). Six lots de 11 fichiers (dernier : 10), commande de chaque lot : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --reporter=list <fichiers>`.

| Lot | Fichiers | Résultat | Durée |
|---|---|---|---|
| 1 | method-deprecation → pil-boutons-droits (11 fichiers) | 16 passés | 122 s |
| 2 | pil-champ-personne → rappels (11 fichiers) | 13 passés | 84 s |
| 3 | recordings-micro → sec2c-journal (11 fichiers) | 15 passés | 94 s |
| 4 | securite-ipc → studio (11 fichiers) | 17 passés | 112 s |
| 5 | sync-capacites → ux-charte-captures (11 fichiers) | 16 passés, **1 échoué** | 124 s |
| 6 | ux-droits-sans-trace → workspace-lock (10 fichiers) | 14 passés, 1 ignoré | 61 s |

Total : 91 tests passés, 1 échoué, 1 ignoré (65 fichiers). Durée cumulée des lots : 597 s.

## Résultat par fichier (65)

Durée = somme des durées des tests du fichier.

| Fichier | Tests | Résultat | Durée |
|---|---|---|---|
| method-deprecation.spec.ts | 1 | passé | 6.3 s |
| migration.spec.ts | 3 | passé | 5.8 s |
| milestone-suggestion.spec.ts | 1 | passé | 6.0 s |
| module-data.spec.ts | 1 | passé | 1.7 s |
| opening-progress.spec.ts | 1 | passé | 52.7 s |
| packs.spec.ts | 1 | passé | 6.1 s |
| partage-projet.spec.ts | 2 | passé | 19.4 s |
| permissions.spec.ts | 3 | passé | 3.1 s |
| phase-roles.spec.ts | 1 | passé | 5.4 s |
| phases.spec.ts | 1 | passé | 8.5 s |
| pil-boutons-droits.spec.ts | 1 | passé | 3.8 s |
| pil-champ-personne.spec.ts | 1 | passé | 6.9 s |
| pil-mon-travail.spec.ts | 1 | passé | 2.0 s |
| pil-voir-tout.spec.ts | 1 | passé | 2.0 s |
| portfolio-export-vsdx.spec.ts | 1 | passé | 2.3 s |
| portfolio.spec.ts | 1 | passé | 8.4 s |
| print-port.spec.ts | 1 | passé | 18.3 s |
| project-form.spec.ts | 1 | passé | 6.9 s |
| proposals.spec.ts | 1 | passé | 2.1 s |
| providers-meeting-source.spec.ts | 1 | passé | 2.7 s |
| providers.spec.ts | 1 | passé | 4.5 s |
| rappels.spec.ts | 3 | passé | 25.4 s |
| recordings-micro.spec.ts | 1 | passé | 11.1 s |
| recordings-shares.spec.ts | 2 | passé | 3.9 s |
| recordings.spec.ts | 2 | passé | 11.5 s |
| resilience.spec.ts | 1 | passé | 15.4 s |
| risks.spec.ts | 2 | passé | 13.7 s |
| rules.spec.ts | 1 | passé | 2.7 s |
| sauvegarde-programmee.spec.ts | 1 | passé | 5.3 s |
| save-dialog.spec.ts | 1 | passé | 1.0 s |
| scr-seance-compte-rendu.spec.ts | 1 | passé | 13.9 s |
| sec2b-import-dossier.spec.ts | 2 | passé | 8.8 s |
| sec2c-journal.spec.ts | 1 | passé | 3.4 s |
| securite-ipc.spec.ts | 3 | passé | 6.5 s |
| stu-bibliotheque.spec.ts | 1 | passé | 13.2 s |
| stu-brouillon-conflit.spec.ts | 1 | passé | 3.2 s |
| stu-depart.spec.ts | 1 | passé | 10.2 s |
| stu-export-anonyme.spec.ts | 1 | passé | 1.9 s |
| stu-jalons.spec.ts | 1 | passé | 8.3 s |
| stu-migration-copie.spec.ts | 2 | passé | 9.8 s |
| stu-partage-import.spec.ts | 1 | passé | 2.7 s |
| studio-2.spec.ts | 2 | passé | 17.7 s |
| studio-garde-sortie.spec.ts | 1 | passé | 3.1 s |
| studio.spec.ts | 3 | passé | 19.6 s |
| sync-capacites.spec.ts | 4 | passé | 15.6 s |
| sync-conflicts.spec.ts | 1 | passé | 2.7 s |
| sync-dossier-recuperation.spec.ts | 1 | passé | 3.1 s |
| sync-move-leave.spec.ts | 1 | passé | 4.4 s |
| sync.spec.ts | 1 | passé | 4.1 s |
| team-setup.spec.ts | 1 | échoué | 12.7 s |
| tranche1.spec.ts | 4 | passé | 16.4 s |
| transition-scope.spec.ts | 1 | passé | 6.4 s |
| uc08-copie-regle.spec.ts | 1 | passé | 13.4 s |
| uc08-lecture-limitee.spec.ts | 1 | passé | 23.1 s |
| ux-charte-captures.spec.ts | 1 | passé | 4.9 s |
| ux-droits-sans-trace.spec.ts | 1 | passé | 4.4 s |
| ux-gains-rapides.spec.ts | 1 | passé | 8.8 s |
| ux-garde-sortie.spec.ts | 1 | passé | 4.1 s |
| ux-mon-travail-liste.spec.ts | 3 | passé | 6.9 s |
| ux-personnalisation.spec.ts | 1 | passé | 6.0 s |
| ux-six-familles.spec.ts | 2 | passé | 3.7 s |
| vault.spec.ts | 3 | passé (+1 ignoré) | 8.0 s |
| view-columns.spec.ts | 1 | passé | 8.0 s |
| workflow-models.spec.ts | 1 | passé | 5.6 s |
| workspace-lock.spec.ts | 1 | passé | 2.5 s |

Aucun spec instable. Aucun spec non exécuté dans ma moitié.

## Échec

### `team-setup.spec.ts:118` — **stable-rouge** (nouveau par rapport au dernier rapport connu)

- Passage dans le lot 5, puis deux relances du fichier seul : **échoué trois fois sur trois**, même message.
- Cause réelle : `tests/e2e/team-setup.spec.ts:164` attend `toContainText('toutes les capacités de lecture')` dans la boîte « Rôle « Observateur » », créée par copie du préréglage `observateur`. La boîte affiche à la place une liste de 30 permissions (groupes « (lecture) — tout l’espace » plus trois capacités `providers.catalog`, `providers.list`, `providers.get`), sans la formule globale.
- Origine probable [hypothèse, non prouvée par une exécution avant/après] : le commit `f02a119` (« AP-PREALABLES … préréglages Contributeur, Valideur, Observateur sans assistant (T8a, Q-AP-8) », 2026-10-27) a changé `observateur` en `readsWithoutAssistant` (`src/core/access/presets.ts:69-73`) : la permission « toutes les lectures » n’existe plus. L’essai n’a pas été adapté. `tests/e2e/team-setup.spec.ts` n’a pas été modifié par ce commit (dernière modification : `6e0f3a3`).
- Comparaison : `VERIFICATION_V11B2_2026-10-27.md` (tableau, ligne `team-setup | 1 | 0 | 0 | 0`) le donnait passé ; l’échec est donc apparu depuis. Les rapports V8B1/V8B2/V9B ne le donnent pas rouge non plus.
- Hors de ma mission : `tests/e2e/access.spec.ts:55` contient la même assertion ; ce fichier est dans l’autre moitié (session sœur), je ne conclus rien à son sujet.
- Décision à prendre par le coordinateur : adapter l’essai à la nouvelle définition du préréglage (assertions sur les permissions réellement listées) ou rétablir la formule globale ; je n’ai pas décidé.

## Ignoré

- `vault.spec.ts:89` « empaqueté : trousseau du système (DPAPI) … » : `test.skip(!process.env.PROJECT_OS_E2E_EXECUTABLE, …)` (`vault.spec.ts:90`) — nécessite l’exécutable empaqueté, non fourni dans ce passage (motif réel, vérifié dans le source). `imports-odb` n’est pas dans ma moitié.

## Limites

- Parcours Linux x64, Xvfb, conteneur neuf ; pas de Windows, pas d’exécutable empaqueté. Java présent (les specs Access ont tourné avec `PROJECT_OS_REQUIRE_ACCESS=1`).
- Les parcours du trousseau (`tests/qualite/*.spec.ts`) et la première moitié ne sont pas couverts.
- Durées par fichier = somme des durées des tests rapportées par le reporter, hors démarrage.
- Cause d’origine de l’échec team-setup : hypothèse à confirmer.

## Points ouverts

- Corriger ou adapter l’assertion de `team-setup.spec.ts:164` (et vérifier `access.spec.ts:55` côté session sœur).
- Aucune correction de code faite ici.
