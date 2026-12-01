# BAO-13 — Modèles de livrables fournis : note de cadrage, fiche projet, procès-verbal de recette, bilan de projet généré

- **Préalables** : aucun pour l'étape 1 (elle peut partir tout de suite).
  **Jeton CH-131 (relance D-264/D-265)** : la relance de BAO-16 reprend le jeton du contrat des documents pour ses étapes E1 à E5
  (`documents-exports.ts`, et `print-html.ts` pour la figure « graphique ») ; l'étape 2 de BAO-13 passe après elle. *(Orchestrateur, moment A, D-265, contre-relecture.)*
  L'étape 2 attend **SCHEMAS T0** (titulaire des ajouts
  au contrat des documents pendant la vague, CH-131) et la désignation par la coordination d'un **seul** responsable entre
  BAO-13, BAO-14 et BAO-16 (voir « Étapes »). BAO-14 (recette) **dépend** de BAO-13 pour le modèle de procès-verbal (frontière
  ci-dessous), pas l'inverse.
- **Branche** : `claude/bao-13-modeles-livrables`
- **UC** : UC-23 (modèles fournis neutres, sans appartenance, décision R-16), UC-24 (emplacements reliés aux champs configurés,
  liaison par le nom), UC-25 (document prérempli, valeur absente signalée, jamais inventée) ; UC-22 pour le bilan de clôture.
  D'après `docs/USE_CASES.md` l. 40 et 46-48.
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 (quatre entrées du catalogue de modèles) intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; reste : étape 2 (bilan généré par les étapes, jalons et chiffres ; contrat des documents, un seul responsable à désigner, question 1 au propriétaire)
- **Niveau du modèle** : **niveau 2, Sonnet 5.5** pour l'étape 1, confirmé par la coordination (2026-11-19) : travail routinier
  (quatre entrées d'un catalogue pur, sur un moule existant, et leurs essais) ; aucune donnée personnelle, aucun droit.
  **Niveau 1, Opus 5.5, effort moyen** si la coordination ouvre l'étape 2 (contrat des documents).
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Parties prenantes, livrables » parmi
  les outils utiles à lancer maintenant. Mission tirée de la ligne BAO-13 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` l. 42) : « Modèles de livrables fournis : note de cadrage, fiche projet,
  procès-verbal de recette, bilan de projet généré » ; manque relevé : « trois modèles génériques seulement
  (`src/core/documents/library.ts:30-66`) » ; taille estimée « petit à moyen ». (Le relevé cite l. 30-66 ; le tableau `LIBRARY`
  va en réalité de l. 30 à l. 84 : c'est cette borne que la fiche emploie.)

  Le chantier ajoute **quatre modèles génériques** à la bibliothèque fournie, au même titre que les trois existants (note,
  compte rendu, tableau de suivi) : neutres, sans appartenance, sans nom d'organisation, prévisualisables, ajoutés à l'espace
  par une copie qui appartient à la personne (« Ajouter à mes modèles »), puis reliés et générés par le parcours existant.
  Deux règles du propriétaire (`CLAUDE.md`), à tenir mot pour mot :
  - « la méthodologie Exempleville est un pack facultatif, jamais une règle codée dans le noyau » : aucun modèle propre à une
    organisation, aucune phase ni nomenclature Exempleville ;
  - « `Expression_Besoin` a été retiré comme livrable autonome et son contenu utile a été absorbé par la Note de cadrage. Ne le
    réintroduis pas sans décision explicite » (aussi `docs/DECISIONS.md` l. 270, `docs/ANALYSE.md` l. 19) : **aucun modèle
    « Expression de besoin »** ; le besoin, le contexte et les objectifs sont des sections de la note de cadrage.

  Le contenu des modèles vient **seulement** de R3 à R6 de cette fiche. N'emploie aucune aide de rédaction, archive ou charte
  propre à une organisation ; aucune phase, nomenclature de fichier, palette ni en-tête d'organisation.

  **Étapes, dans l'ordre, chacune livrable seule :**
  1. **Quatre modèles dans la bibliothèque.** Note de cadrage, fiche projet, procès-verbal de recette, bilan de projet. Ils
     n'emploient que les blocs existants (`title`, `heading`, `field`, `text`, `table` : `src/core/documents/wordml-build.ts`
     l. 7-12) et les sources de données existantes (`src/core/documents/sources.ts` : projet, champs du projet, champs du
     document, génération, listes d'éléments par type avec filtre « tous / ouverts / terminés »). Le bilan est « généré » en ce
     sens : la génération ordinaire le préremplit avec la fiche projet et les listes d'éléments (actions, décisions, risques,
     changements… selon la méthode), le reste est à rédiger.
  2. **(Non ouverte au moment A) Bilan nourri par les étapes et les jalons.** Une liste « Étapes du projet » (libellé, statut,
     fin prévue, date de validation) et quelques nombres (éléments en retard, terminés) comme sources de génération. Cela change
     `sourceCatalog` (`sources.ts`), le modèle de rendu construit par le service des documents (zone SD) et peut-être le contrat
     `src/core/contracts/api/documents.ts` (`ListBinding` désigne un `typeKey`). La session **ne la code pas** : elle écrit la
     demande, avec la forme proposée, et s'arrête là (voir Q1). Elle ne s'ouvrira qu'après SCHEMAS T0 ; un seul
     responsable désigné par la coordination entre BAO-13, BAO-14 (étape 4 : mêmes fichiers) et BAO-16 (CH-134).

## Résultats attendus

- **R1 — Catalogue.** `documents.library` rend les trois modèles d'avant, **dans le même ordre et sans changement** (clés,
  versions, emplacements), puis les quatre nouveaux, à la version 1 : `generique.note_cadrage`, `generique.fiche_projet`,
  `generique.pv_recette`, `generique.bilan_projet` (clés proposées ; la session les fixe et ne les change plus ensuite). Essai :
  `tests/integration/bao13-bibliotheque.test.ts` (rouge d'abord).
- **R2 — Neutralité.** Pour chaque nouveau modèle : aucun problème à l'aperçu, emplacements aux noms neutres
  (`^[a-z_]+$`), aucune métadonnée identifiante, aucune partie `docProps`. L'essai existant `tests/unit/documents.test.ts`
  l. 299-312 parcourt déjà tout `LIBRARY` : il doit rester vert sans retouche. Garde nouvelle
  (`tests/unit/bao13-gardes.test.ts`) : aucun texte du catalogue (nom, description, blocs) ne contient un terme d'une
  **liste fermée**, insensible à la casse et aux accents : `exempleville`, `structure`, `dsi`, `expression de besoin`,
  `expression du besoin`, `expression_besoin` ; aucune clé ni emplacement ne contient `expression`. La garde parcourt tout
  `LIBRARY`. Au moins trois mutations tuées (dont : un modèle « Expression de
  besoin » ajouté ; un nom d'organisation dans une description ; un emplacement accentué).
- **R3 — Note de cadrage.** Sections génériques qui absorbent le contenu utile d'une expression de besoin : contexte, besoin et
  objectifs, périmètre (inclus, exclus), parties prenantes, contraintes et hypothèses, risques initiaux, jalons envisagés,
  estimation des moyens, organisation et décisions attendues, critères de réussite. Tableau facultatif « Risques initiaux »
  (liste). Essai : emplacements et intitulés attendus écrits à la main dans `bao13-bibliotheque.test.ts`.
- **R4 — Fiche projet.** Identité du projet (nom, code, description, méthode : sources `project.*` existantes), responsable,
  dates, objectifs, budget envisagé, étape en cours (texte), tableau des prochaines actions (liste « ouverts »). Seules
  `project.name|code|description|method` existent pour toute méthode : responsable, dates, objectifs et budget dépendent des
  champs de projet de la méthode et restent « [Valeur absente : …] » sur une méthode qui ne les a pas (dis-le au guide).
- **R5 — Procès-verbal de recette.** Objet et version recettée, période, participants, tableau des vérifications ou anomalies
  (liste), réserves, **décision à compléter par une personne**, lignes « Nom, fonction, date, visa » vides. Le procès-verbal
  porte des emplacements simples `decision`, `reserves`, `signataires`, `date_decision`, à relier à des champs du document
  saisis par une personne ; sans correspondance : « [Valeur absente : …] ». Les trois formulations possibles (« prononcée »,
  « prononcée avec réserves », « refusée ») figurent en texte d'aide, jamais préremplies. **Ces quatre noms sont le contrat
  avec BAO-14** : fixés à l'étape 1, écrits au journal (la coordination aligne la fiche BAO-14). Aucune signature
  électronique (BAO-21 « visa » n'est pas à toi). Essai : la génération sans correspondance de `decision` rend
  « [Valeur absente : …] », jamais une décision.
- **R6 — Bilan de projet.** Rappel des objectifs, ce qui a été livré, écarts (délais, coûts, périmètre), décisions, risques
  rencontrés, enseignements, suites à donner ; tableaux reliables aux listes d'éléments terminés et ouverts.
- **R7 — Parcours réel.** E2e `tests/e2e/bao13-modeles-livrables.spec.ts` sur le produit construit : panneau « Modèles fournis
  (exemples modifiables) » → les sept modèles visibles ; « Aperçu » de la note de cadrage ; « Ajouter à mes modèles » ;
  « Choisir la méthode » (une méthode fournie qui a le type « Document ») ; relier ; générer dans un projet ; le document a la
  version 1 et le compte rendu de génération signale les valeurs absentes. Intégration : `addFromLibrary` puis génération pour
  **chacun** des quatre modèles (`bao13-bibliotheque.test.ts`), sans valeur inventée. Les deux essais existants qui figent
  « trois modèles » sont adaptés par les passages bornés ci-dessous et doivent être verts.
- **R8 — Liaison par le nom.** Pour chaque modèle, les emplacements simples qui portent le nom d'une donnée existante d'une
  méthode fournie se relient seuls (`autoBind`, `src/core/documents/auto-bindings.ts` l. 68-95) ; aucun emplacement n'est
  « ambigu » sur cette méthode. Essai pur `tests/unit/bao13-liaison.test.ts` (méthode fournie réelle, valeurs attendues
  écrites à la main). Nomme au journal la méthode fournie employée.
- **R9 — Guide.** Chapitre 8, section « Bibliothèque générique » : les sept modèles, ce que chacun préremplit, la frontière avec
  la recette (BAO-14).

## Fichiers attribués (seuls modifiables)

- `src/core/documents/library-deliverables.ts` (nouveau : les quatre modèles, exportés en un tableau ; pour éviter un import
  circulaire avec `library.ts` : `import type { LibraryTemplate } from './library'` — type seul — ou typage par `LibraryBlock`
  de `wordml-build.ts`)
- `tests/unit/bao13-*.test.ts`
- `tests/integration/bao13-*.test.ts`
- `tests/e2e/bao13-*.spec.ts`
- `tests/fixtures/bao13/**`
- `docs/chantiers/BAO-13-MODELES-LIVRABLES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/08-documents-modeles.md` : dans la section « ## Bibliothèque générique » (l. 171-182) seulement : un paragraphe
  nouveau qui présente les quatre modèles de livrables et la frontière avec la recette. Exception permise : la phrase « trois
  modèles neutres, sans appartenance » (l. 173), que le chantier rend fausse, est réécrite ; cite-la au journal, avant et après.
  Rien hors de cette section.

## Passages bornés

- `src/core/documents/library.ts` : **seulement** une ligne d'import de `library-deliverables.ts` et, à la fin du tableau
  `LIBRARY` (l. 30-84), une ligne `...DELIVERABLE_TEMPLATES,` après le troisième modèle (avant `];`, l. 84). Aucune autre ligne,
  aucun modèle existant changé (leur version et leur contenu sont repris par les copies déjà faites dans les espaces).
  Zone **COORD** : le registre inscrit `UC23.bibliotheque-generique` (`library.ts`) au chantier FORMATS, **clos**, dont la
  zone est transférée à COORD (`REGISTRE_RESPONSABILITES.md` l. 81 et l. 536) ; la zone SD ne couvre pas
  `src/core/documents/**`. Passage borné accordé par la coordination (2026-11-19), qui ajoute l'entrée CH au registre.
- `tests/integration/documents.test.ts` l. 455 : la liste attendue reçoit les quatre clés nouvelles à la suite des trois
  existantes, rien d'autre. `tests/e2e/documents.spec.ts` l. 225 : `toHaveCount(7)`, rien d'autre. Passages accordés par la
  coordination (zone SD, sans session), 2026-11-19.
- Étape 2 : **aucun passage accordé au moment A**. Les fichiers qu'elle toucherait (`src/core/documents/sources.ts`, zone COORD ;
  `src/backend/modules/documents/service.ts`, zone SD, active ; `src/core/contracts/api/documents.ts`) restent fermés tant que la
  coordination n'a pas répondu à la demande. Étape 2 : après SCHEMAS T0 (CH-131) ; un seul responsable désigné par la
  coordination entre BAO-13, BAO-14 et BAO-16.

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-13

**Ce qui existe (vérifié dans le code de `4963815d` ; ne le réécris pas, règle CH-12)**

- Catalogue et principes : `src/core/documents/library.ts` l. 1-12 (modèle « ANONYME et SANS APPARTENANCE », aucune partie
  `docProps`, emplacements aux noms neutres ; une évolution du catalogue ne touche jamais les copies). Les trois modèles :
  l. 30-84 (`generique.note`, `generique.compte_rendu`, `generique.suivi`). Suis leur forme exacte (`key`, `version: 1`, `name`
  avec « (modèle générique) », `description`, `blocks`).
- Construction du fichier : `documentXmlOf` (`wordml-build.ts` l. 51-56) ; un bloc `table` produit une ligne d'en-tête et une
  ligne `{{liste.colonne}}` répétée (l. 36-47). **Piège** : pas de tableau fixe (lignes de visa) : écris-les en blocs `field` à
  texte vide ou en `text`. N'ajoute aucune sorte de bloc (`wordml-build.ts` est hors de ta zone) ; s'il en faut une, demande.
- Service (zone SD) : `documents.library` et `documents.addFromLibrary` lisent `LIBRARY` tel quel
  (`src/backend/modules/documents/service.ts` l. 1785-1810) : **aucune ligne du service à changer** pour l'étape 1.
- Écran (zone SD) : le panneau « Modèles fournis » liste ce que rend `documents.library` ; rien à changer.
- Liaison par le nom : `autoBind` (`auto-bindings.ts` l. 68-95) compare l'emplacement à la clé et au libellé de chaque donnée
  (`namesOf`, l. 57-62) ; une liste n'est jamais reliée seule. Choisis les noms d'emplacements pour qu'ils se relient sur une
  méthode fournie (par exemple `code`, `description`, `echeance`, `responsable` si la méthode les a) ; **piège** : `date` se
  relie à « Date de génération » ; un nom porté par deux données reste « ambigu » (R8 le vérifie).
- Sources disponibles (`sources.ts` l. 29-68) : `project.name|code|description|method`, `project.fields.*`, `doc.*`,
  `doc.fields.*`, `generation.date|author|version`, et une liste par type d'élément (sauf le type du document), filtre
  `all | open | closed` (`documents.ts` l. 36-38). **Aucune** source pour les étapes, les jalons d'étape, le budget calculé ou
  la clôture : ne le promets pas à l'étape 1.
- Modèle d'exemple relié d'office (A2) : `src/core/documents/example-model.ts` l. 14 garde `generique.suivi` ; ne change pas
  ce modèle ni sa clé.
- Méthodes : les livrables « note de cadrage », « procès-verbal de recette », « bilan » existent seulement comme **valeurs
  d'un champ `nature`** dans des méthodes de la bibliothèque (`src/core/methods/library/hybride-1.0.0.ts` l. 304-310,
  `cycle-v-2.0.0.ts` l. 282) : ne touche pas `src/core/methods/**`. Aucun modèle n'est associé d'office à une méthode :
  l'association reste volontaire et réversible (UC-24, R-16).

**Frontière avec BAO-14 (recette, préparée par un autre agent)**

- **BAO-13 fournit le modèle** `generique.pv_recette` : sa clé, ses intitulés, ses emplacements et leur sens. À la fin de
  l'étape 1, écris au journal la **liste exacte des emplacements** (nom, simple ou liste, colonnes d'une liste, sens) : c'est ce
  que BAO-14 relie.
- **BAO-14 le remplit** : données de la campagne de recette, correspondances, génération du procès-verbal depuis sa campagne.
  Les emplacements `decision`, `reserves`, `signataires`, `date_decision` sont ceux que BAO-14 relie aux champs du formulaire
  de génération (verdict, réserves, signataires, date). BAO-14 ne modifie pas `library-deliverables.ts` ni `library.ts`. S'il lui faut un emplacement de plus, il écrit une demande ;
  BAO-13 (ou la coordination, si BAO-13 est clos) publie le modèle à la **version 2** (les copies déjà ajoutées gardent la
  version 1, `library.ts` l. 8-9).
- Ni BAO-13 ni BAO-14 ne prononcent la recette : la décision est écrite par une personne (`CLAUDE.md` : aucune validation
  officielle à la place d'un humain).

**Essais d'autres chantiers qui figent une liste**

- `tests/integration/documents.test.ts` l. 455 : `expect(lib.map((l) => l.key)).toEqual([...trois clés...])` deviendrait rouge
  (zone SD, essais `documents*`) : passage borné accordé (voir « Passages bornés »), cette seule ligne.
- `tests/e2e/documents.spec.ts` l. 225 : `toHaveCount(3)` deviendrait rouge : passage borné accordé, cette seule ligne
  (`toHaveCount(7)`). Le reste du fichier (l. 234, premier modèle `generique.note v1`) reste vert si l'ordre est gardé.
- `tests/integration/doc-modeles-deux-postes.test.ts` l. 87 prend `[0]` : reste vert si l'ordre est gardé (vérifie-le).
- Tout autre essai rouge : demande, l'orchestrateur l'adapte.
- La capture `docs/guide/images/d05-bibliotheque.webp` peut montrer trois modèles : signale-la en demande, ne la refais pas.
- Aucune méthode d'API, aucune table, aucune migration : `recovery-fields.ts`, `recovery-fields-inventory.test.ts`,
  `f3b-garde-inventaire.test.ts`, `migrations-frozen.test.ts`, `connectors-portees.test.ts`, `presets-sans-assistant.test.ts`,
  `catalog.ts` et `anonymize.ts` ne changent pas. Les modèles ne gardent ni nom ni texte libre d'une personne.

**Risques de chevauchement (vague D-258 et D-259)**

- **BAO-7** (météo et rapport d'avancement) : aucun fichier commun. BAO-7 ajoute à `src/core/communications/library.ts` et sa
  fiche dit « ne touche pas `src/core/documents/library.ts` ». La fin de `LIBRARY` et la phrase « trois modèles neutres » ne
  sont touchées que par BAO-13 dans la vague. BAO-21 ajoute une section ailleurs dans le guide 08, sans conflit.
- **Contrat des documents** : SCHEMAS en est le titulaire pendant la vague (CH-131), BAO-16 passe après (CH-134), BAO-14
  étape 4 demande les mêmes fichiers : l'étape 2 de BAO-13 attend SCHEMAS T0 et un responsable unique.
- **BAO-14** : frontière ci-dessus. **BAO-16** (exports et impression) : n'ajoute pas de format ; les modèles restent DOCX.
- **SCHEMAS** (figure de `print-html.ts`), **EDITEUR** (Lexical) : sans lien avec la bibliothèque DOCX.
- **SD** (session active, documents) : aucune ligne de sa zone touchée à l'étape 1.

## Demandes au coordinateur

- **D1 (information, aucune action demandée sauf alignement BAO-14)** : la **publication d'un modèle exige une correspondance
  par emplacement** (essai : « Le modèle ne peut pas être publié : N problèmes de correspondance »). « Sans correspondance :
  [Valeur absente : …] » (R5) vaut donc pour un emplacement relié à une donnée sans valeur, pas pour un emplacement non relié.
  BAO-14 doit relier `decision`, `reserves`, `signataires`, `date_decision` avant de publier.
- **D2** : la capture `docs/guide/images/d05-bibliotheque.webp` peut montrer trois modèles ; non refaite (hors zone).
- **D3 (étape 2)** : **non codée**, comme demandé. Forme proposée si le propriétaire répond oui à Q1 : une liste « Étapes du
  projet » (libellé, statut, fin prévue, date de validation) dans `sourceCatalog` (`sources.ts`) et dans le modèle de rendu du
  service des documents, plus quelques nombres (éléments en retard, terminés) ; `ListBinding` désignerait un `typeKey`
  d'étape ; après SCHEMAS T0 et un seul responsable désigné entre BAO-13, BAO-14 et BAO-16.

- **D4 (étape 2, réponse 6 du propriétaire, phrase non faite)** : la phrase « Totaux du budget non repris : votre compte ne lit pas
  tout le budget du projet. » doit être dite **au seul compte qui génère**. Le compte rendu de génération (`report`) est **rangé** avec
  la version et rendu à tout lecteur du document : y écrire la phrase dirait les droits du compte qui a généré à d'autres comptes.
  Il faut donc l'ajouter à la **seule réponse** de `documents.generate` (après la transaction, jamais dans `plans[].report`) :
  `generate` (`service.ts` l. 3007 ; réponse rendue l. 3166 de la tête de départ) est **hors** des passages accordés (seuls `dataContext`,
  `assertReadsEveryUsedItem`, `divergenceReport`). Forme proposée : `dataContext` sait déjà que le budget n'est pas repris
  (`ctx.budget()` rend `null`) ; `generate` ajouterait la phrase à `notices` de la réponse (l. 3166, jamais au `report` rangé l. 3163) quand une correspondance `budget.totals`
  existe et que `ctx.budget()` est `null`, sans la ranger. Demande : un passage borné dans `generate` (deux lignes), ou la reprise
  par SD. En attendant : rien n'est dit (limite écrite au guide), aucun total ni motif n'est rangé.
- **D5 (BAO-14, effets voulus de la version 2 du procès-verbal)** : `tests/fixtures/bao14/methode.ts` (`PV_BINDINGS`, commentaire
  « v1 ») et `tests/integration/bao14-proces-verbal.test.ts` (fichiers de BAO-14) figent la version 1. Avec la v2, `addFromLibrary`
  donne l'emplacement `reserves_campagne` : sans correspondance, la publication est refusée (10 essais rouges sur 10). Vérifié à blanc
  (fixture modifiée dans le conteneur, puis remise à l'identique, rien poussé) : avec la seule entrée
  `{ slot: 'reserves_campagne', kind: 'list', typeKey: 'reserve', label: 'Réserves', filter: 'all', columns: ref→ref, titre→title,
  statut→state }`, il reste 4 essais rouges, tous sur l'effet voulu (la réserve de la campagne est maintenant écrite) : `report.lists`
  porte une seconde liste `reserves_campagne` (1 ligne) ; `restricted` et la clé rangée donnent 1 réserve au lieu de 0 (l. 71, 102,
  139 et l'essai « lecture du document… sous un compte qui ne lit pas les exécutions »). À aligner par BAO-14 ou la coordination.
- **D6 (P-6 / P-9, annonces)** : à recopier dans la fiche SD (`service.ts`, zone SD : `dataContext`, `assertReadsEveryUsedItem`,
  `divergenceReport` modifiés, plus trois lignes d'import) et dans le journal de BAO-14 (`generique.pv_recette` **v2** publiée, liste
  `reserves_campagne`, colonnes `ref`, `titre`, `statut` ; autres emplacements inchangés). Fichiers non attribués : non touchés ici.
- **D7 (information)** : `tests/unit/ui-sombre-clair-identique.test.ts` n'est pas touché par cette tranche et n'a pas été lancé
  (clone superficiel, base `990da057` non lue, `git fetch --deepen` non fait).
- **D8 (relance 1, CH-12)** : le libellé de repli du jalon, « Fin de l’étape « … » », n'est exporté nulle part : il est écrit en
  ligne dans `src/backend/modules/core/phases.ts` (l. 349 et 504), `src/backend/modules/portfolio/service.ts` (l. 482),
  `src/core/portfolio/roadmap.ts` (l. 58), `src/renderer/features/projects/PhasesTab.tsx` (l. 258) et `dataContext` (`service.ts`).
  Demande : une aide exportée unique (par exemple dans `src/core/domain/`), écrite par le responsable des étapes ; `dataContext`
  l'emploiera. En attendant, la copie de `dataContext` reste (même texte, vérifié par l'essai des jalons écrits à la main).

## Demandes reçues

Recopiées par la coordination (P-9) le 2026-11-20. *(Orchestrateur, moment A, D-265, après relecture.)*

- **Demande 3 (de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, D-264/D-265)**, facultative : à la prochaine relance de BAO-13,
  passer `tests/e2e/bao13-modeles-livrables.spec.ts` sur `hybride_1_1_0` (vue « Registre des documents ») et retirer l'option `cle`
  (l. 94) ; sans cela, l'essai reste vert sur la 1.0.0. Source : `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`,
  « Demandes au coordinateur ».

## Questions au propriétaire

- **Q1 — Jusqu'où va le « bilan généré » ?** Faut-il que le bilan reprenne aussi, tout seul, les étapes, les jalons et des
  chiffres du projet (retards, budget), ce qui demande une évolution des sources de génération ? Proposition prudente
  **appliquée en attendant** : étape 1 seulement — le bilan est prérempli par la fiche projet et les listes d'éléments déjà
  proposées ; les étapes, jalons et chiffres viendront avec l'étape 2, si vous la demandez.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).

2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.

2026-11-19 — BAO-13, étape 1 livrée sur la branche `claude/bao-13-modeles-livrables` (partie de `claude/scr-integration`).
Ceci n'est pas une clôture : l'orchestrateur intègre et vérifie sur le produit assemblé.

- **UC couverts** : UC-23 (quatre modèles neutres, sans appartenance), UC-24 (emplacements reliables par le nom), UC-25
  (génération préremplie, valeur absente signalée, rien d'inventé) ; UC-22 par le modèle de bilan (génération ordinaire seulement).
- **Étapes** : étape 1 livrée. Étape 2 non codée (voir D3).
- **Clés fixées** (ne plus changer) : `generique.note_cadrage`, `generique.fiche_projet`, `generique.pv_recette`,
  `generique.bilan_projet`, version 1, ajoutés après les trois existants (clés, versions, emplacements d'avant inchangés).
- **Fichiers créés** : `src/core/documents/library-deliverables.ts`, `tests/unit/bao13-gardes.test.ts`,
  `tests/unit/bao13-liaison.test.ts`, `tests/integration/bao13-bibliotheque.test.ts`, `tests/e2e/bao13-modeles-livrables.spec.ts`.
- **Passages bornés employés** : `src/core/documents/library.ts` (une ligne d'import, une ligne `...DELIVERABLE_TEMPLATES,`
  avant `];`) ; `tests/integration/documents.test.ts` l. 455 (quatre clés ajoutées à la liste) ; `tests/e2e/documents.spec.ts`
  l. 225 (`toHaveCount(7)`).
- **Ajouts au fichier partagé** `docs/guide/08-documents-modeles.md`, section « Bibliothèque générique » seulement.
  Phrase réécrite, avant : « trois modèles neutres, sans appartenance » ; après : « sept modèles neutres, sans appartenance ».
  Paragraphe nouveau (quatre livrables, liaison par le nom, frontière avec la recette BAO-14) inséré avant « **Copier…** propose aussi… ».
- **Contrat avec BAO-14 — `generique.pv_recette` v1, emplacements exacts** (tous noms `^[a-z_]+$`) :
  | Emplacement | Nature | Sens |
  |---|---|---|
  | `nom` | simple | nom du projet (titre) ; se relie seul à `project.name` |
  | `objet` | simple | objet de la recette |
  | `version_recettee` | simple | version recettée |
  | `periode` | simple | période de recette |
  | `participants` | simple | participants |
  | `verifications` | liste ; colonnes `ref`, `titre`, `statut` | vérifications ou anomalies |
  | `reserves` | simple | réserves (saisies par une personne) |
  | `decision` | simple | décision, saisie par une personne ; jamais préremplie |
  | `date_decision` | simple | date de la décision |
  | `signataires` | simple | signataires |
  Texte d'aide fixe (non un emplacement) : les trois formulations « prononcée », « prononcée avec réserves », « refusée ».
  Trois lignes « Nom, fonction, date, visa » vides (blocs `field` à texte vide). Aucune signature électronique.
- **Autres modèles — emplacements simples** : note de cadrage `nom, code, chef_projet, date, contexte, besoin, objectifs, perimetre,
  exclusions, parties_prenantes, contraintes, hypotheses, enveloppe_budgetaire, moyens, jalons, organisation, decisions_attendues,
  criteres_reussite` + liste `risques` ; fiche projet `nom, code, methode, date, description_projet, chef_projet, date_debut,
  date_fin, objectifs, enveloppe_budgetaire, etape_en_cours` + liste `actions` (`ref, titre, responsable, echeance, statut`) ;
  bilan `nom, code, chef_projet, date, objectifs, livre, ecarts_delais, ecarts_couts, ecarts_perimetre, enseignements, suites` + listes
  `elements_termines`, `elements_ouverts`, `decisions`, `risques`.
- **Écarts à la fiche, à connaître** : R4 cite « responsable » ; le slot est `chef_projet` (clé du champ des méthodes fournies : seul
  nom qui se relie seul). La description du projet est `description_projet` (le slot `description` serait ambigu avec le champ
  « Description » du type Document : R8 l'interdit) ; il se relie donc à la main. Le budget est le champ `enveloppe_budgetaire`.
  « Étape en cours » est un texte saisi. Sur une méthode sans ces champs de projet : « [Valeur absente : …] » (dit au guide).
- **R8** : méthode fournie employée : **cycle hybride 1.0.0** (`hybride_1_0_0`, type Document `document`). Liaisons seules :
  `nom, code, chef_projet, date, objectifs, perimetre, enveloppe_budgetaire` (note) ; `nom, code, methode, chef_projet, date,
  date_debut, date_fin, objectifs, enveloppe_budgetaire` (fiche) ; `nom` (procès-verbal) ; `nom, code, chef_projet, date, objectifs`
  (bilan) ; aucun ambigu.
- **Vérifications exécutées** :
  - Rouge d'abord (sans la ligne de branchement dans `library.ts`) : 15 essais rouges sur `bao13-gardes`, `bao13-liaison`,
    `bao13-bibliotheque` (sortie vue).
  - `npx vitest run tests/unit/bao13-gardes.test.ts tests/unit/bao13-liaison.test.ts tests/integration/bao13-bibliotheque.test.ts` :
    21 réussis, 0 échoué, 0 ignoré.
  - Mutations sur le catalogue (fichier restauré après chacune), toutes tuées : emplacement `decision` renommé (3 échecs) ; nom
    d'organisation dans une description (1) ; `{{expression_besoin}}` (2) ; emplacement accentué (3). Les mutations de la garde
    (modèle « Expression de besoin » ajouté, organisation, `dsi`, clé et emplacement `expression`, emplacement accentué) sont aussi
    injectées dans `bao13-gardes.test.ts`.
  - `npx vitest run tests/unit/documents.test.ts tests/integration/documents.test.ts tests/integration/doc-modeles-deux-postes.test.ts
    tests/integration/a2-*.test.ts` : 7 fichiers, 109 réussis, 0 échoué ; l'essai `documents.test.ts` l. 299-312 (tout `LIBRARY`) vert sans retouche.
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conforme.
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao13-modeles-livrables.spec.ts` : 1 réussi ;
    avec `tests/e2e/documents.spec.ts` (`toHaveCount(7)`) : réussis.
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-13` (avant et après) : « aucun chevauchement trouvé » ; une seule observation, UC_PARTAGE sur UC-23 (SCHEMAS, BAO-13 sans découpage au registre), à traiter par la coordination.
- **Limites** : l'e2e relie et génère par l'API (comme les autres parcours documentaires) ; l'écran de liaison manuelle n'est pas
  parcouru ; les essais ne valident pas l'ouverture du DOCX dans un traitement de texte ; la prévisualisation d'un modèle montre les
  noms d'emplacements, pas des valeurs réelles. `node_modules` installé dans le conteneur (non versionné). La capture du guide
  `d05-bibliotheque.webp` n'est pas refaite (D2).
- **Décisions ouvertes** : Q1 (étape 2). Alignement de la fiche BAO-14 sur le tableau ci-dessus (demandé à la coordination, D1).

2026-11-19 — **Relance 1** (corrections de la relecture adverse indépendante). Ceci n'est pas une clôture : l'orchestrateur intègre et
vérifie sur le produit assemblé. Étape 2 non permise, non codée. Non traités (orchestrateur) : D1, D2, D3, registre, STATUS, DECISIONS, § 8 de `CONTRACTS.md`.

- **1. Parcours sur une méthode fournie — fait.** `tests/e2e/bao13-modeles-livrables.spec.ts` n'importe plus `noteMethod()` : il installe
  `hybride_1_0_0` (type Document `document`) par `methods.importDefinition`, comme les autres e2e (l. 10, 30-32), crée un projet avec le champ
  `objectifs`, ajoute la note de cadrage, « Choisir la méthode » (« Hybride : jalons et itérations (1.0.0) »), puis **clique
  « Relier automatiquement les champs de même nom »** (l. 49) : les sept liaisons attendues (`AUTO`, écrites à la main : `nom, code, chef_projet,
  date, objectifs, perimetre, enveloppe_budgetaire`) sont vérifiées dans les listes de l'écran, « Enregistrer les liens » est cliqué, et les
  correspondances **enregistrées** valent exactement `AUTO` (l. 57-61). Le reste est relié par l'API (nécessaire pour publier, D1), puis génération :
  version 1, `chef_projet` et `perimetre` signalés absents, `nom` et `objectifs` non. Le document apparaît comme élément `DOC-1` (onglet
  « Documents » du type, l. 99). Écart : la liaison des emplacements restants et la publication passent par l'API, pas par l'écran.
- **2. Guide — fait.** `docs/guide/08-documents-modeles.md` : mention de statut ajoutée en tête du paragraphe (« pas encore intégré ni vérifié
  sur le produit assemblé », même forme que le guide 06) ; la fin du paragraphe dit « le chantier recette (BAO-14), à venir : c'est cette recette
  qui reliera ces emplacements ; tant qu'elle n'existe pas, ils restent à relier à la main ». Une ligne existante du paragraphe de BAO-13 est donc
  réécrite (la fin de la phrase), sur demande de la relecture.
- **3. Mutation tautologique — fait.** `tests/unit/bao13-gardes.test.ts` : nouvelle fonction exportée `nomsInvalides` (l. 12-21) qui applique
  `^[a-z_]+$` à tous les emplacements simples, noms de listes et colonnes ; essai sur le catalogue réel et deux essais de mutation (simple :
  `périmètre`, `Perimetre`, `perimetre.sous`, `perimetre2`, avec espace ; liste ou colonne accentuée). Éprouvé : en élargissant la regex de la fonction
  à `^[a-z_]+(\.[a-z_]+)?$` (celle du service), l'essai « à point » devient rouge (1 échoué, 7 réussis) ; regex rétablie.
- **4. Mineurs — faits.**
  - `tests/unit/bao13-liaison.test.ts` l. 21-36 : itère sur `Object.keys(ATTENDU)`, recherche explicite sans `!` (erreur claire si absent) ; nouvel essai :
    les clés de `ATTENDU` sont exactement les quatre clés `LIBRARY.slice(3)` (mutation : entrée `pv_recette` retirée → 1 échoué).
    Note : le fichier d'avant itérait sur `LIBRARY.slice(3)` et n'employait pas `libraryTemplate(key)!` ; la fragilité (dépendre de la position) est levée.
  - `tests/integration/bao13-bibliotheque.test.ts` l. 104-117 : essai « une valeur réelle reliée est rendue » : `objectifs` relié à `project.fields.objectif`
    rend « Moderniser l’intranet », `contexte` reste « [Valeur absente : … ] » et signalé, `objectifs` et `nom` non (mutation : slot `objectifs`
    renommé → 3 échoués, dont cet essai).
  - `src/core/documents/library-deliverables.ts` l. 44 : libellé « Inclus » → « Périmètre » ; essai l. 119-122 (rouge d'abord : 1 échoué).
  - **Décompte « rouge d'abord » de l'étape 1, précisé** : l'ancienne mention « 15 essais rouges » n'était pas reproductible telle quelle. Mesuré ce jour en
    retirant la seule ligne `...DELIVERABLE_TEMPLATES,` de `library.ts` : 24 échoués, 2 réussis (26) sur les trois fichiers (13 dans `bao13-bibliotheque`,
    6 dans `bao13-gardes`, 5 dans `bao13-liaison`) — avec les essais ajoutés par cette relance.
- **Rouge d'abord de cette relance** (sorties gardées dans le scratchpad de la session) : e2e avec l'emplacement `chef_projet` renommé `responsable` dans
  le catalogue : 1 échoué (liaison attendue `project.fields.chef_projet` absente) ; `bao13-gardes` : 3 échoués, 5 réussis (`nomsInvalides` n'existait pas) ;
  `bao13-bibliotheque` + `bao13-liaison` : 1 échoué, 17 réussis (libellé « Inclus »). Les essais « valeur réelle » et « clés de ATTENDU » étaient
  verts dès l'écriture (couverture ajoutée, pas un défaut corrigé) : leur preuve est la mutation ci-dessus, pas un rouge initial.
- **Commandes exécutées, décomptes recopiés de la sortie** :
  - `npm ci` (node_modules absent du conteneur) ; `npm run typecheck` et `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-13` au début
    (sans erreur ; « aucun chevauchement trouvé », observation UC_PARTAGE sur UC-23 inchangée) et à la fin (idem) ; `npm run lint:boundaries` : conformes.
  - `npx vitest run tests/unit/bao13-gardes.test.ts tests/unit/bao13-liaison.test.ts tests/integration/bao13-bibliotheque.test.ts` : 3 fichiers, 26 réussis.
  - `npx vitest run tests/unit/documents.test.ts tests/integration/documents.test.ts tests/integration/doc-modeles-deux-postes.test.ts tests/integration/a2-*.test.ts` :
    7 fichiers, 109 réussis, 0 échoué.
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao13-modeles-livrables.spec.ts tests/e2e/documents.spec.ts` : 4 réussis.
  - Lecteur OneNote (`build/one` absent du conteneur) : non touché, non lancé.
- **Limites** : l'écran de liaison automatique est parcouru, mais les emplacements restants et la publication passent par l'API ; l'ouverture du DOCX dans un
  traitement de texte n'est pas vérifiée ; rien n'est vérifié sur le produit assemblé.
- 2026-11-20 — **Demande reçue** recopiée par la coordination (P-9, relances D-264/D-265) : section « Demandes reçues ». *(Orchestrateur, moment A, D-265, après relecture.)*

2026-11-27 — **BAO-13, étape 2 livrée sur la branche `claude/bao-13-bilan-etapes`** (partie de `claude/orch-sauvegarde`
`1260254c5`). Ceci n'est pas une clôture : l'orchestrateur intègre et vérifie sur le produit assemblé. Jeton du contrat des documents
tenu pendant la tranche (CH-260).

- **Machine** : `node_modules` (320 paquets), Electron (`node_modules/electron/dist`), `build/one` (linux-x64, win32-x64), `build/access`
  (jackcess) et Bubblewrap (`/usr/bin/bwrap`) présents, préparés par le script de l'environnement ; aucune installation faite. Clone
  superficiel (`git rev-parse --is-shallow-repository` : `true`) : voir D7.
- **Numéros de ligne recalés sur `1260254`** (ceux qui ont bougé) : `service.ts` `generate` l. 2993 → **3007** ;
  `assertReadsEveryUsedItem` l. 2363-2485 → **2403-2525** ; son `continue` l. 2405 → **2445** ; cas « tout » l. 2417-2420 →
  **2457-2460** ; refus l. 2478-2484 → **2519-2525** ; `divergenceReport` l. 4775 → **4799** ; `dataContext` : **2341**.
  `documents.ts` : `bindingSchema` l. 593-603 → **599-609** ; rejeu l. 644 et 671 → **650 et 677** ; commentaire de `ListBinding.typeKey`
  l. 59-60 → **60-61** (celui de `SourcePath`, l. 30-37, n'a pas bougé). `sources.ts` : `parseSource` l. 72-88 → **77-90** ; `parseColumn`
  l. 90-97 → **92-97** (`sourceCatalog` l. 58-68 inchangé). `access/service.ts` `filterDivergences` l. 2735-2775 → **2733-2789**.
  `TemplateView.tsx` l. 123-146 → **120-150**. Inchangés : `entities.ts` l. 453-470 et 511-533, `phases.ts` l. 349, `session.ts` l. 500-501,
  `catalog.ts` l. 251, `cockpit.ts` l. 101 et 128, `method.ts` l. 28, `library.ts` l. 8-9, guide 08 l. 171-199, fiche l. 97-106, l. 241-244.
- **UC** : UC-22 (bilan qui reprend étapes, jalons, nombres et totaux du budget), UC-24 (sources reliables, liaison par le nom), UC-25
  (valeur absente signalée, jamais inventée). Aucun UC clos.
- **Fait, point par point (section « Ce qui est demandé »)** :
  1. **Sources** (`sources.ts`, pur) : catalogue (à la fin : `phases.current`, `phases.milestone` si la méthode a des étapes ;
     `stats.overdue|done|open` ; `budget.totals` ; liste `@etapes` « Étapes du projet » si la méthode a des étapes, colonnes `label`,
     `status`, `milestone`, `plannedEnd`, `exitedAt`) ; analyse (`parseDerivedSource`, `parsePhaseColumn` ; **`parseSource` inchangé**
     : aucun appelant d'avant — `writeTarget`, `filterDivergences`, rapport des écarts — ne voit une donnée dérivée comme une donnée du
     projet) ; contrôle (`checkScalarSource` : `phases.*` sur une méthode sans étape = erreur ; `checkList` → `checkPhasesList` :
     méthode sans étape = « type absent », colonne inconnue = erreur) ; résolution (`resolveScalar` → `resolveDerived`, `resolvePhaseColumn`,
     `phaseRows`) ; `DataContext` reçoit `phases`, `counts`, `budget` (fonctions, lues à la demande) ; `buildRenderModel` →
     `buildPhasesList` (une ligne par étape, clé = clé de l'étape, `itemId` nul ; méthode sans étape : liste vide et « Type « @etapes »
     absent », jamais remplie).
  2. **Service** (`service.ts`, zone SD, annoncé D6) : `dataContext` lit les étapes (`this.s.phases.overview`, après `phases.overview` à
     blanc), les nombres (`computeCockpit`, seulement si le compte lit chaque élément vivant) et les totaux (`projectBudget`, seulement
     si `finance.budget` à blanc **et** chaque ligne du budget lue) ; `assertReadsEveryUsedItem` exige `phases.overview` pour `@etapes`
     et `phases.*` (la liste `@etapes` n'est plus sautée par le `continue`), et tous les éléments vivants pour `stats.*` ; refus existant
     inchangé ; `budget.totals` jamais refusé. `divergenceReport` : pour un compte qui ne lit pas les étapes, les nombres ou le budget,
     aucune valeur actuelle (valeur de génération utilisée pour comparer, référence vide, provenance « Valeur actuelle indisponible… »),
     aucune ligne ajoutée ni retirée. Aucun changement d'`access/service.ts` nécessaire (`filterDivergences` garde des écarts déjà vidés).
  3. **Modèles** (`library-deliverables.ts`) : `generique.bilan_projet` **v2** (liste `etapes` : `etape`, `statut`, `jalon`, `fin_prevue`,
     `validee_le` ; `etape_actuelle`, `jalon_a_franchir`, `en_retard`, `termines`, `ouverts`, `totaux_du_budget` ; reliés seuls sur
     `hybride_1_0_0`, aucun ambigu) ; `generique.pv_recette` **v2** (liste `reserves_campagne`, colonnes `ref`, `titre`, `statut` ;
     autres emplacements inchangés). `library.ts` non touché. Guide 08, section « Bibliothèque générique » : un paragraphe ajouté.
  4. **Totaux du budget (réponse 6)** : phrase « Budget : prévu X €, commandé Y €, payé Z € » (mesures que la méthode suit, devise du
     budget, `formatAmount` du noyau) pour un compte qui lit tout le budget ; sinon **paragraphe vide** (le modèle n'a pas d'intitulé de
     section pour le budget : « aucune section du budget »), aucune valeur absente signalée, aucun motif rangé, aucun refus, aucune
     trace. **La phrase au seul compte qui génère n'est pas faite** (hors passages : D4).
- **Contrat** (`documents.ts`) : seulement les commentaires de `SourcePath` (l. 30-37) et de `ListBinding.typeKey` (l. 60-61) ; aucun
  schéma changé (`bindingSchema` accepte déjà `@etapes` : `typeKey` sans motif, 64 signes au plus).
- **Écarts à la fiche et propositions (choix prudents)** :
  - nombres : `done` et `open` = sommes de `progress` de `computeCockpit` (objets de travail ; risques et lignes de budget exclus), `overdue`
    = `overdue.length` ; le bilan généré, élément « Document » vivant créé dans la transaction, compte parmi les ouverts (dit au guide) ;
  - `src/core/finance/**` est **importé** (lu) : `projectBudget` (recette unique, comme `budgetOfReadLines`) et `formatAmount` ; jamais
    modifié. La ligne « BAO-8 … rien importé » (écrite avant la réponse 6) est lue ainsi ; à confirmer par la coordination ;
  - la décision « lit tout le budget » est prise par `dataContext` (décisions à blanc `finance.budget` et `items.get` par ligne), même
    sens que `budgetOfReadLines` ; `reports` exige en plus `items.list` pour ses clichés (non repris ici) ;
  - écarts : la même retenue vaut pour les nombres et le budget (la fiche ne citait que les étapes) ; `unavailable` n'est pas rempli (il
    rendrait toute reprise impossible, `reuse`) ;
  - libellés du catalogue choisis pour se relier par le nom sans toucher les emplacements d'avant : « Étapes — Étape actuelle »,
    « Étapes — Jalon à franchir », « Nombre d'éléments — En retard | Terminés | Ouverts », « Budget — Totaux du budget ».
- **Fichiers modifiés** : `src/core/documents/sources.ts`, `src/core/contracts/api/documents.ts` (commentaires), `src/backend/modules/documents/service.ts`,
  `src/core/documents/library-deliverables.ts`, `docs/guide/08-documents-modeles.md`, `tests/unit/bao13-liaison.test.ts`,
  `tests/integration/bao13-bibliotheque.test.ts`, `tests/e2e/bao13-modeles-livrables.spec.ts`, cette fiche. **Créés** :
  `tests/unit/bao13-sources-etapes.test.ts`, `tests/integration/bao13-bilan-etapes.test.ts`. Attentes de `tests/unit/documents.test.ts` et
  `tests/integration/documents.test.ts` : **aucune changée** (restées vertes).
- **Vérifications exécutées (décomptes recopiés des sorties, gardées dans le scratchpad de la session)** :
  - début : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-13` : « aucun chevauchement trouvé » (observation UC_PARTAGE
    sur UC-23, déjà connue) ; `npm run typecheck` : sans erreur ;
  - **rouges d'abord**, avant toute ligne de code : `npx vitest run tests/unit/bao13-sources-etapes.test.ts tests/integration/bao13-bilan-etapes.test.ts`
    : 21 échoués sur 21 (catalogue sans `@etapes`, liste `etapes` absente du bilan, compte sans `phases.overview` non refusé…) ;
  - verts : même commande, 2 fichiers, **23 réussis** (puis 9 sur 9 pour l'intégration après l'ajout d'une ligne de budget annulée et des
    essais « témoin » et « écarts ») ; `bao13-gardes`, `bao13-liaison`, `bao13-bibliotheque` : 3 fichiers, **26 réussis** ;
  - rejeu : `npx vitest run tests/unit/documents tests/integration/documents tests/unit/a2- tests/integration/a2- tests/unit/b2- tests/integration/b2-
    tests/unit/b3- tests/integration/b3- tests/integration/acces-regeneration.test.ts tests/integration/doc-modeles-deux-postes.test.ts` :
    **47 fichiers, 642 réussis, 0 échoué** ;
  - `tests/integration/bao14-proces-verbal.test.ts` : **10 échoués sur 10** avec la v2 (publication refusée : `reserves_campagne` sans
    correspondance) ; avec la correspondance ajoutée à blanc : 4 échoués, 6 réussis — voir D5 (fixture remise à l'identique) ;
  - **mutations, toutes tuées** (fichier restauré après chacune) : (1) contrôle `phases.overview` retiré → 1 échoué ; (2) nombres par un second
    calcul → 2 ; (3) `@etapes` proposée sans étape → 1 ; (4) ordre du catalogue d'avant changé → 1 ; (5) étape passée rendue « En cours » → 3 ;
    (6) `stats.*` accepté pour un lecteur partiel → 1 ; (6b) garde des nombres retirée de `dataContext` → 1 (après renfort de l'essai des
    écarts : elle survivait d'abord, la génération étant refusée plus tôt) ; liste `@etapes` sautée sans contrôle → 1 ; écarts sans retenue → 1 ;
    (t1) totaux d'un lecteur partiel → 1 ; (t2) budget refusé comme les nombres → 1 ; (t3) total recalculé à part (somme des champs, ligne
    annulée comprise) → 4 ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes » ;
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao13-modeles-livrables.spec.ts tests/e2e/documents.spec.ts` :
    **5 réussis** ; rouge du nouvel e2e éprouvé sur un produit construit sans la liste « Étapes du projet » dans le catalogue (1 échoué :
    `selectOption` sans l'option), puis produit reconstruit sain : 2 réussis ;
  - fin : `check-overlaps --statique --chantier BAO-13` : « aucun chevauchement trouvé » (même observation UC_PARTAGE).
- **Demande 3 (reçue)** : faite — l'e2e passe sur `hybride_1_1_0` (onglet « Registre des documents »), option `cle` retirée.
- **Limites** : phrase « Totaux du budget non repris… » non dite (D4) ; l'e2e relie les colonnes des étapes et publie par l'API (l'écran
  choisit la liste « Étapes du projet » et relie par le nom ; colonnes par l'écran non parcourues) ; `bao14-proces-verbal` rouge tant que
  D5 n'est pas fait ; aperçu d'un modèle avec un projet : un compte qui ne lit pas les étapes y voit « [Valeur absente : Étapes du projet
  non lisibles par ce compte] » (à lui seul) ; ouverture du DOCX dans un traitement de texte non vérifiée ; rien vérifié sur le produit assemblé.
- **Décisions ouvertes** : D4 (passage dans `generate`), D5 (alignement BAO-14), lecture « `src/core/finance/**` importé » à confirmer.

2026-11-30 — **BAO-13, étape 2, relance 1, livrée sur la branche `claude/bao-13-bilan-etapes-r1`** (niveau 3). Ceci n'est pas une
clôture : l'orchestrateur intègre et vérifie sur le produit assemblé.

- **Mise en place** : `git fetch origin claude/bao-13-bilan-etapes claude/orch-sauvegarde` (clone superficiel ; la base commune
  `1260254c5` était présente, `--deepen` inutile) ; branche `claude/bao-13-bilan-etapes-r1` créée sur `origin/claude/bao-13-bilan-etapes`
  (`c69f66c76`) ; `git merge origin/claude/orch-sauvegarde` (tête `f4f8608ad`) : **aucun conflit**, commit de fusion `7613019`. Essais de
  l'étape 2 rejoués sur la tête fusionnée avant tout changement : 2 fichiers, 22 réussis.
- **Constat fait après la fusion (résultat vérifié)** : `projectBudget` (`src/core/finance/project-budget.ts`) reçoit maintenant les pièces
  d'achat liées (BAO-8, 4c-3). Lu dans `src/core/finance/budget.ts` (commentaire de `computeBudget` et fonction `add`) : les pièces sont
  montrées à côté des lignes, « jamais … dans un total ». Les trois totaux repris par le bilan ne dépendent donc que des lignes du
  budget ; aucun droit sur les pièces n'est exigé. À reconfirmer par la coordination si ce calcul change.
- **UC** : UC-22, UC-25. Aucun UC clos.
- **Fait, point par point (section « Étape 2, relance 1 », corrections et décisions comprises)** :
  1. **B1** (`service.ts`, `dataContext`) : les totaux ne sont repris que si `finance.budget` est accordé (à blanc) **et** si chaque type
     de ligne **configuré** (`resolveFinanceConfig(def).config?.budget?.types`, lu, jamais modifié ; une ligne d'import ajoutée) est lu
     sans condition (`readsType`, sorti de `readsEach`). Le contrôle `byId` / `lines` a disparu : aucune ligne existante n'est lue pour
     décider. `counts` garde `readsEach`, inchangé. Budget non configuré : `{ configured: false }` comme avant.
  2. **D4** (`generate`) : drapeau `budgetUnread` calculé dans la transaction (une correspondance `budget.*` existe et `ctx.budget()` rend
     `null`), puis phrase ajoutée à `notices` d'une **copie** du compte rendu de la réponse ; `result.report` et `plans[].report` ne sont
     jamais modifiés. Écart à la consigne : **sept lignes** dans `generate` (deux commentaires compris), au lieu de deux. Écran :
     `GenerateDialog.tsx` l. 177, le message de fin ajoute les `notices` de la réponse (**toutes** : la phrase, mais aussi la phrase de
     reprise et l'information sur les macros quand elles existent — lecture au mot de la correction 2 ; à confirmer).
  3. **B2** : `generique.pv_recette` remis en version 1, ligne `reserves_campagne` et commentaire d'en-tête retirés ;
     `git diff 1260254c5 -- src/core/documents/library-deliverables.ts` ne montre plus rien du procès-verbal.
  4. **Mineurs** : aide privée `dryRead` (une seule construction de l'opération « document »), employée par `dataContext` (erreur =
     non lu, comme avant) et par `assertReadsEveryUsedItem` ; libellés des deux opérations inchangés. Libellé de repli du jalon :
     non exportable (voir D8), laissé tel quel. Commentaire de `dataContext` remis en accord.
  5. **Guide 08** (section « Bibliothèque générique ») : phrase sur les droits réécrite (correction 4), limite du lecteur ligne par ligne
     écrite (décision de la coordination), limite « la fenêtre ne dit pas encore » et phrase du procès-verbal v2 retirées.
- **Fichiers modifiés** : `src/backend/modules/documents/service.ts`, `src/core/documents/library-deliverables.ts`,
  `src/renderer/features/documents/GenerateDialog.tsx` (l. 177, passage accordé), `docs/guide/08-documents-modeles.md`,
  `tests/integration/bao13-bilan-etapes.test.ts`, `tests/integration/bao13-bibliotheque.test.ts`, `tests/e2e/bao13-modeles-livrables.spec.ts`,
  cette fiche. Aucun contrat, aucun fichier d'`access/**`, rien sous `.github/`.
- **Attentes changées (ancienne → nouvelle)** :
  - `bao13-bilan-etapes`, essai « témoin » (ancienne l. 294) : *ancienne* — Lea (lignes lues par objet), une fois la ligne cachée
    supprimée, reçoit « Budget : prévu 100 000 €, commandé 90 000 €, payé 88 500 € » ; *nouvelle* — Lea n'a jamais les totaux ; texte
    vide, phrase dite, réponse et document identiques dans quatre états (ligne cachée à 1, à 777 777, supprimée, aucune ligne de budget).
    L'essai témoin est fondu dans cet essai.
  - même fichier, Bea (anciennes l. 259-271) : *ancienne* — titre « rien sur le budget dans la réponse » et
    `expect(JSON.stringify(g)).not.toMatch(/budget du projet|ne lit pas|120.000/)` ; *nouvelle* — `g.report.notices` égal à la phrase
    seule ; `JSON.stringify(g)` sans montant ; phrase absente de `g.version.report`, de `g.document`, du fichier, de `documents.get` lu par
    un autre compte et de la table `document_versions` ; toujours aucun refus inscrit.
  - `bao13-bibliotheque` : titre l. 25 (« procès-verbal et bilan en version 2 » → « seul le bilan en version 2 ») ; l. 29
    `[1, 1, 2, 2]` → `[1, 1, 1, 2]` ; l. 48-49 `reserves_campagne` retirée des emplacements et des listes ; l. 97 version 2 pour le
    bilan seul.
  - Essais ajoutés : Tom (« Lire le budget » + type entier `ligne_budgetaire`) reçoit les totaux ; régénération (phrase redite, non
    rangée) ; modèle sans totaux (aucune phrase) ; budget non configuré (« Budget non configuré… », jamais la phrase).
- **Vérifications exécutées (sorties gardées dans le scratchpad de la session)** :
  - début : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-13` : « aucun chevauchement trouvé » (observation
    UC_PARTAGE sur UC-23, déjà connue) ;
  - **rouges d'abord** : `npx vitest run tests/integration/bao13-bilan-etapes.test.ts` avant le code : **3 échoués, 9 réussis** (Bea, Lea,
    régénération : `expected [] to deeply equal [ "Totaux du budget non repris…" ]`) ; puis, D4 seul écrit : **1 échoué, 11 réussis** —
    Lea, état « ligne cachée supprimée » : `text: "Budget : prévu 100 000 €, commandé 90 000 €, payé 88 500 €"` au lieu de `""` (la fuite
    B1, montrée) ; `bao13-bibliotheque` avant le retrait de la v2 : **3 échoués, 10 réussis** ;
  - verts : `bao13-bilan-etapes` **12 réussis** ; `bao13-bibliotheque` **13 réussis** ;
  - **mutations, une à la fois, toutes tuées, fichier remis par `git checkout` après chacune** (`bao13-bilan-etapes`) : (m1) repli
    élément par élément remis → 1 échoué (Lea) ; (m2) types pris sur les lignes présentes → 1 (Lea, état « aucune ligne ») ; (m3) phrase
    écrite dans le compte rendu rangé → 3 (une première écriture de m3, placée après l'écriture de la version, était sans effet et
    survivait : 12 réussis ; rejouée avant l'écriture) ; (m4) phrase dite pour un budget non configuré → 1 ; (m5) contrôle du type
    retiré → 1 ; (m6) phrase dite sans correspondance des totaux → 1 ; (m7) contrôle « Lire le budget » retiré → 2 ; (m8) phrase
    jamais dite → 3 ;
  - rejeu (une seule commande) : `npx vitest run tests/unit/bao13 tests/integration/bao13 tests/unit/bao14 tests/integration/bao14
    tests/unit/documents tests/integration/documents tests/unit/a2- tests/integration/a2- tests/unit/b2- tests/integration/b2- tests/unit/b3-
    tests/integration/b3- tests/integration/acces-regeneration.test.ts tests/integration/doc-modeles-deux-postes.test.ts` : **60 fichiers,
    762 réussis, 0 échoué** ; puis, avec la liste des fichiers, les six essais d'écran qui citent `GenerateDialog`
    (`tests/unit-web/…`), `bao14-proces-verbal` (10, **sans changement**), `bao14-restriction` (9), `bao14-publication` (4) :
    **9 fichiers, 81 réussis** ;
  - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
  - e2e : `node scripts/build.mjs` **sans** le passage de l'écran, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao13-modeles-livrables.spec.ts` : **1 échoué** (`getByText('Totaux du budget non repris…')` introuvable), 1 réussi ; produit
    reconstruit avec le passage : `bao13-modeles-livrables` **2 réussis** ; `documents`, `b3-reprise`, `b2-modeles-champs`,
    `a2-documents-premier-projet` : **15 réussis** (aucun ne fige le message de fin) ;
  - fin : `check-overlaps --statique --chantier BAO-13` : « aucun chevauchement trouvé » (même observation).
- **Limites** :
  - un lecteur des étapes qui ne lit pas tout le projet ne voit aucun écart sur les lignes d'étapes (`filterDivergences`,
    `access/service.ts`, non touché) ;
  - un lecteur qui lit toutes les lignes du budget une par une n'a pas les totaux et reçoit la phrase (décision de la coordination ;
    écrit au guide) ;
  - un compte sans « Lire le budget » reçoit la phrase même si le budget n'est pas configuré dans la méthode (la décision s'arrête au
    droit, avant de regarder la configuration) : choix prudent, à confirmer ;
  - la phrase n'est dite que par `documents.generate` (réponse et message de fin de la fenêtre) ; l'aperçu d'un modèle avec un projet
    ne la dit pas ; la fiche du document (`DocumentView`) relit le compte rendu rangé et ne la montre donc jamais, par construction ;
  - l'e2e crée le compte et le rôle par l'API et génère par l'écran ; ouverture du DOCX dans un traitement de texte non vérifiée ;
    aucune recette Windows ; rien vérifié sur le produit assemblé.
- **Demandes** : D8 (libellé de repli du jalon). D5 et la partie « procès-verbal v2 » de D6 sont **sans objet** dans cette branche (B2) ;
  le reste de D6 vaut toujours, avec en plus l'aide privée `dryRead`, le passage de `generate` et `GenerateDialog.tsx` l. 177 (annonce
  P-6 à SD). D4 : faite.
- **Décisions ouvertes** : notices montrées en entier par le message de fin (ou la seule phrase du budget) ; phrase dite quand le
  budget n'est pas configuré ; lecture « `src/core/finance/**` importé » (deux imports maintenant : `project-budget`, `config`).

## Étape 2, lancement (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `b379be875`. **À lancer après le moment C de TB-3**
(règle unique de CH-131 : BAO-14 étape 4, puis TB-3, puis BAO-13 étape 2) : relire chaque numéro de ligne ci-dessous sur la tête de
départ. Q1 (l. 241-244, question n° 83 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`) est **répondue** par le propriétaire le
2026-11-27 : l'étape 2 est demandée (écrite mot pour mot en D-274). Corrigée après la relecture indépendante de niveau 3 (R6).
*(Orchestrateur, moment A, D-274.)*

**UC** : UC-22 (bilan de clôture qui reprend étapes, jalons et chiffres), UC-24 (sources reliables), UC-25 (valeur absente
signalée, jamais inventée). Aucun UC clos. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié (tête `b379be875`)**

- Sources : `sourceCatalog` (`src/core/documents/sources.ts` l. 58-68) ne propose que le projet, le document, la génération et une
  liste par type d'élément ; `parseSource` l. 72-88, `parseColumn` l. 90-97 ; aucune étape, aucun nombre. *(Orchestrateur, moment A, D-274.)*
- Étapes : `PhaseOverview` et `PhaseState` (`src/core/contracts/entities.ts` l. 511-533 et l. 453-470 : `label`, `status`,
  `plannedEnd`, `exitedAt`) ; jalon de sortie = `exit.label` de l'étape (`src/backend/modules/core/phases.ts` l. 349) ; lecture
  synchrone par `this.s.phases` (`src/backend/workspace/session.ts` l. 500-501) ; droit « Lire les étapes et jalons »
  (`phases.overview`, `src/core/access/catalog.ts` l. 251, groupe `milestones`). Retards : `computeCockpit`
  (`src/core/domain/cockpit.ts` l. 101, `overdue` l. 128). *(Orchestrateur, moment A, D-274.)*
- `generate` est synchrone (`service.ts` l. 2993) : pas de `ctx.app.call` possible ; `assertReadsEveryUsedItem` (l. 2363-2485) saute
  une liste dont le type n'existe pas (`continue`, l. 2405) : une liste d'étapes y échapperait sans contrôle — **piège**.
  *(Orchestrateur, moment A, D-274.)*
- `bindingSchema` (`documents.ts` l. 593-603) sert aussi aux opérations de rejeu (l. 644, l. 671) : une sorte nouvelle de
  correspondance changerait leur forme. L'éditeur des correspondances (`TemplateView.tsx` l. 123-146) traite toute entrée de
  `catalog.lists` par son `typeKey`, filtre compris : aucune ligne d'écran à changer [à vérifier à l'écran].
  *(Orchestrateur, moment A, D-274.)*

**Ce que la coordination fait avant le lancement — choix de la coordination**

- Rang : BAO-13 est titulaire du contrat des documents **après** TB-3 ; la session tient le jeton pendant sa tranche et écrit elle-même
  ses changements de `documents.ts`, bornés ci-dessous. Les l. 4-9 et l. 126-129 de cette fiche sont recalées. *(Orchestrateur, moment A, D-274.)*
- Forme, **sans changer aucun schéma** : liste réservée `typeKey: '@etapes'` (« Étapes du projet » ; `@` est impossible dans une clé
  de type, `KEY_PATTERN`, `src/core/contracts/method.ts` l. 28), colonnes `label`, `status`, `milestone`, `plannedEnd`, `exitedAt` ;
  filtre `all` / `open` (à venir, en cours) / `closed` (passées) ; valeurs simples `phases.current` (étape en cours),
  `phases.milestone` (jalon de sortie de l'étape en cours), `stats.overdue`, `stats.done`, `stats.open` (nombres d'éléments vivants,
  calculés par `computeCockpit` à la date de génération). Seuls les commentaires de `SourcePath` (l. 30-37) et de
  `ListBinding.typeKey` (l. 59-60) changent dans `documents.ts`. Entrées ajoutées **à la fin** du catalogue, liste d'étapes seulement
  si la méthode a des étapes : catalogue d'avant inchangé (`autoBind`, modèle d'exemple `example-model.ts`). *(Orchestrateur, moment A, D-274.)*
- **Totaux du budget dans le bilan : réponse du propriétaire reçue** (D-274, réponse 6 ; voir à la fin de cette section). Avant la
  réponse, cette étape ne les reprenait pas (BAO-8 change en ce moment le calcul des années, `src/core/finance/**`, et la règle du lecteur partiel du budget est
  délicate, CH-189, CH-206). *(Orchestrateur, moment A, D-274.)*
- **Demande reçue de BAO-14** (recopiée, P-9) : publier `generique.pv_recette` à la **version 2** avec une liste `reserves_campagne`
  (colonnes `ref`, `titre`, `statut`) ; les autres emplacements gardent leur nom et leur sens. *(Orchestrateur, moment A, D-274.)*

**Ce qui est demandé**

1. Sources (pur, `sources.ts`) : catalogue, analyse, contrôle (`checkList` : colonne inconnue d'`@etapes` = erreur), résolution
   (`resolveScalar`, `resolveColumn`) ; `DataContext` reçoit les étapes et les nombres déjà calculés ; `buildRenderModel` rend une
   ligne par étape (clé de ligne = clé de l'étape, `itemId` nul). Méthode sans étape : `@etapes` absente du catalogue ; une
   correspondance d'avant vers `@etapes` est signalée « type absent », jamais remplie. *(Orchestrateur, moment A, D-274.)*
2. Service (`service.ts`) : `dataContext` lit `this.s.phases` et `computeCockpit` ; `assertReadsEveryUsedItem` exige
   `phases.overview` (décision à blanc) pour `@etapes` et `phases.*`, et la lecture de **tous** les éléments vivants pour `stats.*`
   (comme le cas « tout », l. 2417-2420) ; sinon le refus existant (l. 2478-2484). `divergenceReport` (l. 4775) : pour un lecteur sans
   `phases.overview`, aucune valeur actuelle des étapes n'est rendue (« indisponible »). *(Orchestrateur, moment A, D-274.)*
3. Modèles (`library-deliverables.ts`) : `generique.bilan_projet` **version 2** (liste `etapes` ; emplacements simples des nombres et de
   l'étape en cours, noms neutres `^[a-z_]+$`, aucun ambigu sur `hybride_1_0_0`) ; `generique.pv_recette` version 2 (demande de
   BAO-14). Les copies déjà ajoutées gardent la v1 (`library.ts` l. 8-9). Guide 08, section « ## Bibliothèque générique »
   (l. 171-199) seulement. *(Orchestrateur, moment A, D-274.)*

**Fichiers attribués et passages bornés**

- Fichiers du chantier : ceux de cette fiche (l. 97-106) ; guide 08 (l. 171-199). *(Orchestrateur, moment A, D-274.)*
- Passages bornés (CH-260), **la session tient le jeton du contrat des documents pendant la tranche** :
  `src/core/contracts/api/documents.ts` — commentaires l. 30-37 et l. 59-60 seulement ; `src/core/documents/sources.ts` (zone COORD) —
  fonctions nommées au point 1 ; `src/backend/modules/documents/service.ts` (zone SD) — `dataContext`, `assertReadsEveryUsedItem`,
  `divergenceReport` ; rien d'autre ; `tests/unit/documents.test.ts` et `tests/integration/documents.test.ts` — seulement les attentes
  qui figent le catalogue ou les versions de la bibliothèque, liste écrite au journal avant de les changer. Aucun passage sur
  `access/service.ts` : si `filterDivergences` (l. 2735-2775) doit aussi traiter les étapes, **demande**. *(Orchestrateur, moment A, D-274.)*
- Annonces P-6 : fiche SD et journal de BAO-14 (version 2 du procès-verbal). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord (sortie gardée)**

- Rouges : catalogue sans `@etapes` ; génération du bilan v2 dont la liste `etapes` reste vide ; compte sans `phases.overview` qui
  lirait les étapes (essai écrit avant le contrôle). *(Orchestrateur, moment A, D-274.)*
- Verts : `tests/unit/bao13-sources-etapes.test.ts` (catalogue d'avant égal en tête ; analyse ; résolution ; filtre) ;
  `tests/integration/bao13-bilan-etapes.test.ts` (méthode fournie avec étapes, une étape passée par une décision : lignes, dates et
  jalon attendus écrits à la main ; nombres égaux à `computeCockpit` ; lecteur sans `phases.overview` refusé ; lecteur qui ne lit pas
  tous les éléments refusé pour `stats.*` ; méthode sans étape : liste absente) ; `bao13-liaison` (R8) et `bao13-bibliotheque`
  rejoués ; e2e `tests/e2e/bao13-modeles-livrables.spec.ts` (bilan v2 généré ; demande 3 sur `hybride_1_1_0` si possible). Rejouer
  `documents*`, `a2-*`, `b2-*`, `b3-*`, `bao14-proces-verbal`. *(Orchestrateur, moment A, D-274.)*
- **Mutations (au moins trois)** : (1) contrôle `phases.overview` retiré ; (2) nombres comptés par un second calcul au lieu de
  `computeCockpit` ; (3) `@etapes` proposée pour une méthode sans étape ; (4) ordre du catalogue d'avant changé ; (5) étape passée
  rendue « en cours » ; (6) `stats.*` accepté pour un lecteur partiel. *(Orchestrateur, moment A, D-274.)*

**Niveau (R6)** : niveau 1, Opus 5.5, effort moyen (écrit l. 17) pour les sources, les modèles et le guide ; **niveau 3 pour la partie
`assertReadsEveryUsedItem`** (contrôle de lecture des étapes et des nombres, et valeurs des étapes retirées des écarts), écrite et
relue au niveau 3. Branche proposée : `claude/bao-13-bilan-etapes`, depuis la tête intégrée après TB-3. *(Orchestrateur, moment A, D-274.)*
**Lancement (2026-11-27)** : TB-3 intégré et poussé (`d919109d0`) ; la session recale au début chaque numéro de ligne cité ; partie
`assertReadsEveryUsedItem` et totaux du budget (réponse 6) au niveau 3, tenus par **Opus 5.5 à effort élevé** (D-274, réponse 8).
*(Orchestrateur, moment A, D-274.)*

**Dépendances et chevauchements** : après BAO-14 étape 4 et TB-3 (même contrat) ; BAO-7 : aucun fichier commun ; `phases.ts`,
`cockpit.ts` lus, jamais modifiés ; BAO-8 (`src/core/finance/**`, `src/core/portfolio/**`, `portfolio-print.ts`) : rien importé ;
BAO-26, sondages, tableau blanc : aucun fichier commun. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-13` au
début et à la fin. *(Orchestrateur, moment A, D-274.)*

**Question au propriétaire (posée, répondue le 2026-11-27)** : le bilan de projet doit-il aussi reprendre les **totaux du budget** ? Exemple : « Budget :
prévu 120 000 €, commandé 104 000 €, payé 98 500 € ». Tant qu'il n'a pas répondu : non ; étapes, jalons et nombres d'éléments
seulement. *(Orchestrateur, moment A, D-274.)*

**Réponse du propriétaire (D-274, réponse 6, mot pour mot)** : « Oui, si on lit le budget (Recommandé) ». Effet (lecture de la
coordination, prudente) : *(Orchestrateur, moment A, D-274.)*
- le bilan reprend les **totaux du budget** (prévu, commandé, payé, dans la devise du budget, comme dans l'exemple de la question) **seulement
  si le compte qui génère lit tout le budget du projet** : décision « oui » sur `finance.budget` (à blanc, sans trace) **et** aucune ligne
  retirée par la lecture filtrée (`budgetOfReadLines`) ; les chiffres sont ceux que le serveur rend à ce compte, à la date de génération ;
  aucune seconde règle de calcul (CH-12 : rien n'est recalculé, `src/core/finance/**` est lu, jamais modifié) ; *(Orchestrateur, moment A, D-274.)*
- sinon, **aucune section du budget** dans le document, et la fenêtre de génération le dit au seul compte qui génère : « Totaux du budget non
  repris : votre compte ne lit pas tout le budget du projet. » ; aucun refus inscrit au Journal ; *(Orchestrateur, moment A, D-274.)*
- limite au guide : le bilan garde les chiffres du jour de sa génération ; qui lit le bilan les lit (comme tout document généré). *(Orchestrateur, moment A, D-274.)*
- essais : compte qui lit tout le budget → les trois totaux, égaux à `finance.budget` ; lecteur partiel → aucune section, phrase dite,
  réponse identique avec ou sans lignes cachées ; compte sans `finance.budget` → idem, aucun refus inscrit ; mutations : (t1) totaux d'un
  lecteur partiel ; (t2) refus inscrit ; (t3) total recalculé à part. Partie relue au niveau 3 avec `assertReadsEveryUsedItem`. *(Orchestrateur, moment A, D-274.)*

---

### 2026-11-27 — annonce de la coordination (D-274)

BAO-14 étape 4 relie l'emplacement « signataires » du procès-verbal à un champ de type `person` du type Document de la méthode (modèle v1 inchangé) ; une version 2 du procès-verbal avec une liste `reserves_campagne` est demandée pour l'étape 2 de BAO-13, qui suivra TB-3 dans la file du contrat des documents. *(Orchestrateur, moment A, D-274.)*

## Étape 2, relance 1 (relecture du moment C, « à corriger », moment A, ORCH)

- **Niveau 3 : Fable 5.2** (totaux du budget montrés seulement à qui lit le budget ; règle des fuites D-267). Branche
  `claude/bao-13-bilan-etapes` (la même), partie de sa tête `c69f66c76` ; fusionner d'abord `claude/orch-sauvegarde` (tête `0f75fdb3d` ou
  plus récente) et le dire au journal. **UC** : UC-22, UC-25. *(Orchestrateur, moment A, D-274.)*
- Relecture indépendante du moment C (niveau 3, Fable 5.2) : « à corriger », deux bloquants ; le reste est conforme. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **B1 — décision par les droits seuls (D-267, au plus prudent)** : les totaux du budget ne sont repris que si `finance.budget` est
   accordé **et** si le type des lignes du budget est lu sans condition (`readsType`, jamais un repli élément par élément :
   `src/backend/modules/documents/service.ts` l. 2381-2387 et 2433). Un lecteur par objet n'a jamais les totaux, avec ou sans ligne
   cachée : son bilan ne lui apprend pas qu'une ligne qu'il ne lit pas existe. Essai rouge d'abord : même lecteur, même projet avec puis
   sans la ligne cachée, **réponse et document identiques** ; l'essai « témoin » (`tests/integration/bao13-bilan-etapes.test.ts` l. 294)
   est retourné en conséquence (ancienne et nouvelle attente au journal). Mutation : repli élément par élément remis (rouge).
2. **D4 accordée, après B1** : la phrase « Totaux du budget non repris : votre compte ne lit pas tout le budget du projet. » est rendue
   **au seul compte qui génère**, dans la réponse de `generate` seulement, jamais dans le document ni dans le `report` rangé (passage borné
   de deux lignes dans `generate`). Elle dit le droit du compte, pas l'existence d'une ligne. Essai : absente du document rangé.
3. **B2 — procès-verbal** : la version 2 du modèle `generique.pv_recette` (`src/core/documents/library-deliverables.ts` l. 107 et 120,
   `reserves_campagne`) **sort de cette branche** (remettre la version 1, retirer la ligne) ; elle reviendra avec l'alignement de BAO-14
   (M5), relu par BAO-14. `tests/integration/bao14-proces-verbal.test.ts` doit être vert sans changement.
4. **Mineurs** : la fermeture `reads` et l'objet `operation` (l. 2364-2380) passent par une aide privée commune avec
   `assertReadsEveryUsedItem` (l. 2500-2509) ; le libellé de repli du jalon réemploie celui de `src/backend/modules/core/phases.ts`
   l. 349 s'il est exportable, sinon demande au coordinateur ; limite écrite au journal : un lecteur des étapes qui ne lit pas tout le
   projet ne voit aucun écart sur les lignes d'étapes (`filterDivergences`).
5. Rejouer les essais `bao13-*`, `bao14-*`, `documents*`, `a2-`, `b2-`, `b3-`, `acces-regeneration`, `doc-modeles-deux-postes`, et l'e2e de
   l'étape 2 sur le produit construit.

**Fichiers** : ceux de l'étape 2 (consigne ci-dessus), plus le passage de deux lignes dans `generate` (D4). Jamais `.github/`, les
contrats (sauf commentaires déjà permis par CH-131), `access/**`. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 3, Fable 5.2, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

**1. B1 : le type doit venir de la configuration, pas des lignes présentes (sinon la fuite reste).**
Si la session écrit `lines.every((it) => readsType(it.typeKey))`, un projet sans aucune ligne rend les totaux et un projet avec une ligne cachée ne rend rien : Lea apprend encore qu'une ligne existe.
- Remplacer : « si le type des lignes du budget est lu sans condition (`readsType`, jamais un repli élément par élément : `src/backend/modules/documents/service.ts` l. 2381-2387 et 2433). »
- Par : « si **chaque type de ligne configuré du budget** (`resolveFinanceConfig(def).budget?.types`, `src/core/finance/config.ts` l. 169, lu, jamais modifié) est lu sans condition : `readsType`, sorti de `readsEach` (l. 2382-2386) pour servir aux deux, jamais un repli élément par élément (l. 2387 et 2433). La décision ne lit **aucune ligne existante** : le contrôle `byId` / `lines` des l. 2431-2433 disparaît. Budget non configuré : `{ configured: false }` comme aujourd'hui. `counts` (l. 2424) garde `readsEach`, inchangé. »
- Essais à ajouter au point 1 : « trois états du même projet pour Lea (ligne cachée présente, ligne cachée supprimée, aucune ligne de budget) : réponse (`report`, `notices`) et texte du document (`readPart`) identiques ; Tom (`finance` + lecture par type de `ligne_budgetaire`) reçoit les totaux. Seconde mutation : types pris sur les lignes présentes au lieu de la configuration (rouge par l'état "aucune ligne"). »

**2. D4 : dire où va la phrase, et l'écran ne la montrera pas.**
- La réponse de `generate` est `{ document, version, report }` (`documents.ts` l. 1267), et les contrats sont interdits. Le seul endroit possible est `report.notices` de la réponse, sur une copie.
- `GenerateDialog.tsx` l. 177 n'affiche que le nombre de valeurs absentes, puis `DocumentView.tsx` l. 211 et 475 relit le compte rendu rangé. La phrase ne serait donc jamais vue, alors que la lecture de la réponse 6 dit « la fenêtre de génération le dit ».
- Ajouter au point 2 : « Lieu : `notices` d'une **copie** du `report` rendu (`service.ts` l. 3276, `{ ...result.report, notices: [...] }`) ; `result.report` est le même objet que `plans[].report` quand rien n'est restreint (l. 3248), il n'est jamais modifié. Condition : une correspondance `budget.totals` existe et `ctx.budget()` rend `null` ; jamais pour `{ configured: false }`. Écran : passage borné dans `src/renderer/features/documents/GenerateDialog.tsx` l. 177 (message de fin : les `notices` de la réponse y sont ajoutées), annoncé à SD (P-6) ; e2e : la phrase est vue par le compte qui génère. Essais : phrase présente dans `g.report.notices` pour Lea et Bea ; absente de `g.version.report`, de `g.document.versions[].report`, du fichier, et de `documents.get` lu par un autre compte. Mutation : phrase écrite dans le `report` rangé (rouge). »
- Ajouter aux **Fichiers** : « `GenerateDialog.tsx` l. 177 (passage borné) ». Si la coordination refuse ce passage, l'écrire comme limite au guide et au journal.

**3. Essais existants qui deviendront rouges sans être listés.** Ajouter un point :
- `tests/integration/bao13-bilan-etapes.test.ts` l. 259-271 (Bea, sans « Lire le budget ») : le titre dit « rien sur le budget dans la réponse » et la l. 269 attend `not.toMatch(/budget du projet|ne lit pas|…/)`. Avec D4 la phrase est dite à Bea aussi (réponse 6 : « compte sans `finance.budget` → idem »). À retourner : phrase présente dans `g.report.notices`, absente du rangé, toujours aucun refus inscrit.
- `tests/integration/bao13-bibliotheque.test.ts` l. 25 (titre), l. 29 (`[1, 1, 2, 2]` devient `[1, 1, 1, 2]`), l. 47-49 (`reserves_campagne` à retirer des emplacements et des listes), l. 97 (seul le bilan en version 2).
- Anciennes et nouvelles attentes écrites au journal.

**4. Textes à remettre en accord (non listés).** Ajouter :
- `docs/guide/08-documents-modeles.md` l. 207-208 : « (« Lire le budget » et chaque ligne) » devient « (« Lire le budget » et la lecture de toutes les lignes du budget, donnée pour le type entier) ».
- Même guide, l. 210-211 : retirer « Limite : la fenêtre de génération ne dit pas encore… » et la phrase « Le **Procès-verbal de recette** (version 2) ajoute… ».
- `library-deliverables.ts` l. 11-12 : retirer le commentaire d'en-tête « Version 2 (… `reserves_campagne`) ».
- `service.ts` l. 2355-2357 : le commentaire de `dataContext` dit encore « lit chaque ligne du budget (aucune ligne que `budgetOfReadLines` retirerait) ».

**5. B2 : retirer la version 2 du procès-verbal suffit, avec deux précisions.**
- `git diff 1260254c5..c69f66c76` ne touche le procès-verbal qu'aux l. 107 et 120, plus le commentaire. Les remettre rend le modèle identique à la base, donc `bao14-proces-verbal` doit redevenir vert sans changement. C'est déduit, non rejoué.
- Autres effets : seulement ceux des corrections 3 et 4. `bao13-liaison` et `documents.test.ts` ne figent pas cette version.
- Ajouter au point 3 : « La coordination retire les annonces P-6 de la version 2 (fiche SD, journal de BAO-14). »
- Ajouter au point 5 : « rejouer aussi `tests/unit/bao14-restriction.test.ts` et `tests/integration/bao14-publication.test.ts` » (non rejoués au moment C).

**Décisions de la coordination** *(Orchestrateur, moment A, D-274.)*
- Passage borné accordé sur `src/renderer/features/documents/GenerateDialog.tsx` l. 177 (message de fin : les `notices` de la réponse),
  annonce P-6 à SD faite par la coordination à l'intégration.
- Cas rare au plus prudent : un lecteur qui lit toutes les lignes une par une (portée objet) n'a pas les totaux et reçoit la phrase ; limite
  écrite au guide 08.

## Étape 2, relance 1 — relecture et intégration (moment C, ORCH, D-274)

- Relecture (niveau 3, Fable 5.2) : « conforme avec réserves », aucun bloquant, aucune fuite. B1 levé (totaux décidés par les droits et
  les types configurés, jamais par les lignes présentes ; quatre états du même projet identiques pour Lea) ; D4 (phrase dans la seule
  réponse de `generate`, montrée par `GenerateDialog`) ; B2 (procès-verbal remis en version 1). Mutations M1 à M5 tuées ; 762 essais
  rejoués verts.
- Choix confirmés au plus prudent : toutes les `notices` de la réponse sont montrées au compte qui génère ; la phrase est dite à un compte
  sans « Lire le budget » même si la méthode n'a pas de budget (elle dit vrai sur son droit). Passage de `generate` : sept lignes au lieu
  de deux, et l'aide `dryRead` : actés ; annonce P-6 à SD (`GenerateDialog.tsx` l. 177). D8 (libellé « Fin de l'étape « … » » à cinq
  endroits) : à une tranche à part, par le responsable des étapes. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## BAO-13 D8, libellé du jalon, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Constat de la coordination** : Arbre relevé sur `82b70b1ad` (même code que `196f18099` ; branche `claude/orch-sauvegarde`). Aucune des deux demandes n'est faite : `ListRestriction` est toujours déclaré dans `src/core/quality/proces-verbal.ts` l. 23-26 ; `generique.pv_recette` est en version 1 (`src/core/documents/library-deliverables.ts` l. 105) ; le libellé « Fin de l’étape « … » » est écrit en ligne à six endroits. Aucune branche non intégrée ne porte ce travail (`origin/claude/bao-14-recette`, `bao-13-*` : 0 commit en avance sur la tête). Aucun niveau 3 exigé : M5 ne change que des types ; la version 2 ajoute une liste sous la restriction et la lecture par type déjà relues au niveau 3 ; D8 ne change aucun texte rendu. *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : une aide commune (CH-12) et six appels remplacés, sans changement de texte ; aucune
  règle, aucun droit, aucun contrat. Tranche du responsable des étapes (coordination, `UC09.phases-executees`, `UC20.jalons`), demandée
  par BAO-13 (D8). Branche `claude/bao-13-libelle-jalon`, partie de `5be6bcb56` ou plus récente (branche `claude/orch-sauvegarde`). **UC** : UC-09, UC-20,
  UC-21 (feuille de route), UC-25 (bilan). Aucun UC clos. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Une aide exportée unique** dans `src/core/domain/phases.ts` (fichier de la coordination), par exemple
   `export const phaseMilestoneLabel = (phaseLabel: string, exitLabel?: string | null): string => exitLabel ?? \`Fin de l’étape « ${phaseLabel} »\`;`
   Même texte au caractère près (apostrophe `’`, guillemets « » et espaces d'aujourd'hui) ; `??` gardé (jamais `||` : rien ne change
   pour un libellé vide). *(Orchestrateur, moment A, D-274.)*
2. **Six appels remplacés**, chacun avec les mêmes entrées qu'aujourd'hui (aucune sortie changée) :
   - `src/backend/modules/core/phases.ts` l. 349 (`milestoneLabel` de `phases.overview`) et l. 504 (texte de l'événement de la date
     prévue du jalon) ;
   - `src/backend/modules/portfolio/service.ts` l. 482 ;
   - `src/core/portfolio/roadmap.ts` l. 58 (garde `p.label`, celui de la vue) ;
   - `src/renderer/features/projects/PhasesTab.tsx` l. 258 ;
   - `src/backend/modules/documents/service.ts` l. 2413 (`dataContext`, liste `@etapes` du bilan).
   Aucune autre ligne de ces fichiers. *(Orchestrateur, moment A, D-274.)*
3. **Journal de BAO-13** : D8 faite, avec les six emplacements ; la copie de `dataContext` est retirée. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : `src/core/domain/phases.ts` (l'aide seulement), `src/backend/modules/core/phases.ts` (l. 349 et 504
et un import), essais nouveaux `tests/unit/bao13-libelle-jalon.test.ts`, `tests/integration/bao13-libelle-jalon.test.ts`,
`tests/e2e/bao13-libelle-jalon.spec.ts`, journal de `docs/chantiers/BAO-13-MODELES-LIVRABLES.md` ; par le passage CH-280 : `portfolio/service.ts` (l. 482 et un import), `roadmap.ts` (l. 58 et un import), `PhasesTab.tsx` (l. 258 et un
import), `documents/service.ts` (l. 2413 et un import ; **rien d'autre**, en particulier jamais l. 249-271). Aucun guide (aucun texte
ne change). Jamais `.github/`, les contrats, `access/**`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** *(Orchestrateur, moment A, D-274.)*
- **Unitaire** : l'aide rend « Fin de l’étape « Cadrage » » sans libellé de sortie, et « Validation du cadrage » avec. Rouge sur la tête
  (aide absente).
- **Garde de source (CH-12)** : `Fin de l’étape «` n'apparaît dans `src/` que dans `src/core/domain/phases.ts`. Rouge sur la tête (six
  copies).
- **Intégration** : une méthode dont l'étape « Cadrage » n'a pas de jalon de sortie. Marc lit `phases.overview` ; Paul lit le
  portefeuille (`milestoneLabel`) et la feuille de route ; Claire génère le bilan version 2 (colonne `jalon` de la liste `etapes`) ;
  Hugo change la date prévue du jalon (texte de l'événement). Partout : « Fin de l’étape « Cadrage » », le même texte.
- **e2e** `tests/e2e/bao13-libelle-jalon.spec.ts` sur le produit construit : onglet « Étapes » et feuille de route du portefeuille
  montrent le même libellé ; thème sombre ; aucune requête hors du poste. *(Orchestrateur, moment A, D-274.)*

**Mutations** (chacune tuée) : (d1) texte de l'aide changé (rouge partout) ; (d2) une copie en ligne remise dans un des six endroits
(rouge par la garde) ; (d3) libellé de sortie ignoré par l'aide ; (d4) `roadmap.ts` reçoit le libellé de la méthode au lieu de celui de
la vue (rouge si les deux diffèrent : l'essai le prévoit). *(Orchestrateur, moment A, D-274.)*

**Rejeu** : `tests/unit/bao13-*`, `tests/integration/bao13-*`, essais des étapes et des jalons (`phases*`, `sm13-*`, `sm14-*`,
`sm26-*`, `aud-3-*`, `a4-rappels-*`), du portefeuille (`portfolio*`, `bao17-*`, `bao-16-tableau-de-bord`), `tests/unit-web` qui rendent `PhasesTab`, `tests/unit-web/bao8-portefeuille-marque.test.ts`, `tests/unit-web/ux-portefeuille-priorites.test.ts`, le calcul de référence du Studio (`tests/fixtures/studio-reference`, essai qui l'emploie) ; `npm run typecheck` ;
`npm run lint:boundaries` ; `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao13-libelle-jalon.spec.ts
tests/e2e/phases.spec.ts tests/e2e/bao17-feuille-de-route.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts`. `check-overlaps --statique`
au début et à la fin. *(Orchestrateur, moment A, D-274.)*

---

### Ordre et parallélisme

- Les deux sessions peuvent tourner **en parallèle**. Un seul fichier commun : `src/backend/modules/documents/service.ts`, à des lignes
  distinctes (M5 : l. 249-271, 3125, 3204 ; D8 : l. 2413 et un import). Même schéma que CH-273 (`sharing.ts`, lignes distinctes). Les
  deux ajoutent un import en tête du fichier : conflit d'une ligne possible, réglé par l'orchestrateur.
- Ordre d'intégration proposé : BAO-14 M5 d'abord (contrat), puis BAO-13 D8 (fusion de la tête avant de pousser).
- Sessions en cours : aucun chevauchement. BAO-24 relance 2 (`earned-value.ts`, `bao24-*`, guide 06) et EQUIPE-DROITS 1b (CH-277 :
  `access/service.ts`, `masking.ts`, `portfolio/dependencies.ts`, `reports/service.ts`) ne touchent aucun de ces fichiers. TB-6 reste
  hors du contrat des documents.

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-279 — BAO-14 M5 et procès-verbal v2** (titulaire pendant la tranche : BAO-14 ; FICHIER_ATTRIBUE_AILLEURS,
  ATTRIBUTION_DOUBLE) :
  - `src/core/contracts/api/documents.ts` : deux types exportés juste après l. 1194 (fin de `documentsParams`) ; aucun schéma changé.
    Jeton du contrat des documents (CH-131) : rendu à BAO-14 pour cette tranche (file vide après BAO-13 étape 2). Entrée au journal
    des contrats (§ 8) par l'orchestrateur.
  - `src/backend/modules/documents/service.ts` (zone SD) : l. 249-250 (alias retiré), emplois l. 259, 262, 271, 3125, 3204, un import.
    Annonce P-6 à SD.
  - `src/renderer/features/types.ts` (contrat d'interface, coordination) : l. 48.
  - `src/renderer/features/documents/GenerateDialog.tsx` (SD) : l. 35. Annonce P-6 à SD.
  - `src/core/documents/library-deliverables.ts` (BAO-13) : paragraphe de commentaire après l. 9, l. 105 (`version: 2`), une ligne après l. 117.
    Annonce P-6 à BAO-13.
  - `tests/integration/bao13-bibliotheque.test.ts` (BAO-13) : l. 25, 29, 47-49, 97 (attentes changées volontairement).
    - `docs/guide/08-documents-modeles.md` (BAO-13) : une phrase après l. 192 et correction des l. 190-192 (BAO-14 est intégré).
- **CH-280 — BAO-13 D8, libellé du jalon** (titulaire : coordination, responsable des étapes ;
  FICHIER_ATTRIBUE_AILLEURS) :
  - `src/backend/modules/portfolio/service.ts` (zone SEC) : l. 482 et un import.
  - `src/core/portfolio/roadmap.ts` (BAO-17) : l. 58 et un import. Annonce P-6 à BAO-17.
  - `src/renderer/features/projects/PhasesTab.tsx` (zones U, R, IDENTITE, non relancées, tenues par la coordination) : l. 258 et un import.
  - `src/backend/modules/documents/service.ts` (zone SD) : l. 2413 et un import. Annonce P-6 à SD. Même fichier que le passage
    précédent, lignes distinctes.
  - `src/core/domain/phases.ts` et `src/backend/modules/core/phases.ts` (lignes citées) sont des fichiers de la coordination : confiés par la coordination à la session `claude/bao-13-libelle-jalon` pour la tranche (passage CH-280, avec les autres fichiers de D8) ; journal dans la fiche BAO-13.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **Qui tient D8** : la coordination confie `src/core/domain/phases.ts` et `src/backend/modules/core/phases.ts` (lignes citées) à la session `claude/bao-13-libelle-jalon` pour la tranche, journal dans la fiche BAO-13 : passage **CH-280** (avec les autres fichiers de D8).
2. **Qui écrit la version 2 du procès-verbal** : la session BAO-14, par le passage **CH-279** (avec les fichiers de M5) ; relecture du moment C au niveau 3 avec la sonde « Lou » rejouée ; annonce P-6 à BAO-13.
3. **Effet sur la lecture** : décidé. C'est la règle existante de lecture par type (`assertReadsEveryUsedItem`) : un compte qui lit les exécutions mais pas les réserves ne génère pas le procès-verbal version 2 ; jamais une réserve dans un document pour qui ne la lit pas. Écrit au guide 05 (l. 233-236). Le point 4 se fait donc sans attendre.
4. **Guide 08, l. 190-192** : la phrase est corrigée dans le passage CH-279 (BAO-14 est intégré).
5. **Parallélisme** : deux consignes, deux sessions en parallèle ; M5 intégrée avant D8 en cas de conflit d'import.

### Journal de la session D8 (branche `claude/bao-13-libelle-jalon`, partie de `746da4ab9`, 2026-12-01)

- **Contrôle** : `node scripts/controle/check-overlaps.mjs --statique` au début et à la fin : « aucun chevauchement trouvé ».
  Annonces P-6 (passage CH-280) : `portfolio/service.ts` (SEC), `roadmap.ts` (BAO-17), `PhasesTab.tsx` (coordination),
  `documents/service.ts` (SD, l. 2413 et un import ; aucune ligne de CH-279 touchée, en particulier rien en l. 249-271).
- **D8 faite** : aide exportée unique `phaseMilestoneLabel(phaseLabel, exitLabel?)` dans `src/core/domain/phases.ts`
  (`exitLabel ?? \`Fin de l’étape « ${phaseLabel} »\``, même texte au caractère près, `??` gardé). Six appels remplacés, mêmes
  entrées qu'avant : `src/backend/modules/core/phases.ts` (`milestoneLabel` de `phases.overview` ; texte de l'événement
  `milestone_planned`), `src/backend/modules/portfolio/service.ts` (`milestoneLabel` de la vue des étapes du portefeuille),
  `src/core/portfolio/roadmap.ts` (garde `p.label`, celui de la vue), `src/renderer/features/projects/PhasesTab.tsx` (colonne
  « Jalon de sortie »), `src/backend/modules/documents/service.ts` (`dataContext`, liste `@etapes` du bilan : la copie est
  retirée). Un import ajouté dans chacun de ces fichiers sauf `core/phases.ts` (import existant complété). Aucun texte rendu changé.
- **Essais** (nouveaux) : `tests/unit/bao13-libelle-jalon.test.ts` (aide avec et sans libellé, libellé vide gardé ; feuille de
  route avec un libellé de vue différent de celui de la méthode ; garde de source CH-12), rouge sur la tête (3 sur 4 : aide
  absente, six copies) ; `tests/integration/bao13-libelle-jalon.test.ts` (mode équipe : Marc `phases.overview`, Paul
  portefeuille et feuille de route, Claire bilan v2 colonne `jalon`, Hugo `phases.plan` et texte de l'événement ; partout
  « Fin de l’étape « Cadrage » »), vert sur la tête et après (non-régression voulue : aucune sortie ne change) ;
  `tests/e2e/bao13-libelle-jalon.spec.ts` (onglet « Étapes et jalons » et feuille de route, même libellé, thème sombre, aucune
  requête hors du poste).
- **Mutations** (appliquées, constatées rouges, retirées) : d1 texte de l'aide changé (unitaire 2 rouges, intégration rouge) ;
  d2 copie en ligne remise dans `roadmap.ts` (garde rouge) ; d3 libellé de sortie ignoré (unitaire 2 rouges, intégration rouge) ;
  d4 `roadmap.ts` avec le libellé de la méthode au lieu de celui de la vue (unitaire rouge).
- **Rejeu** : vitest `tests/unit` et `tests/integration` `bao13-*`, `phases*`, `sm13-*`, `sm14-*`, `sm26-*`, `aud-3-*`,
  `a4-rappels-*`, `portfolio*`, `bao17-*`, `bao-16-tableau-de-bord*`, `sm02-reference`, `sm06-changement-version`,
  `sm16-diff-reference` (référence du Studio) : 54 fichiers verts, 1 sauté (banc de performance conditionnel), 423 essais verts ;
  `tests/unit-web` (`w4-6-boutons-grises`, `pil-boutons-droits`, `m1-mots-ecrans`, `bao8-portefeuille-marque`,
  `ux-portefeuille-priorites`) : 118 verts ; `npm run typecheck` et `npm run lint:boundaries` : conformes ;
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao13-libelle-jalon.spec.ts
  tests/e2e/phases.spec.ts tests/e2e/bao17-feuille-de-route.spec.ts tests/e2e/bao13-modeles-livrables.spec.ts` : 5 sur 5.
- **Limites** : aucun UC clos. Conflit d'import possible avec CH-279 dans `documents/service.ts` (une ligne en tête), à régler à
  l'intégration (M5 d'abord). Aucune demande nouvelle au coordinateur.

- 2026-12-01 — **D8, moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme » ; aucune copie du libellé restante, aucun texte affiché changé ; mutations d1 à d4 tuées. Intégrée dans `integ-d274c` après BAO-14 M5, sans conflit. Signalé pour plus tard : `src/core/connectors/calendar.ts` l. 93 porte un texte voisin (« Jalon : fin de l'étape « … » »), autre texte, non concerné par D8. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : un de vos essais e2e instables sous charge est rendu robuste par le chantier E2E-INSTABLES (passage CH-284, attentes de l'essai seulement). *(Orchestrateur, D-274.)*
