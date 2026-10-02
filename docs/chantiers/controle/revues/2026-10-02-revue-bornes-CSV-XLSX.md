# Revue indépendante : bornes de lecture CSV et XLSX (MC18-M-5, MC19-M-8)

- Publication : rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- **Date : 2026-10-02**, de 10:13Z à 10:36Z environ.
- **Tête relue : `b068103`** (« Lecture commune : borne de cellules d'un enregistrement CSV (MC18-M-5) et lignes de premier niveau d'une feuille XLSX (MC19-M-8) »), parent `cb19102`. Fichiers : `src/core/imports/csv.ts` (+29 −1), `src/core/imports/xlsx.ts` (+191 −50), `tests/unit/import-bornes-enregistrement.test.ts` (nouveau, +207, 13 tests). UC-06, UC-39 ; écart EC-58.
- **Relecteur** : agent indépendant de la coordination, **lecture seule**. Copie détachée `$SP/rv-par1-imp` (`git rev-parse HEAD` = `b0681037…`). Seules écritures dans la copie : un fichier d'essais non versionné (`tests/unit/zz-rv-imp-essais.test.ts`) et les mutations, toutes retirées. **`git status --short` vide à la fin** (vérifié), `git diff --quiet` vrai. Dépôt principal non touché. Essais hors copie dans `$SP/gen/par1/rv-imp/` (`$SP` = `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad`) ; aucun fichier de plus de 1 Mo laissé.
- **Lu** : `CLAUDE.md` ; ligne EC-58 de `docs/coordination/ECARTS.md` ; revues `2026-10-01-moment-C-MC18-M.md` (MC18-M-5), `2026-10-01-moment-C-MC19-M.md` (MC19-M-8), `2026-10-01-verification-coord-MC19.md`, `2026-10-01-moment-C-MC18-NPG-COORD.md` (MC18-XLSX-2) ; `git diff cb19102..b068103` en entier ; `csv.ts`, `xlsx.ts`, `documents/xml.ts`, `mpx.ts` (en-tête et `parseMpx`), `imports/service.ts` (chargement CSV, MPX, XLSX), `connectors/files.ts` (l. 85-310), `documents/readers.ts` (MPX).
- **Marques** : [V] vérifié ici par commande, mesure ou lecture du code ; [H] hypothèse non vérifiée ; [P] proposition du relecteur.
- **Mesures** : sauf mention « parcours réel », faites dans des processus Node neufs (`node --expose-gc`, Node 22), sur les sources de `cb19102` et de `b068103` extraites par `git archive` et empaquetées par esbuild (`old.mjs`, `new.mjs`) ; pic = `maxRSS` après l'appel moins `maxRSS` après la construction de l'entrée. Machine partagée avec d'autres agents : les durées sont indicatives (rapports de 10 à 1 000, sans ambiguïté).

## Synthèse

1. **CSV (MC18-M-5)** : la borne de 20 000 cellules par enregistrement est exacte, non contournable sur le parcours CSV de l'import et des connecteurs (guillemets, sauts de ligne, BOM, séparateur détecté : [V]), message neutre et numéro de ligne juste [V]. **Mais** l'import envoie à la lecture MPX, **sans borne**, tout texte qui commence par « MPX » suivi d'un caractère, **même un fichier `.csv`** : la même ligne de 10 Mo de virgules y est lue en 1,3 s et +532 Mo par `imports.preview` [V] (IMP-2, préexistant, pas une régression). Le troisième cas de MC18-M-5 (un seul champ de 10 Mo : 1,3 s, +390 Mo) est inchangé [V] (IMP-7).
2. **XLSX (MC19-M-8)** : la règle « `row` enfant direct de `sheetData`, dans son espace de noms » est appliquée de la même façon par la coupe et la lecture complète [V] : 0 différence avec `cb19102` sur 8 000 feuilles conformes (143 367 lectures), 0 écart à l'oracle sur 4 000 feuilles fabriquées. **Mais la résolution des espaces de noms copie toute la portée à chaque élément qui déclare un préfixe** : coût quadratique en temps et en mémoire. **Un classeur de 45 Ko arrête le processus** (tas de 4 Gio épuisé après 34 s) ; un classeur de 17 Ko coûte 5,2 s et +956 Mo à `imports.preview` contre 33 ms et +5 Mo à `cb19102` [V] (**IMP-1, bloquant, régression**). Correctif linéaire essayé : 119 ms et +39 Mo, mêmes résultats sur 6 000 feuilles.
3. **Non-régression** [V] : typage et frontières verts ; `tests/unit` : 110 fichiers, **1 297 réussis, 5 ignorés** ; 26 fichiers d'intégration liés : **272 réussis, 25 ignorés**.
4. **Mutations** : 6 des 7 mutations de l'auteur refaites, 6 détectées ; 6 mutations du relecteur, 3 détectées, **3 survivent** (préfixe non déclaré, profondeur de `closeOf`, entités des URI : IMP-5).

**Verdict : non levée** (IMP-1). Le volet CSV seul serait « levé sous réserves » (IMP-2).

## 1. CSV : exactitude et sécurité

### Appelants de `parseCsv` et `readTable` (tous, `src/`) [V `grep -rn`]

| Appelant | `maxRecords` | Borne de cellules par enregistrement | Remarque |
|---|---|---|---|
| `backend/modules/imports/service.ts:200` (import CSV) | 10 002 (`CSV_MAX_RECORDS`) | **oui** (20 000) | [V] parcours réel : refus avec le message (test de l'auteur) |
| `backend/modules/connectors/files.ts:199` (tableur d'échange CSV, local et WebDAV par `readExchangeBytes`) | 10 002 (`EXCHANGE_MAX_RECORDS`) | **oui** | [V] parcours réel (test de l'auteur) |
| `core/imports/csv.ts:216` `detectDelimiter` (appelé par `service.ts:193` et `files.ts:197`) | non | non | Sur un échantillon de 64 Kio : au plus 65 537 cellules par séparateur essayé. Sans risque |
| `core/imports/csv.ts:260` `readTable` | transmet `opts` | selon l'appelant | **Aucun appelant dans `src/`** (tests seulement). `core/spreadsheets/ods.ts:110` a sa propre fonction `readTable` (XML), sans rapport |
| `core/imports/mpx.ts:199` `parseMpx` | **non** | **non** | Appelé par l'**import** (`service.ts:252`, pour l'extension `.mpx` **ou tout texte qui vérifie `isMpx`** : `/^\uFEFF?MPX[^\r\n]/`, `.csv` compris), par les **documents** (`readers.ts:362` aperçu `.mpx`, `readers.ts:397` `planningOf`, jusqu'à 50 Mio, `package.ts:17`). Voir IMP-2 |

Les connecteurs ne lisent que CSV et XLSX (`exchangeFormat`, `files.ts:85-88`) : leur parcours CSV est entièrement borné [V].

### Points vérifiés

- **Borne exacte** [V] : une cellule n'est créée qu'à un séparateur hors guillemets ou en fin d'enregistrement ; le contrôle suit chaque séparateur. 20 000 cellules lues, 20 001 refusées (test de l'auteur ; mutation MC2 détectée).
- **Guillemets** [V] : séparateurs entre guillemets non comptés (`"` + 50 000 `;` + `"` : lu, une valeur) ; `"";` répété sur 10 Mo : refus en 10 ms, +18 Mo.
- **Sauts de ligne dans un champ** [V] : le message donne la **première ligne physique** de l'enregistrement : `"a\nb\nc";x\n` puis la ligne large → « La ligne 4 » ; fins de ligne CR seules → « La ligne 3 » ; `"x\ny";` en tête de la ligne large → « La ligne 1 » ; mutation RM2 (ligne courante au lieu de `recordLine`) détectée.
- **BOM** [V] : « La ligne 1 », borne inchangée.
- **Séparateur détecté autrement** [V code] : la détection lit 64 Kio sans borne ; la lecture bornée qui suit compte le séparateur retenu. Un séparateur choisi à tort par l'utilisateur fait un seul long champ : cas d'IMP-7, non d'IMP-2.
- **Message** [V] : « La ligne N compte plus de 20 000 valeurs (séparateur : point-virgule) : la limite est de 20 000 par ligne. Vérifiez le séparateur ; sinon, retirez les valeurs ou séparateurs en trop. » ; détails `{ line, maxRecordCells }`. **Aucun contenu du fichier** (modèle fixe ; test « secret »).
- **Choix « borne seulement en lecture bornée »** : sûr pour les connecteurs ; **pas pour l'import**, à cause du parcours MPX (IMP-2). La justification écrite dans le code (« lecture MPX, bornée par ses propres règles et qui signale ses coupes, MC14-R-1 ») est inexacte pour la mémoire : les bornes MPX (`maxFields`, `maxCells`…) s'appliquent **après** que `parseCsv` a lu tous les enregistrements [V code `mpx.ts:199-200`, mesure].

## 2. XLSX : espaces de noms, exactitude, coût

### Règle d'espace de noms (cas écrits à la main, `ns-cas.mjs`) [V]

Lecture complète, puis coupe à `maxRows: 1` ; « T » = `truncated`.

| Cas | `cb19102` | `b068103` | Coupe `cb19102` | Coupe `b068103` |
|---|---|---|---|---|
| espace par défaut sur la racine | 1,2 | 1,2 | 1 T | 1 T |
| défaut redéclaré sur un élément intermédiaire (`<wrap xmlns="urn:o">`) | 1,2 | 1,2 | **erreur** « Balise fermante inattendue </worksheet> » | 1 T (MC18-XLSX-2 (2) réglé) |
| `x:sheetData`, lignes `x:row` (préfixe déclaré) | 1,2 | 1,2 | 1 T | 1 T |
| préfixe `x:` non déclaré partout | 1,2 | 1,2 | 1 T | 1 T |
| `x:sheetData` non déclaré, lignes sans préfixe | 1,2 | **aucune** | 1 T | aucune, T |
| sans déclaration, une ligne `x:row` non déclarée | 1,2 | **2** | 1 T | 2 |
| `xmlns=""` sur `sheetData` | 1,2 | 1,2 | 1 T | 1 T |
| `y:sheetData` d'un autre espace, lignes principales | 1,2 | **aucune** | 1 T | aucune, T |
| URI écrite avec entité (`http&#58;//…`) | 1,2 | 1,2 | 1 T | 1 T |
| ligne qui redéclare le défaut (`<row xmlns="urn:o">`) | 1,2 | **1** | 1 T | 1 |
| Strict (`http://purl.oclc.org/ooxml/spreadsheetml/main`) | 1,2 | 1,2 | 1 T | 1 T |
| feuille sans espace, ligne déclarant l'espace principal | 1,2 | **1** | 1 T | 1 |

La règle est **juste au sens des espaces de noms XML** (préfixe par défaut, redéclaration intermédiaire, `sheetData` préfixé, préfixe non déclaré traité comme un espace à part, entités décodées) et **identique entre coupe et lecture complète**. Elle change la **lecture complète** des feuilles non conformes : des lignes y sont désormais **ignorées sans message**, alors que `cb19102` les lisait (IMP-4).

### Différentiel ancien / nouveau (`diff-xlsx.mjs`) [V]

Générateur de feuilles : préfixes `''`, `x:`, `ss:`, `_p:`, `a.b:` ; Strict ; sans déclaration ; `sheetData` préfixé ; lignes sous un autre préfixe du même URI, ou redéclarant le défaut au même URI ; `mc:Ignorable`, `x14ac:dyDescent` ; lignes auto-fermées, sans `r`, numéros sautés ; cellules `v`, `s`, `inlineStr`, `f`, `b`, `e`, `str`, dates, références illisibles ; commentaires, CDATA et instructions (dont `<!-- </sheetData> -->`) avant, entre lignes, entre cellules et dans un texte en ligne ; `extLst` de ligne ; après `sheetData` : fusions, contrôles ancrés par `xdr:row`, `extLst` avec `xm:f` ; déclaration, BOM, `<?xml-stylesheet?>`. Toutes les bornes de 0 à n + 2, plus la lecture sans borne.

| Jeu | Feuilles | Lectures (dont tronquées) | Différences `cb19102` / `b068103` | Écarts à l'oracle (lecture complète tronquée) |
|---|---|---|---|---|
| conformes, graine 777 | 4 000 | 71 716 (55 716) | **0** | **0** |
| conformes, graine 99 | 4 000 | 71 651 (55 651) | **0** | **0** |
| fabriquées (`y:row` et `row` imbriqués dans l'`extLst` des lignes ; enfants étrangers de `sheetData`), graine 2024 | 4 000 | 72 158 (56 158) | (non comparé : MC19-M-8 voulu) | **0** (bornes au moins égales au nombre d'enfants étrangers) |

Un premier tirage (3 000 feuilles) montrait des différences : elles venaient de mon générateur, qui plaçait une ligne `k:row` déclarant l'espace principal dans une feuille sans espace de noms (cas non conforme du tableau ci-dessus). Avec l'option `maxRows` plus petite que le nombre d'enfants étrangers, la garde de l'auteur coupe et annonce `truncated` : c'est voulu.

### Feuilles fabriquées qui font exploser le coût (IMP-1, IMP-3)

Voir le tableau des mesures. En résumé :

- **IMP-1** : `withDecls` fait `new Map(scope)` pour chaque élément qui porte une déclaration `xmlns`. La coupe garde la portée de chaque élément ouvert (`open`) et `sheetDataOf` celle de chaque ancêtre (`stack`) : avec d éléments imbriqués déclarant chacun un préfixe, d²/2 entrées **retenues**. `sheetRows` et la coupe copient aussi la portée de `sheetData` pour **chaque ligne** qui déclare un préfixe : n × k copies. Le cas est accessible par l'import, les connecteurs (avec ou sans coupe) et, sans coupe, par les modèles de classeurs de L (`xlsx-template.ts:255`) [H pour ce dernier : non exécuté].
- **IMP-3** : `closeOf` compile une expression régulière par nom d'élément enfant de `sheetData` (cache de 64 entrées jamais vidé).

### Limite (1) de l'auteur : `row` imbriqués en grand nombre dans une ligne

[V] Ce n'est **pas une nouvelle classe** : 5 millions de `y:row` dans une ligne (40 Mo) coûtent 4,3 s et +890 Mo avec `b068103`, comme 5 millions de `y:foo` avec `cb19102` (4,0 s, +889 Mo). Le refus rapide de `cb19102` pour `y:row` était fortuit et donnait un message faux (« Balise fermante inattendue </sheetData> », donc « classeur illisible »). La classe préexistante est « nombre d'éléments d'une feuille non borné dans l'analyse complète » ; une partie de 64 Mo de `<a/>` ferait environ 16 millions d'éléments, soit environ 2,8 Go [H, extrapolation linéaire de la mesure à 5 millions]. **Pas de bloquant** pour cette limite (IMP-6).

## 3. Non-régression [V]

| Commande (copie à `b068103`, `env.sh` chargé) | Résultat |
|---|---|
| `npm run typecheck` | sortie 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », sortie 0 |
| `npx vitest run tests/unit` | **110 fichiers, 1 297 réussis, 5 ignorés** (1 302), 73,6 s, sortie 0 |
| `npx vitest run` sur les 26 fichiers de `ls tests/integration \| grep -i -E "import\|connect\|plan\|xlsx\|csv\|format"` : `connectors-access`, `-caldav`, `-formats`, `-mail`, `-webdav`, `-xlsx-long`, `connectors`, `extensions-formats`, `formats-binaires`, `-classeurs`, `-dotx`, `-libreoffice`, `-macros`, `-mission3-relance2`, `-odf`, `-pdf`, `-pieces`, `-planning-export`, `-plat`, `-presentations`, `-robustesse`, `-rtf`, `imports-bornes-csv`, `imports-formats-extra`, `imports-utf16`, `imports` | **26 fichiers, 272 réussis, 25 ignorés** (297), 32,3 s, sortie 0 |

Ni e2e ni `npm run verify` (consigne). Aucun test n'a échoué ; aucun relancement nécessaire.

## Constats

| Id | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| **IMP-1** | **bloquant** (régression, EC-58) | **Coût quadratique de la résolution des espaces de noms.** `withDecls` (`xlsx.ts`) copie toute la portée (`new Map(scope)`) pour chaque élément qui déclare un préfixe ; la coupe (`open`) et `sheetDataOf` (`stack`) retiennent ces copies sur toute la profondeur ; `sheetRows` et la coupe recopient la portée de `sheetData` pour chaque ligne qui déclare un préfixe. [V] d éléments imbriqués avant `sheetData`, chacun avec `xmlns:qN` : d = 5 000 (134 Ko) **3,8 s, +1 070 Mo** (`cb19102` : 23 ms, +9 Mo) ; d = 10 000 (269 Ko, 26 Ko compressés) **25,9 s, +4 133 Mo** ; d = 17 000 (465 Ko, **45 Ko compressés**) avec un tas de 4 Gio : **« JavaScript heap out of memory », processus arrêté après 34 s** (`cb19102` : 65 ms, +18 Mo). **Parcours réels** (essai temporaire) : classeur de **17 810 octets** (d = 6 000) : `imports.preview` **5 202 ms, +956 Mo** (`cb19102` : 33 ms, +5 Mo) ; connecteur `readExchangeBytes` **3 008 ms, +693 Mo** (`cb19102` : 8 ms). k = 10 000 préfixes sur la racine et 10 000 lignes déclarant chacune un préfixe (875 Ko, 128 Ko compressés) : **26,9 s** de calcul (`cb19102` : 134 ms). [H] Le processus principal d'Electron a un tas V8 plafonné à 4 Gio (compression des pointeurs) : le cas d = 17 000 l'arrêterait | [P] Ne jamais copier la portée : portée chaînée (déclarations propres + parent), aplatie **une seule fois** à `sheetData` ; pour chaque enfant, chercher son préfixe dans ses propres déclarations, puis dans la portée aplatie. Essayé hors copie (`rv-imp/correctif-propose-ns.diff`, 106 lignes de diff) : d = 17 000 **119 ms, +39 Mo** ; k = n = 10 000 **203 ms** ; différentiel 3 000 feuilles conformes : 0 différence avec `cb19102`, 0 écart à l'oracle ; 3 000 fabriquées : 0 écart ; cas d'espaces de noms identiques à `b068103`. **Ou, plus simple** : ne pas filtrer par espace de noms (enfants directs de `sheetData` de nom local `row`, comme la lecture complète de `cb19102`) ; plus aucune portée à tenir (règle également IMP-4). Ajouter un test : d = 17 000 sous une seconde, et k × n |
| **IMP-2** | **majeur** (non régressif ; MC18-M-5 contournable dans l'import) | **La lecture MPX lit sans borne.** L'import envoie à `parseMpx` tout texte qui vérifie `isMpx` (`service.ts:233`, avant la détection du séparateur, l. 191-193), **y compris un `.csv` commençant par « MPX, »** ; `parseMpx` appelle `parseCsv(src, delimiter)` sans `maxRecords` ni `maxRecordCells` (`mpx.ts:199`). [V] Parcours réel : `contourne.csv` = « MPX,Outil,4.0,ANSI » + 10 Mo de virgules → `imports.preview` **1 291 ms, +532 Mo**, aucun refus de borne (format « mpx », problèmes « Aucune table lisible… »). Mesure directe : `parseMpx` 10 Mo 1,4 s, +569 Mo (`cb19102` : +619 Mo) ; **52 Mo (borne des documents, 50 Mio) : 6,0 s, +2 375 Mo** (aperçu `.mpx` et `planningOf`, `readers.ts:362, 397`). Le commentaire de `parseCsv` et le message du commit (« lecture MPX bornée par ses propres règles ») sont inexacts pour la mémoire | [P] Passer une borne explicite dans `parseMpx` : `parseCsv(src, delimiter, { maxRecordCells: 100_000 })` (au-dessus des 30 001 champs du test MC14-R-1 ; aucun MPX réel n'en approche), le refus `VALIDATION` remonterait par l’import et les documents comme les autres refus [H, non essayé]. Mieux : borne **par défaut pour tout appel**, levée seulement par un `maxRecordCells` explicite (la détection lit 64 Kio, la lecture linéaire d'EC-57 passerait `Infinity`). Corriger le commentaire. Test : `.csv` « MPX, » + 10 Mo de virgules refusé tôt par `imports.preview` |
| **IMP-3** | mineur (fichiers fabriqués ; coût borné) | **Une expression régulière compilée par nom d'élément** (`closeOf`, cache `closeRes` de 64 entrées, jamais vidé). [V] (a) 10 100 enfants de `sheetData` aux noms distincts de 3 150 caractères (64 Mo) : **5,4 s, +492 Mo** (`cb19102` : 0,35 s, +67 Mo) ; 20 000 noms courts : 370 ms (39 ms). (b) Un nom d'enfant de 100 000 caractères : `SyntaxError: Invalid regular expression … too large` ; l'import le rend en « n'est pas un classeur XLSX lisible » (détail : la source de l'expression, donc le nom lu dans le fichier) alors que `cb19102` lisait la feuille (1 ligne). (c) Après un fichier de 60 noms de 30 000 caractères : **+65 Mo retenus** pour toute la vie du processus ; une fois le cache rempli par des noms étrangers, `row` n'y entre plus et chaque ligne recompile son expression | [P] Ne pas compiler par nom : parcourir avec `TAG` et compter la profondeur par égalité de nom ; ou refuser la coupe (`null`) au-delà d'un nom de 256 caractères ; ne mettre en cache que `row` et le nom de `sheetData`, ou borner le cache par la longueur cumulée des sources |
| **IMP-4** | mineur (fichiers non conformes) | **La lecture complète ignore désormais en silence des lignes que `cb19102` lisait** : ligne qui redéclare l'espace par défaut, `x:sheetData` non déclaré avec lignes sans préfixe (0 ligne au lieu de 2), feuille sans espace de noms dont une ligne déclare l'espace principal, `sheetData` d'un autre espace (tableau du point 2). Aucun `issue` n'est produit, contrairement à la règle « jamais en silence » de `csv.ts`. MC19-M-8 ne demandait que les lignes **de premier niveau** ; le filtrage par espace de noms n'était pas requis. [V] 0 différence sur 8 000 feuilles conformes : seuls des fichiers non conformes changent | [P] Soit compter les enfants directs de nom local `row` (comportement de `cb19102` en lecture complète, et fin d'IMP-1), soit garder la règle et produire un `issue` par enfant de `sheetData` ignoré (« élément ignoré : … », sans contenu) |
| **IMP-5** | mineur (tests) | **Trois mutations survivent aux 8 fichiers de tests concernés (69 tests)** : RM3 (préfixe non déclaré traité comme l'espace vide), RM4 (`closeOf` sans profondeur : résultat identique par repli sur la lecture complète, coût seul), RM6 (entités des URI non décodées). Aucun test ne garde IMP-1 ni IMP-3 | [P] Cas « `x:sheetData` non déclaré + lignes sans préfixe » et « URI avec `&#58;` » dans le test des espaces de noms ; ligne contenant une `row` non vide de même nom dans son `extLst`, au-delà de la borne, avec contrôle de durée ; tests de coût d'IMP-1 (et d'IMP-3 si corrigé) |
| **IMP-6** | information | **Limite (1) confirmée, non régressive** : 5 M `y:row` dans une ligne (40 Mo) : 4,3 s, +890 Mo, comme 5 M `y:foo` à `cb19102` (4,0 s, +889 Mo) ; 1 M : 0,7 s, +202 Mo (auteur : 746 ms, 359 Mo). Le refus rapide d'avant était fortuit (message faux). Classe préexistante : nombre d'éléments d'une feuille non borné en analyse complète (64 Mo de `<a/>` : environ 2,8 Go [H]) | [P] Budget de nœuds dans `parseXml` pour les feuilles (comme le « budget de nœuds des paquets » des documents), proportionnel à `maxCells` ; point à ouvrir dans EC-58 sous un nom propre, pas un bloquant ici |
| **IMP-7** | information | **MC18-M-5 n'est traité que pour sa première mesure.** [V] Limite (2) : 524 lignes de 20 000 cellules (10 Mo) : 0,54 s et +145 Mo, avant comme après (moitié de la ligne unique d'avant : 291 Mo) ; la borne ne borne pas le total. Troisième cas de MC18-M-5 : **un seul champ de 10 Mo** (guillemet jamais refermé, ou texte sans séparateur) : 1,3 s et +390 Mo, **inchangé** (cause : `cell += ch` caractère par caractère, chaînes concaténées). Limite (3) (en-tête de plus de 20 000 colonnes : nouveau message) : [V code], sans conséquence | [P] Accumuler un champ par tranches (`text.slice(début, i)`, segments entre guillemets doublés) au lieu de `cell += ch` ; écrire dans EC-58 : « MC18-M-5 fait pour les cellules d'un enregistrement (CSV de l'import et des connecteurs) ; restent le parcours MPX (IMP-2) et le champ unique de 10 Mo » |
| **IMP-8** | information | **MC18-XLSX-2 (3) non traité, et son comportement change** : `maxRows: NaN` donnait 0 ligne et `truncated` à `cb19102` ; il **lit toute la feuille** sans borne à `b068103` (`rows > NaN` toujours faux) [V]. 1,5 et −1 : inchangés. Appelants à borne constante | [P] `Number.isInteger(maxRows) && maxRows >= 0`, sinon `TypeError` (ou option ignorée, mais écrit) |
| **IMP-9** | information (chantier M) | **Limite (4)** [V code `files.ts:131-152`] : `rowsBefore` et `countRowTags` comptent encore tout `…:row`, imbriqués compris. Effets prudents : une feuille peut être jugée « non petite » et lue coupée ; la reprise après la borne de cellules peut ne pas converger et rendre le refus d'origine (16 essais au plus). Fichiers fabriqués | Demande à M : même règle que `readSheet` (enfants directs de `sheetData`) |
| **IMP-10** | information (vérité du compte rendu) | « Parité annoncée sur 16 000 feuilles » : le commit dit « 16 000 **lectures** de feuilles conformes ». « 7 mutations sur 7 » : [V] pour les 6 refaites (fichier `gen/par1/mut/resultats.txt` cohérent). « 1 297 réussis, 5 ignorés » : [V]. Mesures CSV et limite (1) : [V] ordre de grandeur. « MC18-XLSX-2 (2) réglé au passage » : [V]. Le commit ne met à jour ni `ECARTS.md` (EC-58 dit encore « Reste : MC18-M-5 ») ni `STATUS.md` | Écrire « lectures » ; mettre EC-58 à jour avec les suites de cette revue |

## Mesures avant / après

Toutes [V]. « Parcours réel » : essai vitest temporaire passant par `imports.preview` ou `readExchangeBytes` ; colonne `cb19102` obtenue en remettant temporairement `xlsx.ts` de `cb19102` dans la copie (puis restauré).

| Cas | Taille | `cb19102` | `b068103` | Constat |
|---|---|---|---|---|
| CSV, une ligne de 10 485 760 `;`, `readTable` borné (10 002) | 10 Mo | 595 ms, +291 Mo, « sans en-tête » | **9 ms, +16 Mo, refus** | MC18-M-5 réglé pour ce cas |
| CSV, `"";` répété | 10 Mo | — | 10 ms, +18 Mo, refus | guillemets comptés |
| CSV, 524 lignes de 20 000 cellules | 10 Mo | 464 ms, +145 Mo | 539 ms, +145 Mo | IMP-7 |
| CSV, 5 242 lignes de 2 000 cellules | 10 Mo | 428 ms, +168 Mo | 445 ms, +171 Mo | IMP-7 |
| CSV, un champ de 10 Mo (guillemet jamais refermé) | 10 Mo | 1 283 ms, +388 Mo | 1 312 ms, +390 Mo | IMP-7 |
| CSV, un champ de 10 Mo sans séparateur | 10 Mo | 1 295 ms, +393 Mo | 1 290 ms, +391 Mo | IMP-7 |
| `parseMpx`, « MPX, » + 10 Mo de virgules | 10 Mo | 1 377 ms, +619 Mo | 1 463 ms, +569 Mo | IMP-2 |
| **Parcours réel** `imports.preview` d'un `.csv` « MPX, » + 10 Mo de virgules | 10 Mo | — | **1 291 ms, +532 Mo**, aucun refus de borne | IMP-2 |
| `parseMpx` 52 Mo (borne des documents) | 52 Mo | même code | **6 004 ms, +2 375 Mo** | IMP-2 (préexistant) |
| XLSX, d = 2 000 éléments imbriqués déclarant un préfixe, `maxRows` 10 002 | 53 Ko | 9 ms, +3 Mo | 528 ms, +137 Mo | IMP-1 |
| idem d = 5 000 | 134 Ko | 23 ms, +9 Mo | **3 816 ms, +1 070 Mo** | IMP-1 |
| idem d = 5 000, sans `maxRows` (lecture complète seule) | 134 Ko | 38 ms, +9 Mo | 1 874 ms, +554 Mo | IMP-1 |
| idem d = 10 000 (26 Ko compressés) | 269 Ko | 38 ms, +13 Mo | **25 854 ms, +4 133 Mo** | IMP-1 |
| idem d = 13 000, tas de 4 Gio | 353 Ko | — | 35 945 ms, +3 638 Mo | IMP-1 |
| idem d = 17 000, tas de 4 Gio (45 Ko compressés) | 465 Ko | 65 ms, +18 Mo | **processus arrêté** (« heap out of memory », 34 s) | IMP-1 |
| **Parcours réel** `imports.preview`, d = 6 000, classeur de 17 810 o | 161 Ko | 33 ms, +5 Mo | **5 202 ms, +956 Mo** | IMP-1 |
| **Parcours réel** connecteur `readExchangeBytes`, même classeur | 161 Ko | 8 ms, +0 Mo | **3 008 ms, +693 Mo** | IMP-1 |
| XLSX, k = 5 000 préfixes sur la racine × 5 000 lignes qui en déclarent un, `maxRows` | 435 Ko | 77 ms, +22 Mo | 6 035 ms, +48 Mo | IMP-1 |
| idem, sans `maxRows` | 435 Ko | 98 ms | 3 047 ms | IMP-1 |
| idem k = n = 10 000, `maxRows` (128 Ko compressés) | 875 Ko | 134 ms, +40 Mo | **26 923 ms**, +132 Mo | IMP-1 |
| **Correctif proposé** (portée chaînée) : d = 17 000 ; k = n = 10 000 | | | 119 ms, +39 Mo ; 203 ms, +48 Mo | IMP-1 [P] |
| XLSX, 1 ligne contenant 1 M `y:row` | 8 Mo | 52 ms, refus « Balise fermante inattendue » | 705 ms, +202 Mo, lue | IMP-6 |
| idem 1 M `y:foo` | 8 Mo | 1 019 ms, +203 Mo | 916 ms, +204 Mo | IMP-6 |
| idem 5 M `y:row` | 40 Mo | 145 ms, refus | 4 294 ms, +890 Mo | IMP-6 |
| idem 5 M `y:foo` | 40 Mo | 4 048 ms, +889 Mo | 4 145 ms, +891 Mo | IMP-6 |
| XLSX conforme, 10 000 lignes × 50 colonnes, `maxRows` | 13,4 Mo | 1 684 ms, +407 Mo | 1 840 ms, +408 Mo | +9 %, sans effet |
| idem sans `maxRows` | 13,4 Mo | 1 590 ms, +406 Mo | 1 649 ms, +406 Mo | — |
| XLSX, 1,1 M lignes, `maxRows` | 92 M caractères | 251 ms, +46 Mo | 203 ms, +47 Mo | — |
| XLSX, 5 M `<row/>`, `maxRows` | 30 Mo | 158 ms, +42 Mo | 180 ms, +43 Mo | — |
| XLSX, 1 M `y:row` enfants de `sheetData` | 8 Mo | 63 ms (comptés comme lignes) | 59 ms, coupe par la garde | voulu |
| XLSX, 20 000 enfants aux noms distincts | 338 Ko | 39 ms, +11 Mo | 370 ms, +37 Mo | IMP-3 |
| XLSX, 10 100 enfants aux noms distincts de 3 150 caractères | 64 Mo | 348 ms, +67 Mo | **5 356 ms, +492 Mo** | IMP-3 |
| XLSX, 60 noms de 30 000 caractères : tas retenu après l'appel | 3,6 Mo | 0 Mo | **+65 Mo** (cache) | IMP-3 |
| XLSX, un nom d'enfant de 100 000 caractères | 6 Mo | lue (1 ligne) | `SyntaxError` « Regular expression too large » | IMP-3 |

## Mutations

Script `rv-imp/mut-rv.py` : chaque mutation appliquée seule à la copie, tests lancés, fichier restauré (contrôle d'égalité après chaque mutation ; `git diff --stat` vide à la fin). Détecteurs : `import-bornes-enregistrement`, `xlsx-lignes-bornees`, `xlsx-sheet`, `csv`, `csv-lecture-lineaire`, `csv-fin-vide`, `csv-tableau-borne`, `imports-planning-bornes` (8 fichiers, 69 tests).

| Mutation | Origine | Résultat |
|---|---|---|
| MC1 refus de la borne CSV retiré | auteur | **détectée** (5 tests, dont import et connecteur réels) |
| MC2 `>` au lieu de `>=` | auteur | **détectée** (2) |
| MC3 borne toujours active (même sans `maxRecords`) | auteur | **détectée** (3 : MPX à 30 000 champs, lecture linéaire d'EC-57, nouveau test) |
| MX2 espace de noms ignoré | auteur | **détectée** (2) |
| MX3 garde des enfants étrangers retirée | auteur | **détectée** (1 ; durée 2 660 ms et contenu) |
| MX4 coupe refermant seulement `sheetData` et la racine | auteur | **détectée** (1) |
| RM1 coupe sans espace de noms, lecture complète inchangée | relecteur | **détectée** (1) |
| RM2 ligne du refus CSV = ligne courante au lieu de la première ligne de l'enregistrement | relecteur | **détectée** (1) |
| RM3 préfixe non déclaré = espace vide | relecteur | **survit** (IMP-5) |
| RM4 `closeOf` sans profondeur | relecteur | **survit** (IMP-5 ; résultat identique par repli, coût seul) |
| RM5 déclarations propres des lignes ignorées | relecteur | **détectée** (1) |
| RM6 entités des URI d'espace de noms non décodées | relecteur | **survit** (IMP-5) |

Bilan : auteur 6 sur 6 refaites détectées (MX1 non refaite) ; relecteur 3 sur 6.

## Commandes et résultats

| # | Commande | Résultat |
|---|---|---|
| 1 | `git -C <copie> log`, `status --short`, `diff --stat` et `--numstat cb19102..b068103`, `diff cb19102..b068103 -- src/`, `show cb19102:src/core/imports/xlsx.ts`, `log -1 --format=%B b068103` | 3 fichiers, 427 insertions, 51 suppressions ; copie propre au départ |
| 2 | `npm run typecheck` ; `npm run lint:boundaries` (`rv-imp/typecheck.log`, `boundaries.log`) | sorties 0 |
| 3 | `npx vitest run tests/unit` (`rv-imp/unit.log`) | 110 fichiers ; 1 297 réussis, 5 ignorés |
| 4 | `npx vitest run` des 26 fichiers d'intégration (`rv-imp/integ.log`) | 26 fichiers ; 272 réussis, 25 ignorés |
| 5 | `git archive cb19102 src` et `git archive b068103 src` → `rv-imp/old`, `rv-imp/new` ; `esbuild … --bundle --platform=node --format=esm` → `old.mjs`, `new.mjs` | modules de mesure |
| 6 | `node --expose-gc rv-imp/meas.mjs <old\|new> <cas> '<json>'` (cas `csv-line`, `csv-lines`, `csv-quoted`, `mpx-line`, `ns-deep`, `ns-quad`, `nested-rows`, `rows`, `empty-rows`, `foreign`, `distinct`) ; `--max-old-space-size=4096` pour d = 13 000 et 17 000 (`deep17k.log`) ; `leak.mjs`, `longfield.mjs` | tableau des mesures |
| 7 | `node rv-imp/diff-xlsx.mjs 4000 777` ; `… 4000 99` ; `FAB=1 … 4000 2024` | 0 différence, 0 écart à l'oracle (tableau du point 2) |
| 8 | `node rv-imp/ns-cas.mjs` | tableau des espaces de noms |
| 9 | Essais temporaires `tests/unit/zz-rv-imp-essais.test.ts` (non versionné), puis même essai XLSX avec `xlsx.ts` de `cb19102` remis temporairement (`essais.log`, `essais-old.log`, `essais-out.txt`) | 4 réussis ; parcours réels du tableau ; messages CSV (lignes 4, 3, 1, 1) |
| 10 | `python3 rv-imp/mut-rv.py` (`mut-rv.log`) | 12 mutations ; voir tableau |
| 11 | Correctif d'IMP-1 essayé hors copie (`rv-imp/fix`, `fix.mjs`, `correctif-propose-ns.diff`) ; `MOD=fix` pour `meas.mjs`, `diff-xlsx.mjs` (3 000 + 3 000 feuilles), `ns-cas.mjs` | 119 ms au lieu de l'arrêt ; 0 différence ; cas identiques |
| 12 | `rm` de l'essai temporaire ; `git -C <copie> status --short` ; `git diff --quiet` | vide ; vrai |

## Verdict

**Non levée.**

- **IMP-1 (bloquant)** : `b068103` introduit un coût quadratique : un classeur de 45 Ko arrête le processus avec un tas de 4 Gio, un classeur de 17 Ko coûte 5 s et près d'1 Go à l'import, là où `cb19102` répondait en quelques dizaines de millisecondes. C'est exactement la classe de risque qu'EC-58 doit fermer. Le correctif est petit et a été essayé : portée chaînée aplatie une fois, ou abandon du filtrage par espace de noms (qui règle aussi IMP-4).
- **Volet CSV (MC18-M-5)** : exact et sûr sur les parcours CSV de l'import et des connecteurs ; il serait **« levé sous réserves »** seul. Réserve **IMP-2 (majeur)** : la borne se contourne dans l'import par un fichier qui commence par « MPX, » (+532 Mo mesurés par `imports.preview`), et les documents lisent 50 Mio sans borne (+2,4 Go). IMP-7 : le champ unique de 10 Mo reste à +390 Mo.
- **Volet XLSX (MC19-M-8)** : la règle est juste et la coupe identique à la lecture complète (0 différence sur 8 000 feuilles conformes, 0 écart sur 4 000 fabriquées) ; MC18-XLSX-2 (2) est réglé. Une fois IMP-1 corrigé, il pourrait être **levé sous réserves** d'IMP-3, IMP-4 et IMP-5.
- La limite (1) n'est pas une régression (IMP-6) et ne justifie pas de bloquant.

Aucune décision métier ni validation officielle n'est prise ici.

## Suites données par la coordination (2026-10-02)

- **Verdict accepté** : non levée ; `b068103` n'est **pas intégré**. Le travail est renvoyé à son auteur (agent de la coordination) avec les choix suivants (R-42, réversibles) ; une nouvelle vérification indépendante précédera toute intégration.
- **IMP-1 et IMP-4** : abandon du filtrage par espace de noms : une ligne est un enfant direct de `sheetData` de nom local `row` (tout préfixe), même règle pour la coupe et la lecture complète (comportement de `cb19102` en lecture complète) ; les `row` imbriqués dans une ligne ou son `extLst` ne comptent jamais (MC19-M-8). Tests de coût demandés (d = 17 000 sous une seconde ; k × n).
- **IMP-2** : borne de cellules par enregistrement par défaut pour tout appel de `parseCsv` (20 000 en lecture bornée, 100 000 sinon, au-dessus des 30 001 champs de MC14-R-1), levée seulement par une option explicite ; commentaire corrigé ; test du `.csv` commençant par « MPX, » refusé tôt par `imports.preview`.
- **IMP-3** : aucune expression régulière compilée par nom lu dans le fichier, aucun cache qui grossit avec le fichier, aucun nom lu dans un message.
- **IMP-5** : tests manquants ajoutés avec la reprise.
- **IMP-6** : point ouvert sous son propre nom dans EC-58 (budget de nœuds pour l'analyse complète d'une feuille), non bloquant.
- **IMP-7** : accumulation par tranches demandée seulement si elle est simple et sans risque ; sinon limite écrite dans EC-58.
- **IMP-8** : `maxRows` validé (entier positif ou nul).
- **IMP-9** : transmis à M à sa prochaine livraison (`files.ts` : même règle que `readSheet`).
- **IMP-10** : EC-58 mis à jour après la levée ; « lectures » au lieu de « feuilles » dans le prochain message de commit.
- **Suite du 2026-10-02 (11:4xZ)** : reprise vérifiée, **levée** (`revues/2026-10-02-revue-bornes-CSV-XLSX-levee.md`) ; intégrée (`3ad2a46`, `46a3efd`).
