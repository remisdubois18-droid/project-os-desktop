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

## Questions au propriétaire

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
