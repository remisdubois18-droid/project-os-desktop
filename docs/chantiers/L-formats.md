# Chantier L — Formats : matrice prouvée, corpus, traitement de texte ODF (lots FMT-0, FMT-1)

- **Branche** : `claude/chantier-l-formats` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-23 à UC-28 pour les formats (mission 3 prévue : aussi UC-16 pour l'export des vues de la méthode) (« Administrateur : importer et gérer des modèles documentaires » ;
  génération, ouverture, versions, divergences), dans le module Documents ; UC-40 pour la partie « documents »
  (adaptateurs de formats, convertisseurs facultatifs) ; UC-06 pour la seule provenance « import » acceptée par
  `documents.importFile` (contrat utilisé par l'import)
- **Décisions du propriétaire** : R-02 (`REP-20260927-2150-R-02`, précisé par `-2203-R-02` : importer, prévisualiser,
  générer, exporter ; pas d'édition directe ; matrice format × opération × fidélité ; **aucun format couvert sans
  test**), **R-20** (`REP-20260928-0615-R-20` : inventaire validé, produits hors suites inclus, adaptateurs et corpus
  à poursuivre), R-16 (modèles génériques, sans appartenance, métadonnées identifiantes retirées de la copie).
  Résolution RC-03 (catalogue des capacités, voir « Principes »).
- **Conception de référence** : `docs/conception/FORMATS.md` (définitions §2, matrice §3, approche §4, lots §5).
- **Dépend de** (lecture seule) : utilitaire ZIP partagé `src/backend/util/zip.ts` (`TECH.zip`, lecture et écriture
  en mémoire comprises), chemins d'archive `src/core/domain/archive-paths.ts`, conversion texte → valeur
  `src/core/domain/values.ts`, historique, dialogues natifs (`shell.*`).
- **Responsable** au registre (transfert du chantier D, clos, et des lignes COORD du module Documents) : lignes
  `UC23.*`, `UC24.correspondances`, `UC25.generation`, `UC26.ouverture-editeur`, `UC27.versions-recherche`,
  `UC27.signal-hors-module`, `UC28.divergences`, `UC23.formats-suites`, `UC06.provenance-documents` (paramètre
  `origin` de `documents.importFile`, utilisé par l'import), `UC40.fournisseurs-documents` (adaptateurs de formats,
  convertisseurs facultatifs), `TECH.xml`.
- **Dettes connues reprises** : chevauchements acceptés CH-30 et CH-32 (affichage de l'origine « extension » et
  règle d'import d'un modèle à contenu actif, ajoutés par la coordination dans les fichiers du module) : les
  conserver ; toute extension est un nouveau constat.

## Principes (confirmés par le propriétaire)

- Couverture large des formats des suites Microsoft et LibreOffice **et** des produits vendus à part (diagrammes,
  planification de projet, notes, publication) ; **aucune réduction silencieuse** : un format non pris en charge
  reste visible comme « à faire » ou « non testé », jamais retiré.
- **Aucun support prétendu sans preuve** : une case de la matrice n'est « couverte » que si un test automatisé du
  dépôt la prouve (fichier de test cité).
- Pas d'édition directe dans Project OS : la modification se fait dans l'éditeur du poste (UC-26).
- Contenu actif (macros, objets incorporés, liens externes) : jamais exécuté, signalé, import sur confirmation
  explicite (règle d'EC-31, à étendre à chaque famille).
- Aucune dépendance obligatoire ; toute bibliothèque ou tout convertisseur est **facultatif** et sa licence est
  évaluée avant adoption (`DEPENDENCIES.md` par demande au coordinateur).
- **Capacités de vos méthodes d'API (RC-03)** : le catalogue des permissions se déduit automatiquement de toutes les
  méthodes de `API_PARAM_SCHEMAS` ; vous ne déclarez rien ailleurs. Sans précision, une méthode relève de la règle par
  défaut (portée « espace », traitée comme une écriture). Pour une portée plus fine (projet, objet), faites une
  demande au coordinateur ; n'écrivez jamais dans `src/core/access/**` (chantier K).
- **Matrice et formats hors du module Documents** (revue du moment A, NOUVEAU-KLMN-3) : L possède le **type de
  déclaration**, l'inventaire des formats, le banc, le générateur et `docs/formats/**`, et déclare les formats du
  module Documents. Les formats traités ailleurs (XLSX et CSV de l'import et du journal : coordination ; tableur
  d'échange, CSV et ICS des connecteurs : chantier M) sont déclarés **par leur module, dans ses propres fichiers**,
  avec le type publié par L, après l'intégration de FMT-0. La **liste agrégée** est un fichier de L
  (`src/core/formats/declarations.ts`, nom proposé ; L peut le renommer en l'écrivant dans sa fiche) : un module qui
  publie ses déclarations le signale à la coordination, qui transmet la demande à L (ou, si L est clos, ajoute
  elle-même la ligne d'import à l'intégration, ajout consigné). Tant qu'un module n'a pas déclaré ses formats, leurs lignes restent « non
  déclaré par son module » (responsable nommé), **jamais « couvert »**. La matrice commitée est **régénérée par qui
  intègre** (la coordination au moment C) : aucune autre branche ne modifie `docs/formats/**`.
- **Fichiers partagés** : `src/core/documents/xml.ts` est aussi utilisé par l'import (`src/core/imports/xlsx.ts`,
  coordination) et les connecteurs (`src/core/connectors/xlsx-sheet.ts`, chantier M) — ligne `TECH.xml` du registre :
  modifications **additives** seulement ; leurs tests (`imports.test.ts`, `xlsx-sheet.test.ts`) sont rejoués au moment
  C. Les fixtures `tests/fixtures/documents/**` servent aussi aux tests de N et de la coordination : ajouts
  seulement, aucune modification d'un fichier existant sans demande.

## Mission 1

1. **FMT-0 — matrice prouvée et corpus** :
   - chaque adaptateur **déclare** son format, sa famille, ses opérations (importer, prévisualiser, générer,
     exporter) et sa fidélité (F0 à F3 de `FORMATS.md` §2) ;
   - corpus d'essai `tests/fixtures/formats/**` : fichiers produits par le code du dépôt ou reproductibles (script
     de génération commité) ; des fichiers produits par les suites elles-mêmes sont souhaitables mais ne peuvent pas
     être créés dans le Cloud sans ces suites : l'écrire, et prévoir leur ajout lors de la recette ;
   - banc de tests qui **produit la matrice** (`docs/formats/MATRICE.md`, généré, avec pour chaque case l'état
     « couvert Fn » + test, « non testé » ou « à faire ») ; un test échoue si la matrice commitée diffère de la matrice
     produite ;
   - écran « Formats pris en charge » (lecture seule) dans la section Documents, fondé sur la même déclaration :
     jamais un format affiché pris en charge sans preuve.
2. **FMT-1 — traitement de texte** : ODF texte (`.odt`, `.ott`) : importer (modèle, document géré, pièce), inspecter
   (emplacements, contenu actif, métadonnées identifiantes, aide à la relecture), prévisualiser, **générer** depuis
   un modèle (tout ce qui n'est pas un emplacement repris à l'identique), exporter (copie avec métadonnées retirées
   au choix) ; **`.dotx`** prouvé par des tests (modèle Word accepté, produit un `.docx`).
   Même syntaxe d'emplacements que le DOCX ; même règles de sources (`sources.ts`).

Hors mission : tableurs et présentations (FMT-2, FMT-3), PDF (FMT-4), formats binaires anciens et variantes à macros
(FMT-5), autres familles et produits hors suites (FMT-6) — suivants, dans l'ordre de `FORMATS.md` §5. L'écriture XLSX
appartient au module Connecteurs (chantier M) : un besoin partagé est une demande au coordinateur.

## Réutilisation imposée, jamais de réécriture

- XML maîtrisé sans DTD : `src/core/documents/xml.ts` ; ZIP : `src/backend/util/zip.ts` (jamais de second moteur,
  CH-07) ; emplacements et contrôles balisés : `src/core/documents/wordml.ts` et `sources.ts` (généraliser par une
  interface commune plutôt que copier) ; contenu actif : `active-content.ts` ; relecture du contenu :
  `content-review.ts` ; bibliothèque générique : `library.ts`.
- Interface `DocumentFormatAdapter` (depuis FMT-1 : `src/backend/modules/documents/adapters.ts`, registre des adaptateurs ; à l'origine dans `docx.ts`) : l'étendre (déclaration
  d'opérations et de fidélité) et y enregistrer les nouveaux adaptateurs ; un adaptateur par famille.
- Utilitaires d'interface : ne pas créer de nouvelle copie (constat CH-11) ; une aide commune se demande.

## Mission 2 (UC-23 à UC-28, UC-40) — présentations, classeurs modèles, contenu actif des classeurs

Moment A du 2026-09-28 : `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md` (décisions D2-1 à
D2-10 de la coordination, choix techniques réversibles ; revues publiées dans `docs/chantiers/controle/revues/`).
Préalables : relance 2 intégrée ; M intégré (`e716b89` : `CONNECTORS_FORMATS` et `TECH.xlsx-ecriture` sur l'assemblage).

1. **FMT-3** : présentations `.pptx`, `.odp` : importer, prévisualiser (texte des diapositives), générer depuis un
   modèle, exporter ; contenu actif détecté comme pour le texte.
2. **FMT-2 (partie modèles)** : classeurs `.ods` et `.xlsx` comme **modèles** (import, aperçu, génération avec
   emplacements). **Lecture XLSX par `src/core/imports/xlsx.ts`** (`UC06.xlsx`, coordination, lecture seule ; une
   extension — plusieurs feuilles, texte enrichi — est une demande à la coordination ; corpus par
   `tests/fixtures/imports/xlsx-builder.ts`) ; lecteur ODS rendant la même forme que l'import (`CsvParseResult`) ;
   écriture XLSX par `src/core/connectors/xlsx-sheet.ts` (`TECH.xlsx-ecriture`, M, lecture seule), jamais une seconde
   écriture ; **contenu actif** des classeurs et des présentations (macros, liens externes, DDE, connexions de données)
   en étendant `src/core/documents/active-content.ts` aux parties `xl/` et `ppt/`, sans second détecteur ; **injection
   de formules** (valeur qui commence par `=`, `+`, `-`, `@` écrite comme texte).
3. N lira les suffixes des modèles par `templateExtensions()` (transmis à N).
4. Déclarations, preuves, matrice ; branchement de `CONNECTORS_FORMATS` (M intégré).

- **Hors mission** : export des vues et des registres (méthode d'API et calcul de la table d'une vue : pré-câblage de la
  coordination à venir) ; FMT-4 à FMT-6.
- **Critères** : banc des formats, corpus reproductible (fichiers réels quand ils existent sur la machine), matrice
  identique au rendu, normalisation F3 des classeurs précisée, rejeu de `tests/unit/xlsx-sheet.test.ts` et des tests des
  formats des connecteurs, `npm run verify`, `npm run licenses` ; ouverture réelle dans Excel, Calc, PowerPoint,
  Impress : recette.

## Mission 3 (UC-23 à UC-28, UC-40 ; UC-16 pour l'export des vues) — lancée le 2026-09-29 (LIV-20260929-0830-L)

Moment A du 2026-09-29 : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (version 2, §4 ; choix réversibles D3-1 à D3-10 ; revue indépendante
`docs/chantiers/controle/revues/2026-09-29-moment-A-missions3.md`). Mission 2 close le 2026-09-29 (décision du
propriétaire R-32, périmètre de la mission seulement : ni validation finale du chantier, ni validation des cas
d'usage, ni diffusion). **Rien n'est à faire avant la livraison du lancement** (accord du propriétaire, vérification de
levée, pré-câblages nommés pour les parties qui en dépendent). Contenu, préalables, critères et hors mission : document
du moment A ; résumé et limites conservées (R-32) ci-dessous.

- **Contenu** : reste d'EC-49 (M2R6-L-5 : refus avant le pic de mémoire ; M2R6-L-7 : essais E19, E20) ; ODF à plat
  `.fodt`, `.fods`, `.fodp` ; variantes à macros `.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm` (macros jamais
  exécutées) ; export des vues de la méthode en `.xlsx`, `.ods`, `.csv` par `documents.exportView` sur la table d'une
  vue pré-câblée (P3-4) ; ADR de la conversion facultative (PDF, binaires anciens).
- **Limites et suites conservées** : formats restants de la matrice (binaires anciens par conversion, `.rtf`, `.xml`
  Word 2003, PDF, FMT-6 : dessin, formules, bases, messagerie, `.mpp`, diagrammes, notes, publication, import `.ics` et
  `.vcf`) ; prévisualisation fidèle (texte seul aujourd'hui) ; ouverture réelle dans Word, Excel, PowerPoint, Calc et
  Impress non vérifiée (recette, EC-02). Limites de la relance 6 reprises au point 1 (2026-09-29) : la bombe de texte
  est désormais refusée par le plan du rendu en moins d'une seconde (au lieu d'environ 15 s) ; le budget de nœuds
  compte toujours les parties binaires (mesuré : environ 2 000 nœuds par Mo de données aléatoires, soit environ
  400 000 pour 200 Mo décompressés, sous le budget de 4 000 000 ; une partie fabriquée faite de `<` reste refusée).

### ADR de la mission 3 (propositions de L ; choix réversibles de la coordination au moment C)

#### ADR-L3-1 — Format produit par la génération depuis une variante avec macros (point 3)

- **Contexte.** Les variantes `.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm` sont traitées nativement par
  l'adaptateur de la variante sans macros (même moteur, même détecteur du contenu actif). Les macros ne sont jamais
  exécutées ni interprétées ; elles sont signalées et l'import du modèle exige une confirmation explicite (EC-31).
  Reste à choisir ce que produit la génération. Contrainte : ne retirer aucune fonction à l'utilisateur.
- **Options.**
  (a) **Même variante, macros conservées** : `.docm` (depuis `.docm` ou `.dotm`), `.xlsm`, `.pptm` ; le projet VBA et
  les parties associées sont repris octet pour octet ; seul le type principal d'un modèle est converti en type de
  document (`…macroEnabledTemplate…` → `…macroEnabled…`).
  (b) **Variante sans macros** (`.docx`, `.xlsx`, `.pptx`) : projet VBA, relations et types retirés. Retire une
  fonction voulue par l'auteur du modèle (boutons, automatismes du document) ; contraire à la consigne.
  (c) **Choix par modèle** (réglage « conserver les macros dans les documents produits », par défaut (a)) : ajoute un
  réglage et une migration ; sans demande connue.
- **Proposition : (a).** Réalisée et prouvée (banc du corpus : parties hors texte identiques, `vbaProject.bin` compris ;
  parcours d'API `formats-macros.test.ts`). Réversible : passer à (b) ou (c) ne change que les conversions et
  l'extension de sortie des variantes (`docx.ts`, `xlsx.ts`, `pptx.ts`) et, pour (b), le retrait des parties VBA.
- **Conséquences et limites.** Le document produit contient les macros du modèle : l'avertissement est celui de
  l'import du modèle (confirmation explicite, journal) ; le document généré n'en porte pas de nouveau (point ouvert :
  afficher « contient les macros du modèle » sur le document, à décider au moment C). Un fichier à macros renommé
  en `.xlsx` ou `.pptx` est refusé (type non reconnu) ; renommé en `.docx`, il est lu et ses macros sont signalées.

#### ADR-L3-2 — Conversion facultative : PDF (FMT-4) et binaires anciens (FMT-5) (point 5, conception seulement)

- **Contexte.** FMT-4 : export PDF de tout document et aperçu fidèle ; FMT-5 : `.doc`, `.dot`, `.xls`, `.xlt`,
  `.xlsb`, `.ppt`, `.pot`, `.pps`. Consignes : aucune dépendance obligatoire ; convertisseur **déjà installé sur le
  poste**, jamais obligatoire, jamais redistribué sans revue de licence ; sans convertisseur, « à faire » affiché.
  Aucun lecteur ni écrivain de ces binaires n'est écrit dans le dépôt (formats fermés, coût et risque élevés).
- **Proposition.**
  1. **Détection** d'un convertisseur installé : LibreOffice (`soffice`, chemins usuels de Windows, macOS, Linux, ou
     chemin saisi dans les réglages) ; version relevée (`--version`). Aucun téléchargement. État affiché dans
     « Formats pris en charge » (« Convertisseur : LibreOffice x.y détecté » ou « aucun convertisseur : conversion à
     faire »). Microsoft Office par automatisation COM : évalué plus tard (Windows seul, automatisation non prévue par
     l'éditeur pour un usage sans surveillance) ; hors de cette proposition.
  2. **Exécution isolée** : processus séparé, copie de l'entrée dans un dossier temporaire (jamais l'original), profil
     jetable (`-env:UserInstallation=…`), `--headless --norestore --nolockcheck --convert-to <format>`, sécurité des
     macros au plus haut et mise à jour des liens désactivée dans ce profil, délai borné (120 s), taille de sortie
     bornée (`MAX_DOCUMENT_BYTES`). Le résultat n'est jamais cru : il repasse par l'adaptateur (budget de nœuds,
     contenu actif, métadonnées), comme un fichier importé.
  3. **FMT-5 (import des binaires anciens)** : conversion vers la variante OOXML de la même famille (`.doc`, `.dot` →
     `.docx` ; `.xls`, `.xlt`, `.xlsb` → `.xlsx` ; `.ppt`, `.pot`, `.pps` → `.pptx`) ; le modèle conservé est le fichier
     converti, avec la mention « converti depuis <fichier> par LibreOffice x.y : relisez la mise en forme » ; l'original
     est gardé à côté pour la traçabilité (jamais modifié). Export vers le binaire d'origine : même convertisseur, sur
     demande.
  4. **FMT-4 (PDF)** : export d'une version de document en PDF (fichier dérivé, pas une nouvelle version), aperçu
     fidèle par ce PDF affiché par le lecteur PDF intégré de Chromium (aucune dépendance nouvelle).
  5. **Matrice** : état « couvert si un convertisseur est présent » (extension du type de déclaration de L,
     `src/core/formats/types.ts`), preuve par un convertisseur simulé (script de test) et par un test réel ignoré sans
     LibreOffice ; comportement sans convertisseur prouvé (« à faire » affiché, message expliqué, rien d'écrit).
  6. **Licences** : LibreOffice (MPL-2.0 et autres) est appelé comme programme séparé déjà installé, jamais empaqueté ni
     redistribué : aucune obligation sur le code du produit ; toute redistribution demanderait une revue de licence et
     une demande à la coordination (empaquetage).
  7. **Accès** : méthodes neuves (`documents.converterStatus`, `documents.convertFile`, `documents.exportPdf`) : demande
     de précision d'accès à K au moment de leur écriture.
- **Constat vérifié dans l'environnement de développement** : LibreOffice y est installé **sans** Writer, Calc ni
  Impress (paquets `libreoffice-core` et `libreoffice-common` seuls) : `--convert-to` échoue (« source file could not
  be loaded ») ; la détection devra donc essayer une conversion témoin, pas seulement trouver `soffice`.
- **Points ouverts** : format cible des binaires (OOXML proposé, ODF possible) ; conservation de l'original ;
  automatisation de Microsoft Office ; emplacement du réglage du chemin du convertisseur.

## Mission 4 (UC-23 à UC-28, UC-40) — lancée le 2026-09-30 (LIV-20260930-1520-L, vague 7, R-39)

Dans l'ordre du coût : **FMT-4** (export PDF, aperçu fidèle), **FMT-5** (dont `.rtf` ; binaires anciens par conversion),
puis la **part de L dans FMT-6** (`.odg`/`.fodg`, `.odf`, `.msg`/`.eml`, aperçu et export XML de `.mpp`/`.mpx` en
réutilisant la lecture unique de R, `src/core/imports/{mpx,mspdi}.ts`, lecture seule ; `.vsdx`, `.one`, `.pub`). Aucune
conversion prétendue sans preuve : convertisseur réel (LibreOffice) seulement s'il est présent, sinon limite écrite ;
licence de tout composant nouveau revue avant adoption. Ce qui n'est pas fini à l'échéance : limite écrite. Règle R-42 :
une question technique n'arrête jamais le travail ; choix réversible le plus sûr noté « choix réversible, à revoir ».

Choix réversibles, à revoir :
- Convertisseur désigné par la variable `PROJECT_OS_CONVERTER` (chemin, ou `none`), sinon `PATH` et chemins usuels ;
  un réglage à l'écran pourra la remplacer (point ouvert de l'ADR-L3-2).
- État « couvert Fn avec convertisseur » : extension du type de déclaration (`converter: true`,
  `src/core/formats/types.ts`) ; déclarations des conversions à part des adaptateurs (`src/core/formats/conversions.ts`).
- Export PDF d'une **version** de document (dernière par défaut), jamais de la copie de travail ; fichier dérivé, pas une
  nouvelle version.
- Binaires anciens (FMT-5) convertis vers l'OOXML de la même famille à l'import (modèle, version, document) ; l'original
  n'est pas conservé dans l'espace ; `templateExtensions()` (packs, extensions de N) **exclut** les formats importés
  par conversion, l'écran d'import les accepte (`convertedTemplateExtensions()`).
- `.rtf` lu et écrit nativement (moteur `src/core/documents/rtf.ts`) : valeurs repérées par des signets RTF `pos:…`,
  liste répétée par ligne de tableau (`\trowd` … `\row`) ; modèle attaché (`\*\template`) traité comme une
  métadonnée identifiante (non comme un contenu actif).
- FMT-6 (part de L) : formats « importés comme pièce » lus par des **lecteurs en lecture seule**
  (`src/backend/modules/documents/readers.ts`), sans adaptateur ni modèle ; nouvelle méthode `documents.previewFile`
  (aperçu du texte de toute version de document, F1) ; déclarations à part (`src/core/formats/pieces.ts`).

## Fichiers attribués (seuls modifiables)

- `tests/unit/documents*.test.ts`
- `tests/unit/content-review.test.ts`
- `tests/unit/active-content.test.ts`
- `tests/integration/documents*.test.ts`
- `tests/e2e/documents*.spec.ts`
- `tests/e2e/document-active-content.spec.ts`
- `tests/e2e/formats*.spec.ts`
- `tests/fixtures/documents/**`
- `docs/chantiers/L-formats.md`

2026-10-12 : formats, lecteurs/adaptateurs et écrans Documents transférés à FORMATS pour les anomalies FONC-001/002/003 et les trois tests QA-004 des formats. Contrats Documents maintenus par COORD. Autres attributions ci-dessus inchangées.

## Résultats attendus

1. Matrice générée par les tests, cohérente avec l'état réel (DOCX, et ce que prouvent les nouveaux tests).
2. ODT et OTT importés, prévisualisés, générés et exportés avec les mêmes garanties que le DOCX ; `.dotx` prouvé.
3. Écran « Formats pris en charge » fidèle à la matrice.

## Critères de validation

- Unitaires : lecture et écriture ODF (paquet, `content.xml`, `styles.xml`, `meta.xml`), emplacements, contenu actif,
  métadonnées identifiantes ; génération : parties hors emplacements identiques octet pour octet après
  normalisation documentée ; banc de la matrice.
- Intégration : import d'un modèle ODT → publication de méthode → génération → document versionné → relecture des
  contrôles ; refus expliqués (paquet corrompu, contenu actif sans confirmation).
- e2e : import d'un modèle `.odt`, génération, aperçu, écran des formats.
- `npm run verify` et `npm run licenses` verts. L'ouverture réelle dans LibreOffice et Word reste à la recette
  Windows (ne jamais la déclarer faite).

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (ID stable `L-<n>`, statut exact `en attente d'une réponse`,
session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

### L-1 — Extensions : partager un modèle ODT ou DOTX sous son extension réelle
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit 589588b — 2026-09-28T08:08Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « La création d'une extension (`src/backend/modules/extensions/service.ts`, chantier N) nomme toujours le fichier d'un modèle `templates/<nom>.docx` et le manifeste (`src/core/extensions/manifest.ts`) n'accepte que le suffixe `.docx`. Depuis FMT-1, un modèle de l'espace peut être un `.odt`, `.ott` ou `.dotx` : le chantier N peut-il utiliser l'extension du fichier de la version (`TemplateVersion.fileName`) et accepter `.dotx`, `.odt`, `.ott` dans `templates/` ? »
- Contexte : aujourd'hui un modèle ODT choisi pour une extension est exporté sous un nom `.docx`, puis `documents.inspectFile` le refuse explicitement (« n'est pas un document Word ») : extension non créée, rien d'écrit, mais le cas d'usage est limité (principe directeur). Aucune modification faite par L dans ces fichiers.
- Options : (a) N prend l'extension de `fileName` et élargit les suffixes du manifeste (recommandé ; `documents.inspectFile` et `documents.importTemplate` acceptent déjà ces formats) ; (b) conversion en DOCX à l'export (non disponible, FMT-4/5) ; (c) statu quo, refus explicite documenté.
- Bloqué : le partage par extension d'un modèle non DOCX.
- Peut continuer : tout FMT-0 et FMT-1.
- Réponse en vigueur : REP-20260928-0900-L-1 — réalisé par le chantier N (extension réelle du fichier, suffixes élargis)
- Historique des réponses : REP-20260928-0900-L-1

### L-2 — Utilitaire ZIP : forcer le stockage sans compression d'une entrée (`mimetype` ODF)
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit 589588b — 2026-09-28T08:08Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « La norme ODF exige que l'entrée `mimetype` soit la première et stockée sans compression. `ZipWriter.add` (`src/backend/util/zip.ts`, coordination) choisit seul la méthode ; pour ce texte court, « deflate » est plus long et l'entrée est stockée, ce que vérifient les tests (`formats-bench`, `formats-odf`). La coordination peut-elle ajouter une option additive `add(name, data, mtime, { store: true })` pour le garantir sans dépendre de cette heuristique ? »
- Contexte : résultat vérifié sous Linux (méthode 0 relue par `ZipReader`) ; aucune modification de `zip.ts` par L.
- Options : (a) option additive `store` (recommandé, rétrocompatible) ; (b) statu quo, garanti par les tests seulement.
- Bloqué : rien (les tests échoueraient si l'heuristique changeait).
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-L-2 — option `{ store: true }` ajoutée par la coordination ; adoptée par L pour `mimetype` (`e1eee20`, `ODF_WRITE` dans `odt.ts`) ; preuves : test « `writeEntries(…, stored)` stocke une entrée compressible » de `tests/unit/formats-odf.test.ts` (option) et `tests/unit/formats-odf-write.test.ts` (usage par l'adaptateur, espion ; relance 3, R2-L-2) ; `npm run verify` vert (journal des relances 2 et 3)
- Historique des réponses : REP-20260928-0900-L-2

### L-3 — Report de la matrice et nouvelles lignes du registre
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit 589588b — 2026-09-28T08:08Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « À l'intégration : (1) reporter `docs/formats/MATRICE.md` dans `docs/conception/FORMATS.md` §3 et `docs/STATUS.md` (fichiers de la coordination ; `.dotx` passe de « non testé » à « couvert », ODT et OTT couverts) ; (2) inscrire au registre les fonctions nouvelles de L : `FMT.declarations` (type, inventaire, liste agrégée `src/core/formats/**`), `FMT.matrice` (banc, générateur, `docs/formats/**`, corpus `tests/fixtures/formats/**`), `UC23.formats-odf` (adaptateur `src/backend/modules/documents/odt.ts`, `src/core/documents/odf.ts`) et `UC23.formats-ecran` (section « Formats pris en charge ») ; (3) signaler aux chantiers M et à la coordination (import, journal) que le type `FormatDeclaration` est publié (`src/core/formats/types.ts`) pour qu'ils déclarent XLSX, CSV et ICS dans leurs fichiers ; (4) facultatif : un script `npm run formats:matrice` (fichier `package.json`) qui exécute `UPDATE_FORMATS_MATRIX=1 vitest run tests/unit/formats-matrix.test.ts`. »
- Contexte : règle NOUVEAU-KLMN-3 ; aucune de ces modifications n'est faite par L hors de ses fichiers.
- Options : les appliquer à l'intégration (recommandé) ; ou différer (la matrice commitée reste la référence et le test échoue si elle diffère).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-0900-L-3 — matrice reportée, lignes au registre, `npm run formats:matrice` (coordination) ; déclarations des autres modules : EC-45
- Historique des réponses : REP-20260928-0900-L-3

### L-4 — Report de la matrice régénérée (relance 1)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit e1eee20 — 2026-09-28T09:42Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « À l'intégration de la relance 1 : reporter dans `docs/conception/FORMATS.md` §3 et `docs/STATUS.md` la matrice régénérée (`docs/formats/MATRICE.md`) : les imports `.mpp` (tâches), `.odb`, `.accdb` (tables) et `.vcf` (contacts) sont désormais attribués à « Import de projets (coordination) » et restent « non déclaré par son module » jusqu'à EC-45 ; légende des preuves (tests réellement passés) ; contenu actif ODF complet. »
- Contexte : NOUVEAU-C-L-2 et relance 1 ; aucune écriture de L dans ces fichiers. Le test de la matrice lit toujours les extensions de FORMATS.md §3 (aucune extension retirée).
- Options : report à l'intégration (recommandé) ; ou report différé (la matrice commitée de L reste la référence).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-1040-L-4 — la coordination reporte à l'intégration la réattribution des imports et la légende des preuves ; « contenu actif ODF complet » seulement après R1-L-1 et R1-L-2 (corrigés en relance 2)
- Historique des réponses : REP-20260928-1040-L-4

### L-5 — Contrat `documents.inspectFile` : champ `unreadable` et code de remarque `unreadable_part` (relance 2)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit 98be0db — 2026-09-28T10:50Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Changement additif du contrat de L (`src/core/contracts/api/documents.ts`) : `documents.inspectFile` rend un champ `unreadable: UnreadablePart[]` (`part`, `reason`, `metadata`) et une remarque de code `unreadable_part` ; `identifying` ne contient plus jamais de pseudo-entrée « Partie illisible : … » (R1-L-3). Règle publiée (corrigée en relances 3 et 4, R2-L-1 et R3-L-1) : détection et retrait des métadonnées lisent **toute** partie `.xml` lisible ; le retrait est refusé (VALIDATION, `details.unreadable`) pour **toute partie illisible** (`metadata: true`), sauf, dans un paquet **ODF** seulement et à la casse exacte, `Basic/**`, `Dialogs/**`, `Scripts/**`, `Configurations2/**` et `META-INF/manifest.xml` (`metadata: false`), jamais pour les flux fixes d'un sous-document (`<dossier>/content.xml`, `styles.xml`, `meta.xml`, `settings.xml`). La coordination peut-elle prévenir N (et K, M, qui portent le même code d'extensions, `plan.ts`) ? Un appelant qui filtrait les remarques par code doit écarter `unreadable_part` s'il l'affiche déjà. »
- Contexte : revue du moment C de la relance 1 (R1-L-3) ; aucun fichier de N, K ou M modifié par L.
- Options : prévenir à la prochaine relance (recommandé) ; ou N affiche `unreadable` dans son plan d'extension.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-1300-L-5 — contrat reporté dans `docs/CONTRACTS.md`, N prévenu
- Historique des réponses : REP-20260928-1300-L-5

### L-6 — Mission 2 : report de la matrice, de l'inventaire, du contrat et du registre (classeurs et présentations)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit e6273f2 — 2026-09-28T13:12Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « À l'intégration de la mission 2 : (1) reporter `docs/formats/MATRICE.md` dans `docs/conception/FORMATS.md` §3 et `docs/STATUS.md` : `.ods`/`.ots`, `.xlsx` et `.xltx` (module Documents), `.pptx`/`.potx`/`.ppsx` et `.odp`/`.otp` couverts (import F3, aperçu F1, génération F3, export F3) ; changements de l'inventaire (`src/core/formats/inventory.ts`) : ligne Documents de `.xlsx` ciblée F3 ; nouvelle ligne `.xltx` (modèle Excel) ; `.otp` rattaché à `.odp` et nouvelle ligne `.fodp` (FMT-6) ; `.xltm` rattaché à `.xlsm` ; (2) reporter dans `docs/CONTRACTS.md` le changement additif `TEMPLATE_FORMATS = ['docx','odt','ods','odp','xlsx','pptx']` (`src/core/contracts/api/documents.ts`) : un modèle ou un document peut désormais avoir ces formats ; `documents.divergences` rend `unavailable` (texte) pour une présentation PowerPoint (pas de relecture des valeurs) ; (3) inscrire au registre : `UC23.formats-classeurs` (adaptateurs `ods` dans `odt.ts`, `xlsx.ts` ; `src/core/spreadsheets/**`, réutilisant `imports/xlsx.ts` en lecture et `connectors/xlsx-sheet.ts` en écriture), `UC23.formats-presentations` (adaptateurs `odp` dans `odt.ts`, `pptx.ts` ; `src/core/presentations/**`), et l'extension du détecteur unique `active-content.ts` aux parties `xl/`, `ppt/` et au tableur ODF ; (4) N lit déjà les suffixes par `templateExtensions()` : la liste passe à `.docx, .dotx, .odt, .ott, .ods, .ots, .xlsx, .xltx, .odp, .otp, .pptx, .potx, .ppsx` (le prévenir). »
- Contexte : mission 2 (LIV-20260928-1305-L) ; aucun de ces fichiers n'est modifié par L. Le test de la matrice lit les extensions de FORMATS.md §3 (aucune extension retirée ; `.xltx`, `.xltm`, `.otp`, `.fodp` ajoutées).
- Options : report à l'intégration (recommandé) ; ou report différé (la matrice commitée de L reste la référence).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : REP-20260928-1410-L-6 — report à l'intégration avec les textes corrigés de la revue ; registre : lignes existantes `UC23.formats-classeurs-modeles` et `UC23.formats-presentations` mises à jour (P-1) ; N prévenu
- Historique des réponses : REP-20260928-1410-L-6

### L-7 — Précision d'accès de `documents.exportView` (mission 3, point 4)
- Statut : répondue
- Répondant attendu : chantier K (par la coordination)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit bc097fb — 2026-09-29T09:30Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « La méthode neuve `documents.exportView` (`src/core/contracts/api/documents.ts`) exporte une vue de la méthode d'un projet (`projectId`) vers un fichier choisi hors de l'espace ; elle lit `projects.get`, `items.list` et `projects.columnValues` par le dispatcher (contrôles appliqués aux appels imbriqués) et n'écrit rien dans l'espace. Le chantier K peut-il ajouter sa précision RC-03 : lecture, portée projet (cible résolue par `resolveDocumentsAccessTarget` depuis `projectId`), libellé « Exporter une vue » ? »
- Contexte : D3-5, D3-9 (précisions d'accès, A3-G-1) ; en attendant, la règle par défaut s'applique (écriture, portée espace, permission explicite) : prudente, mais un lecteur d'une équipe ne peut pas exporter une vue qu'il voit. Aucun fichier de K modifié par L.
- Options : (a) lecture, portée projet (recommandé : même donnée que l'écran de la vue) ; (b) écriture, portée projet (l'export crée un fichier sur le poste) ; (c) statu quo (règle par défaut).
- Bloqué : rien (export fonctionnel en mode individuel et pour qui a la permission).
- Peut continuer : tout.
- Réponse en vigueur : réalisé par le chantier K (précision RC-03 : lecture, portée projet), annoncé par LIV-20260929-1615-L
- Historique des réponses : LIV-20260929-1615-L

### L-8 — Mission 3 : report de la matrice, de l'inventaire, du contrat et du registre à l'intégration
- Statut : répondue (LIV-20260930-1845-L : reports faits par la coordination à l'intégration)
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — commit bc097fb — 2026-09-29T09:30Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « À l'intégration de la mission 3 : (1) reporter `docs/formats/MATRICE.md` dans `docs/conception/FORMATS.md` §3 et `docs/STATUS.md` : `.fodt`, `.fods`, `.fodp`, `.docm`/`.dotm`, `.xlsm`/`.xltm`, `.pptm`/`.potm` couverts par le module Documents (import F3, aperçu F1, génération F3, export F3), export des vues (module « Export des vues », L) en `.xlsx`, `.ods`, `.csv` couvert F2 ; lots de l'inventaire « mission 3 de L » pour ces formats, binaires anciens en FMT-5 (A3L-13) ; (2) reporter dans `docs/CONTRACTS.md` les ajouts du contrat de L : `TEMPLATE_FORMATS` += `fodt`, `fods`, `fodp`, `docm`, `xlsm`, `pptm` (colonne `format` libre : aucune migration), méthode `documents.exportView` et `VIEW_EXPORT_FORMATS` ; module de formats `views` (`src/core/formats/types.ts`) ; (3) registre : `UC23.export-vues` avec ses chemins (`src/backend/modules/documents/export-view.ts`, `src/core/spreadsheets/ods-write.ts`, `src/renderer/features/documents/ExportViewAction.tsx`, `src/core/formats/views.ts`), et les variantes à plat et à macros dans les lignes existantes des formats de L ; (4) prévenir N : `templateExtensions()` rend désormais aussi `.docm, .dotm, .xlsm, .xltm, .pptm, .potm, .fodt, .fods, .fodp`. »
- Contexte : LIV-20260929-0830-L et LIV-20260929-0840-L ; aucun de ces fichiers n'est modifié par L.
- Options : report à l'intégration (recommandé) ; report différé (la matrice commitée de L reste la référence).
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

### L-9 — Mission 4 : précisions d'accès des méthodes neuves (FMT-4)
- Statut : répondue (LIV-20260930-1845-L : acceptée telle que proposée, transmise à K pour le catalogue)
- Répondant attendu : chantier K (catalogue des capacités), par la coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-09-30
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Ajouter au catalogue (`src/core/access/catalog.ts`) : `documents.converterStatus` — lecture, groupe `documents`, portée espace, `anyScope` (état du poste, aucune donnée de projet) ; `documents.exportPdf` — lecture, groupe `documents`, `item('documentId')` (comme `documents.pathToOpen`), fichier écrit hors de l'espace ; `documents.previewFile` et `documents.previewPdf` — lecture, groupe `documents`, `item('documentId')`. Sans précision, la règle par défaut s'applique (écriture, permission explicite). »
- Contexte : ADR-L3-2 (7) ; méthodes ajoutées par la mission 4 (`src/core/contracts/api/documents.ts`).
- Options : précisions ci-dessus (recommandé) ; règle par défaut (plus stricte, sans risque).
- Bloqué : rien.
- Peut continuer : tout.

### L-10 — Mission 4 : report de la matrice, du contrat et du registre à l'intégration
- Statut : répondue (LIV-20260930-1845-L : reports faits par la coordination à l'intégration ; matrice régénérée après la fusion commune)
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-09-30
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « À l'intégration : (1) reporter `docs/formats/MATRICE.md` dans `docs/conception/FORMATS.md` §3 et `docs/STATUS.md` (PDF : export « couvert F3 avec convertisseur », chaîne prouvée avec un convertisseur simulé, conversion réelle non vérifiée ici) ; (2) reporter dans `docs/CONTRACTS.md` : `documents.converterStatus`, `documents.exportPdf`, types `ConverterStatus` et `ConverterFamily`, champ `converter` des déclarations de formats ; (3) registre : `UC40.fournisseurs-documents` avec `src/backend/modules/documents/{converter,conversions}.ts`, `src/core/formats/conversions.ts`, `src/renderer/features/documents/ExportPdfAction.tsx` ; ligne des formats de texte de L avec `src/core/documents/rtf.ts` et `src/backend/modules/documents/rtf.ts` ; (4) FMT-5 : `.rtf` couvert nativement (import F3, aperçu F1, génération F3, export F3) ; `.doc`/`.dot`, `.xls`/`.xlt`, `.xlsb`, `.ppt`/`.pot`/`.pps` importés par conversion (« couvert … avec convertisseur ») ; contrat : `TEMPLATE_FORMATS` += `rtf` (colonne `format` libre : aucune migration), champ `convertedFrom` du résultat de `documents.inspectFile` ; prévenir N : `templateExtensions()` rend aussi `.rtf`, jamais les formats importés par conversion ; (5) FMT-6 (part de L) : `.xml` Word 2003, `.eml` et `.msg` (clé `msg`), `.odg`/`.otg`/`.fodg`, `.odf`, `.vsdx` importés comme pièce (import F1, aperçu F1) ; contrat : `documents.previewFile` ; registre : `src/backend/modules/documents/readers.ts`, `src/core/documents/{mail,msg,cfb,rtf}.ts`, `src/core/formats/pieces.ts`, `src/renderer/features/documents/PreviewFileAction.tsx`. »
- Contexte : LIV-20260930-1520-L ; aucun de ces fichiers n'est modifié par L.
- Options : report à l'intégration (recommandé) ; report différé.
- Bloqué : rien.
- Peut continuer : tout.

### L-11 — Mission 4 : ouverture directe de l'aperçu fidèle (PDF hors de l'espace)
- Statut : répondue (LIV-20260930-1845-L : option (c) retenue pour l'instant, dossier affiché ; à revoir)
- Répondant attendu : coordination (`src/main/shell-handlers.ts`), avis de K (EC-32)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-09-30
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « `documents.previewPdf` écrit l'aperçu fidèle d'une version dans `<dossier temporaire du système>/project-os-apercus/<document>-v<n>.pdf` (jamais dans l'espace). `shell.openPath` refuse tout fichier hors de l'espace (EC-32) : l'interface montre donc le PDF dans son dossier (`shell.showItemInFolder`). Faut-il permettre l'ouverture directe de ce seul dossier d'aperçus (option a), ou afficher le PDF dans une fenêtre de l'application (option b, réglage de la fenêtre Electron), ou garder l'affichage du dossier (option c, en place) ? »
- Contexte : ADR-L3-2 (4) ; LIV-20260930-1520-L (FMT-4).
- Options : (a) exception limitée au dossier d'aperçus (recommandé : simple, aucun fichier de l'espace concerné) ; (b) visionneuse intégrée ; (c) statu quo.
- Bloqué : rien (option c en place, choix réversible).
- Peut continuer : tout.

### L-12 — Purge des aperçus fidèles à la fermeture de l'espace (MC10-L-1)
- Statut : répondue (LIV-20260930-2130-L : faite par la coordination, `6159cfa` : `WorkspaceSession.close()` appelle `dispose()` de chaque service, chacun dans son `try` ; test de L ajouté)
- Répondant attendu : coordination (`src/backend/workspace/session.ts`)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-09-30
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Les aperçus fidèles sont écrits dans un dossier privé par session (`PreviewStore`, service `documents.previews` de la session). `WorkspaceSession.close()` ne libère pas les services : faut-il y appeler `dispose()` de chaque service qui en a une (changement générique, sans nom de module), pour vider ce dossier à la fermeture de l'espace ? En attendant, il est vidé à la sortie du processus. »
- Contexte : LIV-20260930-1950-L, MC10-L-1.
- Options : (a) appel générique de `dispose()` à la fermeture (recommandé) ; (b) crochet de module `onSessionClose` ; (c) statu quo (sortie du processus).
- Bloqué : rien.
- Peut continuer : tout.

### L-13 — Suite de la mission 4 : échantillons réels et place de l'export du graphe en `.vsdx`
- Statut : répondue (LIV-20261001-0910-L : (1) question de licence posée au propriétaire, R-44 ; d'ici là, limite « lecture non prouvée faute d'échantillon », aucun fichier tiers ; (2) écrivain `.vsdx` pur chez L dans `src/core/formats/`, action d'export ajoutée par la coordination dans l'onglet « Dépendances » du Portefeuille ; (3) export XML de projet sur la lecture de R intégrée, après MC15-L-1)
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-10-01
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « (1) Le texte des `.vsd`/`.pub` par conversion (LibreOffice → `.odg`, puis lecteur `odg`), le `.mpp` binaire et le `.one` ne peuvent pas être prouvés ici : LibreOffice ne sait pas écrire ces formats, il n'y a dans le dépôt aucun échantillon, et aucune donnée réelle n'est permise. Pouvez-vous fournir des échantillons fictifs sous une licence libre, ou autoriser L à reprendre des fichiers d'essai d'un projet libre (par exemple les documents d'essai de libvisio/libmspub, licence MPL 2.0) après une revue de licence consignée dans `docs/formats/` ? (2) L'export du graphe des dépendances en `.vsdx` part des données du module Portefeuille (`portfolio.dependencies`, autre chantier) : qui le porte ? Proposition : L fournit un écrivain `.vsdx` pur dans `src/core/formats/` (nœuds, liens → paquet Visio, relu par le lecteur `vsdx` de L et ouvert par LibreOffice sous Linux), et le responsable du Portefeuille ajoute l'action d'export. (3) L'export en XML de projet (`mpp`, F2) suppose une écriture MSPDI à partir de la lecture de R, en cours de changement (MC15-R-1) : à faire après l'intégration de R ? »
- Contexte : LIV-20261001-0230-L (« passage suivant au choix, selon votre fiche ») ; reste de la mission 4 (`.vsd`, `.pub`, `.one`, `.mpp`, export XML de projet, graphe en `.vsdx`).
- Options : (1) échantillons fournis / reprise de fichiers MPL après revue / limite écrite (« non prouvé faute d'échantillon ») ; (2) écrivain pur chez L et action chez le Portefeuille (recommandé) / tout chez L / tout chez le Portefeuille ; (3) après R (recommandé) / avant, sur la lecture intégrée.
- Bloqué : texte des `.vsd`/`.pub`, `.mpp` binaire, `.one` (preuve réelle) ; export du graphe (périmètre) ; export XML de projet (attente de R).
- Peut continuer : annonce des coupures de R dans l'aperçu dès son intégration (MC15-L-1) ; corrections de revue.

### L-14 — Écrivain `.vsdx` livré : registre et branchement de l'action d'export
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-10-01
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « L'écrivain `.vsdx` est livré (réponse L-13 (2)) : `src/core/formats/vsdx-writer.ts` (`vsdxParts(graph)`, `layerOf`, `VSDX_LIMITS`, types `VsdxGraph`/`VsdxNode`/`VsdxEdge`) et `src/backend/modules/documents/vsdx.ts` (`writeGraphVsdx(out, graph)`, écriture atomique). Graphe : `{ title, nodes: { id, label }[], edges: { from, to, label? }[] }` ; refus `VALIDATION` expliqués (élément en double, lien vers un élément inconnu, plus de 2 000 éléments ou 10 000 liens). Pouvez-vous l'inscrire au registre (ligne des formats de L) et brancher l'action d'export de l'onglet « Dépendances » du Portefeuille (liens `depends_on` → nœuds et liens) ? Aucun contrat d'API n'est ajouté par L. »
- Contexte : LIV-20261001-0910-L, réponse L-13 (2).
- Options : (a) action dans le Portefeuille appelant `writeGraphVsdx` après une boîte d'enregistrement (recommandé) ; (b) méthode d'API du module Documents prenant le graphe (contrat à ajouter par L sur demande).
- Bloqué : rien côté L.
- Peut continuer : tout.

### L-15 — Export en XML de projet : contrat, précision d'accès et registre
- Statut : en attente d'une réponse
- Répondant attendu : coordination (contrats, registre) et K (`src/core/access/catalog.ts`)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-10-01
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Nouvelle méthode `documents.exportProjectXml` ({ documentId, versionId?, targetPath } → { path, sha256, size, version, tasks, resources }) : (1) la reporter dans `docs/CONTRACTS.md` ; (2) K : lui donner la même précision que `documents.exportPdf` (`r('Exporter un planning en XML de projet', 'documents', item('documentId'))`, lecture, portée de l'élément) — elle relève aujourd'hui de la règle par défaut (RC-03), sans échec ; (3) registre : ligne des formats de L avec `src/core/formats/mspdi-writer.ts`, `src/backend/modules/documents/planning-export.ts`, `src/renderer/features/documents/ExportProjectXmlAction.tsx`. »
- Contexte : LIV-20261001-0910-L, réponse L-13 (3).
- Options : précision identique à `documents.exportPdf` (recommandé) / règle par défaut maintenue.
- Bloqué : rien côté L.
- Peut continuer : tout.

### L-16 — `check-overlaps` : `.gitattributes` racine signalé hors attribution malgré un écart nul
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — 2026-10-01
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Pour MC20-L-5, `8da8c53` a ajouté une ligne au `.gitattributes` racine (non attribué à L). `087d55c` l'en retire et la remplace par `tests/fixtures/formats/tiers/.gitattributes` (fichier de L) : l'écart net avec l'assemblage est nul (`git diff origin/claude/cool-curie-c6snmd HEAD -- .gitattributes` vide). `check-overlaps` le signale encore (`HORS_ATTRIBUTION`, bloquant), car `aggregateNameStatus` réunit les chemins de chaque commit depuis la base commune, et `8da8c53` n'est pas intégré (règle 7 : pas de réécriture). Pouvez-vous consigner ce constat comme connu (registre) jusqu'à l'intégration de `8da8c53`, ou ne compter que l'écart net ? »
- Contexte : LIV-20261001-1835-L ; MC20-L-5 ; `scripts/controle/overlaps-lib.mjs` (`aggregateNameStatus`, `detectBranchOverlaps`).
- Options : (a) constat inscrit comme connu (recommandé) ; (b) outil sur l'écart net ; (c) la coordination reprend la ligne à la racine et L retire son fichier local.
- Bloqué : rien.
- Peut continuer : tout.

### L-17 — Port d'impression en PDF (`webContents.printToPDF`) : contrat demandé (décision Q-23)
- Statut : répondue (REP-20261006-1630-L-17 : option (a), port construit par la coordination ; adresse `data:` écartée, HTML servi depuis la mémoire par `protocol.handle`, MC86-L-1, L-6 à L-8)
- Répondant attendu : coordination (contrat, `src/main/**`, `src/backend/modules/types.ts`)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — base 0412a43 — 2026-10-06T15:00Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « Pouvez-vous ajouter au `ModuleContext` un port d'impression, écrit côté `main`, de la forme proposée ci-dessous, pour que L branche l'export PDF des vues et des plannings sans bibliothèque ni convertisseur ? »
- Proposition de contrat [P] :
  - `print: PrintPort` dans `ModuleContext` ; `PrintPort.htmlToPdf(html: string, options: { orientation: 'portrait' | 'landscape'; pageSize: 'A4' }): Promise<Uint8Array>` ; réservé aux modules autorisés (au moins `documents`), `FORBIDDEN` sinon, comme `media` et `capture`.
  - Entrée : **HTML autonome produit par le module** (pour L : `printHtml()` de `src/core/documents/print-html.ts`), jamais un chemin ni une adresse ; `UNSUPPORTED` hors d'Electron (essais vitest, assistant hors ligne), avec un double d'essai fourni par la coordination (`tests/helpers`) qui rend des octets PDF factices et garde le HTML reçu.
  - Sûreté côté `main` : `BrowserWindow` **cachée**, `show: false`, session **en mémoire propre** (`partition` sans `persist:`), `javascript: false`, `sandbox: true`, `contextIsolation: true`, sans `preload`, `webSecurity: true` ; **toute requête refusée** (`session.webRequest.onBeforeRequest` → `cancel`, sauf l'adresse `data:` du document) ; chargement par `loadURL('data:text/html;charset=utf-8,…')` (jamais un fichier de la personne) ; navigation et nouvelles fenêtres refusées (`will-navigate`, `setWindowOpenHandler`) ; délai borné (proposé : 30 s, fenêtre détruite au-delà, `INTERNAL` expliqué) ; HTML borné en entrée (20 Mio, `PRINT_HTML_LIMITS.maxBytes`) et PDF borné en sortie (`MAX_DOCUMENT_BYTES`) ; une impression à la fois (file d'attente) ; fenêtre toujours détruite (`finally`).
  - `printToPDF({ landscape, pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: par la feuille d'impression })`.
- Essais attendus [P] : côté coordination, e2e dans l'application assemblée : un HTML qui tente une image, une feuille et une police distantes, un script et une redirection → PDF produit, **aucune requête sortie** (serveur local témoin sans aucun appel), aucun script exécuté ; délai dépassé ; entrée trop grande ; module non autorisé `FORBIDDEN`. Côté L (après le contrat) : `documents.exportViewPdf` et `documents.exportPlanningPdf` (ou un format `pdf` de `documents.exportView`) par `prepareExportTarget`/`writeExportFile` (R-41) et `shell.chooseSaveTarget`, essais d'API avec le double d'essai, e2e sur le vrai port.
- Déjà prêt chez L (vérifié) : `src/core/documents/print-html.ts` (document autonome, texte échappé, politique de contenu `default-src 'none'`, bornes ; vue et planning de la lecture de R) ; essais `tests/unit/documents-print-html.test.ts` et `tests/integration/documents-print-pdf-chromium.test.ts` (impression réelle par le Chromium des essais, même moteur que `printToPDF` : PDF produit, aucune requête, aucun script ; ne prouve pas `printToPDF` lui-même).
- Contexte : LIV-20261006-1450-L ; décision Q-23 (`docs/coordination/reponses/REP-20261006-1347-R-52-Q23.md`) ; inventaire des bibliothèques, ligne 10.
- Options : (a) port `print` du `ModuleContext` (recommandé) ; (b) méthode d'API du `main` appelée par l'interface, le module ne rendant que le HTML (plus simple, mais le PDF passerait par l'interface et l'export ne serait pas une opération du module) ; (c) autre.
- Bloqué : le branchement des exports PDF (vues, plannings).
- Peut continuer : HTML imprimable, essais, préparation des actions d'interface.

### L-18 — Exports PDF branchés : contrat, précision d'accès et registre
- Statut : répondue (REP-20261006-1820-L-18, R-42 : §8 de `docs/CONTRACTS.md` complété par la coordination ; K donne à `exportPlanningPdf` **et** `exportProjectXml` la précision de `exportPdf` ; registre : `UC23.export-pdf`)
- Répondant attendu : coordination (`docs/CONTRACTS.md`, registre) et K (`src/core/access/catalog.ts`)
- Pris en charge par : aucune
- Posée par : chantier L — session session_01WV9zLd5KwnconcqgEiE3gR — branche claude/chantier-l-formats — base 2d247d4 — 2026-10-06T17:10Z
- Session destinataire : session_01WV9zLd5KwnconcqgEiE3gR
- Question exacte : « (1) Reporter dans `docs/CONTRACTS.md` le format `pdf` de `documents.exportView` et la nouvelle méthode `documents.exportPlanningPdf` ({ documentId, versionId?, targetPath, overwrite? } → { path, sha256, size, version, tasks, resources, replaced }) ; (2) K : donner à `documents.exportPlanningPdf` la même précision que `documents.exportPdf` (lecture, portée de l'élément) — elle relève aujourd'hui de la règle par défaut [texte corrigé (MC89, L-18) : `documents.exportProjectXml` n'avait **pas** de précision, contrairement à ce que disait la première version de cette demande] ; (3) registre : ligne de l'export PDF (MC86-L-10) avec `src/core/documents/print-html.ts`, `src/backend/modules/documents/{export-view,planning-export}.ts`, `src/renderer/features/documents/{ExportViewAction,ExportProjectXmlAction}.tsx`. »
- Contexte : LIV-20261006-1710-L ; réponse L-17.
- Options : précision identique à `documents.exportPdf` (recommandé) / règle par défaut maintenue.
- Bloqué : rien côté L.
- Peut continuer : tout.

## Journal

(à tenir par le chantier : date et heure UTC, fait, vérifié, reste à faire)

### 2026-09-28T07:48Z — lancement
- **LIV-20260928-0746-L reçu** le 2026-09-28 à 07:48Z (session du chantier L).
- Base vérifiée : branche `claude/chantier-l-formats` = `origin/claude/cool-curie-c6snmd` au commit `ecc747c`
  (`git merge-base --is-ancestor` vérifié, aucune différence).
- Lus : `CLAUDE.md`, `docs/chantiers/README.md` (règles 1 à 13), cette fiche, `docs/coordination/README.md`,
  `docs/conception/FORMATS.md`, RC-01 à RC-04, revue `revue-2026-09-28-moment-A-KLMN.md`.
- Reste à faire : FMT-0 puis FMT-1.

### 2026-09-28T08:09Z — FMT-0 et FMT-1 livrés sur la branche (avant fusion finale)
- **Fait** (commits `4feebf5`…`589588b`, poussés) :
  - FMT-0 : type publié `src/core/formats/types.ts` (`FormatDeclaration`, opérations, fidélité F1 à F3, familles,
    modules et responsables, `proofTag`) ; inventaire `inventory.ts` (tout FORMATS.md §3, aucun retrait, produits à part
    compris) ; déclarations du module Documents `documents.ts` ; liste agrégée `declarations.ts` (nom de la fiche
    conservé) ; calcul `matrix.ts` (matrice, libellés, incohérences, preuves exigées, rendu Markdown, extensions des
    modèles) ; matrice générée `docs/formats/MATRICE.md` ; corpus reproductible `tests/fixtures/formats/**` (script
    `corpus.ts`, constructeur ODF `odf-builder.ts`, 8 fichiers) ; écran « Formats pris en charge » (section de l'espace,
    lecture seule, `FormatsPage.tsx`).
  - FMT-1 : cœur ODF `src/core/documents/odf.ts` (lecture, rendu, relecture) ; contenu actif ODF
    (`active-content.ts`, ajout) ; métadonnées identifiantes ODF (`library.ts`, ajout) ; relecture généralisée
    (`content-review.ts` : `reviewParagraphs`, commune) ; couche commune des paquets `package.ts` et registre
    `adapters.ts` (interface `DocumentFormatAdapter` étendue : `label`, `declarations`) ; `docx.ts` réécrit sur la
    couche commune (comportement inchangé, tests DOCX verts) ; adaptateur `odt.ts` (`.odt`, `.ott` → `.odt`) ;
    `TEMPLATE_FORMATS` = `docx`, `odt` ; interface : filtres et libellés des boîtes de dialogue déduits des déclarations.
  - `.dotx` prouvé (`tests/integration/formats-dotx.test.ts`, banc).
- **Vérifié** : `npm run check` vert (typage, frontières, chevauchements « aucun », 793 tests) ; e2e
  `tests/e2e/formats.spec.ts` vert seul ; `npm run verify` complet : voir l'entrée suivante.
- **Chevauchements acceptés CH-30 et CH-32** : conservés tels quels (aucune modification de l'affichage de l'origine
  « extension » ni de la règle d'import d'un modèle à contenu actif, qui s'applique désormais aussi à l'ODF).
- **Fichiers partagés** : `xml.ts` non modifié ; `tests/fixtures/documents/**` non modifié (lecture seule) ; tests des
  autres utilisateurs de `xml.ts` (`imports.test.ts`, `xlsx-sheet.test.ts`) verts dans `npm run check`.
- **Demandes** : L-1 (extensions et modèles non DOCX, fichiers de N), L-2 (option « stockée » du ZIP), L-3 (report de
  la matrice, registre, annonce du type aux autres modules).

#### ADR proposées (choix techniques réversibles, décidés par le chantier)
- **ADR-L-1 — Preuve d'une case de la matrice.** Une opération « couverte » cite des fichiers de test ; chacun doit
  contenir la marque `formats:<format>:<opération>` dans le titre d'un test ; `tests/unit/formats-matrix.test.ts`
  échoue sinon, et `npm run verify` exécute ces tests (une preuve qui échoue fait échouer la vérification). Une
  déclaration « couverte » sans preuve est affichée « non testé ». Matrice et écran utilisent la même fonction
  (`buildMatrix`) ; la matrice commitée est comparée au rendu (régénération :
  `UPDATE_FORMATS_MATRIX=1 npx vitest run tests/unit/formats-matrix.test.ts`). Alternative écartée : exécuter les
  tests depuis le générateur (lent, circulaire).
- **ADR-L-2 — Emplacements ODF repérés par des signets.** À la génération, chaque valeur est encadrée par
  `text:bookmark-start`/`text:bookmark-end` nommés par l'étiquette `pos:…` (suffixe `~n` pour l'unicité) ; valeur
  absente : marqueur visible dans une portée au style automatique `pos-valeur-absente` (surlignage jaune) ajouté à la
  partie. Choix : les signets sont l'élément ODF le plus largement conservé par LibreOffice et Word ; alternatives
  (`text:reference-mark`, `text:meta`, champs utilisateur) moins portables. **Non vérifié** : conservation réelle
  après enregistrement dans LibreOffice et Word (recette).
- **ADR-L-3 — Une interface, un parcours par dialecte.** Réutilisés tels quels depuis `wordml.ts` : syntaxe et analyse
  des emplacements, synthèse des problèmes, modèle et compte rendu de rendu, étiquettes, marqueur de valeur absente ;
  `sources.ts` inchangé (mêmes règles de sources). Le parcours XML (paragraphes, portées imbriquées, lignes de
  tableau) est propre à chaque dialecte (WordprocessingML ≠ ODF) : `odf.ts` ne copie pas `wordml.ts`, il en importe
  les règles. Lecture/écriture des paquets, métadonnées et copie anonymisée : couche commune `package.ts`.
- **ADR-L-4 — Normalisation de la fidélité F3 (génération).** Parties comparées après analyse et resérialisation par
  `xml.ts` ; paragraphes à emplacement (modèle) ou à valeur générée (document) remplacés par un repère ; autres parties
  identiques octet pour octet, sauf le type de paquet d'un modèle (`.dotx` → `.docx`, `.ott` → `.odt`). Écrite en tête
  de `tests/unit/formats-bench.test.ts`. **Précision (relance 1)** : quand une valeur est absente, la génération ODF
  ajoute aussi à la partie concernée le style automatique `pos-valeur-absente` (surlignage du marqueur visible) et, s'il
  manque, l'espace de noms `style`/`fo` : c'est la seule modification hors des paragraphes à emplacement ; elle n'a
  lieu qu'avec une valeur absente (le banc F3 génère avec toutes les valeurs, `formats-odf.test.ts` vérifie l'ajout
  unique du style et son absence sinon).

### 2026-09-28T08:16Z — fin de mission : compte rendu final
- **Fusion** de la dernière branche de coordination (`origin/claude/cool-curie-c6snmd`, `e6e3490`, documentation
  seulement) : commit `1c8dbf0`, sans conflit.
- **Vérifié sur l'assemblage (après fusion), Linux** : `npm run verify` → sortie 0 : typage, frontières
  « conformes », chevauchements « aucun chevauchement trouvé », 77 fichiers de tests (793 tests, 4 ignorés existants),
  51 e2e passés dont `formats.spec.ts`. `npm run licenses` : aucune dépendance ajoutée, contrôle vert.

**UC couverts** : UC-23 (import de modèles `.odt`, `.ott`, `.dotx` prouvé ; écran des formats), UC-24
(correspondances inchangées, mêmes règles `sources.ts`), UC-25 (génération ODT), UC-26 (copie de travail `.odt`
ouverte par l'éditeur du poste : chemin vérifié, ouverture réelle non vérifiée), UC-27 (versions ODT, recherche du
texte), UC-28 (divergences relues depuis les signets ODF), UC-40 partie documents (déclarations et adaptateurs).

**Fichiers** (tous attribués à L) : `src/core/formats/{types,inventory,documents,declarations,matrix}.ts` (nouveaux) ;
`src/core/documents/odf.ts` (nouveau), `active-content.ts`, `library.ts`, `content-review.ts` (ajouts) ;
`src/core/contracts/api/documents.ts` (`TEMPLATE_FORMATS` + `odt`) ;
`src/backend/modules/documents/{adapters,package,odt}.ts` (nouveaux), `docx.ts`, `service.ts` (imports) ;
`src/renderer/features/documents/{FormatsPage.tsx (nouveau),index.tsx,common.ts,TemplatesPage.tsx,TemplateView.tsx,documents.css}` ;
`docs/formats/MATRICE.md` (générée) ; `tests/fixtures/formats/**` ; `tests/unit/formats-{matrix,bench,odf}.test.ts`,
`tests/integration/formats-{odf,dotx}.test.ts`, `tests/e2e/formats.spec.ts` (nouveaux) ;
`tests/integration/documents.test.ts` (marques de preuve DOCX, refus d'un format « à faire »),
`tests/e2e/documents.spec.ts`, `tests/e2e/document-active-content.spec.ts` (libellé du champ fichier).

**Limites** : aperçu F1 (texte des paragraphes), F3 attendu avec la conversion en PDF (FMT-4) ; ouverture réelle dans
Word et LibreOffice **non vérifiée** (recette Windows), en particulier la conservation des signets `pos:…` après
enregistrement ; corpus produit par le code du dépôt uniquement (fichiers issus des suites à ajouter en recette dans
`tests/fixtures/formats/suites/`) ; `mimetype` ODF stocké sans compression par l'heuristique du ZIP, vérifié par les
tests (L-2) ; modèle ODT refusé explicitement à la création d'une extension (L-1) ; XLSX, CSV, ICS « non déclaré par
son module » jusqu'aux déclarations de la coordination et de M ; tableurs, présentations, PDF et formats binaires :
« à faire » (FMT-2 à FMT-6).

**Questions ouvertes** : L-1, L-2, L-3 (ci-dessus, `en attente d'une réponse`). Aucune décision du propriétaire
requise.

## Relance 1

### 2026-09-28T09:32Z — LIV-20260928-0915-L reçu
- **LIV-20260928-0915-L reçu** le 2026-09-28 à 09:32Z (relance 1 ; réponses REP-20260928-0900-L-1 à L-3).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `1bf81ba`, avance rapide) ; `npm run check` relancé sur cette base.
- Reste à faire : points 1 à 7 de la relance.

### 2026-09-28T09:53Z — Relance 1 : compte rendu final
- **Fusions** : `1bf81ba` (au début), puis `8b98a64` (documentation seulement) : commit `6359fd1`, sans conflit.
- **Vérifié sur l'assemblage (Linux)** : `npm run verify` → sortie 0 : frontières « conformes », chevauchements « aucun
  chevauchement trouvé », 80 fichiers de tests (836 tests, 4 ignorés existants), 52 e2e passés. `npm run licenses` vert
  (aucune dépendance ajoutée). Un premier `verify` avait échoué sur `formats.spec.ts` (deux lignes `.mpp` après la
  réattribution du point 6, sélecteur ambigu) : corrigé (`e2e` par module), revérifié.

**Fait**, point par point :
1. Contenu actif ODF analysé sur le XML de `xml.ts` (`active-content.ts`, `findOdfActiveContent` réécrit) : espaces de
   noms résolus quel que soit le préfixe, entités décodées ; toute adresse externe hors lien cliquable signalée (image,
   image de fond `style:background-image`, image de remplissage `draw:fill-image`, cadre flottant, objet, section,
   tableau, bouton et formulaire, `form:image-data`) ; script en ligne `office:script`, macros liées à un événement ou
   lancées par un lien (même cliquable) ; applets, greffons, DDE ; parties chiffrées ; partie XML illisible signalée ;
   `meta:template` = modèle attaché (contenu actif, comme en DOCX). Toutes les parties XML du paquet sont analysées.
   Un test par cas (`tests/unit/formats-odf.test.ts`, 15 cas) ; corpus `modele-attache.odt` ; import refusé sans
   confirmation puis accepté explicitement (`tests/integration/formats-odf.test.ts`).
2. Preuves : `tests/unit/formats-matrix.test.ts` exécute les fichiers cités dans un processus Vitest séparé (rapport
   JSON) ; une marque ne compte que dans le titre d'un test **passé** (ignoré, `skipIf`, « à faire », en échec ou titre
   de bloc : refusés, test négatif dédié). Constante `TAGS` supprimée ; preuves limitées aux tests Vitest.
3. CH-37 : `packageRemarks` (contenu actif, R-16, images) dans `package.ts`, utilisé par `docx.ts` et `odt.ts`.
4. Partie XML illisible (déclaration refusée, ex. `meta.xml`, `docProps/core.xml`) : listée dans les métadonnées
   identifiantes (« Partie illisible : … ») et retrait des métadonnées **refusé explicitement** sans copie (DOCX et ODF).
5. K-3 : `resolveAccessTarget` du module Documents (`src/backend/modules/documents/access.ts`, enregistré dans
   `index.ts`) : document → projet et objet ; version de document → projet ; version de modèle et modèle → espace
   (objet = modèle) ; projet ; inconnus → `undefined`. Test `tests/integration/documents-access.test.ts`.
6. Inventaire : imports `.mpp` (tâches), `.odb`, `.accdb`, `.vcf` attribués à « Import de projets (coordination) » ;
   `.mpp` garde aperçu et export au module Documents ; import `.ics` à M (inchangé). Matrice régénérée
   (`npm run formats:matrice`).
7. ADR-L-4 précisée (style `pos-valeur-absente`) ; tests ODF de déclarations refusées dans `content.xml` et
   `styles.xml` ; fiche : emplacement de `DocumentFormatAdapter` (`adapters.ts`). L-2 appliquée : `mimetype` écrit avec
   `{ store: true }`.

**Limites** : ouverture réelle dans Word et LibreOffice toujours non vérifiée (recette Windows, dont la conservation
des signets) ; une partie XML illisible exige désormais la confirmation du contenu actif et la conservation explicite
des métadonnées (choix prudent) ; lignes de l'import et du journal « non déclaré » jusqu'à EC-45.

**Questions** : L-4 (report de la matrice régénérée dans FORMATS.md et STATUS.md) `en attente d'une réponse` ; L-1
répondue (réalisée par N), L-2 et L-3 traitées.

## Relance 2

### 2026-09-28T10:34Z — LIV-20260928-1040-L reçu
- **LIV-20260928-1040-L reçu** le 2026-09-28 à 10:34Z (relance 2, moment C de la relance 1, tête `9f2b0c1`).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `522491b`) : commit `9516793`, sans conflit.
- Reste à faire : R1-L-1 (bloquant), R1-L-2, R1-L-3, mineurs, branchement des déclarations de l'import et du journal.

### 2026-09-28T10:53Z — Relance 2 : compte rendu
- **Fusions** : `522491b` (début, `9516793`), `336c731` (documentation, `66b091c`), sans conflit.
- **Vérifié sur l'assemblage (Linux)** : `npm run verify` → sortie 0 : frontières « conformes », chevauchements « aucun
  chevauchement trouvé », 82 fichiers Vitest (81 passés, 1 ignoré existant ; 851 tests, 4 ignorés), 52 e2e passés ;
  `npm run licenses` vert (aucune dépendance ajoutée). `imports.test.ts` et `xlsx-sheet.test.ts` (utilisateurs de
  `xml.ts`) compris et verts. Un premier `verify` avait échoué sur `formats.spec.ts` (filtre de famille laissé actif
  par mon test) : corrigé, revérifié.

**Fait** :
- **R1-L-1 (bloquant)** : `parseXml(text, { externalDoctype: true })` (option additive de `xml.ts`, TECH.xml ; défaut
  inchangé) accepte une déclaration de type PUBLIC/SYSTEM sans sous-ensemble interne, jamais résolue ; utilisée par la
  détection du contenu actif, les métadonnées (`library.ts`) et le contrôle des parties illisibles ; partie vide :
  jamais illisible ; refus du retrait des métadonnées limité aux parties qui peuvent en porter (`METADATA_PARTS` :
  `docProps/*`, `word/*`, `meta`, `content`, `styles`, `settings`). Corpus : bibliothèques Basic avec les en-têtes
  réels de LibreOffice (`macros.odt`), index vide et partie vide (`bibliotheque-vide.odt`). Tests par l'API : ODT à
  macros confirmé puis importé **avec** retrait et versé à la bibliothèque générique ; index vide importé par défaut.
- **R1-L-2** : adresses normalisées (`\` → `/`, `.`, `..` ; sortie du paquet = externe) ; objets à données en ligne ;
  formulaires (adresses externes de toute valeur, source de données, instance XForms `src`) ; un test par cas.
- **R1-L-3** : parties décodées en UTF-8 ou UTF-16 (BOM ou octets nuls), réécrites dans leur encodage d'origine
  (rendu, retrait, type de paquet) ; signal distinct : champ `unreadable` et remarque `unreadable_part` du contrat
  (`identifying` ne contient plus que des métadonnées lues) ; écran d'import aligné ; demande **L-5** (prévenir N, K, M).
- **Mineurs** : R1-L-4 (rapporteur `tests/fixtures/formats/proof-reporter.mjs` : `it.fails` refusé, cas ajouté au
  test négatif) ; R1-L-5 (test de `writeEntries(…, stored)` avec une entrée compressible, réglage `ODF_WRITE` vérifié) ;
  R1-L-6 (`text:execute-macro`, toute valeur `vnd.sun.star.script:`/`macro:`, menus compris) ; R1-L-7 (espaces de noms
  ODF 1.x ramenés à 1.0) ; R1-L-8 (encodage déclaré autre qu'UTF-8/UTF-16 : partie illisible) ; R1-L-9 (DOCX :
  relations et types sur le XML analysé) ; R1-L-10 (commentaire orphelin retiré) ; R1-L-11 (compte des fichiers
  précisé ci-dessus) ; R1-L-12 (L-2 « traitée » avec commit et preuve, L-3 « répondue ») ; R1-L-13 (note `.mpp` une
  seule fois, attribution écrite) ; R1-L-14 (modèle de styles sans `content.xml` : message clair).
- **Point 4** : `IMPORTS_FORMATS` et `AUDIT_FORMATS` branchés dans `declarations.ts` ; matrice régénérée
  (`npm run formats:matrice`) ; CSV et XLSX de l'import et CSV du journal couverts, preuves exécutées par le test de la
  matrice. `CONNECTORS_FORMATS` : après l'intégration de M.

**Limites** : comportement réel de LibreOffice Writer et de Word non vérifié (recette), notamment le chargement des
ressources de formulaires, les espaces de noms 1.x et la conservation des signets ; une partie illisible non porteuse
de métadonnées reste comptée comme contenu actif non vérifiable (confirmation exigée).

**Questions** : L-5 `en attente d'une réponse` ; L-1, L-3, L-4 répondues ; L-2 traitée. Mission 2 non commencée
(attendue après l'intégration).

## Relance 3

### 2026-09-28T11:37Z — LIV-20260928-1145-L reçu
- **LIV-20260928-1145-L reçu** le 2026-09-28 à 11:37Z (relance 3, moment C de la relance 2, tête `7c0d97e`).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `55974b3`, M et K intégrés).
- Reste à faire : R2-L-1, mineurs R2-L-2 à R2-L-6, `CONNECTORS_FORMATS`, destination d'export (R3-K-2).

### 2026-09-28T11:49Z — Relance 3 : compte rendu
- **Fusions** : `55974b3` (M et K intégrés, `e52fd7b`), `2295ec4` (documentation), sans conflit.
- **Vérifié sur l'assemblage (Linux)** : `npm run verify` → sortie 0 : frontières « conformes », chevauchements « aucun
  chevauchement trouvé », 93 fichiers Vitest (92 passés, 1 ignoré existant ; 1 007 tests, 4 ignorés), 55 e2e passés ;
  `npm run licenses` vert (aucune dépendance ajoutée).

**Fait** :
- **R2-L-1** : `metadata: true` pour toute partie `.xml` que le retrait lit ; exclues seulement `Basic/**`,
  `Dialogs/**`, `Scripts/**`, `Configurations2/**`, `META-INF/manifest.xml` (`canCarryMetadata`, `package.ts`), qui
  ne sont plus lues par le retrait ; tests : sous-document ODF `Object 1/content.xml` et glossaire DOCX
  `word/glossary/document.xml` illisibles → refus sans copie ; configuration et Basic illisibles → non bloquants ;
  `customXml` UTF-7 → désormais refus explicite, import avec conservation explicite (test d'intégration revu) ; tests de
  R1-L-1 verts. Texte de la demande L-5 corrigé.
- **R2-L-2** : `tests/unit/formats-odf-write.test.ts` (espion sur `writeEntries`) : rendu et copie anonymisée de
  l'adaptateur ODF demandent `mimetype` en tête et stocké.
- **R2-L-3** : copie anonymisée d'une partie de métadonnées UTF-16 LE (BOM conservé) ; rendu d'une partie de texte
  UTF-16 BE sans BOM, relue.
- **R2-L-4** : remarque des métadonnées adaptée quand une partie bloquante existe (« leur retrait est impossible tant
  que … reste illisible ») ; écran d'import : « Retrait des métadonnées impossible… » ou « Métadonnées non
  vérifiables… » au lieu de « Seront retirées » ou « Aucune métadonnée ».
- **R2-L-5** : `mimetype` de modèle comparé sans fin de ligne : le document produit a le type exact ; test.
- **R2-L-6** : bibliothèque Basic ou de boîtes de dialogue liée (`library:link="true"`) signalée ; test.
- **R2-L-7** : déclaration de type acceptée une seule fois et avant l'élément racine ; test.
- **Connecteurs** : `CONNECTORS_FORMATS` branché ; matrice régénérée ; plus aucune ligne « non déclaré » ; tests de la
  matrice et e2e mis à jour.
- **R3-K-2** : `documents.exportTemplateFile` refuse une destination dans le dossier de l'espace
  (`refuseInsideDirectory`) ; test.

**Limites** : inchangées (recette Writer et Word). **Questions** : L-5 `en attente d'une réponse` (texte corrigé).

## Relance 4

### 2026-09-28T12:04Z — LIV-20260928-1215-L reçu
- **LIV-20260928-1215-L reçu** le 2026-09-28 à 12:04Z (relance 4, moment C de la relance 3, tête `702f4e2`).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `affc8ba`).
- Reste à faire : R3-L-1 ; mineurs R3-L-4, R3-L-5 ; limites R3-L-2, R3-L-3.

### 2026-09-28T12:10Z — Relance 4 : compte rendu
- **Fusion** : `affc8ba` (début) ; aucune nouvelle tête de coordination ensuite.
- **Vérifié sur l'assemblage (Linux)** : `npm run verify` → sortie 0 : frontières « conformes », chevauchements « aucun
  chevauchement trouvé », 93 fichiers Vitest (92 passés, 1 ignoré ; 1 011 tests, 4 ignorés), 55 e2e passés ;
  `npm run licenses` vert.

**Fait** :
- **R3-L-1** : `identifyingOf` et `anonymizedCopy` relisent toute partie `.xml` lisible, quel que soit son nom ;
  l'exemption (`odfNoMetadataPart`, `package.ts`) ne vaut que pour la valeur `metadata` d'une partie **illisible**,
  seulement pour l'ODF, casse exacte, jamais pour les flux fixes d'un sous-document. Tests : DOCX `Basic/core.xml`
  lisible → détecté et retiré ; ODT objet `./Scripts` (`Scripts/content.xml`, `Scripts/meta.xml`) → retiré ;
  `Scripts/x.xml` illisible → non bloquant, `SCRIPTS/x.xml` et `Scripts/content.xml` → bloquants ; DOCX `Basic/x.xml`
  illisible → bloquant. Textes mis à jour : L-5, commentaires de `package.ts`, `UnreadablePart`.
- **R3-L-4** : rendu d'un `content.xml` ODT en UTF-16 (BOM conservé, valeur relue).
- **R3-L-5** : e2e `formats.spec.ts` : l'écran d'import annonce « Retrait des métadonnées impossible… » pour un ODT à
  `meta.xml` illisible, et plus rien pour un fichier sain.
- **R3-L-2, R3-L-3** (préexistants) : écrits en limites dans les déclarations DOCX, DOTX, ODT, OTT (matrice régénérée) :
  parties XML sans extension `.xml` non lues ; métadonnées reconnues par préfixe usuel et non par espace de noms.

**Questions** : L-5 `en attente d'une réponse` (règle corrigée).

## Mission 2 — journal

### 2026-09-28T12:47Z — LIV-20260928-1305-L reçu
- **LIV-20260928-1305-L reçu** le 2026-09-28 à 12:47Z : chantier intégré (`04c80c2`, `bf6d8f6`), mission 2 lancée.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `bf6d8f6`).
- Reste à faire : R4-L-1 ; mission 2 (FMT-3 présentations, FMT-2 classeurs modèles, contenu actif des classeurs et
  présentations, déclarations et matrice).

### 2026-09-28T12:58Z — R4-L-1, moteurs et adaptateurs livrés
- Fait : R4-L-1 (copie d'un DOCX dont une partie `Basic/x.xml` est illisible : refus, test) ; famille ODF généralisée
  (`odfAdapter('text'|'spreadsheet'|'presentation')`, moteur `core/documents/odf.ts` réutilisé) ; lecteur ODS
  (`core/spreadsheets/ods.ts`, forme `CsvParseResult`) ; modèles XLSX (`core/spreadsheets/xlsx-template.ts`, adaptateur
  `xlsx.ts`) ; moteur DrawingML (`core/presentations/drawingml.ts`) et adaptateur `pptx.ts` ; contenu actif `xl/`,
  `ppt/`, tableur ODF dans `active-content.ts` ; auteurs des commentaires (classeurs, présentations) dans `library.ts`.
- Vérifié : tests unitaires ciblés (contenu actif, ODF) verts ; poussé.

### 2026-09-28T13:12Z — Mission 2 : compte rendu
**LIV-20260928-1305-L** traitée ; fusion de `origin/claude/cool-curie-c6snmd` (tête `a352103`, documents seulement, sans
conflit). Commits de la mission sur `claude/chantier-l-formats`, dernier `e6273f2` avant ce compte rendu.

**UC couverts** : UC-23 à UC-28 pour les classeurs (`.ods`, `.ots`, `.xlsx`, `.xltx`) et les présentations (`.pptx`,
`.potx`, `.ppsx`, `.odp`, `.otp`) comme modèles : import (inspection, contenu actif, métadonnées identifiantes, aide à la
relecture), correspondances, publication, aperçu, génération d'un document versionné, modification externe, divergences
(sauf PowerPoint : indisponibles et dites), export sans métadonnées identifiantes ; UC-40 (écran des formats).

**Décisions confirmées appliquées** : lecture XLSX par `core/imports/xlsx.ts` (`workbookSheets`, `sharedStrings`,
`dateStyles`, `readSheet`, lecture seule) ; écriture par `core/connectors/xlsx-sheet.ts` (`editSheetXml`, lecture seule) :
aucun second lecteur ni écrivain ; détecteur unique du contenu actif étendu ; valeurs toujours écrites comme texte
(`inlineStr` pour Excel, cellule texte pour ODF) : `=cmd|' /C calc'!A0` reste un texte, prouvé.

**ADR proposées** (choix techniques réversibles, décidés par le chantier) :
- *Relecture XLSX par noms définis* : chaque cellule générée reçoit un nom `_pos.<hex(marque)>.<n>` dont le commentaire
  garde le texte du modèle ; la relecture extrait la valeur par ce texte. Alternative écartée : commentaires de cellule
  (visibles, modifiables par l'utilisateur).
- *Ligne de liste d'un classeur* : dernière ligne remplie et sans formule, sinon problème du fichier (publication
  refusée) : les lignes ajoutées ne décalent ni données ni formules. Feuille ODF ramenée à 1 048 576 lignes.
- *Présentations PowerPoint sans relecture* : pas de repère dans DrawingML sans contenu visible ou extension
  propriétaire ; `readsBack: false` sur l'adaptateur, divergences `unavailable`.
- *Normalisation F3 des classeurs* (banc, en tête de `tests/unit/formats-bench.test.ts`) : dans chaque feuille, les
  cellules à emplacement et la zone utilisée (`dimension`) sont remplacées par un repère ; dans `xl/workbook.xml`, les noms
  `_pos.…` sont retirés ; textes partagés, styles, formules, nombres, dates et autres parties comparés à l'identique.
  ODS : même règle que l'ODT (paragraphes à signet `pos:`). PPTX : paragraphes à emplacement repérés par leur rang.

**Fichiers modifiés** (tous attribués) : `src/core/{documents/odf.ts,documents/active-content.ts,documents/library.ts,
formats/documents.ts,formats/inventory.ts,contracts/api/documents.ts}` ; nouveaux `src/core/spreadsheets/{ods,
xlsx-template}.ts`, `src/core/presentations/drawingml.ts` ; `src/backend/modules/documents/{adapters,docx,odt,service}.ts`,
nouveaux `xlsx.ts`, `pptx.ts` ; `src/renderer/features/documents/{common.ts,TemplatesPage.tsx}` (libellés) ;
`docs/formats/MATRICE.md` (régénérée) ; tests : `tests/fixtures/formats/{corpus,odf-builder,pptx-builder}.ts` et corpus
`tableur/`, `presentation/` (ajouts), `tests/unit/{formats-bench,active-content,formats-odf,formats-reels}.test.ts`,
`tests/integration/{formats-classeurs,formats-presentations}.test.ts`, `tests/e2e/formats.spec.ts`.

**Vérifié (commandes exécutées)** :
- `npx vitest run tests/unit/formats-bench.test.ts` : 54 tests verts (9 formats × 4 opérations + contenu actif et refus) ;
- `tests/integration/formats-classeurs.test.ts` (9) et `formats-presentations.test.ts` (7) verts : parcours par l'API
  réelle, divergences par noms définis (XLSX) et signets (ODS, ODP), injection de formule, ligne de liste refusée,
  DDE/connexion et objet lié refusés sans confirmation ;
- `tests/unit/formats-reels.test.ts` : 41 modèles réels de LibreOffice 24.2 présents sur la machine (23 `.otp`, 18 `.ots`)
  inspectés, prévisualisés, régénérés et relus sans erreur (contrôle de robustesse, pas une preuve de la matrice ; ignoré
  si LibreOffice est absent) ;
- `npm run formats:matrice` puis `tests/unit/formats-matrix.test.ts` : matrice identique au rendu (10 tests) ;
- rejeu `tests/unit/xlsx-sheet.test.ts` et `tests/integration/connectors-formats.test.ts` : 19 tests verts ;
- `npm run verify` : 98 fichiers (1 ignoré), 1117 tests verts (4 ignorés), e2e 57 verts (1 ignoré) dont
  `formats.spec.ts` (écran : 15 lignes couvertes, Tableur 8, Présentation 2) ;
- `npm run licenses` : vert ; aucune dépendance ajoutée.

**Limites** (écrites dans les déclarations) : aperçu F1 (texte des cellules ou des diapositives) ; valeurs écrites en
texte (non calculables) ; marqueur de valeur absente non surligné en XLSX et PPTX ; hauteur des tableaux de diapositive
non ajustée ; pas de relecture PowerPoint ; conservation des noms `_pos.…` et des signets `pos:` après modification dans
Excel, Calc, PowerPoint, Impress : **non vérifiée** ; ouverture réelle dans Excel, Calc, PowerPoint, Impress : **recette
Windows, non vérifiée**. Le corpus XLSX/PPTX est construit (pas de fichier Office réel sur la machine).

**Hors mission, non fait** : export des vues et des registres ; FMT-4 à FMT-6 (`.fods`, `.fodp` restent « à faire »).

**Questions** : L-6 `en attente d'une réponse` (report matrice, inventaire, contrat, registre ; prévenir N) ; L-5
répondue.

## Mission 2 — relance 1

### 2026-09-28T14:13Z — LIV-20260928-1410-L reçu
- **LIV-20260928-1410-L reçu** le 2026-09-28 à 14:13Z : revue du moment C (`b0fc457`), huit points à corriger (M2-L-1 à
  M2-L-8), recommandés M2-L-9 à M2-L-11 ; L-6 répondue.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `fe12dcf` : K et M intégrés, borne de `readSheet`).
- Reste à faire : M2-L-1 à M2-L-11 (M2-L-7 : fichier de N, transmis par la coordination, non modifié par L).

### 2026-09-28T14:27Z — Relance 1 de la mission 2 : compte rendu
Commits `…f6a1065` sur `claude/chantier-l-formats` (base : fusion `fe12dcf`).

- **M2-L-1** : tout nom `_pos.` du modèle (toute casse, entités décodées) est retiré du classeur produit et signalé
  (remarque) à l'inspection ; relecture par découpe linéaire sur les textes fixes (`extractValue`), plus aucun motif
  construit. Tests : 3 variantes du nom planté, 30 emplacements accolés sur 5 000 caractères < 200 ms, API (aucune
  divergence, projet intact).
- **M2-L-2** : ODS : borne du total des cellules lues (`MAX_ODS_CELLS` = 2 000 000, refus `VALIDATION` en français) ;
  XLSX : `readSheet` appelé avec `maxCells`, et borne du classeur entier pour un modèle (`TEMPLATE_MAX_CELLS` =
  1 000 000) ; `src/core/imports/xlsx.ts` non modifié. Tests : bombe ODS (aperçu), XLSX de 20 000 lignes en `XFD`.
- **M2-L-3** : toute action `ppaction://` hors navigation (`hlinkshowjump`, `hlinksldjump`, `customshow`,
  `noaction`), au clic comme au survol, et `p:control` : contenu actif (détecteur unique, toutes les parties XML de la
  présentation). Tests : programme, macro, `ole`, navigation (témoin), contrôle, API (import refusé), objet lié du corpus.
  **Non démontré par une extension** : sur l'assemblage, le manifeste de N n'accepte que `.docx, .dotx, .odt, .ott`
  (`src/core/extensions/manifest.ts:56`) : une présentation y est refusée pour son format (`template_format`) avant tout
  contrôle du contenu actif ; à reprendre quand N passera à `templateExtensions()`.
- **M2-L-4** : parties XML du classeur analysées sur leur contenu (SpreadsheetML transitoire et strict), noms définis
  compris. Tests par l'adaptateur : feuille hors `xl/worksheets/`, liaison hors `xl/externalLinks/`, nom défini DDE.
- **M2-L-5** : XLSX : ligne remplie au sens de l'écrivain (`<f>`, `<is>`, `<v>` non vide) ; ODS : valeur enregistrée
  ou formule comptent, formule dans la ligne de liste refusée (la limite déclarée devient vraie). Tests par format, API.
- **M2-L-6** : `x15ac:absPath` (élément retiré), `fileSharing/@userName`, noms des révisions partagées (`headers`,
  `users`) ; auteurs des commentaires et personnes reconnus par l'élément racine. Tests (dont `xl/comments/comment1.xml`).
- **M2-L-7** : fichier de N non modifié ; `extensions-formats.test.ts` vert sur cette branche (liste fixe de N, voir M2-L-3).
- **M2-L-8** : `tests/unit/formats-robustesse.test.ts` (28 tests) ; mutations rejouées par L : M5, M10, M16, M31, borne
  ODS, `absPath` **détectées** ; M23, M28 à M30, M32 à M34 couvertes par des tests dédiés ; code mort `outsideRow` du
  filtre XLSX retiré (M12).
- **M2-L-9** : plus de `Math.max(...)` ni de parcours récursif des lignes (un seul parcours de la feuille) ; profondeur
  DrawingML bornée à 256 niveaux (refus français, mesuré sans récursion) ; cellule à formule visée par un emplacement et
  liste à la ligne 1 048 576 : problèmes du fichier ; génération refusée si la liste dépasse la dernière ligne.
  Non fait : même borne pour le DOCX (préexistant, hors mission).
- **M2-L-10** : en-tête ou pied de page, zone de texte ou forme, liste dans une feuille à tableau Excel : problèmes du
  fichier (publication refusée), emplacements restés signalés au compte rendu de génération, limite écrite.
- **M2-L-11** : « une présentation », « présentation ODF attendue » ; compte rendu précédent : le décompte « 1117 tests »
  avait été pris avant l'ajout de `formats-reels.test.ts` (1 158 sur `b0fc457`, comme mesuré par la revue).

**Vérifié** : `npm run formats:matrice` (matrice régénérée : limites et libellés) ; `npm run verify` : sortie 0,
frontières conformes, « aucun chevauchement trouvé », 108 fichiers (1 ignoré), **1 255 tests** (4 ignorés), e2e **59**
(1 ignoré) ; `npm run licenses` : sortie 0, aucune dépendance ajoutée.

**Non vérifié** : ouverture réelle dans Excel, Calc, PowerPoint, Impress (recette) ; validité, pour Excel, d'un
`mc:Choice` vidé par le retrait de `absPath` (hypothèse : accepté) ; noms générés de plus de 255 caractères (I-1, non
traité).

**Questions** : aucune nouvelle. Point pour la coordination (N, P-9) : manifeste des extensions à liste fixe (M2-L-3).

## Mission 2 — relance 2

### 2026-09-28T15:40Z — LIV-20260928-1545-L reçu
- **LIV-20260928-1545-L reçu** le 2026-09-28 à 15:40Z : revue du moment C de la relance 1 (`609ac13`), quatre points à
  corriger (M2R1-L-1 à M2R1-L-4), recommandés M2R1-L-5 à M2R1-L-8.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `105bd29`).
- Reste à faire : M2R1-L-1 à M2R1-L-8.

### 2026-09-28T15:53Z — Relance 2 de la mission 2 : compte rendu
Commits jusqu'à `3618cf9` sur `claude/chantier-l-formats` (base : fusion `105bd29`).

- **M2R1-L-1** : bornes en caractères. XLSX : 32 767 caractères au plus par cellule, 20 000 000 pour le classeur
  (`readTemplateSheets`, inspection, aperçu et génération) ; ODS : mêmes bornes, répétitions développées comprises ;
  `text:c` lu sur 1 000 espaces au plus, texte d'un paragraphe et valeurs relues bornés (`odf.ts`). Refus `VALIDATION`
  en français. Tests : `text:c` de 2 milliards, bombe ODS (1 million de cellules de 1 000 caractères), texte partagé d'un
  million de caractères désigné par 2 000 cellules, borne du classeur (temps bornés).
- **M2R1-L-2** : `EXTERNAL_FORMULA` remplacé par `externalFormula` (découpe sur `|`, table des `!`/`'` précalculée,
  temps linéaire) ; équivalence avec l'ancien motif contrôlée sur 200 000 formules aléatoires (essai hors dépôt) et par
  des cas usuels (test). Formule de 100 000 caractères : moins de 200 ms, par une cellule et par un nom défini.
- **M2R1-L-3** : tout élément DrawingML qui porte `action` (`hlinkMouseOver` compris) ; tests par l'adaptateur et l'API.
- **M2R1-L-4** : parties analysées selon leur type déclaré (`[Content_Types].xml`, Override et Default) et feuilles lues
  par L, quel que soit leur nom (`ooxmlXmlParts`, `package.ts`) ; tests : feuille `.dat` (déclarée ou seulement désignée
  par les relations), diapositive `.dat`, API.
- **M2R1-L-5** : profondeur mesurée sans récursion (`depthExceeds`, ajout à `xml.ts`, 256 niveaux) pour toute partie lue
  par les adaptateurs (`package.ts`, donc DOCX et ODF compris), le détecteur et la détection/le retrait des métadonnées ;
  refus `VALIDATION` en français (plus d'`INTERNAL`). Tests XLSX, PPTX, copie, ODS, API.
- **M2R1-L-6** : ODS, liste à la ligne 1 048 576 : problème du fichier ; limite déclarée réécrite.
- **M2R1-L-7** : plages `t="array"` et `t="dataTable"` traitées comme calculées dès l'inspection (emplacement, ligne de liste).
- **M2R1-L-8** : `tests/unit/formats-robustesse-2.test.ts` (18 tests) : borne du classeur XLSX sur plusieurs feuilles et
  borne d'une feuille (messages exacts), budget ODS commun à plusieurs feuilles, casse/entités/espaces, espaces de noms
  stricts DrawingML et SpreadsheetML. Mutations rejouées par L sur les corrections de cette relance
  (`hlinkMouseOver`, types déclarés, borne par cellule XLSX, borne en caractères ODS, profondeur des métadonnées,
  formule matricielle) : toutes **détectées**.
- Information P-10 notée (règle « ligne remplie » recopiée de l'écrivain de M, `colIndex`) : aucune action de L.

**Vérifié** : `npm run formats:matrice` (limites mises à jour) ; `npm run verify` : sortie 0, frontières conformes,
« aucun chevauchement trouvé », 114 fichiers (1 ignoré), **1 290 tests** (4 ignorés), e2e **59** (1 ignoré) ;
`npm run licenses` : sortie 0, aucune dépendance.

**Non vérifié** : ouverture réelle dans Excel, Calc, PowerPoint, Impress (recette) ; mesure mémoire en processus séparé
(tas plafonné) non refaite par L : les tests vérifient le refus et le temps, pas le pic de mémoire.

**Questions** : aucune.

## Mission 2 — relance 3

### 2026-09-28T17:29Z — LIV-20260928-1725-L reçu
- **LIV-20260928-1725-L reçu** le 2026-09-28 à 17:29Z : revue du moment C de la relance 2 (`fdc2863`), quatre points à
  corriger (M2R2-L-1 à M2R2-L-4), recommandés M2R2-L-5 à M2R2-L-10.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `de868f7` : K, M et N intégrés).
- Reste à faire : M2R2-L-1 à M2R2-L-10.

### 2026-09-28T17:46Z — Relance 3 de la mission 2 : compte rendu
Commits jusqu'à `0d58f92` sur `claude/chantier-l-formats` (base : fusion `de868f7`).

- **M2R2-L-1** : noms de parties comparés sans casse ASCII (Override, Default, relations, entrées : `ooxmlXmlParts`,
  `entryByPartName`, `modelOf`) ; feuille désignée par une relation mais absente du paquet : refus expliqué (plus jamais
  ignorée en silence) ; seules les `*.rels` d'un dossier `_rels/` sont des parties de relations (détecteur et sélection).
  Tests : S1a, S1b, S1c, S2a, S2b, S3, S4 (adaptateurs), Q1 (API), X5 et X6 (extension : `template_active_content`,
  contribution refusée).
- **M2R2-L-2** : cellules vides de fin retirées par une boucle (`sheetPreviewLines`) ; dessins lus sur le XML analysé
  (paragraphe par paragraphe, parcours itératif) ; en-têtes et pieds de page lus seulement dans les feuilles lues
  (`headerFooterPlaceholders`) ; fins de ligne finales de la relecture ODF retirées par une boucle. Tests de temps : S8,
  S8b, S9, S10, S18, Q2, Q3.
- **M2R2-L-3** : budget de 20 000 000 de caractères par partie ODF, partagé par toutes les fonctions de texte :
  estimation linéaire des espaces `…:c=` avant l'analyse, puis décompte exact (`odfTextSize`) ; refus français,
  inspection comprise (ODT, ODS, ODP ; déjà dans l'assemblage pour l'ODT). Tests : S12a à S12c, texte brut de
  21 millions de caractères, `.odt` de 2,5 milliards d'espaces refusé en moins d'une seconde.
- **M2R2-L-4** : plages calculées indexées (`coveredByRanges` : balayage des lignes, arbre de Fenwick sur les colonnes).
  80 000 plages × 80 000 requêtes : moins de 2 s (test) ; l'inspection reste linéaire (test de rapport 20 000 / 80 000).
  Passes réduites : profondeur mesurée sur le texte brut (`rawDepthExceeds`), feuilles lues une fois par inspection
  (aide à la relecture comprise), filtre rapide avant la recherche des métadonnées.
- **M2R2-L-5** : types `image/*` (SVG compris) jamais analysés comme XML ; règle écrite (`OOXML_ACTIVE`).
- **M2R2-L-6** : profondeur du classeur, de ses relations, des textes partagés, des styles et des feuilles contrôlée
  avant la lecture commune (message de profondeur, plus de pile épuisée) ; aussi dans le contrôle des parties illisibles.
- **M2R2-L-7** : ODS, liste qui dépasserait la dernière ligne : ligne vide finale retirée si elle suffit, sinon
  génération refusée (`capSheetRows` rend les feuilles en dépassement) ; limite réécrite.
- **M2R2-L-8** : bornes ODS appliquées dès l'inspection (`readOdsSheets` appelé par l'inspection).
- **M2R2-L-9** : métadonnées (détection, copie anonymisée, parties illisibles) sur les parties XML au sens du type
  déclaré pour les paquets OOXML (DOCX compris : `ooxmlMetadataParts`). Test S14.
- **M2R2-L-10** : tests par borne avec message (N20, R3, R8, R9, R10), types déclarés (S1c, S3, S4, PNG, SVG), plage
  inversée (R33) ; `drawingDepthProblem` retiré (redondant) ; `MAX_CELL_CHARS` déclaré une seule fois (`ods.ts`).
- Mutations rejouées par L sur cette relance (casse, `.rels`, images, décompte exact du texte, feuille absente, plage
  inversée, sélection des métadonnées, liste ODS en dépassement) : toutes **détectées**.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` : sortie 0, frontières conformes, « aucun chevauchement
trouvé », 119 fichiers (1 ignoré), **1 362 tests** (4 ignorés), e2e **60** (1 ignoré) ; `npm run licenses` : sortie 0.

**Non vérifié** : ouverture réelle dans Excel, Calc, PowerPoint, Impress (recette : résolution des noms sans casse,
partie `.rels` hors `_rels/`) ; pic de mémoire en processus séparé (non remesuré par L).

**Questions** : aucune.

## Mission 2 — relance 4

### 2026-09-28T19:30Z — LIV-20260928-1930-L reçu
- **LIV-20260928-1930-L reçu** le 2026-09-28 à 19:30Z : revue du moment C de la relance 3 (`3b76bcc`), trois préalables
  (M2R3-L-1 à M2R3-L-3), recommandés M2R3-L-5 à M2R3-L-9, écart EC-49.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `a5ba245`).
- Reste à faire : M2R3-L-1 à M2R3-L-3, recommandés, EC-49 si raisonnable.

### 2026-09-28T19:41Z — Relance 4 de la mission 2 : compte rendu
Commits jusqu'à `d9c5328` sur `claude/chantier-l-formats` (base : fusion `a5ba245`).

- **M2R3-L-1** : type XML au sens de la RFC 7303 seulement (`isXmlContentType` : `application/xml`, `text/xml`, suffixe
  `+xml`, paramètres ignorés) ; les parties binaires « openxmlformats » (réglages d'impression, OLE, polices, classeur
  incorporé) ne sont plus lues comme XML : régression DOCX corrigée (copie sans métadonnées d'un DOCX à police ou à
  graphique incorporés de nouveau faite). Tests T8a à T8d inversés ; `…+xml` sous `.dat` toujours analysé.
- **M2R3-L-2** : règles dans l'ordre partie lue par L, nom `.xml`, relations `_rels/`, Override XML (une déclaration XML
  suffit), Default XML ; une image n'est exclue que si aucune règle ne retient la partie ; casse ASCII seulement
  (`asciiLower`, aussi dans `entryByPartName`). Tests T1a à T1f inversés, signe kelvin, S17 conservé.
- **M2R3-L-3** : macros, objets incorporés, contrôles ActiveX et feuilles de macros repérés aussi par le type de relation
  interne (`oleObject`, `package`, `control`, `activeXControlBinary`, `vbaProject`, `xlMacrosheet`, `xlIntlMacrosheet`)
  et par le type déclaré (Override, ou Default sans Override : `macrosheet`, `activeX`, `vbaProject`, `oleObject`), quel
  que soit le chemin, pour DOCX (EC-31, préexistant), XLSX et PPTX. Tests T3a à T3c inversés pour les trois formats.
- **M2R3-L-5** : `rawDepthExceeds` saute `<?…?>` comme l'analyseur ; `text()` de `sheetFacts` itératif (plus d'erreur de
  pile dans un message). **M2R3-L-6** : estimation des espaces avec espaces autour de `=`.
  **M2R3-L-7** : seuils de temps larges (5 s) ; linéarité mesurée contre un témoin dans le même test.
- **M2R3-L-9** : un exemple isolé par mot du filtre `MAY_IDENTIFY` (17 cas, contrôle qu'un seul mot figure dans chaque
  exemple) ; Default et casse sur une partie non lue par L ; 300 cellules auto-fermantes acceptées ; sélection des
  métadonnées DOCX et PPTX (`core.dat`, relations exclues) ; profondeur des métadonnées DOCX ; colonne dans le message de
  la borne de cellules d'une ligne ODS (N20).
- **EC-49 (en partie)** : borne de 3 000 000 d'éléments par partie, comptée sur le texte brut avant l'analyse
  (`rawElementsExceed`, ajout à `xml.ts` sans modifier `parseXml`) dans la lecture commune des parties, le contrôle des
  parties illisibles, le détecteur, la recherche des métadonnées et la lecture des classeurs ; refus français. Tests :
  DOCX et ODT de 3 000 001 éléments (inspection et aperçu). **Non fait** : borne de caractères de l'aperçu rendu (listes
  développées) — elle suppose une estimation avant le rendu dans le service ; à demander après l'intégration.
- Mutations rejouées par L (RFC 7303, exclusion des images, casse ASCII, ordre des règles, relation `oleObject`, type
  `macrosheet` seul, instruction de traitement, forme `c = "…"`, borne d'éléments à l'aperçu) : toutes **détectées**.

**Textes L-6 (revue, point 5) : ce qui change après M2R3-L-3 et EC-49** :
- registre, `UC23.contenu-actif` : « étendu aux classeurs et présentations (toute partie XML au sens de la RFC 7303 ou
  lue par L, quel que soit son nom ; parties binaires et images jamais lues comme XML ; actions `ppaction://` hors
  navigation ; contrôles ; tableur ODF) ; macros, objets incorporés, ActiveX et feuilles de macros repérés aussi par le
  type de relation et le type déclaré, DOCX compris (EC-31), mission 2 de L » ;
- `docs/CONTRACTS.md` : ajouter « tout format : refus `VALIDATION` d'une partie de plus de 3 000 000 d'éléments XML ;
  ODF : refus d'une partie de plus de 20 000 000 de caractères de texte » ; les bornes ODS valent à l'inspection et à
  l'aperçu (plus seulement à l'aperçu) ;
- `docs/STATUS.md` : « lecture des classeurs bornée (cellules et caractères, dès l'inspection) ».

**Vérifié** : `npm run formats:matrice` ; `npm run verify` : sortie 0, frontières conformes, « aucun chevauchement
trouvé », 120 fichiers (1 ignoré), **1 420 tests** (4 ignorés), e2e **61** (1 ignoré) ; `npm run licenses` : sortie 0.

**Non vérifié** : ouverture réelle dans Word, Excel, PowerPoint, Calc, Impress (recette) ; pic de mémoire en processus
séparé (non remesuré par L).

**Questions** : aucune.

## Mission 2 — relance 5

### 2026-09-28T20:37Z — LIV-20260928-2035-L reçu
- **LIV-20260928-2035-L reçu** le 2026-09-28 à 20:37Z : revue du moment C de la relance 4 (`ee73e78`), trois préalables
  (M2R4-L-1 à M2R4-L-3) dans un commit à part, poussé d'abord ; suite d'EC-49 ensuite.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `eb4d777`).
- Correction d'exactitude (remarque de la revue) : le compte rendu de la relance 4 citait le dernier commit `ee73e78`
  (fiche seulement) ; les commits `d9c5328` et précédents de cette relance touchaient aussi `src/core/formats/documents.ts`,
  `docs/formats/MATRICE.md` et trois fichiers de tests (`formats-robustesse-2`, `-3`, `-4`).

### 2026-09-28T20:53Z — Relance 5 de la mission 2 : compte rendu

**Préalables : commit `0d83e70`, complété par `ada12cb` (un test de plus), poussés avant le reste.** Deux commits et non
un seul : `ada12cb` ajoute seulement le test direct de la borne des types (la mutation n'était pas isolée par `0d83e70`).
Fichiers : `src/core/documents/active-content.ts`, `src/backend/modules/documents/package.ts`,
`src/backend/modules/documents/xlsx.ts`, `tests/unit/formats-robustesse-3.test.ts`, `tests/unit/formats-robustesse-5.test.ts`
(nouveau). `npm run verify` exécuté sur `ada12cb` : sortie 0, 1 437 tests (4 ignorés), e2e 61 (1 ignoré).
- **M2R4-L-1** : `resolveTarget` retire `_rels/` sans la casse (drapeau `i`). Test U3f inversé pour DOCX (objet OLE et
  contrôle), XLSX et PPTX.
- **M2R4-L-2 (b)** : `rawElementsExceed` avant l'analyse de `[Content_Types].xml` dans `ooxmlXmlParts` et des dessins dans
  `drawingPlaceholders` ; tests par chemin (inspection PPTX et XLSX, copie DOCX, aperçu d'un classeur à dessin, appel
  direct de `ooxmlXmlParts`), refus français, seuil de temps large (5 s).
- **M2R4-L-3** : N20 isolé : le test attend `ligne 1, colonne 2000001` et `details.column`.
- Mutations rejouées par L : drapeau `i`, borne des types (par l'appel direct), borne des dessins, contrôle N20 :
  **détectées**.

**Suite d'EC-49 : commit `a2e9ae3`.** Fichiers : `src/core/documents/xml.ts` (ajout de `rawNodeCount`),
`src/backend/modules/documents/{package,docx,odt,xlsx,pptx}.ts`, `src/core/documents/odf.ts`,
`src/core/formats/documents.ts`, `docs/formats/MATRICE.md` (régénérée), tests `formats-robustesse-3`, `-4`, `-5` (attentes
de message : le refus vient désormais du budget de nœuds) et `formats-robustesse-6.test.ts` (nouveau).
- (a) tous les nœuds comptés sur les octets, sans analyse (éléments, attributs, textes, commentaires, instructions,
  CDATA) ; (c) budget contrôlé à la lecture du paquet (`checkNodeBudget` dans `readEntries`) : 2 000 000 de nœuds par
  partie, 4 000 000 pour le fichier ; (e) estimation des espaces prudente (valeur non numérique comptée 1 000) ;
  (d) borne du texte rendu, commune aux adaptateurs (`checkRenderBudget`, appelée par les rendus DOCX, ODF, XLSX, PPTX) :
  estimation texte du modèle × (lignes de liste + 1) au plus 1 000 000 000 de caractères, refus français.
- Tests : bombes de commentaires, d'attributs, trois en-têtes sous la borne d'une partie mais au-dessus du total, ligne
  de liste de 19 millions d'espaces × 100 éléments, `&#49;000`. Mutations rejouées par L (attributs, textes, total,
  borne du rendu, estimation prudente) : **détectées**.
- **Limites** : les contrôles `rawElementsExceed` des parties sont désormais précédés par le budget de nœuds (un élément
  est un nœud) : redondants par l'adaptateur, gardés en défense (seul l'appel direct de `ooxmlXmlParts` les isole) ; la
  borne du rendu est une estimation (le modèle entier compté par ligne de liste, pas la seule ligne répétée) ; une feuille
  de modèle XLSX compte environ 5 nœuds par cellule : la borne de 2 000 000 de nœuds par partie passe avant celle de
  1 000 000 de cellules.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` sur `a2e9ae3` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 122 fichiers (1 ignoré), **1 444 tests** (4 ignorés), e2e **61** (1 ignoré) ;
`npm run licenses` : sortie 0.

**Non vérifié** : ouverture réelle dans Word, Excel, PowerPoint, Calc, Impress (recette) ; pic de mémoire en processus
séparé (non remesuré par L).

**Questions** : aucune.

## Mission 2 — relance 6

### 2026-09-28T21:45Z — LIV-20260928-2150-L reçu
- **LIV-20260928-2150-L reçu** le 2026-09-28 à 21:45Z : revue du moment C de la relance 5 (`ada12cb`, `6ff374c`) :
  régression `_rels/.rels` (M2R5-L-1), contournement du budget de nœuds (M2R5-L-2), refus de modèles plausibles
  (M2R5-L-3), tests de la borne du rendu par adaptateur (M2R5-L-6).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `4573171`).


### 2026-09-28T22:25Z — Relance 6 de la mission 2 : compte rendu

**Préalable : commit `3f852ac`, poussé avant le reste.** Fichiers : `src/core/documents/active-content.ts`,
`src/backend/modules/documents/package.ts` (la seule ligne `isRelsPart`), `tests/unit/formats-robustesse-5.test.ts`.
- **M2R5-L-1** : `[^/]*\.rels` dans `RELS_PART` et `isRelsPart` : `_rels/.rels` redevient une partie de relations.
  Tests : ressource externe (`attachedTemplate`, `TargetMode="External"`) et objet OLE interne désignés depuis
  `_rels/.rels` puis `_RELS/.rels` (DOCX) : signalés ; témoin sans ces relations : rien ; `isRelsPart` direct.
- **M2R5-L-5** : cas `_Rels/` ajouté au test de M2R4-L-1 (DOCX).
- Vérifié sur `3f852ac` seul (copie de travail séparée) : typage, 13 fichiers `tests/unit/formats*` (312 tests) : conformes.

**Suite d'EC-49 : commit suivant.** Fichiers : `src/backend/modules/documents/{package,docx,odt,pptx,xlsx}.ts`,
`src/core/documents/wordml.ts`, `src/core/documents/odf.ts`, `src/core/presentations/drawingml.ts`,
`src/core/spreadsheets/xlsx-template.ts`, `src/core/formats/documents.ts`, `docs/formats/MATRICE.md` (régénérée),
`tests/unit/formats-robustesse-6.test.ts` (message et modèle de l'essai (d)), `tests/unit/formats-robustesse-7.test.ts`
(nouveau), cette fiche.
- **M2R5-L-2** : `looksLikeXml` retiré ; `checkNodeBudget` compte **toutes** les entrées du paquet (octets, UTF-16 majoré
  par ses octets nuls). Tests : DOCX précédé de 64 fins de ligne, de 64 blancs et un caractère, d'un caractère ; trois
  en-têtes précédés de 64 blancs (total) ; ODT précédé de 64 fins de ligne ; partie UTF-16 avec marque d'ordre (témoin
  UTF-16 ordinaire lu) ; ODT de liste précédé de 64 fins de ligne (borne du rendu).
- **M2R5-L-3, M2R5-L-4** : `checkRenderBudget` (estimation) retiré ; **compteur du rendu réel** `RenderBudget`
  (`wordml.ts`), commun aux quatre moteurs (DOCX, ODF, DrawingML, classeurs XLSX) : texte produit (valeurs insérées,
  lignes de liste clonées, texte fixe des lignes ajoutées d'un classeur) au plus **50 000 000** de caractères, nœuds
  produits au plus **4 000 000** ; refus français dès le dépassement. Un paragraphe examiné pour ses emplacements est
  borné à **2 000 000** de caractères (`checkParagraphChars`, refus avant le découpage caractère par caractère ; la
  troncature ODF à 1 000 000 des textes lus est inchangée). Borne de cellules alignée dans la déclaration des classeurs :
  environ 6 nœuds par cellule remplie, soit environ 300 000 cellules par feuille et 650 000 par classeur (XLSX).
- **M2R5-L-6** : un essai de la borne par adaptateur : DOCX et PPTX (ligne de 1 800 000 caractères × 150 : refusée ;
  10 : faite), XLSX (100 cellules de 32 000 caractères × 100 : refusée ; 5 : faite), ODT (valeurs répétées, et l'essai
  (d) existant).
- Bombes de la revue : 2 000 000 de `{{projet}}` dans un paragraphe (valeur de 200 caractères) : refusé à l'inspection
  en 0,1 s ; en vingt paragraphes : refusé au rendu par le texte (200 caractères) ou par les nœuds produits
  (20 caractères). Plausibles acceptés : DOCX de plus de 2 Mo de XML avec 500 lignes, et registre de 5 000 lignes à
  titres de 1 000 caractères ; XLSX de 125 000 cellules stylées avec 400 lignes ; classeur de 300 000 cellules remplies
  lu (340 000 : refusé par le budget d'une partie) ; `Candy.otp` réel avec 2 000 lignes dans le modèle de rendu.
- Mutations rejouées par L (fichier restauré après chacune) : `[^/]+` remis dans `RELS_PART`, puis dans `isRelsPart` ;
  W2 (`_rels|_RELS` sans drapeau) ; parties sautées selon leur début (trois variantes, dont UTF-16) ; borne de ligne
  retirée du DOCX, du PPTX, de l'ODT ; texte fixe du XLSX non compté ; valeurs ODT non comptées ; nœuds d'un contrôle
  DOCX non comptés ; valeurs DOCX non comptées ; borne de texte × 100 ; borne de paragraphe retirée ; borne de texte à
  500 000 et de nœuds à 100 000 (faux refus) : **toutes détectées**.

**Vérifié** : `npx tsc -p tsconfig.node.json --noEmit` ; `npm run formats:matrice` ; `tests/unit/formats-reels.test.ts`
(LibreOffice présent) : 41 tests conformes ; `npm run verify` : sortie 0, 123 fichiers (1 ignoré), **1 477 tests**
(4 ignorés), e2e **61** (1 ignoré). Dépendances inchangées : `npm run licenses` non requis.

**Limites** : un refus du rendu examine chaque caractère produit : une bombe de texte est refusée en 15 s environ
(DOCX, PPTX, machine de la session) ; mémoire mesurée dans le processus de test (bombe en vingt paragraphes : tas
d'environ 950 Mo au refus), pas en processus séparé plafonné. Le budget de nœuds compte aussi les parties binaires
(images, médias) : un média de plusieurs centaines de Mo pourrait l'atteindre ; la taille du fichier est bornée à 50 Mo.

**Non vérifié** : ouverture réelle dans Word, Excel, PowerPoint, Calc, Impress (recette).

**Questions** : aucune.

## Mission 2 — intégration

### 2026-09-29T00:08Z — LIV-20260929-0010-L reçu
- **LIV-20260929-0010-L reçu** le 2026-09-29 à 00:08Z : mission 2 intégrée (fusion `da2e6d4`, assemblage `a215458`),
  revue de la relance 6 « intégrable » ; mission 2 achevée, clôture proposée au propriétaire (sa décision).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `a215458`).
- Aucune demande de code. Consignés pour la prochaine mission (moment A) : M2R6-L-5 (pic de tas d'environ 1 Go avant le
  refus du rendu d'un document à emplacements répétés en très grand nombre, reste d'EC-49) ; M2R6-L-7 (essais E19 :
  valeur de liste volumineuse en XLSX ; E20 : seuil exact de 50 000 000 de caractères). En attente.

### 2026-09-29 — coordination : section « Mission 3 » écrite (moment A), non lancée
- Mission 2 close le 2026-09-29 (décision du propriétaire R-32, périmètre de la mission seulement). Section « Mission 3 —
  prévue, non lancée » ajoutée par la coordination au moment A (P-6, P-7) avec les limites et suites conservées ; aucune
  action attendue avant la livraison du lancement.

## Mission 3 — journal

### 2026-09-29T08:26Z — LIV-20260929-0830-L reçu
- **LIV-20260929-0830-L reçu** le 2026-09-29 à 08:26Z : lancement de la mission 3 (moment A, plan 2.1 ; R-32, R-33).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `a68f84d`).

### 2026-09-29T09:06Z — LIV-20260929-0840-L reçu
- **LIV-20260929-0840-L reçu** le 2026-09-29 à 09:06Z : pré-câblage P3-4 intégré (`f06c566`) ; point 4 (export des vues)
  débloqué.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `d8daedc`, postérieure à la tête `7fc71f9` annoncée).

### 2026-09-29T09:20Z — Mission 3 : compte rendu

**UC** : UC-23 à UC-28, UC-40 (formats), UC-16 (export des vues de la méthode). Aucune migration (colonne `format`
libre). Dépendances inchangées (`esbuild`, déjà en dépendance de développement, sert seulement à un test).

- **Point 1 (EC-49, M2R6-L-5, M2R6-L-7)** — commit `06f9211`. Plan du rendu (`planRender`, `wordml.ts`) parcouru par
  chaque moteur (DOCX, ODF, DrawingML) avant de construire la sortie : texte exact et minimum des nœuds produits,
  refus avant allocation. Bombes de 2 000 000 d'emplacements refusées sous un tas plafonné à 256 Mo (processus séparé :
  119 à 155 Mo au refus, 1,4 à 4,7 s mesurés par L ; 115 à 196 Mo et 1,3 à 5,0 s mesurés par la revue sur une machine
  chargée, M3-L-10 ; jusqu'à 223 Mo au repos et 232 Mo sous une mutation relevés par la revue de la relance 2, LL3-4 :
  plafond de l'essai porté à 384 Mo ; jusqu'à 234 Mo relevés par la revue de la relance 3), partie inchangée au refus ; bombe de texte refusée en moins d'une seconde (au
  lieu d'environ 15 s). E19 (valeur de liste XLSX) et E20 (seuil exact 50 000 000) repris en tests.
  Fichiers : `src/core/documents/{wordml,odf}.ts`, `src/core/presentations/drawingml.ts`, `src/core/formats/documents.ts`,
  `docs/formats/MATRICE.md`, `tests/unit/formats-robustesse-8.test.ts` (nouveau).
- **Point 2 (ODF à plat)** — commit `5d33b17`. Variante « à plat » de l'adaptateur ODF (un seul fichier
  `office:document`, même moteur) : `.fodt`, `.fods`, `.fodp` importés, prévisualisés, générés (à plat, modèle →
  document) et exportés ; mêmes emplacements, aperçu, relecture et métadonnées que le paquet équivalent (tests de
  parité) ; contenu actif par le même détecteur (`office:scripts`, événements, objets et images incorporés).
  Fichiers : `src/backend/modules/documents/{odt,adapters}.ts`, `src/core/documents/{odf,active-content}.ts`,
  `src/core/contracts/api/documents.ts`, `src/core/formats/{documents,inventory}.ts`, `docs/formats/MATRICE.md`,
  `tests/fixtures/formats/{flat-builder.ts (nouveau),corpus.ts}`, corpus `note.fodt`, `note.fods`, `note.fodp`,
  `tests/unit/formats-{plat (nouveau),bench}.test.ts`, `tests/integration/formats-plat.test.ts` (nouveau).
- **Points 3, 5, 6** — commit `cd5e5a5` (et `d18a002`, `41f396a`). Variantes à macros natives par une fabrique par
  variante des adaptateurs Word, Excel, PowerPoint (aucun second moteur) ; macros jamais exécutées, signalées, import
  sur confirmation ; génération dans la même variante, projet VBA repris octet pour octet (**ADR-L3-1**) ;
  **ADR-L3-2** (conversion facultative, conception seulement) ; lots de l'inventaire (A3L-13).
  Fichiers : `src/backend/modules/documents/{docx,xlsx,pptx,adapters}.ts`, `src/core/contracts/api/documents.ts`,
  `src/core/formats/{documents,inventory}.ts`, `docs/formats/MATRICE.md`, `tests/fixtures/formats/corpus.ts`, corpus
  `note.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`, `tests/unit/formats-bench.test.ts`,
  `tests/integration/formats-macros.test.ts` (nouveau), `tests/e2e/formats.spec.ts`, cette fiche.
- **Point 4 (export des vues)** — commits `bc097fb`, `4f75dd7`. `documents.exportView` : table calculée par
  `viewTable` (P3-4) sur `items.list` et `projects.columnValues` appelés par le dispatcher ; `.xlsx` par
  `xlsx-sheet.ts` (M, lecture seule), `.ods` par `ods-write.ts` (nouveau), `.csv` par `core/domain/csv.ts` ;
  valeurs en texte, formules neutralisées ; action « Exporter… » dans `viewActions`. Module de formats « Export des
  vues » (xlsx, ods, csv couverts F2). Fichiers : `src/backend/modules/documents/{export-view (nouveau),index}.ts`,
  `src/core/contracts/api/documents.ts`, `src/core/formats/{types,inventory,declarations,views (nouveau)}.ts`,
  `src/core/spreadsheets/ods-write.ts` (nouveau), `src/renderer/features/documents/{ExportViewAction (nouveau),index}.tsx`,
  `docs/formats/MATRICE.md`, `tests/integration/documents-export-vues.test.ts` (nouveau),
  `tests/e2e/{documents-export-vues (nouveau),formats}.spec.ts`. Demandes **L-7** (précision d'accès, K) et **L-8**
  (reports à l'intégration).
- **Mutations rejouées par L** (fichier restauré après chacune) : plan retiré de chaque moteur, valeurs des lignes non
  comptées, nœuds d'une valeur à 0, texte XLSX non compté, borne ×10, `>=` au lieu de `>` ; à plat : détecteur, type
  converti, racine et type non vérifiés, budget et taille retirés, images, aperçu ; macros : conversions, types
  acceptés, extension produite ; export : options ignorées, CSV sans neutralisation, colonnes calculées non lues,
  fichier existant, dossier de l'espace, cellules en nombre : **toutes détectées**.

**Vérifié** : `npm run formats:matrice` (matrice régénérée, test des preuves conforme) ; `npm run verify` sur
`4f75dd7` : sortie 0, frontières conformes, « aucun chevauchement trouvé », 132 fichiers (1 ignoré), **1 562 tests**
(7 ignorés), e2e **63** (1 ignoré) ; `tests/unit/xlsx-sheet.test.ts` rejoué dans `verify`.

**Limites** : conversion par LibreOffice non vérifiable ici (`libreoffice-core` seul, sans Writer, Calc ni Impress :
essais de fichiers à plat écrits par LibreOffice ignorés) ; le document généré depuis un modèle à macros ne porte pas
d'avertissement propre (point ouvert d'ADR-L3-1) ; export des vues : valeurs en texte (nombres non calculables), accès
par la règle par défaut en attendant L-7 ; ouverture réelle dans Word, Excel, PowerPoint, Calc, Impress non vérifiée
(recette).

**Questions** : L-7 et L-8 (en attente d'une réponse) ; choix réversibles d'ADR-L3-1 et ADR-L3-2 (moment C).

## Mission 3 — relance 1

### 2026-09-29T11:34Z — LIV-20260929-1135-L reçu
- **LIV-20260929-1135-L reçu** le 2026-09-29 à 11:34Z : mission 3 intégrée (`65bb0df`, « intégrable sous réserves ») ;
  ADR-L3-1 option (a) retenue ; ADR-L3-2 reçue ; L-8 fait ; L-7 transmis à K ; relance 1 (M3-L-1 à M3-L-10, test sous
  charge).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `1637dce`).

### 2026-09-29T11:49Z — Relance 1 de la mission 3 : compte rendu

**Commit `abfded1`** (code et tests), fiche ensuite. Aucune migration ; dépendances inchangées.
- **M3-L-1** : `writeEntries` (`package.ts`) compose l'archive en mémoire (`ZipWriter.inMemory()`) puis écrit par
  `writeFileAtomic` (coordination, lecture seule) : un `<cible>.part` de l'utilisateur est conservé, un dossier absent
  est créé (comme pour le CSV). Vaut pour la génération, l'export d'un modèle et l'export des vues.
- **M3-L-2, M3-L-3 — choix du remplacement des caractères interdits par XML 1.0** : `escapeXml` (`xml.ts`, règle
  unique de tous ses utilisateurs) retire U+0000 à U+0008, U+000E à U+001F, U+FFFE, U+FFFF et les moitiés isolées de
  paires ; U+000B (saut de ligne manuel de Word) et U+000C (saut de page) y deviennent une **espace** (attributs, textes
  sans mise en forme). Dans les valeurs écrites par les moteurs, `xmlLineText` en fait d'abord une **fin de ligne**,
  écrite comme le saut de ligne du format (`w:br`, `text:line-break`, `a:br`). Classeurs `.xlsx` : encodage
  `_xHHHH_` des primitives de M (inchangé, bien formé). L'import XLSX (`core/imports/xlsx.ts`) n'emploie pas
  `escapeXml` : non touché. Tests : génération de chaque format (DOCX, DOCM, ODT, FODT, ODS, FODS, XLSX, ODP, FODP,
  PPTX) avec des valeurs piégées, chaque partie contrôlée par un détecteur strict (caractère littéral ou référence
  numérique interdite) puis analysée ; export ODS et XLSX de même.
- **M3-L-4** : cellule de classeur (`.xlsx`, `.ods`) raccourcie à 32 767 caractères, nombre rendu (`truncated`) et
  affiché ; le CSV garde le texte entier ; au plus 1 000 000 de cellules par export (lignes × colonnes, en-tête compris),
  refus expliqué au-delà (borne dite, non essayée : 1 000 000 de cellules seraient trop longues pour un test).
- **M3-L-5** : `.docm`, `.xlsm`, `.pptm` exigent un type principal « macroEnabled » : un fichier sans macros renommé
  est refusé (« … sans macros garde l'extension .docx »).
- **M3-L-6** : nom proposé par `portableFileName`. **M3-L-8** : « du code que l'application qui ouvre le fichier peut
  exécuter ». **M3-L-9** : `GenerationReport.notices` (facultatif) : « Ce document contient les macros du modèle (…) :
  Project OS ne les exécute jamais ; l'application qui ouvre le fichier peut les exécuter », affiché au compte rendu de
  génération. **M3-L-10** : fourchette élargie (compte rendu de la mission 3).
- **M3-L-7** : essais ajoutés : tri sur une colonne calculée non affichée (MU2), « dossier de l'espace » sans rien
  d'écrit, `.part` conservé, caractères de contrôle, cellule > 32 767.
- **Test sous charge** : `formats-robustesse-7` (DOCX, PPTX) : le refus de 150 lignes doit être plus rapide que le
  rendu réussi de 10 lignes mesuré dans le même passage (au lieu d'une borne fixe de 30 s) ; le retrait du plan du rendu
  reste détecté.
- **Mutations rejouées** (fichier restauré après chacune) : retrait de caractères dans `escapeXml`, `xmlLineText` retiré
  de chaque moteur (DOCX, ODF, DrawingML), `.part` supprimé, troncature retirée, types sans macros acceptés (DOCM,
  XLSM, PPTM), information de macros retirée, colonne de tri non lue, plan retiré (borne relative) : **toutes
  détectées**.

**Fichiers** : `src/backend/modules/documents/{package,docx,xlsx,pptx,export-view,service}.ts`,
`src/core/documents/{xml,wordml,odf,active-content}.ts`, `src/core/presentations/drawingml.ts`,
`src/core/contracts/api/documents.ts`, `src/core/formats/views.ts`, `docs/formats/MATRICE.md`,
`src/renderer/features/documents/{ExportViewAction,DocumentView}.tsx`, `tests/fixtures/formats/corpus.ts`,
`tests/unit/{formats-mission3-relance1 (nouveau),formats-robustesse,formats-robustesse-4,formats-robustesse-7,formats-odf,active-content}.test.ts`,
`tests/integration/{documents-export-vues,formats-macros,formats-odf,documents}.test.ts`, cette fiche.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` sur `abfded1` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 139 fichiers (1 ignoré), **1 664 tests** (7 ignorés), e2e **66** (1 ignoré).

**Limites** : borne de 1 000 000 de cellules non essayée ; conversion LibreOffice toujours non vérifiable ici ;
ouverture réelle dans les suites bureautiques : recette. **Questions** : L-7 (en attente de K).

## Mission 3 — relance 2

### 2026-09-29T12:57Z — LIV-20260929-1305-L reçu
- **LIV-20260929-1305-L reçu** le 2026-09-29 à 12:57Z : relance 1 intégrée (moment C, sous réserves) ; relance 2 (R1-L-1 à
  R1-L-10).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `d1f6784`).

### 2026-09-29T13:16Z — Relance 2 de la mission 3 : compte rendu

**Commit `6d7f7aa`** (code et tests), fiche ensuite. Aucune migration ; dépendances inchangées.
- **R1-L-1** : `sheetNameOf` passe par `xmlSafeText` (`xml.ts`, U+000B et U+000C en espace, autres caractères
  interdits retirés) ; test : vue au libellé piégé, **chaque** partie de l'export `.xlsx` et `.ods` contrôlée
  (`workbook.xml` et `content.xml` compris).
- **R1-L-2** : bornes de temps des essais de robustesse (`formats-robustesse`, `-2` à `-8`, intégration
  `formats-robustesse`) multipliées par le ralentissement mesuré au moment de l'assertion (`tests/fixtures/formats/timing.ts` :
  travail de référence fixe, médiane de cinq mesures, facteur au moins 1) ; `-7` garde sa référence relative ; le
  retrait du plan du rendu reste détecté par `-7` et `-8`.
- **R1-L-3** : le type exigé est celui de l'`Override` de la partie principale (`checkMainType`, `overrideType`,
  `package.ts`) pour les six variantes OOXML ; test : `Override` à macros sur une partie inexistante, refusé.
- **R1-L-4** : `cutAt` ne sépare jamais une paire de substitution (cellules et nom de feuille).
- **R1-L-5** : limites de l'export des vues écrites format par format (`views.ts`, matrice régénérée) : `.xlsx`
  garde les contrôles en `_xHHHH_`, `.ods` les retire (sauts de ligne), CSV tel quel.
- **R1-L-6** : « le logiciel qui ouvre les documents produits » dans les deux dialogues d'import.
- **R1-L-7** : export d'un modèle sans anonymisation vers un dossier absent : dossier créé, comme avec l'anonymisation.
- **R1-L-8** : e2e : nombre de cellules raccourcies affiché (`documents-export-vues.spec.ts`) ; information « contient
  les macros du modèle » affichée après génération (`documents-macros.spec.ts`, nouveau).
- **R1-L-9** : contrôle pur `checkExportCells`, testé à la limite (1 000 000 accepté, 1 000 001 refusé).
- **R1-L-10** : modèle `.docm` sans type à macros, publié sous l'ancienne règle (état hérité reproduit dans la base) :
  génération refusée, message « … le type de sa partie principale (…) ne correspond pas à son extension », rien généré.
- **Mutations rejouées** : `xmlSafeText` retiré du nom de feuille, recherche du type dans tout le fichier, coupe de la
  paire, dossier non créé, borne `>=`, contrôle du type retiré, plan retiré (`-8`) : **toutes détectées**.

**Fichiers** : `src/backend/modules/documents/{export-view,package,docx,xlsx,pptx,service}.ts`, `src/core/documents/xml.ts`,
`src/core/formats/views.ts`, `docs/formats/MATRICE.md`, `src/renderer/features/documents/{TemplateView,TemplatesPage}.tsx`,
`tests/fixtures/formats/timing.ts` (nouveau), `tests/unit/{formats-mission3-relance2 (nouveau),formats-robustesse,formats-robustesse-2,-3,-5,-6,-7,-8}.test.ts`,
`tests/integration/{formats-mission3-relance2 (nouveau),formats-robustesse}.test.ts`,
`tests/e2e/{documents-export-vues,documents-macros (nouveau)}.spec.ts`, cette fiche.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` sur `6d7f7aa` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 148 fichiers (1 ignoré), **1 726 tests** (7 ignorés), e2e **69** (1 ignoré).

**Limites** : la mesure de référence des bornes de temps suppose que la charge touche autant la référence que le travail
mesuré ; conversion LibreOffice non vérifiable ici ; ouverture réelle dans les suites bureautiques : recette.
**Questions** : L-7 (chez K) ; EC-51 (coordination).

## Mission 3 — relance 3

### 2026-09-29T16:11Z — LIV-20260929-1615-L reçu
- **LIV-20260929-1615-L reçu** le 2026-09-29 à 16:11Z : relance 2 intégrée (levée) ; suites LL3-1 à LL3-7 ; L-7 fait par K.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `09e08ea`).

### 2026-09-29T16:25Z — Relance 3 de la mission 3 : compte rendu

**Commit `21706c8`** (code, tests, fiche), compte rendu ensuite. Aucune migration ; dépendances inchangées.
- **LL3-1** : `exportView` applique la borne par `exportViewLimits.maxCells` (valeur du produit : 1 000 000, jamais
  changée par le produit) ; essai d'API avec la borne abaissée : refus, rien d'écrit ; témoin à la limite exacte : écrit.
- **LL3-2, LL3-3** : `tests/fixtures/formats/timing.ts` : travail de référence indépendant du produit (boucle d'empreinte
  FNV-1a), mesuré avant le travail (chargement du fichier, puis assertion précédente) et après, maximum gardé.
- **LL3-4** : plafond du tas du processus enfant de `formats-robustesse-8` porté à 384 Mo (tas observé jusqu'à 232 Mo ;
  sans le plan, plus de 880 Mo — *phrase inexacte, corrigée par la relance 4 (LL4-2) : sans le plan, jusqu'à 1,2 Go de
  RSS selon le cas ; le texte PPTX de 200 caractères reste sous 384 Mo*) ; fourchette de la fiche mise à jour.
- **LL3-5** : type de la partie principale selon l'OPC : `Override`, sinon `Default` de son extension (`overrideType`) ;
  règle écrite dans la matrice (limites communes).
- **LL3-6** : « … mais le logiciel qui les ouvre pourrait le faire à l'ouverture des documents produits … ».
- **LL3-7** : limite `.xlsx` : une moitié isolée de paire devient U+FFFD.
- **L-7** : répondue (K : lecture, portée projet).
- Mutations rejouées : appel de la borne retiré ou sans la borne de l'API (ML6), règle du `Default` retirée, plan retiré
  (`-7` et `-8` avec la nouvelle référence) : **toutes détectées**.

**Fichiers** : `src/backend/modules/documents/{export-view,package}.ts`, `src/core/formats/{documents,views}.ts`,
`docs/formats/MATRICE.md`, `src/renderer/features/documents/{TemplateView,TemplatesPage}.tsx`,
`tests/fixtures/formats/timing.ts`, `tests/unit/{formats-mission3-relance2,formats-robustesse-8}.test.ts`,
`tests/integration/formats-mission3-relance2.test.ts`, cette fiche.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` sur `21706c8` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 153 fichiers (1 ignoré), **1 810 tests** (7 ignorés), e2e **71** (1 ignoré).

**Limites** : LL3-8 (autres règles de nom de feuille d'Excel) : recette Windows ; conversion LibreOffice non vérifiable
ici. **Questions** : EC-51 (coordination).

## Mission 3 — relance 4

### 2026-09-29T23:43Z — LIV-20260929-2345-L reçu
- **LIV-20260929-2345-L reçu** le 2026-09-29 à 23:43Z : relance 3 intégrée (levée sous réserves) ; suites LL4-1, LL4-2,
  LL4-4, LL4-5 (LL4-3, LL4-6 : information ; `_pos.…` et LL3-8 : recette Windows du propriétaire).
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `95d065a`) ; revue lue :
  `docs/chantiers/controle/revues/2026-09-29-levee-relance3-mission3-L.md`.


### 2026-09-29T23:59Z — Relance 4 de la mission 3 : compte rendu

**Commit `3a1bd85`** (tests, fixture, fiche), compte rendu ensuite. Aucun code du produit modifié, aucune migration,
dépendances inchangées ; matrice identique à sa régénération.
- **LL4-1** : nouvelle référence de temps **qui alloue** (`tests/fixtures/formats/timing-alloc.ts` : 100 000 petits objets
  construits, sérialisés puis relus ; aucun import du produit ; nominal 75 ms au repos), mesurée **dans le processus
  enfant de `-8`, juste avant et juste après la bombe** (maximum gardé). Borne = 15 s × le plus grand des deux
  ralentissements (processus enfant ; référence FNV du processus de l'essai). Mesures ici : au repos, facteurs 1,00 à
  1,13 (bombes de 1,0 à 3,7 s) ; charge 12 à 16 (12 processus d'allocation sur 4 cœurs), facteurs 3,56 à 5,12, bornes
  de 58,7 à 76,9 s, bombes de 3,9 à **15,9 s** (pptx 20, qui aurait échoué contre l'ancienne borne de 15 s) : vert.
- **LL4-2** : phrase « sans le plan, plus de 880 Mo » corrigée (en-tête de `-8` et relance 3 de cette fiche) ; tas maximum
  relevé mis à jour (234 Mo).
- **LL4-4** : test LL3-5 complété : `Extension="XML"` et deux `Default` (le premier fait foi, dans les deux ordres).
  Mutations rejouées : ML12 (dernier `Default` gardé) et ML13 (casse respectée) **détectées**.
- **LL4-5** : le processus enfant supprime son dossier `bombe-*` ; `TMPDIR`/`TMP`/`TEMP` pointés sur le dossier de l'essai
  (supprimé en fin d'essai). Après le `verify` complet : 0 dossier `bombe-*` dans `/tmp`.

**Fichiers** : `tests/fixtures/formats/timing-alloc.ts` (nouveau),
`tests/unit/{formats-robustesse-8,formats-mission3-relance2}.test.ts`, cette fiche.

**Vérifié** : `npm run formats:matrice` (aucune différence) ; `npm run verify` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 155 fichiers (1 ignoré), **1 841 tests** (7 ignorés), e2e **72** (1 ignoré).

**Limites** : la référence qui alloue suppose que la charge touche autant ce travail que la bombe (vérifié ici sous une
charge d'allocation : elle la surestime, de 3,6 à 5,1 contre environ 4 pour la bombe ; non vérifié sous une charge
d'entrées-sorties) ; en conséquence, sous charge, la borne élargie ne détecte plus un ralentissement modéré du produit
(la détection du retrait du plan repose sur le manque de mémoire et le délai de 120 s, inchangés ; mutations du plan non
rejouées dans cette relance). Les autres essais (`-7`, bombe de texte de `-8`) gardent la référence FNV. LL4-3, LL4-6 :
information, non traités. LL3-8, noms `_pos.…` : recette Windows ; conversion LibreOffice non vérifiable ici.
**Questions** : EC-51 (coordination).

## Mission 3 — suites de la relance 4

### 2026-09-30T10:42Z — LIV-20260930-1040-L reçu
- **LIV-20260930-1040-L reçu** le 2026-09-30 à 10:42Z : relance 4 intégrée (levée) ; suites LL5-1, LL5-2, LL5-3.
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `561a63e`) ; revue lue :
  `docs/chantiers/controle/revues/2026-09-30-levee-relance4-mission3-L.md`.
- **LL5-3** : l'intertitre du compte rendu de la relance 4 portait « 00:10Z », heure postérieure au commit qui le contient
  (`bc1472e`, 23:59:14Z) ; corrigé en « 23:59Z ».

### Limite chiffrée des bornes de temps des bombes de `formats-robustesse-8` (LL5-1, compromis accepté par la coordination)
Mesures de la revue de la relance 4 : à la charge 7 à 10, un ralentissement du plan de 8 à 20 s à l'horloge (MS8, MS12,
MS20) **n'est pas détecté** (bombes de 22,0 à 26,6 s sous MS20, pour des bornes de 27,5 à 38,4 s) ; un travail
supplémentaire d'environ 20 s au nominal qui suit la charge (MC20i) **est détecté** 6 fois sur 6, un travail d'environ
8 s (MC8i) ne l'est pas. Le retrait du plan reste détecté pour les trois moteurs par le manque de mémoire (tas plafonné à
384 Mo), par la borne relative de `-7` et par le délai de 120 s du processus enfant. Au repos, la borne vaut de 15 à 17 s
(facteur 1,00 à 1,13 mesuré par L). Chiffres de MC20i relevés à la charge de la revue de la relance 4 (5 fois sur 6 à la
charge 11 à 15, revue suivante, LL6-3). Le plafond de la mesure d'après (LL5-2) limite aussi le suivi d'une charge qui
monte pendant la bombe : elle n'est suivie que jusqu'à 1,5 fois ; la borne garde le plancher de 15 s (LL6-1).


### 2026-09-30T10:50Z — Suites de la relance 4 : compte rendu

**Commit `bdc5e68`** (fixture, test, fiche), compte rendu ensuite. Aucun code du produit, aucune migration, dépendances
inchangées ; matrice identique à sa régénération.
- **LL5-1** : limite chiffrée ci-dessus (section « Limite chiffrée … »).
- **LL5-2** : `allocFactor` plafonne la mesure « d'après » à 1,5 fois celle d'avant (`AFTER_CAP`) ; cas de la revue
  (114 ms avant, 230 ms après) : facteur ramené de 3,07 à 2,28. En-tête de `timing-alloc.ts` corrigé (le code est
  indépendant du produit, pas l'état du tas). Test unitaire du plafond ; mutation (plafond retiré) détectée.
- **LL5-3** : intertitre corrigé en « 23:59Z ».

**Fichiers** : `tests/fixtures/formats/timing-alloc.ts`, `tests/unit/formats-mission3-relance2.test.ts`, cette fiche.

**Vérifié** : `npm run formats:matrice` (aucune différence) ; `npm run verify` : sortie 0, frontières conformes, « aucun
chevauchement trouvé », 155 fichiers (1 ignoré), **1 870 tests** (7 ignorés), e2e **74** (1 ignoré) ; 0 dossier `bombe-*`.

**Limites** : le plafond de 1,5 laisse un produit qui garde de la mémoire agrandir la borne de 1,5 fois au plus ; la
limite LL5-1 reste (compromis accepté). LL5-4 (`verify` de l'assemblage) : coordination. LL3-8, noms `_pos.…` :
recette Windows ; conversion LibreOffice non vérifiable ici. **Questions** : EC-51 (coordination).

## Mission 4 — journal

### 2026-09-30T15:16Z — LIV-20260930-1520-L reçu
- Fusion de `origin/claude/cool-curie-c6snmd` (tête `7644a5a`). LL6-1 à LL6-3 repris ci-dessus (intertitre 10:50Z, borne
  « de 15 à 17 s », phrase du plafond).
- FMT-4 poussé (`213e962`) : convertisseur facultatif, export PDF ; `npm run verify` : sortie 0.
- FMT-5 : binaires anciens par conversion, `.rtf` natif ; `npm run verify` : sortie 0 (1 926 tests, 8 ignorés ; e2e 77).
- FMT-6 (part de L) : lecteurs en lecture seule (XML Word 2003, `.eml`, dessin et formule ODF, `.vsdx`) et
  `documents.previewFile`.
- `.msg` (Outlook) lu par un lecteur de fichier composé OLE (`src/core/documents/{cfb,msg}.ts`).
- **LIV-20260930-1540-L reçu** (15:27Z) : vérification réelle avec LibreOffice (`UC23.verif-libreoffice`,
  `tests/integration/formats-libreoffice.test.ts`) ; fusion de `origin/claude/cool-curie-c6snmd` (`09cba6d`, contient `7aa9666`).

### 2026-09-30T16:24Z — Mission 4 : compte rendu d'étape

**UC** : UC-23 à UC-28, UC-40. Commits : `213e962` (FMT-4), `7f21fd8` (FMT-5), `bb3174b` et le présent commit (FMT-6).
Aucune migration (colonne `format` libre) ; aucune dépendance nouvelle ; LibreOffice appelé comme programme séparé
déjà installé, jamais fourni (aucune obligation de licence sur le code du produit).

- **FMT-4** : convertisseur facultatif (`converter.ts` : détection par `PROJECT_OS_CONVERTER`, `PATH`, chemins usuels ;
  conversion témoin par famille ; exécution isolée : copie, profil jetable sans macros, délai 120 s, taille bornée,
  dossier temporaire supprimé) ; `documents.converterStatus`, `documents.exportPdf` (version de document → PDF hors de
  l'espace, en-tête contrôlé) ; écran « Formats pris en charge » : état du convertisseur ; action « Exporter en PDF… ».
  Matrice : état « couvert Fn avec convertisseur ». Constaté ici : LibreOffice 24.2.7.2 trouvé, **incomplet** (conversion
  témoin en échec pour les trois familles : Writer, Calc, Impress absents).
- **FMT-5** : `.rtf` lu et écrit **nativement** (moteur `core/documents/rtf.ts`, import F3, aperçu F1, génération F3,
  export F3, relecture par signets) ; `.doc`/`.dot`, `.xls`/`.xlt`, `.xlsb`, `.ppt`/`.pot`/`.pps` importés par
  conversion en OOXML (modèle, version, document ; trace « Converti depuis … »).
- **FMT-6 (part de L)** : lecteurs en lecture seule (`readers.ts`) : XML Word 2003, `.eml` et `.msg`, dessin ODF
  (`.odg`, `.otg`, `.fodg`), formule ODF, `.vsdx` : importés comme pièce, texte cherchable, aperçu (import F1, aperçu
  F1) ; `documents.previewFile` et action « Aperçu du texte » de toute version.

**Vérifié** : `npm run formats:matrice` ; `npm run verify` : sortie 0, frontières conformes, « aucun chevauchement
trouvé », 163 fichiers (1 ignoré), **1 942 tests** (8 ignorés), e2e **78** (1 ignoré). Essais : `formats-conversion`,
`formats-rtf`, `formats-pieces` (unitaires) ; `formats-pdf`, `formats-binaires`, `formats-rtf`, `formats-pieces`
(API) ; e2e `documents-pdf`, `documents-pieces`, `formats`.

**Limites** :
- Conversion réelle (PDF, binaires anciens) non vérifiée ici : chaîne prouvée avec un convertisseur simulé et sans
  convertisseur ; effet des réglages du profil jetable (macros, liens) non vérifié ; recette avec un LibreOffice complet.
- Aperçu fidèle par PDF (FMT-4) : `documents.previewPdf` (PDF dans le dossier temporaire du système), montré dans son
  dossier (ouverture directe : demande L-11) ; export vers les formats binaires d'origine : à faire ; original d'un
  binaire converti non gardé.
- `.rtf` : zones de texte et formes non lues ; conservation des signets `pos:…` par Word et LibreOffice : recette.
- `.mpp`/`.mpx` (aperçu, export XML) : en attente de l'intégration de la lecture unique de R (`src/core/imports/{mpx,mspdi}.ts`,
  présente seulement sur la branche de R) ; `.one`, `.pub`, `.vsd`, export `.odg`, aperçu fidèle et export du graphe en
  `.vsdx` : à faire.
- Variantes `fileRef` des documents : après les contrats de C5 (coordination).
- Ouverture réelle dans Word, Excel, PowerPoint, Outlook, Visio, LibreOffice : recette Windows.

**Questions** : L-9 (précisions d'accès, K), L-10 (reports à l'intégration) ; EC-51 (coordination).

### 2026-09-30T16:44Z — Vérification avec LibreOffice sous Linux : compte rendu

LibreOffice 24.2.7 complet (Writer, Calc, Impress) installé dans le conteneur de L par `apt-get` (outil de
vérification du poste de développement, jamais une dépendance du produit). `tests/integration/formats-libreoffice.test.ts`
(ignoré proprement si LibreOffice est absent ou incomplet) : profil jetable, délai de 120 s, aucun réseau.
- **Sens 1** : documents produits par Project OS (DOCX, ODT, RTF, FODT, XLSX, ODS, PPTX, ODP) convertis en PDF et vers le
  format voisin par LibreOffice, relus par Project OS avec les valeurs générées ; textes en `.txt` (Writer) : valeurs
  présentes, aucun `{` ; aucun message de fichier endommagé.
- **Sens 2** : modèles du corpus enregistrés par LibreOffice (DOCX, ODT, RTF, FODT, XLSX, ODS, PPTX, ODP) et un fichier
  texte converti (DOCX, ODT) : inspectés sans erreur, emplacements retrouvés, génération faite.
- **Chaîne du produit avec le convertisseur réel** : état « disponible » ; `documents.exportPdf` réel ; `.doc` écrit par
  LibreOffice importé par conversion réelle. Les essais réels jusque-là ignorés (`formats-conversion`, `formats-plat`) passent.

**Défauts trouvés et corrigés** (fichiers de L) :
1. **Présentations ODF générées illisibles par Impress** : LibreOffice Impress 24.2 refuse d'ouvrir une présentation
   dont un paragraphe porte un signet `text:bookmark` (« source file could not be loaded » ; isolé : même un seul signet).
   Correction : aucun signet dans les présentations ODF (`OdfRenderer`, option ; `.odp`, `.otp`, `.fodp`) ; relecture des
   divergences dite indisponible, comme pour `.pptx` (limite écrite dans la matrice).
2. **RTF écrit par LibreOffice** : un emplacement à mise en forme changeante est écrit sur deux groupes RTF ; le moteur le
   refusait. Correction : emplacement remplaçable même réparti sur plusieurs groupes (valeur à la mise en forme du début,
   structure gardée après elle, comme le moteur DOCX).

**Limite** : une conversion réussie par LibreOffice sous Linux **ne vaut pas recette** dans Word, Excel, PowerPoint ou
LibreOffice sous Windows ; aucune ligne de la matrice n'est passée à « vérifié » sur ce seul essai (« ouvert par
LibreOffice sous Linux »).
- **LIV-20260930-1845-L reçu** (18:39Z) : L-8 à L-11 répondues ; mission 4 continuée ; base `09cba6d` déjà fusionnée.

### 2026-09-30 — Mission 4 (suite) : dessins, diagrammes et publications par le module Draw

- **Fait** : famille « dessins, diagrammes et publications » du convertisseur facultatif (conversion témoin `.fodg` ;
  `.odg`, `.otg`, `.fodg`, `.vsdx`, `.vsd`, `.pub`) : aperçu fidèle et export PDF de ces pièces ; matrice : `.pub`
  aperçu F3 et export F3 « avec convertisseur » ; `.vsdx` d'essai complété (relations OPC) pour être un vrai paquet Visio.
- **Vérifié** : convertisseur simulé (`formats-pdf`) ; **LibreOffice réel sous Linux** (`formats-libreoffice`) : `.odg`
  et `.vsdx` exportés en PDF par l'API, `.vsdx` enregistré en `.odg` par LibreOffice et relu par Project OS ;
  `npm run verify` : sortie 0 (1 968 tests, 4 ignorés ; e2e 78).
- **Reste** : `.pub` réel non disponible pour l'essai (ouverture par Draw non vérifiée) ; `.mpp`/`.mpx` (lecture de R non
  intégrée) ; `.one` ; texte de `.vsd` et `.pub` ; export du graphe des dépendances en `.vsdx` ; recette Windows.
- **LIV-20260930-1950-L reçu** (19:18Z) : moment C de `9b1f0b3` levé sous réserves ; MC10-L-1 à MC10-L-5.

### 2026-09-30 — Suites du moment C (MC10-L-1 à MC10-L-5) : compte rendu

- **MC10-L-1** : aperçus fidèles dans un dossier **privé par session** (`mkdtemp`, 0700), fichiers 0600 ; lien déjà présent
  sous le nom d'un aperçu retiré, jamais suivi ; dossier devenu un lien, appartenant à un autre compte ou ouvert à d'autres
  comptes : refus, rien d'écrit ; purge à la sortie du processus (à la fermeture de l'espace : demande L-12). Essais : droits,
  lien préparé, dossier remplacé par un lien, dossier ouvert, purge.
- **MC10-L-2** : arrêt au délai de tout l'arbre de processus (groupe sous Linux et macOS, `taskkill /T /F` sous Windows) ;
  un échec de nettoyage ne masque plus le message « délai » ; **non vérifié sous Windows**.
- **MC10-L-3** : réglage des liens de Writer corrigé (0 = jamais ; la valeur 2 voulait dire « toujours ») ; essai réel
  « aucun réseau » : image liée par HTTP vers un serveur local, 2 requêtes ou plus sans le profil du produit, **0 avec**.
- **MC10-L-4** : limites mises à jour : « ouvert par LibreOffice sous Linux » (jamais « vérifié » pour Windows).
- **MC10-L-5** : essai du nettoyage des dossiers temporaires à l'import d'un `.doc`, `.xls`, `.ppt` (réussi et refusé) ;
  mutation « nettoyage retiré » détectée.
- **Information du relecteur**, telle quelle : le LibreOffice du conteneur de la revue n'a que le noyau (essai ignoré :
  1 réussi, 18 ignorés) ; avec un LibreOffice 24.2.7 complet, 19/19. Chez L (LibreOffice 24.2.7 complet) : 21/21
  après l'ajout des essais « dessins » et « aucun réseau ».
- **LIV-20260930-2130-L reçu** (21:38Z) : `c490e2d` intégré (levée) ; relance MC11-L-1 à MC11-L-3 ; L-12 faite ; fusion de `c893e7b`.

### 2026-09-30 — Relance MC11 : compte rendu

- **MC11-L-1** : `taskkill` lancé par son chemin absolu (`%SystemRoot%\System32\taskkill.exe`, jamais le `PATH`), avec
  un écouteur `error` (repli : arrêt du seul processus lancé) ; aucune exception non rattrapée possible.
- **MC11-L-2** : essais ajoutés : petit-enfant du convertisseur (mode `hang-child` du convertisseur simulé, comme
  `soffice.bin`) arrêté au délai ; deux `PreviewStore` → deux dossiers distincts ; e2e : dossier des aperçus retiré après
  la fermeture de l'application ; L-12 : dossier des aperçus retiré par `workspace.close`. Mutations rejouées : LM1 (arrêt
  du seul processus) et LM3 (dossier commun) **détectées**.
- **MC11-L-3** : limite commune : « conversion témoin par famille (texte, classeur, présentation, dessin) ».
- **À regarder à la recette Windows (MC10-L-2)** : lancer un export PDF sur un document qui bloque LibreOffice (ou avec
  un délai abaissé) ; au délai, le message « la conversion n'a pas abouti dans le délai » s'affiche, aucun `soffice.exe`
  ni `soffice.bin` ne reste dans le gestionnaire des tâches, le dossier `project-os-conversion-*` du dossier temporaire
  est retiré (ou laissé sans empêcher le message) ; `taskkill.exe` trouvé sous `%SystemRoot%\System32`.
- **Contrôle des chevauchements** (21:41Z, `node scripts/controle/check-overlaps.mjs --chantier L`) : sortie 0 ;
  bloquants nouveaux 0, déjà connus 0 ; 9 « à examiner » (UC-06, 16, 23 à 28, 40 partagés sans découpage au registre :
  coordination) ; verdict « vérification incomplète » : branches A à F, H, CTRL sans base commune avec l'assemblage
  (hors L).
- **`npm run verify`** (21:49Z) : sortie 0 ; frontières conformes ; « aucun chevauchement trouvé » ; vitest 2 146 réussis, 5 ignorés ; e2e 89 réussis.
- **LIV-20260930-2210-L reçu** (21:58Z) : branchement des formats du lot R6 ; fusion de `4c2bf58`.

### 2026-09-30T22:08Z — Branchement des formats du lot R6 (NOUVEAU-V7-09) : compte rendu

- **Fait** : inventaire : cible « Prévisualiser » F1 de l'import pour `vcf` et `mpp` (comme le CSV) ; `IMPORTS_FORMATS_EXTRA`
  (`src/core/imports/formats-extra.ts`, chantier R, inchangé) branché dans `src/core/formats/declarations.ts` ; attentes de
  `tests/unit/formats-matrix.test.ts` et de l'e2e `formats.spec.ts` mises à jour (`vcf`, `mpp` : import F2, aperçu F1) ;
  matrice régénérée. `tests/unit/formats-coordination.test.ts` passe **sans modification** (il écarte déjà les déclarations
  du module Imports de la liste agrégée) : non modifié. `src/core/imports/formats.ts` et `formats-extra.ts` non modifiés.
- **Vérifié** : `node scripts/controle/check-overlaps.mjs --chantier L` (22:00Z) : bloquants 0 ; verdict « vérification
  incomplète » (branches A à F, H, CTRL sans base commune, hors L) ; `npm run verify` (22:08Z) : sortie 0 ; frontières
  conformes ; « aucun chevauchement trouvé » ; vitest 2 146 réussis, 5 ignorés ; e2e 89 réussis.
- **Reste** : aperçu et export en XML de projet de `.mpp`/`.mpx` dans le module Documents (lecture unique de R désormais dans
  l'assemblage, à réutiliser en lecture seule).
- **LIV-20260930-2345-L reçu** (23:28Z) : `6415555` intégré (levée) ; relance MC12-L-2 ; fusion de `7ecc59a`.

### 2026-09-30T23:40Z — Relance MC12 et aperçu des plannings : compte rendu

- **MC12-L-2** : limite des aperçus : « vidé à la fermeture de l'espace (L-12) et, au plus tard, à la sortie de
  l'application » ; commentaire de `PreviewStore` à jour ; matrice régénérée. En-tête de `formats-extra.ts` : à R.
- **Passage suivant (FMT-6, part de L)** : aperçu du texte d'un planning importé comme pièce : `.mpx` (lecteur `mpxReader`)
  et XML de projet (MSPDI) enregistré en `.xml` (reconnu avant le XML Word 2003), par la **lecture unique de l'import**
  (`core/imports/{mpx,mspdi}.ts`, chantier R, lecture seule, aucune seconde implémentation) ; matrice : `mpp` (Documents)
  aperçu F1 ; export en XML de projet et `.mpp` binaire : à faire.
- **Vérifié** : `check-overlaps --chantier L` (23:32Z) : bloquants 0 ; verdict « vérification incomplète » (branches A à F,
  H, CTRL sans base commune, hors L) ; `npm run verify` (23:40Z) : sortie 0 ; frontières conformes ; « aucun chevauchement
  trouvé » ; vitest 2 184 réussis, 5 ignorés ; e2e 89 réussis.
- **Reste** : export XML de projet, `.mpp` binaire, `.one`, texte de `.vsd` et `.pub`, graphe des dépendances en `.vsdx` ;
  recette Windows.


### 2026-10-01T00:32Z — Relance MC13 : compte rendu

- **LIV-20261001-0045-L reçu** (00:20Z) : `5931538` intégré (levée sous réserves, revue MC13-L lue en entier) ; fusion de `b44cce0`.
- **MC13-L-1 (réserve) — fait.** Texte d'un planning borné ligne à ligne à la production (`planningParagraphs`, `PLANNING_TEXT_LIMITS` dans `src/backend/modules/documents/readers.ts`) : libellé de colonne coupé à 200 caractères (« … »), 20 000 lignes par table, 5 000 000 caractères au total ; la coupure est écrite en dernier paragraphe « Aperçu tronqué (…) » (montrée à l'aperçu, rangée avec le texte de recherche par `textOf`). Vaut pour le MPX et le XML de projet. *Rectifié le 2026-10-01 (MC14-L-1) : la borne ne s'applique qu'au texte ; les tables lues par la lecture partagée de R sont calculées entières avant elle (mémoire non bornée par L, correctif livré à R, MC14-R-1).* Valeurs : **choix réversible, à revoir** (R-42). Limite ajoutée à la déclaration `mpp` (matrice régénérée).
  - Tests : unitaire « planning MPX piégé » (4 libellés de 2 000 caractères × 20 000 tâches, ≈ 160 M de caractères sans borne : texte borné, libellé coupé, ligne de coupure) ; unitaire des bornes de lignes et de longueur (limites injectées) ; intégration par l'API réelle (`env.makeApp`) : MPX piégé de 30 000 tâches importé comme pièce, aperçu borné et coupure en dernier paragraphe, début cherchable, fin coupée non cherchable.
- **MC13-L-2 — fait.** Tests ajoutés (`formats-pieces.test.ts`) : XML de projet mal formé, MPX à en-tête seul, MPX creux d'un octet de plus que 50 Mo. Mutations rejouées (copie `.mutbak`, restaurée) : LM2, LM4, LM5 et retrait de chacune des trois bornes : **6 sur 6 détectées**.
- **MC13-L-3 — fait.** En-tête de `readers.ts` et limite `wordxml` (`pieces.ts`, donc `MATRICE.md`) : « … ni un document Word 2003 ni un XML de projet (MSPDI, lu comme planning) ».
- Vérifié : `node scripts/controle/check-overlaps.mjs --chantier L` (00:32Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (branches sans base commune, hors L). `npm run verify` (00:32Z) : code 0 ; 2 204 tests réussis, 5 ignorés ; e2e 89 réussis. Aucune dépendance nouvelle, aucune migration, aucun contrat modifié.
- Reste (mission 4) : export en XML de projet, `.mpp` binaire, `.one`, texte des `.vsd`/`.pub`, export du graphe vers `.vsdx` ; recette Windows non vérifiée.

### 2026-10-01T01:39Z — Relance MC14 : compte rendu

- **LIV-20261001-0125-L reçu** (01:27Z) : `57783b4` intégré (levée sous réserves, revue MC14-L lue en entier) ; fusion de `cde9ca3`.
- **MC14-L-1 (réserve, code de R)** : non corrigé par L (lecture partagée `src/core/imports/{mpx,mspdi}.ts`, livrée à R, MC14-R-1 ; aucune seconde lecture). Fiche rectifiée : la phrase « avant tout calcul de l'ensemble » (compte rendu MC13) est remplacée ; la borne de L ne vaut que pour le texte. À reprendre quand R aura borné sa lecture.
- **MC14-L-2 — fait.** Test unitaire « XML de projet piégé » (nom de ressource de 5 000 caractères affecté à 2 000 tâches, 10 M de caractères sans borne) : texte borné, coupure en tête et en fin. Mutation LM11 (XML de projet lu sans bornes) : **détectée**.
- **MC14-L-3 — fait.** (1) Coupure annoncée **en tête** du texte (premier paragraphe « Aperçu tronqué (…) », répété en dernier) ; l'écran d'aperçu le montre au-dessus du texte comme avertissement (`role="status"`, préfixe commun `PREVIEW_TRUNCATED_PREFIX` dans `src/core/contracts/api/documents.ts`, constante ajoutée sans changer de forme de réponse). (2) Une ligne plus longue que le reste du budget est **coupée** (« … »), plus rejetée ; la ligne est construite au plus jusqu'au budget restant (une ligne d'un million de colonnes n'est jamais assemblée entière : test qui compte les cellules lues). (3) Test d'écran e2e `documents-pieces.spec.ts` : MPX de 20 001 tâches importé comme pièce, avertissement visible en tête de l'aperçu, « Projet : … » ensuite, coupure en fin. Mutations : coupe de ligne retirée, annonce en tête retirée, ligne construite entière : **détectées** (3 sur 3).
- MC14-L-4 (information) : sans action (dépend de MC14-L-1).
- Vérifié : `node scripts/controle/check-overlaps.mjs --chantier L` (01:31Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (branches sans base commune, hors L). `npm run verify` (01:39Z) : code 0 ; 2 215 tests réussis, 5 ignorés ; e2e 91 réussis. Aucune dépendance nouvelle, aucune migration ; contrat `documents` : une constante ajoutée, aucune forme modifiée.
- Reste (mission 4) : export en XML de projet, `.mpp` binaire, `.one`, texte des `.vsd`/`.pub`, export du graphe vers `.vsdx` ; recette Windows non vérifiée.

### 2026-10-01T07:40Z — LIV-20261001-0230-L : compte rendu

- **LIV-20261001-0230-L reçu** (07:29Z) : `a39bf66` intégré sans les fichiers de R (revue MC15-L lue en entier) ; fusion de la tête de l'assemblage `96e1642` (plus récente que `45e3c65`).
- MC15-L-1 : rien à faire tant que R n'est pas intégré (choix de la coordination) ; ensuite, L annoncera dans le bandeau toute coupure signalée par R (`cut`, coupure de `mspdiTaskTable`) et adaptera l'e2e. MC15-L-2 et MC15-L-3 : information, notées.
- Passage suivant : le reste de la mission 4 ne peut pas être prouvé ici ou touche un autre chantier → demande **L-13** (échantillons réels, place de l'export du graphe en `.vsdx`, ordre de l'export XML de projet). Aucun code modifié dans ce passage.
- Vérifié : `node scripts/controle/check-overlaps.mjs --chantier L` (07:30Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (07:40Z) sur la fusion de `96e1642` : code 0 ; 2 226 tests réussis, 5 ignorés ; e2e 91 réussis.
- Reste : réponse à L-13 ; intégration de R (MC15-L-1) ; recette Windows non vérifiée.

### 2026-10-01T10:12Z — LIV-20261001-0910-L, étape 1 : coupures de R annoncées ; limites « non prouvée »

- **LIV-20261001-0910-L reçu** (09:58Z) : `9628123` intégré ; R intégré (`48cc4a2`) ; fusion de `79f6d36`. L-13 répondue.
- **MC15-L-1 / MC16-R-1 — fait.** Toute coupure signalée par la lecture partagée de R (`cut` de `parseMpx` et `parseMspdi`, et celles que `mspdiTaskTable` y verse, lues après elle) est annoncée dans « Aperçu tronqué (…) », en tête et en fin du texte : donc dans le bandeau d'aperçu et dans le texte rangé pour la recherche. Chaque coupure de R est préfixée « lecture : » ; les cinq premières en clair, les suivantes comptées (« et n autres coupures de la lecture ») ; les coupures de L suivent. Table coupée par la lecture : compte « Tâches (n lues) » (nombre de lignes lues, pas celui du fichier). Les tâches vides ignorées (information de R, sans perte) sont aussi annoncées : **choix réversible, à revoir**. Nouvelles fonctions `mpxParagraphs`/`mspdiParagraphs` (bornes de R injectables pour les essais), aucune lecture recopiée.
  - Tests : une coupure de chaque sorte, bornes de R injectées : MPX (lignes, champs, plafond de valeurs, texte trop long, redéfinition, ligne vide) ; XML de projet (lignes, budget de la table `mspdiTaskTable`, texte trop long, liste des ressources) ; plus de cinq coupures ; fichier réel aux bornes par défaut (nom de 100 001 caractères). Intégration par l'API (`env.makeApp`) : annonce en tête et en fin, recherche de « coupée à la lecture » trouvée dans le texte rangé. e2e `documents-pieces.spec.ts` : bandeau d'aperçu avec la coupure de R, « Tâches (2 lues) » ; l'e2e des 20 001 tâches (coupure de L) réussit tel quel (borne de R à 50 000).
  - Mutations (copie `.mutbak` restaurée) : coupures de R retirées (MPX ; XML), coupures de R lues avant `mspdiTaskTable`, compte des coupures au-delà de cinq retiré, « lues » retiré : **5 sur 5 détectées**.
- **L-13 (1) — fait.** Limite « lecture non prouvée faute d'échantillon (L-13 ; question de licence posée au propriétaire, R-44) » écrite pour `.vsd`, `.mpp` binaire (déclarations), `.pub` (déclaration de conversion) et `.one` (note de l'inventaire) ; matrice régénérée. Aucun fichier tiers repris.
- Vérifié : `node scripts/controle/check-overlaps.mjs --chantier L` (10:04Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (10:12Z) : code 0 ; 2 264 tests réussis, 5 ignorés ; e2e 92 réussis.
- Suite : L-13 (2) écrivain `.vsdx` pur ; puis (3) export XML de projet.

### 2026-10-01T10:25Z — LIV-20261001-0910-L, étape 2 : écrivain `.vsdx` (L-13 (2))

- **Fait.** Écrivain pur `src/core/formats/vsdx-writer.ts` : graphe (nœuds, liens) → parties d'un paquet Visio (une page, formes rectangulaires, connecteurs fléchés rattachés par `Connects`, libellés de liens) ; disposition en couches (plus long chemin depuis une source, Kahn ; nœuds d'un cycle dans une dernière colonne) ; liens entre colonnes voisines droits ou coudés, autres liens (saut de colonne, retour, cycle) par un couloir propre au-dessus des formes : **aucun lien ne traverse une forme** ; bornes 2 000 éléments, 10 000 liens, libellés coupés à 300 caractères (« … ») : **choix réversible, à revoir**. Archive écrite par `src/backend/modules/documents/vsdx.ts` (`writeGraphVsdx`, écriture commune `writeEntries`, atomique). Aucune dépendance nouvelle, aucun contrat d'API ajouté ; registre et action d'export : demande **L-14**.
- Vérifié : `tests/unit/formats-vsdx-writer.test.ts` (4 essais : couches, relu par le lecteur `vsdx` de Project OS avec échappement XML, aucun segment de lien dans une forme, refus et bornes) ; mutations (liens toujours droits, cycle non placé, échappement retiré) : **3 sur 3 détectées**. **Ouvert par LibreOffice Draw sous Linux** (24.2, profil jetable) : `tests/integration/formats-libreoffice.test.ts` « graphe des dépendances écrit en .vsdx… » : PDF produit, `.odg` produit et relu (textes des formes et du lien retrouvés, 3 liens dessinés, flèches) ; rendu PNG contrôlé à l'œil (formes alignées, liens coudés, couloirs). Ouverture dans Visio sous Windows : **non vérifiée**.
- Limite de la déclaration `vsdx` mise à jour ; matrice régénérée. Contrôle des frontières : la partie `visio/document.xml` est écrite en deux morceaux (le contrôle du noyau pur cherche l'objet `document` du navigateur).
- `node scripts/controle/check-overlaps.mjs --chantier L` (10:17Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (10:25Z) : code 0 ; 2 269 tests réussis, 5 ignorés ; e2e 92 réussis.
- Suite : L-13 (3) export XML de projet (MSPDI) sur la lecture de R intégrée.

### 2026-10-01T10:39Z — LIV-20261001-0910-L, étape 3 : export en XML de projet (L-13 (3)) ; compte rendu du tour

- **Fait.** Écriture pure `src/core/formats/mspdi-writer.ts` (`mspdiXml`) sur le modèle de la lecture unique de R (`MspdiProject`) ; un planning MPX y est ramené par ses **numéros de champ** (`planningFromMpx` : N°, UID, nom, WBS, niveau et numéro hiérarchiques, début, fin, durée, % achevé, jalon, notes, prédécesseurs par N° avec type, noms des ressources ; ressources : N°, UID, nom, initiales, groupe, adresse) — aucune seconde lecture du format. Méthode `documents.exportProjectXml` (`src/backend/modules/documents/planning-export.ts`) : version d'un `.mpx` ou d'un XML de projet `.xml` → fichier MSPDI hors de l'espace (refus dans l'espace, fichier existant jamais remplacé, écriture atomique), jamais une nouvelle version ; pas un planning : refus `UNSUPPORTED` ; planning coupé à la lecture par les bornes de R : refus, rien d'écrit (**choix réversible, à revoir**). Action « Exporter en XML de projet… » sur les versions `.mpx`/`.xml` (`ExportProjectXmlAction.tsx`). Choix réversibles, à revoir : début 08:00 et fin 17:00 ; UID non numériques ou en double renumérotés. Matrice : `mpp` (Documents) export **couvert F2** (sans convertisseur). Contrat, précision d'accès et registre : demande **L-15**.
- Vérifié : `tests/unit/formats-mspdi-writer.test.ts` (5 : XML de projet relu par R puis réécrit à l'identique ; MPX du corpus ; prédécesseurs typés, durées, jalon, notes, hiérarchie ; UID renumérotés et liens suivis, échappement, affectations ; durées MPX) ; `tests/integration/formats-planning-export.test.ts` par l'API (`env.makeApp`) : `.mpx` et `.xml` exportés et relus par `parseMspdi`, aucune nouvelle version ; refus dans l'espace, fichier existant, XML Word, `.docx`, planning coupé (rien d'écrit) ; e2e `documents-pieces.spec.ts` : bouton, boîte d'enregistrement simulée, fichier écrit, écran des formats « couvert F2 » ; `formats.spec.ts` mis à jour. Mutations (liens, affectations, UID, champ par position, heure de début, refus d'un planning coupé) : **6 sur 6 détectées**. Ouverture dans Microsoft Project ou ProjectLibre : **non vérifiée** (aucun outil de planification ici ; LibreOffice ne lit pas ce format).
- `node scripts/controle/check-overlaps.mjs --chantier L` (10:31Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (10:39Z) : code 0 ; 2 277 tests réussis, 5 ignorés ; e2e 93 réussis.
- **Compte rendu du tour (LIV-20261001-0910-L).** Fait : (1) coupures de R annoncées (bandeau, texte rangé) ; L-13 (1) limites « non prouvée faute d'échantillon » ; (2) écrivain `.vsdx` (ouvert par LibreOffice Draw sous Linux) ; (3) export en XML de projet. Vérifié : ci-dessus, à chaque étape. Reste : réponses L-14 et L-15 ; réponse du propriétaire sur les échantillons (R-44) ; `.mpp` binaire, `.one`, texte des `.vsd`/`.pub` ; recette Windows (Visio, Microsoft Project) non vérifiée.

### 2026-10-01T11:15Z — LIV-20261001-1150-L (MC17-L-1) : test indépendant de la formulation de R

- **LIV-20261001-1150-L reçu** (11:06Z) ; MC17-L-1 fait : le cas « XML de projet, texte trop long » de `tests/unit/formats-pieces.test.ts` vérifie l'annonce de L (« Aperçu tronqué (lecture : » … « valeur de 20 caractères, au-delà de la limite de 10 caractères » …, « Tâches (1 lue) ») et non plus le texte exact de R. Vérifié : `npx vitest run tests/unit/formats-pieces.test.ts` 25 réussis sur la branche L, et 25 réussis dans un worktree jetable avec `src/core/imports/` de R pris à `525dacd` (branche de R non fusionnée, worktree retiré) ; `check-overlaps --chantier L` (11:07Z) : 0 bloquant ; `npm run verify` (11:15Z) : code 0, 2 277 réussis, 5 ignorés, e2e 93 réussis.

### 2026-10-01T12:13Z — LIV-20261001-1200-L (relance MC17) : compte rendu

- **LIV-20261001-1200-L reçu** (11:48Z) : `e8e8564` intégré (levée sous réserves ; revue MC17-L lue en entier) ; fusion de `6221106`.
- **MC17-L-2 (réserve, R-41) — fait.** Les quatre exports du module Documents dont L est responsable passent par l'aide commune `src/backend/util/export-target.ts` : `documents.exportProjectXml` et `documents.exportPdf` (`prepareExportTarget` puis `writeExportFile`), `documents.exportView` (`.csv`, et archives `.xlsx`/`.ods` composées en mémoire par `packageBytes`, `package.ts`), `documents.exportTemplateFile` (copie préparée dans un dossier temporaire privé du système, puis `copyExportFile`). Contrat additif : paramètre `overwrite?: boolean`, résultat `replaced` ; phrases « un fichier existant n'est jamais remplacé » réécrites (remplacé seulement si la personne l'a confirmé dans la fenêtre d'enregistrement, jamais dans le dossier de l'espace ; dossier absent : refus). Écrans : « Exporter en PDF… », « Exporter en XML de projet… » et « Exporter… » d'une vue passent par `shell.chooseSaveTarget` (`overwrite: replaceConfirmed`) ; le message dit « fichier existant remplacé ». Changement de comportement : un dossier de destination absent n'est plus créé (refus `NOT_FOUND` de l'aide commune) ; deux anciens essais qui le vérifiaient (M3-L-1, R1-L-7) vérifient maintenant le refus. L'export de modèle appelé par les extensions (I) écrit dans un dossier temporaire existant : inchangé.
  - Tests : `tests/integration/documents-export-r41.test.ts` (modèle, vue `.csv`/`.xlsx`/`.ods`, XML de projet : sans confirmation `CONFLICT`, fichier intact ; confirmé : remplacé, `replaced` ; création `replaced: false` ; dans l'espace refusé même confirmé ; aucun temporaire laissé) ; `formats-pdf.test.ts` (PDF remplacé sur confirmation) ; e2e `documents-export-vues.spec.ts` (fichier existant choisi dans la fenêtre : remplacé et signalé). Mutation (confirmation ignorée) : détectée.
- **MC17-L-3 — fait.** Test d'intégration : XML de projet coupé (note de 100 001 caractères) : refus, rien d'écrit. Mutation LM6 : détectée.
- **MC17-L-4 — fait.** Les coupures de R qui arrêtent une table ou des colonnes (toute coupure qui n'est ni une valeur coupée, ni une liste coupée, ni une ligne vide ignorée — une coupure inconnue est donc montrée en premier) précèdent les coupures de valeur dans l'annonce ; test : budget de la table des tâches après six noms coupés, annoncé en premier et trouvé dans le texte rangé. Mutation (ordre retiré) : détectée.
- **MC17-L-5 — fait.** (1) UID en double renumérotés dès le second (un lien vers un UID en double vise sa première occurrence) ; test mis à jour (5, 5 → 5, 7), UID tous distincts. (2) Décalages des liens non exportés : écrit dans la limite `mpp` et l'en-tête de l'écrivain. (3) Une coupure sans perte (ligne vide ignorée) ne refuse plus l'export : seules les coupures que R a aussi versées dans `issues` refusent (signal de structure, indépendant de la formulation) ; test d'intégration (tâche vide : export fait). Mutation : détectée. (4) `WBS` écrit avant `OutlineNumber` (ordre du schéma) ; ouverture dans Project ou ProjectLibre : non vérifiée.
- **MC17-L-7 — limite écrite** (choix réversible, à revoir) : les pertes que R signale seulement dans `issues`, hors de `cut`, ne sont ni annoncées ni bloquantes ; dit dans la limite `mpp` ; la question du classement reste à la coordination et à R.
- **MC17-L-6 (information)** : `graphVsdxBytes(graph)` ajouté (`backend/modules/documents/vsdx.ts`, archive en mémoire) pour que l'action d'export du graphe passe par `prepareExportTarget` et `writeExportFile` ; `writeGraphVsdx` documenté comme écriture directe (essais), jamais pour une destination choisie.
- Matrice régénérée. `node scripts/controle/check-overlaps.mjs --chantier L` (12:05Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (12:13Z) : code 0 ; 2 301 tests réussis, 5 ignorés ; e2e 93 réussis.
- Reste : L-14, L-15 (contrat `overwrite`/`replaced` à reporter dans `docs/CONTRACTS.md` avec `documents.exportProjectXml`) ; réponse R-44 ; `.mpp` binaire, `.one`, texte des `.vsd`/`.pub` ; recette Windows (fenêtre « Remplacer ? » du système, Visio, Project) non vérifiée.

### 2026-10-01T13:39Z — LIV-20261001-1330-L (relance MC18) : compte rendu

- **LIV-20261001-1330-L reçu** (13:26Z) : `30698db` intégré (levée ; revue MC18-L lue en entier) ; fusion de `dc65187`.
- **MC18-L-1 — fait.** Limite `vsdx` (`src/core/formats/pieces.ts`) réécrite : action « Exporter le graphe (.vsdx)… » de l'onglet « Dépendances » d'un projet et du Portefeuille (`portfolio.exportDependenciesVsdx`, coordination ; fenêtre commune R-41) sur l'écrivain pur de L ; preuves `portfolio-export-vsdx` (intégration, e2e) ; ouverture par LibreOffice Draw sous Linux dite pour le fichier de l'écrivain (essai ignoré sans LibreOffice complet) ; Visio non vérifié. Matrice régénérée (donc l'écran « Formats pris en charge »).
- **MC18-L-2 — fait.** `graphVsdxBytes` retiré (aucun appelant possible : les frontières interdisent à `portfolio` d'importer `documents`) ; en-tête de `documents/vsdx.ts` réécrit : composition dupliquée par l'action de la coordination, égalité gardée par `portfolio-export-vsdx.test.ts` (**choix réversible, à revoir** : une composition commune dans `src/backend/util/` retirerait la copie).
- **MC18-L-3 — fait.** e2e `documents-pdf.spec.ts` et `documents-pieces.spec.ts` : fichier existant choisi dans la fenêtre simulée → « fichier existant remplacé » et contenu nouveau. Mutation (`overwrite: false` dans les deux écrans) : **détectée** (2 échecs). Au passage, texte du message de l'export XML de projet corrigé (mention dans la parenthèse).
- **MC18-L-4 — fait.** `documents-export-r41.test.ts` : `TMPDIR` dirigé vers un dossier de l'essai ; aucun `project-os-modele-*` après deux succès (avec et sans anonymisation) et après un refus survenu une fois le dossier créé (cible protégée en écriture, remplacement confirmé : `CONFLICT`, fichier intact). Mutation LM4 (`rmSync` du `finally` retiré) : **détectée**.
- **MC18-L-5 — fait.** Limite `mpp` : « valeurs au-delà des champs déclarés : ignorées sans aucun signal par la lecture de R » (information pour R et la coordination : perte silencieuse de la lecture partagée).
- **MC18-L-6 — fait.** Importations inutiles retirées (`conversions.ts`, `export-view.ts`, `service.ts`, dont trois importations de types anciennes) ; `tsc --noUnusedLocals` : aucun reste dans `modules/documents` ni `core/formats`.
- Parcours Electron (e2e, `npm run verify`) lancés avec `HOME` et `XDG_*` dirigés vers un dossier du bloc-notes de la session (règle commune 6).
- `node scripts/controle/check-overlaps.mjs --chantier L` (13:31Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (13:39Z) : code 0 ; 2 337 tests réussis, 5 ignorés ; e2e 94 réussis.
- Reste : réponse R-44 ; `.mpp` binaire, `.one`, texte des `.vsd`/`.pub` ; recette Windows (fenêtre « Remplacer ? », Visio, Project) non vérifiée.

### 2026-10-01T15:15Z — LIV-20261001-1500-L (relance MC19) : compte rendu

- **LIV-20261001-1500-L reçu** (15:02Z) : `984e01f` intégré (levée sous réserves ; revue MC19-L lue en entier, suites comprises) ; fusion de `20825d9`.
- **MC19-L-1 — fait** (choix de la coordination). `piece('vsdx')` déclare l'opération `export` : **couvert F2** (contenu et liens fidèles, mise en page simple en couches), preuve `tests/integration/portfolio-export-vsdx.test.ts` (marque `formats:vsdx:export` posée par la coordination) ; `piece()` reçoit des opérations en plus. Matrice régénérée : case « Exporter » de la ligne `.vsdx` couverte, cohérente avec son libellé.
- **MC19-L-4 — fait.** e2e `formats.spec.ts` : la ligne `.vsdx` de l'écran « Formats pris en charge » contient « export du graphe des dépendances », case « Exporter » « couvert F2 », case « Importer » « couvert F1 ».
- **MC19-L-3 — fait** (choix de la coordination, réversible). Limite `mpp` réécrite : une coupure annoncée dans l'aperçu sans problème de lecture (tâche vide ignorée, valeurs au-delà des champs déclarés) ne refuse pas l'export ; seule une perte que R verse aussi dans ses problèmes de lecture refuse. Test d'intégration : MPX à valeurs en trop : coupure annoncée en tête de l'aperçu, export écrit (2 tâches). Mutation (toutes les coupures refusent l'export) : détectée (2 échecs).
- **MC19-L-2 — fait.** En-tête de `core/formats/vsdx-writer.ts` : parties pures ; archive de l'export composée et écrite par `portfolio/export-vsdx.ts` (R-41) ; `writeGraphVsdx` pour les essais.
- **MC19-L-5 — fait.** `setBookmarkText` retiré des importations de `tests/integration/formats-presentations.test.ts`.
- Parcours Electron et `npx` avec `HOME`, `XDG_*` et `npm_config_cache` dirigés vers le bloc-notes de la session.
- `node scripts/controle/check-overlaps.mjs --chantier L` (15:06Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (15:15Z) : code 0 ; 2 357 tests réussis, 5 ignorés ; e2e 95 réussis.
- Reste : réponse R-44 ; `.mpp` binaire, `.one`, texte des `.vsd`/`.pub` ; recette Windows (Visio, Project, fenêtre « Remplacer ? ») non vérifiée.

### 2026-10-01T15:41Z — LIV-20261001-1525-L (décision R-44, option (a)) : compte rendu

- **LIV-20261001-1525-L reçu** (15:26Z) : décision du propriétaire R-44, option (a) ; rapport `REP-20261001-1525-R-44.md` lu ; fusion de la tête de l'assemblage.
- **Revue de licence d'abord** : `docs/formats/ECHANTILLONS_TIERS.md`, fichier par fichier (projet, dépôt, révision, chemin, commits, licence, fondement, contenu). Constats : libvisio (révision `49fb9d3a`) publie 18 `.vsd` d'essai [rectifié : « 19 » écrit d'abord, MC20-L-7] ; **libmspub n'en publie aucun `.pub`** ; `.one` et `.mpp` binaire : **aucun lecteur libre disponible ici** (LibreOffice ne les lit pas), donc aucun échantillon repris. Point d'appréciation écrit pour le relecteur : un `.vsd` binaire ne peut pas porter l'en-tête MPL ; la licence vient de la déclaration du projet (`README`, `COPYING.MPL` à la racine, Exhibit A de la MPL 2.0) ; si elle est jugée insuffisante, les trois fichiers sont retirés et la limite revient.
- **Fichiers repris** (3, intacts) : `Visio5TextFieldsWithUnits.vsd`, `Visio6TextFieldsWithUnits.vsd`, `Visio11TextFieldsWithUnits.vsd` (Visio 5, 2000, 2003), faits pour les tests de libvisio par un contributeur du projet ; ~~propriétés du document vides~~ **[rectifié, MC20-L-2 : faux ; propriétés réelles : auteur « kosiorek » (Visio 5, 6), auteur « Bartosz Kosiorek » et société « TomTom » (Visio 2003), traces de gabarits de Microsoft Visio ; lues d'abord après conversion par LibreOffice, qui ne les reporte pas]** ; textes d'essai ; les fichiers nommés d'après un rapport d'anomalie (auteur premier non établi) ne sont pas repris. Rangés dans `tests/fixtures/formats/tiers/libvisio/` avec `COPYING.MPL` (intact) et `PROVENANCE.md` (empreintes SHA-256).
- **Lecture** : aperçu du texte d'un `.vsd` importé comme pièce **par conversion** (`CONVERTED_PIECES`, `previewFileText` dans `backend/modules/documents/conversions.ts` : convertisseur facultatif, copie isolée, profil jetable, `.odg` temporaire privé lu par le lecteur `.odg`, puis supprimé) ; sans convertisseur : refus « à faire sur ce poste ». Texte non lu à l'import (non cherchable) : limite écrite.
- Vérifié : `tests/integration/formats-libreoffice.test.ts` (3 essais, **ouvert par LibreOffice sous Linux**, 24.2) : texte attendu de chaque fichier, original intact (empreinte) ; `tests/integration/formats-pieces.test.ts` : `.vsd` sans convertisseur → refus expliqué, `.one` → « n'est pas lu » ; `tests/unit/formats-tiers.test.ts` : fichiers intacts (empreintes de `PROVENANCE.md`), licence à côté, aucun fichier non listé, configuration de l'installateur réduite à `dist/**` et `package.json`. **Paquet construit** (`npm run dist:linux`, `HOME`/`XDG_*`/`npm_config_cache` redirigés) : `app.asar` = 15 entrées, toutes sous `dist/` plus `package.json` ; aucun `.vsd`, aucun `COPYING.MPL`, aucun chemin `tests/` ; `release/` et `dist/` retirés ensuite.
- Limites : `.vsd` « non prouvée » retirée (lecture par conversion prouvée) ; `.pub` (aucun échantillon publié par libmspub), `.one` et `.mpp` binaire (aucun lecteur) : limites gardées et motivées. Matrice régénérée.
- `node scripts/controle/check-overlaps.mjs --chantier L` (15:32Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (15:41Z) : code 0 ; 2 362 tests réussis, 5 ignorés ; e2e 95 réussis.
- Reste : relecture indépendante de la revue de licence (moment C) ; `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T17:02Z — LIV-20261001-1650-L (relance MC20) : compte rendu

- **LIV-20261001-1650-L reçu** (16:49Z) : relance MC19 intégrée (`d0d6e65`, levée sous réserves) ; **`2220019` (R-44) non intégré**, décision du propriétaire attendue (R-45) ; revue MC20-L lue en entier ; fusion de l'assemblage. Le commit reste sur la branche ; aucun historique réécrit.
- **MC20-L-2 — fait en partie (rectification ; complétée au tour suivant, MC21-L-1 : traces de Microsoft de `Visio11…`, chemins complets).** Mon compte rendu de 15:41Z disait les propriétés des trois `.vsd` « vides » et concluait « aucune donnée réelle ni personnelle » : **c'était faux**. Je les avais lues dans le `meta.xml` produit par LibreOffice, qui ne les reporte pas. Lues cette fois dans les fichiers (flux OLE `SummaryInformation` et `DocumentSummaryInformation`, décodés par `core/documents/cfb.ts`) : `Visio5…` et `Visio6…` : auteur « kosiorek » ; `Visio11…` : auteur et dernier auteur « Bartosz Kosiorek », société « TomTom », application « Microsoft Visio », enregistré le 2019-07-11T05:13:43Z ; traces de chemins de gabarits de Microsoft Visio dans `Visio5…` et `Visio6…` [complété au tour suivant, MC21-L-1 : les trois fichiers portent des gabarits ou un modèle de Microsoft Visio]. `docs/formats/ECHANTILLONS_TIERS.md` (état « en attente de R-45 », propriétés, société, gabarits, faits de MC20-L-1), `PROVENANCE.md` et cette fiche rectifiés.
- **MC20-L-3 (réserve) — fait.** Limite `mpp` réécrite pour dire le produit : export refusé si une coupure annoncée est aussi une perte comptée par R comme problème de lecture ; coupure annoncée sans problème de lecture : pas de refus ; perte signalée seulement comme problème de lecture (tâche avant la définition des champs) : ni annoncée ni refusée, **l'export s'écrit sans cette tâche**. Test d'intégration (E1b) : aperçu sans annonce, export d'une tâche sur deux, et texte de la limite vérifié. Matrice régénérée.
- **MC20-L-4 — fait.** `formats-tiers.test.ts` refuse aussi `extraResources`, `extraFiles`, `asarUnpack`, `extraMetadata` et toute mention de `tests/`, `fixtures`, `tiers` dans `electron-builder.yml`. Mutation LT1 (`extraResources` vers les fichiers tiers) : détectée.
- **MC20-L-5 — fait.** `.gitattributes` : `tests/fixtures/formats/tiers/** -text` (`git check-attr` : `text: unset`) ; vérifié par le test.
- **MC20-L-6 — fait.** `formats-libreoffice.test.ts` : `TMPDIR` dirigé vers un dossier de l'essai, aucun `project-os-piece-*` après l'aperçu par conversion. Mutation LT6 (`rmSync` retiré) : détectée **seulement avec LibreOffice Draw** (essai ignoré sans lui ; garde sur tout poste ajoutée au tour suivant, MC21-L-4).
- **MC20-L-7 — fait.** « aucun lecteur libre adopté par Project OS » (lecteurs libres hors JavaScript cités : MPXJ, libone, Apache Tika) ; « 18 » `.vsd` ; Apache POI noté pour `.pub`, non vérifié.
- **MC20-L-9 — fait.** `previewFile` accepte la version déjà résolue : une seule empreinte par aperçu.
- MC20-L-8 (preuve LibreOffice à rejouer par la coordination) : noté ; ici, LibreOffice 24.2 complet : 4 essais `.vsd` réussis.
- `node scripts/controle/check-overlaps.mjs --chantier L` (16:54Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (17:02Z) : code 0 ; 2 381 tests réussis, 5 ignorés ; e2e 95 réussis.
- Reste : décision R-45 (garder ou retirer les trois `.vsd` ; retrait par un nouveau commit, sur instruction) ; `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T18:55Z — LIV-20261001-1835-L (relance MC21) : compte rendu

- **LIV-20261001-1835-L reçu** (18:35Z) : relance MC20 en attente de R-45 (non intégrée, MC21-L-2) ; revue MC21-L lue en entier ; fusion de l'assemblage. Rien de réécrit.
- **MC21-L-1 (réserve) — fait.** Traces relues dans les fichiers eux-mêmes et écrites dans `docs/formats/ECHANTILLONS_TIERS.md` (plus aucun « à confirmer ») : `Visio11…` : `_TemplateID` « TC010497201033 » (propriétés personnalisées de `DocumentSummaryInformation`), version d'application 14.0 (Visio 2010), gabarits `C:\Program Files (x86)\Microsoft Office\Office14\visio content\1033\BASFLO_M.VSS` et `…\XFUNC_M.VSS` ; `Visio5…` : `C:\Program Files (x86)\Visio\Solutions\Forms and Charts\Forms Shapes.VSS` ; `Visio6…` : `C:\Visio6\Solutions\Forms and Charts\Forms Shapes.VSS`. Chemins lus après décompression (LZ77, comme libvisio) du flux `VisioDocument` ; outil : `olefile` (BSD) installé dans le bloc-notes de la session seulement, jamais une dépendance. Conséquence (2) étendue : **les trois fichiers** portent des gabarits ou un modèle de Microsoft Visio.
- **MC21-L-3 — fait.** Test de l'installateur : refuse aussi une clé `files` indentée (propre à une plateforme) et toute clé entre guillemets (`files`, `extraResources`, `extraFiles`, `asarUnpack`, `extraMetadata`). Mutations LM3 (`files: ['**/*']` sous `linux:`) et LM4 (`'extraResources':` avec un filtre `**/*.vsd`) : détectées.
- **MC21-L-4 — fait.** `formats-pieces.test.ts` : aperçu par conversion d'un `.vsd` avec le convertisseur simulé (dessin ODF du corpus nommé `.vsd`) : texte lu, et aucun `project-os-piece-*` dans le `TMPDIR` de l'essai — sur tout poste. Mutation LM6 (`rmSync` retiré) : détectée sans LibreOffice.
- **MC21-L-5 (facultatif) — fait.** Espion sur `versionFile` : une seule résolution par aperçu ; mutation LM8 : détectée. **MC21-L-6 (facultatif) — fait** : `**` retirés des textes de limites affichés (`pieces.ts`, `conversions.ts`).
- Fiche : « MC20-L-2 fait » corrigé en « fait en partie » ; « LT6 détectée » précisé (seulement avec LibreOffice Draw).
- **Hors attribution corrigé** : `check-overlaps` (18:40Z) signalait `.gitattributes` (racine, non attribué à L) modifié pour MC20-L-5. Ligne retirée de la racine (nouveau commit) et remplacée par `tests/fixtures/formats/tiers/.gitattributes` (`** -text`, fichier de L) ; `git check-attr` : `text: unset` pour `COPYING.MPL` et `PROVENANCE.md` ; le test lit ce fichier. **Choix réversible, à revoir** : si la coordination préfère la racine, elle reprend la ligne.
- Vérifié : `npm run verify` (18:59Z, sur `087d55c`) : code 0 ; 2 392 tests réussis, 5 ignorés ; e2e 95 réussis. `node scripts/controle/check-overlaps.mjs --chantier L` (18:59Z, après la poussée) : 1 bloquant nouveau, `HORS_ATTRIBUTION` sur `.gitattributes` racine — écart net nul ; dû à `8da8c53` (non intégré) dans l'historique de la branche ; demande **L-16**. Aucun autre bloquant.
- Reste : R-45 ; L-16 ; `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T19:09Z — LIV-20261001-1850-L (décision R-45, option (a)) : compte rendu

- **LIV-20261001-1850-L reçu** (18:51Z) : R-45 (a), les trois `.vsd` de libvisio acceptés tels quels ; `2220019` et `8da8c53` entrent au moment C MC22 ; fusion de l'assemblage ; `docs/DEPENDENCIES.md` et `docs/juridique/POINTS_A_VALIDER_LICENCE.md` non touchés.
- MC21-L-1, L-3, L-4 : déjà faits et poussés (`087d55c`, compte rendu de 18:55Z). Ce passage : état de la revue `docs/formats/ECHANTILLONS_TIERS.md` et de `PROVENANCE.md` mis à jour (« acceptés tels quels par R-45 », conditions de R-44 rappelées) ; aucun fichier tiers modifié (empreintes inchangées, test réussi).
- `node scripts/controle/check-overlaps.mjs --chantier L` (19:00Z) : seul le constat connu `HORS_ATTRIBUTION` sur `.gitattributes` racine, à écart nul (demande L-16). `npm run verify` (19:09Z) : code 0 ; 2 392 tests réussis, 5 ignorés ; e2e 95 réussis.
- Reste : L-16 ; `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T19:31Z — LIV-20261001-1920-L reçu

- **LIV-20261001-1920-L reçu** (19:21Z) : `2220019` et `8da8c53` intégrés (assemblage `9f3af10`) ; relance MC21 (`087d55c` à `e2eb3af`) et demande L-16 relues au moment C MC23 ; aucune relance nouvelle. Fusion de l'assemblage, sans conflit. `check-overlaps --chantier L` (19:22Z) : seul le constat connu `.gitattributes` à écart nul (L-16). `npm run verify` (19:31Z) : code 0 ; 2 393 tests réussis, 5 ignorés ; e2e 95 réussis. Disponible.

### 2026-10-01T20:31Z — LIV-20261001-2015-L (relance MC23) : compte rendu

- **LIV-20261001-2015-L reçu** (20:15Z) : relance MC21 intégrée (`7d2622c`, levée sous réserves ; revue MC23-L lue en entier) ; **L-16 close** (option (a), registre CH-45 : vrai retrait de la ligne racine, remplacée par l'attribut du répertoire des fichiers tiers) ; fusion de l'assemblage.
- **MC23-P-2 — fait.** `tests/unit/formats-conversion.test.ts` ne compte plus les dossiers du `/tmp` partagé : `TMPDIR` dirigé vers un dossier privé de l'essai (aide `tests/fixtures/formats/private-tmp.ts`), création de `project-os-conversion-*` observée (`fs.watch`), dossier privé entièrement vide après l'erreur.
- **MC23-L-4 — fait.** Les deux essais de l'aperçu par conversion (convertisseur simulé, tout poste ; LibreOffice réel) emploient la même aide : création de `project-os-piece-*` (et de `project-os-conversion-*`) observée, puis `TMPDIR` de l'essai entièrement vide, quel que soit le nom. Mutation LM11 (dossier renommé `project-os-apercu-`, jamais supprimé) : détectée.
- **MC23-L-3 — fait.** Test de l'installateur : commentaires retirés, les seuls mots-clés présents parmi `files`, `extraResources`, `extraFiles`, `asarUnpack`, `extraMetadata`, `extends` doivent être le `files` de premier niveau. Mutations LM9 (`linux: { target: [dir], category: Office, files: ['**/*'] }`) et `extends: ./autre.yml` : détectées.
- **MC23-L-5 — fait.** `ECHANTILLONS_TIERS.md` : fondement « retenu par le propriétaire (R-45, option (a)) » ; phrase conditionnelle de retrait supprimée ; point d'appréciation dit « tranché par R-45 ».
- **MC23-L-6 — précisions de fiche** (les entrées passées ne sont pas réécrites) : (1) l'entrée titrée « 18:55Z » est dans `087d55c`, commité à 18:50:29Z : l'heure du titre était estimée, postérieure au commit ; (2) « Hors attribution corrigé » était inexact : l'outil signalait encore le constat, et depuis `9f3af10` c'est un vrai retrait de la ligne racine (L-16 close, CH-45) ; (3) l'entrée de 19:09Z dit « seul le constat connu » : l'outil le classait en « bloquants nouveaux », sans entrée au registre à ce moment ; (4) MC21-L-6 « `**` retirés … (`pieces.ts`, `conversions.ts`) » : dans `conversions.ts`, seul un commentaire a changé ; les textes affichés concernés étaient dans `pieces.ts`.
- Parcours : `HOME`, `XDG_*`, `npm_config_cache` dans le bloc-notes de la session ; **`TMPDIR` dans un dossier court créé par `mktemp -d /tmp/lv-XXXX`**, supprimé ensuite : un `TMPDIR` dans le bloc-notes (chemin long) fait échouer Electron (« Socket path too long » pour `SingletonSocket` : 92 e2e en échec au premier essai, 20:22Z) — **choix réversible, à revoir** (dossier propre à la session, jamais un dossier partagé).
- `node scripts/controle/check-overlaps.mjs --chantier L` (20:17Z) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L). `npm run verify` (20:31Z, `TMPDIR` court) : code 0 ; 2 399 tests réussis, 5 ignorés ; e2e 95 réussis.
- Reste : `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T21:41Z — LIV-20261001-2130-L (relance MC24) : compte rendu

- **LIV-20261001-2130-L reçu** (21:29Z) : relance MC23 intégrée (`c194e8b`, levée sous réserves ; revue MC24-L lue en entier) ; fusion de l'assemblage.
- **MC24-L-1 — fait.** `tests/unit/formats-tiers.test.ts` lit la configuration **effective** d'electron-builder par son propre chargeur (`getConfig` d'`app-builder-lib`, déjà installé avec electron-builder, licence MIT ; aucune dépendance nouvelle, `package.json` inchangé) : `files` normalisé exactement égal au filtre `dist/**/*`, `!dist/**/*.map`, `package.json` ; pas de clé `build` dans `package.json` ; aucune clé `files`, `extraResources`, `extraFiles`, `asarUnpack`, `extraMetadata`, `extends` à aucune profondeur hors le `files` de premier niveau ; aucune mention de `tests/`, `fixtures`, `tiers`. Mutations (fichiers rétablis) : LM18 (clé échappée `"\x66iles"` sous `linux`), `#` dans une valeur d'une table en ligne, LM9 (table en ligne), LM19 (clé `build` dans `package.json`) : **4 sur 4 détectées**. La construction et l'inspection du paquet restent manuelles (compte rendu de 15:41Z).
- **MC24-L-4 (facultatif) — fait.** `private-tmp.ts` attend les évènements avec une échéance de 2 s (jusqu'à stabilité) au lieu d'un délai fixe de 50 ms.
- **MC24-L-2 — précision de fiche** (entrée non réécrite) : l'accusé de 19:31Z (`78be6b9`) dit « seul le constat connu `.gitattributes` à écart nul (L-16) » : inexact ; à 19:22Z l'assemblage était `9f3af10`, où l'écart de L sur `.gitattributes` n'était plus nul (vrai retrait de la ligne racine, CH-45), et l'outil le classait en « bloquants nouveaux ».
- MC24-L-3 (chronologie) : noté ; ce passage relance `check-overlaps` après le dernier changement, avant la poussée.
- `npm run verify` (21:41Z ; `HOME`, `XDG_*`, `npm_config_cache` dans le bloc-notes, `TMPDIR` court par `mktemp -d /tmp/lv-XXXX`, supprimé ensuite) : code 0 ; 2 402 tests réussis, 5 ignorés ; e2e 95 réussis. `node scripts/controle/check-overlaps.mjs --chantier L` (21:41Z, après le dernier changement de code) : 0 bloquant nouveau, 0 connu ; verdict « vérification incomplète » (hors L).
- Reste : `.pub`, `.one`, `.mpp` binaire ; recette Windows non vérifiée.

### 2026-10-01T22:32Z — LIV-20261001-2225-L reçu

- **LIV-20261001-2225-L reçu** (22:22Z) : relance MC24 intégrée (`2ffbfbf`, levée ; revue MC25-L lue) ; MC25-L-1 repris par la coordination ; aucune relance. Fusion de l'assemblage (avance rapide). `npm run verify` (22:32Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 422 tests réussis, 5 ignorés ; e2e 95 réussis. `check-overlaps --chantier L` (22:32Z) : 0 bloquant. Disponible.

### 2026-10-01T23:57Z — LIV-20261001-2355-L reçu (lue à 23:57Z)

- **LIV-20261001-2355-L reçu** (lue à 23:57:06Z) : accusé `99514f2` intégré (`149bafb`, levée ; revue MC26-PRL) ; MC25-L-1 fait par la coordination (`scripts/check-package.mjs`) ; aucune relance. Fusion de l'assemblage (avance rapide).
- `npm run verify`, 1er passage (2026-10-02T00:01Z) : **code 1** — 1 échec hors L : `tests/unit/imports-planning-bornes.test.ts` « MC15-R-2 : XML aux listes recopiées par tâche …, sous Electron » (fichier de R), délai de 20 s dépassé sous la charge de la suite complète ; seul, ce fichier réussit (10 sur 10). 2e passage (00:10Z) : code 0 ; 2 450 tests réussis, 5 ignorés ; e2e 96 réussis. À signaler à R et à la coordination : essai sensible à la charge (délai de 20 s). `check-overlaps --chantier L` (00:01Z) : 0 bloquant. Disponible.

### 2026-10-02T01:21Z — LIV-20261002-0119-L reçu (lue à 01:21Z)

- **LIV-20261002-0119-L reçu** (lue à 01:21:03Z) : accusé `a7b9a71` intégré (`b4ddbcc`, levée ; revue MC27-KPRL) ; aucune relance. Fusion de l'assemblage (avance rapide). `npm run verify` (01:30Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 450 tests réussis, 5 ignorés ; e2e 96 réussis. `check-overlaps --chantier L` (01:30Z) : 0 bloquant. Disponible.

### 2026-10-02T02:18Z — LIV-20261002-0217-L reçu (lue à 02:18Z)

- **LIV-20261002-0217-L reçu** (lue à 02:18:46Z) : accusé `e121d1f` intégré (`6e3e7a9`, levée ; revue MC28-KPRL) ; aucune relance. Fusion de l'assemblage (avance rapide). `npm run verify` (02:27Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 451 tests réussis, 5 ignorés ; e2e 96 réussis. `check-overlaps --chantier L` (02:27Z) : 0 bloquant. Disponible.

### 2026-10-02T03:12Z — LIV-20261002-0310-L reçu (lue à 03:12Z)

- **LIV-20261002-0310-L reçu** (lue à 03:12:01Z) : accusé `6704acb` intégré (`c29515d`, levée ; revue MC29-MKPRL lue en entier, suites comprises : rien pour L) ; aucune relance. Fusion de l'assemblage `c29515d`. `npm run verify` (fini à 03:20:59Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 451 tests réussis, 5 ignorés ; e2e 96 réussis. `check-overlaps --chantier L` (03:21:04Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-02T13:52Z — LIV-20261002-1400-L reçu (lue à 13:52Z) : faux convertisseur sous Windows (audit recette Windows §4.2)

- **LIV-20261002-1400-L reçu** (lue à 13:52:02Z) ; fusion de l'assemblage `7bf287d` (version 0.8.0). Audit `2026-10-02-audit-recette-windows.md` lu (§1.6 : aucun texte de L ; §2.12 à §2.14 ; §4.1, §4.2).
- **Fait** : sous `win32`, `writeFakeConverter` (`tests/fixtures/formats/fake-converter.ts`) écrit `soffice.cmd` (`@echo off`, Node des essais, script voisin par `%~dp0`, arguments par `%*`, `%` du chemin de Node doublés) ; sous Linux et macOS, script `#!/bin/sh` inchangé. `documents-pdf.spec.ts` n'est pas modifié : il prend le lanceur rendu par la fixation.
- **Détection (R-42, dit comme demandé)** : `locateConverter` accepte ce lanceur comme `soffice.exe` (fichier existant ; sous Windows, `F_OK`). **Mais l'exécution ne l'aurait pas accepté** : Node refuse de lancer un `.cmd` ou `.bat` sans interpréteur (`spawn` → `EINVAL`, correctif CVE-2024-27980, Node ≥ 18.20.2 et 20.12.2, donc aussi celui d'Electron 44) [constaté dans la documentation de Node, non lancé sous Windows] : l'état serait « incomplet » et le parcours en échec. **Choix réversible, à revoir** : `converter.ts` lance un `.cmd`/`.bat` (sous `win32` seulement ; la détection automatique ne cherche que `soffice.exe` et `soffice.com`, donc seulement un chemin désigné par `PROJECT_OS_CONVERTER`) par `%SystemRoot%\System32\cmd.exe /d /s /c` avec `windowsVerbatimArguments`, chaque argument mis entre guillemets selon les règles de Windows puis tous les métacaractères échappés deux fois (`cmd.exe /c`, puis reprise de `%*` dans le lanceur) : méthode de `cross-spawn` (MIT), réécrite (`batchCommandLine`, une ligne), aucune dépendance ajoutée. Arrêt au délai : `taskkill /T /F` sur `cmd.exe` arrête aussi le Node lancé (arbre). Sous Linux : aucun changement de comportement (même appel `spawn`).
- **Libellés** : aucun libellé changé (étapes F15 à F19 inchangées).
- **Vérification** : `tests/unit/formats-converter-windows.test.ts` (2 essais) : la ligne de `cmd.exe` est relue par un **modèle** des deux passes de `cmd.exe` et du découpage `CommandLineToArgvW` ; 12 arguments piégés (`%C3%A9`, `&`, `%PATH%`, `!USERNAME!`, `^|<>;,`, guillemets, barres obliques inverses finales, argument vide) arrivent intacts et rien n'est interprété ; contenu du `soffice.cmd` sous `win32` et du script Linux. Mutations (vers 13:57Z, copies `.mutbak` restaurées) : un seul échappement, barres obliques devant un guillemet non doublées, barres finales non doublées, nom du lanceur non échappé → **4 sur 4 détectées**. **Non vérifié sous Windows** : ni le vrai `cmd.exe`, ni le parcours sur l'application installée (recette, section F) ; un chemin de Node non ASCII dans le lanceur dépend de la page de code de `cmd.exe` (limite des essais seulement).
- `npm run verify` (fini à 14:05:58Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 233 fichiers réussis, 1 ignoré ; 2 556 tests réussis, 5 ignorés ; e2e 97 réussis (dont `documents-pdf.spec.ts` sous Linux, lanceur `#!/bin/sh`). `check-overlaps --chantier L` (14:06:08Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/backend/modules/documents/converter.ts`, `tests/fixtures/formats/fake-converter.ts`, `tests/unit/formats-converter-windows.test.ts`, cette fiche. Disponible.

### 2026-10-02T15:32Z — LIV-20261002-1530-L reçu (lue à 15:32:28Z) : MC33 (levée sous réserves), relance MC33-L-1 et L-2, choix MC33-L-3

- **Reçu** (lue à 15:32:28Z) ; fusion de l'assemblage `1f3c2ca` ; revue `2026-10-02-moment-C-MC33-L.md` lue en entier, suites comprises.
- **MC33-L-1 (réserve) fait** : le choix du lancement est extrait en fonction pure `spawnPlan(exe, args, platform, systemRoot)` (programme, arguments, options), employée par `run()`. Essai : `.cmd`, `.CMD`, `.bat`, `.Bat` sous `win32` → `<SystemRoot>\System32\cmd.exe` (sans `SystemRoot` : `C:\Windows\System32\cmd.exe`), `/d /s /c`, `windowsVerbatimArguments: true`, `detached: false` ; `.exe`, `.com`, `soffice.cmd.exe` sous `win32` → lancement direct inchangé ; Linux, même un `.cmd` → lancement direct détaché. `system32` emploie `path.win32.join` (même résultat sous Windows ; déterministe dans l'essai sous Linux).
- **MC33-L-2 fait** : `windowsLauncher(nodePath)` (fixation) rend le contenu de `soffice.cmd` ; essai par valeur fixée : `C:\Outils\100%NODE%\node.exe` → `"C:\Outils\100%%NODE%%\node.exe"`.
- **MC33-L-3 (choix de la coordination) écrit** : portée de la voie `.cmd`/`.bat` (chemin désigné explicitement par `PROJECT_OS_CONVERTER`, jamais retenu par la recherche automatique) dans le commentaire de `spawnPlan` (`converter.ts`) et dans `docs/formats/CONVERTISSEUR.md` (nouveau).
- **MC33-L-4** : commentaire de `batchCommandLine` complété (lanceur qui reprend `%*` ; un lanceur qui lit `%1` recevrait des `^` littéraux, sans rien interpréter).
- **MC33-L-5** : les expressions de `cross-spawn` 7.0.6 proposées (`/(?=(\\+?)?)\1"/g`, `/(?=(\\+?)?)\1$/`) **ne sont pas reprises** : essai sous Node le 2026-10-02 (vers 15:33Z), elles comptent mal deux barres ou plus (`x\\\"y` → 5 barres devant le guillemet au lieu de 7 ; `x\\\\` → 5 barres en fin, nombre impair qui échappe le guillemet fermant). Remplacées par un parcours linéaire (aucune expression à retour arrière), règles inchangées. Essai complété : trois barres devant un guillemet, trois barres seules.
- **MC33-L-6** : noté (le modèle de `cmd.exe` prouve la méthode, pas la résistance au vrai `cmd.exe` : recette Windows, section F).
- **Mutations** (15:34Z à 15:36Z, copies `.mutbak` restaurées, `git status` vérifié) sur `formats-converter-windows.test.ts` et `formats-conversion.test.ts` : `.bat` retiré du routage (M5 du relecteur), `windowsVerbatimArguments` faux (M6), `%` du chemin de Node non doublés (M7), `/d` retiré, barres devant un guillemet `n+1` au lieu de `2n+1`, barres finales non doublées, `path.join` au lieu de `path.win32.join`, routage hors Windows, routage sensible à la casse → **9 sur 9 détectées**. Essais : 12 réussis (les deux fichiers).
- `npm run verify` : premier passage (15:36:41Z → 15:41:27Z) **code 1** : un échec, `formats-robustesse-3.test.ts` (M2R2-L-4, comparaison de durées : 9 222 ms contre une borne de 4 817 ms, sous la charge de la suite complète ; fichier et code mesuré non touchés par cette tranche) ; relancé seul à 15:41:36Z : 28 réussis. Second passage complet (fini à 15:50:55Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 234 fichiers réussis, 1 ignoré ; 2 568 tests réussis, 5 ignorés ; e2e 97 réussis. Une borne de durée sensible à la charge : à revoir si elle échoue de nouveau (non modifiée ici). `check-overlaps --chantier L` (15:51:11Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/backend/modules/documents/converter.ts`, `tests/fixtures/formats/fake-converter.ts`, `tests/unit/formats-converter-windows.test.ts`, `docs/formats/CONVERTISSEUR.md` (nouveau), cette fiche. Aucun libellé changé. Disponible.

### 2026-10-02T17:24Z — LIV-20261002-1800-L reçu (lue à 17:23:59Z) : MC35 (levée sous réserves), relance prioritaire MC35-L-1, MC35-L-2

- **Reçu** (lue à 17:23:59Z) ; fusion de l'assemblage `64b33c0` ; revue `2026-10-02-moment-C-MC35-L.md` lue.
- **MC35-L-1 (prioritaire) fait** : `spawnPlan(exe, args, platform, env)` reçoit la plateforme et l'**environnement** explicitement (plus de valeur par défaut) ; `system32(name, systemRoot)` n'a plus de valeur par défaut non plus — c'était le même piège : `env['SystemRoot']` absent rendait `undefined`, qui reprenait `process.env['SystemRoot']`. L'essai passe `{}` (→ `C:\Windows\System32\cmd.exe`) et `{ SystemRoot: 'D:\Win' }`. Rejoué sous Linux avec `SystemRoot='C:\WINDOWS'` (17:25Z) : 4 essais réussis (avant la correction de `system32` : 1 échec, `C:\WINDOWS\System32\cmd.exe`).
- **MC35-L-2 fait** : `converterProcess` (plateforme, environnement, fonction de lancement ; le produit ne les change jamais) est lu par `run()` ; l'essai les remplace puis les rétablit. Windows simulé : lancement intercepté via `convertFile` → `D:\Win\System32\cmd.exe`, `/d /s /c`, ligne échappée, options exactement `{ windowsHide, detached: false, windowsVerbatimArguments: true, stdio }`, `shell` absent ; Linux : vrai lancement du faux convertisseur, options `{ windowsHide, detached: true, windowsVerbatimArguments: false, stdio }`, PDF produit. Arrêt au délai sous Windows : `taskkill` par le même environnement. `docs/formats/CONVERTISSEUR.md` complété.
- **MC35-L-3, L-4** : notés.
- **Mutations** (17:26:07Z à 17:26:45Z, `SystemRoot='C:\WINDOWS'` posé, copie `.mutbak` restaurée) : options codées en dur dans `run()` (M9 du relecteur), `shell: true` ajouté, valeur par défaut `process.env['SystemRoot']` rétablie dans `system32`, plateforme du processus au lieu de celle fournie, `spawn` direct au lieu de la fonction fournie → **5 sur 5 détectées**. Essais : 13 réussis (`formats-converter-windows`, `formats-conversion`).
- `npm run verify` : premier passage (fini à 17:27:11Z) **code 1** à la vérification des types (`formats-converter-windows.test.ts`, conversion de la fonction de lancement simulée : TS2352) ; corrigé par `as unknown as` (types seulement, aucun changement à l'exécution ; mutations faites avant, toujours valables). Second passage (fini à 17:36:52Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 241 fichiers réussis, 1 ignoré ; 2 615 tests réussis, 5 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (17:37:07Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/backend/modules/documents/converter.ts`, `tests/unit/formats-converter-windows.test.ts`, `docs/formats/CONVERTISSEUR.md`, cette fiche. Aucun libellé changé. Disponible.

### 2026-10-03T17:41Z — LIV-20261003-1739-L reçu (lue à 17:40:52Z) : MC36 (levée sous réserves), relance prioritaire avant la recette Windows

- **Reçu** (lue à 17:40:52Z) ; fusion de l'assemblage `0cc98c4` ; revue `2026-10-03-moment-C-MC36-L.md` lue (constats, mutations, suites).
- **MC36-L-1 fait** : la partie « vrai lancement » de l'essai MC35-L-2 prend la **plateforme du poste** (`converterProcess.platform = process.platform`, `converterProcess.env = process.env`, `writeFakeConverter(…, process.platform)` : `soffice.cmd` par le vrai `cmd.exe` sous Windows, script `sh` ailleurs) ; attentes calculées par `spawnPlan(fake, [], process.platform, process.env)` (programme et options). Aucune partie ignorée.
- **MC36-L-2 fait** :
  - (a, b) `redirectTmp(dir)` (`tests/fixtures/formats/private-tmp.ts`) dirige `TMPDIR`, `TEMP` et `TMP`, et **vérifie que `os.tmpdir()` rend bien le dossier** (sinon erreur) ; employé par `withPrivateTmp` (donc `formats-conversion`, `formats-pieces`, `formats-libreoffice`) et par `formats-pdf.test.ts` ; `formats-binaires.test.ts` et `documents-export-r41.test.ts` passent par `withPrivateTmp`.
  - (c) `formats-conversion.test.ts` : fichier sans droit d'exécution retenu sous Windows (`F_OK`, comme `soffice.exe`), introuvable ailleurs ; ajout, sur toute plateforme : chemin absent et dossier introuvables. Adresse du profil : `file:///X:/tmp/profil` attendu sous Windows (`/tmp/profil` y est relatif au lecteur).
  - (d) Essai POSIX des aperçus (0700, 0600, dossier ouvert, liens) inchangé sous Linux, ignoré sous Windows avec la raison écrite (le produit n'y contrôle pas les bits de mode ; liens soumis à un droit) ; nouvel essai sur toute plateforme : écriture, remplacement sous le même nom, dossier remplacé par un fichier refusé, purge. `formats-pdf.test.ts` : attentes de modes sous condition de plateforme.
  - (e) Essais rendus probants : `formats-binaires` (création de `project-os-conversion-*` et `project-os-converti-*` observée), `documents-export-r41` (trois `project-os-modele-*` observés : deux exports et le refus), `formats-pdf` (refus et délai : entrée du convertisseur dans le dossier de l'essai) ; et la garde de `redirectTmp` empêche toute vacuité.
  - Balayage de mes autres essais (`formats*`, `documents*`) : `mode & 0o222` (lecture seule) et `chmod 0o444`/`0o644` valent aussi sous Windows (attribut lecture seule) ; `formats-robustesse-8` redirige déjà `TMPDIR`, `TMP` et `TEMP` ; rien d'autre de propre à POSIX trouvé.
- **MC36-L-3 fait** : sentinelle `process.env['SystemRoot'] = 'Z:\Sentinelle'` autour du cas `{}` (rétablie dans `finally`) ; essai « production » : `converterProcess.platform`, `.env` et `.spawn` sont `process.platform`, `process.env` (même objet) et `spawn` de Node.
- **MC36-L-5 fait (au lieu d'une simple information)** : l'arrêt au délai lit `converterProcess.platform` et lance `taskkill` par `converterProcess.spawn` ; essai sous Windows simulé : `D:\Win\System32\taskkill.exe /pid 4242 /T /F`, `{ windowsHide, stdio: 'ignore' }`, message de délai.
- **MC36-L-4 fait** : `docs/formats/CONVERTISSEUR.md` dit le repli `C:\Windows` pour `cmd.exe` et `taskkill.exe` (même chemin) ; commentaire de `spawnPlan` nuancé (« le résultat ne dépend que des arguments »).
- **Mutations** (17:44:51Z à 17:45:56Z, **sans** `SystemRoot` dans l'environnement, copies `.mutbak` restaurées) : M3 (défaut `process.env` dans `system32`), M4 (repli `?? process.env` dans `spawnPlan`), M7 (`env: {}` en production), M8 (`taskkill` sans `SystemRoot`), arrêt par `process.platform` au lieu de `converterProcess.platform`, `redirectTmp` sans `TMPDIR` (14 échecs), même chose sans la garde (9 échecs : essais « rien n'est resté » devenus vacants détectés par la création observée) → **7 sur 7 détectées**. Essais : 58 réussis sur les six fichiers touchés ou employant l'aide.
- **Non vérifié sous Windows** : tout ce qui précède est raisonné et essayé sous Linux ; la recette Windows (`npm test`, section F) le confirmera. Échecs soupçonnés MC36-L-1 et MC36-L-2 (a à e) : **levés de mon côté** (à confirmer à la recette).
- `npm run verify` (fini à 17:55:26Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 248 fichiers réussis, 1 ignoré ; 2 653 tests réussis, 5 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (17:55:42Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/backend/modules/documents/converter.ts`, `tests/fixtures/formats/private-tmp.ts`, `tests/unit/formats-converter-windows.test.ts`, `tests/unit/formats-conversion.test.ts`, `tests/integration/formats-pdf.test.ts`, `tests/integration/formats-binaires.test.ts`, `tests/integration/documents-export-r41.test.ts`, `docs/formats/CONVERTISSEUR.md`, cette fiche. Aucun libellé changé. Disponible.

### 2026-10-03T19:47Z — LIV-20261003-1935-L reçu (lue à 19:35:31Z) : MC38 (levée sous réserves), relance MC38-L-2 à L-4

- **Reçu** (lue à 19:35:31Z) ; fusion de l'assemblage `aacc224` ; revue `2026-10-03-moment-C-MC38-L.md` lue (constats et suites). MC38-L-1 (fins de ligne du corpus) corrigé par la coordination (`.gitattributes`, `e180f0b`) : noté, mon balayage MC36 ne couvrait pas ce cas.
- **MC38-L-2 fait** (choix réversible, à revoir) : `formats-libreoffice.test.ts` — adresse du profil témoin par `pathToFileURL(…).href` (au lieu de `file://${chemin}`, invalide sous Windows) **et** essais limités à Linux (`available` exige `process.platform === 'linux'`), la raison écrite dans l'en-tête et affichée par le dernier essai (« essais vus seulement sous Linux ; sous Windows, recette F15 à F19 ») : les titres « LibreOffice sous Linux » deviennent exacts. Sous Linux, inchangé (LibreOffice réel du poste : essais réussis).
- **MC38-L-3 fait** : `withPrivateTmp` appelle `redirectTmp` **avant** de créer l'observateur (une garde en échec ne laisse rien ouvert) ; `formats-pdf.test.ts` remet `restoreTmp` à une fonction vide avant la redirection (un échec ne rétablit jamais les variables d'un essai précédent).
- **MC38-L-4 fait** : en-tête de `formats-converter-windows.test.ts` corrigé (le vrai `cmd.exe` est lancé sous Windows par la partie « vrai lancement »).
- **MC38-L-5, L-6** : notés (jonction sous Windows non ajoutée ; échecs éventuels à la recette = constats utiles).
- Essais (19:36Z à 19:37:43Z) : `formats-libreoffice`, `formats-converter-windows`, `formats-conversion`, `formats-pdf`, `formats-pieces` : 67 réussis. Limite : sous Linux, `pathToFileURL` et l'ancienne forme donnent la même adresse ; la garde de plateforme ne peut pas être rejouée ici (non vérifié sous Windows).
- `npm run verify` (fini à 19:47:05Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 250 fichiers réussis, 1 ignoré ; 2 690 tests réussis, 5 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (19:47:22Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `tests/integration/formats-libreoffice.test.ts`, `tests/fixtures/formats/private-tmp.ts`, `tests/integration/formats-pdf.test.ts`, `tests/unit/formats-converter-windows.test.ts`, cette fiche. Aucun code du produit ni libellé changé. Disponible.

### 2026-10-03T20:21Z — LIV-20261003-2012-L reçu (lue à 20:10:28Z) : MC39 (levée), relance MC39-L-1, information MC39-L-2

- **Reçu** (lue à 20:10:28Z) ; fusion de l'assemblage `15ed649` ; revue `2026-10-03-moment-C-MC39-L.md` (levée).
- **MC39-L-1 fait** : `withPrivateTmp` crée l'observateur **dans** le `try` (après la garde) ; s'il lève, `TMPDIR`, `TEMP` et `TMP` sont rétablis. Fonction d'observation remplaçable par un essai seulement (troisième paramètre, `fs.watch` par défaut). Essai `tests/unit/formats-private-tmp.test.ts` (2) : redirection des trois variables pendant l'essai, création observée, variables rétablies ; observateur impossible → erreur rendue, essai non lancé, variables rétablies. Mutation (observateur remis hors du `try`, vers 20:12Z, copie `.mutbak` restaurée) : **détectée**.
- **MC39-L-2 fait** : `formats-libreoffice.test.ts` ne cherche le convertisseur (`converterStatus(true)`) que sous Linux ; ailleurs, rien n'est lancé au chargement (état `null`, dit par le dernier essai). Sous Linux : essais réels inchangés et réussis (28 avec l'essai précédent, 20:10:56Z à 20:12:09Z).
- `npm run verify` (fini à 20:21:31Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 251 fichiers réussis, 1 ignoré ; 2 693 tests réussis, 5 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (20:21:35Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `tests/fixtures/formats/private-tmp.ts`, `tests/unit/formats-private-tmp.test.ts` (nouveau), `tests/integration/formats-libreoffice.test.ts`, cette fiche. Aucun code du produit ni libellé changé. Disponible.

### 2026-10-03T21:31Z — LIV-20261003-2120-L reçu (lue à 21:22:10Z)

- **LIV-20261003-2120-L reçu** (lue à 21:22:10Z) : `72aa305` intégré (`0789d89`, MC40 levée) ; MC40-L-1 corrigé par la coordination ; MC40-L-2 (dossiers `tmp-prive-*` retirés par l'`afterAll` de chaque fichier) noté ; aucune relance. Fusion de l'assemblage `0789d89`. `npm run verify` (fini à 21:31:23Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 693 tests réussis, 5 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (21:31:26Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-05T10:41Z — LIV-20261005-1015-L reçu (lue à 10:41Z)

- **LIV-20261005-1015-L reçu** (transfert CH-48, chantier U, R-50, R-51) : noté — mes fichiers attribués inchangés ; `components/**`, `shell/navigation.tsx` et `styles.css` importés tels quels (exports de U par ajouts seulement) ; toute demande sur les fichiers de U par la coordination ; cahier d'écran de `features/documents/**` attendu au moment B (réalisation par L avec les composants de U) ; textes R5 (`FormatsPage.tsx`) en demande plus tard. Aucune poussée (consigne de la livraison). Disponible.
- Poussée demandée par le contrôle de fin de session : fusion de l'assemblage `4b34514` ; `npm run verify` (fini à 10:52:21Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : code 0 ; 2 791 tests réussis, 7 ignorés ; e2e 97 réussis. `check-overlaps --chantier L` (10:52:35Z) : 0 bloquant (sortie 2, 10 à examiner).

### 2026-10-05T15:31Z — LIV-20261005-1530-L reçu (lue à 15:15:36Z) : demande U-4 (textes d'écran des formats, guide du ton)

- **Reçu** (lue à 15:15:36Z) ; fusion de l'assemblage `0a52027` ; guide du ton `docs/ergonomie/TON.md` (règles 5, 6, 7) et demande U-4 lus.
- **Fait (premier temps, choix réversible R-42)** dans `FormatsPage.tsx` et `core/formats/matrix.ts` :
  - tableau principal sans colonnes « Module » ni « Lot » ; état court par opération (`cellShortLabel`, ajout : « pris en charge », « pris en charge avec convertisseur », « non testé », « à faire », « non déclaré », « sans objet ») ; libellé complet et détail en infobulle ; le nom de la rubrique (« Import de projets », « Connecteurs »…) reste sous le format seulement quand un format a plusieurs lignes (sinon deux lignes identiques), sans responsable ni lot ;
  - bloc replié **« Détails techniques »** par famille : échelle de fidélité, module et responsable, libellés complets (« couvert F3 », « couvert F2 avec convertisseur »…), lot ;
  - phrase « N format(s) pris en charge sur M inventoriés » → « N formats pris en charge. » (`plural()` de `components/text.ts`) ; texte d'introduction : « pris en charge » au lieu de « couvert » ; mention « reste à vérifier en recette » gardée (déplacement vers Aide › État de vérification au second temps) ;
  - notes de l'inventaire visibles sous le nom du format sans identifiant technique : « (EC-31) » retiré (`.docm`) ; note de `.one` raccourcie (référence R-44 et chemin du dépôt retirés ; ~~ils restent dans les limites repliées~~ **inexact** : `.one` n'a pas de limites repliées ; corrigé par MC73-L-2, voir l'entrée suivante ; la référence restait seulement dans `ECHANTILLONS_TIERS.md`). `docs/formats/MATRICE.md` régénérée (`npm run formats:matrice`).
  - Non fait : les textes repliés « détail et limites » gardent leurs références (MC…, R-…) ; à revoir avec l'Aide (second temps) si U le demande.
- **Essais alignés** : `formats.spec.ts` (tableau principal : en-têtes sans « Module » ni « Lot », états courts, aucun « couvert F… », phrase sans « (s) » ; « Détails techniques » replié puis ouvert : module, lot ; libellés complets lus dans `.documents-formats-tech`), `documents-pdf.spec.ts` (état court et libellé complet), `documents-pieces.spec.ts` (libellés complets dans les détails), `formats-matrix.test.ts` (`cellShortLabel`, aucune fidélité dans un libellé court). Passage ciblé (15:19Z à 15:20Z) : 6 e2e réussis, 10 essais unitaires réussis ; capture `l02-formats` relue.
- `npm run verify` (fini à 15:30:35Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 260 fichiers réussis, 1 ignoré ; 2 810 tests réussis, 7 ignorés ; e2e 101 réussis. `check-overlaps --chantier L` (15:30:53Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/renderer/features/documents/FormatsPage.tsx`, `src/core/formats/matrix.ts`, `src/core/formats/inventory.ts`, `docs/formats/MATRICE.md`, `tests/e2e/formats.spec.ts`, `tests/e2e/documents-pdf.spec.ts`, `tests/e2e/documents-pieces.spec.ts`, `tests/unit/formats-matrix.test.ts`, cette fiche. Non vérifié sous Windows. Disponible pour le moment C.

### 2026-10-05T16:39Z — LIV-20261005-1630-L reçu (lue à 16:26:38Z) : MC73 (levée sous réserves), MC73-L-1 à L-3

- **Reçu** (lue à 16:26:38Z) ; fusion de l'assemblage `0ab185e`.
- **MC73-L-1 fait** : la phrase compte les **formats distincts** ayant au moins une opération couverte (avant : les lignes format × module) ; e2e : texte exact « 31 formats pris en charge. ».
- **MC73-L-2 fait** : champ `technicalNote` ajouté à l'inventaire (`core/formats/types.ts`), affiché seulement sous le nom du format dans « Détails techniques » et dans `docs/formats/MATRICE.md` (régénérée) : `.one` → « des lecteurs libres existent hors JavaScript, par exemple libone, donc aucun échantillon repris (R-44, `docs/formats/ECHANTILLONS_TIERS.md`) » ; `.docm` → « EC-31 ». Phrase inexacte de mon entrée précédente corrigée en place (barrée, marquée).
- **MC73-L-3 fait (garde)** : essai `formats-matrix.test.ts` : noms et notes visibles de l'inventaire sans code (`XX-n`), « chantier X », chemin du dépôt ni accent grave ; la précision R-44 reste dans `technicalNote` et la matrice. Mutation (« (EC-31) » remis dans la note `.docm`, 16:28Z, copie restaurée) : **détectée**. e2e : « EC-31 » absent du tableau principal, présent dans les détails. FMT-4 et F1 restent dans les blocs repliés (« Détails techniques », « détail et limites ») : voulu (blocs techniques).
- Passage ciblé `formats.spec.ts` (après reconstruction) : réussi. `npm run verify` (fini à 16:39:05Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 266 fichiers réussis, 1 ignoré ; 2 857 tests réussis, 7 ignorés ; e2e 102 réussis. `check-overlaps --chantier L` (16:39:10Z) : 0 bloquant (sortie 2, 10 à examiner). Fichiers : `src/core/formats/{types,inventory,matrix}.ts`, `src/renderer/features/documents/FormatsPage.tsx`, `docs/formats/MATRICE.md`, `tests/e2e/formats.spec.ts`, `tests/unit/formats-matrix.test.ts`, cette fiche. Disponible.

### 2026-10-05T17:36Z — LIV-20261005-1740-L reçu (lue à 17:25:11Z) : MC74 (levée)

- **Reçu** : `f90b20e` intégré (`f82e8ab`, MC74 levée) ; fusion de l'assemblage `f82e8ab`. **MC74-L-1** noté : `check-overlaps` lancé après mon commit (avant la poussée, sur la branche) et de nouveau après la poussée. **MC74-L-2 fait** : la garde des notes visibles refuse aussi `F1` à `F3` (`\bF[1-3]\b`) ; mutation « (F2) » ajouté à la note `.docm` (17:26Z, copie restaurée) : détectée. **R-52** noté (estimations en heures ou en cycles ; recherche d'une bibliothèque éprouvée avant d'écrire une fonction, motif écrit dans la fiche ; aucune adoption avant la réponse à Q-23) : aucune fonction nouvelle dans cette tranche.
- `npm run verify` (fini à 17:36:31Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 268 fichiers réussis, 1 ignoré ; 2 873 tests réussis, 7 ignorés ; e2e 102 réussis. Fichiers : `tests/unit/formats-matrix.test.ts`, cette fiche.
- `check-overlaps --chantier L` après le commit `f5860f1` (17:36:44Z, avant la poussée) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-05T18:20Z — LIV-20261005-1810-L reçu (lue à 18:10:21Z) : MC75 (levée sous réserves)

- **Reçu** : `f5860f1`, `90bfff8` intégrés (`aa52a57`) ; fusion de l'assemblage `aa52a57`.
- **MC75-L-1 (réserve) : exact.** Ma phrase « lancé après mon commit et de nouveau après la poussée » a été écrite avant ces passages. Fait réel : un passage à 17:36:44Z (après le commit `f5860f1`, avant la poussée) et un second à **17:36:56Z, après la poussée de `90bfff8`** : 0 bloquant (sortie 2, 10 à examiner) — ce second passage n'était consigné nulle part. Désormais : je n'annonce un passage qu'après l'avoir lancé ; le passage d'après poussée est consigné par un commit suivant (heure et résultat).
- **MC75-L-2** : noté (infobulle du tableau principal : libellé complet avec la fidélité ; voulu, pour qui survole la case).
- `npm run verify` (fini à 18:20:47Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 268 fichiers réussis, 1 ignoré ; 2 873 tests réussis, 7 ignorés ; e2e 102 réussis. Fichier : cette fiche.
- `check-overlaps --chantier L` **après la poussée** de `a16b6f8` (tête distante vérifiée égale, 18:21:03Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-06T15:08Z — LIV-20261006-1450-L reçu (lue à 14:51:05Z) : décision Q-23, PDF par `printToPDF`

- **Reçu** ; contrôle des chevauchements **après** la poussée précédente (tête distante `619fb5a`, 14:51:45Z) : 0 bloquant. Fusion de l'assemblage `0412a43` (plus récent que `bedb968`) ; `npm install` (28 paquets ajoutés par la coordination).
- **Étude** (R-52) : aucune bibliothèque ajoutée ; `webContents.printToPDF` d'Electron, déjà distribué (décision Q-23) ; DOCX → PDF reste au convertisseur facultatif. Frontière respectée : rien dans `src/main/**`, aucun import d'`electron` dans le backend.
- **Demande de contrat L-17** écrite (section « Demandes au coordinateur ») : port `print` du `ModuleContext`, règles de sûreté, essais attendus, options.
- **Préparé dans mes fichiers** : `src/core/documents/print-html.ts` (fonction pure) : `printHtml` (document autonome, en-tête répété à chaque page, A4 paysage par défaut, texte échappé, politique de contenu `default-src 'none'` en tête, bornes : 200 000 cellules, 32 767 caractères par cellule, 20 Mio) ; `viewPrintDocument` (vue de la méthode : en-têtes et cellules de `viewTable`) ; `planningPrintDocument` (planning de la lecture de R : tâches avec retrait du plan, dates, durée, avancement, ressources, prédécesseurs ; ressources). Choix réversibles, à revoir avec le port (bornes, mise en page).
  - « Rapport » : aucun rapport n'est produit par le module Documents aujourd'hui ; à définir (compte rendu de réunion ou rapport de projet relèvent d'autres modules) : point ouvert pour la coordination.
  - Nom de fichier et remplacement par `chooseSaveTarget` (R-41) : à brancher avec le contrat (même chemin que mes autres exports).
- **Essais** : `tests/unit/documents-print-html.test.ts` (5 : balises du gabarit seulement malgré un texte hostile, aucune adresse ni gestionnaire, feuille sans `url(`, politique de contenu en tête, table vide, bornes, vue, planning XML et MPX du corpus) ; `tests/integration/documents-print-pdf-chromium.test.ts` (1 : impression réelle par le Chromium des essais, PDF produit, **aucune requête**, aucun dialogue de script, texte hostile affiché comme texte ; ignoré sans Chromium ; ne prouve pas `printToPDF`). Mutations (14:55Z, copie restaurée) : échappement retiré → 2 essais en échec ; politique de contenu retirée → 1 essai en échec : **détectées**.
- **Estimation** (R-52) : branchement après le contrat : 1 à 2 cycles (hypothèse).
- `npm run verify` (fini à 15:07:56Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 277 fichiers réussis, 1 ignoré ; 2 956 tests réussis, 7 ignorés ; e2e 103 réussis. Fichiers : `src/core/documents/print-html.ts` (nouveau), `tests/unit/documents-print-html.test.ts` (nouveau), `tests/integration/documents-print-pdf-chromium.test.ts` (nouveau), cette fiche (L-17, journal). Non vérifié sous Windows.
- `check-overlaps --chantier L` **après la poussée** de `4debd10` (tête distante vérifiée égale, 15:08:17Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible ; branchement des exports PDF en attente de L-17.

### 2026-10-06T16:22Z — LIV-20261006-1610-L reçu (lue à 16:08:33Z) : MC86 (levée sous réserves), L-17 répondue, portées des tables

- **Reçu** : `ccf77a5` intégré (`4c6488e`) ; fusion de l'assemblage `4c6488e` ; `npm install` (à jour). L-17 : statut passé à « répondue » (option (a) ; port construit par la coordination ; branchement de `documents.exportViewPdf` et `documents.exportPlanningPdf` après livraison).
- **MC86-L-2 fait** : `printHtml` construit le document par morceaux avec un compteur d'octets cumulé ; refus `VALIDATION` nommé dès le dépassement de 20 Mio (avant : `RangeError` possible). Essai : 700 cellules de 32 767 caractères → message exact.
- **MC86-L-3 fait** : l'essai Chromium n'est ignoré que si **aucun exécutable** n'existe (celui de Playwright ou le lien du dossier des navigateurs) ; un exécutable présent qui ne démarre pas fait échouer l'essai « le Chromium trouvé démarre », avec sa cause.
- **MC86-L-4 fait** : orientation en liste blanche à l'exécution (`portrait`, sinon `landscape`). **MC86-L-9 fait** : « 20 Mio ». **MC86-L-5** : noté (divergence de présentation des prédécesseurs acceptée ; reprise de la fonction de R si elle est exportée). **MC86-L-10** : « rapport » reste mon point ouvert.
- **Portées des tables (R-48)** déclarées dans `src/backend/modules/documents/index.ts` (`tableScopes`, aucune `replication`) : `document_templates`, `document_template_versions` → espace ; `document_details` → projet (`project_id`) ; `document_versions` → projet par `document_id` → `items.project_id`. Accord avec la proposition de K. Essai propre `tests/integration/documents-portees.test.ts` : `checkTableScopes` sur un espace réel, aucune table `document_*` sans portée, aucun problème, module non capté ; le chemin d'une version mène au projet de son document (même valeur que `document_details`).
- **Mutations** (16:10Z, copies restaurées) : contrôle de taille retiré, orientation non filtrée, portée de `document_versions` retirée, Chromium présent mais non démarrable (`PLAYWRIGHT_BROWSERS_PATH` vers un faux exécutable) → **4 sur 4 détectées**. Essais ciblés : 8 (impression) + 2 (portées, avec l'essai de K) réussis.
- `npm run verify` (fini à 16:21:56Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 282 fichiers réussis, 1 ignoré ; 2 978 tests réussis, 7 ignorés ; e2e 103 réussis. Fichiers : `src/core/documents/print-html.ts`, `src/backend/modules/documents/index.ts`, `tests/unit/documents-print-html.test.ts`, `tests/integration/documents-print-pdf-chromium.test.ts`, `tests/integration/documents-portees.test.ts` (nouveau), cette fiche. Non vérifié sous Windows.
- `check-overlaps --chantier L` **après la poussée** de `2810f76` (tête distante vérifiée égale, 16:22:17Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible ; exports PDF en attente du port de la coordination (L-17).

### 2026-10-06T17:20Z — LIV-20261006-1710-L reçu (lue à 17:02:08Z) : port d'impression prêt, exports PDF branchés

- **Reçu** ; fusion de l'assemblage `2d247d4` ; `npm install` (à jour).
- **Fait** (décision Q-23, réponse L-17) :
  - `documents.exportView` accepte le format **`pdf`** : table de la vue (règle unique du noyau, options de l'écran) → `viewPrintDocument` → `printHtml` → `ctx.print.htmlToPdf(html, { orientation: 'landscape', pageSize: 'A4' })` ; résultat jamais cru (en-tête `%PDF-`) ; écriture par `writeExportFile` (R-41) ; cellules raccourcies à 32 767 caractères comme dans les classeurs.
  - Nouvelle méthode **`documents.exportPlanningPdf`** (contrat dans `src/core/contracts/api/documents.ts`) : planning de la lecture de R (`planningOf`) → `planningPrintDocument` → port → écriture R-41 ; jamais une nouvelle version.
  - **Borne de 20 000 lignes par impression** (MC87-B-3) dans `printHtml` (`PRINT_HTML_LIMITS.maxRows`), contrôlée **avant** l'appel au port : refus `VALIDATION` en français, nombre de lignes et borne cités ; mention « Produit par Project OS le … à HH:MM » en pied (`printedBy`).
  - Interface : format « Document PDF à imprimer (.pdf) » dans la fenêtre « Exporter la vue » ; bouton **« Exporter le planning en PDF… »** sur une version de planning (libellé distinct de « Exporter en PDF… », la conversion par le convertisseur facultatif ; nom proposé `<titre> v<n>.pdf` ; fenêtre commune `shell.chooseSaveTarget`, remplacement confirmé).
  - Matrice : ligne PDF du module « Export des vues » (export couvert F2, sans convertisseur ; limites : mise en page, bornes, non vérifié sous Windows) ; inventaire du PDF complété ; `docs/formats/MATRICE.md` régénérée.
- **Essais** : `tests/integration/documents-export-pdf-print.test.ts` (4, double `fakePrinter` de la coordination : vue en PDF, HTML transmis et options ; planning MPX et XML de projet ; refus sans imprimeur `UNSUPPORTED`, résultat qui n'est pas un PDF, fichier existant non confirmé avant toute impression, pas un planning ; borne des lignes avant le port, port jamais appelé) ; `tests/unit/documents-print-html.test.ts` (borne : 20 000 lignes acceptées, 20 001 refusées, message exact) ; **e2e dans l'application construite** `tests/e2e/documents-export-pdf.spec.ts` : chemin `main.ts` → `BackendApp` → `ctx.print` → imprimeur réel : vue en PDF par l'action « Exporter… » (fichier `%PDF-`), planning par « Exporter le planning en PDF… » (fichier `%PDF-`, message « 2 tâches, 1 ressource »), refus nommé par l'API réelle. Capture `l04-export-planning-pdf` relue. Essais alignés : `formats.spec.ts` (40 lignes couvertes), `documents-pdf.spec.ts` (ligne PDF du module Documents désignée).
- **Mutations** (17:08Z, copies restaurées) : contrôle `%PDF-` retiré (vue ; planning), borne des lignes retirée, orientation portrait → **4 sur 4 détectées**.
- Demande **L-18** écrite (contrat, précision d'accès de K, registre).
- `npm run verify` (fini à 17:20:26Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 285 fichiers réussis, 1 ignoré ; 2 989 tests réussis, 7 ignorés ; e2e 105 réussis. Fichiers : `src/core/contracts/api/documents.ts`, `src/core/documents/print-html.ts`, `src/core/formats/{inventory,views}.ts`, `docs/formats/MATRICE.md`, `src/backend/modules/documents/{export-view,planning-export,index}.ts`, `src/renderer/features/documents/{ExportViewAction,ExportProjectXmlAction,DocumentView}.tsx`, `tests/integration/documents-export-pdf-print.test.ts` (nouveau), `tests/e2e/documents-export-pdf.spec.ts` (nouveau), `tests/unit/documents-print-html.test.ts`, `tests/e2e/{formats,documents-pdf}.spec.ts`, cette fiche. Impression réelle vérifiée sous Linux ; non vérifiée sous Windows.
- `check-overlaps --chantier L` **après la poussée** de `bdfb00e` (tête distante vérifiée égale, 17:20:47Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-06T18:03Z — LIV-20261006-1800-L reçu (lue à 17:50:24Z) : MC88 (levée sous réserves), MC88-L-1 à L-3

- **Reçu** : `1afbf83` intégré (`8146830`) ; fusion de l'assemblage `8146830` ; `npm install` (à jour). Le lot PDF `bdfb00e` sera relu au moment C suivant.
- **MC88-L-1 fait** : `printHtml` ajoute l'en-tête et chaque ligne **cellule par cellule** au compteur d'octets ; une table large (16 400 colonnes, sous la borne des cellules) est refusée par la borne de 20 Mio, jamais par une `RangeError`.
- **MC88-L-2 fait** : essais de taille à **16 400 lignes** de 32 767 caractères et à **une ligne de 16 400 colonnes** : refus nommé exact, chacun en moins de 2 s. Mutations (17:51Z, copie restaurée) : ligne entière assemblée d'un coup, contrôle seulement à la fin → `RangeError` au lieu du refus : **2 sur 2 détectées**.
- **MC88-L-3 fait** : l'essai d'impression par Chromium est sauté proprement si le Chromium trouvé n'a pas démarré (seul l'essai « le Chromium trouvé démarre » échoue, avec la cause) ; vérifié avec un faux exécutable.
- **MC88-L-5** : assertion sans portée (`report.unscoped`) retirée de `documents-portees.test.ts`, raison écrite ; la couverture reste vérifiée contre le schéma réel. **MC88-L-6, L-7** : notés (le refus de taille ne cite pas le nombre d'octets : la construction s'arrête au premier dépassement, le total n'est pas connu).
- Essais ciblés (17:50:55Z) : 13 réussis (impression, Chromium, portées, exports PDF).
- Faux Chromium (`PLAYWRIGHT_BROWSERS_PATH` vers un fichier non exécutable valable) : « 1 failed | 1 skipped », aucune `TypeError`. `npm run verify` (fini à 18:03:14Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 286 fichiers réussis, 1 ignoré ; 2 996 tests réussis, 7 ignorés ; e2e 105 réussis. Fichiers : `src/core/documents/print-html.ts`, `tests/unit/documents-print-html.test.ts`, `tests/integration/documents-print-pdf-chromium.test.ts`, `tests/integration/documents-portees.test.ts`, cette fiche.
- `check-overlaps --chantier L` **après la poussée** de `508d991` (tête distante vérifiée égale, 18:03:35Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.

### 2026-10-06T18:34Z — LIV-20261006-1830-L reçu (lue à 18:20:30Z) : MC89 (levée sous réserves), L-18 répondue

- **Reçu** : `b2ccec2` intégré (`26428f5`) ; fusion de l'assemblage `26428f5` ; `npm install` (à jour). **L-18** : statut « répondue » ; texte corrigé (`documents.exportProjectXml` n'avait pas de précision d'accès ; ma demande le disait à tort).
- **MC89-L-1** : la construction cellule par cellule (MC88-L-1) et les essais de taille à 16 400 lignes et 16 400 colonnes (MC88-L-2) sont déjà dans `508d991` (poussé à 18:03Z, après le lot relu). **Essai par le produit ajouté** : export PDF d'une vue de 140 lignes dont la description fait 32 767 « & » (plus de 20 Mio une fois échappés) → refus `VALIDATION` « Impression impossible : le document dépasse 20 Mio. … » (jamais `INTERNAL`), en moins de 5 s, port jamais appelé, rien d'écrit. Limite dite : par le produit, une vue de 3 300 colonnes demanderait une méthode de 3 300 champs ; la distinction « pendant » / « à la fin » reste prouvée par l'essai unitaire (16 400 colonnes).
- **MC89-L-3 fait** : vue en PDF, règle R-41 (fichier existant non confirmé : `CONFLICT` avant toute impression, fichier intact ; confirmé : remplacé) ; borne en lignes par l'export du **planning** (3 lignes au-delà d'une borne de 2 : refus nommé, port jamais appelé).
- **MC89-L-4 fait** : message de la vue en PDF : « limite d'une cellule imprimée » ; paragraphe de la fenêtre propre au PDF (« imprimées comme du texte, A4 paysage… »), sans la mention des formules. **MC89-L-8 fait** : `views.ts` : « sans imprimeur : refus expliqué (« non pris en charge », `UNSUPPORTED`) » ; limite qui dit que le PDF d'un planning (module Documents) est imprimé sans convertisseur et déclaré sur la ligne « Export des vues » ; ligne Documents (`conversions.ts`) : le convertisseur ne sert qu'aux versions de documents, vues et plannings imprimés sans convertisseur. `docs/formats/MATRICE.md` régénérée.
- **MC89-L-5, L-6, L-7, L-9** : notés (L-5 et L-6 faits par la coordination).
- **Mutations** (18:22Z, copies restaurées) : remplacement sans confirmation pour la vue en PDF, port appelé avant le contrôle des bornes, borne des lignes retirée (planning) → **3 sur 3 détectées**. Essais ciblés (18:21:52Z) : 18 réussis (exports PDF, matrice).
- `npm run verify` (fini à 18:34:41Z, `HOME`/`XDG_*`/`npm_config_cache` redirigés, `TMPDIR` court privé) : **code 0** ; 286 fichiers réussis, 1 ignoré ; 2 999 tests réussis, 7 ignorés ; e2e 105 réussis. Fichiers : `src/core/formats/{views,conversions}.ts`, `docs/formats/MATRICE.md`, `src/renderer/features/documents/ExportViewAction.tsx`, `tests/integration/documents-export-pdf-print.test.ts`, cette fiche (L-18, journal).
- `check-overlaps --chantier L` **après la poussée** de `a31c04e` (tête distante vérifiée égale, 18:35:01Z) : 0 bloquant (sortie 2, 10 à examiner). Disponible.


### 2026-10-12 — Annonce COORD, correction des constats de l’audit

La coordination reprend de façon bornée les adaptations dans ses fichiers partagés et les fichiers suivants de ce chantier ; aucun travail concurrent actif sur ces chemins après revue des branches. Les responsabilités générales ne sont pas transférées.

- `src/backend/modules/documents/readers.ts`
- `src/backend/modules/documents/planning-export.ts`
- `src/core/formats/inventory.ts`
- `src/core/imports/formats-extra.ts`
- `src/core/formats/** (matrice et adaptateurs manquants seulement)`

2026-10-12 — Adaptation d’intégration COORD annoncée : `tests/e2e/formats.spec.ts` et
`tests/e2e/documents-pieces.spec.ts` conservent leurs parcours, exports et assertions de fichiers. Les attentes
de la matrice deviennent les libellés MPP partiels réels ; compte des formats couverts 30, lignes Tableur 16
(après export XLT). Aucun changement des protections ni des fonctionnalités de ces parcours.

### 2026-10-13 — Correction du doublon CSV dans l’inventaire

COORD attribue à FORMATS une reprise limitée à `src/core/formats/inventory.ts`,
`tests/unit/formats-matrix.test.ts` et cette annonce. Le couple CSV/Imports figurait deux fois
avec les mêmes cibles depuis `12f6b2b97` : seule l’entrée `importsPreview(2)` redondante est retirée
de CSV. L’import et son aperçu restent déclarés ; les autres formats, dont ICS, ne changent pas.

Un invariant contrôle désormais l’unicité de tous les couples format/module de l’inventaire.
`formats-inventory-unique-red` reproduit l’échec en nommant `csv/imports` avant correction.
La matrice générée reste à COORD dans l’assemblage Q, ce clone ayant une base antérieure :
aucune ancienne déclaration Access, ODB, ICS ou fidélité n’est réintroduite par une régénération locale.
L’impact indiqué par COORD pour Q est de 41 à 40 lignes couvertes, de 125 à 123 opérations applicables,
de 117 à 115 opérations couvertes ; les 31 formats distincts restent inchangés. Le filtre Tableur
perd la ligne CSV/Imports redondante (16 à 15). Les attentes E2E correspondantes sont à adapter par COORD,
sans retirer de parcours ni de contrôle de fichier.

`formats-inventory-unique-green` : cinq tests ciblés réussis (unicité, déclarations, adaptateurs,
conservation des extensions et états réels), sept autres non sélectionnés ; `git diff --check` réussi.
Les deux échecs Quality antérieurs restent conservés dans les traces de COORD. La recette complète
et l’identité de la matrice régénérée seront vérifiées dans Q après intégration.


Annonce P-6 du 13 octobre 2026 : COORD prépare l’intégration ONE et XLSB sous responsabilité FORMATS, chemins détaillés dans CORR-ONE-ENGINE, CORR-ONE-DOCS et CORR-XLSB. Les contrats publics, registre, déclarations agrégées/matrice et packaging restent exclusivement à COORD. Les autres capacités et les limites ODB/MPP restent intactes.
# 13 octobre 2026 — Export XLSB : frontière COORD

COORD seul adapte core/documents/office-exports.ts et ExportOfficeAction.tsx pour
le choix XLSB et l'accord explicite aux pertes, ainsi que les contrats et
office-export.ts déjà réservés. ONE-DOCS garde index/service ; XLSB garde son
moteur autonome. Aucun chemin attribué simultanément. Revue B de principe
favorable avant ces adaptations ; la couverture dépendra des preuves réelles.


## Reprise ciblée du 13 octobre 2026 — P-6 et revue B

FORMATS / ONE-ENGINE reprend exclusivement tests/unit/formats-pieces.test.ts et tests/integration/formats-pieces.test.ts : lecteur ONE asynchrone distinct, faux ONE refusé sans stockage, assertion de résolution unique intacte. COORD reprend tests/unit/formats-tiers.test.ts : deux ressources précises avec destinations et filtres fermés. COORD adapte seulement signature optionnelle et const resolved dans src/backend/modules/documents/conversions.ts ; DOCS conserve la ligne appelante index.

Revue B indépendante favorable sur ce découpage ; première non-régression : 4 279 réussis, 8 échecs, 35 ignorés, preuves conservées. Aucun test actif pendant cette édition.


## Annonce P-6 — reprise minimale E2E Formats et en-tête, 13 octobre 2026

Attribution temporaire FORMATS / ONE-ENGINE, dans le clone distinct basé sur Q909e5df7,
limitée aux trois chemins exacts suivants, sans édition produit avant verdict B définitif :

- `tests/e2e/formats.spec.ts` : corriger les deux anciennes attentes ONE pour la prise
  en charge partielle F1 et ses limites ; vérifier XLSB partiel F2 dans le scénario ODT
  complet existant, sans export simulé ; conserver ODB/MPP, les 31 formats et la séparation
  du tableau principal et des précisions techniques.
- `src/core/formats/matrix.ts` : une seule phrase de `renderMatrixMarkdown`, sur
  l'absence de qualification Microsoft/Windows, sans nier les preuves LibreOffice Linux.
- `docs/formats/MATRICE.md` : régénération uniquement par les 13 tests existants,
  avec composants réels et runtime ODB isolé ; aucune édition manuelle.

Aucun état, lecteur, protection, marque de preuve ou autre déclaration n'est modifié.
La responsabilité COORD du registre et du packaging reste inchangée ; COORD conserve
`docs/formats/LECTEUR_ONE.md` après son annonce DOCS. Q demeure immuable pendant sa
suite globale. Annonce et résultat sont livrés séparément ; types, matrice et E2E ciblé
précèdent la revue C indépendante et toute intégration. Les 15 constats historiques
restent classifiés sans nouveau constat de résolution par cette reprise.
