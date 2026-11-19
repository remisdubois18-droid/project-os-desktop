# UI-FRISE — Contraste des barres de frise en thème clair

- **Branche** : `claude/ui-frise`
- **UC** : UC-16 (transversal, accessibilité)
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 2, Sonnet 5.5, effort moyen
- **Mission** : Réponse du propriétaire du 2026-11-18 (D-255) : contraste des barres de frise en thème clair, « Corriger ». Rendre lisibles (contraste AA, 4,5 : 1 au moins) les barres « à faire » et « annulé » de la frise en thème clair, sans changer aucune autre couleur, ni le thème sombre. Ajouter un essai de contraste. Écrire l'écart voulu comme exception nommée dans l'essai du thème clair. Refaire les captures du guide qui montrent la frise.

## Résultats attendus

- Les jetons `--timeline-todo` et `--timeline-cancelled` du thème clair donnent au texte blanc (`--on-accent`) un contraste d'au moins 4,5 : 1.
- Aucune autre valeur claire ne change. Le thème sombre ne change pas.
- Un essai de contraste fige ces deux paires en clair.
- L'essai du thème clair (`ui-sombre-clair-identique`) porte l'écart comme exception nommée, et rien d'autre.
- Les captures du guide qui montrent la frise sont refaites par leurs e2e.

## Fichiers attribués (seuls modifiables)

- `tests/unit-web/ui-frise-*.test.ts`
- `tests/e2e/ui-frise-*.spec.ts`
- `docs/guide/images/*.webp` (seulement les captures où une barre « à faire » ou « annulée » de la frise est visible,
  refaites par leur e2e ; voir précisions). **Un e2e relancé réécrit d'autres captures** (par exemple `tranche1.spec.ts`
  en réécrit huit) : remets chacune des autres à son état d'origine (`git checkout -- <fichier>`) avant ton commit, et
  écris au journal la liste exacte des images gardées (image → e2e).
- `docs/chantiers/UI-FRISE-CONTRASTE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- Aucun. Les deux changements de lignes existantes (`styles.css` l. 53-54, exception de `ui-sombre-clair-identique`) sont
  des **passages bornés** (ci-dessous), pas des ajouts ; ne touche pas le bloc `:root[data-theme='dark']` (l. 147-148).

## Passages bornés

- `src/renderer/styles.css` (zone UI-SOMBRE, clos ; plus de zone propre, la coordination accorde le passage) : les deux valeurs claires de `--timeline-todo` et `--timeline-cancelled`. Aucune autre ligne.
- `tests/unit-web/ui-sombre-clair-identique.test.ts` (zone UI-SOMBRE, clos) : une entrée nommée dans la liste des exceptions (près de `ADDED_OK`) pour ces deux jetons, avec la raison « D-255 : contraste AA des barres de frise en clair » et les deux anciennes valeurs. Elle ne laisse passer que ces deux jetons, et seulement avec les valeurs nouvelles.
- `tests/unit-web/ui-sombre-couleurs.test.ts` (zone UI-SOMBRE, clos) : le commentaire des lignes 123 à 125 et la condition `if (n === 'sombre')` de la ligne 126, pour que les deux paires soient aussi vérifiées en clair. Si tu préfères ne pas y toucher, ton propre essai suffit : dis-le au journal.
- `docs/guide/CAPTURES_A_RELIRE.md` : seulement les lignes des captures que tu as refaites (marquer faites). Aucune autre ligne.

## Règles de la session (communes aux chantiers de D-256)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).


## Précisions du moment A pour UI-FRISE

- **Chantier clos à lire d'abord** : `docs/chantiers/UI-SOMBRE-THEME.md`. Son journal note les deux fonds de barre (« à faire » `#5b7fc7`, « annulé » `#9aa3b0`) à 3,96 et 2,55 avec le texte blanc, laissés tels quels pour garder le clair identique. Il proposait `#4a6fb5` (4,96) et `#6b7686` (4,60) : ce sont des valeurs calculées au moment A (D-256), **à reconfirmer par ton essai** ; tu peux en choisir d'autres plus proches, tant que le ratio atteint 4,5.
- **Points d'appui exacts** :
  - `src/renderer/styles.css:53-54` (jetons clairs), `:147-148` (jetons sombres, ne pas toucher), `:30` (`--on-accent: #ffffff`), `:416-420` (`.timeline-bar` et `.cat-todo` / `.cat-active` / `.cat-done` / `.cat-cancelled`). Seuls ces deux jetons servent aux barres ; ils ne servent nulle part ailleurs (vérifié par recherche dans `src` et `tests`).
  - `src/renderer/features/projects/views/TimelineView.tsx` et `timeline-days.css` : lire seulement. Ne pas les modifier.
  - Le thème sombre est déjà vérifié par `tests/unit-web/ui-sombre-couleurs.test.ts:126` (`ratio`, `lum` aux lignes 99-100). **Reprends ces aides** (règle CH-12), ne réécris pas un calcul de contraste de plus : si elles ne sont pas exportées, relis-les dans ton essai en copiant la méthode, et dis-le au journal.
  - Garde la lecture des jetons par le même moyen que l'essai voisin (lecture de `styles.css`, bloc clair), pas de valeur recopiée dans l'essai.
- **Essai de contraste** (`tests/unit-web/ui-frise-contraste.test.ts`) : rouge d'abord (garde la sortie : 3,96 et 2,55), puis vert. Vérifie en clair `--on-accent` sur `--timeline-todo` et sur `--timeline-cancelled` à 4,5 au moins ; en sombre, les valeurs doivent rester celles d'avant (`#7ea2e6`, `#9aa6b8`). Vérifie aussi que les autres barres (`--primary`, `--success` avec `--on-accent`) ne sont pas modifiées. Prouve au moins trois mutations tuées (par exemple : valeur trop claire, jeton sombre changé, jeton d'une autre barre changé).
- **Essai du thème clair** : `ui-sombre-clair-identique.test.ts` compare les valeurs claires à la base `990da057` et ignore aujourd'hui les jetons nouveaux de `:root`. Les deux jetons existent déjà dans la base : leur changement apparaît comme un écart. Ajoute une exception **nommée**, limitée à ces deux clés et à la valeur voulue (pas à toute valeur). Contrôle qu'un autre jeton changé reste rouge.
- **Les couleurs claires doivent rester identiques ailleurs** : relance l'essai complet du thème clair pour le prouver (un seul vitest à la fois).
- **Captures du guide à refaire** : trouve celles qui montrent la frise. La vue « Planning » est dessinée par `.timeline-bar`. Candidats connus, à vérifier en ouvrant chaque image :
  - `docs/guide/images/05-planning.webp`, produite par `tests/e2e/tranche1.spec.ts` (ligne 86, onglet « Planning ») ; elle est citée par `docs/guide/04-projets-vues.md:72`.
  - D'autres captures peuvent la montrer : cherche dans `tests/e2e/*.spec.ts` les appels `shot(page, '…')` faits avec la vue Planning ouverte (par ex. `cal-planning-references.spec.ts`, `tl*-*.spec.ts`, `t8-*`, `plan-pdf-frise.spec.ts`, `phases.spec.ts` pour `12-phases`) et recoupe avec les images citées dans `docs/guide/**`. Ne refais que celles où une barre « à faire » ou « annulé » est visible ; écris la liste (image → e2e) au journal.
  - Une capture n'est refaite que si elle est produite par un e2e existant ; ne modifie aucun e2e d'un autre chantier. Lancement : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`, un fichier à la fois. Compare avant et après : seules les barres concernées doivent changer.
  - Plusieurs de ces captures sont aussi dans la liste « À relire » de `CAPTURES_A_RELIRE.md` pour un autre motif (mots « Phases »/« Étapes »). N'y touche pas pour cela.
- **Pièges** : ne change pas `--primary`, `--success` ni `--on-accent` (ils servent à tout l'écran). Ne change pas les bordures `--label-gris-border` (`#6b7686` y est déjà en usage : c'est une autre variable). Les barres hachées (`timeline-bar-off`, `--hatch`) et le jour d'aujourd'hui ne bougent pas.
- **Aucun inventaire à tenir** : pas de méthode d'écriture, pas de droit, pas de contrat. `recovery-fields.ts`, les essais d'inventaire, `migrations-frozen`, `connectors-portees` et `catalog.ts` ne sont pas concernés.
- **Chevauchement avec BAO-3 (Gantt, même vague)** : BAO-3 ajoute une vue nouvelle. Ne touche aucun de ses fichiers. Si BAO-3 réutilise `--timeline-todo` ou `--timeline-cancelled`, il héritera des nouvelles valeurs : dis-le au coordinateur, ne le règle pas toi-même.

## Demandes au coordinateur

- **BAO-3 (Gantt)** : si sa vue réutilise `--timeline-todo` ou `--timeline-cancelled`, elle hérite des nouvelles valeurs claires (`#4a6fb5`, `#6b7686`). Rien réglé ici ; à voir à l'intégration.

## Questions au propriétaire

- (aucune)

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — session UI-FRISE (UC-16, transversal accessibilité). **Résultat vérifié (essais unitaires) ; pas de preuve d'intégration sur le produit assemblé : l'orchestrateur intègre et vérifie.**
  - **Fichiers modifiés** : `src/renderer/styles.css` (l. 53-54 seulement : `--timeline-todo` `#5b7fc7` → `#4a6fb5`, 4,96 : 1 ; `--timeline-cancelled` `#9aa3b0` → `#6b7686`, 4,60 : 1 ; ce sont les valeurs proposées par la fiche, reconfirmées par l'essai) ; `tests/unit-web/ui-frise-contraste.test.ts` (nouveau, 9 essais) ; `tests/unit-web/ui-sombre-clair-identique.test.ts` (exception nommée `CHANGED_OK`, deux clés `.timeline-bar.cat-todo | background #1` et `.timeline-bar.cat-cancelled | background #1`, ancienne et seule nouvelle valeur admises ; raison D-255) ; `tests/unit-web/ui-sombre-couleurs.test.ts` (commentaire et condition `if (n === 'sombre')` retirée : les deux paires sont vérifiées dans les deux thèmes). Aucun ajout à un fichier partagé. Bloc sombre non touché.
  - **Aides de contraste** : `lum`/`ratio` ne sont pas exportées par `ui-sombre-couleurs.test.ts` ; copie de la méthode dans `ui-frise-contraste.test.ts` (règle CH-12 : à signaler, non réécrite autrement). Jetons lus dans `styles.css` ; `--success` d'avant lu dans git (`990da057`).
  - **Rouge d'abord** : avant le changement, `ui-frise-contraste` : 2 échecs, 3,958 et 2,549 (7 réussis).
  - **Vert** (un vitest à la fois) : `ui-frise-contraste` 9/9 ; `ui-sombre-clair-identique` 58/58 (essai complet du thème clair) ; `ui-sombre-couleurs` 233/233. `npm run typecheck` ok ; `npm run lint:boundaries` conforme ; `check-overlaps --statique --chantier UI-FRISE` avant et après : aucun chevauchement. Aucun essai ignoré.
  - **Mutations tuées (4)** : `--timeline-todo` remis trop clair (rouge : contraste) ; jeton sombre changé (rouge : valeurs d'avant) ; `--success` changé (rouge : frise et thème clair) ; `--timeline-cancelled` à `#6b7687` (rouge dans `ui-sombre-clair-identique` : l'exception ne couvre que la valeur voulue). Un autre jeton changé reste rouge (même essai).
  - **Captures du guide : aucune refaite.** Recherche par pixels des deux anciennes couleurs dans les 120 `docs/guide/images/*.webp`, puis ouverture de `05-planning`, `12-phases`, `14-references`, `l03-export-vue` : seule `05-planning.webp` (`tranche1.spec.ts`, l. 86) montre une frise, et sa barre est « en cours » (`--primary`, inchangé) ; aucune barre « à faire » ni « annulé » n'est visible dans le guide. Le gris `#9aa3b0` trouvé sur beaucoup d'images est la couleur du texte de la barre latérale (faux positif). Liste des images gardées (image → e2e) : vide. `CAPTURES_A_RELIRE.md` non touché. E2E non lancés (rien à refaire).
  - **Limites** : l'essai de contraste calcule les ratios sur les valeurs des jetons, pas sur un rendu ; pas de parcours e2e sur le produit assemblé. Dépendances installées par `npm ci --ignore-scripts` pour lancer les essais (aucun changement de `package.json`).
  - **Décisions ouvertes** : aucune pour le propriétaire ; la demande BAO-3 ci-dessus est au coordinateur.

### Relance 1 (2026-11-19) — suites de la relecture adverse (I2, I3, I4, mineur, information)

Résultat vérifié par essais unitaires et e2e ci-dessous ; pas de preuve d'intégration sur le produit assemblé (l'orchestrateur intègre).

- **I2 — fait.** `tests/unit-web/ui-sombre-clair-identique.test.ts:107` (`CHANGED_OK_FILE = 'src/renderer/styles.css'`) et `:126` (`path === CHANGED_OK_FILE ? CHANGED_OK[k] : undefined`) : l'exception ne s'applique plus qu'à `styles.css`, plus à toute feuille CSS. Mêmes deux clés, mêmes deux valeurs, aucun autre jeton.
- **I3 — fait, deux mutations distinctes, sorties gardées** (dans le dossier de travail de la session : `mutA.txt`, `mutB.txt` ; extraits recopiés ici).
  - (a) `--timeline-cancelled` posé à `#4a6fb5` (valeur exacte de `--timeline-todo`, clé croisée) : `ui-sombre-clair-identique` rouge, `FAIL … > src/renderer/styles.css`, `base : #9aa3b0` / `clair : #4a6fb5`, « Tests 1 failed | 57 passed (58) ». L'exception exige la valeur propre à la clé (`#6b7686`).
  - (b) `--hatch` clair `rgba(0, 0, 0, 0.32)` → `0.33` (jeton sans lien) : rouge, `FAIL … > src/renderer/features/projects/views/timeline-days.css`, `base : …rgba(0,0,0,0.32)…` / `clair : …rgba(0,0,0,0.33)…`, « Tests 1 failed | 57 passed (58) ».
  - Les deux mutations ont été défaites (`git checkout src/renderer/styles.css`) ; `styles.css` n'a aucun écart au dépôt.
- **I4 — e2e lancés (`node scripts/build.mjs` ok, un fichier à la fois, `PROJECT_OS_REQUIRE_ACCESS=1`).** Liste exacte image → e2e → gardée ou non :
  - `05-planning.webp` → `tests/e2e/tranche1.spec.ts` (4 réussis) → **non gardée** : octets identiques avant/après (`cmp`) ; l'image ouverte montre une seule barre « en cours » (`--primary`, inchangé), aucune barre « à faire » ni « annulée ».
  - `14-references.webp` → `tests/e2e/baselines.spec.ts` (1 réussi) → **non gardée** : octets identiques ; l'image ouverte est l'onglet « Références », sans frise.
  - `l13-export-vsdx-projet.webp` → `tests/e2e/portfolio-export-vsdx.spec.ts` (1 réussi) → **non gardée** : octets identiques ; l'image ouverte est l'onglet « Dépendances », sans frise.
  - Aucune autre image réécrite : `git status` ne montre aucune image modifiée, donc aucun `git checkout` nécessaire. `CAPTURES_A_RELIRE.md` non touché. Limite : le guide ne contient donc toujours aucune barre « à faire » / « annulée » ; si le propriétaire veut en montrer, il faut un e2e dédié (non demandé ici).
- **Mineur — fait.** `tests/unit-web/ui-frise-contraste.test.ts:42-45` : la lecture `git show 990da057:…` est dans un `try` ; sur clone peu profond sans cette base, `SUCCESS_AVANT` vaut `null` et seul l'essai `--success inchangé en clair` (`:73`, `it.skipIf`) est **sauté, explicitement et par son titre**. Les assertions de contraste et des valeurs d'avant ne changent pas. Ici le clone est peu profond mais la base est présente : l'essai s'exécute (9/9, aucun sauté).
- **Information BAO-3** : noté (`gantt.css:39` réutilise `--timeline-todo` sous texte blanc, il profite de `#4a6fb5`). Rien à faire.

Commandes exécutées (décomptes recopiés de la sortie) :
- `node scripts/controle/check-overlaps.mjs --statique --chantier UI-FRISE` au début et à la fin : « aucun chevauchement trouvé » (deux fois).
- `npm ci --ignore-scripts` (dépendances absentes de ce conteneur ; `package.json` inchangé).
- `npx vitest run tests/unit-web/ui-sombre-clair-identique.test.ts` : 58 passed (58) ; mutation (a) : 1 failed | 57 passed (58) ; mutation (b) : 1 failed | 57 passed (58).
- `npx vitest run tests/unit-web/ui-frise-contraste.test.ts` : 9 passed (9).
- `node scripts/build.mjs` : « Build terminé ».
- `node scripts/run-e2e.mjs` sur `tranche1.spec.ts` : 4 passed ; `baselines.spec.ts` : 1 passed ; `portfolio-export-vsdx.spec.ts` : 1 passed.
- Non relancés dans cette relance : `typecheck`, `lint:boundaries`, `ui-sombre-couleurs` (aucun fichier concerné modifié).
