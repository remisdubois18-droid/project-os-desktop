# Livraison suites-v2 — marque « en retard » par élément, « dans N jours de travail », montants du rapprochement figé au PDF, retour à « Mon travail » (mandat D-288, lot 4 et ext. C, D, F, vague 3)

- Branche `claude/mandat-suites-v2`, base `0b5c9fbb8` (tête de `claude/mandat-autonomie-cp` après PA-2 : `returnTo?: 'my-work'` sur la
  route `project`, posé par la coordination).
- Lignes du registre : EXT-C-a (suite), EXT-F-3 (suite), EXT-D4 (suite), S33 (ergonomie). Elles ferment quatre « suites ouvertes » de la
  vague 2 (SUIVI.md) : onglet Charge qui lisait la charge partagée ; « Jalons à surveiller » sans « dans N jours de travail » ; PDF du dossier
  d'opportunité réduit à la mention ; fiche ouverte depuis « Mon travail » qui laissait sur le projet.
- Fichiers du produit : `src/core/contracts/api/finance.ts` (ajout seul), `src/core/finance/workload.ts` (une ligne), `src/core/reminders/due-label.ts`
  (nouveau), `src/renderer/features/reminders/reminders-model.ts`, `src/renderer/features/finance/WorkloadTab.tsx`,
  `src/renderer/features/my-work/data.ts`, `src/renderer/features/my-work/MyWorkPage.tsx`, `src/renderer/features/projects/ProjectPage.tsx`
  (`useNavigation`, `closeEditor` et son effet de retour, deux fonctions pures en bas du fichier), `src/backend/modules/analyses/export-pdf.ts`, `docs/guide/06-risques-budget.md`.
- Essais : nouveaux `tests/unit/mandat-suites-v2.test.ts` (6), `tests/unit-web/mandat-suites-v2.test.ts` (12),
  `tests/integration/mandat-suites-v2.test.ts` (8), `tests/e2e/mandat-suites-v2.spec.ts` (3) ; mis à jour (attribués) :
  `tests/unit-web/mandat-l4-1b-charge-retard.test.ts`, `tests/e2e/mandat-l4-1b-charge-retard.spec.ts`, `tests/unit/mandat-l4-1-dette.test.ts`,
  `tests/unit/bao4-charge-reste.test.ts`, `tests/unit/bao4-ra-regles.test.ts`, `tests/integration/bao4-charge.test.ts`,
  `tests/integration/mandat-extd.test.ts`.
- **Aucune migration, aucune table, aucun droit nouveau.** Contrat : un champ facultatif ajouté (ci-dessous).

## Ce que le chef de projet peut faire

- **Onglet « Charge » du projet** : « En retard, à replanifier » et « Charge non planifiée (sans date) » sont séparés pour **tout compte qui lit le
  projet**, y compris un compte qui ne lit que ce projet (la charge partagée du portefeuille n'est plus lue par l'onglet). Un compte qui ne lit
  qu'une partie des éléments voit la séparation sur ses seuls éléments.
- **« Mon travail », encart « Jalons à surveiller »** : chaque ligne dit, à part, l'échéance en toutes lettres, comme le centre « Rappels » :
  « en retard de 2 jours de travail », « demain », « au prochain jour de travail », « dans 3 jours de travail », « tombe un jour non travaillé ».
  Jours de la personne responsable, sinon de l'équipe ; jours de travail non lus : jours du calendrier (« dans 2 jours »), et la note existante
  de l'encart le dit.
- **Dossier d'opportunité, « Exporter en PDF… »** : sur un poste en mode individuel (V1, D-289 Q4), le PDF imprime le rapprochement figé avec ses
  montants (ceux du jour où il a été figé). En équipe, la mention seule (date et auteur), même pour l'administrateur.
- **Retour à « Mon travail »** : une fiche ouverte depuis « Mon travail » y ramène quand on la ferme : Échap, « Abandonner les modifications »
  ou « Enregistrer et fermer » après « Quitter sans enregistrer ? » (posée une seule fois), ou le bouton « Enregistrer » de la fiche ; les
  quatre gestes sont rejoués en e2e, le titre enregistré relu par `items.get`.

## Comment

### A. Marque `late` par élément (EXT-C-a)

- Contrat (ajout seul) : `WorkloadContribution.late?: true`. Posée par `computeWorkloadDetailed` (ligne de `unscheduled`) seulement dans
  `WorkloadSummary.unscheduled`, jamais dans les contributions d'une période ; absente sinon (jamais `false`). Même règle que
  `WorkloadResource.late` (l'`Entry.late` existant de l4-1) : la somme, par ressource, des éléments marqués redonne `late`.
- Lecteur partiel : rien à écrire dans `access/service.ts`. `workloadOfReadItems` recalcule déjà par `computeWorkload` sur les éléments lus ;
  la marque suit (essai d'intégration).
- `computeSharedWorkload` (portefeuille, moteur de l4-3) : **inchangé**. Il ajoutait déjà `late: true` par `lateItems` ; la contribution le porte
  maintenant, la même clé est posée deux fois avec la même valeur. Essai : la liste partagée a la même forme exacte (unit, `mandat-l4-1-dette` inchangé).
- `WorkloadTab.tsx` : `splitUnscheduled(w)` lit `u.late === true` ; la **règle de somme est gardée** (marge d'un demi-centième par ressource) ;
  sans aucune marque et tout en retard, les totaux suffisent encore. Sinon : une liste unique « Charge non planifiée (en retard ou sans date) »,
  qui dit la part en retard et « Les éléments en retard ne sont pas distingués ici : ils sont listés dans l'onglet « Temps », section « À
  replanifier ». » La lecture `callIfAllowed('portfolio.workload', …)`, `lateMarksOf`, `needsLateMarks` et les phrases « charge partagée non lue »
  sont retirées. La capacité partagée (`portfolio.capacities`, information R-12) reste lue comme avant, par `callIfAllowed`.

### B. « dans N jours de travail » (EXT-F-3)

- `dueLabel` et `lineDueLabel` **déplacées à l'identique** dans `src/core/reminders/due-label.ts` (pluriel du noyau, `core/domain/text`).
  `reminders-model.ts` les réexporte (`export { dueLabel, lineDueLabel } from …`) : une seule implémentation. Garde de source : aucun corps
  `function lineDueLabel` / `function dueLabel` hors de ce fichier.
- `watchDue(l)` (`my-work/data.ts`) : `lineDueLabel(l)`, `null` pour une ligne sans date (elle dit déjà « date non planifiée »). Le compte en jours
  de travail est celui que `computeMilestoneWatch` a déjà fait (aucun appel de plus).
- `MyWorkPage.tsx` : libellé rendu dans son propre élément (`data-milestone-due`), après `watchMeta` (inchangé).

### C. Montants du rapprochement figé au PDF (EXT-D4)

- `export-pdf.ts` : la destination est contrôlée d'abord (inchangé) ; puis, **seulement si le dossier porte un rapprochement**, `access.status`
  (toujours permis, aucun refus inscrit) ; `budgetReadable = reconciliationAccess(!status.team, status.team ? null : 'yes') === 'open'` — la règle
  unique de l'écran (x-d). **Aucun appel `finance.*`** : les montants imprimés sont la copie figée dans le dossier.
- Suite d'appels de l'export : sans rapprochement `analysis.get`, `projects.get` (inchangée) ; avec, `… , access.status`.

### D. Retour à « Mon travail » (S33)

- `MyWorkPage.tsx` : `openItem` pose `returnTo: 'my-work'` (toutes les lignes qui ouvrent une fiche : retards, semaine, décisions, jalons,
  prédécesseur, liste complète, panneaux d'espace). La fin d'étape (onglet « Étapes et jalons ») et « Propositions » n'en posent pas.
- `ProjectPage.tsx` : `useNavigation()` rend aussi `route` ; avant `closeEditor`, l'élément de la route (`returnTo === 'my-work'`, même projet) est
  retenu pour cette route (`myWorkReturnOf`) ; `closeEditor` revient à « Mon travail » seulement si la fiche fermée est cet élément
  (`closesToMyWork`) ; le retour est consommé à la première fermeture. Les deux règles sont des fonctions pures exportées en bas du fichier
  (essayées seules en unit-web). La navigation part dans un effet de la page, **une fois la fiche retirée de l'écran** (`editor === null`) :
  React retire la garde de saisie de la fiche démontée avant les effets de la page, la question « Quitter sans enregistrer ? » n'est donc pas
  posée deux fois (mutations MD3, ME1). Hors de ce passage, de l'import du type `Route` et des deux fonctions du bas, rien n'est touché dans ce fichier (EQUIPE-DROITS en pause, `9cdf6b4ec` : l.73-130 et 301 ; ni
  le bouton ni le menu de création).

### Reprise après relecture indépendante (S33)

- **Réserve 1 retenue, défaut réel trouvé.** L'étape e2e demandée (« Enregistrer et fermer » depuis une fiche ouverte depuis « Mon travail »)
  a été écrite d'abord ; elle était **rouge sur la tête de la tranche** (`7845f31c9`) : le titre était enregistré et la fiche fermée, mais une
  seconde « Quitter sans enregistrer ? » (garde de la fenêtre) s'ouvrait et l'écran restait sur le projet. Cause : la navigation partait dans
  un `window.setTimeout(…, 0)` ; après « Abandonner » (clic, rendu immédiat) la fiche était déjà démontée, mais après « Enregistrer et fermer »
  ou « Enregistrer », la fermeture vient d'une promesse (enregistrement), le rendu n'était pas fait au moment du délai et la garde de la fiche
  (`dirty` encore vrai) était toujours inscrite. Correctif : navigation dans un effet déclenché quand `editor` est `null` (ci-dessus). L'étape
  « Enregistrer » (bouton de la fiche, même chemin) est ajoutée aussi. Le passage « La navigation part après le démontage de la fiche
  (`window.setTimeout`) » de la première version de cette note était donc faux pour les deux gestes qui enregistrent.
- **Réserve 2 retenue.** Le describe S33 de `tests/unit-web/mandat-suites-v2.test.ts` ne faisait que chercher des chaînes dans le source. Les
  deux règles de `closeEditor` sont sorties en fonctions pures (`myWorkReturnOf`, `closesToMyWork`) et essayées par leur résultat (autre
  projet, sans `returnTo`, sans élément, autre écran ; autre fiche, création, retour consommé, aucune fiche). Il reste deux **gardes de source**,
  nommées comme telles (portée, pas comportement) : `openItem` de « Mon travail » pose `returnTo` et aucune sortie d'étape n'en pose ;
  `closeEditor` appelle les deux règles et la page ne nomme le retour nulle part ailleurs. **Limite écrite** : le rendu unit-web est statique
  (sans DOM) ; l'enchaînement à l'écran (fiche retirée puis navigation, une seule question, consommation du retour) n'est prouvé que par l'e2e.

## Changements visibles (justifiés, testés)

| Avant | Après | Pourquoi |
|---|---|---|
| Onglet « Charge », compte qui ne lit que ce projet : une liste unique « en retard ou sans date » (« charge partagée non lue »). | Les deux listes séparées, comme pour le propriétaire. | EXT-C-a ; suite ouverte de la vague 2. |
| L'onglet lisait la charge partagée de tout le portefeuille en cas de mélange. | Il ne la lit jamais. | Choix de la session (à confirmer) ; la marque vient de la réponse du projet. |
| Liste unique : « … (charge partagée non lue) … ». | Liste unique (marques incohérentes seulement) : « Les éléments en retard ne sont pas distingués ici : … ». | La phrase ne dépend plus d'une autre lecture. |
| « Jalons à surveiller » : projet, responsable, raison, date. | Plus une ligne « dans 3 jours de travail » (ou « en retard de 2 jours de travail »…). | EXT-F-3 ; même mots que le centre « Rappels ». |
| PDF du dossier, mode individuel : mention « ses montants ne sont pas montrés ici ». | Tableau du rapprochement figé, avec ses montants. | EXT-D4 ; D-289 Q4 (V1 = un poste seul). |
| Fiche ouverte depuis « Mon travail », fermée : on restait sur le projet. | Retour à « Mon travail ». | S33 (ergonomie). |

En équipe, le PDF est inchangé (mention seule). Les projets sans retard, les fiches ouvertes depuis un projet et le centre « Rappels » ne changent pas.

## Vérifications exécutées (Linux)

- **Rouge sur la base** (sources de la base dans l'arbre, avant toute modification du produit ; essais nouveaux seulement) :
  - vitest : 17 en échec, 7 réussis sur 24. Les 7 réussis décrivent ce qui ne change pas : aucune marque sans le jour du serveur ;
    `computeSharedWorkload` inchangé ; type de la route (PA-2) ; lecteur qui ne lit que la charge sans date ; PDF de Lou (mention) ; aucun
    `access.status` sans rapprochement ; destination refusée sans aucune lecture ;
  - e2e (`node scripts/build.mjs` puis `mandat-suites-v2.spec.ts`) : 3 en échec sur 3 (Lou sans séparation ; pas de `data-milestone-due` ; PDF
    individuel sans montants).
- **Vert sur la branche** :
  - les 3 fichiers nouveaux : 24 réussis ; avec les 6 fichiers attribués mis à jour : 87 réussis sur 9 fichiers ;
  - `npm run typecheck` : code 0 ; `npm run lint:boundaries` : conforme ; `npm run lint:overlaps` : aucun chevauchement ;
  - non-régression vitest : 134 fichiers (charge, portefeuille, ressources, temps, guide 06, `cal-rappels-*`, `a4-rappels*`, `reminder*`,
    `mandat-f-*`, `pil-mon-travail*`, `ux-mon-travail*`, `bao22-*`, `mandat-extd*`, `export-chemin-dossier`, `changements-report-budget*`,
    `tl1b*`, `raid-rappels`, `t7-rappels*`…) : 1603 réussis, 0 échec (2 échecs attendus et 7 sautés, inchangés) ; puis 56 fichiers qui lisent
    `ProjectPage`, `MyWorkPage`, `my-work/data`, le contrat `finance`, `export-pdf` ou `reminders-model`, plus `migrations-frozen` et
    `onglets-projet-garde` : 1009 réussis, 0 échec ;
  - non-régression e2e (produit reconstruit) : 27 fichiers, **56 réussis, 0 échec** : `mandat-suites-v2`, `mandat-l4-1b-charge-retard`,
    `bao4-*` (6), `mandat-ext-c-dette`, `mandat-l4-2-simulation`, `portfolio`, `bao5-ressources`, `finance`, `cal-charge-*` (2), `mandat-f-*` (3),
    `mandat-s33-*` (2), `pil-mon-travail`, `ux-mon-travail-liste`, `a4-rappels`, `tl1b-rappels-cartes`, `mandat-extd`, `bao22-dossier`,
    `changements-report-budget`.
- **Reprise (après relecture)** : étape e2e « Enregistrer et fermer » rouge sur `7845f31c9` (l.176), puis verte ; unit-web S33 rouge (3
  échecs : règles pures absentes) puis vert (12 sur 12) ; `npm run typecheck` code 0 ; `npm run lint:boundaries` conforme ;
  `npm run lint:overlaps` aucun chevauchement ; vitest : 26 fichiers (les 3 nouveaux et les 23 qui lisent `ProjectPage`, `MyWorkPage` ou
  `leave-guard`) : 313 réussis, 0 échec ; e2e (produit reconstruit) : `mandat-suites-v2`, `aud-8-menu-garde-sortie`, `mandat-s33-clavier`,
  `mandat-s33-petit-ecran`, `pil-mon-travail`, `ux-garde-sortie`, `ux-mon-travail-liste`, `a5b-fiche-supprimee` : **13 réussis, 0 échec**.
- **Parcours d'écran** (e2e `mandat-suites-v2.spec.ts`) :
  1. « Charge » : Migration (10 j, fin en janvier 2020) sous « En retard, à replanifier », Bilan et Recette sous « sans date » ; Lou (lecture de
     ce seul projet) voit la même chose, « dont 10 j en retard » pour Claire, rien de « Confidentiel » (autre projet), **zéro refus** inscrit.
  2. « Mon travail » : « Réception du lot 1 » (J-7) dit « en retard de N jours de travail », « Visite du chantier » (J+1) un libellé en jours de
     travail ; clic sur la ligne → fiche ; Échap → « Mon travail » ; saisie dans le titre, Échap → « Quitter sans enregistrer ? » ; Échap la
     referme (saisie gardée, toujours sur le projet) ; « Abandonner les modifications » → « Mon travail », sans seconde question, titre inchangé ;
     fiche « Visite du chantier », passage au sous-élément « Préparer la visite » (section « Découpage »), Échap → reste sur le projet ; fiche
     ouverte depuis « Projets » (projet, « Historique ») → reste sur le projet ; un nouveau passage par « Mon travail » ramène encore.
     Ajouté à la reprise : saisie, Échap, « Enregistrer et fermer » → « Mon travail », sans seconde question, titre relu par `items.get` et
     visible dans l'encart ; saisie, bouton « Enregistrer » → même retour, titre relu.
  3. PDF (lu par `pdfjs-dist`) : mode individuel → « Rapprochement figé le … par Rita » et 98 765 €, 150 000 €, 1 234 € ; équipe (administrateur)
     → « ses montants ne sont pas montrés ici », aucun montant du budget ; Lou (projet et éléments, sans budget) → la mention seule, aucun refus.
- **Accès limité** : Lou (charge, PDF) ; lecteur partiel (intégration : marques sur « Ancien » et « Sans date » qu'il lit, rien de « Vieux reste »
  ni de Paul ; lecteur de la seule charge sans date : aucune marque) ; administrateur en équipe (mention seule) ; compte sans jours de travail
  (unit-web : `watchDue` en jours du calendrier, « dans 2 jours ») ; prédécesseur illisible : inchangé (`computeMilestoneWatch`, essais x-f2 verts).
- **Pannes** : marques incohérentes (manquantes, en trop, sans retard rendu : liste unique, unit-web) ; `workcal.get` en échec (jours du
  calendrier, note de l'encart : `mandat-f-jalons` vert, `watchDue` sans compte) ; destination refusée sans `access.status` (intégration, et
  `bao22-dossier-pdf` l.210-218 vert) ; dossier sans rapprochement (aucun `access.status`) ; saisie non enregistrée puis Échap (e2e).
- **Mutations** (toutes rouges, puis restaurées ; `git status` propre après chaque série) :
  - MA1 marque omise (unit + intégration : 4 échecs) ; MA2 marque sur tout le non planifié (7) ; MA3 garde de somme retirée (unit-web : 4) ;
    MA4 charge partagée relue par l'onglet (unit-web : 8) ;
  - MB1 libellé non rendu (e2e) ; MB2 mot du calendrier changé (unit, unit-web, `cal-rappels-*` : 4) ; MB3 seconde copie dans le centre de
    rappels (garde de source : 1) ;
  - MC1 montants toujours imprimés (intégration : 2) ; MC2 mode lu avant la destination (intégration et `bao22-dossier-pdf` : 4) ; MC3 mode lu
    sans rapprochement (intégration : 1) ;
  - MD1 `returnTo` non posé (unit-web et e2e) ; MD2 retour pour toute fiche (unit-web et e2e : passage à une autre fiche) ; MD3 navigation
    immédiate (e2e : « Quitter sans enregistrer ? » posée deux fois ; la garde de source unit-web qui la voyait a été retirée à la reprise).
  - À la reprise : MD2b `closesToMyWork` sans comparer l'élément (unit-web : 1) ; MD4 `myWorkReturnOf` sans comparer le projet (unit-web : 1) ;
    MD5 `closesToMyWork` vrai pour une fiche de création (unit-web : 1) ; ME1 navigation immédiate dans `closeEditor` au lieu de l'effet (e2e
    rouge l.165 : seconde question après « Abandonner ») ; l'ancienne version (`window.setTimeout`) est elle-même rouge sur l'étape
    « Enregistrer et fermer » (l.176). Toutes restaurées, `git diff` vérifié après chacune.

## Choix de la session, à confirmer

- Marque seulement sur `unscheduled` ; la règle de somme de l'écran est gardée (défense contre une réponse incohérente).
- L'onglet « Charge » ne lit plus jamais la charge partagée du portefeuille (la capacité partagée, information R-12, reste lue comme avant).
- Libellé de l'échéance à part, après la ligne du jalon ; sans jours de travail lus, les jours du calendrier, avec la note existante.
- `dueLabel` et `lineDueLabel` déplacées dans le noyau, puis réexportées par le centre de rappels (mêmes mots, mêmes essais).
- Montants au PDF seulement en mode individuel (D-289 Q4) ; en équipe, la mention seule, même pour un lecteur de tout le budget.
- Retour seulement pour la fiche ouverte depuis « Mon travail », consommé à la première fermeture ; focus ordinaire de l'écran au retour ; le
  mode (« Ce qui me concerne » / « Tous mes projets ») n'est pas repris ; `returnTo` limité à `'my-work'` ; une sortie d'étape n'a pas de retour.

## Interaction sans fichier commun

`computeSharedWorkload` (moteur de l4-3) consomme les contributions non planifiées : sortie inchangée (essai unit). La coordination rejoue l4-2 et
l4-3 après les deux intégrations (`mandat-l4-2-simulation` e2e vert ici).

## Pour la coordination

- **`docs/CONTRACTS.md` § 8** (ligne à ajouter) : « 2026-12-07 | `src/core/contracts/api/finance.ts` (`WorkloadContribution.late?: true`) (chantier
  MANDAT-AUTONOMIE, vague 3, tranche suites-v2 ; UC-18 ; D-288) | **Marque « en retard » par élément** dans `WorkloadSummary.unscheduled` de
  `finance.workload` seulement (jamais dans une contribution de période ; absente sinon), même règle que `WorkloadResource.late` (somme par
  ressource), recalculée pour un lecteur partiel ; l'onglet « Charge » ne lit plus `portfolio.workload`. Additif ; pas de table ni de migration ;
  `SharedContribution` inchangée. » La ligne l4-1 du 2026-12-07 qui dit « la liste `WorkloadSummary.unscheduled` de `finance.workload` garde sa
  forme exacte » est désormais complétée par celle-ci.
- **SUIVI.md, « Vague 2 : suites ouvertes »** : les quatre suites (onglet Charge, PDF du dossier, fiche ouverte depuis « Mon travail », « dans N
  jours de travail ») sont traitées par cette tranche.
- **Registre** : `src/core/reminders/due-label.ts` (transfert CAL.rappels-jours vers suites-v2, CH-332).

### Phrases du guide pour la coordination

- Guide `docs/guide/04-projets-vues.md`, § « Mon travail : « À faire cette semaine » », à la fin du paragraphe « L'encart **Jalons à surveiller** … »
  (l.1703-1706), ajouter :

  > Chaque ligne dit aussi l’échéance en toutes lettres, comme le centre « Rappels » : « dans 3 jours de travail », « demain », « au prochain
  > jour de travail », « en retard de 2 jours de travail »… Ce sont les jours de travail de la personne responsable du jalon, sinon ceux de
  > l’équipe ; si votre compte ne les lit pas, l’échéance est comptée en jours du calendrier, et l’encart le dit.

- Même guide, même paragraphe, puis :

  > Une fiche ouverte depuis « Mon travail » (une ligne d’un encart, la liste complète ou un panneau) vous y ramène quand vous la fermez ; si
  > des modifications ne sont pas enregistrées, « Quitter sans enregistrer ? » est posée une seule fois. Si vous passez de cette fiche à une autre, ou si vous ouvrez une fiche depuis le projet, vous restez sur le projet. Une fin
  > d’étape ouvre « Étapes et jalons » du projet, sans retour.

## Limites et à qualifier

- Retour à « Mon travail » : la consommation du retour à la première fermeture et l'ordre « fiche retirée puis navigation » ne sont prouvés
  qu'en e2e (le rendu unit-web est statique) ; les règles de décision, elles, sont essayées comme fonctions pures.

- Windows (échelle 125 et 150 %), lecteur d'écran réel, essai humain des trois profils : non faits (Q12).
- PDF en équipe : la mention seule tant qu'EQUIPE-DROITS (en pause) ne réserve pas le rapprochement aux lecteurs de tout le budget.
- Le libellé de « Visite du chantier » (J+1) dépend du jour où l'e2e tourne : l'essai accepte les quatre libellés en jours de travail possibles ;
  la table exacte des libellés est vérifiée par l'essai unit.
