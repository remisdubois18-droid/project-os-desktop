# BAO-11 — RAID : registre des problèmes, vue risques-actions-problèmes-décisions, revue des risques

- **Branche** : `claude/bao-11-raid`
- **UC** : UC-17 (suivre les risques : revue, date, résiduel ; `docs/USE_CASES.md` l. 35) ; UC-15 (vue consolidée et rappels
  tirés des données réelles, l. 33) ; UC-35 en lien seulement (une décision reste liée à la réunion où elle a été prise,
  l. 63) ; UC-16 en lecture (actions montrées, jamais changées par ce chantier, l. 34).
- **Préalables** : aucun pour les étapes 1 à 3. Étape 4 (point d'extension « échéances des modules » du centre
  « Rappels ») : **après l'intégration de BAO-21** (qui change `ReminderCenter.tsx`) ; l'orchestrateur le dit par une relance.
  Décision de la coordination (relecture du moment A, D-259) : BAO-11 est le **titulaire unique** des fichiers des rappels
  pendant la vague ; BAO-10 (étape 5) emploie ensuite ce point d'extension, sans passage propre.
- **État** : actif — session lancée le 2026-11-19 ; étapes 1 à 3 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relues ; étape 4 (échéances des modules dans le centre « Rappels ») faite sur la branche le 2026-11-20 (vague D-262) ; relance 1 de l'étape 4 faite sur la branche le 2026-11-20 (droit `risks.register`, notification de bureau, cycle d'import), à relire et à intégrer ; demande 3 tenue par l'orchestrateur, demande 4 faite par passage borné
- **Niveau du modèle** : **proposé : niveau 1, Opus 5.5, effort moyen.** Raison : calculs purs et écrans ; aucune méthode
  d'écriture nouvelle, aucune table, aucun droit nouveau, aucune donnée personnelle nouvelle (les écritures passent par
  `items.update`, `links.create` et `links.delete`, déjà contrôlées). **Niveau 1 confirmé par la coordination** (relecture du
  moment A).
- **Mission** : Réponse du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « RAID et changements » parmi les
  outils utiles à lancer maintenant. Mission tirée de la ligne BAO-11 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md` l. 40) : « RAID : registre des problèmes d'office, vue consolidée
  risques-actions-problèmes-décisions, revue des risques (date, rappel, résiduel), décision avec « pourquoi » et lien à une
  réunion » ; constat du relevé : « « Problème » seulement dans des méthodes de la bibliothèque ; aucune revue des
  risques ». Taille estimée : moyen. Le chantier livre, en **quatre étapes livrables seules**, dans cet ordre :
  1. **Bloc `modules.raid` et vue RAID.** Un bloc de méthode dit quels types sont des « problèmes » (aucun trait nouveau,
     voir les précisions). Un onglet « RAID » du projet montre en un seul endroit les risques, les actions, les problèmes et
     les décisions, ouverts par défaut, chacun une seule fois, avec son état, sa personne en charge et sa date. Un exemple de
     type « Problème » s'ajoute au brouillon d'une méthode dans le Studio, sur demande, comme les autres exemples.
  2. **Revue des risques.** Le bloc désigne, par type de risque, la date de la prochaine revue, la date de la dernière
     revue et la probabilité et l'impact résiduels. La vue RAID montre les revues à faire et en retard, et la criticité
     résiduelle calculée par la même règle que le registre des risques. « Marquer revu » écrit la date du jour et la
     prochaine date choisie par la personne, par une écriture ordinaire de l'élément.
  3. **Décisions : « pourquoi » et réunion.** Le bloc désigne le champ du « pourquoi » d'un type de décision. La vue montre
     ce champ et signale une décision sans « pourquoi ». Elle montre la réunion liée (lien `decided_in`, déjà posé quand
     une décision naît d'une réunion) et permet de lier ou de délier une décision à une réunion du projet.
  4. **Point d'extension « échéances des modules » et rappel des revues** (après l'intégration de BAO-21) : le centre
     « Rappels » reçoit un groupe nouveau « Échéances des modules », alimenté par des aides pures de modules ; la première
     est celle des revues de risques. Passage borné décrit plus bas (décision de la coordination).

  Hors mission : nouvelle version des méthodes fournies (voir la question 1) ; export ou impression de la vue RAID (BAO-16,
  BAO-8) ; changement du registre ou de la matrice des risques existants.

## Résultats attendus

**Étape 1 — bloc et vue RAID**

1. Le bloc `modules.raid` est validé par le module `raid` (`validateMethodBlock`) : type inconnu, type de problème qui porte
   déjà le trait `risk` ou `decision`, type en double, champ inconnu ou de mauvais genre → problème écrit, avec son chemin.
   Bloc absent : la vue fonctionne sans section « Problèmes » et le dit. — `tests/unit/raid-config.test.ts`.
2. Une méthode publiée avec un bloc invalide est refusée comme pour `modules.risks` ; un poste qui ne connaît pas le module
   garde la méthode lisible (bloc ignoré). — `tests/integration/raid-methode.test.ts`.
3. Vue RAID calculée par une fonction pure : quatre sections ; un élément apparaît une seule fois (ordre : risque, problème,
   décision, action) ; « ouverts » par défaut, « tous les états » sur demande ; nombres par section ; tri écrit et essayé.
   Valeurs **écrites à la main** sur un projet d'essai d'au moins douze éléments. — `tests/unit/raid-vue.test.ts`.
4. La section « Risques » reprend les niveaux rendus par `risks.register` (aucune seconde règle) ; sans droit de lire les
   risques, la section le dit et **aucun refus n'est inscrit au Journal** (lecture par `callIfAllowed`). Sans droit
   `risks.register` : ni criticité brute ni résiduelle, ni revue ; seule la phrase s'affiche. —
   `tests/unit-web/raid-onglet.test.tsx`, `tests/integration/raid-droits.test.ts` (Observateur et Contributeur sans le
   groupe `risks` : Journal relu, aucun refus).
5. Studio : « Ajouter un registre des problèmes (exemple à valider) » ajoute au brouillon le type, son workflow et le bloc ;
   rien n'est remplacé si une clé existe déjà (refus écrit) ; rien n'est enregistré avant « Enregistrer ». —
   `tests/unit/raid-exemple.test.ts`, `tests/unit-web/raid-studio.test.tsx`.
6. Parcours sur le produit construit : régler le bloc dans le Studio, créer un problème, le voir dans l'onglet RAID. —
   `tests/e2e/raid.spec.ts`.

**Étape 2 — revue des risques**

7. Criticité et niveau résiduels calculés par la règle du registre (`cellScore`, `levelOf`) : avec formule de criticité,
   sans formule (produit des rangs), valeur résiduelle absente (« non coté »), échelle résiduelle différente de l'échelle
   brute → problème de configuration. Valeurs écrites à la main. — `tests/unit/raid-revue.test.ts`.
8. Revues : « à planifier » (pas de date), « à faire » (dans `SOON_DAYS` jours de travail), « en retard » ; compte par
   `reminderWork` (aucune seconde règle) ; même calendrier que les rappels (`src/core/reminders/compute.ts` l. 138-140 :
   celui de la personne en charge si le compte le lit, sinon celui de l'équipe, avec la mention), dans l'onglet comme dans
   le centre « Rappels » ; mention quand aucun ne se lit. —
   `tests/unit/raid-revue.test.ts`.
9. « Marquer revu » : un seul `items.update` (dernière revue = aujourd'hui, prochaine = date choisie) ; l'historique
   l'inscrit ; sans droit de modifier l'élément, le bouton n'existe pas et rien n'est appelé « pour voir ». —
   `tests/integration/raid-revue.test.ts`, `tests/unit-web/raid-revue.test.tsx`, `tests/e2e/raid-revue.spec.ts`.

**Étape 3 — décisions**

10. « Pourquoi » montré ; décision ouverte ou close sans « pourquoi » signalée (seulement si le bloc désigne le champ). —
    `tests/unit/raid-decisions.test.ts`.
11. Réunion liée lue par `links.list` (genre `decided_in`) ; lier une décision à une réunion du projet par `links.create`
    (genre `decided_in`) et délier par `links.delete` ; refus d'une réunion d'un autre projet (règle existante des liens) ;
    Journal : l'événement de lien existant. `links.list` lu par `callIfAllowed` ; boutons lier et délier seulement si
    `links.create` / `links.delete` sont permis (`src/core/access/catalog.ts` l. 267-268). L'écran ne propose que des
    éléments de trait `meeting` : le serveur ne le contrôle pas (`links.ts` l. 122-160), limite écrite. —
    `tests/integration/raid-decisions.test.ts`, `tests/e2e/raid-decisions.spec.ts`.

**Étape 4 — point d'extension « échéances des modules » (après l'intégration de BAO-21)**

12. Groupe « Échéances des modules » dans le centre « Rappels », placé après les groupes existants, alimenté par une liste
    fermée d'aides pures de modules dans `compute.ts` (la première : revues de risques de `src/core/raid/review.ts`) ; un
    élément déjà dans un groupe précédent n'y revient pas ; projet en copie et élément copié exclus comme pour les autres
    groupes ; les nombres de la notification de bureau suivent (une seule fonction). Sans aide de module ou sans bloc,
    résultat identique à aujourd'hui (essai d'égalité). — `tests/unit/raid-rappels.test.ts`,
    `tests/unit-web/raid-rappels.test.tsx`.

**Pour toutes les étapes** : essais rouges d'abord ; trois mutations tuées au moins par étape ; `npm run typecheck`,
`npm run lint:boundaries` ; e2e par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après
`node scripts/build.mjs` ; `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-11` : « aucun chevauchement
trouvé » au début et à la fin ; section du guide tenue à jour.

## Fichiers attribués (seuls modifiables)

- `src/core/raid/**` (nouveau : `src/core/raid/config.ts` bloc et validation, `overview.ts` vue, `review.ts` revues et résiduel,
  `decisions.ts`, `recommended.ts` exemple « Problème »)
- `src/backend/modules/raid/**` (nouveau : module sans table ni méthode d'API ; `validateMethodBlock` seulement)
- `src/renderer/features/raid/**` (nouveau : onglet « RAID », emplacement du Studio `studioInserts`, styles)
- `tests/unit/raid-*.test.ts`
- `tests/unit-web/raid-*.test.ts`, `tests/unit-web/raid-*.test.tsx`
- `tests/integration/raid-*.test.ts`
- `tests/e2e/raid*.spec.ts`
- `tests/fixtures/raid/**`
- `docs/chantiers/BAO-11-RAID.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/backend/modules/registry.ts` : une ligne d'import après `import { peopleModule } from './people';` (l. 37) et
  `raidModule,` après `peopleModule,` (l. 74), avant `techLogModule`. D'autres chantiers de la vague ajoutent au même
  endroit : lignes ajoutées seules, l'orchestrateur range l'ordre à l'intégration. Rien d'autre.
- `src/renderer/features/registry.ts` : une ligne d'import après celle de `peopleFeature` (l. 26) et `raidFeature,` après
  `peopleFeature,` (l. 54). Même remarque. Rien d'autre.
- `docs/guide/06-risques-budget.md` : une section nouvelle « ## RAID : risques, actions, problèmes, décisions » **juste
  avant `## Budget` (l. 35)**, après la section « Risques ». Aucune phrase existante modifiée (BAO-8 et BAO-5 écrivent plus
  bas dans ce chapitre).

## Passages bornés

- `src/core/risks/register.ts` (chantier E, clos ; la coordination accorde le passage) : ajouter le mot `export` devant
  `function scale` (l. 38), `function optionOf` (l. 42) et `function cellScore` (l. 54). Rien d'autre : aucun corps changé.
  Ces trois aides servent la criticité résiduelle (règle CH-12 : pas de seconde formule). Rejoue `tests/unit/risks.test.ts`
  et `tests/integration/risks.test.ts`.
- **Étape 4, accordée par la coordination, après l'intégration de BAO-21** (titulaire unique des rappels pendant la
  vague) — `src/core/reminders/compute.ts` (A4-CORBEILLE-RAPPELS, clos) : `'modules'` ajouté **à la fin** de
  `REMINDER_GROUP_ORDER` (l. 82) ; `modules: []` dans l'initialisation de `lines` (l. 144) ; une liste fermée et exportée
  d'aides pures « échéances des modules » (forme proposée : `(definition, items, today, calOf) => ReminderLine[]`, la
  session peut l'ajuster et l'écrit au journal), contenant la seule aide de `src/core/raid/review.ts` ; dans la boucle des
  projets, l'appel de chaque aide (pas de copie de projet, `copy` respecté comme pour les autres groupes). Rien d'autre.
  BAO-10 (étape 5) y ajoutera ensuite sa propre aide, une ligne, sans autre passage.
  `src/renderer/features/reminders/reminders-model.ts` (A4, clos) : une entrée `modules: 'Échéances des modules'` dans
  `GROUP_LABELS` (l. 20). `src/renderer/features/reminders/ReminderCenter.tsx` (A4, clos ; relu **après** l'intégration
  de BAO-21, numéros de ligne à reprendre) : `modules: 0` dans l'objet `counts` vide (l. 199 à `4963815d`). Rien d'autre.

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

## Précisions du moment A pour BAO-11

**Ce qui existe déjà (vérifié dans le code de la tête `4963815d`, à réutiliser, jamais à réécrire — règle CH-12).**

- Un risque est un élément d'un type de trait `risk` ; le module `risks` ne stocke rien
  (`src/backend/modules/risks/index.ts`, l. 1-5). Registre et matrice : `computeRiskRegister`
  (`src/core/risks/register.ts` l. 92), niveaux `levelOf` (l. 31), criticité d'une case `cellScore` (l. 54, privée),
  échelles `scale` et `optionOf` (l. 38 et 42, privées). Configuration : `resolveRisksConfig`
  (`src/core/risks/config.ts` l. 122). L'écran lit `risks.register` (`src/renderer/features/risks/RisksTab.tsx`).
- Traits du noyau : `action`, `decision`, `meeting`, `risk`… (`src/core/contracts/method.ts` l. 282-292). **Aucun trait
  « problème ».** Types « Problème » existants : seulement dans la bibliothèque (`src/core/methods/library/etapes-1.0.0.ts`
  l. 106, `etapes-2.0.0.ts` l. 110). Aucune méthode fournie n'a de bloc `modules` (`src/core/methods/builtin/simple.ts`
  l. 12-16 : versions 1.4.0 et 1.5.0 retirées, en attente d'une décision humaine).
- Une décision née d'une réunion reçoit déjà le lien `decided_in` vers la réunion
  (`src/backend/modules/meetings/service.ts` l. 1098-1100) ; `links.create` accepte tout genre conforme à
  `LINK_KIND_PATTERN` (`src/backend/modules/core/links.ts` l. 59, 122-160) ; le Journal lit déjà « décision prise en
  réunion » (`src/backend/modules/backup/audit.ts` l. 83). Les réunions sont des éléments de trait `meeting`, présents dans
  `ctx.items`.
- Rappels : calcul pur `computeReminders` (`src/core/reminders/compute.ts` l. 141), compte en jours de travail
  `reminderWork` (l. 55), horizon `SOON_DAYS` (l. 18). Calendrier de l'équipe à l'écran : `loadTeamCalendar`
  (`src/renderer/features/projects/views/use-plan-days.ts` l. 64), importable (le module `projects` est permis).
- Studio : emplacements des modules `studioInserts` (`src/renderer/features/types.ts` l. 66-85 ; exemple :
  `src/renderer/features/packs/index.tsx`) ; aides pures `setModuleBlock` et `fieldsOfType`
  (`src/core/studio/module-blocks.ts` l. 39 et 90), `uniqueKey` (`src/core/studio/editing.ts` l. 32). **Ne touche pas**
  `module-blocks.ts` ni `ModulesEditor.tsx` (zone COORD, active) : ton réglage vit dans ton emplacement du Studio.
- Validation des blocs : le noyau appelle `validateMethodBlock` du module dont l'`id` est la clé du bloc
  (`src/backend/workspace/manager.ts` l. 125). Un bloc de module inconnu est accepté (`modules: z.record(...)`,
  `src/core/contracts/method.ts` l. 530).
- Lectures facultatives d'un écran : `callIfAllowed` et `permissionFor` (`src/renderer/components/permissions.ts` l. 80 et
  suivantes) ; jamais un appel « pour voir » qui inscrirait un refus au Journal (défaut trouvé à D-257).
- Branche non intégrée cherchée : `origin/claude/chantier-e-risques-budget` ne contient ni revue ni résiduel.

**Pourquoi un bloc `modules.raid` et pas un trait « problème ».** Les traits sont une liste fermée (`z.enum(TRAITS)`) :
une méthode qui porte un trait inconnu est **refusée** par un poste d'une version plus ancienne (équipes à versions
mêlées). Un bloc de module inconnu est ignoré sans erreur. De même, **ne rajoute rien** à `modules.risks` (schéma strict,
`RisksConfigSchema`, l. 34) : un ancien poste rejetterait le bloc et perdrait son registre des risques. Forme proposée
(la session peut l'ajuster et l'écrit au journal) :
`{ problems?: { typeKey }[], riskReviews?: { typeKey, nextReviewField, lastReviewField?, residualProbabilityField?,
residualImpactField?, reviewEveryDays? }[], decisions?: { typeKey, reasonField }[] }`. Règles : le type d'un problème
n'a ni le trait `risk` ni `decision` ; un type de `riskReviews` est configuré dans `modules.risks` ; les champs résiduels
sont des listes avec **les mêmes options** que la probabilité et l'impact ; `reviewEveryDays` ne sert qu'à proposer la
prochaine date (modifiable), jamais imposé. **Aucune valeur métier codée** : ni périodicité, ni seuil, ni libellé d'une
méthode particulière.

**Vue RAID.** Calcul pur dans `src/core/raid/overview.ts`, sur `ctx.items` et la définition de la méthode ; un élément
n'apparaît qu'une fois. Colonnes tirées des rôles du type (`assignee`, `due` ou `date`, `priority`) par
`roleValue`/`roleDate` (`src/core/domain/method-model.ts` l. 26 et 35) ; état par `stateCategory` (l. 21). L'onglet est
dans le groupe `pilotage`, disponible si la méthode a un type de trait `risk`, `action` ou `decision`, ou un bloc
`modules.raid`. Un clic sur une référence ouvre la fiche (`ctx.openItem`).

**Exemple « Problème »** (`src/core/raid/recommended.ts`) : générique, comme `src/core/risks/recommended.ts` (description,
personne en charge, échéance, résolution ; workflow ouvert → en cours → résolu, et annulé). Sans trait. Il s'applique
**seulement sur demande**, dans le brouillon du Studio. Il n'entre dans aucune méthode fournie (question 1).

**Écritures.** Aucune méthode d'API nouvelle. « Marquer revu » = `items.update` (avec `rev`) ; lier ou délier une réunion =
`links.create` / `links.delete` (genre `decided_in`). Les boutons ne s'affichent que si `permissionFor` le permet.

**Inventaires (aucun ajout attendu, à vérifier au début et à la fin).**

- `src/backend/modules/sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts`,
  `tests/integration/f3b-garde-inventaire.test.ts` : aucune méthode d'écriture nouvelle → rien à ajouter.
- `tests/unit/migrations-frozen.test.ts` : aucune migration → rien.
- `src/core/access/catalog.ts` : aucune méthode nouvelle → rien. Si la session croit en avoir besoin, elle s'arrête et
  écrit une demande (bloc commenté « BAO-11 », aucun groupe nouveau).
- `src/backend/modules/backup/anonymize.ts` : aucune table → rien (fichier tenu par SAV-ANON-COURRIELS pendant la vague).
- `tests/integration/connectors-portees.test.ts`, `tests/unit/presets-sans-assistant.test.ts` : non concernés.

**Pièges.**

- Étape 4 : plusieurs essais écrivent l'objet `counts` ou l'ordre des groupes du centre « Rappels » en entier et
  deviendront **rouges** avec le groupe nouveau. Liste exacte tirée au début de l'étape 4 par
  `git grep -nE "decisions: 0|REMINDER_GROUP_ORDER|'decisions'\]" tests` et par les dix `tests/integration/*.test.ts` qui
  appellent `computeReminders` (à `4963815d`, « decisions: 0 » : `tests/unit/tl1b-notification.test.ts`,
  `tests/unit/a4-rappels-notification.test.ts`, `tests/unit/reminder.test.ts`, `tests/unit-web/a4-rappels-declencheur.test.ts`,
  `tests/unit-web/cal-e-integration.test.ts`, `tests/unit-web/tl1b-centre.test.ts`,
  `tests/unit-web/t7-rappels-cases-centre.test.ts`). Ne les modifie pas : jointe à la demande, l'orchestrateur les adapte.
- Le résiduel ne se calcule pas en recopiant le registre sur une copie des risques : un champ de criticité **stocké** y
  garderait la valeur brute. Passe par `cellScore` sur les options résiduelles.
- Champ de criticité stocké sans formule : `cellScore` rend `null` (`src/core/risks/register.ts` l. 55-57) ; le résiduel
  s'affiche « non coté (criticité saisie, sans formule) ». Cas écrit dans `tests/unit/raid-revue.test.ts`. Aucune formule
  de repli.
- La date du jour de « Marquer revu » vient de l'écran (même source que les autres écrans), jamais d'une horloge lue dans
  `src/core/**`.
- Une méthode de la bibliothèque (Étapes) a déjà un type « probleme » : sans bloc `modules.raid`, il n'est pas reconnu.
  Le réglage dans le Studio (copie de la méthode) suffit ; ne modifie aucune méthode de la bibliothèque.

**Chevauchements connus dans la vague D-259.** Rappels (tranché par la coordination à la relecture du moment A) : BAO-11
est le **titulaire unique** de `compute.ts`, `reminders-model.ts` et `ReminderCenter.tsx` pour la vague ; son étape 4 crée
le point d'extension « échéances des modules » **après l'intégration de BAO-21** (qui change `ReminderCenter.tsx` :
compteur et section « Pour vous ») ; BAO-10 (étape 5, préavis) l'emploie ensuite, sans passage propre. BAO-8 (budget et
export des risques) et BAO-16 (exports) : ne touche pas à l'export. Aucun chantier ne modifie `module-blocks.ts` ni
`ModulesEditor.tsx` : les blocs se règlent par `studioInserts`.
BAO-15 et les autres modules nouveaux ajoutent aussi une ligne aux deux registres. BAO-12 (parties prenantes) et BAO-22
(analyse) peuvent aussi ajouter un emplacement au Studio : clés d'emplacement distinctes (`raid-…`).

## Demandes au coordinateur

1. **Inclusion des essais d'écran `.tsx` (pour information).** La fiche nomme `tests/unit-web/raid-onglet.test.tsx`,
   `raid-studio.test.tsx`, `raid-revue.test.tsx` ; la configuration des essais (`tests/helpers/config-essais.mts`,
   `INCLUDE`) ne prend que `tests/unit-web/**/*.test.ts`. Les essais ont donc été écrits en `.test.ts` (rendu par
   `createElement`), noms couverts par « Fichiers attribués ». Aucune demande de changement de la configuration.
2. **Étape 4** : relance reçue (D-262, moment A du 2026-11-20) ; faite (voir le journal, « Étape 4 »).
3. **Étape 4 — essais d'autres chantiers qui figent les groupes ou l'objet `counts` (non modifiés, à adapter par
   l'orchestrateur ; ajout attendu : `modules: 0` dans les objets `counts`, `'modules'` à la fin des listes d'ordre).**
   Liste tirée au début par `git grep -nE "decisions: 0|REMINDER_GROUP_ORDER|'decisions'\]" tests` et par les essais qui
   appellent `computeReminders`, puis rejouée (29 fichiers, un seul vitest) :
   - **rouges à l'exécution** (2) : `tests/unit/a4-rappels-calcul.test.ts:153` (ordre des groupes écrit en entier) ;
     `tests/unit/tl1b-noyau-sans-effet.test.ts:40` (valeur de référence `counts`, l. 61).
   - **rouges au typecheck** (`tsc -p tsconfig.web.json`, 5 erreurs TS2741 « Property 'modules' is missing ») :
     `tests/unit-web/bao21-pour-vous-panneau.test.ts:18`, `tests/unit-web/cal-e-integration.test.ts:14` (et l'ordre l. 13),
     `tests/unit-web/t7-rappels-cases-centre.test.ts:14`, `tests/unit-web/tl1b-centre.test.ts:22` et `:25`. Ces quatre
     fichiers passent à l'exécution. Conséquence : `npm run typecheck` est rouge tant qu'ils ne sont pas adaptés
     (`tsconfig.node.json` : 0 erreur ; les seules erreurs sont ces cinq-là).
   - **verts, non concernés** : `ReminderCounts` (contrat `shell.ts`, cinq nombres) dans `tests/unit/tl1b-notification.test.ts`,
     `a4-rappels-notification.test.ts`, `reminder.test.ts`, `tests/unit-web/a4-rappels-declencheur.test.ts` ;
     `tests/e2e/tl1b-rappels-cartes.spec.ts:111,129` (liste des cinq groupes comptés avant et après : aucune ligne de module
     dans ce parcours, le nombre ne bouge pas) ; les dix `tests/integration/*-sans-effet.test.ts`.
4. **Étape 4 — notification de bureau : le groupe « Échéances des modules » n'y entre pas (hors des fichiers attribués).**
   Les nombres envoyés sont le contrat fermé `ReminderCounts` (`src/core/contracts/api/shell.ts:27`, schéma strict l. 88,
   cinq nombres) ; `boundedCounts` (`src/renderer/shell/launch-reminder.ts:17`) recopie ces cinq-là seulement et le test
   « rien à signaler » (l. 58) les additionne ; la phrase est composée par `reminderText`
   (`src/main/desktop-reminders.ts:27`). `counts.modules` est donc **ignoré sans erreur** : un poste où seules des revues
   sont dues n'affiche aucune notification. Le critère « les nombres de la notification de bureau suivent » n'est donc
   rempli que pour le centre (badge et groupes : `total` compte `modules`). Demande : un sixième nombre facultatif
   `modules` au contrat (`.optional()`, pour qu'un processus principal plus ancien reste compatible), sa recopie dans
   `boundedCounts` et la somme l. 58, et une part « N échéance(s) de module » dans `reminderText` — fichiers de
   P3a/A4/shell, à confier à leur titulaire.
   **Faite à la relance 1 de l'étape 4** par passages bornés accordés par la coordination (D-262) : voir le journal.

## Questions au propriétaire

1. **« Registre des problèmes d'office » : dans les méthodes fournies ?** Les méthodes fournies n'ont aucun bloc de module
   tant que la méthode d'exemple n'est pas validée (BAO-1 attend votre validation). Options : (a) attendre BAO-1 et ajouter
   alors le type « Problème » et le bloc RAID aux méthodes fournies, dans une version nouvelle ; (b) le laisser seulement
   comme exemple à ajouter dans le Studio. — **Proposition prudente appliquée en attendant** : (b) ; aucune méthode
   fournie n'est changée par ce chantier.

2. **Étape 4 — une revue « à planifier » (sans date) n'est pas rappelée** dans le centre « Rappels » : elle n'a pas
   d'échéance ; elle reste visible dans l'onglet RAID. Option contraire : la rappeler chaque jour comme « à planifier ».
   **Proposition appliquée** : ne pas la rappeler (`src/core/raid/review.ts`, `riskReviewDeadlines`). À confirmer.
3. **Étape 4 — un risque déjà rappelé ailleurs** (par exemple dans « Échéances proches » pour son échéance de traitement)
   n'apparaît pas une seconde fois pour sa revue (règle de la fiche : « un élément n'apparaît qu'une fois »). La ligne
   montrée est alors celle de l'autre groupe, avec son autre date. À confirmer si la revue doit primer.

4. **Relance 1 de l'étape 4 — mots de la notification de bureau pour ce groupe.** Proposition appliquée : « 1 échéance de
   module » / « N échéances de modules », à la fin de la phrase. Autre option : nommer la nature (« 2 revues de risques »),
   ce qui demanderait un nombre par module. À confirmer.

(Ancienne question 2, rappel des revues : retirée. Le rappel est dans la ligne du relevé cochée par le propriétaire ; sa
place est un point de coordination, tranché : étape 4, point d'extension « échéances des modules ».)

## Journal

2026-11-19 — fiche écrite au moment A (D-259).
2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
2026-11-19 — **Étape 1 livrée sur la branche** (bloc `modules.raid`, vue RAID, exemple « Problème »). Détail au bilan de session
ci-dessous (fichiers, preuves, limites).
2026-11-19 — **Étape 2 livrée sur la branche** (revue des risques, résiduel, « Marquer revu », réglage dans le Studio).
Passage borné appliqué : `export` devant `scale`, `optionOf` et `cellScore` de `src/core/risks/register.ts` (aucun corps
changé) ; `tests/unit/risks.test.ts` et `tests/integration/risks.test.ts` rejoués : 25 réussis.
2026-11-19 — **Étape 3 livrée sur la branche** (décisions : « pourquoi », réunion liée, lier et délier).

### Bilan de session (étapes 1 à 3) — à vérifier par l'orchestrateur sur le produit assemblé

**UC couverts** (sur la branche) : UC-17 (revue des risques : date, résiduel, « Marquer revu ») ; UC-15 (vue consolidée
RAID tirée des données réelles ; le rappel dans le centre « Rappels » est l'étape 4, non livrée) ; UC-35 en lien (décision
liée à la réunion par `decided_in`) ; UC-16 en lecture (actions montrées, jamais changées).

**Étapes livrées** : 1 (bloc `modules.raid`, vue RAID, exemple « Problème »), 2 (revue des risques), 3 (décisions). Chaque
étape a été vérifiée puis poussée seule (trois commits). **Étape 4 non commencée** (attend BAO-21).

**Fichiers créés (attribués)** : `src/core/raid/{config,overview,review,decisions,recommended,edit,index}.ts` ;
`src/backend/modules/raid/index.ts` ; `src/renderer/features/raid/{index.tsx,RaidTab.tsx,RaidReviews.tsx,RaidDecisions.tsx,
RaidStudio.tsx,raid-data.ts,raid.css}` ; `tests/fixtures/raid/projet.ts` ; `tests/unit/raid-{config,vue,exemple,revue,
decisions}.test.ts` ; `tests/unit-web/raid-{onglet,studio,revue}.test.ts` ; `tests/integration/raid-{methode,droits,revue,
decisions}.test.ts` ; `tests/e2e/raid.spec.ts`, `raid-revue.spec.ts`, `raid-decisions.spec.ts`.

**Fichiers partagés — ajouts seuls (à fusionner par l'orchestrateur)** :
- `src/backend/modules/registry.ts` : `import { raidModule } from './raid';` après l'import de `peopleModule` ;
  `raidModule,` après `peopleModule,`.
- `src/renderer/features/registry.ts` : `import { raidFeature } from './raid';` après l'import de `peopleFeature` ;
  `raidFeature,` après `peopleFeature,`.
- `docs/guide/06-risques-budget.md` : section nouvelle « ## RAID : risques, actions, problèmes, décisions » juste avant
  `## Budget` ; aucune phrase existante modifiée. Aucune capture ajoutée (le dossier `docs/guide/images` n'est pas
  attribué ; captures produites par les e2e dans `test-results/screens/bao11-0*.png`).

**Passage borné** : `src/core/risks/register.ts` — mot `export` ajouté devant `scale`, `optionOf`, `cellScore` ; aucun
corps changé (diff : trois lignes).

**Formes retenues (ajustements écrits, comme la fiche le permet)** :
- Bloc : `{ problems?: { typeKey }[], riskReviews?: { typeKey, nextReviewField, lastReviewField?,
  residualProbabilityField?, residualImpactField?, reviewEveryDays? }[], decisions?: { typeKey, reasonField }[] }`, objets
  **stricts** (propriété inconnue refusée, comme `modules.risks`) : le bloc n'est contrôlé qu'à la publication, à la
  validation et à l'import, jamais à l'ouverture, donc un poste ancien n'est pas gêné. Règles ajoutées : résiduels réglés
  ensemble, distincts des champs bruts ; dernière et prochaine revue distinctes.
- Vue : section d'un élément dans l'ordre risque, problème, décision, action ; tri « par date » (sans date à la fin, puis
  référence) ou « par référence » (ordre naturel : A-3 avant A-10).
- Revues : risques **ouverts** seulement ; « à faire » = date ≥ aujourd'hui et jours de travail après aujourd'hui ≤
  `SOON_DAYS` (même règle que « Échéances proches » des rappels) ; calendrier : `calendarFor(personne, calendriers du
  projet)` sous le compte décidé par `decisionFor('workcal.get')` — la personne si elle a des jours notés, sinon
  l'équipe, l'origine écrite sur la ligne ; aucun lu → jours du calendrier et mention.
- « Marquer revu » : prochaine date ≥ aujourd'hui exigée (choix de l'écran, à confirmer) ; proposition = aujourd'hui +
  `reviewEveryDays` jours **du calendrier**.
- Décisions : une décision sans « pourquoi » est signalée **quel que soit son état** (y compris abandonnée) ; un
  « pourquoi » fait seulement d'espaces compte comme vide.
- Droits : sans `risks.register`, la section « Risques » montre encore les éléments (lus par `items.list`, droit
  distinct) mais ni criticité, ni niveau, ni résiduel, ni revue, avec la phrase. « Selon l'élément » vaut « non » pour
  `items.update`, `links.create`, `links.delete` (aucun bouton). Bouton « Nouvel élément : Problème » ajouté dans la
  section « Problèmes » (projet modifiable seulement, comme l'onglet « Risques »).

**Vérifications exécutées (résultats)** :
- `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-11` : « aucun chevauchement trouvé » au début et à
  la fin.
- Essais rouges d'abord : étapes 2 et 3, essais écrits avant le code (module introuvable) ; étape 1 : code écrit avant les
  essais, rouge montré en retirant `src/core/raid` (3 fichiers en échec) — écart à la règle, écrit ici.
- `npx vitest run tests/unit/raid-*.test.ts tests/unit-web/raid-*.test.ts tests/integration/raid-*.test.ts` : 12 fichiers,
  66 essais réussis, 0 échec, 0 ignoré.
- `tests/unit/risks.test.ts` + `tests/integration/risks.test.ts` (passage borné) : 25 réussis.
- Suite élargie (essais qui citent les registres, le guide ou le module Risques, + inventaires
  `migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `connectors-portees`,
  `presets-sans-assistant`) : 220 fichiers, 3 153 essais réussis, 0 échec, 10 ignorés (marqués ignorés dans des essais existants, hors BAO-11).
- Mutations tuées : étape 1 — 6 (filtre « ouverts », tri sans date, contrôle du trait `decision`, refus de clé existante,
  ordre des sections, lecture du registre sans `callIfAllowed`) ; étape 2 — 7 (résiduel tiré de la criticité stockée,
  horizon `<`, dernière revue non écrite, droit « selon l'élément » pris pour « oui », « sans formule » non détecté,
  échelle résiduelle non contrôlée, revues montrées sans droit au registre) ; étape 3 — 5 (signal sans champ désigné,
  sens du lien, réunions non filtrées par trait, liens lus sans `callIfAllowed`, « pourquoi » d'espaces).
- `npm run typecheck` : sans erreur ; `npm run lint:boundaries` : conformes.
- e2e : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/raid.spec.ts
  tests/e2e/raid-revue.spec.ts tests/e2e/raid-decisions.spec.ts` : 3 réussis, 0 échec, 0 ignoré (rejoués ensemble après la dernière construction).
- Inventaires vérifiés : aucune méthode d'API, aucune table, aucune migration, rien au catalogue des droits, rien à
  `recovery-fields.ts` ni `anonymize.ts`.

**Limites** :
- Le serveur accepte un lien `decided_in` vers tout élément du même projet (`links.ts`) : seul l'écran restreint aux
  éléments de trait `meeting`.
- Étape 4 non livrée : les revues ne sont pas encore dans le centre « Rappels » ni dans la notification de bureau.
- Pas d'export ni d'impression de la vue RAID (hors mission, BAO-16, BAO-8).
- Une méthode de la bibliothèque (« Étapes ») a déjà un type « probleme » : il n'est reconnu qu'une fois coché dans le
  Studio (copie de la méthode) ; aucune méthode de la bibliothèque n'est modifiée.
- La date du jour de « Marquer revu » est celle du poste (même source que les rappels).

**Décisions ouvertes** : question 1 au propriétaire (registre des problèmes dans les méthodes fournies) — proposition
prudente (b) appliquée ; « Marquer revu » refuse une prochaine date passée (choix d'écran à confirmer) ; signal du
« pourquoi » manquant aussi pour une décision abandonnée (à confirmer).


### Relance 1 (2026-11-19) — corrections de la relecture adverse indépendante

Étape 4 toujours non commencée (après BAO-21). Chaque point : essai rouge d'abord (sortie gardée), puis vert. Rien dans D1, D2,
le registre, STATUS, DECISIONS, § 8 de `docs/CONTRACTS.md`, ni `.github/`.

**Point 1 — bouton « Nouvel élément : Problème » sans droit** : fait. `src/renderer/features/raid/raid-data.ts:69` (`canWrite`
accepte `items.create`, lu par `permissionFor`, « oui » seulement) ; `RaidTab.tsx:122` (lecture du droit) et `:186` (bouton
affiché seulement si la réponse est « oui » ; pas encore lue = pas de bouton, rien n'est appelé). Essais :
`tests/unit-web/raid-onglet.test.ts` (« oui » / « non » / pas lu ; `permissionFor` « oui », « selon l'élément », « non »).
Rouge : 1 échec (« Nouvel élément » encore affiché avec le droit à « non »), puis vert.

**Mineurs**
- « Décisions sans Pourquoi » : fait, compté sur les lignes affichées : `src/core/raid/decisions.ts:82` (`countMissingAmong`),
  `RaidTab.tsx:200` ; la phrase dit « décision(s) affichée(s) » et la portée. `computeDecisions().missing` reste le total de
  toutes les décisions lues (documenté `decisions.ts:46`). Essais : `tests/unit/raid-decisions.test.ts`,
  `tests/unit-web/raid-onglet.test.ts`. L'essai e2e `tests/e2e/raid-decisions.spec.ts:49` attendait l'ancienne phrase : mis à jour.
- « La dernière revue sera datée d'aujourd'hui » seulement si `lastReviewField` est réglé : fait, `RaidReviews.tsx:53` (formulaire
  exporté, `ReviewForm`, pour l'essai). Cohérent avec `markReviewedFields` (`review.ts:162`, n'écrit la dernière revue que si réglée).
  Essai : `tests/unit-web/raid-revue.test.ts`.
- `checkField` refuse un champ date calculé (formule) comme prochaine ou dernière revue : fait, `src/core/raid/config.ts:74` et `:85`
  (paramètre `stored`, appliqué aux deux champs de revue). Les champs résiduels (listes) ne sont pas concernés : la revue ne les écrit pas.
  Essai : `tests/unit/raid-config.test.ts`.
- Libellé « pourquoi » porté par ligne : fait, `decisions.ts:33` (`DecisionRow.reasonLabel`), repris par `RaidDecisions.tsx:103` ; l'en-tête de
  colonne réunit les libellés distincts (« Pourquoi / Motif »), `decisions.ts:78`. Essai : `tests/unit/raid-decisions.test.ts` (deux types).
- `overview.ts` exclut les copies : fait, `src/core/raid/overview.ts:141`. Constat : `computeDecisions` ne les excluait pas non plus (seul
  `meetingChoices` le faisait) ; corrigé aussi, `decisions.ts:60`. Raison : une copie partielle n'est jamais une ligne réelle (même règle
  que `reminders/compute.ts:150`). Essais : `tests/unit/raid-vue.test.ts`, `tests/unit/raid-decisions.test.ts`.
- `RaidStudio.tsx` valide le brouillon avant `apply` : fait, `RaidStudio.tsx:16` et `:81` (`checkedApply`) avec `checkedDraft`
  (`src/core/raid/edit.ts:62`) ; invalide : refus écrit (« Le brouillon deviendrait invalide : … »), rien n'est transmis.
  **Écart à la consigne, à confirmer** : j'emploie `validateMethodDraft` (juge des brouillons, déjà celui de `withProblemExample` et des
  packs, SM-13) et non `validateMethodDefinition` (juge « tel que déclaré », qui refuserait un brouillon déclaré au format 1 portant un
  membre plus récent). Limite : le clic dans le Studio n'est pas essayé en rendu (pas de DOM dans la configuration des essais) ; la
  fonction pure l'est (`tests/unit/raid-exemple.test.ts`) ; un brouillon déjà invalide pour une autre raison bloque aussi ces réglages
  (comme l'exemple « Problème » déjà), la raison est écrite.
- Faux `useQuery` indépendant de l'ordre des appels : fait dans les deux essais qui en avaient un, `tests/unit-web/raid-onglet.test.ts:22`
  et `tests/unit-web/raid-revue.test.ts:14` (lecture reconnue par ce qu'elle demande). La rupture de `raid-revue.test.ts` quand j'ai
  ajouté une lecture a montré le défaut (2 échecs avant correction).
- `today` recalculé : fait, `RaidTab.tsx:97` (`useRaidToday` : relu au prochain minuit local et au retour sur la fenêtre) et
  `raid-data.ts:34` (`msUntilMidnight`). Essai : `tests/unit-web/raid-onglet.test.ts` (minuit, début de journée, 31 décembre) ; le
  minuteur lui-même n'est pas essayé (pas de DOM) — limite.

**Questions ouvertes**
- « Marquer revu » refuse une prochaine date passée : gardé, `review.ts:161` ; essai existant `tests/unit/raid-revue.test.ts:149`. À
  confirmer par le propriétaire (reste ouvert).
- « Pourquoi » manquant limité aux décisions ouvertes et prises : fait, `decisions.ts:74` (catégorie `cancelled` non signalée) et dit au
  guide (`docs/guide/06-risques-budget.md`, section « Décisions »). Cela remplace le choix du bilan d'étape 3 (signal aussi pour une
  abandonnée) ; à confirmer par le propriétaire.

**Commandes exécutées (décomptes recopiés de la sortie)**
- Début : `npm run typecheck` → échec à vide (`Cannot find type definition file for 'node'`, pas de `node_modules` dans le conteneur) ;
  `npm ci --ignore-scripts` (sortie 0) puis `npm run typecheck` → sortie 0. `node scripts/controle/check-overlaps.mjs --statique
  --chantier BAO-11` → « aucun chevauchement trouvé ».
- Rouges gardés : `raid-onglet.test.ts` 1 échec sur 7 (bouton) puis 1 échec sur 8 (`msUntilMidnight is not a function`) ; lot des mineurs
  8 échecs sur 5 fichiers (`raid-config` 1, `raid-decisions` 4 sur 8, `raid-revue` 1 sur 5, `raid-exemple` 1 sur 5, `raid-vue` 1 sur 7).
- Mutations tuées (chacune : 1 échec, fichier restauré) : copie non exclue de la vue ; décision abandonnée signalée ; bouton montré
  sur `writable` seul ; mention de la dernière revue toujours affichée ; champ calculé accepté.
- Fin : `npx vitest run tests/unit/raid-*.test.ts tests/unit-web/raid-*.test.ts tests/integration/raid-*.test.ts` → 12 fichiers, 77 essais
  réussis, 0 échec ; `tests/unit/risks.test.ts` + `tests/integration/risks.test.ts` → 2 fichiers, 25 réussis ; `npm run typecheck` → sortie 0 ;
  `npm run lint:boundaries` → « conformes » ; `check-overlaps.mjs --statique --chantier BAO-11` → « aucun chevauchement trouvé » ;
  `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/raid.spec.ts
  tests/e2e/raid-revue.spec.ts tests/e2e/raid-decisions.spec.ts` → 1er passage 2 réussis, 1 échec (ancienne phrase attendue, corrigée),
  2e passage 3 réussis, 0 échec.
- Non lancée : la suite élargie du bilan d'étape 3 (220 fichiers) ; non rejouée dans cette relance. Échecs du lecteur OneNote (`build/one`) :
  non touchés, non observés dans les essais lancés.

### Étape 4 (2026-11-20, vague D-262) — point d'extension « échéances des modules » du centre « Rappels »

Départ : `claude/scr-integration` à `a8d14f0` (BAO-21 étapes 1 et 2 intégrées, CH-139). Seule l'étape 4 a été faite.

**UC servis** : UC-15 (rappels tirés des données réelles : revues de risques dans le centre « Rappels ») ; UC-17 (rappel
des revues). Résultat attendu 12 rempli **sauf la notification de bureau** (demande 4).

**Forme retenue (ajustée, comme la fiche le permet)** : l'aide rend des échéances, pas des lignes —
`ModuleDeadlineHelper = (definition, items, today, calOf) => ModuleDeadline[]` avec `ModuleDeadline = { item, date, title }`
(`src/core/reminders/compute.ts`). `computeReminders` construit la ligne lui-même (groupe, projet, écart, compte en jours de
travail par le même `workOf`, donc le même calendrier que les autres groupes, celui du projet tenu par un prêt compris) :
une seule règle. Il ne passe aux aides que les éléments ni supprimés ni copiés, n'appelle rien pour un projet en copie,
et écarte un élément déjà placé (dans un groupe précédent ou par une aide précédente). `MODULE_DEADLINES` est une liste
fermée, exportée, appel différé par une flèche : `src/core/raid/review.ts` importe `compute.ts`, l'aide n'est lue qu'au
calcul (aucun cycle évalué au chargement). BAO-10 y ajoutera une ligne.
Première aide : `riskReviewDeadlines` (`src/core/raid/review.ts`) = `computeRiskReviews` (calcul de l'onglet, aucune seconde
règle) filtré sur « en retard » et « à faire » ; titre « Revue du risque : <titre> » ; bloc `modules.raid` ou
`modules.risks` absent ou invalide → aucune ligne, jamais d'erreur.

**Fichiers modifiés**
- Passage borné `src/core/reminders/compute.ts` : `'modules'` à la fin de `REMINDER_GROUP_ORDER` ; `modules: []` dans
  `lines` ; import de `riskReviewDeadlines` ; types `ModuleDeadline`, `ModuleDeadlineHelper` et liste `MODULE_DEADLINES`
  (ajouts) ; dans la boucle des projets, bloc « 6. Échéances des modules » après les décisions. Aucune autre ligne
  existante changée (l'en-tête du fichier, qui énumère cinq groupes, n'a pas été retouché).
- Passage borné `src/renderer/features/reminders/reminders-model.ts` : `modules: 'Échéances des modules'` dans `GROUP_LABELS`.
- Passage borné `src/renderer/features/reminders/ReminderCenter.tsx` (relu après BAO-21, l. 207) : `modules: 0` dans
  `EMPTY_LOAD.reminders.counts`. Rien d'autre.
- Attribués : `src/core/raid/review.ts` (`riskReviewDeadlines`, `reviewReminderTitle`) ; nouveaux
  `tests/unit/raid-rappels.test.ts` (12 essais), `tests/unit-web/raid-rappels.test.ts` (4 essais ; `.test.ts`, voir
  demande 1), `tests/e2e/raid-rappels.spec.ts`.
- Partagé (ajout seul, dans ma section) : `docs/guide/06-risques-budget.md`, paragraphe « Dans le centre « Rappels » »
  dans « ## RAID… », avant « Décisions » ; aucune phrase existante modifiée.

**Commandes exécutées (décomptes recopiés de la sortie)**
- Début : `npm ci --ignore-scripts` (sortie 0) ; `check-overlaps.mjs --statique --chantier BAO-11` → « aucun chevauchement
  trouvé ».
- Rouge d'abord : `npx vitest run tests/unit/raid-rappels.test.ts tests/unit-web/raid-rappels.test.ts` → 2 fichiers en
  échec, 13 échecs, 3 réussis (avant tout code). Puis trois attentes d'essai corrigées, non le code : `D-1` est bien une
  décision attendue dans la référence ; sans calendrier lu, RQ-2 (5 jours du calendrier) sort de l'horizon, comme
  « Échéances proches » ; ordre des revues (en retard par date, puis à faire). Vert : 2 fichiers, 16 réussis.
- e2e rouge d'abord : sources de l'étape mises de côté (`git stash -- src`), `node scripts/build.mjs`, puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/raid-rappels.spec.ts` → 1 échec (`toHaveAccessibleName`) ;
  sources remises, reconstruction → 1 réussi.
- Mutations tuées (chacune annulée ensuite) : M1 élément déjà placé non écarté → 5 échecs ; M2 revue « à planifier »
  rappelée → 5 échecs ; M3 groupe placé avant les décisions → 1 échec ; M4 calendrier commun au lieu de celui du projet →
  1 échec ; M5 titre de l'aide ignoré → 2 échecs. (Une sixième, calendrier de départ forcé, écartée : elle cassait
  l'import, non probante.)
- Fin : `npx vitest run tests/unit/raid-*.test.ts tests/unit-web/raid-*.test.ts tests/integration/raid-*.test.ts
  tests/unit/onglets-projet-garde.test.ts tests/unit/risks.test.ts tests/integration/risks.test.ts` → 17 fichiers,
  127 réussis, 0 échec. Essais des rappels d'autres chantiers (29 fichiers) → 2 échecs, 298 réussis (demande 3). Essais
  qui citent le guide (20 fichiers) → 244 réussis. `npm run lint:boundaries` → « conformes ». Typecheck :
  `tsc -p tsconfig.node.json` 0 erreur ; `tsc -p tsconfig.web.json` 5 erreurs, toutes dans les quatre essais d'autres
  chantiers de la demande 3 (aucune dans `src/` ni dans mes essais) — **`npm run typecheck` reste donc rouge** jusqu'à
  leur adaptation. `node scripts/build.mjs` (sortie 0) puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
  tests/e2e/raid.spec.ts tests/e2e/raid-revue.spec.ts tests/e2e/raid-decisions.spec.ts tests/e2e/raid-rappels.spec.ts
  tests/e2e/a4-rappels.spec.ts` → 10 réussis, 0 échec. `check-overlaps.mjs --statique --chantier BAO-11` → « aucun
  chevauchement trouvé ».

**Limites**
- Notification de bureau : `modules` n'y entre pas (demande 4).
- `npm run typecheck` rouge par quatre essais d'autres chantiers non modifiés ; deux essais rouges à l'exécution
  (demande 3).
- Une revue « à planifier » n'est pas rappelée ; un risque déjà rappelé ailleurs ne l'est pas pour sa revue (questions 2
  et 3).
- Le centre compte les revues avec son propre calendrier (celui des rappels) : il peut différer de l'onglet RAID si
  l'écran de l'onglet lit d'autres jours (même règle, sources lues séparément).
- La suite complète n'a pas été lancée ; seuls les essais touchés et ceux qui citent les rappels ou le guide.

### Relance 1 de l'étape 4 (2026-11-20, vague D-262) — droit des revues, notification de bureau, cycle d'import

Départ : tête `a755956c` de la branche. Seuls le bloquant B1 et les mineurs M1 à M3 de la relecture indépendante ont été
traités. Rien dans `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, le registre ; les six essais d'autres chantiers
adaptés par l'orchestrateur sur sa branche d'intégration n'ont pas été touchés.

**UC servis** : UC-15 et UC-17 (rappel des revues, sous le droit de lire le registre ; notification de bureau).

**B1 — une revue ne sort plus pour un compte qui ne lit pas les risques.**
- `src/core/reminders/compute.ts` : `MODULE_DEADLINES` est une liste d'entrées `{ needs, helper }` (première :
  `{ needs: 'risks.register', helper: riskReviewDeadlines }`) ; `ReminderProject.canRead?: (method) => boolean` ;
  `computeReminders` saute l'aide quand `canRead` existe et refuse `needs` (ni ligne, ni nombre, ni `total`). `canRead`
  absent = aucune restriction (calcul pur, hors équipe) : choix écrit, le seul appelant du produit (`data.ts`) le remplit
  toujours.
- Passage borné `src/renderer/features/reminders/data.ts` (D-262) : `canRead: can` dans l'entrée du projet (le `can(...)`
  déjà rendu par `rights.forProject`). **Écart au passage, nécessaire, à relire** : `RIGHTS` reçoit aussi les droits des
  aides (`...MODULE_DEADLINES.map((e) => e.needs)`), car `readProjectRights` ne répond « oui » que pour les méthodes de la
  liste qu'on lui donne ; sans cela `can('risks.register')` vaut toujours « non » et plus personne ne voit les revues
  (mutation M3 ci-dessous). Aucun appel du noyau soumis à un droit n'est ajouté ; pour un compte qui n'a pas ce droit sur
  tout l'espace, l'aperçu `access.myPermissions` est relu par projet (lecture exemptée, jamais un refus). BAO-10 n'aura
  donc rien à changer dans `data.ts`.

**M1 — notification de bureau** (passages bornés D-262, ajouts seuls).
- `src/core/contracts/api/shell.ts` : `ReminderCounts.modules?: number` ; `modules` facultatif (entier, 0 à
  `REMINDER_COUNT_MAX`) dans le schéma strict de `shell.notifyDesktop`. Entrée au journal § 8 de `docs/CONTRACTS.md`
  (ajoutée en fin de fichier, où sont les entrées récentes).
- `src/renderer/shell/launch-reminder.ts` : `boundedCounts` recopie `modules` s'il est donné (un objet à cinq nombres est
  rendu sans clé de plus) ; la somme « rien à signaler » le compte.
- `src/main/desktop-reminders.ts` : `reminderText` ajoute, à la fin, « 1 échéance de module » / « N échéances de modules ».
  **Libellé proposé, à confirmer** (question 4 ci-dessous).
- En-tête de `compute.ts` corrigé (six groupes ; six nombres pour la notification).
- Limite : un processus principal plus ancien (schéma strict à cinq nombres) refuserait un envoi à six ; interface et
  processus principal sont livrés ensemble, écrit au journal des contrats. Les commentaires d'en-tête de
  `launch-reminder.ts` et de `desktop-reminders.ts` disent encore « cinq entiers » (hors des ajouts accordés, non
  retouchés).

**M2 — cycle d'import rompu.** Sortir les deux types seuls ne suffisait pas : `review.ts` importait aussi de `compute.ts`
des valeurs (`reminderWork`, `assigneeOf`, `SOON_DAYS`). **Écart à la consigne, à relire** : deux fichiers nouveaux au
lieu d'un, dans `src/core/reminders/` :
- `module-deadlines.ts` : `ModuleDeadline`, `ModuleDeadlineHelper`, `ModuleDeadlineEntry` (types seuls) ;
- `work.ts` : `SOON_DAYS`, `CalendarOfPerson`, `ReminderWork`, `reminderWork`, `assigneeOf`, **déplacés de `compute.ts`
  sans changement de corps**. `compute.ts` les rend sous les mêmes noms (`export … from './work'`) : aucun appelant
  existant ne change, une seule règle de compte.
`src/core/raid/review.ts` importe désormais ces deux fichiers et plus `compute.ts` ; `MODULE_DEADLINES` reste fermée dans
`compute.ts` et cite l'aide directement (plus de flèche d'appel différé).

**M3** : `tests/unit/raid-rappels.test.ts` ne fige plus la longueur de la liste ; il cherche l'entrée de l'aide RAID et
son droit.

**Fichiers** — modifiés : `src/core/reminders/compute.ts`, `src/core/raid/review.ts`,
`src/renderer/features/reminders/data.ts`, `src/core/contracts/api/shell.ts`, `src/renderer/shell/launch-reminder.ts`,
`src/main/desktop-reminders.ts`, `docs/CONTRACTS.md` (une ligne), `docs/guide/06-risques-budget.md` (dernière phrase de
mon paragraphe « Dans le centre « Rappels » » : la notification compte le groupe ; sans droit, aucune revue),
`tests/unit/raid-rappels.test.ts`, `tests/e2e/raid-rappels.spec.ts`, cette fiche. Nouveaux :
`src/core/reminders/module-deadlines.ts`, `src/core/reminders/work.ts`, `tests/unit/raid-rappels-notification.test.ts`,
`tests/unit-web/raid-rappels-notification.test.ts`, `tests/integration/raid-rappels-droits.test.ts`.

**Commandes exécutées (décomptes recopiés de la sortie)**
- Début : `npm ci --ignore-scripts` (sortie 0).
- Rouge d'abord, avant tout code : `npx vitest run tests/unit/raid-rappels.test.ts
  tests/unit/raid-rappels-notification.test.ts tests/unit-web/raid-rappels-notification.test.ts
  tests/integration/raid-rappels-droits.test.ts` → 4 fichiers en échec, 14 échecs, 19 réussis (dont : Observateur et
  Contributeur sans le groupe « Risques » voient la revue ; droit absent ignoré ; `modules` refusé par le schéma ; phrase
  et somme sans `modules` ; `review.ts` importe `compute.ts`). Après le code : 4 fichiers, 33 réussis, 0 échec.
- Intégration (`raid-rappels-droits`) : vrai chargeur `loadReminders` et vrai client contre une application réelle ;
  Observateur et Contributeur sans « Risques » : projet lu (ni sauté ni en échec), groupe vide, `total` 0, `risks.register`
  jamais appelé, nombre de `access.denied` au Journal inchangé ; Observateur et propriétaire : la revue sort, sans refus.
- e2e rouge d'abord : `git stash push -- src`, `node scripts/build.mjs`, `PROJECT_OS_REQUIRE_ACCESS=1 node
  scripts/run-e2e.mjs tests/e2e/raid-rappels.spec.ts` → 1 échec (aucune notification : longueur attendue 1, reçue 0) ;
  sources remises, reconstruction, puis `… run-e2e.mjs tests/e2e/raid-rappels.spec.ts tests/e2e/a4-rappels.spec.ts
  tests/e2e/raid.spec.ts tests/e2e/raid-revue.spec.ts tests/e2e/raid-decisions.spec.ts` → 10 réussis, 0 échec
  (notification lue par le double de développement : « 1 échéance de module », sans le titre du risque).
- Mutations tuées (les quatre fichiers ci-dessus rejoués, fichier restauré après chacune) : droit ignoré dans
  `computeReminders` → 5 échecs ; `canRead` non rempli dans `data.ts` → 2 ; droits des aides retirés de `RIGHTS` → 2 ;
  somme sans `modules` → 2 ; recopie de `modules` oubliée → 3 ; phrase sans la part des modules → 2 ; `modules`
  obligatoire au schéma → 1 ; mauvais droit exigé (`items.list`) → 4.
- Suite élargie (79 fichiers : essais `raid-*`, garde des onglets, risques, et tout essai qui cite les rappels, la
  notification, le contrat `shell`, le guide ou `CONTRACTS.md`) → 77 fichiers réussis, 2 en échec ; 903 essais réussis,
  2 échecs, 1 ignoré (marqué ignoré dans un essai existant). Les 2 échecs sont ceux de la demande 3
  (`tests/unit/a4-rappels-calcul.test.ts`, `tests/unit/tl1b-noyau-sans-effet.test.ts`), adaptés par l'orchestrateur sur
  sa branche, non touchés ici.
- Fin : essais touchés et essais existants de la notification (23 fichiers) → 188 réussis, 0 échec.
  `npm run lint:boundaries` → « conformes ». `tsc -p tsconfig.node.json` → 0 erreur ; `npm run typecheck` → **sortie 1**,
  les 5 mêmes erreurs TS2741 qu'à l'étape 4, toutes dans les quatre essais d'autres chantiers de la demande 3 (aucune
  dans `src/` ni dans mes essais). `check-overlaps.mjs --statique --chantier BAO-11` → « aucun chevauchement trouvé ».

**Limites**
- `npm run typecheck` et deux essais restent rouges **sur cette branche** jusqu'à la fusion avec les essais adaptés par
  l'orchestrateur ; non vérifié ici sur le produit assemblé.
- Aucun outil du dépôt ne détecte les cycles d'import (`check-boundaries.mjs` ne le fait pas) : la rupture est prouvée
  par un essai qui lit les imports des trois fichiers, pas par un outil.
- Suite complète non lancée.
- Les limites de l'étape 4 restent (questions 2 et 3).
