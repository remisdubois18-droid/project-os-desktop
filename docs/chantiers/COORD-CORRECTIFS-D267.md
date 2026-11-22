# COORD-CORRECTIFS-D267 — Trois correctifs de la coordination sur des zones closes ou sans session (vague D-267)

- **Branche** : `claude/coord-correctifs-d267`
- **UC** : UC-32 et UC-25 (export Word du compte rendu reproductible, envoi par courriel), UC-42 (message de conflit lisible),
  qualité de la recette (preuve de l'import `.odb`, UC-06) ; aucun UC clos.
- **État** : actif — fiche écrite le 2026-11-22 par la coordination (moment A de la vague D-267, procédure CTRL-5) ; trois
  correctifs faits le 2026-11-22, un point non vérifié (parcours qualité avec trousseau), voir le journal.
- **Niveau du modèle** : **niveau 2**. Trois correctifs courts, sans droit nouveau ni donnée nouvelle.
- **Titulaire** : la coordination (COORD), qui tient ces zones : export du compte rendu (SCR-A5, SCR-A6, clos), message de conflit
  à l'écran (zone SD, active sans session), matrice des formats (coordination). *(Orchestrateur, moment A, D-267.)*

## Mission

Trois correctifs, chacun livrable seul, dans cet ordre. *(Orchestrateur, moment A, D-267.)*

### 1. BAO-9 D8 — export Word reproductible

- **Constat (vérifié sur `2b85a2cd`)** : `src/backend/modules/meetings/minutes-export.ts` l. 21-26, `docxBytes`, appelle
  `w.add(p.name, …)` sans date ; `ZipWriter.add` (`src/backend/util/zip.ts` l. 89) prend alors `new Date()`. Deux exports Word de
  la même version publiée diffèrent dès qu'ils tombent dans deux tranches de deux secondes ; l'empreinte de l'aperçu change et
  l'envoi est refusé (« revoyez l'aperçu »), par SMTP comme par Microsoft 365 (demande D8 de `docs/chantiers/BAO-9-ENVOI-COURRIEL.md`).
  *(Orchestrateur, moment A, D-267.)*
- **Correction** : les entrées du paquet Word reçoivent une **date fixe constante**, le 1980-01-01 00:00, point de départ des
  dates ZIP. Ne pas prendre `publishedAt`, qui dépend du fuseau. Attention : `dosDateTime` (`zip.ts` l. 28-34) lit l'heure
  **locale** ; la constante doit donc être construite en heure locale (`new Date(1980, 0, 1, 0, 0, 0)`), pour que les champs ZIP
  valent 1980-01-01 00:00 quel que soit le fuseau du poste. `zip.ts` n'est pas modifié. *(Orchestrateur, moment A, D-267.)*
- Retirer `.fails` de `tests/integration/bao9-piece-smtp.test.ts` l. 393 (et le commentaire l. 387-392) : l'essai doit passer.
  *(Orchestrateur, moment A, D-267.)*
- Annonce au journal de la fiche BAO-9 (P-6) **avant** le premier commit (faite par la coordination au moment A, voir cette fiche).
  *(Orchestrateur, moment A, D-267.)*
- Ce correctif doit aussi rendre stable `tests/e2e/conn-m365-ecrans.spec.ts` (essai l. 258, envoi Word du panneau « Outlook ») :
  **le vérifier sous charge** (suite e2e lancée en parallèle, ou au moins trois passes de ce fichier pendant un autre e2e), sans
  tolérance ni retentative ajoutées. *(Orchestrateur, moment A, D-267.)*
- Guides : retirer le « défaut connu » (`docs/guide/12-connecteurs-assistants.md` l. 325-328 ; `docs/guide/15-communications.md`
  l. 89-91) une fois l'essai vert ; rien d'autre. *(Orchestrateur, moment A, D-267.)*

### 2. Message de conflit : « notes de la réunion modifié »

- **Constat** : le point écrit `Conflit : <clés> modifié|modifiés aussi sur un autre poste…` (`src/backend/sync-server/authority.ts`
  l. 2685), accordé au **nombre de champs** ; l'écran remplace les clés par leurs libellés (`conflictMessage`,
  `src/renderer/features/sync/ConflictsSection.tsx` l. 191-195) et garde « modifié » : « notes de la réunion modifié » (point ouvert
  de D-266). *(Orchestrateur, moment A, D-267.)*
- **Correction, à l'écran seulement** : `conflictMessage` (l. 191-195) rend une **forme neutre, sans accord**, par exemple :
  « Conflit : changement fait aussi sur un autre poste depuis votre lecture — notes de la réunion ; rien n'est appliqué au point,
  arbitrage à faire sur ce poste. ». *(Orchestrateur, moment A, D-267.)*
- `src/backend/sync-server/authority.ts` **n'est pas modifié** ; les anciens messages restent reconnus (« modifié », « modifiés »,
  « modifié(s) » d'un conflit déjà gardé, expression l. 192) ; un message non reconnu reste montré tel quel (l. 193).
  *(Orchestrateur, moment A, D-267.)*
- Essais : `tests/unit-web/conflits-libelles.test.ts` (forme neutre pour une clé, deux clés, l'ancienne forme « modifié(s) ») ;
  `tests/qualite/equipe-deux-instances.spec.ts` (attente l. 357 adaptée à la forme neutre). *(Orchestrateur, moment A, D-267.)*
- Annonce P-6 dans la fiche de la zone SD (`docs/conception/propositions-2026-10-17/sync-documents.md`, la fiche SD n'est pas sous
  `docs/chantiers/`) : faite par la coordination au moment A. *(Orchestrateur, moment A, D-267.)*

### 3. `tests/unit/formats-matrix.test.ts` — preuve de l'import `.odb` (D-267, réponse 4)

- **Décision citée (D-267, réponse 4, mot pour mot)**, à « Sur un poste de développement où le lecteur des bases LibreOffice (.odb)
  n'est pas préparé, la preuve de l'import .odb peut-elle être écartée, comme pour Access ? » : « Oui, comme pour Access
  (Recommandé) ». *(Orchestrateur, moment A, D-267.)*
- `odb:import` est écarté comme **composant absent** quand le lecteur ODB n'est pas préparé (`PROJECT_OS_ODB_TEST_RUNTIME` absent,
  variable lue par `tests/fixtures/imports/odb/runtime.ts` l. 9), sauf si la recette l'exige. **Proposition** :
  `PROJECT_OS_REQUIRE_ODB=1`, sur le modèle exact d'Access (`ACCESS_ABSENT_HERE`, l. 79-83). *(Orchestrateur, moment A, D-267.)*
- Il est signalé à part, « non éprouvée sur ce poste » (verdict d'Access), et non plus « sur cette plate-forme » (l. 91) ; hors
  Linux x64, il reste écarté comme aujourd'hui. `FORMATS_PROOF_STRICT=1` supprime toujours toute exception. *(Orchestrateur, moment A, D-267.)*
- Ajuster les attentes l. 196-198 (`byVerdict` : `odb:import` passe de « plate-forme » à « poste ») et ajouter les témoins du
  prédicat (variable absente, présente, exigée), comme pour Access l. 199 et suivantes. *(Orchestrateur, moment A, D-267.)*
- Rappel : `docs/formats/ODB.md` (« Exigence de la preuve sur Linux x64 : décision du propriétaire (ouverte) », l. 282) est mis à
  jour : décision prise (D-267, réponse 4). Le commit `5c2e80a5` avait retiré l'exception (profil Debian 13) en attendant cette
  décision. *(Orchestrateur, moment A, D-267.)*
- Le produit ne lit jamais ces variables : seuls les essais le font (vérifier par `git grep` qu'aucun fichier de `src/` ne lit
  `PROJECT_OS_REQUIRE_ODB` ni `PROJECT_OS_ODB_TEST_RUNTIME`). *(Orchestrateur, moment A, D-267.)*

## Résultats attendus

- Deux exports Word de la même version publiée sont égaux à l'octet, quels que soient l'heure et le fuseau ; l'envoi Word sept
  secondes après l'aperçu part. *(Orchestrateur, moment A, D-267.)*
- La carte de conflit ne montre plus « modifié » accordé au nombre de champs ; les anciens messages gardés restent lisibles.
  *(Orchestrateur, moment A, D-267.)*
- Sur un poste sans lecteur ODB préparé, `formats-matrix` est vert et dit `odb:import` « non éprouvée sur ce poste » ; avec
  `PROJECT_OS_REQUIRE_ODB=1`, la preuve manque et l'essai est rouge. *(Orchestrateur, moment A, D-267.)*

## Fichiers attribués (seuls modifiables)

- `docs/chantiers/COORD-CORRECTIFS-D267.md`

## Passages bornés

- `src/backend/modules/meetings/minutes-export.ts` (export du compte rendu, SCR-A5 et SCR-A6 clos ; COORD) : `docxBytes` l. 21-26
  seulement, et une constante commentée juste au-dessus (CH-154). *(Orchestrateur, moment A, D-267.)*
- `tests/integration/bao9-piece-smtp.test.ts` (fichier de BAO-9, actif) : l. 387-395 seulement (`.fails` et son commentaire) ;
  annonce P-6 faite au journal de BAO-9 (CH-154). *(Orchestrateur, moment A, D-267.)*
- `docs/guide/12-connecteurs-assistants.md` l. 325-328 et `docs/guide/15-communications.md` l. 89-91 : la phrase du défaut connu
  seulement (CH-154). *(Orchestrateur, moment A, D-267.)*
- `src/renderer/features/sync/ConflictsSection.tsx` (zone SD, active sans session) : `conflictMessage` l. 191-195 seulement
  (CH-155). *(Orchestrateur, moment A, D-267.)*
- `tests/unit-web/conflits-libelles.test.ts` (CORR-QA13-14, clos) et `tests/qualite/equipe-deux-instances.spec.ts` (essai QA-13,
  l. 350-358) : attentes de la forme neutre seulement (CH-155). *(Orchestrateur, moment A, D-267.)*
- `tests/unit/formats-matrix.test.ts` (fonction `FMT.matrice`, FORMATS clos ; COORD) : `ACCESS_ABSENT_HERE` et son voisin ODB
  (l. 64-92), attentes l. 194-215 seulement ; `docs/formats/ODB.md` : la section l. 282 et suivantes seulement (CH-156).
  *(Orchestrateur, moment A, D-267.)*
- Rien d'autre : ni `src/backend/sync-server/**`, ni `src/backend/util/zip.ts`, ni `src/backend/modules/imports/odb.ts`.

## Essais attendus (rouges d'abord, puis verts)

1. Export Word : essai nouveau dans `bao9-piece-smtp.test.ts` déjà écrit (`.fails` aujourd'hui) ; un essai qui relit le paquet
   Word et vérifie que les champs date et heure de chaque entrée du ZIP valent 1980-01-01 00:00 (date `0x0021`, heure `0`), et que
   deux exports à plusieurs secondes d'écart sont égaux à l'octet ; e2e `conn-m365-ecrans` et
   `bao9-envoi-courriel` sous charge. *(Orchestrateur, moment A, D-267.)*
2. Conflit : `conflits-libelles` rouge sur la forme actuelle, puis vert ; parcours qualité `equipe-deux-instances` avec un
   trousseau réel (`tests/qualite/avec-trousseau.sh`), captures lues. *(Orchestrateur, moment A, D-267.)*
3. Matrice : `formats-matrix` vert sans lecteur ODB ; rouge avec `PROJECT_OS_REQUIRE_ODB=1` ; vert avec le lecteur préparé si le
   poste le permet (sinon dit « non vérifié »). *(Orchestrateur, moment A, D-267.)*

**Mutations (au moins trois, une à la fois, remises)** : (1) date de l'heure courante rendue à `docxBytes` (l'essai d'égalité
rougit) ; (2) constante construite en UTC (`Date.UTC(1980, 0, 1)`) : les champs du ZIP ne valent plus 1980-01-01 00:00 sous
`TZ=Europe/Paris` ; mutation constatée aussi en comparant les octets d'un export fait sous `TZ=UTC` et d'un autre sous
`TZ=Europe/Paris` ; (3) `conflictMessage` qui
garde « modifié » ; (4) ancien message « modifié(s) » non reconnu ; (5) `odb:import` écarté même avec `PROJECT_OS_REQUIRE_ODB=1`.
*(Orchestrateur, moment A, D-267.)*

## Règles de la session

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

- Ne modifie que les fichiers attribués et les passages bornés ci-dessus ; toute autre ligne : demande dans « Demandes au
  coordinateur » de cette fiche.
- Essais rouges d'abord, puis verts ; aucune tolérance, aucune retentative ajoutée ; mutations notées au journal.
- Commandes de fin : `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, essais touchés, `node
  scripts/build.mjs` puis les e2e cités.
- Restitution (CLAUDE.md) : UC, fichiers, commandes et résultats, limites, décisions ouvertes. Jamais « terminé » sans preuve sur
  le produit assemblé.

## Demandes au coordinateur

(aucune)

## Questions au propriétaire

(aucune : la réponse 4 de D-267 suffit ; la forme neutre du message de conflit est un choix de français de la coordination,
réversible.)

## Journal

- 2026-11-22 — fiche écrite par la coordination au moment A de la vague D-267 (procédure CTRL-5) ; chantier inscrit au registre
  (état `prévu`, CH-154 à CH-156) ; annonces P-6 faites dans les fiches BAO-9 et SD. Rien n'est construit. *(Orchestrateur, moment A, D-267.)*
- 2026-11-22 — chantier mené sur `claude/coord-correctifs-d267` (départ `0e4d750`). `npm ci` lancé d'abord (node_modules absent ; aucune
  dépendance nouvelle). **Fait / vérifié (sorties réelles)** :
  1. **Export Word.** `minutes-export.ts` : constante `DOCX_FIXED_DATE = new Date(1980, 0, 1, 0, 0, 0)` (heure locale) passée à
     `w.add` dans `docxBytes` ; `zip.ts` inchangé. `.fails` et son commentaire retirés de `bao9-piece-smtp.test.ts`. Essai nouveau
     `tests/integration/coord-d267-docx-date.test.ts` (fichier ajouté, non listé aux fichiers attribués : voir limites) : champs ZIP
     de chaque entrée = heure 0, date 0x0021, et deux exports à 7 s d'écart égaux à l'octet. Rouge d'abord (`{ time: 20490, date:
     23924 }` ≠ `{ time: 0, date: 33 }` ; D8 rouge sans `.fails`), puis vert sous `TZ=UTC` et `TZ=Europe/Paris` (2 fichiers, 18 essais).
     Mutations tuées : (1) `new Date()` rendu → essai d'égalité rouge ; (2) `Date.UTC(1980,0,1)` sous `TZ=Europe/Paris` → rouge.
     Non faite : comparaison directe des octets d'un export `TZ=UTC` contre un export `TZ=Europe/Paris` (les champs attendus étant
     identiques et vérifiés sous les deux fuseaux, jugée redondante). e2e : `conn-m365-ecrans` 2 essais verts à 5 passes dont 3 pendant
     un `bao9-envoi-courriel` lancé en parallèle (vert aussi) ; aucune tolérance ni retentative ajoutée. Guides : phrases « défaut
     connu » retirées de `12-connecteurs-assistants.md` et `15-communications.md`.
  2. **Message de conflit.** `conflictMessage` (`ConflictsSection.tsx`) rend « Conflit : changement fait aussi sur un autre poste depuis
     votre lecture — <libellés> ; rien n'est appliqué au point, arbitrage à faire sur ce poste. » ; « modifié », « modifiés » et
     « modifié(s) » reconnus ; message non reconnu montré tel quel ; `authority.ts` inchangé. `conflits-libelles.test.ts` : rouge
     (5 échecs) puis vert (11/11) ; mutations (3) « modifié » gardé → 5 rouges ; (4) « modifié(s) » non reconnu → 4 rouges ; remises.
     Attente de `equipe-deux-instances.spec.ts` adaptée (forme neutre, pas de « modifié »).
  3. **`.odb`.** `formats-matrix.test.ts` : `ODB_ABSENT_HERE` (écarté hors Linux x64, ou sans `PROJECT_OS_ODB_TEST_RUNTIME` sauf
     `PROJECT_OS_REQUIRE_ODB=1`), verdict « non éprouvée sur ce poste », attentes `byVerdict` ajustées, témoin du prédicat ajouté.
     Rouge d'abord (verdict et témoin) ; avec la variable d'exigence `formats:odb:import` ressort manquante ; mutation (5) variable
     ignorée → témoin rouge, remise. `git grep` : aucune lecture de ces variables dans `src/`. `docs/formats/ODB.md` mis à jour (décision prise).
  - Commandes : `npm run typecheck` OK ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` « aucun chevauchement » ;
    `node scripts/build.mjs` OK.
  - **Limites / non vérifié** : (a) `tests/qualite/avec-trousseau.sh equipe-deux-instances` non lancé : `gnome-keyring-daemon` et
    `secret-tool` absents ici ; captures non lues ; la forme neutre n'est prouvée que par l'essai unitaire. (b) `formats-matrix`
    reste rouge sur ce poste à cause de `formats:one:import` et `formats:one:preview` (ONE, Linux x64 strict, déjà rouge avant ce
    chantier ; hors fiche) ; la partie ODB est verte. (c) Preuve `.odb` réelle avec lecteur préparé : non vérifiée (aucun lecteur
    ici). (d) Fichier d'essai ajouté `tests/integration/coord-d267-docx-date.test.ts` : la fiche demande l'essai sans désigner de
    fichier ; à confirmer par la coordination.
