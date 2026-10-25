# Vérification e2e finale V6b1 — fichiers A à L — 2026-10-25

Session SCR-V6b1. Tête vérifiée : `9ba3788` (`origin/claude/scr-integration`). Rien n'a été corrigé.

## Ce qui a tourné
- `npm ci --ignore-scripts`, `node scripts/build.mjs` (build terminé), puis `node scripts/run-e2e.mjs` sur les 59 fichiers `tests/e2e/*.spec.ts` dont le nom commence par A–L (aucun sous-dossier de specs), en 2 groupes séquentiels (30 + 29 fichiers), un passage chacun.
- Groupe 1 (30 fichiers, 36 essais) : 32 réussis, 4 échecs, 2,5 min. Groupe 2 (29 fichiers, 46 essais) : 42 réussis, 4 ignorés, 0 échec, 2,1 min.
- Total : 59 fichiers, 82 essais : 74 réussis, 4 échecs (1ʳᵉ passe), 4 ignorés. Durée e2e ≈ 4 min 45 s. Chaque fichier de la tranche a un résultat.

## Échecs
| Essai | Message | Nature | Après relance seul |
|---|---|---|---|
| `documents-one.spec.ts:18` | `documents-one.spec.ts:35` : `documents.oneStatus` → `available=false`, « Le lecteur OneNote facultatif est absent… » | Échec connu (V5b), composant ONE non préparé | non relancé (connu) |
| `access-code.spec.ts:23` | `electron.launch: Electron failed to install correctly` (échec au lancement, 2,5 s) | Instabilité de lancement d'Electron, pas une régression | **réussi** (13,8 s) |
| `access-consequences-reach.spec.ts:114` | idem (1,6 s) | Instabilité de lancement | **réussi** (6,1 s) |
| `access-consequences-reach.spec.ts:202` | idem (1,6 s) | Instabilité de lancement | **réussi** (9,2 s) |

Les trois échecs de lancement sont les trois premiers essais du passage ; ensuite 32 essais réussis sans autre échec. Cause exacte non établie (le message vient de `node_modules/electron/index.js` ; `path.txt` existait quand je l'ai vérifié après coup) : je n'ai pas enquêté plus, c'est un point ouvert. Aucune régression nouvelle observée.

## Ignorés (4, conditions d'environnement, donc rien n'est prouvé pour eux)
- `extensions-host.spec.ts:293` : `POS_E2E_SANDBOX_USER` non défini.
- `imports-access.spec.ts:25` : composant Access non préparé.
- `imports-odb.spec.ts` (2 essais) : `PROJECT_OS_ODB_TEST_RUNTIME` absent.

## Contrôles demandés
`team-setup`, `tranche1`, `ux-six-familles`, `ux-mon-travail-liste` ne sont pas dans ma tranche (B2). `documents-dossier-partage.spec.ts` (F7c) : réussi (1 essai).

## Résultat par fichier
| Fichier | Essais | Résultat |
|---|---|---|
| `access-code.spec.ts` | 1 | échec 1ʳᵉ passe, OK relancé seul |
| `access-consequences-reach.spec.ts` | 2 | échec 1ʳᵉ passe, OK relancé seul |
| `access-consequences.spec.ts` | 1 | OK |
| `access.spec.ts` | 1 | OK |
| `audit-audio-interruption.spec.ts` | 4 | OK |
| `audit-formats.spec.ts` | 1 | OK |
| `audit-unsaved-forms.spec.ts` | 1 | OK |
| `barre-laterale-compte.spec.ts` | 1 | OK |
| `baselines-cost.spec.ts` | 1 | OK |
| `baselines.spec.ts` | 1 | OK |
| `budget-import.spec.ts` | 1 | OK |
| `checklist.spec.ts` | 1 | OK |
| `cockpit.spec.ts` | 1 | OK |
| `communications.spec.ts` | 1 | OK |
| `connectors-equipe-bandeau.spec.ts` | 1 | OK |
| `connectors-lignes-signalees.spec.ts` | 1 | OK |
| `connectors-mail.spec.ts` | 1 | OK |
| `connectors-rapprochement.spec.ts` | 1 | OK |
| `connectors-sources.spec.ts` | 1 | OK |
| `connectors-webdav.spec.ts` | 1 | OK |
| `connectors.spec.ts` | 3 | OK |
| `copie-partielle.spec.ts` | 1 | OK |
| `dashboard.spec.ts` | 1 | OK |
| `document-active-content.spec.ts` | 1 | OK |
| `documents-dossier-partage.spec.ts` | 1 | OK |
| `documents-exemple.spec.ts` | 1 | OK |
| `documents-export-pdf.spec.ts` | 1 | OK |
| `documents-export-vues.spec.ts` | 1 | OK |
| `documents-macros.spec.ts` | 1 | OK |
| `documents-one.spec.ts` | 1 | ÉCHEC (connu) |
| `documents-pdf.spec.ts` | 1 | OK |
| `documents-pieces.spec.ts` | 4 | OK |
| `documents-xlsb.spec.ts` | 1 | OK |
| `documents.spec.ts` | 3 | OK |
| `export-au-choix.spec.ts` | 1 | OK |
| `extension-origin.spec.ts` | 1 | OK |
| `extensions-applied.spec.ts` | 3 | OK |
| `extensions-apply.spec.ts` | 2 | OK |
| `extensions-code.spec.ts` | 1 | OK |
| `extensions-host.spec.ts` | 2 | OK, 1 ignoré(s) |
| `extensions-panel.spec.ts` | 1 | OK |
| `extensions-panels-droit.spec.ts` | 1 | OK |
| `extensions-schedule.spec.ts` | 1 | OK |
| `extensions-x3.spec.ts` | 2 | OK |
| `extensions.spec.ts` | 2 | OK |
| `finance-capacity-unit.spec.ts` | 1 | OK |
| `finance.spec.ts` | 2 | OK |
| `formats.spec.ts` | 1 | OK |
| `forms.spec.ts` | 1 | OK |
| `guide-captures.spec.ts` | 1 | OK |
| `history-amont.spec.ts` | 1 | OK |
| `hosting.spec.ts` | 1 | OK |
| `imports-access.spec.ts` | 1 | ignoré |
| `imports-formats-extra.spec.ts` | 1 | OK |
| `imports-odb.spec.ts` | 2 | ignoré |
| `imports-refus.spec.ts` | 2 | OK |
| `imports.spec.ts` | 4 | OK |
| `kanban-scroll.spec.ts` | 1 | OK |
| `local-stt.spec.ts` | 1 | OK |
