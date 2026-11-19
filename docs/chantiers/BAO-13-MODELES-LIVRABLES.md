# BAO-13 — Modèles de livrables fournis : note de cadrage, fiche projet, procès-verbal de recette, bilan de projet généré

- **Préalables** : aucun pour l'étape 1 (elle peut partir tout de suite). L'étape 2 attend **SCHEMAS T0** (titulaire des ajouts
  au contrat des documents pendant la vague, CH-131) et la désignation par la coordination d'un **seul** responsable entre
  BAO-13, BAO-14 et BAO-16 (voir « Étapes »). BAO-14 (recette) **dépend** de BAO-13 pour le modèle de procès-verbal (frontière
  ci-dessous), pas l'inverse.
- **Branche** : `claude/bao-13-modeles-livrables`
- **UC** : UC-23 (modèles fournis neutres, sans appartenance, décision R-16), UC-24 (emplacements reliés aux champs configurés,
  liaison par le nom), UC-25 (document prérempli, valeur absente signalée, jamais inventée) ; UC-22 pour le bilan de clôture.
  D'après `docs/USE_CASES.md` l. 40 et 46-48.
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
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

(aucune pour l'instant)

## Questions au propriétaire

- **Q1 — Jusqu'où va le « bilan généré » ?** Faut-il que le bilan reprenne aussi, tout seul, les étapes, les jalons et des
  chiffres du projet (retards, budget), ce qui demande une évolution des sources de génération ? Proposition prudente
  **appliquée en attendant** : étape 1 seulement — le bilan est prérempli par la fiche projet et les listes d'éléments déjà
  proposées ; les étapes, jalons et chiffres viendront avec l'étape 2, si vous la demandez.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).

2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
