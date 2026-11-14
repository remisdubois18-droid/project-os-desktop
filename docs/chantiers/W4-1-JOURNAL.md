# W4-1-JOURNAL — Journal lisible et cherchable

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w4-1-journal`.

Points pris : voir `docs/DECISIONS.md` D-222 et `docs/chantiers/revue-2026-11-13-g47-vague3.md` (colonne « Lot »).

## Fichiers attribués

`src/backend/modules/backup/audit.ts`, `src/renderer/features/history/**`, `tests/integration/audit*.test.ts`, `tests/integration/journal-*.test.ts`, `tests/integration/sec2c-journal*.test.ts`, `tests/integration/w3-3-journal-sujets.test.ts`, `tests/integration/w3-4-journal-sans-cle-technique.test.ts`, `tests/*/w4-1-*` ; et le seul bloc « Demande 2 » de `tests/e2e/w3-1-parcours-sans-ia.spec.ts`.

## Points pris (étape 0)

`journal-1`, `journal-2`, `journal-3` (revue g47), Demande 2 de W3-1 (détail du Journal libellé par la méthode), limite D-219 (genres du CSV et du filtre). Aucun constat écarté : tous ont rougi.

## Journal

- **journal-1** (filtre « Texte » et CSV filtré) : essai rouge `tests/integration/w4-1-journal-recherche.test.ts` (6 rouges sur 7 ; le 7ᵉ, « ce qui était trouvé l’est encore », vert avant et après). Cause : `whereClause` ne lit que les colonnes brutes. Correctif (`audit.ts`, `whereClause`) : la condition de colonnes d’origine est conservée telle quelle et **complétée** (OU) par le sujet affiché : genre de lien lu en français (« dépendance », « lien » dont les genres inconnus), références des deux extrémités d’un lien, référence et titre d’un document, nom d’une méthode (installée ou archivée). Objection du réfutateur : exacte (limite antérieure à la vague 3, aucun lot ne la revendiquait) ; elle ne dispense pas du correctif, car l’écran affiche ces mots. Mutation : correctif retiré, 6 rouges. Essais voisins verts : `audit`, `sec2c-journal`, `w3-3-journal-sujets`, `w3-4-journal-sans-cle-technique`. Le chemin non administrateur (`renderedText`) n’est pas modifié.
- **journal-2** (brouillon archivé « une méthode ») : même essai (« brouillon archivé ») rouge d’abord. Correctif : `AuditService.methodName` lit `method_versions`, puis la dernière ligne de `method_draft_archive` ; sans nom, « une méthode (version X) » (jamais de clé). La recherche par nom couvre aussi l’archive. Mutation : sujet constant, rouge.
- **journal-3** : `w3-4-journal-sans-cle-technique.test.ts` exige maintenant `Méthode de test documentaire (version 1.0.0)` (attente exacte), refuse « une méthode », et un cas « brouillon archivé » (nom exact, deux événements). Mutation gardée : `subject = 'une méthode'` → 2 rouges.
- **Demande 2 de W3-1** : `src/renderer/features/history/journal-labels.ts` (neuf) + `JournalPage.tsx` : champs et valeurs du détail libellés avec la méthode du projet de l’événement (`findState`, `findWorkflow`, `findType` et `displayValue` du noyau, mêmes fonctions que `history-text.ts`, sans le modifier ni le copier) : Statut (Actif/Clôturé/Archivé), Étape (étapes de la méthode), État (workflow du type), champs de l’objet et leur date lisible, points de l’ordre du jour, notes générales, fin prévue d’une étape, rôles de projet. Sans méthode connue (projet retiré) : libellés génériques, jamais une clé. Le bloc « Données de l’événement » et les identifiants du bas du détail sont inchangés (W3-4-D3, hors lot). Essais : `tests/unit-web/w4-1-journal-detail-libelles.test.ts` (6 ; mutation « statut et état bruts » : 3 rouges) ; le `test.fixme` « Demande 2 » de `w3-1-parcours-sans-ia.spec.ts` devient `test` (seul bloc touché) et passe (e2e, 1,9 s) ; il avait été constaté rouge par W3-1.
- **Point 5** (genres du CSV et du filtre) : essai rouge `tests/integration/w4-1-journal-genres.test.ts` (« import » écrit tel quel dans la colonne Genre). Correctif : la table `ENTITY_KIND_LABELS` d’`audit.ts` devient l’union de l’ancienne table du serveur et de celle de l’écran (+ jours de travail de l’équipe et d’une personne) ; `KIND_LABELS` de `JournalPage.tsx` reste littérale (des essais d’autres lots, `d2a-etiquettes-api`, `d2b-*`, `f1a-sans-migration`, lisent ces deux sources : non touchés) et reçoit les deux mêmes entrées ; `w4-1-journal-genres-ecran.test.ts` garde les deux tables égales (mutation : entrée retirée de l’écran, rouge). L’essai balaie `src/` : tout genre écrit (`entityKind: '…'`, constantes `*_ENTITY`, `*_EVENT_KIND`) doit avoir un libellé différent de sa clé ; le CSV et les facettes sont lus sur tous les genres de la table. Mutation : entrée « import » retirée → rouge. Réaligné sur le texte exact : `journal-csv-libelles.test.ts` (genres « Partage de transcription », « Demande de partage », « Autorisation de partage » ; plus de clé).

## Demandes

- À ORCH (aucune urgente) : `tests/e2e/w3-1-parcours-sans-ia.spec.ts` lignes 312 et 319 tolèrent encore `produced_by|status|closed|archived|a_faire|terminee|a_instruire|currentPhase|date_decision` ; ces tolérances sont périmées depuis ce lot (journal-4, W4-7) : le détail du Journal ne les écrit plus, elles peuvent être retirées par le lot qui durcit ce fichier.
- Hors lot : `INTERDITS` de `helpers/w3-1-ecran.ts` ne repère pas « Identifiant de l’élément : … » (W3-4-D3, propriétaire).

## Restitution

UC touché : UC-37 (Journal). Fichiers : `src/backend/modules/backup/audit.ts`, `src/renderer/features/history/JournalPage.tsx`, `src/renderer/features/history/journal-labels.ts` (neuf) ; essais `tests/integration/w4-1-journal-recherche.test.ts`, `w4-1-journal-genres.test.ts`, `w4-1-journal-genres-ecran.test.ts`, `w3-4-journal-sans-cle-technique.test.ts`, `journal-csv-libelles.test.ts`, `tests/unit-web/w4-1-journal-detail-libelles.test.ts`, bloc « Demande 2 » de l’e2e W3-1. Aucun contrat modifié, aucune migration.
Limites : rien n’a été vu par une personne ni sous Windows ; le détail d’un événement d’un module (fournisseur, point de synchronisation…) dont le champ n’a pas de libellé connu dit « Autre information » ; la valeur d’un compte associé à un rôle dit « un compte » (le nom n’est pas lisible sans droit d’administration) ; mutation de l’essai e2e non rejouée (mutation faite sur l’essai unitaire).

### Vérifications finales (conteneur Linux, arbre au dernier commit du lot)

- `npm run typecheck` : 0 erreur.
- `npx vitest run` complet : 1 499 fichiers passés, 6 en échec, 3 ignorés ; 15 668 essais passés, 19 en échec, 147 ignorés. Les 19 échecs sont tous des échecs connus faute d’outils dans le conteneur : `documents-one` (4), `formats-pieces` (intégration 1, unitaire 1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Un premier passage complet avait aussi rougi `d2a-etiquettes-api` : cet essai (d’un autre lot) lit le source d’`audit.ts` (`label: 'Étiquette'`) ; j’avais déplacé la table des genres dans un module neuf, ce qui l’a fait rougir ; la table est revenue dans `audit.ts` (mêmes essais voisins `d2a`, `d2b-*`, `f1a-sans-migration` verts). Aucun essai d’un autre lot n’a été modifié.
- `node scripts/build.mjs` : réussi. `node scripts/run-e2e.mjs` : le passage complet a été interrompu par ma propre limite de temps à l’essai 617 (`w3-5-equipe-deux-postes`) : 605 essais passés, 11 ignorés, 1 échec (`documents-one`, faute d’outils, connu) ; le reste (fin de `w3-5-equipe-deux-postes`, `w3-6-*`, `workflow-models`, `workspace-lock`) relancé à part : 20 passés, 1 ignoré, 0 échec. « Demande 2 » de W3-1 : passé. `npm run lint:overlaps` : aucun chevauchement.
- Non vu par une personne ni sous Windows.
