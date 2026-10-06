# U-11 (coordination) — Studio branché sur la garde de sortie — relecture indépendante

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-06, vers 14:25Z.
- Commit relu : `1ddf854` (branche locale `coord-u11`), parent `38ba2cc`. Dépôt principal : `claude/cool-curie-c6snmd` à `b5a2d5a`, inchangé (aucun commit, checkout, fetch ni écriture).
- Worktree jetable `$SP/rvu11` (détaché sur `1ddf854`), retiré à la fin (`worktree remove --force`, `worktree prune`). `dist/`, `test-results/` et `$SP/gen/u11/tmp` supprimés. Journaux gardés dans `$SP/gen/u11/` (`build.log`, `e2e-base.log`, `e2e-m1.log`, `e2e-m2.log`, `overlaps.log`).
- Légende : [V] vérifié par exécution ; [L] vérifié par lecture ; [P] proposition.

## Commandes et résultats exacts

Toutes lancées dans `$SP/rvu11`, sur `1ddf854` (sauf mutations, dites plus bas).

| Commande | Résultat |
|---|---|
| `node scripts/build.mjs` | « Build terminé : dist/ » (3,7 s). |
| `npx vitest run tests/unit-web/studio-garde-sortie.test.ts tests/unit-web/ux-garde-sortie.test.ts` | 2 fichiers, 8 essais réussis. |
| `TMPDIR=$SP/gen/u11/tmp xvfb-run -a --server-args="-screen 0 1440x900x24" npx playwright test <3 specs>` (commande de la consigne) | 5 échecs au lancement, avant tout essai : « FATAL … process_singleton_posix.cc:335 Socket path too long: …/gen/u11/tmp/scoped_dir…/SingletonSocket ». Le chemin du scratchpad dépasse la limite des sockets Unix (108 octets). Défaut de l'environnement, pas du code. |
| `node scripts/run-e2e.mjs tests/e2e/studio-garde-sortie.spec.ts tests/e2e/studio.spec.ts tests/e2e/ux-gains-rapides.spec.ts` (lanceur du projet, dossier temporaire court `/tmp/pos-e2e-run-*` créé puis retiré par lui) | **5 réussis (1,5 min)** : garde de sortie (4,1 s) ; `studio.spec.ts` parcours 2 (19,9 s), packs (29,8 s), formules UC-11 (21,3 s) ; `ux-gains-rapides.spec.ts` (10,8 s). Code de sortie 0. |
| `npx tsc -p tsconfig.web.json` ; `npx tsc -p tsconfig.node.json` | Aucune erreur. |
| `node scripts/check-boundaries.mjs` | « Frontières d'architecture : conformes. » Code 0. |
| `node scripts/controle/check-overlaps.mjs --statique` | « Verdict : aucun chevauchement trouvé ». Code 0. |
| `git grep "reselected\|setLeaveGuard"` sur toutes les références locales, `src/renderer/features` | Trouvé seulement dans `coord-u11` (StudioPage, DraftEditor). Aucun fetch. |

Écart à la consigne : le `TMPDIR` demandé est trop long pour Chromium. J'ai utilisé le lanceur du projet (`scripts/run-e2e.mjs`), qui crée un dossier court sous `/tmp` et le retire en fin de passage. Contrôle avant et après : les trois dossiers `/tmp/pos-e2e-run-*` présents avant mes passages (d'autres sessions) sont les seuls restants ; aucun des miens ne reste. Je n'ai touché à aucun d'eux.

## Points de la mission

### 1. Sens et effet

- **Sens « vrai = on peut partir »** [L] : `confirmLeaveDraft(dirty)` rend `!dirty || window.confirm(…)` (`DraftEditor.tsx:61`). `leaveDecision` (`shell/menu/model.ts:78-82`) va si la garde rend vrai, reste si elle rend faux. `openEntry` (`WorkspaceLayout.tsx:48-56`) n'incrémente `reselected` que si la garde rend vrai. Le sens est juste.
- **Pose et retrait** [L, V] : la garde est posée **tant que l'éditeur est monté**, pas seulement quand le brouillon est modifié (`DraftEditor.tsx:234-239`). Brouillon propre : elle rend vrai sans dialogue. L'effet est identique à « posée seulement si modifié ». Retrait au démontage par le nettoyage de l'effet. Les crochets sont placés avant les retours anticipés (règle des crochets respectée).
- **Enregistrement** [L, V] : `save` met `saved` à jour ; `dirty` passe à faux ; l'effet repose une garde qui rend vrai. L'e2e le montre (nouveau clic après enregistrement : aucun dialogue).
- **Catalogue et consultation** [L, V] : seuls `DraftEditor` pose une garde. Après « Retour au catalogue », publication (`onPublished` → écran `view`) ou nouveau clic accepté, l'éditeur est démonté et la garde retirée. L'e2e vérifie l'absence de dialogue en quittant le catalogue après un nouveau clic accepté et après « Retour au catalogue ».
- **Perte sans confirmation** :
  - autre rubrique, entrée du cadre, « Changer de compte » (`go`) : gardé [L ; V pour « Mon travail » et « Portefeuille »] ;
  - autre projet (liens de projets de la barre latérale, `go`) : gardé [L] ; non exercé par l'e2e (aucun projet dans l'espace de l'essai) ;
  - nouveau clic sur « Méthodes » : gardé [V] ;
  - « Retour au catalogue » : même confirmation, une seule [V] ;
  - **« Changer d'espace » : non gardé** [L] (`WorkspaceLayout.tsx:103-109` appelle `workspace.close` sans consulter la garde ; `App.tsx` démonte alors le cadre). Voir U11-1.
- **Confirmation inutile** [V] : aucune pour un brouillon propre, enregistré, ou une version consultée (5 réponses prévues, 5 dialogues relevés à la fin de l'e2e, tous avec le message attendu ; aucun dialogue imprévu).

### 2. `StudioPage.tsx`

- **Remontage** [L, V] : `useRef(reselected)` retient la valeur du montage ; l'effet l'ignore. L'e2e remonte le Studio plusieurs fois puis clique de nouveau : retour au catalogue correct.
- **Premier clic, clics répétés** [L, V] : chaque clic accepté incrémente le compteur ; l'effet ramène au catalogue. Un refus ne change pas le compteur (`openEntry` sort avant `setReselected`). Clic sur le catalogue : `setScreen` rend le même état, aucun rendu.
- **Remarque** [L] : ignorer la valeur du montage est juste mais sans effet observable aujourd'hui. Au montage, l'écran est déjà le catalogue ; un retour au catalogue y serait sans effet. La protection MC71-UA-3 ne peut donc pas être prouvée par un essai. Information seulement.
- **Un seul dialogue** [L, V] : au nouveau clic, le cadre consulte la garde (un dialogue), puis `StudioPage` change d'écran directement, sans passer par `back()`. « Retour au catalogue » appelle `confirmLeaveDraft` une fois, puis `onBack`. Pas de second dialogue (compte exact dans l'e2e).
- L'écart au brief de REP-20261005-1415-U (propriété « demande de retour » dans `DraftEditor`) est fondé : avec la garde du cadre, un seul point de décision suffit. L'absence de cette partie dans les autres branches est confirmée (références locales, sans fetch).

### 3. Essais

- `tests/unit-web/studio-garde-sortie.test.ts` [V] : réussit. Il vérifie la pose, le retrait (`null`), le cas sans fournisseur et le critère de `confirmLeaveDraft`. Le cas « brouillon modifié » passe par `confirmLeaveDraft` seule, pas par la garde de l'éditeur (le brouillon n'est jamais chargé) : c'est l'e2e qui le couvre.
- `tests/e2e/studio-garde-sortie.spec.ts` [V] : réussit. Il couvre refus puis accord vers une autre rubrique, nouveau clic refusé puis accepté, « Retour au catalogue », brouillon propre, enregistré, consultation, et l'absence de garde restante. Les dialogues imprévus sont refusés et comptés : bonne construction.
- Mutations : 2 sur 2 détectées (section « Mutations »). Par lecture, la suppression du nettoyage de l'effet serait détectée deux fois (unitaire : `guards[1]` doit valoir `null` ; e2e : garde périmée sur le catalogue → dialogue imprévu à la sortie vers « Mon travail »).
- Non-régression [V] : `studio.spec.ts` (3 essais) et `ux-gains-rapides.spec.ts` réussissent.

### 4. Périmètre

- Fichiers modifiés [V] : `src/renderer/features/studio/DraftEditor.tsx`, `src/renderer/features/studio/StudioPage.tsx`, `tests/e2e/studio-garde-sortie.spec.ts` (nouveau), `tests/unit-web/studio-garde-sortie.test.ts` (nouveau). Fichiers du Studio tenus par COORD au registre (CTRL-10). Aucun fichier de U (`shell/**`, `components/**`) modifié ; `navigation.tsx` est seulement importé.
- Frontières et chevauchements : conformes (voir commandes).
- Documentation : non mise à jour par ce commit (voir U11-2).

### 5. Limites dites par l'auteur

- **MC73-UB-1 non atteignable depuis le Studio** : confirmé [L]. Le Studio n'appelle jamais `navigate` (grep). Son nouveau clic passe par `openEntry`, qui traite la même rubrique avant `go`. La branche « même écran » de `go` n'est jamais prise avec la garde du Studio. Une remise à `null` sans condition dans `go` resterait non détectée. MC74-UC-1 n'est donc levé qu'en partie : branchement réel essayé, branche `sameScreen` de `go` toujours sans essai (non muté, budget).
- **Garde reposée à chaque rendu de `WorkspaceLayout`** : confirmé [L]. `nav` est un littéral recréé à chaque rendu (`WorkspaceLayout.tsx:111-118`) ; `setLeaveGuard` change d'identité ; l'effet de l'éditeur se nettoie (`null`) puis repose la garde dans le même passage des effets. Aucun événement ne peut s'intercaler. Sans effet visible. [P] à U : `useCallback`/`useMemo` sur `nav`.
- **Fermeture de la fenêtre non gardée** : confirmé [L] (aucun `beforeunload` dans `src/`). À compléter : « Changer d'espace » n'est pas gardé non plus (U11-1).
- **`ux-gains-rapides.spec.ts` réussit parce que Playwright refuse la confirmation par défaut** : confirmé [V, L]. La spec n'a pas d'écouteur `dialog` ; Playwright refuse alors les dialogues. Le brouillon est modifié, la garde demande, le refus garde la saisie : les deux assertions tiennent. Sous la mutation M2, la spec réussit aussi : elle ne garde pas R12. Son commentaire (« ne recharge rien ») ne décrit plus le parcours (U11-3).

## Nouveaux constats

| Id | Gravité | Lieu | Constat | Suite proposée |
|---|---|---|---|---|
| U11-1 | mineur | `src/renderer/shell/WorkspaceLayout.tsx:103-109, 207-209` (U) | « Changer d'espace » ferme l'espace sans consulter la garde. Un brouillon modifié est perdu sans confirmation. Antérieur au commit, hors des fichiers de la coordination, absent des limites dites (seule la fermeture de la fenêtre y figure). [L, non exécuté] | [P] Transmettre à U avec la fermeture de la fenêtre : consulter `leaveGuard.current` avant `workspace.close`. Écrire la limite dans la fiche U-11 d'ici là. |
| U11-2 | mineur | `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md:261, 394, 397` ; `docs/chantiers/U-ergonomie.md` § U-11 ; `docs/CONTRACTS.md` | Le commit ne met pas la documentation à jour. Le registre dit encore « R12 sans effet visible tant que la demande U-11 n'est pas faite », « Aucun lecteur » (`reselected`) et « le Studio s'y branchera ». | Mettre à jour à l'intégration : registre (lecteur de `reselected` et de `setLeaveGuard` : Studio, COORD), contrat, statut de U-11, MC74-UC-1 « en partie ». |
| U11-3 | information | `tests/e2e/ux-gains-rapides.spec.ts:162-171` (U) | La spec réussit par le refus implicite de Playwright. Elle ne vérifie ni le dialogue ni le retour au catalogue (M2 survit). Le commentaire « ne recharge rien » décrit l'ancien comportement. | [P] U : écouteur `dialog` explicite (refus, message vérifié) et commentaire mis à jour, ou renvoi à `studio-garde-sortie.spec.ts`. |
| U11-4 | information | `DraftEditor.tsx:234-239` | La garde lit `dirty` par fermeture, mise à jour dans un effet passif. Après une saisie (événement discret), React vide les effets tout de suite : pas de fenêtre de perte. Après un enregistrement (promesse), un clic très rapide avant le vidage des effets pourrait montrer une confirmation inutile. Effet seulement possible dans le sens sûr. Le nettoyage remet aussi la garde à `null` sans vérifier qu'elle est encore la sienne : sans effet tant qu'un seul écran pose une garde. | [P] Plus tard : une référence (`dirtyRef`) lue par une garde stable, et un retrait conditionnel. Rien d'urgent. |
| U11-5 | information | `tests/e2e/studio-garde-sortie.spec.ts` | Le changement de projet (liens de la barre latérale) n'est pas exercé. Il passe par le même `go` que les rubriques. | Rien d'obligatoire. |

Aucun constat bloquant. Aucune réserve.

## Mutations

Appliquées une à la fois dans le worktree, reconstruites, puis restaurées (`git checkout --`). Arbre final identique à `1ddf854` (`git diff --quiet 1ddf854`).

| Id | Mutation | Essais relancés | Résultat |
|---|---|---|---|
| M1 | `DraftEditor.tsx:237` : `confirmLeaveDraft(dirty)` → `confirmLeaveDraft(true)` (la garde demande même quand le brouillon est propre) | unitaire `studio-garde-sortie.test.ts` ; e2e `studio-garde-sortie.spec.ts` | **Détectée deux fois.** Unitaire : 1 échec (« expected undefined to be true », essai « pose sa garde au montage… »). E2e : échec ligne 44 (« Mon travail » non affiché : dialogue imprévu refusé, on reste). |
| M2 | `StudioPage.tsx:137` : `setScreen(…)` retiré (`reselected` ignoré) | e2e `studio-garde-sortie.spec.ts` et `ux-gains-rapides.spec.ts` | **Détectée** par la nouvelle spec : échec ligne 70 (titre « Méthodes » absent après le nouveau clic accepté). `ux-gains-rapides.spec.ts` réussit sous la mutation (U11-3). |

Bilan : 2 sur 2 détectées par les essais du commit.

## Verdict : levée

Le branchement est juste et prouvé dans l'application assemblée. La garde rend vrai quand on peut partir. Elle ne demande que pour un brouillon modifié. Elle disparaît avec l'éditeur. Le nouveau clic sur « Méthodes » ramène au catalogue après une seule confirmation. Les deux mutations sont détectées. Pas de régression sur `studio.spec.ts` ni sur `ux-gains-rapides.spec.ts`. Seuls des fichiers de la coordination changent. Restent deux mineurs (U11-1 chez U, U11-2 à l'intégration) et des informations. MC74-UC-1 n'est levé qu'en partie : la branche « même écran » de `go` reste sans essai. Non vérifié sous Windows.

## Suites données par la coordination

- **Intégration** : `1ddf854` et `2143ecb` (suite U11-2) intégrés avec le pré-câblage Q-23 et le moment A de la construction de R-48, après `npm run verify` sur l'assemblage (voir `LIVRAISONS.md`).
- **U11-1** (fichier de U) : livré à U avec la prochaine livraison : « Changer d'espace » doit consulter la garde de sortie (même confirmation) avant de fermer l'espace.
- **U11-2** : fait par la coordination (`2143ecb`) : ligne `ERGO.gains-rapides` du registre et entrées du contrat de navigation (`reselected`, `setLeaveGuard`) ; le statut de U-11 dans la fiche de U est mis à jour par U (livraison).
- **U11-3** (fichier de U) : livré à U : rendre explicite dans `ux-gains-rapides.spec.ts` la confirmation du nouveau clic (refus puis accord), au lieu du refus implicite de Playwright.
- **U11-4, U11-5** : notés, aucune action (pas de perte possible ; le changement de projet passe par le même `go`).
- **MC74-UC-1** : levé en partie ; la branche « même écran » de `go` reste sans essai depuis le Studio (inatteignable) : à couvrir par U depuis un écran de projet, avec U11-1.
