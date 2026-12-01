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
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étapes 1, 2 (texte et Word), 3 (partie serveur) et 4 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; étapes 2 b (PDF du rapport) et 3 (colonne « Météo » du portefeuille) livrées sur la branche le 2026-11-27 (D-274), à intégrer et relire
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

## Relance D-267 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`. Rien n'est construit ici. **Niveau 1, Opus 5.5, effort moyen** (après relecture : piège du `null`,
trois couches — noyau, écran, export — et lecture des droits). Source : point ouvert de D-266 (« BAO-7 : texte de la météo pour un compte sans lecture des points ») et inventaire de D-267
(« quinze points ouverts vérifiés dans le code »). Aucune décision nouvelle du propriétaire n'est nécessaire. *(Orchestrateur, moment A, D-267.)*

**UC** : UC-15 (encart « Météo du projet » et son export) ; aucun UC clos. *(Orchestrateur, moment A, D-267.)*

**Constat n1 (vérifié sur `2b85a2cd`)** : `src/renderer/features/reports/ReportsCockpitCard.tsx` l. 17-23 lit `report.latest` par
`callIfAllowed`, qui rend `null` quand le compte n'a pas le droit ; l. 22-23, `null` devient `weatherCardText(null)`, qui affiche
« Aucun point d'avancement. » (`WEATHER_CARD_EMPTY`, `src/core/reports/weather.ts` l. 25 et 52). Le compte sans droit lit donc
une fausse information : « aucun point », alors qu'il y en a peut-être. *(Orchestrateur, moment A, D-267.)*

**Piège vérifié** : `report.latest` rend lui-même `LatestReport | null` (`src/core/contracts/api/reports.ts` l. 211) : `null` veut
dire « aucun point » quand l'appel part, et « non lu » quand `callIfAllowed` s'abstient. L'écran doit distinguer les deux **avant**
l'appel (par exemple `permissionFor('report.latest', projectId)`, puis l'appel ; ou une enveloppe `{ read: false }`), jamais par
la valeur rendue. *(Orchestrateur, moment A, D-267.)*

**Ce qui est demandé**

1. Un cas « non lu » dans `src/core/reports/weather.ts` : par exemple `WEATHER_CARD_UNREAD = 'Votre compte ne lit pas la météo de
   ce projet.'` et une variante `{ kind: 'unread', lines: [WEATHER_CARD_UNREAD] }` de `WeatherCardText` (l. 35-49), rendue par
   `weatherCardText` (l. 51) quand on lui dit « non lu » (paramètre ou valeur à part, au choix de la session). Les cas « vide » et
   « point » ne changent pas. *(Orchestrateur, moment A, D-267.)*
2. La carte `ReportsCockpitCard.tsx` distingue ce cas : phrase « Votre compte ne lit pas la météo de ce projet. », comme l'encart
   du budget (`BudgetCockpitCard.tsx` l. 20-25). Le bouton « Points d'avancement » (l. 39-41) n'est pas montré à un compte qui ne
   lit pas les points. *(Orchestrateur, moment A, D-267.)*
3. **L'export peut tomber dans ce cas** (vérifié) : l'écran n'envoie la section `weather` que si `permissionFor('report.latest')`
   rend `'yes'` (`src/renderer/components/print/DashboardExportButton.tsx` l. 28-38) ; sans elle, le serveur ne lit rien
   (`src/backend/modules/documents/bao16-dashboard.ts` l. 57 et 77 : `weather` reste `undefined`) ; mais l'encart « Météo du projet »
   de la disposition reste dans le fichier, et `weatherTable` (`src/core/documents/dashboard-print.ts` l. 310-311) écrit
   `weatherCardText(src ?? null)`, donc « Aucun point d'avancement. ». Le fichier dit donc la même fausse information. Correction :
   `undefined` (section non lue) écrit la phrase « non lu » par la règle du noyau ; `null` (aucun point) reste « Aucun point
   d'avancement. », comme le budget et les risques l. 347-348. **Passage borné accordé sur `dashboard-print.ts`** (fichier de
   BAO-16, actif) : CH-153, annonce P-6 au journal de la fiche BAO-16. *(Orchestrateur, moment A, D-267.)*

**Fichiers attribués et passages bornés**

- Fichiers du chantier : `src/core/reports/weather.ts` (l. 25-58 seulement), `src/renderer/features/reports/ReportsCockpitCard.tsx`,
  `tests/unit/bao-7-*.test.ts`, `tests/unit-web/bao-7-*.test.ts`, `tests/e2e/bao-7-*.spec.ts`, cette fiche. *(Orchestrateur, moment A, D-267.)*
- Passage borné : `src/core/documents/dashboard-print.ts` — seulement `weatherTable` (l. 306-312) et son appel l. 344 ; rien
  d'autre (CH-153). L'essai de BAO-16 qui couvre l'export, `tests/unit/bao-16-meteo-marches.test.ts`, reçoit un cas « non lu » :
  passage borné du même CH (ajout d'un cas, rien de changé). *(Orchestrateur, moment A, D-267.)*
- Contrats partagés : aucun (`reports.ts` n'est pas changé). Export anonymisé, rejeu, deux postes : sans objet. *(Orchestrateur, moment A, D-267.)*

**Essais attendus**

- Rouges d'abord : `weatherCardText` sans cas « non lu » ; carte d'un compte sans droit qui affiche « Aucun point d'avancement. » ;
  export d'un compte sans droit dont le tableau « Météo du projet » dit « Aucun point d'avancement. ». *(Orchestrateur, moment A, D-267.)*
- Puis verts : unitaires (`bao-7-meteo`), écran (`bao-7-meteo-ecrans`), `bao-16-meteo-marches` (cas ajouté), intégration
  `bao-16-tableau-de-bord` rejouée ; e2e `bao-7-meteo` avec un compte en équipe sans le groupe des points (phrase « non lu »,
  aucun refus `report.latest` au Journal). *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)** : (1) `null` de `callIfAllowed` rendu comme « aucun point » (l'essai de la carte rougit) ; (2)
  `undefined` de l'export confondu avec `null` ; (3) phrase « non lu » écrite en dur à l'écran au lieu de la règle du noyau ;
  (4) bouton « Points d'avancement » montré au compte sans droit. *(Orchestrateur, moment A, D-267.)*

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

**Chevauchements** : BAO-16 relance 6 (D-267) ne touche pas `dashboard-print.ts` ni `tests/unit/bao-16-meteo-marches.test.ts`, qui
sont retirés de ses fichiers pendant la vague ; ordre libre, annonce P-6 faite. Aucune autre
fiche touchée. *(Orchestrateur, moment A, D-267.)*

## Demandes au coordinateur

Demandes de la session (2026-11-19). Chaque ligne exacte est à poser par la coordination ; tant qu'elle ne l'est pas, l'essai
nommé reste rouge sur la branche (relevé : suite complète après l'étape 2, voir le journal).

- **BAO-7-D7** — `tests/unit/migrations-frozen.test.ts`, après `'people.0002_distinct'` (l. 266, et après la ligne de SONDAGES) :
  `// BAO-7 (2026-11-19, D-259) : points d'avancement (table progress_reports, météo, cliché).` puis
  `'reports.0001_init': 'de6c3acaea8fc81a26afb5c7a9cd155fbe698e0e877f1d2eb4b4da333831e603',` (empreinte relevée par
  `MIGRATIONS_FINGERPRINTS_OUT`). Rouge sans elle : « toute migration … figure dans une des listes figées (complétude) ».
- **BAO-7-D8** — genre d'historique `report` (événements `created`, `updated`, `deleted` du module, actions communes : aucun
  libellé d'action à ajouter, `aud-8-journal-actions` vert) : `src/core/contracts/api/core.ts` `HISTORY_KINDS` (l. 66 et
  suivantes, ordre alphabétique) `'report',` ; `src/backend/modules/backup/audit.ts` `ENTITY_KIND_LABELS` (l. ~113, après
  `communication`) `report: 'Point d’avancement',` ; `src/renderer/features/history/JournalPage.tsx` (l. ~43, après
  `communication`) `report: 'Point d’avancement',`. Rouges sans elles : `tests/integration/tl2-historique-api.test.ts`
  (« l'énumération contient chaque genre écrit ») et `tests/integration/w4-1-journal-genres.test.ts`.
- **BAO-7-D9** — `tests/integration/cal-pret-fichier.test.ts` l. 78 et 84 : une table répliquée de portée projet de plus
  (`progress_reports`) dans le fichier du projet : « 54 au lieu de 53 » (titre) et `toHaveLength(54)`. Liste à recompter
  après SONDAGES s'il ajoute aussi une table.
- **BAO-7-D10** — méthode de rejeu `report.record` (`equivalentTo: 'report.create'`) : `tests/unit/access.test.ts` l. 44-52,
  ajouter `'report.record',` à la liste triée des méthodes à équivalence (après `'packs.record'`) ;
  `tests/unit/collab-doc-contrats.test.ts` l. 109, `REPLAY_ONLY_METHODS` compte une méthode de plus
  (`toHaveLength(3 + RECORD_METHODS.length)` ou `toContain('report.record')` ajouté à côté de `imports.apply`), et l'essai
  « les équivalences du catalogue ne désignent que des méthodes existantes ; seules les méthodes de rejeu en ont » (liste
  attendue) reçoit `'report.record'`.
- **BAO-7-D11** — `tests/integration/sync-dossier-recuperation.test.ts`, essai « (20 bis) » (l. 862 et suivantes) : recette de
  `report.update` (classée `update('weatherNote')`). Dans la préparation : `const point = await a.call('report.create', {
  projectId: s.alpha, reportDate: '2026-11-19', weather: 'good', weatherNote: 'Note initiale' });` ; dans `recipes` :
  `'report.update': () => ({ id: point.id, rev: rev('progress_reports', point.id), weather: 'bad', weatherNote: 'Note
  changée' }),`. L'événement porte les clés `weather` et `weatherNote` (essai `bao-7-points`).
- **BAO-7-D12** — encart `reports` dans `MODULE_DASHBOARD_CARDS` (`anyMethod`) : `tests/unit/dashboard.test.ts` l. 47-61,
  libellé `'Météo du projet'` à ajouter après `'Documents à examiner'` dans la composition par défaut ; l. 64 la tranche
  `.slice(6, 10)` devient `['decisions', 'module:risks', 'module:documents', 'module:reports']` (ou `.slice(6, 11)` avec
  `'alertes'` en fin) ; l. 101, message « encarts disponibles : risks, finance, documents, reports ». Les listes d'encarts de
  `tests/e2e/cockpit.spec.ts` et `tests/e2e/dashboard.spec.ts` n'ont pas été lancées par cette session (e2e : seulement les
  trois de BAO-7) ; à relancer à l'intégration.
- **BAO-7-D4 (confirmée, lignes exactes)** — `tests/integration/communications.test.ts` l. 123 (titre « les seize
  standards »), l. 126 `toHaveLength(17)`, l. 133 `toHaveLength(17)` ; `tests/unit/communications.test.ts` l. 189-209 : clé
  `'rapport_comite'` en fin de la liste exacte (après `'remerciements'`, l. 206), `.size).toBe(17)` l. 208 et 209 ;
  `src/core/communications/library.ts` l. 5 : « Dix-sept communications : … puis le rapport d'avancement ou de comité de
  BAO-7 ».
- **BAO-7-D13** — guide `docs/guide/07-portefeuille.md` : paragraphe « Météo » non écrit (colonne non livrée, D5) ; à écrire
  avec la colonne.

- **BAO-7-D14 (relance D-267, constat n1)** — `tests/integration/bao-16-tableau-de-bord.test.ts` (fichier de BAO-16, non attribué
  à BAO-7) fige l'ancien défaut : l. 530 et l. 559, `toEqual([[WEATHER_CARD_EMPTY]])` pour un fichier où la section `weather`
  n'est pas lue, à remplacer par `toEqual([[WEATHER_CARD_UNREAD]])` (import l. 21 : ajouter `WEATHER_CARD_UNREAD`) ; titres des
  deux essais l. 516 et l. 551 : « la phrase de l’écran » (partie « section non demandée » / « phrase de l’écran ») devient « la phrase « non lu » ». La l. 518 (section lue, aucun
  point) reste `WEATHER_CARD_EMPTY`. Rouge sans elle : `Tests 2 failed | 32 passed (34)`, reçu « Votre compte ne lit pas la
  météo de ce projet. » au lieu de « Aucun point d'avancement. » (c'est la correction demandée).

Hors BAO-7 (constaté, non corrigé) : `tests/unit/one-wasm-component.test.ts`, `one-wasm-parity.test.ts`,
`tests/integration/documents-one.test.ts`, `tests/integration/formats-pieces.test.ts`, `tests/unit/formats-pieces.test.ts`,
`tests/unit/formats-matrix.test.ts` échouent dans ce conteneur faute du composant OneNote préparé (`build/one/…/manifest.json`
absent, « Le lecteur OneNote facultatif est absent ») : sans lien avec ce chantier.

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

- **BAO-7-D15 (étape 3, D-274)** — emplacement de `PortfolioWeather.tsx` : la fiche le place dans `src/renderer/features/reports/`, mais
  `npm run lint:boundaries` refuse « le module d’interface « portfolio » ne peut pas importer « reports » »
  (`scripts/check-boundaries.mjs` l. 122-126 ; aucun point d'extension du portefeuille dans `src/renderer/features/types.ts`, zone
  COORD). **Choix prudent appliqué, à confirmer** : fichier nouveau de BAO-7 `src/renderer/features/portfolio/PortfolioWeather.tsx`,
  qui n'importe que le noyau, `api`, `components` et `shell` (la pastille de météo y est écrite depuis `WEATHER_DISPLAY` du noyau,
  mêmes classes que `WeatherTag`). À inscrire au registre (titulaire BAO-7) ou à remplacer par un point d'extension
  « colonnes du portefeuille » si la coordination le préfère.
- **BAO-7-D16 (étape 3, D-274, plus tard, choix de la coordination)** — à BAO-16 : colonne « Météo » dans l'export du portefeuille
  (`portfolio-print.ts`), mêmes mots qu'à l'écran (`weatherText` du noyau, « — » sans point ou non lu), lecture par
  `report.latestByProject` sous les droits du compte.

## Demandes reçues

Recopiées par la coordination (P-9) le 2026-11-20. *(Orchestrateur, moment A, D-265, après relecture.)*

- **BAO-16-R2 (de BAO-16, relance D-264/D-265)** — « Météo du projet » entre dans l'export du tableau de bord à l'**étape E3 de
  BAO-16** (lecture `report.latest` sous les droits, tableau dans `src/core/documents/dashboard-print.ts`, fichier de BAO-16). Demande
  à BAO-7 : fournir dans le noyau le texte de la météo que montre l'encart (aujourd'hui `WeatherTag`, écran,
  `src/renderer/features/reports/ReportsCockpitCard.tsx` l. 12), pour une seule règle (CH-12) ; à défaut, la coordination accorde
  à BAO-7 un passage borné sur `dashboard-print.ts`. Source : `docs/chantiers/BAO-16-EXPORTS-IMPRESSION.md`, « Demandes au
  coordinateur ».
  - **Réponse de BAO-7 (2026-11-20, session BAO-16-R2)** : faite dans le noyau, **aucun passage sur `dashboard-print.ts`
    n'est nécessaire**. À lire par BAO-16 (E3) : `weatherCardText(report | null)` et `WEATHER_CARD_EMPTY`,
    `src/core/reports/weather.ts` (exportés par `src/core/reports`). Entrée : le `report` de `report.latest` (ou `null`
    sans point). Sortie : `{ kind: 'empty', lines: ['Aucun point d’avancement.'] }`, ou `{ kind: 'point', level, symbol,
    label, weather: '⛅ À surveiller', point: 'Point du 19/11/2026 · Camille', note: string | null, lines }` ; `lines` est
    exactement le texte de l'encart, ligne par ligne, dans l'ordre de l'écran (météo, point, commentaire s'il n'est pas vide).
    L'encart (`ReportsCockpitCard.tsx`) rend désormais ces valeurs ; même rendu (essais de l'écran et e2e verts).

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
2026-11-19 — session BAO-7 (branche `claude/bao-7-meteo-rapport`, partie de `claude/scr-integration` à `9f965d0`). Contrôle
des chevauchements (`check-overlaps.mjs --statique --chantier BAO-7`) au lancement et à la fin : aucun chevauchement (seul
signe : UC-21 partagé sans découpage au registre, déjà connu). SONDAGES n'est pas intégré sur la base : mes lignes des
fichiers partagés sont posées après celles de RES-PERS (`peopleModule`, `peopleFeature`, `people`), comme prévu par la fiche.

**UC** : UC-15 (encart « Météo », points datés, rapport), UC-29 en partie (rapport et diaporama de comité tirés des données
réelles), UC-21 en partie (lecture serveur de la météo des projets ; colonne non livrée). Aucun UC clos.

**Étapes livrées (une par commit, chacune vérifiée puis poussée seule)**
- `0ece8f8` étape 1 — météo et points d'avancement : noyau `src/core/reports/{weather,snapshot}.ts` ; contrat
  `src/core/contracts/api/reports.ts` ; module `src/backend/modules/reports/**` (table répliquée `progress_reports`, migration
  unique `reports.0001_init` avec les colonnes de l'étape 2, `baseline_id` et `budget` compris) ; écrans
  `src/renderer/features/reports/**` (encart « Météo du projet », onglet « Points d'avancement » du groupe Pilotage).
- `1d2a1e5` étape 2 — rapport : `src/core/reports/{since,report-values,word}.ts` ; quatre variables et le texte fourni
  `rapport_comite` (passages bornés) ; `report.latest` rend les valeurs du serveur ; `report.exportWord` ; boutons « Préparer
  le rapport » et « Exporter en Word ». PDF (étape 2 b) : non fait, attend BAO-16 (D3).
- `3d91586` étape 3, partie serveur — `report.latestByProject`. **Colonne « Météo » de `IndicatorsPanel.tsx` non livrée** :
  le rappel `onShownChange` de BAO-16 n'est pas intégré et l'accord de la coordination (D5) n'est pas donné ; fichier non
  touché.
- `434a3c2` étape 4 — diaporama : `src/core/presentations/deck-build.ts`, `src/core/reports/deck.ts`, `report.exportDeck`,
  bouton « Exporter le diaporama ».

**Choix faits (propositions, réversibles)**
- Météo sur le point d'avancement (D1, proposition appliquée) : aucun changement du contrat `Project`.
- Cliché : `snapshotItems` des références **repris** (CH-12 : même filtre des supprimés, même échéance `roleDate('due','date')`)
  puis réduit à identifiant, référence, titre, type, catégorie d'état (`stateCategory`) et échéance ; `fields`, phase et clé
  d'état retirés. `compareBaseline` n'est pas appelé sur un cliché (le « fait depuis » a sa propre comparaison pure).
- Lecture sous les droits du lecteur : `items.list` par `ctx.app.call`, après une décision **à blanc** (sans trace) de
  `items.list` sur le projet, sinon type par type (`typeKeys` des types lus). Limite écrite : un lecteur dont la seule lecture
  est sous règle (« @moi ») ne peut pas appeler `items.list` : aucun élément du cliché ne lui est rendu (côté prudent).
- Droits : groupe `projects` ; `project()` pour `list`, `latest`, `create`, `exportWord`, `exportDeck` ; `moduleEntity()`
  (crochet `reports/access.ts`) pour `get`, `update`, `remove` ; `report.record` écriture, `equivalentTo: 'report.create'` ;
  `report.latestByProject` lecture d'espace `anyScope`, résultat réduit par le service (décision à blanc par projet).
- Concurrence : `report.update` exige la révision lue (`rev`, `CONFLICT` sinon) : la seconde mise à jour concurrente est
  refusée au point (`refused: 1`), le point et le premier poste restent identiques.
- Historique : actions communes `created`, `updated` (changements par clé `weather`, `weatherNote`), `deleted` ; résumé =
  date et mot de la météo, jamais le commentaire (leçon L1). Genre `report` : libellés demandés (D8).
- Encart : trait `milestone` (« Jalon (prochain jalon du tableau de bord) ») avec `anyMethod: true` : la météo relève du
  suivi d'avancement et des échéances, comme le prochain jalon ; avec `anyMethod`, l'encart est offert à toute méthode et le
  trait ne sert qu'à la cohérence du catalogue.
- Onglet plutôt que panneau : l'encart y mène par `showTab('reports')`, sans état de fenêtre à tenir.
- Prochaines échéances : `{{prochaine_action}}` et `{{prochaine_reunion}}` existantes ; pas de cinquième variable.
- Écarts : lignes tirées de `baselines.compare` (dates et jalons, éléments lus seulement) et des totaux du budget **lus au
  jour du point** (stockés sur le point si le créateur lisait `finance.budget`) ; aucun calcul nouveau. Sections lues
  seulement si demandées par l'écran (`permissionFor`) **et** permises au serveur (décision à blanc).
- Fichier Word : texte rendu par `renderCommunication` (format texte ; intertitres marqués d'un caractère d'usage privé avant
  le rendu puis rendus en titres), blocs `parseBlocks` → `LibraryBlock` (`toLibraryBlocks`, puce = « • »), paquet
  `documentXmlOf`/`minimalPackageParts` + `ZipWriter`, destination `prepareExportTarget`/`writeExportFile`. Copie du projet du
  texte `rapport_comite` si elle existe (la plus récente non archivée), sinon le texte fourni.
- Diaporama : paquet neutre (masque, mise en page vide, `ppt/theme/theme1.xml` référencé par le masque et la présentation),
  Arial, 16:9, titre + puces + tableau bordé ; listes de plus de 10 lignes continuées « (suite) » ; aucun repère FMT-PPTX.

**Fichiers partagés (ajouts seulement)** : `src/backend/modules/registry.ts` (import et `reportsModule,` après
`peopleModule`) ; `src/renderer/features/registry.ts` (import et `reportsFeature,` après `peopleFeature`) ;
`src/core/contracts/api/index.ts` (import après `people`, `& ReportsApi` au bout de la ligne `ApiSpec`, `report: reportParams,`
avec commentaire après `assistantFill`, `reportParams` et `ReportsApi` au bout des deux lignes d'export : trois lignes
existantes prolongées) ; `src/core/access/catalog.ts` (bloc BAO-7 après `'communications.copy'`, onze méthodes) ;
`src/backend/modules/sync/recovery-fields.ts` (bloc après `'communications.archive'` : `report.create` et `report.record`
`create('weatherNote')`, `report.update` `update('weatherNote')`, `report.remove` `none()` ; jamais `whole`) ;
`tests/integration/f3b-garde-inventaire.test.ts` (bloc après CONN-M365 : `MODULE_DIR.report`, `BY_SERVICE.report`) ;
`docs/guide/04-projets-vues.md` (section « Météo et points d'avancement » en fin du « Tableau de bord », deux paragraphes
étapes 1 et 4) ; `docs/guide/15-communications.md` (section « Rapport d'avancement ou de comité », étape 2).
**Passages bornés** : `src/core/domain/dashboard.ts` (entrée `reports` en fin) ; `src/core/communications/model.ts` (quatre
entrées en fin) ; `src/core/communications/context.ts` (type `ContextReport` en tête, champ `report?` en fin d'entrée, quatre
valeurs en fin de l'objet) ; `src/core/communications/library.ts` (entrée en fin, seule la ligne `},];` touchée ; en-tête l. 5
non corrigé : D4) ; `src/renderer/features/communications/data.ts` (lecture `report.latest` par `callIfAllowed` après droits
lus par `permissionFor`, `report` passé au contexte, tableau de dépendances prolongé ; la ligne d'import de
`components/permissions` est prolongée de `callIfAllowed, permissionFor`) ; `src/core/contracts/capture.ts` (`'report.record',`
en fin de `REPLAY_ONLY_METHODS`, avec commentaire). **Non touchés** : `CommunicationsTab.tsx` (D6 en attente : l'onglet
s'ouvre, la personne choisit le texte), `IndicatorsPanel.tsx` (D5), `anonymize.ts` (D2), `src/core/documents/library.ts`.

**Vérifications exécutées (sorties gardées dans le bloc-notes de la session)**
- Rouges d'abord : `tests/unit/bao-7-meteo.test.ts` (module absent) ; `bao-7-depuis` et `bao-7-variables` (11 rouges avant
  l'implémentation de l'étape 2 ; l'essai d'octet des seize textes était vert avant, comme attendu) ; `bao-7-diaporama` (unité :
  module absent ; intégration : « Opération inconnue : report.exportDeck ») et `bao-7-portefeuille` (« Opération inconnue :
  report.latestByProject »). Limite : les essais d'intégration de l'étape 1 (`bao-7-points`, `bao-7-droits`,
  `bao-7-deux-postes`) ont été écrits après le module ; leur sens est prouvé par les mutations ci-dessous.
- Verts : `npx vitest run` des 11 fichiers `bao-7-*` (unité, écrans, intégration) et des inventaires touchés
  (`f3b-garde-inventaire`, `recovery-fields-inventory`, `recovery-fields-ecrans`, `connectors-portees`,
  `presets-sans-assistant`, `communications-deux-postes`, `ui-sombre-couleurs`, `aud-8-journal-actions`) : 23 fichiers,
  555 essais verts, 1 ignoré (préexistant, `migrations-frozen`), 5 rouges attendus (D4, D7, D12).
- `npm run typecheck` et `npm run lint:boundaries` : verts à chaque étape.
- e2e (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : `bao-7-meteo.spec.ts`
  (créer un point, météo au tableau de bord, thème sombre sans texte de l'encart sous AA, compte en lecture seule sans bouton
  d'écriture et sans `access.denied`), `bao-7-rapport.spec.ts` (Word écrit et relu ; « Préparer le rapport » ouvre
  Communications, aperçu du texte fourni avec météo et fait depuis), `bao-7-diaporama.spec.ts` (diaporama écrit, relu, aucun
  repère, aucun contenu actif, **converti en PDF par LibreOffice installé dans ce conteneur**) : 3 sur 3 verts.
- Mutations (une à la fois, source restaurée) : 15 tuées — cliché non filtré pour le lecteur ; sans contrôle de révision ;
  sans journalisation sous `report.record` ; champs gardés dans le cliché ; « terminé » sans état précédent ; fait depuis sur
  le cliché non filtré ; `fait_depuis` vide au lieu d'absent ; copie du projet ignorée ; latestByProject sans décision de
  lecture, sans écart des projets inconnus, avec le plus ancien point ; diaporama sans échappement, sans pagination, masque
  sans thème, météo sans commentaire.
- Suite complète (un seul vitest) après l'étape 1 : 1658 fichiers, 30 rouges dans 15 fichiers ; après l'étape 2 : 1661
  fichiers, 31 rouges dans 16 fichiers. Rouges dus à BAO-7, tous en demande : D4, D7, D8, D9, D10, D11, D12. Les autres
  (OneNote, six fichiers) sont propres au conteneur (composant absent), sans lien.

**Limites** : PDF du rapport non fait (D3) ; colonne « Météo » du portefeuille non faite (D5) ; ouverture de Communications
sur le texte non faite (D6) ; classement des colonnes pour l'export anonymisé à faire par SAV-ANON-COURRIELS (D2) ; écarts de
dates comparés à l'état actuel (pas à l'état du jour du point) ; dans les fichiers, jours de retard comptés du lundi au
vendredi (calendrier de l'équipe non lu par le serveur) ; réplication prouvée en processus (deux postes et un point réels),
pas sur des postes physiques ; diaporama ouvert par LibreOffice, pas par PowerPoint ; lecteur sous seule règle « @moi » : cliché
vide.

**Décisions ouvertes** : Questions 1 à 3 au propriétaire (niveaux et mots de la météo, texte fourni, diaporama neutre) ;
D1 (où vit la météo) à confirmer par la coordination ; D5 (accord sur `IndicatorsPanel.tsx`).
2026-11-19 — relecture indépendante du code (agent séparé, lecture seule de `git diff 9f965d0..HEAD -- src tests`, aucun essai
lancé par lui). Trois constats, vérifiés dans le code puis corrigés :
- **Majeur — fuite par `report.get`** : la référence (`baselineId`) et les totaux du budget du point étaient rendus à tout
  lecteur du projet. Corrigé : rendus seulement si le lecteur lit `baselines.list` / `finance.budget` (décision à blanc).
  Essai : `bao-7-droits` (« la référence et les totaux du budget … ») ; mutation tuée.
- **Majeur — opération trop grosse** : un `report.record` de plus de 4 Mo (5 000 éléments aux titres longs) restait sur le
  poste auteur sans message (`too-large` du module `sync`). Corrigé : en équipe journalisée, refus `VALIDATION` expliqué avant
  toute écriture (même borne et même règle que les références) ; rejeu revérifié. Essai : `bao-7-diaporama` (unité,
  `reportRecordBytes`). Limite : la borne n'est pas essayée sur une chaîne réelle à deux postes (construction de plus de 4 Mo
  jugée trop lourde pour l'essai) ; elle reprend le chemin de `baselines.ts`.
- **Mineur — diaporama coupé** : au-delà de 200 diapositives, les dernières parties disparaissaient. Corrigé : listes et
  tableau des retards bornés à 40 lignes avec « … et N autres (liste complète dans le rapport Word) ». Essai : `bao-7-diaporama`
  (3 000 lignes : la dernière partie reste présente) ; mutation tuée.
Hypothèse non vérifiée, signalée par la relecture : le paquet n'a ni `presProps.xml`, ni `viewProps.xml`, ni
`tableStyles.xml` (parties facultatives d'OOXML) ; ouverture dans PowerPoint réel à essayer (LibreOffice l'ouvre).
Vérifications après correction : `npm run typecheck`, `npm run lint:boundaries` verts ; six fichiers `bao-7-*` (25 essais) verts.

### Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante (« à corriger »)

Partie de `claude/bao-7-meteo-rapport` à `d596b8c`. Contrôle des chevauchements (`check-overlaps.mjs --statique --chantier
BAO-7`) au début et à la fin : « aucun chevauchement trouvé » (seul signe : UC-21 partagé sans découpage, déjà connu). Le
conteneur étant neuf, `npm ci` a d'abord été lancé (sans lui, `tsc` échoue sur l'absence de `@types/node`, sans lien).
Sorties gardées dans le bloc-notes de la session. Aucun fichier hors de la fiche touché ; seuls changements dans des
fichiers partagés ou bornés : `context.ts` (mon type `ContextReport`, ligne `since` ajoutée par BAO-7 : `string[] | null`),
`docs/guide/04-projets-vues.md` et `15-communications.md` (mes sections).

- **0. Vérification de types rouge** — fait. Rouge gardé : `tests/unit/bao-7-diaporama.test.ts(109,18): error TS2352` ; corrigé
  `tests/unit/bao-7-diaporama.test.ts:109` (`as { items: readonly string[] }`) ; `npm run typecheck` vert.
- **1. « Fait depuis » et portées différentes** — fait. Le point garde la **portée lue par son créateur** (types lus, `null` :
  tout le projet) : paramètre `snapshotScope` de `report.record` (`src/core/contracts/api/reports.ts:139`, `:174`), stocké
  avec le cliché dans la colonne `snapshot` sous la forme `{ scope, items }` (`service.ts:465`) ; **migration inchangée**
  (empreinte de D7 toujours valable). Relu par `storedSnapshot` (`service.ts:103`) ; un point de l'ancienne forme (tableau
  seul, branche avant la relance) prend une portée vide (rien de comparable, côté prudent). `readableItems` rend aussi la
  portée du compte (`service.ts:164`), passée au cliché (`service.ts:401`) et à la lecture (`service.ts:287`).
  `sinceLastReport` ne compare que l'**intersection** des portées des deux points et du lecteur (`since.ts:29`, `:46`) ;
  aucune portée commune : `lines: null` (`since.ts:47`), variable « à compléter » (texte, Word, diaporama) ; portées
  différentes : ligne de limite (`PARTIAL_NOTE`, `since.ts:80`) ou phrase vide « … parmi les éléments comparables (les deux
  points n’ont pas été pris avec les mêmes droits) ». Type `since: string[] | null` dans le contrat et `context.ts:20`.
  Rouge gardé (essai deux comptes, `bao-7-droits`) : `- [] + [ "Nouveau : D-1 — Décision confidentielle" ]` et
  `expected [] to be null` ; vert ensuite. Essais : `tests/integration/bao-7-droits.test.ts:103` (Bea, type « action »
  seulement, fait le point 1, Camille le point 2 : ni « Nouveau : » au rapport, ni au `.docx`, ni au `.pptx` ; vrai
  changement dans la portée commune dit ; lecteur « @moi » : `null`, aucun `access.denied`) ;
  `tests/unit/bao-7-depuis.test.ts:53` (quatre essais purs). Mutations tuées (3) : intersection ignorée (3 rouges sur 15) ;
  portée non stockée (1 rouge sur 6) ; portée du lecteur ignorée (1 rouge sur 6).
- **2. « Préparer le rapport » sur le point le plus récent seulement** — fait, `src/renderer/features/reports/ReportsTab.tsx:214`
  (`index === 0`, même ordre que `report.latest`). D6 reste en attente. Rouge gardé (deux points) : `expected 2 to be 1` ;
  vert : `tests/unit-web/bao-7-meteo-ecrans.test.ts:83` (un seul bouton, celui du 19/11/2026).
- **3. Mineurs** :
  - lecteur sous seule règle « @moi » : « fait depuis » vaut `null` → « à compléter » (même correction que 1, portée du
    lecteur vide) ; essai `bao-7-droits.test.ts:103` (second essai).
  - caractère `MARK` : `validateReportInput` retire U+E000 du commentaire (`src/core/reports/weather.ts:37`) ; et toute valeur
    rendue (commentaire, titre d'élément, risque, objet) en est purgée avant le rendu Word (`unmarkedContext`,
    `src/core/reports/word.ts:15`, `:40`). Rouges gardés : deux essais `tests/unit/bao-7-meteo.test.ts:73` (le premier :
    « expected { ok: true, value: { …(3) } } to deeply equal … », le second : le texte rendu contenait encore U+E000) ; verts ensuite.
  - garde « trop gros » du service : essai `tests/integration/bao-7-deux-postes.test.ts:131` sur la chaîne réelle (poste A en
    équipe journalisée, 2 200 éléments aux titres de 1 000 « é » écrits directement) : `VALIDATION`, message en français,
    aucune ligne, aucune opération `report.*` journalisée, aucun événement. L'essai a été écrit après la garde : son sens est
    prouvé en retirant la garde (`service.ts:404-407`) : « expected null to match object { code: 'VALIDATION' } », puis vert
    garde rétablie.
  - guide 04 : « son auteur » remplacé par « la dernière personne qui l’a modifié (à défaut, celle qui l’a fait) »
    (`docs/guide/04-projets-vues.md:1023`, l'encart montre `updatedBy`) ; ajouts sur la comparaison partielle (l. 1036-1038) et
    sur « Préparer le rapport » au point le plus récent (l. 1043 ; `docs/guide/15-communications.md:85`).
  - **le diaporama n'a jamais été ouvert dans PowerPoint** : seulement relu par le lecteur du produit et converti par
    LibreOffice (installé dans ce conteneur, `/usr/bin/soffice`). Ouverture dans PowerPoint réel : à faire par un humain.
- **4. Rejeux après corrections** (décomptes recopiés de la sortie) :
  - `npm run typecheck` : vert ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - `npx vitest run tests/integration/bao-7-deux-postes.test.ts` : `Test Files 1 passed (1)`, `Tests 2 passed (2)`.
  - `npx vitest run` des 11 fichiers `bao-7-*` (unité, écrans, intégration) : `Test Files 11 passed (11)`, `Tests 61 passed (61)`.
  - `npx vitest run` des `bao-7-*` et des inventaires et voisins (`f3b-garde-inventaire`, `recovery-fields-inventory`,
    `recovery-fields-ecrans`, `connectors-portees`, `presets-sans-assistant`, `communications-deux-postes`,
    `ui-sombre-couleurs`, `communications` unité et intégration) : `Test Files 2 failed | 18 passed (20)`,
    `Tests 2 failed | 401 passed (403)` ; les deux rouges sont ceux, connus, de D4 (seize textes,
    `tests/unit/communications.test.ts:190`, `tests/integration/communications.test.ts:126`).
  - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-meteo.spec.ts
    tests/e2e/bao-7-rapport.spec.ts tests/e2e/bao-7-diaporama.spec.ts` : `3 passed (10.7s)`.
  - Suite complète non relancée dans cette relance.

**Limites** : la portée est le **type** d'élément ; une restriction plus fine à l'intérieur d'un type lu n'est pas gardée
(le lecteur reste filtré élément par élément) ; points de l'ancienne forme : « fait depuis » à compléter. Non fait
(orchestrateur) : D1 à D13, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`.
- 2026-11-20 — **Demande reçue** recopiée par la coordination (P-9, relances D-264/D-265) : section « Demandes reçues ». *(Orchestrateur, moment A, D-265, après relecture.)*

### Demande reçue BAO-16-R2 (2026-11-20) — texte de la météo de l'encart fourni par le noyau

Partie de `claude/scr-integration` à `a992ee74`. Seule cette demande : étapes 2 b (PDF) et 3 (colonne du portefeuille) non
lancées.

- **UC servis** : UC-15 (encart « Météo du projet », règle unique pour l'écran et l'export du tableau de bord, CH-12). Aucun UC
  clos.
- **Fichiers modifiés (tous attribués)** : `src/core/reports/weather.ts` (ajout de `WEATHER_CARD_EMPTY`, `WeatherCardSource`,
  `WeatherCardText`, `weatherCardText` ; pur, n'emploie que `weatherText`, `WEATHER_DISPLAY` et `formatDateFr` existants) ;
  `src/renderer/features/reports/ReportsCockpitCard.tsx` (l'encart rend `weatherCardText`, plus de texte écrit à l'écran) ;
  `src/renderer/features/reports/Weather.tsx` (commentaire d'en-tête seulement) ; `tests/unit/bao-7-meteo.test.ts`
  (quatre essais de la règle) ; `tests/unit-web/bao-7-meteo-ecrans.test.ts` (trois essais : les lignes de l'encart rendu
  sont celles de l'aide, avec point, sans commentaire, sans point) ; cette fiche. Aucun fichier partagé, aucun contrat,
  aucun passage borné touché ; aucun fichier nouveau qui lit ou écrit (gardes statiques t4/t5/f1a/f3 non concernées).
- **Rouge d'abord** : `npx vitest run tests/unit/bao-7-meteo.test.ts tests/unit-web/bao-7-meteo-ecrans.test.ts` avant
  l'aide : `Test Files 2 failed (2)`, `Tests 7 failed | 15 passed (22)` (`WEATHER_CARD_EMPTY` indéfini, `weatherCardText`
  absent).
- **Vert** : même commande : `Tests 22 passed (22)`. `npx vitest run` des `bao-7-*` (unité, écrans, intégration) et de
  `tests/unit/onglets-projet-garde.test.ts` : `Test Files 12 passed (12)`, `Tests 77 passed (77)`. `npm run typecheck` :
  sans erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-meteo.spec.ts` : `1 passed (7.2s)`.
- **Mutations tuées (5)** : commentaire retiré de `lines` (2 rouges) ; séparateur « · » changé (2) ; phrase de l'encart vide
  écrite en dur à l'écran (2) ; écran qui écrit la date brute au lieu de la règle (3) ; commentaire vide rendu non nul (2).
- **Limites** : la règle porte le texte de l'encart (météo, point, commentaire) ; la mise en page du tableau dans le fichier
  reste à BAO-16 (E3). `point` contient le nom du dernier auteur (`updatedBy`), comme l'encart. Suite complète non relancée.
- **Demandes / questions** : aucune nouvelle. Guide non modifié (rien ne change pour la personne).
- 2026-11-20 — **Annonce de BAO-9 (règle P-6, relance D-264/D-265, étape R-2)** : la demande BAO-7-D6 n'étant pas livrée
  (aucun changement de `CommunicationsTab.tsx` sur `claude/bao-7-meteo-rapport`), BAO-9 passe d'abord sur
  `src/renderer/features/communications/CommunicationsTab.tsx`, à des endroits distincts : une ligne d'import (après celle de
  `SendByMail`) et une section « Phrase d'envoi du compte rendu (projet) » placée après `</section>` de `comm-main`, avant la
  fermeture de `<div className="comm">` (bloc `send-mail-phrase-row`, toute la largeur). Ni l'en-tête, ni la rangée de « Copier »,
  ni l'ouverture de l'onglet sur un texte (D6) ne sont touchés. Branche `claude/bao-9-envoi-courriel`.
- 2026-11-22 — **Relance D-267 (moment A, ORCH), constat n1** : branche `claude/bao-7-meteo-rapport`, partie de
  `claude/scr-integration` à `0e4d750`. Seule cette section.
  - **UC servis** : UC-15 (encart « Météo du projet » et son export). Aucun UC clos.
  - **Fait, point par point** : (1) `src/core/reports/weather.ts` : `WEATHER_CARD_UNREAD = 'Votre compte ne lit pas la météo de
    ce projet.'`, variante `{ kind: 'unread', lines: [WEATHER_CARD_UNREAD] }` de `WeatherCardText`, rendue par
    `weatherCardText('unread')` (valeur à part, choix de la session) ; « vide » et « point » inchangés. (2)
    `ReportsCockpitCard.tsx` : lecture `loadWeatherCard(projectId)` qui décide « non lu » **avant** l'appel par
    `permissionFor('report.latest', projectId)` (≠ `'yes'`, `partial` compris → `{ read: false }`, aucun appel) ; sinon
    `{ read: true, latest }` par `callIfAllowed` (`null` : aucun point). L'encart rend la phrase de la règle du noyau ; le
    bouton « Points d'avancement » n'est montré qu'une fois la lecture permise. (3) `dashboard-print.ts`, `weatherTable`
    seulement (passage borné CH-153) : `undefined` (section non lue) → `weatherCardText('unread')` ; `null` → « Aucun point
    d'avancement. ».
  - **Fichiers** : `src/core/reports/weather.ts` (l. 25-69, plage attribuée l. 25-58 allongée par les lignes ajoutées), `src/renderer/features/reports/ReportsCockpitCard.tsx`,
    `src/core/documents/dashboard-print.ts` (`weatherTable` et son commentaire), `tests/unit/bao-7-meteo.test.ts` (1 essai),
    `tests/unit-web/bao-7-meteo-ecrans.test.ts` (données `{ read: true, … }`, 1 essai « non lu »),
    `tests/unit-web/bao-7-meteo-non-lu.test.ts` (nouveau : lecture d'après le droit, phrase venue du noyau),
    `tests/unit/bao-16-meteo-marches.test.ts` (passage CH-153), `tests/e2e/bao-7-meteo.spec.ts` (compte « Bob » en équipe :
    `projects.get` + groupe `items`, sans le groupe des points), cette fiche.
  - **Écart à signaler** : dans `bao-16-meteo-marches.test.ts`, l'essai existant « aucun point, ou compte qui ne lit pas les
    points » affirmait `doc(base)` (section non lue) = « Aucun point d'avancement. », c'est-à-dire le défaut : il est scindé en
    « aucun point » (inchangé) et « section non lue » (nouveau, « non lu »). Ce n'est donc pas un pur ajout.
  - **Rouge d'abord** : `npx vitest run tests/unit/bao-7-meteo.test.ts tests/unit/bao-16-meteo-marches.test.ts
    tests/unit-web/bao-7-meteo-ecrans.test.ts tests/unit-web/bao-7-meteo-non-lu.test.ts` : `Test Files 4 failed (4)`,
    `Tests 8 failed | 33 passed (41)`. e2e sur l'ancien encart (fichier remis à `0e4d750`, reconstruit) : `1 failed`,
    « Expected substring: "Votre compte ne lit pas la météo de ce projet." Received string: "Météo du projetAucun point
    d’avancement.Points d’avancement" » (l. 123).
  - **Vert** : même commande : `Tests 41 passed (41)`. `npx vitest run tests/unit/bao-7-*.test.ts tests/unit-web/bao-7-*.test.ts
    tests/unit/bao-16-meteo-marches.test.ts` : `Test Files 7 passed (7)`, `Tests 64 passed (64)`. `npm run typecheck` : sans
    erreur. `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-meteo.spec.ts` : `1 passed (5.6s)`.
  - **Intégration `bao-16-tableau-de-bord` rejouée** : `Tests 2 failed | 32 passed (34)` — l. 530 et 559 figent l'ancien
    « Aucun point d'avancement. » pour une section non lue ; reçu « Votre compte ne lit pas la météo de ce projet. ». Fichier
    de BAO-16 non touché : demande **BAO-7-D14**.
  - **Mutations tuées (4)** : (1) décision « non lu » retirée (le `null` de l'appel devient « aucun point ») : 3 rouges ; (2)
    `weatherCardText(src ?? null)` dans l'export : 1 rouge ; (3) phrase « non lu » écrite en dur à l'écran : 1 rouge (la
    règle du noyau est remplacée dans l'essai) ; (4) bouton « Points d'avancement » toujours montré : 2 rouges.
  - **Limites** : si le droit change entre `permissionFor` et l'appel, `callIfAllowed` rend `null`, lu « aucun point »
    (fenêtre très courte, réparée au rechargement suivant). Pendant le chargement, le bouton n'est pas montré. L'export du
    tableau de bord n'est pas rejoué en e2e (couvert par l'essai unitaire et l'intégration). Suite complète non relancée.
    `npm ci` lancé (modules absents du conteneur ; lockfile inchangé, aucune dépendance nouvelle).
  - **Demandes / questions** : BAO-7-D14 ci-dessus. Aucune question au propriétaire.

- 2026-11-23 — **annonce P-6 (D-269 et D-270, moment A, ORCH)** : passage borné **CH-169** de BAO-8 (étape 4, sous-étape 4a) sur
  `src/renderer/features/portfolio/IndicatorsPanel.tsx`, où BAO-7 a un accord pour sa colonne « Météo » : dans la cellule du budget
  seulement (l. 245-259), une marque « Dépassement à expliquer » (classe `portfolio-flag-warning`) quand une alerte du budget est
  reconnue par `isPaidOverrunAlert` (D-270, réponse 11). Aucune autre ligne ; la colonne « Météo » n'est pas touchée. *(Orchestrateur, moment A, D-269 et D-270.)*
  Reprise (contre-relecture) : la marque est reconnue par la donnée `PortfolioBudget.paidOverrunToExplain` (`b.paidOverrunToExplain`),
  jamais par le texte des alertes ; elle n'est livrée qu'avec CH-171 (filtre du portefeuille, coordination). *(Orchestrateur, moment A, D-269 et D-270.)*
- 2026-11-23 — **Annonce P-6 de la session COORD-FUITES-D268 (relance 3, point D9 ; passage borné CH-189)**. Sur consigne d'ORCH
  (règle des fuites de D-267, choix de la coordination), la branche `claude/coord-fuites-d268` modifie
  `src/backend/modules/reports/service.ts` en **deux lignes** et y ajoute une aide privée : les totaux du budget gardés avec un
  point (`full()`, rendus par `report.get`) et la ligne d'écart du budget (`contextOf`, lue par `report.latest`, l'export Word et
  le diaporama) ne sont plus rendus qu'à un compte qui lit **tout le projet** (`readsStoredBudget` : `finance.budget` **et**
  `items.list` accordés sur le projet, décisions à blanc). Avant, « Lire le budget » suffisait : un lecteur partiel du budget
  relisait les totaux du projet entier pris par le créateur du point. Rien d'autre du fichier ne change ; aucun contrat ni forme
  de réponse ne change (`budget: null` et `gaps` sans ligne de budget existaient déjà). Essais :
  `tests/integration/coord-d268-relance2-budget.test.ts` (« D9 »). Conséquence pour l'écran : la section « budget » demandée par
  `ReportsTab.tsx` reste vide pour un lecteur partiel. *(Session COORD-FUITES-D268, relance 3.)*
- 2026-11-23 — **Annonce P-6 de la session COORD-FUITES-D268 (relance 4, point m6 ; passage borné CH-201)**. Sur consigne d'ORCH
  (relecture de la relance 2, m6), deux fichiers de BAO-7 sont modifiés sur la branche `claude/coord-fuites-d268`, et seulement
  ceci : (1) `src/core/reports/report-values.ts` — `budgetGapLine` reçoit un troisième paramètre facultatif `authorPartial` ;
  vrai, la ligne devient « Budget au JJ/MM/AAAA (lignes que lisait l'auteur du point) : prévu …, engagé …, réalisé … » ; faux ou
  absent, la ligne est inchangée ; (2) `src/backend/modules/reports/service.ts` — `contextOf` passe `cur.scope !== null` (portée
  gardée avec le cliché : l'auteur ne lisait pas tout le projet). La ligne est lue par `report.latest` (écran), l'export Word et
  le diaporama, par ce seul chemin. Rien n'est stocké en plus ; le contrat `report.record` ne change pas. Essai :
  `tests/integration/coord-d268-relance4-budget.test.ts` (« m6 »). Le guide (`docs/guide/15-communications.md` l. 289) ne dit
  pas cette mention : à compléter par BAO-7. *(Session COORD-FUITES-D268, relance 4.)*
- 2026-11-23 — **Annonce P-6 de la session COORD-FUITES-D268 (relance 5, points Bq2, m1 et m5 ; passage borné CH-206)**. Sur consigne d'ORCH
  (règle des fuites de D-267, aucun droit changé), `src/backend/modules/reports/service.ts` change en quatre endroits :
  (1) `readsStoredBudget` — les totaux du budget gardés avec un point et sa ligne d'écart ne sont rendus qu'à un compte qui a
  « Lire le budget », la liste des éléments du projet **et** qui lit chaque élément du projet, supprimés compris (aide privée
  nouvelle `readsEachItem`, décisions à blanc d'`items.get`) ; (2) `create` — la portée gardée avec le cliché n'est « tout le
  projet » (`null`) que si l'auteur lit chaque élément vivant, sinon les types des éléments qu'il lit ; (3) `storedSnapshot` rend
  `scopeKnown` (faux pour un point d'ancienne forme ou illisible) ; (4) `contextOf` — la mention « lignes que lisait l'auteur du
  point » n'est écrite que si la portée est connue et partielle. Aucun champ de contrat ajouté ; essais :
  `tests/integration/coord-d268-relance5-budget.test.ts`. *(Session COORD-FUITES-D268, relance 5.)*

- 2026-11-24 — **annonce P-6 (D-271, moment A, ORCH)** : passage borné **CH-213** de BAO-8 (sous-étape 4a, relance 1 ; prolonge CH-170)
  sur `src/core/documents/dashboard-print.ts` (fichier de BAO-16, où BAO-7 tient le passage CH-153, cas « non lu » de la météo) : dans
  le tableau des alertes du budget (l. 196), le libellé d'une alerte de dépassement est lu par `kind` (« Dépassement à expliquer » pour
  `paid_overrun`, « Dépassement du commandé » pour `paid_overrun_optional`) ; rien d'autre, aucune ligne de la météo. Les essais du
  tableau de bord sont rejoués par BAO-8. *(Orchestrateur, moment A, D-271.)*

- 2026-11-24 — **annonce P-6 (D-271, réponse 9, moment A, ORCH)** : passages bornés **CH-223** et **CH-225** de BAO-8 (sous-étape 4a, relance 1, partie « Mots de
  l'outil » : « engagé » devient « commandé » et « réalisé » devient « payé » pour les montants du budget). **CH-223** —
  `src/renderer/features/portfolio/IndicatorsPanel.tsx` (où vous tenez un accord pour la colonne « Météo ») : l. 249 et 255-256, les mots
  du budget seulement ; rien d'autre, aucune ligne de la météo. **CH-225** — `src/core/reports/report-values.ts` l. 49 (ligne d'écart du
  budget du point de suivi : « prévu …, commandé …, payé … ») et `docs/guide/15-communications.md` l. 289 (« totaux prévu, commandé et payé
  du budget »), les mots seulement ; un point déjà gardé garde ses totaux. Votre essai `tests/unit/bao-7-depuis.test.ts` l. 94 rougira pour
  cette raison voulue : il n'est pas modifié par BAO-8 (demande au coordinateur). *(Orchestrateur, moment A, D-271.)*

2026-11-25 — **Annonce d'ORCH (P-6) : attentes d'un essai de ce chantier alignées par la coordination à l'intégration** (D-271, réponses 9 à 11 ; demande BAO-8-D21) : `tests/unit/bao-7-depuis.test.ts` (l. 94) ; la ligne d'écart du budget d'un point de suivi dit désormais « prévu …, commandé …, payé … » (passage CH-225 de BAO-8). Seules ces attentes changent (mots), aucun calcul ni aucun autre essai. *(Orchestrateur, D-271.)*
- 2026-11-26 — **annonce P-6 (D-271, moment A, reprise de la seconde moitié du portefeuille de BAO-8, ORCH)** : passage borné **CH-169**
  de BAO-8 sur `src/renderer/features/portfolio/IndicatorsPanel.tsx`, cellule du budget seulement (l. 245-259 sur `77a8e639d`) : une
  marque « Dépassement à expliquer » ou « Dépassement du commandé » (classe `portfolio-flag-warning`) d'après `PortfolioBudget.paidOverrunKind`,
  et la même mention dans le libellé lu (l. 249) ; rien d'autre, aucune ligne de votre colonne « Météo ». *(Orchestrateur, moment A, D-271.)*

### 2026-11-27 — moment C des étapes 2 b et 3 (coordination, D-274)

Relecture indépendante de niveau 3 : « conforme avec réserves », aucun bloquant ; six mutations rejouées et tuées ; sonde de non-fuite
(un compte qui lit le portefeuille et Beta, et seulement les actions d'Alpha, voit « — » pour Alpha). *(Orchestrateur, moment C, D-274.)*
- **BAO-7-D15 accepté** : `PortfolioWeather.tsx` dans `features/portfolio/` (les frontières interdisent `portfolio` → `reports`) ;
  inscrit au registre, titulaire BAO-7. *(Orchestrateur, moment C, D-274.)*
- **Pour une relance** : (R1) relire la météo sur les avis `access_*` et `workspace` (règle de `features/reports/data.ts` l. 32), avec un
  essai ; (R2) la pastille recopie `WeatherTag` (`Weather.tsx` l. 8-17) : déplacement de `WeatherTag` dans `src/renderer/components/`
  par un passage, puis emploi des deux côtés ; guide 07 : « 2 000 » à dériver de `REPORT_PROJECTS_MAX`. *(Orchestrateur, moment C, D-274.)*

## Étapes 2 b et 3, lancement (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `b379be875`. Demande du propriétaire du 2026-11-27,
écrite mot pour mot en D-274. **Une seule session** : étape 2 b (PDF du rapport), puis étape 3 (colonne « Météo » du portefeuille),
sur `claude/bao-7-meteo-rapport`, depuis la tête de `claude/orch-sauvegarde` qui contient cette section. Corrigée après la relecture
indépendante de niveau 3 (B1, R9). *(Orchestrateur, moment A, D-274.)*

**UC** : étape 2 b — UC-15 (rapport d'un point d'avancement), UC-29 en partie (dossier de comité en PDF) ; étape 3 — UC-21. Aucun
UC clos. *(Orchestrateur, moment A, D-274.)*

**Ce que la coordination fait avant le lancement**

- **B1 — port d'impression** : fait par la coordination avant le lancement (un seul commit : `analyses` et `reports` admis à
  `PRINT_MODULES`, `src/backend/app/print-gate.ts` l. 42, avec l'en-tête l. 5, le message l. 65, `tests/unit/print-gate.test.ts` et
  le commentaire de `src/backend/app/backend-app.ts` l. 69 ; CH-238, relu au niveau 3). **La session ne touche ni `print-gate.ts`, ni
  son essai, ni `backend-app.ts`.** BAO-7-D3 (l. 512-513, « méthode dans le module `documents`, seul autorisé à imprimer ») est
  réécrite : le PDF est une méthode du module `reports`. *(Orchestrateur, moment A, D-274.)*
- **Étape 3** : la coordination intègre la session BAO-8 « Réserves de 4b et du portefeuille » (`IndicatorsPanel.tsx`, guide 07)
  **avant** que la session passe à l'étape 3 ; l'étape 3 part de cette tête (fusion de `claude/orch-sauvegarde` dans la branche,
  dite au journal). **Demande BAO-7-D5 accordée** (accord sur `IndicatorsPanel.tsx`) ; BAO-7-D13 (paragraphe du guide 07) faite avec
  la colonne. *(Orchestrateur, moment A, D-274.)*
- **Colonne « Météo » à l'export du portefeuille — choix de la coordination** : même règle que la réponse 25 du propriétaire (mêmes
  mots à l'écran et à l'export) ; la colonne à l'export sera une **demande à BAO-16, plus tard** (titulaire de `portfolio-print.ts`) ;
  **écran seul** dans cette étape. *(Orchestrateur, moment A, D-274.)*

### Étape 2 b — PDF du rapport

**Constat vérifié (tête `b379be875`)**

- Résultat 11 (l. 120-122) : « PDF du rapport par la brique de BAO-16 (Demande BAO-7-D3) ». « La brique » est le document
  imprimable commun `printHtml` (`src/core/documents/print-html.ts` l. 90) et le contrôle `%PDF-`
  (`src/backend/modules/documents/bao16-common.ts` l. 41) ; un texte s'y imprime en tableaux d'une colonne, comme le compte rendu
  (`src/core/meetings/minutes-print.ts` l. 22-31) : **aucune ligne de `print-html.ts` à changer**. Modèle d'un module qui imprime :
  `src/backend/modules/finance/budget-export.ts` l. 26 et l. 88-89 (CH-159). *(Orchestrateur, moment A, D-274.)*
- Module `reports` : `exportWord` (`src/backend/modules/reports/service.ts` l. 401-412) et `exportDeck` (l. 418-431) partagent
  `reportContext` et `renderedBlocks` (`src/core/reports/word.ts`) ; le service reçoit `(s, ctx.app)` sans le port d'impression
  (`src/backend/modules/reports/index.ts` l. 13) ; contrat l. 188-205 et résultats l. 216-218 de `src/core/contracts/api/reports.ts` ;
  droits l. 1225-1226 de `src/core/access/catalog.ts` (bloc BAO-7 l. 1214-1230) ; boutons de `ReportsTab.tsx` l. 138-150 et
  l. 219-224. Les règles des fuites (`readsStoredBudget`, mention « lignes que lisait l'auteur du point », CH-189, CH-201, CH-206)
  sont intégrées et passent par `reportContext`. *(Orchestrateur, moment A, D-274.)*

**Ce qui est demandé**

1. Noyau pur `src/core/reports/print.ts` : `reportPrintDocument(subject, blocks, footer)` → `PrintDocument` (A4 portrait), depuis
   **les mêmes blocs** que le Word (`renderedBlocks`) : un tableau par partie (titre = intertitre, colonne « Contenu »), une ligne par
   paragraphe, puce préfixée « • ». Aucun second moteur de texte (CH-12). *(Orchestrateur, moment A, D-274.)*
2. `report.exportPdf({ projectId, reportId, targetPath, overwrite, sections })` : destination R-41 avant toute lecture
   (`prepareExportTarget`, extension `.pdf`), `reportContext`, `printHtml`, `ctx.print.htmlToPdf` (portrait, A4 ; le port passé au
   service par `index.ts` l. 13), contrôle `%PDF-`, écriture par `written`. Sans imprimeur : `UNSUPPORTED`, dit à l'écran. Droit :
   `r('Exporter le rapport d’un point d’avancement (PDF)', 'projects', project())` dans le bloc BAO-7 de `catalog.ts`, avant la
   l. 1230. *(Orchestrateur, moment A, D-274.)*
3. Écran : « Exporter en PDF » à côté de « Exporter en Word » (`ReportsTab.tsx` l. 219-224), même fenêtre d'enregistrement (filtre
   PDF). Guide 15, section « ## Rapport d'avancement ou de comité » (l. 282) : une phrase. *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : rouge — `report.exportPdf` inconnu. Verts — `tests/unit/bao-7-pdf.test.ts` (texte du document imprimable
= texte du Word, intertitres et puces ; `<`, `&` échappés par `printHtml`) ; `tests/integration/bao-7-pdf.test.ts` avec un imprimeur
d'essai (HTML reçu : titres et retards présents, élément illisible absent — résultat 2 bis ; ligne du budget absente pour un lecteur
partiel ; R-41 : dans l'espace refusé, fichier existant sans `overwrite` refusé ; sans imprimeur `UNSUPPORTED` ; sortie sans `%PDF-`
refusée) ; e2e `tests/e2e/bao-7-rapport.spec.ts` (fichier écrit, commence par `%PDF-`). Rejouer `bao-7-*`,
`coord-d268-relance2-budget`, `coord-d268-relance4-budget`, `coord-d268-relance5-budget`, `tests/unit/print-gate.test.ts` (sans le
modifier). *(Orchestrateur, moment A, D-274.)*

**Mutations (au moins trois)** : (1) PDF rendu depuis un autre texte que celui du Word ; (2) élément illisible gardé ; (3) contrôle
`%PDF-` retiré ; (4) destination contrôlée après la lecture ; (5) `reports` retiré de `PRINT_MODULES` (mutation faite sur la copie de
travail puis annulée ; le fichier reste celui de la coordination). *(Orchestrateur, moment A, D-274.)*

### Étape 3 — météo au portefeuille

Reprise de `file-budget.md` § 4.5 ; numéros vérifiés sur `b379be875`, **à recaler** sur la tête où les réserves du portefeuille de
BAO-8 sont intégrées. *(Orchestrateur, moment A, D-274.)*

**Constat vérifié**

- `report.latestByProject` (`src/backend/modules/reports/service.ts` l. 282-291) rend la dernière météo des seuls projets dont
  `report.latest` est permis (décision à blanc, sans trace), sans dire les autres ; catalogue `catalog.ts` l. 1229 ; contrat
  `reports.ts` l. 113 (`REPORT_PROJECTS_MAX`) et l. 182. *(Orchestrateur, moment A, D-274.)*
- Le rappel `onShownChange` de BAO-16 est intégré (`src/renderer/features/portfolio/IndicatorsPanel.tsx` l. 289-306 ; monté par
  `PortfolioPage.tsx` l. 87) ; projets affichés : `shown` (l. 301). Table « Détails par projet » : en-têtes l. 380-393, rangée
  `DetailRow` l. 151-283 (cellule « Budget » l. 243-263, à BAO-8 : CH-169, CH-223). *(Orchestrateur, moment A, D-274.)*

**Contrat** : aucun changé (`reports.ts` tel quel pour l'étape 3). *(Orchestrateur, moment A, D-274.)*

**Attendu** (résultat 12, l. 124-128 ; question 1 = n° 66, proposition appliquée : trois niveaux, symbole et mot, posés par une
personne, jamais calculés)

- Une colonne « Météo » dans « Détails par projet », **juste après « Projet »** (choix de la coordination) : niveau par le texte du
  noyau (règle de BAO-16-R2, `src/core/reports/weather.ts`, une seule règle, CH-12), date du point ; lien vers les points
  d'avancement du projet source ; projet sans point ou non lu : « — », jamais un niveau inventé. *(Orchestrateur, moment A, D-274.)*
- Lecture par `callIfAllowed('report.latestByProject', { projectIds })` sur les identifiants de `shown`, coupés à
  `REPORT_PROJECTS_MAX` (au-delà : « — » et une phrase), relue quand `shown` change ; **aucun refus inscrit** au Journal.
  *(Orchestrateur, moment A, D-274.)*
- Export du portefeuille (`portfolio-print.ts`, BAO-16) **non changé** (choix de la coordination ci-dessus). Guide 07 : un paragraphe
  « Météo » à la fin de la section « Indicateurs » (l. 14-68), qui dit que l'export ne la reprend pas encore.
  *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : unit-web (« — » sans point ; niveau et date ; aucun appel sans droit) ; intégration
`tests/integration/bao-7-portefeuille.test.ts` prolongé (compte qui ne lit pas un projet : absent, aucun refus) ; e2e
`tests/e2e/bao-7-portefeuille.spec.ts` (colonne lue, lien vers le projet source). Rejoués sans modification :
`bao8-portefeuille-marque.spec.ts`, `bao-16-portefeuille.spec.ts`, `tests/unit-web/bao8-portefeuille-marque.test.ts`,
`ux-portefeuille-priorites.test.ts`. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (w1) niveau inventé pour un projet sans point ; (w2) appel fait sans `callIfAllowed` ; (w3) liste non coupée à
`REPORT_PROJECTS_MAX`. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

### Fichiers des deux étapes — listes disjointes (R9)

- **Étape 2 b seulement** : `src/core/reports/print.ts` (nouveau), `src/core/contracts/api/reports.ts` (`report.exportPdf` après
  `report.exportDeck`, l. 199-205, et son résultat après l. 218), `src/backend/modules/reports/service.ts` (`exportPdf` seule, à côté
  de l. 401-431 ; ni `readsStoredBudget` ni `contextOf`), `src/backend/modules/reports/index.ts` (handler et port, l. 13-25),
  `src/renderer/features/reports/ReportsTab.tsx`, `src/core/access/catalog.ts` (une ligne du bloc BAO-7, avant l. 1230),
  `docs/guide/15-communications.md` (section l. 282), essais `tests/unit/bao-7-pdf.test.ts`, `tests/integration/bao-7-pdf.test.ts`,
  `tests/e2e/bao-7-rapport.spec.ts`. *(Orchestrateur, moment A, D-274.)*
- **Étape 3 seulement** : un fichier nouveau `src/renderer/features/reports/PortfolioWeather.tsx` (lecture et rendu de la cellule),
  passage borné sur `IndicatorsPanel.tsx` (en-tête l. 380-393, une cellule de `DetailRow` l. 151-283 **hors** de la cellule « Budget »
  l. 243-263, la lecture `callIfAllowed` l. 285-306 ; rien d'autre ; entrée CH de `file-budget.md`), `docs/guide/07-portefeuille.md`
  (paragraphe « Météo »), essais `tests/unit-web/bao-7-portefeuille*.test.tsx`, `tests/integration/bao-7-portefeuille.test.ts`,
  `tests/e2e/bao-7-portefeuille.spec.ts`. *(Orchestrateur, moment A, D-274.)*
- **Aucun fichier dans les deux listes** ; un commit (au moins) par étape, dans cet ordre ; l'étape 3 ne retouche aucun fichier de 2 b.
  Communs aux deux : cette fiche (journal, une entrée par étape). Aucun fichier du contrat des documents, ni `print-gate.ts`, ni
  `portfolio-print.ts`. `recovery-fields.ts` : aucune ligne. *(Orchestrateur, moment A, D-274.)*
- Annonces P-6 (écrites par la coordination) : journal de BAO-8 (CH-169, CH-223 voisins sur `IndicatorsPanel.tsx`) ; BAO-16 (rien de
  nouveau : aucune colonne « Météo » à l'export, demande à venir). *(Orchestrateur, moment A, D-274.)*

**Niveau** : niveau 1, Opus 5.5, effort moyen (écrit l. 13-16, confirmé) pour les deux étapes ; le passage `print-gate.ts`, fait
par la coordination, est relu au niveau 3. *(Orchestrateur, moment A, D-274.)*

**Dépendances et chevauchements** : en même temps que BAO-14 étape 4 (aucun fichier commun) ; hors de la file du contrat des
documents ; étape 3 après l'intégration des réserves du portefeuille de BAO-8 ; BAO-8 : `budget-export.ts` lu comme modèle, jamais
modifié, aucun fichier de `src/core/finance/**` ni `src/core/portfolio/**` touché ; BAO-26, sondages, tableau blanc : aucun fichier
commun. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-7` au début de chaque étape et à la fin.
*(Orchestrateur, moment A, D-274.)*
```

## Journal des étapes 2 b et 3 (session D-274, 2026-11-27)

Branche `claude/bao-7-meteo-rapport`, partie de la tête de `claude/orch-sauvegarde` à `791f7ec09` (réserves du portefeuille de
BAO-8 comprises). **Machine** : `node_modules` présent (320 paquets), Electron présent (`node_modules/electron/dist`), `build/one`
(linux-x64, win32-x64) et `build/access` présents, Bubblewrap `/usr/bin/bwrap` ; clone superficiel approfondi par
`git fetch --deepen=2000 origin claude/orch-sauvegarde` (base `990da057` lisible). Contrôle des chevauchements
(`node scripts/controle/check-overlaps.mjs --statique --chantier BAO-7`) au début : « aucun chevauchement trouvé ».
Remarque : `origin/claude/orch-sauvegarde` a avancé pendant la session (`08babbf39`) ; la session reste partie de `791f7ec09`,
comme demandé.

### Étape 2 b — rapport en PDF (2026-11-27)

- **UC servis** : UC-15 (rapport d'un point d'avancement), UC-29 en partie (dossier de comité en PDF). Aucun UC clos.
- **Fait, point par point** :
  1. Noyau pur `src/core/reports/print.ts` : `reportPrintDocument(subject, blocks, footer)` → `PrintDocument` A4 portrait, depuis
     **les mêmes blocs** que le Word (`renderedBlocks`) : un tableau d'une colonne « Contenu » par partie (intertitre = titre du
     tableau ; paragraphes avant le premier intertitre : tableau sans titre), une ligne par paragraphe, puce préfixée « • » (même
     règle que `toLibraryBlocks`). Objet vide : titre « Rapport d’avancement » (proposition : cas rare, le Word n'a alors pas de
     titre). Exporté par `src/core/reports/index.ts`. Aucune ligne de `print-html.ts` changée.
  2. `report.exportPdf({ projectId, reportId, targetPath, overwrite, sections })` : contrat après `report.exportDeck` (paramètres et
     résultat `ReportExport`) ; service `exportPdf` à côté de `exportDeck` : destination R-41 avant toute lecture
     (`prepareExportTarget`, `.pdf`), `reportContext` (règles des fuites inchangées : `readsStoredBudget`, `contextOf` non touchés),
     `reportTemplate` (copie du projet sinon texte fourni), `printHtml`, `this.print.htmlToPdf` (portrait, A4), contrôle `%PDF-`,
     écriture par `written`. Le port est passé au service par `index.ts` (`new ReportService(s, ctx.app, ctx.print)`, troisième
     paramètre du constructeur). Sans imprimeur : `UNSUPPORTED` du port, affiché par la bannière d'erreur de l'onglet. Droit :
     `r('Exporter le rapport d’un point d’avancement (PDF)', 'projects', project())`, bloc BAO-7 de `catalog.ts`, après
     `report.exportDeck`. `recovery-fields.ts` : aucune ligne (lecture, écrit hors de l'espace).
  3. Écran `ReportsTab.tsx` : « Exporter en PDF » entre « Exporter en Word » et « Exporter le diaporama », même fenêtre
     d'enregistrement (filtre « Document PDF »), mêmes sections permises (`permittedSections`) ; les trois exports partagent une
     table `EXPORT_KINDS` (aucun comportement de Word ni du diaporama changé). Guide 15, section « Rapport d’avancement ou de
     comité » : une phrase « Exporter en PDF » ; la limite « le PDF du rapport viendra avec l’impression commune » est retirée et
     la limite des jours de retard vaut pour les deux fichiers.
- **Fichiers** : `src/core/reports/print.ts` (nouveau), `src/core/reports/index.ts` (une ligne d'export),
  `src/core/contracts/api/reports.ts`, `src/backend/modules/reports/service.ts` (import du port, de `printHtml`/`printedBy`, de
  `reportPrintDocument` ; paramètre `print` du constructeur ; méthode `exportPdf`), `src/backend/modules/reports/index.ts`,
  `src/core/access/catalog.ts` (une ligne), `src/renderer/features/reports/ReportsTab.tsx`, `docs/guide/15-communications.md`,
  `tests/unit/bao-7-pdf.test.ts` (nouveau, 3 essais), `tests/integration/bao-7-pdf.test.ts` (nouveau, 8 essais),
  `tests/e2e/bao-7-rapport.spec.ts` (export PDF ajouté au parcours), cette fiche. `print-gate.ts`, son essai, `backend-app.ts`,
  `documents.ts`, `print-html.ts`, `documents-exports.ts` : non touchés.
- **Rouge d'abord** : `npx vitest run tests/unit/bao-7-pdf.test.ts` : `Tests 3 failed (3)`, « TypeError: reportPrintDocument is not
  a function ». `npx vitest run tests/integration/bao-7-pdf.test.ts` (première version, 7 essais) : `Tests 6 failed | 1 passed (7)`,
  « PosError: Opération inconnue : report.exportPdf. » (l'essai « sans imprimeur » passait déjà par hasard : l'opération inconnue
  rend aussi `UNSUPPORTED`).
- **Vert** : `npx vitest run tests/integration/bao-7-pdf.test.ts tests/unit/bao-7-pdf.test.ts` : `Tests 11 passed (11)` (après
  l'ajout de l'essai « élément supprimé », voir mutation 2). Rejeu en un seul vitest de `tests/unit/bao-7-*.test.ts`,
  `tests/unit-web/bao-7-*`, `tests/integration/bao-7-*.test.ts`, `coord-d268-relance2-budget`, `coord-d268-relance4-budget`,
  `coord-d268-relance5-budget`, `tests/unit/print-gate.test.ts` (non modifié), `tests/unit/access.test.ts`,
  `presets-sans-assistant`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `recovery-fields-ecrans` : `Test Files 23 passed
  (23)`, `Tests 198 passed (198)`. Gardes du contrat et du catalogue (`api-guard`, `capture-precablage`, `api-recheck-access`,
  `capture-declarations`, `collab-doc-contrats`, `connectors-usage-guard-catalogue`, `connectors-portees`) : `Test Files 7 passed
  (7)`, `Tests 65 passed (65)`. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture :
  conformes. ». `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-rapport.spec.ts` :
  `1 passed (4.9s)` — fichier écrit par l'imprimeur réel, commence par `%PDF-`, page plus haute que large (portrait), texte relu par
  pdf.js (`pdfjs-dist`, déjà présent, comme `bao8-export-budget.spec.ts`). Premier passage e2e rouge : pdf.js rend « — » et « ’ » des
  polices du système en blancs ou « ʼ » ; seuls des textes sans ces signes sont comparés (dit dans l'essai).
- **Ce que vérifient les essais** : texte du document imprimable = texte du Word, dans l'ordre (unitaire, et intégration : chaque
  ligne du `.docx` du même point se retrouve dans le HTML, dans l'ordre) ; intertitres, puces « • » ; `<`, `&`, `"` du commentaire
  échappés par `printHtml` ; copie du projet du texte imprimée ; élément que le lecteur ne lit pas absent (deux comptes : décision
  absente du PDF de B ; élément du cliché supprimé ensuite absent) ; point créé par un lecteur complet relu par un lecteur partiel
  (« Licences » seule) : aucune ligne « Budget au », rien de la ligne cachée, témoin administrateur avec la ligne ; R-41 : refus
  dans l'espace et fichier existant sans `overwrite` refusés **sans aucune autre lecture** (seuls les deux appels de l'essai passent
  par `app.call`), rien d'imprimé, remplacement avec `overwrite` ; sans imprimeur `UNSUPPORTED`, rien d'écrit ; sortie sans `%PDF-`
  refusée, rien d'écrit ; aucun refus inscrit.
- **Mutations tuées (5)** : (1) PDF rendu depuis d'autres blocs que ceux du Word (`rendered.blocks.slice(2)`) : 2 rouges ; (2) élément
  illisible gardé (`readableSnapshot` retiré dans `contextOf`) : **survivait d'abord** (le filtre par types du lecteur masque le cas
  deux comptes ; un droit par objet ne convient pas, la liste accordée rend la liste entière, règle existante D23) — essai ajouté
  « élément supprimé après le point », puis 1 rouge ; (3) contrôle `%PDF-` retiré : 1 rouge ; (4) destination contrôlée après la
  lecture : 1 rouge ; (5) `reports` retiré de `PRINT_MODULES` sur la copie de travail : `Tests 7 failed` (annulée ; `git diff` de
  `print-gate.ts` vide).
- **Limites** : le PDF n'a pas de graphique (hors mission, BAO-16-D4) ; chaque tableau porte l'en-tête « Contenu » (forme demandée,
  comme le compte rendu) ; le texte réel du PDF n'est relu qu'en e2e (pdf.js), les essais d'intégration relisent le HTML envoyé au
  port. Suite complète non relancée (seulement les essais touchés et les gardes ci-dessus).
- **Demandes / questions** : aucune nouvelle. BAO-7-D3 faite (PDF du rapport, méthode du module `reports`, CH-238).

### Étape 3 — météo au portefeuille (2026-11-27)

- **Départ** : même tête que l'étape 2 b (`791f7ec09`, qui contient déjà les réserves du portefeuille de BAO-8) ; aucune fusion de
  `claude/orch-sauvegarde` nécessaire. Numéros recalés sur cette tête : `onShownChange` et `shown` l. 289-306, en-têtes l. 380-393,
  `DetailRow` l. 151, cellule « Budget » non touchée. Contrôle des chevauchements au début et à la fin : « aucun chevauchement trouvé ».
- **UC servis** : UC-21 (météo de chaque projet au portefeuille, qui remonte au projet source). Aucun UC clos.
- **Fait, point par point** :
  1. Fichier nouveau `src/renderer/features/portfolio/PortfolioWeather.tsx` (emplacement : Demande **BAO-7-D15**, frontières) :
     `loadPortfolioWeather(projectIds)` — un seul appel, `callIfAllowed('report.latestByProject', { projectIds })`, liste coupée à
     `REPORT_PROJECTS_MAX` (2 000), aucun appel sans projet ; `usePortfolioWeather` — relue quand la liste des projets affichés change
     (clé des identifiants) ou qu'un point ou un projet change ; `PortfolioWeatherCell` — symbole et mot du noyau
     (`WEATHER_DISPLAY`, `weatherText`) puis la date du point, bouton vers l'onglet « Points d’avancement » du projet source
     (`tab:reports`) ; sans point, non lu ou en chargement : « — » ; au-delà des 2 000 premiers : « — » et la phrase
     `PORTFOLIO_WEATHER_TOO_MANY`. Aucun niveau n'est jamais inventé.
  2. Passage CH-259 sur `IndicatorsPanel.tsx` (8 lignes ajoutées, 2 changées) : import du fichier ci-dessus ; en-tête « Météo »
     juste après « Projet » (« Détails par projet » seulement, pas la synthèse) ; la cellule juste après la cellule « Projet » de
     `DetailRow` ; la lecture `usePortfolioWeather(shown…)` après le rappel `onShownChange`. **Écart à signaler** : pour donner la
     météo lue à la rangée, `DetailRow` reçoit une propriété `weather` (signature l. 151 et appel `<DetailRow … weather={weather} />`
     changés) ; rien d'autre, ni la cellule du budget (CH-169, CH-223), ni l'export.
  3. Guide 07, paragraphe « Météo » à la fin de la section « Indicateurs » (Demande BAO-7-D13 faite) : dit que l'export ne reprend
     pas encore la colonne. Export du portefeuille non changé (demande **BAO-7-D16** à BAO-16, plus tard).
- **Fichiers** : `src/renderer/features/portfolio/PortfolioWeather.tsx` (nouveau), `src/renderer/features/portfolio/IndicatorsPanel.tsx`
  (passage CH-259), `docs/guide/07-portefeuille.md`, `tests/unit-web/bao-7-portefeuille.test.ts` (nouveau, 9 essais ; nommé `.ts`
  et non `.tsx` : le vitest du dépôt ne prend que `tests/unit-web/**/*.test.ts`, motif attribué `bao-7-*.test.ts`),
  `tests/integration/bao-7-portefeuille.test.ts` (un essai ajouté, en-tête mis à jour), `tests/e2e/bao-7-portefeuille.spec.ts`
  (nouveau), cette fiche. Aucun fichier de l'étape 2 b retouché ; aucun contrat changé ; `recovery-fields.ts` : aucune ligne.
- **Rouge d'abord** : `npx vitest run tests/unit-web/bao-7-portefeuille.test.ts` : « Error: Cannot find module
  '/src/renderer/features/reports/PortfolioWeather' », `Tests no tests` (module absent). e2e sur l'ancien panneau (fichier remis à
  `HEAD`, reconstruit) : `1 failed`, « Expected: "Météo" Received: "Méthode" ».
- **Vert** : `npx vitest run tests/unit-web/bao-7-portefeuille.test.ts tests/unit-web/bao8-portefeuille-marque.test.ts
  tests/unit-web/ux-portefeuille-priorites.test.ts tests/integration/bao-7-portefeuille.test.ts` : `Test Files 4 passed (4)`,
  `Tests 32 passed (32)` (avant le déplacement du fichier) ; après le déplacement : `bao-7-portefeuille`, `bao8-portefeuille-marque`,
  `ux-portefeuille-priorites`, `ui-sombre-couleurs`, `ui-sombre-clair-identique` : `Test Files 5 passed (5)`, `Tests 410 passed
  (410)`. Autres essais qui lisent le panneau (`tests/integration/bao8-portefeuille-marque`, `aud-3-filtres-accents`,
  `bao-6-graphiques`, `g46-filtres-ligatures`, `tests/unit/bao8-mots-outil`, `onglets-projet-garde`, plus les deux gardes du thème
  sombre) : `Test Files 8 passed (8)`, `Tests 474 passed (474)`. `npm run typecheck` : sans erreur. `npm run lint:boundaries` :
  « Frontières d’architecture : conformes. » (rouge avant le déplacement, voir D15). `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-portefeuille.spec.ts tests/e2e/bao8-portefeuille-marque.spec.ts
  tests/e2e/bao-16-portefeuille.spec.ts tests/e2e/bao-7-meteo.spec.ts tests/e2e/bao-7-rapport.spec.ts` : `5 passed (18.5s)`.
- **Ce que vérifient les essais** : écran — un seul appel par `callIfAllowed` sur les projets affichés ; sans droit aucun appel
  direct ; liste coupée à 2 000 ; aucun appel sans projet ; en-tête « Projet », « Météo », « Méthode » ; pas de colonne dans la
  synthèse ; cellule « ⛅ À surveiller 19/11/2026 », `data-weather`, lien et libellé lu ; « — » sans point, non lu ou en
  chargement, sans pastille ni bouton ; « — » et la phrase au-delà de la borne. Intégration — projet dont le compte ne lit que les
  actions (pas la lecture du projet) absent, sans refus inscrit ; aperçu des droits lu par `callIfAllowed` « accordé » pour un
  lecteur d'un projet, « non » pour un compte sans rôle (l'écran n'appelle pas) ; 2 001 identifiants refusés (`VALIDATION`). e2e —
  colonne lue dans l'application construite, « — » pour le projet sans point, la colonne suit la recherche, le lien ouvre les points
  d'avancement du projet source (dernier point en tête), aucune erreur de page.
- **Mutations tuées (3)** : (w1) niveau inventé (`good`) pour un projet sans point : 2 rouges ; (w2) appel fait par `call` au lieu de
  `callIfAllowed` : 2 rouges ; (w3) liste non coupée à `REPORT_PROJECTS_MAX` : 1 rouge. Rejouées après le déplacement du fichier :
  mêmes résultats ; fichier restauré (`diff` vide).
- **Limites** : la colonne n'est pas dans l'export du portefeuille (D16) ; un compte qui ne lit pas la météo voit « — » comme pour un
  projet sans point (aucune distinction, voulu : rien n'en est dit) ; pendant le chargement, « — » aussi. Windows non vérifié. Suite
  complète non relancée.
- **Demandes / questions** : BAO-7-D15 (emplacement du fichier), BAO-7-D16 (export, à BAO-16). Aucune question au propriétaire.


## Relance 1 des étapes 2 b et 3, lancement (moment A, ORCH)

D'après le moment C (relecture de niveau 3, « conforme avec réserves », aucun bloquant ; réserves R1 à R3) ; consigne relue au niveau 2 (« prête »). Base : la tête de
`claude/orch-sauvegarde`, qui contient les étapes 2 b et 3 intégrées (`integ-d274a`). *(Orchestrateur, moment A, D-274.)*

- **Niveau 1, Opus 5.5, effort moyen** : écran seulement ; aucun droit, aucune méthode, aucun contrat ; relecture de niveau 3 au moment C
  (R1 touche la fraîcheur d'un affichage après un changement de droit). Branche `claude/bao-7-meteo-rapport`. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **R1** : `src/renderer/features/portfolio/PortfolioWeather.tsx` (l. 40, `concernsWeather`) relit aussi la météo sur les avis
   `access_*` et `workspace` (même règle que `features/reports/data.ts` l. 32). Essai unit-web : un avis `access_assignment` qui laisse
   les mêmes rangées relance la lecture ; une météo retirée par le serveur disparaît (« — »).
2. **R2 (CH-12)** : `WeatherTag` (`features/reports/Weather.tsx` l. 8-17) passe dans `src/renderer/components/weather-tag.tsx` (nouveau,
   passage CH-268), **déplacé, pas copié** ; `features/reports/Weather.tsx` le réexporte (les appelants `ReportsTab.tsx` et
   `ReportsCockpitCard.tsx` ne changent pas) ; `PortfolioWeather.tsx` l. 71-76 l'emploie au lieu de son balisage recopié. Les classes
   CSS et `data-weather` restent identiques ; les essais existants de la pastille restent verts sans modification. Le CSS `.weather-tag*` reste dans
   `features/reports/reports.css` (hors périmètre). L'essai d'identité du rendu (mutation r2) est **à créer** dans `bao-7-*`.
3. **Guide 07** : « 2 000 » écrit à partir de `REPORT_PROJECTS_MAX` (le nombre reste le même ; le guide dit d'où il vient).

**Fichiers** : `PortfolioWeather.tsx`, `features/reports/Weather.tsx`, `src/renderer/components/weather-tag.tsx` (CH-268), guide 07
(section de la colonne « Météo »), essais `bao-7-*`, cette fiche. Jamais `IndicatorsPanel.tsx` (CH-259 clos pour cette relance),
`src/backend/**`, les contrats. *(Orchestrateur, moment A, D-274.)*

**Mutations** : (r1) avis `access_*` ignoré ; (r2) balisage recopié gardé dans `PortfolioWeather.tsx` (un essai d'identité du rendu
avec `WeatherTag` le voit) ; (r3) `workspace` ignoré. Chacune tuée. *(Orchestrateur, moment A, D-274.)*

## Journal de la relance 1 des étapes 2 b et 3 (session D-274, 2026-11-27)

Branche `claude/bao-7-meteo-rapport`, partie de la tête de `claude/orch-sauvegarde` à `aec09a30c` (étapes 2 b et 3 intégrées).
**Machine** : `node_modules` présent (320 paquets), Electron présent (`node_modules/electron/dist`), `build/one` (linux-x64,
win32-x64) et `build/access` présents, Bubblewrap `/usr/bin/bwrap`. Clone superficiel : `git fetch --deepen=2000 origin
claude/orch-sauvegarde`, puis base `990da057` lisible (`git cat-file -t` : `commit`). Contrôle des chevauchements
(`node scripts/controle/check-overlaps.mjs --statique --chantier BAO-7`) au début et à la fin : « aucun chevauchement trouvé ».

- **UC servis** : UC-21 (météo au portefeuille). Aucun UC clos. Aucun droit, aucune méthode, aucun contrat changé.
- **Fait, point par point** :
  1. **R1** — `src/renderer/features/portfolio/PortfolioWeather.tsx`, `concernsWeather` : la lecture se relance aussi sur les avis
     `access_*` et `workspace` (même règle que `features/reports/data.ts`), en plus des avis `report` et `project`. Après un
     retrait de droit, la météo d'un projet que le serveur ne rend plus disparaît (« — »), même si les rangées affichées restent
     les mêmes (D-267).
  2. **R2 (CH-12)** — `WeatherTag` **déplacé** (`git mv`) de `features/reports/Weather.tsx` vers
     `src/renderer/components/weather-tag.tsx` (passage CH-268 ; seuls changent les chemins d'import du noyau et l'en-tête) ;
     `features/reports/Weather.tsx` ne fait plus que le réexporter (`ReportsTab.tsx`, `ReportsCockpitCard.tsx` inchangés) ;
     `PortfolioWeatherCell` emploie `<WeatherTag level={w.weather} />` au lieu du balisage recopié (import `WEATHER_DISPLAY`
     retiré). Classes CSS et `data-weather` identiques ; CSS `.weather-tag*` resté dans `features/reports/reports.css`.
  3. **Guide 07** (paragraphe « Météo ») : « 2 000 » dit d'où il vient — « la borne d'une lecture de la météo,
     `REPORT_PROJECTS_MAX` dans le logiciel » ; le nombre ne change pas.
- **Fichiers** : `src/renderer/components/weather-tag.tsx` (nouveau, déplacé), `src/renderer/features/reports/Weather.tsx`
  (réexport), `src/renderer/features/portfolio/PortfolioWeather.tsx`, `docs/guide/07-portefeuille.md`,
  `tests/unit-web/bao-7-portefeuille-relance1.test.ts` (nouveau, 8 essais), cette fiche. `IndicatorsPanel.tsx`, `src/backend/**`,
  contrats : non touchés. Essais existants de la pastille (`bao-7-meteo-ecrans`, `bao-7-portefeuille`) non modifiés.
- **Essai** (sans jsdom : `useQuery` remplacé par un double qui garde la lecture et son filtre d'avis ; l'essai rejoue ce que fait
  le vrai crochet) : avis `access_assignment`, `access_role`, `workspace` (mêmes rangées) → une nouvelle lecture sur les mêmes
  projets ; serveur qui ne rend plus le projet A après `access_assignment` → cellule A « — » sans pastille, B garde la sienne ; avis
  `item` sans relecture, `report` et `project` toujours ; rendu de la cellule = `renderToStaticMarkup(WeatherTag)` pour les trois
  niveaux ; `Weather.tsx` réexporte le même composant sans le redéfinir ; `PortfolioWeather.tsx` importe `WeatherTag`, contient
  `<WeatherTag level={w.weather} />`, aucun balisage de pastille ni `WEATHER_DISPLAY`.
- **Rouge d'abord** : (1) `npx vitest run tests/unit-web/bao-7-portefeuille-relance1.test.ts` : « Error: Cannot find module
  '/src/renderer/components/weather-tag' », `Tests no tests` ; (2) après le seul déplacement de la pastille : `Tests 5 failed |
  3 passed (8)` (les trois avis « expected false to be true », la météo retirée encore là « not to contain 'data-weather' », le
  portefeuille sans import de `WeatherTag`). L'essai d'identité du rendu passait déjà (balisage recopié identique) : c'est la garde de
  source qui tue r2.
- **Vert** : même fichier `Tests 8 passed (8)`. Rejeu en un seul vitest de `tests/unit-web/bao-7-*`, `tests/unit/bao-7-*`,
  `tests/integration/bao-7-*`, `bao8-portefeuille-marque`, `ux-portefeuille-priorites`, `ui-sombre-couleurs`,
  `ui-sombre-clair-identique`, `cal-charge-pret`, `cal-mots-depart`, `onglets-projet-garde` : `Test Files 23 passed (23)`,
  `Tests 533 passed (533)`. Essais qui lisent le guide (23 fichiers de `tests/unit*` citant `docs/guide`) : `Test Files 23 passed
  (23)`, `Tests 271 passed (271)`. `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d’architecture :
  conformes. ». `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao-7-portefeuille.spec.ts
  tests/e2e/bao-7-meteo.spec.ts tests/e2e/bao-7-rapport.spec.ts tests/e2e/bao8-portefeuille-marque.spec.ts
  tests/e2e/bao-16-portefeuille.spec.ts` : `5 passed (26.6s)`.
- **Mutations tuées (3)** : (r1) `startsWith('access_')` retiré : `Tests 3 failed` ; (r2) balisage recopié remis dans
  `PortfolioWeather.tsx` (avec `WEATHER_DISPLAY`, sans `WeatherTag`) : `Tests 1 failed` ; (r3) `workspace` retiré : `Tests 1 failed`.
  Fichier restauré après chacune (`diff` vide avec la copie gardée).
- **Limites** : la relecture après un changement de droits n'est vérifiée qu'à l'écran par un double du crochet (pas en e2e : aucun
  parcours ne retire un droit pendant que le portefeuille est ouvert). Suite complète non relancée. Windows non vérifié.
- **Proposition (cas non écrit)** : le guide nomme la constante `REPORT_PROJECTS_MAX` entre accents graves ; si le guide ne doit
  nommer aucun identifiant du code, garder seulement « la borne d'une lecture de la météo fixée par le logiciel ».
- **Demandes / questions** : aucune nouvelle.

### 2026-12-01 — annonce P-6 d'EQUIPE-DROITS, étape 2 (ORCH, intégration, 2-D7)

- Intégrée le 2026-12-01 : une seule aide « lit chaque élément » (`ServiceWriteTarget.everyItem`, `docs/CONTRACTS.md` § 8) ; le rapport (`reports/service.ts`) l'emploie sans refus inscrit par ligne lue. Rien à faire de votre côté ; toute reprise de ces lignes passe par la coordination. *(Orchestrateur, intégration, D-274.)*
