# BAO-5 — Ressources : fiche ressource, capacité, taux, affectations multiples, coût

- **Préalables** : aucun pour l'étape 1 (elle part sur `claude/scr-integration` ; RES-PERS et RES-PERS2 sont intégrés). L'étape 2
  attend l'intégration de l'étape 1. BAO-8 (budget complet) **consomme** le coût calculé ici : il ne l'écrit pas, BAO-5 ne touche pas
  le budget (voir « Ordre et découpage »).
- **Branche** : `claude/bao-5-ressources`
- **UC** : UC-18 (« suivre budget, achats, ressources et charge » : taux, affectations, coût, charge répartie) ; UC-21 à l'étape 2
  seulement (charge partagée qui lit les affectations)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; étape 2 livrée sur la branche le 2026-11-22 (D-267), à intégrer et à relire
- **Niveau du modèle** : **niveau 3, Fable 5.2**, confirmé par la coordination (données personnelles et droits d'accès) : le taux journalier d'une personne
  dit sa rémunération ou le prix d'un prestataire ; le coût par personne le révèle aussi (coût ÷ charge) ; la fiche ressource liste
  des affectations sur plusieurs projets, à filtrer selon les droits.
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Temps et ressources » parmi les outils
  primordiaux à lancer maintenant. Mission tirée de la ligne BAO-5 du relevé (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`
  l. 34) : « fiche ressource (annuaire, taux journalier, capacité, compétences), plusieurs personnes ou % par tâche, coût calculé
  charge × taux remonté au budget » ; manque relevé : « une personne est un nom libre (`method.ts:56`) ; aucun taux ». Le relevé
  précise : « inclut "personnes reconnues dans la charge", déjà validé » — ce morceau est **fait** (RES-PERS, RES-PERS2, intégrés) :
  il n'est pas réécrit. Ce qui reste :
  - **taux** d'une personne de la liste (montant par unité de charge) ;
  - **affectations multiples** : plusieurs personnes sur un élément, chacune avec une part (%) de sa charge ;
  - **coût prévu** calculé : charge × part × taux, par personne et par projet ; une aide pure le rend à BAO-8, qui le **remonte au
    budget** (`computeBudget` reste à BAO-8) ;
  - **fiche ressource** : une vue par personne qui réunit ce qui existe déjà (nom, autres écritures, compte lié, capacités du projet
    et partagée, jours de travail) et ce qui est neuf (taux, affectations, charge et coût prévus). Aucune troisième source de capacité.
  - « compétences » : hors de cette session tant que le propriétaire n'a pas répondu (question 3).

  Deux étapes livrables seules, dans l'ordre : **étape 1** (taux, affectations, coût, fiche ressource, charge du projet répartie par
  affectation) ; **étape 2** (charge partagée du portefeuille qui lit les affectations, après intégration de l'étape 1).

## Résultats attendus

Étape 1 :

- Un module nouveau `resources` (noyau, serveur, contrat, écran). Ses tables sont **propres au poste** tant que le partage en équipe
  est en pause, comme la liste des personnes (`people/index.ts` l. 1-9 du module serveur). Essai d'intégration : rien n'est capté ni
  rejoué (`recovery-fields` en `station(...)`), tables classées « station » (`projectfile/select.ts` l. 74-93, aucune table
  « non classée »).
- **Taux** : un taux par personne de la liste, saisi avec sa devise et son unité de charge (« 450 € par j »). Il vaut pour tous les
  projets. Il n'est **appliqué** à un projet que si l'unité de charge de la méthode du projet et la devise du budget sont les mêmes ;
  sinon il n'est ni appliqué ni converti, et l'écran le dit (même règle que les capacités, écart EC-26, `splitCapacities`
  `workload.ts` l. 344). Essais unitaires : unité égale appliquée ; « j » contre « h » non appliquée et dite ; devise différente non
  appliquée et dite.
- Taux et affectation sont rangés par **`person_id`** (identifiant de la personne de la liste), jamais par un nom : aucune colonne
  de nom dans les tables du module. Il n'y a donc pas de « taux sous un alias ». Fusion de deux personnes qui ont chacune un taux :
  **aucun n'est appliqué** tant qu'un seul n'est pas choisi, et l'écran le dit (jamais d'addition ni de choix silencieux ; même
  esprit que `chooseCapacity`, `core/people/index.ts` l. 317). Essai : fusion avec deux taux, aucun appliqué et dit ; un taux choisi,
  appliqué.
- **Affectations** : sur un élément d'un type qui porte une charge (`modules.finance.workload.types`, `config.ts` l. 37-50), on
  affecte une ou plusieurs personnes avec une part en %. Total au plus 100 % (plus : refusé, rien n'est écrit). Le reste (100 % − total)
  reste sur la personne du champ « personne » de l'élément, ou « non attribué ». Sans affectation, rien ne change. Essais
  d'intégration : deux personnes à 60 % et 40 % ; total 110 % refusé ; personne absente de la liste refusée ; élément supprimé
  ignoré à la lecture.
- **Charge du projet répartie** : `finance.workload` compte la charge d'un élément affecté par part, chaque part avec les jours de
  travail de sa personne. Sans affectation, résultat identique à aujourd'hui (essai de non-régression sur les essais existants de la
  charge : `finance`, `res-pers-charge`, `cal-*` touchés relancés). Essai unitaire : 10 j à 60/40 → 6 j et 4 j, chacune sur ses jours.
- **Coût prévu** : aide pure `src/core/resources/cost.ts` (charge × part × taux appliqué), qui rend par personne et pour le projet :
  coût, charge sans taux, taux non appliqués et pourquoi. Elle ne lit aucune base ni horloge. Essais unitaires rouges d'abord, au
  moins trois mutations tuées (part oubliée, unité non comparée, deux taux d'une fusion additionnés).
  Ajout de la coordination (2026-11-19) : l'aide rend aussi le **coût par élément, éléments terminés compris** (quel que soit
  `includeDone` ; éléments annulés exclus), pour la valeur acquise (BAO-24). Même règle de droit que le taux : aucun coût, par
  élément non plus, n'est rendu à un compte sans le droit du taux. Essai unitaire : élément terminé, coût rendu ; essai
  d'intégration en équipe : compte sans le droit, aucun coût par élément.
- **Fiche ressource** (fenêtre ouverte depuis l'onglet « Ressources » du projet) : nom, autres écritures, compte lié, taux, capacités
  existantes du projet et partagée **en lecture** (avec la phrase de la capacité appliquée, R-12, CH-08), affectations sur les seuls
  projets que le compte lit, charge et coût prévus. e2e : fiche ouverte, taux saisi, affectation à deux personnes, charge et coût
  vus ; compte d'équipe sans le droit : ni taux ni aucun coût, aucun refus inscrit au Journal. La fiche ressource ne classe ni ne
  note les personnes : aucun mot d'évaluation, aucune comparaison entre personnes.
- **Droits** : le taux et **tout coût** (par personne, par élément, total du projet) sont lisibles et modifiables seulement par
  l'Administrateur et le Responsable de projet **de l'espace** (proposition prudente, questions 2 et 2 bis). Lire ou écrire un taux
  = droit d'écriture `resources.setRate` sur l'espace, jugé par une décision à blanc (`checkServiceWrite`, comme
  `workcal/service.ts` l. 70-74) : un responsable limité à un projet ne voit ni taux ni coût. Vérifié au moment A : le préréglage
  Contributeur n'a aucune écriture du groupe `finance` (`presets.ts` l. 41-52), donc ce filtre tient sans toucher
  `presets-sans-assistant`. Affecter : même droit que « Modifier une capacité du projet », et `assertWritable` sur le projet
  (clos ou prêté : refusé), comme `finance/service.ts` l. 122. Essais des droits (catalogue, préréglages) et e2e en équipe.
- Une section au guide, chapitre 6.

Étape 2 (après intégration de l'étape 1) :

- `portfolio.workload` (charge partagée) répartit aussi par affectation, avec les mêmes règles. Essai d'intégration : même élément,
  même résultat dans la charge du projet et dans la charge partagée.

## Fichiers attribués (seuls modifiables)

- `src/core/resources/**`
- `src/backend/modules/resources/**`
- `src/core/contracts/api/resources.ts`
- `src/renderer/features/resources/**`
- `tests/unit/bao5-*.test.ts`
- `tests/integration/bao5-*.test.ts`
- `tests/unit-web/bao5-*.test.ts`
- `tests/unit-web/bao5-*.test.tsx`
- `tests/e2e/bao5-*.spec.ts`
- `tests/fixtures/bao5/**`
- `docs/chantiers/BAO-5-RESSOURCES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import et une ligne `resourcesModule` en fin de `BACKEND_MODULES` (après
  `techLogModule`).
- `src/renderer/features/registry.ts` : une ligne d'import et une ligne `resourcesFeature` dans la liste (après `peopleFeature`).
- `src/core/contracts/api/index.ts` : une ligne d'import, une entrée `resources: resourcesParams` avec son commentaire (après
  `assistantFill`), et l'ajout en **fin** de ligne de `& ResourcesApi` (l. 47) et des deux noms (l. 118-119). Ces trois lignes sont
  aussi allongées par BAO-4 et d'autres modules nouveaux de la vague : conflit certain, fusion à la main par l'orchestrateur.
- `src/core/access/catalog.ts` : un bloc commenté « BAO-5 — début / fin du bloc du chantier », placé **après**
  `'portfolio.setCapacity'` (l. 460), groupe `finance` existant, aucun groupe nouveau. Emplacement fixé par la coordination :
  BAO-5 juste après la l. 460, puis le bloc BAO-4 juste après le tien, avant « Jours de travail » (BAO-27 reste après
  `'workcal.setPerson'`).
- `src/backend/modules/sync/recovery-fields.ts` (zone **SD**, active) : un bloc commenté BAO-5 placé **juste après**
  `'portfolio.setCapacity'` (l. 195), une entrée `station(...)` par écriture ; le bloc BAO-4 vient juste après le tien.
- `tests/unit/migrations-frozen.test.ts` : une ligne d'empreinte par migration nouvelle `resources.NNNN_*`, avec un commentaire
  BAO-5 (comme l. 259-266).
- `tests/integration/f3b-garde-inventaire.test.ts` : l'essai **l'exige** (inventaire fermé des écritures, en-tête l. 1-10). Un bloc
  d'ajout commenté « BAO-5 (ajout seul) » : les écritures du taux dans `EXCEPTIONS` (l. 92 et suivantes, raison « taux d'une
  personne de l'espace, propre au poste, pas d'une ligne de projet », comme `portfolio.setCapacity`) ; `resources.assign` passe par
  `assertWritable` dans le service et se classe en conséquence (`BY_SERVICE` et chemin du module, l. 64).
- `docs/guide/06-risques-budget.md` : une section nouvelle « Ressources : taux, affectations et coût », placée **juste avant**
  « Personnes : liste, choix et fusion confirmée » (l. 87). Aucune phrase existante modifiée.

## Passages bornés

- `src/core/finance/workload.ts` (fonction `UC18.charge-projet` ; dernier responsable RES-PERS2, clos ; la coordination accorde) :
  seulement un paramètre **facultatif** de plus, `assignments`, à la fin des signatures de `computeWorkload` (l. 357-366) et de
  `computeWorkloadDetailed` (l. 397-410), et, dans la boucle des éléments (début l. 444), une entrée par part quand l'élément a des
  affectations (chaque part avec `daysOf(personne)`). Sans le paramètre : code inchangé. Le texte l. 572 (« pas de reste à faire »)
  n'est **pas** touché : il est à BAO-4, étape 2, après toi. Aucun type du contrat `finance.ts` modifié (une part reste une
  `WorkloadContribution` de charge partielle).
- `src/backend/modules/finance/service.ts` (module finance repris par la coordination ; passage déjà accordé de même à RES-PERS) :
  seulement `workload()` (l. 52-59) : lire les affectations par une clé de service du noyau (même façon que
  `PEOPLE_DIRECTORY_SERVICE`, `core/people/index.ts` l. 73-77) et les passer à `computeWorkload`. Rien d'autre.
- `src/backend/modules/access/service.ts` (zone UC08/SEC, sans session ; **passage accordé par la coordination**) : seulement, dans
  `workloadOfReadItems` (l. 1900-1937, appel de `computeWorkload` l. 1925-1933), la lecture des affectations par la même clé de
  service et leur passage à `computeWorkload`, **filtrées aux éléments lus**. Sans cela, un compte à lecture partielle verrait une
  charge non répartie, différente de celle des autres comptes. Essai : compte à lecture partielle, même répartition que le lecteur
  complet sur les éléments qu'il lit. Séquence sur ce fichier : BAO-5 étape 1, puis BAO-4 étape 2, puis BAO-5 étape 2 (BAO-10 y
  ajoute ailleurs, dans `MODULE_VIEWS` : la coordination fusionne).
- Étape 2 seulement : `src/core/portfolio/workload.ts` (RES-PERS2, clos) et `src/backend/modules/portfolio/service.ts` (zone SEC,
  active) : le même paramètre facultatif et sa lecture dans `workload()`, rien d'autre ; et, dans `access/service.ts`, le même
  ajout dans `sharedWorkloadOfReadItems` (l. 1959 et suivantes), rien d'autre. Passage à confirmer par la coordination avec SEC
  avant l'étape 2. *(Orchestrateur, moment A, D-262.)* Accord de SEC à écrire avant le lancement de l'étape 2 ; l'étape 2 ne part pas dans la vague D-262.
- `src/backend/modules/backup/anonymize.ts` : **aucun passage** (seul titulaire : SAV-ANON-COURRIELS, CH-130). Tu n'y touches pas :
  voir la demande D1.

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

## Précisions du moment A pour BAO-5

**Ordre et découpage avec BAO-4 et BAO-8 (proposition au coordinateur)**

- Ordre proposé : **BAO-5 étape 1** et **BAO-4 étape 1** en même temps (aucun fichier commun hors inventaires, à des places
  différentes) → intégration de BAO-5 étape 1 → **BAO-4 étape 2** (reste à faire dans la charge) puis **BAO-5 étape 2** (charge
  partagée) → **BAO-8**, partie « coût des ressources et réalisé valorisé dans le budget », en dernier. BAO-8 peut avancer avant sur
  ses parties qui ne lisent ni taux ni temps (atterrissage, années, investissement et fonctionnement, exports).
- Un seul chantier tient chaque fichier du calcul à la fois :
  - `src/core/finance/workload.ts` : BAO-5 étape 1, puis BAO-4 étape 2, puis BAO-5 étape 2 (jamais deux en même temps) ;
  - `src/backend/modules/access/service.ts` (recalcul de la charge en lecture partielle) : même séquence, BAO-5 étape 1, puis
    BAO-4 étape 2, puis BAO-5 étape 2 ;
  - `src/core/finance/budget.ts` et le contrat `src/core/contracts/api/finance.ts` : **BAO-8 seul**. BAO-5 et BAO-4 n'y touchent pas ;
  - le coût passe par des **aides pures nouvelles** (`src/core/resources/cost.ts` ici, une aide du réalisé valorisé chez BAO-4) que
    BAO-8 importe. Leur forme est figée à l'intégration de BAO-5 étape 1 : la changer ensuite est une demande au coordinateur.
- BAO-5 n'ajoute aucune méthode `finance.*` : toutes ses méthodes sont `resources.*`. Les ajouts de BAO-8 au catalogue près des
  `finance.*` (l. 444-449) ne croisent donc pas le bloc BAO-5 (après l. 460).

**Ce qui existe déjà (règle CH-12 : réutiliser, ne pas réécrire)**

- Liste des personnes : `src/core/people/index.ts` (RES-PERS, RES-PERS2). Seule fabrique : `directoryOf` (l. 59). Regroupement par
  personne : `personResolver` (l. 89) ; nom et alias : `sameName` (`domain/workcal-resolve.ts`). Une affectation et un taux visent
  une **personne de la liste** ; l'élément garde le nom saisi (aucun élément réécrit).
- **Minimisation de la liste** : la table `people` ne garde qu'un nom et un compte lié (`people/migrations.ts` l. 10-11,
  `core/people/index.ts` l. 31). **N'y ajoute pas le taux** : le taux va dans une table du module `resources`.
- Lecteur de la liste côté serveur : la clé `PEOPLE_DIRECTORY_SERVICE` (`core/people/index.ts` l. 73-77, inscrite par
  `people/index.ts` l. 41-44 du serveur). Un module ne peut pas importer un autre module serveur (`lint:boundaries`) : le module
  `resources` inscrit de même sa propre clé (par exemple `RESOURCE_ASSIGNMENTS_SERVICE` dans `src/core/resources/`), lue par
  `finance/service.ts` et par `access/service.ts` (passage borné) avec un repli « aucune affectation ».
- Capacités : deux sources existent (projet `finance_capacities`, partagée `portfolio_capacities`) et coexistent par décision R-12
  (CH-08). La fiche ressource les **montre**, avec la phrase de la capacité appliquée ; elle n'en crée pas une troisième.
- Calcul de la charge, jours de travail, demi-journées : `distributeLoadDetailed` (l. 129) et `workloadDaysResolver` (l. 219) de
  `workload.ts`. Ne recalcule rien à côté.
- Règle « autre unité : ni appliquée ni convertie » : `splitCapacities` (`workload.ts` l. 344). Copie sa règle pour le taux, ou
  extrais une aide commune **dans tes fichiers** ; ne modifie pas `splitCapacities`.
- Coût d'un élément par formule : le Studio sait déjà faire un champ calculé « Charge × Taux journalier »
  (`docs/chantiers/B-studio.md` l. 225, `docs/VERIFICATION_WINDOWS.md` H14.9). Il reste valable ; le taux par personne est la partie
  neuve. Dis la différence au guide.
- Devise du budget : `config.budget.currency ?? '€'` (`budget.ts` l. 77).
- Onglets de projet : modèle de `features/finance/index.tsx` l. 21-38 (`projectTabs`, groupe `pilotage`, ordre 30 et 31). L'onglet
  « Ressources » prend l'ordre 32 (fixé par la coordination : Ressources 32, Temps de BAO-4 33, BAO-10 34) et n'apparaît que si la
  méthode configure la charge (même test `hasWorkloadBlock`, l. 13-16). Une
  rubrique au menu demanderait `src/core/ui/templates.ts` (coordination) : pas dans cette étape.
- Droits sans trace : `callIfAllowed` et `permissionFor` (`src/renderer/components/permissions.ts` l. 80-94) pour toute lecture
  facultative d'un écran (taux, coût par personne). Jamais un appel « pour voir » : en équipe il inscrirait un refus au Journal
  (défaut trouvé à D-257). Côté serveur, une décision à blanc : `checkServiceWrite` comme `workcal/service.ts` l. 70-74 et 86-93.

**Données personnelles et droits**

- Le taux et le coût par personne sont des données personnelles. Ils ne sortent du serveur que pour un compte qui a le droit
  (filtre du service, essai d'intégration en équipe). Un compte qui lit le projet sans ce droit voit la charge, jamais un taux.
- **Tout coût suit le même droit que le taux** (décision de la coordination) : par personne, par élément et **total du projet**. Un
  projet, un élément ou une période porté par une seule personne donne le taux par une division (coût ÷ charge). L'aide `cost.ts`
  est pure ; c'est le service qui ne rend aucun coût sans le droit. Consigne transmise par la coordination à BAO-8 : le total « coût
  des ressources » du budget n'est rendu qu'à un compte qui a ce droit ; sinon il est absent et l'écran le dit. Question 2 bis.
- La fiche ressource liste les affectations de la personne **sur les seuls projets et les seuls éléments que le compte lit** : le
  service décide à blanc, par projet puis par élément (`checkServiceWrite` avec `method: 'items.get'`, `target.projectId` et
  `objectId`, `src/backend/modules/types.ts` l. 699-708) ; une affectation d'un élément non lu n'est ni rendue ni comptée (aucun
  titre, aucun nombre ; même exigence que `search.run`, catalogue l. 1057). Les vues de modules sont filtrées au centre
  (`access/service.ts` l. 266-284, `MODULE_VIEWS`), où `resources.*` n'est pas : si la décision à blanc ne suffit pas, écris une
  demande d'ajout à `MODULE_VIEWS`. Essais : compte limité à un projet ; compte limité à un type d'élément.
- **Journal et historique** : l'événement d'un taux dit qui l'a changé et pour qui, **jamais le montant** ; aucun événement de
  projet ne porte un taux ou un coût. Essai.
- **Envois à l'IA** : aucun taux ni coût par personne dans un envoi. Ne touche ni `AMOUNT_FIELDS`
  (`src/backend/modules/providers/contexts/classes.ts` l. 52 : il ne vise que les trois champs du budget des éléments) ni
  `src/backend/modules/providers/**`. Essai : aperçu d'un envoi avec la classe « montants » cochée, sans aucun taux.
- **Suppression définitive d'un projet** : ses affectations (table du poste avec `project_id`, sans clé étrangère) sont purgées dans
  la même transaction ; si le module ne peut pas s'y brancher sans toucher un fichier d'un autre, écris une demande. Essai.
- **Aucune évaluation de la personne** : ni classement, ni note, ni comparaison entre personnes dans la fiche ressource ou
  l'onglet ; le guide dit à quoi servent le taux et les affectations (prévoir un coût et une charge).
- **Limite à écrire au guide** : les tables sont propres au poste, donc absentes du fichier d'un projet et de la réplication ; un
  projet ouvert sur un autre poste n'a ni taux ni affectations.
- Le catalogue : bloc commenté BAO-5, groupe `finance` (« Budget et charge »), aucun groupe nouveau. Si le taux est réservé par le
  catalogue (lecture refusée au Contributeur, au Valideur, à l'Observateur), l'essai `tests/unit/presets-sans-assistant.test.ts`
  (l. 27-33 : « toutes les autres lectures restent accordées ») devient rouge : **ne le modifie pas**, écris une demande. Un
  filtre du service (comme `workcal.get` réduit, catalogue l. 470-472) évite ce cas ; choisis et dis pourquoi au journal.
- Export anonymisé : les tables nouvelles n'ont **aucune colonne de nom** (seulement `person_id` et des colonnes `*_by`, déjà
  reconnues, `anonymize.ts` l. 52-77). Leur classement dans `anonymize.ts` et dans l'inventaire fermé de SAV-ANON-COURRIELS (R5
  de sa fiche : une table nouvelle non classée rend son essai rouge) passe par la **demande D1** ; tu ne touches pas ce fichier.
  Le **montant du taux est retiré** de l'export anonymisé (appliqué en attendant, question 4). L'essai « export anonymisé d'un
  espace avec un taux et une affectation, aucun nom en clair, aucun montant de taux » est reporté à l'intégration (écrit par
  l'orchestrateur après SAV-ANON-COURRIELS).
- Aucune donnée personnelle nouvelle au-delà du taux (pas d'adresse, pas de salaire brut, pas de notes).

**Pièges**

- Tables propres au poste qui portent `project_id` : vérifie leur classe dans le fichier d'un projet (`projectfile/select.ts`
  l. 74-93) et la portée (`checkTableScopes`, `tests/integration/connectors-portees.test.ts` en modèle). Une table non classée fait
  échouer les essais du fichier de projet.
- Élément supprimé, mis à la corbeille ou restauré : aucune clé étrangère vers `items` (comme `people_aliases`) ; les affectations
  d'un élément supprimé sont ignorées à la lecture, jamais effacées en silence.
- Personne retirée de la liste ou fusionnée : une affectation vise l'identifiant de la personne ; après une fusion, elle suit la
  personne gardée ; après un retrait, elle est dite « personne retirée » et ne compte plus de coût. Essai pour chacun. Deux
  personnes fusionnées qui ont chacune un taux : aucun appliqué tant qu'un seul n'est pas choisi (voir « Résultats attendus »).
- Une part d'affectation est une `WorkloadContribution` : la même `itemId` paraît alors sous deux ressources dans `contributions`
  (`contracts/api/finance.ts` l. 153-158). Vérifie les clés de `WorkloadTab.tsx` **sans y toucher** (PIL y tient un passage) ; une
  clé double : demande.
- Inventaires à tenir : `src/backend/modules/sync/recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts`
  (chaque écriture nouvelle déclarée) ; `tests/integration/f3b-garde-inventaire.test.ts` ; `tests/unit/migrations-frozen.test.ts` ;
  `tests/integration/connectors-portees.test.ts` (portées) ; `tests/unit/presets-sans-assistant.test.ts` (lectures accordées) ;
  catalogue `src/core/access/catalog.ts` (plafond de `tests/unit/access.test.ts` l. 122 si une règle spéciale s'ajoute).
- Essais d'autres chantiers qui figent une liste (méthodes, tables, modules, onglets de projet) et deviendront rouges : ne les
  modifie pas, nomme-les en demande ; l'orchestrateur les adapte.
- Branches non intégrées : aucune trace de taux ni d'affectation dans `chantier-e-risques-budget`, `p4a-budget`,
  `cad-p4-budget`, `rev-p4-budget` (recherche du moment A). Vérifie de nouveau au départ.

**Risques de chevauchement dans la vague D-259**

- BAO-4 (temps passés) : mêmes fichiers partagés, à des places différentes ; `workload.ts` après toi (étape 2 de BAO-4).
- BAO-8 (budget complet) : tient `budget.ts` et `finance.ts` ; importe ton aide `cost.ts`.
- BAO-2 (sous-tâches) : il ne touche pas `workload.ts` (sa fiche l. 300-301). Un parent chargé qui a des enfants chargés est
  compté deux fois dans la charge, donc dans le coût : limite à écrire au journal et au guide, non corrigée ici.
- BAO-27 (congés) : passe par les jours de travail (`workcal`), lus ici tels quels ; rien à changer de ton côté.
- BAO-18 (duplication) : dupliquer un élément ou un projet copie-t-il ses affectations ? Hors de ta mission ; dis-le en limite.
- BAO-24 (valeur acquise) : viendra après BAO-4 et BAO-8 ; elle importe le coût par élément de `cost.ts` (éléments terminés
  compris), figé à ton intégration.

## Relance D-267 : étape 2 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`, où BAO-4 R-a, R-d, R-b et R-c sont
intégrés (D-266, `integ-g57`, `integ-g58`) : le préalable de l'étape 2 (« après l'étape 2 de BAO-4 », puis « après BAO-4 R-a »,
D-266 « Attente ») est rempli. Rien n'est construit ici. **Niveau 3, Fable 5.2** (droits d'accès et coût d'une personne, signalé
au propriétaire au lancement). *(Orchestrateur, moment A, D-267.)*

**UC** : UC-21 (charge partagée du portefeuille qui lit les affectations et les restes à faire), UC-18 (coût des ressources) ;
aucun UC clos. *(Orchestrateur, moment A, D-267.)*

**Ce qui est demandé**

1. **Affectations dans la charge partagée** (mission de l'étape 2) : le portefeuille répartit la charge d'un élément affecté à
   plusieurs personnes par part, comme l'onglet « Charge » du projet. *(Orchestrateur, moment A, D-267.)*
2. **Restes à faire au même appel (demande D15 de BAO-4, ajoutée à cette relance)** : passer aussi les restes à faire
   (`TIMESHEETS_REMAINING_SERVICE`, `src/core/timesheets/workload.ts` l. 27 ; source l. 28-35) au même appel, pour ne pas ouvrir deux passages
   sur le même appel ; la phrase du portefeuille (`src/core/portfolio/workload.ts` l. 289 et 293, « pas de « reste à faire »
   calculé », « le portefeuille sa charge saisie ») est mise d'accord. Source : `docs/chantiers/BAO-4-TEMPS-PASSES.md`, D15 et
   R5-D1 (b). *(Orchestrateur, moment A, D-267.)*
3. **Demande reçue R-a3** (coût, `src/core/resources/cost.ts` l. 154 et 216, `includeDone`) : faite dans cette étape. Lecture
   d'ORCH de D-264 q. 11, déjà écrite plus haut (« Demandes reçues »), à corriger par le propriétaire s'il l'entend autrement : coût
   total et coût réalisé comptent les terminées, coût restant non ; `includeDone` n'y a plus d'effet ; le coût par élément
   « terminés compris » reste. *(Orchestrateur, moment A, D-267.)*

### Passages bornés recalés sur le code actuel (remplacent l'entrée « Étape 2 seulement » ci-dessus)

- `src/core/portfolio/workload.ts` (RES-PERS2 clos ; COORD ; CH-143 pour BAO-4, CH-158 pour cette étape) : `computeSharedWorkload`
  l. 116 ; son 7ᵉ paramètre `asOf` l. 129 (BAO-4, relance 6) ; l'appel de `computeWorkloadDetailed` l. 185, où le 7ᵉ argument
  (`assignments`, `src/core/finance/workload.ts` l. 443) vaut `undefined` et le 8ᵉ est `lateRule` (restes **vides**, l. 132).
  Seulement : recevoir, par projet, les affectations et les restes (proposition : deux champs facultatifs de
  `WorkloadProjectInput`, l. 19 et suivantes, plutôt que deux paramètres de plus), les passer à l'appel l. 185 (`assignments` en
  7ᵉ, `{ asOf, byItem }` en 8ᵉ) et mettre d'accord les phrases l. 289 et 293. Rien d'autre. *(Orchestrateur, moment A, D-267.)*
- `src/backend/modules/portfolio/service.ts` (zone SEC, active) : **seulement `workload()`** l. 689-699 : lire, pour chaque projet vu,
  les affectations (`RESOURCE_ASSIGNMENTS_SERVICE`, comme `finance/service.ts` l. 63) et les restes
  (`TIMESHEETS_REMAINING_SERVICE`) et les mettre dans les entrées. Rien d'autre. Annonce de la coordination écrite à la fin de
  `docs/chantiers/SEC-fuites-modules.md` (2026-11-22, D-267). *(Orchestrateur, moment A, D-267.)*
- `src/backend/modules/access/service.ts` : **seulement `sharedWorkloadOfReadItems`** l. 1963-1989 : les mêmes lectures, **filtrées
  aux éléments lus** pour un projet lu en partie, sur le modèle déjà fait dans `workloadOfReadItems` (l. 1902 ; affectations
  filtrées l. 1924-1925, restes lus pour les seuls éléments lus l. 1936). Un projet lu en entier (l. 1978) garde tous ses éléments **et**
  reçoit lui aussi ses affectations et ses restes, sans filtre : sinon, il perdrait ses parts dès qu'un autre projet n'est lu qu'en
  partie (le recalcul part dès qu'**un** projet est lu en partie, l. 1972). Aucun droit changé. *(Orchestrateur, moment A, D-267.)*
- `src/core/resources/cost.ts` (fichier du chantier) : R-a3, l. 154 (`counted`) et l. 216-218 (phrase des totaux). *(Orchestrateur, moment A, D-267.)*
- Fichiers du chantier inchangés (`src/core/resources/**`, essais `bao5-*`, cette fiche). *(Orchestrateur, moment A, D-267.)*

### Guide 06 — paragraphe écrit ici, placé par ORCH

Texte proposé (ORCH le place dans `docs/guide/06-risques-budget.md` : il remplace la limite l. 229 et la partie « mais elle ne reprend pas
encore les temps … le dit » l. 494-496 ; la session ne modifie pas le guide) *(Orchestrateur, moment A, D-267.)* :

> **Charge partagée du portefeuille.** Elle suit les mêmes règles que l'onglet « Charge » de chaque projet : un élément affecté à
> plusieurs personnes est compté par part, chacune sous sa personne ; un élément qui a des temps passés ou un reste réestimé compte
> pour son reste à faire ; un élément ouvert dont la fin est passée est « non planifié ». Un compte qui ne lit qu'une partie d'un
> projet voit la même répartition, sur les seuls éléments qu'il lit. Le coût des ressources compte les éléments terminés dans le
> coût total et le coût réalisé, pas dans le coût restant.

### Journal des contrats

Une ligne du journal des contrats (`docs/CONTRACTS.md` § 8) est attendue pour le type d'entrée de `computeSharedWorkload` (champs
facultatifs nouveaux) ; la session en écrit le texte au journal de cette fiche, **ORCH l'inscrit**. *(Orchestrateur, moment A, D-267.)*

### Essais attendus

- Rouges d'abord : (a) un élément affecté 60/40 : la cellule du portefeuille égale celle de l'onglet « Charge » (aujourd'hui charge
  entière à la personne du champ) ; (b) un élément avec un reste réestimé : le portefeuille compte le reste ; (c) compte à lecture
  partielle : même répartition que le lecteur complet sur les éléments lus, rien des éléments non lus (ni part, ni reste) ; (d)
  R-a3 : coût restant sans les terminées, coût total avec. *(Orchestrateur, moment A, D-267.)*
- Rejouer : `tests/integration/res-pers*.test.ts`, `sync-capacites-equipe`, `acces-fuites-charge-colonnes`, `portfolio-bench`,
  essais `bao5-*`, `bao4-*` de la charge, e2e du portefeuille. *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)** : (1) affectations non filtrées dans `sharedWorkloadOfReadItems` (fuite d'une part d'un élément non
  lu : rouge) ; (2) restes non passés à l'appel l. 185 ; (3) `includeDone` rétabli dans `cost.ts` ; (4) phrase l. 289 non changée ; (5) projet lu en entier recalculé sans ses affectations ni ses restes
  (un projet A lu en entier, un projet B lu en partie : les parts de A disparaissent ; l'essai rougit).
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

### Chevauchements et ordre

- **Chantier « onglets d'un module non lu »** (D-267, réponse 3, `moduleData`) : il viendra **après l'intégration de BAO-5 étape 2**,
  parce qu'il touche lui aussi `src/backend/modules/access/service.ts` ; il sera tenu par un chantier de la coordination, au niveau 3.
  ORCH l'écrit aussi dans D-267. *(Orchestrateur, moment A, D-267.)*

- SEC (`portfolio/service.ts`) et la zone `access/service.ts` : passages annoncés (fin de `SEC-fuites-modules.md`). *(Orchestrateur, moment A, D-267.)*
- BAO-4 : D15 versée ici ; BAO-4 n'ouvre pas de passage sur l'appel l. 185. *(Orchestrateur, moment A, D-267.)*
- BAO-8 étape 3 attend cette étape (R-a3 change les totaux de `cost.ts`). BAO-26 étape 4 (nivellement) attend aussi toutes les
  étapes de BAO-4 et de BAO-5 (CH-143). *(Orchestrateur, moment A, D-267.)*

## Lecteur interne des taux pour le réalisé valorisé (S1-D1), lancement (moment A, ORCH)

- **Niveau 1 : Opus 5.5, effort moyen.** Raison : lecteur interne entre deux modules ; aucun droit, aucune méthode, aucun écran nouveau.
  Branche `claude/bao-5-lecteur-taux`, partie de `551fa52bf` (branche `claude/orch-sauvegarde`). **UC** : UC-15, UC-18. *(Orchestrateur, moment A, D-274.)*
- **Origine** : demande S1-D1 de la source S1 (fiche BAO-4, « Source S1 du réalisé valorisé ») **accordée** par la coordination avec un
  ajustement (relecture S1, m4 et m5) : le lecteur rend aussi la résolution des personnes de BAO-5, pour que la valeur acquise compte les
  mêmes personnes que les coûts de BAO-5 (CH-12). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **Contrat, texte exact**, dans `src/core/resources/index.ts`, juste après `NO_ASSIGNMENTS_SOURCE` :
   ```ts
   /**
    * D-274, S1-D1 — lecteur interne des **taux enregistrés**, pour le réalisé valorisé (BAO-4, source S1 ; BAO-24 étape 2a). Le module
    * `resources` l'inscrit à l'ouverture de l'espace sous cette clé ; aucune méthode de l'API ni aucun écran ne l'expose. **Aucun contrôle
    * de droit ici** : seul le consommateur filtre. `rates` : les taux d'aujourd'hui, chaque `personId` déjà résolu (personne absorbée →
    * personne gardée ; personne retirée : absente) ; `resolvePerson` : la même résolution (`personIdResolver`), à appliquer aux temps.
    * Jamais d'erreur : `null`.
    */
   export const RESOURCE_RATES_SERVICE = 'resources.rates';
   export interface StoredRatesView {
     readonly rates: readonly StoredRate[];
     readonly resolvePerson: (personId: string) => string | null;
   }
   export interface ResourceRatesSource {
     stored(): StoredRatesView | null;
   }
   export const NO_RATES_SOURCE: ResourceRatesSource = { stored: () => null };
   ```
2. `src/backend/modules/resources/index.ts` : inscription dans `onSessionOpen`, à côté de `RESOURCE_ASSIGNMENTS_SERVICE` ; le commentaire
   du module dit que ce lecteur des taux est interne et sans droit.
3. `src/backend/modules/resources/service.ts` : méthode `storedRates(): StoredRatesView | null`, qui réemploie `resolver(this.directory())`
   et les lectures des taux déjà présentes (`rateRows`, `ratesByPerson`) : aucune seconde résolution (CH-12) ; aucune décision d'accès,
   aucun refus inscrit, aucun événement ; toute erreur → `null`.
4. **Consommateur** (passage CH-271, fichier de BAO-4) : `src/backend/modules/timesheets/service.ts`, l. 168-179 (constante privée,
   interface et repli retirés, remplacés par l'import de `src/core/resources`) et l. 321-323 (`resolvePerson` de la vue à la place de la
   liste des personnes). Changement voulu, à dire au journal : un temps resté sous l'identifiant d'une personne absorbée (projet clos,
   archivé ou à la corbeille, règle D4) prend désormais le taux de la personne gardée, comme dans les coûts de BAO-5 ; une personne
   retirée n'a toujours aucun taux.
5. Rien d'autre : ni contrat d'API, ni `access/**`, ni catalogue, ni écran.

**Fichiers** : `src/core/resources/index.ts`, `src/backend/modules/resources/{index,service}.ts`, passage CH-271 ci-dessus, essais
`tests/integration/bao5-lecteur-taux.test.ts` (nouveau) et `tests/integration/bao4-realise-valorise.test.ts` (ajouts), cette fiche et la
fiche BAO-4 (journal seulement). *(Orchestrateur, moment A, D-274.)*

**Essais, rouges d'abord** : lecteur inscrit et retrouvé par sa clé ; Paul à 500 € par jour, 2 jours sur un élément → 1 000 € par la source
S1 **avec le vrai lecteur** (aucun faux) ; Claire absorbée par Paul : ses taux visent Paul ; personne retirée : aucun taux (relecture S1,
m1) ; projet à la corbeille → `null` (relecture S1, m2) ; projet clos avec un temps de Claire absorbée → au taux de Paul ; aucun
`access.denied` et aucun événement de plus ; erreur de lecture → `null` ; poste seul et équipe donnent la même vue. **Mutations** : lecteur
non inscrit ; résolution remplacée par l'identité ; personne retirée gardée ; S1 qui garde sa liste des personnes. Chacune tuée. Rejouer
`bao4-*`, `bao5-*`, `res-pers*`. *(Orchestrateur, moment A, D-274.)*

**Limite à écrire** (relecture S1, m3) : la source arrondit jour par jour ; BAO-24 devra sommer les jours ou accepter un écart au centime. *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture indépendante du moment A (niveau 1, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. **Point 4 de l'« Attendu », texte à remplacer :**
   « Changement voulu, à dire au journal : un temps resté sous l'identifiant d'une personne absorbée (projet clos, archivé ou à la corbeille, règle D4) prend désormais le taux de la personne gardée, comme dans les coûts de BAO-5 ; une personne retirée n'a toujours aucun taux. »
   **Texte proposé** (choix prudent et stable, conforme à D4 point 3 et à D-274) :
   « Aucun changement de règle : un temps resté sous l'identifiant d'une personne absorbée (projet clos ou archivé, règle D4 point 3 ; temps d'une autre unité, point 5) reste sans taux, comme celui d'une personne retirée de la liste. La résolution par empreinte de BAO-5 ne vaut que pour ses propres lignes : elle oublie la personne absorbée dès la première écriture suivante (`reconcile`, puis `syncKnown`), sauf tant qu'un projet non modifiable garde une affectation sous son identifiant *(ajout de la relance 1, correction 3 du moment A)*, et ne connaît pas une personne qui n'a jamais eu de taux ni d'affectation. La source S1 applique donc `resolvePerson` aux temps, mais `storedRates()` le rend sous la forme : personne de la liste → elle-même ; sinon → `null`. Les taux, eux, sont rangés sous la personne d'aujourd'hui (clé de `ratesByPerson`, jamais le `person_id` de la ligne). »
   Variante, si la coordination garde son ajustement de D-274 : modifier `syncKnown` pour garder l'empreinte d'une personne absorbée tant qu'elle se résout. Il faut alors écrire en limite que Claire sans taux ni affectation chez BAO-5 reste sans taux. Je la déconseille : la règle dépendrait de l'historique de BAO-5.
2. **Contrat, commentaire.**
   Remplacer : « `resolvePerson` : la même résolution (`personIdResolver`), à appliquer aux temps. »
   Par : « `resolvePerson` : personne de la liste d'aujourd'hui → elle-même ; sinon `null` (règle D4 : les temps d'une personne absorbée suivent par le port `personMerged`, jamais par l'empreinte). »
   Corriger aussi le point 3 : « qui réemploie `resolver(this.directory())` » devient « qui réemploie `resolver(this.directory())` pour les taux seulement ».
3. **Bornes du consommateur.**
   Remplacer : « l. 168-179 (constante privée, interface et repli retirés, remplacés par l'import de `src/core/resources`) et l. 321-323 »
   Par : « l. 46 (import : `RESOURCE_RATES_SERVICE`, `NO_RATES_SOURCE`, `type ResourceRatesSource` ; `type StoredRate` retiré s'il ne sert plus), l. 168-179 (constante privée, interface et repli retirés) et l. 321-324 (`.stored()` rend la vue ; `rates` et `resolvePerson` pris dans la vue ; `listed` retiré) ».
   La coordination recopie les mêmes bornes dans la ligne CH-271 du registre (l. 1574).
4. **Fichiers.**
   Remplacer : « `tests/integration/bao4-realise-valorise.test.ts` (ajouts) »
   Par : « `tests/integration/bao4-realise-valorise.test.ts` (ajouts ; et, attentes changées volontairement, ancienne et nouvelle au journal : l. 24 et 36-38, faux lecteur et `RATES_KEY` retirés au profit de `RESOURCE_RATES_SERVICE` ; l. 211-216, l'essai « aucun lecteur des taux inscrit » devient « application sans module `resources` : `null` », avec `BACKEND_MODULES.filter((m) => m.id !== 'resources')`) ».
   La même mention va dans CH-271.
5. **Essais.**
   Remplacer : « projet clos avec un temps de Claire absorbée → au taux de Paul »
   Par : « projet clos avec un temps de Claire absorbée (Claire et Paul avec un taux, fusion, projet clôturé avant la fusion) → ce temps est sans taux (`unratedQuantity`), avant **et après** une écriture de BAO-5 qui suit la fusion (taux d'Hugo) ; les temps de Paul restent à son taux ».
   Ajouter : « "Claire absorbée : ses taux visent Paul" est lu **avant** toute écriture de BAO-5 qui suit la fusion, sinon `reconcile` a déjà déplacé la ligne et la mutation "identité" survit ».
6. **Mutations.**
   Remplacer : « S1 qui garde sa liste des personnes »
   Par : « `resolvePerson` de la vue qui rend la personne gardée par l'empreinte (tuée par l'essai du projet clos) ; S1 qui ignore `resolvePerson` (identité : tuée par "personne retirée : aucun taux" sur un temps) ».
   Avec la correction 1, la mutation « S1 qui garde sa liste » ne se distingue plus du comportement voulu : elle ne prouve donc rien.
7. **Limite à écrire, ajout** : « Le lecteur rend les taux d'aujourd'hui (question 1 de cette fiche) : le réalisé valorisé d'un projet clos change si un taux change. »

**Décisions de la coordination sur les points ouverts** *(Orchestrateur, moment A, D-274.)*
- Correction 1 **retenue** (au plus prudent, stable, conforme à D4 point 3) : aucun changement de règle ; un temps resté sous l'identifiant
  d'une personne absorbée (projet clos ou archivé, autre unité) reste sans taux. `resolvePerson` de la vue : personne de la liste
  d'aujourd'hui → elle-même ; sinon `null`.
- **Partie 2 de la même session (cas rare, au plus prudent)** : `reconcile` (`src/backend/modules/resources/service.ts` l. 283-298) ne
  réécrit plus les affectations d'une personne absorbée dans un projet **non modifiable** (clos, archivé, à la corbeille : même garde que
  les écritures du module) ; elles y restent sous l'identifiant absorbé, comptées « personne retirée de la liste », comme les temps (D4
  point 3). Essai rouge d'abord ; mutation : garde retirée. Commit à part.

## S1-D1, relance 1 (relecture du moment C, « à corriger », moment A, ORCH)

- **Niveau 1 : Opus 5.5, effort moyen.** Branche `claude/bao-5-lecteur-taux` (la même), partie de sa tête `e5c03fcc6` ; fusionner d'abord
  `claude/orch-sauvegarde` (tête `0f75fdb3d` ou plus récente) et le dire au journal. *(Orchestrateur, moment A, D-274.)*
- Relecture du moment C : partie 1 conforme ; partie 2 « à corriger » (B1). *(Orchestrateur, moment A, D-274.)*

**Attendu** *(Orchestrateur, moment A, D-274.)*
1. **B1, option (b), décidée par la coordination (au plus prudent, la plus simple)** : retirer la lecture ajoutée dans `partsOf`
   (`src/backend/modules/resources/service.ts` l. 146 : revenir à `resolve`) ; garder seulement la garde de `reconcile` (l. 326-328 : un
   projet non modifiable n'est jamais réécrit). Ainsi une part d'une personne absorbée se lit sous la personne gardée, comme avant, dans
   tous les projets, et n'est réécrite que dans un projet modifiable.
2. Essai rouge d'abord (sur la tête `e5c03fcc6`) : Beta actif, Claire affectée à 40 % ; fusion Paul ← Claire ; clôture de Beta **avant**
   toute écriture de BAO-5 ; la part se lit sous Paul, avant et après une écriture de BAO-5 sur un autre projet (taux d'Hugo) ; rien n'est
   réécrit dans Beta. Les essais de la partie 2 qui supposaient la lecture « personne retirée » sont recalés (ancienne et nouvelle attente).
3. **Limite écrite** (fiche et guide 06, une phrase) : dans un projet clos, les parts d'une personne absorbée se lisent sous la personne
   gardée, alors que ses temps y restent sans nom (règle D4) ; à la réouverture, la prochaine écriture de BAO-5 réécrit les parts, pas les
   temps.
4. Rejouer `bao5-*`, `bao4-*`, `res-pers*`, `portfolio*`, `cal-charge*`, `sav-anon*`.

**Fichiers** : ceux de la consigne S1-D1, et le guide 06 (une phrase). *(Orchestrateur, moment A, D-274.)*

**Corrections de la relecture du moment A (niveau 2, Sonnet 5.5, « prête avec corrections ») — elles priment sur le texte ci-dessus ; les décisions de la coordination qui suivent priment sur elles** *(Orchestrateur, moment A, D-274.)*

1. **Attendu 1 : docstrings devenues fausses, à citer.** Après retrait de `own`, deux commentaires de service.ts mentent :
   - le commentaire de `partsOf` (l. 141-145) : « comptée « personne retirée de la liste », comme les temps » ;
   - le commentaire de `reconcile` (l. 311-314) : « comptée « personne retirée de la liste », comme les temps (D4 point 3) ».
   Ajouter à l'attendu 1 : « Réécrire ces deux commentaires : la part reste sous l'identifiant absorbé en base et se lit sous la personne gardée (empreinte gardée par `syncKnown`) ; `modifiable` ne sert plus qu'à `reconcile`. »
2. **Attendu 2 : essai sous-spécifié.**
   - Remplacer « Les essais de la partie 2 qui supposaient la lecture « personne retirée » sont recalés (ancienne et nouvelle attente). »
   - Par : « L'essai de la partie 2 (`bao5-lecteur-taux.test.ts` l. 118-157, titre et `readBeta`) est recalé : Beta lu sous Paul, parts réunies [Paul 70], charge calculée par la session (Paul seul, 10 j si le total y est), avant et après l'écriture ; lignes de Claire inchangées en base dans Beta, Gamma, Delta. L'essai B1 est un second `it` : Claire affectée dans Beta **actif**, fusion, clôture sans écriture de BAO-5 entre les deux, lecture, puis taux d'Hugo, relecture. Ajouter une assertion directe : la ligne de Claire de `resources_known_people` existe encore après l'écriture. Mutations, une à la fois : (M1) remettre la ligne `own` (l'essai B1 doit tomber) ; (M2) retirer la garde de `reconcile` (lignes réécrites, essai tombé) ; (M3) `syncKnown` qui ne compte que les projets modifiables dans `used` (essai tombé : part lue « retirée »). Ne pas restaurer par `git checkout` hors de la branche : `cmp` au fichier d'origine. »
   - Sans M3 et sans l'assertion sur l'empreinte, rien ne prouve la stabilité demandée.
3. **Attendu 3 : limite à préciser.**
   - Remplacer : « les parts d'une personne absorbée se lisent sous la personne gardée, alors que ses temps y restent sans nom (règle D4) ; à la réouverture, la prochaine écriture de BAO-5 réécrit les parts, pas les temps. »
   - Par : « dans un projet clos, archivé ou à la corbeille, les parts d'une personne absorbée se lisent sous la personne gardée (elles restent enregistrées sous l'ancien identifiant), alors que ses temps y restent comptés sans nom et sans taux (règle D4) ; à la réouverture, la prochaine écriture de BAO-5 (taux ou affectation, sur n'importe quel projet) réécrit les parts sous la personne gardée, pas les temps. »
   - Placement : une phrase dans le guide 06 après l. 494 (« Fusion et retrait… ») et une ligne « Limites » au journal.
   - Au journal, une entrée de relance : l'entrée « partie 2 » (l. 1061-1103) reste, mais son point 3 « lecture ajoutée » et son « point ouvert » sont à marquer « levés par la relance 1, option (b) ». Le point ouvert « réouverture » est ainsi traité, il n'a plus à rester ouvert.
   - Le texte de la fiche l. 436 (« oublie la personne absorbée dès la première écriture suivante ») n'est plus vrai pour un projet clos : ajouter « sauf tant qu'un projet non modifiable garde une affectation sous son identifiant ».

**Décision de la coordination** *(Orchestrateur, moment A, D-274.)* : l'échec « R-a » de `bao4-temps` (échéance écrite en dur, rouge depuis le 2026-11-30) est déjà corrigé à
l'intégration (`0f75fdb3d`) ; après la fusion de `claude/orch-sauvegarde`, il doit être vert.

## Demandes au coordinateur

- **D1 — `src/backend/modules/backup/anonymize.ts`** (titulaire SAV-ANON-COURRIELS, CH-130 ; pré-remplie au moment A) : classer
  chaque colonne des tables `resources_*` (liste exacte des tables et des colonnes à écrire au journal par la session) et retirer
  le montant du taux de l'export anonymisé. La session ne touche pas le fichier ; l'orchestrateur verse l'ajout à l'intégration,
  après SAV-ANON-COURRIELS, avec l'essai d'export anonymisé.
  **Liste exacte écrite par la session (2026-11-19)** — trois tables, aucune colonne de nom :
  - `resources_rates` : `person_id` (identifiant d'une personne de la liste : à traiter comme `people_aliases.person_id`), `amount`
    (**montant du taux : à retirer de l'export anonymisé**, question 4 ; la colonne est `NOT NULL` : retirer la ligne, ou mettre 0),
    `currency` et `unit` (sans donnée personnelle), `updated_at`, `updated_by` (nom d'un compte : colonne `*_by` déjà reconnue) ;
  - `resources_assignments` : `project_id`, `item_id`, `person_id` (identifiants), `percent` (nombre), `updated_at`, `updated_by`
    (colonne `*_by`) ;
  - `resources_known_people` : `person_id` (identifiant), `name_key` (**empreinte tronquée du nom d'une personne** — un condensat
    SHA-256 de 32 signes, jamais le nom, mais retrouvable par essais sur des noms connus : **à vider ou à remplacer dans l'export
    anonymisé**, comme un nom ; vidée, la seule perte est le suivi d'une fusion faite après l'export).
  Événements du module (genres `resource_rate` et `resource_assignment`, propres au poste) : leur `data` porte un nom de personne
  (`person`, et les noms dans `summary` et dans les parts d'une affectation) — à traiter comme les autres noms des événements.
- **D2 — `src/renderer/features/finance/WorkloadTab.tsx`** (PIL y tient un passage ; défaut d'avant ce chantier, trouvé par l'e2e
  de BAO-5) : `useSharedCapacities` appelle `portfolio.capacities` sans contrôle préalable. Pour un compte limité à un projet (un
  Responsable de projet d'un seul projet, par exemple), ouvrir l'onglet « Charge » **inscrit un refus au Journal**
  (« Lire les capacités partagées »). Correction proposée : `callIfAllowed('portfolio.capacities', undefined)`. Preuve : sortie de
  l'e2e au journal ci-dessous. L'e2e de BAO-5 ne passe donc pas par l'onglet « Charge » pour ce compte.
- **D3 — `src/core/journal/action-labels.ts`** (hors des fichiers du chantier) : ajouter `resources: 'Ressources'` à
  `MODULE_ACTION_LABELS`. Sans cette ligne, les actions `resources.rate_set` et `resources.assignment_set` s'affichent en code
  technique au Journal et **l'essai `tests/unit-web/aud-8-journal-actions.test.ts` est rouge** sur la branche (il lit les sources
  de tous les modules ; non modifié, comme la fiche le demande).
- **D4 — `src/renderer/features/finance/WorkloadTab.tsx`, liste « Charge non planifiée »** (l. 334 : `key={u.itemId}`) : un élément
  **sans date** affecté à deux personnes y paraît deux fois (une contribution par part), avec la même clé React, et sans dire à qui
  est chaque part. Correction proposée : clé par rang, et le nom de la ressource sur la ligne — ce qui demande que
  `WorkloadSummary.unscheduled` porte la ressource (contrat `finance.ts`, à BAO-8). Limite écrite au guide en attendant. Les
  cellules datées n'ont pas ce défaut (une ligne par ressource, contributions dans une infobulle).
- **D5 — `tests/integration/f3b-garde-inventaire.test.ts`** : aucun ajout n'a été fait. L'essai écarte de lui-même toute écriture
  classée `station(...)` à l'inventaire de la reprise (`rf?.kind === 'no-replicated-effect'`) : `resources.setRate` et
  `resources.assign` n'ont donc pas à y figurer, et l'essai passe sans bloc BAO-5. La fiche demandait un bloc : à confirmer par la
  coordination (rien à verser, sauf avis contraire). `resources.assign` passe bien par `assertWritable` dans le service (essai
  d'intégration « projet supprimé », mutation M13 tuée).
- **D6 — suppression définitive d'un projet** : elle n'existe pas dans le produit (« Il n'existe pas de suppression définitive »,
  `project-trash-model.ts`) : rien à purger aujourd'hui. Le jour où elle existe, les lignes `resources_assignments` du projet
  (`project_id`) sont à effacer dans la même transaction : à porter par le chantier qui la créera (aucun crochet de module
  n'existe pour cela).
- **D7 — `MODULE_VIEWS` (`access/service.ts`)** : non demandé. Les deux lectures filtrent elles-mêmes (décision à blanc
  `projects.get` puis `items.get`, élément par élément) ; essais « compte limité à un projet », « à certains éléments », « à un type ».

- **D8 — journal local des opérations du poste (`sync_ops`, zone SD)** (relance 1, trouvé par l'essai à deux postes) : une
  méthode déclarée « non captée » y est notée avec **ses paramètres** (ligne `state = 'local'`, `reason = 'declared'`, jamais
  envoyée). Le **montant d'un taux** (`resources.setRate`, paramètre `amount`) reste donc en clair dans `sync_ops.params` sur le
  poste, hors de `resources_rates` et hors du filtre du droit des taux. `PARAMS_WITHHELD` (`src/core/contracts/capture.ts` l. 109,
  contrat de la coordination) ne retient que `secret` et `binary`. Aucune lecture de l'API ne rend ces lignes (vérifié :
  les lectures de `sync_ops.params` visent les états `pending` et les conflits), mais elles sont dans la base du poste, donc dans
  une sauvegarde complète ; leur sort dans l'export anonymisé est à vérifier avec D1. Demande : ne pas garder les paramètres de
  `resources.setRate` (ou de toute méthode déclarée non captée) dans ce journal. Preuve : essai « échec attendu »
  `tests/integration/bao5-relance1.test.ts` l. 228 (retirer `.fails` une fois la demande traitée). Vaut aussi, par construction,
  pour les autres écritures propres au poste (`people.*`, `workcal.setPerson`, `portfolio.setCapacity`).
- **D9 — lecture de l'onglet par un compte à droit « partiel »** (relance 1, point 3) : le centre des droits refuse
  `resources.project` — comme `finance.workload` — à un compte dont les droits ne couvrent pas tout le projet (un élément, un type,
  ou un autre projet seulement : l'aperçu `access.myPermissions` dit « partial » dans les trois cas) et **inscrit le refus au
  Journal** (preuve : `tests/integration/bao5-relance1.test.ts` l. 171). L'écran s'abstient donc et le dit. Si ces comptes doivent
  lire l'onglet filtré, il faut que le centre laisse passer la lecture (règle du catalogue ou porte de `access/service.ts`, hors
  des fichiers du chantier), de la même façon pour `finance.workload` ; le service filtre déjà élément par élément.

- **D10 — deux lignes d'essais de BAO-4 qui figent l'ancienne phrase du portefeuille** (étape 2, D-267 ; fichiers de BAO-4, non
  modifiés) : `tests/integration/bao4-charge.test.ts` l. 227-228 et `tests/unit/bao4-charge-reste.test.ts` l. 182 attendent « les temps
  passés et les restes à faire de l’onglet « Temps » ne sont pas repris ici ». La fiche demande de changer cette phrase (D15 faite) :
  ces **deux essais sont rouges** sur la branche, sur cette seule ligne chacun. Remplacement proposé, dans les deux fichiers :
  attendre « un objet qui a des temps passés ou un reste à faire réestimé (onglet « Temps ») compte pour son reste à faire » (et, à
  la l. 227, le commentaire « D15 faite : le portefeuille reprend les restes »). Les autres attendus de ces deux essais passent.
- **D11 — guide 06, lignes en plus de celles citées dans « Guide 06 — paragraphe »** (étape 2 ; la session ne touche pas le guide) :
  l. 208 (« les éléments terminés seulement si la méthode les compte ») et l. 497-498 (« et le coût de l’onglet « Ressources » la lit
  encore ») sont devenues fausses avec R-a3. Texte proposé pour la l. 208 : « (éléments terminés compris dans le coût total, exclus du
  coût restant ; jamais les éléments annulés) » ; l. 497-498 : retirer « et le coût de l’onglet « Ressources » la lit encore ».
- **D12 — forme de `cost.ts` changée par R-a3** (forme figée à l'intégration de l'étape 1 ; changement demandé par la coordination) :
  `ResourceCost.remaining` et `PersonCost.remaining` (`CostAmounts`) sont **ajoutés** ; `total` et les montants d'une personne comptent
  désormais les terminés ; `ItemCost.counted` vaut toujours `true` (champ gardé). À dire à BAO-8 (étape 3) et à BAO-24. Aucun
  consommateur hors du module `resources` dans l'arbre lu (`grep computeResourceCost`).

## Demandes reçues

Recopiées par la coordination (P-9) le 2026-11-20. *(Orchestrateur, moment A, D-265, après relecture.)*

- **R-a3 (de BAO-4, relance D-264/D-265)** — pour **BAO-5 étape 2**, réduite au coût : totaux du coût (`src/core/resources/cost.ts`
  l. 154, 216). **Lecture d'ORCH de D-264 q. 11, à corriger par le propriétaire s'il l'entend autrement** : le coût total et le coût
  réalisé comptent les tâches terminées, le coût restant ne les compte pas ; `includeDone` n'y a plus d'effet (D-265, question 14 de
  BAO-4 : « Non, jamais ») ; le coût par élément « terminés compris » (forme exigée par BAO-24) reste. À faire après l'étape R-a de
  BAO-4 intégrée (la charge partagée du portefeuille, `src/core/portfolio/workload.ts`, est corrigée par R-a elle-même). Source :
  `docs/chantiers/BAO-4-TEMPS-PASSES.md`, « Contrats partagés et titulaires (toute la relance) ».

## Questions au propriétaire

1. **Taux par personne ou par profil ?** Un taux par personne (« Marie : 450 € par jour »), ou un taux par profil (« chef de projet
   interne », « prestataire ») choisi pour chaque personne ? *Appliqué en attendant* : un taux par personne, un seul en vigueur,
   sans date d'effet ; le coût prend le taux actuel et l'écran le dit.
2. **Qui voit les taux et le coût par personne ?** *Appliqué en attendant* : l'Administrateur et le Responsable de projet seulement.
   Les autres comptes voient la charge, jamais un taux ni un coût par personne.
   **2 bis. Le coût total des ressources d'un projet est-il visible de tous ceux qui lisent le budget ?** Quand une seule personne
   porte un projet, ce total divisé par sa charge donne son taux. *Appliqué en attendant* : tout coût (par personne, par élément,
   total du projet) suit le même droit que le taux ; les autres comptes ne le voient pas, et l'écran le dit.
3. **Compétences dans la fiche ressource** (citées par le relevé) : faut-il une liste de compétences par personne ? *Appliqué en
   attendant* : non construit (minimisation des données personnelles) ; la fiche ne porte que le taux en plus de l'existant.
4. **L'export anonymisé garde-t-il les taux ?** *Appliqué en attendant* : non, le montant est retiré (les affectations restent,
   sous un pseudonyme).
5. **(session, 2026-11-19 ; corrigée à la relance 1) Que devient le taux d'une personne retirée de la liste des personnes ?**
   *Appliqué en attendant, depuis la relance 1* : il n'est plus ni affiché ni appliqué, et **il n'est pas effacé** (la première
   version l'effaçait à la première écriture du module, même faite par un compte sans le droit des taux, sans événement : retiré).
   Réinscrire la personne ne le rend pas. Ses affectations sont gardées et dites « personne retirée de la liste ». Conséquence : la
   ligne reste dans `resources_rates` sur ce poste et **aucun écran ne permet de l'effacer**. Choix à trancher : (a) l'effacer au
   retrait de la personne, par un geste confirmé de qui a le droit des taux, avec un événement sans montant ; (b) le garder ;
   (c) l'effacer d'office après un délai.
6. **(session) À qui va la part d'une personne retirée de la liste ?** *Appliqué en attendant* : elle reste comptée dans la charge,
   « sans ressource » et sans coût (jamais rendue en silence à la personne du champ « personne »).
7. **(session) L'événement d'une affectation nomme les personnes et leurs parts** (« Affectations de A-1 : Marie Durand 60 %, Paul
   Petit 40 % »), dans l'historique du projet **de ce poste** (genre propre au poste). La liste des personnes, elle, n'écrit aucun
   événement. *Appliqué en attendant* : l'événement est écrit (toute écriture d'un projet est tracée), rendu aux seuls comptes qui
   lisent l'élément. À confirmer, ou à réduire à « Affectations de A-1 modifiées ».
8. **(session, étape 2) Dans l'onglet « Ressources », la charge et le coût par personne comptent-ils les éléments terminés ?**
   Votre réponse (D-264, question 11) : le total compte les terminés, le reste à faire non. *Appliqué en attendant* (lecture de la
   coordination) : la ligne de chaque personne et la fiche ressource montrent le **total** (terminés compris) ; l'écran ajoute, pour
   le projet, une ligne « Coût restant » (éléments non terminés). Conséquence : pour une méthode qui ne cochait pas « compter les
   terminés », la charge et le coût par personne de cet onglet **augmentent** des éléments terminés. *Proposition* : garder ainsi, et
   ajouter plus tard une colonne « restant » par personne (le calcul la rend déjà).

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — ajout de la coordination : coût par élément, éléments terminés compris, pour BAO-24 ; même droit que le taux.
- 2026-11-19 — **session du chantier : étape 1 livrée sur la branche `claude/bao-5-ressources`** (à intégrer et à vérifier sur le
  produit assemblé par l'orchestrateur ; l'étape 2 n'est pas commencée).

  **UC couverts** : UC-18, en partie (taux par personne, affectations multiples, charge du projet répartie par part, coût prévu,
  fiche ressource). UC-21 : rien (étape 2).

  **Ce qui est livré**
  - Noyau pur `src/core/resources/` : `index.ts` (taux appliqué ou non — unité, devise, deux taux d'une fusion —, parts d'une
    affectation, suivi d'une personne fusionnée ou retirée, clé `RESOURCE_ASSIGNMENTS_SERVICE`) et `cost.ts`
    (`computeResourceCost` : coût par personne, **par élément terminés compris** — `done`, `counted` —, total, charge sans taux,
    taux non appliqués et pourquoi ; ni base ni horloge). **Forme à figer à l'intégration** : `ResourceCost`, `PersonCost`,
    `ItemCost`, `CostAmounts`, `RateNote`, `CostInput`, `rateContextOf`, `budgetCurrencyOf`.
  - Module serveur `src/backend/modules/resources/` : trois tables propres au poste (`resources_rates`, `resources_assignments`,
    `resources_known_people`), quatre méthodes `resources.project`, `resources.person`, `resources.setRate`, `resources.assign`.
  - Contrat `src/core/contracts/api/resources.ts`.
  - Écran `src/renderer/features/resources/` : onglet « Ressources » (ordre 32, groupe pilotage, seulement si la méthode configure la
    charge), fenêtre d'affectation, fiche ressource.
  - Guide : section « Ressources : taux, affectations et coût » (chapitre 6), avec ses limites.

  **Choix faits, à connaître**
  - *Droit du taux* : filtre du service plutôt que lecture réservée au catalogue. Les deux lectures restent accordées à toute
    lecture du groupe « Budget et charge » ; le service décide à blanc (`resources.setRate` sur l'espace) et rend `rates: null` et
    `cost: null` sinon. Pourquoi : aucun refus n'est inscrit au Journal, `presets-sans-assistant` reste vert sans y toucher, et un
    responsable limité à un projet garde les affectations et la charge. Aucun coût — par personne, par élément, total — sans ce droit.
  - *Fusion sans colonne de nom* : `people.merge` retire la personne absorbée de la liste et n'offre aucun crochet. Pour que le taux
    et les affectations suivent la personne gardée, le module garde une **empreinte tronquée du nom** (`resources_known_people.name_key`,
    condensat SHA-256, même procédé que les identifiants de `workcal_people`), jamais le nom. Les lectures résolvent sans rien
    écrire ; chaque écriture du module range les lignes sous la personne gardée (`reconcile`). À classer dans l'export anonymisé (D1).
  - *Deux taux après une fusion* : les deux lignes restent, aucune n'est appliquée ; `resources.setRate` (ou « Garder… » dans la
    fiche) en choisit un seul. Un seul taux (celui de la personne absorbée) : il vaut pour la personne gardée.
  - *Événements* : genres `resource_rate` et `resource_assignment`, déclarés `stationEventKinds` (propres au poste). Taux : qui, pour
    qui, aucun montant, `changes` vide. Affectation : parts et noms, jamais un taux ni un coût (question 7).
  - *Arrondi* : la charge d'une part est arrondie au centième, dans la charge comme dans le coût.

  **Fichiers attribués créés** : `src/core/resources/index.ts`, `src/core/resources/cost.ts`,
  `src/backend/modules/resources/{index,migrations,service}.ts`, `src/core/contracts/api/resources.ts`,
  `src/renderer/features/resources/{index.tsx,ResourcesTab.tsx,ResourceCardDialog.tsx,resources-messages.ts,resources.css}`,
  `tests/unit/bao5-{cout,ressources,charge}.test.ts`, `tests/unit-web/bao5-ecran.test.ts`,
  `tests/integration/bao5-{ressources,ia}.test.ts`, `tests/e2e/bao5-ressources.spec.ts`.

  **Fichiers partagés — ajouts seuls, aucune ligne existante modifiée sauf les fins de ligne prévues par la fiche**
  - `src/backend/modules/registry.ts` : import et `resourcesModule` après `techLogModule`.
  - `src/renderer/features/registry.ts` : import et `resourcesFeature` après `peopleFeature`.
  - `src/core/contracts/api/index.ts` : import, entrée `resources: resourcesParams` (après `assistantFill`), `& ResourcesApi` et les
    deux noms en fin des trois lignes (conflit attendu avec BAO-4 et les modules nouveaux de la vague).
  - `src/core/access/catalog.ts` : bloc « BAO-5 — début / fin » juste après `'portfolio.setCapacity'`, groupe `finance`.
  - `src/backend/modules/sync/recovery-fields.ts` : bloc BAO-5 juste après `'portfolio.setCapacity'`, deux entrées `station(...)`.
  - `tests/unit/migrations-frozen.test.ts` : empreinte de `resources.0001_init` (`fe47c645…c595`), après `people.0002_distinct`.
  - `docs/guide/06-risques-budget.md` : section nouvelle juste avant « Personnes : liste, choix et fusion confirmée ».
  - `tests/integration/f3b-garde-inventaire.test.ts` : **aucun ajout** (demande D5).

  **Passages bornés utilisés**
  - `src/core/finance/workload.ts` : paramètre facultatif `assignments` en fin de `computeWorkload` et de
    `computeWorkloadDetailed`, et une entrée par personne dans la boucle des éléments. Sans le paramètre : code d'avant, à l'identique.
  - `src/backend/modules/finance/service.ts` : `workload()` seulement (un import, lecture par la clé, passage à `computeWorkload`).
  - `src/backend/modules/access/service.ts` : `workloadOfReadItems` seulement (un import, lecture par la clé, filtre aux éléments
    lus, passage à `computeWorkload`).

  **Vérifications exécutées** (un seul vitest à la fois)
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5`, avant le premier changement : aucun chevauchement
    (deux « à examiner » déjà connus : UC-18 et UC-21 cités par plusieurs fiches).
  - Rouge d'abord, noyau : `npx vitest run tests/unit/bao5-cout.test.ts tests/unit/bao5-ressources.test.ts
    tests/unit/bao5-charge.test.ts` avant tout code → 3 fichiers en échec (modules `core/resources` absents ; charge : 4 essais
    échoués, 2 passés, par exemple « expected [ 10, undefined ] to deeply equal [ 5, 5 ] »). Les essais d'intégration, d'écran et
    de bout en bout ont été écrits après le code : leur valeur est prouvée par les mutations ci-dessous, pas par un rouge préalable.
  - Essais du chantier et gardes, à la fin : `npx vitest run` sur les sept fichiers `bao5-*` et sur `migrations-frozen`,
    `f3b-garde-inventaire`, `recovery-fields-inventory`, `presets-sans-assistant`, `access`, `connectors-portees` → 12 fichiers
    passés, 308 essais passés, 1 ignoré (ignoré d'origine de `migrations-frozen`), 0 échoué. Dont `bao5-ressources` (intégration) :
    27 passés ; `bao5-ia` : 1 passé ; `bao5-cout` 12, `bao5-ressources` (unitaire) 18, `bao5-charge` 6, `bao5-ecran` 14.
  - Mutations : **14 sur 14 tuées** — part oubliée ; unité non comparée ; deux taux d'une fusion additionnés ; devise non comparée ;
    reste oublié dans la charge ; coût rendu sans le droit (onglet) ; coût rendu sans le droit (fiche) ; éléments non filtrés par la
    lecture du compte ; montant du taux inscrit au Journal ; droit du taux toujours accordé ; affectations non passées au recalcul en
    lecture partielle ; total au-delà de 100 % accepté ; `assertWritable` retiré ; taux d'une personne retirée encore rendu.
  - Non-régression unitaire : `npx vitest run tests/unit tests/unit-web` → 853 fichiers passés, 5 en échec, 2 ignorés ; 10 558
    essais passés, 15 échoués, 72 ignorés. Les 15 échecs : 14 sans rapport avec le chantier (`one-wasm-component`,
    `one-wasm-parity`, `formats-pieces`, `formats-matrix` : le composant « ONE » en wasm n'est pas construit sur ce poste,
    `build/one/win32-x64/manifest.json` absent) ; **1 dû au chantier** : `tests/unit-web/aud-8-journal-actions.test.ts` (demande D3).
  - Non-régression d'intégration : les 241 fichiers de `tests/integration` qui touchent la charge, les personnes, les jours de
    travail, les inventaires, les portées, le fichier de projet ou l'export anonymisé (dont `finance`, `res-pers-*`, `res-pers2-*`,
    `cal-*`, `backup-anonymisation`) → 240 passés, 1 ignoré ; 3 318 essais passés, 2 échecs attendus (marqués ainsi d'origine),
    14 ignorés, 0 échoué. La suite d'intégration entière (814 fichiers) n'a pas été lancée.
  - `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d'architecture : conformes ».
  - Produit assemblé : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao5-ressources.spec.ts tests/e2e/finance.spec.ts tests/e2e/finance-capacity-unit.spec.ts
    tests/e2e/res-pers2-suite.spec.ts tests/e2e/cal-charge-jours.spec.ts` → 8 passés, 0 échoué. Les deux parcours de BAO-5 : fiche
    ouverte, taux saisi, affectation à deux personnes (110 % refusé à l'écran, puis 60 % et 40 %), charge 6 j et 4 j, coût
    2 700 €, 1 200 € et 3 900 € vus ; en équipe, un Responsable limité à un projet voit affectations et charge, ni taux ni coût, et
    l'onglet « Ressources » et la fiche n'inscrivent aucun refus. Premier passage de ce second parcours : rouge, 1 refus inscrit —
    par l'onglet « Charge » existant (`portfolio.capacities`), pas par les écrans du chantier (demande D2).
  - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5`, à la fin : « aucun chevauchement trouvé » (mêmes deux
    « à examiner » qu'au départ).
  - Branches non intégrées relues au départ (`chantier-e-risques-budget`, `p4a-budget`, `cad-p4-budget`, `rev-p4-budget`,
    `bao-4-temps-passes`, `bao-8-budget-complet`) : aucune trace de taux ni d'affectation.

  **Limites**
  - Tables propres au poste : ni fichier de projet, ni réplication ; un projet ouvert sur un autre poste n'a ni taux ni affectations.
  - La charge partagée du portefeuille ne lit pas les affectations (étape 2).
  - Renommer une personne puis la fusionner sans écriture du module entre les deux : l'empreinte gardée est celle de l'ancien nom,
    ses affectations sont dites « personne retirée de la liste » au lieu de suivre (écrit au guide). Défaire une fusion avant toute
    écriture du module : même effet pour la personne absorbée.
  - Élément sans date affecté à plusieurs personnes : deux lignes dans « Charge non planifiée » (demande D4).
  - BAO-2 : un parent chargé qui a des enfants chargés est compté deux fois dans la charge, donc dans le coût (non corrigé ici).
  - BAO-18 : dupliquer un élément ou un projet ne copie pas ses affectations.
  - Le taux n'a pas de date d'effet : le coût prévu, élément terminé compris, prend le taux actuel (question 1).
  - Le recalcul de la charge en lecture partielle ne se fait que si le compte ne lit pas tout (comportement d'avant) ; la fiche
    ressource parcourt tous les projets lus et décide élément par élément : coût en temps non mesuré sur un grand espace.
  - Export anonymisé : non couvert par la session (D1) ; l'essai est reporté à l'intégration, comme la fiche le prévoit.
  - « Rien n'est capté ni rejoué » : prouvé par les déclarations (`uncapturedMethods`, `station(...)`, tables classées « station »,
    aucune table non classée), pas par un essai à deux postes.
  - Compétences : non construites (question 3).

  **Décisions encore ouvertes** : questions 1 à 4 du moment A (réponses appliquées en attendant, inchangées) ; questions 5, 6 et 7 de
  la session ; demandes D1 à D7.

- 2026-11-19 — **Relance 1** (corrections de la relecture adverse indépendante, « à corriger » ; étape 1 seulement ; à intégrer et à
  vérifier sur le produit assemblé par l'orchestrateur).

  **UC couverts** : UC-18, en partie (inchangé). **Forme encore à figer** : `ProjectResources` a un champ de plus, `loads`
  (`PersonLoad`), ajouté avant l'intégration ; `cost.ts` n'est pas modifié.

  **Point 1 — second calcul de la charge à l'écran : fait.**
  - Contrat : `PersonLoad` et `ProjectResources.loads` (`src/core/contracts/api/resources.ts:74` et `:94`) — `personId`, `name`,
    `load`, rien d'autre (ni coût, ni taux, ni « charge sans taux », qui dirait qui a un taux).
  - Serveur : un seul calcul, celui du coût (`computeResourceCost`), fait **sans aucun taux** quand le compte n'a pas le droit ;
    seuls les trois champs sont recopiés (`src/backend/modules/resources/service.ts:198-199`, rendu `:206` ; `cost` reste `null`
    sans le droit, `:210`).
  - Écran : `personRows` recopie `loads` et ne calcule plus (`src/renderer/features/resources/resources-messages.ts:113`) ; la
    mention « hors de la liste des personnes » ne vise plus la charge sans ressource (`ResourcesTab.tsx:242`).
  - Essais : `tests/unit-web/bao5-ecran.test.ts:86` (adapté : lignes recopiées, mêmes sans les éléments ; garde de source « aucun
    produit ni arrondi dans `personRows` ») ; `tests/integration/bao5-relance1.test.ts:65` (`includeDone`, compte sans le droit des
    taux : élément terminé compté, autre écriture rattachée à sa personne, 0,33 + 0,33 = 0,66 par part, même charge que l'onglet
    « Charge » et que le lecteur des taux, aucun refus inscrit) et `:99` (nom hors liste, sans ressource, personne retirée).

  **Point 2 — taux effacé sans geste : fait.** `reconcile` n'efface plus rien (`service.ts:292` ; commentaires `:14-18` et `:270`).
  Le taux d'une personne retirée reste dans `resources_rates`, ni rendu ni appliqué. Essai `bao5-relance1.test.ts:115` (écriture par
  un Responsable limité à un projet, puis par l'Administrateur : ligne gardée, aucun événement de taux, montant jamais rendu) ;
  l'ancien essai `bao5-ressources.test.ts:368` est mis à jour. Question 5 réécrite (trois choix). Non changé : l'**empreinte** du nom
  d'une personne retirée est toujours retirée à la première écriture du module (`syncKnown`) — c'est une donnée dérivée, et la
  garder laisserait ouvert le rattachement décrit en limite.

  **Point 3 — écran à droit partiel : fait autrement que demandé, et pourquoi.** Résultat vérifié avant de corriger
  (`bao5-relance1.test.ts:171`, trois cas) : quand l'aperçu des droits dit « partial » pour `resources.project` — droits sur un
  élément, sur un type, **ou sur un autre projet seulement** — le centre des droits **refuse** l'appel avant le service
  (`FORBIDDEN`) et **inscrit un refus au Journal** ; il en va de même pour `finance.workload`. Lire sur « partiel » aurait donc
  remis le défaut de D-257 (un refus inscrit à chaque ouverture de l'onglet), y compris pour un compte sans aucun droit sur le
  projet. Le service ne filtre élément par élément que lorsque la lecture « Budget et charge » du projet est accordée : l'aperçu dit
  alors « granted » et l'écran lisait déjà (`bao5-relance1.test.ts:149`). Ce qui est fait : `readProjectResources`
  (`src/renderer/features/resources/resources-read.ts:17`) lit le droit sans trace, n'appelle que sur « oui », et distingue
  « partiel » de « non » ; l'onglet dit alors « Vos droits ne couvrent pas tout ce projet… » au lieu de « Vous n'avez pas le
  droit… » (`resources-messages.ts:22` et `:26`, `ResourcesTab.tsx:134` et `:146`). Essai d'écran
  `tests/unit-web/bao5-lecture.test.ts:36-54` (5 essais : acquis, individuel, partiel sans appel, refusé). Servir ces comptes
  demande un changement du centre : **demande D9**.

  **Point 4 — mineurs : faits.**
  - « Rien n'a changé » indépendant de l'ordre des parts (`service.ts:372`) ; essai `bao5-relance1.test.ts:187`.
  - `person` écarte la corbeille et les archives (`service.ts:227`) ; essai `bao5-relance1.test.ts:204`. *Interprétation de la
    session* : la consigne est lue comme « doit écarter » ; un projet **clos** reste dans la fiche.
  - Limites écrites au guide (`docs/guide/06-risques-budget.md:140-147`) : taux d'une personne retirée gardé sans écran pour
    l'effacer ; nom d'une personne retirée repris comme autre écriture d'une autre personne avant toute saisie (ses affectations et
    son taux suivent alors cette personne) ; arrondi par part ; onglet non lu en droit partiel. La phrase « puis il est effacé » du
    guide est retirée.

  **Point 5 — suites jouées et essai à deux postes : fait.** `tests/integration/bao5-deux-postes.test.ts:58` (deux postes et un
  point réels) : les trois écritures du module restent « local / declared » au journal du poste A (jamais en attente d'envoi, aucun
  numéro du point), rien n'est reçu ni écrit au point ni sur le poste N (aucune ligne, aucun événement), l'élément, lui, est
  répliqué, et N lit la charge du champ « personne ». **Trouvé par cet essai** : le journal local du poste garde les paramètres,
  donc le montant du taux, en clair (`sync_ops.params`) — **demande D8**, essai « échec attendu » `bao5-relance1.test.ts:228`.

  **Fichiers modifiés** (tous attribués, sauf le guide, section du chantier seulement) : `src/core/contracts/api/resources.ts`,
  `src/backend/modules/resources/service.ts`, `src/renderer/features/resources/{ResourcesTab.tsx,resources-messages.ts}`,
  `src/renderer/features/resources/resources-read.ts` (nouveau), `tests/integration/bao5-relance1.test.ts`,
  `tests/integration/bao5-deux-postes.test.ts`, `tests/unit-web/bao5-lecture.test.ts` (nouveaux),
  `tests/integration/bao5-ressources.test.ts`, `tests/unit-web/bao5-ecran.test.ts`, `docs/guide/06-risques-budget.md`, cette fiche.
  Non touchés, comme demandé : D1, D2, D3, D4, registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`, `.github/`.

  **Commandes exécutées et décomptes recopiés de la sortie** (un seul vitest à la fois ; dépendances réinstallées par `npm ci`,
  le conteneur n'en avait aucune)
  - Début : `npm run typecheck` → sans erreur ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` →
    « Verdict : aucun chevauchement trouvé ».
  - Rouge d'abord, intégration : `npx vitest run tests/integration/bao5-relance1.test.ts` avant toute correction →
    « Test Files 1 failed (1) ; Tests 6 failed | 3 passed (9) ». Les 6 rouges : les deux essais du point 1 et celui du point 3
    « granted » (`expected undefined to deeply equal […]` : `loads` absent), le point 2 (`expected [ {…} ] to deeply equal
    [ {…}, {…} ]` : ligne du taux effacée), l'ordre des parts (lignes réécrites), la fiche (`expected [ 'Alpha', 'Delta', 'Gamma' ]
    to deeply equal [ 'Alpha', 'Delta' ]`). Les 3 verts : les faits du centre des droits sur « partial », qui ne dépendent pas du
    chantier.
  - Rouge d'abord, écran : `npx vitest run tests/unit-web/bao5-ecran.test.ts tests/unit-web/bao5-lecture.test.ts` →
    « Test Files 2 failed (2) ; Tests no tests » (module `resources-read` absent).
  - Exploration des droits (essai jetable, non gardé) : pour les comptes « objet », « type » et « groupes au type »,
    `resources.project : aperçu projet=partial … appel=refus FORBIDDEN refus inscrits=1` ; pour « groupe finance sur l'espace +
    objet », `aperçu projet=granted … appel=servi refus inscrits=0`.
  - Vert, essais du chantier après correction : les huit fichiers `bao5-*` d'alors → « Test Files 8 passed (8) ; Tests 92 passed
    (92) ».
  - Essai à deux postes : premier passage rouge sur l'attendu « aucune ligne `resources.*` dans `sync_ops` » (3 lignes
    « local / declared » : fait relevé, attendu corrigé, demande D8) ; puis `npx vitest run
    tests/integration/bao5-deux-postes.test.ts tests/integration/bao5-relance1.test.ts` → « Test Files 2 passed (2) ; Tests 10
    passed | 1 expected fail (11) ».
  - Mutations, **3 sur 3 tuées**, sources restaurées ensuite : `uncapturedMethods` vidé → essai à deux postes « 1 failed » ;
    lecture sur « partial » → `bao5-lecture` « 1 failed | 4 passed (5) » ; `loads` rendu avec les champs du coût →
    `bao5-relance1` « 3 failed | 6 passed | 1 expected fail (10) ».
  - Produit assemblé : `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao5-ressources.spec.ts` → « 2 passed (6.7s) ». Aucun parcours e2e ne couvre un compte à droit partiel (il n'ouvre
    pas la page du projet).
  - Les 34 fichiers des suites demandées, en un seul vitest (`api-guard`, `module-hooks`, `sec-d2-objets-schema`,
    `sync-portees-declarees`, `sync-portees-coordination`, `sync-historique-poste`, `sync-realign`, `sync-etat-reduit`,
    `sync-etat-reduit-fichiers-objets`, `sync-join-reduit`, `sync-station-lecture-seule`, `sync-station-retraits-asynchrones`,
    `sync-station-verrou`, `sync-station-verrou-suites`, `backup`, `backup-restore-dossier-cree`, `backup-restore-lecture-seule`,
    `access` (unitaire et intégration), `access-precisions-m`, `access-ui-precisions`, `access-review-m2`, `-m2r1`, `-r1`, `-r2`,
    `-r3`, `access-service-writes`, `sm05-journal-technique` (unitaire et intégration), `secrets-context`, `pil-voir-tout`,
    `partage-projet` (unitaire et intégration), `partage-projet-deux-postes`) → « Test Files 34 passed (34) ; Tests 277 passed
    (277) ».
  - Fin, essais du chantier et gardes : les dix fichiers `bao5-*`, `migrations-frozen`, `f3b-garde-inventaire`,
    `recovery-fields-inventory`, `presets-sans-assistant`, `connectors-portees`, `finance*`, `res-pers*`, `backup-anonymisation*`,
    `aud-8-journal-actions` → « Test Files 1 failed | 20 passed (21) ; Tests 1 failed | 355 passed | 1 expected fail | 1 skipped
    (358) ». Le seul rouge : `aud-8-journal-actions` (demande D3, à l'orchestrateur, inchangé). L'échec attendu : D8. L'ignoré :
    celui d'origine de `migrations-frozen`.
  - Fin : `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` → « Verdict : aucun chevauchement trouvé » (2 « à
    examiner », les mêmes).
  - Non rejoués à cette relance : la suite unitaire entière et la suite d'intégration entière.

  **Limites ajoutées** : taux d'une personne retirée gardé sans moyen de l'effacer (question 5) ; rattachement possible à une autre
  personne si le nom d'une personne retirée devient son autre écriture avant toute écriture du module ; arrondi par part ; onglet
  non lu en droit partiel (D9) ; montant du taux gardé au journal local du poste (D8).

  **Décisions encore ouvertes** : questions 1 à 7 (la 5 réécrite) ; demandes D1 à D9.
- 2026-11-20 — **Demande reçue** recopiée par la coordination (P-9, relances D-264/D-265) : section « Demandes reçues ». *(Orchestrateur, moment A, D-265, après relecture.)*
- 2026-11-22 — **Étape 2 (relance D-267) livrée sur la branche `claude/bao-5-ressources`** (départ `0e4d750c` ; à intégrer et à
  vérifier sur le produit assemblé par l'orchestrateur).

  **UC couverts** : UC-21 (charge partagée : affectations et restes à faire), UC-18 (coût total et coût restant). Aucun UC clos.

  **Fait, point par point**
  1. *Affectations dans la charge partagée* : `WorkloadProjectInput` reçoit deux champs facultatifs, `assignments` et `remaining`
     (`src/core/portfolio/workload.ts`) ; ils sont passés à la règle de l'onglet « Charge » (`computeWorkloadDetailed`, 7ᵉ et 8ᵉ
     arguments). Sans eux : résultat d'avant.
  2. *Restes à faire (D15 de BAO-4)* : comptés avec le jour du serveur déjà reçu (`asOf`) ; les deux phrases sont mises d'accord
     (l'ancienne « ne sont pas repris ici » et « le portefeuille sa charge saisie » ont disparu ; la fin « avant le … est compté « non
     planifié », comme dans l’onglet « Charge » du projet » est gardée mot pour mot).
  3. *Module* (`portfolio/service.ts`, `workload()` seulement, plus deux lignes d'import) : lecture par les clés
     `RESOURCE_ASSIGNMENTS_SERVICE` et `TIMESHEETS_REMAINING_SERVICE`. Projet vu en entier (`whole`) : sans filtre. Projet vu en partie :
     seules les affectations et les seuls restes des éléments lus.
  4. *Recalcul en lecture partielle* (`access/service.ts`, `sharedWorkloadOfReadItems` seulement) : mêmes lectures ; projet lu en
     partie : filtrées aux éléments lus (`reads.item`) ; projet lu en entier : sans filtre. Aucun droit changé, aucun import ajouté.
  5. *R-a3* (`src/core/resources/cost.ts`) : `total` et les montants par personne comptent les terminés ; `remaining` (projet et
     personne) ne compte que les non terminés ; `includeDone` n'est plus lu ; phrase des totaux réécrite. Écran du chantier
     (`ResourcesTab.tsx`) : « Coût total : … éléments terminés compris » et une ligne « Coût restant » ; un élément terminé est dit
     « hors du coût restant ».

  **Preuve du niveau 3 (compte à lecture partielle)** — `tests/integration/bao5-etape2.test.ts`
  - *Rien de plus qu'avant* : sans affectation ni reste, la réponse du compte est la charge saisie des seuls éléments lus — essai
    **vert avant le code et vert après**. Avec affectations et restes : ni « Secret », ni son identifiant, ni sa référence, ni « Zoé »
    (personne qui n'apparaît que par une part de l'élément non lu) dans la réponse ; aucun refus inscrit.
  - *Entrées du calcul observées* (le vrai `computeSharedWorkload`, enveloppé, aucune réponse simulée) : dans l'appel du module comme
    dans le recalcul, le projet lu en partie ne reçoit que ses éléments lus, leurs seules affectations et leurs seuls restes.
  - *Même répartition qu'un lecteur complet* : la réponse du compte est **égale en entier** à celle de l'Administrateur une fois
    l'élément caché supprimé ; et, par projet, ses totaux sont ceux de son onglet « Charge ».
  - *Projet lu en entier à côté d'un projet lu en partie* : Beta garde ses parts et son reste (0,5 j et 0,5 j).

  **Fichiers modifiés**
  - Passages bornés : `src/core/portfolio/workload.ts` ; `src/backend/modules/portfolio/service.ts` (`workload()` et deux imports) ;
    `src/backend/modules/access/service.ts` (`sharedWorkloadOfReadItems`).
  - Fichiers du chantier : `src/core/resources/cost.ts`, `src/renderer/features/resources/ResourcesTab.tsx`,
    `tests/unit/bao5-etape2.test.ts` et `tests/integration/bao5-etape2.test.ts` (nouveaux), `tests/unit/bao5-cout.test.ts`,
    `tests/integration/bao5-ressources.test.ts`, `tests/unit-web/bao5-ecran.test.ts`, `tests/e2e/bao5-ressources.spec.ts` (attendus
    de R-a3 ; l'e2e va aussi à la charge partagée), cette fiche.
  - Non touchés : guide 06, `docs/CONTRACTS.md`, DECISIONS, STATUS, registre, `.github/`, essais des autres chantiers.

  **Commandes et résultats** (un seul vitest à la fois ; `npm ci` d'abord, le conteneur n'avait aucune dépendance)
  - Rouge d'abord, avant tout code : `npx vitest run tests/unit/bao5-etape2.test.ts` → « Test Files 1 failed (1) ; Tests 8 failed
    (8) » (par exemple « expected 10 to be 6 », « expected 18 to be 6 », `remaining` absent du coût) ;
    `npx vitest run tests/integration/bao5-etape2.test.ts` → « Tests 3 failed | 1 passed (4) » (« expected [ [ 'Marie Durand', 14, … ] ] » ;
    le vert est l'essai « rien de plus qu'avant »).
  - Vert : `npx vitest run tests/unit/bao5-*.test.ts tests/unit-web/bao5-* tests/integration/bao5-*.test.ts` → « Test Files 11 passed
    (11) ; Tests 105 passed | 1 expected fail (106) » (l'échec attendu est celui de D8).
  - Mutations, **12 sur 12 tuées**, sources restaurées (`git status` vide) : (1) affectations non filtrées dans
    `sharedWorkloadOfReadItems` ; (1 b) restes non filtrés au même endroit ; (2) restes non passés à l'appel ; (2 b) affectations non
    passées ; (3) `includeDone` rétabli dans `cost.ts` ; (3 b) terminés comptés dans le coût restant ; (4) phrase non changée ;
    (5) projet lu en entier recalculé sans affectations ni restes ; (6) et (6 b) affectations, puis restes, non filtrés dans
    `portfolio.workload` ; (7) restes non lus par le module ; (8) éléments non filtrés au recalcul (témoin : la fuite est vue).
    Les mutations (1), (1 b), (6) et (6 b) ne changent pas la réponse (le calcul ne lit une part ou un reste que pour un élément
    reçu) : elles sont tuées par l'essai des **entrées du calcul**, pas par une fuite visible.
  - Suites rejouées (67 fichiers : `acces-fuites-charge-colonnes`, `bao4-*`, `bao5-*`, `cal-charge-*`, `cal-l-integration`,
    `finance*`, `portfolio*` dont `portfolio-bench` et `portfolio-perf`, `res-pers*`, `sec2a-portefeuille-totaux`,
    `sync-capacites-equipe`, unitaires et écrans associés, `aud-8-journal-actions`) → « Test Files 2 failed | 64 passed | 1 skipped
    (67) ; Tests 2 failed | 678 passed | 2 expected fail | 7 skipped (689) ». **Les 2 rouges** : les deux lignes de BAO-4 qui
    attendent l'ancienne phrase (demande D10) ; rien d'autre.
  - `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` → « Verdict : aucun chevauchement trouvé ».
  - Produit assemblé : `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao5-ressources.spec.ts tests/e2e/portfolio.spec.ts tests/e2e/bao-16-portefeuille.spec.ts tests/e2e/bao4-temps.spec.ts
    tests/e2e/res-pers2-suite.spec.ts tests/e2e/cal-charge-jours.spec.ts` → « 10 passed (46.8s) ». Parcours de l'étape 2 : élément
    affecté 60 % et 40 %, onglet « Charge » 6 j et 4 j, puis **Portefeuille, « Charge partagée » : 6 j et 4 j** ; ligne « Coût
    restant » vue. Aucun parcours e2e avec un compte à lecture partielle (preuve par l'essai d'intégration).
  - Non rejouées : la suite unitaire entière et la suite d'intégration entière.

  **Texte pour `docs/CONTRACTS.md` § 8 (ORCH l'inscrit)**
  > 2026-11-22 | `src/core/portfolio/workload.ts` (`WorkloadProjectInput.assignments` et `.remaining`, facultatifs : affectations et
  > restes à faire d'un projet, passés à la règle de l'onglet « Charge » ; absents : inchangé) ; `src/core/resources/cost.ts`
  > (`ResourceCost.remaining` et `PersonCost.remaining` ajoutés ; `total` et les montants par personne comptent les éléments
  > terminés ; `ItemCost.counted` toujours vrai ; `includeDone` sans effet) | BAO-5 étape 2 (D-267, CH-158 ; R-a3, D15 de BAO-4).

  **Texte du guide 06** : le paragraphe « Charge partagée du portefeuille » écrit plus haut par la coordination convient tel quel
  (vérifié contre le code). Deux autres lignes du guide sont à corriger : demande D11.

  **Limites**
  - Sans le jour du serveur, `computeSharedWorkload` n'applique aucun reste (les deux services le passent toujours).
  - Restes illisibles (source `null`) : le portefeuille garde la règle du retard sans reste ; l'onglet « Charge » perd alors aussi la
    règle du retard. Écart d'avant (BAO-4, relance 6), non changé ici.
  - Le portefeuille lit, par projet vu, une fois les affectations et une fois les restes (et encore au recalcul en lecture
    partielle) : coût en temps non mesuré sur un grand espace (`portfolio-bench` et `portfolio-perf` passent).
  - Onglet « Ressources » : la charge et le coût par personne comptent maintenant les terminés pour toute méthode (question 8).
  - Affectations et temps restent propres au poste : la charge partagée d'un autre poste ne les a pas.

  **Décisions encore ouvertes** : questions 1 à 8 ; demandes D1 à D12 (D3 paraît traitée : `aud-8-journal-actions` passe).
- 2026-11-22 — **Poussée de l'étape 2** : la branche distante portait encore les trois commits de l'étape 1 et de la relance 1
  (`ef5f798`, `ff2d9ed`, `5b3d795`), intégrés depuis dans `claude/scr-integration` sous une autre forme. Poussée refusée, puis
  fusion sans forcer ni réécrire l'historique, en gardant le contenu local (`243e9c6` ; arbre vérifié identique avant et après ;
  les 33 fichiers de ces commits existent ici dans leur version intégrée). À l'intégration : le contenu de l'étape 2 est dans
  `5c3dad4` et `c4b5ae2`.
- 2026-11-22 — **Étape 2, relance 1 : réserve R1 de la relecture de niveau 3** (départ `c54ff5e6` ; à intégrer et à vérifier sur le
  produit assemblé par l'orchestrateur).

  **UC couverts** : UC-21 (charge partagée), en partie ; aucun UC clos.

  **Décision appliquée** (D-267, question 6 ; choix prudent de la coordination) : sans « Budget et charge » (`resources.project`) sur
  un projet, la charge partagée n'utilise pas les affectations de ce projet. Sa charge va en entier à la personne du champ, comme
  avant l'étape 2 ; ni nom ni part d'une personne affectée n'apparaît. Chaque projet suit sa règle.

  **Constat rejoué avant de corriger** : rôle sur mesure `projects` + `items` + `portfolio` ; `resources.project` et
  `finance.workload` refusés (`FORBIDDEN`) ; la charge partagée rendait pourtant les parts et « Zoé Cachée ».

  **Fait**
  - `src/backend/modules/portfolio/service.ts`, `workload()` seulement : les affectations sont lues par
    `forProjectIfReadable` (au lieu de `forProject`) ; un commentaire.
  - `src/backend/modules/access/service.ts`, `sharedWorkloadOfReadItems` seulement : la décision `resources.project` du compte
    (`decideFor`, l'aide du fichier) choisit entre les affectations du projet et aucune, pour un projet lu en entier comme pour un
    projet lu en partie. Aucun import ajouté, aucun droit changé.
  - Aide de droits, **sans seconde implémentation** : la décision à blanc est celle du module `resources` (`may`,
    `src/backend/modules/resources/service.ts`, déjà là depuis l'étape 1 ; même décision que `timesheets/service.ts` l. 86 et 363 :
    `resources.project` sur le projet, sans trace). Le décideur du portefeuille (`portfolio/reads.ts`, hors de mes passages) ne
    connaît que trois lectures : je n'y ai pas touché. La source des affectations, qui est à ce chantier, reçoit donc une lecture de
    plus : `ResourceAssignmentsSource.forProjectIfReadable` (`src/core/resources/index.ts`), servie par
    `readableWorkloadAssignments` (`resources/service.ts`, inscrite dans `resources/index.ts`). `forProject` est inchangé
    (`finance.workload`, `timesheets` et le recalcul d'`access` le lisent toujours).
  - **Reste à faire : gardé tel quel.** Il était déjà lisible par `timesheets.summary` ; il compte toujours, à la personne du champ
    (essai dédié).

  **Fichiers modifiés** : les deux passages bornés ci-dessus ; fichiers du chantier `src/core/resources/index.ts`,
  `src/backend/modules/resources/service.ts`, `src/backend/modules/resources/index.ts` ; essai nouveau
  `tests/integration/bao5-etape2-droit.test.ts` ; cette fiche. Non touchés : `portfolio/reads.ts`, guide, `docs/CONTRACTS.md`,
  DECISIONS, STATUS, registre, `.github/`, essais de BAO-4.

  **Essais** (`tests/integration/bao5-etape2-droit.test.ts`, 7 essais, vrai serveur, entrées du calcul observées)
  1. rôle sur mesure sans le droit : Marie 14 (Alpha), Paul 5 (Beta) ; pas de « Zoé » ; aucune affectation dans les entrées du
     calcul ; aucun refus inscrit ;
  2. oracle : l'Administrateur change les parts (Alpha et Beta), la réponse du compte reste égale en entier ; elle est aussi égale à
     celle de l'Administrateur une fois toutes les affectations retirées ;
  3. compte avec « Budget et charge » : parts gardées (Marie 9, Paul 8, Zoé 2) ;
  4. deux projets, le droit sur Beta seul : Alpha sans part (Marie 14), Beta par part ; changer Alpha ne change rien, changer Beta
     change la réponse ;
  5. recalcul d'`access`, Alpha lu en partie sans le droit et Beta lu en entier avec le droit : Alpha sans part, Beta par part ;
     mêmes entrées dans le module et dans le recalcul ; oracle sur Alpha ;
  6. recalcul d'`access`, Alpha lu en entier sans le droit et Beta lu en partie sans le droit : aucune part ; oracle ;
  7. reste réestimé sans le droit : il compte (Marie 13), sans part.

  **Commandes et résultats** (un seul vitest à la fois ; `npm ci` d'abord, le conteneur n'avait aucune dépendance)
  - Rouge d'abord : `npx vitest run tests/integration/bao5-etape2-droit.test.ts` avant le code → « Tests 6 failed | 1 passed (7) »
    (le vert est l'essai 3 ; par exemple, essai 7 : attendu Marie 13, reçu Marie 8,5, Paul 8 et « Zoé Cachée » 1,5).
  - Vert après : même commande → « Test Files 1 passed (1) ; Tests 7 passed (7) ».
  - **Même résultat que sur `0e4d750c`** : le même fichier, joué sur un arbre de travail à `0e4d750c` → « Tests 4 failed | 3 passed
    (7) ». Les 3 verts sont les essais 1, 2 et 6 (compte sans le droit, sans reste) : mêmes nombres qu'avant l'étape 2. Les 4 rouges
    sont ceux qui attendent une part ou un reste (essais 3, 4, 5 et 7), que `0e4d750c` n'avait pas.
  - Mutations, **8 sur 8 tuées**, sources restaurées (`git status` vide) : (M1) droit ignoré dans `portfolio/service.ts`
    (`forProject`) → 6 rouges ; (M2) droit ignoré dans `access/service.ts` (décision remplacée par « oui ») → 2 rouges ; (M3)
    `access`, projet lu en entier servi sans la décision → 1 rouge ; (M4) `access`, projet lu en partie servi sans la décision → 2
    rouges ; (M5) module `resources`, décision ignorée → 6 rouges ; (M6) module `resources`, décision sur l'espace au lieu du
    projet → 2 rouges ; (M7) `access`, décision sur l'espace au lieu du projet → 1 rouge ; (M8) excès inverse, affectations retirées
    à tous → 3 rouges.
  - `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. » ;
    `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` → « Verdict : aucun chevauchement trouvé ».
  - Suites rejouées en un passage : `npx vitest run bao5- /portfolio res-pers cal-charge /access /acces- bao4- garde` →
    « Test Files 2 failed | 141 passed | 1 skipped (144) ; Tests 2 failed | 1333 passed | 1 expected fail | 6 skipped (1342) ».
    **Les 2 rouges** sont ceux de la demande D10 (`tests/integration/bao4-charge.test.ts` et
    `tests/unit/bao4-charge-reste.test.ts`, ancienne phrase du portefeuille), non touchés ; l'échec attendu est celui de D8.
  - Produit assemblé : `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao5-ressources.spec.ts tests/e2e/portfolio.spec.ts tests/e2e/res-pers2-suite.spec.ts` → « 5 passed (24.5s) ».
  - Non rejouées : la suite unitaire entière et la suite d'intégration entière.

  **Texte pour `docs/CONTRACTS.md` § 8 (ORCH l'inscrit)**
  > 2026-11-22 | `src/core/resources/index.ts` (`ResourceAssignmentsSource.forProjectIfReadable` ajoutée : les affectations du
  > projet seulement si le compte de l'appel lit `resources.project` sur ce projet, sinon aucune ; `forProject` inchangé) | BAO-5
  > étape 2, relance 1 (D-267, question 6 ; réserve R1).

  **Phrase proposée pour le guide 06** (à ajouter au paragraphe « Charge partagée du portefeuille » ; ORCH la place) :
  > Les parts d'affectation d'un projet n'y sont comptées que pour un compte qui lit « Budget et charge » de ce projet ; sinon la
  > charge de l'élément va en entier à la personne de son champ.

  **Limites**
  - Deux comptes peuvent donc lire deux répartitions différentes de la même charge partagée (avec ou sans le droit) ; l'écran ne
    le dit pas. Le total par projet reste le même, sauf arrondi par part.
  - Aucun parcours e2e avec le rôle sur mesure : preuve par l'essai d'intégration contre le vrai serveur.
  - Un essai qui fabrique sa propre source d'affectations doit fournir la lecture nouvelle (aucun dans l'arbre : `typecheck` passe).
  - Les deux essais de BAO-4 restent rouges jusqu'à l'intégration (D10, à la coordination).

  **Décisions encore ouvertes** : questions 1 à 8 ; demandes D1 à D12, inchangées. Aucune demande nouvelle.

- 2026-11-27 — **S1-D1, partie 1 : lecteur interne des taux et son consommateur, livrés sur la branche `claude/bao-5-lecteur-taux`**
  (partie de `a851eeaa8`, tête de `claude/orch-sauvegarde`). **UC** : UC-15, UC-18 ; **aucun UC clos** (intégration et vérification
  sur le produit assemblé : orchestrateur). Consigne appliquée dans l'ordre décisions de la coordination → corrections de la relecture
  → texte (correction 1 retenue : aucun changement de règle pour les temps).
  - **Fait** (vérifié) :
    1. `src/core/resources/index.ts` l. 67-83 : contrat du lancement, juste après `NO_ASSIGNMENTS_SOURCE`, avec le commentaire de la
       correction 2 (`resolvePerson` : personne de la liste d'aujourd'hui → elle-même, sinon `null`).
    2. `src/backend/modules/resources/index.ts` : inscription dans `onSessionOpen` (l. 45), à côté de `RESOURCE_ASSIGNMENTS_SERVICE` ;
       commentaire du module (l. 10-12) et de `onSessionOpen` : lecteur interne, sans droit.
    3. `src/backend/modules/resources/service.ts` : `storedRates()` (l. 167-183) réemploie `resolver(this.directory())` **pour les
       taux seulement**, par `ratesByPerson` (donc `rateRows`) ; aucune décision d'accès, aucun refus, aucun événement, aucune
       écriture ; toute erreur → `null`. Mise à plat des taux sortie en `storedOf` (l. 118-121), employée aussi par `costOf` (la
       même ligne y était : une seule écriture, CH-12).
    4. Passage CH-271, `src/backend/modules/timesheets/service.ts` : l. 46 (import `NO_RATES_SOURCE`, `RESOURCE_RATES_SERVICE`,
       `type ResourceRatesSource` ; `type StoredRate` retiré), l. 168-179 (constante privée, interface et repli retirés), l. 321-324
       devenues l. 309-311 (`.stored()` rend la vue ; `rates` et `resolvePerson` pris dans la vue ; `listed` retiré). Rien d'autre.
    5. Ni contrat d'API, ni `access/**`, ni catalogue, ni écran.
  - **Comportement** : aucun changement de règle pour les temps (correction 1) : un temps resté sous l'identifiant d'une personne
    absorbée (projet clos ou archivé, D4 point 3) reste sans taux, comme celui d'une personne retirée ; la vue de `resolvePerson` rend
    la même chose que l'ancienne liste de BAO-4. Les taux sont rangés sous la personne d'aujourd'hui (clé de `ratesByPerson`).
  - **Essais** : `tests/integration/bao5-lecteur-taux.test.ts` (neuf, 5 essais : inscrit et retrouvé, sans module → `NO_RATES_SOURCE` ;
    Claire absorbée : son taux vise Paul, lu **avant** toute écriture de BAO-5 qui suit la fusion, la ligne étant vérifiée encore sous
    Claire ; personne retirée : aucun taux, la ligne reste ; aucun refus ni événement sous un compte observateur limité à un projet,
    même vue seul et en équipe ; table renommée → `null`). `tests/integration/bao4-realise-valorise.test.ts` : **attentes changées
    volontairement** — ancien : faux lecteur sous `RATES_KEY` (l. 24, 36-38), rempli par `resources.project` ; nouveau : le vrai
    lecteur, `readRates` gardé pour le seul calcul de référence ; ancien l. 211-216 « aucun lecteur des taux inscrit » → nouveau
    « application sans module `resources` : `null` » (`BACKEND_MODULES.filter((m) => m.id !== 'resources')`). **Ajouts** (4) : vrai
    lecteur, Paul 500 € par j × 2 j → 1 000 € ; personne retirée : temps sans taux, avec le vrai lecteur **et** avec le vrai lecteur
    enveloppé qui ajoute un taux sous l'identifiant retiré ; projet à la corbeille → `null` ; projet clôturé avant la fusion : le temps
    de Claire sans taux (`unratedQuantity` 1), avant et après une écriture de BAO-5 (taux d'Hugo), Paul à 1 000 €.
  - **Écart au texte de la correction 5, dit ici** : « Claire et Paul avec un taux » donne à Paul **deux** taux après la fusion
    (`chooseRate` : aucun appliqué) ; ses temps seraient sans taux et la mutation « vue par l'empreinte » survivrait. L'essai donne donc
    à Claire une **affectation** (empreinte connue de BAO-5) sans taux, et à Paul seul un taux de 500 €.
  - **Commandes et sorties réelles** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` au début : « Verdict : aucun chevauchement trouvé » (à
      examiner : `FICHIER_HORS_ATTRIBUTION` et `FICHIER_PARTAGE` pour `timesheets/service.ts`, passage CH-271 ; `UC_PARTAGE` UC-18 et
      UC-21, connus).
    - Rouge : `npx vitest run tests/integration/bao5-lecteur-taux.test.ts tests/integration/bao4-realise-valorise.test.ts` avant le
      code → code 1, « Tests 15 failed | 4 passed (19) » (passent déjà : les trois essais « `null` » sans source et la corbeille,
      qui rendaient `null` faute de lecteur ; premier échec : « expected undefined not to be undefined », `NO_RATES_SOURCE` absent).
    - Vert : même commande → code 0, « Tests 19 passed (19) ».
    - Mutations (fichier copié, muté, rejoué, rétabli, `cmp` vérifié ; une à la fois), toutes tuées : M1 lecteur non inscrit →
      14 échecs ; M2 résolution des taux remplacée par l'identité → 2 (« Claire absorbée », « personne retirée ») ; M3 personne
      retirée gardée sous son identifiant → 1 (« personne retirée ») ; M4 `resolvePerson` de la vue par l'empreinte (`resolver`) →
      2 (« Claire absorbée », « projet clôturé avant la fusion ») ; M5 S1 qui ignore `resolvePerson` (identité) → 1 (« personne
      retirée… même si un lecteur rendait un taux », lecteur enveloppé). **Limite de M5** : avec le vrai lecteur seul, M5 est
      équivalente (les clés des taux sont toujours des personnes de la liste) ; seule l'enveloppe la distingue.
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
    - Rejeu : `npx vitest run tests/unit/bao4- tests/integration/bao4- tests/unit-web/bao4- tests/unit/bao5- tests/integration/bao5-
      tests/unit-web/bao5- tests/unit/res-pers tests/integration/res-pers tests/unit-web/res-pers` → code 0, « Test Files 50 passed
      (50) », « Tests 519 passed | 1 expected fail (520) » (l'échec attendu : D8). `npx vitest run tests/integration/sav-anon-vague.test.ts
      tests/integration/sav-anon-inventaire.test.ts` (lisent `resources_rates`) → « Tests 16 passed (16) ».
  - **Limites** : (1) la source arrondit jour par jour (relecture S1, m3) : BAO-24 devra sommer les jours ou accepter un écart au
    centime ; (2) le lecteur rend les taux d'aujourd'hui (question 1) : le réalisé valorisé d'un projet clos change si un taux change ;
    (3) propre au poste comme le module : un projet ouvert sur un autre poste n'a aucun taux, donc tous ses temps « sans taux » ;
    (4) aucun e2e joué (aucun écran ni méthode touchés), aucun essai sous Windows, suites complètes non jouées.
  - **Ligne proposée pour le journal des contrats (`docs/CONTRACTS.md`, ORCH l'inscrit)** :
    > 2026-11-27 | `src/core/resources/index.ts` (ajout : `RESOURCE_RATES_SERVICE`, `StoredRatesView`, `ResourceRatesSource`,
    > `NO_RATES_SOURCE` — lecteur interne des taux enregistrés, sans droit, inscrit par `resources` ; consommateur : source S1 de
    > BAO-4) | BAO-5, S1-D1 (D-274).
  - **Demandes** : aucune nouvelle. **Questions au propriétaire** : aucune.
- 2026-11-27 — **S1-D1, partie 2 : `reconcile` ne réécrit plus les affectations d'une personne absorbée dans un projet qui ne se
  modifie plus** (décision de la coordination, cas rare au plus prudent ; même branche, commit à part). **UC** : UC-18 ; aucun UC clos.
  Numéros de ligne de cette entrée : après la partie 2 (ceux de l'entrée précédente : après la partie 1).
  - **Fait** (`src/backend/modules/resources/service.ts`, seul fichier de code) :
    1. `modifiable(projectId)` (l. 132-139) : clôturé, archivé, à la corbeille ou introuvable → non, par `projectWriteRefusal`, la règle
       d'`assertWritable` (aide commune réemployée, CH-12 ; c'est aussi celle du port de la fusion des temps, `mergeableProjects`).
       Lecture seule, sans erreur.
    2. `reconcile` (l. 320 et s.) : une affectation d'une personne hors liste dans un projet non modifiable est sautée (l. 326-328,
       un appel par projet) ; elle reste sous l'identifiant absorbé. Taux et empreintes : inchangés.
    3. **[Levé par la relance 1, option (b) : lecture retirée, `partsOf` revient à `resolve`.]** **Lecture correspondante, ajoutée pour tenir la décision** (« comptées « personne retirée de la liste » ») : `partsOf`
       (l. 141-153) résout, dans un projet non modifiable, une personne de la liste vers elle-même et toute autre vers `null`. Sans
       cela, l'empreinte de Claire (gardée par `syncKnown` puisque son affectation reste) aurait continué de ranger sa part sous Paul
       à l'écran, dans la charge et dans le coût, avant comme après les écritures. Effet : onglet « Ressources », charge
       (`RESOURCE_ASSIGNMENTS_SERVICE`) et fiche ressource d'un projet clos comptent cette part « personne retirée », comme les temps.
  - **Essai** (rouge d'abord) : `tests/integration/bao5-lecteur-taux.test.ts`, describe « partie 2 » : Alpha actif, Beta clôturé,
    Gamma archivé, Delta à la corbeille ; Claire 40 % et Paul 30 % sur un élément de chacun ; fusion Paul ← Claire ; lecture de Beta,
    puis taux d'Hugo (écriture de BAO-5), puis une affectation dans Alpha : Alpha → Paul 70 % ; Beta, Gamma, Delta → lignes de Claire
    et Paul inchangées ; Beta lu : parts `[Paul 30, (retirée) 40]`, charge `[Paul 6, sans personne 4]`, avant et après.
  - **Commandes et sorties réelles** :
    - Rouge : `npx vitest run tests/integration/bao5-lecteur-taux.test.ts` → code 1, « Tests 1 failed | 5 passed (6) » (« expected
      [ [ [ …(3) ] ] ] to deeply equal [ [ [ null, null, 40 ], … ] ] » : la part de Claire lue sous Paul). Après le code, un échec
      de l'essai lui-même (ordre des parts : `resolveParts` met la part retirée en dernier), attendu corrigé, code non touché.
    - Vert : même commande → code 0, « Tests 6 passed (6) ».
    - Mutations, une à la fois, fichier rétabli (`cmp`) : P1 garde de `reconcile` retirée → 1 échec (lignes de Beta, Gamma, Delta
      réécrites sous Paul) ; P2 lecture par l'empreinte dans un projet non modifiable (`own = resolve`) → 1 échec (part lue sous
      Paul). Toutes deux tuées.
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
    - Rejeu : `npx vitest run tests/unit/bao4- tests/integration/bao4- tests/unit-web/bao4- tests/unit/bao5- tests/integration/bao5-
      tests/unit-web/bao5- tests/unit/res-pers tests/integration/res-pers tests/unit-web/res-pers /portfolio cal-charge sav-anon` →
      code 0, « Test Files 79 passed | 1 skipped (80) », « Tests 794 passed | 1 expected fail | 6 skipped (801) ».
    - `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao5-ressources.spec.ts tests/e2e/bao4-fusion.spec.ts` → « 3 passed (18.2s) ».
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5` à la fin : « Verdict : aucun chevauchement trouvé »
      (mêmes quatre notes à examiner qu'au début).
  - **Choix prudents dits ici** : (a) la garde est `projectWriteRefusal`, sans la garde d'un projet prêté (`assertLentConfirmed`
    demande une confirmation de la personne, sans objet dans `reconcile`) : un projet prêté actif reste réconcilié, comme ses temps ;
    (b) la lecture « personne retirée » ne vaut que pour un projet non modifiable. **(b) levé par la relance 1, option (b) : lecture
    retirée.**
  - **[Levé par la relance 1, option (b) : traité, plus ouvert.]** **Point ouvert (question à la coordination, aucune règle tranchée ici)** : **réouverture** d'un projet clos. Les temps n'y sont
    pas rattrapés (D4) ; une affectation restée sous Claire, elle, redevient lue sous Paul dès la réouverture (empreinte gardée) et
    est réécrite à la première écriture suivante du module. Faut-il la laisser « personne retirée » comme les temps ? Rien n'est fait
    tant que ce n'est pas tranché.
  - **Limites** : aucun essai sous Windows ; suites complètes non jouées ; e2e limités aux deux parcours ci-dessus.
  - **Demandes** : aucune nouvelle (le point ouvert ci-dessus mis à part). Contrat : aucun changement.
- 2026-11-30 — **S1-D1, relance 1 : option (b) de la coordination (B1) — la lecture « personne retirée » ajoutée dans `partsOf` est
  retirée ; seule la garde de `reconcile` reste** (branche `claude/bao-5-lecteur-taux-r1`). **UC** : UC-18 ; aucun UC clos
  (intégration et vérification sur le produit assemblé : orchestrateur). Ordre appliqué : décision de la coordination → corrections de
  la relecture du moment A → texte.
  - **Mise en place** : `git fetch origin claude/bao-5-lecteur-taux claude/orch-sauvegarde` (clone superficiel, aucun `--deepen`
    nécessaire : base commune `a851eeaa8` trouvée) ; `git checkout -B claude/bao-5-lecteur-taux-r1 origin/claude/bao-5-lecteur-taux`
    (tête `e5c03fcc6`) ; `git merge --no-edit origin/claude/orch-sauvegarde` (tête `f4f8608ad`) → fusion automatique, **aucun
    conflit** ; commit de fusion `9087875`. Seule une référence locale de suivi `origin/claude/bao-5-lecteur-taux-r1` pointait sur `f4f8608ad` ;
    `git ls-remote` ne la montrait pas, et la poussée l'a créée (« [new branch] »).
  - **Fait** :
    1. `src/backend/modules/resources/service.ts` : ligne `own` retirée de `partsOf` (l. 147-153 ; l. 152 : `resolveParts(parts,
       resolve)`) ; garde de `reconcile` gardée (l. 329). Commentaires réécrits (correction 1) : `modifiable` (l. 134, « Ne sert qu'à
       `reconcile` »), `partsOf` (l. 141-146 : la part reste sous l'identifiant absorbé en base et se lit sous la personne gardée,
       empreinte gardée par `syncKnown`), `reconcile` (l. 313-315).
    2. `docs/guide/06-risques-budget.md` l. 495-497 : la limite (texte de la correction 3), dans le paragraphe « Fusion et retrait… ».
    3. Cette fiche : l. 436 (ajout « sauf tant qu'un projet non modifiable garde une affectation sous son identifiant ») ; entrée
       « partie 2 » : point 3, choix (b) et point ouvert « réouverture » marqués « levés par la relance 1, option (b) ».
  - **Essais** (`tests/integration/bao5-lecteur-taux.test.ts`, describe « partie 2 », l. 116-187) — **attentes changées volontairement** :
    - essai de la partie 2 (l. 117-157), titre et `readBeta` : **ancien** « comptée « personne retirée » », parts `[[Paul, 'Paul', 30],
      [null, null, 40]]`, charge `[Paul 6, sans personne 4]` ; **nouveau** « se lit sous Paul », parts réunies `[[Paul, 'Paul', 70]]`,
      charge `[Paul 10]` (70 % + le reste par le champ « responsable », Paul), avant et après les écritures ; lignes de Claire et Paul
      inchangées en base dans Beta, Gamma, Delta (inchangé) ;
    - **ajout** essai B1 (l. 159-186) : Beta **actif**, Claire 40 % (responsable Hugo, charge 10) ; fusion Paul ← Claire ; clôture de
      Beta sans écriture de BAO-5 entre les deux ; lecture : parts `[[Paul, 'Paul', 40]]`, charge `[Hugo 6, Paul 4]` ; taux d'Hugo ;
      relecture identique ; la ligne de Claire reste en base dans Beta et sa ligne de `resources_known_people` existe encore, avant et
      après l'écriture.
  - **Commandes et sorties réelles** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-5`, au début et à la fin : « Verdict : aucun chevauchement
      trouvé » (mêmes quatre notes à examiner : `FICHIER_HORS_ATTRIBUTION` et `FICHIER_PARTAGE` pour `timesheets/service.ts`, passage
      CH-271 ; `UC_PARTAGE` UC-18 et UC-21).
    - Rouge (essais écrits, code de `e5c03fcc6` non touché) : `npx vitest run tests/integration/bao5-lecteur-taux.test.ts` → code 1,
      « Tests 2 failed | 5 passed (7) » : partie 2 « expected [ [ [ …(3) ], [ null, null, 40 ] ] ] to deeply equal [ [ [ …(3) ] ] ] » ;
      B1 « expected [ [ [ null, null, 40 ] ] ] to deeply equal [ [ [ …(3) ] ] ] ».
    - Vert : même commande → « Tests 7 passed (7) ».
    - Mutations, une à la fois (copie du fichier, mutation, essai, copie remise, `cmp` identique vérifié après chacune) : M1 ligne `own`
      remise → « Tests 2 failed | 5 passed (7) » (partie 2 et B1) ; M2 garde de `reconcile` retirée → « 2 failed » (lignes réécrites
      sous Paul) ; M3 `syncKnown` qui ne compte que les projets modifiables dans `used` → « 2 failed » (empreinte de Claire effacée,
      part lue « retirée »). Toutes tuées.
    - `npm run typecheck` → code 0 ; `npm run lint:boundaries` → « Frontières d’architecture : conformes. »
    - Rejeu : `npx vitest run tests/unit/bao4- tests/integration/bao4- tests/unit-web/bao4- tests/unit/bao5- tests/integration/bao5-
      tests/unit-web/bao5- tests/unit/res-pers tests/integration/res-pers tests/unit-web/res-pers /portfolio cal-charge sav-anon` →
      code 0, « Test Files 79 passed | 1 skipped (80) », « Tests 795 passed | 1 expected fail | 6 skipped (802) » (échec attendu : D8).
      `bao4-temps` est vert après la fusion (décision de la coordination, R-a corrigé à `0f75fdb3d`).
    - `node scripts/build.mjs` → « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
      tests/e2e/bao5-ressources.spec.ts tests/e2e/bao4-fusion.spec.ts` → « 3 passed (23.3s) ».
  - **Limites** : (1) dans un projet clos, archivé ou à la corbeille, les parts d'une personne absorbée se lisent sous la personne
    gardée (elles restent enregistrées sous l'ancien identifiant), alors que ses temps y restent comptés sans nom et sans taux (règle
    D4) ; à la réouverture, la prochaine écriture de BAO-5 (taux ou affectation, sur n'importe quel projet) réécrit les parts sous la
    personne gardée, pas les temps ; (2) aucun essai sous Windows ; suites complètes non jouées ; e2e limités aux deux parcours
    ci-dessus.
  - **Contrat** : aucun changement. **Demandes** : aucune nouvelle. **Questions au propriétaire** : aucune.

## S1-D1, relance 1 — relecture et intégration (moment C, ORCH, D-274)

- Relecture (niveau 1) : « conforme avec réserves », aucun bloquant ; option (b) faite ; essai B1 et mutations M1 à M3 tuées ; 795 essais
  rejoués verts. La session a travaillé sur `claude/bao-5-lecteur-taux-r1` (relancée depuis `claude/orch-sauvegarde`, les premiers
  lancements étant restés en attente) ; rien n'a été poussé sur `claude/orch-sauvegarde`. Le lecteur des taux est intégré : la source S1
  rend désormais des montants. Intégrée dans `integ-d274c`. *(Orchestrateur, intégration, D-274.)*
