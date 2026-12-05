# Matrice des formats — format × opération × fidélité

<!-- Fichier GÉNÉRÉ par `tests/unit/formats-matrix.test.ts` à partir de `src/core/formats/**` : ne pas modifier à la main.
     Régénération : `npm run formats:matrice` ; régénérée par qui intègre. -->

Décisions R-02 et R-20 ; définitions : `docs/conception/FORMATS.md` §2. Opérations : I = importer, P = prévisualiser,
G = générer, E = exporter. Fidélité : F1 texte seul, F2 structure conservée, F3 fidèle.

États : **couvert Fn** = prouvé par les tests cités (fichiers exécutés par le test de la matrice ; la marque
`formats:<format>:<opération>` figure dans le titre d’un test réellement passé) ;
« partiel Fn » = seul le sous-ensemble indiqué est pris en charge ; les formats exclus restent visibles ;
« non testé » = accepté par le code sans preuve ; « à faire » = cible de l’inventaire, rien de livré ;
« non déclaré par son module » = le module responsable n’a pas encore publié ses déclarations (jamais « couvert ») ;
« sans objet » = opération non attendue de ce module ; **couvert Fn avec convertisseur** = disponible seulement si un
convertisseur facultatif (LibreOffice déjà installé) est présent sur le poste : la chaîne du produit est prouvée avec un
convertisseur simulé et sans convertisseur (« à faire » affiché, rien d’écrit), la conversion réelle dépend du convertisseur.
L’ouverture dans les applications Microsoft sous Windows n’est pas qualifiée ; les preuves de lecture ou de conversion LibreOffice sous Linux sont précisées par format ci-dessous.

## Traitement de texte

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Document Word | `.docx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | existant |
| Modèle Word — un modèle produit un document .docx | `.dotx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Texte ODF | `.odt` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Modèle de texte ODF — un modèle produit un document .odt | `.ott` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-1 |
| Document ou modèle Word avec macros — macros jamais exécutées, signalées ; EC-31 | `.docm`, `.dotm` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | mission 3 de L |
| Word 97-2003 (binaire) — par conversion (convertisseur facultatif) | `.doc`, `.dot` | Documents (chantier L) | **couvert F2 avec convertisseur** | **couvert F1 avec convertisseur** [cible F2] | **couvert F2 avec convertisseur** | **couvert F2 avec convertisseur** | FMT-5 |
| Texte enrichi | `.rtf` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | FMT-5 |
| Texte ODF à plat | `.fodt` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | mission 3 de L |
| XML Word 2003 | `.xml` | Documents (chantier L) | **couvert F1** | **couvert F1** | sans objet | sans objet | FMT-6 |

## Tableur

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Classeur Excel | `.xlsx` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | FMT-2 |
| Classeur Excel | `.xlsx` | Connecteurs (chantier M) | **couvert F2** | sans objet | sans objet | **couvert F2** [cible F3] | FMT-2 |
| Classeur Excel | `.xlsx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-2 |
| Classeur Excel | `.xlsx` | Export des vues (chantier L) | sans objet | sans objet | sans objet | **couvert F2** | FMT-2 |
| Modèle Excel — un modèle produit un classeur .xlsx | `.xltx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-2 |
| Classeur ou modèle Excel avec macros — macros jamais exécutées | `.xlsm`, `.xltm` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | mission 3 de L |
| Classeur Excel binaire — par conversion | `.xlsb` | Documents (chantier L) | **couvert F2 avec convertisseur** | **couvert F1 avec convertisseur** [cible F2] | sans objet | partiel F2 — Petits XLSX/XLTX sans formules : 8 feuilles, 10 000 cellules/positions et 1 million de caractères au plus ; fonctions complexes et structures non conservées refusées, présentation approchée. | FMT-5 |
| Excel 97-2003 (binaire) — par conversion | `.xls`, `.xlt` | Documents (chantier L) | **couvert F2 avec convertisseur** | **couvert F1 avec convertisseur** [cible F2] | **couvert F2 avec convertisseur** | **couvert F2 avec convertisseur** | FMT-5 |
| Classeur ODF | `.ods`, `.ots` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | FMT-2 |
| Classeur ODF | `.ods`, `.ots` | Export des vues (chantier L) | sans objet | sans objet | sans objet | **couvert F2** | FMT-2 |
| Classeur ODF à plat | `.fods` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | mission 3 de L |
| Valeurs séparées (CSV) | `.csv` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | existant |
| Valeurs séparées (CSV) | `.csv` | Connecteurs (chantier M) | **couvert F2** | sans objet | sans objet | **couvert F2** | existant |
| Valeurs séparées (CSV) | `.csv` | Journal (coordination) | sans objet | sans objet | sans objet | **couvert F2** | existant |
| Valeurs séparées (CSV) | `.csv` | Export des vues (chantier L) | sans objet | sans objet | sans objet | **couvert F2** | existant |

## Présentation

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Présentation PowerPoint | `.pptx`, `.potx`, `.ppsx` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-3 |
| Présentation PowerPoint avec macros — macros jamais exécutées | `.pptm`, `.potm` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F2] | **couvert F3** | **couvert F3** | mission 3 de L |
| PowerPoint 97-2003 (binaire) — par conversion | `.ppt`, `.pot`, `.pps` | Documents (chantier L) | **couvert F2 avec convertisseur** | **couvert F1 avec convertisseur** [cible F2] | **couvert F2 avec convertisseur** | **couvert F2 avec convertisseur** | FMT-5 |
| Présentation ODF (et modèle) | `.odp`, `.otp` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | FMT-3 |
| Présentation ODF à plat | `.fodp` | Documents (chantier L) | **couvert F3** | **couvert F1** [cible F3] | **couvert F3** | **couvert F3** | mission 3 de L |

## Dessin

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Dessin ODF | `.odg`, `.otg`, `.fodg` | Documents (chantier L) | **couvert F1** [cible F2] | **couvert F1** [cible F2] | sans objet | **couvert F2 avec convertisseur** | FMT-6 |

## Formules

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Formule ODF | `.odf` | Documents (chantier L) | **couvert F1** | **couvert F1** | sans objet | sans objet | FMT-6 |

## Base de données

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Base de données ODF — import des tables | `.odb` | Import de projets (coordination) | partiel F2 — Linux Debian 13 amd64 uniquement ; lecteur facultatif pour tables HSQLDB/Firebird | sans objet | sans objet | sans objet | FMT-6 |
| Base de données Access — import des tables | `.accdb`, `.mdb` | Import de projets (coordination) | **couvert F2** | sans objet | sans objet | sans objet | FMT-6 |

## Messagerie

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Message électronique — import comme pièce | `.msg`, `.eml` | Documents (chantier L) | **couvert F1** | **couvert F1** | sans objet | sans objet | FMT-6 |

## Agenda et contacts

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Agenda (iCalendar) | `.ics` | Connecteurs (chantier M) | **couvert F2** | sans objet | sans objet | **couvert F2** | FMT-6 |
| Agenda (iCalendar) | `.ics` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | FMT-6 |
| Contacts (vCard) | `.vcf` | Import de projets (coordination) | **couvert F2** | **couvert F1** | sans objet | sans objet | FMT-6 |

## PDF

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| PDF — export de tout document, prévisualisation fidèle (convertisseur facultatif) ; vues et plannings imprimés par Project OS | `.pdf` | Documents (chantier L) | sans objet | **couvert F3 avec convertisseur** | sans objet | **couvert F3 avec convertisseur** | FMT-4 |
| PDF | `.pdf` | Export des vues (chantier L) | sans objet | sans objet | sans objet | **couvert F2** | FMT-4 |

## Planification de projet (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Planification de projet (et XML de projet) — MPX et XML de projet : tâches, dates, dépendances et ressources. MPP binaire par le lecteur facultatif préparé sur le poste (MPXJ, Java 21), pas fourni avec l’installation (décision ouverte) ; sinon, enregistrer en XML dans l’outil de planification. | `.mpp`, `.mpx` | Import de projets (coordination) | partiel F2 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21) | partiel F1 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21) | sans objet | sans objet | FMT-6 |
| Planification de projet (et XML de projet) | `.mpp`, `.mpx` | Documents (chantier L) | sans objet | partiel F1 — MPX et XML de projet seulement ; MPP binaire non pris en charge | sans objet | partiel F2 — MPX et XML de projet seulement ; MPP binaire non pris en charge | FMT-6 |

## Diagrammes (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Diagramme — import comme pièce ; export du graphe des dépendances | `.vsdx`, `.vsd` | Documents (chantier L) | **couvert F1** | **couvert F1** [cible F3] | sans objet | **couvert F2** | FMT-6 |

## Notes (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Bloc-notes — lecteur local facultatif testé sous Linux ; Windows non qualifié. Sections de texte et tableaux textuels, pages et pertes visibles ; original conservé, aucun éditeur ni rendu complet. ; onenote_parser 2.0.0 audité sous exception MPL ciblée ; corpus binaire fictif redistribuable, aucun contenu historique en quarantaine repris (R-44, `docs/formats/ECHANTILLONS_TIERS.md`). Sections ONE seulement ; ONEPKG non qualifié. | `.one` | Documents (chantier L) | partiel F1 — Sections textuelles ONE sur Linux x64 avec lecteur préparé et sonde concluante ; Windows et ONEPKG non qualifiés. | partiel F1 — Texte des pages seulement sur Linux x64 avec lecteur préparé ; mise en forme et pièces jointes non rendues. | sans objet | sans objet | FMT-6 |

## Publication (produit à part)

| Format | Extensions | Module (responsable) | I | P | G | E | Lot |
|---|---|---|---|---|---|---|---|
| Publication — import comme pièce, aperçu par conversion, export en PDF | `.pub` | Documents (chantier L) | **couvert F1 avec convertisseur** | **couvert F3 avec convertisseur** | sans objet | **couvert F3 avec convertisseur** | FMT-6 |

## Preuves et limites des formats déclarés

### Document Word (.docx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .docx — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/documents.test.ts` (marque `formats:docx:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Modèle Word (.dotx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .docx (type du paquet converti) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-dotx.test.ts` (marque `formats:dotx:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Texte ODF (.odt) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .odt — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:odt:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice ou Word reste à vérifier en recette.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Modèle de texte ODF (.ott) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .odt (type du paquet converti) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-odf.test.ts` (marque `formats:ott:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Document ou modèle Word avec macros (.docm, .dotm) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:docm:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:docm:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .docm (un modèle .dotm produit un document .docm) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:docm:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:docm:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Variante avec macros traitée nativement, sans conversion, par le même adaptateur que la variante sans macros : les macros (projet VBA, feuilles de macros Excel 4.0, contrôles) ne sont jamais exécutées ni interprétées ; elles sont signalées à l’inspection et l’import exige une confirmation explicite (EC-31).
- Limite : Le document produit garde la variante avec macros (.docm, .xlsm, .pptm ; un modèle .dotm, .xltm, .potm produit le document correspondant) et les macros du modèle à l’identique, pour ne retirer aucune fonction à l’utilisateur (ADR de la fiche L, choix réversible de la coordination au moment C).
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Word 97-2003 (binaire) (.doc, .dot) — Documents

- Importer : couvert F2 avec convertisseur — document Word 97-2003 (.doc, .dot) importé comme modèle ou document par conversion en .docx (copie isolée ; le fichier converti est contrôlé par l’adaptateur .docx comme un fichier importé : budget de nœuds, contenu actif, métadonnées) ; trace « Converti depuis … par LibreOffice x.y : relisez la mise en forme » dans la description du modèle ou la note de version — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:doc:import`)
- Prévisualiser : couvert F1 avec convertisseur — aperçu du fichier converti (texte, comme pour .docx) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:doc:preview`)
- Générer : couvert F2 avec convertisseur — génération d’un document .docx à partir du modèle converti (jamais un fichier binaire Word) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:doc:generate`)
- Exporter : couvert F2 avec convertisseur — version de document exportée en document Word 97-2003 (.doc, .dot) par le convertisseur facultatif, famille et structure du fichier produit contrôlées ; destination hors de l’espace, source et versions conservées — preuves : `tests/integration/formats-office-export.test.ts` (marque `formats:doc:export`)
- Limite : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : À l’import, le fichier d’origine n’est pas conservé dans l’espace (seul le fichier converti l’est). Export binaire dérivé par LibreOffice : mise en forme et fonctions avancées à relire dans le fichier produit ; ouverture dans Microsoft Office non vérifiée.
- Limite : Import d’un document (et non d’un modèle) : la trace de la conversion n’est pas écrite sur sa première version (champ de note absent de `documents.importFile`).

### Texte enrichi (.rtf) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-rtf.test.ts`, `tests/integration/formats-rtf.test.ts` (marque `formats:rtf:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-rtf.test.ts`, `tests/integration/formats-rtf.test.ts` (marque `formats:rtf:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .rtf — preuves : `tests/unit/formats-rtf.test.ts`, `tests/integration/formats-rtf.test.ts` (marque `formats:rtf:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-rtf.test.ts`, `tests/integration/formats-rtf.test.ts` (marque `formats:rtf:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Texte enrichi lu et écrit nativement (moteur RTF du noyau, `core/documents/rtf.ts`, sans convertisseur) : texte du corps, des en-têtes, pieds de page et notes ; pages de code à un octet (`\ansicpg`, `\fcharset`), pages usuelles à plusieurs octets et `\uN` ; imbrication de 256 groupes et 20 000 000 de caractères visibles au plus ; le reste du fichier est repris octet pour octet.
- Limite : Un emplacement est remplaçable hors d’un résultat de champ (sinon, problème signalé), même réparti sur plusieurs groupes RTF (forme qu’écrit LibreOffice pour une mise en forme changeante) : la valeur prend la mise en forme du début de l’emplacement ; la structure qu’il contenait (accolades, mots de contrôle, identifiants de révision) est gardée après elle.
- Limite : Une liste occupe une ligne de tableau (`\trowd` … `\row`), répétée pour chaque élément (index de ligne `\irow` et marque `\lastrow` repris tels quels) ; zones de texte et formes (`\shp`) non lues : un emplacement qui s’y trouve n’est pas détecté.
- Limite : Valeurs repérées par des signets RTF (`pos:…`) : leur conservation après modification dans Word ou LibreOffice reste à vérifier en recette ; le marqueur de valeur absente n’est pas surligné.
- Limite : Contenu actif : objets incorporés ou liés (`\objemb`, `\objlink`, `\objautlink`…), champs qui chargent une ressource à l’ouverture (INCLUDEPICTURE, INCLUDETEXT, LINK, DDE, DDEAUTO, IMPORT) et MACROBUTTON signalés, jamais exécutés ; métadonnées identifiantes du bloc `\info` (auteur, dernier auteur, société, responsable), modèle attaché (`\*\template`) et base des liens retirés d’une copie à la demande.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### Texte ODF à plat (.fodt) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture ; document géré (import, nouvelle version, recherche du texte) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodt:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodt:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un document .fodt (à plat) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodt:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodt:export`)
- Limite : Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Document ODF à plat : un seul fichier XML (`office:document`) lu par le moteur ODF des paquets (aucun second moteur) ; le document produit est lui aussi à plat ; macros (`office:scripts`), objets et images incorporés (base64) signalés comme dans un paquet, jamais exécutés.
- Limite : Taille maximale du fichier et budget de nœuds XML identiques à ceux d’un paquet ; les images incorporées (base64) sont comptées comme texte.
- Limite : Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice reste à vérifier en recette.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).

### XML Word 2003 (.xml) — Documents

- Importer : couvert F1 — document XML Word 2003 (racine `w:wordDocument`) importé comme document géré du projet ; texte lu pour la recherche — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:wordxml:import`)
- Prévisualiser : couvert F1 — texte des paragraphes du corps (tabulations et sauts de ligne compris) — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:wordxml:preview`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : Un fichier `.xml` qui n’est ni un document Word 2003 ni un XML de projet (MSPDI, lu comme planning) est refusé à l’aperçu avec une explication (importé sans texte cherchable).

### Classeur Excel (.xlsx) — Import de projets

- Importer : couvert F2 — Feuille choisie ; dates, nombres et booléens convertis ; erreurs de formule signalées. — preuves : `tests/integration/imports.test.ts` (marque `formats:xlsx:import`)
- Prévisualiser : couvert F1 — Aperçu sans écriture de la feuille choisie, avec les mêmes contrôles que le CSV. — preuves : `tests/integration/imports.test.ts` (marque `formats:xlsx:preview`)
- Limite : Valeurs enregistrées seulement (formules jamais recalculées) ; cellules fusionnées : valeur de la première cellule ; un tableau par feuille.

### Classeur Excel (.xlsx) — Connecteurs

- Importer : couvert F2 — Classeur d’échange : une feuille nommée, valeurs enregistrées lues (dates comprises). — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:xlsx:import`)
- Exporter : couvert F2 — Seules les cellules synchronisées de la feuille changent ; autres feuilles, styles et formules repris ; une cellule à formule n’est jamais remplacée. — preuves : `tests/integration/connectors-formats.test.ts`, `tests/integration/connectors.test.ts` (marque `formats:xlsx:export`)
- Limite : Une seule feuille synchronisée par connexion ; formules jamais recalculées par Project OS (recalcul demandé à l’ouverture).

### Classeur Excel (.xlsx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xlsx:import`)
- Prévisualiser : couvert F1 — texte des cellules du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xlsx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un classeur .xlsx — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xlsx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xlsx:export`)
- Limite : Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.
- Limite : Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.
- Limite : Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).
- Limite : Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.
- Limite : Cellules lues par l’import (`core/imports/xlsx.ts`) et écrites par les primitives des connecteurs (`core/connectors/xlsx-sheet.ts`) : aucun second lecteur ni écrivain ; valeurs écrites en texte en ligne (`inlineStr`).
- Limite : Relecture des divergences par des noms définis `_pos.…` (cellule et texte du modèle) : leur conservation après modification dans Excel ou LibreOffice Calc reste à vérifier en recette ; tout nom `_pos.` déjà présent dans le modèle est retiré du classeur produit ; le marqueur de valeur absente n’est pas surligné.
- Limite : Emplacements pris en charge dans les cellules seulement : un emplacement dans l’en-tête ou le pied de page, une zone de texte ou une forme, ou dans une cellule à formule, est un problème du fichier (publication refusée) ; une liste n’est pas acceptée dans une feuille qui contient un tableau Excel (objet « Tableau »), ni à la dernière ligne du tableur.
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).

### Classeur Excel (.xlsx) — Export des vues

- Exporter : couvert F2 — table d’une vue en une feuille (en-tête puis lignes), texte en ligne (`inlineStr`) par les primitives des connecteurs — preuves : `tests/integration/documents-export-vues.test.ts` (marque `formats:xlsx:export`)
- Limite : Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.
- Limite : Toute valeur est écrite comme du texte, telle qu’affichée (dates et nombres compris) : aucune formule (une valeur qui commence par =, +, - ou @ est préfixée d’une apostrophe en CSV, écrite comme texte dans un classeur) ; un nombre n’est donc pas calculable dans le tableur.
- Limite : Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.
- Limite : Bornes : au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris ; au-delà, refus expliqué).
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).
- Limite : Parcours dans l’application : action « Exporter » de la barre des vues (e2e `documents-export-vues.spec.ts`).
- Limite : Cellule raccourcie à 32 767 caractères (limite d’Excel), nombre de cellules raccourcies signalé ; caractères de contrôle conservés sous la forme _xHHHH_ du format (codage des primitives des connecteurs, relus à l’identique) ; une moitié isolée de paire de substitution devient le caractère de remplacement U+FFFD ; nom de la feuille sans caractère interdit par XML 1.0.

### Modèle Excel (.xltx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xltx:import`)
- Prévisualiser : couvert F1 — texte des cellules du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xltx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un classeur .xlsx (type du paquet converti) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xltx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:xltx:export`)
- Limite : Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.
- Limite : Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.
- Limite : Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).
- Limite : Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.
- Limite : Emplacements pris en charge dans les cellules seulement : un emplacement dans l’en-tête ou le pied de page, une zone de texte ou une forme, ou dans une cellule à formule, est un problème du fichier (publication refusée) ; une liste n’est pas acceptée dans une feuille qui contient un tableau Excel (objet « Tableau »), ni à la dernière ligne du tableur.
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).

### Classeur ou modèle Excel avec macros (.xlsm, .xltm) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:xlsm:import`)
- Prévisualiser : couvert F1 — texte des cellules du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:xlsm:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un classeur .xlsm (un modèle .xltm produit un classeur .xlsm) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:xlsm:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:xlsm:export`)
- Limite : Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Variante avec macros traitée nativement, sans conversion, par le même adaptateur que la variante sans macros : les macros (projet VBA, feuilles de macros Excel 4.0, contrôles) ne sont jamais exécutées ni interprétées ; elles sont signalées à l’inspection et l’import exige une confirmation explicite (EC-31).
- Limite : Le document produit garde la variante avec macros (.docm, .xlsm, .pptm ; un modèle .dotm, .xltm, .potm produit le document correspondant) et les macros du modèle à l’identique, pour ne retirer aucune fonction à l’utilisateur (ADR de la fiche L, choix réversible de la coordination au moment C).
- Limite : Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.
- Limite : Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.
- Limite : Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).
- Limite : Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.
- Limite : Emplacements pris en charge dans les cellules seulement : un emplacement dans l’en-tête ou le pied de page, une zone de texte ou une forme, ou dans une cellule à formule, est un problème du fichier (publication refusée) ; une liste n’est pas acceptée dans une feuille qui contient un tableau Excel (objet « Tableau »), ni à la dernière ligne du tableur.
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).

### Classeur Excel binaire (.xlsb) — Documents

- Importer : couvert F2 avec convertisseur — classeur Excel binaire (.xlsb) importé comme modèle ou document par conversion en .xlsx (copie isolée ; le fichier converti est contrôlé par l’adaptateur .xlsx comme un fichier importé : budget de nœuds, contenu actif, métadonnées) ; trace « Converti depuis … par LibreOffice x.y : relisez la mise en forme » dans la description du modèle ou la note de version — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:xlsb:import`)
- Prévisualiser : couvert F1 avec convertisseur — aperçu du fichier converti (texte, comme pour .xlsx) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:xlsb:preview`)
- Exporter : partiel F2 — Petits XLSX/XLTX sans formules : 8 feuilles, 10 000 cellules/positions et 1 million de caractères au plus ; fonctions complexes et structures non conservées refusées, présentation approchée. — export dérivé XLSB par SheetJS CE 0.20.3 officiel local Apache-2.0, sans convertisseur Office : valeurs/types/positions, noms/ordre/visibilité des feuilles, fusions et formats numériques du profil conservés ; retour contrôlé, pertes de présentation confirmées avant écriture ; origine et versions conservées — preuves : `tests/unit/documents-xlsb.test.ts` (marque `formats:xlsb:export`)
- Limite : Import/aperçu XLSB uniquement : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Import/aperçu XLSB uniquement : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Import/aperçu XLSB uniquement : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : À l’import, le fichier d’origine n’est pas conservé dans l’espace (seul le fichier converti l’est). L’export XLSB conserve sa source XLSX/XLTX et produit une copie dérivée avec le moteur local livré ; LibreOffice ne propose pas de filtre d’écriture XLSB.
- Limite : Export : source de 5 Mio / ZIP décompressé de 20 Mio au plus ; données bornées avant moteur, processus séparé, délai de 30 s et résultat de 10 Mio au plus. Tas V8 limité à 256 Mio, pas de quota RAM OS revendiqué. Composant absent ou altéré, formule même avec cache, plage nommée, protection, cellule hors borne, nombre altéré ou sortie incohérente : refus sans écriture.
- Limite : Présentation non fidèle : polices/couleurs, dimensions, mise en page, vues et hyperliens retirés ; métadonnées remplacées. Styles nommés, commentaires, dessins, connexions, contrôles, filtres et lignes/colonnes masquées ou groupées refusés. F2 s’applique uniquement à la structure du profil accepté, sans prétention Excel complète.
- Limite : Validation de retour par le même moteur SheetJS, distincte de la preuve externe : ouvertures LibreOfficeDev 26.8 sous Linux de sources et XLSB produits, comparaison indépendante XML des valeurs/types/adresses/feuilles/fusions et dates 1900/1904 (tests/integration/documents-xlsb.test.ts ; ignoré si LibreOffice absent). Aucune recette Microsoft Excel ou Windows revendiquée.
- Limite : Import d’un document (et non d’un modèle) : la trace de la conversion n’est pas écrite sur sa première version (champ de note absent de `documents.importFile`).

### Excel 97-2003 (binaire) (.xls, .xlt) — Documents

- Importer : couvert F2 avec convertisseur — classeur Excel 97-2003 (.xls, .xlt) importé comme modèle ou document par conversion en .xlsx (copie isolée ; le fichier converti est contrôlé par l’adaptateur .xlsx comme un fichier importé : budget de nœuds, contenu actif, métadonnées) ; trace « Converti depuis … par LibreOffice x.y : relisez la mise en forme » dans la description du modèle ou la note de version — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:xls:import`)
- Prévisualiser : couvert F1 avec convertisseur — aperçu du fichier converti (texte, comme pour .xlsx) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:xls:preview`)
- Générer : couvert F2 avec convertisseur — génération d’un document .xlsx à partir du modèle converti (jamais un fichier binaire Excel) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:xls:generate`)
- Exporter : couvert F2 avec convertisseur — version de document exportée en classeur Excel 97-2003 (.xls, .xlt) par le convertisseur facultatif, famille et structure du fichier produit contrôlées ; destination hors de l’espace, source et versions conservées — preuves : `tests/integration/formats-office-export.test.ts` (marque `formats:xls:export`)
- Limite : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : À l’import, le fichier d’origine n’est pas conservé dans l’espace (seul le fichier converti l’est). Export binaire dérivé par LibreOffice : mise en forme et fonctions avancées à relire dans le fichier produit ; ouverture dans Microsoft Office non vérifiée.
- Limite : Import d’un document (et non d’un modèle) : la trace de la conversion n’est pas écrite sur sa première version (champ de note absent de `documents.importFile`).

### Classeur ODF (.ods, .ots) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:ods:import`)
- Prévisualiser : couvert F1 — texte des cellules du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:ods:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un classeur .ods (un modèle .ots produit un classeur .ods) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:ods:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-classeurs.test.ts` (marque `formats:ods:export`)
- Limite : Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.
- Limite : Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.
- Limite : Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).
- Limite : Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.
- Limite : Emplacements générés repérés par des signets ODF (`pos:…`) dans les cellules : leur conservation après modification dans LibreOffice Calc ou Excel reste à vérifier en recette.
- Limite : Après l’ajout des lignes d’une liste, la dernière ligne vide de la feuille est raccourcie (ou retirée) pour que la feuille garde au plus 1 048 576 lignes ; une liste à la dernière ligne du tableur est un problème du fichier (publication refusée) ; une liste qui dépasserait encore la limite fait refuser la génération.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).

### Classeur ODF (.ods, .ots) — Export des vues

- Exporter : couvert F2 — table d’une vue en une feuille ODF (en-tête en gras puis lignes), cellules de texte — preuves : `tests/integration/documents-export-vues.test.ts` (marque `formats:ods:export`)
- Limite : Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.
- Limite : Toute valeur est écrite comme du texte, telle qu’affichée (dates et nombres compris) : aucune formule (une valeur qui commence par =, +, - ou @ est préfixée d’une apostrophe en CSV, écrite comme texte dans un classeur) ; un nombre n’est donc pas calculable dans le tableur.
- Limite : Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.
- Limite : Bornes : au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris ; au-delà, refus expliqué).
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).
- Limite : Parcours dans l’application : action « Exporter » de la barre des vues (e2e `documents-export-vues.spec.ts`).
- Limite : Cellule raccourcie à 32 767 caractères (borne de lecture des classeurs du produit), nombre signalé ; caractères interdits par XML 1.0 retirés, saut de ligne manuel (U+000B) et saut de page (U+000C) écrits comme un saut de ligne de la cellule.

### Classeur ODF à plat (.fods) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fods:import`)
- Prévisualiser : couvert F1 — texte des cellules du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fods:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit un classeur .fods (à plat) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fods:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fods:export`)
- Limite : Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Document ODF à plat : un seul fichier XML (`office:document`) lu par le moteur ODF des paquets (aucun second moteur) ; le document produit est lui aussi à plat ; macros (`office:scripts`), objets et images incorporés (base64) signalés comme dans un paquet, jamais exécutés.
- Limite : Taille maximale du fichier et budget de nœuds XML identiques à ceux d’un paquet ; les images incorporées (base64) sont comptées comme texte.
- Limite : Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.
- Limite : Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.
- Limite : Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).
- Limite : Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).

### Valeurs séparées (CSV) (.csv) — Import de projets

- Importer : couvert F2 — Une ligne = un objet : champs associés aux colonnes, provenance tracée, lignes en erreur jamais importées, lot annulable. — preuves : `tests/integration/imports.test.ts` (marque `formats:csv:import`)
- Prévisualiser : couvert F1 — Aperçu sans écriture : encodage et séparateur détectés, correspondances proposées, erreurs par ligne. — preuves : `tests/integration/imports.test.ts` (marque `formats:csv:preview`)
- Limite : Une seule table par fichier ; UTF-16 lu avec marque d’ordre des octets (« Texte Unicode ») ou sans marque quand le motif est net ; octets nuls ambigus : fichier refusé (enregistrer en CSV UTF-8).

### Valeurs séparées (CSV) (.csv) — Connecteurs

- Importer : couvert F2 — Tableur d’échange : colonnes associées aux champs, valeurs lues et reportées dans le projet (maître par champ, conflits). — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:csv:import`)
- Exporter : couvert F2 — Tableur d’échange écrit : séparateur, encodage et fins de ligne d’origine conservés, lignes inchangées réécrites à l’identique. — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:csv:export`)
- Limite : Une seule table par fichier ; UTF-16 refusé (enregistrer en CSV UTF-8).

### Valeurs séparées (CSV) (.csv) — Journal

- Exporter : couvert F2 — Événements filtrés du journal, une ligne par événement (UTF-8 avec BOM, séparateur « ; »), libellés lisibles. — preuves : `tests/integration/audit.test.ts` (marque `formats:csv:export`)

### Valeurs séparées (CSV) (.csv) — Export des vues

- Exporter : couvert F2 — table d’une vue par l’écrivain CSV commun (séparateur « ; », BOM UTF-8, formules neutralisées) — preuves : `tests/integration/documents-export-vues.test.ts` (marque `formats:csv:export`)
- Limite : Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.
- Limite : Toute valeur est écrite comme du texte, telle qu’affichée (dates et nombres compris) : aucune formule (une valeur qui commence par =, +, - ou @ est préfixée d’une apostrophe en CSV, écrite comme texte dans un classeur) ; un nombre n’est donc pas calculable dans le tableur.
- Limite : Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.
- Limite : Bornes : au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris ; au-delà, refus expliqué).
- Limite : Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).
- Limite : Parcours dans l’application : action « Exporter » de la barre des vues (e2e `documents-export-vues.spec.ts`).
- Limite : Texte entier, aucune cellule raccourcie ; caractères de contrôle écrits tels quels (le CSV n’est pas du XML).

### Présentation PowerPoint (.pptx, .potx, .ppsx) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:pptx:import`)
- Prévisualiser : couvert F1 — texte des diapositives du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:pptx:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit une présentation .pptx (un modèle .potx ou un diaporama .ppsx produit une présentation .pptx) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:pptx:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:pptx:export`)
- Limite : Aperçu : texte des diapositives, dans l’ordre (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Relecture des valeurs d’une présentation modifiée (écarts, FMT-PPTX) par des repères invisibles posés autour de chaque valeur générée (caractères d’étiquette Unicode dans le texte : seul le texte survit à un enregistrement par LibreOffice Impress) ; conservation éprouvée avec LibreOffice Impress 24.2 sous Linux (`tests/integration/fmt-pptx-libreoffice.test.ts`), non vérifiée dans PowerPoint ; un repère coupé dans l’éditeur fait refuser la relecture, jamais une valeur devinée ; les repères sont retirés de ce qui sort de l’espace par l’application (PDF exporté, aperçu fidèle, visionneuse, copie `.ppt`/`.pot`/`.pps`, copie du fichier d’un modèle : FMT-PPTX2), jamais du fichier gardé dans l’espace ; ils suivent le texte copié depuis l’éditeur du poste (presse-papiers, « Enregistrer sous », PDF de l’éditeur) ; un objet incorporé n’est pas nettoyé.
- Limite : Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées ; le marqueur de valeur absente n’est pas surligné.
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans PowerPoint et LibreOffice Impress non vérifiée (recette Windows).

### Présentation PowerPoint avec macros (.pptm, .potm) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:pptm:import`)
- Prévisualiser : couvert F1 — texte des diapositives du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:pptm:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit une présentation .pptm (un modèle .potm produit une présentation .pptm) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:pptm:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-macros.test.ts` (marque `formats:pptm:export`)
- Limite : Aperçu : texte des diapositives, dans l’ordre (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Variante avec macros traitée nativement, sans conversion, par le même adaptateur que la variante sans macros : les macros (projet VBA, feuilles de macros Excel 4.0, contrôles) ne sont jamais exécutées ni interprétées ; elles sont signalées à l’inspection et l’import exige une confirmation explicite (EC-31).
- Limite : Le document produit garde la variante avec macros (.docm, .xlsm, .pptm ; un modèle .dotm, .xltm, .potm produit le document correspondant) et les macros du modèle à l’identique, pour ne retirer aucune fonction à l’utilisateur (ADR de la fiche L, choix réversible de la coordination au moment C).
- Limite : Pas de relecture des valeurs dans une présentation modifiée : les divergences sont dites indisponibles (le texte reste cherchable).
- Limite : Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans PowerPoint et LibreOffice Impress non vérifiée (recette Windows).

### PowerPoint 97-2003 (binaire) (.ppt, .pot, .pps) — Documents

- Importer : couvert F2 avec convertisseur — présentation PowerPoint 97-2003 (.ppt, .pot, .pps) importé comme modèle ou document par conversion en .pptx (copie isolée ; le fichier converti est contrôlé par l’adaptateur .pptx comme un fichier importé : budget de nœuds, contenu actif, métadonnées) ; trace « Converti depuis … par LibreOffice x.y : relisez la mise en forme » dans la description du modèle ou la note de version — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:ppt:import`)
- Prévisualiser : couvert F1 avec convertisseur — aperçu du fichier converti (texte, comme pour .pptx) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:ppt:preview`)
- Générer : couvert F2 avec convertisseur — génération d’un document .pptx à partir du modèle converti (jamais un fichier binaire PowerPoint) — preuves : `tests/integration/formats-binaires.test.ts` (marque `formats:ppt:generate`)
- Exporter : couvert F2 avec convertisseur — version de document exportée en présentation PowerPoint 97-2003 (.ppt, .pot, .pps) par le convertisseur facultatif, famille et structure du fichier produit contrôlées ; destination hors de l’espace, source et versions conservées — preuves : `tests/integration/formats-office-export.test.ts` (marque `formats:ppt:export`)
- Limite : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : À l’import, le fichier d’origine n’est pas conservé dans l’espace (seul le fichier converti l’est). Export binaire dérivé par LibreOffice : mise en forme et fonctions avancées à relire dans le fichier produit ; ouverture dans Microsoft Office non vérifiée.
- Limite : Import d’un document (et non d’un modèle) : la trace de la conversion n’est pas écrite sur sa première version (champ de note absent de `documents.importFile`).

### Présentation ODF (et modèle) (.odp, .otp) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:odp:import`)
- Prévisualiser : couvert F1 — texte des diapositives du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:odp:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit une présentation .odp (un modèle .otp produit une présentation .odp) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:odp:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-bench.test.ts`, `tests/integration/formats-presentations.test.ts` (marque `formats:odp:export`)
- Limite : Aperçu : texte des diapositives, dans l’ordre (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées.
- Limite : Pas de relecture des valeurs dans une présentation modifiée : aucun signet n’est écrit (LibreOffice Impress 24.2 refuse d’ouvrir une présentation dont un paragraphe porte un signet ; constaté par `tests/integration/formats-libreoffice.test.ts`, mission 4) ; les divergences sont dites indisponibles (le texte reste cherchable).
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans PowerPoint et LibreOffice Impress non vérifiée (recette Windows).

### Présentation ODF à plat (.fodp) — Documents

- Importer : couvert F3 — modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodp:import`)
- Prévisualiser : couvert F1 — texte des diapositives du rendu (données d’exemple ou du projet) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodp:preview`)
- Générer : couvert F3 — emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit une présentation .fodp (à plat) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodp:generate`)
- Exporter : couvert F3 — copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées) — preuves : `tests/unit/formats-plat.test.ts`, `tests/integration/formats-plat.test.ts` (marque `formats:fodp:export`)
- Limite : Aperçu : texte des diapositives, dans l’ordre (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).
- Limite : Document ODF à plat : un seul fichier XML (`office:document`) lu par le moteur ODF des paquets (aucun second moteur) ; le document produit est lui aussi à plat ; macros (`office:scripts`), objets et images incorporés (base64) signalés comme dans un paquet, jamais exécutés.
- Limite : Taille maximale du fichier et budget de nœuds XML identiques à ceux d’un paquet ; les images incorporées (base64) sont comptées comme texte.
- Limite : Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées.
- Limite : Pas de relecture des valeurs dans une présentation modifiée : aucun signet n’est écrit (LibreOffice Impress refuse de les ouvrir).
- Limite : Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).
- Limite : Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.
- Limite : Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.
- Limite : Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.
- Limite : Ouverture réelle dans PowerPoint et LibreOffice Impress non vérifiée (recette Windows).

### Dessin ODF (.odg, .otg, .fodg) — Documents

- Importer : couvert F1 — dessin ODF (`.odg`, modèle `.otg`, à plat `.fodg`) importé comme document géré du projet ; texte lu pour la recherche — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:odg:import`)
- Prévisualiser : couvert F1 — texte de chaque page (cadres, formes, tableaux) — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:odg:preview`)
- Exporter : couvert F2 avec convertisseur — export de la version vers ODG, OTG ou FODG ; copie exacte sans convertisseur si le format reste identique, conversion facultative sinon ; destination hors de l’espace, aucune nouvelle version — preuves : `tests/integration/formats-office-export.test.ts` (marque `formats:odg:export`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : Aperçu fidèle et export en PDF par le convertisseur facultatif (module Draw ; ligne PDF de la matrice). Export du dessin dans son format courant : copie exacte, sans convertisseur ; changement de format ODG, OTG ou FODG par LibreOffice facultatif, mise en forme à relire.

### Formule ODF (.odf) — Documents

- Importer : couvert F1 — formule ODF importé comme document géré du projet ; texte lu pour la recherche — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:odf:import`)
- Prévisualiser : couvert F1 — texte de la formule (annotation StarMath, sinon texte des éléments MathML) — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:odf:preview`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.

### Base de données ODF (.odb) — Import de projets

- Importer : partiel F2 — Linux Debian 13 amd64 uniquement ; lecteur facultatif pour tables HSQLDB/Firebird — Une table locale HSQLDB ou Firebird choisie, valeurs typées sans aller-retour CSV, pertes/exclusions explicites ; simulation, transaction, source conservée, provenance et annulation. — preuves : `tests/integration/imports-odb.test.ts` (marque `formats:odb:import`)
- Limite : Lecteur facultatif Debian 13 amd64 seulement : Base 25.2, Python 3.13/pyuno, Java 21, HSQLDB 1.8 et Firebird 4.0, Bubblewrap 0.12.0 installés séparément. Deux témoins et versions vérifiés avant disponibilité ; aucun repli sans confinement ni téléchargement pendant un import. Dernière preuve réelle : 5 décembre 2026, sur Debian 13.8 avec LibreOffice 25.2.3. LibreOffice 26.8, apporté par les mises à jour de sécurité de Debian 13 depuis le 30 novembre 2026, n’est pas qualifié : le lecteur y reste indisponible. Hors Debian 13, l’écran indique la conduite : ouvrir la base dans LibreOffice Base, copier la table dans Calc, l’enregistrer en XLSX ou CSV, puis l’importer.
- Limite : Source 10 Mio, ZIP développé 32 Mio/512 membres, 500 tables/colonnes et 5 000 lignes ; résultat 64 Mio, délai 30 secondes descendants inclus, CPU 20 secondes et adressage 4 Gio par processus. Les tmpfs bornés ne constituent pas un plafond de RAM agrégée.
- Limite : Connexions externes, tables TEXT/externes, macros, événements actifs, chiffrement et réglages non qualifiés refusés. Vues non sélectionnables ; formulaires, rapports, requêtes, relations et applications Base non migrés. Les types inconnus/calculés/binaires sont à exclure explicitement, jamais remplacés par NULL.
- Limite : NULL, texte vide/espaces, précision et date-heure suivent les mêmes contrôles que les tables Access. NULL ne modifie pas un objet existant ; à la création il supprime les valeurs par défaut, et un statut NULL requis produit une erreur de ligne. Les valeurs non représentables mappées bloquent les écritures avant confirmation.
- Limite : Recette sur corpus fictif HSQLDB/Firebird, contrôles positifs macros/Java et confinement réel. Installation native sur poste utilisateur, toutes variantes ODB et compatibilité générale LibreOffice non revendiquées.

### Base de données Access (.accdb, .mdb) — Import de projets

- Importer : couvert F2 — Table locale MDB/ACCDB choisie, cellules typées et NULL distincts, pertes refusées avant import ; source originale et provenance conservées, transaction et lot annulable. — preuves : `tests/integration/imports-access.test.ts` (marque `formats:accdb:import`)
- Limite : Lecteur facultatif Jackcess 5.0.3 préparé et Java 21+ installé séparément ; capacité réelle testée avant lecture, diagnostic explicite si absent ou incomplet. Aucun téléchargement pendant un import.
- Limite : Source de 10 Mio, 500 tables/colonnes et 5 000 lignes au plus ; sortie de 64 Mio, JVM 128 Mio et délai de 30 secondes par opération. Tables liées jamais ouvertes, expressions non évaluées ; formulaires, macros, requêtes, états, pièces jointes/OLE, hyperliens et types complexes non importés. Colonnes non représentables à exclure explicitement.
- Limite : NULL reste absent à la création et ne modifie pas un objet existant. NULL vers un statut requis produit une erreur de ligne ; exclure cette colonne pour choisir le statut initial. Texte vide/espaces et précision/date-heure perdus refusés sur colonne mappée ; les lignes avec erreurs métier ne sont jamais importées, les autres suivent les compteurs et décisions explicites.
- Limite : Recette Linux sur bases fictives MDB 2000/2003 et ACCDB 2007/2010/2019 générées puis lues avec Jackcess. Microsoft Access Windows, SMB/UNC, bases réellement chiffrées et toutes variantes historiques non qualifiés.

### Message électronique (.msg, .eml) — Documents

- Importer : couvert F1 — message électronique `.eml` (MIME) ou Outlook `.msg` (fichier composé OLE) importé comme document géré du projet ; texte lu pour la recherche — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:msg:import`)
- Prévisualiser : couvert F1 — expéditeur, destinataires, date, objet, texte du message (texte brut, sinon HTML réduit à son texte) et liste des pièces jointes — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:msg:preview`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : Pièces jointes listées (nom, type, taille), jamais ouvertes ni extraites ; `.eml` : 16 niveaux de parties imbriquées et 1 000 parties au plus ; `.msg` : fichier composé lu en lecture seule (chaînes de secteurs contrôlées, 100 000 entrées de répertoire au plus), corps RTF compressé seul non lu.

### Agenda (iCalendar) (.ics) — Connecteurs

- Importer : couvert F2 — Agenda entrant local : événements individuels reliés par UID exact, champs associés repris dans le projet après analyse et confirmation, conflits explicites et mises à jour répétées sans doublon. — preuves : `tests/integration/connectors-calendar-import.test.ts` (marque `formats:ics:import`)
- Exporter : couvert F2 — Agenda sortant : échéances, jalons et réunions, identifiants stables, séquence incrémentée. — preuves : `tests/integration/connectors-formats.test.ts` (marque `formats:ics:export`)
- Limite : Agenda entrant : fichier local UTF-8 uniquement, confirmation manuelle ; pas de CalDAV entrant ni de politique automatique. Fichier jamais écrit ; seuls les champs associés sont repris.
- Limite : Récurrences, durées DURATION et fichiers malformés refusés en entier. Annulations et événements disparus signalés, sans suppression ni changement de statut automatique. UID comparés exactement tels que lus, sans rapprochement par titre.
- Limite : Dates civiles, heures et fuseaux de début et de fin distincts, secondes conservées sans conversion UTC ; colonne de fin exclusive réservée aux journées entières. Un statut vide associé est refusé : retirer cette correspondance pour conserver l’état initial de la méthode.
- Limite : Agenda sortant : Project OS reste maître ; les changements externes sont signalés et ne sont pas repris dans les objets.

### Agenda (iCalendar) (.ics) — Import de projets

- Importer : couvert F2 — événements individuels importés en objets après correspondances et confirmation, source conservée, lot annulable — preuves : `tests/integration/formats-ics-import.test.ts` (marque `formats:ics:import`)
- Prévisualiser : couvert F1 — table de douze colonnes : UID, titre, description, jour/heure/fuseau de début, fin exclusive de journée entière, état, catégories, Fin (date-heure), Heure de fin et Fuseau de fin ; aucune écriture — preuves : `tests/integration/formats-ics-import.test.ts` (marque `formats:ics:preview`)
- Limite : Réutilise le lecteur iCalendar des connecteurs, sans second parseur. Dates et heures de début et de fin telles qu’écrites, secondes préservées ; fuseaux non convertis, fin exclusive pour les journées entières seulement. Récurrences, DURATION et problèmes de lecture bloquent l’import, jamais d’import partiel silencieux. Alarmes, participants et pièces jointes ne sont pas transformés en champs ; le fichier source complet reste conservé. Ce parcours est un import de projet ; le connecteur agenda entrant local et manuel fait l’objet d’une déclaration séparée dans Connecteurs.

### Contacts (vCard) (.vcf) — Import de projets

- Importer : couvert F2 — Fiches importées comme objets avec les correspondances, contrôles et traces de l’import CSV. — preuves : `tests/integration/imports-formats-extra.test.ts` (marque `formats:vcf:import`)
- Prévisualiser : couvert F1 — Contacts vCard 2.1, 3.0 et 4.0 : une fiche = une ligne (nom, organisation, courriels, téléphones, adresse, note), aperçu sans écriture. — preuves : `tests/integration/imports-formats-extra.test.ts` (marque `formats:vcf:preview`)
- Limite : Photos, logos, sons et clés gardés sans être décodés ; fiches imbriquées (AGENT) rattachées à la fiche englobante.
- Limite : UTF-16 LE ou BE lu de bout en bout (avec BOM, ou sans BOM quand le motif est net) ; octets nuls au motif ambigu signalés et refusés.

### PDF (.pdf) — Documents

- Prévisualiser : couvert F3 avec convertisseur — aperçu fidèle d’une version de document : PDF produit par le convertisseur facultatif dans le dossier temporaire du système (jamais dans l’espace), montré dans son dossier pour être ouvert dans la visionneuse du poste — preuves : `tests/integration/formats-pdf.test.ts` (marque `formats:pdf:preview`)
- Exporter : couvert F3 avec convertisseur — export PDF d’une version de document (textes, classeurs et présentations des formats du module) par le convertisseur facultatif : fichier dérivé écrit hors de l’espace, jamais une nouvelle version ; en-tête PDF contrôlé avant l’écriture ; sans convertisseur pour la famille du document : refus expliqué, rien d’écrit — preuves : `tests/integration/formats-pdf.test.ts` (marque `formats:pdf:export`)
- Limite : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : Ce convertisseur ne sert qu’aux versions de documents : les vues de la méthode et les plannings importés comme pièce sont imprimés en PDF par Project OS, **sans convertisseur** (ligne « Export des vues » du PDF).
- Limite : Aperçu fidèle : PDF montré dans son dossier (l’ouverture directe n’est permise que pour les fichiers de l’espace, EC-32 ; L-11, option (c)) ; dossier privé de la session (0700, fichiers 0600), vidé à la fermeture de l’espace (L-12) et, au plus tard, à la sortie de l’application.

### PDF (.pdf) — Export des vues

- Exporter : couvert F2 — table d’une vue imprimée en PDF par Project OS (document imprimable de `core/documents/print-html.ts`, port d’impression du processus principal, sans convertisseur) ; plannings importés comme pièce par `documents.exportPlanningPdf` — preuves : `tests/integration/documents-export-pdf-print.test.ts` (marque `formats:pdf:export`)
- Limite : Colonnes, libellés, ordre, filtre et valeurs de la table d’une vue calculée par le noyau (`core/domain/view-table.ts`, même règle que l’écran), avec les options de l’écran (recherche, éléments terminés masqués, tri) ; valeurs des colonnes calculées par les modules comprises.
- Limite : Portée : les vues de la méthode ; les registres propres des modules (risques, budget) ne sont pas exportés par cette fonction.
- Limite : Mise en page simple : A4 paysage, en-tête de colonnes répété à chaque page, cellules de texte (couleurs et mises en forme de l’écran non reproduites).
- Limite : Bornes : 20 000 lignes par impression (au-delà, refus expliqué avant l’impression), 32 767 caractères par cellule (raccourcie), document de 20 Mio au plus ; sans imprimeur (essais, assistant hors ligne) : refus expliqué (« non pris en charge », `UNSUPPORTED`).
- Limite : Le PDF d’un planning importé comme pièce (`documents.exportPlanningPdf`, module Documents) est imprimé de la même façon, sans convertisseur ; il est déclaré sur cette ligne.
- Limite : Impression réelle prouvée dans l’application construite sous Linux (e2e `documents-export-pdf.spec.ts`) ; non vérifiée sous Windows.

### Planification de projet (et XML de projet) (.mpp, .mpx) — Import de projets

- Importer : partiel F2 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21) — Tâches ou ressources importées comme objets (dates converties), avec les correspondances et contrôles de l’import CSV ; pour le MPP, prédécesseurs, types et décalages des liens importables dans des champs texte. — preuves : `tests/integration/imports-formats-extra.test.ts` (marque `formats:mpp:import`)
- Prévisualiser : partiel F1 — MPX et XML de projet ; MPP binaire seulement avec le lecteur facultatif préparé sur le poste (MPXJ 16.11.0, Java 21) — MPX, XML de projet (MSPDI) et, lecteur facultatif préparé, MPP binaire (Project 98 à 2019 et suivants : MPP8, MPP9, MPP12, MPP14 ; `tests/integration/imp-mpp-import.test.ts`, `imp-mpp-lecteur.test.ts`) : table des tâches (dates, durées, jalons, prédécesseurs, ressources ; pour le MPP, type et décalage de chaque lien) ou des ressources, aperçu sans écriture. — preuves : `tests/integration/imports-formats-extra.test.ts` (marque `formats:mpp:preview`)
- Limite : MPP binaire : lecteur facultatif MPXJ 16.11.0 (LGPL-2.1, non modifié, processus Java séparé) préparé par `npm run prepare:mpp` avec Java 21+ installé séparément ; absent, refus clair avec la conduite (enregistrer en XML de projet). Aucun téléchargement ni envoi réseau pendant un import. Fichier protégé par mot de passe refusé, jamais contourné ; version inconnue refusée.
- Limite : MPP binaire : source de 10 Mio et 5 000 lignes au plus, JVM 256 Mio, délai de 60 secondes, résultat de 64 Mio. Calendriers, coûts, références, champs personnalisés, sous-projets et affectations détaillées non importés. Recette Linux sur fichiers d’essai du projet MPXJ ; Microsoft Project et Windows non qualifiés.
- Limite : Aucun calendrier appliqué : durées en heures telles que le fichier les donne (MPP : converties par MPXJ selon les heures par jour du projet) ; prédécesseurs importés comme texte, pas encore comme liens.
- Limite : MPX : dates selon l’ordre déclaré par le fichier (enregistrement 12) ; année sur deux chiffres lue 2000 à 2069 ou 1970 à 1999.

### Planification de projet (et XML de projet) (.mpp, .mpx) — Documents

- Prévisualiser : partiel F1 — MPX et XML de projet seulement ; MPP binaire non pris en charge — planning MPX (`.mpx`) ou XML de projet (MSPDI, en `.xml`) : titre, tâches (nom, dates, jalons, prédécesseurs, ressources) et ressources, une ligne par élément ; lecture unique de l’import (`core/imports/{mpx,mspdi}.ts`, chantier R) — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:mpp:preview`)
- Exporter : partiel F2 — MPX et XML de projet seulement ; MPP binaire non pris en charge — version d’un planning MPX ou XML de projet exportée en XML de projet (MSPDI) par Project OS, sans convertisseur (`documents.exportProjectXml`, « Exporter en XML de projet… ») : tâches (identifiants, nom, hiérarchie, dates, durée, jalon, % achevé, notes, prédécesseurs typés), ressources et affectations ; relu par la lecture unique de R ; fichier dérivé hors de l’espace, jamais une nouvelle version — preuves : `tests/unit/formats-mspdi-writer.test.ts`, `tests/integration/formats-planning-export.test.ts` (marque `formats:mpp:export`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : `.mpp` binaire : lecture non prouvée : aucun lecteur libre adopté par Project OS (LibreOffice ne lit pas ce format ; la lecture de R couvre MPX et XML de projet ; des lecteurs libres existent hors JavaScript, par exemple MPXJ en Java) et aucun échantillon repris (R-44, `docs/formats/ECHANTILLONS_TIERS.md`) ; enregistrer en XML depuis l’outil de planification ; export en XML de projet : début à 08:00 et fin à 17:00 (les dates lues n’ont pas d’heure), UID non numériques, nuls ou en double (dès le second) renumérotés (un lien vers un UID en double vise sa première occurrence), décalages des liens non exportés (`1FS+2d` devient un lien FS sans décalage), export XML ou PDF refusé (rien d’écrit) dès que le lecteur signale un problème de lecture : tâche ou ressource avant la définition des champs, valeur perdue, note orpheline, date illisible, lecture bornée. Ces problèmes sont aussi annoncés dans l’aperçu. Une tâche entièrement vide peut être ignorée sans perte ; destination par la fenêtre commune (remplacement seulement s’il est confirmé, R-41) ; ouverture dans un outil de planification (Microsoft Project, ProjectLibre) non vérifiée. Texte d’aperçu borné (libellés de colonne coupés à 200 caractères, 20 000 lignes par table, 5 millions de caractères au total ; ligne trop longue coupée), coupure annoncée en tête de l’aperçu et en dernier paragraphe.

### Diagramme (.vsdx, .vsd) — Documents

- Importer : couvert F1 — diagramme Visio `.vsdx` importé comme document géré du projet ; texte lu pour la recherche — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:vsdx:import`)
- Prévisualiser : couvert F1 — texte des formes de chaque page — preuves : `tests/unit/formats-pieces.test.ts`, `tests/integration/formats-pieces.test.ts` (marque `formats:vsdx:preview`)
- Exporter : couvert F2 — graphe des dépendances (un élément par objet, une flèche par dépendance, libellés) exporté en `.vsdx` par « Exporter le graphe (.vsdx)… » (onglet « Dépendances » d’un projet et Portefeuille, `portfolio.exportDependenciesVsdx`) ; écrivain pur `core/formats/vsdx-writer.ts` ; relu par le lecteur `vsdx` ; contenu et liens fidèles, mise en page simple (couches), pas un dessin Visio retravaillé — preuves : `tests/integration/portfolio-export-vsdx.test.ts` (marque `formats:vsdx:export`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : `.vsd` (binaire) : texte lu par conversion (convertisseur facultatif, LibreOffice Draw → `.odg`, puis lecteur `.odg`) pour l’aperçu, prouvé sur trois fichiers d’essai de libvisio (Visio 5, 2000, 2003 ; MPL 2.0, décision R-44, revue `docs/formats/ECHANTILLONS_TIERS.md`) par `tests/integration/formats-libreoffice.test.ts` (ouvert par LibreOffice sous Linux, essai ignoré sans LibreOffice complet) ; sans convertisseur : refus « à faire sur ce poste » ; texte non cherchable (non lu à l’import) ; aperçu fidèle et export en PDF de `.vsdx` et `.vsd` par le convertisseur facultatif (module Draw ; ligne PDF de la matrice) ; export du graphe des dépendances en `.vsdx` : action « Exporter le graphe (.vsdx)… » de l’onglet « Dépendances » d’un projet et du Portefeuille (`portfolio.exportDependenciesVsdx`, coordination ; destination par la fenêtre commune, R-41), sur l’écrivain pur de L (`core/formats/vsdx-writer.ts` : disposition en couches, liens fléchés qui ne traversent aucune forme) ; preuves `tests/integration/portfolio-export-vsdx.test.ts` et `tests/e2e/portfolio-export-vsdx.spec.ts` ; fichier de l’écrivain relu par Project OS et ouvert par LibreOffice Draw sous Linux (essai `formats-libreoffice`, ignoré sans LibreOffice complet) ; ouverture dans Visio non vérifiée.

### Bloc-notes (.one) — Documents

- Importer : partiel F1 — Sections textuelles ONE sur Linux x64 avec lecteur préparé et sonde concluante ; Windows et ONEPKG non qualifiés. — pages Unicode et tableau fictifs lus par le moteur existant audité, original binaire conservé à l’identique, texte indexé et versions contrôlées ; aucune lecture silencieusement vide — preuves : `tests/integration/documents-one.test.ts` (marque `formats:one:import`)
- Prévisualiser : partiel F1 — Texte des pages seulement sur Linux x64 avec lecteur préparé ; mise en forme et pièces jointes non rendues. — paragraphes par page, ordre et niveaux conservés ; tableau aplati avec perte annoncée, texte échappé dans l’interface ; contenu non pris en charge refusé sans aperçu tronqué — preuves : `tests/integration/documents-one.test.ts` (marque `formats:one:preview`)
- Limite : Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.
- Limite : Lecteur onenote_parser 2.0.0 sous exception MPL ciblée, révision/source/notice/binaire épinglés ; processus séparé sans accès FileSystem du parseur, entrée par octets. Quotas natifs Linux vérifiés et sonde réelle exigée ; exécution confinée par Bubblewrap (sans réseau, sans fichier de l’hôte, environnement vidé), requis sur le poste : sans lui, lecture indisponible.
- Limite : Texte lu pour une source de 16 Mio au plus : 256 pages, 10 000 blocs, 1 Mio de texte, profondeur 64 et 100 000 nœuds ; limites dépassées, corruption, contenu inconnu, encre, mathématiques ou avertissement : refus atomique, original et versions préservés. Source de plus de 16 Mio (taille relevée avant toute lecture, sans suivre les liens ; décision D-SD-14 A) : acceptée comme document sans lancer le lecteur, copiée en entier, sans texte extrait ni aperçu, avec la mention « texte non extrait : fichier trop gros pour le lecteur » (`tests/integration/documents-one-gros.test.ts`).
- Limite : Qualification sur corpus binaire fictif généré : Unicode, pages/niveaux, tableau réel et refus encre/inconnu/avertissement. Lectures indépendantes de quatre témoins ; ouverture dans Microsoft OneNote non vérifiée. Les autres codes de pertes prévus ne sont pas des capacités qualifiées sans témoin réel.
- Limite : Aucune édition, génération, export dérivé, extraction de pièce jointe ni activation de lien. Mise en forme réduite au texte et pertes visibles. Windows et ONEPKG non qualifiés ; composant absent/altéré ou sonde échouée : lecture indisponible avec explication.

### Publication (.pub) — Documents

- Importer : couvert F1 avec convertisseur — publication importée par Documents comme pièce conservée à l’identique ; texte des pages et tableaux lu par LibreOffice Draw vers ODG puis par le lecteur ODG partagé, indexé pour la recherche ; même instantané pour la lecture et le fichier conservé — preuves : `tests/integration/formats-publisher.test.ts` (marque `formats:pub:import`)
- Prévisualiser : couvert F3 avec convertisseur — aperçu textuel F1 par conversion ODG avec limites annoncées ; aperçu fidèle par PDF produit par le convertisseur facultatif (module Draw), montré dans son dossier — preuves : `tests/integration/formats-pdf.test.ts` (marque `formats:pub:preview`)
- Exporter : couvert F3 avec convertisseur — export PDF d’une version de la publication par le convertisseur facultatif (module Draw), hors de l’espace — preuves : `tests/integration/formats-pdf.test.ts` (marque `formats:pub:export`)
- Limite : Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.
- Limite : Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.
- Limite : Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.
- Limite : Import et nouvelle version par Documents : convertisseur Draw requis ; refus avant écriture si absent, source non reconnue, conversion invalide, délai ou limite dépassés. Publication de 50 Mo au plus, texte de 20 000 paragraphes et 5 millions de caractères au plus. Original conservé, note de conversion ; mise en page, images et objets incorporés non indexés ; ni modèle ni génération. Les modifications externes de la copie de travail et l’import documentaire par lots ne déclenchent pas cette indexation : réimporter la version depuis Documents pour rendre son texte cherchable.
- Limite : Conversion réellement vérifiée sous Linux avec LibreOfficeDev 26.8 sur deux fichiers de démonstration Apache POI, dérivés expurgés de même taille sous Apache-2.0 (provenance, transformations, empreintes et licences dans tests/fixtures/formats/tiers/apache-poi). Tests de pipeline avec sorties ODG enregistrées distingués des conversions réelles ; ces dernières sont ignorées si Draw manque. Réouverture et fidélité visuelle dans Microsoft Publisher Windows non vérifiées.
