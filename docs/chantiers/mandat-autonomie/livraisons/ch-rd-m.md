# Livraison ch-rd-m — réserves suivies dès la méthode fournie : type « Réserve » dans les méthodes prêtes à l'emploi et la méthode par phases (mandat D-288, D-294)

- Branche `claude/mandat-ch-rd-m`, base `7238df1bebef0f2b8e8c6b92291b393b1857c333` (branche `claude/mandat-autonomie-cp`, tranche ch-rd
  intégrée ; inscription CH-342). Historique complet récupéré (`git fetch --unshallow origin`) ; `git cat-file -e 990da057^{commit}` réussit.
- Décision confirmée : **D-294** (réponse « Oui, méthodes fournies (Recommandé) ») : une nouvelle version des méthodes fournies avec un
  type « Réserve » ; les nouveaux projets l'ont d'office ; un projet existant l'a s'il passe à la nouvelle version. Suite de **D-293 Q27**.
- Lignes : D-293 Q27 sans Studio ; UC-04 (méthodes prêtes à l'emploi), UC-14 (changement de version), UC-16 (réserves).
- Données fictives partout (Claire Martin, « Paie fictive », « Messagerie fictive »).
- **Statut : livré sur la branche, non intégré.** Plusieurs essais existants hors de mes fichiers deviennent faux par la seule présence
  d'une version fournie de plus (liste exacte et passages ci-dessous). « Terminé » attend l'intégration, ces passages et la vérification
  sur le produit assemblé par la coordination.

## Ce que le chef de projet peut faire

Claire crée un projet « Méthode par phases » (ou, après que l'administrateur a ajouté la nouvelle version d'une méthode prête à l'emploi,
un projet sur cette version) et valide un jalon « avec réserves » : la fenêtre **Suivre ces réserves ?** s'ouvre d'office, sans passer par
le Studio. Sur un projet existant resté sur l'ancienne version, l'avis lui dit quelle version porte le type « Réserve » et où en changer.

## Contenu livré

**Onze versions neuves**, recopie exacte de la dernière version de chaque clé (aucune version existante modifiée ; formats gardés) :
2.3.0 (`pret.etapes`, `pret.cinq_temps`, `pret.iterations_courtes`, `pret.flux`, `pret.cycle_v`, `pret.services`), 1.3.0 (`pret.agile`,
`pret.agilepm`, `pret.safe`, `pret.hybride`), 1.4.0 (`builtin.phases`, version courante ; la 1.3.0 reste fournie et devient figée). Seuls
changent :
- `version` et l'en-tête (D-294, D-293 Q27 ; l'en-tête de la source est recopié en retrait) ;
- un type `reserve` : « Réserve » / « Réserves », préfixe `RS`, `traits: []`, statuts `reserve`, champ `description` (texte long) avec le
  rôle `description`, description « Réserve émise à une validation, suivie jusqu’à sa levée. La personne et l’échéance sont portées par
  l’action qui la lève. » (sans « exemple, à valider ») ;
- un jeu de statuts `reserve`, libellé « Suivi des réserves » (sans « États », garde SM-27) : `ouverte` (Ouverte, actif, initial),
  `bloquante` (Bloquante, actif, `blocked`, couleur de l'exemple du Studio `#b45309`), `levee` (Levée, terminé) ; aucune transition ;
- `modules.quality = { reserves: { typeKey: 'reserve' } }`.

Rien d'autre : ni vue, ni point, ni contrôle de clôture, ni trait `action`. Bibliothèque : dix entrées ajoutées à la fin de
`METHOD_LIBRARY`, idée reprise de la source ; jamais installées d'office (Q-STU-6). Méthode par phases : `phasesMethod` = 1.4.0, la 1.3.0
ajoutée à `BUILTIN_METHODS` ; chaque espace reçoit la 1.4.0 à sa prochaine ouverture (`installBuiltins`).

**Étape 3 — avis d'un projet existant** :
- noyau (`src/core/quality/reserve-follow.ts`) : `newerFollowable(def, candidates)` (la plus récente des versions de la même clé,
  strictement plus récente que celle du projet, qui rend `followTypes(…).ok`), `followUpgradeHint(def, published, library)` et les deux
  phrases (`followableVersionHint`, `LIBRARY_FOLLOWABLE_HINT`). Le motif `NO_RESERVE_TYPE` existait déjà (ch-rd), inchangé ;
- écran (`src/renderer/components/reserve-follow.tsx`) : `readUpgradeHint` lit `methods.list` puis `methods.get` des seules versions plus
  récentes de la même clé, **après** la décision (jamais au rendu), et `FollowNotice` affiche l'avis. Aucune écriture.

## Changements visibles (justifiés, testés)

- Projet neuf « Méthode par phases » : prend la 1.4.0 ; après « Validé avec réserves », la fenêtre s'ouvre d'office (e2e `phases`,
  `mandat-ch-rd-m-methodes` (a)).
- Onglet **Recette** sur ces méthodes : blocs « Réserves » et « Réserves des décisions de jalon » ; ni campagnes, ni matrice, ni
  « Préparer » (e2e (a), capture `mandat-ch-rd-m-recette`).
- **Réserve** dans « Créer un autre type d’élément » (e2e (a)).
- Réserve **Bloquante** : comptée dans les blocages du tableau de bord (e2e (a), `[data-cockpit="blocages"]` contient RS-1). Rapports et
  portefeuille : même indicateur `blocked` lu dans `src/core/reports/*` et `src/core/portfolio/indicators.ts` (lecture du code, non essayé).
- Les actions créées comptent dans « Aucune action ne reste ouverte », comme dans ch-rd (lecture : même type `action`).
- Avis d'un projet existant (méthode non éligible) : « Réserves non suivies une à une. <motif> » puis, **projet actif seulement** :
  - version éligible publiée dans l'espace : « La version 1.4.0 de cette méthode a un type « Réserve » : changez de version depuis l’onglet
    « Fiche projet », section « Version de la méthode », bouton « Examiner la migration vers 1.4.0 », pour suivre vos réserves. » (e2e (c),
    capture `mandat-ch-rd-m-avis`, nom du bouton lu dans `MigrationPanel.tsx`) ;
  - sinon, version éligible dans la bibliothèque seulement (absente de l'espace) : « Une version plus récente de cette méthode est fournie
    avec Project OS : l’administrateur peut l’ajouter depuis « Méthodes prêtes à l’emploi… ». » (e2e (b)) ;
  - sinon (méthode d'espace, version déjà présente mais dépréciée, lecture d'une définition en panne) : l'avis d'aujourd'hui, inchangé.
- Fenêtre « Méthodes prêtes à l’emploi » : 46 entrées au lieu de 36.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| Onze versions : différence exacte avec la source, éligibles, validateurs (contrat, bloc qualité, risques, budget, réunions, départ, contrôles), simulation sans alerte, empreintes | `tests/unit/mandat-ch-rd-m-methodes.test.ts` (42 cas à `b9890717b` ; 45 après la relance 1) ; `stu-bibliotheque`, `builtin-frozen` |
| Aucune version plus ancienne éligible (motif `NO_RESERVE_TYPE`) | même essai |
| Hybride : deux types d'action au tableau, « Tâche » d'abord | même essai (ordre de `followTypes`) ; le choix dans la fenêtre est celui de ch-rd (non rejoué en e2e) |
| Ajout par `methods.importDefinition` (bibliothèque) ; `builtin.phases` 1.4.0 d'office ; espace existant : 1.3.0 intacte, 1.4.0 ajoutée à la réouverture, projet inchangé | `tests/integration/mandat-ch-rd-m-methodes.test.ts` |
| Projet neuf : décision réelle `phases.decide`, réserve et action par le vrai déroulé `ReserveFollowRun`, lien `relates`, provenance (`followedFrom`) — onze clés | même essai |
| Projet en version précédente : plan sans bloquant ni perte, migration, puis le geste marche ; projet resté en arrière inchangé — onze clés | même essai |
| Fonction de l'étape 3 et phrases | unitaire (3 cas) ; `tests/unit-web/mandat-ch-rd-ecrans.test.ts` (3 cas : publiée, bibliothèque seule / dépréciée / refus / panne, aucune) |
| Parcours (a) (b) (c) sur le produit construit, avec panne « donnée manquante » (version absente de l'espace) | `tests/e2e/mandat-ch-rd-m-methodes.spec.ts` (2 tests) |

Non couvert : accès limité (espace d'équipe simulé) — le geste de changement de version et ses droits relèvent de `MigrationPanel`, inchangé ;
l'avis s'affiche même à un compte qui ne peut pas migrer (le panneau le lui dit alors : « Vous n’avez pas le droit de migrer ce projet »).

## Contrat, migration, droits

Contrat d'API : **aucun**. Migration de base : **aucune**. Droit nouveau : **aucun**. Méthodes : onze versions neuves, aucune modifiée.
Aucune ligne pour `docs/CONTRACTS.md` § 8.

## Fichiers modifiés

- Neufs : `src/core/methods/library/{etapes,cinq-temps,iterations-courtes,flux,cycle-v,services}-2.3.0.ts`,
  `src/core/methods/library/{agile,agilepm,safe,hybride}-1.3.0.ts`, `src/core/methods/builtin/phases-1.4.0.ts`,
  `tests/fixtures/studio-reference/` (onze JSON), `tests/unit/mandat-ch-rd-m-methodes.test.ts`,
  `tests/integration/mandat-ch-rd-m-methodes.test.ts`, `tests/e2e/mandat-ch-rd-m-methodes.spec.ts`, cette note.
- Modifiés : `src/core/methods/library/index.ts`, `src/core/methods/builtin/{phases,index}.ts`, `src/core/quality/reserve-follow.ts`,
  `src/renderer/components/reserve-follow.tsx`, `tests/fixtures/studio-reference/ECARTS.md` (onze lignes), `docs/guide/03-methodes-studio.md`,
  `docs/guide/05-phases-jalons.md`.
- Attentes rendues fausses (nombres, listes, empreintes seulement) : `tests/unit/{stu-bibliotheque,bibliotheque-registre-documents,
  bibliotheque-mots-budget,sm24-controles,sm13-lecteur,sm15-criticite,sm13-contrat-v2,sm14-points-domaine,sm36-methodes,
  mandat-doc-b3-livrables,builtin-frozen}.test.ts`, `tests/unit-web/e-methode-mots.test.ts` (exclusion des recopies `*-*.3.0.ts`, comme
  D-271), `tests/integration/{sm02-reference,sm06-changement-version}.test.ts`, `tests/e2e/{stu-bibliotheque,bibliotheque-mots-budget,
  bibliotheque-registre-documents}.spec.ts` ; `tests/unit/mandat-j2b-preuve.test.ts` (l. 120-127) ; `tests/e2e/phases.spec.ts` (fenêtre
  d'office, « Ne rien suivre ») ; `tests/e2e/mandat-ch-rd-reserves.spec.ts` (cas (e) épinglé en `builtin.phases` 1.3.0, titre du test,
  phrase 1.4.0 vérifiée) ; `tests/unit-web/mandat-ch-rd-ecrans.test.ts` (cas ajoutés).

## Commandes exécutées et résultats

- Essais rouges sur la base (fichiers d'essai seuls) : unitaire 40 échecs / 41, intégration 34 échecs / 34 (motifs : versions absentes).
- `npx vitest run tests/unit/` (étapes 1 + 2 + 3) : **11 391 réussis, 1 échec** (`sm16-diff-reference`, hors de mes fichiers, voir
  passages), 53 sautés.
- `npx vitest run tests/unit-web/` (après les suites de la relecture) : **5 082 réussis**, 0 échec.
- `npx vitest run tests/integration/` (étapes 1 + 2) : **10 209 réussis, 11 échecs** (9 fichiers). Un échec était le mien (« espace
  existant » : la base refuse la suppression d'une version publiée), corrigé ensuite : `mandat-ch-rd-m-methodes.test.ts` **34 / 34**. Les
  10 autres sont hors de mes fichiers (passages ci-dessous). Étape 1 seule : 10 216 réussis, 4 échecs (les cas `builtin.phases`, attendus).
- `node scripts/fixtures/regenerer-reference-studio.mjs` : onze fichiers ajoutés, onze lignes d'`ECARTS.md`, aucun écart sur les 47 fichiers
  existants.
- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : « conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-ch-rd-m-methodes.spec.ts --trace off` :
  **2 réussis**.
- e2e voisins, sur le produit construit (`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <44 fichiers>
  --trace off`) : **101 réussis, 2 échecs** (6,9 min). Les deux échecs (`bibliotheque-mots-budget`, `bibliotheque-registre-documents`) :
  nombre de cartes par clé dans la fenêtre (3 → 4 pour `pret.hybride`, 4 → 5 pour `pret.etapes`), fichiers de ma liste, corrigés puis
  rejoués : **2 réussis**. Fichiers : les 39 qui citent `builtin.phases` ou « Méthode par phases » (`grep -lE` dans `tests/e2e`) :
  baselines, cal-planning-references, changements-fins, changements-report-budget, changements-report-planning, changements,
  equipe-droits-3a-droits-ecran, equipe-droits-3b-refus-ecran, fin-b1-cout-references, mandat-ch-rd-m-methodes, mandat-ch-rd-reserves,
  mandat-extd, mandat-j2b-reserves-a-rediger, mandat-j3-go-mep, mandat-j3b-demande-decision, mandat-l2-preuve-jalon, mandat-l3-5b-porteur,
  mandat-v4-suites, mandat-x-d2-economie, milestone-suggestion, phase-roles, phases, pil-boutons-droits, pil-champ-personne, pil-voir-tout,
  portfolio, sm09-frise-etapes, sm12-galerie, sm13-methode-v2, sm14-points, sm15-criticite, sm16-ce-qui-change, sm17-documents-attendus,
  sm20-reunions-attendues, sm22-regles, sm26-changement-version, sm33-durees, ux-droits-sans-trace, w3-1-parcours-sans-ia ; plus
  stu-bibliotheque, bibliotheque-mots-budget, bibliotheque-registre-documents, bao14-recette, sm30-recette-principale.

## Mutations (une à la fois, restaurée après)

| Mutation | Essai qui rougit |
|---|---|
| bloc `modules.quality` retiré de `etapes-2.3.0` | unitaire : 5 échecs |
| trait `action` sur le type réserve | unitaire : 3 échecs |
| champ de description sans rôle | unitaire : 5 échecs |
| réserve créée « Bloquante » par défaut (`initial: 'bloquante'`) | unitaire : 2 échecs ; intégration `pret.etapes` : 1 échec |
| `builtin.phases` 1.3.0 modifiée au lieu d'une 1.4.0 | `builtin-frozen` + unitaire : 4 échecs |
| avis qui nomme une version non publiée (filtre `published` retiré) | unit-web `mandat-ch-rd-ecrans` : 1 échec |

`git status` propre après chaque restauration.

## Relecture indépendante

Agent en lecture seule, avec le code et la consigne, sans mes conclusions. Aucun bloquant. Retenus et corrigés (commit `02f5080be`) :
version éligible déjà dans l'espace mais dépréciée (la phrase de bibliothèque était fausse) ; une définition illisible ne fait plus
retomber sur la phrase de bibliothèque ; phrase du geste seulement pour un projet actif ; réponse tardive ignorée (jeton) ; ordre Hybride
affirmé ; e2e (e) vérifie la phrase 1.4.0 et son titre ne dit plus « bibliothèque » ; guide 05 « s’il est en cours ». Non retenus, avec la
raison :
- import de `METHOD_LIBRARY` dans le composant partagé (poids) : précédent `LibraryDialog.tsx`, aucune règle de taille ; à voir si besoin ;
- `j2b` : l'essai retire `modules.quality` et exige ensuite exactement `{ reserves: { typeKey: 'reserve' } }` au lieu de viser seulement
  `deliverables[].evidence.reserves` : plus strict que la consigne (couvre aussi la preuve), gardé ;
- câblage du crochet (avis puis complément asynchrone) couvert en e2e seulement : rendu statique en unit-web, sans état React ;
- sélecteur `.kanban-col').first()` : même sélecteur que l'e2e de ch-rd ;
- (b) ne vérifie pas la phrase 2.3.0 sur le projet resté en 2.2.0 après l'ajout : le cas « version publiée » est couvert en (c) et en
  unit-web, sur la même fonction.

## Commits

- `f58de4fcaa81b3e95c714623886784e7738f2965` — essais rouges.
- `da7c7d5b2280c9c3a8d5fdeed59987d6e9ba0d2f` — étape 1 (bibliothèque).
- `248828bb6f15639254e26e98d7c1bce5684006fd` — étape 3 (fonction, avis, e2e, guides), commis avant l'étape 2 (ordre des commits seulement).
- `616cffbd62ddf65a00db92e401b390e77f6bb825` — étape 2 (`builtin.phases` 1.4.0).
- `02f5080be0db86704ac7b2eb974e2d17fc7b217c` — suites de la relecture.
- `790cc8ad072c414e1f91fc699e7693a60f7de0a3` — essai « espace existant » sans suppression en base.
- Les commits de cette note et des deux comptes e2e (hash de tête dans le message de fin).

## Choix de la session, à confirmer

Lectures de la coordination reprises telles quelles, à confirmer :
- périmètre : les dix méthodes de la bibliothèque **et** `builtin.phases` ; `builtin.simple`, `blank`, `board` hors tranche ;
- Q-STU-6 gardée : la bibliothèque n'est jamais installée d'office ; la carte « Fournies » de la galerie (1.0.0, D-145) inchangée ;
- contenu minimal identique à l'exemple du Studio (sans vue, point, contrôle, trait `action`) ; couleur `#b45309` de l'état « Bloquante »
  reprise de l'exemple ;
- aucun bloc qualité complet, même pour le Cycle en V ;
- aucune règle propre à une organisation ; pack Exempleville non touché (seule mention : l'en-tête recopié de la 1.3.0, « aucune règle
  Exempleville »).

Choix de la session :
- seule une version **strictement plus récente** que celle du projet est proposée ;
- version présente mais dépréciée, ou définition illisible : aucun complément (prudent) ;
- complément seulement pour un projet actif (le bouton nommé n'existe que là).

## Passages demandés à la coordination

Essais existants hors de ma liste, rendus faux par la seule version fournie de plus (je n'y ai pas touché) :
1. `tests/unit/sm16-diff-reference.test.ts` l. 37-40 et `tests/fixtures/studio-diff/fournies.json` : ajouter l'entrée
   `"builtin.phases@1.3.0→1.4.0": { "synthese": "+ 1 nouveau type d’élément, + 1 nouveau réglage, ~ 1 réglage modifié", "detail": ["+ Type
   d’élément « Réserve » ajouté", "+ Statuts de « Suivi des réserves » : ajout", "~ Réglages des modules : modification"] }`.
2. `tests/integration/a2-methodes-document.test.ts` l. 30 : `{ key: 'builtin.phases', from: '1.0.0', to: '1.3.0' }` → le projet créé sans
   version prend désormais `1.4.0` (ajouter `1.4.0` aux versions attendues, ou viser `1.4.0` comme `to`).
3. `tests/integration/methods.test.ts` (« installe les méthodes fournies, publiées et immuables ») : liste des versions installées, 11 → 12
   (ajouter `builtin.phases@1.4.0`).
4. `tests/integration/sm02-espace-reference.test.ts`, `sm11-espace-avant-studio.test.ts` (9), `sm21-mise-a-jour.test.ts` (2) et (4),
   `sm34-retour-arriere.test.ts` (2)(3) : listes de `method_versions` après réouverture de l'espace « avant Studio », une ligne de plus
   (`builtin.phases@1.4.0`, installée à l'ouverture).
5. `tests/integration/audit-lignes-poste.test.ts` : « 3 numéros (n° 16 à 18) » devient « (n° 17 à 19) » (un événement `installed` de plus
   à la création de l'espace).
6. `tests/integration/sm35-signature-methode.test.ts` l. 237-244 : les deux empreintes « avant le lot » partent de `phasesMethod`
   (version courante, désormais 1.4.0) : `AVANT_LOT.v1` par l'import l. 17 (fabrique l. 242), `AVANT_LOT.v2` par
   `definitionV2Essai` de `tests/helpers/journal-technique.ts` (l. 7 et 31). Les deux ne tiennent qu'avec la 1.3.0 : importer
   `phasesMethod_1_3_0` au lieu de `phasesMethod` dans l'essai **et** dans l'aide (ou épingler la 1.3.0 dans la seule fabrique de l'essai si
   l'aide doit suivre la version courante ; à vérifier sur les autres utilisateurs de `definitionV2Essai`).
Aucun e2e hors de ma liste n'est rendu faux.

Ligne proposée pour le registre : CH-342, fonctions « type Réserve des méthodes fournies (onze versions) » et « complément de l'avis : version
éligible » (`newerFollowable`, `followUpgradeHint`, `readUpgradeHint`).

## Phrases du guide pour la coordination

Aucune : les deux guides de la consigne (03 et 05) sont modifiés directement.

## Questions pour le propriétaire

Aucune nouvelle. Les choix prudents ci-dessus sont réversibles.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- La liste `reserves_suivies` du PV de mise en production reste « à remplir » : elle se relie par un autre nom ; aucun renommage.
- Poste plus ancien en équipe : il accepte l'ajout de la bibliothèque au rejeu, mais refuse un projet créé en `builtin.phases` 1.4.0
  (« Ce poste doit être mis à jour pour créer ce projet. ») ; sans effet en V1 (D-289, poste seul). Lecture de la consigne, non rejoué.
- Rapports et portefeuille : blocage d'une réserve « Bloquante » établi par lecture du code, pas par un essai propre.
- L'avis ne lit pas le droit de migrer ; le panneau de migration le dit au compte concerné.

## Relance 1 (moment C ; D-294 et D-295)

Consigne : `docs/chantiers/mandat-autonomie/consignes/ch-rd-m-relance1.md` (révision `8044baabf`). Verdict de la relecture de la coordination :
« prête avec corrections », aucun bloquant. Mes six passages sont appliqués par la coordination sur l'assemblage : non faits ici.

**R1 — une réserve ne compte pas dans l'avancement (décision D-295, « Non, l'action suffit (Recommandé) »).**
- Calculs d'avancement inventoriés **avant d'y toucher** : `typeProgress` (`src/core/domain/cockpit.ts`) et la recopie de sa règle dans le
  portefeuille (`src/core/portfolio/indicators.ts`, `work` de `prepare`). Tous les autres passent par `typeProgress` et suivent sans
  modification : tableau de bord (`computeCockpit`), points d'avancement (`snapshot.ts` : `progressTypes` figés à l'enregistrement),
  communications (`communications/context.ts`, `frozenCockpit`), nombres « Terminés » / « Ouverts » des documents générés
  (`backend/modules/documents/service.ts` l. 2613, l3-5c), tableau de bord imprimé (`dashboard-print.ts`, `bao16-dashboard.ts`), essai du
  Studio (`studio/trial.ts`), étape de diffusion (`diffuse-steps.ts`). Aucun autre fichier touché.
- Prédicat unique dans `cockpit.ts` : `countsInProgress(def, type)` et sa forme préparée `progressTypeFilter(def)` : un type compte s'il a
  des statuts, ne porte ni l'usage risque ni l'usage coût (règle d'avant), **et n'est pas le type réserve de la méthode**
  (`resolveQualityConfig(def).config?.reserves?.typeKey`) — méthode fournie ou faite au Studio. Employé par `typeProgress` et par
  `indicators.ts` (la recopie y est remplacée : CH-12).
- Inchangé : blocages (une réserve « Bloquante » y reste), Recette, listes, retards, rappels. Les points d'avancement déjà enregistrés
  gardent leurs valeurs figées (types et catégories du cliché ; `frozenCockpit` ne relit pas la méthode pour choisir les types).
- Essais : unitaire (3 cas : prédicat sur la méthode par phases 1.4.0 et 1.3.0, méthode du Studio avec un type réserve d'un autre nom,
  risques et budget toujours exclus ; tableau de bord avec une réserve « Bloquante » : même avancement, blocage présent) ; intégration
  (1 cas : projet `builtin.phases` 1.4.0 réel, tableau de bord et `portfolio.overview` identiques avant et après une réserve ouverte puis
  « Bloquante » ; blocage au tableau de bord et au portefeuille).
- Mutations : prédicat sans la clause réserve → unitaire 3 échecs, intégration 1 échec ; `indicators.ts` revenu à sa règle recopiée →
  intégration 1 échec. Restaurées.
- Aucune attente existante rendue fausse par D-295 (suites complètes ci-dessous).

**R2 — effets dits (guide 05 et ici).** Un projet en cours encore en `builtin.phases` 1.3.0 affiche dans « Fiche projet » « La version
1.4.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version. » et le bouton « Examiner la migration vers 1.4.0 ».
Une copie de la « Méthode par phases » faite au Studio part désormais de la 1.4.0, avec le type « Réserve » et le bloc qualité (lecture de
la coordination, non rejouée ici).

**R3 — note.** Nombre de cas unitaires corrigé (42 à `b9890717b`, 45 maintenant). Capture `12-phases` revue : projet « Déploiement
messagerie » passé en Réalisation, badge « Méthode par phases · v1.4.0 », fenêtre « Suivre ces réserves ? » fermée après « Ne rien suivre »,
menu « Plus (17) » (un onglet de plus : Recette). **Écrit honnêtement : les cas d'écran (unit-web) et l'e2e de l'étape 3 n'ont pas été
écrits rouges d'abord** ; seuls l'essai unitaire (fonction de l'étape 3 comprise) et l'essai d'intégration l'ont été. Passage 6 (`sm35`)
complété (empreinte v2 par `journal-technique.ts`).

**R4.** `phases.spec` vérifie maintenant qu'aucune réserve ni action n'est créée après « Ne rien suivre ». Ordre de `BUILTIN_METHODS` gardé
(convention A2) : l'alias courant `phasesMethod` (1.4.0), puis `phasesMethod_1_3_0` juste après, puis `phasesMethod_1_0_0`.

**Fichiers de la relance** : `src/core/domain/cockpit.ts`, `src/core/portfolio/indicators.ts`, `tests/unit/mandat-ch-rd-m-methodes.test.ts`,
`tests/integration/mandat-ch-rd-m-methodes.test.ts`, `tests/e2e/phases.spec.ts`, `docs/guide/05-phases-jalons.md`, cette note.

**Commandes rejouées (historique complet)** :
- `npx vitest run tests/unit/` : 11 395 réussis, 1 échec (`sm16-diff-reference`, passage 1), 53 sautés.
- `npx vitest run tests/unit-web/` : 5 082 réussis, 0 échec.
- `npx vitest run tests/integration/` : 10 211 réussis, **10 échecs**, exactement ceux des passages 2 à 6 (`a2-methodes-document`, `audit-lignes-poste`, `methods`, `sm02-espace-reference`, `sm11`, `sm21` ×3, `sm34`, `sm35`), appliqués par la coordination sur l’assemblage ; aucun échec nouveau dû à D-295 ; `mandat-ch-rd-m-methodes` 35 / 35.
- `npm run typecheck` : 0 erreur ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : aucun chevauchement trouvé.
- `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/{mandat-ch-rd-m-methodes,phases,
  mandat-ch-rd-reserves,mandat-l3-5c-portefeuille,bao-16-tableau-de-bord}.spec.ts --trace off` : **9 réussis**.
