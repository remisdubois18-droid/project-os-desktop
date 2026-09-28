# Chantier L — Formats : matrice prouvée, corpus, traitement de texte ODF (lots FMT-0, FMT-1)

- **Branche** : `claude/chantier-l-formats` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-23 à UC-28 pour les formats (« Administrateur : importer et gérer des modèles documentaires » ;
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
- Interface `DocumentFormatAdapter` (`src/backend/modules/documents/docx.ts`) : l'étendre (déclaration
  d'opérations et de fidélité) et y enregistrer les nouveaux adaptateurs ; un adaptateur par famille.
- Utilitaires d'interface : ne pas créer de nouvelle copie (constat CH-11) ; une aide commune se demande.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents.ts` (méthodes `documents.*` ; transfert)
- `src/core/documents/**` (transfert) et `src/core/formats/**` (nouveau : déclaration des formats et de la matrice)
- `src/backend/modules/documents/**` (transfert ; migrations `documents.NNNN_nom`, les migrations intégrées restent
  figées)
- `src/renderer/features/documents/**` (transfert)
- `tests/unit/documents*.test.ts`, `tests/unit/content-review.test.ts`, `tests/unit/active-content.test.ts`,
  `tests/unit/formats*.test.ts`, `tests/integration/documents*.test.ts`, `tests/integration/formats*.test.ts`,
  `tests/e2e/documents*.spec.ts`, `tests/e2e/document-active-content.spec.ts`, `tests/e2e/formats*.spec.ts`,
  `tests/fixtures/formats/**`, `tests/fixtures/documents/**` (ajouts seulement, voir « Fichiers partagés »)
- `docs/formats/**` (matrice générée)
- `docs/chantiers/L-formats.md`

Tout autre fichier est en lecture seule, en particulier `docs/conception/FORMATS.md` (la coordination y reporte la
matrice générée), `src/backend/util/zip.ts` et les modules Connecteurs, Import et Extensions.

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

## Journal

(à tenir par le chantier : date et heure UTC, fait, vérifié, reste à faire)

### 2026-09-28T07:48Z — lancement
- **LIV-20260928-0746-L reçu** le 2026-09-28 à 07:48Z (session du chantier L).
- Base vérifiée : branche `claude/chantier-l-formats` = `origin/claude/cool-curie-c6snmd` au commit `ecc747c`
  (`git merge-base --is-ancestor` vérifié, aucune différence).
- Lus : `CLAUDE.md`, `docs/chantiers/README.md` (règles 1 à 13), cette fiche, `docs/coordination/README.md`,
  `docs/conception/FORMATS.md`, RC-01 à RC-04, revue `revue-2026-09-28-moment-A-KLMN.md`.
- Reste à faire : FMT-0 puis FMT-1.
