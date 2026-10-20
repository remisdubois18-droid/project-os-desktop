# CF1a, reprise 1 après la relecture adverse 1 (2026-10-20)

Arbre `…/scratchpad/wt-cf1a`, branche locale `cf1a-build`. Deux commits ajoutés à `fe28be54`, non poussés :
- `f859ffa3` : code et essais ;
- `ec55d083` : fiche.

Dans la suite, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.

UC couvert : UC-39, tranche CF1a (moteur des sources entrantes réseau, lecture seule, aucune entrée activable). Le statut d'UC-39 ne
change pas.

## Défauts de la relecture 1 : ce qui est fait

**1. Motif du refus. R-3, cas de service capable d'échouer avec « forme canonique réduite à l'identifiant » [V].**
- Nouveau cas dans `tests/integration/connectors-rest.test.ts` : l'empreinte publiée de la source (`analysis.file.sha256`) doit rester
  **égale** quand l'ordre des pages change, ou quand des colonnes non reliées changent (« Mis à jour », « Étiquettes »).
- Elle doit être **différente** quand « Titre » change, puis quand « Statut » change.
- Défaut joué dans `canonicalSource` : 2 rouges, R-3 b unitaire et le cas de service. Avant la reprise, le cas de service restait
  vert : 1 rouge sur 65.
- Défaut joué par le service (`linked: []`, I3 de la relecture) : rouge sur le cas de service. Avant la reprise : 105 verts sur 105.

**2. Motif de `nextPage` lu comme la fin [V].** Nouveau cas « R-4 a dans le moteur » :
- précondition : une synchronisation appliquée ;
- ensuite, 120 tickets en ordre inverse, soit 60 pages ;
- attendu : analyse refusée avec le motif exact de la pagination, 50 requêtes, aucune ligne `missing_in_file`.

Défaut « motif de pagination lu comme la fin » : rouge.

**3. Page entièrement écartée par `skipIf` [V].** Nouveau cas : la page 1 ne contient que des demandes de fusion.
- Attendu : 2 pages lues, 2 enregistrements, les tickets 3 et 4 créés, requêtes vers les pages 1 et 2.
- Défaut « page écartée lue comme vide » : rouge.

**4. Une seule attente par lecture [V].** Nouveau cas dans R-6 :
- deux 429 de suite → message exact « … de nouveau après une attente … » ;
- deux requêtes, toutes deux vers la page 1.

Défaut « `waited = true` retiré » : rouge.

**5. Doublon de la même source seulement (§3.2, point 9) [V].** Nouveau cas :
- la même source est refusée, avec le détail « Cette source est déjà lue par la connexion « … » » ;
- même adresse de base avec un autre projet : acceptée ;
- même adresse de base avec un filtre : acceptée ;
- aucune requête à la création.

Défaut « refus par adresse et genre » (forme qui passe le contrôle de types) : rouge.

**6. R-5 b, pic pendant la lecture [V].** Nouveau cas qui mesure le **pic de `heapUsed + arrayBuffers` pendant `readRest`**.
- Méthode :
  - 16 pages de 1 Mio ;
  - sondage avec `gc` toutes les 20 ms environ ;
  - meilleure de trois mesures, seuil 6 Mio.
- La mesure du tas retenu après la lecture reste en place (fuite).
- Code corrigé : 1,96 à 1,97 Mio au mieux sur cinq passages (`…/cf1a/pic-code-corrige.txt`).
- Défauts :
  - « corps des pages gardés jusqu'à la fin » (JSON) : 14,07 Mio au mieux, rouge ;
  - variante « octets reçus gardés » (`res.body`) : 13,95 Mio au mieux, rouge.
- Calibrage (`…/cf1a/calibrage-pic*.txt`) :
  - La forme du témoin de la relecture prenait sa dernière mesure sans collecte, après la lecture. Elle comptait donc les déchets
    de la dernière page : 3 à 11 Mio avec le code correct. Corrigé : une collecte précède la dernière mesure.
  - Avec 10 pages, la marge des défauts n'était que de 2 Mio, d'où les 16 pages.

**7. Attribut `pattern` ignoré par Chromium [V].**
- `src/core/connectors/descriptor.ts` :
  - `patternCompiles` est exporté ;
  - le schéma exige que le motif se compile sous la forme qu'emploie le navigateur (`^(?:motif)$`, drapeau `v`) ;
  - la règle 6 (`fullMatch`) compile de même en `v`.
- Motifs d'essai échappés (`[a-z0-9\-]`), dans le profil générique, le descripteur de R-10 et celui de R-11 d.
- Cas ajoutés :
  - R-10 : `[a-z0-9-]*` refusé avec son motif, `[a-z0-9\-]*` permis ;
  - R-10 : motif propre à `v` (`[\w--\d]+`) appliqué par la règle 6 ;
  - témoin : le descripteur générique passe le schéma ;
  - R-11 d : le motif rendu se compile en `v`, et le descripteur passe le schéma.
- Défauts joués, tous rouges : « schéma en `u` seulement », « règle 6 compilée en `u` » (`SyntaxError`), « motif d'essai invalide en
  `v` » (formulaire), « motifs du profil générique invalides en `v` ».
- Sonde Electron 44.7.0 / Chromium 152.0.7977.130 (`…/cf1a/pattern-electron-reprise.txt`, script
  `…/cf1a/scripts/pattern-electron-reprise/main.js`) :
  - les motifs livrés et le motif `v` sont appliqués : faux pour une valeur hors motif, vrai pour une valeur conforme ;
  - le témoin `[a-z0-9-]*` reste ignoré.

**8. Fiche [P] (texte de conception, à passer en [V] par la relecture 2).**
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md` :
  - §2.3 : quota et nombre de pages hors de l'empreinte d'application, et essais de R-3 ;
  - §3.2, point 1 : motifs compilés en `v` ;
  - §3.2, point 6 : compte des enregistrements écartés, motif = refus, une seule attente ;
  - §3.2, point 9 : doublon avec son essai, empreinte sans quota ni pages ;
  - tableau, lignes R-1, R-3, R-4 a, R-5 a, R-5 b, R-6, R-8, R-10 et R-11 d : corrections du tour 3 telles que construites et cas de
    la reprise ;
  - « Terminé » : « chaque défaut nommé de chaque ligne » ;
  - entrée « Livraisons à intégrer » mise à jour.
- Aucun fichier interdit n'est touché.

## Défauts joués (`…/cf1a/defauts-injectes.md`, section « Reprise 1 »)

- 12 défauts nommés nouveaux (`…/cf1a/scripts/defauts-reprise-1.py`).
- 52 défauts unitaires et d'intégration précédents, et 2 défauts e2e, rejoués sur le code de la reprise.
- Bilan : **64 défauts distincts, tous rouges sur chaque essai attendu** (`manquants` vide), 76 passages en tout.
- Chaque passage finit par « arbre après rétablissement : propre ».
- Sorties : `…/cf1a/defauts-reprise-1/` (`<id>.txt`, `resultats.jsonl`, `jouer-*.log`).

## Vérifications exécutées

Toutes avec `TMPDIR=…/cf1a/tmp`, sauf l'e2e.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/reprise-1-typecheck.txt` |
| `npm run lint:boundaries` | conformes, code 0 | `…/cf1a/reprise-1-boundaries.txt` |
| `npm run lint:overlaps` | aucun chevauchement, code 0 | `…/cf1a/reprise-1-overlaps.txt` |
| `npx vitest run` sur les 6 fichiers de CF1a | 114 verts sur 114 (105 avant) | sortie dans le terminal |
| `npx vitest run tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts tests/integration/acces-fuites-*.test.ts` | 40 fichiers, 491 verts (481 avant) | `…/cf1a/reprise-1-rejeu-connecteurs-acces.txt` |
| `npm run check` | code 1 : 5 466 verts, 8 rouges dans 5 fichiers. Ce sont **les mêmes échecs que la construction**, identiques à la base `4cd5738a` dans cet environnement (moteur ONE et Chromium absents) : `documents-one`, `documents-print-pdf-chromium`, `formats-pieces` ×2, `formats-matrix` | `…/cf1a/reprise-1-npm-run-check.txt` |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` | build 0 ; **6 sur 6 verts** | `…/cf1a/reprise-1-e2e-build.txt`, `…/cf1a/reprise-1-e2e.txt` |

Pour l'e2e :
- `TMPDIR=/tmp/cf1ae`, puis retiré : le `TMPDIR` long fait échouer Chromium (« Socket path too long »).
- `ELECTRON_OVERRIDE_DIST_PATH=…/cf1a/electron-dist`.

## Fichiers modifiés (depuis `fe28be54`)

- `src/core/connectors/descriptor.ts` ;
- `tests/integration/connectors-rest.test.ts` ;
- `tests/unit/connectors-descriptor.test.ts` ;
- `tests/unit-web/connectors-source-form.test.ts` ;
- `tests/helpers/simulated/rest-profiles/generique.ts` : **hors zone CF**, créé par la construction ; seuls ses motifs sont échappés.
  Élargissement du §5, point 52, à inscrire par la coordination ;
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md`.

Aucun contrat (`src/core/contracts`), aucune migration, ni `src/core/access/catalog.ts`, `docs/CONTRACTS.md`, `docs/STATUS.md`,
`docs/DECISIONS.md` ou le registre. `/home/user/project-os-desktop` n'est pas touché (`git status` vide).

Scripts de la session (hors du dépôt), sous `…/cf1a/scripts/` :
- `jouer.py` : la sortie se choisit par `CF1A_OUT` ;
- `tableau.py` : idem ;
- `defauts-reprise-1.py` ;
- `fiche-reprise-1.py` ;
- `pattern-electron-reprise/main.js`.

## Limites et points ouverts

- `npm run verify` n'a pas été joué en entier. `npm run check` est joué, avec 8 rouges d'environnement identiques à la base. L'e2e
  n'a porté que sur les quatre specs touchées. Je n'annonce pas « terminé ».
- Le second cas de R-3 (`CONFLICT`) ne voit toujours pas la forme canonique : son défaut nommé reste « lecture réutilisée ». La forme
  canonique est prouvée par R-3 b et par le cas de l'empreinte publiée.
- La variante N2b (borne de 5 000 contrôlée en fin de lecture) a été jouée par la relecture 1, pas rejouée par la reprise.
- Informations de la relecture renvoyées à CF1b et CF-S, non traitées ici :
  - descripteurs fournis jamais passés à `parseDescriptor` à l'exécution ;
  - fusion `{ ...auth, ...extra }` ;
  - motifs venus de l'espace ;
  - chemin `existing` du formulaire.
- Le §2.18 et le §3.2 de la fiche restent [P] jusqu'à la relecture 2. Le statut d'UC-39 est inchangé.
- Aucune décision du propriétaire n'est requise par cette reprise.
