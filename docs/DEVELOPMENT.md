# Développement — lancer, tester, construire

## Prérequis

- Node.js **22.13 ou plus** (24 LTS recommandé, version embarquée par Electron 44) et npm.
- Linux sans écran (sessions Cloud) : `xvfb-run` pour les tests de bout en bout (présent dans l'image Cloud).
- Construction de l'installateur Windows depuis Linux : Wine 32/64 bits (`scripts/cloud/install-wine.sh`).

## Commandes

| Commande | Effet |
|---|---|
| `npm ci` | Installe les dépendances exactes du `package-lock.json` (avec `--ignore-scripts`, le binaire d'Electron n'est pas téléchargé : `node scripts/ensure-electron.mjs` le prépare, de façon idempotente ; `npm test` — par `pretest` — et `scripts/run-e2e.mjs` l'appellent avant les essais) |
| `npm run build` | Construit `dist/` (processus principal, preload, interface) |
| `npm start` | Lance l'application construite (`npm run dev` = build + lancement) |
| `npm run typecheck` | Contrôle des types (Node et interface) |
| `npm run lint:boundaries` | Frontières d'architecture et isolement des modules |
| `npm run lint:overlaps` | Contrôle statique des chevauchements entre chantiers (registre des responsabilités, fiches, suivi ; sans git) — compris dans `check` |
| `npm run overlaps` | Contrôle complet des chevauchements (branches, fusions à blanc, symboles), après `git fetch --all --prune` ; procédure : `docs/chantiers/controle/PROCEDURE.md` |
| `npm test` | Tests unitaires et d'intégration (Vitest, backend réel sur SQLite temporaire) |
| `npm run test:rapide` | Suite rapide (US-024) : `tests/unit` et `tests/unit-web` sauf les fichiers les plus longs, plus les essais d'API des parcours principaux ; ~4 min 20 s sur 4 cœurs, contre ~26 min pour `npm test`. Liste : `INCLUDE_RAPIDE` et `EXCLURE_RAPIDE` de `tests/helpers/config-essais.mts`. Pour corriger vite ; la suite complète reste la preuve avant fusion |
| `npx vitest run --shard=1/4` | Une part sur quatre de la suite complète (de même `2/4` à `4/4`), pour la répartir sur plusieurs machines |
| `npm run test:e2e` | Build + parcours de bout en bout dans l'application Electron réelle (Playwright) |
| `npm run check` | typecheck + frontières + chevauchements (statique) + tests |
| `npm run verify` | `check` + e2e — **à passer avant toute demande d'intégration** |
| `npm run licenses` | Inventaire des licences ; échoue si un composant distribué n'est pas permissif |
| `npm run dist:linux` | Application empaquetée Linux (`release/linux-unpacked`) |
| `npm run dist:win` | Installateur Windows `release/Project-OS-Setup-<version>.exe` |
| `node scripts/split-installer.mjs` | Découpe l'installateur en morceaux < 30 Mo + script Windows de réassemblage vérifié |

Vérifications automatiques (D-325) : `.github/workflows/verifications.yml` passe sous Linux, à chaque PR vers `main` et à chaque
push sur `main`, types, frontières, chevauchements, `npm audit` (aucune vulnérabilité haute ni critique, aucune dans les
dépendances livrées), licences puis `tests/unit` et `tests/unit-web` (préparation : `scripts/ci/preparer-linux.sh`). La suite
Vitest complète (4 parts) se lance à la main depuis l'onglet Actions (« Run workflow », case « complete ») : le dépôt est privé
et les minutes au-delà du quota gratuit sont facturables. Les parcours e2e restent à lancer en session (`npm run verify`).

Variables utiles :
- `PROJECT_OS_USER_DATA` : dossier des réglages du poste (isolement des tests, profil portable) ;
- `PROJECT_OS_WORKSPACES_DIR` : dossier proposé par défaut pour les nouveaux espaces ;
- `PROJECT_OS_E2E_EXECUTABLE` : exécuter les parcours e2e sur une application empaquetée ou installée ;
- `PROJECT_OS_DEV_URL` : charger l'interface depuis un serveur Vite de développement.

Sous Linux en `root` (Cloud), Electron exige `--no-sandbox` : les tests l'ajoutent automatiquement.
Composants facultatifs (OneNote, Access, LibreOffice, ODB) : sur un clone propre, leurs essais **s'ignorent avec leur motif** au lieu d'échouer (US-025) ; une vérification qui a construit un composant pose sa variable d'exigence (`PROJECT_OS_REQUIRE_ONE=1` pour le lecteur OneNote de Linux, `PROJECT_OS_REQUIRE_ONE_WASM`, `PROJECT_OS_REQUIRE_LIBREOFFICE`, `PROJECT_OS_REQUIRE_ACCESS`, `PROJECT_OS_REQUIRE_ODB`), et l’absence du composant devient alors un échec (gardes de `tests/helpers/exigence-composants.mts` et de `tests/unit/formats-matrix.test.ts`) ; leur préparation en session Cloud (Bubblewrap, Rust 1.90.0, `scripts/one/build.mjs`, `npm run prepare:access`) est décrite dans `docs/formats/COMPOSANTS_FACULTATIFS.md`. L'ODB réel n'est pas préparable en session Cloud.
Le message « SQLite is an experimental feature » de Node 22 est attendu et sans conséquence.

## Organisation du dépôt

```
src/core/       noyau pur : contrats (method, entities, errors, api/*, bridge), domaine, méthodes fournies
src/backend/    application locale Node : db/, workspace/, api/, app/, modules/<id>/
src/main/       processus principal Electron (fenêtre, IPC, dialogues)
src/preload/    pont window.projectOs
src/renderer/   interface React : shell/, components/, api/, features/<module>/
tests/unit/     tests du noyau pur
tests/integration/ tests du backend réel (API complète, SQLite temporaire)
tests/e2e/      parcours dans l'application Electron réelle
scripts/        build, e2e, frontières, licences, installateur, outils Cloud et Windows
docs/           référentiel, architecture, contrats, statut, chantiers
```

## Vérifier un parcours à la main

`npm run dev` ouvre l'application ; les données de développement vont dans le dossier utilisateur standard
(`~/.config/Project OS` sous Linux, `%APPDATA%\Project OS` sous Windows) et les espaces dans `Documents/Project OS`.
Pour repartir de zéro sans toucher à vos données : `PROJECT_OS_USER_DATA=/tmp/pos npm start`.

## Conventions

- Code et commentaires en français pour le métier ; identifiants techniques en anglais.
- Interface entièrement en français ; dates au format français ; libellés neutres pour les types configurés.
- Un commit = un changement cohérent ; message en français décrivant le *pourquoi*.
- Chaque chantier travaille sur sa branche, ne modifie que ses fichiers (`docs/chantiers/`) et fusionne régulièrement
  la branche de coordination `claude/cool-curie-c6snmd`.
- Vérification sur Windows : `docs/VERIFICATION_WINDOWS.md` (pas de GitHub Actions).
- **Barre du projet dans les e2e** (chantier ONGLETS-PLUS, D-260, D-261) : un essai (e2e, aide de `tests/fixtures/`
  ou essai de `tests/qualite/` : la règle vaut aussi pour ces deux dossiers) n'ouvre, n'attend ni ne liste un
  onglet de la barre « Rubriques du projet » que par `ongletProjet(page, nom, { exact })` ou `ongletsProjet(page)`
  (`tests/e2e/helpers/onglets-projet.ts`) ; jamais par `getByRole('tab', …)`, `getByRole('tablist', …)`, `[role="tab"]`,
  `[data-tab…]` ou `.tab-group-label`. Les autres barres (Studio, portefeuille, sous-onglets d'un module, étapes d'une
  réunion) gardent leur clic direct, par le nom écrit de l'onglet (un nom en variable, `[role="tab"]`, `[data-tab…]` ou un
  `tablist` sans nom y passent par une exception). La garde `tests/unit/onglets-projet-garde.test.ts` (comprise dans `npm test`) le
  vérifie ; une exception s'y écrit avec son fichier, son motif, son nombre exact et sa raison. Pourquoi : quand la
  place manquera, les onglets du projet passeront dans un menu « Plus » (étape 2) ; seule l'aide saura les y trouver.
