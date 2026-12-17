# Formats des suites bureautiques — matrice format × opération × fidélité et plan (R-02)

Tenu par la coordination. Créé le 2026-09-27, mis à jour le 2026-09-28 et le 2026-12-07 (tranche Doc-E du mandat D-288 : §2 et §3). Sources : `git show 36ebb85d1:docs/coordination/reponses/REP-20260927-2150-R-02.md`
(décision), `REP-20260927-2203-R-02.md` (précision des opérations), `REP-20260928-0615-R-20.md` (inventaire confirmé).

## 1. Besoin confirmé par le propriétaire

- **Tous les formats des suites Microsoft et LibreOffice**, pas seulement DOCX. L'objectif de couverture large est
  conservé ; aucune réduction silencieuse.
- **Opérations attendues dans Project OS** : **importer, prévisualiser, générer, exporter**.
- **L'édition directe de ces fichiers dans Project OS n'est pas demandée** par cette réponse. L'ouverture dans
  l'éditeur disponible sur le poste (UC-26) reste le moyen de modifier un fichier.
  **Révisé le 2026-12-07 (D-288, D-289 Q1 ; consigné le 2026-12-09, D-14)** : les livrables produits par Project OS se
  modifient en entier dans l'application ; les fichiers reçus, en modifications ciblées (opération « Modifier dans
  Project OS », §2) ; l'ouverture dans l'éditeur du poste (UC-26) reste proposée. Liste des opérations indispensables :
  provisoire (Q20).
- **Matrice explicite** format × opération × fidélité ; **aucun format n'est déclaré couvert sans test**.
- Les modèles génériques sans appartenance restent possibles (R-16).
- **Inventaire confirmé le 2026-09-28 (R-20)** : les familles des suites (documents, tableurs, présentations et
  autres familles de la section 3.4) **et** les produits vendus à part : **diagrammes, planification de projet,
  notes, publication**. La matrice est maintenue ; **aucun support n'est prétendu sans preuve** ; les adaptateurs et
  le corpus de tests se poursuivent.

## 2. Définitions

**Opérations** :
- **Importer** : faire entrer un fichier dans l'espace (modèle, document géré, pièce, ou données tabulaires), avec
  inspection (contenu actif, métadonnées identifiantes, texte visible hors emplacements).
- **Prévisualiser** : afficher le contenu dans Project OS, sans éditeur externe.
- **Générer** : produire un nouveau fichier depuis un modèle et les données du projet (emplacements).
- **Exporter** : produire un fichier de ce format depuis des données de Project OS (vue, registre, rapport, compte
  rendu), ou convertir un document de l'espace vers ce format.
- **Modifier dans Project OS** (ajout du mandat D-288, tranche Doc-E, ligne L2.3-o) : changer le contenu d'une version
  dans l'application, sans éditeur du poste, et l'enregistrer comme nouvelle version (la précédente reste intacte).
- **Diffuser** (même ajout) : remettre une version à un destinataire depuis Project OS, sans programme tiers.
  **Choix de la session, à confirmer (Q7)** : copie à l'identique de la version à l'emplacement choisi ; l'envoi par
  messagerie n'en fait pas partie (case « partiel »).

Les deux opérations sont ajoutées **après** les quatre premières (colonnes M et D de la matrice) : l'ordre I, P, G, E
est gardé. Une colonne « versionnable » n'est pas ajoutée : toute version d'un document de l'espace est gardée
(UC-27), quel que soit son format.

**Fidélité** (pour chaque case) :
- **F0** : non pris en charge.
- **F1** : texte seul (structure perdue).
- **F2** : structure conservée (paragraphes, tableaux, feuilles, diapositives, styles nommés) ; mise en forme
  approchée.
- **F3** : fidèle — tout ce qui n'est pas un emplacement est repris à l'identique (génération, export) ou affiché
  comme dans la suite d'origine (prévisualisation).

**État** : **couvert** seulement si un test automatisé le prouve (fichier de test cité) ; **non testé** si le code
l'accepte sans test ; **à faire** sinon ; **écart bloquant** pour une **opération indispensable** que son module ne
déclare pas (aucune voie dans Project OS : le geste passe encore par l'éditeur du poste). L'ouverture réelle dans Word,
Excel ou LibreOffice n'est vérifiée pour aucun format (recette Windows, R-10).

**Opérations indispensables** (liste provisoire, choix de la session Doc-E à confirmer avec la DSI, Q20) : modifier
dans Project OS et diffuser un document Word (`.docx`), un classeur Excel (`.xlsx`) et une présentation PowerPoint
(`.pptx`) ; diffuser un PDF. Elles sont portées par l'inventaire (`src/core/formats/inventory.ts`, champ `essential`) ;
une opération indispensable sans cible ou déclarée « non testée » est une incohérence signalée par le test de la
matrice. Au 2026-12-07, après la tranche Doc-G du mandat D-288 : aucun écart bloquant (modifier un classeur Excel et une
présentation PowerPoint reçus : partiel F2, édition ciblée décidée par D-289).

## 3. Matrice au 2026-09-27, reportée au 2026-09-28

Abréviations : I = importer, P = prévisualiser, G = générer, E = exporter ; M = modifier dans Project OS, D = diffuser
(colonnes ajoutées par la tranche Doc-E du mandat D-288 : elles figurent seulement dans `docs/formats/MATRICE.md`, les
tableaux ci-dessous gardent l'état reporté au 2026-09-28). Cible proposée entre crochets.

**La matrice générée par les tests fait foi : `docs/formats/MATRICE.md`** (lots FMT-0 et FMT-1 du chantier L, intégrés
le 2026-09-28, `20772a3` ; régénération `npm run formats:matrice`, par qui intègre). Chaque case « couverte » y cite les
tests qui la prouvent. Ce §3 garde l'inventaire confirmé (R-02, R-20 : aucune extension retirée, le test
`formats-matrix.test.ts` le vérifie) et reprend l'état des cases prouvées (report demandé par L-3). Les lignes des
formats traités hors du module Documents (import, journal, connecteurs) sont déclarées par leur module (règle
NOUVEAU-KLMN-3 ; écart EC-45 pour l'import et le journal, chantier M pour les connecteurs). **Report L-4 (intégration de L, `04c80c2`)** : les imports `.mpp` (tâches), `.odb`, `.accdb` (tables) et `.vcf` (contacts) sont attribués à « Import de projets (coordination) » et restent « à faire » ; l'aperçu et l'export « XML de projet » d'un `.mpp` restent au module Documents (L) ; une case n'est « couverte » que si un test qui la prouve a réellement réussi (légende de `MATRICE.md`) ; contenu actif ODF détecté sur le XML analysé (relances 1 à 3 de L).

**Report Doc-E (mandat D-288, L2.3-o, 2026-12-07)** : colonnes M et D dans la matrice générée et à l'écran « Formats
pris en charge ». M : `.docx` **partiel F2** (éditeur par blocs de la tranche Doc-A : titre, intertitres, champs,
paragraphes et tableaux simples ; le reste verrouillé et gardé à l'identique ; commentaires et révisions : montrés
verrouillés avec leur motif, ni acceptés ni refusés dans Project OS) ; `.xlsx` et `.pptx` **écart bloquant** ; `.odt` à
faire ; autres formats sans objet. D : `.docx`, `.xlsx`, `.pptx`, `.pdf`, `.odt` **partiel F3** (bouton « Exporter une
copie… » de la version : copie à l'identique de la tranche Doc-C). Preuves : `tests/integration/mandat-doc-e.test.ts`,
un essai par affirmation du détail de chaque case (relecture de la tranche, réserve R1). Word, Excel et PowerPoint réels sous Windows non qualifiés (Q12).

**Report Doc-G (mandat D-288, L2.3-o, 2026-12-07)** : les deux écarts bloquants de Doc-E passent à « partiel ». M : `.pptx`
**partiel F2** (modification ciblée d'une présentation reçue, D-289 Q1 : texte des diapositives, des tableaux et des notes ;
paragraphes à mise en forme mixte, champs et cellules fusionnées verrouillés et gardés à l'identique ; seules les parties
touchées réécrites) ; `.xlsx` **partiel F2** (valeurs des cellules sans formule, écrites par l'écrivain des connecteurs ;
cellules calculées, fusionnées, d'en-tête de tableau et texte enrichi verrouillés ; recalcul demandé à l'ouverture). Un
`.pptm`, un `.xlsm`, un modèle ou un fichier de plus de 16 Mio ne se modifie pas ici (motif dit). Preuves :
`tests/integration/mandat-doc-g-edition.test.ts` (marques `formats:pptx:edit`, `formats:xlsx:edit`) ; pannes et accès
limité : `tests/integration/mandat-doc-g-pannes.test.ts`. Aucun écart bloquant ne reste. PowerPoint et Excel réels sous
Windows non qualifiés (Q12).

**Report L-8 (intégration de la mission 3 de L, 2026-09-29)** : ODF à plat (`.fodt`, `.fods`, `.fodp`) et variantes
à macros (`.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`) couverts par le module Documents (macros jamais
exécutées ni interprétées, signalées, import soumis à confirmation ; génération dans la même variante, macros du modèle
conservées : ADR-L3-1 option (a), choix réversible de la coordination) ; **export des vues** de la méthode (module
« Export des vues », `documents.exportView`) en `.xlsx`, `.ods` et `.csv` : **couvert F2** (valeurs en texte, aucune
formule). Réserves de la revue du moment C à lever par la relance 1 de L : caractères interdits en XML 1.0 (export
ODS, génération ODF et Word) et écriture des archives (fichier temporaire voisin supprimé) : voir
`git show 36ebb85d1:docs/chantiers/controle/revues/2026-09-29-moment-C-mission3-L.md`.

### 3.1 Traitement de texte

| Format | Suite | I | P | G | E | Preuve |
|---|---|---|---|---|---|---|
| `.docx` (document) | Microsoft, LibreOffice | **couvert F3** (modèle, document géré, pièce) | **couvert F1** (texte des paragraphes) [F3] | **couvert F3** (emplacements) | **couvert F3** (copie d'un modèle, métadonnées retirées au choix) | `tests/integration/documents.test.ts`, `tests/e2e/documents.spec.ts`, `tests/integration/imports.test.ts` |
| `.dotx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un `.docx`) | **couvert F3** (copie d'un modèle, métadonnées retirées au choix) | `tests/integration/formats-dotx.test.ts`, `tests/unit/formats-bench.test.ts` (2026-09-28) |
| `.docm`, `.dotm` (avec macros) | Microsoft | **couvert F3** (modèle ; macros jamais exécutées, signalées, confirmation à l'import : EC-31) | **couvert F1** [F2] | **couvert F3** (produit un `.docm`, macros du modèle conservées : ADR-L3-1 (a)) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-macros.test.ts`, `tests/unit/formats-bench.test.ts` |
| `.doc`, `.dot` (97-2003, binaire) | Microsoft | à faire [F2 par conversion] | à faire | à faire | à faire | — |
| `.rtf` | Microsoft, LibreOffice | à faire [F2] | à faire | à faire | à faire | — |
| `.odt`, `.ott` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle ; `.odt` aussi document géré) | **couvert F1** [F3] | **couvert F3** (`.ott` produit un `.odt`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-odf.test.ts`, `tests/unit/formats-bench.test.ts`, e2e `formats.spec.ts` (2026-09-28) ; limite : détection du contenu actif ODF à compléter (relance 1 de L) |
| `.fodt` (ODF à plat) | LibreOffice | **couvert F3** (modèle, document géré) | **couvert F1** [F2] | **couvert F3** (produit un `.fodt`) | **couvert F3** (copie d'un modèle) | `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` |
| `.xml` Word 2003 | Microsoft | à faire [F1] | à faire | — | — | — |

### 3.2 Tableur

| Format | Suite | I | P | G | E | Preuve |
|---|---|---|---|---|---|---|
| `.xlsx` | Microsoft, LibreOffice | **couvert F2** (données d'une feuille : import d'un projet, connecteur) ; **couvert F3** (modèle, module Documents) | **couvert F1** (aperçu tabulaire de l'import ; texte des cellules d'un modèle) [F3] | **couvert F3** (modèle : emplacements dans les cellules, valeurs toujours écrites en texte) | **couvert F2** pour une feuille de connecteur (fidélité déclarée par le chantier M ; seules les cellules synchronisées changent, autres feuilles, styles et formules repris) ; **couvert F3** (copie d'un modèle, métadonnées identifiantes retirées au choix) ; export d'une vue à faire | `tests/integration/imports.test.ts`, `tests/e2e/imports.spec.ts`, `tests/integration/connectors.test.ts`, `tests/unit/xlsx-sheet.test.ts`, `tests/e2e/connectors.spec.ts`, `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`, `tests/unit/formats-robustesse-5.test.ts`, `tests/unit/formats-robustesse-6.test.ts`, `tests/unit/formats-robustesse-7.test.ts`, `tests/integration/formats-robustesse.test.ts` |
| `.xltx` (modèle) | Microsoft | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un `.xlsx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts` |
| `.xlsm`, `.xltm` | Microsoft | **couvert F3** (modèle ; macros jamais exécutées, signalées) | **couvert F1** [F2] | **couvert F3** (produit un `.xlsm`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-macros.test.ts`, `tests/unit/formats-bench.test.ts` |
| `.xlsb` (binaire) | Microsoft | à faire [F2 par conversion] | à faire | — | à faire | — |
| `.xls`, `.xlt` (97-2003) | Microsoft | à faire [F2 par conversion] | à faire | à faire | à faire | — |
| `.ods`, `.ots` (ODF) | LibreOffice (et Microsoft) | **couvert F3** (modèle) | **couvert F1** [F2] | **couvert F3** (`.ots` produit un `.ods`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-classeurs.test.ts`, `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-reels.test.ts` (modèles `.ots` réels de LibreOffice, quand il est installé) |
| `.fods` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F2] | **couvert F3** (produit un `.fods`) | **couvert F3** (copie d'un modèle) | `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` |
| `.csv` | les deux | **couvert F2** (import, connecteur) | **couvert F1** (aperçu de l'import) | — | **couvert F2** (connecteur, journal) | `tests/integration/imports.test.ts`, `tests/integration/connectors.test.ts`, `tests/integration/audit.test.ts` |

### 3.3 Présentation

| Format | Suite | I | P | G | E | Preuve |
|---|---|---|---|---|---|---|
| `.pptx`, `.potx`, `.ppsx` | Microsoft, LibreOffice | **couvert F3** (modèle) | **couvert F1** (texte des diapositives) [F3] | **couvert F3** (`.potx` et `.ppsx` produisent un `.pptx`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse.test.ts`, `tests/unit/formats-robustesse-2.test.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-4.test.ts`, `tests/unit/formats-robustesse-5.test.ts`, `tests/unit/formats-robustesse-6.test.ts`, `tests/unit/formats-robustesse-7.test.ts`, `tests/integration/formats-robustesse.test.ts` ; divergences non relues (dit) |
| `.pptm`, `.potm` | Microsoft | **couvert F3** (modèle ; macros jamais exécutées, signalées) | **couvert F1** [F2] | **couvert F3** (produit un `.pptm`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-macros.test.ts`, `tests/unit/formats-bench.test.ts` |
| `.ppt`, `.pot`, `.pps` (97-2003) | Microsoft | à faire [par conversion] | à faire | à faire | à faire | — |
| `.odp`, `.otp` | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (`.otp` produit un `.odp`) | **couvert F3** (copie d'un modèle) | `tests/integration/formats-presentations.test.ts`, `tests/unit/formats-bench.test.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-reels.test.ts` (modèles `.otp` réels de LibreOffice, quand il est installé) |
| `.fodp` (ODF à plat) | LibreOffice | **couvert F3** (modèle) | **couvert F1** [F3] | **couvert F3** (produit un `.fodp`) | **couvert F3** (copie d'un modèle) | `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` |

### 3.4 Autres familles des suites

| Famille | Formats | Suite | Cible proposée | État |
|---|---|---|---|---|
| Dessin | `.odg`, `.otg`, `.fodg` | LibreOffice | I, P, E (F2) | à faire |
| Formules | `.odf` | LibreOffice | I, P (F1) | à faire |
| Base de données | `.odb` ; `.accdb`, `.mdb` | LibreOffice ; Microsoft | I des tables (F1/F2) | à faire |
| Messagerie | `.msg`, `.eml` | Microsoft | I comme pièce, P (F1) | à faire |
| Agenda, contacts | `.ics` ; `.vcf` | les deux | `.ics` : **E couvert F2** (connecteur agenda, `tests/integration/connectors.test.ts`) ; I à faire ; `.vcf` : I à faire | partiel |
| PDF (sortie commune aux deux suites) | `.pdf` | les deux | E de tout document (F3), P (F3) | à faire |

### 3.5 Produits vendus à part des suites — inclus (R-20, confirmé le 2026-09-28)

| Produit | Formats | Cible proposée | État |
|---|---|---|---|
| Planification de projet | `.mpp` (binaire), `.mpx`, XML de projet ; formats ouverts équivalents | I (tâches, dates, dépendances, ressources) F2 ; P F1 ; E en XML de projet F2 | à faire |
| Diagrammes | `.vsdx`, `.vsd` ; `.odg` (section 3.4) | I comme pièce, P (F3 par conversion, F1 sinon), E du graphe des dépendances F2 | à faire |
| Notes | `.one` (formats d'échange à évaluer) | I du texte F1, P F1 | à faire |
| Publication | `.pub` | I comme pièce, P par conversion, E en PDF | à faire |

Formats binaires propriétaires : lecture par un convertisseur facultatif ou une bibliothèque dont la licence est
évaluée avant adoption ; sans solution, la case reste « à faire » et l'écran le dit (jamais un format retiré en
silence).

## 4. Approche technique proposée (réversible, à consigner en ADR avant chaque lot)

- **Formats ouverts à base d'archive et de XML** (familles OOXML et ODF) : lecture et écriture maîtrisées dans le
  noyau, comme le DOCX aujourd'hui (analyseur XML sans DTD, utilitaire ZIP partagé), avec la même règle de fidélité :
  ce qui n'est pas un emplacement est repris à l'identique.
- **Formats binaires anciens** (`.doc`, `.xls`, `.ppt`, `.xlsb`, `.msg`, `.mpp`…) et **prévisualisation fidèle
  (F3)** : conversion par un convertisseur **facultatif** (par exemple une suite bureautique installée sur le poste,
  utilisée en arrière-plan), détecté à l'exécution ; licences évaluées avant adoption ; aucune dépendance
  obligatoire. Sans convertisseur, l'écran le dit et propose l'ouverture dans l'éditeur du poste : aucun format n'est
  retiré silencieusement.
- **Prévisualisation fidèle** : conversion en PDF puis affichage dans la fenêtre (Chromium affiche le PDF nativement).
- **Contenu actif** (macros, objets incorporés, liens externes) : jamais exécuté, signalé, import sur confirmation
  explicite (règle d'EC-31, étendue à chaque famille).
- **Contrat** : un adaptateur par famille (`DocumentFormatAdapter`, déjà en place pour le DOCX), déclaré avec ses
  opérations et sa fidélité ; la matrice ci-dessus est produite à partir des adaptateurs et des tests (proposition :
  un test de corpus par format, fichiers d'essai produits par chaque suite).

## 5. Plan de livraison proposé (ordre de dépendance, sans date)

| Lot | Contenu | Vérification attendue |
|---|---|---|
| FMT-0 | Corpus d'essai par format (fichiers produits par chaque suite), banc de tests de la matrice, adaptateurs déclarant opérations et fidélité | La matrice est générée par les tests |
| FMT-1 | Traitement de texte ODF (`.odt`, `.ott`) et `.dotx` testé : I, P, G, E | Tests de corpus ; ouverture réelle dans Word et LibreOffice en recette |
| FMT-2 | Tableurs : génération depuis un modèle (`.xlsx`, `.ods`), export des vues et registres | Idem |
| FMT-3 | Présentations (`.pptx`, `.odp`) : I, P, G, E | Idem |
| FMT-4 | PDF : export de tout document et prévisualisation fidèle (convertisseur facultatif) | Idem ; comportement sans convertisseur vérifié |
| FMT-5 | Formats binaires anciens, par conversion (convertisseur facultatif du poste ; conception ADR-L3-2) ; les variantes avec macros (`.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`) sont traitées nativement, macros jamais exécutées (**réalisé**, mission 3 de L, intégrée le 2026-09-29) | Idem |
| FMT-6 | Autres familles (dessin, messagerie, bases de données, formules) et produits à part confirmés par R-20 (planification de projet, diagrammes, notes, publication) | Idem |

**État au 2026-09-28** : FMT-0 (déclarations, inventaire, banc, matrice générée, corpus reproductible, écran « Formats
pris en charge ») et FMT-1 (`.odt`, `.ott`, `.dotx` prouvés) **intégrés** (chantier L, `20772a3`) ; relance 1 de L
(contenu actif ODF, contrôle des preuves) ; FMT-2 et suivants à venir. Ouverture réelle dans Word et LibreOffice : recette
(non vérifiée). Fichiers produits par les suites elles-mêmes : à ajouter au corpus lors de la recette.

**État au 2026-09-29** : FMT-3 (présentations `.pptx`, `.potx`, `.ppsx`, `.odp`, `.otp` comme modèles) et la partie
« modèles » de FMT-2 (classeurs `.xlsx`, `.xltx`, `.ods`, `.ots`) **intégrés** (mission 2 de L, `da2e6d4` ; mission close le
2026-09-29, décision R-32, périmètre de la mission seulement). Restent : export des vues et registres en classeur (fin
de FMT-2), FMT-4 à FMT-6 et les variantes à plat ou à macros listées au §3 (écart EC-05).

**État au 2026-09-29 (mission 3 de L intégrée)** : fin de **FMT-2** (export des vues de la méthode en `.xlsx`, `.ods`,
`.csv`, `documents.exportView`) ; variantes **à macros** de FMT-5 réalisées nativement (`.docm`, `.dotm`, `.xlsm`,
`.xltm`, `.pptm`, `.potm`) ; ODF **à plat** (`.fodt`, `.fods`, `.fodp`) couvert ; FMT-4 et la conversion des binaires
anciens de FMT-5 : conception seulement (ADR-L3-2 de L, convertisseur facultatif déjà installé sur le poste), rien de
construit. Réserves de la revue du moment C en relance (caractères interdits en XML 1.0, écriture des archives).
Ouverture réelle dans Word, Excel, PowerPoint et LibreOffice : recette (non vérifiée).
