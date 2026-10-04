# Vérification de levée : bornes de lecture CSV et XLSX (reprise)

- Publication : rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- **Date : 2026-10-02**, de 11:13Z à 11:27Z environ.
- **Tête relue : `3bf680b`** (« Lecture commune : suites de la revue IMP (IMP-1 à IMP-5, IMP-7, IMP-8) sur MC18-M-5 et MC19-M-8 »).
  - Assemblage poussé : `23b54d3` → `fc38f92` → `3bf680b`.
  - [V] `fc38f92` est identique à `b068103` pour `src/core/imports` et le fichier de tests (`git diff b068103 fc38f92` vide).
  - [V] `23b54d3` ne touche ni `src/core/imports`, ni l'import, ni les connecteurs, ni les documents.
  - Reprise `fc38f92..3bf680b` : `csv.ts` (+51 −15), `xlsx.ts` (+92 −130), `csv-lecture-lineaire.test.ts` (+3 −1), `import-bornes-enregistrement.test.ts` (+160 −36, 22 tests).
- **Cadre** : relecteur indépendant de la coordination, **lecture seule**, copie détachée `$SP/rv-par1-imp2`.
  - Écritures temporaires seulement : un fichier d'essais non versionné et des mutations, tous retirés.
  - [V] `git status --short` vide et `git diff --quiet` vrai à la fin. Dépôt principal non touché. Ni e2e, ni `verify`.
  - Essais dans `$SP/gen/par1/rv-imp2/`, avec `$SP` = `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad`. Aucun fichier de plus de 1 Mo laissé.
- **Lu** :
  - les suites de la coordination (`gen/par1/suites-IMP.md`) et le message de `3bf680b` ;
  - le diff complet de la reprise ;
  - la ligne EC-58 de `ECARTS.md` à `3bf680b` ;
  - la liste des mutations de l'auteur (`gen/par1/imp2/mutations2-final.txt`).
- **Marques** : [V] vérifié ici ; [H] hypothèse ; [P] proposition.
- **Méthode des mesures** : identique à la revue précédente.
  - Sources extraites par `git archive` de `cb19102` (« avant »), `b068103` (« revue ») et `3bf680b` (« reprise »), empaquetées par esbuild.
  - Processus Node neufs ; pic = `maxRSS` après l'appel moins `maxRSS` après la construction de l'entrée.
  - Machine partagée : durées indicatives.

## Synthèse

| Constat de la revue | État | Preuve principale |
|---|---|---|
| IMP-1 coût quadratique des espaces de noms (bloquant) | **levé** | d = 17 000 : 79 ms, +18 Mo (revue : processus arrêté) ; import d'un classeur de 47 775 o : 28 ms |
| IMP-2 MPX sans borne (majeur) | **levé** pour le contournement visé ; reste préexistant : IMPV-1 | `.csv` « MPX, » + 10 Mo de virgules : refus en 46 ms, +13 Mo par `imports.preview` (revue : 1 291 ms, +532 Mo) |
| IMP-3 expression compilée par nom | **levé** | 64 Mo de noms distincts : 272 ms (revue : 5,8 s, +497 Mo) ; nom de 100 000 caractères lu ; rien de retenu |
| IMP-4 lignes ignorées en silence | **levé** | 12 cas d'espaces de noms identiques à `cb19102` ; lecture complète identique à `cb19102` sur 14 000 feuilles |
| IMP-5 tests | **levé** | 22 tests ; 8 mutations du relecteur sur 8 détectées (dont une de coût seul, par la durée) |
| IMP-6 nombre d'éléments non borné | **reste ouvert** (non bloquant, comme décidé) | EC-58 à `3bf680b` ne le mentionne pas encore (mise à jour prévue après la levée) |
| IMP-7 champ unique de 10 Mo | **levé** ; limite (2) inchangée (information) | 113 ms, +27 Mo (avant : 1 241 ms, +393 Mo) ; 660 000 entrées identiques à `cb19102` |
| IMP-8 `maxRows` hors domaine | **levé** | `NaN`, 1,5 et −1 : `TypeError` ; appelants à borne entière ≥ 1 |
| IMP-9 (M) | hors périmètre, inchangé | `files.ts:132, 147` comptent encore tout `…:row` |
| IMP-10 vérité, documentation | **en partie** | le commit dit « lectures » ; EC-58 pas encore mis à jour (prévu) |

**Verdict : levée.** Les nouveaux constats IMPV-1 à IMPV-6 sont des informations, sans bloquant ni régression.

## 1. État de chaque constat (mesures du relecteur)

### IMP-1 et IMP-4 : règle « nom local `row` », sans espace de noms [V]

**Code**
- La portée d'espaces de noms a disparu : plus de `withDecls`, `nsOf`, `sheetDataOf` ni `sheetRows`.
- La lecture complète revient à `descendants(root, 'sheetData')[0]` et `children(data, 'row')`, comme `cb19102`.
- La coupe compte les enfants directs de `sheetData` de nom local `row` (`isRowName`).
- La garde des enfants étrangers et la fermeture de tous les éléments ouverts sont gardées.

**Mesures**
- d = 17 000 éléments imbriqués déclarant chacun un préfixe :
  - avec `maxRows` : 79 ms, +18 Mo (`cb19102` : 87 ms, +19 Mo ; revue : arrêt du processus) ;
  - sans `maxRows` : 66 ms, +19 Mo.
- k = n = 10 000 (préfixes sur la racine × lignes déclarant un préfixe) : 102 ms, +39 Mo (`cb19102` : 160 ms ; revue : 26,9 s).
- **Parcours réels** (essai temporaire) :
  - classeur de 17 810 o (d = 6 000) : `imports.preview` 28 ms, connecteur 7 ms (revue : 5 202 ms, +956 Mo et 3 008 ms, +693 Mo) ;
  - classeur de 47 775 o (d = 17 000) : import 28 ms, connecteur 18 ms.

**Espaces de noms** (`ns-cas.mjs`, 12 cas, lecture complète et coupe à 1)
- Tous identiques à `cb19102`, sauf `sheetData` dans un élément intermédiaire redéclarant l'espace par défaut.
- Dans ce cas, la coupe de `cb19102` échouait (« Balise fermante inattendue </worksheet> ») et la reprise coupe juste (MC18-XLSX-2 (2) réglé).
- Les 5 cas où `b068103` ignorait des lignes en silence sont relus comme par `cb19102`.

**Différentiel** (`diff-xlsx.mjs`, voir la section « Différentiels »)
- 0 différence avec `cb19102` et 0 écart à l'oracle sur les feuilles conformes et fabriquées.
- Les lectures complètes des feuilles fabriquées sont aussi identiques à `cb19102`.
- `nested-same.mjs` (2 000 feuilles, 28 901 lectures) : 0 écart à l'oracle et 0 différence de lecture complète avec `cb19102`.
  - Les cas couverts sont des `row` non vides de même nom imbriqués dans l'`extLst` d'une ligne (sur trois niveaux), et un `sheetData` imbriqué dans une ligne.
  - Aucun `blankTail` n'est vrai alors que des valeurs suivent.

### IMP-2 : borne par défaut pour tout `parseCsv` [V]

`maxCells = maxRecordCells ?? (maxRecords !== undefined ? 20 000 : 100 000)`. Commentaire corrigé.

Mesures :
- `parseMpx`, une ligne de 10 Mo de virgules : refus en 19 ms, +20 Mo (`cb19102` : 1 182 ms, +653 Mo).
- Même cas à 52 Mo (borne des documents) : 44 ms, +59 Mo (`cb19102` : 5 890 ms, +2 375 Mo).
- **Parcours réel** : `.csv` « MPX, » + 10 Mo de virgules → `imports.preview` refuse en 46 ms, +13 Mo, `VALIDATION`. Message : « La ligne 2 compte plus de 100 000 valeurs (séparateur : virgule) : la limite est de 100 000 par ligne. Vérifiez le séparateur ; sinon, retirez les valeurs ou séparateurs en trop. »
- Aperçu `.mpx` des documents : refusé (test de l'auteur, vert).

Reste préexistant, hors de la décision : IMPV-1.

### IMP-3 : aucune expression compilée par nom [V]

**Code** (`git show 3bf680b:src/core/imports/xlsx.ts | grep "new RegExp"`) :
- six expressions fixes au niveau du module (`TAG`, `ROW_TAG`, `SHEET_DATA_TAG`, `ROW_PLAIN`, `SHEET_DATA_PLAIN`, `VALUE_TAG`) ;
- plus de `closeRes` ni d'`escapeRe` ;
- `closeOf` compte la profondeur par égalité de nom ;
- aucun nom lu dans le fichier n'apparaît dans un message.

**Mesures**
- 10 100 enfants aux noms distincts de 3 150 caractères (64 Mo) : 272 ms, +131 Mo (revue : 5 841 ms, +497 Mo ; `cb19102` : 394 ms, +67 Mo ; voir IMPV-4).
- 20 000 noms courts : 49 ms (revue : 345 ms).
- 60 noms de 30 000 caractères : 0 Mo retenu (revue : +65 Mo).
- Un nom de 100 000 caractères : lu, 1 ligne (revue : `SyntaxError`).

### IMP-5 : tests [V]

- `import-bornes-enregistrement.test.ts` : 22 tests verts. On y trouve notamment :
  - les coûts d'IMP-1 (d = 17 000, k × n) et d'IMP-3 ;
  - une ligne contenant une `row` non vide de même nom ;
  - le préfixe non déclaré ;
  - MPX par l'import et par les documents ;
  - le champ de 10 Mo ;
  - `maxRows` hors domaine.
- Mutations : voir la section « Mutations ». Les mutations RM3 et RM6 de la revue n'ont plus d'objet, le code des espaces de noms ayant disparu. L'équivalent de RM4 (profondeur) est l'essai MR4 de l'auteur, détecté.

### IMP-6 : reste ouvert, non bloquant [V]

- La reprise ne le traite pas, conformément aux suites.
- La ligne EC-58 à `3bf680b` dit encore « Reste : MC18-M-5 … » et ne nomme pas le budget de nœuds. La mise à jour est prévue après la levée.
- [V] Coût inchangé : 5 M `y:row` dans une ligne (40 Mo) coûtent 4 164 ms, +890 Mo (revue : 3 948 ms, +894 Mo). 1 M : 672 ms, +204 Mo.

### IMP-7 : champ repris par tranches [V]

**Code**
- `from` : début du texte du champ non encore repris.
- La partie entre guillemets est décodée une fois à sa fermeture : `split('""').join('"')`, puis CRLF et CR seul → LF.
- `endCell` rend `head + text.slice(from, i)`.
- La condition finale devient `from < n` au lieu de `cell !== ''`.

**Exactitude** : différentiel `diff-csv.mjs` de `parseCsv`, `readTable` et `detectDelimiter`, de `cb19102` contre la reprise.
- Alphabet de 23 éléments : `"`, `""`, `;`, `,`, tabulation, CR, LF, CRLF, espace, U+FEFF (BOM, aussi en tête), U+00A0, U+180E, U+2028, `é`, emoji (paire de substitution), `x"y`, `"";`.
- Séparateur, `raw` et `maxRecords` (0 à 5) tirés au hasard.
- Ces entrées couvrent les guillemets doublés, CRLF, le BOM, les champs vides et les fins sans saut de ligne.
- Résultats :
  - 2 × 300 000 entrées de 0 à 40 éléments, et 60 000 entrées de 0 à 400 éléments ;
  - **0 différence** de `parseCsv` (enregistrements, `raw`, `end`, problèmes, `truncated`, `blankTail`) ;
  - **0 différence** de `readTable` (165 000 entrées) et de `detectDelimiter` (165 000 entrées).

**Coût**
- Champ de 10 Mo, guillemet jamais refermé : 113 ms, +27 Mo (`cb19102` : 1 241 ms, +393 Mo).
- Champ de 10 Mo sans séparateur : 89 ms, +27 Mo (`cb19102` : 1 125 ms, +392 Mo).
- Limite (2) inchangée : 524 lignes de 20 000 cellules donnent 539 ms et +145 Mo (`cb19102` : 645 ms, +144 Mo).

### IMP-8 : `maxRows` validé [V]

- `NaN`, 1,5 et −1 lèvent `TypeError` (« readSheet : maxRows doit être un entier positif ou nul (reçu …) »).
- Appelants [V code] :
  - import : constante 10 002 (`service.ts:311`) ;
  - connecteurs : 10 002, ou `next` ≥ 1, garanti par `if (next < 1) throw e` (`files.ts:283-284`) ;
  - modèles de classeurs : pas de `maxRows` (`xlsx-template.ts:255`).

### IMP-9 et IMP-10 [V]

- IMP-9 : `files.ts:132` (`rowsBefore`) et `files.ts:147` (`countRowTags`) comptent toujours tout `…:row`. C'est le chantier M ; transmis par la coordination.
- IMP-10 :
  - le message de `3bf680b` dit « 143 367 lectures » ;
  - EC-58 n'est pas encore mis à jour (prévu après la levée).

## 2. Nouvelle régression ?

**(a) « Nom local `row` » : une feuille refusée à raison par `b068103` devient-elle lisible ?** Non [V].
- `b068103` ne refusait pas les `row` d'un autre espace de noms : il les ignorait en silence (IMP-4).
- Les seuls « refus » de `b068103` qui disparaissent étaient des refus à tort :
  - l'arrêt du processus (IMP-1) ;
  - l'erreur « Regular expression too large » (IMP-3).
- Lecture complète identique à `cb19102` sur 8 000 feuilles conformes, 4 000 fabriquées et 2 000 à `row` imbriqués de même nom.
- La coupe reste exacte : 0 écart à l'oracle. Les `row` imbriqués dans une ligne ne comptent toujours pas (MC19-M-8 tient).
- Effet plutôt prudent : des `row` d'un autre espace, enfants de `sheetData`, comptent de nouveau dans la borne.
  - 1 M `y:row` : coupe à 10 002 lignes, comme `cb19102`.
  - `b068103` ne coupait qu'au-delà de 10 002 enfants étrangers, et lisait le reste en entier en dessous.

**(b) La borne par défaut de 100 000 casse-t-elle un appelant ?** Non [V]. Appelants de `parseCsv` à `3bf680b` (`grep -rn`, `src/` et `scripts/`) :

| Appelant | Borne appliquée | Effet |
|---|---|---|
| `imports/service.ts:200` (import CSV) | 20 000 (`maxRecords` 10 002) | inchangé |
| `connectors/files.ts:199` (tableur d'échange CSV) | 20 000 (`maxRecords` 10 002) | inchangé |
| `csv.ts:252` `detectDelimiter` (import `service.ts:193`, connecteurs `files.ts:197`) | 100 000 | échantillon de 64 Kio : au plus 65 537 cellules, la borne n'est jamais atteinte ; 0 différence de détection sur 165 000 entrées |
| `csv.ts:296` `readTable` | selon `opts` | aucun appelant dans `src/` |
| `mpx.ts:199` `parseMpx` ← import (`service.ts:252`), documents (`readers.ts:362` aperçu, `readers.ts:397` `planningOf`) | 100 000 | refus `VALIDATION` au-delà ; les 30 001 champs de MC14-R-1 restent lus (`imports-planning-bornes` vert) ; aucun MPX réel n'en approche |

- `scripts/` : aucun appelant.
- Les tests qui lisent sans borne une ligne de plus de 100 000 cellules passent `maxRecordCells: Infinity` (`csv-lecture-lineaire`).
- `tests/unit` est vert, ainsi que les deux tests d'intégration des documents qui lisent du MPX (`documents-export-r41`, `documents-export-vues` : 16 réussis).

**(c) Le découpage par tranches est-il exact ?** Oui [V]. Différentiel du point 1 (IMP-7) : 660 000 entrées, 0 différence. Coût : voir IMPV-2.

## 3. Non-régression [V]

| Commande (copie à `3bf680b`, `env.sh` chargé) | Résultat |
|---|---|
| `npm run typecheck` | sortie 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », sortie 0 |
| `npx vitest run tests/unit` | **113 fichiers, 1 331 réussis, 5 ignorés** (1 336), 93,5 s, sortie 0 |
| `npx vitest run` sur les 26 fichiers de `ls tests/integration \| grep -i -E "import\|connect\|plan\|xlsx\|csv\|format"` (même liste qu'à la revue) | **26 fichiers, 272 réussis, 25 ignorés** (297), 43,6 s, sortie 0 |
| `npx vitest run tests/integration/documents-export-r41.test.ts tests/integration/documents-export-vues.test.ts` (MPX des documents) | 2 fichiers, 16 réussis |

1 331 contre les « 1 306 » annoncés : l'écart vient de l'assemblage `23b54d3`. [V] `dist-dossier-perime`, `rejeu-auteur-distinct` et `rejeu-auteur-reserve` comptent 25 tests ; 1 331 − 25 = 1 306, cohérent avec l'annonce.

Tests de durée : `xlsx-lignes-bornees` (« feuille d'un million de lignes ») a dépassé son seuil pendant des lots de mutations lancés en parallèle (5,8 s et 4,1 s) sur des mutations CSV qui ne le concernent pas. Relancé seul sans mutation : vert, 1,8 à 2,5 s par test, construction comprise.

## Constats

| Id | Gravité | Constat et preuve | Proposition |
|---|---|---|---|
| **IMPV-1** | information (préexistant, inchangé) | **La lecture MPX ne borne ni le total des cellules ni le nombre d'enregistrements** : ses bornes (`maxRows`, `maxCells`) s'appliquent après `parseCsv`, et la borne par ligne ne couvre que la ligne unique. [V] Import, `.mpx` de 10 Mo en lignes de 100 000 champs : 643 ms, +117 Mo (parcours réel) ; en lignes de 20 champs : 509 ms, +265 Mo. Documents, 52 Mo en lignes de 20 champs : 3 294 ms, **+1 145 Mo** (`cb19102` : 3 003 ms, +1 147 Mo). Même classe que la limite (2) du CSV | [P] Lecture MPX bornée (`maxRecords` de l'ordre de quelques × `limits.maxRows`, coupure signalée dans `cut`), ou budget total de cellules ; à ouvrir dans EC-58 avec IMP-6 |
| **IMPV-2** | information | **Coût CPU plus élevé sur des fichiers fabriqués de champs courts entre guillemets** : chaque champ fermé passe par `slice` puis un à trois `split`/`join`. [V] 10 Mo de `"\r""";` : 1 542 ms au lieu de 380 ms ; `""""` : 586 ms au lieu de 231 ms ; `"a""\r\nb\rc"` : 1 175 ms au lieu de 291 ms. Mémoire comparable (+105 Mo au lieu de +97 Mo). Linéaire et borné par la taille du fichier. Fichier réaliste (5 000 lignes × 50 colonnes, champs cités) : 239 ms au lieu de 203 ms, **mémoire divisée par deux** (+28 Mo au lieu de +56 Mo) | [P] Facultatif : `replaceAll` au lieu de `split`/`join` pour les parties courtes |
| **IMPV-3** | information | **Les cellules sont des tranches du texte décodé.** [H] V8 représente une tranche de 13 caractères ou plus par une référence au texte entier : une cellule gardée garde tout le fichier en mémoire. [V `grep`] Aucun cache durable des tableaux lus dans l'import ni dans les connecteurs : sans effet aujourd'hui | À garder en tête si un cache d'aperçu est ajouté |
| **IMPV-4** | information | **Coupe d'une feuille fabriquée de noms étrangers** : 64 Mo, +131 Mo et `truncated` (la garde coupe) ; `cb19102` lisait tout, +67 Mo, sans `truncated`. Le surcoût vient de la reconstruction du texte coupé. Borné | Aucune |
| **IMPV-5** | information | **Message du refus MPX** : « La ligne 2 compte plus de 100 000 valeurs (séparateur : virgule) … Vérifiez le séparateur » : le séparateur d'un MPX est fixé par son en-tête ; le conseil est peu utile mais pas faux. Aucun contenu du fichier [V] | Facultatif : préciser « enregistrement MPX » quand l'appelant est `parseMpx` |
| **IMPV-6** | information (vérité du compte rendu) | [V] Annonces de l'auteur cohérentes avec mes mesures : d = 17 000 « 50 ms, +19 Mo » (79 ms, +18 Mo) ; import « 17 823 o, 44 ms » (17 810 o, 28 ms) ; MPX « refusé en 42 ms » (46 ms) ; champ de 10 Mo « 109 ms, +27 Mo » (89 à 113 ms, +27 Mo) ; « 12 mutations détectées » (fichier de l'auteur : 12 sorties en échec) ; « 1 306 réussis » (1 331 sur l'assemblage, voir point 3). Différentiel CSV annoncé sur 400 000 entrées ; refait ici sur 660 000 | Aucune |

## Mesures avant / après

Avant = `cb19102`, revue = `b068103`, reprise = `3bf680b`. Toutes [V].

| Cas | Taille | Avant | Revue | Reprise |
|---|---|---|---|---|
| XLSX d = 17 000 préfixes imbriqués, `maxRows` 10 002 | 465 Ko | 87 ms, +19 Mo | arrêt du processus (tas de 4 Gio) | **79 ms, +18 Mo** |
| idem sans `maxRows` | 465 Ko | 85 ms, +19 Mo | (d = 5 000 : 1 874 ms, +554 Mo) | **66 ms, +19 Mo** |
| XLSX k = n = 10 000, `maxRows` | 875 Ko | 160 ms, +39 Mo | 26 923 ms | **102 ms, +39 Mo** |
| idem sans `maxRows` | 875 Ko | 154 ms | — | 189 ms, +39 Mo |
| Parcours réel import, d = 6 000 (17 810 o) | 161 Ko | 33 ms | 5 202 ms, +956 Mo | **28 ms** |
| Parcours réel connecteur, d = 6 000 | 161 Ko | 8 ms | 3 008 ms, +693 Mo | **7 ms** |
| Parcours réel import / connecteur, d = 17 000 (47 775 o) | 465 Ko | — | (arrêt) | **28 ms / 18 ms** |
| XLSX 10 100 noms distincts de 3 150 caractères | 64 Mo | 394 ms, +67 Mo | 5 841 ms, +497 Mo | **272 ms, +131 Mo** |
| XLSX 20 000 noms distincts courts | 338 Ko | 47 ms, +11 Mo | 345 ms, +35 Mo | **49 ms, +7 Mo** |
| XLSX 60 noms de 30 000 car. : tas retenu | 3,6 Mo | 0 Mo | +65 Mo | **0 Mo** |
| XLSX un nom de 100 000 car. | 6 Mo | lu | `SyntaxError` | **lu** |
| XLSX 1 M `y:row` dans une ligne | 8 Mo | 44 ms, refus (message faux) | 629 ms, +208 Mo | 672 ms, +204 Mo (IMP-6) |
| XLSX 5 M `y:row` dans une ligne | 40 Mo | 139 ms, refus (message faux) | 3 948 ms, +894 Mo | 4 164 ms, +890 Mo (IMP-6) |
| XLSX conforme 10 000 × 50, `maxRows` | 13,4 Mo | 2 267 ms, +406 Mo | 2 255 ms, +407 Mo | 1 987 ms, +407 Mo |
| XLSX 1,1 M lignes, `maxRows` | 92 M car. | 231 ms, +45 Mo | 257 ms, +44 Mo | 230 ms, +44 Mo |
| XLSX 5 M `<row/>`, `maxRows` | 30 Mo | 221 ms, +43 Mo | 222 ms, +43 Mo | 179 ms, +43 Mo |
| XLSX 1 M `y:row` enfants de `sheetData` | 8 Mo | 108 ms, 10 002 lignes | 69 ms, 1 ligne (garde) | 59 ms, 10 002 lignes |
| CSV une ligne de 10 Mo de `;`, borné | 10 Mo | 649 ms, +291 Mo | 9 ms, refus | **13 ms, +18 Mo, refus** |
| CSV `"";` répété, borné | 10 Mo | 288 ms, +117 Mo | 10 ms, refus | **14 ms, +18 Mo, refus** |
| CSV 524 lignes de 20 000 cellules | 10 Mo | 645 ms, +144 Mo | 539 ms, +145 Mo | 539 ms, +145 Mo (limite (2)) |
| CSV un champ de 10 Mo, guillemet jamais refermé | 10 Mo | 1 241 ms, +393 Mo | 1 312 ms, +390 Mo | **113 ms, +27 Mo** |
| CSV un champ de 10 Mo sans séparateur | 10 Mo | 1 125 ms, +392 Mo | 1 290 ms, +391 Mo | **89 ms, +27 Mo** |
| CSV réaliste 5 000 × 50, champs cités | 3,2 Mo | 203 ms, +56 Mo | — | 239 ms, +28 Mo |
| CSV fabriqué `"\r""";` × 19 999 par ligne | 10 Mo | 380 ms, +97 Mo | — | 1 542 ms, +105 Mo (IMPV-2) |
| CSV fabriqué `""""` × 20 000 par ligne | 9,9 Mo | 231 ms, +52 Mo | — | 586 ms, +69 Mo (IMPV-2) |
| `parseMpx` une ligne de 10 Mo de virgules | 10 Mo | 1 182 ms, +653 Mo | 1 463 ms, +569 Mo | **19 ms, +20 Mo, refus** |
| `parseMpx` une ligne de 52 Mo (documents) | 52 Mo | 5 890 ms, +2 375 Mo | 6 004 ms, +2 375 Mo | **44 ms, +59 Mo, refus** |
| Parcours réel import `.csv` « MPX, » + 10 Mo de virgules | 10 Mo | — | 1 291 ms, +532 Mo | **46 ms, +13 Mo, refus** |
| Parcours réel import `.mpx` 10 Mo, lignes de 100 000 champs | 10 Mo | — | — | 643 ms, +117 Mo (IMPV-1) |
| `parseMpx` 10 Mo, lignes de 100 000 champs | 10 Mo | 626 ms, +176 Mo | — | 781 ms, +169 Mo (IMPV-1) |
| `parseMpx` 52 Mo, lignes de 100 000 champs | 52 Mo | 3 367 ms, +662 Mo | — | 3 128 ms, +667 Mo (IMPV-1) |
| `parseMpx` 52 Mo, lignes de 20 champs | 52 Mo | 3 003 ms, +1 147 Mo | — | 3 294 ms, +1 145 Mo (IMPV-1) |

## Différentiels

| Script | Entrées | Résultat |
|---|---|---|
| `diff-xlsx.mjs 4000 777`, `4000 99`, `4000 31337` (conformes ; `MOD=new`) | 12 000 feuilles, 215 099 lectures (167 099 tronquées) | **0 différence** avec `cb19102`, **0 écart** à l'oracle |
| `FAB=1 diff-xlsx.mjs 4000 2024` (`y:row` et `row` dans l'`extLst` ; enfants étrangers) | 4 000 feuilles, 72 158 lectures | **0 différence** de lecture complète avec `cb19102`, **0 écart** à l'oracle |
| `nested-same.mjs` (`row` non vides de même nom imbriqués, `sheetData` imbriqué) | 2 000 feuilles, 28 901 lectures | 0 écart, 0 différence de lecture complète, aucun `blankTail` faux |
| `ns-cas.mjs` | 12 cas + 3 bornes hors domaine | identiques à `cb19102` (sauf la coupe à intermédiaire, désormais juste) ; bornes hors domaine : `TypeError` |
| `diff-csv.mjs 300000 1`, `300000 777`, `60000 4242 400` | 660 000 entrées | **0 différence** `parseCsv` ; 0 `readTable` (165 000) ; 0 `detectDelimiter` (165 000) |

## Mutations

Script `rv-imp2/mut-rv2.py` : chaque mutation est appliquée seule, puis le fichier est restauré. Contrôle d'égalité après chaque mutation ; `git diff --stat` vide à la fin.

Détecteurs (10 fichiers, 140 tests) : `import-bornes-enregistrement`, `xlsx-lignes-bornees`, `xlsx-sheet`, `csv`, `csv-lecture-lineaire`, `csv-fin-vide`, `csv-tableau-borne`, `imports-planning-bornes`, `imports`, `connectors`.

| Mutation | Résultat |
|---|---|
| NM1 guillemets doublés non décodés (`split('""')` retiré) | **détectée** (5 tests, dont le différentiel de 6 000 entrées et l'aller-retour des connecteurs) |
| NM2 CR seul non rendu en LF dans un champ | **détectée** (2 hors durée : différentiel de 6 000 entrées, champ de 10 Mo) |
| NM3 texte après le guillemet fermant perdu (`"abc"def`) | **détectée** (7) |
| NM4 dernier champ sans fin de ligne perdu (`from < n` retiré) | **détectée** (8) |
| NM5 borne par défaut levée hors lecture bornée (IMP-2 défait) | **détectée** (4, dont import et documents réels) |
| NM6 ligne préfixée non reconnue par la coupe (`name === 'row'`) | **détectée** (1 : test « quel que soit le préfixe ») |
| NM7 expression sans préfixe pour une ligne préfixée (coût seul ; le résultat reste juste par repli sur la lecture complète) | **détectée par la durée** : relancée seule deux fois, « feuille d'un million de lignes (préfixe « x ») » en 9 474 et 8 341 ms, contre 1 793 à 2 451 ms sans mutation |
| NM8 validation de `maxRows` retirée | **détectée** (1) |

Bilan : 8 sur 8. Les 12 mutations de l'auteur (MR3, MR3b, MR4, MI1, MI3, MI8, MX3, MX4, MI2, MI7, MC1, MC2) figurent toutes en échec dans `gen/par1/imp2/mutations2-final.txt` (non rejouées ici).

## Commandes et résultats

| # | Commande | Résultat |
|---|---|---|
| 1 | `git -C <copie> log`, `status`, `diff --stat`, `diff b068103 fc38f92 -- src/core/imports …` (vide), `diff fc38f92..3bf680b` (lu en entier), `show 3bf680b:…` | périmètre et identité de `fc38f92` vérifiés |
| 2 | `npm run typecheck` ; `npm run lint:boundaries` | sorties 0 |
| 3 | `npx vitest run tests/unit` | 113 fichiers ; 1 331 réussis, 5 ignorés |
| 4 | `npx vitest run` des 26 fichiers d'intégration ; puis `documents-export-r41`, `documents-export-vues` | 272 réussis, 25 ignorés ; 16 réussis |
| 5 | `npx vitest run` des trois fichiers de l'assemblage ; `import-bornes-enregistrement --reporter=verbose` | 25 ; 22 réussis |
| 6 | `git archive` `cb19102`, `b068103`, `3bf680b` + esbuild → `old.mjs`, `prev.mjs`, `new.mjs` ; `meas.mjs`, `leak.mjs`, `longfield.mjs`, `perf-csv.mjs` | tableau des mesures |
| 7 | `diff-xlsx.mjs` (4 tirages), `nested-same.mjs`, `ns-cas.mjs`, `diff-csv.mjs` (3 tirages) | tableau des différentiels |
| 8 | Essai temporaire `tests/unit/zz-rv-imp2-essais.test.ts` (non versionné, retiré) | 6 réussis ; parcours réels du tableau |
| 9 | `python3 rv-imp2/mut-rv2.py`, puis NM7 et `xlsx-lignes-bornees` relancés seuls | 8 mutations détectées ; test de durée vert seul |
| 10 | `rm` de l'essai ; `git status --short` ; `git diff --quiet` | vide ; vrai |

## Verdict

**Levée.**

- Les sept constats à traiter par la reprise sont levés et vérifiés par mes propres mesures, différentiels et mutations : IMP-1 à IMP-5, IMP-7 et IMP-8.
  - IMP-1 (bloquant) : un classeur de 47 Ko qui arrêtait le processus est lu en 28 ms par l'import.
  - IMP-2 : le contournement par « MPX, » est refusé en 46 ms.
  - IMP-3 et IMP-4 : plus aucune expression compilée depuis le fichier ; lecture complète identique à `cb19102`.
  - IMP-7 : champ de 10 Mo en 0,1 s au lieu de 1,2 s, résultat identique sur 660 000 entrées.
- Aucune régression trouvée :
  - la règle « nom local `row` » ne rend lisible aucune feuille refusée à raison ;
  - la borne de 100 000 ne casse aucun appelant ;
  - le découpage par tranches est exact.
- Points restants, **non bloquants**, déjà orientés par la coordination :
  - IMP-6 et IMPV-1 (budgets de nœuds et de cellules de l'analyse complète, MPX des documents jusqu'à +1,1 Go) : à ouvrir dans EC-58 ;
  - IMP-9 : chantier M ;
  - IMP-10 : mise à jour d'EC-58 ;
  - informations IMPV-2 à IMPV-6.

Aucune décision métier ni validation officielle n'est prise ici.

## Suites données par la coordination (2026-10-02)

- **Verdict accepté** : levée ; la reprise (`b068103` + `40270d3`) est intégrée dans l'assemblage après un `npm run verify` vert.
- **IMP-6 et IMPV-1** : point ouvert sous son propre nom dans EC-58 (budget d'éléments pour l'analyse complète d'une feuille ; total de cellules et d'enregistrements de la lecture MPX, jusqu'à +1,1 Go pour un MPX de 50 Mio par les documents) ; non bloquant, préexistant ; à traiter par la coordination au prochain passage (lecture commune).
- **IMP-9** : transmis à M (LIV du moment C MC30) : `files.ts` alignera `countRowTags` et `rowsBefore` sur la règle « enfant direct de `sheetData` de nom local `row` ».
- **IMP-10** : EC-58 mis à jour dans le commit d'intégration (MC18-M-5 et MC19-M-8 faits ; restes nommés).
- **IMPV-2** : accepté (coût linéaire et borné sur des fichiers fabriqués ; mémoire divisée par deux sur un fichier réaliste) ; `replaceAll` pour les parties courtes à essayer au prochain passage si un cas réel le justifie.
- **IMPV-3** : noté (aucun cache durable des tableaux lus aujourd'hui ; à garder en tête si un cache d'aperçu est ajouté).
- **IMPV-4, IMPV-6** : aucune action.
- **IMPV-5** : message propre à la lecture MPX (« enregistrement MPX ») au prochain passage, facultatif.
