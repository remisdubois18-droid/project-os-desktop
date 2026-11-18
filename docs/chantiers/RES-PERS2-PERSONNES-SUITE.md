# RES-PERS2 — Personnes : liste tenue par les chefs de projet, refus mémorisé, charge en lecture partielle

- **Branche** : `claude/res-pers2`
- **UC** : UC-18, UC-16
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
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
- `people.remove` **reste « administration »** : la mission ne cite pas « retirer » (question 1). `people.list` inchangée.
- `presets.ts` **n'est pas modifié** (il n'en a pas besoin) ; aucun groupe nouveau ; la portée est l'espace : la liste est commune à
  l'espace, un chef de projet attribué sur un projet la tient pour tout l'espace (question 2).
- À l'écran : `PEOPLE_NO_RIGHT` (`people-messages.ts` l. 13, « seul l'Administrateur l'écrit ») et la ligne du guide l. 118 deviennent
  fausses : les réécrire (« l'Administrateur et les responsables de projet »). L'écran lit déjà le droit par `permissionFor` /
  `callIfAllowed` (`merge-dialog.tsx` l. 66-75, `PeopleList.tsx`) : aucune règle de rôle codée dans l'écran.
- Essais à adapter (attribués) : `tests/integration/res-pers-personnes.test.ts` l. 170-200 (« écritures d'administration ») ; ajouter un
  rôle copié du préréglage `responsable-projet` attribué sur **un** projet, qui écrit ; un Contributeur qui n'écrit pas ; `people.remove`
  refusé au Responsable. Rejouer aussi `tests/unit/access.test.ts`, `tests/integration/access.test.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`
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

(aucune pour l'instant)

## Questions au propriétaire

1. **Retirer une personne de la liste** : la mission cite inscrire, renommer, lier, fusionner, défaire une fusion — pas retirer. Choix
   prudent gardé : retirer reste à l'Administrateur. Les responsables de projet doivent-ils aussi pouvoir retirer une personne ?
2. **Portée** : la liste est commune à l'espace ; avec la règle proposée, un responsable de projet attribué sur **un seul** projet tient la
   liste de tout l'espace (et tout rôle fait main qui accorde « toutes les écritures » aussi, **même limité à un seul objet ou à
   un seul type d'élément** : `grantsFor` compte toutes les portées sans règle). Cela vous convient-il ? Choix gardé en attendant :
   la règle proposée ci-dessus, écrite au guide.

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
