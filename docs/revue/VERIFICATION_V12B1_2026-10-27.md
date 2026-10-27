# Vérification V12b1 — parcours e2e, première moitié (67 fichiers) — 2026-10-27

## Périmètre et SHA vérifié

- **SHA vérifié** : `86487caca8361ba3bbf0c899f840627f23f1e7b0` (tête de `claude/v12b1-e2e`, après les vagues 36 et 37 ; le dernier commit n'ajoute que des fiches et du registre). Aucun code modifié.
- Moitié prise : les 67 premiers de `tests/e2e/*.spec.ts` triés (de `access-code` à `meetings.spec.ts`). Le tri ASCII et le tri par défaut donnent le même ordre. `meetings.spec.ts` est le 67e ; la seconde moitié (65 fichiers) est hors mission.
- Conteneur neuf (Linux, Node 22.22.0), composants préparés. Trousseau `tests/qualite` non exécuté (hors mission).

## Préparation (résultats exacts)

| Étape | Résultat | Durée |
|---|---|---|
| `npm ci --ignore-scripts` | réussi | 11 s |
| `apt-get update -qq && apt-get install -y -qq bubblewrap` | réussi, bubblewrap 0.9.0 (`0.9.0-1ubuntu0.3`) | 6 s |
| `rustup toolchain install 1.90.0 --profile minimal` | réussi | 20 s |
| `node scripts/one/build.mjs --cargo … --rustc …` (1.90.0) | réussi : `build/one/linux-x64`, binaire 1 056 704 octets, 143 fichiers, manifeste `13018e09…375b` | 35 s |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | **1re tentative : échec** (exception à `scripts/prepare-access.mjs:56`, cause non relevée, probablement réseau) ; **2e tentative : réussi** (« Jackcess 5.0.3, Java 21+ requis ») → `build/access` | ~1 s chacune |
| `node scripts/build.mjs` | réussi (27 paquets regroupés) | 9 s |
| `node scripts/ensure-electron.mjs` | réussi | 3 s |

## Parcours exécutés

Commande de chaque lot : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --reporter=list <14 fichiers>` (lot 5 : 11 fichiers).

| Lot | Fichiers | Résultat | Durée |
|---|---|---|---|
| 1 | 1–14 (`access-code` … `communications`) | 17 passés, 1 échoué | 110 s |
| 2 | 15–28 | 17 passés | 102 s |
| 3 | 29–42 | 22 passés, 1 ignoré | 74 s |
| 4 | 43–56 | 17 passés | 64 s |
| 5 | 57–67 | 22 passés, 2 ignorés | 93 s |

**Total : 99 tests, 95 passés, 1 échoué, 3 ignorés** (le lot 1 relancé seul pour l'échec : voir ci-dessous).

## Résultat par spec

| # | Spec | Résultat | Durée cumulée des tests |
|---|---|---|---|
| 1 | `access-code.spec.ts` | passé (1) | 21.5 s |
| 2 | `access-consequences-reach.spec.ts` | passé (2) | 14.2 s |
| 3 | `access-consequences.spec.ts` | passé (1) | 2.8 s |
| 4 | `access.spec.ts` | échoué (1 échec, 0 passé) | 12.1 s |
| 5 | `audit-audio-interruption.spec.ts` | passé (4) | 20.1 s |
| 6 | `audit-formats.spec.ts` | passé (1) | 2.2 s |
| 7 | `audit-unsaved-forms.spec.ts` | passé (1) | 2.0 s |
| 8 | `barre-laterale-compte.spec.ts` | passé (1) | 2.3 s |
| 9 | `baselines-cost.spec.ts` | passé (1) | 1.6 s |
| 10 | `baselines.spec.ts` | passé (1) | 11.3 s |
| 11 | `budget-import.spec.ts` | passé (1) | 4.5 s |
| 12 | `checklist.spec.ts` | passé (1) | 3.9 s |
| 13 | `cockpit.spec.ts` | passé (1) | 2.8 s |
| 14 | `communications.spec.ts` | passé (1) | 2.5 s |
| 15 | `connectors-equipe-bandeau.spec.ts` | passé (1) | 9.4 s |
| 16 | `connectors-lignes-signalees.spec.ts` | passé (1) | 2.2 s |
| 17 | `connectors-mail.spec.ts` | passé (1) | 1.9 s |
| 18 | `connectors-rapprochement.spec.ts` | passé (1) | 2.7 s |
| 19 | `connectors-sources.spec.ts` | passé (2) | 36.4 s |
| 20 | `connectors-webdav.spec.ts` | passé (1) | 2.8 s |
| 21 | `connectors.spec.ts` | passé (3) | 11.6 s |
| 22 | `copie-partielle.spec.ts` | passé (1) | 8.8 s |
| 23 | `dashboard.spec.ts` | passé (1) | 6.4 s |
| 24 | `document-active-content.spec.ts` | passé (1) | 2.0 s |
| 25 | `documents-dossier-accueil.spec.ts` | passé (1) | 2.6 s |
| 26 | `documents-dossier-partage.spec.ts` | passé (1) | 3.3 s |
| 27 | `documents-dossier-poste-neuf.spec.ts` | passé (1) | 3.4 s |
| 28 | `documents-exemple.spec.ts` | passé (1) | 3.7 s |
| 29 | `documents-export-pdf.spec.ts` | passé (1) | 2.6 s |
| 30 | `documents-export-vues.spec.ts` | passé (1) | 2.5 s |
| 31 | `documents-macros.spec.ts` | passé (1) | 1.6 s |
| 32 | `documents-one.spec.ts` | passé (1) | 3.6 s |
| 33 | `documents-pdf.spec.ts` | passé (1) | 4.1 s |
| 34 | `documents-pieces.spec.ts` | passé (4) | 8.2 s |
| 35 | `documents-xlsb.spec.ts` | passé (1) | 3.8 s |
| 36 | `documents.spec.ts` | passé (3) | 11.4 s |
| 37 | `export-au-choix.spec.ts` | passé (1) | 2.8 s |
| 38 | `extension-origin.spec.ts` | passé (1) | 1.8 s |
| 39 | `extensions-applied.spec.ts` | passé (3) | 3.5 s |
| 40 | `extensions-apply.spec.ts` | passé (2) | 3.0 s |
| 41 | `extensions-code.spec.ts` | passé (1) | 5.9 s |
| 42 | `extensions-host.spec.ts` | passé 1, ignoré 1 | 3.3 s |
| 43 | `extensions-panel.spec.ts` | passé (1) | 1.6 s |
| 44 | `extensions-panels-droit.spec.ts` | passé (1) | 2.3 s |
| 45 | `extensions-schedule.spec.ts` | passé (1) | 1.7 s |
| 46 | `extensions-x3.spec.ts` | passé (2) | 3.9 s |
| 47 | `extensions.spec.ts` | passé (2) | 7.1 s |
| 48 | `finance-capacity-unit.spec.ts` | passé (1) | 1.6 s |
| 49 | `finance.spec.ts` | passé (2) | 9.3 s |
| 50 | `formats.spec.ts` | passé (1) | 6.9 s |
| 51 | `forms.spec.ts` | passé (1) | 1.9 s |
| 52 | `guide-captures.spec.ts` | passé (1) | 2.0 s |
| 53 | `history-amont.spec.ts` | passé (1) | 1.6 s |
| 54 | `hosting.spec.ts` | passé (1) | 5.8 s |
| 55 | `imports-access.spec.ts` | passé (1) | 12.2 s |
| 56 | `imports-formats-extra.spec.ts` | passé (1) | 1.9 s |
| 57 | `imports-odb.spec.ts` | ignoré (2) | 0.0 s |
| 58 | `imports-profils.spec.ts` | passé (3) | 11.1 s |
| 59 | `imports-refus.spec.ts` | passé (2) | 3.2 s |
| 60 | `imports.spec.ts` | passé (5) | 12.7 s |
| 61 | `kanban-scroll.spec.ts` | passé (1) | 2.4 s |
| 62 | `local-stt.spec.ts` | passé (1) | 2.3 s |
| 63 | `meetings-invite.spec.ts` | passé (2) | 4.8 s |
| 64 | `meetings-public-screen.spec.ts` | passé (2) | 6.8 s |
| 65 | `meetings-slide-page.spec.ts` | passé (1) | 4.4 s |
| 66 | `meetings-slides.spec.ts` | passé (2) | 8.3 s |
| 67 | `meetings.spec.ts` | passé (3) | 32.5 s |

(« Durée cumulée » = somme des durées de tests rapportées par Playwright, hors démarrage.)

## Échec

### `access.spec.ts:23` — **stable-rouge** (échoué dans le lot 1 en 12,1 s, puis aux deux relances seules, 14 s et 15 s au total)

- Message : `expect(locator).toContainText(expected) failed` ; locator `getByRole('dialog', { name: 'Rôle « Lecteur contributeur »' })`, attendu « toutes les capacités de lecture ».
- Ligne : `tests/e2e/access.spec.ts:55`.
- Reçu : la fenêtre du rôle créé à partir du préréglage Observateur liste 30 permissions par groupe (« groupe « Espace et poste » (lecture) — tout l’espace », etc.), et non plus l'unique permission « toutes les capacités de lecture ».
- **Cause** (déduite du code, pas du seul message) : le commit `f02a119` (vague 37, 2026-10-27, « préréglages Contributeur, Valideur, Observateur sans assistant (T8a, Q-AP-8) ») fait porter à `observateur` (`src/core/access/presets.ts`) la liste `readsWithoutAssistant` au lieu de la sélection « nature lecture ». L'assertion du spec, non mise à jour, attend l'ancien libellé. Il s'agit d'une **attente de test périmée** par un changement voulu, à confirmer par le responsable de T8a ; je n'ai pas vérifié que le reste du parcours (lignes 56 et suivantes) passe une fois cette ligne corrigée.
- **Nouveau** : aucun rapport antérieur (`V8B1`, `V8B2`, `V9B`) ne mentionne ce spec en échec ; il date du commit de la vague 37. Je n'ai pas relu ces rapports spec par spec ; la comparaison porte sur leurs mentions de `access.spec`, absentes.

## Ignorés

- `extensions-host.spec.ts:293` : « hôte isolé avec bac à sable réellement actif » — `POS_E2E_SANDBOX_USER` non défini (demande N-3). Autre test du fichier : passé.
- `imports-odb.spec.ts:24` ×2 : ignorés, comme prévu par la fiche (runtime Debian 13 / LibreOffice Base 25.2 non préparable ici). Je n'ai pas relevé le texte exact du motif affiché.
- `imports-access.spec.ts` : **passé** avec `PROJECT_OS_REQUIRE_ACCESS=1` et le composant préparé (non ignoré).

## Instables

Aucun parmi les specs exécutés (le seul échec est stable).

## Limites et points ouverts

- Seule la première moitié a été exécutée ; aucune conclusion sur les 65 autres fichiers.
- Premier échec de `prepare:access` non diagnostiqué ; la seconde tentative a réussi.
- Correction de `access.spec.ts:55` à confier au responsable du registre pour T8a (aucune correction faite ici, conformément à la fiche). À décider : mettre à jour l'attente du test, ou revenir sur le préréglage si le changement n'était pas voulu.
- Durées d'un lot unique par fichier ; pas de répétition des specs réussis.
