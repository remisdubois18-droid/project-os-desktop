# RES-PERS2 — Personnes : liste tenue par les chefs de projet, refus mémorisé, charge en lecture partielle

- **Branche** : `claude/res-pers2`
- **UC** : UC-18, UC-16
- **État** : actif — session du 2026-11-18, relance 1 du 2026-11-19 ; livré sur la branche du chantier, **à intégrer et à vérifier sur le produit assemblé** par l'orchestrateur
- **Niveau du modèle** : **niveau 3, Fable 5.2** (données personnelles), signalé au propriétaire
- **Mission** : Suites de RES-PERS (chantier clos), d'après les réponses du propriétaire du 2026-11-18 (D-255) : « liste des personnes »
  → « Aussi les chefs de projet » ; proposition « deux personnes différentes » → « Oui, ne plus proposer ». Trois choses à construire :
  1. **Liste tenue aussi par les chefs de projet.** Un compte qui tient le rôle Responsable de projet peut, dans la liste des personnes,
     inscrire une personne, la renommer, la lier à un compte (ou la délier), confirmer une fusion et défaire une fusion. L'Administrateur
     garde tout. La règle exacte des droits est écrite dans les Précisions (point A) ; elle ne change rien d'autre.
  2. **Refus mémorisé.** « Ce sont deux personnes différentes » s'enregistre : la proposition de fusion ne revient plus pour ces deux noms,
     ni au-dessus de la charge du projet, ni au-dessus de la charge partagée, ni dans la liste. Le refus se défait (« Proposer à nouveau »).
     Un refus n'empêche pas une fusion faite plus tard, volontairement, depuis la liste.
  3. **Demande 2 de RES-PERS.** Un compte qui ne lit qu'une partie des éléments d'un projet voit la charge **regroupée par personne**,
     comme un lecteur complet (sur les seuls éléments qu'il lit).

  Données personnelles : la liste reste **propre au poste** (aucune réplication, rien dans `sync/**` hors la ligne d'inventaire permise) ;
  l'export anonymisé couvre les refus mémorisés (ils contiennent des noms) ; **aucune fusion sans confirmation** (un refus n'est jamais
  une fusion, une levée de refus non plus).

## Résultats attendus

- Droits : un compte « Responsable de projet » (même attribué sur un seul projet) écrit la liste et confirme une fusion ; un
  Contributeur, un Valideur, un Observateur, un compte sans attribution ne l'écrivent pas ; l'Administrateur écrit tout. Prouvé en
  intégration (équipe) **et** par un parcours e2e en équipe (`PROJECT_OS_REQUIRE_ACCESS=1`).
- Refus mémorisé : bouton « Ce sont deux personnes différentes » dans la fenêtre de fusion ; la paire disparaît des propositions et
  des signalements « écritures voisines » de la charge partagée ; section « Personnes distinctes » dans la liste, avec « Proposer à
  nouveau » ; prouvé par e2e (refuser, recharger, la proposition ne revient pas ; lever, elle revient).
- Lecture partielle : même charge regroupée qu'un lecteur complet sur les éléments lus (projet et charge partagée), prouvé en intégration.
- Export anonymisé à jour : aucun nom d'un refus en clair avec `privacy.anonymizeOthers`.
- Guide ch. 6 (section des personnes) à jour : qui écrit la liste, refus mémorisé, lecture partielle.

## Fichiers attribués (seuls modifiables)

- `src/core/people/**`
- `src/backend/modules/people/**`
- `src/core/contracts/api/people.ts`
- `src/renderer/features/people/**`
- `src/renderer/components/people-context.tsx`
- `src/core/portfolio/workload.ts` (seulement `nameWarnings`, l. 62-97, et son appel l. 253 : filtrer les paires refusées)
- `tests/unit/res-pers-*.test.ts`, `tests/integration/res-pers-*.test.ts`, `tests/unit-web/res-pers-*.test.ts`, `tests/e2e/res-pers-*.spec.ts`
  (ceux de RES-PERS, chantier clos, compris : leurs assertions « nature `admin` » deviennent fausses par construction)
- `tests/unit/res-pers2-*.test.ts`, `tests/integration/res-pers2-*.test.ts`, `tests/unit-web/res-pers2-*.test.ts`, `tests/e2e/res-pers2-*.spec.ts`
- `docs/chantiers/RES-PERS2-PERSONNES-SUITE.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : le bloc commenté « RES-PERS » (l. 1045-1059) devient le bloc « RES-PERS — RES-PERS2 » ; **seules** permises
  dans ce bloc : la nature des cinq écritures citées au point A des Précisions (`a(...)` → `w(..., { anyScope: true })`), son commentaire,
  et deux entrées nouvelles (refus, levée du refus). Aucune autre ligne du fichier, **aucun groupe nouveau** dans `ACCESS_GROUPS`.
  **Extension du 2026-11-19 (relance 1, D-256, par l'orchestrateur)** : dans ce même bloc, `people.remove` passe aussi de `a(...)` à
  `w(..., { anyScope: true })`, avec le commentaire du bloc ; rien d'autre.
- `src/backend/modules/sync/recovery-fields.ts` : deux entrées `station(...)` pour les deux méthodes nouvelles, à la suite du bloc RES-PERS
  (l. 488-494), même texte (tables citées : ajouter `people_distinct`) ; rien d'autre dans `sync/**`.
- `docs/guide/06-risques-budget.md` : la section « Personnes : liste, choix et fusion confirmée » (paragraphes de RES-PERS, chantier clos),
  dont la ligne des limites l. 118 (« seul l'Administrateur écrit la liste… ») ; aucune autre section.

## Passages bornés

- `src/backend/modules/access/service.ts` (**zone UC08, actif**) — seule modification permise : la liste des personnes passée en
  **sixième argument** de `computeWorkload` dans `workloadOfReadItems` (appel l. 1912-1918) et de `computeSharedWorkload` dans
  `sharedWorkloadOfReadItems` (l. 1968), lue comme dans `finance/service.ts` l. 59 :
  `this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory()` ; plus l'import de ces trois noms
  depuis `../../../core/people` (à côté des l. 66-67). Rien d'autre (ni `readsEveryItem`, ni `workDays`, ni les capacités relues).
- `src/backend/modules/backup/anonymize.ts` (**zone SAV, actif**) — seuls ajouts permis : (1) dans `PERSON_NAME_TABLE_COLUMNS` (l. 84-95),
  **juste après l'entrée `people_aliases` (l. 94)** (CONN-M365-2 ajoute, lui, après `connector_mail_accounts`), une ligne `people_distinct: new Set(['name_a', 'name_b', 'decided_by'])` avec son commentaire ; (2) après la lecture de `people_aliases`
  (l. 266-272), la même collecte des orphelins pour `people_distinct` (même règle de forme exacte, `exactKnown`, `exporterName`). Aucune
  ligne existante modifiée ; `export.ts` non touché.
- `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` (lignes de RES-PERS, dont le
  chantier est clos) — **seulement si nécessaire** : la relecture après un refus (même mécanisme que `usePeopleChanged`). Normalement inutile :
  le bloc `MergeProposals` est déjà posé et se relit seul. **BAO-6 (graphiques), de la même vague, ne touche pas ces deux fichiers.**

## Règles de la session (communes aux chantiers de D-256)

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

## Précisions du moment A pour RES-PERS2

**A. Règle des droits proposée (changement de droits : à respecter exactement).**

- *Constat* : les six écritures `people.*` sont aujourd'hui de nature « administration », groupe `access`, cible l'espace
  (`catalog.ts` l. 1053-1058, fabrique `a(...)` l. 114). Le préréglage « Responsable de projet » (`presets.ts` l. 33-39) accorde toutes les
  lectures et **toutes les écritures (nature `write`)**, sans l'administration. Les rôles sont des **copies** des préréglages (`createRole`,
  `access/service.ts` l. 4492-4518, colonne `from_preset`) : changer `presets.ts` n'atteindrait pas les rôles déjà créés.
- *Règle proposée* (seule permise) : `people.add`, `people.rename`, `people.setAccount`, `people.merge`, `people.unmerge` **et** les deux
  méthodes nouvelles du refus passent en **nature `write`**, groupe `access` (inchangé), cible l'espace, **`anyScope: true`**
  (fabrique `w`, l. 113). Effet : elles sont accordées à un compte qui tient, **sans règle conditionnelle**, une écriture qui les couvre
  (nature `write`, groupe `access` en écriture, ou la capacité nommée) sur **au moins une portée** — l'espace ou un seul projet
  (`decision.ts` l. 266 et 311 : les permissions à règle ne comptent pas). Donc : l'Administrateur (toutes les capacités) ; les rôles
  copiés de « Responsable de projet », **existants compris**, même attribués sur un seul projet ; tout rôle fait main qui accorde
  « toutes les écritures ». Pas : Contributeur, Valideur, Observateur (écritures par groupes `items`, `links`, `meetings`, `documents` ou
  capacités nommées), lecteur, compte sans attribution.
- ~~`people.remove` **reste « administration »** : la mission ne cite pas « retirer » (question 1).~~ **Extension du 2026-11-19 (relance 1,
  D-256)** — réponse du propriétaire à la question 1, mot pour mot : « Oui, eux aussi ». L'orchestrateur étend ce point : `people.remove`
  passe, comme les cinq autres et les deux méthodes du refus, en **nature `write`**, groupe `access`, cible l'espace, **`anyScope: true`** :
  **huit écritures ordinaires, plus aucune d'administration** dans le module. Le retrait garde sa fenêtre de confirmation à l'écran.
  `people.list` inchangée.
- `presets.ts` **n'est pas modifié** (il n'en a pas besoin) ; aucun groupe nouveau ; la portée est l'espace : la liste est commune à
  l'espace, un chef de projet attribué sur un projet la tient pour tout l'espace (question 2 — réponse du propriétaire du 2026-11-18,
  D-256 : « Oui, ça me va »).
- À l'écran : `PEOPLE_NO_RIGHT` (`people-messages.ts` l. 13, « seul l'Administrateur l'écrit ») et la ligne du guide l. 118 deviennent
  fausses : les réécrire (« l'Administrateur et les responsables de projet »). L'écran lit déjà le droit par `permissionFor` /
  `callIfAllowed` (`merge-dialog.tsx` l. 66-75, `PeopleList.tsx`) : aucune règle de rôle codée dans l'écran.
- Essais à adapter (attribués) : `tests/integration/res-pers-personnes.test.ts` l. 170-200 (« écritures d'administration ») ; ajouter un
  rôle copié du préréglage `responsable-projet` attribué sur **un** projet, qui écrit ; un Contributeur qui n'écrit pas ; ~~`people.remove`
  refusé au Responsable~~ (relance 1 : `people.remove` **accordé** au Responsable, refusé aux autres). Rejouer aussi `tests/unit/access.test.ts`, `tests/integration/access.test.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`
  et l'e2e `team-setup.spec.ts` (écran des rôles : un libellé contenant « écriture » l'a déjà cassé, D-255) ; un rouge dans un essai d'un
  autre chantier : **Demande**, l'orchestrateur l'adapte.

**B. Refus mémorisé.**

- Table nouvelle **`people_distinct`** (`name_a`, `name_b` dans l'ordre de `mergeProposals` — `localeCompare(…, 'fr')` —, `decided_at`,
  `decided_by` = nom du compte ou du profil, comme `people_aliases.confirmed_by` ; clé primaire `(name_a, name_b)` ; borne écrite, par exemple
  `PEOPLE_MAX`) par une **migration nouvelle `people.0002_distinct`** dans `migrations.ts` (`people.0001_init` est figée : ne jamais la modifier).
  Déclarer la table dans `replication.stationTables` (`people/index.ts` l. 41) : propre au poste, aucun événement.
- Méthodes nouvelles (noms proposés) : `people.markDistinct { names: [a, b] }` et `people.unmarkDistinct { names: [a, b] }` ; résultat
  `PeopleState`, qui gagne un champ `distinct` (paires, date, qui). Refus : deux noms identiques (`sameName`), paire non voisine
  (`closeNames` nul), paire déjà fusionnée (même personne). Une fusion volontaire d'une paire refusée reste permise ; le refus n'est pas effacé.
- **Comparaison des noms : aucune quatrième façon** (CH-12). Désigner la paire par `sameName` / `normalizeName` (`workcal-resolve.ts`), comme
  les alias. Filtrer dans **`mergeProposals`** (`src/core/people/index.ts` l. 133-144) par un champ facultatif de `PeopleDirectory`
  (l. 34-36, `distinct?: readonly (readonly [string, string])[]`), pour que tous les appelants en profitent sans changer leur signature.
- **Une seule fabrique de `PeopleDirectory`** : aujourd'hui trois copies à la main (`read.ts` `directoryOf` l. 37-39, `merge.tsx` l. 32,
  `PeopleList.tsx` l. 237). En faire une aide unique dans `src/core/people` et la reprendre partout, sinon le refus manquera à l'une d'elles.
- Signalements de la charge partagée : `nameWarnings` (`core/portfolio/workload.ts` l. 62-97) appelle `mergeProposals(…, null)` l. 87 et ne
  reçoit pas la liste (appel l. 253). Lui passer la liste reçue par `computeSharedWorkload` pour taire **les deux** signalements
  « écritures voisines » (`kind: 'variants'`) d'une paire refusée ; le signalement « plusieurs projets » (homonymie) reste. Textes existants
  **inchangés** (d'autres essais les lisent).
- Écran : bouton « Ce sont deux personnes différentes » dans `MergeDialog` (`merge-dialog.tsx` l. 42-51), à côté de « Ne rien fusionner »,
  qui garde le focus et n'écrit toujours rien ; section « Personnes distinctes » dans `PeopleList.tsx` avec « Proposer à nouveau » ;
  `notifyPeopleChanged()` après chaque geste.
- **Limite à dire à l'écran et au guide** : le refus vaut pour ces deux noms écrits ainsi ; si l'un est renommé ou fusionné sous un autre nom,
  une proposition nouvelle peut apparaître.

**C. Lecture partielle (demande 2 de RES-PERS).** Passage borné ci-dessus. Pièges : les capacités du recalcul sont relues dans la réponse déjà
regroupée (`access/service.ts` l. 1909 et 1962-1966), donc sous le nom de la personne : vérifier que le regroupement avec la liste rend les
mêmes lignes qu'un lecteur complet sur les mêmes éléments ; la phrase « capacité saisie sous une autre écriture » peut manquer au recalcul :
le dire en limite si l'essai le montre. Essai : un compte qui lit une partie d'un projet où « J. Martin » est fusionné avec « Jean Martin »
voit une seule ligne « Jean Martin » (projet et charge partagée) ; sans liste, résultat inchangé.

**D. Inventaires et essais à tenir.**

- `src/backend/modules/sync/recovery-fields.ts` : deux entrées `station(...)` (passage partagé ci-dessus) ; vérifié par
  `tests/integration/recovery-fields-inventory.test.ts` et `tests/integration/f3b-garde-inventaire.test.ts` (méthodes d'écriture du poste).
- `tests/unit/migrations-frozen.test.ts` (hors zone) : empreinte de `people.0002_distinct` à ajouter dans `INTEGRATED` (à côté de l. 257) —
  relever l'empreinte par `MIGRATIONS_FINGERPRINTS_OUT` et l'écrire en **Demande** ; l'essai de complétude reste rouge d'ici là.
- `tests/integration/connectors-portees.test.ts` : non concerné (module `connectors` seulement) ; le relancer quand même.
- Catalogue des droits : ajouts dans le bloc commenté au nom du chantier, aucun groupe nouveau (voir « Fichiers partagés »).
- Contrat `src/core/contracts/api/people.ts` : écris dans le journal de cette fiche le texte de la ligne du § 8 de `docs/CONTRACTS.md`
  (deux méthodes nouvelles, `PeopleState.distinct`, nature des écritures) ; l'orchestrateur la verse.
- Rejouer : `tests/unit-web/cal-personnes-ecrans.test.ts` (texte « seul l'Administrateur écrit ses jours » : **jours de travail**, autre
  fonction, ne pas le changer), essais de la charge (`finance`, `portfolio`, `cal-charge-*`), `acces-resume-projet-partiel`, sauvegarde et export.
- `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS2` au début et à la fin.

**E. Hors périmètre** (ne pas faire) : réplication de la liste (demande 6 de RES-PERS) ; « Mon travail » et la désignation (demande 3) ;
entrée de menu (demande 5) ; capacités sous plusieurs écritures (règle prudente gardée, D-255) ; Journal des fusions.

## Demandes au coordinateur

1. **Empreinte de migration** (`tests/unit/migrations-frozen.test.ts`, hors zone) : ajouter dans `INTEGRATED`, à côté de `people.0001_init` :
   `'people.0002_distinct': 'e1bdc132aca83083603ec4fe4a921d3d4547230833d9a188c00b0dfd05cd91c2',` (relevée deux fois par
   `MIGRATIONS_FINGERPRINTS_OUT`, avant et après les derniers commits). D'ici là l'essai de complétude est rouge, comme prévu par la fiche.
2. **Ligne du § 8 de `docs/CONTRACTS.md`** à verser (texte proposé, **mis à jour à la relance 1** : huit écritures, plus aucune `admin`) :
   `| 2026-11-18 | src/core/contracts/api/people.ts (people.markDistinct { names: [a, b] }, people.unmarkDistinct { names: [a, b] } ; PeopleState.distinct ; PersonDistinctRecord) ; src/core/people (directoryOf, planDistinct, isDistinctPair, distinctPairOf, PEOPLE_DISTINCT_MAX ; PeopleDirectory.distinct facultatif) ; nameWarnings reçoit un second paramètre facultatif « liste des personnes » ; src/core/access/catalog.ts (chantier RES-PERS2 ; UC-18, UC-16 ; D-255, D-256) | **Refus mémorisé et droits de la liste des personnes.** people.markDistinct enregistre « ce sont deux personnes différentes » pour deux écritures voisines (refus : même écriture, écritures non voisines, déjà fusionnées, autre écriture d'une personne, borne PEOPLE_DISTINCT_MAX atteinte ; redite sans effet, dans un ordre ou dans l'autre) ; people.unmarkDistinct le lève (NOT_FOUND si absent ; la paire est cherchée dans les deux ordres). Ni alias ni personne écrits : un refus n'est jamais une fusion, sa levée non plus ; people.merge reste permise et confirmée, et n'efface pas le refus. mergeProposals et les signalements « écritures voisines » de la charge partagée taisent une paire refusée (écriture exacte, sameName). PeopleState gagne distinct (paires, date, auteur). Droits : les **huit** écritures — people.add, rename, setAccount, remove, merge, unmerge, markDistinct, unmarkDistinct — passent en nature write, groupe access, cible l'espace, anyScope ; **plus aucune écriture du module n'est admin** (people.remove comprise : réponse du propriétaire du 2026-11-18, D-256). Migration people.0002_distinct (table people_distinct, propre au poste). Le recalcul de la charge d'un lecteur partiel reçoit la liste des personnes. | Additif pour les méthodes ; **PeopleState.distinct est un champ nouveau obligatoire du résultat** (les lecteurs de people.list le reçoivent toujours) ; **changement de droits** : aucune écriture de la liste n'est plus réservée à l'administration — un compte qui tient sans règle une écriture qui les couvre sur une portée quelconque (un projet, un type, un objet) écrit la liste de l'espace, retirer compris |`
3. **Hors périmètre vus en passant, non traités** : la phrase « capacité saisie sous une autre écriture » manque au recalcul d'un lecteur partiel
   (limite ci-dessous) — la lever demande de toucher `workloadOfReadItems` au-delà du passage borné (relire les capacités saisies, pas celles de la
   réponse regroupée) : à décider par le responsable de la zone UC08.

4. **Export anonymisé, variante de casse du nom du compte qui exporte** (`src/backend/modules/backup/anonymize.ts`, zone SAV, hors du
   passage borné) : la comparaison au nom de l'exportateur se fait sans casse (`norm`, l. 117, lue l. 181 et dans chaque collecte, dont
   celle de `people_distinct`) ; un nom d'un refus qui ne diffère du nom de l'exportateur que par la casse (« marc petit » pour le compte
   « Marc Petit ») est donc tenu pour le sien et n'est pas collecté comme nom à remplacer. Règle existante, la même pour `people` et
   `people_aliases` ; lue dans le code, **non essayée** par ce chantier ; laissée telle quelle sur consigne (relance 1) : à décider par le
   responsable de la zone SAV.

## Questions au propriétaire

1. **Retirer une personne de la liste** : la mission cite inscrire, renommer, lier, fusionner, défaire une fusion — pas retirer. Choix
   prudent gardé : retirer reste à l'Administrateur. Les responsables de projet doivent-ils aussi pouvoir retirer une personne ?
   **Réponse du propriétaire (mot pour mot, 2026-11-18, D-256) : « Oui, eux aussi ».** Appliquée à la relance 1 : `people.remove` en
   écriture ordinaire, `anyScope` ; le retrait garde sa fenêtre de confirmation.
2. **Portée** : la liste est commune à l'espace ; avec la règle proposée, un responsable de projet attribué sur **un seul** projet tient la
   liste de tout l'espace (et tout rôle fait main qui accorde « toutes les écritures » aussi, **même limité à un seul objet ou à
   un seul type d'élément** : `grantsFor` compte toutes les portées sans règle). Cela vous convient-il ? Choix gardé en attendant :
   la règle proposée ci-dessus, écrite au guide.
   **Réponse du propriétaire (mot pour mot, 2026-11-18, D-256) : « Oui, ça me va ».** La règle est gardée ; le guide dit ce qu'elle permet.

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 — **session du chantier** (branche `claude/res-pers2`, partie de `claude/scr-integration` à `558fa07`). Rien n'est annoncé clos :
  l'orchestrateur intègre et vérifie sur le produit assemblé.

  **UC couverts** : UC-18 (charge regroupée par personne en lecture partielle ; signalements de la charge partagée), UC-16 (liste des
  personnes : qui la tient, refus mémorisé).

  **Résultat vérifié (sur la branche)**
  - *Droits* (point A, appliqué tel quel) : `people.add`, `rename`, `setAccount`, `merge`, `unmerge` et les deux méthodes nouvelles en nature
    `write`, groupe `access`, cible l'espace, `anyScope` ; `people.remove` reste `admin` ; `people.list` et `presets.ts` inchangés ; aucun groupe nouveau.
    Un rôle copié de « Responsable de projet » attribué sur un seul projet écrit tout sauf retirer ; Contributeur, Valideur, Observateur, lecteur
    d'un projet, compte sans attribution, et une écriture accordée seulement sous règle : `FORBIDDEN`, rien d'écrit. Une fusion reste refusée sans
    `confirmed: true`, quel que soit le droit.
  - *Refus mémorisé* (point B) : table `people_distinct` (migration `people.0002_distinct` ; `people.0001_init` non touchée), `people.markDistinct`
    / `people.unmarkDistinct`, `PeopleState.distinct`. Règles pures `planDistinct` ; paire comparée par `sameName` / `normalizeName` seulement
    (aucune quatrième façon). Filtre dans `mergeProposals` par `PeopleDirectory.distinct` ; **une seule fabrique** `directoryOf`
    (`src/core/people`), reprise par `read.ts`, `service.ts`, `merge.tsx`, `PeopleList.tsx` (les trois copies faites main sont retirées).
    `nameWarnings` tait les deux signalements « écritures voisines » d'une paire refusée ; textes existants inchangés ; l'homonymie reste signalée.
    Ni alias ni personne écrits par un refus ou sa levée ; une fusion volontaire reste permise et n'efface pas le refus ; aucun événement au Journal.
  - *Lecture partielle* (point C) : liste des personnes passée en sixième argument de `computeWorkload` et `computeSharedWorkload` dans
    `access/service.ts` ; même réponse qu'un lecteur complet sur les mêmes éléments (comparée à celle de l'Administrateur une fois l'élément caché supprimé).
  - *Export anonymisé* : les deux noms d'un refus et son auteur sont pseudonymisés, y compris une variante de casse du nom d'un compte.
  - *Écran* : bouton « Ce sont deux personnes différentes » (offert pour une paire proposée, avec le droit) ; « Ne rien fusionner » garde le focus et
    n'écrit rien ; section « Personnes distinctes » avec « Proposer à nouveau » ; `PEOPLE_NO_RIGHT` réécrit ; « Retirer » offert seulement avec le
    droit de retirer, note pour qui tient la liste sans ce droit. Droits lus capacité par capacité (`usePeopleRight`, `permissionFor`) : aucun rôle codé.
  - *Guide* ch. 6, section des personnes : qui tient la liste, « deux personnes différentes », lecture partielle, limites.

  **Fichiers modifiés** — attribués : `src/core/people/index.ts`, `src/backend/modules/people/{index,migrations,read,service}.ts`,
  `src/core/contracts/api/people.ts`, `src/renderer/features/people/{PeopleList,merge,merge-dialog}.tsx`, `people-messages.ts`,
  `src/core/portfolio/workload.ts` (`nameWarnings`, son appel, **et la ligne d'import** de `isDistinctPair`, nécessaire au filtre),
  `tests/unit/res-pers2-refus.test.ts`, `tests/integration/res-pers2-suite.test.ts`, `tests/unit-web/res-pers2-ecran.test.ts`,
  `tests/e2e/res-pers2-suite.spec.ts` (neufs) ; adaptés : `tests/integration/res-pers-personnes.test.ts` (nature des écritures, trois tables,
  `distinct: []`), `tests/unit-web/res-pers-champ-personne.test.ts` et `tests/e2e/res-pers-personnes.spec.ts` (`distinct: []`), cette fiche.
  **Partagés (mes ajouts, annoncés)** : `src/core/access/catalog.ts` (bloc « RES-PERS — RES-PERS2 » : nature des cinq écritures, commentaire, deux
  entrées) ; `src/backend/modules/sync/recovery-fields.ts` (deux entrées `station(...)` et un commentaire, après `people.unmerge`) ;
  `docs/guide/06-risques-budget.md` (section des personnes seulement). **Passages bornés** : `src/backend/modules/access/service.ts` (un import,
  deux arguments) ; `src/backend/modules/backup/anonymize.ts` (une entrée après `people_aliases`, une collecte après celle de `people_aliases` ;
  aucune ligne existante modifiée). `WorkloadTab.tsx` et `WorkloadPanel.tsx` : **non touchés** (la relecture existante suffit, prouvé par l'e2e).

  **Vérifications exécutées**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS2`, au début et à la fin : « aucun chevauchement trouvé »
    (0 bloquant ; 2 « à examiner » UC-16 / UC-18 sans découpage au registre ; 4 informations de fichiers partagés avec RES-PERS, clos).
  - Rouges d'abord : `tests/unit/res-pers2-refus.test.ts` et `tests/integration/res-pers2-suite.test.ts` avant tout code — 27 échoués, 3 réussis
    (les trois qui décrivent l'état d'avant). Les essais d'écran ont été écrits après le code de l'écran : prouvés par l'e2e, pas par un rouge.
  - `npm run typecheck` : réussi. `npm run lint:boundaries` : « conformes ».
  - Essais du chantier (`res-pers*`, unité, intégration, écran) : 9 fichiers, tous réussis ; `res-pers2-suite` 17, `res-pers2-ecran` 9, `res-pers2-refus` 15 (113 essais sur les 9 fichiers).
  - **Suite vitest complète** (une seule exécution, 1 942 s) : 17 852 réussis, 20 échoués, 202 ignorés, 2 échecs attendus. Les 20 échecs :
    **1** attendu (`migrations-frozen`, complétude : demande 1) ; **19** hors chantier, tous dus au lecteur OneNote facultatif absent de ce
    conteneur (« Le lecteur OneNote facultatif est absent ») : `one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2,
    `formats-pieces` (unité 1, intégration 1), `formats-matrix` 1. Aucun fichier de ces essais n'est touché ; non rejoués sur la branche de départ.
    Sont donc passés dans cette exécution : `access` (unité et intégration), `acces-lecture-seule-regle`, `recovery-fields-inventory`,
    `f3b-garde-inventaire`, `connectors-portees`, `cal-personnes-ecrans`, charge (`finance`, `portfolio`, `cal-charge-*`),
    `acces-resume-projet-partiel`, sauvegarde et export. Deux essais ajoutés après cette exécution (export, variante de casse ; limite du
    point C) ont été lancés à part : réussis.
  - Mutations (une à la fois, essai relancé, fichier rétabli) — **10 tuées** : retirer accordé comme écriture ordinaire ; inscrire sans
    `anyScope` ; refus accordé à tout compte ; paire refusée encore proposée ; signalement de casse non tu ; liste non passée au recalcul du
    projet ; liste non passée au recalcul de la charge partagée ; forme exacte des noms d'un refus non collectée à l'export ; refus d'une paire
    déjà fusionnée accepté ; une fusion efface le refus. **1 survit** : retirer l'entrée `people_distinct` de `PERSON_NAME_TABLE_COLUMNS` ne
    fait échouer aucun essai, la collecte « forme exacte » couvrant déjà les mêmes valeurs (les deux mécanismes se recouvrent, comme pour
    `people_aliases`) ; l'entrée est gardée, demandée par la fiche.
  - e2e : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/res-pers2-suite.spec.ts
    tests/e2e/res-pers-personnes.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/pil-boutons-droits.spec.ts --trace off` : **5 réussis, 0 échoué,
    0 ignoré** (Linux, sans coffre). `res-pers2-suite` : (1) refuser, recharger l'écran, la proposition ne revient pas (projet et charge
    partagée), lever, elle revient, fusion volontaire d'une paire refusée ; (2) en équipe, un Responsable d'un seul projet inscrit, renomme,
    fusionne, défait, refuse, ne retire pas (ni à l'écran ni par le pont) ; un Observateur consulte ; l'Administrateur retire.

  **Limites**
  - Le refus vaut pour deux noms écrits ainsi (dit à l'écran et au guide) ; renommer ou retirer une personne ne touche pas les refus.
  - Un refus ne se pose que sur le **nom** d'une personne, pas sur une de ses autres écritures (les propositions portent sur le nom) : message dit.
  - Trois écritures de même forme sans accents ni casse : le signalement groupé ne se tait que si **chaque** paire est refusée (texte inchangé).
  - Lecteur partiel : la phrase « capacité appliquée… saisie sous son autre écriture » manque au recalcul (la capacité est appliquée) — épinglée
    par un essai et écrite au guide ; demande 3.
  - Écran : le bouton de refus s'ouvre depuis « Fusionner… », donc avec le droit de fusionner ; un rôle fait main qui n'accorderait que
    `people.markDistinct` peut l'appeler, mais l'écran ne le lui offre pas. De même, inscrire, renommer, lier et défaire suivent à l'écran le
    droit de fusionner (comme avant) ; le serveur décide à chaque appel.
  - Les refus sont propres au poste, comme la liste (aucune réplication, aucun événement).
  - Non vérifié : Windows ; produit assemblé après intégration ; poste à coffre.

  **Décisions ouvertes** : questions 1 (retirer par les responsables de projet) et 2 (portée : un seul projet tient la liste de l'espace) au
  propriétaire, choix prudents gardés tels qu'écrits ; demande 3 au coordinateur.

- 2026-11-19 — **Relance 1** (même branche, à la suite de `81a7e66`). Rien n'est annoncé clos : l'orchestrateur intègre et vérifie sur le
  produit assemblé. La session a été relancée une fois par le conteneur avant tout commit : le travail a été repris depuis l'arbre propre.

  **Décision confirmée (propriétaire, 2026-11-18, D-256, mot pour mot)** — question 1 : « Oui, eux aussi » ; question 2 : « Oui, ça me va ».
  Extension du point A par l'orchestrateur, écrite ci-dessus (point A, « Fichiers partagés », demande 2, questions 1 et 2).

  **Point 1 — retirer accordé aux responsables de projet : fait.**
  - `src/core/access/catalog.ts:1065` : `'people.remove': w('Retirer une personne de la liste', 'access', WS, { anyScope: true })` ; commentaire
    du bloc réécrit (l. 1050-1060). Libellé inchangé (sans le mot « écriture »). Aucune autre ligne du fichier.
  - `src/core/contracts/api/people.ts:24-25` : commentaire des droits (huit écritures ordinaires, plus aucune d'administration).
  - `src/renderer/features/people/PeopleList.tsx` : note « réservé à l'Administrateur » et son import retirés ; commentaires l. 94 et l. 257 ;
    `canRemove` toujours lu à part (l. 258) et seul à offrir le bouton (l. 228). La fenêtre de confirmation du retrait est gardée (l. 131-139).
  - `src/renderer/features/people/people-messages.ts` : `PEOPLE_REMOVE_NOTE` supprimé.
  - Essais : `tests/integration/res-pers2-suite.test.ts` l. 73 (catalogue : huit `write` + `anyScope`, liste des méthodes `people.*` lue au
    catalogue, aucune `admin`), l. 94 (le Responsable d'un seul projet retire, alias compris), l. 124 (refus gardés : `people.remove` refusé au
    Contributeur, au Valideur, à l'Observateur, au lecteur d'un projet, au compte sans attribution), l. 156 (« retirer refusé sous règle ») ;
    `tests/integration/res-pers-personnes.test.ts` (catalogue) ; `tests/unit-web/res-pers2-ecran.test.ts` l. 58-72 ;
    `tests/e2e/res-pers2-suite.spec.ts` l. 190-205 (Rita ouvre la fenêtre, « Garder » ne retire rien, puis retire) et l. 239-248 (Olga : ni
    bouton, ni accès par le pont).

  **Point 2 — guide : fait** (`docs/guide/06-risques-budget.md`, section des personnes seulement, l. 99-118 et l. 154). Dit : tout lecteur
  d'un projet lit les noms, les autres écritures et les « personnes distinctes » avec leur auteur, même venus d'un projet qu'il ne lit pas ;
  un Responsable d'un seul projet tient la liste de tout l'espace, comptes liés compris ; un rôle fait main « toutes les écritures » ou
  « Comptes et droits » en écriture la tient aussi, même limité à un projet, un type ou un objet ; retirer efface les autres écritures et leur
  signature (qui, quand) sans trace ni événement, et ne se défait pas ; comment ne pas donner ce droit.

  **Point 3 — ordre des paires : fait.** `src/backend/modules/people/service.ts` : `distinctOf` (l. 245-247) cherche la paire dans les deux
  ordres par `sameName`, comme `isDistinctPair` ; `markDistinct` l'emploie pour la redite (l. 260) ; `unmarkDistinct` l'emploie (l. 271) et
  supprime la ligne **telle qu'elle est enregistrée** (l. 273). Essai : `res-pers2-suite.test.ts` l. 312 (ligne posée à l'envers : proposition
  tue, redite sans doublon inversé, levée sans `NOT_FOUND`, dans les deux sens d'appel). Aucune migration : la clé primaire reste `(name_a, name_b)`.

  **Point 4 — essais manquants : faits.**
  - Rôle fait main « groupe `access` en écriture », sur un seul projet : tient la liste, retirer compris, sans l'administration des comptes
    (`res-pers2-suite.test.ts` l. 178).
  - « Capacité nommée seule » : `people.remove` nommée accorde retirer et rien d'autre ; `people.add` nommée n'accorde pas retirer (l. 188).
  - Écriture limitée à un seul objet, et à un seul type : accordée, retirer compris, comme dit au guide (l. 207).
  - Borne `PEOPLE_DISTINCT_MAX` : accepté à 1 999 lignes, refusé à 2 000 avec le message, redite sans effet à la borne, place rendue par une
    levée (l. 288 ; lignes posées directement en base, 2 000 appels étant trop lents).
  - Rendu réel (`renderToStaticMarkup` de `PeopleList`, lectures `useQuery` servies par l'essai, le reste est le vrai code) :
    `tests/unit-web/res-pers2-ecran.test.ts` l. 81-118 — cinq cas selon les droits lus.

  **Non fait, sur consigne** : empreinte de `people.0002_distinct` (demande 1, déjà versée) ; ligne du § 8 de `CONTRACTS.md` (texte de la
  demande 2 mis à jour) ; registre et STATUS ; variante de casse du nom de l'exportateur (`anonymize.ts`, demande 4 nouvelle). `presets.ts`,
  `recovery-fields.ts`, `access/service.ts`, `anonymize.ts`, `.github/` : non touchés à cette relance.

  **Commandes exécutées et décomptes (recopiés des sorties ; un seul vitest à la fois)**
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS2`, au début et à la fin : « Verdict : aucun chevauchement
    trouvé » (0 bloquant nouveau, 0 déjà connu, 2 à examiner, 4 informations), deux fois.
  - `npm ci` (le conteneur n'avait pas de `node_modules`) : sortie 0.
  - **Rouges d'abord** (essais écrits avant le code) : `npx vitest run tests/integration/res-pers2-suite.test.ts` — « Tests 7 failed | 15
    passed (22) » (catalogue ; Responsable qui retire ; rôle « toutes les écritures » sur un projet ; groupe `access` ; capacité nommée ;
    objet et type ; ordre des paires) ; `tests/integration/res-pers-personnes.test.ts` — « 1 failed | 11 passed (12) » ;
    `tests/unit-web/res-pers2-ecran.test.ts` — « 2 failed | 12 passed (14) » (constante encore là ; note encore rendue). **Pas de rouge**
    pour l'essai de la borne (le refus à la borne existait : l'essai manquait, prouvé par mutation) ni pour l'e2e (lancé une seule fois, après le code).
  - **Verts** : les mêmes trois fichiers — « 22 passed (22) », « 12 passed (12) », « 14 passed (14) ».
  - **Mutations** (une à la fois, fichier rétabli, `git status` relu) — **9 tuées, 0 survit** : retirer sans `anyScope` (6 échoués sur 22) ;
    retirer laissé en `admin` (6 échoués sur 22, et 1 sur 12 dans `res-pers-personnes`) ; paire cherchée dans un seul ordre (1) ; paire
    supprimée dans l'ordre du jour seulement (1) ; borne décalée d'une ligne (1) ; borne jamais appliquée (3) ; bouton « Retirer » offert
    sans le droit de retirer (2, dont le rendu réel) ; bouton offert avant que le droit soit lu (1 : la garde de source seule — le rendu réel
    ne l'atteint pas, les gestes dépendant d'abord du droit de fusionner).
  - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d'architecture : conformes. »
  - Rejeux demandés, tous « 1 passed (1) » fichier par fichier : `tests/unit/access.test.ts` 26 ; `tests/integration/access.test.ts` 10 ;
    `tests/unit/acces-lecture-seule-regle.test.ts` 21 ; `tests/unit-web/pil-boutons-droits.test.ts` 15. En plus : `cal-mots-depart` 7 (lit le
    guide) ; `recovery-fields-inventory` 14 ; `f3b-garde-inventaire` 22 ; `cal-personnes-ecrans` 12 ; `connectors-portees` 1 ;
    `access-review-m2` 7 ; `t10-sans-methode-ecriture` 6 ; `partage-projet` 16 ; `access-precisions-m` 4 ; `access-ui-precisions` 2 ;
    `access-precisions-mission3` 4 ; les neuf fichiers `res-pers*` : 12, 12, 22, 13, 6, 14, 11, 18, 15 (123 essais).
  - `node scripts/build.mjs` : sortie 0 ; puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/res-pers2-suite.spec.ts
    tests/e2e/res-pers-personnes.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/pil-boutons-droits.spec.ts --trace off` : « 5 passed (32.4s) »,
    sortie 0 (Linux, sans coffre). `team-setup` passe : aucun libellé de droit ne contient « écriture ».
  - **Non exécuté** : la suite vitest complète (seuls les fichiers ci-dessus) ; Windows ; aucune exécution GitHub Actions.

  **Limites (ajoutées ou changées)**
  - Retirer une personne efface ses alias signés sans trace : dit au guide, non corrigé (aucun Journal des fusions : hors périmètre, point E).
  - L'écran n'offre « Retirer » qu'avec le droit de fusionner **et** celui de retirer : un rôle fait main « `people.remove` nommée seule »
    peut retirer par le serveur, pas par l'écran (essai de rendu l. 105 ; dit au guide).
  - `PeopleState.distinct` reste lu par tout lecteur d'un projet (noms et auteur) : dit au guide, inchangé.
  - Une ligne `people_distinct` écrite à l'envers est rendue telle quelle par `people.list` (ordre d'origine gardé, non réécrit).
  - Non vérifié : produit assemblé après intégration ; Windows ; poste à coffre ; deux postes.

  **Décisions ouvertes** : aucune question nouvelle au propriétaire. Demandes au coordinateur : 1 (déjà versée), 2 (texte mis à jour), 3
  (inchangée), 4 (nouvelle, zone SAV).
- 2026-11-19 — **Relance 1, seconde exécution (contre-vérification de `a363773`)**. Une seconde session a reçu la même consigne de relance et a
  refait le travail sans savoir que `a363773` était déjà poussé ; son push a été refusé (branche distante en avance). Les deux versions étant
  équivalentes (même ligne du catalogue, même recherche de la paire dans les deux ordres), **le doublon n'a pas été poussé ni fusionné** : la
  branche reste celle de `a363773`, aucun fichier de code ou d'essai n'est changé par cette entrée. À l'orchestrateur : une seule relance suffisait.

  **Résultat vérifié sur `a363773`** (conteneur neuf, `npm ci`, un seul vitest à la fois) :
  - `node scripts/controle/check-overlaps.mjs --statique --chantier RES-PERS2` : « Verdict : aucun chevauchement trouvé ».
  - `npx vitest run` sur `res-pers2-suite`, `res-pers-personnes` (intégration), `res-pers2-ecran`, `access` (unité et intégration),
    `acces-lecture-seule-regle` : « Test Files 6 passed (6) ; Tests 105 passed (105) ».
  - `npm run typecheck` : sortie 0. `npm run lint:boundaries` : « Frontières d'architecture : conformes. »
  - **Rouge de l'e2e, qui manquait** (par mutation, fichier rétabli par `git checkout`, `git status` vide) : `people.remove` remis en `a(...)`,
    `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/res-pers2-suite.spec.ts --trace off` →
    « 1 failed, 1 passed » (attente du bouton « Retirer Bob Passage de la liste », non offert à Rita).
  - Catalogue rétabli, produit reconstruit, les quatre parcours (`res-pers2-suite`, `res-pers-personnes`, `team-setup`, `pil-boutons-droits`) :
    « 5 passed (36.1s) », sortie 0.

  **Constats de la version écartée, non repris dans le code** (à décider, rien n'est fait) :
  - si une paire refusée existait déjà dans les deux ordres (doublon inversé écrit avant la correction du point 3), `unmarkDistinct` n'en retire
    qu'une ligne par appel : il faut lever deux fois. Cas très improbable (la fonction n'est pas encore intégrée), non essayé sur `a363773`.
  - trace d'un retrait : `people.remove` efface les autres écritures signées sans trace, et tout responsable de projet le peut désormais (dit au
    guide). Une trace ou une garde de plus serait une décision du propriétaire (point E : Journal des fusions hors périmètre).

  **Limites** : suite vitest complète non rejouée ; Windows, poste à coffre et produit assemblé non vérifiés.
