# 08 — Tests

- **Objet** : décrire la pyramide d’essais du Studio, les commandes, les essais nommés par lot, les fixtures de référence et les échecs connus du conteneur.
- **Public** : développeuses et développeurs ; personnes qui relisent une preuve d’intégration.
- **Fichiers de code concernés** : `package.json`, `tests/helpers/config-essais.mts`, `vitest.config.mts`, `tests/e2e/`, `tests/qualite/playwright.config.ts`, `tests/fixtures/espace-reference/`, `tests/fixtures/studio-reference/`, `scripts/check-boundaries.mjs`, `scripts/run-e2e.mjs`.
- **Base** : tête `e7a4045c5`, relu et exécuté le 2026-11-12 dans le conteneur Linux. Légende : `README.md`.

## 1. La pyramide

| Niveau | Dossier | Outil | Fichiers (comptés le 2026-11-12) | Ce qu’il prouve |
|---|---|---|---|---|
| unit | `tests/unit/` | Vitest | 447 | Fonctions pures du noyau : lecteur, règles, diff, pack, identifiants |
| unit-web | `tests/unit-web/` | Vitest | 255 | Essais des écrans et de leur logique, lancés par Vitest (contenu non relu) |
| integration | `tests/integration/` | Vitest | 706 | Services serveur avec une vraie base SQLite |
| e2e | `tests/e2e/` | Playwright (Electron) | 263 fichiers `*.spec.ts` | Parcours dans l’application assemblée |
| qualite | `tests/qualite/` | Playwright | 18 fichiers `*.spec.ts` | Parcours exploratoires, hors `npm run verify` |

- **[Fait vérifié]** Les trois premiers niveaux forment la suite Vitest : `INCLUDE = ['tests/unit/**', 'tests/unit-web/**', 'tests/integration/**']` (`tests/helpers/config-essais.mts:10`), environnement `node`, processus séparés (`:54-55`), dossier temporaire par essai (`setup-tmpdir.ts`, `:52`).
- **[Fait vérifié]** Les parcours e2e passent par `scripts/run-e2e.mjs`, après `node scripts/build.mjs` (`package.json:18`). Les parcours « qualité » se lancent par le même script avec leur propre configuration (`tests/qualite/playwright.config.ts:2-6`) et sont hors `npm run verify`.
- **[Fait vérifié]** Certains essais « unit-web » lisent le texte source des écrans par `?raw` (recherche exécutée ; premiers résultats : `a1-accueil-replie.test.ts`, `a1-comparer-libelle.test.ts`, `a1-glossaire.test.ts`). **Non vérifié** : la liste des quatre essais de ce genre propres au Studio, citée par `docs/studio/STUDIO_ARCHITECTURE.md` §6, et leur rôle exact.

## 2. Les commandes

| Commande | Ce qu’elle lance | Repère | Résultat vu le 2026-11-12 |
|---|---|---|---|
| `npm run typecheck` | `tsc` sur `tsconfig.node.json` puis `tsconfig.web.json` | `package.json:14` | sans erreur |
| `npm run lint:boundaries` | frontières entre couches | `package.json:19` ; `scripts/check-boundaries.mjs:9-15` | « conformes » |
| `npm run lint:overlaps` | contrôle statique des chevauchements de chantiers | `package.json:20` | « aucun chevauchement trouvé » |
| `npm run test` | Vitest complet (précédé de `ensure-electron`) | `package.json:15-16` | **non lancé en entier** |
| `npm run test:e2e` | construit puis lance Playwright | `package.json:18` | **non lancé** |
| `npm run check` | typecheck, boundaries, overlaps, test | `package.json:24` | non lancé en entier |
| `npm run verify` | `check` puis `test:e2e` | `package.json:25` | non lancé |

- **[Décision]** La pratique de lot : essais d’abord, constatés rouges ; `npm run check` vert hors l’échec connu ; e2e complet à part ; revue indépendante (plan, « Moment A / Moment C », `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md:36`).
- **[Décision]** « Exécute réellement les vérifications. Une maquette, un écran seul ou un test simulé ne clôt pas un cas d’usage » (`CLAUDE.md`, « Construction »).

## 3. Essais nommés par lot (noms de fichier, relevés le 2026-11-12)

Le préfixe `smNN` désigne le lot du plan. Le sujet est celui du nom de fichier ou de l’ADR cité ; contenu non relu sauf mention.

| Lot | Sujet | Exemples (dossier) |
|---|---|---|
| sm02 | espace de référence « avant Studio », impasses | `integration/sm02-espace-reference`, `sm02-impasses`, `sm02-reference` |
| sm04, sm05 | garde d’entrée, relais ; journal technique | `unit/` et `integration/sm04-garde-entree` ; `sm05-journal-technique` |
| sm07, sm08 | lecture sans écriture ; confidentialité | `integration/sm07-lecture-sans-ecriture`, `sm08-confidentialite` |
| sm11 | versions, brouillons archivés, migration 0014 | `unit/sm11-migration-0014`, `integration/sm11-versions`, `sm11-deux-postes`, `sm11-espace-avant-studio`, `e2e/sm11-versions.spec` |
| sm13 | contrat v2, lecteur unique, fichier de méthode | `unit/sm13-lecteur`, `sm13-un-seul-lecteur`, `integration/sm13-cycle-v2`, `sm13-fichier-projet`, `e2e/sm13-methode-v2.spec` |
| sm14, sm15 | points de validation ; criticité | `unit/sm14-points-domaine`, `integration/sm14-points`, `sm14-confidentialite`, `sm15-criticite-cycle` |
| sm16 | « Ce qui change » | `unit/sm16-diff`, `sm16-diff-reference`, `e2e/sm16-ce-qui-change.spec` |
| sm17 | documents attendus | `unit/sm17-obligations`, `integration/sm17-documents-attendus`, `sm17-creation-projet` |
| sm18, sm19 | fichier de méthode v2 ; modèles de document | `unit/sm18-enveloppe`, `sm18-collisions`, `integration/sm18-import`, `sm19-modele-herite` |
| sm20 | réunions attendues | `unit/sm20-obligations-reunions`, `integration/sm20-controle-presences` |
| sm21 | mise à jour et restauration | `integration/sm21-mise-a-jour`, `sm21-restauration-studio` |
| sm22 | règles « Si… alors… » | `unit/sm22-regles-evaluation`, `sm22-regles-retroactif`, `integration/sm22-regles-moteur`, `sm22-journal-regles` |
| sm23, sm24, sm25 | essai par scénarios ; contrôles ; assistant | `integration/sm23-essai-parite-moteur`, `sm23-essai-sans-ecriture`, `unit/sm24-controles`, `sm25-assistant-noyau` |
| sm26 | changement de version | `integration/sm26-changement-version`, `sm26-parite-attendus`, `e2e/sm26-changement-version.spec` |
| sm29, sm30, sm31, sm33 | finitions ; recette ; export-import ; durées | `e2e/sm29-accessibilite.spec`, `e2e/sm30-recette-principale.spec`, `integration/sm31-export-import`, `sm33-durees-etapes` |
| sm34 | retour arrière, relevés | `integration/sm34-retour-arriere`, `unit/sm34-releves`, `unit/sm34-chemin-document` |

- **[Fait vérifié]** Fixtures : `tests/fixtures/espace-reference/` (`construire.ts`, `contenu.json`, `espace-avant-studio.zip`) fabrique l’espace d’avant `core.0014` ; `tests/fixtures/studio-reference/` (29 entrées) porte les définitions de référence et `ECARTS.md`, par lequel seul se change la référence du lot sm02 (plan, `STUDIO_IMPLEMENTATION_PLAN.md:36`).
- **[Fait vérifié]** Exécuté : `sm22-regles-evaluation`, `sm13-lecteur`, `sm16-diff`, `sm34-retour-arriere`, `sm26-changement-version` : 5 fichiers, 97 essais réussis (2026-11-12).

## 4. Échecs connus du conteneur

- **[Fait vérifié]** Rejoué le 2026-11-12 : `tests/unit/{formats-matrix,documents-one,formats-pieces,one-wasm-build,one-wasm-component,one-wasm-parity}.test.ts` et `tests/integration/{documents-one,formats-pieces}.test.ts` : **6 fichiers en échec, 2 réussis ; 19 essais en échec, 111 réussis, 1 ignoré** (131). Cause lue pour `one-wasm-component` et `one-wasm-parity` : « Module absent (`build/one/win32-x64/project-os-one.wasm`) ».
- **[Fait vérifié]** Journal antérieur : la même famille d’échecs est consignée comme cause « Le lecteur OneNote facultatif est absent » (`docs/chantiers/AIDE-T6-T10.md:53`) et comme « identiques sur la base sans STU » (`docs/chantiers/STU-studio-methodes.md:768-771`). Pour `formats-matrix` : « seul échec permanent » (`docs/studio/STUDIO_CURRENT_STATE.md:208` ; `docs/studio/STUDIO_DEVELOPMENT_STATUS.md:68`, D-134, D-138).
- **[Hypothèse]** La cause commune est le composant de lecture OneNote non préparé dans ce conteneur (module wasm absent) ; les fichiers `documents-one` et `formats-*` n’ont pas été lus un par un pour le confirmer.
- **[Non vérifié]** Lesquels des deux fichiers verts sont `one-wasm-build` et un des deux `documents-one` : la fin de sortie relue ne les nomme pas.

## Limites et points ouverts

- **[Point ouvert]** Suite complète (`npm run test`) et e2e complets non relancés pour cette documentation ; derniers résultats consignés : « e2e 456 réussis, 0 échec ; vitest, seul échec permanent `formats-matrix` » (`STUDIO_CURRENT_STATE.md:208`, base ancienne).
- **[Point ouvert]** Rien n’a été essayé sous Windows ; rien n’a été vu par une personne (`docs/exploitation/RETOUR_ARRIERE_STUDIO.md`).
- **[Hypothèse]** Les comptes de fichiers changent à chaque lot : les relancer (`find tests/<dossier> -name '*.test.ts'`) avant de les citer.
