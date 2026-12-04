# FINITIONS-D280 — Finitions des chantiers de la boîte à outils, de l'écran et des nettoyages, avant les droits et la synchronisation

- Chantier inscrit le 2026-12-04 par la coordination, sur la **priorité du propriétaire D-280** (« Finalise ces points la en premier » :
  boîte à outils du chef de projet, écran et confort, petits nettoyages, avant « droits et équipe » et la synchronisation). Relevé
  de l'état de 35 chantiers (quatre lectures en parallèle, niveau 2) : tous les chantiers de ces points sont livrés et publiés sur
  la branche officielle ; il reste des **finitions**, réparties ici en quatre tranches qui ne touchent pas les mêmes fichiers.
  Consigne relue au moment A ; passages CH-300 à CH-303. *(Orchestrateur, moment A, D-280.)*
- **Hors de ce chantier** (zones en pause par D-280, portés à leur titulaire) : masquage de `parentId` en équipe (BAO-2 demande 2,
  fuite possible → EQUIPE-DROITS, S3a) ; message « poste ancien » de `items.setParent` et des `links.*` (BAO-2 demande 3,
  GANTT-LIENS demande 4 → SD) ; déplacements croisés sans conflit (BAO-2 demande 13 → SD) ; lecteur de recherche des `.posschema`
  (SCHEMAS DS-4 → SD) ; `equivalentTo` des écritures de schémas (SCHEMAS DS-1 → catalogue, EQUIPE-DROITS) ; motif des visas au
  dossier de récupération (BAO-21 D9 → SD) ; adresses en clair dans le résumé d'un envoi au Journal (BAO-9 D7 → CF, décision) ;
  recette Windows (consentement du propriétaire requis, payante). *(Orchestrateur, moment A, D-280.)*
- **Règles communes aux quatre tranches** : branche propre, partie de `claude/orch-sauvegarde` (tête du lancement) ; contrôle des
  chevauchements au début et à la fin (`node scripts/controle/check-overlaps.mjs --statique --chantier FINITIONS-D280`) ; relever
  sur la tête chaque fichier et chaque ligne cités par les fiches d'origine et écrire au journal ce qui a bougé ; un vitest à la
  fois ; e2e seulement par `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` ;
  `npm run typecheck`, `npm run lint:boundaries` ; aucune exécution GitHub, rien sous `.github/`, aucun contrat, aucun fichier de
  `src/core/access/**` ni `src/backend/modules/access/**` ni `src/backend/modules/sync/**` ; jamais une seconde implémentation
  d'une aide commune (CH-12) ; un choix qui se voit à l'écran et que la fiche d'origine ne tranche pas : proposition au journal,
  au plus prudent, jamais une décision métier ; annonce P-6 au journal pour chaque fichier d'un autre chantier touché. Journal sous
  le titre de la tranche seulement. Rapport : UC, fichiers, commandes et sorties réelles, mutations, limites, demandes.
  *(Orchestrateur, moment A, D-280.)*

## Fichiers attribués

- **F1** : `src/renderer/features/finance/EarnedValueSection.tsx`, `src/renderer/features/finance/BudgetTab.tsx` (si la section
  l'exige), `src/renderer/features/analyses/pareto-chart.ts`, `src/renderer/features/analyses/ParetoContent.tsx` (si nécessaire),
  essais `tests/unit-web/bao24-*`, `tests/unit-web/bao22-*`, `tests/e2e/bao24-valeur-acquise.spec.ts`, `tests/e2e/bao22-*` (attentes
  du graphique seulement), `docs/guide/06-risques-budget.md` (paragraphes « Valeur acquise », « Pareto », « Raccord au budget »),
  `docs/guide/07-portefeuille.md` (l. ~42 et ~66), `docs/guide/03-methodes-studio.md` (l. ~171).
- **F2** : `src/renderer/features/projects/gantt/**`, `src/core/domain/successor-shift.ts` (export et aide commune seulement),
  `src/renderer/features/changes/report.ts` (s'il recopie le décalage), essais `tests/unit-web/gantt-*`, `tests/unit/*successor*`,
  `tests/e2e/gantt-*` (nouveaux ou attentes), le guide du planning (paragraphe du Gantt).
- **F3** : `src/renderer/features/projects/views/card-copy-run.ts` (BAO-18-D4), le service de la recherche globale et le filtre
  du tableau (EDITEUR-D4, fichiers dits au journal), `src/core/documents/portfolio-print.ts` et l'export Excel du portefeuille
  (BAO-7-D16), la page des envois de la page Connecteurs et ses colonnes (BAO-9-D11), `src/renderer/features/connectors/microsoft/shared.ts`
  et `src/core/connectors/send-choice.ts` (BAO-9-D2), `tests/integration/acces-fuites-balayage-complet.test.ts` (BAO-17 DEM 1 et 3),
  la règle des noms de fichiers et l'essai témoin de `bao-16-nettoyage-d` (BAO-16-D13), leurs essais nouveaux.
- **F4** : `src/renderer/features/projects/BaselinesTab.tsx` (BAO-15-D1), `src/core/portfolio/workload.ts` (BAO-26, copie de
  `isOverload`), `src/renderer/features/diagrams/ExportActions.tsx` et le fichier de `COLOR_LABELS` (TB-D19, TB-D20),
  `src/core/surveys/minutes-text.ts` (SONDAGES-REUNIONS m1), l'aide « ce que l'exemple ajouterait » (BAO-12-D1), leurs essais.
- Toutes : `docs/chantiers/FINITIONS-D280.md`, sous le journal de la tranche seulement.

## Attendu

### F1 — Graphiques : courbe en S de la valeur acquise et Pareto en courbe *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran et graphiques, sans droit ni synchronisation. Branche
  `claude/finitions-f1-graphiques`. **UC** : UC-16, UC-19 (aucun UC clos). Passage **CH-300**.
- **Point 1, BAO-24 étape 3** (fiche `docs/chantiers/BAO-24-*.md` l. ~56 et ~219) : dans la section « Valeur acquise » de l'onglet
  Budget, la **courbe en S** (valeur prévue, valeur acquise, coût réel, cumulés par période) **remplace** le graphique en barres
  cumulées ; le tableau par période reste. Forme `shape: 'line'` du modèle commun de graphique (BAO-19 étape 3, déjà intégrée) :
  **ne pas toucher** `src/renderer/components/chart/**` (CH-151) ; s'il manque quelque chose au modèle, s'arrêter et le demander.
  Mêmes données, mêmes tons, mêmes mots que la section ; impression et export inchangés sauf si la fiche BAO-24 le demande.
  Preuve : `unit-web` (rouge d'abord) et l'e2e `bao24-valeur-acquise.spec.ts` (copie d'écran `bao24-02` refaite, demande
  2a-R3-D1), mode sombre compris.
- **Point 2, BAO-22-D6** (fiche BAO-22 l. ~432-435) : dans `pareto-chart.ts` seulement, la **part cumulée en courbe** et les
  **nombres en barres** avec l'unité « quantité » ; repère à 80 % gardé ; tableau inchangé. Preuve : `unit-web` et l'e2e de
  l'onglet Analyses s'il montre le graphique.
- **Guide** : les deux paragraphes du guide 06 disent la courbe ; aucune phrase « à venir ». **Recalages de guide** (sans code ;
  restes de chantiers clos) : guide 06 l. ~1004 « Raccord au budget (à venir) » (BAO-10 et BAO-8 4c-3 l'ont livré : décompte, écart
  par ligne, part payée à l'écran et à l'export) ; guide 07 l. ~42 et ~66 (« colonne livrée sur la branche bao-8-portefeuille, pas
  encore intégrée ni vérifiée » : intégrée et vérifiée) ; guide 03 l. ~171 (versions 2.2.0 et 1.2.0 de la bibliothèque, mots
  « Montant commandé » et « Montant payé », lot D-271 de METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS). Chaque phrase dit ce que
  fait le produit d'aujourd'hui, vérifié à l'écran ou dans le code (fichier et ligne au journal).

### F2 — Gantt en arbre (sous-tâches) *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : écran du planning, sans droit ni synchronisation. Branche
  `claude/finitions-f2-gantt-arbre`. **UC** : UC-16 (planning), UC-19. Passage **CH-301**.
- **Point 1, BAO-2 demande 6** (fiche `docs/chantiers/BAO-2-*.md` l. ~87, ~362, ~399 : « le Gantt en arbre devra choisir ») : le
  Gantt montre l'arbre des sous-tâches : chaque parent avec ses enfants en retrait, une barre de parent **calculée** à partir de ses
  enfants (réemployer l'aide des cumuls de BAO-2, `wbs-rollup`, jamais une seconde), un bouton pour plier et déplier un parent
  (état en mémoire de l'écran, rien d'enregistré). Règles prudentes à défaut d'une règle de la fiche : une barre de parent **ne se
  déplace pas** et ne se redimensionne pas (elle suit ses enfants) ; un lien vers un parent reste comme aujourd'hui ; les
  successeurs repoussés (GANTT-LIENS) ne changent pas. Chaque règle retenue est dite au journal et au guide, en proposition pour le
  propriétaire si la fiche BAO-2 ne la tranche pas. Un projet sans sous-tâche s'affiche **exactement** comme aujourd'hui (essai).
- **Point 2, BAO-15 demandes 1 et 5 côté planning** (fiche BAO-15) : exporter de `src/core/domain/successor-shift.ts` ce que les
  écrans recopient (`shifted`, l'aide d'écriture des décalages et la phrase des jours si elles existent en double), et faire
  appeler l'aide unique par `gantt-shift.ts` et `changes/report.ts` ; **aucun changement de comportement** (essais existants verts
  sans retouche).
- Preuve : `unit-web` (arbre, pli, barre calculée, projet sans sous-tâche identique), un e2e nouveau du Gantt en arbre sur le produit
  construit (copie d'écran claire et sombre), rejeu des e2e du Gantt existants.

### F3 — Petits compléments *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : compléments sans règle de droits (le seul essai touché aux fuites ne fait
  qu'ajouter deux méthodes au balayage). Branche `claude/finitions-f3-complements`. **UC** : UC-16, UC-17, UC-18, UC-24, UC-37.
  Passage **CH-302**. Un commit par point ; chaque point a son essai rouge d'abord quand c'est possible.
  1. **BAO-18-D4** : l'action suivante d'une action à statuts reprend le `parentId` de l'action terminée (`card-copy-run.ts`) ;
     l'étape reprise reste celle d'aujourd'hui (question ouverte de la fiche : proposition au journal, rien changé).
  2. **EDITEUR-D4** : la recherche globale et le filtre du tableau lisent la description **sans ses marques** (`renderPlain` de
     `src/core/domain/rich-text.ts`, jamais une seconde aide) ; essai : un mot entouré de `++` ou dans `[texte](adresse)` est
     trouvé par son texte, l'adresse n'est pas lue comme du texte si la fiche EDITEUR le dit.
  3. **BAO-7-D16** : la colonne « Météo » dans l'export PDF et Excel du portefeuille, avec les mots et le cas « non lu » de l'écran
     (`WeatherTag`, guide 07) ; essai de l'export.
  4. **BAO-9-D11 et D2** : la liste des envois de la page Connecteurs nomme la pièce jointe (si la donnée n'existe pas encore :
     une seule migration, essais d'installation neuve et d'espace existant, empreintes figées de cette migration seulement) ;
     `splitAddresses` en une seule copie (celle du noyau, `src/core/connectors/send-choice.ts`, ou l'inverse : le dire), appelants
     changés, aucun changement de comportement.
  5. **BAO-17 DEM 1 et 3** : `portfolio.roadmap` et `portfolio.priorities` ajoutés au balayage
     `tests/integration/acces-fuites-balayage-complet.test.ts` ; si l'une rend une donnée d'un projet non lu, **ne rien corriger** :
     attente qui décrit l'état, « Fuite constatée » en tête du journal, et arrêt sur une demande.
  6. **BAO-16-D13** (décision de la coordination, au plus prudent) : les caractères de contrôle C1 et les non-caractères sont retirés
     du nom d'une sauvegarde programmée comme les autres caractères refusés (règle commune des noms de fichiers, la retrouver et la
     dire) ; l'essai témoin « hors contrôles C1 » de `bao-16-nettoyage-d` est inversé ; aucune autre règle de nom ne change.

### F4 — Nettoyages d'aides recopiées (aucun changement de comportement) *(Orchestrateur, moment A, D-280.)*

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : remplacements d'une copie par l'aide commune, sans règle nouvelle. Branche
  `claude/finitions-f4-nettoyages`. **UC** : aucun clos. Passage **CH-303**. **Règle** : chaque point remplace une copie par l'aide
  commune ; **les essais existants passent sans retouche** ; si un remplacement change un résultat (même un seul cas), s'arrêter
  sur ce point, l'écrire au journal avec l'écart, et passer au suivant sans le faire.
  1. **BAO-15-D1** : `BaselinesTab.tsx` appelle `approvedChanges` de `src/core/changes/impacts.ts` au lieu de sa copie privée (l. 30).
  2. **BAO-26** : `src/core/portfolio/workload.ts` (copie de la règle de surcharge, l. ~247) appelle `isOverload` de
     `src/core/finance/workload.ts` (l. 425).
  3. **TB-D19 et TB-D20** : `COLOR_LABELS` et `exportFileName` rangés dans la zone des schémas comme le demande la fiche
     TABLEAU-BLANC (lieux exacts dits par la fiche) ; appelants changés.
  4. **SONDAGES-REUNIONS m1** : `src/core/surveys/minutes-text.ts` emploie les aides communes des caractères invisibles
     (`src/core/domain/text.ts` : `isBlankText`, `firstInvisibleChar`, `stripInvisibleChars`) au lieu de sa liste propre ; si l'aide
     commune traite un caractère autrement que la liste propre, c'est un changement de comportement : arrêt sur ce point.
  5. **BAO-12-D1** : l'aide commune « ce que l'exemple ajouterait » (fiche BAO-12), si deux copies existent ; sinon, le dire.
- Preuve : rejeu de tous les essais qui touchent ces fichiers (`grep -l` dit au journal), une mutation par point (la copie
  remise donne le même résultat : la mutation porte sur l'aide commune et doit rougir chez les deux appelants).

### Journal de F1

### Journal de F2

### Journal de F3

### Journal de F4

