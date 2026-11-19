# BAO-7 — Météo du projet et rapport d'avancement ou de comité en un clic

- **Préalables** : aucun pour l'étape 1 (météo et points d'avancement). L'étape 2 (rapport) n'en a pas non plus pour le
  texte et le fichier Word ; son **PDF** attend la brique d'export de BAO-16 (étape 1 intégrée). L'étape 3 (météo au
  portefeuille) attend l'intégration du rappel `onShownChange` de BAO-16 dans `IndicatorsPanel.tsx` et l'accord de la
  coordination (Demande BAO-7-D5). L'étape 4 (diaporama) n'a pas de préalable de code ; elle se fait **en dernier**
  (décision de la coordination).
- **Branche** : `claude/bao-7-meteo-rapport`
- **UC** : UC-15 (tableau de bord : encart « Météo » et points d'avancement datés, valeurs réelles du projet), UC-21
  (étape 3 : météo de chaque projet au portefeuille, qui remonte au projet source), UC-29 en partie (dossier de comité qui
  reprend des éléments réels du projet). Aucun UC n'est clos par ce chantier.
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : proposé **niveau 1, Opus 5.5, effort moyen**. Raison : module nouveau avec table répliquée,
  contrat, droits, inventaires de réplication et de récupération, plus des passages sur les communications ; rien ne
  touche la sécurité, les comptes ni des données personnelles nouvelles (aucun nom hors des colonnes `*_by` connues).
  **Niveau 1 confirmé par la coordination** (relecture du moment A).
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Météo et budget complet » parmi
  les outils primordiaux et « Exports et portefeuille » parmi les outils utiles.

  Source : ligne BAO-7 du relevé `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 36) : « Météo du projet et rapport
  d'avancement ou de comité en un clic (modèle fourni, « fait depuis le dernier point », écarts), diaporama de comité
  généré » ; manque relevé : « aucun champ de santé (`entities.ts:145-160`) ; aucun modèle de diaporama » ; taille
  « moyen » ; valeur ★★★.

  Ce qui existe déjà (vérifié à `4963815d`, à **réutiliser**, jamais à réécrire, règle CH-12) :
  - le tableau de bord calculé (`computeCockpit`, `src/core/domain/cockpit.ts` l. 101) et ses encarts de modules
    (`cockpitCards`, `src/renderer/features/registry.ts` l. 65) ;
  - les communications : seize textes fournis, dont « Point d'avancement » et « Bilan mensuel »
    (`src/core/communications/library.ts` l. 14, 264), leurs variables calculées sur le tableau de bord
    (`buildCommunicationContext`, `src/core/communications/context.ts` l. 108) et leur rendu texte, courriel, Teams et
    riche (`renderCommunication`, `src/core/communications/render.ts` l. 168) ;
  - les écarts à une référence (`baselines.compare`, `src/core/domain/baselines.ts`) et les totaux du budget
    (`finance.budget`) ;
  - l'écrivain Word minimal (`documentXmlOf`, `minimalPackageParts`, `src/core/documents/wordml-build.ts` l. 51, 60) et
    l'écrivain d'archives `ZipWriter` (`src/backend/util/zip.ts` l. 51) ;
  - les graphiques de BAO-6 (`src/renderer/components/chart/**`).

  Ce qui manque : une **météo** du projet (aucun champ, aucune table), des **points d'avancement datés** (sans eux,
  « fait depuis le dernier point » n'a pas de repère), un texte fourni de **rapport de comité** qui les reprend, un
  **fichier** du rapport, et un **diaporama** (aucun écrivain de présentation : les présentations ne sont que remplies
  depuis un modèle importé, `src/backend/modules/documents/pptx.ts`).

  Le chantier livre, **dans cet ordre**, chaque étape vérifiée seule avant la suivante :
  1. **Météo et points d'avancement** : module `reports` (une table répliquée, portée projet) ; un point = une date, une
     météo choisie par une personne, un commentaire, et un **cliché** du projet à cette date ; encart « Météo » du tableau
     de bord ; liste des points.
  2. **Rapport en un clic** : depuis un point, « fait depuis le dernier point » (comparaison de deux clichés), écarts
     (référence et budget, valeurs existantes), retards et décisions (variables existantes) ; texte fourni
     « Rapport d'avancement ou de comité » dans les communications ; fichier Word. PDF : étape 2 b, après BAO-16.
  3. **Météo au portefeuille** : une colonne « Météo » dans les indicateurs, qui ouvre le projet source.
  4. **Diaporama de comité** : fichier `.pptx` généré par le produit, neutre, à partir du même rapport.

  Si le temps manque : les étapes 1 et 2 livrées valent mieux que quatre à moitié. L'étape 4 peut devenir une session à
  part ; dis-le au journal.

  **Hors mission** : météo calculée par le produit (la météo est **choisie par une personne**, Question 1) ; envoi du
  rapport par courriel (BAO-9) ; budget complet et atterrissage (BAO-8) ; modèles de livrables (BAO-13) ; graphiques dans
  le PDF (Demande BAO-16-D4) ; diaporama rempli depuis le modèle PowerPoint de l'organisation (génération existante, sans
  changement ici).

## Résultats attendus

Chaque résultat est prouvé par l'essai nommé (rouge d'abord, puis vert ; sortie gardée au journal).

**Étape 1 — météo et points d'avancement**

1. Noyau pur `src/core/reports/` : niveaux de météo (trois, Question 1), libellés en texte (jamais la couleur seule),
   validation d'un point (date `AAAA-MM-JJ`, météo connue, commentaire borné), **cliché** d'un projet (par élément non
   supprimé : identifiant, référence, titre, type, catégorie d'état, échéance ; **aucun champ libre, aucun nom**), borné
   (5 000 éléments, refus expliqué au-delà). — `tests/unit/bao-7-meteo.test.ts`.
2. Module `reports` : migration `reports.0001_init` (une seule pour toute la mission, colonnes de l'étape 2 comprises),
   méthodes `report.list`, `report.get`, `report.latest` (lectures), `report.create`, `report.update` (météo et
   commentaire seulement ; le cliché ne change jamais), `report.remove` (écritures). Le cliché est pris **par le serveur**
   à la création, sur `items.list` lu sous les droits du compte. Projet prêté ou clos : écriture refusée
   (`assertWritable`). Méthode interne de rejeu `report.record` (contrat `reports.ts`, catalogue, une ligne à la fin de
   `REPLAY_ONLY_METHODS`, entrée `recovery-fields`) ; `report.create` se journalise dessous, comme `packs.record`
   (`packs/service.ts` l. 122). Le cliché reçu au rejeu est revalidé (schéma, 5 000 éléments au plus). —
   `tests/integration/bao-7-points.test.ts` (création, cliché pris par le serveur, élément illisible absent du cliché,
   mise à jour sans toucher au cliché, suppression, refus sur projet clos ; appel direct de `report.record` refusé).
2 bis. Toute lecture d'un point (`report.get`, `latest`, `latestByProject`, `exportWord`, `exportDeck`, « fait depuis »)
   ne rend du cliché que les éléments que le **lecteur** lit maintenant (`items.list` sous ses droits). —
   `tests/integration/bao-7-droits.test.ts` (essai deux comptes : un élément lisible par A mais pas par B n'apparaît ni
   dans le point lu par B, ni dans « fait depuis », ni dans le .docx ou le .pptx de B).
3. Droits : sans droit de modifier le projet, ni création ni modification ; la lecture suit la lecture du projet. —
   `tests/integration/bao-7-droits.test.ts`.
4. Équipe : la table est répliquée ; un point créé sur un poste arrive sur l'autre avec son cliché ; deux mises à jour
   concurrentes de la météo : la règle de révision commune s'applique (`rev`). — `tests/integration/bao-7-deux-postes.test.ts`
   (montage de `tests/integration/checklists-deux-postes.test.ts`).
5. Écran : encart « Météo » du tableau de bord (niveau, date du point, commentaire, lien « Points d'avancement ») ;
   panneau des points (liste datée, « Nouveau point », modifier la météo). Bouton absent sans droit (`permissionFor`).
   Encart vide : « Aucun point d'avancement. » — `tests/unit-web/bao-7-*.test.tsx`, `tests/e2e/bao-7-meteo.spec.ts`
   (créer un point, voir la météo au tableau de bord ; thème sombre lisible ; aucun `access.denied` pour un compte en
   lecture seule).

**Étape 2 — rapport en un clic**

6. « Fait depuis le dernier point » : fonction pure qui compare deux clichés : éléments passés à « terminé », nouveaux
   éléments, éléments annulés, échéances déplacées ; premier point : « Premier point : rien à comparer. » —
   `tests/unit/bao-7-depuis.test.ts`.
7. Variables nouvelles des communications (`meteo`, `meteo_commentaire`, `fait_depuis`, `ecarts`) ajoutées **en fin**
   de `COMMUNICATION_VARIABLES` et calculées par `buildCommunicationContext` à partir d'une entrée facultative ; absentes
   (aucun point) : « à compléter », comme toute variable absente. Prochaines échéances = `{{prochaine_action}}` et
   `{{prochaine_reunion}}` existantes, sinon cinquième variable `prochaines_echeances` en fin de liste (écrit au journal).
   `report.latest({ projectId, sections })` rend un `ContextReport` déjà calculé par le serveur (météo, fait depuis,
   écarts) pour les seules sections permises (`permissionFor`) ; `data.ts` le passe tel quel. Écarts : écarts de dates de la dernière référence
   (`baselines.compare`) et totaux prévu, engagé, réalisé du budget (`finance.budget`), **sans aucun calcul nouveau**. —
   `tests/unit/bao-7-variables.test.ts`.
8. Texte fourni « Rapport d'avancement ou de comité » ajouté **en fin** de `STANDARD_COMMUNICATIONS` (neutre, aucune
   règle Exempleville) : météo, fait depuis le dernier point, avancement, retards, blocages, écarts, risques ouverts,
   décisions attendues, prochaines échéances. — `tests/unit/bao-7-variables.test.ts` (toutes ses variables connues).
9. « Préparer le rapport » depuis un point : l'onglet « Communications » s'ouvre (copie existante, aucun second rendu).
   Ouverture sur le texte : Demande BAO-7-D6 (paramètre facultatif de `showTab`, `src/renderer/features/types.ts` l. 34,
   zone COORD) ; en attendant, l'onglet s'ouvre et la personne choisit le texte. — `tests/e2e/bao-7-rapport.spec.ts`.
10. `report.exportWord({ projectId, reportId, targetPath, overwrite })` : le serveur refait le contexte (tableau de bord
    sur `items.list`, point, clichés), rend le texte fourni ou la copie du projet, écrit un `.docx` par
    `documentXmlOf`/`minimalPackageParts`, destination par l'aide R-41. Conversion pure `Block`→`LibraryBlock` dans
    `src/core/reports/` (puce = `text` préfixé « • ») ; aucun second écrivain Word. — `tests/integration/bao-7-word.test.ts`
    (fichier relu par le lecteur Word du produit ; titres et retards présents ; élément illisible absent).

**Étape 2 b — rapport en PDF (après l'intégration de BAO-16, étape 1)**

11. PDF du rapport par la brique de BAO-16 (Demande BAO-7-D3). — essai d'intégration nommé à ce moment.

**Étape 3 — météo au portefeuille**

12. `report.latestByProject({ projectIds })` : dernière météo des seuls projets que le compte lit ; un projet illisible
    n'apparaît pas, sans le dire. Colonne « Météo » des indicateurs ; projet sans point : « — », jamais un niveau
    inventé. — `tests/integration/bao-7-portefeuille.test.ts`, `tests/e2e/bao-7-portefeuille.spec.ts`.

**Étape 4 — diaporama de comité**

13. Écrivain de présentation minimal, nouveau, dans le noyau (`src/core/presentations/deck-build.ts`) : diapositives de
    titre, de texte à puces et de tableau, polices du système, aucune image, aucun lien externe, aucune macro. —
    `tests/unit/bao-7-diaporama.test.ts` (paquet relu par le lecteur des présentations du produit,
    `drawingParagraphTexts` ; contenu actif nul selon `findActiveContent` ; **aucun repère** de FMT-PPTX
    (`readPresentationMarkers` ne trouve rien) ; texte avec `<`, `&`, `"` échappé).
14. `report.exportDeck({ projectId, reportId, targetPath, overwrite })` : mêmes données que le rapport, une diapositive
    par partie ; destination R-41. — `tests/integration/bao-7-diaporama.test.ts`, `tests/e2e/bao-7-diaporama.spec.ts`
    (fichier écrit ; ouverture par LibreOffice **si installé**, sinon dit au journal).

**Pour toutes les étapes** : `npm run typecheck`, `npm run lint:boundaries` et les essais touchés passent ; au moins trois
mutations tuées par étape ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
`node scripts/build.mjs` ; un paragraphe du guide par étape.

## Fichiers attribués (seuls modifiables)

- `src/core/reports/**`
- `src/core/contracts/api/reports.ts`
- `src/core/presentations/deck-build.ts` (étape 4)
- `src/backend/modules/reports/**`
- `src/renderer/features/reports/**`
- `tests/unit/bao-7-*.test.ts`
- `tests/unit-web/bao-7-*.test.ts`
- `tests/unit-web/bao-7-*.test.tsx`
- `tests/integration/bao-7-*.test.ts`
- `tests/e2e/bao-7-*.spec.ts`
- `docs/chantiers/BAO-7-METEO-RAPPORT.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import et `reportsModule,` **après** les lignes de SONDAGES
  (`surveysModule`, posées après `peopleModule`, l. 37 et 74), avant `techLogModule`. Si SONDAGES n'est pas encore
  intégré : après `peopleModule`, et dis-le au journal. Rien d'autre.
- `src/renderer/features/registry.ts` : une ligne d'import et `reportsFeature,` **après** celles de `surveysFeature`
  (posées après `peopleFeature`, l. 26 et 55). Rien d'autre.
- `src/core/contracts/api/index.ts` : import de `reports.ts` après la ligne de `people` (l. 45, ou après celle de
  SONDAGES) ; `& ReportsApi` au bout de la ligne `ApiSpec` (l. 47) ; `report: reportParams,` avec une ligne de
  commentaire après `assistantFill` (l. 112, ou après le bloc de SONDAGES) ; `reportParams` et `ReportsApi` au bout des
  deux lignes d'export (l. 118-119). Prolonger ces lignes est permis ; dis-le au journal.
- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-7 (UC-15, UC-21, D-259) : météo et points d'avancement ;
  ajouts seulement, groupe existant. ---` / `// --- Fin du bloc BAO-7. ---` **juste après** `'communications.copy'`
  (l. 1049), avant le bloc de la recherche globale. Groupe **`projects`** (« Projets ») pour toutes tes méthodes :
  écritures comme `projects.update`, lectures comme la lecture du projet. **Aucun groupe nouveau** (l. 68-99).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) : un bloc commenté de tes seules écritures **juste après**
  `'communications.archive': none(),` (l. 492), avant le bloc RES-PERS. Jamais en fin de table. Ordre fixé : BAO-7 puis
  BAO-16 (bloc éventuel).
- `tests/integration/f3b-garde-inventaire.test.ts` : un bloc commenté « BAO-7 (ajout seul) » **après** les blocs de la
  vague D-258 (CONN-M365 l. 87-89, puis SONDAGES, GANTT-LIENS, SCHEMAS) : `MODULE_DIR.report =
  'src/backend/modules/reports';` et `BY_SERVICE.report = [...]` (tes écritures captées qui passent par
  `assertWritable`). Rien d'autre.
- `docs/guide/04-projets-vues.md` : une section « Météo et points d'avancement » à la fin de la section « Le tableau de
  bord » (l. 998-1019). Ordre fixé : BAO-7 puis BAO-16.
- `docs/guide/15-communications.md` : une section « Rapport d'avancement ou de comité » à la fin du chapitre.
- `docs/guide/07-portefeuille.md` (étape 3) : un paragraphe « Météo » à la fin de la section « Indicateurs » (l. 14-45).
  Ordre fixé : BAO-7 puis BAO-16.

## Passages bornés

- `src/core/domain/dashboard.ts` (zone COORD) → une entrée `{ key: 'reports', label: 'Météo du projet', trait: …,
  anyMethod: true }` **à la fin** de `MODULE_DASHBOARD_CARDS` (l. 30-34), sur le modèle de l'entrée `documents`
  (`anyMethod`) ; le `trait` doit être un trait réel (nomme-le et écris pourquoi au journal). La garde `tests/unit/dashboard.test.ts` l. 189 exige que tout encart enregistré y figure. Rien d'autre.
- `src/core/communications/model.ts` (zone COORD, COM-1a/1b clos) → quatre entrées **à la fin** de
  `COMMUNICATION_VARIABLES` (l. 50-67). Rien d'autre.
- `src/core/communications/context.ts` (même zone) → un champ facultatif `report?: ContextReport | null` à la fin de
  `ContextInput` (l. 27-46), le type `ContextReport` (nouveau, en tête), et les quatre valeurs dans l'objet rendu par
  `buildCommunicationContext` (l. 108 et suivantes). Aucune valeur existante changée : sans `report`, le **rendu** de
  chacun des seize textes est identique à l'octet (essai).
- `src/core/communications/library.ts` (même zone) → une entrée `rapport_comite` **à la fin** de
  `STANDARD_COMMUNICATIONS` : la l. 367 `},];` est la seule ligne existante modifiable (fin du tableau) ; l'en-tête l. 5
  (« Seize communications ») est corrigé par Demande BAO-7-D4. Aucun texte existant modifié. Les essais qui comptent seize textes
  deviendront rouges (Demande BAO-7-D4).
- `src/renderer/features/communications/data.ts` (même zone ; **BAO-7 seul**) → seulement : lire le dernier point par
  `callIfAllowed('report.latest', …)` et le passer en `report` au contexte ; la ligne du tableau de dépendances du
  `useMemo` de `buildCommunicationContext` peut être prolongée.
- `src/renderer/features/communications/CommunicationsTab.tsx` (même zone ; **BAO-9 y ajoute l'envoi**, l. 316-321 et
  l'en-tête l. 1-5) → seulement ce qu'exige le résultat 9 (Demande BAO-7-D6), à des endroits distincts de ceux de BAO-9.
- `src/renderer/features/portfolio/IndicatorsPanel.tsx` (zone F close, coordination ; **BAO-16 y ajoute d'abord le rappel
  `onShownChange`**, BAO-17 n'y touche pas) → étape 3 seulement, après BAO-16 et **après accord écrit de la coordination**
  (Demande BAO-7-D5) : une colonne « Météo » lue par
  `callIfAllowed('report.latestByProject', …)` pour les projets affichés (`shown`, l. 295). Rien d'autre.
- `src/core/contracts/capture.ts` (zone COORD) → **passage certain, accordé par la coordination** : une ligne
  `'report.record',` **à la fin** de `REPLAY_ONLY_METHODS` (l. 63-73), avec une ligne de commentaire. `journalUnder(<même
  méthode>)` n'est pas possible : il n'accepte que les clés de `JOURNAL_ADDABLE_KEYS` (`dispatcher.ts` l. 41, non
  attribué). Rien d'autre.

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

## Précisions du moment A pour BAO-7

Lignes lues sur `claude/scr-integration` à `4963815d`. Relis-les au lancement : elles peuvent bouger.

**CTRL-5 (fait au moment A).** Aucune météo, santé ni point d'avancement dans `src/` (« health » n'y désigne que la
santé du point de synchronisation, `src/backend/modules/sync/**`). Aucune branche non intégrée dont le nom ou les
messages parlent de météo, de rapport d'avancement ou de comité. Rien à reprendre.

**Où vit la météo : choix du moment A, à confirmer par la coordination (Demande BAO-7-D1).**
- **Proposé et appliqué en attendant** : la météo vit **sur le point d'avancement** (table `progress_reports` du module
  `reports`). La météo actuelle d'un projet = celle de son dernier point. Une seule source, un historique gratuit, et
  **aucun changement du contrat du projet**.
- **Variante écartée, décrite exactement pour la coordination** : un champ de santé sur le projet changerait le contrat
  `Project` (`src/core/contracts/entities.ts` l. 145-177). Ajout exact : `health?: { level: 'good' | 'watch' | 'bad';
  note: string; at: Timestamp; by: string }` (présent seulement quand il est posé, comme `deletedAt`) ; méthode
  `projects.setHealth({ id, level, note, rev })` (groupe `projects`, écriture, `project()`) ; migration du module `core`
  (quatre colonnes sur `projects` : `health_level`, `health_note`, `health_at`, `health_by`) ; entrée dans
  `recovery-fields.ts` (`update('note')`) ; `health_by` absent de `PERSON_NAME_COLUMNS` (`anonymize.ts` l. 52-77) :
  à y ajouter par SAV-ANON-COURRIELS, avec `health_note` (texte libre). Plus : fichier du projet, réplication de la ligne
  `projects`, portefeuille (`portfolio.overview`, zone SEC). Trois zones actives touchées pour une valeur sans historique :
  d'où le choix proposé.
- Quel que soit le choix, la météo est **posée par une personne**, jamais calculée (Question 1).

**Module `reports` (noms proposés, ajustables ; liste finale au journal).** Modèle : `src/backend/modules/checklists/`
(table répliquée, portée projet, `tableScopes` `{ kind: 'project', project: { column: 'project_id' } }` l. 41-45,
`resolveAccessTarget` sur `checklists/access.ts`, `assertWritable` comme `checklists/service.ts` l. 146).
- Table `progress_reports` : `id`, `project_id`, `report_date` (`AAAA-MM-JJ`), `weather`, `weather_note` (texte, 2 000
  signes au plus), `snapshot` (JSON du cliché, borné), `baseline_id` (référence comparée, facultative), `budget` (JSON des
  totaux lus à la création, facultatif), `created_at`, `created_by`, `updated_at`, `updated_by`, `rev`. Auteurs :
  **seulement** `created_by` et `updated_by`, déjà dans `PERSON_NAME_COLUMNS` (`anonymize.ts` l. 52-77). Aucun autre nom.
- **Le cliché est pris par le serveur**, pas par l'écran : `report.create` lit `items.list` par `ctx.app.call` (sous les
  droits du compte) et fige le cliché. Au rejeu sur un autre poste, la méthode serait refaite avec d'autres données :
  le cliché doit voyager **dans l'opération** : `report.create` se journalise sous la méthode interne de rejeu
  `report.record` par `this.s.journalUnder('report.record', …)` **avant** toute transaction (`src/backend/api/dispatcher.ts`
  l. 117-123 ; exemples `packs/service.ts` l. 122, `core/baselines.ts` l. 157-165). Le cliché reçu au rejeu est une entrée
  non fiable : revalidé (schéma, 5 000 éléments au plus). Écris d'abord un essai rouge deux postes qui le prouve.
- **Le cliché est relu sous les droits du lecteur** : il garde les titres vus par le créateur ; toute lecture n'en rend que
  les éléments que le lecteur lit maintenant (résultat 2 bis).
- Le cliché ne garde **aucun champ libre ni aucun nom** (pas de `fields`, pas de responsable) : seulement identifiant,
  référence, titre, type, catégorie d'état (`stateCategory`, `src/core/domain/method-model.ts` l. 21) et échéance
  (`roleDate`, l. 35). Essaie d'abord de reprendre `snapshotItems` (`src/core/domain/baselines.ts` l. 9) sans `fields` ;
  écris au journal pourquoi tu l'as repris ou non (CH-12). `compareBaseline` (l. 26) lit les champs : ne l'appelle pas sur
  un cliché sans champs sans essai qui montre le résultat.
- Droits : catalogue, groupe `projects` ; cibles `project()` pour `list`, `latest`, `create`, `exportWord`,
  `exportDeck` ; l'entité du module pour `get`, `update`, `remove` ; `report.record` inscrit comme méthode de rejeu
  (appel direct refusé).

**Inventaires à tenir.**
- `src/backend/modules/sync/recovery-fields.ts` (partagé) : `report.create` et `report.record` `create('weatherNote')`, `report.update`
  `update('weatherNote')` si l'événement porte ses changements par clé, sinon `none()` avec la raison ; `report.remove`
  `none()`. **N'emploie jamais `whole`** : `tests/unit/recovery-fields-ecrans.test.ts` (l. 129) fige la liste des
  méthodes `whole`. Les exports (`exportWord`, `exportDeck`) n'écrivent rien dans l'espace : liste des méthodes non
  captées du module.
- `tests/integration/recovery-fields-inventory.test.ts` : structurel ; il doit passer.
- `tests/integration/f3b-garde-inventaire.test.ts` (partagé, emplacement ci-dessus).
- `tests/unit/migrations-frozen.test.ts` : **ne le modifie pas.** Migration en `CREATE TABLE` et `CREATE INDEX`
  seulement ; relève l'empreinte avec `MIGRATIONS_FINGERPRINTS_OUT=<fichier du bloc-notes> npx vitest run
  tests/unit/migrations-frozen.test.ts` et écris en **Demande** la ligne exacte (`// BAO-7 (2026-11-…, D-259) : …` puis
  `'reports.0001_init': '<sha256>',`) à placer après `'people.0002_distinct'` (l. 266) et après la ligne de SONDAGES.
  L'essai de complétude est rouge sur ta branche tant que la coordination ne l'a pas inscrite : dis-le au journal.
- `tests/integration/connectors-portees.test.ts` : non concerné (connecteurs et fournisseurs) ; lance-le une fois.
- `tests/unit/presets-sans-assistant.test.ts` : tes lectures du groupe `projects` restent accordées aux préréglages ;
  lance-le.
- Export anonymisé `src/backend/modules/backup/anonymize.ts` (zone SAV ; **SAV-ANON-COURRIELS seul titulaire**, CH-130) :
  **aucun passage**. Ta table garde du texte libre (`weather_note`) et des titres dans le cliché : le classement de chaque
  colonne pour l'inventaire que pose SAV-ANON-COURRIELS (`tests/integration/sav-anon-inventaire.test.ts`, prévu, absent à
  `4963815d`) est la Demande BAO-7-D2, versée à ce chantier.
- Essais d'autres chantiers qui figent une liste et deviendront rouges : `tests/integration/communications.test.ts`
  l. 126 et 133 (seize textes), `tests/unit/communications.test.ts` l. 189-209 (liste exacte des clés, 16 deux fois,
  l. 208-209), `tests/unit/dashboard.test.ts`, les essais
  qui énumèrent les tables du fichier du projet (`tests/integration/f1a-*.test.ts`, `corr-projetfile-*.test.ts`),
  `tests/unit/access*.test.ts`, les listes d'encarts ou d'onglets (`tests/unit-web/ux-*`, `tests/e2e/cockpit.spec.ts`,
  `tests/e2e/dashboard.spec.ts`). Lance une fois toute la suite après l'étape 1 et après l'étape 2 (un seul vitest), relève
  les rouges et mets chacun en **Demande** avec la ligne exacte ; l'orchestrateur les adapte.

**Écrans (`src/renderer/features/reports/`).**
- Module d'interface sur le modèle de `src/renderer/features/risks/index.tsx` : un `cockpitCards` (clé `reports`, toujours
  disponible) et l'accès aux points depuis l'encart (panneau ou onglet `projectTabs` du groupe `pilotage` ; choisis le plus
  simple et écris pourquoi).
- Toute lecture facultative passe par `callIfAllowed` ou `permissionFor` (`src/renderer/components/permissions.ts`
  l. 70-94) ; jamais un appel « pour voir », qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257). Cela
  vaut pour `baselines.compare`, `finance.budget` et les risques lus pour le rapport.
- Météo à l'écran : un symbole **et** un mot (« Bon », « À surveiller », « En difficulté », Question 1), jamais la couleur
  seule ; styles dans `src/renderer/features/reports/reports.css` avec les seuls jetons de `src/renderer/styles.css` ;
  **aucun ajout** à `styles.css` ; garde `tests/unit-web/ui-sombre-couleurs.test.ts`.
- Graphiques : si un graphique aide (évolution de la météo, avancement entre deux points), il passe par l'enveloppe `Chart`
  de BAO-6 (`src/renderer/components/chart/Chart.tsx` l. 172), avec son tableau équivalent ; aucune autre bibliothèque et
  aucun import d'ECharts hors de `echarts-setup.ts` (portée vérifiée par `bundle-net.mjs`). Facultatif.
- Bouton « Imprimer » : celui de BAO-16 (`src/renderer/components/print/PrintButton.tsx`) quand il est intégré ; n'en
  écris pas un second.

**Rapport (étape 2).**
- Le rapport **est une communication** : variables et texte fourni ajoutés aux communications existantes (passages
  bornés), rendus par `renderCommunication` ; aucun second moteur de texte. L'écran « Communications » sait déjà copier le
  texte en quatre formats.
- Le fichier Word reprend `documentXmlOf` et `minimalPackageParts` (`wordml-build.ts`) sur les blocs de `parseBlocks`
  (`render.ts` l. 89) ; archive par `ZipWriter` comme `minutes-export.ts` (l. 21-26) ; destination par
  `prepareExportTarget`/`writeExportFile` (`src/backend/util/export-target.ts`).
- Le serveur refait le contexte (pas de texte envoyé par l'écran) : `computeCockpit` sur `items.list`, point et point
  précédent lus dans ta table, `buildCommunicationContext`. Sections facultatives (risques, budget, référence) :
  l'écran envoie celles qu'il a le droit de lire (`permissionFor`), le serveur ne lit que celles-là (même règle que
  BAO-16).
- Le texte fourni est neutre et marqué « brouillon à valider par le propriétaire », comme les seize autres
  (`library.ts` l. 1-7). Aucune règle de la méthodologie Exempleville. `Expression_Besoin` n'y apparaît pas.

**Diaporama (étape 4) — à lire avant : FMT-PPTX et FMT-PPTX2.**
- FMT-PPTX pose des **repères** invisibles autour de chaque valeur générée **depuis un modèle importé**
  (`src/core/documents/pptx-divergence.ts`) ; FMT-PPTX2 les **retire** de toute présentation qui sort de l'espace
  (`src/core/documents/pptx-outbound.ts`). Ton diaporama n'est pas rempli depuis un modèle : il n'a **aucun repère** et ne
  se relit pas (pas de « divergences »). Il est écrit hors de l'espace, au chemin choisi ; il n'est pas rangé comme
  document du projet (zone SD). Essai : aucun repère trouvé.
- Aucun écrivain de présentation n'existe : `deck-build.ts` est nouveau. Il réutilise `escapeXml`/`xmlSafeText`
  (`src/core/documents/xml.ts`) et ne copie pas le lecteur `DrawingRenderer` (`src/core/presentations/drawingml.ts`
  l. 194). Paquet minimal : types de contenu, relations, `ppt/presentation.xml`, un masque, une mise en page **et
  `ppt/theme/theme1.xml`** référencé par le masque (sans thème, PowerPoint refuse le fichier), une partie par diapositive. Relis le paquet par `drawingParagraphTexts` (l. 133) et `findActiveContent`.
- Diaporama rempli depuis le modèle PowerPoint **de l'organisation** : la génération existante le fait déjà (documents
  et modèles, UC-25) ; ne la change pas (Question 3).

**Pièges.**
- Le partage en équipe est en pause (UC-36, UC-42) : les essais deux postes restent obligatoires pour la réplication,
  mais l'écran ne promet rien de plus que l'existant.
- Un point d'un projet prêté ou clos ne se crée pas (`assertWritable`) ; il se lit.
- Dates : la date du point est un jour (`AAAA-MM-JJ`), donnée par l'écran (`toIsoDate`), contrôlée par le serveur ; deux
  points le même jour sont permis (ordre par création).
- Communications copiées dans un projet : une copie faite avant ton ajout ne connaît pas `rapport_comite` ; « Préparer le
  rapport » ouvre le texte fourni s'il n'a pas de copie (règle existante de `copyStandard`).

**Voisins de cette vague.** BAO-16 : brique d'export et bouton « Imprimer » ; ton PDF vient après lui (Demande BAO-7-D3) ;
il ne met pas la météo dans l'export du tableau de bord (toi, après intégration, par Demande) ; sa brique Excel est une
aide pure importable (`src/core/documents/print-workbook.ts`), son PDF n'est atteignable que par une méthode `documents.*`
(module `documents`, seul à imprimer). BAO-9 : envoi des
communications par courriel, même fichier `CommunicationsTab.tsx` (pas `data.ts`, à toi seul) : ajouts à des endroits
distincts, l'orchestrateur fusionne. BAO-8 : budget complet ; tes écarts lisent `finance.budget` tel qu'il est. BAO-16 puis
toi sur `IndicatorsPanel.tsx` (rappel `onShownChange`, puis ta colonne) ; BAO-17 n'y touche pas. Ordre fixé dans les
guides 04 et 07 et dans `recovery-fields.ts` après l. 492 : toi, puis BAO-16. BAO-11 (RAID), BAO-13 (modèles de
livrables) : aucun fichier commun prévu ; ne touche pas `src/core/documents/library.ts`. SONDAGES : mêmes fins de liste
dans les deux `registry.ts`, `contracts/api/index.ts`, `recovery-fields.ts`, `f3b-garde-inventaire.test.ts` et
`migrations-frozen.test.ts` : tes lignes viennent après les siennes. SAV-ANON-COURRIELS : seul titulaire de
`anonymize.ts` (Demande BAO-7-D2).

## Demandes au coordinateur

(aucune pour l'instant)

Demandes déjà prévues au moment A, à confirmer ou retirer par la session :
- **BAO-7-D1** — où vit la météo : sur le point d'avancement (proposé, appliqué en attendant) ou champ de santé du projet
  (contrat `Project`, ajout exact décrit dans les précisions). Registre : lignes nouvelles `UC15.meteo-points`,
  `UC15.rapport-comite`, `UC21.meteo-portefeuille`, `UC15.diaporama-comite` ; passages sur les communications (zone COORD,
  COM clos).
- **BAO-7-D2** — à SAV-ANON-COURRIELS : classement des colonnes de `progress_reports` (`weather_note` texte libre, titres
  dans `snapshot`) pour son inventaire des colonnes (`tests/integration/sav-anon-inventaire.test.ts`, prévu).
- **BAO-7-D3** — PDF du rapport par la brique de BAO-16, après son intégration (méthode dans le module `documents`, seul
  autorisé à imprimer) ; et la météo dans l'export du tableau de bord.
- **BAO-7-D4** — essais qui figent seize communications (`tests/integration/communications.test.ts` l. 126, 133 ;
  `tests/unit/communications.test.ts` l. 189-209, liste des clés et 16 l. 208-209) : à passer à dix-sept ; en-tête de
  `src/core/communications/library.ts` l. 5 (« Seize communications ») à corriger.
- **BAO-7-D5** — étape 3 : accord de la coordination sur `IndicatorsPanel.tsx`, après le rappel `onShownChange` de BAO-16
  (BAO-17 n'y touche pas).
- **BAO-7-D6** — paramètre facultatif de `showTab` (`src/renderer/features/types.ts` l. 34, zone COORD) pour ouvrir
  « Communications » sur le texte « Rapport d'avancement ou de comité ».

## Questions au propriétaire

1. **Météo : combien de niveaux, quels mots, et qui la pose ?** **Proposition appliquée en attendant** : trois niveaux,
   « Bon », « À surveiller », « En difficulté », chacun avec un symbole et un mot (jamais la couleur seule) ; la météo est
   **choisie par une personne** qui peut modifier le projet, avec un commentaire ; le produit ne la calcule jamais, il
   montre seulement les retards et les écarts à côté.
2. **Le rapport de comité : un texte fourni de plus dans « Communications » ?** **Proposition appliquée en attendant** :
   oui, un dix-septième texte neutre « Rapport d'avancement ou de comité », à copier et à adapter comme les seize autres,
   marqué brouillon à valider.
3. **Diaporama de comité : présentation neutre du produit, ou modèle PowerPoint de l'organisation ?** **Proposition
   appliquée en attendant** : une présentation neutre générée par le produit (titre, météo, fait depuis le dernier point,
   avancement, retards, écarts, décisions attendues, prochaines échéances) ; le remplissage d'un modèle de l'organisation
   reste possible par la génération de documents existante.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
