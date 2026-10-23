# CF1a, reprise 3 après la relecture adverse 3 (2026-10-20)

**Compte rendu reconstitué le 2026-10-23** par l'agent des finitions (M3 de la relecture 4). L'agent de la reprise 3 a été
interrompu par la pause du 2026-10-20 avant d'écrire ce compte rendu. Tout ce qui suit est tiré de `git show ec0ea5d3`, des
sorties qu'il a laissées sous `…/cf1a/` et de la relecture 4 (`relecture-4.md`, §2), qui a vérifié la reprise. Rien n'est tiré
de la mémoire de l'agent interrompu.

Dans la suite, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.

Statut des affirmations : [V] = vérifié par lecture du commit ou des sorties citées (ou par la relecture 4) ; [P] = déduit ;
[O] = ouvert.

Arbre `…/scratchpad/wt-cf1a`, branche locale `cf1a-build`. Un commit ajouté à `a46a5b12` (reprise 2), non poussé :
- `ec0ea5d3` : « CF1a, reprise 3 : R-5 b stable (40 pages, 20 Mio), coupures des colonnes reliées seules et hors de l'empreinte,
  R-6 par horloge d'essai, compte des coupures essayé à deux » (2026-10-20 16:11).

UC couvert : UC-39, tranche CF1a (moteur des sources entrantes réseau, lecture seule, aucune entrée activable). Le statut d'UC-39
ne change pas.

La relecture 3 avait refusé la tranche : un majeur (R-5 b instable), trois mineurs, une information (documentation).

## Défauts de la relecture 3 : ce qui est fait [V : commit lu, sorties relues]

**1. Majeur : R-5 b (pic) instable sous charge.**
- `tests/integration/connectors-rest.test.ts` : 40 pages de 1 Mio au lieu de 16, budget de lecture de 5 × 10 Mio, seuil de 20 Mio
  au lieu de 6, meilleure de trois mesures (forme `r5b-pic-40-pages.diff` proposée par la relecture 3).
- Aucun code changé pour ce point.

**2. Mineur : l'avertissement de coupure entrait dans l'empreinte ; une colonne non reliée faisait refuser l'application.**
Les deux voies à la fois :
- `src/core/connectors/descriptor.ts` : `recordsOfPage(d, body, linked)` ne compte que les coupures des colonnes reliées
  (`counted[i]`) ; une colonne non reliée est coupée sans compte ; commentaires de `SOURCE_CELL_MAX` et `PageRecords.cut` à jour ;
- `src/backend/modules/connectors/sources/rest.ts` : `readRest` et `probeRest` passent `ctx.linked` ;
- `src/backend/modules/connectors/sources/index.ts` : commentaire de `SourceReading.cut` ;
- `src/backend/modules/connectors/service.ts` : `Analysis.cutWarning` ; l'avertissement est montré mais filtré de
  `shown.warnings` dans l'empreinte d'application ;
- essais ajoutés à R-3 : témoin W7 (colonne non reliée qui franchit la coupure entre analyse et application → acceptée) et
  « avertissement de coupure hors de l'empreinte » (cellule reliée de 10 000 caractères finissant par « … », puis plus longue et
  coupée à la même forme → forme canonique égale, avertissement apparu, application acceptée) ;
- `tests/unit/connectors-descriptor.test.ts` : unitaire de `recordsOfPage`, seules les coupures des colonnes reliées comptées (3).

**3. Mineur : R-6 « épuisé entre deux pages » dépendait de l'horloge réelle.**
- L'enveloppe de l'échange (`vi.mock` de `remote.ts`) appelle `seen.afterExchange` ; le cas avance `Date.now` (`vi.spyOn`) de
  300 ms par échange, budget de 450 ms, aucun délai réel, `mockRestore` dans un `finally` (forme `r6-horloge.diff` de la relecture 3).

**4. Mineur : le compte des coupures n'était essayé qu'à 1.**
- R-5 c : deux cellules reliées coupées, une par page (tickets 1 et 3, `pages` = 2), « 2 valeur(s) » exigé ; une colonne non reliée
  (« Adresse ») coupée sans compte ni avertissement.

**5. Information : documentation.** **Non faite** par la reprise 3 : la fiche décrivait encore la reprise 2 (constat de la
relecture 4, M3). Un script `…/cf1a/scripts/fiche-reprise-3.py` a été préparé à 16:18 mais n'a pas été appliqué [V : la fiche à
`1e6f63f7` décrit la reprise 2]. La fiche a été mise à jour ensuite par la finition 3 (`b25248e4`, fiche seule) et par les
finitions (voir `finitions.md`).

## Défauts joués [V]

Méthode : `…/cf1a/scripts/jouer2.py` (contrôle de types `tsc -p tsconfig.node.json` du défaut avant l'essai ; un défaut ne compte
rouge que si ce contrôle rend 0, si la commande échoue et si chaque essai attendu est rouge). Listes :
`…/cf1a/scripts/defauts-reprise-3.py` (12 défauts) et `…/cf1a/scripts/defauts-reprise-3-rejeu.py` (rejeu ciblé). Sorties sous
`…/cf1a/defauts-reprise-3/` (copie conservée sous `rapports-agents/defauts-reprise-3/`). Détail par défaut : `defauts-injectes.md`,
section « Reprise 3 ».

- **12 défauts nouveaux, 12 rouges**, `tsc` à 0 pour chacun, aucun essai attendu manquant (`jouer-nouveaux.log`, qui finit par
  « arbre après rétablissement : propre ») : « corps gardés » et « octets gardés » (R-5 b, pics de 39 à 40 Mio), K1, K2, K3, J1, J4,
  « coupure non signalée pour une seule cellule », I2, J2, « budget seulement avant la première page », « quota dans l'empreinte ».
- **Rejeu ciblé : 28 défauts précédents, 28 rouges** (`defauts-reprise-3/rejeu/resultats.jsonl`) : ceux de R-3, R-5 et R-8 de la
  construction, et tous ceux des reprises 1 et 2 sauf les six que la reprise 3 rejoue avec des chaînes à jour. Le journal
  `jouer-rejeu.log` est vide (sortie non redirigée) : le bilan se lit dans `resultats.jsonl` seulement.

## Témoins de la relecture 3 sur le code de la reprise 3 [V]

Sortie : `…/cf1a/reprise-3-temoins-relecture-3.txt` (1 rouge, 1 vert).
- W7 vert ; repris tel quel dans R-3.
- **W8 rouge, voulu** : W8 attendait « 2 valeur(s) » pour deux coupures de « Étiquettes », que ses champs ne relient pas ; la
  reprise 3 ne compte plus les colonnes non reliées. La même forme (deux coupures sur deux pages) est essayée dans R-5 c sur une
  colonne reliée, et J1 y est rouge.

## Stabilité sous charge [V]

Script `…/cf1a/scripts/stabilite-reprise-3.sh`, sorties sous `…/cf1a/stabilite-reprise-3/`. Cinq passages des 41 fichiers des
connecteurs et des fuites d'accès, avec un second Vitest sur `connectors-rest.test.ts` en même temps : **5 fois 511 sur 511** et
**5 fois 55 sur 55** ; meilleure mesure du pic au plus 8,06 Mio, mesure isolée la plus haute 11,02 Mio (seuil 20 Mio).

## Vérifications exécutées [V]

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/reprise-3-typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `…/cf1a/reprise-3-boundaries.txt` |
| 7 fichiers de CF1a, deux passages | 135 sur 135, deux fois | `…/cf1a/reprise-3-cf1a-passage-{1,2}.txt` |
| 41 fichiers, cinq passages sous charge | voir « Stabilité » | `…/cf1a/stabilite-reprise-3/journal.txt` |

**Non exécuté par la reprise 3 [V : aucune sortie]** : `npm run lint:overlaps`, le troisième passage des 7 fichiers, les e2e,
la suite complète. La relecture 4 a ensuite exécuté `typecheck`, `lint:boundaries`, `lint:overlaps`, cinq passages des 43
fichiers et la suite complète (voir `relecture-4.md`, §9).

## Fichiers modifiés (`git show --stat ec0ea5d3`)

- `src/backend/modules/connectors/service.ts` (19 lignes) ;
- `src/backend/modules/connectors/sources/index.ts` (5) ;
- `src/backend/modules/connectors/sources/rest.ts` (8) ;
- `src/core/connectors/descriptor.ts` (20) ;
- `tests/integration/connectors-rest.test.ts` (98) ;
- `tests/unit/connectors-descriptor.test.ts` (16).

Aucun contrat (`src/core/contracts`), aucune migration, ni `src/core/access/catalog.ts`, `docs/CONTRACTS.md`, `docs/STATUS.md`,
`docs/DECISIONS.md`, `docs/chantiers` (vérifié par la relecture 4, §6).

## Écart de méthode relevé après coup [V, relecture 4, I2]

Les Vitest de la reprise 3 ont été lancés dans `wt-cf1a` (« RUN … /scratchpad/wt-cf1a » en tête des sorties), dont
`node_modules` est un lien vers `/home/user/project-os-desktop/node_modules`. Vitest y a écrit
`node_modules/.vite/vitest/…/results.json` (2026-10-20 16:29), donc dans le dépôt principal (fichier non suivi, `git status` vide).
Les finitions lancent Vitest dans une copie dont `node_modules` est un dossier de liens sans `.vite` ni `.vite-temp`.

## Limites et points ouverts (état à la reprise 3)

- Documentation non faite (point 5) : reprise par la finition 3 et les finitions.
- Constats ultérieurs de la relecture 4 (approuvée), traités par les finitions : M1 (avertissement de coupure essayé à une
  première synchronisation seulement, défaut N3 vert), M2 (R-5 b sans marge de durée sous saturation artificielle), M3 (ce compte
  rendu et la fiche).
- REV-DR-11 côté connecteurs : point ouvert de la relecture 4 (§6), précondition de CF1b [O].
- Aucune décision du propriétaire n'est requise par la reprise 3.
