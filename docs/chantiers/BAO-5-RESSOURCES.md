# BAO-5 — Ressources : fiche ressource, capacité, taux, affectations multiples, coût

- **Préalables** : aucun pour l'étape 1 (elle part sur `claude/scr-integration` ; RES-PERS et RES-PERS2 sont intégrés). L'étape 2
  attend l'intégration de l'étape 1. BAO-8 (budget complet) **consomme** le coût calculé ici : il ne l'écrit pas, BAO-5 ne touche pas
  le budget (voir « Ordre et découpage »).
- **Branche** : `claude/bao-5-ressources`
- **UC** : UC-18 (« suivre budget, achats, ressources et charge » : taux, affectations, coût, charge répartie) ; UC-21 à l'étape 2
  seulement (charge partagée qui lit les affectations)
- **État** : prévu — moment A du 2026-11-19 (D-259) ; passe à « actif » au lancement de la session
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
  `computeWorkloadDetailed` (l. 396-403), et, dans la boucle des éléments (l. 449-454), une entrée par part quand l'élément a des
  affectations (chaque part avec `daysOf(personne)`). Sans le paramètre : code inchangé. Le texte l. 545 (« pas de reste à faire »)
  n'est **pas** touché : il est à BAO-4, étape 2, après toi. Aucun type du contrat `finance.ts` modifié (une part reste une
  `WorkloadContribution` de charge partielle).
- `src/backend/modules/finance/service.ts` (module finance repris par la coordination ; passage déjà accordé de même à RES-PERS) :
  seulement `workload()` (l. 52-59) : lire les affectations par une clé de service du noyau (même façon que
  `PEOPLE_DIRECTORY_SERVICE`, `core/people/index.ts` l. 73-77) et les passer à `computeWorkload`. Rien d'autre.
- `src/backend/modules/access/service.ts` (zone UC08/SEC, sans session ; **passage accordé par la coordination**) : seulement, dans
  `workloadOfReadItems` (l. 1890-1920, appel de `computeWorkload` l. 1913-1920), la lecture des affectations par la même clé de
  service et leur passage à `computeWorkload`, **filtrées aux éléments lus**. Sans cela, un compte à lecture partielle verrait une
  charge non répartie, différente de celle des autres comptes. Essai : compte à lecture partielle, même répartition que le lecteur
  complet sur les éléments qu'il lit. Séquence sur ce fichier : BAO-5 étape 1, puis BAO-4 étape 2, puis BAO-5 étape 2 (BAO-10 y
  ajoute ailleurs, dans `MODULE_VIEWS` : la coordination fusionne).
- Étape 2 seulement : `src/core/portfolio/workload.ts` (RES-PERS2, clos) et `src/backend/modules/portfolio/service.ts` (zone SEC,
  active) : le même paramètre facultatif et sa lecture dans `workload()`, rien d'autre ; et, dans `access/service.ts`, le même
  ajout dans `sharedWorkloadOfReadItems` (l. 1938 et suivantes), rien d'autre. Passage à confirmer par la coordination avec SEC
  avant l'étape 2.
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

## Demandes au coordinateur

- **D1 — `src/backend/modules/backup/anonymize.ts`** (titulaire SAV-ANON-COURRIELS, CH-130 ; pré-remplie au moment A) : classer
  chaque colonne des tables `resources_*` (liste exacte des tables et des colonnes à écrire au journal par la session) et retirer
  le montant du taux de l'export anonymisé. La session ne touche pas le fichier ; l'orchestrateur verse l'ajout à l'intégration,
  après SAV-ANON-COURRIELS, avec l'essai d'export anonymisé.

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

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — ajout de la coordination : coût par élément, éléments terminés compris, pour BAO-24 ; même droit que le taux.
