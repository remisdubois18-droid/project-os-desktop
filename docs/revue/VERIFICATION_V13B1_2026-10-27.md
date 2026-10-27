# Vérification V13b1 — parcours e2e, première moitié (67 fichiers) — 2026-10-27

## Résumé

- **SHA vérifié** : `a65815795265be7c1278154cfeeafcc6217b0917` (tête de `claude/v13b1-e2e` au démarrage, dépôt propre ; contient `86487ca`).
- **Résultat vérifié** : 97 tests dans 67 fichiers — **93 passés, 1 échoué (stable-rouge), 3 ignorés**. Aucune correction de code.
- Conteneur neuf, composants préparés selon la fiche ; aucun échec de préparation.

## Préparation (commandes et résultats)

| Étape | Commande | Durée | Sortie |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | 11 s | OK |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | 8 s | bubblewrap 0.9.0 |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | 58 s | `build/one/linux-x64`, 143 fichiers, manifeste sha256 `13018e09…375b`, cible qualifiée |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | 5 s | « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3) » — du premier coup |
| 5 | `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` | 9 s + 3 s | `dist/` construit (27 paquets) ; Electron prêt |

## Parcours

Liste = 67 premiers fichiers de `ls tests/e2e/*.spec.ts | sort` (du premier à `meetings-slides.spec.ts` ; le 68ᵉ, `meetings.spec.ts`, appartient à la sœur). Cinq lots, chacun :
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --reporter=list <fichiers du lot>` (xvfb automatique).

| Lot | Fichiers | Durée | Code de sortie | Résultat |
|---|---|---|---|---|
| 1 | 1–14 | 130 s | 0 | 18 passés |
| 2 | 15–28 | 108 s | 1 | 16 passés, 1 échoué |
| 3 | 29–42 | 86 s | 0 | 22 passés |
| 4 | 43–56 | 68 s | 0 | 17 passés, 1 ignoré |
| 5 | 57–67 | 70 s | 0 | 20 passés, 2 ignorés |

### Résultat par fichier (durée = somme des tests du fichier)

| # | Fichier | Passés | Échoués | Ignorés | Durée (s) |
|---|---|---|---|---|---|
| 1 | access-code.spec.ts | 1 | 0 | 0 | 23.9 |
| 2 | access-consequences-reach.spec.ts | 2 | 0 | 0 | 17.8 |
| 3 | access-consequences.spec.ts | 1 | 0 | 0 | 3.3 |
| 4 | access.spec.ts | 1 | 0 | 0 | 14.3 |
| 5 | audit-audio-interruption.spec.ts | 4 | 0 | 0 | 20.6 |
| 6 | audit-formats.spec.ts | 1 | 0 | 0 | 2.3 |
| 7 | audit-unsaved-forms.spec.ts | 1 | 0 | 0 | 2.2 |
| 8 | barre-laterale-compte.spec.ts | 1 | 0 | 0 | 2.8 |
| 9 | baselines-cost.spec.ts | 1 | 0 | 0 | 1.8 |
| 10 | baselines.spec.ts | 1 | 0 | 0 | 11.9 |
| 11 | budget-import.spec.ts | 1 | 0 | 0 | 4.9 |
| 12 | checklist.spec.ts | 1 | 0 | 0 | 4.0 |
| 13 | cockpit.spec.ts | 1 | 0 | 0 | 3.1 |
| 14 | code-defaut-rattrapage.spec.ts | 1 | 0 | 0 | 11.6 |
| 15 | communications.spec.ts | 1 | 0 | 0 | 2.6 |
| 16 | connectors-equipe-bandeau.spec.ts | 0 | 1 | 0 | 9.0 |
| 17 | connectors-lignes-signalees.spec.ts | 1 | 0 | 0 | 2.4 |
| 18 | connectors-mail.spec.ts | 1 | 0 | 0 | 2.0 |
| 19 | connectors-rapprochement.spec.ts | 1 | 0 | 0 | 2.6 |
| 20 | connectors-sources.spec.ts | 2 | 0 | 0 | 37.0 |
| 21 | connectors-webdav.spec.ts | 1 | 0 | 0 | 3.1 |
| 22 | connectors.spec.ts | 3 | 0 | 0 | 11.9 |
| 23 | copie-partielle.spec.ts | 1 | 0 | 0 | 12.6 |
| 24 | dashboard.spec.ts | 1 | 0 | 0 | 6.8 |
| 25 | document-active-content.spec.ts | 1 | 0 | 0 | 2.0 |
| 26 | documents-dossier-accueil.spec.ts | 1 | 0 | 0 | 3.1 |
| 27 | documents-dossier-partage.spec.ts | 1 | 0 | 0 | 3.4 |
| 28 | documents-dossier-poste-neuf.spec.ts | 1 | 0 | 0 | 3.6 |
| 29 | documents-exemple.spec.ts | 1 | 0 | 0 | 4.0 |
| 30 | documents-export-pdf.spec.ts | 1 | 0 | 0 | 2.6 |
| 31 | documents-export-vues.spec.ts | 1 | 0 | 0 | 2.7 |
| 32 | documents-macros.spec.ts | 1 | 0 | 0 | 2.0 |
| 33 | documents-one.spec.ts | 1 | 0 | 0 | 4.2 |
| 34 | documents-pdf.spec.ts | 1 | 0 | 0 | 4.4 |
| 35 | documents-pieces.spec.ts | 4 | 0 | 0 | 12.2 |
| 36 | documents-xlsb.spec.ts | 1 | 0 | 0 | 3.8 |
| 37 | documents.spec.ts | 3 | 0 | 0 | 12.4 |
| 38 | export-au-choix.spec.ts | 1 | 0 | 0 | 3.1 |
| 39 | extension-origin.spec.ts | 1 | 0 | 0 | 2.0 |
| 40 | extensions-applied.spec.ts | 3 | 0 | 0 | 4.2 |
| 41 | extensions-apply.spec.ts | 2 | 0 | 0 | 3.7 |
| 42 | extensions-code.spec.ts | 1 | 0 | 0 | 6.1 |
| 43 | extensions-host.spec.ts | 1 | 0 | 1 | 3.5 |
| 44 | extensions-panel.spec.ts | 1 | 0 | 0 | 1.7 |
| 45 | extensions-panels-droit.spec.ts | 1 | 0 | 0 | 2.7 |
| 46 | extensions-schedule.spec.ts | 1 | 0 | 0 | 2.1 |
| 47 | extensions-x3.spec.ts | 2 | 0 | 0 | 4.3 |
| 48 | extensions.spec.ts | 2 | 0 | 0 | 7.6 |
| 49 | finance-capacity-unit.spec.ts | 1 | 0 | 0 | 2.0 |
| 50 | finance.spec.ts | 2 | 0 | 0 | 7.3 |
| 51 | formats.spec.ts | 1 | 0 | 0 | 5.0 |
| 52 | forms.spec.ts | 1 | 0 | 0 | 2.1 |
| 53 | guide-captures.spec.ts | 1 | 0 | 0 | 2.4 |
| 54 | history-amont.spec.ts | 1 | 0 | 0 | 1.9 |
| 55 | hosting.spec.ts | 1 | 0 | 0 | 6.5 |
| 56 | imports-access.spec.ts | 1 | 0 | 0 | 12.6 |
| 57 | imports-formats-extra.spec.ts | 1 | 0 | 0 | 2.1 |
| 58 | imports-odb.spec.ts | 0 | 0 | 2 | 0.0 |
| 59 | imports-profils.spec.ts | 3 | 0 | 0 | 12.1 |
| 60 | imports-refus.spec.ts | 2 | 0 | 0 | 3.6 |
| 61 | imports.spec.ts | 5 | 0 | 0 | 14.5 |
| 62 | kanban-scroll.spec.ts | 1 | 0 | 0 | 2.7 |
| 63 | local-stt.spec.ts | 1 | 0 | 0 | 2.8 |
| 64 | meetings-invite.spec.ts | 2 | 0 | 0 | 5.4 |
| 65 | meetings-public-screen.spec.ts | 2 | 0 | 0 | 7.0 |
| 66 | meetings-slide-page.spec.ts | 1 | 0 | 0 | 4.8 |
| 67 | meetings-slides.spec.ts | 2 | 0 | 0 | 9.3 |

## Échec

**`tests/e2e/connectors-equipe-bandeau.spec.ts:62`** — « bandeau d’équipe des connecteurs : texte « point » … pour un rôle sans accès à sync.status ».
- **Classe : stable-rouge** (échoue au lot, puis 2 relances seul : 3 échecs sur 3, 8–9 s, même message).
- **Message** : `access.selectAccount → VALIDATION : Ce poste exige un code par compte : « Bob » n’en a pas encore ici. Définissez-le pour choisir ce compte …`
- **Cause réelle** : `tests/e2e/connectors-equipe-bandeau.spec.ts:99` appelle `access.selectAccount` sur le poste B rejoint, sans poser de code. Depuis le code par défaut en équipe (UC-36 C3b), un poste d’équipe exige un code par compte. D’autres specs ont été adaptés avec l’aide `passerEnEquipe` (`tests/e2e/app.ts:140`, commit `50438cd`) ; celui-ci ne l’a pas été. C’est un **spec périmé, pas une régression applicative constatée** (le refus est le comportement voulu et son message est clair). Hypothèse non vérifiée : la correction attendue est de poser le code sur le poste B avant `selectAccount`.
- **Nouveau** : absent des rapports V12B1/V12B2 (non relus ici, voir limites) ; apparu avec les vagues 39–44.

## Ignorés

- `extensions-host.spec.ts:293` (hôte isolé, bac à sable actif, utilisateur non root) : `test.skip` ligne 295, motif réel : `POS_E2E_SANDBOX_USER` non défini et/ou lancement hors root (demande N-3). Non exécuté ici ; aucune conclusion sur ce parcours.
- `imports-odb.spec.ts` (2 tests) : `test.skip` ligne 9, `PROJECT_OS_ODB_TEST_RUNTIME` absent (runtime Debian 13 / LibreOffice Base 25.2 non préparable ici), comme attendu par la fiche.

## Écart avec le journal de la fiche

Le journal de la fiche (écrit avant mon passage, sur `86487ca`) annonçait 95 passés, 1 échoué (`access.spec.ts:23`, préréglage Observateur) et 3 ignorés. **Je ne l’ai pas reproduit** : sur `a658157`, `access.spec.ts` passe, et l’échec est un autre spec. Je n’ai pas de preuve de l’origine de ces chiffres ; ils ne sont pas repris ici. La demande « access.spec.ts:55 » est donc retirée des demandes (non constatée sur ce SHA).

## Limites

- Pas d’instabilité observée, mais chaque spec passé n’a été exécuté qu’une fois (pas de rejeu des réussites).
- Comparaison avec V12B1/V12B2 (186 passés, 2 échecs corrigés) non faite fichier par fichier : ces rapports ne sont pas lus ici ; les chiffres ne sont pas comparables (autre moitié, autre périmètre).
- Les parcours du trousseau (`tests/qualite`) et la seconde moitié ne sont pas couverts.
- Hôte isolé non-root et import ODB non exécutés (voir ignorés).

## Points ouverts

- Adapter `connectors-equipe-bandeau.spec.ts` au code par défaut en équipe — responsable du spec à désigner (demande au coordinateur).
