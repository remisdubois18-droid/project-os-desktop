# Livraison — tranche Doc-E (D-288, lot 2, vague 3) : matrice des formats avec « Modifier dans Project OS » et « Diffuser », écarts bloquants

Branche `claude/mandat-doc-e`, base `0b5c9fbb8` (tête de `claude/mandat-autonomie-cp`). Ligne du registre visée : **L2.3-o**.
Statut : **livré sur la branche** (vérifié sous Linux, application construite) ; **relecture indépendante appliquée** (réserves
R1 à R3 acceptées, voir « Reprise après relecture »). Intégration sur le produit assemblé et passages
de la coordination à faire (guide 08, voir « Phrases du guide pour la coordination ») ; aucun essai figé n'est rouge du fait de
la tranche. Word, Excel et PowerPoint réels sous Windows : à qualifier (Q12).

## Ce que le chef de projet peut faire (résultat vérifié, Linux, application construite)

1. Menu **Formats pris en charge** : le tableau de chaque famille a deux colonnes de plus, **Modifier dans Project OS** et
   **Diffuser** (après Importer, Prévisualiser, Générer, Exporter).
2. Il lit, format par format :
   - **Document Word** : « Modifier dans Project OS » **partiellement pris en charge** — « Titre, intertitres, champs, paragraphes
     et tableaux simples ; tout autre contenu reste verrouillé et gardé à l’identique ; commentaires et révisions : montrés
     verrouillés avec leur motif, ni acceptés ni refusés dans Project OS. » (éditeur par blocs de la tranche Doc-A) ;
   - **Classeur Excel** et **Présentation PowerPoint** : « Modifier dans Project OS » **écart bloquant** (badge rouge) ;
   - **Diffuser** : **partiellement pris en charge** pour Word, Excel, PowerPoint, PDF et texte ODF — « Bouton « Exporter une
     copie… » de la version : copie à l’identique, à l’emplacement choisi, pour un destinataire ; aucun envoi par messagerie. »
     (copie de la tranche Doc-C ; à l’écran du document, le bouton porte l’extension de la version : « Exporter une copie
     (.xlsx)… », « Exporter une copie (.docx)… ») ;
   - **Texte ODF** : « Modifier dans Project OS » **à faire** (non indispensable) ; tous les autres formats : **sans objet**.
3. Au-dessus des tableaux, une ligne les énumère : « 2 écarts bloquants parmi les opérations indispensables : Classeur Excel
   (Modifier dans Project OS), Présentation PowerPoint (Modifier dans Project OS). »
4. **Détails techniques** (replié) : libellé complet avec la fidélité (« partiel F2 — … », « partiel F3 — … », « écart bloquant
   (cible F3) »).
5. L'introduction ne dit plus « La modification d’un fichier se fait dans l’éditeur de votre poste » : elle cite les six
   opérations et explique l'écart bloquant (« pour elle, il faut encore ouvrir le fichier dans l’éditeur de votre poste »).
6. La matrice `docs/formats/MATRICE.md` (générée) a les colonnes **M** et **D**, une légende dérivée des opérations et une section
   **Opérations indispensables** (tableau, décompte des écarts bloquants).

Rien d'autre ne change à l'écran : résumé « 31 formats pris en charge », 40, 15 et 5 lignes des filtres de `formats.spec.ts`
inchangés (un « partiel » ou un « écart bloquant » ne compte pas comme « pris en charge »).

## Portée validée par format et par opération

| Format | M (modifier dans Project OS) | D (diffuser) | Indispensable | Preuve |
|---|---|---|---|---|
| `.docx` | partiel F2 (cible F3) | partiel F3 | M et D | I (`formats:docx:edit`, `formats:docx:distribute`), E |
| `.xlsx` (module Documents) | **écart bloquant** (cible F3) | partiel F3 | M et D | I (refus réel, `formats:xlsx:distribute`), E (recoupement) |
| `.pptx` | **écart bloquant** (cible F3) | partiel F3 | M et D | I (refus réel, `formats:pptx:distribute`), E |
| `.pdf` | sans objet | partiel F3 | D | I (`formats:pdf:distribute`) |
| `.odt` | à faire (cible F3) | partiel F3 | non | I (refus réel, `formats:odt:distribute`) |
| tous les autres (et lignes des autres modules) | sans objet | sans objet | — | U |

U = unitaire (`tests/unit/mandat-doc-e.test.ts`, 11 essais), I = intégration (`tests/integration/mandat-doc-e.test.ts`, 14 essais,
porteurs des marques de preuve citées par la matrice, exécutés par `formats-matrix.test.ts`), E = e2e
(`tests/e2e/mandat-doc-e.spec.ts`, 1 parcours, application construite, `PROJECT_OS_REQUIRE_ACCESS=1`).

## Règle (une seule implémentation)

- `src/core/formats/types.ts` : `edit` et `distribute` **à la fin** de `FORMAT_OPERATIONS` (I, P, G, E gardés) ; libellés,
  `OPERATION_ABBREVIATIONS` (M, D) ; `ExpectedTargets.essential` (opérations indispensables, portées par l'inventaire).
- `src/core/formats/matrix.ts` : état `blocking` — une opération indispensable **sans déclaration** du module est « écart
  bloquant » (y compris quand le module n'a encore rien déclaré) ; `essentialCells` (même calcul pour la section de MATRICE.md et
  la ligne de l'écran) ; en-tête et légende de MATRICE.md dérivés des opérations ; `declarationProblems` signale une opération
  indispensable sans cible, inconnue, ou déclarée « non testée » (elle cacherait un écart bloquant).
- `src/core/formats/inventory.ts` : helper `docs()` avec cibles M et D facultatives (absentes : sans objet) ; cibles sur docx,
  xlsx, pptx (M et D indispensables), pdf (D indispensable) et odt (non indispensable).
- `src/core/formats/documents.ts` : `DOCX_EDIT`, `distributeCopy()` (partagée avec `conversions.ts` pour le PDF),
  `withOperations()` ; XLSX et PPTX « Modifier » **non déclarés**. Aucune ligne de `src/backend/**` touchée : les déclarations
  décrivent les voies existantes (refus hors DOCX, `documents/service.ts`, et bouton réservé aux `.docx`, `DocumentView.tsx`,
  de Doc-A ; format `original` de Doc-C).
- `src/renderer/features/documents/FormatsPage.tsx` : `TONES.blocking = 'danger'`, introduction, ligne `data-formats-blocking`
  (valeur = nombre d'écarts) ; aucun appel d'API ajouté.

## Fichiers

- Modifiés : `src/core/formats/types.ts`, `matrix.ts`, `inventory.ts`, `documents.ts`, `conversions.ts` ;
  `src/renderer/features/documents/FormatsPage.tsx` ; `docs/formats/MATRICE.md` (régénérée par `npm run formats:matrice`) ;
  `docs/conception/FORMATS.md` (§2 : définitions M, D, écart bloquant, opérations indispensables ; §3 : abréviations et report
  Doc-E ; titres inchangés) ; `tests/unit/formats-matrix.test.ts` (l.386 seulement : `FORMAT_OPERATIONS.slice(0, 4)`).
- Nouveaux : `tests/unit/mandat-doc-e.test.ts`, `tests/integration/mandat-doc-e.test.ts`, `tests/e2e/mandat-doc-e.spec.ts`, cette note.
- Non touchés : contrat (`src/core/contracts/**`), catalogue d'accès, `documents/**` du module, `DocumentView.tsx`,
  `DocumentsTab.tsx`, guide 08, essais de Doc-A et Doc-C, `tests/e2e/formats.spec.ts` (rejoué sans retouche), `pieces.ts`,
  `views.ts`. **Contrat : aucun changement** (aucune ligne de `docs/CONTRACTS.md` § 8). **Migration : aucune.**

## Choix de la session, à confirmer

1. Clés `edit` et `distribute`, placées **après** E (colonnes M et D) : aucune colonne existante ne bouge.
2. **Liste provisoire des opérations indispensables (Q20, non répondue)** : M et D pour `.docx`, `.xlsx`, `.pptx` ; D pour `.pdf`.
   À arrêter avec la DSI ; elle se change dans `inventory.ts` (champ `essential`) sans toucher au calcul.
3. Tous les autres formats : M et D **sans objet** (ODT : cibles posées, non indispensable, M « à faire »).
4. **Q7 (non répondue)** : « Diffuser » = copie à l'identique de la version pour un destinataire, à l'emplacement choisi ; l'envoi
   par messagerie n'en fait pas partie, d'où « partiel ».
5. « Écart bloquant » **seulement sans déclaration** ; une déclaration indispensable « non testée » est refusée par
   `declarationProblems` (le test de la matrice rougit) plutôt qu'affichée « non testé ».
6. Fidélités : DOCX « Modifier » **F2** (le sous-ensemble est réécrit, le reste recopié à l'octet ; cible F3) ; « Diffuser » **F3**
   (mêmes octets ; présentation générée : repères invisibles retirés, déjà décidé D-255/D-256).
7. DOCX reçu : commentaires et révisions **montrés verrouillés avec leur motif, ni acceptés ni refusés** (comportement de
   l’éditeur de Doc-A, `core/documents/wordml.ts`, prouvé par l’essai de la tranche ; une liste des commentaires et l’acceptation
   des révisions relèvent de D-289, tranche à venir). Remplace « non listés » (relecture, R3).
8. **Q2 (non répondue)** : cases I, P, G, E inchangées (aucune requalification de l'aperçu ou du PDF sans LibreOffice).
9. Preuves dans l'essai propre de la tranche (`tests/integration/mandat-doc-e.test.ts`), pas dans les essais de Doc-A/Doc-C :
   après relecture (R1), chaque affirmation du détail des cases M et D y a son essai (voir « Reprise après relecture »).
10. Colonne « versionnable » **absente** : toute version d'un document de l'espace est gardée quel que soit le format (UC-27) ;
    la cartographie de L2.3-o la cite, la coordination dit s'il faut l'ajouter.
11. **Q4 (D-289)** : aucune dépendance réseau ; l'écran ne lit que l'état du convertisseur et du lecteur OneNote.

## Vérifications exécutées (Linux, 2026-12-07)

- **Rouge d'abord**, sur une copie de la base `0b5c9fbb8` (scratchpad, mêmes essais) :
  - unitaire + intégration : **7 échecs sur 18** (six opérations attendues, quatre reçues ; `essentialCells is not a function` ;
    cases M/D absentes ; en-tête « I | P | G | E ») ; les essais de diffusion passent déjà sur la base (voie de Doc-C, réutilisée) ;
  - e2e `mandat-doc-e.spec.ts` construit sur la base : **échec** (introduction sans « modifier dans Project OS, diffuser ») ;
  - `formats-matrix.test.ts` avec le code de la tranche et l'ancienne `MATRICE.md` : **échec** (« MATRICE.md est identique à la
    matrice produite »), vert après `npm run formats:matrice`.
- **Vert** : unitaire + intégration 18/18 ; `npm run formats:matrice` (formats-matrix : 17 passés, 1 ignoré — le rapport des
  composants facultatifs absents ici, préexistant ; les marques `formats:docx:edit` et `formats:{docx,xlsx,pptx,pdf,odt}:distribute`
  jugées « prouvées ») ; `npm run typecheck` sans erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` : aucun
  chevauchement.
- **Voisins vitest** : `formats-coordination`, `formats-bench`, `formats-pieces` (unitaire et intégration), `documents-natif`,
  `mandat-doc-c` : 116/116 ; totaux figés `equipe-droits-s2b-totaux`, `equipe-droits-g0-contrat`, `formats-pieces` (unit) : 45/45 ;
  `f3b-garde-inventaire`, `recovery-fields-inventory` : 36/36 (catalogue inchangé, aucune retouche).
- **E2e** (application construite, `PROJECT_OS_REQUIRE_ACCESS=1`) : `mandat-doc-e` et `formats` (31 formats ; 40, 15 et 5 lignes,
  sans retouche) : 2/2 ; avec les voisins (application reconstruite après les mutations) `documents-pdf`, `documents-pieces`,
  `audit-formats`, `b1-visionneuse`, `a1-menu-simple`, `w3-1-parcours-sans-ia`, `documents-natif-pv`, `mandat-doc-c` : **23 passés,
  1 ignoré** (`b1-visionneuse` « cas réel sans la variable », à lancer avec `B1_SANS_LIBREOFFICE=1`, ignoré par conception).
- **Mutations** (une à la fois, l'essai rougit, puis `git checkout`, arbre propre vérifié) :
  - M1 branche `blocking` retirée (indispensable non déclaré → « à faire ») : 4 échecs (unitaire et concordance d'intégration) ;
  - M2 `.xlsx` retiré des opérations indispensables : 3 échecs ;
  - M3 diffusion XLSX non déclarée : 4 échecs (trois écarts bloquants au lieu de deux ; concordance) ;
  - M4 ton « écart bloquant » `warning` au lieu de `danger` : e2e rouge (`.badge-danger` introuvable) ;
  - M5 en-tête de MATRICE.md réécrit en dur « I | P | G | E » : 1 échec (en-tête et nombre de cellules) ;
  - M6 contrôle « indispensable déclaré non testé » retiré de `declarationProblems` : 1 échec ;
  - M7 l'écran lit une donnée de projet (`projects.list`) : 1 échec (accès limité).
- **Panne** : classeur XLSX et présentation PPTX reçus → `readNative` « non modifiable » avec renvoi à « Ouvrir pour modifier »,
  `saveNativeVersion` refusé (`VALIDATION`), aucune version écrite, fichier intact ; version PDF altérée sur le disque → diffusion
  refusée (`WORKSPACE_INVALID`), rien n'est écrit.
- **Accès limité** : l'écran ne lit aucune donnée de projet (seuls `documents.converterStatus` et `documents.oneStatus`, vérifié
  par l'essai unitaire et la mutation M7) ; catalogue d'accès inchangé (totaux figés verts sans retouche). Facultatif, hors V1, non
  fait : un compte d'équipe sans droit voit la même matrice (calcul local identique, aucun appel).
- **Concordance matrice / produit** (intégration) : chaque opération indispensable est rejouée sur un fichier réel du format :
  « écart bloquant » = refus du produit, « partiel » = geste réussi ; ODT « à faire » = refus. Recoupement à l'écran (e2e) : la page
  d'un classeur importé n'offre que « Ouvrir pour modifier » ; celle d'un document Word offre « Modifier dans Project OS ».

## Reprise après relecture indépendante (2026-12-07)

Aucun bloquant. Trois réserves, **toutes acceptées** (vérifiées dans le code avant correction) ; aucune ligne de
`src/backend/**` ni de `src/renderer/**` touchée : seuls les textes des déclarations, les essais et la documentation changent.

- **R1 — détail plus large que la preuve : juste.** Vérifié : l'essai d'intégration ne prouvait ni la version concurrente, ni le
  refus au-delà de 16 Mio, ni la valeur reliée gardée, ni la destination hors de l'espace, ni le remplacement confirmé, ni la
  présentation générée sans repères ; le refus au-delà de 16 Mio n'avait **aucun** essai dans le dépôt (ni Doc-A ni Doc-C).
  Correction retenue : la première des deux proposées (essais ajoutés à `tests/integration/mandat-doc-e.test.ts`, API réelle,
  aucune recopie de règle), pour garder les preuves de la matrice dans l'essai de la tranche (choix 9). Essais ajoutés (titres
  porteurs des marques) :
  - `formats:docx:edit` : valeur reliée gardée (`pos:decision` relu en version 2, ajout à l'essai existant) ; version concurrente
    (`baseVersion` périmée → `CONFLICT`, « Votre brouillon est gardé à l’écran », rien d'écrit, puis reprise du brouillon en
    version 3, la version 2 à l'octet) ; document Word de plus de 16 Mio (partie binaire incompressible ajoutée à `note.docx`) :
    refus expliqué « Ce document dépasse 16 Mio … (« Ouvrir pour modifier ») », `saveNativeVersion` refusé, aucune version écrite ;
    commentaire et révision montrés verrouillés (R3, ci-dessous) ;
  - `formats:xlsx:distribute` : destination dans le dossier de l'espace refusée (`VALIDATION`, « en dehors du dossier de l’espace
    ouvert »), fichier existant non remplacé sans confirmation (`CONFLICT`), remplacé avec `overwrite` (`replaced: true`, mêmes
    octets) ;
  - `formats:pptx:distribute` : présentation **générée** (modèle PPTX publié, méthode de test `noteMethod`) → `identical: false`,
    `markersRemoved: true`, copie sans repère invisible, texte gardé, version de l'espace à l'octet ;
  - panne de diffusion étendue : version altérée **puis absente**, refus, rien d'écrit (« version altérée ou absente » du détail).
  Rouge d'abord : ces comportements existent sur la base (voies de Doc-A et Doc-C) ; les nouveaux essais passent donc sur la base
  et le défaut était l'absence de preuve. Leur pouvoir de détection est prouvé par mutation, une à la fois, l'essai visé rougit
  seul (13 verts sur 14 ou 12 sur 13), puis `git checkout` du fichier, arbre vérifié :
  - Ma garde `CONFLICT` neutralisée (`service.ts`, `if (false && …)`, mutation du relecteur) → « version concurrente » rouge ;
  - Mb borne `NATIVE_LIMITS.fileBytes` neutralisée → « plus de 16 Mio » rouge ;
  - Mc `workspaceDir: null` dans `exportVersionCopy` → « destination » rouge ;
  - Md `overwrite: true` forcé → « destination » rouge ;
  - Me retrait des repères court-circuité (`identicalVersionCopy`) → « présentation générée » rouge.
- **R2 — « Diffuser » ne nommait aucun geste : juste.** Aucun écran Documents n'emploie « Diffuser » ; le geste est
  `ExportCopyAction` (« Exporter une copie (.xlsx)… », ligne de la version, `DocumentView.tsx`). Texte de la case :
  « Bouton « Exporter une copie… » de la version : copie à l’identique, à l’emplacement choisi, pour un destinataire ; aucun envoi
  par messagerie. » (forme sans extension, car une même case couvre `.pptx`, `.potx`, `.ppsx`). Essais : unitaire (chaque case D
  commence par ces mots ; le libellé réel de `ExportCopyAction` est bien `Exporter une copie (${extension})…`) ; e2e (la case le
  dit ; le bouton « Exporter une copie (.xlsx)… » est sur la version du classeur importé, « Exporter une copie (.docx)… » sur
  celle du document Word). Phrase du guide préparée ci-dessous reprise avec ces mots.
- **R3 — « non listés » contredit l'éditeur : juste.** `core/documents/wordml.ts` (`NATIVE_REASONS`) montre ces paragraphes comme
  blocs verrouillés avec leur motif (« commentaire de relecture », « révisions (suivi des modifications) ») ; aucune action
  d'acceptation ou de refus n'existe. Texte : « commentaires et révisions : montrés verrouillés avec leur motif, ni acceptés ni
  refusés dans Project OS. » (case, MATRICE.md régénérée, FORMATS.md §3, cette note). Essais : unitaire (texte présent, « non
  listés » absent) ; intégration `formats:docx:edit — document Word reçu : commentaire et révision …` (blocs verrouillés avec
  motif et extrait ; les réécrire ou les omettre est refusé, rien d'écrit ; gardés, ils sont recopiés à l'octet en version 2) ;
  e2e (texte visible, « non listés » absent).
- **Rouge d'abord (R2, R3)** : avec `src/core/formats/documents.ts` de la tranche avant relecture (`git show HEAD:`, fichier
  restauré et comparé) : unitaire **2 échecs sur 11** (R2, R3) ; e2e `mandat-doc-e.spec.ts`, application construite avec ce
  fichier : **échec** (« Expected substring: commentaires et révisions : montrés verrouillés … », reçu « … non listés. »).
- **Revérifié (Linux, 2026-12-07)**, sous les verrous : unitaire + intégration de la tranche **25/25** (11 + 14) ;
  `formats:matrice` (régénération de `docs/formats/MATRICE.md`, puis contrôle sans régénération : 17 passés, 1 ignoré préexistant,
  marques `formats:docx:edit` et `formats:{docx,xlsx,pptx,pdf,odt}:distribute` prouvées) ; `npm run typecheck` sans erreur ;
  `npm run lint:boundaries` conforme ; `npm run lint:overlaps` : aucun chevauchement ; application reconstruite, e2e
  `mandat-doc-e`, `formats` (31 formats, filtres inchangés) et `mandat-doc-c` (bouton « Exporter une copie… ») : **3/3**.
- Inchangé par la reprise : contrat, catalogue d'accès, migrations, module `documents/**`, écrans ; aucune règle recopiée (les
  essais appellent l'API). Limite : la règle de la matrice juge une marque « prouvée » dès qu'**un** essai qui la porte réussit ;
  une mutation qui ne rougit qu'un des essais d'une même marque rend donc l'essai d'intégration rouge, mais pas `formats-matrix`
  (règle préexistante de `judgeProof`, non changée ici ; à décider par la coordination s'il faut exiger tous les essais porteurs).


## Phrases du guide pour la coordination

Guide `docs/guide/08-documents-modeles.md` (tenu par Doc-B3 ; non touché ici).

- § « Formats pris en charge » (l.566-569 à la base), remplacer le paragraphe par :
  « Menu **Formats pris en charge** : ce que l’application sait importer, prévisualiser, générer, exporter, modifier dans
  Project OS et diffuser, format par format, avec son état (« pris en charge », « partiellement pris en charge », « à faire »,
  « écart bloquant »). Une opération indispensable que Project OS ne sait pas encore faire est marquée « écart bloquant » ; la
  ligne au-dessus des tableaux les énumère : aujourd’hui, modifier un classeur Excel et une présentation PowerPoint, qu’il faut
  encore ouvrir dans l’éditeur du poste (« Ouvrir pour modifier »). « Diffuser » est pour l’instant le bouton « Exporter une
  copie… » de la ligne de la version, sur la page du document (par exemple « Exporter une copie (.xlsx)… ») : une copie à
  l’identique de la version, à l’emplacement choisi, sans envoi par messagerie. Dans un document Word, les commentaires et les
  révisions sont montrés verrouillés avec leur motif ; ils ne sont ni acceptés ni refusés dans Project OS. Cet écran et la
  matrice `docs/formats/MATRICE.md` font foi. »
- Tableau d'état, ligne « Formats pris en charge » (l.16 à la base), seconde cellule :
  « Écran « Formats pris en charge » vérifié sous Linux (e2e `formats.spec.ts`, `mandat-doc-e.spec.ts`) : colonnes « Modifier dans
  Project OS » et « Diffuser », écarts bloquants marqués ; la matrice `docs/formats/MATRICE.md` fait foi »
- Capture `images/l02-formats.webp` : à régénérer (deux colonnes de plus).

## Limites

- Q12 : Word, Excel et PowerPoint réels sous Windows non essayés ; aucun DOCX réécrit n'a été rouvert par Word.
- Q20 : liste des opérations indispensables provisoire, à arrêter avec la DSI.
- Q7 : « Diffuser » sans envoi par messagerie (partiel).
- Colonne « versionnable » absente (choix 10).
- Capture du guide à régénérer ; la phrase du guide est posée par la coordination.
- À la reprise de T-E (ODB-FINALISATION, en pause), `docs/formats/MATRICE.md` doit être régénérée après l'intégration de Doc-E.

## Points ouverts pour la coordination

- Q20 (liste indispensable), Q7 (sens de « Diffuser »), colonne « versionnable ».
- Les deux écarts bloquants (modifier XLSX et PPTX reçus) relèvent de la tranche Doc-G (édition ciblée, D-289) : quand elle livre,
  sa déclaration `edit` sur `xlsx`/`pptx` (avec preuve) fera passer ces cases à « partiel » sans autre changement.
