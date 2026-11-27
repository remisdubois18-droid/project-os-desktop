# GANTT-LIENS — Gantt — quatre types de liens avec décalage, et successeurs décalés automatiquement

- **Branche** : `claude/gantt-liens`
- **UC** : UC-16 (Planning et Gantt : une vue de plus sur les mêmes éléments) ; UC-21 (dépendances visibles : le contrat
  des liens `depends_on` change) ; UC-20 seulement en lecture (jalons d'étape montrés, jamais déplacés). Confirmé d'après
  `docs/USE_CASES.md` (l. 34, 38, 39) : UC-20 porte la validation des jalons, que ce chantier ne touche pas.
- **État** : actif — session lancée le 2026-11-19 (moment A, D-258) ; tranche (quatre types de liens, décalage, successeurs repoussés) intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; reste : question 7 (règle de départage) ouverte au propriétaire
- **Niveau du modèle** : niveau 1, Opus 5.5, effort moyen
- **Mission** : Réponse du propriétaire (2026-11-18, D-256, mot pour mot) : « Oui, à prévoir », à la question
  (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 284, mot pour mot) : « Ouvrir plus tard une suite pour les liens typés avec
  décalage et le recalcul des tâches suivantes (change le contrat des liens) ? ». Décision du propriétaire (D-258, mot pour
  mot) : « Non, seulement repousser (Recommandé) » ; avancer reste un geste volontaire. Contrat des liens accordé par la
  coordination (CH-128, moment A de D-258) : GANTT-LIENS en est le seul titulaire pendant la vague. Suite de BAO-3 (clos,
  intégré le 2026-11-19, D-257). Le chantier ajoute :
  1. **Quatre types de lien et un décalage.** Fin → début, début → début, fin → fin, début → fin. Un décalage en jours de
     travail : positif = attente, négatif = chevauchement. Saisis dans le Gantt (souris) et au clavier (formulaire), lisibles
     dans le plan textuel (la liste du Gantt, colonne « Prédécesseurs »). Les liens existants valent « fin → début, 0 jour ».
  2. **Chemin critique et marges** recalculés avec ces types et ces décalages (`src/core/domain/critical-path.ts`). Valeurs
     attendues écrites à la main.
  3. **Décalage automatique des successeurs.** Quand une tâche bouge, ses successeurs **non terminés et non annulés** sont
     repoussés juste assez pour respecter leurs liens. Les jours comptés sont ceux du calendrier de la personne responsable,
     sinon ceux de l'équipe, avec une mention. Le tout forme **une seule action annulable**, avec un message qui dit combien
     d'éléments ont bougé. Un élément terminé ou annulé ne bouge jamais. Décidé (D-258) : un successeur n'est jamais
     **avancé** automatiquement, seulement repoussé ; avancer reste un geste volontaire. Refus clair si un cycle apparaîtrait.
  4. **Suites de la relecture de BAO-3.**
     - Doublons CH-12 : `workdaysBack` (recopie de `shiftWorkdays`) et `teamOrigin` (recopie de `originOf`), remplacés par
       les aides existantes.
     - La souris lit un `row.start` périmé.
     - Alt + → est ignoré sans message.
     - Les jours des personnes (`dueDays`) ne sont pas relus quand les droits changent.
     - Un échec de `readScreenScope` n'est pas dit à l'écran.

  Ce chantier **change le contrat des liens** (type et décalage). Contrat des liens accordé par la coordination (CH-128,
  moment A de D-258) : GANTT-LIENS en est le seul titulaire pendant la vague (ligne `UC21.dependances-noyau` du registre).
  Le changement exact est écrit plus bas (« Contrat des liens : ce qui change ») ; aucun autre chantier ne le modifie.

## Résultats attendus

- **Contrat écrit tel qu'accordé (CH-128).** Les passages bornés du contrat (section plus bas) sont faits tels qu'écrits, et rien
  d'autre. Essai : `tests/integration/gantt-liens-contrat.test.ts` :
  - un lien créé sans type ni décalage est lu **exactement** comme avant (aucune clé `dependencyType` ni `lagDays` dans
    l'objet rendu par `links.list`) ;
  - un lien existant avant la migration (base créée avec les migrations jusqu'à `core.0017`, puis migrée) se lit
    « fin → début, 0 jour » ;
  - `links.create` et `links.update` acceptent les quatre types et un décalage entier borné ; ils refusent un type inconnu,
    un décalage non entier ou hors bornes, un type ou un décalage sur un lien qui n'est pas `depends_on`, et sur une
    dépendance vers un autre projet ;
  - `links.update` refuse sans le droit, dans un projet non modifiable et dans une copie (mêmes gardes que `links.create`) ;
    précision de la relance 1 : une copie détenue n'a pas de liens (`sync_copy_documents` : objets, projets, réunions) ; on ne
    peut pas y poser un lien (`FORBIDDEN`), et `links.update` sur un identifiant absent rend `NOT_FOUND` ;
  - l'historique du projet inscrit le changement (avant, après, valeurs effectives `'fs'` et `0`, jamais `NULL`) ; le cycle
    reste refusé quel que soit le type ;
  - `links.create` sur une paire déjà liée avec un autre type ou décalage est refusé (« Ce lien existe déjà… ») ;
  - un lien simple est envoyé sans `dependencyType` ni `lagDays` (lisible par une version ancienne) ;
  - une extension qui appelle `links.update` est refusée.
- **Réplication, fichier du projet, export.** Le type et le décalage voyagent avec la ligne `links`. Essais dans
  `tests/integration/gantt-liens-*.test.ts` :
  - deux postes : un lien typé créé, puis changé par `links.update` sur un poste, se lit pareil sur l'autre ;
  - fichier du projet (`.posprojet`) : déposé puis relu, le type et le décalage sont gardés ;
  - export JSON (anonymisé ou non) : le lien typé porte ses deux champs ; un lien « fin → début, 0 jour » n'en porte aucun.
- **Calcul (noyau).** `critical-path.ts` calcule le chemin critique et les marges avec les quatre types et le décalage.
  Essais `tests/unit/gantt-liens-chemin-critique.test.ts`, rouges d'abord, valeurs **écrites à la main** : chaque type,
  décalage positif, décalage négatif, jalon, week-end et jour fermé dans le décalage, deux calendriers de personnes,
  retard sur un lien typé. Les essais de BAO-3 (`bao3-chemin-critique`, `bao3-marges-personne`) passent **sans changer une
  seule valeur attendue** (un lien sans type est un lien fin → début, 0 jour).
- **Plan de décalage (noyau).** Une aide pure nouvelle calcule qui repousser et de combien. Essais
  `tests/unit/gantt-liens-decalage.test.ts`, valeurs écrites à la main :
  - chaîne simple ; branches qui se rejoignent (le plus grand repoussement l'emporte) ;
  - successeur terminé ou annulé jamais déplacé, et dit ; successeur déjà assez loin non déplacé ;
  - aucun successeur avancé quand la tâche recule ;
  - jalon ; calendrier d'une personne, repli équipe avec mention ; cycle → refus, rien écrit ;
  - successeur hors de la vue, ou dans un autre projet : non déplacé, et dit.
- **Écran.** Dans le Gantt :
  - les quatre types se créent à la souris (les quatre types de SVAR, aujourd'hui refusés, sont acceptés) et au clavier
    (formulaire : type et décalage) ; le type et le décalage d'un lien existant se changent au clavier ;
  - la liste écrit pour chaque prédécesseur son type et son décalage en toutes lettres (par exemple « R-12 (début → début,
    + 2 j) ») ;
  - un geste qui bouge une tâche écrit aussi les successeurs repoussés, annonce « N éléments repoussés » dans la zone
    `aria-live`, et un seul « Annuler » remet toutes les dates (ou dit ce qui n'a pas pu revenir, et pourquoi).
  Essais : `tests/unit-web/gantt-liens-*.test.ts` et e2e `tests/e2e/gantt-liens.spec.ts` sur le produit construit.
- **Suites de BAO-3** : chaque défaut du point 4 a un essai rouge d'abord, puis vert (voir les précisions).
- **Guide** : section « Le Gantt » du chapitre 4 tenue à jour (types, décalage, repoussement, annulation, limites), avec la
  règle des versions mêlées : « mettez à jour le point d'abord, puis tous les postes, avant d'employer un type ou un
  décalage » (R-ANCIEN), et sa limite.
- `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` : « aucun chevauchement trouvé » au début et
  à la fin.

## Fichiers attribués (seuls modifiables)

- `src/core/domain/critical-path.ts`
- `src/core/domain/link-timing.ts` (nouveau : types de lien, bornes du décalage, contrainte d'un lien typé)
- `src/core/domain/successor-shift.ts` (nouveau : plan de décalage des successeurs, pur)
- `src/renderer/features/projects/gantt/**`
- `tests/unit/gantt-liens-*.test.ts`
- `tests/unit-web/gantt-liens-*.test.ts`
- `tests/integration/gantt-liens-*.test.ts`
- `tests/e2e/gantt-liens*.spec.ts`
- `tests/fixtures/gantt-liens/**`
- `tests/unit/bao3-*.test.ts`, `tests/unit-web/bao3-*.test.ts`, `tests/e2e/bao3-gantt.spec.ts` (BAO-3 est clos) : seulement
  pour adapter une phrase ou un geste que ce chantier change exprès (par exemple « seul le lien fin → début »), annoncé au
  journal. **Aucune valeur attendue d'un calcul n'y est changée.**
- `docs/chantiers/GANTT-LIENS-TYPES.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/04-projets-vues.md` : dans la section « ### Le Gantt » (l. 961 et suivantes) seulement. Ajouts : types de
  lien, décalage, repoussement des successeurs, annulation, limites. Exception permise : les phrases de cette section que le
  chantier rend fausses (l. 971 : « seul le lien **fin → début** est pris en charge », formulaire « Ajouter une dépendance
  fin → début ») sont réécrites ; chacune est citée au journal, avant et après. Rien hors de cette section.
- `docs/DEPENDENCIES.md` : rien à ajouter (aucune dépendance nouvelle). Si la session croit en avoir besoin, elle s'arrête
  et écrit une demande.

## Passages bornés

Les passages du contrat sont accordés (CH-128, moment A de D-258). Ils se font tels qu'écrits dans « Contrat des liens : ce
qui change », et rien d'autre.

- `src/core/contracts/entities.ts` (zone COORD, contrat) : dans `interface Link` (l. 660-674), deux champs facultatifs
  ajoutés, avec leur commentaire ; au-dessus de l'interface, une constante exportée `DEPENDENCY_TYPES` et son type. Ajouts
  seulement.
- `src/core/contracts/api/core.ts` (zone COORD, contrat) : l. 516, deux clés facultatives dans le schéma de `links.create` ;
  après la l. 517, le schéma nouveau de `links.update` ; après la l. 659, `'links.update': Link;`. Rien d'autre.
- `src/backend/modules/core/migrations.ts` (zone COORD) : **une migration nouvelle** `core.0018_link_timing`, ajoutée à la
  fin du tableau (après `core.0017_migration_resolutions`, l. 479). Aucune migration existante modifiée.
- `src/backend/modules/core/links.ts` (zone COORD, contrat `UC21.dependances-noyau`) : `LinkRow` et `toLink` (l. 11-29 :
  lire les deux colonnes, n'écrire les champs dans `Link` que s'ils ne valent pas le défaut) ; `create` (l. 122-161 :
  contrôles et insertion des deux colonnes) ; une méthode `update` nouvelle de la classe, après `create`. `list`, `delete`,
  `wouldCycle` et les extrémités de remplacement ne changent pas.
- `src/backend/modules/core/handlers.ts` (zone COORD) : après `links.create` (l. 293-296), une entrée `'links.update'` sur le
  même modèle (`write(() => s().links.update(p))`). Rien d'autre.
- `src/core/access/catalog.ts` (zone COORD) : après `links.delete` (l. 268), dans un bloc commenté « GANTT-LIENS (D-258) »,
  une ligne `'links.update': w('Modifier un lien', 'links', entity())`. Groupe `links` existant ; aucun groupe nouveau.
- `src/core/extensions/permissions.ts` (zone COORD) : ajouter `'links.update'` à `REFUSED_WRITE_CAPABILITIES` (l. 118-133),
  à côté de `links.create` et `links.delete`. Sinon une extension pourrait écrire un lien par cette méthode.
- `src/backend/modules/sync/recovery-fields.ts` (zone **SD**, active) : après la l. 122, `'links.update':
  update('dependencyType', 'lagDays')` (ajout). **Exception nommée à la règle des ajouts seuls** : la l. 121,
  `create('kind')`, devient `create('kind', 'dependencyType', 'lagDays')`. Ce sont les clés de changement que
  `links.update` inscrit dans l'historique (`changes`). Rien d'autre. SD est prévenue par la coordination.
- `src/renderer/features/projects/history-text.ts` (zone COORD) : dans `linkEventDetail` (l. 126-162) et dans la branche
  `entityKind === 'link'` de `describeProjectEvent` (l. 216-235), une phrase pour l'action `updated` (« R-14 dépend de R-12 :
  début → début, + 2 jours (avant : fin → début, 0 jour) »). Les phrases `created` et `deleted` ne changent pas.
- `src/core/portfolio/dependencies.ts` (zone COORD), proposition de la question 2 appliquée : dans `buildEdges`
  (l. 109-130), pour un lien typé autre que « fin → début, 0 jour », ne plus calculer les deux conflits de dates
  (`upstream_after_start`, `upstream_after_due`) ; garder « amont supprimé », « amont annulé », « amont en retard ». Dans
  `DEPENDENCY_RULES` (l. 132-134), une phrase ajoutée : « Lien début → début, fin → fin, début → fin ou avec décalage : dates
  contrôlées dans le Gantt du projet. » Rien d'autre ; `dependencyConflicts` (l. 71-98) ne change pas.
- `src/renderer/features/portfolio/DependenciesTab.tsx` (zone COORD) : pour un lien typé, une mention à côté de la
  dépendance (« début → début, + 2 j : dates contrôlées dans le Gantt »). Rien d'autre.
- `src/renderer/features/projects/views/automation-run.ts` (zone COORD, CAL clos) : l. 125-126, la constante privée
  `originOf` est remplacée par une aide exportée `originWords(origin, person)` et `originOf = (r) => originWords(r.origin,
  r.person)`. Même texte rendu ; aucun autre changement. Pour la règle CH-12 (doublon `teamOrigin`).

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour GANTT-LIENS

**Où vivent les liens aujourd'hui (relevé du 2026-11-19 sur `claude/scr-integration`, tête `4963815d`)**

- Table `links` : `src/backend/modules/core/migrations.ts`, créée l. 101-111, reconstruite par `core.0010_link_ends`
  (l. 298-310 ; `to_id` sans clé étrangère). Colonnes : `id`, `project_id`, `from_id`, `to_id`, `kind`, `created_at`,
  `created_by` ; unicité `(from_id, to_id, kind)`. Aucune colonne de type ni de décalage.
- Contrat : `Link` (`src/core/contracts/entities.ts` l. 660-674 ; `fromId` dépend de `toId`, l. 652) ;
  `CROSS_PROJECT_LINK_KINDS = ['depends_on']` (l. 658) ; méthodes `links.list`, `links.create`, `links.delete`
  (`src/core/contracts/api/core.ts` l. 508-517 et 657-659). **Aucune méthode ne modifie un lien.**
- Service : `LinkService` (`src/backend/modules/core/links.ts`) ; refus des cycles `depends_on` (`wouldCycle`, l. 109-120 ;
  appel l. 135) ; historique `entityKind: 'link'`, actions `created` et `deleted` (l. 152 et 178).
- Droits : `src/core/access/catalog.ts` l. 266-268, groupe `links` (l. 73) ; préréglages par groupe
  (`src/core/access/presets.ts` l. 47) : une méthode nouvelle du groupe `links` suit les préréglages sans changement.
- Réplication : `links` est une table répliquée du noyau (`src/backend/modules/core/index.ts` l. 23), qui converge par le
  rejeu des opérations (paramètres des méthodes). Portée `link` à deux extrémités (l. 55-58). Les copies de tables
  (réalignement `sync/realign.ts`, réduction `sync/reduced.ts`) lisent les colonnes réelles (`columnsOf`,
  `PRAGMA table_info`) : deux colonnes de plus passent sans changement.
  **Piège** : deux endroits écrivent les colonnes de `links` **par leur nom**, pour les liens vers un autre projet servis
  « avec extrémité » : `flushPendingLinkEnds` (`sync/service.ts` l. 2341-2365, zone SD) et `linkEndCopies`
  (`sync-server/authority.ts` l. 2016-2058, zone COORD). Ils perdraient le type et le décalage. C'est pourquoi la
  proposition **refuse** un type ou un décalage sur une dépendance vers un autre projet : ces deux endroits restent justes
  sans être touchés. Un essai le prouve (refus à la création et à la modification).
- Fichier du projet : `projectfile/select.ts` l. 396-402 compte les liens par portée et copie les lignes entières : rien à
  changer, essai de relecture à écrire.
- Export JSON : `backup/export.ts` l. 531-553 écrit les objets `Link` rendus par `links.list` : les deux champs y
  apparaissent quand ils ne valent pas le défaut. Ne touche pas `export.ts` (la ligne de description l. 39 reste telle quelle :
  SAV-ANON-COURRIELS travaille sur l'export dans cette vague).
- Anonymisation : `backup/anonymize.ts` l. 147 et 238 ne lit que `createdBy` d'un lien. Le type et le décalage ne portent ni
  nom ni texte libre : **rien à ajouter** dans `anonymize.ts`. Essai : l'export anonymisé garde type et décalage.
- Autres lecteurs des liens `depends_on` : portefeuille (`core/portfolio/dependencies.ts`, conflits **fin → début** seulement,
  l. 71-98 ; `DependenciesTab.tsx`), fiche d'un élément (`ItemEditor.tsx` l. 288), historique (`history-text.ts`), résumé du
  portefeuille (`portfolio/service.ts` l. 525-550 : `updated` est déjà dans `ACTION_LABELS`, rien à changer). Seuls ceux
  nommés aux passages bornés changent ; la fiche d'un élément n'affiche pas le type dans ce chantier (limite à écrire).
- Import MS Project : `core/imports/mpp.ts` l. 88-103 lit déjà « Types des liens » et « Décalages des liens » en colonnes de
  texte ; ils ne deviennent **pas** des liens typés dans ce chantier (limite écrite au guide). Les unités en heures, en
  pourcentage ou en temps écoulé ne se convertissent pas en jours de travail (`core/imports/formats-extra.ts` l. 47).
- Fichier du projet d'avant `core.0018` (reformulé à la relance 1, point 4) : un fichier `.posprojet` fait avant la migration
  est **refusé** par un poste à jour, comme pour toute migration nouvelle (règle générale du fichier du projet,
  `projectfile/verify.ts` l. 105-106 : « version plus ancienne », rien n'est modifié) ; l'espace d'avant, ouvert par la version
  à jour, lit ses liens « fin → début, 0 jour ». Rien à coder ; essai `gantt-liens-voyage` (constat).
- Branches non intégrées : `git log --all -S "'links.update'"`, `-S lagDays`, `-S lag_days` ne rendent rien (2026-11-19).
  Aucune autre branche ne type les liens.

**Contrat des liens : ce qui change (accordé, CH-128)**

Contrat des liens accordé par la coordination (CH-128, moment A de D-258) : GANTT-LIENS en est le seul titulaire pendant la
vague. L'orchestrateur inscrit l'entrée au journal § 8 de `docs/CONTRACTS.md` à l'intégration (la session ne touche pas ce
fichier).

- **Table** : migration nouvelle `core.0018_link_timing` :
  `ALTER TABLE links ADD COLUMN dep_type TEXT; ALTER TABLE links ADD COLUMN lag_days INTEGER;`. Colonnes **nulles** pour
  tous les liens existants : `NULL` se lit « fin → début » et « 0 jour ». Aucune ligne réécrite, aucune contrainte nouvelle.
- **`Link`** : `dependencyType?: 'fs' | 'ss' | 'ff' | 'sf'` (fin → début, début → début, fin → fin, début → fin) et
  `lagDays?: number` (jours de travail ; positif = attente, négatif = chevauchement). **Absents quand ils valent le défaut**
  (`fs`, 0). Ainsi chaque `Link` rendu aujourd'hui reste identique, octet pour octet, et les essais qui comparent des liens
  (`a2-methodes-document`, `a5-*`, `acces-*`) ne bougent pas.
- **`links.create`** : deux clés facultatives `dependencyType` et `lagDays`. Le défaut est écrit `NULL` (jamais `'fs'` ni
  `0`). Refus (`VALIDATION`, phrase en français) :
  - type hors des quatre valeurs ; décalage non entier ou hors de **−365 à 365** (bornes proposées) ;
  - type ou décalage sur un genre autre que `depends_on` ;
  - type ou décalage sur une dépendance vers un autre projet.
- **`links.update`** (méthode nouvelle) : `{ id, dependencyType?, lagDays? }`, au moins une des deux. Mêmes refus, plus les
  gardes de `delete` : lien introuvable, projet non modifiable (`assertWritable`), droit
  (`authorizeServiceWrite('link', 'links.update', { projectId, typeKey, objectId })`, comme `links.create` l. 140), copie.
  Une valeur égale au défaut est écrite `NULL` en base. Aucun changement : rien n'est inscrit. Le changement est inscrit à
  l'historique (`action: 'updated'`, `data: { fromId, toId, kind }`, `changes` avec `dependencyType` et `lagDays`, avant et
  après) avec les **valeurs effectives** (`'fs'`, `0`), jamais `NULL`. Le lien garde son identifiant (l'annulation et la
  réplication le suivent). Limite écrite : un compte qui a reçu seulement la capacité `links.create` (préréglage par
  capacité, `presets.ts` l. 10) n'a pas `links.update` ; il ne peut pas changer un type.
- **Cycle** : inchangé. Tout cycle `depends_on` est refusé, quel que soit le type.
- **Pourquoi une méthode plutôt que « retirer puis recréer »** : une seule écriture, un seul événement, le même identifiant ;
  pas de lien perdu si la recréation échoue.
- **Un seul lien par paire** (I1) : l'unicité `(from_id, to_id, kind)` reste. Aujourd'hui `links.create` rend le lien
  existant sans rien dire (`links.ts` l. 138-139). Désormais, si le lien existe avec un **autre** type ou décalage,
  `links.create` refuse (`VALIDATION`) : « Ce lien existe déjà : changez son type par « Changer… » ». S'il existe avec le
  même type et le même décalage, il est rendu comme avant. Limite écrite : deux liens de types différents entre les mêmes
  éléments sont impossibles.
- **Équipe aux versions mêlées** (B2) : l'écran n'envoie `dependencyType` et `lagDays` que s'ils diffèrent de « fin → début,
  0 » ; un lien simple reste lisible et rejouable par une version ancienne (essai : paramètres de `links.create` d'un lien
  simple identiques à ceux d'aujourd'hui, schéma strict ancien compris). Un poste ancien qui reçoit un lien typé ou un
  `links.update` ne sait pas le rejouer. Guide : « mettez à jour le point d'abord, puis tous les postes, avant d'employer un
  type ou un décalage » (règle R-ANCIEN, D-51), avec la limite écrite. **Demande à SD** (à écrire en Demande au lancement) :
  le message « Ce poste doit être mis à jour » existe pour `documents.record*` (`sync/service.ts` l. 3151) ; l'étendre aux
  opérations `links.*` refusées par un poste ancien.

**Inventaires et listes figées (la méthode nouvelle et la migration les touchent)**

- `src/core/access/catalog.ts` : un bloc commenté GANTT-LIENS (passage borné ci-dessus) ; aucun groupe nouveau.
- `src/backend/modules/sync/recovery-fields.ts` : passage borné ci-dessus (zone SD). `tests/integration/recovery-fields-
  inventory.test.ts` refuse une méthode d'écriture non classée et un champ absent du schéma : il passe avec le passage. L'essai
  20 bis (`sync-dossier-recuperation.test.ts`) vérifie les clés de changement sur une chaîne réelle : rejoue-le.
- `tests/integration/f3b-garde-inventaire.test.ts` (fermé : chaque méthode d'écriture classée) deviendra **rouge** avec
  `links.update`. **Demande** : un bloc commenté « GANTT-LIENS (ajout seul) » avec `BY_SERVICE.core!.push('links.update');`
  (`assertWritable` dans le service), placé après le bloc SONDAGES, lui-même après le bloc CONN-M365 (l. 87-89) ; jamais en
  modifiant la ligne `core` du tableau `BY_SERVICE` (l. 41). L'orchestrateur l'applique.
- `tests/unit/migrations-frozen.test.ts` deviendra **rouge** (« Migrations absentes de toute liste figée ») avec
  `core.0018_link_timing`. **Demande** : empreinte relevée par `MIGRATIONS_FINGERPRINTS_OUT=<fichier> npx vitest run
  tests/unit/migrations-frozen.test.ts` (l. 465), ligne `'core.0018_link_timing': '<sha256>'` dans `INTEGRATED`, après
  `core.0017_migration_resolutions` (l. 288). L'orchestrateur l'applique.
- `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts` : non concernés (aucun
  connecteur, aucun préréglage de l'assistant). Rejoue-les une fois.
- `tests/integration/acces-canaux-reunion.test.ts` (l. 990-996) ne classe que les familles des réunions : non concerné.
- `src/core/extensions/permissions.ts` : passage borné ci-dessus ; rejoue les essais des extensions qui lisent
  `REFUSED_WRITE_CAPABILITIES` (`grep -rl REFUSED_WRITE tests`). Essai nouveau : une extension qui appelle `links.update`
  est refusée (`write_refused`, `extensions/broker.ts` l. 258).
- Si l'inventaire de SAV-ANON-COURRIELS (export anonymisé) fige les colonnes de `links` : **Demande** pour classer `dep_type`
  et `lag_days` « technique » (ni nom ni texte libre).
- Aucune table nouvelle : rien à ajouter dans `backup/anonymize.ts`. Rejoue tout de même les essais de l'export anonymisé.
- Tout autre essai d'une autre zone qui fige une liste et devient rouge pour une raison légitime : Demande, jamais une
  correction par la session.

**Calcul du chemin critique (`critical-path.ts`) — réutilise l'existant (règle CH-12)**

- Garde la forme pure : aucune base, aucune horloge, aucune exception. `CriticalPathLink` reçoit `type?` et `lag?` (défaut
  `fs`, 0). Les règles d'un lien typé (contrainte sur le début ou la fin du successeur) vivent dans `link-timing.ts`, une
  seule fois, et servent au calcul **et** au plan de décalage.
- **À écrire avant tout code** (I3), dans `link-timing.ts` et au guide, pour chacun des quatre types : la contrainte vers
  l'avant, la borne du passage arrière, la marge libre, le retard, le jalon, le décalage négatif et la sortie de la borne de
  2000. Notations : S successeur, P prédécesseur, d décalage en jours de travail, `sh(c, x, n)` = `shiftWorkdays` sur le
  calendrier c (n négatif : en arrière).
- **Calendrier unique par lien** : celui du **successeur** (personne responsable de S, sinon l'équipe avec mention) pour tout
  lien, sauf « fin → début, 0 jour », qui garde celui du **prédécesseur** (règle de BAO-3, `critical-path.ts` l. 300). Essai
  de non-régression : les valeurs de BAO-3 ne bougent pas.
- Règles proposées (base de départ ; la session les écrit complètes avant le code) :

  | Type | Vers l'avant (au plus tôt de S) | Passage arrière (borne pour P) | Marge libre et retard (sur le lien) |
  |---|---|---|---|
  | fin → début | début de S ≥ `sh(c, jour de travail après fin de P, d)` | fin au plus tard de P ≤ veille de `sh(c, début au plus tard de S, −d)` | jours de travail entre fin de P et cette borne prise sur le début prévu de S ; négatif = retard |
  | début → début | début de S ≥ `sh(c, début de P, d)` | début au plus tard de P ≤ `sh(c, début au plus tard de S, −d)` ; fin au plus tard = début au plus tard + durée − 1 sur le calendrier de P | écart entre `sh(c, début de P, d)` et le début prévu de S |
  | fin → fin | fin de S ≥ `sh(c, fin de P, d)` | fin au plus tard de P ≤ `sh(c, fin au plus tard de S, −d)` | écart entre `sh(c, fin de P, d)` et la fin prévue de S |
  | début → fin | fin de S ≥ `sh(c, début de P, d)` | début au plus tard de P ≤ `sh(c, fin au plus tard de S, −d)` | écart entre `sh(c, début de P, d)` et la fin prévue de S |

  - Marge libre de P = le plus petit écart de ses liens sortants (fin du projet sans successeur, comme aujourd'hui) ; retard
    (`lateLinks`) = écart négatif, en jours de travail du calendrier du lien.
  - Jalon : 0 jour, à la fin de sa journée (règle de BAO-3) ; son début et sa fin sont le même jour.
  - Décalage négatif : `sh` recule d'autant de jours de travail ; la contrainte peut tomber avant le début de P (chevauchement
    permis).
  - Borne de 2000 à 2999 : si `sh` rend `null`, la date au plus tard vaut `null` (comme `critical-path.ts` l. 290), le lien
    est listé et aucune exception n'est levée.
  - Passage arrière actuel à adapter : `critical-path.ts` l. 274-283 (`dayBefore(ls)` ou `lf` d'un jalon) ; commentaire
    d'en-tête l. 5 et l. 9-11 à mettre à jour (« Le calcul ne déplace aucune date » reste vrai pour le calcul ; le
    repoussement est fait par `successor-shift.ts`).
- Compter les jours : `countWorkdays`, `addWorkdays`, `isWorkday` (`core/domain/workdays.ts` l. 236-285) et `workdayGap`
  (`core/domain/workday-spans.ts` l. 210-219). Pas de nouvelle façon de compter.
- **Doublon CH-12 `workdaysBack`** (`critical-path.ts` l. 115-131) : c'est la même chose que `shiftWorkdays(cal, iso, -k)`
  (`projects/gantt/gantt-dates.ts` l. 49-63 ; `addWorkdays(cal, iso, 0)` rend `iso`, comme `workdaysBack` avec k = 0). Le
  noyau ne peut pas importer l'interface : **déplace** `shiftWorkdays` dans le noyau (exporté par `link-timing.ts`), fais
  importer `gantt-dates.ts` depuis le noyau (réexport pour garder les importeurs), et supprime `workdaysBack`. Essai : une
  seule définition (`git grep` dans un essai, ou essai d'égalité sur un calendrier avec fermeture).
- Garde de BAO-3 à respecter : aucune des propriétés `criticalPath`, `schedule`, `baselines` de SVAR dans `projects/gantt/`
  (fonctions PRO ; essai `bao3-garde-licence`). Le repoussement est **le nôtre**, jamais le `schedule` de SVAR. Le mot
  `calendars` reste interdit dans les sources de la vue (même garde).

**Plan de décalage des successeurs (`successor-shift.ts`, nouveau, pur)**

- Entrée : la tâche bougée (anciennes et nouvelles dates), les tâches du Planning (début, fin, jalon, catégorie d'état,
  calendrier de la ligne), les liens typés. Sortie : la liste des successeurs à repousser (nouvelles dates, jours de travail
  repoussés), la liste des successeurs **non déplacés** avec la raison (terminé, annulé, hors de la vue, autre projet, jalon
  d'étape, type sans rôle `start` pour un lien qui contraint le début), et un refus (`cycle`) sans aucun plan.
- Règles proposées :
  - parcours dans l'ordre des liens (ordre topologique) ; un successeur atteint par plusieurs liens prend le plus grand
    repoussement ;
  - **seulement repousser** (décision du propriétaire, D-258 : « Non, seulement repousser (Recommandé) ») : un successeur
    déjà assez loin ne bouge pas ; quand la tâche recule, rien n'avance ; avancer reste un geste volontaire ;
  - borne proposée : **200 successeurs** repoussés au plus en un geste ; au-delà, rien n'est écrit et la phrase le dit
    (« Trop d'éléments à repousser (plus de 200) : déplacez une tâche plus proche de la fin. ») ;
  - la durée du successeur en jours de travail de **son** calendrier est gardée (début et fin repoussés ensemble) ;
  - un successeur terminé ou annulé n'est jamais déplacé, et sa contrainte n'est pas propagée plus loin par lui (ses propres
    successeurs suivent ses dates réelles) ; un retard qui reste est montré comme aujourd'hui (`lateLinks`).
- Calendrier : `rowDaysOf` (`projects/gantt/gantt-row-days.ts` l. 31-39). La personne d'abord, sinon l'équipe avec la
  mention déjà écrite (`teamFallback`). Jours de l'équipe non lus : **aucun repoussement**, la phrase le dit (jamais de
  repli sur les jours du calendrier).

**Écritures, une seule action annulable (modèle de `views/automation-undo.ts`)**

- Écrire par `items.update` avec `rev`, un élément à la fois, la tâche bougée d'abord : `writeDates`
  (`gantt-write.ts` l. 49-64), qui garde l'élément rendu (`onSaved`, I1 de BAO-3). Lire les clés réelles des rôles par
  `planMove` / `planResizeEnd` / `planResizeStart` (`gantt-dates.ts`, `gantt-model.ts`), jamais par `planningSpan` seul
  (piège écrit dans BAO-3 : rôle absent remplacé, dates inversées remises dans l'ordre).
- `GanttUndo` (`gantt-write.ts` l. 26-43) change ainsi (I2) :
  - `LinkDeletedUndo` garde aussi `dependencyType` et `lagDays` (un lien typé retiré se recrée avec son type) ;
  - sorte nouvelle `link-updated` (`linkId`, avant, après) : l'annulation relit le lien et ne remet l'avant que si le lien
    porte encore l'après ;
  - sorte nouvelle composée (par exemple `{ kind: 'shift'; link?: …; steps: DatesUndo[] }`) : un geste ou un changement de
    lien **et** les dates repoussées s'annulent en un seul « Annuler ».
  Essais `unit-web` pour chacune (rouges d'abord).
  L'annulation suit `undoRun` (`views/automation-undo.ts`, 121 lignes, l. 27-120) : à rebours, relire chaque élément, comparer à la
  valeur écrite, réécrire l'ancienne avec le `rev` frais ; un élément changé depuis n'est pas touché et la phrase le dit
  (« 3 remis, 1 gardé : R-15 changé à la main depuis »).
- Échec en cours d'écriture (refus, `rev` dépassé, droit) : arrêter, dire ce qui est écrit et ce qui ne l'est pas, et
  garder « Annuler » pour la partie écrite. Il n'existe pas d'écriture groupée atomique de plusieurs éléments : **ne crée
  pas de méthode** pour cela (limite à écrire ; demande si la session la juge nécessaire).
- Message et annonce (`gantt-messages.ts`) : « R-12 déplacée ; 3 éléments repoussés : R-13 (+ 2 j), R-15, R-16. »,
  « 1 élément non déplacé : R-14 est terminé. ». Pluriels justes ; zone `aria-live` existante ; « Annuler » atteignable au
  clavier.
- Le repoussement vient seulement d'un geste du Gantt qui bouge une tâche (souris, Alt + flèches) et d'un changement de lien
  fait dans le Gantt (création, type, décalage). Les autres vues et la fiche d'un élément ne repoussent rien (question 3).

**Écran : types de lien, souris et clavier**

- Souris : `api.intercept('add-link', …)` (`GanttView.tsx` l. 203-211) refuse aujourd'hui tout type autre que `e2s` (l. 208,
  `M.LINK_TYPE_REFUSED`). Accepte `e2s`, `s2s`, `e2e`, `s2e` et convertis-les par une table unique (`e2s` → `fs`, `s2s` →
  `ss`, `e2e` → `ff`, `s2e` → `sf`) ; essai de la table. Les liens dessinés (`svarLinks`, l. 265) prennent leur vrai type.
  SVAR ne dessine pas de décalage : la liste et l'info-bulle le disent en texte.
- Clavier : le formulaire sous la liste (`gantt-link-pred`, l. 479) reçoit « Type » (quatre choix en toutes lettres) et
  « Décalage (jours de travail) » ; chaque prédécesseur de la liste (l. 413-425) a un bouton « Changer… » qui ouvre les deux
  mêmes champs (méthode `links.update`). Droits : `gantt-rights.ts` lit aussi `links.update` par `decide`, jamais par un
  appel « pour voir ».
- Plan textuel : la colonne « Prédécesseurs » (l. 382-425) écrit le type et le décalage ; un lien « fin → début, 0 jour »
  s'écrit comme aujourd'hui (aucun texte de plus).
- Toute lecture facultative passe par `callIfAllowed` / `permissionFor` / `decisionFor` de
  `src/renderer/components/permissions.ts` (l. 59-92), comme `GanttView.tsx` l. 53-58 et 72. Jamais un appel « pour voir »
  qui inscrirait un refus au Journal en équipe (défaut trouvé à D-257).

**Suites de la relecture de BAO-3 (point 4) — chacune avec un essai rouge d'abord**

- `teamOrigin` (`gantt-row-days.ts` l. 29) recopie `originOf` (`views/automation-run.ts` l. 125-126). Emploie
  `originWords` exportée par le passage borné, et supprime `teamOrigin`. Essai : même texte pour les quatre origines.
- Souris : `update-task` (`GanttView.tsx` l. 194-200) part de `row.start` / `row.end` (le modèle, peut-être périmé), alors que
  le clavier relit l'élément le plus récent (`planningSpan(def, item)`, l. 156). Fais comme le clavier : période relue sur
  `currentItem`. Essai : deux gestes rapides, le second à la souris, partent des dates écrites par le premier.
- Alt + → ignoré sans message : `keyMove` rend sans rien dire quand une écriture est en cours (`busyRef`, l. 148) ou quand
  l'élément est introuvable (l. 152). Dis-le par `say` (phrase dans `gantt-messages.ts`, par exemple « Un changement est en
  cours : réessayez dans un instant. »). Même chose pour la souris (l. 191) et pour `run` (l. 116).
- Jours des personnes non relus quand les droits changent : `dueDays` (l. 63-71) n'est relu que par `planRefresh(projectId)`
  (l. 70), alors que `rights` (l. 72) l'est par `accessChanged`. Relis-le aussi sur `accessChanged`. Essai `unit-web` : un
  changement de droit `workcal.people` change la colonne « Jours comptés ».
- Échec de `readScreenScope` (`views/use-current-person.ts` l. 17-27) : il ne lève jamais, il rend
  `{ me: null, accountKey: null }`. La vue compte alors comme si personne n'était connu, sans rien dire. Quand
  `accountKey` est `null`, écris une phrase sous le diagramme (« Le compte de cet écran n'a pas pu être lu : jours de
  l'équipe. »). Ne modifie pas `use-current-person.ts` (zone COORD).

**Chevauchements à surveiller dans cette vague**

- SONDAGES (module `surveys` nouveau) ajoute aussi un bloc à `catalog.ts`, des entrées à `recovery-fields.ts`, une ligne à
  `f3b-garde-inventaire.test.ts` et une empreinte à `migrations-frozen.test.ts` : lignes voisines, fusion par l'orchestrateur.
- SAV-ANON-COURRIELS (export anonymisé) : ce chantier ne touche ni `export.ts` ni `anonymize.ts`.
- EDITEUR (description des cartes) : ce chantier ne touche pas `ItemEditor.tsx`. Le guide du chapitre 4 peut être touché
  par les deux : ici, seulement la section « Le Gantt ».
- IA-REF, SCHEMAS : aucun fichier commun prévu.
- Fin : `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` (le contrôle connaît le chantier
  depuis son inscription au registre ; le 2026-11-19 : « aucun chevauchement trouvé »).

**Essais à rejouer (sans les modifier, sauf ceux attribués)**

- `tests/integration/links.test.ts`, `a2-methodes-document`, `a4-corbeille`, `a5-projet-corbeille-*`, `acces-copies`,
  `acces-fuites-balayage-complet`, `acces-historique-lecture`, `acces-rattachement-*` (liens rendus inchangés) ;
- `recovery-fields-inventory`, `sync-dossier-recuperation`, essais des extensions sur `REFUSED_WRITE_CAPABILITIES`, essais du
  portefeuille (`portfolio*`), essais de l'export et de l'export anonymisé ;
- tous les `bao3-*` ; e2e `bao3-gantt`, `plan-pdf-frise`, `cal-planning-comptes`, `phases`, `t8-planning-echelle-couloirs`.

## Demandes au coordinateur

1. **`tests/integration/f3b-garde-inventaire.test.ts`** (fermé, rouge avec `links.update`, constaté : « méthode d’écriture non classée :
   [ 'links.update' ] »). Ajout seul, placé après le bloc SONDAGES (lui-même après le bloc CONN-M365, l. 87-89), jamais dans la ligne `core`
   de `BY_SERVICE` (l. 41) :
   ```ts
   // GANTT-LIENS (ajout seul) : `links.update` contrôle `assertWritable` dans le service (`core/links.ts`).
   BY_SERVICE.core!.push('links.update');
   ```
2. **`tests/unit/migrations-frozen.test.ts`** (rouge, constaté : « toute migration … figure dans une des listes figées »). Empreinte relevée par
   `MIGRATIONS_FINGERPRINTS_OUT=<fichier> npx vitest run tests/unit/migrations-frozen.test.ts` sur la tête de la branche ; ligne à ajouter dans
   `INTEGRATED`, après `core.0017_migration_resolutions` :
   `'core.0018_link_timing': 'a2ca88221bfe584e65ed50ac8596fa31d4965ee82dda876b5816edaa8750eedf',`
3. **SD — `tests/integration/sync-dossier-recuperation.test.ts`, essai 20 bis** (rouge : la liste des méthodes `update` de `RECOVERY_FIELDS`
   compte désormais `links.update`, sans recette). Recette proposée, **essayée localement puis retirée** (l'essai passe avec elle : clés
   `dependencyType` et `lagDays` présentes dans `sync_ops.changes`, valeurs versées) — ajout seul, après `agendaPoint` puis dans `recipes` :
   ```ts
   const amont = (await a.call('items.create', { projectId: s.alpha, typeKey: 'action', title: 'Amont' })).id;
   const lien = await a.call('links.create', { projectId: s.alpha, fromId: decision, toId: amont, kind: 'depends_on' });
   // …
   'links.update': () => ({ id: lien.id, dependencyType: 'ss', lagDays: 2 }),
   ```
4. **SD — message « Ce poste doit être mis à jour »** (prévu par la fiche, B2) : il existe pour `documents.record*` (`sync/service.ts`
   l. 3151) ; l'étendre aux opérations `links.*` qu'un poste ancien refuse (lien typé, `links.update`). Non fait ici (zone SD) ; limite écrite
   au guide.
5. **`docs/CONTRACTS.md`, journal § 8** : entrée du changement accordé (CH-128) — `Link.dependencyType?`, `Link.lagDays?`, `DEPENDENCY_TYPES`,
   `links.create` (deux clés facultatives), `links.update` (méthode nouvelle), migration `core.0018_link_timing`. La session n'a pas touché ce
   fichier.
6. Inventaire de l'export anonymisé (SAV-ANON-COURRIELS) : **aucune demande** — les essais de l'export et de l'export anonymisé rejoués sur cette
   branche passent ; si leur inventaire fige un jour les colonnes de `links`, classer `dep_type` et `lag_days` « technique » (ni nom ni texte
   libre).

7. **(Relance 1) `tests/integration/link-ends.test.ts`, l. 75** (non attribué ; rouge **déjà sur la tête `7dcc5c9`**, avant la relance, constaté
   dans une copie de travail séparée : « 1 failed | 3 passed ») : l'essai de `core.0010_link_ends` lit `SELECT * FROM links` après **toutes** les
   migrations du noyau, donc avec les deux colonnes de `core.0018_link_timing`. Correction proposée (ajout seul dans l'objet attendu, au titulaire
   de l'essai) : `dep_type: null, lag_days: null,` après `created_by: 'u',`. Ce rouge avait échappé au premier passage (non listé au journal).
8. **(Relance 1) BAO-12 — `tests/integration/bao12-raci-deux-postes.test.ts`** (branche `claude/bao-12-parties-prenantes`, demande D7 de sa
   fiche) : le `it.fails` « la même lettre posée sur deux postes avant synchronisation devrait se rejouer sans opération en échec » deviendra
   **rouge** une fois cette branche intégrée, puisque le cas est maintenant rejoué (essai `gantt-liens-rejeu`). À l'intégration : passer ce
   `it.fails` en `it` (titulaire : BAO-12 ou l'orchestrateur). Non essayé ici sur la branche de BAO-12.

## Questions au propriétaire

1. **Jours du décalage.** Un décalage de « 2 jours » se compte sur les jours de quelle personne ? Proposition appliquée :
   ceux de la personne responsable du **successeur** (celui qui attend et qui est repoussé), sinon ceux de l'équipe avec la
   mention. Un lien fin → début sans décalage garde les valeurs de BAO-3.
2. **Portefeuille et liens typés.** L'onglet Dépendances du portefeuille signale un conflit quand l'échéance de l'amont
   dépasse le début de l'aval (règle fin → début). Pour un lien début → début, ce serait une fausse alerte. Proposition
   appliquée : pour un lien autre que « fin → début, 0 jour », le portefeuille garde « supprimé », « annulé » et « en
   retard », mais ne compare plus les dates ; il dit « dates contrôlées dans le Gantt » (`DEPENDENCY_RULES` et une mention dans
   `DependenciesTab.tsx`).
3. **Où le repoussement s'applique.** Proposition appliquée : seulement dans le Gantt (gestes et liens du Gantt). Une date
   changée dans la fiche, la liste, le Kanban ou le calendrier ne repousse rien ; le Gantt montre alors le retard comme
   aujourd'hui.
4. **(Session, 2026-11-19) Lien « début → fin » sans décalage.** La fiche proposait « fin de S ≥ début de P » (S finit au plus tôt le jour où P
   commence). Proposition appliquée par la session : la même lecture des instants que « fin → début » (une fin au soir, un début au matin) :
   S peut finir **la veille** du début de P (le soir d'avant est le même instant que le matin du début), comme un « fin → début » sans décalage
   laisse B commencer le lendemain de la fin de A. Écrit dans `link-timing.ts` et au guide. Garder cette lecture, ou celle de la fiche (un jour de
   chevauchement obligatoire) ?
5. **(Session) Retard déjà là quand on touche un prédécesseur.** Proposition appliquée : après un geste, **chaque lien qui part d'un élément
   déplacé est respecté** ; un successeur qui était déjà en retard sur ce lien est donc repoussé lui aussi (même si l'élément du geste a reculé),
   jamais avancé. Autre choix possible : ne repousser que du surcroît causé par le geste (le retard d'avant resterait). Lequel garder ?
6. **(Session) Lien ajouté ou changé dans le Gantt.** Proposition appliquée (lecture de la fiche, point « Le repoussement vient … d'un
   changement de lien fait dans le Gantt ») : seul ce lien est suivi depuis le prédécesseur ; les autres liens du prédécesseur, déjà en retard
   ou non, ne sont pas rouverts. À confirmer.
7. **(Relance 1) Même lien posé sur deux postes : lequel garder ?** Règle appliquée (technique, pour que tous les postes et le point convergent
   sans échange de plus) : le lien de **plus petit identifiant** reste, avec son type et son décalage ; c'est donc l'un des deux, sans lien avec
   l'heure. Autre choix possible : garder le premier reçu par le point (demanderait un changement de la synchronisation, zone SD). À confirmer.
   **(Relance 2) Précision appliquée en attendant** : un retrait efface, pour la même paire, tout lien posé au plus tard à son heure (heure de
   l'opération) ; un lien posé après le retrait reste ; parmi les liens restants, le plus petit identifiant reste (les autres sont gardés « en réserve »
   et reviennent si le gardé est retiré par une opération plus ancienne). Choix technique pour que tous les postes et le point convergent quel que soit
   l'ordre de synchronisation ; il dépend des heures des postes (voir limites de la relance 2). À confirmer avec la question 7.

## Journal

2026-11-19 — fiche écrite au moment A (D-258).

2026-11-19 — session GANTT-LIENS (branche `claude/gantt-liens`, partie de `claude/scr-integration` tête `fe77771`). Rien n'est « terminé » :
l'orchestrateur intègre et vérifie sur le produit assemblé.

**UC couverts (partiellement, sur la branche)** : UC-16 (Gantt : quatre types, décalage, repoussement, une seule annulation) ; UC-21 (contrat des
liens `depends_on` : type et décalage, portefeuille) ; UC-20 seulement en lecture (jalons d'étape non touchés).

**Ordre suivi.** Contrôle des chevauchements au début (« aucun chevauchement trouvé ») ; règles des quatre types **écrites avant tout code**
(`src/core/domain/link-timing.ts`, en-tête : instants, contrainte vers l'avant, écart, passage arrière, calendrier du lien, décalage négatif,
jalon, bornes, repoussement) ; puis contrat, calcul, plan, écran, guide.

**Fichiers attribués modifiés ou créés** : `src/core/domain/critical-path.ts` ; `src/core/domain/link-timing.ts` (nouveau) ;
`src/core/domain/successor-shift.ts` (nouveau) ; `src/renderer/features/projects/gantt/` (`GanttView.tsx`, `gantt-dates.ts`,
`gantt-messages.ts`, `gantt-model.ts`, `gantt-rights.ts`, `gantt-row-days.ts`, `gantt-write.ts`, `gantt-shift.ts` nouveau) ;
`tests/unit/gantt-liens-chemin-critique.test.ts`, `tests/unit/gantt-liens-decalage.test.ts`, `tests/unit/gantt-liens-historique-portefeuille.test.ts`,
`tests/unit-web/gantt-liens-ecran.test.ts`, `tests/unit-web/gantt-liens-suites-bao3.test.ts`, `tests/integration/gantt-liens-contrat.test.ts`,
`tests/integration/gantt-liens-voyage.test.ts`, `tests/e2e/gantt-liens.spec.ts` (nouveaux) ; cette fiche.

**Essais de BAO-3 adaptés (geste ou phrase changés exprès, aucune valeur attendue d'un calcul changée)** :
- `tests/unit-web/bao3-bascule-gantt.test.ts` : « `type: 'e2s' as const` » → « `type: TYPE_TO_SVAR[l.type ?? 'fs']` » (les flèches prennent leur
  vrai type) ;
- `tests/unit-web/bao3-lecture-seule.test.ts` : le droit `links.update` est lu aussi (`asked` compte 4 méthodes ; `linkUpdate: false` dans le
  résultat mêlé) ;
- `tests/e2e/bao3-gantt.spec.ts` : Alt + → sur A repousse désormais B, C et D (annonce nouvelle, un seul « Annuler » remet tout) ; la valeur
  « −1 jour (retard) » de BAO-3 est **gardée**, montrée par une date écrite hors du Gantt (`items.update`), qui ne repousse rien ; le lien
  « C dépend de B » ajouté au clavier repousse C (+ 5 j) et D (+ 2 j) au lieu de laisser un retard ; « Annuler » retire le lien et remet les
  dates. `bao3-chemin-critique` et `bao3-marges-personne` : **inchangés et verts**.

**Passages bornés faits** (CH-128) : `entities.ts` (`DEPENDENCY_TYPES`, `DependencyType`, `Link.dependencyType?`, `Link.lagDays?`) ;
`api/core.ts` (deux clés facultatives de `links.create`, schéma `links.update`, résultat `'links.update': Link`) ; `migrations.ts`
(`core.0018_link_timing`, à la fin, aucune migration existante touchée) ; `links.ts` (`LinkRow`, `toLink`, `create`, `update` nouvelle ;
**annoncé** : une aide privée `timing()` placée avant `create`, deux constantes locales `rowTiming` et `LINK_TIMING_KIND`, et l'import de
`link-timing.ts` ; `list`, `delete`, `wouldCycle`, extrémités inchangés) ; `handlers.ts` (`'links.update'`) ; `catalog.ts` (bloc commenté
GANTT-LIENS, groupe `links`) ; `extensions/permissions.ts` (`links.update` dans `REFUSED_WRITE_CAPABILITIES`) ; `recovery-fields.ts` (zone SD :
`create('kind', 'dependencyType', 'lagDays')` — exception nommée — et `'links.update': update('dependencyType', 'lagDays')`) ;
`history-text.ts` (phrase de l'action `updated` dans `linkEventDetail` et dans la branche `link` de `describeProjectEvent` ; **annoncé** : une
ligne d'import de `timingChangeText`) ; `portfolio/dependencies.ts` (`buildEdges` sans les deux conflits de dates pour un lien typé, phrase
ajoutée à `DEPENDENCY_RULES`) ; `DependenciesTab.tsx` (mention « début → début, + 2 j : dates contrôlées dans le Gantt » ; **annoncé** : la
mention est une liste sous le tableau « Dépend de », les liens étant lus par `callIfAllowed('links.list', …)`, sans trace, car
`DependencyEdge` ne porte pas le type) ; `automation-run.ts` (`originWords` exportée, `originOf` en dérive, même texte).

**Fichier partagé — guide** (`docs/guide/04-projets-vues.md`, section « ### Le Gantt » seulement). Phrase réécrite (rendue fausse) :
- avant : « À la souris : tirez du rond au bout droit d'une barre vers le début d'une autre barre ; seul le lien **fin → début** est pris en
  charge (« B dépend de A » : B commence après la fin de A). Au clavier : le formulaire « Ajouter une dépendance fin → début » sous la liste
  (« Élément », « Dépend de », « Ajouter le lien ») ; le bouton « × » d'un prédécesseur retire le lien. Une dépendance en boucle est refusée.
  « Annuler » retire le lien ajouté, ou recrée le lien retiré. »
- après : les quatre types selon les bouts tirés ; formulaire « Ajouter une dépendance » (« Type », « Décalage (jours de travail) ») ;
  « Changer… » ; boucle refusée quel que soit le type ; « Annuler » remet aussi le type et le décalage d'avant.
Ajouts : « Types de lien et décalage », « Successeurs repoussés », « Un seul « Annuler » », « Limites des liens typés », « Équipe aux versions
mêlées » (règle R-ANCIEN : « mettez à jour le point d'abord, puis tous les postes, avant d'employer un type ou un décalage », et sa limite).

**Commandes exécutées et résultats**
- `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` au début : « aucun chevauchement trouvé ».
- Rouges d'abord (sorties gardées pendant la session) : `gantt-liens-contrat` sur le code d'avant : 12 rouges, 1 vert (le schéma ancien, vrai des
  deux côtés) ; `gantt-liens-voyage` sur `fe77771` (copie de travail séparée) : 4 rouges ; `gantt-liens-chemin-critique` : 12 rouges ;
  `gantt-liens-decalage` : module absent ; `gantt-liens-ecran`, `gantt-liens-suites-bao3`, `gantt-liens-historique-portefeuille` sur `fe77771` :
  rouges (aides absentes) ; chaque suite de BAO-3 est aussi rendue rouge une à une par mutation (ci-dessous).
- Mutations (correction défaite, essai rejoué, fichier remis) : M1 `ss` relié à la fin de P → 3 rouges ; M3 type toujours rendu dans `Link` →
  4 rouges ; M4 Alt + → silencieux → 1 rouge ; M5 `dueDays` non relus sur les droits → 1 rouge ; M6 lien simple envoyé avec un type → 1 rouge ;
  M7 annulation composée sans relecture → 1 rouge ; M8 plus petit repoussement au lieu du plus grand → **survivait**, essai des branches renforcé
  (D atteint par deux liens de repoussements différents), puis 1 rouge ; M9 décalage hors bornes accepté → 1 rouge ; M2 « avancer si l'écart est
  positif » → survit (mutant équivalent : `Math.max(…, 0)` et `k > 0` protègent aussi) ; M2b les trois gardes retirées ensemble → 2 rouges.
- `npx vitest run` (un seul à la fois) des essais de la fiche et voisins (89 fichiers : `links`, `a2-methodes-document`, `a4-corbeille`,
  `a5-projet-corbeille-*`, `acces-copies`, `acces-fuites-balayage-complet`, `acces-historique-lecture`, `acces-rattachement-*`,
  `recovery-fields-inventory`, `sync-dossier-recuperation`, `f3b-garde-inventaire`, `connectors-portees`, `portfolio*`, `backup`, export et
  export anonymisé, essais lisant `REFUSED_WRITE_CAPABILITIES`, `migrations-frozen`, `presets-sans-assistant`, historiques, tous les `bao3-*`,
  tous les `gantt-liens-*`) : **1 309 réussis, 3 échoués, 7 ignorés, 1 échec attendu** ; les 3 échecs sont les listes figées d'autres zones
  (demandes 1, 2, 3 ci-dessus), attendus par la fiche ; aucun autre.
- Dernier passage des essais du chantier et de BAO-3 (`tests/unit/gantt-liens-*`, `tests/unit-web/gantt-liens-*`,
  `tests/integration/gantt-liens-*`, `tests/unit/bao3-*`, `tests/unit-web/bao3-*`) : 16 fichiers, 134 réussis ; puis
  `gantt-liens-historique-portefeuille` : 4 réussis.
- `npm run typecheck` : vert. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `node scripts/build.mjs` : « Build terminé ». `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/gantt-liens.spec.ts
  tests/e2e/bao3-gantt.spec.ts` : 4 réussis ; `… plan-pdf-frise cal-planning-comptes phases t8-planning-echelle-couloirs` : 7 réussis.
- `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` à la fin : « Verdict : aucun chevauchement trouvé ».

**Limites (écrites au guide quand elles concernent la personne)**
- Pas d'écriture groupée atomique de plusieurs éléments : les éléments s'écrivent un par un ; un échec arrête, dit ce qui n'est pas écrit et
  garde « Annuler » pour la partie écrite (aucune méthode créée).
- Le décalage n'est pas dessiné par SVAR (texte de la liste et de l'annonce seulement) ; aucune info-bulle de flèche (SVAR n'en offre pas sans
  fonction PRO) ; la création d'un lien **à la souris** n'est prouvée que par l'essai de la table (`gantt-liens-ecran`), pas en e2e.
- Fichier du projet fait **avant** `core.0018` : refusé par un poste à jour (« version plus ancienne », règle existante du fichier du projet,
  constatée par `gantt-liens-voyage`) ; le même espace, ouvert par la version à jour, lit ses liens « fin → début, 0 jour ».
- Poste ancien : un lien typé ou `links.update` ne se rejoue pas (demande 4) ; règle R-ANCIEN au guide.
- Un compte qui n'a que la capacité `links.create` ne peut pas changer un type ; deux liens de types différents entre les deux mêmes éléments
  sont impossibles ; type et décalage refusés sur une dépendance vers un autre projet.
- La fiche d'un élément ne montre pas le type ; l'import MS Project ne crée pas de liens typés.
- Un successeur dont le plan d'écriture échoue (rôle de date absent, élément disparu) est dit « non déplacé » ; ses propres successeurs ont pu
  être repoussés sur l'hypothèse de son déplacement (seulement repoussés, jamais avancés).
- Le repoussement ne part que du Gantt (question 3).

**Décisions ouvertes** : questions 4, 5 et 6 ci-dessus (propositions appliquées) ; questions 1 à 3 (propositions appliquées, réponses du
propriétaire attendues) ; demandes 1 à 5 au coordinateur.

### Relance 1 (2026-11-19)

Partie de `claude/gantt-liens` (tête `7dcc5c9`). Relecture adverse « à corriger ». Rien n'est « terminé » : l'orchestrateur intègre et vérifie.

**Point 1 — portefeuille et liens typés.** Fait. `src/backend/modules/core/links.ts` l. 12-13 et 27 : `LinkRow` et `toLink` exportés (passage
borné `LinkRow`/`toLink`) ; `src/backend/modules/portfolio/service.ts` l. 24-25 : import de `toLink` et `LinkRow` depuis `../core/links`, la copie
locale (sans `dep_type` ni `lag_days`, ancienne l. 153-172) est **supprimée** (CH-12) ; `ownedLinks`, qui alimente `buildEdges` (vue de plusieurs
projets et synthèse), lit maintenant le type et le décalage. Essai neuf `tests/integration/gantt-liens-portefeuille.test.ts` (par le service) : lien
« début → début » dont l'amont finit après le début de l'aval → aucun `upstream_after_start` dans la vue projet, dans la vue de plusieurs projets et
dans le compte de la synthèse ; témoin « fin → début » toujours en conflit ; lien changé par `links.update` (+ 3 j) non comparé. Rouge d'abord :
« Tests 2 failed | 1 passed (3) » (`Received: ["upstream_after_start"]` dans la vue de plusieurs projets ; le témoin passe) ; vert : « 3 passed ».

**Point 2 — rejeu des liens** (`src/backend/modules/core/links.ts`, contrat des liens, sans toucher la synchronisation).
- (a) Fait : l. 175-185, au rejeu (`callInfo().replayed`), une paire déjà liée n'est jamais refusée pour un autre type ; le refus « Ce lien existe
  déjà… » ne vaut que pour l'appel local (l. 186-190, inchangé).
- (b) D7 de BAO-12, pose : fait dans le contrat. Au rejeu, l'identifiant imposé est pris (`newEntityId`) et une règle fixe départage : le **plus
  petit identifiant** reste (l. 182). Plus grand : le lien déjà là est rendu tel quel ; plus petit : le lien déjà là est retiré et le lien rejoué est
  posé avec les paramètres de l'opération (même ligne que chez son auteur). La même règle s'applique au point et sur chaque poste, donc tous
  convergent ; chaque passage de l'essai emprunte les deux branches (au point, l'opération de N garde ou remplace ; sur N, celle de A fait
  l'inverse). **Type qui reste** (dit au guide, « Même lien sur deux postes ») : celui du lien gardé, donc de l'un des deux postes, choisi par le
  logiciel ; question 7 au propriétaire.
- (b) D7, retrait : fait. `delete` l. 268-269 : au rejeu, un lien déjà absent → rien à écrire, rien d'inscrit (au lieu de « Lien introuvable »).
- Essai neuf à deux postes et un point réels `tests/integration/gantt-liens-rejeu.test.ts` (trois cas : (a), D7 pose, D7 retrait ; attendu : aucune
  opération reçue en échec, aucune refusée par le point, mêmes lignes `links` partout). Rouge d'abord : « Tests 3 failed (3) » — (a)
  `VALIDATION` « Ce lien existe déjà : changez son type par « Changer… ». », D7 pose `CONFLICT` « Rejeu divergent : l'opération n'a pas créé les
  mêmes entités que l'original. », D7 retrait `NOT_FOUND` « Lien introuvable. » ; vert : « 3 passed ». Mutation (garder toujours le lien déjà là,
  l. 182) : « 2 failed | 1 passed », fichier remis.
- Aucune demande à SD n'est nécessaire pour ces deux cas. **Limites** : une écriture faite hors ligne sur le lien qui n'est pas gardé (par exemple
  `links.update` de son identifiant) n'est pas couverte (non essayé ; dit au guide « peut être refusée ») ; l'historique du poste dont le lien
  est remplacé garde l'inscription de sa propre création. Demande 8 : l'`it.fails` D7 de BAO-12 deviendra rouge à l'intégration.

**Point 3 — essai creux.** Fait : `tests/integration/gantt-liens-contrat.test.ts` l. 255-263. Une copie n'a pas de liens (`sync_copy_documents` :
`meeting`, `item`, `project`, `sync/index.ts` l. 281). L'essai prouve maintenant, sous le compte administrateur, qu'on ne peut pas poser un lien
dans la copie (`FORBIDDEN`, « Ce projet n'existe sur ce poste… ») et que `links.update` sur un identifiant absent rend exactement `NOT_FOUND`
(plus d'alternative `FORBIDDEN|NOT_FOUND`). Le résultat attendu de la fiche (« dans une copie ») est précisé en conséquence. Pas d'essai rouge
possible ici : c'est l'essai lui-même qui était faible ; sa forme nouvelle est verte (« 13 passed » à ce moment).

**Point 4 — fiche.** Fait (rien à coder) : « Précisions du moment A », paragraphe « Fichier du projet d'avant `core.0018` » reformulé : refusé
par un poste à jour, comme pour toute migration nouvelle (`projectfile/verify.ts` l. 105-106) ; l'espace d'avant lit « fin → début, 0 jour ».

**Point 5 — mineurs.**
- `undoShift` : fait. `gantt-write.ts` l. 87 (`UndoReport.linkWhy`) et l. 215-219 : un lien qui ne revient pas ne fait plus perdre le compte ;
  `gantt-messages.ts` l. 149-153 (`undoReport(restored, kept, linkWhy)` : « 1 remis, 1 gardé : R-b changé à la main depuis. Le lien n'a pas été
  remis : le lien n'existe plus. ») ; `GanttView.tsx` l. 330 passe `report.linkWhy`.
- `DependenciesTab` : **déjà vrai, rien changé**. Ses deux lectures (`useQuery`, l. 102 et 107) n'ont pas de filtre et `useQuery` relit à chaque
  avis `data.changed` (`api/hooks.ts` l. 20, défaut `() => true`) ; `links.update` émet l'avis `link / updated` (`record`). Essai de preuve, vert
  d'emblée (aucun défaut à rendre rouge) : `gantt-liens-contrat` « un changement de lien émet un avis… ».
- `successorWrites` : fait. `gantt-shift.ts` l. 91-96 : dates de chaque tâche relues sur l'élément le plus récent (`currentItem` +
  `planningSpan`) ; `GanttView.tsx` l. 207-214 (`freshSpan` l. 208, employé l. 214), le prédécesseur d'un lien ajouté ou changé part aussi de ses dates fraîches.
- `links.update` : fait. `links.ts` l. 235-242 : extrémité supprimée refusée comme `create` (« Impossible de lier un élément supprimé. ») ;
  `handlers.ts` l. 297-302 : `assertProducedByRemovable(p.id)` avant le service, comme `links.delete` (**annoncé** : l'entrée `links.update` du
  passage borné change de forme, même modèle que `links.delete`).
- `history-text.ts` : **annoncé** — en plus de la ligne d'import (l. 5), les lignes **existantes** l. 160 (`detail:` de `linkEventDetail`, réécrit
  en trois branches) et l. 241 (le `return` de la branche `link` de `describeProjectEvent`) ont été **modifiées** au premier passage (phrase
  `updated`), dans les passages bornés.
- `gantt-row-days.ts` : ligne vide en double retirée (l. 27-28).
- Essais rouges d'abord : `gantt-liens-contrat -t "relance 1"` : « Tests 2 failed | 13 skipped (15) » (« promise resolved … instead of
  rejecting » ; « expected { code: 'VALIDATION' } to deeply equal { code: 'FORBIDDEN' } ») → « 15 passed » ; `gantt-liens-ecran -t "relance 1"` :
  « Tests 2 failed | 16 skipped (18) » (`{ ok: false }` au lieu du compte ; B repoussé sur des dates périmées) → « 18 passed ».

**Fichiers modifiés (relance 1)** : attribués : `src/renderer/features/projects/gantt/` (`GanttView.tsx`, `gantt-messages.ts`, `gantt-row-days.ts`,
`gantt-shift.ts`, `gantt-write.ts`), `tests/integration/gantt-liens-contrat.test.ts`, `tests/integration/gantt-liens-portefeuille.test.ts` (neuf),
`tests/integration/gantt-liens-rejeu.test.ts` (neuf), `tests/unit-web/gantt-liens-ecran.test.ts`, cette fiche. Passages bornés : `core/links.ts`,
`core/handlers.ts`, `portfolio/service.ts` (accordé pour la relance). Partagé : `docs/guide/04-projets-vues.md`, section « Le Gantt », paragraphe
ajouté « Même lien sur deux postes » (ajout seul).

**Non fait (orchestrateur, comme demandé)** : D1 (`f3b-garde-inventaire`), D2 (empreinte de `core.0018`), D3 (recette 20 bis), D5 (§ 8 de
`CONTRACTS.md`), registre, STATUS, DECISIONS. Rien sous `.github/`.

**Commandes exécutées et décomptes (recopiés de la sortie)**
- Début : `npm run typecheck` vert ; `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` : « Verdict : aucun chevauchement
  trouvé ».
- `npx vitest run` des 48 fichiers touchés et voisins (`links`, `link-ends*`, `a2-methodes-document`, `a4-corbeille`, `a5-projet-corbeille-*`,
  `acces-copies`, `acces-fuites-balayage-complet`, `acces-historique-lecture`, `acces-rattachement-*`, `recovery-fields-inventory`,
  `sync-dossier-recuperation`, `portfolio*`, `meetings-copies`, `capture-precablage`, `d2a-etiquettes*`, tous les `gantt-liens-*` et `bao3-*`,
  essais lisant `REFUSED_WRITE_CAPABILITIES`) : « Test Files 2 failed | 45 passed | 1 skipped (48) », « Tests 2 failed | 425 passed | 6 skipped
  (433) ». Les deux échecs : `sync-dossier-recuperation` 20 bis (demande 3, attendu) et `link-ends` « reconstruit links… » (demande 7, **déjà rouge
  avant la relance** : rejoué sur `7dcc5c9` dans une copie de travail séparée, « Tests 1 failed | 3 passed (4) »).
- Après le dernier changement de l'essai du contrat : `gantt-liens-contrat` « 16 passed (16) ».
- Fin : `npm run typecheck` vert ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `node scripts/build.mjs` : « Build
  terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/gantt-liens.spec.ts tests/e2e/bao3-gantt.spec.ts` : « 4 passed » ;
  `check-overlaps --statique --chantier GANTT-LIENS` : « Verdict : aucun chevauchement trouvé ».

**Décisions ouvertes** : question 7 (lien gardé au rejeu) ; questions 1 à 6 ; demandes 1 à 8.

### Relance 2 (2026-11-19)

Partie de `claude/gantt-liens` (tête `c4146de`, relance 1 ; la copie locale était à `7dcc5c9`, avancée sans conflit). Relecture de suivi
« à corriger ». Rien n'est « terminé » : l'orchestrateur intègre et vérifie sur le produit assemblé.

**Point 1 — divergence silencieuse entre postes (important).** Fait dans le contrat des liens (`src/backend/modules/core/links.ts`), sans toucher la
synchronisation.
- Essai d'abord, à deux postes et un point réels (`tests/integration/gantt-liens-rejeu.test.ts` l. 143 et suivantes, bloc « retrait d'un lien remplacé
  (relance 2) ») : le scénario de la relecture (N pose `b`, A pose `a`, `b < a`, N retire `b`, le point reçoit A d'abord), le même avec N d'abord, et
  « N pose puis retire `b`, A pose `a` ensuite ». Rouge : « Tests 3 failed | 3 skipped (6) » — N garde le lien `a` (`dep_type: 'ss'`) que A et le point
  n'ont plus (`expected [ { …(5) } ] to deeply equal []`, l. 88 de `clean`) ; avec N d'abord, c'est A qui s'écarte (`expected [] to deeply equal
  [ { …(5) } ]`).
- Constat : aucune règle fondée seulement sur l'état local de N ne converge pour les deux ordres d'arrivée au point (N voit la même chose dans les deux
  cas, le point finit autrement). La correction rend donc le résultat **indépendant de l'ordre** :
  - l. 159 et 413 : `create` et `delete` écrits sous un seul instant (`atInstant(now())`), l'heure reprise par le rejeu partout ;
  - l. 236 `pairMemory` : mémoire de la paire lue dans l'historique local (`events`, reproduit par le rejeu, repris du point au réalignement) : heure du
    dernier retrait et liens « en réserve » ;
  - l. 179-205 (rejeu de `create`) : une pose d'heure ≤ dernier retrait connu est effacée (l. 188, mise en réserve morte : un retrait de cet
    identifiant rejoué plus tard retrouve sa paire) ; plus grand identifiant que la ligne : mis en réserve (l. 194) ; plus petit : la ligne passe en
    réserve et le lien rejoué est posé, extrémité `link_ends` reposée ;
  - l. 413-452 (`delete`) : retrait d'un lien en réserve (l. 418, appel local ou rejeu) inscrit et vaut pour la paire ; après tout retrait, `settlePair`
    (l. 347) retire la ligne posée avant lui et repose le plus petit lien en réserve posé après lui ; l. 428 : retrait rejoué d'un lien jamais reçu → rien ;
  - l. 215 (appel local) : refus clair si l'horloge du poste n'a pas encore atteint l'heure du dernier retrait de la paire (sinon ce poste resterait seul
    avec le lien).
- Vert : « Tests 8 passed (8) » (les trois cas, plus deux essais ajoutés ci-dessous, plus les trois de la relance 1). Les trois postes finissent
  identiques dans chaque cas (aucune opération reçue en échec, aucune refusée).
- Mutations (fichier remis après chacune ; `gantt-liens-rejeu` + `gantt-liens-reserve`) : M1 pas d'effacement d'une pose antérieure au retrait (l. 188)
  « Tests 4 failed | 6 passed (10) » ; M2 retrait d'un lien en réserve sans `settlePair` « 2 failed | 8 passed » ; M3 aucun lien reposé depuis la réserve
  « 2 failed | 8 passed ».
- Aucune demande à SD n'est nécessaire pour ce cas. Guide : `docs/guide/04-projets-vues.md` l. 983, paragraphe ajouté « Lien posé d'un côté, retiré de
  l'autre » (ajout seul, section « Le Gantt »), règle appliquée et question 7 dites.

**Point 2 — mineurs.**
- Lien remplacé → événement « retiré » : fait. `links.ts` l. 270 `reserve` : action `deleted` avec `superseded: true`, `replacedBy` (lien gardé, ou
  `null` si effacé par un retrait) et de quoi le reposer (heure, auteur, type, décalage) ; `recordCreated` l. 291 (`replaces`, `restored`). La phrase de
  l'historique reste « retiré » (`history-text.ts` non touché). Essai : `gantt-liens-rejeu` « le lien remplacé par la règle laisse un événement
  « retiré »… » (sur N, `lagDays: 2` gardé dans l'événement).
- Annulation du Gantt d'un lien remplacé : fait. `gantt-write.ts` l. 57 (`LinkCreatedUndo.pair`), l. 123 (`createLink` garde la paire), l. 208
  `undoLinkCreated` (lien absent mais paire liée : c'est ce lien qui est retiré, note `LINK_REPLACED_UNDONE` ; sans lien : « le lien n'existe plus »),
  l. 91 et 241, 256 (`UndoReport.linkNote`) ; `gantt-messages.ts` l. 88 et 151 (`undoReport(…, linkNote)`) ; `GanttView.tsx` l. 229-232 et 330.
  Essais `tests/unit-web/gantt-liens-ecran.test.ts` l. 319 et suivantes (quatre) ; l. 297 (relance 1) adaptée exprès au texte prolongé de l'appel.
- Lien entre projets remplacé, `link_ends` reposée : fait (`insertRow` l. 314, `endOf` l. 310 ; l. 441-451 : l'extrémité emportée par le retrait est
  reposée sur le lien qui revient — défaut trouvé par l'essai : « expected [] to deeply equal [ { …(3) } ] », corrigé). Essai neuf
  `tests/integration/gantt-liens-reserve.test.ts` (rejeu direct par le port du module `sync`, modèle `meetings-merge`, deux essais).
- Retrait rejoué d'un lien jamais reçu : traité selon le point 1 (rien d'écrit, l. 428 ; essai dans `gantt-liens-reserve`).
- Rouge d'abord des essais neufs, rejoués sur les sources d'avant (sources mises de côté le temps de l'essai, `git stash` de `src/` puis remises) :
  intégration « Tests 7 failed | 3 passed (10) » ; écran `-t "relance 2"` « Tests 4 failed | 18 skipped (22) ».

**Limites (relance 2).** La règle compare les heures des opérations : avec des horloges décalées, le résultat reste le même partout, mais un retrait
peut effacer une pose faite « juste après » sur un poste en retard (et ce poste refuse alors la pose locale, message à l'appui). La mémoire vit dans
l'historique local : un historique retiré par une autre voie que le réalignement (aucune connue pour les liens) la perdrait. Sur un poste qui ne
détient pas l'objet cible, un lien entre projets n'est pas rejoué par `links.create` (il arrive par un document `link-end`, zone SD) : la règle ne
s'y applique pas ; elle est sans objet tant que le point sert le lien qu'il garde. `links.update` rejoué sur un lien en réserve : toujours non couvert
(limite de la relance 1). Annulation dans le Gantt : un lien remplacé dont la paire a disparu dit « le lien n'existe plus ».

**Fichiers modifiés (relance 2)** : passage borné du contrat des liens : `src/backend/modules/core/links.ts` ; attribués : `GanttView.tsx`,
`gantt-messages.ts`, `gantt-write.ts`, `tests/integration/gantt-liens-rejeu.test.ts`, `tests/integration/gantt-liens-reserve.test.ts` (neuf),
`tests/unit-web/gantt-liens-ecran.test.ts`, cette fiche (journal, précision de la question 7) ; partagé : `docs/guide/04-projets-vues.md` (un
paragraphe ajouté dans « Le Gantt »).

**Non fait (orchestrateur, comme demandé)** : D1, D2, D3 (recette 20 bis), D5 (§ 8), demande 7 (`link-ends.test.ts`), demande 8 (`it.fails` de
BAO-12), registre, STATUS, DECISIONS. Rien sous `.github/`. Lecteur OneNote non touché.

**Commandes exécutées et décomptes (recopiés de la sortie)**
- `npm ci --ignore-scripts` (`node_modules` absent) : sortie 0.
- Début : `npm run typecheck` vert ; `node scripts/controle/check-overlaps.mjs --statique --chantier GANTT-LIENS` : « Verdict : aucun chevauchement
  trouvé ».
- `npx vitest run tests/integration/gantt-liens-rejeu.test.ts -t "relance 2"` (avant la correction) : « Tests 3 failed | 3 skipped (6) » ; après :
  `gantt-liens-rejeu` « Tests 8 passed (8) » ; `gantt-liens-reserve` « Tests 2 passed (2) » ; `gantt-liens-ecran` « Tests 22 passed (22) ».
- Voisins (86 fichiers : ceux de la relance 1, plus `audit`, `backup-export*`, `collaboration-l7-preuve`, `copies-lecture`, `access-link-ends-mask`,
  `f3-gardes-usage`, `scr-a1*`, `history-*`, et tout essai appelant `links.create` / `links.delete`) : « Test Files 3 failed | 80 passed | 1 skipped
  (84) », « Tests 3 failed | 768 passed | 8 skipped (779) ». Les trois échecs sont connus et à l'orchestrateur : `f3b-garde-inventaire`
  (« expected [ 'links.update' ] », D1), `sync-dossier-recuperation` 20 bis (D3), `link-ends` « reconstruit links… » (`dep_type: null`, demande 7).
- Fin : `npm run typecheck` (sortie 0) ; `npm run lint:boundaries` : « Frontières d'architecture : conformes. » ; `node scripts/build.mjs` : « Build
  terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/gantt-liens.spec.ts tests/e2e/bao3-gantt.spec.ts` : « 4 passed » ;
  `check-overlaps --statique --chantier GANTT-LIENS` : « Verdict : aucun chevauchement trouvé ».

**Décisions ouvertes** : question 7 (lien gardé, et précision de la relance 2 sur le retrait) ; questions 1 à 6 ; demandes 1 à 8.

- 2026-11-24 — **annonce P-6 (D-271, moment A, ORCH)** : passage borné **CH-218** de BAO-8 (sous-étape 4a, relance 1) sur
  `src/renderer/features/projects/history-text.ts`, où GANTT-LIENS tient un passage (`linkEventDetail`, branche `link` de
  `describeProjectEvent`) : aides `label` et `value` de `describeItemEvent` (l. 170 et 174) et branche `updated` de
  `describeProjectEvent` (l. 266-268) : une clé de l'outil est nommée par la définition de `budgetToolFields`, jamais la clé technique ;
  rien d'autre, aucune ligne de vos passages. L'essai `tests/unit/gantt-liens-historique-portefeuille.test.ts` est rejoué par BAO-8. *(Orchestrateur, moment A, D-271.)*
- 2026-11-25 — **annonce P-6 (D-271, moment A de la relance 2 de 4a, ORCH)** : passage borné **CH-232** de BAO-8 sur
  `src/renderer/features/projects/history-text.ts` (l. 172 dans `describeItemEvent`, l. 269 dans `describeProjectEvent`) : repli des
  libellés et des valeurs des clés de l'outil sur `budgetToolFieldDef` quand la version actuelle ne fait plus du type un type
  budgétaire ; rien d'autre, aucune ligne de vos passages. L'essai `tests/unit/gantt-liens-historique-portefeuille.test.ts` est rejoué
  par BAO-8. *(Orchestrateur, moment A, D-271.)*

### 2026-11-27 — annonce P-6 de la coordination (D-274, demande D2 de BAO-21)

Une ligne ajoutée par la coordination à `HISTORY_KINDS` (`src/core/contracts/api/core.ts`, cité par CH-128) : `'document_review'`, genre des
événements du circuit de visa (BAO-21 étape 3) ; additif, aucun autre genre changé ; `tl2-historique-api` vert. *(Orchestrateur, moment A, D-274.)*
