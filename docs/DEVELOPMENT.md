# Développement — lancer, tester, construire

## Prérequis

- Node.js **22.13 ou plus** (24 LTS recommandé, version embarquée par Electron 44) et npm ; git (la construction inscrit le commit).
- Linux sans écran (sessions Cloud) : `xvfb-run` pour les tests de bout en bout (présent dans l'image Cloud).
- Construction de l'installateur Windows depuis Linux : Wine 32/64 bits (`scripts/cloud/install-wine.sh`).

## Commandes

| Commande | Effet |
|---|---|
| `npm ci` | Installe les dépendances exactes du `package-lock.json` (avec `--ignore-scripts`, le binaire d'Electron n'est pas téléchargé : `node scripts/ensure-electron.mjs` le prépare, de façon idempotente ; `npm test` — par `pretest` — et `scripts/run-e2e.mjs` l'appellent avant les essais) |
| `npm run build` | Construit `dist/` (processus principal, preload, interface) ; inscrit la version, le commit court et la date de construction (« Aide > À propos », `app.info`) |
| `npm start` | Lance l'application construite (`npm run dev` = build + lancement) |
| `npm run typecheck` | Contrôle des types (Node et interface) |
| `npm run lint` | Analyse courte du code (oxlint, `.oxlintrc.json`, D-426) : règles de justesse, hooks React dans l'interface, code inatteignable, `finally` dangereux, bloc d'erreur vide, imports en cercle, `eslint-disable` inutiles ; exceptions nommées et justifiées dans la configuration ; zéro erreur, avertissements plafonnés (`scripts/lint.mjs`) ; moins d'une seconde |
| `npm run lint:boundaries` | Frontières d'architecture et isolement des modules ; une exception morte (fichier absent, passage ou nom plus emprunté) fait échouer |
| `npm run lint:taille` | Taille des fichiers : 1 500 lignes dans `src/`, 2 000 dans `tests/` ; plafonds des fichiers tolérés à abaisser quand ils raccourcissent |
| `npm run mesures` | À la demande seulement (jamais programmé) : build + banc du Studio et parcours de qualité de `tests/qualite/` ; chiffres de référence dans `docs/STATUS.md` |
| `npm run essai:coupure` | À la demande seulement (jamais programmé), sous Linux en `root` : dix coupures de courant simulées pendant que l'application écrit, en une minute environ ; chaque geste confirmé est ensuite cherché (D-1033). `-- 30` pour trente coupures. Sans les droits de monter un disque, l'essai dit qu'il n'est pas joué et sort en 2 |
| `npm test` | Tests unitaires et d'intégration (Vitest, backend réel sur SQLite temporaire) |
| `npm run test:rapide` | Suite rapide (US-024) : `tests/unit` et `tests/unit-web` sauf les fichiers les plus longs, plus les essais d'API des parcours principaux ; ~4 min 20 s sur 4 cœurs, contre ~26 min pour `npm test`. Liste : `INCLUDE_RAPIDE` et `EXCLURE_RAPIDE` de `tests/helpers/config-essais.mts`. Pour corriger vite ; la suite complète reste la preuve avant fusion |
| `npm run test:plus-tard` | Les essais comme si l'on était 180 jours plus tard (D-1445) : trouve ceux qu'un jour à venir ferait échouer. Aussi longue que `npm test` ; un nombre de jours et des fichiers peuvent suivre (`-- 30 tests/…`). À lancer avant une remise ou à chaque trimestre |
| `npx vitest run --shard=1/4` | Une part sur quatre de la suite complète (de même `2/4` à `4/4`), pour la répartir sur plusieurs machines |
| `npm run test:e2e` | Build + parcours de bout en bout dans l'application Electron réelle (Playwright) |
| `npm run check` | typecheck (déclarations inutilisées refusées) + analyse du code + frontières + taille + tests |
| `npm run verify` | `check` + e2e — **à passer avant toute demande d'intégration** |
| `npm run licenses` | Inventaire des licences ; échoue si un composant distribué n'est pas permissif |
| `npm run dist:linux` | Application empaquetée Linux (`release/linux-unpacked`). Préparer Java et le moteur de transcription **avant** : la construction relève leurs empreintes, relues au lancement et par `scripts/check-package.mjs` |
| `npm run dist:win` | Installateur Windows `release/Project-OS-Setup-<version>.exe` ; refuse une version sans entrée dans `docs/guide/NOUVEAUTES.md` ou déjà étiquetée sur un autre commit, puis pose l'étiquette locale `v<version>` (à publier par `git push origin v<version>` quand l'installateur est remis). Le paquet de recette (`POS_DIST_RECETTE=1`) n'est ni contrôlé ni étiqueté |
| `node scripts/split-installer.mjs` | Découpe l'installateur en morceaux < 30 Mo + script Windows de réassemblage vérifié |

Vérifications automatiques (D-325) : `.github/workflows/verifications.yml` passe sous Linux, à chaque PR vers `main` ou `version-2` et à chaque
push sur ces branches, types, analyse du code, frontières, chevauchements, `npm audit` (aucune vulnérabilité haute ni critique, les
modérées seulement si elles sont dans `docs/exploitation/VULNERABILITES_EXCEPTIONS.md`), licences puis `tests/unit` et `tests/unit-web` (préparation : `scripts/ci/preparer-linux.sh`). En
parallèle, les essais d'intégration passent en 5 parts équilibrées d'après `scripts/ci/durees-essais.json` (D-667, `scripts/ci/repartir-essais.mjs`) ;
les essais unitaires ne sont donc joués qu'une fois. La couverture est relevée à chaque fusion, plus à chaque envoi. Le dépôt est public
depuis le 2026-12-15 : les minutes des machines standard de GitHub ne sont plus facturées. Les parcours e2e restent à lancer en
session (`npm run verify`). Dependabot (`.github/dependabot.yml`) ouvre chaque lundi une demande groupée de mises à jour
correctives et mineures des composants npm, et une pour les actions GitHub ; les sauts de version majeure se planifient à la main.
`.github/workflows/securite.yml` (D-426) ajoute, sur les mêmes événements et jamais programmé, l'analyse CodeQL et la recherche
de secrets par gitleaks dans les commits apportés (une ligne d'essai voulue se marque `gitleaks:allow`).

Variables utiles :
- `PROJECT_OS_USER_DATA` : dossier des réglages du poste (isolement des tests, profil portable) ;
- `PROJECT_OS_WORKSPACES_DIR` : dossier proposé par défaut pour les nouveaux espaces ;
- `PROJECT_OS_E2E_EXECUTABLE` : exécuter les parcours e2e sur une application empaquetée ou installée ;
- `PROJECT_OS_E2E_COMME_INSTALLE=1` : exécuter les parcours e2e sur les sources avec la règle des chemins de l’application installée (profil simulé comme dossier personnel, chaque chemin refusé autorisé par la confirmation du produit) ; sert à rejouer sans Windows les parcours refusés à une recette ;
- `PROJECT_OS_DEV_URL` : charger l'interface depuis un serveur Vite de développement.

Sous Linux en `root` (Cloud), Electron exige `--no-sandbox` : les tests l'ajoutent automatiquement.
Composants facultatifs (OneNote, Access, LibreOffice, ODB) : sur un clone propre, leurs essais **s'ignorent avec leur motif** au lieu d'échouer (US-025) ; une vérification qui a construit un composant pose sa variable d'exigence (`PROJECT_OS_REQUIRE_ONE=1` pour le lecteur OneNote de Linux, `PROJECT_OS_REQUIRE_ONE_WASM`, `PROJECT_OS_REQUIRE_LIBREOFFICE`, `PROJECT_OS_REQUIRE_ACCESS`, `PROJECT_OS_REQUIRE_ODB`), et l’absence du composant devient alors un échec (gardes de `tests/helpers/exigence-composants.mts` et de `tests/unit/formats-matrix.test.ts`) ; leur préparation en session Cloud (Bubblewrap, Rust 1.90.0, `scripts/one/build.mjs`, `npm run prepare:access`) est décrite dans `docs/formats/COMPOSANTS_FACULTATIFS.md`. L'ODB réel n'est pas préparable en session Cloud : la tâche « passerelle ODB (Debian 13) » de `verifications.yml` joue ses essais à chaque PR (`scripts/ci/essais-odb.sh`). Nombre d'essais ignorés permis, par fichier : `scripts/ci/plafond-essais-ignores.json` ; il baisse, il ne remonte pas. Les essais des droits Windows ne tournent que dans la recette Windows, qui écrit leur nombre dans son compte rendu (`scripts/windows/essais-droits.mjs`).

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
docs/           référentiel, architecture, contrats, statut, formats, guide de l'utilisateur
```

## Vérifier un parcours à la main

`npm run dev` ouvre l'application ; les données de développement vont dans le dossier utilisateur standard
(`~/.config/Project OS` sous Linux, `%APPDATA%\Project OS` sous Windows) et les espaces dans `Documents/Project OS`.
Pour repartir de zéro sans toucher à vos données : `PROJECT_OS_USER_DATA=/tmp/pos npm start`.

## Numéro de version

Règle (OPS-N01) : 0.9.N, N augmente à chaque installateur remis à quelqu'un ; 1.0.0 à la première diffusion. Les versions
déjà remises sont aussi listées dans `scripts/distributed-versions.mjs`. Pour remettre un installateur : vérifier que
`docs/guide/NOUVEAUTES.md` décrit la version de `package.json`, lancer `npm run dist:win` (ou `dist:win:complet`) sur une
copie propre, publier l'étiquette (`git push origin v<version>`), puis monter la version et ouvrir son entrée
« ## 0.9.N+1 — en préparation » (la mention « en préparation » n'empêche pas la construction : la remplacer par la date de
remise est recommandé). Toute construction propre hors recette pose l'étiquette locale : après un essai d'installateur
jamais remis, la retirer par `git tag -d v<version>` pour pouvoir reconstruire ce numéro sur un autre commit. Le contrôle
ne voit que les étiquettes du clone : lancer `git fetch --tags` avant de construire un installateur à remettre.

## Conventions

- Code et commentaires en français pour le métier ; identifiants techniques en anglais.
- Interface entièrement en français ; dates au format français ; libellés neutres pour les types configurés.
- Un commit = un changement cohérent ; message en français décrivant le *pourquoi*.
- Chaque chantier travaille sur sa branche, ouvre une PR vers `main` et met à jour la ligne de `docs/STATUS.md` qu'il
  change ; les vérifications automatiques (`.github/workflows/verifications.yml`) tournent sur chaque PR.
- Recette Windows : `.github/workflows/recette-windows.yml`, lancée à la main. Pour ne rejouer que quelques essais : leurs fichiers, séparés
  par une espace, dans `vitest_files`.
  Parcours d'écran : `e2e_parts` (4 machines par défaut), ou `e2e_files` pour n'en rejouer que quelques-uns, sur une seule machine. Une recette
  ciblée n'attend pas la fin d'une recette complète.
  Avec l'installateur, une machine de plus joue la recette de l'équipe (`tests/e2e/equipe-partage-reseau.spec.ts`) : trois applications installées, sur un
  vrai partage réseau que l'on coupe. `e2e_parts: equipe` la joue seule.
  Une autre joue le passage de la version principale à celle-ci (`tests/e2e/mise-a-jour-version.spec.ts`) : les deux installateurs l'un par-dessus
  l'autre, puis le retour en arrière. `e2e_parts: mise-a-jour` la joue seule ; ailleurs que sous Windows, deux dossiers construits suffisent (voir l'essai).
  Une troisième essaie l'installateur lui-même (`scripts/windows/essais-installation.ps1`, D-1428) : un compte, tous les comptes, un autre dossier, les
  options de la mise à jour, l'assistant, les raccourcis, le registre et ce qui reste après. `e2e_parts: installation` la joue seule, en une heure environ.
- Essai sur un vrai dossier partagé (à la main seulement) : `.github/workflows/essai-dossier-partage.yml` et `tests/reseau/` ; constats et règles dans `docs/conception/DOSSIER_RESEAU_ESSAIS.md`.
  Sa partie `deux-ordinateurs` joue la recette de l'équipe sur deux Windows 11 séparés (`tests/deux-ordinateurs/`, `docs/qualite/RECETTE_EQUIPE.md`).
- **Navigation dans les e2e** (D-260, D-261, mise à jour pour les cinq parties D-348) : un essai (e2e, aide de
  `tests/fixtures/` ou essai de `tests/qualite/` : la règle vaut aussi pour ces deux dossiers) n'ouvre, n'attend ni ne
  liste une rubrique du menu du projet (nav « Menu du projet », huit espaces depuis D-443 : seul l'espace ouvert montre ses rubriques ; l'aide ouvre l'espace d'abord) que par
  `ongletProjet(page, nom, { exact })`, `rubriqueProjet(page, nom)` ou `ongletsProjet(page)`
  (`tests/e2e/helpers/onglets-projet.ts`) ; jamais par `getByRole('tab', …)`, `getByRole('tablist', …)`, `[role="tab"]`,
  `[data-tab…]` ou `.tab-group-label`. Les parties de l'application et leurs rubriques passent par `partie(page, nom)`,
  `rubrique(page, nom)`, `entreeRubrique` et `ouvrirProjet` (`tests/e2e/helpers/espaces.ts`). Les autres barres (Studio,
  portefeuille, sous-onglets d'un module, étapes d'une réunion) gardent leur clic direct, par le nom écrit de l'onglet (un
  nom en variable, `[role="tab"]`, `[data-tab…]` ou un `tablist` sans nom y passent par une exception). La garde
  `git show 934b5fc74:tests/unit/onglets-projet-garde.test.ts` (comprise dans `npm test`) le vérifie ; une exception s'y écrit avec son
  fichier, son motif, son nombre exact et sa raison. Pourquoi : le rangement des menus peut encore changer ; seules ces
  aides savent où se trouve une rubrique.
