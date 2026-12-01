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

## Relance D-264 (moment A du 2026-11-20)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `integ-g54` (produit assemblé de la vague D-262,
non poussé), où les étapes 1, 2 et 4 et la relance 1 de BAO-16 sont présentes. Rien n'est construit ici.

**Décision citée (D-264, mot pour mot)** : Exports (BAO-16) : contenu du tableau de bord exporté : « La disposition choisie ».
Ligne « À faire » de D-264 : « BAO-16 (export selon la disposition choisie) ». La question 2 de cette fiche est donc
**répondue** ; sa « proposition appliquée en attendant » (encarts de base seulement) est remplacée par cette relance.

**UC** : UC-15 (tableau de bord du projet en PDF et en Excel) ; aucun UC clos. **Niveau proposé : N1, Opus 5.5, effort
moyen** — même nature que l'étape 1 (lecture par le serveur sous les droits du compte, aucun droit nouveau, aucune donnée
personnelle nouvelle ; la disposition lue est celle du compte qui exporte).

**Ce qui change dans le produit (comportement attendu, vérifiable)**

1. Le fichier (PDF et `.xlsx`) suit **la disposition que la personne voit** : mêmes encarts, **même ordre**, encarts **masqués
   absents**, encarts **ajoutés** présents, y compris les **listes de vues** d'un tableau de bord composé par la méthode
   (`kind: 'view'`, avec leur libellé, leur filtre par catégorie d'état ; liste **entière**, l'écran n'en montre que les
   premières). Sans disposition personnelle : la disposition de la méthode (composée ou par défaut), dans son ordre.
2. **Lue avec ses droits** : le serveur ne croit pas l'écran. Il lit la disposition du compte qui exporte par
   `ctx.app.call('ui.getPreferences')` (méthode « toujours permise », propre au compte, `catalog.ts` l. 908 ; elle rend aussi la
   disposition gardée sur le poste, `ui/service.ts` l. 101-119), entrée `dashboard:<clé de la méthode>` ; il applique la règle
   unique `applyOverlay` (`src/core/ui/dashboard.ts` l. 35-57) aux identifiants `composedCardIds` (l. 11-21) ou à ceux de la
   composition par défaut donnée par **la règle unique du point 2 bis**. Les éléments viennent de `items.list`
   sous les droits ; une liste de vue est calculée par `viewCardEntries` (`src/core/domain/cockpit.ts` l. 81) sur ces seuls
   éléments. Un encart facultatif (jalon, Budget, Risques, Propositions, Dernières modifications) n'est lu que si l'écran l'a
   demandé, et l'écran ne le demande que si `permissionFor` rend `'yes'` (aucun refus inscrit au Journal, piège D-257).
   L'écran ne met dans `sections` **que les encarts affichés** par la disposition (un encart masqué n'est jamais demandé, donc
   jamais lu). *(Orchestrateur, moment A, D-264, après relecture.)*
2 bis. **Une seule règle pour la composition par défaut** (décision de la coordination, constat bloquant de la relecture) *(Orchestrateur, moment A, D-264, après relecture.)* :
   aujourd'hui l'ordre et la présence des encarts par défaut diffèrent entre l'écran (`cockpitCards()` trié par rang,
   `src/renderer/features/registry.ts` l. 93-95 : Météo 5, Risques 20, Budget 30, Marchés et achats 34, Documents 40 ; « Documents à
   examiner » présent seulement si la méthode a un type Document ou si `ctx.moduleData.documents`, `features/documents/index.tsx`
   l. 41) et `defaultDashboard` (`MODULE_DASHBOARD_CARDS`, `src/core/domain/dashboard.ts` l. 30-39 : Risques, Budget, Documents,
   Météo, Marchés ; Documents toujours là, `anyMethod`). La relance pose **une seule règle dans le noyau**
   (`src/core/domain/dashboard.ts`) : même ordre que les rangs de l'écran, présence de « Documents à examiner » selon
   `moduleData` (comme l'écran), appelée par `CockpitView.tsx` (l. 456-464) **et** par `dashboardExportPlan` (le serveur passe le
   `moduleData` de `projects.get`, déjà lu par `bao16-dashboard.ts` l. 22). Passages bornés accordés à BAO-16 sur ces deux fichiers
   (fonction `UC15.cockpit`, COORD) : voir plus bas.
3. **Encarts repris** : les sept encarts de base (déjà), « À vérifier » (`cockpit.warnings`, calcul pur, aucune lecture de plus),
   « Propositions à valider » (`proposals.list`, si permis), « Dernières modifications » (`history.list`, si permis, **bornée à 8** comme l'écran, `CockpitView.tsx` l. 268 : `limit: 8` *(Orchestrateur, moment A, D-264, après relecture.)* ; la phrase de
   l'écran, `describeProjectEvent`, est dans `src/renderer/features/projects/history-text.ts` l. 214, que le serveur ne peut pas
   importer : le fichier écrit le résumé de l'événement, le libellé de son action (`src/core/journal/action-labels.ts`), la date et
   l'auteur ; écart avec l'écran dit en limite), Budget et Risques (déjà), listes de vues. **Tous les encarts sont repris** (D-265, « Attendre que tout y soit ») :
   « Documents à examiner », « Météo du projet », « Marchés et achats » et le graphique du budget arrivent par les étapes E2 à E5
   ci-dessous ; la relance « disposition choisie » n'est **intégrée qu'une fois toutes les étapes faites**. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
4. **Rien d'omis à la livraison** : le champ `omitted` du résultat reste, **vide** pour tous les encarts connus ; il ne sert qu'à un
   encart de module ajouté plus tard par un autre chantier sans lecture pour l'export (alors nommé à l'écran et dans le fichier,
   proposition prudente). Le **graphique du budget** est dans le PDF (étape E5) ; dans le classeur `.xlsx`, ses valeurs sont un
   tableau (une feuille, aucune image : `minimalWorkbook`). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
5. Le bouton « Imprimer » (étape 4) n'est pas changé : il imprime déjà l'écran, donc la disposition choisie.

**Étapes de la relance (D-265)** — chacune vérifiable seule (essais rouges puis verts, sur la branche), mais **l'export « disposition
choisie » n'est intégré qu'à la fin, toutes ensemble** ; d'ici là, l'export de l'étape 1 reste celui du produit. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

- **E1 — disposition, règle unique, encarts de base, « À vérifier », Propositions, Dernières modifications, Budget, Risques, listes
  de vues** (points 1 à 3 ; N1).
- **E2 — « Documents à examiner »** (N1, BAO-16 seul) : lecture `ctx.app.call('documents.list', …)` sous les droits (même module
  `documents` que l'export), signal par la règle du noyau `documentReviewSignal` (`src/core/documents/columns.ts` l. 36, déjà employée
  par l'encart, `DocumentsCockpitCard.tsx` l. 31-34), liste entière ; demandé dans `sections` seulement si `permissionFor('documents.list')`
  rend `'yes'`. Essais : document validé avec une version plus récente à examiner, copie de travail modifiée, compte sans droit.
- **E3 — « Météo du projet »** (N1) : lecture `report.latest` sous les droits ; tableau dans `dashboard-print.ts`. **Demande
  BAO-16-R2** (BAO-7) : fournir dans le noyau le texte de la météo que l'encart montre (aujourd'hui `WeatherTag`, écran,
  `ReportsCockpitCard.tsx` l. 12) pour que le fichier et l'écran disent la même chose (CH-12), ou accorder un passage sur
  `dashboard-print.ts` (voir « Demandes »).
- **Section « Répartition des cartes du tableau » : hors de la relance** (option b, B6). **Lecture d'ORCH, à corriger par le
  propriétaire s'il l'entend autrement** : cette section (`BoardSpreadSection`, montée **sous** les encarts par `CockpitView.tsx`
  l. 555, hors de la disposition) **n'est pas un encart** ; la question D-265 nommait quatre encarts (Documents à examiner, Météo,
  Marchés et achats, graphique du budget). Elle reste hors de l'export ; le guide le dit en limite ; la boîte de l'export n'en parle
  pas (`omitted` ne porte que des encarts et reste vide). *(Orchestrateur, moment A, D-265, contre-relecture.)*
- **E4 — « Marchés et achats »** (N1) : lecture `procurement.summary` sous les droits, chiffres par les aides du noyau de BAO-10
  (`src/core/procurement/screen.ts`, par exemple `openContractsTotal` l. 15) ; **Demande BAO-16-R3** à BAO-10 si l'encart calcule
  quelque chose à l'écran qui n'est pas dans le noyau.
- **E5 — graphique du budget dans le PDF** (**N3, Fable 5.2**, exécutée par une session de niveau 3 : une image entre dans le PDF
  par le chemin d'impression ; m9). *(Orchestrateur, moment A, D-265, après relecture.)* Forme
  proposée : une **figure « graphique »** dans `PrintDocument` (ancienne Demande BAO-16-D4, **devenue l'étape E5**), à côté de la figure « schéma » de SCHEMAS :
  l'appelant passe un **modèle de graphique validé** (séries bornées, nombres finis, libellés courts, tons d'une liste fermée), jamais
  du SVG ; `printHtml` le revalide et appelle **un écrivain SVG du noyau** (nouveau, sur le modèle de `src/core/diagrams/svg-writer.ts` :
  `escapeXml`, attributs entre guillemets doubles, aucun `<script>`, `foreignObject`, `href`, `url(…)`, palette fixe), suivi du
  **tableau de valeurs équivalent**. La politique `PRINT_CSP` (`print-html.ts` l. 58 : `img-src 'none'`, `script-src 'none'`,
  `default-src 'none'`) **le permet sans faille connue** : le SVG est écrit en ligne dans le document, comme les schémas
  (`print-html.ts` l. 146-148), sans ressource chargée. Le modèle du graphique du budget est aujourd'hui calculé à l'écran
  (`budgetCockpitChartModel`, `src/renderer/features/finance/BudgetCockpitChart.tsx` l. 9). **BAO-16 définit le type du modèle et sa
  validation** dans `src/core/documents/chart-svg.ts` (m-a) ; la **Demande BAO-16-R4**, exécutée par BAO-16 sous le passage CH-146, accordé par la coordination (titulaire de
  `UC18.graphiques`, BAO-6 clos), ne fait que déplacer `budgetCockpitChartModel` dans le noyau pour qu'il remplisse ce type ; jamais
  recopié. *(Orchestrateur, moment A, D-265, contre-relecture.)* `print-html.ts` est sous le jeton CH-131 : l'étape E5 prend son tour.
  Essais : modèle invalide refusé (nombre infini, libellé avec balise, ton inconnu), SVG sans `<script>` ni `href`, PDF produit qui
  commence par `%PDF-`, tableau équivalent présent, borne du nombre de figures.
- **Intégration ensemble** : E1 à E5 sur la même branche ; moment C une seule fois, quand les cinq sont vertes ; e2e final sur un
  projet qui montre tous les encarts (méthode avec budget, risques, documents, météo, marchés) ; la section « Répartition des cartes
  du tableau » n'en fait pas partie. *(Orchestrateur, moment A, D-265, contre-relecture.)*
- **Étape future, non lancée — « Répartition des cartes du tableau » dans l'export** : il faudrait d'abord déplacer dans le noyau
  l'assemblage des colonnes du tableau (`src/renderer/features/projects/views/board-columns-view.ts`, filtre commun des vues, choix
  d'affichage propres à chaque personne), pour que le serveur rende la même répartition que l'écran ; à ouvrir par une fiche à part,
  avec son propre moment A. *(Orchestrateur, moment A, D-265, contre-relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Fichiers attribués et passages bornés de la relance** (lignes vérifiées dans `integ-g54`)

- `src/core/documents/dashboard-print.ts` (fichier du chantier) : en-tête l. 6-12 (« Les listes de vues … et la disposition
  personnelle ne sont pas reprises ») corrigé ; `dashboardPrintDocument` l. 97-116 : les tableaux sont produits **dans l'ordre
  d'une liste d'encarts reçue** (identifiants `builtin:…`, `module:…`, `view:…#n`) au lieu de l'ordre fixe l. 104-114 ; une aide
  pure nouvelle dans ce fichier, `dashboardExportPlan(def, overlay, methodVersion, sections)` → `{ cards, omitted }`, **seule règle**
  appelée par le serveur et par l'écran (CH-12) ; tableaux nouveaux « À vérifier », « Propositions à valider », « Dernières
  modifications », une liste de vue (colonnes de `ENTRY_COLUMNS`) ; après D-265 : « Documents à examiner » (E2), « Météo du projet »
  (E3), « Marchés et achats » (E4), la figure du graphique du budget (E5) ; **pas** la section « Répartition des cartes du tableau »
  (hors relance, B6). *(Orchestrateur, moment A, D-265, contre-relecture.)* Rien d'autre. *(Orchestrateur, moment A, D-265, après relecture.)*
- `src/backend/modules/documents/bao16-dashboard.ts` (fichier du chantier) : l. 20-40 : lecture de la disposition par
  `ctx.app.call('ui.getPreferences')`, plan par `dashboardExportPlan`, lectures facultatives nouvelles (`proposals.list`,
  `history.list`, `documents.list`, `report.latest`, `procurement.summary`) seulement si demandées dans `sections`. *(Orchestrateur, moment A, D-265, après relecture.)* Rien d'autre (cible, écriture, PDF inchangés).
- `src/core/contracts/api/documents-exports.ts` (fichier du chantier ; **jeton CH-131** : ce fichier fait partie des ajouts au
  contrat des documents, voir « Contrats ») : `DASHBOARD_EXPORT_SECTIONS` l. 28 reçoit `'proposals'`, `'activity'`, `'documents'`,
  `'weather'`, `'procurement'` et `'budgetChart'` (D-265) ; le résultat `'documents.exportDashboard'` l. 78 devient
  `ScreenExportResult & { omitted: { label: string; reason: string }[] }` (vide pour tout encart connu) ; commentaire
  l. 37-43 corrigé. Forme des paramètres inchangée sinon (aucun champ « disposition » envoyé par l'écran).
- `src/renderer/components/print/DashboardExportButton.tsx` (fichier du chantier) : `OPTIONAL` l. 16-20 reçoit Propositions
  (`proposals.list`), Dernières modifications (`history.list`), Documents à examiner (`documents.list`), Météo (`report.latest`),
  Marchés et achats (`procurement.summary`) et le graphique du budget (avec `finance.budget`), chacun demandé seulement s'il est
  affiché et permis ; `intro` et `notes` l. 35-37 remplacés par la liste des encarts que le fichier reprend (calculée par
  `dashboardExportPlan`, disposition lue par `usePrefs`) ; **plus aucune mention d'« encarts non repris »** (D-265). Rien d'autre. *(Orchestrateur, moment A, D-265, après relecture.)*
- `docs/guide/04-projets-vues.md` (partagé, sous-section du chantier) : **passage** sur la seule phrase « Limites : les listes de
  vues ajoutées … ne sont pas reprises ; les graphiques ne sont pas dans le fichier. » (l. 1213-1215), réécrite (disposition suivie, tous les
  encarts repris, graphique du budget dans le PDF, valeurs en tableau dans le classeur ; **aucune** mention d'« encarts non
  repris » ; **limite** : la section « Répartition des cartes du tableau » n'est pas dans le fichier *(Orchestrateur, moment A, D-265, contre-relecture.)*). Rien d'autre. *(Orchestrateur, moment A, D-265, après relecture.)*
- `src/core/domain/dashboard.ts` (fonction `UC15.cockpit`, COORD ; **passage borné accordé à BAO-16**) *(Orchestrateur, moment A, D-264, après relecture.)* : rang de chaque
  encart de module dans `MODULE_DASHBOARD_CARDS` (l. 30-39 : un champ `order` repris des rangs de l'écran, 5, 20, 30, 34, 40, et
  liste rangée dans cet ordre) ; une fonction nouvelle de composition par défaut d'un **projet** (méthode et `moduleData`) :
  encarts de base, encarts de modules dans l'ordre des rangs, Documents selon le type Document ou `moduleData.documents`, puis
  « À vérifier », « Propositions », « Dernières modifications » ; `defaultDashboard` (l. 66-71, point de départ du Studio, sans projet)
  emploie le même ordre. Rien d'autre. Essais à rejouer : `tests/unit/dashboard.test.ts`, écrans du Studio (`DashboardEditor.tsx`,
  `MethodViewer.tsx`), e2e `cockpit.spec.ts`, `dashboard.spec.ts`.
- `src/renderer/features/projects/CockpitView.tsx` (COORD, **passage borné accordé à BAO-16**) *(Orchestrateur, moment A, D-264, après relecture.)* : la liste par défaut
  l. 456-464 (encarts de base, `moduleCards`, puis `alertes`, `propositions`, `activite`) est remplacée par l'appel à la règle du
  noyau, rendue avec les encarts de `cockpitCards()` par leur clé ; et l'import. Rien d'autre (rendu, personnalisation, encarts
  inchangés). Un essai vérifie que les rangs du noyau et ceux des modules d'écran (`order` de leurs `cockpitCards`) sont les mêmes.
- `src/core/ui/dashboard.ts`, `src/core/domain/cockpit.ts`, `src/core/documents/columns.ts` (`documentReviewSignal`),
  `src/core/procurement/screen.ts` : **lecture seule** (importés) ; `groupCards` et `BoardSpreadSection.tsx` retirés (section hors
  relance, B6) *(Orchestrateur, moment A, D-265, contre-relecture.)*. *(Orchestrateur, moment A, D-265, après relecture.)*
- **E5** — `src/core/documents/chart-svg.ts` (**nouveau, fichier de BAO-16**, hors de `src/core/diagrams/**` tenu par SCHEMAS et
  TABLEAU-BLANC, CH-141) : **type** du modèle neutre du graphique et sa **validation** stricte (BAO-16 en est le titulaire, m-a *(Orchestrateur, moment A, D-265, contre-relecture.)*) et écrivain SVG unique (`escapeXml`, attributs entre
  guillemets doubles, aucun `<script>`, `foreignObject`, `href`, `url(…)`, palette fixe). `src/core/documents/print-html.ts`
  (**passage borné sous le jeton CH-131**, chemin prévu pour la figure imprimable) : `PrintDocument` reçoit une figure nouvelle
  (`PrintFigure` l. 42-45 devient une union « schéma » | « graphique », le champ `figures` l. 38 inchangé) ; dans la boucle des
  figures (l. 132-153), la branche « graphique » revalide le modèle et appelle `chart-svg.ts`, puis écrit le tableau équivalent.
  Rien d'autre (`PRINT_CSP` l. 58 inchangée). **Session de niveau 3 (Fable 5.2)** pour E5 (m9). *(Orchestrateur, moment A, D-265, après relecture.)*

**Contrats partagés touchés et titulaire** : `documents-exports.ts` (branché dans `documents.ts` par `...documentsExportsParams`
et `extends DocumentsExportsResults` : **aucune ligne de `documents.ts` à changer**) ; **E5** : `print-html.ts` (`PrintDocument`,
`PrintFigure` : figure « graphique » ajoutée), sous le même jeton CH-131. *(Orchestrateur, moment A, D-265, après relecture.)* CH-131 nomme `documents-exports.ts` parmi les
ajouts au contrat des documents : BAO-16 en était titulaire pendant D-262, « ensuite, un seul à la fois et dans cet ordre :
BAO-13 étape 2, BAO-14 étape 4, TABLEAU-BLANC ». **Demande R-1** : la coordination rend le jeton à BAO-16 pour cette relance
**avant** que BAO-13 étape 2 le prenne (ou l'insère à son rang si BAO-13 l'a déjà pris : la relance attend alors la fin de celui
qui le tient). Journal des contrats (§ 8) : une ligne écrite par la session au journal de cette fiche.

**Essais rouges d'abord**

- Unitaires (`tests/unit/bao-16-*.test.ts`) : `dashboardExportPlan` — sans disposition : ordre de la méthode ; disposition qui
  masque « Blocages » et met « Retards » en tête : tableau « Blocages » absent, « En retard » premier ; méthode composée avec une
  liste de vue (`view:iterations#1`, filtre `active`) : tableau au libellé de l'encart, éléments ouverts seulement ; encart de
  encart de module connu → **jamais** dans `omitted` ; encart de module inconnu (essai factice) → dans `omitted` avec son nom ; disposition qui cite un encart retiré par la méthode : ignoré (règle
  `applyOverlay`) ; mutation : ordre fixe rétabli, masqué gardé, `omitted` vide.
- Unitaires de la règle par défaut (`tests/unit/bao-16-*.test.ts`), rouges aujourd'hui : ordre Météo, Risques, Budget, Marchés
  et achats, Documents ; Documents absent sans type Document ni `moduleData.documents`, présent avec l'un des deux ; rangs du noyau
  égaux aux `order` des `cockpitCards` des modules d'écran.
- Unit-web (`tests/unit-web/bao-16-*.test.tsx`) : l'écran (`CockpitView.tsx`) et `dashboardExportPlan` rendent **les mêmes
  identifiants dans le même ordre** pour les méthodes fournies d'office et `pret.hybride@1.0.0`, avec et sans `moduleData.documents` ;
  un encart masqué n'est pas mis dans `sections` ; « Dernières modifications » : 8 lignes au plus. *(Orchestrateur, moment A, D-264, après relecture.)*
- **E3 et E4** (intégration) : météo lue par `report.latest` (point publié : texte et date ; sans point : phrase ; compte sans droit :
  section non demandée, aucun refus) ; marchés lus par `procurement.summary` (mêmes chiffres que l'encart ; méthode sans bloc
  `modules.procurement` : section absente) ; **E2** : document à examiner listé, compte sans droit sans refus. *(Essais d'E6 retirés :
  Orchestrateur, moment A, D-265, contre-relecture.)*
- **E5** (unitaires, `tests/unit/bao-16-*.test.ts`) : modèle invalide refusé (nombre infini, série vide, ton inconnu, libellé trop
  long) ; **échappement** des libellés contenant `&`, `<`, `"`, `'` et `]]>` (relus échappés, jamais en balise) ; SVG sans
  `<script>`, `foreignObject`, `href`, `url(` ; tableau équivalent présent ; borne du nombre de figures ; intégration : PDF qui
  commence par `%PDF-`. *(Orchestrateur, moment A, D-265, après relecture.)*
- Intégration (`tests/integration/bao-16-tableau-de-bord.test.ts`) : la disposition est celle du **compte qui exporte** (deux
  comptes, deux dispositions, deux fichiers différents) ; disposition gardée sur le poste (`ui.setStationPreferences`) suivie ;
  liste de vue d'un compte limité à un type : aucun élément d'un autre type ; `proposals` non demandé → aucun appel
  `proposals.list` ; aucun `access.denied` au Journal.
- E2E sur le produit construit (`tests/e2e/bao-16-tableau-de-bord.spec.ts`) : « Personnaliser le tableau de bord », masquer un
  encart et en déplacer un, puis « Exporter… » en Excel : le classeur relu suit l'ordre et n'a pas l'encart masqué ; sur un
  projet qui montre **tous** les encarts (budget, risques, documents, météo, marchés) : **tous présents** (la section « Répartition
  des cartes du tableau » n'est pas attendue *(Orchestrateur, moment A, D-265, contre-relecture.)*)
  dans le fichier, `omitted` **vide**, PDF avec la figure du graphique *(Orchestrateur, moment A, D-265, après relecture.)* ; méthode avec liste de vue (ex. `pret.hybride`, encart « Itération en cours ») :
  tableau présent ; compte sans droit sur le budget : aucun refus pendant le parcours.
- Deux postes : **sans objet** (aucune donnée nouvelle ; la disposition est une donnée existante de `ui_preferences`, déjà
  répliquée ou gardée sur le poste selon `writesTo`).

**Export anonymisé et rejeu** : aucune table, aucune colonne, aucune écriture nouvelle (lecture seule, méthode non captée) :
rien dans `anonymize.ts`, `sav-anon-inventaire.test.ts`, `sync/service.ts`, `recovery-fields.ts`.

**Chevauchements**

- **CH-131** (contrat des documents) : voir « Contrats » ; seul point d'ordre de la relance.
- **BAO-7** : « Météo du projet » entre à l'étape E3 (lecture par BAO-16) ; Demande BAO-16-R2 pour le texte de la météo dans le
  noyau. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **BAO-10** (« Marchés et achats ») : étape E4 (Demande BAO-16-R3 si besoin).
- **Coordination** (modèle du graphique du budget, `UC18.graphiques`) : étape E5, Demande BAO-16-R4 exécutée par BAO-16 sous le passage CH-146, accordé par la coordination *(Orchestrateur, moment A, D-265, contre-relecture.)* ; **CH-131** : E5 prend le tour sur `print-html.ts`. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **Méthodes de la bibliothèque** (relance 5, fiche `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`) *(Orchestrateur, moment A, D-265, renommage de la fiche.)* : la vue renommée « Registre des documents » n'est pas un encart du tableau de bord d'hybride
  1.0.0 ; aucun recoupement de fichier. Les essais e2e qui emploient `pret.hybride` lisent la 1.0.0 (import direct).
- BAO-24, BAO-4, BAO-9, BAO-22 : aucun fichier commun.

**Questions nouvelles au propriétaire**

4. **Répondue (D-265, 2026-11-20, par bouton, mot pour mot)** : « Attendre que tout y soit » (texte : « On ne livre l'export qu'une
   fois tous les encarts repris. »). Appliqué : étapes E1 à E5 (les **quatre encarts** nommés compris), intégrées ensemble ; la section « Répartition des cartes du
   tableau », qui n'est pas un encart, reste hors de l'export (lecture d'ORCH, à corriger par le propriétaire s'il l'entend
   autrement). *(Orchestrateur, moment A, D-265, contre-relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

## Relance D-267 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`. Rien n'est construit ici. Relance 6 de
BAO-16 : demandes D12, D9, D10 et D11 de cette fiche. **Niveau 1, Opus 5.5, effort moyen.** *(Orchestrateur, moment A, D-267.)*

**Décisions citées (D-267, mot pour mot)**

- Réponse 1 du propriétaire, à « Les libellés saisis ou collés (titres de graphiques, noms de colonnes, textes collés dans un
  tableau) doivent-ils accepter les emoji composés ? » : « Oui, entre deux emoji (Recommandé) ».
- Lecture d'ORCH (1), à corriger par le propriétaire s'il l'entend autrement : « le caractère de jonction (ZWJ) n'est admis
  qu'entre deux pictogrammes et un sélecteur de variante juste après un pictogramme ; les autres caractères invisibles et les
  marques de sens d'écriture restent refusés partout ».

**UC** : UC-15 (tableau de bord et son export), UC-18 (graphiques) ; aucun UC clos. *(Orchestrateur, moment A, D-267.)*

### D12 — une seule aide des caractères invisibles (`TECH.normalisation-texte`, CH-12)

Ce qui est demandé (vérifié sur `2b85a2cd`) *(Orchestrateur, moment A, D-267.)* :

- Créer **une seule** aide exportée `hasInvisibleChar(text)` (ou un nom voisin) dans `src/core/domain/text.ts`. C'est la règle
  commune `TECH.normalisation-texte` : R est clos, la zone est passée à COORD, et la coordination accorde le passage à BAO-16
  (CH-149). *(Orchestrateur, moment A, D-267.)*
- Elle refuse : les contrôles C0 et C1, sauf la tabulation et les sauts de ligne là où l'appelant les permet (option) ; U+2028 et
  U+2029 ; les marques et isolats de direction (U+061C, U+200E, U+200F, U+202A à U+202E, U+2066 à U+2069) ;
  `\p{Default_Ignorable_Code_Point}` ; les non-caractères (U+FDD0 à U+FDEF et les deux derniers points de chaque plan, dont U+FFFE,
  U+FFFF) ; les demi-paires isolées. *(Orchestrateur, moment A, D-267.)*
- **Règle des emoji (D-267, réponse 1 et lecture 1)** : U+200D (ZWJ) n'est admis qu'**entre deux pictogrammes**
  (`\p{Extended_Pictographic}`) ; **proposition d'ORCH** pour les emoji courants : entre le premier pictogramme et le ZWJ, seuls un sélecteur de variante ou un modificateur de teinte (U+1F3FB à U+1F3FF) sont admis (ex. « cœur rouge » U+2764 U+FE0F au milieu d'une suite) ; un
  sélecteur de variante (U+FE0E, U+FE0F) n'est admis que **juste après un pictogramme**. Tout autre emploi est refusé (ZWJ au
  début, à la fin, entre deux lettres ; sélecteur après une lettre). U+200C (ZWNJ) et les autres sélecteurs de variante restent
  refusés. *(Orchestrateur, moment A, D-267.)*
- `src/core/documents/chart-svg.ts` importe l'aide et retire sa liste `INVISIBLE` (l. 109, commentaire l. 102-108). Le refus de
  `label()` (l. 116-117) garde sa phrase (« caractère invisible ou de sens d'écriture »). Effet voulu : un titre de graphique qui
  contient un emoji composé est désormais admis. *(Orchestrateur, moment A, D-267.)*
- `src/core/contracts/capture.ts` (`INVISIBLE_IN_NAME` l. 164, `withoutInvisibleChars` l. 180) reste **figé** : on s'en inspire,
  on n'y touche pas. *(Orchestrateur, moment A, D-267.)*

**Copies listées pour une migration ultérieure, une par une — à ne pas toucher dans cette relance** (lignes vérifiées)
*(Orchestrateur, moment A, D-267.)* :

| Fichier | Liste locale |
|---|---|
| `src/core/domain/board-print.ts` | `CONTROL_CHARS` l. 39 (exportée, importée par `chart-svg.ts` l. 29) |
| `src/core/domain/project-relay.ts` | `CONTROL_OR_DIRECTION` l. 23, `DIRECTION_AND_C1` l. 24 |
| `src/core/domain/board-paste.ts` | `CONTROL` l. 20, `INVISIBLE` l. 22 |
| `src/core/documents/xml.ts` | `XML10_FORBIDDEN` l. 150, contrôle par point de code l. 190 |
| `src/backend/modules/backup/schedule.ts` | `INVISIBLE` l. 186, `CONTROL_OR_RESERVED` l. 278 |
| `src/core/domain/automation-rules.ts` | `FORBIDDEN_IN_NAME` l. 21 |
| `src/core/domain/checklist-cases.ts` | `CONTROL` l. 12 |
| `src/core/domain/checklist-lists.ts` | `CONTROL` l. 16 |
| `src/core/domain/rich-text.ts` | `CONTROLS` l. 23 |
| `src/core/domain/rich-text-links.ts` | `FORBIDDEN_RAW` l. 30 |
| `src/core/domain/project-file.ts` | `NOT_DISPLAYED` l. 205, `LISTABLE_FORBIDDEN` l. 221 |
| `src/backend/util/ancestry.ts` | `ESCAPED_IN_MESSAGE` l. 17 |
| `src/core/extensions/panel.ts` | `forbiddenChar` l. 21-27 (par point de code) |
| `src/backend/modules/providers/answer.ts` | expression l. 52 |

Trouvée en plus, non citée par la demande, à ajouter à cette liste : `src/backend/workspace/layout.ts` (`IGNORABLE_CODE_POINTS`
l. 38). Chaque migration est un passage à part, accordé par la coordination ; certaines copies **retirent** au lieu de refuser
(`board-paste.ts`, `board-print.ts`, `answer.ts`) : l'aide ne les remplace qu'avec une aide « sans » écrite le même jour.
*(Orchestrateur, moment A, D-267.)*

**Essai nouveau** : `tests/unit/texte-invisibles.test.ts` — chaque famille refusée (un cas par famille), tabulation et saut de
ligne admis seulement avec l'option, U+1F468 U+200D U+1F469 U+200D U+1F467 (famille) et U+2764 U+FE0F (cœur rouge) admis, « a » U+200D « b » (ZWJ entre lettres), ZWJ au début et à la fin, « a » U+FE0F
(sélecteur après une lettre), U+200C, U+FFFE, demi-paire seule refusés ; puis `chart-svg.ts` : titre avec emoji composé admis,
titre avec U+202E refusé. *(Orchestrateur, moment A, D-267.)*

### D9 — encart « Risques principaux » par `callIfAllowed`

- `src/renderer/features/risks/RisksCockpitCard.tsx` (chemin vérifié) l. 6 et 17 appelle `risks.register` par `call` : passer par
  `callIfAllowed` (`src/renderer/components/permissions.ts` l. 80), comme `BudgetCockpitCard.tsx` l. 18-26, avec une phrase pour
  `null` : « Votre compte ne lit pas les risques de ce projet. » (même phrase que l'export, `dashboard-print.ts` l. 348).
  Passage sur la zone `UC15.encarts-risques-budget` (E clos, donc COORD) : CH-150. *(Orchestrateur, moment A, D-267.)*
- Ensuite retirer `'risks'` donné à Lou dans `tests/e2e/bao-16-tableau-de-bord.spec.ts` (l. 189) et son commentaire (l. 187-188)
  : le parcours de Lou ne doit plus compter aucun refus `risks.register`. *(Orchestrateur, moment A, D-267.)*

### D10 — l'écran du graphique importe les règles du noyau

- `src/renderer/components/chart/model.ts` importe de `src/core/documents/chart-svg.ts` : `chartValueText` (l. 177), `CHART_MISSING`
  (l. 189), `ChartTone` (l. 36) et `ChartUnit` (l. 39), au lieu de les recopier (`ChartTone` l. 14, `ChartUnit` l. 17, `valueText`
  l. 54-63, « — » de `missingText` l. 69). Il garde `tableRows` (l. 79-88) et ses autres aides. `valueText` reste exporté (repris
  du noyau) : `tests/unit-web/bao-6-graphiques.test.ts` l. 15 l'importe. De même, `model.ts` **réexporte** `ChartTone` et `ChartUnit`
  (importés du noyau) : `src/renderer/components/chart/colors.ts` l. 5 et `option.ts` l. 14 les importent depuis `model.ts` ; ces deux
  fichiers ne sont pas touchés. *(Orchestrateur, moment A, D-267.)*
- Passage sur `UC18.graphiques` (BAO-6 clos, donc COORD) : CH-151. BAO-19 est titulaire des ajouts au modèle de graphique (CH-136) :
  **annonce au journal de la fiche BAO-19 avant le premier commit** (P-6). *(Orchestrateur, moment A, D-267.)*

### D11 — retrait du réexport

- `tests/unit-web/bao-6-graphiques.test.ts` l. 18 importe `budgetCockpitChartModel` depuis `src/core/documents/chart-svg`, puis on
  retire `export { budgetCockpitChartModel };` de `src/renderer/features/finance/BudgetCockpitChart.tsx` l. 10. Rien d'autre dans
  ces deux fichiers. Passage : CH-152 (essai de la coordination ; `BudgetCockpitChart.tsx`, CH-146). *(Orchestrateur, moment A, D-267.)*
- Le retrait casse aussi `tests/unit-web/bao-16-graphique.test.ts` : il importe `BudgetCockpitChart.tsx` comme `screen` (l. 26) et lit
  `screen.budgetCockpitChartModel` l. 65 et 102. Ces deux lignes lisent désormais `core.budgetCockpitChartModel` (`core`, l. 25) ; la
  preuve que l'écran emploie le noyau reste portée par la lecture de la source, l. 66-68. Ce fichier d'essai entre dans le passage
  de D11 (l. 65 et 102 seulement). *(Orchestrateur, moment A, D-267.)*

### Fichiers attribués et passages bornés de la relance 6

- Fichiers du chantier : `src/core/documents/chart-svg.ts` (l. 29, 102-117 seulement), `tests/e2e/bao-16-tableau-de-bord.spec.ts`
  (l. 187-189), `tests/unit/texte-invisibles.test.ts` (nouveau), `tests/unit/bao-16-graphique.test.ts`,
  `tests/unit-web/bao-16-graphique.test.ts` (dont l. 65 et 102, D11), cette fiche. `tests/unit/bao-16-meteo-marches.test.ts` n'en fait
  **pas** partie pendant la vague : BAO-7 y ajoute un cas sous CH-153. *(Orchestrateur, moment A, D-267.)*
- Passages bornés : `src/core/domain/text.ts` (une aide exportée et son commentaire, à la fin du fichier ; rien d'existant
  modifié ; CH-149) ; `src/renderer/features/risks/RisksCockpitCard.tsx` (l. 6, 17-25 ; CH-150) ;
  `src/renderer/components/chart/model.ts` (imports, l. 14-17, 54-70 ; CH-151) ; `tests/unit-web/bao-6-graphiques.test.ts` (l. 18)
  et `src/renderer/features/finance/BudgetCockpitChart.tsx` (l. 10) et `tests/unit-web/bao-16-graphique.test.ts` (l. 65 et 102)
  (CH-152). Rien d'autre. *(Orchestrateur, moment A, D-267.)*
- Contrats partagés : aucun. Export anonymisé, rejeu, deux postes : sans objet (aucune donnée gardée). *(Orchestrateur, moment A, D-267.)*

### Essais attendus

- Rouges d'abord : `tests/unit/texte-invisibles.test.ts` (aide absente) ; `bao-16` du graphique (titre avec emoji composé refusé
  aujourd'hui) ; e2e `bao-16-tableau-de-bord` sans `'risks'` pour Lou (un refus `risks.register` compté aujourd'hui).
  *(Orchestrateur, moment A, D-267.)*
- Puis verts, avec rejeu de `tests/unit/text-normalisation.test.ts`, `tests/unit/text-plural.test.ts`,
  `tests/unit-web/bao-6-graphiques.test.ts`, `tests/unit-web/bao-16-graphique.test.ts`, e2e `bao-16-tableau-de-bord`, `risks`,
  `cockpit`, `bao-6-graphiques`. *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois, une à la fois, remises)** : (1) ZWJ admis partout (le cas « a » U+200D « b » doit rougir) ; (2) sélecteur de
  variante admis après une lettre ; (3) `Default_Ignorable_Code_Point` retiré de l'aide ; (4) `RisksCockpitCard` revenu à `call`
  (l'e2e compte un refus) ; (5) `valueText` de l'écran rendu différent du noyau (essai d'égalité de `bao-16-graphique`).
  *(Orchestrateur, moment A, D-267.)*

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

### Chevauchements

- BAO-7 relance (D-267) passe sur `src/core/documents/dashboard-print.ts` (l. 306-311 et 344 seulement, CH-153) : fichier de BAO-16,
  annonce au journal ci-dessous ; la relance 6 n'y touche pas. *(Orchestrateur, moment A, D-267.)*
- BAO-8 étape 2 passe sur `src/core/documents/print-workbook.ts` (option additive, CH-160) : annonce au journal ci-dessous ; la
  relance 6 n'y touche pas. *(Orchestrateur, moment A, D-267.)*
- BAO-19 (CH-136) : annonce P-6 pour D10. *(Orchestrateur, moment A, D-267.)*

## Relance D-268 (moment A, ORCH) : relance 8

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2e4d14ff` (relance 7 intégrée). Rien n'est construit
ici. **Niveau 2**. *(Orchestrateur, moment A, D-268.)*

**UC** : UC-15, UC-18 (libellés des graphiques et des exports) ; aucun UC clos. *(Orchestrateur, moment A, D-268.)*

### Drapeau de subdivision : au moins 3 étiquettes

- **Constat (vérifié sur `2e4d14ff`)** : `hasInvisibleChar` (`src/core/domain/text.ts`) admet U+1F3F4 suivi de **1** à 6 étiquettes
  puis U+E007F (`tags >= 1 && tags <= MAX_FLAG_TAGS`, l. 102 ; `MAX_FLAG_TAGS = 6`, l. 120 ; commentaire l. 69-71 « 1 à 6
  étiquettes »). *(Orchestrateur, moment A, D-268.)*
- **Règle (UTS #51)** : un drapeau de subdivision valide porte une région de deux lettres et au moins un caractère de subdivision,
  donc **au moins 3 étiquettes**. Une ou deux étiquettes sont refusées. Correction : `tags >= 3` l. 102 et le commentaire
  l. 69-71 (« 3 à 6 étiquettes ») ; `MAX_FLAG_TAGS` inchangé. *(Orchestrateur, moment A, D-268.)*
- **U+20E3 hors d'une touche** (par exemple « a » U+20E3) reste **admis** : c'est une marque visible (catégorie Mn, pas un point de
  code ignorable). Décision d'ORCH, réversible ; un essai témoin la fige. *(Orchestrateur, moment A, D-268.)*
- Essai : `tests/unit/texte-invisibles.test.ts`. Le cas l. 112-113 admet aujourd'hui `'a'` (1 étiquette) : il passe aux refusés,
  avec `'fr'` (2 étiquettes) ; `'fr7'` (3), `'fr75'`, `'usca'`, `'gbsct9'` restent admis ; titre de l'essai corrigé (« de 3 à 6 »).
  Témoin : « a » U+20E3 et « Étape » U+20E3 admis. *(Orchestrateur, moment A, D-268.)*
- **Mutations (au moins deux)** : (1) `tags >= 2` (le cas `'fr'` rougit) ; (2) `tags >= 4` (le cas `'fr7'` rougit) ; (3) U+20E3
  ajouté aux refusés (le témoin rougit). *(Orchestrateur, moment A, D-268.)*
- Rejeu : les voisins de l'aide listés à la relance 7 (un seul vitest). *(Orchestrateur, moment A, D-268.)*

### Fichiers attribués et passages bornés de la relance 8

- Fichiers du chantier : `tests/unit/texte-invisibles.test.ts`, cette fiche. *(Orchestrateur, moment A, D-268.)*
- Passage borné : `src/core/domain/text.ts` (`TECH.normalisation-texte`, COORD) : l. 69-71 et l. 102 seulement (CH-165). Rien
  d'autre. *(Orchestrateur, moment A, D-268.)*
- Chevauchements : aucun (aucune autre relance de la vague ne touche `text.ts`). *(Orchestrateur, moment A, D-268.)*
- Relecture du moment C de la relance 8 : **niveau 1** (relecture de la relance du moment A, m9). *(Orchestrateur, moment A, D-268.)*

**Règles de la session (D-268)** *(Orchestrateur, moment A, D-268.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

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

- **BAO-16-D7 (session, relance D-264 E1, 2026-11-20)** — `tests/unit/dashboard.test.ts` (fichier de la coordination, hors
  BAO-16) devient rouge par l'effet **voulu** du passage sur `src/core/domain/dashboard.ts` (liste `MODULE_DASHBOARD_CARDS`
  rangée par rang : Météo 5, Risques 20, Budget 30, Marchés et achats 34, Documents 40). Lignes exactes à adapter :
  l. 57-59 (`'Documents à examiner'` puis `'Météo du projet'`) → `'Météo du projet'` puis `'Documents à examiner'` ;
  l. 66 → `['decisions', 'module:reports', 'module:risks', 'module:documents', 'alertes']` ; l. 114 → « encarts
  disponibles : reports, risks, finance, procurement, documents ». Rien d'autre dans ce fichier ne dépend de l'ordre.
- **BAO-16-D8 (session, relance D-264 E1)** — `src/renderer/features/projects/CockpitView.tsx` : outre le passage accordé (règle
  par défaut, import), la ligne de montage existante du bouton reçoit un attribut :
  `<DashboardExportButton project={ctx.project} definition={ctx.method.definition} moduleData={ctx.moduleData} />` (la
  boîte calcule le plan par `dashboardExportPlan`, qui a besoin de `moduleData`). Ligne modifiée et annoncée ; à accepter
  ou refaire à la fusion.
- **BAO-16-R5 (session, relance D-264 E1)** — titulaire de `src/renderer/features/projects/history-text.ts` : déplacer
  `PROPOSAL_SOURCE_LABELS` (l. 57) dans le noyau (par exemple `src/core/journal/`) pour que l'export écrive l'origine d'une
  proposition (« réunion », « assistant »…) comme l'écran ; jamais recopiée. En attendant, le tableau « Propositions à
  valider » du fichier n'a pas de colonne « Origine » (limite).
- **BAO-16-D9 (session, relance D-264 E5, 2026-11-20)** — encart « Risques principaux » de l'écran
  (`src/renderer/features/risks/RisksCockpitCard.tsx` l. 17, zone risques, hors BAO-16) : il appelle `risks.register` par `call`
  et non par `callIfAllowed` ; un compte sans droit sur les risques inscrit donc un refus `access.denied` en ouvrant le tableau
  de bord (même défaut que D5 pour le budget). Constaté par l'e2e d'E5 (méthode qui montre tous les encarts : Lou, sans droit sur
  les risques, a inscrit un refus `risks.register` ; l'export lui-même ne l'a pas demandé). L'e2e donne pour cette seule raison
  le groupe « risques » à Lou (commentaire dans `tests/e2e/bao-16-tableau-de-bord.spec.ts`). Demande : passer l'encart par
  `callIfAllowed` (titulaire de l'encart), puis retirer `'risks'` du rôle de Lou dans l'e2e.
- **BAO-16-D10 (session, relance D-264 E5)** — titulaire de `src/renderer/components/chart/**` (coordination, `UC18.graphiques`,
  CH-136) : `valueText` et `tableRows` (`model.ts` l. 52-90) et `chartValueText` / `chartTable` du noyau
  (`src/core/documents/chart-svg.ts`) écrivent les mêmes cellules (prouvé par `tests/unit-web/bao-16-graphique.test.ts` sur les
  trois unités et sur le tableau de l'encart du budget) ; pour **une seule règle** (CH-12), l'écran pourrait importer celles du
  noyau (et `ChartTone` / `ChartUnit` du noyau). Non fait : hors des fichiers de BAO-16.
- **BAO-16-D11 (session, relance D-264 E5)** — `src/renderer/features/finance/BudgetCockpitChart.tsx` (R4, accordée) : outre
  l'import et le retrait de la fonction, une ligne `export { budgetCockpitChartModel };` **réexporte** la fonction du noyau, pour
  que `tests/unit-web/bao-6-graphiques.test.ts` (fichier de la coordination, l. 18) qui l'importe depuis l'écran reste inchangé
  et vert. À garder, ou à retirer par la coordination en changeant l'import de cet essai.
- **BAO-16-D12 (session, relance 3 de niveau 3, m2, 2026-11-20)** — **aide commune du noyau** « caractères invisibles ou
  trompeurs d'un libellé » : aucune aide n'en réunit les familles aujourd'hui (`CONTROL_CHARS`, `domain/board-print.ts` l. 39 :
  contrôles C0, C1, U+2028, U+2029 ; `DIRECTION_AND_C1`, `domain/project-relay.ts` l. 24, non exportée : marques de direction ;
  `INVISIBLE`, `domain/board-paste.ts` l. 22 : largeur nulle ; `XML10_FORBIDDEN`, `documents/xml.ts` l. 150, non exportée :
  U+FFFE, U+FFFF, moitiés isolées ; `withoutInvisibleChars`, `contracts/capture.ts` l. 180, propre aux noms de fichiers, sans C1
  ni non-caractères). Demande : une aide unique du noyau (par exemple `hasInvisibleChar(text)` dans `src/core/domain/text.ts`),
  titulaire désigné par la coordination, puis `chart-svg.ts` l'importe et retire sa liste. **En attendant** : `chart-svg.ts`
  **importe** `CONTROL_CHARS` et écrit une seule liste locale pour les autres familles (`INVISIBLE`, commentaire qui cite ses
  sources).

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
- **BAO-16-R2 (relance D-264, revue D-265)** — **recopiée** dans la fiche BAO-7, « Demandes reçues » (P-9) *(Orchestrateur, moment A, D-265, contre-relecture.)* : « Météo du projet » entre dans l'export du
  tableau de bord à l'**étape E3 de BAO-16** (lecture `report.latest` sous les droits, tableau dans `dashboard-print.ts`, fichier de
  BAO-16) ; BAO-7 fournit dans le noyau le texte de la météo que montre l'encart (aujourd'hui `WeatherTag`, écran), pour une seule
  règle ; à défaut, la coordination accorde à BAO-7 le passage borné sur `dashboard-print.ts` décrit au premier tour. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **BAO-16-R3 (relance D-265)** — **recopiée** dans la fiche BAO-10, « Demandes reçues » (P-9) *(Orchestrateur, moment A, D-265, contre-relecture.)* : chiffres de l'encart « Marchés et achats » lisibles par une
  aide du noyau (`src/core/procurement/**`) pour l'export (étape E4), si l'encart en calcule à l'écran. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **BAO-16-R4 (relance D-265)** — titulaire : la fonction **`UC18.graphiques`** (BAO-6, **clos**), donc **la coordination** ; exécutée par BAO-16 sous le passage CH-146, accordé par la coordination ; si le
  modèle neutre touche `src/renderer/components/chart/**`, **CH-136** s'applique ; **E5 en dépend** (m11). *(Orchestrateur, moment A, D-265, après relecture.)* Objet : déplacer `budgetCockpitChartModel`
  (`BudgetCockpitChart.tsx` l. 9) dans le noyau pour qu'il **remplisse le type défini par BAO-16** dans `chart-svg.ts`, pour l'écran
  et pour la figure « graphique » du PDF (étape E5). *(Orchestrateur, moment A, D-265, contre-relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **BAO-16-D4** — **devenue l'étape E5** de la relance D-264/D-265 (figure « graphique » dans `PrintDocument`, graphique du budget
  dans le PDF du tableau de bord). *(Orchestrateur, moment A, D-265, contre-relecture.)*

- **BAO-16-D13 (session, lot D, 2026-11-27)** — nom d'une sauvegarde programmée : les **contrôles C1** (U+0080 à U+009F) et les
  **non-caractères** (U+FFFE…) du nom de l'espace restent dans le nom du fichier, comme avant le lot D. `withoutInvisibleChars`
  (`capture.ts`, figée, D12) ne les retire pas, `portableFileName` (`archive-paths.ts`, COORD) non plus, et la règle D-274
  interdit une liste locale nouvelle. [Proposition] La coordination tranche : les ajouter à la règle des noms de fichiers (un
  seul endroit), ou acter l'écart. Le témoin de `tests/integration/bao-16-nettoyage-d.test.ts` (« hors les contrôles C1 ») est
  alors à inverser. Aucun changement fait par la session.
- **BAO-16-D14 (session, lot B, 2026-11-27)** — **aide commune du jugement d'un texte « origine, gardé, rejeu »**. Les lots A et B
  composent la même décision à partir des aides de `text.ts` : à l'origine `hasInvisibleChar(v)`, sauf la valeur déjà gardée
  (`kept`, comparée après `trim()`) ; au rejeu `CONTROL_CHARS.test(v) || DIRECTION_CHARS.test(v)`. Elle est écrite en une ligne
  dans `cleanRuleName`, `normalizeAssignee` et `normalizeListTitle` (et, sans `kept`, dans `kept` de `board-templates.ts`), faute
  de passage sur `text.ts` au-delà de `DIRECTION_CHARS`. Aucune liste locale ; seulement une composition répétée. [Proposition] Une
  aide `rejectsText(value, { replayed, kept, tab?, lineBreaks? })` dans `text.ts` (passage COORD), puis les quatre appelants la
  réemploient, dans une tranche courte avec les mêmes essais. La coordination tranche ; aucun changement fait par la session.

- **BAO-16-D14 (session, lot G, 2026-11-27)** — `src/core/extensions/panel.ts` l. 7-9 (commentaire de tête, hors du passage
  l. 20-38) énumère encore l'ancienne liste (« caractères de contrôle […], caractères invisibles de largeur nulle et indicateur
  d'ordre des octets »). Il reste vrai mais incomplet : la liste est désormais celle de `hasInvisibleChar`, écrite dans le
  commentaire de `panelTextProblem`. [Proposition] La coordination accorde ce passage d'une phrase, ou acte l'écart. Aucun
  changement fait par la session.

## Questions au propriétaire

> **D-264 (2026-11-20)** : question 2 répondue (D-264) ; question 4 (anciennes 4 et 5 fusionnées) répondue (D-265) — voir la section « Relance D-264 (moment A du 2026-11-20) ».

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

5. **(Relance 6, D12, 2026-11-22) Emoji sans ZWJ refusés par la règle D-267 : faut-il les admettre ?** La règle admise
   (ZWJ entre deux pictogrammes, U+FE0E et U+FE0F juste après un pictogramme, tout autre ignorable refusé) refusait encore
   deux familles d'emoji courants : les touches (« 1 » U+FE0F U+20E3 : sélecteur après un chiffre, pas un pictogramme) et
   les drapeaux de subdivision (U+1F3F4 suivi d'étiquettes U+E0030 à U+E007A puis U+E007F, ex. drapeau d'Angleterre ;
   étiquettes ignorables). **Réponse reçue (D-267, réponse 5 du propriétaire) : « touches et tous les drapeaux ou autres
   emoji »** ; lecture d'ORCH (5) : toute suite d'emoji bien formée selon UTS #51 est admise, drapeaux de subdivision bornés
   à 6 étiquettes ; tout le reste reste refusé. **Appliquée en relance 7** (journal). La proposition de la relance 6 (les
   garder refusés) est donc écartée.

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
- 2026-11-20 — **Relance D-264 préparée** par la coordination (moment A, procédure CTRL-5) : section « Relance D-264 (moment A du 2026-11-20) » ajoutée ; rien n'est construit ; registre et README à mettre à jour au lancement (P-7).

### 2026-11-20 — session BAO-16, relance D-264/D-265, étape E1 (disposition choisie) — sur `claude/bao-16-exports`

Départ : `claude/scr-integration` à `a992ee7` (la branche distante `claude/bao-16-exports` à `26569c2` y est déjà contenue).
Jeton CH-131 tenu pendant la session (`documents-exports.ts`). Seule l'étape E1 est faite ici ; E2 suit dans un commit à part ;
E3 à E5 ne sont pas commencées. UC servi : **UC-15** (tableau de bord exporté selon la disposition choisie) ; aucun UC clos.
CTRL-5 : branches distantes relues par leur nom (`git ls-remote`) : aucune autre ne porte la disposition dans un export.

**Ce qui est livré (vérifié par les essais ci-dessous)**
- **Règle unique de la composition par défaut** (`src/core/domain/dashboard.ts`, passage accordé) : `MODULE_DASHBOARD_CARDS`
  reçoit `order` (rangs de l'écran 5, 20, 30, 34, 40 ; liste rangée) et `projectData: 'documents'` sur « Documents à
  examiner » ; fonction nouvelle `projectDefaultDashboard(def, moduleData)` (Documents seulement avec un type Document ou
  `moduleData.documents`) ; `defaultDashboard` (Studio) suit le même ordre. Appelée par `CockpitView.tsx` (passage accordé :
  liste par défaut remplacée, import) et par le plan de l'export.
- **Plan de l'export** `dashboardExportPlan({ def, moduleData, overlay, methodVersion })` → `{ cards, omitted, sections }`
  (`src/core/documents/dashboard-print.ts`) : composition de la méthode ou défaut du projet, surcouche par `applyOverlay` ;
  encart masqué absent, encart retiré ignoré, encart de module que le projet n'a pas écarté (comme l'écran), liste de vue
  au libellé de l'encart. `sections` : lectures utiles aux seuls encarts affichés. `dashboardPrintDocument` produit les
  tableaux **dans l'ordre du plan** ; tableaux nouveaux « À vérifier » (avec les contrôles), « Propositions à valider »,
  « Dernières modifications » (8 au plus ; action par `journalActionText`), liste de vue (liste entière) ; un encart affiché
  non lu dit « Votre compte ne lit pas … » ; tableau final « Encarts non repris » si `omitted` n'est pas vide.
- **Serveur** (`bao16-dashboard.ts`) : disposition du compte lue par `ctx.app.call('ui.getPreferences')` (poste compris) ;
  lecture facultative faite seulement si **demandée et utile à un encart affiché** ; `proposals.list` (en attente) et
  `history.list` (`limit: 8`) nouvelles ; résultat `omitted`.
- **Contrat** (`documents-exports.ts`, CH-131) : `DASHBOARD_EXPORT_SECTIONS` reçoit `'proposals'`, `'activity'` (les sections
  `'documents'` à E2, `'weather'`, `'procurement'`, `'budgetChart'` à E3-E5) ; résultat de `documents.exportDashboard` :
  `ScreenExportResult & { omitted: { label; reason }[] }`. Ligne pour le journal des contrats (§ 8) : « 2026-11-20 —
  `documents-exports.ts` (BAO-16, CH-131, relance D-264 E1) : sections `proposals`, `activity` ajoutées ; résultat de
  `documents.exportDashboard` complété par `omitted` ; ajouts seulement, aucun appelant à changer. »
- **Écran** (`DashboardExportButton.tsx`) : plan calculé par `dashboardExportPlan` (disposition par `usePrefs`), boîte qui
  nomme les encarts repris dans l'ordre et, s'il y en a, les encarts non repris ; `sections` = `plan.sections` permises
  (`permissionFor`), table `DASHBOARD_SECTION_METHODS`.
- **Guide** (`docs/guide/04-projets-vues.md`, passage sur la phrase « Limites ») : disposition suivie ; limites (météo,
  marchés et achats, documents à examiner pas encore repris ; graphiques absents ; « Répartition des cartes du tableau »
  absente).
- **État d'E1 sur `omitted`** : « Météo du projet » et « Marchés et achats » (E3, E4) et « Documents à examiner » (E2) y
  sont encore ; l'étape qui les reprend les retire (D-265 : branche intégrée seulement quand E1 à E5 sont vertes).

**Fichiers modifiés** : `src/core/domain/dashboard.ts`, `src/core/documents/dashboard-print.ts`,
`src/core/contracts/api/documents-exports.ts`, `src/backend/modules/documents/bao16-dashboard.ts`,
`src/renderer/components/print/DashboardExportButton.tsx`, `src/renderer/features/projects/CockpitView.tsx`,
`docs/guide/04-projets-vues.md`, cette fiche ; essais : `tests/unit/bao-16-disposition.test.ts` (nouveau),
`tests/unit-web/bao-16-disposition.test.ts` (nouveau), `tests/integration/bao-16-tableau-de-bord.test.ts`,
`tests/e2e/bao-16-tableau-de-bord.spec.ts`.

**Commandes exécutées et résultats réels**
- Rouge d'abord (essais nouveaux sur l'arbre de départ `a992ee7`, copie de travail à part) :
  `npx vitest run tests/integration/bao-16-tableau-de-bord.test.ts tests/unit/bao-16-disposition.test.ts` → « Test Files 2
  failed (2) ; Tests 9 failed | 9 passed (18) » (`TypeError: dashboardExportPlan is not a function` ; 9 essais d'intégration
  rouges, dont les six nouveaux de la disposition) ; `npx vitest run tests/unit-web/bao-16-disposition.test.ts` → « Tests 26
  failed (26) ».
- Vert : `tests/unit/bao-16-disposition.test.ts` 12 passed ; `tests/unit-web/bao-16-disposition.test.ts` 26 passed (10
  méthodes fournies d'office et `pret.hybride@1.0.0`, avec et sans `moduleData.documents`, plus la disposition personnelle et
  les sections) ; `tests/integration/bao-16-tableau-de-bord.test.ts` 18 passed.
- Voisins et gardes : `tests/unit/bao-16-classeur`, `bao-16-portefeuille-document`, `tests/unit-web/bao-16-imprimer`,
  `bao-7-meteo-ecrans`, `ui-sombre-couleurs`, `f3-ecrans`, `tests/integration/bao-16-portefeuille`, `t4-sans-effet`,
  `t5-sans-effet`, `f1a-sans-migration`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
  `tests/unit/onglets-projet-garde` → « Test Files 1 failed | 13 passed (14) ; Tests 2 failed | 428 passed (430) » : les deux
  rouges sont dans `tests/unit/dashboard.test.ts`, effet voulu de l'ordre (Demande **BAO-16-D7**). Essais du guide (21
  fichiers qui lisent `docs/guide`) : 247 passed.
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- E2E : `node scripts/build.mjs` (build 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao-16-tableau-de-bord.spec.ts tests/e2e/cockpit.spec.ts tests/e2e/dashboard.spec.ts` → « 4 passed » (dont le
  parcours nouveau : « Personnaliser le tableau de bord », « Prochaine action » masquée, « Décisions attendues » montée,
  classeur relu dans l'ordre de l'écran ; `pret.hybride`, « Itération en cours (4) », liste entière).

**Mutations** (7 tuées, 1 équivalente) :
- M1 surcouche ignorée (`applyOverlay(…).shown` → identifiants de la méthode) : 6 rouges (unitaire + intégration).
- M2 encarts masqués gardés : 6 rouges.
- M3 `moduleData` ignoré dans `projectDefaultDashboard` : 9 rouges (unitaire + unit-web).
- M4 serveur : section lue même si l'encart est masqué : 1 rouge (intégration).
- M5 « Dernières modifications » non bornées à 8 : 1 rouge.
- M6 rang de « Météo » retiré de la liste du noyau : 3 rouges.
- M8 écran : toutes les sections demandées, encart masqué compris : 1 rouge (unit-web).
- M7 (écran forcé à `moduleData.documents = true`) : **survit**, mutation équivalente — l'écran filtre aussi par
  `isAvailable` de l'encart du module, qui lit `moduleData` ; aucune différence observable.

**Limites** : « Dernières modifications » écrit le résumé (objet), le libellé de l'action, la date et l'auteur, pas la phrase
détaillée de l'écran (`describeProjectEvent`, interface) ; « Propositions à valider » sans colonne « Origine » (Demande
BAO-16-R5) ; « Répartition des cartes du tableau » hors de l'export (B6) ; date et heure des dernières modifications à
l'heure du poste ; vérification à la main sous Windows non faite (point ouvert du propriétaire). **Non intégré** (D-265 :
moment C unique après E5).

**Demandes** : BAO-16-D7, BAO-16-D8, BAO-16-R5 (section « Demandes au coordinateur »). **Questions** : aucune nouvelle.


### 2026-11-20 — session BAO-16, relance D-264/D-265, étape E2 (« Documents à examiner ») — sur `claude/bao-16-exports`

Départ : E1 (`728df2c`). UC servi : **UC-15** ; aucun UC clos. Jeton CH-131 toujours tenu (`documents-exports.ts`).

**Ce qui est livré** : l'encart « Documents à examiner » est **repris** (il quitte `omitted`) :
- serveur (`bao16-dashboard.ts`) : `ctx.app.call('documents.list', { projectId })` sous les droits (même lecture que l'encart de
  l'écran, documents non archivés), seulement si `documents` est demandé **et** l'encart affiché ;
- document (`dashboard-print.ts`) : tableau « Documents à examiner (n) », colonnes Réf., Titre, Type, État, Version,
  À examiner ; documents retenus et texte par la règle du noyau (`documentReviewCell` → `documentReviewSignal`,
  `core/documents/columns.ts`, lecture seule) ; **liste entière** (l'écran en montre 5) ; non lu : « Vous n’avez pas accès aux
  documents de ce projet. » (phrase de l'écran) ;
- contrat (CH-131) : section `documents` ajoutée à `DASHBOARD_EXPORT_SECTIONS` (ligne pour le journal des contrats, § 8 :
  « 2026-11-20 — `documents-exports.ts` (BAO-16, CH-131, relance D-264 E2) : section `documents` ajoutée ; ajout seulement. ») ;
- écran (`DashboardExportButton.tsx`) : `documents` demandé seulement si l'encart est affiché et que
  `permissionFor('documents.list')` rend « oui » ;
- guide (`04-projets-vues.md`, même phrase que E1) : documents à examiner repris, tous ; limites restantes : météo, marchés et
  achats (E3, E4), graphiques, « Répartition des cartes du tableau ».
- Correctif d'E1 : `tests/unit-web/bao-16-disposition.test.ts` ne passait pas `npm run typecheck` (type de `moduleData` dans la
  boucle des méthodes ; l'essai lui-même était vert) : tableau typé `Record<string, boolean>[]`.

**Fichiers modifiés** : `src/core/contracts/api/documents-exports.ts`, `src/core/documents/dashboard-print.ts`,
`src/backend/modules/documents/bao16-dashboard.ts`, `src/renderer/components/print/DashboardExportButton.tsx`,
`docs/guide/04-projets-vues.md`, cette fiche ; essais `tests/unit/bao-16-disposition.test.ts`,
`tests/unit-web/bao-16-disposition.test.ts`, `tests/integration/bao-16-tableau-de-bord.test.ts`.

**Commandes exécutées et résultats réels**
- Rouge d'abord : `npx vitest run tests/unit/bao-16-disposition.test.ts` → « Tests 3 failed | 12 passed (15) » ;
  `npx vitest run tests/integration/bao-16-tableau-de-bord.test.ts` → 5 rouges (« expected 13 to be 14 », section
  `documents` refusée par le contrat : « Paramètres invalides. », encart non repris).
- Vert : unitaire + intégration « Tests 36 passed (36) » (dont : document validé avec une version 2 à examiner, copie de
  travail modifiée hors application, document sans signal absent, PDF et classeur ; section non demandée : aucun appel
  `documents.list` ; compte sans droit sur les documents : aucun refus inscrit, section forcée : `FORBIDDEN`, rien d'écrit) ;
  unit-web « Tests 27 passed (27) ».
- Voisins, gardes et guide (35 fichiers) : « Tests 2 failed | 675 passed (677) » — les deux mêmes rouges de
  `tests/unit/dashboard.test.ts` (Demande BAO-16-D7), rien d'autre.
- `npm run typecheck` sans erreur ; `npm run lint:boundaries` : conformes ; `node scripts/build.mjs` (0) puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts tests/e2e/cockpit.spec.ts
  tests/e2e/dashboard.spec.ts tests/e2e/bao-16-imprimer.spec.ts` → « 5 passed ».

**Mutations** (5 tuées) : N1 signal ignoré (tous les documents) : 2 rouges ; N2 documents lus sans être demandés : 6 rouges ;
N3 encart de nouveau « non repris » : 8 rouges ; N4 liste bornée à 5 : 1 rouge ; N5 écran qui demande `documents` sur un autre
droit que `documents.list` : survivait, essai unit-web ajouté, puis 1 rouge.

**Limites** : l'e2e de l'étape ne crée pas de document à examiner (preuve par l'intégration, sur l'API réelle et des fichiers
réels) ; vérification à la main sous Windows non faite. **Non intégré** (D-265). Demandes et questions : aucune nouvelle.


### 2026-11-20 — session BAO-16, relance D-264/D-265, étapes E3 (« Météo du projet ») et E4 (« Marchés et achats ») et suites de la relecture de E1 et E2 — sur `claude/bao-16-exports`

Départ : tête distante de la branche (`a805dd6`, E2), puis **fusion par un commit de fusion** de `origin/claude/scr-integration`
à `5ae2412c` (`2c1399a`, sans conflit, sans rebase ni force-push) : aides du noyau de BAO-7 (`weatherCardText`,
`WEATHER_CARD_EMPTY`, `src/core/reports/weather.ts`, `d4541e33`) et de BAO-10 (`procurementCockpitFigures`,
`src/core/procurement/screen.ts`, `fcff7aac`). UC servi : **UC-15** ; aucun UC clos. Jeton CH-131 tenu (`documents-exports.ts`).
E5 (graphique du budget, niveau 3) **non commencée**.

**Ce qui est livré (vérifié par les essais ci-dessous)**
- **E3 « Météo du projet »** : serveur (`bao16-dashboard.ts`) : `ctx.app.call('report.latest', { projectId })` sous les droits,
  seulement si `weather` est demandé **et** l'encart affiché (sans section de rapport : aucune lecture de plus) ; document
  (`dashboard-print.ts`) : tableau « Météo du projet », une ligne par ligne de l'encart, **exactement** `weatherCardText(…).lines`
  (météo en mot et symbole, « Point du … · auteur », commentaire) ; sans point ou compte qui ne lit pas : la phrase de l'écran
  (`WEATHER_CARD_EMPTY`, « Aucun point d’avancement. »). Aucune recopie du texte (CH-12).
- **E4 « Marchés et achats »** : serveur : `ctx.app.call('procurement.summary', { projectId })` sous les droits, mêmes conditions ;
  document : tableau « Marchés et achats » (marchés ouverts, consommé et facturé des marchés ouverts, chiffres de
  `procurementCockpitFigures`, libellés de l'encart, montants par `formatAmount`) et tableau « Alertes des marchés et achats (n) »
  (« danger » d'abord par la règle du noyau, **toutes** ; l'écran en montre 4) ; aucune alerte, non lu, non configuré : phrase de
  l'écran. Méthode sans bloc `modules.procurement` : encart absent (règle du plan, comme l'écran).
- **Contrat** (CH-131) : `DASHBOARD_EXPORT_SECTIONS` reçoit `weather` et `procurement`. Ligne pour le journal des contrats
  (§ 8) : « 2026-11-20 — `documents-exports.ts` (BAO-16, CH-131, relance D-264 E3-E4) : sections `weather`, `procurement`
  ajoutées ; ajouts seulement, aucun appelant à changer. »
- **Écran** (`DashboardExportButton.tsx`) : `weather` → `report.latest`, `procurement` → `procurement.summary` dans
  `DASHBOARD_SECTION_METHODS` (demandées seulement si l'encart est affiché et `permissionFor` rend « oui »).
- **`omitted`** : vide pour tous les encarts connus (« Météo » et « Marchés et achats » le quittent) ; seul un encart futur inconnu y
  va. Seul le graphique du budget attend E5.
- **D7** (passage borné, `tests/unit/dashboard.test.ts`) : l. 56-59 « Météo du projet » puis « Documents à examiner », avec leurs
  commentaires ; l. 66 `['decisions', 'module:reports', 'module:risks', 'module:documents', 'alertes']` ; l. 114 « reports,
  risks, finance, procurement, documents ». Rien d'autre (diff : 4 lignes changées). L'essai est **vert** (10 passed).
- **D8** : acceptée ; rien à changer.
- **R5** : `PROPOSAL_SOURCE_LABELS` **déplacé tel quel** dans `src/core/journal/proposal-sources.ts` (nouveau) ;
  `history-text.ts` le **réexporte** (passage borné : la définition remplacée par `export { … } from …`, rien d'autre) ;
  `CockpitView.tsx`, `ItemEditor.tsx`, `ProposalsTab.tsx` inchangés. Colonne « Origine » ajoutée au tableau « Propositions à
  valider » du fichier (origine inconnue écrite telle quelle, règle de l'écran). La limite d'E1 « sans colonne Origine » est levée.
- **m2** (guide, `04-projets-vues.md`) : la phrase « puis le budget et les risques ouverts si … votre compte les lit » est réécrite :
  encarts des modules affichés (météo, risques principaux, budget, marchés et achats, documents à examiner) ; un encart affiché
  que le compte ne lit pas est dans le fichier avec la phrase de l'écran ; plus de mention d'encarts « pas encore repris ». Limites
  restantes : graphiques ; « Répartition des cartes du tableau ».
- **m3** : tableau des risques intitulé « Risques principaux » (lu, non lu, non configuré), comme l'écran et la boîte.
- **m4** : essai unit-web nouveau, écran **sans disposition personnelle** (quadrillages fixes de `CockpitView.tsx` et composition
  de la méthode, encarts relus par leur `data-cockpit`) comparé au plan : mêmes identifiants, même ordre, `omitted` vide, pour les
  10 méthodes fournies d'office, `pret.hybride@1.0.0` et une méthode avec le bloc des marchés, avec et sans `moduleData.documents`.
- **m5** : la note « Non repris dans le fichier : … » ne paraît que si `omitted` n'est pas vide (encart futur inconnu) ; essai :
  aucune mention pour les encarts connus, mention pour un encart inconnu. Le guide n'en parle plus.
- `print-html.ts` et `PRINT_CSP` **inchangés** ; tout texte passe par l'échappement existant ; classeur sans formule.

**Fichiers modifiés** : `src/core/contracts/api/documents-exports.ts`, `src/core/documents/dashboard-print.ts`,
`src/backend/modules/documents/bao16-dashboard.ts`, `src/renderer/components/print/DashboardExportButton.tsx`,
`src/core/journal/proposal-sources.ts` (nouveau, R5), `src/renderer/features/projects/history-text.ts` (réexport, R5),
`docs/guide/04-projets-vues.md`, cette fiche ; essais : `tests/unit/bao-16-meteo-marches.test.ts` (nouveau),
`tests/unit/bao-16-disposition.test.ts`, `tests/unit-web/bao-16-disposition.test.ts`,
`tests/integration/bao-16-tableau-de-bord.test.ts`, `tests/e2e/bao-16-tableau-de-bord.spec.ts`, `tests/unit/dashboard.test.ts` (D7).

**Commandes exécutées et résultats réels**
- Rouge d'abord : `npx vitest run tests/unit/bao-16-meteo-marches.test.ts` → « Tests 11 failed (11) » (encart absent du plan,
  `Cannot read properties of undefined (reading 'heading')`, « expected 'Risques ouverts (0)' to be 'Risques principaux (0)' »,
  texte hostile absent) ; `tests/unit/bao-16-disposition.test.ts` → « 1 failed | 14 passed » puis, pour R5, « 3 failed | 14
  passed » (`Cannot find module …/proposal-sources`, colonnes sans « Origine ») ; `tests/unit-web/bao-16-disposition.test.ts` →
  « Tests 42 failed | 16 passed (58) » ; `tests/integration/bao-16-tableau-de-bord.test.ts` → « Tests 9 failed | 20 passed (29) »
  (« Paramètres invalides. » pour les sections `weather` et `procurement`, `omitted` non vide, « Risques ouverts (1) »).
- Vert : unitaires « Tests 28 passed (28) » (deux fichiers) ; unit-web « Tests 58 passed (58) » ; intégration « Tests 29 passed
  (29) » (dont : point publié relu par `weatherCardText`, PDF et classeur, rang juste après « Décisions attendues » ; sans point ;
  section non demandée : aucun appel `report.latest` ; encart masqué : jamais lu ; compte sans `report.latest` : aucun refus
  inscrit, section forcée : `FORBIDDEN`, rien d'écrit ; marchés : mêmes chiffres que `procurementCockpitFigures` sur
  `procurement.summary`, toutes les alertes ; masqué, méthode sans bloc ; compte sans `procurement.summary` : aucun refus,
  phrase de l'écran, forcé : `FORBIDDEN`) ; `tests/unit/dashboard.test.ts` « Tests 10 passed (10) ».
- **Échappement rejoué** (texte hostile `<script>…</script>`, `<img … onerror>`, `&`, `"`, `'`, `]]>`, `=HYPERLINK(…)` dans le
  commentaire de la météo, l'auteur, la devise et une alerte des marchés ; intégration : titre hostile d'un marché repris par
  l'alerte et commentaire hostile d'un point réel) : HTML imprimé sans `<script>` ni `<img`, texte relu `&lt;script&gt;…` ; feuille
  sans élément `<f>`, toutes les cellules `t="inlineStr"`, `=HYPERLINK(&quot;http://x&quot;)` en texte.
- Voisins, gardes et guide (55 fichiers : essais BAO-16, `bao-7-meteo*`, `bao10-encart`, `dashboard`, `onglets-projet-garde`,
  `ui-sombre-couleurs`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `t4/t5-sans-effet`, `f1a-sans-migration`,
  `presets-sans-assistant`, `access-exports-l18`, les 21 fichiers qui lisent `docs/guide`, ceux qui lisent `history-text`) :
  « Test Files 55 passed (55) ; Tests 1022 passed (1022) ».
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- E2E : `node scripts/build.mjs` (0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao-16-tableau-de-bord.spec.ts tests/e2e/cockpit.spec.ts tests/e2e/dashboard.spec.ts tests/e2e/bao-16-imprimer.spec.ts
  tests/e2e/bao10-marches.spec.ts tests/e2e/bao-7-meteo.spec.ts` → « 8 passed (28.3s) » ; le parcours de l'export a désormais un
  point publié et un marché : PDF réel avec « Météo du projet », « À surveiller », le commentaire, « Marchés et achats »,
  « Marchés ouverts », sans « Encarts non repris » ; classeur avec `⛅ À surveiller`, `Marchés ouverts | 1`, consommé 250 ; Lou
  (lit les points, pas les marchés) : météo écrite, phrase de l'écran pour les marchés, **aucun refus** sur tout son parcours.
- Contrôle des chevauchements : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` (sans
  `NODE_OPTIONS`, pas de manque de mémoire cette fois) → « **Verdict : aucun chevauchement trouvé** » ; bloquants 0 ; à examiner :
  `UC_PARTAGE` UC-21 (huit fiches, sans découpage au registre) ; information : `ATTRIBUTION_DOUBLE · CH-134` (SD et
  `bao16-*.ts`, connu).

**Mutations** (8 tuées) : M1 météo réécrite ici au lieu de `weatherCardText` : 2 rouges ; M2 consommé recalculé sur tous les
marchés : 1 rouge ; M3 alertes bornées à 4 : 1 rouge ; M4 serveur qui lit la météo sans section demandée : 5 rouges ; M5
marchés de nouveau « non repris » : 7 rouges ; M6 titre « Risques ouverts » : 6 rouges ; M7 écran qui demande `procurement` sur
un autre droit : 1 rouge (unit-web) ; M8 origine écrite brute au lieu de `PROPOSAL_SOURCE_LABELS` : 1 rouge.

**Limites** :
- Météo, compte qui ne lit pas les points : l'encart de l'écran (`callIfAllowed`, résultat `null`) affiche « Aucun point
  d’avancement. », comme s'il n'y avait aucun point ; le fichier écrit **la même phrase** (consigne : phrase de l'écran). Le
  commentaire d'en-tête de `ReportsCockpitCard.tsx` dit « l'encart le dit » : à l'appréciation de BAO-7 (titulaire), pas de
  demande de BAO-16.
- Libellés des chiffres des marchés (« Marchés ouverts », « Consommé (marchés ouverts) », …) et phrases de l'encart écrits dans
  `dashboard-print.ts` (texte de l'écran) ; les **chiffres** et l'ordre des alertes viennent seuls du noyau.
- Graphique du budget : étape E5 (niveau 3), non commencée ; « Répartition des cartes du tableau » hors de l'export (B6) ;
  vérification à la main sous Windows non faite. **Non intégré** (D-265 : moment C unique après E5).

**Demandes** : aucune nouvelle (D7, D8, R5 accordées et faites). **Questions** : aucune nouvelle.

### 2026-11-20 — session BAO-16, relance D-264/D-265, étape E5 (graphique du budget dans le PDF) et n2 — sur `claude/bao-16-exports`

Départ : tête distante de la branche (`9615ead9`, E3-E4). Session de **niveau 3** (une image SVG entre dans le PDF par le chemin
d'impression). UC servi : **UC-15** ; aucun UC clos. Jeton CH-131 tenu (`documents-exports.ts`, `print-html.ts`). Les étapes E1 à
E5 sont maintenant faites sur la branche ; **non intégré** (D-265 : moment C unique, par la coordination).

**Ce qui est livré (vérifié par les essais ci-dessous)**
- **Type et validation du modèle** (`src/core/documents/chart-svg.ts`, nouveau, m-a) : `ChartModel` (titre, en-tête des
  catégories, nom des catégories, catégories, séries `{key, label, tone, values}`, unité, couleurs par catégorie), même forme que
  le modèle des écrans réduite à ce que l'impression dessine. `checkChartModel` : objet aux seuls champs connus (un `svg`, un
  `shape`, un `href` sont refusés) ; 1 à 8 séries, 1 à 60 catégories, autant de valeurs que de catégories ; valeurs finies ou
  `null`, |v| ≤ 10^15 ; libellés non vides, au plus 120 signes (devise et unité 16), sans caractère de contrôle, sans balise
  (`<` suivi d'une lettre, `/`, `!`, `?`) ni `]]>` ; tons de la liste fermée `CHART_TONES` ; copie neuve rendue ; le message de
  refus ne recopie jamais le texte reçu.
- **R4 (CH-146)** : `budgetCockpitChartModel` **déplacé tel quel** dans `chart-svg.ts` ; `BudgetCockpitChart.tsx` l'importe du
  noyau (import, retrait de la fonction et de l'import des types de l'écran ; réexport pour l'essai de BAO-6, Demande D11).
  L'écran et le fichier appellent la même fonction.
- **Écrivain SVG** (`chartSvg`, sur le modèle de `core/diagrams/svg-writer.ts`, `wrapLabel` réemployé) : barres groupées, ligne du
  zéro, valeur au-dessus de chaque barre (sous la barre si négative, place gardée), « — » pour une valeur absente (aucune barre),
  libellés des catégories, légende s'il y a plusieurs séries ; `escapeXml` sur tout texte, attributs écrits par une seule aide
  entre guillemets doubles, noms d'attributs fixés par le code, aucun libellé dans un attribut ; aucun `<script>`,
  `foreignObject`, `href`, `url(`, `style=` ; palette fixe `CHART_PALETTE` = jetons clairs `--chart-*` de l'écran. **Tableau
  équivalent** `chartTable` (mêmes cellules que l'écran).
- **Figure « graphique » de `PrintDocument`** (passage borné, `print-html.ts`) : `PrintFigure` devient l'union
  `PrintDiagramFigure | PrintChartFigure` (`{ kind: 'chart', heading?, chart }`) ; dans la boucle des figures, branche
  « graphique » : champs inconnus refusés, `checkChartModel` (revalidation quelle que soit l'origine), SVG du noyau en ligne, puis
  le tableau équivalent (cellules par `cell`, échappées). `figures` (l. 38), `PRINT_CSP`, `PRINT_MAX_FIGURES` (20, compte les deux
  sortes) et la branche « schéma » **inchangés** (aucune ligne de SCHEMAS modifiée).
- **Classeur** (`print-workbook.ts`) : une figure « graphique » est écrite par ses valeurs en tableau (intitulé, colonnes, lignes)
  après les tableaux, toutes en texte ; modèle revalidé ; bornée avec les tableaux ; les schémas restent ignorés et comptés
  (`ignoredFigures` ne compte plus les graphiques).
- **Tableau de bord** : `DASHBOARD_EXPORT_SECTIONS` reçoit `budgetChart` (contrat, CH-131) ; le plan le demande avec l'encart
  « Budget » affiché ; l'écran le demande seulement si `permissionFor('finance.budget')` rend « oui » ; le serveur lit
  `finance.budget` **une seule fois** pour le tableau et la figure ; `dashboardPrintDocument` ajoute la figure
  « Graphique du budget » (`budgetCockpitChartModel`, validé) si le budget est lu, configuré et a au moins une barre (comme
  l'écran) ; sinon aucun signe du graphique. Modèle refusé par la validation (libellé de mesure avec balise, par exemple
  « Prévu <HT> ») : pas de figure, une phrase à sa place (« Le graphique du budget n'a pas pu être dessiné… Ses valeurs sont dans
  le tableau « Budget ». »), l'export reste possible. Boîte : la note « Les graphiques ne sont pas dans le fichier… » est retirée ;
  avec l'encart « Budget » : « Le graphique du budget est dans le PDF, suivi de son tableau de valeurs ; dans le classeur Excel, ses
  valeurs sont un tableau. » (seul graphique du tableau de bord).
- **n2** : tableau « Alertes des marchés et achats », colonne « Niveau » : « Alerte forte » (danger) et « Alerte » (au lieu de
  « Dépassement » et « Seuil d'alerte », mots du budget, gardés pour le tableau des alertes du budget).
- **Guide** (`04-projets-vues.md`, phrase des limites) : graphique du budget dans le PDF suivi de son tableau ; valeurs en tableau
  dans le classeur ; rien si le compte ne lit pas le budget ; limite restante : « Répartition des cartes du tableau ».
- Ligne pour le journal des contrats (§ 8) : « 2026-11-20 — `documents-exports.ts` et `print-html.ts` (BAO-16, CH-131, relance
  D-264 E5) : section `budgetChart` ; `PrintFigure` devient l'union schéma | graphique (`kind: 'chart'`, modèle
  `core/documents/chart-svg.ts`), `figures` et `PRINT_CSP` inchangés ; ajouts seulement, aucun appelant à changer. »

**Fichiers modifiés** : `src/core/documents/chart-svg.ts` (nouveau), `src/core/documents/print-html.ts` (passage borné),
`src/core/documents/print-workbook.ts`, `src/core/documents/dashboard-print.ts`, `src/core/contracts/api/documents-exports.ts`,
`src/backend/modules/documents/bao16-dashboard.ts`, `src/renderer/components/print/DashboardExportButton.tsx`,
`src/renderer/features/finance/BudgetCockpitChart.tsx` (R4), `docs/guide/04-projets-vues.md`, cette fiche ; essais :
`tests/unit/bao-16-graphique.test.ts` (nouveau), `tests/unit-web/bao-16-graphique.test.ts` (nouveau),
`tests/unit/bao-16-meteo-marches.test.ts` (n2), `tests/unit-web/bao-16-disposition.test.ts` (section `budgetChart` attendue),
`tests/integration/bao-16-tableau-de-bord.test.ts`, `tests/e2e/bao-16-tableau-de-bord.spec.ts`.

**Commandes exécutées et résultats réels** (dépendances installées par `npm ci` dans ce conteneur neuf)
- Rouge d'abord : `npx vitest run tests/unit/bao-16-graphique.test.ts tests/unit/bao-16-meteo-marches.test.ts` sans
  `chart-svg.ts` → « Cannot find module '../../src/core/documents/chart-svg' », « expected [ 'Dépassement', …(1) ] to deeply
  equal [ 'Alerte forte', …(1) ] », « Test Files 2 failed (2) » ; avec `chart-svg.ts` seul (sans le branchement) → « Tests 11
  failed | 12 passed (23) » (figure absente de `printHtml`, classeur, plan, tableau de bord). Unit-web, les deux fichiers d'écran
  remis à `HEAD` → « Tests 3 failed | 4 passed (7) » (fonction encore définie à l'écran, `budgetChart` sans méthode, ancienne
  note). Intégration, contrat et serveur remis à `HEAD` → « Tests 3 failed | 2 passed | 29 skipped (34) » (`budgetChart`
  refusé par le contrat). E2E, premier passage → « 1 failed, 1 passed » : refus `risks.register` inscrit par l'**encart de
  l'écran** pour Lou (Demande D9), tous les contrôles du PDF et du classeur d'E5 passés avant.
- Vert : `tests/unit/bao-16-graphique.test.ts`, `bao-16-meteo-marches`, `bao-16-disposition`, `bao-16-classeur` → « Tests 61
  passed (61) » ; unit-web `bao-16-graphique`, `bao-16-disposition`, `bao-6-graphiques`, `ui-sombre-couleurs` → 408 essais, puis
  `bao-16-disposition` seul « Tests 58 passed (58) » après l'ajout de `budgetChart` à l'attendu ; intégration
  `bao-16-tableau-de-bord` → « Tests 34 passed (34) » (figure puis tableau équivalent dans le HTML imprimé, fichier `%PDF-`,
  `omitted` vide ; classeur : valeurs du graphique, aucun `<f>` ; une seule lecture `finance.budget` ; encart masqué : jamais lu ;
  compte sans budget : ni `<svg`, ni « Graphique », ni montant, aucun refus inscrit ; `budgetChart` forcé : `FORBIDDEN`, rien
  d'écrit).
- Voisins et gardes (64 fichiers : tous ceux qui lisent `print-html`, `print-workbook`, `diagrams`, `dashboard-print`,
  `documents-exports`, `BudgetCockpit…`, `DashboardExportButton`, ceux qui lisent `docs/guide`, `onglets-projet-garde`,
  `ui-sombre-couleurs`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `presets-sans-assistant`, `access-exports-l18`,
  `dashboard`, `migrations-frozen`) → « Test Files 64 passed (64) ; Tests 1297 passed | 1 skipped (1298) » ;
  `acces-fuites-balayage-complet`, `connectors-portees` → « Tests 9 passed (9) ».
- `npm run typecheck` → code de sortie 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
- E2E : `node scripts/build.mjs` (0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/bao-16-tableau-de-bord.spec.ts tests/e2e/bao-16-imprimer.spec.ts tests/e2e/cockpit.spec.ts tests/e2e/dashboard.spec.ts
  tests/e2e/bao-6-graphiques.spec.ts tests/e2e/bao10-marches.spec.ts tests/e2e/bao-7-meteo.spec.ts` → « 9 passed (34.7s) » (rejoué
  après le dernier changement de l'écrivain). Le projet de l'e2e montre tous les encarts (budget, risques, documents, météo,
  marchés) : PDF réel relu par `pdfjs-dist` avec « Risques principaux », « Documents à examiner », « Météo du projet », « Marchés et
  achats », puis « Graphique du budget » ; après ce titre, « Montant prévu » et « 1 500 € » deux fois (valeur dessinée et tableau
  équivalent) ; couleur `#2b5797` relue parmi les opérateurs de remplissage du PDF (la barre dessinée) ; classeur : tous les
  encarts, `Graphique du budget` puis `Mesure | Montant` et `Montant prévu | 1 500 €`, aucun `<f>` ; appel direct avec toutes les
  sections : `omitted` vide, fichier `%PDF-` ; boîte : nouvelle note, ni « Les graphiques ne sont pas dans le fichier », ni
  « Non repris » ; Lou (sans budget) : classeur sans « Montant prévu » ni « Graphique du budget », aucun refus inscrit.
- Contrôle visuel (hors essais) : HTML de `printHtml` avec la figure rendu par Chromium ; défaut vu et corrigé (valeur négative
  écrite sur le libellé de sa catégorie : place gardée sous le zéro), essais rejoués verts.
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` → « **Verdict : aucun chevauchement trouvé** » ;
  bloquants 0 ; à examiner : `UC_PARTAGE` UC-21 (huit fiches, connu) ; information : `ATTRIBUTION_DOUBLE · CH-134` (connu).

**Mutations** (11 essayées, 10 tuées ; essais : `bao-16-graphique` unitaire et unit-web, `bao-16-meteo-marches`) : M1 nombre non
fini admis (validation) : 1 rouge ; M2 `]]>` admis (validation) : 1 rouge ; M3 texte du SVG non échappé (échappement) : 2 rouges ;
M4 ton inconnu admis (validation) : 1 rouge ; M5 `printHtml` sans revalidation : 1 rouge ; M7 classeur sans les valeurs du
graphique : 1 rouge ; M8 figure sans `budgetChart` demandé : 1 rouge ; M9 mots du budget rétablis (n2) : 1 rouge ; M10 borne des
séries relâchée : 1 rouge ; M11 `budgetChart` lu sur un autre droit à l'écran : 1 rouge. **Survivante** : M6 (valeur d'attribut
sans `escapeXml`) — mutation équivalente aujourd'hui : aucune valeur venue du modèle n'atteint un attribut (noms, nombres et
couleurs de la palette viennent du code) ; l'échappement des attributs reste en défense, comme dans `svg-writer.ts`.

**Limites** :
- La figure est placée **après tous les tableaux** du document (règle des figures de `PrintDocument`, inchangée), pas au rang de
  l'encart « Budget » ; dans le classeur, ses valeurs suivent de même les tableaux.
- Un libellé de mesure ou d'enveloppe refusé par la validation (balise, contrôle, plus de 120 signes) remplace la figure par une
  phrase ; proposition prudente (l'export n'échoue pas), à revoir par la coordination si elle préfère un refus.
- Le tableau des valeurs de la figure répète les montants du tableau « Budget » (c'est le tableau équivalent du graphique, comme à
  l'écran).
- Vérification à la main sous Windows non faite ; « Répartition des cartes du tableau » hors de l'export (B6). **Non intégré**.

**Demandes** : D9 (encart des risques par `callIfAllowed`), D10 (une seule règle des cellules de graphique entre l'écran et le
noyau), D11 (réexport dans `BudgetCockpitChart.tsx`). **Questions** : aucune nouvelle.

### 2026-11-20 — session BAO-16, relance 3 (niveau 3) : validation et échappement dans le chemin d'impression (relecture de niveau 3 d'E5) — sur `claude/bao-16-exports`

Départ : tête distante de la branche (`c805f825`, E5 ; la copie locale était à `1f9eb29`, avancée par `git merge --ff-only`).
Conteneur neuf : `npm ci` d'abord. Jeton CH-131 tenu ; `print-html.ts` et `PRINT_CSP` **inchangés**. UC servi : **UC-15** ;
aucun UC clos. Seuls les constats m1 à m5 et les demandes de la relecture sont traités. **Non intégré** (D-265 : moment C unique,
par la coordination).

**Constats traités, un par un**
- **m1** (`chart-svg.ts`, `list`) : la longueur est lue **une fois**, contrôlée (entier sûr, ≥ 0, bornes), puis la liste est
  copiée **par index** (`Array.from({ length: n }, (_, i) => a[i])`), jamais par l'itérateur. Une longueur qui n'est pas un entier
  (liste mandataire qui répond « beaucoup ») est refusée au lieu d'être lue comme 0 (borne basse contournée). Essai : tableau de
  2 catégories dont l'itérateur en rend 5 000, avec 5 000 valeurs → refusé (avant : admis) ; valeurs piégées → 2 copiées ; séries
  piégées (50) → 1 ; liste mandataire → `VALIDATION`.
- **m2** (`chart-svg.ts`, règle des libellés) : aucune aide commune ne réunit les familles (relevé dans la Demande **BAO-16-D12**).
  La règle **importe** `CONTROL_CHARS` (`domain/board-print.ts` l. 39 : C0, C1, U+2028, U+2029) et ajoute une seule liste locale
  `INVISIBLE` (marques et isolats de direction U+061C, U+200E, U+200F, U+202A à U+202E, U+2066 à U+2069 comme `project-relay.ts`
  l. 24 ; largeur nulle U+200B à U+200D, U+2060, U+FEFF comme `board-paste.ts` ; U+FFFE, U+FFFF et moitiés isolées comme
  `xml.ts`). Message de refus : « caractère invisible ou de sens d'écriture » (le texte reçu n'est jamais recopié). Essais : un par
  famille (C0, C1, direction, largeur nulle, U+2028, U+2029, non-caractères, moitiés isolées), sur le titre, une catégorie, une
  série et la devise ; témoin : accents, `’`, tiret, espaces insécables, emoji en paire complète admis. Conséquence : une jointure
  U+200D (emoji composé) dans un libellé de mesure remplace la figure par la phrase d'E5 (même choix que `capture.ts`).
- **m3** (`DashboardExportButton.tsx`) : `dashboardExportText(plan, sections)` n'annonce le graphique du budget que si
  `budgetChart` est dans les **sections envoyées** ; le bouton calcule ces sections **une seule fois** (`useMemo` sur
  `dashboardExportSections(plan, project.id)`, même plan que le serveur) et la même promesse sert à la note et à l'appel
  (`sections: await pending`) : aucun droit relu à part. Essais : unit-web (compte sans `finance.budget` : aucune note ; avec : la
  note ; sections sans `budgetChart` : aucune note ; une seule décision dans le source) ; e2e : la boîte de Lou (sans budget) ne
  dit pas « graphique du budget » (relevé après l'envoi, qui attend la même décision).
- **m4**, trois mutations survivantes, tuées : **V2** (C1 retirés de la règle) par l'essai « contrôles C1 » ; **E2** (cellules du
  tableau équivalent non échappées, `print-html.ts` l. 163) par un essai `R&D < 5`, `A<1` et la devise `E&<2` (admis par la
  validation) relus `&amp;` / `&lt;` dans le tableau équivalent ; **D3** (figure sans encart « Budget », `dashboard-print.ts`
  l. 391) par l'essai « encart masqué, budget lu et graphique demandé : aucune figure » (témoin : encart affiché, une figure).
- **m5** (cette fiche) : R4 est dite « exécutée par BAO-16 sous le passage CH-146, accordé par la coordination » l. 386 et l. 578 ;
  même correction l. 499 (même phrase « tenue par la coordination », dans « Chevauchements »).
- **Demandes de la relecture** : D9, D10, D11 étaient déjà écrites (relance E5) ; inchangées. Nouvelle : **BAO-16-D12** (aide commune).

**Fichiers modifiés** : `src/core/documents/chart-svg.ts`, `src/renderer/components/print/DashboardExportButton.tsx`, cette fiche ;
essais : `tests/unit/bao-16-graphique.test.ts`, `tests/unit-web/bao-16-graphique.test.ts`, `tests/unit-web/bao-16-disposition.test.ts`
(appel à deux arguments de `dashboardExportText`), `tests/e2e/bao-16-tableau-de-bord.spec.ts`.

**Commandes exécutées et résultats réels**
- Rouge d'abord : `npx vitest run tests/unit/bao-16-graphique.test.ts` → « Tests 7 failed | 28 passed (35) » (m2 : six familles
  « expected 'accepté' to be 'VALIDATION' », C1 et C0 déjà refusés ; m1 : première écriture de l'essai refusée pour une autre
  raison, « Valeurs : liste vide », essai réécrit sur le scénario de la relecture, puis `-t m1` → « 1 failed | 34 skipped »,
  « expected 'accepté' to be 'VALIDATION' »). `npx vitest run tests/unit-web/bao-16-graphique.test.ts` → « Tests 1 failed |
  8 passed (9) » (« expected 'Les listes sont complètes…' not to match /graphique/i »). E2E rouge par la mutation U1 construite
  (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts
  --trace off`) → « 1 failed, 1 passed » (« Expected substring: not "graphique du budget" »). Les essais E2 et D3 sont verts dès
  l'écriture : ils servent à tuer les mutations survivantes.
- Vert : `tests/unit/bao-16-graphique.test.ts` → « Tests 35 passed (35) » ; unit-web `bao-16-graphique` et `bao-16-disposition` →
  « Tests 67 passed (67) ».
- Essais de l'impression : `npx vitest run` sur `tests/*/bao-16-*`, `bao-6-graphiques`, `documents-print-html`,
  `documents-export-*` (pdf-print, r41, vues), `schemas-*` (unit, unit-web, intégration), `onglets-projet-garde`,
  `ui-sombre-couleurs` → « Test Files 38 passed (38) ; Tests 829 passed (829) ».
- `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
- E2E : `node scripts/build.mjs` (0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts
  tests/e2e/bao-16-imprimer.spec.ts tests/e2e/cockpit.spec.ts --trace off` → « 4 passed (17.1s) » (rejoué après le retour de la
  mutation et un nouveau build).
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` → « Verdict : aucun chevauchement trouvé » (bloquants 0).

**Mutations** (10 jouées, 10 tuées ; 8 sur la validation et l'échappement) : V1 copie par `[...a]` rétablie : 1 rouge (m1) ;
V1b contrôle de l'entier retiré : 1 rouge (m1) ; V2 C1 retirés de `CONTROL_CHARS` (règle importée) : 1 rouge (C1) ; V3 marques
U+202A à U+202E et U+2066 à U+2069 retirées : 1 rouge ; V4 moitiés isolées admises : 1 rouge ; V5 largeur nulle réduite à
U+200E, U+200F : 1 rouge ; V6 U+FFFE, U+FFFF admis : 1 rouge ; E2 cellules du tableau équivalent sans `cell` : 1 rouge ; D3 figure
sans encart « Budget » : 1 rouge ; U1 note sur la seule présence de l'encart : 1 rouge unit-web, 1 rouge e2e.

**Limites** : la note de la boîte paraît quand la décision des droits est rendue (asynchrone, avant tout envoi) ; elle ne dit
pas le cas « budget lu mais non configuré ou sans mesure », où le serveur ne dessine rien (comme l'encart de l'écran). La liste
`INVISIBLE` reste locale jusqu'à la Demande D12. Vérification à la main sous Windows non faite ; « Répartition des cartes du
tableau » hors de l'export (B6). **Non intégré**.

**Demandes** : D12 (nouvelle) ; D9, D10, D11 inchangées. **Questions** : aucune nouvelle.

### 2026-11-21 — relance 4 (m6 de la contre-relecture de la relance 3) — sur `claude/bao-16-exports`

**Constat traité** : m6 — les droits étaient lus une fois à l'affichage (mémo sans compte ni droits) ; un droit retiré en cours
d'écran envoyait des sections périmées (refus inscrit pour rien, piège D-257).

**Fichiers** : `src/renderer/components/print/DashboardExportButton.tsx`, `tests/unit-web/bao-16-graphique.test.ts`.
Rien d'autre (ni chemin d'impression, ni serveur, ni contrat).

**Changement** : nouvelle `sendDashboardExport` : les sections sont relues au clic (`dashboardExportSections`) juste avant
l'envoi et rendues à la boîte (`setSent`) : la note « graphique du budget » suit les sections réellement envoyées. La lecture
anticipée (phrase de la boîte seulement) passe par `useQuery`, relue à toute notice `access_*` ou `workspace` (même filtre que
`useAccountKey` de `module-panels.tsx`, qui n'est pas exporté : aucune seconde aide écrite). Le `useMemo` a disparu.

**Essais** : rouges d'abord (ancien bouton : 2 rouges, `sendDashboardExport` absente) puis verts. `npm run typecheck` : sans
erreur ; `npm run lint:boundaries` : conformes ; `vitest run bao-16 dashboard onglets-projet-garde` : 12 fichiers, 210 essais
verts ; e2e après `node scripts/build.mjs` (`PROJECT_OS_REQUIRE_ACCESS=1`) `bao-16-tableau-de-bord`, `bao-16-imprimer`,
`cockpit` : 4 verts. Mutations : 3 tuées (sections figées, `onSections` retiré, `useMemo` rétabli).

**Limites** : l'essai du clic est au niveau de `sendDashboardExport` (rendu statique, pas de DOM) ; le suivi d'état `sent`
dans le composant (mutation « note figée sur la lecture anticipée ») n'est pas couvert par un essai : 1 mutation survivante.
**Non intégré**.

### Relance 5 — deux trous d'essais de la relance 4 (aucun changement de comportement)

- **Constats** : la note de la boîte après l'envoi (`sent ?? ahead.data`) n'était pas couverte ; aucun essai ne faisait de second clic après une perte de droit.
- **Fichiers** : `src/renderer/components/print/DashboardExportButton.tsx` (fonction pure `shownSections(sent, ahead)`, même résultat qu'avant) ; `tests/unit-web/bao-16-graphique.test.ts` (deux essais : second clic, note suivant `sent`).
- **Vérifié** : `npm run typecheck` et `npm run lint:boundaries` OK ; `vitest bao-16 dashboard onglets-projet-garde` : 12 fichiers, 212 essais verts ; `node scripts/build.mjs` puis e2e `bao-16-tableau-de-bord`, `bao-16-imprimer`, `cockpit` : 4 verts.
- **Mutations tuées** (essai rouge, puis fichier restauré) : (1) `sent` ignoré dans `shownSections` ; (2) cache des sections entre deux clics ; (3) note du graphique toujours affichée.
- **Limites** : pas de jsdom, donc le composant n'est pas rendu ; le branchement `shownSections(sent, ahead.data)` est contrôlé par lecture du source. Essais « rouges d'abord » : sortie des mutations ci-dessus, pas de rouge préalable sur le code d'origine (comportement inchangé).

### 2026-11-22 — Annonces de la coordination (P-6, D-267, moment A)

- **BAO-7 relance (D-267)** passe sur `src/core/documents/dashboard-print.ts`, fichier de BAO-16 : seulement `weatherTable`
  (l. 306-312) et son appel l. 344, pour écrire « Votre compte ne lit pas la météo de ce projet. » quand la section `weather` n'a
  pas été lue ; et un cas ajouté à `tests/unit/bao-16-meteo-marches.test.ts`. CH-153. *(Orchestrateur, moment A, D-267.)*
- **BAO-8 étape 2 (D-267, réponse 2)** passe sur `src/core/documents/print-workbook.ts` : une option **additive** de cellules typées
  (montant en euro, date, pourcentage, texte) ; le rendu des autres appelants (tableau de bord, portefeuille) ne change pas, essai
  d'égalité à l'octet à l'appui. CH-160. *(Orchestrateur, moment A, D-267.)*
- La relance 6 de BAO-16 (D12, D9, D10, D11) ne touche ni l'un ni l'autre de ces passages. *(Orchestrateur, moment A, D-267.)*

### 2026-11-22 — session BAO-16, relance 6 (D-267) : D12, D9, D10, D11 — sur `claude/bao-16-exports`

Partie de `0e4d750c` (tête de `claude/scr-integration`). UC-15, UC-18 : aucun UC clos.

- **D12 — fait.** `hasInvisibleChar(value, { tab?, lineBreaks? })` ajoutée à la fin de `src/core/domain/text.ts` (rien
  d'existant modifié) : contrôles `\p{Cc}` (tabulation et U+000A / U+000D seulement avec l'option), U+2028, U+2029, marques et
  isolats de direction, `\p{Default_Ignorable_Code_Point}`, `\p{Noncharacter_Code_Point}`, moitiés isolées. Règle des emoji
  (D-267, réponse 1, lecture 1 et proposition d'ORCH) : ZWJ seulement entre deux pictogrammes, avec au plus un sélecteur
  U+FE0E / U+FE0F ou un modificateur de teinte entre le premier et lui ; U+FE0E / U+FE0F seulement juste après un pictogramme.
  `chart-svg.ts` importe l'aide, retire `INVISIBLE` et son commentaire ; phrase du refus inchangée ; le refus « caractère de
  contrôle » (`CONTROL_CHARS`) reste avant. Copies listées dans la section de la relance : non touchées.
- **D9 — fait.** `RisksCockpitCard.tsx` lit `risks.register` par `callIfAllowed` ; `null` → « Votre compte ne lit pas les
  risques de ce projet. ». L'e2e `bao-16-tableau-de-bord` ne donne plus `'risks'` à Lou (commentaire retiré).
- **D10 — fait.** `chart/model.ts` importe du noyau `chartValueText`, `CHART_MISSING`, `ChartTone`, `ChartUnit` ;
  `valueText = chartValueText` (toujours exporté) ; `ChartTone` / `ChartUnit` réexportés ; `missingText` emploie
  `CHART_MISSING` ; `tableRows` inchangé. Annonce P-6 écrite au journal de BAO-19 avant le premier commit.
- **D11 — fait.** `bao-6-graphiques.test.ts` l. 18 importe du noyau ; réexport retiré de `BudgetCockpitChart.tsx` ;
  `tests/unit-web/bao-16-graphique.test.ts` l. 102 lit `core.budgetCockpitChartModel`.

**Écarts annoncés (à accepter ou refaire à la fusion)**
- `chart-svg.ts` : l'import est ajouté à la ligne existante `import { plural } from '../domain/text';` (l. 30, juste hors de
  la borne « l. 29 ») plutôt qu'en import double du même module.
- `tests/unit-web/bao-16-graphique.test.ts` l. 65 : au lieu de `expect(core.budgetCockpitChartModel).toBe(core.budgetCockpitChartModel)`
  (toujours vrai), la ligne vérifie `expect(screen).not.toHaveProperty('budgetCockpitChartModel')` : preuve que le réexport est
  retiré ; l'emploi du noyau reste prouvé par la lecture de la source (l. 66-68).

**Fichiers** : `src/core/domain/text.ts`, `src/core/documents/chart-svg.ts`, `src/renderer/features/risks/RisksCockpitCard.tsx`,
`src/renderer/components/chart/model.ts`, `src/renderer/features/finance/BudgetCockpitChart.tsx`,
`tests/unit/texte-invisibles.test.ts` (nouveau), `tests/unit/bao-16-graphique.test.ts` (cas D12), `tests/unit-web/bao-16-graphique.test.ts`
(l. 65, 102), `tests/unit-web/bao-6-graphiques.test.ts` (l. 18), `tests/e2e/bao-16-tableau-de-bord.spec.ts` (l. 187-189),
`docs/chantiers/BAO-19-AGILE.md` (annonce P-6), cette fiche.

**Rouges d'abord (sortie relevée)**
- `vitest tests/unit/texte-invisibles.test.ts tests/unit/bao-16-graphique.test.ts` : « Failed Tests 22 » (aide absente ; « titre
  Équipe 👨‍👩‍👧: expected 'VALIDATION' to be 'accepté' »).
- e2e `bao-16-tableau-de-bord` sans `'risks'` pour Lou : « 1 failed », refus reçu `[ "risks.register" ]`.

**Verts**
- `npm run typecheck` : sortie sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `vitest texte-invisibles, bao-16-graphique, text-normalisation, text-plural` : « Test Files 4 passed », « Tests 65 passed ».
- `vitest unit-web/bao-6-graphiques, unit-web/bao-16-graphique` : « 2 passed », « Tests 64 passed ».
- `vitest unit-web/bao-6-echarts-rendu, bao19-graphique-modele, bao19-textes, bao8-prevision-ecran` : « Tests 24 passed » ;
  `raid-onglet, bao-16-disposition, ux-gains-rapides, m1-mots-ecrans` : « Tests 155 passed ».
- `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` `bao-16-tableau-de-bord`,
  `risks`, `cockpit`, `bao-6-graphiques` : « 6 passed (28.3s) » ; après les mutations, rebuild et `bao-16-tableau-de-bord` : « 2 passed ».

**Mutations (une à la fois, fichier remis, chacune tuée)**
1. ZWJ admis partout : 4 rouges (dont « ZWJ refusé entre deux lettres… »).
2. Sélecteur admis après une lettre : 2 rouges.
3. `Default_Ignorable_Code_Point` retiré : 3 rouges.
4. `RisksCockpitCard` revenu à `call` (rebuild) : e2e « 1 failed », refus `risks.register`.
5. `valueText` de l'écran différent du noyau : `unit-web/bao-16-graphique` « 2 failed » (« mêmes textes de valeurs que l’écran
   pour chaque unité », « tableau équivalent… »).

**Limites** : touches (« 1️⃣ ») et drapeaux de régions encore refusés (question 5) ; les autres copies locales restent à
migrer une par une (liste de la relance, plus `backend/workspace/layout.ts`) ; pas de jsdom : la phrase `null` de l'encart des
risques n'est pas rendue par un essai unitaire, elle est prouvée par l'e2e (aucun refus) et par lecture de la source.

### 2026-11-22 — session BAO-16, relance 7 (D-267, réponse 5 ; m1, m3 ; demande D3 de BAO-8) — sur `claude/bao-16-exports`

Partie de `e84f400d` (tête de la branche). UC-15, UC-18 : aucun UC clos.

**Note sur l'historique (m1)** : le commit `723c5ef9` pris seul ne passait pas `npm run typecheck` (accès par index sur le
tableau des caractères dans `hasInvisibleChar`, `noUncheckedIndexedAccess`) ; corrigé dans `e84f400d` (aide `at(k)` qui
rend `''` hors du tableau). Seule la tête `e84f400d` est à intégrer.

- **Emoji (D-267, réponse 5) — fait.** `hasInvisibleChar` (`src/core/domain/text.ts`) admet en plus : la touche
  `[0-9#*]` U+FE0F U+20E3 (U+FE0F n'y est admis que suivi de U+20E3 ; sans U+FE0F, la touche était déjà admise) ; le drapeau
  de subdivision U+1F3F4, 1 à 6 étiquettes U+E0061-U+E007A ou U+E0030-U+E0039, U+E007F (`FLAG_TAG`, `MAX_FLAG_TAGS = 6`).
  Paires d'indicateurs régionaux, teintes et ZWJ : inchangés (déjà admis). Toujours refusés : étiquette seule, après un
  autre caractère que U+1F3F4, plus de 6, sans U+E007F, sans étiquette, U+E007F doublé, étiquette majuscule ou espace ;
  U+FE0F après un chiffre sans U+20E3. Question 5 corrigée (réponse reçue, « drapeaux de subdivision »).
  **Lecture de la décision** : la réponse 5 n'est pas encore écrite dans la ligne D-267 de `docs/DECISIONS.md` (ni sur
  cette branche, ni sur `claude/scr-integration` à `0e4d750c`) ; appliquée d'après la relance 7 d'ORCH, à recopier par
  l'orchestrateur.
- **m3 — fait.** `tests/e2e/bao-16-tableau-de-bord.spec.ts` (après la ligne du budget, vers l. 200) : Lou voit « Votre compte
  ne lit pas les risques de ce projet. » dans l'encart `[data-cockpit="risques"]` ; le relevé « aucun refus » qui suit couvre
  toujours l'encart.
- **Demande D3 de BAO-8 — faite.** `ScreenExportDialog` (`src/renderer/components/print/ScreenExportDialog.tsx`) reçoit
  `formatDetails?: Partial<Record<ScreenExportFormat, string>>`, facultatif : le détail donné remplace celui de
  `SCREEN_EXPORT_FORMATS_LABELS` pour ce format seul ; `ScreenExportButton` le transmet (props passées telles quelles).
  Tableau de bord et portefeuille : inchangés (ils ne le passent pas). Le texte du détail du budget est à écrire par BAO-8.
  Annonce écrite au journal de la fiche BAO-8.

**Fichiers** : `src/core/domain/text.ts`, `tests/unit/texte-invisibles.test.ts` (7 cas ajoutés),
`src/renderer/components/print/ScreenExportDialog.tsx`, `tests/unit-web/bao-16-export-detail-format.test.ts` (nouveau),
`tests/e2e/bao-16-tableau-de-bord.spec.ts` (2 lignes), `docs/chantiers/BAO-8-BUDGET-COMPLET.md` (annonce, ajout seul),
cette fiche.

**Rouges d'abord (sortie relevée)**
- `vitest tests/unit/texte-invisibles.test.ts` : « Tests 3 failed | 27 passed (30) » (« 1 FE0F 20E3: expected true to be
  false » ; « "🏴󠁧󠁢󠁥󠁮󠁧󠁿": expected true to be false » ; « a: expected true to be false »). Les cas de refus passaient déjà.
- `vitest tests/unit-web/bao-16-export-detail-format.test.ts` : « Tests 2 failed | 1 passed (3) » (« expected … to contain
  '— classeur d’une feuille, montants en…' »).
- e2e m3 : la phrase existait déjà (D9) ; l'essai est donc prouvé par mutation (ci-dessous, 5).

**Verts**
- `vitest tests/unit/texte-invisibles.test.ts` : « Tests 30 passed (30) » ; `vitest tests/unit-web/bao-16-export-detail-format.test.ts` :
  « Tests 3 passed (3) ».
- Appelants et voisins de l'aide, un seul vitest : `texte-invisibles`, `text-plural`, `t10-recherche-domaine`, `core-domain`,
  `text-normalisation`, `unit/bao-16-graphique`, `connectors-policy`, `aud-5-pluriels-serveur`, `aud-3-pluriels`,
  `unit-web/bao-6-graphiques`, `unit-web/bao-16-graphique`, `integration/e-methode-assistant`, `integration/bao-16-tableau-de-bord` :
  « Test Files 13 passed (13) », « Tests 225 passed (225) ».
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-16-tableau-de-bord.spec.ts` :
  « 2 passed (11.5s) ».

**Mutations (une à la fois, fichier remis, chacune tuée)**
1. `MAX_FLAG_TAGS = 7` : 1 rouge (plus de 6 étiquettes).
2. `tags >= 0` : 1 rouge (U+1F3F4 U+E007F sans étiquette).
3. U+FE0F admis après un chiffre sans U+20E3 : 1 rouge (« "1️": expected false to be true »).
4. U+E007F non exigé : 1 rouge (drapeau sans fin).
5. Étiquettes majuscules admises (U+E0041 à U+E007A) : 1 rouge.
6. Drapeau admis après toute base suivie d'une étiquette : 2 rouges (étiquette après une lettre, après un autre pictogramme).
7. Phrase de `RisksCockpitCard` changée (rebuild) : e2e « 1 failed » (« locator('[data-cockpit="risques"]') … toContainText »).
   Fichier remis, `git diff` vide, rebuild 0.

**Limites** : ZWJ après une touche ou un drapeau de subdivision (suites rares, hors de la demande) reste refusé ; les autres
copies locales des caractères invisibles restent à migrer une par une ; suite vitest complète non rejouée ; Windows non
vérifié.

### 2026-11-23 — session BAO-16, relance 8 (D-268 ; CH-165) — sur `claude/bao-16-exports`

**UC** : UC-15, UC-18 (libellés) ; aucun UC clos. Niveau 2. Départ : `374a9479` (`claude/scr-integration`).

**Fait**
- `src/core/domain/text.ts` (passage borné CH-165, l. 69 et 102 seulement) : un drapeau de subdivision exige au moins 3
  étiquettes (`tags >= 3`, `MAX_FLAG_TAGS` inchangé) ; commentaire « 3 à 6 étiquettes ». Aucune seconde implémentation (CH-12).
- `tests/unit/texte-invisibles.test.ts` : cas « 3 à 6 » (`fr7`, `fr75`, `usca`, `gbsct9` admis) ; nouveau cas « 1 ou 2
  étiquettes refusé » (`a`, `fr`) ; témoin U+20E3 hors touche admis (« a » et « Étape » + U+20E3).

**Rouge d'abord** : `vitest tests/unit/texte-invisibles.test.ts` : « 1 failed | 31 passed (32) » (« a: expected false to be true »).
Le témoin U+20E3 passait déjà (comportement conservé, attendu).

**Verts**
- `texte-invisibles` : « Tests 32 passed (32) ».
- Voisins de la relance 7 (13 fichiers, un seul vitest) : « Test Files 13 passed (13) », « Tests 227 passed (227) ».
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. »

**Mutations (fichier remis après chacune, chacune tuée)**
1. `tags >= 2` : 1 rouge (cas `fr`). 2. `tags >= 4` : 1 rouge (cas `fr7`). 3. U+20E3 ajouté aux refusés : 2 rouges (touches, témoin).

**Limites** : e2e non rejoués (aucun parcours de l'écran touché) ; suite vitest complète non rejouée ; `npm ci --ignore-scripts`
exécuté pour disposer de vitest (aucune dépendance ajoutée, `git status` ne montre aucun changement de verrou).

- 2026-11-23 — **annonce P-6 (D-269 et D-270, moment A, ORCH)** : passage borné **CH-170** de BAO-8 (étape 4, sous-étape 4a) sur
  `src/core/documents/dashboard-print.ts` : dans le tableau des alertes du budget (l. 196), le libellé « Dépassement à expliquer »
  pour une alerte `kind === 'paid_overrun'` au lieu de « Seuil d'alerte » ; rien d'autre. Les essais du tableau de bord sont rejoués
  par BAO-8. *(Orchestrateur, moment A, D-269 et D-270.)*

- 2026-11-24 — **annonce P-6 (D-271, moment A, ORCH)** : passage borné **CH-213** de BAO-8 (sous-étape 4a, relance 1 ; prolonge CH-170)
  sur `src/core/documents/dashboard-print.ts` : dans le tableau des alertes du budget (l. 196), le libellé d'une alerte de dépassement
  est lu par `kind` dans l'aide de libellé exportée par `src/core/finance/budget-export.ts` (« Dépassement à expliquer » pour
  `paid_overrun`, « Dépassement du commandé » pour la valeur nouvelle `paid_overrun_optional`) ; « Seuil d'alerte » et « Dépassement »
  inchangés pour les autres alertes ; rien d'autre. Les essais du tableau de bord (`bao-16-*`) et `bao8-classeur-egalite` sont rejoués
  par BAO-8. *(Orchestrateur, moment A, D-271.)*

- 2026-11-24 — **annonce P-6 (D-271, réponse 9, moment A, ORCH)** : passage borné **CH-224** de BAO-8 (sous-étape 4a, relance 1, partie « Mots de l'outil ») sur
  `src/core/documents/portfolio-print.ts` l. 80 : colonnes « Budget commandé » et « Budget payé » au lieu de « Budget engagé » et « Budget
  réalisé » ; rien d'autre. Les essais de l'export du portefeuille sont rejoués par BAO-8. *(Orchestrateur, moment A, D-271.)*

### 2026-11-26 — annonce P-6 de la coordination (D-271, réponse 25 ; BAO-8, passage CH-224 élargi)

Passage borné accordé à BAO-8 (relance des réserves de 4b et du portefeuille) sur `src/core/documents/portfolio-print.ts` : une
colonne « Dépassement du payé » juste après « Dépassement » dans la table « Détails par projet » (libellé de la sorte par
`paidOverrunAlertLabel`, mêmes mots que l'écran ; « — » sans sorte ; endroits : `detailRow` l. 58, colonnes l. 80, une ligne d'import ;
recalé le 2026-11-27 après la relecture du moment A), et l'attente de `tests/unit/bao-16-portefeuille-document.test.ts`
prolongée d'autant ; rien d'autre. Réponse du propriétaire : « Oui, une colonne de plus (Recommandé) ». *(Orchestrateur, moment A, D-273.)*

### 2026-11-27 — annonce de la coordination (P-6, D-274, budget)

- **CH-254** : `tests/integration/bao-16-tableau-de-bord.test.ts` rougira peut-être par BAO-10 étape 4 (champ « Date de paiement » de la
  méthode d'exemple) ; la coordination l'aligne au moment C de BAO-10, vous n'avez rien à faire. Réponse 75 : aucune alerte nouvelle,
  donc aucun changement pour `dashboard-print.ts`. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — session BAO-16, lot 0 du nettoyage des textes (D-274, CH-243 ; réserve m2) — sur `claude/bao-16-exports`

Départ : `791f7ec09` (tête de `claude/orch-sauvegarde`). **UC** : UC-15, UC-18 (libellés) ; aucun UC clos. Lots C, D, G, A, B et
E : **non faits** (hors de cette session). Commit du code : `9bd27045b`.

**Machine (vérifiée)** : `node_modules` présent, `node_modules/electron/dist` présent, `build/one` (`linux-x64`, `win32-x64`),
`build/access` (`project-os-access.jar`…), `/usr/bin/bwrap` présent. Copie de travail **superficielle** au départ
(`git rev-parse --is-shallow-repository` : `true`).

**Contrôles avant travail (P-8, CTRL-5)** : `git fetch --all --prune` fait. `node scripts/controle/check-overlaps.mjs --chantier
BAO-16` **n'a pas abouti** : deux essais, arrêt « JavaScript heap out of memory » (sortie 134), avant et après `git fetch
--unshallow` ; **limite**, à rejouer par la coordination. `npm run lint:overlaps` (statique) : « **Verdict : aucun chevauchement
trouvé** ».

**Fait, point par point**
- `src/core/domain/text.ts` (l. 1-53 identiques, `diff` vide ; `isBlankText` non touchée) :
  - `CONTROL_CHARS`, écrite `new RegExp('[\\u0000-…\\u2029]')`, sans drapeau, même `source` que l'ancienne de `board-print.ts`.
  - `stripInvisibleChars(value, { tab?, lineBreaks?, replacement? = '' })`, `firstInvisibleChar(value, options)` et le type
    `InvisibleCharOptions` ; `hasInvisibleChar` réécrite dessus, même sens (les 32 cas d'avant restent verts).
  - **Un seul parcours** (`scanInvisibleChars`) : une expression « suspecte » unique (`SUSPECT` : familles d'`INVISIBLE_CHAR`
    plus U+200D, U+FE0E, U+FE0F, U+20E3, U+1F3F4 et les étiquettes) saute d'un suspect à l'autre ; chaque suspect est jugé
    d'après ses voisins **dans le texte d'origine** ; jamais d'`Array.from`. Texte sans rien à retirer : rendu tel quel.
  - **m2** : `subdivisionFlagEnd` ; `FLAG_REGION` (deux premières étiquettes, lettres seules), avec le commentaire d'hypothèse
    R3 (« aucune subdivision valide du CLDR n'a une région chiffrée ; à revoir si le CLDR en publie une ») ; 3 à 6 étiquettes,
    `MAX_FLAG_TAGS` inchangé ; un faux drapeau n'est pas sauté, ses étiquettes sont refusées.
  - Commentaire de tête mis à jour ; **un U+FE0F brut** trouvé dans l'ancien commentaire (l. 115, « touche ») est retiré
    (B1 ; non cité par le constat de la section, trouvé par l'essai B1).
- `src/core/domain/board-print.ts` l. 38-39 : `export { CONTROL_CHARS } from './text';` **plus** `import { CONTROL_CHARS } from
  './text';` (une réexportation seule ne crée pas de nom local, et `printColumnLabel` l'emploie : sans l'import, le typecheck
  échoue). Trois lignes à la place de deux (commentaire gardé) ; rien d'autre. `exportedNames` ne compte ni l'une ni l'autre.
- `tests/unit/texte-invisibles.test.ts` : l. 20, 21, 87, 98, 103, 106, 107 réécrites en échappements, mêmes valeurs (drapeaux
  d'Angleterre, d'Écosse et du pays de Galles écrits point par point) ; ajouts sous `it.each` : m2 (6 refusés, 5 témoins),
  corpus de 400 textes (dont 200 au moins refusés) sous quatre jeux d'options (équivalence, rien de refusé ne reste,
  idempotence, `replacement: '?'`, `firstInvisibleChar` nul exactement quand rien n'est refusé), 11 cas nommés de nettoyage dans
  le contexte d'origine (dont les quatre de la fiche), `replacement '?'`, `firstInvisibleChar` (9 cas et les options),
  `CONTROL_CHARS` (source, drapeaux, même objet que celui de `board-print.ts`), coût, B1 (source de `text.ts` et de l'essai).
- Annonce P-6 de SONDAGES-REUNIONS : déjà écrite par la coordination ; confirmation de la session ajoutée à son journal.

**Rouge d'abord** (nouvel essai contre `text.ts` et `board-print.ts` de `791f7ec09`) : « Tests 54 failed | 53 passed (107) » :
toutes les aides absentes (« strip is not a function »), m2 (6 régions), `CONTROL_CHARS` (absente de `text.ts`), B1 sur
`text.ts` (« expected [ 'U+FE0F' ] to deeply equal [] »). Ancien essai lu par la même règle : l. 20 (U+00AD U+034F U+2060
U+3164 U+FE00), 21 (U+FDD0 U+FDEF U+FFFE U+FFFF), 87 (U+FE01 U+FFFE), 98 et 103 (U+FE0F), 106-107 (étiquettes) : conforme au
constat de la section.

**Verts**
- `vitest tests/unit/texte-invisibles.test.ts` : « Tests 107 passed (107) ».
- Treize voisins de la relance 7 + `t9-impression-domaine` (un seul vitest) : « Test Files 14 passed (14) », « Tests 313 passed
  (313) » (`bao-16-graphique` unité et `unit-web` compris).
- Autres importeurs de `board-print.ts`, `timeline-print.ts` et du contrat d'impression (`bao-16-meteo-marches`,
  `bao8-cout-final`, `plan-pdf-textes`, `bao8-mots-outil`, `bao-16-disposition` unité et `unit-web`, `plan-pdf-timeline-print`,
  `bao8-depassement-outil`, `bao8-classeur-egalite`, intégration `t9-impression-forge`, `t9-impression-api`, `plan-pdf-api`,
  `t9-sans-effet`, `unit-web/t9-impression-ecrans`) : « Test Files 14 passed (14) », « Tests 295 passed (295) ».
- `sondages-compte-rendu` (importe `isBlankText` par `minutes-text.ts`) : « Tests 121 passed (121) ».
- `npm run typecheck` : sans erreur (sortie 0) ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ;
  `npm run lint:overlaps` : « Verdict : aucun chevauchement trouvé ».

**Mutations (une à la fois, `text.ts` remis après chacune, `cmp` vide à la fin ; chacune tuée)**
1. Moitiés isolées non retirées par `stripInvisibleChars` : 6 rouges.
2. ZWJ retiré du texte nettoyé : 7 rouges.
3. Jugement sur le texte déjà nettoyé (chaque signe jugé après le préfixe nettoyé ; mutation bornée aux textes de moins de 1 000
   signes : la première version, quadratique, bloquait l'essai de coût) : 8 rouges.
4. `replacement` ignoré : 1 rouge (« a?b »).
5. U+1F3F4 oublié par la sortie rapide : 10 rouges. **Écart avec la fiche** : le symptôme n'est pas « un faux drapeau passe »
   mais « un vrai drapeau est refusé » (ses étiquettes, jugées seules, sont des ignorables).
6. `firstInvisibleChar` qui rend le dernier point : 5 rouges.
7. `CONTROL_CHARS` avec le drapeau `u` : 1 rouge.
8. m2 (1) `FLAG_REGION` remplacée par `FLAG_TAG` : 8 rouges. 9. m2 (2) première étiquette non contrôlée : 2 rouges (`1ab`…).
10. m2 (3) seconde non contrôlée : 2 rouges (`f1a`…). 11. m2 (4) `tags >= 2` : 1 rouge (`fr`).

**Note d'outillage (constat, à signaler)** : dans cette session, l'outil d'écriture convertissait le texte `\u` suivi de quatre
chiffres hexadécimaux en caractère brut. Les fichiers ont donc été écrits avec un marqueur remplacé ensuite par script, puis
relus octet par octet (`od -c`). Les caractères bruts de l'ancien essai viennent peut-être de la même cause ; l'essai B1 garde
désormais `text.ts` et l'essai.

**Push** : premier push refusé (copie superficielle : Git ne voyait pas que `942864b87`, tête distante, est un ancêtre). Après
`git fetch --unshallow origin claude/bao-16-exports`, `git merge-base --is-ancestor` l'a confirmé : push en avance rapide, sans
fusion ni réécriture.

**Limites** : `check-overlaps --chantier BAO-16` non abouti (mémoire) ; suite vitest complète non rejouée ; e2e non rejoués (aucun
écran touché ; `t9-imprimer-colonnes` non rejoué) ; Windows non vérifié ; borne de coût de 200 ms mesurée sur cette machine
seulement. **Points ouverts** : aucun appelant ne passe encore par `stripInvisibleChars` ni `firstInvisibleChar` (lots C, D, G,
A, B, E à venir) ; lots C à E et inscription au registre (CH-243 à CH-249) : coordination.

### 2026-11-27 — session BAO-16, lot C du nettoyage des textes (D-274, CH-244) — sur `claude/bao-16-nettoyage-c`

Départ : `01b5dab13` (tête de `claude/orch-sauvegarde`). **UC** : UC-32 (texte d'un assistant) ; aucun UC clos. Lots D (autre
branche), G, A, B, E : non faits ici. `backup/**` non touché.

**Machine (vérifiée)** : `node_modules` présent (320 entrées), Electron présent dans `node_modules/.bin`, `build/access` présent,
`/usr/bin/bwrap` présent ; `build/one` non listé en détail (aucun essai de ce lot n'en dépend).

**Fichiers modifiés** : `src/backend/modules/providers/answer.ts` (l. 50-65 : `plain` seulement + un import) ;
`tests/unit/bao-16-reponse-controles.test.ts` (nouveau, 16 essais) ; cette fiche ; `docs/chantiers/AP-0-PLAN.md` (annonce P-6).

**Changement** : `plain` lit `CONTROL_CHARS` (version à drapeau `g`, même `source`). `\r\n?` → `\n` ; tabulation et `\n` gardés ;
U+2028 et U+2029 → `\n` ; tout autre contrôle (C0, DEL, C1) retiré. R8 : retrait de U+202A à U+202E et U+2066 à U+2069 gardé,
réécrit en `\uXXXX`, nommé en commentaire (`DIRECTION_MARKS`) comme exception admise à CH-12. U+00AD, liants, U+200E, U+200F, U+2060 :
inchangés (témoins). Aucun caractère invisible brut dans la source (un essai le contrôle).

**Essais rouges d'abord** : `npx vitest run tests/unit/bao-16-reponse-controles.test.ts` → « Tests 5 failed | 11 passed (16) »
(C1 ×2, U+2028, U+2029, lecture de `CONTROL_CHARS`). Puis vert : « Tests 16 passed (16) ».

**Mutations (chacune tuée, `answer.ts` remis après chacune)** : (1) `stripInvisibleChars` à la place des contrôles seuls : 5 rouges
(dont les témoins U+00AD, U+200E/U+200F, U+2060) ; (2) U+2028/U+2029 retirés au lieu de devenir `\n` : 2 rouges.

**Rejeu** : `npx vitest run providers- c1- tests/unit/ap- providers-secret-confinement bao-16-reponse` → « Test Files 32 passed
(32), Tests 369 passed (369) » ; `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « conformes » ;
`npm run lint:overlaps` : « Verdict : aucun chevauchement trouvé ».

**Limites** : suite complète et e2e non rejoués ; l'essai du rejeu d'opération (B2) ne s'applique pas : `plain` est pure, sans
refus nouveau. Point ouvert : aucun nouveau. *(Session BAO-16, lot C.)*

### 2026-11-27 — session BAO-16, lot D du nettoyage des textes (D-274, CH-245) — sur `claude/bao-16-nettoyage-d`

Départ : `01b5dab13` (tête de `claude/orch-sauvegarde`, vérifiée par `git fetch` : identique). **UC** : UC-03 (nom d'une sauvegarde
programmée) ; aucun UC clos. Commit du code : `0216eac8d`. Niveau 3 (sauvegarde et sécurité) : relecture indépendante à prévoir
par la coordination ; elle n'est pas faite par cette session.

**Machine (vérifiée)** : `node_modules` présent (320 entrées), `node_modules/electron/dist` présent, `build/one` (`linux-x64`,
`win32-x64`), `build/access` (`project-os-access.jar`, `jackcess-5.0.3.jar`…), `/usr/bin/bwrap` présent. Copie de travail
superficielle (`git rev-parse --is-shallow-repository` : `true`).

**Contrôles avant travail** : `npm run lint:overlaps` (statique) : « Verdict : aucun chevauchement trouvé ». `check-overlaps.mjs
--chantier BAO-16` (complet) **non rejoué** : il n'avait pas abouti au lot 0 (mémoire) ; limite, à la coordination.

**Fait** [Résultat vérifié]
- `src/backend/modules/backup/schedule.ts`, passage l. 182-197 : la constante `INVISIBLE` et son commentaire sont remplacés par
  `cleanWorkspaceName` (non exportée) : `normalize('NFC')`, puis `\s+` → une espace, puis `withoutInvisibleChars` de
  `capture.ts` (importée, non touchée) ; `scheduledFileName` l'appelle avant `portableFileName`. `CONTROL_OR_RESERVED`,
  `safeName`, la rotation et tout le reste du fichier : inchangés.
- **Écart annoncé** : **une ligne d'import** ajoutée en tête du fichier (l. 36, hors du passage l. 182-197) ; sans elle la
  fonction ne peut pas être appelée. Rien d'autre hors du passage.
- `tests/integration/bao-16-nettoyage-d.test.ts` (nouveau, zone `tests/integration/bao-16-*.test.ts`) : 32 essais. Les essais
  `backup-*` et `sav-*` ne sont pas modifiés.
- Annonce P-6 écrite au journal de `docs/chantiers/SAV-sauvegarde-export.md` (branche ancienne de SAV, R11).

**Ce qui change pour la personne** (nouvelles sauvegardes seulement), vérifié par l'essai :
- tabulation, saut de ligne, retour chariot, tabulation verticale, saut de page, U+FEFF : une espace (avant : `_` pour les
  contrôles C0, et U+FEFF retiré, deux mots collés) ;
- U+00AD, U+061C, U+034F, U+3164, sélecteur de variante hors de sa place, étiquettes : retirés (avant : gardés) ;
- autre contrôle C0 : retiré (avant : `_`) ;
- les invisibles ne consomment plus la place du nom (borne de 60 appliquée après le nettoyage).

**Écarts avec la fiche** [Constat vérifié par l'essai rouge]
- U+2028 et U+2029 donnaient **déjà** une espace avant le lot (`\s+` de `portableFileName`) : pas un changement.
- Une **moitié isolée** de paire UTF-16 est maintenant **retirée** (avant : `_`, par `portableFileName`) : conséquence de
  `withoutInvisibleChars`, non écrite dans la fiche.
- **Contrôles C1** (U+0080 à U+009F) et **non-caractères** (U+FFFE…) : **gardés**, comme avant. Ni `withoutInvisibleChars`
  (figée, D12) ni `portableFileName` ne les retirent. L'essai fige ce comportement comme témoin ; voir la demande BAO-16-D13.

**Rouge d'abord** (essai contre `schedule.ts` de `01b5dab13`) : « Tests 20 failed | 12 passed (32) » : 6 cas de blancs
(`'Mon_Espace…'` au lieu de `'Mon Espace…'`, `'MonEspace…'` pour U+FEFF), 10 cas d'invisibles (U+00AD, U+061C, sélecteurs,
étiquettes, C0, moitié isolée, nom de repli…), la borne de longueur, la liste hostile, l'intégration (le nom gardait U+00AD)
et le contrôle B1 du passage (repère absent). Les 12 verts d'avant sont les témoins (dont le cas de `backup-schedule-echeances`
l. 248, U+2028, U+2029, la famille, le cœur).

**Verts**
- `vitest run tests/integration/bao-16-nettoyage-d.test.ts` : « Tests 32 passed (32) ».
- Rejeu, un seul vitest (`tests/unit/backup-`, `tests/unit/sav-`, `tests/integration/backup-`, `tests/integration/sav-`, plus
  l'essai du lot) : « Test Files 33 passed (33) », « Tests 565 passed (565) », sortie 0.
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `npm run
  lint:overlaps` : « Verdict : aucun chevauchement trouvé ».

**Mutations (une à la fois, `schedule.ts` remis après chacune, `cmp` vide à la fin ; chacune tuée)**
1. Pas de regroupement des blancs : 7 rouges (« MonEspace »).
2. `CONTROL_OR_RESERVED` remplacé par `hasInvisibleChar` dans `safeName` : 1 rouge (intégration : la sauvegarde inscrite sous
   un nom qui porte U+00AD reste dans le dossier, non tournée).
3. `stripInvisibleChars` à la place de `withoutInvisibleChars` : 2 rouges (la famille garde ses liants ; un C1 est retiré).

**Note d'outillage** : comme au lot 0, l'outil d'écriture a converti des `\uXXXX` en caractères bruts ; l'essai a été réécrit
par script en échappements, et son dernier bloc (B1) contrôle l'essai lui-même et le passage de `schedule.ts`.

**Limites** : aucun parcours sur le produit assemblé ni e2e (aucun écran touché) ; suite vitest complète non rejouée ; Windows
non vérifié ; relecture indépendante de niveau 3 non faite ; `check-overlaps --chantier` complet non rejoué. Le lot n'est pas
« terminé » avant l'intégration vérifiée sur l'assemblage. **Points ouverts** : BAO-16-D13 (C1 et non-caractères).

### 2026-11-27 — session BAO-16, lot G du nettoyage des textes (D-274, CH-246) — sur `claude/bao-16-nettoyage-g`

Départ : `1260254c5` (tête de `claude/orch-sauvegarde`, déjà dans la copie). **UC** : UC-38 (panneau d'une extension) ; aucun UC
clos. Commit du code : `ab773314f`. Niveau 3 (frontière de sécurité des extensions, ADR-N8) : relecture indépendante à prévoir
par la coordination ; elle n'est pas faite par cette session.

**Machine (vérifiée)** : `node_modules` présent (320 entrées), `node_modules/electron/dist` présent, `build/one` (`linux-x64`,
`win32-x64`), `build/access` (`project-os-access.jar`, `jackcess-5.0.3.jar`…), `/usr/bin/bwrap` présent ; Node v22.23.5. Copie
superficielle (`git rev-parse --is-shallow-repository` : `true`).

**Numéros de ligne recalés sur `1260254c5`** [Constat vérifié] : aucun n'a bougé. `src/core/extensions/panel.ts` l. 20-38
(`forbiddenChar` l. 20-27, `panelTextProblem` l. 29-38), `ExtensionPanels.tsx` l. 21-26 (`safeName`), `service.ts` l. 2389-2394
(`safeRunMessage`), `panelView` l. 1887 (`panelDescriptionSchema.safeParse`). Après le lot, `safeRunMessage` est en l. 2388-2395
(une ligne d'import retirée plus haut).

**Fait** [Résultat vérifié]
- `panel.ts`, passage l. 20-38 : `forbiddenChar` est retirée (plus de liste locale, CH-12). `panelTextProblem` refuse d'abord
  U+000D, puis emploie `firstInvisibleChar(text, { lineBreaks: allowNewline })` (`text.ts`, importée sans y toucher). Les motifs
  et leur ordre (vide, trop long, caractère, NFC) ne changent pas. Le motif `caractère interdit (U+XXXX)` nomme le point de code
  entier (R13).
- `safeName` devient `stripInvisibleChars(name.slice(0, 120), { replacement: '?' }) || '?'` ; `safeRunMessage` devient
  `stripInvisibleChars(text.replace(/\n/g, ' '), { replacement: '?' })`. Commentaires de ces trois fonctions mis à jour.
- **Écarts annoncés, hors des passages** (nécessaires, rien d'autre) : `panel.ts` l. 12, une ligne d'import ; `ExtensionPanels.tsx`
  l. 11-12, l'import de `stripInvisibleChars` ajouté et `panelTextProblem` retiré de l'import (devenu inutile) ; `service.ts` l. 69
  (`stripInvisibleChars` ajouté à l'import de `text.ts`) et l. 86 (`panelTextProblem` retiré de l'import, devenu inutile).
- **Essais** dans la zone de BAO-16 : `tests/unit/bao-16-nettoyage-g.test.ts` (26 essais, dont `safeName` par le rendu serveur de
  `PanelFrame`, et un bloc B1 qui contrôle ce fichier, l'essai d'intégration et les trois sources) et
  `tests/integration/bao-16-nettoyage-g.test.ts` (2 essais, mise en place reprise de l'essai du chantier N). Les essais
  `extensions-*` du chantier N **ne sont pas modifiés** [Proposition, choix prudent] : j'avais d'abord écrit mes essais dans
  `tests/unit/extensions-panel.test.ts` et `tests/integration/extensions-panel.test.ts`, hors de ma zone ; je les ai déplacés
  avant le commit.
- **Guide des extensions (R14)** : `docs/guide/11-extensions.md`, paragraphe « Texte d'un panneau » ajouté après l'avertissement
  `data.apply`. **Annonce P-6** : ce fichier n'est pas dans les « Fichiers partagés » de la fiche ; la section du lot G le demande
  (« Ces effets s'écrivent au guide des extensions »). Aucune autre ligne du guide n'est touchée.

**Ce qui change pour la personne** (vérifié par les essais) :
- au rendu (`ui.render`), une extension qui envoie U+00AD, un liant U+2060 à U+2064, ZWJ hors d'un emoji, U+200C, une étiquette,
  un non-caractère, un sélecteur après une lettre ou une moitié isolée reçoit un refus `malformed` avec le motif, et rien n'est
  affiché (avant : admis) ; U+000D reste refusé, même dans un paragraphe ;
- une extension peut montrer des emoji composés (famille, cœur U+2764 U+FE0F, touche, drapeau de subdivision), dans le panneau,
  dans son nom et dans son message de fin. Avant, le nom et le message remplaçaient **chaque point de code hors du plan de base**
  par « ? » (la famille donnait « ????? » : `panelTextProblem(ch, 1)` jugeait la longueur 2 d'un emoji « trop longue ») ;
- à la lecture, `panelView` revérifie le panneau : un panneau publié pendant la séance qui ne respecte plus la règle n'est plus
  montré (`panelStore` en mémoire, constat de la fiche). Ce cas ne se produit pas avec le code de ce lot, puisque le même schéma
  juge au rendu et à la lecture.
- [Constat, lecture du code, non essayé] Dans le nom et le message, un caractère seul non NFC (ex. U+212B) était remplacé par « ? »
  (motif NFC de `panelTextProblem(ch, 1)`) ; il est désormais gardé. Une moitié isolée, gardée avant, devient « ? ».

**Rouge d'abord** (essais contre les trois sources de `1260254c5`, remises après) :
- unité : « Tests 12 failed | 14 passed (26) » : la famille refusée, U+00AD, U+2060, U+2064, l'étiquette (motif `U+DB40`, une
  moitié), le non-caractère, la moitié isolée, le sélecteur après une lettre, le premier point refusé, l'ordre des motifs,
  le schéma (U+00AD admis), `safeName` (`'c\u00add'` gardé). Verts d'avant (témoins) : cœur, touche, drapeau, texte ordinaire,
  ZWJ et ZWNJ hors d'un emoji, U+000D, saut de ligne et tabulation, le bloc B1 ;
- intégration : « Tests 2 failed (2) » : U+00AD rendu (`ok: true`) ; message de fin reçu `"????? a?b c\u00add?e"`.

**Verts**
- `vitest run tests/unit/extensions- tests/unit/bao-16-nettoyage-g.test.ts` : « Test Files 6 passed (6) », « Tests 71 passed
  (71) », sortie 0.
- `vitest run tests/integration/extensions- tests/integration/sec2d-extensions-code-reprise.test.ts
  tests/integration/bao-16-nettoyage-g.test.ts` : « Test Files 12 passed (12) », « Tests 215 passed (215) », sortie 0.
- `unit-web` : aucun fichier `extensions-*` n'existe ; rejoués à la place les quatre essais `unit-web` qui citent les extensions
  (`aud-5-annuler-pendant-operation`, `m1-mots-ecrans`, `module-panels`, `menu-choix`) : « Tests 101 passed (101) », sortie 0.
- Les 23 essais qui lisent `docs/guide` (`unit`, `unit-web`, `qualite`) : « Tests 286 passed (286) », sortie 0.
  `node docs/guide/verifier-guide.mjs` sort en 1, avec **la même sortie** avant et après mon paragraphe (`diff` vide) : captures
  absentes de `test-results/screens`, liens du guide 04, référence `a7e7ec32` ; rien dans mon paragraphe.
- `node scripts/build.mjs` : sortie 0. `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les huit `tests/e2e/extensions-*.spec.ts` :
  « 12 passed », « 1 skipped », sortie 0. L'essai ignoré est `extensions-host.spec.ts:324` (« hôte isolé avec bac à sable
  réellement actif ») : `POS_E2E_SANDBOX_USER` non défini sur cette machine (condition de l'essai, pas du lot).
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `npm run lint:overlaps` :
  « Verdict : aucun chevauchement trouvé ».

**Mutations** (une à la fois, source remise après chacune, `cmp` identique à la fin ; chacune tuée, rejouées sur les essais
définitifs) :
1. U+000D admis avec `allowNewline` (refus explicite retiré) : 2 rouges (`'a\rb'`, `'a\r\nb'`).
2. Motif du dernier point de code (texte inversé) : 4 rouges (« premier point refusé, pas le dernier », et cœur, touche, drapeau).
3. `safeRunMessage` qui juge caractère par caractère : 1 rouge (`"👨?👩?👧 a?b c?d?e"`).

**Note d'outillage** : comme aux lots 0 et D, l'outil d'écriture a converti des `\uXXXX` en caractères bruts dans les essais ;
réécrits par script en échappements, et contrôlés par le bloc B1 de l'essai d'unité.

**Limites** : intégration sur l'assemblage non faite (à la coordination) ; suite vitest complète non rejouée ; Windows non vérifié ;
bac à sable réel de l'hôte isolé non essayé (essai ignoré) ; relecture indépendante de niveau 3 non faite ; `check-overlaps
--chantier BAO-16` complet non rejoué ; ESLint n'est pas un contrôle du dépôt (aucune configuration, aucun script). Le lot n'est
pas « terminé » avant l'intégration vérifiée sur l'assemblage. **Points ouverts** : BAO-16-D14.

### 2026-11-27 — annonce de la coordination (P-6, D-274, TB-3 du tableau blanc)

- TABLEAU-BLANC, étape TB-3, intégrée dans `integ-d274b` (demande TB-D14) : passages recopiés du journal de TB-3. Pour BAO-16 : seuls l'import, un commentaire et le type `PrintDiagramFigure.model` de `print-html.ts` changent ; la figure « graphique » n'est pas touchée. *(Orchestrateur, moment C, D-274.)*

- **Passages (annonces P-6, à recopier par la coordination aux journaux de `SCHEMAS-CONSTRUCTION.md` et de
    `BAO-16-EXPORTS-IMPRESSION.md`)** — rien d'autre que ce qui suit :
    - SCHEMAS, nouveaux par passage (CH-256) : `src/core/diagrams/model-rules.ts`, `src/core/diagrams/svg-parts.ts`.
    - SCHEMAS, `src/core/diagrams/model.ts` : commentaire de tête ; imports ; `DIAGRAM_LIMITS`, `DIAGRAM_COLORS`,
      `DiagramColor`, `DIAGRAM_ID_PATTERN` réexportés par leur nom depuis `model-rules.ts` ; aides privées retirées ; libellés
      par la règle commune (aide privée `labelText`) ; message « Sorte de schéma inconnue » ; schéma étroit rendu privé
      (`narrowModelSchema`) et `diagramModelSchema` par aiguillage ; types `AnyDiagramModel`, `AnyDiagramKind` ;
      `checkNarrow` privé, `checkDiagram` par aiguillage ; types rendus de `parseDiagramBytes` et `encodeDiagram` ;
      `emptyDiagram` par le contrôle étroit.
    - SCHEMAS, `src/core/diagrams/svg-writer.ts` : imports ; pièces déplacées vers `svg-parts.ts`, réexport de `displayLabel`
      et `wrapLabel` ; type et renvoi de `diagramSvg`. `geometry.ts` : `borderPoint` déplacé, réexporté par son nom.
      `outline.ts` : imports ; type et renvoi de `outlineEntries` et de `diagramOutline`. `index.ts` : quatre lignes (et un
      commentaire).
    - SCHEMAS, service : `src/backend/modules/documents/diagram-store.ts` (deux types) ; `diagram-export.ts` (libellé, refus
      `.vsdx`).
    - SCHEMAS, écran : `src/renderer/features/diagrams/DiagramEditor.tsx` (état, garde, rendu), `model-ops.ts` (refus dans
      `finish`), `png-export.ts` (import et type du paramètre).
    - COORD (CH-131) : `src/core/contracts/api/documents.ts` — import l. 25 (`type AnyDiagramModel` remplace
      `type DiagramModel`), type du résultat de `documents.readDiagram` l. 1221, commentaire de `documents.createDiagram`
      l. 838-843 ; `src/core/documents/print-html.ts` — import l. 16, commentaire l. 36, type l. 52 ; aucune ligne de rendu,
      `PRINT_CSP` inchangée (pour BAO-16 : la figure « graphique » et `chartSvg` ne sont pas touchés).
    - Essais d'autres responsables : `tests/unit/schemas-t1-modele.test.ts` l. 62 et `schemas-t0-print-figures.test.ts`
      l. 53 (`'whiteboard'` → `'bpmn'`) ; `schemas-t1-ecrivains.test.ts` l. 104 et 229 (modèle relu rétréci par une garde de
      sorte, deux lignes et un commentaire chacune).

### 2026-11-27 — session BAO-16, lot A du nettoyage des textes (D-274, CH-247) — sur `claude/bao-16-nettoyage-abe`

Départ : `f32f49f3f` (tête de `claude/orch-sauvegarde`, vérifiée par `git fetch`). **UC** : UC-16 (collage, modèles de carte, noms
de colonnes imprimés), UC-42 (modèle reçu d'un autre poste) ; aucun UC clos. Lots B et E : commits suivants de la même branche.

**Machine (vérifiée)** : `node_modules` présent (320 entrées), `build/one` et `build/access` présents ; copie superficielle.

**Contrôles avant travail** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` : « Bloquants nouveaux (0) »,
« Bloquants déjà connus (0) », une note de revue (UC-21 partagé) et une information (CH-134), « **Verdict : aucun chevauchement
trouvé** ». Numéros de ligne des consignes relus sur la tête : `board-paste.ts` l. 18-32, `board-templates.ts` l. 8-11, 45, 54,
61-72, 87-116, `boards/templates.ts` l. 105, `board-print.ts` l. 38-46 : **inchangés**.

**Fichiers modifiés**
- `src/core/domain/text.ts` (correction 1, constante seule) : `DIRECTION_CHARS` exportée à côté de `CONTROL_CHARS`
  (`new RegExp('[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]')`, sans drapeau) ; `INVISIBLE_CHAR` et `SUSPECT` sont construites
  avec sa `source` (aucune seconde liste ; U+061C reste dans la famille de l'origine). Même sens : `texte-invisibles` reste vert.
- `src/core/domain/board-paste.ts` : `CONTROL` et `INVISIBLE` retirées ; `cleanLine` = tabulation → espace,
  `stripInvisibleChars`, `trim()` ; `LINE_BREAKS` reste ; un import.
- `src/core/domain/board-templates.ts` : commentaire de tête (l. 8-13) ; `kept` (non vide, sans blanc aux bouts, ni
  `CONTROL_CHARS` ni `DIRECTION_CHARS`) ; `fieldsProblem(fields, { fresh = false })` (correction 2 : `fresh` → `cleanLine`, sinon
  `kept`) ; `validateTemplateDraft(d, { replayed = false })` : `clean` à l'origine, `kept` au rejeu, `fresh: !replayed` pour les
  clés. Phrases de refus inchangées. `readTemplate` : aucune ligne changée (la lecture suit `cleanLine` et la valeur par défaut de
  `fieldsProblem`). `board-model.ts` non touché (valeur par défaut).
- `src/backend/modules/boards/templates.ts` l. 105 : `validateTemplateDraft(p, { replayed: this.replayed })`.
- `src/core/domain/board-print.ts` l. 38-53 : `printColumnLabel` suit B5 (contrôles → espace, `tidyLabel` = `stripInvisibleChars`,
  réduction des espaces, `trim()` ; `cutColumnName` ; `tidyLabel` encore). Aide privée `tidyLabel`, aucune liste.
- Essais nouveaux : `tests/unit/bao-16-nettoyage-a.test.ts` (66) et `tests/integration/bao-16-nettoyage-a.test.ts` (2).

**Rouge d'abord**
- Unité, contre le code de départ : « Tests 33 failed | 33 passed (66) » (`DIRECTION_CHARS` absente, famille réduite à 👨👩👧,
  U+00AD, U+061C, U+2060, étiquette et sélecteur gardés, `fresh` ignoré, ZWJ à cheval, B5).
- Intégration, contre les cinq fichiers sources de `HEAD` remis le temps de l'essai (copies gardées, sans `git stash`) :
  « Tests 2 failed (2) » (« promise resolved … instead of rejecting » : U+00AD admis à l'origine ; lecture non nettoyée). La partie
  « rejouée sans refus » passait déjà avant (l'ancienne règle admettait U+00AD) : c'est la mutation 1 qui la garde.
- Deux attentes de l'essai corrigées avant le vert (erreurs de l'essai, non du code) : le compte de la liste dans la source de
  `text.ts` (double barre oblique) ; un sélecteur U+FE0F à l'indice 60 fait reculer `cutColumnName` (marque `\p{M}`), le
  pictogramme sort avec lui : attendu « 59 × x ».

**Verts**
- `npx vitest run tests/unit/bao-16-nettoyage-a.test.ts` : « Tests 66 passed (66) » ; intégration : « Tests 2 passed (2) ».
- Rejeu (un seul vitest) `tests/unit/t5-`, `tests/unit/t9-`, `tests/integration/t5-`, `tests/integration/t9-`, `bao-16-graphique`
  (unité et `unit-web`), `tests/unit-web/t5-`, `tests/unit-web/t9-`, `texte-invisibles`, `plan-pdf-timeline-print` (appelle
  `printColumnLabel`), les deux essais du lot : « Test Files 51 passed (51) », « Tests 635 passed (635) ».
- Importeurs de `text.ts` et des fichiers du tableau (`core-domain`, `text-*`, `tableau-blanc-*`, `bao-16-*`, `bao8-*`,
  `unit-web/bao-16-*`, `connectors-policy`, `t10-recherche-domaine`, `bao-16-nettoyage-d`, `e-methode-assistant`,
  `extensions-panel`) : « Test Files 43 passed (43) », « Tests 1126 passed (1126) ».
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ; `npm run
  lint:overlaps` : « Verdict : aucun chevauchement trouvé ».

**Mutations (une à la fois, fichier remis après chacune, `cmp` identique ; chacune tuée)**
1. `replayed` ignoré (`validateTemplateDraft(p)`) : 1 rouge (intégration, opération ancienne refusée au point).
2. Second nettoyage après la coupe retiré : 3 rouges (ZWJ à cheval, deux idempotences).
3. Clé de champ jugée par `cleanLine` à la lecture (`fresh = true` par défaut) : 3 rouges (lecture, copie de tableau, modèle ancien).
4. (en plus) `DIRECTION_CHARS` oubliée au rejeu : 6 rouges (unité et intégration). **Constat** : `t5-modeles-deux-postes` l. 111
   reste vert sous cette mutation, car ses opérations forgées recopient les identifiants créés de l'opération modèle et sont
   refusées pour cette autre raison. Le garde réel est le nouvel essai d'intégration (poste ancien simulé : opération réelle de N
   dont les paramètres et les lignes portent U+00AD, puis U+202E).

**Ce qui change pour la personne** : conforme à la consigne (famille gardée au collage et dans un modèle nouveau ; U+00AD, U+061C,
liants, étiquettes, sélecteurs mal placés retirés d'un titre collé ou refusés dans un modèle nouveau ; nom de colonne imprimé sans
invisibles ; rien de refusé au rejeu hors contrôles et direction).

**Cas rares tranchés au plus prudent (à relire)**
- Clé de champ gardée (lecture, copie, rejeu) : jugée sur `CONTROL_CHARS`, **`DIRECTION_CHARS`** et les blancs aux bouts (la
  correction 2 ne nomme que les contrôles ; l'ancienne règle refusait déjà la direction, la garder évite tout relâchement sur ce
  point). Effet : une clé gardée qui porte U+200B, U+200C, U+200D ou U+FEFF au milieu, refusée à la lecture avant, est désormais
  lisible.
- Un nom d'étiquette ou une case gardés faits **seulement** d'invisibles nouveaux (par exemple U+00AD seul) deviennent vides à la
  lecture : le modèle est alors « inutilisable » (rien de visible à montrer). Aucune donnée n'est touchée.

**Limites** : e2e (`t5-collage`, `t5-modeles`, `t9-modeles-tableau`, `t9-imprimer-colonnes`) rejoués en fin de session (journal du
lot E) ; suite vitest complète non rejouée ; Windows non vérifié. **Demandes** : aucune. *(Session BAO-16, lot A.)*

### 2026-11-27 — session BAO-16, lot B du nettoyage des textes (D-274, CH-248) — sur `claude/bao-16-nettoyage-abe`

Départ : commit du lot A (`cb2c6ac`). **UC** : UC-16 (règles, listes à cocher, responsables), UC-42 (opération reçue) ; aucun UC clos.

**Numéros de ligne relus sur la tête** : `automation-rules.ts` l. 21 et 114-125, `checklist-cases.ts` l. 12-25, `checklist-lists.ts`
l. 16-27, `rules/service.ts` l. 193 et 225, `checklists/service.ts` l. 186-190, 345, 365 et 408 : **inchangés**.

**Fichiers modifiés**
- `src/core/domain/automation-rules.ts` : `FORBIDDEN_IN_NAME` retirée (caractères bruts compris, B1) ; un import ;
  `cleanRuleName(raw, { replayed, kept })` : refus si `raw.trim() !== kept` et (`replayed` ? `CONTROL_CHARS` ou `DIRECTION_CHARS` :
  `hasInvisibleChar(raw)`) ; blancs réduits, `cutColumnName`, puis (correction 4, B5) `stripInvisibleChars` et `trim()` **si le nom
  réduit n'a aucun invisible** (sinon gardé tel quel, voir les cas rares). Phrase de refus inchangée.
- `src/core/domain/checklist-cases.ts` : `CONTROL` retirée ; `normalizeAssignee(raw, { replayed, kept })`, même règle ; phrase inchangée.
- `src/core/domain/checklist-lists.ts` : `CONTROL` retirée ; `normalizeListTitle(raw, { replayed, kept })`, même règle ; phrases inchangées.
- `src/backend/modules/rules/service.ts` l. 193 (`replayed`) et 225 (`replayed`, `kept: row.name`).
- `src/backend/modules/checklists/service.ts` : `checkedTitle(raw, kept = null)` (l. 186-190) ; `addList` sans `kept` ; `renameList`
  `kept = list.title` (l. 365) ; `setDetails` `kept = row.assignee` (l. 409).
- Écrans `ChecklistPanel.tsx` et `KanbanRuleEditor.tsx` : **non touchés** (permis par la correction 5, inutiles : ils renvoient déjà
  la valeur gardée, l'exception se tient au service).
- Essais nouveaux : `tests/unit/bao-16-nettoyage-b.test.ts` (91) et `tests/integration/bao-16-nettoyage-b.test.ts` (3).
- Demande BAO-16-D14 ajoutée (aide commune du jugement « origine, gardé, rejeu »).

**Rouge d'abord**
- Unité, contre le code de départ : « Tests 41 failed | 50 passed (91) » (U+00AD, U+2028, U+2029, U+061C, étiquette, sélecteur,
  non-caractère admis à l'origine ; famille refusée dans un nom de règle ; `kept` ignoré ; B5 ; listes locales présentes).
- Intégration, contre les cinq fichiers sources du commit du lot A (copies gardées) : « Tests 2 failed | 1 passed (3) »
  (« promise resolved … instead of rejecting »). Le rejeu passait déjà (l'ancienne règle admettait U+00AD) : gardé par les mutations.

**Verts**
- Unité : « Tests 91 passed (91) » ; intégration : « Tests 3 passed (3) ».
- Rejeu (un seul vitest) `tests/unit/t7-`, `t11-`, `t12-`, `tests/integration/t7-`, `t11-`, `t12-` (dont les deux postes),
  `tests/unit-web/t7-`, `t12-`, `corr-t12`, et les essais des lots A et B : « Test Files 88 passed (88) », « Tests 790 passed (790) ».
  `t12-regles-domaine` l. 182, `t7-*` l. 15-16 et 30-31 compris.
- Autres importeurs (`cal-d-integration`, `t4-sans-effet`, `cal-echeances-jours`) : « Test Files 3 passed (3) », « Tests 26 passed (26) ».
- `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « conformes » ; `npm run lint:overlaps` : « Verdict : aucun
  chevauchement trouvé ».

**Mutations (une à la fois, fichier remis après chacune, `cmp` identique ; toutes tuées)** — sur chacune des trois aides :
exception `kept` retirée (2, 1, 1 rouges) ; `kept` comparé avant `trim()` (1, 1, 1) ; `replayed` ignoré (5, 4, 4) ;
`lineBreaks: true` passé par erreur (2, 2, 2). `cleanRuleName` : second nettoyage retiré (3 rouges). En plus, au service :
`replayed` non passé à `rule.create` (1 rouge, intégration, rejeu) ; `kept` non passé à `setDetails` (1 rouge, intégration).
Une première tentative de la mutation « avant `trim()` » sur `checklist-cases.ts` n'a pas été appliquée (ancre en double avec
`normalizeDueOn`) ; rejouée avec une ancre unique : 1 rouge.

**Cas rares tranchés au plus prudent (à relire)**
- Second nettoyage de `cleanRuleName` **seulement si le nom n'a aucun invisible avant la coupe** : il ne retire alors que ce que
  la coupe a laissé (ZWJ final, sélecteur orphelin). Un nom gardé ou reçu qui porte U+00AD n'est jamais modifié en silence, et
  la règle donne le même nom à l'origine et au rejeu sur deux postes de la nouvelle version.
- Au rejeu, un nom de règle qui porte U+200B à U+200D, U+2060 à U+2064 ou U+FEFF, refusé par l'ancienne liste **aussi au rejeu**,
  est désormais admis (seuls contrôles et direction au rejeu, consigne). Relâchement, pas de refus nouveau.
- **Limite écrite (correction 1)** : U+2028 et U+2029, admis autrefois dans le nom saisi d'une règle (puis changés en espace par la
  réduction des blancs), sont refusés au rejeu par `CONTROL_CHARS`.
- Un poste ancien refuse toujours, à son rejeu, un nom de règle avec un emoji composé (son ancienne liste refuse U+200D) : effet de
  D-267 sur les postes non mis à jour, pas un refus nouveau.

**Limites** : e2e (`sm22-regles`, `uc08-copie-regle`, listes à cocher, règles) rejoués en fin de session (journal du lot E) ; suite
vitest complète non rejouée ; Windows non vérifié. **Demande** : BAO-16-D14. *(Session BAO-16, lot B.)*

### 2026-11-27 — session BAO-16, lot E du nettoyage des textes (D-274, CH-249) et fin de session — sur `claude/bao-16-nettoyage-abe`

Départ : commit du lot B (`a038ae3`). **UC** : UC-42 (motif d'un don ou d'une reprise) ; aucun UC clos.

**Hypothèse du lot E vérifiée d'abord sur la tête** [Constat vérifié] : `judgeMotive` n'a que deux appelants, `relay.ts` l. 436
(`reclaimRelay`, méthode `projectfile.reclaim`) et `take.ts` l. 61 (`projectfile.take`) ; tous deux sont « station » dans
`src/backend/modules/sync/recovery-fields.ts` (l. 542 et 540) : jamais rejoués, B3 sans objet (correction 6 confirmée). Lignes des
consignes relues : `project-relay.ts` l. 23 et 134, imports l. 15-19 : **inchangées**.

**Fichiers modifiés** : `src/core/domain/project-relay.ts` (`CONTROL_OR_DIRECTION` retirée, caractères bruts compris ; un import ;
l. 134 : `hasInvisibleChar(value)` à la place ; `motive_invalid` inchangé ; `DIRECTION_AND_C1` et `displayText` **non touchées**) ;
`tests/unit/bao-16-nettoyage-e.test.ts` (nouveau, 22 essais). Le commentaire de `judgeMotive` (« sans caractère de contrôle »),
hors des lignes permises, est laissé tel quel : il dit moins que la règle ; à reprendre par son titulaire.

**Rouge d'abord** : « Tests 9 failed | 13 passed (22) » (U+00AD, U+2028, U+2029, U+200B, U+FEFF, étiquette, non-caractère,
sélecteur mal placé admis ; liste locale présente). **Vert** : « Tests 22 passed (22) » (famille, drapeau d'Écosse, touche, cœur
admis ; `ab\ncd`, U+061C, U+202E, C1 et contrôles toujours refusés).

**Mutation** : `lineBreaks: true` : 4 rouges (`ab\ncd`, `ab\rcd`, le contrôle de la source et `f3-noyau-offre` l. 121) ; fichier
remis, `cmp` identique.

**Rejeu** : `tests/unit/f3`, `tests/integration/f3` (f3, f3b, f3c, f3d), `sm14-*` et `sm20-*` (unité et intégration),
`g35-revue-sm20`, essai du lot : « Test Files 50 passed (50) », « Tests 402 passed (402) ». `npm run typecheck` : sortie 0 ;
`lint:boundaries` : « conformes » ; `lint:overlaps` : « Verdict : aucun chevauchement trouvé ».

**Fin de session (lots A, B, E)**
- `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) ».
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `t5-collage`, `t5-modeles`, `t9-modeles-tableau`,
  `t9-imprimer-colonnes` (lot A), `sm22-regles`, `uc08-copie-regle`, `t12-regles`, `checklist`, `t7-listes`, `t7-cases` (lot B),
  `f3-relais-projet` (lot E), `--trace off` : « **24 passed (1.7m)** ».
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` : « Bloquants nouveaux (0) », « Bloquants déjà connus
  (0) », mêmes note et information qu'au départ, « **Verdict : aucun chevauchement trouvé** ».
- B1 : aucun caractère invisible brut dans les fichiers touchés (essais B1 des trois lots ; relecture par script des sources).
  **Note d'outillage** (comme aux lots 0 et D) : l'outil d'écriture changeait `\u` suivi de quatre chiffres hexadécimaux en
  caractère brut ; chaque fichier écrit a été réécrit par script en échappements puis contrôlé (catégories Cc, Cf, Zl, Zp…).
- Rien de touché hors des consignes : ni `.github/`, ni registre, ni STATUS, ni DECISIONS, ni `docs/CONTRACTS.md` ; aucune
  exécution GitHub, aucune recette Windows.

**Limites** : suite vitest complète non rejouée (seulement les suites nommées et les importeurs relevés) ; e2e « deux postes »
non joués (aucun n'est nommé) ; Windows non vérifié ; intégration et vérification sur le produit assemblé : à l'orchestrateur.
**Demandes ouvertes** : BAO-16-D14 (lot B). *(Session BAO-16, lot E et fin de session.)*

## Migration des copies de la liste des caractères invisibles et réserve m2 (moment A, ORCH)

La coordination a préparé cette section (procédure CTRL-5, moment A ; P-7). Arbre lu : `b379be875`, en lecture seule. Rien n'est
construit ici. Cette section a été **récrite après la relecture indépendante de niveau 3**. Verdicts de la relecture : lot 0, C et D
« prêts avec corrections » ; A, B, E et G « non prêts » ; F « non prêt ». Chaque puce est marquée **[Constat vérifié]**,
**[Hypothèse]**, **[Proposition]** ou **[Décision de la coordination]**. *(Orchestrateur, moment A, D-274.)*

**UC** : UC-15 et UC-18 (libellés), UC-16 (collage, modèles de carte, impression des colonnes, règles, listes à cocher), UC-42
(motif d'un don ou d'une reprise), UC-32 (texte d'un assistant), UC-03 (nom d'une sauvegarde programmée), UC-38 (panneau d'une
extension). Aucun UC n'est clos par cette section. *(Orchestrateur, moment A, D-274.)*

### Décisions de la coordination après la relecture (sans question au propriétaire)

- **[Décision de la coordination] (Q1) Textes longs** (description d'une carte, réponse d'un assistant) : ils **gardent leur
  comportement d'aujourd'hui**. Le lot F (texte riche) est **retiré**. Le lot C ne retire aucun signe d'écriture de plus (trait
  d'union conditionnel, liants, marques de direction) d'une réponse gardée ; il ne touche que la famille des contrôles.
  *(Orchestrateur, moment A, D-274.)*
- **[Décision de la coordination] (Q2)** Le lot B suit la règle déjà écrite de D-267 (réponse 1, lecture 1 d'ORCH) ; aucune règle
  nouvelle. *(Orchestrateur, moment A, D-274.)*
- **[Décision de la coordination] (B2, B3) Au rejeu, aucun refus nouveau.** Un refus ou un retrait nouveau ne vaut qu'à l'origine
  (`!this.s.callInfo().replayed`). Au rejeu d'une opération, seule la famille `CONTROL_CHARS` est refusée. Deux postes qui n'ont pas
  la même version ne divergent donc jamais. Chaque lot qui juge une opération rejouée porte l'essai « opération créée avec U+00AD,
  rejouée sans refus ». *(Orchestrateur, moment A, D-274.)*
- **[Décision de la coordination] (B1)** Aucun caractère invisible **en caractère brut** dans le code ni dans les essais : toujours
  `\uXXXX` ou `\u{XXXXX}`. *(Orchestrateur, moment A, D-274.)*
- **Ordre** : lot 0 seul ; puis C et D ; puis G ; puis A et B, sous un seul responsable ou l'un après l'autre ; puis E. Passages
  CH-243 à CH-249. *(Orchestrateur, moment A, D-274.)*

### Constat vérifié : les copies une par une

Liste unique de référence : `hasInvisibleChar` (`src/core/domain/text.ts` l. 74-108 ; familles l. 111). Elle refuse les contrôles
`\p{Cc}` (tabulation et sauts de ligne seulement par option), U+2028 et U+2029, les marques de direction (U+061C, U+200E, U+200F,
U+202A à U+202E, U+2066 à U+2069), `\p{Default_Ignorable_Code_Point}`, `\p{Noncharacter_Code_Point}` et les moitiés isolées. Elle
admet les suites d'emoji bien formées. Les lignes ci-dessous ont été relues dans le code. Les titulaires ont été recoupés dans le
registre par `parseRegistry` et `globToRegExp` (`scripts/controle/overlaps-lib.mjs`). *(Orchestrateur, moment A, D-274.)*

| # | Fichier, lignes | Liste exacte | Refus ou retrait | Écart avec la liste unique | Appelants | Titulaire (registre) | Essais | Sort |
|---|---|---|---|---|---|---|---|---|
| 1 | `src/core/domain/board-print.ts` l. 39 (`CONTROL_CHARS`, exportée), l. 42-44 | `new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]')` | remplacement par une espace (`printColumnLabel` l. 43) ; refus (contrat `documents.ts` l. 779 et 817, `chart-svg.ts` l. 114) | c'est la famille « contrôles » de la liste unique, à l'identique | `timeline-print.ts` l. 16 et 95, `board-print.ts` l. 83, `contracts/api/documents.ts` l. 22, `chart-svg.ts` l. 29 | T9 (clos), donc COORD | `t9-impression-domaine` l. 62-71, `bao-16-graphique`, e2e `t9-imprimer-colonnes` | constante : lot 0 ; `printColumnLabel` : lot A |
| 2 | `src/core/domain/project-relay.ts` l. 23 (`CONTROL_OR_DIRECTION`) | `\u0000-\u001f\u007f-\u009f` + U+061C, U+200E, U+200F, U+202A-U+202E, U+2066-U+2069 (**bruts**) | refus (`judgeMotive` l. 134) | U+2028, U+2029, ignorables et non-caractères admis | `projectfile/relay.ts` l. 436, `take.ts` l. 61 (saisie) | CAL (clos), F3 (clos), donc COORD | `f3-noyau-offre` l. 121 | lot E |
| 3 | `src/core/domain/project-relay.ts` l. 24 (`DIRECTION_AND_C1`) | `\u007f-\u009f` + marques de direction | retrait (`relayFileName` l. 239) | ignorables gardés dans le nom de fichier | `projectfile/shared.ts` l. 338-340 | comme 2 | `f3-noyau-offre` | renvoyé (point ouvert) |
| 4 | `src/core/domain/board-paste.ts` l. 20, 22, `cleanLine` l. 30-32 | `[\p{Cc}\p{Zl}\p{Zp}]` puis `[​-‏‪-‮⁦-⁩﻿]` | retrait ; **et refus** par `board-templates.ts` (`clean` l. 45, `fieldsProblem` l. 54, `validateTemplateDraft` l. 61-72 : « décision pure, identique à l'origine et au rejeu », l. 8-9) | ZWJ retiré partout ; U+061C, U+00AD, U+2060-U+2064, sélecteurs mal placés, étiquettes et non-caractères gardés | `board-templates.ts` l. 45, 54, 89, 105, 111 ; `backend/modules/boards/templates.ts` l. 84, 86 (sauvegarde l. 105, jugée **aussi au rejeu**) ; `CardReuse.tsx` l. 75-76, 217 ; `KanbanFromTemplateDialog.tsx` l. 47, 56, 64 ; `normalizePaste` → `KanbanQuickAdd.tsx` | T5 (clos), donc COORD | `t5-collage` (unité, intégration, `unit-web`), essais des modèles `t5-*` | lot A |
| 5 | `src/core/documents/xml.ts` l. 150 | production `Char` de XML 1.0 | retrait et test | autre règle (bonne forme XML) | 23 importeurs, dont `escapeXml` pour TABLEAU-BLANC | FORMATS (clos), donc COORD | essais des formats | écartée |
| 6 | `src/backend/modules/backup/schedule.ts` l. 186, 197 | `[\u007f​-‏‪-‮⁠-⁤⁦-⁩﻿]` | retrait (nom de l'espace, `scheduledFileName`) | U+061C, U+00AD, sélecteurs, étiquettes et C1 gardés | `scheduledFileName` | P8b (clos), donc COORD ; SAV actif (zone `backup/**` proposée, fiche l. 31) | `backup-schedule-echeances` l. 248 | lot D |
| 7 | `src/backend/modules/backup/schedule.ts` l. 278, 280-281 | `[\u0000-\u001f\u007f*?"<>|\\/:]` | refus (`safeName`) | autre règle : garde des noms **déjà inscrits** (l. 396, 460, 576) | rotation, reprise | comme 6 | idem | écartée |
| 8 | `src/core/domain/automation-rules.ts` l. 21 | `\u0000-\u001f\u007f-\u009f` + U+200B-U+200F, U+202A-U+202E, U+2060-U+2064, U+2066-U+2069, U+FEFF (**bruts**) | refus (`cleanRuleName` l. 122) | ZWJ refusé partout ; U+061C, U+2028, U+2029, U+00AD, sélecteurs, étiquettes, non-caractères admis | `rules/service.ts` l. 193 (création, **avant** le bloc `!this.replayed` l. 198 : jugé au rejeu) et l. 225 (modification ; l'éditeur renvoie le nom avec la règle, `KanbanRuleEditor.tsx` l. 22) | CAL (clos), T11 (clos), donc COORD | `t12-regles-domaine` l. 168-184 | lot B |
| 9 | `src/core/domain/checklist-cases.ts` l. 12 | `\u0000-\u001f\u007f-\u009f` + U+200E, U+200F, U+202A-U+202E, U+2066-U+2069 (**bruts**) | refus (`normalizeAssignee` l. 22) | U+061C, U+2028, U+2029, ignorables, non-caractères admis | `checklists/service.ts` l. 408 (`setDetails`, valeurs absolues ; `ChecklistPanel.tsx` l. 98-102 renvoie responsable **et** échéance) | T7 (clos), donc COORD | `t7-cases-domaine` l. 10-16 | lot B |
| 10 | `src/core/domain/checklist-lists.ts` l. 16 | même liste que 9 | refus (`normalizeListTitle` l. 24) | même écart | `checklists/service.ts` l. 187 | T7 (clos), donc COORD | `t7-listes-domaine` l. 26-33 | lot B |
| 11 | `src/core/domain/rich-text.ts` l. 23 | `\u0000-\u0008\u000b-\u001f\u007f-\u009f` + U+202A-U+202E, U+2066-U+2069 (**bruts**) | retrait | U+200E, U+200F, ignorables gardés | `parseRichText` l. 146, `marks-lexical.ts` l. 156, `guards.ts` l. 233 | T7 (clos) ; EDITEUR actif (CH-129) | `t7-texte-riche` l. 84, `editeur-*` | **gardée telle quelle (Q1)** |
| 12 | `src/core/domain/rich-text-links.ts` l. 30 | `\\`, `\s`, `\u0000-\u001f\u007f-\u009f`, U+202A-U+202E, U+2066-U+2069 (**bruts**) | refus (`safeRichLink` l. 37, 53) | U+200E, U+200F, U+061C, ignorables admis | éditeur, `src/main/shell-handlers.ts` | EDITEUR (actif) | `editeur-liens-surs` (le fichier « n'importe rien », l. 72-76) | renvoyée (point ouvert) |
| 13 | `src/core/domain/project-file.ts` l. 205, 213-218 (`displayText`) | `\u0000-\u0008\u000e-\u001f\u007f-\u009f` + U+061C, U+200E, U+200F, U+202A-U+202E, U+2066-U+2069 ; moitiés isolées (l. 206) | retrait | ignorables et non-caractères gardés | 47 appels, dont des emplois **décisionnels** (voir lot E) | F1A/F1B (clos), donc COORD | `f2-noyau-liste` l. 46, `f3*` | renvoyée (B4) |
| 14 | `src/core/domain/project-file.ts` l. 221, 230-231 (`isListableName`) | même liste + `\\/:*?"<>|` | refus | ignorables admis | liste du dossier partagé ; garde d'écriture `shared.ts` l. 343 | comme 13 | `f2-noyau-liste` l. 123-128 | renvoyée (point ouvert) |
| 15 | `src/backend/util/ancestry.ts` l. 17 | `[\p{Cc}\p{Default_Ignorable_Code_Point}؜  ‪-‮⁦-⁩]` | échappement dans un message | autre usage (montrer chaque point de code) | `shownPath` l. 27-29 | K (clos), donc COORD | `files-ancetres` | écartée |
| 16 | `src/core/extensions/panel.ts` l. 21-27 (par unité UTF-16) | C0 (sauf U+000A si permis), DEL, C1, U+061C, U+200B-U+200F, U+2028, U+2029, U+202A-U+202E, U+2066-U+2069, U+FEFF | refus avec le point de code (l. 34) | ZWJ refusé partout ; U+00AD, U+2060-U+2064, sélecteurs, étiquettes, non-caractères, moitiés isolées admis | `panelTextProblem` : schéma (courtier, backend `panelView` l. 1887 à chaque lecture, écran), **et deux appelants caractère par caractère** : `safeName` de `src/renderer/features/extensions/ExtensionPanels.tsx` l. 21-26 et `safeRunMessage` de `src/backend/modules/extensions/service.ts` l. 2389-2394 (signe refusé remplacé par « ? ») | N (clos), donc COORD | `extensions-panel` l. 11 | lot G |
| 17 | `src/backend/modules/providers/answer.ts` l. 49-52 (`plain`) | `\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F` + U+202A-U+202E, U+2066-U+2069 (**bruts**) | retrait | C1, U+2028, U+2029 gardés ; U+200E, U+200F, ignorables gardés | `ask-service.ts` l. 295 (après `masked.restore`) | C1-COMPTE-RENDU-CHOIX (clos), donc COORD ; AP actif | `providers-answer`, `c1-resume-ia` l. 46-53 | lot C (contrôles seulement) |
| 18 | `src/backend/workspace/layout.ts` l. 38 | `\p{Default_Ignorable_Code_Point}` | retrait pour refuser un nom réservé | autre règle (équivalence pour le système de fichiers) | `resolvedFilesSegment` | COORD (actif) | `contrat-c5` | écartée |

Notes au tableau *(Orchestrateur, moment A, D-274.)* :

- **[Constat vérifié]** `src/core/contracts/capture.ts` reste figé (D12) : `UNSAFE_FILE_NAME` l. 155, `INVISIBLE_IN_NAME` l. 164,
  `withoutInvisibleChars` l. 180. Cette dernière est déjà la « seule source » de la règle des **noms de fichiers** (commentaire
  l. 176) : elle retire tous les ignorables, ZWJ compris, et les contrôles C0, y compris la tabulation et les sauts de ligne.
  *(Orchestrateur, moment A, D-274.)*
- **[Constat vérifié]** Hors inventaire : 37 fichiers portent une liste de **contrôles seulement**, dont `whiteboard-model.ts` l. 58
  (TABLEAU-BLANC, actif) et `automation-steps.ts` l. 27 (sa fonction locale `cleanLine` l. 77 n'est pas celle de `board-paste.ts`).
  `backup/anonymize.ts` l. 380 (`CASE_UNSAFE`, export anonymisé) n'est pas une copie. Rien de tout cela n'est touché.
  *(Orchestrateur, moment A, D-274.)*
- **[Constat vérifié]** Caractères bruts dans l'essai existant `tests/unit/texte-invisibles.test.ts` : l. 20 (U+00AD, U+034F,
  U+2060, U+3164, U+FE00), l. 21 (U+FDD0, U+FDEF, U+FFFE, U+FFFF), l. 87 (U+FE01, U+FFFE), l. 98 et 103 (U+FE0F), l. 106-107
  (étiquettes). Ils sont réécrits au lot 0 (B1). *(Orchestrateur, moment A, D-274.)*
- **[Constat vérifié]** Branches : aucune branche datée du 2026-11-20 ou plus tard n'a de commit non intégré sur ces chemins.
  `origin/claude/chantier-sav-sauvegarde-export` (SAV, « PAUSE (non livré) », dernier commit `f0c6c1ee3` du 2026-10-25) porte
  **19 commits non intégrés**, dont une version ancienne de `schedule.ts` (635 lignes ajoutées depuis sa base commune). Le fichier
  intégré vient de P8b (R11). **[Hypothèse]** Contrôle fait sans `git fetch`, arbre en lecture seule ; `claude/bao-26-lissage`
  n'est pas encore visible. P-8 et `check-overlaps.mjs` sont à exécuter avant le lancement. *(Orchestrateur, moment A, D-274.)*

### Réserve m2 (relance 8) : constat et correction

- **[Constat vérifié par exécution]** Une copie de `text.ts` à `b379be875`, exécutée hors de l'arbre, admet comme drapeaux de
  subdivision les codes `123`, `999999`, `12a`, `1ab` et `f1a`. Cause : l. 100-102, toute étiquette de `FLAG_TAG` (l. 118, lettres
  ou chiffres) est comptée, quel que soit son rang. La région n'est jamais contrôlée. *(Orchestrateur, moment A, D-274.)*
- **[Proposition]** Règle déjà écrite dans cette fiche (relance 8) : « une région de deux lettres et au moins un caractère de
  subdivision ». Les **deux premières** étiquettes doivent être des lettres (U+E0061 à U+E007A), les une à quatre suivantes des
  lettres ou des chiffres ; 3 à 6 étiquettes en tout (`MAX_FLAG_TAGS` inchangé). Une constante `FLAG_REGION` s'ajoute près de
  l. 117-118 ; la condition l. 102 et le commentaire l. 68-71 changent. Un faux drapeau n'est pas sauté : ses étiquettes sont
  refusées comme ignorables. *(Orchestrateur, moment A, D-274.)*
- **[Hypothèse, écrite dans le code (R3)]** Le CLDR admet aussi une région de trois chiffres (`unicode_region_subtag`), mais aucune
  subdivision valide n'en porte. Le commentaire de `FLAG_REGION` le dit : « hypothèse : aucune subdivision valide du CLDR n'a une
  région chiffrée ; à revoir si le CLDR en publie une ». *(Orchestrateur, moment A, D-274.)*
- Essais, rouges d'abord, par `it.each` (R2) : refusés `123`, `999999`, `12a`, `1ab`, `f1a`, `9z9` ; témoins admis `fr7`, `fr75`,
  `usca`, `gbsct9`, `gbeng`. Mutations, chacune tuée : (1) `FLAG_REGION` remplacée par `FLAG_TAG` ; (2) première étiquette non
  contrôlée ; (3) seconde non contrôlée ; (4) `tags >= 2`. m2 est faite dans le lot 0. *(Orchestrateur, moment A, D-274.)*

### Lot 0 — aides communes et m2 (seul, en premier ; niveau 1, Opus ; CH-243)

- **Attendu** : `src/core/domain/text.ts`, ajouts en fin de fichier et réécriture interne de `hasInvisibleChar` (même sens). Rien
  ne change au-dessus de la l. 55 : `stripAccents`, `foldText`, `slugify`, `normalizeLabel`, `plural` et **`isBlankText`**
  (SONDAGES-REUNIONS l'importe). *(Orchestrateur, moment A, D-274.)*
  - `CONTROL_CHARS`, écrite **exactement** `new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]')`, sans drapeau. Sa
    `source` est identique à celle de `board-print.ts` l. 39 (B1). Un essai compare les deux `source` et `flags`.
  - `stripInvisibleChars(value, { tab?, lineBreaks?, replacement? = '' })` : chaque point de code que `hasInvisibleChar` refuse,
    jugé dans son contexte d'origine, est remplacé par `replacement` (B7 : `'?'` pour le lot G). Les suites d'emoji bien formées
    sont gardées. Le nom `withoutInvisibleChars` n'est pas repris (déjà exporté par `capture.ts`).
  - `firstInvisibleChar(value, options): string | null` : premier point de code refusé (lot G).
  - **Une seule implémentation (CH-12)** : un seul parcours interne sert les trois aides. **Sortie rapide (R4)** : une seule
    expression « suspecte », qui réunit toutes les familles plus U+200D, U+FE0E, U+FE0F, U+20E3, U+1F3F4 et les étiquettes. Si elle
    ne trouve rien, le texte est rendu tel quel sans `Array.from`. Le coût reste linéaire.
- **R1** : `src/core/domain/board-print.ts` l. 38-39 devient `export { CONTROL_CHARS } from './text';`, dans le même commit.
  Aucun symbole n'est exporté deux fois (`exportedNames` ne compte pas les réexports). `contracts/api/documents.ts`, `chart-svg.ts`
  et `printColumnLabel` gardent leur import ; aucun contrat n'est touché. *(Orchestrateur, moment A, D-274.)*
- **B1** : `tests/unit/texte-invisibles.test.ts` l. 20, 21, 87, 98, 103, 106 et 107 sont réécrites en `\uXXXX` et `\u{XXXXX}`, mêmes
  valeurs. Un essai lit la source de `text.ts` et de l'essai, et y refuse tout point de code dont `hasInvisibleChar` dit vrai
  (hors des échappements). *(Orchestrateur, moment A, D-274.)*
- **Essais, rouges d'abord** (ajouts, sous `it.each`, R2 ; les 32 cas existants restent verts) :
  - équivalence `hasInvisibleChar(x) === (stripInvisibleChars(x) !== x)` sur un corpus d'au moins 200 textes ;
  - `hasInvisibleChar(stripInvisibleChars(x)) === false` ;
  - idempotence, dont « ❤ » U+FE0F U+FE0F, « 👨 » U+200B U+200D « 👩 », « 1 » U+200B U+FE0F U+20E3, et U+1F3F4 U+200B suivi
    d'étiquettes ;
  - `replacement: '?'` : « a » U+202E « b » donne « a?b », et la famille 👨‍👩‍👧 n'a aucun « ? » ;
  - `firstInvisibleChar` ;
  - `CONTROL_CHARS` identique à l'ancienne constante ;
  - m2 ;
  - **coût (R4)** : 100 000 signes ordinaires, puis 100 000 signes mêlés d'invisibles, chacun en moins de 200 ms (même borne que
    `editeur-liens-surs`). *(Orchestrateur, moment A, D-274.)*
- **Mutations** (chacune tuée) : moitiés isolées non retirées ; ZWJ d'un emoji retiré ; jugement sur le texte déjà nettoyé (l'essai
  d'idempotence rougit) ; `replacement` ignoré ; sortie rapide qui oublie U+1F3F4 (un faux drapeau passe) ; `firstInvisibleChar` qui
  rend le dernier point ; `CONTROL_CHARS` avec le drapeau `u` ; plus les quatre mutations de m2. *(Orchestrateur, moment A, D-274.)*
- **Fichiers et passages** : `src/core/domain/text.ts` l. 55-120 et la fin du fichier (`TECH.normalisation-texte`, COORD) ;
  `src/core/domain/board-print.ts` l. 38-39 seulement ; `tests/unit/texte-invisibles.test.ts` ; cette fiche. Annonce P-6 au journal
  de SONDAGES-REUNIONS (`isBlankText` non touchée). Rejeu : les treize voisins de la relance 7, `t9-impression-domaine`,
  `bao-16-graphique` (unité et `unit-web`), typecheck, `lint:boundaries`, `lint:overlaps`. *(Orchestrateur, moment A, D-274.)*

### Lot C — réponse d'un assistant : famille des contrôles seulement (après le lot 0 ; niveau 2 ; CH-244)

- **Lancement (2026-11-27)** : lot 0 intégré (`integ-d274a`, `49a000aa5`) ; branche `claude/bao-16-nettoyage-c` (lots C et D en parallèle,
  chacun sur sa branche). *(Orchestrateur, moment A, D-274.)*

- **Fichier** : `src/backend/modules/providers/answer.ts` l. 49-52 seulement. Annonce P-6 au journal de la fiche AP (actif,
  `providers/**` « seulement les fichiers des tranches »). *(Orchestrateur, moment A, D-274.)*
- **Attendu (Q1)** : la partie « contrôles » de `plain` est lue dans `CONTROL_CHARS`. Les sauts `\r\n?` deviennent `\n` (comme
  aujourd'hui). Chaque contrôle autre que `\t` et `\n` est retiré, mais U+2028 et U+2029 deviennent `\n`, pour garder le sens d'une
  fin de ligne. **Aucun signe d'écriture de plus n'est retiré** : U+00AD, liants, U+200E et U+200F restent comme aujourd'hui.
  *(Orchestrateur, moment A, D-274.)*
- **[Point à trancher par la coordination (R8)]** Aujourd'hui, `plain` retire aussi U+202A à U+202E et U+2066 à U+2069. Q1 dit à la
  fois « comportement d'aujourd'hui » et « ne retire plus les marques de direction ». **Lecture d'ORCH par défaut** : le retrait
  d'aujourd'hui est gardé, réécrit en `\uXXXX` (B1), et nommé dans un commentaire comme exception admise à CH-12 pour un texte long.
  Si la coordination veut cesser ce retrait, c'est un changement visible, qu'il faut alors écrire ici. *(Orchestrateur, moment A, D-274.)*
- **Tranché par la coordination (2026-11-27, au lancement)** : la lecture par défaut est appliquée ; le retrait des marques de direction
  d'aujourd'hui est gardé (aucun changement visible). *(Orchestrateur, moment A, D-274.)*
- **Ce qui change pour la personne** : un contrôle C1 (U+0080 à U+009F) glissé par un assistant est retiré ; U+2028 et U+2029
  deviennent un saut de ligne. Rien d'autre. Le masquage (`masked.restore`) est inchangé. *(Orchestrateur, moment A, D-274.)*
- **Essais** (rouges d'abord, `it.each`) : « A » U+0085 « B » donne « AB » ; « A » U+2028 « B » donne « A\nB » ; « a » U+00AD « b »
  et la famille 👨‍👩‍👧 sont gardés tels quels (témoins Q1) ; `c1-resume-ia` l. 53 reste vert. **Mutations** : `stripInvisibleChars`
  à la place des contrôles seuls (le témoin U+00AD rougit) ; U+2028 retiré au lieu de devenir `\n`. Rejeu : `providers-*`, `c1-*`,
  `ap-*` (unité), `providers-secret-confinement`. *(Orchestrateur, moment A, D-274.)*

### Lot D — nom d'une sauvegarde programmée (après le lot 0, en parallèle de C ; niveau 3 ; CH-245)

- **Lancement (2026-11-27)** : branche `claude/bao-16-nettoyage-d` ; niveau 3 signalé au propriétaire. Aucune session en cours ne touche
  `backup/schedule.ts` (EQUIPE-DROITS 1a touche `backup/audit.ts`, 3a l'écran des sauvegardes : autres fichiers). *(Orchestrateur, moment A, D-274.)*

- **Motif du niveau 3 (R10)** : sauvegarde, et sécurité. Ce nom de fichier est le rempart contre un nom trompeur : l'exemple du
  commentaire l. 182-185 est U+202E, qui fait afficher « …exe.png » pour un fichier qui finit par « gnp.exe ». Grille D-234 :
  « la sécurité ». À signaler au propriétaire. *(Orchestrateur, moment A, D-274.)*
- **Fichier** : `src/backend/modules/backup/schedule.ts` l. 182-197 seulement. **Annonce P-6 au journal de la fiche SAV (R11)** :
  la branche `claude/chantier-sav-sauvegarde-export` est en pause depuis le 2026-10-25 et porte une version ancienne de
  `schedule.ts`. Toute reprise de SAV part de l'assemblage, jamais de cette branche. *(Orchestrateur, moment A, D-274.)*
- **Attendu (R9)** : `workspaceName.normalize('NFC')`, puis **regroupement des blancs** (`\s+` → une espace), puis
  `withoutInvisibleChars` de `capture.ts` (règle des noms de fichiers, importée sans y toucher) à la place d'`INVISIBLE`, puis
  `portableFileName`. Sans ce regroupement, la tabulation et les sauts de ligne seraient retirés par `withoutInvisibleChars`, et
  deux mots seraient collés. `CONTROL_OR_RESERVED` (l. 278) **ne change pas** : il garde des noms déjà inscrits.
  *(Orchestrateur, moment A, D-274.)*
- **Ce qui change pour la personne**, dans le nom des **nouvelles** sauvegardes seulement : U+061C, U+00AD, un sélecteur après une
  lettre et les étiquettes disparaissent ; un saut de ligne, une tabulation, U+2028, U+2029 ou U+FEFF deviennent une espace
  (aujourd'hui `_` pour les contrôles C0) ; un autre contrôle C0 est retiré (aujourd'hui `_`). Les anciennes sauvegardes restent
  tournées, car la rotation suit l'état (l. 192-193). *(Orchestrateur, moment A, D-274.)*
- **Essais** : `backup-schedule-echeances` l. 248 reste vert ; cas de la sonde (R9), rouges d'abord : `'Mon\tEspace'` et
  `'Mon\nEspace'` donnent « Mon Espace … », `'Projet­X'` donne « ProjetX ». En intégration, une sauvegarde inscrite avant sous un
  nom qui porte U+00AD est encore tournée. **Mutations** : pas de regroupement des blancs (« MonEspace », rouge) ;
  `CONTROL_OR_RESERVED` remplacé par `hasInvisibleChar` (rotation, rouge) ; `stripInvisibleChars` à la place de
  `withoutInvisibleChars` (une famille dans le nom de l'espace doit donner trois emoji, rouge). Rejeu : `backup-*`, `sav-*` (unité
  et intégration). *(Orchestrateur, moment A, D-274.)*

### Lot G — texte d'un panneau d'extension (après C et D ; niveau 3 ; CH-246)

- **Lancement (2026-11-27)** : lots C et D intégrés et poussés (`d919109d0`) ; branche `claude/bao-16-nettoyage-g` ; niveau 3 tenu par
  **Opus 5.5 à effort élevé** (D-274, réponse 8). *(Orchestrateur, moment A, D-274.)*

- **Fichiers** : `src/core/extensions/panel.ts` l. 20-38 ; **B7** : `src/renderer/features/extensions/ExtensionPanels.tsx` l. 21-26
  (`safeName`) et `src/backend/modules/extensions/service.ts` l. 2389-2394 (`safeRunMessage`). N est clos, donc COORD.
  *(Orchestrateur, moment A, D-274.)*
- **Attendu** :
  - `panelTextProblem` emploie `firstInvisibleChar(text, { lineBreaks: allowNewline })`, après un refus explicite de U+000D. Le saut
    de ligne permis reste `\n` seul, et ce refus n'est pas une liste d'invisibles.
  - Le motif garde sa forme `caractère interdit (U+XXXX)`. **(R13)** Il nomme désormais le **point de code** entier (U+E0067 pour une
    étiquette) et non plus une unité UTF-16 ; un essai le fige.
  - `safeName` devient `stripInvisibleChars(name.slice(0, 120), { replacement: '?' }) || '?'`.
  - `safeRunMessage` devient `stripInvisibleChars(text.replace(/\n/g, ' '), { replacement: '?' })`.
  - Ces deux aides jugeaient chaque caractère seul : un emoji composé y donnait « 👨?👩 ». Il est désormais gardé entier.
- **Effet à dire (R14)** :
  - Au rendu (`ui.render`), l'extension reçoit un refus avec le motif.
  - À la lecture, `panelView` revérifie le panneau (`panelDescriptionSchema.safeParse`, l. 1887). Un panneau qui porte U+00AD, un
    liant U+2060 à U+2064, une étiquette, un non-caractère ou une moitié isolée **n'est plus montré, sans message**, comme un panneau
    dont l'objet a été supprimé.
  - **[Constat vérifié]** `panelStore` est en mémoire : seul un panneau produit pendant la séance est concerné.
  - Une extension peut désormais montrer des emoji composés. Ces effets s'écrivent au guide des extensions.
  *(Orchestrateur, moment A, D-274.)*
- **Motif du niveau 3** : frontière de sécurité des extensions (ADR-N8) ; grille D-234, « la sécurité ». À signaler au propriétaire.
  *(Orchestrateur, moment A, D-274.)*
- **Essais** : `extensions-panel` l. 11 reste vert. Rouges d'abord : la famille est admise ; U+00AD refusé avec « (U+00AD) » ;
  U+E0067 refusé avec « (U+E0067) » ; U+000D refusé avec `allowNewline` ; `safeName('a‮b')` donne « a?b » ; la famille sort
  sans « ? » de `safeName` et de `safeRunMessage`. En intégration, un panneau qui porte U+00AD n'est pas montré.
  **Mutations** : U+000D admis avec `allowNewline` ; motif du dernier point de code ; `safeRunMessage` qui juge caractère par
  caractère (la famille rougit). Rejeu : `extensions-*` (unité, intégration, `unit-web`), e2e des extensions.
  *(Orchestrateur, moment A, D-274.)*

### Lots A et B — Kanban, noms et titres (après G ; un seul responsable, ou A puis B ; niveau 1 au moins, R16)

**Règle commune (B2, B3)** : chaque aide qui juge une opération rejouée reçoit `{ replayed }` du service
(`this.s.callInfo().replayed`). À l'origine, la règle nouvelle s'applique ; au rejeu, seule `CONTROL_CHARS` est refusée, et la
valeur reçue est gardée telle quelle. *(Orchestrateur, moment A, D-274.)*

#### Lot A — collage, modèles de carte, noms de colonnes imprimés (CH-247)

- **Fichiers** : `src/core/domain/board-paste.ts` l. 18-32 ; `src/core/domain/board-templates.ts` l. 8-11 (commentaire), l. 45,
  54, 61-72, 87-115 ; `src/backend/modules/boards/templates.ts` l. 100-107 (passer `replayed`) ; `src/core/domain/board-print.ts`
  l. 40-44. T5 et T9 sont clos, donc COORD. *(Orchestrateur, moment A, D-274.)*
- **Attendu** :
  - `cleanLine` = tabulation → espace, puis `stripInvisibleChars(text)`, puis `trim()`. `LINE_BREAKS` reste.
  - `validateTemplateDraft(d, { replayed })` : à l'origine, `clean` (v === cleanLine(v)) comme aujourd'hui avec la règle nouvelle ;
    au rejeu, `v !== '' && v === v.trim() && !CONTROL_CHARS.test(v)`. Un modèle enregistré sur un poste ancien avec U+00AD est donc
    rejoué sans refus.
  - **Lecture** (`readTemplate`, `fieldsProblem` à la lecture) : un texte gardé est nettoyé pour l'affichage. Une **clé de champ**
    gardée n'est jugée que sur `CONTROL_CHARS` et les blancs aux bouts. Un modèle ancien ne devient jamais « inutilisable » à cause de
    la règle nouvelle.
  - `printColumnLabel` (**B5**) : contrôles → espace, `stripInvisibleChars`, réduction des espaces, `cutColumnName` (60 signes),
    puis `stripInvisibleChars` encore, réduction et `trim()`. Une coupe qui laisse un ZWJ final ou un sélecteur orphelin est ainsi
    nettoyée. L'idempotence est gardée.
  *(Orchestrateur, moment A, D-274.)*
- **Ce qui change pour la personne** :
  - Une carte collée ou un modèle nouveau **garde ses emoji composés**, effet voulu par D-267, réponse 1 (aujourd'hui, 👨‍👩‍👧 devient
    👨👩👧).
  - Le trait d'union conditionnel, U+061C, les liants, les étiquettes et les sélecteurs mal placés sont retirés d'un titre collé.
  - L'écran (`CardReuse.tsx`, `KanbanFromTemplateDialog.tsx`) nettoie avec la même aide, donc l'aperçu reste égal à ce qui est
    enregistré.
  - Un nom de colonne imprimé perd ses invisibles ; le contrat d'impression ne refuse toujours que les contrôles.
  *(Orchestrateur, moment A, D-274.)*
- **Essais** (rouges d'abord, `it.each`) :
  - famille collée gardée ; « a » U+00AD « b » collé donne « ab » ;
  - modèle « créé avec U+00AD, rejoué sans refus » (intégration, rejeu reçu) ;
  - modèle ancien dont une clé porte U+00AD encore « utilisable » ;
  - **ZWJ à cheval sur la coupe** : un nom de 59 signes suivi de « 👨 » U+200D « 👩 » ; idempotence de `printColumnLabel` ;
  - `t5-collage` l. 29-76 et `t9-impression-domaine` l. 62-71 restent verts.
  - **Mutations** : `replayed` ignoré (l'essai de rejeu rougit) ; second nettoyage après la coupe retiré (ZWJ à cheval, rouge) ;
    clé de champ jugée par `cleanLine` à la lecture (modèle ancien, rouge).
  - Rejeu : `t5-*`, `t9-*`, `bao-16-graphique`, e2e du collage, des modèles et `t9-imprimer-colonnes`.
  *(Orchestrateur, moment A, D-274.)*

#### Lot B — noms de règles, responsables, titres de listes (CH-248)

- **Fichiers** : `src/core/domain/automation-rules.ts` l. 21, 115-125 ; `src/core/domain/checklist-cases.ts` l. 12-25 ;
  `src/core/domain/checklist-lists.ts` l. 16-27 ; `src/backend/modules/rules/service.ts` l. 188-195 et 216-227 ;
  `src/backend/modules/checklists/service.ts` l. 186-190 et 404-409. T7, T11 et CAL sont clos, donc COORD.
  *(Orchestrateur, moment A, D-274.)*
- **Attendu (Q2)** : chaque aide reçoit `{ replayed, kept }`.
  - À l'origine, `hasInvisibleChar(value)` sans option, sauf si la valeur, après `trim()`, est égale à la valeur déjà gardée (`kept` :
    `row.assignee`, `row.name`). L'écran renvoie la valeur gardée avec un autre changement (`ChecklistPanel.tsx` l. 98-102,
    `KanbanRuleEditor.tsx` l. 22) : sans cette exception, un changement d'échéance serait refusé à cause d'un responsable ancien.
  - Au rejeu, `CONTROL_CHARS` seule.
  - Les trois phrases de refus restent mot pour mot. Les listes locales disparaissent, avec leurs caractères bruts (B1).
  *(Orchestrateur, moment A, D-274.)*
- **Ce qui change pour la personne** : le nom d'une règle admet les emoji composés (D-267, réponse 1). Une **saisie nouvelle** qui
  porte U+061C, U+2028, U+2029, U+00AD, U+200B (responsable et liste ; la règle le refusait déjà), U+FEFF, une étiquette, un sélecteur
  mal placé ou un non-caractère est refusée, avec la phrase d'aujourd'hui. Rien n'est refusé qui soit déjà gardé ou reçu d'un autre
  poste. *(Orchestrateur, moment A, D-274.)*
- **Essais** (rouges d'abord, `it.each`) :
  - famille admise dans un nom de règle ;
  - « a » U+00AD « b », « a » U+2028 « b » et « a » U+061C « b » refusés par les trois aides à l'origine ;
  - responsable gardé avec U+00AD (écrit en base dans l'essai) : l'échéance change sans refus ;
  - règle gardée au nom avec U+00AD : la règle change sans refus ;
  - opérations « créées avec U+00AD, rejouées sans refus », pour une règle, une liste et un responsable ;
  - `t12-regles-domaine` l. 182 et `t7-*` l. 15-16 et 30-31 restent verts.
  - **Mutations** : exception `kept` retirée ; `kept` comparé avant `trim()` ; `replayed` ignoré ; `lineBreaks: true` passé par erreur.
  - Rejeu : `t7-*`, `t11-*`, `t12-*` (unité, intégration, deux postes), e2e des listes à cocher et des règles.
  *(Orchestrateur, moment A, D-274.)*

### Lot E — motif d'un don ou d'une reprise seulement (en dernier ; niveau 1 ; CH-249)

- **[Constat vérifié] (B4) Emplois décisionnels de `displayText`**, qui interdisent de la migrer maintenant :
  - `projectfile/signers.ts` l. 59 refuse un nom si `displayText(value) !== value`. Un profil signataire accepté aujourd'hui deviendrait
    nul.
  - `project-relay.ts` l. 105 (`foldName`) et l. 143 : `judgeRecipient` garde `displayText(input)`, comparé ensuite au nom d'un autre
    poste. Deux postes de versions différentes ne se reconnaîtraient plus.
  - `relay-end.ts` l. 65-69 (comparaison de l'interlocuteur) et `relay-guard.ts` l. 32 et 67.
  - `projectfile/list.ts` l. 192 passe un **identifiant** par `displayText`.
  `displayText` reste donc **telle quelle**. Sa migration future suivra B5 : nettoyer, couper à 120 signes, nettoyer encore, avec un
  essai de ZWJ à cheval sur la coupe. Point ouvert. *(Orchestrateur, moment A, D-274.)*
- **Fichier** : `src/core/domain/project-relay.ts` l. 23 et 134 seulement. *(Orchestrateur, moment A, D-274.)*
- **Attendu** : `judgeMotive` refuse par `hasInvisibleChar(value)` à la place de `CONTROL_OR_DIRECTION` ; `motive_invalid` est
  inchangé. **[Hypothèse]** Les appels de `relay.ts` l. 436 et `take.ts` l. 61 jugent une saisie au poste et ne sont pas rejoués.
  Le lot le vérifie d'abord ; s'ils le sont, il applique B3. *(Orchestrateur, moment A, D-274.)*
- **Ce qui change pour la personne** : un motif **nouveau** qui porte U+2028, U+00AD, U+200B, une étiquette ou un non-caractère est
  refusé ; les emoji composés restent admis. *(Orchestrateur, moment A, D-274.)*
- **Essais** : `f3-noyau-offre` l. 121 reste vert ; rouges d'abord, `'Pour la­recette'` et `'ab cd'` refusés, famille
  admise. **Mutation** : `lineBreaks: true` (`ab\ncd`, rouge). Rejeu : `f3*`, `sm14-*`, `sm20-*`. *(Orchestrateur, moment A, D-274.)*

### Lots A, B puis E — lancement (moment A, ORCH)

- **Une session, dans l'ordre A, puis B, puis E**, un commit par lot (consignes ci-dessus, relues au moment A de D-274) ; le lot G,
  fini, est en relecture : fichiers disjoints, aucun ordre à attendre. **Niveau 1 : Opus 5.5, effort moyen** (R16 : niveau 1 au moins).
  Raison : règles de texte déjà décidées (D-267 réponse 1, Q2) ; aucun droit. Branche `claude/bao-16-nettoyage-abe`, partie de `3147df9d7`.
  CH-247 (A), CH-248 (B), CH-249 (E). *(Orchestrateur, moment A, D-274.)*
- **Au début** : `check-overlaps --statique --chantier BAO-16` ; relever chaque numéro de ligne des consignes sur la tête (les fichiers ont
  pu bouger depuis le moment A) et écrire au journal ceux qui ont changé ; vérifier d'abord l'hypothèse du lot E (`relay.ts` l. 436,
  `take.ts` l. 61 rejoués ou non). *(Orchestrateur, moment A, D-274.)*
- **Réemploi** : les aides du lot 0 (`stripInvisibleChars`, `hasInvisibleChar`, `CONTROL_CHARS`), jamais une liste locale (CH-12). *(Orchestrateur, moment A, D-274.)*
- **Fin** : rejeu de tous les essais nommés par les trois lots, e2e nommés par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`
  après `node scripts/build.mjs` ; journal par lot (rouge puis vert, mutations). *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, « prête avec corrections ») — elles priment sur les consignes des lots** *(Orchestrateur, moment A, D-274.)*
1. **Rejeu (décision de la coordination, au plus prudent)** : au rejeu, sont refusés `CONTROL_CHARS` **et les marques et isolats de
   direction refusés par toutes les anciennes règles** (U+200E, U+200F, U+202A à U+202E, U+2066 à U+2069) : aucune opération légitime
   d'un poste ancien ne les porte, et la garde contre un nom déguisé reçu d'un autre poste reste. Une seule source : constante exportée
   `DIRECTION_CHARS` dans `src/core/domain/text.ts`, à côté de `CONTROL_CHARS`, **réemployée par `scanInvisibleChars`** pour sa famille
   « direction » (aucune seconde liste ; passage de ce fichier pour cette constante seule, U+061C restant dans la famille de l'origine).
   Ainsi `t5-modeles-deux-postes.test.ts` l. 111 et `t12-regles-forge.test.ts` l. 91 restent verts sans changement ; ajouter un essai
   « U+00AD rejoué gardé tel quel ». **Limite à écrire** : U+2028 et U+2029, admis autrefois dans un nom de règle, sont refusés au rejeu
   par `CONTROL_CHARS` (cas rare, gardé).
2. **Lot A, clés de champ** : `fieldsProblem(fields, { fresh })`, `fresh` faux par défaut (clé jugée sur `CONTROL_CHARS` et les blancs aux
   bouts) ; `validateTemplateDraft` passe `fresh: !replayed` ; `board-model.ts` l. 112 et 119 gardent la valeur par défaut, sans
   modification. Essai : une copie de tableau dont une clé porte U+00AD reste lisible.
3. **Lot A, essai du ZWJ à cheval** : « 57 signes ordinaires suivis de 👨 U+200D 👩 » (le ZWJ tombe à l'indice 59, dernier signe gardé par
   la coupe à 60) ; l'essai affirme d'abord que, sans le second nettoyage, le résultat finirait par U+200D.
4. **Lot B, `cleanRuleName`** suit B5 : validation, `cutColumnName`, puis `stripInvisibleChars` et `trim()` ; essai 57 signes + 👨 U+200D
   👩 et idempotence (`cleanRuleName(cleanRuleName(x).value)`) ; mutation : second nettoyage retiré.
5. **Bornes des fichiers** : `checklists/service.ts` aussi l. 345 et 365 (`addList`, `renameList` ; `renameList` passe `kept = list.title`) ;
   imports hors des lignes bornées permis (`board-paste.ts`, `board-templates.ts`, `board-print.ts`, `automation-rules.ts`,
   `checklist-cases.ts`, `checklist-lists.ts`, `project-relay.ts` l. 15-19) ; listes locales retirées nommément (`CONTROL` et `INVISIBLE` de
   `board-paste.ts`, `FORBIDDEN_IN_NAME` d'`automation-rules.ts`, `CONTROL_OR_DIRECTION` de `project-relay.ts`). Bornes réelles :
   `board-print.ts` l. 38-46 ; `readTemplate` jusqu'à l. 116 ; `automation-rules.ts` l. 114-125 ; écrans
   `src/renderer/features/projects/ChecklistPanel.tsx` l. 98-103 et `src/renderer/features/projects/views/KanbanRuleEditor.tsx` l. 39 ;
   `relay-end.ts` et `relay-guard.ts` sont sous `src/core/domain/`.
6. **Lot E** : hypothèse **confirmée** par la relecture (`projectfile.reclaim` et `projectfile.take` sont « station » dans
   `src/backend/modules/sync/recovery-fields.ts` l. 540 et 542 : jamais rejoués ; B3 ne s'applique pas). Essais écrits avec des
   échappements (`'Pour la\u00adrecette'`, `'ab\u2028cd'`), jamais de caractère invisible brut.
7. **Idempotence de `cleanLine`** : essai `it.each` de `cleanLine(cleanLine(x)) === cleanLine(x)` sur des suites mélangées (👨 U+00AD
   U+200D 👩, ZWJ doublé, sélecteur orphelin) ; un échec est une demande sur `text.ts`, jamais une liste locale.
8. Rejeu en plus : essai de `timeline-print.ts` (appelle `printColumnLabel`), e2e `sm22-regles` et `uc08-copie-regle`. Branche unique
   `claude/bao-16-nettoyage-abe` (la mention `claude/bao-16-textes-<lot>` de la fiche est caduque).

### Copies écartées ou renvoyées [Proposition, à acter au registre sous CH-12]

- **Écartées** (autres règles) : `xml.ts` (bonne forme XML 1.0 ; TABLEAU-BLANC importe `escapeXml`) ; `layout.ts` (équivalence pour
  le système de fichiers) ; `ancestry.ts` (échappement) ; `schedule.ts` `CONTROL_OR_RESERVED` (noms déjà inscrits) ; `capture.ts`
  (figé). *(Orchestrateur, moment A, D-274.)*
- **Gardée telle quelle (Q1)** : `rich-text.ts` `CONTROLS`. Le lot F est retiré. *(Orchestrateur, moment A, D-274.)*
- **Renvoyées (points ouverts)** :
  - `displayText` (B4, B5) ;
  - les noms du dossier partagé `projectFileStem`, `relayFileName` et `isListableName`. Les durcir cacherait des fichiers déjà
    déposés et refuserait l'enregistrement (`shared.ts` l. 343). Ils changent ensemble, avec un plan de transition ; niveau 3 ;
  - `rich-text-links.ts` : EDITEUR actif, garantie « n'importe rien », ouverture des liens par `src/main` ; niveau 3.
  *(Orchestrateur, moment A, D-274.)*

### Chevauchements avec les sessions en cours

- **BAO-8** (`src/core/finance/**`, `src/core/portfolio/**`, `portfolio-print.ts`, commentaires de `access/service.ts`) : aucune
  copie dans ces chemins. **Aucun chevauchement.** *(Orchestrateur, moment A, D-274.)*
- **SONDAGES-REUNIONS** (`minutes-text.ts` importe `isBlankText`) : `isBlankText` est hors du passage du lot 0, avec une annonce P-6.
  `displayText` n'est plus migrée, donc `FileResponses.tsx` ne voit aucun changement. *(Orchestrateur, moment A, D-274.)*
- **TABLEAU-BLANC** (`whiteboard-*`) : `xml.ts` est écarté ; `whiteboard-model.ts` est hors inventaire. **Aucun chevauchement.**
  *(Orchestrateur, moment A, D-274.)*
- **BAO-26** (`src/core/leveling/**`) : aucune copie. **Aucun chevauchement.** *(Orchestrateur, moment A, D-274.)*
- **Annonces P-6** : SONDAGES-REUNIONS (lot 0), AP (lot C), SAV (lot D, branche ancienne). EDITEUR n'est plus touché (Q1).
  *(Orchestrateur, moment A, D-274.)*
- `node scripts/controle/check-overlaps.mjs --chantier BAO-16` et P-8 (`git fetch --all --prune`) sont à exécuter avant chaque
  lancement ; ils ne l'ont pas été (arbre en lecture seule). Les lots sont à inscrire au registre (CH-243 à CH-249, branches
  `claude/bao-16-textes-<lot>`, le lot 0 sur `claude/bao-16-exports`). *(Orchestrateur, moment A, D-274.)*

**Règles de la session (D-274)** *(Orchestrateur, moment A, D-274.)*

- Aucune dépendance nouvelle.
- Pas de seconde implémentation d'une aide partagée (CH-12) ; aucune liste locale nouvelle. Un lot qui en aurait besoin s'arrête et
  écrit une demande.
- Aucun caractère invisible brut dans le code ni dans les essais (B1).
- Au rejeu, aucun refus nouveau (B2, B3).
- Une phrase de refus existante n'est jamais changée.
- Ni tolérance ni retentative dans les essais.
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre ne sont jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.
- Aucun lot n'est « terminé » sans intégration vérifiée sur l'assemblage.

**Question au propriétaire** : aucune. Les choix visibles découlent de D-267 et des décisions Q1 et Q2 de la coordination ci-dessus.
Les autres sont techniques et pris dans le sens prudent : rien n'est refusé de ce qui est déjà gardé ou reçu, rien n'est caché de ce
qui est déjà déposé. *(Orchestrateur, moment A, D-274.)*

### 2026-11-27 — lot G, relecture et intégration (moment C, ORCH, D-274)

- Relecture indépendante (niveau 3 tenu par Opus 5.5) : « conforme avec réserves », aucune fuite, aucune liste locale, mutations M1 à M5
  tuées ; 28, 71, 215 et 101 essais rejoués verts.
- **BAO-16-D14 accordée** et faite à l'intégration : le commentaire de tête de `src/core/extensions/panel.ts` renvoie à la liste unique
  (`hasInvisibleChar`) et à `panelTextProblem`.
- m1 : le guide 11 dit aussi que la valeur tapée dans un champ texte d'un panneau suit la même règle. m2 : `docs/guide/11-extensions.md`
  acté (demandé par la section du lot). m3 (lettres hors du plan de base dans `safeName`) : sans changement, l'identifiant ASCII reste
  affiché. Intégré dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

### 2026-11-30 — lots A, B et E, relecture et intégration (moment C, ORCH, D-274)

- Relecture « conforme avec réserves », aucune fuite ; `DIRECTION_CHARS` unique ; `t5-modeles-deux-postes` l. 111 et `t12-regles-forge`
  l. 91 verts sans changement. m2 (clés de champ jugées aussi sur la direction) : acté, plus prudent. À reprendre : m1 (essai
  d'intégration « nom de règle U+202E reçu, refusé au rejeu ») et m4 (commentaire de `judgeMotive`) ; BAO-16-D14 (aide `rejectsText`) à
  une prochaine tranche courte. Intégrés dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## BAO-16, reprise du nettoyage des textes : m1, m4, D14, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « conforme avec réserves » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*

> **Constat de départ (tête `196f18099`, relevé sur `82b70b1ad` : même code, docs seulement, aucune ligne citée n'a bougé ; lecture seule)** [Constat vérifié] : la partie « lot G » de BAO-16-D14 est **déjà faite** à
> l'intégration du lot G (`src/core/extensions/panel.ts` l. 6-9 renvoie à `hasInvisibleChar` et à `panelTextProblem`) : rien à y faire.
> Restent : m1, m4 et la partie « lot B » de BAO-16-D14 (aide `rejectsText`). Aucune aide `rejectsText` dans `src/` ; aucune branche
> non intégrée sur ces chemins (`git branch -r --no-merged HEAD` : aucune branche `bao-16`). *(Orchestrateur, moment A, D-274.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : remaniement sans changement de règle (D-267 réponse 1, Q2 et correction 1 de D-274
  déjà décidées) ; aucun droit, aucune donnée personnelle. Branche `claude/bao-16-nettoyage-reprise`, partie de `5be6bcb56` ou plus récente (branche
  `claude/orch-sauvegarde`). **UC** : UC-16, UC-42 (aucun UC clos). Passage **CH-278**. *(Orchestrateur, moment A, D-274.)*
- **Au début** : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` ; relever sur la tête chaque ligne citée
  ci-dessous et écrire au journal celles qui ont bougé. Aucune session en cours ne touche ces fichiers (BAO-24 relance 2, EQUIPE-DROITS
  étape 1b : fichiers disjoints). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **BAO-16-D14, l'aide commune.** Dans `src/core/domain/text.ts`, juste après `DIRECTION_CHARS` (l. 131-137), une aide exportée
   `rejectsText(value: string, { replayed = false, kept = null }: { replayed?: boolean; kept?: string | null } = {}): boolean`.
   Elle rend `true` si le texte est refusé : `value.trim() !== kept && (replayed ? CONTROL_CHARS.test(value) || DIRECTION_CHARS.test(value)
   : hasInvisibleChar(value))`. C'est **mot pour mot** la composition d'aujourd'hui ; aucune famille ajoutée ni retirée. Commentaire :
   origine (liste unique), valeur gardée (comparée après `trim()`), rejeu ou lecture d'une valeur reçue (contrôles et direction seuls,
   B2, B3 de D-274). Pas d'options `tab` ni `lineBreaks` : aucun appelant n'en a besoin ; un besoin futur est une demande. *(Orchestrateur, moment A, D-274.)*
2. **Les quatre appelants la réemploient** (CH-12), sans changer de sens ni de phrase :
   - `src/core/domain/automation-rules.ts` l. 125 (`cleanRuleName`) : `const refused = rejectsText(raw, { replayed, kept });`.
     Import l. 19 : `CONTROL_CHARS` et `DIRECTION_CHARS` retirés ; `hasInvisibleChar` et `stripInvisibleChars` restent (l. 129, B5).
   - `src/core/domain/checklist-cases.ts` l. 26 (`normalizeAssignee`) : `if (rejectsText(value, { replayed, kept })) return …` ;
     import l. 8.
   - `src/core/domain/checklist-lists.ts` l. 26 (`normalizeListTitle`) : même chose sur `title` ; import l. 5.
   - `src/core/domain/board-templates.ts` l. 50 (`kept`) : `v !== '' && v === v.trim() && !rejectsText(v, { replayed: true })` ;
     import l. 17. Les commentaires l. 8-11 et l. 49 nomment `rejectsText` au lieu des deux constantes.
   Les commentaires de tête des trois aides (`automation-rules.ts` l. 114-120, `checklist-cases.ts` l. 17-21, `checklist-lists.ts`
   l. 18-22) renvoient à `rejectsText`. Les services (`rules/service.ts` l. 193 et 225, `checklists/service.ts`) ne changent pas. *(Orchestrateur, moment A, D-274.)*
3. **m4.** `src/core/domain/project-relay.ts` l. 128, commentaire de `judgeMotive` seulement. Il dit aujourd'hui « sans caractère de
   contrôle », moins que la règle. Texte proposé : « Motif : 3 à 500 caractères, texte propre (`isCleanText`), blancs coupés, sans
   caractère invisible ou trompeur (`hasInvisibleChar`, liste unique ; emoji composés admis) ni forme d'UUID. Saisie au poste, jamais
   rejouée (`projectfile.take` et `projectfile.reclaim` sont « station » dans `sync/recovery-fields.ts`). » Le code de
   `judgeMotive` ne change pas (il n'entre pas dans `rejectsText` : ni `kept` ni rejeu). *(Orchestrateur, moment A, D-274.)*
4. **m1.** Dans `tests/integration/bao-16-nettoyage-b.test.ts`, un essai nouveau après l. 77 : un nom de règle avec U+202E **reçu**
   d'un autre poste est **refusé au rejeu**. Même montage que l'essai l. 54-77 (`world`, `boards`, `rewrite`, `settle`). L'essai écrit
   l'échappement `'Rè‮gle N'`, jamais le caractère brut (B1). *(Orchestrateur, moment A, D-274.)*
5. **Rien d'autre.** Aucune phrase de refus changée ; aucun écran, aucun service, aucun contrat ; aucune liste locale nouvelle ; aucun
   autre appelant de `hasInvisibleChar` migré. Pas de guide : rien ne change pour la personne. *(Orchestrateur, moment A, D-274.)*

**Fichiers** (seuls modifiables) : `src/core/domain/text.ts` (ajout seul après l. 137 : `rejectsText` et son commentaire ; l. 1-137 inchangées) ; `src/core/domain/automation-rules.ts`
(l. 19, 114-125) ; `src/core/domain/checklist-cases.ts` (l. 8, 17-26) ; `src/core/domain/checklist-lists.ts` (l. 5, 18-26) ;
`src/core/domain/board-templates.ts` (l. 8-11, 17, 49-50) ; `src/core/domain/project-relay.ts` (l. 128 seulement) — tous par le passage
CH-278 ; essais de BAO-16 : `tests/unit/bao-16-nettoyage-reprise.test.ts` (nouveau), `tests/unit/bao-16-nettoyage-b.test.ts`
(l. 108-114), `tests/integration/bao-16-nettoyage-b.test.ts` (ajout) ; cette fiche (journal). Jamais `.github/`, le registre,
`docs/STATUS.md`, `docs/DECISIONS.md`, `docs/CONTRACTS.md`, `tests/unit/texte-invisibles.test.ts`, `tests/unit/bao-16-nettoyage-e.test.ts`. *(Orchestrateur, moment A, D-274.)*

**Attente changée volontairement** (ancienne et nouvelle au journal) : `tests/unit/bao-16-nettoyage-b.test.ts` l. 113,
`toContain('hasInvisibleChar')` devient `toContain('rejectsText')` pour les trois fichiers, et l. 112 ajoute
`not.toMatch(/CONTROL_CHARS\.test|DIRECTION_CHARS\.test/)`. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** (`it.each`, échappements seuls) *(Orchestrateur, moment A, D-274.)*
- `tests/unit/bao-16-nettoyage-reprise.test.ts`, contre la tête (rouge : `rejectsText` n'existe pas) :
  - Marc saisit le nom de règle « a U+00AD b » : refusé à l'origine ; reçu (`replayed`) : admis ; gardé (`kept`, avec blancs autour) :
    admis.
  - Paul saisit « a U+202E b » : refusé à l'origine, au rejeu, et aussi s'il diffère de la valeur gardée.
  - Claire saisit une famille (👨 U+200D 👩 U+200D 👧) : admise partout.
  - Hugo : « a U+2028 b » refusé à l'origine et au rejeu (limite écrite au lot B) ; « a U+061C b » refusé à l'origine, admis au rejeu.
  - **Équivalence** : pour une table de valeurs (les quatorze du lot B, unité l. 33-47, plus famille, vide, blancs aux bouts) et
    les quatre combinaisons `replayed` × `kept`, `rejectsText` donne la même réponse que l'ancienne composition écrite dans l'essai.
  - Source : les quatre fichiers appelants n'ont plus `CONTROL_CHARS.test` ni `DIRECTION_CHARS.test` ; `text.ts` a une seule
    définition de `rejectsText`, qui réemploie `CONTROL_CHARS`, `DIRECTION_CHARS` et `hasInvisibleChar` sans écrire de classe de caractères (`bao-16-nettoyage-a` unité l. 36 reste vert) ; aucun caractère invisible brut (`hasInvisibleChar(source, { tab: true, lineBreaks: true })`).
- `tests/integration/bao-16-nettoyage-b.test.ts` (m1) : Nadia, sur N, crée la règle « Règle N » ; son opération en attente est
  réécrite avec le nom « Rè U+202E gle N » (poste forgé) ; après `settle`, sur A et sur le point P, aucune ligne `automation_rules`
  de cet id ; la trace du refus est une méthode `rule.create` (`failedHere` ou `refusedHere`, comme `t12-regles-forge.test.ts`
  l. 125-127) ; un geste légitime de N après elle arrive partout. **Cet essai est vert dès le départ** (garde déjà tenue par
  `cleanRuleName` ; `t12-regles-forge` l. 91 la touche déjà parmi d'autres forges ; cet essai la prouve seule, comme le demande la relecture). Le caractère brut de `t12-regles-forge` l. 91 est signalé au journal, sans être modifié. L'essai est prouvé par la mutation M3, et le journal le dit. *(Orchestrateur, moment A, D-274.)*

**Mutations** (une à la fois, fichier remis après chacune, `cmp` identique ; chacune tuée) *(Orchestrateur, moment A, D-274.)*
- M1 : exception `kept` retirée dans `rejectsText` (essais « gardé », lot B intégration l. 32-52 rouges).
- M2 : `kept` comparé avant `trim()` (essai « gardé avec blancs » rouge).
- M3 : `DIRECTION_CHARS` retirée du rejeu (m1 rouge, et `t12-regles-forge`).
- M4 : `replayed` ignoré (essais « reçu » rouges, dont `bao-16-nettoyage-b` intégration l. 54-77).
- M5 : `board-templates.ts` l. 50 appelle `rejectsText(v)` sans `replayed: true` (modèle ancien avec U+00AD : `bao-16-nettoyage-a`
  rouge).
- M6 : un appelant garde l'ancienne composition (essai de source rouge).
- M7 : `CONTROL_CHARS` retirée du rejeu (essai de Hugo « U+2028 au rejeu » rouge). *(Orchestrateur, moment A, D-274.)*

**Rejeu** (un seul vitest à la fois) *(Orchestrateur, moment A, D-274.)*
- Unité, intégration, `unit-web` : `bao-16-nettoyage-*`, `texte-invisibles`, `t5-*`, `t7-*`, `t11-*`, `t12-*`, `corr-t12-*`
  (dont `t5-modeles-deux-postes` l. 111 et `t12-regles-forge` l. 91), `f3-noyau-offre` ; importeurs relevés au lot B :
  `cal-d-integration`, `t4-sans-effet`, `cal-echeances-jours`.
- `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps`.
- e2e : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/sm22-regles.spec.ts
  tests/e2e/uc08-copie-regle.spec.ts tests/e2e/t12-regles.spec.ts tests/e2e/checklist.spec.ts tests/e2e/t7-listes.spec.ts
  tests/e2e/t7-cases.spec.ts tests/e2e/t5-modeles.spec.ts --trace off`.
- B1 à la fin : relecture par script de chaque fichier écrit (catégories Cc, Cf, Zl, Zp) ; l'outil d'écriture a déjà changé `\u`
  suivi de quatre chiffres en caractère brut (lots 0, D, E). *(Orchestrateur, moment A, D-274.)*

**Journal** : UC, fichiers, rouge puis vert (chiffres), mutations, rejeu, limites. Demande BAO-16-D14 : partie B faite, à fermer par
la coordination ; réserves m1 et m4 : faites. Pas « terminé » avant l'intégration vérifiée sur l'assemblage. *(Orchestrateur, moment A, D-274.)*

### Passages à inscrire (inscrits au registre par la coordination)

- **CH-278** (accordé, titulaire COORD) — BAO-16, reprise du nettoyage (m4, D14) : `src/core/domain/text.ts` (ajout seul
  après l. 137 : `rejectsText` et son commentaire ; l. 1-137 inchangées ; titulaire COORD, `TECH.normalisation-texte`,
  comme CH-243) ; `src/core/domain/automation-rules.ts` l. 19 et 114-125 ; `src/core/domain/checklist-cases.ts` l. 8 et 17-26 ;
  `src/core/domain/checklist-lists.ts` l. 5 et 18-26 ; `src/core/domain/board-templates.ts` l. 8-11, 17 et 49-50 ;
  `src/core/domain/project-relay.ts` l. 128 (commentaire seul) ; `FICHIER_ATTRIBUE_AILLEURS`. Titulaires : T5, T7, T11, CAL, F3 clos,
  donc COORD (même recoupement que le tableau « Constat vérifié », lignes 2, 4, 8, 9, 10). Mêmes bornes que CH-247, CH-248, CH-249,
  réduites à ces lignes.
- Essais `tests/unit/bao-16-nettoyage-*.test.ts` et `tests/integration/bao-16-nettoyage-b.test.ts` : fichiers de BAO-16, aucun
  passage. `tests/integration/t12-regles-forge.test.ts` et `tests/unit/texte-invisibles.test.ts` : lus, jamais modifiés.
- Ordre avec les sessions en cours : aucun chevauchement (BAO-24 relance 2 : `src/core/finance/earned-value.ts`, `bao24-*`, guide 06 ;
  EQUIPE-DROITS 1b, CH-277 : `access/service.ts`, `masking.ts`, `portfolio/dependencies.ts`, `reports/service.ts`). Lancement possible
  en parallèle.

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

- Passage **CH-278** accordé (titulaire COORD) sur `src/core/domain/text.ts` (ajout seul après l. 137) et les quatre appelants, plus le commentaire de `judgeMotive` (`project-relay.ts`).
- Pas d'options `tab` ni `lineBreaks` dans `rejectsText` : accepté. Un besoin futur est une demande.
- Relecture m3 : le caractère brut U+202E de l'essai `t12-regles-forge` (l. 91) est signalé au journal, l'essai n'est pas modifié.
- Le commentaire de `judgeMotive` garde `hasInvisibleChar(value)` dans le code (`bao-16-nettoyage-e` unité l. 49 le lit).

### Journal — reprise du nettoyage (m1, m4, D14), session BAO-16 (D-274, CH-278)

- **UC** : UC-16, UC-42 (aucun UC clos). Branche `claude/bao-16-nettoyage-reprise`, partie de `746da4ab9` (`claude/orch-sauvegarde`).
- **Au début** [Résultat vérifié] : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-16` : aucun chevauchement (une
  information connue, CH-134). Lignes citées relevées sur la tête : **aucune n'a bougé** (`text.ts` l. 131-137 ; `automation-rules.ts`
  l. 19, 114-125 ; `checklist-cases.ts` l. 8, 17-26 ; `checklist-lists.ts` l. 5, 18-26 ; `board-templates.ts` l. 8-11, 17, 49-50 ;
  `project-relay.ts` l. 128 ; essais l. 33-47, 54-77, 108-114).
- **Fait** : `rejectsText` ajoutée après `DIRECTION_CHARS` (`text.ts`, l. 1-137 inchangées), composition mot pour mot ; les quatre
  appelants la réemploient (imports réduits ; `hasInvisibleChar` et `stripInvisibleChars` restent dans `automation-rules.ts`, B5) ;
  commentaires de tête renvoyant à `rejectsText` ; commentaire de `judgeMotive` remplacé par le texte proposé (code inchangé ;
  `hasInvisibleChar(value)` toujours présent). Aucune phrase de refus, aucun service, écran ou contrat changé.
- **Fichiers** : `src/core/domain/text.ts`, `automation-rules.ts`, `checklist-cases.ts`, `checklist-lists.ts`, `board-templates.ts`,
  `project-relay.ts` ; `tests/unit/bao-16-nettoyage-reprise.test.ts` (nouveau), `tests/unit/bao-16-nettoyage-b.test.ts`,
  `tests/integration/bao-16-nettoyage-b.test.ts` ; cette fiche.
- **Attente changée volontairement** : `tests/unit/bao-16-nettoyage-b.test.ts`, bloc « CH-12 et B1 » : ancienne attente
  `expect(source).toContain('hasInvisibleChar')` ; nouvelle `expect(source).toContain('rejectsText')`, plus une ligne ajoutée
  `expect(source).not.toMatch(/CONTROL_CHARS\.test|DIRECTION_CHARS\.test/)` (trois fichiers).
- **Rouge** (contre la tête, essais seuls) : `bao-16-nettoyage-reprise` unité 30 rouges sur 31 (seul « cet essai » vert) ;
  `bao-16-nettoyage-b` unité 3 rouges (attente changée). Total : 33 rouges, 89 verts. **m1** (`bao-16-nettoyage-b` intégration,
  nouvel essai) : vert dès le départ, comme prévu (4 sur 4).
- **Vert** : unité `bao-16-nettoyage-reprise` + `bao-16-nettoyage-b` : 122 sur 122.
- **Mutations** (une à la fois, fichier remis, `cmp` identique après chacune) — toutes tuées :
  - M1 (exception `kept` retirée) : reprise 17 rouges ; intégration lot B l. 32-52 rouge.
  - M2 (`kept` comparé avant `trim()`) : reprise 3 rouges (dont « gardé, blancs autour » et la source).
  - M3 (`DIRECTION_CHARS` retirée du rejeu) : **m1 rouge** (intégration lot B). **Écart à l'attente** : `t12-regles-forge` reste
    **vert** sous M3 (2 sur 2) — la forgerie l. 91 est refusée pour une autre raison ; c'est l'essai m1 seul qui prouve la garde.
  - M4 (`replayed` ignoré) : reprise 11 rouges ; intégration lot B l. 54-77 rouge.
  - M5 (`board-templates.ts` sans `replayed: true`) : `bao-16-nettoyage-a` unité 7 rouges.
  - M6 (`checklist-lists.ts` garde l'ancienne composition) : essai de source rouge.
  - M7 (`CONTROL_CHARS` retirée du rejeu) : reprise 8 rouges (dont Hugo « U+2028 au rejeu »).
- **Rejeu** (un seul vitest à la fois) : unité 29 fichiers, 649 sur 649 ; `unit-web` 20 fichiers, 164 sur 164 ; intégration
  74 fichiers, 471 sur 471 (motifs `bao-16-nettoyage-*`, `texte-invisibles`, `t5-*`, `t7-*`, `t11-*`, `t12-*`, `corr-t12-*`,
  `f3-noyau-offre`, `cal-d-integration`, `t4-sans-effet`, `cal-echeances-jours`). `npm run typecheck` : sans erreur ;
  `lint:boundaries` : conformes ; `lint:overlaps` : aucun chevauchement. `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` (les sept fichiers de la consigne, `--trace off`) : 11 passés.
- **B1** : l'outil d'écriture a de nouveau changé les échappements en caractères bruts dans le nouvel essai ; remis en échappements
  par script, puis relecture par script de chaque fichier écrit (catégories Cc, Cf, Zl, Zp) : aucun caractère brut.
  Signalé sans modification : `tests/integration/t12-regles-forge.test.ts` l. 91 porte U+202E **brut** (`'f-create-nom-rtl'`).
- **Limites** : branche non intégrée ; rien n'est « terminé » avant l'intégration vérifiée sur l'assemblage. L'en-tête de
  `cleanRuleName` prend une ligne de plus (l. 114-121).
- **Demandes à la coordination** : BAO-16-D14, partie « lot B » faite (partie « lot G » déjà faite) : à fermer par la coordination ;
  réserves m1 et m4 faites. Écart M3 / `t12-regles-forge` ci-dessus à noter. Aucun besoin hors consigne.

- 2026-12-01 — **Reprise du nettoyage (m1, m4, D14), moment C et intégration** : relecture indépendante (niveau 1, Opus 5.5) « conforme » ; `rejectsText` rend la règle d'avant pour chaque appelant ; l'écart de M3 (`t12-regles-forge` vert) vient de cet essai, hors périmètre, qui reste lu et non modifié ; m1 le tue. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : à l'intégration de la relance 1 de 1b (EQUIPE-DROITS), la coordination a recalé une attente d'un de vos essais (« lire tout le projet » exige désormais `items.list` **et** `items.get` entiers ; le tableau de bord lit l'aperçu des droits pour sa mention « lecture partielle »). *(Orchestrateur, D-274.)*
