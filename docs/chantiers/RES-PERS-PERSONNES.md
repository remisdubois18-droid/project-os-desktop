# RES-PERS — Personnes reconnues dans la charge

- **Branche** : `claude/res-pers`
- **UC** : UC-18, UC-16, UC-20, UC-36
- **État** : prévu — moment A du 2026-11-18 (D-253) ; passe à « actif » au lancement de la session
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Remplacer le nom tapé à la main par une **personne choisie dans une liste** : liste des personnes de l'espace (nom, compte lié facultatif ; aucune autre donnée personnelle — minimisation), proposée dans tout champ « personne » (en équipe, les comptes actifs comme aujourd'hui, plus les personnes sans compte), reconnaissance des variantes d'un même nom (« J. Martin » et « Jean Martin ») avec **fusion proposée et confirmée** par la personne, jamais automatique ; la charge du projet et celle du portefeuille regroupent par personne. Reprise des fonctions `UC16.personne-comptes` (transférée de PIL, session sans activité) et du regroupement par personne de `UC18.charge-projet`. Tant que le partage en équipe est en pause, la liste n'est pas répliquée entre postes : écris en demande ce qu'il faudrait, sans toucher `src/backend/modules/sync/**` ni `src/core/sync/**`.

## Résultats attendus

Liste des personnes, choix dans les champs, fusion confirmée, charge regroupée (projet et portefeuille), prouvés par e2e ; guide ch. 6.

## Fichiers attribués (seuls modifiables)

- `src/core/people/**`
- `src/backend/modules/people/**`
- `src/core/contracts/api/people.ts`
- `src/renderer/features/people/**`
- `src/renderer/components/PersonInput.tsx`
- `src/renderer/components/people-context.tsx`
- `src/core/finance/workload.ts`
- `src/core/portfolio/workload.ts`
- `tests/unit/res-pers-*.test.ts`
- `tests/integration/res-pers-*.test.ts`
- `tests/unit-web/res-pers-*.test.ts`
- `tests/e2e/res-pers-*.spec.ts`
- `docs/chantiers/RES-PERS-PERSONNES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- src/core/access/catalog.ts (entrées des méthodes nouvelles seulement)
- src/core/contracts/api/index.ts (lignes d’assemblage nécessaires)
- src/backend/modules/registry.ts et src/renderer/features/registry.ts (inscription)
- src/renderer/shell/WorkspaceLayout.tsx (contexte des personnes)
- src/backend/modules/finance/service.ts, src/backend/modules/portfolio/service.ts (regroupement par personne, zone SEC)
- src/renderer/features/finance/WorkloadTab.tsx, src/renderer/features/portfolio/WorkloadPanel.tsx
- docs/guide/06-risques-budget.md (paragraphe des personnes)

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

## Précisions du moment A pour RES-PERS

- **Réutilise l'existant** : signalement des variantes de noms (`src/core/portfolio/workload.ts`, vers les l. 54-86,
  `UC21.charge-partagee`), personnes sans compte du calendrier de travail (`src/core/contracts/api/workcal.ts`, vers les
  l. 86-100), comparaison des noms (`sameName`, `workcal-resolve.ts`). Pas de quatrième façon de comparer les noms.
- **Fusion par alias** dans le module `people` : **aucune réécriture des éléments** (`src/backend/modules/core/**` reste
  intact) ; la désignation (`designation.ts`) et « Mon travail » lisent l'alias. Une fusion suit aussi les jours de travail rattachés au nom.
- Passages bornés permis, annoncés : `src/renderer/shell/WorkspaceLayout.tsx` (contexte des personnes),
  `src/backend/modules/registry.ts` et `src/renderer/features/registry.ts` (inscription), `src/core/contracts/api/index.ts`
  (les lignes d'assemblage nécessaires), `src/backend/modules/finance/service.ts` et `src/backend/modules/portfolio/service.ts`
  (zone SEC, regroupement par personne), `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx`.
- La session PIL est **sans activité, en pause** (sa clôture reste une question au propriétaire) ; la ligne `UC16.personne-comptes`
  couvre aussi UC-20 et UC-36. Libellé à l'écran : « Liste des personnes » (« personnes reconnues » est déjà pris par la signature).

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

1. **Liste figée des migrations** — `tests/unit/migrations-frozen.test.ts` (hors de mes fichiers) : ajouter à `INTEGRATED`
   `'people.0001_init': '6a4f3e785b87f5bdafbfc060e5c8d5e2fc7293cc5f3dba93c4e65e12a34da5b3'` (empreinte relevée par
   `MIGRATIONS_FINGERPRINTS_OUT`, la migration ne lit rien). **Tant que ce n'est pas fait, l'essai de complétude de ce fichier est rouge**
   (1 essai, seul échec dû au chantier dans la suite complète).
2. **Recalcul de la charge en lecture partielle** — `src/backend/modules/access/service.ts` (`workloadOfReadItems`, `sharedWorkloadOfReadItems`) :
   passer la liste des personnes en sixième argument de `computeWorkload` et de `computeSharedWorkload`, lue comme dans `finance/service.ts` :
   `this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory()` (constantes de `src/core/people`).
   Sans cela, un compte qui ne lit qu'une partie des éléments d'un projet voit la charge par écriture exacte (aucune fuite, mais pas de regroupement).
3. **Désignation et « Mon travail »** — `src/core/access/designation.ts` et `src/renderer/features/my-work/data.ts` (hors de mes fichiers) : la fiche demande
   que la désignation et « Mon travail » lisent l'alias. Ce qui est prêt : `personResolver(liste).namesOf(nom)` (`src/core/people`) rend le nom et ses autres
   écritures ; le contexte des personnes (`usePeople()`) porte `aliases` pour chaque personne proposée. Proposition : `designatedOn` accepte la liste des
   écritures du compte (nom du compte + alias) au lieu du seul nom, et `my-work/data.ts` la lui passe. **Non fait** : aujourd'hui une action dont le
   responsable est « J. Martin » n'apparaît pas dans « Mon travail » du compte « Jean Martin », même après fusion.
4. **Export anonymisé** — **fait à la relance 1** par passage borné accordé par l'orchestrateur (zone SAV) : `src/backend/modules/backup/anonymize.ts`,
   ajouts seuls dans `PERSON_NAME_TABLE_COLUMNS` (`people.name`, `people_aliases.alias`, `people_aliases.confirmed_by`) ; `people.account_id` était déjà
   reconnu comme identifiant de compte par `PERSON_ID_COLUMN`. `export.ts` n'est pas touché. Établi par l'essai rouge : les deux tables entrent bien dans
   l'export JSON (section « tables ») et le remplacement générique ne les couvrait pas. Reste à son responsable : relire ces trois lignes.
5. **Entrée de menu** — la « Liste des personnes » s'ouvre aujourd'hui en fenêtre depuis la charge du projet et la charge partagée. Une rubrique nouvelle
   tombe dans « Autres rubriques » du modèle « Personne seule » et casse `tests/unit-web/a1-menu-defaut.test.ts` et `tests/e2e/a1-menu-simple.spec.ts`
   (constaté, puis retiré). Pour en faire une rubrique : la ranger dans `src/core/ui/templates.ts` (groupe « Équipe », après `access`), mettre à jour ces deux
   essais, puis ajouter dans `src/renderer/features/people/index.ts` la section `{ key: 'people', label: 'Liste des personnes', order: 25, render: () => <PeopleList /> }`.
6. **Réplication de la liste quand le partage en équipe reprendra** (rien de touché dans `sync/**`) — ce qu'il faudrait :
   - déclarer `people` et `people_aliases` dans `replicatedTables`, de portée espace (`tableScopes`), au lieu de `stationTables` ; retirer `people.*` de
     `uncapturedMethods` ; reclasser les six entrées de `recovery-fields.ts` (aujourd'hui `station(...)`) ;
   - identifiants par `session.newEntityId()` (imposés au rejeu) au lieu de `newId()` ; écritures en valeurs absolues : `people.merge` doit porter au rejeu le
     plan décidé à l'origine (personne gardée, alias, personne absorbée, compte lié), jamais le recalculer d'après l'état du poste qui rejoue, et ne jamais relire
     `access.status` au rejeu ; gardes de règle à l'origine seulement, gardes d'existence au rejeu ;
   - **divergence** : deux postes qui fusionnent en sens inverse (A garde X et absorbe Y, B garde Y et absorbe X), ou un alias posé d'un côté et défait de l'autre,
     doivent être présentés et arbitrés par une personne — jamais résolus d'office (invariant « une synchronisation ne choisit pas ») ;
   - **Journal** : décider si une fusion écrit un événement (`people.merged`, genre `person`) ; les noms entreraient alors dans l'historique répliqué (aujourd'hui
     aucun événement : la trace est sur l'alias, `confirmed_at`, `confirmed_by`) ;
   - **fichier du projet** (F1A) et prêt : décider si les alias utiles aux éléments d'un projet voyagent avec lui (aujourd'hui non : chez l'emprunteur, la charge
     du projet emprunté se compte par écriture exacte) ;
   - état initial et réalignement : les deux tables suivraient alors les règles des tables répliquées de portée espace (comme `workcal_people`).
7. **Guide, ligne existante** — `docs/guide/06-risques-budget.md`, paragraphe « Limite : une ressource est un nom libre… deux noms proches sont traités comme
   deux ressources » : devenu partiel (vrai tant qu'aucune fusion n'est confirmée). Je n'ai modifié aucune ligne existante ; à ajuster par l'orchestrateur.
   Même remarque pour deux phrases du noyau gardées telles quelles parce que des essais d'autres chantiers les lisent : « Ressource = valeur libre du champ,
   faute de comptes utilisateurs » (`core/finance/workload.ts`, `core/portfolio/workload.ts`).
8. **Journal des contrats** (§ 8 de `docs/CONTRACTS.md`), texte de la ligne à verser (**mis à jour à la relance 1** : `rename`, `setAccount`, `merge`) :
   `| 2026-11-18 | src/core/contracts/api/people.ts (neuf : people.list, people.add { name }, people.rename { id, name }, people.setAccount { id, accountId | null, confirmed?: true, restoreName? }, people.remove { id }, people.merge { keep, absorb, confirmed: true }, people.unmerge { id, alias } ; PeopleState, PersonRecord, PersonAliasRecord) ; src/core/contracts/api/index.ts (assemblage) ; signatures élargies sans rupture : computeWorkload, computeWorkloadDetailed (résultat + grouped), computeSharedWorkload, workloadDaysResolver reçoivent un dernier paramètre facultatif « liste des personnes » (chantier RES-PERS ; UC-18, UC-16 ; D-253) | **Liste des personnes.** Une personne : un nom, un compte lié facultatif, ses autres écritures. **Aucun alias sans confirmation** : seuls people.merge et people.setAccount vers un compte d'un autre nom en posent, tous deux avec confirmed: true. people.rename ne pose aucun alias (l'ancien nom redevient libre ; reprendre une écriture déjà fusionnée échange les deux en gardant la confirmation d'origine). people.setAccount : compte du même nom, simple lien ; compte d'un autre nom, fusion confirmée (la personne prend le nom du compte, l'ancien nom devient un alias signé) ; null délie, et restoreName fait reprendre à la personne une de ses autres écritures comme nom (défait le lien). people.merge ne déplace qu'une écriture : ni alias gardé ou absorbé, ni personne absorbée avec ses propres alias ou un compte lié. En équipe le nom d'un compte fait foi (add, rename, setAccount, merge). Aucun élément n'est réécrit ; la charge du projet et la charge partagée regroupent par personne. Module propre au poste tant que le partage en équipe est en pause : ni réplication, ni capture, ni événement. |`
9. **Registre, STATUS, MATRICE** : non touchés (tenus par l'orchestrateur). Pour le registre : `UC18.personnes-charge` et `UC16.personne-comptes` portent aussi
   les fichiers partagés listés au journal ci-dessous.

## Questions au propriétaire

1. **Qui tient la liste et confirme une fusion en équipe ?** Choix prudent retenu en attendant : l'Administrateur seul (nature « administration », groupe
   « Comptes et droits »), comme pour les jours d'une personne sans compte ; tout compte qui lit au moins un projet lit la liste. Faut-il l'ouvrir aux
   responsables de projet ?
2. **La saisie libre reste-t-elle permise dans un champ « personne » ?** Je l'ai gardée (décision REV-PI-3 en vigueur) : la liste est proposée, une autre
   écriture reconnue est signalée, mais rien n'empêche de taper un nom hors liste. « Remplacer le nom tapé à la main » peut aussi se lire « interdire la
   saisie libre » : c'est une décision de votre ressort.
3. **Capacités saisies sous plusieurs écritures d'une même personne** : règle retenue, jamais d'addition — celle saisie sous le nom de la personne s'applique ;
   sinon celle du seul alias qui en a une ; sinon (plusieurs alias, aucune sous le nom) aucune, et l'écran le dit. Cette règle vous convient-elle ?
4. **Jours de travail après fusion** : ceux notés sous le nom de la personne passent avant ceux d'un alias ; s'il y en a sous les deux, ceux de l'alias ne sont
   pas comptés (ni fusionnés, ni réécrits). Faut-il le signaler à l'écran, ou demander de les réunir ?
5. **Une proposition écartée** (« ce sont deux personnes différentes ») n'est pas mémorisée : elle reste proposée. Voulez-vous qu'elle puisse être écartée
   durablement ?
6. **Le Journal** ne garde aucune ligne d'une fusion (liste propre au poste ; la trace est sur l'alias : qui a confirmé, quand). Voulez-vous une ligne au
   Journal, sachant que les noms entreraient dans l'historique partagé une fois la liste répliquée ?
7. Rappel : la clôture de la session PIL reste à décider (fiche, moment A).

## Journal

- 2026-11-18 : fiche écrite et chantier lancé par l’orchestrateur (D-253).
- 2026-11-18 (session RES-PERS) — restitution de la tranche. **Rien n'est intégré** : tout est sur `claude/res-pers`, à intégrer et à vérifier sur le produit
  assemblé par l'orchestrateur.

  **UC visés** : UC-18 (charge par personne, projet et portefeuille), UC-16 (champ « personne » : choix dans la liste), UC-36 et UC-20 (compte lié à la
  personne ; reprise de `UC16.personne-comptes`). Aucun UC n'est clos par cette tranche.

  **Ce qui est fait (résultats vérifiés sur cette branche)**
  - *Liste des personnes* : module serveur `people` (deux tables propres au poste, sept méthodes `people.*`), fenêtre « Liste des personnes » (inscrire une
    personne sans compte, renommer — *sans alias depuis la relance 1* —, lier ou délier un compte en équipe, retirer, fusionner, défaire une fusion).
    Minimisation : un nom, un compte lié facultatif, les autres écritures avec qui a confirmé et quand ; rien d'autre.
  - *Choix dans les champs* : tout champ « personne » sous le contexte du cadre de l'espace propose les comptes actifs (ou le profil) **plus** les personnes de
    la liste, sans doublon ; une autre écriture reconnue est dite et le nom de la personne proposé ; une initiale non fusionnée est seulement proposée
    (« Vouliez-vous dire »). La saisie libre reste permise (question 2). Le Studio ne reçoit toujours rien (D-PIL-13).
  - *Fusion proposée et confirmée* : écritures voisines détectées (casse, accents, ponctuation, espaces ; initiale à la place d'un prénom), proposées par
    paires au-dessus de la charge du projet, de la charge partagée et dans la liste ; fenêtre de confirmation (nom gardé au choix, « Ne rien fusionner » a le
    focus) ; `people.merge` refuse à la frontière tout appel sans `confirmed: true`. Fusion **par alias** : aucun élément réécrit (`core/**` intact) ;
    défaire rend l'écriture à elle-même (*phrase corrigée à la relance 1 : voir B2 et B3 ci-dessous pour ce qui était faux dans cette tranche*).
    En équipe le nom d'un compte fait foi ; deux comptes ne se fusionnent pas.
  - *Charge regroupée* : charge du projet et charge partagée comptent un alias avec sa personne (charge, capacité, surcharge) ; les jours de travail notés sous
    un alias suivent la personne ; une phrase le dit sous « Comment la charge est calculée ». Sans liste, résultat inchangé.

  **Repris de l'existant (CH-12), aucune quatrième façon de comparer les noms** : `sameName` / `normalizeName` (`workcal-resolve.ts`) pour désigner (alias,
  unicité) ; `normalizeLabel` (`domain/text.ts`) pour proposer, l'initiale étant jugée mot à mot sur cette même forme ; `nameKey` et le signalement « écritures
  voisines » de `UC21.charge-partagee` gardés tels quels (texte inchangé), complétés par les paires que la liste propose ; personnes sans compte du calendrier de
  travail lues par `calendarFor` (aucune requête nouvelle sur `workcal_*`) ; `closeChoice`, `choiceNamed`, `peopleFrom` de PIL-P conservés.

  **Fichiers attribués, créés ou modifiés** : `src/core/people/index.ts` ; `src/core/contracts/api/people.ts` ; `src/backend/modules/people/{index,migrations,read,service}.ts` ;
  `src/renderer/features/people/{index.ts,PeopleList.tsx,PeopleListProvider.tsx,merge.tsx,merge-dialog.tsx,people-messages.ts,people.css}` ;
  `src/renderer/components/PersonInput.tsx`, `src/renderer/components/people-context.tsx` ; `src/core/finance/workload.ts`, `src/core/portfolio/workload.ts` ;
  `tests/unit/res-pers-personnes.test.ts`, `tests/unit/res-pers-charge.test.ts`, `tests/integration/res-pers-personnes.test.ts`,
  `tests/unit-web/res-pers-champ-personne.test.ts`, `tests/e2e/res-pers-personnes.spec.ts` ; cette fiche.

  **Fichiers partagés — mes ajouts, annoncés**
  - `src/core/access/catalog.ts` : un bloc commenté « RES-PERS » de sept entrées (`people.list` lecture `anyScope` ; six écritures « administration », groupe
    existant « Comptes et droits ») ; aucune ligne existante modifiée, aucun groupe nouveau.
  - `src/backend/modules/sync/recovery-fields.ts` : six entrées `people.*` classées `station(...)` (passage borné du moment A) ; rien d'autre dans `sync/**`.
  - `src/core/contracts/api/index.ts` : un import, une entrée `people: peopleParams` ; **trois lignes existantes complétées** (type `ApiSpec` et les deux lignes
    d'export : ajout de `PeopleApi` / `peopleParams`), sans quoi le module n'est pas assemblé.
  - `src/backend/modules/registry.ts`, `src/renderer/features/registry.ts` : un import et une ligne d'inscription chacun.
  - `src/backend/modules/finance/service.ts`, `src/backend/modules/portfolio/service.ts` (zone SEC) : un import, deux lignes nouvelles, et **une ligne existante
    complétée dans chacun** (l'appel de `computeWorkload` / `computeSharedWorkload` reçoit la liste en dernier argument). La liste est retrouvée par
    `session.service(PEOPLE_DIRECTORY_SERVICE, …)` : aucun import entre modules, aucune exception à demander dans `scripts/check-boundaries.mjs`.
  - `src/renderer/shell/WorkspaceLayout.tsx` : un import et trois lignes (commentaire, `<PeopleListProvider>` ouvrant et fermant, à l'intérieur du contexte
    existant) ; aucune ligne existante modifiée.
  - `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` : un import, la relecture quand la liste change
    (`usePeopleChanged`), l'emplacement `<MergeProposals …/>` ; aucune ligne existante modifiée.
  - `docs/guide/06-risques-budget.md` : section « Personnes : liste, choix et fusion confirmée » ajoutée avant « Au tableau de bord ».

  **Essais rouges d'abord** : `npx vitest run tests/unit/res-pers-personnes.test.ts tests/unit/res-pers-charge.test.ts` avant tout code — 2 fichiers en échec,
  9 essais échoués, 2 passés (« Cannot find module '../../src/core/people' » ; « expected [['J Martin','J Martin',1], …(2)] to deeply equal […(1)] » ; capacité
  `null` au lieu de 5…). Les essais d'intégration, d'écran et e2e ont été écrits après le code : leur valeur est prouvée par les mutations ci-dessous.

  **Vérifications exécutées (2026-11-18, conteneur Linux) et résultats**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS`, avant le premier changement et à la fin : 0 bloquant, 7 points « à examiner »
    identiques (fichiers et UC partagés déjà connus), verdict « aucun chevauchement trouvé ».
  - `npm run typecheck` : passe. `npm run lint:boundaries` : « conformes ».
  - Essais du chantier — `tests/unit/res-pers-personnes.test.ts` (17), `tests/unit/res-pers-charge.test.ts` (11), `tests/integration/res-pers-personnes.test.ts`
    (12, dont l'équipe : droits, nom du compte), `tests/unit-web/res-pers-champ-personne.test.ts` (13) : **53 réussis, 0 échoué, 0 ignoré**.
  - Essais voisins relancés avec eux (22 fichiers en tout : champ « personne » de PIL, droits, inventaires des écritures, charge et capacité, jours de travail,
    menu, capture, sauvegarde) : 442 réussis, 1 ignoré (préexistant), **1 échoué : la complétude de `migrations-frozen` (demande 1)**.
  - e2e, après `node scripts/build.mjs`, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` : `res-pers-personnes.spec.ts` (fusion
    proposée, « Ne rien fusionner » n'écrit rien, fusion confirmée, charge du projet 7 j pour 5 j, charge partagée 9 j sur 2 projets, liste, champ « personne »,
    fusion défaite) et onze essais voisins (`pil-champ-personne`, `pil-mon-travail`, `pil-boutons-droits`, `cal-charge-jours`, `cal-charge-pret`, `finance` ×2,
    `finance-capacity-unit`, `portfolio`, `a1-menu-simple` ×2) : **12 réussis, 0 échoué**.
  - Mutations (une à la fois, fichier restauré après chacune) : **8 sur 8 tuées** — alias non résolu ; fusion acceptée sans `confirmed` ; deux prénoms de même
    initiale rapprochés ; nom de compte devenu alias ; capacités additionnées ; jours d'un alias non suivis ; confirmation non gardée ; alias proposé comme un
    nom dans la liste native.
  - Suite complète `npx vitest run`, premier passage (avant les derniers ajustements) : 1 571 fichiers — 1 556 réussis, 10 en échec, 5 ignorés ; 17 237 essais
    réussis, 23 échoués, 184 ignorés. Tri des 23 : 19 existent à l'identique sur la base dans ce conteneur (moteur ONE et lecteur ODB absents :
    `one-wasm-component`, `one-wasm-parity`, `documents-one`, `formats-pieces` ×2, `formats-matrix` — vérifié sur une copie intacte du commit de départ) ;
    2 venaient de mon premier choix `anyAccount` pour `people.list` (listes fermées de `access.test.ts` et `partage-projet.test.ts`) : **corrigé** (lecture
    ordinaire `anyScope`) ; 1 venait de la rubrique au menu (`a1-menu-defaut`) : **retirée** (demande 5) ; 1 reste : `migrations-frozen` (demande 1).
  - Second passage complet `npx vitest run`, après ces ajustements : 1 572 fichiers — **1 560 réussis, 7 en échec, 5 ignorés** ; 17 253 essais réussis,
    20 échoués, 184 ignorés, 1 échec attendu. Les 20 : les 19 du conteneur (six fichiers ONE / ODB / matrice des formats, identiques sur la base) et la
    complétude de `migrations-frozen` (demande 1). Aucun autre échec.
  - Après ce second passage, **un défaut trouvé à ma relecture et corrigé** (`people/service.ts`, `merge`) : une personne déjà liée à un compte pouvait devenir
    l'alias d'un nom sans compte ou du nom d'un autre compte. Règle désormais : le compte d'une écriture est celui de sa personne, sinon le compte actif de ce
    nom ; une écriture qui a un compte ne devient l'alias que d'une écriture du même compte. Essai ajouté (intégration, équipe) ; relancés ensuite : typage,
    frontières, les 8 mutations (8 tuées, celle de cette garde comprise), 8 fichiers d'essais (108 réussis), construction, e2e `res-pers-personnes` et
    `pil-champ-personne` (2 réussis), contrôle des chevauchements (0 bloquant). **La suite complète n'a pas été relancée une troisième fois** après ce correctif
    d'un seul fichier du module `people`.

  **Limites**
  - La liste est **propre au poste** : en équipe, chaque poste a la sienne (demande 6). Aucun essai e2e en équipe : les droits et le nom du compte sont prouvés
    en intégration seulement.
  - « Mon travail » et la désignation ne lisent pas encore l'alias (demande 3). Le recalcul de la charge en lecture partielle ne regroupe pas (demande 2).
  - Export anonymisé : traité à la relance 1 (demande 4). Pas d'entrée de menu (demande 5).
  - Capacités : le portefeuille rappelle encore les capacités des projets par écriture exacte (`useProjectCapacities`, non touché) ; effacer la capacité saisie
    sous le nom fait réapparaître celle d'un alias, s'il en a une.
  - Compte renommé après la liaison : la liste le dit et propose de renommer la personne ; rien n'est renommé d'office.
  - Homonymes : deux personnes de même nom restent une seule ressource (signalement existant du portefeuille) ; la liste refuse deux personnes de même nom.
  - Vérifié sous Linux seulement ; rien sous Windows.

  **Décisions ouvertes** : les questions 1 à 7 ci-dessus.

- 2026-11-18 (session RES-PERS) — **Relance 1** : suites de la relecture adverse indépendante (« à corriger », trois bloquants). **Rien n'est intégré** :
  tout est sur `claude/res-pers`, à intégrer et à vérifier sur le produit assemblé par l'orchestrateur. Les sept questions au propriétaire restent
  ouvertes ; les choix prudents par défaut sont gardés. Aucun UC n'est clos.

  **Constats, un à un**
  - **B1 — export « anonymisé »** : *fait*. Passage borné accordé par l'orchestrateur (zone SAV, demande 4), **annoncé ici** :
    `src/backend/modules/backup/anonymize.ts:91-94`, ajouts seuls dans `PERSON_NAME_TABLE_COLUMNS` (`people.name`, `people_aliases.alias`,
    `people_aliases.confirmed_by`) ; aucune ligne existante modifiée ; `export.ts` non touché (l'anonymisation traite ces positions, l'exclusion n'a pas été
    nécessaire). Essai : `tests/integration/res-pers-relance1.test.ts` (« B1 ») — « Ana Prestataire », inscrite et citée dans aucun élément, son autre
    écriture et le nom de qui a confirmé n'apparaissent plus en clair avec `privacy.anonymizeOthers` ; l'espace n'est pas modifié.
  - **B2 — fusion sans confirmation par « lier un compte » et « renommer »** : *fait*, par le choix le plus strict.
    - `rename` **ne pose plus aucun alias** (`src/backend/modules/people/service.ts:85-110`) : l'ancien nom redevient un nom libre ; l'écran le dit sous
      le champ (`PeopleList.tsx:132-134`, `RENAME_NOTE`). Seul cas gardé, qui ne fusionne rien de nouveau : reprendre comme nom une écriture **déjà
      fusionnée** échange les deux, la ligne de l'alias gardant sa confirmation d'origine (`swapWithAlias`, `service.ts:113-116`).
    - `setAccount` vers un compte **d'un autre nom** est une fusion : refusée sans `confirmed: true`, rien d'écrit (`service.ts:163-165` ; contrat
      `src/core/contracts/api/people.ts:68-73`). À l'écran, le choix dans la liste déroulante n'écrit plus rien lui-même : fenêtre de confirmation
      (`linkConfirmText`), puis appel (`PeopleList.tsx:76-90`). Compte du même nom : simple lien, aucun alias, aucune confirmation.
    - **« Aucun compte » défait le lien** : `setAccount { accountId: null, restoreName }` rend à la personne une de ses autres écritures comme nom, retire
      cet alias et ne garde pas le nom quitté (`service.ts:131-144`) ; fenêtre « Délier… » avec ce choix quand la personne a d'autres écritures
      (`UnlinkDialog`, `PeopleList.tsx:31-64`). Essai : après lien confirmé puis « Aucun compte » en reprenant l'ancien nom, les deux tables sont
      identiques à l'état d'avant le lien.
    - **Le nom d'un compte fait foi** aussi à `add` (inscrite sous le nom d'un compte actif, la personne lui est liée ; refus si ce compte est déjà lié
      ailleurs — `service.ts:64-76`) et à `rename` (une personne liée ne prend que le nom de son compte ; une personne ne prend pas le nom d'un compte
      auquel elle n'est pas liée ; le nom d'un compte ne devient pas l'autre écriture d'un autre nom — `service.ts:92-103`) ; au lien, deux comptes ne se
      fusionnent pas (`service.ts:153-154`).
  - **B3 — la fusion faisait plus que ce qui était confirmé** : *fait*, par la voie « le serveur refuse », étendue.
    - `planMerge` (`src/core/people/index.ts:183-216`) : **une seule écriture est déplacée**, celle que la fenêtre cite. Refus : un alias en `keep`
      (l. 197) ou en `absorb` (l. 198) ; une personne absorbée qui a ses propres alias (l. 202-207 : ils auraient suivi sans être cités) ; une personne
      absorbée liée à un compte (l. 199-201). Le plan ne porte plus qu'un `alias` (plus de liste, plus de compte déplacé).
    - La fenêtre dit **tout** ce qui est écrit (`people-messages.ts:31-32`, `merge-dialog.tsx:61`) : l'écriture déplacée, la personne gardée inscrite si
      elle ne l'était pas, la personne absorbée qui quitte la liste, et ce que défaire rend.
    - **`confirmed_at` / `confirmed_by` d'origine** : plus aucun alias n'est déplacé ni réécrit par une fusion (`service.ts:216-217` : une suppression de
      personne sans alias, une insertion) ; essai : la confirmation d'un alias déjà posé reste intacte après une autre fusion et après l'avoir défaite.
    - **`unmerge`** (`service.ts:227-235`) rend l'écriture, qui est désormais tout ce qu'une fusion déplace. **Ce qui n'est pas rendu** : l'inscription
      dans la liste d'une personne absorbée (elle redevient un nom hors liste, à réinscrire) et la personne gardée créée par la fusion (elle reste
      inscrite). C'est dit dans la fenêtre de confirmation, dans celle de « Défaire la fusion » et dans le guide ; **« sans rien perdre » est retiré**
      du contrat, du journal de la tranche et du guide. Le rendre exactement demanderait de garder la provenance (colonne nouvelle, donc migration) :
      *proposition*, non faite.
    - Conséquence d'usage, à connaître : réunir deux personnes qui ont chacune d'autres écritures demande une confirmation par écriture (défaire, puis
      fusionner une à une). C'est voulu (le plus strict) ; le serveur l'explique dans son refus.
  - **I1 — `people.list` appelée sans vérifier le droit** : *fait*. Les trois lectures passent par `callIfAllowed('people.list', undefined)`
    (`PeopleListProvider.tsx:15`, `merge.tsx:25`, `PeopleList.tsx:218`) : sans le droit, aucun appel, donc aucun `access.denied` inscrit ni répliqué ; le
    cadre garde la liste d'avant, le bloc au-dessus de la charge ne rend rien, la fenêtre le dit (`PEOPLE_LIST_NO_RIGHT`, `PeopleList.tsx:273`).
    **Limite** : prouvé par garde de source (`tests/unit-web/res-pers-relance1.test.ts`), pas par un parcours e2e en équipe qui compterait les refus
    inscrits au Journal.
  - **I2 — capacité héritée d'un alias, non effaçable sur la ligne de la personne** : *fait par la première voie* (« dis à l'écran »). Quand la capacité
    appliquée vient d'une seule autre écriture, une phrase le dit sous « Comment la charge est calculée », au projet et au portefeuille : sous quelle
    écriture elle est saisie, que l'effacer sur la ligne de la personne est sans effet, et quoi faire (`src/core/people/index.ts:253-262`). **Non fait** :
    l'effacement sous l'alias source — il demanderait de modifier des lignes existantes de `finance/service.ts` (`setCapacity`, zone SEC, hors de mes
    ajouts permis). Règle des capacités toujours **provisoire** (question 3).
  - **M1 — garde du second commit et alias de la personne absorbée** : *sans objet désormais*, par construction : une personne absorbée n'a plus ni alias
    ni compte lié (`planMerge`, l. 199-207) ; la garde regarde l'écriture absorbée elle-même contre **tous** les comptes actifs de ce nom
    (`service.ts:200-201`, `accountsNamed` au lieu du seul compte non ambigu).
  - **Essais manquants** : *ajoutés* — `rename` et `setAccount` qui posaient un alias (B2, cinq essais), effacement de capacité (I2), export anonymisé
    (B1), jours « nom + alias » au projet **et au portefeuille** (ceux du nom valent, ceux de l'alias ne sont ni comptés ni réécrits ; comportement
    existant, essai vert dès l'écriture). L'e2e `res-pers-personnes.spec.ts` vérifie en plus le texte complet de la fenêtre et le renommage sans alias.
  - **Journal et guide** : « fusion défaite sans perte » retiré (ligne de la tranche corrigée, renvoi ici) ; « une fusion n'est jamais automatique »
    remplacé dans le contrat par « aucun alias sans confirmation », vrai désormais pour les sept méthodes. Guide (`docs/guide/06-risques-budget.md`,
    section des personnes, mes paragraphes seulement) : une écriture à la fois, renommer sans alias, lien confirmé, « Aucun compte », export, et
    **les règles des questions 3 (capacités) et 4 (jours de travail) y sont dites provisoires**.
  - **Non faits, comme demandé** (l'orchestrateur les fait à l'intégration) : empreinte `people.0001_init` (demande 1 — **la migration n'a pas changé**,
    l'empreinte écrite reste valable) ; sixième argument dans `access/service.ts` (demande 2) ; ligne du § 8 (demande 8 — **texte mis à jour** pour
    `rename`, `setAccount`, `merge`) ; registre et STATUS (demande 9). `.github/` non touché, aucune exécution GitHub Actions.

  **Fichiers modifiés à la relance 1** — attribués : `src/core/people/index.ts`, `src/core/contracts/api/people.ts`,
  `src/backend/modules/people/{index,service}.ts`, `src/renderer/features/people/{PeopleList.tsx,PeopleListProvider.tsx,merge.tsx,merge-dialog.tsx,people-messages.ts}`,
  `tests/unit/res-pers-personnes.test.ts`, `tests/integration/res-pers-personnes.test.ts`, `tests/integration/res-pers-relance1.test.ts` (neuf),
  `tests/unit-web/res-pers-champ-personne.test.ts`, `tests/unit-web/res-pers-relance1.test.ts` (neuf), `tests/e2e/res-pers-personnes.spec.ts`, cette
  fiche. Partagés, mes ajouts : `src/backend/modules/backup/anonymize.ts` (quatre lignes ajoutées, B1) ; `docs/guide/06-risques-budget.md` (mes
  paragraphes). Aucun autre fichier.

  **Essais rouges d'abord** (sorties gardées pendant la session, recopiées ici)
  - `npx vitest run tests/integration/res-pers-relance1.test.ts`, avant toute correction : **8 échoués, 3 réussis (11)**. Échecs : B1 (« expected
    '{ "format": "project-os/export"…' not to contain 'Ana Prestataire' ») ; renommer (« expected [['Jean Martin-Dupont', …(1)]] to deeply equal
    [['Jean Martin-Dupont', []]] ») ; échange d'écritures ; lien sans confirmation (« promise resolved … instead of rejecting ») ; nom du compte à
    l'inscription ; alias gardé ou absorbé (« promise resolved … instead of rejecting ») ; personne liée absorbée ; phrase de la capacité
    (« expected { capacity: 4, notes: [] } … »). Les 3 réussis d'emblée décrivent un comportement déjà juste (lien à un compte du même nom, personne
    sans alias absorbée seule, jours « nom + alias »).
  - `npx vitest run tests/unit-web/res-pers-relance1.test.ts`, avant de toucher les écrans : **6 échoués (6)**.
  - **Écart à la règle** : les essais unitaires de `planMerge` (`tests/unit/res-pers-personnes.test.ts`) ont été réécrits *après* la correction du
    noyau ; leur valeur est prouvée par les mutations M4 et M5, et le rouge de B3 par l'essai d'intégration ci-dessus.

  **Vérifications exécutées (2026-11-18, conteneur Linux neuf, `npm ci` d'abord) et décomptes recopiés des sorties**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS`, au début : 0 bloquant, 7 « à examiner » (les mêmes qu'à la tranche),
    verdict « aucun chevauchement trouvé ». À la fin : voir la dernière ligne de cette section.
  - `npm run typecheck` : passe (aucune sortie d'erreur). `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
  - Essais du chantier, après corrections — `npx vitest run` sur les six fichiers `res-pers-*` (unitaires ×2, intégration ×2, écran ×2) :
    **6 fichiers réussis ; 71 essais réussis, 0 échoué, 0 ignoré**.
  - Mutations, une à la fois, fichier restauré après chacune : **9 sur 9 tuées** — positions d'anonymisation retirées ; lien accepté sans
    confirmation ; renommer qui repose un alias ; alias accepté comme nom gardé ; personne absorbée avec ses alias ; garde du nom de compte au
    renommage retirée ; « Aucun compte » qui ne rend plus le nom ; liste lue sans vérifier le droit ; phrase de la capacité retirée.
  - `node scripts/build.mjs` : « Build terminé ». Puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/res-pers-personnes.spec.ts
    tests/e2e/pil-champ-personne.spec.ts --trace off` : **2 réussis, 0 échoué** (14,6 s).
  - Suite complète `npx vitest run`, une fois, après toutes les corrections (40 min) : 1 574 fichiers — **1 562 réussis, 7 en échec, 5 ignorés** ;
    **17 271 essais réussis, 20 échoués, 184 ignorés, 1 échec attendu**. Les 20 échecs sont dans les mêmes sept fichiers qu'au second passage de la
    tranche : `one-wasm-component` (10), `one-wasm-parity` (2), `documents-one` (4), `formats-pieces` (unitaire 1, intégration 1), `formats-matrix` (1)
    — soit 19, attribués au conteneur (moteur ONE et lecteur ODB absents) **d'après la vérification faite à la tranche ; non revérifiés sur une copie
    intacte dans cette session** — et la complétude de `migrations-frozen` (1 ; demande 1, à l'orchestrateur). Aucun échec dans les essais de
    sauvegarde, d'export, de droits, d'inventaires des écritures, de charge ou de capacité.
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS`, à la fin : 0 bloquant, 7 « à examiner » (identiques), verdict « aucun
    chevauchement trouvé ».

  **Limites de la relance 1**
  - Aucun parcours e2e **en équipe** : le lien confirmé à un compte, la fenêtre « Délier… » et l'abstention sans droit (I1) sont prouvés en
    intégration (serveur) et par gardes de source (écran), pas en les cliquant sur le produit construit.
  - Défaire une fusion ne réinscrit pas une personne absorbée (dit à l'écran et au guide) ; l'effacement d'une capacité saisie sous une autre écriture
    passe par la saisie sous le nom ou par la fusion défaite (I2, dit à l'écran).
  - Les limites de la tranche restent : liste propre au poste, « Mon travail » et désignation (demande 3), lecture partielle (demande 2), pas d'entrée
    de menu (demande 5), Linux seulement.

  **Décisions ouvertes** : les questions 1 à 7, inchangées. *Proposition* nouvelle, à trancher avec la question 5 ou 6 si elle vous intéresse : garder
  la provenance d'une fusion (colonne nouvelle) pour que la défaire réinscrive la personne absorbée.
