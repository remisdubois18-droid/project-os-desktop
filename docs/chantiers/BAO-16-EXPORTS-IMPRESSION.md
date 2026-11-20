# BAO-16 — Exports et impression : tableau de bord, portefeuille, compte rendu en PDF et Excel, bouton « Imprimer »

> **Réponse du propriétaire (2026-11-19, D-259, par bouton, mot pour mot) à la Question 1 : « Non, garder « avec modèle » (Recommandé) »** — option : « Votre choix d'octobre reste ; le PDF du compte rendu viendra avec les modèles de compte rendu (pilotage). Le tableau de bord et le portefeuille sortent en PDF et Excel. » Effet : **l'étape 3 (PDF simple du compte rendu) est retirée de la mission** (REV-RE-4 inchangé) ; `MinutesPanel.tsx` n'est plus touché ; les étapes 1, 2 et 4 restent, après SCHEMAS T0 intégré.

> **Décision de l'orchestrateur** : le bouton « Imprimer » de l'étape 4 ne vaut que pour le tableau de bord et le portefeuille : imprimer le compte rendu reviendrait à en sortir un PDF par la boîte d'impression, ce que la réponse du propriétaire renvoie aux modèles de compte rendu (pilotage). `MinutesPanel.tsx` n'est pas touché. *(Orchestrateur, moment A, D-262.)*

- **Préalables** : **SCHEMAS T0 intégré** (D-260) : le préalable ferme de la coordination (un seul titulaire du contrat des
  documents à la fois, CH-131) est **rempli**. **Étape 3 (PDF du compte rendu) retirée** par la réponse du propriétaire
  (D-259, citée plus haut) : plus de Demande BAO-16-D3 ni d'accord de PIL à attendre ; les étapes 1, 2 et 4 partent. *(Orchestrateur, moment A, D-262.)*
- **Branche** : `claude/bao-16-exports`
- **UC** : UC-15 (tableau de bord du projet, en PDF, en Excel et imprimé), UC-21 (indicateurs du portefeuille, en PDF, en
  Excel et imprimés). UC-32 : **non servi par cette mission** (étape 3 retirée, D-259 ; Imprimer hors compte rendu,
  D-262). *(Orchestrateur, moment A, D-262.)* Aucun UC n'est clos par ce chantier.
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
  rendu (retiré, D-259), et un bouton « Imprimer » (aucun `window.print` ni `webContents.print` dans `src/`, vérifié).

  Le chantier livre, **dans cet ordre**, chaque étape vérifiée seule avant la suivante :
  1. **Brique commune et tableau de bord** : fonction unique « document imprimable → classeur Excel » ; méthode
     `documents.exportDashboard` (PDF ou `.xlsx`) ; bouton « Exporter… » du tableau de bord.
  2. **Portefeuille** : méthode `documents.exportPortfolio` (PDF ou `.xlsx`) ; bouton « Exporter… » du portefeuille.
  3. **Compte rendu en PDF : retirée (D-259)** ; `documents.exportMinutesPdf` n'est pas livrée.
  4. **Bouton « Imprimer »** : impression de l'écran par la boîte d'impression du système, sur le tableau de bord et le
     portefeuille seulement (pas le compte rendu, D-262).

  **Hors mission** : graphiques **dans le PDF** produit par le serveur (le document imprimable n'accepte que des tableaux ;
  une figure de graphique attend la figure de SCHEMAS, Demande BAO-16-D4) ; export du budget et des risques (BAO-8) ;
  rapport d'avancement et météo (BAO-7) ; envoi par courriel (BAO-9) ; feuille de route du portefeuille (BAO-17) ; format
  A3 (le port n'accepte que l'A4) ; PDF du compte rendu (retiré, D-259 : il viendra avec les modèles de compte rendu, pilotage) ; compte rendu fidèle au modèle de l'organisation (PIL-CR, zone PIL).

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

**Étape 3 — compte rendu en PDF : retirée (D-259)**

6. Retiré (D-259) : `documents.exportMinutesPdf` n'est pas livrée ; pas d'essai `bao-16-compte-rendu`.
7. Retiré (D-259, D-262) : pas de choix « PDF » dans l'export du compte rendu ; `MinutesPanel.tsx` n'est pas touché.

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

- `src/core/contracts/api/documents-exports.ts` (nouveau : paramètres et résultats des deux méthodes)
- `src/core/documents/dashboard-print.ts` (nouveau : tableau de bord → `PrintDocument`, fonction pure)
- `src/core/documents/portfolio-print.ts` (nouveau : indicateurs du portefeuille → `PrintDocument`, fonction pure)
- `src/core/documents/print-workbook.ts` (nouveau : brique commune « `PrintDocument` → classeur », aide pure ; reçoit
  `sheetNameOf` et `cutAt` déplacés d'`export-view.ts`)
- `src/backend/modules/documents/bao16-*.ts` (nouveaux : deux gestionnaires)
- `src/renderer/components/print/**` (nouveaux : `PrintButton.tsx`, `print.css`, boîte « Exporter… » commune)
- `tests/unit/bao-16-*.test.ts`
- `tests/unit-web/bao-16-*.test.ts`
- `tests/unit-web/bao-16-*.test.tsx`
- `tests/integration/bao-16-*.test.ts`
- `tests/e2e/bao-16-*.spec.ts`
- `docs/chantiers/BAO-16-EXPORTS-IMPRESSION.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-16 (UC-15, UC-21, D-259) : exports et impression ;
  ajouts seulement, groupe existant. ---` / `// --- Fin du bloc BAO-16. ---` **juste après** `'documents.exportTimelinePdf'`
  (l. 379). Deux entrées en lecture : `documents.exportDashboard` (groupe `documents`, `project()`),
  `documents.exportPortfolio` (groupe `portfolio`, comme `portfolio.overview` l. 473). `documents.exportMinutesPdf` : retirée
  (D-259). **Aucun groupe nouveau** dans `ACCESS_GROUPS` (l. 68-99).
- `docs/guide/04-projets-vues.md` : un paragraphe « Exporter ou imprimer le tableau de bord » à la fin de la section
  « Le tableau de bord » (l. 998-1019). Ordre fixé : BAO-7 puis BAO-16.
- `docs/guide/07-portefeuille.md` : un paragraphe « Exporter ou imprimer les indicateurs » à la fin de la section
  « Indicateurs » (l. 14-45). Ordre fixé : BAO-7 puis BAO-16.
- `docs/guide/09-reunions-enregistrements.md` : non touché (étape 3 retirée, D-259 ; Imprimer hors compte rendu, D-262).

## Passages bornés

- `src/core/contracts/api/documents.ts` (zone COORD ; titulaire unique des ajouts pendant la vague : **SCHEMAS**, CH-131)
  → **après l'intégration de SCHEMAS T0** (préalable ferme ; Demande BAO-16-D1) : (1) un import de
  `documents-exports.ts` ; (2) une ligne `...documentsExportsParams,` juste avant la fin de `documentsParams`
  (`} as const;`, l. 1162) ; (3) la seule ligne `export interface DocumentsResults {` (l. 1170) devient
  `export interface DocumentsResults extends DocumentsExportsResults {` (modèle `meetingsR48Params`,
  `src/core/contracts/api/meetings.ts` l. 492-495) : **ligne existante modifiée, autorisée nommément par la
  coordination**. Rien d'autre. Tes lignes ne touchent pas celles de SCHEMAS (paramètres l. 830-897, résultats l. 1193-1201).
- `src/backend/modules/documents/index.ts` (zone SD, active sans session) → deux imports, deux gestionnaires après
  `'documents.exportTimelinePdf'` (l. 191), deux noms après `'documents.exportTimelinePdf',` dans la liste des méthodes
  non captées (l. 451). SCHEMAS ajoute aux mêmes endroits (l. 192-198 et 452-458) : **tes lignes viennent après celles de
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
- `src/renderer/features/meetings/MinutesPanel.tsx` : non touché (étape 3 retirée, D-259 ; Imprimer hors compte rendu, D-262).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) → **seulement si** l'essai d'inventaire réclame les méthodes en
  lecture : un bloc commenté BAO-16 après `'communications.archive': none(),` (l. 549), **après le bloc de BAO-7**. Ce sont des lectures sans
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
- Compte rendu (étape 3 retirée, D-259 ; sans objet pour cette mission) : `minutesPrintDocument` (`src/core/meetings/minutes-print.ts` l. 22). Ne copie pas la lecture de la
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
  des méthodes non captées du module (`documents/index.ts` l. 439-451). Lance les deux essais pour le confirmer.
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
- Le port d'impression est réservé au module `documents` (`print-gate.ts` l. 42) : les deux méthodes vivent dans ce
  module. N'ouvre pas le port à `meetings`.
- Port A4 seulement, orientation `portrait` ou `landscape` : tableau de bord en portrait, portefeuille en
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
`docs/revue/domaine-E-2026-10-20.md` l. 262) : étape 3 retirée (D-259, réponse à la Question 1).

## Demandes au coordinateur

- **BAO-16-D5 (session, 2026-11-20)** — encart « Budget » de l'écran (`src/renderer/features/finance/BudgetCockpitCard.tsx`,
  zone finance, hors BAO-16) : il appelle `finance.budget` par `call` et non par `callIfAllowed` ; un compte sans droit sur
  le budget inscrit donc un refus `access.denied` en ouvrant le tableau de bord, export ou non (constat déjà relevé par
  BAO-10, Demande 4). L'e2e `bao-16-tableau-de-bord.spec.ts` compte les refus du parcours **hors** `finance.budget` pour
  cette seule raison ; l'export lui-même ne demande pas le budget à un tel compte (preuve : classeur écrit, sans « Montant
  prévu »). Demande : passer l'encart par `callIfAllowed` (titulaire de l'encart), puis retirer ce filtre de l'e2e.
  **Acceptée par la coordination (D-262)** : passage borné accordé à BAO-16 sur l'encart ; fait en relance 1 (journal).
- **BAO-16-D6 (session, 2026-11-20)** — `src/renderer/features/portfolio/PortfolioPage.tsx` : le passage borné dit « aucune
  ligne existante modifiée », mais le rappel `onShownChange` prévu par la même fiche ne se branche qu'en modifiant la ligne
  `<IndicatorsPanel data={overview.data} />` (ajout de `onShownChange={setShownIds}`). Ligne modifiée et annoncée ; à
  accepter ou à refaire par l'orchestrateur à la fusion (recoupement avec BAO-17 sur le même écran). **Étendue à l'étape
  4** : la même ligne est enveloppée dans `<div data-print-root="portfolio">` (avec le titre imprimé `PrintHeading`) pour
  donner sa zone au bouton « Imprimer » ; aucune autre ligne existante du fichier n'est changée.
  **Acceptée par la coordination (D-262)** : l'enveloppe reste ; passage accordé, écrit au journal (relance 1).

Demandes déjà prévues au moment A, à confirmer ou retirer par la session :
- **BAO-16-D1** — ordre sur `src/core/contracts/api/documents.ts` : branchement de `documents-exports.ts` (trois lignes
  décrites aux passages bornés, dont la l. 1100 autorisée nommément) après l'intégration de SCHEMAS T0 (préalable
  ferme) ; texte de la ligne du
  journal des contrats (`docs/CONTRACTS.md` § 8) écrit par la session au journal de cette fiche.
- **BAO-16-D2** — brique « document imprimable → classeur » : tenue par BAO-16 seul, aide pure dans
  `src/core/documents/print-workbook.ts` (décision de la coordination), importée par BAO-8 ; passage sur
  `export-view.ts` pour le déplacement de `sheetNameOf` et `cutAt`.
- **BAO-16-D3** — **retirée (D-259)** : l'accord de PIL pour un PDF du compte rendu **publié** n'a plus d'objet (étape 3
  retirée). Reste, pour le registre : nouvelles lignes `UC15.export-tableau-de-bord`,
  `UC21.export-indicateurs` ; fichiers `bao16-*.ts` dans la zone `documents` de SD (même schéma
  que CH-125 et CH-131).
- **BAO-16-D4** — plus tard : une figure « graphique » dans `PrintDocument` (après la figure de SCHEMAS), pour mettre les
  graphiques de BAO-6 dans les PDF produits par le serveur.

## Questions au propriétaire

1. **Compte rendu en PDF : mise en page simple, sans le modèle de l'organisation ?** Le compte rendu fidèle au modèle de
   l'organisation (Word ou PDF) est prévu par un autre chantier (PIL-CR) et demande LibreOffice pour le PDF. Cette question
   revient sur REV-RE-4 (le « simple export en PDF, sans modèle » n'avait pas été retenu) ; la coordination la pose.
   **Réponse du propriétaire (D-259) : étape 3 retirée.** Texte historique de la question : l'étape 3 était suspendue jusqu'à la réponse et à l'accord de PIL. Proposition :
   un PDF simple de la version publiée, même contenu que la page web exportée aujourd'hui, sans LibreOffice, à côté du
   futur PDF fidèle au modèle de PIL-CR.
2. **Tableau de bord exporté : encarts de base ou disposition choisie ?** **Proposition appliquée en attendant** : les
   encarts de base, plus Budget et Risques s'ils sont configurés et permis ; les listes de vues ajoutées au tableau de
   bord ne sont pas reprises (limite écrite au guide).
3. **Compte rendu en Excel : utile ?** — **Sans objet dans cette mission** : l'étape 3 est retirée (D-259) et « Imprimer »
   ne vaut pas pour le compte rendu (D-262) ; aucun export du compte rendu n'est livré par BAO-16. Texte historique : le relevé cite « compte rendu en PDF et Excel » ; un compte rendu est un texte par
   sections. **Proposition appliquée en attendant** : pas de compte rendu en Excel (page web et Word seulement) ;
   Excel pour le tableau de bord et le portefeuille.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — réponse du propriétaire (D-259) inscrite en tête par la coordination.
2026-11-20 — étape 3 marquée retirée (D-259), préalable SCHEMAS T0 rempli (D-260), Imprimer limité au tableau de bord et au portefeuille, `documents.exportMinutesPdf` retirée, numéros de ligne remis à jour *(Orchestrateur, moment A, D-262.)*

### 2026-11-20 — session BAO-16, étape 1 (brique commune et tableau de bord) — livrée sur `claude/bao-16-exports`

Départ : `claude/scr-integration` à `a8d14f0b`. UC servi : **UC-15** (tableau de bord en PDF et en Excel) ; aucun UC clos.

**Décision confirmée appliquée** : brique commune tenue par BAO-16 (D2) ; étape 3 retirée (D-259) ; `MinutesPanel.tsx` non
touché. **Proposition appliquée en attendant** (Question 2) : encarts de base, puis Budget et Risques s'ils sont configurés et
lus par le compte ; jalon d'étape s'il est lu.

Fichiers attribués (nouveaux) :
- `src/core/documents/print-workbook.ts` — brique « `PrintDocument` → classeur » (`printWorkbook`, `printWorkbookRows`) ;
  reçoit `sheetNameOf` et `cutAt` **déplacés** d'`export-view.ts` ; rend les parties, l'appelant met en archive ; figures
  ignorées et comptées (`ignoredFigures`).
- `src/core/contracts/api/documents-exports.ts` — `documents.exportDashboard` (`projectId`, `today`, `sections` ⊂
  `milestone | budget | risks`, `format` `pdf | xlsx`, `targetPath`, `overwrite`) ; résultat `ScreenExportResult`.
- `src/core/documents/dashboard-print.ts` — tableau de bord → `PrintDocument` (A4 portrait), fonction pure sur `computeCockpit`.
- `src/backend/modules/documents/bao16-common.ts` (destination, rendu PDF ou classeur, écriture) et `bao16-dashboard.ts`
  (gestionnaire, modèle PLAN-PDF).
- `src/renderer/components/print/ScreenExportDialog.tsx` (boîte « Exporter… » commune, bouton montré seulement si
  `permissionFor` dit oui), `DashboardExportButton.tsx` (sections décidées par `permissionFor`), `print.css`.
- Essais : `tests/unit/bao-16-classeur.test.ts` (7), `tests/integration/bao-16-tableau-de-bord.test.ts` (12),
  `tests/e2e/bao-16-tableau-de-bord.spec.ts` (1).

Passages bornés et fichiers partagés (ajouts annoncés) :
- `src/core/contracts/api/documents.ts` : exactement les trois lignes de la fiche (import ; `...documentsExportsParams,`
  avant `} as const;` de `documentsParams` ; `export interface DocumentsResults extends DocumentsExportsResults {`).
- `src/backend/modules/documents/index.ts` : un import, un gestionnaire, un nom dans la liste des méthodes non captées,
  chacun **après** les lignes de SCHEMAS.
- `src/backend/modules/documents/export-view.ts` : définitions de `sheetNameOf` et `cutAt` retirées, importées et
  réexportées depuis la brique (comportement identique : `documents-export-vues.test.ts` et
  `formats-mission3-relance2.test.ts` verts) ; import de `xmlSafeText` devenu inutile retiré.
- `src/core/access/catalog.ts` : bloc BAO-16 après `'documents.exportTimelinePdf'` : `documents.exportDashboard` en lecture,
  groupe `documents`, `project()`. Aucun groupe nouveau.
- `src/renderer/features/projects/CockpitView.tsx` : un import et une barre `screen-export-bar` (bouton « Exporter… ») ajoutée
  dans le fragment existant, avant le corps du tableau de bord. Aucune ligne existante modifiée à cette étape.
- `docs/guide/04-projets-vues.md` : sous-section « Exporter ou imprimer le tableau de bord » après celle de BAO-7 (« Météo et
  points d'avancement »), avant « Fiche projet et historique ».
- `recovery-fields.ts` : non touché (l'inventaire reste vert sans ajout).

Constat vérifié (piège D-257) : `ctx.app.call` **inscrit** un refus comme un appel de l'écran. Essai : un compte sans droit
sur le budget qui demande `sections: ['budget']` reçoit `FORBIDDEN`, rien n'est écrit, et un événement `access.denied` est
inscrit ; sans section demandée, aucun refus (`denials()` inchangé) et seules `projects.get` et `items.list` partent.
Autre constat : un compte qui ne lit qu'une partie des types reçoit `FORBIDDEN` de `items.list` sans liste de types (refus
entier, aucun titre dans l'erreur) ; c'est le cas de l'écran aussi (`ProjectPage.baseRead`, `callIfAllowed`) : un tel compte
n'a pas de tableau de bord à exporter. La lecture partielle servie par `items.list` (copie partielle) est prouvée par un
contexte d'essai, comme pour la frise.

Commandes exécutées et résultats réels :
- Rouge d'abord : `npx vitest run tests/unit/bao-16-classeur.test.ts` brique retirée → « Test Files 1 failed, no tests »
  (module `print-workbook` introuvable) ; `npx vitest run tests/integration/bao-16-tableau-de-bord.test.ts` gestionnaire
  débranché → « Tests 10 failed | 1 passed (11) » (onze essais à ce moment ; le douzième, « lecture partielle servie par
  `items.list` », a été ajouté **après** ce rouge — voir la correction de la relance 1) ; e2e sur un build sans le bouton → « 1 failed » (attente de
  `[data-export="dashboard"]`).
- Vert : `npx vitest run tests/unit/bao-16-classeur.test.ts tests/unit/formats-mission3-relance2.test.ts` → 16 passed ;
  `npx vitest run tests/integration/bao-16-tableau-de-bord.test.ts` → 12 passed ;
  `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts --trace off`
  → 1 passed (PDF réel relu par `pdfjs-dist` : 595 × 842 points, A4 portrait ; classeur relu ; compte « Lou » sans budget :
  aucun refus hors `finance.budget`, classeur écrit sans budget).
- `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. »
- Inventaires et voisins : `recovery-fields-inventory`, `f3b-garde-inventaire`, `migrations-frozen`, `connectors-portees`,
  `presets-sans-assistant`, `access-exports-l18`, `acces-fuites-balayage-complet`, `onglets-projet-garde`,
  `ui-sombre-couleurs`, `tests/unit/access*.test.ts`, `documents-export-vues`, `formats-mission3-relance2` → 18 fichiers,
  597 passed, 1 skipped. e2e `cockpit.spec.ts` et `dashboard.spec.ts` → 2 passed.
- `npx vitest run tests/unit tests/unit-web` → 982 fichiers verts, 4 rouges (14 essais) : `one-wasm-component`,
  `one-wasm-parity`, `formats-pieces` (ONE) et `formats-matrix` (qui cite les précédents). **Déjà rouges sans mes
  changements** (`git stash -u` puis les trois fichiers ONE : 13 failed | 38 passed) : composant ONE absent de ce
  conteneur ; hors BAO-16.
- Mutations (6, toutes tuées) : ligne vide entre tableaux retirée (classeur : 2 rouges) ; cellule non raccourcie (1
  rouge) ; budget lu sans être demandé (intégration : 4 rouges) ; orientation paysage (1 rouge) ; contrôle `%PDF-` retiré
  (1 rouge) ; liste « En retard » remplacée par les blocages (1 rouge, essai renforcé après une première survie).

Limites : graphiques absents du PDF (Demande BAO-16-D4) ; listes de vues, disposition personnelle, météo, propositions et
activité non reprises (guide) ; les montants du budget et les messages d'alerte sont ceux de `finance.budget` lu sous les
droits du compte (même limite que l'encart). Vérification à la main sous Windows : non faite (point ouvert du propriétaire).

Ligne proposée pour le journal des contrats (`docs/CONTRACTS.md` § 8), à inscrire par l'orchestrateur :
« 2026-11-20 — BAO-16 (CH-131, D-259) : ajout de `documents.exportDashboard` (contrat `documents-exports.ts`, branché dans
`documents.ts` par import, `...documentsExportsParams` et `DocumentsResults extends DocumentsExportsResults`) ; lecture,
groupe `documents` ; ajout seul, aucune méthode existante changée. »

### 2026-11-20 — session BAO-16, étape 2 (portefeuille) — livrée sur `claude/bao-16-exports`

UC servi : **UC-21** (indicateurs du portefeuille en PDF et en Excel) ; aucun UC clos. Vérifiée après l'étape 1 (poussée
en `d3bbbbf`).

Fichiers attribués :
- `src/core/contracts/api/documents-exports.ts` : `documents.exportPortfolio` (`today`, `includeClosed`, `projectIds` ≤ 5 000,
  `format`, `targetPath`, `overwrite`) ; résultat `ScreenExportResult & { projects }`. Aucun nouveau branchement dans
  `documents.ts` (le spread et `extends` de l'étape 1 suffisent).
- `src/core/documents/portfolio-print.ts` (nouveau) : lignes de `portfolio.overview` → `PrintDocument` A4 paysage (priorités,
  détails, synthèses du noyau, règles) ; « Sans objet » avec la raison du noyau (sans doublon quand la raison commence déjà
  par « Sans objet »), « — » pour une valeur absente, montant avec la devise de son projet ; aucune somme faite ici.
- `src/backend/modules/documents/bao16-portfolio.ts` (nouveau) : lit `portfolio.overview` sous les droits, garde les projets
  envoyés dans l'ordre du portefeuille, refus « Aucun projet à exporter. ».
- `src/renderer/components/print/PortfolioExportButton.tsx` (nouveau) ; `print.css` : alignement dans la barre.
- Essais : `tests/integration/bao-16-portefeuille.test.ts` (9), `tests/unit/bao-16-portefeuille-document.test.ts` (3),
  `tests/e2e/bao-16-portefeuille.spec.ts` (1).

Passages bornés et partagés (ajouts annoncés) :
- `src/backend/modules/documents/index.ts` : un import, un gestionnaire, un nom non capté, après ceux de l'étape 1.
- `src/core/access/catalog.ts` : dans le bloc BAO-16, `documents.exportPortfolio` en lecture, groupe `portfolio`, portée de
  l'espace (comme `portfolio.overview`).
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` : prop facultative `onShownChange` et un `useEffect` qui rend les
  identifiants des projets affichés ; ligne d'import modifiée pour `useEffect` (permis par la fiche).
- `src/renderer/features/portfolio/PortfolioPage.tsx` : un import, un état `shownIds`, le bouton monté dans
  `portfolio-toolbar` après la case « Inclure… », seulement sur l'onglet « Indicateurs ». **Une ligne existante modifiée,
  nécessaire au rappel prévu par la fiche** : `<IndicatorsPanel data={overview.data} />` devient
  `<IndicatorsPanel data={overview.data} onShownChange={setShownIds} />` (voir Demande BAO-16-D6).
- `docs/guide/07-portefeuille.md` : paragraphe « Exporter ou imprimer les indicateurs » à la fin de « Indicateurs ».

Constats : `portfolio.overview` (comme l'export) demande le groupe `portfolio` sur l'**espace** ; un compte dont les rôles ne
portent que sur des projets reçoit `FORBIDDEN` des deux. L'essai « projet non lu » donne donc le portefeuille sur l'espace et
la lecture des projets sur deux projets seulement : le troisième n'est ni dans `portfolio.overview` ni dans le fichier, même
envoyé.

Commandes exécutées et résultats réels :
- Rouge d'abord : `npx vitest run tests/integration/bao-16-portefeuille.test.ts` gestionnaire débranché → « Tests 8 failed |
  1 passed (9) » ; e2e sur un build sans le bouton → « 1 failed » (attente de `[data-export="portfolio"]`).
  `bao-16-portefeuille-document.test.ts` a été écrit **après** la survie de la mutation P2 (rouge montré par la mutation).
- Vert : intégration 9 passed ; unitaire 3 passed ; `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-portefeuille.spec.ts --trace off` → 1 passed (PDF réel
  842 × 595 points, A4 paysage ; « Pilote CRM » masqué par la recherche absent du PDF et du classeur ; « 200 USD » ; aucune
  somme 1 700 ; aucun `access.denied` ; bouton absent sur « Charge partagée »). Le premier vert a révélé deux défauts
  corrigés : recherche de l'essai mal choisie, et raison « Sans objet » écrite en double.
- Voisins : `tests/e2e/portfolio.spec.ts` → 1 passed ; `tests/unit-web` du portefeuille (`ux-portefeuille-priorites` et
  autres) → 27 passed ; inventaires, accès, garde des onglets, couleurs sombres, essais BAO-16 → 19 fichiers, 441 passed
  après correction de l'e2e (la garde `onglets-projet-garde` a d'abord relevé un clic direct sur « Dépendances », libellé
  aussi présent dans la barre du projet : remplacé par « Charge partagée », onglet du portefeuille seulement).
- `npm run typecheck` sans erreur ; `npm run lint:boundaries` conformes.
- Mutations (6, toutes tuées) : P1 projets non affichés gardés (5 rouges) ; P2 montant absent écrit 0 (survie, puis 1 rouge
  avec l'essai unitaire ajouté) ; P3 sans objet écrit 0 (1 rouge) ; P4 devise du projet perdue (1) ; P5 portrait (1) ;
  P6 raison doublée (1).

Limites : synthèses écrites telles que le noyau les rend (texte déjà mis en forme) ; graphique d'avancement absent du
fichier (Demande BAO-16-D4) ; colonne météo de BAO-7 non reprise (BAO-7 après BAO-16, hors mission).

Ligne proposée pour le journal des contrats (`docs/CONTRACTS.md` § 8) : « 2026-11-20 — BAO-16 (CH-131, D-259) : ajout de
`documents.exportPortfolio` dans `documents-exports.ts` ; lecture, groupe `portfolio` ; ajout seul. »

### 2026-11-20 — session BAO-16, étape 4 (bouton « Imprimer ») — livrée sur `claude/bao-16-exports`

UC servis : **UC-15** (tableau de bord imprimé) et **UC-21** (indicateurs imprimés) ; aucun UC clos. Tableau de bord et
portefeuille seulement (D-262) : `MinutesPanel.tsx` non touché. Vérifiée après l'étape 2 (poussée en `a038d6a`).

Fichiers attribués :
- `src/renderer/components/print/PrintButton.tsx` (nouveau) : `printZone(root, win)` marque la zone
  (`data-print-active`), pose `pos-printing` sur `<html>`, appelle `window.print()`, retire la marque à `afterprint` **et**
  dans un `finally` ; `PrintButton` (`data-print="<zone>"`) ; `PrintHeading` (titre imprimé seulement).
- `src/renderer/components/print/print.css` : règles sous `@media print` **et** `html.pos-printing` seulement : reste de la
  fenêtre en `visibility: hidden` et retiré de la mise en page hors du chemin de la zone (`:has`) ; ancêtres de la zone
  libérés (`overflow`, `height`, `max-height`) ; boutons `.btn`, `[data-print-hide]` et bulles cachés dans la zone ; page
  claire et texte foncé par les jetons `--paper` / `--paper-text` et `color-scheme: light` (aucune couleur codée en dur :
  garde `ui-sombre-couleurs` verte). Règles des graphiques de BAO-6 non recopiées.
- Essais : `tests/unit-web/bao-16-imprimer.test.ts` (4, fausse fenêtre) ; `tests/e2e/bao-16-imprimer.spec.ts` (1).

Passages bornés :
- `src/renderer/features/projects/CockpitView.tsx` : le fragment qui enveloppe le tableau de bord devient
  `<div data-print-root="dashboard">` (ligne existante modifiée, autorisée par la fiche) ; ajouts : une seconde ligne
  d'import (`PrintButton`, `PrintHeading`), `PrintHeading`, `PrintButton` dans la barre de l'étape 1. Avec celle de
  l'étape 1 (`DashboardExportButton`), **deux** lignes d'import ajoutées au fichier en tout (correction de la relance 1).
- `src/renderer/features/portfolio/PortfolioPage.tsx` : un import, `PrintButton` dans la barre (onglet « Indicateurs »
  seulement) ; zone `data-print-root="portfolio"` autour de l'onglet (voir Demande BAO-16-D6 étendue).
- Guides 04 et 07 : une phrase « Imprimer » ajoutée à chaque paragraphe BAO-16.

Commandes exécutées et résultats réels :
- Rouge d'abord : `npx vitest run tests/unit-web/bao-16-imprimer.test.ts` sans `PrintButton.tsx` → « Cannot find module »,
  « Test Files 1 failed, no tests » ; e2e sur un build sans les boutons → « 1 failed » (attente de `[data-print="dashboard"]`).
- Vert : unitaire 4 passed ; `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-imprimer.spec.ts --trace off` → 1 passed. La sonde,
  sous `page.emulateMedia({ media: 'print' })`, relève pendant l'appel : `pos-printing` sur `<html>`, seule la zone demandée
  marquée, menu de l'espace `visibility: hidden`, titre imprimé « Tableau de bord — Refonte intranet » et encart « En retard »
  visibles, thème sombre : titre, encart et texte secondaire foncés (luminance < 0,1 ; texte secondaire clair à l'écran,
  > 0,3), fond clair, aucun bouton visible dans la zone, ancêtres `overflow: visible` et `max-height: none` ; après l'appel,
  marque retirée. Rendu imprimé réel par `printToPDF` sur la page marquée : **2 pages**, « Dernières modifications » (dernier
  encart) présent, ni menu, ni onglets du projet, ni « Exporter… », ni « Imprimer ». Même parcours pour le portefeuille.
  Constat d'essai : `page.emulateMedia({ media: 'screen' })` impose l'écran à `printToPDF` ; l'essai rend la main par
  `media: null`.
- Voisins e2e : `bao-16-tableau-de-bord`, `bao-16-portefeuille`, `bao-16-imprimer`, `cockpit`, `dashboard`, `portfolio`,
  `ui-sombre-contrastes`, `bao-6-graphiques` → 8 passed.
- `npx vitest run tests/unit-web tests/unit/onglets-projet-garde.test.ts tests/unit/bao-16-*.test.ts tests/integration/bao-16-*.test.ts tests/integration/documents-export-vues.test.ts`
  → 381 fichiers, 3 897 passed. `npm run typecheck` sans erreur (le code de page de l'e2e est écrit en texte : les e2e sont
  vérifiés sans la bibliothèque DOM) ; `npm run lint:boundaries` conformes.
- Mutations (6, toutes tuées) : S1 `finally` retiré (unitaire : 1 rouge) ; S2 première zone marquée au lieu de la zone
  demandée (2) ; S3 écouteur `afterprint` laissé (1) ; S4 reste de la fenêtre non caché (e2e : « hidden » attendu,
  « visible » reçu) ; S5 couleur du thème sombre gardée (e2e : survie d'abord, l'encart héritait sa couleur ; essai renforcé
  par le texte secondaire, puis luminance 0,42 reçue, rouge) ; S6 défilement des ancêtres non libéré (e2e : « auto/auto »
  reçu).

Limites et point ouvert : la **boîte d'impression réelle sous Windows** n'est pas vérifiée (aucun écran ni Windows dans la
session ; point ouvert pour le propriétaire, à la main) ; aucun défaut connu du port `src/main/**`, donc aucune Demande. Les
couleurs de ton (rouge des retards, etc.) sont imprimées en texte foncé uniforme. Les graphiques imprimés gardent les règles
de BAO-6.

État de la mission dans cette session : étapes 1, 2 et 4 livrées sur la branche (étape 3 retirée, D-259). **Non intégrées au
produit assemblé** : intégration, registre (`UC15.export-tableau-de-bord`, `UC21.export-indicateurs`, fichiers `bao16-*.ts`),
journal des contrats et `docs/STATUS.md` restent à l'orchestrateur. Questions 2 et 3 : propositions appliquées en attendant,
toujours ouvertes.

### 2026-11-20 — session BAO-16, relance 1 (réserves de la relecture indépendante, D-262) — sur `claude/bao-16-exports`

Départ : tête de `claude/bao-16-exports` à `1f9eb29`. Seuls les six points de la relance sont traités. UC : UC-15 et UC-21
(aucun UC clos).

**Décisions confirmées appliquées** (coordination, D-262) :
- **D5 acceptée — passage accordé** sur `src/renderer/features/finance/BudgetCockpitCard.tsx` : l'encart appelle
  `finance.budget` par `callIfAllowed(…, ctx.project.id)` au lieu de `call` (import de `call` remplacé par celui de
  `callIfAllowed`). Conséquence nécessaire du changement, seul autre ajout : quand `callIfAllowed` rend `null`
  (droit absent ou partiel), l'encart dit « Votre compte ne lit pas le budget de ce projet. » au lieu de rester sur
  « Chargement… » (le chargement ne finirait jamais). Rien d'autre dans ce fichier.
- **D6 acceptée — passage accordé** sur `src/renderer/features/portfolio/PortfolioPage.tsx` : l'enveloppe
  `<div data-print-root="portfolio">` autour d'`IndicatorsPanel` (avec `PrintHeading`) et la ligne
  `<IndicatorsPanel data={overview.data} onShownChange={setShownIds} />` restent telles que livrées à l'étape 4 ; fichier
  non retouché par la relance.

Fichiers modifiés :
- `src/renderer/features/finance/BudgetCockpitCard.tsx` (passage D5, ci-dessus).
- `tests/e2e/bao-16-tableau-de-bord.spec.ts` : filtre des refus de `finance.budget` retiré (dernier bloc de l'essai) :
  `expect(await deniedSince(page, seq)).toEqual([])` sur **tout** le parcours de Lou ; écran **rechargé** après
  `access.selectAccount` (sans rechargement, le tableau de bord monté sous le propriétaire restait affiché à Lou et
  l'encart n'était pas rejoué : l'essai passait sans rien prouver, constat ci-dessous) ; l'encart « Budget » doit dire
  « Votre compte ne lit pas le budget de ce projet. ».
- `src/core/documents/print-workbook.ts` : borne `PRINT_WORKBOOK_MAX_ROWS` = `PRINT_HTML_LIMITS.maxRows` (20 000 lignes de
  tableaux, même borne que le PDF, même compte : somme des lignes de tous les tableaux) ; au-delà, `VALIDATION` avant que la
  moindre partie ne soit écrite : « Export Excel impossible : 20 001 lignes, au-delà de 20 000 lignes par classeur.
  Réduisez le contenu (recherche, filtre), puis recommencez. » (nombres écrits par `toLocaleString('fr-FR')`, comme le
  message du PDF), détails `{ rows, maxRows }`.
- `src/backend/modules/documents/bao16-common.ts` : un commentaire seulement (la borne est contrôlée par `printWorkbook`
  avant l'archive et l'écriture).
- `tests/unit/bao-16-classeur.test.ts` : trois essais (borne égale à celle du PDF ; 20 000 lignes écrites et relues en
  entier ; 20 001 lignes, en un tableau ou réparties sur deux, refusées avec le message exact).
- `docs/guide/07-portefeuille.md` : ligne vide ajoutée avant « **Imprimer**, à côté… » (deux paragraphes distincts).
- Cette fiche : D5 et D6 marquées acceptées ; Question 3 marquée « sans objet dans cette mission » (texte gardé) ; deux
  corrections du journal (ci-dessous).

Corrections du journal :
- Étape 1, rouge de l'intégration : « 10 failed | 1 passed (11) » comptait **onze** essais ; le douzième, « lecture
  partielle servie par `items.list` (copie partielle) », a été ajouté après ce rouge (déduction vérifiée : il appelle
  `exportDashboard` directement, donc reste vert quand le gestionnaire est débranché ; le rouge refait en relance 1 donne
  « 10 failed | 2 passed (12) », les deux verts étant cet essai et « opérations forgées », qui attend un refus quel qu'il
  soit). Son rouge propre est donné par une mutation (budget lu sans être demandé : il tombe, ci-dessous).
- `CockpitView.tsx` : **deux** lignes d'import ajoutées (`DashboardExportButton` à l'étape 1, `PrintButton` /
  `PrintHeading` à l'étape 4), et non une ; le passage borné disait « un import ».

Constat vérifié (hors BAO-16, pour la coordination) : après `access.selectAccount` **sans** rechargement, le tableau de
bord déjà monté garde les montants du budget lus sous le compte précédent (l'encart ne se recharge que sur le projet ou
une écriture qui le concerne) ; l'ancien e2e passait d'ailleurs sans filtre pour cette raison. Ce n'est pas corrigé ici
(hors des six points) ; noté pour le titulaire de l'écran du projet.

Commandes exécutées et résultats réels (conteneur neuf : `npm ci` d'abord) :
- Rouge d'abord, e2e : filtre retiré, encart encore sur `call`, `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts --trace off` →
  sans rechargement : **1 passed** (essai sans preuve, voir constat) ; avec rechargement : **1 failed**, refus reçus
  `["finance.budget"]` au lieu de `[]` ; avec l'assertion de l'encart : **1 failed** (« Votre compte ne lit pas le budget
  de ce projet. » attendu, montants du budget reçus).
- Rouge d'abord, unitaire : `npx vitest run tests/unit/bao-16-classeur.test.ts` → « Tests 2 failed | 8 passed (10) »
  (`PRINT_WORKBOOK_MAX_ROWS` absent ; aucun refus à 20 001).
- Vert : même unitaire → 10 passed (après alignement de l'attente sur les espaces fines U+202F de `toLocaleString`) ;
  e2e `bao-16-tableau-de-bord.spec.ts` → 1 passed ; e2e voisins `bao-16-tableau-de-bord`, `bao-16-portefeuille`,
  `bao-16-imprimer`, `risks`, `cockpit`, `dashboard`, `finance`, `bao8-budget-complet` → **10 passed**.
- `npx vitest run tests/unit-web/bao-6-graphiques.test.ts tests/unit-web/bao-16-imprimer.test.ts tests/unit/bao-16-*.test.ts
  tests/integration/bao-16-*.test.ts tests/unit/onglets-projet-garde.test.ts tests/unit/formats-mission3-relance2.test.ts
  tests/integration/documents-export-vues.test.ts` → 9 fichiers, 118 passed (garde des onglets comprise).
- `npx vitest run tests/unit-web tests/unit/bao8-prevision.test.ts tests/unit/schemas-t2-garde-paquets.test.ts` → 377
  fichiers, 3 881 passed, **1 failed** : `ui-sombre-clair-identique` (« la base est lisible (historique git présent) ») ;
  **déjà rouge sans mes changements** (`git stash` : même échec) : le commit de base n'est pas dans ce clone peu profond ;
  hors BAO-16.
- `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. »
- Intégration, rouge refait : gestionnaire débranché (`index.ts` l. 201 commentée, remise ensuite) → « 10 failed | 2 passed
  (12) ».

Mutations (6, toutes tuées) :
- R1 `count >= 20 000` au lieu de `>` : 1 rouge (20 000 lignes refusées).
- R2 lignes du premier tableau seulement : 1 rouge (10 000 + 10 001 acceptées).
- R3 borne 50 000 au lieu de celle du PDF : 2 rouges.
- R4 message sans « Réduisez le contenu (recherche, filtre), puis recommencez. » : 1 rouge.
- R5 encart : branche « pas de droit » retirée : e2e 1 failed (« Chargement… » reçu).
- R6 budget lu même sans être demandé (`bao16-dashboard.ts` l. 39) : intégration 4 failed | 8 passed (12), dont « lecture
  partielle ».
- La version d'origine de l'encart (`call`) est elle-même le rouge de l'e2e (`["finance.budget"]`).

Limites : la borne du classeur compte les lignes de tableaux comme le PDF (titre, intitulés et lignes vides non comptés) ;
le portefeuille (≤ 5 000 projets) ne l'atteint pas, le tableau de bord seulement avec un très grand projet. Vérification à
la main sous Windows : toujours non faite (point ouvert du propriétaire). **Non intégré au produit assemblé** : intégration,
registre, journal des contrats et `docs/STATUS.md` restent à l'orchestrateur. Question 2 toujours ouverte (proposition
appliquée en attendant).
