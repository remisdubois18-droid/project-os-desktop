# CF1a, reprise 2 après la relecture adverse 2 (2026-10-20)

Arbre `…/scratchpad/wt-cf1a`, branche locale `cf1a-build`. Deux commits ajoutés à `ec55d083`, non poussés :
- `3778c2ea` : code et essais ;
- `a46a5b12` : fiche.

Dans la suite, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.

UC couvert : UC-39, tranche CF1a (moteur des sources entrantes réseau, lecture seule, aucune entrée activable). Le statut d'UC-39 ne
change pas.

La relecture 2 avait approuvé la tranche : aucun défaut bloquant ni majeur, les six corrections du tour 3 constatées, huit mineurs.
Cette reprise traite les mineurs 1 à 7. Le point 8 est une information : il est renvoyé à CF1b.

## Défauts de la relecture 2 : ce qui est fait [V : essais exécutés, défauts joués]

**1. `offset-total` : un total `null`, `""`, `false` ou `[]` était lu comme 0.**
- Correction dans `src/core/connectors/paging.ts` : nouvelle fonction `totalOf`. Elle n'accepte qu'un nombre fini positif ou une
  chaîne de chiffres. Toute autre valeur rend le motif « Total des enregistrements illisible… ».
- Cas ajoutés à R-4 a (`tests/unit/connectors-paging.test.ts`) :
  - neuf totaux illisibles (`null`, `""`, `false`, `[]`, absent, `"abc"`, `{}`, `-1`, `"1e3"`) rendent le motif exact, avec une seule
    page demandée ;
  - un total `"30"` est lu comme 30 et donne trois pages.
- Défaut « total non numérique lu comme 0 » (forme d'avant la reprise) : rouge, six cas rouges, dont les quatre exigés.

**2. Clé d'une source et colonnes du descripteur sans essai.**
- Nouveau cas dans R-1 (`connectors-rest.test.ts`).
- Création avec la clé « Adresse » : refusée avec le motif exact. Même chose pour une colonne « Inconnue ».
- Modification (`connectors.update`) qui change la clé, ou qui relie une colonne inconnue : refusée avec le même motif.
- Ensuite, rien n'est créé, la connexion garde sa révision, sa clé et ses colonnes, et aucune requête n'est envoyée.
- Défauts joués :
  - « clé non contrôlée » et « colonne hors du descripteur acceptée » : rouges ;
  - variantes « contrôlées à la création seulement » : rouges sur « modification, … ».

**3. `source.pages` hors de l'empreinte, sans essai.**
- Nouveau cas dans R-3 : 3 tickets sur 2 pages, puis deux demandes de fusion ajoutées après l'analyse (écartées par `skipIf`).
  L'application est acceptée et relit 3 pages. L'analyse suivante rend `pages: 3, records: 3`.
- Défaut « nombre de pages dans l'empreinte » (quota restant exclu) : rouge, `PosError … ont changé depuis l'analyse`.

**4. Budget de temps de la lecture et `rateDecision`.** Deux cas ajoutés dans R-6, sur `readRest` :
- budget de temps :
  - déjà épuisé : `CONFLICT`, motif exact « … temps de lecture épuisé ; rien n'est conclu ni écrit. », aucune requête ;
  - épuisé entre deux pages (une page toutes les 300 ms, budget de 450 ms) : refus, seules les pages 1 et 2 sont demandées ;
- attente plus longue que le temps restant (`Retry-After: 5` avec 2 s restantes) : arrêt en moins de 1,5 s, motif du quota, une
  seule requête.

Défauts joués :
- « budget de temps ignoré » : rouge ;
- variante « budget contrôlé seulement avant la première page » : rouge sur le second appel (ligne 493) ;
- « `rateDecision` sans le temps restant » : rouge (attente de 5 s, puis l'autre motif).

**5. `descriptor-source.ts` n'était appelé par aucun essai.**
- Nouveau fichier `tests/unit/connectors-descriptor-source.test.ts`. Comme R-11 d, il remplace par `vi.mock` le catalogue et la liste
  des descripteurs fournis.
- Avec le même identifiant et la même version, `availableDescriptors` rend le descripteur et son entrée, et `usageContextFor` aussi.
  Avec une autre version : rien.
- `activatable` est bien lu de l'entrée.
- Défauts joués, tous rouges :
  - « version non comparée par le service » ;
  - « `activatable` non lu de l'entrée ».

**6. Documentation.** Dans l'entrée « Livraisons à intégrer » de la fiche :
- le point (3) du tour 3 est réécrit : le cas de service, vert à la construction, est rouge depuis la reprise 1 ;
- les comptes de la reprise 1 sont corrigés : 65 défauts distincts et 115 essais verts.

**7. Cellule coupée à 10 000 caractères, jamais signalée.** Voie choisie : signaler la coupure.
- `readRest` additionne `page.cut`.
- `SourceReading` reçoit `cut`. C'est le type du module `sources/index.ts`, pas un contrat.
- L'analyse ajoute l'avertissement « Source : N valeur(s) de plus de 10 000 caractères coupée(s) à la lecture ; une modification
  au-delà de cette longueur n'est pas vue. »
- Le commentaire de `SOURCE_CELL_MAX` est corrigé.
- La limite est écrite dans le §2.3 (« Bornes mémoire »).
- Nouveau cas (bloc R-5, nommé R-5 c dans la fiche) :
  - une cellule de 10 000 caractères n'est ni coupée ni signalée ;
  - une cellule de 12 000 caractères est coupée à 10 000 (finit par « … ») ; `cut` vaut 1 et l'avertissement est exact.
- Défauts joués, tous deux rouges :
  - « coupure non comptée » ;
  - « coupure comptée mais non signalée ».

**8. Information : doublon comparé sur l'objet `source` rangé.** Rien ne change en CF1a. Le point est inscrit aux limites de la
livraison, à trancher avec CF1b.

## Défauts joués [V]

Le détail est dans `…/cf1a/defauts-injectes.md`, section « Reprise 2 ». Les sorties sont sous `…/cf1a/defauts-reprise-2/`.
- 13 défauts nouveaux : 10 nommés et 3 variantes. Le contrôle de types (`tsc -p tsconfig.node.json`) rend 0 pour chacun, et chacun est
  rouge sur chaque essai attendu.
- Rejoués sur le code de la reprise 2, tous rouges :
  - les 63 défauts unitaires et d'intégration précédents ;
  - la variante N2b de R-5 a : 10 requêtes au lieu de 6 ;
  - les 2 défauts e2e R-12.
- Bilan relu par script (`…/cf1a/defauts-reprise-2/bilan.txt`) : **79 défauts distincts, 80 passages, tous rouges, aucun essai
  attendu manquant**. Chaque passage se termine par « arbre après rétablissement : propre ».
- Un premier passage e2e était invalide : `TMPDIR` court absent, échec avant tout essai. Il est gardé à part et n'est pas compté.

## Vérifications exécutées [V]

Toutes avec `TMPDIR=…/cf1a/tmp`, sauf l'e2e (`TMPDIR` court, créé puis retiré, parce que le chemin long fait échouer Chromium).

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/reprise-2-typecheck.txt` |
| `npm run lint:boundaries` | conformes, code 0 | `…/cf1a/reprise-2-boundaries.txt` |
| `npm run lint:overlaps` (après le dernier commit) | aucun chevauchement, code 0 | `…/cf1a/reprise-2-overlaps.txt` |
| `npx vitest run` sur les 7 fichiers de CF1a, trois fois | 132 verts sur 132, trois fois (115 avant la reprise) | `…/cf1a/reprise-2-cf1a-passage-{1,2,3}.txt`, `…/cf1a/reprise-2-cf1a-fichiers.txt` |
| `npx vitest run tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts tests/integration/acces-fuites-*.test.ts` | 41 fichiers, 508 verts (491 avant), code 0 | `…/cf1a/reprise-2-rejeu-connecteurs-acces.txt` |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` | build 0 ; **6 sur 6 verts** | `…/cf1a/reprise-2-e2e-build.txt`, `…/cf1a/reprise-2-e2e.txt` |
| Electron 44.7.0 (`ELECTRON_OVERRIDE_DIST_PATH=…/cf1a/electron-dist`) | voir le détail ci-dessous | `…/cf1a/reprise-2-electron-somme.txt` |

Contrôle d'Electron 44.7.0 :
- SHA-256 de l'archive égal à celui de `node_modules/electron/checksums.json` (`3ae7d5bd…555a`) ;
- binaire désarchivé égal au binaire de l'archive (`10a14d05…6564`) ;
- version égale à celle de `package.json`.

## Fichiers modifiés (depuis `ec55d083`)

- `src/core/connectors/paging.ts` ;
- `src/core/connectors/descriptor.ts` (commentaire seulement) ;
- `src/backend/modules/connectors/sources/rest.ts` ;
- `src/backend/modules/connectors/sources/index.ts` ;
- `src/backend/modules/connectors/service.ts` (avertissement de coupure, import de `formatCount`) ;
- `tests/unit/connectors-paging.test.ts` ;
- `tests/integration/connectors-rest.test.ts` ;
- `tests/unit/connectors-descriptor-source.test.ts` (nouveau, dans la zone CF : essais `connectors*`) ;
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md` :
  - §2.3 (« Bornes mémoire ») et §2.5 ;
  - §3.2 : points 1, 3, 6, 7 et 9, et lignes R-1, R-3, R-4 a, R-5 c (nouvelle), R-6 et R-11 b du tableau ;
  - §3.5, ligne 1 ;
  - entrée « Livraisons à intégrer ».

Restent intacts :
- aucun contrat (`src/core/contracts`) ni aucune migration ;
- `src/core/access/catalog.ts`, `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers` (le registre) et
  `package.json` (`git diff --stat 4cd5738a..HEAD` sur ces chemins : vide) ;
- les aides hors zone `tests/helpers/simulated/rest-server.ts` et `rest-profiles/generique.ts`, créées par la construction et non
  touchées ici. Leur élargissement du §5, point 52, reste à inscrire par la coordination ;
- `/home/user/project-os-desktop` : `git status` vide.

Scripts de la session, hors du dépôt, sous `…/cf1a/scripts/` :
- `jouer2.py` ;
- `defauts-reprise-2.py` ;
- `fiche-reprise-2.py`.

## Limites et points ouverts

- `npm run verify` (suite entière) et `npm run check` complet n'ont pas été rejoués dans cette reprise. Seuls les essais ciblés, les
  41 fichiers des connecteurs et des fuites d'accès, et les quatre specs e2e ont été joués. Je n'annonce pas « terminé » : le critère
  exige `npm run verify` vert sur l'assemblage, à la charge de la coordination.
- Le cas « épuisé entre deux pages » (R-6) dépend de délais : 300 ms par page, budget de 450 ms, donc 150 ms de marge. Il est vert sur
  trois passages, mais pourrait varier sur un poste très chargé.
- Les ajouts de cette reprise n'ont pas été relus. La fiche garde le §2.18 et le §3.2 en [P] : la relecture 2 a vérifié la
  construction et la reprise 1, pas cette reprise.
- Information 8 (doublon) : à trancher avec CF1b.
- Points déjà renvoyés à CF1b et CF-S, inchangés :
  - descripteurs fournis passés à `parseDescriptor` à l'exécution ;
  - fusion `{ ...auth, ...extra }` ;
  - motifs venus de l'espace ;
  - chemin `existing` du formulaire.
- Aucune décision du propriétaire n'est requise.
