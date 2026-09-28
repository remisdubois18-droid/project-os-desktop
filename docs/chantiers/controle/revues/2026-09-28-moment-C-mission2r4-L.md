# Revue indépendante — chantier L (Formats), relance 4 de la mission 2

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit, aucun push, aucun message à une
  session. Aucun modèle d'IA ni service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - `git fetch origin` au début : tête `1379374` ; la coordination a signalé `ee73e78` à 19:42Z ; **tête revue :
    `ee73e78`** (`git fetch origin` refait avant de conclure : 20:32Z, elle n'a pas bougé depuis `ee73e78`).
  - Relance : `2c85fd3` (fusion de l'assemblage `a5ba245`), `16888d3` (accusé LIV-20260928-1930-L), `1379374`
    (corrections et tests), `d9c5328` (limites déclarées, matrice, trois tests), `ee73e78` (compte rendu).
  - **`git diff 1379374 ee73e78 --stat` : pas seulement la fiche** (demande de la coordination) : 4 fichiers,
    `docs/chantiers/L-formats.md` (compte rendu), `docs/formats/MATRICE.md` (régénérée), `src/core/formats/documents.ts`
    (textes des limites `OOXML_ACTIVE` et `METADATA_LIMITS` seulement, aucune logique) et
    `tests/unit/formats-robustesse-4.test.ts` (trois tests ajoutés). [lu] Tout est compris dans la fusion vérifiée.
  - Code propre à la relance : `git diff 16888d3 ee73e78`, 14 fichiers (9 sources, 3 tests, 2 documents). Toute la
    mission 2 : `git diff a5ba245...ee73e78`, 48 fichiers.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : `a5ba245` au début, **`108b637`** (relance 5 de K intégrée), puis
  **`b4aaa31`** (relance 4 de N, relance 6 de M) pendant la revue. Aucun fichier commun entre `git diff a5ba245 b4aaa31`
  et L.
  - Sur la tête finale **`b4aaa31`** (message de la coordination : la fusion étant faite sur `108b637`, `git merge-tree`
    et le contrôle des chevauchements suffisent) : `git merge-tree --write-tree` avec `ee73e78` sans conflit (arbre
    `2f44d24`), `--chantier L` et `--statique` : « aucun chevauchement trouvé » ; en plus, essais d'extension X1 à X9 et
    `extensions-formats.test.ts` rejoués sur la fusion `b4aaa31` + L (16 réussis). `npm run verify` non relancé sur
    `b4aaa31` + L.
  - **Fusion à blanc `108b637` + `ee73e78`** (`git merge --no-edit`, commit local `c6052f2` dans une copie détachée,
    sans conflit) : `npm run verify` complet **vert**.
  - Autres branches (fin de revue, contrôle `--chantier L` depuis `b4aaa31`) : K `f948956`, M `b7be10e` (intégrée),
    N `36d2ed1`.
- Référentiel : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r3-L.md` (tête `3b76bcc`,
  M2R3-L-1 à M2R3-L-9) et ses 126 essais ; LIV-20260928-1930-L (texte de la demande) ; fiche de L, « Mission 2 —
  relance 4 » (compte rendu de 19:41Z) ; `docs/conception/FORMATS.md`, `docs/formats/MATRICE.md`, `docs/CONTRACTS.md`,
  `docs/coordination/ECARTS.md` (EC-31, EC-49), registre.
- Méthode :
  - copies détachées `scratchpad/rv-l-m2r4-*` (tête ; fusion ; deux copies de mutations ; assemblage seul pour les
    témoins et le contrôle), liées au `node_modules` du dépôt, supprimées à la fin ;
  - lecture du diff et du code ; `git grep` des appels `parseXml` de `src/` ; balayage des 128 expressions rationnelles ;
  - **rejeu des 126 essais** de la revue précédente : tels quels (contrôle croisé), puis 17 essais inversés (les 14
    « DÉFAUT » de la partie T : T1a à T1f, T3a à T3c, T4a, T8a à T8d ; X7, X8 ; X9 assorti de son attente), T1g adapté ;
    **15 essais nouveaux** (partie U) ; fichier `gen/essais-2026-09-28-mission2r4-L.test.ts.txt` (141 essais) ;
  - bombes en processus séparé (génération dans un processus, mesure dans un autre ; tas plafonné à 2 048 Mo, délai de
    300 s), 20 cas ;
  - **58 mutations** (les 20 non détectées de la revue précédente, 38 nouvelles sur `git diff 16888d3 ee73e78`).
- Charge : machine très chargée (autres revues) : charge moyenne de 9 à 26 pour 4 cœurs, 16 Go de mémoire. Les temps
  absolus sont majorés.

## Verdict

**À corriger avant intégration** (un seul préalable, correctif d'un caractère). Chevauchements : **aucun chevauchement
trouvé** (P-3).

- Ce qui est corrigé et prouvé [démontré] :
  - **M2R3-L-1** : type XML au sens de la RFC 7303 (`isXmlContentType`, `package.ts:131`). T8a à T8d inversés : réglages
    d'impression d'un classeur ou d'une présentation ni « contenu actif » ni « partie illisible », copie faite.
    **Régression du DOCX intégré corrigée** : DOCX à graphique (classeur incorporé) et à police incorporée : aucune
    partie illisible, copie sans métadonnées faite (T8b, T8c ; témoin de l'assemblage identique). X8 (classeur à
    réglages d'impression) et X9 (modèle Word à police incorporée) : aucun constat bloquant, `add` sur la fusion. Un type
    `…+xml` sous un nom `.dat` reste analysé, y compris `text/xml`, `+XML; charset='utf-8'`, `&#43;xml` (U1b) ;
  - **M2R3-L-2** : règles dans l'ordre partie lue, nom `.xml`, relations, Override XML, Default XML ; image exclue en
    dernier recours ; casse ASCII seulement (`asciiLower`). T1a à T1f inversés ; X7 (Override `image/png` à signe
    kelvin) : `template_active_content`, `refused` sur la fusion ; S17 conservé ; mutation T7 **détectée** ; doublons
    Default/Override dans les deux ordres analysés (U2a) ;
  - **M2R3-L-3** : macros, objets incorporés, contrôles ActiveX et feuilles de macros repérés par le type de relation
    et le type déclaré, hors des dossiers usuels, pour DOCX, XLSX et PPTX (T3a à T3c inversés ; U3a à U3d : cibles
    `./`, `..`, absolue, casse, barre inverse, fragment ; `activeXControlBinary`, `vbaProject`, `xlIntlMacrosheet` ;
    types trompeurs) ; aucun faux positif pour un contrôle de formulaire, une police, des réglages d'impression (U3e) ;
  - **M2R3-L-5** : instruction de traitement sautée (T4a inversé) ; plus aucune « Maximum call stack size exceeded »
    (T4b : 20 opérations, pile épuisée `[]`) ; **M2R3-L-6** : `.odt` de 159 Ko à `c = "1000"` refusé en **0,40 s**, tas
    70 Mo (7,0 à 7,9 s et 1 131 Mo avant) ; **M2R3-L-7** : seuils de 5 s ; `npm run verify` vert sur la fusion à charge
    9 à 12 ;
  - **EC-49 (en partie)** : les deux bombes de la revue précédente sont refusées vite, en français : DOCX de 176 Ko en
    **0,49 s** (tas 125 Mo), ODT de 352 Ko en **1,03 s** (tas 365 Mo) ; plus de mémoire épuisée pour ces formes ;
  - aucune régression sur la fusion (`npm run verify` : 1 426 tests, e2e 61) ; aucun fichier hors attribution ; aucun
    motif quadratique nouveau (128 littéraux) ; migrations figées ; licences et matrice inchangées.
- Ce qui empêche l'intégration :
  - **M2R4-L-1** : contournement du préalable M2R3-L-3. Quand la partie de relations est rangée dans `_RELS/` (même
    partie pour l'OPC, casse ASCII ; L la reconnaît déjà comme partie de relations), la cible interne est résolue depuis
    un mauvais dossier (`active-content.ts:41`, motif sensible à la casse) : objet OLE ou contrôle ActiveX hors des
    dossiers usuels **non signalé** en DOCX, XLSX et PPTX (U3f). Correctif : drapeau `i` (vérifié dans une copie : les
    quatre cas signalés).
- Réserves écrites (à traiter dans la même relance, recommandé ; ou après l'intégration, EC-49) :
  - **M2R4-L-2** (EC-49, en partie seulement) : la borne compte les éléments, pas les nœuds ; deux analyses de la
    mission restent sans borne (`[Content_Types].xml` dans `ooxmlXmlParts`, dessins des classeurs) ; aucune borne pour
    le fichier entier ; aperçu rendu non borné (dit par L). **Mémoire épuisée** (tas de 2 Go) avec un PPTX de 86 Ko ou
    un XLSX de 79 Ko à l'inspection, un DOCX de 118 Ko (texte et commentaires), un DOCX de 213 Ko (huit en-têtes sous la
    borne) ;
  - **M2R4-L-3** (mineur) : mutations non détectées (24 sur 58), dont N20 (le test annoncé ne lit pas la colonne).

## Constats

### Suivi des constats de la revue précédente

| Constat | État à `ee73e78` | Preuve (essais de la revue, tests de L, mutations) |
|---|---|---|
| M2R3-L-1 (types « openxmlformats » lus comme XML) | **corrigé** | T8a à T8d inversés ; X8, X9 inversés sur la fusion (`add`) ; témoin DOCX de l'assemblage identique à la tête ; U1a, U1b ; mutations V1 à V4 |
| M2R3-L-2 (images avant les autres règles, repli Unicode) | **corrigé** | T1a à T1f inversés, T1g adapté ; X7 inversé (`refused`) ; U2a à U2d ; mutations T7, V5 à V7 |
| M2R3-L-3 (contenu actif par nom de dossier) | **corrigé pour les cas cités** ; **contournement : M2R4-L-1** | T3a à T3c inversés (DOCX : avec relation) ; U3a à U3e ; U3f « DÉFAUT » ; mutations V8 à V25 |
| M2R3-L-4 (bornes génériques, EC-49) | **en partie** : **M2R4-L-2** | bombes (Verdict, M2R4-L-2) ; T5a (aperçu de 50 millions de caractères, inchangé) |
| M2R3-L-5 (instruction de traitement ; pile) | **corrigé** | T4a inversé ; T4b : aucune pile épuisée ; mutations V33, V34 |
| M2R3-L-6 (`c = "1000"`) | **corrigé pour cette forme** ; voir M2R4-L-2 (e) | bombe `odt-espaces 2500` : 0,40 s ; mutations V35, V36 |
| M2R3-L-7 (tests de temps sous charge) | **corrigé** | seuils de 5 s et témoin mesuré ; `npm run verify` vert sur la fusion (charge 9 à 12) ; référence des mutations verte à charge 12 à 18 |
| M2R3-L-8 (temps absolu de l'inspection) | information, sans action | — |
| M2R3-L-9 (mutations non détectées) | **en grande partie comblé** ; voir **M2R4-L-3** | 20 mutations rejouées : 15 détectées |

### M2R4-L-1 — [démontré ; hypothèse sur Office] À corriger : cible interne résolue depuis un mauvais dossier (`_RELS/`)

- **Où.** `src/core/documents/active-content.ts:41` (`resolveTarget`) :
  `relsName.replace(/(^|\/)_rels\/[^/]+$/, '')` retire le dossier `_rels/` **sensible à la casse**, alors que la même
  partie est reconnue comme partie de relations sans casse (`RELS_PART`, `active-content.ts:51` ; `isRelsPart`,
  `package.ts:125`, correction M2R2-L-1). Pour `word/_RELS/document.xml.rels`, la base devient
  `word/_RELS/document.xml.rels` et la cible `objets/o.bin` est cherchée sous `word/_RELS/document.xml.rels/objets/o.bin`.
- **Preuves** (U3f, tête `ee73e78`) :
  - DOCX, relation interne `oleObject` vers `objets/o.bin` dans `word/_RELS/document.xml.rels` : `activeContent` = `[]` ;
    relation `control` vers `ctl/c1.xml` : `[]` ;
  - XLSX, `xl/worksheets/_RELS/sheet1.xml.rels`, `oleObject` vers `../objets/o.bin` : `[]` ;
  - PPTX, `ppt/slides/_RELS/slide1.xml.rels`, `oleObject` vers `../objets/o.bin` : `[]` ;
  - témoin (même DOCX, dossier `_rels/`) : « Objet incorporé (word/objets/o.bin) » ;
  - cause : `findActiveContent` avec une partie fictive `word/_RELS/document.xml.rels/objets/o.bin` la signale ;
  - correctif proposé appliqué dans une copie jetable (drapeau `i`, puis restauré) : les quatre cas signalés
    (`gen/revue-m2r4-L-correctif-rels.log`).
- **Hypothèse.** [hypothèse] Office trouve `word/_RELS/document.xml.rels` comme partie de relations de
  `word/document.xml` (l'OPC compare les noms de parties sans la casse ASCII ; L le suppose déjà pour `RELS_PART`).
  Office non disponible.
- **Portée.** Code nouveau de la relance (repérage par relation). Pour le DOCX intégré, ces objets n'étaient pas
  repérés du tout avant la relance (EC-31) ; pour XLSX et PPTX, formats nouveaux de la mission.
- **Correction proposée.** `/(^|\/)_rels\/[^/]+$/i` à `active-content.ts:41` ; test U3f inversé (DOCX, XLSX, PPTX).

### M2R4-L-2 — [démontré] Réserve (EC-49 en partie) : borne d'éléments contournée, analyses sans borne, aucun total

- **Fait** [démontré] : `rawElementsExceed` (`xml.ts:281`, 3 000 000 d'éléments) avant la lecture commune
  (`package.ts:206`), les parties illisibles (`package.ts:271`), le détecteur (`active-content.ts:70`), les métadonnées
  (`library.ts:172`) et les classeurs (`xlsx.ts:60`). Bombes de la revue précédente refusées (Verdict). DOCX
  « inspection » : `[Content_Types].xml` de 20 millions d'éléments refusé en 0,62 s (détecteur d'abord).
- **Non couvert** (bombes, tas plafonné à 2 048 Mo, `gen/revue-m2r4-L-bombes.log`, `-bombes-2.log`) :
  - (a) **nœuds autres que les éléments** (texte, commentaires, instructions de traitement, CDATA) et **attributs**,
    non comptés (U4a) : DOCX de 118 Ko, 10 millions de `a<!---->` : **mémoire épuisée** en 71 s ; DOCX de 277 Ko,
    27 millions de `<!---->` : **mémoire épuisée** en 58 s ; 205 Ko, 20 millions de commentaires : accepté en 44,5 s,
    tas 1 602 Mo ; 147 Ko, 20 millions de `<?a?>` : 34,2 s, 1 562 Mo ; 74 Ko, un élément à 10 millions d'attributs :
    21,8 s, 584 Mo. Préexistant (aucune borne dans l'assemblage) ;
  - (b) **analyses de la mission sans borne** : `ooxmlXmlParts` analyse `[Content_Types].xml` (`package.ts:154`) avant
    le détecteur : PPTX de 86 Ko (20 millions de `<a/>` dans les types) **mémoire épuisée** à l'inspection (98 s) ;
    XLSX de 79 Ko : **mémoire épuisée** (95 s) ; DOCX de 79 Ko : **mémoire épuisée** à la copie sans métadonnées (85 s ;
    [lu] non atteignable par le service, qui inspecte d'abord). `drawingPlaceholders` (`xlsx.ts:118`) analyse les
    dessins sans borne : XLSX de 79 Ko (dessin à `{{x}}` et 20 millions de `<a/>`) **mémoire épuisée** (73 s).
    [lu] Chemins atteints par `documents.inspectFile`, l'import d'un modèle et l'inspection d'une extension (N) ;
  - (c) **aucune borne pour le fichier** : la borne vaut par partie. DOCX de 213 Ko, huit en-têtes de 2 999 000
    `<w:p/>` (chacun sous la borne) : **mémoire épuisée** à l'inspection (218 s) et à l'aperçu (121 s). Une seule
    partie de 2 999 000 éléments (DOCX de 28 Ko) coûte déjà 12,9 s et 1 066 Mo de tas à l'inspection (8,3 s, 750 Mo à
    l'aperçu) : la borne de 3 000 000 est haute pour un processus principal ;
  - (d) **aperçu rendu** : non borné, déclaré par L (« à demander après l'intégration »). ODT de 3,8 Ko, liste de 100
    éléments : 1,9 milliard de caractères, 21,3 s, 1 149 Mo ; 150 éléments : 2,85 milliards, 38,1 s, 1 720 Mo
    (inchangé) ; T5a : 50 millions de caractères ;
  - (e) **estimation des espaces** contournée par une référence de caractère (`text:c="&#49;000"`) : ODT de 121 Ko
    (1,8 million d'éléments) refusé en français, mais après l'analyse : 13,9 s, 969 Mo (au lieu de moins d'une seconde).
- **Antériorité.** (a), (c), (d) : préexistants (DOCX et ODT de l'assemblage, sans aucune borne). (b) : code de la
  mission 2 (non intégré), expose les formats nouveaux (PPTX, XLSX). EC-49 n'est pas un préalable (décision de la
  coordination) ; l'intégration de L ne crée pas de classe de risque nouvelle (un DOCX de 118 Ko épuise déjà la mémoire
  sur l'assemblage [extrapolation : l'assemblage n'a aucune borne]).
- **Correction proposée.**
  - Dans la même relance (recommandé, correctif local) : même contrôle `rawElementsExceed` avant l'analyse de
    `[Content_Types].xml` dans `ooxmlXmlParts` et des dessins dans `drawingPlaceholders` ; test par chemin.
  - EC-49 (après l'intégration si la coordination le préfère) : compter tous les nœuds (chaque `<` et chaque attribut,
    ou chaque `<` et chaque `=`), budget **par fichier** (somme des parties) en plus de la borne par partie, borne plus
    basse (par exemple 1 000 000) ; estimation des espaces prudente (toute valeur non numérique de `…:c` comptée
    1 000) ; borne de caractères de l'aperçu rendu, commune aux adaptateurs ; tests avec les bombes ci-dessus.

### M2R4-L-3 — [démontré] Mineur : mutations non détectées

- **58 mutations, 34 détectées, 24 non détectées** (tableau « Mutations »).
- Des 20 non détectées de la revue précédente, 15 sont maintenant détectées. Restent : N20 et T15 (manques de tests) ; T6, T36, T37 (équivalentes ou presque, déjà dites par la revue précédente).
- **N20** : le compte rendu de L annonce « colonne dans le message de la borne de cellules d'une ligne ODS (N20) » ; le
  message porte bien la colonne (`ods.ts:124`), mais le test (`formats-robustesse-3.test.ts:290`) attend
  `…ligne 1` sans la colonne : la mutation (contrôle retiré) est rattrapée par le contrôle de fin de ligne, même début
  de message. Même cause pour V37 (colonne retirée du message).
- Mutations nouvelles non détectées : **manques de tests** : V6 (doublons d'Override : seule la dernière compte), V8 (cible de relation d'une autre casse), V12 (`activeXControlBinary`), V14 (`xlIntlMacrosheet`), V16 (type `activeX` seul), V17 (type `vbaProject` seul), V19 (Default d'un type actif), V22 (cible absolue), V23 (barre inverse), V28 à V31 (borne d'éléments retirée des parties illisibles, du détecteur, des métadonnées, des classeurs : seule la lecture commune est essayée), V37 (colonne du message N20) ; **plus prudentes ou défensives** : V20 et V38 (un Override non actif ou non XML ne l'emporte plus sur le Default : plus de parties signalées ou analysées), V25 (cible externe résolue comme interne : aucune partie ne correspond dans les cas usuels), V32 (noms d'éléments commençant par `_`), V34 (texte de `sheetFacts` récursif : chemin inatteignable, la profondeur brute refuse avant). Les essais U de la revue détectent V6, V8, V12, V14, V22, V23 et V38 (`gen/revue-m2r4-L-mutations-essais-u.log`).
- **Correction proposée.** N20 : attendre aussi `, colonne ` (colonne exacte du dépassement) dans le message ; un test par
  relation et par type déclaré (`activeXControlBinary`, `xlIntlMacrosheet`, type `activeX`, type `vbaProject`, Default
  d'un type actif ; les essais U3b, U3c peuvent servir) ; cible absolue ; U2b et U3e comme tests de non-régression.

### Informations (aucune action demandée à L)

- **I-1 [démontré].** U2b : Default `dat` XML et Override `image/png` pour une diapositive `.dat` non lue par L : non
  analysée (l'Override l'emporte, règle de l'OPC). [hypothèse] PowerPoint ne chargerait pas comme diapositive une partie
  déclarée image.
- **I-2 [démontré].** U3g : cible encodée en pourcent (`objets/%C3%A9.bin`, `objets/o%31.bin`), type de relation en
  majuscules (`…/OLEOBJECT`), Override dont le nom ne diffère que par une casse non ASCII (`É`) : non signalés. Une cible
  non ASCII écrite telle quelle (`objets/é.bin`) est signalée. [hypothèse] Office ne résout pas ces formes (noms de
  parties sans pourcent-encodage de caractères non réservés ; types de relation comparés à l'identique) ; non vérifié.
- **I-3 [démontré].** T2a : cible à signe kelvin ou à `ſ` : désormais refusée (« désigne une partie absente du paquet »)
  au lieu d'être lue par repli Unicode ; jamais ignorée en silence. Conforme à la casse ASCII.
- **I-4 [démontré].** T1g : Default `xml` → `image/png` : la liaison `xl/externalLinks/externalLink1.xml` est désormais
  analysée (nom `.xml` en premier) : plus prudent qu'avant.
- **I-5 [lu].** Compte rendu de L : « 120 fichiers (1 ignoré), 1 420 tests (4 ignorés), e2e 61 (1 ignoré) ». Mesuré sur
  la fusion : 120 fichiers (1 ignoré), 1 426 tests réussis (4 ignorés), e2e 61 (1 ignoré) ; écart de 6 = tests ajoutés
  par la relance 5 de K (`108b637`).
- **I-6 [lu].** Le compte rendu propose des textes L-6 ; ils sont repris et ajustés au code réel ci-dessous (point 5).

## Mutations

Référence : 20 fichiers de tests ciblés (les 19 de la revue précédente et `tests/unit/formats-robustesse-4.test.ts`),
**401 tests réussis** (`gen/revue-m2r4-L-mutations-reference.log`, charge 12 à 18). Deux copies en parallèle
(`rv-l-m2r4-mut1`, `-mut2`), option `--bail=1`, fichier restauré après chaque mutation (copies vérifiées propres à la
fin). Aucun ajustement de seuil nécessaire cette fois (seuils de L à 5 s). Script : `gen/revue-m2r4-L-mutations.py` ;
journaux : `gen/revue-m2r4-L-mutations-1.log`, `-2.log`. Motifs adaptés au code de la relance : N20, R17, R19, T7
(même intention). Préfixe V : mutations nouvelles sur `git diff 16888d3 ee73e78`.

| # | Mutation | Fichier | Résultat |
|---|---|---|---|
| N20 | MAX_ODS_CELLS : cellules répétées non comptées | `ods.ts` | **non détectée** |
| R17 | types déclarés : Default ignoré | `package.ts` | détectée |
| R19 | types déclarés : extension comparée avec la casse | `package.ts` | détectée |
| R24 | profondeur : contrôle des métadonnées retiré | `library.ts` | détectée |
| T6 | sélection : toute partie `.rels` retenue comme relations | `package.ts` | **non détectée** |
| T7 | images : jamais exclues (image/svg+xml lue comme XML) | `package.ts` | détectée |
| T15 | budget ODF : `text:s` compté pour un caractère dans le décompte exact | `odf.ts` | **non détectée** |
| T16 | plages : parcours naïf rétabli | `xlsx-template.ts` | détectée |
| T24 | métadonnées DOCX : sélection par nom `.xml` (inspection) | `docx.ts` | détectée |
| T25 | métadonnées PPTX : sélection par nom `.xml` (inspection) | `pptx.ts` | détectée |
| T26 | métadonnées : relations comprises dans la sélection | `package.ts` | détectée |
| T28 | classeur : profondeur sur le texte brut retirée (modelOf) | `xlsx.ts` | détectée |
| T30 | rawDepthExceeds : balises auto-fermantes comptées | `xml.ts` | détectée |
| T31 | filtre rapide : « absPath » retiré | `library.ts` | détectée |
| T32 | filtre rapide : « user-defined » retiré | `library.ts` | détectée |
| T33 | filtre rapide : « Template » retiré | `library.ts` | détectée |
| T34 | filtre rapide : « displayName » retiré | `library.ts` | détectée |
| T35 | filtre rapide : « HyperlinkBase » retiré | `library.ts` | détectée |
| T36 | dessin : profondeur non contrôlée (drawingPlaceholders) | `xlsx.ts` | **non détectée** |
| T37 | dessin : texte hors paragraphes lu (parcours complet) | `xlsx.ts` | **non détectée** |
| V1 | RFC 7303 : retour au filtre « contient xml » | `package.ts` | détectée |
| V2 | RFC 7303 : paramètres `;…` non retirés | `package.ts` | détectée |
| V3 | RFC 7303 : type comparé avec la casse | `package.ts` | détectée |
| V4 | RFC 7303 : `text/xml` non reconnu | `package.ts` | détectée |
| V5 | ordre : partie lue par L soumise à l’Override (image l’exclut) | `package.ts` | détectée |
| V6 | doublons : seule la dernière déclaration Override compte | `package.ts` | **non détectée** |
| V7 | casse : `asciiLower` Unicode (toLowerCase) dans la sélection | `package.ts` | détectée |
| V8 | casse : noms comparés à l’identique dans le détecteur (partByName) | `active-content.ts` | **non détectée** |
| V9 | relation : `oleObject` et `package` ignorés | `active-content.ts` | détectée |
| V10 | relation : `package` seul ignoré | `active-content.ts` | détectée |
| V11 | relation : `control` ignoré | `active-content.ts` | détectée |
| V12 | relation : `activeXControlBinary` ignoré | `active-content.ts` | **non détectée** |
| V13 | relation : `vbaProject` ignoré | `active-content.ts` | détectée |
| V14 | relation : `xlIntlMacrosheet` ignoré | `active-content.ts` | **non détectée** |
| V15 | type déclaré : `macrosheet` ignoré | `active-content.ts` | détectée |
| V16 | type déclaré : `activeX` ignoré | `active-content.ts` | **non détectée** |
| V17 | type déclaré : `vbaProject` ignoré | `active-content.ts` | **non détectée** |
| V18 | type déclaré : `oleObject` ignoré | `active-content.ts` | détectée |
| V19 | type déclaré : Default ignoré | `active-content.ts` | **non détectée** |
| V20 | type déclaré : Override ne l’emporte plus sur le Default | `active-content.ts` | **non détectée** |
| V21 | cible : `..` ignoré | `active-content.ts` | détectée |
| V22 | cible : absolue résolue depuis le dossier de la source | `active-content.ts` | **non détectée** |
| V23 | cible : barre inverse non convertie | `active-content.ts` | **non détectée** |
| V24 | feuille de macros repérée par la relation ou le type : constat retiré | `active-content.ts` | détectée |
| V25 | relations : TargetMode External non exclu des cibles internes | `active-content.ts` | **non détectée** |
| V26 | EC-49 : borne portée à 3 milliards | `xml.ts` | détectée |
| V27 | EC-49 : borne retirée de la lecture commune (parsePart) | `package.ts` | détectée |
| V28 | EC-49 : borne retirée des parties illisibles | `package.ts` | **non détectée** |
| V29 | EC-49 : borne retirée du détecteur | `active-content.ts` | **non détectée** |
| V30 | EC-49 : borne retirée de la recherche des métadonnées | `library.ts` | **non détectée** |
| V31 | EC-49 : borne retirée de la lecture des classeurs (modelOf) | `xlsx.ts` | **non détectée** |
| V32 | EC-49 : noms commençant par `_`, `:` ou non ASCII non comptés | `xml.ts` | **non détectée** |
| V33 | M2R3-L-5 : instruction de traitement non sautée (rawDepthExceeds) | `xml.ts` | détectée |
| V34 | M2R3-L-5 : texte de `sheetFacts` récursif (retour) | `xlsx-template.ts` | **non détectée** |
| V35 | M2R3-L-6 : espaces avant `=` non sautés | `odf.ts` | détectée |
| V36 | M2R3-L-6 : espaces après `=` non sautés | `odf.ts` | détectée |
| V37 | N20 : colonne retirée du message de la borne ODS | `ods.ts` | **non détectée** |
| V38 | sélection : Default XML appliqué même si un Override non XML existe | `package.ts` | **non détectée** |

Bilan : **58 mutations exécutées ; 34 détectées ; 24 non détectées** (anciennes : 15 des 20 non détectées de la revue précédente le sont maintenant ; restent N20, T15 (manques de tests) et T6, T36, T37 (équivalentes ou presque) ; nouvelles : 19 détectées sur 38 ; 19 non détectées, dont 14 manques de tests et 5 plus prudentes ou défensives (V20, V25, V32, V34, V38) : M2R4-L-3).

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `108b637`, puis depuis la
  fusion : 0 bloquant nouveau, 0 connu, 0 à examiner, 0 information ; L : 31 commits non intégrés ; **« aucun
  chevauchement trouvé »**, sortie 0 (`gen/revue-m2r4-L-overlaps-chantier-L-108b637.log`, `-fusion.log`).
- `--statique` sur l'assemblage `108b637` et sur la fusion : « aucun chevauchement trouvé », sortie 0 (5 informations
  `FICHIER_PARTAGE` connues, sans rapport avec L) ; aussi dans `npm run verify` de la fusion.
- Les 14 fichiers de la relance et les 48 de la mission 2 sont dans « Fichiers attribués » de la fiche de L
  (`src/core/documents/**`, `src/core/formats/**`, `src/core/spreadsheets/**`, `src/backend/modules/documents/**`,
  `tests/unit/formats*.test.ts`, `docs/formats/**`, fiche).
- Aucun fichier de la coordination (`src/core/imports/**`, `src/backend/util/**`, `docs/coordination/**`,
  `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `docs/chantiers/controle/**`, `scripts/**`,
  `package*.json`), de K (`src/core/access/**`), de M (`src/core/connectors/**`, `src/core/providers/**`) ni de N
  (`src/core/extensions/**`, `src/backend/modules/extensions/**`) n'est modifié ; aucune migration.
- `git diff a5ba245 108b637` (relance 5 de K) et `git diff 108b637 b4aaa31` (relance 4 de N, relance 6 de M) : aucun
  fichier commun avec L ; fusions sans conflit ; `--chantier L` et `--statique` depuis une copie de `b4aaa31` : « aucun
  chevauchement trouvé », sortie 0 (N `36d2ed1`, M `b7be10e` intégré) (`gen/revue-m2r4-L-overlaps-*-b4aaa31.log`).
- Réutilisations imposées [lu] : un seul analyseur XML (`xml.ts` : `rawElementsExceed` ajouté, `parseXml` inchangé ;
  utilisateurs `src/core/imports/xlsx.ts` et `src/core/connectors/xlsx-sheet.ts` non touchés, leurs tests verts dans la
  fusion) ; un seul détecteur ; un seul ZIP.
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| Fusion à blanc : copie de `108b637`, `git merge --no-edit ee73e78` (commit local `c6052f2`), `npm run verify` (charge 9 à 12 au début, 11 à la fin) | **sortie 0** ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **120 fichiers (119 réussis, 1 ignoré), 1 426 tests réussis, 4 ignorés** ; **e2e : 61 réussis, 1 ignoré** (5,8 min) ; total 9 min 18 s ; aucun échec de temps ; `gen/revue-m2r4-L-verify-fusion.log` |
| Nettoyage après e2e : `find /tmp -maxdepth 1 \( -name 'pos-e2e-*' -o -name 'pos-host-*' -o -name 'playwright-artifacts-*' \) -mmin +20 -exec rm -rf {} +` | aucun reste (dossiers temporaires retirés par `run-e2e.mjs`, EC-48) |
| Essais de la revue précédente tels quels, tête `1379374` (7 fichiers, 116 essais) | **15 échecs** : les 14 « DÉFAUT » de la partie T (contrôle croisé) et T1g (information, comportement plus prudent) ; 101 réussis ; témoin T8b/T8c réussi sur la tête ; `gen/revue-m2r4-L-essais-origine.log` |
| Essais rejoués, tête `ee73e78` : 93 essais tels quels, témoin, partie T inversée | **116 réussis** ; `gen/revue-m2r4-L-essais-rejeu.log`, `-essais-t.log` |
| Essais d'extension X1 à X9 (inversés : X7, X8, X9) et `extensions-formats.test.ts` (N), fusion `a5ba245` + L puis `108b637` + L | **16 réussis** les deux fois ; X7 : `template_active_content`, `refused` ; X8 : aucun constat, `add` ; X9 : aucun constat, `add` ; `gen/revue-m2r4-L-fusion-extensions.log`, `-fusion-108b637-extensions.log` |
| Témoins sur l'assemblage `a5ba245` seul (X9, T8b/T8c) | X9 : aucun constat, `add` ; DOCX : `unreadable` = `[]`, copie faite : **identiques à la fusion** ; `gen/revue-m2r4-L-temoin-assemblage.log` |
| Essais nouveaux U1a à U4b (`zz-revue-m2r4-L-u`), tête | **15 réussis** (U3f « DÉFAUT » constate M2R4-L-1) ; `gen/revue-m2r4-L-essais-u.log` |
| Correctif de M2R4-L-1 essayé dans une copie jetable (drapeau `i`, restauré) | U3f : les quatre cas signalés (l'essai « DÉFAUT » échoue comme attendu) ; `gen/revue-m2r4-L-correctif-rels.log` |
| Bombes (esbuild, génération puis mesure en processus séparé, tas 2 048 Mo, délai 300 s), 20 cas | voir Verdict et M2R4-L-2 ; `gen/revue-m2r4-L-bombes.log`, `-bombes-2.log` ; fichiers de bombes supprimés après chaque cas |
| Balayage des expressions rationnelles (`gen/revue-m2r4-L-regex.cjs`, tête) | 128 littéraux (116 + 12 nouveaux), aucun `new RegExp` ; seuls suspects : les deux déjà examinés (`sources.ts:446`, `odt.ts:97`) ; motifs nouveaux (`/[A-Z]/g`, `/^\s*image\//i`, `/(^|\/)_rels\/[^/]+$/`, types et relations actives, `/\\/g`) linéaires ; `gen/revue-m2r4-L-regex.log` |
| Mutations (58), référence 20 fichiers, 401 tests | **34 détectées, 24 non détectées** ; `gen/revue-m2r4-L-mutations-*.log` |
| `node scripts/controle/check-overlaps.mjs --chantier L` (assemblage `108b637`, fusion, puis `b4aaa31`) et `--statique` (assemblages `108b637` et `b4aaa31`, fusion) | sortie 0 ; « aucun chevauchement trouvé » ; `gen/revue-m2r4-L-overlaps-*.log` |
| Tête finale `b4aaa31` : `git merge-tree --write-tree b4aaa31 ee73e78` ; fusion `b4aaa31` + L (commit local `5396e23`), essais X1 à X9 et `extensions-formats.test.ts` | sortie 0, sans conflit ; **16 réussis**, mêmes constats qu'avec `108b637` ; `gen/revue-m2r4-L-merge-tree-b4aaa31.log`, `-fusion-b4aaa31-extensions.log` |
| Mutations non détectées rejouées contre les essais U de la revue (16) | V6, V8, V12, V14, V22, V23, V38 détectées ; `gen/revue-m2r4-L-mutations-essais-u.log` |
| `npm run formats:matrice` (fusion) | sortie 0 ; 10 tests réussis ; MD5 de `docs/formats/MATRICE.md` `58d9b7df4990007c62acb4d0cd0546cb` avant, après et sur `ee73e78` ; `gen/revue-m2r4-L-matrice.log` |
| `npm run licenses` (fusion) | sortie 0 ; `package.json` et `package-lock.json` identiques à l'assemblage ; `gen/revue-m2r4-L-licenses.log` |
| `npx vitest run tests/unit/migrations-frozen.test.ts` (fusion) | 24 réussis, 1 ignoré ; aucune migration ajoutée ni modifiée (`git diff 108b637` de la fusion) ; `gen/revue-m2r4-L-migrations.log` |

## Non vérifié

- **Ouverture réelle dans Excel, Word, PowerPoint, Calc, Impress** (non installés) : résolution de `_RELS/` par Office
  (M2R4-L-1) ; formes de I-1 et I-2.
- Plafond mémoire du processus principal d'Electron : non mesuré (Node, tas de 2 048 Mo). Bombes de M2R4-L-2 (a) et (c)
  non rejouées sur l'assemblage seul (extrapolation : aucune borne n'y existe).
- `npm run verify` sur la tête de L seule : non relancé (la fusion est L plus la relance 5 de K, sans fichier commun).
- `npm run verify` sur `b4aaa31` + L : non relancé (aucun fichier commun ; `merge-tree`, contrôles et essais
  d'extension faits).
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Ne pas intégrer L en l'état.** Relance courte de L avec **M2R4-L-1** (préalable : drapeau `i` à
   `active-content.ts:41`, test U3f inversé pour DOCX, XLSX, PPTX). Recommandé dans la même relance : M2R4-L-2 (b)
   (`[Content_Types].xml` et dessins bornés comme les autres parties) et M2R4-L-3 (N20 et tests par relation et par type).
   Tout le reste de la relance 4 est vérifié et peut être gardé ; la revue suivante peut se limiter à ces points, au
   rejeu des 141 essais et à la fusion.
2. **EC-49 : garder l'écart ouvert, « en partie »** (texte au point 5) : nœuds autres que les éléments et attributs,
   budget par fichier, borne plus basse, estimation des espaces prudente, aperçu rendu. Responsable L (`TECH.xml`). Pas
   un préalable (préexistant dans l'assemblage), sauf décision contraire de la coordination.
3. **Prévenir N (P-9)** : aucune modification de N requise. X7, X8, X9 donnent le résultat attendu sur la fusion ;
   l'inspection d'une extension qui apporte un PPTX ou un XLSX à `[Content_Types].xml` fabriqué passe par M2R4-L-2 (b).
4. **Intégration** : sur une machine chargée, les tests de temps de L tiennent (seuils de 5 s ; verify vert à charge 9
   à 12, référence des mutations verte à charge 12 à 18).
5. **Textes de report L-6** (à appliquer à l'intégration, **après correction de M2R4-L-1** ; ils remplacent ceux de la
   revue précédente ; passages modifiés signalés en italique à la fin de chaque point) :
   - (1) `docs/conception/FORMATS.md` §3.2, remplacer les lignes `.xlsx`, `.xlsm, .xltx, .xltm` et `.ods, .ots` par :
     - « | `.xlsx` | Microsoft, LibreOffice | **couvert F2** (données d'une feuille : import d'un projet, connecteur) ;
       **couvert F3** (modèle, module Documents) | **couvert F1** (aperçu tabulaire de l'import ; texte des cellules
       d'un modèle) [F3] | **couvert F3** (modèle : emplacements dans les cellules, valeurs toujours écrites en texte)
       | **couvert F2** pour une feuille de connecteur (fidélité déclarée par le chantier M ; seules les cellules
       synchronisées changent, autres feuilles, styles et formules repris) ; **couvert F3** (copie d'un modèle,
       métadonnées identifiantes retirées au choix) ; export d'une vue à faire | `tests/integration/imports.test.ts`,
       `tests/e2e/imports.spec.ts`, `tests/integration/connectors.test.ts`, `tests/unit/xlsx-sheet.test.ts`,
       `tests/e2e/connectors.spec.ts`, `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`,
       `tests/integration/formats-robustesse.test.ts` | »
     - « | `.xltx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un
       `.xlsx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`,
       `tests/unit/formats-bench.test.ts` | »
     - « | `.xlsm`, `.xltm` | Microsoft | à faire [F2 ; macros jamais exécutées] | à faire | à faire | à faire | — | »
     - « | `.ods`, `.ots` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle) | **couvert F1** [F2] |
       **couvert F3** (`.ots` produit un `.ods`) | **couvert F3** (copie d'un modèle) |
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts` | »
   - (1 suite) §3.3, remplacer `.pptx, .potx, .ppsx` et `.odp, .otp, .fodp` par :
     - « | `.pptx`, `.potx`, `.ppsx` | Microsoft, LibreOffice | **couvert F3** (modèle) | **couvert F1** (texte des
       diapositives) [F3] | **couvert F3** (`.potx` et `.ppsx` produisent un `.pptx`) | **couvert F3** (copie d'un
       modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts`,
       `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`,
       `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`,
       `tests/integration/formats-robustesse.test.ts` ; divergences non relues (dit) | »
     - « | `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp`
       produit un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`,
       `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse-3.test.ts` | »
     - « | `.fodp` (ODF à plat) | LibreOffice | à faire [F2] | à faire [F3] | à faire [F3] | à faire [F3] | — | »
     - Aucune extension ajoutée ni retirée : deux lignes scindées (`.xltx`, `.fodp`). Lignes `.docx`, `.dotx`, `.odt`,
       `.ott` : inchangées (leurs limites nouvelles sont dans la matrice, qui fait foi).
     - *Modifié : preuve `tests/unit/formats-robustesse-4.test.ts` (`.xlsx`, `.pptx`).*
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté (parties XML au sens de la RFC 7303 ou lues par L, quel que soit leur nom ; noms comparés en
     casse ASCII ; parties binaires et images jamais lues comme XML) ; macros, objets incorporés, contrôles ActiveX et
     feuilles de macros repérés aussi par le type de relation et le type déclaré, **DOCX compris** (EC-31) ; lecture
     bornée : classeurs dès l'inspection (cellules, caractères), texte ODF par partie (ODT compris), 256 niveaux et
     3 000 000 d'éléments XML par partie pour tout format (EC-49 en partie : autres nœuds, total du fichier et aperçu
     rendu non bornés) ; métadonnées des paquets OOXML (DOCX compris) lues selon le type déclaré ; divergences des
     présentations PowerPoint non relues (dit) ; ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette ».
     *Modifié : RFC 7303, casse ASCII, parties binaires, relation et type déclaré (DOCX compris), éléments, EC-49 en
     partie.*
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ; lecture
     bornée, refus `VALIDATION` en français : classeur XLSX (inspection, aperçu, génération, relecture) au-delà de
     1 000 000 de cellules (classeur entier), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ;
     classeur ODS (inspection et aperçu ; la génération ne développe pas les répétitions) au-delà de 2 000 000 de
     cellules (répétitions comprises), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ; toute
     partie de texte ODF (`.odt`, `.ott`, `.ods`, `.ots`, `.odp`, `.otp` ; inspection, aperçu, génération, relecture)
     au-delà de 20 000 000 de caractères, espaces `text:s` compris (1 000 au plus par élément) ; tout format : partie de
     plus de 3 000 000 d'éléments XML (`details.part`) ou imbriquée sur plus de 256 niveaux ; génération ODS refusée
     quand la liste dépasserait la ligne 1 048 576 ; `documents.inspectFile` d'un paquet OOXML (DOCX compris) :
     `identifying` et `unreadable` portent sur les parties XML au sens du type déclaré (RFC 7303 : `application/xml`,
     `text/xml`, `…+xml` ; noms en casse ASCII), plus seulement sur les noms `*.xml` ; `activeContent` signale aussi une
     macro, un objet incorporé, un contrôle ActiveX ou une feuille de macros désignés par leur relation ou leur type
     déclaré, quel que soit leur chemin ; remarque sur les noms `_pos.` réservés ; `templateExtensions()` rend 13
     suffixes (`.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp, .otp, .pptx, .potx, .ppsx`) | additif, sauf
     les bornes (plus strictes : profondeur et nombre d'éléments pour tous les formats, texte ODF pour l'ODT déjà
     intégré), la sélection des parties de métadonnées des DOCX et le contenu actif des DOCX (un objet, un contrôle ou
     des macros rangés hors des dossiers usuels demandent désormais la confirmation) ; un appelant qui compare la liste
     des suffixes à une liste fixe doit être revu (extensions, N : fait en mission 2) ». *Modifié : 3 000 000 d'éléments,
     RFC 7303 et casse ASCII, contenu actif par relation et type déclaré (plus strict pour le DOCX).*
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + commit d'intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` (et non `{ods,xlsx}.ts`) ; réutilise `src/core/imports/xlsx.ts` (lecture,
       `maxCells`) et `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/unit/formats-robustesse-4.test.ts`, `tests/integration/formats-robustesse.test.ts`. *Modifié :
       `formats-robustesse-4`.*
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` (et non `{pptx,odp}.ts`) ; preuves
       `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/unit/formats-robustesse-4.test.ts`, `tests/integration/formats-robustesse.test.ts`. *Modifié :
       `formats-robustesse-4`.*
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (toute partie XML au sens de la RFC 7303
       ou lue par L, quel que soit son nom ; noms en casse ASCII ; parties binaires et images jamais lues comme XML ;
       actions `ppaction://` hors navigation ; contrôles ; tableur ODF) ; macros, objets incorporés, contrôles ActiveX
       et feuilles de macros repérés aussi par le type de relation et le type déclaré, quel que soit le chemin, DOCX
       compris (EC-31), mission 2 de L, `<commit>` ; preuve `tests/unit/formats-robustesse-4.test.ts` » — **seulement
       après correction de M2R4-L-1**. *Modifié : texte proposé par L, repris (RFC 7303, binaires, relation et type,
       DOCX) ; condition M2R4-L-1 ; preuve.*
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`. *Inchangé.*
     - `TECH.xml` : remplacer « **EC-49 (à faire, L)** : borne de nœuds par partie et borne de l'aperçu rendu (revue
       M2R3-L-4) » par « EC-49 **en partie** (mission 2 de L, `<commit>`) : `rawElementsExceed`, 3 000 000 d'éléments par
       partie, compté sur le texte brut avant l'analyse (ajout additif à `xml.ts`, `parseXml` inchangé ; tests
       `formats-robustesse-4.test.ts`) ; reste à faire (L) : autres nœuds et attributs, total du fichier, borne plus
       basse, aperçu rendu (revue M2R4-L-2) ». *Nouveau.*
   - (4) `docs/coordination/ECARTS.md`, EC-49 : garder « ouvert », ajouter « **En partie** (mission 2 de L,
     `<commit>`) : borne de 3 000 000 d'éléments XML par partie avant l'analyse (lecture commune, parties illisibles,
     détecteur, métadonnées, classeurs) ; les deux bombes de M2R3-L-4 sont refusées en français en moins de 1,1 s. Reste
     (revue `revues/2026-09-28-moment-C-mission2r4-L.md`, M2R4-L-2) : nœuds non éléments (texte, commentaires,
     instructions de traitement) et attributs (DOCX de 118 Ko : mémoire épuisée) ; total du fichier (huit parties sous la
     borne : mémoire épuisée) ; borne plus basse (une partie de 2 999 000 éléments : 1 066 Mo) ; estimation des espaces
     par référence de caractère (13,9 s) ; aperçu rendu (2,85 milliards de caractères) » ; et, **si M2R4-L-2 (b) n'est
     pas corrigé dans la relance**, « `[Content_Types].xml` (`ooxmlXmlParts`) et dessins des classeurs
     (`drawingPlaceholders`) analysés sans borne (PPTX de 86 Ko, XLSX de 79 Ko : mémoire épuisée) ». *Nouveau.*
   - (5) N : déjà fait par N (`7598c63`, intégré dans `8b5107d`) ; rien à livrer. *Inchangé.*
6. **Recette.** Word, Excel et PowerPoint lèveraient l'hypothèse de M2R4-L-1 (`_RELS/`) et celles de I-1 et I-2.

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée », « Proposition ». Journaux et essais :
`scratchpad/gen/revue-m2r4-L-*`, `scratchpad/gen/essais-2026-09-28-mission2r4-L.test.ts.txt`.
