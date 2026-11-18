# PLAN-PDF — Imprimer et exporter le planning du projet en PDF

- **Branche** : `claude/plan-pdf`
- **UC** : UC-16
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : niveau 2, Sonnet 5.5, effort moyen
- **Mission** : Exporter et imprimer en PDF la **frise du projet** (vue Planning) telle qu'affichée (échelle, regroupement, filtre), sur le modèle de l'export du tableau Kanban (`documents.exportBoardPdf`, `KanbanPrintDialog.tsx`) : méthode nouvelle `documents.exportTimelinePdf` (ce chantier est le seul à modifier `src/core/contracts/api/documents.ts` pendant D-253), format A4 ou A3 paysage, pages numérotées, titre du projet et date, mêmes refus de destination que les autres exports.

## Résultats attendus

Bouton « Exporter en PDF… » de la vue Planning ; PDF réel écrit à l'emplacement choisi (e2e) ; guide ch. 4.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/views/TimelineView.tsx`
- `src/renderer/features/projects/views/TimelinePrintDialog.tsx`
- `src/renderer/features/projects/views/timeline-print-messages.ts`
- `src/backend/modules/documents/timeline-pdf*.ts`
- `src/core/documents/timeline-print*.ts`
- `src/core/contracts/api/documents.ts`
- `tests/unit/plan-pdf-*.test.ts`
- `tests/integration/plan-pdf-*.test.ts`
- `tests/e2e/plan-pdf-*.spec.ts`
- `docs/chantiers/PLAN-PDF-PLANNING.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrée de la méthode nouvelle seulement)
- src/backend/modules/documents/index.ts (inscription du gestionnaire seulement)
- docs/guide/04-projets-vues.md (paragraphe de l’export)

## Règles de la session (communes aux chantiers de D-253)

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

## Précisions du moment A pour PLAN-PDF

- **Deux boutons PDF cohabitent sur la vue Planning** : l'existant « Exporter la vue » (un tableau, `UC23.export-pdf`) et le
  nouveau « Exporter la frise en PDF… » (la frise telle qu'affichée). Dis-le à l'écran par leurs libellés.
- Réutilise `print-html.ts`, `prepareExportTarget` et l'impression intégrée (`ctx.print`) comme l'export du tableau Kanban.
- **A4 paysage seulement** : le port d'impression n'accepte que l'A4 (`print-gate.ts`) ; l'A3 va en demande.
- « Inscription du gestionnaire » dans `src/backend/modules/documents/index.ts` comprend la liste `uncapturedMethods`.
- La branche non intégrée de la session SD (`9dcfad41`, en pause) touche aussi `documents.ts` : elle repartira après toi.

## Précisions communes du moment A (revue indépendante du 2026-11-18)

- **Inventaires des écritures** (`tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`) :
  toute méthode nouvelle doit y être classée. Tu peux ajouter **les seules entrées de tes méthodes nouvelles** dans
  `src/backend/modules/sync/recovery-fields.ts` (passage borné, annoncé au journal) ; rien d'autre dans `sync/**`.
- **Catalogue des droits** `src/core/access/catalog.ts` : tes entrées dans un bloc commenté à ton nom de chantier, aucune
  ligne existante modifiée, **aucun groupe nouveau** dans `ACCESS_GROUPS` (la grille des droits est en pause).
- **Contrats** : par dérogation au § 7 de `docs/CONTRACTS.md` (D-253), seul le chantier à qui un contrat est attribué le
  modifie ; il écrit dans sa fiche le texte de sa ligne de journal, que l'orchestrateur verse au § 8 à l'intégration.
- `docs/formats/MATRICE.md` est **généré** : ne le modifie pas ; l'orchestrateur le régénère à l'intégration.
- **Feuilles de style** : aucune couleur codée en dur nouvelle ; seulement les variables de `src/renderer/styles.css`
  (le thème sombre, UI-SOMBRE, est intégré en dernier).
- Réutilise l'existant avant d'écrire : cherche la fonction voisine (aide unique, CH-12) et dis dans ton rapport ce que tu as repris.

## Demandes au coordinateur

1. **A3 paysage** : non fait. Le port d'impression n'accepte que l'A4 (`src/backend/app/print-gate.ts`, `src/main/print-host.ts`, hors de mes fichiers). Si le propriétaire veut l'A3, il faut une option de page dans le port ; la méthode `documents.exportTimelinePdf` prendrait alors un paramètre `pageSize` (modification de contrat de ma fiche, à faire après la demande).
2. **Aide commune `checkFileName`** : `src/backend/modules/documents/export-board.ts` (fichier de T9c, non attribué ici) contient la règle « nom de fichier utilisable » (« : », noms réservés de Windows, programmes) sans l'exporter ; je l'ai **recopiée** dans `timeline-pdf.ts` faute de pouvoir l'exporter. À l'intégration : exporter l'aide (ou la déplacer dans `util/export-target.ts`) et faire utiliser la même par les deux fichiers.
3. **Numéros de page** : `print-html.ts` (fichier d'un autre) n'offre pas de pied de page ; `withRunningHeads` (mon fichier) ajoute des boîtes de marge CSS `@page` au HTML. Si `print-html.ts` reçoit un jour cette fonction, ma fonction deviendra inutile (à fusionner).

## Questions au propriétaire

1. La frise imprimée est un **tableau** (une ligne par élément, colonnes jour/semaine/mois avec des barres « █ ») et non un dessin vectoriel de la frise de l'écran : `print-html.ts` ne sait imprimer que des tableaux de texte. Est-ce suffisant, ou faut-il un vrai dessin (couleurs par état, retard, jours non travaillés) ? Un dessin exigerait de faire évoluer `print-html.ts` (autre chantier).
2. Une frise de plus de 400 unités (jours, semaines ou mois) est refusée avec une phrase qui propose une échelle plus large. Le seuil (400) est un repère de départ.

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 : session PLAN-PDF (UC-16). Branche `claude/plan-pdf` (partie de `claude/scr-integration`). Pas d'identifiant de modèle dans le dépôt.

### Résultat (à vérifier par l'orchestrateur sur le produit assemblé ; je n'écris pas « terminé »)

**UC couverts** : UC-16 (export PDF de la frise du Planning). **Décision confirmée** (fiche) : méthode nouvelle `documents.exportTimelinePdf`, A4 paysage. **Choix de ma part, réversibles** : frise = tableau à barres « █ » ; fenêtres de 21 jours/semaines ou 18 mois par page ; borne 400 unités ; 100 groupes, 500 identifiants par groupe, 2 000 en tout.

**Réutilisé** : `printHtml` / `printedBy` / `PrintDocument` (print-html.ts), `prepareExportTarget` / `writeExportFile`, `ctx.print.htmlToPdf`, `planningSpan` (règle du Planning : les dates viennent du serveur), `longDate` / `printColumnLabel` de `board-print.ts`, `groupCards` (les groupes sont ceux que l'écran a déjà calculés), le schéma des refus de destination d'`export-board.ts` (recopié : voir demande 2), la fenêtre `Modal` et le schéma de `KanbanPrintDialog`.

**Fichiers créés** : `src/core/documents/timeline-print.ts` (règle pure + `withRunningHeads`), `src/backend/modules/documents/timeline-pdf.ts`, `src/renderer/features/projects/views/TimelinePrintDialog.tsx`, `src/renderer/features/projects/views/timeline-print-messages.ts` (textes, `printBlock`), `tests/unit/plan-pdf-timeline-print.test.ts`, `tests/unit/plan-pdf-textes.test.ts`, `tests/integration/plan-pdf-api.test.ts`, `tests/e2e/plan-pdf-frise.spec.ts`.
**Fichiers modifiés (attribués)** : `src/core/contracts/api/documents.ts` (schéma et type de résultat de `documents.exportTimelinePdf`), `src/renderer/features/projects/views/TimelineView.tsx` (bouton « Exporter la frise en PDF… » dans le coin vide, collant, de l'en-tête de la frise : à l'écran, une ligne de plus faisait sortir la première ligne de la frise de la fenêtre de 813 px et cassait `t8-planning-echelle-couloirs` ; le bouton « Exporter… » de la vue reste inchangé).
**Ajouts aux fichiers partagés (lignes nouvelles seulement)** : `src/core/access/catalog.ts` (+2 lignes : commentaire PLAN-PDF et entrée `documents.exportTimelinePdf`, lecture du projet, sans groupe nouveau) ; `src/backend/modules/documents/index.ts` (+3 lignes : import, gestionnaire, entrée de `uncapturedMethods`) ; `docs/guide/04-projets-vues.md` (paragraphe « Exporter la frise en PDF » après l'image du Planning). **Pas touché** : `sync/recovery-fields.ts` (méthode en lecture seule, non captée : les deux inventaires passent sans entrée), `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, registre, `MATRICE.md`.

**Texte de la ligne de journal du contrat (§ 8 de `docs/CONTRACTS.md`, à verser par l'orchestrateur)** : « 2026-11-18 · PLAN-PDF · `documents.exportTimelinePdf` (nouveau, lecture seule, non captée) : `{ projectId, viewKey, scale: day|week|month, groupBy: none|assignee|label|column, groups: [{ label|null, itemIds[] }], unplannedIds[], targetPath, overwrite? }` → `{ path, items, unplanned, tables, sha256, replaced }` ; bornes 100 groupes / 500 identifiants par groupe / 2 000 en tout ; frise de plus de 400 unités refusée ; A4 paysage. Aucune méthode existante modifiée. »

**Commandes exécutées et résultats**
- `node scripts/controle/check-overlaps.mjs --statique --chantier PLAN-PDF` : avant (aucun chevauchement) et à la fin (aucun chevauchement).
- Essais rouges d'abord (sources retirées : module absent) : `plan-pdf-timeline-print` et `plan-pdf-api` en échec « Cannot find module … » ; puis verts.
- `npx vitest run tests/unit/plan-pdf-timeline-print.test.ts` : 12 réussis ; `tests/unit/plan-pdf-textes.test.ts` : 4 réussis ; `tests/integration/plan-pdf-api.test.ts` : 17 réussis ; 0 échoué, 0 ignoré.
- Essais voisins : `recovery-fields-inventory` 14 réussis, `f3b-garde-inventaire` 22 réussis ; `access-exports-l18`, `access`, `t9-impression-api`, `t9-impression-forge`, `documents-export-pdf-print`, `guide-limites-uc08` et 7 essais unitaires (`access`, `extensions-code`, `t11-balayage`, `documents`, `acces-lecture-seule-regle`, `t10-sans-methode-ecriture`, `collab-doc-contrats`) : tous réussis.
- Mutations : 4 tuées sur 5 — (1) retrait de `counter(page)` : tué ; (2) semaine décalée d'un jour : tué ; (3) retrait du refus d'un élément daté envoyé comme non planifié : tué ; (5) retrait du croisement avec ce que le compte lit : tué (3 échecs). **Survivante** : (4) retrait du second `checkFileName(target.path)` — redondant avec le premier (même nom, extension ajoutée), copie de la défense en profondeur d'`export-board.ts` ; laissée.
- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : conformes. (Une première version de `plan-pdf-textes` importait le `.tsx` du renderer et faisait échouer le typecheck du noyau : `printBlock` déplacé dans `timeline-print-messages.ts`.)
- e2e après `node scripts/build.mjs` : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/plan-pdf-frise.spec.ts` : 1 réussi. PDF réel relu par pdfjs : A4 paysage (842 pt de large), titre du projet, échelle, dates, « Non planifiés », « Page 1 / N », filtre actif (éléments masqués absents), remplacement d'un fichier existant confirmé, aucun événement ajouté au projet. Régression vérifiée sur voisins : `t8-planning-echelle-couloirs` (4 réussis, après déplacement du bouton), `cal-planning-comptes` 1, `t8-comptes-limites` 2, `sm09-frise-etapes` 12 réussis. L'ensemble de la suite n'a pas été relancé.

**Limites** : frise en tableau, pas de dessin (voir question 1) ; pas de couleur par état, de retard ni de jours non travaillés ; A4 seulement ; les éléments hors de la frise dessinée (dates très éloignées) ne sont pas imprimés (la fenêtre le dit) ; les fenêtres de temps sans élément sont sautées (le titre « Du … au … » de la page suivante le montre) ; le regroupement n'est prouvé que par l'intégration (pas en e2e à l'écran) ; rien essayé sous Windows ; non vérifié : rendu visuel des barres dans un lecteur PDF (seul le texte est relu). Le bouton est dans le coin de l'en-tête de la frise (collant), pas dans la barre de réglages.
**Décisions ouvertes** : questions 1 et 2 ci-dessus ; demandes 1 à 3.
