# Revue indépendante — chantier L (Formats), relance 3 de la mission 2

- Date : 2026-09-28. Relecteur indépendant, **moment C ciblé** (`docs/chantiers/controle/PROCEDURE.md`, règles P-1 à
  P-10). Revue en lecture seule : aucun fichier du dépôt principal modifié, aucun commit, aucun push. Aucun modèle d'IA
  ni service externe utilisé.
- Branche relue : `origin/claude/chantier-l-formats`.
  - **Tête revue : `3b76bcc`** (`git fetch origin` au début et à la fin ; elle n'a pas bougé).
  - Relance : `3cb53e4` (fusion de l'assemblage `de868f7`), `c88e9c6` (accusé de réception), `f75629a` (corrections et
    tests), `0d58f92` (limites déclarées, matrice, tests des bornes), `3b76bcc` (compte rendu).
  - Code propre à L dans la relance : `git diff c88e9c6 3b76bcc`, 18 fichiers (le `git diff fdc2863 3b76bcc` demandé
    contient aussi la fusion `de868f7`). Toute la mission 2 : `git diff a04d6df...3b76bcc`, 47 fichiers.
- Assemblage (`origin/claude/cool-curie-c6snmd`) : `f9a552f` au début, puis `77a86ae` (relance 4 de M), `a04d6df`
  (EC-48), `1d555e6` (relance 4 de K) et **`2547e48`** (relance 3 de N, relance 5 de M) pendant la revue. Aucun fichier
  commun avec L à aucune de ces têtes.
  - `npm run verify` complet sur la fusion à blanc **`1d555e6` + L** (vert) ; deux passages antérieurs sur `77a86ae` + L
    (échecs de temps sous charge, voir M2R3-L-7).
  - Sur la tête finale **`2547e48`** (message de la coordination) : `git merge-tree` avec L (sans conflit), contrôle des
    chevauchements `--chantier L` et `--statique`, et essais d'extension X1 à X9 rejoués sur la fusion `2547e48` + L.
    `npm run verify` non relancé sur `2547e48` + L (aucun fichier commun ; différence : relance 3 de N, relance 5 de M).
  - Autres branches (fin de revue) : K `d79a0fc`, M `cc6252a`, N `662378d`.
- Référentiel : revue précédente `docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r2-L.md` (tête `fdc2863`,
  M2R2-L-1 à M2R2-L-10) ; LIV-20260928-1725-L (`docs/coordination/LIVRAISONS.md` de l'assemblage) ; fiche de L,
  « Mission 2 — relance 3 » (compte rendu de 17:46Z).
- Méthode :
  - copies de travail temporaires (tête de L ; essais ; deux copies pour les mutations ; fusion à blanc par
    `git merge-tree` puis `git read-tree`, sans commit ; assemblage seul pour les témoins et le contrôle), supprimées à
    la fin ;
  - lecture du diff et du code ; `git grep` sur `src/` ; balayage des 116 expressions rationnelles des quatre dossiers
    demandés, avec des entrées fabriquées ;
  - **rejeu des 100 essais** de la revue précédente : tels quels (contrôle croisé), puis les 22 essais « DÉFAUT »
    inversés et deux essais adaptés (O1, H1) ; **26 essais nouveaux** ; fichier
    `gen/essais-2026-09-28-mission2r3-L.test.ts.txt` (126 essais) ;
  - bombes en processus séparé (tas plafonné à 2 048 Mo, délai de 300 s), 29 cas ;
  - **137 mutations** (les 100 de la revue précédente encore applicables, motifs adaptés ; 37 nouvelles).
- Charge : machine très chargée pendant toute la revue (autres revues, un processus `rev` étranger à 80 % d'un cœur
  depuis 13:17 ; charge moyenne de 10 à 20 pour 4 cœurs). Les temps absolus sont majorés.

## Verdict

**À corriger avant intégration.** Chevauchements : **aucun chevauchement trouvé** (P-3).

- Ce qui est corrigé et prouvé [démontré] :
  - M2R2-L-1 : casse ASCII et `.rels` hors `_rels/` corrigés pour tous les cas de la revue précédente (S1a, S1b, S2a,
    S2b, Q1 inversés ; X5, X6 inversés sur la fusion : extensions refusées). Douze variantes de cible essayées (casse,
    `./`, `..`, `/` final, `\`, `%32`, `%2E`, signe kelvin, `ſ`, chemins absolus) : feuille lue et signalée, ou refus
    expliqué ; jamais ignorée en silence (T2a) ;
  - M2R2-L-2 : les quatre motifs sont remplacés. Bombes rejouées : `.xlsx` de 1 625 octets, aperçu en 1,0 s (63,6 s
    avant) ; `.ods` de 2 756 octets en 0,2 s (plus de 300 s) ; `.xlsx` de 2 212 octets inspecté en 42 ms (plus de
    300 s) ; `.odt` de 46 Ko relu en 3,7 s (plus de 300 s). Aucun nouveau motif à retour arrière dans les 116 littéraux ;
  - M2R2-L-3 : `.odt`, `.odp`, `.ods` de 148 Ko refusés en français en 0,43 à 0,77 s ; plus de mémoire épuisée ni de
    `RangeError` pour la forme de la revue précédente ;
  - M2R2-L-4 : plus quadratique (80 000 → 300 000 formules : ×4,1 pour ×3,75) ; `coveredByRanges` identique au parcours
    naïf sur 2 000 lots aléatoires (T7) ;
  - M2R2-L-5 à M2R2-L-10 : corrigés pour les cas cités (S13, S14, S16, S17, O1, tests des bornes ; une seule
    déclaration de `MAX_CELL_CHARS`) ; voir les réserves ci-dessous ;
  - réutilisations imposées respectées ; aucun fichier hors attribution ; `npm run verify` vert sur la tête de L et
    sur la fusion `1d555e6` + L.
- Ce qui empêche l'intégration :
  - **M2R3-L-1** : tout type déclaré qui **contient** « xml » est lu comme XML, dont les parties binaires
    `application/vnd.openxmlformats-officedocument.*` (réglages d'impression, objets OLE, polices incorporées, classeur
    d'un graphique). Faux positif : un classeur ou une présentation ordinaire à réglages d'impression porte un « contenu
    actif » (partie illisible) et son extension est refusée. **Régression du DOCX intégré** (relance 3) : copie sans
    métadonnées d'un document à graphique ou à police incorporée refusée ; modèle Word à police incorporée refusé dans
    une extension (X9 : `add` sur l'assemblage, `refused` sur la fusion) ;
  - **M2R3-L-2** : l'exclusion des images passe **avant** les autres règles. Une feuille ou une diapositive lue par L,
    un nom `.xml`, une partie de relations ou une partie aussi déclarée XML sont exclues du détecteur si un type
    `image/*` les vise. Les noms sont ramenés par `toLowerCase()` (Unicode), pas par la casse ASCII de l'OPC : un
    Override `image/png` au nom `/xl/wor‹K›sheets/sheet1.xml` (K = signe kelvin) exclut la vraie feuille. Extension
    installée sans constat bloquant (X7). Régression de la relance (principe S19 de la revue précédente) ;
  - **M2R3-L-3** : macros Excel 4.0, objets incorporés et contrôles ActiveX ne sont repérés que par le **nom de dossier
    usuel** (`xl/macrosheets/`, `*/embeddings/`, `*/activeX/`). Rangés ailleurs, avec leur relation et leur type, ils ne
    sont pas signalés (T3a à T3c). Préexistant pour le DOCX (EC-31), jamais relevé.
- Réserves (mineurs, informations) : M2R3-L-4 (bornes génériques : nombre de nœuds XML, aperçu d'une liste répétée ;
  préexistant, tous formats), M2R3-L-5 (profondeur mesurée sur le texte brut : instruction de traitement), M2R3-L-6
  (estimation `:c=` contournée par `c = "…"`), M2R3-L-7 (test de temps de L fragile sous charge), M2R3-L-8 (temps
  absolu de l'inspection), M2R3-L-9 (mutations non détectées).

## Constats

### Suivi des constats de la revue précédente

| Constat | État à `3b76bcc` | Preuve (essais de la revue, tests de L, mutations) |
|---|---|---|
| M2R2-L-1 (casse, `.rels`) | **corrigé pour les cas cités** ; voir **M2R3-L-2** | S1a, S1b, S2a, S2b, Q1 inversés ; X5, X6 inversés (fusion : `template_active_content`, `refused`) ; T2a (12 variantes de cible) ; T2b (deux relations de casses différentes : feuille signalée, génération sans erreur) ; mutations T1 à T6 |
| M2R2-L-2 (quatre motifs) | **corrigé** | S8, S8b, S9, S10, S18, Q2 (8 ms), Q3 (513 ms) inversés ; bombes (Verdict) ; balayage de 116 littéraux : aucun motif nouveau ; mutations T8 à T11 |
| M2R2-L-3 (budget de texte ODF) | **corrigé pour la forme usuelle** ; voir **M2R3-L-4** et **M2R3-L-6** | S12a, S12b, S12c inversés ; bombes `.odt`, `.odp`, `.ods` de 148 Ko refusées en moins d'une seconde, tas inférieur à 10 Mo ; mutations T12 à T15 |
| M2R2-L-4 (plages indexées) | **corrigé (plus quadratique)** ; voir **M2R3-L-8** | S11 inversé (rapport linéaire) ; T7 (0 écart sur 2 000 lots) ; bombes : 80 000 formules matricielles en 7,6 s, 300 000 en 31,0 s ; mutations T16 à T18 |
| M2R2-L-5 (images) | **corrigé pour le SVG** ; **régression : M2R3-L-2** | S17 inversé ; T1a à T1f |
| M2R2-L-6 (profondeur XLSX) | **corrigé pour la forme simple** ; voir **M2R3-L-5** | S13 inversé (message de profondeur dans les dix cas) ; T4a, T4b |
| M2R2-L-7 (ODS, dernière ligne) | **corrigé** | O1 adapté : trois éléments refusés (« Génération impossible… »), deux éléments → 1 048 576 lignes exactement ; mutations T19, T20 |
| M2R2-L-8 (bornes ODS) | **corrigé** | S16 inversé : inspection refusée ; la génération reste acceptée (elle ne développe pas les répétitions : pas de risque mémoire) ; mutation T21 |
| M2R2-L-9 (métadonnées hors `.xml`) | **corrigé pour XLSX** ; **régression DOCX : M2R3-L-1** | S14 inversé (auteur relevé et retiré) ; T8b, T8c, X9 |
| M2R2-L-10 (mutations, bornes) | voir **M2R3-L-9** | tableau des mutations |
| I-1 (`MAX_CELL_CHARS` déclaré deux fois) | **corrigé** | `git grep` : une déclaration (`ods.ts:34`), importée par `xlsx-template.ts:46` ; plus de `SYMBOLE_DOUBLE` au contrôle |
| I-6 (`drawingDepthProblem` redondant) | **retiré** | `git grep` : aucune occurrence ; mutations N25, N26 sans objet |

### M2R3-L-1 — [démontré ; hypothèse forte sur les producteurs] À corriger : parties binaires lues comme XML (types « openxmlformats »)

- **Où.** `src/backend/modules/documents/package.ts:148` (`ooxmlXmlParts`) : `if (!image && !/xml/i.test(type)) return;`.
  Le test porte sur la présence de « xml » **n'importe où** dans le type. Or tous les types OOXML contiennent
  « openxmlformats », y compris des types binaires :
  - `application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings` (et `presentationml.…`) ;
  - `application/vnd.openxmlformats-officedocument.oleObject` ;
  - `application/vnd.openxmlformats-officedocument.obfuscatedFont` ;
  - `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (classeur incorporé d'un graphique Word).
  - Relance 2 (`4752ec4`) : ce test choisit les parties du détecteur (XLSX, PPTX). Relance 3 : il choisit aussi les
    parties des métadonnées (`ooxmlMetadataParts`, `package.ts:165`), **DOCX compris** (`docx.ts:68`, `:69`, `:98`).
- **Preuves.**
  - T8a : classeur avec `xl/printerSettings/printerSettings1.bin` (Default `bin` → printerSettings) : `activeContent` =
    « Partie illisible (… Aucun élément racine) : son contenu actif n'est pas vérifiable. » ; `unreadable` non vide ;
    copie sans métadonnées **refusée**.
  - T8d : même cas en PPTX : « Partie illisible » comptée comme contenu actif.
  - X8 (fusion) : ce classeur ordinaire dans une extension : constat bloquant `template_unreadable_metadata`, action
    `refused`.
  - T8b : DOCX à graphique (`word/embeddings/Microsoft_Excel_Worksheet.xlsx`, Default `xlsx` → spreadsheetml.sheet) :
    partie « illisible », copie sans métadonnées **refusée**. T8c : DOCX à police incorporée (`word/fonts/font1.odttf`) :
    copie refusée.
  - Témoin sur l'assemblage `a04d6df` (sans L) : même DOCX (classeur et police incorporés) : `unreadable` = `[]`, copie
    faite. Même fichier sur la tête de L : refus (« la partie word/fonts/font1.odttf est illisible »).
  - X9 : modèle Word à police incorporée partagé par une extension : assemblage → aucun constat bloquant, `add` ;
    fusion → `template_unreadable_metadata`, `refused`.
  - [hypothèse forte, Office absent] Excel écrit `xl/printerSettings/printerSettings1.bin` dès qu'une mise en page est
    réglée ; Word déclare ainsi les graphiques et les polices incorporés. Ces fichiers sont courants.
- **Correction proposée.** Type XML au sens de la RFC 7303 : `application/xml`, `text/xml` ou suffixe `+xml` (paramètres
  `;…` ignorés). Garder la lecture des parties lues par L. Tests : T8a à T8d, X8, X9 inversés ; un type
  `…+xml` sous un nom `.dat` toujours analysé (S1c, S3).

### M2R3-L-2 — [démontré ; hypothèse sur Office] À corriger : l'exclusion des images passe avant les autres règles

- **Où.** `src/backend/modules/documents/package.ts:159` :
  `if (images.has(n) || (!byName.has(n) && imageExtensions.has(ext))) return false;` est évalué **avant** le nom `.xml`,
  les relations `_rels/`, les parties lues par L (`read`) et les déclarations XML. Les noms sont ramenés par
  `toLowerCase()` (`:135`), qui replie aussi des lettres non ASCII (`K` kelvin → `k`, `É` → `é`) ; l'OPC ne compare
  que la casse ASCII. Limite publiée (`formats/documents.ts`, `OOXML_ACTIVE`) : « toute partie … lue par l'adaptateur
  est analysée, quel que soit son nom » — contredite.
- **Preuves.**
  - T1a : feuille `xl/worksheets/sheet1.xml` (lue par L : emplacement recensé) déclarée `image/png` : formule DDE **non
    signalée**, recopiée dans le classeur produit. Témoin sans cette déclaration : signalée.
  - T1b : feuille déclarée deux fois (feuille et `image/png`, dans les deux ordres) : non signalée. La revue précédente
    (S19) posait la règle inverse : une partie déclarée deux fois est analysée si l'une des déclarations est XML.
  - T1c : Override « feuille » correct **et** Override `image/png` pour `/xl/wor‹K›sheets/sheet1.xml` : la vraie
    feuille est exclue (`ooxmlXmlParts(…, ['xl/worksheets/sheet1.xml'])` rend `false`). X7 (fusion) : extension
    **installée** (`add`, aucun constat).
  - T1d : diapositive `ppt/slides/diapoé.xml` déclarée « diapositive », plus un Override `image/png` pour
    `/ppt/slides/diapoÉ.xml` : action « programme » non signalée ; témoin sans l'Override : signalée.
  - T1e : diapositive `ppt/slides/slide1.xml` (lue et remplie par L) déclarée `image/png` : non signalée.
  - T1f : Default `rels` → `image/png` : relations non analysées ; objet lié externe non signalé (témoin : signalé).
  - T1g (information) : Default `xml` → `image/png` : une liaison `xl/externalLinks/externalLink1.xml` sans Override
    n'est plus analysée. [hypothèse] Excel ne la chargerait pas non plus comme liaison.
  - Avant la relance 3, tous ces cas étaient analysés (nom `.xml`, relations, lecture par L).
  - [hypothèse, Office absent] T1c et T1d supposent qu'Office tolère un Override qui vise une partie absente (nom non
    ASCII) ; T1a, T1b, T1e supposent qu'Office lit une feuille ou une diapositive malgré un type image ou un doublon.
- **Correction proposée.** Exclure une image seulement si la partie n'est retenue par aucune autre règle : ni lue par
  L, ni nommée `.xml`, ni partie de relations, ni déclarée XML ailleurs. Comparer les noms en ASCII seulement
  (`/[A-Z]/g` → minuscules). La mutation T7 (ligne 159 retirée) ne change aucun test de L : les images ne sont jamais
  ajoutées aux ensembles XML, la ligne ne joue que dans les cas ci-dessus. Tests : T1a à T1f, X7 inversés ; S17 conservé.

### M2R3-L-3 — [démontré ; hypothèse forte sur Office] À corriger : contenu actif repéré par le nom de dossier usuel

- **Où.** `src/core/documents/active-content.ts:95` (`vba*.bin`), `:107` (`^(word|xl|ppt)/embeddings/`), `:108`
  (`^(word|xl|ppt)/activeX/`), `:110` (`^xl/macrosheets/…\.xml$`). Les relations internes (`oleObject`, `package`,
  `control`, `xlMacrosheet`, `vbaProject`) et les types déclarés ne sont pas lus pour ces catégories ; la boucle des
  relations (`:120`) ne regarde que `TargetMode="External"`. [lu] `workbookSheets` (`src/core/imports/xlsx.ts:69`)
  lit toute feuille de `<sheets>` sans regarder le type de relation : une feuille de macros est lue par L comme une
  feuille ordinaire.
- **Preuves.**
  - T3a : feuille de macros Excel 4.0 (`EXEC("calc.exe")`, relation `xlMacrosheet`, type `macrosheet+xml`, nom défini
    `_xlnm.Auto_Open`) rangée sous `xl/worksheets/sheet2.xml` : `activeContent` = `[]`. Témoin sous `xl/macrosheets/` :
    « Feuille de macros Excel 4.0 ».
  - T3b : objet OLE incorporé (relation interne `oleObject`) rangé sous `ppt/objets/`, `xl/objets/`, `word/objets/` :
    pas de constat « Objet incorporé » (PPTX et XLSX : seulement la « partie illisible » de M2R3-L-1 ; DOCX : `[]`).
    Témoins sous `embeddings/` : signalés.
  - T3c : contrôle ActiveX d'une feuille (`<controls>`, relation `control`) rangé sous `xl/controles/` : `[]` ; témoin
    sous `xl/activeX/` : signalé.
  - [hypothèse forte, Office absent] Office retrouve ces parties par leurs relations, pas par le nom du dossier.
    [hypothèse] Excel refuse peut-être une feuille de macros dans un `.xlsx` (type principal sans macros).
- **Antériorité.** DOCX (`word/embeddings/`, `word/activeX/`) depuis EC-31, **déjà dans l'assemblage** ; `xl/` et `ppt/`
  depuis la mission 2 (non intégrée). Aucune revue précédente ne l'a relevé.
- **Correction proposée.** Signaler aussi par le type de relation (`oleObject`, `package`, `control`,
  `activeXControlBinary`, `vbaProject`, `xlMacrosheet`, `xlIntlMacrosheet`) et par le type déclaré (`macrosheet`,
  `activeX`, `vbaProject`, `oleObject`), quel que soit le chemin. Tests : T3a à T3c inversés, pour les trois formats.

### M2R3-L-4 — [démontré] Réserve (préexistant, tous formats) : bornes génériques de la lecture XML et de l'aperçu rendu

- **Nombre de nœuds XML.** Aucune borne hors de la taille décompressée (4 × 50 Mo). Bombes : DOCX de 176 Ko
  (20 millions de `<w:p/>`) et ODT de 352 Ko (20 millions de `<text:p/>`) : **« JavaScript heap out of memory »** à
  l'inspection (tas de 2 048 Mo). Même cause pour `.odt` de 442 Ko à `text:c = "1000"` (M2R3-L-6). Préexistant :
  DOCX et ODT sont dans l'assemblage. [extrapolation] Avec 33 millions de nœuds (borne des 200 Mo), le tas d'Electron
  (environ 4 Go, [hypothèse]) serait aussi dépassé.
- **Aperçu rendu.** Le budget de 20 000 000 de caractères vaut par partie **lue**, pas pour le document **rendu** : une
  ligne de liste répétée multiplie le texte. T5a : ligne de 10 000 000 de caractères × 5 éléments → aperçu de 50 millions
  de caractères. Bombes : ligne de 19 millions (fichier de 3,8 Ko) × 100 éléments → 1,9 milliard de caractères en 16 s,
  tas 1 148 Mo ; × 150 → 2,85 milliards, 28,6 s, tas 1 719 Mo (au bord du plafond). `documents.previewTemplate` avec
  un projet utilise ses vraies listes (`service.ts:892`) ; l'aperçu d'exemple n'en a que deux (`sources.ts:426`). Même
  multiplication en DOCX (texte brut compressible). Les aperçus XLSX et ODS relisent le rendu avec leurs bornes : non
  concernés.
- **Proposition.** Nouvel écart (coordination) : borne de nœuds par partie dans `parseXml` (ou de taille décompressée
  par partie) ; borne de caractères de l'aperçu rendu, commune aux adaptateurs. Pas un préalable propre à L : le défaut
  est déjà dans l'assemblage.

### M2R3-L-5 — [démontré] Mineur : profondeur mesurée sur le texte brut contournée par une instruction de traitement

- **Où.** `src/core/documents/xml.ts:231` (`rawDepthExceeds`) : une balise `<?…` se termine au premier `>` hors
  guillemets ; l'analyseur (`xml.ts:78`) la termine à `?>`. Un guillemet ou des balises dans l'instruction faussent le
  décompte.
- **Preuves.** T4a : `<a><?x "?>` puis 20 000 niveaux : `rawDepthExceeds` faux, `depthExceeds` vrai ; même écart avec
  `<?x </b></b>…?>`. T4b (20 000 niveaux derrière `<?x "?>`) : feuille, classeur et en-tête de page → aperçu et
  génération refusés en `VALIDATION` avec le détail **« Maximum call stack size exceeded »** (7 opérations) ;
  inspection : message de profondeur (le détecteur analyse), sauf l'en-tête (`sheetFacts`, `text()` récursif,
  `xlsx-template.ts:204`). Bombe `xlsx-pi 100000` : même détail, 0,5 s. Pas de plantage : refus sans message utile.
- **Correction proposée.** Sauter `<?…?>` jusqu'à `?>` (comme l'analyseur) ; rendre `text()` de `sheetFacts` itératif.

### M2R3-L-6 — [démontré] Mineur : estimation des espaces contournée par `text:c = "1000"`

- **Où.** `src/core/documents/odf.ts:641` : l'estimation cherche `:c=` sans espace ; `c = "1000"` (XML valide) lui
  échappe. Le décompte exact après analyse (`odt.ts:89`) refuse bien.
- **Preuves.** Bombes : `.odt` de 159 Ko (2,5 milliards d'espaces sous cette forme) refusé en **7,0 à 7,9 s**, tas
  1 131 Mo (0,57 s et moins de 10 Mo sous la forme usuelle) ; `.odt` de 442 Ko : mémoire épuisée pendant l'analyse
  (voir M2R3-L-4). Le test de L annonce « refusé en moins d'une seconde » pour la seule forme usuelle.
- **Correction proposée.** Accepter des espaces autour de `=` dans l'estimation ; la borne de nœuds (M2R3-L-4) ferme le
  reste.

### M2R3-L-7 — [démontré] Mineur : test de temps de L fragile sous charge

- **Où.** `tests/unit/formats-robustesse-3.test.ts:213` : `expect(ms).toBeLessThan(1000)` pour l'inspection d'un `.odt`
  de 60 Mo décompressés (décompression, décodage et estimation compris).
- **Preuves.** Deux passages de `npm run verify` sur la fusion (`77a86ae` + L, charge 17 à 20) : **échec** de ce test
  (1 066 ms, 2 737 ms) ; il passe à charge moindre (verify de la tête de L ; verify final de la fusion `1d555e6` + L,
  charge 11 à 13). Pour les mutations, le seuil a été porté à 5 000 ms dans les copies jetables (sinon chaque mutation
  était « détectée » par ce test). Même fragilité, moindre, pour `formats-robustesse-2.test.ts:87` (200 ms et 1 000 ms).
- **Proposition.** Seuil plus large (par exemple 5 s) ou comparaison avec un témoin mesuré dans le même test.

### M2R3-L-8 — [démontré] Information : temps absolu de l'inspection d'un grand classeur

- Le critère « 80 000 formules matricielles en moins de 2 s » de la revue précédente n'est tenu que par
  `coveredByRanges` (test de L, `formats-robustesse-3.test.ts:224`). Inspection complète (bombes, charge 15 à 17) :
  80 000 formules matricielles **7,6 s** ; 80 000 cellules à emplacement **sans formule** 4,6 s ; 80 000 formules
  simples 6,6 s ; 300 000 : 31,0 s et 22,6 s. Coût linéaire, commun à toute inspection (lecture commune, relecture,
  détecteur). Aucune action demandée à L.

### M2R3-L-9 — [démontré] Mineur : mutations non détectées

- **137 mutations, 117 détectées, 20 non détectées.** Des 9 manques de la revue précédente, 6 sont comblés (R3, R8, R9,
  R10, R20, R33). Restent :
  - **N20** (cellules répétées non comptées dans une ligne) : le test de L annoncé pour N20 (`formats-robustesse-3.test.ts:289`)
    est rattrapé par le contrôle de fin de ligne, même message ; il n'isole pas la borne ;
  - **R17, R19** (Default ignoré, casse de l'extension) : S1c et S3 de L visent des feuilles **lues par L** (relation
    désormais sans casse) ; le Default n'y sert plus. Il faut une partie non lue par L (diapositive `.dat`) ;
  - **R24** (profondeur des métadonnées) : redondant en XLSX et PPTX (détecteur et `unreadableParts` avant) ; en DOCX,
    `identifyingOf` passe avant `unreadableParts` (`docx.ts:68-69`) : chemin sans test.
- Mutations nouvelles non détectées :
  - **équivalentes ou presque** : T6 (sélection des `.rels` : retenus dans les deux cas), **T7** (exclusion des images
    retirée : aucun test ne change, car la règle ne joue que dans les cas de M2R3-L-2), T36 (dessin : parcours déjà
    itératif), T37 (texte du dessin lu en entier : diffère seulement pour un emplacement à cheval sur deux paragraphes) ;
  - **manques de tests** : T15 (décompte exact de `text:s` : seule la forme usuelle est essayée, que l'estimation
    arrête avant) ; **T16** (appel naïf rétabli dans l'inspection : le test de linéarité, rapport inférieur à 8, le
    tolère) ; T24, T25, T26 (sélection des métadonnées DOCX et PPTX, relations exclues) ; T28 (profondeur brute du
    classeur : le détecteur rend le même message) ; **T30** (`rawDepthExceeds` compte les balises auto-fermantes :
    tout classeur réel de plus de 256 cellules `<c …/>` serait refusé, et aucun test ne le voit) ; **T31 à T35** (un mot
    retiré du filtre `MAY_IDENTIFY` : masqué par un autre mot de la même partie de test).
- Compte rendu de L : « mutations … (images, décompte exact du texte, sélection des métadonnées …) : toutes
  détectées ». Mesuré : T7, T15, T24 à T26 ne le sont pas (formes de mutation de la revue).
- **Correction proposée.** Un test par borne et par règle, isolé : N20 (ligne assez longue pour que le contrôle de fin
  de ligne ne suffise pas, ou message avec la colonne) ; Default et casse sur une partie non lue par L ; une feuille de
  300 cellules auto-fermantes acceptée ; T6 de la revue (un exemple par règle du filtre) ; forme `c = "…"` ;
  sélection des métadonnées DOCX et PPTX (S14 en DOCX) ; linéarité mesurée sur `coveredByRanges` à l'appel de
  l'inspection (ou rapport inférieur à 5).

### Informations (aucune action demandée à L)

- **I-1 [démontré].** `coveredByRanges` ramène une colonne au-delà de XFD sur XFD (`xlsx-template.ts`, `clamp`) : une
  plage invalide `XFE1:XFF1` « couvre » `XFD1` (T7). Référence invalide pour Excel ; effet prudent (problème signalé).
- **I-2 [démontré].** T2c : Override à `/` final ou à `%2E` (noms invalides pour l'OPC) : la partie `.dat` visée n'est
  pas analysée. [hypothèse] Office refuse ces noms.
- **I-3 [démontré].** Signe kelvin dans une cible de relation (T2a) : L lit la feuille `xl/k/f2.dat` (repli Unicode) ;
  [hypothèse] Excel ne la trouverait pas. Sans risque (L lit plus, pas moins).
- **I-4 [démontré].** S16 : la génération d'un classeur ODS de 10 millions de cellules répétées reste acceptée (2 ms) :
  elle ne développe pas les répétitions. Un tel modèle est refusé à l'import (inspection). À écrire au contrat (texte
  L-6 (2)).
- **I-5 [lu].** Compte rendu de L : « 119 fichiers (1 ignoré), 1 362 tests (4 ignorés), e2e 60 (1 ignoré) ». Mesuré sur
  la tête : identique.
- **I-6 [lu].** Filtre rapide `MAY_IDENTIFY` (`library.ts:166`) : chaque règle de `library.ts` y a son mot ; T6 (onze
  parties, une par règle) : toutes relevées.

## Mutations

Référence : 19 fichiers de tests ciblés (les 17 de la revue précédente, `tests/unit/formats-robustesse-3.test.ts` et
`tests/integration/formats-robustesse.test.ts`), **364 tests réussis**. Chaque fichier modifié est restauré après la
mutation (copies vérifiées propres à la fin). Deux copies en parallèle, option `--bail=1` (arrêt au premier échec).
Script : `gen/revue-m2r3-L-mutations.py` ; journaux : `gen/revue-m2r3-L-mutations-1.log`, `-2.log`, `-3.log`,
`-reference.log` ; premier passage abandonné (`-1-abandon.log`, `-2-abandon.log`) : le test de temps de L de
M2R3-L-7 échouait sous la charge et « détectait » toute mutation.
- Ajustements du banc, dans les copies jetables seulement : seuil de `formats-robustesse-3.test.ts:213` porté de
  1 000 à 5 000 ms ; pour le rejeu de M26, R29, R30 (d'abord « détectées » par le seul test de temps de
  `formats-robustesse-2.test.ts:87`, sans rapport avec elles), seuils de ce test portés à 5 000 et 20 000 ms : les
  trois restent détectées par un test qui les concerne.
- Motifs adaptés au code de la relance : M4, M11, M17, M31, M32, N33, R16 à R21, R29, R30 (même intention). N25 et N26
  sans objet (contrôle retiré par L). N4 est détectée par blocage (délai de 480 s). Préfixe T : corrections de la
  relance 3.

| # | Mutation | Fichier | Résultat |
|---|---|---|---|
| M1 | XLSX : valeur =,+,-,@ écrite comme formule | `xlsx-template.ts` | détectée |
| M2 | ODS : valeur = écrite comme formule (table:formula) | `odt.ts` | détectée |
| M3 | XLSX : ligne de liste non dernière acceptée | `xlsx-template.ts` | détectée |
| M4 | XLSX : formule dans la ligne de liste acceptée | `xlsx-template.ts` | détectée |
| M5 | XLSX : noms _pos. du modèle non retirés | `xlsx-template.ts` | détectée |
| M7 | XLSX : valeur relue = cellule entière (texte du modèle ignoré) | `xlsx-template.ts` | détectée |
| M8 | XLSX : une seule ligne de liste écrite | `xlsx-template.ts` | détectée |
| M9 | XLTX : type du paquet non converti | `xlsx.ts` | détectée |
| M10 | XLSX : feuilles non lues par le détecteur (parties choisies par nom, sans les feuilles) | `xlsx.ts` | détectée |
| M11 | XLSX : export sans retrait (docProps/core.xml conservé) | `xlsx.ts` | détectée |
| M13 | PPTX : readsBack vrai | `pptx.ts` | détectée |
| M14 | service : contrôle readsBack retiré | `service.ts` | détectée |
| M15 | PPTX/POTX/PPSX : type du paquet non converti | `pptx.ts` | détectée |
| M16 | PPTX : aucune partie lue par le détecteur | `pptx.ts` | détectée |
| M17 | PPTX : export sans retrait | `pptx.ts` | détectée |
| M18 | PPTX : notes de l’orateur non traitées | `pptx.ts` | détectée |
| M19 | détecteur : liaison DDE non signalée | `active-content.ts` | détectée |
| M20 | détecteur : connexion de données non signalée | `active-content.ts` | détectée |
| M21 | détecteur : formule externe (DDE, WEBSERVICE) non signalée | `active-content.ts` | détectée |
| M22 | détecteur : objets incorporés xl/ et ppt/ non signalés | `active-content.ts` | détectée |
| M23 | détecteur : macros xl/vbaProject.bin et ppt/vbaProject.bin non signalées | `active-content.ts` | détectée |
| M24 | détecteur : feuilles de macros Excel 4.0 non signalées | `active-content.ts` | détectée |
| M25 | détecteur : liaison OLE non signalée | `active-content.ts` | détectée |
| M26 | détecteur ODS : formule DDE/WEBSERVICE non signalée | `active-content.ts` | détectée |
| M27 | détecteur ODS : plage liée à une base non signalée | `active-content.ts` | détectée |
| M28 | métadonnées : auteurs des commentaires XLSX non détectés | `library.ts` | détectée |
| M29 | métadonnées : auteurs des commentaires XLSX détectés mais non retirés | `library.ts` | détectée |
| M30 | métadonnées : personnes et auteurs PPTX non retirés | `library.ts` | détectée |
| M31 | ODS : règle de la ligne de liste retirée | `odt.ts` | détectée |
| M32 | ODS : feuille non ramenée à 1 048 576 lignes | `odt.ts` | détectée |
| M33 | ODP : aperçu sans découpage par diapositive | `odt.ts` | détectée |
| M34 | ODS : répétitions non bornées (MAX_REPEAT retiré) | `ods.ts` | détectée |
| N1 | _pos. : casse exacte au retrait (isReservedName) | `xlsx-template.ts` | détectée |
| N2 | _pos. : nom brut au retrait (entités non décodées) | `xlsx-template.ts` | détectée |
| N3 | _pos. : avertissement d’inspection retiré | `xlsx.ts` | détectée |
| N4 | relecture : motif à retour arrière rétabli (extractValue) | `xlsx-template.ts` | détectée (délai dépassé) |
| N5 | ppaction : programme et macro traités comme navigation | `active-content.ts` | détectée |
| N6 | ppaction : seul hlinkClick lu (survol et hlinkMouseOver ignorés) | `active-content.ts` | détectée |
| N7 | ppaction : casse exacte | `active-content.ts` | détectée |
| N8 | ppaction : espaces non retirés | `active-content.ts` | détectée |
| N9 | ppaction : contrôle p:control non signalé | `active-content.ts` | détectée |
| N10 | ppaction : PPTX, diapositives non lues (relations et types seulement) | `pptx.ts` | détectée |
| N11 | ppaction : espaces de noms stricts DrawingML retirés | `active-content.ts` | détectée |
| N12 | DDE : feuille hors xl/worksheets/ (retour au filtre par nom de la mission 2) | `xlsx.ts` | détectée |
| N13 | DDE : noms définis non analysés | `active-content.ts` | détectée |
| N14 | DDE : espace de noms strict SpreadsheetML retiré | `active-content.ts` | détectée |
| N15 | absPath : non détecté | `library.ts` | détectée |
| N16 | absPath : non retiré | `library.ts` | détectée |
| N17 | fileSharing userName : règle retirée | `library.ts` | détectée |
| N18 | révisions partagées : règle headers retirée | `library.ts` | détectée |
| N19 | MAX_ODS_CELLS : borne très haute | `ods.ts` | détectée |
| N20 | MAX_ODS_CELLS : cellules répétées non comptées | `ods.ts` | **non détectée** |
| N21 | MAX_ODS_CELLS : budget jamais décompté (borne par ligne seulement) | `ods.ts` | détectée |
| N22 | TEMPLATE_MAX_CELLS : total du classeur non contrôlé | `xlsx-template.ts` | détectée |
| N23 | TEMPLATE_MAX_CELLS : readSheet appelé sans maxCells (borne par défaut 2 000 000) | `xlsx-template.ts` | détectée |
| N24 | TEMPLATE_MAX_CELLS : borne très haute | `xlsx-template.ts` | détectée |
| N27 | en-tête ou pied de page : problème retiré | `xlsx-template.ts` | détectée |
| N28 | tableau Excel : problème retiré | `xlsx-template.ts` | détectée |
| N29 | dernière ligne du tableur : problème retiré | `xlsx-template.ts` | détectée |
| N30 | dernière ligne du tableur : génération non bornée | `xlsx-template.ts` | détectée |
| N31 | cellule calculée visée par un emplacement : problème retiré | `xlsx-template.ts` | détectée |
| N32 | zone de texte : problème retiré | `xlsx.ts` | détectée |
| N33 | compte rendu de génération : emplacements hors cellules non signalés | `xlsx.ts` | détectée |
| N34 | ligne remplie : une formule ne compte plus | `xlsx-template.ts` | détectée |
| N35 | ODS : ligne remplie au texte seulement (règle d’origine) | `ods.ts` | détectée |
| N36 | ODS : formule de la ligne de liste acceptée | `ods.ts` | détectée |
| N37 | message : accord « attendue » retiré | `odt.ts` | détectée |
| R1 | ODS : borne par cellule (32 767) retirée | `ods.ts` | détectée |
| R2 | ODS : budget de caractères non contrôlé | `ods.ts` | détectée |
| R3 | ODS : budget de caractères jamais décompté | `ods.ts` | détectée |
| R4 | ODS : lignes répétées non comptées dans les caractères | `ods.ts` | détectée |
| R5 | XLSX : borne par cellule (32 767) retirée | `xlsx-template.ts` | détectée |
| R6 | XLSX : borne du classeur en caractères retirée | `xlsx-template.ts` | détectée |
| R7 | text:c : borne de 1 000 espaces portée à 2 milliards | `odf.ts` | détectée |
| R8 | paragraphe ODF : borne de 1 000 000 de caractères retirée | `odf.ts` | détectée |
| R9 | relecture ODF : bornes des valeurs retirées | `odf.ts` | détectée |
| R10 | texte d’une cellule ODF : borne retirée | `odf.ts` | détectée |
| R11 | DDE : apostrophe avant « \| » non sautée | `active-content.ts` | détectée |
| R12 | DDE : guillemet devant le nom accepté | `active-content.ts` | détectée |
| R13 | DDE : forme apostrophe puis point d’exclamation non reconnue | `active-content.ts` | détectée |
| R14 | DDE : fonctions WEBSERVICE, RTD, CALL non repérées | `active-content.ts` | détectée |
| R15 | DDE : apostrophe après « \| » non sautée | `active-content.ts` | détectée |
| R16 | types déclarés : Override ignoré | `package.ts` | détectée |
| R17 | types déclarés : Default ignoré | `package.ts` | **non détectée** |
| R18 | types déclarés : parties lues par L (relations) ignorées | `package.ts` | détectée |
| R19 | types déclarés : extension comparée avec la casse | `package.ts` | **non détectée** |
| R20 | types déclarés : filtre « xml » retiré (toute partie déclarée analysée) | `package.ts` | détectée |
| R21 | détecteur : retour au filtre `.xml` sur le nom | `active-content.ts` | détectée |
| R22 | profondeur : borne commune portée à 10⁹ | `xml.ts` | détectée |
| R23 | profondeur : contrôle du détecteur retiré | `active-content.ts` | détectée |
| R24 | profondeur : contrôle des métadonnées retiré | `library.ts` | **non détectée** |
| R25 | profondeur : contrôle des parties lues par les adaptateurs retiré | `package.ts` | détectée |
| R26 | ODS : liste à la dernière ligne du tableur acceptée | `ods.ts` | détectée |
| R27 | ODS : numéro de ligne sans les répétitions | `ods.ts` | détectée |
| R28 | XLSX : plages calculées non relevées | `xlsx-template.ts` | détectée |
| R29 | XLSX : cellule couverte par une plage calculée non signalée | `xlsx-template.ts` | détectée |
| R30 | XLSX : ligne de liste dans une plage calculée acceptée | `xlsx-template.ts` | détectée |
| R31 | XLSX : table de données (dataTable) non relevée | `xlsx-template.ts` | détectée |
| R32 | détecteur : hlinkMouseOver seul ignoré | `active-content.ts` | détectée |
| R33 | XLSX : plage inversée non normalisée (parseRange) | `xlsx-template.ts` | détectée |
| T1 | casse : Override comparé avec la casse | `package.ts` | détectée |
| T2 | casse : nom de l’entrée non ramené en minuscules | `package.ts` | détectée |
| T3 | casse : entrée désignée par une relation cherchée à la casse exacte | `package.ts` | détectée |
| T4 | feuille désignée mais absente : ignorée en silence | `xlsx.ts` | détectée |
| T5 | détecteur : toute partie `.rels` traitée comme relations | `active-content.ts` | détectée |
| T6 | sélection : toute partie `.rels` retenue comme relations | `package.ts` | **non détectée** |
| T7 | images : jamais exclues | `package.ts` | **non détectée** |
| T8 | aperçu : motif `(\s\\|\s)+$` rétabli | `ods.ts` | détectée |
| T9 | dessin : motif `/<[^>]*>/g` rétabli à l’inspection | `xlsx.ts` | détectée |
| T10 | en-têtes : second motif rétabli sur toute entrée de xl/worksheets/ | `xlsx.ts` | détectée |
| T11 | relecture ODF : motif `/\n+$/` rétabli | `odf.ts` | détectée |
| T12 | budget ODF : estimation avant analyse retirée | `odt.ts` | détectée |
| T13 | budget ODF : décompte exact après analyse retiré | `odt.ts` | détectée |
| T14 | budget ODF : borne portée à 10¹² | `odf.ts` | détectée |
| T15 | budget ODF : `text:s` compté pour un caractère dans le décompte exact | `odf.ts` | **non détectée** |
| T16 | plages : parcours naïf rétabli | `xlsx-template.ts` | **non détectée** |
| T17 | plages : plages terminées jamais retirées | `xlsx-template.ts` | détectée |
| T18 | plages : bornes de colonne décalées (fin exclue) | `xlsx-template.ts` | détectée |
| T19 | ODS : dépassement non signalé (génération acceptée) | `ods.ts` | détectée |
| T20 | ODS : ligne vide finale jamais retirée (raccourcie seulement) | `ods.ts` | détectée |
| T21 | ODS : bornes non appliquées à l’inspection | `odt.ts` | détectée |
| T22 | métadonnées XLSX : sélection par nom `.xml` (inspection) | `xlsx.ts` | détectée |
| T23 | métadonnées XLSX : copie par nom `.xml` | `xlsx.ts` | détectée |
| T24 | métadonnées DOCX : sélection par nom `.xml` (inspection et copie) | `docx.ts` | **non détectée** |
| T25 | métadonnées PPTX : sélection par nom `.xml` (inspection) | `pptx.ts` | **non détectée** |
| T26 | métadonnées : relations comprises dans la sélection | `package.ts` | **non détectée** |
| T27 | parties illisibles : contrôle de profondeur retiré | `package.ts` | détectée |
| T28 | classeur : profondeur sur le texte brut retirée (modelOf) | `xlsx.ts` | **non détectée** |
| T29 | classeur : refus de profondeur reformulé en « fichier inexploitable » | `xlsx.ts` | détectée |
| T30 | rawDepthExceeds : balises auto-fermantes comptées | `xml.ts` | **non détectée** |
| T31 | filtre rapide : « absPath » retiré | `library.ts` | **non détectée** |
| T32 | filtre rapide : « user-defined » retiré | `library.ts` | **non détectée** |
| T33 | filtre rapide : « Template » retiré | `library.ts` | **non détectée** |
| T34 | filtre rapide : « displayName » retiré | `library.ts` | **non détectée** |
| T35 | filtre rapide : « HyperlinkBase » retiré | `library.ts` | **non détectée** |
| T36 | dessin : profondeur non contrôlée (drawingPlaceholders) | `xlsx.ts` | **non détectée** |
| T37 | dessin : texte hors paragraphes lu (parcours complet) | `xlsx.ts` | **non détectée** |

Bilan : **137 mutations exécutées ; 117 détectées ; 20 non détectées**, dont 4 équivalentes ou presque (T6, T7, T36, T37)
et 16 manques de tests (N20, R17, R19, R24, T15, T16, T24, T25, T26, T28, T30 à T35 : M2R3-L-9).

## Chevauchements

- `node scripts/controle/check-overlaps.mjs --chantier L`, depuis une copie de l'assemblage `77a86ae`, de `a04d6df`,
  puis de `2547e48` : 0 bloquant nouveau, 0 connu, **0 à examiner** (le `SYMBOLE_DOUBLE` `MAX_CELL_CHARS` de la revue précédente
  a disparu), 0 information ; L : 26 commits non intégrés ; **« aucun chevauchement trouvé »**, sortie 0.
- `--statique` sur l'assemblage `a04d6df` et `2547e48`, sur la tête `3b76bcc` et sur la fusion : « aucun chevauchement trouvé »,
  sortie 0.
- `git diff de868f7 2547e48` (relances 2 et 3 de N, 4 et 5 de M, 4 de K, EC-48) : aucun fichier commun avec L.
- Les 47 fichiers de `git diff a04d6df...3b76bcc` sont tous dans « Fichiers attribués » de la fiche de L ; les 18 de la
  relance aussi.
- Aucun fichier de la coordination (`src/core/imports/**`, `src/backend/util/**`, `docs/coordination/**`,
  `docs/STATUS.md`, `docs/CONTRACTS.md`, `docs/conception/**`, `scripts/**`, `package*.json`), de K
  (`src/core/access/**`), de M (`src/core/connectors/**`, `src/core/providers/**`) ni de N (`src/core/extensions/**`,
  `src/backend/modules/extensions/**`) n'est modifié.
- `git merge-tree --write-tree 3b76bcc` avec K `5a3c5b2` puis `d79a0fc`, M `9630da3` puis `cc6252a`, N `3d22cf3` puis
  `662378d` : sortie 0, sans conflit ; aucun fichier commun ; avec l'assemblage `2547e48` : sans conflit.
- Réutilisations imposées [lu, `git grep` sur `3b76bcc`] : `readSheet` appelé par l'import, les connecteurs et
  `xlsx-template.ts:244` seulement ; `editSheetXml` par les connecteurs et `xlsx-template.ts:458` ; un seul détecteur
  (`findActiveContent`, `findOdfActiveContent`) ; un seul ZIP (`src/backend/util/zip.ts`) ; un seul analyseur XML
  (`src/core/documents/xml.ts`) ; `src/core/imports/xlsx.ts` non modifié (son parcours itératif vient de la
  coordination, `de868f7`).
- **Verdict (P-3) : aucun chevauchement trouvé.**

## Commandes et résultats

| Commande (copie temporaire) | Résultat |
|---|---|
| `npm run verify`, tête `3b76bcc` | sortie 0 ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **119 fichiers (118 réussis, 1 ignoré), 1 362 tests réussis, 4 ignorés** ; **e2e : 60 réussis, 1 ignoré** (5,2 min) ; total 7 min 13 s ; `gen/revue-m2r3-L-verify-3b76bcc.log` |
| Fusion à blanc assemblage `77a86ae` + L : `git merge-tree --write-tree` (arbre `662fe2e`, sans conflit), `git read-tree -u --reset`, `npm run verify` (deux passages, charge 17 à 20) | **sortie 1** les deux fois, au stade des tests unitaires (e2e non lancés) : **2 échecs de temps** sur 1 379 tests : `formats-robustesse-3.test.ts` (« refusé en moins d'une seconde » : 1 066 ms, puis 2 737 ms ; M2R3-L-7) et `backup-interruptions.test.ts` (délai de 20 s dépassé, deux tests différents ; hors L) ; 1 373 réussis, 4 ignorés ; `gen/revue-m2r3-L-fusion-verify-1.log`, `-2.log` |
| Fusion à blanc **`1d555e6` + L** (arbre `74ef45f`, sans conflit) : `git read-tree -u --reset`, `npm run verify` (charge 11 à 13) | **sortie 0** ; typage vert ; frontières « conformes » ; « aucun chevauchement trouvé » ; **119 fichiers (118 réussis, 1 ignoré), 1 379 tests réussis, 4 ignorés** ; **e2e : 60 réussis, 1 ignoré** (6,9 min) ; total 12 min 1 s ; `gen/revue-m2r3-L-fusion-verify.log` |
| Tête finale **`2547e48`** : `git merge-tree --write-tree 2547e48 3b76bcc` ; `check-overlaps.mjs --chantier L` et `--statique` (copie de `2547e48`) ; essais X1 à X9 et `extensions-formats.test.ts` sur la fusion `2547e48` + L (arbre `6c562b5`) | sortie 0 sans conflit ; « aucun chevauchement trouvé » (0 bloquant, 0 à examiner), sortie 0 ; **16 réussis** (9 + 7), mêmes constats qu'à `a04d6df` ; `gen/revue-m2r3-L-overlaps-*-2547e48.log`, `gen/revue-m2r3-L-fusion-2547e48-extensions.log` |
| Fusion `77a86ae` + L : essais d'extension X1 à X8 (`zz-revue-m2r3-L-ext`) et `tests/integration/extensions-formats.test.ts` (N) | **15 réussis** (8 + 7) ; X1 à X6 : `template_active_content`, `refused` ; X7 : aucun constat, `add` (M2R3-L-2) ; X8 : `template_unreadable_metadata`, `refused` (M2R3-L-1) ; `gen/revue-m2r3-L-fusion-extensions.log` |
| X9 sur la fusion `a04d6df` + L, puis sur l'assemblage `a04d6df` seul | fusion : `template_unreadable_metadata`, `refused` ; assemblage : aucun constat, `add` ; `gen/revue-m2r3-L-x9-revue-l-m2r3-fusion.log`, `-assemblage.log` |
| Témoin T8b/T8c sur l'assemblage `a04d6df`, puis sur la tête | assemblage : `unreadable` = `[]`, copie faite ; tête : refus « la partie word/fonts/font1.odttf est illisible » ; `gen/revue-m2r3-L-temoin-assemblage.log`, `-tete.log` |
| `git merge-tree --write-tree 3b76bcc` avec K `5a3c5b2`, M `9630da3`, N `3d22cf3`, puis K `d79a0fc`, M `cc6252a`, N `662378d` | sortie 0, sans conflit, les six fois ; aucun fichier commun |
| `node scripts/controle/check-overlaps.mjs --chantier L` (copie de l'assemblage `77a86ae`, `a04d6df`, puis `2547e48`) | sortie 0 ; 0 bloquant, 0 connu, 0 à examiner, 0 information ; « aucun chevauchement trouvé » ; `gen/revue-m2r3-L-overlaps-chantier-L.log` |
| `--statique` (assemblage `a04d6df` et `2547e48`, tête `3b76bcc`, fusion) | sortie 0 ; « aucun chevauchement trouvé » ; `gen/revue-m2r3-L-overlaps-statique-*.log` |
| `npm run formats:matrice`, puis `npx vitest run tests/unit/formats-matrix.test.ts` (fusion) | sortie 0 ; 10 tests réussis (deux fois) ; MD5 de `docs/formats/MATRICE.md` `3417bb0a48e1c29de1e625a5bc37a2ff` avant, après et sur la tête de L ; `gen/revue-m2r3-L-matrice.log` |
| `npm run licenses` (fusion) | sortie 0 ; `package.json` et `package-lock.json` identiques à l'assemblage ; `gen/revue-m2r3-L-licenses.log` |
| Migrations | aucune ajoutée ni modifiée (`git diff a04d6df` de la fusion) ; `migrations-frozen.test.ts` vert (verify de la tête) |
| Essais de la revue précédente rejoués tels quels, tête `3b76bcc` (5 fichiers, 93 essais) | **20 échecs** (les essais « DÉFAUT », plus O1 et H1), 73 réussis : contrôle croisé ; S8b et S12b passent aussi tels quels (rapport de temps de quelques millisecondes ; pas d'assertion dans le cas d'erreur) ; `gen/revue-m2r3-L-essais-origine.log` |
| Essais rejoués, inversés ou adaptés (`zz-revue-m2r3-L`, `-s`, `-msg`, `-ods`, `-api`) | **93 réussis** ; `gen/revue-m2r3-L-essais-rejeu.log` |
| Essais nouveaux T1a à T8d (`zz-revue-m2r3-L-t`) | **22 réussis** (les « DÉFAUT » constatent les défauts) ; `gen/revue-m2r3-L-essais-t.log`, `-t8.log` |
| Bombes (esbuild puis `node --max-old-space-size=2048`, délai de 300 s), 29 cas | voir Verdict, M2R3-L-4, M2R3-L-6, M2R3-L-8 ; `gen/revue-m2r3-L-bombes.log`, `-bombes-2.log` |
| Balayage des expressions rationnelles (`gen/revue-m2r3-L-regex.cjs`) | 116 littéraux, aucun `new RegExp` ; deux « suspects » examinés : `/ *\n */g` (`sources.ts:446`, précédé d'un `/[ \t]+/g` qui supprime les suites d'espaces : linéaire dans son contexte) et `/ \(.*\)$/` (`odt.ts:97`, appliqué à une constante) ; `gen/revue-m2r3-L-regex.log` |
| Mutations (137), référence 19 fichiers, 364 tests (deux copies en parallèle, `--bail=1`) | **117 détectées, 20 non détectées** (4 équivalentes ou presque) ; M26, R29, R30 rejouées après ajustement d'un test de temps sans rapport : détectées ; `gen/revue-m2r3-L-mutations-*.log`, script `gen/revue-m2r3-L-mutations.py` |

## Non vérifié

- **Ouverture réelle dans Excel, Word, Calc, PowerPoint, Impress** (non installés) : conventions des producteurs
  (M2R3-L-1) ; tolérance d'Office aux déclarations de T1a à T1f (M2R3-L-2) ; lecture d'une partie par sa relation hors
  du dossier usuel et feuille de macros dans un `.xlsx` (M2R3-L-3).
- `npm run verify` sur `2547e48` + L : non relancé (aucun fichier commun ; `npm run verify` complet sur `1d555e6` + L,
  contrôles et essais d'extension sur `2547e48` + L).
- Plafond mémoire du processus principal d'Electron : non mesuré (Node, tas de 2 048 Mo).
- Temps au-delà de 300 s : aucun cas cette fois.
- `npm run verify` sous Windows.

## Demandes au coordinateur

1. **Ne pas intégrer L en l'état.** Relancer L avec M2R3-L-1 à M2R3-L-3 (préalables) ; M2R3-L-5, M2R3-L-6, M2R3-L-7
   et M2R3-L-9 recommandés. Les essais « DÉFAUT » de `gen/essais-2026-09-28-mission2r3-L.test.ts.txt` (T1 à T3, T8,
   X7 à X9) peuvent servir de tests une fois inversés. Tout le reste de la relance est vérifié et peut être gardé.
2. **Assemblage (préexistant).**
   - M2R3-L-3 touche aussi le DOCX intégré (`word/embeddings/`, `word/activeX/`, EC-31) : la relance de L le corrige au
     même endroit (fichiers de L) ; aucune autre action.
   - M2R3-L-4 : ouvrir un écart « bornes génériques de lecture » (nombre de nœuds XML par partie ; texte de l'aperçu
     rendu), responsable proposé L (`xml.ts`, `package.ts`, adaptateurs). Pas un préalable : le défaut est déjà dans
     l'assemblage (DOCX, ODT).
3. **Prévenir N (P-9)** : aucune modification de N requise. X7, X8, X9 se corrigent chez L (sélection des parties). La
   règle M2-N-3 de N (partie illisible porteuse de métadonnées : bloquante) rend M2R3-L-1 visible dans les extensions.
4. **Intégration, en attendant M2R3-L-7** : sur une machine chargée, `npm run verify` peut échouer sur la seule
   assertion de temps de `tests/unit/formats-robustesse-3.test.ts:213`. Relancer ce fichier seul ; l'échec n'est pas un
   défaut du produit.
5. **Textes de report L-6** (à appliquer à l'intégration, **après** correction de M2R3-L-1 à M2R3-L-3 ; ils remplacent
   ceux de la revue précédente ; passages modifiés signalés en italique à la fin de chaque point) :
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
       `tests/unit/formats-robustesse-3.test.ts`, `tests/integration/formats-robustesse.test.ts` | »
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
       `tests/unit/formats-robustesse-3.test.ts`, `tests/integration/formats-robustesse.test.ts` ; divergences non relues
       (dit) | »
     - « | `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp`
       produit un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`,
       `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse-3.test.ts` | »
     - « | `.fodp` (ODF à plat) | LibreOffice | à faire [F2] | à faire [F3] | à faire [F3] | à faire [F3] | — | »
     - Aucune extension ajoutée ni retirée : deux lignes scindées (`.xltx`, `.fodp`). Lignes `.docx`, `.dotx`, `.odt`,
       `.ott` : inchangées (leurs limites nouvelles sont dans la matrice, qui fait foi).
     - *Modifié : preuves `formats-robustesse-3` (unitaire) et `formats-robustesse` (intégration).*
   - (1 suite) `docs/STATUS.md`, UC-23 à UC-28, ajouter : « chantier L, mission 2 (intégrée le <date>, `<commit>`) :
     classeurs (`.xlsx`, `.xltx`, `.ods`, `.ots`) et présentations (`.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp`) comme
     modèles, couverts (matrice `docs/formats/MATRICE.md`, qui fait foi) ; contenu actif des classeurs et des
     présentations détecté (parties XML selon leur type déclaré, noms comparés sans casse ASCII, parties lues par L
     toujours analysées ; macros, objets incorporés et contrôles repérés aussi par leur relation) ; lecture bornée :
     classeurs dès l'inspection (cellules, caractères), texte ODF par partie (ODT compris), profondeur de 256 niveaux
     pour tout format ; métadonnées des paquets OOXML (DOCX compris) lues selon le type déclaré ; divergences des
     présentations PowerPoint non relues (dit) ; ouverture réelle dans Excel, Calc, PowerPoint, Impress : recette ».
     *Modifié : noms sans casse, parties lues, relations, texte ODF, DOCX ; à ajuster au texte réel de la correction de
     M2R3-L-3.*
   - (2) `docs/CONTRACTS.md` : « 2026-09-28 | Module `documents` (L, mission 2) | `TEMPLATE_FORMATS` =
     `['docx','odt','ods','odp','xlsx','pptx']` : un modèle ou un document peut avoir ces formats ;
     `documents.divergences` rend `unavailable` (texte) pour un document `.pptx` (pas de relecture des valeurs) ; lecture
     bornée, refus `VALIDATION` en français : classeur XLSX (inspection, aperçu, génération, relecture) au-delà de
     1 000 000 de cellules (classeur entier), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ;
     classeur ODS (inspection et aperçu ; la génération ne développe pas les répétitions) au-delà de 2 000 000 de
     cellules (répétitions comprises), de 20 000 000 de caractères ou de 32 767 caractères dans une cellule ; toute
     partie de texte ODF (`.odt`, `.ott`, `.ods`, `.ots`, `.odp`, `.otp` ; inspection, aperçu, génération, relecture)
     au-delà de 20 000 000 de caractères, espaces `text:s` compris (1 000 au plus par élément) ; tout format : partie
     imbriquée sur plus de 256 niveaux ; génération ODS refusée quand la liste dépasserait la ligne 1 048 576 ;
     `documents.inspectFile` d'un paquet OOXML (DOCX compris) : `identifying` et `unreadable` portent sur les parties XML
     au sens du type déclaré (noms sans casse), plus seulement sur les noms `*.xml` ; remarque sur les noms `_pos.`
     réservés ; `templateExtensions()` rend 13 suffixes (`.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp,
     .otp, .pptx, .potx, .ppsx`) | additif, sauf les bornes (plus strictes : profondeur pour tous les formats, texte ODF
     pour l'ODT déjà intégré) et la sélection des parties de métadonnées des DOCX ; un appelant qui compare la liste des
     suffixes à une liste fixe doit être revu (extensions, N : fait en mission 2) ». *Modifié : ODS à l'inspection
     (M2R2-L-8), texte ODF (M2R2-L-3), génération ODS (M2R2-L-7), métadonnées OOXML (M2R2-L-9).*
   - (3) Registre, **mettre à jour les lignes existantes, sans en créer** (P-1) :
     - `UC23.formats-classeurs-modeles` : état « intégré » + commit d'intégration ; fichiers
       `src/core/spreadsheets/{ods,xlsx-template}.ts`, `src/backend/modules/documents/xlsx.ts`, adaptateur `ods` dans
       `src/backend/modules/documents/odt.ts` (et non `{ods,xlsx}.ts`) ; réutilise `src/core/imports/xlsx.ts` (lecture,
       `maxCells`) et `src/core/connectors/xlsx-sheet.ts` (écriture) ; preuves
       `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/integration/formats-robustesse.test.ts`. *Modifié : deux dernières preuves.*
     - `UC23.formats-presentations` : même mise à jour ; fichiers `src/core/presentations/drawingml.ts`,
       `src/backend/modules/documents/pptx.ts`, adaptateur `odp` dans `odt.ts` (et non `{pptx,odp}.ts`) ; preuves
       `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-robustesse.test.ts`,
       `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`,
       `tests/integration/formats-robustesse.test.ts`. *Modifié : deux dernières preuves.*
     - `UC23.contenu-actif` : ajouter « étendu aux classeurs et présentations (parties XML selon leur type déclaré,
       noms sans casse ASCII, parties lues par L toujours analysées ; actions `ppaction://` hors navigation ;
       contrôles ; macros Excel 4.0, objets incorporés et ActiveX repérés aussi par leur relation ; tableur ODF),
       mission 2 de L » — **seulement après correction de M2R3-L-1 à M2R3-L-3**. *Modifié : portée et condition.*
     - `UC23.formats-suites` et `UC40.fournisseurs-documents` : ajouter FMT-2 (partie modèles) et FMT-3, et le champ
       `readsBack` de `DocumentFormatAdapter`. *Inchangé.*
   - (4) N : déjà fait par N (`7598c63`, intégré dans `8b5107d`) ; rien à livrer. *Inchangé.*
6. **Recette.** Excel, Word et PowerPoint lèveraient les hypothèses de M2R3-L-1 (conventions des producteurs),
   M2R3-L-2 (tolérance aux déclarations) et M2R3-L-3 (parties hors des dossiers usuels).

---

Faits vérifiés : [démontré] (exécution), [lu] (lecture du code). Hypothèses : [hypothèse] ; extrapolations :
[extrapolation]. Propositions : « Correction proposée », « Proposition ». Journaux et essais :
`scratchpad/gen/revue-m2r3-L-*`, `scratchpad/gen/essais-2026-09-28-mission2r3-L.test.ts.txt`.
