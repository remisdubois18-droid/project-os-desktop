# Pré-câblage Q-23 (bibliothèques reprises) — relectures indépendantes, 2026-10-06

- Objet : commits de la coordination `c9984bf`, `8543be8`, `ffe5435` (branche locale `coord-q23`), intégrés par la fusion `3aafef0`.
- Rapport A : relecture du pré-câblage (`c9984bf`) ; rapport B : vérification de levée (`8543be8`). Les suites de la coordination suivent chaque rapport.

### Pré-câblage Q-23 (bibliothèques reprises) — relecture indépendante

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-06, environ 14:00Z à 14:12Z.
- Commit relu : `c9984bf` (branche locale `coord-q23`), parent `b5a2d5a`.
- Têtes à la fin de la relecture : dépôt principal `b5a2d5a` (branche `claude/cool-curie-c6snmd`, arbre propre, 0 ligne à `git status --short`) ; `coord-q23` = `c9984bf`.
- Cadre : worktree jetable `$SP/rvq23` (détaché sur `c9984bf`, `node_modules` lié à `$SP/wt-q23/node_modules`), retiré à la fin (`worktree remove --force`, `worktree prune`). Sondes sous `$SP/gen/q23/sondes/`. Aucun commit, push, checkout, fetch ni `npm install`. Aucune connexion à un serveur de messagerie.
- Légende : [V] vérifié ici par une commande ; [H] hypothèse ; [P] proposition.

### Commandes et résultats exacts

1. `git show --stat c9984bf` : 9 fichiers, 445 insertions, 16 suppressions (`package.json`, `package-lock.json`, `scripts/check-licenses.mjs`, `scripts/check-boundaries.mjs`, `tests/unit/check-boundaries.test.ts`, `docs/DEPENDENCIES.md`, `docs/ARCHITECTURE.md`, registre CH-13, REP Q-23).
2. `node scripts/check-licenses.mjs` (worktree `c9984bf`) : sortie 0. 33 lignes « OK » : electron, react, react-dom, scheduler (par react-dom), zod, lucide-react@1.52.0 ISC, node-diff3@3.2.1 MIT, imapflow@2.2.6 MIT et 24 dépendances (`@zone-eu/mailsplit@5.4.20 (MIT OR EUPL-1.1+)`, `split2@4.2.0` ISC, les 22 autres MIT ; `real-require` en 0.2.0 et 1.0.0), nodemailer@10.0.15 MIT-0.
3. Sonde `sondes/lic-files.mjs` (résolution Node, lecture du champ `license` et des fichiers de licence de toute la fermeture) : aucun `optionalDependencies` ni `bundleDependencies` dans la fermeture ; seul pair : `lucide-react` → `react` (19.3.0, déjà dans `SHIPPED`) et `@types/react` (développement). Aucune mention GPL, AGPL, LGPL, MPL ou EPL hors `LICENSE.EUPL-1.2` de mailsplit.
4. Lecture des fichiers de licence : `lucide-react/LICENSE` = ISC (« Lucide Icons and Contributors ») + liste des icônes dérivées de Feather + texte MIT (« Cole Bemis ») ; `node-diff3/LICENSE.md` = MIT ; `nodemailer/LICENSE` = MIT sans clause d'attribution (forme MIT-0) ; `imapflow/LICENSE.txt` = **aussi** MIT sans clause d'attribution, alors que son `package.json` dit `MIT` ; `@zone-eu/mailsplit` : `LICENSE.MIT` (MIT complet), `LICENSE.EUPL-1.2`, README « Dual licensed under **MIT** or **EUPLv1.1+** ».
5. `npm view <paquet>@<version> license dist.integrity dist.tarball` (6 paquets) : licences identiques à celles des paquets installés ; archives sur `registry.npmjs.org`.
6. Sonde `sondes/lockdiff.mjs` (`package-lock.json` de `b5a2d5a` contre `c9984bf`) : 29 entrées ajoutées, 0 retirée, 1 modifiée (racine : `devDependencies` seulement, les 5 ajouts). Les 29 : `resolved` sur `https://registry.npmjs.org/`, `integrity` `sha512-`, `dev: true`, aucun `hasInstallScript`.
7. Comparaison des 29 empreintes du fichier de verrouillage avec `npm view <p>@<v> dist.integrity` : 29 « OK ».
8. `node_modules/.package-lock.json` de `wt-q23` comparé au fichier de verrouillage de `c9984bf` : 0 écart (version et empreinte).
9. `npm audit --package-lock-only --json` dans deux copies (`package.json` + `package-lock.json` de chaque commit) : `b5a2d5a` et `c9984bf` identiques, 10 alertes (8 « moderate », 2 « high », 0 « critical ») : `@electron/get`, `app-builder-lib`, `dmg-builder`, `electron-builder`, `electron-builder-squirrel-windows`, `global-agent`, `roarr`, `sprintf-js`, `http-cache-semantics` (par `cacheable-request`), `source-map-js` (par `postcss`). Aucune alerte nouvelle.
10. Sonde `sondes/spdx.mjs` (copie textuelle de `PERMISSIVE` et `permissive()` du script) sur 26 expressions : 2 écarts sur `c9984bf` (`(MIT OR Apache-2.0) AND GPL-3.0` → accepté ; `GPL-3.0 AND (MIT OR ISC)` → accepté) ; 7 écarts sur `b5a2d5a`.
11. Arbre témoin `sondes/fake-tree` + `node scripts/check-licenses.mjs` : sortie 0 alors qu'une dépendance facultative GPL, un pair GPL et une dépendance GPL sous une seconde copie de même version (`b/node_modules/a@1.0.0` → `c@1.0.1`) sont présents ; aucun n'apparaît dans la liste des composants distribués.
12. `npx vitest run tests/unit/check-boundaries.test.ts` : 1 fichier, 33 essais réussis. `node scripts/check-boundaries.mjs` sur l'arbre réel : « conformes », sortie 0.
13. Sonde `sondes/bypass.mjs` (22 arbres témoins passés au script de `c9984bf`) : 15 résultats attendus, 7 contournements (détail au point 3).
14. Simulation `path.win32` (`relative(...).split(sep).join('/')`) : `renderer/components/icons.tsx`, `backend/modules/connectors/mail-wire.ts`, `core/a.ts` : forme attendue.
15. Fichier `.mts` témoin : `tsc --listFilesOnly` (include `src/core`) le liste ; esbuild le regroupe (`./evil.mjs` → `evil.mts`, avec `node-diff3`) ; `check-boundaries.mjs` ne le lit pas.
16. Sonde `sondes/bundle.mjs` (esbuild de `node_modules`, `bundle`, `platform: 'node'`, `format: 'cjs'`, `target: 'node22'`, `external: ['electron']`, sans carte de source) : `entry.js` 2 272 961 octets, 0 avertissement ; paquets regroupés : imapflow, nodemailer, node-diff3, mailsplit, libbase64, libmime, libqp, encoding-japanese, iconv-lite, safer-buffer, pino, `@pinojs/redact`, atomic-sleep, on-exit-leak-free, pino-std-serializers, quick-format-unescaped, safe-stable-stringify, sonic-boom, thread-stream, socks, ip-address, smart-buffer (tous dans la fermeture contrôlée).
17. Chargement du paquet regroupé (Node 22.22.2) : `new ImapFlow({ …, logger: false })` → `ImapFlow`, `usable: false` ; `nodemailer.createTransport({ host, port, secure, auth })` → `sendMail` est une fonction ; `createTransport({ streamTransport: true, buffer: true })` + `sendMail` (sujet accentué, pièce jointe) → `Subject: =?UTF-8?Q?=C3=89ch=C3=A9ance_=E2=9C=93?=`, `multipart/mixed` ; `diff3Merge` → `[{"ok":["a","B","c"]}]`. Sans `logger`, imapflow écrit une ligne JSON pino sur la sortie standard (`hostname`, `pid`, `cid`). Aucune erreur.
18. Paquet regroupé avec `pino.transport({ target: 'pino/file' })` : `MODULE_NOT_FOUND … out/lib/worker.js`, puis `Error: _flushSync took too long (10s)` à la sortie du processus.
19. lucide-react, esbuild (ESM, navigateur, minifié, `react` externe) : `import { Calendar, Clock }` → 4 540 octets ; `import { icons }` → 718 492 octets. Vite 8 (mode bibliothèque, minifié) : `import { Calendar, Clock }` → 5 302 octets, 0 commentaire `@license`, aucune mention Feather ; avertissements `MODULE_LEVEL_DIRECTIVE` (« use client ») sur `context.mjs` et `Icon.mjs` (sonde sans `@vitejs/plugin-react`).
20. `tsc` 7.0.2 sur une sonde (`tsconfig.base.json` du projet) important les quatre bibliothèques (`ImapFlow`, `nodemailer`, `Transporter`, `SMTPTransport`, `diff3Merge`, `LucideIcon`, JSX) : sortie 0. `--traceResolution` : `nodemailer` est résolu vers `nodemailer/dist/esm/nodemailer.d.ts@10.0.15` (types publiés par nodemailer, 76 fichiers `.d.ts`), pas vers `@types/nodemailer`.
21. `npm view <p> time` : lucide-react 1.52.0 2026-10-04T08:17Z, imapflow 2.2.6 2026-10-06T10:50Z, nodemailer 10.0.15 2026-10-05T10:10Z, node-diff3 3.2.1 2026-06-03T21:18Z (chacune est la dernière publiée). `npm view imapflow@2.2.5 dependencies` : mêmes dépendances que 2.2.6 ; CHANGELOG 2.2.6 : durcissement de l'analyse des réponses (fuzzing).
22. `node-diff3/dist/diff3.mjs` : 0 occurrence de `process.`, `window.`, `document.`, `require(`, `Buffer` (compatible avec le noyau pur).
23. Mutations : voir la section « Mutations ».

### Points de la mission

### 1. Licences [V]

- Aucune GPL, AGPL, LGPL, MPL, EPL ni licence inconnue dans la fermeture de production des quatre paquets (29 composants hors electron/React/zod). Licences lues dans `package.json` et dans les fichiers de licence.
- `@zone-eu/mailsplit` : la branche MIT est réellement offerte (expression `(MIT OR EUPL-1.1+)`, fichier `LICENSE.MIT` complet, README « Dual licensed under MIT or EUPLv1.1+ »). Utilisation sous MIT : conforme à la règle de Q-23.
- lucide-react : le fichier `LICENSE` contient bien ISC + la liste Feather + MIT. Conforme à `docs/DEPENDENCIES.md`.
- imapflow : `package.json` dit MIT ; le fichier `LICENSE.txt` est un MIT sans clause d'attribution. Aucun risque ; le traiter comme MIT (le plus exigeant) est correct.
- Facultatives et pairs : aucune dépendance facultative ; seul pair = `react` (déjà contrôlé). Rien n'est embarqué sans contrôle dans l'arbre actuel. Mais le script ne les suivrait pas à l'avenir (Q23-2).
- Placement en `devDependencies` : cohérent avec `electron-builder.yml` (`files` : `dist/**`, `package.json`) ; aucun `node_modules` distribué.
- Les avis de licence (MIT, ISC) ne sont pas reproduits dans le produit distribué (Q23-4, antérieur au commit).

### 2. `scripts/check-licenses.mjs`

- Résolution : conforme à Node pour l'arbre actuel (dossier `node_modules` le plus proche puis les parents) [V]. Chaque `nom@version` une seule fois [V]. Seules les dépendances d'`electron` sont exclues [V].
- Logique `OR` / `AND` : juste pour les expressions sans parenthèses et pour `(A OR B)` ; **fausse** pour `(A OR B) AND C` et `C AND (A OR B)`, car les parenthèses sont retirées avant le découpage (Q23-1).
- Échappements possibles, démontrés sur arbre témoin : dépendance facultative, pair, sous-arbre d'une seconde copie de même version (Q23-2). Et tout paquet importé hors des listes de `check-boundaries.mjs` par une forme que ce script ne voit pas (Q23-3) : `SHIPPED` est une liste tenue à la main, sans lien vérifié avec ce qui est réellement regroupé.
- Aucun essai automatique ne protège la nouvelle logique (Q23-6).

### 3. `scripts/check-boundaries.mjs`

- Portées justes [V] : `lucide-react` seulement dans `renderer/components/icons.tsx` (`icons.ts`, `Icons.tsx`, sous-dossier refusés) ; `node-diff3` dans `core/` ou `backend/` (refusé dans `main`, `preload`, `renderer`) ; `imapflow`, `nodemailer` dans `backend/modules/connectors/` (refusé dans `connectors-x/`, autre module, noyau). Sous-chemins (`lucide-react/dynamic`, `imapflow/dist/...`) refusés. `import('x')`, `require('x')`, `export … from`, `export * from`, import sur plusieurs lignes, `import type` : attrapés. Chemin Windows : normalisé (`split(sep).join('/')`).
- **Contournements simples** (7 sur 22 cas, tous dus à l'analyse par expression régulière antérieure au commit) : `import ('x')` avec espace ; ``import(`x`)`` ; `require ('x')` ; import statique après une instruction sur la même ligne ; fichier `.mts` ou `.js` sous `src/` (non parcouru ; `.mts` contrôlé par `tsc` et regroupé par esbuild) ; chaîne contenant `/*` qui masque la suite (Q23-3).
- La règle 5 de Q-22 (import nominatif) n'est pas imposée : `import * as L` et `import { icons }` sont acceptés dans `icons.tsx` (Q23-9).
- Essais ajoutés : 10 cas, tous réussis ; ils attrapent ce qu'ils visent (2 mutations détectées). Manques : `nodemailer` dans un autre module du backend, formes `import()` / `require` / `export … from` sur les bibliothèques à portée (Q23-6).

### 4. Assemblage [V]

- imapflow (avec pino, thread-stream), nodemailer et node-diff3 regroupés comme `scripts/build.mjs` : 0 avertissement, chargement sans erreur, client IMAP construit (`logger: false`), transport SMTP construit, message composé hors réseau, fusion diff3 juste. Taille : environ 2,27 Mo sans carte de source (DEPENDENCIES.md dit « environ 2,2 Mo » : cohérent).
- Risque connu de pino regroupé : **réel** pour les transports (fil d'exécution séparé : fichier `lib/worker.js` introuvable, puis blocage de 10 s à la sortie). **Sans objet pour l'usage prévu** : imapflow ne crée pino que si `logger` est absent, et sans transport (`pino({ level: 'info' })` vers la sortie standard) ; avec `logger: false`, pino n'est jamais instancié. Condition à transmettre à M (Q23-7).

### 5. Fichier de verrouillage [V]

- 29 entrées nouvelles, toutes sur `registry.npmjs.org`, empreinte `sha512` identique au registre. Aucune entrée retirée. Seule autre modification : la racine (`devDependencies`, les 5 ajouts). Aucun script d'installation.
- `npm audit` : 10 alertes avant et après, mêmes paquets. Aucune alerte nouvelle.

### 6. Documents

- `ARCHITECTURE.md` (tableau des couches) et registre CH-13 : conformes au code. Le fichier `icons.tsx` relève bien de U par CH-48 (`src/renderer/components/**`).
- REP Q-23 : conforme (versions, licences, mailsplit sous MIT). La phrase sur dhtmlx-gantt « déjà corrigée » est exacte (`97a9c80`).
- `DEPENDENCIES.md` : versions, licences, « + 24 dépendances », dates de publication, `npm audit`, assemblage et taille : vérifiés exacts. Réputation : marquée [H], correct.
- Affirmations inexactes ou trop larges présentées comme vérifiées :
  - « `@types/nodemailer` … ajouté pour nodemailer, qui n'en publie pas » : faux, nodemailer 10.0.15 publie ses types et TypeScript les utilise (Q23-5).
  - « contrôle désormais toute la fermeture des dépendances » et « une expression `A AND B` n'est plus acceptée que si toutes ses parties sont permissives » : vrai pour l'arbre actuel et les expressions plates, pas en général (Q23-1, Q23-2).
  - « lucide-react : seules les icônes importées entrent dans le paquet » : vérifié ici pour un import nominatif (esbuild et Vite) ; faux si `icons` ou `import *` est employé, ce que rien n'empêche (Q23-9).

### Nouveaux constats

| Id | Gravité | Constat | Proposition |
|---|---|---|---|
| Q23-1 | réserve | `check-licenses.mjs` retire les parenthèses avant de découper : `(MIT OR Apache-2.0) AND GPL-3.0` et `GPL-3.0 AND (MIT OR ISC)` sont acceptées [V]. Aucun composant actuel n'a une telle expression [V]. | [P] Refuser (KO, à examiner à la main) toute expression qui mêle parenthèses et `AND`, ou petit analyseur avec précédence ; ajouter les cas de la sonde 10 en essai. |
| Q23-2 | réserve | La fermeture ne suit ni `optionalDependencies` ni `peerDependencies`, et ne parcourt pas le sous-arbre d'une seconde copie de même `nom@version` : 3 paquets GPL non signalés sur arbre témoin, sortie 0 [V]. Aucun cas dans l'arbre actuel [V]. | [P] Suivre aussi les facultatives et les pairs installés ; dédoublonner par chemin réel, pas par version. |
| Q23-3 | réserve | Portées de `check-boundaries.mjs` contournables simplement (antérieur au commit, mais les portées Q-23 en dépendent) : `import ('x')`, ``import(`x`)``, `require ('x')`, import après une instruction sur la même ligne, fichiers `.mts`/`.js` non parcourus, chaîne contenant `/*` [V]. Un tel import échapperait aussi à `check-licenses.mjs`, dont `SHIPPED` est tenue à la main. | [P] Filet après regroupement : lire le `metafile` d'esbuild (et la liste des modules de Vite) et exiger que chaque paquet de `node_modules` regroupé soit dans la fermeture de `SHIPPED` et permis pour ce paquet de sortie. À défaut : parcourir `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs` et tolérer espaces et gabarits dans l'expression. |
| Q23-4 | réserve | Avis de licence non distribués (antérieur au commit, élargi par Q-23) : MIT et ISC exigent de reproduire l'avis de copyright ; le regroupement retire les commentaires (Vite : 0 `@license`) et aucun fichier d'avis tiers n'est produit ni empaqueté (aucun mécanisme dans `scripts/`, `electron-builder.yml`, `DEPENDENCIES.md`) [V]. Concerne React, zod, et désormais lucide-react (ISC + Feather MIT), node-diff3 (MIT) et les 24 dépendances d'imapflow (MIT ou ISC ; mailsplit sous MIT). | [P] Générer un fichier d'avis tiers depuis la fermeture de `SHIPPED` (textes de licence) et l'empaqueter, avant le prochain installateur qui contiendra ces bibliothèques. Décision de la coordination. |
| Q23-5 | mineur | `@types/nodemailer` 8.0.2 est inutile : nodemailer 10.0.15 publie ses types, que TypeScript résout en priorité [V] ; ces types DefinitelyTyped visent l'API 8.x. `DEPENDENCIES.md` affirme le contraire. | [P] Retirer `@types/nodemailer` (CH-13) et corriger la ligne de `DEPENDENCIES.md`. |
| Q23-6 | mineur | Essais incomplets : aucun essai de `check-licenses.mjs` (fermeture, `AND`/`OR`) ; dans `check-boundaries.test.ts`, pas de cas `nodemailer` dans un autre module du backend ni de formes `import()`, `require`, `export … from` sur les bibliothèques à portée ; aucun essai ne vérifie que chaque dépendance externe permise par les frontières figure dans `SHIPPED`. | [P] Ajouter ces cas (arbre témoin, comme pour les frontières). |
| Q23-7 | information | Transports pino cassés une fois regroupés (`MODULE_NOT_FOUND …/lib/worker.js`, blocage de 10 s à la sortie) [V]. Sans objet si imapflow reçoit `logger: false` [V]. Sans `logger`, imapflow écrit du JSON sur la sortie standard (nom d'hôte, identifiant de connexion) [V]. | [P] Consigne pour M : toujours `logger: false` ou un journal du projet ; jamais `pino.transport`. |
| Q23-8 | information | imapflow 2.2.6 a été publié environ 3 h avant le pré-câblage (2026-10-06T10:50Z) ; correctifs de durcissement, mêmes dépendances que 2.2.5, aucun script d'installation, empreintes vérifiées [V]. Peu de recul sur cette version. | Aucune action ; versions fixées, toute montée repasse par la revue. |
| Q23-9 | information | Règle 5 de Q-22 (import nominatif) non imposée : `import * as L` et `import { icons }` acceptés dans `icons.tsx` ; `icons` fait passer le code des icônes de 4,5 Ko à 718 Ko (esbuild) [V]. Vite signale `MODULE_LEVEL_DIRECTIVE` (« use client ») pour lucide-react ; sans effet hors rendu serveur [H : `@vitejs/plugin-react` pourrait le masquer, non essayé]. | [P] Point de relecture chez U ; éventuellement refuser `import *` et `icons` pour `lucide-react` dans le script. |

### Mutations

Faites dans le worktree jetable, une à la fois, restaurées depuis une copie (`git status --short` vide et `git diff --quiet` après restauration).

1. Portée de `lucide-react` : `allows: (f) => f === 'renderer/components/icons.tsx'` → `allows: (f) => true`. `npx vitest run tests/unit/check-boundaries.test.ts` : 1 échec / 33 (« lucide-react dans un autre fichier de l'interface : refusé »). Détectée.
2. Portée de `imapflow|nodemailer` : `startsWith('backend/modules/connectors/')` → `startsWith('backend/')`. Même commande : 1 échec / 33 (« imapflow hors des connecteurs : refusé »). Détectée. Remarque : aucun cas `nodemailer` ne vise ce même élargissement (Q23-6).

### Verdict : levée sous réserves

Les quatre bibliothèques et leur fermeture sont sous licence permissive, sans copyleft ; mailsplit est utilisable sous MIT ; le fichier de verrouillage est propre ; `npm audit` est inchangé ; l'assemblage fonctionne. Aucun constat bloquant. Réserves : Q23-1, Q23-2 et Q23-3 (contrôles automatiques plus étroits que ce que les documents annoncent ; aucun effet sur l'arbre actuel) ; Q23-4 (avis de licence à distribuer avant le prochain installateur). Mineurs : Q23-5, Q23-6. Je n'ai pas lancé `npm run verify` (hors de ma mission) : la condition « `npm run verify` vert » de la REP Q-23 reste à la charge de la coordination.

### Suites données par la coordination

Corrections de la coordination dans `8543be8` (branche `coord-q23`), vérifiées par un second relecteur (rapport B ci-dessous) :
- **Q23-1** : `scripts/licences-lib.mjs` : analyseur SPDX avec parenthèses (`AND` avant `OR`, `WITH` et forme inconnue non permissifs) ; essais `tests/unit/licences-lib.test.ts`.
- **Q23-2** : fermeture par copie installée (chemin réel), dépendances facultatives et pairs installées suivies (types `@types/…` exclus) ; essai sur arbre témoin.
- **Q23-3** : contrôle **après regroupement** dans `scripts/build.mjs` (métadonnées d'esbuild et graphe de Vite) : tout paquet regroupé doit appartenir à la fermeture des composants distribués, sous licence permissive, et respecter sa portée (`scripts/dependency-scopes.mjs`, règle unique partagée avec `check-boundaries.mjs`), quelle que soit la forme d'import ; trois sondes de la coordination (import dynamique par gabarit hors portée, paquet non distribué, icônes hors de `icons.tsx`) font échouer la construction. Dans l'analyse des sources : espaces, import après une instruction, extensions `.mts` à `.cjs` ; les gabarits restent au contrôle après regroupement (le texte des messages en contient).
- **Q23-4** : `dist/THIRD_PARTY_NOTICES.txt` écrit à chaque construction (texte de licence de chaque paquet regroupé, branche MIT d'une double licence), empaqueté par `files: dist/**/*`.
- **Q23-5** : `@types/nodemailer` retiré ; `DEPENDENCIES.md` corrigé.
- **Q23-6** : essais ajoutés (SPDX, fermeture, avis, cohérence `SHIPPED` et portées, formes d'import).
- **Q23-7** : consigne `logger: false` dans `DEPENDENCIES.md` et dans la livraison à M.
- **Q23-8** : noté ; versions fixées.
- **Q23-9** : `lucide-react` s'importe par noms d'icônes seulement (`icons`, `*`, import par défaut, `Icon` et import dynamique refusés), essais ajoutés.

### Pré-câblage Q-23 — vérification de levée des constats Q23-1 à Q23-9

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond.
- Date : 2026-10-06, environ 14:19Z à 14:30Z.
- Commit relu : `8543be8` (branche locale `coord-q23`), parent `c9984bf`. Relecture de référence : `$SP/gen/q23/rev-A.md`.
- Têtes à la fin : dépôt principal `b5a2d5a` (branche `claude/cool-curie-c6snmd`, 0 ligne à `git status --short`) ; `coord-q23` = `8543be8`.
- Cadre : worktree jetable `$SP/rvq23b` (détaché sur `8543be8`, `node_modules` lié à `$SP/wt-q23/node_modules`), retiré à la fin (`worktree remove --force` ; lien et `dist/` supprimés avant ; `wt-q23/node_modules` intact). Sondes sous `$SP/gen/q23b/sondes/`. Aucun commit, push, checkout, fetch ni `npm install`. Pas de `npm run verify` ni d'e2e. `$SP/rvma48` non touché.
- Légende : [V] vérifié ici par une commande ; [H] hypothèse ; [P] proposition.

### Commandes et résultats exacts

1. `git show --stat 8543be8` : 12 fichiers, 396 insertions, 85 suppressions. Nouveaux : `scripts/licences-lib.mjs`, `scripts/dependency-scopes.mjs`, `tests/unit/licences-lib.test.ts`.
2. `node scripts/build.mjs` (arbre réel) : sortie 0, environ 3 s. « Build terminé : dist/ (4 paquets regroupés, avis dans dist/THIRD_PARTY_NOTICES.txt) ». Fichier de 4 848 octets : react, react-dom, scheduler, zod, chacun avec son texte MIT complet.
3. `node scripts/check-boundaries.mjs` (arbre réel) : « conformes », sortie 0.
4. `node scripts/check-licenses.mjs` : sortie 0, 33 lignes « OK », identiques à la première relecture (dont `@zone-eu/mailsplit@5.4.20 (MIT OR EUPL-1.1+)`).
5. `npx vitest run tests/unit/check-boundaries.test.ts tests/unit/licences-lib.test.ts` : 2 fichiers, 62 essais réussis (44 + 18).
6. `npx tsc -p tsconfig.node.json` : sortie 0 ; `npx tsc -p tsconfig.web.json` : sortie 0.
7. Sonde `sondes/spdx2.mjs` (`isPermissive` de `scripts/licences-lib.mjs`) : les 26 expressions de la première relecture et 16 de plus, 42 cas, 0 écart. Deux choix de sens, sans risque : `MIT or GPL-3.0` accepté (opérateur en minuscules, admis par SPDX) ; `MIT+` accepté.
8. Sonde `sondes/faketree.mjs` (les 9 composants de `SHIPPED` en MIT, avec `scripts/check-licenses.mjs` et `licences-lib.mjs` copiés) :
   - variante GPL : sortie 1 ; KO `optgpl@1.0.0 (par react)` (facultative), KO `pairgpl@1.0.0 (par lucide-react)` (pair), KO `c@1.0.1 (par imapflow)` (sous une seconde copie de `a@1.0.0`) ;
   - pair `@types/react` GPL ignoré (choix documenté : types seuls) ; dépendance GPL d'`electron` ignorée (choix documenté) ;
   - variante propre : sortie 0.
9. Sonde `sondes/bypass2.mjs` (22 cas de la première relecture et 15 de plus, contre le script de `8543be8`) :
   - 5 des 7 contournements sont désormais refusés : `import ('x')`, `require ('x')`, import après une instruction, `.mts`, `.js` ;
   - nouvelles extensions : `.cjs` et `.jsx` refusés ;
   - restent non vus par l'analyse des sources, par choix écrit dans le script : gabarit (``import(`x`)``, ``require(`x`)``) et chaîne contenant `/*` ;
   - `import *`, `{ icons }`, `{ icons as I }`, import par défaut, défaut avec noms, `require` dans `icons.tsx` : refusés ; import nommé (guillemets doubles, plusieurs lignes, `import type`) : accepté ;
   - 2 résultats inattendus : `export { Calendar } from 'lucide-react'` dans `icons.tsx` est refusé (Q23B-4) ; le texte `'Exemple ; import a from "b"'` est lu comme un import (Q23B-5).
10. Ancien script (`c9984bf`) et nouveau (`8543be8`) passés sur `src/` et `docs/guide` de chaque branche (`git archive`) : 26 branches locales et 12 branches distantes déjà présentes (sans fetch). 0 écart pour les deux scripts. Aucun faux positif nouveau.
11. Sonde de construction P1 (ajout à `src/main/main.ts` de ``import(`imapflow`)`` et ``require(`iconv-lite`)`` ; ajout à `src/renderer/main.tsx` de `const __s = '/*'; import { Calendar } from 'lucide-react'; … '*/'`) :
    - `check-boundaries` : « conformes », sortie 0 (non vu, comme attendu) ;
    - `node scripts/build.mjs` : sortie 1, « Contrôle après regroupement : 2 écart(s) » : `src/main/main.ts : « imapflow » n'est permis que dans backend/modules/connectors/` et `src/renderer/main.tsx : « lucide-react » n'est permis que dans renderer/components/icons.tsx` ; `dist/` supprimé ;
    - `iconv-lite` n'est pas signalé, alors que le metafile d'esbuild (sonde `meta-main.mjs`, mêmes options) montre `iconv-lite ← src/main/main.ts` (Q23B-2).
12. Sonde de construction P2 (``require(`semver`)`` dans `src/main/main.ts` ; `import { nanoid } from 'nanoid'` dans `src/renderer/main.tsx`) : `node scripts/build.mjs` sortie 1, 2 écarts « paquet regroupé hors des composants distribués » : `semver` (esbuild) et `nanoid` (Vite) ; `dist/` supprimé. Fichiers restaurés depuis une copie après P1 et après P2 (`git status --short` vide, `git diff --quiet`). Nouvelle construction propre : sortie 0.
13. Sonde `sondes/notices-all.mjs` (`noticesText` sur toute la fermeture hors electron, comme si tout était regroupé) :
    - 32 entrées, 32 blocs ; chaque bloc a un fichier de licence, un copyright et un texte permissif ;
    - `@zone-eu/mailsplit` : `LICENSE.MIT` seul (« Copyright (c) 2011-2019, 2024 Andris Reinman and Zone Media OÜ ») ; aucun texte EUPL (« European Union Public » absent) ;
    - `lucide-react` : ISC, liste Feather et MIT de « Cole Bemis ».
14. `electron-builder.yml` : `files: dist/**/*`, `!dist/**/*.map`, `package.json`, `asar: true`, sans `extraResources`. `scripts/check-package.mjs` admet `dist/` à la racine d'`app.asar`. `dist-win.mjs` et `dist-linux.mjs` lancent `scripts/build.mjs`. Je n'ai pas lancé d'empaquetage.
15. Paquets regroupés par `scripts/build-point.mjs`, lus dans les cartes de source : `dist/point/point.js` = zod ; `point-admin.js` = aucun ; `dist/main/main.js` = zod (Q23B-1).
16. `package-lock.json` : seuls retraits, la ligne racine et l'entrée `node_modules/@types/nodemailer`. Fichier de verrouillage comparé à `node_modules/.package-lock.json` : 0 écart (version et empreinte), hors 67 paquets facultatifs de plateforme non installés. `@types/nodemailer` absent de `node_modules`.
17. Mutations (une à la fois, restaurées depuis une copie) :
    - M1 : facultatives non suivies dans `shippedClosure` → 1 échec sur 62. Détectée.
    - M2 : dédoublonnage par `nom@version` au lieu du chemin réel → 1 échec sur 62. Détectée.
    - M3 : ligne du contrôle de portée retirée de `build.mjs` → `npx vitest run tests/unit tests/integration/point-package.test.ts` : 145 fichiers, 1 573 essais réussis, 5 ignorés. Non détectée (Q23B-3).
18. `git grep` : CH-13 du registre dit encore « portées d'import dans `scripts/check-boundaries.mjs` » (Q23B-6).

### Levée des constats

| Constat | État (levé / partiellement / non levé) | Preuve |
|---|---|---|
| Q23-1 (SPDX avec parenthèses) | levé | Analyseur avec précédence (`AND` avant `OR`), parenthèses, `WITH` refusé, forme invalide refusée. 42 cas, 0 écart (point 7). 13 cas en essai. |
| Q23-2 (facultatives, pairs, seconde copie) | levé | Fermeture par chemin réel, avec facultatives et pairs installés. Arbre témoin : 3 KO, sortie 1 ; variante propre : sortie 0 (point 8). Essai unitaire équivalent. Mutations M1 et M2 détectées. |
| Q23-3 (contournements des portées, `SHIPPED` tenu à la main) | levé | Sources : 5 des 7 contournements fermés (point 9). Gabarit et `/*` font échouer la construction, par esbuild et par Vite (P1). Paquet hors fermeture : échec (P2). Aucun faux positif sur 38 branches (point 10). Restent hors du contrôle : `dist/point` (Q23B-1) et les paquets sans portée importés sous forme cachée (Q23B-2). |
| Q23-4 (avis de licence non distribués) | levé | `dist/THIRD_PARTY_NOTICES.txt` écrit à chaque construction (4 blocs aujourd'hui). Sur toute la fermeture : 32 blocs justes, mailsplit en MIT seul, lucide avec ISC, Feather et MIT (point 13). Empaqueté dans `app.asar` par `dist/**/*` selon la configuration, sans essai d'empaquetage (point 14). Manque l'apport de `dist/point` (Q23B-1 ; sans effet aujourd'hui). |
| Q23-5 (`@types/nodemailer` inutile) | levé | Retiré de `package.json`, du fichier de verrouillage et de `node_modules` (point 16). `tsc` node et web : sortie 0. `DEPENDENCIES.md` et CH-13 corrigés. |
| Q23-6 (essais incomplets) | levé | 11 essais de frontières : `nodemailer` dans un autre module, `import (`, `require (`, `.mts`, `.js`, icônes. 18 essais de `licences-lib` : SPDX, fermeture, absente, chemins, avis, cohérence `SHIPPED`. Mutations M1 et M2 détectées. Le nouveau contrôle de `build.mjs` n'a aucun essai (Q23B-3, nouveau code). |
| Q23-9 (import nominatif des icônes) | levé | `import *`, `icons`, import par défaut, dynamique, `require` et `Icon` sont refusés dans `icons.tsx` ; l'import nommé est accepté (point 9, 6 essais). Résidus : réexportation refusée (Q23B-4) ; règle absente du contrôle après regroupement (Q23B-2). |

Q23-7 et Q23-8 (information) : la consigne `logger: false` pour imapflow (jamais de transport pino) figure désormais dans `DEPENDENCIES.md`. Rien d'autre à vérifier.

### Nouveaux constats

| Id | Gravité | Constat | Proposition |
|---|---|---|---|
| Q23B-1 | réserve | `scripts/build-point.mjs` regroupe `dist/point/point.js` et `point-admin.js` par esbuild sans metafile. Ces fichiers échappent au contrôle après regroupement et aux avis tiers, alors qu'ils sont empaquetés par `dist/**/*`. `DEPENDENCIES.md` dit pourtant « tout paquet de `node_modules` réellement regroupé (esbuild et Vite) ». Aujourd'hui `point.js` ne regroupe que zod, déjà couvert par `main.js` [V]. Effet si du code propre au point importait un paquet sous une forme cachée. | [P] Appliquer `seen()` (fermeture, licence, portée) au metafile de `build-point.mjs` et fusionner ses paquets dans les avis. Sinon, restreindre la phrase de `DEPENDENCIES.md`. Responsable de `build-point.mjs` à confirmer au registre (en-tête : chantier O). |
| Q23B-2 | mineur | Le contrôle après regroupement n'impose la portée qu'aux 4 bibliothèques de `dependency-scopes.mjs`. Les autres paquets de la fermeture (24 dépendances d'imapflow, React, zod) passent les deux contrôles s'ils sont importés sous une forme cachée hors de leur couche : ``require(`iconv-lite`)`` dans `src/main/main.ts` est regroupé sans erreur [V]. La règle « noms d'icônes seulement » ne s'applique pas après regroupement (lecture du code). Aucun effet sur les licences : paquets permissifs, avis écrits. | [P] Dans `seen()`, pour un importeur de `src/`, exiger que le paquet soit permis à sa couche (table `EXTERNAL` partagée avec `check-boundaries.mjs`) ou soit une bibliothèque à portée permise. |
| Q23B-3 | mineur | Aucun essai automatique ne protège le contrôle après regroupement de `build.mjs` (`seen`, `checkMetafile`, extension Vite, avis écrits seulement si tout est conforme). Mutation M3 non détectée par 1 573 essais [V]. Il n'est prouvé que par les sondes P1 et P2. | [P] Sortir `seen`/`checkMetafile` dans un module et les essayer sur un metafile témoin, ou ajouter un essai d'intégration qui construit une petite entrée avec un import caché et attend l'échec. |
| Q23B-4 | mineur | `export { Calendar } from 'lucide-react'` dans `icons.tsx` est refusé avec le message « s'importe par noms d'icônes seulement » [V]. C'est pourtant la forme naturelle d'un fichier qui déclare les icônes, et elle reste nommée. Le message trompe ; U pourrait buter dessus. | [P] Accepter `export { Noms } from 'lucide-react'` sous la même règle de noms, ou écrire la forme attendue dans `dependency-scopes.mjs` et dans le message. |
| Q23B-5 | information | Le préfixe `[;{}]` ajouté à `IMPORT_RE` fait lire comme import un texte du type `'… ; import a from "b"'` [V sur arbre témoin]. Aucun cas sur les 38 branches [V]. | Aucune action ; à garder en tête si un texte d'aide ou d'extension contient du code. |
| Q23B-6 | mineur | CH-13 du registre situe encore les portées « dans `scripts/check-boundaries.mjs` » ; la règle unique est désormais dans `scripts/dependency-scopes.mjs`. | [P] Corriger CH-13 (COORD). |
| Q23B-7 | information | Les avis sont dans `app.asar` (`dist/THIRD_PARTY_NOTICES.txt`), pas en fichier visible à côté de l'exécutable. [H] Cela suffit au texte MIT et ISC (avis joint à la copie). Les fichiers `NOTICE` d'Apache-2.0 ne sont pas recueillis : aucun composant distribué n'est Apache-2.0 aujourd'hui. La présence de `LICENSE.electron.txt` et `LICENSES.chromium.html` à côté de l'exécutable n'est pas vérifiée (pas d'empaquetage) [H]. | [P] Décision de la coordination : copie visible (`extraResources`) ou page « À propos ». Recueillir `NOTICE*` si un composant Apache-2.0 entre. |

### Verdict : levée sous réserves

Q23-1 à Q23-6 et Q23-9 sont levés, preuves exécutées à l'appui. Les deux sondes de construction échouent comme il faut, par esbuild et par Vite. L'arbre réel et les 38 branches passent sans faux positif. Essais, `tsc` et construction propre : verts. Aucun constat bloquant.

Réserve : Q23B-1 (`dist/point` hors du contrôle après regroupement et des avis ; sans effet aujourd'hui). Mineurs : Q23B-2, Q23B-3, Q23B-4, Q23B-6.

Je n'ai lancé ni `npm run verify` ni l'e2e ni l'empaquetage (hors mission). Ils restent à la charge de la coordination.

### Suites données par la coordination au rapport B

Corrections dans `ffe5435` (branche `coord-q23`), intégrées avec le reste (fusion `3aafef0`) :
- **Q23B-1** : les deux entrées du point (`src/backend/point-admin/launcher.ts`, `cli.ts`) sont analysées par le contrôle après regroupement avec les options de `scripts/build-point.mjs` (fichier du chantier O, non modifié), sans écriture ; leurs paquets entrent dans l'avis de licence ; phrase de `DEPENDENCIES.md` précisée.
- **Q23B-2** : après regroupement, un import direct depuis `src/` doit aussi être permis à la couche de l'importateur (règles par couche déplacées dans `scripts/dependency-scopes.mjs`, partagées avec `check-boundaries.mjs`) ; sonde de la coordination : ``require(`iconv-lite`)`` dans `src/main/main.ts` fait échouer la construction.
- **Q23B-3** : contrôle extrait dans `scripts/bundle-net.mjs`, essai `tests/unit/bundle-net.test.ts` ; deux mutations (portée et couche retirées) détectées.
- **Q23B-4** : `export { … } from 'lucide-react'` permis dans `icons.tsx` (noms d'icônes seulement), essais ajoutés.
- **Q23B-5** : noté (aucun cas).
- **Q23B-6** : ligne CH-13 du registre à jour.
- **Q23B-7** : fichiers `NOTICE` repris dans l'avis ; l'avis reste dans `app.asar` (lisible par l'application ; une entrée « Aide › À propos » qui l'affiche est une suite possible, non demandée).
