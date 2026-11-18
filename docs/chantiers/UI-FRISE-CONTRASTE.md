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

- (aucune pour l'instant)

## Questions au propriétaire

- (aucune)

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
