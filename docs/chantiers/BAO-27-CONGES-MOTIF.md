# BAO-27 — Congés : demande et validation, sans motif, sur un poste

> **Périmètre fixé par le propriétaire le 2026-11-19 (D-259, par bouton, mot pour mot) : « Sans motif, sur un poste ».**
> Question posée : « Congés avec motif : en 2026 vous aviez décidé « jamais de motif »… la validation par une autre personne ne
> passe pas encore entre les postes, et le partage en équipe est reporté. Que faire ? » ; option retenue : « Demande et
> validation des congés entre comptes d'un même poste, toujours sans motif (« jamais de motif » gardé) ».
> Conséquences : **D-136 Q2 et Q6 restent entières** (`docs/DECISIONS.md`, ligne D-136 ; `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md`
> l. 30, 34, 205-213) : **aucun motif, sous aucune forme** (ni catégorie, ni texte, ni commentaire de refus). L'en-tête du
> contrat (`src/core/contracts/api/workcal.ts` l. 10-14, « jamais de motif ») et les tables existantes ne changent pas. La
> demande et sa décision **restent sur le poste** où elles sont faites ; seule l'absence validée passe entre les postes, par le
> chemin d'aujourd'hui (`workcal.setPerson`). Le nom du fichier garde « MOTIF » pour ne pas casser les renvois.

- **Préalables** : aucun préalable bloquant. Passages de la coordination sur le module `workcal` (CAL-JOURS-DE-TRAVAIL est
  clos). Pour l'export : demande à SAV (zone active) sur `export.ts` ; `anonymize.ts` reste à SAV-ANON-COURRIELS seul.
  L'étape 1 (essai « rien ne part du poste ») se fait en premier.
- **Branche** : `claude/bao-27-conges`
- **UC** : UC-18 (ressources et charge : une absence validée compte comme aujourd'hui) ; UC-36 (droits : qui valide, qui lit
  une demande) ; UC-37 (trace de la demande et de la décision, lue par les seuls intéressés) ; UC-03 (export). D'après
  `docs/USE_CASES.md` l. 11, 36, 69, 70. Aucun UC n'est clos par ce chantier.
- **État** : actif — session lancée le 2026-11-19 (moment A, D-259) ; étapes 1 à 5 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; aucune étape suivante n'est inscrite à la fiche
- **Niveau du modèle** : **niveau 3, Fable 5.2 (confirmé par la coordination le 2026-11-19).** Raison : droits d'accès (lecture
  réservée à la personne et à qui valide, décision par un autre compte, piège des préréglages) et données propres au poste.
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : « Maintenant aussi », pour le groupe des outils
  secondaires, puis « Sans motif, sur un poste » (ci-dessus). Source : ligne BAO-27 du relevé
  `docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` (l. 56), dont la partie « avec motif » **n'est pas retenue**.

  Le chantier ajoute à la rubrique « Mes jours de travail », **en espace d'équipe, entre les comptes d'un même poste** :
  1. **Essai d'abord : rien de la demande ne part du poste** (remplace l'ancienne étape 0 sur la portée entre postes, devenue
     sans objet). Table propre au poste et méthodes non captées : voir « Ce qui reste local, ce qui passe entre les postes ».
  2. **Demander.** Une personne qui a un compte demande une absence pour elle-même : dates et partie de journée (journée,
     matin, après-midi). **Rien d'autre** : ni motif, ni commentaire. Tant qu'elle n'est pas validée **et inscrite**, la
     demande **ne change aucun calcul** (échéances, charge, Gantt, `workcal.get`). La personne peut la retirer tant qu'elle
     n'est pas décidée.
  3. **Valider ou refuser : toujours un geste humain.** Qui valide (proposition appliquée, question 1) : un Administrateur, ou
     le responsable (N+1) du compte s'il est renseigné. Il clique « Valider » ou « Refuser », sans texte. Le produit ne valide
     jamais seul, même après un délai ; personne ne valide sa propre demande.
  4. **Inscrire l'absence validée, par l'écrivain d'aujourd'hui.** L'absence n'existe que lorsqu'elle est écrite par
     `workcal.setPerson`, **inchangée**, appelée par un compte qui en a déjà le droit : l'Administrateur qui vient de valider
     (dans la foulée), sinon la personne elle-même (« Validée par Paul — Inscrire dans mes jours »). Aucun droit nouveau sur
     `setPerson`, aucun second écrivain.
  5. **La demande est facultative** (proposition appliquée, question 2) : chacun écrit toujours ses propres absences
     (D-136 Q2). L'écran dit « la validation est une aide ; elle n'est pas exigée ».

  **Hors mission** : tout motif ; toute demande ou décision qui passerait d'un poste à un autre (le partage en équipe entre
  postes est reporté par le propriétaire) ; l'espace individuel (une seule personne : ni demande ni validation, rien ne
  change) ; une personne sans compte (un nom : l'Administrateur écrit ses jours, comme aujourd'hui) ; notifications (BAO-21).

## Résultats attendus

- **Rien ne part du poste** (`tests/integration/bao27-poste.test.ts`, en premier) : après une demande, un retrait, un refus et
  une validation, aucune ligne de `sync_ops` ne porte une méthode `workcal.leave*` ; la table des demandes est absente de
  l'état initial, de l'état réduit et d'un espace rejoint ; la seule opération captée est l'ordinaire `workcal.setPerson` de
  l'absence inscrite, identique à une saisie directe (mêmes paramètres, même événement `workcal.person_set` sans date).
- **Aucun motif** : aucune colonne de texte libre dans la table nouvelle (essai qui lit le schéma migré) ; les schémas stricts
  refusent tout champ en plus (`reason`, `comment`, `note`…) ; l'en-tête du contrat et les types existants sont inchangés.
- **Demande et décision** (`tests/integration/bao27-conges.test.ts`, espace d'équipe simulé, un poste) :
  - une demande en attente, refusée, retirée, ou validée mais pas encore inscrite ne change ni `workcal.get`, ni la charge,
    ni les échéances ;
  - après « Valider » par un Administrateur, l'absence est inscrite par `workcal.setPerson` et l'état de la demande le dit
    (« inscrite », calculé en relisant `workcal_person_days`, jamais une marque à part) ; après « Valider » par un responsable
    non administrateur, la demande est « validée, à inscrire » et la personne l'inscrit elle-même ;
  - personne ne valide sa propre demande (Administrateur compris) ; un compte qui n'est ni la personne ni qui valide ne lit
    rien et ne décide rien : refus `FORBIDDEN` **sans rien apprendre** (ni nom, ni existence, ni date), même message pour
    « n'existe pas » et « pas le droit » ;
  - le droit de valider est **revérifié à chaque appel** (Administrateur rétrogradé, responsable changé : plus de lecture ni
    de décision) ;
  - une demande déjà décidée ne se décide pas deux fois (`rev`) ; une demande retirée ne se valide pas ;
  - aucun délai, aucun minuteur ne valide une demande (essai qui avance l'horloge de la session).
- **Visibilité** : un compte Responsable de projet, Contributeur, Valideur ou Observateur, et le mode « lit tout l'espace »,
  qui ont pourtant toutes les lectures, ne lisent aucune demande d'autrui (essai sur chaque préréglage de
  `src/core/access/presets.ts`). `workcal.get` et `workcal.people` ne portent jamais de demande (essai qui fouille la réponse).
- **Trace** (proposition appliquée, question 3) : qui a demandé, qui a décidé et quand sont gardés **dans la demande**, lue
  par la personne et qui valide seulement ; **aucun événement de demande, de retrait ni de refus dans `events`** (essai qui
  fouille `events` avec un troisième compte). L'absence inscrite garde l'événement existant, sans date.
- **Export** : export JSON et export anonymisé sans aucune demande (essai qui cherche le nom de la table et une date de
  demande refusée dans le fichier) ; la sauvegarde complète restaurée sur ce poste rend les demandes (essai). Intégration
  interdite tant que l'exclusion (`export.ts`, demande à SAV) n'est pas versée et cet essai vert.
- **Assistant et fichier du projet** : la table n'est lisible par aucun assistant (essai sur les classes de données d'AP-T15)
  et n'entre dans aucun fichier de projet ni prêt (`tests/unit/f1a-classement-tables.test.ts` rejoué).
- **Écran** (e2e `tests/e2e/bao27-conges.spec.ts`, trois comptes sur un même poste, avec relance) : Marie demande, Paul
  (Administrateur) voit la demande en attente, valide, l'absence est inscrite, Marie voit « validée et inscrite » ; un
  troisième compte ne voit que les dates de l'absence, comme aujourd'hui, et rien de la demande. L'écran dit « Cette demande
  reste sur ce poste ». Accessible au clavier ; aucune lecture facultative « pour voir » (`callIfAllowed`/`permissionFor`).
- Rouges d'abord, au moins trois mutations tuées (par exemple : retirer le filtre par compte, laisser valider sa propre
  demande, ne pas revérifier le droit de valider) ; `npm run typecheck`, `npm run lint:boundaries` et les essais touchés
  verts ; guide mis à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/domain/leave.ts` (nouveau : bornes et règles pures de la demande, états, qui peut décider)
- `src/backend/modules/workcal/leave.ts` (nouveau : service des demandes ; peut être découpé en `leave-*.ts`)
- `src/backend/modules/workcal/leave-migration.ts` (nouveau : texte de la migration, appelé depuis `migrations.ts`)
- `src/renderer/features/workdays/leave/**` (nouveau : écrans de la demande et de la validation)
- `tests/unit/bao27-*.test.ts`
- `tests/integration/bao27-*.test.ts`
- `tests/unit-web/bao27-*.test.ts`
- `tests/unit-web/bao27-*.test.tsx`
- `tests/e2e/bao27-*.spec.ts`
- `tests/fixtures/bao27/**`
- `docs/chantiers/BAO-27-CONGES-MOTIF.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : un bloc `// --- Chantier BAO-27 (D-259) …` / `// --- Fin du bloc BAO-27. ---` **juste après
  `'workcal.setPerson'`** (l. 473-481), dans le groupe `workcal` existant. **Aucun groupe nouveau** dans `ACCESS_GROUPS`
  (l. 68-99). Forme proposée : comme `workcal.setPerson`, entrées `always(…)` avec `callerChecked: true` et la phrase de la règle,
  car le droit réel est jugé **par le service** (la personne, ou qui valide), jamais par le catalogue (voir le piège des
  préréglages).
- `src/backend/modules/sync/recovery-fields.ts` (zone SD) et `tests/integration/f3b-garde-inventaire.test.ts` : **seulement si
  leurs essais d'inventaire l'exigent** pour des méthodes non captées (joue-les d'abord). Dans ce cas : un bloc commenté
  « BAO-27 (D-259) » juste après `'workcal.setPerson': none(),` (l. 199), entrées `none()` (rien à verser) ; et dans
  `EXCEPTIONS` (l. 92 et suivantes), raison « demande propre au poste, pas d'une ligne de projet » (modèle l. 101). Rien d'autre.
- `docs/guide/13-comptes-equipe.md` : une section nouvelle « Demander une absence et la faire valider (sur ce poste) » **après**
  la section « Jours de travail de chaque personne » et sa sous-section « Jours de travail de l'équipe » (l. 237-295), avant
  « Refus et aperçu des permissions » (l. 296). **Aucune phrase existante modifiée** (« sans motif » reste vrai).

## Passages bornés

Le module `workcal` appartient à CAL-JOURS-DE-TRAVAIL, **clos** : la coordination accorde ces passages pour la durée du chantier.

- `src/core/contracts/api/workcal.ts` (contrat du module) : **ajouts seuls**. Une ligne à la fin de l'en-tête (demande et
  validation propres au poste, D-259, « jamais de motif » gardé) ; types et schémas stricts des méthodes nouvelles (par
  exemple `workcal.leaveRequest`, `workcal.leaveWithdraw`, `workcal.leaveDecide`, `workcal.leaves`), dans `workcalParams` et
  le type `WorkcalApi`. Le passage « jamais de motif » (l. 10-14) et les types existants (`WorkcalState`, `WorkcalPerson`,
  `WorkcalSpan`…) ne changent pas.
- `src/backend/modules/workcal/index.ts` : les gestionnaires des méthodes nouvelles (passant par `guard()`, l. 19-30) ; dans
  `replication` (l. 55), `stationTables: ['workcal_leave_requests']` et `uncapturedMethods` avec le **nom exact** de chaque
  méthode nouvelle (jamais `workcal.*` : `setTeam` et `setPerson` restent captées) ; une ligne de commentaire. `TABLES` (l. 39)
  et `tableScopes` ne reçoivent **pas** la table nouvelle (une table propre au poste n'a pas de portée).
- `src/backend/modules/workcal/migrations.ts` : une migration nouvelle `workcal.0005_leave_requests` **à la fin du tableau**
  (après `workcal.0004_project_copies`, l. 121), qui appelle le texte de `leave-migration.ts`. Aucune migration existante modifiée.
- `src/backend/modules/workcal/service.ts` : **aucun passage.** `setPerson` (l. 199-276) et `writesForOthers` (l. 86-88) ne
  changent pas. Si un besoin apparaît, arrête-toi et écris une demande.
- `src/renderer/features/workdays/index.tsx` : dans `render` (l. 19-24), un composant `<LeaveRequests />` de
  `workdays/leave/`, entre `<MyWorkDaysPage />` et `<WorkDaysPage />`, et son import. Rien d'autre.
- `src/backend/modules/backup/export.ts` (zone **SAV**, active) : **demande**, pas de passage d'office : ajouter
  `workcal_leave_requests` à `STATION_ONLY_TABLES` (l. 54), la sauvegarde complète la gardant. Aujourd'hui toute table nouvelle
  part d'office dans l'export JSON (l. 92, 111). À accorder par la coordination après accord de SAV.
- `src/backend/modules/backup/anonymize.ts` : tenu **seul** par SAV-ANON-COURRIELS pendant la vague : **n'y touche pas.** Une
  fois la table exclue de l'export, l'export anonymisé n'a rien à traiter ; si son inventaire fermé des tables nominatives
  rougit pour la table nouvelle, demande.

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

## Précisions du moment A pour BAO-27

**Ce qui reste local, ce qui passe entre les postes (vérifié sur le code de la réplication, tête `4963815d`)**

- **Local, jamais envoyé** : la table `workcal_leave_requests` et les méthodes `workcal.leave*`. Le mécanisme existe : une
  table `stationTables` « ne quitte jamais le poste par la synchronisation », `sync` la retire de l'état initial du point et
  après `sync.join` (`src/backend/modules/types.ts` l. 283-286) ; une méthode listée dans `uncapturedMethods` n'est jamais
  captée (l. 278-281, 322 ; motifs : nom exact). Précédents : `src/backend/modules/people/index.ts` l. 45 (tables du poste),
  `src/backend/modules/meetings/index.ts` l. 123 (noms exacts à côté de méthodes captées).
- **Ce qu'il ne faut pas faire** (constat de la relecture) : une table répliquée de portée compte. Une opération dont les
  lignes désignent deux comptes n'est servie à personne (`src/backend/sync-server/authority.ts` l. 2892-2897) et une opération
  qui mêle portée compte et portée espace est retenue (l. 1722-1724). Rien de cela n'est employé ici.
- **Passe entre les postes, comme aujourd'hui** : la seule absence inscrite, par l'opération ordinaire `workcal.setPerson`
  (captée telle quelle, valeurs absolues, `src/backend/modules/workcal/index.ts` l. 46-55), événement `workcal.person_set`
  sans date (`service.ts` l. 273-274). Vue des autres postes, une absence validée ne se distingue pas d'une absence saisie.
- **Deux temps, jamais une transaction commune** : (a) `workcal.leaveDecide` change l'état de la demande, sur le poste ;
  (b) l'écran appelle ensuite l'ordinaire `workcal.setPerson`, sous le compte qui en a le droit. La décision **n'appelle pas**
  `setPerson` depuis une méthode non captée (l'écriture de `workcal_person_days` échapperait à la capture et les postes
  divergeraient). Si (b) échoue ou n'est pas fait, la demande reste « validée, à inscrire », avec le bouton ; aucun calcul
  ne change tant que l'absence n'est pas inscrite. « Inscrite » se calcule en relisant `workcal_person_days` (absence active
  aux mêmes dates et à la même partie de journée), sans marque à part.
- `setPerson` écrit la liste **entière** des absences (valeurs absolues) : relis l'état juste avant d'ajouter l'absence
  demandée, pour ne rien retirer de ce qui a été saisi entre-temps.
- Limite à écrire à l'écran et au guide : dans une équipe à plusieurs postes, la demande n'est visible que sur le poste où
  elle a été faite ; qui valide doit ouvrir son compte sur ce poste. Le travail à plusieurs postes n'est de toute façon pas
  disponible de bout en bout (guide 13, l. 313).

**Ce qui existe et ne doit pas être réécrit (règle CH-12)**

- Écrivain unique des jours d'une personne : `WorkcalService.setPerson` (`src/backend/modules/workcal/service.ts` l. 199-276) :
  identifiants déterministes tirés des dates, retrait marqué et restaurable (D-64), refus `deny` inscrit au Journal du poste
  sans nommer la personne visée (l. 278-285). Droits : la personne (jours rattachés à son compte, `a:<compte>`) ou
  l'Administrateur (`writesForOthers`, l. 86-88) ; une personne sans compte : l'Administrateur seul (D-150).
- Résolution du calendrier : `calendarFor` (`src/core/domain/workcal-resolve.ts`) : inchangée. Une demande n'y entre jamais.
- Prêt d'un projet (CAL-i) : ne touche pas `src/backend/modules/workcal/lent.ts` ni `src/core/domain/workcal-lent.ts`.
  Rejoue `tests/unit/cal-pret-non-servie.test.ts` et les essais `cal-pret-*`.
- Écran : `src/renderer/features/workdays/MyWorkDaysPage.tsx`, `PersonDaysEditor.tsx`, `WorkDaysPage.tsx` : non modifiés. Une
  rubrique seulement (« Mes jours de travail », `workdays/index.tsx` l. 13-24) : aucune rubrique nouvelle au menu.
- Frontières : un module d'interface n'importe pas un autre module (`scripts/check-boundaries.mjs` l. 121-126) ; c'est pourquoi
  l'écran vit dans `features/workdays/leave/`.

**Forme proposée (à confirmer par la session sur le code)**

- Une table propre au poste, **sans aucune colonne de texte libre** : `workcal_leave_requests` : `id`, `account` (compte de la
  personne), `from_day`, `to_day`, `part` (`CHECK`), `status` (`pending`, `approved`, `refused`, `withdrawn`, `CHECK`),
  `decided_by`, `decided_at`, `rev`, `created_at`, `created_by`, `updated_at`, `updated_by`. Comptes désignés par leur
  identifiant. Aucune colonne `reason`, `comment` ni `note`.
- Rien n'est supprimé (D-64) : une demande retirée ou refusée reste, marquée par son état.
- Refus : sans texte. La personne voit « refusée par Paul le 20 novembre 2026 ».
- Rien n'est notifié hors de la rubrique : l'écran de qui valide montre le nombre de demandes en attente. BAO-21 pourra s'y
  brancher plus tard ; ne touche à aucun de ses fichiers.

**Qui valide (proposition appliquée, question 1)**

- Un compte **Administrateur** (`writesForOthers`, `service.ts` l. 86-88), ou le **responsable (N+1)** du compte de la personne
  s'il est renseigné (`access.0004_manager`, colonne `manager_id` ; guide 13 l. 209-223). Le responsable direct seulement, pas
  toute la chaîne. Lu à chaque appel, jamais recopié dans la demande : un changement de responsable ou une rétrogradation vaut
  aussitôt.
- Un responsable non administrateur **ne peut pas** écrire les jours d'autrui : `setPerson` le refuserait (l. 218). Ne
  contourne pas ce refus : c'est la personne qui inscrit l'absence validée (point 4 de la mission).
- Personne ne valide sa propre demande. Un Administrateur seul dans l'équipe, sans responsable : sa demande ne peut être
  validée par personne ; la demande étant facultative, il écrit ses jours directement, et l'écran le dit.

**Piège des préréglages (droits)**

- « Responsable de projet », « Contributeur », « Valideur » et « Observateur » reçoivent **toutes les lectures** du catalogue
  (`src/core/access/presets.ts` l. 26-75). Une lecture de demandes inscrite comme une lecture ordinaire `r(…)` leur serait donc
  accordée. La confidentialité ne repose **que sur le service** : il ne rend que les demandes de l'appelant et celles qu'il a
  le droit de valider à cet instant. Essai sur chaque préréglage, et sur le mode « lit tout l'espace » (PMO, DSI).
- Un refus ne doit rien apprendre : même message pour « n'existe pas » et « pas le droit » (modèle `deny`, l. 278-285).
- Limite à écrire au guide : ces droits sont locaux et sans authentification, et les fichiers de l'espace se lisent hors de
  l'application (guide 13 l. 228-230) ; plusieurs comptes partagent ici le même disque.

**Trace (proposition appliquée, question 3)**

- Un événement sans projet est reçu par tout lecteur (`service.ts` l. 273-274) : n'écris **aucun** événement de demande, de
  retrait, de refus ni de validation dans `events`. La trace (qui, quand) vit dans la demande, lue par la personne et qui
  valide. L'absence inscrite garde l'événement existant `workcal.person_set`, sans date.

**Inventaires et listes figées à tenir**

- `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts` et
  `tests/integration/f3b-garde-inventaire.test.ts` : à rejouer d'abord ; ajout seulement s'ils l'exigent (voir « Fichiers
  partagés »).
- `tests/unit/migrations-frozen.test.ts` : rien à ajouter (la migration est figée à l'intégration par l'orchestrateur).
- `tests/integration/connectors-portees.test.ts` et `tests/integration/cal-workcal-portees.test.ts` : à rejouer (le second fige
  peut-être la liste des tables de `workcal` : s'il rougit, demande).
- `tests/unit/presets-sans-assistant.test.ts` : à rejouer ; aucune lecture nouvelle ne doit entrer dans l'assistant.
- Catalogue `src/core/access/catalog.ts` : bloc commenté au nom du chantier, groupe `workcal`, aucun groupe nouveau.
- Export et export anonymisé : voir « Passages bornés » (demandes).
- Essais des chantiers CAL (`tests/integration/cal-workcal-*.test.ts`, `tests/unit/cal-*.test.ts`) : ils doivent **rester verts
  sans changement**. S'il en rougit un pour une raison légitime, écris une demande : l'orchestrateur l'adapte.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-27`.

**Chevauchements de la vague**

- BAO-5 (fiche ressource) : ne touche pas au module `people` ; le responsable (N+1) est lu dans les comptes, pas ailleurs.
- BAO-4 (temps passés) : une absence inscrite réduit la capacité comme aujourd'hui ; rien à faire ici.
- BAO-21 (notifications, visa) : aucun fichier commun ; branchement plus tard.

## Demandes au coordinateur

1. **À SAV, par la coordination — `src/backend/modules/backup/export.ts` (bloquant pour l'intégration).** Ajouter
   `'workcal_leave_requests'` à `STATION_ONLY_TABLES` (l. 54), la sauvegarde complète la gardant. Sans cela l'export JSON
   porte la table et les dates des demandes : l'essai `tests/integration/bao27-export.test.ts` (« export JSON et export
   anonymisé : aucune demande ») est **rouge** sur cette branche, exprès. Vérifié à blanc le 2026-11-19 : avec cette seule
   ligne (posée puis retirée, non versée), les quatre essais du fichier sont verts, export anonymisé compris ;
   `anonymize.ts` n'a rien à traiter et n'a pas été touché.
2. **À l'orchestrateur — `tests/unit/migrations-frozen.test.ts`.** L'essai de complétude rougit pour
   `workcal.0005_leave_requests` (attendu : la migration est figée à l'intégration, fiche « Inventaires »).
3. **À l'orchestrateur (essais du chantier CAL, clos) — deux listes figées rougissent pour une raison légitime :**
   - `tests/integration/cal-rythme-equipe-api.test.ts` l. 192 : liste des migrations de `workcal` (ajouter
     `workcal.0005_leave_requests`) ;
   - `tests/integration/cal-personnes-fuites.test.ts` l. 187 : liste des méthodes `workcal.*` de `RECOVERY_FIELDS`
     (ajouter `workcal.leaveDecide`, `workcal.leaveRequest`, `workcal.leaveWithdraw`, toutes `none()`).
   Aucun autre essai `cal-*` ne rougit ; je n'y ai pas touché.
4. **Constat pour la coordination (zone SD), sans demande de changement.** Une méthode déclarée dans `uncapturedMethods`
   qui écrit laisse quand même une ligne au journal de synchronisation du poste (`sync_ops`, état « locale », avec la
   méthode et ses paramètres), dès que le poste est inscrit. La fiche attendait « aucune ligne de `sync_ops` ne porte une
   méthode `workcal.leave*` » : pour le tenir sans toucher à `sync`, le service écrit **hors opération**
   (`session.outsideOperation`, déjà employé par le refus de `setPerson`). La déclaration `uncapturedMethods` est gardée
   en plus.
5. **À la coordination (zone du catalogue) — `tests/unit/access.test.ts` l. 177.** Le plafond des méthodes « toujours
   permises » (85) est dépassé de quatre : `workcal.leaves`, `workcal.leaveRequest`, `workcal.leaveWithdraw`,
   `workcal.leaveDecide`, inscrites sous la forme que la fiche propose (`always(…)`, `callerChecked: true`). Demande :
   relever le plafond à 89 avec le motif : « BAO-27 (D-259) : demandes d'absence propres au poste ; permises à tout
   compte au catalogue, le **service** ne rend que les demandes de l'appelant et celles qu'il peut valider à cet
   instant, et refuse toute décision d'un compte qui n'est ni Administrateur ni responsable (N+1) direct ; jamais un
   contenu de projet ». Si la coordination préfère une autre forme d'entrée au catalogue, la confidentialité n'en
   dépend pas (elle est dans le service), mais une lecture ordinaire `r(…)` afficherait un droit que le service
   n'honore pas.

## Questions au propriétaire

Aucune ne bloque le lancement : la proposition prudente est appliquée, et se renverse sans perte. Sans objet depuis la
réponse « Sans motif, sur un poste » : les questions sur le motif, sa durée de conservation et l'exception à D-64.

1. **Qui valide une demande d'absence ?** Proposition appliquée : un Administrateur, ou le responsable (N+1) du compte s'il
   est renseigné. Le responsable valide, mais c'est alors la personne qui inscrit l'absence (la règle « seuls la personne et
   l'Administrateur écrivent ses jours », D-136 Q2, ne change pas).
2. **La demande est-elle obligatoire ?** Proposition appliquée : non. Chacun écrit toujours ses propres absences (D-136 Q2) ;
   la validation est une aide. La rendre obligatoire reviendrait sur D-136 Q2.
3. **Qui voit qu'une demande a été faite, retirée ou refusée ?** Proposition appliquée : la personne et qui valide,
   seulement ; rien au Journal de l'espace ; la trace est gardée dans la demande.
4. **Les demandes sont-elles exclues de l'export ordinaire (JSON) et de l'export anonymisé ?** Proposition appliquée : oui ;
   seule la sauvegarde complète, chiffrée, les garde. Elles ne sont jamais supprimées (D-64), refusées et retirées comprises.

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — périmètre réécrit d'après la réponse du propriétaire « Sans motif, sur un poste » (D-259).
2026-11-19 — session BAO-27 : étapes 1 à 5 livrées sur `claude/bao-27-conges` (rien n'est intégré : l'orchestrateur intègre
et vérifie sur le produit assemblé).

**UC visés (aucun clos)** : UC-18 (une absence inscrite compte comme aujourd'hui ; une demande ne compte jamais), UC-36 (qui
lit, qui valide), UC-37 (trace gardée dans la demande, lue par les seuls intéressés), UC-03 (export : en attente de SAV).

**Étapes livrées**
1. Rien ne part du poste : table `workcal_leave_requests` déclarée `stationTables`, quatre méthodes nommées une à une dans
   `uncapturedMethods`, écritures faites hors opération (aucune ligne au journal de synchronisation).
2. Demander (pour soi, dates et partie de journée), retirer tant que rien n'est décidé.
3. Valider ou refuser, sans texte : Administrateur ou responsable (N+1) direct, relus à chaque appel ; jamais sa propre
   demande ; aucun délai ni minuteur.
4. Inscrire par `workcal.setPerson`, inchangée, après relecture de l'état : l'Administrateur dans la foulée, sinon la
   personne. « Inscrite » est calculé en relisant les jours.
5. Écran dans « Mes jours de travail » (aucune rubrique nouvelle), qui dit que la validation n'est pas exigée et que la
   demande reste sur ce poste ; section du guide 13.

**Fichiers attribués** : `src/core/domain/leave.ts` ; `src/backend/modules/workcal/leave.ts`, `leave-migration.ts` ;
`src/renderer/features/workdays/leave/` (`LeaveRequests.tsx`, `leave-api.ts`, `leave-messages.ts`, `leave.css`) ;
`tests/unit/bao27-domaine.test.ts`, `bao27-schema.test.ts` ; `tests/integration/bao27-poste.test.ts`,
`bao27-conges.test.ts`, `bao27-export.test.ts` ; `tests/unit-web/bao27-ecran.test.ts` ; `tests/e2e/bao27-conges.spec.ts` ;
cette fiche.
**Fichiers partagés (ajouts seuls, aucune ligne existante modifiée)** : `src/core/access/catalog.ts` (bloc BAO-27 après
`workcal.setPerson`, quatre entrées `always`, `callerChecked`) ; `src/backend/modules/sync/recovery-fields.ts` (trois entrées
`none()`) et `tests/integration/f3b-garde-inventaire.test.ts` (trois exceptions) : leurs essais d'inventaire l'exigeaient,
joués rouges d'abord ; `docs/guide/13-comptes-equipe.md` (section nouvelle avant « Refus et aperçu des permissions »).
**Passages bornés employés** : `src/core/contracts/api/workcal.ts` (une ligne d'en-tête, types et quatre schémas stricts) ;
`src/backend/modules/workcal/index.ts` (gestionnaires par `guard()`, déclaration de réplication ; la ligne `replication`
existante a été réécrite sur plusieurs lignes pour recevoir les deux déclarations) ; `migrations.ts` (migration
`workcal.0005_leave_requests` en fin de tableau, un import) ; `src/renderer/features/workdays/index.tsx` (composant et
import). `service.ts`, `export.ts`, `anonymize.ts` : non touchés.

**Vérifications exécutées (2026-11-19, Linux, conteneur de la session)**
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-27`, avant le premier changement et à la fin : aucun
  bloquant, « aucun chevauchement trouvé » (trois « UC partagé » à examiner par la revue, déjà là au départ).
- `npm run typecheck`, `npm run lint:boundaries` : passent.
- Rouge d'abord, étape 1 : `bao27-poste` joué avant le branchement des gestionnaires : 2 échecs (« Opération inconnue :
  workcal.leaveRequest », `stationTables` absent) ; puis, gestionnaires branchés, encore rouge (six lignes `workcal.leave*`
  dans `sync_ops`) jusqu'à l'écriture hors opération. Les essais des étapes 2 à 4 ont été écrits après le service : leur
  mordant est prouvé par les mutations ci-dessous, pas par un rouge initial.
- Essais du chantier (`tests/integration/bao27*`, `tests/unit/bao27*`, `tests/unit-web/bao27*`), dernier passage avec
  `cal-workcal-*` et `cal-personnes-api` : 78 réussis, 1 échoué (l'export, attendu : demande 1), 0 ignoré.
- Passage large (125 fichiers : `cal-*` intégration, unité et écrans, inventaires, accès, sauvegarde, portées de
  synchronisation), avant les corrections de la relecture : 1772 réussis, 5 échoués, 1 ignoré (un essai d'écriture
  d'empreintes de `migrations-frozen`, ignoré d'origine). Les 5 échecs sont ceux des demandes 1, 2, 3 (deux) et 5 ; aucun
  autre.
- e2e, après `node scripts/build.mjs`, par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` :
  `tests/e2e/bao27-conges.spec.ts` (trois comptes, relance, validation au clavier, responsable puis inscription par la
  personne, retrait) réussi ; rejoués avec lui et réussis : `cal-jours-comptes`, `cal-jours-personne`, `cal-jours-equipe`,
  `cal-c-integration`.
- Mutations : serveur, 10 tuées sur 11 (filtre de lecture, sa propre demande côté règle et côté service, droit non
  revérifié, écriture dans l'opération, révision et état ignorés, retrait par un tiers, « inscrite » dès la validation,
  méthode captée, responsable indirect) ; la onzième, qui retire le second filtre de lecture seul, survit comme prévu
  (le premier filtre, dans la requête, fait le même travail). Écran, 4 tuées sur 4.
- Export : essai rouge sur la branche ; avec la ligne demandée à SAV posée à blanc puis retirée, les 4 essais de
  `bao27-export` sont verts, export anonymisé compris.

**Relecture indépendante (lecture seule, sans mes conclusions)** : aucun défaut de droits ni de fuite trouvé côté serveur.
Quatre défauts secondaires corrigés et essayés : (1) inscrire une absence quand les jours de la personne avaient été saisis
par son nom avant son compte aurait masqué ces jours : l'écran n'inscrit plus d'office et le dit ; (2) une relecture en
échec laissait les demandes lues avant à l'écran : plus rien n'est montré ; (3) le service des demandes relit le service
des jours de sa propre session ; (4) la lecture est filtrée dans la requête et bornée aux 500 demandes les plus récentes.
Essai ajouté à sa demande : un compte choisi puis désactivé ne lit ni ne décide plus rien.

**Limites**
- La demande n'existe que sur le poste où elle est faite ; qui valide ouvre son compte sur ce poste (dit à l'écran et au
  guide).
- Le garde de `index.ts` (« aucun compte choisi ») porte les quatre méthodes : sans lui, un compte désactivé agirait sous
  l'identité du profil du poste. Ne pas le retirer.
- « Inscrite » est calculé sur les jours de la personne : un responsable non administrateur apprend ainsi si l'absence
  qu'il a validée figure dans les jours de la personne, et si elle en est retirée ensuite. Conforme à la fiche.
- Entre la relecture (`workcal.get`) et l'écriture (`workcal.setPerson`), une saisie reçue d'un autre poste peut être
  retirée (marquée, restaurable) : propre aux valeurs absolues de l'écrivain d'aujourd'hui, inchangé.
- Après un changement de compte, les demandes du compte d'avant restent affichées le temps de la relecture ; les gestes,
  eux, sont refusés (appels épinglés au compte lu).
- Assistant : prouvé par un essai statique (un seul service nomme la table ; rien dans les fournisseurs, l'assistant, la
  recherche ni le fichier du projet), pas par un envoi réel à un assistant simulé.
- Au-delà de 500 demandes lisibles, les plus anciennes ne sont plus montrées (elles restent en base) ; pas de pagination.
- Non vérifié sous Windows ; aucune capture ajoutée au guide.

**Décisions ouvertes** : les quatre questions au propriétaire de cette fiche (propositions appliquées, réversibles) ; les
demandes 1, 2, 3 et 5 à la coordination. L'intégration est interdite tant que la demande 1 (export) n'est pas versée et
son essai vert.

### Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante (« à corriger »)

Rien n'est intégré : l'orchestrateur intègre et vérifie sur le produit assemblé. Aucun UC clos (UC-18, UC-36, UC-37, UC-03 visés).

**Point par point**
1. **Guide trop affirmatif — corrigé.** `docs/guide/13-comptes-equipe.md:317-322` : « copiée sur aucun autre ordinateur » est retiré ;
   la section dit que la demande n'est pas envoyée par la synchronisation, qu'elle figure dans la sauvegarde complète seulement
   (dates et états, sans motif), que cette sauvegarde peut quitter le poste (restaurée sur un autre ordinateur ; état initial
   d'un point, qui vide la table à son chargement). La phrase sur les exports est gardée. Même correction à l'écran, qui portait
   la même phrase : `src/renderer/features/workdays/leave/leave-messages.ts:13-14`.
2. **Garde « jours saisis par le nom » aveugle pour un non-administrateur — corrigé, par le service.** Le service lit toutes les
   lignes et ne rend qu'un oui ou non, `nameLine`, jamais la ligne ni ses dates, et seulement à qui peut inscrire (la personne,
   l'Administrateur) une demande validée et pas encore inscrite : `src/backend/modules/workcal/leave.ts:116` ; champ ajouté au
   type du chantier, `src/core/contracts/api/workcal.ts:252` (ajout seul). L'écran refuse l'inscription et dit quoi faire :
   `src/core/domain/leave.ts:128` (`leaveRecordBlocked`), `src/renderer/features/workdays/leave/leave-api.ts:13-14` et `:44` ;
   l'Administrateur qui valide inscrit la demande telle que relue (`LeaveRequests.tsx`, geste « Valider »). Essai d'intégration
   avec un compte non administrateur (Léa, dont la ligne par le nom précède le compte) : `tests/integration/bao27-conges.test.ts:474`
   et suivantes ; faux client : `tests/unit-web/bao27-inscription.test.ts`. `service.ts` n'est pas touché : le refus est fait par
   l'écran, `workcal.setPerson` appelée directement n'est pas changée.
3. **Demandes en attente cachées — corrigé.** Deux lectures bornées à part, les demandes en attente d'abord (borne 1 000), puis les
   décidées et retirées (borne 500, inchangée) : `src/backend/modules/workcal/leave.ts:94-96`, `src/core/domain/leave.ts:23-31`.
   Essai avec 505 demandes décidées plus récentes, lu par la personne, le responsable et l'Administrateur.
4. **Limites au guide — écrites**, chacune constatée par un essai : demandes en attente qui se chevauchent (`13-comptes-equipe.md:330`),
   absence déjà couverte par une saisie plus large restant « à inscrire » (`:333`) ; ajoutées aussi : jours saisis au nom de la
   personne (`:336`), longues listes (`:340`). Essais : `tests/integration/bao27-conges.test.ts:548` et suivantes.
5. **Paramètre `_guarded` — retiré.** `src/backend/modules/workcal/index.ts:35-38` : `leave()` appelle `guard()` en clair avant de
   rendre le service ; les quatre gestionnaires passent par lui.

**Non fait (réservé à l'orchestrateur, consigne)** : D1 (`STATION_ONLY_TABLES`), D2 (empreinte `workcal.0005`), D3 (listes figées CAL),
D5 (plafond `access.test.ts`), registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`. Lecteur OneNote : non touché, non joué.

**Fichiers modifiés** : attribués — `src/core/domain/leave.ts`, `src/backend/modules/workcal/leave.ts`,
`src/renderer/features/workdays/leave/{LeaveRequests.tsx,leave-api.ts,leave-messages.ts}`, `tests/integration/bao27-conges.test.ts`,
`tests/unit-web/bao27-ecran.test.ts`, `tests/unit-web/bao27-inscription.test.ts` (nouveau), cette fiche ; partagé —
`docs/guide/13-comptes-equipe.md` (ma section seule) ; passages bornés — `src/core/contracts/api/workcal.ts` (un champ ajouté au
type `WorkcalLeave`), `src/backend/modules/workcal/index.ts` (gestionnaires des méthodes nouvelles).

**Commandes exécutées et décomptes (recopiés de la sortie)**
- Le conteneur n'avait pas de dépendances installées : `npm ci` d'abord (code 0).
- Début, sur l'état de départ : `npm run typecheck` : code 0 ; `node scripts/controle/check-overlaps.mjs --statique --chantier
  BAO-27` : « Verdict : aucun chevauchement trouvé ».
- Rouge d'abord : `npx vitest run tests/integration/bao27-conges.test.ts tests/unit-web/bao27-inscription.test.ts
  tests/unit-web/bao27-ecran.test.ts`, essais écrits, produit inchangé : « Test Files 3 failed (3) », « Tests 5 failed | 35 passed
  (40) ». Les cinq : ligne par le nom (un premier jet de l'essai échouait pour une mauvaise raison, `setPerson` refusant le nom d'un
  compte existant : essai réécrit avec un compte créé après la ligne) ; `nameLine` absent (« expected undefined to be false ») ;
  demande en attente cachée (« expected { id: 'x-504', … } to match object ») ; guide (« not to contain 'copiée sur aucun autre
  ordinateur' ») ; écran (« promise resolved … instead of rejecting »).
- Vert, mêmes fichiers après corrections et ajout des deux essais des limites : « Test Files 3 passed (3) », « Tests 42 passed (42) ».
- Mutations (une à la fois, fichier remis ensuite), sur `bao27-conges` et `bao27-inscription` (29 essais) : 5 tuées sur 5 —
  garde retiré de `leave()` : « 2 failed | 27 passed » ; `nameLine` toujours faux : « 1 failed | 28 passed » ; `nameLine` rendu aussi
  au responsable : « 1 failed | 28 passed » ; une seule lecture bornée : « 1 failed | 28 passed » ; écran qui ignore `nameLine` :
  « 1 failed | 28 passed ». Le point 5 n'a pas de rouge initial (réécriture sans changement de comportement) : son mordant est la
  première mutation.
- `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- Passage large, `npx vitest run bao27 tests/integration/cal- tests/unit/cal- tests/unit-web/cal- recovery-fields f3b-garde
  f1a-classement migrations-frozen tests/unit/access.test.ts presets-sans-assistant connectors-portees` : « Test Files 5 failed |
  76 passed (81) », « Tests 5 failed | 1367 passed | 1 skipped (1373) ». Les 5 échecs sont ceux de D1 (`bao27-export`), D2
  (`migrations-frozen`), D3 (`cal-personnes-fuites`, `cal-rythme-equipe-api`) et D5 (`access.test.ts`) ; aucun autre.
- `node scripts/build.mjs` : code 0 ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao27-conges.spec.ts
  tests/e2e/cal-jours-comptes.spec.ts` : « 2 passed (13.8s) ».
- Fin, journal écrit : `npm run typecheck` : code 0 ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-27` :
  « Verdict : aucun chevauchement trouvé ».

**Limites de la relance**
- Le refus du point 2 est fait par l'écran : un appel direct à `workcal.setPerson` (hors écran) crée toujours la ligne du compte
  (`service.ts` sans passage). Le cas n'est pas rejoué en e2e (intégration et faux client seulement).
- `nameLine` apprend à la personne qu'une ligne existe à son nom, sans rien de son contenu : voulu, pour expliquer le refus.
- Au-delà de 1 000 demandes en attente lisibles par un même compte (dix comptes à la borne de 100 chacun), les plus anciennes
  en attente ne sont plus montrées ; dit au guide.
- L'ordre de la liste change : en attente d'abord, puis les autres, les plus récentes d'abord.
- Non vérifié sous Windows.
