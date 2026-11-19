# BAO-16 — Exports et impression : tableau de bord, portefeuille, compte rendu en PDF et Excel, bouton « Imprimer »

> **Réponse du propriétaire (2026-11-19, D-259, par bouton, mot pour mot) à la Question 1 : « Non, garder « avec modèle » (Recommandé) »** — option : « Votre choix d'octobre reste ; le PDF du compte rendu viendra avec les modèles de compte rendu (pilotage). Le tableau de bord et le portefeuille sortent en PDF et Excel. » Effet : **l'étape 3 (PDF simple du compte rendu) est retirée de la mission** (REV-RE-4 inchangé) ; `MinutesPanel.tsx` n'est plus touché ; les étapes 1, 2 et 4 restent, après SCHEMAS T0 intégré.

- **Préalables** : **SCHEMAS T0 intégré** (préalable ferme de la coordination : un seul titulaire du contrat des documents
  à la fois, CH-131) ; la session ne part pas avant. **Étape 3 (PDF du compte rendu) suspendue** jusqu'à la réponse du
  propriétaire à la Question 1 (elle revient sur REV-RE-4 ; la coordination la pose) et à l'accord de PIL (Demande
  BAO-16-D3) ; les étapes 1, 2 et 4 partent.
- **Branche** : `claude/bao-16-exports`
- **UC** : UC-15 (tableau de bord du projet, en PDF, en Excel et imprimé), UC-21 (indicateurs du portefeuille, en PDF, en
  Excel et imprimés), UC-32 en partie (compte rendu **publié** en PDF et imprimé ; la rédaction et la publication ne
  changent pas). Aucun UC n'est clos par ce chantier.
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : proposé **niveau 1, Opus 5.5, effort moyen**. Raison : trois zones touchées par passages
  (SD, COORD, meetings), lecture des données **par le serveur sous les droits du compte**, et une brique commune que BAO-8
  et BAO-7 reprendront. Le modèle reprend celui de PLAN-PDF (niveau 2) : la coordination peut choisir le niveau 2 si elle
  confie la brique commune à un autre chantier. **Niveau 1 confirmé par la coordination** (relecture du moment A).
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Météo et budget complet » parmi
  les outils primordiaux et « Exports et portefeuille » parmi les outils utiles.

  Source : ligne BAO-16 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 45) : « Exports et impression :
  tableau de bord, portefeuille et compte rendu en PDF et Excel, bouton « Imprimer » » ; manque relevé : « aucun appel à
  l'impression du système » ; taille « petit à moyen » ; valeur ★★.

  Ce qui existe déjà (vérifié à `4963815d`, à **réutiliser**, jamais à réécrire, règle CH-12) :
  - le document imprimable commun `printHtml` (`src/core/documents/print-html.ts`) et le port d'impression
    `ctx.print.htmlToPdf` (`src/backend/app/print-gate.ts`, réservé au module `documents`, l. 42) ;
  - trois exports PDF sur ce modèle : vue (`documents.exportView`, qui fait aussi `.xlsx`, `.ods`, `.csv`), tableau en
    colonnes (`documents.exportBoardPdf`), frise (`documents.exportTimelinePdf`, PLAN-PDF) ;
  - le compte rendu publié en HTML et Word (`meetings.exportMinutes`, `src/backend/modules/meetings/minutes-export.ts`) et
    son document imprimable tout prêt `minutesPrintDocument` (`src/core/meetings/minutes-print.ts` l. 22) ;
  - les graphiques de BAO-6 (`src/renderer/components/chart/**`), avec leurs règles `@media print` (`chart.css` l. 14-22).

  Ce qui manque : un export du **tableau de bord**, un export des **indicateurs du portefeuille**, le **PDF** du compte
  rendu, et un bouton « Imprimer » (aucun `window.print` ni `webContents.print` dans `src/`, vérifié).

  Le chantier livre, **dans cet ordre**, chaque étape vérifiée seule avant la suivante :
  1. **Brique commune et tableau de bord** : fonction unique « document imprimable → classeur Excel » ; méthode
     `documents.exportDashboard` (PDF ou `.xlsx`) ; bouton « Exporter… » du tableau de bord.
  2. **Portefeuille** : méthode `documents.exportPortfolio` (PDF ou `.xlsx`) ; bouton « Exporter… » du portefeuille.
  3. **Compte rendu en PDF** (**suspendue**, voir les préalables) : méthode `documents.exportMinutesPdf` (version publiée
     seulement) ; choix « PDF » dans l'export du compte rendu.
  4. **Bouton « Imprimer »** : impression de l'écran par la boîte d'impression du système, sur le tableau de bord, le
     portefeuille et le compte rendu publié.

  **Hors mission** : graphiques **dans le PDF** produit par le serveur (le document imprimable n'accepte que des tableaux ;
  une figure de graphique attend la figure de SCHEMAS, Demande BAO-16-D4) ; export du budget et des risques (BAO-8) ;
  rapport d'avancement et météo (BAO-7) ; envoi par courriel (BAO-9) ; feuille de route du portefeuille (BAO-17) ; format
  A3 (le port n'accepte que l'A4) ; compte rendu fidèle au modèle de l'organisation (PIL-CR, zone PIL).

## Résultats attendus

Chaque résultat est prouvé par l'essai nommé (rouge d'abord, puis vert ; sortie gardée au journal).

**Étape 1 — brique commune et tableau de bord**

1. Une seule fonction écrit un classeur `.xlsx` à partir d'un `PrintDocument` (titre, sous-titre, tableaux avec leur
   intitulé, mention de production) : une feuille, tableaux l'un sous l'autre, une ligne d'intitulé et une ligne vide entre
   deux tableaux, toute valeur écrite comme du **texte** (jamais une formule ; une cellule qui commence par `=`, `+`, `-`
   ou `@` reste du texte). Aide pure `src/core/documents/print-workbook.ts` : elle reprend `minimalWorkbook` et
   `editSheetXml`, comme `export-view.ts` l. 125-128, et rend les parties ; l'archive est faite par l'appelant
   (`packageBytes`). Elle ignore `figures` (ajouté par SCHEMAS à `PrintDocument`) et l'écrit au journal. —
   `tests/unit/bao-16-classeur.test.ts` (classeur relu par le lecteur du produit ; cellule `=1+1` relue comme texte ;
   cellule raccourcie à 32 767 caractères et comptée ; un `PrintDocument` avec `figures` donne le même classeur).
2. `documents.exportDashboard({ projectId, today, sections, format: 'pdf' | 'xlsx', targetPath, overwrite })` : le
   **serveur** recalcule le tableau de bord par `computeCockpit` (`src/core/domain/cockpit.ts` l. 101) sur `items.list`
   lu sous les droits du compte ; avancement par type, retards, éléments bloqués, prochaine action, décisions attendues,
   prochaine réunion ; encarts Budget et Risques seulement s'ils sont dans `sections` (l'écran ne les demande que si le
   compte a le droit, voir les précisions). PDF A4 portrait ; contrôle `%PDF-` avant écriture ; destination par l'aide
   R-41. — `tests/integration/bao-16-tableau-de-bord.test.ts` (mêmes nombres que `computeCockpit` sur le même jeu ; un
   élément illisible n'atteint ni le PDF ni le classeur ; projet d'un autre compte refusé ; destination dans l'espace
   refusée ; remplacement seulement avec `overwrite` ; sans imprimeur : `UNSUPPORTED` pour le PDF, le classeur reste
   possible).
3. Bouton « Exporter… » du tableau de bord : boîte de choix (PDF ou Excel), puis `shell.chooseSaveTarget`. —
   `tests/e2e/bao-16-tableau-de-bord.spec.ts` (fichier PDF réel écrit, commence par `%PDF-` ; fichier `.xlsx` réel, relu ;
   aucun événement `access.denied` pendant le parcours, compte sans droit sur le budget compris).

**Étape 2 — portefeuille**

4. `documents.exportPortfolio({ today, includeClosed, projectIds, format, targetPath, overwrite })` : le serveur lit
   `portfolio.overview` et ne garde que les projets **affichés** que l'écran envoie (même recherche et mêmes filtres que la
   synthèse). Une valeur absente est écrite « Sans objet » ou « — », jamais 0. **Aucun total de montants de devises
   différentes** (`PortfolioBudget.currency`, `src/core/contracts/api/portfolio.ts` l. 85-95). PDF A4 paysage. —
   `tests/integration/bao-16-portefeuille.test.ts` (projet non lu absent ; deux devises : aucun total commun ; projet
   « sans objet » écrit tel quel).
5. Bouton « Exporter… » dans la barre du portefeuille. — `tests/e2e/bao-16-portefeuille.spec.ts`.

**Étape 3 — compte rendu en PDF (suspendue : Question 1 et accord de PIL, Demande BAO-16-D3)**

6. `documents.exportMinutesPdf({ meetingId, version, targetPath, overwrite })` : lit la version publiée par
   `meetings.get` sous les droits du compte, imprime `minutesPrintDocument` (aucun second générateur), A4 portrait. Un
   brouillon n'est jamais imprimé. — `tests/integration/bao-16-compte-rendu.test.ts` (version publiée imprimée ; version
   inconnue refusée ; réunion illisible refusée sans titre dans le message).
7. Choix « PDF » à côté de « Page web (HTML) » et « Document Word (DOCX) » dans l'export du compte rendu
   (`MinutesPanel.tsx` l. 194, 208) ; avec PDF, « Ranger dans la réunion » est désactivé. —
   `tests/e2e/bao-16-compte-rendu.spec.ts`.

**Étape 4 — bouton « Imprimer »**

8. Bouton « Imprimer » commun (`src/renderer/components/print/PrintButton.tsx`) : il marque la zone à imprimer, appelle
   `window.print()` (boîte d'impression du système), puis retire la marque. À l'impression, seule la zone marquée sort :
   menus, barre latérale, boutons et bulles masqués ; tableaux équivalents des graphiques ouverts (règles de BAO-6 gardées).
   — `tests/unit-web/bao-16-imprimer.test.ts` (marque posée puis retirée, même après une erreur) ;
   `tests/e2e/bao-16-imprimer.spec.ts` (`window.print` remplacé par une sonde : appelé une fois ; la sonde relève,
   **pendant** l'appel, la classe sur `<html>` et la visibilité calculée du menu et du titre sous
   `page.emulateMedia({ media: 'print' })` : le menu de l'espace est caché, le titre du projet et les retards sont
   visibles ; thème sombre : texte lisible sur fond blanc ; contenu plus long qu'une page non coupé, zones à défilement
   `overflow` et `height` libérées).

**Pour toutes les étapes** : `npm run typecheck`, `npm run lint:boundaries` et les essais touchés passent ; au moins trois
mutations tuées par étape ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
`node scripts/build.mjs` ; un paragraphe du guide par étape.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents-exports.ts` (nouveau : paramètres et résultats des trois méthodes)
- `src/core/documents/dashboard-print.ts` (nouveau : tableau de bord → `PrintDocument`, fonction pure)
- `src/core/documents/portfolio-print.ts` (nouveau : indicateurs du portefeuille → `PrintDocument`, fonction pure)
- `src/core/documents/print-workbook.ts` (nouveau : brique commune « `PrintDocument` → classeur », aide pure ; reçoit
  `sheetNameOf` et `cutAt` déplacés d'`export-view.ts`)
- `src/backend/modules/documents/bao16-*.ts` (nouveaux : trois gestionnaires)
- `src/renderer/components/print/**` (nouveaux : `PrintButton.tsx`, `print.css`, boîte « Exporter… » commune)
- `tests/unit/bao-16-*.test.ts`
- `tests/unit-web/bao-16-*.test.ts`
- `tests/unit-web/bao-16-*.test.tsx`
- `tests/integration/bao-16-*.test.ts`
- `tests/e2e/bao-16-*.spec.ts`
- `docs/chantiers/BAO-16-EXPORTS-IMPRESSION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-16 (UC-15, UC-21, UC-32, D-259) : exports et impression ;
  ajouts seulement, groupe existant. ---` / `// --- Fin du bloc BAO-16. ---` **juste après** `'documents.exportTimelinePdf'`
  (l. 372). Trois entrées en lecture : `documents.exportDashboard` (groupe `documents`, `project()`),
  `documents.exportPortfolio` (groupe `portfolio`, comme `portfolio.overview` l. 450), `documents.exportMinutesPdf`
  (groupe `meetings`, `item('meetingId')`, comme `meetings.exportMinutes` l. 353). **Aucun groupe nouveau** dans
  `ACCESS_GROUPS` (l. 68-99).
- `docs/guide/04-projets-vues.md` : un paragraphe « Exporter ou imprimer le tableau de bord » à la fin de la section
  « Le tableau de bord » (l. 998-1019). Ordre fixé : BAO-7 puis BAO-16.
- `docs/guide/07-portefeuille.md` : un paragraphe « Exporter ou imprimer les indicateurs » à la fin de la section
  « Indicateurs » (l. 14-45). Ordre fixé : BAO-7 puis BAO-16.
- `docs/guide/09-reunions-enregistrements.md` : une phrase « PDF » et une phrase « Imprimer » à la fin de la section
  « Exporter un compte rendu publié » (l. 219).

## Passages bornés

- `src/core/contracts/api/documents.ts` (zone COORD ; titulaire unique des ajouts pendant la vague : **SCHEMAS**, CH-131)
  → **après l'intégration de SCHEMAS T0** (préalable ferme ; Demande BAO-16-D1) : (1) un import de
  `documents-exports.ts` ; (2) une ligne `...documentsExportsParams,` juste avant la fin de `documentsParams`
  (`} as const;`, l. 1092) ; (3) la seule ligne `export interface DocumentsResults {` (l. 1100) devient
  `export interface DocumentsResults extends DocumentsExportsResults {` (modèle `meetingsR48Params`,
  `src/core/contracts/api/meetings.ts` l. 492-495) : **ligne existante modifiée, autorisée nommément par la
  coordination**. Rien d'autre. Tes lignes ne touchent pas celles de SCHEMAS (l. 802-827 et après l. 1122).
- `src/backend/modules/documents/index.ts` (zone SD, active sans session) → trois imports, trois gestionnaires après
  `'documents.exportTimelinePdf'` (l. 188), trois noms après `'documents.exportTimelinePdf',` dans la liste des méthodes
  non captées (l. 441). SCHEMAS ajoute aux mêmes endroits (l. 187-188 et 429-455) : **tes lignes viennent après celles de
  SCHEMAS**. Rien d'autre (modèle PLAN-PDF).
- `src/backend/modules/documents/export-view.ts` (zone SD) → `sheetNameOf` et `cutAt` (l. 45-56) déplacés dans
  `src/core/documents/print-workbook.ts` ; `export-view.ts` les importe et les réexporte (`export { sheetNameOf, cutAt }
  from …`) pour que ses appelants ne changent pas. Rien d'autre ; comportement identique (essais existants de l'export
  des vues verts).
- `src/renderer/features/projects/CockpitView.tsx` (zone COORD, `UC15.cockpit`) → un import et le montage des boutons
  « Exporter… » et « Imprimer » en tête du tableau de bord ; la zone imprimée est le corps du tableau de bord : l'attribut
  `data-print-root` posé sur l'élément existant qui l'enveloppe (ligne existante modifiée, autorisée par la coordination).
  Aucune autre ligne existante modifiée.
- `src/renderer/features/portfolio/PortfolioPage.tsx` (zone F close, coordination) → un import et le montage des deux
  boutons dans `portfolio-toolbar` (l. 55-58), après la case « Inclure les projets clôturés », montés seulement quand
  l'onglet « Indicateurs » est actif. Aucune ligne existante modifiée. **Recoupement certain avec BAO-17** (même écran) : ajouts à des endroits distincts, l'orchestrateur fusionne.
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` (zone F close, coordination) → `query` et `filters` sont un état
  interne (l. 293-294) : `shown` (l. 295) n'est jamais lisible depuis `PortfolioPage`. Rappel `onShownChange(ids)` ajouté
  (prop facultative, import `useEffect` permis) ; seul ajout. BAO-7 y ajoutera sa colonne **après toi** ; BAO-17 n'y
  touche pas.
- `src/renderer/features/meetings/MinutesPanel.tsx` (zone C close ; `meetings/**` à COORD et U ; PIL-CR-2 y viendra
  plus tard) → **étape 3, suspendue** : une option `pdf` dans la liste des formats (l. 208), son filtre de fichier
  (l. 194), l'appel de `documents.exportMinutesPdf` dans la même branche que l'export à un chemin (l. 197) ; les lignes
  existantes 185 (type de l'état), 194, 197 et 206 (`onChange`) sont modifiables ; avec PDF, « Ranger dans la réunion »
  est désactivé. Étape 4 : le bouton « Imprimer ». Rien d'autre. La copie rangée dans la réunion (`store`, l. 187) reste en HTML ou Word : pas de PDF rangé dans cette mission.
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) → **seulement si** l'essai d'inventaire réclame les méthodes en
  lecture : un bloc commenté BAO-16 après `'communications.archive': none(),` (l. 492), **après le bloc de BAO-7**. Ce sont des lectures sans
  écriture dans l'espace : en principe rien à y ajouter (comme `documents.exportTimelinePdf`, absent de ce fichier).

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

## Précisions du moment A pour BAO-16

Lignes lues sur `claude/scr-integration` à `4963815d`. Relis-les au lancement : elles peuvent bouger.

**CTRL-5 (fait au moment A).** Aucun export du tableau de bord, du portefeuille (hors graphe des dépendances en `.vsdx`,
`portfolio.exportDependenciesVsdx`) ni de PDF du compte rendu dans `src/`. Aucun `window.print` ni `webContents.print`
(seul `printToPDF`, `src/main/print-host.ts` l. 159). Branches non intégrées lues par leur nom et leurs messages :
`claude/scr-a5-export`, `claude/t9c-export-impression`, `claude/tl3c-export-vues` (entièrement intégrées) ;
`devin/coord-exports-ec51` (aide R-41 des exports, ancienne, sans export d'écran) : rien à reprendre.

**Modèle exact à suivre : PLAN-PDF** (`src/backend/modules/documents/timeline-pdf.ts`, 80 lignes) :
`checkFileName` (de `export-board.ts`), refus d'un dossier, `prepareExportTarget` et `writeExportFile`
(`src/backend/util/export-target.ts`), lecture par `ctx.app.call` (sous les droits), `printHtml` et `printedBy`
(`print-html.ts` l. 60, 157), port `ctx.print.htmlToPdf`, contrôle `%PDF-`, erreur `INTERNAL` nommée à l'écriture. Côté
écran : `TimelinePrintDialog.tsx` (`shell.chooseSaveTarget`, `portableFileName`, l. 29).

**Aides communes à ne pas réécrire (règle CH-12).**
- Classeur : `minimalWorkbook` et `editSheetXml` (`src/core/connectors/xlsx-sheet.ts` l. 342 et 136, zone CF : lecture
  seule), `packageBytes` (`src/backend/modules/documents/package.ts`), `sheetNameOf`, `cutAt`, `MAX_CELL_CHARS`
  (`export-view.ts` l. 35-53 ; `MAX_CELL_CHARS` vient de `core/spreadsheets/ods`). **Une seule feuille** : `minimalWorkbook` n'en fait qu'une ; ne crée pas un second écrivain
  à plusieurs feuilles (il irait dans la zone CF). La fonction « `PrintDocument` → `.xlsx` » de l'étape 1 est **la** brique
  commune, **aide pure tenue par BAO-16 dans `src/core/documents/print-workbook.ts`** (décision de la coordination) :
  importable par tout module sans exception de frontière (BAO-8 l'importera pour son export Excel) ; elle rend les
  parties du classeur (nom, texte) et l'appelant les met en archive (`packageBytes` dans `documents`, `ZipWriter` de
  `src/backend/util/zip.ts` ailleurs). Les méthodes `documents.*` de BAO-16 l'appellent. `sheetNameOf` et `cutAt`
  (`export-view.ts` l. 45-56) sont **déplacés** dans ce fichier et `export-view.ts` les importe (le noyau ne peut pas
  importer le backend) : jamais copiés. Le **PDF** reste réservé au module `documents` (`PRINT_MODULES`, `print-gate.ts`
  l. 42).
- Tableau de bord : `computeCockpit` (`src/core/domain/cockpit.ts` l. 101) ; prochain jalon : la même règle que l'écran
  (`CockpitView.tsx` l. 272 : fin prévue de la phase courante lue par `phases`). Dates : `formatDateFr` (`src/core/domain/dates.ts`) ; montants : `formatAmount`
  (`src/core/finance/format.ts` l. 9) ; pluriels : `plural` (`src/core/domain/text.ts`).
- Portefeuille : les lignes de `portfolio.overview` (`src/core/contracts/api/portfolio.ts`) ; la règle « valeur absente
  jamais dessinée comme 0 » (`IndicatorsPanel.tsx` l. 1-8, essai `tests/unit-web/ux-portefeuille-priorites.test.ts`
  l. 122-136).
- Compte rendu : `minutesPrintDocument` (`src/core/meetings/minutes-print.ts` l. 22). Ne copie pas la lecture de la
  version publiée de `minutes-export.ts` : lis par `ctx.app.call('meetings.get', …)`.

**Le serveur ne croit pas l'écran.** Comme PLAN-PDF : l'écran envoie des identifiants et des choix (sections, projets
affichés), jamais du texte à imprimer. Le serveur relit tout sous les droits du compte. Un identifiant inconnu ou illisible
est ignoré sans le dire ; aucun titre d'un élément non lu n'atteint le fichier.

**Piège D-257 : aucun refus inscrit au Journal.** Un appel refusé écrit un événement `access.denied` en équipe
(`src/backend/modules/access/service.ts` l. 1150-1163). Côté serveur, ne lis pas « pour voir » le budget ou les risques :
l'écran décide des `sections` par `permissionFor` (`src/renderer/components/permissions.ts` l. 70) et le serveur ne lit
que celles-là. Vérifie par essai si `ctx.app.call` inscrit aussi un refus ; si oui, un refus de section devient une erreur
claire, jamais un appel silencieux. Côté écran, toute lecture facultative passe par `callIfAllowed`/`permissionFor`
(l. 70-94). Essai e2e : aucun `access.denied` pendant les parcours.

**Encarts du tableau de bord.** Le tableau de bord d'une méthode peut être composé (encarts choisis et ordonnés,
`core/domain/dashboard.ts`, `core/ui/dashboard.ts`). Première version : l'export suit les encarts **de base** (avancement,
retards, blocages, prochaine action, décisions attendues, prochaine réunion, prochain jalon), puis Budget et Risques
s'ils sont configurés et permis. Les listes de vues et la disposition personnelle ne sont pas reprises : dis-le au guide
(limite) et en Question 2.

**PDF et graphiques.** `PRINT_CSP` interdit images et scripts (`print-html.ts` l. 41) et `PrintDocument` n'a que des
tableaux. Les graphiques de BAO-6 ne passent donc pas dans le PDF produit par le serveur : leurs tableaux équivalents
(mêmes chiffres) y sont. Ils passent à l'impression **de l'écran** (étape 4). Ne touche pas `print-html.ts` (SCHEMAS y
ajoute `figures?`, CH-131) ; une figure « graphique » est la Demande BAO-16-D4.

**Bouton « Imprimer » (étape 4).**
- [H] `window.print()` ouvre la boîte d'impression du système dans la fenêtre Electron du produit (`sandbox: true`,
  `main.ts` l. 283, ne la bloque pas). Une session cloud n'a pas d'écran et Linux ne prouve rien pour Windows : la
  **vérification à la main sous Windows est un point ouvert pour le propriétaire**, pas un arrêt ; la session prouve
  l'appel par la sonde (résultat 8). Si un défaut est connu, Demande (port `src/main/**` et `preload`, hors de ta zone).
- Ne touche ni `WorkspaceLayout.tsx` ni le menu : la zone à imprimer reçoit un attribut `data-print-root` ; au clic, une
  classe sur `<html>` ; `print.css` cache tout hors de la zone (`visibility`) seulement sous `@media print` **et** cette
  classe. Retire la classe à l'événement `afterprint` et dans un `finally`.
- Thème sombre : à l'impression, le texte clair sur fond blanc serait illisible (Chromium n'imprime pas les fonds par
  défaut). Aucune couleur codée en dur : la garde `tests/unit-web/ui-sombre-couleurs.test.ts` lit toutes les feuilles
  `src/renderer/**/*.css`. Les couleurs système `CanvasText` et `Canvas` passent la garde (motif `COLOR`, l. 18) ; les
  jetons existants `--paper` et `--paper-text` (pages toujours claires) sont une autre voie sans Demande.
- Les règles d'impression des graphiques (`chart.css` l. 14-22) restent celles de BAO-6 : ne les recopie pas.

**Inventaires.**
- Catalogue `src/core/access/catalog.ts` : bloc décrit plus haut ; lectures seulement (`r(...)`).
- `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts` : tes méthodes n'écrivent rien dans l'espace ; elles vont dans la liste
  des méthodes non captées du module (`documents/index.ts` l. 439-441). Lance les deux essais pour le confirmer.
- `tests/unit/migrations-frozen.test.ts` : aucune migration. `tests/integration/connectors-portees.test.ts` : non
  concerné (connecteurs et fournisseurs seulement) ; lance-le une fois. `tests/unit/presets-sans-assistant.test.ts` :
  compte les lectures accordées aux préréglages ; lance-le.
- `src/backend/modules/backup/anonymize.ts` : aucune table nouvelle, rien à faire.
- Essais d'autres chantiers qui figent une liste et peuvent devenir rouges : `tests/integration/access-exports-l18.test.ts`,
  `tests/integration/acces-fuites-balayage-complet.test.ts` (balayage des méthodes de lecture), `tests/unit/access*.test.ts`,
  `tests/e2e/cockpit.spec.ts`, `tests/e2e/dashboard.spec.ts`, `tests/e2e/portfolio.spec.ts`, `tests/e2e/meetings.spec.ts`,
  `tests/unit-web/ux-*` (boutons en plus dans un en-tête). Relève les rouges et mets chacun en **Demande** avec la ligne
  exacte ; l'orchestrateur les adapte.

**Pièges.**
- Le port d'impression est réservé au module `documents` (`print-gate.ts` l. 42) : les trois méthodes vivent dans ce
  module, même celle du compte rendu. N'ouvre pas le port à `meetings`.
- Port A4 seulement, orientation `portrait` ou `landscape` : tableau de bord et compte rendu en portrait, portefeuille en
  paysage.
- Bornes de `printHtml` (20 000 lignes, 20 Mio) : refus expliqué avant l'impression ; garde le message tel quel.
- Mode strict de Playwright : tes boutons répètent des libellés (« Exporter… ») ; donne-leur des attributs propres
  (`data-export="dashboard"`, `data-print="…"`).
- Un projet prêté ou une copie partielle se lit : l'export est une lecture, il reste permis (même règle que la frise).

**Voisins de cette vague.** SCHEMAS : tient `documents.ts` et `print-html.ts` (CH-131) ; tes deux lignes de branchement
viennent après lui. BAO-8 : exporte budget et risques en Excel et PDF ; il **importe ta brique**
(`src/core/documents/print-workbook.ts`) pour l'Excel ; son PDF passe par le module `documents`,
et pose ses méthodes dans son propre fichier ; si BAO-8 part avant toi, la coordination désigne un seul titulaire de la
brique (Demande BAO-16-D2). BAO-7 : météo et rapport ; il pourra ajouter la météo à l'export du tableau de bord après
son intégration (pas toi). BAO-17 : barre du portefeuille (`PortfolioPage.tsx`) ; ajouts distincts. BAO-9 : envoi du
compte rendu par courriel par un panneau de réunion `mailsendFeature` (BAO-9 l. 72, 85) : il ne touche pas
`MinutesPanel.tsx`. BAO-7 : `IndicatorsPanel.tsx` après toi ; guides 04 et 07 et `recovery-fields.ts` : BAO-7 avant toi.
PIL (actif) : PIL-CR prévoit un compte rendu
**fidèle au modèle** de l'organisation (Word, ODT, PDF par LibreOffice) et a écarté un « PDF à mise en page fixe » ; ton
PDF du compte rendu est cette mise en page fixe, que le propriétaire n'avait pas retenue (REV-RE-4, option 2 de
`docs/revue/domaine-E-2026-10-20.md` l. 262) : étape 3 suspendue, Demande BAO-16-D3 et Question 1.

## Demandes au coordinateur

(aucune pour l'instant)

Demandes déjà prévues au moment A, à confirmer ou retirer par la session :
- **BAO-16-D1** — ordre sur `src/core/contracts/api/documents.ts` : branchement de `documents-exports.ts` (trois lignes
  décrites aux passages bornés, dont la l. 1100 autorisée nommément) après l'intégration de SCHEMAS T0 (préalable
  ferme) ; texte de la ligne du
  journal des contrats (`docs/CONTRACTS.md` § 8) écrit par la session au journal de cette fiche.
- **BAO-16-D2** — brique « document imprimable → classeur » : tenue par BAO-16 seul, aide pure dans
  `src/core/documents/print-workbook.ts` (décision de la coordination), importée par BAO-8 ; passage sur
  `export-view.ts` pour le déplacement de `sheetNameOf` et `cutAt`.
- **BAO-16-D3** — accord de PIL (actif) : un PDF du compte rendu **publié**, sans modèle, par l'impression intégrée, à
  côté du futur PDF fidèle au modèle de PIL-CR ; registre : nouvelles lignes `UC15.export-tableau-de-bord`,
  `UC21.export-indicateurs`, `UC32.compte-rendu-pdf` ; fichiers `bao16-*.ts` dans la zone `documents` de SD (même schéma
  que CH-125 et CH-131).
- **BAO-16-D4** — plus tard : une figure « graphique » dans `PrintDocument` (après la figure de SCHEMAS), pour mettre les
  graphiques de BAO-6 dans les PDF produits par le serveur.

## Questions au propriétaire

1. **Compte rendu en PDF : mise en page simple, sans le modèle de l'organisation ?** Le compte rendu fidèle au modèle de
   l'organisation (Word ou PDF) est prévu par un autre chantier (PIL-CR) et demande LibreOffice pour le PDF. Cette question
   revient sur REV-RE-4 (le « simple export en PDF, sans modèle » n'avait pas été retenu) ; la coordination la pose.
   **Rien n'est appliqué en attendant** : l'étape 3 est suspendue jusqu'à la réponse et à l'accord de PIL. Proposition :
   un PDF simple de la version publiée, même contenu que la page web exportée aujourd'hui, sans LibreOffice, à côté du
   futur PDF fidèle au modèle de PIL-CR.
2. **Tableau de bord exporté : encarts de base ou disposition choisie ?** **Proposition appliquée en attendant** : les
   encarts de base, plus Budget et Risques s'ils sont configurés et permis ; les listes de vues ajoutées au tableau de
   bord ne sont pas reprises (limite écrite au guide).
3. **Compte rendu en Excel : utile ?** Le relevé cite « compte rendu en PDF et Excel » ; un compte rendu est un texte par
   sections. **Proposition appliquée en attendant** : pas de compte rendu en Excel (PDF, page web et Word seulement) ;
   Excel pour le tableau de bord et le portefeuille.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — réponse du propriétaire (D-259) inscrite en tête par la coordination.
