# Relance 1 de la tranche suites-libelles (moment C, CH-366)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-suites-libelles` (tête `530276d55`).
Verdict : **prête avec corrections**, aucun point bloquant. Points 1, 2, 6 et 7 faits ; 3, 4 et 5 partiels (le statut « partiel » de la
note est juste). Parties hors attribution déclarées et acceptées ; aucun `.css` ; trois recopies légères seulement.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/suites-libelles.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu), tout `tests/unit/`, et les e2e
dont une capture montre une fiche du RAID ou de la Recette (`grep -l` sur `x-q`, `bao14` et voisins : la section « Éléments reliés »
y apparaît désormais).

**Extensions d'attribution (CH-366)** :
- `src/renderer/features/documents/create-deliverable-steps.ts` : la reprise d'une copie prête (l. 101-103) seulement (R1) ;
- `src/renderer/features/projects/ProjectPage.tsx` : le rendu de `<ItemEditor …>` (l. 399-409), propriété `onShowDecisions` seulement (R4) ;
- `src/backend/modules/portfolio/service.ts` : l. 604-621 (phrase des éditions non lues) seulement, sans changer de contrat (R5).

## R1. Copie prête du PV reprise pour une autre version de méthode (C1, passage P-5)

Chemin lu dans le code : P1 en « Méthode par phases » 1.3.0 (sans type « Réserve »), P2 neuf en 1.4.0. Sur P2, « Créer ce livrable »
prépare la copie (`reserves_suivies` → type `reserve`). Sur P1, le même geste reprend cette copie publiée (même clé ;
`create-deliverable-steps.ts:101-103`, `template-serving.ts:14-19`) : tableau vide, « Type « reserve » absent de la méthode
builtin.phases 1.3.0 » (`sources.ts:691-696`) et le bandeau « Correspondances à revoir » (`sources.ts:342-353`). Avant la tranche :
tableau à remplir, sans bandeau. Sens inverse : si P1 a préparé la copie le premier, les projets 1.4.0 gardent le tableau à remplir.
- Ne reprends une copie prête que si ses correspondances valent pour la version de méthode du projet (`validateBindings` sans erreur) ;
  sinon arrêt nommé, **sans écriture**, qui dit quoi faire par un geste qui existe (par exemple relier la liste dans **Modèles de
  documents**). Le choix « version 2 du modèle » (`isCopyOf` accepte `generique.pv_mep vN`) suit la même règle.
- Essai qui fige les deux sens (rouge d'abord sur ta tête) ; mutation « contrôle retiré » : rouge.
- Note (changements visibles, limites) : les deux sens.

## R2. Repli de l'alias (m4)

Si une colonne du type réserve ne se relie pas, le geste s'arrête (`library-deliverables.ts:381-384`) là où il aboutissait avec le
tableau à remplir. Replie sur le tableau à remplir quand l'alias ne relie pas toutes les colonnes (rien d'arrêté) ; essai. Écris dans
la note que l'alias passe avant une liaison par le nom (cas d'une méthode du Studio qui aurait un type « Réserves suivies »).

## R3. Décision de clôture (C3, choix de la coordination)

`phases.overview` exclut les décisions sans étape (`phases.ts:524`) ; la section ne lit que cette vue (`ItemEditor.tsx:147`) : une
décision de clôture n'apparaît jamais, méthode avec ou sans étapes, et `RELATED_CLOSURE_HINT` ne sert que dans l'essai de la fonction
pure. Choix retenu : lis aussi `projects.closureOverview` (appel existant, `ClosurePanel.tsx:140`) quand une réserve est en jeu, sous
les mêmes droits ; essai d'intégration ou unit-web qui montre une décision de clôture reliée. Si cette lecture demande un fichier hors
de ton attribution, arrête-toi sur ce point : corrige la note et retire l'aide de clôture, et dis-le.

## R4. Lien vers l'historique des décisions (passage P-2)

Dans `ProjectPage.tsx`, rendu de `<ItemEditor …>` : `onShowDecisions={() => afterLeaveGuards(() => { closeEditor(); goTab('phases'); })}`
(noms existants, `ProjectPage.tsx:140`, `:258`). Pour une décision de clôture (seulement si R3 est fait) : un paramètre à
`onShowDecisions` qui mène à l'onglet où la clôture se décide. e2e : clic → « Étapes et jalons », `.decision-history` visible.

## R5. Portefeuille : le service dit quand les éditions n'ont pas pu être lues (passage P-3, m3)

`portfolio/service.ts` l. 604-621 : port absent, décision en échec, annexe illisible → une phrase dans `rules` (aucun champ de
contrat). Si le service peut aussi dire le cas des droits sans toucher à `access/service.ts`, fais-le et retire la seconde règle de
l'écran (`IndicatorsPanel.tsx`) ; sinon garde la règle de l'écran et écris pourquoi. Une panne de lecture des droits dit « n'ont pas pu
être vérifiées ». Essai d'intégration.

## R6. Essai « bon projet » (C7)

Dans `tests/integration/mandat-suites-libelles-pv.test.ts`, un second projet avec une réserve : elle n'apparaît pas dans le PV du premier.

## R7. Note (C2, C4, C5, m5, m6)

- Retire P-4 et la limite l. 211 : `GenerateDialog.tsx:187-191` sépare déjà les sections à rédiger (`6ee797201`).
- l. 11-13 : « deux d'entre eux » puis trois points cités ; l. 32 et l. 54 : nombres du Journal à mettre d'accord.
- P-2 : à jour après R3 et R4.
- « Éléments reliés » apparaît aussi sur les fiches du RAID et de la Recette : dans « Changements visibles ».
- Équipe : génération du PV refusée à un compte qui ne lit pas les réserves ; l'essai « réserve Bloquante dans le rapport d'un point »
  (A8) reste ouvert.
- **P-1** (action, responsable, échéance par les liens `relates`) : la coordination l'inscrit comme tranche à venir, liée à
  Q-L2.3-c (contenu minimal du PV), encore ouverte. Ne le fais pas.

## R8. Phrases des guides

- **Guide 07** (attribué au besoin) : pose-la directement, après « …« Non applicable », avec l’explication. » (l. 49) : « En équipe,
  si votre compte ne lit pas les points d’avancement d’un projet, une phrase sous les synthèses le dit : les éditions diffusées de ses
  points restent alors comptées dans l’« Avancement global » et dans l’avancement de ce projet. » (à ajuster après R5).
- **Guide 05** (tenu par s21-options) et **guide 08** (tenu par doc-i) : texte et place exacts dans ta note, pour la coordination.
  Guide 05 : la phrase sur le PV dit, après R1, ce qui se passe quand le modèle était déjà prêt pour une autre version de la méthode ;
  la phrase « Éléments reliés » dit ce que R3 a donné. Guide 08 : « Pour la faire viser, cliquez **Clore le circuit** (ou **Retirer le
  circuit**), puis ouvrez un circuit sur la nouvelle version. » ; à la suite de « …à part des valeurs vraiment absentes » : « ; la
  notification de **Générer** et le Journal du document les comptent aussi à part (« 2 valeurs absentes signalées, 13 sections à
  rédiger ») » ; et l'exception du PV de mise en production (réserves du projet, action et responsable pas encore, modèle repris selon R1).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
