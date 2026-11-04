# Étude — méthodes de programme et de portefeuille (MSP, MoP)

Chantier `SM-37-STUDIO-ETUDE-PROGRAMME` · lot SM-37 du plan (`docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`) · 2026-11-04.
**Étude seule : aucun fichier de `src/` ni de `tests/` n'est touché.** Tête relue : `6ee4723413fe3dc64b03aa66295e412a5af88a1b` (`claude/scr-integration`).

Légende : **[V]** relevé vérifié à cette tête (fichier:ligne relu) · **[H]** hypothèse · **[P]** proposition · **[O]** point ouvert · **[D]** décision confirmée du propriétaire.

## 0. Ce que le propriétaire a décidé, et ce qui ne l'est pas

- **[D]** D-139 (Q-DSI) : les dix méthodes de référence comprennent « 9 MSP (gestion des programmes multiprojets) » et « 10 MoP (arbitrage et pilotage des portefeuilles) ». D-139 les dit « à construire, … demandant un niveau programme et portefeuille à vérifier dans le produit » (lecture d'ORCH, à confirmer).
- **[D]** D-145 : contenu rédigé avec nos mots, guide cité, aucun texte repris ; marques selon Q-STU-1.
- **[D]** `docs/PRODUCT_VISION.md:17` : le « Responsable de portefeuille » « suit plusieurs projets, dépendances, capacité et arbitrages ».
- **Non décidé** : la forme (méthode de niveau projet ou nouveau niveau) — objet de cette étude. SM-38 (construction) reste conditionnel.

## 1. Les guides cités (titre, édition) — et ce que cette étude n'en dit pas

- **Managing Successful Programmes (MSP), 5e édition, 2020**, AXELOS / TSO. [V web, 2026-11-04 : page AXELOS « Managing Successful Programmes – why a new edition? », fiche libraire ISBN 9780113316786.] Cela confirme l'hypothèse « 2020 probable » du plan.
- **Management of Portfolios (MoP)** : la page PeopleCert annonce une famille « MoP 4 » ; **année et éditeur de la 4e édition non confirmés** (la recherche n'a trouvé que l'édition 2011, TSO, ISBN 9780113312948). **[O]**
- **Aucun guide n'a été lu** : aucun n'est dans le dépôt, aucune page d'éditeur n'a été ouverte au-delà des fiches ci-dessus. Cette étude **n'invente aucune règle de MSP ni de MoP** : ce qu'elle appelle « manque » vient de la liste du propriétaire et du plan (D-139, SM-37), pas du contenu des guides. Avant SM-38, la personne qui rédigera la méthode devra lire les guides et les décrire avec nos mots, guide cité (D-145). **[O]**

> **Colonne « Pour » du tableau (b)** [H] : l'étiquette MSP ou MoP d'un manque vient de la liste du propriétaire et du plan (D-139, SM-37), pas du contenu des guides, non lus ; « tranches », « gouvernance », « segments », « scénarios » sont les mots du plan, sans définition tirée d'un guide.

## 2. Réponse aux trois questions

### (a) Une méthode de niveau programme ou portefeuille se porte-t-elle par le mécanisme actuel ?

**Réponse : en partie — comme un projet qui parle d'autres projets, pas comme un niveau au-dessus des projets.**

- **[V]** `MethodDefinition` décrit un projet : champs de fiche, types d'objets, flux, phases, jalons, rôles, vues, tableau de bord, clôture, blocs de modules (`src/core/contracts/method.ts:486-516`). Un projet est créé avec une `methodKey` (`entities.ts:121-153`).
- **[V]** Ce qu'une méthode **peut** déjà porter : des types d'objets avec champs, dont **champs calculés par formule** (`method.ts:62-81`), le trait « décision » (`method.ts:268`) — les traits « risque », « jalon », « coût » y sont marqués « réservé » aux modules (`method.ts:269-272`), donc moins sûrs pour ce besoin —, des phases avec jalon de sortie (`method.ts:394-411`), un jalon de clôture du projet (`closure`, `method.ts:509`).
- **[V]** Ce qui relie déjà des projets : des liens `depends_on` entre objets de projets différents (`entities.ts:527` `CROSS_PROJECT_LINK_KINDS = ['depends_on']` ; refus de tout autre genre entre projets, `backend/modules/core/links.ts:131`) ; ils sont lus, avec conflits, dans le portefeuille (genre `depends_on`, `core/portfolio/dependencies.ts:15` ; arête marquée `crossProject`, `:123`).
- **Conséquence [H]** : on peut livrer une méthode « MSP » ou « MoP » comme **un projet de pilotage** dont les objets (bénéfice, tranche, candidat, décision…) ont leurs flux et leurs règles, et qui dépend d'objets des projets suivis. Ce qu'elle ne peut pas faire est détaillé en (b).

### (b) Que manque-t-il ? (chaque manque relu à la tête)

| # | Manque | Preuve à la tête [V] | Pour |
|---|---|---|---|
| M1 | **Objet « programme » / « portefeuille »** | Aucun. Un seul « portefeuille » implicite = tous les projets de l'espace, sans regroupement (`backend/modules/portfolio/index.ts:1-25`). | MSP, MoP |
| M2 | **Rattachement projet ↔ programme** | `Project` n'a ni parent, ni groupe, ni programme (`entities.ts:121-153`). `portfolio.overview` ne prend que `today` et `includeClosed` (`core/contracts/api/portfolio.ts:315`) : on ne peut pas demander « les projets du programme X ». `PortfolioProjectRow` n'a aucun champ de regroupement (`api/portfolio.ts:102-123`). | MSP, MoP |
| M3 | **Dépendance projet à projet** | Les dépendances relient des **objets** (`dependencies.ts:15`, `:123`), pas des projets ; une méthode ne peut pas désigner un objet d'un autre projet par un champ : `reference` = « objet du même projet » (`method.ts:50`). | MSP |
| M4 | **Bénéfices (suivis sur plusieurs projets)** | Aucun objet ni indicateur « bénéfice » dans `src/` ; seul existe un champ de fiche « Bénéfices attendus », texte libre, dans une méthode fournie (`core/methods/library/etapes-1.0.0.ts:23`), non agrégé entre projets (recherche `git grep` à la tête). Les indicateurs du portefeuille : phase, jalon, avancement, retards, blocages, décisions, risques, budget, conflits de dépendances (`api/portfolio.ts:102-123`). | MSP |
| M5 | **Tranches** (lots de projets livrés ensemble) | Les phases sont celles **d'un** projet (`method.ts:394-411`) ; rien ne regroupe des projets en tranche. | MSP |
| M6 | **Cohérence entre projets** (calendrier, livrables, ressources vus ensemble) | Seule la charge est sommée entre projets, par ressource et par unité (`core/portfolio/workload.ts:1-9`) ; les conflits de dépendances sont signalés (`dependencies.ts`). Pas de contrôle de cohérence de programme. | MSP |
| M7 | **Gouvernance de programme** (instances, rôles propres) | Rôles de projet (`method.ts:375-380`), droits par projet ; aucun rôle « de programme » ; la lecture d'un compte se décide projet par projet (filtre `filterPortfolioOverview`, `backend/modules/access/service.ts:1863`). | MSP |
| M8 | **Score de priorisation** | Aucune priorisation calculée ; seulement six filtres de signaux sur les lignes (`renderer/features/portfolio/IndicatorsPanel.tsx:40-65`, tableau `:51`). | MoP |
| M9 | **Arbitrage tracé** (qui a choisi quoi, quand, pourquoi, entre quels projets) | Il existe des décisions **par projet** (trait `decision`, `method.ts:268` ; indicateur `pendingDecisions`). Aucune décision qui porte sur un ensemble de projets. | MoP |
| M10 | **Segments / catégories de portefeuille** | Aucun regroupement (M1, M2). | MoP |
| M11 | **Enveloppe** (budget global réparti) | Le budget est calculé par projet (`api/portfolio.ts:85-94`) et l'« Enveloppe budgétaire » est un champ de fiche de chaque projet (`core/finance/recommended.ts:12`, `contracts/api/finance.ts:38`) : aucune enveloppe globale ; seule table du module : capacités partagées (`portfolio/migrations.ts:10-19`). | MoP |
| M12 | **Scénarios** (comparer des choix de portefeuille) | Rien. | MoP |
| M13 | **Revue périodique du portefeuille** | Rien ; seul un tableau recalculé à la lecture (`portfolio/index.ts:1-5`). | MoP |

**Précédent utile [V]** : un objet **propre à l'espace**, répliqué entre postes, tracé à l'historique, existe déjà : la table `portfolio_capacities` (`portfolio/index.ts:43` `replicatedTables`, `:45` `tableScopes … kind: 'workspace'`; écriture atomique tracée `portfolio/service.ts:737-790`). Un objet « programme » aurait donc un modèle à suivre, sans inventer une architecture.

**Point de contrôle [V]** : « rien dans les branches non intégrées » est confirmé. J’ai parcouru les 388 branches distantes (dont `origin/main`) : aucune ligne ajoutée par rapport à la tête n'introduit un identifiant de programme, de groupe de projets, de bénéfice ni de score de portefeuille dans `src/` ou `docs/`. Le registre ne contient aucune fonction « programme » (le module `portfolio` reste à F, clos, suites à COORD : `REGISTRE_RESPONSABILITES.md:63`).

**Écarts relevés par rapport au plan [V]** : `entities.ts:121-147` du plan est aujourd'hui `:121-153` (le type a gagné `handedBack`) ; `dependencies.ts:16` est `:15`. Sens inchangé.

### (c) Quelle forme proposer ?

**[P] Deux temps, le second seulement si le propriétaire le décide.**

1. **Temps 1 — niveau projet, limites écrites** (livrable dans SM-38, sans nouveau code de noyau) : « MSP (inspirée de … ) » et « MoP (inspirée de … ) » sont des méthodes ordinaires, appliquées à **un projet de pilotage** (« le projet du programme », « le projet du portefeuille »). Voir §4.
2. **Temps 2 — nouveau niveau** (lot dédié, ORCH, jamais dans SM-38) : un **objet « programme »** de portée espace (modèle `portfolio_capacities`), avec la liste de ses projets, une vue du portefeuille regroupée, et — pour MoP — les objets d'arbitrage. Voir §5.

**Recommandation [P]** : faire le temps 1 d'abord, car il rend déjà service, ne casse rien et donne au propriétaire quelque chose à essayer ; ne décider le temps 2 qu'après cet essai. **Pour MoP en particulier, le temps 1 est probablement plus faible que pour MSP** [H] (D-139 dit « arbitrage et pilotage des portefeuilles » ; or M2 et M8 à M12 manquent justement à l'arbitrage entre projets) : la limite doit être dite en toutes lettres à l'écran.

## 3. Ce que le propriétaire aurait à décider (en mots simples)

Question 1 — **Un programme, est-ce un projet comme les autres ou un nouvel objet ?**
Exemple : « Dématérialisation des courriers » regroupe trois projets : scanner les courriers, former les agents, brancher le logiciel.
- *Option A (projet comme les autres, à essayer d'abord sur un vrai programme)* : on crée un quatrième projet « Dématérialisation (programme) » ; on y note les bénéfices attendus et les grandes étapes. Pour dire qu'une étape du programme attend la fin d'une tâche du projet « Scanner les courriers », on relie ces deux éléments un par un. **Limite** : l'outil ne sait pas que les trois projets « appartiennent » au programme ; il n'affiche pas « programme : 2 projets sur 3 en retard », il faut le dire soi-même.
- *Option B (nouvel objet « programme »)* : on crée « Dématérialisation », on y range les trois projets, et l'outil calcule seul le retard, le budget et la charge du programme. **Coût** : un vrai développement (45 à 85 $ [H] pour l'objet et la vue groupée, §5) et plus risqué : il faut décider qui voit le programme quand on ne voit qu'un de ses projets, comment il suit un projet prêté à un collègue, et qu'il reste dans les sauvegardes.
- **Recommandation** : A d'abord, B plus tard si l'essai montre que le regroupement manque vraiment.

Question 2 — **Pour le portefeuille, accepte-t-on une version réduite ?**
Exemple : dix idées de projets se disputent une enveloppe, c'est-à-dire une somme globale à répartir, par exemple 200 000 €. Dans l'option A, on crée un projet « Choix des projets 2027 » où chaque idée est une fiche avec une note qui se calcule d'après des critères que vous fixez (par exemple gain pour les agents, coût, urgence) ; les décisions (« on retient celle-ci, on reporte celle-là, pour telle raison ») sont inscrites et datées. **Limite** : les fiches sont des descriptions, pas les vrais projets ; si une idée devient un projet, il faut le lier à la main ; l'outil ne répartit pas l'enveloppe tout seul et ne compare pas deux hypothèses de choix côte à côte.
- Question posée : une telle version réduite, clairement annoncée comme telle à l'écran, vous convient-elle pour une première livraison (SM-38 : 30 à 70 $ [H]) ?

Question 3 — **Qui voit quoi ?** Aujourd'hui les droits se règlent projet par projet. Dans l'option A, une personne qui lit le projet du programme ne voit pas pour autant les projets rattachés (et inversement). Est-ce acceptable, ou voulez-vous qu'un programme donne accès à ses projets ? (Cette seconde réponse impose l'option B.)

Question 4 — **Faut-il des guides en main ?** La rédaction « avec nos mots » suppose de lire le guide MSP (5e édition, 2020) et le guide MoP (édition à confirmer). Les avez-vous (papier ou numérique) ou faut-il les faire acheter ? À défaut, la méthode ne reprend que le vocabulaire public (titre, grandes parties) et le dit.

## 4. Ce que l'on peut livrer tout de suite, sans nouveau niveau

**[P]** Deux méthodes de référence de niveau projet, rédigées avec nos mots, guide cité :

- **« Programme (inspirée de MSP®) »** : le projet du programme. Types d'objets [H, à fixer par SM-38 après lecture du guide] : bénéfice (champs : indicateur, valeur attendue, échéance, responsable ; flux : identifié → planifié → atteint), tranche, risque de programme, décision ; phases pour les grandes étapes ; jalons de revue. Liens `depends_on` vers des objets des projets suivis (déjà permis, `links.ts:131`), lus dans « Dépendances » du portefeuille (`dependencies.ts:123`).
- **« Portefeuille (inspirée de MoP® ) »** : le projet du portefeuille. Types : candidat (champs critères + **note calculée par formule**, `method.ts:62-81`), arbitrage (trait `decision`), segment (liste de choix), revue périodique (type d'objet avec date) ; budget global dans le module Finance de ce projet, comme pour tout projet.

**Ce que l'on perdrait [V/H]** : rattachement automatique des projets (M2) ; remontée des indicateurs du programme (retards, budget, risques de ses projets) ; vue du portefeuille regroupée par programme ou par segment ; référence directe d'un candidat vers un vrai projet (un champ `reference` ne vise que le même projet, `method.ts:50`) ; répartition automatique de l'enveloppe ; scénarios ; droits « par programme » (M7). Aucune de ces pertes n'est contournable sans le temps 2.

**Interaction avec SAFe [V]** : le plan renvoie à SM-37 le niveau programme de SAFe (`STUDIO_IMPLEMENTATION_PLAN.md`, section SM-36) ; la conclusion est la même : SAFe reste niveau projet et équipes d'équipes, son programme suit le sort du temps 2.

## 5. Ce que contiendrait le temps 2 (nouveau niveau) — coût et risques

**[H, à confirmer par un lot dédié ORCH]** — estimations indicatives, non mesurées.

| Brique | Contenu | Coût [H] |
|---|---|---|
| Objet programme | table de portée espace (modèle `portfolio_capacities`), table projet↔programme, migration, historique, replication, sauvegarde | 25 à 45 $ |
| Lecture groupée | `portfolio.overview` avec filtre programme, totaux par programme, droits | 20 à 40 $ |
| Objets MoP (score, arbitrage, enveloppe, scénarios, revue) | contrat + écran ; recouvre le temps 1 | 40 à 80 $ |
| Méthodes MSP et MoP au-dessus | réécriture des méthodes du temps 1 | 15 à 30 $ |

**Risques [H]** : (1) droits et masquage — chaque lecture du portefeuille passe par le contrôle d'accès projet par projet (`access/service.ts:1863`) ; un objet qui couvre plusieurs projets doit répondre à « qui peut le lire » ; (2) synchronisation entre postes et prêt de projet (F3D) : un projet prêté ou copié appartient-il encore au programme ? ; (3) migration figée de la nouvelle table (règle `corr-migrations-figees`) ; (4) fichiers de `core/**` en file : conflit avec SM-04 à SM-26 (ARB-R-04) ; (5) risque de faire croire que l'outil « applique MSP » : la méthode est une aide rédigée avec nos mots, jamais une validation officielle.

## 6. Points ouverts [O]

1. Édition et année de MoP (4e ?) non confirmées ; aucun des deux guides n'a été lu (§1).
2. Les contenus des types d'objets du temps 1 (§4) sont des hypothèses : ils dépendent de la lecture des guides par le rédacteur de SM-38.
3. Réponses du propriétaire aux questions 1 à 4 (§3).
4. Un `reference` inter-projets (champ de méthode visant un objet d'un autre projet) serait une extension plus légère que l'objet programme (M3) ; non chiffrée ; relèverait du contrat de méthode (SM-13), seul responsable du contrat.
5. UC : aucun UC « programme » ; UC-21 relu (`docs/USE_CASES.md:39`) ne couvre que le suivi des projets ; si le temps 2 est décidé, UC à créer par ORCH.

## 7. Preuves de l'étude

- `git diff --stat origin/claude/scr-integration -- src tests` : vide (voir fiche, journal).
- `npm run -s lint:overlaps` : voir fiche, journal.
- Relecture indépendante : voir fiche, journal.
