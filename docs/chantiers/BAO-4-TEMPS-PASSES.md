# BAO-4 — Temps passés : feuille de temps, prévu contre réalisé, reste à faire

- **Préalables** : aucun pour l'étape 1 (elle part sur `claude/scr-integration`, en même temps que BAO-5 étape 1, sans fichier
  commun hors inventaires). L'étape 2 attend l'intégration de **BAO-5 étape 1** (même fonction de calcul `workload.ts`, et prévu par
  affectation). BAO-8 (budget complet) et BAO-24 (valeur acquise) **consomment** le réalisé daté et valorisé produit ici.
- **Branche** : `claude/bao-4-temps-passes`
- **UC** : UC-18 (« suivre budget, achats, ressources et charge » : temps saisis, prévu contre réalisé, reste à faire ; charge
  restante à l'étape 2)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; reste : étape 2 (reste à faire dans la charge, prévu par affectation ; préalable, l'étape 1 de BAO-5, intégré dans l'assemblage D-260 ; à lancer) et étape 3 (feuille de la semaine tous projets, par demande à la coordination)
- **Niveau du modèle** : **niveau 3, Fable 5.2**, confirmé par la coordination (données personnelles et droits d'accès) : des temps saisis par personne et
  par jour décrivent le travail d'une personne nommée ; qui peut les saisir pour un autre et qui peut les lire est une règle de
  droits.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Temps et ressources » parmi les outils
  primordiaux à lancer maintenant. Mission tirée de la ligne BAO-4 du relevé (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`
  l. 33) : « Temps passés : feuille de temps, prévu contre réalisé, reste à faire » ; manque relevé : « aucune saisie ; "pas de reste
  à faire calculé" (`src/core/finance/workload.ts:495`) » (la phrase est aujourd'hui l. 572). Vérifié au moment A : aucune saisie de
  temps dans le code ni dans les branches `*budget*`. Ce qui est à construire :
  - **feuille de temps** : une personne saisit, par jour, le temps passé sur un élément d'un projet, dans l'unité de charge du projet ;
  - **prévu contre réalisé** : par élément (et par personne), le prévu (charge saisie de l'élément), le réalisé (somme des temps),
    l'écart ;
  - **reste à faire** : calculé (prévu − réalisé, jamais négatif) tant que personne ne l'a réestimé ; réestimable ;
  - à l'étape 2 : la charge du projet compte le **reste à faire** au lieu de la charge entière, et l'écran le dit.

  Trois étapes livrables seules, dans l'ordre : **étape 1** (module, feuille de temps dans le projet, prévu, réalisé, reste à faire,
  droits) ; **étape 2** (après BAO-5 étape 1 : reste à faire dans la charge, prévu par affectation, aide pure du réalisé valorisé pour
  BAO-8) ; **étape 3** (feuille de la semaine tous projets dans « Mon travail ») : seulement par une demande au coordinateur
  (fichiers d'une autre zone), non construite dans cette session sans accord.

## Résultats attendus

Étape 1 :

- Un module nouveau `timesheets` (noyau, serveur, contrat, écran). Ses tables sont **propres au poste** tant que le partage en équipe
  est en pause, comme la liste des personnes. Essai d'intégration : rien n'est capté ni rejoué (`recovery-fields` en `station(...)`),
  tables classées « station » dans le fichier d'un projet (`projectfile/select.ts` l. 74-93, aucune table « non classée »).
- **Saisie** : un temps = projet, élément, personne de la liste, jour, quantité dans l'unité de charge de la méthode du projet
  (`modules.finance.workload.unit`, `config.ts` l. 45-50). Seuls les types qui portent une charge (`workload.types`, l. 37-43) se
  saisissent. Quantité 0 ou vide : le temps est retiré. Bornes de transport seulement (aucun plafond métier inventé). Essais
  d'intégration : saisie, correction, retrait ; type sans charge refusé ; élément d'un autre projet refusé ; date invalide refusée.
- Un temps saisi un jour non travaillé de la personne (jours de travail, `workcal`) est **permis et signalé** à l'écran. Essai
  unitaire de la phrase ; essai d'intégration avec un jour de fermeture. Tant que la demande D2 n'est pas versée
  (`lint:boundaries` n'admet pas l'import de `workcal/read.ts` depuis ton module), le signalement se fait **à l'écran** par
  `workcal.get` (réduit par le service pour un compte limité), sans lecture côté serveur.
- **Prévu, réalisé, reste à faire, écart** : aide pure `src/core/timesheets/summary.ts`, sans base ni horloge. Prévu = champ de charge
  de l'élément (`loadField`) ; réalisé = somme des temps ; reste à faire = valeur réestimée si elle existe, sinon `max(prévu − réalisé,
  0)`, avec sa source dite (« calculé » ou « réestimé par X le … ») ; écart = réalisé + reste à faire − prévu. Élément sans prévu :
  réalisé seul, sans écart. Essais unitaires rouges d'abord, au moins trois mutations tuées (reste négatif, réestimation ignorée,
  élément terminé ou annulé mal traité).
- **Réestimer le reste à faire** d'un élément : par la personne en charge de l'élément ou le Responsable de projet ; retirer la
  réestimation rend le calcul. Essai d'intégration et e2e.
- **Écran** : onglet de projet « Temps » (ordre 33, fixé par la coordination : Ressources de BAO-5 32, Temps 33, BAO-10 34 ;
  groupe `pilotage`, visible si la méthode configure la charge) : grille de la
  semaine (lignes : éléments, colonnes : jours), personne choisie (soi par défaut), totaux par jour et par élément ; tableau
  « prévu, réalisé, reste à faire, écart » par élément. Clavier, lecteur d'écran (en-têtes de lignes et de colonnes), français, thème
  clair et sombre (jetons de `styles.css` seulement). e2e : saisie d'une semaine, correction, réestimation, tableau juste.
- **Droits — mise à jour de la relance 3 (réponse du propriétaire, 2026-11-20, D-261)** : un **Valideur saisit ses propres temps** (pas
  ceux des autres), même sans droit de modifier les éléments ; l'Observateur reste en lecture seule. La saisie tient à un **droit
  nommé** porté par les rôles, jamais au nom d'un rôle : voir la section « Relance 3 (D-261) » du journal et la demande D14. La phrase
  de la relance 2 ci-dessous (« seul un compte qui peut modifier les éléments du projet saisit ») **ne vaut plus telle quelle**.
- **Droits — mise à jour de la relance 2 (réponse du propriétaire à la question 1, 2026-11-19, D-260)** : seul un compte qui peut
  modifier les éléments du projet saisit ses temps et réestime ; un Observateur lit seulement. `timesheets.set` et
  `timesheets.setRemaining` ne sont plus « toujours permises » : écritures ordinaires du groupe `items`, portée du projet. Les deux
  puces ci-dessous qui disent le contraire (« `timesheets.set` est donc toujours permise », « Observateur : il saisit ses propres
  temps ») sont gardées pour l'histoire et **ne valent plus**.
- **Droits** (proposition prudente, question 1) : chacun saisit et lit **ses** temps ; le Responsable de projet et l'Administrateur
  saisissent pour une personne du projet (y compris sans compte) et lisent tous les temps du projet ; un compte qui lit le projet
  sans ce droit voit les totaux par élément, jamais le détail d'une autre personne. Essais en équipe (intégration et e2e), aucun refus
  inscrit au Journal par une lecture facultative.
  - Le Contributeur n'a aucune écriture du groupe `finance` (`presets.ts` l. 41-52) : `timesheets.set` est donc « toujours
    permise » avec contrôle de l'appelant (`always(…)` et `callerChecked: true`, comme `workcal.setPerson`) ; le plafond de
    `tests/unit/access.test.ts` l. 122 monte : demande D3, tu ne modifies pas cet essai.
  - Une méthode « toujours permise » n'a aucune portée de projet. **Avant toute saisie**, le service décide à blanc `items.get`
    sur le projet et l'élément (`checkServiceWrite`, `target.projectId` et `objectId`, `src/backend/modules/types.ts` l. 699-708) ;
    le refus est **le même** pour « non lu » et « inconnu » (aucun signe d'existence). Projet clos, archivé ou prêté :
    `assertWritable`, comme `finance/service.ts` l. 122.
  - Lecture partielle : un temps ou un total d'un élément que le compte ne lit pas n'est ni rendu ni compté (même décision à
    blanc, par élément). Les vues de modules sont filtrées au centre (`access/service.ts` l. 266-284, `MODULE_VIEWS`), où
    `timesheets.*` n'est pas : si la décision à blanc ne suffit pas, demande d'ajout à `MODULE_VIEWS`.
  - Sans le droit de détail, le total d'un élément n'est rendu **ni par jour ni par semaine**, seulement cumulé : un élément porté
    par une seule personne donnerait sinon ses temps. Limite dite à l'écran (question 1).
  - Un compte lié à aucune personne de la liste (`people.accountId`, `core/people/index.ts` l. 33-34) ne peut pas saisir : l'écran
    dit de demander le rattachement ; aucune personne n'est créée en silence. « Une personne du projet » : il n'existe pas
    d'appartenance au projet, la liste est celle de l'espace ; le Responsable choisit dans cette liste.
  - Essais : compte limité à un autre projet (refus sans signe d'existence) ; compte limité à un type d'élément ; Observateur (il
    saisit ses propres temps comme tout compte : appliqué en attendant, question 1) ; compte sans personne liée.
- Une section au guide, chapitre 6.

Étape 2 (après intégration de BAO-5 étape 1) :

- `finance.workload` compte, pour un élément qui a des temps ou un reste réestimé, le **reste à faire** au lieu de la charge entière,
  réparti de demain (date du serveur) à la fin de l'élément ; la phrase de `workload.ts` l. 572 dit la nouvelle règle. Sans aucun
  temps : résultat identique à aujourd'hui (essais existants de la charge relancés). Essai unitaire : 10 j prévus, 4 j passés,
  6 j restants comptés.
- Élément **en retard** (fin passée) qui garde un reste : appliqué en attendant, le reste est compté « non planifié » et l'écran
  le dit (question 4) ; il n'est jamais reporté sur une date inventée. Essai.
- Élément **affecté à plusieurs personnes** (BAO-5) : le reste à faire (un nombre par élément) est réparti selon les parts de
  BAO-5. Essai : 10 j, 60 % et 40 %, 4 j passés → 6 j restants, 3,6 j et 2,4 j.
- Le même reste entre dans le recalcul de la charge en lecture partielle (`access/service.ts`, passage borné) : un compte à lecture
  partielle voit la même règle que les autres sur les éléments qu'il lit. Essai.
- Prévu par personne d'après les affectations de BAO-5 (part × charge), lu par sa clé de service.
- Aide pure du **réalisé valorisé** (temps × taux appliqué de BAO-5, daté) dans `src/core/timesheets/`, pour BAO-8 et BAO-24.
  Elle ne touche pas `computeBudget`. Elle ne rend que des **totaux par période**, jamais une ligne par personne, sauf au compte
  qui a le droit du taux (fiche BAO-5 : tout coût suit le même droit que le taux).

## Fichiers attribués (seuls modifiables)

- `src/core/timesheets/**`
- `src/backend/modules/timesheets/**`
- `src/core/contracts/api/timesheets.ts`
- `src/renderer/features/timesheets/**`
- `tests/unit/bao4-*.test.ts`
- `tests/integration/bao4-*.test.ts`
- `tests/unit-web/bao4-*.test.ts`
- `tests/unit-web/bao4-*.test.tsx`
- `tests/e2e/bao4-*.spec.ts`
- `tests/fixtures/bao4/**`
- `docs/chantiers/BAO-4-TEMPS-PASSES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import et une ligne `timesheetsModule` en fin de `BACKEND_MODULES`.
- `src/renderer/features/registry.ts` : une ligne d'import et une ligne `timesheetsFeature` dans la liste.
- `src/core/contracts/api/index.ts` : une ligne d'import, une entrée `timesheets: timesheetsParams` avec son commentaire, et l'ajout en
  **fin** de ligne de `& TimesheetsApi` (l. 47) et des deux noms (l. 118-119). BAO-5 et d'autres modules nouveaux de la vague
  allongent les mêmes lignes : conflit certain, fusion à la main par l'orchestrateur.
- `src/core/access/catalog.ts` : un bloc commenté « BAO-4 — début / fin du bloc du chantier », placé **juste après le bloc BAO-5**
  (lui-même juste après `'portfolio.setCapacity'`, l. 460), **avant** « Jours de travail » ; groupe `finance` existant, aucun groupe
  nouveau. Emplacement fixé par la coordination : BAO-27 garde la place après `'workcal.setPerson'` (l. 473-481), n'y écris pas.
- `src/backend/modules/sync/recovery-fields.ts` (zone **SD**, active) : un bloc commenté BAO-4 placé **juste après le bloc BAO-5**
  (lui-même juste après `'portfolio.setCapacity'`, l. 195), une entrée `station(...)` par écriture. BAO-27 garde la place après
  `'workcal.setPerson'` (l. 199).
- `tests/unit/migrations-frozen.test.ts` : une ligne d'empreinte par migration nouvelle `timesheets.NNNN_*`, avec un commentaire
  BAO-4.
- `tests/integration/f3b-garde-inventaire.test.ts` : l'essai **l'exige** (inventaire fermé des écritures, en-tête l. 1-10). Un bloc
  d'ajout commenté « BAO-4 (ajout seul) » : tes écritures passent par `assertWritable` dans le service et se classent en
  conséquence (`BY_SERVICE` et chemin du module, l. 64) ; une écriture qui ne vise aucun projet va dans `EXCEPTIONS` (l. 92 et
  suivantes) avec sa raison.
- `docs/guide/06-risques-budget.md` : une section nouvelle « Temps passés », placée **juste avant** « Au tableau de bord » (l. 173).
  Aucune phrase existante modifiée.

## Passages bornés

- `src/backend/modules/backup/anonymize.ts` : **aucun passage** (seul titulaire : SAV-ANON-COURRIELS, CH-130). Tu n'y touches pas :
  voir la demande D1.
- Étape 2 seulement, **après l'intégration de BAO-5 étape 1** :
  - `src/core/finance/workload.ts` (fonction `UC18.charge-projet` ; la coordination accorde) : seulement un paramètre facultatif
    de plus (`remaining`), en fin des signatures de `computeWorkload` et `computeWorkloadDetailed`, son usage dans la boucle des
    éléments (charge = reste à faire quand il est connu), et la phrase l. 572. Sans le paramètre : code inchangé.
  - `src/backend/modules/finance/service.ts` : seulement `workload()` (l. 52-59), lecture du reste à faire par une clé de service du
    noyau, comme la liste des personnes.
  - `src/backend/modules/access/service.ts` (zone UC08/SEC, sans session ; **passage accordé par la coordination**) : seulement,
    dans `workloadOfReadItems` (l. 1900-1937, appel de `computeWorkload` l. 1925-1933), la lecture du reste à faire par la même
    clé de service et son passage à `computeWorkload`, **limitée aux éléments lus**. Sans cela, deux comptes verraient deux
    charges, et la phrase l. 572 dirait une règle non appliquée. Essai en lecture partielle. Séquence sur ce fichier : BAO-5
    étape 1, puis toi (étape 2), puis BAO-5 étape 2 (BAO-10 y ajoute ailleurs, dans `MODULE_VIEWS` : la coordination fusionne).
  - La charge partagée (`src/core/portfolio/workload.ts` l. 270, zone SEC pour `portfolio/service.ts`) n'est pas dans cette étape :
    écris une demande si elle doit suivre.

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

## Précisions du moment A pour BAO-4

**Ordre et découpage avec BAO-5 et BAO-8 (proposition au coordinateur, la même que dans la fiche BAO-5)**

- **BAO-4 étape 1** et **BAO-5 étape 1** en même temps : modules nouveaux distincts, inventaires à des places distinctes ; aucune
  des deux ne touche `budget.ts` ni le contrat `finance.ts`. Puis intégration de BAO-5 étape 1, puis **BAO-4 étape 2** (seul titulaire
  du passage sur `workload.ts` pendant ce temps), puis BAO-5 étape 2, puis la partie de **BAO-8** qui remonte coût des ressources et
  réalisé valorisé au budget (BAO-8 seul sur `budget.ts` et `finance.ts`).
- Toutes tes méthodes sont `timesheets.*`. Aucune méthode `finance.*` nouvelle.
- L'aide du réalisé valorisé (étape 2) est figée à ton intégration ; BAO-8 et BAO-24 l'importent. La changer ensuite : demande.

**Ce qui existe déjà (règle CH-12 : réutiliser, ne pas réécrire)**

- Prévu : le champ de charge de chaque type (`loadField`), lu par `resolveFinanceConfig` (`src/core/finance/config.ts` l. 139) —
  importe-le, ne recopie pas la configuration. Catégories d'état « terminé » et « annulé » : `stateCategory` comme dans
  `workload.ts` (l. 440-445) ; un élément annulé n'a pas de reste à faire ; un élément terminé a un reste nul.
- Personne : une **personne de la liste** (`directoryOf`, `core/people/index.ts` l. 59 ; `personResolver` l. 89 pour un nom saisi
  et ses alias). Lecture côté serveur par la clé `PEOPLE_DIRECTORY_SERVICE` (l. 73-77). Pas d'autre règle de comparaison des noms.
- « Chacun écrit les siens » existe déjà pour les jours de travail : `workcal/service.ts` l. 70-93 (`may`, décision à blanc par
  `checkServiceWrite`, sans trace ; `writesForOthers`) et l. 199-220 (refus d'écrire pour un autre compte). Suis ce modèle, et le
  rapprochement compte ↔ personne par `people.accountId` (`core/people/index.ts` l. 34).
- Jours de travail d'une personne (pour signaler un jour non travaillé) : `readCalendars` (`backend/modules/workcal/read.ts`), lu
  comme le fait déjà `finance/service.ts` (import l. 11, `workDays()` l. 67-75, repli `null` si illisible), puis `calendarFor` et
  `workloadDaysResolver` (`workload.ts` l. 219). Vérifié au moment A : `lint:boundaries` **n'admet pas** cet import depuis ton
  module (liste fermée d'exceptions, `scripts/check-boundaries.mjs` l. 40-61, zone COORD) : demande D2, versée par la coordination.
  En attendant, le signalement se fait à l'écran par `workcal.get`. Ne recalcule pas un calendrier.
- Semaines : `periodOf` et `periodsBetween` (`workload.ts` l. 48 et 62 : semaine du lundi au dimanche). Dates : `isIsoDate`,
  `formatDateFr` (`core/domain/dates.ts`).
- Onglets de projet : modèle de `features/finance/index.tsx` l. 13-38 (`projectTabs`, `hasWorkloadBlock`).
- Droits sans trace à l'écran : `callIfAllowed` et `permissionFor` (`src/renderer/components/permissions.ts` l. 80-94) pour toute
  lecture facultative (temps d'une autre personne, tableau du projet). Jamais un appel « pour voir » qui inscrirait un refus au Journal
  en équipe (défaut trouvé à D-257).

**Données personnelles et droits**

- Minimisation : un temps ne garde que l'élément, la personne, le jour, la quantité, et qui l'a saisi et quand. **Aucune note libre,
  aucune heure de début ni de fin**, aucune localisation. (Si une note devenait utile, c'est une question au propriétaire.)
- Le détail par personne ne sort du serveur que pour la personne elle-même, le Responsable de projet ou l'Administrateur : filtre du
  service, essais en équipe. Un compte limité à un projet ne voit rien d'un autre projet (ni titre, ni total).
- Catalogue : bloc commenté BAO-4, groupe `finance`, aucun groupe nouveau. Si une lecture est refusée par le catalogue au
  Contributeur, au Valideur ou à l'Observateur, `tests/unit/presets-sans-assistant.test.ts` (l. 27-33) devient rouge : **ne le
  modifie pas**, écris une demande. Un filtre du service (méthode « toujours permise » avec contrôle de l'appelant, comme
  `workcal.setPerson`, catalogue l. 473-481) l'évite ; dis ton choix au journal.
- Export anonymisé : range la personne par **`person_id`** (aucune colonne de nom) ; `*_by` est déjà reconnu (`anonymize.ts`
  l. 52-77). Le classement des tables nouvelles dans `anonymize.ts` et dans l'inventaire fermé de SAV-ANON-COURRIELS (R5 de sa
  fiche : une table nouvelle non classée rend son essai rouge) passe par la **demande D1** ; tu ne touches pas ce fichier. L'essai
  « export anonymisé avec des temps, aucun nom en clair » est reporté à l'intégration (écrit par l'orchestrateur après
  SAV-ANON-COURRIELS).
- **Aucune surveillance individuelle** : aucun classement, aucune note, aucune alerte « feuille non remplie », aucun total comparé
  entre personnes. L'écart se lit **par élément** ; la vue par personne sert à la saisie et au Responsable, sans mot d'évaluation.
  Le guide dit à quoi servent les temps (suivre l'avancement et le reste à faire d'un élément, pas juger une personne).
- **Journal** : un événement de saisie dit qui a saisi et pour qui, **sans jour ni quantité** (comme `workcal.setPerson`,
  `workcal/service.ts` l. 196-197) ; aucun événement par cellule de la grille. Essai.
- **Envois à l'IA** : aucun temps saisi dans un envoi ; ne touche ni `AMOUNT_FIELDS`
  (`src/backend/modules/providers/contexts/classes.ts` l. 52) ni `src/backend/modules/providers/**`. Essai : aperçu d'un envoi, sans
  aucun temps.
- **Purge** : projet supprimé définitivement : ses temps et ses réestimations sont purgés dans la même transaction (essai) ; si le
  module ne peut pas s'y brancher sans toucher un fichier d'un autre, demande. Personne retirée de la liste : ses temps restent
  comptés dans le réalisé, **sans nom** ; le Responsable de projet peut les effacer.
- **Limite à écrire au guide** : les tables sont propres au poste ; un temps saisi sur un poste ne se voit pas sur un autre tant que
  le partage en équipe est en pause (réponse du propriétaire, D-259 : « on verra une fois tout le reste terminé »).

**Pièges**

- Unité : la quantité est dans l'unité de la méthode **au moment de la saisie** ; garde l'unité avec le temps. Après une migration
  de méthode vers une autre unité, un temps d'une autre unité n'est ni compté ni converti, et l'écran le dit (même règle que les
  capacités, écart EC-26, `splitCapacities` `workload.ts` l. 344).
- Élément supprimé, à la corbeille, restauré : aucune clé étrangère vers `items` ; les temps d'un élément supprimé ne comptent plus,
  ne sont jamais effacés en silence, et reviennent à la restauration. Essai.
- Personne fusionnée ou retirée de la liste : les temps suivent la personne gardée ; ceux d'une personne retirée restent comptés
  dans le réalisé de l'élément, sous la mention « personne retirée ». Essai.
- Tables propres au poste avec `project_id` : classe et portée à vérifier (`projectfile/select.ts` l. 74-93 ; `checkTableScopes`,
  modèle `tests/integration/connectors-portees.test.ts`).
- Inventaires à tenir : `src/backend/modules/sync/recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` ;
  `tests/integration/f3b-garde-inventaire.test.ts` ; `tests/unit/migrations-frozen.test.ts` ;
  `tests/integration/connectors-portees.test.ts` ; `tests/unit/presets-sans-assistant.test.ts` ; catalogue
  `src/core/access/catalog.ts` (plafond de `tests/unit/access.test.ts` l. 122 si une règle spéciale s'ajoute).
- Essais d'autres chantiers qui figent une liste (méthodes, tables, modules, onglets de projet) et deviendront rouges : ne les
  modifie pas, nomme-les en demande ; l'orchestrateur les adapte.
- Étape 2 : la phrase « pas de reste à faire » existe aussi dans la charge partagée (`src/core/portfolio/workload.ts` l. 270). Si la
  charge du projet change de règle et pas la charge partagée, les deux écrans diront deux règles : dis-le en limite et écris la
  demande.

**Risques de chevauchement dans la vague D-259**

- BAO-5 (ressources) : mêmes fichiers partagés, à des places différentes ; `workload.ts` avant toi.
- BAO-8 (budget complet) : tient `budget.ts` et `finance.ts` ; importe ton aide du réalisé valorisé (étape 2).
- BAO-2 (sous-tâches) : il ne touche pas `workload.ts` (sa fiche l. 300-301). Un parent et ses enfants portant chacun une charge
  ou des temps : le prévu est compté deux fois ; limite à écrire au journal et au guide, non corrigée ici.
- BAO-27 (congés) : un jour de congé est un jour non travaillé ; la saisie y est signalée, pas refusée.
- BAO-21 (notifications et visa) : un visa des feuilles de temps n'est pas dans ta mission (question 3).
- BAO-24 (valeur acquise) : viendra après toi et BAO-8 ; elle lit le réalisé daté.
- BAO-16 (exports et impression) : un export des temps n'est pas dans ta mission ; dis-le en limite.

## Relance D-264 (moment A du 2026-11-20)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7 : relance = lancement). Arbre lu : `integ-g54` (produit
assemblé de la vague D-262, non poussé), où les étapes 1 et 2 et les relances 1 à 4 de BAO-4 sont présentes. Rien n'est
construit ici. La relance est découpée en **quatre étapes vérifiables seules**, livrées dans l'ordre **R-a, R-d, R-b, R-c**
(R-d s'appuie sur la règle des dates de R-a ; R-b et R-c ajoutent chacune une migration et touchent le même contrat : jamais en
même temps). **R-a puis R-d avant BAO-5 étape 2, ou après son intégration, jamais pendant** (même fichier `workload.ts`). *(Orchestrateur, moment A, D-264, après relecture.)*
R-b n'est jamais assemblée sans R-b1, ni R-c sans R-c1 (porte d'intégration : leurs essais rouges d'export anonymisé). *(Orchestrateur, moment A, D-264, après relecture.)*

**Décisions citées (D-264, `docs/DECISIONS.md`, mot pour mot)** — Temps passés (BAO-4) :

- reste à faire (question 2) : « Calculé puis corrigeable (Recommandé) » ;
- visa (question 3) : « laisser le choix et avoir les deux possibilité : Pas de validation et visa (laisser le chef de projet
  paramétré le temps du visa , hebdo, semestriel ...) » ;
- reste d'une tâche dont la fin est passée (question 4) : « "non planifié" par contre il faudrai avoir une alerte ou quelque
  chose qui nous l'indique et surtout nosu dit qu'il faut le planifier et le mettre a jour pour avoir le moins d'écart possible
  et pourquoi pas avoir des prosition par toi qu'on valide ou non » ;
- note libre (question 5) : « Note facultative » ;
- ligne au Journal (question 7) : « Une ligne par saisie » ;
- tâche annulée dans le prévu (question 8, reformulée : 10 h prévues, annulée après 3 h) : « Non, il retire les 10 h » ;
- saisie sur une tâche terminée ou annulée (question 9) : « Autorisé » ;
- tâche terminée dans la charge (question 11) : « si c'est le calcul de la charge total du projet sa doit compter, si c'est la
  charge déja réalisé sa doit compter, si c'est la charge restante du projet sa ne doit pas compter » ;
- départ du reste à faire (question 12) : « à partir d'aujourd'hui car tout dépend de l'heure a laquel on regarde donc la
  charge du jour doit etre compter au jour J » ;
- tâche sans charge avec un reste saisi (question 13) : « Oui, pour ces 5 h (Recommandé) ».
- **Renvoyées au sujet « équipe et droits »** (D-264) : « BAO-4 : rattachement d'une personne à un compte, mise à jour des rôles
  « Valideur » existants » (questions 6 et 10). La relance **n'exige rien du partage en équipe au-delà de l'existant** : les tables
  restent propres au poste, aucun rôle prédéfini ni rôle existant n'est changé, aucune règle de rattachement n'est ajoutée.

Questions 2, 7 et 13 : **confirmées**, aucun code de plus (déjà appliquées). Questions 3, 4, 5, 8, 9, 11, 12 : appliquées par
les étapes ci-dessous.

**UC** : UC-18 (temps saisis, prévu contre réalisé, reste à faire, charge restante) ; aucun UC clos. Données personnelles :
étapes R-b et R-c.

### Étape R-a — règles de calcul (niveau proposé : N1, Opus 5.5, effort moyen)

Raison du niveau : calcul pur et une règle d'écriture levée (un refus retiré) ; aucun droit, aucune donnée nouvelle.

**Ce qui change (vérifiable)**

1. **Tâche annulée retirée du prévu** : dans le tableau « prévu, réalisé, reste à faire, écart », un élément annulé garde sa
   ligne et son prévu affiché « 10 h — retiré du prévu (élément annulé) », mais **son prévu ne compte plus dans le total du prévu**
   (charge totale) ni dans le prévu par personne ; ses heures faites (3 h) **restent** dans le réalisé (ligne et total) ; il n'a ni
   reste ni écart. Cas de la question : total prévu −10 h, total réalisé +3 h.
2. **Saisie permise sur une tâche terminée ou annulée** : `timesheets.set` et `timesheets.setFor` acceptent un temps **nouveau**
   sur un élément terminé ou annulé ; la grille de la semaine les propose (groupe « Terminés et annulés », replié par défaut, pour ne
   pas encombrer la grille : proposition). Un élément terminé garde un reste nul ; un annulé n'a pas de reste.
3. **Tâche terminée dans la charge** : comptée dans la **charge totale** (prévu total) et dans la **charge réalisée** (réalisé) ;
   **pas** dans la **charge restante** : reste nul dans le tableau (déjà). **Question 14 répondue (D-265, option A)** *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* :
   dans l'onglet « Charge » (`finance.workload`, et son recalcul en lecture partielle), **une tâche terminée ne compte jamais** ;
   la case « compter les terminés » de la méthode (`includeDone`) **n'a plus d'effet sur cet onglet** (le guide le dit ; le libellé
   du Studio, `ModulesEditor.tsx` l. 483, est à changer par son titulaire : Demande R-a2) ; les trois chiffres « charge totale »,
   « charge réalisée », « charge restante » restent écrits dans le pied du tableau de l'onglet « Temps ». Le **portefeuille**
   (`src/core/portfolio/workload.ts`) appelle la même fonction (`computeWorkloadDetailed`, l. 170) : **dès R-a**, ses chiffres excluent
   les terminés ; sa phrase (l. 270) et son compteur `includeDoneProjects` (l. 151 et 167) sont donc corrigés **dans R-a** (passage
   borné ci-dessous). *(Orchestrateur, moment A, D-265, après relecture.)* Le **coût** de BAO-5 (`src/core/resources/cost.ts` l. 154, 216) lit encore `includeDone` : **Demande R-a3
   à BAO-5 étape 2**, réduite au coût (ci-dessous).
4. **Reste compté dès aujourd'hui** : le reste à faire est réparti **à partir du jour même** (jour local du poste, déjà lu par
   `remainingForWorkload`), aujourd'hui compris, jusqu'à la fin de l'élément ; un élément dont la fin (ou la seule date) est
   **aujourd'hui** garde son reste planifié aujourd'hui ; il n'est « non planifié » que si cette date est **avant** aujourd'hui.
   Les phrases de la charge le disent (« réparti à partir du … inclus »).

**Fichiers et passages bornés** (lignes vérifiées dans `integ-g54`)

- `src/core/timesheets/summary.ts` (chantier) : en-tête l. 4-13 (règle de l'annulé) ; `totals.planned` l. 153 : sans les lignes
  `status === 'cancelled'` ; champ nouveau facultatif de ligne `plannedCounted: boolean` (ou équivalent, au choix de la session).
  Rien d'autre (reste, réestimation, écart inchangés).
- `src/core/timesheets/workload.ts` (chantier) : en-tête l. 4-7 (« un élément terminé suit le réglage de la méthode ») corrigé ;
  `plannedByPerson` : aucun prévu pour un élément annulé (appelant, `service.ts`).
- `src/backend/modules/timesheets/service.ts` (chantier) : **bloc 4 l. 388-400 retiré** (refus « aucun temps nouveau ne s'y
  saisit ») ; lignes de la semaine l. 269-271 : un élément terminé ou annulé est rendu même sans temps de la semaine (statut déjà
  rendu) ; prévu par personne sans les annulés. Rien d'autre (droits, personne, unité, Journal inchangés).
- `src/renderer/features/timesheets/TimesheetTab.tsx` et `model.ts` (chantier) : cases désactivées l. 70 et l. 166-169 et texte
  `CLOSED_CELL_REASON` (`model.ts` l. 74-76, emploi `TimesheetTab.tsx` l. 215) retirés ; groupe « Terminés et annulés » ; pied du tableau l. 388-405 (trois mots, prévu de
  l'annulé barré ou dit « retiré du prévu »).
- `src/core/finance/workload.ts` (fonction `UC18.charge-projet`, **passage borné de l'étape 2 étendu**, à accorder par la
  coordination) : commentaire l. 370-375 ; `tomorrow` l. 463-465 remplacé par le jour même (`asOf`) ; l. 470-475 : un élément de
  catégorie « terminé » est **toujours** sauté (`if (cat === 'done')`, sans `!config.includeDone`), avec ou sans le paramètre
  `remaining` (question 14, option A) *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* ; l. 487-494 :
  « fin avant aujourd'hui » au lieu de « avant demain » ; phrases l. 379-384 (`workloadLateRemainingText` : « avant le … »), l. 586
  (`remainingRule` : « à partir du … inclus ») et l. 607-612 (les deux branches `config.includeDone` remplacées par une seule
  phrase : « éléments terminés et annulés exclus : l'onglet montre le travail qui reste à faire » ; D-265) ; **export** d'une aide `workloadDateKeys(def, config)` tirée de la résolution des clés de dates l. 453-454
  (`cfg.startField ?? type.roles?.start`, `cfg.endField ?? type.roles?.due`), employée par `computeWorkloadDetailed` et par R-d
  (Demande R-a1, complétée) *(Orchestrateur, moment A, D-264, après relecture.)*. Rien d'autre. **Sans le paramètre `remaining`,
  le résultat change seulement pour une méthode qui coche `includeDone`** (ses terminés ne comptent plus) : essais existants de la
  charge qui cochent la case à relever et à mettre en demande (D-265).
- `src/core/portfolio/workload.ts` (RES-PERS2, **clos** : passage par la coordination) : **passage borné** — la phrase l. 270
  (« … sauf si la méthode d'un projet demande de compter les objets terminés … ») réécrite (« objets terminés et annulés exclus ») et
  le compteur `includeDoneProjects` (l. 151, 167) retiré avec sa mention. Rien d'autre (le calcul suit déjà `computeWorkloadDetailed`,
  l. 170). *(Orchestrateur, moment A, D-265, après relecture.)*
- `docs/guide/06-risques-budget.md` (section du chantier) : phrases rendues fausses — « Sur un élément terminé ou annulé, aucun
  temps nouveau ne se saisit » (l. 385), départ « du lendemain » et « non planifiée » (l. 399-405), limite « si la méthode compte les éléments terminés dans la charge… »
  (l. 409-410). Rien d'autre. (R-c corrigera « pas de validation des feuilles », l. 410.)

**Contrats** : `src/core/contracts/api/timesheets.ts` (chantier, seul titulaire) : un champ facultatif de ligne du tableau (point 1)
et le commentaire de `timesheets.set` ; entrée § 8 écrite au journal (demande, comme D17). `finance.ts` : non touché.

**Essais rouges d'abord**

- Unitaires : `tests/unit/bao4-*.test.ts` — annulé : 10 prévues, 3 faites → total prévu sans les 10, total réalisé avec les 3,
  pas d'écart ; terminé : prévu au total, réalisé compté, reste 0 ; `computeWorkload` avec un élément terminé et `includeDone: true` :
  **aucune** charge pour lui, avec et sans `remaining` (rouge aujourd'hui : charge saisie entière) ; phrase unique des terminés *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* ; reste de 6 j d'un élément qui
  finit dans 3 jours : 2 j aujourd'hui, demain, après-demain (et non plus sur 2 jours) ; fin aujourd'hui : planifié, non
  « non planifié » ; fin hier : « non planifié ». Mutations : départ au lendemain, terminé compté au restant du tableau, terminé compté par la case `includeDone`, annulé compté au
  prévu.
- Intégration : `tests/integration/bao4-temps.test.ts` — temps nouveau sur un élément terminé et sur un annulé accepté (rouge
  aujourd'hui : `VALIDATION`) ; une ligne au Journal par enregistrement (inchangé) ; `finance.workload` après la saisie.
- E2E sur le produit construit (`tests/e2e/bao4-temps.spec.ts`) : saisie sur un élément terminé depuis le groupe replié ; pied du
  tableau avec les trois mots ; onglet « Charge » **sans** l'élément terminé, même sur une méthode qui coche « compter les terminés » *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*.
- Deux postes : **sans objet** (aucune donnée nouvelle ; les temps restent propres au poste ; `bao4-deux-postes.test.ts` rejoué).
- Essais d'autres zones qui peuvent rougir, à mettre en demande : essais de la charge (`tests/unit/finance.test.ts`,
  `tests/unit/bao5-*`, `tests/integration/bao4-charge.test.ts`, `tests/integration/bao5-relance1.test.ts` l. 65-95), essais de la
  charge partagée du portefeuille (phrase et compteur), `tests/unit/bao24-valeur-acquise.test.ts` (n'emploie pas la charge :
  vérifier qu'il reste vert). *(Orchestrateur, moment A, D-265, après relecture.)*

**Export anonymisé et rejeu** : aucune donnée nouvelle : rien.

### Étape R-d — alerte « à replanifier » et propositions de date (niveau proposé : N1, Opus 5.5, effort moyen)

Raison du niveau : calcul pur sur des données que l'écran lit déjà ; la date choisie s'écrit par la modification ordinaire d'un
élément (droits existants) ; aucune donnée personnelle nouvelle, aucune IA.

**Ce qui change (vérifiable)**

1. **Alerte** : un élément **ouvert** dont la fin (ou la seule date) est **avant aujourd'hui** et qui garde un **reste à faire
   positif** est listé dans une section « À replanifier » en tête de l'onglet « Temps » (« 3 éléments à replanifier : leur fin est
   passée et il leur reste du travail ; mettez leur date à jour pour réduire l'écart »), et la phrase de l'onglet « Charge »
   (`workloadLateRemainingText`) y renvoie. L'élément reste compté « non planifié » (réponse du propriétaire). L'alerte porte sur un
   **élément**, jamais sur une personne (le guide dit déjà : « ni classement, ni alerte de feuille non remplie »).
2. **Propositions de date calculées par le produit** — **lecture d'ORCH** de « pourquoi pas avoir des prosition par toi » (D-264, à
   corriger par le propriétaire s'il l'entend autrement) : les propositions sont **calculées par le produit, sans IA** ; limite
   écrite au guide : aucune proposition ne vient de l'assistant (une proposition par l'assistant serait un ajout facultatif, plus
   tard) *(Orchestrateur, moment A, D-265, après relecture.)* — (règle écrite à l'écran avec les nombres employés), pour la date de
   fin de l'élément (le champ de fin de la charge : `cfg.endField ?? type.roles?.due`, lu par l'aide exportée `workloadDateKeys` de R-a) :
   - **P1 « au rythme prévu »** : rythme = prévu ÷ jours de travail de la période prévue (début → fin, calendrier de la personne en
     charge, sinon de l'équipe, sinon jours du calendrier, et c'est dit) ; nouvelle fin = le jour de travail où le reste est épuisé
     à ce rythme, **aujourd'hui compris** (règle de R-a) ;
   - **P2 « selon la capacité »** : seulement si la personne en charge a une capacité saisie dans l'unité et la période de la
     méthode (`WorkloadResource.capacity`, lue par `finance.workload` sous `callIfAllowed`) : rythme = capacité ÷ jours de travail
     de la période ; même calcul ;
   - aucune proposition calculable (pas de prévu, pas de début, pas de capacité) : la phrase dit pourquoi ; jamais de date inventée ;
   - P1, **zéro jour de travail** sur la période prévue (calendrier tout fermé) : non calculable, phrase ; P2 : la phrase dit que la
     capacité **ne tient pas compte des autres charges** de la personne ; élément **à plusieurs affectés** (BAO-5) : P1 et P2 emploient
     le calendrier et la capacité de la **personne en charge** de l'élément (champ ressource), et la phrase le dit (m9). *(Orchestrateur, moment A, D-264, après relecture.)*
   - **Source des dates (m7)** : l'onglet « Temps » ne lit aujourd'hui ni éléments ni dates (`TimesheetTab.tsx` l. 455-467 :
     `timesheets.week`, `timesheets.summary`, jours de travail, droit), et `TimesheetSummaryRow` (`timesheets.ts` l. 75) n'en porte
     pas : R-d lit les éléments par `callIfAllowed('items.list', …)`, **sur les seuls éléments lus** ; le **jour de référence** est
     celui du serveur (`asOf`, jour local du poste lu par le service, comme `remainingForWorkload`), rendu par `timesheets.summary`,
     **jamais l'horloge de l'écran**. *(Orchestrateur, moment A, D-264, après relecture.)*
3. **Une personne valide ou non** : « Appliquer cette date » écrit la fin par `items.update` (méthode existante, droits du compte,
   Journal et réplication ordinaires d'un élément) ; le bouton n'est montré que si `permissionFor('items.update', projectId)` rend
   `'yes'` ; `items.update` a la portée `item()` (`catalog.ts` l. 263) : `permissionFor` peut rendre `'partial'`, qui **ne montre pas
   le bouton** (prudent) ; sinon la proposition est lue sans bouton, aucun refus inscrit. Un refus du service (projet clos, prêté,
   version de l'élément périmée) s'affiche tel quel, **rien n'est gardé** (m8). *(Orchestrateur, moment A, D-264, après relecture.)* « Ne pas appliquer » ferme la proposition ; **rien n'est
   gardé** (proposition appliquée ; ancienne question 15 retirée *(Orchestrateur, moment A, D-264, après relecture.)*) : l'alerte revient tant que la condition tient.

**Fichiers et passages bornés**

- `src/core/timesheets/replan.ts` (nouveau, chantier) : `lateItems(...)` et `proposeEnd(...)`, purs ; réemploie `periodOf`,
  `workWeightBetween` (`src/core/domain/workdays.ts`) et `workloadDateKeys` (`workload.ts`, exportée par R-a) — importées, jamais
  recopiées (CH-12). *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/renderer/features/timesheets/**` (chantier) : section « À replanifier » ; lecture des jours de travail par `workcal.get`
  (déjà lue par l'onglet) et de la capacité par `callIfAllowed('finance.workload', …)`.
- `src/core/finance/workload.ts` : la seule phrase `workloadLateRemainingText` (l. 379-384, déjà dans le passage de R-a) reçoit
  « voir l'onglet Temps, « À replanifier » ». Rien d'autre.
- `docs/guide/06-risques-budget.md` (section du chantier) : un paragraphe « À replanifier ».

**Contrats** : `src/core/contracts/api/timesheets.ts` (BAO-4 seul) : un champ `asOf` (jour du serveur) dans `TimesheetSummary`
(m7) ; écriture par `items.update` existante. *(Orchestrateur, moment A, D-264, après relecture.)*

**Essais rouges d'abord**

- Unitaires (`tests/unit/bao4-replanifier.test.ts`) : élément fini hier avec 6 j restants, prévu 10 j sur 10 jours de travail
  (rythme 1 j par jour) → P1 = 6e jour de travail à partir d'aujourd'hui inclus (valeur écrite à la main avec un week-end au
  milieu) ; capacité 2 j par semaine de 5 jours → P2 calculée à la main ; reste nul → pas d'alerte ; terminé → pas d'alerte ; fin
  aujourd'hui → pas d'alerte ; sans début → P1 non calculable, phrase ; zéro jour de travail sur la période prévue → P1 non
  calculable, phrase ; élément à deux affectés → calendrier de la personne en charge, dit ; jour de référence = `asOf` du serveur
  (essai qui fixe l'horloge de l'écran à un autre jour). Mutations : départ au lendemain, jours non travaillés
  comptés, alerte sur un élément terminé.
- Unit-web (`tests/unit-web/bao4-*.test.tsx`) : sans droit `items.update`, aucun bouton, aucun appel refusé ; `'partial'` : aucun
  bouton ; refus du service : phrase affichée, rien de gardé ; `items.list` seulement par `callIfAllowed`. *(Orchestrateur, moment A, D-264, après relecture.)*
- E2E (`tests/e2e/bao4-temps.spec.ts` ou `bao4-replanifier.spec.ts`) : élément en retard avec un reste, alerte visible,
  « Appliquer cette date » → fin changée, élément sorti de l'alerte et de « non planifié » ; après relance du produit, la date est
  gardée.
- **Deux postes** : la date validée est une modification ordinaire d'élément (répliquée par le chemin existant) : un essai
  d'intégration vérifie qu'elle passe par `items.update` (opération captée), pas par une écriture du module ; aucun essai nouveau à
  deux postes n'est exigé (chemin déjà couvert).

**Export anonymisé et rejeu** : aucune donnée nouvelle : rien.

### Étape R-b — note facultative à chaque temps (niveau proposé : N3, Fable 5.2)

Raison du niveau : **donnée personnelle** (un texte libre par personne et par jour décrit son travail) ; qui la lit est une règle de
droits.

**Ce qui change (vérifiable)**

1. Chaque temps saisi (élément, personne, jour) peut porter une **note facultative** (une ligne de texte, 500 caractères au plus :
   borne de transport, proposition). Vide : aucune note. Retirer le temps retire la note. **Règles de saisie (m10)** : `note`
   absente = note inchangée ; `null` = note retirée ; texte **rogné** de ses espaces, vide après rognage rendu `null` ; **sauts de
   ligne refusés** (une ligne) ; une note avec une quantité nulle ou vide est **refusée** avec une phrase (« une note accompagne un
   temps : saisissez le temps, ou retirez la note »), jamais ignorée en silence. *(Orchestrateur, moment A, D-264, après relecture.)*
2. **Qui la lit** (question 16 **répondue, D-265** : « La personne et le responsable (Recommandé) ») *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* : la personne elle-même et un compte qui tient `timesheets.setFor` sur le
   projet (Responsable de projet, Administrateur), comme le détail par personne ; **personne d'autre** : jamais dans les totaux, ni
   dans `timesheets.summary` sans ce droit, ni dans un export d'écran, ni dans une source de l'assistant (aucun envoi à une IA).
   **À l'écran (m11)**, sous le champ : « Lue par vous et par qui gère les temps du projet ; personne d'autre. » ; la note d'un temps
   saisi dans **une autre unité** (non compté) n'est **pas affichée**, et l'écran le dit. *(Orchestrateur, moment A, D-264, après relecture.)*
3. **Journal** : « Une ligne par saisie » (D-264) reste sans jour, sans quantité **et sans note** ; la note n'entre jamais dans
   `data` ni `changes` de l'événement.
4. **Fichier du projet** : la note est dans `timesheets_entries`, table propre au poste : elle ne part pas dans le fichier du projet
   (classée « station », comptée dans « non emporté »), comme les temps ; dit au guide.
5. **Export anonymisé** : la note est **retirée** (valeur `null`), comme le montant d'un taux (proposition, plus strict que le
   remplacement des noms connus : un texte libre peut citer un nom inconnu de l'espace).
6. **Journal local des opérations d'un poste relié** (`sync_ops`) : la note n'y est **jamais** gardée (constat B1 de la relecture ;
   la relance 1 avait déjà vu les paramètres `timesheets.*` dans `sync_ops`, demande D12). *(Orchestrateur, moment A, D-264, après relecture.)*
7. **Fusion de deux personnes** (`personMerged`, `service.ts` l. 531-545) : quand deux temps du même élément et du même jour sont
   additionnés, leurs notes sont **jointes par « ; »** et tronquées à 500 caractères ; un temps déplacé garde sa note. *(Orchestrateur, moment A, D-264, après relecture.)*

**Fichiers et passages bornés**

- `src/backend/modules/timesheets/migrations.ts` (chantier) : migration nouvelle `timesheets.0002_note` (`ALTER TABLE
  timesheets_entries ADD COLUMN note TEXT CHECK (note IS NULL OR length(note) BETWEEN 1 AND 500)`, m10) ; l'en-tête de `0001` (« aucune note libre ») n'est pas
  modifié (migration livrée), la nouvelle le dit.
- `src/backend/modules/timesheets/service.ts`, `src/core/timesheets/**`, `src/renderer/features/timesheets/**` (chantier).
- `src/core/contracts/api/timesheets.ts` (chantier) : `cells` l. 138-141 reçoit `note: z.string().max(500).nullable().optional()` ;
  `TimesheetWeek` rend la note de chaque case **seulement** à la personne et à qui tient `timesheets.setFor`.
- `tests/unit/migrations-frozen.test.ts` (partagé) : **une ligne d'empreinte par migration nouvelle** (ici `timesheets.0002_note`),
  commentaire BAO-4 ; la ligne de `timesheets.0001_init` (l. 365) reste **intacte** (m12). *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/backend/modules/backup/anonymize.ts` (CH-130 ; **aucune session de SAV-ANON-COURRIELS n'est active**) : **R-b1, passage borné
  accordé à R-b** — la seule ligne `timesheets_entries: new Set(['note'])` ajoutée à `WITHHELD_COLUMNS` (l. 270-274), et, dans
  `tests/integration/sav-anon-inventaire.test.ts`, **aucune entrée** `note` dans `timesheets_entries` (l. 335-343), règle de cet
  essai pour une colonne retirée, comme `resources_rates.amount` (absente de l'inventaire l. 300-305 ; m12). Rien d'autre ; l'essai rouge d'export anonymisé est la porte d'intégration. *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/backend/modules/sync/service.ts` (zone SD) : **R-b2, passage borné accordé à R-b** (même session, niveau 3) — dans
  `journalTransaction` (l. 1214-1248), à l'`INSERT INTO sync_ops` (l. 1234-1248, paramètre `params` l. 1239) : ne **jamais** y garder
  la note ; `params` nul pour une méthode déclarée non captée **`timesheets.*` seulement** (`uncapturedMethods`,
  `timesheets/index.ts` l. 62) ; aucune autre méthode n'est touchée (m7) *(Orchestrateur, moment A, D-265, après relecture.)*. Rien d'autre. *(Orchestrateur, moment A, D-264, après relecture.)*

**Contrats** : `timesheets.ts` (BAO-4 seul) ; journal § 8 par demande.

**Essais rouges d'abord**

- Unitaires : borne de longueur (500 accepté, 501 refusé) ; note vide ou d'espaces = `null` ; saut de ligne refusé ; `note` absente =
  inchangée, `null` = retirée ; note avec quantité nulle refusée ; contrôle `CHECK` de la migration (insertion directe d'une chaîne
  vide refusée) ; note d'un temps d'une autre unité non affichée (unit-web) ; phrase « qui lit la note » visible sous le champ. *(Orchestrateur, moment A, D-264, après relecture.)*
- Intégration (`tests/integration/bao4-droits.test.ts`, `bao4-temps.test.ts`) : la note est rendue à la personne et au Responsable,
  pas à une Contributrice qui lit le projet ni à une Observatrice ; aucune note dans `history.list` ; temps retiré → note retirée ;
  `access_denial` jamais inscrit par la lecture de l'écran ; export anonymisé d'un espace avec une note citant un nom : `note` nulle
  (essai `bao4-*`, rouge avant R-b1) ;
  **poste relié** : saisie avec une note puis retrait : **aucune note** dans `sync_ops` (rouge aujourd'hui, R-b2) ; fusion de deux
  personnes avec deux notes le même jour : note jointe « a ; b », tronquée à 500. *(Orchestrateur, moment A, D-264, après relecture.)*
- E2E : saisir une note, la relire après relance du produit ; compte sans droit : note invisible.
- **Deux postes** : la note **ne se synchronise pas** (table propre au poste) : essai à deux postes qui prouve qu'elle n'est pas
  envoyée au point (`bao4-deux-postes.test.ts` étendu).
- `tests/integration/bao4-envois-ia.test.ts` rejoué : aucune note dans un envoi à l'assistant.

**Rejeu** : `src/backend/modules/sync/recovery-fields.ts` (partagé, bloc BAO-4 l. 204-207) : inchangé si les méthodes restent les
mêmes (`timesheets.set` / `setFor` en `station(...)`) ; `sync/service.ts` : passage R-b2 ci-dessus (journal local), ni réplication
ni capture. *(Orchestrateur, moment A, D-264, après relecture.)*

### Étape R-c — visa au choix par projet (niveau proposé : N3, Fable 5.2)

Raison du niveau : **droits d'accès** (qui vise, qui règle) et **données personnelles** (état du travail d'une personne nommée).

**Ce qui change (vérifiable)**

1. **Réglage par projet**, dans l'onglet « Temps » (section « Validation des temps », visible à qui tient `timesheets.setFor`) :
   « **Pas de validation** » (défaut : comportement d'aujourd'hui, aucun projet existant ne change) ou « **Visa du chef de projet** »
   avec une **période** : hebdomadaire, mensuelle, trimestrielle, semestrielle (proposition appliquée d'après « hebdo,
   semestriel ... » ; ancienne question 17 retirée). *(Orchestrateur, moment A, D-264, après relecture.)* Semaines du lundi au dimanche et mois civils (`periodOf`, CH-12) ; trimestres et semestres civils.
2. **Qui vise** (question 18 **renvoyée** au sujet « équipe et droits » ; appliqué en attendant) *(Orchestrateur, moment A, D-264, après relecture.)* : le « chef de projet » est lu comme **le compte qui tient
   `timesheets.setFor` sur le projet** (Responsable de projet, Administrateur) — aucun champ « chef de projet » d'une méthode n'est
   une règle, aucun rôle n'est changé. Il vise **une personne et une période** finie. Seul, sur son poste, il vise aussi ses propres
   temps (**proposition appliquée en attendant** ; la trace du visa, qui et quand, le dit). *(Orchestrateur, moment A, D-265, après relecture.)* Rien de plus en équipe (sujet renvoyé).
   **« Seul » (relance 8, m3, décision de la coordination en attendant le sujet « équipe et droits »)** : l'**espace individuel**, c'est-à-dire
   un espace **pas passé en équipe** — `access.status().team` faux (réglage `team` de `access_settings`), déjà lu par le module dans
   `Caller.team` (`timesheets/index.ts`, `caller()`) et par `selfOf` ; aucune autre notion n'est ajoutée (CH-12). Un espace « partagé »
   n'existe qu'en équipe : la synchronisation l'exige (`sync/service.ts`, `requireTeam`). Seul : le compte vise, refuse et retire sur ses
   propres temps. **En équipe** : `approve`, `refuse` et `unapprove` sur les temps de la personne rattachée au compte de l'appel sont refusés
   (`FORBIDDEN`, « Vos propres temps sont visés par un autre responsable du projet. », sans trace) ; la période reste où elle est (« à viser »
   pour un autre viseur) ; la ligne du tableau porte `own: true` et l'écran n'y offre aucun geste. *(Session BAO-4, relance 8.)*
   **Quel que soit l'ordre des gestes (relance 9, C1 ; choix de la session entre les deux propositions de la coordination : la première, dans
   BAO-4 seul)** : en équipe, un visa ou un refus dont l'**auteur est le compte aujourd'hui lié à la personne visée** ne compte pas — règle lue à
   chaque lecture et au verrou, sans rien écrire ni retirer : période « à viser », aucun verrou, temps comptés « non visés », ni trace ni motif
   rendus ; la ligne porte `voided: true` et l'écran le dit. Un autre viseur vise (la ligne sans effet est remplacée) ou la retire. L'auteur est
   son compte (`timesheets_visas.created_by_account_id`, migration `timesheets.0004_visa_author`) ; pour une ligne posée avant, son nom comparé
   au nom et aux autres écritures de la personne liée. En espace individuel, la ligne vaut (le compte y est seul). *(Session BAO-4, relance 9.)*
3. **États** d'une (personne, période) : « ouverte » (période en cours ou à venir), « à viser » (période finie, au moins un temps,
   sans visa : visible au viseur seulement, jamais une alerte sur la personne), « visée » (par qui, quand). « Retirer le visa »
   (même droit) la rend « à viser ». **Une période sans aucun temps n'est pas visable** (refus avec une phrase ; **proposition appliquée en attendant**). *(Orchestrateur, moment A, D-265, après relecture.)*
   **État « refusé »** (question 19 **répondue, D-265** : « Oui, refus avec motif ») *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* : le viseur (même droit que viser) peut
   **refuser** une période « à viser » avec un **motif obligatoire** (une ligne, rogné, 1 à 500 caractères, sauts de ligne refusés) ;
   la personne **lit le motif et corrige** ; dès qu'un temps de cette période est saisi, corrigé ou retiré (par elle ou par le
   viseur), la période **repasse « à viser »** (le refus est levé, sans ligne au Journal : point 6) ; une période **refusée n'est pas
   verrouillée** ; le viseur peut aussi retirer le refus. États complets : ouverte → à viser → visée | refusée → (correction) à viser. *(Orchestrateur, moment A, D-264, après relecture.)*
4. **Effet d'un temps non visé sur les chiffres** (question 20 **répondue, D-265** : « Compté tout de suite (Recommandé) ») *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* :
   **compté tout de suite** partout (réalisé, reste calculé, charge, réalisé valorisé de BAO-8 et BAO-24), comme aujourd'hui ; le
   tableau dit « dont N heures non visées » (N dans l'unité de la méthode : « dont 3 h non visées », « dont 1,5 j non visé ») quand le
   projet est en mode visa, **au seul responsable** (`canManage`, **proposition appliquée en attendant**) ; un temps d'une période
   refusée compte comme non visé. *(Orchestrateur, moment A, D-265, après relecture.)*
5. **Effet du visa** (**proposition appliquée en attendant** *(Orchestrateur, moment A, D-265, après relecture.)*) : les temps d'une période visée sont **verrouillés** (`set` / `setFor` refusés pour ces jours, phrase « période
   visée le … par … : demandez le retrait du visa ») ; la réestimation du reste n'est pas verrouillée. Repasser en « Pas de
   validation » garde les visas comme trace et lève le verrou. **Règle du verrou (m13)** : un jour est verrouillé s'il est couvert
   par un visa **posé** de la personne (`period_start` … `period_end` de la ligne), **quel que soit le réglage de période courant** ;
   un changement de période ne déverrouille ni n'étend rien. **Saisie tardive (m15)** : un temps sur une tâche terminée ou annulée
   (permis par R-a) dans une période visée est refusé par le **même verrou**. *(Orchestrateur, moment A, D-264, après relecture.)*
6. **Journal** (constat B2) : `history.list` est lu par **tout lecteur du projet**, Observateur compris ; une ligne qui nommerait la
   personne ou l'issue (visé, refusé) le dirait à tous. **Proposition, la plus prudente** : **aucune ligne** au Journal du projet
   pour un visa, un refus, leur retrait ou leur levée ; la trace (qui, quand) reste dans la ligne du visa (`created_by`,
   `created_at`), lue seulement par qui tient `timesheets.setFor`. Le changement de réglage (mode, période), que tout lecteur voit
   déjà, garde une ligne « Validation des temps : réglage changé ». *(Orchestrateur, moment A, D-265, après relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
7. **Qui lit quoi** (constat B4) *(Orchestrateur, moment A, D-264, après relecture.)* : `timesheets.reviewSettings` est une lecture **`always` + `callerChecked`** ; le mode et la
   période sont rendus à **tout lecteur du projet** (un compte qui ne lit pas le projet est refusé **sans signe d'existence**) ; le
   **même droit** (`timesheets.setFor`) sert à **lire les états** et à **viser** (m6) *(Orchestrateur, moment A, D-265, après relecture.)* ; les **états par personne** (à viser, visée, refusée, par qui) seulement à qui tient
   `timesheets.setFor` ; une personne ne voit, dans `TimesheetWeek`, que **le verrou de ses propres jours** et, pour ses propres
   périodes, l'état « refusée » **avec le motif** ; **le motif n'est lu que par la personne et le viseur** (qui tient
   `timesheets.setFor`), jamais par un autre lecteur, ni au Journal, ni dans un export d'écran, ni à l'assistant (donnée
   personnelle) *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* ; « dont N heures non visées »
   seulement avec `canManage`.
8. **Personnes et projet** (constat B3) *(Orchestrateur, moment A, D-264, après relecture.)* : à une **fusion** (`personMerged`, `service.ts` l. 531-545), les visas suivent la
   personne gardée ; une période visée de la personne gardée qui reçoit des temps par la fusion perd son visa ; **règle du Journal
   après une fusion (m8)** : aucune ligne pour la levée du visa (point 6) ; la fusion elle-même n'inscrit déjà aucun événement
   (`service.ts` l. 525-530, en-tête de `personMerged`) ; deux visas qui se chevauchent après la fusion : celui de la personne gardée
   reste, l'autre est retiré *(Orchestrateur, moment A, D-265, après relecture.)* ; `erasePerson` (l. 500-523) supprime aussi les visas de la personne ; `purgeProject` (l. 552-556) supprime aussi les
   lignes des deux tables nouvelles (`timesheets_review_settings`, `timesheets_visas`).

**Fichiers et passages bornés**

- `src/backend/modules/timesheets/migrations.ts` (chantier) : migration `timesheets.0003_visas` — `timesheets_review_settings`
  (`project_id` clé, `mode` CHECK `none`/`visa`, `period` CHECK, `updated_at`, `updated_by`) et `timesheets_visas` (`project_id`,
  `person_id`, `period_start`, `period_end`, `state` CHECK `approved`/`refused`, `reason` (motif ; `CHECK ((state = 'refused' AND
  length(reason) BETWEEN 1 AND 500) OR (state = 'approved' AND reason IS NULL))`), `created_at`, `created_by` ; clé `project_id,
  person_id, period_start, period_end` ; **chevauchement** de deux périodes d'une même personne **refusé** à l'écriture (m5) *(Orchestrateur, moment A, D-265, après relecture.)*) — colonnes de nom déjà reconnues par l'export anonymisé (`PERSON_NAME_COLUMNS`, `anonymize.ts`
  l. 171-196 : `created_by`, `updated_by`). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- `src/backend/modules/timesheets/index.ts` (chantier) : la liste `TABLES` (l. 24), reprise par `stationTables` (l. 62), reçoit les
  deux tables (m16) ; gestionnaires nouveaux. *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/core/timesheets/review.ts` (nouveau, chantier) : périodes et états, purs.
- `src/core/contracts/api/timesheets.ts` (chantier) : `timesheets.reviewSettings` (lecture), `timesheets.setReviewSettings`,
  `timesheets.approve`, `timesheets.unapprove`, `timesheets.refuse` (motif obligatoire) (écritures) ; `TimesheetWeek` dit le
  verrou par jour et, à la personne, l'état refusé et le motif de ses périodes ; `TimesheetSummary` le « dont N heures non visées »
  (avec `canManage`). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- `src/core/access/catalog.ts` (partagé, bloc BAO-4 l. 491-514) : `timesheets.reviewSettings` en **`always(…)` + `callerChecked:
  true`** (modèle `timesheets.week`, l. 502-505) ; **quatre écritures** `w(…, 'finance', project())`, comme `timesheets.setFor` :
  `setReviewSettings`, `approve`, `unapprove`, `refuse` (D-265) ; aucun groupe ni rôle nouveau ; les préréglages ne changent pas
  (`tests/unit/presets-sans-assistant.test.ts`) ; le plafond des méthodes `always` de `tests/unit/access.test.ts` (l. 193 : 94) est à
  relever d'une unité **par demande** (R-c2). *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/backend/modules/sync/recovery-fields.ts` (partagé, zone SD) : une entrée `station(...)` par écriture nouvelle dans le bloc
  BAO-4 (l. 204-207) : `setReviewSettings`, `approve`, `unapprove` (m16) et `refuse` (D-265). *(Orchestrateur, moment A, D-264, après relecture.)*
- `tests/unit/migrations-frozen.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts` (partagés) : ajouts du bloc BAO-4.
- `tests/integration/sav-anon-inventaire.test.ts` (CH-130) : **R-c1** — deux tables à inventorier (liste l. 70-71 et entrées sur le
  modèle l. 335-350 : `ID`, `PERSONNE`, `DATE`, `ETAT`, sans entrée pour `reason`, colonne retirée) ; et `anonymize.ts`
  `WITHHELD_COLUMNS` (l. 270-274) : la ligne `timesheets_visas: new Set(['reason'])` (le **motif** d'un refus est retiré de l'export
  anonymisé, comme la note ; D-265) : passage borné accordé à R-c comme à R-b, essai rouge comme porte d'intégration. *(Orchestrateur, moment A, D-264, après relecture.)*

**Contrats** : `timesheets.ts` (BAO-4 seul) ; `catalog.ts` (zone COORD, bloc du chantier) ; journal § 8 par demande.

**Essais rouges d'abord**

- Unitaires (`tests/unit/bao4-visa.test.ts`) : bornes des périodes (semaine du lundi, mois, trimestre, semestre) ; états ouverte / à
  viser / visée / refusée / à viser après correction ; changement de période avec des visas déjà posés : jour verrouillé selon
  `period_start` … `period_end` du visa, quel que soit le réglage courant (m13) ; motif : vide, saut de ligne, 501 caractères
  refusés.
- Intégration (`tests/integration/bao4-visa.test.ts`) : mode « Pas de validation » : rien ne change (essais existants verts) ;
  mode visa : un Responsable vise, un Contributeur est refusé (`FORBIDDEN`, sans trace par une lecture de l'écran) ; temps d'une
  période visée refusé ; retrait du visa ; chiffres identiques visé ou non, « dont N heures non visées » juste ; **aucune** ligne au Journal pour un visa ou un refus (B2) ;
  projet clos ou prêté : `assertWritable` ; **Observatrice** : mode et période lus, aucun état par personne, aucun « dont N
  heures non visées » ; **lecture partielle** (compte limité à un type) : verrou de ses jours seulement, aucun refus inscrit ; période sans temps :
  visa refusé ; un essai par cas de B3 (fusion : visas suivis, période visée qui reçoit des temps : visa retiré, sans ligne au Journal ;
  `erasePerson` : visas supprimés ; `purgeProject` : deux tables vidées) ; **saisie tardive** sur une tâche terminée dans une
  période visée : refusée (m15) ; **refus** : motif obligatoire, posé par le viseur, refusé à un Contributeur ; la personne lit le
  motif, l'Observatrice et un autre Contributeur non ; période refusée non verrouillée ; une correction la repasse « à viser » ;
  aucune trace du motif dans `history.list` ni dans `sync_ops` d'un poste relié ; « dont N heures non visées » juste. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* *(Orchestrateur, moment A, D-264, après relecture.)*
  **Observatrice** qui lit `history.list` après des visas et un refus : **aucun nom de personne visée ni aucun état** (B2) ;
  `timesheets.reviewSettings` lu par un compte limité à **un autre projet** : refusé **sans signe d'existence** (même refus que pour
  un projet inconnu, m6) ; deux visas qui se **chevauchent** pour une même personne : le second est refusé (m5). *(Orchestrateur, moment A, D-265, après relecture.)*
- E2E : régler « Visa du chef de projet », période mensuelle ; saisir, viser, essayer de corriger (refus dit), retirer le visa ;
  refuser avec un motif, la personne le lit et corrige, la période repasse « à viser » ; après relance du produit, réglage, visa et
  refus gardés. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **Deux postes** : réglage et visas **ne se synchronisent pas** (tables propres au poste) : essai à deux postes qui le prouve
  (rien au point) ; limite écrite au guide : réglage et visas sont ceux du poste, et **le viseur ne vise que les temps saisis sur
  son poste** (les temps sont propres au poste) (m16). *(Orchestrateur, moment A, D-264, après relecture.)*
- Export anonymisé : essai `bao4-*` sur les deux tables (noms remplacés, `person_id` seulement, `reason` nul), rouge avant R-c1.

**Rejeu** : `recovery-fields.ts` en `station(...)` ; `sync/service.ts` : la règle de R-b2 (paramètres d'une méthode non captée
`timesheets.*` non gardés) couvre aussi les méthodes de R-c ; ni réplication ni capture. *(Orchestrateur, moment A, D-264, après relecture.)*

### Contrats partagés et titulaires (toute la relance)

- `src/core/contracts/api/timesheets.ts` : BAO-4 seul.
- `src/core/finance/workload.ts` (`UC18.charge-projet`, COORD) : passage borné étendu à BAO-4 pour R-a et R-d (Demande R-a1, avec l'export de `workloadDateKeys(def, config)`) ;
  **R-a puis R-d avant BAO-5 étape 2, ou après son intégration, jamais pendant**. *(Orchestrateur, moment A, D-264, après relecture.)*
- `src/core/access/catalog.ts` (COORD) : bloc BAO-4 seulement (R-c).
- **Demande R-a2** (Studio, COORD) : la case « compter les terminés » (`src/renderer/features/studio/ModulesEditor.tsx` l. 483) n'a
  plus d'effet nulle part une fois R-a et R-a3 faites : **proposition** — la **retirer de l'éditeur du Studio** ; la donnée
  `includeDone` reste **lue sans erreur** dans les méthodes existantes et aucun champ n'est retiré du schéma (`config.ts` l. 52) ;
  le chapitre du Studio du guide le dit. *(Orchestrateur, moment A, D-265, après relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **Demande R-a3** (recopiée dans la fiche BAO-5, « Demandes reçues », P-9 ; **BAO-5 étape 2**), **réduite au coût** : totaux du coût
  (`src/core/resources/cost.ts` l. 154, 216). **Lecture d'ORCH de D-264 q. 11, à corriger par le propriétaire s'il l'entend
  autrement** : le **coût total** et le **coût réalisé** comptent les tâches terminées, le **coût restant** ne les compte pas ;
  `includeDone` n'y a plus d'effet ; le coût par élément « terminés compris » (forme exigée par BAO-24) reste. À faire après R-a
  intégrée. *(Orchestrateur, moment A, D-265, après relecture.)* *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- `src/backend/modules/backup/anonymize.ts` (ligne `WITHHELD_COLUMNS`) et `tests/integration/sav-anon-inventaire.test.ts` :
  zone de SAV-ANON-COURRIELS (CH-130), sans session active : passages bornés R-b1 et R-c1 accordés à BAO-4.
- `src/backend/modules/sync/service.ts` (zone SD) : passage R-b2 (`journalTransaction`) accordé à R-b. *(Orchestrateur, moment A, D-264, après relecture.)*

### Chevauchements avec les autres relances de D-264

- **BAO-24** : même règle pour l'annulé (prévu retiré, réalisé gardé) ; les temps saisis sur une tâche terminée ou annulée
  arriveront au coût réel de BAO-24 par le réalisé valorisé (`valued.ts`, importé par BAO-24 étape 2). Question 20 répondue (D-265,
  « Compté tout de suite ») : `valueActuals` compte tous les temps, visés ou non ; rien à filtrer. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* Aucun fichier commun.
- **BAO-16, BAO-9, méthode hybride, BAO-22** : aucun fichier commun. (La méthode hybride a une charge configurée : un essai e2e de
  BAO-4 qui l'emploierait lit la 1.0.0, import direct.)
- Hors de cette liste : **BAO-5 étape 2** (même fichier `workload.ts`, même `access/service.ts` dans la séquence connue) et
  **BAO-8** (consomme le réalisé valorisé).

### Questions nouvelles au propriétaire

14. **Répondue (D-265, 2026-11-20, par bouton, mot pour mot)**, question reformulée (« l'onglet « Charge » montre le travail qui reste
    à faire. Une tâche terminée doit-elle encore y apparaître ? ») : « Non, jamais (Recommandé) » (texte : « C'est votre règle : une
    tâche terminée ne compte plus dans le travail restant. »). Appliqué dans R-a (option A). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
16. **Répondue (D-265, 2026-11-20, par bouton, mot pour mot)** : « La personne et le responsable (Recommandé) » (texte : « Celui qui
    gère les temps du projet la lit aussi ; personne d'autre. »). Appliqué dans R-b : la personne et qui tient `timesheets.setFor`. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
19. **Répondue (D-265, mot pour mot)** : « Oui, refus avec motif » (texte : « État « refusé » avec un motif que la personne lit et
    corrige. »). Appliqué dans R-c : état « refusé », motif obligatoire et borné, lu par la personne et le viseur seulement, retiré de
    l'export anonymisé ; correction → « à viser » ; période refusée non verrouillée ; Journal sans le motif. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
20. **Répondue (D-265, mot pour mot)** : « Compté tout de suite (Recommandé) » (texte : « Les chiffres disent « dont N heures non
    visées ». »). Appliqué dans R-c. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

Questions **15** (« Ne pas appliquer » : rien n'est gardé) et **17** (périodes : semaine, mois, trimestre, semestre) **retirées** :
propositions appliquées. Question **18** (qui est le « chef de projet » qui vise) **renvoyée** au sujet « équipe et droits » ;
appliqué en attendant : le compte qui tient `timesheets.setFor`. *(Orchestrateur, moment A, D-264, après relecture.)*

Questions **2, 3, 4, 5, 7, 8, 9, 11, 12, 13 : répondues (D-264)** ; **6 et 10 : renvoyées** au sujet « équipe et droits ».

## Demandes au coordinateur

- **D1 — `src/backend/modules/backup/anonymize.ts`** (titulaire SAV-ANON-COURRIELS, CH-130 ; pré-remplie au moment A) : classer
  chaque colonne des tables `timesheets_*` (liste exacte des tables et des colonnes à écrire au journal par la session). La session
  ne touche pas le fichier ; l'orchestrateur verse l'ajout à l'intégration, après SAV-ANON-COURRIELS, avec l'essai d'export
  anonymisé.
- **D2 — `scripts/check-boundaries.mjs`** (zone COORD ; pré-remplie au moment A, versée par la coordination) : une entrée
  `backend/modules/timesheets/service.ts → backend/modules/workcal/read.ts` (`readCalendars`), à côté de celle de
  `finance/service.ts` (l. 46), comme la demande de BAO-24. En attendant : signalement à l'écran par `workcal.get`.
- **D3 — `tests/unit/access.test.ts`** (l. 122, plafond des méthodes « toujours permises » ; pré-remplie au moment A) : le plafond
  monte du nombre de méthodes `timesheets.*` « toujours permises », chacune avec son motif écrit au catalogue (nombre exact au
  journal). La session ne modifie pas cet essai.
- **D1 — précisions de la session (2026-11-19)**. Tables et colonnes à classer :
  `timesheets_entries` (`project_id`, `item_id`, `person_id`, `day`, `quantity`, `unit`, `updated_at`, `updated_by`) et
  `timesheets_remaining` (`item_id`, `project_id`, `remaining`, `unit`, `updated_at`, `updated_by`). Constat vérifié par essai
  (`bao4-droits.test.ts`, « export sans les noms ») : `updated_by` est déjà remplacé par l'export (colonne reconnue), et le nom cité
  par l'événement `timesheets.entries_set` aussi ; `person_id` (identifiant de la liste) reste. La fiche disait « `*_by` est déjà
  reconnu » : faux, `anonymize.ts` tient une liste fermée de noms de colonnes ; d'où le choix de `updated_by`.
- **D3 — nombre à jour (relance 2, D-260)** : **deux** méthodes « toujours permises » de plus, et non quatre : `timesheets.week` et
  `timesheets.summary` (lectures, motif écrit au catalogue). `timesheets.set` et `timesheets.setRemaining` sont devenues des écritures
  ordinaires. `tests/unit/access.test.ts` reste **rouge** sur la branche : « expected 87 to be less than or equal to 85 » (sortie du
  2026-11-19). Plafond à porter à 87 par l'orchestrateur ; essai non modifié.
- **D3 — nombre exact (étape 1, remplacé par la ligne ci-dessus)** : **quatre** méthodes « toujours permises » de plus (`timesheets.week`, `timesheets.summary`,
  `timesheets.set`, `timesheets.setRemaining`), motif écrit au catalogue pour chacune. `tests/unit/access.test.ts` est **rouge** sur la
  branche : « expected 89 to be less than or equal to 85 ». Non modifié.
- **D4 — `src/backend/modules/people/service.ts`** (chantier RES-PERS) : dans `merge`, quand une personne inscrite est absorbée
  (`plan.removePersonId`), appeler dans la même transaction le port `TIMESHEETS_PEOPLE_SERVICE` (`src/core/timesheets/index.ts`,
  `personMerged(absorbedId, keepId)`, retrouvé par `session.service`, sans import du module). Le port est inscrit et essayé
  (`bao4-temps.test.ts`) ; tant que l'appel n'existe pas, les temps de la personne absorbée restent comptés sous « personne retirée ».
- **D5 — purge** : le produit n'a aucune suppression définitive d'un projet (A5 : la corbeille n'efface rien). `purgeProject` du
  service est prêt et essayé (dans la transaction de l'appelant) ; à brancher par le chantier qui créera ce geste.
- **D6 — `src/core/contracts/api/core.ts`, `HISTORY_KINDS`** : ajouter `timesheet` et `timesheet_remaining` (filtre `kinds` de
  `history.list`). `tests/integration/tl2-historique-api.test.ts` reste vert sans cela (il ne voit pas les genres déclarés dans
  `src/core`) : la liste est donc incomplète sans que l'essai le dise.
- **D7 — libellés du Journal** (deux essais d'autres chantiers **rouges** sur la branche, non modifiés) :
  `tests/integration/w4-1-journal-genres.test.ts` (ajouter à `ENTITY_KIND_LABELS`, `src/backend/modules/backup/audit.ts` :
  `timesheet` → « Temps passés », `timesheet_remaining` → « Reste à faire réestimé ») et
  `tests/unit-web/aud-8-journal-actions.test.ts` (ajouter à `src/core/journal/action-labels.ts` : `timesheets.entries_set` → « Temps
  passés saisis », `timesheets.remaining_set` → « Reste à faire réestimé », `timesheets.person_erased` → « Temps d'une personne
  retirée effacés »).
- **D8 — `docs/CONTRACTS.md` § 8** : ligne à inscrire — « 2026-11-19 | `src/core/contracts/api/timesheets.ts` (neuf :
  `timesheets.week`, `timesheets.set`, `timesheets.setFor`, `timesheets.summary`, `timesheets.setRemaining`,
  `timesheets.erasePerson`) ; `src/core/timesheets` (`summarize`, `TIMESHEETS_PEOPLE_SERVICE`) ; inscription dans `api/index.ts` ;
  bloc BAO-4 de `catalog.ts` (chantier BAO-4, UC-18, D-259) | Temps passés, propres au poste | Additif ».
- **D9 — `tests/integration/f3b-garde-inventaire.test.ts`** : **aucun ajout fait**, contrairement à la fiche. L'essai écarte lui-même
  toute méthode classée `station(...)` dans `recovery-fields.ts` ; y inscrire mes méthodes le rendrait rouge (« méthode classée qui
  n'est plus une écriture du catalogue »). Mes écritures passent bien par `assertWritable`.
- **D10 — liste des personnes et identité (relecture indépendante, à transmettre à RES-PERS et à la zone des droits)** : `people.setAccount`,
  `people.rename`, `people.remove` et `people.merge` sont des écritures ordinaires (`anyScope`), sans événement au Journal. Un compte
  Responsable d'un seul projet peut délier la personne d'un autre compte et la lier au sien : les temps de cette personne
  deviennent « les siens » dans tous les projets qu'il lit. Constat par lecture du code, **non rejoué par un essai**. Voir la
  question 6. Demande : réserver ou tracer le changement du lien personne-compte.
- **D14 — `src/core/access/presets.ts`, rôle prédéfini « Valideur » (relance 3, D-261 ; fichier des rôles, non modifié par la session)**.
  **Versée par l'orchestrateur à l'intégration (D-261)**, texte exact ci-dessous ; essais des droits et du Valideur rejoués
  sur l'assemblage (48 fichiers, 870 réussis, dont la garde `bao4-droits.test.ts:129`).
  Demande exacte, essayée à blanc puis retirée (voir le journal) :
  - après la ligne 66 (`      cap('projects.close'),`), ajouter trois lignes :
    `      // D-261 : un Valideur saisit ses propres temps passés et réestime le reste de l'élément dont il a la charge, sans modifier les éléments.`
    `      cap('timesheets.set'),`
    `      cap('timesheets.setRemaining'),`
  - ligne 56, fin de la description : remplacer « publication des comptes rendus ; clôture. » par « publication des comptes rendus ;
    clôture ; saisie de ses propres temps passés. »
  Tant qu'elle n'est pas versée, l'essai « Demande D14 (D-261) » de `tests/integration/bao4-droits.test.ts:129` est **rouge** (c'est
  sa garde : « valideur timesheets.set: expected false to be true ») et le rôle prédéfini « Valideur » ne saisit pas. Une fois versée :
  les constantes `VALIDEUR` (`bao4-droits.test.ts:53`) et `VALIDEUR_OWN_TIMES` (`tests/e2e/bao4-temps.spec.ts:33`) deviennent sans
  effet et peuvent être réduites au préréglage seul. À regarder par la zone des droits : les rôles « Valideur » **déjà copiés** dans un
  espace existant ne changent pas (un préréglage est copié à la création du rôle) ; voir la question 10.
- **D11 — étape 3** (feuille de la semaine tous projets dans « Mon travail ») : non construite, comme prévu ; elle demande des
  fichiers d'une autre zone.

- **D12 — journal de synchronisation du poste (`sync_ops`, zone SD) et export (SAV-ANON-COURRIELS)** — constat de la relance 1,
  **vérifié par exécution** (essai à deux postes, sonde lue puis retirée) : une méthode déclarée « non captée » n'est jamais envoyée,
  mais `sync/service.ts` (`journalTransaction` puis `journalCallEnd`, l. 1225-1250 et 1323-1350) en garde une ligne **locale**
  (`state = 'local'`, `reason = 'declared'`) avec **les paramètres de l'appel**. Pour `timesheets.set`, `setFor`, `setRemaining` et
  `erasePerson`, cette ligne porte donc l'élément, l'identifiant de la personne, **le jour et la quantité** — ce que le Journal du
  projet ne garde pas, par consigne. Elle reste après une correction, après `erasePerson`, et `purgeProject` ne la retire pas. Elle
  n'existe que sur un poste relié à un point. L'export des données (`backup.exportData`, même avec `anonymizeOthers`) contient la
  table `sync_ops` : les lignes `timesheets.set` et `timesheets.setFor` y ont été lues en entier, paramètres compris (sortie de la
  sonde coupée ensuite : les deux autres non lues dans l'export, présentes dans la base). Même comportement pour
  `people.*` (nom de la personne ajoutée en clair dans `params`). **Non vérifié** : si ces lignes locales sont un jour purgées ; ce
  que l'export anonymisé fait de `account_name` et de `params` quand l'auteur est un autre compte. Demande : ne pas garder les
  paramètres d'une méthode déclarée propre au poste (ou laisser un module le demander), et classer `sync_ops.params` dans l'export
  anonymisé. Rien de corrigé ici : aucun de ces fichiers n'est attribué. La phrase de la fiche « rien n'est capté » se lit donc :
  « rien n'est mis en attente d'envoi ni rejoué » ; une trace locale existe.
- **D13 — `src/renderer/features/finance/index.tsx`** (Chantier E ; règle CH-12) : `hasWorkloadBlock` (l. 13-16) n'est pas exporté ;
  `features/timesheets/index.tsx` (l. 10-17) en tient une copie identique. Demande : l'exporter (ou le placer dans un fichier commun
  de l'interface), puis remplacer la copie par un import. À vérifier alors : que `lint:boundaries` admet l'import d'un module
  d'interface par un autre (non vérifié).

- **D15 — charge partagée du portefeuille** (`src/core/portfolio/workload.ts` l. 170 et phrase l. 270 ; `portfolio/service.ts`, zone SEC ;
  étape 2, 2026-11-20) : elle appelle `computeWorkloadDetailed` **sans** le paramètre `remaining` et dit encore « pas de « reste à faire »
  calculé ». L'onglet « Charge » d'un projet et la charge partagée disent donc deux règles (écrit en limite au guide). Demande : y passer
  les restes par la même clé (`TIMESHEETS_REMAINING_SERVICE`, par projet, filtrés aux éléments lus dans `sharedWorkloadOfReadItems`) et
  mettre la phrase d'accord — par le titulaire du fichier (BAO-5 étape 2 y passe juste après moi).
- **D16 — `src/renderer/features/finance/WorkloadTab.tsx`** (l. 336, passages de PIL) : le titre « Charge non planifiée (éléments sans
  date) » porte désormais aussi le reste d'un élément en retard. Demande : « Charge non planifiée (éléments sans date, ou en retard avec
  un reste à faire) ». En attendant, la phrase des explications de l'onglet le dit, et le guide dit la limite.
- **D17 — `docs/CONTRACTS.md` § 8** : ligne à inscrire — « 2026-11-20 | `src/core/finance/workload.ts` (`computeWorkload` et
  `computeWorkloadDetailed` : huitième paramètre facultatif `remaining`, type `WorkloadRemainingParam` ; `workloadLateRemainingText`) ;
  `src/core/timesheets` (`TIMESHEETS_REMAINING_SERVICE`, `WorkloadRemainingSource`, `NO_REMAINING_SOURCE`, `WorkloadRemaining`,
  `remainingByItem`, `plannedByPerson`, `PlannedPart`, `valueActuals` et ses types) ; `src/core/contracts/api/timesheets.ts` (`TimesheetSummaryRow.minePlanned`, `byPerson[].planned`, facultatifs)
  (chantier BAO-4 étape 2, UC-18, D-262) | Reste à faire dans la charge, prévu par personne, réalisé valorisé | Additif ». L'aide
  `valueActuals` est **figée** à l'intégration (BAO-8 et BAO-24 l'importent).
- **D18 — constat hors passage, par lecture du code, non rejoué par un essai** (`access/service.ts`, `workloadOfReadItems`, retour
  « aucun objet cité », l. 1903) : la réponse du module est alors rendue telle quelle, phrase des « éléments terminés ignorés » comprise
  (un nombre tiré d'éléments que le compte ne lit peut-être pas). Antérieur à ce chantier ; mon passage n'y ajoute rien (la phrase de la
  règle du reste ne dépend d'aucune donnée, et un élément en retard qui garde un reste est toujours cité). À regarder par la zone des droits.
- **D19 — à BAO-5 : répartition « part × charge » en aide commune (relance 4, règle CH-12)**. `plannedByPerson`
  (`src/core/timesheets/workload.ts`) emploie désormais `restOf` de `src/core/resources` pour le reste des parts, mais répartit encore
  lui-même la charge entre les parts (part × charge, arrondi au centième, reste à la personne en charge) ; `computeWorkloadDetailed`
  (`src/core/finance/workload.ts`) fait la même répartition pour la charge. Demande : que BAO-5, titulaire des affectations, publie
  une aide pure dans `src/core/resources` (parts d'un élément et charge → charge par personne, reste compris), employée par les deux ;
  `plannedByPerson` l'appellera alors au lieu de son calcul. Non recopié ni déplacé par cette session.
- **D20 — à la zone des droits : libellé du catalogue de `timesheets.summary` (relance 4)**. Le texte « toujours permise » de
  `src/core/access/catalog.ts` (bloc BAO-4 ; ligne existante, que la session ne modifie pas) dit : « […] avec un réalisé cumulé par
  élément ; le détail par personne exige « Saisir les temps d'une autre personne » sur le projet. » Il ne dit pas le **prévu par
  personne**. Texte proposé : « Le service ne rend que les éléments que ce compte lit, avec un réalisé cumulé par élément et le prévu de
  la personne du compte ; le réalisé par personne exige « Saisir les temps d'une autre personne » sur le projet, et le prévu des autres
  personnes exige en plus « Lire les ressources d'un projet ». » Depuis la relance 4, le service applique cette règle (décision à blanc
  sur `resources.project`, sans trace). À regarder aussi : le libellé de `timesheets.setFor` (« et lire le détail de toutes ») ne dit pas
  non plus que le prévu demande la lecture des ressources.
- **D21 — au coordinateur : écart « sans aucun temps : résultat identique » à confirmer (relance 4)**. La fiche demandait que, sans
  aucun temps, la charge soit identique à celle d'avant. Livré : les **nombres** sont identiques ; la **phrase** des explications de
  l'onglet « Charge » change dès que le module des temps fournit les restes (elle dit la règle du reste, même sans aucun temps, pour ne
  dépendre d'aucune donnée — donc d'aucun élément non lu). Demande : confirmer cet écart, ou demander que la phrase d'avant soit gardée
  tant qu'aucun reste n'est connu (elle dépendrait alors des données lues).

- **R-a-D1 — essais d'autres zones rouges après R-a (non modifiés ; annoncés par la fiche, D-265)**, sortie du 2026-11-20 :
  - `tests/unit/finance.test.ts` l. 230 : la phrase attendue « éléments terminés et annulés exclus (1 élément terminé ignoré) » devient
    « éléments terminés et annulés exclus : l’onglet montre le travail qui reste à faire (1 élément terminé ignoré) » ;
  - `tests/unit/finance.test.ts` l. 233-237 (« compte les objets terminés si la méthode le demande ») : « expected 9 to be 19 » — la case
    `includeDone` n'a plus d'effet (D-265, question 14) : l'essai est à réécrire en « case sans effet : 9 ».
  - `tests/integration/bao5-relance1.test.ts` l. 95 : `finance.workload` rend Marie Durand **1,34** (et non 9,34) : l'élément terminé
    « Fini » (8 j) n'y compte plus. Les lignes 77-80 (`resources.project`, `loads`) restent à 9,34 : la charge par personne de BAO-5 suit
    encore `includeDone` — l'onglet « Ressources » et l'onglet « Charge » disent donc deux charges pour une méthode qui coche la case,
    jusqu'à la demande R-a3 (BAO-5 étape 2 ; à étendre aux `loads`, pas seulement au coût).
  - `src/core/resources/cost.ts` l. 217 : la phrase « éléments terminés comptés dans les totaux (réglage de la méthode) » reste celle de
    BAO-5 (R-a3).
- **R-a-D2 — `docs/CONTRACTS.md` § 8** : ligne à inscrire — « 2026-11-20 | `src/core/contracts/api/timesheets.ts`
  (`TimesheetSummaryRow.plannedCounted`, facultatif ; commentaires de `timesheets.set` et de `TimesheetWeek.rows`) ; `src/core/timesheets`
  (`ItemSummary.plannedCounted` ; `totals.planned` sans les annulés) ; `src/core/finance/workload.ts` (`workloadDateKeys(def, config)`, nouvelle ;
  reste réparti à partir de `asOf` inclus ; terminés toujours exclus, `includeDone` sans effet ; phrases `workloadLateRemainingText` et de la
  règle) ; `src/core/portfolio/workload.ts` (phrase, compteur `includeDoneProjects` retiré) (chantier BAO-4, R-a, UC-18, D-264/D-265) | Règles
  de calcul répondues | Additif pour les types ; changement de règle pour `includeDone` ».
- **R-a-D3 — D15 réduite** : la phrase de la charge partagée du portefeuille dit désormais « objets terminés et annulés exclus » (R-a) ; elle
  dit toujours « pas de « reste à faire » calculé », ce qui reste vrai tant que D15 (restes passés au portefeuille) n'est pas faite.

- **R-d-D1 — `docs/CONTRACTS.md` § 8** : ligne à inscrire — « 2026-11-20 | `src/core/contracts/api/timesheets.ts` (`TimesheetSummary.asOf`,
  jour local du poste) ; `src/core/timesheets/replan.ts` (`itemDates`, `lateItems`, `lateItemsText`, `proposeEnd`, `ReplanCandidate`,
  `ProposeInput`, `DateProposal`) ; `src/core/finance/workload.ts` (`workloadLateRemainingText` renvoie à « À replanifier ») (chantier BAO-4,
  R-d, UC-18, D-264) | Alerte « à replanifier » et propositions de date, sans IA | Additif ».
- **R-d-D2 — à la zone des droits, pour information** : un compte dont l'aperçu des droits rend `'partial'` pour `items.list` (compte limité à
  un type d'élément) ne voit pas la section « À replanifier » (`callIfAllowed` s'abstient, aucun refus inscrit). Écrit en limite au guide. Une
  lecture « éléments lus seulement » sans abstention demanderait une méthode qui ne rend que les éléments lus sans refus (non demandée ici).

- **R5-D1 — essais d'autres zones rouges après la relecture m1 (non modifiés ; aucun passage)**, sortie du 2026-11-20 (19 essais, 8 fichiers).
  Cause unique, vérifiée en retirant la seule règle m1 de `workload.ts` (« Test Files 9 passed (9) ; Tests 122 passed | 1 expected fail ») :
  dans `finance.workload` (et son recalcul en lecture partielle), un élément ouvert **sans aucun temps** dont la fin (ou la seule date) est
  avant le jour du poste est désormais « non planifié » (D-264 q. 4, relecture m1). Ces essais posent des dates déjà passées (août 2026,
  mars-avril 2026, octobre 2026…) et attendent la charge dans ses périodes :
  - `tests/integration/cal-charge-serveur.test.ts` (7 essais : « 10 j du vendredi 7 au lundi 10 août 2026 », « rien de réglé », « une
    absence notée par workcal.setPerson », « la ressource partagée entre deux projets », « Alsace-Moselle cochée après coup », « une
    fermeture notée sur une date passée », « un élément sans aucun jour de travail ») ;
  - `tests/integration/finance.test.ts` (2 : « capacité saisie, surcharge signalée, historique », « persiste capacités, budget et charge ») ;
  - `tests/integration/portfolio-capacity.test.ts` (2 : « un seul projet : chaque cellule du portefeuille égale la cellule de l’onglet
    « Charge » », « deux projets : cellule du portefeuille = somme ») ;
  - `tests/integration/res-pers-personnes.test.ts` (2), `tests/integration/res-pers-relance1.test.ts` (1), `tests/integration/res-pers2-suite.test.ts`
    (2), `tests/integration/sync-capacites-equipe.test.ts` (2 : « C1 + C2 », « C6 »), `tests/integration/acces-fuites-charge-colonnes.test.ts` (1).
  **Proposition** : (a) ces essais posent des dates à venir, ou une horloge fixée (`vi.useFakeTimers({ toFake: ['Date'] })`), par leur
  titulaire — ils dépendent sinon du jour où ils sont joués ; (b) **écart de produit** que montrent les deux essais du portefeuille : la charge
  partagée (`src/core/portfolio/workload.ts`) n'applique ni le reste à faire ni la règle du retard (D15) ; pour un élément passé sans temps, la
  cellule du portefeuille n'égale plus celle de l'onglet « Charge ». Passage proposé : le portefeuille passe le même `{ asOf, byItem }` (clé
  `TIMESHEETS_REMAINING_SERVICE`) à `computeWorkloadDetailed`, ce qui ferme D15 en même temps. À défaut, la coordination peut retirer m1 seule
  (le bloc `if (asOf !== null)` de `computeWorkloadDetailed` redevient `if (known !== undefined && asOf !== null)`, et `known !== undefined`
  sort de la branche du début ramené à aujourd'hui) : la section « À replanifier » liste alors un élément que la charge ne dit pas « non planifié ».
- **R5-D2 — `docs/CONTRACTS.md` § 8** : ligne à inscrire — « 2026-11-20 | `src/core/finance/workload.ts` (`usableDate` exportée ; un élément
  ouvert sans temps dont la fin est passée est « non planifié » quand le jour du serveur est passé) ; `src/core/timesheets/replan.ts`
  (`REPLAN_HORIZON_DAYS`, `ProposeInput.capacity` admet `'unread'`, fenêtre du rythme de P2) (chantier BAO-4, relance 5, UC-18, D-264/D-266) |
  Relecture de R-a et R-d | Additif pour les types ; changement de règle pour la charge des éléments en retard sans temps ».

- **R5-D1 — traitée en relance 6** (décisions A et B de la coordination) : horloge fixée dans les 19 essais d'intégration, dates calculées à partir
  du jour dans quatre e2e, charge partagée accordée à la règle du retard (journal, relance 6). Restent : R6-D1 à R6-D3 ci-dessous.
- **R5-D2 — remplacée par R6-D4** (texte exact à inscrire, ci-dessous ; la coordination l'inscrit à l'intégration).
- **R6-D1 — traitée en relance 7** (passage CH-143 étendu) : `rhythmOnly` exportée de `workload.ts`, `normalCalendar` retirée de `replan.ts`
  (journal, relance 7). Texte d'origine :
  **à la coordination (CH-12), `src/core/finance/workload.ts`** : le rythme normal d'un calendrier (`rhythmOnly`, non exporté) est refait
  dans `src/core/timesheets/replan.ts` (`normalCalendar`, par `createWorkCalendar`, même technique, huit lignes) faute de passage sur `workload.ts`
  dans cette relance. Demande : exporter `rhythmOnly` (ou une aide « poids d'une période selon le rythme seul »), puis remplacer `normalCalendar`
  par un import.
- **R6-D2 — confirmée par la coordination (relance 7)** : passage « horloge seulement » sur les quatre essais, `portfolio.test.ts` compris.
  Texte d'origine : **à la coordination : quatre essais d'intégration de plus, même cause, traités comme ceux de A (à confirmer)**. Après B, la charge
  partagée applique la règle du retard ; quatre essais qui ne lisaient que le portefeuille, sur des dates passées, ont rougi (sortie gardée :
  « Test Files 3 failed | 60 passed | 1 skipped (64) ; Tests 4 failed | 1039 passed ») : `tests/integration/portfolio.test.ts` (« somme par
  ressource et période sur les projets… », « indicateurs, dépendances et capacités identiques après fermeture et réouverture » — fichier **hors
  de la liste** de A), `tests/integration/acces-fuites-charge-colonnes.test.ts` (« charge partagée, deux projets : lecteur de tout Alpha… »),
  `tests/integration/res-pers-personnes.test.ts` (« charge partagée : une personne sur deux projets… »). Même correction (horloge fixée, seule
  `Date`, au jour supposé ; rien d'autre) ; la coordination confirme ou retire le passage sur `portfolio.test.ts`.
- **R6-D3 — traitée en relance 7** (passage accordé) : deux points ajoutés au chapitre 7, « Charge partagée ». Texte d'origine :
  **au titulaire du chapitre 7 du guide (`docs/guide/07-portefeuille.md`, « Charge partagée »)** : ajouter qu'un élément ouvert dont la
  fin est passée y est « non planifié », comme dans l'onglet « Charge », et que les temps passés n'y sont pas repris (D15). Le chapitre ne dit
  aujourd'hui rien de contraire ; la section du chantier au chapitre 6 le dit.
- **D15 — ouverte, réduite** : la charge partagée applique désormais la règle du retard (B) ; elle ne reprend toujours pas les **restes à faire**
  des éléments qui ont des temps (sa phrase le dit : « les temps passés et les restes à faire de l’onglet « Temps » ne sont pas repris ici »,
  et « Charge d’une cellule = somme des cellules… » porte l'exception). Pour un tel élément, cellule du portefeuille ≠ cellule de l'onglet.
- **R6-D4 — `docs/CONTRACTS.md` § 8, texte exact à inscrire** (une ligne du tableau, remplace R5-D2) :

  `| 2026-11-20 | `src/core/finance/workload.ts` (`usableDate` exportée ; un élément ouvert **sans temps** dont la fin, ou la seule date, est avant le jour du serveur est « non planifié ») ; `src/core/portfolio/workload.ts` (`computeSharedWorkload` : septième paramètre facultatif `asOf`, jour du serveur ; deux phrases des explications) ; `src/backend/modules/portfolio/service.ts` et `src/backend/modules/access/service.ts` (transmission du jour local du poste à `computeSharedWorkload`, aucun droit changé) ; `src/core/timesheets/replan.ts` (`REPLAN_HORIZON_DAYS` ; `ProposeInput.capacity` admet `'unread'` ; rythme de P2 sur une semaine, ou un mois, normale du rythme de travail, lue par `rhythmOnly` de `src/core/finance/workload.ts`, exportée en relance 7) (chantier BAO-4, relances 5 et 6, UC-18, D-264/D-266) | Relecture de R-a et R-d ; charge partagée accordée à la règle du retard de l'onglet « Charge » ; restes à faire toujours absents du portefeuille (D15 ouverte) | Additif pour les types ; changement de règle pour la charge (projet et portefeuille) des éléments en retard sans temps |`

- **R-b-D1 — `tests/integration/sav-anon-vague.test.ts` (SAV-ANON-COURRIELS, CH-130), essai « constat » rouge après R-b2** (non modifié ; aucun
  passage). Sortie du 2026-11-20 : « AssertionError: the given combination of arguments (null and string) is invalid for this assertion » (l. 310 :
  `expect(local.find((r) => r.method === 'timesheets.setFor')!.params).toContain('6.75')`). C'est l'effet voulu de R-b2 : la ligne locale de `sync_ops`
  d'une méthode `timesheets.*` non captée ne garde plus ses paramètres. **Proposition** : l. 310 → `toBeNull()` ; l. 313 → `not.toContain('6.75')` ;
  le reste de l'essai (taux, `people.*`) inchangé. L'essai voisin « export anonymisé » reste vert.
- **R-b-D2 — `docs/CONTRACTS.md` § 8**, ligne à inscrire : « 2026-11-20 | `src/core/contracts/api/timesheets.ts` (R-b) : `TimesheetCell.note`
  facultative (rendue à la personne et au détenteur de `timesheets.setFor`) ; `cells[].note` (`string` d'une ligne, 500 au plus, `null` = retirée,
  absente = inchangée) | BAO-4 | ajout compatible ». Et : « 2026-11-20 | `src/core/contracts/api/timesheets.ts` (R-c) : `timesheets.reviewSettings`
  (lecture), `timesheets.setReviewSettings`, `timesheets.approve`, `timesheets.unapprove`, `timesheets.refuse` ; `TimesheetWeek.review` ;
  `TimesheetSummary.notReviewed` ; types `TimesheetReviewSettings`, `TimesheetReviewPeriodRow` | BAO-4 | ajout compatible ».
- **R-c2 — `tests/unit/access.test.ts`** (l. 193, plafond des méthodes « toujours permises »), annoncée par la fiche : **94 → 95**, motif
  `timesheets.reviewSettings` (lecture du réglage, le service rend mode et période à tout lecteur du projet et refuse un projet non lu comme un
  projet inconnu). Sortie du 2026-11-20 : « AssertionError: expected 95 to be less than or equal to 94 ». Essai non modifié.
- **R-c-D1 — `src/core/journal/action-labels.ts`** (zone du Journal) : libellé de l'action nouvelle `timesheets.review_set` → « Validation des
  temps : réglage changé ». Sans lui, l'écran « Journal » montre le code de l'action (le résumé de l'événement est déjà en français). Aucun essai
  rouge constaté.
- **R-c-D2 — pour information, zone des droits** : un rôle « Responsable de projet » ou « Administrateur » déjà créé porte `timesheets.approve`
  par sa nature (écriture de l'espace, ou « tout ») : rien à verser. Un rôle sur mesure qui doit viser reçoit « Viser les temps » **et** « Saisir les
  temps d'une autre personne » (groupe « Budget et charge ») ; le guide le dit.

- **R8-D1 — `docs/CONTRACTS.md` § 8**, ligne à inscrire : « 2026-11-21 | `src/core/contracts/api/timesheets.ts` (relance 8) :
  `TimesheetReviewSettings.gestures` (`settings`, `approve`, `refuse`, `unapprove` : gestes permis au compte, décidés à blanc) ;
  `TimesheetReviewPeriodRow.own` (en équipe, période de la personne du compte : aucun geste) ; type `TimesheetReviewGestures` | BAO-4 |
  ajout compatible ». Aucun autre consommateur que l'écran du chantier (`ReviewView.tsx`).
- **R9-D1 — `docs/CONTRACTS.md` § 8**, ligne à inscrire : « 2026-11-22 | `src/core/contracts/api/timesheets.ts` (relance 9, C1) :
  `TimesheetReviewPeriodRow.voided` (en équipe, un visa ou un refus posé par le compte lié à la personne ne compte pas : période « à viser ») |
  BAO-4 | ajout compatible ». Aucun autre consommateur que l'écran du chantier (`ReviewView.tsx`).
- **R9-D2 — fichier partagé, ajout annoncé** : `tests/unit/migrations-frozen.test.ts`, deux lignes ajoutées dans le bloc BAO-4 (commentaire et
  empreinte de `timesheets.0004_visa_author`, `310964e7…799d21`). Migration nouvelle : une colonne `created_by_account_id` (texte, nul permis) sur
  `timesheets_visas`, table propre au poste. **Rien à verser chez CH-130** : le nom de la colonne est déjà reconnu par l'export anonymisé comme un
  identifiant de compte (`PERSON_ID_COLUMN`, suffixe `account_id`) ; `sav-anon-inventaire` est vert sans changement.
- **R9-D3 — pour information, module des personnes (aucun passage demandé)** : `people.setAccount` n'inscrit aucun événement (liste propre au
  poste, D-259). La règle C1 n'en dépend pas ; si un jour le lien d'un compte doit laisser une trace, c'est une décision du titulaire de la liste.
- **D4-D1 — projet donné (prêté) ou copie rendue, à une fusion (session D4, 2026-11-27, D-274)**. La fiche (point 3) veut « même traitement
  qu'un projet clos » pour un projet donné par ce poste. Constat : la seule lecture du prêt ouverte au module des temps **lève une erreur**
  (`this.s.projects.assertLentConfirmed`, qui appelle `lentWriteGate` de `src/backend/modules/projectfile/lent-guard.ts` l. 162 : refus
  `FORBIDDEN` et jeton de confirmation gardé en mémoire) ; la lecture sans erreur (`openGaveRelay`, même fichier) n'est pas exportée, et
  `lint:boundaries` n'admet pas un import de `projectfile` depuis `timesheets`. **Non traité** : dans un projet donné, les temps suivent
  comme dans un projet actif (limite écrite au guide). Demande : une lecture « ce projet est donné par ce poste » qui ne lève rien, offerte
  par le titulaire (par exemple sur `WorkspaceSession`, à côté de `handedBack(projectId)`, l. 239), que `mergeableProjects`
  (`timesheets/service.ts`) lirait. *Proposition* : y joindre la copie **rendue** (`session.handedBack(projectId) !== null`, lecture qui
  existe déjà et ne lève rien) ; non branchée ici faute de montage d'essai d'un prêt dans les fichiers du chantier (rien d'ajouté sans essai).
- **E3-D1 — `docs/CONTRACTS.md` § 8 et contrat (étape 3, 2026-11-27, D-274)**. La fiche dit l'ajout `TimesheetWeekRow.inCharge` « déjà écrit par
  la coordination » : vérifié à `791f7ec09` et à `797d051ea` (`git show origin/claude/orch-sauvegarde:src/core/contracts/api/timesheets.ts`),
  il **n'y était pas**. La session l'a écrit **mot pour mot** d'après la fiche (fichier attribué au chantier, seul titulaire BAO-4), sans
  rien d'autre dans le contrat. Reste à la coordination : la ligne § 8 de `docs/CONTRACTS.md` (texte de la fiche : « 2026-11-27 |
  `src/core/contracts/api/timesheets.ts` (étape 3) : `TimesheetWeekRow.inCharge` facultatif (la personne affichée est en charge de
  l'élément) | BAO-4 | ajout compatible »), et la fusion à la main si elle l'avait écrit ailleurs entre-temps.
- **E3-D2 — renvoi au chapitre 1 du guide (étape 3, 2026-11-27)** : une ligne dans « L'écran d'arrivée : « Mon travail » »
  (`docs/guide/01-*.md`, hors de la zone du chantier) : « Sous les encarts, le bloc **Mes temps de la semaine, tous projets** montre et
  saisit vos temps de la semaine sur tous vos projets : voir « Temps passés », chapitre 6. » Non écrite ici (demande, pas un passage).
- **E3-D3 — annonces et registre à inscrire par la coordination (rappel de la fiche)** : ligne `BAO4.semaine-tous-projets` ; note dans la
  preuve de `ERGO.mon-travail` et de `UC38.panneaux-modules` ; journal de la fiche PIL ; à l'intégration, jouer aussi les essais
  `module-panels` (joués ici : verts, voir le journal).
- **S1-D1 — à BAO-5 : lecteur des taux enregistrés pour la source S1 (session S1, 2026-11-27, D-274 ; bloquant pour BAO-24 2a)**.
  Constat vérifié : aucune lecture des taux n'existe dans le module `timesheets`, et aucune clé de service ne rend les taux à un autre
  module (seule `resources.assignments`, des noms et des parts, `src/core/resources/index.ts` l. 54-65) ; les taux sont dans
  `resources_rates`, lus par `rateRows` et résolus par `ratesByPerson` (`src/backend/modules/resources/service.ts` l. 104-116, avec
  `resources_known_people` et `personIdResolver`). La fiche demandait de réemployer « `valueActuals` et sa lecture des taux, jamais
  recopiée » : la session n'a ni lu les tables de BAO-5 ni recopié sa résolution (CH-12, `docs/CONTRACTS.md` : `session.db` pour ses
  propres tables). Forme demandée à BAO-5 (proposition de la session, à confirmer) : dans `src/core/resources/index.ts`, une clé
  `RESOURCE_RATES_SERVICE = 'resources.rates'` et `interface ResourceRatesSource { stored(): readonly StoredRate[] | null }` (taux par
  personne d'aujourd'hui, exactement ceux de `ratesByPerson(resolve)` aplatis, comme `costOf` l. 182-185 ; **aucun contrôle de droit**,
  jamais exposé par une méthode ni un écran ; jamais d'erreur : `null`), inscrite dans `onSessionOpen` de
  `src/backend/modules/resources/index.ts`. Ensuite, chez BAO-4 : la constante privée `VALUED_RATES_SERVICE` et son interface
  (`src/backend/modules/timesheets/service.ts` l. 168-179) remplacées par l'import, `RATES_KEY` de l'essai par la constante, et un essai
  de bout en bout sans lecteur factice. **D'ici là, dans le produit assemblé, la source S1 rend toujours `null`.**
- **S1-D2 — registre, ligne `BAO4.realise-valorise`** : la colonne des fichiers dit « `src/core/timesheets/valued.ts` (nouveau) » ; le
  fichier existait (ajout à la fin), et la ligne omet `src/backend/modules/timesheets/service.ts` (méthode `valuedForEarnedValue`) et
  l'essai `tests/integration/bao4-realise-valorise.test.ts`. État à porter par la coordination à l'intégration.
- **S1-D3 — numéros de ligne pour BAO-24 (recalés sur la tête de cette session)** : inscription de S1 dans
  `src/backend/modules/timesheets/index.ts` l. 70-73 (celle des restes passe de l. 65-67 à l. 67-69 : deux imports de plus) ; types de
  S1 dans `src/core/timesheets/valued.ts` l. 161-191 (`valueActuals` reste l. 101) ; `export * from './valued'` est l. 15 de
  `src/core/timesheets/index.ts` (la fiche disait l. 13). La fiche de BAO-24 (l. 382) cite encore l. 66-68.

## Questions au propriétaire

> **D-264 (2026-11-20)** : questions 2, 3, 4, 5, 7, 8, 9, 11, 12, 13 répondues (D-264), 6 et 10 renvoyées au sujet « équipe et droits » ; questions 14, 16, 19 et 20 répondues (D-265) ; 15 et 17 retirées, 18 renvoyée — voir la section « Relance D-264 (moment A du 2026-11-20) ».

1. **Répondue (2026-11-19, D-260).** À « Un compte Observateur (lecture seule) peut-il saisir ses propres temps passés ? », le
   propriétaire a répondu, mot pour mot : « Non, lecture seule (Recommandé) ». Appliqué à la relance 2 : seuls les comptes qui peuvent
   modifier les éléments du projet saisissent leurs temps et réestiment ; un Observateur lit seulement. Le reste de la règle ci-dessous
   (chacun voit les siens, le Responsable saisit pour une autre personne et voit tout, les autres voient le cumul) reste *appliqué en
   attendant*, sans réponse propre. Texte d'origine de la question :
   **Qui saisit et qui voit les temps d'une personne ?** *Appliqué en attendant* : chacun saisit et voit les siens ; le Responsable
   de projet et l'Administrateur saisissent pour une personne du projet (y compris sans compte) et voient tous les temps du projet ;
   les autres comptes voient seulement les totaux par élément, cumulés (ni par jour ni par semaine). À savoir : un élément porté
   par une seule personne donne quand même son temps total ; et un Observateur saisit ses propres temps comme tout compte.
2. **Reste à faire : calculé ou réestimé ?** *Appliqué en attendant* : calculé (prévu − réalisé, jamais négatif) tant que personne ne
   l'a réestimé ; la personne en charge de l'élément ou le Responsable de projet peut le réestimer, et la réestimation passe avant.
3. **Faut-il valider les feuilles de temps** (visa du responsable chaque semaine) ? *Appliqué en attendant* : aucune validation ;
   un temps saisi compte tout de suite.
4. **Où compter le reste à faire d'un élément en retard** (date de fin passée) ? *Appliqué en attendant* : il est compté « non
   planifié », et l'écran le dit ; il n'est reporté sur aucune date.
5. **Faut-il une note libre par temps saisi** (« ce que j'ai fait ») ? *Appliqué en attendant* : non (minimisation : un texte libre
   par personne et par jour décrirait son travail en détail).

6. **Qui peut rattacher une personne de la liste à un compte ?** Aujourd'hui tout responsable d'un projet le peut, sans trace au
   Journal ; or « ses propres temps » sont ceux de la personne rattachée à son compte (demande D10). *Appliqué en attendant* : rien
   de changé dans la liste des personnes (hors de ce chantier) ; à l'enregistrement, l'écran dit pour quelle personne il saisit et
   le serveur refuse si le rattachement a changé entre-temps.
7. **Le Journal du projet doit-il dire, à tout lecteur du projet, qui a saisi des temps et pour qui ?** *Appliqué en attendant* :
   oui, une ligne par enregistrement, sans jour ni quantité (consigne de la fiche). À savoir : la date de ces lignes laisse voir qui
   enregistre des temps et quand.
8. **Total du tableau : un élément annulé compte-t-il dans le prévu ?** *Appliqué en attendant* : son prévu et son réalisé entrent
   dans les totaux, il n'a ni reste ni écart ; le pied du tableau peut donc afficher un prévu sans écart correspondant.

9. **Peut-on encore saisir un temps sur un élément terminé ou annulé** (par exemple, un temps saisi en retard, après la clôture de
   l'élément) ? *Appliqué en attendant* (relance 1, le plus strict) : non, ni à l'écran ni par appel direct ; un temps déjà saisi
   s'y corrige ou s'y retire. Pour ajouter un temps, il faut rouvrir l'élément.

10. **Rôles « Valideur » déjà créés dans un espace** (relance 3, D-261). Un rôle prédéfini est copié dans l'espace à sa création : le
   rôle « Valideur » d'un espace existant ne reçoit pas tout seul le droit de saisir ses temps. *Appliqué en attendant* : rien n'est
   changé dans les espaces existants ; une personne qui gère les droits ajoute les deux capacités au rôle (le guide le dit). Faut-il
   une mise à jour automatique de ces rôles (hors de ce chantier, zone des droits) ?

11. **Élément terminé, quand la méthode compte les terminés dans la charge** (`includeDone`) (étape 2). *Appliqué en attendant* : un
   élément terminé y garde sa charge saisie entière, comme avant ; seul un élément **non terminé** est compté pour son reste. L'autre
   choix (reste nul, donc plus rien de compté dès qu'il a des temps) viderait la charge des éléments terminés que la méthode demande de
   montrer.
12. **Reste à faire et dates** (étape 2 ; complète la question 4). *Appliqué en attendant* : le reste part du **lendemain** du jour du
   serveur ; un élément dont la fin tombe aujourd'hui ou avant, ou dont la seule date (début seul compris) n'est plus à venir, a son
   reste « non planifié ». Autre choix possible : compter aujourd'hui, ou garder la période d'une date de début passée.
13. **Reste réestimé sur un élément sans charge saisie** (étape 2, relevé par la relecture de niveau 3). Avant l'étape 2, un élément
   sans charge saisie n'entrait pas dans la charge du projet. *Appliqué en attendant* : dès qu'une personne réestime son reste à faire
   (par exemple 3 jours), l'élément **entre** dans la charge pour ce reste (`src/core/finance/workload.ts` l. 477-478 ; essai
   `tests/unit/bao4-charge-reste.test.ts` l. 86). Autre choix possible : ne compter un reste que pour un élément qui a une charge saisie.

21. **Relance D-264, R-c — trois propositions appliquées en attendant** (session R-b/R-c, 2026-11-20 ; aucune ne change un rôle) :
    (a) le **viseur** est le compte qui tient `timesheets.setFor` **et** `timesheets.approve` sur le projet, **et** lit sans condition tout élément du
    projet — un visa couvre tous les temps d'une personne dans le projet ; un compte qui ne lit qu'une partie des éléments ne vise pas (le même
    ensemble de droits lit les états, m6) ; (b) une période du réglage courant qui **chevauche** un visa posé sous un autre réglage ne se vise pas
    (m5) : le viseur retire d'abord l'ancien visa ; (c) à une fusion, deux notes du même jour sont jointes « note de la personne gardée ; note de
    l'absorbée ». Autre choix pour (a) : `timesheets.approve` seul ; pour (b) : viser seulement les jours non couverts.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — **session BAO-4, étape 1 livrée sur la branche** (commits `345f1e2`, `3095015` (écran), `c41ce85`, `f7597d7` et le
  commit de ce journal ; l'orchestrateur intègre et vérifie sur le produit assemblé).
  - **UC couverts** : UC-18, en partie (temps saisis, prévu contre réalisé, reste à faire). Étapes 2 et 3 non commencées.
  - **Livré** : module `timesheets` (noyau pur, contrat, service, onglet « Temps » ordre 33, groupe pilotage) ; deux tables propres au
    poste ; section « Temps passés » du guide, chapitre 6.
  - **Choix dits** (décision confirmée par la fiche sauf mention) :
    - catalogue : lectures (`week`, `summary`), « ses propres temps » (`set`) et réestimation (`setRemaining`) **toujours permises
      avec contrôle de l'appelant** ; le service décide à blanc, par élément (`items.get`) et par personne. `setFor` et
      `erasePerson` : écritures ordinaires du projet, groupe `finance`. `presets-sans-assistant.test.ts` reste vert ;
    - « saisir pour une autre personne et lire le détail » est une seule capacité, `timesheets.setFor` (proposition de la session) ;
    - `timesheets.set` n'a aucun paramètre de personne ; garde facultative `expectedPersonId` ajoutée après la relecture ;
    - une saisie = un enregistrement de la semaine (bouton « Enregistrer la semaine »), donc une ligne au Journal, jamais une par case ;
    - les genres d'historique `timesheet` et `timesheet_remaining` sont propres au poste (`stationEventKinds`) ;
    - élément annulé : ni reste ni écart (proposition de la session, question 8) ; quantités arrondies au centième ;
    - pas de `hasProjectData` : l'onglet disparaît si la méthode ne configure plus la charge (limite).
  - **Fichiers attribués créés** : `src/core/timesheets/{index,summary}.ts` ; `src/core/contracts/api/timesheets.ts` ;
    `src/backend/modules/timesheets/{index,migrations,reads,service}.ts` ;
    `src/renderer/features/timesheets/{index.tsx,TimesheetTab.tsx,model.ts,timesheets.css}` ; `tests/unit/bao4-summary.test.ts` ;
    `tests/unit-web/bao4-grille.test.ts` ; `tests/integration/bao4-{temps,droits,envois-ia}.test.ts` ; `tests/e2e/bao4-temps.spec.ts`.
  - **Fichiers partagés, ajouts seuls** : `src/backend/modules/registry.ts` (2 lignes) ; `src/renderer/features/registry.ts`
    (2 lignes) ; `src/core/contracts/api/index.ts` (import, entrée, fins de ligne) ; `src/core/access/catalog.ts` (bloc BAO-4 après
    `'portfolio.setCapacity'`, le bloc BAO-5 n'existant pas encore sur ma base) ; `src/backend/modules/sync/recovery-fields.ts`
    (bloc BAO-4, quatre `station(...)`) ; `tests/unit/migrations-frozen.test.ts` (une empreinte) ;
    `docs/guide/06-risques-budget.md` (section avant « Au tableau de bord »). `f3b-garde-inventaire.test.ts` : aucun ajout (D9).
  - **Vérifications exécutées et résultats** (2026-11-19, conteneur Linux) :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, avant le premier changement et à la fin : « aucun
      chevauchement trouvé » (un point à examiner, connu : UC-18 partagé par onze fiches sans découpage au registre) ;
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conformes ;
    - essais du chantier, après les corrections de la relecture : `bao4-summary` 11, `bao4-grille` 4, `bao4-temps` 14,
      `bao4-droits` 9, `bao4-envois-ia` 2 — **40 réussis, 0 échoué, 0 ignoré** ; `migrations-frozen`,
      `recovery-fields-inventory`, `f3b-garde-inventaire`, `connectors-portees`, `presets-sans-assistant`, `tl2-historique-api` verts ;
    - e2e, après `node scripts/build.mjs` : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-temps.spec.ts` —
      **2 réussis** (individuel : saisie, correction, réestimation, clavier, en-têtes, thème sombre ; équipe : Contributrice et
      Responsable, aucun `access_denial`) ;
    - suite complète `npx vitest run` (sur `c41ce85`, avant les corrections de la relecture ; 1 711 s) : 1 658 fichiers,
      **18 539 réussis, 23 échoués, 202 ignorés, 2 échecs attendus**. Les 23 échecs :
      - 3 dus à ce chantier, hors de mes fichiers, non modifiés : `access.test.ts` (D3), `w4-1-journal-genres.test.ts` et
        `aud-8-journal-actions.test.ts` (D7) ;
      - 1 de mon fichier `bao4-droits.test.ts`, écrit pendant le passage ; relancé seul ensuite : vert ;
      - 19 dans `one-wasm-component`, `one-wasm-parity`, `documents-one`, `formats-pieces` (unité et intégration),
        `formats-matrix` : `ENOENT build/one/win32-x64/manifest.json`, fichier absent de ce conteneur. Hypothèse : sans lien avec
        ce chantier ; **non vérifié sur la base** `claude/scr-integration`.
      La suite complète n'a pas été relancée après les corrections de la relecture (seuls les essais listés plus haut l'ont été).
  - **Mutations tuées (13)** : noyau — reste négatif, réestimation ignorée, terminé traité en ouvert, annulé traité en ouvert, autre
    unité comptée ; service — élément non lu accepté à l'écriture, semaine d'une autre personne sans droit, détail par personne
    rendu à tous, projet non lu rendu vide au lieu du refus, jour dans le Journal, réestimation par n'importe qui, éléments non lus
    rendus, élément supprimé accepté.
  - **Écart à la règle « rouges d'abord »** : l'essai unitaire a été écrit avant le code mais lancé après ; les essais
    d'intégration ont été écrits après le service. Aucune sortie rouge préalable n'existe ; la preuve tient aux mutations ci-dessus.
  - **Relecture indépendante** (lecture seule, sans exécution) : aucun défaut bloquant dans le service. Corrigé et essayé : décision
    prise avant tout chargement du projet ; personnes retirées et effacement réservés à qui lit tout élément du projet ; nombre de
    temps d'une autre unité limité aux siens sans le droit de détail ; garde `expectedPersonId` ; plus de feuille gardée à l'écran
    après un refus de relecture. Non corrigé, porté en demande ou en question : D10 et question 6 (identité par la liste des
    personnes), question 7 (trace au Journal), question 8 (totaux).
  - **Limites** :
    - temps propres au poste ; « rien n'est capté ni rejoué » est prouvé par les déclarations et le classement des tables, pas par
      un essai sur deux postes ;
    - jour non travaillé : signalé à l'écran seulement (`workcal.get`), le serveur ne le lit pas (D2) ;
    - l'onglet « Charge » compte encore la charge entière (étape 2) ; pas de prévu par personne (étape 2) ;
    - fusion de personnes : port prêt, non appelé (D4) ; purge : fonction prête, aucun geste ne l'appelle (D5) ;
    - un parent et ses sous-tâches portant chacun une charge : prévu compté deux fois (BAO-2), écrit au guide ;
    - pas d'export des temps (BAO-16), pas de visa (question 3), pas de note (question 5) ;
    - projet clôturé, archivé ou prêté : refus par `assertWritable`, essayé seulement avec un projet à la corbeille ;
    - écran : changer de semaine ou de personne jette la saisie en cours sans avertir ; un temps d'une autre unité, masqué, ne se
      retire que par une nouvelle saisie de la case ;
    - si la méthode ne configure plus du tout la charge, l'onglet disparaît et les temps restent, non comptés ;
    - visibilité des deux genres d'historique pour un lecteur partiel : lue dans le code par la relecture, non essayée.
  - **Décisions ouvertes** : questions 1 à 8 ; demandes D1 à D11.
- 2026-11-19 — **Relance 1** (après la relecture adverse, qui a rendu « conforme »). Étape 2 non commencée. Rien n'est intégré :
  **la suite complète doit être rejouée par l'orchestrateur sur le produit assemblé** ; elle n'a pas été relancée ici (seuls les
  essais listés plus bas l'ont été).
  - **Point 1 — fait.** `src/backend/modules/timesheets/service.ts:116-133` : `scope()` relit les lignes une à une, décide, puis ne
    charge que les éléments lus (`items.list` borné à leurs identifiants, l. 131) ; `projects.get` ne lit que la ligne du projet.
    Essai `tests/integration/bao4-droits.test.ts:221` (compte limité à un élément ; l'autre élément porte des valeurs qui ne se
    relisent plus). Résultat vérifié : avant, `WORKSPACE_INVALID` rendu à ce compte ; après, sa ligne seule. À savoir : un compte qui
    **lit** l'élément abîmé reçoit toujours l'erreur d'intégrité (comme par `items.get`) : tout l'onglet lui est alors fermé.
  - **Point 2 — fait, avec un constat.** `tests/integration/bao4-deux-postes.test.ts:56` (point réel en boucle locale, postes
    simulés) : les quatre écritures faites sur A n'arrivent ni au point ni sur B (tables, événements, `sync_ops`), un élément créé en
    même temps y arrive. **L'affirmation « n'apparaît pas dans `sync_ops` » est fausse telle quelle** : le premier jet de l'essai
    était rouge, A garde une ligne locale par appel, jamais mise en attente d'envoi, **avec les paramètres** (jour et quantité) ;
    l'export la contient. Voir la demande **D12**. L'essai affirme donc « locale, jamais en attente, jamais appliquée ». Mutation
    tuée : sans `uncapturedMethods`, l'essai échoue (`state: pending`, horodatage d'envoi posé).
  - **Point 3 — non fait dans le code, demande écrite.** `hasWorkloadBlock` n'est pas exporté par `features/finance/index.tsx`
    (fichier d'un autre chantier) : demande **D13** ; commentaire en tête de la copie, `src/renderer/features/timesheets/index.tsx:10-13`.
  - **Point 4 — fait.** `service.ts:306-320` : sur un élément terminé ou annulé, un temps nouveau est refusé (`VALIDATION`, phrase
    l. 316) ; corriger ou retirer un temps déjà saisi pour cette personne et ce jour reste permis ; tout l'enregistrement est refusé si
    une case l'est. Écran mis d'accord : `TimesheetTab.tsx:147-148` (cases sans temps désactivées sur une ligne terminée ou
    annulée). Essais : `tests/integration/bao4-temps.test.ts:113` ; e2e `tests/e2e/bao4-temps.spec.ts:149-162`. Choix métier
    ouvert : **question 9**.
  - **Point 5 — fait.** Guide `docs/guide/06-risques-budget.md:193-196` (le cumul relu chaque jour redonne le détail par jour d'un
    élément porté par une seule personne) et `:202-208` (l'export, même « sans les noms des autres », garde les lignes des autres
    sous un identifiant stable ; trace locale du journal de synchronisation) ; `:215-216` (élément terminé ou annulé). Écran :
    `TimesheetTab.tsx:476`.
  - **Point 6 — fait** (cette section).
  - **Non touché**, comme demandé : D1, D3, D6, D7, D8, registre, STATUS, DECISIONS, `.github/`, liste des personnes (D10), réglages
    des questions 1, 6 et 7, échecs du lecteur OneNote.
  - **Sorties rouges gardées** (avant correction, `npx vitest run tests/integration/bao4-droits.test.ts
    tests/integration/bao4-temps.test.ts -t "relance 1"`) : « Tests 2 failed | 23 skipped (25) » —
    `bao4-droits.test.ts:230` : « PosError: Les champs enregistrés de cet élément sont invalides. » (rendu au compte qui ne lit pas
    l'élément) ; `bao4-temps.test.ts:125` : « Error: Un refus était attendu. ». Essai à deux postes, premier jet : « AssertionError:
    expected [ …(4) ] to deeply equal [] » (les quatre lignes `timesheets.*` de `sync_ops`, avec `"day":"2026-11-16","quantity":3`).
  - **Commandes exécutées et décomptes recopiés** (2026-11-19, conteneur Linux) :
    - `npm ci` : les dépendances étaient absentes du conteneur ; le `typecheck` lancé avant ne vérifiait rien (« Cannot find type
      definition file for 'node' »). Relancé après installation.
    - `npm run typecheck`, au début (après installation) et à la fin : sortie sans erreur, code 0.
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, au début et à la fin : « Verdict : aucun chevauchement
      trouvé ».
    - `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
    - `npx vitest run` sur les six fichiers du chantier (`bao4-summary`, `bao4-grille`, `bao4-temps`, `bao4-droits`,
      `bao4-envois-ia`, `bao4-deux-postes`) : « Test Files 6 passed (6) — Tests 43 passed (43) » (40 d'avant et 3 nouveaux).
      `bao4-deux-postes` lancé trois fois de suite : « Tests 1 passed (1) » chaque fois.
    - `npx vitest run` sur `migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `connectors-portees`,
      `presets-sans-assistant`, `tl2-historique-api` : « Test Files 6 passed (6) — Tests 212 passed | 1 skipped (213) ».
    - `npx vitest run` sur `access.test.ts`, `w4-1-journal-genres.test.ts`, `aud-8-journal-actions.test.ts` : « Test Files 3 failed
      (3) — Tests 3 failed | 27 passed (30) » — les trois échecs connus (D3 : « expected 89 to be less than or equal to 85 » ; D7),
      inchangés, non modifiés.
    - `node scripts/build.mjs` : « Build terminé », code 0 ; puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao4-temps.spec.ts` : « 2 passed (6.0s) ».
  - **Limites de cette relance** :
    - suite complète non rejouée (voir plus haut) ; aucun essai sous Windows ;
    - D12 : la trace locale de `sync_ops` n'est pas corrigée (hors de mes fichiers) ; le guide la dit ;
    - constat hors chantier, **hypothèse non approfondie** : dans l'essai à deux postes, la comparaison des tables répliquées
      (`identical`) a échoué deux fois sur trois sur `items` — `created_at` de l'élément décalé d'une milliseconde entre A et le
      point. La comparaison a été retirée de mon essai (elle ne prouve rien sur les temps) ; à regarder par la zone SD ;
    - le refus du point 4 n'a pas d'essai en espace d'équipe (même code que l'espace individuel) ;
    - écran : la raison d'une case désactivée n'est dite que par une infobulle (`title`), pas par un texte lu à coup sûr par un
      lecteur d'écran.
  - **Décisions ouvertes** : questions 1 à 9 ; demandes D1 à D13.
- 2026-11-19 — **Relance 2** (réponse du propriétaire à la question 1, D-260 ; mineurs de la relecture de suivi). Étape 2 non
  commencée. Rien n'est intégré : à intégrer et à vérifier par l'orchestrateur sur le produit assemblé.
  - **Incident de la session, à savoir** : le conteneur avait extrait la branche à `0b8464d`, **sans le commit de la relance 1**
    (`e081818`, pourtant déjà poussé). Le point 1 a donc été écrit sur cette base ancienne ; le premier envoi a été refusé, la
    relance 1 a été fusionnée (commit de fusion, deux conflits résolus à la main : cette fiche et `TimesheetTab.tsx`), puis le point 2
    a été repris sur l'écran de la relance 1 (cases désactivées d'une ligne terminée ou annulée). Tous les décomptes « à la fin »
    ci-dessous sont ceux d'**après** la fusion.
  - **UC couverts** : UC-18, en partie (droits de la saisie des temps ; accessibilité de la grille).
  - **Point 1 — un compte en lecture seule ne saisit plus** (décision confirmée : D-260).
    - Catalogue, bloc BAO-4 seul : `timesheets.set` et `timesheets.setRemaining` deviennent des écritures ordinaires, groupe `items`
      (celui d'`items.update`), portée du projet (`src/core/access/catalog.ts:478` et `:479` ; commentaire du bloc l. 462-469). Choix
      dit : la règle du catalogue plutôt qu'un contrôle du service, pour que le refus soit celui du contrôle d'accès (son message et
      sa ligne « Refus d'accès » au Journal). Portée « projet » et non « élément » : une saisie vise plusieurs éléments, et une cible
      « élément » ferait répondre le contrôle d'accès avant le refus unique « inconnu ou non lu » du service. Aucun autre bloc touché.
    - Rôles prédéfinis (non modifiés) : Contributeur (écriture du groupe `items`), Responsable de projet et Administrateur saisissent ;
      Observateur et **Valideur** (il ne tient que `items.transition`) lisent seulement. Les lectures `timesheets.week` et
      `timesheets.summary` restent « toujours permises » : `tests/unit/presets-sans-assistant.test.ts` reste vert, non modifié
      (attention de la fiche sur les rôles prédéfinis respectée : aucune lecture n'est refusée par le catalogue).
    - Service : `canReestimate` d'une ligne du tableau exige aussi le droit de réestimer
      (`src/backend/modules/timesheets/service.ts:222` et `:249`) ; en-tête et commentaires à jour. Les contrôles par élément (lu ou
      non, même refus qu'un inconnu) et par personne restent.
    - Écran : le droit est lu par `permissionFor` au chargement, sans appel « pour voir »
      (`src/renderer/features/timesheets/TimesheetTab.tsx:464`) ; règle pure `entryAccess`
      (`src/renderer/features/timesheets/model.ts:90`). Sans le droit : cases désactivées, ni « Enregistrer la semaine » ni
      « Annuler les modifications », aucune réestimation offerte, raison écrite sous la grille (`TimesheetTab.tsx:236`), texte d'usage
      adapté.
    - Essais : `tests/integration/bao4-droits.test.ts:84` (catalogue), `:102` (rôles prédéfinis), `:170` (Observatrice refusée par le
      contrôle d'accès : même début de message que son refus d'`items.update`, « aucun rôle attribué à ce compte ne l'accorde », refus
      inscrits au Journal, rien d'écrit ; Contributrice acceptée) ; `tests/unit-web/bao4-grille.test.ts:56` (lecture seule) ; e2e
      `tests/e2e/bao4-temps.spec.ts:263` (écran de l'Observatrice).
    - Guide : `docs/guide/06-risques-budget.md:190-195` (« Qui saisit et qui voit quoi »). Question 1 : « répondue ». Demande D3 :
      **deux** méthodes toujours permises (`timesheets.week`, `timesheets.summary`) au lieu de quatre ; `access.test.ts` dit 87 pour
      un plafond de 85.
  - **Point 2 — mineurs de la relecture de suivi.**
    - Raison d'une case désactivée : écrite sous la grille et rattachée à chaque case par `aria-describedby`
      (`TimesheetTab.tsx:170` ; ligne terminée ou annulée : note l. 214, texte `CLOSED_CELL_REASON` `model.ts:75` ; compte en lecture
      seule ou projet non modifiable : note l. 236). Le `title` de la relance 1 reste, en complément.
    - Flèches haut et bas : la case active la plus proche de la colonne, les cases désactivées sont sautées (`TimesheetTab.tsx:91-100`,
      règle pure `nextEnabledRow`, `model.ts:100`). Essais : `bao4-grille.test.ts:72` ; e2e `bao4-temps.spec.ts:164-192` (colonne
      active, désactivée, active ; colonne sans autre case active : le curseur reste).
  - **Essais rouges d'abord** (sorties gardées pendant la session, lignes recopiées) :
    - avant le code, `npx vitest run tests/integration/bao4-droits.test.ts tests/unit-web/bao4-grille.test.ts` :
      « Tests  7 failed | 10 passed (17) » — dont « Error: Un refus était attendu. » (l'Observatrice saisissait),
      « timesheets.set: expected { …(9) } to match object { status: 'precise', …(3) } », « contributeur timesheets.set: expected false
      to be true », « expected [ false, true ] to deeply equal [ false, false ] » (réestimation offerte à l'Observatrice),
      « TypeError: entryAccess is not a function », « TypeError: nextEnabledRow is not a function » ;
    - e2e sur le produit construit avec l'écran de la relance 1 (`e081818`) : « 2 failed » — `[data-timesheets="cases-fermees"]` :
      « element(s) not found » (aucune raison rattachée aux cases) ; `tbody input:disabled` attendu 14 : échec (cases actives pour
      l'Observatrice).
    - **Écart** : l'essai e2e des flèches a été écrit après le code (repris après la fusion) ; sa preuve est la mutation M5.
  - **Mutations tuées (5)** : M1, groupe `finance` au lieu d'`items` pour `timesheets.set` (« 9 failed | 2 passed (11) ») ; M2,
    réestimation offerte sans le droit (« 1 failed | 10 passed (11) ») ; M3, droit ignoré par `entryAccess` (« 1 failed | 5 passed
    (6) ») ; M4, case désactivée non sautée dans `nextEnabledRow` (« 1 failed | 5 passed (6) ») ; M5, l'écran ne dit plus quelles
    cases sont désactivées, e2e : « 1 failed, 1 passed », `expect(cell(page, 'A-3 Bilan', 'lundi 16 novembre')).toBeFocused()`.
    M1 à M4 ont été jouées avant la fusion, M5 après.
  - **Commandes exécutées et décomptes réels** (2026-11-19, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck`, au début et à la fin : sans erreur, code 0 ;
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, au début et à la fin : « Verdict : aucun chevauchement
      trouvé » ;
    - `npm run lint:boundaries`, à la fin : « Frontières d'architecture : conformes. » ;
    - `npx vitest run` sur les six fichiers du chantier (`bao4-droits`, `bao4-temps`, `bao4-envois-ia`, `bao4-deux-postes`,
      `bao4-grille`, `bao4-summary`) : « Test Files  6 passed (6) », « Tests  47 passed (47) » ;
    - `npx vitest run` sur `presets-sans-assistant`, `migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
      `connectors-portees`, `tl2-historique-api` : « Test Files  6 passed (6) », « Tests  212 passed | 1 skipped (213) » ;
    - `npx vitest run` sur `access.test.ts`, `w4-1-journal-genres.test.ts`, `aud-8-journal-actions.test.ts` : « Test Files  3 failed
      (3) », « Tests  3 failed | 27 passed (30) » — les trois échecs connus, hors de mes fichiers, non modifiés : D3 (« expected 87 to
      be less than or equal to 85 », 89 avant cette relance) et D7 ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao4-temps.spec.ts`, sur le code final : « 2 passed (8.2s) » ;
    - suite complète `npx vitest run` : **non relancée** ; aucun essai sous Windows.
  - **Fichiers modifiés** : `src/core/access/catalog.ts` (bloc BAO-4), `src/backend/modules/timesheets/service.ts`,
    `src/renderer/features/timesheets/{TimesheetTab.tsx,model.ts}`, `tests/integration/bao4-droits.test.ts`,
    `tests/unit-web/bao4-grille.test.ts`, `tests/e2e/bao4-temps.spec.ts`, `docs/guide/06-risques-budget.md` (section du chantier),
    cette fiche. Dans `bao4-droits.test.ts`, trois comptes d'essai ont changé de rôle pour garder leurs essais sous la nouvelle règle :
    Sophie (Contributrice du seul projet Beta), Théo et Léa (lecture partielle **et** écriture des éléments d'Alpha).
  - **Limites et points ouverts** :
    - un compte dont l'écriture des éléments est limitée à un type ou à un élément (et non au projet) ne saisit pas ses temps : la
      portée de la règle est le projet (le plus strict ; **hypothèse** lue dans `src/core/access/decision.ts`, non essayée) ;
    - `timesheets.setFor` (saisir pour une autre personne) reste dans le groupe `finance`, inchangé : un rôle sur mesure qui tiendrait
      l'écriture « Budget et charge » sans l'écriture des éléments saisirait encore pour autrui. Aucun rôle prédéfini n'est dans ce
      cas. Point ouvert pour le propriétaire ou la coordination ;
    - un Valideur ne saisit pas ses temps : conséquence de la règle, non demandée telle quelle au propriétaire ;
    - un même refus répété (même compte, même méthode, même projet) n'est inscrit qu'une fois au Journal : comportement du contrôle
      d'accès, constaté par l'essai (`access/service.ts`, `recordDenial`) ;
    - les entrées `station(...)` de `recovery-fields.ts` sont inchangées (les deux méthodes restent des écritures) ;
    - non faits, laissés à l'orchestrateur comme demandé : D1, D3 (plafond ; posé depuis par l'orchestrateur à 94 dans `access.test.ts`, commits `4f02e9b9` puis `6e7ed88a`), D6 à D8, D12, lien personne-compte, registre, STATUS,
      DECISIONS, § 8 de `docs/CONTRACTS.md` ; échecs du lecteur OneNote non touchés.
  - **Décisions ouvertes** : questions 2 à 9 (la 1 est répondue pour la saisie par un compte en lecture seule) ; demandes D1 à D13.
- 2026-11-20 — **Relance 3 (D-261)** — réponse du propriétaire (par boutons, mot pour mot) à « Un Valideur doit-il pouvoir saisir ses
  propres temps passés ? » : « Oui, ses propres temps » (option : « Un Valideur saisit ses temps à lui (pas ceux des autres), même sans
  droit de modifier les éléments. »). Réponse précédente pour l'Observateur, « Non, lecture seule (Recommandé) », toujours appliquée.
  Étape 2 non commencée. Rien n'est intégré : à intégrer et à vérifier par l'orchestrateur sur le produit assemblé.
  - **UC couverts** : UC-18, en partie (droits de la saisie des temps).
  - **Règle choisie** (proposition de la session, la plus simple trouvée) : la saisie tient à deux **droits nommés**, les capacités
    « Saisir ses propres temps passés » (`timesheets.set`) et « Réestimer le reste à faire d'un élément dont on a la charge »
    (`timesheets.setRemaining`). Un rôle les porte par l'écriture des éléments (groupe `items` : Contributeur, Responsable de projet,
    Administrateur) ou **par leur nom**, sans aucune écriture d'élément (Valideur, rôle sur mesure). Aucun code ne cite un rôle.
    Le contrôle est celui du contrôle d'accès du serveur (catalogue), avant le service ; le service garde ses contrôles par élément
    et par personne (ses temps : `timesheets.set` n'a aucun paramètre de personne ; son reste : la personne en charge de l'élément).
    `timesheets.setFor` et `timesheets.erasePerson` : inchangés (groupe `finance`).
  - **Résultat vérifié, à savoir** : le serveur appliquait déjà cette règle (une capacité s'accorde par son nom) ; **aucune ligne de
    code du serveur n'a changé**, seulement des commentaires. Ce qui manque pour que le rôle prédéfini « Valideur » saisisse est
    dans `src/core/access/presets.ts`, fichier des rôles, que la session ne modifie pas : **demande D14** (texte exact plus haut).
    **Tant que D14 n'est pas versée, le rôle prédéfini « Valideur » ne saisit pas ses temps.**
  - **Écartés** : faire suivre `timesheets.set` du droit de changer l'état (`equivalentTo: 'items.transition'`) — réservé par le
    catalogue aux méthodes de rejeu, et droit caché plutôt que nommé ; une méthode « toujours permise » avec exception dans le
    service — c'était la règle retirée à la relance 2, et elle rouvrirait la saisie à l'Observateur.
  - **Fait** :
    - `src/core/access/catalog.ts:489-494` : commentaire du bloc BAO-4 (règle D-260 et D-261) ; les lignes des méthodes (`:503-506`)
      sont inchangées ;
    - `src/backend/modules/timesheets/service.ts:4-9` : en-tête (droits nommés, aucun rôle reconnu par son nom) ;
    - écran : `src/renderer/features/timesheets/model.ts:82-83` (la raison de la lecture seule nomme le droit, elle ne dit plus
      « modifier les éléments ») et `:85-89` ; `TimesheetTab.tsx:506` (texte d'usage) et en-tête `:6-7`. Le bouton et les cases
      suivent toujours `permissionFor('timesheets.set')` (`TimesheetTab.tsx:464`) et `canReestimate` rendu par le serveur ;
    - essais : `tests/integration/bao4-droits.test.ts:118` (rôles prédéfinis, dont « pour une autre personne »), `:129` (garde de
      D14), `:232` (Valideur : saisie, correction, retrait, reste de son élément ; refus pour une autre personne par `setFor`,
      feuille d'une autre personne, `expectedPersonId`, `erasePerson`, `items.update` ; rien d'écrit ; Journal sans jour), `:279`
      (rôle sur mesure : le seul droit nommé, sur un seul projet) ; Observateur `:195` et Responsable `:175`, inchangés (la liste
      des personnes y compte Véra) ; `tests/unit-web/bao4-grille.test.ts:63-65` ; e2e `tests/e2e/bao4-temps.spec.ts:304-332`
      (Valideuse : 21 cases actives, aucun choix de personne, enregistrement, « Réestimer » offert sur son seul élément, aucun
      refus inscrit) ;
    - guide : `docs/guide/06-risques-budget.md:341-349` (droits nommés, Valideur, rôle sur mesure, limite des rôles déjà créés).
      **Le guide dit que le Valideur saisit : vrai seulement une fois D14 versée.**
  - **Dans les essais, le compte Valideur** porte le préréglage **plus** les deux capacités (`VALIDEUR`, `bao4-droits.test.ts:53` ;
    `VALIDEUR_OWN_TIMES`, `bao4-temps.spec.ts:33`), pour essayer la règle sans toucher `presets.ts`.
  - **À deux postes et un point** : sans objet. La saisie ne se synchronise pas (tables propres au poste, méthodes non captées) :
    rien du Valideur ni d'un Observateur n'arrive au point. `tests/integration/bao4-deux-postes.test.ts` rejoué, vert, non modifié.
  - **Essais rouges d'abord** (sorties gardées pendant la session, lignes recopiées) :
    - `npx vitest run tests/integration/bao4-droits.test.ts`, compte Valideur = préréglage seul : « Tests  3 failed | 12 passed
      (15) » — « AssertionError: valideur timesheets.set: expected false to be true » ; « PosError: Opération refusée : le compte
      « Véra » n'a pas la permission « Saisir ses propres temps passés » (timesheets.set) sur le projet « Alpha » — aucun rôle attribué
      à ce compte ne l'accorde. » ; et la liste des personnes de l'essai du Responsable (Véra en plus, essai mis à jour) ;
    - `npx vitest run tests/unit-web/bao4-grille.test.ts`, avant le texte : « Tests  1 failed | 5 passed (6) » — « expected 'Votre
      rôle permet de lire les temps d…' to contain '« Saisir ses propres temps passés »' » ;
    - e2e, compte Valideur = préréglage seul : « 1 failed, 1 passed (22.0s) » — `tbody input:disabled` : « Expected: 0, Received: 21 ».
  - **Demande D14 essayée à blanc** : les trois lignes et la description posées dans `presets.ts`, puis retirées (`git checkout`) —
    `npx vitest run` sur `bao4-droits`, `tests/unit/access.test.ts`, `presets-sans-assistant`, `tests/integration/access.test.ts`,
    `access-service-writes` : « Test Files  5 passed (5) », « Tests  62 passed (62) ». **Non vérifié** : les autres essais du dépôt
    qui emploient le préréglage « Valideur » (une vingtaine de fichiers), ni la suite complète avec D14.
  - **Mutations tuées (2)** : garde « personne en charge » retirée de `setRemaining` : « Tests  3 failed | 12 passed (15) » (dont
    l'essai du Valideur, « Un refus était attendu. ») ; `timesheets.setFor` porté par le groupe `items` : « Tests  7 failed | 8 passed
    (15) ». Les deux remises en état (diff relu : commentaires seuls).
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck`, au début et à la fin : sans erreur, code 0 ;
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, au début et à la fin : « Verdict : aucun chevauchement
      trouvé » ;
    - `npm run lint:boundaries`, à la fin : « Frontières d'architecture : conformes. » ;
    - `npx vitest run` sur les fichiers de `grep -rl timesheets tests` (hors e2e : `bao4-droits`, `bao4-temps`, `bao4-envois-ia`,
      `bao4-deux-postes`, `bao4-summary`, `bao4-grille`, `sav-anon-vague`, `sav-anon-inventaire`, `tests/unit/access.test.ts`,
      `migrations-frozen`) et sur les gardes `presets-sans-assistant`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
      `connectors-portees`, `tl2-historique-api`, `w4-1-journal-genres`, `aud-8-journal-actions`, `tests/integration/access.test.ts` :
      « Test Files  1 failed | 17 passed (18) », « Tests  1 failed | 326 passed | 1 skipped (328) ». Le seul échec : la garde de D14
      (`bao4-droits.test.ts:129`), attendu tant que la demande n'est pas versée ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao4-temps.spec.ts` : « 2 passed (10.5s) » (après ce passage, seuls des commentaires et le guide ont changé) ;
    - suite complète : **non jouée** (consigne) ; aucun essai sous Windows.
  - **Fichiers modifiés** : `src/core/access/catalog.ts` (commentaire du bloc BAO-4), `src/backend/modules/timesheets/service.ts`
    (commentaire), `src/renderer/features/timesheets/{model.ts,TimesheetTab.tsx}`, `tests/integration/bao4-droits.test.ts`,
    `tests/unit-web/bao4-grille.test.ts`, `tests/e2e/bao4-temps.spec.ts`, `docs/guide/06-risques-budget.md` (section du chantier),
    cette fiche. Aucun contrat, aucune liste figée, aucun inventaire touché.
  - **Limites et points ouverts** :
    - un essai rouge est laissé sur la branche, exprès : la garde de D14 ;
    - rôles « Valideur » déjà créés dans un espace : inchangés par D14 (question 10) ;
    - l'écran n'offre « Réestimer » que si la saisie est offerte (`TimesheetTab.tsx:305`) : un rôle sur mesure qui tiendrait la
      réestimation sans la saisie pourrait réestimer par le serveur, sans bouton à l'écran. Non corrigé (cas hors des rôles prédéfinis) ;
    - les limites de la relance 2 sur la portée (droit attendu sur le projet, pas sur un type ou un élément) et sur `setFor`
      restent ; celle qui disait « un Valideur ne saisit pas ses temps » est levée par D-261, sous réserve de D14.
  - **Décisions ouvertes** : questions 2 à 10 ; demandes D1 à D13 (D14 versée par l'orchestrateur, D-261).
- 2026-11-20 — **Étape 2 (vague D-262)** : reste à faire dans la charge, prévu par affectation, aide du réalisé valorisé. Livrée sur la
  branche ; rien n'est intégré : **à intégrer et à vérifier par l'orchestrateur sur le produit assemblé**. Étape 3 non commencée.
  - **UC couverts** : UC-18, en partie (charge restante, prévu par personne ; réalisé valorisé : aide pure seulement, aucun écran).
  - **Décisions confirmées appliquées** : D-260 (Observateur en lecture seule) et D-261 (Valideur : ses propres temps) inchangées — aucune
    règle de droit n'a bougé, aucune méthode d'API nouvelle, aucune ligne du catalogue touchée.
  - **Fait** :
    - `src/core/finance/workload.ts` (passage borné) : huitième paramètre facultatif `remaining` (`{ asOf, byItem }`) de
      `computeWorkload` et `computeWorkloadDetailed` ; dans la boucle, charge = reste connu, réparti du lendemain d'`asOf` à la fin (début
      à venir gardé) ; fin ou seule date qui n'est plus à venir : « non planifié », phrase `workloadLateRemainingText` ; la phrase de
      l'ancienne l. 572 dit la règle quand le paramètre est fourni. Sans le paramètre, `null`, ou jour illisible : résultat identique,
      phrase comprise (essai). **Écart au passage, dit** : un type exporté (`WorkloadRemainingParam`) et la fonction de la phrase du retard
      ont été ajoutés à côté, dans le même fichier.
    - `src/core/timesheets/workload.ts` (neuf) : `remainingByItem` (éléments **ouverts** qui ont des temps comptés ou un reste réestimé),
      `plannedByPerson` (part × charge, reste des parts à la personne en charge), clé `TIMESHEETS_REMAINING_SERVICE`.
    - `src/core/timesheets/valued.ts` (neuf) : `valueActuals` — temps × taux appliqué (`chooseRate` de BAO-5), au jour du temps, par
      jour, semaine, mois ou année, bornes `from` et `until` ; totaux par période seulement ; `byPerson` seulement si l'appelant le
      demande (`people: true`, droit du taux) ; temps sans taux appliqué : « sans taux », aucun coût ; autre unité : ni compté ni converti.
      **Aucun service ni écran ne l'appelle** : BAO-8 et BAO-24 la brancheront, avec le droit du taux (`resources.setRate`).
    - `src/backend/modules/timesheets/service.ts` : `remainingForWorkload(projectId, reads?)` (des nombres par élément, ni personne ni
      jour ; avec `reads`, seules les lignes des éléments lus sont comptées ; jamais d'erreur) ; `summary` rend `minePlanned` (à chacun, le
      sien) et `byPerson[].planned` (avec `canManage` seulement, comme le détail par personne). `index.ts` : inscription du lecteur.
    - `src/backend/modules/finance/service.ts` (passage borné, `workload()` + une ligne d'import) : lecture par la clé, passage au calcul.
    - `src/backend/modules/access/service.ts` (passage borné, `workloadOfReadItems` + une ligne d'import) : même clé, lecture **limitée
      aux éléments lus**, passage à `computeWorkload`.
    - écran : `TimesheetTab.tsx`, `model.ts` (`personLine` : « 4 j passés, 6 j prévus », aucun mot d'évaluation ; « sur 6 prévus pour moi »).
    - contrat `src/core/contracts/api/timesheets.ts` (fichier du chantier) : deux champs **facultatifs** (`minePlanned`,
      `byPerson[].planned`) ; demande D17 pour le § 8. Aucun contrat d'un autre, aucune liste figée, aucun inventaire touché.
    - guide `docs/guide/06-risques-budget.md`, section « Temps passés » : prévu par personne, reste dans la charge, limites.
  - **Choix dits (propositions de la session)** : la phrase de la règle est dite dès que le module fournit les restes, **même sans aucun
    temps** — elle ne dépend d'aucune donnée, donc elle ne dit rien d'un élément non lu ; sans aucun temps, les **nombres** sont
    identiques à ceux d'avant, la phrase de la règle change (essai). Questions 11 et 12 pour les deux choix métier.
  - **Essais rouges d'abord** (sorties gardées pendant la session, lignes recopiées) :
    - `npx vitest run tests/unit/bao4-charge-reste.test.ts tests/unit/bao4-valorise.test.ts`, avant le code : 16 échecs sur 16 — dont
      « TypeError: remainingByItem is not a function », « expected { '2026-10-05': 5, '2026-10-12': 5 } to deeply equal { '2026-10-05': 3,
      '2026-10-12': 5 } », « expected [ [ 'Marie Durand', 4 ] ] to deeply equal [ [ 'Paul Petit', 3 ] ] », « TypeError: valueActuals is
      not a function » ;
    - `npx vitest run tests/integration/bao4-charge.test.ts`, avant le serveur : « Tests  6 failed (6) » — dont « expected [ [ 'Claire',
      10, +0 ] ] to deeply equal [ [ 'Claire', 6, 6 ] ] » ;
    - `tests/unit-web/bao4-prevu-personne.test.ts` : « TypeError: personLine is not a function » ;
    - e2e, premier passage : « 2 failed » (« unexpected value "1 sur 10 prévus pour moi" » : attente de l'étape 1 mise à jour ; et un
      premier jet de mon ajout qui visait un élément terminé, réécrit).
    - **Écart** : dans l'essai en lecture partielle, le rouge d'avant le code s'arrêtait sur le lecteur complet ; la preuve du passage
      d'`access/service.ts` est la mutation M4.
  - **Mutations tuées (11)**, chacune remise en état : M1 charge entière malgré le reste (« 6 failed | 3 passed (9) ») ; M2 début passé
    gardé (« 1 failed | 8 passed (9) ») ; M3 reste d'un élément en retard reporté (« 1 failed | 8 passed (9) ») ; M4 recalcul en lecture
    partielle sans les restes (« 1 failed | 5 passed (6) ») ; M5 lecteur des restes qui ignore le filtre des éléments lus (« 1 failed |
    5 passed (6) ») ; M6 `finance.workload` sans les restes (« 5 failed | 1 passed (6) ») ; M7 réalisé valorisé avec un taux non appliqué
    (« 1 failed | 6 passed (7) ») ; M8 ligne par personne rendue sans la demande (« 1 failed | 6 passed (7) ») ; M9 temps d'une autre
    unité compté (« 1 failed | 6 passed (7) ») ; M10 date d'état ignorée (« 1 failed | 6 passed (7) ») ; M11 reste d'un élément sans
    temps (« 1 failed | 8 passed (9) »).
  - **À deux postes** : sans objet, vérifié par lecture — aucune donnée nouvelle, aucune écriture nouvelle ; `finance.workload` est une
    lecture, les temps restent propres au poste (`bao4-deux-postes.test.ts` rejoué dans le lot, vert). Conséquence dite au guide : la
    charge d'un projet peut différer d'un poste à l'autre tant que les temps n'y sont pas les mêmes.
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, au début et à la fin : « Verdict : aucun chevauchement trouvé » ;
    - `npm run typecheck`, à la fin : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
    - `npx vitest run` sur les 58 fichiers de `grep -rlE "finance\.workload|computeWorkload|timesheets|portfolio\.workload" tests` (hors
      e2e) et sur `bao4-prevu-personne`, `presets-sans-assistant`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
      `connectors-portees`, `onglets-projet-garde`, `tl2-historique-api`, `w4-1-journal-genres`, `aud-8-journal-actions`,
      `tests/integration/access.test.ts` : « Test Files  66 passed | 1 skipped (67) », « Tests  909 passed | 2 expected fail | 8 skipped
      (919) » ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao4-temps.spec.ts` : « 2 passed (10.4s) » (ensuite, seuls le guide et cette fiche ont changé) ;
    - suite complète : **non jouée** ; aucun essai sous Windows.
  - **Fichiers** : créés — `src/core/timesheets/{workload,valued}.ts`, `tests/unit/bao4-{charge-reste,valorise}.test.ts`,
    `tests/integration/bao4-charge.test.ts`, `tests/unit-web/bao4-prevu-personne.test.ts` ; modifiés — `src/core/finance/workload.ts`,
    `src/backend/modules/finance/service.ts`, `src/backend/modules/access/service.ts` (trois passages bornés), `src/core/timesheets/index.ts`,
    `src/core/contracts/api/timesheets.ts`, `src/backend/modules/timesheets/{index,service}.ts`,
    `src/renderer/features/timesheets/{TimesheetTab.tsx,model.ts}`, `tests/integration/bao4-{droits,temps}.test.ts` (détail par personne :
    `planned` en plus), `tests/e2e/bao4-temps.spec.ts`, `docs/guide/06-risques-budget.md` (section du chantier), cette fiche.
  - **Limites** :
    - la charge partagée du portefeuille garde l'ancienne règle et l'ancienne phrase (D15) ; le titre du bloc « non planifiée » (D16) ;
    - le jour du serveur est celui de `session.now()` (comme les jours de travail de la charge) : autour de minuit, il peut différer du
      jour local du poste ;
    - un élément affecté **sans date** paraît une fois par part dans « non planifiée » (limite de BAO-5, inchangée) ;
    - prévu par personne : une part d'une personne retirée de la liste, ou d'un nom hors liste, n'est rendue sous aucun nom ; un
      compte sans le droit du détail ne lit que le sien ;
    - réalisé valorisé : aucun appelant ; les temps d'une personne absorbée par une fusion ne suivent la personne gardée que si
      l'appelant passe `resolvePerson` (demande D4 toujours ouverte) ; le taux n'a pas de date d'effet (BAO-5) ;
    - l'onglet « Charge » ne se recharge pas tout seul après une saisie dans « Temps » : il relit à son ouverture (non essayé autrement) ;
    - un parent et ses sous-tâches : prévu et reste comptés deux fois (BAO-2), inchangé.
  - **Décisions ouvertes** : questions 2 à 12 ; demandes D1 à D13 et D15 à D18.

- 2026-11-20 — **Relance 4 (relance de l'étape 2, vague D-262)** : réserves de la relecture indépendante de niveau 3 (« conforme avec
  réserves », aucun bloquant) corrigées, et rien d'autre. Livrée sur la branche ; rien n'est intégré : **à intégrer et à vérifier par
  l'orchestrateur sur le produit assemblé**.
  - **UC couverts** : UC-18, en partie (inchangé). **Décisions confirmées appliquées** : D-260 et D-261, inchangées ; aucune ligne du
    catalogue touchée, aucune méthode d'API nouvelle.
  - **Fait** :
    1. **Droits du prévu par personne** (`src/backend/modules/timesheets/service.ts`, `summary`) : `byPerson[].planned` n'est rendu que si
       le compte tient `timesheets.setFor` **et** la lecture des affectations `resources.project` (nom vérifié au catalogue : « Lire les
       ressources d'un projet », groupe « Budget et charge », cible projet), décidée **à blanc, sans trace** par `reads.ts` (`d.may`,
       branche « lecture » d'`authorizeServiceWrite`). Sans elle : ni nombre prévu, ni personne citée pour sa seule part (seules les
       personnes qui ont un réalisé figurent). `minePlanned` reste rendu à la personne du compte, sans condition. Contrat
       (`src/core/contracts/api/timesheets.ts`) : commentaire de `byPerson` mis d'accord, forme inchangée. Guide : une phrase ajoutée à
       « Prévu par personne ». Demande **D20** à la zone des droits (libellé du catalogue).
    2. **CH-12** : `periodOfDay` (`src/core/timesheets/valued.ts`) appelle `periodOf` de `src/core/finance/workload.ts` pour la semaine et
       le mois, et ne garde que le jour et l'année ; `plannedByPerson` (`src/core/timesheets/workload.ts`) emploie `restOf` de
       `src/core/resources`. La répartition part × charge n'est ni recopiée ni déplacée : demande **D19** à BAO-5.
    3. **Jour du serveur** : `remainingForWorkload` rend le jour **local** du poste (`toIsoDate(new Date(this.s.now()))`), comme les
       réunions et les rapports ; essai aligné, et un essai nouveau (Auckland, 23 h 30 UTC). La limite « autour de minuit » du journal de
       l'étape 2 est levée pour ce lecteur.
    4. **Question 13** au propriétaire écrite (« appliqué en attendant » : un reste réestimé sur un élément sans charge saisie entre dans
       la charge). Aucun code changé pour ce point.
    5. **Mineurs** : D17 complétée (`NO_REMAINING_SOURCE`, `WorkloadRemaining`, `PlannedPart`) ; écran : « sur 1 prévu pour moi »
       (`minePlannedText` dans `model.ts`, même accord que `personLine`, employé par `TimesheetTab.tsx`) ; journal de l'étape 2 et
       commentaire du service : « seules les lignes des éléments lus sont comptées » ; écart « sans aucun temps » : demande **D21**.
  - **Essais rouges d'abord** (sortie gardée pendant la session, lignes recopiées) —
    `npx vitest run tests/integration/bao4-charge.test.ts tests/unit-web/bao4-prevu-personne.test.ts`, avant les corrections :
    « Test Files  2 failed (2) », « Tests  3 failed | 7 passed (10) » :
    - rôle sur mesure (lire les projets et les éléments, `timesheets.setFor`, sans lecture « Budget et charge ») : il recevait
      `"planned": 6` pour Claire, et Olga et Paul cités avec leur seule part (« expected […] to deeply equal […] ») ;
    - jour : « expected '2026-11-20' to be '2026-11-21' » ;
    - écran : « TypeError: minePlannedText is not a function ».
    Dans le même essai, verts dès l'origine (preuves ajoutées, pas des rouges) : une Contributrice et une Observatrice, chacune liée à
    sa personne et affectée, ne reçoivent que **leur** prévu (6 et 4), jamais `byPerson` ; aucun `access_denial` inscrit. L'ancienne
    affirmation vide de sens (`minePlanned` absent pour une Observatrice sans charge) est retirée.
    **Écart** : une attente de mon premier jet était fausse (elle cherchait `"planned":4` dans toute la réponse, or c'est aussi le prévu
    de l'élément « Recette ») ; remplacée par les noms et identifiants des personnes cachées.
  - **Mutations tuées (7)**, chacune remise en état (`git status` relu après) : M1 prévu des autres sans le droit des affectations
    (« 1 failed | 7 passed (8) ») ; M2 personne citée pour sa seule part (« 1 failed | 7 passed (8) ») ; M3 son propre prévu retiré sans
    ce droit (« 1 failed | 7 passed (8) ») ; M4 jour UTC (« 1 failed | 7 passed (8) ») ; M5 accord toujours au pluriel (« 1 failed |
    1 passed (2) ») ; M6 reste des parts perdu (« 1 failed | 8 passed (9) ») ; M7 semaine comptée au mois (« 1 failed | 6 passed (7) »).
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4` : « Verdict : aucun chevauchement trouvé » ;
    - `npx vitest run` sur les 58 fichiers de `grep -rlE "finance\.workload|computeWorkload|timesheets|portfolio\.workload" tests` (hors
      e2e), plus `bao4-prevu-personne`, `onglets-projet-garde` et `tests/integration/access.test.ts`, après les corrections :
      « Test Files  59 passed | 1 skipped (60) », « Tests  855 passed | 2 expected fail | 8 skipped (865) » ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao4-temps.spec.ts` : « 2 passed (11.0s) » (ensuite, seuls le guide et cette fiche ont changé) ;
    - suite complète : **non jouée** ; aucun essai sous Windows.
  - **Fichiers** : modifiés — `src/backend/modules/timesheets/service.ts`, `src/core/timesheets/{valued,workload}.ts`,
    `src/core/contracts/api/timesheets.ts` (commentaire seul), `src/renderer/features/timesheets/{TimesheetTab.tsx,model.ts}`,
    `tests/integration/bao4-charge.test.ts`, `tests/unit-web/bao4-prevu-personne.test.ts`, `docs/guide/06-risques-budget.md` (section
    du chantier, une phrase ajoutée), cette fiche. Aucun fichier partagé ni passage borné touché ; `core/finance/workload.ts` et
    `core/resources` sont seulement **importés** (`periodOf`, `restOf`).
  - **Limites** :
    - le droit du prévu des autres est décidé **sur le projet** : un compte qui ne lit les ressources que par une portée plus étroite
      (un type, un élément) ne reçoit aucun prévu par personne — le plus strict, non essayé séparément ;
    - sans la lecture des affectations, le prévu de la personne en charge d'un élément **sans** affectation n'est pas rendu non plus
      (il se déduirait pourtant du champ « responsable » de l'élément, que le compte lit) ;
    - le libellé du catalogue ne dit pas encore la règle (D20) ; l'accord de l'écran (« 1 prévu ») n'a qu'un essai du modèle, pas d'e2e
      propre ; l'essai du jour local change le fuseau du processus (`process.env.TZ`) le temps d'une lecture et le rétablit ;
    - les limites de l'étape 2 restent, sauf celle du jour.
  - **Décisions ouvertes** : questions 2 à 13 ; demandes D1 à D13 et D15 à D21.
- 2026-11-20 — **Relance D-264 préparée** par la coordination (moment A, procédure CTRL-5) : section « Relance D-264 (moment A du 2026-11-20) » ajoutée ; rien n'est construit ; registre et README à mettre à jour au lancement (P-7).
- 2026-11-20 — **Relance D-264/D-265, étape R-a (règles de calcul)**, session BAO-4, partie de `claude/scr-integration` (a992ee74).
  - **UC servi** : UC-18 (prévu contre réalisé, reste à faire, charge restante) ; aucun UC clos.
  - **Fait** (décisions D-264 q. 8, 9, 11, 12, 13 et D-265 q. 14 appliquées) :
    1. annulé retiré du prévu : `summarize` rend `plannedCounted` (faux pour un annulé ou sans prévu) et `totals.planned` sans les annulés ;
       le réalisé garde leurs temps ; ni reste ni écart ; prévu par personne nul pour un annulé (`service.ts`, `plannedOf`) ; à l'écran
       « 10 — retiré du prévu (élément annulé) » (`plannedText`) ;
    2. saisie permise sur un terminé ou un annulé : bloc 4 de `set` retiré ; `timesheets.week` rend toujours ces lignes ; la grille les range
       dans « Terminés et annulés », replié par défaut, **ouvert d'office s'il porte un temps de la semaine** (proposition de la session :
       sinon les totaux du jour compteraient une ligne cachée) ; cases désactivées et `CLOSED_CELL_REASON` retirés ; le libellé d'une case
       d'un élément fermé dit « (terminé) » ou « (annulé) » ;
    3. terminé : charge totale et réalisée, pas restante (déjà) ; pied du tableau en trois mots (`FOOTER_WORDS`) ; onglet « Charge » :
       un terminé ne compte **jamais**, `includeDone` sans effet, une seule phrase « éléments terminés et annulés exclus : l’onglet montre le
       travail qui reste à faire » ; portefeuille : phrase réécrite, compteur `includeDoneProjects` retiré ;
    4. reste réparti à partir de `asOf` **inclus** ; « non planifié » seulement si la fin est **avant** `asOf` ; phrases « avant le … » et
       « réparti à partir du … inclus jusqu’à sa fin » ; aide exportée `workloadDateKeys(def, config)` (clés de dates, par type) employée par
       `computeWorkloadDetailed` (et par R-d) ;
    5. question 13 (reste saisi sans charge) : confirmée, aucun code (essai existant `bao4-charge-reste.test.ts` « reste réestimé sans prévu :
       il compte », vert).
  - **Écart avec la fiche, à connaître** : sans le paramètre `remaining`, les **nombres** ne changent que pour une méthode qui coche
    `includeDone` ; la **phrase** des terminés change pour toutes les méthodes (une seule phrase, D-265).
  - **Fichiers** — chantier : `src/core/timesheets/summary.ts`, `src/core/timesheets/workload.ts` (en-tête), `src/backend/modules/timesheets/service.ts`,
    `src/core/contracts/api/timesheets.ts`, `src/renderer/features/timesheets/TimesheetTab.tsx`, `src/renderer/features/timesheets/model.ts`,
    `tests/unit/bao4-ra-regles.test.ts` (nouveau), `tests/unit-web/bao4-ra-ecran.test.ts` (nouveau), `tests/unit/bao4-charge-reste.test.ts`,
    `tests/integration/bao4-temps.test.ts` (essai « relance 1 » remplacé par l'essai R-a), `tests/integration/bao4-charge.test.ts` (phrase),
    `tests/e2e/bao4-temps.spec.ts`, cette fiche ; passages bornés : `src/core/finance/workload.ts`, `src/core/portfolio/workload.ts` ;
    guide (section du chantier) : `docs/guide/06-risques-budget.md` (phrases rendues fausses seulement).
  - **Essais rouges d'abord** (sorties gardées) : `tests/unit/bao4-ra-regles.test.ts` avant le code : « Tests 9 failed | 1 passed (10) » (le
    témoin « début à venir gardé » vert) ; `tests/unit-web/bao4-ra-ecran.test.ts` : « Tests 5 failed (5) » ; essai d'intégration R-a sur le
    service d'avant (fichier remis à `HEAD` le temps de l'essai, puis rétabli) : « Tests 1 failed | 14 skipped » (« expected [ [ 'Bilan',
    'open', +0 ] ] to deeply equal [ [ 'Migration', 'done', +0 ], …(2) ] »). L'e2e n'a pas été joué rouge.
  - **Verts** : `npx vitest run tests/unit/bao4-* tests/integration/bao4-* tests/unit-web/bao4-*` → « Test Files 12 passed (12) ; Tests 91
    passed (91) » ; `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
    `tests/unit/onglets-projet-garde.test.ts` et `tests/unit/ui-sombre-clair-identique.test.ts` → « 2 passed, 96 tests passed » ;
    `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-temps.spec.ts` → « 3 passed » (dont
    l'essai nouveau « méthode qui coche « compter les terminés » »).
  - **Mutations tuées** (fichier muté, essais R-a rejoués, fichier rétabli) : départ au lendemain (1 rouge) ; fin aujourd'hui « non planifiée »
    (1 rouge) ; terminé compté par la case `includeDone` (2 rouges) ; annulé compté au prévu (2 rouges) ; terminé compté au restant du tableau
    (3 rouges).
  - **Autres zones** : 50 fichiers d'essais qui lisent la charge, le portefeuille, les ressources ou la valeur acquise rejoués
    (`tests/unit/bao24-valeur-acquise.test.ts` compris) → « 3 failed | 615 passed » : les trois rouges annoncés, en demande R-a-D1.
  - **Gardes statiques** (`t4-sans-effet`, `t5-sans-effet`, `f1a-sans-migration`, `f3-ecrans`) : sans objet, aucun fichier nouveau qui lit ou
    écrit (seulement des essais). Deux postes : sans objet (aucune donnée nouvelle).
  - **Limites** : le Studio propose encore la case « compter les terminés » (R-a2) ; la charge par personne et le coût de l'onglet
    « Ressources » suivent encore `includeDone` (R-a3, à étendre aux `loads`) ; le portefeuille ne compte toujours pas le reste à faire (D15).
  - **Demandes** : R-a-D1, R-a-D2, R-a-D3 (ci-dessus). **Questions** : aucune nouvelle.
- 2026-11-20 — **Relance D-264, étape R-d (alerte « à replanifier » et propositions de date)**, même session, après R-a (commit 3b4e6f8).
  - **UC servi** : UC-18 (reste à faire, charge restante, mise à jour des dates) ; aucun UC clos.
  - **Fait** (D-264 question 4, lecture d'ORCH « propositions calculées par le produit, sans IA ») :
    1. noyau pur `src/core/timesheets/replan.ts` : `lateItems` (ouvert, fin ou seule date **avant** `asOf`, reste positif), `lateItemsText`,
       `itemDates` (par `workloadDateKeys` de R-a, importée), `proposeEnd` — P1 « au rythme prévu » (prévu ÷ jours de travail du début à la
       fin) et P2 « selon la capacité » (capacité ÷ jours de travail de la semaine ou du mois qui contient `asOf`), épuisement du reste à partir
       d'`asOf` **inclus**, demi-journée 0,5 (`workWeight`, `workWeightBetween`), jours non lus : chaque jour du calendrier compte ; aucune
       date inventée (phrase de la raison : sans prévu, sans début, sans capacité, sans personne en charge, zéro jour de travail) ; note pour
       un élément à plusieurs affectés (parts lues dans `finance.workload.unscheduled`) ; « ne tient pas compte des autres charges » dit en P2 ;
    2. `timesheets.summary` rend `asOf` (jour local du poste, même aide `today()` que `remainingForWorkload`) ;
    3. écran : `src/renderer/features/timesheets/replan.ts` (`loadReplan` : `items.list` et `finance.workload` par `callIfAllowed`,
       `permissionFor('items.update')` = `'yes'` pour le bouton ; `applyEnd` par `items.update` avec la version lue ; `buildReplan`, pur),
       section « À replanifier » en tête de l'onglet (`TimesheetTab.tsx`, `ReplanSection`), « Ne pas appliquer » sans rien garder, refus du
       service affiché tel quel ; styles dans `timesheets.css` (jetons seulement) ;
    4. la phrase de l'onglet « Charge » (`workloadLateRemainingText`) renvoie à « l’onglet « Temps », section « À replanifier » ».
  - **Fichiers** — chantier : `src/core/timesheets/replan.ts` (nouveau), `src/core/timesheets/index.ts`, `src/core/contracts/api/timesheets.ts`,
    `src/backend/modules/timesheets/service.ts`, `src/renderer/features/timesheets/replan.ts` (nouveau), `TimesheetTab.tsx`, `timesheets.css`,
    `tests/unit/bao4-replanifier.test.ts` (nouveau), `tests/unit-web/bao4-replanifier.test.ts` (nouveau), `tests/integration/bao4-temps.test.ts`
    (essai R-d), `tests/unit/bao4-charge-reste.test.ts` (phrase), `tests/e2e/bao4-replanifier.spec.ts` (nouveau), cette fiche ; passage borné :
    `src/core/finance/workload.ts` (la seule phrase `workloadLateRemainingText`) ; guide : paragraphe « À replanifier » de la section du chantier.
  - **Essais rouges d'abord** (sorties gardées) : `tests/unit/bao4-replanifier.test.ts` → « Cannot find module '../../src/core/timesheets/replan' »
    (aucun essai jouable) ; `tests/unit-web/bao4-replanifier.test.ts` → « Cannot find module …/features/timesheets/replan » ; essai
    d'intégration R-d → « Tests 1 failed | 15 skipped », « expected undefined to be '2026-11-20' » (`asOf` absent). L'e2e n'a pas été joué rouge.
  - **Verts** : `npx vitest run tests/unit/bao4-* tests/integration/bao4-* tests/unit-web/bao4-*` → « Test Files 14 passed (14) ; Tests 111
    passed (111) » ; `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « conformes » ; gardes statiques
    `t4-sans-effet`, `t5-sans-effet`, `f1a-sans-migration`, `f3-ecrans` → « Test Files 4 passed (4) ; Tests 51 passed (51) » ;
    `onglets-projet-garde` et `ui-sombre-clair-identique` → verts ; `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-replanifier.spec.ts tests/e2e/bao4-temps.spec.ts` → « 4 passed ».
  - **Mutations tuées** (`replan.ts` muté, essais R-d rejoués, rétabli) : départ au lendemain (6 rouges) ; jours non travaillés comptés
    (3 rouges) ; alerte sur un élément terminé (1 rouge) ; fin aujourd'hui alertée (1 rouge).
  - **Autres zones** rejouées (50 fichiers de la charge, du portefeuille, des ressources) : « 3 failed | 591 passed » — les trois rouges de
    R-a-D1, aucun nouveau.
  - **Deux postes** : la date validée est une modification ordinaire d'élément ; l'essai d'intégration vérifie que `items.update` est
    classée comme opération répliquée (`RECOVERY_FIELDS['items.update']` n'est pas « sans effet répliqué »), que le module n'a aucune
    écriture nouvelle (liste des six méthodes `timesheets.*` inchangée) et qu'un événement `item`/`updated` est inscrit ; aucun essai nouveau à
    deux postes (chemin couvert).
  - **Limites** : un compte à lecture partielle des éléments ne voit pas la section (R-d-D2) ; P2 emploie la capacité de la personne en
    charge saisie dans l'onglet « Charge » (pas la capacité partagée du portefeuille) ; « Ne pas appliquer » ne se souvient de rien (choix
    du propriétaire, ancienne question 15) ; aucune proposition par l'assistant.
  - **Demandes** : R-d-D1, R-d-D2. **Questions** : aucune nouvelle.
  - **Non fait dans cette session** (consigne) : R-b (note) et R-c (visa), niveau 3.
- 2026-11-20 — **Relance 5 (relecture indépendante de R-a `3b4e6f8c` et R-d `ae9de223`)**, même branche, partie de sa tête (`ae9de22`).
  - **UC servi** : UC-18 (reste à faire, charge restante, « À replanifier ») ; aucun UC clos.
  - **Groupe A — trois essais hors zone attendus après R-a (CH-143 étendu, lignes citées seulement)**, commit `951c36d` :
    `tests/unit/finance.test.ts` l. 230 (phrase nouvelle) et l. 233-237 (« la case `includeDone` est sans effet sur l’onglet « Charge » »,
    9) ; `tests/integration/bao5-relance1.test.ts` l. 95 (Marie 1,34, Paul 0,66 ; commentaire : « Ressources » = charge totale, terminées
    comprises ; « Charge » = reste à faire, terminées exclues). `resources.project.loads` et la fiche BAO-5 non touchés.
    Rouges avant : « Test Files 2 failed (2) ; Tests 3 failed | 28 passed | 1 expected fail (32) » (« expected [ [ 'Marie Durand', 1.34 ], …(1) ]
    to deeply equal [ [ 'Marie Durand', 9.34 ], …(1) ] », « expected 9 to be 19 », phrase) ; après : « Test Files 2 passed (2) ; Tests 31
    passed | 1 expected fail (32) ».
  - **Groupe B — mineurs, un par un** :
    - **m1** (`src/core/finance/workload.ts`, boucle des éléments) : la règle du retard s'applique dès que le jour du serveur est connu, que le
      reste soit connu ou non ; un élément sans temps qui n'est pas en retard garde sa répartition (début gardé). `remainingByItem` n'est **pas**
      le bon endroit (il ne connaît pas les dates ; y mettre les éléments sans temps aurait aussi ramené leur début à aujourd'hui) : non touché.
      Essais : `tests/unit/bao4-charge-reste.test.ts` « tâche de 10 j finie le 2 octobre, sans aucun temps » (charge « non planifiée » et
      `lateItems`) ; l'affirmation de l'ancienne règle du même fichier et `tests/integration/bao4-charge.test.ts` (« sans temps, il garde sa
      période ») réécrites. **Effet hors zone : R5-D1.**
    - **m2** : `usableDate` exportée de `workload.ts` ; `itemDates` l'emploie (aucune borne recopiée). Les jours hors 2000-2999 comptent en
      jours du calendrier dans P1 et P2 (règle de `capacityOf`), et la phrase le dit — sans cela, une fin en 1999 levait « Date hors 2000 à
      2999 ». Essai : fin au 02/10/1999 avec des temps → « À replanifier ».
    - **m3** : P2 prend son rythme sur la **première période entière** (semaine ou mois) qui commence le jour du serveur ou après et qui a des
      jours ouverts (`rhythmWindow`), jamais la période entamée ni une période fermée. Essais : vendredi 9 avec lundi-jeudi fermés → 0,4 j par
      jour, fin le 29/10 (ancienne règle : 2 j par jour, fin le 13/10) ; semaine en cours fermée → semaine du 12, fin le 30/10 ; mois →
      novembre. L'essai existant de P2 dit maintenant « semaine du 12/10/2026 » (même date).
    - **m4** : `exhaust` borné à 10 ans (`REPLAN_HORIZON_DAYS` = 3 653 pas) et à 2999, phrase « ne finissent pas dans les 10 ans » ;
      recherche de la période de P2 bornée à 10 ans ; écran : `buildReplan` sous `useMemo` ; `loadReplan(projectId, ids)` ne lit que les
      candidats (`items.list` avec `ids`, lots de 5 000), rien sans candidat ; la section se relit quand la liste des candidats change, sur un
      avis du projet qui n'est pas une saisie de temps, et sur un changement de la liste des personnes — un enregistrement de temps qui ne
      change pas les candidats ne relit rien. Essai de durée : 50 propositions extrêmes (début en 1001, reste 10¹², calendrier fermé jusqu'en
      2999) en moins d'une seconde ; l'essai « calendrier fermé jusqu'en 2999 » prenait 266 ms par appel avant (boucle jusqu'en 2999).
    - **m5** (`src/renderer/features/timesheets/replan.ts`) : liste des personnes lue par `callIfAllowed('people.list')` et passée à
      `workloadDaysResolver` ; la personne en charge est résolue (`personResolver(...).canonical`) avant de chercher ses jours et sa capacité ;
      `finance.workload` non lue → `capacity: 'unread'` → « capacité non lue » ; « plusieurs affectés » vient de `resources.project` (parts
      non nulles et reste à la personne en charge, comparés par la personne résolue), rien n'est dit sans affectations lues. Essais ajoutés.
    - **m6** : présentation sortie dans `src/renderer/features/timesheets/ReplanView.tsx` ; essai de rendu
      `tests/unit-web/bao4-replanifier-rendu.test.ts` (sans droit ou droit partiel : aucun bouton « Appliquer », phrase de lecture ; avec le
      droit : un bouton) ; e2e nouveau dans `tests/e2e/bao4-replanifier.spec.ts` (Observatrice : `items.update` « denied » ; Théo, écriture des
      éléments limitée au type « Action » : « partial » ; aucun bouton ; Paul, Responsable : un bouton ; aucun refus inscrit).
      **e2e joué rouge d'abord** sur un produit construit avec le bouton toujours affiché : « 1 failed, 1 passed (17.0s) », « Expected: 0,
      Received: 1 » à `section.getByRole('button', { name: /^Appliquer/ })` (Olga) ; puis vert sur le vrai code.
    - **m7** : la JSDoc de `remainingForWorkload` est rendue à sa méthode (`today()` a la sienne). Aucun code changé.
    - **m8** : `tests/integration/bao4-temps.test.ts` (essai R-d) fixe l'horloge (`vi.useFakeTimers({ toFake: ['Date'] })`, jeudi 8 octobre
      2026, 10 h locales) et attend `asOf` = « 2026-10-08 » ; horloge rendue dans `afterEach`.
    - **m9** : `cancelledVarianceText` (`model.ts`) : sous le tableau, une phrase quand un élément annulé porte des temps (« … un élément
      annulé n’a ni reste ni écart. L’écart total ne se recalcule donc pas à la main depuis le pied du tableau … »). Essai de la phrase.
    - **m10** : guide, section du chantier : la charge totale par personne de l'onglet « Ressources » compte les terminés, l'onglet
      « Charge » montre le reste à faire (règles de A.3) ; aussi : élément en retard sans temps (m1), fenêtre de P2 (m3), horizon de 10 ans
      (m4), « capacité non lue » et personne reconnue sous ses écritures (m5), phrase de l'annulé (m9). Phrases rendues fausses seulement.
  - **Essais rouges d'abord** (sorties gardées) : `tests/unit/bao4-charge-reste.test.ts` sur l'ancien `workload.ts` → « Tests 1 failed | 9
    passed (10) » (« expected [ { key: '2026-09-28', …(3) } ] to deeply equal [] ») ; `tests/unit/bao4-replanifier.test.ts` sur les anciens
    `replan.ts` et `workload.ts` → « Tests 8 failed | 10 passed (18) » (dont « expected { date: '2026-10-13', rhythm: 2 } to match object {
    date: '2026-10-29', rhythm: 0.4 } », « expected { start: null, end: null } to deeply equal { start: '1999-09-27', … } », « RangeError :
    Date hors 2000 à 2999 : 01/01/1001 ») ; `tests/unit-web/bao4-replanifier.test.ts` sur l'ancien `replan.ts` de l'écran → « Tests 8 failed
    | 6 passed (14) » ; `tests/unit-web/bao4-replanifier-rendu.test.ts` sans `ReplanView.tsx` ni la phrase → « Cannot find module
    …/ReplanView » ; e2e : ci-dessus. m7 et m8 : sans rouge jouable (commentaire déplacé ; horloge fixée — l'ancien essai ne rougissait
    qu'à minuit).
  - **Mutations tuées (8)**, chacune posée, essais rejoués, fichier rétabli (`git status` relu) : bornes 2000-2999 recopiées dans `itemDates`
    (1 rouge) ; période entamée gardée pour P2 (4) ; sans horizon de 10 ans (1) ; nom brut au lieu de la personne résolue (2) ; charge non lue
    dite « aucune capacité » (1) ; bouton sans le droit (1, rendu) ; phrase de l'annulé sans temps (1) ; règle du retard réservée aux
    éléments à temps (2).
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4` : « Verdict : aucun chevauchement trouvé » ;
    - `npx vitest run` sur les 66 fichiers qui lisent la charge, les temps, le portefeuille ou les ressources (hors e2e), plus les essais BAO-4,
      `onglets-projet-garde` et `bao4-replanifier-rendu` : « Test Files 8 failed | 57 passed | 1 skipped (66) ; Tests 19 failed | 884 passed |
      2 expected fail | 8 skipped (913) » — les 19 rouges sont ceux de R5-D1, tous hors zone ; tous les essais BAO-4 sont verts ;
    - `npx vitest run tests/unit/bao4-* tests/integration/bao4-* tests/unit-web/bao4-*` → « Test Files 15 passed (15) ; Tests 128 passed (128) » ;
    - gardes : `tests/unit/onglets-projet-garde.test.ts` et `tests/unit-web/ui-sombre-clair-identique.test.ts` → « Test Files 2 passed (2) ;
      Tests 96 passed (96) » ; `t4-sans-effet`, `t5-sans-effet`, `f1a-sans-migration`, `f3-ecrans` → « Test Files 4 passed (4) ; Tests 51
      passed (51) » ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-replanifier.spec.ts
      tests/e2e/bao4-temps.spec.ts` → « 5 passed (18.9s) » ;
    - suite complète : **non jouée** ; aucun essai sous Windows.
  - **Fichiers** — chantier : `src/core/timesheets/replan.ts`, `src/backend/modules/timesheets/service.ts` (JSDoc), `src/renderer/features/timesheets/{replan.ts,
    ReplanView.tsx (nouveau), TimesheetTab.tsx, model.ts}`, `tests/unit/{bao4-charge-reste,bao4-replanifier}.test.ts`,
    `tests/unit-web/{bao4-replanifier,bao4-replanifier-rendu (nouveau)}.test.ts`, `tests/integration/{bao4-charge,bao4-temps}.test.ts`,
    `tests/e2e/bao4-replanifier.spec.ts`, cette fiche ; passages (CH-143) : `src/core/finance/workload.ts` (`usableDate` exportée, règle m1,
    son commentaire), `tests/unit/finance.test.ts` et `tests/integration/bao5-relance1.test.ts` (lignes citées) ; guide (section du chantier).
    `src/core/timesheets/workload.ts` : non touché (voir m1).
  - **Limites** : R5-D1 (19 essais hors zone rouges ; écart charge du projet / charge partagée pour un élément passé sans temps, D15) ; la
    fenêtre de P2 peut tomber sur une semaine qui a un jour férié (rythme un peu plus fort, la phrase dit la semaine employée) ; la section se
    relit sur tout avis du projet hors saisie de temps (pas seulement sur une modification d'élément) ; « plusieurs affectés » n'est pas dit à
    un compte qui ne lit pas les ressources du projet ; R-b et R-c non partis (consigne).
  - **Demandes** : R5-D1, R5-D2. **Questions** : aucune nouvelle.
- 2026-11-20 — **Relance 6 (contre-relecture de la relance 5 : `951c36d3`, `7f9c5597`, `18de58f3`)**, même branche, partie de sa tête (`18de58f`).
  - **UC servi** : UC-18 (charge restante, charge partagée, « À replanifier ») ; aucun UC clos.
  - **A — R5-D1 (a), essais d'autres zones** (passage borné de la coordination : horloge ou dates seulement) :
    - intégration, commit `ad96c8f` : `vi.useFakeTimers({ toFake: ['Date'], now: … })` au début de chacun des 19 essais, au jour supposé
      (lundi 5 octobre 2026, 10 h ; `cal-charge-serveur` : lundi 3 août 2026, et pour les deux essais « passés » le jour de la fin de l'élément,
      1er avril et 13 mars 2026, seul jour où l'élément est encore planifié et sa période entamée), `afterEach(() => vi.useRealTimers())`.
      `sync-capacites-equipe` : l'horloge des postes y est injectée (`clock`) et le point refuse une heure reculée (« Le point refuse de fournir
      son état (HTTP 500) » avec `vi.useFakeTimers`) : `clock.at` est fixé **le temps de la seule lecture** de la charge (`onTestDay`, dans
      `financeRow` et `sharedClaire`), puis rendu. **Écart dit** : dans `cal-charge-serveur`, les titres « semaine du 30 mars, déjà passée » et
      « fermeture notée sur une date passée » restent ; à l'horloge fixée, la semaine est entamée (le vendredi saint du 3 avril est à venir) —
      sous la règle du retard, une charge sans temps ne s'affiche jamais dans une période entièrement passée.
      Rouges avant (gardé) : « Test Files 8 failed (8) ; Tests 19 failed | 95 passed | 1 expected fail (115) » ; après : « Test Files 8 passed (8) ;
      Tests 114 passed | 1 expected fail (115) ».
    - e2e, commit `a4c3525` : `testWeek()` dans `finance.spec.ts`, `res-pers-personnes.spec.ts`, `res-pers2-suite.spec.ts`, `bao5-ressources.spec.ts`
      — semaine du prochain lundi (jamais aujourd'hui), et la suivante si elle compte un jour férié (`holidayDates`), lundi à vendredi aux mêmes
      places ; attendus écrits à la main inchangés (« 7 j », « Semaine du ${W.monFr} »…). Fonction recopiée dans les quatre fichiers (pas de
      fichier d'aide e2e attribué). Rouges d'abord sur la branche (produit construit) : « 6 failed, 1 passed (1.4m) » — dont
      `finance.spec.ts:146` (Chloé/Chloë, même cause, hors des lignes citées) ; verts : voir les commandes.
    - **autres e2e, même cause** : 15 fichiers qui lisent la charge ou le portefeuille avec des dates fixes, joués sans B (`c2-moteur-reel`,
      `d233-rubrique-disques`, `finance-capacity-unit`, `imports-profils`, `imports`, `opening-progress`, `pil-boutons-droits`,
      `sm10-problemes-publication`, `sm18-fichier-v2`, `studio-2`, `sync-capacites`, `t11-repetition`, `t7-cases`, `ux-droits-sans-trace`,
      `w3-6-imports`) : « 42 passed, 1 skipped (4.0m) » ; après B : `connectors`, `pil-boutons-droits`, `sm12-galerie`, `sync-capacites`,
      `portfolio` verts (série finale). Aucun autre e2e traité.
  - **B — R5-D1 (b), portefeuille, voie minimale**, commit `d6162c1` : `computeSharedWorkload(…, asOf?)` passe `{ asOf, byItem: new Map() }` à
    `computeWorkloadDetailed` (table de restes vide : seule la règle du retard) ; deux phrases : « Seule la charge saisie … (les temps passés et
    les restes à faire de l’onglet « Temps » ne sont pas repris ici) … est compté « non planifié », comme dans l’onglet « Charge » du projet » et
    « Charge d’une cellule = somme des cellules affichées … sauf pour un objet qui a des temps passés ou un reste à faire réestimé » ; sans `asOf`
    (absent, `null`, illisible) : résultat et phrases d'avant (essai). `portfolio/service.ts` l. 697 et `access/service.ts` l. 1987 :
    `toIsoDate(new Date(this.s.now()))` (jour **local** du poste, même règle que `timesheets.today()`) et une ligne d'import chacun — **aucun droit
    changé** (diff : un import, un commentaire, un argument). Essais : `tests/unit/bao4-charge-reste.test.ts` (2) et
    `tests/integration/bao4-charge.test.ts` (2 : lecteur complet, cellule et charge non planifiée égales à celles de l'onglet ; lecture partielle,
    élément en retard seul lu, « non planifié », rien de l'élément non lu). Rouges d'abord : intégration « Tests 2 failed | 8 passed (10) »
    (« expected { cells: [ …(585) ], unscheduled: +0 } ») ; unitaire, ancien `workload.ts` : « Tests 1 failed | 11 passed (12) ».
    `portfolio-capacity` : vert à horloge fixée (A). **Effet** : quatre essais de plus rougis (R6-D2), traités de même. **D15 ouverte** pour les
    éléments à temps : limite au guide et dans les phrases.
  - **C — mineurs**, commit `28552b5` :
    - **r1** (`src/core/timesheets/replan.ts`) : la fenêtre de P2 (première période entière qui commence le jour du serveur ou après) se compte sur
      le **rythme seul** (`normalCalendar` : ni fermeture, ni férié, ni jour noté ; refait par `createWorkCalendar`, R6-D1) ; semaine : moyenne
      des semaines du rythme en vigueur (`rhythmWeeksAt`, comme `averageWeekWeight`) ; mois : le mois selon le rythme ; phrase « d’une semaine
      normale (rythme de la semaine du …, sans fermeture ni jour férié) ». Essai demandé (lundi 12 au jeudi 15 fermés, vendredi 9) : **fin le
      04/11/2026**, à 0,4 j par jour — **écart avec la consigne** (« vers le 29/10 ») : 6 j à 0,4 j font 15 jours de travail, et les quatre jours
      fermés ne comptent pas à l'épuisement (9, 16, 19-23, 26-30, 2-4 novembre) ; le 29/10 serait la fin si on les comptait (mutation « jours non
      travaillés comptés »). À confirmer par la coordination. Essai ajouté : fériés et jour noté sans effet, rythme de deux semaines (5 et 3) →
      4 jours. Essais existants mis à la nouvelle phrase ; « calendrier fermé jusqu'en 2999 » : P2 a maintenant un rythme, c'est l'épuisement
      qui ne tient pas dans 10 ans (phrase). Rouge d'abord : « Tests 7 failed | 13 passed (20) » (« expected { date: '2026-10-19', rhythm: 2 } to
      match object { date: '2026-11-04', rhythm: 0.4 } »).
    - **r2** (`src/renderer/features/timesheets/replan.ts`, `TimesheetTab.tsx`) : aucune lecture plus légère des affectations sous les droits
      (`resources.project` et `resources.person` seulement). `loadReplan` ne lit plus `resources.project` ; `loadShares(projectId)` le lit par
      `callIfAllowed`, une fois par ouverture de l'onglet dès qu'il y a un candidat (`useQuery` sur `[projectId, hasCandidates]`), et de nouveau
      seulement sur un avis `resource_assignment` du projet ; seules les parts (nom, pourcentage) sont gardées, le reste vient de `restOf`
      (`core/resources`). Rouge d'abord : « Tests 7 failed | 8 passed (15) ».
    - **r3** (guide, section du chantier) : P2 sur une semaine normale ; affectations lues à l'ouverture ; la limite du portefeuille dit qu'il suit
      la règle du retard mais pas les temps (D15). Chapitre 7 : demande R6-D3.
  - **D — R5-D2** : texte exact en R6-D4 (« Demandes au coordinateur »).
  - **Mutations tuées (6)**, chacune posée par script, essais rejoués, fichier rétabli par `git checkout` (`git status` vide ensuite) : portefeuille
    sans la règle du retard (3 rouges) ; recalcul en lecture partielle sans le jour (1) ; fenêtre de P2 comptée avec les fermetures (4) ; rythme de
    deux semaines non moyenné (1) ; `resources.project` relu avec les candidats (1) ; tout `ResourceItem` gardé (1).
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4` : « Verdict : aucun chevauchement trouvé » ;
    - `npx vitest run` sur les 62 fichiers qui lisent la charge, le portefeuille, les ressources ou les temps (unitaires, intégration, unit-web),
      plus `cal-charge-serveur` et les gardes `onglets-projet-garde`, `ui-sombre-clair-identique`, `t4-sans-effet`, `t5-sans-effet`,
      `f1a-sans-migration`, `f3-ecrans` : « Test Files 63 passed | 1 skipped (64) ; Tests 1043 passed | 2 expected fail | 8 skipped (1053) » ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `connectors`, `pil-boutons-droits`,
      `sm12-galerie`, `sync-capacites`, `portfolio`, `finance`, `res-pers-personnes`, `res-pers2-suite`, `bao5-ressources`, `bao4-temps`,
      `bao4-replanifier` : « 29 passed (2.7m) » ;
    - suite complète : **non jouée** ; aucun essai sous Windows ; `docs/guide/verifier-guide.mjs` signale des captures non produites par cette
      série partielle (sans rapport).
  - **Fichiers** — chantier : `src/core/timesheets/replan.ts`, `src/renderer/features/timesheets/{replan.ts,TimesheetTab.tsx}`,
    `tests/unit/{bao4-charge-reste,bao4-replanifier}.test.ts`, `tests/unit-web/bao4-replanifier.test.ts`, `tests/integration/bao4-charge.test.ts`,
    cette fiche ; passages accordés : `src/core/portfolio/workload.ts`, `src/backend/modules/portfolio/service.ts`, `src/backend/modules/access/service.ts`
    (jour seulement), essais d'intégration `cal-charge-serveur`, `finance`, `portfolio-capacity`, `res-pers-personnes`, `res-pers2-suite`,
    `sync-capacites-equipe`, `res-pers-relance1`, `acces-fuites-charge-colonnes` ; e2e `finance`, `res-pers-personnes`, `res-pers2-suite`,
    `bao5-ressources` ; **à confirmer (R6-D2)** : `tests/integration/portfolio.test.ts` ; guide (section du chantier).
  - **Limites** : D15 (portefeuille sans les restes des éléments à temps) ; r1 : écart 04/11 contre « vers le 29/10 » à confirmer ; `normalCalendar`
    recopie la technique de `rhythmOnly` (R6-D1) ; une affectation changée se voit dans « À replanifier » à son avis ou à la réouverture, pas
    autrement ; `testWeek` recopiée dans quatre e2e ; R-b et R-c non partis (consigne).
  - **Demandes** : R6-D1 à R6-D4 ; R5-D1 traitée, R5-D2 remplacée. **Questions** : aucune nouvelle.
  - Avant ce travail, la branche locale portait d'anciens commits d'étape 1 (`0b8464d`, réécrits sur l'origine) : gardés sous la branche locale
    `backup-local-etape1-0b8464d` (non poussée), puis la branche a été remise à `origin/claude/bao-4-temps-passes`.
- 2026-11-20 — **Relance 7 (constats de la contre-relecture de la relance 6 : `ad96c8f8` à `f9b13f69`)**, même branche, partie de sa tête
  (`f9b13f6`). Verdict reçu : conforme avec réserves, aucun bloquant. Passages accordés par la coordination (consigne de la relance).
  - **UC servi** : UC-18 (charge restante, charge partagée, « À replanifier ») ; aucun UC clos.
  - **R6-D1 (CH-12)** : `rhythmOnly` **exportée** de `src/core/finance/workload.ts` (le mot `export` et sa JSDoc, rien d'autre dans le fichier :
    diff de 7 lignes) ; `normalCalendar` et sa copie de la technique retirées de `src/core/timesheets/replan.ts`, qui importe `rhythmOnly`
    (l'import de `createWorkCalendar` y devient inutile, retiré). Essai `tests/unit/bao4-replanifier.test.ts` « relance 7 (R6-D1) — même semaine
    normale des deux côtés » : rythme de deux semaines (5 et 3) avec ancre, période de rythme au 2 novembre (4 jours), férié, fermeture et jour
    noté ; P2 appelle la `rhythmOnly` de la charge avec le calendrier (enveloppe transparente) et dit « sur 4 jours de travail d’une semaine
    normale », égal au poids du rythme seul lu par `rhythmOnly` sur les deux semaines ÷ 2 ; même lecture après le changement de rythme.
    Rouge d'abord : « expected "vi.fn()" to be called with arguments: [ { weeks: [ …(2) ], …(6) } ] ».
  - **R6-D2** : passage « horloge seulement » confirmé sur les quatre essais (`portfolio.test.ts` compris) ; aucun changement de plus.
  - **R6-D3** : `docs/guide/07-portefeuille.md`, « Charge partagée » : paragraphe « Élément en retard et temps passés » ajouté — un élément ouvert
    dont la fin (ou la seule date) est passée y est « non planifié », comme dans l'onglet « Charge » ; les temps passés et les restes à faire de
    l'onglet « Temps » n'y sont pas repris (D15), renvoi au chapitre 6. Aucune phrase existante modifiée.
  - **n1** : l'essai de durée (`performance.now()`, moins de 1 000 ms) est remplacé par un **compte de pas** : `workWeight` est enveloppé (il
    appelle la vraie fonction et compte un jour par appel) ; 50 cas extrêmes, au plus `50 × 2 × REPLAN_HORIZON_DAYS` jours parcourus (P1 et P2,
    un épuisement chacun), `REPLAN_HORIZON_DAYS` = 3 653 vérifié ; au-delà de la borne, l'enveloppe s'arrête net. **Mutation N4 tuée**
    (horizon retiré : `last = dayNumber(MAX_DATE)`) : « Tests 1 failed | 20 passed (21) », « Error: plus de 365300 jours parcourus ».
    Écart dit : une première version comptait par `vi.fn` ; sous la mutation, elle gardait chaque appel et le processus a manqué de mémoire
    (« Worker exited unexpectedly with signal SIGABRT », rouge mais pas net) : remplacée par un simple compteur.
  - **n2** : nouvel essai `tests/unit-web/bao4-replanifier-parts.test.ts` : la section « À replanifier » (`ReplanSection`, maintenant **exportée**
    de `TimesheetTab.tsx`, type de `data` réduit à `summary` et `calendars`) est rendue (`react-dom/server`) plusieurs fois avec un `useQuery`
    simulé qui relance sa lecture quand ses clés changent ; le vrai `loadShares` et le vrai `callIfAllowed` s'exécutent, seul le client est simulé.
    Candidats changés trois fois : `resources.project` lu **une fois** (la clé des candidats, elle, change) ; aucun candidat : aucune lecture ;
    autre projet : une de plus ; relue sur un avis `resource_assignment` du projet, pas sur une saisie de temps ni sur un autre projet. Rouge
    d'abord (composant non exporté) : « Element type is invalid … got: undefined », « Tests 3 failed ». **Mutation C2 tuée** (clés des parts
    `[projectId, candidateKey]`) : « AssertionError: expected 4 to be 1 », « Tests 1 failed | 2 passed (3) ».
  - **n3** (`tests/integration/cal-charge-serveur.test.ts`, essai Alsace-Moselle) : horloge fixée au **lundi 6 avril 2026**, 10 h : la semaine du
    30 mars est entièrement passée, comme le dit le titre (titre gardé). Rouge à la seule horloge changée : « TypeError: Cannot read properties of
    undefined (reading 'capacity') » — **la règle l'exige** : sous la règle du retard (D-264, question 4), un élément sans temps dont la fin est
    passée est « non planifié » et ne donne aucune cellule, donc aucune capacité de la semaine à lire. Changement : l'élément court du 30 mars au
    10 avril (fin à venir : il garde sa répartition et sa cellule de la semaine du 30 mars) ; **attentes inchangées** (capacité absente, puis 4
    avec Alsace-Moselle, puis absente). L'essai « fermeture notée sur une date passée » (horloge au 13 mars) n'est pas touché (non cité).
  - **n4** (`tests/integration/bao4-charge.test.ts`, l. 130 et 221) : horloge fixée (seule `Date`) au jeudi 19 novembre 2026 — 23 h 59 pour le
    lecteur des restes (jour local attendu « 2026-11-19 »), 10 h pour la phrase du portefeuille (« avant le 19/11/2026 ») ; `vi.useRealTimers()`
    dans `afterEach` ; import de `toIsoDate` et `formatDateFr` devenu inutile, retiré. Aucun rouge jouable (l'ancien essai ne rougissait qu'à minuit).
  - **finance.spec.ts l. 184 et 194** (essai Chloé/Chloë) : le changement de dates seul (`W.fri`, `W.monFr` de `testWeek()`, relance 6) est
    **ratifié par la coordination** (consigne de la relance 7) ; aucun autre changement.
  - **Mutations tuées (3)**, chacune posée par `sed`, essais rejoués, fichier rétabli depuis une copie (`git diff` relu) : horizon de 10 ans retiré
    (N4, 1 rouge) ; parts relues à chaque changement de candidats (C2, 1 rouge) ; P2 sur le calendrier entier au lieu de `rhythmOnly`
    (`normal = cal`, 5 rouges dont l'essai R6-D1).
  - **Commandes exécutées et décomptes réels** (2026-11-20, conteneur Linux, après `npm ci --ignore-scripts`) :
    - `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4` : « Verdict : aucun chevauchement trouvé » ;
    - `npx vitest run` sur les **55 fichiers** de la charge, du portefeuille et des ressources (unitaires, intégration, unit-web : ceux qui lisent
      `finance.workload`, `portfolio.workload`, `computeWorkload`, `computeSharedWorkload`, `resources.project` ou `resources.person`), plus tous
      les essais `bao4-*`, `cal-charge-serveur` et les gardes `onglets-projet-garde`, `ui-sombre-clair-identique`, `t4-sans-effet`, `t5-sans-effet`,
      `f1a-sans-migration`, `f3-ecrans` (69 fichiers) : « Test Files 68 passed | 1 skipped (69) ; Tests 849 passed | 2 expected fail | 7 skipped (858) » ;
    - `node scripts/build.mjs` (« Build terminé ») puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `finance`, `res-pers-personnes`,
      `res-pers2-suite`, `bao5-ressources`, `bao4-replanifier`, `bao4-temps`, `portfolio` : « 13 passed (52.9s) » ;
    - suite complète : **non jouée** ; aucun essai sous Windows.
  - **Fichiers** — chantier : `src/core/timesheets/replan.ts`, `src/renderer/features/timesheets/TimesheetTab.tsx` (export de `ReplanSection`),
    `tests/unit/bao4-replanifier.test.ts`, `tests/unit-web/bao4-replanifier-parts.test.ts` (nouveau), `tests/integration/bao4-charge.test.ts`,
    cette fiche (journal ; R6-D1, R6-D2, R6-D3 marquées ; R6-D4 complétée de l'export de `rhythmOnly`) ; passages accordés :
    `src/core/finance/workload.ts` (export seul), `tests/integration/cal-charge-serveur.test.ts`, `docs/guide/07-portefeuille.md`.
  - **Limites** : D15 toujours ouverte (portefeuille sans les restes des éléments à temps) ; écart r1 (04/11 contre « vers le 29/10 ») toujours à
    confirmer par la coordination ; l'essai n2 simule `useQuery` (relance sur changement de clés) : il prouve les clés et la règle de relecture
    données par la section, pas le vrai crochet ; `testWeek` toujours recopiée dans quatre e2e ; R-b et R-c non partis (consigne).
  - **Demandes** : aucune nouvelle (R6-D1 et R6-D3 traitées, R6-D2 confirmée, R6-D4 complétée). **Questions** : aucune nouvelle.
- 2026-11-20 — **Relance D-264/D-265, étapes R-b (note facultative) puis R-c (visa au choix par projet)**, session BAO-4 de niveau 3, partie de
  `claude/scr-integration` (`35d92bcb`). R-b livrée seule et poussée (`303e1bd`) avant R-c ; R-c dans le commit suivant, avec ce journal.
  - **UC servi** : UC-18 (temps saisis, prévu contre réalisé, reste à faire) ; aucun UC clos. Données personnelles : la note et le motif.
  - **R-b fait** (D-264 q. 5 « Note facultative » ; D-265 q. 16 « La personne et le responsable ») : note d'une ligne, 500 caractères au plus,
    rognée, sans saut de ligne ni caractère de contrôle (tabulation comprise) ; absente = inchangée, `null` = retirée, vide = retirée ; une note
    sans temps est refusée (`NOTE_NEEDS_TIME`, chemin `entries.N.note`) ; retirer le temps retire la note ; une note seule changée réécrit la case
    (une ligne au Journal, sans note). Lue par `timesheets.week` seulement, pour la personne ou avec `timesheets.setFor` (garde redite au seul
    endroit où elle sort) ; jamais dans `summary`, la charge, le réalisé valorisé, le Journal, `sync_ops`, un envoi à l'assistant. Migration
    `timesheets.0002_note` (`CHECK` 1 à 500). Fusion : notes jointes « gardée ; absorbée », tronquées à 500 sans couper un caractère. R-b1 :
    `WITHHELD_COLUMNS.timesheets_entries = {note}`. R-b2 : dans `journalTransaction`, `params` nul (et `base_revs` calculé sur ce nul) pour
    `tx.uncaptured !== null` et une méthode `timesheets.*` ; aucune autre méthode. Écran : champ « Note de la case … » sous la grille pour la case
    active, phrase « Lue par vous et par qui gère les temps du projet ; personne d'autre. », marque ✎ et « avec une note » dans le nom de la case ;
    en lecture seule, notes de la semaine listées ; la phrase d'un temps d'une autre unité dit que sa note n'est pas affichée.
  - **R-c fait** (D-264 q. 3 ; D-265 q. 19 et 20) : `timesheets.reviewSettings` (toujours permise, `callerChecked`), `setReviewSettings`,
    `approve`, `unapprove` (retire un visa **ou** un refus), `refuse` (motif obligatoire, mêmes bornes que la note) ; migration
    `timesheets.0003_visas` (deux tables, `CHECK` du motif avec `reason IS NOT NULL`, deux déclencheurs qui refusent un chevauchement, m5) ;
    `TABLES` du module (m16) ; périodes pures (`src/core/timesheets/review.ts`). Défaut « Pas de validation ». Une période se vise si elle est
    du réglage courant, finie (fin avant le jour local du serveur) et porte au moins un temps ; verrou en mode visa seulement, selon les bornes du
    visa posé (m13), saisie tardive comprise (m15), `CONFLICT` « Période visée le … par … : demandez le retrait du visa. » ; réestimation libre ;
    un temps saisi, corrigé ou retiré dans une période refusée lève le refus. **Journal** : une seule ligne, `timesheets.review_set`
    (« Validation des temps : réglage changé (…) »), genre `timesheet` existant (propre au poste) ; **aucune** ligne pour visa, refus, retrait,
    levée (B2). `TimesheetWeek.review` : verrous de la personne affichée ; refus avec motif à la personne et au viseur seulement.
    `TimesheetSummary.notReviewed` : en mode visa, avec `canManage`, temps comptés non couverts par un visa posé. Fusion (m8) : visa qui reçoit des
    temps de l'autre personne retiré, puis visa de l'absorbée qui chevauche un visa de la gardée retiré, le reste suit la gardée, sans
    événement ; `erasePerson` et `purgeProject` vident aussi les visas (et le réglage). R-c1 : `WITHHELD_COLUMNS.timesheets_visas = {reason}` ;
    `sav-anon-inventaire` : deux tables à `TABLES_FIGEES` et à l'inventaire, sans entrée pour `reason`. Catalogue (bloc BAO-4) et
    `recovery-fields.ts` (quatre `station(...)`). Écran : section « Validation des temps » (`ReviewView`, affichage seul) — réglage lu par tous,
    changé avec `canManage` ; tableau des états et gestes au seul viseur ; cases verrouillées désactivées et phrase rattachée ; phrase du refus ;
    « dont N … non visé(e)s » au pied du tableau.
  - **Propositions appliquées en attendant** (question 21) : viseur = `setFor` **et** `approve` **et** lecture de tout élément du projet ; période
    qui chevauche un visa d'un autre réglage non visable ; ordre des notes jointes. Celles de la fiche (m4) restent telles quelles.
  - **Fichiers** — chantier : `src/core/timesheets/{note,review,index}.ts`, `src/core/contracts/api/timesheets.ts`,
    `src/backend/modules/timesheets/{index,migrations,service}.ts`, `src/renderer/features/timesheets/{TimesheetTab.tsx,model.ts,timesheets.css,
    NoteField.tsx,ReviewView.tsx,review.ts}` (trois nouveaux, affichage ou aides pures, sans lecture ni écriture), essais `tests/unit/bao4-note.test.ts`,
    `tests/unit/bao4-visa.test.ts`, `tests/unit-web/bao4-note-ecran.test.ts`, `tests/unit-web/bao4-visa-ecran.test.ts`,
    `tests/integration/bao4-note.test.ts`, `tests/integration/bao4-visa.test.ts`, `tests/e2e/bao4-note-visa.spec.ts` (nouveaux),
    `tests/integration/{bao4-deux-postes,bao4-envois-ia,bao4-temps,bao4-droits}.test.ts`, `tests/unit-web/bao4-grille.test.ts` (listes figées du
    chantier mises à jour), cette fiche ; partagés (ajouts seuls) : `src/core/access/catalog.ts` (bloc BAO-4), `src/backend/modules/sync/recovery-fields.ts`
    (bloc BAO-4), `tests/unit/migrations-frozen.test.ts` (deux empreintes) ; passages bornés : `src/backend/modules/backup/anonymize.ts` (R-b1, R-c1),
    `tests/integration/sav-anon-inventaire.test.ts` (R-c1), `src/backend/modules/sync/service.ts` (R-b2) ; guide : `docs/guide/06-risques-budget.md`
    (section du chantier : deux paragraphes nouveaux, trois phrases rendues fausses corrigées).
  - **Rouges d'abord** (sorties gardées) : R-b, avant le code : « Test Files 5 failed (5) ; Tests 16 failed (16) » ; R-c, avant le code : 28 essais
    rouges sur quatre fichiers et le fichier d'écran introuvable. E2E non joués rouges.
  - **Mutations tuées : 23** (fichier muté, essais rejoués, fichier rétabli d'une copie). R-b (8) : la note rendue au seul détenteur de `setFor`
    (droit de la personne), à la seule personne (droit du responsable), note dans `data` de l'événement (**fuite au Journal**), `params` gardés dans
    `sync_ops`, ligne R-b1 retirée, note sans temps admise, notes non jointes à la fusion, note absente traitée comme retirée. R-c (15) : `setFor`
    retiré du viseur, `approve` retiré du viseur, refus lus par tout lecteur de la feuille, « dont N » sans `canManage`, réglage lu sans `scope`
    (compte d'un autre projet), **ligne au Journal pour chaque décision**, verrou retiré, chevauchement admis, refus jamais levé, fusion sans
    retrait du visa de la gardée, période vide visable, période en cours visable. **Trois mutations (approve retiré, refus lus par un
    gestionnaire, période en cours) ont d'abord survécu** : essais renforcés (rôle « Rémi » qui n'a que `setFor`, feuille de Claire lue par lui,
    temps en décembre), puis tuées.
  - **Commandes et résultats réels** (2026-11-20, conteneur Linux, `npm ci`) : `npm run typecheck` : code 0 ; `npm run lint:boundaries` :
    « Frontières d'architecture : conformes. » ; `npm run lint:overlaps` : « Verdict : aucun chevauchement trouvé » ; `npx vitest run` sur tous les
    `bao4-*`, `migrations-frozen`, `onglets-projet-garde`, `access`, `presets-sans-assistant`, `recovery-fields-inventory`, `f3b-garde-inventaire`,
    `connectors-portees`, `tl2-historique-api`, tous les `sav-anon-*`, `t4-sans-effet`, `t5-sans-effet`, `f1a-sans-migration`, `f3-ecrans`,
    `ui-sombre-clair-identique`, `ui-sombre-couleurs` (48 fichiers) : « Test Files 2 failed | 46 passed (48) ; Tests 2 failed | 1006 passed |
    1 skipped (1009) » — les deux rouges sont ceux annoncés (R-c2, R-b-D1) ; `npx vitest run` sur `sync-*`, `capture-precablage`, `d229-capture-*`
    (passage R-b2) : « Test Files 57 passed (57) ; Tests 640 passed | 1 expected fail | 1 skipped (642) » ; `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-note-visa.spec.ts tests/e2e/bao4-temps.spec.ts tests/e2e/bao4-replanifier.spec.ts` :
    « 8 passed (35.3s) ». Suite complète **non jouée** ; aucun essai sous Windows.
  - **Essais réels exigés, où** : droits (personne, responsable, Observatrice, rôle sur mesure « Victor » qui n'a que `timesheets.approve`, et
    « Rémi » qui n'a que `setFor`) : `bao4-visa.test.ts`, `bao4-note.test.ts` ; compte limité à un autre projet, `reviewSettings` compris, même refus
    qu'un projet inconnu, aucun refus inscrit : `bao4-visa.test.ts` ; Observatrice qui lit l'historique (ni nom ni état) : idem ; export anonymisé
    (note et motif retirés, noms remplacés) : `bao4-note.test.ts`, `bao4-visa.test.ts` ; deux postes (note, réglage, visas, refus restent sur A ;
    `sync_ops` sans paramètres) : `bao4-deux-postes.test.ts` (deux essais ; dates du second calculées à partir du jour) ; migrations figées :
    `migrations-frozen.test.ts` ; e2e de la note et du visa (relance comprise) : `bao4-note-visa.spec.ts`. Horloge fixée (2 décembre 2026) dans
    `bao4-visa.test.ts` ; mois calculés à partir du jour dans l'e2e du visa.
  - **Limites** : réglage et visas propres au poste (le viseur ne vise que les temps saisis sur son poste) ; les lignes de `sync_ops` écrites
    **avant** R-b2 gardent leurs paramètres (aucune purge) ; un visa couvre les éléments vivants du projet (un temps d'un élément à la corbeille
    n'entre ni au total d'une période ni à « période vide ») ; l'état « à viser » n'est rendu qu'au viseur et n'est relu par l'écran qu'à son
    chargement ou après un geste ; le libellé Journal de `timesheets.review_set` manque (R-c-D1) ; le motif tapé est perdu si le refus échoue (le
    formulaire se ferme à l'envoi) ; fusion de visas : règle de la fiche appliquée, aucune trace de ce qui a été retiré.
  - **Demandes** : R-b-D1, R-b-D2, R-c2, R-c-D1, R-c-D2 (section « Demandes au coordinateur »). **Questions** : 21 (nouvelle).
- 2026-11-21 — **Relance 8 (contre-relecture de niveau 3 de R-b et R-c : constats m1 à m4)**, session BAO-4 de niveau 3, partie de la tête
  `9a78db71` de la branche. Les deux essais figés accordés à l'intégration (`tests/unit/access.test.ts`, plafond 95 ;
  `tests/integration/sav-anon-vague.test.ts` l. 310 et 313) **ne sont pas refaits ici** : ils restent rouges sur la branche, comme attendu.
  - **UC servi** : UC-18 (visa des temps) ; aucun UC clos. Rien de m5 (« dont N non visées » et verrous rendus à qui tient `setFor`) : inchangé.
  - **m1 — condition « lit tout élément du projet » du viseur** : essai ajouté (`bao4-visa.test.ts`, « m1 : … lecture partielle des
    éléments ») — rôle sur mesure « Zoé » : `timesheets.setFor` et `timesheets.approve`, lecture du seul type « action », une décision
    qu'elle ne lit pas dans le projet. Elle ne lit ni états (`periods` absent) ni motif (feuille de Claire sans refus, aucun texte du motif),
    reçoit `canReview: false` et aucun geste ; `approve` et `unapprove` refusés (`FORBIDDEN`) ; aucun refus inscrit par ses lectures. Code
    inchangé.
  - **m2 — lignes `timesheets.entries_set`** : deux gardes ajoutées. (1) Essai du refus : la correction qui lève le refus porte une note
    (« Note de Zéphyrine ») ; toutes les lignes `entries_set` en base : `changes` vide, `data` ne porte que `summary`, et ni état
    (`approved`, `refused`, `to_review`, « à viser »), ni « visa », « visé », « refus », « motif », ni note. (2) Essai de l'Observatrice : après
    visa et refus, une saisie avec note qui lève le refus d'Hugo ; les lignes `entries_set` de `history.list` lues par elle ne disent rien de tout
    cela. Code inchangé (aucune fuite trouvée).
  - **m3 — visa de ses propres temps** : notion de « seul » trouvée et écrite dans la fiche (R-c, point 2) : **espace individuel**
    (`Caller.team` faux, lu de `access.status`), aucune notion nouvelle. Code : dans `decide` (viser, refuser, retirer), en équipe, une décision
    sur la personne rattachée au compte de l'appel est refusée (`FORBIDDEN`, `OWN_TIMES_REVIEW` : « Vos propres temps sont visés par un autre
    responsable du projet. », dans `src/core/timesheets/review.ts`) ; la période reste « à viser ». `reviewSettings` marque ces lignes `own: true`
    (en équipe seulement) ; l'écran n'y met aucun geste et dit la phrase. **Lecture de la session** (à confirmer par la coordination) : la
    décision dit « le visa » ; le refus et le retrait sur ses propres temps sont refusés aussi, sans quoi un responsable retirerait le visa posé par
    un autre sur ses temps pour les corriger. Essais : en équipe (Paul ne vise, ne refuse ni ne retire rien sur ses temps ; Marc les vise ; Paul
    vise toujours Claire ; aucun refus inscrit) et seul (la personne du poste refuse, vise et retire sur ses temps). Guide accordé (l. 399).
  - **m4 — gestes par droit** : `timesheets.reviewSettings` rend `gestures` (contrat additif, demande R8-D1) : `settings` = `setFor` **et**
    `setReviewSettings` ; `approve` = viseur ; `refuse` = viseur **et** `timesheets.refuse` ; `unapprove` = viseur **et** `timesheets.unapprove`,
    décidés à blanc (sans trace). `ReviewView.tsx` : formulaire du réglage seulement avec `gestures.settings` ; chaque bouton seulement avec son
    geste ; colonne « Gestes » absente sans aucun geste. `canManage` et `canReview` gardent leur sens. Essais : intégration (gestes de Paul,
    Rémi = `setFor` seul, Victor = `approve` seul, Ugo = viseur sans `refuse`, Yann = viseur sans `unapprove`, Olga, Claire ; aucun refus inscrit
    par la lecture ; appels directs refusés par le contrôle d'accès) ; unit-web (aucun formulaire sans `settings`, « Viser » seul, sans « Viser »,
    sans « Retirer », aucune colonne sans geste, ligne `own`).
  - **Fichiers** — chantier : `src/backend/modules/timesheets/service.ts`, `src/core/contracts/api/timesheets.ts`, `src/core/timesheets/review.ts`,
    `src/renderer/features/timesheets/ReviewView.tsx`, `tests/integration/bao4-visa.test.ts`, `tests/unit-web/bao4-visa-ecran.test.ts`, cette fiche
    (R-c point 2, R8-D1, journal) ; guide (section du chantier) : `docs/guide/06-risques-budget.md` (deux phrases accordées : droits du réglage et
    gestes offerts ; visa de ses propres temps seul ou en équipe). Aucun fichier partagé ni passage borné touché.
  - **Rouges d'abord** (sortie gardée, avant le code) : « Test Files 2 failed (2) ; Tests 7 failed | 22 passed (29) » — m1, m3 (deux), m4
    (intégration) et trois unit-web ; les gardes de m2 étaient vertes (aucune fuite), prouvées par mutation.
  - **Mutations tuées : 13 sur 13** (fichier muté, `bao4-visa` et `bao4-visa-ecran` rejoués, fichier rétabli d'une copie) : M1 lecture entière
    retirée du viseur (m1) ; M2 `state` ajouté à `data` d'une ligne `entries_set`, M3 « (refus levé) » dans son résumé (m2) ; M4 visa de ses
    propres temps admis en équipe, M5 refus étendu à l'espace individuel, M6 `own` jamais posé, M13 écran : gestes sur une ligne `own` (m3) ;
    M7 réglage sans `setReviewSettings`, M8 refuser sans `timesheets.refuse`, M9 retirer sans `timesheets.unapprove`, M10 écran : formulaire
    sur `canManage`, M11 écran : « Refuser » sans son geste, M12 écran : « Retirer le visa » sans son geste (m4).
  - **Commandes et résultats réels** (2026-11-21, conteneur Linux, `npm ci`) : `npm run typecheck` : code 0 ; `npm run lint:boundaries` :
    « Frontières d’architecture : conformes. » ; `npm run lint:overlaps` : « Verdict : aucun chevauchement trouvé » ; `npx vitest run` sur les 22
    `bao4-*`, `access`, les 13 `sav-anon-*`, `migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `f3b-garde-api`,
    `onglets-projet-garde`, `presets-sans-assistant`, `connectors-portees`, `tl2-historique-api` (44 fichiers) : « Test Files 2 failed | 42 passed
    (44) ; Tests 2 failed | 607 passed | 1 skipped (610) » — les deux rouges sont les essais figés accordés à l'intégration (« expected 95 to be
    less than or equal to 94 » ; `sav-anon-vague` l. 310, « null and string ») ; `npx vitest run` sur les 71 `sync-*` (aucun touché) : « Test
    Files 71 passed (71) ; Tests 678 passed | 1 expected fail | 1 skipped (680) » ; `node scripts/build.mjs` : code 0, puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-note-visa.spec.ts tests/e2e/bao4-temps.spec.ts` : « 6 passed (22.8s) ».
    Suite complète non jouée ; aucun essai sous Windows.
  - **Limites** : « ses propres temps » = la personne **rattachée** au compte (`people.accountId`) ; un responsable dont le compte n'est rattaché
    à aucune personne, ou à une autre, n'est pas reconnu (question 6, renvoyée au sujet « équipe et droits ») ; aucun e2e en équipe pour m3 et m4
    (intégration et rendu de l'écran seulement) ; la ligne `own` n'est rendue qu'au viseur (sans `canReview`, aucune ligne n'est rendue).
  - **Demandes** : R8-D1 (nouvelle). **Questions** : aucune nouvelle ; la lecture « refus et retrait aussi » de m3 est à confirmer par la
    coordination.
- 2026-11-22 — **Relance 9 (contre-relecture de niveau 3 : C1 et e2e manquants)**, session BAO-4 de niveau 3, partie de la tête `476f4ca2`.
  Le libellé du Journal `timesheets.review_set` et la ligne R8-D1 du contrat, faits par la coordination, **ne sont pas refaits**.
  - **UC servi** : UC-18 (visa des temps) ; aucun UC clos.
  - **Constat C1, confirmé** : la garde m3 de `decide` compare la personne visée à la personne **liée au compte au moment de l'appel** ; le
    compte délié, elle ne voit rien. Essai rouge de la séquence avant le code : période « visée » par Paul, verrou posé.
  - **Décision de la session (entre les deux propositions de la coordination)** : la première, **dans BAO-4 seul**, à la lecture et au verrou.
    Raison lue dans le code : la ligne du visa ne gardait que le **nom** de l'auteur (`created_by`), pas son compte ; un nom ne suffit pas (deux
    comptes de même nom, compte renommé). Donc une colonne `created_by_account_id` (migration `timesheets.0004_visa_author`), remplie à chaque
    visa ou refus posé. Règle (`counts`, `service.ts`) : en équipe, une ligne dont l'auteur est le compte **aujourd'hui lié** à la personne visée
    ne compte pas. Ligne posée avant la colonne : le nom de l'auteur comparé au nom et aux autres écritures de la personne liée. Appliquée
    partout où un visa est lu : états du viseur (`reviewSettings`), verrous et refus de la grille (`week`), « dont N non visées » (`summary`),
    verrou de la saisie (`set`), et `decide` (un autre viseur retire la ligne sans effet, ou vise : elle est remplacée, même sous un autre
    réglage de période). Rien n'est écrit ni retiré par la règle ; la seconde proposition (retrait au changement du lien) n'est pas retenue :
    aucune demande de passage sur le module des personnes.
  - **Écran** : la ligne porte `voided: true` (contrat additif, R9-D1) ; `ReviewView.tsx` dit « Un visa ou un refus posé par le compte de cette
    personne sur ses propres temps ne compte pas en équipe : la période reste à viser. » (`OWN_DECISION_VOID`, `src/core/timesheets/review.ts`).
    Guide : une phrase ajoutée (`docs/guide/06-risques-budget.md`, section du chantier).
  - **Port de fusion `personMerged`** : non branché, gardé à jour — la colonne suit la ligne (aucun changement de `mergeVisas` nécessaire).
  - **Essais d'intégration** (`tests/integration/bao4-visa.test.ts`, 4 nouveaux) : (1) la séquence de la sonde — « à viser », `own`, `voided`,
    aucun verrou, 5 j « non visés », saisie acceptée, puis Marc vise et ce visa vaut (verrou) ; (2) autres ordres — refus posé par soi-même sans
    effet et motif rendu à personne, retrait par un autre viseur, visa d'une semaine malgré une ligne sans effet d'un mois, ancienne ligne sans
    compte d'auteur ; (3) retour en espace individuel — la ligne vaut de nouveau (visée, 7 jours verrouillés), rien n'a été retiré ; (4)
    Observatrice — son `history.list` (projet et espace) est identique avant et après la sonde et sa correction, aucun événement nouveau en base
    (hors `access.account_selected`, provoqué par l'essai qui change de compte), aucun refus, aucun `voided` dans ce qu'elle lit.
    Écran (`tests/unit-web/bao4-visa-ecran.test.ts`, 1 nouveau) : la phrase, une fois, « Viser » gardé pour un autre viseur.
  - **E2E nouveau** (`tests/e2e/bao4-visa-equipe.spec.ts`, fichier du chantier) : (1) en équipe, Paul ne voit aucun geste sur ses temps et lit la
    phrase ; la sonde C1 jouée par l'API, puis l'écran : « à viser », phrase dite, case non verrouillée, saisie enregistrée, « dont 5 j non
    visés » ; (2) un rôle sur mesure (lecture, `setFor`, `approve`, `unapprove`, sans `refuse`) ne voit pas « Refuser », ni le formulaire du
    réglage ; il vise et retire. Aucun refus inscrit par ces écrans. Onglet ouvert par `ongletProjet` seulement.
  - **Fichiers** — chantier : `src/backend/modules/timesheets/service.ts`, `src/backend/modules/timesheets/migrations.ts`,
    `src/core/contracts/api/timesheets.ts`, `src/core/timesheets/review.ts`, `src/renderer/features/timesheets/ReviewView.tsx`,
    `tests/integration/bao4-visa.test.ts`, `tests/unit-web/bao4-visa-ecran.test.ts`, `tests/e2e/bao4-visa-equipe.spec.ts` (nouveau), cette fiche,
    `docs/guide/06-risques-budget.md`. Partagé (ajout annoncé, R9-D2) : `tests/unit/migrations-frozen.test.ts`.
  - **Rouges d'abord** (sortie gardée, avant le code) : « Test Files 2 failed (2) ; Tests 5 failed | 29 passed (34) » — les quatre essais
    d'intégration et l'essai de l'écran. Dans le quatrième (Observatrice), l'écart venait aussi de l'essai lui-même, qui comptait les choix de
    compte : compte corrigé pour les exclure.
  - **Mutations tuées : 13 sur 13** (fichier muté, `bao4-visa` et `bao4-visa-ecran` rejoués, fichier rétabli d'une copie) : M1 règle C1 retirée
    (**la séquence de la sonde**, 3 essais rouges) ; M2 verrou de la saisie sur toute ligne ; M3 états du viseur sur toute ligne ; M4 règle
    étendue à l'espace individuel ; M5 ancienne ligne toujours comptée ; M6 ligne sans effet non retirée avant le visa d'un autre ; M7 ligne sans
    effet qui bloque par chevauchement ; M8 compte de l'auteur non gardé ; M9 écran sans la phrase ; M10 « non visées » sur toute ligne ; M11
    verrous de la grille sur toute ligne ; M12 `voided` jamais posé ; M13 retrait d'une ligne sans effet refusé à un autre viseur.
  - **Commandes et résultats réels** (2026-11-22, conteneur Linux, `npm ci`) : `npm run typecheck` : code 0 ; `npm run lint:boundaries` :
    « Frontières d’architecture : conformes. » ; `npm run lint:overlaps` : « Verdict : aucun chevauchement trouvé » ;
    `npx vitest run bao4- access sav-anon- migrations-frozen recovery-fields-inventory aud-8-journal-actions garde` (110 fichiers : tous les `bao4-*`, `access*`,
    `sav-anon-*`, les gardes et `onglets-projet-garde`) : « Test Files 3 failed | 107 passed (110) ; Tests 3 failed | 987
    passed | 55 skipped (1045) ». Les trois rouges **existent à l'identique sur la tête `476f4ca2`** (rejoués dans une copie de travail à part) et
    relèvent de l'intégration : `access.test.ts` (« expected 95 to be less than or equal to 94 »), `sav-anon-vague.test.ts` (« null and string »),
    `aud-8-journal-actions` (« expected [ 'timesheets.review_set' ] to deeply equal [] » : libellé ajouté par la coordination, non refait ici).
    `node scripts/build.mjs` : code 0, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-note-visa.spec.ts
    tests/e2e/bao4-temps.spec.ts tests/e2e/bao4-visa-equipe.spec.ts` : « 8 passed (27.2s) ». Suite complète non jouée ; aucun essai sous Windows.
  - **Limites** : (a) tant que le compte reste **délié** de la personne, le produit ne sait pas que ce sont ses temps : le visa vaut jusqu'au
    lien (question 6, sujet « équipe et droits ») ; un responsable qui tient deux comptes n'est pas reconnu non plus. (b) Une ligne posée avant
    la colonne est jugée par le nom de son auteur : deux comptes de même nom ou un compte renommé peuvent tromper la règle pour ces seules
    lignes. (c) Visa posé en espace individuel, puis passage en équipe : la ligne est jugée par le compte gardé ; ce cas n'est pas essayé.
    **Effet (relance 10, m5)** : après le passage en équipe et le lien du compte à la personne, les visas qu'on s'était posés seul **cessent de
    verrouiller** (rien n'est retiré) ; avec **un seul compte**, personne ne peut les reposer (ni les retirer : on ne vise pas ses propres temps
    en équipe). **Effet (relance 10, m5)** : la base migrée (colonne `created_by_account_id`) est refusée par un poste à une version plus
    ancienne (`WORKSPACE_TOO_NEW`, règle générale de `src/backend/db/migrations.ts`).
    (d) `voided` n'est rendu qu'au viseur ; un Contributeur dont la période est dans ce cas voit seulement ses cases libres.
  - **Demandes** : R9-D1 (contrat § 8), R9-D2 (ajout au fichier partagé), R9-D3 (information). **Questions au propriétaire** : aucune nouvelle.
- 2026-11-22 — **Relance 10 (trois mineurs de la contre-relecture de niveau 3 ; aucun changement de comportement)**, partie de la tête
  `7c47efd9` (la branche locale était sur une ancienne tête, rewritée à distance : ancienne tête gardée en branche locale
  `backup-local-0b8464d`, branche alignée sur `origin`).
  - **m2** : essai ajouté `tests/integration/bao4-visa.test.ts` (« m2 : Marc refuse, Paul (délié) vise… ») : Marc refuse, Paul délié vise, Paul
    relie son compte ; la ligne remplacée porte Paul (nom et compte), la période reste « à viser », `voided`, `locks: []`, saisie libre.
  - **m3** : essai ajouté (« m3 : ancienne ligne… ») : ancienne ligne (`created_by_account_id` NULL) posée sous un alias de la personne liée :
    sans effet ; sous le nom d'un tiers : vaut (7 verrous).
  - **m5** : deux effets écrits ci-dessus (limites de la relance 9) et dans `docs/guide/06-risques-budget.md`.
  - **m1 (non demandé, rien changé)** : limite (a) de la relance 9 déjà écrite, avec renvoi à la question 6 (« équipe et droits »).
  - **Mutations tuées (2 sur 2)**, `service.ts` rétabli d'une copie : M1 l'`UPDATE` du remplacement ne met plus à jour `created_by_account_id`
    → « m2 » rouge ; M2 `person.aliases` ignorés dans `counts` → « m3 » rouge (« expected { …(9) } to match object { state: 'to_review',
    voided: true } »). Les deux essais passent sur le code non muté (« Tests 2 passed | 23 skipped (25) »).
  - **Commandes et résultats réels** (2026-11-22, `npm ci`) : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « conformes » ;
    `npx vitest run bao4- migrations-frozen onglets-projet-garde` : « Test Files 24 passed (24) ; Tests 387 passed | 1 skipped (388) » ;
    `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `bao4-note-visa`, `bao4-temps`, `bao4-visa-equipe` :
    « 8 passed (31.7s) ». **Limites** : « rouges d'abord » sans objet pour les essais (aucun changement de code) : la preuve est la mutation
    tuée ; suite complète non jouée. Demandes : aucune.
- 2026-11-27 (D-274) — passages CH-239 (`people/service.ts`, `merge` seulement) et CH-240 (`people-messages.ts`, `mergeConfirmText` seulement ; guide, une puce de la section « Personnes ») ; fichiers
  de RES-PERS2 (clos) ; accordés par la coordination.
- 2026-11-27 — **Demande D4 livrée sur la branche (temps passés d'une personne fusionnée ; UC-18)**, partie de `791f7ec09` (tête de
  `claude/orch-sauvegarde`). Machine vérifiée avant de commencer : `node_modules` présent (320 entrées), binaire d'Electron prêt (dit par
  `run-e2e.mjs`), `build/one` et `build/access` présents, `/usr/bin/bwrap` présent.
  - **Fait, point par point (section « Attendu »)** :
    1. *L'appel* : `merge` appelle `personMerged(plan.removePersonId, keepId)` après le retrait de la personne absorbée et l'alias, dans la
       même transaction, par `this.s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => NO_TIMESHEETS_PEOPLE)` ; le port n'est
       cherché que là ; le nombre rendu n'est ni rendu ni écrit ; une erreur du port annule toute la fusion (essai 5).
       `NO_TIMESHEETS_PEOPLE` ajouté à `src/core/timesheets/index.ts`.
    2. *Ce qui suit* : règles livrées du port, dans les projets modifiables seulement ; personne gardée créée, nom hors liste absorbé,
       personne déjà retirée (essai 2) ; élément à la corbeille d'un projet actif (essai 3).
    3. *Projet clôturé, archivé ou à la corbeille* : filtre dans `personMerged` et `mergeVisas` (`mergeableProjects` : une lecture de
       `projects` par `projectWriteRefusal`, sans erreur ; la phrase n'est pas recopiée) ; aucune ligne écrite, aucun visa touché, aucun
       rattrapage à la réouverture (essai 3). **Projet donné : non traité**, demande D4-D1.
    4. *Sa propre personne, en équipe* : critère `accounts !== null && (kept?.accountId ?? linked) === this.s.actor.id` ; cas (a) à (f),
       un essai par cas.
    5. *Cas rares* : autre unité le même jour (essai 4) ; même unité additionnée, `updated_at` et `updated_by` non réécrits (essai 1).
    6. *Rejeu* : rien n'est envoyé ; ligne locale `people.merge` inchangée (ses deux noms) ; aucun inventaire touché (essai à deux postes).
    7. *Historique* : aucun événement (essais 6, 7, 10).
    8. *Défaire* : les temps restent (essai 9) ; dit dans la fenêtre et au guide.
    9. *Droits* : aucun rôle, droit ni ligne du catalogue changé ; réponse et historique identiques avec ou sans temps (essai 7).
    10. *Fenêtre* : phrase fixe de la fiche, mot pour mot, en fin de `mergeConfirmText`, seulement quand `absorbListed`.
    11. *Guide* : une puce en fin de la liste « Après une fusion confirmée » (section « Personnes ») ; dans « Temps passés », la limite
        « restent comptés sous personne retirée » remplacée par la règle, ses exceptions et les limites du point 12.
    12. *Limites écrites* (guide) : R1-2 (fusion vers une personne non liée puis `people.setAccount`), projet donné, autre unité, personne
        liée à deux comptes, BAO-5 qui suit la fusion autrement.
  - **Proposition (cas non écrit, choix le plus prudent)** : `personMerged` lève une erreur si l'un des deux identifiants est absent ou
    vide (le port désigne deux personnes de la liste). Sans cela, la mutation M4 (appel avec `removePersonId` nul) ne se voyait dans aucun
    résultat : `WHERE person_id = NULL` ne déplace rien. Un projet introuvable dans `projects` est traité comme non modifiable.
  - **Fichiers** : `src/core/timesheets/index.ts` (repli, commentaire du port) ; `src/backend/modules/timesheets/service.ts`
    (`personMerged`, `mergeableProjects` nouveau, `mergeVisas`, import de `projectWriteRefusal`) ; passage CH-239
    `src/backend/modules/people/service.ts` (import, `merge`, une phrase d'en-tête) ; passage CH-240
    `src/renderer/features/people/people-messages.ts` (`mergeConfirmText` et sa phrase `mergeTimesText`) et
    `docs/guide/06-risques-budget.md` (sections « Personnes » et « Temps passés » seulement) ; essais nouveaux
    `tests/integration/bao4-fusion.test.ts` (16 essais), `tests/unit-web/bao4-fusion-texte.test.ts` (3), `tests/e2e/bao4-fusion.spec.ts` (1) ;
    un essai ajouté à `tests/integration/bao4-deux-postes.test.ts` ; cette fiche.
  - **Rouges d'abord** (sortie gardée) : `npx vitest run tests/integration/bao4-fusion.test.ts` avant le code : « Tests 15 failed | 1 passed
    (16) » (le cas 8 (b), « rien ne suit », était déjà vrai). Trois de ces rouges étaient des défauts de montage de l'essai, corrigés avant
    le code : révision lue dans `projects.get` (essai 3) ; `history.list` de l'espace refusé à un Responsable d'un seul projet (essai 7 : seul
    l'historique d'Alpha est demandé, et tous les événements sont comparés en base) ; `personAliases` de la semaine, qui change
    légitimement (essai 8 a). `tests/unit-web/bao4-fusion-texte.test.ts` avant la phrase : « 1 failed | 2 passed (3) ». L'essai à deux
    postes a été écrit après le code : sa preuve est la mutation M1.
  - **Verts** : `bao4-fusion.test.ts` « Tests 16 passed (16) » ; `bao4-fusion-texte.test.ts` « 3 passed (3) » ;
    `bao4-deux-postes.test.ts` « 3 passed (3) ».
  - **Mutations (12 sur 12 tuées ; fichier muté puis rétabli d'une copie)** : M1 appel retiré → essai 1 (et 13 autres) ; M2 arguments
    inversés → essai 1 ; M3 erreur avalée → essai 5 ; M4 appel avec `removePersonId` nul → essai 2 ; M5 exception retirée → 8 (a) et
    8 (b) ; M6 `keptAccountId` → 8 (c) ; M7 exception hors équipe → 8 (f) ; M8 filtre des temps retiré → essai 3 ; M9 filtre des visas
    retiré → essai 3 ; M10 nombre ajouté à la réponse → essai 7 ; M11 phrase toujours affichée → « écriture absorbée hors liste », phrase
    jamais affichée → « personne absorbée inscrite ».
  - **Commandes et résultats réels** (2026-11-27) : `npx vitest run bao4- res-pers bao5- sav-anon ia-anon-etape1
    recovery-fields-inventory tests/unit/access.test.ts migrations-frozen onglets-projet-garde` : « Test Files 63 passed (63) ; Tests 828
    passed | 1 expected fail | 1 skipped (830) » (l'échec attendu et l'essai passé sont d'avant, non modifiés) ; `npm run typecheck` : code
    0 ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `node scripts/build.mjs` : code 0 ;
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao4-fusion.spec.ts` : « 1 passed (16.2s) ».
  - **Limites** : suite complète non jouée ; aucun essai sous Windows ; e2e en espace individuel seulement (les cas d'équipe sont en
    intégration) ; projet donné non traité (D4-D1) ; l'essai 7 ne lit pas l'historique de l'espace sous le compte du Responsable d'un seul
    projet (ses droits le refusent : le demander aurait inscrit un refus) ; les essais 3, 5, 6 et 10 posent les visas directement en base
    (qui vise n'est pas l'objet de D4) ; le cas 8 (c) et le cas 8 (f) posent le lien au compte en base (état d'un compte renommé ou d'un
    ancien lien, sans geste d'écran qui le produise aujourd'hui).
  - **Demandes** : D4-D1. **Questions au propriétaire** : aucune.
- 2026-11-27 — **D4 poussée** (`7af9be0a6`). Le premier `git push` a été refusé (« tip of your current branch is behind ») et
  `git merge FETCH_HEAD` a répondu « refusing to merge unrelated histories » : la copie de travail était **superficielle** (127 commits).
  `git fetch --unshallow origin claude/orch-sauvegarde claude/bao-4-temps-passes` a complété l'historique : l'ancienne tête distante
  (`d3c555810`) est un ancêtre de la branche, le push est alors passé en avance rapide (`d3c555810..7af9be0a6`). Aucune fusion, aucun
  historique réécrit.
- 2026-11-27 — **Étape 3, partie 1 (serveur) : `TimesheetWeekRow.inCharge`** (UC-18 ; UC-15 non touché).
  - **Fait** : champ facultatif `inCharge?: true` dans le contrat (texte de la fiche, mot pour mot ; voir E3-D1 : il n'était pas écrit) ;
    `week` le remplit par `inCharge(def, workload, item, person, dir)` pour la **personne affichée**. Aucune méthode nouvelle, aucun
    droit, aucun inventaire touché.
  - **Fichiers** : `src/core/contracts/api/timesheets.ts`, `src/backend/modules/timesheets/service.ts` (`week` seulement),
    `tests/integration/bao4-semaine-tous.test.ts` (nouveau, 6 essais), `tests/integration/bao4-temps.test.ts` (une attente, ci-dessous).
  - **Rouge d'abord** (sortie gardée) : `npx vitest run tests/integration/bao4-semaine-tous.test.ts` avant le code : « Tests 2 failed |
    4 passed (6) » — l'essai `inCharge` (« expected [ 'Migration', undefined ] … to deeply equal [ 'Migration', true ] ») et un défaut de
    l'essai lui-même (Léo lit les actions de tout l'espace, Beta compris : attente corrigée). Les trois essais de non-fuite et l'essai du
    Journal étaient verts dès l'écriture : ils éprouvent des règles **déjà livrées** (lecture par projet et par élément, refus unique),
    que l'étape 3 ne change pas ; ils fixent la suite d'appels du panneau. Une première sortie rouge (« Cette méthode contient des
    erreurs ») venait de la variante de méthode de l'essai (décisions avec charge : il lui manquait une date de fin).
  - **Vert** : « Tests 6 passed (6) ». **Essai `bao4-*` mis à jour (R3-4)**, un seul : `tests/integration/bao4-temps.test.ts`, « saisie,
    correction, retrait » — la ligne comparée en entier gagne `inCharge: true` (Claire est la responsable de « Migration »).
    `npx vitest run bao4-` : « Test Files 25 passed (25) ; Tests 233 passed (233) ».
  - **Prouvé (non vérifié au moment A)** : un `NOT_FOUND` levé par `timesheets.week` pour un projet non lu n'inscrit aucun
    `access_denial` (essai « projet non lu », compte des refus égal avant et après), et son message est celui d'un identifiant inexistant.
  - **Mutation M9 tuée** (`inCharge` posé pour la personne du compte) : « Tests 1 failed | 5 passed (6) », essai « `inCharge` : vrai pour
    l'élément dont la personne affichée est la ressource » ; fichier rétabli d'une copie.
  - **Mesure à 20 projets actifs** (10 éléments chacun, espace individuel, serveur seul, sans écran) : `projects.list` + 20
    `timesheets.week` + 1 `workcal.get` : 33 ms, puis 26 ms à la seconde passe. Aucune gêne : pas de demande.
  - **Commandes** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « conformes ».
  - **Limite** : la variante de méthode de l'essai (décisions qui portent une charge) n'existe que dans l'essai ; la méthode d'exemple
    n'a qu'un type à charge. **Demande** : E3-D1.
- 2026-11-27 — **Étape 3, partie 2 (écran) : panneau « Mes temps de la semaine, tous projets » dans « Mon travail »** (UC-18 ; UC-15 en
  non-régression seulement ; aucun UC clos).
  - **Fait, point par point (section « Attendu »)** :
    1. *Lecture* : semaine du jour local ; `projects.list({ status: ['active'] })`, copies rendues retirées, puis un `timesheets.week`
       par projet ; projet sans charge configurée : compté (« N projets ne suivent pas les temps »).
    2. *Seulement ce que le compte lit* : `NOT_FOUND` omis sans nom ni compte ; autre erreur comptée sans détail ; totaux sur les seules
       cases rendues ; phrase fixe R3-6 sous le titre.
    3. *Grille* : un groupe de lignes par projet ; totaux par ligne, par projet et par jour, **par unité** (« 7 h · 0,5 j ») ; dépliées
       par défaut : en charge (`inCharge`) ou déjà un temps ; « Autres éléments (N) » et « Terminés et annulés (N) » repliés.
    4. *Saisie* : `projectWritable` et droit acquis sans condition (`readProjectRights(['timesheets.set'])`, puis `entryAccess`) ; jours
       visés désactivés, motif d'un refus rendu ; **aucun geste de visa** ; jour non travaillé signalé par **un seul** `workcal.get`
       (`loadCalendarsByProject`).
    5. *Enregistrer* : un `timesheets.set` par projet, cases changées seulement, `expectedPersonId`, sous le compte lu ; compte rendu
       par projet ; brouillon gardé pour les seuls projets en échec, en mémoire de l'écran seulement ; note existante signalée (✎ et
       texte), retrait d'une note dit avant l'envoi ; aucune note saisie ici.
    6. *Aucun refus inscrit* : lectures toujours permises seulement (essai du faux noyau : liste fermée des méthodes appelées ; essai
       d'intégration de la partie 1).
    7. *Aucun rôle ni droit changé*, aucune méthode nouvelle, aucun inventaire touché.
    8. *Compte sans personne rattachée* : une phrase, aucune grille, rien de créé.
    9. *Clavier* (flèches d'un projet à l'autre, `nextEnabledRow`), en-têtes de lignes et de colonnes, groupe nommé par le projet,
       français, jetons de `styles.css` seulement.
  - **Choix de la session (propositions prudentes, non écrites dans la fiche)** : (a) les projets sont rangés **par nom** dans la
    grille — l'ordre de `projects.list` suit la dernière modification et changerait à chaque saisie (vu au premier e2e : « 0 j · 0 h »
    au lieu de « 0 h · 0 j ») ; (b) une ligne qui porte un temps de la semaine est toujours dépliée, même terminée ou annulée (les
    totaux la comptent) ; (c) un projet **non lu pour une erreur** fait rendre le panneau (la phrase « N projets n'ont pas pu être lus
    (erreur) » doit pouvoir être dite) ; (d) une fois déplié ou la semaine changée, le panneau reste rendu même si la semaine montrée
    n'a « rien à dire » (sinon les flèches de semaine disparaîtraient avec lui) ; (e) le panneau ne rend rien pendant son premier
    chargement, ni sur une erreur de chargement tant que la personne ne l'a pas touché ; (f) ordre 50 parmi les panneaux de l'espace
    (avant celui des extensions, 100).
  - **Fichiers** : nouveaux `src/renderer/features/timesheets/week-all.ts` (modèle, chargement, enregistrement), `WeekAllProjects.tsx`
    (garde de route), `WeekAllLoader.tsx` (chargement, gestes), `WeekAllView.tsx` (vue sans appel) ; `index.tsx` (`modulePanels`) ;
    `timesheets.css` (5 règles, jetons seulement) ; `model.ts` reçoit `calendarOf`, `DAY_SHORT` et `NO_PERSON_TEAM`, **déplacés** de
    `TimesheetTab.tsx` sans changement (partagés par l'onglet et le panneau, CH-12) ; essais nouveaux
    `tests/unit-web/bao4-semaine-tous-modele.test.ts` (18), `tests/unit-web/bao4-semaine-tous-rendu.test.ts` (14),
    `tests/e2e/bao4-semaine-tous.spec.ts` (2). **Aucun fichier** de `my-work/**`, ni `features/types.ts`, ni `features/registry.ts`, ni
    `module-panels.tsx`, ni `ProjectsPage.tsx`.
  - **Rouges d'abord** (sortie gardée) : `npx vitest run tests/unit-web/bao4-semaine-tous` avant le code : « Test Files 2 failed (2) »
    (modules absents : `week-all`, `WeekAllProjects`). Après le code : 30 verts du premier coup, donc **la preuve de ces essais est la
    mutation** ; deux attentes d'ordre corrigées après le tri par nom ; un essai ajouté ensuite (jour non travaillé), prouvé par mutation.
  - **Mutations (toutes tuées ; fichier muté puis rétabli d'une copie)** : M1 totaux toutes unités confondues → « un projet en h et
    deux en j » ; M2 saisie offerte sans le droit acquis (`permission: 'yes'`) → « équipe : … `partial` = non » ; M3 `timesheets.setFor`,
    puis un `personId` ajouté → « jamais `setFor`, jamais de personne » ; M4 `NOT_FOUND` compté → « omis sans nom ni compte » ; M5 jour
    verrouillé envoyé → « un jour verrouillé par un visa n'est jamais envoyé », et case non désactivée → « jour visé : cases
    désactivées » ; M6 copie rendue gardée → « copie rendue : retirée avant toute lecture » ; M7 rendu sur toute route → « sur
    Projets… rien de rendu » ; M8 brouillons tous vidés après un échec, puis arrêt au premier échec → « échec d'un projet » ; M9 :
    partie 1 ; M10 `useQuery` avant la garde, puis un `call` avant la garde → « sur Projets… aucun chargement, aucun appel » et « sans
    `NavigationContext` » ; M11 un `workcal.get` par projet → « un seul `workcal.get` » ; en plus, signalement du jour non travaillé
    retiré → « jour non travaillé ». **Précision sur M2** : `readProjectRights` écarte déjà `partial` (fichier d'une autre zone) ; la
    mutation possible dans la zone est « offrir la saisie sans le droit », éprouvée avec un aperçu des droits qui rend `partial`.
  - **Précision sur M10** : sans environnement d'écran dans les essais (`react-dom/server` seulement), « aucun appel hors de la route »
    est prouvé ainsi : le composant intérieur (seul à charger) est remplacé par un témoin jamais monté hors de « Mon travail », et
    `useQuery`, `call`, `callFor` sont des témoins jamais appelés par le composant extérieur. Les effets React du composant extérieur
    ne tournent pas en rendu statique : il n'en a aucun (lecture du code), et l'e2e voit le panneau absent de « Projets ».
  - **e2e** (`node scripts/build.mjs` : code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao4-semaine-tous.spec.ts`) : « 2 passed (7.2s) » — saisie en « h » et en « j », totaux par unité, clavier, mêmes cases
    dans l'onglet « Temps » de chaque projet, jour visé verrouillé, panneau absent de « Projets » et d'un projet, échec du seul projet
    clôturé entre la lecture et l'envoi ; en équipe, un compte ne voit ni le nom, ni les éléments, ni les temps d'un projet qu'il ne lit
    pas. « Clôturé entre la lecture et l'envoi » : la clôture et le clic sur « Enregistrer la semaine » sont faits dans le même geste
    de l'essai, avant que l'écran ait relu.
  - **Commandes** : `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « conformes » ; `npx vitest run
    tests/unit-web/bao4-semaine-tous` : « Tests 32 passed (32) ».
- 2026-11-27 — **Étape 3, partie 3 : guide, non-régression, clôture de la session** (aucun UC clos ; rien n'est annoncé « intégré » :
  l'intégration sur le produit assemblé revient à l'orchestrateur).
  - **Guide** : sous-section « Dans Mon travail : la semaine de tous vos projets » dans « Temps passés » du chapitre 6 (ce que le bloc
    montre, ce qu'il ne fait pas, ses limites : après les encarts, ni déplacé ni masqué par « Personnaliser », replié à chaque
    ouverture, brouillon non gardé, notes et visa hors du bloc, temps propres au poste) ; dans les limites de la section, « il n'y a
    pas de feuille de temps commune à tous les projets » remplacé par le renvoi à ce bloc. Aucune autre section touchée.
  - **Non-régression, commandes et résultats réels** : `npx vitest run tests/unit-web bao4- res-pers module-panel mon-travail my-work
    bao8-mots-outil cal-mots-depart recovery-fields-inventory tests/unit/access.test.ts migrations-frozen onglets-projet-garde
    f3b-garde-inventaire` : « Test Files 440 passed (440) ; Tests 4764 passed | 1 skipped (4765) » (l'essai passé est d'avant) ;
    `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « conformes » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`
    sur `bao4-fusion`, `bao4-note-visa`, `bao4-semaine-tous`, `bao4-temps`, `bao4-visa-equipe`, `mt-semaine-encart`, `pil-mon-travail`,
    `res-pers-personnes`, `sav4-bandeau`, `ux-mon-travail-liste` : « 24 passed (2.2m) » (construction faite avant l'ajout au guide :
    seul le texte de l'Aide diffère).
  - **Suite vitest complète : non terminée.** Lancée une fois (`npx vitest run`), elle a été arrêtée par la limite de 30 minutes de
    la machine sans avoir rendu son bilan ; aucun résultat n'en est tiré. La non-régression ci-dessus la remplace en partie seulement.
  - **Limites de l'étape 3** : (1) le panneau est après les encarts, ni déplacé ni masqué par « Personnaliser », état replié non
    mémorisé (choix de la fiche) ; (2) brouillon non enregistré perdu en changeant de semaine, d'écran, de compte, ou en fermant
    l'application ; après l'échec d'un projet **clôturé**, ce projet sort de la feuille à la relecture : sa saisie n'a plus de case où
    s'afficher (le message du serveur reste dit) ; (3) pas d'atomicité entre projets ; (4) notes non saisies ici ; (5) thème sombre non
    photographié pour le panneau (jetons de `styles.css` seulement, lu dans le code) ; lecteur d'écran non essayé avec un outil
    d'assistance (en-têtes et libellés vérifiés dans le rendu) ; (6) mesure à 20 projets faite côté serveur seulement (26 à 33 ms), pas
    à l'écran ; (7) le panneau relit toute la semaine après chaque écriture validée de l'espace pendant que « Mon travail » est
    affiché (règle par défaut de `useQuery`) ; (8) en espace individuel sans personne au nom du profil : une phrase, la saisie se fait
    dans l'onglet « Temps » ; (9) sujets renvoyés à « équipe et droits », inchangés : rattachement d'une personne à un compte (question
    6, D10), rôles « Valideur » déjà copiés (question 10), qui vise (question 18), responsable à deux comptes ; (10) aucun essai sous
    Windows ; (11) « aucun effet hors de la route » : voir la précision sur M10 de la partie 2.
  - **Demandes** : D4-D1 (projet donné à une fusion), E3-D1 (ligne § 8 du contrat ; l'ajout `inCharge` n'était pas écrit), E3-D2
    (renvoi au chapitre 1 du guide), E3-D3 (registre et annonces). **Questions au propriétaire** : aucune nouvelle.
  - **Décisions encore ouvertes** : aucune de la session ; les propositions prudentes de la session (D4 : identifiants exigés par le
    port, projet introuvable traité comme non modifiable ; étape 3 : choix (a) à (f) de la partie 2) attendent la relecture du moment C.
- 2026-11-27 — **Source S1 du réalisé valorisé (troisième partie, D-274) livrée sur la branche** (UC-15, UC-18 ; **aucun UC clos** :
  la source rend `null` dans le produit assemblé tant que BAO-5 n'inscrit pas de lecteur des taux, demande S1-D1). Session à part,
  partie de `e12bba3c2` (tête de `claude/orch-sauvegarde`, « D4 + étape 3 » comprise).
  - **Machine** (vérifié) : `node_modules`, `node_modules/electron/dist/electron`, `build/one`, `build/access` présents ; Bubblewrap
    `/usr/bin/bwrap` ; Node v22.23.5.
  - **Lignes recalées sur `e12bba3c2`** : `export * from './valued'` est l. **15** de `src/core/timesheets/index.ts` (la section disait
    l. 13) ; « après l. 68 » de `timesheets/index.ts` : l. 68 est la fermeture de `onSessionOpen`, l'entrée est posée après la
    dernière inscription (l. 65-67), avant elle ; `valueActuals` reste l. 101. Après la session : voir S1-D3.
  - **Fait, point par point** :
    1. `src/core/timesheets/valued.ts` : texte de la section ajouté à la fin, **mot pour mot** (`TIMESHEETS_VALUED_SERVICE`,
       `ValuedItemActual`, `ValuedByItem`, `TimesheetsValuedSource`, `NO_VALUED_SOURCE`), l. 161-191. Rien d'autre dans le fichier.
    2. `src/backend/modules/timesheets/index.ts` : une inscription dans `onSessionOpen` (l. 70-73), texte de la section, et ses deux
       imports. Aucune méthode d'API, aucun gestionnaire, rien au catalogue (vérifié : `grep -rn valuedForEarnedValue src` ne trouve
       que l'inscription et la méthode).
    3. `src/backend/modules/timesheets/service.ts` : méthode nouvelle `valuedForEarnedValue` (l. 303-355). Elle appelle `valueActuals`
       au pas du jour (`period: 'day'`, `until`), une fois par élément pour `byItem`, une fois sur l'ensemble des temps comptés pour
       `unratedQuantity` et `otherUnitEntries` : taux choisi par `chooseRate`, unité de la méthode, devise du budget (`rateContextOf`
       de BAO-5) et arrondi sont ceux de l'aide, rien n'est recopié (CH-12). Aucun contrôle de droit ; jamais d'erreur (`null`).
  - **Propositions de la session (cas non écrits, choix le plus prudent ; à confirmer au moment C)** :
    (a) **taux** : aucune lecture des taux n'existe chez BAO-4 et aucune clé ne les rend (constat de S1-D1). La session ne lit pas
    `resources_rates` (table de BAO-5) et ne recopie pas sa résolution des personnes (`resources_known_people`, `personIdResolver`) :
    une copie divergerait (deux taux depuis une fusion). Elle lit les taux par une clé **proposée** `resources.rates`
    (`stored(): StoredRate[] | null`, constante privée `VALUED_RATES_SERVICE`, `service.ts` l. 168-179), inerte tant que BAO-5 ne
    l'inscrit pas : sans elle, la source rend `null`, jamais des montants à 0 ni « tout sans taux ». Les essais l'inscrivent avec
    les taux que BAO-5 rend lui-même (`resources.project`, `rates`), jamais des taux écrits à côté ;
    (b) **personne** : `resolvePerson` rend la personne si elle est dans la liste, sinon `null` (aucun taux) ; la fusion déplace déjà
    les temps (port D4), une personne retirée n'a jamais de taux, même si un lecteur en rendait un ;
    (c) **élément à la corbeille** : écarté (comme `items.list` du consommateur), en plus de `reads` ; projet inconnu ou à la
    corbeille, charge non configurée, `reads` qui lève : `null` ;
    (d) **jour rendu** : seulement s'il porte un temps qui a un taux appliqué (quantité comptée > quantité sans taux) ; un élément
    sans aucun tel temps est absent ; l'ordre des éléments est celui de leur identifiant, les jours sont croissants ;
    (e) **`until`** vaut aussi pour `unratedQuantity` et `otherUnitEntries` (même filtre que `valueActuals`).
  - **Essais** : `tests/integration/bao4-realise-valorise.test.ts` (neuf, 10 essais) : deux éléments et deux personnes à taux
    différents (montants par élément et par jour écrits à la main : 1 100, 200, 900) ; temps sans taux exclu et compté (3,5) ; `until`
    inclus ; `reads` faux (et `reads` qui lève : `null`) ; élément à la corbeille ; personne fusionnée (2 j sans taux, puis 600 au taux
    de la personne gardée) ; égalité de la somme des `byItem` avec `valueActuals(...).total.cost` sur les mêmes temps relus en base
    (avec un temps sans taux et un temps d'une autre unité ; `unratedQuantity` et `otherUnitEntries` égaux aussi) ; sans module
    (`NO_VALUED_SOURCE`, application sans `timesheets`) ; projet inconnu ; aucun lecteur des taux (`null`).
  - **Commandes et résultats (réels)** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4`, au début et à la fin : code 0, « Verdict : aucun
      chevauchement trouvé » (seule note à examiner : `UC_PARTAGE` UC-18, déjà connue).
    - Rouge d'abord : `npx vitest run tests/integration/bao4-realise-valorise.test.ts` avant le code : code 1, « Tests 9 failed (9) »,
      chaque fois « TypeError: Cannot read properties of undefined (reading 'forProject') » (`NO_VALUED_SOURCE` absent). L'essai de
      l'élément à la corbeille a été ajouté après le premier vert : son premier passage a échoué par une faute de l'essai
      (`items.get` rend l'élément lui-même), corrigée ; sa mutation M6 ci-dessous le montre rouge sans le filtre.
    - Vert : le même fichier, code 0, « Tests 10 passed (10) ».
    - Mutations (`service.ts` muté puis rétabli depuis une copie, `cmp` vérifié ; un seul vitest à la fois), toutes tuées :
      M1 temps sans taux compté (filtre des jours retiré) : 2 échecs ; M2 `until` exclu (`e.day < until`) : 2 échecs ; M3 `reads`
      ignoré : 1 échec ; M4 quantité rendue pour montant : 6 échecs ; M5 `unratedQuantity` à 0 : 4 échecs ; M6 élément à la corbeille
      compté : 1 échec.
    - `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
    - `npx vitest run tests/unit/bao4- tests/integration/bao4- tests/unit-web/bao4-` : code 0, « Test Files 28 passed (28) »,
      « Tests 275 passed (275) ».
  - **Limites** : (1) **dans le produit, la source rend toujours `null`** : aucun module n'inscrit le lecteur des taux (S1-D1) ; les
    montants ne sont vérifiés qu'avec un lecteur d'essai alimenté par la lecture réelle de BAO-5 ; BAO-24 2a reste donc bloquée en
    substance ; (2) arrondi au centime par jour et par élément (celui de `valueActuals`) : sur un jeu dont les coûts ne tombent pas au
    centime, la somme des jours peut s'écarter du total arrondi de quelques centimes (l'essai d'égalité est fait sur des montants
    exacts) ; (3) un élément très chargé coûte un appel de `valueActuals` par élément (lecture en mémoire, aucun index ajouté) ; (4) essais
    de bout en bout (`tests/e2e/bao4-*`) non joués : aucun écran ni méthode touchés ; (5) aucun essai sous Windows ; (6) suite complète
    non jouée (seulement les essais `bao4-*`, la vérification de types et des frontières).
  - **Fichiers** : `src/core/timesheets/valued.ts`, `src/backend/modules/timesheets/index.ts`,
    `src/backend/modules/timesheets/service.ts`, `tests/integration/bao4-realise-valorise.test.ts` (neuf), cette fiche (demandes S1-D1 à
    S1-D3 et cette entrée). Ni contrat d'API, ni `access/**`, ni `finance/**`, ni BAO-24, ni `docs/DECISIONS.md`, `docs/STATUS.md`,
    registre, `docs/CONTRACTS.md`, `.github/`. Aucune dépendance nouvelle.
  - **Demandes** : S1-D1 (lecteur des taux, à BAO-5 ; bloquante), S1-D2 (ligne du registre), S1-D3 (numéros de ligne pour BAO-24).
    **Questions au propriétaire** : aucune. **Décisions encore ouvertes** : propositions (a) à (e) ci-dessus, et la forme de la clé
    des taux (S1-D1), à trancher par la coordination avec BAO-5.
- 2026-11-27 — **S1-D1 (session BAO-5, branche `claude/bao-5-lecteur-taux`)** : le lecteur des taux est inscrit par `resources`
  (`RESOURCE_RATES_SERVICE`, `src/core/resources`) ; `service.ts` de BAO-4 le lit par le passage CH-271 (l. 46, 168-179 retirées,
  l. 309-311) ; `bao4-realise-valorise.test.ts` joue le vrai lecteur (faux lecteur et `RATES_KEY` retirés, essai « sans module
  `resources` », 4 ajouts). Aucune règle des temps changée : temps d'une personne absorbée resté dans un projet clos : sans taux.
  Détail : fiche BAO-5, journal du 2026-11-27. *(Session BAO-5.)*

## Demande BAO-4-D4 : temps passés d'une personne fusionnée (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7 : relance = lancement). Arbre lu : `b379be875` (tête de D-273), en
lecture seule ; rien n'est construit ici. Objet : la demande **D4** de cette fiche (section « Demandes au coordinateur », l. 734-737)
et le piège du moment A (l. 249-250) : quand deux personnes de la liste sont fusionnées, les temps passés de la personne absorbée
doivent **suivre la personne gardée** au lieu de rester comptés sous « personne retirée de la liste ». *(Orchestrateur, moment A, D-274.)*

**Une seule session BAO-4** (décision de la coordination, D-274, après la relecture indépendante de niveau 3 « prêtes avec
corrections » : même branche et mêmes fichiers que l'étape 3) : branche `claude/bao-4-temps-passes`, niveau 3. Elle livre **D4
d'abord**, commits poussés, puis l'étape 3 (section suivante) ; elle ne commence pas l'étape 3 avant que D4 soit poussée. *(Orchestrateur, moment A, D-274.)*

### Constats vérifiés (lecture du code à `b379be875`)

- **Le port existe et personne ne l'appelle.** Sa clé et son type sont dans le noyau : `TIMESHEETS_PEOPLE_SERVICE =
  'timesheets.people'` et `TimesheetsPeoplePort.personMerged(absorbedId, keepId): number` (`src/core/timesheets/index.ts`
  l. 31-40). Le module l'inscrit à l'ouverture de l'espace (`src/backend/modules/timesheets/index.ts` l. 59-63, `onSessionOpen`).
  Aucun appel dans `src/backend/modules/people/**` ; seuls des essais l'appellent directement (`tests/integration/bao4-temps.test.ts`
  l. 258-269, `bao4-note.test.ts` l. 119-129, `bao4-visa.test.ts` l. 681-707). *(Orchestrateur, moment A, D-274.)*
- **Ce que fait le port** (`src/backend/modules/timesheets/service.ts` l. 642-671) : il rattache à `keepId` les temps de
  `absorbedId`. Deux temps du même élément et du même jour sont additionnés s'ils sont de la même unité (notes jointes par « ; »,
  `joinNotes`). S'ils sont d'unités différentes, celui de la personne absorbée **reste à son identifiant** (l. 667, `continue`). Il
  appelle d'abord `mergeVisas` (l. 910-923), **dans tous les projets** : visas suivis, visa levé si sa période reçoit des temps de
  l'autre personne, visa absorbé retiré s'il chevauche un visa gardé. Il n'inscrit **aucun événement**, ne contrôle **aucun droit**
  et **ne regarde pas l'état du projet** : aujourd'hui, appelé, il réécrirait les temps et les visas d'un projet clôturé ou archivé.
  `updated_at` et `updated_by` des temps déplacés ne changent pas. `timesheets_remaining` n'a pas de colonne de personne. Il
  travaille dans la transaction de l'appelant. *(Orchestrateur, moment A, D-274.)*
- **Règle existante sur les projets non modifiables** : `assertWritable` (`src/backend/modules/core/projects.ts` l. 194-198)
  refuse toute écriture quand `projectWriteRefusal` n'est pas nul (`src/core/domain/project-trash.ts` l. 15-18 : projet à la
  corbeille, ou statut autre que `active`, c'est-à-dire `closed` ou `archived` ; phrase « Ce projet est clôturé ou archivé : il est
  consultable mais plus modifiable. », l. 8). Les écritures du module des temps y passent (`set`, `setRemaining`, `erasePerson`
  l. 622, visas). *(Orchestrateur, moment A, D-274.)*
- **La fusion** (`src/backend/modules/people/service.ts` l. 195-224, `merge`) se fait dans une seule transaction (`this.s.tx`,
  l. 196), avec les règles pures de `planMerge` (`src/core/people/index.ts` l. 257-290). Dans l'ordre :
  - `keptAccountId` (l. 202) vaut `kept?.accountId ?? keptAccount?.id` ; `keptAccount` est le compte actif **du même nom**, même
    s'il est déjà lié à une autre personne ;
  - la personne gardée est créée si son nom était hors liste (l. 214-219) ; elle n'est liée à ce compte que si aucune autre personne
    ne l'est déjà (`linked`, l. 217) ;
  - la **personne absorbée** est retirée de la liste (l. 220, `plan.removePersonId`) ;
  - un alias signé est posé (l. 221, `addAlias` l. 48-51 : qui confirme, et quand).

  La personne absorbée n'a **ni compte lié ni alias** (`planMerge` l. 273-281). `plan.removePersonId` est nul quand l'écriture
  absorbée n'était pas une personne inscrite. La fonction rend `PeopleState` (l. 222), sans rien sur les temps. *(Orchestrateur, moment A, D-274.)*
- **Défaire une fusion** (`unmerge`, l. 226-239) : l'écriture redevient un nom à part **hors liste** ; la personne absorbée n'est
  pas réinscrite. C'est dit dans la fenêtre (`src/renderer/features/people/people-messages.ts` l. 45-46) et au guide
  (`docs/guide/06-risques-budget.md` l. 499-500). Les temps ne peuvent donc revenir à personne. *(Orchestrateur, moment A, D-274.)*
- **Droits** : `people.merge` et `people.unmerge` sont des écritures ordinaires du groupe `access`, de portée quelconque
  (`src/core/access/catalog.ts` l. 1270-1271, `anyScope: true`). Un Responsable d'**un seul** projet tient donc la liste de tout
  l'espace : c'est la réponse n° 34 du propriétaire, « Aussi les chefs de projet » (D-255), appliquée par RES-PERS2 et dite au guide
  (l. 467). Une fusion faite par lui touchera des temps de projets qu'il ne lit pas. *(Orchestrateur, moment A, D-274.)*
- **« Ses propres temps »** sont ceux de la personne liée au compte (`selfOf`, `timesheets/service.ts` l. 177-182 ; en équipe, par
  `accountId` seulement). Une personne retirée n'est rendue que sans nom. Le nombre de ses saisies n'est rendu qu'à qui tient
  `timesheets.setFor` et lit tout le projet (l. 428-435, `removedPeople`). *(Orchestrateur, moment A, D-274.)*
- **Lien personne-compte** : `people.setAccount` lie ou délie, sans trace (l. 130-177). La demande D10 (l. 754-760) et la question
  6 sont renvoyées au sujet « équipe et droits ». *(Orchestrateur, moment A, D-274.)*
- **Réplication** : `people.*` et `timesheets.*` sont des méthodes non captées, et leurs tables sont propres au poste
  (`src/backend/modules/people/index.ts` l. 45 ; `src/backend/modules/timesheets/index.ts` l. 69 ; `station(...)` dans
  `src/backend/modules/sync/recovery-fields.ts` l. 204-212 et 567-575). Aucune opération n'est envoyée ni rejouée. Sur un poste
  relié, `sync/service.ts` garde une ligne locale de `sync_ops` (l. 1234-1242) : sans paramètres pour `timesheets.*` (R-b2, l. 1236),
  **avec** ses deux noms pour `people.merge` (`keep`, `absorb` ; constat D12 déjà connu). *(Orchestrateur, moment A, D-274.)*
- **Historique** : la liste des personnes n'inscrit aucun événement (en-tête de `people/service.ts` l. 2-5). Les anciens événements
  `timesheets.entries_set` gardent `entityId = projet:personne` et un résumé qui peut citer le nom de la personne saisie
  (`timesheets/service.ts` l. 550-555). *(Orchestrateur, moment A, D-274.)*
- **Export anonymisé** : les temps désignent la personne par `person_id` ; `updated_by` est remplacé (D1, journal du 2026-11-19) ;
  les alias et le nom de qui a confirmé sont déjà remplacés (guide l. 508). Le déplacement ne crée aucune colonne. *(Orchestrateur, moment A, D-274.)*
- **BAO-5 suit la fusion autrement** : à la lecture, par l'empreinte du nom (`personIdResolver`, `src/core/resources/index.ts`
  l. 170-212), sans rien réécrire. Le réalisé valorisé (`src/core/timesheets/valued.ts` l. 70 et 128, `resolvePerson`) n'a aucun
  appelant, ni dans `src/` ni dans les branches de BAO-8. *(Orchestrateur, moment A, D-274.)*
- **Branches non intégrées** (P-8 ; refs locales du dernier `git fetch`, 2026-11-26 23:23) : aucune branche active n'a de commit
  hors de `b379be875` qui touche `people/**`, `timesheets/**`, `sync/**`, `anonymize.ts` ou `features/people/**`.
  `claude/bao-26-lissage` n'est pas encore poussée. **À refaire** après `git fetch --all --prune`. *(Orchestrateur, moment A, D-274.)*

### Hypothèses (non vérifiées)

- La seconde session de BAO-26 (lissage) ne touchera ni la liste des personnes ni les temps : déduit de sa fiche
  (`src/core/leveling/**`, section « Lisser la charge » du chapitre 6), non vu dans une branche. *(Orchestrateur, moment A, D-274.)*
- Si le partage en équipe reprend un jour avec `people.merge` rejoué, l'appel du port dans la même transaction sera rejoué avec
  lui. Invérifiable aujourd'hui : rien n'est rejoué. *(Orchestrateur, moment A, D-274.)*

### Attendu

1. **L'appel.** Dans `merge` (`people/service.ts`), après le retrait de la personne absorbée et l'alias (l. 220-221), **dans la
   même transaction**, si `plan.removePersonId !== null` et hors de l'exception du point 4 :
   - appeler `personMerged(plan.removePersonId, keepId)` ;
   - le retrouver par `this.s.service<TimesheetsPeoplePort>(TIMESHEETS_PEOPLE_SERVICE, () => NO_TIMESHEETS_PEOPLE)`, sans importer
     le module `timesheets` ;
   - `NO_TIMESHEETS_PEOPLE` (`{ personMerged: () => 0 }`) est ajouté à `src/core/timesheets/index.ts`, sur le modèle de
     `NO_REMAINING_SOURCE` (`src/core/timesheets/workload.ts` l. 35 ; CH-12) ;
   - le port n'est cherché **que** dans `merge`, jamais à l'ouverture de l'espace : `session.service` garde la première fabrique
     reçue (`src/backend/workspace/session.ts` l. 477-480), et le repli ne doit jamais masquer le port inscrit ;
   - le nombre rendu par le port n'est **ni rendu, ni affiché, ni écrit** ;
   - si le port échoue, toute la fusion est annulée. *(Orchestrateur, moment A, D-274.)*
2. **Ce qui suit la personne gardée** : les règles livrées du port (temps, notes, visas ; R-b point 7, R-c point 8), dans les
   **projets modifiables** seulement (point 3).
   - Une personne gardée **créée** par la fusion (nom hors liste gardé, personne inscrite absorbée) reçoit les temps.
   - Un nom hors liste absorbé ne déplace rien.
   - Une personne déjà **retirée** de la liste, dont le nom est absorbé plus tard, ne déplace rien (même règle que BAO-5 : « la
     réinscrire sous le même nom n'en fait pas la même personne »).
   - Un élément à la corbeille **d'un projet actif** : ses temps suivent, et reviennent sous la personne gardée à la restauration de
     l'élément. *(Orchestrateur, moment A, D-274.)*
3. **Projet clôturé, archivé ou à la corbeille** (relecture B1-2). **Choix de la coordination**, conforme à la règle existante « un
   projet clos ou archivé ne s'écrit plus » (`assertWritable`) :
   - dans un projet dont `projectWriteRefusal` n'est pas nul, les temps de la personne absorbée **ne suivent pas** : ils restent
     sous « personne retirée de la liste » ;
   - **aucun visa** de ce projet n'est levé, déplacé ni retiré ;
   - aucune ligne de ce projet n'est écrite ;
   - c'est dit dans la phrase de confirmation (point 9) et au guide ; essai 3.

   La session ajoute ce filtre **dans `personMerged` et `mergeVisas`** (fichier du chantier) : elle lit l'état des projets
   concernés sans lever d'erreur, par `projectWriteRefusal` ou la même règle, et ne recopie pas la phrase. Projet **donné** (prêté)
   par ce poste : la garde de confirmation (`assertLentConfirmed`, l. 204-206) ne peut pas être posée au milieu d'une fusion. Choix de
   la coordination, le plus prudent : **même traitement qu'un projet clos** (rien n'y suit), dit en limite. Si la session ne trouve
   aucune lecture du prêt qui ne lève pas d'erreur, elle écrit une demande ; d'ici là, ce cas va en limite non traitée. *(Orchestrateur, moment A, D-274.)*
4. **Fusion vers sa propre personne, en équipe** (relecture R1-1). Les temps de la personne absorbée **ne suivent pas** quand,
   **après la fusion**, la personne gardée est liée au **compte qui fusionne** (`this.s.actor.id`). Ce lien réel se lit ainsi :
   `kept?.accountId ?? linked` (l. 200 et 217) ; **ce n'est pas** `keptAccountId` (l. 202), qui compte aussi un compte du même nom
   lié à une autre personne. La fusion se fait.
   - Raison : sinon un Responsable d'un seul projet absorberait la personne d'un autre et lirait **en détail**, comme « ses »
     temps, des jours, quantités et notes qu'il ne lit aujourd'hui qu'en total cumulé (règle D-267 : ne rien révéler, sans changer
     aucun rôle ni aucun droit).
   - La décision ne dépend que de la liste, que ce compte voit déjà : elle ne révèle pas l'existence de temps.
   - Cas, un essai par cas :
     - (a) personne gardée existante, liée à l'appelant : les temps ne suivent pas ;
     - (b) personne gardée créée par la fusion sous le nom du compte de l'appelant, et liée à lui (aucune autre personne liée) : les
       temps ne suivent pas ;
     - (c) personne gardée créée sous ce nom alors que le compte de l'appelant est déjà lié à une autre personne (`linked` nul) : les
       temps suivent ;
     - (d) personne gardée liée à un **autre** compte : les temps suivent (identité confirmée dans la fenêtre) ;
     - (e) personne gardée non liée : les temps suivent ;
     - (f) espace individuel : les temps suivent.
   - Dit au guide (R1-5). *(Orchestrateur, moment A, D-274.)*
5. **Autres cas rares, choix de la coordination** :
   - même jour, même élément, deux unités : règle livrée gardée (rien n'est converti) ; le temps de l'autre unité reste sous
     « personne retirée de la liste » et `removedPeople` le compte ;
   - même jour, même élément, même unité : temps additionnés (règle livrée), sans plafond par jour inventé ;
   - `updated_at` et `updated_by` ne sont pas réécrits : une fusion n'est pas une saisie. *(Orchestrateur, moment A, D-274.)*
6. **Rejeu sur un autre poste** : rien n'est envoyé ni rejoué ; la liste et les temps d'un autre poste ne changent pas. La ligne
   locale de `sync_ops` de `people.merge` reste celle d'aujourd'hui (ses deux noms, D12). Elle ne gagne aucun jour, aucune quantité,
   aucune note, aucun identifiant de temps. Aucun inventaire de `recovery-fields.ts` ne change. *(Orchestrateur, moment A, D-274.)*
7. **Historique** : aucun événement nouveau, ni au Journal ni dans `history.list` ; la trace de la fusion reste l'alias signé. Les
   anciens événements ne sont pas réécrits. Un visa levé par la fusion n'inscrit rien (R-c, m8). *(Orchestrateur, moment A, D-274.)*
8. **Annulation (« Défaire la fusion »)** : les temps **restent** à la personne gardée. Deux temps additionnés ne se séparent plus,
   et la personne absorbée n'est pas réinscrite ; rien n'est gardé pour les rendre (aucune donnée de plus). La fenêtre le dit
   **avant** la fusion, le guide aussi ; la personne ou un responsable corrige la grille au besoin. *(Orchestrateur, moment A, D-274.)*
9. **Droits** : aucun rôle, aucun droit, aucune ligne du catalogue ne change ; `tests/unit/access.test.ts` (plafond) reste tel quel.
   - La règle de la réponse n° 34 (« Aussi les chefs de projet », D-255) est **gardée** (relecture P1-a) : un Responsable d'un seul
     projet fusionne pour tout l'espace, et les temps suivent aussi dans les projets qu'il ne lit pas (hors points 3 et 4). Dit au
     guide ; pas de question au propriétaire.
   - Un compte qui ne lit pas les temps passés, ou ne lit pas le projet, **n'apprend rien**. Sont **identiques**, que la personne
     absorbée ait des temps ou non, dans des projets clos ou non :
     - la réponse de `people.merge` ;
     - le message de réussite (`mergedToast`, `people-messages.ts` l. 52) ;
     - l'historique qu'il lit.
   - Aucun refus n'est inscrit au Journal. *(Orchestrateur, moment A, D-274.)*
10. **Fenêtre de confirmation** (relecture R1-3) : dans `mergeConfirmText` (`people-messages.ts` l. 45-46), seulement quand
    `absorbListed`, une phrase **fixe**, ajoutée en fin de texte, qui ne dépend d'aucune donnée : « Les temps passés saisis pour
    « ${absorb} » suivront « ${keep} », sauf dans les projets clôturés ou archivés et, en équipe, si « ${keep} » est la personne de
    votre propre compte : ils y resteront comptés sans nom, comme ceux d'une personne retirée de la liste. Défaire la fusion ne les
    rend pas. » Si le texte de la relecture diffère, c'est lui qui vaut. *(Orchestrateur, moment A, D-274.)*
11. **Guide** :
    - section « Personnes » (`docs/guide/06-risques-budget.md`, liste « Après une fusion confirmée », l. 485-497) : une puce ajoutée
      en fin de liste, avec la règle, ses deux exceptions (projet clos ou archivé, sa propre personne en équipe), « défaire ne les rend
      pas » et la portée d'un Responsable d'un seul projet (point 9) ;
    - section « Temps passés » (celle du chantier) : la limite des l. 687-688 (« les temps de la personne absorbée restent comptés
      sous « personne retirée de la liste » ») est remplacée par la même règle, l'exception de l'autre unité et les limites du point 12 ;
    - l'onglet « Temps » ne change pas. *(Orchestrateur, moment A, D-274.)*
12. **Limites à écrire** (journal, guide) :
    - **R1-2** : l'exception du point 4 ne ferme pas la voie du lien personne-compte. Un compte qui tient la liste peut fusionner
      vers une personne non liée (les temps suivent), puis lier son compte à cette personne par `people.setAccount` (D10) ; il lit
      alors ces temps comme les siens. Cette fuite reste et va avec D10 et la question 6, renvoyées au sujet « Équipe et droits ».
    - Projet donné : point 3.
    - Temps d'une autre unité : point 5.
    - Une personne liée à **deux** comptes, ou un Responsable qui en tient deux : non reconnus (limite (a) de la relance 9). *(Orchestrateur, moment A, D-274.)*

### Fichiers attribués et passages bornés

- **Chantier (fichiers déjà attribués)** :
  - `src/core/timesheets/index.ts` : seulement `NO_TIMESHEETS_PEOPLE` et le commentaire du port (l. 31-35, qui ne dit plus
    « tant qu'elle n'est pas versée ») ;
  - `src/backend/modules/timesheets/service.ts` : `personMerged` et `mergeVisas`, avec le filtre des projets non modifiables du
    point 3 et leurs commentaires (l. 642-648) ;
  - essais `tests/integration/bao4-*.test.ts`, `tests/unit-web/bao4-*.test.ts`, `tests/e2e/bao4-*.spec.ts` ;
  - cette fiche, et la section « Temps passés » du guide. *(Orchestrateur, moment A, D-274.)*
- **Passage borné CH-239 — `src/backend/modules/people/service.ts`** (titulaire RES-PERS2, **clos** ; accordé par la coordination) :
  seulement `merge` (l. 195-224) :
  - l'import de la clé, du type et de `NO_TIMESHEETS_PEOPLE` depuis `../../../core/timesheets` ;
  - l'appel du point 1 et l'exception du point 4, avec un commentaire ;
  - une phrase dans l'en-tête (l. 2-5) : « les temps passés suivent par le port du module des temps ».

  Rien d'autre : ni `planMerge`, ni `unmerge`, ni `setAccount`, ni `src/backend/modules/people/index.ts` (l'appelant se lit par
  `this.s.actor.id`). *(Orchestrateur, moment A, D-274.)*
- **Passage borné CH-240 — `src/renderer/features/people/people-messages.ts` et `docs/guide/06-risques-budget.md`, section
  « Personnes : liste, choix et fusion confirmée »** (RES-PERS2, clos ; accordé par la coordination) :
  - seulement `mergeConfirmText` (l. 45-46) pour la phrase du point 10 ;
  - une puce ajoutée en fin de la liste des l. 485-497 ;
  - aucune phrase existante modifiée. Les essais `tests/unit-web/res-pers-relance1.test.ts` (l. 52-63),
    `res-pers-champ-personne.test.ts` (l. 105-109) et `tests/e2e/res-pers-personnes.spec.ts` (l. 89-90) lisent par `toContain` :
    ils restent verts sans être modifiés. *(Orchestrateur, moment A, D-274.)*
- **Aucun passage** sur : `src/core/people/**`, `src/core/access/catalog.ts`, `src/backend/modules/core/**`,
  `src/backend/modules/sync/**` (zone SD), `src/backend/modules/backup/anonymize.ts` (CH-130), `src/core/resources/**` (BAO-5). Un
  besoin hors de ces passages : la session écrit une demande et continue le reste. *(Orchestrateur, moment A, D-274.)*
- **Registre** (tenu par la coordination, au lancement) :
  - **CH-239** « BAO-4, demande D4 (D-274) : appel du port des temps dans `merge` » — `src/backend/modules/people/service.ts`,
    `FICHIER_ATTRIBUE_AILLEURS` ; parties COORD, RES-PERS2, BAO-4 ; état `accepté` ;
  - **CH-240** « BAO-4, demande D4 (D-274) : phrase de la fenêtre de fusion et puce du guide » —
    `src/renderer/features/people/people-messages.ts`, `docs/guide/06-risques-budget.md`, `FICHIER_ATTRIBUE_AILLEURS`,
    `FICHIER_PARTAGE` ; parties COORD, RES-PERS2, BAO-4, BAO-8, BAO-26 ; état `accepté` ;
  - la fonction reste `BAO4.boite-a-outils` (BAO-4) ; `UC18.personnes-charge` et `UC18.personnes-suite` ne bougent pas : c'est un
    passage, pas un transfert. *(Orchestrateur, moment A, D-274.)*
- **Contrat** (`docs/CONTRACTS.md` § 8, versé par la coordination à l'intégration) : « 2026-11-27 | `src/core/timesheets`
  (`NO_TIMESHEETS_PEOPLE`, nouveau ; `TIMESHEETS_PEOPLE_SERVICE` désormais appelé par `people.merge` ; `personMerged` laisse les
  projets non modifiables) (chantier BAO-4, demande D4, UC-18, D-274) | Temps passés d'une personne fusionnée | Additif ». *(Orchestrateur, moment A, D-274.)*

### Annonces P-6 à écrire

- **Journal de cette fiche**, avant le premier commit : « 2026-11-27 (D-274) — passages CH-239 (`people/service.ts`, `merge`
  seulement) et CH-240 (`people-messages.ts`, `mergeConfirmText` seulement ; guide, une puce de la section « Personnes ») ; fichiers
  de RES-PERS2 (clos) ; accordés par la coordination. » *(Orchestrateur, moment A, D-274.)*
- **Fiches BAO-8 et BAO-26** (journal), par la coordination, pour mémoire : le chapitre 6 du guide reçoit des ajouts de BAO-4 dans
  « Personnes » et « Temps passés » seulement, hors de « Budget » (BAO-8) et de « Lisser la charge » (BAO-26) ; si les lignes se
  décalent, la coordination fusionne à la main. *(Orchestrateur, moment A, D-274.)*
- RES-PERS2 est clos : rien n'est écrit dans sa fiche, les entrées CH-239 et CH-240 en tiennent lieu (même pratique que CH-143). *(Orchestrateur, moment A, D-274.)*

### Essais attendus (rouges d'abord, sortie gardée)

- **Intégration, fichier nouveau `tests/integration/bao4-fusion.test.ts`** (par `app.call('people.merge', …)`, jamais par le port
  directement) : *(Orchestrateur, moment A, D-274.)*
  1. Claire (inscrite) a 4 j le lundi et 1 j le mardi, Paul 1 j le lundi ; fusion « garder Paul » : Paul a 5 j le lundi et 1 j le
     mardi ; `summary` sans `removedPeople` ; « Paul 6 » par personne. Rouge aujourd'hui : Claire reste « personne retirée ». *(Orchestrateur, moment A, D-274.)*
  2. Personne gardée créée par la fusion : les temps vont à la personne créée. Nom hors liste absorbé : rien ne bouge. Personne
     retirée, puis son nom absorbé : rien ne bouge. *(Orchestrateur, moment A, D-274.)*
  3. **Projets clos et archivés** (B1-2) : Claire a des temps dans Alpha (actif), Beta (clôturé) et Gamma (archivé) ; Paul a une
     période visée dans Beta qui chevauche ses jours :
     - après la fusion, seuls les temps d'Alpha suivent ;
     - ceux de Beta et de Gamma restent sous l'identifiant de Claire, comptés dans `removedPeople` ;
     - le visa de Paul dans Beta est **intact**, et un visa de Claire dans Gamma n'est ni déplacé ni retiré ;
     - un élément d'Alpha à la corbeille : ses temps suivent et reviennent sous Paul à la restauration ;
     - Beta rouvert après la fusion : rien ne change (aucun rattrapage). *(Orchestrateur, moment A, D-274.)*
  4. Autre unité le même jour : ce temps reste sous l'identifiant de Claire, compté dans `removedPeople` (1). *(Orchestrateur, moment A, D-274.)*
  5. **Atomicité** : un déclencheur SQL temporaire fait échouer l'`UPDATE` de `timesheets_entries`. `people.merge` est refusé ;
     Claire reste dans la liste, aucun alias n'est posé, aucun temps ni visa n'est déplacé. *(Orchestrateur, moment A, D-274.)*
  6. **Visas d'un projet actif** : une période visée de Paul qui reçoit des temps de Claire perd son visa, sans ligne au Journal ;
     le visa de Claire suit. *(Orchestrateur, moment A, D-274.)*
  7. **Droits, en équipe** : un Responsable d'Alpha seulement fusionne Claire (temps dans Beta actif, qu'il ne lit pas) avec Paul,
     lié à un autre compte :
     - la réponse de `people.merge` est égale (identifiants mis à part) à celle d'une fusion sans temps ;
     - son `history.list` (Alpha et espace) est identique avant et après ;
     - aucun refus n'est inscrit ;
     - les temps de Beta sont déplacés (lu en base). *(Orchestrateur, moment A, D-274.)*
  8. **Sa propre personne** (R1-4). **Rémi, Responsable d'Alpha et Observateur de Beta**, lié à la personne « Rémi », absorbe
     Claire, qui a des temps dans Alpha et dans Beta et n'a aucun compte. Rémi n'a pas `timesheets.setFor` dans Beta.
     - Pour Rémi, la fusion est faite.
     - Les temps de Claire **ne suivent pas** : ni dans Alpha, ni dans Beta.
     - `timesheets.week(Beta)` de Rémi ne rend aucun jour de Claire.
     - `timesheets.summary(Beta)` ne lui rend que le réalisé cumulé par élément, identique avant et après (aucun `byPerson`, aucune
       note).
     - Un essai par cas (a) à (f) du point 4 : (a) et (b), rien ne suit ; (c) à (f), les temps suivent.
     - Même geste fait par Marc, Responsable des deux projets, vers « Rémi » (cas d) : les temps suivent Rémi. C'est la limite R1-2,
       nommée dans le titre de l'essai. *(Orchestrateur, moment A, D-274.)*
  9. **Défaire** : après `people.unmerge`, les temps restent à Paul et Claire n'est pas réinscrite. *(Orchestrateur, moment A, D-274.)*
  10. **Historique** : aucun événement nouveau en base après la fusion (hors `access.account_selected`, provoqué par l'essai). *(Orchestrateur, moment A, D-274.)*
  11. **Export anonymisé** (`backup.exportData`, `anonymizeOthers`) après la fusion : ni « Claire » ni « Paul » en clair (alias,
      temps, événements) ; `timesheets_entries.person_id` vaut l'identifiant de Paul. *(Orchestrateur, moment A, D-274.)*
- **Deux postes, ajout à `tests/integration/bao4-deux-postes.test.ts`** : fusion sur A avec des temps. Rien n'arrive au point ni
  sur B (liste et temps de B inchangés). La ligne locale `people.merge` de `sync_ops` ne contient ni jour, ni quantité, ni note, ni
  identifiant de temps. *(Orchestrateur, moment A, D-274.)*
- **Écran, `tests/unit-web/bao4-fusion-texte.test.ts`** : la phrase du point 10 est présente quand `absorbListed` et absente
  sinon ; les phrases d'avant sont toujours présentes. *(Orchestrateur, moment A, D-274.)*
- **E2E, `tests/e2e/bao4-fusion.spec.ts`** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après
  `node scripts/build.mjs`) : des temps saisis pour Claire, puis une fusion confirmée dans la liste des personnes (la phrase est lue
  dans la fenêtre). L'onglet « Temps » montre Paul avec le total, sans aucune mention « personne retirée ». *(Orchestrateur, moment A, D-274.)*
- **Non-régression à rejouer, sans modifier ces essais** : `bao4-*`, `res-pers-*`, `res-pers2-*`, `bao5-*`, `sav-anon-*`,
  `ia-anon-etape1`, `recovery-fields-inventory`, `access`, `migrations-frozen`, `onglets-projet-garde` ; puis `npm run typecheck` et
  `npm run lint:boundaries`. Un essai rouge d'une autre zone donne lieu à une demande ; il n'est jamais modifié. *(Orchestrateur, moment A, D-274.)*

### Mutations à tuer (toutes ; fichier muté, puis rétabli à partir d'une copie)

| Mutation | Essai qui doit la tuer |
|---|---|
| M1 appel du port retiré | 1 |
| M2 arguments inversés | 1 |
| M3 appel hors de la transaction, ou erreur avalée | 5 |
| M4 appel même quand `removePersonId` est nul | 2 |
| M5 exception « sa propre personne » retirée | 8 (a) |
| M6 critère `keptAccountId` au lieu du lien réel | 8 (c) |
| M7 exception appliquée hors équipe | 8 (f) |
| M8 filtre des projets non modifiables retiré des temps | 3 |
| M9 filtre retiré des visas seulement | 3 (visa de Beta) |
| M10 nombre rendu par le port ajouté à la réponse ou au message | 7 |
| M11 phrase de la fenêtre toujours affichée, ou jamais | essai d'écran |

*(Orchestrateur, moment A, D-274.)*

### Niveau

**Niveau 3, Fable 5.2** : données personnelles (temps et notes d'une personne nommée) et droits (qui lit le détail après une
fusion). Relecture indépendante de niveau 3 au moment C. *(Orchestrateur, moment A, D-274.)*

### Dépendances et chevauchements avec les sessions en cours

- **BAO-8** (`src/core/finance/**`, `src/core/portfolio/**`, `src/core/documents/portfolio-print.ts`) : aucun fichier commun, sauf
  le chapitre 6 du guide, dans d'autres sections (annonce ci-dessus). BAO-8 n'appelle pas `valueActuals`. *(Orchestrateur, moment A, D-274.)*
- **BAO-26** (`src/core/leveling/**`, lissage) : aucun fichier commun ; dans le chapitre 6, sa section est « Lisser la charge ». La
  charge ne lit pas les temps par personne : la fusion est sans effet sur le lissage. *(Orchestrateur, moment A, D-274.)*
- **SONDAGES-REUNIONS** et **TABLEAU-BLANC** : ni fichier ni fonction en commun. *(Orchestrateur, moment A, D-274.)*
- **BAO-5** (aucune session active) : ses affectations suivent la fusion à la lecture ; les exceptions des points 3 et 4 ne s'y
  appliquent pas. C'est écrit en limite, sans rien changer chez BAO-5. *(Orchestrateur, moment A, D-274.)*
- **Ordre** : aucun préalable. **D4 d'abord, commits poussés ; puis l'étape 3, dans la même session.** *(Orchestrateur, moment A, D-274.)*

### Questions au propriétaire

Aucune. Les cas rares sont réglés par le choix le plus prudent (points 3 à 5). La réponse n° 34 est gardée telle quelle (P1-a). La
question 6 reste renvoyée au sujet « équipe et droits ». *(Orchestrateur, moment A, D-274.)*

### Reste à faire par la coordination avant le lancement (CTRL-5, moment A)

- `git fetch --all --prune` ;
- `node scripts/controle/check-overlaps.mjs --chantier BAO-4` ;
- entrées CH-239 et CH-240 au registre ;
- état « actif » de la ligne BAO-4, avec la mission de la relance (D4 puis étape 3) ;
- à l'intégration : D4 passée à « traitée » ; la limite du journal du 2026-11-20 (l. 1388-1389) et la ligne de la relance 9
  (l. 1910, « non branché ») marquées closes par un renvoi, sans réécrire l'histoire.

Aucun de ces gestes n'est fait ici. *(Orchestrateur, moment A, D-274.)*

## Étape 3 : feuille de la semaine tous projets (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A). Arbre lu : `wt-ma273`, tête `b379be875` (« D-273 : lancement de l'étape 4
de BAO-26 »). Lecture seule : rien n'est construit ici. Numéros de ligne relevés sur cette tête. **Même session que D4** (décision de la coordination, D-274) : l'étape 3 commence quand D4
est poussée, à partir de la tête de la branche après D4 (les numéros de ligne du service des temps peuvent alors avoir bougé). *(Orchestrateur, moment A, D-274.)*

**Mission (rappel, fiche l. 25-27 et D11 l. 776-777)** : « feuille de la semaine tous projets dans « Mon travail » » — une personne voit
et saisit **ses** temps de la semaine sur **tous ses projets**, au même endroit. UC-18 (temps saisis) ; UC-15 (« Mon travail ») en
non-régression seulement. Aucun UC clos. *(Orchestrateur, moment A, D-274.)*

### Constat vérifié (code et registre, tête `b379be875`)

- **Aucune feuille tous projets n'existe.** `git grep` sur `src/` et `tests/` (mots « tous projets », `myWeek`, `weekAll`, `timesheets.`
  hors `features/timesheets`) : rien ; aucune méthode `timesheets.*` n'est appelée hors de `src/renderer/features/timesheets/**`. Les
  branches `claude/*` locales (dont `bao-4-temps-passes`, `bao-8-*`, `bao-26-*`, `sondages-reunions`, `tableau-blanc`,
  `coord-fuites-d268`) n'ont **aucun commit** au-delà de la tête et ne touchent ni `my-work/**`, ni `timesheets`, ni
  `features/types.ts`. Réserve : références locales de l'arbre, **sans** `git fetch` (lecture seule) — P-8 à refaire au lancement. *(Orchestrateur, moment A, D-274.)*
- **Les méthodes existantes suffisent pour lire et saisir** (contrat `src/core/contracts/api/timesheets.ts`) :
  - `timesheets.week` (l. 275 ; résultat l. 66-103) rend, **par projet**, la grille de la semaine (lundi à dimanche, `days`) de la
    personne du compte (`self`), sur les seuls éléments lus qui portent une charge (`rows`, l. 87-88), avec verrous et refus du visa
    (`review`, l. 97-102). Toujours permise au catalogue (`src/core/access/catalog.ts` l. 505-508, `callerChecked`) ; le service décide
    à blanc et sans trace (`src/backend/modules/timesheets/service.ts`, `scope` l. 191-213 : projet non lu ou inconnu, **même refus**
    `UNKNOWN_PROJECT` ; `week` l. 285-356).
  - `timesheets.set` (l. 281-289) enregistre **ses propres** temps d'un projet, sans paramètre de personne, avec la garde
    `expectedPersonId` (`CONFLICT` si le rattachement a changé, service l. 473-478). Écriture ordinaire du groupe `items`, portée : le
    projet (catalogue l. 513). Note absente = inchangée (service l. 494).
  - Personne du compte : `selfOf` (service l. 177-182) — personne liée au compte (`people.accountId`) ; espace individuel : personne du
    nom du profil. Aucune : refus `NO_PERSON` (l. 160-161), rien n'est créé. *(Orchestrateur, moment A, D-274.)*
- **« Un compte ne saisit que ses propres temps »** : vrai par construction — `timesheets.set` n'a pas de personne ; « pour une autre » est
  `timesheets.setFor` (droit `finance`, catalogue l. 515), hors de cette étape. **« Lecture des projets qu'il ne lit pas »** :
  `projects.list` ne rend que les projets lisibles, ou projetés s'ils contiennent au moins un élément lu
  (`src/backend/modules/access/service.ts` l. 1541-1550) ; `timesheets.week` refuse un projet non lu comme un projet inconnu. *(Orchestrateur, moment A, D-274.)*
- **« Mon travail »** (`src/renderer/features/my-work/**`, 3 fichiers) : projets actifs par `projects.list({ status: ['active'] })`, copies
  rendues retirées (`data.ts` l. 251) ; droits lus sans trace par `readProjectRights` (`data.ts` l. 245 ;
  `src/renderer/components/permissions.ts` l. 148) ; encarts à clés (`data.ts` l. 31-36, l'encart de MT-SEMAINE est la clé
  `this-week`). **L'écran rend déjà les panneaux de module de l'emplacement `workspace`** : `MyWorkPage.tsx` l. 433
  (`<ModulePanels placement="workspace" …/>`). Le même emplacement est rendu par `ProjectsPage.tsx` l. 344. *(Orchestrateur, moment A, D-274.)*
- **Point d'extension existant** (titulaire **COORD**, ligne `UC38.panneaux-modules` du registre, l. 644) : `ModulePanel`
  (`src/renderer/features/types.ts` l. 186-191), agrégé par `modulePanels()` (`src/renderer/features/registry.ts` l. 118-119) ; l'hôte
  (`src/renderer/features/projects/module-panels.tsx` l. 24-28) ne rend rien tant que le compte actif est inconnu et **remonte chaque
  panneau à chaque changement de compte** ; barrière d'erreur par panneau (`module-panel-list.tsx` l. 32-43). La route courante est lue
  par `useNavigation().route` (`src/renderer/shell/navigation.tsx` l. 15 `{ kind: 'my-work' }`, l. 27-29, l. 54) ; mais `useNavigation()`
  **lève une erreur** sans fournisseur (l. 54-56) ; le contexte lui-même est `NavigationContext` (l. 52). *(Orchestrateur, moment A, D-274.)*
- **Frontières** : `scripts/check-boundaries.mjs` l. 122-127 — `features/<a>` n'importe pas `features/<b>` (sauf `projects`, `types`,
  `registry`). « Mon travail » ne peut donc **pas** importer la grille de `features/timesheets` ; une grille écrite dans `my-work/**`
  recopierait celle de l'onglet (`TimesheetTab.tsx`, `Grid` l. 85-362 ; aides pures `model.ts` l. 14-176) : contraire à CH-12. *(Orchestrateur, moment A, D-274.)*
- **Élargir `ModulePanelPlacement`** (`types.ts` l. 163) d'une valeur `'my-work'` casserait le typage des panneaux d'extension, qui
  passent `ctx.placement` à `extensions.panels` et `extensions.panelAction` (`src/renderer/features/extensions/panels-load.ts` l. 11-12,
  `ExtensionPanels.tsx` l. 58 ; `ExtensionPanelPlacement`, `src/core/contracts/api/extensions.ts` l. 558) : passages chez un autre
  titulaire. Écarté. *(Orchestrateur, moment A, D-274.)*
- **Registre de « Mon travail »** : `ERGO.mon-travail` et `UC36.comptes-droits` (zone `src/renderer/features/my-work/**`) → IDENTITE,
  **clos** (l. 682, 569, 85) ; `UC15.a-faire-semaine` → MT-SEMAINE, **clos** (l. 869, 414) ; `UC15.mon-travail-me-concerne` → PIL, passage
  intégré, chantier encore « actif » au registre (l. 707, 94). Ligne de BAO-4 : `BAO4.boite-a-outils` (l. 888). *(Orchestrateur, moment A, D-274.)*
- Contrôle automatique exécuté : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-4` → « **Verdict : aucun
  chevauchement trouvé** » (mode statique : branches et fusions à blanc non contrôlées). Revue indépendante (P-2) : **faite**
  (niveau 3, « prête avec corrections », D-274) ; corrections R3-1 à R3-7 appliquées dans cette section. *(Orchestrateur, moment A, D-274.)*

### Choix de conception (proposition de la coordination)

- **Panneau du module des temps, à l'emplacement `workspace` existant, rendu seulement sur la route « Mon travail »** : le composant vit
  dans `src/renderer/features/timesheets/**` (zone de BAO-4), déclaré par `modulePanels` dans `timesheetsFeature`
  (`features/timesheets/index.tsx` l. 19-32), et ne rend **rien** quand `useContext(NavigationContext)?.route.kind !== 'my-work'` (contexte absent compris ;
  jamais `useNavigation()`, qui lève : relecture R3-2), donc rien sur « Projets ». **Hors de cette route, il n'appelle rien** (R3-1) : aucune
  méthode d'API, aucun effet, aucun abonnement ; la garde de route est la première instruction du composant extérieur, et tout
  chargement vit dans un composant intérieur monté seulement sur `my-work`. Il réutilise les aides de l'onglet (`model.ts`, `review.ts`) et, si besoin, un découpage de `Grid` **dans la zone**.
  Raisons : aucune ligne de `my-work/**` modifiée, aucun contrat d'interface changé, remontée au changement de compte et barrière
  d'erreur déjà fournies par l'hôte. *(Orchestrateur, moment A, D-274.)*
- **Limites de ce choix, dites à l'écran et au guide** : le panneau est placé **après** les encarts (position de l'hôte,
  `MyWorkPage.tsx` l. 433) ; il n'est ni déplacé ni masqué par « Personnaliser » (les encarts personnalisables sont la liste fermée
  `MY_WORK_ENCARTS` + `this-week`, `data.ts` l. 31-36 ; une clé de plus serait un passage dans `my-work/**` et dans `core/ui/templates`,
  hors de l'étape). Pour ne pas encombrer : **replié par défaut** (une ligne de totaux et le bouton « Saisir mes temps de la semaine ») ;
  rien n'est rendu quand il n'y a rien à dire (aucun projet actif lu dont la méthode configure la charge ; ou aucun droit
  `timesheets.set` nulle part **et** aucun temps de la semaine). État replié ou déplié non mémorisé (comme PIL-M). *(Orchestrateur, moment A, D-274.)*
- Autre voie écartée : une grille écrite dans `my-work/**` (recopie de la grille, CH-12) ; un emplacement `'my-work'` nouveau (passages
  dans les extensions, ci-dessus). Si la coordination préfère un **encart** masquable, c'est un sujet séparé (contrat des encarts), pas
  cette étape. *(Orchestrateur, moment A, D-274.)*

### Accord D11 (texte exact à inscrire par la coordination sous D11)

- « **D11 — accordée, réduite (D-274, moment A, ORCH).** Aucun fichier de `src/renderer/features/my-work/**` n'est modifié, ni
  `src/renderer/features/types.ts`, ni `src/renderer/features/registry.ts`, ni `module-panels.tsx` : la feuille de la semaine tous
  projets est un **panneau du module `timesheets`** à l'emplacement `workspace` existant (`UC38.panneaux-modules`, COORD), rendu par
  « Mon travail » (`MyWorkPage.tsx` l. 433) et **seulement** sur sa route (`route.kind === 'my-work'`) ; sur « Projets »
  (`ProjectsPage.tsx` l. 344) il ne rend rien. Fichiers : ceux de la fiche (`src/renderer/features/timesheets/**`, essais `bao4-*`,
  section du guide 06). Si la session constate qu'un fichier de `my-work/**`, `types.ts` ou `registry.ts` doit changer, elle s'arrête sur
  ce point et écrit une demande ; aucun passage n'est accordé d'avance. » *(Orchestrateur, moment A, D-274.)*
- **Titulaires et annonces P-6** : aucun fichier d'un autre n'est touché, donc aucune annonce P-6 obligatoire ; **annonces
  d'information** (l'écran « Mon travail » montre un bloc de plus) : (1) journal de la fiche PIL (`PIL-pilotage-comptes-rendus.md`,
  titulaire de `UC15.mon-travail-me-concerne`, chantier « actif » au registre) ; (2) note dans la preuve de `ERGO.mon-travail` (IDENTITE,
  clos) et de `UC38.panneaux-modules` (COORD) au registre : « panneau `timesheets` sur la route « Mon travail » (BAO-4 étape 3, D-274) ».
  MT-SEMAINE est clos : rien à annoncer. *(Orchestrateur, moment A, D-274.)*
- **Registre** : ligne nouvelle `BAO4.semaine-tous-projets` | UC-18 (UC-15 en non-régression) | « Feuille de la semaine de ses propres
  temps, tous projets lus, dans « Mon travail » (panneau du module) » | BAO-4 | `claude/bao-4-temps-passes` | `prévu` |
  `src/renderer/features/timesheets/**` | D-274. *(Orchestrateur, moment A, D-274.)*

### Attendu (vérifiable)

1. **Lecture** : à l'ouverture de « Mon travail », pour la semaine du jour (jour local du poste ; flèches semaine précédente et suivante,
   comme l'onglet), un appel `timesheets.week({ projectId, weekOf })` **par projet** rendu par `projects.list({ status: ['active'] })`,
   copies rendues retirées (règle de `data.ts` l. 251, redite dans la zone). Projet dont la méthode ne configure pas la charge
   (`configured: false`) : absent du panneau, compté dans une phrase (« N projets ne suivent pas les temps »). Projets clôturés ou
   archivés : absents (`timesheets.set` y est refusé par `assertWritable`). *(Orchestrateur, moment A, D-274.)*
2. **Seulement ce que le compte lit** : projets et éléments tels que rendus par `projects.list` puis `timesheets.week` — aucun autre
   appel ne nomme un projet ou un élément. Un `NOT_FOUND` de `timesheets.week` (projet devenu illisible entre les deux appels) : le
   projet est **omis sans nom ni compte** (règle des fuites D-267 : ne rien révéler) ; toute autre erreur : « N projets n'ont pas pu être
   lus (erreur) », sans détail d'un autre projet. Les totaux (par jour, par projet, de la semaine) ne somment **que** les cases rendues. Une phrase **fixe**, toujours la même,
   sous le titre du panneau et au guide (relecture R3-6) : « Seuls vos temps saisis sur ce poste, dans les projets que vous pouvez lire,
   sont montrés. » Elle ne dépend d'aucune donnée (jamais « N projets omis »). *(Orchestrateur, moment A, D-274.)*
3. **Grille** : lignes groupées par projet (nom, puis éléments : référence, titre) ; colonnes : les sept jours ; totaux par ligne, par
   projet et par jour. **Unités jamais converties ni additionnées entre elles** : un projet en « h » et un autre en « j » donnent deux
   totaux du jour (« 7 h · 0,5 j »). Temps d'une autre unité : la phrase existante (`otherUnitText`). Éléments terminés ou annulés : groupe
   replié (`splitRows`). Par défaut, dans chaque projet, seules les lignes **dont la personne est en charge** ou **qui portent déjà un temps
   de la semaine** sont dépliées ; les autres éléments lus du projet sont dans « Autres éléments (N) », replié (voir le champ `inCharge`
   ci-dessous). *(Orchestrateur, moment A, D-274.)*
4. **Saisie** : offerte dans un projet seulement si le projet se modifie (`projectWritable`) **et** si l'aperçu des droits donne `yes`
   pour `timesheets.set` dans ce projet (`readProjectRights(['timesheets.set'])` ; `partial` = non, règle `entryAccess` de `model.ts`
   l. 166-170). Sinon la ligne du projet est en lecture seule avec la raison existante (`READ_ONLY_PROJECT`, `READ_ONLY_ACCOUNT`). Jours
   verrouillés par un visa (`review.locks`) : cases désactivées ; périodes refusées : motif rendu (la personne le lit, D-265 q. 19). Le panneau n'offre **aucun** geste de visa : réponse du
   propriétaire du 2026-11-27, « personne n'approuve ses propres heures » (un autre compte vise les temps du chef de projet ; seul, ses
   heures restent « non visées »). Jour
   non travaillé : permis et signalé (`nonWorkedText`, calendriers lus par **un seul** `workcal.get` pour tout le panneau (`loadCalendarsByProject(account)`,
   `src/renderer/api/workcal.ts` l. 76 : jours communs et jours portés par projet prêté), jamais un appel par projet (relecture R3-3) ;
   illisibles : rien de signalé). *(Orchestrateur, moment A, D-274.)*
5. **Enregistrer** : un bouton « Enregistrer la semaine » envoie, **projet par projet**, un `timesheets.set({ projectId, entries,
   expectedPersonId })` avec les seules cases changées (`draftChanges`), sous le compte lu au chargement (`callFor(account, …)`). Chaque
   projet est atomique ; il n'y a pas d'atomicité entre projets : l'écran dit quels projets sont enregistrés et lesquels ont échoué (avec
   le message du serveur), garde le brouillon des seuls projets en échec. **Brouillon non enregistré** (relecture R3-7) : il n'est gardé nulle part (aucun
   stockage local d'une donnée personnelle) ; il est perdu en quittant « Mon travail », en changeant de semaine, en changeant de compte
   (l'hôte remonte le panneau) ou en fermant l'application. Limite écrite au guide et au journal. Les notes ne se saisissent pas ici (note absente = inchangée) ;
   une note existante est signalée sur sa case (texte rendu à la personne elle-même), et vider une case qui porte une note le dit avant
   l'envoi (« retirer ce temps retire aussi sa note »). *(Orchestrateur, moment A, D-274.)*
6. **Aucun refus inscrit** par l'affichage : lectures toujours permises seulement ; `timesheets.set` jamais appelé « pour voir » ;
   `timesheets.setFor`, `summary`, `reviewSettings` jamais appelés par le panneau. Aucune ligne `access_denial` nouvelle. *(Orchestrateur, moment A, D-274.)*
7. **Aucun rôle ni droit changé** : ni catalogue, ni préréglage, ni `MODULE_VIEWS`, ni plafond de `tests/unit/access.test.ts`. Aucune
   méthode nouvelle (rien dans `recovery-fields.ts`, `f3b-garde-inventaire`, `sync/service.ts`). Aucune surveillance : ni comparaison
   entre personnes, ni alerte « feuille non remplie ». *(Orchestrateur, moment A, D-274.)*
8. **Compte sans personne rattachée** (`self: null`) avec au moins un projet où la saisie serait offerte : une phrase, une fois (`NO_PERSON`
   ou `NO_PERSON_TEAM` de l'onglet), aucune grille, aucune personne créée. *(Orchestrateur, moment A, D-274.)*
9. Clavier (flèches dans la grille, `nextEnabledRow`), lecteur d'écran (en-têtes de lignes et de colonnes, groupe nommé par le projet),
   français, thème clair et sombre (jetons de `styles.css`), comme l'onglet. *(Orchestrateur, moment A, D-274.)*
10. **Guide** : une sous-section « Dans Mon travail : la semaine de tous vos projets » **dans** la section « Temps passés » du chapitre 6
    (`docs/guide/06-risques-budget.md` l. 519-689), avec les limites ci-dessous. Aucune autre section du chapitre (BAO-8 et BAO-26 y
    écrivent en même temps). Un renvoi d'une ligne au chapitre 1 (« L'écran d'arrivée : « Mon travail » », l. 86) : **demande**, pas un
    passage. *(Orchestrateur, moment A, D-274.)*

**Hors de l'étape, dit en limite (sujet « équipe et droits », D-259 et D-264)** : qui rattache une personne à un compte (question 6, D10) ;
mise à jour des rôles « Valideur » déjà copiés (question 10) ; qui vise (question 18, proposition 21 a ; règle confirmée par le propriétaire le 2026-11-27 : « personne n'approuve ses propres
heures », un autre compte vise les temps du chef de projet, et seul, ses heures restent « non visées ») ; un responsable qui tient deux
comptes, ou un compte délié (limite (a) de la relance 9, m1 de la relance 10). Le panneau ne vise rien et ne saisit jamais pour une autre
personne. Temps **propres au poste** (D-259) : la semaine tous projets ne montre que les temps saisis sur ce poste. *(Orchestrateur, moment A, D-274.)*

### Méthodes d'API et contrat

- **Aucune méthode nouvelle** : `projects.list`, `timesheets.week`, `timesheets.set`, `access.status`, `access.myPermissions` (par
  `readProjectRights`), `workcal.get` (par `loadCalendarsFor`). Pas de méthode « tous projets » côté serveur : une lecture par projet
  garde la décision de lecture **par projet et par élément** déjà essayée ; un enregistrement multi-projets atomique demanderait une
  écriture nouvelle (catalogue, inventaires, rejeu) pour un gain faible. *(Orchestrateur, moment A, D-274.)*
- **Un ajout compatible au contrat** (titulaire BAO-4 ; **écrit par la coordination avant le lancement**, avec sa ligne § 8), dans
  `TimesheetWeekRow` (`timesheets.ts` l. 57-64), après `cells` :

  ```ts
    /**
     * Étape 3 (D-274) : la personne affichée est en charge de l'élément (champ de ressource du bloc `workload`, résolu par la liste des
     * personnes : même règle que la réestimation). Absent sinon. Sert à l'ordre et au dépliage de la grille ; aucun droit n'en dépend.
     */
    inCharge?: true;
  ```

  Service : rempli dans `week` (l. 325-339) par `inCharge(def, workload, item, person, dir)` (l. 237-240) **pour la personne affichée**.
  Aucune fuite : l'élément est lu, et son champ de ressource est déjà lisible par ce compte. Ligne § 8 de `docs/CONTRACTS.md` : « 2026-11-27 |
  `src/core/contracts/api/timesheets.ts` (étape 3) : `TimesheetWeekRow.inCharge` facultatif (la personne affichée est en charge de
  l'élément) | BAO-4 | ajout compatible ». *(Orchestrateur, moment A, D-274.)*
- **Attentes des essais existants (relecture R3-4)** : `inCharge` change la forme des lignes rendues par `timesheets.week`. Les essais
  `bao4-*` (fichiers du chantier) qui comparent une ligne entière (`toEqual` ou `toStrictEqual` sur un objet de ligne de la semaine)
  sont mis à jour par la session, avec la valeur `inCharge` attendue, et chacun est nommé au journal ; ceux qui ne lisent qu'un champ
  (`rows.map((r) => r.title)`, `cells`) ne changent pas. Hors des `bao4-*`, seul `tests/unit/access.test.ts` nomme `timesheets.week`
  (motif du plafond, sans forme de ligne) : aucun essai d'une autre zone n'est touché. *(Orchestrateur, moment A, D-274.)*

### Fichiers et passages

- **Fichiers attribués (inchangés)** : `src/renderer/features/timesheets/**` (panneau nouveau, par exemple `WeekAllProjects.tsx` et
  `week-all.ts` pour les aides pures ; `index.tsx` : champ `modulePanels`) ; `src/backend/modules/timesheets/service.ts` (`inCharge` dans
  `week` seulement) ; `src/core/timesheets/**` si une aide pure y a sa place (totaux par unité) ; essais `bao4-*` ;
  `docs/guide/06-risques-budget.md` (section « Temps passés » seulement) ; cette fiche. *(Orchestrateur, moment A, D-274.)*
- **Contrat** : `timesheets.ts`, **seulement** l'ajout ci-dessus, déjà écrit par la coordination (la session ne le réécrit pas). *(Orchestrateur, moment A, D-274.)*
- **Aucun passage** sur `my-work/**`, `types.ts`, `registry.ts`, `module-panels.tsx`, `ProjectsPage.tsx`, `catalog.ts`, `access/**`,
  `src/core/finance/**`, `workload.ts`. *(Orchestrateur, moment A, D-274.)*

### Essais, rouges d'abord (sortie gardée)

- **Unitaires** (`tests/unit/bao4-semaine-tous-*.test.ts` ou `tests/unit-web/bao4-semaine-tous-*.test.ts`) : totaux par jour **par
  unité** (« h » et « j » jamais additionnés) ; temps d'une autre unité non comptés ; cases verrouillées exclues de `draftChanges` ;
  saisie offerte seulement avec `projectWritable` et `yes` (`partial` = non) ; lignes dépliées par défaut = `inCharge` ou déjà un temps ;
  phrase « N projets ne suivent pas les temps » ; phrase fixe de R3-6 ; aucun rendu **et aucun appel** hors de la route `my-work`, ni
  sans `NavigationContext` (R3-1, R3-2) ; un seul `workcal.get` pour N projets (R3-3). *(Orchestrateur, moment A, D-274.)*
- **Intégration** (`tests/integration/bao4-semaine-tous.test.ts`) — **non-fuite à deux comptes**, en équipe : projets Alpha et Beta ;
  Anna, Contributrice d'Alpha seulement, liée à la personne « Anna » ; Rémi, Responsable des deux, saisit pour Anna dans Beta
  (`setFor`) :
  - pour Anna, `projects.list` ne rend pas Beta ; `timesheets.week(Beta)` rend le refus d'un projet **inconnu**, message identique à
    celui d'un identifiant inexistant ; la somme des semaines lues par Anna **n'inclut pas** les temps de Beta ;
  - Anna limitée à un type d'élément dans Alpha : un temps d'Anna saisi par Rémi sur un élément d'un autre type n'est ni rendu ni compté ;
  - `inCharge` : vrai pour l'élément dont Anna est la ressource, absent ailleurs, absent pour un élément qu'elle ne lit pas (non rendu) ;
  - aucun `access_denial` inscrit par la suite d'appels du panneau ; `history.list` d'une Observatrice identique avant et après ;
  - Anna enregistre Alpha : une ligne au Journal (qui, pour qui ; ni jour ni quantité) ; aucune ligne dans Beta. *(Orchestrateur, moment A, D-274.)*
- **e2e** (`tests/e2e/bao4-semaine-tous.spec.ts`, `PROJECT_OS_REQUIRE_ACCESS=1`) : deux projets (unités « h » et « j ») ; « Mon travail »
  → « Saisir mes temps de la semaine » ; saisie dans les deux, enregistrement, totaux justes par unité ; l'onglet « Temps » de chaque
  projet montre les mêmes cases ; un jour visé verrouillé ; en équipe, un second compte ne voit pas le projet qu'il ne lit pas (ni nom
  ni total) ; le panneau absent de « Projets » ; échec d'un projet (projet clôturé entre la lecture et l'envoi) : l'autre est enregistré,
  le message le dit. Non-régression jouée : `mt-semaine-encart`, `pil-mon-travail`, `ux-mon-travail-liste`, `bao4-temps`,
  `bao4-visa-equipe`, `sav4-bandeau` (panneaux de l'espace). *(Orchestrateur, moment A, D-274.)*

### Mutations à tuer (toutes)

- M1 totaux du jour additionnés toutes unités confondues ; M2 saisie offerte avec `partial` ; M3 `timesheets.setFor` ou un `personId`
  envoyé ; M4 un projet `NOT_FOUND` affiché ou compté ; M5 jours verrouillés modifiables ; M6 copie rendue gardée ; M7 panneau rendu sur
  « Projets » ; M8 brouillon d'un projet enregistré perdu après l'échec d'un autre ; M9 `inCharge` posé pour la personne du compte au lieu
  de la personne affichée ; M10 un appel d'API ou un effet fait hors de la route `my-work` (essai : panneau monté sur « Projets » et
  sans `NavigationContext`, aucun appel) ; M11 un `workcal.get` par projet au lieu d'un seul (essai : nombre d'appels pour trois
  projets) (relecture R3-5). *(Orchestrateur, moment A, D-274.)*

### Niveau du modèle

- **Niveau 3, Fable 5.2** (comme les étapes de droits de BAO-4) : données personnelles (temps d'une personne nommée sur plusieurs projets)
  et droits (lecture par projet et par élément, refus indiscernables). Relecture de niveau 3 au moment C. *(Orchestrateur, moment A, D-274.)*

### Dépendances et chevauchements avec les sessions en cours (D-272, D-273)

- **BAO-8** (`claude/bao-8-annees`, `claude/bao-8-portefeuille`) : `src/core/finance/**` (dont `workload.ts` **en lecture**),
  `access/service.ts` (commentaires, CH-237), export du portefeuille. L'étape 3 ne touche **aucun** de ces fichiers et n'importe rien de
  neuf de `finance` ; fichier commun : `docs/guide/06-risques-budget.md` — BAO-8 écrit « Par année et par nature » (l. 253), BAO-4 la
  seule section « Temps passés » (l. 519) : ajouts seuls, fusion à la main par l'orchestrateur. *(Orchestrateur, moment A, D-274.)*
- **BAO-26 étape 4** (`claude/bao-26-lissage`, lancée à `b379be875`) : lit `workload.ts` et `critical-path.ts`, écrit
  `src/core/leveling/**`, `features/complements/**` et « Lisser la charge » au guide 06 (fin de « Charge et capacité », l. 337). Aucun
  fichier commun hors du guide (sections distinctes). Sa fiche demande « toutes les étapes de BAO-4 intégrées » (l. 6) : l'étape 3 ne
  change ni `workload.ts` ni le reste à faire ; **proposition** : la coordination écrit dans la fiche BAO-26 que l'étape 3 de BAO-4 n'en
  est pas un préalable (seules comptent les étapes qui touchent la charge). *(Orchestrateur, moment A, D-274.)*
- **SONDAGES-REUNIONS relance 2** et **TABLEAU-BLANC relance 2** : réunions, sondages, tableau blanc ; aucun fichier commun ; « Mon
  travail » lit `meetings.list` mais l'étape 3 n'y touche pas. *(Orchestrateur, moment A, D-274.)*
- **`src/renderer/features/registry.ts`** : non modifié (le panneau est déclaré dans `timesheetsFeature`, déjà inscrit). **Ordre** : après D4,
  dans la même session (D-274) ; en parallèle des quatre sessions de D-273. À l'intégration : jouer aussi les essais `module-panels`. *(Orchestrateur, moment A, D-274.)*

### Hypothèses et points non vérifiés

- *Hypothèse* : le coût de N appels `timesheets.week` (un par projet actif) reste acceptable ; aucune mesure faite. **Seuil de mesure
  (relecture R3-3) : 20 projets actifs** — la session mesure l'ouverture du panneau à 20 projets (un `timesheets.week` par projet, un
  seul `workcal.get`) et écrit la durée au journal ; si elle gêne, demande (pas de méthode nouvelle sans décision). *(Orchestrateur, moment A, D-274.)*
- *Non vérifié* : qu'un `PosError` levé par le service des temps (`NOT_FOUND`) n'inscrit aucun `access_denial` — à prouver par l'essai
  d'intégration ci-dessus, pas supposé. *(Orchestrateur, moment A, D-274.)*
- *Non vérifié* : `git fetch` (P-8) — à faire par la coordination avant le lancement ; revue indépendante (P-2) faite (D-274). *(Orchestrateur, moment A, D-274.)*

### Questions au propriétaire

- **Aucune.** Semaine du lundi au dimanche : déjà la règle du contrat (`days`, l. 73) et du visa (R-c, point 1). Jours non travaillés :
  saisie permise et signalée (étape 1). Unités différentes entre projets, projets clos, enregistrement par projet, notes non saisies ici,
  panneau replié : **choix de la coordination**, prudents et réversibles, dits à l'écran et au guide. *(Orchestrateur, moment A, D-274.)*

## Source S1 du réalisé valorisé, troisième partie (moment A, ORCH)

Demande du propriétaire du 2026-11-27 : la valeur acquise au budget (BAO-24 étape 2a) a besoin du réalisé valorisé par élément. Texte
préparé par la coordination (CTRL-5, moment A), relu au niveau 3 (« prêt avec corrections », corrections faites), vérifié sur une copie
(`tsc` à 0). *(Orchestrateur, moment A, D-274.)*

- **Quand** (**choix de la coordination**) : la session en cours « D4 + étape 3 » touche déjà `src/core/timesheets/**` ; S1 est donc une
  **session à part**, lancée après l'intégration de « D4 + étape 3 », depuis la tête de `claude/orch-sauvegarde` qui la contient.
  Branche `claude/bao-4-temps-passes`. *(Orchestrateur, moment A, D-274.)*
- **Lancement (2026-11-27)** : « D4 + étape 3 » intégrée dans `integ-d274b` ; niveau 3 tenu par **Opus 5.5 à effort élevé** (D-274,
  réponse 8 : Fable indisponible jusqu'au 2026-11-28 à 16 h UTC). Numéros de ligne de la section relus sur `b379be875` : la session les
  recale au début. *(Orchestrateur, moment A, D-274.)*
- **Niveau 3, Fable 5.2** : temps × taux d'une personne nommée (donnée personnelle et taux), et une source sans contrôle de droit dont
  le filtre est porté par son seul consommateur (BAO-24 2a). **UC** : UC-15, UC-18. *(Orchestrateur, moment A, D-274.)*
- **Fichiers** : `src/core/timesheets/valued.ts` (ajout à la fin), `src/backend/modules/timesheets/index.ts` (une inscription dans
  `onSessionOpen`), `src/backend/modules/timesheets/service.ts` (méthode nouvelle `valuedForEarnedValue`), essais `bao4-*`, cette fiche.
  Aucun contrat, aucun fichier de `access/**`, de `finance/**` ni de BAO-24. *(Orchestrateur, moment A, D-274.)*
- **Ligne du registre** : `BAO4.realise-valorise` (« prévu » ; « actif » à l'envoi). *(Orchestrateur, moment A, D-274.)*

**Titulaire : BAO-4** (fichiers `src/core/timesheets/**` et `src/backend/modules/timesheets/**`). La source s'ajoute en
troisième partie de sa session « D4 + étape 3 », après l'accord de la coordination. Texte vérifié sur la copie (`tsc` à 0).

**Ajout à la fin de `src/core/timesheets/valued.ts`** (exporté par `src/core/timesheets/index.ts` l. 13, déjà là) :
```ts
/**
 * D-274 — source **interne au serveur** du réalisé valorisé par élément, pour la valeur acquise (BAO-24 étape 2a). Le module
 * `timesheets` l'inscrit à l'ouverture de l'espace sous cette clé (`session.service`, comme `TIMESHEETS_REMAINING_SERVICE`) ; un
 * consommateur la retrouve par la même clé, sans importer le module ni appeler l'API (donc sans refus inscrit). Le calcul est celui de
 * `valueActuals` (une seule règle, CH-12 : mêmes taux, mêmes personnes résolues, même unité). **Aucun contrôle de droit ici** : le
 * consommateur ne l'appelle que pour un compte qui lit tout le projet, `resources.project` et le droit des taux (décision à blanc), et
 * ne rend que des agrégats. Sans module : `null`.
 */
export const TIMESHEETS_VALUED_SERVICE = 'timesheets.valued';

/** Réalisé valorisé d'un élément un jour donné (temps × taux), dans la devise du budget ; temps sans taux appliqué exclus et comptés à part. */
export interface ValuedItemActual {
  readonly date: string;
  readonly amount: number;
}

export interface ValuedByItem {
  readonly currency: string;
  readonly unit: string;
  /** Par élément, jours croissants ; seuls les jours jusqu'à `until` inclus ; éléments sans temps compté absents. */
  readonly byItem: ReadonlyMap<string, readonly ValuedItemActual[]>;
  /** Quantité saisie sans taux appliqué (aucun montant inventé), et temps d'une autre unité : ni comptés ni convertis. */
  readonly unratedQuantity: number;
  readonly otherUnitEntries: number;
}

export interface TimesheetsValuedSource {
  /** `reads` : seuls les éléments pour lesquels il rend vrai sont lus et comptés. Jamais d'erreur : illisible, `null`. */
  forProject(projectId: string, options: { until: string; reads?: (itemId: string) => boolean }): ValuedByItem | null;
}
export const NO_VALUED_SOURCE: TimesheetsValuedSource = { forProject: () => null };
```

**Inscription** (`src/backend/modules/timesheets/index.ts`, `onSessionOpen`, après l. 68) : une entrée
`session.service<TimesheetsValuedSource>(TIMESHEETS_VALUED_SERVICE, (s) => ({ forProject: (projectId, options) => s.service(SERVICE, (x) => new TimesheetsService(x)).valuedForEarnedValue(projectId, options) }))`.
La méthode du service est nouvelle chez BAO-4. Elle réutilise `valueActuals` et sa lecture des taux, et ne les recopie pas.

**Essais de BAO-4** (rouges d'abord) :
- deux éléments, deux personnes à taux différents : montants par élément et par jour, écrits à la main ;
- temps sans taux : exclu et compté dans `unratedQuantity` ;
- `until` inclus ;
- `reads` faux : élément absent ;
- personne fusionnée : temps rattachés à la personne gardée ;
- sans module : `NO_VALUED_SOURCE`.
- La somme des `byItem` est égale à `valueActuals(...).total.cost` sur le même jeu (essai d'égalité).

## Source S1 — relecture et intégration (moment C, ORCH, D-274)

- Relecture indépendante : « conforme avec réserves », aucun bloquant, aucune fuite ; mutations tuées sauf deux (m1, m2).
- **S1-D1 accordée** avec un ajustement : le lecteur des taux de BAO-5 rend aussi la résolution des personnes de BAO-5
  (`personIdResolver`), il est inscrit dans `onSessionOpen`, ne contrôle aucun droit, n'est exposé par aucune méthode ni aucun écran et
  rend `null` en cas d'erreur. Préalable de BAO-24 étape 2a. Tant qu'il manque, la source rend toujours `null` dans le produit assemblé.
- S1-D2 fait (ligne du registre corrigée) ; S1-D3 : numéros exacts sur la tête.
- À reprendre avec S1-D1 : essai « personne retirée = aucun taux » (m1), essai « projet à la corbeille → `null` » (m2), arrondi par jour
  à connaître de BAO-24 (m3 : sommer les jours ou accepter un écart au centime), m4 réglé par la résolution de BAO-5.
- (b) à (e) : choix prudents de la session gardés. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

## BAO-4 source S1, essais restants, lancement (moment A, ORCH)

- Relecture indépendante du moment A (niveau 1, Opus 5.5) : « à corriger, deux bloquants » ; corrections reprises ci-dessous. *(Orchestrateur, moment A, D-274.)*
- **Session commune** : Arbre lu : `claude/orch-sauvegarde`, tête relevée sur `82b70b1ad` (même code que `196f18099` ; lecture seule). Numéros de ligne relevés sur cette tête. 2b-D4 (aide d'essai commune des mots de BAO-8) est hors de cette reprise : elle touche `tests/unit-web/bao24-*`, tenu par BAO-24 relance 2 ; elle vient après. Sans objet vérifié : aucune branche non intégrée ne porte BAO-8, BAO-15 ni BAO-4 (`git branch -r --no-merged HEAD`). *(Orchestrateur, moment A, D-274.)*  **En tête (niveau).** **Une seule session** (décision de la coordination, D-274), au **niveau 2, Sonnet 5.5, effort moyen**, sur la branche `claude/budget-essais-reprise`, avec **trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1** et le journal dans chaque fiche. Aucune ne touche un droit, un filtre d'accès ni une donnée personnelle : les trois ne font que des essais, et BAO-8 une retouche possible de calcul pur. Si une session doit toucher `src/backend/modules/access/**`, `src/core/access/**` ou `budgetOfReadLines`, elle s'arrête : c'est le niveau 3 et le passage CH-277 (session EQUIPE-DROITS 1b en cours). **Seulement des essais** : BAO-15 et BAO-4 S1. BAO-8 : des essais et, peut-être, une retouche de `budget-outlook.ts` (voir la question 1). **Chevauchements** : aucun avec BAO-24 relance 2 (`src/core/finance/earned-value.ts`, `tests/*/bao24-*`, guide 06) ni avec EQUIPE-DROITS 1b (CH-277). **Interdit à cette session : le guide 06** (BAO-24 y écrit) ; tout texte de guide est demandé à la coordination. **Ordre** : BAO-8, puis BAO-15, puis BAO-4 S1, un commit chacun (fichiers disjoints). *(Orchestrateur, moment A, D-274.)* *(Orchestrateur, moment A, D-274.)*

- **Niveau 2 : Sonnet 5.5, effort moyen.** Raison : un essai et une limite, aucune règle ni droit. Branche `claude/budget-essais-reprise` (troisième commit), même session que BAO-8 et BAO-15, partie de `5be6bcb56` ou plus récente. **UC** : UC-15, UC-18. Demande : `BAO-4-TEMPS-PASSES.md` l. 2922-2923. *(Orchestrateur, moment A, D-274.)*
- **Constat vérifié : m1 et m2 sont déjà faits.** `tests/integration/bao4-realise-valorise.test.ts` l. 215 (« personne retirée de la liste : son temps est sans taux », avec un lecteur enveloppé qui rendrait un taux) et l. 251 (« projet à la corbeille : `null` »), arrivés avec S1-D1 (`be154a52e`). **m4** est réglé par la résolution de BAO-5 (l. 261). Ne les refaire pas : la session le dit au journal, avec les deux numéros de ligne. *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **m3, arrondi par jour** : un essai qui fige la limite dite à la fiche (l. 2247-2248) ; `valuedForEarnedValue` (`src/backend/modules/timesheets/service.ts` l. 303-345) arrondit chaque jour de chaque élément (`valueActuals`, `src/core/timesheets/valued.ts` l. 85, 145), le total de `valueActuals` est arrondi une seule fois (l. 146). Jeu écrit à la main où les jours ne tombent pas au centime (Paul à 10,01 € par j, 0,25 j sur trois jours, seul sur l'élément A : jours 2,50 × 3 = 7,50 ; total 7,5075 → 7,51 ; aucun demi-centime), attendu **calculé à la main** : somme des jours d'un côté, total arrondi de l'autre, écart de 1 centime dit dans le nom de l'essai. L'essai d'égalité de la l. 155 reste (montants au centime).
2. **Rien dans `earned-value.ts`** (BAO-24, session en cours) : la session n'y touche pas, ne change pas le calcul de `valued.ts`, ne « corrige » pas l'écart. Si un essai montre une erreur autre qu'au centime, elle est écrite rouge et envoyée en demande, non corrigée.
3. Le journal de BAO-4 reprend la limite en une phrase pour BAO-24 2b (le guide 06 la dira : demande à la coordination, texte proposé).

**Fichiers** (seuls modifiables) : `tests/integration/bao4-realise-valorise.test.ts`, `docs/chantiers/BAO-4-TEMPS-PASSES.md` (journal). **Jamais** : `src/core/finance/earned-value.ts`, `src/backend/modules/finance/earned-value.ts`, `tests/*/bao24-*`, guide 06, `valued.ts` et `service.ts` (aucune correction ici). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : Paul à 10,01 € par j, 0,25 j sur trois jours (élément A) ; Claire à 100 € par j, 1 j (élément B, montant exact) ; Hugo sans taux. Écart total : 1 centime ; attendus écrits à la main avant d'exécuter. **Mutations** (chacune tuée) : (c1) `valuedForEarnedValue` somme les temps d'un élément avant d'arrondir : l'essai rougit ; (c2) arrondi retiré : rougit ; (c3) le total arrondi par jour au lieu d'une fois : l'essai d'égalité de l'écart rougit. **Rejeu** : `npx vitest run tests/integration/bao4-realise-valorise.test.ts tests/unit/bao4-valorise.test.ts tests/integration/bao4-fusion.test.ts` ; `npm run typecheck` ; `npm run lint:boundaries` ; pas d'e2e (aucun écran). *(Orchestrateur, moment A, D-274.)*

---

### Passages à inscrire (inscrits au registre par la coordination)

Aucun passage nouveau n'est nécessaire si la session reste dans ses fichiers (tous sont ceux de BAO-8, BAO-15 et BAO-4). Passages **conditionnels**, numéroté **CH-281** s'il y en a (aucun passage hors des essais des trois chantiers, sauf ceux-ci) :

- **CH-281** (conditionnel) : `docs/guide/06-risques-budget.md`, une phrase sur la limite « arrondi par jour » (BAO-4 S1). La question 1 étant close sans masquage, aucune phrase sur la rangée « Non réparti » à 0 sauf demande de la coordination. À écrire après BAO-24 relance 2 et 2b, qui y ajoutent des lignes (ajouts seuls). Aucune ligne à inscrire avant.
- **CH-281** (conditionnel, sans objet tant que la question 1 ne change rien) : `src/core/contracts/api/finance.ts`, commentaire de `plannedSplitIssue` et de `plannedUnallocated` (« Non réparti » à 0 : présent ou absent), uniquement si le comportement change. Les lignes exactes sont à relever au moment par la coordination (contrat tenu par elle).

### Décisions de la coordination (D-274, au plus prudent, signalées au propriétaire)

1. **BAO-8, rangée « Non réparti » à 0** : ne rien changer à l'écran ni à l'export ; figer le comportement par un essai ; limite écrite au journal. Pas de question au propriétaire.
2. **BAO-8, prévu négatif avec répartition** : garder, figer par un essai, le dire au journal.
3. **BAO-8, sens des mineurs « séparateur des milliers » et « colonne de l'année »** : la coordination n'a pas d'autre texte que `docs/STATUS.md` l. 132 ; la session procède par les sondes et dit au journal ce qu'elle a compris.
4. **BAO-4 S1, m3** : close, déjà décidé (BAO-24 l. 448-450 et 2a-D4 : écart accepté, figé par un essai, aucun changement de calcul).
5. **Regroupement** accepté : une seule session (niveau 2, Sonnet 5.5, effort moyen), branche `claude/budget-essais-reprise`, trois commits dans l'ordre BAO-8, BAO-15, BAO-4 S1, journal dans chaque fiche.
6. Aucun passage hors des essais des trois chantiers, sauf ceux que la consigne nommait déjà : numérotés CH-281 s'il y en a.
7. **Passages** : aucun accordé à cette session ; la phrase du guide sur l'arrondi par jour est déjà écrite (2a-D4) ; tout besoin hors des essais des trois chantiers est une demande à la coordination. *(Orchestrateur, moment A, D-274.)*

### 2026-12-01 — source S1, essais restants faits, aucun changement de calcul (session commune budget)

Branche `claude/budget-essais-reprise`, troisième des trois commits. **UC** : UC-15, UC-18. Fichiers : `tests/integration/bao4-realise-valorise.test.ts`, ce journal. Aucun fichier de `src/` modifié (`valued.ts`, `service.ts`, `earned-value.ts` intacts ; les mutations sont retirées) ; pas d'e2e (aucun écran).

- **m1 et m2 : déjà faits, non refaits** (constat de la consigne vérifié) : `tests/integration/bao4-realise-valorise.test.ts` l. 215 (« personne retirée de la liste : son temps est sans taux », avec un lecteur enveloppé qui rendrait un taux) et l. 251 (« projet à la corbeille : `null` »), arrivés avec S1-D1 (`be154a52e`). m4 réglé par la résolution de BAO-5 (l. 261).
- **m3, arrondi par jour : figé par un essai** (`arrondi par jour (m3, limite acceptée D-274)`, fin du premier bloc). Jeu à la main : Paul 10,01 € par j, 0,25 j les 16, 17 et 18/11/2026 sur A ; Claire 100 € par j, 1 j sur B ; Hugo sans taux, 1 j sur B. Attendus calculés à la main avant l'exécution : A = 2,5025 € par jour, arrondi à 2,50 € (aucun demi-centime) ; B = 100 € ; somme des jours 107,50 € ; total arrondi une fois de `valueActuals` : 0,75 j × 10,01 + 100 = 107,5075 → 107,51 € ; **écart de 1 centime**, dit dans le nom de l'essai ; `unratedQuantity` 1. Claire seule : 100 €, pas d'écart. L'essai d'égalité (l. 155) reste, montants au centime.
- **Aucune erreur autre qu'au centime** n'est apparue ; rien à envoyer en demande.
- **Mutations, constatées rouges puis retirées** : c1 temps sommés avant d'arrondir (période annuelle par élément) : 7 essais rouges, dont le nouveau ; c2 arrondi retiré : 2 rouges, dont le nouveau ; c3 total arrondi jour par jour : 1 rouge, le nouveau (l'écart de 1 centime disparaît).
- **Rejeu** : `npx vitest run tests/integration/bao4-realise-valorise.test.ts tests/unit/bao4-valorise.test.ts tests/integration/bao4-fusion.test.ts` : 3 fichiers, 38 essais verts ; `npm run typecheck` et `npm run lint:boundaries` conformes.
- **Limite en une phrase pour BAO-24 2b (guide 06, à demander à la coordination ; texte proposé, non écrit ici)** : « Le réalisé valorisé est arrondi au centime pour chaque jour de chaque élément ; le total de la source est arrondi une seule fois : la somme des jours peut différer du total d'un ou de quelques centimes. » Aucun passage sur le guide 06 n'a été fait.

- 2026-12-01 — **Essai de l'arrondi par jour (S1, m3), moment C et intégration** (session commune) : relecture indépendante « conforme avec réserves », aucun bloquant ; écart d'un centime figé. Intégré dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*

- 2026-12-01 — Annonce P-6 : un de vos essais e2e instables sous charge est rendu robuste par le chantier E2E-INSTABLES (passage CH-284, attentes de l'essai seulement). *(Orchestrateur, D-274.)*

- 2026-12-01 — Annonce P-6 : l'étape 5 d'EQUIPE-DROITS (passage CH-291 (b)) ajoute l'avertissement au viseur sans personne liée dans le visa des temps (`timesheets/service.ts` l. 801-810 et 834-892, `ReviewView.tsx`, contrat `timesheets.ts` : deux champs). *(Orchestrateur, D-274.)*

- 2026-12-01 — Annonce P-6 (étape 5 d'EQUIPE-DROITS, intégrée) : `timesheets/service.ts` (`counts`, `reviewSettings`, aide `namedLike`), contrat `timesheets.ts` (deux champs), `review.ts` (deux phrases), `ReviewView.tsx` ; votre essai `bao4-fusion` l. 313 masque aussi la clé `at` (coordination). *(Orchestrateur, D-274.)*
