# Matrice des formats — format × opération × fidélité

<!-- Fichier GÉNÉRÉ par `tests/unit/formats-matrix.test.ts` à partir de `src/core/formats/**` : ne pas modifier à la main.
     Régénération : `npm run formats:matrice` ; régénérée par qui intègre. -->

Décisions R-02 et R-20 ; définitions : `docs/conception/FORMATS.md` §2. Opérations : I = importer, P = prévisualiser,
G = générer, E = exporter. Fidélité : F1 texte seul, F2 structure conservée, F3 fidèle.

États : **couvert Fn** = prouvé par les tests cités (fichiers exécutés par le test de la matrice ; la marque
`formats:<format>:<opération>` figure dans le titre d’un test réellement passé) ;
« non testé » = accepté par le code sans preuve ; « à faire » = cible de l’inventaire, rien de livré ;
« non déclaré par son module » = le module responsable n’a pas encore publié ses déclarations (jamais « couvert ») ;
« sans objet » = opération non attendue de ce module. L’ouverture réelle dans Word, Excel ou LibreOffice n’est vérifiée
pour aucun format (recette Windows).

## Traitement de texte

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Document Word | `.docx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | existant |
| Modèle Word — un modèle produit un document .docx | `.dotx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Texte ODF | `.odt` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Modèle de texte ODF — un modèle produit un document .odt | `.ott` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Document ou modèle Word avec macros — macros jamais exécutées, signalées (EC-31) | `.docm`, `.dotm` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Word 97-2003 (binaire) — par conversion (convertisseur facultatif) | `.doc`, `.dot` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Texte enrichi | `.rtf` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Texte ODF à plat | `.fodt` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-6 |
| XML Word 2003 | `.xml` | Documents (chantier L) | à faire (cible F1) | à faire (cible F1) | sans objet | sans objet | FMT-6 |

## Tableur

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Classeur Excel | `.xlsx` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | FMT-2 |
| Classeur Excel | `.xlsx` | Connecteurs (chantier M) | **couvert F2** | sans objet | sans objet | **couvert F2** [cible F3] | FMT-2 |
| Classeur Excel | `.xlsx` | Documents (chantier L) | sans objet | à faire (cible F3) | à faire (cible F3) | à faire (cible F3) | FMT-2 |
| Classeur Excel avec macros, modèles — macros jamais exécutées | `.xlsm`, `.xltx`, `.xltm` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Classeur Excel binaire — par conversion | `.xlsb` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | sans objet | à faire (cible F2) | FMT-5 |
| Excel 97-2003 (binaire) — par conversion | `.xls`, `.xlt` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Classeur ODF | `.ods`, `.ots` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F3) | à faire (cible F3) | FMT-2 |
| Classeur ODF à plat | `.fods` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-6 |
| Valeurs séparées (CSV) | `.csv` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | existant |
| Valeurs séparées (CSV) | `.csv` | Connecteurs (chantier M) | **couvert F2** | sans objet | sans objet | **couvert F2** | existant |
| Valeurs séparées (CSV) | `.csv` | Journal (coordination) | sans objet | sans objet | sans objet | **couvert F2** | existant |

## Présentation

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Présentation PowerPoint | `.pptx`, `.potx`, `.ppsx` | Documents (chantier L) | à faire (cible F2) | à faire (cible F3) | à faire (cible F3) | à faire (cible F3) | FMT-3 |
| Présentation PowerPoint avec macros — macros jamais exécutées | `.pptm`, `.potm` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| PowerPoint 97-2003 (binaire) — par conversion | `.ppt`, `.pot`, `.pps` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | à faire (cible F2) | FMT-5 |
| Présentation ODF | `.odp`, `.otp`, `.fodp` | Documents (chantier L) | à faire (cible F2) | à faire (cible F3) | à faire (cible F3) | à faire (cible F3) | FMT-3 |

## Dessin

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Dessin ODF | `.odg`, `.otg`, `.fodg` | Documents (chantier L) | à faire (cible F2) | à faire (cible F2) | sans objet | à faire (cible F2) | FMT-6 |

## Formules

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Formule ODF | `.odf` | Documents (chantier L) | à faire (cible F1) | à faire (cible F1) | sans objet | sans objet | FMT-6 |

## Base de données

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Base de données ODF — import des tables | `.odb` | Import de projets (coordination) | à faire (cible F2) | sans objet | sans objet | sans objet | FMT-6 |
| Base de données Access — import des tables | `.accdb`, `.mdb` | Import de projets (coordination) | à faire (cible F2) | sans objet | sans objet | sans objet | FMT-6 |

## Messagerie

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Message électronique — import comme pièce | `.msg`, `.eml` | Documents (chantier L) | à faire (cible F1) | à faire (cible F1) | sans objet | sans objet | FMT-6 |

## Agenda et contacts

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Agenda (iCalendar) | `.ics` | Connecteurs (chantier M) | à faire (cible F2) | sans objet | sans objet | **couvert F2** | FMT-6 |
| Contacts (vCard) | `.vcf` | Import de projets (coordination) | à faire (cible F2) | sans objet | sans objet | sans objet | FMT-6 |

## PDF

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| PDF — export de tout document, prévisualisation fidèle (convertisseur facultatif) | `.pdf` | Documents (chantier L) | sans objet | à faire (cible F3) | sans objet | à faire (cible F3) | FMT-4 |

## Planification de projet (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Planification de projet (et XML de projet) — import des tâches, dates, dépendances et ressources (import de projets) ; aperçu et export en XML de projet (module Documents) | `.mpp`, `.mpx` | Import de projets (coordination) | à faire (cible F2) | sans objet | sans objet | sans objet | FMT-6 |
| Planification de projet (et XML de projet) | `.mpp`, `.mpx` | Documents (chantier L) | sans objet | à faire (cible F1) | sans objet | à faire (cible F2) | FMT-6 |

## Diagrammes (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Diagramme — import comme pièce ; export du graphe des dépendances | `.vsdx`, `.vsd` | Documents (chantier L) | à faire (cible F1) | à faire (cible F3) | sans objet | à faire (cible F2) | FMT-6 |

## Notes (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Bloc-notes — formats d’échange à évaluer | `.one` | Documents (chantier L) | à faire (cible F1) | à faire (cible F1) | sans objet | sans objet | FMT-6 |

## Publication (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Publication — import comme pièce, aperçu par conversion, export en PDF | `.pub` | Documents (chantier L) | à faire (cible F1) | à faire (cible F3) | sans objet | à faire (cible F3) | FMT-6 |

## Preuves et limites des formats déclarés

### Document Word (.docx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .docx — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : seules les parties dont le nom finit par `.xml` sont lues (une partie XML nommée autrement, ex. `docProps/core.dat` ou `manifest.rdf`, n’est ni lue ni signalée).
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Modèle Word (.dotx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .docx (type du paquet converti) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : seules les parties dont le nom finit par `.xml` sont lues (une partie XML nommée autrement, ex. `docProps/core.dat` ou `manifest.rdf`, n’est ni lue ni signalée).
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Texte ODF (.odt) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .odt — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice ou Word reste à vérifier en recette.
- Limite : Métadonnées : seules les parties dont le nom finit par `.xml` sont lues (une partie XML nommée autrement, ex. `docProps/core.dat` ou `manifest.rdf`, n’est ni lue ni signalée).
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Modèle de texte ODF (.ott) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .odt (type du paquet converti) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : seules les parties dont le nom finit par `.xml` sont lues (une partie XML nommée autrement, ex. `docProps/core.dat` ou `manifest.rdf`, n’est ni lue ni signalée).
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Classeur Excel (.xlsx) — Import de projets

- Importer : couvert F2 — Feuille choisie ; dates, nombres et booléens convertis ; erreurs de formule signalées. — preuves : `tests/integration/imports.test.ts` (marque `formats:xlsx:import`)
- Prévisualiser : couvert F1 — Aperçu sans écriture de la feuille choisie, avec les mêmes contrôles que le CSV. — preuves : `tests/integration/imports.test.ts` (marque `formats:xlsx:preview`)
- Limite : Valeurs enregistrées seulement (formules jamais recalculées) ; cellules fusionnées : valeur de la première cellule ; un tableau par feuille.

### Classeur Excel (.xlsx) — Connecteurs

- Importer : couvert F2 — Classeur d’échange : une feuille nommée, valeurs enregistrées lues (dates comprises). — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:xlsx:import`)
- Exporter : couvert F2 — Seules les cellules synchronisées de la feuille changent ; autres feuilles, styles et formules repris ; une cellule à formule n’est jamais remplacée. — preuves : `tests/integration/connectors-formats.test.ts`, `tests/integration/connectors.test.ts` (marque `formats:xlsx:export`)
- Limite : Une seule feuille synchronisée par connexion ; formules jamais recalculées par Project OS (recalcul demandé à l’ouverture).

### Valeurs séparées (CSV) (.csv) — Import de projets

- Importer : couvert F2 — Une ligne = un objet : champs associés aux colonnes, provenance tracée, lignes en erreur jamais importées, lot annulable. — preuves : `tests/integration/imports.test.ts` (marque `formats:csv:import`)
- Prévisualiser : couvert F1 — Aperçu sans écriture : encodage et séparateur détectés, correspondances proposées, erreurs par ligne. — preuves : `tests/integration/imports.test.ts` (marque `formats:csv:preview`)
- Limite : Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8).

### Valeurs séparées (CSV) (.csv) — Connecteurs

- Importer : couvert F2 — Tableur d’échange : colonnes associées aux champs, valeurs lues et reportées dans le projet (maître par champ, conflits). — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:csv:import`)
- Exporter : couvert F2 — Tableur d’échange écrit : séparateur, encodage et fins de ligne d’origine conservés, lignes inchangées réécrites à l’identique. — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:csv:export`)
- Limite : Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8).

### Valeurs séparées (CSV) (.csv) — Journal

- Exporter : couvert F2 — Événements filtrés du journal, une ligne par événement (UTF-8 avec BOM, séparateur « ; »), libellés lisibles. — preuves : `tests/integration/audit.test.ts` (marque `formats:csv:export`)

### Agenda (iCalendar) (.ics) — Connecteurs

- Exporter : couvert F2 — Agenda sortant : échéances, jalons et réunions, identifiants stables, séquence incrémentée. — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:ics:export`)
- Limite : Import d’un fichier .ics : non prévu dans ce lot (agenda sortant seulement ; l’import d’événements relève du connecteur CalDAV, « conçu »).
