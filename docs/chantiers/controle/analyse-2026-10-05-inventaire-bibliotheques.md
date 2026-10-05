# Inventaire : ce qui pourrait être repris d'une bibliothèque existante (R-52)

- Publication : rapport de l'analyste indépendant de la coordination (lecture seule), reproduit sans modification de fond ; décisions du propriétaire et suites de la coordination en fin de document.
- Date : 2026-10-05 (entre 16:50Z et 17:50Z environ).
- Auteur : analyste indépendant de la coordination. Travail **en lecture seule** : aucun commit, aucune installation dans le dépôt.
- Base lue : branche `claude/cool-curie-c6snmd`, tête `1172911`. Pendant l'analyse, la tête est passée à `7499558`. Les deux commits ajoutés ne touchent que la documentation (5 fichiers, R-52). `src/` est inchangé.
- Légende : **[V]** vérifié (commande et résultat en annexe) ; **[H]** hypothèse ; **[P]** proposition. Aucune décision n'est prise ici.
- Effort : en **cycles** d'environ une heure (un aller-retour chantier → relecture → intégration), règle 14 des chantiers. Toutes les estimations sont des **[H]**.

## Résumé

1. [V] Environ 11 900 lignes de code maison refont des fonctions de bibliothèques connues, en 25 blocs. Cela fait environ 12 % des 102 696 lignes de `src/` hors essais. Presque tous ces blocs ont des essais. Aucune branche n'ajoute de bibliothèque.
2. [P] À reprendre dès que le besoin est confirmé : les icônes `lucide-react` (ISC), si le propriétaire répond oui à Q-22 (3). La fusion à trois points `node-diff3` (MIT) pour le brouillon partagé (lot L4). L'export PDF par `webContents.printToPDF` d'Electron, sans bibliothèque.
3. [P] Reprise conseillée ensuite : IMAP et SMTP par `imapflow` (MIT) et `nodemailer` (MIT-0). Ce protocole est difficile, et le code maison n'a jamais été essayé sur un vrai serveur.
4. [P] À garder en code maison : ZIP, XML, moteurs de modèles DOCX, ODT, PPTX, RTF et XLSX (fidélité et relecture UC-28, qu'aucune bibliothèque n'offre), CSV, ICS, WebDAV et CalDAV (sécurité), MPX et MSPDI, VSDX, dates, expressions.
5. Planning (Gantt) et calendrier : à décider selon le besoin (U4). Candidats sous licence MIT : SVAR React Gantt, frappe-gantt, dhtmlx-gantt Community et FullCalendar. dhtmlx-gantt est passé sous MIT : `docs/DEPENDENCIES.md` le dit encore sous GPL.
6. Au propriétaire : `ical.js` (MPL-2.0), `elkjs` (EPL-2.0 ou GPL-3.0), MPXJ pour `.mpp` (LGPL-2.1, Java), les doubles licences, les modèles de transcription (R-34) et les éditions PRO payantes à côté des cœurs MIT.
7. [V] À écarter : `xlsx` publié sur npm (0.18.5, deux failles « high »), `expr-eval` (faille « critical ») et `exceljs` (aucune publication depuis 2023-10-19).
8. Toute adoption demande quatre choses : une exception de frontière, l'ajout à `SHIPPED`, la revue dans `DEPENDENCIES.md`, et `MIT-0` dans `PERMISSIVE` si `nodemailer` est retenu.

## 1. Règles appliquées (lues)

- **D-06** : composants open source privilégiés. **D-16** et **D-29** : licence propriétaire, vente possible. Conséquence : GPL et AGPL sont exclues des composants distribués.
- **R-52** (registre, `REP-20261005-1650-R-52.md`) et **règle 0** de `docs/DEPENDENCIES.md` : reprise d'abord. Une licence MPL, LGPL ou double, ou des données et modèles distribués, vont au propriétaire.
- `scripts/check-licenses.mjs` [V] : `SHIPPED = electron, react, react-dom, scheduler, zod`. `PERMISSIVE` contient MIT, Apache-2.0, BSD-2/3, ISC, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense, Python-2.0 et CC-BY-4.0. **Absents** : `MIT-0`, `PSF-2.0` et `EUPL`.
- `scripts/check-boundaries.mjs` [V] : le noyau n'admet que `zod`. Le backend admet `zod` et `node:*`. L'interface n'admet que `react` et `react-dom`. Chaque bibliothèque demande une exception écrite, couche par couche.
- `scripts/build.mjs` [V] : tout est regroupé (`bundle: true`) sauf `electron`. Un module natif (transcription locale) devra être déclaré externe et sorti de l'archive asar [H].
- `ARCHITECTURE_GUARDRAILS.md` : vérifier la licence du code et des données, l'activité, la sécurité, la taille et le hors-ligne.
- Branches non intégrées [V] : sur les 25 références distantes locales, les 23 qui ont un `package.json` ont toutes les mêmes 14 paquets de développement. Aucune n'ajoute de bibliothèque. Ces références datent du dernier `fetch` ; aucun `fetch` n'a été fait.

## 2. Partie 1 — code maison qui refait une bibliothèque connue

Lecture des colonnes :
- « Lignes » : `wc -l` hors essais [V].
- « Essais » : cas `it(`/`test(` des fichiers d'essai dédiés [V]. Le nombre de fichiers d'essai qui citent le module est donné entre crochets [V].
- « Licence » : champ `license` de npm [V]. Pour les cas ambigus, le fichier LICENSE a été lu dans l'archive [V].
- La dernière colonne donne l'effort pour **remplacer** le code maison, puis le risque.

| # | Fonction | Code maison (fichiers, lignes) | Essais | Bibliothèque candidate | Licence vérifiée | Version, date | Recommandation | Effort réel ; risque |
|---|---|---|---|---|---|---|---|---|
| 1 | ZIP en flux des sauvegardes (ZIP64, mémoire bornée) | `backend/modules/backup/stream-zip.ts` (510) | `backup.test` 10, `backup-interruptions.test` 6 [3 fichiers] | `yazl` (écriture) + `yauzl` (lecture) | MIT ; dépendances `buffer-crc32` MIT, `pend` MIT | yazl 3.3.1, 2024-11-23 ; yauzl 3.4.0, 2026-06-07 | **Garder** : fait et essayé (ZIP64, CRC et SHA-256, annulation, lecture des anciennes archives). Gain faible. | 3 à 5 cycles ; compatibilité des sauvegardes existantes, essais d'interruption |
| 2 | ZIP en mémoire (fichiers Office) | `backend/util/zip.ts` (308) | `zip.test` 3 [18 fichiers d'essai s'en servent pour fabriquer des archives] | `fflate` | MIT, aucune dépendance | 0.8.3, 2026-05-16 | **Garder**. [H] fflate ne semble pas écrire de ZIP64 : seule la lecture des tailles ZIP64 apparaît dans son code. `jszip` est sous double licence (LICENSE lu). | 2 cycles ; 18 fichiers d'essai à adapter |
| 3 | Analyseur XML (sans DTD, réémission à l'identique) | `core/documents/xml.ts` (408) | [13 fichiers] | `fast-xml-parser` ; `@xmldom/xmldom` ; `saxes` | MIT (6 dépendances MIT) ; MIT ; ISC | 5.11.2, 2026-09-29 ; 0.9.12, 2026-08-21 ; 6.0.0, 2021-11-07 (inactif) | **Garder** : sécurité (DTD et entités externes refusées), fidélité octet pour octet des nœuds non modifiés, noyau pur. [H] Une bibliothèque re-sérialise le XML. | 4 à 8 cycles ; risque élevé : une dizaine de modules en dépendent |
| 4 | Modèles DOCX (WordprocessingML) | `core/documents/wordml.ts`, `wordml-build.ts`, `backend/modules/documents/docx.ts` (1 113) | `documents.test` 32 [9 fichiers] | `docxtemplater` ; `docx` ; `mammoth` (lecture) | docxtemplater : **MIT ou GPLv3** (LICENSE lu), **modules payants** (image, HTML, XLSX, graphiques) ; docx : MIT, dépend de `jszip` (double licence) ; mammoth : BSD-2-Clause | 3.71.0, 2026-09-21 ; 9.8.1, 2026-09-28 ; 1.13.0, 2026-09-26 | **Garder** : contrôles `w:sdt` balisés `pos:…` pour la relecture (UC-28), marqueur de valeur absente, syntaxe `{{…}}`. Déjà écartés dans `DEPENDENCIES.md`. | — |
| 5 | Modèles ODT, PPTX (DrawingML), RTF | `core/documents/odf.ts` + `odt.ts` (1 050) ; `drawingml.ts` + `pptx.ts` (452) ; `core/documents/rtf.ts` + `rtf.ts` (854) | ODF 50 + 12 ; présentations 9 ; RTF 12 + 4 | `rtf.js` (rendu HTML seulement) | MIT ; dépendance `codepage` Apache-2.0 | 3.0.9, 2022-07-16 (inactif) | **Garder**. [H] Aucune bibliothèque JS connue ne fait de modèles avec signets en ODT ou RTF. | — |
| 6 | Paquets OOXML et ODF, détection du contenu actif | `documents/package.ts`, `active-content.ts` (857) | [plusieurs, dont `formats-macros`] | — | — | — | **Garder** : sécurité propre au produit. | — |
| 7 | XLSX : lecture, écriture fidèle d'une feuille, modèles | `core/imports/xlsx.ts`, `connectors/xlsx-sheet.ts`, `spreadsheets/xlsx-template.ts`, `documents/xlsx.ts` (1 667) | `xlsx-sheet.test` 13, `formats-classeurs` 13 [10 fichiers] | `xlsx` (SheetJS, npm) ; `exceljs` ; `read-excel-file` ; `write-excel-file` | xlsx : Apache-2.0, **2 failles « high »** ; exceljs : MIT, dépend de `jszip` ; read- et write-excel-file : MIT | xlsx 0.18.5, **2022-03-24** ; exceljs 4.4.0, **2023-10-19** (21 Mio) ; 9.3.10, 2026-08-10 ; 4.1.1, 2026-06-08 | **Garder**. [H] Aucune ne réécrit seulement les cellules synchronisées en reprenant le reste à l'identique. **Écarter** xlsx de npm (failles) et exceljs (inactif). [P] read-excel-file seulement si la recette montre des défauts de lecture. | Lecture seule : 2 à 3 cycles ; messages d'erreur cités par les essais |
| 8 | ODS : lecture et écriture | `spreadsheets/ods.ts`, `ods-write.ts` (319) | [4 fichiers] | — | — | — | **Garder**. [H] Pas de bibliothèque JS légère identifiée. | — |
| 9 | CSV : lecture et écriture | `core/imports/csv.ts`, `core/domain/csv.ts` (410) | `csv.test` 5 + 3 fichiers de bornes [11 fichiers] | `papaparse` ; `csv-parse` / `csv-stringify` | MIT, aucune dépendance ; MIT ; MIT | 5.7.0, 2026-08-24 ; 7.0.3 et 6.9.0, 2026-09-25 | **Garder** : réécriture à l'identique (`raw`), numéro de ligne physique, bornes (EC-58), anti-formule. Gain faible. | 2 à 3 cycles |
| 10 | Décodage des encodages | `core/imports/encoding.ts` (110) | [3 fichiers] | `iconv-lite` | MIT | 0.7.3, 2026-07-03 | **Garder**. [V] Le code utilise déjà `TextDecoder` (UTF-8, UTF-16). Seule la table Windows-1252 est faite à la main. | — |
| 11 | Écriture iCalendar (ICS) | `core/connectors/ics.ts` (358) | `connectors-ics-read` 5 [4 fichiers] | `ics` ; `ical-generator` ; `node-ical` ; `ical.js` | ISC (dépendances MIT) ; MIT, aucune dépendance ; Apache-2.0 ; **MPL-2.0** | 3.12.1, 2026-10-01 ; 11.1.2, 2026-09-28 ; 0.27.3, 2026-10-03 ; 2.2.1, 2025-08-08 | **Garder** : UID et SEQUENCE stables, lignes repliées, fait et essayé. ical.js : au propriétaire. | 1 à 2 cycles ; gain faible |
| 12 | CalDAV | `backend/modules/connectors/caldav.ts` (272) | `connectors-caldav` 13 | `tsdav` | MIT ; dépendances `xml-js` et `debug` MIT | 2.3.5, 2026-10-01 | **Garder** : redirections jamais suivies, PUT conditionnel, remise en état, transport borné unique (CH-36). [H] Une bibliothèque passe par son propre `fetch`. | 3 cycles ; essais de sécurité |
| 13 | WebDAV | `backend/modules/connectors/remote.ts` (199) | `connectors-webdav` 32 ; e2e `connectors-webdav.spec` | `webdav` | MIT ; 15 dépendances MIT, BSD ou ISC | 5.11.0, 2026-09-19 | **Garder**, même raison. | 3 cycles |
| 14 | Clients IMAP et SMTP | `backend/modules/connectors/mail-wire.ts` (622) | `connectors-mail` 26, sur serveur simulé (`tests/helpers/simulated/mail-server.ts`, 232 lignes) ; aucun serveur réel (`DELIVERY_PLAN.md`) | `imapflow` + `nodemailer` | imapflow : MIT, avec `@zone-eu/mailsplit` sous **« MIT OR EUPL-1.1+ »** (README lu) et `pino` (MIT) ; nodemailer : **MIT-0**, aucune dépendance (LICENSE lu : pas de clause d'attribution) | 2.2.5, 2026-10-04 ; 10.0.15, 2026-10-05 | **Reprendre** [P]. [V] Le code maison ne fait que `LOGIN` et `AUTH PLAIN`. [H] Ces bibliothèques gèrent OAuth2 (XOAUTH2), utile pour Microsoft 365 et Gmail. Garder `mail-service.ts` et la politique : clair seulement vers ce poste, refus d'injection, lecture seule. | 4 à 6 cycles. Risques : essais qui vérifient les commandes exactes (`EXAMINE`, `BODY.PEEK`) ; ajouter `MIT-0` ; exception de frontière du backend ; taille (1,6 Mio pour imapflow) |
| 15 | Lecture `.eml` (MIME) | `core/documents/mail.ts` (209) | `formats-pieces` 16 + 6 | `postal-mime` ; `mailparser` | MIT-0, aucune dépendance ; MIT (10 dépendances) | 4.0.4, 2026-10-03 ; 3.9.36, 2026-10-05 | **Garder** pour l'instant. [P] postal-mime si la recette sur de vrais messages montre des défauts (jeux de caractères). | 1 à 2 cycles |
| 16 | Lecture `.msg` et fichier composé OLE | `msg.ts`, `cfb.ts` (265) | cas `.msg` de `formats-pieces` | `@kenjiuno/msgreader` ; `cfb` | Apache-2.0 (dépendances BSD-2 et MIT) ; Apache-2.0 | 1.28.0, 2026-01-28 ; 1.2.2, 2022-04-06 | **Garder** : lecture seule, bornée, faite et essayée. | — |
| 17 | vCard | `core/imports/vcard.ts` (360) | 14 [1 fichier] | `vcf` | MIT | 2.1.2, 2023-12-14 (peu actif) | **Garder**. | — |
| 18 | MPX, MSPDI : lecture et écriture | `mpx.ts` (373) ; `mspdi.ts`, `mspdi-writer.ts` (404) | `formats-mspdi-writer` 5, `imports-formats-extra` 7 [4 à 6 fichiers] | MPXJ (Java ou .NET, pas sur npm : E404) | **LGPL-2.1** (LICENSE lu sur GitHub) | — | **Garder**. `.mpp` binaire avec MPXJ : au propriétaire (LGPL et machine Java à distribuer). | — |
| 19 | Écriture `.vsdx` du graphe des dépendances | `vsdx-writer.ts`, `vsdx.ts`, `export-vsdx.ts` (276) | `formats-vsdx-writer` 4 [14 fichiers citent « vsdx »] | `ts-visio` | MIT ; dépend de `jszip` (double licence) et `fast-xml-parser` | 1.16.27, 2026-03-06 | **Garder** : petit, fait et essayé. | — |
| 20 | Lecteur Markdown du guide (Aide) | `renderer/features/help/markdown.tsx` (95) | **Aucun essai fonctionnel** [V] | `react-markdown` ; `marked` ; `micromark` | MIT (11 dépendances MIT) ; MIT, aucune dépendance ; MIT | 10.1.0, 2025-03-07 ; 18.1.0, 2026-10-05 ; 4.0.3, 2026-09-26 | **Garder** : texte interne, aucun HTML interprété. [P] Ajouter un essai. react-markdown si le guide s'enrichit (rendu en éléments React, sans `innerHTML`). | 1 à 2 cycles |
| 21 | Planning (frise) | `views/TimelineView.tsx` (123) | 6 fichiers e2e citent « Planning » ; essais MC71 et MC72 de disposition | voir partie 2, ligne 5 | — | — | Voir partie 2. | — |
| 22 | Calendrier mensuel | `views/CalendarView.tsx` (121) | e2e (`tranche1`, `meetings`…) | voir partie 2, ligne 6 | — | — | Voir partie 2. | — |
| 23 | Kanban : glisser-déposer (HTML5 natif) | `views/KanbanView.tsx` (180) | e2e `tranche1` et `studio` (`dragTo`), `kanban-scroll` (souris) sur `.kanban-card` et `.kanban-col[data-state]` | `@atlaskit/pragmatic-drag-and-drop` ; `@dnd-kit/core` | Apache-2.0 (dépendances MIT) ; MIT (dépendance `tslib` 0BSD) | 4.0.0, 2026-09-24 ; 6.3.1, **2024-12-05** | **Garder**. [P] pragmatic-drag-and-drop si l'accessibilité au clavier est demandée. [H] Il repose aussi sur le glisser HTML5 natif. | 2 cycles ; 3 e2e de glisser |
| 24 | Dates civiles | `core/domain/dates.ts` (40) | [12 fichiers] | `date-fns` ; `dayjs` | MIT ; MIT | 4.4.0, 2026-05-29 ; 1.11.23, 2026-08-17 | **Garder** : 40 lignes (règle 1 de `DEPENDENCIES.md`). | — |
| 25 | Expressions de calcul | `core/domain/expressions.ts` (165) | `studio-expressions` 14 | `expr-eval` ; `jsep` ; `filtrex` | MIT, **3 failles dont 1 « critical »** (exécution de code) ; MIT ; MIT | 2.0.2, 2019-09-28 ; 1.4.0 ; 3.1.0 | **Garder** : déterminisme, aucun code arbitraire. **Écarter** expr-eval. | — |
| 26 | Petits utilitaires : versions, multipart de la transcription, serveur HTTP de synchronisation | `semver.ts` (22), `providers/transcription.ts` (122), `sync-server/server.ts` (292) | essais propres | `semver` | ISC | 7.8.5 | **Garder** : très petits, ou sécurité propre (jeton, bornes) sur `node:http`. | — |

Total du code maison concerné : environ 11 900 lignes [V, somme des `wc -l` des blocs 1 à 23].

## 3. Partie 2 — fonctions à venir

| # | Besoin à venir | Chantier ou décision | Bibliothèque candidate | Licence vérifiée (version, date) | Recommandation | Effort réel |
|---|---|---|---|---|---|---|
| 1 | Icônes du menu et des onglets | Q-22 (3) (R-50 Q7) ; `CHARTE.md` §6 ; audit, constat 1 (« aucune icône ») | `lucide-react` ; alternatives `@tabler/icons-react`, `@heroicons/react`, `@phosphor-icons/react` | lucide-react : **ISC**, plus une liste d'icônes dérivées de Feather sous **MIT** (LICENSE lu), aucune dépendance, React 16 à 19 (1.52.0, 2026-10-04) ; Tabler : MIT (3.49.0, 2026-10-05) ; Heroicons : MIT (2.2.0, 2024-11-18) ; Phosphor : MIT (2.1.10, 2025-05-22) | **Reprendre** lucide-react si le propriétaire dit oui [P]. Paquet de 34 Mio décompressé. [H] Seules les icônes importées entrent dans le regroupement. | 1 à 2 cycles : exception de frontière, `SHIPPED`, avis de licence ISC et MIT, `aria-hidden`. [H] Les noms accessibles cités par les e2e ne changent pas. |
| 2 | Brouillon partagé du compte rendu : fusion | R-48 Q-7 ; ADR-K11 §E.3 ; lot L4. [V] Aujourd'hui, une révision dépassée est refusée (`CONFLICT`, `meetings/service.ts:909-910`). | `node-diff3` ; `diff` ; `diff-match-patch` | MIT, aucune dépendance (3.2.1, 2026-06-03) ; BSD-3-Clause (9.0.0, 2026-04-13) ; Apache-2.0 (1.0.5, **2020-05-20**, inactif) | **Reprendre** node-diff3 [P] : fusion à trois points par section quand les modifications ne se chevauchent pas. Un vrai conflit reste tranché par un humain. [H] Compatible avec le rejeu des écritures. | 1 à 2 cycles dans L4, essais compris |
| 3 | Co-édition en temps réel | Non demandée (R-48 ne la demande pas) | `yjs` (+ `y-prosemirror`, `@hocuspocus/server`, `y-websocket`) ; `@automerge/automerge` | yjs : MIT, `lib0` MIT (13.6.33, 2026-09-23) ; les trois autres : MIT ; automerge : MIT (3.5.0 ; 46 Mio) | **À décider** si elle est voulue. Elle change le modèle de synchronisation (on passerait du rejeu d'écritures à des mises à jour CRDT). | 10 à 20 cycles [H], plus une étude de K |
| 4 | Éditeur de texte riche (notes, compte rendu) | Non demandé explicitement. [V] Aujourd'hui des `textarea` (`MinutesPanel.tsx`). | `lexical` + `@lexical/react` ; `@tiptap/core` ; `prosemirror-model` ; `quill` | Lexical : MIT (0.52.0, 2026-09-28) ; TipTap : cœur MIT (3.31.4), [H] extensions « Pro » et service cloud payants ; ProseMirror : MIT ; Quill : BSD-3 (2.0.3), **faille « low »** (XSS à l'export HTML) | **À décider** : le format des sections publiées, figées avec empreinte, changerait (migrations figées). Si oui, [P] Lexical, qui n'a pas d'offre payante. | 4 à 8 cycles [H] |
| 5 | Planning interactif (Gantt : dépendances, zoom, glisser) | U4 (« Travail » : Liste, Kanban, Planning, Calendrier) ; `DEPENDENCIES.md` (« Gantt avancé ») | `@svar-ui/react-gantt` ; `frappe-gantt` ; `dhtmlx-gantt` ; `gantt-task-react` | SVAR : **MIT** (license.txt lu), 17 dépendances MIT, React ≥ 18 (2.7.3, 2026-09-09) ; **édition PRO payante** (chemin critique, ressources, export). frappe-gantt : MIT (license.txt lu), aucune dépendance, hors React (1.2.2, 2026-02-25). dhtmlx-gantt : **MIT depuis la 10.x** (LICENSE.md lu : « Community Edition ») (10.0.3, 2026-09-03) ; PRO payante ; son export passe par un **service en ligne** de DHTMLX, à ne pas utiliser. gantt-task-react : MIT, mais React ^18 seulement, et inactif (2022). | **À décider** (besoin non tranché). Si oui, [P] SVAR React Gantt, en lecture d'abord. **À corriger** : la ligne dhtmlx-gantt de `DEPENDENCIES.md` (« GPL/commercial »). | 3 à 5 cycles. Risques : 6 fichiers e2e citent « Planning », plus les essais de disposition (MC71, MC72). |
| 6 | Calendrier semaine et jour, glisser | Non demandé ; U4 | `@fullcalendar/react` ; `react-big-calendar` | FullCalendar : MIT (7.1.0, 2026-09-05), avec `temporal-polyfill` en pair ; plugins premium « SEE LICENSE IN LICENSE.md » (`@fullcalendar/premium-common` 6.1.21). react-big-calendar : MIT, mais 16 dépendances (moment, lodash, luxon, globalize) (1.20.0) | **Garder** le calendrier mensuel tant qu'aucune vue semaine ou jour n'est demandée. Sinon, FullCalendar standard sans plugin premium [P]. | 2 à 4 cycles |
| 7 | Réordonner le menu et les tableaux de bord | R-51 (personnalisation) ; U3 | `@atlaskit/pragmatic-drag-and-drop` ; `@dnd-kit/sortable` | Apache-2.0 (4.0.0, 2026-09-24) ; MIT (10.0.0, 2024-12-04) | [P] Des boutons « Monter » et « Descendre » sans bibliothèque. Sinon pragmatic-drag-and-drop, plus actif et de même technique que le Kanban. | 1 à 2 cycles |
| 8 | Graphiques (portefeuille, tableaux de bord) | Non demandé. [V] Aucun graphique aujourd'hui (aucun `<svg>` dans l'interface). | `chart.js` + `react-chartjs-2` ; `recharts` ; `uplot` ; `echarts` | chart.js : MIT, 1 dépendance MIT (4.5.1, 2025-10-13) ; react-chartjs-2 : MIT ; recharts : MIT, 11 dépendances dont Redux Toolkit (3.10.1) ; uPlot : MIT (1.6.32) ; ECharts : Apache-2.0, `zrender` BSD-3 (6.1.0 ; 58 Mio) | Si demandé, [P] chart.js (petit, actif). | 2 à 3 cycles |
| 9 | Graphe des dépendances à l'écran | UC-21. [V] Aujourd'hui une liste et un export `.vsdx`. | `@xyflow/react` + `@dagrejs/dagre` ; `cytoscape` ; `elkjs` | xyflow : MIT (12.12.0) ; dagre : MIT (3.1.1) ; cytoscape : MIT (3.34.3) ; elkjs : **« EPL-2.0 OR GPL-3.0-or-later »** (0.12.0) | Si demandé, [P] xyflow avec dagre. elkjs : au propriétaire, et dagre suffit. | 3 à 4 cycles |
| 10 | PDF des vues, du compte rendu et des rapports | FMT-4. [V] Aujourd'hui seulement par LibreOffice déjà installé (`converter.ts`). | **`webContents.printToPDF` d'Electron** ; `pdfmake`, `jspdf`, `@react-pdf/renderer`, `pdf-lib` ; aperçu : `pdfjs-dist` | printToPDF : déjà distribué avec Electron (MIT) ; [V] présent dans `electron.d.ts:18535`, absent de `src/`. pdfmake : MIT (0.3.11) ; jspdf : MIT (4.2.1) ; @react-pdf/renderer : MIT (4.9.0) ; pdf-lib : MIT, mais **2021-11-06** (inactif) ; pdfjs-dist : Apache-2.0 (6.4.299 ; 33 Mio) | [P] **Reprendre printToPDF**, sans bibliothèque, pour les documents que l'application produit en HTML. DOCX → PDF reste au convertisseur. [H] Chromium affiche déjà les PDF, donc pdfjs-dist n'est pas utile. | 2 à 3 cycles |
| 11 | Transcription locale | UC-31, lot P4 ; **R-34 en attente** (`M-fournisseurs.md`) | `sherpa-onnx-node` (+ `sherpa-onnx-win-x64`) ; `onnxruntime-node` | sherpa-onnx : Apache-2.0 (1.13.8, 2026-09-10 ; binaires Windows 23 Mio) ; onnxruntime-node : MIT (1.30.0 ; 294 Mio décompressé ; dépendance `global-agent` BSD-3). [H] Il télécharge des binaires à l'installation. Licences des **modèles** non relues ici. | **Au propriétaire** (R-34, modèles distribués). Module natif à déclarer externe [H]. | 4 à 8 cycles [H] pour M |
| 12 | Composants accessibles (`ConfirmDialog`, onglets de U4, menus) | `CHARTE.md` §5 ; U2, U4 | `@radix-ui/react-dialog`, `@radix-ui/react-tabs` ; `react-aria-components` | Radix : MIT, dépendances MIT (1.1.23 et 1.1.21, 2026-07-24) ; React Aria : Apache-2.0 (1.21.1 ; 6 Mio) | [P] **Garder** les composants maison (peu nombreux). Radix si les essais d'accessibilité montrent des défauts (focus, Échap). | 1 à 2 cycles par composant |
| 13 | Recherche dans « Toutes les rubriques » ; longues listes | U3 ; mesure à 30 projets | `fuse.js` ; `minisearch` ; `@tanstack/react-virtual` | Apache-2.0 (7.5.0) ; MIT (7.2.0) ; MIT (3.14.13) | **Garder** : la liste est courte, et `foldText` du noyau suffit [H]. La virtualisation seulement si la mesure la justifie. | 1 cycle |
| 14 | DOCX et tableur | D-14 (aucune édition directe) ; déjà couverts en code maison | — | — | Rien à ajouter. | — |

## 4. Licences et choix à faire décider par le propriétaire

| Élément | Licence vérifiée | Pourquoi au propriétaire | Alternative permissive |
|---|---|---|---|
| `ical.js` 2.2.1 | MPL-2.0 | Copyleft faible (MPL) | `ical-generator` (MIT), `node-ical` (Apache-2.0), ou le code maison |
| `elkjs` 0.12.0 | EPL-2.0 OR GPL-3.0-or-later | Copyleft faible (EPL), ou GPL | `@dagrejs/dagre` (MIT) |
| MPXJ (`.mpp` binaire) | LGPL-2.1 (LICENSE lu) | LGPL, et une machine Java ou .NET à distribuer | [H] aucune ; garder « à faire » |
| `jszip` 3.10.2, `pizzip` 3.3.0, `docxtemplater` 3.71.0 | MIT ou GPL-3.0 (double ; LICENSE lu pour jszip et docxtemplater) | Double licence (règle 15) ; on choisirait MIT | `fflate` (MIT) |
| `@zone-eu/mailsplit` 5.4.20 (dépendance d'`imapflow`) | MIT ou EUPL-1.1+ (double ; `LICENSE.MIT` et `LICENSE.EUPL-1.2` présents) | Double licence ; on choisirait MIT | Garder le client IMAP maison |
| Éditions payantes à côté d'un cœur MIT : dhtmlx-gantt PRO, SVAR PRO, FullCalendar premium, modules docxtemplater, TipTap Pro [H] | Commerciales | Coût ; risque de charger par erreur un module payant | N'utiliser que le cœur MIT, et le vérifier par un essai |
| Modèles de transcription (R-34) | Selon le modèle (relevé par M) | Données distribuées | — |

À la coordination, pas au propriétaire : ajouter `MIT-0` (`nodemailer`, `postal-mime`) à `PERMISSIVE` si l'un est retenu. `PSF-2.0` (`argparse`, dépendance de `markdown-it`) n'y figure pas non plus.

## 5. Constats utiles à la coordination (non décidés)

- [V] `docs/DEPENDENCIES.md` décrit dhtmlx-gantt comme « GPL/commercial ». La version 10.0.3 sur npm est sous MIT (Community Edition). Ligne à mettre à jour.
- [V] Le lecteur Markdown de l'Aide n'a aucun essai fonctionnel. Seul le contrôle des frontières le cite.
- [V] Le client IMAP/SMTP maison n'a été essayé que sur un serveur simulé, avec `LOGIN` et `AUTH PLAIN`. C'est le meilleur candidat à une reprise : le gain en compatibilité réelle est le plus grand.
- [V] Electron fournit déjà `printToPDF`. Un PDF sans LibreOffice est possible pour le contenu produit par l'application.
- [P] Chaque adoption suit le même gabarit : exception nominative dans `check-boundaries.mjs`, ajout à `SHIPPED`, revue datée dans `DEPENDENCIES.md`, `npm run licenses` vert, avis de licence dans le paquet construit.

## Annexe — commandes exécutées et résultats exacts

Dossier de travail : `$SP/gen/inventaire/`. Scripts : `npmview.mjs` (relevé `npm view … --json` du paquet et de ses dépendances directes, version la plus haute qui satisfait la plage). Résultats bruts : `partie1.json`, `partie2.json`, `audit.json`. Les archives téléchargées ont été supprimées après lecture.

1. État du dépôt
   - `git rev-parse --abbrev-ref HEAD; git log -1 --oneline` → `claude/cool-curie-c6snmd`, `1172911 Livraisons MC73 consignées…`.
   - Plus tard, `git log -3 --oneline` → `7499558`, `633b714`, `1172911`. `git diff --stat 1172911 HEAD` → 5 fichiers de `docs/` seulement, 40 insertions.
   - `df -h /` → 3,2 Go libres au début, 2,7 Go à la fin.
2. Taille du code
   - `find src … | grep -v '\.test\.' | xargs wc -l` → **102 696** lignes au total.
   - Par bloc : ZIP 818 ; XML 408 ; DOCX 1 113 ; ODT 1 050 ; PPTX 452 ; RTF 854 ; paquet et contenu actif 857 ; XLSX 1 667 ; ODS 319 ; CSV 410 ; encodage 110 ; ICS 358 ; CalDAV 272 ; WebDAV 199 ; IMAP/SMTP 622 ; EML 209 ; MSG et CFB 265 ; vCard 360 ; MPX 373 ; MSPDI 404 ; VSDX 276 ; Markdown 95 ; Planning 123 ; Calendrier 121 ; Kanban 180 ; dates 40 ; semver 22 ; expressions 165 ; multipart 122 ; serveur HTTP 292.
3. Essais (cas `it(`/`test(` par fichier dédié)
   - `zip.test` 3 ; `backup.test` 10 ; `backup-interruptions.test` 6 ; `xlsx-sheet.test` 13 ; `csv.test` 5 ; `connectors-ics-read.test` 5 ; `connectors-caldav.test` 13 ; `connectors-webdav.test` 32 ; `connectors-mail.test` 26.
   - `formats-rtf` 12 (unitaire) + 4 (intégration) ; `formats-vsdx-writer` 4 ; `formats-mspdi-writer` 5 ; `formats-pieces` 16 (unitaire) + 6 (intégration) ; `imports-formats-extra` 7 ; `documents.test` 32 ; `formats-classeurs` 13 ; `formats-odf` 50 (unitaire) + 12 (intégration) ; `formats-presentations` 9 ; `studio-expressions` 14 ; e2e `kanban-scroll` 1.
   - `grep -rln "features/help|…" tests` → seulement `check-boundaries.test.ts` et `ui-plural-unique.test.ts`.
   - `grep -rn "dragTo|mouse.down" tests/e2e` → `studio.spec.ts:130,133`, `tranche1.spec.ts:66,181`, `kanban-scroll.spec.ts:68-76`.
4. Branches : boucle `git show <branche>:package.json` sur `git branch -r` → `23 × [@playwright/test, …, zod]` (14 paquets), `2 × absent`.
5. Code : `grep -n "AUTH (PLAIN|LOGIN|XOAUTH)" mail-wire.ts` → seulement `AUTH PLAIN` (lignes 7, 57, 478, 579, 618). `grep -n printToPDF node_modules/electron/electron.d.ts` → ligne 18535 `printToPDF(options: PrintToPDFOptions): Promise<Buffer>` ; `grep -rn printToPDF src` → rien.
6. `npm view <paquet> name license version time repository.url dependencies peerDependencies dist.unpackedSize deprecated --json`, pour 101 paquets (43 en partie 1, 58 en partie 2 ; `node npmview.mjs …`, 19 s pour la partie 1), plus 10 relevés ponctuels. Résultats repris dans les tableaux, par exemple :
   - `fflate | "MIT" | 0.8.3 | pub 2026-05-16 | 778 Kio | deps: aucune`
   - `jszip | "(MIT OR GPL-3.0-or-later)" | 3.10.2 | pub 2026-09-08`
   - `xlsx | "Apache-2.0" | 0.18.5 | pub 2022-03-24` (dépendances SheetJS Apache-2.0)
   - `exceljs | "MIT" | 4.4.0 | pub 2023-10-19 | 21314 Kio | … jszip=(MIT OR GPL-3.0-or-later)`
   - `ical.js | "MPL-2.0" | 2.2.1 | pub 2025-08-08`
   - `imapflow | "MIT" | 2.2.5 | pub 2026-10-04 | … @zone-eu/mailsplit=(MIT OR EUPL-1.1+) (5.4.20)`
   - `nodemailer | "MIT-0" | 10.0.15 | pub 2026-10-05 | deps: aucune`
   - `dhtmlx-gantt | "MIT" | 10.0.3 | pub 2026-09-03 | 6457 Kio`
   - `elkjs | "EPL-2.0 OR GPL-3.0-or-later" | 0.12.0`
   - `lucide-react | "ISC" | 1.52.0 | pub 2026-10-04 | 34736 Kio | deps: aucune`
   - `node-diff3 | "MIT" | 3.2.1 | pub 2026-06-03`
   - `sherpa-onnx-node | "Apache-2.0" | 1.13.8` ; `npm view sherpa-onnx-node optionalDependencies` → 6 paquets de plateforme ; `sherpa-onnx-win-x64` → Apache-2.0, 23 453 246 octets.
   - `onnxruntime-node | "MIT" | 1.30.0 | 294012 Kio | … global-agent=BSD-3-Clause`
   - `@fullcalendar/premium-common` → `SEE LICENSE IN LICENSE.md`, 6.1.21.
   - `@tiptap/y-tiptap` MIT 3.0.9 ; `y-protocols` MIT 1.0.7 ; `@hocuspocus/server` MIT 4.7.0 ; `y-websocket` MIT 3.1.0.
   - `ts-visio` → MIT, 1.16.27, dépendances `fast-xml-parser`, `jszip`.
   - `npm view mpxj` → `E404 Not Found`.
   - Pairs React : lucide-react, recharts, react-chartjs-2, @radix-ui, @tanstack/react-virtual et @fullcalendar/react acceptent React 19 ; `@svar-ui/react-gantt` → `react >=18` ; `gantt-task-react` → `react ^18.0.0` seulement.
7. Lecture des LICENSE (`npm pack <paquet>@<version> --pack-destination tmp`, puis `tar -xzOf`, puis suppression)
   - dhtmlx-gantt 10.0.3 : `LICENSE.md` = « The MIT License (MIT) Copyright (c) 2026 XB Software ». Le README dit « Community Edition … under the MIT License ». PRO = « auto-scheduling, critical path, resource management ». Export « via the DHTMLX online export service ».
   - @svar-ui/react-gantt 2.7.3 : `license.txt` = « MIT License Copyright (c) 2025 XB Software Sp. z o.o ». Le README a une section « PRO Edition » (calendriers de travail, chemin critique, lignes de base, ressources, export).
   - frappe-gantt 1.2.2 : `license.txt` = MIT, Frappe Technologies.
   - lucide-react 1.52.0 : `LICENSE` = ISC, plus « icons derived from the Feather project … The MIT License ».
   - nodemailer 10.0.15 : `LICENSE` = texte MIT sans la clause « The above copyright notice … shall be included » (forme MIT-0).
   - @zone-eu/mailsplit 5.4.20 : `LICENSE.MIT` et `LICENSE.EUPL-1.2` ; README : « Dual licensed under MIT or EUPLv1.1+ ».
   - jszip 3.10.2 : en-tête « Dual licenced under the MIT license or GPLv3 ».
   - docxtemplater 3.71.0 : « docxtemplater is dual licensed. You may use it under the MIT license *or* the GPLv3 ». README : « Functionality can be added with the following paid modules ».
   - fflate 0.8.3 : `grep -c -i zip64 lib/index.cjs` → 2 (« read zip64 header sizes »). yazl : `forceZip64Format` ; yauzl : « reads the ZIP64 Extended Information Extra Field ».
   - MPXJ : `curl https://raw.githubusercontent.com/joniles/mpxj/master/LICENSE` → « GNU LESSER GENERAL PUBLIC LICENSE Version 2.1 ».
8. Failles connues : `curl -X POST https://registry.npmjs.org/-/npm/v1/security/advisories/bulk` (48 paquets à leur version actuelle) → HTTP 200, 3 paquets touchés :
   - `xlsx | high | <0.19.3 | Prototype Pollution in sheetJS | GHSA-4r6h-8v6p-xvw6`
   - `xlsx | high | <0.20.2 | SheetJS Regular Expression Denial of Service (ReDoS) | GHSA-5pgg-2g8v-p4x9`
   - `expr-eval | high | <=2.0.2 | … does not restrict functions passed to the evaluate function | GHSA-jc85-fpwf-qm7x`
   - `expr-eval | high | <=2.0.2 | … Prototype Pollution | GHSA-8gw3-rxh4-v6jx`
   - `expr-eval | critical | <=2.0.2 | … Code Execution | GHSA-q9v2-7m5w-4693`
   - `quill | low | =2.0.3 | Quill is vulnerable to XSS via HTML export feature | GHSA-v3m3-f69x-jf25`
   - Aucun avis pour les 45 autres, dont fflate, yauzl, yazl, imapflow, nodemailer, dhtmlx-gantt, SVAR, lucide-react, node-diff3, yjs, lexical, chart.js et pdfjs-dist.
   - `gh api /advisories?…` → HTTP 403 (« sessions are bound to their configured repositories ») : non utilisé.
9. `node -e "new TextDecoder('windows-1252')…"` sous Node v22.22.2 → `windows-1252 OK €é`.

## Limites

- Licences : champ npm, plus le fichier LICENSE pour les cas ambigus. Pour les dépendances, seules les **directes** ont été vérifiées, à la plus haute version admise par la plage. Les dépendances transitives profondes ne l'ont pas été. `npm run licenses` les vérifierait après une installation, qui n'a pas été faite (consigne).
- Failles : source unique, le registre npm, à la date du 2026-10-05. Aucun audit du code des bibliothèques.
- Aucune installation et aucun essai d'intégration. La compatibilité réelle avec Electron 44, React 19, esbuild et Vite n'a pas été vérifiée, au-delà des pairs déclarés [H].
- Tailles : `dist.unpackedSize` est la taille du paquet npm, pas la taille ajoutée au produit. Le regroupement et l'élagage la réduisent [H].
- Efforts : estimations [H] en cycles, sans relecture par les chantiers concernés.
- Il reste des hypothèses : comportement exact d'`imapflow` (EXAMINE, BODY.PEEK, OAuth2), politique de redirection de `webdav` et `tsdav`, affichage des PDF par Chromium, absence de bibliothèque JS de modèles ODT ou RTF. Le retrait de l'authentification simple chez Microsoft 365 est aussi une hypothèse, non vérifiée ici.
- Les références distantes n'ont pas été mises à jour (aucun `fetch`).
- Rien ici n'est une décision : les recommandations vont à la coordination et au propriétaire.
