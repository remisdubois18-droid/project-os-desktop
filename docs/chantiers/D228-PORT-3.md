# D228-PORT-3 — balayage de portabilité Windows des essais, part 3 sur 8 (D-228)

Branche `claude/d228-port-3`, tête `claude/scr-integration` (c30e604). Rien n'est prouvé sous Windows : aucun poste Windows ici ; chaque constat est une lecture du code, marquée **[certain]**, **[probable]**, **[hypothèse]**.

## Fichiers attribués

251 fichiers d'essai, calculés par la commande du lot (compte vérifié : 251) : 230 sous `tests/integration/` (de `sm34-retour-arriere` à `ui-preferences`…`workspace.test.ts`), 3 sous `tests/unit-web/` (`a1-accueil-replie`, `a1-aide-fonctions`, `a1-comparer-libelle`), 18 sous `tests/qualite/`.

Modifié : `tests/integration/t12-sans-methode-cachee.test.ts`. Créé : cette fiche.

**`tests/qualite/` (18 fichiers).** `vitest.config.mts` → `INCLUDE` de `tests/helpers/config-essais.mts` = `tests/unit`, `tests/unit-web`, `tests/integration` : ils ne sont **pas** des essais Vitest. Ce sont des `*.spec.ts` Playwright (`tests/qualite/playwright.config.ts`) ; aucune étape de `.github/workflows/recette-windows.yml` ni aucun script de `package.json` ne les cite (recherche faite) : ils **ne tournent pas** dans la recette Windows, seulement à la main (Playwright, config propre ; ceux qui exigent un coffre se lancent par `sh tests/qualite/avec-trousseau.sh` sous Linux, le coffre DPAPI suffit sous Windows d'après leurs en-têtes). Relevés : `demarrage-manque.spec.ts` saute hors Linux (`/proc`, ligne 43) ; `arret-processus.spec.ts` a déjà sa branche Windows (ligne 60). Pas de défaut vu.

## Constats

Méthode : recherche par motifs sur les 251 fichiers (`/tmp`, `/proc`, `/dev/`, `sh`, `bash`, `chmod`, `0o`, `mode &`, `getuid`, `kill`/signaux, `symlink`, `ino`, `realpath`, `tmpdir`, `file://`, `process.platform`, `\r\n`, `.pathname`, `import.meta.url`, `split('/')`, noms réservés, EBUSY/EPERM, `spawn`/`execFile`), puis lecture des fichiers touchés. Autocrlf : le flux fixe `core.autocrlf false` (`recette-windows.yml` lignes 102 et 285) et `.gitattributes` fixe `eol=lf` pour les corpus : pas de CRLF dans les sources lues par les essais.

1. **[certain] `t12-sans-methode-cachee.test.ts:14`** — `new URL('../../', import.meta.url).pathname` rend sous Windows `/D:/a/…/` ; `join(ROOT, rel)` (`path.win32.join`) en fait `\D:\a\…\…` : `readFileSync`/`readdirSync` échouent (ENOENT/EINVAL), les 5 essais du fichier qui lisent `read(...)`/`filesIn(...)` tombent. Règle : `URL.pathname` n'est pas un chemin de système de fichiers (Node : utiliser `fileURLToPath`). **Corrigé** (voir Corrections).
2. **Déjà portés avant ce lot (aucune action)** : `sync-magasin-espace` (modes via `expectMode`, sauts `win32` explicites pour liens/777/sticky, bornes UTF-16), `sync-station-*`, `sync-point-etat-*` (attribut lecture seule 0o444, EBUSY/EPERM simulés), `sync-sec-autorite` (modes `skipIf(win32)`), `sync-relance-lk3` (`/proc/self/fd` gardé par `platform === 'linux'`), `sync-epinglage` et `sync-contenus-point` (`openssl`/`sh` : `win32` → sauté, ligne 33 et 1009), `sync-historique-poste` (identité `bigint`, sonde de casse), `workspace-acl` (`icacls`), `workspace-chemin-long`, `workspace-droits` (assertions de mode derrière `POSIX`), `windows-extension-qualification` (esbuild : métadonnées en `/`), `t9-impression-forge`, `v2-4-reglages-poste`/`tl3-reglage-poste` (`/tmp/x`, `/tmp/e` sont des données jamais ouvertes, sans objet), `tl3b-export-forge` (`/etc/passwd` : identifiant, pas un chemin ouvert, sans objet), `t12-echeances-deux-postes`/`t9-marques-api` (`../etc/passwd` : identifiant forgé, sans objet), `sync-contents:184` (EBUSY déjà traité).
3. **Sans objet** : `a1-*` (lecture de sources, regex sans `\n` ancré), `sync-*` qui lancent `process.execPath` + `kill('SIGKILL'/'SIGTERM')` (Windows : `kill` termine sans signal interceptable ; les essais n'attendent que la fin du processus).

## Corrections

- `tests/integration/t12-sans-methode-cachee.test.ts` : `ROOT = fileURLToPath(new URL('../../', import.meta.url))` (+ import de `node:url`). Sous Linux la chaîne est identique (terminée par `/`, caractères non encodés) ; aucune assertion touchée.

## Demandes

Aucune demande de correctif du produit : aucun défaut de `src/` n'a été établi par lecture. Défaut dans une aide : aucun relevé.

## Hypothèses

À éprouver sous Windows ; non modifiées.

- **[hypothèse]** `t9-impression-forge` : `CON.pdf`, `nul`, `aux.pdf`, `a:b.pdf`, `tableau.pdf:flux` doivent être refusés **avant** toute écriture (`ls(env.root)` inchangé) ; sous NTFS `a:b.pdf` et `tableau.pdf:flux` créeraient sinon un flux de données alternatif. Le refus repose sur `portableFileName`/la validation du chemin cible côté produit (non relue en entier).
- **[hypothèse]** `t9-impression-forge` « lien symbolique pendant » : lien de fichier pendant créé en administrateur ; le produit doit le voir par `lstat` (`isSymbolicLink()` vaut vrai pour un lien de fichier NTFS) et refuser. Même point pour `sync-dossier-recuperation` (liens de fichier et de dossier ; `symlinkSync` sans type détecte « dir »/« file » d'après la cible existante sous Windows, mais un lien pendant devient « file »).
- **[hypothèse]** `vault.test.ts`, `w3-4-journal-sans-cle-technique`, `w4-1-journal-*` : `BackendApp({ platform: process.platform })` avec un coffre mémoire ; sous `win32` le produit peut appliquer le durcissement des droits NTFS du dossier des réglages (`icacls`) ou la règle des extensions à code ; aucun écart attendu mais non joué.
- **[hypothèse]** `rmSync` sans reprise dans `w3-4`, `w4-1-*`, `v2-4-mot-de-passe-nfc`, `w4-2-equipe-refus` : si un descripteur reste ouvert sur un fichier du dossier, EBUSY/EPERM au nettoyage (bruit, pas d'échec d'assertion).
- **[hypothèse]** `t7-listes-versions:60` : chemin `${env.root}/recus/…` mêlant `\` et `/` : accepté par Node/Windows ; le produit le prend en `filePath` absolu.
- **[hypothèse]** couverture : ~140 fichiers `t4`…`t12`, `tl*`, `stu-*`, `sm3*` ne contiennent aucun motif de la liste ; ils n'ont pas été relus en entier (environ 50 000 lignes dans la part). Un défaut de plateforme dans une dépendance du produit appelée par eux n'est pas exclu.

## Vérifications

- `npm ci --ignore-scripts` + `node scripts/ensure-electron.mjs` : faits.
- `npm run typecheck` : 0 erreur (node + web).
- Rejeu de la part sous Linux (233 fichiers Vitest ; les 18 `tests/qualite` ne sont pas Vitest) : `npx vitest run <fichiers>` → **232 passés, 1 sauté (233)** ; **1 740 essais passés, 1 échec attendu, 9 sautés (1 750)** ; durée 424 s. Aucun échec (les échecs connus du conteneur ne sont pas dans ma part).
- `git diff` relu : un seul fichier d'essai changé, aucune assertion modifiée (import + constante `ROOT`).
- Pas de Windows ici : rien n'est prouvé sous Windows ; la correction du constat 1 est un raisonnement sur `URL.pathname` / `path.win32.join`, non rejoué.
- Limite : la couverture par motifs est large mais la lecture intégrale des ~140 fichiers `t*`/`tl*`/`stu-*`/`sm3*` n'a pas été faite (voir Hypothèses).
