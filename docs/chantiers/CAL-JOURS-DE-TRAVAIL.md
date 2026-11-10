# CAL-JOURS-DE-TRAVAIL : compter partout en jours de travail (jours de l'équipe, jours et absences de chaque personne, jours fériés et fermetures) ; règle « dans N jours ou moins » en jours de travail

- **Branche** : un lot par branche, chacun lançable et intégrable seul (CAL-l, D-185 : `claude/cal-l-suites`) :
  - `claude/cal-a-domaine`, `claude/cal-b-contrat`, `claude/cal-c-personnes`, `claude/cal-d-echeances`, `claude/cal-e-rappels` ;
  - `claude/cal-f-gestes`, `claude/cal-g-charge`, `claude/cal-h-planning`, `claude/cal-i-pret-jours`, `claude/cal-j-pret-echeance`.
  - Départ : la tête réelle de `claude/scr-integration`. **Cite le SHA exact à l'étape 0** (`git rev-parse HEAD`).
  - Tête relevée à la rédaction et à la correction : `81a2546e`. La consigne citait `a3896d90`, mais les deux commits suivants ne touchent que `docs/DECISIONS.md` (D-133) et `docs/studio/MISSION_STUDIO.md`, aucun fichier `src/`.
- **Identifiant de chantier** : `CAL-JOURS-DE-TRAVAIL`. `ownerId()` (`scripts/controle/overlaps-lib.mjs:89-96`, [LU]) ne prend pour lettre de chantier qu'une lettre seule, éventuellement suivie d'un tiret : « CAL-… » n'est donc pas rapproché du chantier C. À relire à l'étape 0.
- **UC** : aucun UC de `docs/USE_CASES.md` ne parle aujourd'hui de calendrier de travail, d'absences ou de jours ouvrés (relevé documentaire, fichier lu en entier) : c'est la Demande 2. UC touchés, à ne dire « couverts » que quand l'essai passe :
  - **directement** : UC-15 (retards, rappels), UC-16 (planning, Kanban, règles d'échéance), UC-18 (charge, capacité), UC-21 (charge partagée) ;
  - **par un compte de jours** : UC-19 (écarts des références) ;
  - **par le stockage et les droits** : UC-36 (qui écrit, qui voit), UC-37 (trace), UC-42 (synchronisation, fichier du projet), UC-03 (sauvegarde).
  - **Non touchés par ce chantier** : UC-09 et UC-20 (la durée indicative d'une phase reste en jours calendaires, R-11 et D-133), UC-11 (formules déjà écrites inchangées ; des formules en jours de travail relèvent du Studio, voir « Points ouverts hors du chantier »), UC-29 (la préparation de réunion à 14 jours est une fenêtre d'écran ; proposition incluse dans Q3).
- **Décision** : **D-132 (1) et (2), confirmées par le propriétaire le 2026-11-03** (`docs/DECISIONS.md:140`). Voir « Décisions confirmées ».
- **Estimation** : **170 à 300 $ [H] au total, probablement basse**. C'est une hypothèse non calibrée.
  - Repères : D1A environ 13,9 $ ; D2A environ 17,3 $ ; T12c, 12 à 22 $ [H] pour 42 fichiers et +2 500 lignes (`git diff --stat HEAD...origin/claude/t12c-echeances`).
  - Chaque part comprend la preuve exécutée.
  - Réponse 4 à Q2 : il faut ajouter un lot du chantier K, d'environ 40 à 80 $ [H]. Réponse 3 à Q3 : 30 à 50 $ [H] de moins tant que l'accord manque.
- **État** :
  - fiche écrite le 2026-11-03 (conception en lecture seule, workflow d'ORCH), puis corrigée le même jour d'après trois relectures adversariales : vérité du code ; règles métier et droits ; découpage et chevauchements ;
  - **non lancée, absente du registre** : aucune ligne, aucune branche. `git log --all --grep` ne trouve que `a3896d90`, le commit qui inscrit D-132 ;
  - **Q1 à Q3 sont posées au propriétaire le 2026-11-03** ;
  - Q6, Q7 et Q8 sont à poser juste après, parce qu'elles bloquent CAL-b. Q4 et Q5 seront posées avant les lots qu'elles bloquent.

## Réponses du propriétaire (2026-11-03, D-136) — elles priment sur tout le reste de la fiche

Toutes les réponses suivent la recommandation de la fiche ; là où la fiche écrit « en attente de la question Qn », lire la réponse ci-dessous.

- **Q1, jours de qui** : « La personne, sinon l'équipe » — les jours de la personne écrite comme responsable ; sinon (personne non nommée ou jours non renseignés) ceux de l'équipe ; la charge avec les jours de la personne chargée ; les fermetures de l'équipe valent pour tous sauf jour noté travaillé ; l'écran dit quels jours ont servi.
- **Q2, absences** : « Claire + l'admin, copie à l'équipe » — la personne et l'administrateur écrivent ; Journal « qui a changé les jours de qui », sans les dates ; dates copiées sur tous les postes de l'équipe ; **exception à D-60 (14) et D-114 accordée par le propriétaire** pour ces seules dates ; jamais de motif.
- **Q3, départ** : « Lundi à vendredi d'office » — chaque nombre passe en jours de travail lot par lot, avec une phrase à l'écran pendant la transition ; restent en jours du calendrier : les dates, les filtres de période, la préparation de réunion, les durées de phase et formules des méthodes publiées, les durées de sécurité ; le passé et le Journal ne sont jamais recalculés.
- **Q4, retards et boutons** : réponse (a) — « en retard » commence le lendemain de l'échéance comme aujourd'hui ; « en retard de N jours » en jours de travail (sans nombre avant le premier jour travaillé) ; un bouton « dans N jours » ajoute N jours de travail après aujourd'hui ; une date n'est jamais déplacée, l'écran dit « tombe un jour non travaillé ».
- **Q5, projet prêté** : réponse (a) — les jours de l'équipe et les absences des personnes nommées voyagent dans le fichier, dates seules, en lecture seule chez l'emprunteur, montrés dans « Voir ce qui voyage » avant le prêt.
- **Q6, ce qu'on note** : réponse (a) — matin et après-midi, rythme d'une ou deux semaines ancré sur un lundi, « ne travaille pas » sans motif ; une demi-journée compte 1 pour une alerte et 0,5 pour la charge ; la capacité est réduite des jours non travaillés, et l'écran le dit.
- **Q7, jours fériés** : réponse (a) — fériés légaux de métropole calculés sans internet et proposés d'office (liste revérifiée à la source avant livraison), retirables pour une année, case « Alsace-Moselle » ; outre-mer et jours propres à la main.
- **Q8, jours de l'équipe** : réponse (a) — l'administrateur seul les change ; tout le monde les voit ; chaque changement au Journal avec les dates.


## Réponses du propriétaire (2026-11-09, D-183) — elles priment aussi

Questions posées par ORCH après le bilan du chantier (D-182) ; choix du propriétaire parmi les propositions, mot pour mot :

1. **Cadence des répétitions (F2)** : « Ajouter « jours de travail » » — à la création d'une répétition, on choisit « tous les N jours » ou « tous les N jours de travail » ; les répétitions existantes gardent leur façon de compter (rien ne bouge dans le passé).
2. **Jours d'une personne au planning (limite (h), D-179)** : « Garder tel quel » — il faut déjà le droit de modifier le projet pour nommer un responsable ; la limite reste écrite dans le guide.
3. **Charge partagée d'un projet emprunté (I5, D-180)** : « Jours portés aussi » — le portefeuille compte le projet emprunté comme son onglet Charge, avec les jours portés par le prêt.
4. **Mots du calendrier de départ** : « « hors fériés » partout » — partout : « lundi à vendredi hors fériés, jours de départ » ; aucun calcul ne change.


## Réponses du propriétaire (2026-11-09, D-184) — questions du lot CAL-l, elles priment aussi

1. **QL-1, jours d'une cadence « tous les N jours de travail »** : « Responsable, sinon l'équipe » — les jours de la personne responsable de la carte créée, sinon ceux de l'équipe ; pour un projet emprunté, les jours portés par le prêt.
2. **QL-2, correction après coup des jours** (exemple posé : carte « tous les 5 jours de travail » depuis le lundi 3 août, cartes du 3 et du 10 faites, fermeture du mercredi 5 ajoutée le 12) ; réponse mot pour mot : « Si c'est une fermeture ponctuel on change rien si c'est une fermeture récurrente on continue depuis le 10 août on suite la recommandation » — rien du passé ne change ; la série continue depuis la dernière carte faite (le 17 août dans l'exemple).
3. **QL-3, changer la façon de compter d'une répétition existante** : « Oui, à partir d'aujourd'hui » — on peut basculer une répétition existante ; les prochaines dates comptent avec la nouvelle façon, à partir de la dernière carte faite. (Précise D-183 (1) : une répétition existante garde sa façon de compter tant qu'on ne la change pas par ce geste.)
4. **QL-4, compte qui ne lit pas les jours de la personne** : « Il ne la crée pas, il le dit » — l'écran ne calcule ni ne crée la carte, et dit qu'un compte qui lit ces jours la créera.
5. **QL-5, capacité dans le portefeuille pour un projet emprunté** : « Jours de mon espace » — la capacité d'une personne reste celle de l'espace ; seule la charge du projet emprunté prend les jours portés ; l'écran le dit.
6. **QL-6, phrases qui nomment déjà les fériés** : « Non, elles sont déjà claires » — seules les étiquettes courtes « lundi à vendredi, jours de départ » deviennent « lundi à vendredi hors fériés, jours de départ » ; les anciennes lignes du Journal restent telles qu'écrites.

## Décisions confirmées (elles priment sur tout le reste de la fiche)

- **D-132 (1)**, règle « dans N jours » : elle se déclenche à N jours **ou moins**, comptés **en jours de travail**.
  - Compte confirmé : les jours de travail qui restent, **le jour même et le jour d'échéance compris**. Exemple : lundi à vendredi, échéance le lundi 10, « 3 jours » → jeudi 6.
  - « N jours ou moins » : une règle n'est jamais manquée un jour où l'application est fermée.
- **D-132 (2)**, mot pour mot : « Partout dans le produit on compte que les jours de travails et chaque membre du projet n'a pas forcément les même jours de travail, vacance etc... tout doit pouvoir être renseigné afin d'avoir un suivi le plus réel possible ». Avant : « il faut avoir un espace pour définir nos jour de travail du coup afin d'avoir les vrai dates ».
- **D-132 (3), (4) et (5)** :
  - (3) sur un projet prêté, une règle d'échéance attend le retour du projet, puis « elle agit quand le projet revient » ;
  - (4) la copie de l'emprunteur passe en lecture seule après « Rendre le projet » (chantier F3D, fiche à écrire par ORCH) ;
  - (5) la pause des règles est levée (correction de T12c, fiche à écrire par ORCH).
- **Ce qui encadre ce chantier** :
  - D-131 : une seule fois par carte et par échéance, à l'ouverture de l'application, rien quand elle est fermée.
  - D-112 (7) : une règle ne change jamais l'échéance ni le responsable. Aucun lot ne **déplace** une date.
  - D-66 et D-69 : le Kanban est facultatif ; ses nombres ne changent jamais les nombres du projet. Un changement de `compute.ts`, `cockpit.ts` ou `workload.ts` se justifie par D-132, jamais par le Kanban.
  - D-64 : « Archiver » est restaurable ; aucune suppression définitive.
  - D-60 (14) et D-114 : un compte à lecture partielle n'apprend rien d'un objet qu'il ne lit pas. D-114 traite comme une fuite une donnée copiée sur un poste qui ne la lit pas.
  - D-61 (1) : un relais à la fois, pas de fusion. D-61 (3) : toute modification est identifiable par la personne qui l'a faite, et l'historique est conservé.
  - D-60 (1), énoncé pour le Kanban : « sur deux postes, le dernier écrit au point l'emporte jusqu'à F1 ». C'est la règle actuelle de convergence de l'espace.
  - D-62 : essai Windows à la toute fin.
  - D-121 : le droit est lu, puis l'appel est fait par `decisionFor` et `callFor`.
  - D-133, `docs/ARCHITECTURE_GUARDRAILS.md:17` (« Une publication ne modifie pas silencieusement les projets existants ») et `docs/USE_CASES.md:24` (UC-11 : « Les mêmes données produisent un résultat reproductible ») : les versions publiées d'une méthode sont immuables.
  - D-18 et R-11 : les dates de jalons sont facultatives et seulement suggérées ; la durée indicative d'une phase est « en jours calendaires » (`src/core/contracts/method.ts:403-407`). D-18 et UC-18 : aucun seuil de charge imposé.
  - CLAUDE.md : aucune dépendance obligatoire au réseau ; licences évaluées avant adoption.

## Questions au propriétaire

Les réponses s'inscrivent dans `docs/DECISIONS.md` au prochain numéro libre (D-134 à cette tête, à relever par ORCH). **Tant qu'une question n'a pas de réponse, la fiche écrit « en attente de la question Qn » et le lot qu'elle bloque ne part pas.** Huit questions au total : trois posées maintenant, cinq de second rang.

| Q | En une phrase | Recommandation (proposition, non décidée) | Bloque |
|---|---|---|---|
| Q1 | On compte avec les jours de travail de qui ? | La personne nommée, sinon l'équipe ; les fermetures de l'équipe valent aussi pour elle | CAL-b (forme), CAL-c, CAL-d, CAL-e, CAL-g, CAL-h |
| Q2 | Qui écrit les jours d'une personne, qui les reçoit ? | La personne et l'administrateur, copie à toute l'équipe (exception à D-60 (14) et D-114 à accorder) | CAL-b (portée), CAL-c, CAL-g, CAL-h (grisé par personne), CAL-i |
| Q3 | De quels jours part-on, et qu'est-ce qui reste en jours du calendrier ? | Lundi à vendredi d'office ; les nombres changent lot par lot, avec une phrase à l'écran | CAL-b (départ), CAL-d à CAL-j |
| Q4 | Retards et boutons : comment compter ? | « En retard » inchangé (oui ou non) ; nombre en jours de travail ; bouton = N jours de travail après aujourd'hui | CAL-e, CAL-f, CAL-j |
| Q5 | Projet prêté : les jours voyagent-ils ? | Oui, dates seules, en lecture seule, montrés avant le prêt | CAL-i, CAL-j |
| Q6 | Que note-t-on des jours d'une personne ? | Matin et après-midi, rythme d'une ou deux semaines, aucun motif, capacité réduite | CAL-b (forme), CAL-c, CAL-g |
| Q7 | Jours fériés proposés d'office ? | Ceux de la loi (métropole), après vérification, retirables ; case « Alsace-Moselle » | CAL-b |
| Q8 | Qui change les jours de toute l'équipe, qui les voit ? | L'administrateur seul ; tout le monde les voit | CAL-b, CAL-d (écran) |

### Q1 : pour compter les jours qui restent avant une échéance, on prend les jours de travail de qui ? (posée le 2026-11-03)

Cela vaut pour les cartes du tableau et pour les éléments du projet (livrables, actions). Exemple : la carte « Commander les licences » a pour responsable Claire, une échéance le lundi 10 août 2026 et une règle « 3 jours ». Claire ne travaille pas le vendredi.

1. **La personne nommée, sinon l'équipe (recommandé)**.
   - Règles et rappels : on prend les jours de la personne écrite dans « Responsable ». L'alerte de Claire part le mercredi 5.
   - Charge : on prend les jours de la personne chargée.
   - Sans personne, ou pour un nom dont les jours ne sont pas renseignés (un prestataire) : les jours de l'équipe, soit le jeudi 6 en lundi-vendredi.
   - Ce qui ne nomme personne (un prêt, les références) compte avec les jours de l'équipe.
   - Les jours fermés de toute l'équipe valent aussi pour Claire, sauf si elle note qu'elle travaille ce jour-là. Avec une équipe fermée le jeudi 6, l'alerte de Claire part le mardi 4 (mardi, mercredi et lundi comptent).
   - Le nom doit être écrit comme dans ses jours, et l'écran dit quels jours ont servi. Le tableau et le projet suivent la même règle, chacun avec ses propres nombres (D-69).
   - Coût : moyen, environ 6 à 10 $ [H], compris dans CAL-b et CAL-c.
2. **Toujours les jours de l'équipe**. La carte de Claire alerte le jeudi 6. Les jours de chacun ne servent qu'à sa charge. Coût : faible, environ 6 à 10 $ [H] de moins ; moins « réel ».
3. **Les jours propres à chaque projet**. Chaque projet a son propre réglage ; les jours des personnes ne changent que la charge ; ces jours voyagent avec un projet prêté. Coût : moyen, mais **le découpage change** : CAL-b passe en portée projet avec un réglage dans le projet, CAL-i est absorbé, CAL-c se réduit à la charge et Q8 devient « qui change les jours d'un projet ». Fiche à réécrire par ORCH.

Pourquoi c'est bloquant (relevé, gardé hors du texte montré au propriétaire) :
- le responsable est un **nom libre**, pas forcément un compte (`src/core/contracts/method.ts:49`, `src/renderer/components/people-context.tsx:4-5`) ;
- une carte n'a **qu'un** responsable (`method.ts:288`, `src/core/domain/card-groups.ts:72-88`) ;
- la charge ne compte pas par le responsable, mais par le champ « ressource » de chaque type (`src/core/finance/workload.ts:2-3`, [LU]) ; un élément peut porter plusieurs champs personne (`src/core/access/designation.ts:1-3`, [LU]) ;
- le prêt ne désigne aucune personne : son échéance est calculée « d'après le jour du poste qui lit » (`src/core/domain/project-relay.ts:168`, [LU]) ;
- **jamais les jours de la personne qui ouvre l'application pour une règle qui écrit** : le tour des règles se fait sur le poste qui ouvre en premier (`rules-due.ts`, branche T12c), si bien que le résultat changerait selon qui ouvre.
- [HYPOTHÈSE, non proposée] pour les seuls rappels affichés à l'écran (`project-relay.ts:168`, D-60 (2) « réglage par poste »), compter avec les jours de la personne qui regarde serait possible. Mais deux personnes verraient alors deux nombres pour la même carte. Le propriétaire peut le demander en réponse libre.

### Q2 : qui écrit les jours de travail et les absences d'une personne, et qui les reçoit sur son ordinateur ? (posée le 2026-11-03)

Exemple : Claire note qu'elle ne travaille pas du 10 au 14 août ; Paul dirige un projet où Claire a des cartes ; Sophie ne lit qu'un autre projet.

1. **Claire et l'administrateur, copie à toute l'équipe (recommandé)**.
   - Qui écrit : Claire écrit les siens. L'administrateur peut écrire ceux de tout le monde, avec ou sans compte (par exemple un arrêt maladie que Claire ne peut pas noter). Personne d'autre.
   - Journal : il dit qui a changé les jours de qui, sans les dates.
   - Les dates sont copiées sur les postes de toute l'équipe : les alertes partent partout le même jour.
   - **Ce qui se verra** :
     - jours grisés sur la ligne de Claire au planning, pour ceux qui lisent ce planning (CAL-h) ;
     - capacité de la semaine réduite sur la charge, selon Q6 (CAL-g) ;
     - Paul devinera l'absence de Claire ;
     - Sophie aura ces dates sur son disque sans les voir à l'écran. C'est **une exception à D-60 (14) et D-114, accordée par ce choix**.
   - Une date retirée reste gardée, marquée retirée, sur tous les postes (D-64).
   - Ce qui part avec un projet prêté se décide à Q5.
   - Coût : moyen, CAL-c 25 à 45 $ [H].
2. **Comme 1, et aussi son responsable N+1**.
   - Le N+1 inscrit dans les comptes (`managerId`, `src/core/access/sharing.ts:77-100`, [LU]) peut aussi écrire ses jours, avec une trace au Journal.
   - C'est une règle de sécurité neuve. Une personne sans compte n'a pas de N+1.
   - Coût : 4 à 8 $ [H] de plus.
3. **Chacun les siens, rien ne sort**.
   - Les dates restent sur les postes du compte de Claire, et l'administrateur écrit pour un nom sans compte. Rien ne fuit.
   - Mais le poste de Paul compte sans le congé de Claire : l'alerte d'une même carte part un jour différent selon le poste. L'échéance, elle, ne change pas.
   - Coût : comparable à 1.
4. **Diffusion nouvelle, équipe proche**.
   - Les dates ne vont qu'à Claire, à l'administrateur, à son N+1 et aux lecteurs d'un projet où elle a une carte.
   - Il faut changer le cœur de la synchronisation (`types.ts`, `scopes.ts`, `authority.ts`, `reduced.ts`, `realign.ts`) : c'est un **lot neuf de K** (moment B, fiche d'ORCH).
   - CAL-c, CAL-g et CAL-i sont suspendus jusqu'à son intégration, puis redécoupés ; CAL-b ne crée que la table de l'équipe.
   - C'est fragile, parce que les cartes portent des noms.
   - Coût : élevé, 40 à 80 $ [H] de plus.

Pourquoi c'est bloquant :
- une absence est une donnée personnelle ;
- une copie au seul compte concerné existe (portée `account`, `src/backend/modules/types.ts:402-404`, [LU]), mais alors chaque poste compte autrement ;
- **aucun historique à portée de compte n'existe** : les événements ont une portée projet (`src/backend/modules/core/index.ts:56`, [LU]) et un événement sans projet est remis à tous [VÉRIFIÉ]. D'où « sans les dates » au Journal ;
- le motif d'une absence (congé, formation…) est demandé à Q6 ; en attendant, on ne note que « ne travaille pas ce jour-là » ;
- en espace individuel, une seule personne écrit tout.

### Q3 : de quels jours part-on, et qu'est-ce qui reste compté en jours du calendrier ? (posée le 2026-11-03)

D-132 (2) dit déjà « partout » : il reste à fixer le point de départ et la frontière. Relevé (sonde exécutée) : une charge de 10 du vendredi 7 au lundi 10 août est aujourd'hui répartie 7,5 et 2,5, week-end compté ; la règle « 3 jours » d'une carte due le lundi 10 part le vendredi 7.

1. **Lundi à vendredi d'office (recommandé)**.
   - Dès la mise à jour, l'équipe part du lundi au vendredi, modifiable.
   - **Chaque nombre passe en jours de travail quand son lot arrive** : d'abord la règle (jeudi 6), puis les rappels, les boutons et les références ; la charge et le prêt en dernier (5 et 5 au lieu de 7,5 et 2,5).
   - Pendant ce temps, une phrase à l'écran dit quels nombres sont encore en jours du calendrier.
   - **Restent en jours du calendrier** :
     - les dates elles-mêmes ;
     - les filtres « dans les 7 jours », « cette semaine », « ce mois », les réunions de la semaine, et la préparation de réunion (14 jours) ;
     - les durées de phase et les formules déjà écrites dans une méthode publiée (D-133 ; des versions en jours de travail pourront venir avec le Studio) ;
     - les durées de sécurité.
   - Un changement de jours ne vaut que pour la suite : le passé et le Journal ne sont jamais recalculés.
   - Jours fériés : question à part (Q7), après vérification de la liste officielle.
   - Coût : élevé, 170 à 300 $ [H] en plusieurs lots.
2. **Sept jours sur sept tant que rien n'est réglé**. Même frontière. Presque rien ne change avant un réglage, **sauf la règle « dans N jours »**, qui compte désormais le jour même : elle part aujourd'hui le vendredi 7, ensuite le samedi 8, et le jeudi 6 une fois lundi-vendredi réglé. Coût : le même.
3. **Lundi à vendredi, la charge plus tard**. Comme 1 pour les règles, les rappels et les boutons. La charge et les écarts des références ne seront construits en jours de travail qu'après un nouvel accord du propriétaire. Coût : 30 à 50 $ [H] de moins tant que l'accord manque.

Pourquoi c'est bloquant : sont en jeu les jours de départ (CAL-b) et tous les lots qui changent un nombre. Les nombres du projet concernés sont :
- la charge (`src/core/finance/workload.ts:55-70`) ;
- les références (`src/core/domain/baselines.ts:41,75`) ;
- les messages (`src/core/communications/context.ts:59-65`).

« En retard, oui ou non » (`cockpit.ts:128-132`) et le compte du retard sont posés à Q4. La date suggérée des jalons (`phases.ts:118-122`) ne change pas : la durée est une donnée de méthode en jours calendaires (`method.ts:403-407`).

### Q4 à Q8 (second rang, à poser par ORCH avant le lot qu'elles bloquent ; Q6 à Q8 dès les réponses à Q1 à Q3)

- **Q4. Retards et boutons** (en-tête « Retards »). Exemple : carte due le samedi 8 août, équipe du lundi au vendredi ; prêt à rendre le vendredi 7, vu le lundi 10 ; bouton « échéance dans 3 jours » appuyé le mercredi 5.
  - (a) **Recommandé** :
    - « en retard » commence le lendemain de l'échéance, comme aujourd'hui (dimanche 9). Le nombre de retards du tableau de bord ne change pas, et le tableau de bord ne lit pas le calendrier ;
    - « en retard de N jours » compte les jours de travail passés depuis l'échéance, aujourd'hui compris : le lundi 10, « en retard de 1 jour ». Avant le premier jour travaillé (dimanche 9), on affiche « en retard » sans nombre ;
    - un bouton « dans 3 jours » ajoute 3 jours de travail après aujourd'hui : mercredi 5 → lundi 10 ;
    - la date n'est jamais déplacée, et l'écran dit « tombe un jour non travaillé ».
  - (b) Comme (a), mais « en retard » seulement après le premier jour travaillé qui suit (mardi 11). Le nombre de retards du tableau de bord et du portefeuille change, et ils doivent lire le calendrier : +6 à 10 $ [H].
  - (c) Comme (a), mais le bouton suit le compte de la règle, jour même compris : mercredi 5 → vendredi 7.
  - (d) Comme (a), plus un avertissement à la saisie d'une échéance un jour non travaillé, qui ne bloque rien : +2 à 4 $ [H].
  - Proposition valable pour toutes les réponses : une répétition déjà créée garde son rythme, sinon une carte pourrait être créée deux fois ou manquer (identifiant d'exécution tiré de la date : `automations/service.ts:398`). Les nouvelles répétitions peuvent compter en jours de travail ; « toutes les semaines » et « tous les mois » gardent le même jour.
- **Q5. Projet prêté** (en-tête « Projet prêté »). Exemple : Paul prête « Déménagement » à Marie ; le 26 décembre est fermé chez Paul et ouvert chez Marie ; Claire, nommée sur des cartes, ne travaille pas du 10 au 14 août.
  - (a) **Recommandé** : les jours qui servent au projet voyagent dans le fichier :
    - jours de l'équipe de Paul, et jours non travaillés des personnes nommées sur ses cartes ;
    - dates seules, en lecture seule chez Marie, montrées dans « Voir ce qui voyage » avant le prêt ;
    - Marie compte alors comme Paul, y compris pour l'échéance du prêt ;
    - conséquence à dire : le fichier est rangé dans le dossier partagé, signé mais pas chiffré (`projectfile/signature.ts:4-5`, [LU]). Toute personne qui a accès au dossier peut lire ces dates, et elles restent dans la copie de Marie après le retour (D-132 (4)).
  - (b) Seuls les jours de l'équipe voyagent, jamais les absences : Marie compte comme Paul, sauf pour les cartes de Claire.
  - (c) Rien ne voyage : Marie compte avec ses propres jours. CAL-i disparaît : 15 à 28 $ [H] de moins.
  - Avec Q2 (3) ou (4), seules (b) et (c) restent possibles.
- **Q6. Ce qu'on note des jours d'une personne** (en-tête « Personnes »). Exemple : Marie ne travaille pas le mercredi après-midi ; Paul est à 80 %, un mercredi sur deux ; Claire a une capacité de 5 jours par semaine et ne travaille pas 2 jours cette semaine.
  - (a) **Recommandé** :
    - on note le matin et l'après-midi, et un rythme d'une ou de deux semaines, ancré sur un lundi (jamais sur la parité des semaines ISO : 2026 et 2032 ont 53 semaines) ;
    - on note seulement « ne travaille pas », sans motif ;
    - une demi-journée travaillée compte 1 pour une alerte, 0,5 pour la charge ;
    - la capacité saisie reste celle d'une période pleine, et le produit la réduit des jours non travaillés (Claire : 3 cette semaine), en le disant à l'écran.
  - (b) Comme (a), en journées entières seulement : 2 à 4 $ [H] de moins.
  - (c) Comme (a), avec en plus un motif au choix (congé, formation, temps partiel), copié comme les dates (Q2). C'est une donnée personnelle de plus : +3 à 5 $ [H].
  - (d) Comme (a), mais la capacité saisie ne change pas : les jours non travaillés ne changent que les dates.
- **Q7. Jours fériés** (en-tête « Fériés »). Exemple : avec l'Ascension du jeudi 6 mai 2027, une échéance le lundi 10 et « 3 jours », l'alerte part le mercredi 5 ; sans le férié, le jeudi 6 (vérifié par sonde).
  - (a) **Recommandé**, après relecture de la liste à la source (Demande 7) :
    - les fériés de la loi (métropole) sont calculés sur l'ordinateur, sans internet, et proposés d'office ;
    - on peut en retirer un pour une année (lundi de Pentecôte travaillé) ;
    - une case « Alsace-Moselle » ajoute le 26 décembre et le Vendredi saint ;
    - l'outre-mer et les jours propres se saisissent à la main.
  - (b) Aucun férié d'office, tout se saisit à la main : 3 à 6 $ [H] de moins.
  - (c) Comme (a), sans la case Alsace-Moselle.
- **Q8. Jours de toute l'équipe : qui les change, qui les voit** (en-tête « Jours équipe »). Exemple : l'équipe ferme le vendredi 24 décembre ; ce réglage change les alertes et la charge de tous les projets.
  - (a) **Recommandé** : l'administrateur seul les change. Tout le monde les voit, même un compte limité à un projet, puisqu'ils ne disent rien de personnel. Chaque changement est inscrit au Journal avec les dates.
  - (b) Comme les capacités partagées aujourd'hui : tout Responsable de projet de l'espace peut aussi les changer (`catalog.ts:427`, `presets.ts:34-38`, [LU]).
  - (c) L'administrateur les change, mais un compte limité à un projet ne les voit pas. Son poste compte alors en lundi-vendredi et le dit ; ses alertes peuvent partir un autre jour.

### Propositions dérivées de D-132, à ratifier par ORCH (Demande 11)

Ce ne sont pas des questions. ORCH les dit au propriétaire, et les pose s'il y voit un choix.

- **PD-1 (CAL-d)**. Pour une échéance posée un jour non travaillé, ce jour ne compte pas (compte de D-132 (1)) : mercredi 3, jeudi 2, vendredi 1, samedi 0 [VÉRIFIÉ par sonde].
- **PD-2 (CAL-d)**. La règle « dans N jours » agit dès que le compte vaut N **ou moins** : y compris 0 (échéance un jour non travaillé), et après l'échéance tant qu'elle n'a jamais agi pour cette échéance (marque `dueFireKey`).
  - Base : D-132 (1) « une règle n'est jamais manquée un jour où l'application est fermée » et D-132 (3) « elle agit quand le projet revient ».
  - Borne proposée : la règle existait déjà avant l'échéance (`created_at`, `rules/migrations.ts:23`, branche T12c). Une règle créée aujourd'hui n'agit donc pas sur les cartes déjà en retard.
  - Conséquence à dire : elle peut agir au même tour que « dépassée ».
- **PD-3**. Avec ce compte, « dans 1 jour » n'agit que le jour d'échéance s'il est travaillé, comme « aujourd'hui », et « dans N jours » agit aussi le jour d'échéance. Faut-il garder N = 1 (`RULE_DUE_DAYS_MIN`, `automation-rules.ts:41`, branche) ou commencer à 2 ? Question au propriétaire si ORCH ne tranche pas.
- **PD-4**. Un poste qui ne peut pas lire les jours de travail n'agit pas et le dit (précédent T12c : « la règle n'agit pas, au lieu de deviner », `rules-due.ts:74`, branche).
- **PD-5**. Une seule règle de comparaison des noms pour tout le chantier, décidée par ORCH avec Q1. Proposition : retirer les espaces de bord (règle de `finance/workload.ts:2-3`).

### Points ouverts hors de ce chantier

- **Studio (phase 0, D-133)** : durées de phase et formules en jours de travail. Question à poser avec les documents du Studio : « une formule en jours de travail est recalculée quand, et avec le calendrier de qui ? ».
  - Les formules sont calculées puis enregistrées à l'écriture (`src/backend/modules/core/items.ts:286`, [LU]).
  - Autres appelants : `core/projects.ts:7`, `core/proposals.ts:22`, `domain/migration.ts:8`, `domain/item-decisions.ts:14`, `connectors/spreadsheet.ts:44` [RELEVÉ].
  - Fichiers du Studio : `src/core/studio/expression-editing.ts`, `condition-builder.ts` [RELEVÉ].

## Constats relus (fichier:ligne ; rouvre-les avant de coder, ces fichiers bougent)

Légende :
- **[LU]** : relu par le rédacteur ou le correcteur sur `81a2546e` ou sur la branche citée ;
- **[RELEVÉ]** : lu par un relevé ou une relecture du workflow, non relu ici ;
- **[VÉRIFIÉ]** : sonde exécutée (esbuild puis node) sur les sources réelles, hors du dépôt, `git status` vide après ;
- **[SUPPOSÉ]** : déduction.

1. **Rien n'existe** pour les jours de travail, les absences, les jours fériés ou les fermetures :
   - [RELEVÉ] `git grep` dans `src/` sur la tête et sur les 129 branches non intégrées ;
   - homonyme à éviter : « Pendant votre absence » du prêt (`src/renderer/features/sharing/AbsenceSummary.tsx`, `ProjectFileAbsence`). Pas de « absence » dans les noms neufs ; à l'écran, « jours non travaillés ».
2. **Tous les comptes sont des écarts de jours civils** [LU] :
   - `src/core/domain/dates.ts:21-34` (`dayNumber`, `addDays`, en UTC) ; `toIsoDate` (`:13-18`) est la seule fonction qui lit l'heure locale ;
   - aucune fonction commune de différence de jours : il en existe des copies, dont `communications/context.ts:48-51` [LU] et `project-relay.ts:139-143` [RELEVÉ].
3. **T12c (`origin/claude/t12c-echeances`, non intégrée)** [LU] :
   - `automation-rules.ts:353-355` `daysUntil` civil ; `:359-366` `dueMatches`, avec `dueIn` = `d >= 1 && d <= t.days` ; `:41-42` N de 1 à 30 ; `:45-46` `RULE_TODAY_SKEW_DAYS = 1` ; `:373-375` `dueFireKey` = échéance + seuil ;
   - **le serveur refait le contrôle** : `src/backend/modules/rules/service.ts:380` appelle `dueMatches(spec.when, due, day.value)` sans calendrier, et refuse sinon (« Cette carte n'est pas concernée par cette règle ce jour-là ») ;
   - `:371` refuse un jour à plus d'un jour de l'horloge réelle (`isNearDay`) ;
   - `rules-due.ts:65-79` `planDue` reçoit `today` ; `:74` « la règle n'agit pas, au lieu de deviner » ; `:248` `DUE_METHODS` ;
   - `use-due-rules.ts:25` `localDay` = `toIsoDate(new Date())`, horloge injectable (`:37`) ;
   - [VÉRIFIÉ] pour une échéance le lundi 10, « 3 jours » agit d'abord le vendredi 7 et n'agit pas le lundi 10 ;
   - **essais qui contredisent D-132 (1)** [LU] :
     - `tests/unit/t12-echeances-domaine.test.ts:28-34` (« de demain à dans N jours »), `:35-40` (« N = 1 : seulement demain »), `:54-56` (« le jour de la semaine et le fuseau n'y changent rien ») ;
     - `tests/integration/t12-echeances-api.test.ts:36` : la règle « Bientôt » (N = 3) agirait aussi sur la carte due aujourd'hui ;
     - `t12-echeances-api.test.ts:267` : la marque `${TODAY}:in3`, attendue refusée, deviendrait juste.
   - fichiers communs écrits par T12c [LU, `git diff --stat`] : `catalog.ts`, `recovery-fields.ts`, `f3b-garde-inventaire.test.ts`, `migrations-frozen.test.ts`, `t4-sans-effet.test.ts`, `docs/CONTRACTS.md`, `docs/guide/04-projets-vues.md`.
4. **Personnes** :
   - le responsable est un nom libre d'au plus 500 caractères ([LU] `method.ts:49` ; [RELEVÉ] `fields.ts:27-40`) ;
   - **trois règles de comparaison des noms** [LU] : égalité stricte (`access/designation.ts:9-11`) ; espaces de bord retirés (`finance/workload.ts:2-3`) ; sans accents ni casse (`portfolio/workload.ts:47-52`, « pour signaler, jamais pour additionner ») ;
   - il n'y a pas d'annuaire, et le mode individuel n'a pas de comptes ([RELEVÉ] `MembersPage.tsx:291`) ;
   - les comptes sont copiés sur tous les postes (`access/index.ts:147`) ;
   - le N+1 est le `managerId` d'un compte (`access/sharing.ts:77-100`, [LU]).
5. **Réplication et confidentialité** :
   - portées `workspace | project | link | account` ([LU] `backend/modules/types.ts:398-411`) ; le point garde toutes les lignes ;
   - une table sans portée est servie à tous ([RELEVÉ] `checkTableScopes(...).unscoped` n'est lu nulle part) ;
   - une opération dont aucune ligne n'est retrouvée par `id` part à tous ([RELEVÉ] `sync-server/authority.ts:1767`, `sync/scopes.ts:136`) ;
   - les événements d'historique ont une portée projet ([LU] `core/index.ts:56`) ; un événement sans projet est remis à un lecteur partiel [VÉRIFIÉ] ;
   - aucun historique à portée de compte n'existe [LU, même fichier].
6. **Fichier du projet** :
   - défaut latent F1A [LU] : `projectfile/select.ts:56`, puis le test « reprise » (`:65`) passe avant « espace » (`:66`). Une table `account` absente de `PRINCIPLE_EXCLUSIONS` est donc classée `carried` sans être écrite (`:158-159`, `:308`, [VÉRIFIÉ] par sonde) ;
   - [LU] `verify.ts:88-100` : toute différence des listes de migrations donne `schema_differs`. Chaque migration neuve rend un prêt impossible entre un poste à jour et un poste en retard ;
   - [LU] `signature.ts:4-5` : la signature « n'autorise rien et ne chiffre rien ».
7. **Droits** :
   - une méthode sans précision au catalogue n'est accordée qu'à l'Administrateur ([RELEVÉ] `catalog.ts:1-8`, `presets.ts:28-32`) ;
   - [LU] `catalog.ts:416` (`finance.setCapacity`, projet), `:426` (`portfolio.capacities`, lecture précisée), `:427` (`portfolio.setCapacity`, espace) ; `presets.ts:34-38` : le Responsable de projet a l'écriture de nature sur tout l'espace ;
   - [LU] `contracts/api/access.ts:29-33` : `AccessScope` n'a aucune portée « personne ». « Chacun écrit les siens » demande donc un mécanisme neuf, dans la zone de K ;
   - [LU] `tests/unit/access.test.ts:174` : au plus 83 méthodes « toujours permises ».
8. **Frontières des modules** [LU] :
   - `scripts/check-boundaries.mjs:107-112` : un module serveur n'importe que `core` et `types` ;
   - `:24-38` `MODULE_IMPORT_EXCEPTIONS` : exceptions nominatives fichier → fichier, avec les seuls noms permis (fichier de COORD) ;
   - `:94-99` : `features/<a>` n'importe pas `features/<b>`, sauf `projects`. Un crochet rangé dans `features/workdays/` ne serait importable par aucun autre écran.
9. **Calculs refaits ou appelés par le serveur** [LU] :
   - `rules/service.ts:380` (branche) ;
   - `automations/service.ts:398` (`runIdFor` tiré de la date) et `:409` (`isOccurrenceOf` revérifié) ; `automation-limits.ts:32` (`TODAY_SKEW_DAYS = 2`) ;
   - `finance/service.ts:56` (`computeWorkload`) et `portfolio/service.ts:715` (`computeSharedWorkload`) ;
   - `projectfile/relay.ts:72` (`relayDue` dans `listRelays`), `:60` `todayOf`, `:143` et `:396` (`judgeUntil`) ; `core/domain/relay-guard.ts:33` (`relayDue`) ;
   - `core/baselines.ts:8` (`compareBaseline`) ;
   - `meetings/service.ts:450` (`buildPreparation`, inchangé ici).
   - **Les communications ne passent pas par le serveur** : le contexte est construit à l'écran (`src/renderer/features/communications/data.ts:96`, [LU]).
10. **« Aujourd'hui »** :
    - à l'écran, c'est le jour local, à une vingtaine d'endroits [RELEVÉ] ; le domaine reçoit `today` ;
    - **défaut sans lien avec ce chantier** : `todayOf` rend le jour **UTC** alors que son commentaire dit « jour du poste » ([LU] `projectfile/relay.ts:59-62`) ; [VÉRIFIÉ] à Paris, à 00:30 le 2 juillet 2026, il rend le 1er juillet. Voir la Demande 5.
11. **Nombres du projet qui comptent des jours** [LU] :
    - charge au prorata des jours calendaires (`finance/workload.ts:1-6`, `distributeLoad` `:55-70`, texte `:224`), figée par `tests/unit/finance.test.ts:186-191` ;
    - références (`baselines.ts:41,75`) ;
    - messages (`communications/context.ts:59-65`) ;
    - formules (`expressions.ts:59-70`, Studio) ;
    - jalons (`phases.ts:118-122`), dont la durée est « en jours calendaires (décision R-11) » (`method.ts:403-407`).
12. **Repères d'écran et Kanban** :
    - [LU] rappels `core/reminders/compute.ts:15-18` ; prêt `project-relay.ts:169-175` ; bouton `automation-steps.ts:279-283` ; week-end en dur `timeline-scale.ts:123` ; préparation `core/meetings/preparation.ts:13` (`DUE_SOON_DAYS = 14`) et `:106` (« Actions à échéance dans les 14 jours », fenêtre d'écran) ;
    - [LU] `src/renderer/shell/launch-reminder.ts:58` additionne des totaux déjà calculés : il ne compte aucun jour, il est donc retiré de l'inventaire ;
    - [RELEVÉ] `reminders-model.ts:23-28`, `board-cards.ts:86-108`, `automation-dates.ts:63-66`, `automation-repeat.ts:94-96`, `kanban-filter.ts:150-173` ;
    - [LU] 19 fichiers importent `automation-dates`, `automation-repeat` ou `automation-steps`, dont `automation-run.ts:222` (`dueFromToday`) et `automation-open.ts:147` (`dueOfOccurrence`) ;
    - [LU] le calendrier des rappels est lu par `features/reminders/data.ts:139` et `shell/board-reminder.ts:10-12`.
13. **Comparaisons sans compte de jours** [RELEVÉ] : `cockpit.ts:128-132`, `portfolio/indicators.ts:227,397`, `dependencies.ts:81`. Le nombre de retards ne change pas, sauf réponse (b) à Q4.
14. **Jours fériés sans composant** :
    - [VÉRIFIÉ] Pâques (Meeus/Jones/Butcher) contrôlé sur 17 dates connues ;
    - l'Ascension tombe le 1er mai en 2008, et le 8 mai en 2059, 2070, 2081 et 2092 : il faut ranger par date, sans doublon ;
    - [LU] `scripts/licences-lib.mjs:6` : CC-BY-3.0 est absent de `PERMISSIVE`, donc `date-holidays` est écarté. Aucun composant neuf ;
    - liste légale [CONNU, non relue à la source].
15. **Essais et horloge** :
    - [LU] l'horloge du processus principal n'est pas injectable : `src/main/*.ts` ne lit que `PROJECT_OS_DEV_URL`, `PROJECT_OS_USER_DATA`, `PROJECT_OS_FAKE_NOTIFICATION`, `PROJECT_OS_SIMULATE_ACL_FAILURE`, `PROJECT_OS_WORKSPACES_DIR`, `PROJECT_OS_NO_KEYRING` et `POS_APP_VERSION` ;
    - le serveur refuse un jour trop éloigné de sa vraie horloge (`rules/service.ts:371`, `automations/service.ts:401`). **Un e2e à horloge figée sur une date choisie est donc impossible**. `t12-echeances.spec.ts:12-17` part du jour réel pour cette raison (`:31` `page.clock.install()`, `:86` avance d'un jour) : ce n'est pas un défaut ;
    - les essais unitaires passent `today` ; ceux d'intégration injectent `clock: () => new Date(AT)` ;
    - [LU] 33 fichiers e2e appellent `isoToday()` (`tests/e2e/app.ts:143`), par exemple `a4-rappels.spec.ts:41-42` (J-3, J+2), vérifiés à `:79` (« en retard de 3 jours ») et `:81` (« dans 2 jours ») ;
    - [RELEVÉ] `tl1b-rappels-cartes.spec.ts:59-60,95`, `communications.spec.ts:25,53,65`, `f3-relais-projet.spec.ts:103`, `f3b-fin-de-pret.spec.ts:79` ;
    - avec lundi-vendredi d'office, ils deviendraient dépendants du jour de la semaine (précédent D-93) ;
    - [LU] `faketime` est absent du conteneur de rédaction.
16. **Listes que les essais énumèrent à la main** : `access.test.ts:174` (plafond 83) [LU] ; `t8-sans-effet.test.ts:146-157` [LU] (`core/reminders/**` et `core/portfolio/**` n'importent rien de T8, la logique des jours grisés ne vit donc pas dans `timeline-scale.ts`) ; `DUE_METHODS` (`rules-due.ts:248`) ; `f1a-sans-migration.test.ts` et `t12-echeances-ecrans-sources.test.ts` [RELEVÉ].
17. **Chantiers croisés** [LU] :
    - le registre n'a ni F3D ni CAL (`grep`) ;
    - F3C (`origin/claude/f3c-message-inconnu`) ne touche aucun fichier commun de CAL-b (`git diff --stat` : `end-notices.ts`, `contracts/api/projectfile.ts`, écrans `sharing/`, guide 16, essais) ;
    - titulaires actifs :
      - R (CH-40, registre `:1221`) : `core/domain/baselines.ts`, `backend/modules/core/{baselines,phases}.ts`, `finance/service.ts`, `portfolio/service.ts`, `core/portfolio/workload.ts`, `BaselinesTab.tsx` ;
      - K (CH-49, `:1219`) : `backend/modules/meetings/**`, `core/meetings/preparation.ts` ;
      - U (CH-48, `:1220`) : `styles.css`, `components/**`, `navigation.tsx`, `WorkspaceLayout.tsx` ;
      - PIL (`:94`) : passages sur `BaselinesTab`, `WorkloadTab`, `WorkloadPanel` et `access/service.ts` ;
      - SAV (`:93`) : `backend/modules/backup/**` sauf `audit.ts`.

## Inventaire : ce qui compte des jours, et le lot qui s'en charge

| Calcul (fichier:ligne) | Nature | Lot | Change ? |
|---|---|---|---|
| Règle « dans N jours » T12c (`automation-rules.ts:359-366`, `rules/service.ts:380`, branche) | Kanban, écrit une étiquette ou une case | CAL-d | **Oui, exigé par D-132 (1)** |
| Rappels du projet (`compute.ts:16-18`, `reminders-model.ts:23-28`, `reminders/data.ts:139`) | Écran | CAL-e | En attente de Q1, Q3, Q4 |
| Rappels Kanban et cases (`board-cards.ts:86-108`, `board-cards-model.ts`, `board-reminder.ts`) | Kanban | CAL-e | En attente de Q3, Q4 |
| « N jours de retard » des communications (`context.ts:59-65`, construit par `features/communications/data.ts:96`) | **Nombre du projet** (texte sortant) | CAL-e | En attente de Q3, Q4 |
| Boutons, répétitions (`automation-steps.ts:279-283`, `automation-dates.ts:63-66`, `automation-repeat.ts:94-96`, `automations/service.ts:398,409`) | Kanban, **écrit une date** | CAL-f | En attente de Q3, Q4 |
| Charge, prorata, capacité (`finance/workload.ts:55-70`, `portfolio/workload.ts:102`, `finance/service.ts:56`, `portfolio/service.ts:715`, `access/service.ts:1748-1890`) | **Nombre du projet** | CAL-g | En attente de Q1, Q2, Q3, Q6 |
| Week-end grisé (`timeline-scale.ts:123`, `styles.css:300`) | Écran | CAL-h | En attente de Q3 ; Q1 et Q2 pour la ligne d'une personne |
| Écarts des références (`baselines.ts:41,75`, `core/baselines.ts:8`) | **Nombre du projet** | CAL-h | En attente de Q3 (réponse 3 : nouvel accord) |
| Échéance du prêt, « En retard de N jours » (`project-relay.ts:169-175`, `relay-text.ts:27`, `relay-guard.ts:33`, `projectfile/relay.ts:72`) | Écran | CAL-j | En attente de Q3, Q4, Q5 ; après F3D et la Demande 5 |
| Date suggérée des jalons (`phases.ts:118-122`, `method.ts:403-407`) | Donnée de méthode (R-11) | aucun | **Non** : jours calendaires des versions publiées (D-133) ; une durée en jours de travail viendrait du Studio |
| Formules `days_between`, `add_days` (`expressions.ts:59-70`) | **Nombre du projet** | aucun | **Non** (D-133, UC-11) ; nouvelles fonctions : Studio, phase 0 |
| Retards oui ou non (`cockpit.ts:128-132`, `indicators.ts:227,397`, `dependencies.ts:81`) | **Nombre du projet** | aucun | Non, sauf Q4 (b) |
| Fenêtres d'écran : filtre 7 j, semaine, mois, réunions de la semaine, préparation de réunion 14 j (`kanban-filter.ts:150-173`, `preparation.ts:13,106`) | Écran | aucun | Non (proposition incluse dans Q3) |
| Durées techniques et de sécurité (invitations, horloge, conservation, sauvegardes, formats ICS, XLSX, MSPDI) | Technique | aucun | Non (proposition incluse dans Q3) |

## Forme proposée (propositions réversibles, à ratifier par ORCH ; aucune ne tranche une question)

- **Domaine pur, calendrier toujours passé en paramètre.**
  - Ni horloge, ni `Date` local, ni lecture d'un réglage.
  - Primitives : `isWorkday(day, cal)` ; `countWorkdays(from, to, cal)`, bornes comprises ; `workdaysRemaining(today, due, cal)`, le compte de D-132 (1), seul compte décidé ; `addWorkdays(day, n, cal)`.
  - Le choix de la primitive qui sert à chaque nombre se fait dans le lot de ce nombre, après Q4.
- **Contrat partagé, stabilisé dans CAL-b avant tout consommateur** (un seul responsable : ce chantier, lot CAL-b) :
  1. le type complet du résultat de `workcal.get` : jours de l'équipe, liste des personnes (éventuellement vide), calendrier porté par un projet (vide jusqu'à CAL-i), et l'**origine** de chaque jour (personne, équipe, projet, départ) ;
  2. **une seule** fonction pure de résolution, `calendarFor(nom, calendriers)` (`src/core/domain/workcal-resolve.ts`) : personne → projet porté → équipe → jours de départ (Q3). Elle applique une seule règle de comparaison des noms (PD-5) et applique les fermetures de l'équipe à la personne selon Q1. Elle accepte dès CAL-b le calendrier porté par un projet, pour que CAL-i ne retouche pas CAL-d à CAL-h ;
  3. le droit de lecture et d'écriture, selon Q8 (équipe) et Q2 (personnes).
- **Lecture côté serveur : un seul chemin**. Proposition (b) : un lecteur exporté `src/backend/modules/workcal/read.ts`, avec une exception nominative par module consommateur dans `MODULE_IMPORT_EXCEPTIONS` (`check-boundaries.mjs:24-38`, COORD). Chaque lot consommateur ajoute sa ligne, avec passage. Autre voie (a) : ranger les tables dans `backend/modules/core` (zone R ou COORD). Choix d'ORCH (Demande 9).
  - **Le serveur résout lui-même le calendrier d'une carte** et ne fait jamais confiance à un calendrier envoyé par l'écran.
- **Lecture côté écran : un seul crochet**, hors de `features/workdays/`, à l'emplacement fixé par ORCH : `src/renderer/api/` (titulaire à relever) ou `src/renderer/components/` (U, CH-48). Droit lu, puis appel par `decisionFor` et `callFor` (D-121).
- **Forme du calendrier** : rythme de semaine daté, jours fermés de l'équipe, jours non travaillés d'une personne, jours « travaillé quand même », fériés retenus (clés stables : `lundi-pentecote`…). Demi-journées, rythme de deux semaines et motif : **selon Q6**. Liste des fériés : **selon Q7**, après la Demande 7.
- **Bornes.**
  - Un rythme sans aucun jour travaillé est refusé.
  - Le compte se fait par calcul (semaines entières, puis le reste, moins les exceptions), et non jour par jour.
  - Les étapes sont bornées sur le modèle de `STEPS_MAX` (`automation-dates.ts:15`).
  - Années 2000 à 2999 (`RULE_DAY_MIN` et `RULE_DAY_MAX` de T12c) ; hors bornes, aucun férié, et l'écran le dit.
- **Stockage**, module neuf `workcal` :
  - **une seule migration** `workcal.0001_init` dans CAL-b, avec les tables de l'équipe et des personnes (la seconde reste vide jusqu'à CAL-c) ;
  - la table de CAL-i viendra par une seconde migration, avec une limite écrite au guide (prêt refusé entre postes de versions différentes, `verify.ts:88-100`) ;
  - jours de l'équipe en portée `workspace`, captés comme `portfolio_capacities` ; jours des personnes : portée **selon Q2** ;
  - chaque table a un `id` d'une seule colonne ; la portée est déclarée, puisque rien ne refuse un oubli ;
  - retirer un jour = le marquer retiré, restaurable (D-64) ;
  - motif : seulement si Q6 (c).
  - **Journal** : jours de l'équipe avec les dates (rien de personnel) ; jours d'une personne : qui a changé, pour qui, sans les dates (aucun historique à portée de compte, constat 5). Jamais un résumé du type de `portfolio.setCapacity`.
- **Droits** : écriture précisée au catalogue, jamais la règle par défaut. Jours de l'équipe : selon Q8. Jours d'une personne : selon Q2, par un mécanisme « soi-même » décidé par ORCH avec K (Demande 10).
- **Passage lot par lot** (Q3 (1)) : chaque écran dont le nombre n'est pas encore passé dit « compté en jours du calendrier pour l'instant », jusqu'à son lot.

## Décisions d'ORCH avant CAL-b (2026-11-04, D-142 ; réversibles)

- **Demande 9, chemin de lecture** : voie (b). Module neuf `workcal` ; un seul lecteur serveur `src/backend/modules/workcal/read.ts` (chaque lot consommateur ajoutera son exception nominative dans `scripts/check-boundaries.mjs`, avec passage) ; un seul crochet d'écran `src/renderer/api/workcal.ts` (droit lu puis appel par `decisionFor`/`callFor`, D-121). Le serveur résout lui-même le calendrier, sans jamais faire confiance à un calendrier envoyé par l'écran.
- **Demande 6** : sans objet pour CAL-b : D-136 Q2 copie les dates des personnes à toute l'équipe ; les deux tables (équipe, personnes) sont de portée **espace** (comme `portfolio_capacities`), aucune portée `account`.
- **Demande 7, liste des fériés** : `www.legifrance.gouv.fr` n'est pas joignable depuis les sessions (essai d'ORCH le 2026-11-04 : aucune réponse). CAL-b code la liste légale connue — Code du travail L3133-1 : 1er janvier, lundi de Pâques, 1er mai, 8 mai, Ascension, lundi de Pentecôte, 14 juillet, 15 août, 1er novembre, 11 novembre, 25 décembre ; L3134-13 (Alsace-Moselle, case à cocher) : Vendredi saint et 26 décembre — marquée [H] dans le code et le guide ; **le propriétaire la confirme avant toute livraison** ; aucune liste d'outre-mer par défaut. **Confirmée par le propriétaire le 2026-11-04 (D-143)** : la marque [H] est levée.
- **Demande 11** : PD-1, PD-4 et PD-5 (retirer les espaces de bord des noms, règle de `finance/workload.ts`) ratifiés ; PD-2 et PD-3 seront tranchés avec CAL-d (règles d'échéance), et dits au propriétaire.
- **Demande 16** : choix de forme de CAL-a (a) à (e) ratifiés.
- **Demande 15 et 1** : fonctions `CAL.domaine-jours` (CAL-a, intégré) et `CAL.contrat-jours` (CAL-b) inscrites au registre ; les autres à leur lancement.
- **Demande 10** (mécanisme « chacun écrit les siens ») : avant CAL-c ; CAL-b ne crée que le contrat, le stockage et le droit de l'équipe (Q8 : l'administrateur seul écrit, tout le monde lit) et la table des personnes, vide.
- **Demandes 2, 5, 12, 13** : plus tard (USE_CASES, `todayOf` avant CAL-j, Studio, horloge e2e non retenue).

## Décisions d'ORCH avant CAL-c (2026-11-04, D-150 ; réversibles)

- **Demande 10, « chacun écrit les siens »** (D-136 Q2 : la personne et l'administrateur) : les jours d'une personne **qui a un compte** sont rattachés à **son compte** (identifiant de compte), jamais à son seul nom ; seuls ce compte et l'Administrateur les écrivent (le service refuse tout autre compte, le catalogue déclare la méthode d'écriture permise à tous et le service applique la règle, sans trace de refus pour une lecture). Les jours d'une personne **sans compte** (prestataire) sont rattachés à un nom ; seul l'Administrateur les écrit. Ainsi un compte qui changerait son nom affiché n'écrit jamais les jours d'un autre. Espace individuel : la seule personne écrit tout. La résolution d'une carte par le nom du responsable reste la règle unique de CAL-b (PD-5).
- **Demande 17** : CAL-c ajoute le genre `workcal_team` (et celui des personnes) à `HISTORY_KINDS` (`src/core/contracts/api/core.ts`) et aux libellés de `backup/audit.ts`, et remplace le genre provisoire de CAL-b ; passages accordés.
- **Demande 6** : sans objet (portée espace, D-142).

## Décisions d'ORCH avant CAL-d (2026-11-05, D-158 ; réversibles)

- **Demande 4, qui fait CAL-d** : ce chantier (T12-AUTOMATISATION-2 est clos) ; passages accordés par ORCH sur les fichiers de T12 listés ci-dessous (« uniquement » ce qui est écrit), annonces P-6 écrites.
- **PD-2 ratifiée** : la règle « dans N jours » agit dès que le compte de jours de travail vaut N **ou moins**, 0 compris (échéance un jour non travaillé), et après l'échéance tant qu'elle n'a jamais agi pour cette échéance (marque `dueFireKey`), à la condition que la règle existait déjà avant l'échéance (`created_at`) : une règle créée aujourd'hui n'agit pas sur les cartes déjà en retard. Conséquence dite à l'écran et au guide : elle peut agir au même tour que « dépassée ».
- **PD-3 tranchée : N = 1 est gardé** (`RULE_DUE_DAYS_MIN` inchangé) : aucune règle déjà enregistrée ne devient invalide. « Dans 1 jour » agit le jour d'échéance s'il est travaillé (comme « aujourd'hui ») ; la phrase de la règle le dit. Dit au propriétaire avec la livraison.
- **Compte** (D-132 (1), PD-1, D-136 Q1) : nombre de jours de travail du jour de la carte au jour d'échéance, les deux compris, selon le calendrier résolu de la personne nommée responsable de la carte, sinon celui de l'équipe (`calendarFor`, personne à compte prioritaire entre homonymes, D-156 (c)) ; table de D-132 (1) : échéance un lundi, semaine du lundi au vendredi → la règle « dans 3 jours » agit le jeudi. « Aujourd'hui » et « dépassée » restent des comparaisons de dates.
- **Serveur, jamais l'écran** : `rule.claimFired` résout lui-même le calendrier par `workcal/read.ts` (exception nominative dans `scripts/check-boundaries.mjs`, Demande 19) ; un calendrier envoyé par l'écran est ignoré ; au rejeu, la marque est prise telle quelle.
- **Poste qui ne lit pas les jours de travail** (PD-4) : la règle n'agit pas et le dit (« la règle n'agit pas, au lieu de deviner »).
- **Écran « Jours de travail » de l'équipe** (Q8 : l'administrateur seul écrit, tout le monde lit) : jours de la semaine, fermetures, fériés gardés ou retirés (Q7) ; phrase : « Les règles d'échéance du tableau comptent ces jours ; les autres nombres suivront. »
- **Rythme daté** (Demande 21) : CAL-d compte sur quelques jours ; il prend le rythme en vigueur le jour du compte (`asOf` = aujourd'hui) et écrit la limite ; le calendrier à périodes de rythme reste à faire avant CAL-g.
- **Demande 24 de CAL-c** : faite par ORCH à l'intégration suivante (`access/service.ts`, `check()`, et `catalog.ts`, drapeau `callerChecked`) ; CAL-d ne touche pas `access/service.ts`. CAL-d retire seulement, à son étape 2, le `checkAccess('workcal.people')` du garde de `workcal/index.ts` si ORCH l'a déjà remplacé (sinon il le laisse).

## Décisions d'ORCH avant CAL-e (2026-11-05, D-162 ; réversibles)

- **Q4 (a) appliquée aux rappels et messages** : « en retard » commence le lendemain de l'échéance, comme aujourd'hui (aucun changement de l'état) ; « en retard de N jours » se compte en **jours de travail** (aucun nombre avant le premier jour travaillé après l'échéance) ; « dans N jours » d'un rappel compte les jours de travail du jour courant au jour d'échéance, les deux compris, comme les règles d'échéance (D-132 (1), PD-1) ; « demain » ne dit plus que le prochain **jour de travail** quand le rappel compte en jours de travail, sinon la date en clair ; une date n'est jamais déplacée.
- **Jours de qui** (Q1) : la personne nommée responsable de l'élément ou de la carte, sinon l'équipe ; l'écran lit le calendrier par le crochet unique (`renderer/api/workcal.ts`, droit lu puis `callFor`, D-121) ; un compte limité ne lit que ses propres jours : pour un élément d'une autre personne il compte avec les jours de l'équipe, et la limite est écrite (jamais une lecture neuve des jours d'autrui).
- **Ce qui reste en jours du calendrier** (Q3) : le compte de la préparation de réunion, `launch-reminder.ts` (totaux), le prêt (CAL-j) ; aucune lecture ajoutée au tableau de bord ; aucun essai qui fige des totaux de tout le produit.
- **Phrase à l'écran** pendant la transition : les écrans de rappels disent qu'ils comptent en jours de travail ; celle de « Mes jours de travail » / « Jours de l'équipe » est mise à jour (les rappels s'ajoutent aux règles d'échéance).
- **Rythme daté** (Demande 21) : non requis ici (quelques jours comptés) : `asOf` = aujourd'hui ; la Demande 21 reste à faire avant CAL-g.

## Décisions d'ORCH avant CAL-f et CAL-r (2026-11-05, D-164 ; réversibles)

Deux lots lancés en parallèle, après l'intégration de CAL-e (D-163) : aucun fichier modifié en commun hors cette fiche ; chacun n'écrit que ses propres sous-sections « Journal du lot », « Demandes du lot » (numérotées F1, F2… pour CAL-f, R1, R2… pour CAL-r) et « Limites du lot ». Si les deux sont prêts ensemble, ORCH intègre CAL-r d'abord. Cartographie relue par ORCH puis relecture adverse du lancement (trois relecteurs, deux sceptiques par constat) : le serveur ne recalcule aucune date « N jours » ; les deux nombres qui écrivent une date se calculent à l'écran ; le serveur ne contrôle que la cadence d'une répétition (`isOccurrenceOf`, `automations/service.ts:409`) et tire l'identifiant d'exécution de la date de la cadence (`:398`).

### CAL-f (gestes du Kanban qui écrivent une date), d'après D-136 Q1, Q3, Q4 (a) et la proposition « valable pour toutes les réponses » de Q4

- **Bouton « Mettre l'échéance à… dans N jours »** : N **jours de travail** après aujourd'hui (`addWorkdays`, aujourd'hui exclu) ; exemple de Q4 : mercredi 5 + 3 → lundi 10. N = 0 : aujourd'hui, tel quel. Les étapes d'un bouton s'appliquent dans l'ordre : la personne dont on prend les jours est le responsable de la carte quand l'étape « échéance » s'applique (après une étape « responsable » du même bouton qui la précède).
- **Carte qui se répète, « échéance N jours après »** (`dueOffset`) : N jours de travail après le jour de la répétition ; « le jour même » (0) : ce jour, tel quel. Vaut pour les cartes créées après l'intégration ; une carte déjà créée ne bouge jamais (le passé n'est jamais recalculé, Q3).
- **Jours de qui** (Q1) : ceux de la personne nommée responsable de la carte (valeur du modèle pour une carte qui se répète), sinon — personne non nommée, ou jours non renseignés — ceux de l'équipe ; fermetures de l'équipe comprises ; calendrier pris par `calendarFor(nom, calendriers, { asOf: aujourd'hui })`, comme `reminders/data.ts` (jamais sans `asOf`).
- **L'écran ne devine jamais une date écrite** (PD-4, « n'agit pas au lieu de deviner ») : quand ce poste ne peut pas lire les jours de la personne responsable — compte qui ne lit pas les jours de tout l'espace (droit `workcal.people` lu par `decisionFor`) pour la carte d'une autre personne, ou jours non lus (refus, échec) — **l'échéance n'est pas posée** : les autres étapes du bouton se font ; la carte d'une répétition est créée sans échéance ; l'écran dit pourquoi. Même chose quand aucun jour de travail n'est trouvé avant la borne (`RangeError` d'`addWorkdays`) : rien n'est écrit pour l'échéance, l'écran le dit, jamais d'erreur levée après la création de la carte. Point ouvert (lot suivant, ou question au propriétaire) : calcul par le serveur pour un compte limité, comme les règles d'échéance de CAL-d.
- **Ce que l'écran dit, et où** : l'origine des jours (« jours de ‹nom› », « jours de l'équipe ») et, si la date tombe un jour non travaillé (N = 0, « le jour même »), « tombe un jour non travaillé » (Q4 (a)), sans rien déplacer ; l'échéance non posée et sa raison. Ces phrases figurent : dans la ligne de l'aperçu quand il existe ; sinon dans le message après l'appui (`runDone`, champ facultatif ajouté au résultat du bouton) pour un bouton de carte exécuté sans aperçu ; dans la ligne du bandeau d'ouverture (`linesOf`) pour une carte qui se répète ; dans la ligne de la carte neuve d'un bouton de tableau.
- **Cadences inchangées** (« tous les N jours », « toutes les N semaines », « tous les N mois ») : dates du calendrier, comme avant, **pour les répétitions déjà créées et pour les nouvelles**. La proposition de Q4 permettait aux nouvelles de compter en jours de travail ; ORCH ne le fait pas dans ce lot : l'identifiant d'exécution est tiré de la date de la cadence, et une cadence qui dépendrait du calendrier pourrait créer une carte deux fois ou la manquer quand une fermeture change. La fenêtre des répétitions le dit (phrase de transition, Q3) : « Les dates des répétitions restent comptées en jours du calendrier ; l'échéance « N jours après » compte les jours de travail. » Point ouvert, dit au propriétaire avec la livraison : cadence « tous les N jours de travail » pour les nouvelles répétitions (mode de compte figé à la création, contrôle du serveur).
- **Échéance qui se répète** (`advanceDates`, `automation-due.ts`, `use-due-repeat.ts`) : cadence, inchangée, fichiers non touchés ; la phrase « tombe un jour non travaillé » n'y est pas ajoutée dans ce lot (limite écrite, à reprendre avec CAL-h).
- **Serveur inchangé** : l'écran écrit l'échéance comme avant (`items.update`, écart (a) de T11) ; `automations/service.ts` et `scripts/check-boundaries.mjs` ne sont pas touchés.
- **Lecture des jours** : par le crochet d'écran unique (`renderer/api/workcal.ts`, droit lu puis `callFor`, D-121), dans `use-automations.ts` et `use-open-repeats.ts` seulement (jamais dans `automation-run.ts` ni `automation-undo.ts`, dont `t11-balayage.test.ts:49-52` fige les appels) ; le calendrier est passé aux fonctions pures. **Types partagés** (`OpenArgs`, `RunRights`, `ButtonRunResult`, `ButtonContext`, `planCard`, `readButtonContext`) : champs **facultatifs** seulement ; leur absence vaut « jours non lus » (échéance non posée, phrase dite). Les règles de T12 et de CAL-d (`rules-run.ts`, `rules-due.ts`, `use-rules-engine.ts`) n'ont aucune action d'échéance : elles ne changent pas et ne sont pas touchées.
- **Rythme** : `asOf` = aujourd'hui ; les essais de CAL-f emploient le calendrier de l'équipe ou une personne sans changement de rythme (CAL-r part en même temps).
- **Phrase de transition** des écrans des jours de travail : les gestes du tableau s'ajoutent (« Les règles d'échéance du tableau, les rappels, les messages et les boutons d'échéance comptent ces jours ; les autres nombres suivront. » ; phrase de « Mes jours de travail » de même), avec le guide 13.
- **Mots** : « dans N jours de travail », « Nombre de jours de travail (0 à 365) », « N jours de travail après » ; les bornes (0 à 365) ne changent pas.

### CAL-r (calendrier à périodes de rythme, Demande 21)

- **Règle, mot pour mot** : chaque jour compté prend le rythme en vigueur ce jour-là, c'est-à-dire celui de la dernière période de la personne commencée au plus tard ce jour. Dès qu'une personne a au moins une période, son champ `rhythm` n'est jamais lu pour compter. Avant sa première période, et pour une période sans rythme (`rhythm: null`), on prend le rythme du calendrier de base : projet porté, sinon équipe, sinon lundi à vendredi (comme `workcal-resolve.ts:137` aujourd'hui). Un rythme de deux semaines garde la parité de sa propre ancre. Fermetures, jours travaillés notés, fériés, demi-journées : inchangés.
- **Signatures inchangées** (`calendarFor`, `countWorkdays`, `addWorkdays`, `workdaysLeft`, `workWeightBetween`, `isWorkday`…) ; ajouts au type du calendrier seulement. `asOf` reste accepté ; pour un compte qui ne franchit aucun changement de rythme, le résultat ne change pas (aucun essai existant ne change d'attendu, sinon l'assertion est relevée au journal avant modification). Un compte qui franchit un changement de rythme change : c'est le but, il est essayé, côté domaine et côté serveur (règle d'échéance : essai obligatoire).
- **Aucun changement** du contrat (`contracts/api/workcal.ts`), des tables, du serveur, des écrans ni du guide. Le commentaire de `person.rhythm` (« rythme en vigueur aujourd'hui », `workcal.ts:82` ; le serveur y met le dernier rythme, `read.ts:126`, même futur) est inexact : à relever en Demande (fichier non attribué). Les phrases de limite (« le rythme en vigueur le jour du tour sert à toute la période comptée », guides 04 et 13 ; commentaires « Demande 21 » de `workcal/read.ts`, `rules-due.ts`, `reminders/data.ts`) sont mises à jour par ORCH à l'intégration.
- **Limite à écrire** : le rythme de l'équipe reste unique (non daté) : le changer recompte aussi les jours passés de l'équipe (à reprendre avant CAL-g si la charge passée doit rester figée).
- Préalable à CAL-g (charge comptée sur plusieurs mois) : un essai du poids des demi-journées (`workWeightBetween`) qui franchit un changement de rythme.

## Décisions d'ORCH avant CAL-g (2026-11-08, D-170 ; réversibles)

Lot lancé seul (D-170) ; CAL-k (rythme daté de l'équipe) part après l'intégration de CAL-f (fichiers communs), puis CAL-h et CAL-i (brouillons : `docs/chantiers/controle/preparation-2026-11-08-cal-h-i.md`). Préparation : cartographie en lecture seule, recoupement des fichiers, puis deux relectures adverses successives du brouillon (défauts corrigés ci-dessous). Le lot n'écrit dans cette fiche que « Journal du lot CAL-g », « Demandes du lot CAL-g » (G1, G2…) et « Limites du lot CAL-g ».

### CAL-g (charge et capacité)

Ces décisions s'appuient sur D-136 Q1, Q2, Q3 (1) et Q6 (a), et sur les précédents D-158, D-162, D-164 et D-166. Aucune règle métier neuve. Les points marqués « à dire au propriétaire » sont des lectures prudentes, à dire avec la livraison.

**Lancement**
- Le lot est fait par ce chantier, sur la branche `claude/cal-g-charge`, depuis la tête de `claude/scr-integration` (SHA cité à l'étape 0).
- ORCH a écrit avant le lancement la ligne `CAL.charge-jours` au registre et les annonces P-6 (R, SEC, IDENTITE, PIL, K, U, S, et UC08 pour la file de `access/service.ts`) ; CAL-g prend son rang dans les files du registre pour `access/service.ts`, `WorkloadTab.tsx` et `WorkloadPanel.tsx`.
- Le lot écrit seulement « Journal du lot CAL-g », « Demandes du lot CAL-g (G1, G2…) » et « Limites du lot CAL-g ».

**Répartition** (Q1 : la charge avec les jours de la personne chargée ; Q6 : une demi-journée compte 0,5)
- La charge d'un élément est répartie entre début et fin au prorata du poids de travail de chaque période (`workWeightBetween` : journée 1, demi-journée 0,5, jour non travaillé 0).
- Le calendrier est celui de sa ressource : `calendarFor(nom de la ressource, calendriers, { asOf })`, soit la personne, sinon l'équipe, sinon les jours de départ. Les fermetures de l'équipe s'appliquent, sauf jour noté travaillé.
- « Sans ressource », ou un nom sans jours renseignés : jours de l'équipe.
- Inchangé : une seule date met toute la charge dans sa période ; sans date, la charge est non planifiée. Aucune date n'est déplacée.
- Les périodes (semaine du lundi au dimanche, mois civil) restent en jours du calendrier (Q3) ; `periodOf` et `periodsBetween` ne changent pas.
- Paramètre facultatif, comme dans CAL-e (D-163) : absent = jours de départ (lundi à vendredi, fériés de métropole) ; `null` = jours du calendrier, dit à l'écran.
- `asOf` vaut le jour de `session.now()`. Il est sans effet depuis CAL-r (chaque jour prend son rythme), et un essai le prouve.

**Élément sans aucun jour de travail entre début et fin, ou dates hors 2000–2999** (proposition prudente)
- Cet élément seul est réparti en jours du calendrier, comme avant, et une phrase les compte. La charge n'est jamais perdue.
- Aucune erreur n'arrête l'onglet (précédent D-160 (1)).

**Capacité** (Q6 (a) : capacité saisie pour une période pleine, réduite des jours non travaillés, et l'écran le dit)
- **Capacité d'une période, règles dans cet ordre** (journée 1, demi-journée 0,5) :
  1. aucun jour de travail de la ressource dans la période (semaine fermée, absence d'une semaine, semaine vide d'un rythme de deux semaines sans jour travaillé noté) : capacité **0**, et l'écran le dit ; la période ne reçoit aucune charge si l'élément a au moins un jour de travail ailleurs (élément de deux semaines dont la seconde est fermée → 10 et 0) ;
  2. sinon, si le rythme seul compte des jours dans la période : capacité saisie × (jours de travail de la période ÷ jours du seul rythme dans la période), arrondie au centième, **plafonnée à la capacité saisie** ;
  3. sinon (le rythme ne compte aucun jour dans la période mais un jour est noté travaillé) : capacité saisie × (jours de travail ÷ jours d'une semaine moyenne du rythme), plafonnée à la capacité saisie.
- Ce qui la réduit : jours notés non travaillés, fermetures de l'équipe, jours fériés. Ce qui ne la réduit pas : le rythme lui-même (temps partiel, après-midi habituel), qui définit la période pleine. Un jour travaillé en plus ne la porte jamais au-dessus de la capacité saisie ; il peut compenser une absence de la même période (proposition, à dire au propriétaire).
- **Technique du « seul rythme »** : un calendrier construit par `createWorkCalendar` avec les seuls `weeks`, `anchor` et `periods` du calendrier résolu (sans fermetures, jours notés ni fériés) ; aucune primitive neuve dans `workdays.ts` (non attribué) ; après CAL-k, les périodes de l'équipe y figurent d'elles-mêmes.
- Périodes à cheval sur les bornes 2000–2999 ou dates hors bornes : jamais d'erreur (la partie hors bornes se compte en jours du calendrier, comme un élément hors bornes) ; essai pour la semaine du 27 décembre 1999 et celle du 30 décembre 2999.
- La règle vaut pour la capacité du projet et pour la capacité partagée. La surcharge se juge sur la capacité de la période.
- Le message d'alerte reste mot pour mot quand la capacité n'est pas réduite. Sinon, il dit les deux capacités : celle de la période et celle saisie.
- À dire au propriétaire : « période pleine = rythme habituel de la personne » (l'autre lecture, référence lundi à vendredi, changerait une ligne) ; la capacité d'une personne qui travaille une semaine sur deux ; un jour travaillé en plus qui compense une absence.

**Le serveur décide, jamais l'écran**
- `finance.workload` et `portfolio.workload` résolvent eux-mêmes les calendriers par `workcal/read.ts`.
- Trois exceptions nominatives dans `scripts/check-boundaries.mjs` :
  - `finance/service.ts` → `readCalendars` ;
  - `portfolio/service.ts` → `readCalendars` ;
  - `access/service.ts` → `readCalendars` (mêmes calendriers que le module).
- Un calendrier envoyé par l'écran est refusé par les contrats stricts. L'écran ne compte rien.

**Les vrais jours pour tous, jamais une date** (D-136 Q1 et Q2 (1) : « capacité de la semaine réduite sur la charge … Paul devinera l'absence de Claire », accepté par le propriétaire ; D-60 (14), D-114)
- La charge et la capacité d'une personne se comptent avec **ses** jours pour tout compte qui lit la charge, y compris un compte limité à un projet : le serveur lit tous les calendriers (`readCalendars`), l'écran ne compte rien.
- Le filtre d'accès (`workloadOfReadItems`, `sharedWorkloadOfReadItems`) garde sa règle sur les **éléments** lus (D-152, D-157), et recalcule avec **les mêmes calendriers** que le module (jamais ceux de l'équipe à la place) ; aucun raccourci ne rend une valeur calculée autrement.
- **Lecteur partiel et ressource « à capacité seule »** (Q2 (1) : « Sophie aura ces dates sur son disque sans les voir à l'écran » ; l'exception « Paul devinera » vaut pour qui lit les éléments de la personne) : pour un compte qui ne lit pas tout l'espace, une ressource qui ne porte **aucun élément lu** garde sa ligne et sa capacité **saisie** (règle actuelle, `acces-fuites-charge-colonnes:115` reste vrai), **sans** capacité de période ni origine des jours ; cela vaut aussi pour le raccourci « chaque projet vu est lu en entier » du portefeuille (`access/service.ts` ~1872) et de l'onglet « Charge ». La capacité réduite reste montrée pour toute ressource d'au moins un élément lu.
- Aucune date, aucun motif dans la réponse : seulement des nombres et l'origine des jours d'une ressource déjà affichée.
- Essais de fuite : (a) Eva lit tout Alpha et le portefeuille ; Claire n'a d'éléments que dans Beta, une capacité partagée et deux jours d'absence → la ligne de Claire n'a ni capacité de période ni origine, et la réponse est identique à celle d'un espace où Claire n'a aucun jour noté ; (b) même essai dans l'onglet « Charge » (Basile ne lit qu'une action de Dan ; Eve a une capacité du projet seule).

**Ce que dit l'écran** (Q1, Q6)
- Origine des jours, par ressource : « jours de ‹nom› », « jours de l'équipe », « lundi à vendredi (jours de départ) », « jours du calendrier (jours de travail non lus) ».
- Capacité de la période dans la cellule, quand elle est réduite.
- Explications : « jours calendaires » remplacé (`finance/workload.ts:224`, `portfolio/workload.ts:177`). Phrases ajoutées : jours qui servent, capacité réduite, repli.
- Les autres phrases restent mot pour mot (`finance/workload.ts:226-229`, `portfolio/workload.ts:178-183`), sauf celles que la capacité de la période rend fausses (la surcharge ne se juge plus sur la seule capacité saisie) : elles sont corrigées et leurs essais (`tests/e2e/finance.spec.ts:120`, `tests/integration/portfolio-capacity.test.ts:71`) relevés au journal avant modification.
- L'onglet « Charge » et la charge partagée se mettent à jour quand les jours de travail changent (rafraîchissement sur l'événement des jours de travail, comme les rappels de CAL-e).
- Contrat : champs facultatifs seulement (`days` de ressource, `capacity` de cellule). Leur absence veut dire « rien à dire ».
- Vocabulaire : « élément », jamais « objet » (règle M1).

**Passé et Journal** (Q3 : « un changement de jours ne vaut que pour la suite : le passé et le Journal ne sont jamais recalculés »)
- Lire n'écrit rien ; aucun événement. Les capacités saisies et `finance.capacity_set` ne changent pas.
- La répartition des semaines passées change une fois, à l'intégration (exemple de Q3 (1) : 7,5 et 2,5 deviennent 5 et 5) : c'est le passage aux jours de travail, pas un changement de jours.
- Le rythme de l'équipe sera daté par le lot **CAL-k** (lancé après l'intégration de CAL-f, D-170) : CAL-g passe par `calendarFor` et ne touche pas au module des jours. Tant que CAL-k n'est pas intégré, changer le rythme de l'équipe redistribue les semaines passées (limite écrite).
- **Limites qui restent après CAL-k, à écrire et à dire au propriétaire** : la case « Alsace-Moselle » n'est pas datée (la cocher après coup change les fériés des années passées) ; une fermeture, une absence ou un jour travaillé saisi ou retiré **sur une date passée** change la charge et la capacité de cette période (c'est une correction du passé, que Q3 ne tranche pas) ; le retrait d'une personne. Un essai fige le comportement retenu (Alsace-Moselle cochée après coup).

**Bornes**
- Le poids d'une période pleine est gardé en mémoire par calendrier et par période. Seules les périodes de bord se comptent jour par jour.
- Un essai borné, sans mesure de temps. Une mesure `PORTFOLIO_BENCH=1` facultative, écrite au journal.

**Hors du lot**
- La phrase de transition (`workdays-messages.ts` `TEAM_PHRASE`, `people-workdays-messages.ts` `ONLY_RECORDED_NOTE`, guide 13 `:257-262` et `:277`) : ORCH l'écrit à l'intégration.
- CAL-g ne modifie ni `workdays.ts`, ni `workcal-resolve.ts`, ni `src/backend/modules/workcal/**`, ni `src/renderer/api/workcal.ts`.
- `docs/CONTRACTS.md` : ORCH écrit la ligne à l'intégration (retiré de la liste). CAL-h et CAL-i partent après CAL-k.
- Projet emprunté : il compte avec les jours de l'espace de l'emprunteur jusqu'à CAL-i (limite).
- Proposition à dire au propriétaire avec la livraison : « période pleine = rythme habituel de la personne » (un temps partiel ne réduit pas sa capacité saisie ; seuls les jours non travaillés, fermetures et fériés la réduisent).

## Décisions d'ORCH avant CAL-k (2026-11-08, D-172 ; réversibles)

Lot lancé après l'intégration de CAL-f (D-171), en parallèle de CAL-g (D-170, qui ne fait qu'importer). Brouillon relu par deux relecteurs adverses (défauts corrigés : forme calquée sur le rythme daté d'une personne, sens de  sans date gardé, date choisie par l'écran, aide de brouillon attribuée). Le lot n'écrit dans cette fiche que « Journal du lot CAL-k », « Demandes du lot CAL-k » (K1, K2…) et « Limites du lot CAL-k ».

### CAL-k (rythme daté de l'équipe), d'après D-136 Q3 et Q8

- **Pourquoi** : Q3 (« un changement de jours ne vaut que pour la suite : le passé et le Journal ne sont jamais recalculés ») ; aujourd'hui le rythme de l'équipe est unique (D-166, limite) : le changer recompte les jours passés (retards, règles, charge de CAL-g, planning de CAL-h). Préalable de CAL-h et CAL-i ; lève la limite de CAL-g.
- **Forme, sur le modèle exact du rythme daté d'une personne (CAL-c, `setPerson` avec `rhythms`)** :
  - `WorkcalTeam.rhythm` reste et devient explicitement le **rythme de base** : celui de tout jour d'avant la première date (la migration y garde le rythme actuel ; `null` = lundi à vendredi) ;
  - `WorkcalTeam.rhythms` (**facultatif** dans le type, rangé par date ; `{ from, rhythm }`, `rhythm: null` = lundi à vendredi) : les rythmes datés ;
  - `workcal.setTeam` reçoit `rhythms` **facultatif** : **absent, la liste ne change pas** et `rhythm` règle le rythme de base comme aujourd'hui (les essais et l'API gardent leur sens ; CAL-g pose ses jours ainsi) ; présent, il remplace la liste des rythmes datés (ajout, changement, retrait gardé et rétabli, D-64), comme pour une personne.
- **Dates** : choisies par l'écran (jour **local** du poste, défaut aujourd'hui) et envoyées explicitement, jamais calculées par le serveur (pas de jour UTC) ; au rejeu, la date reçue est prise telle quelle. Mêmes bornes et refus que pour une personne. Une date passée est permise comme pour une personne (correction) : c'est un point à dire au propriétaire (Q3 : « ne vaut que pour la suite »), avec le retrait d'une période déjà commencée.
- **Résolution, jour par jour** (`calendarFor`, CAL-r) : un jour prend, pour l'équipe, le rythme de la dernière période datée commencée au plus tard ce jour, sinon le rythme de base ; pour une personne sans période en vigueur (avant sa première, ou période « comme l'équipe », `rhythm: null`) : **le rythme de l'équipe en vigueur ce jour-là**. Projet porté (CAL-i) : inchangé. Fermetures, jours travaillés notés, fériés, Alsace-Moselle : inchangés (limites de Q3 déjà écrites par D-170).
- **Qui** (Q8) : l'administrateur seul écrit (`workcal.setTeam`, inchangé) ; tout le monde lit ; chaque changement au Journal **avec les dates** (Q8).
- **Stockage** : migration `workcal.0003_*` (table des rythmes datés de l'équipe), figée dans `migrations-frozen`, répliquée (`recovery-fields`, entrées `workcal`) ; un poste sans 0003 ne rejoint pas l'équipe tant qu'il n'est pas mis à jour (comme CAL-b).
- **Écran** des jours de l'équipe : changer le rythme demande « à partir du » (défaut aujourd'hui) ; liste des rythmes datés, chacun retirable et rétablissable ; le rythme de base est montré comme « avant le ‹première date› » ; aide de brouillon (`draftOfTeam`, `paramsOfTeamDraft`, `teamDirty` de `workdays-messages.ts`) mise à jour ; phrases neuves dans un **fichier neuf** `team-rhythm-messages.ts`.
- **Hors du lot** : `TEAM_PHRASE` et `ONLY_RECORDED_NOTE` (phrase de transition), `docs/guide/04-projets-vues.md`, les phrases de limite (« le rythme de l'équipe n'est pas daté », guides et STATUS) et `docs/CONTRACTS.md` : ORCH à l'intégration ; aucun calcul de charge, de planning ni d'automatisation.

## Décisions d'ORCH avant CAL-h (2026-11-08, D-175 ; réversibles)

Lot lancé après l'intégration de CAL-g et CAL-k (D-174). Fiche préparée par deux workflows d'ORCH (révision sur le code d'`integ-g23`, deux relecteurs adverses, onze défauts du brouillon puis neuf de la relecture du lancement, tous vérifiés dans le code et corrigés : « Suite donnée » et « Relecture du lancement » ci-dessous). Le lot n'écrit dans cette fiche que « Journal du lot CAL-h », « Demandes du lot CAL-h » (H1, H2…) et « Limites du lot CAL-h ».

### CAL-h (planning, références, échéance qui se répète), d'après D-136 Q1, Q2 (1), Q3 (1), Q4 (a), Q6 (a), Q7 et Q8

Ces décisions s'appuient sur les réponses du propriétaire (D-136, elles priment) et sur les précédents D-158 (le serveur décide), D-162 (rappels), D-164 et D-166 (« l'écran ne devine jamais une date écrite »), D-170 (CAL-g : les vrais jours pour tout lecteur, rien pour une personne dont le lecteur partiel ne lit aucun élément, jamais une date) et D-172 (CAL-k : rythme daté de l'équipe). Aucune règle métier neuve : ce que les réponses ne couvrent pas est marqué [PROPOSITION] et dit au propriétaire.

**Lancement**
- Branche `claude/cal-h-planning`, depuis la tête de `claude/scr-integration` qui contient D-174 (CAL-g et CAL-k intégrés) et le commit de lancement D-175 ; SHA cité à l'étape 0.
- **Une seule condition** : CAL-f est intégré (D-171), donc F3 entre dans le lot. Noms importés, relus [LU] et à relire à l'étape 0 avec leur signature : `loadDueDays(me, today)` (`use-automations.ts:77`), `readButtonContext(…, { dueDays? })` (`automation-run.ts:157`), `assigneeOf(ctx, item)` (`automation-run.ts:232`), `NON_WORKDAY_PHRASE` et `DueDaysOf` (`automation-steps.ts:307`, `:301`), `assigneeOf(def, item)` (`core/reminders/compute.ts:71`), `loadCalendarsFor(account)` (`renderer/api/workcal.ts:55`), `readCalendars(db)` (`workcal/read.ts:179`), `decisionFor` (`components/permissions.ts:35`), `calendarFor`, `workParts`, `isWorkday`, `countWorkdays`.
- Le lot n'écrit dans la fiche que « Journal du lot CAL-h », « Demandes du lot CAL-h » (H1, H2…) et « Limites du lot CAL-h ».
- Ni table, ni migration, ni écriture, ni événement : **une méthode de lecture neuve** (ci-dessous). Aucune lecture ajoutée au tableau de bord.
- Registre : ORCH inscrit avant le lancement `CAL.planning-jours` (UC-16, UC-19, UC-36), F3 compris (`use-due-repeat.ts`, `automation-due-messages.ts`), branche `claude/cal-h-planning`, avec la mention « reprise du projet emprunté (H1) : ORCH, à l'intégration du second de CAL-h et CAL-i ».

**CAL-h et CAL-i en parallèle : aucun fichier modifié en commun hors la fiche ; ordres de passage écrits**
- `src/core/contracts/api/workcal.ts`, `src/backend/modules/workcal/**` et `src/renderer/api/workcal.ts` sont tenus par CAL-i pendant son lot. CAL-h les importe sans les modifier. C'est pourquoi la lecture serveur du planning vit dans un **module neuf `planning`**, et non dans `workcal`.
- `scripts/check-boundaries.mjs` : ORCH écrit, dans le commit de lancement D-175 et avant la création des deux branches, l'exception nominative de CAL-h : `backend/modules/planning/service.ts` → `backend/modules/workcal/read.ts`, nom `readCalendars`. Une exception vers un fichier encore absent n'est pas une erreur du contrôle [LU, `check-boundaries.mjs:24-63`]. CAL-h ne touche pas ce fichier.
- **Projet emprunté : la reprise des lecteurs de CAL-h a un seul titulaire, ORCH (Demande H1).** Texte identique dans les deux fiches (« Décisions d'ORCH avant CAL-h » et « … avant CAL-i ») :
  > **Projet emprunté, reprise des lecteurs de CAL-h (Demande H1 ; titulaire unique : ORCH).**
  > - Ni CAL-h ni CAL-i ne passe le projet aux lecteurs de CAL-h, quel que soit l'ordre d'intégration. CAL-h ne le fait pas même s'il se recale sur une tête qui contient CAL-i ; CAL-i ne touche aucun fichier de CAL-h. Les signatures de CAL-i changent par ajouts facultatifs : CAL-h compile avec ou sans CAL-i.
  > - **Ordre de passage** : (1) CAL-h et CAL-i sont intégrés, dans n'importe quel ordre, chacun vérifié seul ; (2) dans l'intégration du second, ORCH fait la reprise et ses essais ; (3) ORCH lève la limite (f) de CAL-h.
  > - **Périmètre de la reprise**, uniquement l'argument du projet, aucune phrase neuve (les phrases « jours non lus » et l'origine « jours du projet » sont livrées par CAL-h) :
  >   - `src/renderer/features/projects/views/use-plan-days.ts` : `loadCalendarsFor(compte, projectId)` ;
  >   - `src/renderer/features/projects/BaselinesTab.tsx` : `loadCalendarsFor(compte, projectId)` ;
  >   - `src/renderer/features/projects/views/use-due-repeat.ts` : `loadDueDays(me, aujourd'hui, projectId)` ;
  >   - `src/backend/modules/planning/service.ts` : `readCalendars(db, { projectId })` (même nom importé ; l'exception de `check-boundaries.mjs` ne change pas ; le filtre de `access/service.ts` réduit la réponse sans relire de calendrier et n'est pas touché).
  > - **Essais d'ORCH** (neufs) : `tests/integration/cal-planning-pret.test.ts` et `tests/unit-web/cal-planning-pret-ecrans.test.ts`. Espace individuel de Marie, projet prêté par Paul : l'équipe de Paul ferme le 2031-03-11, celle de Marie le 2031-03-12 ; Claire, nommée chez Paul, inconnue chez Marie, est absente le 2031-03-13. Attendus : en-tête et bande de l'équipe grisés le 11 seulement ; barre de Claire hachurée le 11 et le 13, avec « jours du projet » ; barre sans responsable hachurée le 11 seulement ; jamais le 12 ; écart de référence et F3 comptés avec les mêmes jours portés. Copie illisible : rien de grisé, aucune hachure, phrase des jours non lus, aucune exception. Puis e2e complet sur le build assemblé.
  > - **Limite intermédiaire** : écrite par CAL-h seul, dans « Limites du lot CAL-h » (point (f) ci-dessous), dès sa livraison ; levée par ORCH à la reprise. CAL-i n'en écrit pas.
  > - Si la reprise ne passe pas à cette intégration, elle reste à ORCH (aucun autre titulaire) ; la limite (f) reste écrite et le point est porté au STATUS.
- **À reporter dans la section CAL-i par ORCH** (relevé sur le brouillon `CAL-i-v2.md`) : la Demande I2 est retirée (« I2 : retirée, voir H1, ORCH », pour garder la numérotation I3 à I5) ; le bloc « Coordination avec CAL-h : Demande I2 » (`:352-358`) est remplacé par le texte ci-dessus ; le bloc « Reprise de la Demande I2 » des fichiers attribués (`:664-667`) est retiré ; la phrase « La seule exception est la reprise par ordre de passage (Demande I2) » (`:45`) devient « Aucune exception : la reprise des lecteurs de CAL-h est la Demande H1, faite par ORCH » ; dans « CAL-h, actif » des non attribués (`:699`), `src/core/domain/baselines.ts` (R) et `src/renderer/styles.css` (U) sont retirés, puisque CAL-h ne les modifie pas, et `src/backend/modules/planning/service.ts` est ajouté.
- `docs/guide/04-projets-vues.md` : CAL-h seul sur ses trois passages pendant son lot. Si CAL-i obtient une phrase dans ce guide (par sa Demande), elle passe après l'intégration de CAL-h (ordre : CAL-h, puis CAL-i) ; sinon, guide 16.
- CAL-h ne touche aucun fichier de CAL-j (`project-relay.ts`, `relay-text.ts`, `relay-guard.ts`, `projectfile/relay.ts`).

**Fichiers partagés avec d'autres chantiers actifs**
- `src/core/access/catalog.ts` : SM-11 (entrées `methods.*`) et CAL-h (la seule entrée `planning.workdays`) y écrivent des entrées disjointes. Dérogation au point 10 de l'étape 0 accordée par ORCH, comme pour CAL-k et SM-11 (D-173) ; ORCH résout à l'intégration.
- `tests/unit/access.test.ts` : SM-11 l'a sous condition (« uniquement une assertion rendue fausse », `SM-11-STUDIO-VERSIONS.md:105`), CAL-h aussi (même condition, seulement pour l'entrée `planning.workdays`). Aucune assertion n'est attendue rouge : la méthode neuve n'est ni « toujours permise » (plafond de 85, `:178`), ni dotée d'`equivalentTo` (liste fermée, `:44-52`), et la liste des groupes (`:508-511`) ne change pas. Même dérogation au point 10 que `catalog.ts`. **Ordre de passage** : si une assertion rougit dans les deux branches, le lot intégré en second se recale sur la version du premier et relève l'assertion au journal avant de la toucher ; ORCH vérifie à l'intégration. Fichier cité dans l'annonce P-6 à SM-11, avec `catalog.ts`.
- `src/backend/modules/access/service.ts` : CAL-h prend son rang dans la file du registre après CAL-g (intégré, D-174) ; UC08 est en pause ; annonces P-6 à IDENTITE, K, COORD, PIL et UC08.
- Rien dans `src/backend/modules/core/**`, `src/core/contracts/entities.ts`, `src/core/contracts/api/core.ts` ni `src/backend/api/dispatcher.ts` (SM-11).

**En-tête et colonnes du planning : les jours de l'équipe** (Q1 (1), fiche l.85 : « Ce qui ne nomme personne … compte avec les jours de l'équipe » ; Q8 : tout compte les lit)
- Calendrier : `calendarFor(null, calendriers, { asOf: aujourd'hui })`, sur les calendriers lus par le crochet unique (`decisionFor('workcal.get')` puis `loadCalendarsFor(compte décidé)`, D-121 ; `workcal.get` est toujours permise, `catalog.ts:441`). Ordre : projet porté (après H1), sinon équipe, sinon lundi à vendredi avec les fériés de métropole (Q3, Q7). Chaque jour prend son rythme : rythme daté de l'équipe (CAL-k, D-172) et périodes des personnes (CAL-r, D-166).
- **Plus de samedi ni de dimanche en dur** (`timeline-scale.ts:123` [LU]) : `Graduation.weekend` devient la partie non travaillée de l'équipe (`off` : journée, matin ou après-midi) ; `graduations` reçoit un calendrier facultatif ; sans calendrier, rien n'est grisé (PD-4 : jamais deviné).
- Une seule couche de bandes verticales sous toutes les lignes, jours consécutifs fusionnés, comme le repère d'aujourd'hui (`aria-hidden`, sans clic). **Aucun élément neuf ne porte la classe `.timeline-day` ni `.timeline-row`** : des e2e les comptent (`t8-planning-echelle-couloirs.spec.ts:81-87,129,161`, `tl3c-export-vues.spec.ts:170`, `tl3-filtres-complets.spec.ts:281` [LU]).
- Demi-journée (Q6 (a)) [PROPOSITION] : la moitié de la case est grisée, le matin à gauche, l'après-midi à droite.
- Grisé seulement à l'échelle « par jour » (20 px ou plus, comme le week-end d'avant, `timeline-scale.ts:38-39` [LU]) [PROPOSITION] ; « par semaine » et « par mois » : rien.
- La fenêtre du planning (3 jours avant, 7 après, 35 jours au moins, `TimelineView.tsx:66-69` [LU]) et les seuils d'« Automatique » (`AUTO_DAY_MAX_DAYS` 120) restent en jours du calendrier : ce sont des fenêtres d'écran (Q3).

**Sur chaque barre : les jours de sa personne** (Q1 : « les jours de la personne écrite comme responsable ; sinon … ceux de l'équipe » ; Q2 (1) : « jours grisés sur la ligne de Claire au planning, pour ceux qui lisent ce planning », « Paul devinera l'absence de Claire »)
- La personne est le responsable de l'élément (`assigneeOf(def, item)`, `compute.ts:71`, la règle des rappels de CAL-e) ; sans responsable, ou pour un nom sans jours notés : l'équipe. Les fermetures et fériés de l'équipe valent pour elle, sauf un jour qu'elle a noté travaillé (Q1, `calendarFor`).
- Une barre couvre toute la période de son élément (`TimelineView.tsx:119-120,132-141` [LU]) : un fond grisé y serait caché. Les jours non travaillés de sa personne sont donc dessinés **sur la barre**, pendant la période de l'élément (de son début à son échéance, bornes comprises), en hachure claire semi-transparente qui ne prend ni clic ni focus ; le titre de la barre reste lisible (capture e2e relue).
- [PROPOSITION, À DIRE] En dehors de la période de l'élément, la ligne ne montre que les bandes de l'équipe.
- Un jour « travaillé quand même » de la personne n'est pas hachuré sur sa barre, même quand l'équipe ferme ce jour-là.
- Les hachures ne viennent **que** de la réponse du serveur (ci-dessous). L'écran ne calcule jamais les jours d'une personne.

**Lecture par le serveur, pour les comptes à qui le droit est acquis sur le projet** (Q2 (1) ; D-158 et D-170 : le serveur décide ; D-60 (14) et D-114 : rien pour qui ne lit pas l'élément)
- Méthode de lecture neuve `planning.workdays({ projectId, viewKey, from, to })`, dans le module neuf `src/backend/modules/planning/` (aucune table, aucune migration, aucune écriture, aucun événement).
  - Le service lit les éléments du projet (`s.items.list`), la méthode (`s.projects.methodOf`) et les calendriers par le lecteur unique (`readCalendars`, D-142). Il calcule tout par une fonction pure du noyau, `planningDays`, dans le fichier neuf `src/core/domain/workday-spans.ts`.
  - `viewKey` désigne une vue Planning de la méthode : seuls les éléments de ses types sont lus (« ce planning »).
  - La période d'un élément est donnée par une seule fonction pure, `planningSpan` (même règle que `TimelineView.tsx:48-57` [LU] : début par les rôles début, date, échéance ; fin par échéance, date, début ; inversées, échangées). `TimelineView.tsx` l'emploie aussi, avec le même résultat (essai).
- **Fenêtre** : envoyée par l'écran (jours locaux, comme les dates de CAL-k), au plus 1 200 jours (l'échelle « par jour » dessine au plus 1 153 jours : `MAX_TOTAL_WIDTH` 30 000 ÷ 26 [LU]). Hors de 2000 à 2999 : aucun jour grisé.
  - Le serveur ne calcule aucun « aujourd'hui » : la Demande 5 (`todayOf` rend le jour UTC) ne s'applique pas ici.
  - `asOf` vaut le début de la fenêtre. Il est sans effet depuis CAL-r et CAL-k, et un essai le prouve.
- **Réponse** [PROPOSITION de forme] :
  - le projet et la fenêtre, redits pour le filtre ;
  - une entrée par **calendrier distinct**, jamais une par ligne : une **clé discriminée**, `{ kind: 'team' }` pour le calendrier de base (équipe ; projet porté après H1 ; jours de départ) ou `{ kind: 'person', name }` pour une personne (son nom tel qu'il est noté dans ses jours : « claire » et « Claire », écrits sur deux éléments, donnent une seule entrée) ; puis l'origine (`person`, `project`, `team` ou `default`) et les plages non travaillées fusionnées avec leur partie. **Jamais une chaîne qui mêle l'équipe et les noms** (une personne peut s'appeler « Équipe » : les noms sont libres, `method.ts:49`, `workcal.ts:182` [LU]), ni un rang, ni une empreinte (un rang dirait, après le filtre, combien de calendriers ont été retirés) ;
  - une ligne par élément vivant et daté qui touche la fenêtre : identifiant, clé du calendrier, nom écrit comme responsable (ou rien), période coupée à la fenêtre ;
  - les plages d'un calendrier sont limitées à la réunion des périodes de ses lignes.
  - Ni rythme, ni motif, ni date retirée, ni compte, ni « qui » ni « quand ».
  - Contrat strict : un calendrier envoyé par l'écran est refusé.
- **Catalogue** (K) : `r('Lire les jours non travaillés des responsables au planning', 'items', project())` [PROPOSITION : groupe « Objets », parce que « ceux qui lisent ce planning » lisent ses éléments ; l'autre lecture serait le groupe « Jours de travail »]. Jamais « toujours permise » : le plafond de 85 méthodes (`access.test.ts:178` [LU]) et la liste des groupes (`:508-511`) ne changent pas. Aucune `equivalentTo` : elle est réservée aux méthodes de rejeu (`catalog.ts:44-50`, `access.test.ts:44-52`, `collab-doc-contrats.test.ts:172-178` [LU]).
- **Qui reçoit la réponse** [LU] : la cible est `{ projectId }` seule, sans type ni objet (`targets.ts:138-145`). Une portée « type » ou « objet » ne la couvre jamais, une règle sans objet échoue (`decision.ts:53-63`, `:255-260`), et l'aperçu des droits rend alors « selon l'élément » (`decision.ts:312-320`). **Seul un droit acquis sans condition sur le projet ou l'espace fait passer l'appel** (lecture de tout le projet, du groupe « Objets » sur le projet, ou de la capacité `planning.workdays` elle-même). Tout autre appel serait refusé et inscrit au Journal (`access/service.ts:1137-1140`, `recordDenial`).
- **Lecture partielle** (`access/service.ts`, `MODULE_VIEWS` et `filterModuleView`, sur le modèle de `baselines.compare` et de `finance.workload`, `:259-284,1479-1494` [LU]) :
  - un compte qui ne lit pas tout l'espace ne reçoit que les lignes des éléments qu'il lit (`itemReader`) ;
  - chaque calendrier est ramené à la réunion des périodes de ses lignes gardées, et un calendrier sans ligne gardée disparaît ;
  - c'est une fonction pure du noyau (`workday-spans.ts`), essayée : son résultat est **identique** à `planningDays` calculé sur les seuls éléments lus (mêmes calendriers, aucune autre valeur) ;
  - le raccourci existant (`readsEveryItem(account, null)`, `:1422`) rend la réponse du module ;
  - ce filtre sert un compte à qui `planning.workdays` est accordé sur le projet mais qui ne lit pas chaque élément (par exemple la capacité `planning.workdays` avec la lecture d'un seul élément) ; il reste la garde du serveur quel que soit l'écran.
- **Conséquence voulue et bornée** :
  - Paul, qui lit le projet Alpha (droit acquis sur le projet) et donc l'élément de Claire, voit les jours non travaillés de Claire pendant la période de cet élément (Q2 (1)).
  - Sophie, qui ne lit aucun élément de Claire, ne reçoit rien d'elle : ni nom, ni calendrier, ni plage. Sa réponse est identique à celle d'un espace où Claire n'a aucun jour noté (Q2 (1) : « Sophie aura ces dates sur son disque sans les voir à l'écran »).
  - Ce n'est pas une règle de droit neuve : c'est l'issue que le propriétaire a acceptée en Q2 (1). La borne « pendant la période d'un élément lu » est une [PROPOSITION prudente, À DIRE].
- **Différence avec CAL-g, à écrire** : D-170 ne rend jamais une date, parce que la charge n'en a pas besoin. Le planning, lui, montre des jours, donc des dates. Q2 (1) les accorde « pour ceux qui lisent ce planning ».
- **Lecture à l'écran** (`use-plan-days.ts`, neuf ; gardes de T8 : `TimelineView.tsx`, `timeline-scale.ts` et `timeline-messages.ts` n'appellent rien et n'importent aucun contrat, `t8-sans-methode.test.ts:40-48` [LU]) :
  - le droit est lu sans trace (`decisionFor('planning.workdays', projectId)`), puis l'appel part par `callFor` sous le compte décidé (D-121) ;
  - **« oui » seulement : appel.** **« Selon l'élément » vaut « non »** pour cette méthode à cible projet, comme `callIfAllowed` (`permissions.ts:7-10,55-59`), `readDueRights` (`use-due-repeat.ts:35`) et le pilotage (`pilot-rights.tsx:11-14` : « une permission « selon l'élément » y est toujours refusée à l'appel ») : aucun appel, aucune hachure, et une phrase le dit. Échec : aucune hachure, une phrase, jamais d'exception ;
  - aucun refus inscrit au Journal, à aucun affichage ni à aucune relecture ;
  - relecture sur `workcal.*`, `access*` et toute écriture du projet ; aucune lecture hors de l'échelle « par jour » ni pour une fenêtre de plus de 1 200 jours.
- **Qui ne voit pas les hachures** [LU, À DIRE] : un compte dont le droit n'est pas acquis sans condition sur le projet. Les lecteurs limités à un type, à des éléments ou par une règle (« dont je suis responsable ») ne voient déjà aucun élément au planning : l'écran du projet s'abstient de lister (`ProjectPage.tsx:86-100`, `callOrIfAllowed`) ; rien ne change pour eux. Le cas visible est celui d'un lecteur par capacités nommées (`items.list` et `items.get`, forme de `t8-comptes-limites.spec.ts:139-146`) : il voit les barres sans hachure, avec la phrase. Q2 (1) n'est donc servi que pour les lecteurs du projet. Une voie plus large (aperçu des droits par type, cible `typeParam`) demande de changer `access.myPermissions`, qui ne prend qu'un projet (`contracts/api/access.ts:511`) : c'est à K, hors du lot (question au propriétaire, point (g)).
- F2 de CAL-f (échéance écrite par un compte limité pour la carte d'autrui) reste ouverte : cette lecture ne sert à aucune date écrite (D-164).

**Ce que l'écran dit** (Q1 : « l'écran dit quels jours ont servi »)
- Une phrase sous les réglages, à l'échelle « par jour » : en tête et en colonnes, les jours non travaillés de l'équipe (ou « lundi à vendredi, jours de départ », si l'équipe n'a rien réglé) ; sur chaque barre, ceux de la personne responsable pendant la période de l'élément, sinon ceux de l'équipe.
- Sur chaque barre, dans le titre et l'étiquette accessible :
  - l'origine des jours, pour les quatre origines du contrat (`WorkcalOrigin`, `workcal.ts:28` [LU]) : « jours de Claire », « jours de l'équipe », « jours de l'équipe (aucun jour noté pour Bob) », « lundi à vendredi (jours de départ) », et « jours du projet » (origine `project`, mots de `automation-run.ts:124` et `finance/workload.ts:243` [LU] ; elle n'apparaît qu'après la reprise H1, mais elle est livrée et essayée par CAL-h pour que la reprise ne touche aucune phrase) ;
  - les jours non travaillés de la période, en plages courtes : au plus cinq, puis « et N autres » [PROPOSITION].
  - Les titres de groupe de T8 ne changent pas (`groupTitle`, comparé mot pour mot par `t8-planning-textes.test.ts`).
- Jours de travail non lus (refus, échec, coffre verrouillé avec `callerChecked`) : « Les jours de travail ne se lisent pas depuis ce poste : rien n'est grisé. » On ne revient jamais au samedi et au dimanche.
- Hachures non lues, deux phrases distinctes, les colonnes de l'équipe restent [PROPOSITION de mots] :
  - droit « non » ou « selon l'élément » : « Avec vos droits sur ce projet, les jours non travaillés des responsables ne se lisent pas : les barres ne sont pas hachurées. » ;
  - échec : « Les jours non travaillés des responsables n'ont pas pu être lus : les barres ne sont pas hachurées. »
- Mots : « jours non travaillés », jamais « absence » (constat 1) ; aucun « (s) » ; aucun mot interdit par `t8-planning-textes.test.ts:42-43` (`workflow`, `objet`, `trait`, `Studio`, `dérogation`).

**Passé et corrections** (Q3 : « le passé et le Journal ne sont jamais recalculés »)
- Depuis CAL-k (D-172), le rythme de l'équipe est daté (`workcal-resolve.ts`, `teamPeriods` et `teamInputAt` [LU]). Un rythme nouveau ne change donc ni le grisé ni les écarts des jours passés (essai). Le défaut relevé (« recompté sur le passé avec le rythme actuel ») est levé par CAL-k.
- Restent des corrections du passé, déjà dites par D-170 et D-172 [À DIRE] :
  - la case Alsace-Moselle, qui n'est pas datée ;
  - une fermeture, une absence ou un jour travaillé saisi ou retiré sur une date passée ;
  - un rythme daté dont le « à partir du » est passé, et le retrait d'une période déjà commencée (guide 13, `:275-277` [LU]).
  - Elles changent le grisé et les écarts de ces jours. Un essai fige le comportement retenu : une fermeture posée après coup sur une date passée.
- Lire n'écrit rien, aucun événement n'est créé ; l'instantané d'une référence et le Journal ne sont jamais réécrits.

**Références : écarts « +N jours » en jours de travail** (Q3 (1), fiche l.144 : « d'abord la règle (jeudi 6), puis les rappels, les boutons et les références » ; D-132 (2))
- **Jours de l'équipe, jamais ceux d'une personne** : Q1 (1), recommandation retenue par D-136, fiche l.85 mot pour mot. Tous les lecteurs voient le même nombre, aucune donnée personnelle n'est montrée, aucune lecture serveur neuve n'est nécessaire.
- **Façon de compter** [PROPOSITION], même compte que « en retard de N jours » de CAL-e (`compute.ts:60` [LU]) :
  - l'écart est le nombre de jours de travail de l'intervalle ]date de la référence, date actuelle], date de la référence exclue ;
  - il est négatif dans l'autre sens, et l'écart inverse est exactement l'opposé ;
  - exemples : lundi 1er → lundi 15 mars 2027, lundi à vendredi : +10 (+14 en jours du calendrier) ; vendredi 7 → lundi 10 août 2026 : +1 ; samedi 8 → dimanche 9 août 2026 : 0.
- **Demi-journée** [PROPOSITION, À DIRE] : Q6 (a) dit 1 pour une alerte et 0,5 pour la charge, et un écart de référence n'est ni l'un ni l'autre. On compte 1, comme « en retard de N jours » (`countWorkdays`, `workdays.ts:231-233,265-270` [LU]).
- **« 0 jour de travail »** (date déplacée d'un jour non travaillé à un autre) : écrit, sans couleur d'alerte. La couleur `text-warning` suit l'écart en jours de travail strictement positif.
- **Jalons** (dates prévues comparées, EC-27) : même règle.
- **Restent en jours du calendrier** (Q3) : les dates ; la date suggérée et la durée indicative des jalons (R-11, D-133) ; les formules ; le champ « Impact sur le délai (jours) », donnée de méthode ; le champ `days` de `baselines.compare`. Le contrat, le serveur et `core/domain/baselines.ts` ne changent pas (`src/backend/modules/core/**` est à SM-11 ; `baselines.compare` n'a qu'un lecteur, `BaselinesTab.tsx:291` [LU]).
- **Où se fait le calcul** : à l'écran, dans `BaselinesTab.tsx`, par la fonction pure `workdayGap`, à partir des deux dates déjà rendues.
  - `workdayGap` vit dans `workday-spans.ts` (neuf), et non dans `core/domain/baselines.ts` de R : aucun passage sur ce fichier.
  - Les jours de l'équipe sont lus par le crochet unique (droit lu, puis `loadCalendarsFor`).
- **Où se voit l'onglet** [LU] : « Références » n'existe que dans un projet dont la méthode a un type « changement » (`hasChangeType`, `BaselinesTab.tsx:21-23` ; `ProjectPage.tsx:241`), par exemple `builtin.phases` (`phases-1.3.0.ts:103`) ; jamais dans `builtin.simple`.
- **Repli** (précédent CAL-e) : jours non lus → écart du serveur en jours du calendrier, et la phrase le dit. Date hors de 2000 à 2999 → cette ligne reste en jours du calendrier.
- **Mots** : « +10 jours de travail », « −1 jour de travail », « 0 jour de travail ». Phrase : « Les écarts sont comptés en jours de travail de l'équipe ; les dates restent celles du calendrier. »

**F3 de CAL-f : « tombe un jour non travaillé » pour l'échéance qui se répète** (Q4 (a) : « une date n'est jamais déplacée, l'écran dit « tombe un jour non travaillé » » ; D-164)
- La cadence ne change pas (D-164). Non touchés : `automation-due.ts`, `automation-dates.ts`, `DueRepeatSection.tsx`, `DueRepeatLayer.tsx`, `DueOccurrencesDialog.tsx`. Le passé n'est jamais recalculé.
- **Lecture des jours** : `loadDueDays(me, aujourd'hui)` (CAL-f), **avant** l'avance (ordre fixe (a) de `automation-due.ts:10-12` [LU] : tout se lit avant d'écrire), puis passée à `readButtonContext` (`dueDays`, facultatif). Cette lecture ne lève jamais, et « selon l'élément » y vaut déjà « non » (`use-automations.ts:77-88` [LU]).
- **Personne** : le responsable de la **carte créée** (`out.next`, lue par `assigneeOf(ctx, out.next)`, valeur par défaut du champ comprise), sinon l'équipe. C'est le correctif de la relance 2 de CAL-f (« la personne est lue sur la carte créée »).
- **Phrase** ajoutée au message de `dueAdvanced`, et à celui de `duePartial` quand la carte suivante existe. Mots [PROPOSITION] : « Cette date tombe un jour non travaillé (jours de Claire) : elle n'est pas déplacée. » Rien n'est ajouté à `dueRefused`, à `dueLentRefused` ni à l'annulation.
- **Rien n'est ajouté** :
  - quand l'échéance suivante tombe un jour travaillé ;
  - quand les jours ne se lisent pas (compte limité pour la carte d'une autre personne, refus, échec : D-164, jamais deviné) [À DIRE] ;
  - hors de 2000 à 2999 : la `RangeError` est attrapée, même repli que `reminderWork` (`compute.ts:55-66` [LU]).
  - Sans rien à dire, le message reste mot pour mot (`t11-echeance-ecrans.test.ts:90-112`).
- **Gardes à tenir** (balayages relus [LU]) : `t11-balayage` (`SCANNED` comprend `use-due-repeat.ts` et `automation-due-messages.ts` : aucune méthode interdite, aucune minuterie, aucun import dynamique) ; `t12-chemins-evenements` (aucune publication) ; `d3-terminee-sans-effet` et `t4-sans-effet` (aucune lecture neuve de la marque « Terminé » ni de l'archive).

**Phrases rendues fausses par ce lot** (attribuées à CAL-h : l'écran doit dire vrai)
- `COPY_NOTE` (`people-workdays-messages.ts:14-15` [LU]) dit que les dates « ne s'affichent que pour la personne, pour l'Administrateur et pour les comptes qui lisent tout l'espace ».
- Le guide 13 dit, `:247-248`, « Un compte limité à un projet ne voit à l'écran que ses propres jours », et, `:253-255`, « sur le disque, jamais à l'écran » [LU].
- Après CAL-h, qui lit un projet voit les jours non travaillés de la personne responsable d'un élément pendant sa période. CAL-h corrige ces trois passages, avec la borne (« pour les comptes qui lisent le projet ») et garde la sous-chaîne « copiées sur les ordinateurs de toute l'équipe » (`cal-jours-comptes.spec.ts:47` [LU]).

**Hors du lot : ORCH à l'intégration**
- Phrase de transition : `TEAM_PHRASE` (`workdays-messages.ts:17`), `ONLY_RECORDED_NOTE` (`people-workdays-messages.ts:12-13`), guide 13 « Limite actuelle » (`:257-265`) et la phrase de l'équipe, aujourd'hui à `:288` (`:281` sur `434f8f69`, `:277` dans la consigne : lignes décalées par CAL-k et son correctif) [LU], et guide 04 `:844` (« le planning et les autres nombres restent comptés en jours du calendrier pour l'instant »).
- `docs/CONTRACTS.md` : une ligne (module `planning`, `planning.workdays`, entrée du catalogue, filtre de `access/service.ts`, `workday-spans.ts`, `Graduation.off`).
- Avis à U : la règle `.timeline-day.weekend` de `styles.css:300` n'a plus d'effet, puisque la classe n'est plus émise. Son retrait passe par U ou par un moment B.
- Demande H1 (reprise du projet emprunté, titulaire unique ORCH, texte et ordre de passage ci-dessus).

**Points à dire au propriétaire avec la livraison** (non bloquants ; propositions réversibles)
- (a) Sur une ligne, les jours d'une personne ne sont montrés que pendant la période de l'élément ; ailleurs, ce sont ceux de l'équipe.
- (b) Le grisé n'existe qu'à l'échelle « par jour ».
- (c) Les écarts des références comptent avec les jours de l'équipe (lecture de Q1 (1)), et une demi-journée y compte 1.
- (d) Les corrections du passé (Alsace-Moselle, fermeture, absence ou rythme saisis sur une date passée) changent le grisé et les écarts de ces jours.
- (e) Un compte limité ne voit pas « tombe un jour non travaillé » pour la carte d'une autre personne dont il ne lit pas les jours (F2 ouverte).
- (f) Un projet emprunté reste compté avec les jours de l'emprunteur jusqu'à la reprise H1, faite par ORCH à l'intégration du second de CAL-h et CAL-i.
- (g) Les hachures des personnes ne sont servies qu'aux comptes qui lisent le projet (droit acquis sans condition). Un lecteur par capacités nommées voit les barres sans hachure, avec une phrase ; les lecteurs limités à un type, à des éléments ou par une règle ne voient déjà aucun élément au planning. Q2 (1) (« pour ceux qui lisent ce planning ») est donc servi en partie ; l'élargir demande un changement de l'aperçu des droits (K).

**Bornes**
- Un calcul par calendrier distinct, jamais par ligne ; fenêtre de 1 200 jours au plus ; nombre de plages au plus égal au nombre de jours dessinés ; un jour hors de 2000 à 2999 n'est jamais grisé, et rien ne lève d'exception ; essai borné, sans mesure de temps.
- `timeline-scale.ts` ne fait que placer en pixels. La logique d'un jour vient de `workdays.ts` (non modifié), par `workday-spans.ts`.
- `t8-sans-effet.test.ts:145-165` [LU] : aucun fichier du serveur ne cite `timeline-scale`, `card-groups` ni les autres noms de T8, même en commentaire, et `workday-spans.ts` n'en porte aucun.

**UC** : UC-16 (planning, échéance qui se répète), UC-19 (écarts des références) et UC-36 (lecture partielle sans fuite), à ne dire « couverts » que sur les preuves du lot. UC-15 n'est pas touché.

**Estimation** : 22 à 40 $ [H], hypothèse non calibrée. Le brouillon disait 15 à 28 $ ; s'y ajoutent la lecture serveur, son filtre d'accès et ses essais de fuite. La reprise H1 est hors du lot (ORCH).

#### Suite donnée aux défauts relevés sur le brouillon (v1 ; vérifiés d'abord dans le code de `434f8f69`)

1. **Écart recompté sur le passé avec le rythme actuel** (moyenne). Vérifié : depuis CAL-k, `calendarFor` date le rythme de l'équipe (`teamPeriods`, `teamInputAt`) ; la ligne citée par le relecteur (`workcal-resolve.ts:151`, rythme unique) n'existe plus sous cette forme. Défaut levé par CAL-k ; restent les corrections du passé (CAL-g, CAL-k), dites [À DIRE] ; essais : rythme daté qui ne change aucun écart ni aucun grisé passé, fermeture posée après coup qui change ce jour (figé). Même règle pour le grisé des jours passés.
2. **`styles.css` remplacé** (basse). Vérifié : CH-48 (registre `:1249`, « par ajouts seulement »), `U-ergonomie.md:252`, précédent `timeline-scale.css:1`. `styles.css` est retiré de la liste et de l'annonce à U ; les règles neuves vont dans `timeline-days.css` (neuf, importé par `TimelineView.tsx`) ; `:300` reste, avis à U.
3. **F3, avance partielle** (basse). Vérifié : `use-due-repeat.ts:100` (`duePartial(out.next ? out.nextDue : null, …)`), `automation-due.ts:144` (`result.next = copy.item`, puis statut `partial`). La phrase est ajoutée à `duePartial` quand la carte suivante existe ; essai 6.
4. **Demi-journées dans l'écart** (basse). Vérifié : `countWorkdays` compte 1 dès une demi-journée (`workdays.ts:231-233,265-270`), `workWeightBetween` 0,5 (`:253-262`). Règle écrite : 1, [PROPOSITION, À DIRE] ; essai 2 (+5, et non 4,5).
5. **`BaselinesTab.tsx`, liste « uniquement » incomplète** (basse). Vérifié : `gap()` `:37-40`, `Comparison` `:99`, appels et `text-warning` `:149` et `:177`. Liste complétée ; essai « 0 jour de travail » sans couleur d'alerte ; `pil-boutons-droits.test.ts` attribué sous condition, et cité dans l'annonce à PIL.
6. **D-169 pris, état de CAL-f périmé, conditions contradictoires** (basse). Vérifié : D-169 = relance 2 de CAL-f ; CAL-f intégré par D-171 ; D-173 = SM-11 ; D-174 = intégration de CAL-g et CAL-k (en cours). Numéro de lancement D-175 ; une seule condition (CAL-f intégré) ; noms importés relus sur `434f8f69` et à relire à l'étape 0.
7. **Compte limité au planning** (moyenne). Vérifié : `dueDaysFrom` (`automation-run.ts:131-151`) et `workcal.get` réduit (`read.ts:162`) ne donnent à un compte limité que sa propre ligne ; `workcal.people` est une lecture d'espace (`catalog.ts:448`). Première voie retenue : lecture par le serveur (`planning.workdays`, filtre de `access/service.ts`), présentée comme l'issue acceptée en Q2 (1) et non comme une règle neuve ; la condition « rien de neuf côté serveur » est retirée ; UC-16 n'est dit couvert pour ce cas que sur l'essai e2e en équipe (essai 9) et l'essai de fuite (essai 4). Bornée en v3 aux comptes qui lisent le projet (voir la relecture du lancement, défaut 1).
8. **F3, personne prise sur la carte cochée** (moyenne). Vérifié : `automation-due.ts:140-144` (`runCardCopy` sur `{ ...item, fields }`, `result.next = copy.item`), `card-copy.ts:44` (champ nul omis), `fields.ts:95,101-108` (valeur par défaut posée quand la clé manque). La personne est le responsable de la carte créée (`assigneeOf(ctx, out.next)`) ; essai 7, sur le vrai module.
9. **F3, date hors de 2000 à 2999 et avance partielle** (basse). Vérifié : `use-due-repeat.ts:101-102` (le `catch` remplace le message par `dueRefused`), `workdays.ts:113` (`RangeError`), `automation-dates.ts:105-106` (`advanceDates` sans borne d'années). Le contrôle de l'échéance suivante est fait dans un `try` et ne lève jamais ; hors bornes, rien n'est ajouté ; avance partielle : voir 3 ; essai 6.
10. **Une phrase générale ne dit pas, ligne par ligne, quels jours ont servi** (basse). Vérifié : `calendarFor` rend `origin` et `person` (`workcal-resolve.ts`), sans les montrer à la ligne. L'origine est dite sur chaque barre (titre et étiquette accessible) ; essai 5.
11. **D-169 pris ; F3 sans fonction au registre** (basse). Numéro D-175 ; F3 inscrite dans `CAL.planning-jours` (`use-due-repeat.ts`, `automation-due-messages.ts`).

Constats neufs de la v2, corrigés ci-dessus :
- Une barre couvre toute la période de son élément : le grisé d'une personne « sur sa ligne » doit être dessiné sur la barre, sinon il est caché.
- `COPY_NOTE` et le guide 13 (`:247-248`, `:253-255`) deviendraient faux (« jamais à l'écran ») : attribués à CAL-h.
- La phrase de l'équipe du guide 13 n'est plus à `:277` (consigne) : `:281` sur `434f8f69`, `:288` sur `3e66a521`.
- Gardes de T8 : `TimelineView.tsx`, `timeline-scale.ts` et `timeline-messages.ts` n'appellent rien et n'importent aucun contrat (`t8-sans-methode.test.ts:40-48`) ; aucun fichier du serveur ne cite un nom de T8, même en commentaire (`t8-sans-effet.test.ts:145-165`) ; aucun élément neuf ne porte `.timeline-day` ni `.timeline-row`.
- `workdayGap` est placé hors de `core/domain/baselines.ts` (R) : aucun passage sur ce fichier.
- Le contrat, le module et le crochet des jours de travail sont tenus par CAL-i : la lecture serveur va dans un module neuf, et l'exception de frontière est écrite par ORCH au lancement. Aucun fichier n'est modifié en commun avec CAL-i hors la fiche.

#### Relecture du lancement (D-175)

Deux relecteurs, neuf défauts (cinq du premier, R1-1 à R1-5 ; quatre du second, R2-1 à R2-4), chacun revérifié dans le code de `3e66a521` avant correction.

- **R1-1 (haute) « Selon l'élément » déclenche l'appel : refus au Journal à chaque affichage ; essai 4 (b) impossible** — **retenu.** Vérifié : cible `{ projectId }` seule (`targets.ts:138-145`), portée type ou objet qui ne la couvre pas et règle sans objet qui échoue (`decision.ts:53-63,255-260`), aperçu `partial` (`:312-320`), refus inscrit par `recordDenial` (`access/service.ts:1137-1140`) ; précédents `permissions.ts:7-10,55-59`, `use-due-repeat.ts:35`, `pilot-rights.tsx:11-14`. Correction : « selon l'élément » vaut « non » (aucun appel, aucune hachure, phrase des droits) ; essai 5 « partial : zéro appel » ; essai 4 (b) avec la capacité `planning.workdays` pour Basile et sa précondition `granted` ; essai 4 (g) fige `partial`/`partial`/`denied` ; essai 9 avec Rémi (type) et Lou (capacités) ; intitulé « pour tout lecteur de l'élément » retiré ; limite (g) [À DIRE]. Constat ajouté : les lecteurs par type, par élément ou sous règle ne voient déjà aucun élément au planning (`ProjectPage.tsx:86-100`), le cas visible est le lecteur par capacités. Variante « cible avec `typeParam` » **écartée** : l'aperçu des droits ne prend qu'un projet (`contracts/api/access.ts:511`), l'écran ne saurait pas sans trace si un type passe ; c'est à K (point (g)).
- **R1-2 (moyenne) Reprise du projet emprunté à deux responsables, I2 oublie le service du planning** — **retenu.** Vérifié : H1 (ORCH) contre I2 (`CAL-i-v2.md:45,352-358,664-667`) ; I2 ne nomme pas `planning/service.ts`, qui garderait `readCalendars(db)` ; `calendarFor` donne alors l'équipe locale à une personne inconnue localement (`workcal-resolve.ts:138-145`). Correction : titulaire unique ORCH, à l'intégration du second lot, quel que soit l'ordre ; périmètre : les trois lecteurs d'écran et `planning/service.ts` (`readCalendars(db, { projectId })`, même nom, exception inchangée) ; essais d'ORCH « projet emprunté : en-tête et hachures avec les mêmes jours portés » ; limite (f) écrite par CAL-h seul ; texte identique pour les deux fiches et liste des changements à reporter dans la section CAL-i (I2 retirée, bloc de reprise retiré, `:45` réécrite, `baselines.ts` et `styles.css` retirés de `:699`).
- **R1-3 (basse) e2e 9 sans fériés retirés : J+3 tombe aujourd'hui le 11 novembre** — **retenu.** Vérifié : J = 2026-11-08, J+3 = 2026-11-11 (mercredi), férié proposé d'office (Q7) ; règle commune, fiche `:559-561`. Correction : fériés retirés pour y−1, y et y+1, aucune fermeture ; en-tête non grisé à J+3 ; barre de Claire non hachurée à J+2 ni à J+4 ; barre témoin sans responsable sans hachure.
- **R1-4 (basse) Essai 1 : « sept jours sur sept, seul le 03 » faux sur 14 jours (11 novembre)** — **retenu.** Vérifié : fenêtre 2026-11-02 → 2026-11-15, mercredi 11 férié d'office. Correction : deux cas écrits d'après le calendrier posé : fériés d'office, le 03 et le 11 ; fériés de 2026 retirés, le 03 seul.
- **R1-5 (basse) `tests/unit/access.test.ts` attribué sous condition à CAL-h et à SM-11 sans passage déclaré** — **retenu.** Vérifié : `SM-11-STUDIO-VERSIONS.md:105`. Correction : ajouté aux fichiers partagés avec SM-11 (même dérogation au point 10 que `catalog.ts`, aucune assertion attendue rouge, le lot intégré en second se recale et relève l'assertion avant d'y toucher), cité au point 10, dans l'annonce P-6 à SM-11 et dans la liste fermée.
- **R2-1 (moyenne) Même défaut que R1-1, avec Lou (capacités) et la variante `equivalentTo`** — **retenu**, corrigé avec R1-1 ; Lou entre dans l'essai 4 (g) et l'e2e 9, et dans la limite (g). Variante « `equivalentTo: 'items.list'` » **écartée** : `equivalentTo` est réservée aux méthodes de rejeu (`catalog.ts:44-50`), et deux essais le gardent (`access.test.ts:44-52`, `collab-doc-contrats.test.ts:172-178`) ; elle ne servirait d'ailleurs pas les lecteurs par type (cible sans type).
- **R2-2 (moyenne) Même défaut que R1-2 (deux responsables, service oublié, jours de Claire faux chez l'emprunteuse)** — **retenu**, corrigé avec R1-2 ; ajout : l'origine `project` (« jours du projet ») est livrée et essayée par CAL-h, pour que la reprise ne touche aucune phrase.
- **R2-3 (basse) Clé « équipe » mêlée aux noms libres** — **retenu.** Vérifié : noms libres (`method.ts:49`, `workcal.ts:182`). Correction : clé discriminée `{ kind: 'team' } | { kind: 'person', name }`, jamais une chaîne mêlée, ni un rang (il trahirait, après le filtre, le nombre de calendriers retirés), ni une empreinte ; essais 1, 3 et 5 avec une personne nommée « Équipe ».
- **R2-4 (basse) e2e 8 : références mesurées dans un projet `builtin.simple`, sans onglet Références** — **retenu.** Vérifié : `hasChangeType` (`BaselinesTab.tsx:21-23`), `ProjectPage.tsx:241`, aucun trait « change » dans `simple-1.6.0.ts:30,87,101,118`, un dans `phases-1.3.0.ts:103`. Correction : les deux cas de références se font dans un second projet `builtin.phases` (livrable et jalon « cadrage », comme `baselines.spec.ts`) ; attendus inchangés (+12 et +14).

## Décisions d'ORCH avant CAL-i (2026-11-08, D-177 ; réversibles)

Lot lancé après l'intégration de CAL-g et CAL-k (D-174), en parallèle de CAL-h (D-175). Fiche préparée par trois workflows d'ORCH (révision sur le code, relectures adverses : vingt défauts du brouillon, douze de la v3, huit de la proposition I1, tous vérifiés dans le code et corrigés ; « Première relecture », « Relecture du lancement » et « Relecture de la condition I1 » ci-dessous). **Condition I1 remplie** par le passage nominatif d'ORCH (D-177, en autonomie D-147 ; SD et K sans session) : CAL-i la fait dans son lot (étape I1), avant tout autre code de CAL-i. Marques : [LU] relu sur le code ; [VÉRIFIÉ] constaté par une sonde ; [P] proposition réversible d'ORCH ; [H] hypothèse non calibrée ; [À VÉRIFIER] point de l'étape 0 ou d'un essai ; (a) à (k) points à dire au propriétaire. Le lot n'écrit dans cette fiche que « Journal du lot CAL-i », « Demandes du lot CAL-i » (I1, I3…) et « Limites du lot CAL-i ».

### CAL-i (les jours de travail voyagent avec un projet prêté), d'après D-136 Q1, Q2 (1), Q3, Q5 (a), Q6 (a)

#### Sources et précédents suivis

**Réponses du propriétaire, qui priment** (fiche, l.25-36).
- Q5 (a) : « les jours de l'équipe et les absences des personnes nommées voyagent dans le fichier, dates seules, en lecture seule chez l'emprunteur, montrés dans « Voir ce qui voyage » avant le prêt ». Selon la fiche (l.180), « Marie compte alors comme Paul ».
- Q1 : « l'écran dit quels jours ont servi ».
- Q3 : « le passé et le Journal ne sont jamais recalculés ».
- Q6 (a) : demi-journées.
- Q2 (1) : « jours grisés sur la ligne de Claire au planning, pour ceux qui lisent ce planning ». « Paul devinera l'absence de Claire. » « Sophie aura ces dates sur son disque sans les voir à l'écran. » L'exception à D-60 (14) et D-114 n'est accordée que pour les postes **de l'équipe de la personne**.

**Précédents d'ORCH.**
- D-142 : un seul lecteur serveur (`workcal/read.ts`) et un seul crochet d'écran (`renderer/api/workcal.ts`). Le droit est lu, puis l'appel passe par `decisionFor` et `callFor` (D-121).
- D-158 : le serveur résout lui-même le calendrier.
- D-164 et D-166 : l'écran ne devine jamais une date écrite. Il n'agit pas au lieu de deviner (PD-4).
- D-170 (CAL-g) : les vrais jours pour tout lecteur. Rien n'est montré pour une personne dont un lecteur partiel ne lit aucun élément. Jamais une date dans une réponse de la charge.
- D-172 (CAL-k) : le rythme de l'équipe est daté. Pour un projet porté, sa propre équipe sert de base, avec ses rythmes datés.
- CAL-r : chaque jour compté prend le rythme en vigueur ce jour-là.
- CAL-b : l'ordre de `calendarFor`, inchangé ; CAL-i choisit seulement les calendriers qu'il lui passe.

#### Lancement, ordre et coordination

- **Lancement.** Sous **D-177**, par son propre commit de lancement, en parallèle de CAL-h.
  - D-175 est le lancement de CAL-h seul (commit `b05eade8` ; `docs/DECISIONS.md:183` à `45c08203` : « CAL-i : préparé (fiche v3), lancement après la voie technique de la condition I1 »). D-176 est SM-11 (`:184`). D-177 est le prochain numéro libre à `45c08203` ; si un autre est pris d'ici là, le suivant libre, cité à l'étape 0.
  - **Condition I1 remplie** par le passage nominatif d'ORCH sur `src/backend/modules/types.ts`, `src/backend/modules/sync/station.ts` et `src/backend/modules/sync/realign.ts` (D-177, en autonomie D-147). Le commit de lancement D-177 porte la décision, les annonces P-6 (SD, K, COORD, SM-11 et les autres titulaires), l'entrée nominative du passage au registre et les lignes `CAL-JOURS-DE-TRAVAIL` et `CAL.pret-jours`.
  - Départ : la tête de `claude/scr-integration` qui contient CAL-g et CAL-k intégrés (D-174), le lancement de CAL-h (D-175), D-176 et le commit de lancement D-177. Le SHA est cité à l'étape 0.
  - Branche : `claude/cal-i-pret-jours`.
  - Estimation : 40 à 65 $ [H], hypothèse non calibrée (I1 comprise, + 5 à 10 $ ; la v3 disait 35 à 55 $, la v2 30 à 50 $).
- **CAL-h et CAL-i : aucun fichier modifié en commun hors la fiche.** Les fichiers de CAL-h ne sont repris, pour le projet emprunté, que par la Demande H1, dont le seul titulaire est ORCH (plus bas).
- **Un seul titulaire pendant le lot : CAL-i.** Il tient :
  - `src/core/contracts/api/workcal.ts` ;
  - `src/backend/modules/workcal/**` ;
  - `src/renderer/api/workcal.ts` ;
  - le numéro de migration `workcal.0004`.

  CAL-h ne modifie pas ces fichiers. Sa lecture serveur (`planning.workdays`) vit dans son module neuf `src/backend/modules/planning/`, qui importe `readCalendars` par l'exception nominative `backend/modules/planning/service.ts → backend/modules/workcal/read.ts` écrite par ORCH dans le commit de lancement de CAL-h (D-175 ; `scripts/check-boundaries.mjs:46-48` à `45c08203`). CAL-i garde `readCalendars(db)`, `readCalendarOf`, `loadCalendarsFor` et `loadDueDays` appelables sans projet (paramètres ajoutés facultatifs). Tout autre besoin de CAL-h dans cette zone passe par une Demande adressée à CAL-i.

  Personne ne modifie `src/core/domain/workcal-resolve.ts` : `calendarFor` sait déjà lire un projet porté. Toute autre migration `workcal` prendra le numéro 0005, après l'intégration de CAL-i.
- **CAL-j part après l'intégration de CAL-i et de la Demande 5.**
  - La Demande 5 corrige `todayOf`, qui rend le jour UTC (`projectfile/relay.ts:59-62` [LU]).
  - CAL-j modifie le même fichier que CAL-i (`listRelays`). Il étendra l'exception `projectfile/relay.ts → workcal/read.ts` que CAL-i ouvre.
  - CAL-i ne touche ni `todayOf`, ni `judgeUntil`, ni le calcul de l'échéance du prêt.
- **Aucune intégration partielle.**
  - Les signatures changent par ajouts facultatifs : CAL-h compile avec ou sans CAL-i.
  - La migration part avec le lot complet, après la relecture adverse. Une migration intégrée est figée (`workcal/migrations.ts:1`, `migrations-frozen`).
- **Fiche.** Le lot n'écrit dans la fiche que « Journal du lot CAL-i », « Demandes du lot CAL-i » (I1, I3…) et « Limites du lot CAL-i ».

#### Première étape : la Demande 6, avant tout autre code

**Le défaut** [VÉRIFIÉ par sonde à `434f8f69`, fichiers inchangés à `3e66a521`].
- Une table de portée `account` absente des exclusions de principe est classée `carried`. En effet, `scopedTables` ne saute que la portée `workspace` (`sync/scopes.ts:102`), et `classifyTables` (`projectfile/select.ts:52-70`) teste `carried` avant `workspace`.
- Cette table n'est ensuite jamais collectée : `scopeQuery` rend `null`, puis `continue` (`select.ts:307-308`).
- Dans ce cas, `verify.ts:110` rendrait `schema_differs`.
- Constaté sur une table d'essai `essai_compte` : `{"kind":"carried","scope":{"kind":"account",…}}`.

**Le correctif.**
- Un essai rouge est constaté et commité, puis le correctif minimal de `classifyTables` est fait.
- Une table de portée `account` qui n'est pas une exclusion de principe est classée `workspace` : elle n'est jamais reprise.
- Les exclusions de principe passent d'abord : `ui_preferences` reste `excluded`.

**Aucun classement existant ne change** [VÉRIFIÉ].
- `ui_preferences` est la seule table de portée compte (`ui/index.ts:64`).
- 51 tables sont reprises aujourd'hui. Il y en aura 52 avec la copie, pour un plafond de 64 (`project-file.ts:30`).

#### Écrivain de la copie : projectfile déclenche, workcal écrit

**Le crochet.**
- `DepositRelay` (`shared.ts:83`) reçoit un crochet facultatif `prepare()`. Il rend une fonction de retour arrière.
- `depositProject` l'appelle à la fin des contrôles passés à `fabricateProjectFile` (`shared.ts:143-156`). Ces contrôles s'exécutent avant `collectProject` (`service.ts:255-257` [LU]) : la copie est donc dans la collecte.

**Le retour arrière.** Il est appelé sur tout échec qui suit :
- une fabrication refusée après la collecte (projet trop gros, méthode introuvable, valeur illisible) ;
- un échec de `open` (ligne de relais) ;
- un échec d'écriture du fichier (branche `abort`, `shared.ts:230`).

Un don refusé n'écrit rien : l'empreinte de la base reste identique.

**Qui écrit.**
- `giveProject` (`relay.ts:141-218`) passe le crochet.
- Le seul écrivain propre de la table est `src/backend/modules/workcal/lent.ts` (`prepareLentCopy`). Il est importé par l'exception nominative `projectfile/relay.ts → workcal/lent.ts`. La mise à jour par un fichier (F3, `update.ts`) et la création (`apply.ts`) écrivent aussi les lignes reçues, comme pour toute table reprise.

**Quand.**
- **Prêt** (date de fin remplie) : la copie est écrite ou remplacée dans la base du prêteur, seulement si son contenu (genre, nom, données ; jamais l'`id`) diffère de la copie en place.
- **Don définitif** : toute copie antérieure du projet est retirée de la base du prêteur, et le fichier n'en porte aucune ligne. [P, point (a)]
- **La copie est un instantané du jour du prêt.** Seul un nouveau prêt la met à jour. « Enregistrer », « Exporter », « Rendre », « Prolonger » et la mise à jour ne l'écrivent jamais. [P, point (i)]
- Réécrire ou retirer la copie chez le prêteur ne gêne jamais un retour attendu : la copie est hors de l'état commun (section suivante).

**Sans événement.**
- L'écriture se fait dans une transaction, sans événement. C'est une **dérogation à la règle 2 de `docs/CONTRACTS.md:33`**, limitée à cette copie. Précédent : le fichier du don, `relay.ts:135-140`.
- La trace du don `relay_given` suffit (`relay.ts:210`, résumé fixe).
- Aucune date ni aucun nom de la copie n'entre dans un événement.
- ORCH écrit la dérogation dans la ligne de `docs/CONTRACTS.md`, à l'intégration (précédent de CAL-g).

**Taille.** `data` est bornée. Une copie qui dépasse la borne refuse le prêt avec une phrase, et rien n'est écrit. Jamais une copie tronquée en silence. [P]

#### Ce que portent les fichiers, et l'état commun : une règle nommée

C'est le correctif des défauts « prêts en cours avant la mise à jour », « copie qui part avec chaque enregistrement » et « copie réécrite chez le prêteur ».

**Les faits** [LU].
- L'état commun d'un relais est l'empreinte `canonicalRows` des tables collectées (`service.ts:308`), gardée sur la ligne du don et du retour (`relay.ts:183`, `:350`), et comparée par U4 à la mise à jour (`update.ts:120-121`).
- `canonicalRows` hache le nom et les colonnes de chaque table, même vide (`project-relay.ts:214-219`), et toute table reprise est collectée, même vide (`select.ts:339`).
- Sans règle, trois refus `changed_here` faux (« Le projet a changé sur ce poste depuis qu'il a été donné », `project-file.ts:111`) :
  - un prêt fait avant la mise à jour et rendu après (la table neuve, vide, change l'empreinte) ;
  - une copie rendue avant la mise à jour (F3D), que plus aucun prêt ne rouvre (U4 jugé contre la ligne `handed_back`) ;
  - un retour attendu alors que le prêteur a réécrit ou retiré sa copie (reprise de la main puis nouveau prêt ou don définitif ; parcours de `f3-gardes-usage.test.ts:161-176`).
- Sans règle, la copie du prêteur part aussi avec chacun de ses « Enregistrer » et « Exporter le projet » (T9, `projectfile.build`), y compris des dates retirées depuis : Q5 (a) n'accorde ce voyage qu'au fichier du prêt.

**La règle** [P], une seule carte nommée dans `src/backend/modules/projectfile/select.ts`, sur le modèle de `PRINCIPLE_EXCLUSIONS` (`select.ts:24-33`) : `LENT_COPY_TABLES = { workcal_project_copies: 'jours de travail portés par un prêt : instantané en lecture seule, jamais une modification du projet' }`, avec deux fonctions pures.
1. **Hors de l'état commun.** `commonStateTables(tables)` retire ces tables avant `canonicalRows`. Elle sert aux deux seuls calculs de l'empreinte : la fabrication (`service.ts:308`, donc aussi la reprise d'un retour refaite, `relay.ts:337-341`) et U4 (`update.ts:120`). L'empreinte d'un poste à jour est alors celle d'un poste d'avant CAL-i : un prêt ouvert avant la mise à jour se rend après, et une copie rendue avant se rouvre par un nouveau prêt après.
2. **Lignes selon le fichier.** `fileTables(tables, offre)` garde les lignes de ces tables **seulement** dans un fichier de prêt (offre `give` avec `until`) ou de retour (offre `return`). Tout autre fichier — « Enregistrer » (avec ou sans offre `copy`), « Exporter le projet », don définitif, aperçu — porte la table **présente mais vide**, ce qui garde `checkCompatibility` vrai. Appliquée par `fabricateProjectFile` juste après `collectProject` (`service.ts:257`), jamais dans `collectProject` lui-même : U4 et le plan de mise à jour relisent la base telle quelle.
- Le retour porte la copie du prêt auquel il répond : chez le prêteur, elle est identique à la sienne, et les essais F3 qui comparent les deux postes après un retour restent vrais (`f3-mise-a-jour.test.ts:43`, `f3-gardes-usage.test.ts:135`, `:141`, `:206`).
- Une copie reçue avant puis un don définitif (fichier vide) : la mise à jour la retire chez le receveur, comme toute ligne absente du fichier (`update.ts:183-184`).
- Le commentaire de `FabricateInput.relay` (« Le corps ne change pas », `service.ts:231`) devient inexact pour cette seule table : il est corrigé dans le même passage.
- `docs/formats/POSPROJET.md` reçoit deux phrases (`:39`, tables reprises ; `:99`, U4).

**Ce qui reste.** Un prêt fait **avant** la mise à jour ne porte aucun jour : l'emprunteur compte avec les siens jusqu'au prochain prêt (limite écrite, essai). Les deux postes doivent être mis à jour avant le retour ; un poste en retard refuse avec `schema_differs` et le côté en retard (`verify.ts:90-110`), comme pour tout changement de structure (guide 16, `:196-197`).

#### Contenu de la copie : des dates seules

**L'équipe.**
- Elle comprend :
  - `source` : la marque « départ » si rien n'est réglé ;
  - le rythme de base ;
  - **les rythmes datés de l'équipe** (`WorkcalTeam.rhythms`, CAL-k) ;
  - les fermetures ;
  - les jours « travaillés quand même » ;
  - les fériés retirés ;
  - la case Alsace-Moselle.
- `calendarFor` prend l'équipe du projet porté comme base, avec ses rythmes datés (`teamPeriods`). L'emprunteur compte donc le passé comme le prêteur (Q3).

**Les personnes.** Pour chaque personne nommée dans le projet qui a des jours chez le prêteur, la copie comprend :
- ses rythmes datés : depuis CAL-r, `rhythm` n'est plus lu dès qu'une période existe ;
- ses jours non travaillés ;
- ses jours travaillés quand même, demi-journées comprises (Q6 (a)).

**Les personnes nommées dans le projet.** Une seule fonction pure, `namesInProject` (`src/core/domain/workcal-lent.ts`), sert à l'écrivain et à l'aperçu. Les noms viennent de six sources :
1. Les valeurs de tout champ de type `person` des éléments du projet, archivés **et à la corbeille** compris (un élément se restaure, D-64). [P, point (g)]
2. La valeur du champ désigné par `roles.assignee` de chaque type, quel que soit son type : `person` ou `text` (`method-validation.ts:289` [LU]). C'est le nom que lisent `rule.claimFired` (`rules/service.ts:387-389` [LU]), les rappels (`assigneeOf`, `compute.ts:71-75`) et le planning de CAL-h.
3. Ces mêmes champs dans les `fields` des modèles de carte non archivés du projet (`board_card_templates`, `boards/migrations.ts:221-231` [LU]). Les cartes qui se répètent sont comprises, puisqu'elles partent d'un modèle.
4. Les noms des étapes `assignee` nommées (`who: 'person'`) des boutons non archivés du projet (`automation_buttons.steps`, `automation-steps.ts:39`, `:341` [LU]).
5. La valeur par défaut (`defaultValue`, `method.ts:74` [LU]) du champ du rôle `assignee` et des champs `person` de chaque type de la méthode du projet. Base : la relance 2 de CAL-f, où la personne est lue sur la carte créée, valeur par défaut comprise.
6. **La ressource de la charge** : la valeur, et la valeur par défaut, du champ `cfg.resourceField ?? roles.assignee` de chaque type de `resolveFinanceConfig(def).config.workload.types`, quel que soit son type. Ce champ peut être un champ texte distinct du responsable (`finance/config.ts:91-93`, `['person', 'text']` ; `finance/workload.ts:374`, `:396` [LU]) : sans cette source, `finance.workload` ne compterait pas comme chez le prêteur.

Précisions sur les noms :
- Les champs personne de la fiche du projet ne servent à aucun compte : ils ne font rien voyager. [P, point (g)]
- Les sources 3 et 4 sont lues en SQL, en lecture seule, par `workcal/lent.ts`. Une table absente ne donne rien. Précédent : `workcal/read.ts` lit `access_accounts`.
- Les noms suivent la règle PD-5 (espaces de bord retirés).
- Entre homonymes chez le prêteur, la personne à compte l'emporte (D-156 (c)).
- Le nom enregistré est le nom affiché : pour une personne à compte, celui du compte.

**Ce que la copie ne contient jamais :**
- un compte ;
- une ligne ou une date retirée au jour de la copie ;
- qui a écrit, ni quand ;
- un motif ;
- la date du jour de la copie.

**Le passé compris.** Toutes les dates actives des personnes nommées voyagent, passées comprises, pour que le passé se compte comme chez le prêteur (Q3). [P, point (f)]

#### Table, colonnes et migration

**La migration.**
- Nom : `workcal.0004_project_copies`. Le numéro 0003 est pris par CAL-k : `workcal.0003_team_rhythms`, `migrations.ts:99` [LU].
- Elle est additive et figée : entrée dans `migrations-frozen` juste après celle de `workcal.0003_team_rhythms` (`:308`).

**La table `workcal_project_copies`.**
- Colonnes :
  - `id` : `TEXT PRIMARY KEY` ;
  - `project_id` : `NOT NULL REFERENCES projects (id)` ;
  - `kind` : `CHECK (kind IN ('team', 'person'))` ;
  - `name` : `NULL` si et seulement si `kind = 'team'` (CHECK) ; de 1 à 500 signes ;
  - `data` : `NOT NULL`, avec `CHECK (json_valid(data))` et une longueur bornée.
- Index uniques partiels : `(project_id) WHERE kind = 'team'` et `(project_id, name) WHERE kind = 'person'`.

**Les contraintes CHECK font refuser un fichier forgé.**
- La vérification insère le fichier dans une base de contrôle (`verify.ts:116-148` [LU]). Toute erreur d'insertion y donne `hostile`.
- `verify.ts` reste donc inchangé.

**L'identifiant `id`.**
- C'est un UUID aléatoire (version 4, `crypto.randomUUID()`), accepté par `UUID_PATTERN` (`ids.ts:19`).
- Jamais `newId()` : c'est un UUID v7, avec 48 bits d'horodatage (`ids.ts:5-17` [LU]), qui dirait la date de la copie.
- Jamais un identifiant dérivé du nom.

**Les autres colonnes.**
- Aucune autre colonne `*_id`, aucune colonne d'horodatage ni d'auteur.
- `ID_NOT_A_ROW` (`verify.ts:56`) est inchangé.
- `project_id` désigne le projet du fichier (`verify.ts:193-195`).

**Le nom de la table** ne contient ni « relay », ni « signer », ni « project_file » (`f1a-sans-migration.test.ts:31-35` [LU]).

**Un poste sans la migration 0004.**
- Le fichier est refusé avec `schema_differs` et le côté en retard (`verify.ts:90-110` [LU]).
- Comme pour K1 (CAL-k), ce poste ne rejoint pas une équipe tant qu'il n'est pas mis à jour.
- Un prêt en cours au moment de la mise à jour reste valable (règle nommée ci-dessus) ; il ne porte aucun jour.

#### Portée de la table

**Déclaration.**
- Portée : `{ kind: 'project', project: { column: 'project_id' } }`.
- Déclarée dans `tableScopes` (portée projet) et dans `unservedTables` (condition I1) du module (`workcal/index.ts:39-56`) ; **jamais** dans `replicatedTables` : la concordance du poste d'origine différerait (`sync/concordance.ts:21-44`).
- C'est la seule portée que F1A reprend : après la Demande 6, `account` ne l'est jamais. Une table propre au poste (`stationTables`) ne peut pas avoir de portée (`checkTableScopes`, `sync/scopes.ts:41`) et n'est jamais reprise : d'où une déclaration à part, `unservedTables` (condition I1), qui garde la portée projet.

**La copie n'est servie que sur le poste qui tient le projet par un prêt.**
- Règle : la ligne la plus récente de `project_relays` de ce poste pour ce projet porte `role = 'holds'` et `kind = 'lend'`, qu'elle soit ouverte ou fermée par « Rendre » (copie rendue, F3D).
- `project_relays` est une table propre au poste, jamais répliquée. `workcal/read.ts` la lit en lecture seule ; une table absente vaut « aucun prêt ».
- Pour qui a reçu un don définitif, rien n'est servi : le fichier n'en porte pas, et une copie antérieure est retirée par la mise à jour.
- **Reprise sans accord** (ligne `holds`/`takeover`, `take.ts:65-66`), y compris d'un **prêt sans destinataire** ou adressé à un autre nom (`isAddressedTo` faux, motif requis, `project-relay.ts:106-122`) : la copie reçue est ignorée, et ce poste compte avec ses propres jours. [P, point (k)] Raison : un projet repris peut se donner à son tour (guide 16, `:112` ; `checkGiftable`), et son prochain prêt porterait les jours de ce poste ; compter avec d'autres jours que ceux qu'il prêtera serait incohérent. L'autre lecture (servir la copie quand l'offre reprise est un prêt) est dite au point (k).
- À vérifier à l'étape 0 : la raison de fermeture de la ligne de l'emprunteur après « Rendre », et `session.handedBack`.

**Jamais en espace d'équipe.**
- La règle est celle de `isTeamSpace` (`projectfile/service.ts:61-65` [LU]). `read.ts` applique la même requête (`access_settings.team = '1'`), et un essai vérifie que les deux s'accordent. [P]
- Tout `projectfile.*` refuse l'équipe : la copie n'y est donc ni écrite ni reçue.

**Lecteur partiel et passage en équipe** (D-60 (14), D-114 ; précédents D-170 et Q2 (1) ; fiche l.751 : « portée qui ne parvient pas aux lecteurs partiels, ou table exclue des copies réduites »).
- Aucun écran ne reçoit la copie en équipe : rien n'est servi.
- **Mais le disque** : un espace individuel qui tient une copie puis passe en équipe la recopie au point, puis à chaque poste de cette équipe et à tout compte qui lit le projet (état initial puis états réduits par portée projet). Claire n'est pas de l'équipe de Marie : c'est hors de l'exception de Q2 (1).
- CAL-i l'empêche par I1 (`unservedTables`), sous passage nominatif d'ORCH sur les fichiers de SD, K et COORD (D-177) : la copie n'atteint jamais le point, donc aucun poste ni compte de l'équipe. Essais de fuite 6a et 6b en `it`, verts avant l'intégration. Voir « Condition I1 ».

#### Lecture du calendrier porté : le serveur décide, l'écran ne devine jamais

**Côté serveur** (`workcal/read.ts`, seul lecteur).
- `readCalendars(db, { projectId })` et `readCalendarOf(db, nom, { asOf, projectId })`. Sans `projectId`, ils ne changent pas.
- **Pour un projet tenu par un prêt : `{ team, people: [], project: copie }`.** Seuls les jours portés comptent pour ce projet : les personnes notées sur le poste de l'emprunteur, la sienne comprise, n'y servent pas. C'est « Marie compte alors comme Paul » (Q5 (a)) : chez Paul, une carte confiée à Marie, sans jours notés pour elle, se compte avec l'équipe de Paul ; chez Marie, de même, même si Marie a noté ses propres jours. Un homonyme local ne passe jamais avant la personne portée. `calendarFor` et son ordre (`workcal-resolve.ts:146-148`) restent inchangés. [point (b), à dire]
- Sinon, `project` vaut `null` et les personnes locales servent, comme aujourd'hui.
- `carriedStateOf(db, projectId)` rend `'carried'`, `'unreadable'` ou `null`. Il sert au bandeau.

**`workcal.get` garde `noParams`.** Restent donc inchangés :
- le catalogue ;
- `DUE_METHODS` ;
- la liste des lectures de `m1-mots-refus.spec.ts:165` ;
- `f1a-sans-migration.test.ts:89`.

**Le champ `carried` de la réponse.**
- La réponse gagne un champ facultatif `carried` : `[{ projectId, calendar }]`, pour les projets tenus par un prêt sur ce poste. `calendar` vaut `null` si la copie est illisible.
- Le champ est **absent** en équipe et quand aucun projet n'est tenu par un prêt. Les `toEqual` existants restent vrais.
- `project` reste `null` dans la réponse. C'est la place que `calendarFor` lit ; les lecteurs la remplissent pour un projet nommé. Le commentaire « `null` jusqu'à CAL-i » du contrat est corrigé.

**Côté écran** (`renderer/api/workcal.ts`).
- `loadCalendarsFor(compte, projectId?)` : un seul appel ; sans projet, rien ne change.
- `loadCalendarsByProject(compte)` : un seul appel, pour le chargeur des rappels et pour le bandeau.
- Une fonction pure, `calendarsForProject(état, projectId)` (`workcal-lent.ts`), choisit le calendrier :
  - entrée lisible : `{ ...état, people: [], project: entrée }` (même règle que le serveur) ;
  - entrée `null` : erreur, c'est-à-dire « jours non lus » ;
  - pas d'entrée : les calendriers communs.

**Le chargeur des rappels ne lit jamais `projectfile.relays`.** Restent donc vrais : `f1a-sans-migration.test.ts:88-89`, `m1-mots-refus.spec.ts:164-166` et `cal-rappels-ecrans.test.ts:72`, qui attend un seul `workcal.get`.

**`calendarFor` et `calendarsOf` ne changent pas.** Chaque jour prend son rythme (CAL-r, CAL-k).

**Copie illisible** (forme refusée par la lecture stricte). Jamais un repli silencieux sur les jours de l'emprunteur.
- Côté serveur :
  - `PosError` `VALIDATION`, avec la raison `carried_unreadable` et une phrase ;
  - `rule.claimFired` refuse ;
  - `finance.workload` compte en jours du calendrier et le dit (règle `null` de CAL-g, `finance/service.ts:60-70` [LU]).
- Côté écran, `null` vaut « jours non lus » (PD-4) :
  - la règle n'agit pas et le dit ;
  - l'échéance d'un bouton n'est pas posée (D-164) ;
  - les rappels de ce projet restent en jours du calendrier, avec une phrase.

**Projet tenu par un prêt sans copie.** C'est le cas d'un prêt fait avant la mise à jour (règle nommée plus haut). Les calendriers communs servent ; la limite est écrite et essayée.

#### Consommateurs : chacun nomme le projet

**Côté serveur.**
- `rule.claimFired` (`rules/service.ts:389` [LU]) : `projectId: project.id`. Exemple de Q5 : Marie, avec les jours de Paul, agit le jeudi 6.
- `finance.workload` (`finance/service.ts:52-70` [LU]) : `readCalendars(db, { projectId })`.
  - Cela lève la limite de CAL-g : « projet emprunté compté avec les jours de l'emprunteur jusqu'à CAL-i » (fiche l.515 et « Limites du lot CAL-g »).
  - Base : Q5 (a), « Marie compte alors comme Paul ». Même règle de la charge et de la capacité (D-170).
  - Jamais une date dans la réponse.
- `portfolio.workload` (`portfolio/service.ts:714-720`) : **inchangé**. [P]
  - Il additionne, pour une même ressource et une même capacité de l'espace, des éléments de plusieurs projets.
  - Compter les éléments d'un seul projet avec d'autres jours que ceux de la capacité est une règle que Q5 ne tranche pas.
  - Suite : limite écrite, point (h), Demande I5.
- `access/service.ts` (filtre de la charge) : **non touché**. En équipe, aucune copie n'est servie ; en espace individuel, il n'y a pas de lecteur partiel. À vérifier à l'étape 0 : en espace individuel, le filtre rend la réponse du module (essai de fuite 1).

**Côté écran.**
- `use-due-rules.ts:59`, avec `loadCalendarsFor(rights.account, o.projectId)`.
- Le repli de `rules-due.ts:320`, avec `calendarsForProject`.
- `communications/data.ts:54-55`, avec `ctx.project.id` ajouté aux dépendances de la requête.
- `loadDueDays(me, today, projectId?)` (`use-automations.ts:77`), appelée par `boardWithDays` (`:170-176`) et par `use-open-repeats.ts:131` et `:202`.

**Les rappels.**
- `ReminderProject.calendarOf` devient un champ facultatif à trois états :
  - absent : le calendrier commun ;
  - `null` : jours non lus, compte en jours du calendrier ;
  - une fonction : ce calendrier.
- C'est déjà le cas de `BoardCardProject.calendarOf` : `board-cards.ts:107` [LU] le lit par projet, et aucun appelant ne passe de quatrième argument (`ReminderCenter.tsx:319`, `board-reminder.ts:110` [LU]).
- `reminders/data.ts` donne à chaque projet tenu par un prêt son calendrier, ou `null`.
- Les copies rendues restent hors des rappels (F3D, `data.ts:82` [LU]).

**Aucune lecture n'est ajoutée au tableau de bord.**

**Les lecteurs de CAL-h** (planning, références, échéance qui se répète) relèvent de la Demande H1, tenue par ORCH (plus bas).

#### « Voir ce qui voyage » : les dates sont montrées avant le prêt (D-136 (5))

**Ce que rend le serveur.** `ProjectFileGivePreview.workdays`, facultatif : la copie qu'un prêt écrirait, calculée par la même fonction que l'écrivain, **avec ses dates**. Rien n'est écrit, et les noms passent par `displayText`.

**Prêt ou don.** `givePreviewView(p, { lend })` reçoit un second argument facultatif : prêt si la date de fin est remplie. L'aperçu se réinitialise déjà quand cette date change (`GivePanel.tsx:108-111` [LU]).

**Phrases proposées [P]** (les essais les comparent mot pour mot).
- **Prêt** :
  > « Avec ce prêt voyagent, en lecture seule, les jours de travail de votre équipe et les jours et le rythme de travail de ‹noms›, nommés dans le projet : dates seules, sans motif. La personne qui le reçoit compte avec eux et ne peut pas les modifier ; ils restent dans sa copie après le retour ; toute personne qui lit le dossier partagé peut les lire. »

  La dernière phrase est la conséquence que Q5 (a) demande de dire : le fichier est signé mais pas chiffré (`signature.ts:4-5`). Le fichier de retour les porte aussi (même dossier, mêmes dates).
- Ensuite, une **liste repliable « Dates qui voyagent »** :
  - pour l'équipe : rythme de base et rythmes datés, fermetures, jours travaillés quand même, fériés retirés, Alsace-Moselle ;
  - pour chaque personne : rythmes datés, jours non travaillés, jours travaillés.
- Variantes de la phrase du prêt : équipe au départ (« lundi à vendredi, fériés de métropole ») ; aucune personne nommée n'a de jours notés.
- **Don définitif** : « Aucun jour de travail ne voyage avec un don définitif. »

**Cas particuliers.**
- Avec un ancien serveur (`workdays` absent), aucune ligne n'est ajoutée.
- L'aperçu fabrique un fichier sans offre : la table de copie y est vide. Ses nombres et sa taille ne comptent donc pas les lignes de copie : limite écrite (`countsLine` ne les montre de toute façon pas, `sharing-messages.ts:99-108`).

#### Lecture seule chez l'emprunteur, et l'écran dit quels jours ont servi (Q1, Q5 (a))

**Personne n'écrit la copie, hors du prêt.**
- Seul `prepareLentCopy` l'écrit, chez le prêteur ; chez l'emprunteur, seuls les fichiers de prêt l'écrivent.
- `workcal.setTeam` et `workcal.setPerson` ne la touchent pas.
- Un prêt tenu ne se redonne pas (`checkGiftable`, `relay.ts:111-124`).

**Le bandeau de la fiche du projet, chez l'emprunteur** (`RelayBanner.tsx`).
- Une phrase s'ajoute à côté de « Prêté par Paul jusqu'au … ». Ce texte ne change pas : `relayBannerText` n'est pas touché, et les e2e utilisent `toContainText`.
  > « Ce projet compte avec les jours de travail portés par le prêt de ‹Paul›, en lecture seule. »
- **Dessous, une liste repliable en lecture seule « Dates portées par ce prêt »** [P sur la forme], calculée par `lentCopySummary` (la même fonction que « Voir ce qui voyage ») sur l'entrée `carried` de `workcal.get`. C'est la lecture des dates « en lecture seule chez l'emprunteur » (Q5 (a)) et « quels jours ont servi » (Q1).
  - Lecture : par le crochet unique (`loadCalendarsByProject`, droit lu puis `callFor`, D-121), **seulement** quand la ligne de relais dit `workdays: 'carried'` ; aucune autre lecture ; aucun appel refusé n'est inscrit.
  - Élément `<details>` et `<summary>`, atteignable au clavier ; rien ne s'y modifie.
  - Échec de lecture : la liste est remplacée par « Les dates portées par ce prêt ne se lisent pas depuis ce poste. »
- Si la copie est illisible :
  > « Les jours de travail portés par ce prêt ne se lisent pas : ce poste ne compte avec aucun autre jour à leur place. »
- Le serveur dit l'état par un champ facultatif `ProjectRelayView.workdays` (`'carried' | 'unreadable'`). `listRelays` le remplit pour la ligne tenue par un prêt, par `carriedStateOf`, sans date ni nom.

**Dans le centre de rappels.** Une note par projet tenu par un prêt s'ajoute (`skippedMessages`) :
- « Projet « ‹nom› » : compté avec les jours de travail portés par le prêt. »
- Si la copie est illisible : « Projet « ‹nom› » : ses jours de travail portés ne se lisent pas ; ses rappels restent en jours du calendrier. »

`WORKDAYS_NOTE` et `SETTINGS_NOTE` restent inchangés (`cal-rappels-jours.spec.ts:70`, `a4-rappels-centre.test.ts:114`).

**Ailleurs, l'origine est déjà dite** « jours du projet » : pour les boutons (`automation-run.ts:124`) et pour la charge (`finance/workload.ts:243`).

#### Export anonymisé, inventaires et Journal

**Export anonymisé.**
- `workcal_project_copies.name` entre dans `PERSON_NAME_TABLE_COLUMNS` (`anonymize.ts:84-89`).
- **Un bloc par forme exacte** lit `workcal_project_copies.name`, sur le modèle de `:233-238`. Il ajoute un nom aux orphelins s'il n'est pas exactement connu, comme pour `workcal_people` (D-157).
- **Ordre de passage :** seulement après l'intégration de SM-11, qui modifie `anonymize.ts` (champs d'auteur, `SM-11-STUDIO-VERSIONS.md:107`).
- À défaut, l'essai de fuite 3 reste `it.fails` « attend l'intégration de SM-11 », et ORCH fait le changement à l'intégration (Demande I3).

**`recovery-fields.ts` n'est pas modifié** : il est dans la zone de SM-11.
- `projectfile.give` reste classé `station()`, puisque rien n'est répliqué (la copie n'est pas dans `replicatedTables`, condition I1) et que l'équipe est refusée. Réponse écrite par ORCH dans l'annonce P-6 (SD et K sans session, D-147) ; aucune confirmation n'est attendue.
- Seul le texte de la raison (`:452`, « n'écrit qu'un fichier… ») devient inexact. ORCH le corrige à l'intégration, après SM-11 (Demande I4).

**Listes inchangées.**
- `f3b-garde-inventaire` : aucune méthode neuve.
- `catalog.ts`, `action-labels.ts`, `dispatcher.ts` : rien de neuf.

**Journal.** Aucun événement pour la copie (dérogation nommée plus haut). Aucun événement `workcal.*` chez l'emprunteur. Une mise à jour qui change la copie compte ses lignes dans les décomptes de la mise à jour (nom de table et nombres, jamais une date ni un nom).

#### Coordination avec CAL-h : Demande H1, titulaire unique ORCH, ordre de passage écrit

**Le besoin.** CAL-h lit les jours par `loadCalendarsFor` (planning, références), par `loadDueDays` (F3 de CAL-f) et, côté serveur, par `readCalendars(db)` dans `planning.workdays` (hachures des barres). Pour un projet emprunté, il faut nommer le projet partout. Q2 (1), « jours grisés sur la ligne de Claire au planning, pour ceux qui lisent ce planning », vaut chez Marie, qui lit ce planning. Q1 (1), « ce qui ne nomme personne compte avec les jours de l'équipe », donne l'équipe portée.

**Titulaire unique : ORCH (Demande H1 de la section CAL-h, même texte).** Ni CAL-h ni CAL-i ne modifient les fichiers de l'autre. La Demande I2 de la v2 est retirée.

**Ordre de passage.**
1. CAL-h et CAL-i sont intégrés séparément, dans l'ordre de leur livraison.
2. Juste après l'intégration du second, ORCH fait la reprise H1 dans un commit d'intégration distinct, avant tout autre lot qui touche ces fichiers. Passages : R (CH-40) et PIL pour `BaselinesTab.tsx`, COORD (T11) pour `use-due-repeat.ts`, K et IDENTITE n'ont rien à voir (aucun changement de `access/service.ts`).
3. Jusque-là, la limite est écrite par CAL-h (son point (f)) ; CAL-i n'en écrit pas.

**Fichiers de la reprise H1** (uniquement l'argument du projet) — **faite par ORCH (D-180)** : les quatre lecteurs passent le projet (Références par `loadTeamCalendar(projectId)` de `use-plan-days.ts`, Demande H3) ; essais neufs `tests/integration/cal-planning-pret.test.ts` et `tests/unit-web/cal-planning-pret-ecrans.test.ts` (et non dans les fichiers cités ci-dessous) :
- `src/renderer/features/projects/views/use-plan-days.ts` : le projet passé à `loadCalendarsFor` ;
- `src/renderer/features/projects/BaselinesTab.tsx` : le projet passé à la lecture des jours de l'équipe que CAL-h y ajoute ;
- `src/renderer/features/projects/views/use-due-repeat.ts` : le projet passé à `loadDueDays` ;
- `src/backend/modules/planning/service.ts` : `readCalendars(db, { projectId })` ;
- essais : un cas « projet emprunté » dans `tests/integration/cal-planning-serveur.test.ts` (Claire absente du 10 au 14 août chez Paul : la barre de Claire est hachurée chez Marie, et l'en-tête prend l'équipe de Paul) et dans `tests/unit-web/cal-pret-ecrans.test.ts` (les trois chargeurs de CAL-h nomment le projet).

#### Condition I1 : aucune date portée sur le disque d'un poste hors de l'équipe de la personne

**Statut.** Condition **remplie par une voie technique**, que CAL-i fait lui-même dans son lot, sous passage nominatif d'ORCH (D-177, en autonomie D-147) sur trois fichiers qui ne sont pas à lui.
- La question au propriétaire prévue par la v3 n'est plus nécessaire tant que cette voie empêche toute recopie (essais 6a et 6b verts). I1 ne demande ni décision métier, ni validation officielle, ni règle de sécurité nouvelle : elle applique D-60 (14), D-114 et Q2 (1), confirmées par le propriétaire.
- Si un essai 6a ou 6b reste rouge après I1-4b (ou 6b après le point (e) de l'étape 2) sans correctif possible dans le passage : STOP, et Demande à ORCH, qui pose alors la question au propriétaire. Jamais `it.fails`.
- Proposition d'ORCH (`I1-v1.md`), relue par deux relecteurs adverses ; huit défauts vérifiés dans le code et corrigés ici (« Relecture de la condition I1 (D-175) », fin du document). Relue à `45c08203` ; aucune sonde n'a tourné : rien n'est [VÉRIFIÉ].

**Branches non intégrées (P-8), relevé à `45c08203`.**
- `git log --all -S unservedTables` : aucune trace. Le nom est libre. Les deux cartographies jointes n'ont trouvé `workcal_project_copies` dans aucune branche.
- `integ-g24` (fusion `56a86414` = `3e66a521` + SM-11, D-176) touche, parmi les fichiers de I1, `tests/unit/migrations-frozen.test.ts` (entrée `core.0014_method_draft_archive` après `:261`, disjointe de `workcal.0004` ; passage simultané, écrit par CAL-i dès I1-2). Hors I1, elle touche `src/backend/modules/backup/anonymize.ts` (ordre de passage de la v3), `src/backend/modules/sync/recovery-fields.ts` (Demande I4) et `tests/integration/sync-portees-coordination.test.ts` (une ligne ; rejoué en I1-5, jamais modifié par CAL-i).
- `origin/claude/sm-11-studio-versions` : parmi les fichiers de I1, seul `migrations-frozen.test.ts` (`3eb7a74f`) ; rien sur `types.ts`, `station.ts`, `realign.ts`, `workcal/index.ts` ni `cal-workcal-portees.test.ts` (`git log 45c08203..origin/claude/sm-11-studio-versions -- <fichier>`). SM-11 est en relance 1 (D-176) : relevés refaits à l'étape 0.
- `origin/claude/chantier-sd-documents` (dernier commit le 2026-10-25, « PAUSE (non livré) ») : aucun commit hors de `45c08203` sur `station.ts`, `realign.ts` ni `types.ts`.
- `claude/cal-h-planning` n'est pas encore poussée à `45c08203` ; aucun fichier de I1 n'est au bloc de CAL-h (liste « CAL-h, actif » ci-dessous). Relevé refait à l'étape 0.

**Le besoin.**
- Q2 (1) n'accorde l'exception à D-60 (14) et D-114 qu'aux postes **de l'équipe de la personne**.
  - La copie porte les jours de Claire, qui est de l'équipe de Paul.
  - Le point de l'équipe de Marie, ses postes et ses comptes ne sont pas de l'équipe de Claire.
- Ce qui doit rester vrai :
  - l'emprunteur garde sa copie, en lecture seule (Q5 (a)) ;
  - le fichier du projet la reprend, par sa portée projet (F1A, « Portée de la table ») ;
  - aucune règle de la synchronisation ne change pour les autres tables.

**Les faits [LU].** Par où une ligne quitte le poste aujourd'hui :
1. **Passage en équipe.** `enableTeam` n'envoie rien (`src/backend/modules/access/service.ts:3129-3194`).
   - Rien n'est journalisé en espace individuel (`src/backend/modules/sync/service.ts:1018`, `:1203-1205`).
   - En équipe, tout `projectfile.*` refuse (`src/backend/modules/projectfile/service.ts:61-65`).
   - Aucune opération ne porte donc la copie. Sa seule entrée vers le point est l'archive d'état initial.
2. **Premier démarrage du point.** `openPointWorkspace` restaure l'archive par `restoreWithoutStationData(…, 'initial-state')` avant que `espace` n'existe (`src/backend/sync-server/authority.ts:2621-2629` ; `src/backend/modules/sync/station.ts:586-611`).
   - Seules les `stationTables` sont vidées (`station.ts:27-40`, `:142-158`).
   - Le point refuse un espace qui n'est pas en équipe (`authority.ts:2634-2635`) : toute archive de point est faite après le passage.
3. **État servi.**
   - **État complet brut** : `backup.create` de l'espace du point, sans aucun retrait, pour un compte qui lit tout et ne demande pas `?reduced` (`authority.ts:561-565`).
   - **État réduit** : `reducedArchive` appelle `removeStationData`, puis `reduceToScope` (`authority.ts:708-713`).
   - Une ligne de portée projet est remise à tout compte qui lit le projet entier : `rowVerdict` (`src/backend/modules/sync/scopes.ts:211-215`), `readableProjectsOf` (`authority.ts:601-608`), `accountReadsProject`, qui vaut `projects.get` (`access/service.ts:914-916`).
4. **Jonction.** Le poste demande `?reduced=1`, avec un repli sans paramètre (`src/backend/modules/sync/index.ts:507-512`), puis restaure par `restoreWithoutStationData(…, 'join')` (`:549`).
5. **Réalignement.**
   - Le poste exige une copie réduite (`sync/service.ts:1523-1530`), restaurée telle quelle.
   - Seules les `stationTables` de l'ancienne copie sont reportées (`src/backend/modules/sync/realign.ts:1085-1111`, boucle `:1088`), pour les projets présents dans la copie servie (`:874`). Le filtre ne lit qu'une colonne nommée `project_id` (`:1094-1099`) : sans elle, toutes les lignes sont reportées.
   - Une clé étrangère rompue hors des tables propres au poste fait refuser le réalignement (`:1127-1136`), de même qu'une ligne non remise au compte à l'audit de portée (`:1241-1272`).
6. **Lecteur partiel et tirage.**
   - Les copies réduites L5-3b ne servent que `projects` et `items` (`authority.ts:2105-2148`).
   - Le tirage ne sert que des opérations (`authority.ts:1400-1442`).
7. **Dossier de récupération.** Il ne reçoit que des entrées tirées du journal : `contents`, `operation`, `refused-value` (`src/backend/modules/sync/recovery.ts:6-15`).
8. **Concordance.** À l'inscription du poste d'origine, le poste compare l'empreinte de chaque table de `replicatedTables` (`src/backend/modules/sync/concordance.ts:21-44` ; `sync/service.ts:2002-2008` ; `authority.ts:535`). Toute différence refuse l'inscription.

Sans I1, une copie tenue par Marie part donc au point (chemin 2), puis à tout poste dont le compte lit le projet entier (chemins 3 à 5). Un compte limité à un élément ne la reçoit pas (chemins 3 et 6).

**Règles qui doivent rester vraies.**
- **R1.** Une table propre au poste n'a jamais de portée (`scopes.ts:41`, `src/backend/modules/types.ts:405`, `tests/unit/sync-portees.test.ts:54`). Une incohérence fait refuser tout état réduit (`src/backend/modules/sync/reduced.ts:111-113`), donc toute jonction et tout réalignement.
- **R2.** Le fichier du projet ne reprend jamais une table propre au poste et reprend toute table de portée projet (`src/backend/modules/projectfile/select.ts:54`, `:65-66`). Il ne lit que `stationDataOf(…).tables`.
- **R3.** Aucune liste codée en dur dans sync : tout vient des déclarations des modules (`station.ts:5-6`).
- **R4.** La concordance repose sur les seules `replicatedTables` (`concordance.ts:1-5`).
- **R5.** Le retrait se fait seulement dans une copie de préparation jamais ouverte, jamais sur l'espace d'origine ni sur le dossier du point (`station.ts:106-122`).
- **R6.** Le retrait générique `DELETE FROM ${…}` ne vit que dans cinq fichiers (`tests/integration/extensions-station.test.ts:404`).
- **R7.** Déclarer une portée n'active aucune capture (`types.ts:413-418`).

**La voie retenue : une déclaration neuve, `unservedTables` [P].**

*Le contrat* (`src/backend/modules/types.ts`, `ReplicationDeclaration`, `:288`). Un champ facultatif, additif, sur le modèle de `stationFileDirs` (`docs/CONTRACTS.md:338`, « Additif (champ facultatif) ») :

```ts
  /**
   * Tables **à portée déclarée** (`tableScopes`) dont les lignes ne quittent jamais le poste par la synchronisation
   * (CAL-i, condition I1 ; D-136 Q2 (1), D-60 (14), D-114). Portée exigée : `project` **directe**,
   * `{ kind: 'project', project: { column: 'project_id' } }`, sans `via` ; seule clé étrangère admise : `project_id`
   * vers `projects`. `sync` les vide, après les tables `stationTables`, dans toute copie de préparation (état initial
   * chargé par le point, état réduit servi, espace rejoint) ; au réalignement, il reporte depuis l'ancienne copie les
   * lignes dont le `project_id` est encore en portée (le report ne filtre que cette colonne). Le point n'en a donc
   * jamais une ligne. Distinctes de `stationTables` : leur portée sert au fichier du projet (F1A), qui les reprend.
   * Jamais dans `replicatedTables` ni `reproducedTables` (la concordance du poste d'origine différerait, comme pour
   * `sync_station_event_ranges`) ; jamais dans `stationTables`. Un module qui ne déclare que ces tables liste aussi ses
   * méthodes dans `uncapturedMethods`. Noms : identifiants SQL simples. Toute autre forme de portée demande une
   * décision d'ORCH et un changement du report.
   */
  unservedTables?: readonly string[];
```

La phrase de `TableScope` (`types.ts:405`) devient : « Le point garde toujours toutes les lignes qu'il reçoit ; celles d'une table `unservedTables` ne lui parviennent jamais. Une table propre au poste (`stationTables`) n'a pas de portée. »

*Ce que fait sync* (deux fichiers ; aucune autre ligne de sync, du point ni d'access).
- **`station.ts`.**
  - `stationDataOf` (`:27-40`) rend aussi `unservedTables`, dédoublonnées, **à part** ; `tables` ne change pas.
  - `removeStationData` (`:123-198`) contrôle leur nom, comme `:127` (message « Table non servie mal nommée »).
  - Il les vide dans la **même transaction**, **après** les tables propres au poste, par le même geste (`:142-158` : déclencheurs `BEFORE DELETE` levés puis recréés). Les clés étrangères sont ensuite contrôlées comme aujourd'hui (`:180-183`).
  - Le nombre retiré entre dans `StationRemoval.tables`.
  - Le commentaire d'en-tête (`:1-7`) nomme les tables non servies.
- **`realign.ts`.**
  - La boucle de l'étape 6 (`:1088`) parcourt `[...station.tables, ...station.unservedTables]`. Les lignes de l'ancienne copie sont reportées pour les projets encore en portée, par le filtre existant sur `project_id` (`:1094-1099`), et comptées dans `report.stationTables` (nom de la table et nombres), donc dans la trace `sync.realigned` (`:1210`).
  - Le contrôle des clés étrangères (`:1127-1153`) et l'audit de portée (`:1241-1272`) restent inchangés. Les lignes reportées ont leur projet dans `kept` : elles sont « remises ». La forme exigée par le contrat (portée directe sur `project_id`, seule clé étrangère vers `projects`) garantit qu'aucune ligne d'un projet perdu n'est reportée, donc qu'aucun de ces deux contrôles ne refuse.

*Ce que fait workcal* (CAL-i, `src/backend/modules/workcal/index.ts:54-55`).
- `replication` : `{ replicatedTables: [...TABLES], unservedTables: ['workcal_project_copies'] }`.
- `tableScopes` : les six tables en `workspace` (inchangées), et `workcal_project_copies` en `{ kind: 'project', project: { column: 'project_id' } }`.
- **Jamais dans `replicatedTables`.** La constante `TABLES` (`:39`) ne change pas.

*Effet, chemin par chemin.*

| Chemin | Après I1 |
|---|---|
| 1. Passage en équipe | Inchangé : rien n'est envoyé |
| 2. Premier démarrage du point | Table vidée avant que `espace` n'existe : le point n'en a jamais une ligne |
| 3. État complet brut | Sert la base du point, qui n'en a pas |
| 3. État réduit | Table vidée par `removeStationData` avant `reduceToScope` |
| 4. Jonction | Table vidée de nouveau côté poste (`'join'`), même face à un point qui en aurait (défense en profondeur) |
| 5. Réalignement | La copie servie n'en a pas ; le poste qui la tient la garde (report), pour les projets encore en portée |
| 6. Lecteur partiel, tirage | Inchangé : aucune ligne |
| 7. Dossier de récupération | Inchangé : aucune opération ne porte la table |
| 8. Concordance | Inchangée : la table n'est pas répliquée, l'inscription de Marie reste acceptée |

*Pourquoi le report au réalignement.*
- Sans lui, I1 retirerait elle-même la copie du poste qui la tient, au premier réalignement : aujourd'hui elle revient par la copie servie, puisque le point l'a ; avec I1, elle ne reviendrait plus.
- La ligne de relais, elle, est reportée, puisque `project_relays` est propre au poste (`src/backend/modules/projectfile/index.ts:31`). Le prêt resterait « tenu » sans copie.
- Après `access.disableTeam` (`access/service.ts:3201`), Marie compterait alors avec ses propres jours sans qu'aucune phrase ne le dise.
- Le report coûte une ligne. Il est gardé par deux essais vus rouges avant d'être verts (6a-10 en I1-4a, `cal-pret-non-servie` 6).

**Pourquoi cette voie.**
- **La plus petite qui reste générique.**
  - Changements : un champ de contrat, deux fichiers de sync et une déclaration de workcal, soit environ 15 lignes hors commentaires et essais [H].
  - Un seul point d'application couvre les trois entrées : le premier démarrage du point (`authority.ts:2629`), l'état réduit (`authority.ts:712`) et la jonction (`sync/index.ts:549`).
- **La portée projet reste déclarée.** `classifyTables` ne lit que `stationDataOf(…).tables` (`select.ts:54`) : F1A reprend toujours la copie (R2), et aucune exception n'est ouverte dans F1A.
- **Les invariants restent vrais.** R1 : la table n'est pas dans `stationTables`, et `checkTableScopes` est inchangé. R3 : sync ne nomme jamais la table. R4 : la table est hors de `replicatedTables`. R5 : le vidage a lieu dans les mêmes copies de préparation. R6 : aucun fichier neuf avec `DELETE FROM ${…}` (`station.ts` et `realign.ts` sont déjà dans la liste). R7 : aucune capture changée, puisque workcal déclare déjà `replication`.
- **Aucun fichier d'`access`.** La voie n'attend donc pas l'intégration de CAL-h (`access/service.ts` est écrit par CAL-h, liste « CAL-h, actif »).
- **Précédents.**
  - `sync_station_event_ranges` est tenue hors de `replicatedTables` pour la concordance (`types.ts:318-322`).
  - `link_ends` a une portée projet, hors des trois listes (`src/backend/modules/core/index.ts:36-38` ; `tests/unit/capture-declarations.test.ts:107-111`).
  - `servedSubdir` est la partie non servie d'un objet qui voyage (`types.ts:447-453`).
  - D-51 et sd-FUITE-PC : une donnée de poste se déclare par table.

**Voies écartées.**

| Voie | Raison |
|---|---|
| Constante `['workcal_project_copies']` dans `station.ts` | Contredit R3 (`station.ts:5-6`) ; sync dépendrait d'un nom de workcal |
| Garder la table répliquée et l'exclure dans `concordance.ts` | Un fichier de sync de plus ; une table « répliquée » que le point n'a jamais est une contradiction ; les précédents tiennent ces tables hors de `replicatedTables` (`types.ts:318-322`, `core/index.ts:36-38`) |
| Vider au point seul (`openPointWorkspace`) | Agit au premier démarrage seulement (`authority.ts:2623`) ; aucune défense à la jonction ; il faut quand même une liste |
| Vider au passage en équipe (`enableTeam`) | `access/service.ts` est écrit par CAL-h ; access écrirait dans une table de workcal ; la copie serait détruite alors que le prêt continue |
| `stationColumns` sur `data` et `name` | Le fichier du projet les vide aussi (`select.ts:293`, `:336`) : la copie ne voyagerait plus ; incompatible avec les CHECK `NOT NULL` (« Table, colonnes et migration ») ; la ligne arriverait quand même au point |
| Portée `account` ou ligne « origine seule » | Le point garde la ligne (`types.ts:405`, `reduced.ts:6-7`) et l'état complet brut la sert (`authority.ts:561-565`) |
| `stationTables` + portée, avec une exception dans `checkTableScopes` | Casse R1 ; sans l'exception, toute jonction échoue (`reduced.ts:111-113`) ; F1A ne la reprend pas (`select.ts:65`) |
| `stationTables` sans portée, reprise par la seule carte `LENT_COPY_TABLES` de projectfile | Retire la portée projet, contrairement à la Demande ; ouvre une exception dans l'invariant F1A (`select.ts:63-65`, `tests/unit/f1a-classement-tables.test.ts:51`) ; touche `verify.ts:181`, non attribué, où SM-11 écrit |
| Toujours servir un état réduit, avec un verdict « jamais remis » | Le point garde la ligne sur son disque ; le contrat de `rowVerdict` change pour toutes les tables |
| Filtrer le report des tables non servies par `rowVerdict(…, { readableProjects: kept })` (variante d'un relecteur) | Plus général, mais change le report pour une forme de portée qu'aucune table n'a ; gardée en réserve : décision d'ORCH si une table non servie d'une autre forme est un jour demandée |

**Qui la fait : CAL-i, avec un passage nominatif d'ORCH.**
- **CAL-i fait I1 lui-même, dans son lot**, sur sa branche `claude/cal-i-pret-jours`, à l'étape I1 (juste après la Demande 6).
- **Le passage nominatif** (D-177), sur trois fichiers qui ne sont pas à CAL-i :
  - `src/backend/modules/types.ts`, contrat de COORD (l'autorisation ponctuelle de K, CH-49, `REGISTRE_RESPONSABILITES.md:1249` à `45c08203`, a pris fin) ;
  - `src/backend/modules/sync/station.ts` et `src/backend/modules/sync/realign.ts`, de SD (zone `sync/**`, `REGISTRE_RESPONSABILITES.md:88`) et de K (réplication partielle R-48, `:532`).
- **Son contenu : uniquement l'exclusion des tables non servies et leur report au réalignement**, qui en est la contrepartie. La seule table déclarée est `workcal_project_copies`. Le code de sync ne nomme jamais cette table ; un essai fige la liste exacte, `['workcal_project_copies']`, sur le modèle de `tests/integration/documents-portees.test.ts:34`. Toute autre table déclarée plus tard demandera une décision d'ORCH.
- **La fonction reste à K.** Au registre, elle appartient à `UC42.replication-partielle` (K, `REGISTRE_RESPONSABILITES.md:532`). CAL-i l'écrit sous passage, sans en devenir titulaire. ORCH le note dans cette ligne à l'intégration.
- **SD et K n'ont plus de session** (SD : dernier commit le 2026-10-25, « PAUSE (non livré) » ; K : dernier commit le 2026-10-06). ORCH tranche pour eux en autonomie (D-147, `docs/DECISIONS.md:155`). Aucun accord de leur part n'est attendu.
- **Écart du registre à régler par ORCH dans le commit de lancement D-177** : SD et K y sont encore « actif » (`REGISTRE_RESPONSABILITES.md:68`, `:88`). ORCH met ces lignes à jour, ou écrit dans l'entrée du passage la raison qui le fait trancher pour eux (sessions sans activité). Sinon, point ouvert, relevé à l'étape 0 (point 4).
- **Registre.** ORCH inscrit le passage par une entrée nominative, état « accepté », sur le modèle de CH-49 (`REGISTRE_RESPONSABILITES.md:1249`) : CAL-i, SD, K et COORD, ces trois chemins, « uniquement », numéro D-177. [À VÉRIFIER] Avec cette entrée, `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` rend 0 bloquant (étape 0, point 4).

**Contrat partagé.**
- `types.ts` est changé par un **commit de contrat seul**, en tête de l'étape I1 (précédent : `docs/CONTRACTS.md:669`, §9.3, « d'abord un commit de contrat seul »).
- Personne d'autre n'écrit `types.ts` pendant le lot : rien chez SM-11 ni sur `claude/chantier-sd-documents` (`git log 45c08203..<branche> -- src/backend/modules/types.ts`, vide), rien dans le bloc de CAL-h.
- ORCH écrit la règle en §9.1 de `docs/CONTRACTS.md` et la ligne du journal (« Additif (champ facultatif) »), à l'intégration.

**Annonces P-6, écrites par ORCH dans le commit de lancement D-177, avant la création de la branche.**
- **SD** (journal de `docs/conception/propositions-2026-10-17/sync-documents.md`) et **K** (journal de `docs/chantiers/K-collaboration.md`) : passage nominatif sur `src/backend/modules/sync/station.ts` et `src/backend/modules/sync/realign.ts`, avec le texte « uniquement » du sous-bloc « Condition I1 » ; ordre (I1-1 à I1-5, avant l'étape 1b) ; essais (`cal-pret-non-servie`, 6a, 6b, non-régression de l'étape I1) ; aucun essai de SD ni de K modifié ; fonction restée à K. Et la **réponse d'ORCH** sur la raison de `projectfile.give` (Demande I4) : la copie n'étant pas répliquée, « aucune écriture répliquée » (`recovery-fields.ts:452`) reste vrai ; seul le texte « n'écrit qu'un fichier… » devient inexact, corrigé par ORCH après SM-11.
- **COORD** (`types.ts`) : même texte ; commit de contrat seul en I1-1 ; ligne du journal de `docs/CONTRACTS.md` écrite par ORCH à l'intégration.
- **SM-11** (relance 1) : l'entrée `workcal.0004_project_copies` de `tests/unit/migrations-frozen.test.ts` est écrite dès I1-2, en début de lot ; disjointe de `core.0014`, résolue par ORCH à l'intégration.

**Ordre dans le lot.** Voir « Étape I1 » (entre l'étape 1a et l'étape 1b). I1 et CAL-i sont intégrés ensemble : la table naît avec CAL-i, aucune intégration partielle. Une intégration avec un essai 6a, 6b ou `cal-pret-non-servie` rouge est refusée, sans `it.fails` : I1 est dans le lot, rien ne justifie d'exception.

**Essais.**

*Neuf : `tests/unit/cal-pret-non-servie.test.ts`* (écrit en I1-3 ; base réelle dans des dossiers d'essai, comme `tests/unit/sync-fichiers-objets.test.ts:231-237`). Un `it` par essai.
1. **« La copie est déclarée non servie, à portée projet, hors des trois listes »** (vrai registre).
   - `workcal.replication.unservedTables` vaut exactement `['workcal_project_copies']`. C'est la seule table non servie du registre.
   - Sa portée est `{ kind: 'project', project: { column: 'project_id' } }`.
   - Elle est absente de `stationTables`, de `replicatedTables` et de `reproducedTables` de **tout** module.
   - `checkTableScopes(BACKEND_MODULES, columnsOf).problems` est vide ; `replicatedTablesOf(BACKEND_MODULES)` ne la contient pas.
   - Ce qu'il prouve : R1 et R4 tenues, et la liste fermée.
2. **« Le fichier du projet la reprend toujours »** : `classifyTables` la classe `carried` avec sa portée ; `stationDataOf(BACKEND_MODULES).tables` ne la contient pas et `.unservedTables` la contient. Ce qu'il prouve : R2, F1A inchangé.
3. **« Règle du registre »**, garde pour l'avenir sans code de contrôle dans sync :
   - au moins une table non servie est déclarée (sinon l'essai serait vide de sens) ;
   - pour tout module, toute table non servie a **exactement** la portée `{ kind: 'project', project: { column: 'project_id' } }`, sans `via` ;
   - sa seule clé étrangère, s'il en a, est `project_id → projects` (`PRAGMA foreign_key_list` sur la base migrée) ;
   - elle n'est ni propre au poste, ni répliquée, ni reproduite, et n'est déclarée que par un module.
   - Ce qu'il prouve : le report de `realign.ts`, qui ne filtre que `project_id` (`:1094-1099`), vaut pour toute table non servie.
4. **« Retrait dans une copie de préparation »** : module témoin, table `temoin_non_servie (id, project_id REFERENCES projects)`, portée projet directe, déclarée non servie.
   - `removeStationData(copie, …, 'initial-state')` puis `'join'` vident la table ; `.tables.temoin_non_servie` vaut le nombre posé.
   - Les tables propres au poste sont toujours vidées (`toMatchObject`), et `projects` est intact.
   - Une table répliquée qui la référencerait refuse le retrait, avec le message existant (`station.ts:183`).
5. **« Nom mal formé »** : `unservedTables: ['x y']` est refusé, `INTERNAL`, « Table non servie mal nommée ».
6. **« Report au réalignement, projet perdu compris »** : `reportStationData` sur le module témoin, sur le modèle de `tests/unit/realign-report.test.ts:202`.
   - Ancienne copie : deux lignes de `temoin_non_servie`, l'une du projet `alpha`, l'autre de `beta`.
   - Copie servie : `projects` ne contient qu'`alpha` ; la table y est présente et vide (le point n'en a jamais).
   - Attendu : `report.stationTables.temoin_non_servie` vaut `{ copied: 1, dropped: 1 }` ; la ligne d'`alpha` est dans la copie préparée, identique ; aucun refus (clés étrangères `:1127-1153`, audit `:1241-1272`).

| Essai | I1-3 | I1-4a | I1-4b |
|---|---|---|---|
| 1, 2, 3 | rouge (aucune table non servie déclarée) | vert | vert |
| 4, 5 | rouge (`removeStationData` ignore la déclaration) | vert | vert |
| 6 | rouge | **rouge** (boucle `:1088` sur `station.tables` seules) | vert |

*Neuf : essais de fuite 6a, « passage en équipe d'un espace qui tient une copie »* (`tests/integration/cal-pret-fuites.test.ts`, écrits en I1-3).
- **Un `it` par chemin** (règle « un chemin par essai » de ce fichier), sur un **montage commun** (`beforeAll`, sur le modèle de `chain()` de `tests/integration/cal-workcal-portees.test.ts:72-107`). Un rouge n'arrête donc que son essai : chaque rouge attendu est observable. Les essais qui changent l'état (réalignements, tirage) viennent en dernier, dans l'ordre du tableau.
- **Montage.**
  - Marie travaille en espace individuel, avec les projets Alpha et Beta.
  - Deux lignes sont posées directement dans `workcal_project_copies` pour Alpha : l'équipe, et « Claire Fuite », absente du 2026-08-10 au 2026-08-14.
  - **Précondition**, vérifiée dans le montage (si elle échoue, tout le bloc échoue) : les deux lignes sont là ; la marque `2026-08-10` et le nom « Claire Fuite » ne figurent dans aucune autre table de Marie ; la marque diffère de la date de l'horloge de l'essai, pour qu'aucun horodatage écrit ensuite ne la contienne.
  - Puis `access.enableTeam` ; création des comptes Lou (administration, lit tout), Bob (lit Alpha entier) et Zoé (limitée à un élément d'Alpha, portée `object`, `src/core/access/decision.ts:35`) ; archive, `openPointWorkspace`, serveur, `sync.register` de Marie.
- **Preuve en octets** : le fichier de base, lu en octets, ne contient ni la marque ni le nom. C'est possible parce que `secure_delete` est actif et le journal en mode `DELETE` (`src/backend/db/sqlite.ts:67`, `:69-71`). Dans 6a, le nom peut être cherché en octets : la précondition garantit qu'il n'est nulle part ailleurs.

| Essai | Ce qu'il prouve | I1-3 | I1-4a | I1-4b |
|---|---|---|---|---|
| 6a-1 Point | `workcal_project_copies` vide ; ni marque ni nom dans les octets du fichier de base du point | rouge | vert | vert |
| 6a-2 Inscription de Marie | acceptée (concordance) ; Marie garde ses deux lignes | vert | vert | vert |
| 6a-3 Jonction de Lou | après `sync.join` : table vide ; ni marque ni nom dans les octets | rouge | vert | vert |
| 6a-4 Jonction de Bob | idem | rouge | vert | vert |
| 6a-5 Jonction de Zoé | idem | vert (elle ne lit pas Alpha entier, `authority.ts:601-608`) | vert | vert |
| 6a-6 État complet brut | `authority.snapshot(Lou, {})` sans `reduced` (modèle `tests/integration/sync-flux.test.ts:173`), restauré dans un dossier d'essai : table vide | rouge | vert | vert |
| 6a-7 États réduits de Lou et de Bob | `{ reduced: true }` (modèle `tests/integration/sync-etat-reduit-fichiers-objets.test.ts:285`), restaurés : table vide | rouge | vert | vert |
| 6a-8 État réduit de Zoé | idem | vert | vert | vert |
| 6a-9 Défense à la jonction | l'archive de Marie, qui porte les lignes, restaurée par `restoreWithoutStationData(…, 'join')` : table vide, `.tables.workcal_project_copies` vaut 2 | rouge | vert | vert |
| 6a-10 Réalignement de Marie | (`realign_requested`, modèle `tests/integration/sync-envoi-garde.test.ts:185`) ses deux lignes gardées, identiques. **Garde du report** | vert (la copie revient par l'état servi) | **rouge** : « réalignement de Marie : copie perdue » | vert |
| 6a-11 Trace du réalignement de Marie | `sync.realigned` : `data.stationTables.workcal_project_copies` vaut `{ copied: 2, dropped: 0 }` ; ni marque ni nom dans l'événement | rouge | rouge | vert |
| 6a-12 Réalignement de Bob | table vide ; ni marque ni nom dans les octets | rouge (la copie réduite servie les porte) | vert | vert |
| 6a-13 Dossier de récupération | après les réalignements, aucune entrée `sync_recovery_items` de Marie ni de Bob ne contient la marque ou le nom ; le nombre d'entrées ne change pas du fait de la copie | vert | vert | vert |
| 6a-14 Tirage | après un `workcal.setTeam` de Marie et un `sync.syncNow` partout : table vide au point, chez Lou, Bob et Zoé | rouge (point, Lou, Bob) | vert | vert |
| 6a-15 Aucune régression des six tables | empreintes `workcal_*` égales au point pour Lou, Bob et Marie ; Zoé reçoit les jours de l'équipe (`cal-workcal-portees.test.ts:116`) | vert | vert | vert |

- **Rouges attendus en I1-3** : 6a-1, 6a-3, 6a-4, 6a-6, 6a-7, 6a-9, 6a-11, 6a-12, 6a-14, et `cal-pret-non-servie` 1 à 6. **En I1-4a** : seuls 6a-10, 6a-11 et `cal-pret-non-servie` 6. **En I1-4b** : aucun. Tout autre écart est relevé au journal et donne lieu à une Demande (règle de l'étape 1b).
- Zoé est verte dès I1-3, et c'est attendu : l'essai garde seulement que cela reste vrai.

*Neuf : essais de fuite 6b, « parcours réel »* (même fichier, écrits à l'étape 1b ; ils remplacent l'essai 6 de la v3).
- Montage commun, un `it` par chemin. Paul prête Alpha, Marie le reprend.
- **Marque** : une date que seule la copie contient ; par défaut `2026-08-10`, premier jour d'absence de Claire (« Données d'essai » de l'étape 1b). Si elle apparaît ailleurs, en prendre une autre que seule la copie porte, par exemple une fermeture de l'équipe de Paul posée pour l'essai.
- **Précondition**, vérifiée dans le montage : la base de Marie porte au moins une ligne d'équipe et une ligne de Claire ; la marque figure dans `workcal_project_copies` et dans aucune autre table de Marie ; elle diffère de la date de l'horloge de l'essai.
- **Le nom de Claire n'est jamais cherché en octets.** La copie n'a une ligne pour Claire que si Claire est nommée dans le projet (« Les personnes », plus haut) : son nom est dans `items.fields` (sa carte d'Alpha, « Données d'essai »). Le point le reçoit par l'archive de Marie, et le remet à Bob, qui lit Alpha (`scopes.ts:211-215` ; `authority.ts:708-713`). Le nom est donc vérifié au niveau de la table seulement : `workcal_project_copies` vide.
- Marie passe en équipe, puis crée Bob (lit Alpha entier) et Zoé (limitée à un élément d'Alpha).
- Un `it` par chemin :
  - point : `workcal_project_copies` vide ; marque absente des octets du fichier de base ;
  - jonction de Bob ; jonction de Zoé : table vide ; marque absente des octets ;
  - réalignement de Marie : ses lignes gardées, identiques ;
  - réalignement de Bob : table vide ; marque absente des octets ;
  - dossier de récupération : aucune entrée de Marie ni de Bob ne contient la marque.
- [À VÉRIFIER] Après le réalignement de Marie, `access.disableTeam` sur un poste inscrit : `workcal.get().carried` rend de nouveau Alpha, avec les mêmes dates.
- Rouges par leur précondition (aucun écrivain de la copie n'existe encore) jusqu'au point (e) de l'étape 2, puis verts : I1 est déjà là. Constats au journal.

*Existants à adapter* (uniquement ces assertions ; relevés au journal avant toute modification).
- `tests/integration/cal-workcal-portees.test.ts` : **uniquement `:46`** (l'attendu de `tableScopes` gagne la portée projet de la copie), en I1-2, et un essai neuf pour la table de copie. `:22`, `:45` et `:47-55` restent vrais : la copie n'est ni répliquée ni dans la liste des six.
- `tests/integration/cal-rythme-equipe-api.test.ts:192` et `tests/unit/migrations-frozen.test.ts` : comme dans la v3, avancés en I1-2.
- `tests/unit/f1a-classement-tables.test.ts:32` : ajout de la table aux tables reprises (l'assertion n'est pas rendue fausse).
- **Aucun essai de SD, de K ni de COORD n'est modifié.**

*Non-régression rejouée en I1-5, puis à l'étape 3* (ce que chacun garde).
- **R1** : `tests/unit/sync-portees.test.ts` (`:54` inchangé).
- **Vrai registre sans problème de portée** : `tests/integration/sync-portees-declarees.test.ts:27`, `sync-portees-coordination.test.ts:28` (une ligne ajoutée par SM-11, fusion `56a86414`), `documents-portees.test.ts:28`.
- **R2** : `tests/unit/f1a-classement-tables.test.ts:55` (liste des tables propres au poste inchangée).
- **Retraits existants**, tous en `toMatchObject` : `tests/integration/ui-preferences.test.ts:154`, `t9-marques-api.test.ts:157`, `t9-modeles-fichier.test.ts:74`, `corr-ui-portee.test.ts:138`.
- **Ordre et message du retrait** : `tests/integration/sync-retrait-declencheurs.test.ts:120-130`. Les tables propres au poste passent d'abord, donc « table connector_syncs refusée » reste le premier refus.
- **R6** : `tests/integration/extensions-station.test.ts:404` (cinq fichiers).
- **Retrait asynchrone, verrous, préparation** : `sync-historique-poste`, `sync-station-*`, `sync-point-etat-retrait`.
- **Report au réalignement inchangé** pour les tables propres au poste : `tests/unit/realign-report.test.ts:202`, `tests/integration/sync-realign.test.ts`, `sync-portee-copie-stable`, `connectors-acces-realignement`, `providers-answers-realignement`, `dossier-partage-realignement`, `sync-realign-sauvegardes-magasin`.
- **Dossier de récupération** : `tests/integration/sync-dossier-recuperation.test.ts`, `doc-versions-recuperation.test.ts`.
- **Concordance et réplication des jours** : `cal-workcal-portees`, `sync-review-m3`, `sync-capacites-equipe`, `cal-personnes-fuites`.
- **Déclarations** : `tests/unit/capture-declarations.test.ts:107-130`. La copie figure parmi les tables « non encore déclarées » : c'est une information (`console.info`, `:128`), pas un échec.

**Fichiers.** Sous-bloc « Condition I1 » du bloc CAL-i (« Fichiers attribués »).

**Documents d'ORCH à l'intégration** (jamais écrits par CAL-i) : `docs/CONTRACTS.md` (règle §9.1 et ligne du journal) ; `docs/exploitation/POINT_SYNCHRONISATION.md:157-162` (Demande I6) ; le registre (passage, et note dans la ligne `UC42.replication-partielle`).

**Limites qui restent** (à écrire dans « Limites du lot CAL-i »).
1. **L'archive d'état initial porte la copie.**
   - C'est une sauvegarde complète du poste de Marie : `VACUUM INTO` de toute la base (`src/backend/modules/backup/archive.ts:368`).
   - Le point ne la charge jamais, mais le fichier déposé chez l'exploitant la contient, comme les données propres au poste.
   - Le guide d'exploitation dit déjà de supprimer l'archive et de ne la confier qu'à un exploitant de confiance (`docs/exploitation/POINT_SYNCHRONISATION.md:157-162`).
   - **Demande I6 (ORCH, à l'intégration)** : ajouter « les dates portées par un prêt » à la parenthèse de `:159-160`.
2. **Sauvegardes et exports du poste de Marie** : ils portent la copie, puisque c'est son disque (Q5 (a)). Une sauvegarde copiée ailleurs sort de la synchronisation, et I1 n'y peut rien.
3. **L'effacement se fait au mieux.** `secure_delete` écrase les pages libérées (`sqlite.ts:69-71`), sans garantie sur un SSD ni sur un système de fichiers journalisé (comme `src/backend/sync-server/contents.ts:13`).
4. **Un poste de Marie qui rejoint de nouveau depuis le point** (réinstallation) perd la copie, et en même temps la ligne de relais (propre au poste, vidée à la jonction). Le prêt n'est alors plus « tenu » sur ce poste : c'est cohérent, rien n'est servi.
5. **Au réalignement, la copie suit les projets encore en portée** (`realign.ts:874`, `:1094-1099`) : un projet perdu perd sa copie, comme les tables propres au poste (§B.3). Essayé sur une table témoin (`cal-pret-non-servie` 6) ; pour `workcal_project_copies` elle-même, 6a et 6b n'ont que Marie, administratrice, qui garde tous ses projets.
6. **Le report ne vaut que pour une portée projet directe sur `project_id`.** Le contrat et l'essai 3 l'exigent ; toute autre forme demande une décision d'ORCH et un changement du report (variante `rowVerdict`, « Voies écartées »).
7. **Aucun retrait défensif dans la copie servie au réalignement**, comme pour les tables propres au poste. Un point **sans I1** qui aurait des lignes ferait refuser le réalignement de Marie (clé primaire en double) et les servirait à Bob ; un point à jour vide la table dans tout état réduit, donc dans toute copie de réalignement (`authority.ts:712`), et ne la garderait que sur son disque et dans l'état complet brut, que la jonction vide (précision d'ORCH, D-180). C'est sans objet : la table et I1 arrivent ensemble, et aucun point ne l'a jamais eue. D'où « jamais CAL-i sans I1 ». Pour la même raison, un point démarré avant I1 n'est pas à nettoyer.
8. **Notion neuve** : une « portée sans remise ». La phrase de `reduced.ts:6-7` (« Le point garde toujours toutes les lignes ») n'est pas touchée : elle est hors du passage, et reste vraie pour les lignes que le point reçoit. `report.stationTables` du réalignement compte aussi les tables non servies (nom et nombres, jamais une date). Le refus de clé étrangère garde son texte « Données propres au poste… » (`station.ts:183`).
9. **`capture-declarations`** affiche la copie parmi les tables « non encore déclarées » (information seulement).
10. **Le registre dit encore SD et K « actif »** (`REGISTRE_RESPONSABILITES.md:68`, `:88`) tant qu'ORCH ne l'a pas mis à jour : voir « Qui la fait ».
11. **Ce que la preuve ne couvre pas.** Le compte limité (Zoé) ne recevait déjà pas la copie sans I1 (`authority.ts:601-608`) : l'essai garde seulement que cela reste vrai. Rien n'est vu par une personne, puisqu'I1 n'a pas d'écran. Rien n'est essayé sous Windows (D-62). `disableTeam` sur un poste inscrit est [À VÉRIFIER].

**Estimation** : I1 ajoute 5 à 10 $ [H] au lot, qui passe de 35 à 55 $ à 40 à 65 $ [H].

#### Points à dire au propriétaire avec la livraison (non bloquants ; propositions réversibles)

- (a) Rien ne voyage avec un **don définitif** : le fichier porte la table vide, et une copie reçue avant est retirée par la mise à jour. Q5 ne parle que du prêt.
- (b) Pour un projet **tenu par un prêt**, seuls les jours portés comptent : les jours notés sur le poste de l'emprunteur, les siens compris, n'y servent pas (lecture de « Marie compte alors comme Paul »). Ses autres projets gardent ses jours.
- (c) Les dates portées ne voyagent que dans le **fichier du prêt** et dans le **fichier de retour** (mêmes dates, même dossier) ; un « Enregistrer », un « Exporter le projet » ou un don définitif n'en portent aucune.
- (d) Retiré des points non bloquants : c'est la **condition I1**, remplie par la voie technique. À dire avec la livraison, sans question : l'archive d'état initial déposée chez l'exploitant porte la copie, comme les données propres au poste (limite 1 de « Condition I1 », Demande I6).
- (e) Le **rythme** de chaque personne nommée (temps partiel) et ses jours « travaillés quand même » voyagent aussi : sans eux, Marie ne compte pas comme Paul. La phrase de l'aperçu dit « les jours et le rythme de travail de ‹noms› ».
- (f) Toutes les dates actives des personnes nommées voyagent, **passées comprises**.
- (g) « Nommées dans le projet » veut dire : responsables (champ texte compris), ressources de la charge (champ texte compris), modèles de carte, étapes « responsable » des boutons, valeurs par défaut, **éléments à la corbeille compris**. Les champs personne de la fiche du projet ne font rien voyager.
- (h) La **charge partagée** (portefeuille) de l'emprunteur compte avec les jours de son espace (Demande I5). L'onglet « Charge » du projet emprunté compte avec les jours portés.
- (i) La copie est un **instantané du jour du prêt**. Un changement chez Paul ne parvient à Marie qu'avec un nouveau prêt ; « Prolonger » ne met pas la copie à jour.
- (j) Marie voit les **dates portées**, en lecture seule, dans une liste repliable du bandeau de la fiche du projet.
- (k) Qui **reprend sans accord** un fichier de prêt, y compris un prêt sans destinataire, compte avec ses propres jours, puisqu'il peut redonner le projet avec ses jours. L'autre lecture : servir la copie quand l'offre reprise est un prêt ; il faudrait alors décider ce que porte son prochain prêt.

#### Première relecture (brouillon v1 → v2), pour mémoire

Chaque défaut a été revérifié dans le code de `/home/user/wt-g23`.

- **Haute — `projectfile.relays` lu par le chargeur des rappels** : le serveur décide en un seul appel (`carried` dans `workcal.get`), et le chargeur ne lit plus les relais.
- **Moyenne — personnes copiées incomplètes** : sources multiples, une seule fonction pure, un essai par source (complété en v3 : sixième source et corbeille).
- **Moyenne — anonymisation par forme exacte** : un bloc par forme exacte, après SM-11.
- **Moyenne — l'écran ne dit pas quels jours ont servi** : phrase du bandeau, notes du centre de rappels, guide 16 (complété en v3 : liste des dates portées).
- **Moyenne — « Voir ce qui voyage » sans dates** : liste repliable des dates, même fonction que l'écrivain.
- **Moyenne — `f3-donner.test.ts:82` et `f3b-sans-effet.test.ts:41-42` oubliés** : relevés (en v3, `f3b-sans-effet` reste vrai par la règle des fichiers).
- **Basses** : numéro D-175 ; UUID version 4 ; rythme et jours travaillés dits au propriétaire ; trois états de `ReminderProject.calendarOf` ; aucune intégration partielle ; appel de `loadDueDays` attribué ; titulaire unique de `workcal/**` et numéro `0004` réservé ; dérogation à la règle 2 nommée ; essai de fuite 2 sur un écart d'événements.
- **Après CAL-g et CAL-k** : migration 0004, rythmes datés de l'équipe copiés, six tables dans `cal-workcal-portees` ; `finance.workload` du projet emprunté passe au projet porté ; `portfolio.workload` gardé (point (h)) ; `access/service.ts` non touché ; « jamais une date » (D-170).
- **Demande 6** : défaut confirmé par la sonde ; `select.ts:308` juste.

#### Relecture du lancement (D-175)

Douze défauts relevés par deux relecteurs sur la v2 ; chacun revérifié dans le code de `/home/user/wt-g23` à `3e66a521`. Tous sont retenus.

1. **Essai de CAL-k rendu rouge par `workcal.0004` (moyenne)** — retenu. Vérifié : `cal-rythme-equipe-api.test.ts:192` fige la liste exacte des trois migrations ; `:262` (`slice(0, 2)`) reste valable. Ajouté au tableau de l'étape 0, aux essais rendus faux et à la liste fermée (uniquement l'entrée de `:192`), et à l'annonce P-6.
2. **e2e : « dans 2 jours de travail » jamais affiché (moyenne)** — retenu, seconde voie. Vérifié : `compute.ts:62-64` donne `next` vrai pour J+4 (`after` = 1), et `lineDueLabel` (`reminders-model.ts:43-50`) rend alors « au prochain jour de travail ». Échéance posée à J+5 : « dans 3 jours de travail » (J, J+4, J+5), 2 jours après aujourd'hui, donc proche (`SOON_DAYS` et `DEFAULT_BOARD_LEAD` valent 3) ; sans la copie, 6 et 5, pas proche. `lineDueLabel` est exclu de la liste « uniquement » ; recompte au journal.
3. **Reprise du projet emprunté pour CAL-h : responsables contradictoires, service du planning oublié (moyenne)** — retenu. Vérifié dans les deux brouillons (I2 de la v2 contre H1 de `CAL-h-v2.md:21`, `:157`). Titulaire unique : ORCH, par la Demande H1 de CAL-h, après l'intégration du second lot, dans un commit distinct ; I2 retirée ; `planning/service.ts` (`readCalendars(db, { projectId })`) inscrit ; cas « projet emprunté » dans `cal-planning-serveur` et `cal-pret-ecrans`. La l.52 dit maintenant que la lecture serveur de CAL-h vit dans son module `planning` ; la liste « CAL-h, actif » est refaite d'après le bloc attribué de `CAL-h-v2.md` (module `planning`, `workday-spans.ts`, `timeline-days.css`, `catalog.ts`, `access/service.ts`, `COPY_NOTE`, guides 04, 05 et 13 ; `styles.css` et `core/domain/baselines.ts` retirés).
4. **Prêts en cours et copies rendues avant la mise à jour bloqués en `changed_here` (moyenne)** — retenu, par un correctif plutôt qu'une limite. Vérifié : `select.ts:339`, `project-relay.ts:214-219` (nom et colonnes hachés même pour une table vide), `service.ts:308`, `update.ts:120-121`. Règle nommée `LENT_COPY_TABLES` dans `select.ts` : la table sort de l'état commun aux deux seuls calculs de l'empreinte (`service.ts:308`, `update.ts:120`, attribués avec « uniquement », passage COORD). Essais dans `cal-pret-fichier` : un prêt ouvert avant la mise à jour et rendu après est accepté ; une copie rendue avant se rouvre par un nouveau prêt après. Reste une limite écrite : un prêt d'avant la mise à jour ne porte aucun jour. `POSPROJET.md` attribué pour deux phrases.
5. **Copie ignorée pour une reprise sans accord, y compris un prêt sans destinataire (moyenne)** — retenu. Vérifié : `take.ts:65-66`, `project-relay.ts:106-122`. Règle gardée, marquée [P], avec sa raison (un projet repris se redonne, guide 16 `:112`, et prêterait les jours de ce poste) ; point (k) au propriétaire avec l'autre lecture ; essais du prêt sans destinataire et d'un prêt adressé à un autre nom.
6. **Sources de noms incomplètes : ressource de la charge en champ texte, éléments à la corbeille (moyenne)** — retenu. Vérifié : `finance/config.ts:91-93` (`['person', 'text']`), `finance/workload.ts:374`, `:396`. Sixième source (`cfg.resourceField ?? roles.assignee`, valeur et valeur par défaut) ; corbeille comprise [P, point (g)], un élément se restaurant (D-64) ; phrase fautive de la v2 (« couvre … les ressources de la charge ») corrigée ; essais « ressource en champ texte » et « élément restauré ».
7. **Reprise des lecteurs de CAL-h : deux responsables, lecteur serveur du planning absent (moyenne)** — retenu, même correction que le défaut 3 (titulaire unique ORCH, H1 ; consigne « CAL-h se recale » retirée de CAL-i ; essai d'intégration sur `planning.workdays`).
8. **Point (b) : une personne locale passe avant la personne portée, même hors homonymie (moyenne)** — retenu. Vérifié : `workcal-resolve.ts:146-148` (locale d'abord), `workcal/service.ts:81` (en espace individuel, la personne du poste sous le nom du profil). Pour un projet tenu par un prêt, `read.ts` et `calendarsForProject` passent `people: []` ; `workcal-resolve.ts` inchangé. Essai « Marie nommée sur une carte et ayant ses propres jours » ; le point (b) dit maintenant la conséquence réelle.
9. **La copie part avec chaque « Enregistrer » et « Exporter » du prêteur (moyenne)** — retenu. Même règle nommée : `fileTables` ne garde les lignes que dans un fichier de prêt ou de retour, appliquée par `fabricateProjectFile` après la collecte (jamais dans `collectProject`, que relisent U4 et le plan). L'essai de fuite 5 vérifie l'absence (en `it`) ; `f3b-sans-effet` reste vrai ; point (c) réécrit.
10. **Résidu du passage en équipe livré en `it.fails` (moyenne)** — retenu. Vérifié : fiche l.751 ; une table propre au poste ne peut avoir de portée (`checkTableScopes`), donc la voie passe par la synchronisation. En v3, I1 devenait une condition de lancement ; **en v4, elle est remplie par la voie technique**, faite par CAL-i sous passage nominatif d'ORCH (« Condition I1 »), essais 6a et 6b en `it`, verts avant l'intégration. Le point (d) quitte les points non bloquants.
11. **Copie remplacée ou retirée chez le prêteur : retour attendu refusé à tort (basse)** — retenu. Vérifié : `update.ts:115-121` et le parcours de `f3-gardes-usage.test.ts:161-176`. Corrigé par la même règle (copie hors de l'état commun), plutôt qu'en gelant la copie, ce qui garde « un nouveau prêt met la copie à jour » ; essais avec reprise de la main puis prêt à Léa, et puis don définitif.
12. **Point (j) : Marie ne voit jamais les dates portées (basse)** — retenu. Liste repliable en lecture seule « Dates portées par ce prêt » dans `RelayBanner.tsx` et `relay-messages.ts` (déjà attribués), calculée par `lentCopySummary` ; une seule lecture `workcal.get` par le crochet unique, seulement quand la ligne dit `'carried'`. Essai écran et pas e2e ; le point (j) dit la forme [P].

**Constats de cette relecture, pour ORCH** (hors des douze défauts).
- La liste « fichiers de CAL-i » de `CAL-h-v2.md:345` cite `sync/recovery-fields.ts`, que CAL-i ne touche pas, et n'a pas `projectfile/service.ts`, `projectfile/update.ts`, `RelayBanner.tsx`, `POSPROJET.md` ni `cal-rythme-equipe-api.test.ts` : à refaire à la fusion des deux sections. Aucun de ces fichiers n'est attribué à CAL-h : pas de recoupement.
- Le texte de H1 dans la section CAL-h doit nommer les mêmes fichiers et essais que la section « Coordination avec CAL-h » ci-dessus (un seul texte, deux renvois).

#### Relecture de la condition I1 (D-175)

Huit défauts relevés par deux relecteurs adverses sur `I1-v1.md` ; chacun revérifié par `git show` et `git diff` à `45c08203` (la copie `/home/user/wt-g23` a été retirée ; le code cité est identique à `3e66a521`). Les huit sont retenus ; aucun n'est écarté. Le lancement de CAL-i passe sous D-177 ; cette relecture reste rattachée à D-175, qui prépare CAL-i (« lancement après la voie technique de la condition I1 », `docs/DECISIONS.md:183`).

1. **Essai 6b impossible à rendre vert : preuve en octets sur le nom de Claire (moyenne, relecteur 1)** — retenu. Vérifié : la copie n'a une ligne pour Claire que si Claire est nommée dans le projet (« Les personnes ») ; sa carte d'Alpha (« Données d'essai ») met son nom dans `items.fields`, que le point reçoit par l'archive de Marie et remet à Bob, qui lit Alpha (`scopes.ts:211-215`, `authority.ts:708-713`). Corrigé : 6b ne cherche en octets qu'une marque que seule la copie contient (par défaut `2026-08-10`), sous la précondition de 6a (absente de toute autre table de Marie, différente de la date de l'horloge) ; le nom est vérifié au niveau de la table (`workcal_project_copies` vide au point, chez Bob et chez Zoé). La condition « marque différente de la date de l'horloge » est ajoutée à 6a.
2. **Essai 6a d'un seul tenant : rouges annoncés non observables, report jamais vu rouge (moyenne, relecteur 1)** — retenu. Vérifié : le report ne vient que de la boucle `realign.ts:1088-1110` ; un `expect` qui échoue arrête son essai ; I1-4 livrait `station.ts` et `realign.ts` dans un même commit. Corrigé : 6a devient quinze `it` (6a-1 à 6a-15) sur un montage commun, avec le tableau des états attendus en I1-3, I1-4a et I1-4b ; I1-4 est coupé en I1-4a (`station.ts` et déclaration de workcal ; rouge constaté « réalignement de Marie : copie perdue », 6a-10) et I1-4b (`realign.ts`) ; « vert avant I1 » ne vaut plus que pour 6a-10.
3. **Report des tables non servies filtré par la seule colonne littérale `project_id` ; branche « projet perdu » jamais essayée (basse, relecteur 1)** — retenu. Vérifié : `hasProject` (`realign.ts:1094-1099`) ; refus sur clé étrangère rompue hors des tables propres au poste (`:1127-1136`) et audit de portée (`:1241-1272`). Corrigé : le contrat et l'essai 3 exigent la portée `{ kind: 'project', project: { column: 'project_id' } }` sans `via`, et une seule clé étrangère, vers `projects` ; essai 6 neuf de `cal-pret-non-servie` (`reportStationData` sur une table témoin, deux projets dont un perdu : `{ copied: 1, dropped: 1 }`, modèle `realign-report.test.ts:202`), rouge jusqu'à I1-4b ; limites 5 et 6.
4. **Lancement de CAL-i rattaché à D-175, déjà pris par le lancement de CAL-h (basse, relecteur 1)** — retenu. Vérifié : commit `b05eade8` « D-175 : CAL-h lancé » ; `docs/DECISIONS.md:183` (« CAL-i : préparé (fiche v3), lancement après la voie technique de la condition I1 ») et `:184` (D-176, SM-11) ; aucun D-177 dans `DECISIONS.md` ni dans les messages de commit (`git log --all --grep=D-177`, vide). Corrigé : CAL-i est lancé sous D-177, par son propre commit de lancement, qui porte la décision, les annonces P-6, l'entrée nominative du passage et les lignes du registre ; légende, « Lancement », « Part », étape 0 (points 1, 2 et 3) et bloc attribué mis à jour.
5. **Remplacement manquant : « `:22` et `:45-55` rendus faux » à l'étape 1b ; « confirmation de SD et K » pour `projectfile.give` et la Demande I4 (moyenne, relecteur 2)** — retenu. Vérifié : `cal-workcal-portees.test.ts:22` (`TABLES`), `:45` (`replicatedTables` égal à `TABLES`), `:46` (`tableScopes` en `toEqual`), `:47-55` (classement « workspace » des seules `TABLES`) : ajouter la copie à `TABLES` rendrait `:45` et `:55` rouges et effacerait la preuve R4. Corrigé : « Essais existants rendus faux » de l'étape 1b dit « uniquement `:46` » ; `projectfile.give` (section « Export anonymisé ») et la Demande I4 disent « réponse écrite par ORCH dans l'annonce P-6 (SD et K sans session, D-147) ».
6. **Liste des rouges attendus en I1-3 fausse : réalignement de Bob et tirage rouges avant I1, et non verts (basse, relecteur 2)** — retenu. Vérifié : avant I1, le point a les lignes (`station.ts:142-158` ne vide que les `stationTables`), la copie réduite servie à Bob les porte (`authority.ts:708-713`, `realign.ts:1088`) et sa jonction les garde (`sync/index.ts:549`). Corrigé par le tableau de 6a : en I1-3, rouges 6a-1, 6a-3, 6a-4, 6a-6, 6a-7, 6a-9, 6a-11, 6a-12 et 6a-14 ; seul « Marie garde ses deux lignes » (6a-10) est vert avant I1, puis rouge en I1-4a.
7. **Report générique filtré par `project_id`, alors que le contrat promettait « pour les projets encore en portée » pour toute portée projet (basse, relecteur 2)** — retenu ; doublon du défaut 3, même correction. La variante « filtrer par `rowVerdict` » est écrite dans « Voies écartées », en réserve pour une décision d'ORCH.
8. **Affirmation P-8 inexacte : `integ-g24` touche aussi `migrations-frozen.test.ts`, que I1-2 écrit ; base déplacée (basse, relecteur 2)** — retenu. Vérifié : fusion `56a86414` (entrée `core.0014_method_draft_archive` après `:261` de `migrations-frozen.test.ts` ; aussi `anonymize.ts`, `recovery-fields.ts`, `sync-portees-coordination.test.ts`) ; `origin/claude/sm-11-studio-versions` touche `migrations-frozen.test.ts` (`3eb7a74f`) ; `git diff --stat 3e66a521 45c08203 -- src tests scripts` ne montre que `check-boundaries.mjs`, `WorkDaysPage.tsx`, `team-rhythm-messages.ts` et `cal-rythme-equipe-ecran.test.ts`. Corrigé : P-8 de « Condition I1 », base `45c08203`, étape 0 (point 1 : relevés de SM-11 refaits après sa relance 1 ; point 10 : passage simultané avancé en I1-2, écrit au journal) et annonce P-6 à SM-11.

**Constats de cette relecture, pour ORCH** (hors des huit défauts).
- Les lignes du registre ont glissé d'une ligne après `:670` (`CAL.planning-jours`) entre `3e66a521` et `45c08203` : CH-49 est à `REGISTRE_RESPONSABILITES.md:1249` (la proposition citait `:1248`).
- `authority.ts:2634-2635` est le refus d'un point hors équipe, et `:2623` le test « premier démarrage » (la proposition citait `:2633-2635` et `:2624`).
- `claude/cal-h-planning` n'est pas encore poussée à `45c08203` : le relevé P-8 de CAL-h reste à faire à l'étape 0.

## Décisions d'ORCH avant CAL-j (2026-11-08, D-181 ; réversibles)

Lot lancé après l'intégration de CAL-i (D-180). Fiche préparée par un workflow d'ORCH (rédaction sur le code d'`integ-g26`, deux relecteurs adverses, quatorze défauts vérifiés dans le code, douze retenus et deux en partie : « Relecture du lancement » ci-dessous). **La Demande 5 (`todayOf` rend le jour UTC) est faite par CAL-j en étape 1a, avant tout autre code : la condition « Demande 5 corrigée et intégrée avant CAL-j », écrite ailleurs dans cette fiche, est levée par D-181.** Le lot n'écrit dans cette fiche que « Journal du lot CAL-j », « Demandes du lot CAL-j » (J1, J2…) et « Limites du lot CAL-j ».

### CAL-j (échéance du prêt en jours de travail, Demande 5 en étape 1a), d'après D-136 Q1, Q3, Q4 (a), Q5 (a) et Q6 (a)

Lot lancé sous **D-181**, après la clôture de D-180 (CAL-i intégré avec la reprise H1, les Demandes I3 et I4 et les correctifs de la relecture adverse). Fiche préparée par un workflow d'ORCH en lecture seule sur `integ-g26` (tête `20dcb3cc`), puis relue par deux relecteurs adverses : quatorze défauts, chacun revérifié dans le code de `20dcb3cc` ; douze retenus, un retenu en partie (R2-1), un retenu avec une correction plus étroite (R2-4) (« Relecture du lancement (D-181) », fin de ce texte). Aucun essai, aucun build, aucun e2e n'a tourné pour la rédaction : rien n'y est [VÉRIFIÉ]. Marques : [LU] relu dans le code ou la fiche à `20dcb3cc` ; [RELEVÉ] lu par `git log` ou `git grep` ; [P] proposition réversible d'ORCH ; [H] hypothèse non calibrée ; [À DIRE] point à dire au propriétaire avec la livraison ; [À VÉRIFIER] point de l'étape 0 ou d'un essai. Aucune règle métier neuve : ce que D-136 ne tranche pas est marqué [P] et dit au propriétaire. Le lot n'écrit dans cette fiche que « Journal du lot CAL-j », « Demandes du lot CAL-j » (J1, J2…) et « Limites du lot CAL-j ».

#### Sources et précédents suivis

**Réponses du propriétaire, qui priment** (« Toutes les réponses suivent la recommandation de la fiche », `:27`).
- Q1 (1), recommandation retenue, `:85` : « Ce qui ne nomme personne (un prêt, les références) compte avec les jours de l'équipe. » Et D-136 Q1 : « l'écran dit quels jours ont servi ».
- Q5 (a), `:176-180` : les jours voyagent, en lecture seule, et « Marie compte alors comme Paul, **y compris pour l'échéance du prêt** ».
- Q4 (a), `:166-171` : « en retard » commence le lendemain de l'échéance, comme aujourd'hui ; « en retard de N jours » compte les jours de travail passés depuis l'échéance, aujourd'hui compris ; avant le premier jour travaillé, « en retard » sans nombre ; « la date n'est jamais déplacée, et l'écran dit « tombe un jour non travaillé » ». Exemple de la question (`:166`) : « prêt à rendre le vendredi 7, vu le lundi 10 ».
- Q4 (d) (avertissement à la saisie) **n'est pas retenue** : aucun avertissement dans le formulaire du prêt.
- Q3 (1), `:143-150` : chaque nombre passe en jours de travail lot par lot, « la charge et le prêt en dernier » ; « pendant ce temps, une phrase à l'écran dit quels nombres sont encore en jours du calendrier » (`:145`) ; restent en jours du calendrier les dates et « les durées de sécurité ».
- Q6 (a), `:189` : « une demi-journée travaillée compte 1 pour une alerte, 0,5 pour la charge ».

**Précédents d'ORCH.**
- D-142 : un seul lecteur serveur (`workcal/read.ts`) ; le serveur résout lui-même le calendrier. Demande 13 (horloge du processus principal injectable pour les e2e) : « horloge e2e non retenue » (`:384`).
- D-158 : le serveur décide ; un calendrier envoyé par l'écran est refusé.
- D-160 (intégration de CAL-d) : PD-2 comparait un jour UTC à un jour local ; corrigé par le jour local du poste (`ruleDayOf`, `src/core/domain/automation-rules.ts:397-400` [LU] : `toIsoDate(new Date(t))`).
- D-162 (CAL-e) : « en retard de N jours de travail », « en retard » sans nombre, repli en jours du calendrier quand les jours ne se lisent pas ou hors de 2000 à 2999, avec une phrase (`reminderWork`, `src/core/reminders/compute.ts:55-68` ; `lineDueLabel`, `src/renderer/features/reminders/reminders-model.ts:43-51` [LU]). `reminderWork` ne pose que les bornes 2000 à 2999, aucune borne de durée.
- D-164 et D-166 : l'écran ne devine jamais une date écrite. D-164 garde en jours du calendrier les cadences « tous les N jours » des répétitions, déjà créées et nouvelles ; la cadence « tous les N jours de travail » est la Demande F2, ouverte (`:2807`).
- D-172 (CAL-k) : rythme daté de l'équipe ; CAL-r : chaque jour prend son rythme.
- D-177 (CAL-i) : pour un projet tenu par un prêt, seuls les jours portés comptent (point (b)) ; copie illisible : jamais un repli silencieux sur les jours de l'emprunteur ; reprise sans accord : jours propres (point (k)) ; prêt fait avant la mise à jour : aucun jour porté (limite).

**Le code d'aujourd'hui** [LU à `20dcb3cc`].
- `src/backend/modules/projectfile/relay.ts:62-65` : `todayOf(session)` rend `session.now().slice(0, 10)`, le **jour UTC**, alors que son commentaire dit « jour AAAA-MM-JJ du poste ». Il sert à `listRelays` (`:69`), à `judgeUntil` du don (`:157`) et de « Prolonger » (`:430`), et au garde de F3B (`src/backend/modules/projectfile/lent-guard.ts:28`, `:134-139`).
- `src/backend/modules/projectfile/relay.ts:67-98` : le **serveur** calcule l'échéance (`relayDue`, `:76`) et sa phrase de chaque ligne ouverte, par `due: { ...due, text: dueText(due, r.until_date) }` (`:93`).
- `src/core/domain/project-relay.ts:169-183` : `RelayDue` et `relayDue` comptent des jours du calendrier (`overdue`, `today`, `upcoming` si 3 jours au plus, `later`). `isRealDate` (`:26-32`) refuse les années 0001 à 0099 (`Date.UTC` les lit comme 1900 à 1999) et accepte 0100 à 9999.
- `src/core/domain/relay-text.ts:20-32` : `dueText` rend « À rendre aujourd’hui », « En retard de N jours », « À rendre le JJ/MM/AAAA », avec l'apostrophe typographique (’, U+2019), comme « jusqu’au » (`:50-51`).
- `src/renderer/features/sharing/relay-messages.ts:66-69` et `:90-101` : l'écran **affiche** `due.text` ; la liste « Prêts en cours » (étiquette « Prêts et dons de ce poste », `RelaysPanel.tsx:97`) le montre pour toute ligne ouverte ; le bandeau seulement le jour de l'échéance et après (`today`, `overdue`, `:99-100`).
- `src/core/domain/relay-guard.ts:30-42` : le garde de F3B appelle `relayDue` sans calendrier ; `overdueDays` ne sert qu'à choisir « il devait être rendu le … » (`relay-text.ts:105`, `overdueDays > 0`) ; aucun nombre affiché.
- `src/backend/modules/projectfile/take.ts:65-66`, `:107`, `:219-227` : une reprise sans accord (`takeover`) et un don définitif (`transfer`) n'ont **aucune date de fin** : aucune échéance.
- `src/backend/modules/workcal/read.ts:198-202` (`heldByLend`), `:206-215` et `:247-255` (`readCalendars` : copie lisible → `{ team, people: [], project: copie }` ; illisible → `PosError` `carried_unreadable`, `:253`), `:261-264` (`readCalendarOf`) ; `src/core/domain/workcal-resolve.ts:49-52` (`sameName` : un nom `null` ne désigne jamais une personne) et `:142-149` (`calendarFor` : avec un projet porté, la base est l'équipe portée, origine `project`).
- `src/core/contracts/api/projectfile.ts:235-236` : `ProjectRelayView.due` vaut `{ state; days; text }`, sans autre champ ; `:358` : `projectfile.relays` prend `z.strictObject({})`.

#### Lancement, ordre et coordination

- **Lancement sous D-181**, par son propre commit, **après la clôture de D-180** (vérification complète de `integ-g26` passée et inscrite). Sinon, STOP.
- **Branche** `claude/cal-j-pret-echeance` (nom écrit à `CAL-JOURS-DE-TRAVAIL.md:5`), depuis la tête de `claude/scr-integration` qui contient D-180 clos et le commit de lancement D-181 ; SHA cité à l'étape 0.
- **La Demande 5 devient l'étape 1a de CAL-j.** La condition « Demande 5 intégrée avant CAL-j » est **levée par D-181** partout où elle est écrite : inventaire (`:338`), D-142 (`:384`, « `todayOf` avant CAL-j »), D-177 (`:784`, « CAL-j part après l'intégration de CAL-i et de la Demande 5 »), lot CAL-i (`:1851`), ancien lot CAL-j (`:2133`, remplacé), « Ordre recommandé » (`:2145`), Demande 5 (`:2760`, « avant CAL-j »). Titulaire de la correction : CAL-j, sous passage COORD (F3 et F3B clos ; `F3.relais-projet` repris par F3B, registre `:679`).
- **Le commit de lancement D-181 porte** : la décision (avec la levée ci-dessus) ; la fonction `CAL.pret-echeance` au registre (prévue par la Demande 1, absente à `20dcb3cc` [RELEVÉ]), la Demande 5 rattachée ; l'extension de l'exception de `scripts/check-boundaries.mjs` (ci-dessous) ; les annonces P-6 (ci-dessous) ; les reports dans la fiche : le bloc attribué, la ligne CAL-j de l'inventaire (`:338`), la ligne CAL-j de « Fichiers prévus » (`:2418`), le remplacement de « Lot CAL-j » (`:2131-2135`), et une mention « levée par D-181 : la Demande 5 est l'étape 1a de CAL-j » à `:784`, `:1851`, `:2145` et `:2760`.
- **Aucun autre lot CAL n'est actif** : CAL-a à CAL-k et CAL-r sont intégrés ; CAL-i l'est par D-180. `listRelays` porte déjà le champ `workdays` de CAL-i (`relay.ts:77-80`, `:95`) : CAL-j ne touche que le calcul de `due`, jamais ce champ.
- **P-8** [RELEVÉ à `20dcb3cc`] : aucune des 129 branches non intégrées (locales et distantes) n'a de commit hors de `HEAD` sur `projectfile/relay.ts`, `lent-guard.ts`, `project-relay.ts`, `relay-text.ts`, `relay-guard.ts`, `contracts/project-relay.ts`, `contracts/api/projectfile.ts`, le guide 16, `f3-relais-projet.spec.ts` ni `f3-relais-table.test.ts`. À refaire à l'étape 0.
- **Ordre interne** : la Demande 5 d'abord (étape 1a, seule, rouge puis verte), puis les rouges de CAL-j (étape 1b), puis le code (étape 2).
- **Intégration** : le lot entier, après la relecture adverse. [P] Si le lot s'arrête après l'étape 1a, ORCH peut intégrer la Demande 5 seule : elle ne change aucun nombre, seulement le jour (« aujourd'hui » local), et elle est réversible.

**Exception de `scripts/check-boundaries.mjs`, écrite par ORCH dans le commit de lancement.** `exceptionAllows` ne lit que la **première** entrée qui a le même couple de fichiers (`check-boundaries.mjs:65-71` [LU]) : ORCH **étend** l'entrée de CAL-i (`:53`) au lieu d'en ajouter une seconde, et complète son commentaire (`:49-51`).

```js
// CAL-i (D-136 Q5 (a), D-177) : … la liste des relais lit l'état de la copie portée par le lecteur unique (`carriedStateOf`), sans date ni nom.
// CAL-j (D-136 Q1, Q4 (a), Q5 (a), D-181) : la liste des relais compte l'échéance d'un prêt en jours de travail avec le calendrier que le
// serveur résout lui-même par le lecteur unique (`readCalendarOf`, sans nom de personne) : jours de l'équipe chez celui qui prête, jours portés
// par le prêt chez celui qui le tient ; jamais un calendrier de l'écran. Passages accordés le 2026-11-08 par ORCH (D-177, D-181, P-6).
{ from: 'backend/modules/projectfile/relay.ts', to: 'backend/modules/workcal/read.ts', names: ['carriedStateOf', 'readCalendarOf'] },
```

Aucune autre exception : `toIsoDate`, `addDays`, `countWorkdays`, `isWorkday` et `calendarFor` sont du noyau ; l'entrée `projectfile/relay.ts → workcal/lent.ts` (`:52`) ne change pas.

**Annonces P-6, écrites par ORCH dans `docs/coordination/LIVRAISONS.md` (commit de lancement D-181).**
- **COORD** (F3, F3B et F3D clos ; `F3.relais-projet` repris par F3B, clos, registre `:679`) : passage sur `src/backend/modules/projectfile/relay.ts` (`todayOf`, `listRelays`), `src/core/domain/project-relay.ts` (`RelayDue`, `RelayDays`, `relayDue`), `src/core/domain/relay-text.ts` (`dueText`), `src/core/contracts/project-relay.ts` (commentaires de `soonDays` et `maxYears`), `src/core/contracts/api/projectfile.ts` (`due.counted`), `tests/integration/f3-relais-table.test.ts` (`:100`, `:102`), `tests/e2e/f3-relais-projet.spec.ts` (uniquement ce que le bloc écrit) ; effet de la Demande 5 sur `lent-guard.ts` (jour local du poste, fichier non modifié) ; fichier neuf `tests/e2e/helpers/cal-pret-calendrier.ts` ; exception de `check-boundaries.mjs` étendue par ORCH.
- **S** (`S-guide.md`) : `docs/guide/16-partage-de-projet.md`, les trois passages du bloc.
- Tout autre titulaire actif relevé à l'étape 0 sur ces fichiers (aucun à `20dcb3cc` [RELEVÉ]).

#### Première étape : la Demande 5, avant tout autre code

**Le défaut** [LU ; VÉRIFIÉ par la sonde de la fiche, constat 10, `:288`] : à Paris, à 00:30 le 2 juillet 2026, `todayOf` rend le 1er juillet. Conséquences, de minuit à 1 h (hiver) ou 2 h (été) :
- une date de fin d'**hier** est acceptée par le don et par « Prolonger » (`judgeUntil`, `project-relay.ts:161-167`) ;
- « À rendre aujourd’hui » est dit un jour trop tard, et « En retard » aussi ;
- la fenêtre de confirmation de celui qui a prêté dit « jusqu’au … » au lieu de « il devait être rendu le … » (`overdueDays` vaut 0).

**Le correctif** [P] : `todayOf(session)` rend `toIsoDate(new Date(session.clockNow()))`.
- `toIsoDate` (`src/core/domain/dates.ts:13-18` [LU]) lit l'heure locale ; précédent `ruleDayOf` (D-160).
- `clockNow()` (`src/backend/workspace/session.ts:181-188` [LU]) est « l'heure de l'horloge de ce processus … jamais l'heure d'origine d'un rejeu : pour une échéance comparée à l'heure locale » ; l'horloge est celle injectée dans les essais (`:143`). `now()` peut rendre l'instant d'un rejeu ou d'un `atInstant` (`:158-160`).
- `lent-guard.ts` n'est pas modifié : il importe `todayOf` et reçoit le jour local avec lui.
- Aucun autre fichier. Les autres jours UTC relevés (`asOf` de `finance/service.ts:68`, `access/service.ts:1878`, `portfolio/service.ts:717` ; tolérance d'horloge d'`automations/service.ts:401`) ne sont pas un « aujourd'hui » du prêt : hors du lot (Demande J3, information).

Essais et ordre : lot CAL-j, étape 1a.

#### Quel calendrier compte l'échéance et le retard d'un prêt

Une seule règle, appliquée par le serveur à chaque ligne **ouverte** d'un **prêt** daté (`kind = 'lend'`, `until_date` rempli), rôle « a prêté » comme rôle « tient » : `readCalendarOf(db, null, { asOf: aujourd'hui, projectId })` (`workcal/read.ts:261-264`), c'est-à-dire `calendarFor(null, …)` sur les calendriers que le serveur lit lui-même. **Le nom passé est toujours `null`** : jamais le nom de la personne qui reçoit (`counterpart_name`), jamais celui du compte du poste ; avec `null`, aucune personne locale ni portée n'est jamais choisie (`sameName`, `workcal-resolve.ts:49-52`).

| Poste, cas | Calendrier | Origine dite | Base |
|---|---|---|---|
| **Chez le prêteur** (ligne `gave`) | Jours de l'**équipe** de ce poste (rythme daté, fermetures, jours travaillés quand même, fériés retenus) ; rien n'est réglé : lundi à vendredi, fériés de métropole | « jours de l’équipe » ou « lundi à vendredi, jours de départ » | [LU] Q1 (1) `:85` ; jamais les jours notés pour la personne qui reçoit, ni pour le prêteur |
| **Chez l'emprunteur**, prêt adressé et repris (ligne `holds` + `lend`), copie lisible | Jours **portés par le prêt** : l'équipe du prêteur au jour du prêt ; ni les jours notés sur le poste de l'emprunteur (les siens compris), ni ceux des personnes portées par la copie | « jours du projet » | [LU] Q5 (a) `:180` (« y compris pour l'échéance du prêt ») ; règle de lecture de CAL-i (`read.ts:254`, `people: []`) |
| Emprunteur, **copie illisible** | Aucun jour de travail : le compte reste en **jours du calendrier**, et la ligne le dit | « jours du calendrier » | [P] précédent CAL-e et références de CAL-h ; jamais les jours de l'emprunteur (CAL-i) |
| Emprunteur, **prêt fait avant la mise à jour** (aucune copie) | Jours de l'**équipe du poste de l'emprunteur** (jamais ceux d'une personne) | « jours de l’équipe » ou « lundi à vendredi, jours de départ » | [LU] limite écrite par CAL-i (`read.ts:209`, guide 16 `:167`) ; essai qui la fige |
| **Reprise sans accord** (`takeover`), y compris d'un prêt | Aucune échéance : la ligne n'a pas de date de fin | — | [LU] `take.ts:65-66`, `:107` ; le point (k) de CAL-i ne joue donc pas ici |
| **Don définitif**, ligne fermée (rendu, repris, remplacé, donné à son tour) | Aucune échéance | — | [LU] `relay.ts:76` (`r.state === 'open'`) |

- **Une personne n'est jamais nommée** pour un prêt : ni la règle des noms (PD-5), ni les jours d'une personne, ni D-60 (14) et D-114 n'entrent en jeu. Un essai le prouve sur les deux postes (cas « noms », étape 1b) : des jours notés pour Paul et pour Marie, chez Paul et dans la copie, ne changent aucun nombre. En espace d'équipe, `projectfile.relays` est refusé (`projectfile/index.ts:50-53` [LU]) : aucun lecteur partiel.
- **Chaque poste garde sa date de fin** (« Prolonger » est propre au poste, guide 16 `:141-142`) et compte avec ses calendriers.
- **La copie est un instantané du jour du prêt** (CAL-i, point (i)) : si le prêteur change les jours de son équipe après le prêt, les deux postes peuvent dire deux nombres différents jusqu'au prochain prêt. [À DIRE]

#### Ce qui se compte : états, nombres et mots

**États** (Q4 (a) : inchangés, comparaisons de dates).
- `overdue` dès le lendemain de la date de fin ; `today` le jour même ; sinon `upcoming` ou `later`. « En retard » ne change pas de jour.

**Nombres** (`days`), quand un calendrier est lu [LU Q4 (a) pour le retard ; P pour le reste] :
- **retard** : jours de travail de l'intervalle ]date de fin, aujourd'hui], aujourd'hui compris (`countWorkdays(cal, lendemain de la date de fin, aujourd'hui)`, même compte que `reminderWork`, `compute.ts:59-60`) ; 0 tant qu'aucun jour de travail n'est passé. **Aucune borne de durée** : le retard se compte en jours de travail dès que la date de fin et aujourd'hui sont dans 2000 à 2999, comme `reminderWork` (au plus une dizaine de milliers de jours par ligne, puisque la date de fin est en 2000 ou après) ;
- **jours restants** [P] : jours de travail de ]aujourd'hui, date de fin] (le `after` de CAL-e) ; `upcoming` si 3 au plus (`RELAY_LIMITS.soonDays`, constante propre au relais, inchangée), sinon `later`. Ce nombre n'est affiché nulle part (aucun lecteur de `days` hors du retard, [RELEVÉ] `grep`) ; il passe en jours de travail pour que `days` n'ait qu'une unité par ligne ;
- **demi-journée** : compte 1 ([LU] Q6 (a) : 1 pour une alerte ; `countWorkdays` compte 1 dès une demi-journée, `workdays.ts:231-233`, `:265-271`).
- Le contrat dit l'unité : `ProjectRelayView.due.counted?: 'workdays' | 'calendar'` (facultatif ; absent : jours du calendrier, ancien serveur).

**Mots** [P, à ratifier ; les essais les comparent mot pour mot] : le serveur écrit toute la phrase dans `due.text` ; l'écran ne la recompose pas.
- « En retard de 1 jour de travail (jours de l’équipe) », « En retard de 3 jours de travail (jours du projet) », « En retard de 2 jours de travail (lundi à vendredi, jours de départ) ».
- « En retard » seul tant qu'aucun jour de travail n'est passé ([LU] Q4 (a), `:169`).
- « À rendre aujourd’hui », « À rendre le 14/11/2026 » : inchangés quand le jour est travaillé.
- Jours du calendrier (copie illisible, lecture en échec, date hors de 2000 à 2999) : « En retard de 4 jours (jours du calendrier) ».
- Sans calendrier passé (ancien appelant, garde de F3B) : « En retard de 4 jours », inchangé.
- Origines : les mots déjà employés pour les boutons, la charge et le planning (`automation-run.ts:124`, `finance/workload.ts:244-248`, `timeline-messages.ts:64-66` [LU]) ; « lundi à vendredi, jours de départ » sans parenthèse imbriquée.
- **Apostrophe typographique ’ (U+2019) dans toutes les phrases** : « jours de l’équipe », « aujourd’hui », « jusqu’au », comme `relay-text.ts` et les mots repris ; aucune apostrophe droite (U+0027) dans une phrase rendue (essai).
- Jamais « (s) », jamais « absence », jamais « relais », « paquet », « empreinte » (glossaire de `relay-text.ts:3-4`).

**Exemples** (dates écrites en dur ; à recompter par la session et à écrire au journal) :
- Q4 : prêt à rendre le vendredi 2026-08-07, lundi à vendredi : samedi 08 et dimanche 09 → « En retard » ; lundi 10 → 1 ; mardi 11 → 2. Code d'avant : 1, 2, 3, 4 jours.
- Q1 : équipe fermée du jeudi 2026-08-06 au dimanche 09, fin le mercredi 05, vu le lundi 10 → 1.
- Q7 : fin le mercredi 2027-05-05, vu le vendredi 07 → 1 avec l'Ascension du jeudi 06, 2 avec l'Ascension retirée pour 2027.
- CAL-k : équipe en lundi à jeudi à partir du lundi 2031-09-08, fin le jeudi 11, vu le lundi 15 → 1 (2 sans le rythme daté).
- Q6 : après-midi du lundi 2026-08-10 fermé, fin le vendredi 07, vu le mardi 11 → 2 (et non 1,5).
- CAL-i (Q5) : Paul a coché Alsace-Moselle, Marie non ; fin le mardi 2030-12-24, vu le vendredi 27 → 1 chez Paul et chez Marie avec la copie ; 2 avec les seuls jours de Marie.

#### Échéance posée un jour non travaillé

- **La date n'est jamais déplacée** ([LU] Q4 (a)) : `judgeUntil` n'est pas touché ; le don et « Prolonger » gardent la date saisie, et l'offre du fichier aussi.
- **L'écran le dit** [P sur la forme] : pour `upcoming`, `later` et `today`, quand la date de fin n'est pas travaillée pour le calendrier de la ligne, `due.text` ajoute « : tombe un jour non travaillé (‹origine›) ». Exemples : « À rendre le 08/08/2026 : tombe un jour non travaillé (jours de l’équipe) », « À rendre aujourd’hui : tombe un jour non travaillé (jours du projet) ». Rien n'est ajouté à un retard.
- **Où** [P, À DIRE] : dans la liste « Prêts en cours » pour toute ligne ouverte ; dans le bandeau de la fiche à partir du jour de l'échéance seulement, comme aujourd'hui (`relay-messages.ts:99-100`). Rien dans le formulaire du don ni dans le message de résultat (Q4 (d) non retenue), rien dans la fenêtre de confirmation de F3B.

#### Jours non lus et bornes

- **Copie illisible** (`readCalendarOf` lève `carried_unreadable`, `read.ts:253`) ou **lecture en échec** : la ligne compte en jours du calendrier, `counted: 'calendar'`, et sa phrase le dit. Jamais une exception qui vide la liste ; jamais les jours de l'emprunteur. Le bandeau dit déjà la copie illisible (CAL-i, `relay-messages.ts:133`). [P]
- **Date hors de 2000 à 2999** (`MIN_DATE`, `MAX_DATE`, `workdays.ts:19-20`), de la date de fin ou d'aujourd'hui : même repli, ligne par ligne, sans exception (la `RangeError` est attrapée, comme `reminderWork`, `compute.ts:56-66`). Une date de fin reçue d'un fichier n'est jugée que par `isRealDate` (`project-relay.ts:45`) : elle peut aller de l'an 0100 à l'an 9999. Une date des années 0001 à 0099 n'est pas une date réelle pour `isRealDate` : l'offre est lue comme un fichier ordinaire, et `relayDue` rend `{ state: 'none', days: 0 }` (inchangé).
- **Bornes de calcul** [P] : une lecture des calendriers par projet distinct au plus par appel de `projectfile.relays` (cache local à l'appel). `countWorkdays` compte **jour par jour** (`workdays.ts:265-271` [LU]). Seul le compte des **jours restants**, jamais affiché, est borné : il n'est fait en jours de travail que jusqu'à 3 ans après aujourd'hui (`RELAY_LIMITS.maxYears`, la borne que `judgeUntil` pose déjà à la date de fin saisie sur le poste) ; au-delà (date reçue d'un fichier), `days` reste en jours du calendrier pour cette ligne (`counted: 'calendar'`), l'état est `later` et la phrase reste « À rendre le … » (« tombe un jour non travaillé » y est encore dit si la date est dans 2000 à 2999). **Le retard n'a aucune borne de durée** (ci-dessus). Essai borné, sans mesure de temps.
- La garde « 3 ans au plus » de la date de fin reste en jours du calendrier ([LU] Q3 : « les durées de sécurité » ; `RELAY_LIMITS.maxYears`).

#### Le serveur décide ; l'écran affiche

- [P, appuyé sur LU] Le calcul reste où il est : dans `listRelays`, côté serveur (`relay.ts:76`, `:93`), avec le calendrier que le serveur résout lui-même (D-142, D-158). L'écran affiche `due.text` sans rien calculer et sans lire les jours de travail pour le prêt.
- **`due` est construit champ par champ** dans `listRelays` : `{ state, days, ...(counted ? { counted } : {}), text }`, jamais par un spread de `RelayDue`. Les champs internes `off` et `origin` de `RelayDue` (qui servent à `dueText`) ne passent donc jamais dans la réponse : le contrat et `docs/CONTRACTS.md` restent vrais, et `ProjectRelayView` ne porte toujours aucune date neuve (`cal-pret-fuites.test.ts:385`, essai 7 de CAL-i). Un essai vérifie que les clés de `due` sont incluses dans `{ state, days, text, counted }`.
- `projectfile.relays` garde son contrat strict `z.strictObject({})` (`contracts/api/projectfile.ts:358` [LU]) : un calendrier envoyé par l'écran est refusé, ce que `f3-relais-table.test.ts:107-109` prouve déjà (rejoué, aucun essai neuf en double).
- Relecture : `useRelays` relit à chaque avis de changement (`use-relays.ts:9-19`, `hooks.ts:17-21` [LU], `refreshOn` par défaut vrai) ; un changement des jours de l'équipe est donc relu.
- Lire n'écrit rien : aucun événement, empreinte de la base identique (essai témoin). Aucune lecture n'est ajoutée au tableau de bord ni à l'écran.
- **Aucun « aujourd'hui » en UTC** : le serveur prend le jour local de son horloge (Demande 5) pour le don, « Prolonger », la liste et le garde ; les essais unitaires et d'intégration fixent `TZ=Europe/Paris` (précédents `tests/integration/cal-d-integration.test.ts:19-27` et `backup-schedule-echeances.test.ts:19-27`, processus par fichier, `pool: 'forks'`, `tests/helpers/config-essais.mts:55`) ; les e2e prennent le jour local (`isoToday`, `tests/e2e/app.ts:143-146`), jamais `toISOString().slice(0, 10)`.

#### Ce qui ne change pas

- `relay-guard.ts` [P] : le garde de F3B garde le compte du calendrier ; sa phrase ne dit aucun nombre et « il devait être rendu le … » commence le lendemain de l'échéance ([LU] Q4 (a)). `overdueDays` du refus reste en jours du calendrier (jamais affiché ; limite écrite).
- `relayDue` sans calendrier rend exactement ce qu'il rend aujourd'hui : `tests/unit/f3-noyau-etats.test.ts:49-64` reste vrai sans retouche (l'ancienne fiche prévoyait de l'adapter : le calendrier facultatif l'évite).
- `judgeUntil`, `isRealDate`, `canonicalRows`, les noms de fichier, l'offre, `bannerText`, `lentWindowText`, `endNoticeText`, les phrases de F3D, le champ `workdays` de CAL-i, le format du fichier : inchangés. Aucune table, aucune migration, aucun événement, aucune méthode neuve, aucune entrée de catalogue.
- La date montrée d'un instant (« Donné à Marie le … », « Vous l’avez prêté le … », « Rendu à Paul le … ») est le jour UTC de `openedAt` ou de `closedAt` (`relay-text.ts:48`, `:63`, `relay-guard.ts:38`, `relay-messages.ts:67` [LU]) : constat voisin, **hors du lot** (Demande J1).

#### Hors du lot : ORCH à l'intégration

- **Phrases de transition (Q3, `:145`)** : avec CAL-j, **l'échéance du prêt passe en jours de travail ; seule la cadence des répétitions (« tous les N jours, semaines ou mois ») reste en jours du calendrier**, en attendant la question F2 au propriétaire (D-164). La transition **n'est pas close**. ORCH (Demande J2) :
  - ajoute l'échéance des prêts à `TEAM_PHRASE` (`workdays-messages.ts:17`) et à la phrase de l'équipe du guide 13 (`:294`), en gardant une mention de ce qui reste en jours du calendrier (la cadence des répétitions) ;
  - retire le prêt de ce qui reste en jours du calendrier dans le guide 04 (`:845` : « l'échéance d'un prêt et la cadence des cartes qui se répètent restent en jours du calendrier ») et l'ajoute au guide 13 « Limite actuelle » (`:263-266`), en gardant la cadence ;
  - relit `ONLY_RECORDED_NOTE` (`people-workdays-messages.ts:12-13`) : un prêt ne compte jamais avec les jours d'une personne (Q1 (1)) ; aucun changement n'est attendu pour le prêt ;
  - adapte les essais qui figent ces phrases : `tests/unit-web/cal-gestes-ecrans.test.ts:121-125`, `tests/unit-web/cal-jours-equipe-ecran.test.ts:40`, `tests/e2e/cal-jours-equipe.spec.ts`, `tests/unit/guide-cal-pret-jours.test.ts:34-36` [RELEVÉ].
- `docs/CONTRACTS.md` : `relayDue` avec calendrier, `due.counted`, `todayOf` au jour local, extension de l'exception.
- Inventaire de la fiche (ligne CAL-j, `:338`), `docs/STATUS.md`, registre.

#### Points à dire au propriétaire avec la livraison (non bloquants ; propositions réversibles)

- (a) Chez celui qui prête, l'échéance d'un prêt et son retard se comptent avec les **jours de l'équipe de son poste** (lecture de Q1 (1) : « un prêt … compte avec les jours de l'équipe ») ; chez celui qui tient le projet, avec les **jours portés par le prêt** (Q5 (a) : « y compris pour l'échéance du prêt ») ; jamais avec les jours d'une personne.
- (b) La copie étant un instantané du jour du prêt, un changement des jours de l'équipe chez celui qui prête après le prêt peut faire dire **deux nombres différents** aux deux postes, jusqu'au prochain prêt. Chaque poste garde aussi sa propre date de fin (« Prolonger »).
- (c) « En retard » sans nombre tant qu'aucun jour de travail n'est passé depuis la date de fin (prêt à rendre un vendredi, vu le samedi ou le dimanche) ; « En retard de 1 jour de travail » le lundi (exemple de Q4).
- (d) « Tombe un jour non travaillé » est dit dans la liste « Prêts en cours », et dans le bandeau de la fiche à partir du jour de l'échéance seulement ; rien dans le formulaire du prêt (Q4 (d) non retenue) ni dans la fenêtre de confirmation ; la date n'est jamais déplacée.
- (e) Quand les jours portés ne se lisent pas (copie illisible) ou pour une date hors de 2000 à 2999, le retard reste compté en **jours du calendrier**, et la ligne le dit ; jamais avec les jours de la personne qui tient le projet. Un prêt fait avant la mise à jour de CAL-i se compte avec les **jours de l'équipe du poste de l'emprunteur** (limite de CAL-i).
- (f) La fenêtre de confirmation de celui qui a prêté ne dit aucun nombre : « il devait être rendu le … » dès le lendemain de l'échéance, comme avant.
- (g) Demande 5 : « aujourd'hui » est désormais le jour de l'heure locale de l'ordinateur ; avant, entre minuit et 1 h (hiver) ou 2 h (été), une date de fin d'hier était acceptée et le retard était dit un jour trop tard.
- (h) Avec CAL-j, l'échéance du prêt passe en jours de travail ; **seule la cadence des répétitions reste en jours du calendrier**, en attendant la question F2 ; restent aussi en jours du calendrier ceux que Q3 garde (dates, filtres de période, préparation de réunion, durées de phase et formules publiées, durées de sécurité). La phrase de transition reste donc à l'écran. Restent ouvertes hors de ce lot : la charge partagée d'un projet emprunté (I5), F2 de CAL-f (échéance calculée par le serveur pour un compte limité, cadence « tous les N jours de travail ») et la limite (h) de CAL-h.

#### Relecture du lancement (D-181)

Deux relecteurs, quatorze défauts (cinq du premier, R1-1 à R1-5 ; neuf du second, R2-1 à R2-9, dont trois doublons du premier), chacun revérifié dans le code de `/home/user/wt-g26` à `20dcb3cc` avant correction. Douze retenus, R2-1 retenu en partie, R2-4 retenu avec une correction plus étroite.

- **R1-1 (moyenne) « Fin de la transition » fausse : la cadence des répétitions reste en jours du calendrier** — **retenu.** Vérifié : D-164 garde la cadence en jours du calendrier pour toutes les répétitions ; F2 ouverte (`:2807`) ; guide 04 `:845` (et non `:844`) : « l'échéance d'un prêt et la cadence des cartes qui se répètent restent en jours du calendrier » ; Q3 `:145`. Correction : « Hors du lot », point (h) et Demande J2 disent que seule la cadence reste en jours du calendrier et que la transition n'est pas close ; J2 ajoute le prêt aux phrases sans les clore et cite les quatre essais qui les figent ; référence `:845`.
- **R1-2 (basse) Plafond de 3 ans qui fait passer un retard en jours du calendrier** — **retenu.** Vérifié : `reminderWork` ne borne qu'à 2000-2999 (`compute.ts:56`) ; la date de fin est en 2000 ou après, donc au plus une dizaine de milliers de jours comptés par ligne ; `countWorkdays` jour par jour (`workdays.ts:265-271`). Correction : le retard n'a aucune borne de durée ; seul le compte des jours restants, jamais affiché, est borné à 3 ans (`addYears(today, maxYears)`) ; essai inverse « retard long, toujours en jours de travail » (1099 jours de travail, calendrier sept jours sur sept) et essais des jours restants à 3 ans et 3 ans plus un jour.
- **R1-3 (basse) Apostrophe droite dans « jours de l'équipe »** — **retenu.** Vérifié : U+2019 dans `finance/workload.ts:246`, `timeline-messages.ts:66`, `automation-run.ts:124`, `relay-text.ts:26`, `:50-51`, `cal-echeance-repetee-jours.spec.ts:39`. Correction : « jours de l’équipe » (U+2019) dans toutes les phrases et tous les attendus ; assertion « aucune U+0027 dans une phrase rendue » dans l'essai unitaire de `dueText` et dans l'essai du guide.
- **R1-4 (basse) Champs `off` et `origin` passés dans la réponse sans être au contrat** — **retenu.** Vérifié : `relay.ts:93` (`{ ...due, text }`), contrat `projectfile.ts:236` sans ces champs, assertions en `toMatchObject` (`f3-relais-table.test.ts:100-102`, `f3-rendre.test.ts:174-176`). Correction : `due` construit champ par champ dans `listRelays` ; essai « clés de `due` incluses dans `{ state, days, text, counted }` » ; constat lié : `cal-pret-fuites.test.ts:385` (aucune date dans la réponse) reste vrai.
- **R1-5 (basse) Essai du calendrier de l'e2e : parenthèse fausse, aucun férié à J+1 ou J+3** — **retenu.** Vérifié : J = 25 décembre donne J+2 = 27 décembre, même année ; lundi de Pâques 2031 = 14 avril (calcul de Pâques : 13 avril 2031) ; 8 mai 2031 = jeudi. Correction : J = 2031-12-29, 2031-12-31, vendredi 2031-04-11 et lundi 2031-05-05 ajoutés aux sept jours, J+1 et J+3 attendus travaillés ; le 25 décembre et sa parenthèse retirés ; la fonction est nommée et placée (`tests/e2e/helpers/cal-pret-calendrier.ts`, importable par vitest).
- **R2-1 (moyenne) L'e2e neuf dépend du jour réel à minuit (« Bureau » prêté jusqu'à J)** — **retenu en partie.** Vérifié : `judgeUntil` refuse une date de fin passée (`project-relay.ts:165`) et, après la Demande 5, juge au jour local ; aucun e2e existant ne prend J comme date de fin (`cal-pret-jours` de J+1 à J+20, `f3-*` à J+5 et plus). Correction : garde de minuit (attente bornée avant de calculer J, contrôle de `isoToday()` avant chaque assertion qui dépend d'« aujourd'hui », message explicite, limite écrite, borne revue d'après la durée relevée à l'étape 0). **Écarté** : la remarque sur la Demande 13 ; D-142 l'écrit « horloge e2e non retenue » (`:384`), et la fiche cite maintenant D-142.
- **R2-2 (moyenne) Aucun essai ne prouve qu'un prêt ne compte jamais avec les jours d'une personne** — **retenu.** Vérifié : `sameName` ne rapproche jamais un nom `null` (`workcal-resolve.ts:49-52`) ; chez Marie, `people: []` (`read.ts:254`) masque un nom local mais pas une personne portée par la copie (`workcal-resolve.ts:147`) ; aucun cas de la v1 n'avait de jours notés pour une personne. Correction : cas « noms » (Paul et Marie nommés dans le projet, absents le mardi 11 chez Paul et donc dans la copie : 1 sur les deux postes) et cas « prêt d'avant la mise à jour » avec Marie et « Paul » notés absents chez Marie (équipe de Marie : 1 puis 2) ; tableau et point (e) : « jours de l'équipe du poste de l'emprunteur ».
- **R2-3 (basse) Borne « fin 0001-01-01 » attendue en `counted: 'calendar'` ; affirmation fausse sur `isRealDate`** — **retenu.** Vérifié : `isRealDate` (`project-relay.ts:26-32`) rend faux pour 0001 à 0099 (`Date.UTC` les lit comme 1900 à 1999) ; `relayDue` rend alors `{ state: 'none', days: 0 }` (`:178`). Correction : repli essayé sur `0999-12-31` et `1999-12-30` ; `0001-01-01` attendu `{ state: 'none', days: 0 }` (témoin) ; « de l'an 0100 à l'an 9999 ».
- **R2-4 (basse) Calendrier « sur les deux postes avant le don » impossible dans la liste fermée** — **retenu, correction plus étroite.** Vérifié : `f3-relais-projet.spec.ts` crée l'espace de Marie après le don (`:122-160`), `f3b-fin-de-pret.spec.ts` aussi (`:102-112`) ; chez Marie la ligne compte avec la copie. Correction : calendrier posé sur le seul poste de Paul, après `ensureTestVault` (`:123`), sans déplacer d'étape ; `f3b-fin-de-pret.spec.ts` n'a aucune assertion d'échéance (seulement `until` au don, `:97-108`) : il n'est plus réécrit, il est rejoué.
- **R2-5 (basse) Essais verts avant le code non marqués témoins** — **retenu.** Vérifié : `take.ts:65-66`, `:107` (aucune date de fin pour `takeover` et `transfer`) ; `f3-relais-table.test.ts:107-109` (et non `:104-106`) refuse déjà un paramètre en trop ; `overdueDays` reste en jours du calendrier (`relay-guard.ts:40`). Correction : chaque cas marqué « rouge attendu » ou « [témoin : vert avant et après] », « Prolonger » rendu rouge par `counted`, journal « N rouges sur M, témoins nommés » (précédent CAL-f) ; le cas du contrat, doublon de `f3-relais-table`, est retiré.
- **R2-6 (basse) Champs `off` et `origin` dans la réponse** — **retenu**, doublon de R1-4, même correction.
- **R2-7 (basse) Borne de 3 ans sur le retard** — **retenu**, doublon de R1-2, même correction ; le repli restant (jours restants à plus de 3 ans) n'est jamais affiché et n'est pas un point à dire.
- **R2-8 (basse) Apostrophe droite dans les phrases comparées mot pour mot** — **retenu**, doublon de R1-3, même correction.
- **R2-9 (basse) Condition « Demande 5 intégrée avant CAL-j » restée écrite** — **retenu.** Vérifié : `:338`, `:384`, `:784`, `:1851`, `:2133`, `:2145`, `:2760`. Correction : D-181 lève la condition (la Demande 5 est l'étape 1a) ; le commit de lancement marque `:784`, `:1851`, `:2145` et `:2760` ; `:338` et `:2133` sont réécrits par les reports ; l'étape 0 (point 3) cite la levée au journal au lieu de s'arrêter.

**Constats de cette relecture, pour ORCH** (hors des quatorze défauts) : les essais qui figent les phrases de transition (`cal-gestes-ecrans.test.ts:121-125`, `cal-jours-equipe-ecran.test.ts:40`, `cal-jours-equipe.spec.ts`, `guide-cal-pret-jours.test.ts:34-36`) entrent dans la Demande J2 ; `ONLY_RECORDED_NOTE` ne parle que des jours d'une personne, qu'un prêt n'utilise jamais : J2 la relit sans la changer pour le prêt ; la phrase de l'équipe du guide 13 est à `:294`.

## Décisions d'ORCH avant CAL-l (2026-11-09, D-185 ; réversibles)

Lot lancé après le bilan du chantier (D-182) pour mettre en œuvre les réponses du propriétaire D-183 et D-184 (elles priment). Fiche préparée par deux workflows d'ORCH (rédaction sur le code, deux relectures adverses à chaque version : quinze défauts sur la v1, dix-neuf sur la v3 révisée pour QL-3, tous vérifiés dans le code et corrigés ; « Relecture du lancement » ci-dessous). Le lot n'écrit dans cette fiche que « Journal du lot CAL-l », « Demandes du lot CAL-l » (L1, L2…) et « Limites du lot CAL-l ».

### CAL-l (cadence « tous les N jours de travail » et changement de la façon de compter d'une répétition, charge partagée d'un projet emprunté, mots du calendrier de départ), d'après D-183 (1), (3) et (4), D-184 (QL-1 à QL-6), et D-136 Q1, Q3, Q4 (a), Q5 (a) et Q6 (a)

Lot lancé sous **D-185**, après l'inscription de D-183 (commit `577ac28d`) et de D-184 (commit `ad65bfc5`, réponses du propriétaire aux questions QL-1 à QL-6 du lot). Seul lot CAL actif : CAL-a à CAL-k et CAL-r sont intégrés (D-182). Fiche préparée par un workflow d'ORCH, en lecture seule, sur `claude/scr-integration` à `577ac28d`, puis relue par deux relecteurs adverses. Ils ont relevé quinze défauts : huit pour le premier (R1-1 à R1-8), sept pour le second (R2-1 à R2-7, dont trois recoupent le premier). Chaque défaut a été revérifié dans le code de `577ac28d`. Treize sont retenus tels quels et deux en partie : pour R1-2, l'option 1 est retenue et complétée, mais sa mention de `f1a-sans-migration` est écartée ; pour R2-6, le (3) est devenu sans objet après R1-1. Aucun n'est écarté en entier. La fiche a ensuite été **révisée (v3) à `ad65bfc5` pour D-184** : QL-1, QL-2, QL-4, QL-5 et QL-6 suivent la recommandation de la v2 et sont marquées « confirmé par le propriétaire, D-184 » ; **QL-3 change la v2** : le « mode figé à la création » est remplacé par un geste explicite, « Changer la façon de compter… », à partir d'aujourd'hui (voir « Relecture du lancement (D-185) », en fin de texte). La révision a ensuite reçu la **relecture adverse ciblée** demandée par D-184 (« Suite ») : deux relecteurs, dix-neuf défauts (RC1-1 à RC1-9, RC2-1 à RC2-10 ; cinq du second doublent ou recoupent ceux du premier), chacun revérifié dans le code de `ad65bfc5`. Tous sont retenus ; pour six d'entre eux, une partie est écartée ou le correctif est autre que celui proposé (même section). C'est la version finale de la fiche. Entre `577ac28d` et `ad65bfc5`, seuls `docs/DECISIONS.md` et la fiche changent (`git diff --stat 577ac28d ad65bfc5` : 2 fichiers, 11 lignes ajoutées [RELEVÉ]) : les lectures du code faites à `577ac28d` valent à `ad65bfc5`, et les numéros de ligne de la fiche situés après `:46` sont décalés de 10 (D-184 y est inséré, `:49-56`) ; la v3 cite les numéros de `ad65bfc5`. Aucun essai, aucun build, aucun e2e n'a tourné pour la rédaction : rien n'y est [VÉRIFIÉ]. Marques : [LU] relu dans le code ou la fiche à `577ac28d` (code identique à `ad65bfc5`), ou à `ad65bfc5` pour la relecture ciblée ; [RELEVÉ] lu par `git log`, `git grep` ou `grep` ; [D-184] confirmé par le propriétaire, D-184 ; [P] proposition réversible d'ORCH ; [H] hypothèse non calibrée ; [À DIRE] point à dire au propriétaire avec la livraison ; [À VÉRIFIER] point de l'étape 0 ou d'un essai. Aucune règle métier neuve : ce que D-136, D-183 et D-184 ne tranchent pas est marqué [P] et dit au propriétaire avec la livraison. Aucune question ne reste ouverte au propriétaire pour ce lot. Le lot n'écrit dans la fiche que « Journal du lot CAL-l », « Demandes du lot CAL-l » (L1, L2…) et « Limites du lot CAL-l ».

#### Sources et précédents suivis

**Réponses du propriétaire, qui priment** (fiche `:25-56`, `docs/DECISIONS.md:191-192` [LU à `ad65bfc5`]).
- D-183 (1), « Ajouter « jours de travail » » : « à la création d'une répétition, on choisit « tous les N jours » ou « tous les N jours de travail » ; les répétitions existantes gardent leur façon de compter (rien ne bouge dans le passé) ». Précisé par D-184 QL-3 (ci-dessous) : une répétition existante garde sa façon de compter tant qu'on ne la change pas par le geste.
- D-183 (3), « Jours portés aussi » : « le portefeuille compte le projet emprunté comme son onglet Charge, avec les jours portés par le prêt ».
- D-183 (4), « « hors fériés » partout » : « partout : « lundi à vendredi hors fériés, jours de départ » ; aucun calcul ne change ».
- D-183 (2), « Garder tel quel » : « il faut déjà le droit de modifier le projet pour nommer un responsable ; la limite reste écrite dans le guide ». Aucune action dans ce lot ; la limite (h) sert de repère au point (e) et à L5.
- **D-184** (fiche `:49-56`, mot pour mot ; elles priment aussi) :
  - QL-1, « Responsable, sinon l'équipe » : « les jours de la personne responsable de la carte créée, sinon ceux de l'équipe ; pour un projet emprunté, les jours portés par le prêt ».
  - QL-2, correction après coup des jours (exemple posé : carte « tous les 5 jours de travail » depuis le lundi 3 août, cartes du 3 et du 10 faites, fermeture du mercredi 5 ajoutée le 12) ; réponse mot pour mot : « Si c'est une fermeture ponctuel on change rien si c'est une fermeture récurrente on continue depuis le 10 août on suite la recommandation » — rien du passé ne change ; la série continue depuis la dernière carte faite (le 17 août dans l'exemple).
  - QL-3, « Oui, à partir d'aujourd'hui » : « on peut basculer une répétition existante ; les prochaines dates comptent avec la nouvelle façon, à partir de la dernière carte faite. (Précise D-183 (1) : une répétition existante garde sa façon de compter tant qu'on ne la change pas par ce geste.) »
  - QL-4, « Il ne la crée pas, il le dit » : « l'écran ne calcule ni ne crée la carte, et dit qu'un compte qui lit ces jours la créera ».
  - QL-5, « Jours de mon espace » : « la capacité d'une personne reste celle de l'espace ; seule la charge du projet emprunté prend les jours portés ; l'écran le dit ».
  - QL-6, « Non, elles sont déjà claires » : « seules les étiquettes courtes « lundi à vendredi, jours de départ » deviennent « lundi à vendredi hors fériés, jours de départ » ; les anciennes lignes du Journal restent telles qu'écrites ».
  - Suite (ORCH, `docs/DECISIONS.md:192`) : « la fiche de CAL-l est révisée pour QL-3 (relecture adverse ciblée) avant son lancement (D-185) ».
- D-136 Q1 : « les jours de la personne écrite comme responsable ; sinon (personne non nommée ou jours non renseignés) ceux de l'équipe » ; « l'écran dit quels jours ont servi ». Q3 : « le passé et le Journal ne sont jamais recalculés » ; une phrase à l'écran pendant la transition. Q4 (a) : « une date n'est jamais déplacée, l'écran dit « tombe un jour non travaillé » ». Q5 (a) : les jours voyagent avec le prêt, en lecture seule (« Marie compte alors comme Paul »). Q6 (a) : « une demi-journée compte 1 pour une alerte et 0,5 pour la charge ».
- D-112 P7 (réponse sur T11c, guide 04 `:810` [LU]) : « Une seule carte au rattrapage, la liste des dates manquées et un bouton pour créer les manquées (10 au plus) ».

**Précédents d'ORCH.**
- D-142, D-158 : un seul lecteur serveur (`workcal/read.ts`) ; le serveur résout lui-même le calendrier, et il ne croit jamais un calendrier venu de l'écran. Règles d'échéance d'un compte limité : « son écran propose avec ceux de l'équipe et le serveur décide » (guide 04 `:845` [LU]). Le refus apprend alors à ce compte qu'un jour diffère.
- D-164 (fiche `:432-450`) : les cadences sont gardées en jours du calendrier, parce que « l'identifiant d'exécution est tiré de la date de la cadence ». Point ouvert : « mode de compte figé à la création, contrôle du serveur ». La Demande F2 (`:3209`) y ajoute le calcul par le serveur pour un compte limité. D-184 tranche les deux : QL-3 remplace le « mode figé » par un changement explicite, contrôlé par le serveur ; QL-4 écarte le calcul par le serveur pour un compte limité (« Il ne la crée pas, il le dit »).
- D-164 et D-166 (CAL-f) : l'écran ne devine jamais une date écrite. Si les jours ne sont pas lus, rien n'est écrit et la phrase le dit. Relance 2 : la personne est lue sur la carte créée, valeur par défaut du champ comprise (`templateAssignee`, `automation-run.ts:220-229` [LU]).
- D-170 et D-174 (CAL-g) : la charge est calculée par le serveur ; le filtre d'accès recalcule avec les mêmes calendriers que le module ; une réponse de la charge ne porte jamais de date.
- D-174, Demande K1 : un poste d'une version qui ne connaît pas une migration ne rejoint pas l'équipe. Un poste déjà membre resté ancien saute les opérations qu'il ne sait pas appliquer (« non appliquées ici ») et ne les rattrape pas ; le guide 13 dit la règle (« Mettez tous les postes à jour avant… », `:267-270` [LU]).
- Barrière de version : la migration `connectors.0006_barriere_familles` est un « index sans effet sur les données ; une version sans la règle d'usage refuse l'espace » (`src/backend/modules/connectors/migrations.ts:166-176` [LU]). Règle générale : un espace qui contient une migration inconnue est refusé (WORKSPACE_TOO_NEW, `src/backend/db/migrations.ts:1-5` [LU]).
- Règle « le point décide, le rejeu reçu applique » : `decides = !(replayed && replaySource === 'received')` (`labels/service.ts:214`, `boards/templates.ts:59`, `boards/archive.ts:85` [LU]) ; `replaySource` (`workspace/session.ts:79-84` [LU]).
- D-177 et D-180 (CAL-i) : pour un projet tenu par un prêt, seuls les jours portés comptent. Copie illisible : jamais de repli silencieux sur les jours de l'emprunteur. Prêt d'avant la mise à jour : aucun jour porté. Reprise sans accord : jours propres (point (k)). Jamais en équipe. `portfolio.workload` gardé (point (h), Demande I5). Poste ancien simulé dans un essai par le module sans sa dernière migration (`tests/integration/cal-pret-fichier.test.ts:110-111` [LU]).
- D-179 (CAL-h, F3) : « tombe un jour non travaillé » de l'échéance qui se répète, avec les jours de la personne de la carte **créée** (`dueOffNote`, `automation-due-messages.ts:57-69` [LU]).
- D-181 et D-182 (CAL-j) : « lundi à vendredi, jours de départ », sans parenthèse imbriquée ; apostrophe ’ (U+2019). Demande J2 : la transition n'est pas close, seule la cadence des répétitions reste en jours du calendrier.

**Le code d'aujourd'hui** [LU à `577ac28d`].
- Stockage : `automation_due_repeats.unit` et `automation_card_repeats.unit` sont des `TEXT NOT NULL` **sans contrainte**, « validée par le noyau à l'écriture et relue de façon tolérante » (`src/backend/modules/automations/migrations.ts:75-79`, `:116-124`). Le module a trois migrations (`:6`, `:64`, `:109`), figées (`tests/unit/migrations-frozen.test.ts:293-298`) et listées par `tests/unit/t11-migration.test.ts:32` et `:69`.
- Compatibilité d'un fichier de projet : jugée sur la liste des migrations, puis sur les colonnes des tables reprises (`src/backend/modules/projectfile/verify.ts:90-110`). L'empreinte de l'état commun d'un prêt hache le nom et les colonnes de chaque table reprise, jamais ses index (`canonicalRows`, `src/core/domain/project-relay.ts:255-260`).
- Noyau : `REPEAT_UNITS = ['day', 'week', 'month']` (`src/core/domain/automation-dates.ts:11`) ; `periodsLater` compte en jours tout ce qui n'est pas `month` (`:63-66`) ; `validateRule` (`:33-42`) ; `advanceDates` part de l'ancienne échéance et saute jusqu'à la première date `>= today` (`:106-129`). `validateRepeat`, `readRepeat`, `isOccurrenceOf`, `planOpening` (`src/core/domain/automation-repeat.ts:38-93`) ; `dueOfOccurrence` (CAL-f, `:100-104`).
- Contrat : `unit: z.enum(['day', 'week', 'month'])` dans `automation.setDueRepeat` et `automation.saveRepeat` (`src/core/contracts/api/automations.ts:177`, `:190`). Au rejeu, les paramètres sont revalidés par ce schéma strict (`src/backend/api/dispatcher.ts:267-283`). Un refus du point autre qu'une erreur interne est définitif (`src/backend/sync-server/authority.ts:812-836`).
- Serveur : `replayed` est vrai au point comme sur un poste qui rejoue (`session.ts:254-258`). `beginRepeatRun` contrôle, **à l'origine seulement**, qu'une date est venue et qu'elle est une date de la cadence (`isOccurrenceOf`, `src/backend/modules/automations/service.ts:400-409`), sous la clé `runIdFor('repeat', id, date)` (`:398`). `saveRepeat` (`:419-455`) réécrit l'unité sans condition. `setDueRepeat` (`:343-390`) prend pour `existing` la série la plus récente de la carte, celle en service d’abord (`:349-352`), et la réécrit sans condition, rejeu compris (`:375-379`). `toRepeat` ne rend pas une série illisible (`:220-223`). `beginDueRun` a pour clé la série et l'**ancienne** échéance ; il ne voit jamais la date suivante (`:492-515`), que l'écran écrit dans la copie (`items.create`, `src/renderer/features/projects/views/automation-due.ts:114-141`).
- Écran, cartes qui se répètent : l'ouverture calcule le plan **avant** de lire les jours, et ne les lit que s'il y a une échéance « N jours après » à poser (`use-open-repeats.ts:127-131`). « Créer aussi les cartes manquées » lit les jours aux mêmes conditions (`:202`) et crée les dates **du bandeau** (`createMissed`, `automation-open.ts:243-275`). Les manquées sont rendues même si la carte de la date la plus récente n'a pas été créée (`:236-237`). `planOpenings` (`:98-112`). `dueDaysFrom` (`automation-run.ts:131-151`) rend `{ ok: false, why: dueUnreadFor(nom) }` à un compte sans `workcal.people` pour la carte d'une autre personne (`:139`) ; `originOf` dit « jours de l’équipe » pour le départ (`:124`). `loadDueDays(me, today, projectId)` (`use-automations.ts:77-87`).
- Écran, échéance qui se répète : elle lit les jours avant d'avancer (`use-due-repeat.ts:83-85`), puis calcule la date suivante par `planDue` → `advanceDates` (`automation-due.ts:78-88`). La copie reprend `{ ...item.fields }` (`:114`). `items.create` applique la valeur par défaut d'un champ dont la clé manque (`initialFieldValues`, `src/core/domain/fields.ts:102-107`, appelée par `decideCreation`, `src/core/domain/item-decisions.ts:60`). Vider un champ efface sa clé (`fields.ts:95`). L'essai `tests/integration/cal-echeance-repetee-jours.test.ts:66-76` le constate : la carte créée reçoit « Claire » par défaut.
- Écrans de création : `RepeatEditor` (`AutomationRepeatsPanel.tsx:32-132`, unité `:84-91`). « Mettre en pause » renvoie la même unité (`:177`). Une répétition illisible n'a ni « Modifier » ni « Mettre en pause » (`:168-177`). `DueRepeatSection` **crée la répétition en cochant la case**, avec l'unité de l'état, « mois » par défaut (`DueRepeatSection.tsx:29`, `:63-71`). La case reste cochable quand la série n'est pas rendue (`:66-67`). Le choix de l'unité n'apparaît qu'une fois la répétition créée (`:79-106`). Types d'unité de l'écran : `use-automations.ts:135`, `:140` (interface), `:249`, `:256` (implémentations).
- Ce que lit le geste de changement (QL-3) [LU] : la plus récente date faite d'une carte qui se répète est déjà rendue à l'écran (`lastOn`, `MAX(occurrence_on)` des lignes d'exécution, `service.ts:215` ; contrat `automations.ts:106`). Une cadence du calendrier est ancrée sur sa première date : `isOccurrenceOf` (`automation-repeat.ts:58-60`) et `planOpening`, qui ne considère que les dates **après** `lastDone` et au plus aujourd'hui (`:75-91`) ; le jour du mois vient de `firstOn` (`validateRepeat`, `:43`). `validateRepeat` exige exactement quatre clés (`:41`). `beginRepeatRun` contrôle « aujourd'hui » à l'origine par `isNearDay(p.today, …, TODAY_SKEW_DAYS)` (`service.ts:401`, `automation-limits.ts`). Les paramètres de `automation.saveRepeat` et `automation.setDueRepeat` sont des `z.strictObject` (`automations.ts:174-195`) : une clé inconnue est refusée. Droits : `automation.saveRepeat` au groupe « Projets » sur le projet (`src/core/access/catalog.ts:873`), `automation.setDueRepeat` au groupe « Objets » sur la carte (`:876`) ; `RECOVERY_FIELDS` : `none()` pour les deux (`recovery-fields.ts:424-425`). Journal : `automation.due_set` et `automation.repeat_saved` ont déjà leur libellé (`src/core/journal/action-labels.ts:182`, `:188`), les résumés viennent de `SUMMARY` (`service.ts:108-123`). `loadDueDays` est exporté (`use-automations.ts:77`) ; `board()` ne lit pas les jours (`:168`). Récepteur à contrat ancien simulé : précédent `tests/integration/b2-champs-deux-postes.test.ts:129-160` (« reçue non appliquée », le rejeu continue).
- Charge partagée : `PortfolioService.workload` passe **un seul** jeu de calendriers, sans projet (`src/backend/modules/portfolio/service.ts:706-721`), à `computeSharedWorkload`. Ce jeu sert à la charge de chaque projet (`src/core/portfolio/workload.ts:110`), à la capacité de chaque ressource (`:148`) et aux jours dits sous chaque nom (`days: resourceDays.days`, `:181`). `finance.workload` lit `readCalendars(db, { projectId })` (`finance/service.ts:60-70`). Le filtre d'accès rend la réponse du module telle quelle hors équipe (`access/service.ts:1198`) ; en équipe seulement, il recalcule avec `readCalendars(db)` (`:1876-1882`). En équipe, aucune copie n'est servie (`heldByLend`, `workcal/read.ts:198-202`) ; `carriedStateOf` (`:218-221`), `readCalendars` (`:247-255`), `readCalendarOf` (`:261-264`).
- Mots du départ : `DAY_ORIGIN_WORDS.default` (`src/core/domain/relay-text.ts:24`) ; `workloadDaysLabel` (`src/core/finance/workload.ts:247-248`) et `WORKLOAD_DAYS_TEXT` (`:285-286`) ; `daysSentence` et `barOrigin` (`timeline-messages.ts:56`, `:65`) ; `originOf` (`automation-run.ts:124`) ; `dueCountedNote` (`src/core/domain/automation-steps.ts:309`).

#### Lancement, ordre et coordination

- **Lancement sous D-185** (prochain numéro libre : `docs/DECISIONS.md:192` est D-184 [RELEVÉ à `ad65bfc5`]), par son propre commit, sur une tête qui contient D-183 et D-184, après la relecture adverse ciblée de la révision QL-3 (D-184, « Suite »). Sinon, STOP.
- **Branche** `claude/cal-l-cadence-charge-mots`, depuis la tête de `claude/scr-integration` qui contient le commit de lancement D-185 ; SHA cité à l'étape 0.
- **Titulaire unique pendant le lot** : CAL-l, pour les fichiers de son bloc. Une seule migration, additive et sans table ni colonne (barrière de version, partie 1). Aucune table, aucune méthode, aucune entrée de catalogue. Le contrat reçoit une unité et deux champs facultatifs de paramètres (`modeChangeOn`, `modeChange`, geste QL-3), sans méthode neuve.
- **Le commit de lancement D-185 porte** :
  - la décision ;
  - au registre : la fonction neuve `CAL.cadence-jours` (UC-16, UC-15 ; cadence « tous les N jours de travail » et changement de la façon de compter d'une répétition, D-183 (1) et D-184 QL-3) ; sur `CAL.charge-jours`, la mention « charge partagée d'un projet emprunté (I5, D-183 (3), D-184 QL-5) : lot CAL-l » ; la ligne du chantier (« lots CAL-a à CAL-l ») ;
  - les deux exceptions de `scripts/check-boundaries.mjs` (ci-dessous) et les annonces P-6 ;
  - les reports dans la fiche : la partie 1 sous un titre neuf « ## Décisions d'ORCH avant CAL-l (2026-11-09, D-185 ; réversibles) », juste avant « ## Mission » ; la partie 2 après « ### Lot CAL-j », avant « ## Ordre recommandé » ; le bloc attribué en tête de « ## Fichiers attribués », avant le bloc « CAL-j » ; l'inventaire (`:346-363`, lignes « Boutons, répétitions » `:354` et « Charge » `:355`) ; « Fichiers prévus » (`:2769`) ; la mention « tranché par D-183 et D-184, lot CAL-l » en face de F2 (`:3209`) et d'I5 (`:3237`).
- **P-8** [RELEVÉ à `577ac28d` ; `ad65bfc5` n'ajoute que D-184] : 129 branches non intégrées. Les seuls commits hors de `HEAD` sur les fichiers du bloc sont anciens (EC-19, R4, D3, K-L5-4, chantiers E et F). Ceux sur `migrations-frozen.test.ts` portent sur d'autres modules (D3, CH-99, K-L2, K-L4.7, MC103, MC104). Aucun ne touche `automations/migrations.ts` ni `t11-migration.test.ts`. `git log --all --not HEAD -S"'workday'"`, `-S"hors fériés"` et `-S"automations.0004"` ne trouvent rien. À refaire à l'étape 0, avec `-S"modeChange"` et `-S"Changer la façon de compter"` [À VÉRIFIER].
- **Ordre interne** : étape 0 ; étape 1, rouges des trois parties (geste de changement compris), constatés et commités ; étape 2 dans l'ordre écrit : les mots, puis la charge partagée, puis la cadence (barrière, noyau, contrat, serveur, écrans de création, ouverture et avance, **geste de changement**, guides), puis les phrases de transition. Chaque partie porte ses passages de guide et ses essais.
- **Intégration** : le lot entier, après relecture adverse. [P] Si le lot s'arrête en route, ORCH peut intégrer seuls les mots (étape 2 (a)), ou les mots et la charge partagée (étape 2 (a) à (c)), chacun avec ses guides et ses essais : aucun ne dépend de la cadence. La cadence (étape 2 (d) à (k)) ne s'intègre jamais en partie, **geste de changement compris** : la barrière de version vient avec l'unité, et une cadence sans le geste contredirait D-184 QL-3 (une répétition existante pourrait être réglée sans pouvoir être changée ensuite). Les phrases de transition (étape 2 (l)) restent alors celles d'aujourd'hui, et ORCH les relit.
- **Phrases de transition** (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, guides 04 et 13) : **confiées au lot**, en dernier point de l'étape 2 (raison plus bas).

**Exceptions de `scripts/check-boundaries.mjs`, écrites par ORCH dans le commit de lancement.** `exceptionAllows` ne lit que la **première** entrée d'un même couple de fichiers (`check-boundaries.mjs:65-71` [LU]). L'entrée du portefeuille (`:44`) est donc **étendue**, jamais doublée ; `automations/service.ts` n'a aucune entrée aujourd'hui [RELEVÉ].

```js
// CAL-l (D-136 Q1, D-158, D-183 (1), D-184 QL-1, D-185) : une carte qui se répète « tous les N jours de travail » est contrôlée à l'origine avec le calendrier
// que le serveur résout lui-même par le lecteur unique (`readCalendarOf`) : la personne responsable de la carte créée (modèle, sinon valeur par défaut du champ),
// sinon l'équipe ; jours portés pour un projet tenu par un prêt ; jamais un calendrier de l'écran. Le changement de la façon de compter (D-184 QL-3) ne lit
// aucun calendrier au serveur. Passage accordé le 2026-11-09 par ORCH (D-185, P-6).
{ from: 'backend/modules/automations/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendarOf'] },
// (commentaire CAL-g gardé) CAL-l (D-183 (3), D-184 QL-5, D-185) : la charge partagée lit l'état de la copie portée de chaque projet vu (`carriedStateOf`,
// sans date ni nom) et compte un projet tenu par un prêt avec les jours portés, comme son onglet « Charge » ; la capacité reste celle de l'espace.
{ from: 'backend/modules/portfolio/service.ts', to: 'backend/modules/workcal/read.ts', names: ['readCalendars', 'carriedStateOf'] },
```

Aucune autre exception : `countWorkdays`, `addWorkdays`, `isWorkday`, `calendarFor`, `initialFieldValues`, `findType` et la fonction neuve `templateAssigneeOf` sont du noyau. La migration du module `automations` est dans le module, sans import. L'entrée de `access/service.ts` (`:45`) ne change pas.

**Annonces P-6, écrites par ORCH dans `docs/coordination/LIVRAISONS.md`.**
- COORD : T11 clos (noyau, contrat, serveur, migration, écrans et essais des automatisations du bloc) ; CORR-MIGRATIONS-FIGEES clos (`migrations-frozen.test.ts`, entrée neuve seulement) ; F3 clos (`relay-text.ts`, `f3-relais-table.test.ts`) ; E clos (`src/core/finance/workload.ts`) ; T8 clos (`timeline-messages.ts`, déjà repris par CAL-h).
- R (CH-40) : `src/core/portfolio/workload.ts` ; R et SEC : `src/backend/modules/portfolio/service.ts`.
- S : guides 04, 06, 07, 13 et 16, passages du bloc.
- « Uniquement » ce que le bloc écrit. Tout autre titulaire actif relevé à l'étape 0 sur ces fichiers [À VÉRIFIER au registre].

#### 1. Cadence « tous les N jours de travail » et changement de la façon de compter (D-183 (1), D-184 QL-1 à QL-4)

**Où une cadence se crée** [RELEVÉ par `grep` de `REPEAT_UNITS`, `RepeatUnit`, `'day' | 'week' | 'month'`, `'day', 'week', 'month'`, `saveRepeat`, `setDueRepeat` dans `src`]. Il y a deux répétitions, et deux seulement :
- **carte qui se répète** (T11c) : écran `AutomationRepeatsPanel.tsx` ; appel `use-automations.ts:255-260` ; contrat `automation.saveRepeat` ; service `saveRepeat` ; table `automation_card_repeats` ; noyau `automation-repeat.ts` ; ouverture `automation-open.ts` et `use-open-repeats.ts` ; contrôle `beginRepeatRun` ;
- **échéance qui se répète** (T11b) : écran `DueRepeatSection.tsx` ; appel `use-automations.ts:248-253` ; contrat `automation.setDueRepeat` ; service `setDueRepeat` ; table `automation_due_repeats` ; noyau `automation-dates.ts` ; avance `automation-due.ts` et `use-due-repeat.ts` ;
- hors champ : le bouton « dans N jours » (CAL-f) et la règle « dans N jours » (CAL-d) ne sont pas des cadences. `DueOccurrencesDialog.tsx` ne lit l'unité que par `previousLink` (`automation-due-messages.ts:44` : « Occurrences précédentes » hors des mois), et il n'est pas modifié. La récurrence des calendriers importés (`src/core/imports/ics.ts`, `src/core/connectors/ics.ts`) est lue, jamais créée par une répétition du produit. Les unités de l'échelle du planning (`timeline-scale.ts`) sont autre chose.

**Stockage et contrat : une unité de plus, et une migration barrière sans colonne** [P, appuyé sur LU].
- « Tous les N jours de travail » est l'unité `'workday'`, rangée dans la colonne `unit` existante des deux tables. Aucune colonne, aucune table.
- **Barrière de version** (R1-2) : une migration additive, `automations.0004_barriere_jours_travail`. Elle ne pose qu'un index, sans effet sur les données (`CREATE INDEX IF NOT EXISTS automation_card_repeats_unit ON automation_card_repeats (project_id, unit)`, nom À VÉRIFIER), sur le modèle de `connectors.0006`, et elle est figée dès l'intégration (règle 11). Effets : une version sans elle refuse un fichier de projet d'un poste à jour (« Ce fichier a été fabriqué avec une version plus récente… », `verify.ts:99`) et ne rejoint pas l'équipe (précédent K1). Un prêt ouvert pendant la mise à jour demande les deux postes à jour avant le retour, comme pour toute migration ; le guide 16 `:171-172` le dit déjà. L'empreinte de l'état commun ne change pas : un index n'est pas une colonne.
  - Pourquoi : sans barrière, un poste ancien qui reçoit un fichier lit une échéance qui se répète « jours de travail » comme illisible, ne la rend pas et laisse cochable « Répéter l'échéance ». En la cochant, il réécrit la même série en « mois » (`setDueRepeat`, `existing`). Au retour, la répétition a changé de façon de compter sans aucune phrase ni geste, ce qui est contraire à D-183 (1) et à D-184 QL-3 (seul le geste visible change la façon de compter). La barrière reste avec D-184 : le geste de changement ne la remplace pas.
  - Autre choix écarté : n'ajouter aucune migration et écrire cette réécriture comme une limite. On laisserait alors en connaissance de cause « une répétition existante » changer de façon de compter sans le geste.
- « Champ absent = jours du calendrier » tient par construction : toute ligne existante porte `day`, `week` ou `month`, et aucune n'est réécrite (« rien ne bouge dans le passé »).
- Pourquoi pas une colonne neuve : `canonicalRows` hache les colonnes de chaque table reprise. Une colonne de plus sur deux tables reprises ferait refuser à tort le retour de tout prêt ouvert avant la mise à jour (`changed_here`, analyse de CAL-i), et changerait la forme du fichier. Que la collecte lise toutes les colonnes de la table : [À VÉRIFIER] (`projectfile/select.ts`).
- Contrat : `unit: z.enum(['day', 'workday', 'week', 'month'])` dans les deux paramètres. `DueRepeatRecord.unit` et `CardRepeatRecord.unit` portent la même unité (commentaires corrigés). Pour le geste de D-184 QL-3, deux champs facultatifs [P, noms] : `modeChangeOn` (date, `^\d{4}-\d{2}-\d{2}$`) dans `automation.saveRepeat`, jour du geste qui marque un changement explicite de la façon de compter ; `modeChange: z.literal(true)` dans `automation.setDueRepeat`, même marque (l'échéance n'a pas besoin du jour : rien n'y est calculé au changement). Absents : opération ordinaire, comme aujourd'hui. Aucune méthode, aucun champ de récupération (`RECOVERY_FIELDS` reste `none()` pour les deux [À VÉRIFIER : `recovery-fields-inventory`]), aucune entrée de catalogue, aucun droit neuf : le geste passe par les méthodes et les droits d'écriture de la répétition.
- **Poste ou point restés sur une version ancienne** (R-ANCIEN, `docs/CONTRACTS.md` [RELEVÉ]) [LU sur le contrat et le rejeu ; À VÉRIFIER sur l'écran de synchronisation] :
  - Un poste déjà membre resté ancien refuse les opérations « jours de travail » et celles qui portent la marque du changement (contrat strict : unité ou clé inconnue, « non appliquées ici »). Il n'a donc ni ces répétitions ni ces changements.
  - S'il modifie ou met en pause une carte qui se répète dont la façon de compter a changé ailleurs, ou s'il change le réglage (cadence, pause) d'une échéance qui se répète restée en service, son opération arrive au point avec l'ancienne unité et sans marque. Le point la refuse comme un changement implicite (ci-dessous), et ce refus est définitif. Le poste ancien garde sa propre version jusqu'à sa mise à jour. **[Corrigé par D-186]** Le point ne refuse que si l'opération porte l'autre façon de compter que celle enregistrée au point : si un geste suivant a ramené la répétition dans la façon de compter de l'auteur (par exemple jours → jours de travail → semaines), sa modification est acceptée et réécrit la répétition avec ses valeurs (le dernier qui écrit au point l'emporte, D-60 (1)) ; limite écrite (relance 1, R7).
  - S'il crée, à l'ouverture de son tableau, une carte d'une date de l'ancienne façon de compter, le point l'accepte : la date n'est contrôlée qu'à l'origine (inchangé). La carte devient une « carte faite », et la suite « jours de travail » repart d'elle si elle est après la première date. Limite écrite (L4) : c'est R-ANCIEN, que seule la mise à jour de tous les postes évite.
  - Échéance qui se répète (RC1-9, RC2-2) [LU : `service.ts:353-358`, `:375-379`, `:492-515`, `:518-541`, `:613-626`] : **deux gestes d'un poste ancien ne sont pas refusés**. (1) « Ne plus répéter » (`rule: null`, sans unité) met la série de côté sans condition, puis « Répéter l'échéance » recoche la même série, mise de côté, donc hors du contrôle du changement implicite : l'échéance compte de nouveau à l'ancienne façon, sur tous les postes ; le Journal note une mise de côté puis un réglage. (2) Une avance (« Terminé ») qu'il fait après le changement calcule la date suivante à l'ancienne façon ; `beginDueRun` et `finishRun` ne contrôlent rien au rejeu, et la date est écrite par `items.create` : l'avance est acceptée au point. C'est un constat, écrit en L4, et non un refus ; seule la mise à jour de tous les postes l'évite. L'avance suivante, faite par un poste à jour, compte avec la nouvelle façon.
  - Un point resté ancien refuse toute opération « jours de travail » ou marquée (`dispatcher.ts:273-283`, `authority.ts:812-836`) : la répétition ou le changement reste sur le poste qui l'a fait.
  - Le guide 13 l'écrit : mettre à jour **tous les postes et le point de synchronisation** avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter d'une répétition. [À DIRE]

**La façon de compter se choisit à la création ; elle ne change ensuite que par un geste visible** (D-183 (1), précisé par D-184 QL-3 [D-184] ; formes et mots [P]).
- Mode « jours du calendrier » : `day`, `week`, `month`. Mode « jours de travail » : `workday`. Une fonction pure, `repeatModeOf(unit)`, écrite en `switch` exhaustif.
- **Changement implicite : refusé.** Une opération ordinaire (sans la marque `modeChangeOn` ou `modeChange`) qui donnerait une unité de l'autre mode à une carte qui se répète existante et lisible (en service ou mise de côté, comme la v2), ou à la série en service et lisible d'une échéance qui se répète, est refusée, en `VALIDATION`, et rien n'est écrit. C'est le cas d'un poste ancien qui réécrit une répétition dont il ne comprend pas l'unité, d'un poste qui n'a pas encore reçu un changement fait ailleurs, d'une fenêtre restée ouverte pendant qu'un changement était reçu, ou de deux postes qui cochent hors ligne « Répéter l'échéance » de la même carte dans deux façons de compter (la seconde arrive au point sur une série en service de l'autre mode). L'auteur n'a donc presque jamais fait le geste lui-même : la phrase dit ce qui s'est passé et quoi faire (RC1-8, RC2-2) [P]. Phrases, les mêmes à l'origine et au point : « La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. Rouvrez-la pour voir ce changement, puis refaites votre réglage (s’il n’apparaît pas, mettez l’application à jour). » (carte) ; « La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. Rouvrez la carte pour voir ce réglage, puis refaites le vôtre (s’il n’apparaît pas, mettez l’application à jour). » (échéance). Une opération forgée reçoit la même phrase, sans dommage. « Mettre en pause » renvoie la même unité : inchangé.
- **Changement explicite : accepté**, par le geste « Changer la façon de compter… » (sous-partie suivante), avec le droit d'écrire la répétition, qui est celui d'aujourd'hui (`automation.saveRepeat` : groupe « Projets » ; `automation.setDueRepeat` : groupe « Objets » sur la carte).
- **Où se fait le contrôle** : à l'origine **et au point** (`decides = !(replayed && replaySource === 'received')`, règle de `labels/service.ts:214`, `boards/templates.ts:59`, `boards/archive.ts:85`). Un rejeu reçu, que le point a déjà accepté, est appliqué tel quel, changement explicite compris. Pourquoi au point aussi : l'opération d'un poste resté ancien (R1-2, cas de l'équipe) ne passe par aucun contrôle neuf à son origine.
- Échéance qui se répète : une série mise de côté (« Ne plus répéter ») puis recochée prend le mode choisi à ce moment, comme une création (inchangé depuis la v2). La clé d'avance reste la série et l'ancienne échéance : aucune collision. Une série illisible garde le comportement d'aujourd'hui (réécrite à l'origine), sinon la case resterait bloquée. Conséquence écrite (L4) : un poste ancien peut, par ces deux gestes, remettre l'échéance dans l'ancienne façon (ci-dessus).
- En modification ordinaire, l'écran ne propose que les unités du même mode, et dit où se trouve le geste : « Cette répétition compte en jours de travail : pour compter en jours du calendrier, utilisez « Changer la façon de compter ». » ou « Cette répétition compte en jours du calendrier : pour compter en jours de travail, utilisez « Changer la façon de compter ». »
- **`DueRepeatSection` change de forme** [P] : aujourd'hui, la case crée la répétition en « mois » avant tout choix (`:29`, `:63-71`), et le mode serait toujours « calendrier ». La cadence (« Tous les » [N] [jours | jours de travail | semaines | mois]) se choisit désormais **avant** de cocher « Répéter l’échéance », avec les mêmes `data-testid`. Une fois la case cochée, seules les unités du même mode sont proposées, et le bouton « Changer la façon de compter… » apparaît.

**Changer la façon de compter d'une répétition existante** (D-184 QL-3, « Oui, à partir d'aujourd'hui » [D-184] : « les prochaines dates comptent avec la nouvelle façon, à partir de la dernière carte faite » ; rien du passé ne bouge ; détails [P]).
- **Carte qui se répète.**
  - **Point de départ** (RC1-3, RC2-4) : la **dernière carte faite**, c'est-à-dire la plus récente date qui a une ligne d'exécution de cette répétition (`lastOn`, toute ligne, faite, partielle, annulée ou interrompue, comme la date de référence de la cadence ; « une date n'est jamais refaite »), **à condition qu'elle ne soit pas avant la première date actuelle** ; sinon, la série part de sa **première date**. C'est la règle de la suite enchaînée (« Suite des dates ») et celle de `planOpening` (`lastDone < r.firstOn ? 0`, `automation-repeat.ts:85` [LU]). Elle respecte une première date reportée par « Modifier » (« À partir du » réglé plus tard pour suspendre la répétition) et la `D0` d'un geste précédent.
  - **Prochaine date** `D0` : depuis une dernière carte faite, la première date de la nouvelle cadence comptée depuis elle (exclue) qui n'est pas avant aujourd'hui (`D0 ≥ aujourd'hui`). Depuis la première date : la première date elle-même si elle n'est pas passée ; sinon la première date de la nouvelle cadence comptée depuis elle (incluse) qui n'est pas avant aujourd'hui. En jours de travail, chaque pas est `addWorkdays(cal, précédente, N)` (la suite enchaînée) ; en jours du calendrier, la suite de `periodsLater` ancrée sur le point de départ. Une fonction pure du noyau, `modeChangeStart(newRule, { firstOn, lastOn }, today, cal | null)`, rend `{ ok: true, firstOn: D0, from: 'last' | 'first' }` ou `{ ok: false, why }`, sans exception (garde-fou `STEPS_MAX`, bornes 2000 à 2999).
  - **Ce qui est écrit** : l'unité, le nombre et la première date, qui devient `D0` (« à partir du ‹D0› »). Aucune colonne neuve (raison de la barrière : `canonicalRows`). Pourquoi la première date : une cadence du calendrier est ancrée sur elle (`isOccurrenceOf`, `planOpening`) ; pour repartir de la dernière carte faite, l'ancre doit bouger. Les lignes d'exécution, les cartes déjà faites et leurs dates ne sont pas touchées ; `D0` étant après la dernière carte faite, aucune date faite ne redevient une date à faire, et la clé d'exécution (`runIdFor('repeat', id, date)`) ne peut pas reprendre une date faite. [P, À DIRE]
  - **En semaines et en mois, l'ancre devient celle de `D0`** (RC1-2, RC2-5) [LU : `sequenceOf`, `automation-repeat.ts:33-35`, tire le jour du mois de la première date ; `automation-dates.ts:5-6`, `:58`]. En semaines, le jour de la semaine est celui de `D0`. En mois, le jour du mois est celui de `D0` : si `D0` tombe sur une fin de mois raccourcie, le jour gardé est plus petit pour toujours (dernière carte faite le 29/01/2027, passage le 01/02 à « tous les mois » : `D0` = 28/02/2027, puis le 28/03 et non le 29/03). La fenêtre le montre, sans colonne neuve : elle ajoute la date d'après (« puis le ‹D1› ») et, en mois, le jour gardé (« : la carte reviendra le ‹j› de chaque mois »). Le geste ne s'annule pas : le geste inverse repart du point de départ (la `D0` du premier geste, puisqu'elle est après la dernière carte faite) et ne rend pas l'ancien jour du mois ou de la semaine. Pour choisir un autre jour, « Modifier » règle « À partir du » dans le même mode, comme aujourd'hui (par exemple le 31/01/2027 pour une répétition mensuelle du 31, dont la carte suivante est alors le 28/02, puis le 31/03). [P, À DIRE] Autre possibilité écartée : en mois, prendre pour `D0` la première date qui n'est ni passée ni raccourcie ; elle sauterait la carte de février, qui est une date de la nouvelle façon.
  - **« À partir d'aujourd'hui »** : aucune date de la nouvelle façon n'est avant aujourd'hui, donc aucune carte n'est « manquée » dans la nouvelle façon. Les dates de l'ancienne façon qui n'ont pas donné de carte, **après le point de départ, jusqu'à aujourd'hui compris et strictement avant `D0`** (RC1-4, RC2-3), ne sont plus proposées après le changement. La fenêtre de confirmation les liste avant le geste (« ‹n› plus anciennes » au-delà de dix, comme le bandeau). Calcul (RC1-1) : ancienne règle du calendrier, `planOpening(ancienne règle, lastOn, aujourd'hui)` (`due`, `missed`, `older`) ; ancienne règle en jours de travail, le plan enchaîné du lot, avec les jours lus par `loadDueDays` pour la même personne qu'à l'ouverture (`planOpening` rend « rien à faire » pour `'workday'`, essai 1.12). Dans les deux cas, une date égale à `D0` est retirée (seule une date égale à aujourd'hui peut coïncider avec elle). Si ces jours ne se lisent pas (compte limité, échec de lecture), aucune liste n'est montrée et une phrase le dit ; le geste reste proposé. [P, À DIRE] Autre lecture écartée : compter la nouvelle façon depuis la dernière carte faite jusqu'à aujourd'hui, ce qui inventerait des dates passées « manquées » qui n'ont jamais existé dans aucune des deux façons.
  - **Créer ces dates avant le geste** (RC1-5, RC2-3) [LU : `use-open-repeats.ts:21-22`, `:157-160` ; `automation-repeat.ts:83-86` ; `automation-open.ts:243-275`] : l'ouverture du tableau n'a lieu qu'une fois par lancement de l'application et par projet, ne crée rien pour une répétition en pause, et ne propose jamais une date d'avant la dernière carte faite. Les dates listées par la fenêtre (après le point de départ) se créent donc à une ouverture du tableau, répétition en marche : la fenêtre le dit, quand la liste n'est pas vide. Les dates encore proposées par le bandeau (« Créer aussi les cartes manquées ») sont, elles, avant la dernière carte faite, donc absentes de la liste : la fenêtre dit de les créer d'abord. Après le changement, elles sont avant la nouvelle première date : `createMissed` (déjà au bloc) n'envoie aucune date d'avant la première date de la répétition relue, et dit, sans aucun appel : « Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (‹titre›). » (par `notApplicable`, sans toucher à `use-open-repeats.ts`). Une date qui n'est pas avant la première date relue est envoyée comme aujourd'hui.
  - **Exemples** (essais 1.19 et 2.19) : « tous les 7 jours » depuis le lundi 2026-08-03, cartes du 03 et du 10 faites, changement le mercredi 12 pour « tous les 5 jours de travail » → prochaine carte le lundi 17 ; avec une fermeture le vendredi 14 → mardi 18. Dans l'autre sens, « tous les 5 jours de travail » depuis le 03, cartes du 03 et du 10 faites, changement le mercredi 12 pour « toutes les semaines » → lundi 17. Première date reportée : « tous les 7 jours » depuis le 03, cartes du 03 et du 10 faites, « À partir du » réglé le 11 au lundi 31, changement le 12 pour « tous les 5 jours de travail » → 31 (et non 17).
  - **Jours de qui** : ceux de la personne responsable de la carte créée, sinon de l'équipe ; pour un projet emprunté, les jours portés (QL-1 [D-184]). L'écran les lit par `loadDueDays(me, aujourd'hui, projectId)`, dans les deux sens (RC1-1) : vers les jours de travail pour calculer `D0` ; vers les jours du calendrier pour lister les dates de l'ancienne façon. **Vers les jours de travail, compte qui ne lit pas les jours de cette personne**, ou jours non lus : l'écran ne calcule aucune date, ne propose pas le changement et le dit (comme QL-4 [D-184]) : « Les jours de travail de ‹nom› ne se lisent pas depuis ce compte : la façon de compter n’est pas changée ici ; un compte qui lit ces jours peut la changer. » ; jours non lus : « Les jours de travail n’ont pas pu être lus : la façon de compter n’est pas changée. » **Vers les jours du calendrier**, `D0` ne demande aucun jour : le geste est proposé à tout compte qui a le droit. Si les jours ne se lisent pas, aucune date n'est listée : « Les jours de travail de ‹nom› ne se lisent pas depuis ce compte : les dates de l’ancienne façon qui n’ont pas donné de carte ne sont pas listées, et ne seront plus proposées. » ; jours non lus : « Les jours de travail n’ont pas pu être lus : les dates de l’ancienne façon qui n’ont pas donné de carte ne sont pas listées, et ne seront plus proposées. »
  - **Contrôle du serveur** (à l'origine et au point ; une fonction pure, `judgeModeChange`, sans calendrier) : la répétition existe, est lisible et n'est pas mise de côté (en pause : accepté, elle reste en pause) ; la nouvelle unité est de l'autre mode ; `modeChangeOn` est une date, proche de l'horloge à l'origine seulement (`isNearDay`, `TODAY_SKEW_DAYS`, comme `beginRepeatRun`) ; `firstOn ≥ modeChangeOn` ; s'il y a une carte faite au poste qui juge, `firstOn > lastOn` ; bornes de `validateRepeat` (2000 à 2999 en jours de travail). Phrases des refus : même mode, « Cette répétition compte déjà ainsi : rien n’a été modifié. » ; date passée, « La prochaine date ne peut pas être passée : rouvrez la répétition et refaites le changement. » ; carte faite entre-temps, « La répétition a changé entre-temps (une carte a été faite) : rouvrez-la et refaites le changement. » ; mise de côté, « Cette répétition est mise de côté : remettez-la en service avant de changer sa façon de compter. » ; « aujourd'hui » loin de l'horloge, la phrase de `beginRepeatRun` (`service.ts:401`).
  - **Pourquoi le serveur ne recompte pas `D0` avec les jours de la personne** [P, À DIRE] : (1) avec le même droit, on peut déjà mettre la répétition de côté et en créer une autre avec n'importe quelle première date, que le serveur ne juge pas non plus ; (2) un recompte au point refuserait un changement dès que les jours ont changé sur un autre poste ; (3) il ouvrirait une sonde neuve, sur des jours **à venir** : un client modifié saurait, refus par refus, quel est le prochain jour travaillé d'une autre personne. Le serveur garde ce qui protège le passé et les doublons : jamais avant le jour du geste, toujours après la dernière carte faite qu'il connaît.
  - Une répétition illisible n'a ni « Modifier » ni le geste (inchangé : `AutomationRepeatsPanel.tsx:168-177`). **Le geste est sur la ligne de la répétition, hors de la fenêtre « Modifier »** (RC1-6, RC2-1) [P ; LU : `RepeatEditor` prend son état une seule fois sur `initial` et `onSave` renvoie `editor.initial`, `AutomationRepeatsPanel.tsx:35-41`, `:213-218`]. Il envoie les valeurs **de la répétition enregistrée**, celles de la ligne relue (modèle, colonne, échéance de la carte, pause), comme « Mettre en pause » (`:177`), jamais des saisies non enregistrées ; une modification de ces valeurs reste la modification ordinaire. La fenêtre « Modifier », modale, couvre la ligne tant qu'elle est ouverte : les deux ne coexistent jamais, et aucun « Enregistrer » ne peut renvoyer l'ancienne unité après le geste.
- **Échéance qui se répète.**
  - **Dernière carte faite** : la carte qui porte la série, c'est-à-dire la dernière créée par la série, ou la carte d'origine si rien n'a encore avancé. Son échéance **ne bouge pas**.
  - **Prochaine échéance** : à la prochaine avance (« Terminé »), comptée avec la nouvelle façon depuis cette échéance, en sautant jusqu'à la première date qui n'est pas passée (règle d'aujourd'hui de `advanceDates`, déjà « à partir d'aujourd'hui »). Rien d'autre n'est calculé ni écrit au changement : unité, nombre et jour du mois de la règle seulement.
  - **Contrôle du serveur** (à l'origine et au point) : `setDueRepeat` avec `modeChange: true` exige une série en service et lisible, et une règle de l'autre mode. Refus : même mode, « Cette échéance compte déjà ainsi : rien n’a été modifié. » ; aucune série en service sur la carte, mais une avance non annulée en est partie (`automation_due_occurrences.card = item.id`, `undone = 0` : l'échéance a avancé sur un autre poste et la série est passée sur la carte suivante, `advanceSeries`, `service.ts:613-626` [LU]) (RC1-7), « L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement. » ; aucune série en service et aucune avance, « Cochez d’abord « Répéter l’échéance » : il n’y a pas de façon de compter à changer. » Dans tous les cas, rien n'est écrit et aucune série neuve n'est créée (sans ce contrôle, `setDueRepeat` créerait une série sur une carte déjà rangée, `:349-352`, `:380-386` [LU]).
  - Compte qui ne lit pas les jours de la personne de la carte : le geste vers les jours de travail est proposé, car il ne calcule aucune date ; la fenêtre de confirmation ajoute : « Depuis ce compte, l’échéance n’avancera pas : les jours de travail de ‹nom› ne s’y lisent pas. » (règle de l'avance, QL-4 [D-184]). [P]
- **Visible et journalisé.**
  - Écran : un bouton « Changer la façon de compter… », **sur la ligne** d'une carte qui se répète lisible et non mise de côté (en service ou en pause), à côté de « Modifier » et « Mettre en pause », et dans la section « Échéance qui se répète » d'une carte dont la série est en service. **Absent sans le droit d'écrire, comme « Modifier » et « Mettre en pause »** (RC2-6) [LU : `canEdit`, `AutomationRepeatsPanel.tsx:144`, `:170-181` ; `canSet &&`, `DueRepeatSection.tsx:41`, `:85-106`]. Il ouvre une confirmation (`Modal` ; les dialogues s'empilent, UI-03, `src/renderer/components/ui.tsx:115-127` [LU] ; la section des cartes est déjà dans la fenêtre « Automatisations », `AutomationsDialog.tsx:299` ; clavier seul) : le nombre et les unités **de l'autre mode** seulement ; la phrase de la prochaine date ; la liste des dates de l'ancienne façon qui ne seront plus proposées ; « Changer à partir d’aujourd’hui » et « Annuler ». Une confirmation acceptée ferme la fenêtre, et le focus revient au bouton de la ligne ; la ligne relue dit la nouvelle cadence. Un refus garde la fenêtre ouverte, avec la phrase. `data-testid` neufs [P] : `repeat-mode-change`, `repeat-mode-confirm`, `due-mode-change`, `due-mode-confirm`.
  - Journal [P] : un événement à chaque changement accepté, avec les types existants et leur libellé (`automation.repeat_saved`, `automation.due_set`, `action-labels.ts:182`, `:188`), et un résumé neuf : « Carte qui se répète : compte désormais en jours de travail » ou « … en jours du calendrier » ; « Échéance qui se répète : compte désormais en jours de travail sur ‹réf› » ou « … en jours du calendrier sur ‹réf› ». Aucune date dans le Journal (la prochaine date peut dire un jour de travail d'une personne, D-60 (14), Q2). Pourquoi pas un type neuf : `action-labels.ts` et `journal-csv-libelles.test.ts` restent intacts ; le filtre par type range le changement avec les modifications. Autre choix : un type `automation.repeat_mode_changed`, par Demande.
- **Rejeu entre deux postes et course** : le changement accepté au point est appliqué tel quel par les postes qui le reçoivent ; leur ouverture compte ensuite depuis `D0`, sans carte en double. Si un poste qui n'a pas encore reçu le changement modifie ou met en pause la répétition, son opération porte l'ancienne unité sans marque : refusée au point, avec la phrase « … a été changée sur un autre poste … ». Si un autre poste crée au point la carte d'aujourd'hui avant que le changement y arrive, avec `D0` = aujourd'hui, le changement est refusé (`firstOn > lastOn`). Si la carte faite entre-temps l'a été un jour antérieur, le changement est accepté, et la suite part de `D0` et non de cette carte : écart écrit (L2). Échéance qui se répète (RC1-7, RC2-2) : une avance faite ailleurs avant le geste le fait refuser au point (« … a avancé entre-temps … ») ; une avance faite ailleurs par un poste qui n'a pas encore reçu le geste compte encore à l'ancienne façon, et l'avance suivante compte avec la nouvelle ; deux créations hors ligne de la même échéance dans deux façons de compter : la seconde est refusée au point, avec la phrase « … a été réglée ou changée sur un autre poste … ». Écarts écrits (L2). [P, À DIRE]

**Jours de qui** (D-136 Q1 ; D-184 QL-1, « Responsable, sinon l'équipe » [D-184] ; précédents CAL-f relance 2 et CAL-h F3 ; la forme est [P]).
- **Carte qui se répète** : la personne responsable de la carte créée, c'est-à-dire la valeur du champ du rôle « responsable » dans le modèle, sinon sa valeur par défaut dans le type ; sinon l'équipe. Une seule fonction pure, `templateAssigneeOf(def, typeKey, fields)` (neuve, `automation-repeat.ts`, par `initialFieldValues`), sert à l'écran (`templateAssignee` lui délègue) et au serveur, qui lit `type_key` et `fields` du modèle (`board_card_templates`).
- **Échéance qui se répète** (R1-3, R2-1) : la personne responsable de la carte **créée**, `templateAssigneeOf(def, item.typeKey, item.fields)`. C'est la valeur de la carte cochée ; si la clé manque (responsable vidé), c'est la valeur par défaut que la copie recevra par `items.create`. Sinon, l'équipe. C'est la carte que `dueOffNote` juge : la date comptée et « tombe un jour non travaillé » disent la même origine.
- Fermetures, fériés, rythmes datés (CAL-k, CAL-r) : par `calendarFor`, inchangé ; `asOf` vaut aujourd'hui.
- **Une demi-journée compte 1**, comme `addWorkdays`, déjà employé par les boutons et par l'échéance « N jours après » (Q6 (a) : 1 pour une alerte). [P, À DIRE]
- **Projet tenu par un prêt** (Q5 (a)) : les jours portés. L'écran les lit par `loadDueDays(me, today, projectId)`, le serveur par `readCalendarOf(db, qui, { asOf, projectId })`. Copie illisible : rien n'est créé ni avancé, la phrase le dit, jamais les jours de l'emprunteur. Prêt d'avant la mise à jour : jours de l'équipe du poste (limite de CAL-i). Reprise sans accord : jours propres (point (k)).

**Suite des dates : chaque date vient N jours de travail après la précédente** (D-184 QL-2 [D-184] : « rien du passé ne change ; la série continue depuis la dernière carte faite » ; la forme est [P]).
- Première date : celle choisie, c'est-à-dire « À partir du » pour une carte et l'échéance de la carte pour l'échéance qui se répète. Elle est gardée **telle quelle**, même un jour non travaillé (Q4 (a)), et l'écran dit alors « tombe un jour non travaillé ».
- Date suivante : `addWorkdays(cal, précédente, N)` (`src/core/domain/workdays.ts:285-297` [LU], précédente exclue). Pour une carte, la précédente est la **plus récente date déjà faite** de la répétition, à condition qu'elle ne soit pas avant la première date (`lastOn` : toute ligne d'exécution, faite, partielle, annulée ou interrompue ; « une date n'est jamais refaite »), sinon la première date. Pour l'échéance qui se répète, c'est l'ancienne échéance ; on saute jusqu'à la première date qui n'est pas passée (`>= aujourd'hui`), et le nombre de périodes sautées est dit (règles d'aujourd'hui).
- **Pourquoi enchaîner plutôt que recompter depuis la première date** : c'est la crainte de D-164. Avec une suite recomptée depuis la première date, une fermeture ou une absence saisie **après coup** sur un jour passé déplacerait toute la suite : la date de la carte créée hier tomberait aujourd'hui, et une seconde carte serait créée pour la même place (essai 1.5). Avec une suite enchaînée, seules comptent la dernière carte faite et les jours qui la suivent : une correction du passé ne recrée ni ne déplace aucune carte (Q3). Confirmé par le propriétaire sur son exemple (D-184 QL-2 [D-184]) : « tous les 5 jours de travail » depuis le lundi 2026-08-03, cartes du 03 et du 10 faites, fermeture ponctuelle du mercredi 05 ajoutée le 12 : rien ne change, la carte suivante est le lundi 17 ; fermeture récurrente (par exemple un rythme daté sans mercredi depuis le 03) : on continue depuis le 10, la carte suivante est le mardi 18 (essais 1.18 et 2.6).
- Début (échéance qui se répète) : il garde le même écart **en jours du calendrier** avec l'échéance, comme aujourd'hui (`advanceDates`, `:127-128`), et peut donc tomber un jour non travaillé. [P, À DIRE]
- Cadences du calendrier (« jours », « semaines », « mois ») : **inchangées**, fonctions et essais compris. Les fonctions du calendrier ne comptent jamais une règle `'workday'` en jours du calendrier : elles rendent `null`, `-1` ou `false`, sans repli silencieux. Chaque fonction qui choisit selon l'unité est écrite en `switch` exhaustif.

**Bornes** [P].
- N va de 1 à 365 (`REPEAT_EVERY_MAX`), inchangé.
- En mode « jours de travail », la première date (carte) et l'échéance de la carte (échéance qui se répète) vont du 2000-01-01 au 2999-12-31 (`MIN_DATE`, `MAX_DATE`). Hors de ces bornes, elles sont refusées : « Pour compter en jours de travail, la date va du 1er janvier 2000 au 31 décembre 2999. » Même borne pour la prochaine date d'un changement de façon de compter (`D0`) : hors bornes, ou sans jour de travail avant 2999, le changement n'est pas proposé et la phrase le dit ; le serveur la refuse aussi (`validateRepeat`).
- Aucune `RangeError` ne sort, même sans aucun jour de travail avant 2999 ou avec une date hors bornes : la répétition n'est pas exécutée et l'écran le dit ; jamais d'exception après une création. Le rattrapage a un garde-fou de 11 000 dates (`STEPS_MAX`, comme le calendrier). Le calcul se fait jour par jour, de la date précédente à aujourd'hui ; l'essai est borné, sans mesure de temps.

**Qui décide : l'écran calcule avec des jours lus, le serveur juge là où il voit la date** [P ; choix d'ORCH sous D-185 ; QL-4 [D-184] pour le compte qui ne lit pas les jours].
- **Carte qui se répète.** L'écran lit les jours **avant** le plan, calcule le plan (`planOpenings`) et réclame la date. Le **serveur** la contrôle à l'origine dans `beginRepeatRun`, avec le calendrier qu'il résout lui-même (`readCalendarOf`, exception ci-dessus), à la même place que le contrôle d'aujourd'hui (`:409`) et sous la même clé (`:398`). Règle écrite (R1-8) :
  - la date réclamée est acceptée si elle est **la première date**, ou si elle vient **k × N jours de travail (k ≥ 1) après la date de référence** ;
  - la date de référence est la plus récente date déjà faite de la répétition (toute ligne d'exécution, comme `lastOn`), **avant** la date réclamée et **pas avant** la première date ; s'il n'y en a pas, c'est la première date ;
  - les règles d'aujourd'hui restent : une date à venir et une date d'avant la première sont refusées, et une date déjà faite donne `CONFLICT` ;
  - une date k × N jours de travail après la référence est toujours un jour travaillé ; seule la première date peut tomber un jour non travaillé (Q4 (a)) ;
  - sinon, la phrase existante : « Cette date n’est pas une date de la répétition : aucune carte n’est créée. » La réponse ne porte aucune date d'une personne.
  - Justification : D-158 (le serveur résout lui-même le calendrier) et D-164 (« contrôle du serveur »). Le serveur juge déjà la cadence et tire la clé de la date ; s'il croyait un calendrier de l'écran, deux comptes pourraient réclamer deux dates différentes pour une même place. Les règles de CAL-d sont jugées par le serveur et les répétitions de CAL-f sont créées par l'écran : le lot garde les deux rôles. L'écran fait les gestes avec les méthodes existantes (« aucune méthode du serveur n'enchaîne ces gestes », `automation-open.ts:4`) et le serveur juge la date. Pour un compte qui lit les jours, l'écran et le serveur lisent la même base et comptent pareil.
- **Échéance qui se répète.** Le serveur ne voit pas la date suivante : la clé est la série et l'ancienne échéance, et la carte suivante est écrite par `items.create`. Le lot n'ajoute **aucun contrôle neuf de la date** [P] : l'écran ne calcule la date qu'avec des jours lus (D-164) ; sinon rien n'avance et la phrase le dit. Un contrôle par le serveur demanderait un paramètre neuf à `automation.beginRun` : D-184 QL-4 ne le demande pas (« Il ne la crée pas, il le dit »).
- **Compte qui ne lit pas les jours de la personne** (droit `workcal.people` refusé, carte d'une autre personne : `dueDaysFrom` rend `ok: false`, `automation-run.ts:139`) (R1-1 ; confirmé par le propriétaire, D-184 QL-4 : « l'écran ne calcule ni ne crée la carte, et dit qu'un compte qui lit ces jours la créera » ; les mots sont [P]) :
  - carte qui se répète : l'écran **ne calcule aucune date** de cette répétition, **ne réclame rien**, **ne liste aucune manquée** et ne propose pas « Créer aussi les cartes manquées » pour elle. Le bandeau dit : « La carte « ‹titre› » se compte avec les jours de travail de ‹nom›, que votre compte ne lit pas : elle n’est créée qu’à l’ouverture du tableau par un compte qui les lit. » La répétition ne compte pas parmi les cartes « qui devaient être créées ». Un compte qui les lit, dont celui de la personne elle-même (`dueDaysFrom` : `sameName(name, me)`), la crée à son ouverture. Jamais « jours de l’équipe » pour cette carte : l'écran ne compte jamais une autre personne avec les jours de l'équipe. Le contrôle du serveur reste pour tous. L'échéance « N jours après » reste non posée pour cette carte (CAL-f, inchangé) ;
  - pourquoi pas « l'écran propose avec les jours de l'équipe, le serveur décide » (précédent D-158) : la liste des manquées et le bouton reprendraient des dates de l'équipe que le serveur refuse. Les vraies dates de la personne ne seraient jamais dites, contrairement à D-112 P7. Le bandeau dirait « (jours de l’équipe) » pour une date que le serveur a jugée avec les jours de la personne, ce qui serait un repli silencieux, contraire à Q1. Enfin, avec N = 1 et une première date passée, les refus diraient, manquée par manquée, chaque jour d'absence passé de la personne ;
  - ce qui reste : un client modifié peut encore réclamer des dates choisies et apprendre, refus par refus, si un jour passé est une date de la cadence de la personne. **[Corrigé par D-186]** Le serveur tolère un « aujourd'hui » de l'écran jusqu'à deux jours après son horloge : la sonde porte sur un jour passé **ou l'un des deux jours suivants** (relance 1, R9). Il faut pour cela le droit de réclamer une carte qui se répète. C'est la même famille que le refus des règles (D-158) et que la limite (h), que D-183 (2) garde. La limite est écrite (L5) et dite (point (e)) [À DIRE] ;
  - échéance qui se répète : rien n'avance, rien n'est écrit, la carte reste cochée « Terminé » : « L’échéance n’a pas avancé : les jours de travail de ‹nom› ne se lisent pas depuis ce compte. » (`dueRefused(dueUnreadFor(nom))`) ;
  - jours non lus du tout (refus de `workcal.get`, échec, copie illisible) : rien n'est calculé ni écrit. Carte : « La carte « ‹titre› » n’est pas créée : les jours de travail n’ont pas pu être lus. » Échéance : `dueRefused(DUE_DAYS_UNREAD)`.
- **Rejeu et deux postes.** Au rejeu reçu, aucun contrôle (inchangé). Au point, seul le changement de façon de compter est rejugé (implicite refusé, explicite contrôlé sans calendrier) ; le contrôle de la date reste à l'origine, comme aujourd'hui. Un poste qui a reçu la ligne d'exécution de l'autre enchaîne depuis elle et ne crée pas de seconde carte (essai). Deux postes qui n'ont pas encore reçu le même changement de jours peuvent réclamer **deux dates voisines** et créer chacun une carte ; les deux lignes ne convergent pas, puisque leurs dates diffèrent. Aujourd'hui déjà, deux postes hors ligne créent chacun leur carte (guide 04, « Cartes qui se répètent », puce « Deux postes »). La limite est écrite. [À DIRE]

**Ce que dit l'écran** (Q1 ; mots [P], comparés mot pour mot ; apostrophe ’ partout ; jamais « règle », « déclencheur », « événement », « script », « identifiant », « réplication », « quota », `automation-repeat-messages.ts:2-3`).
- Unités proposées à la création : « jours », « jours de travail », « semaines », « mois ».
- Ligne d'une répétition : « Tous les 3 jours de travail, à partir du 03/08/2026 — … », et « Chaque jour de travail » pour N = 1. Mêmes mots pour l'échéance qui se répète (`dueEveryText`).
- Bandeau d'ouverture, carte créée « tous les N jours de travail » : « La date de « ‹titre› » (‹date›) est comptée en jours de travail (‹origine›). » Si la première date tombe un jour non travaillé : « … (‹origine›) : elle tombe un jour non travaillé. » Rien n'est déplacé.
- Compte qui ne lit pas les jours de la personne, et jours non lus : les deux phrases plus haut.
- Avance : « Échéance avancée au ‹date› (N jours de travail après la précédente, ‹origine›). » Rien ne change pour les autres cadences.
- Changement de la façon de compter : les phrases de la sous-partie « Changer la façon de compter d'une répétition existante » (refus du changement implicite, refus du serveur, compte qui ne lit pas les jours) et la phrase du mode en modification ordinaire. Fenêtre de confirmation [P] :
  - bouton et titre : « Changer la façon de compter… », « Changer la façon de compter » ; confirmer : « Changer à partir d’aujourd’hui » ; « Annuler » ;
  - carte, vers les jours de travail : « Les prochaines dates compteront en jours de travail (‹origine›), à partir de la dernière carte faite, le ‹L› : prochaine carte le ‹D0›. Les cartes déjà faites ne bougent pas. » ; point de départ à la première date (aucune carte faite, ou cartes faites avant elle) : « … à partir de la première date, le ‹date› : prochaine carte le ‹D0›. … » ; vers les jours du calendrier : « Les prochaines dates compteront en jours du calendrier, à partir de la dernière carte faite, le ‹L› : prochaine carte le ‹D0›. Les cartes déjà faites ne bougent pas. » ; si `D0` tombe un jour non travaillé (première date gardée) : « … : elle tombe un jour non travaillé. » ;
  - en semaines et en mois, juste après « prochaine carte le ‹D0› » : « , puis le ‹D1› » ; en mois, en plus : « : la carte reviendra le ‹j› de chaque mois » (RC1-2, RC2-5) ;
  - dates de l'ancienne façon (RC1-4, RC2-3) : « Ces dates n’ont pas donné de carte et ne seront plus proposées : ‹liste›. » (et « ‹n› plus anciennes », comme le bandeau), puis « Pour les créer d’abord, annulez : l’ouverture du tableau les crée ou les propose, une fois par lancement de l’application, si la répétition est en marche. » ; jours non lus : les deux phrases de « Jours de qui » ;
  - toujours, pour une carte (RC1-5) : « Si le bandeau du tableau propose encore « Créer aussi les cartes manquées » pour cette carte, utilisez-le d’abord : après le changement, ces dates ne seront plus créées. » ;
  - « Créer aussi les cartes manquées » après le changement : « Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (‹titre›). » ;
  - échéance : « La prochaine échéance comptera en jours de travail (‹origine›), à partir de l’échéance de cette carte, le ‹date›, qui ne bouge pas. » ou « … en jours du calendrier, à partir de l’échéance de cette carte, le ‹date›, qui ne bouge pas. » ;
  - ligne de la répétition après le changement : « Tous les 5 jours de travail, à partir du ‹D0› — … ».
- Aides : dans `REPEATS_HELP` (`automation-repeat-messages.ts:13`), « Les dates des répétitions restent comptées en jours du calendrier ; l’échéance « N jours après » compte les jours de travail. » est remplacé par « Une répétition « tous les N jours de travail » compte les jours de travail de la personne responsable de la carte créée (sinon ceux de l’équipe), chaque date N jours de travail après la précédente ; « tous les N jours, semaines ou mois » reste en jours du calendrier. « Changer la façon de compter » fait compter les prochaines dates autrement, à partir de la dernière carte faite : les cartes déjà faites ne bougent pas. L’échéance « N jours après » compte les jours de travail. » `DUE_HELP` reçoit : « Une échéance « tous les N jours de travail » compte les jours de travail de la personne responsable de la carte suivante (sinon ceux de l’équipe), N jours de travail après l’échéance précédente ; « tous les N jours, semaines ou mois » reste en jours du calendrier. « Changer la façon de compter » fait compter la prochaine échéance autrement, à partir de celle de la carte, qui ne bouge pas. »
- Origines : celles des boutons (« jours de ‹nom› », « jours du projet », « jours de l’équipe ») et, pour le départ, la formule de la partie 3.

**Ce qui ne change pas.** Les répétitions existantes, tant qu'on ne change pas leur façon de compter par le geste ; les cadences du calendrier ; la clé d'exécution ; `claim`, `finishRun` et la fusion au rejeu ; `dueOfOccurrence` (CAL-f) ; l'ordre des gestes de l'avance et de l'ouverture ; `createMissed`, sauf qu'il n'envoie plus une date d'avant la première date de la répétition relue ; les plafonds (10 cartes par ouverture, 30 répétitions par tableau, 10 manquées) ; aucune minuterie, rien quand l'application est fermée ; aucune lecture ajoutée au tableau de bord.

#### 2. Charge partagée d'un projet emprunté (D-183 (3))

- **Règle** : dans `portfolio.workload`, la charge d'un projet que ce poste tient par un prêt se calcule **avec les jours portés**, exactement comme son onglet « Charge », avec les mêmes calendriers que `finance.workload` (`readCalendars(db, { projectId })`). L'explication existante « Charge d’une cellule = somme des cellules affichées dans l’onglet « Charge » de chaque projet » devient vraie pour un projet emprunté ; elle ne l'était pas (I5).
- **Serveur** (`portfolio/service.ts:706-721`) : une lecture des calendriers communs (`readCalendars(db)`, inchangée). Pour chaque projet vu, `carriedStateOf(db, id)` (`workcal/read.ts:218-221`, quelques requêtes légères, `null` d'office en équipe). Selon la réponse : `'carried'` → `readCalendars(db, { projectId })` pour ce projet seul ; `'unreadable'` → ce projet en jours du calendrier (`null`) ; `null` → les calendriers communs. Jamais un calendrier de l'écran (contrat strict inchangé).
- **Noyau** (`core/portfolio/workload.ts`) [P] : `WorkloadProjectInput` gagne `carried?: WorkloadDaysInput | null`. Absent : les jours communs ; `null` : jours du calendrier pour ce projet ; sinon : les jours portés. Le champ ne sert qu'à `computeWorkloadDetailed` de ce projet (`:110`).
- **Capacité partagée et jours dits sous chaque nom** (confirmé par le propriétaire, D-184 QL-5, « Jours de mon espace » [D-184] : « la capacité d'une personne reste celle de l'espace ; seule la charge du projet emprunté prend les jours portés ; l'écran le dit ») : la capacité reste réduite avec les jours **de l'espace** (`daysOf(resource)`, `:148`). C'est une donnée du portefeuille de ce poste, pas du projet prêté. Les jours dits sous chaque nom (`days`, `:181`) restent ceux de l'espace, et l'écran le dit (R1-7) : D-183 (3) ne parle que du compte de la charge du projet.
- **Ce que dit l'écran** (texte du serveur dans les explications, aucun écran modifié) [P] :
  - « Projet emprunté « ‹nom› » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans son onglet « Charge » ; les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet. »
  - copie illisible : « Projet emprunté « ‹nom› » : les jours de travail portés par le prêt ne se lisent pas ; sa charge est répartie en jours du calendrier, jamais avec les jours de votre espace. »
- **Cas** :
  - après « Rendre » (copie gardée, F3D) : jours portés, comme l'onglet « Charge » (`heldByLend` vrai) ;
  - prêt d'avant la mise à jour : jours communs (limite de CAL-i) ;
  - reprise sans accord : jours propres ;
  - don définitif : aucune copie ;
  - chez celui qui a prêté : ses jours (inchangé).
- **Sans fuite** (D-60 (14), D-114, D-170, D-180) [LU] : un projet n'est tenu par un prêt qu'en espace individuel (tout `projectfile.*` refuse l'équipe ; `heldByLend` est faux en équipe). Hors équipe, il n'y a pas de lecteur partiel, et le filtre rend la réponse du module (`access/service.ts:1198`). La réponse ne porte toujours ni date ni motif.
- **`access/service.ts` n'est pas touché** [P] : en équipe, les calendriers par projet du module sont les calendriers communs, ceux du recalcul (`:1876-1882`). « Mêmes calendriers que le module » (D-170) reste donc vrai. Un essai sentinelle le fige : une copie restée en base après un passage en équipe ne change pas la réponse, ni pour l'administrateur ni pour un lecteur partiel.
- **Bornes** : une lecture commune par appel, une de plus par projet tenu par un prêt, un `carriedStateOf` par projet vu ; essai borné, sans mesure de temps.

#### 3. Mots du calendrier de départ (D-183 (4) ; aucun calcul ne change)

- **Une seule constante** [P] : `DEPARTURE_DAYS = 'lundi à vendredi hors fériés, jours de départ'`, dans un fichier neuf du noyau, `src/core/domain/workday-words.ts`, importée par chaque endroit qui nomme le départ. Un balayage d'essai interdit les anciennes formes dans `src` et `docs/guide`.
- **Endroits relevés** [RELEVÉ par `grep "jours de départ\|lundi à vendredi\|lundi au vendredi"` dans `src` et `docs/guide`, chaque ligne classée] :

| Endroit | Aujourd'hui | Après CAL-l |
|---|---|---|
| `src/core/domain/relay-text.ts:24` (échéance d'un prêt) | « En retard de 2 jours de travail (lundi à vendredi, jours de départ) » | « … (lundi à vendredi hors fériés, jours de départ) » |
| `src/core/finance/workload.ts:247-248` (`workloadDaysLabel` : onglet « Charge », charge partagée) | « lundi à vendredi (jours de départ) » | « lundi à vendredi hors fériés, jours de départ » |
| `src/core/finance/workload.ts:286` (`WORKLOAD_DAYS_TEXT`) | « …, sinon ceux de l’équipe, sinon lundi à vendredi ; … » | « …, sinon lundi à vendredi hors fériés, jours de départ ; … » [P] |
| `timeline-messages.ts:65` (`barOrigin`) | « lundi à vendredi (jours de départ) » | « lundi à vendredi hors fériés, jours de départ » |
| `timeline-messages.ts:56` (`daysSentence`) | « Jours non travaillés : lundi à vendredi (jours de départ) en tête et en colonnes ; … » | « Jours non travaillés : ceux de l’équipe (lundi à vendredi hors fériés, jours de départ) en tête et en colonnes ; … » [P] |
| `automation-run.ts:124` (`originOf` : boutons, cartes et échéance qui se répètent) | « jours de l’équipe » quand rien n'est réglé | « lundi à vendredi hors fériés, jours de départ » [P] |
| `automation-steps.ts:309` (`dueCountedNote`) | « Échéance comptée avec les ‹origine›. » | pour le départ seulement : « Échéance comptée en jours de travail (lundi à vendredi hors fériés, jours de départ). » ; les autres origines, mot pour mot [P] |
| guide 04 `:949`, origines du planning ; guide 07 `:64` | « lundi à vendredi (jours de départ) » | la formule |
| guide 04 `:949`, « sans réglage, l'équipe travaille du lundi au vendredi : le samedi et le dimanche sont donc grisés » | nom court du départ, sans les fériés | « sans réglage, l'équipe compte lundi à vendredi hors fériés, jours de départ : le samedi et le dimanche sont donc grisés » [P] (R2-4) |
| guide 06 `:53` | « sinon lundi à vendredi » | « sinon lundi à vendredi hors fériés, jours de départ » [P] |
| guide 13 `:278`, « Sans réglage, l’application compte du lundi au vendredi. » | nom court du départ ; les fériés sont dans une autre puce (`:289`) | « Sans réglage, l’application compte lundi à vendredi hors fériés, jours de départ. » ; la puce des fériés de métropole reste telle quelle (R1-6, R2-4) |

- Les phrases qui en dérivent changent d'elles-mêmes : `dueSaid`, `dueOffDays`, `dueLine` (« (lundi à vendredi hors fériés, jours de départ) »), les lignes d'aperçu des boutons (« a pour échéance le … (‹origine›) »).
- **Gardées**, chacune avec sa raison (confirmé par le propriétaire, D-184 QL-6, « Non, elles sont déjà claires » [D-184] : « seules les étiquettes courtes « lundi à vendredi, jours de départ » deviennent « lundi à vendredi hors fériés, jours de départ » ; les anciennes lignes du Journal restent telles qu'écrites ») :
  - phrases qui décrivent le réglage de départ en toutes lettres, fériés de métropole compris : `TEAM_DEFAULT_NOTE` (`workdays-messages.ts:23`), « Voir ce qui voyage » (`src/renderer/features/sharing/relay-messages.ts:170`, « (rien n’est réglé : fériés de métropole) », et `:200`). La formule y ferait perdre « de métropole » ;
  - textes d'un **rythme**, pas du calendrier : `rhythmText(null)` → « lundi au vendredi » (`src/renderer/features/workdays/team-rhythm-messages.ts:36`, liste « Rythme dans le temps », `:59`) et → « lundi à vendredi » (`relay-messages.ts:142`, « Rythme de base : … »). Un rythme ne compte jamais les fériés, qui sont un réglage à part ; y écrire « hors fériés » serait faux ;
  - résumés du Journal des jours de travail (`src/backend/modules/workcal/service.ts:159-183`, « rythme : lundi à vendredi ») : ce sont un rythme et une phrase du Journal, qui n'est jamais recalculé (Q3). Une forme neuve y ferait coexister deux formes ;
  - guide 05 `:91` (« pour deux semaines lundi à vendredi ») : un exemple de rythme ;
  - les commentaires du code ne sont pas des mots du produit.
- `people-workdays-messages.ts` ne nomme pas le départ [RELEVÉ] : seule `ONLY_RECORDED_NOTE` change, pour la transition.
- **Aucun calcul ne change** : un essai témoin compare, avant et après, les états, les nombres, les charges et les plages des mêmes cas ; seules les phrases diffèrent.
- Essais qui figent ces mots [RELEVÉ : 10 fichiers, 21 lignes pour « jours de départ », dont 4 de commentaire ou d'intitulé ; plus `cal-jours-equipe-ecran.test.ts:60` (guide 04 `:949`) ; plus les assertions « jours de l’équipe » des boutons et répétitions comptés avec le départ, relevées à l'étape 0] : liste au bloc, relevée au journal avant modification.

#### Phrases de transition : confiées au lot, en dernier point de l'étape 2 [P]

- **Pourquoi au lot et non à ORCH.** Il y a le précédent de CAL-f, qui les a écrites lui-même ; CAL-g à CAL-j les laissaient à ORCH parce que deux lots les touchaient à la fois. CAL-l est seul actif, et il écrit déjà les guides 04 et 13 pour la cadence. La phrase doit dire exactement ce qu'il livre, et ses essais la vérifient (e2e `cal-jours-equipe`). ORCH la relit à l'intégration. En cas d'intégration partielle (repli de « Lancement »), elles restent celles d'aujourd'hui et ORCH les relit.
- **Ce qui reste en jours du calendrier après CAL-l**, parmi ce que la transition annonçait : les répétitions réglées « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont les répétitions existantes tant qu'on ne change pas leur façon de compter (D-184 QL-3). S'y ajoute ce que Q3 garde : dates, filtres de période, préparation de réunion, durées de phase et formules publiées, durées de sécurité. « En attendant une décision » disparaît : D-183 et D-184 ont décidé.
- **Textes** [P], mot pour mot :
  - `TEAM_PHRASE` (`workdays-messages.ts:20-21`), recopiée en gras au guide 13 `:295` : « Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier. »
  - `ONLY_RECORDED_NOTE` (`people-workdays-messages.ts:12-13`) : « Pour l’instant, seules les règles d’échéance du tableau comptent ces jours, avec les rappels du projet, les rappels du tableau, les messages, les boutons d’échéance et les répétitions « tous les N jours de travail » (pour les cartes et les éléments dont vous êtes le responsable), la charge (dont vous êtes la ressource) et le planning (les barres dont vous êtes le responsable) : les autres alertes ne les utilisent pas, et les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois » restent comptées en jours du calendrier. »
  - Guide 13, « Limite actuelle » (`:263-266`) : on ajoute « les **répétitions « tous les N jours de travail »** » à ce qui compte. « Les répétitions « tous les N jours » restent comptées en jours du calendrier, en attendant une décision. » est remplacé par « Les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier. » Une phrase s'ajoute (R2-7, élargie pour D-184 QL-3) : « Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter d’une répétition : un poste resté sur une version ancienne refuse les fichiers de projet des postes à jour et ne rejoint pas l’équipe ; déjà membre, il ne voit ni cette répétition ni ce changement ; s’il modifie ou met en pause cette répétition, ou change le réglage de l’échéance qui se répète de la même carte, le point refuse ce réglage ; mais une carte qu’il crée à une date de l’ancienne façon de compter est gardée, une échéance qu’il fait avancer compte encore à l’ancienne façon, et s’il décoche puis recoche « Répéter l’échéance », l’échéance compte de nouveau à l’ancienne façon ; un point resté ancien refuse la répétition et le changement, qui restent alors sur le poste qui les a faits. » (RC1-9, RC2-2) [mots À VÉRIFIER, étape 0, point 11].
  - Guide 04 `:845`, « Limites actuelles » (R1-4) : tout le passage, de « ; les autres nombres ne les comptent pas encore : » jusqu'à « en attendant une décision. », est remplacé par : « ; les répétitions réglées « tous les N jours de travail » comptent aussi ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent en jours du calendrier. » Dans la même phrase, « la charge, le planning et les écarts des références comptent aussi ces jours » est gardé. (La clause « Projet emprunté » de la charge partagée est écrite en partie 2, étape 2 (c).)
  - Commentaire de tête de `WorkDaysPage.tsx:1-7` et commentaire de `TEAM_PHRASE` (`workdays-messages.ts:16-19`) : mis d'accord.

#### Hors du lot : ORCH à l'intégration

- `docs/CONTRACTS.md` : l'unité `'workday'` ; le contrôle de la cadence par le serveur et l'exception de frontière ; le changement de la façon de compter (champs `modeChangeOn` et `modeChange`, changement explicite contrôlé sans calendrier, changement implicite refusé, à l'origine et au point ; R-ANCIEN) ; la barrière de version `automations.0004` ; le champ `carried` de la charge partagée et l'exception étendue ; la constante des mots.
- L'inventaire de la fiche, `docs/STATUS.md`, le registre (`CAL.cadence-jours`, `CAL.charge-jours`), le bilan du chantier (« Ce qui reste en jours du calendrier »), `docs/DECISIONS.md`.

#### Points à dire au propriétaire avec la livraison (non bloquants ; propositions réversibles)

Ce qui est confirmé par D-184 est rappelé tel quel ; seul ce qui est marqué [P] est une proposition.

- (a) Une répétition « tous les N jours de travail » compte avec les jours de la personne responsable de la carte créée, sinon avec ceux de l'équipe ; pour un projet emprunté, avec les jours portés par le prêt (confirmé, D-184 QL-1). [P] : la personne est celle du modèle, ou de la carte pour une échéance qui se répète, sinon la valeur par défaut du champ « Responsable » ; une demi-journée compte 1.
- (b) Chaque date vient N jours de travail **après la dernière carte faite** ; rien du passé ne change, fermeture ponctuelle ou récurrente (confirmé, D-184 QL-2 ; votre exemple est un essai : 17 août, ou 18 août avec une fermeture récurrente du mercredi).
- (c) La première date choisie est gardée telle quelle, même un jour non travaillé, et l'écran le dit.
- (d) La façon de compter se choisit à la création ; on peut la changer ensuite par « Changer la façon de compter… », à partir d'aujourd'hui (confirmé, D-184 QL-3). [P] :
  - carte qui se répète : la prochaine date est la première de la nouvelle façon, comptée depuis la dernière carte faite (ou depuis la date « à partir du », si elle a été reportée après la dernière carte faite), qui n'est pas avant aujourd'hui ; elle devient la date « à partir du » de la répétition ;
  - en semaines et en mois, le jour de la semaine ou du mois devient celui de cette prochaine date (après un février raccourci, le 28 pour toujours) ; la fenêtre le montre avec la date d'après ; le geste ne s'annule pas, et le geste inverse ne rend pas l'ancien jour ; « Modifier » permet ensuite de régler un autre jour par la date « à partir du » ;
  - les dates de l'ancienne façon qui n'ont pas donné de carte depuis la dernière carte faite ne sont plus proposées après le changement : la fenêtre les liste avant, et dit qu'elles se créent à une ouverture du tableau si l'on annule ; les dates encore proposées par le bandeau du tableau ne se créent plus après le changement, et le bandeau le dit ;
  - échéance qui se répète : l'échéance de la carte ne bouge pas ; la prochaine avance compte avec la nouvelle façon depuis elle ;
  - un compte qui ne lit pas les jours de la personne ne peut pas faire passer une carte qui se répète en jours de travail (il ne peut pas en dire la prochaine date), et l'écran le dit ; il peut la faire passer en jours du calendrier, sans voir la liste des dates de l'ancienne façon ; il peut changer une échéance qui se répète, mais elle n'avancera pas depuis son compte en jours de travail ;
  - le serveur refuse tout changement qui ne vient pas du geste (poste ancien, poste en retard), avec une phrase qui dit que la façon de compter a été changée sur un autre poste, et contrôle le geste sans recompter la date avec les jours de la personne : jamais avant aujourd'hui, toujours après la dernière carte faite ; le recompte ouvrirait une sonde sur les jours à venir d'une personne, et le même droit permet déjà de recréer une répétition avec n'importe quelle première date ;
  - le Journal note chaque changement, sans date ; si deux postes travaillent en même temps, une carte faite ailleurs le même jour fait refuser le changement, et une carte faite un jour antérieur est gardée, la suite partant alors de la prochaine date choisie ; pour une échéance, une avance faite ailleurs avant le changement le fait refuser, et une avance faite ailleurs par un poste qui ne l'a pas encore reçu compte encore à l'ancienne façon.
  - Le bouton est sur la ligne de la carte qui se répète (hors de la fenêtre « Modifier »), absent sans le droit d'écrire ; la section « Échéance qui se répète » propose la cadence avant la case.
- (e) Un compte qui ne lit pas les jours de la personne ne crée pas la carte qui se répète et le dit ; un compte qui lit ces jours la crée (confirmé, D-184 QL-4). Pour la carte d'une autre personne, l'échéance qui se répète de ce compte n'avance pas, et il le dit. [À DIRE] Il reste qu'un client modifié, qui a le droit de réclamer une carte, peut apprendre, refus par refus, si un jour passé est une date de la cadence de la personne : c'est la même famille que la limite (h), que le propriétaire a gardée. **[Corrigé par D-186]** : un jour passé ou l'un des deux jours suivants.
- (f) Deux postes qui n'ont pas encore reçu le même changement de jours peuvent créer chacun une carte, à deux dates voisines ; « Annuler » range celle de trop.
- (g) Il faut mettre à jour tous les postes **et le point de synchronisation** avant de régler une répétition « tous les N jours de travail » ou d'en changer la façon de compter. La mise à jour pose une barrière de version : un poste ancien refuse les fichiers de projet des postes à jour et ne rejoint plus l'équipe, et un prêt ouvert pendant la mise à jour demande les deux postes à jour avant le retour. Un poste déjà membre resté ancien ne voit ni ces répétitions ni ces changements ; ses modifications et mises en pause de la même répétition, et ses réglages de l'échéance en service, sont refusés au point ; **[Corrigé par D-186]** tant qu'ils portent l'autre façon de compter que celle du point (un geste suivant qui y revient les fait accepter, R7) ; un changement de la façon de compter refusé par le point est retiré du poste de son auteur par un réalignement (R1) ; mais une carte qu'il crée à une date de l'ancienne façon est gardée, une échéance qu'il fait avancer compte encore à l'ancienne façon, et « Ne plus répéter » puis « Répéter l'échéance » remet l'échéance dans l'ancienne façon (le Journal note une mise de côté puis un réglage) ; un point resté ancien refuse les deux.
- (h) Échéance qui se répète : le début garde son écart en jours du calendrier avec l'échéance ; il peut tomber un jour non travaillé. [P]
- (i) Charge partagée : un projet emprunté compte sa charge avec les jours portés, comme son onglet « Charge » ; la capacité partagée et les jours dits sous chaque nom restent ceux de votre espace, et l'écran le dit (confirmé, D-183 (3) et D-184 QL-5). [P] : copie illisible, ce projet est compté en jours du calendrier, et l'écran le dit ; prêt fait avant la mise à jour de CAL-i, jours de votre espace.
- (j) Mots : « lundi à vendredi hors fériés, jours de départ » remplace les noms courts du départ (prêt, charge, planning, boutons et répétitions, phrase d'aide de la charge, guides 04, 06, 07 et 13) ; sont gardés les phrases qui décrivent le réglage en toutes lettres (« du lundi au vendredi, avec les jours fériés de métropole »), les textes d'un rythme (« Rythme dans le temps », « Rythme de base ») et le Journal (confirmé, D-183 (4) et D-184 QL-6). [P] : les boutons et répétitions disaient « jours de l’équipe » quand rien n'était réglé ; ils disent désormais la formule.
- (k) Transition : après CAL-l, restent en jours du calendrier les répétitions réglées « tous les N jours, semaines ou mois », dont les existantes tant qu'on ne change pas leur façon de compter, avec ce que Q3 garde. « En attendant une décision » est retiré des écrans et des guides.

#### Réponses du propriétaire suivies (D-184) ; aucune question ouverte

Les questions QL-1 à QL-6 de la v2 sont tranchées par D-184 et retirées. Où chacune s'applique :
- QL-1 (« Responsable, sinon l'équipe ») : partie 1, « Jours de qui », et le geste de changement vers les jours de travail ;
- QL-2 (rien du passé ne change ; la série continue depuis la dernière carte faite) : partie 1, « Suite des dates » ; essais 1.5, 1.18, 2.6 ;
- QL-3 (« Oui, à partir d'aujourd'hui ») : partie 1, « La façon de compter se choisit à la création… » et « Changer la façon de compter d'une répétition existante » ; essais 1.19 à 1.21, 2.3, 2.4, 2.19 à 2.27, 3.10 à 3.14, e2e ;
- QL-4 (« Il ne la crée pas, il le dit ») : partie 1, « Compte qui ne lit pas les jours de la personne » ; essais 2.11, 3.5 ; L5 ;
- QL-5 (« Jours de mon espace ») : partie 2, « Capacité partagée et jours dits sous chaque nom » ; essais 4.4, 4.5, 5.1 ;
- QL-6 (« Non, elles sont déjà claires ») : partie 3, « Gardées » ; essai 6.5.

---

#### Relecture du lancement (D-185)

**Première relecture (v1 → v2, à `577ac28d`), reprise telle quelle.** Les mentions de QL-1 à QL-6 qui y figurent datent de la v2 : D-184 les a tranchées ; celles du « mode figé » sont remplacées par le geste de D-184 QL-3 (révision ci-dessous). Deux relecteurs, quinze défauts : huit pour le premier (R1-1 à R1-8), sept pour le second (R2-1 à R2-7). R2-1 double R1-3, R2-2 recoupe R1-5 et R2-4 recoupe R1-6. Chaque défaut a été revérifié dans le code de `577ac28d` avant correction. Treize sont retenus tels quels, R1-2 est retenu avec l'option 1 complétée, et R2-6 est retenu en partie ; aucun n'est écarté en entier.

- **R1-1 (haute) Compte limité : carte proposée, datée et listée avec les jours de l'équipe** — **retenu.** Vérifié : `dueDaysFrom` rend `ok: false` pour la carte de Claire (`automation-run.ts:139`) ; les manquées sont rendues même sans carte créée (`automation-open.ts:236-237`) et `createMissed` crée les dates du bandeau (`:262-273`) ; avec Claire absente le mardi 04, l'équipe donne 03, 05, 07, 11 et Claire 03, 06, 10, 12 ; D-112 P7 (guide 04 `:810`). Correction : un compte qui ne lit pas les jours de la personne ne calcule ni ne réclame aucune date de cette répétition et ne liste aucune manquée ; la phrase est dite par le plan (`notApplicable`) ; le contrôle du serveur reste pour tous ; QL-4, point (e) et L5 citent la sonde par refus et la limite (h) de D-183 (2) ; essais 2.11 et 3.5 complétés (aucun `beginRun`, aucune manquée, jamais « jours de l’équipe » pour une carte de Claire, Claire la crée ensuite).
- **R1-2 (moyenne) Poste ancien : réécriture silencieuse d'une échéance « jours de travail »** — **retenu, option 1 choisie et complétée ; une mention du correctif écartée.** Vérifié : `setDueRepeat` réécrit `existing` sans condition, rejeu compris (`service.ts:349-379`) ; `toRepeat` ne rend pas une série illisible (`:220-223`) ; la case reste cochable (`DueRepeatSection.tsx:66-70`) ; un fichier est jugé sur la liste des migrations (`verify.ts:90-101`) ; `replayed` est vrai au point (`session.ts:254-258`). Correction : barrière de version `automations.0004_barriere_jours_travail` (index seul, précédent `connectors.0006`, K1), qui arrête le cas du fichier et les nouveaux membres ; mode figé contrôlé à l'origine **et au point** (règle `decides`), qui arrête l'opération d'un membre resté ancien ; essais 2.17 et 2.18 ; `migrations-frozen` et `t11-migration` (`:31`, `:32`, `:69`, relevés aussi) au bloc. **Écarté** : « f1a-sans-migration relevé » — il ne lit que les migrations du module `projectfile` (`:28-33`) et reste inchangé.
- **R1-3 (basse) Échéance qui se répète : jours de la carte cochée au lieu de la carte créée** — **retenu.** Vérifié : copie `{ ...item.fields }` (`automation-due.ts:114`) ; un champ vidé efface sa clé (`fields.ts:95`) et `items.create` remet la valeur par défaut (`fields.ts:102-107`, `item-decisions.ts:60`) ; `dueOffNote` juge la carte créée (`automation-due-messages.ts:57-69`). Correction : `templateAssigneeOf(def, item.typeKey, item.fields)` ; cas ajoutés en 2.13 et 3.9 (responsable vidé, valeur par défaut Claire).
- **R1-4 (basse) Guide 04 `:845` : remplacement qui laisse une phrase contradictoire** — **retenu.** Vérifié : `:845` ; `cal-jours-equipe-ecran.test.ts:62` et `:66-68`, `guide-cal-pret-jours.test.ts:34-36`. Correction : le passage entier, de « ; les autres nombres ne les comptent pas encore : » jusqu'à « en attendant une décision. », est remplacé par la phrase écrite mot pour mot ; 7.2 vérifie que « ne les comptent pas encore » a disparu.
- **R1-5 (basse) Liste fermée incomplète : `REPEATS_HELP`, `makeMissed`, imports** — **retenu.** Vérifié : `cal-gestes-ecrans.test.ts:117-119` ; `use-open-repeats.ts:202` ; `automation-steps.ts:9-11` et `automation-run.ts:12-20` (imports). Correction : `:117-119` au bloc (entrée unique du fichier) et à l'étape 0, point 8 ; « dans `makeMissed`, la même lecture des jours (`:202`) » ; « et l'import de la constante » pour `automation-steps.ts`, « et son import » pour `automation-run.ts` et `automation-due.ts`.
- **R1-6 (basse) Guide 13 `:278` gardé à tort** — **retenu.** Vérifié : `:278` ne dit pas les fériés, la puce des fériés est à `:289`. Correction : la formule s'applique (« Sans réglage, l’application compte lundi à vendredi hors fériés, jours de départ. ») ; ajout au bloc du guide 13 (en (a)) et aux essais 6.3 et 6.6 ; la justification « Gardées » est corrigée.
- **R1-7 (basse) Portefeuille : jours de l'espace dits sous la ressource** — **retenu.** Vérifié : `days: resourceDays.days`, avec les calendriers communs (`core/portfolio/workload.ts:148`, `:181`) ; guide 07 `:63-64`. Correction : la phrase des explications dit « les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet » ; même précision au guide 07 ; assertions en 4.4, 4.5, 4.6 et 5.1.
- **R1-8 (basse) Règle du contrôle du serveur ambiguë** — **retenu.** Vérifié : la v1 (« doit être un jour de travail … ou la première date s'il n'y en a aucune ») contredit les essais 1.6 et 1.9. Correction : règle réécrite (« la première date, ou k × N jours de travail (k ≥ 1) après la date de référence ; référence = la plus récente date faite avant elle et pas avant la première date, sinon la première date ») ; 1.9 et 2.7 réécrits.
- **R2-1 (haute) Échéance qui se répète : personne de la carte cochée** — **retenu**, doublon de R1-3, même correction. Le montage de `cal-echeance-repetee-jours.test.ts:25-53` est repris en 2.13.
- **R2-2 (moyenne) Assertion `REPEATS_HELP` rendue fausse sans être relevée** — **retenu**, doublon de R1-5 pour ce point. Les entrées de `cal-gestes-ecrans.test.ts` sont fusionnées en une seule liste « uniquement » : origine du départ (`:46`, `:58`, `:64`, `:183`), `:117-119`, `:120-132`.
- **R2-3 (moyenne) Guide 04 `:812` : dernière phrase ni nommée ni essayée** — **retenu.** Vérifié : « … pour les répétitions déjà créées comme pour les nouvelles » (`:812`). Correction : phrase nommée au bloc (en (j)) et remplacée ; 7.1 vérifie qu'elle a disparu.
- **R2-4 (moyenne) Mots : relevé incomplet, raison fausse pour le guide 13 `:278`** — **retenu.** Vérifié : `team-rhythm-messages.ts:36` (« lundi au vendredi », `:59`), `relay-messages.ts:142`, `workcal/service.ts:159-183`, guide 04 `:949` (« sans réglage, l'équipe travaille du lundi au vendredi », figé par `cal-jours-equipe-ecran.test.ts:60`), guide 05 `:91`. Correction : chaque endroit est classé. Changés : guide 04 `:949` (deux passages) et guide 13 `:278`. Gardés, avec leur raison : textes d'un rythme, Journal (Q3), exemple de rythme. Essais 6.3, 6.5 et 6.6 ; QL-6 élargie.
- **R2-5 (basse) Le repli d'intégration partielle ne tient pas** — **retenu.** Vérifié : dans la v1, les guides n'étaient qu'en (i) ; `guide-cal-pret-jours.test.ts:31-33` ; guide 16 `:173-174`. Correction : chaque partie porte ses passages de guide et ses essais. L'ordre devient mots, charge, cadence, transition, ce qui permet d'intégrer (a) seul, ou (a) à (c). Les essais des guides sont séparés par partie (6.6, 4.6, guide-cal-cadence) ; la cadence ne s'intègre jamais en partie.
- **R2-6 (basse) Liste fermée trop étroite** — **retenu en partie.** Vérifié : `use-automations.ts:135`, `:140`, `:249`, `:256` ; imports de la constante. (1) et (2) sont retenus : imports et quatre lignes au bloc. (3) est **sans objet** après R1-1 : la phrase du compte qui ne lit pas les jours vient du plan (`planOpenings`), et non d'un refus de `automation.beginRun`, qui n'est plus appelé pour cette répétition.
- **R2-7 (basse) Version ancienne : le point de synchronisation oublié** — **retenu.** Vérifié : le rejeu revalide par le schéma strict (`dispatcher.ts:273-283`) ; le refus du point est définitif sauf erreur interne (`authority.ts:812-836`). Correction : « tous les postes et le point de synchronisation » au guide 13, en L4 et au point (g) ; étape 0, point 11 : relire ce que devient chez l'auteur une opération refusée par le point (précédent K1), et ce que fait un poste sans la migration devant la copie servie.

**Révision v2 → v3, pour D-184 (à `ad65bfc5`).** Faite par ORCH en lecture seule ; aucun essai, aucun build. Chaque point renvoie à la partie modifiée.
- **V3-1, réponses confirmées (QL-1, QL-2, QL-4, QL-5, QL-6).** La v2 les suivait déjà ; elles passent de [P] ou de « question » à « confirmé par le propriétaire, D-184 », mot pour mot (« Sources », « Jours de qui », « Suite des dates », « Compte qui ne lit pas les jours de la personne », partie 2 « Capacité partagée », partie 3 « Gardées », points (a), (b), (e), (i), (j)). La section « Questions au propriétaire » est retirée et remplacée par « Réponses du propriétaire suivies (D-184) ; aucune question ouverte ». QL-2 : l'exemple du propriétaire devient l'essai 1.18 et un cas de 2.6 (fermeture ponctuelle : 17 août ; fermeture récurrente : 18 août). QL-4 : la Demande L2 de la v2 (calcul par le serveur pour un compte limité) n'a plus d'objet ; le numéro L2 porte une information neuve (course du changement).
- **V3-2, QL-3 change la v2.** Le « mode figé à la création » (v2 : refus de toute unité de l'autre mode, « mettez-la de côté et créez-en une autre ») est remplacé par :
  - un geste visible, « Changer la façon de compter… », pour la carte qui se répète et pour l'échéance qui se répète, avec le droit d'écrire la répétition (droits d'aujourd'hui, aucune entrée de catalogue) ;
  - « à partir d'aujourd'hui » : carte, prochaine date `D0` = première date de la nouvelle façon comptée depuis la dernière carte faite et pas avant aujourd'hui, écrite comme première date ; échéance, rien n'est calculé au geste, l'échéance de la carte ne bouge pas et la prochaine avance compte avec la nouvelle façon depuis elle ; rien du passé ne bouge (lignes d'exécution, cartes, Journal) ;
  - les dates de l'ancienne façon qui n'avaient pas donné de carte ne sont plus proposées ; la fenêtre les liste avant [P, À DIRE] ;
  - contrat : deux champs facultatifs, `modeChangeOn` (date) et `modeChange: true` [P, noms] ; serveur : changement explicite accepté à l'origine et au point après `judgeModeChange` (sans calendrier, raisons écrites : pas de sonde sur les jours à venir, pas de refus quand les jours ont changé ailleurs, même droit que recréer), changement implicite toujours refusé, à l'origine et au point ; rejeu reçu appliqué tel quel ;
  - Journal : résumés neufs sous les types existants, sans date [P] ;
  - la barrière de version `automations.0004` et R-ANCIEN restent ; L4, le guide 13 et le point (g) disent en plus qu'un poste ancien ne voit pas le changement, que ses réglages sont refusés au point, et qu'une carte qu'il crée à une date de l'ancienne façon est gardée.
- **V3-3, essais du geste, rouges d'abord.** Noyau : 1.18 à 1.21. Serveur : 2.3 et 2.4 réécrits (implicite refusé), 2.19 à 2.26 neufs (explicite carte et échéance, implicite et rejeu reçu, gardes, droit, deux postes et courses, poste ancien et récepteur à contrat ancien). Écran : 3.10 à 3.13. E2e `cal-cadence-jours` : deux cas neufs (carte : jours de travail → jours du calendrier ; échéance : jours du calendrier → jours de travail). Rejoués : `journal-csv-libelles`, `recovery-fields-inventory`, `b2-champs-deux-postes`.
- **V3-4, liste fermée, ordre et estimation.** Fichier neuf `src/renderer/features/projects/views/automation-mode-change.ts` ; entrées élargies : `automation-repeat.ts`, `contracts/api/automations.ts`, `automations/service.ts`, `AutomationRepeatsPanel.tsx`, `DueRepeatSection.tsx`, `use-automations.ts` (`:248-260`), `automation-repeat-messages.ts`, `automation-due-messages.ts`, guides 04 et 13 ; non attribués ajoutés : `action-labels.ts`, `journal-csv-libelles.test.ts`, `b2-champs-deux-postes.test.ts`, `components/ui`. Étape 2 : le geste est le point (j), après l'ouverture et l'avance ; les guides de la cadence passent en (k), la transition en (l), le journal en (m) ; la cadence ne s'intègre jamais sans le geste. Estimation : 45 à 79 $ [H] (v2 : 36 à 62 $).
- **V3-5, lancement.** Sous D-185 (D-184 est l'inscription des réponses), sur une tête qui contient `577ac28d` et `ad65bfc5` ; numéros de ligne de la fiche décalés de 10 après `:46` (inventaire `:346-363`, « Fichiers prévus » `:2769`, F2 `:3209`, I5 `:3237`, D-164 `:432-450`).

**Relecture adverse ciblée de la révision QL-3 (v3 → version finale, à `ad65bfc5`)** (D-184, « Suite »). Faite par ORCH en lecture seule ; aucun essai, aucun build. Deux relecteurs, dix-neuf défauts : neuf pour le premier (RC1-1 à RC1-9), dix pour le second (RC2-1 à RC2-10). RC2-1 double RC1-6 ; RC2-3 recoupe RC1-4 et RC1-5 ; RC2-4 double RC1-3 ; RC2-5 double RC1-2 ; RC2-2 recoupe RC1-8 et RC1-9. Chaque défaut a été revérifié dans le code de `ad65bfc5` avant correction. Tous sont retenus ; six le sont avec une partie écartée ou un correctif autre (RC1-2, RC1-5, RC1-6 et RC2-1, RC1-8, RC2-3, RC2-8). Aucun n'est écarté en entier.

- **RC1-1 (moyenne) Passage de « jours de travail » à « jours du calendrier » : liste des dates de l'ancienne façon incalculable, vide sans le dire** — **retenu.** Vérifié : `planOpening` ne connaît que la cadence du calendrier (`automation-repeat.ts:33-35`, `:75-93`), et 1.12 lui fait rendre « rien à faire » pour `'workday'` ; la v3 interdisait toute lecture des jours dans ce sens (`:122`, 3.11). Correction : ancienne règle en jours de travail, liste par le plan enchaîné avec les jours lus par `loadDueDays` (même personne qu'à l'ouverture) ; jours non lus, aucune liste et une phrase ; le geste reste proposé. « Jours de qui » du geste, 1.20 (cas « jours de travail → semaines » : 05 et 07) et 3.11 (une lecture, compte limité sans liste) corrigés.
- **RC1-2 (moyenne) Passage en mois : une fin de mois raccourcie fixe pour toujours un jour plus petit** — **retenu ; une affirmation et l'autre possibilité écartées.** Vérifié : `sequenceOf` tire le jour du mois de la première date (`automation-repeat.ts:34`) ; `D0` = 28/02/2027 donne ensuite le 28/03. Correction : la fenêtre ajoute, en semaines et en mois, la date d'après et, en mois, le jour gardé ; 1.19 fige 2027-03-28 et 2027-04-28 ; point (d) [À DIRE] : le geste ne s'annule pas, le geste inverse ne rend pas l'ancien jour. **Écarté** : « rien ne permet de revenir au 31 » — « Modifier » règle « À partir du » dans le même mode, sans contrôle de date (`service.ts:436-439`) ; avec une première date au 31/01/2027, la carte suivante est le 28/02, puis le 31/03 (`planOpening`, `:83-86`). **Écartée** aussi : prendre pour `D0` la première date ni passée ni raccourcie, qui sauterait la carte de février.
- **RC1-3 (moyenne) Le geste ignore une première date reportée après la dernière carte faite** — **retenu.** Vérifié : `lastOn` = `MAX(occurrence_on)` (`service.ts:215`) ; une modification ordinaire réécrit `first_on` librement (`:436-439`) ; `planOpening` ignore une date faite avant la première date (`:85`). Correction : point de départ = dernière carte faite si elle n'est pas avant la première date, sinon la première date ; phrase « à partir de la première date » ; 1.19 (première date reportée au 31 → 31 ; deux gestes de suite) et 3.10.
- **RC1-4 (basse) La liste peut contenir `D0` et dit « passées » pour aujourd'hui** — **retenu.** Vérifié : `planOpening` rend `due` = la plus récente date au plus aujourd'hui (`:92`) ; dans le cas 4 de 1.19, `due` = 31 = `D0`. Correction : liste strictement avant `D0` ; phrase sans « passées » ; 1.20 (changement le 31 : 17 et 24).
- **RC1-5 (basse) Après le geste, « Créer aussi les cartes manquées » propose encore les dates de l'ancienne façon** — **retenu ; phrase proposée corrigée.** Vérifié : `createMissed` relit la répétition mais envoie les dates du bandeau (`automation-open.ts:243-275`) ; le serveur les refuse (avant la première date, `isOccurrenceOf`, `automation-repeat.ts:59`) ; l'ouverture n'a lieu qu'une fois par projet et par lancement (`use-open-repeats.ts:21-22`, `:157-160`). Correction : `createMissed` n'envoie aucune date d'avant la première date relue et dit « Pas créées : … » par `notApplicable`, sans toucher à `use-open-repeats.ts` ; essais 3.14 et e2e. **Corrigé** dans la proposition : les dates listées par la fenêtre sont après la dernière carte faite, donc jamais celles du bandeau (avant elle, une fois la carte la plus récente créée, `automation-repeat.ts:83-86`) ; la fenêtre dit donc deux choses : les dates listées se créent à une ouverture du tableau si l'on annule ; celles du bandeau se créent d'abord par son bouton.
- **RC1-6 (basse) et RC2-1 (moyenne) Fenêtre « Modifier » restée ouverte après le geste : « Enregistrer » renvoie l'ancienne unité** — **retenus, correctif autre.** Vérifié : `RepeatEditor` prend son état une fois sur `initial` et `onSave` renvoie `editor.initial` (`AutomationRepeatsPanel.tsx:35-41`, `:213-218`). Correction : le bouton du geste est **sur la ligne** de la répétition, comme « Mettre en pause », et envoie les valeurs de la ligne relue ; la fenêtre « Modifier », modale, ne coexiste jamais avec lui ; la fenêtre du geste se ferme à l'acceptation, et le focus revient au bouton de la ligne. Cette place répond aussi au point [À VÉRIFIER] des fenêtres imbriquées : les dialogues s'empilent (UI-03, `ui.tsx:115-127`), et la section est déjà dans « Automatisations » (`AutomationsDialog.tsx:299`). 3.10 et l'e2e (attendre la fermeture de la fenêtre du geste) mis à jour.
- **RC1-7 (basse) Échéance, deux postes : une avance faite ailleurs fait dire « Cochez d’abord… »** — **retenu.** Vérifié : `setDueRepeat` cherche la série par `target_card` (`service.ts:349-352`) ; `advanceSeries` la déplace vers la carte suivante (`:626`) ; `automation_due_occurrences` a `card` et `undone` (`migrations.ts:92-104`). Correction : refus « L’échéance de cette carte a avancé entre-temps… » quand une avance non annulée part de la carte ; rien n'est écrit, aucune série neuve ; 1.21, 2.27, 3.13, L2.
- **RC1-8 (basse) Le refus du changement implicite parle d'un geste que l'auteur n'a pas fait** — **retenu, sauf la phrase gardée à l'origine.** Correction : phrases « … a été changée sur un autre poste … » (carte) et « … a été réglée ou changée sur un autre poste … » (échéance), qui disent quoi faire ; 2.25 (course 1). **Écarté** : garder l'ancienne phrase à l'origine — une fenêtre restée ouverte pendant la réception d'un changement envoie à l'origine une opération implicite qui n'est pas forgée (l'état de la section se recharge sur les avis, `use-automations.ts:149-159`, mais pas l'état de `RepeatEditor`) ; une seule phrase sert aux deux.
- **RC1-9 (basse) Poste ancien : « Ne plus répéter » puis « Répéter l’échéance » remet l'ancienne façon ; son avance aussi** — **retenu.** Vérifié : `rule: null` met de côté sans condition (`service.ts:353-358`), puis la série mise de côté est réécrite (`:375-379`) ; `beginDueRun` et `finishRun` ne contrôlent rien au rejeu (`:492-541`). Correction : constats écrits dans « Poste ou point restés sur une version ancienne », L4, point (g) et la phrase du guide 13 ; essai 2.27.
- **RC2-2 (moyenne) Échéance après le geste : poste ancien ou en retard, courses entre postes ni décrites ni essayées** — **retenu.** Mêmes vérifications que RC1-9 ; double création hors ligne : la seconde arrive au point sur une série en service de l'autre mode. Correction : essai 2.27 (changement reçu ; pause refusée ; avance à l'ancienne façon acceptée, constat ; décocher et recocher, constat ; double création, phrase ; avance reçue avant le geste) ; 2.26 reçoit le récepteur à contrat ancien pour `automation.setDueRepeat` avec `modeChange` ; L2, L4, (d), (g) et guide 13 corrigés ; phrase propre au refus d'une création concurrente (« réglée ou changée »).
- **RC2-3 (basse) La liste peut contenir `D0` ; la fenêtre n'offre aucun moyen de créer ces dates** — **retenu**, avec RC1-4 et RC1-5. Le chemin proposé (« annuler, reprendre la répétition ou rouvrir l'application, puis « Créer aussi les cartes manquées » ») est juste pour les dates listées ; **précisé** : il ne vaut pas pour les dates du bandeau, d'avant la dernière carte faite, que l'ouverture ne repropose jamais.
- **RC2-4 (basse) Prochaine date comptée depuis une carte faite avant la première date** — **retenu**, doublon de RC1-3.
- **RC2-5 (basse) Passage aux mois : un 29, 30 ou 31 devient un 28 pour toujours** — **retenu**, doublon de RC1-2.
- **RC2-6 (basse) « Grisé sans le droit d'écrire » impossible** — **retenu.** Vérifié : `canEdit` (`AutomationRepeatsPanel.tsx:144`, `:170-181`) et `canSet &&` (`DueRepeatSection.tsx:41`, `:85-106`). Correction : « absent sans le droit d'écrire, comme « Modifier » et « Mettre en pause » » ; 3.10 et 3.12.
- **RC2-7 (basse) Ordre de l'étape 2** — **retenu.** Vérifié : le premier tiret de 2.25 passe par l'ouverture de l'écran, faite en (i), comme 2.12. Correction : ce tiret est vert en (i) ; le troisième tiret de 2.26 est jugé au serveur (17 refusé, 18 accepté), vert en (g) ; 2.27 est écrit par appels directs, vert en (g).
- **RC2-8 (basse) E2e de la page Journal : « sans date » échoue sur la ligne** — **retenu ; « égale au résumé » corrigé.** Vérifié : la ligne porte l'horodatage (`JournalPage.tsx:301`) ; le sujet d'un événement `board` est son résumé (`backup/audit.ts:62`, `:256`), précédé dans la même cellule du genre de l'élément (`JournalPage.tsx:304-306`). Correction : la cellule du sujet **contient** le résumé et ne contient ni ‹J+2› ni « à partir du » ; horodatage et colonne de l'action hors de l'assertion.
- **RC2-9 (basse) Estimation : la somme des postes ne donne pas le total** — **retenu.** Vérifié : 44 à 78 $ pour 45 à 79 $ annoncés (v2 : 35 à 61 $ pour 36 à 62 $). Correction : 46 à 81 $, somme des postes, le geste passant à 11 à 20 $ avec les corrections de cette relecture ; « trois fonctions pures ».
- **RC2-10 (basse) Liste fermée : `DueRepeatSection.tsx` sans la lecture des jours de sa confirmation ; chemin de `ui`** — **retenu.** Vérifié : `loadDueDays` (`use-automations.ts:77-87`), `ui.me` et `ui.today` (`:119`, `:122`) ; `src/renderer/components/ui.tsx`. Correction : entrée de `DueRepeatSection.tsx` élargie (`loadDueDays`, `templateAssigneeOf`) ; chemin corrigé dans les non attribués, avec `AutomationsDialog.tsx`.

**Effets sur le reste de la fiche** : partie 1 (« Poste ou point restés sur une version ancienne », « Changement implicite », « Changer la façon de compter d'une répétition existante », « Visible et journalisé », « Rejeu entre deux postes et course », « Ce que dit l'écran », « Ce qui ne change pas ») ; phrase du guide 13 ; points (d) et (g) ; essais 1.19 à 1.21, 2.25 à 2.27, 3.10 à 3.14, e2e `cal-cadence-jours` ; étape 0, points 6 et 11 ; étape 2, (g), (i), (j) ; estimation ; bloc (`automations/service.ts`, `AutomationRepeatsPanel.tsx`, `DueRepeatSection.tsx`, `automation-mode-change.ts`, `automation-repeat-messages.ts`, `automation-open.ts`, non attribués) ; L2 et L4. Aucune question n'est ajoutée au propriétaire : ce qui n'est pas tranché par D-184 reste [P] et [À DIRE].

## Mission

### Étape 0, commune à chaque lot (aucun code, une ligne de journal par point)

1. `git fetch --all --prune`, `git rev-parse HEAD` (cite le SHA), `git log --oneline -30`.
2. Le registre a la ligne du chantier et celles des fonctions du lot. **Sinon STOP** : Demande 1.
3. Relis D-132 et les réponses aux questions qui bloquent le lot. **Une réponse manque : STOP.**
4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` à 0 bloquant.
5. Cherche dans les branches non intégrées (P-8) un calendrier, des jours ouvrés, des jours fériés ou des absences avant d'affirmer qu'ils manquent.
6. Relis les fichiers du lot, et **ferme la liste des fichiers attribués par chemin complet**. Une liste ouverte (« les écrans de ces fonctions ») est un STOP.
7. Lis l'**annonce P-6 réelle** au journal de chaque titulaire. **Sans annonce lue, n'écris pas ce fichier** : c'est une condition d'arrêt.
8. Relève par `grep` les listes que les essais énumèrent à la main, avec leur valeur d'avant, et écris-les au journal :
   - catalogue et plafond des méthodes toujours permises (`access.test.ts:174`) ;
   - `RECOVERY_FIELDS` ; `EXCEPTIONS` et `BY_SERVICE` de `f3b-garde-inventaire` ; `migrations-frozen` ;
   - écrans `projectfile.*` de `f1a-sans-migration` ; `DUE_METHODS` ; `t12-echeances-ecrans-sources` ;
   - balayages `*-sans-effet`.
   Inscris aux fichiers attribués ceux que le lot change.
9. Relève par `grep` les e2e qui partent du jour réel (`isoToday()`, `Date.now()`, `new Date()`) et vérifient un nombre de jours ou de rappels touché par le lot. Inscris-les aux fichiers attribués (passage à annoncer) et écris la liste au journal.
10. Fichiers communs (`contracts/api/index.ts`, `modules/registry.ts`, `catalog.ts`, `recovery-fields.ts`, `action-labels.ts`, `migrations-frozen`, `f3b-garde-inventaire`, `check-boundaries.mjs`, `docs/CONTRACTS.md`, guide) : n'écris qu'**après l'intégration de tout chantier actif qui les écrit**, au moins T12c et sa correction D-132 (5) (règle de `T12-AUTOMATISATION-2.md:14`). **Sinon STOP.**

### Règle des essais, commune

- **Horloge figée seulement en unitaire et en intégration** (`today` passé, `clock: () => new Date(AT)`), sur des dates écrites en dur.
- **E2e au jour réel de l'application**, avec un calendrier explicite construit autour de ce jour par l'essai. Exemple : sept jours sur sept, jours fermés posés à J+1 et J+2, fériés proposés retirés.
  - Le résultat ne dépend alors jamais du jour de la semaine ni d'un férié (précédent D-93).
  - L'attendu est écrit d'après le calendrier posé, jamais recalculé par la fonction essayée.
  - La fonction de l'essai qui construit ce calendrier est essayée en unitaire pour les sept jours de la semaine.
- Rejouer l'e2e complet à une autre date système seulement si l'environnement le permet (relevé à l'étape 0) ; sinon, écrire la limite.
- Une horloge du processus principal injectable est une Demande (13), jamais un choix de session.

### Lot CAL-a : domaine pur, la partie certaine (6 à 10 $ [H])

- **Dépend de** : rien. **Bloqué par** : aucune question. **Peut partir tout de suite.**
- **Champ** : journées entières, rythme d'une semaine, jours fermés, jours « travaillé quand même », compte de D-132 (1), Pâques (calcul seul).
  - Demi-journées et rythme de deux semaines : CAL-b, selon Q6.
  - Liste des fériés et zones : CAL-b, selon Q7 et la Demande 7.
- **Étape 1, essais rouges d'abord** (`tests/unit/cal-jours-domaine.test.ts`, `tests/unit/cal-paques.test.ts`), dates écrites en dur :
  - **table de D-132 (1), semaine sans férié** : lundi à vendredi, échéance le lundi 10 août 2026 ; jeudi 6 → 3, mercredi 5 → 4, vendredi 7 → 2 ; samedi 8, dimanche 9 et lundi 10 → 1 ;
  - échéance le samedi 8 août 2026 : mercredi 5 → 3, jeudi 6 → 2, vendredi 7 → 1, samedi 8 → 0 ;
  - équipe fermée du jeudi 6 au dimanche 9, échéance le lundi 10 : mardi 4 → 3 ;
  - un samedi « travaillé quand même » ;
  - `countWorkdays` et `addWorkdays` (n = 0, bornes comprises) ;
  - bornes 2000 à 2999 ; rythme vide refusé ; étapes bornées, **sans mesure de temps** ;
  - aucune lecture de l'horloge (essai qui fige `Date`) ;
  - `easterSunday` sur les 17 dates connues.
- **Étape 2** : `src/core/domain/workdays.ts` ; `src/core/domain/public-holidays.ts` (`easterSunday` seul).
- **Étape 3, preuve** : typecheck, `lint:boundaries`, `lint:overlaps`, vitest ciblé `cal-*` puis complet, `node scripts/build.mjs` puis e2e complet (non-régression). Journal, limites.

### Lot CAL-b : contrat partagé, stockage, droits et lecteurs uniques (25 à 40 $ [H])

- **Dépend de** :
  - CAL-a ;
  - T12c **et** sa correction D-132 (5) intégrées (fichiers communs, étape 0 point 10) ;
  - le choix d'ORCH du chemin de lecture (Demande 9) ;
  - la Demande 6 si Q2 retient une portée `account` ;
  - la Demande 7 si Q7 (a) ou (c).
- **Bloqué par** : Q1, Q2, Q3, Q6, Q7 et Q8.
  - Si Q1 (3) : nouveau découpage, fiche à réécrire par ORCH.
  - Si Q2 (4) : CAL-b ne crée que la table de l'équipe ; celle des personnes attend le lot de K.
- **Aucun écran, aucun nombre changé, aucun UC déclaré couvert** : l'écran arrive avec CAL-d, première lecture réelle.
- **Étape 1, essais rouges** :
  - domaine : extensions de `workdays.ts` selon Q6 (rythme d'un mercredi sur deux franchissant 2026-2027 si deux semaines ; demi-journées si (a) ou (c)) ;
  - fériés selon Q7, après la Demande 7 : Ascension 2027 (mercredi 5 → 3), coïncidences de 2008, 2059, 2070, 2081 et 2092 rangées par date sans doublon, Pentecôte retirée une année ;
  - `tests/unit/cal-resolution.test.ts` (`calendarFor`) : repli dans l'ordre, une seule règle des noms, fermetures de l'équipe appliquées à la personne selon Q1, calendrier porté par un projet, origine rendue ;
  - intégration `tests/integration/cal-workcal-api.test.ts` : lire et écrire, bornes, rythme vide refusé, D-64 ;
  - `tests/integration/cal-workcal-portees.test.ts` :
    - portée déclarée ; opération retrouvée par `id` ;
    - deux postes qui convergent (règle actuelle, D-60 (1)) ;
    - **un poste sans `workcal.0001` qui reçoit une opération `workcal.*` : refus propre, rien de perdu** ;
    - `f1a-classement-tables` : aucune table classée `carried` par erreur ;
  - `tests/integration/cal-workcal-droits.test.ts` : lecture et écriture selon Q8, refus sans trace inutile, vrai refus inscrit ;
  - lecteur serveur : un module consommateur d'essai ne lit que par `workcal/read.ts`.
- **Étape 2** :
  - migration `workcal.0001_init`, additive et figée (équipe et personnes) ;
  - contrat `src/core/contracts/api/workcal.ts` (`workcal.get` au type complet, `workcal.setTeam`, `z.strictObject`, bornes) ;
  - module `src/backend/modules/workcal/{index,migrations,service,read}.ts` ;
  - `src/core/domain/workcal-resolve.ts` ; le crochet d'écran unique ;
  - liste des fériés selon Q7 ;
  - catalogue, `RECOVERY_FIELDS`, `EXCEPTIONS` de F3B, actions de Journal (équipe avec dates) ; `docs/CONTRACTS.md`.
- **Étape 3, preuve** : comme CAL-a, plus `migrations-frozen`, `f3b-garde-inventaire`, `recovery-fields-inventory`, `capture-declarations`, `f1a-classement-tables`, `access.test.ts`, puis e2e complet.

### Lot CAL-c : jours de chaque personne (25 à 45 $ [H])

- **Dépend de** : CAL-b ; le mécanisme « soi-même » décidé par ORCH avec K (Demande 10) ; la Demande 6 si portée `account`. **Bloqué par** : Q1, Q2, Q6. Q2 (4) : suspendu.
- **Étape 1, essais rouges** :
  - Claire écrit ses jours ; l'administrateur écrit pour tout le monde (Q2) ; le N+1 aussi si Q2 (2) ; un tiers est refusé ;
  - **essais de fuite, un chemin par essai** :
    - écran d'un lecteur partiel ;
    - historique sans projet (aucune date dans l'événement) ;
    - état servi et réalignement selon Q2 ;
    - export anonymisé (nom retiré, `backup/anonymize.ts:55-99`) ;
    - dossier de récupération (`RECOVERY_FIELDS` en `none()`) ;
    - portefeuille ;
  - motif seulement si Q6 (c) ; rythme daté (le passé garde l'ancien) ; jour retiré gardé « retiré » (D-64) ;
  - e2e `tests/e2e/cal-jours-personne.spec.ts` (individuel) et `tests/e2e/cal-jours-comptes.spec.ts` (équipe), selon la règle des essais.
- **Étape 2** : écran « Mes jours de travail » et vue de l'administrateur, lien par le nom (règle unique de CAL-b), liste d'anonymisation, Journal (qui, pour qui, sans dates).
- **Étape 3, preuve** : comme CAL-b, e2e complet.

### Lot CAL-d : règles d'échéance en jours de travail, et écran des jours de l'équipe (22 à 38 $ [H])

- **Dépend de** : CAL-b ; T12c intégrée puis sa correction D-132 (5) intégrée ; décision d'ORCH sur qui fait ce lot (Demande 4).
- **Bloqué par** : Q1, Q3, Q8 ; PD-1 à PD-4 ratifiées par ORCH (Demande 11). Q4 ne bloque pas ce lot : le samedi est réglé par PD-1.
- **Première livraison visible de D-132 (1)** : avec les seuls jours de l'équipe, l'alerte du jeudi 6 pour le lundi 10 marche. Les jours des personnes s'y ajoutent sans retouche dès CAL-c, parce que `calendarFor` les prend déjà.
- **Étape 1, essais rouges** :
  - `tests/unit/cal-echeances-jours.test.ts` :
    - la table de D-132 (1) ; le jour d'échéance compte 1, la règle agit ;
    - échéance un samedi (PD-1) ;
    - **application fermée du jeudi au dimanche → agit le lundi 10** (compte 1), et **équipe fermée du jeudi 6 au dimanche 9 → agit le mardi 4** : deux essais distincts ;
    - après l'échéance (PD-2) ;
    - `dueFireKey` inchangée : changer le calendrier ne fait jamais agir deux fois ;
  - **intégration rouge `tests/integration/cal-echeances-serveur.test.ts`**, horloge injectée :
    - `rule.claimFired` le jeudi 6 pour le lundi 10, N = 3 → accepté ; le mercredi 5 → refusé ;
    - un calendrier envoyé par l'écran est ignoré ;
    - au rejeu, la marque est prise telle quelle ;
  - assertions rendues fausses, relevées et écrites au journal **avant** modification : `t12-echeances-domaine.test.ts:28-34`, `:35-40` et `:54-56` ; `t12-echeances-api.test.ts:36` et `:267` ; celles que l'étape 0 relève par `grep` ;
  - écran `tests/unit-web/cal-jours-equipe-ecran.test.ts` ;
  - e2e `tests/e2e/cal-echeances-jours.spec.ts` et `tests/e2e/cal-jours-equipe.spec.ts`, avec `t12-echeances.spec.ts` adapté de même, selon la règle des essais. Écran de 1280×813, clavier seul, focus rendu.
- **Étape 2** :
  - `dueIn` compte par `workdaysRemaining` ; « aujourd'hui » et « dépassée » restent des comparaisons de dates ;
  - `planDue` reçoit le calendrier résolu par carte ; `use-due-rules.ts` lit le crochet unique par `decisionFor` et `callFor` ;
  - `rules/service.ts` : `claimFired` (`:380`) lit par `workcal/read.ts`, avec une exception nominative dans `check-boundaries.mjs` ;
  - écran « Jours de travail » : jours de la semaine, fermetures, fériés gardés ou retirés selon Q7. Phrase : « les règles d'échéance comptent ces jours ; les autres nombres suivront » ;
  - phrase de la règle « dans 3 jours de travail ou moins » ; entrée de menu ; guide 04 (section « Règles d'échéance ») et page neuve.
- **Étape 3, preuve** : comme CAL-b ; e2e T12 (a, b, c) en deux passes, puis e2e complet.

### Lot CAL-e : rappels et messages (18 à 32 $ [H])

- **Dépend de** : CAL-b. **Bloqué par** : Q1, Q3, Q4.
- **Champ** :
  - rappels du projet (`compute.ts` ; libellé « demain », `reminders-model.ts:27` ; lecture du calendrier dans `reminders/data.ts`) ;
  - rappels Kanban et cases (`board-cards.ts`, `board-cards-model.ts`, `shell/board-reminder.ts`) ;
  - communications (`core/communications/context.ts`, `features/communications/data.ts:96`).
  - Ni `launch-reminder.ts` (il additionne des totaux), ni la préparation de réunion (fenêtre d'écran), ni le prêt (CAL-j).
  - **Aucune lecture ajoutée au tableau de bord.**
- **Parallèle avec CAL-f** seulement après fermeture des deux listes par chemin complet, et à 0 recouvrement au contrôle statique.
- **Étape 1, essais rouges** :
  - chaque nombre, sur des dates injectées ;
  - assertions rendues fausses relevées par `grep` et écrites au journal (pistes [RELEVÉ] : `a4-rappels-calcul.test.ts:68,72-74,109`, `communications.test.ts:38-46,97`, `tl1b-calcul.test.ts:128-148`) ;
  - e2e au jour réel réécrits avec un calendrier explicite : `a4-rappels.spec.ts:41-42,79,81` [LU], `tl1b-rappels-cartes.spec.ts:59-60,95`, `communications.spec.ts:25,53,65` [RELEVÉ] ;
  - **aucun essai ne fige des totaux de tout le produit**.
- **Étape 3, preuve** : comme CAL-b ; e2e A4, TL1B, T7 et communications, puis e2e complet.

### Lot CAL-f : gestes du Kanban qui écrivent une date (15 à 28 $ [H])

- **Lancé le 2026-11-05 (D-164)**, branche `claude/cal-f-gestes` ; règles : « Décisions d'ORCH avant CAL-f et CAL-r » (elles priment sur ce paragraphe) ; fichiers : bloc « CAL-f » de « Fichiers attribués ».

- **Dépend de** : CAL-b. **Bloqué par** : Q3, Q4 (bouton ; répétitions déjà créées).
- **Champ** :
  - `automation-steps.ts:279-283`, `automation-dates.ts:63-66`, `automation-repeat.ts:94-96` ;
  - **`src/backend/modules/automations/service.ts`**, puisque le serveur refait le contrôle (`:409`) et tire l'identifiant d'exécution de la date (`:398`) ;
  - les écrans parmi les 19 consommateurs relevés (dont `automation-run.ts:222`, `automation-open.ts:147`, `automation-due.ts`, `use-open-repeats.ts`) ; libellés.
  - Les répétitions déjà créées gardent leur rythme (proposition de Q4). Aucun nombre du projet n'est touché (D-66, D-69).
- **Essais** :
  - `t11-gestes.test.ts:102,110`, `t11-dates.test.ts`, `t11-repetition.test.ts:100-101`, adaptés un à un ;
  - `tests/unit/cal-gestes-jours.test.ts` ;
  - intégration : **aucune carte créée deux fois ni manquée quand le calendrier change** ; contrôle serveur avec calendrier résolu par le serveur ;
  - e2e T11 puis e2e complet.

### Lot CAL-r : calendrier à périodes de rythme, Demande 21 (6 à 12 $ [H])

- **Dépend de** : CAL-a, CAL-b, CAL-c (rythmes datés d'une personne), CAL-e intégré. **Avant** : CAL-g. Lancé le 2026-11-05 (D-164), en parallèle de CAL-f.
- **Champ** : `src/core/domain/workdays.ts` (le calendrier sait plusieurs périodes de rythme ; chaque jour prend la sienne) et `src/core/domain/workcal-resolve.ts` (`calendarFor` met dans le calendrier toutes les périodes de la personne). Règle : « Décisions d'ORCH avant CAL-f et CAL-r ».
- **Essais** :
  - rouge d'abord, `tests/unit/cal-rythme-periodes.test.ts` : un compte qui franchit un changement de rythme (exemple : lundi à mercredi depuis le 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05 ; du 2031-12-29 au 2032-01-09, attendu 8 avec le 1er janvier 2032 férié, alors que le code d'avant rend 6 avec `asOf` du 29 et 9 avec `asOf` du 5 — à recompter par la session et à écrire au journal) ; `addWorkdays` et `workWeightBetween` qui franchissent le changement ; rythme de deux semaines avec sa propre ancre ; périodes non rangées, en double, avant 2000 ; un rythme seul = une seule période (aucun changement) ;
  - `tests/unit/cal-resolution.test.ts` : avant la première période, le rythme du calendrier de base (équipe du lundi au jeudi, dernière période de la personne du lundi au vendredi : le vendredi 2031-08-08 attendu non travaillé) ; projet porté et période `rhythm: null` ; fermetures de l'équipe toujours appliquées ; origine des jours, jour par jour ;
  - `tests/integration/cal-personnes-api.test.ts` (lecture serveur qui franchit le changement) et `tests/integration/cal-echeances-serveur.test.ts` (règle d'échéance dont le compte franchit le changement, **obligatoire**) ;
  - vitest complet (tous les essais `cal-`, `t12-`, `a4-`, `tl1b-`, `communications` restent verts sans retouche, sinon l'assertion est relevée au journal avant modification), build, puis e2e `cal-*`, `t12-echeances*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications` et e2e complet.

### Lot CAL-k : rythme daté de l'équipe (8 à 16 $ [H])

- **Dépend de** : CAL-b, CAL-c, CAL-d (écran de l'équipe), CAL-r. **Avant** : CAL-h, CAL-i ; CAL-g (lancé, D-170) ne fait qu'importer `calendarFor` et `readCalendars` et pose les jours de l'équipe sans date (sens gardé). Lancé le 2026-11-08 (D-172), après l'intégration de CAL-f, branche `claude/cal-k-rythme-equipe` ; **intégré le 2026-11-08 (D-174)**.
- **Champ** : contrat `workcal.ts` (ajouts), module `workcal/**` (migration 0003, service, lecture), `workcal-resolve.ts` (rythme de l'équipe jour par jour), crochet `renderer/api/workcal.ts` si besoin, écran de l'équipe. Règle : « Décisions d'ORCH avant CAL-k (D-172) ».
- **Essais** (rouges d'abord) :
  - domaine (`tests/unit/cal-rythme-equipe.test.ts`) : l'équipe passe du lundi-vendredi au lundi-jeudi le lundi 2031-09-08 → un compte du 2031-09-01 au 2031-09-14 vaut 5 + 4 ; une personne « comme l'équipe » suit les deux ; une personne à périodes propres n'est pas touchée ; un rythme de deux semaines de l'équipe garde sa parité ;
  - intégration (`tests/integration/cal-rythme-equipe-api.test.ts`) : l'administrateur pose un rythme daté à partir d'aujourd'hui (date envoyée par l'écran) → les comptes de la semaine passée ne changent pas (Q3) ; `setTeam` sans `rhythms` garde son sens (rythme de base, liste inchangée) ; refus pour un autre compte ; Journal avec les dates ; retrait gardé et rétabli ; deux postes et rejeu (date reçue prise telle quelle) ; poste sans 0003 ; migration figée ;
  - écran (`tests/unit-web/cal-rythme-equipe-ecran.test.ts`) et e2e (`tests/e2e/cal-rythme-equipe.spec.ts`, jour réel avec calendrier explicite) ;
  - essais existants rendus faux relevés au journal avant modification ; vitest complet, build, e2e `cal-*`, `t12-echeances*`, `a4-rappels`, `communications`, puis e2e complet.

### Lot CAL-g : charge et capacité (25 à 42 $ [H])

- **Lancé le 2026-11-08 (D-170)**, **intégré le 2026-11-08 (D-174)**, branche `claude/cal-g-charge` ; règles : « Décisions d'ORCH avant CAL-g » (elles priment sur ce paragraphe) ; fichiers : bloc « CAL-g » de « Fichiers attribués » ; essais : ci-dessous.
- **Essais du lot CAL-g** (rouges constatés et commités d'abord ; horloge figée en unitaire et intégration ; e2e au jour réel avec calendrier explicite, jamais dépendants du jour de la semaine) :
  - `tests/unit/cal-charge-jours.test.ts` : 10 j du vendredi 7 au lundi 10 août 2026 → 5 et 5 en lundi-vendredi (au lieu de 7,5 et 2,5) ; demi-journées (0,5) ; personne à rythme propre ; absence d'une semaine (10 et 0) ; capacité de période (règles 1, 2, 3, plafond) ; semaine vide d'un rythme de deux semaines, avec et sans samedi travaillé ; périodes à cheval sur 2000 et 2999 sans erreur ; élément sans aucun jour de travail (repli en jours du calendrier, phrase) ;
  - `tests/integration/cal-charge-serveur.test.ts` : `finance.workload` et `portfolio.workload` comptent avec les jours lus par le serveur (une absence notée par `workcal.setPerson` réduit la capacité de la semaine) ; un calendrier envoyé par l'écran est refusé (contrat strict) ; Alsace-Moselle cochée après coup (comportement retenu figé) ;
  - `tests/integration/cal-charge-fuites.test.ts` : essais (a) et (b) des décisions ; compte limité : la capacité réduite d'une ressource dont il lit au moins un élément est montrée (Q2 (1)) ; aucune date dans aucune réponse ;
  - `tests/unit-web/cal-charge-ecrans.test.ts` : origine des jours par ressource, capacité de période affichée seulement si réduite, phrases ; `tests/e2e/cal-charge-jours.spec.ts` : onglet « Charge » et charge partagée avec un calendrier explicite ;
  - les jours de l'équipe sont posés par `workcal.setTeam` **sans date** (rythme de base) : après CAL-k, ce sens est gardé (le rythme de base vaut pour tout jour d'avant la première date) ; aucune assertion ne doit dépendre d'une date « à partir du » ;
  - essais existants rendus faux : relevés au journal AVANT modification (liste fermée de l'attribution) ; vitest complet, build, e2e de la charge et du portefeuille, puis e2e complet ; jamais de totaux de tout le produit.

- **Dépend de** : CAL-b, CAL-c. **Bloqué par** : Q1, Q2, Q3 (réponse 3 : nouvel accord), Q6.
- **Champ** :
  - `distributeLoad` au prorata des jours de travail de la ressource ; capacité selon Q6 ;
  - `finance/service.ts:56`, `portfolio/service.ts:715`, `portfolio/workload.ts:102` ;
  - recalcul en lecture partielle (`access/service.ts:1748-1890` : un lecteur partiel n'apprend rien d'un objet qu'il ne lit pas, ni des jours d'une personne que Q2 ne lui donne pas) ;
  - texte « jours calendaires » remplacé (`workload.ts:224`) ; `WorkloadTab.tsx`, `WorkloadPanel.tsx`.
- **Essais** :
  - `finance.test.ts:186-191`, adapté nommément et justifié par D-132 ;
  - `tests/unit/cal-charge-jours.test.ts` : 10 du vendredi 7 au lundi 10 août → 5 et 5 en lundi-vendredi ;
  - fuite en lecture partielle ;
  - e2e de la charge et du portefeuille, puis e2e complet ; jamais de totaux de tout le produit.

### Lot CAL-h : planning et références (22 à 40 $ [H])

- **Lancé le 2026-11-08 (D-175)**, **intégré le 2026-11-08 (D-179)**, branche `claude/cal-h-planning`, en parallèle de CAL-i. Règles : « CAL-h » des décisions d'ORCH (elles priment sur ce paragraphe). Fichiers : bloc « CAL-h » de « Fichiers attribués ».
- **Dépend de** : CAL-b, CAL-c, CAL-e (`assigneeOf`), CAL-r (D-166), CAL-f intégré (F3, D-171), CAL-g et CAL-k intégrés (D-174), commit de lancement D-175 (exception de `check-boundaries.mjs`, ligne `CAL.planning-jours`, annonces P-6). **Bloqué par** : aucune question (Q1 à Q8 répondues, D-136).
- **Ne dépend pas de CAL-i** : la reprise du projet emprunté vient après les deux lots (Demande H1, titulaire unique ORCH ; ordre de passage dans les décisions). CAL-h ne passe jamais le projet à ses lecteurs, même recalé sur une tête qui contient CAL-i.
- **Ni la date suggérée des jalons ni les formules** (R-11, D-133) ; ni le Calendrier, ni l'export des vues (`view-table.ts`), ni le tableau de bord.

**Étape 0** (commune, points 1 à 10, une ligne de journal par point ; ce qui est propre au lot)
- Point 3 : relire D-132, D-136 (Q1, Q2 (1), Q3, Q4 (a), Q6, Q7, Q8), D-164, D-166, D-170, D-172 et D-175.
- Point 5 (P-8) : `git grep` sur les branches non intégrées, dont `claude/cal-i-pret-jours`, de `planning.workdays`, `workdayGap`, `planningSpan`, `weekend` et `timeline-days`.
- Point 6 : relire la liste fermée ; relire les noms importés et leurs signatures (liste des décisions) ; vérifier que l'exception de `check-boundaries.mjs` du commit de lancement est présente ; relire la précondition des droits (`decision.ts:53-63,312-320`, `permissions.ts:55-59`, `ProjectPage.tsx:86-100`).
- Point 7 : lire les annonces P-6 réelles :
  - COORD : T8 et T11 clos, l'e2e d'UC-19, `contracts/api/index.ts`, `registry.ts` ;
  - U (`U-ergonomie.md`) : `TimelineView.tsx`, et l'avis sur `styles.css:300` ;
  - R (`R-noyau.md`) : `BaselinesTab.tsx` ;
  - PIL : `BaselinesTab.tsx`, `access/service.ts`, et `pil-boutons-droits.test.ts` s'il rougit ;
  - K (`K-collaboration.md`) : `catalog.ts`, `access/service.ts` ;
  - IDENTITE (`CORR-IDENTITE.md`) et UC08 : `access/service.ts` ;
  - S (`S-guide.md`) : guides 04, 05 et 13 ;
  - SM-11 : entrée disjointe de `catalog.ts`, et `tests/unit/access.test.ts` sous condition (ordre de passage écrit).
- Point 8 : relever les listes énumérées et écrire leur valeur d'avant au journal :
  - `access.test.ts:178` (plafond de 85), `:44-52` (méthodes à `equivalentTo`) et `:508-511` (groupes) : inchangés ;
  - `RECOVERY_FIELDS`, `EXCEPTIONS` et `BY_SERVICE` de `f3b-garde-inventaire`, `migrations-frozen`, `f1a-sans-migration`, `DUE_METHODS`, `t12-echeances-ecrans-sources` : inchangés (une lecture, ni table, ni migration ; `recovery-fields-inventory` et `f3b-garde-inventaire` sautent les lectures, `:59` et `:125` [LU]) ;
  - `t8-sans-effet` (`T8_NAMES`), `t8-sans-methode` (`T8_FILES`), `tl3-sans-effet`, `t11-balayage` (`SCANNED`), `d3-terminee-sans-effet` et `t4-sans-effet` (lecteurs permis), `t12-chemins-evenements` (`NEVER`), `ui-plural-unique`, `m1-mots-ecrans` ;
  - essais qui bâtissent le catalogue depuis `API_MODULE_PARAMS` (`acces-lecture-seule-regle`, `access-reach`, `access-review-r3`, `t12-sans-methode-cachee`, `collab-doc-contrats`, `cal-workcal-droits`) : valeur relevée.
- Point 9 : relever les e2e au jour réel qui touchent le planning, les références ou l'échéance qui se répète : `t8-planning-echelle-couloirs` (comptes de `.timeline-day` et `.timeline-row`), `t8-comptes-limites`, `tl3c-export-vues`, `tl3-filtres-complets`, `ux-gains-rapides`, `meetings`, `tranche1`, `tl1-tableau-libre-dates`, `baselines` (dates en dur), `t11-echeance`, `cal-jours-comptes` (sous-chaîne de `COPY_NOTE`).
- Point 10 : `contracts/api/index.ts` et `registry.ts` n'ont aucun autre écrivain actif ; `catalog.ts` et `tests/unit/access.test.ts` sont aussi écrits par SM-11, actif (dérogation de D-175, entrées disjointes, ordre de passage écrit) ; `check-boundaries.mjs` et `docs/CONTRACTS.md` ne sont pas écrits par le lot.
- Relever la présence de `faketime`. Absent : l'e2e complet n'est pas rejoué à une autre date système (limite).

**Étape 1, essais rouges d'abord** (constatés, commités et poussés avant tout code)

Règle commune : horloge figée en unitaire et en intégration, dates écrites en dur ; e2e au jour réel avec un calendrier explicite posé par l'essai (`workcal.setTeam` **sans** `rhythms`, donc le rythme de base, sens gardé par CAL-k ; **fériés proposés retirés pour y−1, y et y+1** ; aucune assertion ne dépend d'une date « à partir du »), comme `cal-rappels-jours.spec.ts:42-49`. L'attendu est écrit d'après le calendrier posé, jamais recalculé par la fonction essayée.

1. **`tests/unit/cal-planning-jours.test.ts`** (neuf). Rouge attendu : `workday-spans.ts` est absent et `graduations` ne prend pas de calendrier.
   - Départ (lundi à vendredi, fériés d'office), fenêtre du lundi 2026-11-02 au dimanche 2026-11-15 (14 jours) : jours non travaillés 07, 08, **11** (Armistice, un mercredi), 14 et 15. Le code d'avant grise 07, 08, 14 et 15, pas le 11.
   - Sept jours sur sept, équipe fermée le mardi 2026-11-03, **même fenêtre, fériés d'office** : le 03 et le 11 sont grisés, et eux seuls.
   - Sept jours sur sept, équipe fermée le mardi 2026-11-03, **même fenêtre, fériés de 2026 retirés** : seul le 03 est grisé.
   - Samedi 2026-11-07 noté « travaillé quand même » (départ) : non grisé.
   - Après-midi du mercredi 2026-11-04 fermé : partie `pm`.
   - Sans calendrier : rien n'est grisé, ni le samedi ni le dimanche. Échelles « par semaine » et « par mois » : rien.
   - Rythme daté de l'équipe (CAL-k) : base lundi à vendredi, lundi à jeudi à partir du lundi 2031-09-08. Le vendredi 2031-09-05 n'est pas grisé ; le vendredi 2031-09-12 l'est.
   - Rythme d'une personne qui change (CAL-r) : lundi à mercredi depuis 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05 ; période du 2031-12-29 au 2032-01-09 → une seule plage, du 2032-01-01 (férié) au 2032-01-04.
   - `nonWorkingSpans` fusionne les jours consécutifs ; position et largeur en pixels.
   - `planningSpan` suit la règle de `TimelineView.tsx:48-57` : rôles, ordre inversé échangé, date manquante → aucune période.
   - `planningDays` :
     - un calcul par calendrier distinct ;
     - plages limitées à la réunion des périodes des lignes, coupée à la fenêtre ;
     - élément sans responsable → clé `{ kind: 'team' }` ; « Bob », sans jours notés → `{ kind: 'team' }`, avec le nom écrit gardé ; « claire » et « Claire » → une seule clé `{ kind: 'person', name: 'Claire' }` ;
     - **personne nommée « Équipe »** (puis « équipe »), absente le jeudi 2031-03-13 et responsable d'un élément, à côté d'un élément sans responsable sur la même période : deux clés distinctes ; la ligne sans responsable n'a pas le 13 ; la ligne d'« Équipe » n'a pas les fermetures que l'équipe n'a pas ;
     - fenêtre de plus de 1 200 jours → `RangeError` (le contrat refuse avant) ;
     - fenêtre qui touche 1999 ou 3000 : aucune exception, et ces jours ne sont pas grisés.
   - La réduction aux éléments lus est **identique** à `planningDays` sur ces seuls éléments, sur un échantillon tiré avec une graine fixe, sans mesure de temps.
   - Aucune lecture de l'horloge (`Date` figée). `timeline-scale.ts` n'importe que `./dates`, `./workdays` et `./workday-spans`. `workday-spans.ts` ne contient aucun nom de T8.
   - Le calendrier des e2e (sept sur sept, fériés retirés pour y−1, y et y+1, J+1 et J+2 fermés) est essayé pour les sept jours, du lundi 2031-03-10 au dimanche 2031-03-16, puis sur un 25 décembre et un lundi de Pâques.
2. **`tests/unit/cal-references-jours.test.ts`** (neuf). Rouge attendu : `workdayGap` n'existe pas.
   - Départ : 2027-03-01 → 2027-03-15 : +10 ; 2027-01-15 → 2027-01-29 : +10 ; les inverses : −10.
   - Vendredi 2026-08-07 → lundi 2026-08-10 : +1 ; samedi 08 → dimanche 09 : 0 ; lundi 10 → samedi 08 : −1.
   - Lundi 2027-05-03 → lundi 2027-05-10 : +4 avec l'Ascension du jeudi 6 mai, +5 avec l'Ascension retirée pour 2027.
   - Une fermeture de l'équipe dans l'intervalle retire un jour.
   - Demi-journée : après-midi du mercredi 2027-03-03 fermé, 2027-03-01 → 2027-03-08 : **+5** (4,5 avec le poids de la charge).
   - Rythme daté de l'équipe : 2031-09-01 → 2031-09-14 : +8 (+9 sans le rythme daté) ; 2031-09-01 → 2031-09-05 : +4 dans les deux cas (le passé garde son rythme).
   - Date hors de 2000 à 2999 → `undefined`. L'écart inverse est l'exact opposé (échantillon). Aucune lecture de l'horloge.
   - `compareBaseline` et `compareMilestones` ne changent pas : `days` vaut toujours 14 et 15 (`tests/integration/baselines.test.ts:40,64`).
3. **`tests/integration/cal-planning-serveur.test.ts`** (neuf ; vrai module, horloge injectée).
   - `planning.workdays` compte avec les calendriers lus par le serveur. Claire (sans compte), responsable d'un élément du 2026-08-10 au 2026-08-14 : une absence le jeudi 2026-08-13, notée par `workcal.setPerson`, apparaît. Une absence le 2026-08-20, hors de toute période de ses éléments, n'apparaît pas.
   - Élément sans responsable : clé `{ kind: 'team' }`. « Bob », sans jours : équipe, avec le nom rendu.
   - Personne sans compte nommée « Équipe », absente un jour où l'équipe travaille, responsable d'un élément ; un élément sans responsable sur la même période : deux calendriers, et le jour d'« Équipe » n'est que sur sa ligne.
   - Un rythme d'équipe daté d'aujourd'hui (`setTeam` avec `rhythms`) ne change aucune plage d'un jour passé. Une fermeture posée après coup sur une date passée change ce jour : comportement figé [À DIRE].
   - Contrat strict refusé : paramètre inconnu (un calendrier), fenêtre de plus de 1 200 jours, fin avant début, vue qui n'est pas un Planning.
   - Élément à la corbeille : absent. Lire n'écrit rien : aucun événement, et l'empreinte de la base est identique.
4. **`tests/integration/cal-planning-fuites.test.ts`** (neuf ; comptes réels, un chemin par essai).
   - (a) Sophie, lectrice du seul projet Beta ; Claire n'a d'éléments que dans Alpha, et deux jours d'absence. La réponse de Beta est identique à celle d'un espace où Claire n'a aucun jour noté : ni « Claire », ni ses dates.
   - (b) Basile : rôles `group('projects')`, **capacité `planning.workdays`** (portée espace, attribution sur Alpha) et `readObject(action de Dan)`. Précondition écrite : `access.myPermissions({ projectId: Alpha })` rend `granted` pour `planning.workdays` (sans elle, l'appel serait refusé et le filtre jamais exercé). Claire est responsable d'une autre action d'Alpha, absente pendant sa période. Réponse : la seule ligne de Dan, aucun calendrier ni nom de Claire ; identique à `planningDays` sur la seule action de Dan, et à la réponse d'un espace où Claire n'a aucun jour noté.
   - (c) Paul, lecteur du projet Alpha (nature « lecture », portée Alpha), lit l'action de Claire : il reçoit les jours de Claire pendant cette période seulement, et aucun autre.
   - (d) Aucun rythme, aucun motif, aucune date retirée, aucun compte, ni « qui » ni « quand », dans aucune réponse.
   - (e) Aucune trace : le droit est lu par `access.myPermissions` avant l'appel ; aucun refus inscrit ; aucun événement.
   - (f) L'administrateur reçoit la réponse du module (non-régression).
   - (g) Précondition de l'abstention de l'écran, figée : pour `planning.workdays` sur Alpha, `access.myPermissions` rend `partial` pour Rémi (groupe « Objets » en lecture, portée type `action` d'Alpha, forme de `sec2c-journal.spec.ts:55-60`) et pour Inès (groupe « Objets » en lecture avec la règle « responsable = @moi »), et `denied` pour Lou (capacités `items.list` et `items.get`, forme de `t8-comptes-limites.spec.ts:139-146`). Aucun d'eux n'appelle `planning.workdays` dans cet essai : aucun refus inscrit.
5. **`tests/unit-web/cal-planning-ecrans.test.ts`** (neuf).
   - Phrases exactes de `timeline-messages.ts` ; aucun « (s) » ; aucun mot interdit par `t8-planning-textes.test.ts:42-43` ; jamais « absence ».
   - `use-plan-days.ts`, avec des modules simulés :
     - ordre des lectures : `decisionFor('workcal.get')` → `loadCalendarsFor`, puis `decisionFor('planning.workdays', projectId)` → `callFor(compte décidé, 'planning.workdays', …)` ;
     - droit « non » : aucun appel de `planning.workdays`, phrase des droits ;
     - **droit « selon l'élément » : aucun appel de `planning.workdays` (zéro appel de `callFor` pour cette méthode), aucune hachure, la phrase des droits** ;
     - échec : jours non lus, phrase d'échec, jamais d'exception ;
     - `loadCalendarsFor` est appelé avec le seul compte (aucun projet : H1 est à ORCH) ;
     - aucune lecture hors de l'échelle « par jour », ni pour une fenêtre de plus de 1 200 jours ;
     - relecture sur `workcal.*`, `access*` et les écritures du projet.
   - Rendu :
     - en-tête grisé par un modificateur de `.timeline-day`, sans changer le nombre de `.timeline-day` ;
     - bandes de l'équipe ;
     - hachures d'une barre tirées de la seule réponse du serveur, reliées par la clé discriminée (une personne « Équipe » et la barre sans responsable gardent chacune leurs jours) ;
     - origine dans le titre et l'étiquette de la barre, pour les quatre origines : « jours de Claire », « jours de l'équipe (aucun jour noté pour Bob) », « lundi à vendredi (jours de départ) », « jours du projet » ;
     - droit refusé ou « selon l'élément » : aucune hachure, phrase des droits, colonnes de l'équipe gardées ;
     - jours non lus : rien de grisé, ni samedi ni dimanche.
   - `BaselinesTab`, comparaison fixe en rendu statique :
     - « +10 jours de travail » et la phrase des jours de l'équipe ;
     - « 0 jour de travail » sans `text-warning` ;
     - jours non lus : « +14 jours » et la phrase « jours du calendrier » ;
     - date hors de 2000 à 2999 : cette ligne reste en jours du calendrier.
   - `COPY_NOTE` : phrase neuve exacte, sous-chaîne « copiées sur les ordinateurs de toute l'équipe » gardée.
6. **`tests/unit-web/cal-echeance-repetee-jours.test.ts`** (neuf, F3).
   - La phrase est ajoutée quand l'échéance suivante tombe un jour non travaillé de la personne responsable de la carte créée (« jours de Claire »), sinon de l'équipe. Elle l'est aussi à `duePartial` quand la carte suivante existe.
   - Rien n'est ajouté quand le jour est travaillé, quand les jours ne sont pas lus (refus, échec, carte d'une autre personne pour un compte sans `workcal.people`), hors de 2000 à 2999 (aucune exception), ni après un refus.
   - Sans rien à dire, le message reste mot pour mot (`t11-echeance-ecrans.test.ts:90-112` reste vert). Mots vérifiés.
   - Sur un noyau simulé, la lecture des jours précède `automation.beginRun`.
7. **`tests/integration/cal-echeance-repetee-jours.test.ts`** (neuf, F3, vrai module, comme `cal-gestes-repetitions.test.ts`).
   - Type dont le champ « responsable » vaut Claire par défaut ; ancienne carte au responsable vidé ; Claire absente le jour de l'échéance suivante : la phrase dit « jours de Claire » (`card-copy.ts:44`, `fields.ts:95,101-108` [LU]).
   - Sans valeur par défaut : « jours de l'équipe ».
8. **`tests/e2e/cal-planning-references.spec.ts`** (neuf ; espace individuel ; écran de 1280×813 ; clavier seul pour les réglages du Planning).
   - Calendrier posé :
     - sept jours sur sept, fériés retirés pour y−1, y et y+1 ;
     - équipe fermée à J+1 et J+2, et du 2031-03-05 au 2031-03-06 ;
     - Claire, sans compte, absente à J+4 et « travaillé quand même » à J+2.
   - **Planning**, dans un projet `builtin.simple` (action : début, échéance, responsable), deux actions de J−2 à J+8, l'une confiée à Claire, l'autre sans responsable. En « Automatique » (environ 35 jours, donc « par jour ») :
     - en-tête grisé exactement à J+1 et J+2 ;
     - barre de Claire hachurée à J+1 et J+4, pas à J+2 ;
     - barre sans responsable hachurée à J+1 et J+2 ;
     - origine dans l'étiquette de chaque barre, et la phrase des jours affichée ;
     - en « Par semaine » : rien n'est grisé.
   - **Références**, dans un second projet **`builtin.phases`** (seule méthode intégrée qui a un type « changement », donc l'onglet ; `phases-1.3.0.ts:103`, `BaselinesTab.tsx:21-23` [LU]), comme `baselines.spec.ts` : un livrable (échéance) et le jalon de la phase « cadrage » (date prévue). Dates en dur loin du jour réel (aucun férié de 2031 dans ces intervalles [vérifié : Pâques 2031 le 13 avril]) :
     - échéance du livrable déplacée du lundi 2031-03-03 au lundi 2031-03-17 après la prise de la référence : « +12 jours de travail » (14 jours moins les 5 et 6 fermés) ;
     - jalon déplacé du lundi 2031-01-13 au lundi 2031-01-27 : « +14 jours de travail ».
   - Aucun refus n'est inscrit au Journal pendant l'essai.
9. **`tests/e2e/cal-planning-comptes.spec.ts`** (neuf ; espace en équipe, comme `cal-jours-comptes.spec.ts` ; jour réel).
   - Calendrier posé : sept jours sur sept, **fériés retirés pour y−1, y et y+1**, aucune fermeture (le jour J+3 ne doit son grisé qu'à l'absence de Claire : joué le 2026-11-08, J+3 serait le 11 novembre).
   - Claire, sans compte, absente à J+3. Alpha (`builtin.simple`) : une action de Claire et une action sans responsable, toutes deux de J à J+6. Beta : aucun élément de Claire.
   - Comptes : l'Administrateur ; Paul (nature « lecture », portée Alpha) ; Sophie (nature « lecture », portée Beta) ; Rémi (groupe « Projets » en lecture et groupe « Objets » en lecture, portée type `action` d'Alpha) ; Lou (groupe « Projets » en lecture, capacités `items.list` et `items.get`, attribution sur Alpha).
   - Paul : en-tête **non** grisé à J+3 ; barre de Claire hachurée à J+3 et **ni à J+2 ni à J+4**, avec l'étiquette « jours de Claire » ; barre sans responsable sans hachure.
   - Sophie : le planning de Beta ne mentionne jamais Claire.
   - Lou : voit les deux barres d'Alpha, sans hachure, avec la phrase des droits ; en-tête non grisé.
   - Rémi : ouvre le Planning d'Alpha ; aucune hachure.
   - Aucun refus de `planning.workdays` n'est inscrit au Journal, pour aucun compte (relevé par l'Administrateur à la fin, comparé au début) ; tout autre refus relevé pendant l'essai est écrit au journal, jamais masqué.
10. **`tests/e2e/cal-echeance-repetee-jours.spec.ts`** (neuf, F3).
    - Sept jours sur sept, fériés retirés pour y−1, y et y+1, équipe fermée à J+7.
    - Carte « Tableau libre » due à J, répétée chaque semaine : après « Terminé », le message contient « Échéance avancée au … », puis la phrase « tombe un jour non travaillé (jours de l'équipe) ».
    - Carte due à J+1 : rien de plus (J+8 est travaillé).
11. **Assertions rendues fausses**, relevées au journal **avant** modification :
    - `tests/unit/t8-planning-domaine.test.ts:49` (samedi et dimanche en dur) : ce cas passe un calendrier explicite, et le cas « sans calendrier, rien n'est grisé » est ajouté ;
    - `tests/e2e/baselines.spec.ts:89, :93, :105, :121, :122` : « +14 jours » devient « +10 jours de travail ». Les dates sont en dur (vendredi 2027-01-15 → vendredi 2027-01-29, lundi 2027-03-01 → lundi 2027-03-15), avec le calendrier de départ et aucun férié dans les intervalles : le résultat ne dépend pas du jour réel ;
    - `tests/unit-web/pil-boutons-droits.test.ts` : seulement s'il rougit (simulacre de `useQuery`, `:25-45`) ;
    - `tests/unit/access.test.ts` : seulement s'il rougit, et seulement pour l'entrée `planning.workdays` (fichier partagé avec SM-11, ordre de passage écrit).
12. **Rejoués sans retouche.** Si l'un rougit, l'assertion est relevée au journal et une Demande H… est écrite.
    - Unitaires, écran et intégration : `t8-*`, `tl3-sans-effet`, `tl3c-export-textes`, `tl3-touches`, `ui-plural-unique`, `baselines.test.ts`, `baselines-cost.test.ts`, `t11-balayage`, `t11-echeance-*`, `t11-sans-effet`, `t12-chemins-evenements`, `d3-terminee-sans-effet`, `t4-sans-effet`, `cal-*`, `access.test.ts`, `acces-*`, `access-reach`, `access-review-r3`, `t12-sans-methode-cachee`, `collab-doc-contrats`, `pil-cible-projet`, `m1-mots-ecrans`.
    - e2e : `t8-*`, `tl3*`, `ux-gains-rapides`, `tranche1`, `meetings`, `tl1-tableau-libre-dates`, `baselines*`, `pil-*`, `t11-echeance`, `m1-mots-refus`, `sec2c-journal`, `cal-*`.

**Étape 2, code**, dans cet ordre, un commit poussé par étape :
- 2a : noyau pur (`workday-spans.ts`, `timeline-scale.ts`) ;
- 2b : contrat `planning.ts`, module `planning`, registre, entrée du catalogue, filtre de `access/service.ts` ;
- 2c : écran du Planning (`use-plan-days.ts`, `TimelineView.tsx`, `timeline-messages.ts`, `timeline-days.css`) ;
- 2d : références (`BaselinesTab.tsx`) ;
- 2e : F3 (`use-due-repeat.ts`, `automation-due-messages.ts`) ;
- 2f : `COPY_NOTE`, puis les guides 04, 05 et 13 (passages attribués seulement).

**Étape 3, preuve**
- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, puis `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` à 0 bloquant.
- Vitest ciblé (`cal-`, `t8-`, `tl3`, `t11-`, `t12-chemins`, `baselines`, `acces-`, `access`, `pil-`), puis complet par tranches (`--maxWorkers=2`). La famille connue du conteneur (lecteur OneNote ou ODB absent, `formats-matrix`) est écrite, sans être corrigée.
- `node scripts/build.mjs`.
- e2e ciblés, puis **e2e complet** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) sur le build final. Les échecs propres au conteneur (`documents-one`, `imports-access`) sont écrits.
- Rejeu à une autre date système seulement si l'environnement le permet (`faketime`) ; sinon, limite écrite. Rien sous Windows (D-62).
- Restitution : UC, fichiers, commandes et nombres, limites (dont (f) et (g)), Demandes H, points à dire au propriétaire.

### Lot CAL-i : les jours de travail voyagent avec un projet prêté (40 à 65 $ [H])

**Dépendances.**
- **Dépend de** :
  - CAL-b, CAL-c, CAL-r ;
  - CAL-k (rythmes datés de l'équipe, migration 0003) ;
  - CAL-g (charge lue par le serveur) ;
  - F3D intégré ;
  - la Demande 6 (étape 1a de ce lot).
- **Bloqué par** : Q2 et Q5, toutes deux répondues (D-136). **Condition I1** : remplie par le passage nominatif d'ORCH (D-177) ; I1 faite dans le lot (étape I1), essais 6a et 6b verts avant l'intégration.
- **Part** : sous D-177, en parallèle de CAL-h (lancé sous D-175). **Intégré le 2026-11-08 (D-180)**, avec la reprise H1.
- **Avant** : CAL-j, avec la Demande 5.
- **Après les deux lots** : la reprise H1 (ORCH).
- **UC visés** : UC-42, UC-15, UC-16, UC-18, UC-36, UC-03. À ne dire « couverts » qu'une fois les essais passés sur le produit assemblé.

**Règles.**
- Les règles sont celles de « Décisions d'ORCH avant CAL-i » ci-dessus ; elles priment.
- Les fichiers sont ceux du bloc « CAL-i » de « Fichiers attribués ».
- La règle des essais commune s'applique : horloge figée en unitaire et en intégration ; e2e au jour réel avec un calendrier explicite ; fonction de construction du calendrier essayée pour les sept jours de la semaine. L'attendu est écrit d'après le calendrier posé, jamais recalculé par la fonction essayée.

#### Étape 0 : une ligne de journal par point, aucun code

1. **Tête.**
   - `git fetch --all --prune` ; `git rev-parse HEAD`, à citer ; `git log --oneline -30`.
   - Sur cette tête : CAL-g et CAL-k intégrés (D-174), le lancement de CAL-h (D-175, `b05eade8`), D-176 (`45c08203`) et le commit de lancement de CAL-i (D-177). Sinon, STOP.
   - Relever l'état de SM-11 (relance 1, D-176) et de CAL-h : `git log --oneline HEAD..<branche> -- <fichier>` pour chaque fichier de la liste fermée, sur `origin/claude/sm-11-studio-versions`, sur la branche d'intégration de sa relance si elle existe, et sur `claude/cal-h-planning`. Relevé de la v4 à `45c08203` : parmi les fichiers attribués à CAL-i, SM-11 n'écrit que `tests/unit/migrations-frozen.test.ts` (`3eb7a74f`, entrée `core.0014`) et `src/backend/modules/backup/anonymize.ts` ; `claude/cal-h-planning` n'était pas encore poussée.
2. **Registre.** Les lignes `CAL-JOURS-DE-TRAVAIL` et `CAL.pret-jours`, et l'entrée nominative du passage I1 (état « accepté », numéro D-177, trois chemins, « uniquement »), sont présentes (ORCH). Sinon, STOP.
3. **Décisions relues.** D-60 (14), D-114, D-132, D-136 (Q1, Q2 (1), Q3, Q5 (a), Q6 (a)), D-147, D-158, D-164, D-166, D-170, D-172, D-174, D-175, D-176, D-177. **Condition I1** : le passage nominatif d'ORCH (numéro D-177, fichiers, « uniquement », entrée du registre) est cité au journal, avec le SHA du commit de lancement qui le porte. Sinon, STOP.
4. **Chevauchements.** `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` doit donner 0 bloquant, CAL-h et SM-11 actifs compris. [À VÉRIFIER] avec l'entrée du passage I1 : un bloquant sur `types.ts`, `sync/station.ts` ou `sync/realign.ts` (SD et K encore « actif », `REGISTRE_RESPONSABILITES.md:68`, `:88`) est un STOP, avec une Demande à ORCH.
5. **Branches non intégrées (P-8).** Chercher par `git log --all --grep`, `git log --all -S` et `git grep` sur les branches non intégrées, dont `claude/cal-h-planning` : copie, prêt, `workcal_project`, `carried`, `LENT_COPY_TABLES`, `commonStateTables`, `unservedTables` ; et tout commit hors de `HEAD` sur `src/backend/modules/types.ts`, `src/backend/modules/sync/station.ts` et `src/backend/modules/sync/realign.ts`. Relevé de la v4 : `git log --all -S unservedTables` vide ; `origin/claude/chantier-sd-documents` (en pause depuis le 2026-10-25) sans commit hors de `45c08203` sur ces trois fichiers.
6. **Liste des fichiers.** Celle du bloc « CAL-i », fermée par chemin complet.
7. **Annonces P-6 lues** au journal de chaque titulaire. Sans annonce lue, ne pas écrire le fichier.
   - COORD : F1A, F2, F3, F3B, F3D, T12, A4 et TL1B, tous clos ; `select.ts`, `service.ts`, `update.ts`, `shared.ts`, `relay.ts` ; `scripts/check-boundaries.mjs` ; contrat `projectfile` ; `docs/formats/POSPROJET.md`.
   - R : `finance/service.ts`, CH-40.
   - SAV : `anonymize.ts`.
   - S : guide 16.
   - SM-11 (relance 1, D-176) : passage simultané sur `migrations-frozen`, entrées disjointes (`core.0014` après `:261`, `workcal.0004` après `:308`), **écrite dès I1-2, en début de lot** ; ordre de passage pour `anonymize.ts`.
   - CAL-h : aucun fichier commun ; reprise H1 par ORCH.
   - CAL-k (intégré) : l'entrée de `cal-rythme-equipe-api.test.ts:192`.
   - SD et K (annonces écrites par ORCH ; sessions sans activité, D-147) : la réponse d'ORCH sur la raison de `projectfile.give` ; le passage I1 sur `src/backend/modules/sync/station.ts` et `src/backend/modules/sync/realign.ts` (uniquement), son ordre (I1-1 à I1-5) et ses essais.
   - COORD : le passage I1 sur `src/backend/modules/types.ts` (uniquement le champ `unservedTables`, son commentaire et la phrase de `TableScope`), par un commit de contrat seul (I1-1).
8. **Listes énumérées à la main**, avec leur valeur d'avant [LU à `3e66a521`] :

| Liste | Valeur d'avant | Effet de CAL-i |
|---|---|---|
| `tests/unit/access.test.ts:178`, plafond des méthodes toujours permises | 85 | Inchangé : aucune méthode neuve, et `workcal.get` garde `noParams` |
| `RECOVERY_FIELDS`, `projectfile.give` (`recovery-fields.ts:452`) | `station(…)` | Non touché par CAL-i (Demande I4) |
| `EXCEPTIONS` (`:96-97`, entrées `workcal`) et `BY_SERVICE` (`:69`) de `f3b-garde-inventaire` | — | Inchangés |
| `tests/unit/migrations-frozen.test.ts:304-308` | `workcal.0001`, `0002`, `0003` | +1 : `workcal.0004_project_copies`, après `:308`, en I1-2 |
| `tests/integration/cal-rythme-equipe-api.test.ts:192`, migrations du module | `['workcal.0001_init', 'workcal.0002_person_accounts_rhythms', 'workcal.0003_team_rhythms']` | **Rendu faux** en I1-2 : + `workcal.0004_project_copies`. Le simulacre de poste ancien de `:262` (`slice(0, 2)`) reste valable |
| `tests/integration/f1a-sans-migration.test.ts:28-35` et `:89`, `f2-sans-migration.test.ts:24` | — | Inchangés |
| Lectures de `tests/e2e/m1-mots-refus.spec.ts:165` | 5 | Inchangées |
| `DUE_METHODS` (`rules-due.ts:301`), `t12-echeances-sans-effet:74-75`, `t8-sans-effet:146-157` | — | Inchangés |
| `tests/unit-web/cal-rappels-ecrans.test.ts:72` | un seul `workcal.get` | Inchangé |
| `tests/unit/f1a-classement-tables.test.ts:32`, liste des tables reprises | — | Ajout de `workcal_project_copies` (l'assertion n'est pas rendue fausse) |
| `tests/integration/cal-workcal-portees.test.ts:46` | six tables « espace » (`tableScopes` en `toEqual`) | **Rendu faux** en I1-2 (portée projet de la copie) ; `:22`, `:45` et `:47-55` restent vrais (la copie n'est ni répliquée ni dans la liste des six) |
| `tests/integration/extensions-station.test.ts:404` | cinq fichiers du retrait générique | Inchangé (`station.ts` et `realign.ts` y sont déjà) |
| `tests/unit/f1a-classement-tables.test.ts:55` | tables propres au poste jamais reprises | Inchangé |
| `tests/unit/sync-portees.test.ts:54` | « jamais de portée » d'une table propre au poste | Inchangé |
| `tests/integration/cal-workcal-api.test.ts:145-146`, lecteur unique | `naming` : `backup/audit.ts`, `backup/anonymize.ts` ; expression sans `project_copies` | **Étendu** : `projectfile/select.ts` (qui nomme la table dans sa règle sans la lire) et `project_copies` |
| `tests/integration/f3-donner.test.ts:52-53`, `:81-82` | — | **Rendu faux** |
| `tests/integration/f3b-sans-effet.test.ts:28-31`, `:41-42` | même corps d'export avant et après le prêt | **Reste vrai** : l'export porte la table vide (preuve de la règle) |
| `tests/integration/f3-mise-a-jour.test.ts:43`, `f3-gardes-usage.test.ts:135`, `:141`, `:206` | projections égales des deux postes | **Restent vrais** : le retour et le prêt portent la copie |
| `tests/integration/f3-gardes-usage.test.ts:144-176` | refus si Paul a écrit ; accord sinon | **Restent vrais** |
| `docs/formats/POSPROJET.md:39`, `:99` | tables reprises ; U4 | Une phrase chacune |
| `f3b-fin-sans-effet` | — | Rejoué |

9. **E2e au jour réel** [LU].
   - `inDays` ne sert qu'à la date de fin du prêt : `f1b-signature-fichier.spec.ts:34,91`, `f3-relais-projet.spec.ts:103,116,249,310`, `f3b-fin-de-pret.spec.ts:79,97`, `f3b-pret-confirmation.spec.ts:84,101,114,181`, `f3d-retour-lecture-seule.spec.ts:85`.
   - Le bandeau et l'aperçu sont vérifiés par `toContainText` : `f3-relais-projet.spec.ts:139-140,155,192`, `f3d-retour-lecture-seule.spec.ts:114,137`, `f3b-pret-confirmation.spec.ts:119`.
   - **Aucun e2e existant à réécrire**, sauf constat contraire au rejeu, à écrire au journal.
10. **Fichiers communs.**
    - `migrations-frozen` : passage simultané avec SM-11 (`core.0014` après `:261`, `workcal.0004` après `:308`). CAL-i l'écrit dès I1-2, en début de lot, pendant que la relance 1 de SM-11 garde `core.0014` dans le même fichier (fusion `56a86414`, `integ-g24`). Conflit disjoint, résolu par ORCH à l'intégration ; le passage simultané est écrit au journal.
    - `check-boundaries.mjs` : l'exception de CAL-h est déjà écrite par ORCH dans le commit de lancement de CAL-h (D-175, `:46-48` à `45c08203`) ; CAL-i y ajoute les deux siennes ; aucun autre écrivain actif.
    - `anonymize.ts` : après l'intégration de SM-11.
    - `projectfile/service.ts`, `update.ts`, `select.ts` : aucun autre écrivain actif (SM-11 n'écrit que `verify.ts:316`).
    - `types.ts`, `sync/station.ts`, `sync/realign.ts` : aucun autre écrivain actif (SD et K sans session ; SM-11 et CAL-h n'y écrivent pas à `45c08203`, relevé refait au point 1).
11. **Points propres au lot.**
    - Relire les noms importés et leur signature.
    - Relire la raison de fermeture de la ligne `holds` après « Rendre » et `session.handedBack`.
    - Vérifier qu'en espace individuel `filterResult` rend `finance.workload` tel quel.
    - Vérifier que `isTeamSpace` et la requête de `read.ts` s'accordent.
    - Relever les deux seuls calculs de `canonicalRows` (`service.ts:308`, `update.ts:120`) ; tout autre calcul trouvé est un STOP (Demande).
    - Vérifier qu'un poste ancien se simule (registre des modules avec `workcal` réduit à `slice(0, 3)`, modèle `cal-rythme-equipe-api.test.ts:262`).
    - Relire à la tête `stationDataOf` (`station.ts:27-40`), `removeStationData` (`:123-198`), la boucle de l'étape 6 de `realign.ts` (`:1085-1111`) et sa trace (`:1210`) ; tout écart de numéros avec cette fiche est écrit au journal.
    - Relever la date de l'horloge des essais d'intégration de `cal-pret-fuites` : elle doit différer des marques de 6a et 6b.

#### Étape 1a : Demande 6, rouge d'abord, avant tout autre code

Fichier : `tests/unit/f1a-classement-tables.test.ts`.

1. **« Une table de portée compte absente des exclusions de principe n'est jamais classée reprise. »**
   - Module d'essai `essai`, table `essai_compte (id, account_key)` de portée `account`.
   - Rouge aujourd'hui : `kind: 'carried'` [VÉRIFIÉ].
2. **« Toute table classée reprise a une requête de projet (portée projet ou lien) : aucune reprise sans requête. »**
   - Rouge aujourd'hui : `essai_compte` est reprise, mais `scopeQuery` rend `null` (`select.ts:307-308`).
   - Le commentaire de l'essai dit la conséquence : `verify.ts:110` rendrait `schema_differs`.

Les six essais existants restent verts ; `ui_preferences` reste `excluded`. Après le correctif, rejouer `f1a-*`, `f1b-*`, `f2-*` et `f3*`.

#### Étape I1 : la copie ne quitte jamais le poste, avant tout autre code de CAL-i

Juste après l'étape 1a (elle ne touche que `classifyTables` et ne dépend pas de I1), avant l'étape 1b. Un commit par point, sur les fichiers du sous-bloc « Condition I1 » et ceux de la v3 nommés ici. Texte des essais : « Condition I1 », section « Essais ».

1. **I1-1. Contrat seul.** `src/backend/modules/types.ts` : le champ `unservedTables`, son commentaire (forme exigée : portée projet directe sur `project_id`, sans `via`) et la phrase de `TableScope` (`:405`). Comportement inchangé ; `npm run typecheck` vert, relevé au journal.
2. **I1-2. La table, portée seule.** C'est le point (a) de l'étape 2 de la v3, avancé ici sans le contrat `workcal.ts` :
   - migration `workcal.0004_project_copies` (`workcal/migrations.ts`) et son entrée dans `tests/unit/migrations-frozen.test.ts`, après `:308` (passage simultané avec SM-11, écrit au journal) ;
   - déclaration de `workcal_project_copies` dans `tableScopes` (portée projet directe), **pas encore** dans `unservedTables`, jamais dans `replicatedTables` ;
   - essais rendus faux, relevés rouges au journal puis adaptés : `cal-workcal-portees.test.ts:46` (uniquement), `cal-rythme-equipe-api.test.ts:192`, `migrations-frozen.test.ts` ; ajout de la table à `f1a-classement-tables.test.ts:32` ; essai neuf de `cal-workcal-portees` pour la table de copie.
3. **I1-3. Rouges constatés, relevés au journal, commités.** `tests/unit/cal-pret-non-servie.test.ts` (essais 1 à 6) et les essais de fuite **6a** (un `it` par chemin) de `tests/integration/cal-pret-fuites.test.ts`.
   - Chaque rouge est écrit au journal avec sa raison. Attendus : 6a-1, 6a-3, 6a-4, 6a-6, 6a-7, 6a-9, 6a-11, 6a-12, 6a-14, et `cal-pret-non-servie` 1 à 6. Verts : 6a-2, 6a-5, 6a-8, 6a-10, 6a-13, 6a-15.
   - Les essais sont écrits sans erreur de typage : `unservedTables` existe depuis I1-1 ; `stationDataOf(…).unservedTables`, absent jusqu'à I1-4a, est lu par un type local facultatif. Seul vitest est rouge.
4. **I1-4a. Retrait.** `src/backend/modules/sync/station.ts`, et la déclaration `unservedTables: ['workcal_project_copies']` dans `src/backend/modules/workcal/index.ts`.
   - Constat attendu, écrit au journal : 6a passe au vert **sauf 6a-10** (« réalignement de Marie : copie perdue ») **et 6a-11** ; `cal-pret-non-servie` 1 à 5 passent au vert, 6 reste rouge. C'est la preuve que les essais voient le report.
5. **I1-4b. Report.** `src/backend/modules/sync/realign.ts` (boucle de l'étape 6). Résultat : 6a et `cal-pret-non-servie` entièrement verts, constat au journal.
6. **I1-5. Non-régression rejouée** (liste de « Condition I1 »). Les résultats sont relevés au journal.

Tout autre essai rendu rouge par l'étape I1 est relevé au journal et donne lieu à une Demande ; il n'est jamais modifié en silence. Un essai de SD, de K ou de COORD n'est jamais modifié.

#### Étape 1b : rouges de CAL-i, constatés et commités avant le code

**Données d'essai.** Les dates sont écrites en dur, et l'horloge est injectée en intégration. Exemples tirés de Q5, Q1 et de CAL-k :
- **Paul**, case Alsace-Moselle cochée : le jeudi 2030-12-26 est férié chez lui ; chez Marie, sans la case, il est travaillé.
- **Claire** ne travaille pas du lundi 2026-08-10 au vendredi 2026-08-14. Sa carte est due le lundi 2026-08-17, avec la règle « dans 3 jours ».
  - Avec les jours de Paul, la règle agit le jeudi 2026-08-06 : jeudi 6, vendredi 7 et lundi 17 font 3.
  - Avec les seuls jours de Marie, elle n'agit que le jeudi 13.
- **Équipe de Paul** : elle passe du lundi-vendredi au lundi-jeudi le lundi 2031-09-08.
  - Du 2031-09-01 au 2031-09-14, on compte 5 + 4 = 9 chez Paul et sur la copie.
  - Avec les seuls jours de Marie, on compte 10.
- **Marie nommée** : une carte du projet de Paul est confiée à « Marie » ; Paul n'a aucun jour noté pour elle ; Marie a noté dans « Mes jours de travail » qu'elle ne travaille pas le mercredi après-midi. Pour ce projet, chez Marie comme chez Paul, la carte compte avec l'équipe de Paul.

Ces nombres sont à recompter par la session et à écrire au journal.

**`tests/unit/cal-pret-copie.test.ts`** (domaine pur, `src/core/domain/workcal-lent.ts`).
- Copie de l'équipe, réglée ou au départ, avec ses rythmes datés : le compte du 2031-09-01 au 2031-09-14 vaut 9 sur la copie comme chez Paul.
- `namesInProject`, un cas par source :
  - champ `person` d'un élément, archivé compris, **à la corbeille compris** ;
  - champ du rôle `assignee` de type `text` ;
  - modèle de carte non archivé, l'archivé étant exclu ;
  - étape `assignee` nommée d'un bouton non archivé ;
  - valeur par défaut du champ responsable ;
  - **ressource de la charge en champ texte distinct du responsable** (`resourceField: 'intervenant'`), valeur et valeur par défaut ;
  - champ personne de la fiche du projet : non pris.
- Règle des noms PD-5 ; entre homonymes, la personne à compte.
- La copie ne contient jamais : compte, ligne retirée, qui ou quand, motif.
- L'`id` passe `UUID_PATTERN` et sa version est 4 (pas d'horodatage).
- Les rythmes datés d'une personne sont copiés tels quels. Un compte qui franchit un changement de rythme donne le même résultat chez Paul et sur la copie.
- La lecture stricte refuse la copie pour : un champ inconnu (« motif ») ; une date hors de 2000 à 2999 ; un rythme vide ; un nom de plus de 500 signes ; `data` trop long.
- Résumé (`lentCopySummary`) : les dates sont listées.
- `calendarsForProject` : entrée lisible (`people` vide, `project` rempli), entrée `null` (qui lève), pas d'entrée.
- Les trois états de `ReminderProject.calendarOf` : fonction, `null`, absent.
- `commonStateTables` retire la seule table nommée ; `fileTables` garde ses lignes pour un prêt et un retour, les vide pour un enregistrement, une copie (`copy`), un don définitif et l'absence d'offre ; aucune autre table n'est touchée.

**`tests/integration/cal-pret-jours.test.ts`** (deux postes individuels, Paul et Marie ; Léa quand il le faut).
- **Le prêt écrit la copie** : une ligne pour l'équipe, une par personne.
  - Aucun événement de plus que `relay_given`, aucun événement `workcal.*`.
- **`givePreview`** n'écrit rien (empreinte identique) et rend `workdays` avec ses dates.
- **Un don définitif** n'écrit aucune copie, retire l'ancienne chez le prêteur, et son fichier porte la table vide.
- **Les refus laissent l'empreinte identique** :
  - dossier non réglé, projet supprimé, `relay_busy`, `holding` ;
  - limite `tables` injectée, donc projet trop gros après la collecte.
- **Un disque plein injecté** (`beforeWrite` lève `ENOSPC`) rétablit la copie d'avant.
- **Chez Marie, après « Reprendre »** :
  - `workcal.get().carried` contient le projet ;
  - `readCalendars(db, { projectId })` remplit `project` et rend `people` vide ;
  - pour un autre projet, ou sans paramètre : `project` vaut `null` et les personnes locales servent.
- `readCalendarOf(db, 'Claire', { asOf, projectId })` est égal, jour par jour sur 2026 et 2030, au calendrier de Claire chez Paul. Le 26 décembre 2030 est compris.
- **`rule.claimFired` chez Marie le 2026-08-06 est accepté** ; il est refusé sans la copie.
- **Marie nommée et ayant ses propres jours** : pour ce projet, `readCalendarOf(db, 'Marie', { projectId })` est le calendrier de l'équipe de Paul ; sans `projectId`, ses propres jours.
- **`finance.workload` du projet est identique chez Marie et chez Paul** (répartition et capacité de la période), y compris quand la ressource est un champ texte (« Intervenant ») et pour un élément restauré de la corbeille par Marie.
- `portfolio.workload` chez Marie compte avec les jours de Marie. L'essai constate la limite (Demande I5).
- **Chez Paul** (`gave`) : pas de `carried`. Si Paul change ses jours après le prêt, son compte change, pas celui de Marie.
- **Lecture seule** : `workcal.setTeam` et `workcal.setPerson` chez Marie ne touchent pas la copie.
- **Après « Rendre »** :
  - la copie reste (F3D), et `carried` est toujours rendu ;
  - le retour est appliqué chez Paul sans aucune modification de la copie.
- **Un nouveau prêt** met la copie à jour chez Marie. « Prolonger » ne la change pas.
- **Copie réécrite chez le prêteur pendant un retour attendu** (parcours de `f3-gardes-usage.test.ts:161-176`) : Paul reprend la main, ferme le jeudi 24 décembre, prête à Léa (copie remplacée) ; le retour de Marie est accepté (`mode: 'updated'`), et la ligne de Léa se ferme `superseded`. Même essai avec un don définitif à Léa à la place du prêt (copie retirée).
- **Receveur d'un don définitif** : rien n'est servi ; une copie reçue avant est retirée par la mise à jour.
- **Reprise sans accord** : un prêt **sans destinataire** repris avec un motif (ligne `takeover`), et un prêt adressé à « Léa » repris par Marie avec un motif : la copie est reçue mais ignorée, `carried` est absent, et Marie compte avec ses propres jours (point (k)).
- **Copie illisible** (forgée) :
  - l'entrée vaut `calendar: null` ;
  - `claimFired` refuse avec la phrase ;
  - `finance.workload` compte en jours du calendrier, avec sa phrase.
- **`listRelays`** :
  - chez Marie, `workdays` vaut `'carried'`, ou `'unreadable'` si la copie est illisible ;
  - chez Paul, le champ est absent.
- **Espace individuel puis espace d'équipe** : `isTeamSpace` et la requête de `read.ts` s'accordent.

**`tests/integration/cal-pret-fichier.test.ts`**.
- Un fichier complet est vérifié et appliqué entre deux postes à jour : jamais `schema_differs`.
- Un poste sans `workcal.0004` : `schema_differs`, avec le côté en retard.
- **Fichiers selon leur genre** : le fichier du prêt et celui du retour portent les lignes de copie ; un « Enregistrer » de Paul ou de Marie (avec ou sans offre `copy`), un « Exporter le projet » (`projectfile.build`) et un don définitif portent la table vide, présente dans `counts`.
- **Prêt ouvert avant la mise à jour, rendu après** : Paul et Marie sans `workcal.0004` (simulacre `slice(0, 3)`), Paul prête, Marie reprend ; les deux postes sont mis à jour ; Marie rend ; le retour est accepté chez Paul (`mode: 'updated'`), sans `changed_here`. Chez Marie, avant le retour, aucune copie n'est servie (limite).
- **Copie rendue avant la mise à jour, nouveau prêt après** : Marie a rendu avant la mise à jour ; les deux postes sont mis à jour ; Paul prête de nouveau ; la mise à jour est acceptée chez Marie, la copie est posée, et l'écriture lui est rendue (F3D).
- **Fichiers forgés refusés comme « hostile »** :
  - une ligne de copie d'un autre projet ;
  - un `kind` inconnu ;
  - un `data` qui n'est pas du JSON ;
  - une personne sans nom ;
  - une équipe nommée ;
  - un `id` qui n'est pas un UUID ;
  - deux lignes d'équipe.
- Un JSON qui porte un « motif » est accepté par le fichier, mais la lecture le refuse : c'est « jours non lus ».
- La table de copie est la seule différence de tables reprises : 52 au lieu de 51, sur 64 au plus.

**`tests/integration/cal-pret-fuites.test.ts`** (un chemin par essai).
1. **Compte limité en équipe.** L'espace de Marie passe en équipe ; un compte limité lit le projet.
   - `workcal.get` n'a pas de `carried`.
   - `readCalendars(db, { projectId })` est égal au résultat sans projet.
   - `finance.workload` est identique à celui d'un espace sans copie.
2. **Événements.** Ceux qu'ajoutent `givePreview`, `give`, `take`, la mise à jour et `handBack` (écart avant et après) ne contiennent ni date ni nom de la copie. Aucun événement `workcal.*` n'apparaît chez Marie. L'essai ne porte jamais sur « tous les événements » : les événements d'élément portent déjà des noms et des dates par conception.
3. **Export anonymisé.** Aucun nom de la copie en clair, y compris la variante de casse d'une identité connue. `it.fails` tant que SM-11 n'est pas intégré (Demande I3).
4. **Tableau de bord.** `portfolio.overview` est identique avant et après la reprise. Aucune lecture n'est ajoutée au tableau de bord.
5. **Fichiers ordinaires.** Après le prêt, un « Enregistrer » et un « Exporter le projet » de Paul, puis de Marie, et un don définitif de Paul ne contiennent ni les dates ni les noms de la copie : la table y est vide. En `it`.
6. **Disque des autres postes après le passage en équipe** : essais **6a** (montage direct, écrits en I1-3) et **6b** (parcours réel, écrits à l'étape 1b), un `it` par chemin sur un montage commun. Texte complet et états attendus : « Condition I1 », section « Essais ». En `it`, verts avant l'intégration, jamais `it.fails`. 6b ne cherche en octets qu'une marque que seule la copie contient, jamais le nom de Claire.
7. **Aucune date** dans `ProjectRelayView`, dans les événements ni dans la réponse de `finance.workload` (règle de D-170). `givePreview` reste refusé en équipe.

**`tests/unit-web/cal-pret-ecrans.test.ts`**.
- **`givePreviewView`** :
  - phrase du prêt avec les noms, et liste des dates ;
  - variantes : départ, aucune personne ;
  - phrase du don définitif ;
  - aucune ligne si `workdays` est absent (ancien serveur) ;
  - l'essai de `f3-ecrans.test.ts:166-172` reste vert.
- **`relayWorkdaysLine`** :
  - ligne tenue avec `'carried'` : la phrase cite le prêteur ;
  - `'unreadable'` : sa phrase ;
  - sinon `null` ;
  - `relayBannerText` est inchangé.
- **Bandeau et dates portées** : avec `'carried'`, un seul `workcal.get` sous le compte décidé, après la lecture du droit ; la liste repliable montre les dates de `lentCopySummary`, sans champ modifiable ; sans `'carried'`, aucune lecture ; échec de lecture : sa phrase, jamais d'exception.
- **Les chargeurs nomment le projet** (appels enregistrés) :
  - rappels : un seul `workcal.get`, jamais `projectfile.relays` ; calendrier par projet tenu par un prêt ; copie illisible, donc lignes de ce projet en jours du calendrier, avec la note ;
  - règles d'échéance (`readCalendars`) et repli de `rules-due.ts` ;
  - messages ;
  - `loadDueDays`.
- La fonction de l'e2e qui construit le calendrier est essayée pour les sept jours de la semaine.

**`tests/e2e/cal-pret-jours.spec.ts`** (jour réel, calendrier explicite posé par l'essai ; écran de 1280×813 ; clavier seul ; focus rendu).
- **Calendriers posés.**
  - Paul : équipe sept jours sur sept (`setTeam` sans `rhythms`), fériés retirés pour les années y−1, y et y+1, fermeture à J+1 et J+2.
  - Claire, sans compte : absente à J+3. Sa carte, confiée à Claire, est due à **J+5**.
  - Marie : sept jours sur sept, fériés retirés, aucune fermeture, aucun jour noté pour elle-même.
- **Chez Paul**, « Voir ce qui voyage » avec une date de fin à J+20.
  - La ligne cite Claire.
  - La liste repliable montre J+1, J+2 et J+3.
  - Sans date de fin, la phrase du don définitif.
- **Paul donne, Marie reprend.**
  - Le bandeau de Marie dit que le projet compte avec les jours portés par le prêt de Paul ; ouverte au clavier, sa liste « Dates portées par ce prêt » montre J+1, J+2 et J+3.
  - Son centre de rappels dit « dans 3 jours de travail » : J, J+4 et J+5 comptent (`workdaysLeft`), donc `after` vaut 2 et la ligne n'est ni « demain » ni « au prochain jour de travail » (`compute.ts:62-64`, `reminders-model.ts:43-50`).
  - La carte est « proche » : 2 jours de travail après aujourd'hui, au plus 3 (`SOON_DAYS`, `compute.ts:17` ; `DEFAULT_BOARD_LEAD`, `board-cards.ts:23`). Avec les seuls jours de Marie, on compte 6 jours, dont 5 après aujourd'hui : la carte n'est pas proche.
  - Ces nombres sont recomptés au journal d'après le calendrier posé.
- **Marie rend, Paul reprend la mise à jour.** Son compte est inchangé.

**Essais existants rendus faux**, relevés au journal avant toute modification (uniquement ces assertions).
- `tests/integration/f3-donner.test.ts`
  - `:52-53` : l'empreinte de la base exclut aussi la table de copie, et une assertion propre dit la copie écrite.
  - `:81-82` : même corps hors `workcal_project_copies`, comparé par les tables collectées (le don porte la copie, l'enregistrement la table vide).
- `tests/integration/cal-workcal-portees.test.ts` : uniquement `:46` (portée projet de la copie), en I1-2 ; `:22`, `:45` et `:47-55` restent vrais.
- `tests/integration/cal-workcal-api.test.ts` : `:145-146`, la liste `naming` et l'expression régulière du lecteur unique.
- `tests/integration/cal-rythme-equipe-api.test.ts` : `:192`, l'entrée `workcal.0004_project_copies` (CAL-k est intégré : le passage relève de ce chantier), en I1-2.
- `tests/unit/migrations-frozen.test.ts` : une entrée, en I1-2.

Tout autre essai rendu rouge est relevé au journal et donne lieu à une Demande. Il n'est jamais modifié en silence.

#### Étape 2 : construction, un commit par point, dans cet ordre

- (a) Le contrat `workcal.ts` (`carried`, schéma strict exporté de la copie, commentaire de `project`). La migration, son entrée dans `migrations-frozen` et la déclaration dans `workcal/index.ts` sont faites à l'étape I1 (I1-2 et I1-4a).
- (b) `src/core/domain/workcal-lent.ts` : `namesInProject` (six sources), `buildLentCopy`, `parseLentCopy`, `lentCopySummary`, `calendarsForProject`.
- (c) `workcal/read.ts` : `readCalendars` et `readCalendarOf` avec `projectId` (`people` vide pour un projet tenu par un prêt), `carried`, `carriedStateOf`, la règle « tenu par un prêt » hors équipe et hors reprise sans accord.
- (d) `workcal/lent.ts` : `prepareLentCopy` et `previewLentCopy`.
- (e) Partage : `select.ts` (`LENT_COPY_TABLES`, `commonStateTables`, `fileTables`), `service.ts` (`fileTables` après la collecte, `commonStateTables` à `:308`, commentaire de `FabricateInput.relay`), `update.ts` (`commonStateTables` à `:120`), `shared.ts` (`prepare`), `relay.ts` (`giveProject`, `givePreview`, `listRelays`), le contrat `projectfile.ts`, les deux exceptions de `check-boundaries.mjs`. Après ce point, les essais 6b passent au vert (I1 est déjà là) : constat au journal.
- (f) Consommateurs du serveur : `rules/service.ts`, `finance/service.ts`.
- (g) Consommateurs de l'écran : `renderer/api/workcal.ts`, `use-due-rules.ts`, `rules-due.ts`, `communications/data.ts`, `use-automations.ts`, `use-open-repeats.ts`, `compute.ts`, `reminders/data.ts`, `reminders-model.ts`.
- (h) Écrans du partage : `relay-messages.ts`, `GivePanel.tsx`, `RelayBanner.tsx` (phrase et liste des dates portées).
- (i) `anonymize.ts`, seulement après l'intégration de SM-11 ; sinon Demande I3.
- (j) Essais existants rendus faux.
- (k) Guide 16 et `docs/formats/POSPROJET.md`.
- (l) Journal, Demandes et Limites du lot.

#### Étape 3 : preuve

1. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Vitest ciblé : `cal-`, `f1a-`, `f1b-`, `f2-`, `f3`, `t9-`, `t12-echeances`, `corr-t12`, `a4-`, `tl1b-`, `t7-`, `t11-`, `communications`, `finance`, `portfolio`, `acces-fuites-charge`, `recovery-fields-inventory`, `capture-precablage`, `capture-declarations`, `sync-` (tous), `realign-`, `cal-pret-non-servie`, `extensions-station`, `ui-preferences`, `corr-ui-portee`, `documents-portees`, `connectors-`, `providers-answers`, `dossier-partage`, `doc-versions-recuperation`, `link-ends`, `code-cle-recuperation`, `migrations-frozen`, `access`, `tl2-historique-api`, `backup`.
3. Vitest complet, par tranches. Seule la famille connue du conteneur peut échouer (OneNote et ODB absents, `formats-matrix`, `formats-pieces`).
4. `node scripts/build.mjs`.
5. E2e ciblés : `f1b-signature-fichier`, `f2-partage-dossier`, `f3-relais-projet`, `f3b-fin-de-pret`, `f3b-pret-confirmation`, `f3c-message-inconnu`, `f3d-retour-lecture-seule`, `partage-projet`, `cal-*`, `t12-echeances*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications`, `finance`, `t11-*`, `m1-mots-refus`.
6. **E2e complet**, avec `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`.

Limites de la preuve : l'e2e n'est pas rejoué à une autre date système (`faketime` absent). Rien sous Windows (D-62). Le poste ancien est simulé par un registre de modules réduit, pas par un build d'avant (comme K1).

### Lot CAL-j : échéance du prêt en jours de travail (13 à 24 $ [H])

**Intégré le 2026-11-08 (D-182).**

**Dépendances.**
- **Dépend de** : CAL-b (lecteur unique), CAL-k et CAL-r (rythmes datés), CAL-i intégré et D-180 clos ; F3D intégré.
- **Bloqué par** : aucune question (Q1, Q3, Q4, Q5, Q6 répondues, D-136). La condition « Demande 5 intégrée avant CAL-j » est levée par D-181 : la Demande 5 est l'étape 1a de ce lot.
- **Part** : sous D-181, seul lot CAL actif.
- **UC visés** : UC-42 (prêt d'un projet) et UC-15 (retards), à ne dire « couverts » qu'une fois les essais passés sur le produit assemblé.

**Règles.**
- Les règles sont celles de « Décisions d'ORCH avant CAL-j » ci-dessus ; elles priment.
- Les fichiers sont ceux du bloc « CAL-j » de « Fichiers attribués ».
- Règle des essais commune : horloge figée et `TZ=Europe/Paris` en unitaire et en intégration, dates écrites en dur ; e2e au jour réel avec un calendrier explicite, construit par une fonction pure (`tests/e2e/helpers/cal-pret-calendrier.ts`) essayée en unitaire pour les sept jours de la semaine et pour les jours où un férié tombe à J+1 ou J+3 ; l'attendu est écrit d'après le calendrier posé, jamais recalculé par la fonction essayée.
- Chaque essai neuf est marqué « rouge attendu » ou « [témoin : vert avant et après] » ; le journal écrit « N rouges sur M, témoins nommés » par fichier (précédent CAL-f). Un témoin n'est jamais forcé au rouge.

#### Étape 0 : une ligne de journal par point, aucun code

1. **Tête.** `git fetch --all --prune` ; `git rev-parse HEAD` (à citer) ; `git log --oneline -30`. Sur cette tête : D-180 clos (CAL-i intégré, H1, I3, I4, correctifs) et le commit de lancement D-181. Sinon, STOP.
2. **Registre.** Lignes `CAL-JOURS-DE-TRAVAIL` et `CAL.pret-echeance` présentes (ORCH). Sinon, STOP.
3. **Décisions relues.** D-132, D-136 (Q1, Q3, Q4 (a), Q5 (a), Q6 (a)), D-142, D-158, D-160, D-162, D-164, D-172, D-177, D-180, D-181. La condition « Demande 5 intégrée avant CAL-j » (`:338`, `:384`, `:784`, `:1851`, `:2145`, `:2760`) est levée par D-181 : citer au journal la phrase de D-181 qui la lève. Si elle manque, ou si une réponse manque : STOP.
4. **Chevauchements.** `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : 0 bloquant.
5. **Branches non intégrées (P-8).** `git log --all -S` et `git grep` sur les branches non intégrées : `todayOf`, `relayDue`, `dueText`, `En retard de`, `soonDays`, `clockNow` dans `projectfile/` ; tout commit hors de `HEAD` sur `src/backend/modules/projectfile/relay.ts`, `src/backend/modules/projectfile/lent-guard.ts`, `src/core/domain/project-relay.ts`, `src/core/domain/relay-text.ts`, `src/core/domain/relay-guard.ts`, `src/core/contracts/project-relay.ts`, `src/core/contracts/api/projectfile.ts`, `docs/guide/16-partage-de-projet.md`, `tests/e2e/f3-relais-projet.spec.ts`, `tests/integration/f3-relais-table.test.ts`. Relevé de la rédaction à `20dcb3cc` : aucun, sur 129 branches.
6. **Liste fermée** : bloc « CAL-j », par chemin complet. Noms importés relus avec leur signature : `readCalendarOf(db, name, { asOf, projectId })` (`workcal/read.ts:261`), `ResolvedCalendar` (`workcal-resolve.ts:34`), `countWorkdays`, `isWorkday`, `MIN_DATE`, `MAX_DATE` (`workdays.ts:19-20`, `:236`, `:265`), `toIsoDate`, `addDays` (`dates.ts:13`, `:32`), `session.clockNow()` (`session.ts:186`), `plural` (`text.ts:42`), `frenchHolidays` (`public-holidays.ts:82`). Vérifier que l'exception étendue par ORCH est présente et qu'elle est **la seule** entrée `projectfile/relay.ts → workcal/read.ts` (`exceptionAllows` ne lit que la première, `check-boundaries.mjs:65-66`). Vérifier qu'aucun essai ni contrôle n'interdit à un essai unitaire d'importer `tests/e2e/helpers/` (le contrôle des frontières ne lit que `src`, `check-boundaries.mjs:7`) [À VÉRIFIER].
7. **Annonces P-6 lues** (sans annonce lue, le fichier n'est pas écrit) : COORD (F3, F3B, F3D clos ; `relay.ts`, `project-relay.ts`, `relay-text.ts`, contrats `project-relay.ts` et `api/projectfile.ts`, `f3-relais-table.test.ts`, e2e `f3-relais-projet`, `tests/e2e/helpers/cal-pret-calendrier.ts`, effet de la Demande 5 sur `lent-guard.ts`) ; S (guide 16).
8. **Listes énumérées**, valeur d'avant au journal : `access.test.ts:178` (plafond 85), `RECOVERY_FIELDS`, `EXCEPTIONS` et `BY_SERVICE` de `f3b-garde-inventaire`, `migrations-frozen`, `f1a-sans-migration`, lectures de `m1-mots-refus.spec.ts:165` : inchangées (aucune méthode, table ni lecture neuve). Relever par `grep` **toutes** les assertions sur `projectfile.relays` et `due` et les recompter avec le calendrier de départ. Relevé de la rédaction [RELEVÉ] : appelants de `projectfile.relays` dans `cal-pret-jours`, `cal-pret-fuites`, `t11-ouverture`, `t9-export-api`, `t9-copie-pret`, `t12-echeances-pret`, `t12-echeances-sans-effet`, `f3d-retour-lecture-seule`, `f3-rendre`, `f3-relais-table`, `f3-donner`, `f3-gardes-usage`, `f3-sans-regression`, `f3b-fin-sans-effet`, `f3b-fin-api`, `f1b-cle` (intégration), `corr-t12-reprise` (unit-web), `f3b-fin-de-pret` (e2e) ; assertions sur `due` : `tests/integration/f3-relais-table.test.ts:100`, `:102` ; `tests/integration/f3-rendre.test.ts:174`, `:176` ; `tests/integration/f3b-garde-api.test.ts:46`, `:222` ; `tests/unit/f3b-noyau-garde.test.ts:19-26` ; `tests/unit/f3-noyau-etats.test.ts:49-64` ; `tests/integration/cal-pret-fuites.test.ts:385` (aucune date dans la réponse). Attendu : seules `f3-relais-table.test.ts:100` (`days` 3 → 1 : vendredi 2026-10-30, fin lundi 11-02) et `:102` (texte) deviennent fausses ; `f3-rendre.test.ts:174` (`later`, texte) et `:176` (`overdue`, 3 : mercredi 2, jeudi 3, vendredi 4 décembre) restent vraies ; `cal-pret-fuites.test.ts:385` reste vrai (`due` construit champ par champ).
9. **E2e au jour réel** : `inDays` en jour **UTC** (`toISOString().slice(0, 10)`) dans `f3-relais-projet.spec.ts:103`, `f3b-fin-de-pret.spec.ts:79`, `f3b-pret-confirmation.spec.ts`, `f1b-signature-fichier.spec.ts`, `f3d-retour-lecture-seule.spec.ts` [RELEVÉ] ; tous à 5 jours ou plus, donc encore acceptés après la Demande 5. Bandeau et liste vérifiés par `toContainText` : aucune assertion ne lit « En retard de » ni « À rendre le » [RELEVÉ `grep`]. Seul `f3-relais-projet.spec.ts` est réécrit (une assertion neuve sur l'échéance) ; `f3b-fin-de-pret.spec.ts` n'a aucune assertion d'échéance : rejoué sans retouche.
10. **Fichiers communs** : `check-boundaries.mjs` (écrit par ORCH), `docs/CONTRACTS.md` (ORCH) ; aucun autre écrivain actif de `contracts/api/projectfile.ts`, du guide 16 ni de `tests/e2e/helpers/` [À VÉRIFIER].
11. **Points propres au lot.**
    - Fuseau du conteneur (`date +%Z`, `echo $TZ`) et présence de `faketime` (absent aux lots précédents).
    - Essais qui fixent une horloge entre 22:00Z et 23:59Z et appellent `projectfile.give`, `projectfile.extend`, `projectfile.relays` ou une écriture gardée par F3B : relevés au journal (leur jour change si le processus est à Paris). Relevé de la rédaction : aucun dans `f3*`, `f3b*`, `f3d*`, `cal-pret*`, `partage*` [RELEVÉ].
    - Faux `WorkspaceSession` des essais qui atteignent `todayOf` sans `clockNow` : relevés (`grep`) ; tout cas trouvé est une Demande, jamais une retouche silencieuse.
    - Relire la raison de fermeture d'une ligne `holds` après « Rendre » et `heldByLend` (`read.ts:198-202`) : une ligne `holds` + `lend` **ouverte** est la plus récente.
    - Durée relevée de `cal-pret-jours.spec.ts` au dernier e2e complet (journal de D-180) : elle sert à borner la garde de minuit de l'e2e neuf.

#### Étape 1a : Demande 5, rouge d'abord, avant tout autre code

Fichier neuf : `tests/integration/cal-pret-aujourdhui.test.ts` (vrais modules, deux postes, horloge injectée par poste, montage `relayKit` de `tests/integration/f3-montage.ts`). `process.env.TZ = 'Europe/Paris'` fixé en tête du fichier et dans `beforeAll`, rétabli dans `afterAll` (précédent `backup-schedule-echeances.test.ts:19-27`).

Essais nommés, un `it` chacun ; rouge attendu entre crochets :
0. « précondition : le processus compte à l'heure de Paris » — `new Date('2026-07-01T22:30:00.000Z').getDate()` vaut 2. [témoin : vert avant et après ; sans lui, les rouges ne prouvent rien]
1. « à 00:30 heure de Paris le 2 juillet 2026, le jour du poste est le 2 juillet » — horloge `2026-07-01T22:30:00.000Z`, `todayOf(session)` vaut `2026-07-02`. [rend `2026-07-01`]
2. « à 00:30 heure de Paris le 2 décembre 2026 (heure d'hiver), le jour du poste est le 2 décembre » — horloge `2026-12-01T23:30:00.000Z`. [rend `2026-12-01`]
3. « à 23:30 heure de Paris le 1er juillet, le jour du poste reste le 1er juillet » — horloge `2026-07-01T21:30:00.000Z`. [témoin : vert avant et après]
4. « à 00:30 le 2 juillet, une date de fin d'hier est refusée par le don, et rien n'est écrit » — `projectfile.give` avec `until: '2026-07-01'` : `date_invalid`, empreinte de la base et dossier partagé identiques. [accepté]
5. « à 00:30 le 2 juillet, une date de fin d'aujourd'hui est acceptée et la liste dit « À rendre aujourd’hui » » — `until: '2026-07-02'` (jeudi, travaillé) : `due` vaut `{ state: 'today', text: 'À rendre aujourd’hui' }`. [`upcoming`, « À rendre le 02/07/2026 »]
6. « le lendemain de l'échéance à 00:30, la liste dit le retard » — don à `2026-07-01T08:00:00.000Z` avec `until: '2026-07-01'` (mercredi), puis horloge `2026-07-01T22:30:00.000Z` : `due` vaut `{ state: 'overdue', days: 1 }` chez Paul. [`today`] L'assertion ne lit pas le texte : il change à l'étape 2 ; `days` vaut 1 en jours du calendrier comme en jours de travail (jeudi).
7. « à 00:30 le 2 juillet, « Prolonger » refuse une date d'hier » — `projectfile.extend` avec `until: '2026-07-01'` : `date_invalid`. [accepté]
8. « le lendemain de l'échéance à 00:30, la confirmation de celui qui a prêté dit le retard » — même montage que 6 ; une écriture de Paul dans le projet est refusée (`lent_confirmation_required`) avec `overdueDays: 1`, et `lentWindowText` sur ces détails contient « il devait être rendu le 01/07/2026 ». [`overdueDays: 0`, « jusqu’au 01/07/2026 »]
9. « chez Marie aussi : le lendemain de l'échéance à 00:30, sa ligne dit le retard » — Marie reprend le prêt (adressé), horloge de Marie à `2026-07-01T22:30:00.000Z` : `due.state` vaut `overdue`. [`today`]

Puis, dans l'ordre : rouges constatés au journal (raison de chaque rouge ; « 7 rouges sur 9, témoins 0 et 3 »), commités et poussés ; correctif de `todayOf` (`relay.ts:62-65`, import de `toIsoDate`) ; vert constaté ; rejouer `f3`, `f3b-`, `f3d-`, `f1b-`, `f2-`, `cal-pret-`, `t12-echeances-pret` ; tout autre rouge est relevé au journal et donne une Demande.

#### Étape 1b : rouges de CAL-j, constatés et commités avant le code

Données : dates écrites en dur, `TZ=Europe/Paris`, horloge injectée ; les nombres sont recomptés par la session et écrits au journal. Toutes les phrases attendues portent l'apostrophe typographique ’ (U+2019), jamais l'apostrophe droite.

1. **`tests/unit/cal-pret-echeance.test.ts`** (neuf, domaine pur). Rouge attendu : `relayDue` ignore le calendrier, `dueText` ne connaît ni « jour de travail » ni « tombe un jour non travaillé », et le module `tests/e2e/helpers/cal-pret-calendrier.ts` n'existe pas.
   - Q4 : fin vendredi 2026-08-07, lundi à vendredi : samedi 08 et dimanche 09 → `{ state: 'overdue', days: 0, counted: 'workdays' }`, « En retard » ; lundi 10 → 1, « En retard de 1 jour de travail (jours de l’équipe) » ; mardi 11 → 2, « En retard de 2 jours de travail (jours de l’équipe) ».
   - Q1 (fermeture), Q7 (Ascension 2027, gardée puis retirée), CAL-k (rythme daté 2031), Q6 (demi-journée : 2) : les exemples des décisions.
   - Jours restants : vendredi 2026-10-30 → fin lundi 11-02 : `upcoming`, 1 ; mercredi 11-04 : `upcoming`, 3 ; jeudi 11-05 : `later`, 4.
   - Fin le samedi 2026-08-08 : vendredi 07 → `upcoming`, 0, « À rendre le 08/08/2026 : tombe un jour non travaillé (jours de l’équipe) » ; samedi 08 → « À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe) » ; lundi 10 → « En retard de 1 jour de travail (jours de l’équipe) ».
   - Les trois origines (équipe, projet, départ) et leurs mots exacts ; aucun « (s) » ; jamais « absence » ; **aucune apostrophe droite (U+0027) dans aucune phrase rendue par `dueText`** (assertion ajoutée au même `it`).
   - Jours non lus (`null`) → `counted: 'calendar'`, « En retard de 4 jours (jours du calendrier) » pour fin 2026-08-07 vue le 11.
   - Bornes :
     - fin `3026-08-10` vue le 2026-08-11 → `later`, `counted: 'calendar'`, « À rendre le 10/08/3026 », aucune exception ;
     - fin `1999-12-30` vue le 2000-01-03 → `overdue`, 4, `counted: 'calendar'`, « En retard de 4 jours (jours du calendrier) » ;
     - fin `0999-12-31` vue le 2026-08-11 (date réelle pour `isRealDate`, hors de 2000 à 2999) → `overdue`, `counted: 'calendar'`, aucune exception ;
     - fin `0001-01-01` → `{ state: 'none', days: 0 }`, sans `counted` (`isRealDate` faux) [témoin : vert avant et après] ;
     - **retard long, toujours en jours de travail** : calendrier sept jours sur sept sans férié (`createWorkCalendar({ weekdays: [1, 2, 3, 4, 5, 6, 7] })`), fin 2026-08-07 vue le 2029-08-10 → `{ state: 'overdue', days: 1099, counted: 'workdays' }`, « En retard de 1099 jours de travail (jours de l’équipe) », jamais « jours du calendrier » ;
     - jours restants au-delà de 3 ans : même calendrier, vu le 2026-08-11 : fin 2029-08-11 → `later`, 1096, `counted: 'workdays'` ; fin 2029-08-12 → `later`, 1097, `counted: 'calendar'`, « À rendre le 12/08/2029 ».
   - Sans calendrier : résultat identique au code d'avant (`toEqual` sur les cas de `f3-noyau-etats.test.ts:50-57`, sans champ ajouté). [témoin : vert avant et après]
   - Garde de F3B inchangé : fin vendredi 2026-08-07, aujourd'hui samedi 08 → `lentVerdict(…).overdueDays` vaut 1, et `lentWindowText` dit « il devait être rendu le 07/08/2026 ». [témoin : vert avant et après]
   - Aucune lecture de l'horloge (`Date.now` et `new Date()` sans argument espionnés : aucun appel). [témoin : vert avant et après]
   - **Calendrier de l'e2e** (`pretCalendars(J)` de `tests/e2e/helpers/cal-pret-calendrier.ts` : paramètres de `workcal.setTeam` de Paul, sept jours sur sept, fériés de métropole retirés pour y−1, y et y+1 où y est l'année de J, fermé à J et à J+2 ; de Marie, même chose sans fermeture), converti en calendrier par `calendarFor(null, …)` et lu par `isWorkday` : chez Paul, J et J+2 non travaillés, J+1 et J+3 travaillés ; chez Marie, J à J+3 travaillés. Pour J = chacun des sept jours du lundi 2031-03-10 au dimanche 2031-03-16 ; J = 2031-12-29 (J+3 = 1er janvier 2032) ; J = 2031-12-31 (J+1 = 1er janvier 2032) ; J = vendredi 2031-04-11 (J+3 = lundi de Pâques 2031-04-14) ; J = lundi 2031-05-05 (J+3 = 8 mai). Une construction qui oublie les fériés de l'année suivante, ou ceux de l'année de J, échoue.
2. **`tests/integration/cal-pret-echeance-serveur.test.ts`** (neuf ; deux postes, Paul et Marie, Léa quand il le faut ; vrais modules). Rouge attendu : la liste compte en jours du calendrier.
   - **Chez Paul** : équipe lundi à vendredi (`workcal.setTeam` sans `rhythms`), fermée le lundi 2026-08-10 ; prêt à Marie jusqu'au vendredi 07 (don le lundi 03) : samedi 08, dimanche 09 et lundi 10 → « En retard » ; mardi 11 → 1 ; mercredi 12 → 2.
   - **Paul sans réglage** : lundi 10 → « En retard de 1 jour de travail (lundi à vendredi, jours de départ) ».
   - **Chez Marie, copie lisible** : mêmes nombres que Paul, « (jours du projet) » ; l'équipe de Marie (lundi à vendredi, sans fermeture) donnerait 2 le mardi 11.
   - **Noms : un prêt ne compte jamais avec les jours d'une personne** (même équipe de Paul ; avant le prêt, « Paul » et « Marie » sont nommés responsables de deux éléments du projet, et Paul note des jours pour « Paul » (le nom de son compte) et pour « Marie » (sans compte), non travaillés le mardi 11 ; la copie porte donc ces deux personnes) : le mardi 11, la ligne de Paul dit « En retard de 1 jour de travail (jours de l’équipe) » et celle de Marie « En retard de 1 jour de travail (jours du projet) ». Une mise en œuvre qui passerait `counterpart_name` ou le nom du compte du poste dirait « En retard » sur l'un des deux postes.
   - **Marie a noté ses propres jours** (« Mes jours de travail », ne travaille pas le mardi 11) : rien ne change pour ce prêt (« y compris pour l'échéance du prêt »).
   - **Instantané** : Paul ferme le mardi 11 après le prêt ; mercredi 12 : 1 chez Paul, 2 chez Marie (point à dire).
   - **Alsace-Moselle** (exemple de CAL-i) : fin mardi 2030-12-24, vu le vendredi 27 : 1 chez Paul, 1 chez Marie avec la copie, 2 sans.
   - **Copie illisible** (ligne de `workcal_project_copies` forgée en base) : `counted: 'calendar'`, « En retard de 4 jours (jours du calendrier) », aucune exception ; `workdays: 'unreadable'` inchangé.
   - **Prêt d'avant la mise à jour** (copie retirée en base, ligne `holds` gardée ; chez Marie, Marie notée absente le mardi 11 et « Paul » noté absent le mardi 11) : Marie compte avec l'équipe de son poste, lundi 10 → 1, mardi 11 → 2, « (jours de l’équipe) » (limite figée ; une personne n'y sert jamais).
   - **Date de fin un samedi** (`until: '2026-08-08'`) : acceptée telle quelle ; `until_date` du poste et `until` de l'offre du fichier valent `2026-08-08` [témoin : vert avant et après] ; « tombe un jour non travaillé » chez Paul et chez Marie [rouge].
   - **Prolonger** : Marie prolonge au jeudi 2026-08-13 le mardi 11 → `{ state: 'upcoming', days: 2, counted: 'workdays', text: 'À rendre le 13/08/2026' }` [rouge par `counted`] ; la ligne de Paul garde sa date et dit « En retard de 1 jour de travail (jours de l’équipe) » [rouge].
   - **Reprise sans accord** par Léa (prêt adressé à Marie, motif) : `due.state` vaut `none` chez Léa. **Rendre** : la ligne de Marie fermée, `none`. [témoin : vert avant et après]
   - **Bornes** : `until_date` de Paul forcé en base à `3026-08-10` puis à `1999-12-30` : aucune exception, `counted: 'calendar'`, les autres lignes jugées [rouge par `counted`].
   - **Forme de la réponse** : pour chaque ligne, les clés de `due` sont incluses dans `{ state, days, text, counted }` (jamais `off` ni `origin`), et `JSON.stringify` de la réponse ne contient aucune date de la copie [témoin pour la seconde partie, vert avant et après ; la première est rouge si `counted` manque à une ligne ouverte comptée].
   - **Lire n'écrit rien** : aucun événement, empreinte de la base identique avant et après trois appels. [témoin : vert avant et après]
   - **Garde de F3B** : une écriture de Paul le lundi 10 donne `overdueDays: 3` (jours du calendrier, inchangé). [témoin : vert avant et après]
   - Le refus d'un paramètre en trop n'est pas réécrit : `f3-relais-table.test.ts:107-109` le prouve déjà (rejoué).
3. **`tests/unit/guide-cal-pret-echeance.test.ts`** (neuf). Rouge attendu : le guide 16 dit « En retard de 3 jours » sans « de travail ».
   - le guide dit « En retard de 3 jours de travail », « En retard » sans nombre, « tombe un jour non travaillé » et « la date n’est jamais déplacée » ;
   - la section « Jours de travail portés par un prêt » cite l'échéance du prêt **dans une phrase à part**, sans toucher les phrases gardées par `guide-cal-pret-jours.test.ts:43-48` ; aucune clé technique ni accent grave dans la section (`:49-52`) ;
   - aucune apostrophe droite dans les phrases d'écran citées par le guide.
4. **`tests/e2e/cal-pret-echeance.spec.ts`** (neuf ; jour réel J, `isoToday` ; écran de 1280×813 ; clavier seul pour « Prolonger », focus rendu ; calendriers posés par `pretCalendars(J)`).
   - **Garde de minuit** [P] : au début de l'essai, si l'heure locale est à 10 minutes ou moins de minuit, attendre minuit plus 5 secondes avant de calculer J (attente bornée à 10 minutes, comprise dans `test.setTimeout`, porté à 480 000 + 600 000 ms) ; avant le don de « Bureau » et avant chaque assertion qui dépend d'« aujourd'hui », vérifier que `isoToday()` vaut toujours J, sinon échec avec le message « minuit franchi pendant l'essai : rejouer ». Limite écrite. Si la durée relevée à l'étape 0 dépasse 10 minutes, la borne est portée à cette durée et le journal le dit.
   - Calendriers posés : Paul : sept jours sur sept (`workcal.setTeam` sans `rhythms`), fériés retirés pour y−1, y et y+1, équipe fermée à J et à J+2 ; Marie : sept jours sur sept, fériés retirés, aucune fermeture, aucun jour noté pour elle-même.
   - Paul prête « Déménagement » à Marie jusqu'à J+2, et « Bureau » jusqu'à J.
   - Chez Paul, liste « Prêts et dons de ce poste » : « À rendre le ‹J+2› : tombe un jour non travaillé (jours de l’équipe) » et « À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe) » ; bandeau de « Bureau » : « Chez Marie jusqu’au ‹J›. À rendre aujourd’hui : tombe un jour non travaillé (jours de l’équipe) ».
   - Marie reprend les deux : mêmes phrases avec « (jours du projet) » ; avec ses seuls jours, J et J+2 seraient travaillés et la phrase absente.
   - Marie prolonge « Déménagement » à J+3, au clavier : sa ligne dit « À rendre le ‹J+3› » sans « tombe un jour non travaillé » ; la ligne de Paul garde J+2.
   - Rouge constaté **avant le code** sur le build de la tête après l'étape 1a (arbre de travail séparé, `node scripts/build.mjs`) : la phrase « tombe un jour non travaillé » est absente. Écrit au journal (CAL-h ne l'avait constaté qu'après coup).
   - Limite écrite : le retard ne s'observe pas en e2e (l'horloge du processus principal n'est pas injectable : Demande 13, « horloge e2e non retenue » par D-142 ; `judgeUntil` refuse une date passée) ; il est prouvé en intégration.
5. **Assertions existantes rendues fausses**, relevées au journal **avant** modification : `tests/integration/f3-relais-table.test.ts:100` (`days: 3` devient `1`) et `:102` (« En retard de 3 jours » devient « En retard de 3 jours de travail (lundi à vendredi, jours de départ) »). Tout autre rouge : relevé au journal et Demande J…, jamais modifié en silence.
6. **E2e réécrit avec un calendrier explicite** : `tests/e2e/f3-relais-projet.spec.ts`, et lui seul — `inDays` (`:103`) au jour local (`isoToday` puis `addDays`) ; dans le parcours 1, calendrier de `pretCalendars` posé sur le **seul poste de Paul**, juste après `ensureTestVault` (`:123`) et avant le don, sans déplacer aucune étape ; une assertion sur la ligne de Paul de « Prêts et dons de ce poste » (à côté de `:152`) : « À rendre le ‹date› » sans « tombe un jour non travaillé ». Chez Marie, la ligne compte avec la copie portée, donc avec ce calendrier : aucune pose chez Marie (son espace est créé après le don, `:160`). Les autres assertions ne changent pas. `tests/e2e/f3b-fin-de-pret.spec.ts` n'a aucune assertion d'échéance : il n'est pas réécrit (rejoué).
7. **Rejoués sans retouche** (si l'un rougit : relevé au journal, Demande J…) : `f3-noyau-etats`, `f3b-noyau-garde`, `f3-rendre`, `f3-relais-table` (hors `:100`, `:102`), `f3b-garde-api`, `f3-horloges`, `f3b-garde-inventaire`, `f3b-sans-effet`, `f3b-fin-sans-effet`, `f3-ecrans`, `f3b-ecrans`, `f3b-textes`, `f3d-ecrans`, `cal-pret-*`, `guide-cal-pret-jours`, `t12-echeances-pret` ; e2e `cal-pret-jours`, `f3b-fin-de-pret`, `f3b-pret-confirmation`, `f3d-retour-lecture-seule`, `f1b-signature-fichier`, `partage-projet`, `m1-mots-refus`.

Journal de l'étape 1b : par fichier, « N rouges sur M, témoins nommés », et la raison de chaque rouge.

#### Étape 2 : construction, un commit poussé par point, dans cet ordre

- (a) Noyau : `src/core/domain/project-relay.ts` — `RelayDue` gagne trois champs facultatifs : `counted` (`'workdays' | 'calendar'`), `off` (la date de fin n'est pas travaillée) et `origin` (`'team' | 'project' | 'default'`) ; type neuf `RelayDays = { calendar: WorkCalendar; origin: 'team' | 'project' | 'default' }` ; `relayDue(until, today, days?)` : `days` absent, comme avant ; `null`, jours non lus (jours du calendrier, `counted: 'calendar'`) ; `RelayDays`, retard et jours restants en jours de travail dans 2000 à 2999, jours restants seulement jusqu'à `addYears(today, RELAY_LIMITS.maxYears)`, `RangeError` attrapée : repli en jours du calendrier pour cette ligne. `src/core/domain/relay-text.ts` — `dueText` et ses mots (apostrophe ’). `src/core/contracts/project-relay.ts` — commentaires de `RELAY_LIMITS.soonDays` (jours de travail quand le calendrier est lu) et `maxYears` (borne aussi le compte des jours restants).
- (b) Serveur : `listRelays` (`relay.ts:67-98`) — pour chaque ligne ouverte d'un prêt daté, `readCalendarOf(session.db, null, { asOf: today, projectId })`, une lecture par projet et par appel ; erreur (dont `carried_unreadable`) → `null` ; origine `person` (impossible avec `null`) → `null`, jamais les jours d'une personne ; `due` construit champ par champ (`{ state, days, ...(counted ? { counted } : {}), text }`). Contrat : `ProjectRelayView.due.counted` facultatif et commentaire de `due` (`contracts/api/projectfile.ts:235-236`).
- (c) Assertions rendues fausses (`f3-relais-table.test.ts:100`, `:102`) ; e2e `f3-relais-projet` réécrit ; `tests/e2e/helpers/cal-pret-calendrier.ts` écrit à l'étape 1b, inchangé ici sauf rouge relevé.
- (d) Guide 16 (passages attribués) : bandeau et liste (« En retard de 3 jours de travail (jours de l’équipe) », « En retard » sans nombre, « tombe un jour non travaillé », la date n’est jamais déplacée ; jours de l’équipe chez celui qui prête, jours portés chez celui qui tient le projet ; jours du calendrier quand ils ne se lisent pas) ; une phrase à part dans « Jours de travail portés par un prêt » ; « Limites connues » (instantané : deux nombres possibles ; prêt d'avant la mise à jour : jours de l'équipe de l'emprunteur).
- (e) Journal, Demandes (J1 à J3) et Limites du lot.

#### Étape 3 : preuve

1. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, puis `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` à 0 bloquant.
2. Vitest ciblé : `cal-pret-`, `cal-`, `f3`, `f3b-`, `f3d-`, `f1b-`, `f2-`, `guide-`, `t9-`, `t11-ouverture`, `t12-echeances`, `corr-t12`, `a4-`, `access`. Puis complet, par tranches (`--maxWorkers=2`) ; seule la famille connue du conteneur peut échouer (OneNote et ODB absents, `formats-matrix`, `formats-pieces`), écrite sans être corrigée.
3. `node scripts/build.mjs`.
4. E2e ciblés : `cal-pret-echeance`, `cal-pret-jours`, `f3-relais-projet`, `f3b-fin-de-pret`, `f3b-pret-confirmation`, `f3c-message-inconnu`, `f3d-retour-lecture-seule`, `f1b-signature-fichier`, `partage-projet`, `m1-mots-refus`, `cal-*`.
5. **E2e complet** sur le build final : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`. Échecs propres au conteneur (`documents-one`, `imports-access`) écrits.
6. Limites de la preuve : la Demande 5 n'est prouvée qu'en intégration (fuseau fixé ; le conteneur est à son propre fuseau) ; le retard n'est pas observé en e2e ; l'e2e neuf dépend de l'heure réelle près de minuit (garde écrite) ; `faketime` absent : pas de rejeu à une autre date système ; rien sous Windows (D-62).
7. Restitution : UC, fichiers, commandes et nombres, limites, Demandes J, points à dire au propriétaire.

**Estimation** : 13 à 24 $ [H], hypothèse non calibrée, probablement basse. L'ancienne fiche disait 8 à 15 $ ; s'y ajoutent la Demande 5 (étape 1a, neuf essais : + 2 à 4 $), un e2e neuf et sa fonction de calendrier essayée, un e2e réécrit, le repli par ligne (copie illisible, bornes) et les cas « noms ». Repères : CAL-e 18 à 32 $, CAL-f 15 à 28 $ ; CAL-j n'a ni table, ni migration, ni méthode, ni écran neuf.

### Lot CAL-l : cadence en jours de travail et changement de la façon de compter, charge partagée d'un projet emprunté, mots du calendrier de départ (46 à 81 $ [H])

**Dépendances.**
- **Dépend de** : CAL-a à CAL-k et CAL-r intégrés (D-182), dont CAL-f (bouton, échéance « N jours après »), CAL-h (F3), CAL-i (copie portée) et CAL-j (mots du prêt).
- **Bloqué par** : aucune question. D-183 répond à F2, à I5 et aux mots ; D-184 répond à QL-1 à QL-6 ; D-136 Q1, Q3, Q4 (a), Q5 (a) et Q6 (a) s'appliquent. Ce que ces réponses ne tranchent pas est marqué [P].
- **Part** : sous D-185, seul lot CAL actif, après la relecture adverse ciblée de la révision QL-3.
- **UC visés** : UC-16 (répétitions du tableau), UC-21 (charge partagée), UC-42 (projet prêté), UC-36 (lecture partielle sans fuite) ; UC-15, UC-18 et UC-19 par les mots seulement. Ils ne sont à dire « couverts » qu'une fois les essais passés sur le produit assemblé.

**Règles.**
- Les règles sont celles de « Décisions d'ORCH avant CAL-l », et elles priment. Les fichiers sont ceux du bloc « CAL-l » de « Fichiers attribués ».
- Règle des essais commune : horloge figée et `TZ=Europe/Paris` en unitaire et en intégration, avec des dates écrites en dur. Les e2e tournent au jour réel J (`isoToday`, `tests/e2e/app.ts:143-146`), avec un calendrier explicite construit par des fonctions pures (`tests/e2e/helpers/cal-l-calendriers.ts`). Ces fonctions sont essayées en unitaire pour les sept jours de la semaine, et pour les jours où un férié ou un changement d'année tombe dans la fenêtre. L'attendu est écrit d'après le calendrier posé, jamais recalculé par la fonction essayée.
- Chaque essai neuf est marqué « rouge attendu » ou « [témoin : vert avant et après] ». Le journal écrit, par fichier, « N rouges sur M, témoins nommés ». Un témoin n'est jamais forcé au rouge.
- Toute phrase attendue porte l'apostrophe ’ (U+2019), et aucune phrase rendue n'a d'apostrophe droite (une assertion par fichier d'écran).
- Un poste ancien est simulé par le module `automations` sans `automations.0004` et avec le code d'aujourd'hui (précédent `cal-pret-fichier.test.ts:110-111`). Un récepteur à contrat ancien est simulé comme dans `b2-champs-deux-postes.test.ts:129-160` (schémas d'avant pour `automation.saveRepeat` et `automation.setDueRepeat`, recopiés dans l'essai neuf, sans toucher au précédent). Les opérations d'un poste ancien ou en retard sont jouées au point par appels directs des méthodes, rejeu de source `'point'`, sans l'écran. Un vrai poste d'avant n'est pas observable, faute de build d'avant : c'est une limite.

#### Étape 0 : une ligne de journal par point, aucun code

1. **Tête.** `git fetch --all --prune` ; `git rev-parse HEAD` (à citer) ; `git log --oneline -30`. Cette tête doit contenir D-183 (`577ac28d`), D-184 (`ad65bfc5`) et le commit de lancement D-185. Sinon, STOP.
2. **Registre.** Lignes `CAL-JOURS-DE-TRAVAIL` (lots CAL-a à CAL-l), `CAL.cadence-jours` (avec le changement de la façon de compter), et la mention I5 sur `CAL.charge-jours` (ORCH). Sinon, STOP.
3. **Décisions relues.** D-112 (P7), D-132, D-136 (Q1, Q3, Q4 (a), Q5 (a), Q6 (a)), D-142, D-156 (c), D-158, D-164, D-166, D-170, D-172, D-174 (K1), D-177, D-179, D-180, D-181, D-182, D-183, D-184, D-185. Citer au journal, mot pour mot, D-183 (1), (2), (3) et (4), et D-184 QL-1 à QL-6 (fiche `:49-56`). Si une réponse manque : STOP.
4. **Chevauchements.** `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : 0 bloquant.
5. **Branches non intégrées (P-8).** `git log --all --not HEAD -S` sur `'workday'`, `hors fériés`, `jours de départ`, `automations.0004`, `isOccurrenceOf`, `computeSharedWorkload`, `carriedStateOf`, `templateAssignee`, `modeChange`, `Changer la façon de compter` ; et tout commit hors de `HEAD` sur les fichiers du bloc. Le relevé de la rédaction est dans « Lancement ».
6. **Liste fermée** : bloc « CAL-l », par chemin complet. Signatures relues : `readCalendarOf(db, name, { asOf, projectId })` (`workcal/read.ts:261`), `readCalendars` (`:247`), `carriedStateOf` (`:218`), `calendarFor`, `countWorkdays`, `addWorkdays` (`workdays.ts:285`), `isWorkday`, `MIN_DATE`, `MAX_DATE` (`workdays.ts:19-20`), `initialFieldValues` (`fields.ts:102`), `findType` (`method-model.ts`), `dueDaysFrom` (`automation-run.ts:131`), `templateAssignee` (`:224`), `loadDueDays` (`use-automations.ts:77`), `WorkloadDaysParam` (`finance/workload.ts:78`), `callInfo().replaySource` (`session.ts:254-258`) ; pour le geste : `planOpening` (`automation-repeat.ts:75`), `firstOnOrAfter` et `occurrenceAt` (`automation-dates.ts:74`, `:143`), `lastOn` (`service.ts:215`), `isNearDay` et `TODAY_SKEW_DAYS` (`automation-limits.ts`), `Modal` et sa pile de dialogues (`src/renderer/components/ui.tsx:115-127`, `:138`), `createMissed` (`automation-open.ts:243`), `notApplicable` (`automation-repeat-messages.ts:82`), `advanceSeries` et `automation_due_occurrences` (`service.ts:613-626`, `automations/migrations.ts:92-104`). Vérifier que les deux exceptions d'ORCH sont présentes et **seules** sur leur couple de fichiers.
7. **Annonces P-6 lues** (sans annonce lue, le fichier n'est pas écrit) : COORD (T11, CORR-MIGRATIONS-FIGEES, F3, E, T8 clos), R, SEC, S.
8. **Listes énumérées**, valeur d'avant au journal :
   - Attendues **inchangées** : plafond de `access.test.ts:178` ; `RECOVERY_FIELDS` (`automation.saveRepeat` et `automation.setDueRepeat` : `none()`) ; `EXCEPTIONS` et `BY_SERVICE` de `f3b-garde-inventaire` ; `f1a-sans-migration` (il ne lit que les migrations du module `projectfile`, `:28-33` [LU]) ; `DUE_METHODS` ; `t12-echeances-ecrans-sources` ; `SCANNED` et méthodes permises de `t11-balayage.test.ts:40-52` (aucun appel neuf dans `automation-run.ts`) ; fichiers permis de `t5-modeles-creation.test.ts:180-190` (le noyau neuf ne nomme ni `board_card_template` ni `board.getTemplates`) ; `d3-terminee-sans-effet.test.ts:120-131` (aucune lecture neuve de « Terminé ») ; balayages `*-sans-effet` ; libellés du Journal (`action-labels.ts`, `journal-csv-libelles.test.ts` : aucun type neuf) ; droits de `automation.saveRepeat` et `automation.setDueRepeat` (`catalog.ts:873`, `:876`).
   - Attendues **changées**, une entrée chacune : `migrations-frozen.test.ts` (entrée neuve `automations.0004_barriere_jours_travail`) et `t11-migration.test.ts:31`, `:32` et `:69` (listes des migrations du module). Les essais de l'espace de référence (`sm02-espace-reference`, `sm11-espace-avant-studio`) comparent des contenus rangés, et sont attendus inchangés [LU].
   - Relever par `grep` **toutes** les assertions qui figent les éléments suivants :
     - « jours de départ » : 10 fichiers, 21 lignes [RELEVÉ] ; s'y ajoute `cal-jours-equipe-ecran.test.ts:60` (« sans réglage, l'équipe travaille du lundi au vendredi ») ;
     - « jours de l’équipe » obtenu avec le départ dans les boutons et répétitions, qui passent par `dueDaysFrom` sans réglage : `cal-gestes-ecrans.test.ts:46`, `:58`, `:64` et `:183` (calendriers sans équipe [RELEVÉ]) ; `cal-gestes-repetitions.test.ts:59`, `:172`, `:192`, `:297`, `:317`, `:372`, `:378` et `:451` ; `cal-echeance-repetee-jours` (unit-web, intégration et e2e) ; `cal-gestes-jours.spec.ts` [À VÉRIFIER : seulement celles dont rien n'est réglé] ;
     - `REPEATS_HELP` : `cal-gestes-ecrans.test.ts:117-119` (R1-5, R2-2) et `t11-repetition-ecrans` ;
     - `TEAM_PHRASE`, `ONLY_RECORDED_NOTE` et les guides : `cal-gestes-ecrans.test.ts:120-132`, `cal-jours-equipe-ecran.test.ts:39-69`, `cal-jours-equipe.spec.ts:50`, `guide-cal-pret-jours.test.ts:31-36` ;
     - `everyText`, `dueEveryText`, la case « Répéter l’échéance » : `t11-repetition-ecrans`, `t11-echeance-ecrans`, `t11-repetition.spec`, `t11-echeance.spec` ;
     - la forme des paramètres de `automation.saveRepeat` et `automation.setDueRepeat` (deux champs facultatifs neufs) : tout essai qui fige les clés de ces paramètres ou les opérations rejouées de ces méthodes [À VÉRIFIER : `grep` de `saveRepeat` et `setDueRepeat` dans `tests`] ;
     - les refus « mode figé » de la v2 n'existent pas dans le code d'aujourd'hui : aucune assertion à relever pour eux ;
     - `portfolio.workload` d'un projet emprunté : `cal-pret-jours.test.ts:364-369`.
   - Les essais unitaires qui injectent eux-mêmes l'origine « jours de l’équipe » (`t11-gestes.test.ts:21`, `t11-repetition.test.ts:102`, `cal-gestes-jours.test.ts:37`, `cal-gestes-ecrans.test.ts:93`, `:101`, `:141`, `:150`, `:164`, `cal-echeance-repetee-jours.test.ts` unit-web `:62`) restent vrais [RELEVÉ].
9. **E2e au jour réel** touchés : `t11-repetition.spec` (dates fixes 2020 et 2099), `t11-echeance.spec`, `cal-echeance-repetee-jours.spec`, `cal-gestes-jours.spec`, `cal-charge-jours.spec` (lundi de la semaine courante), `cal-pret-jours.spec`, `portfolio.spec`, `cal-jours-equipe.spec`. Écrire au journal ceux qui lisent un mot, une cadence ou une charge partagée touchés par le lot.
10. **Fichiers communs** : `check-boundaries.mjs` et `docs/CONTRACTS.md` (ORCH) ; guides 04, 06, 07, 13 et 16 (S) ; `tests/e2e/helpers/` ; `migrations-frozen.test.ts` (COORD) : aucun autre écrivain actif [À VÉRIFIER].
11. **Points propres au lot.**
    - Fuseau du conteneur (`date +%Z`, `echo $TZ`) et présence de `faketime` (absent aux lots précédents).
    - Poste ou point anciens : relire ce que devient chez l'auteur une opération que le point refuse définitivement (`authority.ts:812-836`, refus `VALIDATION`), et la phrase de l'écran de synchronisation (précédent K1, `cal-rythme-equipe-api.test.ts:261-280`). Relire aussi ce que fait un poste sans `automations.0004` devant la copie servie par le point (`sync/realign.ts:794-815`, `db/migrations.ts:1-5`) : confirmer « ne rejoint pas l'équipe ». Écrire au journal la phrase exacte du guide 13 (R2-7). Pour le geste : relire ce que voit l'auteur d'un changement refusé au point (course entre deux postes) et où la phrase du refus lui est dite, et la manière dont `b2-champs-deux-postes.test.ts:129-160` simule un récepteur à contrat ancien ; écrire au journal comment les essais 2.26 et 2.27 la reprennent. Relire si le bandeau d'ouverture reste affiché quand on ferme la fenêtre « Automatisations » (`useOpenRepeats`, état `note`), pour le cas e2e du bandeau après le geste.
    - `collectProject` lit-il toutes les colonnes d'une table reprise (`projectfile/select.ts`) ? La réponse confirme ou non la raison « pas de colonne neuve ».
    - Montages réutilisés sans modification : `tests/integration/t11-exec-montage.ts` (ouverture et avance par l'écran sur le vrai module), `tests/integration/f3-montage.ts` (`relayKit`), le montage d'un espace d'équipe à lecteur partiel (`t11-repetition-lecture-partielle.test.ts`) et le montage de `cal-echeance-repetee-jours.test.ts:25-53` (valeur par défaut du responsable), recopié dans l'essai neuf ; le montage du récepteur à contrat ancien de `b2-champs-deux-postes.test.ts`, recopié de même. Tout besoin d'y toucher est une Demande.
    - Journal : relire comment la page Journal et l'export CSV rendent le résumé d'un événement `automation.repeat_saved` et `automation.due_set` (aucune clé neuve dans `data`) ; confirmer qu'un résumé neuf ne demande aucun libellé neuf.
    - Durée de `cal-pret-jours.spec.ts` au dernier e2e complet (D-182) : elle borne la garde de minuit de l'e2e à deux postes.
    - Méthode des e2e de charge : celle de `cal-charge-jours.spec.ts` et `cal-pret-jours.spec.ts` (configuration de la charge, champ ressource).

#### Étape 1 : rouges, constatés et commités avant le code

Données : dates écrites en dur, `TZ=Europe/Paris`, horloge injectée ; calendrier lundi à vendredi sans férié, sauf mention ; nombres recomptés par la session et écrits au journal.

1. **`tests/unit/cal-cadence-jours.test.ts`** (neuf, noyau pur). Rouge attendu : `'workday'` est refusée, et les fonctions neuves ainsi que `cal-l-calendriers.ts` n'existent pas.
   1. « l'unité « jours de travail » est acceptée ; « year » reste refusée » [rouge ; « year » : témoin].
   2. « en jours de travail, une date hors de 2000 à 2999 est refusée, avec la phrase » — 1999-12-31 et 3000-01-01 [rouge].
   3. « la suite enchaînée » — lundi 2026-08-03, N = 2 : 05, 07, 11, 13 ; en jours du calendrier : 05, 07, 09, 11 [rouge].
   4. « plan d'ouverture » — rien de fait, aujourd'hui lundi 10 : la carte du vendredi 07, manquées 03 et 05. Fait le 05, aujourd'hui mardi 11 : 11, manquée 07 [rouge].
   5. « une fermeture saisie après coup sur un jour passé ne recrée aucune carte » — fait le mercredi 05 (le mardi 04 était ouvert), puis mardi 04 fermé : jeudi 06, rien à créer ; vendredi 07 : 07. Une suite recomptée depuis le 03 donnerait le 06, seconde carte pour la même place [rouge].
   6. « la première date un jour non travaillé est gardée et dite » — samedi 2026-08-08, N = 2 : 08 (non travaillé), puis mardi 11 [rouge].
   7. « une demi-journée compte 1 » — du vendredi 07, N = 2 : lundi 10 fermé l'après-midi → mardi 11 ; lundi 10 fermé toute la journée → mercredi 12 [rouge].
   8. « fériés et rythme daté » — Ascension jeudi 2027-05-06 : du mercredi 05, N = 1 → vendredi 07 ; Ascension retirée pour 2027 → jeudi 06. Équipe lundi à jeudi à partir du lundi 2031-09-08 : du jeudi 2031-09-04, N = 2 → 08, 10, 15 (12 sans le rythme daté) [rouge].
   9. « contrôle pur de la date » (règle de R1-8), avec N = 2, première date lundi 03 :
      - sans date faite : 03 est vraie, et aussi un samedi 08 pris comme première date ;
      - 05 après 03 : vrai ; 06 après 03 : faux ; date d'avant la première : faux ;
      - aucune date faite, 07 (k = 2 depuis 03) : vrai ;
      - dates faites 03 et 11, manquée 05 : jugée depuis 03, vraie ; 07 jugée depuis 05 une fois 05 faite : vraie [rouge].
   10. « échéance qui se répète » — échéance vendredi 07, N = 2, cochée le 07 → mardi 11, aucune période sautée. Échéance lundi 03, cochée jeudi 13 → 13, trois périodes sautées. Début mercredi 05 pour l'échéance 07 → début dimanche 09 pour l'échéance 11 (écart de deux jours du calendrier gardé) [rouge].
   11. « bornes » — première date 2999-12-30, N = 2 : non exécutée, avec sa phrase, sans exception. Échéance 2999-12-31, N = 1 : `{ ok: false }`, sans exception. Garde-fou des 11 000 dates [rouge].
   12. « les fonctions du calendrier ne comptent jamais une règle « jours de travail » en jours du calendrier » — `nextOccurrence`, `firstOnOrAfter`, `advanceDates`, `lastIndexOnOrBefore`, `isOnSequence`, `isOccurrenceOf`, `planOpening` avec `'workday'` : `null`, `-1`, `false` ou rien à faire [rouge].
   13. « les cadences du calendrier sont inchangées » — cas de `t11-dates.test.ts` et `t11-repetition.test.ts` rejoués en `toEqual` [témoin : vert avant et après].
   14. « mode d'une unité » — `day`, `week`, `month` : calendrier ; `workday` : jours de travail ; `switch` exhaustif [rouge].
   15. « personne de la carte créée » (`templateAssigneeOf`) — valeur du modèle ou de la carte ; clé absente (responsable vidé) → valeur par défaut du champ du rôle ; type sans rôle → `null` ; espaces seuls → `null` [rouge].
   16. « aucune lecture de l'horloge » (`Date.now` et `new Date()` sans argument espionnés) [témoin : vert avant et après].
   17. « calendriers des e2e » — `cadenceCalendars(J)`, converti par `calendarFor(null, …)` et lu par `isWorkday` : J−2 et J+2 non travaillés ; J−3, J−1, J, J+1, J+3 et J+4 travaillés. Valeurs de J : chacun des sept jours du lundi 2031-03-10 au dimanche 2031-03-16 ; le mercredi 2031-01-01 (J−3 en 2030) ; le mardi 2031-12-30 (J+2 = 1er janvier 2032) ; le mercredi 2031-04-16 (J−2 = lundi de Pâques 2031-04-14) ; le mardi 2031-05-06 (J+2 = 8 mai). `chargePretCalendars(J)` : semaines W1 et W2 qui suivent celle de J ; chez Paul, cinq jours travaillés en W1 et aucun en W2 ; chez Marie, cinq et cinq ; mêmes valeurs de J. Une construction qui oublie les fériés de l'année voisine échoue [rouge : module absent].
   18. « l'exemple du propriétaire (D-184 QL-2) » — « tous les 5 jours de travail » depuis le lundi 2026-08-03, cartes du 03 et du 10 faites. Fermeture ponctuelle du mercredi 05 saisie le mercredi 12 : le 12, rien à créer ; le lundi 17, la carte du 17 ; jamais de carte au 11 (une suite recomptée depuis le 03 sans le 05 donnerait le 11). Fermeture récurrente (rythme daté de l'équipe « lundi, mardi, jeudi, vendredi » à partir du lundi 2026-08-03) : le 17, rien ; le mardi 18, la carte du 18 [rouge].
   19. « prochaine date d'un changement de façon de compter » (`modeChangeStart`) [rouge] :
       - « tous les 7 jours » depuis le lundi 2026-08-03, cartes du 03 et du 10 faites, changement le mercredi 12 pour « tous les 5 jours de travail » → 17 ; avec une fermeture le vendredi 14 → 18 ;
       - « tous les 5 jours de travail » depuis le 03, cartes du 03 et du 10 faites, changement le 12 pour « toutes les semaines » → 17 ; pour « tous les 2 jours » → 12 (aujourd'hui compris) ;
       - aucune carte faite : première date jeudi 20, changement le 12 → 20 (gardée) ; première date lundi 03 jamais faite, changement le 12 pour « tous les 2 jours de travail » → 13 (03, 05, 07, 11, 13) ;
       - « tous les 7 jours » depuis le 03, dernière carte faite le 10, changement le lundi 31 pour « tous les 5 jours de travail » → 31 (17, 24, 31) ;
       - première date reportée (RC1-3, RC2-4) : « tous les 7 jours » depuis le 03, cartes du 03 et du 10 faites, première date réglée le mardi 11 au lundi 31 ; changement le mercredi 12 pour « tous les 5 jours de travail » → 31, `from: 'first'` (jamais 17) ;
       - deux gestes de suite : « toutes les semaines » depuis le lundi 03, cartes du 03 et du 10 faites ; le mercredi 12, changement pour « tous les 2 jours de travail » → 12 ; le même jour, changement inverse pour « toutes les semaines », depuis la première date 12 → 12, puis 19 (jamais 17) ;
       - mois (RC1-2, RC2-5) : carte du vendredi 2027-01-29 faite (« tous les 2 jours de travail »), changement le lundi 2027-02-01 pour « tous les mois » → 2027-02-28 ; la règle écrite (première date 2027-02-28) donne ensuite 2027-03-28 et 2027-04-28 (choix figé [P]) ;
       - borne : `D0` après 2999-12-31, ou aucun jour de travail avant : `{ ok: false }` avec la phrase, sans exception ; jours non lus (`cal` absent vers les jours de travail) : `{ ok: false }`, aucune date.
   20. « dates de l'ancienne façon qui ne seront plus proposées » (après le point de départ, jusqu'à aujourd'hui, strictement avant `D0`) [rouge] :
       - « tous les 2 jours » depuis le lundi 03, carte du 03 faite, changement le lundi 10 pour « tous les 2 jours de travail » (`D0` = 11) : 05, 07 et 09 ; carte du 09 faite : aucune ;
       - ancienne règle en jours de travail (RC1-1) : « tous les 2 jours de travail » depuis le lundi 03, carte du 03 faite, changement le lundi 10 pour « toutes les semaines » (`D0` = 10) : 05 et 07, par le plan enchaîné et les jours fournis ; jours absents (`cal` nul) : `{ ok: false }`, aucune date, jamais une date comptée avec un autre calendrier ;
       - `D0` retiré (RC1-4, RC2-3) : « tous les 7 jours » depuis le 03, carte du 10 faite, changement le lundi 31 pour « tous les 5 jours de travail » (`D0` = 31) : 17 et 24, jamais 31 ;
       - en pause : « toutes les semaines » depuis le lundi 03, carte du 03 faite, changement le lundi 10 pour « tous les 5 jours de travail » (`D0` = 10) : aucune.
   21. « contrôle pur du changement » (`judgeModeChange`, sans argument de calendrier) — sans marque et autre mode : refus avec la phrase « … a été changée sur un autre poste … » (carte) ou « … a été réglée ou changée sur un autre poste … » (échéance) ; marque et même mode : refus « compte déjà ainsi » ; `firstOn` avant le jour du geste : refus ; `firstOn` égal ou antérieur à la dernière carte faite : refus « a changé entre-temps » ; répétition mise de côté : refus ; en pause : accepté ; sans marque et même mode : accepté (modification ordinaire) ; échéance marquée sans série en service : « a avancé entre-temps » si une avance non annulée part de la carte (argument booléen), sinon « Cochez d’abord… » ; répétition illisible : comportement d'aujourd'hui ; aucune date d'une personne dans les phrases [rouge].
2. **`tests/integration/cal-cadence-serveur.test.ts`** (neuf ; vrais modules ; un poste, deux postes ou un espace d'équipe selon le cas). Rouge attendu : le contrat refuse `'workday'` et les champs `modeChangeOn` et `modeChange`.
   1. « une carte qui se répète « tous les 2 jours de travail » s'enregistre et se relit » [rouge].
   2. « une répétition existante en « jours » se relit et s'exécute comme avant » [témoin : vert avant et après].
   3. « changement implicite refusé, à l'origine et au point » — sans marque : `day` → `workday` refusé, rien n'est écrit (empreinte identique) ; `workday` → `week` refusé, à l'origine et au rejeu de source `'point'` [rouge]. `day` → `week` accepté ; « Mettre en pause » accepté ; rejeu de source `'received'` appliqué tel quel [témoin].
   4. « échéance qui se répète : changement implicite refusé en service, à l'origine et au point ; libre après « Ne plus répéter » » [rouge].
   5. « le serveur juge la date avec ses propres jours » — équipe lundi à vendredi ; modèle « Point », responsable Claire, absente le mardi 2026-08-04 ; première date lundi 03, N = 2 : 05 refusé, 06 accepté (pour Claire : 05 puis 06). Modèle sans responsable : 05 accepté. Valeur par défaut du champ « Responsable » égale à Claire : 06 accepté [rouge].
   6. « suite enchaînée au serveur » — date faite le 05 ; fermeture de l'équipe saisie ensuite sur le mardi 04 ; jeudi 06 : 06 refusé ; vendredi 07 : 07 accepté. Exemple du propriétaire (D-184 QL-2) : N = 5 depuis le lundi 03, cartes du 03 et du 10 faites, fermeture du mercredi 05 saisie le 12 : 11 refusé, 17 accepté ; avec le rythme daté sans mercredi : 17 refusé, 18 accepté [rouge].
   7. « date de référence » (règle de R1-8) — rien de fait, la date la plus récente créée d'abord (11), puis les manquées 03, 05 et 07 acceptées dans cet ordre ; 07 seule, sans 03 ni 05 faites : acceptée (k = 2) [rouge].
   8. « date à venir et date d'avant la première : refusées » [témoin : vert avant et après].
   9. « projet emprunté » — Paul (Alsace-Moselle cochée) prête à Marie (non cochée). Chez Marie, première date mardi 2030-12-24, N = 1 : 27 accepté, 26 refusé. Copie illisible (ligne forgée en base) : refus `carried_unreadable`, rien n'est écrit. Prêt d'avant la mise à jour (copie retirée) : jours de l'équipe de Marie, 26 accepté. Reprise sans accord par Léa : jours de Léa [rouge].
   10. « ouverture par l'écran sur le vrai module » (montage de `t11-exec-montage.ts`) — la carte du bon jour est créée, et le bandeau dit la date comptée et l'origine [rouge].
   11. « compte qui ne lit pas les jours de la personne » (espace d'équipe ; Basile sans `workcal.people`) (R1-1) :
       - modèle de Claire : l'ouverture par Basile n'appelle pas `automation.beginRun` pour cette répétition (appels comptés) ; aucune ligne d'exécution, aucune carte ; `missed` ne contient pas cette répétition ; la phrase « se compte avec les jours de travail de Claire, que votre compte ne lit pas » est dite ; aucune ligne du bandeau ne dit « jours de l’équipe » pour « Point » ;
       - le même jour, Claire (son propre compte, sans `workcal.people`) ouvre le tableau : carte créée, « jours de Claire » ;
       - modèle sans responsable : jours de l'équipe, carte créée par Basile ; modèle de Basile : ses jours [rouge].
   12. « deux postes : un poste qui a reçu la ligne de l'autre n'en crée pas de seconde » [rouge].
   13. « échéance qui se répète « tous les 2 jours de travail », vrai module » — vendredi 07 coché le 07 : carte suivante au mardi 11, message avec l'origine. Montage de `cal-echeance-repetee-jours.test.ts:25-53` (valeur par défaut Claire, responsable de la carte vidé), Claire absente le mardi 11 : date comptée avec Claire (mercredi 12), message « (… jours de Claire) », et aucune phrase « tombe un jour non travaillé » (R1-3, R2-1). Compte limité, carte de Claire : rien n'avance, rien n'est écrit, message. Jours non lus : idem [rouge].
   14. « bornes » — première date 1999-12-31 en jours de travail refusée ; échéance de carte 3000-01-01 refusée au réglage ; aucune exception à l'ouverture d'une suite qui atteint 2999 [rouge].
   15. « lire n'écrit rien » (`automation.list` : aucun événement, empreinte identique) [témoin : vert avant et après].
   16. « aucune date d'absence dans une réponse » (`JSON.stringify` des refus et des `RunRecord` : aucune date d'absence de Claire) [témoin : vert avant et après].
   17. « barrière de version » (R1-2) — sur un espace à jour, la migration est additive : index seul, aucune ligne changée, empreinte de l'état commun (`canonicalRows`) identique avant et après. Poste simulé sans `automations.0004` (module sans sa dernière migration) : un fichier de projet d'un poste à jour y est refusé (« … version plus récente … », `schema_differs`, côté `file-newer`), et rien n'est rangé ; dans l'autre sens, refus « … version plus ancienne … » [rouge].
   18. « opération d'un poste resté ancien, rejouée au point » (R1-2) — série en service « tous les 2 jours de travail » ; rejeu de source `'point'` de `automation.setDueRepeat` avec `{ unit: 'month' }`, comme le ferait un poste ancien qui ne voit pas la série : refusé `VALIDATION`, série inchangée, aucun événement [rouge].
   19. « changement explicite, carte qui se répète » (D-184 QL-3) — « tous les 3 jours » depuis le lundi 2026-08-03 ; cartes du 03 et du jeudi 06 faites. Le vendredi 07 (horloge injectée), `automation.saveRepeat` avec `unit: 'workday'`, `every: 2`, `firstOn: '2026-08-10'`, `modeChangeOn: '2026-08-07'`, autres valeurs inchangées : accepté ; la ligne porte `workday`, 2 et le 10 ; les lignes d'exécution et les cartes du 03 et du 06 sont identiques (empreinte de ces lignes) ; un événement `automation.repeat_saved`, résumé « Carte qui se répète : compte désormais en jours de travail », sans date dans le résumé ni dans `data`. Ensuite : 09 refusé (avant la première date ; c'était une date de l'ancienne façon), 10 accepté le 10, 12 accepté le 12, 14 accepté le 14, 15 refusé [rouge].
   20. « changement explicite vers les jours du calendrier » — « tous les 2 jours de travail » depuis le lundi 03, cartes du 03 et du 05 faites ; le jeudi 06, changement pour « toutes les semaines » avec `firstOn: '2026-08-12'` : accepté, résumé « … compte désormais en jours du calendrier » ; 07 refusé ; 12 accepté le 12 ; 19 accepté le 19 [rouge].
   21. « changement implicite refusé, rejeu reçu appliqué » — les mêmes valeurs qu'en 2.19 **sans** `modeChangeOn` : refusé à l'origine et au rejeu de source `'point'`, rien n'est écrit, aucun événement ; l'opération marquée, rejouée de source `'received'` : appliquée telle quelle, sans contrôle [rouge].
   22. « gardes du changement » — marque avec une unité du même mode : refusé « compte déjà ainsi » ; `firstOn` avant `modeChangeOn` : refusé ; `firstOn` égal à la dernière carte faite : refusé « a changé entre-temps » ; répétition mise de côté : refusé ; `modeChangeOn` à plus de `TODAY_SKEW_DAYS` de l'horloge à l'origine : refusé, mais accepté au rejeu de source `'point'` (le point juge sur le jour du geste) ; répétition en pause : accepté, elle reste en pause ; `firstOn` hors de 2000 à 2999 en jours de travail : refusé. Chaque refus : rien n'est écrit [rouge].
   23. « échéance qui se répète : changement explicite » — carte « Rapport », échéance vendredi 2026-08-07, série « tous les 2 jours » en service. Le jeudi 06, `automation.setDueRepeat` avec une règle « tous les 2 jours de travail » et `modeChange: true` : accepté ; l'échéance de la carte reste le 07 ; résumé « Échéance qui se répète : compte désormais en jours de travail sur ‹réf› ». Le 07, « Terminé » par l'écran sur le vrai module (montage de `t11-exec-montage.ts`) : carte suivante au mardi 11 (09 en jours du calendrier). Sans marque : refusé. Marque sans série en service : refusé « Cochez d’abord … ». Marque et même mode : refusé [rouge].
   24. « droit d'écrire la répétition » — espace d'équipe : un compte sans le droit de `automation.saveRepeat` (groupe « Projets ») ne change pas la façon de compter d'une carte qui se répète ; un compte sans le droit de `automation.setDueRepeat` sur la carte ne change pas celle de son échéance ; refus de droit, rien n'est écrit ; le Responsable de projet, oui [rouge : le contrat refuse le champ avant le code].
   25. « deux postes et le point » (vrais modules, montage de `t11-repetition-deux-postes.test.ts` recopié [À VÉRIFIER à l'étape 0]) :
       - A fait le changement de 2.19 ; le point l'accepte ; B le reçoit et l'applique ; le lundi 10, B ouvre le tableau et crée la carte du 10 ; A, qui a reçu la ligne de B, n'en crée pas de seconde (ce tiret passe par l'ouverture de l'écran : vert en (i), RC2-7) ;
       - course 1 : B, qui n'a pas reçu le changement, met la répétition en pause (ancienne unité, sans marque) ; au point, refusé avec la phrase « La façon de compter de cette répétition a été changée sur un autre poste : rien n’a été modifié. … » (RC1-8) ; B se réaligne sur la version de A ;
       - course 2 : le mercredi 12 (date de l'ancienne façon), B crée la carte du 12 ; A, sans l'avoir reçue, fait le changement avec `firstOn` = 12 (compté depuis le 06) ; au point, refusé (`firstOn` n'est pas après la dernière carte faite) ; rien ne change ;
       - course 3 (limite L2) : B a créé au point une carte d'un jour antérieur au geste de A ; le changement de A est accepté et la suite part de `firstOn` [rouge].
   26. « poste ancien » (R-ANCIEN) :
       - récepteur à contrat ancien (simulé comme `b2-champs-deux-postes.test.ts:129-160`) : l'opération marquée de 2.19 (`automation.saveRepeat` avec `modeChangeOn`) et celle de 2.23 (`automation.setDueRepeat` avec `modeChange: true`) (RC2-2) sont « reçues non appliquées », le rejeu continue ; une opération « jours de travail » de chacune des deux méthodes aussi ;
       - opération d'un poste ancien rejouée au point : `automation.saveRepeat` avec l'ancienne unité et l'ancienne première date, sans marque, sur une répétition passée en jours de travail : refusé `VALIDATION`, rien n'est écrit ;
       - carte créée par un poste ancien à une date de l'ancienne façon (`automation.beginRun` de source `'point'`, samedi 15 = 03 + 4 × 3 jours) : acceptée au point, comme aujourd'hui (le contrôle de la date est à l'origine) ; la suite « jours de travail » repart d'elle, jugée au serveur (RC2-7) : le lundi 17, 17 refusé ; le mardi 18, 18 accepté (2 jours de travail après la référence 15). Constat de la limite L4 [rouge : montage impossible avant le code].
   27. « échéance qui se répète : deux postes et poste ancien » (RC1-7, RC1-9, RC2-2 ; vrais modules ; opérations de B jouées au point par appels directs, rejeu de source `'point'`) — carte « Rapport », échéance vendredi 2026-08-07, série S « tous les 2 jours » en service ; le jeudi 06, A fait le changement de 2.23 (« tous les 2 jours de travail »), accepté au point :
       - B reçoit le changement et l'applique (rejeu reçu) ;
       - B, sans l'avoir reçu, met S en pause (`setDueRepeat` avec `{ unit: 'day' }`, sans marque) : refusé au point avec « La façon de compter de cette échéance a été réglée ou changée sur un autre poste : rien n’a été modifié. … » ; S inchangée, aucun événement ;
       - B, sans l'avoir reçu, coche « Terminé » le 07 et avance à l'ancienne façon (`automation.beginRun` de source `'due'`, `items.create` de la carte suivante au dimanche 09, `automation.finishRun` avec `nextCard`) : accepté au point ; l'échéance suivante est le 09 (constat, L2 et L4) ; S, passée sur la carte du 09, reste « tous les 2 jours de travail » (`automation.list`) ;
       - poste ancien : `setDueRepeat` avec `rule: null`, puis avec `{ unit: 'month' }`, sans marque : acceptés ; S repasse en « mois » ; le Journal note une mise de côté puis un réglage (constat, L4) ;
       - double création hors ligne, sur une carte « Bilan » sans série : A règle « tous les 2 jours de travail », B « tous les mois » ; au point, la seconde arrivée est refusée avec la phrase « … a été réglée ou changée sur un autre poste … » ; une seule série, celle de la première ;
       - avance reçue au point avant le geste (RC1-7) : B avance S depuis « Rapport » (S passe sur la carte suivante C) ; A, sans l'avoir reçue, fait le changement sur « Rapport » : accepté à l'origine de A, refusé au point avec « L’échéance de cette carte a avancé entre-temps : ouvrez la carte suivante et refaites le changement. » ; rien n'est écrit, aucune série neuve sur « Rapport » ; le même geste fait à l'origine sur un poste qui a reçu l'avance est refusé de même [rouge : montage impossible avant le code].
3. **`tests/unit-web/cal-cadence-ecrans.test.ts`** (neuf ; rendu statique, fonctions de messages, chargeurs simulés). Rouge attendu : aucun choix « jours de travail », aucun bouton « Changer la façon de compter… ».
   1. « à la création : jours, jours de travail, semaines, mois » (`RepeatEditor`) [rouge].
   2. « en modification : les unités du même mode seulement, et la phrase du mode » [rouge].
   3. « échéance qui se répète : la cadence se choisit avant la case ; mêmes `data-testid` » [rouge].
   4. « lignes : « Tous les 3 jours de travail, à partir du … », « Chaque jour de travail » » [rouge].
   5. « bandeau » — date comptée et origine ; première date un jour non travaillé. Plan d'un compte qui ne lit pas les jours de Claire (R1-1) : aucune date, aucune manquée, pas de bouton des manquées pour cette répétition, la phrase dite, et jamais « jours de l’équipe » pour une carte de Claire. Jours non lus : la phrase [rouge].
   6. « avance : origine dite ; refus d'un compte limité » [rouge].
   7. « aides mises à jour ; aucune apostrophe droite ; aucun mot interdit » [rouge].
   8. « l'ouverture lit les jours avant le plan quand une répétition compte en jours de travail, et seulement alors ; « Créer aussi les cartes manquées » aussi » (appels de `workcal.get` comptés, `use-open-repeats.ts:131` et `:202`) [rouge].
   9. « l'échéance qui se répète compte avec la personne de la carte créée » (`planDue`, champ responsable vidé, valeur par défaut Claire : jours de Claire ; carte avec Paul : jours de Paul) [rouge].
   10. « bouton « Changer la façon de compter… » d'une carte qui se répète » — **sur la ligne** d'une répétition lisible non mise de côté (en service ou en pause) ; absent pour une répétition illisible ou mise de côté ; **absent** sans le droit d'écrire, comme « Modifier » et « Mettre en pause » (RC2-6) ; jamais dans la fenêtre « Modifier » (RC1-6, RC2-1). La fenêtre propose le nombre et les unités **de l'autre mode** seulement ; elle dit le point de départ (dernière carte faite, ou première date), la prochaine date, l'origine et, en semaines et en mois, la date d'après et le jour gardé (cas de 1.19, dont la première date reportée et le mois : « puis le 28/03/2027 : la carte reviendra le 28 de chaque mois ») ; elle liste les dates de l'ancienne façon qui ne seront plus proposées, sans `D0` (cas de 1.20, dont « jours de travail → semaines » avec les jours lus) et dit comment les créer d'abord ; elle dit la phrase du bandeau. « Changer à partir d’aujourd’hui » envoie **un seul** `automation.saveRepeat`, avec `modeChangeOn` = aujourd'hui, `firstOn` = la prochaine date et, pour le reste, les valeurs de la répétition enregistrée (ligne relue), jamais une saisie non enregistrée (appels comptés) ; la fenêtre se ferme, le focus revient au bouton de la ligne, et aucun `automation.saveRepeat` ne part ensuite avec l'ancienne unité ; « Annuler » n'envoie rien [rouge].
   11. « compte qui ne lit pas les jours de la personne du modèle » — vers les jours de travail : aucune date calculée, aucun appel `automation.saveRepeat`, la phrase « Les jours de travail de Claire ne se lisent pas depuis ce compte : la façon de compter n’est pas changée ici ; … » ; jours non lus : la phrase. Vers les jours du calendrier (RC1-1) : proposé, la prochaine date dite ; les jours sont lus **une fois**, pour la liste (appels de `workcal.get` comptés) ; compte qui ne lit pas les jours de Claire : aucune date listée, la phrase « Les jours de travail de Claire ne se lisent pas depuis ce compte : les dates de l’ancienne façon … ne sont pas listées, et ne seront plus proposées. » ; jamais une liste comptée avec les jours de l'équipe [rouge].
   12. « échéance qui se répète : bouton et fenêtre » — présent quand la série est en service ; **absent** sans le droit d'écrire, comme la cadence et « Mettre en pause » (RC2-6) ; unités de l'autre mode seulement ; phrase « La prochaine échéance comptera en … (‹origine›), à partir de l’échéance de cette carte, le ‹date›, qui ne bouge pas. », origine lue par `loadDueDays` pour la personne de la carte créée (`templateAssigneeOf`, RC2-10) ; confirmer envoie un seul `automation.setDueRepeat` avec `modeChange: true` ; l'échéance de la carte n'est pas envoyée ; compte qui ne lit pas les jours de la personne de la carte : la phrase « Depuis ce compte, l’échéance n’avancera pas : … » [rouge].
   13. « refus du serveur dits tels quels » — implicite (« … a été changée sur un autre poste … », « … a été réglée ou changée sur un autre poste … »), « compte déjà ainsi », « a changé entre-temps », « a avancé entre-temps » : la fenêtre reste ouverte, la phrase est dite, rien n'est rechargé en silence ; aucune apostrophe droite ; aucun mot interdit [rouge].
   14. « « Créer aussi les cartes manquées » après un changement » (RC1-5 ; `createMissed`, `call` simulé, appels comptés) — bandeau calculé sur la règle d'avant (manquées ‹J−3›), répétitions relues avec la nouvelle première date : aucun `automation.beginRun` pour une date d'avant elle, et la phrase « Pas créées : ces dates ne sont plus des dates de la répétition, qui a changé depuis l’ouverture du tableau (Point). » [rouge] ; sans changement, les dates du bandeau sont envoyées comme aujourd'hui [témoin : vert avant et après].
4. **`tests/unit/cal-charge-pret.test.ts`** (neuf, noyau pur et guides de la charge).
   1. « un projet porté compte sa charge avec les jours portés, comme `computeWorkload` » — 10 j du lundi 2026-08-03 au dimanche 16, ressource Claire. Jours portés, semaine du 10 fermée : 10 et 0 ; jours communs : 5 et 5. Chaque cellule égale celle de `computeWorkload` avec les jours portés [rouge].
   2. « `carried: null` : ce projet seul en jours du calendrier, et la phrase » [rouge].
   3. « `carried` absent : rien ne change » [témoin : vert avant et après].
   4. « la capacité partagée et les jours dits sous chaque nom restent ceux de l'espace » [rouge par la charge ; la capacité et `days` : témoins].
   5. « phrases mot pour mot, dont « les jours dits sous chaque nom sont ceux de votre espace : ils réduisent la capacité partagée de chaque période, pas la charge de ce projet » ; aucune date dans la réponse » [rouge].
   6. « guides de la charge » — guide 07 (« Charge partagée ») : un projet emprunté compte avec les jours portés ; les jours dits sous chaque nom restent ceux de l'espace. Guide 16 `:173-174` : plus de « pas avec ceux d’un prêt ». Guide 04 `:845` : plus de « la charge partagée du portefeuille garde les jours de votre espace ». Aucun accent grave dans ces passages [rouge].
5. **`tests/integration/cal-charge-pret-serveur.test.ts`** (neuf ; `relayKit`, Paul, Marie, Léa). Rouge attendu : la charge partagée compte avec les jours de Marie.
   1. « chez Marie, la charge partagée du projet emprunté égale son onglet « Charge », cellule à cellule » (10 et 0 ; 5 et 5 avec ses jours) ; l'explication « Projet emprunté « ‹nom› » … » est dite ; sous le nom, les jours de l'espace de Marie [rouge].
   2. « chez Paul, ses jours » [témoin : vert avant et après].
   3. « copie illisible : jours du calendrier pour ce projet, avec la phrase ; les autres projets de Marie gardent ses jours » [rouge].
   4. « après « Rendre » : jours portés » [rouge].
   5. « prêt d'avant la mise à jour : jours de Marie ; reprise sans accord : jours de Léa » [témoin : vert avant et après].
   6. « aucune date de la copie dans la réponse » — marque : fermeture de Paul le mercredi 2026-08-19, ni clé de période (lundi, mois), ni date d'élément [témoin : vert avant et après].
   7. « en équipe, une copie restée en base ne sert jamais » — réponse identique avec ou sans la copie, pour l'administrateur et pour un lecteur partiel (sentinelle du filtre d'accès) [témoin : vert avant et après].
   8. « lire n'écrit rien » [témoin : vert avant et après].
6. **`tests/unit/cal-mots-depart.test.ts`** (neuf ; code et guides des mots).
   1. « la formule est unique et mot pour mot » [rouge : module absent].
   2. « chaque endroit la dit pour le départ » — échéance d'un prêt, `workloadDaysLabel`, `WORKLOAD_DAYS_TEXT`, `barOrigin`, `daysSentence`, origine des boutons par `dueDaysFrom` sans réglage, `dueCountedNote`, `dueSaid`, `dueOffDays` [rouge].
   3. « aucune ancienne forme dans `src` ni dans `docs/guide` » — balayage de « lundi à vendredi (jours de départ) », de « lundi à vendredi, jours de départ » sans « hors fériés », de « Sans réglage, l’application compte du lundi au vendredi » et de « sans réglage, l'équipe travaille du lundi au vendredi » [rouge].
   4. « aucun calcul ne change » — états, `days`, charges et plages des mêmes cas, avant et après [témoin : vert avant et après].
   5. « les phrases gardées le sont mot pour mot » — `TEAM_DEFAULT_NOTE`, `relay-messages.ts:170` et `:200`, `rhythmText(null)` des deux fichiers, résumés du Journal de `workcal/service.ts`, guide 05 `:91` (R2-4) [témoin : vert avant et après].
   6. « guides des mots » — guide 04 `:949` (les deux passages), guide 06 `:53`, guide 07 `:64` et guide 13 `:278` disent la formule [rouge].
7. **`tests/unit/guide-cal-cadence.test.ts`** (neuf ; cadence et transition). Rouge attendu : les guides ne disent pas « tous les N jours de travail ».
   1. Guide 04 (échéance et cartes qui se répètent) : « tous les N jours de travail », la personne, la suite qui part de la date précédente, le choix de la façon de compter à la création et son changement par « Changer la façon de compter » (à partir de la dernière carte faite, rien de fait ne bouge, dates de l'ancienne façon plus proposées, Journal), la première date gardée, le compte qui ne lit pas les jours, la mise à jour des postes et du point. Plus de « pour les répétitions déjà créées comme pour les nouvelles » (R2-3) [rouge].
   2. Guides 04 `:845` et 13 : plus de « en attendant une décision », plus de « ne les comptent pas encore » (R1-4) ; les phrases de transition mot pour mot ; ce qui reste en jours du calendrier [rouge].
   3. Guide 13 : la phrase « Mettez tous les postes et le point de synchronisation à jour… » (R2-7) [rouge].
   4. Aucune clé technique ni accent grave dans les passages écrits (précédent `guide-cal-pret-jours.test.ts:49-52`) [témoin : vert avant et après].
8. **`tests/e2e/cal-cadence-jours.spec.ts`** (neuf ; un poste, espace individuel ; écran de 1280×813 ; clavier seul, focus rendu ; calendrier `cadenceCalendars(J)` posé par `workcal.setTeam` : sept jours sur sept, fériés retirés pour y−1, y et y+1, équipe fermée à J−2 et J+2).
   - **Garde de minuit** [P, précédent CAL-j] : si l'heure locale est à 10 minutes ou moins de minuit, attendre minuit plus 5 secondes avant de calculer J (attente bornée, comprise dans `test.setTimeout`). Avant chaque assertion qui dépend d'aujourd'hui, vérifier que `isoToday()` vaut toujours J ; sinon, échec « minuit franchi pendant l'essai : rejouer ». Limite écrite.
   - Carte qui se répète : modèle « Point » sans responsable ; « Nouvelle carte qui se répète » propose quatre unités ; choisir « Tous les 2 jours de travail », à partir du ‹J−3›, échéance « Le jour même ». Fermer, relancer l'application (comme `t11-repetition.spec.ts:36-37`), afficher le tableau. Attendus : « 1 carte a été créée à l’ouverture : Point. », « La date de « Point » (‹J›) est comptée en jours de travail (jours de l’équipe). », « 1 date passée n’a pas donné de carte : ‹J−3›. ». Échéance de la carte : J (« tous les 2 jours » aurait donné J−1). Rouvrir la répétition : une seule unité, « jours de travail », et la phrase du mode (« … utilisez « Changer la façon de compter ». »).
   - Échéance qui se répète : carte « Rapport », échéance J+1 ; choisir « Tous les 2 jours de travail » **avant** de cocher « Répéter l’échéance » ; cocher « Terminé » depuis le tableau : « Échéance avancée au ‹J+4› (2 jours de travail après la précédente, jours de l’équipe). » (J+3 en jours du calendrier).
   - **Changer la façon de compter, carte qui se répète** (D-184 QL-3 ; suite du premier cas, dernière carte faite J, bandeau qui propose ‹J−3›) : fermer la fenêtre « Modifier » ; sur la ligne de « Point », « Changer la façon de compter… » (`repeat-mode-change`) ; la fenêtre ne propose que « jours », « semaines », « mois » ; choisir « Tous les 2 jours » ; phrase « Les prochaines dates compteront en jours du calendrier, à partir de la dernière carte faite, le ‹J› : prochaine carte le ‹J+2›. Les cartes déjà faites ne bougent pas. » (J+3 en jours de travail) ; aucune date listée ; la phrase du bandeau ; « Changer à partir d’aujourd’hui » (`repeat-mode-confirm`). Attendre que la fenêtre du geste soit fermée ; ligne : « Tous les 2 jours, à partir du ‹J+2› — … ». Fermer « Automatisations » ; dans le bandeau, « Créer aussi les cartes manquées » : aucune carte créée, phrase « Pas créées : … (Point). » (RC1-5) [À VÉRIFIER à l'étape 0, point 11 : bandeau encore affiché]. Fermer, relancer : aucune carte créée à l'ouverture, une seule carte « Point ». Page Journal (RC2-8) : la cellule du sujet de la ligne la plus récente contient « Carte qui se répète : compte désormais en jours du calendrier » et ne contient ni ‹J+2› ni « à partir du » ; l'horodatage de la ligne et la colonne de l'action (« Carte qui se répète modifiée ») restent hors de l'assertion [LU : `JournalPage.tsx:301-308`, `backup/audit.ts:62`, `:256` ; précédent e2e de la page Journal À VÉRIFIER à l'étape 0].
   - **Changer la façon de compter, échéance qui se répète** : carte « Bilan », échéance J+1 ; « Tous les 2 jours » choisi avant de cocher « Répéter l’échéance » ; « Changer la façon de compter… » (`due-mode-change`) ; « Tous les 2 jours de travail » ; phrase « La prochaine échéance comptera en jours de travail (jours de l’équipe), à partir de l’échéance de cette carte, le ‹J+1›, qui ne bouge pas. » ; confirmer (`due-mode-confirm`) ; l'échéance de « Bilan » reste J+1 ; cocher « Terminé » : « Échéance avancée au ‹J+4› (2 jours de travail après la précédente, jours de l’équipe). » (J+3 en jours du calendrier).
   - Rouge constaté **avant le code** sur le build de la tête (arbre de travail séparé, `node scripts/build.mjs`) : l'unité « jours de travail » et le bouton « Changer la façon de compter… » sont absents. Écrit au journal.
   - Limite : les manquées après une correction du passé, le compte limité, les courses entre deux postes et le poste ancien ne s'observent qu'en intégration (horloge du processus principal non injectable : « horloge e2e non retenue », D-142). La liste des dates de l'ancienne façon qui ne seront plus proposées ne s'observe qu'en écran (3.10, 3.11) et en essai pur (1.20) : au jour réel, la carte de J vient d'être faite. Le report de la première date et le passage aux mois ne s'observent qu'en essai pur et en écran.
9. **`tests/e2e/cal-charge-pret.spec.ts`** (neuf ; deux applications, Paul et Marie, montage de `cal-pret-jours.spec.ts` ; calendriers `chargePretCalendars(J)` ; garde de minuit sur la semaine de J, bornée d'après la durée relevée à l'étape 0).
   - Chez Paul, avant tout réglage : l'onglet « Charge » du projet dit sous la ressource « lundi à vendredi hors fériés, jours de départ ».
   - Paul : lundi à vendredi, fériés retirés pour y et y+1, équipe fermée toute la semaine W2 ; élément de 10 j du lundi de W1 au dimanche de W2, ressource Claire. Paul prête le projet à Marie (lundi à vendredi, fériés retirés, aucune fermeture).
   - Chez Marie : « Charge partagée » par semaine, Claire 10 en W1 et 0 en W2 ; l'explication « Projet emprunté « ‹nom› » : sa charge est répartie avec les jours de travail portés par le prêt, comme dans son onglet « Charge » ; … ». L'onglet « Charge » du projet : 10 et 0.
   - Rouge constaté avant le code sur le build de la tête : 5 et 5 chez Marie, et l'ancienne étiquette chez Paul.
10. **Assertions existantes rendues fausses**, relevées au journal **avant** modification (liste fermée du bloc). Tout autre rouge est relevé au journal et fait l'objet d'une Demande L… ; il n'est jamais modifié en silence.
11. **Rejoués sans retouche** (un rouge : relevé au journal et Demande L…) : `t11-*` (unitaires, intégration, écrans, e2e) hors assertions relevées, `t12-*`, `cal-gestes-*`, `cal-echeance-repetee-*`, `cal-charge-*`, `cal-pret-*`, `cal-planning-*`, `cal-rythme-*`, `f3-*`, `f3b-*`, `f3d-*`, `f1a-*`, `portfolio*`, `finance*`, `acces-fuites-charge-*`, `sec2a-portefeuille-totaux`, `d3-terminee-sans-effet`, `t5-modeles-creation`, `m1-mots-*`, `sm02-espace-reference`, `sm11-espace-avant-studio`, `journal-csv-libelles`, `recovery-fields-inventory`, `b2-champs-deux-postes`.

Journal de l'étape 1 : par fichier, « N rouges sur M, témoins nommés », et la raison de chaque rouge.

#### Étape 2 : construction, un commit poussé par point, dans cet ordre

Chaque partie porte ses passages de guide et ses essais (R2-5) : (a), puis (a) à (c), s'intègrent seuls si le lot s'arrête ; (d) à (k) ne s'intègrent qu'ensemble.

- (a) **Mots** : `src/core/domain/workday-words.ts` (neuf) ; `relay-text.ts`, `finance/workload.ts` (`workloadDaysLabel`, `WORKLOAD_DAYS_TEXT`), `timeline-messages.ts`, `automation-run.ts` (`originOf`), `automation-steps.ts` (`dueCountedNote`), avec leurs imports. Guides : 04 `:949` (deux passages), 06 `:53`, 07 `:64`, 13 `:278`. Assertions relevées des mots, dont `cal-jours-equipe-ecran.test.ts:60` et celles de l'origine du départ. `cal-mots-depart` vert ; aucun nombre ne change (essai 6.4).
- (b) **Charge partagée, noyau** : `core/portfolio/workload.ts`.
- (c) **Charge partagée, serveur et guides** : `portfolio/service.ts` ; guide 07 (« Charge partagée »), guide 16 `:173-174`, guide 04 `:845` (clause « Projet emprunté » de la charge partagée) ; `guide-cal-pret-jours.test.ts:31-33` ; `cal-pret-jours.test.ts:364-369` ; e2e `cal-charge-pret`. `cal-charge-pret` et `cal-charge-pret-serveur` verts.
- (d) **Barrière de version** : `automations/migrations.ts` (`automations.0004_barriere_jours_travail`) ; `migrations-frozen.test.ts` (entrée neuve) ; `t11-migration.test.ts` (`:31`, `:32`, `:69`).
- (e) **Noyau de la cadence** : `automation-dates.ts` (unité, mode, garde des fonctions du calendrier, avance en jours de travail) ; `automation-repeat.ts` (validation et borne, plan d'ouverture enchaîné, contrôle pur, `templateAssigneeOf`, et pour le geste `modeChangeStart`, `judgeModeChange` et les dates de l'ancienne façon) ; `switch` exhaustifs. `cal-cadence-jours` vert (1.18 à 1.21 compris).
- (f) **Contrat** : `contracts/api/automations.ts` (unité, `modeChangeOn`, `modeChange`).
- (g) **Serveur** : `automations/service.ts` (`beginRepeatRun` ; dans `saveRepeat` et `setDueRepeat` : changement implicite refusé et changement explicite contrôlé par `judgeModeChange`, à l'origine et au point, avance partie de la carte pour le refus « a avancé entre-temps », borne, résumés du Journal). `cal-cadence-serveur` 2.1 à 2.9, 2.14 à 2.22, 2.24, 2.25 (hors premier tiret), 2.26 et 2.27 verts (RC2-7).
- (h) **Écrans de création** : `AutomationRepeatsPanel.tsx`, `DueRepeatSection.tsx`, `use-automations.ts` (types, `:135`, `:140`, `:249`, `:256`), `automation-repeat-messages.ts`, `automation-due-messages.ts` ; `cal-gestes-ecrans.test.ts:117-119` (`REPEATS_HELP`).
- (i) **Ouverture et avance** : `automation-open.ts`, `use-open-repeats.ts`, `automation-due.ts`, `use-due-repeat.ts`, `automation-run.ts` (`templateAssignee` délègue) ; assertions relevées des écrans T11 ; `cal-cadence-serveur` 2.10 à 2.13, 2.23 et 2.25 (premier tiret) verts ; e2e `cal-cadence-jours`, deux premiers cas.
- (j) **Geste « Changer la façon de compter »** : `automation-mode-change.ts` (neuf, aperçu pur) ; bouton sur la ligne et fenêtre dans `AutomationRepeatsPanel.tsx`, bouton et fenêtre dans `DueRepeatSection.tsx`, avec la lecture des jours ; champ facultatif passé par `use-automations.ts` (`saveRepeat`, `setDueRepeat`) ; `createMissed` (`automation-open.ts`) n'envoie plus une date d'avant la première date relue ; phrases dans `automation-repeat-messages.ts` et `automation-due-messages.ts`. `cal-cadence-ecrans` 3.10 à 3.14 et e2e `cal-cadence-jours` (deux cas du changement) verts.
- (k) **Guides de la cadence** (S) : 04, « Échéance qui se répète » et « Cartes qui se répètent » (`:795`, `:812`, dernière phrase comprise, deux puces « Tous les N jours de travail » et deux puces « Changer la façon de compter »). `guide-cal-cadence` 7.1 vert.
- (l) **Phrases de transition, en fin de lot** : `TEAM_PHRASE` et son commentaire, `ONLY_RECORDED_NOTE`, commentaire de `WorkDaysPage.tsx`, guide 13 (« Limite actuelle », phrase de mise à jour, phrase de l'équipe), guide 04 `:845` (« Limites actuelles ») ; essais qui les figent ; `guide-cal-cadence` 7.2 et 7.3 verts.
- (m) Journal, Demandes (L1 à L5) et Limites du lot.

#### Étape 3 : preuve

1. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`, puis `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` à 0 bloquant.
2. Vitest ciblé : `cal-`, `t11-`, `t12-`, `f3`, `f3b-`, `f3d-`, `f1a-`, `guide-`, `portfolio`, `finance`, `acces-fuites-charge`, `sec2a-`, `access`, `d3-`, `t5-`, `corr-t12`, `m1-`, `migrations-frozen`, `sm02-`, `sm11-`. Puis vitest complet, par tranches (`--maxWorkers=2`). Seules les familles connues du conteneur peuvent échouer (OneNote et ODB absents, `formats-matrix`, `formats-pieces`) ; elles sont écrites sans être corrigées.
3. `node scripts/build.mjs`.
4. E2e ciblés : `cal-cadence-jours`, `cal-charge-pret`, `t11-repetition`, `t11-echeance`, `t11-boutons`, `cal-gestes-jours`, `cal-echeance-repetee-jours`, `cal-charge-jours`, `cal-pret-jours`, `cal-pret-echeance`, `cal-jours-equipe`, `cal-jours-personne`, `cal-planning-references`, `cal-planning-comptes`, `portfolio`, `finance`, `m1-mots-refus`.
5. **E2e complet** sur le build final : `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`. Les échecs propres au conteneur (`documents-one`, `imports-access`) sont écrits ; une instabilité de charge est rejouée seule trois fois, et écrite.
6. Limites de la preuve : les manquées après une correction du passé, le compte limité, les deux postes et le point, les courses du changement de façon de compter et le poste ancien sont prouvés en intégration seulement. Les e2e au jour réel ont une garde près de minuit, écrite. `faketime` étant absent, il n'y a pas de rejeu à une autre date système. Le poste ancien est simulé par le module sans sa migration, avec le code d'aujourd'hui ; un vrai poste d'avant n'est pas observable. Rien n'a tourné sous Windows (D-62) ; rien n'a été vu par une personne.
7. Restitution : UC, fichiers, commandes et nombres, limites, Demandes L, points à dire au propriétaire.

#### Estimation [H]

**46 à 81 $ [H]**, hypothèse non calibrée, probablement basse ; c'est la somme des postes ci-dessous (RC2-9 : la v3 annonçait 45 à 79 $ pour une somme de 44 à 78 $, et la v2 36 à 62 $ pour 35 à 61 $). Le geste de D-184 QL-3 ajoute 11 à 20 $ :
- cadence : 22 à 38 $ (noyau, contrat, serveur avec contrôle au point, migration barrière, deux écrans de création, ouverture et avance, trois fichiers d'essais et un e2e) ;
- changement de la façon de compter : 11 à 20 $ (trois fonctions pures du noyau, `modeChangeStart`, `judgeModeChange` et les dates de l'ancienne façon, en plus de `repeatModeOf` compté dans la cadence ; deux champs de contrat ; contrôle explicite et implicite dans deux méthodes du serveur, refus « a avancé entre-temps » ; un aperçu neuf de l'écran ; deux fenêtres de confirmation avec lecture des jours ; le filtre de `createMissed` ; cinq essais d'écran ; neuf essais de serveur dont deux postes, échéance à deux postes et poste ancien ; deux cas e2e) ;
- charge partagée : 6 à 11 $ (noyau, serveur, intégration à deux postes, e2e à deux applications) ;
- mots : 4 à 7 $ (constante, sept endroits, quatre guides, une vingtaine d'assertions relevées, balayage) ;
- phrases de transition : 3 à 5 $.

Repères : CAL-f 15 à 28 $, CAL-g 25 à 42 $, CAL-j 13 à 24 $. CAL-l n'a ni table ni méthode neuve ; il a une migration barrière, deux champs facultatifs de paramètres, une exception de frontière neuve, une étendue, et deux e2e neufs, dont un à deux applications.

---

## Ordre recommandé, et ce qui part avant les réponses

1. **Tout de suite, sans réponse** : CAL-a. Demandes indépendantes à ORCH : 1, 2, 4, 5, 6, 7, 9, 10, 11.
2. **Après Q1 à Q3, puis Q6 à Q8**, une fois T12c et sa correction intégrées : CAL-b.
3. CAL-d : **première livraison visible de D-132 (1)**.
4. CAL-c.
5. CAL-e et CAL-f, en parallèle seulement à 0 recouvrement ; puis CAL-h. (CAL-e intégré, D-163 ; CAL-f et CAL-r lancés en parallèle, D-164 ; CAL-r avant CAL-g.)
6. CAL-g après CAL-c. (CAL-g et CAL-k intégrés, D-174 ; CAL-h lancé, D-175 ; CAL-i lancé, D-177, condition I1 faite dans le lot.)
7. CAL-j après F3D et la Demande 5 ; CAL-i après Q5, CAL-c et F3D. (CAL-i intégré, D-180 ; CAL-j lancé, D-181, la Demande 5 en étape 1a.)
8. Essai Windows de l'ensemble à la toute fin (D-62).

Cas particuliers : si Q3 reçoit la réponse 3, CAL-g et la partie « références » de CAL-h attendent un nouvel accord. Si Q2 reçoit la réponse 4, CAL-c, CAL-g et CAL-i attendent le lot de K. Si Q1 reçoit la réponse 3, la fiche est à réécrire.

## Fichiers attribués (seuls modifiables)

**Aucun passage n'est accordé à la rédaction.** Chaque fichier d'un autre chantier porte « passage à annoncer par ORCH (P-6), non encore annoncé ». Les titulaires marqués « à relever » se lisent au registre à l'étape 0, et chaque liste se ferme par chemin complet (étape 0, point 6).

- **Commun** : `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (cette fiche).
- **CAL-a** (intégré, D-141) : `src/core/domain/workdays.ts`, `src/core/domain/public-holidays.ts`, `tests/unit/cal-jours-domaine.test.ts`, `tests/unit/cal-paques.test.ts`.
- **CAL-b** (lancé le 2026-11-04, D-142 ; passages accordés le 2026-11-04 par ORCH, annonces P-6 écrites) :
  - nouveaux : `src/core/contracts/api/workcal.ts`, `src/core/domain/workcal-resolve.ts`, `src/backend/modules/workcal/index.ts`, `src/backend/modules/workcal/migrations.ts`, `src/backend/modules/workcal/service.ts`, `src/backend/modules/workcal/read.ts`, `src/renderer/api/workcal.ts` (crochet d'écran unique, D-142), `tests/unit/cal-resolution.test.ts`, `tests/unit/cal-feries.test.ts`, `tests/integration/cal-workcal-api.test.ts`, `tests/integration/cal-workcal-portees.test.ts`, `tests/integration/cal-workcal-droits.test.ts` ;
  - `src/core/domain/workdays.ts` et `src/core/domain/public-holidays.ts` (fichiers de CAL-a, ce chantier : demi-journées, rythme de deux semaines, liste des fériés) ;
  - `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` (uniquement une entrée chacun ; COORD) ;
  - `src/core/access/catalog.ts` (uniquement les lignes `workcal.*` ; COORD, K) ;
  - `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (uniquement les entrées `workcal` ; titulaires relevés à l'étape 0) ;
  - `tests/unit/migrations-frozen.test.ts` (uniquement l'entrée `workcal.0001_init` ; COORD ; CORR-MIGRATIONS-FIGEES est clos) ; `tests/integration/f3b-garde-inventaire.test.ts` (uniquement `EXCEPTIONS` ; F3B clos) ; `tests/unit/access.test.ts` (uniquement si `workcal.get` est toujours permise, Q8) ;
  - `scripts/check-boundaries.mjs` (uniquement une exception nominative pour `workcal/read.ts` si un consommateur d'essai l'exige ; COORD) ; `docs/CONTRACTS.md` (uniquement une ligne ; COORD).
- **CAL-l** (lancé le 2026-11-09, D-185 ; après D-183 et D-184, réponses du propriétaire du 2026-11-09 ; seul lot CAL actif ; passages accordés par ORCH, annonces P-6 écrites dans le commit de lancement D-185 à COORD, R, SEC et S ; deux exceptions de `scripts/check-boundaries.mjs` écrites par ORCH dans le commit de lancement, une neuve pour `automations/service.ts`, une étendue pour `portfolio/service.ts` ; une migration additive, `automations.0004_barriere_jours_travail`, écrite par le lot sous passage COORD) :
  - **Fonction au registre.** `CAL.cadence-jours` (UC-16, UC-15 ; cadence « tous les N jours de travail » et changement de la façon de compter d'une répétition, D-183 (1), D-184 QL-3), inscrite par ORCH avant le lancement ; sur `CAL.charge-jours` (UC-21), la mention « charge partagée d'un projet emprunté (I5, D-183 (3), D-184 QL-5) : lot CAL-l ».
  - **Annonces P-6.**
    - COORD : T11 clos (noyau, contrat, serveur, migration, écrans et essais des automatisations ci-dessous) ; CORR-MIGRATIONS-FIGEES clos (`tests/unit/migrations-frozen.test.ts`, entrée neuve) ; F3 clos (`relay-text.ts`, `f3-relais-table.test.ts`) ; E clos (`src/core/finance/workload.ts`) ; T8 clos (`timeline-messages.ts`) ; exceptions de `check-boundaries.mjs` écrites par ORCH.
    - R (CH-40) : `src/core/portfolio/workload.ts` ; R et SEC : `src/backend/modules/portfolio/service.ts`.
    - S : guides 04, 06, 07, 13 et 16, passages ci-dessous.
  - **Mots du départ** (étape 2 (a)) :
    - `src/core/domain/workday-words.ts` (neuf ; uniquement la constante `DEPARTURE_DAYS` et son commentaire ; n'importe rien) ;
    - `src/core/domain/relay-text.ts` (uniquement `DAY_ORIGIN_WORDS.default` et l'import de la constante ; jamais `dueText`, `bannerText`, `lentWindowText`, `endNoticeText`, `formatRelayDay` ; F3 clos, COORD) ;
    - `src/core/finance/workload.ts` (uniquement le cas `default` de `workloadDaysLabel`, `WORKLOAD_DAYS_TEXT` et l'import de la constante ; jamais la répartition ni la capacité ; E clos, COORD) ;
    - `src/renderer/features/projects/views/timeline-messages.ts` (uniquement l'origine `default` de `daysSentence` et de `barOrigin`, et l'import de la constante ; T8 clos, COORD) ;
    - `src/core/domain/automation-steps.ts` (uniquement `dueCountedNote` et l'import de la constante ; jamais `dueInWorkdays`, `runIdFor`, `isNearDay`, `planButtonRun` ; T11 clos, COORD) ;
    - `src/renderer/features/projects/views/automation-run.ts` (uniquement : en (a), `originOf` pour l'origine `default` et l'import de la constante ; en (i), `templateAssignee`, qui délègue à `templateAssigneeOf`, et son import ; aucun appel de méthode neuf, `t11-balayage.test.ts:49-52` ; jamais `dueDaysFrom` ni `assigneeOf` ; T11 clos, COORD).
  - **Barrière de version** (étape 2 (d) ; T11 clos, CORR-MIGRATIONS-FIGEES clos, COORD) :
    - `src/backend/modules/automations/migrations.ts` (uniquement la migration neuve `automations.0004_barriere_jours_travail`, index seul, sans table ni colonne, et son commentaire ; jamais les migrations 0001 à 0003) ;
    - `tests/unit/migrations-frozen.test.ts` (uniquement l'entrée neuve `automations.0004_barriere_jours_travail` et son commentaire) ;
    - `tests/unit/t11-migration.test.ts` (uniquement l'intitulé `:31` et les listes des migrations du module, `:32` et `:69`).
  - **Noyau de la cadence** (T11 clos, COORD) :
    - `src/core/domain/automation-dates.ts` (uniquement `REPEAT_UNITS`, `RepeatUnit`, la fonction neuve du mode d'une unité, `RULE_UNIT_MESSAGE` et `RULE_EVERY_MESSAGE`, la garde qui fait rendre `null`, `-1` ou `false` aux fonctions du calendrier pour `'workday'`, et les fonctions neuves de l'avance en jours de travail ; jamais le calcul des mois, des jours ni des semaines du calendrier) ;
    - `src/core/domain/automation-repeat.ts` (uniquement `validateRepeat` et `readRepeat` pour `'workday'` et sa borne, `isOccurrenceOf` et `planOpening` pour la garde, les fonctions neuves — plan d'ouverture enchaîné, contrôle pur de la date, `templateAssigneeOf`, et pour le changement de la façon de compter `modeChangeStart`, `judgeModeChange` et les dates de l'ancienne façon qui ne seront plus proposées — et leurs messages ; jamais `dueOfOccurrence` ni `DUE_OFFSET_MAX` ; `validateRepeat` garde ses quatre clés).
  - **Contrat** (T11 clos, COORD) :
    - `src/core/contracts/api/automations.ts` (uniquement les deux `z.enum` d'unité de `automation.setDueRepeat` et `automation.saveRepeat`, le champ facultatif `modeChangeOn` de `automation.saveRepeat` et le champ facultatif `modeChange: z.literal(true)` de `automation.setDueRepeat`, et les commentaires de `DueRepeatRecord.unit`, `CardRepeatRecord.unit` et de ces deux méthodes ; aucune méthode, aucun autre champ).
  - **Serveur** (T11 clos, COORD) :
    - `src/backend/modules/automations/service.ts` (uniquement : dans `beginRepeatRun`, le contrôle d'une date en jours de travail par `readCalendarOf`, la personne du modèle par `templateAssigneeOf` et la date de référence ; dans `saveRepeat` et `setDueRepeat`, le refus du changement implicite et le contrôle du changement explicite par `judgeModeChange` (marque, jour du geste proche de l'horloge à l'origine, dernière carte faite ; dans `setDueRepeat`, la lecture d'une avance non annulée partie de la carte dans `automation_due_occurrences`, pour le refus « a avancé entre-temps »), à l'origine et au point (`replaySource`), et la borne ; les résumés neufs de `SUMMARY` pour un changement de façon de compter, sous les types d'événement existants ; les imports ; jamais `claim`, `finishRun`, `beginDueRun`, `advanceSeries`, `mergeRivalFinish`, `toCardRepeat`, `toRepeat`, ni les autres résumés du Journal ; aucune lecture de calendrier dans `saveRepeat` ni `setDueRepeat`).
  - **Écrans de la cadence** (T11 clos, COORD) :
    - `src/renderer/features/projects/views/AutomationRepeatsPanel.tsx` (uniquement le choix de l'unité de `RepeatEditor` et la phrase du mode, en (h) ; en (j), le bouton « Changer la façon de compter… » **sur la ligne** d'une répétition lisible non mise de côté, rendu seulement avec `canEdit`, et sa fenêtre de confirmation (`Modal`), qui envoie les valeurs de la ligne relue, avec la lecture des jours par `loadDueDays` et la personne du modèle par `templateAssignee` ; jamais `RepeatEditor` au-delà du choix de l'unité et de la phrase du mode ; `data-testid` neufs `repeat-mode-change` et `repeat-mode-confirm`) ;
    - `src/renderer/features/projects/DueRepeatSection.tsx` (uniquement le choix de la cadence avant la case, l'unité du même mode en modification et la phrase du mode, en (h) ; en (j), le bouton « Changer la façon de compter… » d'une série en service, rendu seulement avec `canSet`, et sa confirmation, avec la lecture des jours par `loadDueDays(ui.me, ui.today(), projectId)` et la personne de la carte créée par `templateAssigneeOf(def, item.typeKey, item.fields)`, pour l'origine et la phrase du compte qui ne lit pas les jours (RC2-10) ; `data-testid` existants gardés, neufs `due-mode-change` et `due-mode-confirm`) ;
    - `src/renderer/features/projects/views/automation-mode-change.ts` (neuf, en (j) ; fonctions pures de l'aperçu du changement — point de départ, prochaine date, date d'après et jour gardé, origine, dates de l'ancienne façon (`planOpening` pour une ancienne règle du calendrier, plan enchaîné pour une ancienne règle en jours de travail), refus faute de jours lus — par `modeChangeStart` et les fonctions du noyau ; n'appelle aucune méthode ; n'importe que le noyau et `automation-run.ts` (types, `templateAssignee`)) ;
    - `src/renderer/features/projects/views/automation-repeat-messages.ts` (uniquement `everyText`, `REPEATS_HELP` et les phrases neuves : unité, mode, date comptée, carte non créée faute de jours lus, et en (j) celles du changement de la façon de compter, dont la raison « Pas créées : … » de `createMissed`) ;
    - `src/renderer/features/projects/views/automation-due-messages.ts` (uniquement `dueEveryText`, `DUE_HELP`, `dueAdvanced` (origine facultative) et les phrases neuves : unité, mode, refus, et en (j) celles du changement de la façon de compter ; jamais `dueOffNote`) ;
    - `src/renderer/features/projects/views/automation-open.ts` (uniquement : `planOpenings`, avec sa branche « jours de travail » — jours lus par `ctx.dueDays` avec la personne du modèle, plan enchaîné et, si les jours ne sont pas lus, la phrase dans `notApplicable`, sans date ni manquée ; `PlannedRepeat` et `OpenCreated` (champs facultatifs de la date comptée : origine, jour non travaillé) ; `createMissed` pour le même plan, et, en (j), aucun envoi d'une date d'avant la première date de la répétition relue (raison dite par `notApplicable`) ; la date comptée et son origine rendues par `createOccurrence` ; jamais l'ordre des gestes, `openBlocker`, `isLentFromHere`) ;
    - `src/renderer/features/projects/views/use-open-repeats.ts` (uniquement : la lecture des jours avant `planOpenings` quand une répétition compte en jours de travail (`:127-131`) ; dans `makeMissed`, la même lecture des jours (`:202`) ; `createdDetails` et `linesOf` pour les phrases neuves) ;
    - `src/renderer/features/projects/views/automation-due.ts` (uniquement `planDue` : la branche « jours de travail », avec les jours de `ctx.dueDays` et la personne de la carte créée par `templateAssigneeOf`, et son import) ;
    - `src/renderer/features/projects/views/use-due-repeat.ts` (uniquement le message rendu par `advanceDue` : origine de la date comptée, refus pour jours non lus) ;
    - `src/renderer/features/projects/views/use-automations.ts` (uniquement les types d'unité de `saveRepeat` et de `setDueRepeat`, dans l'interface (`:135`, `:140`) et dans leurs implémentations (`:248-260`), et le champ facultatif du changement de la façon de compter qu'elles transmettent (`modeChangeOn`, `modeChange`) ; jamais `loadDueDays`, `board`, `blockedOf`).
  - **Charge partagée** :
    - `src/core/portfolio/workload.ts` (uniquement `WorkloadProjectInput.carried`, son emploi pour la charge de ce projet dans `computeSharedWorkload` (`:110`) et les deux phrases neuves des explications ; jamais la capacité partagée, `days` des ressources, les alertes ni `nameWarnings` ; R, CH-40) ;
    - `src/backend/modules/portfolio/service.ts` (uniquement `workload()`, `workDays()` et l'import de `../workcal/read` ; R, SEC).
  - **Phrases de transition** (fin de lot ; ce chantier) :
    - `src/renderer/features/workdays/workdays-messages.ts` (uniquement `TEAM_PHRASE` et son commentaire ; jamais `TEAM_DEFAULT_NOTE`) ;
    - `src/renderer/features/workdays/people-workdays-messages.ts` (uniquement `ONLY_RECORDED_NOTE` ; jamais `COPY_NOTE`) ;
    - `src/renderer/features/workdays/WorkDaysPage.tsx` (uniquement le commentaire de tête, `:1-7`).
  - **Essais neufs** :
    - `tests/unit/cal-cadence-jours.test.ts` ;
    - `tests/unit/cal-charge-pret.test.ts` ;
    - `tests/unit/cal-mots-depart.test.ts` ;
    - `tests/unit/guide-cal-cadence.test.ts` ;
    - `tests/integration/cal-cadence-serveur.test.ts` ;
    - `tests/integration/cal-charge-pret-serveur.test.ts` ;
    - `tests/unit-web/cal-cadence-ecrans.test.ts` ;
    - `tests/e2e/cal-cadence-jours.spec.ts` ;
    - `tests/e2e/cal-charge-pret.spec.ts` ;
    - `tests/e2e/helpers/cal-l-calendriers.ts` (fonctions pures `cadenceCalendars` et `chargePretCalendars`, sans Playwright ; n'importe que `src/core/domain/dates.ts` et `src/core/domain/public-holidays.ts`).
  - **Essais existants** (uniquement les assertions rendues fausses, relevées au journal avant modification ; e2e réécrits avec un calendrier explicite) :
    - mots : `tests/integration/cal-pret-echeance-serveur.test.ts` (uniquement l'intitulé `:63` et `:67`) ; `tests/integration/f3-relais-table.test.ts` (uniquement le commentaire `:100` et `:103` ; F3 clos, COORD) ; `tests/unit/cal-pret-echeance.test.ts` (uniquement `:125` et `:127`) ; `tests/unit-web/cal-planning-ecrans.test.ts` (uniquement `:107`, `:114`, l'intitulé `:276` et `:280`) ; `tests/unit-web/cal-charge-ecrans.test.ts` (uniquement `:74` et `:97`) ;
    - mots, seulement les assertions dont le calendrier est celui du départ (rien de réglé), relevées à l'étape 0 : `tests/integration/cal-gestes-repetitions.test.ts`, `tests/integration/cal-echeance-repetee-jours.test.ts`, `tests/unit-web/cal-echeance-repetee-jours.test.ts`, `tests/e2e/cal-gestes-jours.spec.ts`, `tests/e2e/cal-echeance-repetee-jours.spec.ts` ;
    - `tests/unit-web/cal-gestes-ecrans.test.ts` (une seule entrée ; uniquement : les assertions de l'origine du départ, `:46`, `:58`, `:64` et `:183`, confirmées à l'étape 0, en (a) ; l'intitulé et l'assertion de `REPEATS_HELP`, `:117-119`, en (h) ; les phrases de transition, `:120-132`, en (l)) ;
    - `tests/unit-web/cal-jours-equipe-ecran.test.ts` (une seule entrée ; uniquement : `:60`, guide 04 `:949`, en (a) ; les phrases de transition, `:39-69` hors `:60`, en (l)) ;
    - `tests/unit/guide-cal-pret-jours.test.ts` (une seule entrée ; uniquement : `:31-33`, charge partagée, en (c) ; `:34-36`, transition, en (l)) ;
    - cadence, seulement si le choix de la cadence avant la case, les quatre unités, le bouton « Changer la façon de compter… » ou les aides les rendent faux (T11 clos, COORD) : `tests/unit-web/t11-echeance-ecrans.test.ts`, `tests/unit-web/t11-repetition-ecrans.test.ts`, `tests/e2e/t11-echeance.spec.ts`, `tests/e2e/t11-repetition.spec.ts` ;
    - charge partagée : `tests/integration/cal-pret-jours.test.ts` (uniquement le cas `:364-369`, intitulé et assertion) ;
    - phrases de transition : `tests/e2e/cal-jours-equipe.spec.ts` (uniquement `:50`).
  - **Guide** (S) :
    - `docs/guide/04-projets-vues.md` (uniquement :
      - en (a), les deux passages de `:949` : « sans réglage, l'équipe travaille du lundi au vendredi » et l'origine « lundi à vendredi (jours de départ) » ;
      - en (c), dans `:845`, la clause « la charge partagée du portefeuille garde les jours de votre espace » ;
      - en (k), dans « Échéance qui se répète », la phrase du choix de la cadence (`:795`), une puce « Tous les N jours de travail » et une puce « Changer la façon de compter » ; dans « Cartes qui se répètent », la liste des cadences et la dernière phrase de `:812` (« Les dates des répétitions … pour les répétitions déjà créées comme pour les nouvelles ; … »), une puce « Tous les N jours de travail » et une puce « Changer la façon de compter » ;
      - en (l), dans `:845`, le passage de « ; les autres nombres ne les comptent pas encore : » jusqu'à « en attendant une décision. ») ;
    - `docs/guide/06-risques-budget.md` (uniquement « sinon lundi à vendredi », `:53`, en (a)) ;
    - `docs/guide/07-portefeuille.md` (uniquement, dans « Charge partagée » : les origines de `:64`, en (a) ; une phrase du projet emprunté et des jours dits sous chaque nom, après `:64`, en (c)) ;
    - `docs/guide/13-comptes-equipe.md` (uniquement : « Sans réglage, l’application compte du lundi au vendredi. », `:278`, en (a) ; « Limite actuelle », `:263-266`, avec la phrase de mise à jour des postes et du point (changement de la façon de compter compris), et la phrase de l'équipe, `:295`, en (l)) ;
    - `docs/guide/16-partage-de-projet.md` (uniquement la puce « La charge partagée (portefeuille) », `:173-174`, en (c)).
  - **Fiche** :
    - `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement « Journal du lot CAL-l », « Demandes du lot CAL-l » (L1, L2…) et « Limites du lot CAL-l »).
  - **Demandes prévues, à inscrire dans « Demandes du lot CAL-l »** :
    - L1 (ORCH, à l'intégration) : docs/CONTRACTS.md (unité workday, contrôle de la cadence par le serveur et exception de frontière, changement de la façon de compter : champs modeChangeOn et modeChange, changement explicite contrôlé sans calendrier et changement implicite refusé, à l'origine et au point, R-ANCIEN ; barrière de version automations.0004, champ carried de la charge partagée et exception étendue, constante des mots) ; inventaire de la fiche ; docs/STATUS.md ; registre ; bilan du chantier ;
    - L2 (information, à dire ; D-184 QL-3) : changement de la façon de compter pendant que deux postes travaillent. Carte qui se répète : une carte créée ailleurs le jour même fait refuser le changement au point (« La répétition a changé entre-temps… ») ; une carte créée ailleurs un jour antérieur est gardée, et la suite part de la prochaine date choisie au geste, non de cette carte ; un poste qui n'a pas reçu le changement et modifie ou met en pause la répétition est refusé au point (« … a été changée sur un autre poste … »). Échéance qui se répète : une avance faite ailleurs avant le changement le fait refuser au point (« L’échéance de cette carte a avancé entre-temps… ») ; une avance faite par un poste qui n'a pas encore reçu le changement compte encore à l'ancienne façon (aucun contrôle de date au point), et l'avance suivante compte avec la nouvelle ; deux postes qui cochent hors ligne « Répéter l’échéance » de la même carte dans deux façons de compter : la seconde est refusée au point (« … a été réglée ou changée sur un autre poste … »). Le serveur ne recompte pas la prochaine date avec les jours de la personne (pas de sonde sur les jours à venir). Les dates de l'ancienne façon qui n'avaient pas donné de carte depuis la dernière carte faite ne sont plus proposées après le changement ; la fenêtre les liste avant ; celles que le bandeau proposait encore ne se créent plus, et le bandeau le dit. En semaines et en mois, le jour de la semaine ou du mois devient celui de la prochaine date (après un février raccourci, le 28) ; le geste ne s'annule pas ; « Modifier » règle un autre jour par la date « à partir du ». (La première partie de F2, calcul par le serveur pour un compte limité, est écartée par D-184 QL-4 : aucune Demande.)
    - L3 (information) : deux postes qui n'ont pas reçu le même changement de jours peuvent créer chacun une carte, à deux dates voisines ;
    - L4 (information) : poste ou point anciens (R-ANCIEN). Un poste sans automations.0004 refuse les fichiers des postes à jour et ne rejoint pas l'équipe. Un poste déjà membre resté ancien ne reçoit ni les répétitions « tous les N jours de travail » ni les changements de façon de compter ; ses modifications et mises en pause de la même répétition, et ses réglages de l'échéance en service, sont refusés au point ; une carte qu'il crée à une date de l'ancienne façon est acceptée au point (contrôle de la date à l'origine) et la suite repart d'elle ; une avance qu'il fait compte encore à l'ancienne façon (aucun contrôle de date au point) ; « Ne plus répéter » puis « Répéter l’échéance » remet l'échéance dans l'ancienne façon, et le Journal note une mise de côté puis un réglage (constats, essais 2.26 et 2.27). Un point resté ancien refuse les deux, qui restent sur le poste qui les a faits. Un vrai poste d'avant n'est pas observable dans le conteneur ;
    - L5 (information, à dire) : un client modifié qui a le droit de réclamer une carte qui se répète peut apprendre, refus par refus, si un jour passé est une date de la cadence d'une autre personne ; c'est la même famille que le refus des règles (D-158) et que la limite (h) gardée par D-183 (2). Le changement de la façon de compter n'ajoute aucune sonde : le serveur le juge sans calendrier.
  - **Non attribués** (tout besoin d'y toucher passe par une Demande L…) :
    - jours de travail : src/core/domain/workdays.ts, src/core/domain/workcal-resolve.ts, src/core/domain/public-holidays.ts, src/core/domain/workcal-lent.ts, src/core/domain/dates.ts, src/core/domain/fields.ts, src/core/domain/item-decisions.ts, src/core/domain/method-model.ts, src/core/contracts/api/workcal.ts, src/backend/modules/workcal (tout le dossier, dont service.ts et ses résumés du Journal), src/renderer/api/workcal.ts, src/renderer/features/workdays/team-rhythm-messages.ts ;
    - Journal : src/core/journal/action-labels.ts (aucun type ni libellé neuf), tests/integration/journal-csv-libelles.test.ts ;
    - automatisations hors du lot : src/core/domain/automation-limits.ts, src/core/domain/automation-rules.ts, src/backend/modules/automations/index.ts, src/backend/modules/rules/service.ts, src/renderer/features/projects/views/automation-undo.ts, src/renderer/features/projects/views/card-copy-run.ts, src/renderer/features/projects/views/rules-run.ts, src/renderer/features/projects/views/rules-due.ts, src/renderer/features/projects/views/use-rules-engine.ts, src/renderer/features/projects/views/DueOccurrencesDialog.tsx, src/renderer/features/projects/views/DueRepeatLayer.tsx, src/renderer/features/projects/views/AutomationOpenBanner.tsx, src/renderer/features/projects/CardAutomations.tsx ;
    - tableaux et modèles : src/backend/modules/boards (tout le dossier ; le serveur de la cadence lit la table des modèles par requête, sans import) ;
    - synchronisation et rejeu : src/backend/api/dispatcher.ts, src/backend/sync-server (tout le dossier), src/backend/modules/sync (tout le dossier), src/backend/workspace/session.ts, src/backend/db/migrations.ts ;
    - charge et accès : src/backend/modules/access/service.ts, src/backend/modules/finance/service.ts, src/core/contracts/api/finance.ts, src/core/contracts/api/portfolio.ts, src/core/finance/index.ts, src/core/portfolio/index.ts, src/renderer/features/finance/WorkloadTab.tsx, src/renderer/features/portfolio/WorkloadPanel.tsx ;
    - prêt et partage : src/core/domain/project-relay.ts, src/core/domain/relay-guard.ts, src/core/contracts/project-file.ts, src/backend/modules/projectfile (tout le dossier), src/renderer/features/sharing (tout le dossier, dont relay-messages.ts, phrases « fériés de métropole » et rythme de base gardés) ;
    - planning : src/core/domain/timeline-scale.ts, src/core/domain/workday-spans.ts, src/backend/modules/planning (tout le dossier), src/renderer/features/projects/views/TimelineView.tsx ;
    - droits et listes énumérées : src/core/access/catalog.ts, src/backend/modules/sync/recovery-fields.ts, tests/unit/access.test.ts, tests/integration/recovery-fields-inventory.test.ts, tests/integration/f3b-garde-inventaire.test.ts, tests/integration/f1a-sans-migration.test.ts, tests/unit/t11-balayage.test.ts, tests/integration/t5-modeles-creation.test.ts, tests/integration/d3-terminee-sans-effet.test.ts ;
    - frontières et contrats, écrits par ORCH : scripts/check-boundaries.mjs, docs/CONTRACTS.md, docs/formats/POSPROJET.md ;
    - guides hors des passages : docs/guide/05-phases-jalons.md (exemple de rythme gardé) ;
    - montages et aides d'essai, importés ou recopiés sans modification : tests/integration/t11-exec-montage.ts, tests/integration/f3-montage.ts, tests/integration/b2-champs-deux-postes.test.ts (récepteur à contrat ancien, recopié), src/renderer/components/ui.tsx (`Modal`, `Button`, importés), src/renderer/features/projects/views/AutomationsDialog.tsx, tests/integration/cal-echeance-repetee-jours.test.ts (hors assertions relevées), tests/integration/cal-pret-fichier.test.ts, tests/e2e/app.ts, tests/e2e/helpers (tout le dossier, sauf cal-l-calendriers.ts, neuf), tests/fixtures/espace-reference (tout le dossier) ;
    - essais gardés, rejoués sans retouche (hors assertions relevées et inscrites plus haut) : tests/unit/t11-dates.test.ts, tests/unit/t11-repetition.test.ts, tests/unit/t11-gestes.test.ts, tests/unit/cal-gestes-jours.test.ts, tests/integration/t11-repetition-api.test.ts, tests/integration/t11-repetition-deux-postes.test.ts, tests/integration/t11-repetition-fichier.test.ts, tests/integration/t11-repetition-forge.test.ts, tests/integration/t11-repetition-lecture-partielle.test.ts, tests/integration/t11-echeance-api.test.ts, tests/integration/t11-echeance-deux-postes.test.ts, tests/integration/t11-echeance-fichier.test.ts, tests/integration/t11-echeance-forge.test.ts, tests/integration/t11-echeance-lecture-partielle.test.ts, tests/integration/t11-sans-effet.test.ts, tests/integration/t11-ouverture.test.ts, tests/integration/cal-charge-serveur.test.ts, tests/integration/cal-charge-fuites.test.ts, tests/integration/acces-fuites-charge-colonnes.test.ts, tests/integration/cal-pret-fuites.test.ts, tests/integration/cal-planning-pret.test.ts, tests/integration/cal-rythme-equipe-api.test.ts, tests/integration/sm02-espace-reference.test.ts, tests/integration/sm11-espace-avant-studio.test.ts, tests/unit/cal-charge-jours.test.ts, tests/unit/guide-cal-pret-echeance.test.ts, tests/unit-web/cal-personnes-ecrans.test.ts, tests/e2e/t11-boutons.spec.ts, tests/e2e/cal-charge-jours.spec.ts, tests/e2e/cal-pret-jours.spec.ts, tests/e2e/cal-pret-echeance.spec.ts, tests/e2e/cal-jours-personne.spec.ts, tests/e2e/portfolio.spec.ts, tests/e2e/finance.spec.ts, tests/e2e/m1-mots-refus.spec.ts ;
    - documents d'ORCH : docs/STATUS.md, docs/DECISIONS.md, docs/USE_CASES.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md, docs/coordination/LIVRAISONS.md, docs/chantiers/controle/bilan-2026-11-08-cal-jours-de-travail.md.

---
- **CAL-j** (lancé le 2026-11-08, D-181 ; après la clôture de D-180 ; la Demande 5 est son étape 1a, condition « Demande 5 intégrée avant CAL-j » levée par D-181 ; passages accordés par ORCH, annonces P-6 écrites dans le commit de lancement D-181 à COORD et à S ; l'exception de `scripts/check-boundaries.mjs` est étendue par ORCH dans le commit de lancement) :
  - **Fonction au registre.** `CAL.pret-echeance` (UC-42, UC-15), inscrite par ORCH avant le lancement ; la Demande 5 y est rattachée.
  - **Annonces P-6.**
    - COORD : F3, F3B et F3D clos (`F3.relais-projet` repris par F3B, registre `:679`) ; `relay.ts`, `project-relay.ts`, `relay-text.ts`, contrats `project-relay.ts` et `api/projectfile.ts`, `f3-relais-table.test.ts`, `f3-relais-projet.spec.ts`, `tests/e2e/helpers/cal-pret-calendrier.ts` ; effet de la Demande 5 sur `lent-guard.ts` ; exception de `check-boundaries.mjs` étendue par ORCH.
    - S : guide 16, trois passages.
  - **Étape 1a, Demande 5** (F3 et F3B clos ; passage COORD) :
    - `src/backend/modules/projectfile/relay.ts` (uniquement `todayOf`, son commentaire et l'import de `toIsoDate`) ;
    - `tests/integration/cal-pret-aujourdhui.test.ts` (neuf).
  - **Noyau du prêt** (F3, F3B et F3D clos ; passage COORD) :
    - `src/core/domain/project-relay.ts` (uniquement le type `RelayDue` et ses champs facultatifs `counted`, `off` et `origin`, le type neuf `RelayDays`, `relayDue` avec son troisième paramètre facultatif, et leurs commentaires ; jamais `judgeUntil`, `isRealDate`, `addYears` (appelée, pas modifiée), `canonicalRows`, les fonctions d'état, l'offre ni les noms de fichier) ;
    - `src/core/domain/relay-text.ts` (uniquement `dueText` et ses mots ; jamais `bannerText`, `lentWindowText`, `endNoticeText`, `formatRelayDay` ni les phrases de F3D) ;
    - `src/core/contracts/project-relay.ts` (uniquement les commentaires de `RELAY_LIMITS.soonDays` et de `RELAY_LIMITS.maxYears` ; aucune valeur changée).
  - **Serveur et contrat** (passage COORD) :
    - `src/backend/modules/projectfile/relay.ts` (en plus de l'étape 1a, uniquement `listRelays` : le calendrier résolu par le serveur pour chaque ligne ouverte d'un prêt daté, avec le nom `null`, une lecture par projet et par appel, et `due` construit champ par champ ; et l'ajout de `readCalendarOf` à l'import de `../workcal/read` ; jamais `giveProject`, `givePreview`, `handBackProject`, `reclaimRelay`, `extendRelay`, `checkGiftable`, `relayInspection`, ni le champ `workdays` de CAL-i) ;
    - `src/core/contracts/api/projectfile.ts` (uniquement le champ facultatif `counted` de `ProjectRelayView.due` et le commentaire de `due`).
  - **Essais neufs** :
    - `tests/unit/cal-pret-echeance.test.ts` ;
    - `tests/unit/guide-cal-pret-echeance.test.ts` ;
    - `tests/integration/cal-pret-echeance-serveur.test.ts` ;
    - `tests/e2e/cal-pret-echeance.spec.ts` ;
    - `tests/e2e/helpers/cal-pret-calendrier.ts` (fonction pure `pretCalendars`, sans Playwright ; n'importe que `src/core/domain/dates.ts` et `src/core/domain/public-holidays.ts`).
  - **Essais existants** (uniquement les assertions rendues fausses ou écrites ici, relevées au journal avant modification) :
    - `tests/integration/f3-relais-table.test.ts` (uniquement `:100`, la valeur de `days`, et `:102`, le texte ; F3 clos, COORD) ;
    - `tests/e2e/f3-relais-projet.spec.ts` (uniquement : `inDays`, `:103`, au jour local ; l'import de `isoToday`, `addDays` et `pretCalendars` ; dans le parcours 1, la pose du calendrier de `pretCalendars` sur le seul poste de Paul, après `ensureTestVault`, `:123`, et avant le don ; une assertion « À rendre le … » sans « tombe un jour non travaillé » sur la ligne de Paul, à côté de `:152` ; F3 clos, COORD).
  - **Guide** (S) :
    - `docs/guide/16-partage-de-projet.md` (uniquement la puce du bandeau de « Donner un projet », `:116-117` ; une phrase à part dans « Jours de travail portés par un prêt », `:156-172`, sans toucher les phrases gardées par `guide-cal-pret-jours.test.ts:43-52` ; une puce de « Limites connues », `:308` et suivantes).
  - **Fiche** :
    - `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement « Journal du lot CAL-j », « Demandes du lot CAL-j » (J1, J2…) et « Limites du lot CAL-j »).
  - **Demandes prévues, à inscrire dans « Demandes du lot CAL-j »** :
    - J1 (ORCH) : jours UTC des instants montrés (« Donné à … le », « Vous l’avez prêté le », « Rendu à … le », lignes fermées de la liste) ; hors du lot ;
    - J2 (ORCH, à l'intégration) : phrases de transition, sans clore la transition : l'échéance des prêts ajoutée à TEAM_PHRASE (workdays-messages.ts ligne 17), à la phrase de l'équipe du guide 13 (ligne 294) et au guide 13 « Limite actuelle » (lignes 263 à 266) ; le prêt retiré de ce qui reste en jours du calendrier au guide 04 (ligne 845), la cadence des répétitions gardée (F2 ouverte) ; ONLY_RECORDED_NOTE relue, inchangée pour le prêt ; essais qui figent ces phrases (cal-gestes-ecrans.test.ts lignes 121 à 125, cal-jours-equipe-ecran.test.ts ligne 40, cal-jours-equipe.spec.ts, guide-cal-pret-jours.test.ts lignes 34 à 36) ; docs/CONTRACTS.md ; inventaire de la fiche ;
    - J3 (information) : autres jours UTC hors du prêt (asOf de la charge, de la charge partagée et du filtre d'accès ; tolérance d'horloge des automatisations), et overdueDays du refus de F3B en jours du calendrier.
  - **Non attribués** (tout besoin d'y toucher passe par une Demande J…) :
    - garde et relais du poste : src/core/domain/relay-guard.ts, src/backend/modules/projectfile (tout le dossier, dont lent-guard.ts, take.ts, shared.ts, service.ts, select.ts, update.ts, verify.ts, apply.ts, end-notices.ts, index.ts ; sauf relay.ts, uniquement ce que le bloc écrit), src/core/contracts/project-file.ts ;
    - écrans du partage : src/renderer/features/sharing (tout le dossier, dont relay-messages.ts, RelaysPanel.tsx, RelayBanner.tsx, GivePanel.tsx, MotiveDialog.tsx, lent-confirm-messages.ts, use-relays.ts), src/renderer/api/client.ts, src/renderer/components/ExportProjectPanel.tsx ;
    - jours de travail : src/core/domain/workdays.ts, src/core/domain/workcal-resolve.ts, src/core/domain/public-holidays.ts, src/core/domain/workcal-lent.ts, src/core/domain/dates.ts, src/core/domain/text.ts, src/core/contracts/api/workcal.ts, src/backend/modules/workcal (tout le dossier), src/renderer/api/workcal.ts ;
    - session et horloge : src/backend/workspace/session.ts ;
    - autres jours UTC, hors du prêt : src/backend/modules/finance/service.ts, src/backend/modules/access/service.ts, src/backend/modules/portfolio/service.ts, src/backend/modules/automations/service.ts, src/backend/modules/rules/service.ts ;
    - frontières et contrats, écrits par ORCH : scripts/check-boundaries.mjs, docs/CONTRACTS.md, docs/formats/POSPROJET.md ;
    - phrases de transition et leurs essais, écrits par ORCH (Demande J2) : src/renderer/features/workdays/workdays-messages.ts, src/renderer/features/workdays/people-workdays-messages.ts, docs/guide/13-comptes-equipe.md, docs/guide/04-projets-vues.md, tests/unit-web/cal-gestes-ecrans.test.ts, tests/unit-web/cal-jours-equipe-ecran.test.ts, tests/e2e/cal-jours-equipe.spec.ts, tests/unit/guide-cal-pret-jours.test.ts ;
    - aides des e2e : tests/e2e/app.ts, tests/e2e/helpers (tout le dossier, sauf cal-pret-calendrier.ts, neuf) ;
    - essais gardés, rejoués sans retouche : tests/unit/f3-noyau-etats.test.ts, tests/unit/f3b-noyau-garde.test.ts, tests/unit/cal-pret-copie.test.ts, tests/unit/cal-pret-non-servie.test.ts, tests/integration/f3-rendre.test.ts, tests/integration/f3b-garde-api.test.ts, tests/integration/f3-horloges.test.ts, tests/integration/f3-montage.ts, tests/integration/f3b-montage.ts, tests/integration/f3-donner.test.ts, tests/integration/f3-gardes-usage.test.ts, tests/integration/f3-sans-regression.test.ts, tests/integration/f3b-garde-inventaire.test.ts, tests/integration/f3b-sans-effet.test.ts, tests/integration/f3b-fin-sans-effet.test.ts, tests/integration/f3b-fin-api.test.ts, tests/integration/f3d-retour-lecture-seule.test.ts, tests/integration/cal-pret-jours.test.ts, tests/integration/cal-pret-fichier.test.ts, tests/integration/cal-pret-fichier-forge.test.ts, tests/integration/cal-pret-fuites.test.ts, tests/integration/cal-planning-pret.test.ts, tests/integration/t12-echeances-pret.test.ts, tests/integration/t12-echeances-sans-effet.test.ts, tests/integration/t9-copie-pret.test.ts, tests/integration/t9-export-api.test.ts, tests/integration/t11-ouverture.test.ts, tests/integration/f1b-cle.test.ts, tests/unit-web/f3-ecrans.test.ts, tests/unit-web/f3b-ecrans.test.ts, tests/unit-web/f3b-textes.test.ts, tests/unit-web/f3d-ecrans.test.ts, tests/unit-web/cal-pret-ecrans.test.ts, tests/unit-web/cal-pret-chargeurs.test.ts, tests/unit-web/corr-t12-reprise.test.ts, tests/e2e/cal-pret-jours.spec.ts, tests/e2e/f3b-fin-de-pret.spec.ts, tests/e2e/f3b-pret-confirmation.spec.ts, tests/e2e/f3d-retour-lecture-seule.spec.ts, tests/e2e/f1b-signature-fichier.spec.ts, tests/e2e/partage-projet.spec.ts, tests/e2e/m1-mots-refus.spec.ts ;
    - documents d'ORCH : docs/STATUS.md, docs/DECISIONS.md, docs/USE_CASES.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md, docs/coordination/LIVRAISONS.md.
- **CAL-i** (lancé le 2026-11-08, D-177 ; condition I1 remplie par le passage nominatif d'ORCH, D-177, en autonomie D-147 ; passages accordés par ORCH, annonces P-6 écrites dans le commit de lancement D-177) :
  - **Fonction au registre.** `CAL.pret-jours` (UC-42, UC-15, UC-16, UC-18, UC-36, UC-03), inscrite par ORCH avant le lancement.
  - **Annonces P-6.**
    - COORD : F1A, F2, F3, F3B et F3D clos ; T12 clos ; A4 et TL1B clos ; `check-boundaries.mjs` ; contrat `projectfile` ; `POSPROJET.md`.
    - R : CH-40.
    - SAV.
    - S.
    - SM-11 (relance 1) : `migrations-frozen` en simultané, entrée `workcal.0004` écrite dès I1-2 ; ordre de passage pour `anonymize.ts`.
    - CAL-h : aucun fichier commun ; reprise H1 par ORCH.
    - SD et K (écrites par ORCH ; sessions sans activité, D-147) : la réponse d'ORCH sur `projectfile.give` ; le passage I1 (`station.ts`, `realign.ts`, uniquement), son ordre et ses essais.
    - COORD (`types.ts`) : le passage I1, commit de contrat seul en I1-1.
  - **Étape 1a, Demande 6** (F1A clos, passage COORD) :
    - `src/backend/modules/projectfile/select.ts` (uniquement `classifyTables`) ;
    - `tests/unit/f1a-classement-tables.test.ts` (uniquement deux essais neufs, et l'ajout de `workcal_project_copies` à la liste des tables reprises de `:32`, fait en I1-2).
  - **Condition I1** (étape I1 ; passage nominatif d'ORCH, D-177, en autonomie D-147 ; annonces P-6 à SD, K et COORD écrites par ORCH ; la fonction reste à K, `UC42.replication-partielle`, `REGISTRE_RESPONSABILITES.md:532`) :
    - `src/backend/modules/types.ts` (**uniquement** le champ facultatif `unservedTables` de `ReplicationDeclaration` (`:288`) et son commentaire, et la phrase de `TableScope` (`:405`) ; COORD) ;
    - `src/backend/modules/sync/station.ts` (**uniquement** : `stationDataOf` (`:27-40`), qui rend aussi `unservedTables` sans rien changer à `tables` ; dans `removeStationData` (`:123-198`), le contrôle du nom de ces tables et leur vidage dans la même transaction, après les tables propres au poste ; le commentaire d'en-tête `:1-7` ; SD et K) ;
    - `src/backend/modules/sync/realign.ts` (**uniquement** la boucle de l'étape 6 (`:1085-1111`), qui parcourt aussi `unservedTables`, et son commentaire ; jamais le filtre `project_id` (`:1094-1099`), le contrôle des clés étrangères (`:1127-1153`) ni l'audit de portée (`:1241-1272`) ; SD et K) ;
    - `tests/unit/cal-pret-non-servie.test.ts` (neuf).
  - **Jours de travail** (ce chantier ; titulaire unique pendant le lot) :
    - `src/core/contracts/api/workcal.ts` (uniquement : `WorkcalState.carried` facultatif et son type, le commentaire de `project`, le schéma strict exporté de la copie ; `workcal.get` garde `noParams`) ;
    - `src/core/domain/workcal-lent.ts` (neuf) ;
    - `src/backend/modules/workcal/migrations.ts` (uniquement `workcal.0004_project_copies`) ;
    - `src/backend/modules/workcal/index.ts` (uniquement la déclaration de `workcal_project_copies` : portée projet directe en I1-2, `unservedTables` en I1-4a, **jamais** dans `replicatedTables` ; et son commentaire) ;
    - `src/backend/modules/workcal/read.ts` ;
    - `src/backend/modules/workcal/service.ts` (uniquement `get`, et seulement si `readWorkcal` ne suffit pas) ;
    - `src/backend/modules/workcal/lent.ts` (neuf ; seul écrivain propre de la table) ;
    - `src/renderer/api/workcal.ts` (uniquement `loadCalendarsFor`, avec le paramètre facultatif `projectId`, et la fonction neuve `loadCalendarsByProject`).
  - **Consommateurs** :
    - `src/backend/modules/rules/service.ts` (uniquement l'appel de `readCalendarOf` dans `claimFired`, `:389` ; T12 clos, COORD) ;
    - `src/backend/modules/finance/service.ts` (uniquement `workDays()`, avec le projet, et son appel dans `workload()` ; R, CH-40) ;
    - `src/renderer/features/projects/views/use-due-rules.ts` (uniquement `readCalendars`, `:59`) ;
    - `src/renderer/features/projects/views/rules-due.ts` (uniquement l'appel de repli, `:320`) ;
    - `src/core/reminders/compute.ts` (uniquement `ReminderProject.calendarOf` et son usage dans `computeReminders` ; A4 clos, COORD) ;
    - `src/renderer/features/reminders/data.ts` (uniquement la lecture par `loadCalendarsByProject`, le calendrier par projet tenu par un prêt et les champs facultatifs de `Skipped` ; COORD) ;
    - `src/renderer/features/reminders/reminders-model.ts` (uniquement les champs facultatifs `carried` et `carriedUnread` de `Skipped` et leurs lignes dans `skippedMessages` ; jamais `WORKDAYS_NOTE`, `SETTINGS_NOTE` ni `lineDueLabel` ; COORD) ;
    - `src/renderer/features/communications/data.ts` (uniquement `:54-55` et la dépendance de la requête ; COORD) ;
    - `src/renderer/features/projects/views/use-automations.ts` (uniquement `loadDueDays`, avec le paramètre `projectId`, et son appel dans `boardWithDays`, `:170-176`) ;
    - `src/renderer/features/projects/views/use-open-repeats.ts` (uniquement les deux appels de `loadDueDays`, `:131` et `:202`).
  - **Partage** (F1A, F2, F3, F3B et F3D clos ; passage COORD) :
    - `src/backend/modules/projectfile/select.ts` (en plus de l'étape 1a, uniquement la carte nommée `LENT_COPY_TABLES` et ses deux fonctions pures `commonStateTables` et `fileTables` ; jamais `collectProject`) ;
    - `src/backend/modules/projectfile/service.ts` (uniquement : l'appel de `fileTables` juste après `collectProject`, `:257` ; `commonStateTables` dans le calcul de `common`, `:308` ; le commentaire de `FabricateInput.relay`, `:231`) ;
    - `src/backend/modules/projectfile/update.ts` (uniquement `commonStateTables` dans le calcul de `here.rows`, `:120`) ;
    - `src/backend/modules/projectfile/relay.ts` (uniquement : `giveProject`, pour le crochet `prepare` ; `givePreview`, pour le champ `workdays` ; `listRelays`, pour le champ `workdays` d'une ligne tenue par un prêt ; jamais `todayOf`, `judgeUntil` ni le calcul de l'échéance) ;
    - `src/backend/modules/projectfile/shared.ts` (uniquement le crochet facultatif `prepare` de `DepositRelay`, son appel à la fin des contrôles passés à `fabricateProjectFile`, et l'appel du retour arrière sur tout échec qui suit) ;
    - `src/core/contracts/api/projectfile.ts` (uniquement `ProjectFileGivePreview.workdays` et `ProjectRelayView.workdays`, facultatifs) ;
    - `src/renderer/features/sharing/relay-messages.ts` (uniquement le second argument de `givePreviewView`, avec la ligne et la liste des dates, la fonction neuve `relayWorkdaysLine` et les phrases de la liste des dates portées ; jamais `relayBannerText`) ;
    - `src/renderer/features/sharing/GivePanel.tsx` (uniquement l'argument prêt ou don passé à `givePreviewView` et le rendu de la liste repliable des dates) ;
    - `src/renderer/features/sharing/RelayBanner.tsx` (uniquement un élément qui affiche `relayWorkdaysLine`, la liste repliable en lecture seule des dates portées et sa lecture par `loadCalendarsByProject`) ;
    - `scripts/check-boundaries.mjs` (uniquement deux exceptions nominatives : `backend/modules/projectfile/relay.ts → backend/modules/workcal/lent.ts` pour `prepareLentCopy` et `previewLentCopy`, et `backend/modules/projectfile/relay.ts → backend/modules/workcal/read.ts` pour `carriedStateOf` ; COORD) ;
    - `docs/formats/POSPROJET.md` (uniquement une phrase à `:39` et une à `:99` ; COORD).
  - **Sauvegarde** (SAV ; seulement après l'intégration de SM-11, ordre de passage écrit ; sinon Demande I3) :
    - `src/backend/modules/backup/anonymize.ts` (uniquement l'entrée `workcal_project_copies` de `PERSON_NAME_TABLE_COLUMNS` et un bloc par forme exacte sur le modèle de `:233-238`).
  - **Guide** (S) :
    - `docs/guide/16-partage-de-projet.md` (uniquement « Donner un projet », « Reprendre », « Rendre le projet » et « Pendant votre absence », `:99-145` ; « Limites connues », `:280-330`).
  - **Essais neufs** :
    - `tests/unit/cal-pret-copie.test.ts` ;
    - `tests/integration/cal-pret-jours.test.ts` ;
    - `tests/integration/cal-pret-fichier.test.ts` ;
    - `tests/integration/cal-pret-fuites.test.ts` (essais 1 à 5, 6a, 6b et 7) ;
    - `tests/unit-web/cal-pret-ecrans.test.ts` ;
    - `tests/e2e/cal-pret-jours.spec.ts`.
  - **Essais existants** (uniquement les assertions rendues fausses, relevées au journal avant modification) :
    - `tests/integration/f3-donner.test.ts` (`:52-53`, `:81-82`) ;
    - `tests/integration/cal-workcal-portees.test.ts` (**uniquement** l'attendu de `tableScopes` de `:46` et un essai neuf pour la table de copie ; `:22`, `:45` et `:47-55` inchangés) ;
    - `tests/integration/cal-workcal-api.test.ts` (uniquement la liste `naming` de `:145` et l'expression régulière de `:146`) ;
    - `tests/integration/cal-rythme-equipe-api.test.ts` (uniquement l'entrée `workcal.0004_project_copies` dans la liste de `:192`) ;
    - `tests/unit/migrations-frozen.test.ts` (uniquement l'entrée `workcal.0004_project_copies` après `:308` ; passage simultané avec SM-11, entrées disjointes).
  - **Fiche** :
    - `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement « Journal du lot CAL-i », « Demandes du lot CAL-i » et « Limites du lot CAL-i »).
  - **Demandes prévues, à inscrire dans « Demandes du lot CAL-i »** :
    - I1 (faite par CAL-i sous passage nominatif d'ORCH, D-177 ; titulaire de la fonction : K) : `workcal_project_copies` déclarée `unservedTables`, jamais servie par le point, reportée au réalignement ; inscrite au journal comme faite, avec les rouges et les verts constatés ;
    - I2 : retirée (la reprise des lecteurs de CAL-h est la Demande H1, titulaire ORCH) ;
    - I3 (ORCH, à l'intégration) : `anonymize.ts`, si SM-11 n'est pas intégré à temps ;
    - I4 (ORCH, après SM-11 ; réponse écrite par ORCH dans l'annonce P-6, SD et K sans session, D-147) : raison de `projectfile.give` dans `recovery-fields.ts` ;
    - I5 (question au propriétaire) : charge partagée d'un projet emprunté ;
    - I6 (ORCH, à l'intégration) : `docs/exploitation/POINT_SYNCHRONISATION.md:159-160`, les dates portées par un prêt dans la liste de ce que contient l'archive déposée.
  - **Non attribués** (tout besoin d'y toucher passe par une Demande) :
    - fichier du projet : src/backend/modules/projectfile/verify.ts, src/backend/modules/projectfile/apply.ts, src/backend/modules/projectfile/take.ts, src/backend/modules/projectfile/lent-guard.ts, src/backend/modules/projectfile/end-notices.ts, src/core/contracts/project-file.ts ;
    - domaine des jours : src/core/domain/workcal-resolve.ts, src/core/domain/workdays.ts, src/core/domain/public-holidays.ts ;
    - prêt et CAL-j : src/core/domain/project-relay.ts, src/core/domain/relay-text.ts, src/core/domain/relay-guard.ts ;
    - synchronisation et droits : src/backend/modules/sync (tout le dossier, dont recovery-fields.ts, concordance.ts, scopes.ts, reduced.ts, recovery.ts, index.ts, service.ts ; **sauf** station.ts et realign.ts, sous-bloc « Condition I1 », uniquement ce qui y est écrit), src/backend/sync-server (tout le dossier), src/backend/modules/access (tout le dossier), src/core/access/catalog.ts ;
    - listes et essais gardés, restés vrais : tests/unit/access.test.ts, tests/integration/f3b-garde-inventaire.test.ts, tests/integration/f3b-sans-effet.test.ts, tests/integration/f3-mise-a-jour.test.ts, tests/integration/f3-gardes-usage.test.ts, tests/integration/f3-retour-montage.ts, tests/integration/f1a-sans-migration.test.ts, tests/integration/f2-sans-migration.test.ts, tests/integration/sync-portees-coordination.test.ts, tests/unit/capture-declarations.test.ts, tests/unit/cal-resolution.test.ts, tests/unit-web/f3-ecrans.test.ts, tests/unit-web/f3d-ecrans.test.ts, tests/unit-web/cal-rappels-ecrans.test.ts, tests/unit-web/a4-rappels-centre.test.ts, tests/e2e/m1-mots-refus.spec.ts, tests/e2e/cal-rappels-jours.spec.ts, tests/e2e/f3-relais-projet.spec.ts, tests/e2e/f3d-retour-lecture-seule.spec.ts, tests/e2e/f3b-pret-confirmation.spec.ts, tests/unit/sync-portees.test.ts, tests/integration/sync-portees-declarees.test.ts, tests/integration/documents-portees.test.ts, tests/integration/extensions-station.test.ts, tests/integration/sync-retrait-declencheurs.test.ts, tests/unit/realign-report.test.ts, tests/integration/sync-realign.test.ts, tests/integration/ui-preferences.test.ts ;
    - écrans voisins : src/renderer/features/workdays (tout le dossier), src/renderer/features/sharing/OpenProjectPanel.tsx, src/renderer/features/sharing/sharing-messages.ts, src/renderer/components/ExportProjectPanel.tsx, src/renderer/features/reminders/ReminderCenter.tsx, src/renderer/shell/board-reminder.ts, src/core/reminders/board-cards.ts, src/renderer/features/reminders/board-cards-model.ts, src/renderer/features/projects/views/automation-run.ts, src/renderer/features/projects/views/automation-open.ts ;
    - CAL-g, intégré : src/backend/modules/portfolio/service.ts, src/core/portfolio/workload.ts, src/core/finance/workload.ts, src/core/finance/config.ts, src/renderer/features/finance/WorkloadTab.tsx, src/renderer/features/portfolio/WorkloadPanel.tsx ;
    - CAL-h, actif (repris seulement par H1, ORCH) : src/core/domain/workday-spans.ts, src/core/domain/timeline-scale.ts, src/core/contracts/api/planning.ts, src/backend/modules/planning/index.ts, src/backend/modules/planning/service.ts, src/core/contracts/api/index.ts, src/backend/modules/registry.ts, src/core/access/catalog.ts (entrée planning.workdays), src/backend/modules/access/service.ts, src/renderer/features/projects/views/use-plan-days.ts, src/renderer/features/projects/views/timeline-days.css, src/renderer/features/projects/views/TimelineView.tsx, src/renderer/features/projects/views/timeline-messages.ts, src/renderer/features/projects/BaselinesTab.tsx, src/renderer/features/projects/views/use-due-repeat.ts, src/renderer/features/projects/views/automation-due-messages.ts, src/renderer/features/workdays/people-workdays-messages.ts (COPY_NOTE), docs/guide/04-projets-vues.md, docs/guide/05-phases-jalons.md, docs/guide/13-comptes-equipe.md, tests/unit/t8-planning-domaine.test.ts, tests/e2e/baselines.spec.ts, tests/unit-web/pil-boutons-droits.test.ts, et ses essais neufs cal-planning-*, cal-references-jours, cal-echeance-repetee-jours ;
    - SM-11, en relance 1 (D-176) : src/core/contracts/api/core.ts, src/core/contracts/entities.ts, src/backend/api/dispatcher.ts, src/core/journal/action-labels.ts, src/backend/modules/projectfile/verify.ts (`:316`) ; SM-11 écrit aussi tests/unit/migrations-frozen.test.ts (entrée `core.0014`, passage simultané), src/backend/modules/backup/anonymize.ts (ordre de passage) et src/backend/modules/sync/recovery-fields.ts (Demande I4) ;
    - documents d'ORCH et guides voisins : docs/CONTRACTS.md (ORCH à l'intégration, avec la dérogation à la règle 2 et la règle `unservedTables` du §9.1), docs/exploitation/POINT_SYNCHRONISATION.md (Demande I6), docs/USE_CASES.md, docs/STATUS.md, docs/DECISIONS.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md.
- **CAL-h** (lancé le 2026-11-08, D-175 ; passages accordés par ORCH, annonces P-6 écrites à COORD, U, R, PIL, K, IDENTITE, UC08, S et SM-11 ; l'exception de `scripts/check-boundaries.mjs` est écrite par ORCH dans le commit de lancement) :
  - **noyau (ce chantier)**, nouveau : `src/core/domain/workday-spans.ts` (`planningSpan`, `nonWorkingSpans`, `planningDays`, la réduction aux éléments lus, `workdayGap` ; aucun nom de T8) ;
  - **noyau du Planning** : `src/core/domain/timeline-scale.ts` (uniquement : `Graduation.weekend` remplacé par `off`, le paramètre facultatif de calendrier de `graduations`, le placement des plages en pixels ; n'importe que `./dates`, `./workdays` et `./workday-spans` ; T8 clos, COORD) ;
  - **serveur** :
    - nouveaux : `src/core/contracts/api/planning.ts`, `src/backend/modules/planning/index.ts`, `src/backend/modules/planning/service.ts` (lecture des calendriers par `readCalendars(db)`, sans projet : l'argument du projet est la reprise H1 d'ORCH) ;
    - `src/core/contracts/api/index.ts` (uniquement l'entrée `planning` ; COORD) ;
    - `src/backend/modules/registry.ts` (uniquement l'entrée du module `planning` ; COORD) ;
    - `src/core/access/catalog.ts` (uniquement l'entrée `planning.workdays` ; K ; entrées disjointes de SM-11, dérogation au point 10, D-175) ;
    - `src/backend/modules/access/service.ts` (uniquement l'entrée `planning.workdays` de `MODULE_VIEWS`, son cas dans `filterModuleView` et ses imports ; IDENTITE, K, COORD ; passage de PIL ; rang pris dans la file du registre, UC08 en pause) ;
  - **écran du Planning** :
    - nouveaux : `src/renderer/features/projects/views/use-plan-days.ts` (jamais l'argument du projet de `loadCalendarsFor` : H1, ORCH), `src/renderer/features/projects/views/timeline-days.css` ;
    - `src/renderer/features/projects/views/TimelineView.tsx` (uniquement : la période des lignes par `planningSpan`, avec le même résultat ; la lecture par `use-plan-days.ts` ; l'en-tête grisé ; la couche des jours de l'équipe ; les hachures des barres ; l'origine dans le titre et l'étiquette accessible des barres ; la phrase ; l'import de `timeline-days.css` ; T8 clos, COORD ; U, CH-48) ;
    - `src/renderer/features/projects/views/timeline-messages.ts` (uniquement les phrases neuves des jours non travaillés, des droits et de l'échec, et l'origine des jours d'une barre ; T8 clos, COORD) ;
  - **références** : `src/renderer/features/projects/BaselinesTab.tsx` (uniquement : `gap()` et ses deux appels, `:149` et `:177`, avec leur condition `text-warning` calculée sur l'écart en jours de travail ; la lecture des jours de l'équipe, droit lu puis `loadCalendarsFor` sans projet ; le paramètre de calendrier de `Comparison`, `:99` ; l'en-tête « Écart » et la phrase des écarts ; R, CH-40 ; passage de PIL) ;
  - **F3 de CAL-f** :
    - `src/renderer/features/projects/views/use-due-repeat.ts` (uniquement : la lecture des jours par `loadDueDays` avant l'avance, sans projet, passée à `readButtonContext`, et la phrase ajoutée aux messages de `dueAdvanced` et de `duePartial` ; T11 clos, COORD) ;
    - `src/renderer/features/projects/views/automation-due-messages.ts` (uniquement une phrase neuve, ou un paramètre facultatif de `dueAdvanced` et de `duePartial` ; T11 clos, COORD) ;
  - **phrase rendue fausse par ce lot** : `src/renderer/features/workdays/people-workdays-messages.ts` (uniquement `COPY_NOTE` ; ce chantier ; jamais `ONLY_RECORDED_NOTE`) ;
  - **nouveaux essais** : `tests/unit/cal-planning-jours.test.ts`, `tests/unit/cal-references-jours.test.ts`, `tests/integration/cal-planning-serveur.test.ts`, `tests/integration/cal-planning-fuites.test.ts`, `tests/integration/cal-echeance-repetee-jours.test.ts`, `tests/unit-web/cal-planning-ecrans.test.ts`, `tests/unit-web/cal-echeance-repetee-jours.test.ts`, `tests/e2e/cal-planning-references.spec.ts`, `tests/e2e/cal-planning-comptes.spec.ts`, `tests/e2e/cal-echeance-repetee-jours.spec.ts` ;
  - **essais existants** (uniquement les assertions rendues fausses, relevées au journal avant modification) :
    - `tests/unit/t8-planning-domaine.test.ts` (uniquement `:49` et l'appel de `graduations` de ce cas ; T8 clos, COORD) ;
    - `tests/e2e/baselines.spec.ts` (uniquement `:89`, `:93`, `:105`, `:121` et `:122` ; UC-19, COORD) ;
    - `tests/unit-web/pil-boutons-droits.test.ts` (seulement s'il rougit, et seulement le simulacre de `useQuery` ; PIL) ;
    - `tests/unit/access.test.ts` (seulement s'il rougit, et seulement pour l'entrée `planning.workdays` ; K ; **partagé avec SM-11**, même condition, dérogation au point 10 ; le lot intégré en second se recale) ;
  - **guide** (S) :
    - `docs/guide/04-projets-vues.md` (uniquement la puce « Planning » de `:70`, le paragraphe « Planning : échelle du temps et regroupement » de `:948`, et une phrase de la section « Échéance qui se répète » (`:795` et suivantes) ; jamais la limite de `:844`, ni les phrases de CAL-f) ;
    - `docs/guide/05-phases-jalons.md` (uniquement `:89-90`) ;
    - `docs/guide/13-comptes-equipe.md` (uniquement les puces « Qui lit » de `:247-248` et « Exception accordée par le propriétaire » de `:253-255` ; jamais « Limite actuelle » `:257-265`, ni la phrase de l'équipe de `:288`) ;
  - **fiche** : `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (uniquement « Journal du lot CAL-h », « Demandes du lot CAL-h » (H1, H2…) et « Limites du lot CAL-h »).
  - **Non attribués** (un besoin d'y toucher est une Demande H…) :
    - domaine des jours de travail : src/core/domain/workdays.ts, src/core/domain/workcal-resolve.ts, src/core/domain/public-holidays.ts ;
    - module et contrat des jours de travail, tenus par CAL-i pendant son lot : src/core/contracts/api/workcal.ts, src/backend/modules/workcal/index.ts, src/backend/modules/workcal/migrations.ts, src/backend/modules/workcal/service.ts, src/backend/modules/workcal/read.ts, src/renderer/api/workcal.ts ;
    - droits (K) : src/core/access/decision.ts, src/core/access/targets.ts, src/core/contracts/api/access.ts, src/renderer/components/permissions.ts ;
    - références côté serveur, noyau de R et file core de SM-11 : src/core/domain/baselines.ts, src/backend/modules/core/baselines.ts, src/backend/modules/core/handlers.ts, src/core/contracts/entities.ts, src/core/contracts/api/core.ts, src/backend/api/dispatcher.ts ;
    - frontières et contrats, écrits par ORCH : scripts/check-boundaries.mjs, docs/CONTRACTS.md ;
    - styles communs (U) : src/renderer/styles.css, src/renderer/features/projects/views/timeline-scale.css, src/renderer/features/projects/views/TimelineControls.tsx ;
    - écran du projet : src/renderer/features/projects/ProjectPage.tsx ;
    - jalons et formules : src/core/domain/phases.ts, src/core/contracts/method.ts, src/core/domain/expressions.ts ;
    - importés seulement : src/core/reminders/compute.ts, src/core/domain/automation-steps.ts, src/renderer/features/projects/views/automation-run.ts, src/renderer/features/projects/views/use-automations.ts ;
    - échéance qui se répète : src/core/domain/automation-dates.ts, src/renderer/features/projects/views/automation-due.ts, src/renderer/features/projects/views/DueRepeatLayer.tsx, src/renderer/features/projects/views/DueOccurrencesDialog.tsx, src/renderer/features/projects/DueRepeatSection.tsx ;
    - vues et export : src/renderer/features/projects/views/CalendarView.tsx, src/core/domain/view-table.ts ;
    - phrase de transition, écrite par ORCH : src/renderer/features/workdays/workdays-messages.ts, src/renderer/features/workdays/WorkDaysPage.tsx, src/renderer/features/workdays/MyWorkDaysPage.tsx, ONLY_RECORDED_NOTE de src/renderer/features/workdays/people-workdays-messages.ts, docs/guide/13-comptes-equipe.md lignes 257 à 265 et 288, docs/guide/04-projets-vues.md ligne 844 ;
    - reprise H1 (ORCH) et ses essais : tests/integration/cal-planning-pret.test.ts, tests/unit-web/cal-planning-pret-ecrans.test.ts ;
    - fichiers de CAL-i : src/core/domain/workcal-lent.ts, src/backend/modules/projectfile/select.ts, src/backend/modules/projectfile/relay.ts, src/backend/modules/projectfile/shared.ts, src/backend/modules/rules/service.ts, src/renderer/features/projects/views/rules-due.ts, src/renderer/features/projects/views/use-due-rules.ts, src/renderer/features/projects/views/use-open-repeats.ts, src/renderer/features/reminders/data.ts, src/renderer/features/communications/data.ts, src/backend/modules/sync/recovery-fields.ts, src/backend/modules/backup/anonymize.ts, docs/guide/16-partage-de-projet.md ;
    - fichiers de CAL-g et de CAL-j : src/core/finance/workload.ts, src/core/portfolio/workload.ts, src/backend/modules/finance/service.ts, src/backend/modules/portfolio/service.ts, src/core/domain/project-relay.ts, src/core/domain/relay-text.ts, src/core/domain/relay-guard.ts ;
    - listes énumérées : tests/unit/migrations-frozen.test.ts, tests/integration/f3b-garde-inventaire.test.ts, tests/integration/f1a-sans-migration.test.ts, tests/integration/recovery-fields-inventory.test.ts ;
    - essais de garde, rejoués et non modifiés : tests/integration/baselines.test.ts, tests/integration/t8-sans-effet.test.ts, tests/unit/t8-sans-methode.test.ts, tests/unit-web/t8-planning-ecrans.test.ts, tests/unit-web/t8-planning-textes.test.ts, tests/integration/tl3-sans-effet.test.ts, tests/unit/t11-balayage.test.ts, tests/unit-web/t11-echeance-ecrans.test.ts, tests/integration/t12-chemins-evenements.test.ts, tests/integration/d3-terminee-sans-effet.test.ts, tests/integration/t4-sans-effet.test.ts, tests/integration/acces-fuites-balayage-complet.test.ts, tests/integration/pil-cible-projet.test.ts, tests/unit/collab-doc-contrats.test.ts, tests/unit-web/cal-personnes-ecrans.test.ts, tests/e2e/t11-echeance.spec.ts, tests/e2e/t8-planning-echelle-couloirs.spec.ts, tests/e2e/t8-comptes-limites.spec.ts, tests/e2e/sec2c-journal.spec.ts, tests/e2e/cal-jours-comptes.spec.ts, tests/e2e/m1-mots-refus.spec.ts ;
    - documents d'ORCH : docs/STATUS.md, docs/DECISIONS.md, docs/USE_CASES.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md.
- **CAL-k** (lancé le 2026-11-08, D-172, après l'intégration de CAL-f ; ce chantier ; passages accordés par ORCH, annonces P-6 écrites) :
  - `src/core/contracts/api/workcal.ts` (ajouts seulement), `src/core/domain/workcal-resolve.ts`, `src/core/domain/workdays.ts` (seulement si un ajout est nécessaire, signatures inchangées) ;
  - `src/backend/modules/workcal/index.ts`, `src/backend/modules/workcal/migrations.ts`, `src/backend/modules/workcal/read.ts`, `src/backend/modules/workcal/service.ts` ; `src/renderer/api/workcal.ts` ;
  - écran : `src/renderer/features/workdays/WorkDaysPage.tsx` (uniquement le rythme daté) ; `src/renderer/features/workdays/workdays-messages.ts` (uniquement `draftOfTeam`, `paramsOfTeamDraft`, `teamDirty` et le type du brouillon ; jamais `TEAM_PHRASE`) ; nouveau : `src/renderer/features/workdays/team-rhythm-messages.ts` ;
  - listes communes (uniquement les entrées `workcal`) : `src/backend/modules/sync/recovery-fields.ts`, `src/core/journal/action-labels.ts`, `tests/unit/migrations-frozen.test.ts` (uniquement `workcal.0003_*`), `src/core/access/catalog.ts` et `tests/unit/access.test.ts` (seulement si une méthode neuve est indispensable), `tests/integration/f3b-garde-inventaire.test.ts` (uniquement `EXCEPTIONS`, si nécessaire) ;
  - nouveaux essais : `tests/unit/cal-rythme-equipe.test.ts`, `tests/integration/cal-rythme-equipe-api.test.ts`, `tests/unit-web/cal-rythme-equipe-ecran.test.ts`, `tests/e2e/cal-rythme-equipe.spec.ts` ;
  - essais existants (assertions rendues fausses, relevées avant modification ; avec `rhythms` absent, `workcal.setTeam` garde son sens et aucun essai qui pose des jours d'équipe ne doit changer) : `tests/unit/cal-resolution.test.ts`, `tests/unit/cal-rythme-periodes.test.ts`, `tests/integration/cal-workcal-api.test.ts`, `tests/integration/cal-workcal-portees.test.ts`, `tests/integration/cal-personnes-api.test.ts`, `tests/unit-web/cal-jours-equipe-ecran.test.ts`, `tests/e2e/cal-jours-equipe.spec.ts` ;
  - guide (S) : `docs/guide/13-comptes-equipe.md` (uniquement le paragraphe du rythme de l'équipe, jamais `:257` ni `:277`).
  - **Non attribués** : `TEAM_PHRASE`, `src/renderer/features/workdays/people-workdays-messages.ts`, `src/renderer/features/workdays/MyWorkDaysPage.tsx`, `docs/guide/04-projets-vues.md`, `docs/CONTRACTS.md`, tout calcul de charge, de planning, de rappel ou d'automatisation.
- **CAL-g** (lancé le 2026-11-08, D-170 ; passages accordés le 2026-11-08 par ORCH, annonces P-6 écrites à R, SEC, IDENTITE, PIL, K, U, UC08 et S ; COORD pour les fichiers sans titulaire actif) :
  - **noyau** :
    - `src/core/finance/workload.ts` : uniquement l'en-tête, `distributeLoad`, `computeWorkload`, la capacité de la période et les phrases d'explication et d'alerte ; COORD (E clos, CH-08) ;
    - `src/core/portfolio/workload.ts` : uniquement `computeSharedWorkload` (calendrier transmis, capacité partagée de la période) et la phrase `:177` ; R, CH-40 ;
  - **contrats**, champs facultatifs seulement :
    - `src/core/contracts/api/finance.ts` : uniquement `WorkloadCell.capacity`, `WorkloadResource.days` ; COORD ;
    - `src/core/contracts/api/portfolio.ts` : uniquement `SharedCell.capacity`, `SharedResource.days` ; R ;
  - **serveur** :
    - `src/backend/modules/finance/service.ts` : uniquement `workload()` et ses imports ; R ;
    - `src/backend/modules/portfolio/service.ts` : uniquement `workload()` et ses imports ; R, SEC ;
    - `src/backend/modules/access/service.ts` : uniquement `workloadOfReadItems`, `sharedWorkloadOfReadItems`, leurs imports et le commentaire `:1389-1391` ; IDENTITE, K, COORD ; passage de PIL ; rang pris dans la file du registre (UC08 en pause) ;
    - `scripts/check-boundaries.mjs` : uniquement trois exceptions nominatives vers `src/backend/modules/workcal/read.ts` (`readCalendars` pour les services finance, portfolio et d'accès) ; COORD ;
  - **écrans**, uniquement l'origine des jours par ressource, la capacité de la période et le rafraîchissement quand les jours de travail changent ; U, CH-48 ; passages de PIL :
    - `src/renderer/features/finance/WorkloadTab.tsx` ;
    - `src/renderer/features/portfolio/WorkloadPanel.tsx` ;
  - **nouveaux essais** :
    - `tests/unit/cal-charge-jours.test.ts` ;
    - `tests/integration/cal-charge-serveur.test.ts` ;
    - `tests/integration/cal-charge-fuites.test.ts` ;
    - `tests/unit-web/cal-charge-ecrans.test.ts` ;
    - `tests/e2e/cal-charge-jours.spec.ts` ;
  - **essais existants**, uniquement les assertions rendues fausses, relevées au journal avant modification :
    - `tests/unit/finance.test.ts:186-191` et `:206-228` ; COORD ;
    - `tests/integration/portfolio-capacity.test.ts:38-45` et `:71` ; COORD ;
    - `tests/e2e/finance.spec.ts:120` et `:129` ; U ;
    - `tests/unit-web/pil-boutons-droits.test.ts` : seulement si l'essai complet le montre rouge, et seulement la simulation de la lecture du droit ; PIL ;
  - **guide** (S) :
    - `docs/guide/06-risques-budget.md` : uniquement la section « Charge et capacité » ;
    - `docs/guide/07-portefeuille.md` : uniquement la section « Charge partagée » ;
  - **autres** :
    - `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` : sections du lot seulement.
  - **Non attribués** (un besoin d'y toucher est une Demande G…) :
    - domaine et jours de travail : src/core/domain/workdays.ts, src/core/domain/workcal-resolve.ts, src/backend/modules/workcal/index.ts, src/backend/modules/workcal/service.ts, src/backend/modules/workcal/read.ts, src/backend/modules/workcal/migrations.ts, src/core/contracts/api/workcal.ts, src/renderer/api/workcal.ts ;
    - écrans des jours de travail et phrase de transition (ORCH) : src/renderer/features/workdays/workdays-messages.ts, src/renderer/features/workdays/people-workdays-messages.ts, src/renderer/features/workdays/WorkDaysPage.tsx, docs/guide/13-comptes-equipe.md ;
    - droits et listes énumérées : src/core/access/catalog.ts, tests/unit/access.test.ts, src/backend/modules/sync/recovery-fields.ts, tests/integration/recovery-fields-inventory.test.ts, tests/integration/f3b-garde-inventaire.test.ts, tests/unit/migrations-frozen.test.ts, tests/integration/f1a-sans-migration.test.ts ;
    - noyau voisin : src/core/finance/index.ts, src/core/portfolio/index.ts, src/core/domain/cockpit.ts, src/core/portfolio/indicators.ts, src/core/finance/budget.ts, src/renderer/styles.css, src/core/methods/builtin/simple-1.6.0.ts ;
    - essais relevés, restés vrais : tests/e2e/portfolio.spec.ts (jour réel : le total de 7 j et « Surcharge : Claire » ne dépendent pas du jour), tests/unit/portfolio.test.ts, tests/integration/portfolio.test.ts, tests/integration/finance.test.ts, tests/integration/acces-fuites-charge-colonnes.test.ts, tests/integration/acces-fuites-listes.test.ts, tests/integration/acces-fuites-balayage-complet.test.ts, tests/integration/sec2a-portefeuille-totaux.test.ts, tests/integration/sync-capacites-equipe.test.ts, tests/integration/cal-personnes-fuites.test.ts, tests/integration/cal-workcal-api.test.ts, tests/unit-web/m1-mots-ecrans.test.ts, tests/integration/d3-terminee-sans-effet.test.ts, tests/integration/t4-sans-effet.test.ts, tests/integration/t8-sans-effet.test.ts ;
    - documents d'ORCH : docs/STATUS.md, docs/USE_CASES.md, docs/DECISIONS.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md.
- **CAL-f** (lancé le 2026-11-05, D-164 ; passages accordés le 2026-11-05 par ORCH, annonces P-6 écrites ; T11 clos, COORD) :
  - noyau : `src/core/domain/automation-steps.ts` (uniquement `dueFromToday`, `stepOnCard`, `planButtonRun`, le paramètre facultatif de calendrier et les phrases du nombre de jours) ; `src/core/domain/automation-repeat.ts` (uniquement `dueOfOccurrence`, le paramètre facultatif de calendrier et `REPEAT_OFFSET_MESSAGE`) ;
  - écran : `src/renderer/features/projects/views/automation-run.ts`, `src/renderer/features/projects/views/automation-open.ts`, `src/renderer/features/projects/views/use-automations.ts`, `src/renderer/features/projects/views/use-open-repeats.ts` (calendrier lu et passé, lignes du bandeau `linesOf`), `src/renderer/features/projects/views/automation-messages.ts`, `src/renderer/features/projects/views/automation-repeat-messages.ts` ; `src/renderer/features/projects/views/ButtonEditorDialog.tsx`, `src/renderer/features/projects/views/AutomationRepeatsPanel.tsx`, `src/renderer/features/projects/views/AutomationsDialog.tsx` (`PreviewDialog` seulement), `src/renderer/features/projects/views/AutomationOpenBanner.tsx` et `src/renderer/features/projects/CardAutomations.tsx` (uniquement un libellé, une note ou la phrase d'un résultat) ;
  - phrase de transition (ce chantier, CAL-d et CAL-c ; uniquement la phrase) : `src/renderer/features/workdays/workdays-messages.ts` (`TEAM_PHRASE`), `src/renderer/features/workdays/people-workdays-messages.ts` (`ONLY_RECORDED_NOTE`), `src/renderer/features/workdays/WorkDaysPage.tsx` (commentaire de tête) ;
  - nouveaux : `tests/unit/cal-gestes-jours.test.ts`, `tests/integration/cal-gestes-repetitions.test.ts` (aucune carte créée deux fois ni manquée quand le calendrier change entre deux ouvertures ; compte limité : carte créée sans échéance, phrase), `tests/unit-web/cal-gestes-ecrans.test.ts`, `tests/e2e/cal-gestes-jours.spec.ts` ;
  - essais existants (uniquement les assertions rendues fausses ou l'argument facultatif de calendrier, relevés au journal avant modification ; e2e réécrits avec un calendrier explicite) : `tests/unit/t11-gestes.test.ts`, `tests/unit/t11-repetition.test.ts`, `tests/integration/t11-execution.test.ts`, `tests/integration/t11-repetition-api.test.ts`, `tests/integration/t11-exec-montage.ts`, `tests/integration/t11-sans-effet.test.ts`, `tests/integration/t11-ouverture.test.ts`, `tests/integration/t11-repetition-deux-postes.test.ts`, `tests/integration/t11-repetition-fichier.test.ts`, `tests/unit-web/t11-repetition-ecrans.test.ts`, `tests/unit-web/t11-ecrans.test.ts`, `tests/unit-web/t11-textes.test.ts`, `tests/e2e/t11-boutons.spec.ts`, `tests/e2e/t11-repetition.spec.ts`, `tests/e2e/t11-echeance.spec.ts` ; phrase de transition : `tests/unit-web/cal-jours-equipe-ecran.test.ts`, `tests/unit-web/cal-personnes-ecrans.test.ts`, `tests/e2e/cal-jours-equipe.spec.ts`, `tests/e2e/cal-jours-personne.spec.ts` ;
  - guide (S) : `docs/guide/04-projets-vues.md` (uniquement les phrases du bouton « échéance dans N jours » et de l'échéance d'une carte qui se répète) et `docs/guide/13-comptes-equipe.md` (uniquement la phrase de transition, `:257` et `:277`).
  - **Non attribués** : `src/core/domain/automation-dates.ts`, `src/renderer/features/projects/views/automation-due.ts`, `src/renderer/features/projects/views/use-due-repeat.ts`, `src/renderer/features/projects/views/automation-undo.ts`, `src/backend/modules/automations/service.ts`, `scripts/check-boundaries.mjs`, `src/renderer/features/projects/views/{rules-run,rules-due,use-rules-engine}.ts`, `tests/unit/t11-dates.test.ts`, `tests/unit/t11-balayage.test.ts`. Un besoin d'y toucher est une Demande.
- **CAL-r** (lancé le 2026-11-05, D-164 ; ce chantier) :
  - `src/core/domain/workdays.ts`, `src/core/domain/workcal-resolve.ts` ;
  - nouveau : `tests/unit/cal-rythme-periodes.test.ts` ;
  - essais existants (ajouts ; assertions rendues fausses relevées au journal avant modification) : `tests/unit/cal-jours-domaine.test.ts`, `tests/unit/cal-resolution.test.ts`, `tests/integration/cal-personnes-api.test.ts`, `tests/integration/cal-echeances-serveur.test.ts`.
  - **Non attribués** : contrat, serveur, écrans, guide, commentaires « Demande 21 » des autres lots (ORCH à l'intégration).
- **CAL-e** (lancé le 2026-11-05, D-162 ; passages accordés le 2026-11-05 par ORCH, annonces P-6 écrites) :
  - fichiers de rappels (A4 clos, TL1B clos ; COORD) : `src/core/reminders/compute.ts`, `src/renderer/features/reminders/reminders-model.ts`, `src/renderer/features/reminders/data.ts`, `src/renderer/shell/board-reminder.ts` (uniquement le compte des jours ; U), `src/core/reminders/board-cards.ts`, `src/renderer/features/reminders/board-cards-model.ts` ;
  - communications (COORD) : `src/core/communications/context.ts`, `src/renderer/features/communications/data.ts` (uniquement les nombres de jours) ;
  - `src/renderer/api/workcal.ts` et `src/renderer/features/workdays/**` (ce chantier ; uniquement la phrase de transition) ;
  - nouveaux : `tests/unit/cal-rappels-jours.test.ts`, `tests/unit-web/cal-rappels-ecrans.test.ts`, `tests/e2e/cal-rappels-jours.spec.ts` ;
  - essais existants : `tests/unit/a4-rappels-calcul.test.ts`, `tests/integration/communications.test.ts`, `tests/unit/tl1b-calcul.test.ts`, `tests/e2e/a4-rappels.spec.ts`, `tests/e2e/tl1b-rappels-cartes.spec.ts`, `tests/e2e/communications.spec.ts` et ceux que l'étape 0 relève (uniquement les assertions rendues fausses, relevées au journal avant modification ; e2e réécrits avec un calendrier explicite) ;
  - `docs/guide/` : le fichier des rappels relevé à l'étape 0 (uniquement une phrase « jours de travail » ; S).
- **CAL-d** (lancé le 2026-11-05, D-158 ; passages accordés le 2026-11-05 par ORCH, annonces P-6 écrites) :
  - le module `src/backend/modules/workcal/**`, `src/core/contracts/api/workcal.ts`, `src/core/domain/workcal-resolve.ts`, `src/core/domain/workdays.ts`, `src/renderer/api/workcal.ts`, `src/renderer/features/workdays/**` (ce chantier) ;
  - nouveaux : `src/renderer/features/workdays/WorkDaysPage.tsx`, `src/renderer/features/workdays/workdays-messages.ts`, `tests/unit/cal-echeances-jours.test.ts`, `tests/integration/cal-echeances-serveur.test.ts`, `tests/unit-web/cal-jours-equipe-ecran.test.ts`, `tests/e2e/cal-echeances-jours.spec.ts`, `tests/e2e/cal-jours-equipe.spec.ts` ;
  - fichiers de T12-AUTOMATISATION-2 (clos ; passage accordé par ORCH) : `src/core/domain/automation-rules.ts` (uniquement `daysUntil`, `dueMatches` et le paramètre de calendrier), `src/backend/modules/rules/service.ts` (uniquement `claimFired`), `src/core/domain/automation-rule-text.ts` et `src/renderer/features/projects/views/kanban-rules-messages.ts` (uniquement les phrases des règles d'échéance), `src/renderer/features/projects/views/rules-due.ts`, `src/renderer/features/projects/views/rules-due-messages.ts` et `src/renderer/features/projects/views/use-due-rules.ts` ;
  - essais de T12 : `tests/unit/t12-echeances-domaine.test.ts`, `tests/integration/t12-echeances-api.test.ts`, `tests/integration/t12-echeances-sans-effet.test.ts`, `tests/e2e/t12-echeances.spec.ts`, `tests/e2e/t12-echeances-comptes.spec.ts` (uniquement les assertions rendues fausses, relevées au journal avant modification) ;
  - `scripts/check-boundaries.mjs` (uniquement l'exception nominative `rules/service.ts` → `workcal/read.ts` ; COORD) ;
  - `src/renderer/features/registry.ts` et `src/core/ui/templates.ts` (uniquement si une rubrique neuve est nécessaire pour l'écran de l'équipe ; COORD, U) et alors les essais exacts de menu (`tests/unit/a1-menu-personne-seule.test.ts`, `tests/unit-web/a1-menu-defaut.test.ts`, `tests/e2e/a1-menu-simple.spec.ts`, uniquement le décompte des rubriques) ;
  - `docs/guide/04-projets-vues.md` (uniquement la section « Règles d'échéance ») et `docs/guide/13-comptes-equipe.md` (uniquement la section des jours de travail) ; S.
- **CAL-c** (lancé le 2026-11-04, D-150 ; passages accordés le 2026-11-04 par ORCH, annonces P-6 écrites) :
  - le module `src/backend/modules/workcal/**` (ce chantier) ; `src/core/contracts/api/workcal.ts`, `src/core/domain/workcal-resolve.ts`, `src/renderer/api/workcal.ts` (ce chantier) ;
  - nouveaux : `src/renderer/features/workdays/MyWorkDaysPage.tsx`, `src/renderer/features/workdays/people-workdays-messages.ts` (et les composants de cette page sous `src/renderer/features/workdays/`), `tests/integration/cal-personnes-api.test.ts`, `tests/integration/cal-personnes-fuites.test.ts`, `tests/unit-web/cal-personnes-ecrans.test.ts`, `tests/e2e/cal-jours-personne.spec.ts`, `tests/e2e/cal-jours-comptes.spec.ts` ;
  - `src/core/access/catalog.ts` (uniquement les lignes `workcal.*` ; COORD, K) ; `src/core/contracts/api/core.ts` (uniquement `HISTORY_KINDS` ; COORD) ; `src/backend/modules/backup/audit.ts` (uniquement `ENTITY_KIND_LABELS` ; SAV) ; `src/backend/modules/backup/anonymize.ts` (uniquement la liste d'anonymisation des noms des jours de personnes ; SAV) ; `src/backend/modules/sync/recovery-fields.ts` et `src/core/journal/action-labels.ts` (uniquement les entrées `workcal` ; titulaires de CAL-b) ;
  - `src/renderer/shell/navigation.tsx` (uniquement l'entrée « Mes jours de travail » ; U) ; `src/renderer/features/help/functions-help.tsx` (uniquement si une phrase de l'aide en dépend ; U) ;
  - `docs/guide/` : un seul fichier, celui des réglages ou de l'équipe, relevé à l'étape 0 (uniquement une section « Jours de travail » ; S) ;
  - `tests/integration/f3b-garde-inventaire.test.ts` (uniquement `EXCEPTIONS`), `tests/integration/tl2-historique-api.test.ts` (uniquement le genre neuf), `tests/unit/migrations-frozen.test.ts` (uniquement une migration neuve si elle existe).
## Fichiers prévus des lots CAL-d à CAL-j (non attribués : ORCH les attribue au lancement de chaque lot, avec ses annonces P-6)

- **CAL-d** : attribué au lancement (D-158), voir « Fichiers attribués » ; liste prévue d’origine :
  - nouveaux : `src/renderer/features/workdays/{WorkDaysPage.tsx,workdays-messages.ts,workdays.css}`, `tests/unit/cal-echeances-jours.test.ts`, `tests/integration/cal-echeances-serveur.test.ts`, `tests/unit-web/cal-jours-equipe-ecran.test.ts`, `tests/e2e/cal-echeances-jours.spec.ts`, `tests/e2e/cal-jours-equipe.spec.ts` ;
  - fichiers de T12-AUTOMATISATION-2 (actif), passage à annoncer, non encore annoncé :
    - `src/core/domain/automation-rules.ts` (uniquement `daysUntil`, `dueMatches` et le paramètre de calendrier) ;
    - `src/backend/modules/rules/service.ts` (uniquement `claimFired`) ;
    - `src/core/domain/automation-rule-text.ts` et `src/renderer/features/projects/views/kanban-rules-messages.ts` (phrases) ;
    - `src/renderer/features/projects/views/rules-due.ts` et `use-due-rules.ts` ;
    - `tests/unit/t12-echeances-domaine.test.ts`, `tests/integration/t12-echeances-api.test.ts`, `tests/e2e/t12-echeances.spec.ts` (assertions rendues fausses seulement) ;
  - autres passages, à annoncer : `scripts/check-boundaries.mjs` (une ligne ; COORD), `src/renderer/shell/navigation.tsx` (U), `docs/guide/04-projets-vues.md` et une page neuve du guide (S) ;
  - **variante** : ORCH confie ce lot à T12 (lot T12d). Voir la Demande 4.
- **CAL-e** : attribué au lancement (D-162), voir « Fichiers attribués » ; liste prévue d’origine :
  - `src/core/reminders/compute.ts` et `src/renderer/features/reminders/reminders-model.ts` (A4, clos ; titulaire à relever) ;
  - `src/renderer/features/reminders/data.ts` et `src/renderer/shell/board-reminder.ts` (titulaires à relever : U, R ou IDENTITE ; passages de PIL possibles, registre `:945`) ;
  - `src/core/reminders/board-cards.ts` et `src/renderer/features/reminders/board-cards-model.ts` (TL1B, clos ; T7) ;
  - `src/core/communications/context.ts` et `src/renderer/features/communications/data.ts` (titulaires à relever) ;
  - les essais et e2e relevés à l'étape 0 (points 8 et 9), écrits au journal.
- **CAL-f** : attribué au lancement (D-164), voir « Fichiers attribués » ; liste prévue d’origine :
  - `src/core/domain/automation-steps.ts`, `automation-dates.ts`, `automation-repeat.ts` et `src/backend/modules/automations/service.ts` (T11, intégré) ;
  - les écrans consommateurs, fermés par chemin à l'étape 0 parmi les 19 relevés ;
  - `src/renderer/features/projects/views/automation-messages.ts` ; `scripts/check-boundaries.mjs` (une ligne ; COORD) ;
  - les essais `t11-*` rendus faux ;
  - nouveau : `tests/unit/cal-gestes-jours.test.ts`.
- **CAL-g** : attribué au lancement (D-170), voir « Fichiers attribués » ; liste prévue d’origine :
  - `src/core/finance/workload.ts` (E clos ; titulaire à relever) ;
  - `src/core/portfolio/workload.ts`, `src/backend/modules/finance/service.ts`, `src/backend/modules/portfolio/service.ts` (**R**, CH-40) ;
  - `src/backend/modules/access/service.ts` (uniquement le recalcul de la charge ; K, IDENTITE, passage de PIL) ;
  - `src/renderer/features/finance/WorkloadTab.tsx` et `src/renderer/features/portfolio/WorkloadPanel.tsx` (titulaires à relever ; passages de PIL) ;
  - `scripts/check-boundaries.mjs` (COORD) ; `tests/unit/finance.test.ts:186-191`.
- **CAL-h** : attribué au lancement (D-175), voir « Fichiers attribués » ; liste prévue d’origine :
  - `src/core/domain/timeline-scale.ts` et `src/renderer/features/projects/views/TimelineView.tsx` (T8, clos ; titulaires à relever) ;
  - `src/renderer/styles.css` (une règle ; U) ;
  - `src/core/domain/baselines.ts`, `src/backend/modules/core/baselines.ts` et `src/renderer/features/projects/BaselinesTab.tsx` (**R**, CH-40 ; passage de PIL) ;
  - `scripts/check-boundaries.mjs` (COORD).
- **CAL-i** : attribué au lancement (D-177), voir « Fichiers attribués » ; liste prévue d’origine : `src/backend/modules/projectfile/select.ts` et `verify.ts` (F1A) ; l'écrivain de la copie (F3, F3D) ; l'écran « Voir ce qui voyage » (F3, F3D) ; essais `cal-pret-*`.
- **CAL-j** : attribué au lancement (D-181), voir « Fichiers attribués » ; liste prévue d’origine : `src/core/domain/project-relay.ts`, `relay-text.ts` et `relay-guard.ts` (F3, F3B ; F3D) ; `src/backend/modules/projectfile/relay.ts` (titulaire du prêt) ; `scripts/check-boundaries.mjs` ; les essais et e2e relevés.

## Relance 1 de CAL-c (D-156, 2026-11-04)

À l'intégration, une relecture adverse indépendante (8 relecteurs, chaque constat contre-vérifié par deux sceptiques) a confirmé ces défauts sur le code de CAL-c. Pour chacun : essai rouge constaté et commité d'abord, correctif minimal, vert.

1. **[grave]** Sans compte choisi en mode équipe, `workcal.setPerson` et `workcal.get` décident pour le profil du poste (identifiant de l'Administrateur). Attendu : aucun droit, comme toute méthode ordinaire.
2. Choix mémorisé d'un Administrateur protégé par code, coffre vide ou verrouillé : `callerAccount` refuse (`missing-verifier`), `workcal.*` contournent ce refus. Contrainte : ne pas toucher `access/service.ts` (SM-08) ; sinon Demande avec diff et essai `it.fails`.
3. Retour au mode individuel : la seule personne ne peut plus écrire les jours rattachés à un compte ; l'écran crée une seconde ligne masquée.
4. Export anonymisé : l'identifiant `n:<empreinte>` d'une personne sans compte est un SHA-256 tronqué du nom, sans sel, gardé en clair (`workcal_people.id`, `workcal_person_days.person`/`.id`, `workcal_person_rhythms.person`/`.id`, `events.entity_id`).
5. Personne sans compte dont le nom devient celui d'un compte : ligne figée, `calendarFor` bascule selon l'ordre des lignes.
6. Écran : personne repérée par son nom alors que ses jours sont rattachés à un compte, ou l'inverse (jours vides, « Jours retirés » mélangés, « Enregistrer » refusé).
7. Un compte qui écrit pour tous sans tout lire voit un éditeur vide pour une autre personne et l'écrase.
8. Rythme sans date « À partir du » : jeté sans phrase, « Jours enregistrés. » ; vider la date d'un rythme existant le retire sans geste « Retirer ».
9. Appel « pour voir » de `access.accounts` : refus inscrit au Journal à chaque ouverture.
10. Saisie perdue sans avertissement (UI-02 : `useDirtyGuard`, `confirmLeaveGuards`).
11. Demande 23 (a) : essai d'une opération `workcal.setPerson` forgée pour le compte d'un autre, poussée au point.

**Décisions d'ORCH (D-156, réversibles)** : (a) espace individuel : la seule personne écrit tout, y compris les jours rattachés à un compte encore présent ; l'écran propose ces personnes par leur compte, jamais par un nom ; (b) espace en équipe : une ligne « par nom » devenue celle d'un compte reste modifiable et retirable par l'Administrateur ; seule la création d'une ligne par ce nom est refusée, aucune ligne n'est rattachée en silence ; (c) `calendarFor` : la personne à compte l'emporte sur la sans-compte de même nom, jamais l'ordre des lignes ; l'écran le dit (« jours d'avant le compte, non comptés ») ; (d) écrire pour autrui exige de lire toutes les personnes : `admin` = `workcal.setTeam` et `workcal.people`, sinon le service refuse sans nom ni existence ; (e) les jours retirés sont reconnus par l'identité de la ligne (`WorkcalWithdrawn` porte `account`/identifiant), jamais par le nom affiché.

Journal de la relance (une ligne par point) :

- 2026-11-04, étape 0 : `origin/claude/scr-integration` fusionné (merge), `npm ci --ignore-scripts` et `ensure-electron` faits ; Electron 44.10.2, zod 4.6.7 (D-155).
- 2026-11-04, essais rouges `tests/integration/cal-personnes-relance1.test.ts` constatés : 7 en échec (points 1, 2 administrateur, 3, 4, 5 (b) et (c), 7) ; point 11 : déjà refusé (essai vert, preuve ajoutée) ; point 2 compte limité : `it.fails` (Demande 24).
- 2026-11-04, point 1 : rouge constaté (`workcal.setPerson` et `workcal.get` rendus sans compte choisi) ; correctif : garde des deux méthodes dans `workcal/index.ts` (lecture de `access.status`, API publique ; sans `currentAccount` en équipe : `FORBIDDEN` « Aucun compte n’est choisi sur ce poste… » ; au rejeu, l'auteur de l'opération reste décidé par le service) ; vert.
- 2026-11-04, point 2 : rouge constaté (Administrateur protégé, coffre vide : `workcal.*` rendaient) ; correctif : le même garde appelle `ctx.app.checkAccess('workcal.people')` (le contrôle ordinaire, `callerAccount` compris) quand le compte lit tout l'espace (décision à blanc, donc aucun refus inscrit) ; vert pour l'Administrateur. **Reste non couvert** : un compte limité à un projet, protégé, coffre vide (aucune méthode ordinaire ne lui est garantie sans refus inscrit) → Demande 24, essai `it.fails` « attend la Demande 24 ».
- 2026-11-04, point 3 : rouge constaté (« Cet espace n’a pas de comptes ») ; correctif : en espace individuel `account` est accepté s'il existe dans `access_accounts` (D-156 (a)) ; l'écran propose ces personnes par leur compte (`targetOptions`), la seule personne par son compte si elle en a un ; vert.
- 2026-11-04, point 4 : rouge constaté (`n:<empreinte>` en clair dans l'export) ; correctif : `backup/anonymize.ts` donne à l'identifiant `n:` le pseudonyme du nom de la ligne (`workcal_people.id`, `.person`/`.id` des jours et rythmes, `events.entity_id` : le même pseudonyme partout) ; vert (essai qui cherche l'empreinte, le nom et sa partie hexadécimale dans le fichier déchiffré).
- 2026-11-04, point 5 : rouge constaté (refus même pour modifier ; `calendarFor` selon l'ordre) ; correctif D-156 (b) : seule la création d'une ligne par un nom de compte est refusée ; (c) : `calendarFor` choisit la personne à compte entre homonymes (`personNamed`), essai dans les deux ordres ; vert.
- 2026-11-04, point 6 : rouge constaté ; correctif D-156 (e) : `WorkcalWithdrawn.account` (contrat), `withdrawnOf` par l'identité de la ligne, personnes d'un compte inactif proposées par leur compte, phrase « jours d’avant le compte, non comptés » pour la ligne par nom ; vert.
- 2026-11-04, point 7 : rouge constaté ; correctif D-156 (d) : `self.admin` et l'écriture pour autrui exigent `workcal.setTeam` **et** `workcal.people` ; refus sans nom ni existence ; l'écran ne propose que la personne elle-même ; vert.
- 2026-11-04, point 8 : rouge constaté ; correctif : un rythme sans date « À partir du » est refusé par une phrase (`draftProblem`), y compris en vidant la date d'un rythme existant (le geste « Retirer » reste le seul) ; vert.
- 2026-11-04, point 9 : rouge constaté ; correctif : `loadAccountChoices` (`people-targets-load.ts`) lit `access.accounts` par `callIfAllowed` ; vert.
- 2026-11-04, point 10 : rouge constaté ; correctif : `useDirtyGuard` (brouillon ≠ état lu), `confirmLeaveGuards` avant de changer de personne, clé de brouillon fixe pour « une autre personne » (la frappe du nom n'efface plus), refus d'enregistrer « une autre personne » sous un nom déjà présent, la personne créée devient la personne choisie ; vert + e2e.
- 2026-11-04, point 11 : essai ajouté (`opération forgée`, rejeu local et rejeu reçu du point avec portée espace) : le service refuse (`FORBIDDEN`), rien n'est écrit ; il était déjà vert (rien à corriger).

## Relance 1 de CAL-l (D-186, 2026-11-09)

À l'intégration (`integ-g28`), deux relectures adverses, chacune avec deux sceptiques par constat, ont confirmé **un défaut bloquant** et une suite de défauts mineurs. La première a porté sur les rouges de l'étape 1, la seconde sur le code livré, avec une nouvelle vérification des constats d'essais sur la branche finale. Le compte rendu complet se trouve dans `docs/chantiers/controle/revue-2026-11-09-g28-cal-l.md` : constat, preuve, correctif proposé et suite, sous l'identifiant cité ici entre crochets.

Pour chaque point : un essai rouge, constaté pour la bonne raison, puis commité ; ensuite le correctif minimal, puis le vert. Un témoin est prouvé par mutation, et le journal donne la mutation et le rouge vu. La relance n'écrit, dans cette fiche, que « Journal du lot CAL-l », « Demandes du lot CAL-l » (à partir de L6) et « Limites du lot CAL-l ».

### Code

- **R1 [bloquant ; `conformite/conformite-1`] Un changement de la façon de compter refusé par le point reste écrit chez son auteur.**
  - Constat : course 2 de la fiche (carte), ou refus RC1-7 « L'échéance de cette carte a avancé entre-temps » (échéance). Le poste A garde « tous les 2 jours de travail », alors que le point et B gardent « tous les 3 jours ». A crée ensuite des cartes à sa cadence et le point les accepte, puisque la date n'est pas contrôlée au rejeu. Les cartes des deux cadences s'accumulent. Le geste inverse de A est refusé au point (« compte déjà ainsi »), si bien que la phrase « rouvrez-la et refaites le changement » ne peut pas aboutir. Cause : `conflictOfRefusal` (`sync-server/authority.ts`) rend `null` pour un refus `VALIDATION`, et le poste ne fait que passer l'opération à l'état `refused` (`sync/service.ts`, branche du refus de l'envoi, vers `:2861`). L'écriture locale reste.
  - Correctif (choix d'ORCH, réversible) : réutiliser le réalignement que le point sait déjà demander (`realign_requested`, MC88-U-9, `noteRealignRequired` : réalignement en fin de la même synchronisation, trace à l'historique). Quand le point refuse **définitivement** (code `VALIDATION` ; jamais `INTERNAL`, jamais un refus présenté par un conflit) une écriture de ce poste qui est un changement de la façon de compter, le poste pose cette demande. Deux cas : `automation.saveRepeat` avec `modeChangeOn`, et `automation.setDueRepeat` avec `modeChange: true`. La copie reprend alors l'état du point. L'écriture refusée va au dossier de récupération, comme toute écriture non acceptée au réalignement (`sync/recovery.ts` : « jamais perdu sans le dire »), et le message de synchronisation le dit.
  - Prédicat pur `isModeChangeOperation(method, params)`, placé dans `src/core/domain/automation-repeat.ts` et essayé seul. Aucun autre refus ne déclenche ce réalignement. Témoins : refus d'une écriture sans marque ; refus `FORBIDDEN` (conflit « droit retiré » inchangé).
  - **Passage accordé** sur `src/backend/modules/sync/service.ts`, et sur ce seul point : la branche du refus de l'envoi et une méthode sœur de `noteRealignRequired` (zone SD ; annonce P-6 de D-186 ; registre CH-122).
  - Rouges d'abord, en intégration, avec les vrais modules, deux postes et le point (`pairWorld` de `t11-montage`) :
    - **carte** : requête de A construite par `previewRepeatModeChange`, exactement comme l'écran, `paused` compris. Après la synchronisation de A :
      - les lignes de A, du point et de B sont identiques ;
      - A réclame ensuite une date de la cadence refusée : refusée à l'origine ;
      - au point, aucune carte d'une seconde cadence ;
      - l'écriture refusée est au dossier de récupération ;
      - le message de synchronisation dit le réalignement ;
    - **échéance** (RC1-7) : la série de A reprend l'unité du point.
  - Relire, et essayer ou écrire en limite, le cas d'un point ancien : un refus pour clé inconnue est aussi un `VALIDATION`, et la copie servie n'a pas `automations.0004` (`sync/realign.ts:794-815`, précédent 2.17 bis).
- **R2 [`ecrans/ecrans-1`] Bouton « Changer la façon de compter… » de l'échéance, quand la carte n'a pas d'échéance.**
  - Constat : le clic n'ouvre rien et ne dit rien ; l'état `mode` reste posé, et la fenêtre s'ouvre plus tard, sans clic.
  - Attendu : le bouton est grisé et la phrase `DUE_NEEDS_DATE` est dite, comme pour la case ; `mode` revient à `null` dès que la fenêtre ne peut pas s'afficher.
- **R3 [`ecrans/ecrans-2`] Nombre invalide remplacé en silence par 1.**
  - Constat : avec 0, 366, « 1,5 » ou un champ vide, cocher « Répéter l'échéance » envoie 1 à la place de la saisie.
  - Attendu : la case est grisée tant que le nombre est invalide, la phrase `RULE_EVERY_MESSAGE` est dite, et jamais 1 n'est envoyé à la place de la saisie.
- **R4 [`ecrans/ecrans-3`] Point final manquant.** Les refus de l'avance de l'échéance « jours de … non lus » (QL-4) et « jours non lus » prennent leur point final, comme dans la fiche ; l'essai 3.6 est corrigé.
- **R5 [`conformite/conformite-3`] Phrase du mode absente de l'échéance.** La décision (h) n'est pas faite pour l'échéance qui se répète : en modification ordinaire, `DueRepeatSection` doit dire la phrase du mode, qui renvoie à « Changer la façon de compter… » (fiche `:1811`, `:1879`, bloc CAL-l `:3125`). Seul `RepeatEditor` la dit aujourd'hui.
- **R6 [`calcul/calcul-1`, retenu par ORCH] Dates déjà venues jetées.**
  - Constat : le plan enchaîné jette les dates déjà venues (celle du jour et les manquées) quand la date d'**après** aujourd'hui ne peut pas être comptée. Exemple : absence de la personne responsable saisie jusqu'au 31/12/2999 pour noter son départ.
  - Choix d'ORCH, réversible, qui remplace « Bornes [P] » pour les dates déjà venues : ces dates sont créées. `WORKDAY_NONE_MESSAGE` ne reste que lorsqu'aucune date n'est due, et pour l'avance de l'échéance et `modeChangeStart`, qui ont vraiment besoin de la date suivante. L'aperçu du geste dit la vraie raison, jamais « Les jours de travail n'ont pas pu être lus ».
  - Essais : 1.11 est revu ; un cas neuf « absence jusqu'au 31/12/2999 » est ajouté ; le serveur accepte déjà ces dates.

### Textes (guides, Demandes, journal)

- **R7 [`serveur/serveur-1`] Promesse d'un refus au point, fausse après deux gestes.**
  - Constat : le refus du changement implicite ne regarde que le mode. Un poste en retard de deux gestes (par exemple jours → jours de travail → semaines) voit sa modification ou sa pause acceptée, et la répétition réécrite avec ses anciennes valeurs (le dernier qui écrit au point l'emporte, D-60 (1)).
  - Corriger la promesse au guide 13 `:265`, au guide 04 `:815`, en L2 et en L4 : « le point refuse ce réglage quand il porte l'autre façon de compter que celle enregistrée au point ; si un geste suivant a ramené la répétition dans la façon de compter de l'auteur, sa modification est acceptée et réécrit la répétition avec ses valeurs ».
  - Écrire la limite, et la dire. Ajouter un essai témoin qui fige l'acceptation (cas J1 du compte rendu).
- **R8 [`serveur/serveur-2`, `conformite/conformite-2`] Le « constat » de L2 sur la pause restée appliquée est faux pour le produit.**
  - Constat : il ne vient que de l'essai 2.25 course 1, qui envoie le geste de A sans `paused`. L'écran l'envoie toujours.
  - Rejouer 2.25 course 1 avec la vraie requête (`preview.request`) et asserter la convergence des trois copies. Retirer cette phrase de L2 et des points à dire, ou la réserver au poste ancien (L4).
- **R9 [`securite/securite-1`] Étendue de la sonde.**
  - Constat : le serveur accepte un `today` jusqu'à deux jours après son horloge (`TODAY_SKEW_DAYS`). Il juge ensuite la date avec les jours de la personne.
  - La sonde de L5 porte donc sur « un jour passé **ou l'un des deux jours suivants** », et non sur « un jour passé » seulement. Corriger L5 et les limites ; le dire au propriétaire, avec la limite (h). Aucun code.
- **R10 Guides.**
  - [`mots-guides/mots-guides-1`] Guide 16 `:318`, puce « Échéance d'un prêt (CAL-j) » (**passage accordé** sur cette seule phrase) : « La cadence des cartes qui se répètent et celle de l'échéance qui se répète restent en jours du calendrier » est faux depuis CAL-l ; la récrire.
  - [`mots-guides/mots-guides-2`] Guide 04 `:812` : la liste des réglages devient « tous les N jours, jours de travail, semaines ou mois ».
  - [`charge/charge-2`] Guide 07 `:69` : « sous le tableau, dans « Règles de calcul » » ; « un prêt fait avant la mise à jour qui fait voyager les jours de travail (chapitre 16) ».
  - Ajouter à `guide-cal-cadence` le balayage de tout `docs/guide` contre ces phrases fausses.
- **R11 Journal et limites.**
  - [`conformite/conformite-4`] La ligne du point 11 de l'étape 0 manque.
  - [`rouges-charge-mots/mots-guides-8`] Le relevé « avant modification » omet des assertions.
  - [`rouges-ecrans/couverture-10`] L'affirmation « comptes d'appels prouvés en intégration (2.10) » est fausse.
  - Les Limites disent UC-16 « couvert » pour deux postes avant R1 : à corriger.

### Essais faibles (R12) et témoins (R13)

- **R12** : renforcer chaque essai cité au compte rendu avec la suite « relance 1, R12 », en suivant le correctif proposé et la correction des sceptiques. Chaque nouvelle assertion doit pouvoir rougir : mutation faite, et dite au journal.
  - `cal-cadence-jours` :
    - [`noyau-1`] dernière carte faite avant la première date : 1.4, 1.9, 1.20, avec les cas du compte rendu, dont `planWorkdayOpening(wd(5,'2026-09-01'), week(), '2026-08-10', '2026-09-08')` → `due '2026-09-08'`, `missed ['2026-09-01']` ;
    - [`noyau-3`, `couverture-13`] valeurs de J de 1.17 ;
    - [`couverture-15`] changement marqué sur une répétition absente ou illisible.
  - `cal-cadence-serveur` :
    - [`serveur-3`, `serveur-5`] un rejeu « reçu » s'applique tel quel, y compris pour un `setDueRepeat` que le juge refuserait ;
    - [`serveur-4`, `couverture-8`] premiers tirets de 2.25 et de 2.27 ;
    - [`serveur-6`] `refusal()` lit aussi les `details`, et 2.16 réclame des dates de part et d'autre de l'absence ;
    - [`serveur-7`, `couverture-11`] empreinte comparée avant et après en 2.22 ;
    - [`serveur-8`] gardes distinctes ;
    - [`serveur-9`, `couverture-14`] phrase exacte de l'origine en 2.10 ;
    - [`serveur-10`] cas manquants de 2.13 ;
    - [`serveur-12`, `couverture-12`] 2.17 sur un espace avec données ;
    - [`serveur-14`] date à venir refusée en jours de travail ;
    - [`serveur-15`] `firstOn` de la course 3 ;
    - [`couverture-7`] les deux opérations refusées en 2.26 ;
    - [`couverture-9`] 2.26 ter qui départage.
  - `cal-cadence-ecrans` :
    - [`ecrans-3`, `couverture-5`] la personne et les jours que le panneau et la section donnent à la fenêtre du geste ;
    - [`ecrans-5`, `couverture-17`] « Annuler n'envoie rien » prouvé par un appel réel du gestionnaire, ou par l'e2e ;
    - [`ecrans-6`] `use-open-repeats` appelle bien `needsDaysBeforePlan` et `needsDaysForMissed` ;
    - [`ecrans-7`] mots interdits avec des lettres accentuées : `\b` ne marche pas devant « é ».
  - E2e :
    - [`ecrans-4`] délais qui comprennent la garde de minuit ;
    - [`charge-1` de la relecture des écrans] étiquette sous Claire chez Marie, phrase dans « Règles de calcul ».
  - `cal-charge-pret-serveur` :
    - [`charge-1`] lecteur partiel qui passe par le recalcul du filtre ;
    - [`charge-2`] QL-5 hors du cas dégénéré ;
    - [`charge-3`] essai borné des lectures, sans mesure de temps.
  - `cal-mots-depart` et `guide-cal-cadence` :
    - [`mots-guides-1`, `mots-guides-2`, `mots-guides-4`, `mots-guides-5`, `mots-guides-6`, `mots-guides-7`, `couverture-18`, `couverture-20`] : puce des fériés, chaîne source imposée, chemin du départ, bornes des sections, personne de la cadence (QL-1), commentaire de `TEAM_PHRASE`.
- **R13** (limite (1) du lot) : prouver par mutation chaque témoin de l'étape 1, et l'écrire au journal (mutation, rouge vu).

### Preuve

Même preuve que l'étape 3 du lot : typecheck, frontières, chevauchements, vitest ciblé puis complet, build, e2e ciblés, puis **e2e complet sur le build final, après le dernier correctif**.

Estimation : 25 à 45 $ [H].

## Relance 2 de CAL-l (D-187, 2026-11-09)

À l'intégration de la relance 1 (`integ-g29`), une relecture adverse ciblée, avec deux sceptiques par constat, a confirmé **deux défauts bloquants** et plusieurs défauts mineurs. Compte rendu : `docs/chantiers/controle/revue-2026-11-09-g29-cal-l-relance1.md`, avec l'identifiant de chaque défaut entre crochets. Le correctif d'ORCH `7c45555c` est déjà sur la branche : `automation-mode-change.ts` n'importe plus `use-automations.ts`, et le typecheck passe de 58 erreurs à 0.

Même méthode que la relance 1 : un essai rouge, constaté pour la bonne raison, puis commité ; le correctif minimal ; le vert. Chaque assertion neuve est prouvée par une mutation, annulée avant le commit. La relance 2 n'écrit, dans cette fiche, que dans « Journal du lot CAL-l », « Demandes du lot CAL-l » (à partir de L8) et « Limites du lot CAL-l ».

- **Q1 [bloquant ; `r1/r1-3`] Écriture en attente rejouée sans juge après le réalignement.**
  - Défaut : une écriture de la même répétition reste en attente pendant l'envoi. Cas prouvés : une pause gardée par une réponse `retry` CLOCK, parce que l'horloge du poste avance de plus de 5 min. Autres voies : une écriture d'un autre compte du poste, ou une écriture qui attend un contenu.
  - Effet : après le réalignement R1, `reapplyAfterRealign` rejoue cette écriture comme « reçue ». Le juge est alors sauté (`decides` faux), et la cadence refusée revient chez l'auteur. À la synchronisation suivante, l'écriture est refusée comme changement implicite, sans marque, donc sans réalignement : la divergence de R1 revient.
  - Correctif retenu par ORCH, dans le seul passage CH-122, à la branche du refus de l'envoi. Quand une écriture marquée est refusée (`VALIDATION`, sans conflit), passer aussi à l'état `refused` les écritures en attente de rang `local_seq` supérieur, quel que soit le compte, qui visent la même répétition : `automation.saveRepeat` de même `params.id` et `automation.setDueRepeat` de même `params.itemId`. Leur donner une phrase propre (réglage fait sur une façon de compter refusée : non envoyé, gardé au dossier de récupération). Le réalignement les verse alors au dossier, et le message les compte.
  - Essais :
    - le cas A3 du compte rendu en intégration : pause gardée par CLOCK, puis égalité des lignes de A, du point et de B, et pause présente au dossier ;
    - A2 garde le rôle de témoin ;
    - un témoin neuf : une écriture en attente sur une **autre** répétition reste réappliquée.
- **Q2 [bloquant ; `ecrans-calcul/ecrans-calcul-1`] Les dates manquées de R6 ne sont jamais créées.**
  - Défaut : le bandeau propose bien les dates manquées. Mais « Créer aussi les cartes manquées » n'envoie rien, affiche « 0 carte manquée a été créée : . », et ces dates sont ensuite perdues.
  - Correctif :
    - dans `PlannedRepeat`, ajouter un champ distinct, `daysUnread`, que `planOpenings` pose seulement quand les jours ne sont pas lus (`unreadDaysCard` ou `unreadPeopleCard`) ;
    - `createMissed` ne saute plus une répétition « jours de travail » que sur `daysUnread`, ou si `!ctx.dueDays` ;
    - une raison de calcul du plan relu (bornes, aucune date due, trop de dates) ne la fait plus sauter : le serveur juge chaque date par `isWorkdayOccurrence` ;
    - QL-4 reste tenu.
  - Essai rouge d'abord : `createMissed`, avec la répétition relue et une absence jusqu'au 31/12/2999, envoie bien la date manquée. Ajouter aussi la phrase vide « : . » comme cas interdit.
- **Q3 [`r1/r1-4`, `textes/textes-5`, `regressions/regressions-3`] Le message de R1 est dit sans condition.**
  - Défaut : il affirme « la copie reprend l'état du point… » même quand le réalignement échoue ou n'a pas lieu.
  - Correctif : décider la phrase **après** le bloc du réalignement. Elle reste telle quelle si celui-ci a réussi (`realigned === true`). Sinon, dire que la copie garde ce changement jusqu'au réalignement, essayé à chaque synchronisation, et que l'écriture refusée ira alors au dossier de récupération. Essai : réalignement en échec.
  - Corriger aussi la promesse sans condition du guide 04.
- **Q4 [`ecrans-calcul/ecrans-calcul-2`] L'aperçu du geste se contredit.**
  - Défaut : quand l'ancienne façon compte en jours de travail et que rien n'est dû, il annonce la prochaine carte, puis dit que la date suivante ne peut pas être comptée.
  - Correctif : dans `datesDroppedByModeChange`, branche « jours de travail », rendre `{ ok: true, dates: [], older: 0 }` sur `WORKDAY_NONE_MESSAGE`. Les autres raisons ne changent pas, ni `planWorkdayOpening` ni `pendingWorkdays`. Essais du noyau et de l'écran à corriger. Ce choix d'ORCH précise R6.
- **Q5 [`textes/textes-2`, `regressions/regressions-2`] L7 est fausse.** Les 58 erreurs de `tsc -p tsconfig.node.json` ont été introduites par la relance 1, et ORCH les a corrigées en `7c45555c`. Corriger L7 et la ligne « Typecheck » du journal, puis vérifier que typecheck donne 0 erreur à chaque commit.
- **Q6 [`textes/textes-4`, partagé `r1/r1-5`] Le guide 13 et L4 promettent trop.**
  - Défaut : selon le guide 13 (`:265`) et L4, « la répétition « tous les N jours de travail » reste sur le poste qui l'a faite » devant un point ancien. Or un changement refusé par ce point déclenche R1, qui remet tout le poste à l'état du point : la répétition neuve et les autres écritures refusées partent au dossier de récupération.
  - Correction : récrire la phrase et l'essai qui la fige.
  - Limite à écrire et à dire (`r1-5`) : ce réalignement complet tranche aussi, en faveur du point, les conflits de valeur encore ouverts sur ce poste, et les verse au dossier.
- **Q7 Essais et journal.**
  - [`essais-1`] R13 : pour chaque témoin de l'étape 1, le journal doit donner la mutation et le rouge vu :
    - 1.1, 1.2, 1.13, 1.16 ;
    - 3.4, les deux 3.6, 3.8, 3.14 ;
    - 4.3, 4.4b, 5.2, 5.5a, 5.5b, 5.6, 5.8, et les trois mutations de 5.7 nommées ;
    - 6.5, 7.4 ;
    - 2.8, moitié « date à venir » ;
    - pour 2.2, 2.3 bis, 2.15 et 2.16, ajouter le rouge vu.

    Refaire les mutations, puisque les messages de commit n'en nomment aucune. Retirer le mot « durci » là où rien n'a changé.
  - [`essais-5`] L'e2e du geste ne voit jamais une fenêtre ouverte sans jours lus : l'essayer, ou l'écrire en limite.
  - [`essais-6`] « Journal … sans date » doit être vérifié dans les deux passages du guide 04.
  - [`essais-9`] 2.16 doit réclamer des dates des deux côtés de l'absence.
  - [`essais-10`] Le compte des lectures des jours aux trois chemins : faire l'essai, ou écrire la limite annoncée.
  - [`essais-3`, partagé] 2.25 course 3 : le 11 doit être refusé par la garde voulue.
  - [`essais-4`, partagé] `couverture-18` : rendre `dueSaid` et `dueOffDays` avec la formule du départ, ou écrire la limite.
- **Q8 Preuve.**
  - Avant la preuve finale, fusionner la dernière tête de `claude/scr-integration`.
  - Lancer typecheck, frontières, chevauchements, vitest ciblé puis complet par tranches, build, e2e ciblés, puis l'**e2e complet sur le build final, après le dernier correctif**.
  - Écrire au journal la tête de preuve et l'empreinte de son arbre (`git rev-parse HEAD^{tree}`). La vérification complète d'ORCH sur cette session est empêchée par l'espace disque (D-187) : la preuve du lot, faite sur une tête qui contient la tête d'intégration, sert de preuve d'intégration, et ORCH refait les contrôles rapides et les essais ciblés.

Estimation : 12 à 25 $ [H].


## Clôture de CAL-l (D-189, 2026-11-10)

Intégré par ORCH sur `integ-g30` (tête d'intégration + relance 2 + correctifs d'ORCH `d042f005`). Relecture adverse de la relance 2 (17 constats confirmés, dont deux bloquants de même cause : un réglage en attente rejoué après un réalignement sans le juge de la façon de compter), **corrigés par ORCH** : rejeu avec le juge de `automation.saveRepeat` et `automation.setDueRepeat` en attente après un réalignement (mécanisme de la relance 2 retiré : plus de double compte ni de phrase sans condition) ; la répétition sautée faute de jours lus est dite, plus de phrase « 0 carte manquée a été créée : . » ; e2e du prêt qui attendent le focus posé par le produit (cause de l'instabilité de `cal-charge-pret` et `cal-pret-jours`) ; guide 13 conditionnel. Essais rouges prouvés par mutation (T10, T2, T2b, T3 de `cal-l-integration`).

Points ouverts hors lot : (1) au-delà de 10 cartes manquées, le bandeau compte des dates comme des répétitions (T11c) ; (2) le focus différé d'un résultat peut sortir d'une fenêtre modale ouverte entre-temps (`use-sharing`, antérieur) ; (3) tant qu'un réalignement demandé par un refus échoue, les synchronisations suivantes redisent la phrase de portée ; (4) la phrase « Aucune carte manquée n'a été créée. » et la phrase QL-4 reprise au clic sont à ratifier.

## Journal

(Une ligne par étape.)

- 2026-11-03 : fiche écrite (conception en lecture seule, workflow d'ORCH) sur la tête `81a2546e`.
  - Cinq relevés : comptes de jours, personnes, documents, fériés et dates, réplication et confidentialité.
  - Sondes exécutées hors du dépôt ; `git status` vide.
- 2026-11-03 : fiche corrigée d'après trois relectures adversariales, sur `81a2546e` et `origin/claude/t12c-echeances`, en lecture seule (`git status` vide). Ajouts :
  - contrôle serveur de T12c et de T11 ;
  - appelants serveur ;
  - frontières des modules ;
  - e2e au jour réel ;
  - titulaires R, K, U, PIL et SAV ;
  - contrat partagé dans CAL-b, migration unique ;
  - exposition réelle des absences dans Q2 ;
  - Q3 sans fériés, sans jalons et sans « d'un coup » ;
  - Q8 retirée au profit de PD-2 ; lots CAL-j ajouté et CAL-b sans écran.
  - Q1 à Q3 posées au propriétaire. Non lancée. Absente du registre.
- 2026-11-03, **CAL-a** (session `claude/cal-a-domaine`), départ sur la tête `1198309fa90faa4f4a3c7904ba0ce46adf22a052` de `claude/scr-integration` (la branche `claude/cal-a-domaine` existait déjà sur ce SHA, arbre propre). Étape 0, un point par ligne :
  - 1. `git fetch --all --prune` fait ; `git rev-parse HEAD` = `1198309f`, ancêtre de la branche ; `git log --oneline` : D-137 (lancement) au sommet.
  - 2. Registre : la ligne du chantier `CAL-JOURS-DE-TRAVAIL` existe (actif, lot CAL-a lancé, D-137). **Aucune ligne de fonction `CAL.*` n'y figure** (`grep 'CAL\.'` vide) : constat, signalé en Demande 15 ; non bloquant ici car D-137 attribue explicitement les quatre fichiers neufs à CAL-a.
  - 3. D-132 (1), D-136 (Q1 et Q3 en particulier) relus ; CAL-a n'est bloqué par aucune question.
  - 4. `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
  - 5. Branches non intégrées : aucune branche au nom de calendrier ou d'absences ; `git grep -i 'easter|paques|workday|holiday'` sur `origin/claude/scr-integration` (`src`) ne trouve que des faux positifs (« opaques ») ; aucun calcul de Pâques ni de jours ouvrés n'existe, rien n'est dupliqué.
  - 6. Liste fermée des fichiers : `src/core/domain/workdays.ts`, `src/core/domain/public-holidays.ts`, `tests/unit/cal-jours-domaine.test.ts`, `tests/unit/cal-paques.test.ts`, cette fiche. Rien d'autre modifié.
  - 7. Annonce P-6 : sans objet, quatre fichiers neufs, aucun fichier d'un autre chantier.
  - 8. Listes énumérées à la main (catalogue des méthodes toujours permises, `RECOVERY_FIELDS`, `f3b-garde-inventaire`, `migrations-frozen`, écrans `projectfile.*`, `DUE_METHODS`, balayages `*-sans-effet`) : **aucune touchée** (pas de contrat, de module, de table ni d'écran).
  - 9. E2e partant du jour réel : aucun n'est touché (aucun appelant du domaine) ; le jour réel n'est lu nulle part par CAL-a.
  - 10. Fichiers communs : aucun écrit.
- 2026-11-03, CAL-a, étape 1 : essais rouges `tests/unit/cal-jours-domaine.test.ts` et `cal-paques.test.ts` écrits d'abord ; `npx vitest run tests/unit/cal-` : **2 fichiers en échec** (import impossible, modules absents), constaté puis commité (`d226077a`).
- 2026-11-03, CAL-a, étape 2 : `workdays.ts` (`createWorkCalendar`, `isWorkday`, `countWorkdays`, `workdaysLeft`, `addWorkdays`, bornes 2000-01-01 à 2999-12-31) et `public-holidays.ts` (`easterSunday` seul). Aucune dépendance neuve, aucune lecture de l'horloge. Deux attendus de l'essai « horloge figée » étaient faux (mon calcul à la main : 5 et non 4 jours ; 10 août et non 8) : corrigés dans l'essai, code inchangé, rejoués.
- 2026-11-03, CAL-a, étape 3, preuve : voir « Limites du lot CAL-a » (commandes et résultats exacts).

2026-11-04 — **Lot CAL-a intégré par ORCH (D-141)** : fusion avec F3D sans conflit ; vitest complet (seul échec permanent `formats-matrix`) ; e2e complet **457 réussis, 0 échec**. CAL-b suit (Demandes de la fiche à examiner par ORCH).

2026-11-04 — **Accord d'ORCH avant lancement du lot CAL-b** (D-142) : décisions d'ORCH ci-dessus ; annonces P-6 écrites (COORD, K, SD, S) ; SM-02 tourne en parallèle sur des fichiers neufs d'essai seulement. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée du lot CAL-b, ou si une décision manque réellement. Aucun écran ni nombre changé dans ce lot. Leçons : e2e COMPLET avant de livrer ; `decisionFor`/`callFor` (D-121) ; aucune lecture ajoutée au tableau de bord ; dates injectées ; jamais d'essai qui fige des totaux de tout le produit ; pousse souvent.

- 2026-11-04, **CAL-b** (session `claude/cal-b-contrat`), départ sur la tête `9b17250eb7e11b86e199929602de7ae78a78c03b` de `claude/scr-integration` (la branche existait déjà sur ce SHA, arbre propre). Étape 0, un point par ligne :
  - 1. `git fetch --all --prune` fait ; `git rev-parse HEAD` = `9b17250e` (D-142 au sommet, CAL-a intégré D-141).
  - 2. Registre : ligne du chantier (actif, lot CAL-b lancé D-142) et fonction `CAL.contrat-jours` (`:648`, prévu) présentes.
  - 3. D-132 (1) et (2), D-136 (Q1, Q2, Q3, Q6, Q7, Q8), « Décisions d'ORCH avant CAL-b » (D-142) relus : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
  - 5. Branches non intégrées (P-8) : `git grep -i 'workcal|workdays|frenchHolidays'` sur les 129 branches distantes : seules `cal-a-domaine`, `cal-b-contrat` et `orchestration-base` (= CAL-a intégré) ; aucun calendrier, jour férié ni absence dupliqué.
  - 6. Liste fermée des fichiers : celle de « Fichiers attribués » (CAL-b). Rien d'autre modifié (`git diff --stat` en fin de lot).
  - 7. Annonces P-6 : écrites par ORCH le 2026-11-04 (COORD, K, SD, S) ; passages accordés pour les fichiers communs listés ; aucun autre fichier d'un autre chantier touché.
  - 8. Listes énumérées à la main, valeurs d'avant : plafond des méthodes toujours permises `access.test.ts` 83 (`workcal.get` en ajoute une : **84**, attribué) ; liste des groupes du catalogue (`access.test.ts:507`, + `workcal`) ; `RECOVERY_FIELDS` (+ `workcal.setTeam: none()`) ; `EXCEPTIONS` de `f3b-garde-inventaire` (+ `workcal.setTeam`) ; `migrations-frozen` (+ `workcal.0001_init`) ; `DUE_METHODS`, écrans `projectfile.*` de `f1a-sans-migration`, `t12-echeances-ecrans-sources`, balayages `*-sans-effet` : non touchés (aucun écran, aucun nombre). `HISTORY_KINDS` (`core.ts:59`, hors attribution) : voir Demande 17.
  - 9. E2e partant du jour réel : aucun n'est touché (aucun appelant du domaine ni écran ; le calendrier n'est lu par aucun nombre).
  - 10. Fichiers communs : T12c et sa correction D-132 (5) sont intégrés (D-134, D-141) ; passages accordés par ORCH le 2026-11-04.
- 2026-11-04, CAL-b, étape 1 : essais rouges d'abord, constatés : `cal-feries` + `cal-resolution` (8 essais en échec, modules absents) puis intégration `cal-workcal-{api,droits,portees}` (« Opération inconnue : workcal.* », module absent). Quelques attendus écrits à la main étaient faux (mon compte de jours : 4 et non 3 pour mar-mer-ven-lun, et mer-jeu-ven-lun) : corrigés dans l'essai, code inchangé.
- 2026-11-04, CAL-b, étape 2 :
  - domaine : `workdays.ts` (demi-journées `DayPart`, rythme de deux semaines ancré sur un lundi, intervalles « travaillés quand même », fériés fournis par rappel `holidays(year)`, `workParts`, `workWeight`, `workWeightBetween`) ; `public-holidays.ts` (`frenchHolidays`, `holidayDates`, `HOLIDAY_KEYS`, **`HOLIDAYS_ARE_HYPOTHESIS = true`**, liste [H]) ; `workcal-resolve.ts` (`calendarFor`, règle des noms PD-5, `originOf`, `normalizeRhythm`) ;
  - contrat `workcal.get` et `workcal.setTeam` ; module `workcal` (migration `workcal.0001_init`, quatre tables de portée espace, lecteur `read.ts`, service, index) ; catalogue (`workcal.get` toujours permise, `workcal.setTeam` administration) ; `RECOVERY_FIELDS` ; `EXCEPTIONS` de F3B ; Journal (`workcal.team_set`, dates comprises) ; crochet d'écran `src/renderer/api/workcal.ts` ; `docs/CONTRACTS.md` (une ligne).
  - choix de la session (réversibles) : identifiants de ligne **déterministes** tirés de la date (pas d'`newEntityId()`), pour que le rejeu d'un état absolu sur un poste dont l'état diffère ne diverge pas ; pas de date de création (qui et quand : Journal) ; événement de genre `workspace` (Demande 17) ; état de départ = ligne d'équipe absente (`source: 'default'`) ; rythme non daté (pas de `starts_on` : « rythme daté » relève de CAL-c, seconde migration additive possible).
- 2026-11-04, CAL-b, étape 3, preuve : voir « Limites du lot CAL-b » (commandes et résultats exacts).

2026-11-04 — **Lot CAL-b intégré par ORCH (D-149)** : fusion sans conflit ; à l'intégration, liste des fériés confirmée par le propriétaire (D-143) : `HOLIDAYS_ARE_HYPOTHESIS = false`, `holidaysConfirmed: true`, essais `cal-feries` et `cal-workcal-api` ajustés (91 essais `cal-*` verts) ; produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix` ; une erreur `ECONNRESET` non rattrapée dans `sync-flux`, sans lien, absente au rejeu seul : 8/8) ; **e2e complet 457 réussis, 0 échec**. Demande 17 (genre `workcal_team`) confiée à CAL-c ; Demande 19 : mécanisme « chacun écrit les siens » décidé (D-150, section ci-dessous).

2026-11-04 — **Accord d'ORCH avant lancement du lot CAL-c** (D-150) : décisions d'ORCH ci-dessus ; annonces P-6 écrites (COORD, K, SAV, U, S). SM-04 tient la file `core/**` (méthodes) ; SM-05 et SM-03B intégrés ou en intégration ; MAJ-DEPENDANCES-SECURITE change `package.json` : ne touche pas ces fichiers. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée du lot CAL-c, ou si une décision manque réellement. Leçons : e2e COMPLET ; `decisionFor`/`callFor` (D-121) ; aucune lecture ajoutée au tableau de bord ; aucune date personnelle dans un événement sans projet ; essais de fuite un chemin par essai ; pousse souvent.

- 2026-11-04, **CAL-c** (session `claude/cal-c-personnes`), départ sur la tête `22729e120887fce48c635d262186bedaa143ffd8` de `origin/claude/scr-integration` (la branche `claude/cal-c-personnes` existait déjà sur ce SHA, arbre propre ; la branche locale `claude/scr-integration` était en retard sur `b5f282f`, la tête distante a servi). Étape 0, un point par ligne :
  - 1. `git fetch` fait ; `git rev-parse HEAD` = `22729e12` (D-150 au sommet, CAL-b intégré D-149).
  - 2. Registre : ligne du chantier (actif, CAL-c lancé D-150) et fonction `CAL.jours-personnes` (`:655`, prévu) présentes.
  - 3. D-132 (1) et (2), D-136 (Q1, Q2, Q6, Q8), D-142 et D-150 relus : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
  - 5. Branches non intégrées (P-8) : `git grep -il 'workcal_person|workcal.setPerson|mes jours de travail'` sur les 382 branches distantes (src et docs) : seules `cal-b-contrat` et `orchestration-base` (CAL-b intégré) et des copies de cette fiche ; aucune écriture de jours de personnes, aucune personne à compte dupliquée.
  - 6. Liste fermée : celle de « Fichiers attribués » (CAL-c) ; les fichiers touchés **hors liste par nécessité** sont inscrits à la Demande 20 (aucun autre).
  - 7. Annonces P-6 lues : K (`K-collaboration.md:12851`, `catalog.ts` lignes `workcal.*`), S (`S-guide.md:887`, un fichier du guide), SAV (`SAV-sauvegarde-export.md:865`, `audit.ts` et `anonymize.ts`), U (`U-ergonomie.md:1037`, `navigation.tsx` et `functions-help.tsx`). Pour `core.ts`, `recovery-fields.ts`, `action-labels.ts`, `f3b`, `tl2` et `migrations-frozen` : passages accordés par la fiche (Demande 17 et « Fichiers attribués »). **Aucune annonce pour `registry.ts`, `templates.ts`, `access.test.ts` et les essais de menu : Demande 20.**
  - 8. Listes énumérées à la main, valeurs d'avant : plafond des méthodes toujours permises `access.test.ts` 84 (`workcal.setPerson` en ajoute une : **85**, Demande 20) ; `RECOVERY_FIELDS` (+ `workcal.setPerson: none()`) ; `EXCEPTIONS` de `f3b-garde-inventaire` (+ `workcal.setPerson`) ; `migrations-frozen` (+ `workcal.0002_person_accounts_rhythms`) ; `HISTORY_KINDS` (+ `workcal_person`, `workcal_team`) ; rubriques du menu : 22 → 23 (`a1-menu-personne-seule`, `a1-menu-defaut`, `a1-menu-simple`) ; `DUE_METHODS`, écrans `projectfile.*` de `f1a-sans-migration`, `t12-echeances-ecrans-sources`, balayages `*-sans-effet` : non touchés.
  - 9. E2e partant du jour réel : aucun existant n'est touché (aucun nombre du produit ne change) ; les deux e2e neufs posent leurs dates autour du jour réel et ne dépendent ni du jour de la semaine ni d'un férié.
  - 10. Fichiers communs : T12c et sa correction sont intégrés (D-134, D-141) ; CAL-b est intégré ; aucun chantier actif n'écrit `catalog.ts`, `recovery-fields.ts`, `f3b`, `migrations-frozen` à cette tête (relevé par `check-overlaps`).
- 2026-11-04, CAL-c, étape 1 : essais rouges d'abord, constatés : `npx vitest run tests/integration/cal-personnes-api.test.ts tests/integration/cal-personnes-fuites.test.ts` : **16 essais en échec** (« Opération inconnue : workcal.setPerson »), commités (`ffb6796`). Les essais d'écran (`tests/unit-web/cal-personnes-ecrans.test.ts`) et les deux e2e ont été écrits **après** l'écran, sans rouge constaté (limite).
- 2026-11-04, CAL-c, étape 2 :
  - serveur : migration `workcal.0002_person_accounts_rhythms` (colonne `account`, index d'unicité du nom limité aux personnes sans compte, table `workcal_person_rhythms`) ; `workcal.setPerson` (valeurs absolues, ids déterministes : `a:<compte>` ou empreinte du nom) et `workcal.people` (lecture de toutes les personnes, catalogue : lecture sur l'espace) ; `workcal.get` rend les personnes **que le compte lit** et `self` ; droit « chacun écrit les siens » appliqué **par le service** (`checkServiceWrite` à blanc, sans trace, pour l'auteur réel y compris au rejeu), vrai refus inscrit (poste seul, sans date) ; événements `workcal.person_set` (genre `workcal_person`, sans projet, `changes: []`, aucune date) et `workcal.team_set` passé au genre `workcal_team` (Demande 17 faite) ; liste d'anonymisation (`workcal_people.name`, `removed_by`) ;
  - domaine : `calendarFor(nom, calendriers, { asOf })` et `personRhythmAt` (rythme daté : le passé garde l'ancien, limite écrite) ;
  - écran : rubrique « Mes jours de travail » (`features/workdays/`), vue de l'Administrateur (sélecteur de personne : comptes, personnes sans compte, « Une autre personne sans compte… »), crochet unique étendu (`savePersonDays`, `personDecision`), droit lu puis `callFor` (D-121) ; guide `13-comptes-equipe.md` (section « Jours de travail de chaque personne »).
- 2026-11-04, CAL-c, étape 3, preuve : voir « Limites du lot CAL-c » (commandes et résultats exacts).

2026-11-05 — **Lot CAL-c intégré par ORCH (D-157)**, après sa relance 1 (D-156), avec SM-06, SM-08, SM-37 et DOC-STATUS. Relecture adverse du groupe : trois défauts confirmés sur CAL-c, **corrigés par ORCH à l'intégration** (essais rouges constatés puis verts : `tests/integration/cal-c-integration.test.ts`, `tests/e2e/cal-c-integration.spec.ts`) : (1) export anonymisé — une personne sans compte « paul » à côté du compte « Paul » recevait le pseudonyme du compte par une correspondance en minuscules, son nom restant en clair (`backup/anonymize.ts` : rapprochement par forme exacte seulement, pseudonyme propre ; identifiant `n:` = pseudonyme appliqué au nom exact) ; (2) espace individuel : une seconde ligne « par nom » au nom d'un compte pouvait être créée, masquée ensuite (`workcal/service.ts` : seule la création est refusée, en individuel comme en équipe, D-156 (b) ; l'écran le dit avant l'appel) ; (3) fausse alerte « Des modifications ne sont pas enregistrées » après un enregistrement sans changement (`MyWorkDaysPage.tsx` : le brouillon repart de l'état rendu). Demandes 20 et 22 ratifiées (ligne de `docs/CONTRACTS.md` écrite) ; 21 avant CAL-g ; 23 (b) gardée comme limite prudente ; **24 à faire** (file `access/service.ts` libérée par SM-08). Preuve sur le produit assemblé : vitest 13 021 réussis (1 échec connu `formats-matrix`), e2e 461 réussis, 6 ignorés, 0 échec. Prochain lot : CAL-d.

- 2026-11-05, **CAL-d** (session `claude/cal-d-echeances`), départ sur la tête `8aa0e9c25d11c524e2ff85683a9eb4b0df7ac67e` de `claude/scr-integration` (branche déjà sur ce SHA, arbre propre). Étape 0, un point par ligne :
  - 1. `git fetch --all --prune` fait ; `git rev-parse HEAD` = `8aa0e9c2` (D-158 au sommet, CAL-c intégré D-157). `npm ci --ignore-scripts` et `ensure-electron` faits (node_modules absent au départ).
  - 2. Registre : ligne du chantier (actif, CAL-d lancé D-158) et fonction `CAL.echeances-jours` (`:662`, actif) présentes.
  - 3. D-132 (1), D-136 (Q1, Q3, Q7, Q8), « Décisions d'ORCH avant CAL-d » (D-158 : PD-2 ratifiée, PD-3 N = 1 gardé, PD-4) relus : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
  - 5. Branches non intégrées (P-8) : `git grep -il 'workcal|workdays'` sur les 389 branches distantes (`src`) : seules `cal-a` à `cal-c`, `orchestration-base`, `scr-integration` et des copies de la fiche ; aucun calendrier d'échéance dupliqué.
  - 6. Liste fermée : celle de « Fichiers attribués » (CAL-d). Hors liste, aucun fichier touché sans Demande (voir les Demandes 25 et suivantes).
  - 7. Annonces P-6 : accordées par ORCH au lancement (D-158) pour les fichiers T12 listés, `check-boundaries.mjs`, le guide.
  - 8. Listes énumérées à la main, valeurs d'avant : `DUE_METHODS` (aucun essai ne l'énumère ; `workcal.get` s'ajoute) ; `t12-echeances-ecrans-sources` (relit les sources : rejoué) ; plafond des méthodes toujours permises (`access.test.ts` 85, inchangé : aucune méthode neuve) ; `RECOVERY_FIELDS`, `EXCEPTIONS` de `f3b-garde-inventaire`, `migrations-frozen` (aucune table ni méthode neuve) ; balayages `*-sans-effet` (rejoués) ; rubriques du menu (23, inchangé : l'écran de l'équipe est une section de la rubrique existante « Mes jours de travail », pas une rubrique neuve).
  - 9. E2e partant du jour réel : `t12-echeances.spec.ts:15` et `t12-echeances-comptes.spec.ts:16` (`new Date()`) ; relus et adaptés plus bas.
  - 10. Fichiers communs : T12c, sa correction D-132 (5) et CAL-b/CAL-c sont intégrés ; aucun chantier actif n'écrit `check-boundaries.mjs` à cette tête (relevé par `check-overlaps`).
- 2026-11-05, CAL-d, base verte avant modification : `npx vitest run t12-echeances corr-t12 cal-` : 27 fichiers, 254 essais passés, 1 attendu en échec (`it.fails`, Demande 24).
- 2026-11-05, CAL-d, étape 1, essais rouges constatés puis commités (`tests/unit/cal-echeances-jours.test.ts` : 10 en échec sur 12 ; `tests/integration/cal-echeances-serveur.test.ts` : 6 en échec sur 7, « Cette carte n'est pas concernée par cette règle ce jour-là »).
- 2026-11-05, CAL-d, étape 2 (code) ; **assertions de T12 rendues fausses par D-132 (1) et PD-2, relevées avant modification** :
  - `tests/unit/t12-echeances-domaine.test.ts:28-34` (« de demain à dans N jours… aujourd'hui et le passé ne sont pas "dans N jours" ») : `dueMatches(IN(3), '2026-03-10', TODAY)` attendait `false` ; avec le compte de D-132 (1) le jour d'échéance compte 1 et la règle agit (PD-3), donc `true` ; le passé (`2026-03-09`) agit si la règle existait avant l'échéance (PD-2) ; sans calendrier, `dueIn` n'agit pas (PD-4).
  - `:35-40` (« N = 1 : seulement demain ; N = 30… ») : « demain » compté en jours civils ; en jours de travail, N = 1 agit le jour d'échéance travaillé, et les seuils se lisent en jours de travail (30 jours de travail ≈ 6 semaines).
  - `:62-65` (« carte sans échéance… ne correspond jamais ») : assertion restée vraie ; le calendrier est passé pour qu'elle reste significative pour `dueIn`.
  - `:54-56` (« le jour de la semaine n'y change rien ») : faux par construction, le jour de la semaine compte désormais ; remplacé par l'essai des sept jours dans `cal-echeances-jours.test.ts` et par le calendrier explicite.
  - `tests/integration/t12-echeances-api.test.ts:30` (3 cartes) et `:36-43` (liste des exécutions, des marques, des lignes du Journal) : la carte à échéance du jour est désormais aussi concernée par « dans 3 jours ou moins » (compte 1) : 4 cartes, 4 exécutions, 4 marques. `:267` (claim `in2` le 9 mars pour le 10) : relevé, passe toujours (lundi 9 et mardi 10 = 2 jours de travail).
  - `tests/unit/t12-echeances-domaine.test.ts:146-147` (phrases de la règle) : attendait « dans 3 jours ou moins » ; la phrase dit désormais « dans 3 jours de travail ou moins » (fiche, étape 2).
  - `tests/integration/t12-echeances-sans-effet.test.ts` : relevé (échec d'abord, tant que l'écran n'avait pas de calendrier), vert une fois l'écran câblé, aucune assertion modifiée.

- 2026-11-05, CAL-d, étape 2 (suite) : `dueMatches(t, due, today, { cal, ruleFrom })` (`automation-rules.ts`) ; `rule.claimFired` lit `readCalendarOf(db, responsable, { asOf })` (`workcal/read.ts`, exception nominative dans `check-boundaries.mjs`) et `created_at` de la règle ; écran : `planDue(..., calendarOf)`, `calendarOfDay`, lecture par le crochet `loadCalendarsFor` (`callFor`, D-121), phrase « Les règles « dans N jours » n'ont pas agi… » si les jours ne se lisent pas (PD-4) ; phrase de la règle « dans N jours de travail ou moins » ; section « Jours de travail de l'équipe » dans la rubrique existante (`WorkDaysPage.tsx`, `workdays-messages.ts`) ; guides 04 et 13. Constat : `T12-echeances-comptes.spec.ts` : aucune assertion fausse (règle « aujourd'hui » seule).
- 2026-11-05, CAL-d, étape 3, preuve : voir « Limites du lot CAL-d ».

- 2026-11-05, **CAL-e** (session `claude/cal-e-rappels`), départ sur la tête `35eda9521275131535f2013c0e44ac07163f985b` de `claude/scr-integration` (branche déjà sur ce SHA, arbre propre). Étape 0, un point par ligne :
  - 1. `git fetch --all --prune` fait ; tête citée ci-dessus. Dépendances installées (`npm ci`) : le conteneur n'en avait pas.
  - 2. Registre : ligne du chantier (CAL-e lancé D-162) et fonction `CAL.rappels-jours` (UC-15, UC-19) présentes.
  - 3. D-132 (1), D-136 Q1, Q3, Q4 (a), « Décisions d'ORCH avant CAL-e (D-162) » relus : aucune réponse ne manque.
  - 4. `check-overlaps --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement trouvé.
  - 5. Branches non intégrées : aucun calendrier concurrent ; le compte est celui de `workdays.ts` (`workdaysLeft`, `countWorkdays`) et la résolution `calendarFor` (CAL-b/c/d, intégrés).
  - 6. Liste fermée : celle du bloc « CAL-e » de « Fichiers attribués ». Hors liste, rien n'est touché sans Demande (voir la Demande 28 : phrase du centre `ReminderCenter.tsx`, constante `SETTINGS_NOTE` figée par `a4-rappels-centre.test.ts`).
  - 7. Annonce P-6 : le bloc « CAL-e » dit « annonces P-6 écrites » (ORCH, D-162) ; passages accordés sur les fichiers de A4/TL1B (clos) et communications.
  - 8. Listes énumérées à la main : ce lot ne change ni le catalogue des droits, ni `RECOVERY_FIELDS`, ni `EXCEPTIONS`/`BY_SERVICE` de `f3b-garde-inventaire`, ni `migrations-frozen`, ni `projectfile.*`, ni `DUE_METHODS`, ni aucun balayage `*-sans-effet` hors `computeReminders`/`computeBoardCardReminders` (leurs appels de test à deux ou trois paramètres restent valides : le calendrier est un 3e/4e paramètre facultatif).
  - 9. E2e au jour réel touchés : `a4-rappels.spec.ts` (`:41-42` retard −3 et +2, `:194-195` jalon +1 et réunion du jour), `tl1b-rappels-cartes.spec.ts` (`:59-60`, `:70-71`, `:290`), `communications.spec.ts` (`:25`) ; ils posent un calendrier explicite (sept jours sur sept) avant de compter.
  - 10. Fichiers communs : ce lot n'écrit ni `contracts/api/index.ts`, ni `registry.ts`, ni `catalog.ts`, ni `recovery-fields.ts`, ni `action-labels.ts`, ni `check-boundaries.mjs`, ni `CONTRACTS.md`. Guide : un seul fichier, `docs/guide/04-projets-vues.md` (section « Rappels et notifications », une phrase).
- 2026-11-05, CAL-e, **choix de forme** (propositions réversibles, à ratifier par ORCH) : (a) le calendrier est un paramètre facultatif de `computeReminders` (3e), `computeBoardCardReminders` (4e) et `buildCommunicationContext` (`calendarOf`) ; absent = le départ (lundi à vendredi, fériés de métropole) ; `null` = jours du calendrier, dit à l'écran (jours de travail non lus) ; (b) `ReminderLine.days` reste l'écart en jours du calendrier (tri, essais existants) ; le compte en jours de travail est dans `ReminderLine.work` ; (c) horizons : une échéance est « proche » jusqu'à `SOON_DAYS` jours de travail **après** aujourd'hui (la fenêtre garde sa taille d'avant), « Me prévenir » de même, une réunion jusqu'au prochain jour de travail ; l'étiquette « dans N jours de travail » montre le compte de D-132 (1), jours de départ et d'échéance compris, donc N peut valoir `SOON_DAYS + 1` ; (d) « demain » = le jour civil suivant s'il est travaillé ; si le prochain jour de travail est plus loin : « au prochain jour de travail » ; échéance un jour non travaillé : « tombe un jour non travaillé ».
- 2026-11-05, CAL-e, étape 1, essais rouges constatés puis commités : `tests/unit/cal-rappels-jours.test.ts` (23 en échec sur 28 avant le code).

- 2026-11-05, CAL-e, étape 2 (code : `compute.ts`, `board-cards.ts`, `reminders-model.ts`, `context.ts`) ; **assertions existantes rendues fausses, relevées avant modification** (constatées en échec après le code, à la date du jour du poste figée de chaque essai ; le calendrier de départ lundi-vendredi s'applique quand l'essai n'en donne pas) :
  - `tests/unit/a4-rappels-calcul.test.ts:77` (« horizon de 3 jours, aujourd'hui compris », 28 octobre 2026, échéances +0, +1, +3, +4, +10 jours civils, attendu : les trois premières) : le samedi 31 et le dimanche 1er novembre ne comptent pas, le dimanche est donc aussi proche (4 lignes) ; l'horizon est de 3 jours de travail après aujourd'hui (réécrit avec des échéances lundi-vendredi : mercredi 28, jeudi 29, lundi 2 novembre dedans, mardi 3 dehors).
  - `a4-rappels-calcul.test.ts:85` (« passe la fin de mois et d'année », 30 décembre 2026, +3 et +4 jours civils) : le samedi 2 et le dimanche 3 janvier suivent le jeudi 31 sans jour de travail entre eux (le 1er janvier est férié) : les deux sont proches ; réécrit avec le mardi 5 janvier (3 jours de travail après aujourd'hui) dedans et le mercredi 6 dehors.
  - `a4-rappels-calcul.test.ts:111` (sortie de phase à +4 jours civils attendue hors des rappels) : le dimanche 1er novembre est à 2 jours de travail ; réécrit avec le mercredi 4 novembre (5 jours de travail).
  - `tests/unit/tl1b-calcul.test.ts:128-148` (« délai %i : le dernier jour est inclus, le suivant exclu », 30 octobre 2026 vendredi, +lead et +lead+1 jours civils), la table « fin de mois, fin d'année et 29 février 2028 » (`:150-ss`) et `:157-160` (« délai hors liste… ramené à 3 », Nov 2 et 3) : « Me prévenir » compte des jours de travail ; une carte un jour non travaillé tombe sans jour de travail entre elle et aujourd'hui (le samedi 31 est « proche » le vendredi 30 même avec « le jour même », car l'application ne s'ouvre peut-être pas avant) ; les attendus sont réécrits d'après le calendrier posé (tableau écrit à la main : 30 octobre + 0 → 30 octobre, + 1 → 2 novembre, + 3 → 4 novembre, + 7 → 10 novembre ; le 11 novembre est férié) ; les cas de 2028-02-27 et 2028-02-28 avec « 1 jour avant » restent vrais.
  - `tl1b-calcul.test.ts:243-249` et `tests/unit-web/tl1b-chargement.test.ts:68-77` (« ne garde que la date de la carte… pas les autres champs ») : la carte garde aussi le nom du responsable (champ du rôle « responsable »), seul ajout, pour compter avec ses jours de travail (Q1) ; description et autres champs restent retirés (`SECRET` absent) ; le nom n'est pas affiché par les rappels, et le compte lit déjà ce champ dans `items.list`.
  - `tl1b-chargement.test.ts:137` (« Me prévenir » : carte du 4 novembre, délai 3 → 0 carte) : le 4 novembre est à 3 jours de travail de vendredi 30 octobre, donc proche ; réécrit avec le 5 novembre (4 jours de travail : dehors à 3, dedans à 7).
  - `tests/unit/communications.test.ts:44-46` et `:97` (« 24 jours de retard », « 1 jour de retard », 25 octobre 2026 = dimanche) : « jours de retard » devient « jours de travail de retard » : 24 → 16 (A-3, du 1er octobre), 1 → aucun nombre (A-2, échéance le samedi 24, aucun jour travaillé depuis), A-1 : 10.
  - Restent vrais, sans modification : `a4-rappels-calcul.test.ts` (retards, jalons à +2/+30, réunions, décisions, ordre), `tl1b-calcul.test.ts` (en retard par dates, types retenus), `t7-rappels-cases-calcul.test.ts`, `tests/integration/communications.test.ts`, `tests/unit-web/a4-rappels-centre.test.ts`.

- 2026-11-05, CAL-e, étape 2 (suite) : le chargeur (`reminders/data.ts`) lit les jours de travail **une fois** par le crochet unique (`loadCalendarsFor(rights.account)`, compte décidé, D-121), fabrique le calendrier par personne avec `calendarOfDay` (CAL-d, réutilisé) et le passe à `computeReminders` ; il le fait voyager dans chaque `BoardCardProject.calendarOf`, si bien que le centre (`ReminderCenter.tsx`, qui appelle `computeBoardCardReminders` sans calendrier) et la notification (`board-reminder.ts`) comptent pareil sans toucher à ces écrans ; lecture impossible : `skipped.workdaysUnread` (« les nombres de jours restent comptés en jours du calendrier ») et les lignes gardent leurs jours du calendrier. Communications : `useCommunicationContext` lit le droit (`decisionFor('workcal.get')`) puis les jours (`loadCalendarsFor`) ; pendant la lecture, le départ ; lecture refusée : jours du calendrier. Aucune lecture n'est ajoutée au tableau de bord (`computeCockpit` inchangé : « en retard » et les décisions ne bougent pas).
- 2026-11-05, CAL-e, **assertions de CAL-c/CAL-d rendues fausses par la phrase de transition (D-162), relevées avant modification** : `tests/unit-web/cal-jours-equipe-ecran.test.ts:35` et `tests/e2e/cal-jours-equipe.spec.ts:49` (phrase « Les règles d'échéance du tableau comptent ces jours ; les autres nombres suivront. ») : la phrase devient « Les règles d'échéance du tableau, les rappels et les messages comptent ces jours ; les autres nombres suivront. » (les rappels s'ajoutent, D-162) ; `tests/e2e/cal-jours-personne.spec.ts:38` (sous-chaîne « seules les règles d'échéance du tableau comptent ces jours ») reste vraie, la phrase de « Mes jours de travail » continue par « , avec les rappels du projet, les rappels du tableau et les messages ».

- 2026-11-05, CAL-e, **e2e au jour réel : assertions rendues fausses, relevées avant modification** (chaque espace pose d'abord un calendrier explicite : sept jours sur sept, aucun jour fermé, tous les fériés de métropole retirés pour l'année précédente, courante et suivante ; l'attendu est écrit d'après ce calendrier) :
  - `tests/e2e/a4-rappels.spec.ts:79` et `:171` (« en retard de 3 jours ») → « en retard de 3 jours de travail » ; `:173` (« de 4 jours », après minuit simulé) → « 4 jours de travail » ; `:81` (« dans 2 jours », échéance à J+2) → « dans 3 jours de travail » (aujourd'hui, J+1 et J+2 : le compte de D-132 (1) compte les deux bornes) ; `:174` et `:201` (« demain ») restent vrais (J+1 est le lendemain civil, travaillé) ; `:203` (« aujourd'hui ») reste vrai.
  - `tests/e2e/tl1b-rappels-cartes.spec.ts:95` (« en retard de 4 jours ») → « 4 jours de travail » ; `:97` (« dans 2 jours ») → « dans 3 jours de travail » ; `:492` et `:494` (« 4 jours », « 5 jours », minuit simulé) → « 4 jours de travail », « 5 jours de travail » ; `:495` (« demain ») reste vrai ; « Me prévenir » (`:145-155`) reste vrai (J+2 : à 2 jours de travail après aujourd'hui, hors de « 1 jour avant », dedans à 3 et à 7 ; J+30 dehors).
  - `tests/e2e/communications.spec.ts:65` et `:77` (« 3 jours de retard ») → « 3 jours de travail de retard » ; `:67` (« 1 jour de retard ») → « 1 jour de travail de retard ».

2026-11-05 — **Lot CAL-d intégré par ORCH (D-160)**, avec SM-07 et la relance 1 de SM-09. Relecture adverse : quatre défauts confirmés, **corrigés par ORCH** (essais rouges d'abord : `tests/integration/cal-d-integration.test.ts`, `tests/unit-web/t12-echeances-textes.test.ts`) — (1) une carte à échéance après 2999 (faute de frappe sur l'année) arrêtait sans rien dire tout le tour des règles d'échéance (`dueMatches` : échéance hors plage = loin ; `planDue` saute une carte qu'il ne sait pas juger) ; (2) PD-2 comparait le jour UTC de création au jour local (`ruleDayOf`) ; (3) **Demande 25 faite** : `RuleRecord.createdAt` (contrat ; une seule horloge à la création, `atInstant`, pour que la date soit la même sur tous les postes), l'écran applique PD-2 comme le serveur ; (4) la conséquence de PD-2 est dite dans l'aide des règles et **la Demande 27 est faite** (la note de l'éditeur dit le compte en jours de travail). **Demande 26 ratifiée.** Preuve sur le produit assemblé : vitest complet en 10 tranches : 13 125 réussis, 2 échecs — `formats-matrix` (connu, lecteur ODB absent) et `t12-regles-deux-postes` (date de création exposée, corrigée ensuite : un seul instant à la création) ; essais des règles, automatisations, jours de travail, SM-06 et SM-07 rejoués sur le code final : 839 réussis ; build ; e2e en 12 tranches : 473 réussis, 6 ignorés, 1 échec de charge (`t12-echeances`, mesure de hauteur, 2 sur 2 rejoué seul). Prochains lots : Demande 21 (rythme à périodes) avant CAL-g ; CAL-e (rappels et messages).

2026-11-05 — **Lot CAL-e intégré par ORCH (D-163)**, seul (SM-10, livré en même temps, repart en relance 1). Relecture adverse (un relecteur par dimension, deux sceptiques par constat) : un défaut confirmé sur le guide (guide 04, règles d'échéance, disait encore les rappels en jours du calendrier : corrigé) ; quatre constats partagés, repris par ORCH : la phrase « comptés en jours de travail » du centre de rappels n'est plus affichée quand le compte ne lit pas les jours (la phrase des lectures manquantes dit alors « jours du calendrier » ; `tests/unit-web/cal-e-integration.test.ts`, rouge puis vert) ; borne exacte de la sortie de phase en jours de travail (`a4-rappels-calcul`) ; repli en jours du calendrier des messages de nouveau essayé (`communications.test`, `calendarOf: null`) ; e2e `communications` à J−6, qui distingue sept jours sur sept du calendrier de départ quel que soit le jour. L'essai `cal-rappels-jours` (unitaire) passe dans `tests/unit-web` (il importe un module d'écran). **Demande 28 faite** (phrase du centre affichée, guide 13 à jour), **Demande 29 gardée en limite** (captures du guide non rejouées), **Demande 30 ratifiée** (`workcal.get` est une lecture). **Propositions de CAL-e ratifiées** (réversibles) : l'horizon « proche » garde sa taille d'avant (3 jours de travail après aujourd'hui ; l'étiquette peut dire 4, bornes comprises) ; une carte qui tombe un jour non travaillé est annoncée dès le dernier jour travaillé qui précède ; la carte du tableau garde le nom de son responsable. Preuve sur le produit assemblé : typecheck, frontières, chevauchements ; vitest en 10 tranches : 13 162 réussis, 1 échec connu (`formats-matrix`, lecteur ODB absent) ; build ; e2e en 12 tranches : 474 réussis, 6 ignorés, 1 échec (`t12-echeances`, ancien : la hauteur de la colonne était mesurée avant ou après la ligne « 2 commentaires » selon la vitesse du poste ; 3 échecs sur 6 sur la tête d'avant CAL-e ; assertion portée sur la position et la largeur des colonnes, 6 sur 6 rejoué seul). Prochains lots : CAL-f et CAL-r (Demande 21), D-164.

### Journal du lot CAL-f (session `claude/cal-f-gestes` ; n'écrire qu'ici)

- 2026-11-05, **CAL-f** (session `claude/cal-f-gestes`), départ sur la tête `9f100f021f6b5633015163aa944c9c3d22b43f30` de `claude/scr-integration` (branche créée à cette tête, arbre propre ; `npm ci --ignore-scripts` fait, node_modules absent au départ). Étape 0, un point par ligne :
  - 1. `git fetch --all --prune` fait ; tête citée ci-dessus.
  - 2. Registre : ligne `CAL-JOURS-DE-TRAVAIL` (actif) et fonction `CAL.gestes-jours` (UC-16, UC-15, branche `claude/cal-f-gestes`, actif) présentes.
  - 3. D-132 (1), D-136 Q1, Q3, Q4 (a), « Décisions d'ORCH avant CAL-f et CAL-r » (D-164) relus : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
  - 5. Branches non intégrées (P-8) : `git grep addWorkdays` sur les branches distantes : seules les branches `cal-*`, `sm-*` et la base d'orchestration ; aucun calendrier ni « N jours ouvrés » concurrent. Les deux nombres qui écrivent une date sont `dueFromToday` (`automation-steps.ts`) et `dueOfOccurrence` (`automation-repeat.ts`), les seuls.
  - 6. Liste fermée : celle du bloc « CAL-f » de « Fichiers attribués ». Hors liste : rien n'est touché sans Demande (voir les Demandes F).
  - 7. Annonces P-6 : le bloc dit « annonces P-6 écrites » (ORCH, D-164).
  - 8. Listes énumérées à la main : ce lot ne change ni le catalogue des droits, ni `RECOVERY_FIELDS`, ni `EXCEPTIONS`/`BY_SERVICE` de `f3b-garde-inventaire`, ni `migrations-frozen`, ni `projectfile.*`, ni `DUE_METHODS` (aucune méthode ni table neuve : le serveur est inchangé) ; `t11-balayage` (`SCANNED` : `automation-steps.ts`, `automation-repeat.ts`, `automation-open.ts`, `automation-repeat-messages.ts`, `use-open-repeats.ts` ; liste des méthodes appelées par `automation-run.ts` et `automation-undo.ts`, 19 méthodes) : à rejouer, `automation-run.ts` n'appelle aucune méthode neuve ; `t12-echeances-ecrans-sources` : à rejouer ; rubriques du menu : inchangées.
  - 9. E2e partant du jour réel : `t11-boutons.spec.ts`, `t11-repetition.spec.ts`, `t11-echeance.spec.ts` (jour réel, `new Date()`) : aucun n'affirme une date calculée par un nombre de jours (`t11-boutons` dit « aucune échéance n'est posée » ; `t11-echeance` n'affirme que ce qui est vrai quel que soit le jour) ; relevés à nouveau après le code. Un e2e neuf, `cal-gestes-jours.spec.ts`, pose un calendrier explicite autour du jour réel.
  - 10. Fichiers communs : ce lot n'écrit ni `contracts/api/index.ts`, ni `registry.ts`, ni `catalog.ts`, ni `recovery-fields.ts`, ni `action-labels.ts`, ni `check-boundaries.mjs`, ni `CONTRACTS.md`. Guide : `04-projets-vues.md` et `13-comptes-equipe.md` (phrases seulement).
- 2026-11-05, CAL-f, **choix de forme** (propositions réversibles, à ratifier par ORCH) : (a) `DueDaysOf = (qui) => { ok, calendar, origin } | { ok: false, why }` est un champ **facultatif** de `PlanState` et de `ButtonContext` (`dueDays`) ; son absence vaut « jours non lus » ; (b) le choix des jours (`dueDaysFrom`) et leur lecture (`loadDueDays`, `decisionFor('workcal.get')` puis `loadCalendarsFor` du crochet, `decisionFor('workcal.people')`) sont dans `use-automations.ts`, lus aussi par `use-open-repeats.ts` ; (c) compte limité : ses propres jours (ligne à son compte, ou son nom) et ceux de l'équipe ; la carte d'une autre personne : échéance non posée ; (d) le résultat du bouton a un champ facultatif `notes`, la carte créée à l'ouverture un champ facultatif `dueDays` ; (e) même pour N = 0, jours non lus = échéance non posée (la fiche ne distingue pas).
- 2026-11-05, CAL-f, étape 1, **essais rouges constatés puis commités** : `tests/unit/cal-gestes-jours.test.ts` et `tests/unit-web/cal-gestes-ecrans.test.ts` (29 en échec sur 31) ; `tests/integration/cal-gestes-repetitions.test.ts` (10 en échec sur 11 : l'essai de non-régression de la cadence est vert avant le code, comme attendu).
- 2026-11-05, CAL-f, **assertions existantes rendues fausses, relevées AVANT modification** (compte de jours de travail, jours non lus = échéance non posée, mots) : `tests/unit/t11-gestes.test.ts:102` (« a pour échéance le 2026-03-17 ») et `:110-112` (+30 jours, fin de mois et année bissextile) — la ligne dit désormais l'origine des jours entre parenthèses et compte des jours de travail ; `tests/unit/t11-repetition.test.ts:100-102` (`dueOfOccurrence` rend une issue `{ due, origin, nonWorkday }` ou `{ due: null, why }`, plus une date nue) ; `tests/unit-web/t11-repetition-ecrans.test.ts:47` (« 3 jours après » → « 3 jours de travail après ») ; `tests/unit-web/cal-jours-equipe-ecran.test.ts:35` et `tests/e2e/cal-jours-equipe.spec.ts:49` (phrase de transition, les boutons d'échéance s'ajoutent) ; les essais d'intégration de T11 qui posent une échéance (`t11-execution`, `t11-repetition-api`, `t11-exec-montage`) sont relevés après le code (passer un calendrier, ou attendre l'échéance non posée).

- 2026-11-05, CAL-f, **preuve sur le build final** : `typecheck` (web : 0 erreur ; node : seules les erreurs DOM préexistantes des e2e), `lint:boundaries` conforme, `lint:overlaps` aucun chevauchement ; vitest en tranches : unit 14 échecs / 5 058 réussis (`formats-matrix`, `formats-pieces`, `one-wasm-component` ×10, `one-wasm-parity` ×2 : lecteur OneNote/ODB absent), unit-web 2 139 réussis, intégration 5 échecs / 5 915 réussis (`documents-one` ×4, `formats-pieces` ×1 : même famille) ; `a4-rappels-notification` a échoué une fois au chargement sous charge, vert seul ; `node scripts/build.mjs` ; e2e T11, `cal-*` et `cal-gestes-jours` verts ; **e2e complet : 475 réussis, 6 ignorés, 2 échecs** — `documents-one.spec.ts:18` (famille OneNote) et `imports-access.spec.ts:25` (composant Access non préparé, JDK 21 absent ; rejoué seul : même refus), aucun dû à ce lot. Vitest complet lancé d'un bloc : arrêté au temps limite, rejoué en tranches.
- 2026-11-05, **CAL-f, relance 1** (session `claude/cal-f-gestes`, D-166), fusion de `origin/claude/scr-integration` faite au départ (merge ; elle ne portait que de la documentation, CAL-r n'y était pas encore) et refaite avant de livrer. `npm ci --ignore-scripts` refait (node_modules absent). Commentaire de `dueDaysFrom` corrigé (« chaque jour compté prend le rythme en vigueur ce jour-là, CAL-r ») ; phrase des Limites retirée.
- 2026-11-05, CAL-f relance 1, **essais rouges constatés puis commités avant le correctif** (`3e1f7a2`, `c08b0a9`) : unitaire 8 en échec (constats 2, 3, 4), écran 3 (constat 1 : `createdDetails` et `missedLinesOf` absentes), intégration 7 sur le vrai module (« Tableau libre » bouton de colonne, bouton de carte « déjà au », carte neuve ; type sans échéance ×2 ; raison perdue ; type sans responsable). Deux essais (type sans échéance) étaient d'abord rouges pour une mauvaise raison (la méthode d'essai sans rôle ne se publiait pas : la vue calendrier exige un rôle date ou échéance) : corrigés, puis **rouge réel constaté sur le code d'avant** (l'aperçu annonçait « a pour échéance »).
- 2026-11-05, CAL-f relance 1, **points (a) et (b) : essais ajoutés, déjà verts** (le comportement était juste, il n'était pas essayé) : (a) `[{ responsable : Paul }, { échéance : 2 }]` sur une carte sans responsable, Paul absent le 19 → `echeance` 2026-11-23 (l'équipe aurait donné le 20), note « Échéance comptée avec les jours de Paul. », et variante carte neuve au nom de Paul, contre le vrai module ; (b) `loadDueDays` avec un client simulé : `workcal.people` « non » → refus pour « Paul » (le compte limité ne reçoit que sa ligne), « oui » → jours de Paul, lecture en échec ou `workcal.get` « non » → jours non lus, jamais d'exception.
- 2026-11-05, CAL-f relance 1, **correctifs** (`cefc72f`) : constat 1, `createdDetails(created)` (lignes `dueSaid` puis `incomplete`) employée par `linesOf` ET par `missedLinesOf` (« Créer aussi les cartes manquées ») ; constat 2 (D-166), le bouton lit l'échéance par `dueKeyOf` (`planCard`, `applyStep`, modèles), sur « Tableau libre » il écrit la date, la carte neuve aussi ; type sans l'un ni l'autre : `PlanCard.hasDue` et `templates[].hasDue` (facultatifs), l'aperçu dit « échéance non posée : ce type de carte n'a pas d'échéance » (ligne de la carte neuve : « son échéance n'est pas posée : … ») et `applyStep` le dit en note ; constat 3, `planButtonRun` joint par « ; » toutes les raisons des gestes sans effet (aperçu « pas touchées » et « Rien à faire : … » après l'appui) ; constat 4, `PlanCard.hasAssignee` et `templates[].hasAssignee` (facultatifs) : sans rôle « responsable », l'étape est un saut dit (« responsable : ce type de carte n'en a pas »), ne change pas la personne dont on compte les jours, et `applyStep` écrit la note « responsable non posé ».
- 2026-11-05, CAL-f relance 1, **assertion existante rendue fausse, relevée** : `tests/unit/t11-gestes.test.ts:108` (carte C-6 : la raison était « déplacer : déjà dans « En cours » », elle est désormais « … ; échéance : déjà au 2026-03-19 », toutes les raisons étant jointes).
- 2026-11-05, CAL-f relance 1, **preuve sur le build final** (tête `2eb57a3` + ce commit) : `typecheck` web 0 erreur, node 0 erreur ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; vitest unit + unit-web : 15 échecs / 7 211 réussis avant la correction de `t11-gestes:108`, puis 14 échecs connus (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2 : lecteur OneNote/ODB absent) ; intégration : 5 échecs / 5 924 réussis (`documents-one` ×4, `formats-pieces` ×1, même famille) ; `node scripts/build.mjs` ; **e2e complet** `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : 475 réussis, 6 ignorés, 2 échecs (`documents-one.spec.ts:18` famille OneNote, `imports-access.spec.ts:25` composant Access non préparé, JDK absent), T11 et `cal-*` tous verts ; aucun rejeu nécessaire. `origin/claude/scr-integration` refusionnée avant livraison : rien de neuf (CAL-r pas encore intégré à cette heure) ; les commentaires et Limites parlent déjà du rythme de CAL-r.
- 2026-11-05, CAL-f relance 1, **refusion finale** : `origin/claude/scr-integration` fusionnée juste avant de livrer, **CAL-r y était arrivé** (workdays, workcal-resolve, lecture serveur). Rejoué sur cette tête : `typecheck` 0 erreur, `lint:boundaries` conforme, `lint:overlaps` aucun chevauchement, 547 essais ciblés verts (`cal-*`, `t11*` unitaires, écran, intégration), `node scripts/build.mjs`, **e2e complet : 475 réussis, 6 ignorés, 2 échecs** (`documents-one.spec.ts:18`, `imports-access.spec.ts:25`, mêmes causes de conteneur), aucun échec T11 ni `cal-*`. Le vitest complet n'a pas été rejoué en entier sur cette tête (rejoué avant la refusion, voir ci-dessus).

- 2026-11-08, **CAL-f, relance 2** (session `claude/cal-f-gestes`, D-169, ORCH en autonomie). Départ : la branche locale était en retard sur `origin/claude/cal-f-gestes` (relance 1) : fusion de `origin/claude/scr-integration` puis de la branche distante (merges, aucun conflit) ; `npm ci` refait (node_modules absent). Compte rendu `revue-2026-11-08-calf-relance1.md` lu en entier.
- 2026-11-08, CAL-f relance 2, **rouge constaté puis commité avant le correctif** (contre le vrai module) : constat 1 (« Annuler » sur `builtin.board` : `kept` = « l'échéance a été changée à la main depuis », date non remise), constat 2 ×2 (aperçu de la carte neuve : « jours de l'équipe » au lieu de Paul ; répétition : échéance 2026-11-18 « jours de l'équipe » au lieu du 2026-11-20 de Paul), point non contre-vérifié (pluriel) (`dueText(1)` : « 1 jours »). **Pas de rouge constaté par le code d'avant** pour les constats 6 et 7 (le comportement était juste, il n'était pas essayé) : leur preuve est la **mutation** : e2e des cartes manquées rouge avec la mutation A (`missedLinesOf` retirée) comme avec B (lecture `loadDueDays` retirée) ; essais de modèle rouges avec `assignee: null` (2 essais), `hasAssignee: true` (1), `hasDue: true` (1). Source remise intacte après chaque mutation. Une erreur de mon essai (attendu 2026-11-20 au lieu de 2026-11-23 pour Paul absent les 17 et 19) corrigée dans l'essai, pas dans le code.
- 2026-11-08, CAL-f relance 2, **correctifs** : 1) `automation-undo.ts` (passage D-169, seule la clé de l'échéance) : `dueKeyOf(type)` pour `due`, `roles.assignee` pour le responsable ; aucune méthode neuve. 2) `assigneeOf(ctx, item)` (personne lue sur la carte créée) employée par `createOccurrence` ; `templateAssignee` reprend la valeur par défaut du champ par `initialFieldValues`. 3) e2e `cal-gestes-jours.spec.ts` (3e essai, cartes manquées, calendrier explicite, échéances relues par `items.list`). 4) trois essais de `planState` dans `cal-gestes-repetitions.test.ts` (6 essais de la relance 2 en tout : 26 dans le fichier). 5) guide 04 (phrases du compte limité, répétition, boutons d'échéance). 6) fiche : phrase « (c) » déplacée sous « Limites du lot CAL-f » et corrigée, puce de CAL-e rendue (fin « (Demande 29). »), champs facultatifs complétés, nombres du journal corrigés (10 en échec sur 11, 20 essais = 11 + 9, `cal-jours-personne.spec.ts:38` retiré, « ci-dessus »). 7) `dueText` par `plural`, essai `dueText(1)`.
- 2026-11-08, CAL-f relance 2, **preuve sur le build final** (après `origin/claude/scr-integration` refusionnée) : `npm run typecheck` 0 erreur (programmes node et web) ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; vitest complet (`--maxWorkers=2`) : **19 échecs, 13 168 réussis, 147 ignorés**, tous de la famille connue du conteneur (`documents-one` 4, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-pieces` 1 + 1, `formats-matrix` 1) ; `node scripts/build.mjs` réussi ; e2e `cal-gestes-jours` (3 essais) verts ; **e2e COMPLET après le dernier correctif** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : **476 réussis, 6 ignorés, 2 échecs d'environnement** (`documents-one.spec.ts:18`, lecteur OneNote absent ; `imports-access.spec.ts:25`, composant Access non préparé) ; aucun échec de charge, donc aucun rejeu.
- 2026-11-08, ORCH (intégration, D-171) : ces quatre lignes, écrites d'abord sous « Demandes au coordinateur », sont rangées ici ; numéros alignés sur le compte rendu `docs/chantiers/controle/revue-2026-11-08-calf-relance1.md` et date corrigée (relecture adverse de l'intégration).

2026-11-08 — **Lot CAL-f intégré par ORCH (D-171)**, avec la relance 3 de SM-10. Relecture adverse de la relance 2 : aucun défaut confirmé sur le code de CAL-f ; journal rangé et corrigé (ci-dessus). Les quatre défauts de la relance 1 (annulation sur « Tableau libre », responsable par défaut, bandeau des cartes manquées, champs de modèle) sont corrigés et essayés. Demande F1 tranchée (D-166) ; F2 (calcul par le serveur pour un compte limité ; cadence « tous les N jours de travail ») et F3 (« tombe un jour non travaillé » de l'échéance qui se répète, avec CAL-h) restent ouvertes. Phrase de transition à jour (« … et les boutons d'échéance comptent ces jours »). Preuve sur le produit assemblé : typecheck, frontières, chevauchements ; vitest 13 324 réussis, 1 échec connu (`formats-matrix`, lecteur ODB absent) ; build ; e2e 490 réussis, 6 ignorés, 1 échec de charge (`t6-inserer-colonne`, déplacement de colonne au clavier, rejoué seul 2 fois sur 2 vert) ; après le correctif de `focus.ts` : e2e du Studio (`sm10-problemes-publication` avec l'essai neuf, `studio`, `sm09-frise-etapes`, `milestone-suggestion`) 29 verts, essais `sm10-*` et `studio-paths` 63 verts.

### Journal du lot CAL-r (session `claude/cal-r-rythme-periodes` ; n'écrire qu'ici)

- **2026-11-05, étape 0** :
  - point 1 : `git fetch --all --prune` ; tête de départ `9f100f021f6b5633015163aa944c9c3d22b43f30` (`claude/scr-integration`), branche `claude/cal-r-rythme-periodes` créée de cette tête ;
  - point 2 : registre, ligne `CAL-JOURS-DE-TRAVAIL` (`REGISTRE_RESPONSABILITES.md:247`) et ligne `CAL.rythme-periodes` (`:666`, `actif`, `workdays.ts` et `workcal-resolve.ts`) présentes ;
  - point 3 : D-132 et les réponses D-136 relues ; CAL-r n'est bloqué par aucune question (Q6 répondue : demi-journées, deux semaines) ;
  - point 4 : `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé » (0 bloquant) ;
  - point 5 : recherche par `git log --all --grep="rythme"` : seulement les commits CAL-c (rythme daté) ; aucune autre branche ne porte de périodes de rythme dans un calendrier ;
  - point 6 : liste fermée de la fiche reprise telle quelle (deux fichiers `src/` et cinq essais), rien d'autre touché ; points 7, 10 : aucun fichier d'un autre titulaire, aucun fichier commun ;
  - point 8 : listes énumérées à la main par des essais : aucune n'est changée (ni contrat, ni catalogue, ni migration, ni écran) ; point 9 : les e2e qui posent des `rhythms` (`cal-echeances-jours`, `cal-jours-comptes`, `cal-jours-personne`, `cal-rappels-jours`) sont rejoués, aucun n'est modifié ;
  - appelants relevés par `grep` : `calendarFor` ← `renderer/api/workcal.ts:35` (sans `asOf`), `communications/data.ts:112`, `reminders/data.ts:70`, `rules-due.ts:129` (`calendarOfDay`, `asOf: today`), `workcal/read.ts:175` (`readCalendarOf`), `communications/context.ts:67` et `reminders/compute.ts:30` (départ, personne absente) ; `readCalendarOf` ← `rules/service.ts:389` (`asOf: day.value`) ; `calendarOfDay` ← `rules-due.ts:320`. Aucun ne change de signature ; ils passent encore `asOf`, qui n'a plus d'effet pour une personne à périodes.
- **Essais rouges d'abord** (commit `e6046d45`, poussé) : 21 échecs constatés sur le code d'avant (14 dans `cal-rythme-periodes`, 4 dans `cal-resolution`, 1 dans `cal-jours-domaine`, 1 dans `cal-personnes-api`, 1 dans `cal-echeances-serveur`) ; l'essai « avant la première période, le rythme de l'équipe (lundi-jeudi), vendredi 2031-08-08 » côté serveur passe déjà avec le code d'avant quand `asOf` précède la période : il garde le comportement, il ne le prouve pas ; sans `asOf`, le même cas est rouge côté `calendarFor` (`cal-resolution`).
- **Recompte de l'exemple de la fiche (8, 6, 9), fait à la main puis par les essais** : lundi à mercredi depuis le 2031-09-01, lundi à vendredi depuis le lundi 2032-01-05 ; 2031-12-29 est un lundi, le 1er janvier 2032 un jeudi férié. Du 2031-12-29 au 2032-01-09 : lun 29, mar 30, mer 31 (3) ; jeu 1er férié ; ven 2 non travaillé (lundi-mercredi) ; lun 5 à ven 9 (5) : **8**. Le code d'avant avec le rythme lundi-mercredi seul (`asOf` du 29) : 3 + lun 5, mar 6, mer 7 = **6** ; avec le rythme lundi-vendredi seul (`asOf` du 5) : 3 + ven 2 + 5 = **9**. Les trois nombres sont écrits dans `tests/unit/cal-rythme-periodes.test.ts` et concordent avec la fiche.
- **Forme retenue** : `createWorkCalendar` accepte `periods` (`{ from, weekdays | weeks + anchor }`) ; le calendrier garde son rythme de base (`weeks`, `anchor`) et ajoute `periods` rangées, un seul rythme par début (à début égal, la dernière de la liste l'emporte ; début avant 2000 : vaut dès 2000-01-01). `maskAt` prend, pour chaque jour, la dernière période commencée ce jour-là, sinon le rythme de base ; une période de deux semaines porte sa propre ancre. `calendarFor` met toutes les périodes de la personne (`rhythm: null` : le rythme de base) ; avec au moins une période, `rhythm` n'est jamais lu et `asOf` est sans effet ; sans période, l'ancien rythme unique et `asOf` (compatibilité). `originOf` suit la période du jour. Signatures publiques inchangées ; ajouts au type `WorkCalendar` (`periods`) et `WorkCalendarInput` (`periods`) seulement.
- **Preuves** : voir « Limites du lot CAL-r ».

2026-11-05 — **Lot CAL-r intégré par ORCH (D-166)**, seul (CAL-f, livré en même temps, repart en relance 1). Relecture adverse (relecteurs indépendants, deux sceptiques par constat) : un défaut confirmé sur le domaine, **corrigé par ORCH** (essai rouge d'abord, `tests/unit/cal-r-integration.test.ts`) — deux périodes commencées le 2000-01-01 ou avant prenaient la même clé et l'ordre de la liste décidait du rythme (désaccord avec `originOf`) : début réel gardé. Vérifié par les relecteurs : 3 000 comptes tirés au hasard sans changement de rythme donnent les mêmes résultats qu'avant ; `calendarFor` jour par jour identique à l'ancien appelé avec `asOf` égal à ce jour ; coût linéaire. **Demande R1 faite** (commentaire de `WorkcalPerson.rhythm`, `read.ts`) ; phrases de limite mises à jour (guides 04 et 13, commentaires « Demande 21 » de `workcal/read.ts`, `rules-due.ts`, `reminders/data.ts`, STATUS). **Limites ajoutées** : le rythme de l'équipe n'est pas daté ; deux postes de versions différentes (avant et après CAL-r) peuvent compter différemment un jour qui franchit un changement de rythme d'une personne (les marques des règles se rejoignent en une seule). Preuve sur le produit assemblé : typecheck, frontières, chevauchements ; vitest en 10 tranches : 13 188 réussis, 1 échec connu (`formats-matrix`, lecteur ODB absent) ; build ; e2e en 12 tranches : 475 réussis, 6 ignorés, 0 échec.

### Journal du lot CAL-g (session `claude/cal-g-charge` ; n'écrire qu'ici)

- **Étape 0 (2026-11-08)**
  - **SHA de départ** : `git fetch --all --prune` fait ; `git rev-parse HEAD` = `5dbc33ff81c6de7eb941b5f9874664c98c72b4e5` (tête de `claude/scr-integration`, branche `claude/cal-g-charge` créée à cette tête) ; `git log --oneline -3` : `5dbc33f` Lancement de CAL-g (D-170), `77f432a` Préparation de CAL-h/CAL-i, `303b8d4` CAL-f renvoyé en relance 2 (D-169).
  - **Registre** : lignes `CAL-JOURS-DE-TRAVAIL` (`REGISTRE_RESPONSABILITES.md:247`, actif) et `CAL.charge-jours` (`:667`, `claude/cal-g-charge`, actif) présentes. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé », 0 bloquant.
  - **Réponses relues** : D-132 (1) et (2), D-136 Q1, Q2 (1), Q3 (1), Q6 (a) ; décisions d'ORCH D-158, D-162, D-164, D-166, D-170 (elles priment sur le paragraphe du lot). Aucune réponse ne manque, pas de STOP.
  - **Branches non intégrées (P-8)** : `git branch -a` ne montre que `claude/cal-g-charge` et `claude/scr-integration` (+ branches `reprise/*` récupérées) ; le calendrier de travail existe dans `scr-integration` (`workdays.ts`, `workcal-resolve.ts`, `workcal/read.ts`, intégrés par CAL-a à CAL-e et CAL-r) ; rien d'autre à réutiliser pour la charge.
  - **Fichiers du lot (liste fermée relue par chemin complet)** : noyau `src/core/finance/workload.ts`, `src/core/portfolio/workload.ts` ; contrats `src/core/contracts/api/finance.ts`, `src/core/contracts/api/portfolio.ts` ; serveur `src/backend/modules/finance/service.ts`, `src/backend/modules/portfolio/service.ts`, `src/backend/modules/access/service.ts`, `scripts/check-boundaries.mjs` ; écrans `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` ; guide `docs/guide/06-risques-budget.md`, `docs/guide/07-portefeuille.md` ; essais neufs (cinq) ; essais existants listés plus bas. Rien d'autre n'est modifié.
  - **Annonces P-6 lues** (une ligne datée du 2026-11-08, chacune citant « uniquement » le bloc CAL-g) : R (`R-noyau.md:1044` : `portfolio/workload.ts`, `finance/service.ts`, `portfolio/service.ts`, `contracts/api/portfolio.ts`), SEC (`SEC-fuites-modules.md:383` : `portfolio/service.ts`, `workload()` seulement), IDENTITE (`CORR-IDENTITE.md:110` : `access/service.ts`, `workloadOfReadItems`, `sharedWorkloadOfReadItems`, imports), K (`K-collaboration.md:12857` : `access/service.ts`, charge en lecture partielle), PIL (`PIL-pilotage-comptes-rendus.md:816` : `access/service.ts` charge seulement, `WorkloadTab.tsx`, `WorkloadPanel.tsx`, `pil-boutons-droits.test.ts` si rendu faux), U (`U-ergonomie.md:1041` : `WorkloadTab.tsx`, `WorkloadPanel.tsx`, `tests/e2e/finance.spec.ts` assertions rendues fausses), S (`S-guide.md:899` : guides 06 « Charge et capacité » et 07 « Charge partagée »). `finance/workload.ts`, `contracts/api/finance.ts` et `scripts/check-boundaries.mjs` : COORD (pas de titulaire actif). Fichiers communs (point 10) : aucun fichier de la liste commune n'est écrit hors `check-boundaries.mjs` (trois exceptions nominatives) ; T12c et D-132 (5) sont intégrés (CAL-d les a déjà utilisés).
  - **Listes énumérées à la main (point 8)** : `access.test.ts` (plafond 83 méthodes toujours permises) : aucune méthode ajoutée, valeur inchangée ; `RECOVERY_FIELDS`, `EXCEPTIONS`/`BY_SERVICE` de `f3b-garde-inventaire`, `migrations-frozen`, `f1a-sans-migration`, `DUE_METHODS`, `t12-echeances-ecrans-sources` : ni migration, ni table, ni méthode d'API, ni catalogue touchés, donc aucune liste ne change ; balayages `*-sans-effet` (`t4`, `t8`, `d3-terminee`) : `core/finance/workload.ts` et `core/portfolio/workload.ts` n'importent rien de T4, T8 ni D3 (seulement `core/domain/workdays` et `workcal-resolve`, déjà importés par CAL-a à CAL-e) ; le balayage des mots `m1-mots-ecrans` lit `finance/*.ts` et `WorkloadTab.tsx` : aucune phrase neuve ne contient « objet », « workflow », « trait » ni « Studio ».
  - **E2e au jour réel (point 9)** : `tests/e2e/finance.spec.ts` (`isoToday` absent ; dates en dur 2026-10-05 à 10-09, une seule semaine) et `tests/e2e/portfolio.spec.ts` (`isoToday`, mais le total de 7 j et « Surcharge : Claire » ne dépendent pas du jour : une seule date par action) ; seule la phrase `au prorata des jours calendaires` (`finance.spec.ts:129`) est rendue fausse. Le nouvel e2e `cal-charge-jours.spec.ts` ancre son calendrier sur le lundi de la semaine en cours ; sa construction est essayée en unitaire pour les sept jours de la semaine (et sept jours autour du 1er janvier).
  - **Horloge système** : `faketime` absent du conteneur ; l'e2e complet n'est donc pas rejoué à une autre date système (limite écrite).
- **Essais rouges d'abord** (commit `0110449a`, poussé avant tout code) : 57 échecs constatés sur 68 essais des quatre fichiers vitest (22 `cal-charge-jours` sur 44, 6 `cal-charge-fuites`, 8 `cal-charge-serveur`, 7 `cal-charge-ecrans`, + les sept jours du scénario de l'e2e). Les 11 qui passaient déjà gardent un comportement (contrat strict `finance.workload`/`portfolio.workload` déjà strict ; lire n'écrit rien ; refresh du portefeuille par défaut sur toute écriture ; cas où aucun jour n'est noté).
- **Assertions existantes rendues fausses, relevées AVANT modification** (vitest complet, 24 échecs au total, dont 19 propres au conteneur : `one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2, `formats-pieces` unitaire 1 et intégration 1, `formats-matrix` 1 — famille OneNote/ODB absente et `formats-matrix`) :
  - `tests/unit/finance.test.ts:188` (répartition 4 et 3 en jours du calendrier, rendue fausse : 2,8 et 4,2 en jours de travail) → adaptée : l'assertion d'origine passe `null` (jours du calendrier), une assertion de départ est ajoutée ;
  - `tests/unit/finance.test.ts:212` (charge d'Alice 6 puis 3, jours du calendrier) → l'appel passe `null`, l'intention de l'essai (surcharge) est gardée ;
  - `tests/integration/portfolio-capacity.test.ts:45` (1,33 : action du dimanche 4 au mardi 6 octobre ; en jours de travail tout tombe dans une semaine) → dates du vendredi 2 au mardi 6 (même tiers/deux tiers), 1,33 conservé ;
  - `tests/e2e/finance.spec.ts:129` (`au prorata des jours calendaires`) → `au prorata des jours de travail de la ressource` ; `:120` reste vrai ;
  - `tests/integration/acces-fuites-charge-colonnes.test.ts:127 et :197` (non attribué, annoncé « resté vrai ») : rouge, car il impose que la réponse du lecteur partiel égale celle de l'administrateur, y compris pour Eve (capacité du projet seule). Le fichier n'est pas modifié : le noyau ne rend `days` ni la capacité de période que pour une ressource d'**au moins un élément** (pour tous les comptes), ce qui rend la même réponse et garde l'essai vrai. Voir la Demande G1.
  - `pil-boutons-droits.test.ts` : resté vert, non modifié.
- **Preuve exécutée** : `npm run typecheck` 0 erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` « aucun chevauchement » ; `node scripts/build.mjs` ; vitest ciblés (cal-charge ×4, finance, portfolio, portfolio-capacity, acces-fuites-*, sec2a, pil-boutons-droits, m1-mots-ecrans) verts ; e2e `cal-charge-jours`, `finance`, `portfolio` verts (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`). Le résultat de l'e2e complet est écrit plus bas.
- **Rafraîchissement** : l'onglet « Charge » relit aussi sur `workcal.*` ; la charge partagée relit déjà sur toute écriture (aucun prédicat à restreindre, essai).
- **Mesure** `PORTFOLIO_BENCH=1` : non faite (facultative) ; l'essai borné (un élément de mille ans, 12 000 mois, sans mesure de temps) passe.

2026-11-08 — **Lot CAL-g intégré par ORCH (D-174)**, avec CAL-k. Relecture adverse (trois relecteurs, deux sceptiques par constat, compte rendu `docs/chantiers/controle/revue-2026-11-08-g23-calg-calk.md`) : six constats confirmés, **corrigés par ORCH** (essais rouges d'abord) — (1) une date d'élément avant l'an 1001 ou après 9998 faisait échouer l'onglet « Charge » et toute la charge partagée (défaut ancien, interdit par D-170) : la date ne sert plus à placer la charge et une phrase le dit (`tests/unit/cal-g-integration.test.ts`) ; (2) la phrase de capacité de la charge partagée n'était pas calculée comme dans le module (elle ne paraît que pour une capacité de la période dont la ressource apparaît) ; (3) l'essai de fuite du portefeuille passait par le raccourci (projet lu en entier) : `cal-charge-fuites` crée une seconde action cachée, le recalcul du filtre d'accès est essayé (mutation prouvée) ; (4) guides 06 et 07 alignés sur G1 ; (5) guide 04 et phrases de transition (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`) : la charge compte ces jours. **G1 ratifiée.** Preuve sur le produit assemblé (`integ-g23`, tête `3c3ecc21`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 457 réussis, 2 échecs (`formats-matrix`, lecteur ODB absent, connu ; `sync-depot-ecrivain-limite`, délai dépassé sous charge, rejoué seul : 15 sur 15 verts), 73 ignorés, 1 échec attendu (une tranche rejouée après un disque plein : 4 échecs d'espace disque, puis 1 268 réussis) ; build ; e2e complet 494 réussis, 6 ignorés, 0 échec ; après le dernier correctif (phrase de lecture seule), build et e2e `cal-rythme-equipe` et `cal-jours-equipe` : 2 sur 2 verts.

### Journal du lot CAL-k (session `claude/cal-k-rythme-equipe` ; n'écrire qu'ici)

- 2026-11-08, **CAL-k**, étape 0 (aucun code), départ sur la tête `45ee20e385bcf48eee0b0bc01f6c38ef855a3b33` de `claude/scr-integration` (branche créée à cette tête, arbre propre ; `npm ci --ignore-scripts` fait, node_modules absent au départ) :
  - 1. `git fetch --all --prune` fait ; tête citée ci-dessus.
  - 2. Registre : lignes `CAL-JOURS-DE-TRAVAIL` (`REGISTRE_RESPONSABILITES.md:247`) et `CAL.rythme-equipe` (`:668`, `actif`, branche `claude/cal-k-rythme-equipe`) présentes.
  - 3. D-132, D-136 Q3 et Q8, D-172 relus : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé » (0 bloquant).
  - 5. Branches non intégrées : `git log --all --grep=rythme` ne rend que CAL-c, CAL-r et les lancements ; aucun rythme d'équipe daté ailleurs.
  - 6. Liste fermée : bloc « CAL-k » de « Fichiers attribués », reprise telle quelle.
  - 7. Annonces P-6 : le bloc dit « passages accordés par ORCH, annonces P-6 écrites » (D-172) ; aucun fichier hors liste n'est touché.
  - 8. Listes énumérées à la main, valeur d'avant : `migrations-frozen` (`workcal.0001_init`, `workcal.0002_person_accounts_rhythms` : on ajoute `workcal.0003_*`) ; `RECOVERY_FIELDS` (`workcal.setTeam: none()`, `workcal.setPerson: none()` : inchangés, aucune méthode neuve) ; `access.test.ts` et `catalog.ts` : aucune méthode neuve, donc inchangés (plafond des méthodes toujours permises inchangé) ; `f3b-garde-inventaire` : `EXCEPTIONS` a déjà `workcal.setTeam` ; la liste `TABLES` de `cal-workcal-portees.test.ts` (5 tables répliquées) et celle de `cal-workcal-api.test.ts:49` : une sixième table (`workcal_team_rhythms`) les rend fausses, relevées ici avant modification ; module `workcal/index.ts` : `TABLES` (réplication et portées).
  - 9. E2e qui partent du jour réel et touchent des jours d'équipe : `cal-jours-equipe`, `cal-echeances-jours`, `cal-jours-comptes`, `cal-jours-personne`, `cal-rappels-jours`, `cal-gestes-jours`, `t12-echeances`, `a4-rappels`, `tl1b-rappels-cartes`, `communications` ; aucun ne pose de `rhythms` d'équipe, rejoués sans modification.
  - 10. Fichiers communs : seules les entrées `workcal` (`migrations-frozen`) ; `recovery-fields.ts`, `action-labels.ts` (action `workcal.team_set` existante), `catalog.ts` : pas de changement.
- 2026-11-08, CAL-k, **essais rouges constatés puis commités avant le code** : `tests/unit/cal-rythme-equipe.test.ts` (12 en échec sur 16 ; les 4 verts gardent l'ancien comportement : base seule, équipe jamais réglée, base lointaine, projet porté), `tests/integration/cal-rythme-equipe-api.test.ts` (14 en échec sur 15 ; le 15e, contrat strict, est déjà vert), `tests/unit-web/cal-rythme-equipe-ecran.test.ts` (module `team-rhythm-messages.ts` absent : aucun essai ne se chargeait), e2e `cal-rythme-equipe.spec.ts` (rouge pour la bonne raison : le champ « à partir du » n'existait pas, constaté sur le build d'avant).
- 2026-11-08, CAL-k, **forme retenue** (propositions réversibles, à ratifier par ORCH) :
  - contrat : `WorkcalTeam.rhythm` = rythme de base ; `WorkcalTeam.rhythms?` (même type `WorkcalRhythmPeriod` que pour une personne, déplacé plus haut dans le fichier) ; `workcal.setTeam` reçoit `rhythms` facultatif (`.max(50)`, comme `setPerson`) ; **absent, la liste ne change pas** (aucune lecture ni écriture de la table des rythmes datés). Ajout facultatif `WorkcalWithdrawn.rhythm` (genre `rhythm`, portée équipe) pour rétablir d'un geste un rythme retiré : un rythme retiré n'avait pas son contenu à l'écran.
  - résolution (`calendarFor`) : les débuts de la personne et ceux de l'équipe sont réunis ; à chaque début, le rythme propre de la personne en vigueur, sinon (avant sa première période, ou période « comme l'équipe ») celui de l'équipe CE jour-là ; une période `rhythm: null` **de l'équipe** vaut lundi à vendredi (et non « la base »). Rythme unique ancien d'une personne (`person.rhythm` sans période, donnée de test seulement : le lecteur serveur n'en fabrique plus) : inchangé, les périodes de l'équipe ne le touchent pas. Projet porté : sa propre équipe sert de base, avec ses `rhythms` s'il en a.
  - stockage : `workcal.0003_team_rhythms` (table `workcal_team_rhythms`, identifiant `r:‹date›`, retrait marqué, ressaisie qui rétablit), réplication et portée « espace » déclarées dans `workcal/index.ts`.
  - Journal : action `workcal.team_set` existante, champ `rhythms` (avant/après, dates comprises) et lignes de résumé « + rythme à partir du … : … » ; aucune action neuve, donc ni `action-labels.ts` ni `recovery-fields.ts` à changer.
  - écran : `draftOfTeam(team, from)` / `paramsOfTeamDraft` / `teamDirty` ; `from` vide = ancien sens (les cases règlent la base, aucune liste envoyée : les essais de CAL-d restent verts sans modification) ; l'écran envoie toujours une date (jour local `toIsoDate(new Date())`). Les cases montrent le dernier rythme en vigueur ; les cases changées ajoutent le rythme choisi à la date choisie (ou remplacent celui de cette date) ; la base ne change jamais depuis l'écran. Lundi à vendredi s'écrit `null` dans une période.
- 2026-11-08, CAL-k, **preuve** : voir « Limites du lot CAL-k » (vitest par tranches, build, e2e complet 491/6/2).
- 2026-11-08, CAL-k, **assertions existantes rendues fausses, relevées AVANT modification** (aucune ne pose de jours d'équipe sans `rhythms` avec un attendu changé : ce sont les seules qui touchent au nouvel état ou au nouvel écran) : `tests/integration/cal-workcal-api.test.ts` « état de départ » (`team` rendu en `toEqual` : le serveur rend désormais `rhythms: []`) ; `tests/integration/cal-workcal-api.test.ts` « les tables existent » et `tests/integration/cal-workcal-portees.test.ts` (liste `TABLES` des tables répliquées : une sixième, `workcal_team_rhythms`) ; `tests/e2e/cal-jours-equipe.spec.ts` (cocher samedi à l'écran écrit désormais un rythme **daté** d'aujourd'hui, la base ne change pas : l'assertion sur `team.rhythm` devient une assertion sur `team.rhythms`) ; `tests/unit/migrations-frozen.test.ts` (entrée `workcal.0003_team_rhythms`, empreinte `43ed7396…22d2`).

2026-11-08 — **Lot CAL-k intégré par ORCH (D-174)**, avec CAL-g. Relecture adverse (trois relecteurs, deux sceptiques par constat, compte rendu `docs/chantiers/controle/revue-2026-11-08-g23-calg-calk.md`) : quatre constats confirmés sur l'aide de brouillon de l'écran, **corrigés par ORCH** (essais rouges d'abord, `tests/unit-web/cal-k-integration.test.ts`) — (1) vider la date « à partir du » faisait réécrire le rythme de base avec le dernier rythme daté (le passé recompté, Q3 non tenu) : l'ancien sens n'est pris que si les cases ont changé, et alors l'enregistrement est refusé sans date ; (2) les cases montraient le dernier rythme daté, même futur ou retiré : elles montrent le rythme en vigueur à la date choisie (`rhythmInForce`, `withFrom`) ; (3) le jour local est relu à chaque affichage ; (4) retirer un rythme déjà commencé est dit à l'écran (`REMOVED_STARTED_NOTE`) et au guide 13 ; (5) constat écarté, vérifié par ORCH : « cochez d'autres jours » n'est plus dit à qui ne peut pas changer le rythme (`RHYTHM_NONE_READ`). Un cinquième constat, non confirmé (un sceptique sur deux), est repris pour son correctif court : l'écran n'envoie la liste `rhythms` que si le brouillon l'a changée (un poste en retard ne retire plus le rythme d'un autre) ; la règle R-ANCIEN du rythme daté est écrite au guide 13. Phrases « le rythme de l'équipe n'est pas daté » retirées (guides 04 et 13, écrans) ; `docs/CONTRACTS.md` à jour. Demande K1 : prise en limite. Preuve sur le produit assemblé (`integ-g23`, tête `3c3ecc21`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 457 réussis, 2 échecs (`formats-matrix`, lecteur ODB absent, connu ; `sync-depot-ecrivain-limite`, délai dépassé sous charge, rejoué seul : 15 sur 15 verts), 73 ignorés, 1 échec attendu (une tranche rejouée après un disque plein : 4 échecs d'espace disque, puis 1 268 réussis) ; build ; e2e complet 494 réussis, 6 ignorés, 0 échec ; après le dernier correctif (phrase de lecture seule), build et e2e `cal-rythme-equipe` et `cal-jours-equipe` : 2 sur 2 verts.

### Journal du lot CAL-h (session `claude/cal-h-planning` ; n'écrire qu'ici)

(Une ligne par étape.)

- 2026-11-08, **CAL-h**, étape 0 (aucun code), départ sur la tête `45c082039d659dbac0cbe0119cd4c5bac5a3558b` de `claude/scr-integration` (branche `claude/cal-h-planning` déjà créée à cette tête, arbre propre ; `npm ci --ignore-scripts` fait, `node_modules` absent au départ) :
  - 1. `git fetch --all --prune` fait ; `git log --oneline` : `45c08203` (D-176), `b05eade8` (D-175, lancement), `95b51830` (D-174), puis `3c3ecc21` (CAL-k).
  - 2. Registre : lignes `CAL-JOURS-DE-TRAVAIL` et `CAL.planning-jours` (`REGISTRE_RESPONSABILITES.md:670`, `actif`, branche `claude/cal-h-planning`) présentes.
  - 3. D-132, D-136 (Q1, Q2 (1), Q3 (1), Q4 (a), Q6 (a), Q7, Q8), D-158, D-162, D-164, D-166, D-170, D-172, D-174, D-175 relus (fiche, « Réponses du propriétaire » et « Décisions d'ORCH avant CAL-h » en entier) : aucune réponse ne manque.
  - 4. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé » (0 bloquant).
  - 5. P-8, branches non intégrées : `git grep` de `planning.workdays`, `workdayGap`, `planningSpan`, `timeline-days` sur les 398 branches distantes : seuls les documents de préparation d'ORCH (`preparation-2026-11-08-cal-h-i.md`) les citent ; `weekend` : `timeline-scale.ts:111,123`, `TimelineView.tsx:199`, `styles.css:300`, `t8-planning-domaine.test.ts:49` ; aucun calendrier de planning ailleurs. `claude/cal-i-pret-jours` n'existe pas encore sur le dépôt distant.
  - 6. Liste fermée : bloc « CAL-h » de « Fichiers attribués », reprise telle quelle. Exception de frontière `planning/service.ts` → `workcal/read.ts` (`readCalendars`) présente (`check-boundaries.mjs:46-48`). Noms importés relus avec leur signature : `loadDueDays(me, today)` (`use-automations.ts:77`), `readButtonContext(call, { projectId, viewKey, def, me, read, dueDays? })`, `assigneeOf(ctx, item)` (`automation-run.ts`) et `assigneeOf(def, item)` (`compute.ts:71`), `NON_WORKDAY_PHRASE`, `DueDaysOf` (`automation-steps.ts:301,307`), `loadCalendarsFor(account)` (`renderer/api/workcal.ts:55`), `readCalendars(db)` (`workcal/read.ts:179`), `decisionFor(method, projectId?)` (`permissions.ts:35`), `calendarFor(name, calendars, { asOf })`, `workParts`, `isWorkday`, `countWorkdays`. Précondition des droits relue : `decision.ts:53-63,312-320`, `permissions.ts:55-59`, `ProjectPage.tsx:86-100`.
  - 7. Annonces P-6 : lues à `docs/coordination/LIVRAISONS.md:2239` (annonces d'ORCH du 2026-11-08, D-175, à COORD, U, R, PIL, K, IDENTITE, UC08, S et SM-11 : passages accordés, « uniquement » ce que la fiche écrit). Rien n'est écrit hors de la liste fermée.
  - 8. Listes énumérées, valeur d'avant : `access.test.ts` plafond des méthodes toujours permises `toBeLessThanOrEqual(85)` (`:178`), `equivalentTo` (7 méthodes : `baselines.apply`, `documents.recordCreation`, `recordTemplate`, `recordTemplateVersion`, `recordVersion`, `imports.apply`, `packs.record`, `:44-52`), groupes (`workspace … default`, `:508-511`) : inchangés (une lecture de groupe « Objets »). `RECOVERY_FIELDS`, `EXCEPTIONS`/`BY_SERVICE` de `f3b-garde-inventaire`, `migrations-frozen`, `f1a-sans-migration`, `DUE_METHODS`, `t12-echeances-ecrans-sources` : inchangés (une lecture, ni table, ni migration, ni écriture). Balayages relus : `t8-sans-effet` (`T8_NAMES`), `t8-sans-methode` (`T8_FILES` : `TimelineView.tsx`, `timeline-scale.ts`, `timeline-messages.ts` n'appellent rien et n'importent aucun `contracts/api/`), `t11-balayage` (`SCANNED` comprend `use-due-repeat.ts`, `automation-due-messages.ts`), `d3-terminee-sans-effet`, `t4-sans-effet`, `t12-chemins-evenements`, `ui-plural-unique`, `m1-mots-ecrans` ; essais qui bâtissent le catalogue depuis `API_MODULE_PARAMS` (`acces-lecture-seule-regle`, `access-reach`, `access-review-r3`, `t12-sans-methode-cachee`, `collab-doc-contrats`, `cal-workcal-droits`) : à rejouer (une méthode de plus, nature lecture, groupe « Objets »).
  - 9. E2e qui partent du jour réel et touchent le planning, les références ou l'échéance qui se répète : `t8-planning-echelle-couloirs` (comptes de `.timeline-day`, `.timeline-row`), `t8-comptes-limites`, `tl3c-export-vues`, `tl3-filtres-complets`, `ux-gains-rapides`, `meetings`, `tranche1`, `tl1-tableau-libre-dates`, `t11-echeance` (échéance fixe de 2020), `cal-jours-comptes` (sous-chaîne de `COPY_NOTE`), `baselines` (dates en dur). Aucun n'est modifié, sauf `baselines.spec.ts` (écarts, voir l'étape 1).
  - 10. Fichiers communs : `contracts/api/index.ts` et `registry.ts` n'ont aucun autre écrivain actif ; `catalog.ts` et `tests/unit/access.test.ts` sont aussi écrits par SM-11 (dérogation de D-175, entrées disjointes : je n'y ajoute QUE `planning.workdays`) ; `check-boundaries.mjs` et `docs/CONTRACTS.md` : non écrits par le lot. `faketime` absent du conteneur (`which faketime` vide) : l'e2e complet n'est pas rejoué à une autre date système (limite). `xvfb-run` présent.
- 2026-11-08, CAL-h, **assertions existantes rendues fausses, relevées AVANT modification** : `tests/unit/t8-planning-domaine.test.ts:49` (`g.filter((x) => x.weekend)` : samedi et dimanche en dur ; devient un cas à calendrier explicite, plus le cas « sans calendrier, rien n'est grisé ») ; `tests/e2e/baselines.spec.ts:89, :93, :105, :121, :122` (« +14 jours » devient « +10 jours de travail ») ; `tests/unit-web/pil-boutons-droits.test.ts` et `tests/unit/access.test.ts` : seulement s'ils rougissent (à constater à l'étape 2). Assertions d'absence recherchées : `weekend` (lignes ci-dessus et `styles.css:300`, non touché : la classe n'est plus émise), `.timeline-day` / `.timeline-row` dans les e2e (comptes seulement, aucun élément neuf ne porte ces classes).
- 2026-11-08, CAL-h, **observation sur la casse des noms** (à ratifier par ORCH) : la fiche (essai 1) écrit « « claire » et « Claire » donnent une seule entrée ». Mais la règle des noms de `calendarFor` (PD-5, ratifiée par ORCH, `workcal-resolve.ts` : espaces de bord retirés, **ni casse ni accents**) ne rapproche pas « claire » de « Claire ». Je n'y touche pas (fichier non attribué) : l'essai écrit « Claire » et « Claire » avec espaces de bord = une seule clé, et « claire » = l'équipe, avec le nom écrit gardé (« jours de l'équipe (aucun jour noté pour claire) »). Demande H2 (information).
- 2026-11-08, CAL-h, **étape 1, essais rouges écrits, constatés et commités avant tout code** :
  - `tests/unit/cal-planning-jours.test.ts`, `tests/unit/cal-references-jours.test.ts`, `tests/integration/cal-planning-fuites.test.ts` : rouges au chargement, pour la bonne raison (`Cannot find module …/workday-spans` : le noyau neuf est absent) ;
  - `tests/unit-web/cal-planning-ecrans.test.ts` : rouge au chargement (`use-plan-days` absent) ;
  - `tests/integration/cal-planning-serveur.test.ts` : 9 en échec sur 9 (`PosError: Opération inconnue : planning.workdays` ; l'essai du catalogue : entrée absente) — une première version avait une liste de fériés écrite à la main (`Jour férié inconnu pour 2030 : armistice`) : corrigée avant le commit, la liste vient de `frenchHolidays` ;
  - `tests/unit-web/cal-echeance-repetee-jours.test.ts` : 13 en échec sur 15 (`dueOffNote` et `advanceDue` n'existent pas ; `dueAdvanced`/`duePartial` ignorent le 4e paramètre) ; **2 verts à l'écriture, prouvés par mutation** : « sans rien à dire, le message reste mot pour mot » (une marque ajoutée à `dueAdvanced` le fait échouer) et « rien n'est ajouté à `dueRefused` ni à `dueLentRefused` » (une marque ajoutée à ces deux phrases le fait échouer) ;
  - `tests/integration/cal-echeance-repetee-jours.test.ts` : 3 en échec sur 3 (`dueOffNote` absent) ;
  - e2e `cal-planning-references.spec.ts`, `cal-planning-comptes.spec.ts`, `cal-echeance-repetee-jours.spec.ts` : écrits, **non encore exécutés** (rouges attendus pour la bonne raison : ni hachure, ni `data-off`, ni écart en jours de travail dans le build d'avant ; constat sur le build d'avant à l'étape 3 si le conteneur le permet).
  - **Rouge des trois e2e constaté sur le build d'avant** (tête `45c08203` en arbre de travail séparé, `node scripts/build.mjs`, mes trois fichiers copiés) : `cal-planning-references` rouge (`.timeline-day[data-off]` : 0 trouvé, 2 attendus), `cal-planning-comptes` rouge (`.timeline-day[data-day="2026-11-11"]` absent : l'attribut n'existait pas), `cal-echeance-repetee-jours` rouge (reçu « Occurrence rangée telle quelle. Échéance avancée au 15/11/2026. », la phrase « tombe un jour non travaillé (jours de l'équipe) » absente). Constaté **après** le code, et non avant : les trois fichiers étaient bien écrits et commités avec les autres essais rouges, mais je ne les ai exécutés sur le build d'avant qu'ensuite (la règle « constatés avant tout code » n'est donc tenue que pour les sept fichiers vitest ; pour les e2e, elle ne l'est qu'après coup).
- 2026-11-08, CAL-h, **étape 2, un commit poussé par étape** :
  - 2a (`workday-spans.ts`, `timeline-scale.ts`, types du contrat `planning.ts`) : `nonWorkingSpans`, `planningSpan`, `planningDays` (un calcul par calendrier distinct, clé discriminée, calendriers rangés « équipe » d'abord puis les personnes par nom), `reducePlanningDays` (identique à `planningDays` sur les seuls éléments lus : 60 tirages à graine fixe), `barDays`, `workdayGap` ; `Graduation.weekend` remplacé par `off` (journée, matin ou après-midi), calendrier facultatif de `graduations`, `spansToPixels`. `timeline-scale.ts` n'importe que `./dates`, `./workdays`, `./workday-spans` (essayé). `t8-planning-domaine.test.ts:49` : assertion rendue fausse modifiée comme annoncé (un cas à calendrier explicite, un cas « sans calendrier, rien n'est grisé »).
  - 2b : module `planning` (contrat strict, `PlanningService`, `readCalendars(db)` sans projet : H1), entrée de registre et d'agrégat, entrée du catalogue `planning.workdays` (groupe « Objets », nature lecture, cible projet, jamais « toujours permise » ni `equivalentTo`), cas de `filterModuleView` (réponse inchangée pour un lecteur de tout le projet, sinon `reducePlanningDays` sur les éléments lus). Rien d'autre dans `access/service.ts`, `catalog.ts`, `access.test.ts` (aucune assertion rouge).
  - 2e (F3) : `dueOffNote` (jours de la personne responsable de la **carte créée** `out.next`, sinon l'équipe ; rien hors bornes, rien si les jours ne se lisent pas) et le paramètre facultatif des messages `dueAdvanced`, `duePartial` ; `advanceDue` (le corps de l'ancien `handle`, extrait pour être essayé) lit les jours par `loadDueDays(me, aujourd'hui)` **avant** `readButtonContext`, qui précède `runDueRepeat` (donc `automation.beginRun`). Écart à la liste : voir H3.
  - 2c : `use-plan-days.ts` (droit lu sans trace, « oui » seulement : appel ; « selon l'élément » vaut « non » ; jamais l'argument du projet), `TimelineView.tsx` (période par `planningSpan`, en-tête grisé par modificateurs de `.timeline-day`, couche unique de bandes `aria-hidden`, hachures SUR la barre, origine dans le titre et l'étiquette, phrases), `timeline-messages.ts`, `timeline-days.css` (neuf ; `styles.css` n'est pas touché). La première hachure (blanche, semi-transparente) gênait la lecture du titre : hachure sombre, capture e2e relue (`test-results/screens/cal-h-01-planning-jours.png`).
  - 2d : `BaselinesTab.tsx` : `gapOf` (par `workdayGap` à l'écran, jamais `baselines.ts`), « 0 jour de travail » sans `text-warning`, repli en jours du calendrier dit, phrase des écarts ; lecture des jours de l'équipe par `loadTeamCalendar` (`use-plan-days.ts` : droit lu puis `loadCalendarsFor` sans projet) ; la comparaison attend la lecture des jours.
  - 2f : `COPY_NOTE`, guide 13 (puces « Qui lit » et « Exception accordée »), guide 04 (puce « Planning », paragraphe du Planning, une phrase de l'échéance qui se répète), guide 05 (`:89-90`). `TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, « Limite actuelle » du guide 13, guide 04 `:844`, `docs/CONTRACTS.md` : non touchés (ORCH).
- 2026-11-08, CAL-h, **étape 3, preuve** (tête de travail `2d677525` ; aucun code n'a changé après le build final) :
  - `npm run typecheck` (programmes node et web) : 0 erreur ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` et `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement (0 bloquant).
  - Essais neufs, tous verts : `cal-planning-jours` 46, `cal-references-jours` 12, `cal-planning-serveur` 9, `cal-planning-fuites` 7, `cal-echeance-repetee-jours` (intégration) 3, `cal-planning-ecrans` 32, `cal-echeance-repetee-jours` (écrans) 15 : **124** essais ; e2e `cal-planning-references`, `cal-planning-comptes`, `cal-echeance-repetee-jours` : 3 verts. Rejoués sans retouche et verts : `t8-*`, `tl3*`, `t11-*`, `t12-chemins`, `baselines*`, `acces-*`, `access*`, `pil-*`, `d3-*`, `t4-*`, `collab-doc`, `m1-*`, `ui-plural`, `sec*` (249 fichiers, 2 665 essais ; un seul échec, `secret-clipboard`, parce qu'Electron s'installait pendant le passage : rejoué seul, 13 sur 13). Aucun essai de garde n'a rougi, ni `pil-boutons-droits`, ni `access.test.ts`.
  - **Vitest complet** par tranches (`npx vitest run --maxWorkers=2 --shard=i/10`) : **13 490 réussis, 19 échecs, 147 ignorés, 1 échec attendu**. Les 19 échecs sont la famille connue du conteneur, à l'identique de CAL-k : `documents-one` 4, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-pieces` 1 + 1, `formats-matrix` 1.
  - `node scripts/build.mjs` réussi ; **e2e COMPLET** sur ce build final (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --trace off`, sous `xvfb-run`) : **493 réussis, 6 ignorés, 3 échecs, 1 non exécuté** : `documents-one` et `imports-access` (lecteur OneNote et pilote Access absents du conteneur : famille connue) et `f1b-signature-fichier.spec.ts:88` (focus rendu au bouton d'origine après la fermeture d'une fenêtre, sans lien avec le planning : **rejoué seul, 3 sur 3 verts**, instable nouveau à ajouter à la liste des instables connus).
  - `faketime` absent : l'e2e complet n'est pas rejoué à une autre date système. Joué le 2026-11-08 : `J+3` est le 11 novembre ; l'essai `cal-planning-comptes` retire les fériés pour y−1, y et y+1 et ne doit son grisé qu'à l'absence de Claire (essayé le jour même).
  - Constat e2e (comptes limités) : Rémi (portée type) n'a **pas d'onglet Planning** sur Alpha (`ProjectPage` s'abstient de lister) ; Lou (capacités nommées) a les barres, sans hachure, avec la phrase des droits ; aucun refus de `planning.workdays` au Journal.

2026-11-08 — **Lot CAL-h intégré par ORCH (D-179)**, avec la relance 1 de SM-11. Relecture adverse (compte rendu `docs/chantiers/controle/revue-2026-11-08-g25-sm11r1-calh.md`) : six constats confirmés, **traités par ORCH** (essais rouges d'abord) — (1) le contrat de `planning.workdays` refuse une date qui n'existe pas ou d'avant l'an 100 (VALIDATION, un seul message par champ), au lieu d'une erreur interne ; (2) e2e `cal-planning-comptes` : l'assertion attend la fin des lectures et peut échouer ; (3) guide 04 : sans réglage, le samedi et le dimanche sont grisés ; les lecteurs limités à un type ou par une règle n'ont pas d'onglet Planning ; (4) **limite (h), gardée sans code** : un compte qui écrit un élément peut y nommer une personne comme responsable et voir ainsi, au planning, ses jours non travaillés pendant la période de cet élément (règle de droit que seul le propriétaire peut poser ; même propriété que la charge depuis CAL-g) : guide 13 et `COPY_NOTE` le disent, essai `cal-planning-ecrivain` qui le fige, question au propriétaire. Phrases de transition à jour (le planning compte ces jours). H2 : information gardée (règle des noms PD-5 inchangée) ; H3 : écarts ratifiés. Reprise H1 : à l'intégration de CAL-i. Preuve sur le produit assemblé (`integ-g25`, tête `6b456f5a`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 650 réussis, 6 échecs (`formats-matrix`, lecteur ODB absent, connu ; cinq essais OneNote d'une tranche lancée avant la copie des composants préparés, rejoués seuls ensuite : 30 sur 30 verts), 107 ignorés, 1 échec attendu ; build ; e2e complet 498 réussis, 6 ignorés, 0 échec.

### Journal du lot CAL-i (session `claude/cal-i-pret-jours` ; n'écrire qu'ici)

- **Étape 0** : tête `546f4e5b` (D-177) ; registre : lignes `CAL-JOURS-DE-TRAVAIL` et `CAL.pret-jours` présentes, **mais aucune entrée nominative « accepté » du passage I1** (modèle CH-49) : le passage est porté par D-177 (`DECISIONS.md:185`) et l'annonce P-6 de `LIVRAISONS.md` ; `check-overlaps --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement (deux attributions doubles conditionnelles avec SM-11 : `docs/guide/**`, `core.ts`). Branches : `cal-h-planning` sans fichier commun ; `sm-11-studio-versions` non intégrée (touche `anonymize.ts`, `verify.ts`, `recovery-fields.ts`, `migrations-frozen`) → point (i) en Demande I3 ; `git log --all -S unservedTables|workcal_project_copies` : rien hors D-177. Deux seuls calculs de `canonicalRows` (`service.ts`, `update.ts`). `node_modules` absent : `npm ci --ignore-scripts` puis Electron.
- **1a** : 2 essais rouges constatés (`carried` au lieu de `workspace`), correctif de `classifyTables` ; `f1a/f1b/f2/f3` : 76 fichiers, 782 verts.
- **I1-1** contrat seul (typecheck vert). **I1-2** migration `workcal.0004_project_copies` (`59d57054…`), portée projet ; rouges constatés : `cal-workcal-portees`, `cal-rythme-equipe-api:192`, `migrations-frozen` ; adaptés. **I1-3** rouges : `cal-pret-non-servie` 6/6 ; 6a-1, 3, 4, 6, 7, 9, 11, 12, 14 rouges, 6a-2, 5, 8, 10, 13, 15 verts. **I1-4a** : 6a-10 (« copie perdue »), 6a-11 et non-servie 6 restent rouges. **I1-4b** : 21/21 verts. **I1-5** : 153 fichiers, 1 836 réussis.
- **1b** rouges commités. **2** : (a) à (h), (j), (k) faits ; (i) non fait (I3). 6b vert après (e) (rouge par précondition avant). Vert à l'écriture : essai de fuite 3 (la colonne générique `name` est déjà pseudonymisée), **sans preuve par mutation** ; e2e écrit après l'écran (jamais vu rouge), mutation constatée (échoue sans lecture de la copie).
- **Essais hors liste modifiés** (à ratifier) : `f1b-etat-stable.test.ts` (empreinte sur `commonStateTables`), `t5-modeles-creation.test.ts` (`workcal/lent.ts` ajouté aux lecteurs des modèles). `lent.ts` n'a aucun `DELETE FROM ${…}` (R6).
- **Preuve** : typecheck node et web 0 erreur ; `lint:boundaries` conforme ; chevauchements : aucun ; vitest complet 13 480 réussis, 22 échecs (19 connus : ONE, `formats-matrix`, `formats-pieces` ; 3 à moi — `extensions-station`, `f1b-etat-stable`, `t5-modeles-creation` — corrigés puis rejoués verts avec `cal-pret-*`), 147 ignorés, 1 échec attendu ; build ; e2e complet sur le build final : 493 réussis, 6 ignorés, 2 échecs connus (`documents-one`, `imports-access`). Les e2e ciblés sont compris dans le complet.

2026-11-08 — **Lot CAL-i intégré par ORCH (D-180)**, avec la **reprise H1** (faite par ORCH : les lecteurs de CAL-h passent le projet — `use-plan-days.ts`, Références par `loadTeamCalendar`, `use-due-repeat.ts`, `planning/service.ts` ; essais neufs `cal-planning-pret` et `cal-planning-pret-ecrans`, rouges sur le code d'avant) et les Demandes **I3** (l'export anonymisé remplace les noms de la copie ; essai par un vrai prêt) et **I4** (raison exacte de `projectfile.give`). Relecture adverse (compte rendu `docs/chantiers/controle/revue-2026-11-08-g26-cali.md`) : six constats confirmés corrigés par ORCH, essais rouges d'abord, chacun relu par un sceptique — une copie forgée « jours de départ » vaut « jours non lus » chez tous les lecteurs ; noms lisibles des fériés dans « Voir ce qui voyage » et le bandeau ; phrase juste pour un prêt sans destinataire ; semaine de départ d'un rythme sur deux semaines ; essai « Prolonger » rendu réel ; essais prévus écrits (don définitif, prêt adressé à un autre nom, poste sans 0004, prêts d'avant la mise à jour, charge avec un élément de la corbeille) ; et un constat partagé repris pour son correctif court : `workcal.0004` à identifiant non nul (migration pas encore figée), fichier forgé refusé ; guides 04 et 16 à jour ; essais du bandeau resserrés (mutations prouvées). I7 ratifiée (`f1b-etat-stable`, `t5-modeles-creation` : assertions rendues fausses par la copie, adaptées à juste titre). Preuve sur le produit assemblé (`integ-g26`, tête `20dcb3cc`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 856 réussis, 1 échec (`formats-matrix`, lecteur ODB absent, connu), 73 ignorés, 1 échec attendu ; build ; e2e complet 499 réussis, 6 ignorés, 0 échec.

### Journal du lot CAL-j (session `claude/cal-j-pret-echeance` ; n'écrire qu'ici)

- **Étape 0** (2026-11-08). (1) Tête `26214a85be169ac11ace2f252a1770fce68c059f` (`claude/scr-integration`, commit « D-181 : CAL-j lancé ») ; `git fetch --all --prune` fait ; D-180 clos au journal de CAL-i. (2) Registre : `CAL-JOURS-DE-TRAVAIL` (13 occurrences) et `CAL.pret-echeance` (`REGISTRE_RESPONSABILITES.md:672`, actif) présentes. (3) D-181 relue (`DECISIONS.md:189`) ; la phrase qui lève la condition : « **La Demande 5** (`todayOf` rendait le jour UTC) est l'étape 1a du lot, rouge d'abord à 00:30 heure de Paris : la condition « Demande 5 intégrée avant CAL-j » est levée. » Réponses Q1 (1), Q3 (1), Q4 (a), Q5 (a), Q6 (a) lues (en tête de fiche). (4) `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement. (5) Branches non intégrées : 388 références distinctes de `HEAD` à ce relevé (locales et distantes, `reprise/*` comprises) ; aucune ne porte `clockNow`, `readCalendarOf` ni `counted` dans son `projectfile/relay.ts` ; les commits hors de `HEAD` sur les fichiers du lot (`relay.ts`, `project-relay.ts`, `relay-text.ts`…) sont les commits d'origine de F3, F3B et F1B, déjà intégrés par une autre ligne (aucun contenu neuf) ; `git log --all ^HEAD -S'En retard de'` : mêmes commits. Aucune fonction manquante ailleurs. (6) Liste fermée lue (bloc « CAL-j ») ; exception `projectfile/relay.ts → workcal/read.ts` : une seule entrée, `names: ['carriedStateOf', 'readCalendarOf']` (`check-boundaries.mjs:53`). `node_modules` absent : `npm ci --ignore-scripts` puis `node scripts/ensure-electron.mjs` ; `f3-relais-table` rejoué vert à l'arrivée (7 essais). (7) Annonces P-6 lues : `LIVRAISONS.md:2247` (COORD, S). (8) Assertions rendues fausses, relevées AVANT modification : `f3-relais-table.test.ts:100` (`days: 3` → 1) et `:102` (texte « En retard de 3 jours ») ; `f3-rendre.test.ts:174` et `:176` restent vraies ; `f3-noyau-etats.test.ts:49-64`, `f3-ecrans.test.ts` : phrases sans calendrier, inchangées. Appelants de `projectfile.relays` : 19 fichiers (dont `f3b-fin-de-pret.spec.ts`), aucun autre ne lit `due`. Aucun essai ne pose de fausse `WorkspaceSession` sans `clockNow` qui atteigne `todayOf` (`grep todayOf` : seul `lent-guard.ts:138`). (9) E2e au jour réel : `inDays` en jour UTC dans `f3-relais-projet.spec.ts:103` (réécrit), `f3b-fin-de-pret`, `f3b-pret-confirmation`, `f1b-signature-fichier`, `f3d-retour-lecture-seule` (tous à 5 jours ou plus). (11) Fuseau du conteneur : UTC (`date +%Z`, `TZ` vide) ; `faketime` absent. (10) Fichiers communs : aucun autre écrivain actif ; assertions d'absence recherchées : les seules `not.toContain('jours de travail')` du voisinage (`cal-pret-ecrans.test.ts:124`, `:132`) portent sur l'aperçu du don, pas sur l'échéance ; aucune assertion d'absence ne porte sur `due.text`.
- **Étape 1a, rouges** : `tests/integration/cal-pret-aujourdhui.test.ts`, **8 rouges sur 10, témoins 0 (précondition Paris) et 3 (23:30 Paris)**, tous verts à l'écriture et jamais forcés au rouge. Raison commune des 8 rouges, constatée sur les messages : `todayOf` rend le jour UTC (1 : `2026-07-01` attendu `2026-07-02` ; 2 : `2026-12-01` attendu `2026-12-02` ; 4 et 7 : le don et « Prolonger » acceptent une date d'hier ; 5 : `upcoming` au lieu de `today` ; 6 et 9 : `today` au lieu de `overdue` ; 8 : `overdueDays` ne vaut pas 1).
- **Étape 1a, correctif** : `todayOf` rend `toIsoDate(new Date(session.clockNow()))` (`relay.ts`, import de `toIsoDate`) ; `cal-pret-aujourdhui` **10 verts sur 10** ; rejeu `f3 f3b- f3d- f1b- f2- cal-pret- t12-echeances-pret` (`TZ=Europe/Paris`, `--maxWorkers=2`) : 86 fichiers, 898 réussis, 3 ignorés, 0 échec. `lent-guard.ts` non modifié.
- **Étape 1b, rouges commités avant le code** (aucun fichier de `src/` touché ; vitest, `TZ=Europe/Paris`) : (1) `tests/unit/cal-pret-echeance.test.ts` : **30 rouges sur 36**, 6 témoins verts à l'écriture (« en retard » commence le lendemain, `soonDays` = 3, fin `0001-01-01` → `none`, sans calendrier = résultat d'avant, garde de F3B `overdueDays` 1, aucune lecture de l'horloge) ; raisons constatées : `counted` absent (`relayDue` ignore le calendrier), phrases sans « de travail » ni « tombe un jour non travaillé », et, pour les 12 essais de `pretCalendars`, le module `tests/e2e/helpers/cal-pret-calendrier.ts` absent. (2) `tests/integration/cal-pret-echeance-serveur.test.ts` : **13 rouges sur 18**, 5 témoins (date de fin un samedi acceptée telle quelle ; reprise sans accord par Léa : `none` ; « Rendre » : ligne fermée, `none` ; lire n'écrit rien ; garde de F3B `overdueDays: 3`) ; raisons : la liste compte en jours du calendrier (3, 4, 5 jours au lieu de 0, 1, 2), `counted` absent, aucune phrase « tombe un jour non travaillé ». Les cas « noms » (Paul et Marie nommés et absents le mardi 11), « Marie a noté ses propres jours » et « prêt d'avant la mise à jour » sont rouges pour la même raison (4 jours du calendrier) : ils ne seront verts que par le compte des jours de l'équipe ou portés. (3) `tests/unit/guide-cal-pret-echeance.test.ts` : **6 rouges sur 8**, 2 témoins (aucune clé technique ; aucune apostrophe droite dans les phrases citées) ; raison : le guide dit « En retard de 3 jours » sans « de travail » et ne cite ni la phrase à part, ni la limite. (4) `tests/e2e/cal-pret-echeance.spec.ts` écrit ; son rouge sur le build est constaté plus bas, après l'écriture de l'aide `pretCalendars`.
- **Étape 1b, aide e2e et rouge de l'e2e** : `tests/e2e/helpers/cal-pret-calendrier.ts` (`pretCalendars(J)`, fonction pure) écrit après le commit des rouges ; ses 12 essais passent (**12 verts sur 12**, de 12 rouges « module absent ») ; mutations prouvées : sans les fériés de y+1, **3 rouges** (J = 2031-12-29, 2031-12-31 et l'essai des années) ; sans ceux de y−1, 1 rouge (l'essai des années, aucun J de la liste n'en dépend). **Rouge de l'e2e constaté avant le code** sur le build de la tête après l'étape 1a (`node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs cal-pret-echeance --trace off`, jour réel 2026-11-08) : 15 s, le parcours donne les deux projets par l'écran puis échoue sur la liste de Paul, reçu « Chez Marie jusqu’au 10/11/2026 · À rendre le 10/11/2026 » au lieu de « … : tombe un jour non travaillé (jours de l’équipe) ».
- **Étape 2 (a) noyau** : `project-relay.ts` (`RelayDays`, `RelayDayOrigin`, `RelayCounted`, champs facultatifs `counted`, `off`, `origin` de `RelayDue`, `relayDue(until, today, days?)`), `relay-text.ts` (`dueText`, apostrophe U+2019), commentaires de `soonDays` et `maxYears` ; `cal-pret-echeance` **36 verts sur 36** ; `f3-noyau-etats` et `f3b-noyau-garde` rejoués sans retouche, verts. Une erreur de **mon essai** corrigée (pas du code) : « jamais déplacée » prenait `teamDays(null)` (origine « départ ») pour attendre « jours de l’équipe » ; l'attendu est écrit d'après l'équipe réglée. **(b) serveur** : `listRelays` résout le calendrier par `readCalendarOf(db, null, { asOf, projectId })` (une lecture par projet et par appel, erreur ou origine « personne » → `null`), `due` construit champ par champ, `ProjectRelayView.due.counted` facultatif au contrat ; `cal-pret-echeance-serveur` **18 verts sur 18**, `cal-pret-aujourdhui` 10 sur 10. **(c)** `f3-relais-table.test.ts` : `:100` (`days` 3 → 1, `counted: 'workdays'`) et `:102` (texte « En retard de 3 jours de travail (lundi à vendredi, jours de départ) », `days` reste 3 : mardi 3, mercredi 4, jeudi 5 novembre) — **seules** assertions rendues fausses, comme relevé à l'étape 0 ; `f3-rendre.test.ts:174`/`:176`, `cal-pret-fuites.test.ts:385` vraies sans retouche. `f3-relais-projet.spec.ts` réécrit comme prévu (`inDays` au jour local, calendrier de `pretCalendars` posé sur le seul poste de Paul après `ensureTestVault`, une assertion « À rendre le … » sans « tombe un jour non travaillé »). **(d)** guide 16 : trois passages (bandeau et liste, phrase à part dans « Jours de travail portés par un prêt », puce « Échéance d’un prêt (CAL-j) » des limites) ; `guide-cal-pret-echeance` **8 verts sur 8**, `guide-cal-pret-jours` 8 verts sans retouche.
- **Témoins prouvés par mutation** : « aucune lecture de l'horloge » (`void Date.now()` ajouté à `relayDue` → rouge) ; les cas « noms » et « prêt d'avant la mise à jour » (le nom `'Marie'` passé à `readCalendarOf` à la place de `null` → les deux rouges, hors témoins). **Témoins non prouvés par mutation** (verts à l'écriture, dits tels) : « en retard commence le lendemain » (état), `soonDays` = 3, fin `0001-01-01` → `none`, « sans calendrier = résultat d'avant », garde de F3B, date de fin un samedi acceptée, reprise sans accord et « Rendre » → `none`, « lire n'écrit rien », aucune clé technique et aucune apostrophe droite dans le guide.
- **Étape 3, preuve** (tête de départ `26214a85`, conteneur UTC, `faketime` absent ; les essais fixent Paris eux-mêmes) : `npm run typecheck` 0 erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` et `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement ; vitest ciblé (`cal- f3 f3b- f3d- f1b- f2- guide- t9- t11-ouverture t12-echeances corr-t12 a4- access`) : **221 fichiers, 2 195 réussis, 57 ignorés, 0 échec** ; vitest complet (`--maxWorkers=2`) : **1 279 fichiers réussis, 6 en échec ; 13 836 réussis, 19 échecs, 147 ignorés, 1 échec attendu** — les 19 échecs sont la famille connue du conteneur (lecteur OneNote absent : `documents-one` 4, `formats-pieces` 2, `one-wasm-component` 11, `one-wasm-parity` 2 ; et `formats-matrix` 1), aucun à moi, écrits sans être corrigés ; `node scripts/build.mjs` ; e2e ciblés `cal-pret-echeance`, `cal-pret-jours`, `f3-relais-projet` (2), `f3b-fin-de-pret` (2) : 6 réussis ; **e2e complet sur le build final, après le dernier correctif de `src/`** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs --trace off`, 38,9 min) : **498 réussis, 6 ignorés, 2 échecs connus du conteneur (`documents-one`, `imports-access`)**. Les e2e ciblés de la liste de la fiche non nommés ci-dessus (`f3b-pret-confirmation`, `f3d-retour-lecture-seule`, `f1b-signature-fichier`, `partage-projet`, `m1-mots-refus`, `cal-*`) sont compris dans l'e2e complet, verts. Aucune assertion hors liste n'a été modifiée ; aucune Demande J ne bloque.

2026-11-08 — **Lot CAL-j intégré par ORCH (D-182)**, dernier lot du chantier. Relecture adverse (quatre angles, deux sceptiques par constat ; l'angle du calcul relancé seul) : deux constats confirmés, de texte, traités par ORCH — J1 complétée (« Pendant votre absence » groupe aussi les événements par jour UTC : `project-relay.ts:329`, `relay-messages.ts:268` et `:271-274` ; `inconsistentDates` devra passer au jour local en même temps que `since`) ; guide 16 : avec une copie illisible, seul le retard se compte en jours du calendrier, et la ligne le dit (essai rouge d'abord). Un constat non confirmé gardé en remarque (mots « lundi à vendredi, jours de départ » pour un férié en semaine : ceux de tout le produit ; question de mots au propriétaire). **Demande J2 faite par ORCH** : phrases de transition à jour (l'échéance des prêts compte en jours de travail ; seules les répétitions « tous les N jours » restent en jours du calendrier, F2) ; la transition reste ouverte. Preuve sur le produit assemblé (`integ-g27`, tête `0eb4764b`) : typecheck 0 erreur, frontières conformes, aucun chevauchement ; vitest 13 930 réussis, 1 échec (`formats-matrix`, lecteur ODB absent, connu), 73 ignorés, 1 échec attendu ; build ; e2e complet 499 réussis, 6 ignorés, 1 échec de charge (`cal-pret-jours`, focus clavier après « Reprendre », rejoué seul 3 fois sur 3 vert). Bilan du chantier : `docs/chantiers/controle/bilan-2026-11-08-cal-jours-de-travail.md`.

### Journal du lot CAL-l (session `claude/cal-l-suites` ; n'écrire qu'ici)

(Une ligne par étape.)

2026-11-09 — **Étape 0 (aucun code).** 
- Tête : `7802fd58ac48ad6fbbf814019990907a2693228a` (`claude/cal-l-suites`, créée depuis `claude/scr-integration`) ; elle contient D-183 (`577ac28d`), D-184 (`ad65bfc5`) et D-185 (`7802fd58`) [RELEVÉ `git log`]. `git fetch --all --prune` : 401 branches distantes.
- Environnement : `node_modules` absent au départ ; `npm ci` (375 paquets, 11 s) ; essai de contrôle `t11-dates`, `cal-gestes-ecrans`, `cal-pret-jours` : 3 fichiers, 53 essais verts sous `TZ=Europe/Paris`. Fuseau du conteneur : UTC (`date +%Z`), `TZ` vide : tous les essais fixent `TZ=Europe/Paris`. `faketime` : absent (comme aux lots précédents).
- Registre : ligne `CAL.cadence-jours` (`REGISTRE_RESPONSABILITES.md:673`), passage CH-121 sur `portfolio/service.ts` (`:1225`), ligne du chantier `:247` présentes. `node scripts/controle/check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : « aucun chevauchement trouvé ».
- Décisions relues : D-183 (1) à (4) et D-184 QL-1 à QL-6, fiche `:39-56`, mot pour mot dans la fiche (elles priment) ; D-136 Q1, Q3, Q4 (a), Q5 (a), Q6 (a), `:25-37`. Aucune réponse ne manque.
- P-8 : `git log --all --not HEAD -S` sur `'workday'`, `hors fériés`, `automations.0004`, `modeChange`, `Changer la façon de compter`, `templateAssigneeOf`, `carriedStateOf` : 0 commit. `jours de départ` : 6 commits anciens (CAL-a essais rouges, CAL-d écran, F3D, SM-01, SM-02, CORR-T12), aucun sur les fichiers de la cadence. Commits hors de `HEAD` sur les fichiers du noyau et du serveur des automatisations : anciens (T11b/T11c, SM, CAL-a), non concurrents.
- Frontière : les deux exceptions de `scripts/check-boundaries.mjs` sont présentes (`automations/service.ts` → `workcal/read.ts` : `readCalendarOf` ; `portfolio/service.ts` → `workcal/read.ts` : `readCalendars`, `carriedStateOf`), chacune première et seule de son couple.
- Annonces P-6 de D-185 lues : `docs/coordination/LIVRAISONS.md:2251`.
- Listes énumérées d'avant : `automationsMigrations` = [0001, 0002, 0003] (`t11-migration.test.ts:32`), `migrations-frozen.test.ts` : dernières entrées `automations.0001` à `0003` ; `REPEAT_UNITS = ['day','week','month']` ; contrat `z.enum(['day','week','month'])` (`automations.ts:177`, `:190`) ; types d'unité de l'écran `use-automations.ts:135`, `:140`, `:249`, `:256`.
- Assertions existantes que le lot rendra fausses (relevé par `grep`, **avant** toute modification) : « jours de départ » hors `workcal` : `timeline-messages.ts:56`, `:65` ; `finance/workload.ts:248` ; `relay-text.ts:24` ; guides 04 `:949`, 07 `:64` ; essais `cal-pret-echeance-serveur.test.ts:63`, `:67`, `f3-relais-table.test.ts:100`, `:103`, `cal-pret-echeance.test.ts:125`, `:127`, `cal-planning-ecrans.test.ts:107`, `:114`, `:276`, `:280`, `cal-charge-ecrans.test.ts:74`, `:97`. « jours de l’équipe » (origine du départ) : `cal-gestes-ecrans.test.ts:46`, `:58`, `:64`, `:183` ; `cal-gestes-repetitions.test.ts:59`, `:172`, `:192`, `:297`, `:317`, `:372`, `:378`, `:451` ; `cal-echeance-repetee-jours.test.ts` (intégration `:84`, écran `:78`, e2e `:39`) ; `cal-gestes-jours.spec.ts:93`, `:131`, `:163-164` ; ceux dont rien n'est réglé seront confirmés par exécution en (a). Assertions absentes cherchées : aucun essai ne fige déjà `workday` ni « hors fériés » (0 résultat).

2026-11-09 — **Étape 1 (rouges), huit fichiers sur dix, commités et poussés avant tout code de `src/`** (`TZ=Europe/Paris`, `--maxWorkers=2`, chaque rouge relu pour sa raison ; les témoins sont dits « verts à l'écriture », leur preuve par mutation est faite à l'étape 3 ou écrite en limite).
- `tests/unit/cal-cadence-jours.test.ts` : **45 rouges sur 51**. Raisons : fonction neuve absente (« is not a function » : `nextWorkdayOccurrence`, `planWorkdayOpening`, `isWorkdayOccurrence`, `advanceWorkdayDates`, `templateAssigneeOf`, `modeChangeStart`, `datesDroppedByModeChange`, `judgeModeChange`) ; 1.1 et 1.2 : `'workday'` refusée ; 1.12 : `nextOccurrence('workday')` rend `2026-08-05` au lieu de `null` ; 1.14 : `REPEAT_UNITS` sans `workday`. Témoins verts à l'écriture : 1.1 (`year` refusée), 1.2 (calendrier), 1.13, 1.16 ; 1.17 (les deux helpers de calendriers) est vert parce que le helper est écrit avec lui : à prouver par mutation (non fait à ce stade).
- `tests/integration/cal-cadence-serveur.test.ts` : **44 rouges sur 49**. Raisons : le contrat refuse l'unité `workday` et les champs `modeChangeOn` et `modeChange` (« Paramètres invalides. ») ; 2.3, 2.14, 2.21, 2.22, 2.23 bis : phrase attendue absente ; 2.24 : `VALIDATION` au lieu de `FORBIDDEN` ; 2.17 : pas de `automations.0004` ; 2.17 bis : fichier d'un poste à jour accepté ; 2.27 quinquies : seul le dernier refus manque. Témoins verts : 2.2, 2.3 bis, 2.8, 2.15, 2.16. Montage deviné et à confirmer au vert : rejeu `capture.replay` avec `accountId` du `session.actor`, refus lu dans `sync_ops`, compte limité simulé par `dueDaysFrom({ readsPeople: false })` (sauf 2.24, équipe réelle).
- `tests/unit-web/cal-cadence-ecrans.test.ts` : **37 rouges sur 42** (export absent, ou assertion fausse : `everyText('workday')` rend « Tous les 3 mois », `planDue` calcule 09/08 au lieu de 12/08, `createMissed` appelle `automation.beginRun`). Témoins verts : 3.4 (calendrier), 3.6 (deux), 3.8, 3.14 (sans changement). Limite : rendu statique, sans clic ni focus ; les comptes d'appels de 3.8 et 3.11 sont remplacés par `needsDaysBeforePlan`, `needsDaysForMissed` et `planOpenings`, et prouvés en intégration (2.10).
- `tests/unit/cal-charge-pret.test.ts` : **9 rouges sur 11** (5 et 5 au lieu de 10 et 0, phrases absentes, guides 07, 16 et 04) ; témoins 4.3 et 4.4b. `tests/integration/cal-charge-pret-serveur.test.ts` : **3 rouges sur 9** (5.1, 5.3, 5.4) ; témoins 5.2, 5.5a, 5.5b, 5.6, 5.7, 5.8. Écart à la fiche : 5.5b asserte les jours propres de Marie qui reprend, comme le précédent de `cal-pret-jours`.
- `tests/unit/cal-mots-depart.test.ts` : **4 rouges sur 6** (module `workday-words.ts` absent, 7 anciennes formes en balayage, guides sans la formule) ; témoins 6.4 et 6.5. `tests/unit/guide-cal-cadence.test.ts` : **14 rouges sur 15** ; témoin 7.4. Modules d'écran traités par lecture de leur texte source (aucun import d'écran hors `unit-web`).
- E2e, rouges constatés sur le build de la tête (`node scripts/build.mjs`, aucun code de `src/` changé ; Electron téléchargé par `ensure-electron` après 3 tentatives) : `tests/e2e/cal-cadence-jours.spec.ts` (3 essais, 1 min 25 s) rouge à la première assertion neuve (liste des unités sans « jours de travail » ; `due-repeat-unit` et `due-repeat-every` absents avant la case) ; `tests/e2e/cal-charge-pret.spec.ts` (1 essai, 19 s) : chez Paul l'ancienne étiquette (assertion en `expect.soft`), chez Marie « 5 j » au lieu de « 10 j » ; son onglet « Charge » montre déjà 10 j (vert). Les parties après la première assertion (geste, bandeau « Pas créées », page Journal, W2) n'ont jamais tourné : elles ne seront éprouvées qu'avec le code.
- **Bilan de l'étape 1 : dix fichiers, commités et poussés. Rouges : 45 + 44 + 37 + 9 + 3 + 4 + 14 = 156 en vitest, et les 4 essais e2e (3 + 1), tous rouges.**

2026-11-09 — **Étape 2, reprise (suite de la première session, ORCH accepte l'étape 1, D-185).** `node_modules` perdu avec le conteneur : `npm ci` refait.
- **Écart à la fiche, essai 6.6 corrigé dans un commit à part, avant le code.** L'assertion `expect(g13).toContain('jours fériés')` portait une mauvaise raison : « jours fériés » en minuscules n'existe nulle part au guide 13 (seule la puce « **Jours fériés** » existe, `:289`) ; elle aurait été rouge même après le code. Remplacée par `'**Jours fériés**'` (même sens : la puce reste telle quelle), sans relâcher quoi que ce soit.
- **(a) mots.** `workday-words.ts` (`DEPARTURE_DAYS`), `relay-text.ts`, `finance/workload.ts` (`workloadDaysLabel`, `WORKLOAD_DAYS_TEXT`), `timeline-messages.ts` (`daysSentence`, `barOrigin`), `automation-steps.ts` (`dueCountedNote`), `automation-run.ts` (`originOf` : le départ dit la formule), guides 04 (`:949`, deux passages), 06, 07, 13. `cal-mots-depart` : 4 rouges sur 6 passés au vert (6/6). Assertions existantes mises à jour (les seules rendues fausses, relevées à l'étape 0) : `cal-gestes-repetitions` (8 lignes), `cal-pret-echeance-serveur` (`:63`, `:67`), `f3-relais-table` (`:100`, `:103`), `cal-pret-echeance` (`:125`, `:127`), `cal-planning-ecrans` (`:107`, `:114`, `:276`, `:280`), `cal-charge-ecrans` (`:74`, `:97`), `cal-gestes-ecrans` (`:46`, `:58`, `:64`, `:183`), `cal-jours-equipe-ecran` (`:60`) ; `cal-echeance-repetee-jours` (intégration, écran) inchangés et verts. Dix fichiers voisins : 174 essais verts ; `lint:boundaries` conforme. E2e (`cal-charge-pret.spec.ts:107`, `cal-gestes-jours`, `cal-echeance-repetee-jours`) : à l'étape 3.
- **(b) charge partagée, noyau.** `WorkloadProjectInput.carried` (absent : jours communs ; `null` : ce projet seul en jours du calendrier ; sinon jours portés), deux phrases neuves ; capacité et `days` inchangés. `cal-charge-pret` 4.1 à 4.5 : 5 rouges passés au vert (témoins 4.3, 4.4b restés verts).
- **(c) charge partagée, serveur et guides.** `PortfolioService.workload` : `carriedStateOf` par projet vu, `readCalendars(db, { projectId })` pour un projet porté, `null` si la copie est illisible (jamais les jours de l'espace) ; `access/service.ts` non touché. Guides 07 (« Charge partagée »), 16 `:173`, 04 `:845` (clause « Projet emprunté »). Essais existants mis à jour : `cal-pret-jours.test.ts:364-369` (intitulé et assertion : « Projet emprunté « » dans la réponse), `guide-cal-pret-jours.test.ts:31-33`. `cal-charge-pret` 11/11 ; `cal-charge-pret-serveur` 9/9 (3 rouges passés au vert : 5.1, 5.3, 5.4) ; `cal-pret-jours`, `cal-charge-serveur`, `cal-charge-fuites` verts (51 essais) ; `portfolio`, `access`, `finance`, `acces-fuites-charge`, `sec2a` verts. E2e `cal-charge-pret` : à l'étape 3.
- **(d) barrière de version.** `automations.0004_barriere_jours_travail` (index `automation_card_repeats_unit`, sans table ni colonne), figée dans `migrations-frozen` (empreinte `3e167485…91d7`) ; `t11-migration` (intitulé `:31`, listes `:32` et `:69`). `migrations-frozen`, `t11-migration`, `f1a-sans-migration`, `sm02`, `sm11` : 10 fichiers, 218 essais verts. Le rouge 2.17 (barrière) reste à confirmer au vert avec le serveur (g). Montage du fichier de projet « deviné » : à relire en (g).
- **(e) noyau de la cadence.** `automation-dates.ts` : `REPEAT_UNITS` à quatre unités, `repeatModeOf` (`switch` exhaustif), `nextWorkdayOccurrence`, `advanceWorkdayDates`, bornes ; les cinq fonctions du calendrier rendent `null`, `-1` ou `false` pour `workday` (`periodsLater` lève seulement en cas d'appel non gardé : aucune fonction exportée n'y arrive). `automation-repeat.ts` : borne de `validateRepeat`, `isOccurrenceOf` et `planOpening` gardés, `planWorkdayOpening`, `isWorkdayOccurrence`, `templateAssigneeOf`, `modeChangeStart`, `datesDroppedByModeChange`, `judgeModeChange` et leurs phrases. `cal-cadence-jours` : 45 rouges sur 51 passés au vert (51/51, 1.17 inclus : sa preuve par mutation reste à l'étape 3) ; `t11-dates` et `t11-repetition` verts (72 essais). Le typecheck des sources ne rougit plus que sur les écrans et le contrat, qui suivent en (f) et (h).
- **(f) contrat.** `unit: z.enum(['day','workday','week','month'])` dans `automation.saveRepeat` et `automation.setDueRepeat`, `modeChangeOn` (date, facultatif) et `modeChange: z.literal(true)` (facultatif) ; commentaires des deux `unit` ; aucune méthode, aucun autre champ.
- **Écarts à la fiche, deux essais de l'étape 1 corrigés dans un commit à part, avant le code de (g)** (montage deviné faux, aucune assertion relâchée). 2.14 bis : le 2999-12-29 est un dimanche (la première date y est gardée et le mardi 31, deux jours de travail après, est une vraie date de la suite) ; le montage prend le lundi 2999-12-30, où le 31 n'est pas une date. 2.26 : A et B tiraient tous deux sous les schémas d'avant, que le point (même processus) appliquait aussi, si bien que rien n'arrivait à B ; comme dans `b2-champs-deux-postes`, A pousse d'abord, seul B tire sous le contrat ancien.
- **(g) serveur.** `automations/service.ts` : `beginRepeatRun` (calendrier résolu par `readCalendarOf` pour la personne du modèle `templateAssigneeOf`, jours portés pour un projet emprunté, `isWorkdayOccurrence` avec les dates déjà faites ; copie illisible : `carried_unreadable` propagé ; autre échec de lecture : refus net) ; `saveRepeat` et `setDueRepeat` : `judgeModeChange` à l'origine et au point (`decides = !(replayed && replaySource === 'received')`), jour du geste proche de l'horloge à l'origine seulement, avance partie de la carte lue dans `automation_due_occurrences`, borne 2000–2999 de l'échéance de la carte, résumés neufs sous les types `automation.repeat_saved` et `automation.due_set` (aucune date). `cal-cadence-serveur` : 41 essais verts sur 49 (2.1 à 2.9, 2.14 à 2.22, 2.24, 2.25 hors premier tiret, 2.26, 2.27 : verts, ce qui couvre aussi 2.17 et 2.17 bis, la barrière) ; les 8 restants (2.10 à 2.13, 2.23, 2.25 premier tiret) passent par l'écran, vert en (i). `t11-*`, `recovery-fields-inventory`, `journal-csv-libelles`, `b2-champs-deux-postes`, `f3b-garde-inventaire`, `cal-echeance`, `cal-gestes`, `access` : 33 fichiers, 318 essais verts (aucun libellé, champ de récupération ni droit neuf).
- **Écarts à la fiche, trois essais corrigés dans un commit à part avant le code d'écran qui les passe au vert** (montage deviné faux ; aucune assertion relâchée). 3.5 (« fait le 05, mardi 11 ») : le champ « Responsable » du type du montage porte la valeur par défaut Claire (mardi 11 fermé) ; un modèle sans responsable compte donc avec Claire (QL-1), l'essai pose Paul dans le modèle pour viser les jours de l'équipe. 2.11 et 2.11 bis : une personne n'a l'origine « jours de Claire » (ou de Basile) que si une ligne de jours est notée pour elle ; le montage la note après la partie « compte limité ». 2.25 course 1 : le refus du point n'annule pas la mise en pause écrite localement sur B, et le changement de A ne porte pas `paused` : B reçoit bien l'unité, le nombre et la première date de A (assertés égaux), la phrase et la ligne refusée sont assertées, et le `paused` resté sur B est figé comme constat (Demande L2).
- **(h) écrans de création, (i) ouverture et avance, (j) geste « Changer la façon de compter… » : écrits ensemble, un seul commit** (les trois partagent les fichiers de messages et d'aperçu, et aucun ne compile seul : la fiche dit d'ailleurs que (d) à (k) ne s'intègrent qu'ensemble). (h) : `RepeatEditor` (quatre unités à la création, une seule famille en modification, phrase du mode), `DueRepeatSection` (cadence avant la case, mêmes `data-testid`, unités du même mode une fois cochée), types de `use-automations.ts`, messages. (i) : `planOpenings` (jours lus par `ctx.dueDays` pour la personne du modèle `templateAssigneeOf`, plan enchaîné, compte qui ne lit pas la personne : aucune date, aucune manquée, phrase entière dite par `notApplicable` avec le drapeau `said`), `needsDaysBeforePlan` et `needsDaysForMissed` (deux lectures des jours, `loadDueDays(scope.me ?? '', today, cur.projectId)` : le balayage de `cal-pret-chargeurs` reste vrai sans retouche), `createdDetails` (« La date de … est comptée en jours de travail … »), `planDue` (jours de la personne de la carte créée, `counted`), `dueAdvanced` (origine), `templateAssignee` délègue à `templateAssigneeOf`. (j) : `automation-mode-change.ts` (aperçu pur, deux confirmations à UN appel), `RepeatModeChangeDialog` et bouton `repeat-mode-change` sur la ligne (hors de la fenêtre « Modifier », sous `canEdit`), `DueModeChangeDialog` et bouton `due-mode-change` (sous `canSet`, série en service), `createMissed` sans date d'avant la première date relue (« Pas créées : … »), `modeChangeOn` et `modeChange` transmis par `use-automations.ts`. Assertion existante mise à jour : `cal-gestes-ecrans.test.ts:117-119` (`REPEATS_HELP`). `cal-cadence-ecrans` : 37 rouges sur 42 passés au vert (42/42) ; `cal-cadence-serveur` : 49/49 (2.10 à 2.13, 2.23 et 2.25 premier tiret verts avec (i)) ; `tests/unit-web`, `t11-*` et `cal-*` (unitaires, intégration) : tout vert sauf `guide-cal-cadence` (guides, (k) et (l)) ; `typecheck` sans erreur sur sources et essais, `lint:boundaries` conforme. E2e (`cal-cadence-jours`, `t11-echeance`, `t11-repetition`) : à l'étape 3, sur le build final.
- **(k) guides de la cadence.** Guide 04 : « Échéance qui se répète » (`:795`, cadence choisie avant la case, la façon de compter, la personne de la carte suivante, le début, « Changer la façon de compter… », compte qui ne lit pas les jours, mise à jour des postes) et « Cartes qui se répètent » (la dernière phrase de `:812` remplacée, deux puces : « Tous les N jours de travail » et « Changer la façon de compter »). `guide-cal-cadence` 7.1 (6 essais) et 7.4 (témoin) verts : 7 sur 15 ; les huit autres (7.2, 7.3) relèvent de (l).
- **(l) phrases de transition (à moi, en fin de lot, textes de la fiche mot pour mot).** `TEAM_PHRASE` et son commentaire, `ONLY_RECORDED_NOTE`, commentaire de tête de `WorkDaysPage.tsx`, guide 13 (« Limite actuelle » : « les **répétitions « tous les N jours de travail »** », ce qui reste en jours du calendrier, phrase « Mettez tous les postes et le point de synchronisation à jour… » (R2-7) ; phrase de l'équipe en gras), guide 04 `:845` (« Limites actuelles » : plus de « ne les comptent pas encore » ni de « en attendant une décision »). `TEAM_DEFAULT_NOTE` et `COPY_NOTE` non touchées. Assertions existantes mises à jour (les seules rendues fausses) : `cal-gestes-ecrans` (`:120-132`), `cal-jours-equipe-ecran` (`:39-69`, hors `:60`), `guide-cal-pret-jours` (`:34-36`), `cal-jours-equipe.spec.ts:50` (e2e : à l'étape 3). `guide-cal-cadence` 15/15 (14 rouges sur 15 passés au vert, témoin 7.4 resté vert) ; 25 fichiers `unit-web`, `unit/cal-*` et `unit/guide-*` : 490 essais verts. ORCH relit ces phrases à l'intégration.
- **Étape 3, preuve** (tête `db53f90` pour le code ; `TZ=Europe/Paris`). `npm run typecheck` : 0 erreur (sources et essais) ; `lint:boundaries` conforme ; `lint:overlaps` et `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement. Vitest `tests/unit`, `unit-web`, `qualite`, `security` (`--maxWorkers=2`) : 7 822 réussis, 51 ignorés, 14 échecs, tous des familles connues du conteneur (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2). Vitest `tests/integration` : 6 200 réussis, 96 ignorés, 5 échecs connus (`documents-one` 4, `formats-pieces` 1). `node scripts/build.mjs` : ok. E2e ciblés de la fiche (17 fichiers, 30 essais) : 30 réussis (3,2 min). **E2e complet sur le build final, après le dernier correctif** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : 501 réussis, 6 ignorés, 3 échecs : `documents-one` et `imports-access` (lecteur OneNote et Access absents, connus) et `cal-charge-pret`, **instabilité de charge** (échec à `getByRole('heading', { name: 'Déménagement' })` après la navigation au clavier chez Marie, pendant l'e2e complet) ; rejoué seul trois fois : 3 réussis sur 3 (7,0 à 7,2 s).

2026-11-09 — **Relance 1 (D-186), R1 [bloquant ; `conformite-1`].** Fusion `git merge --no-ff origin/claude/scr-integration` (tête `90a9991a`) : sans conflit. `npm ci` refait (node_modules perdu). Branche locale en retard sur `origin` (`2ea4a1b` → `c0e5eca7`) : avancée en avance rapide avant la fusion.
- **Rouges d’abord** (`98b23a9`, `cal-cadence-serveur` 2.28, vrais modules, `pairWorld` de `t11-montage`, trois applications) : *carte* (course 2) : A change avec la requête de `previewRepeatModeChange` lue sur `automation.list` de A (`paused: false` compris, `modeChangeOn` 12) pendant que B a créé la carte du 12 ; le point refuse (« a changé entre-temps ») ; rouge à `run.realigned` (prémisse « une écriture `saveRepeat` refusée chez A » vérifiée juste avant) ; *échéance* (RC1-7) : B avance la série, A change avec `previewDueModeChange` ; même rouge. Prédicat : 3 rouges (« isModeChangeOperation is not a function »).
- **Correctif** : `isModeChangeOperation(method, params)` (pur, `automation-repeat.ts`) ; `sync/service.ts` (passage CH-122) : dans la branche du refus de l’envoi, un refus `VALIDATION` sans conflit d’une opération marquée compte, puis `noteModeChangeRefused` (même `realign_requested` que `noteRealignRequired`, événement `sync.realign_required` avec `modeChangesRefused`, réalignement en fin de la même synchronisation) et une phrase du message de synchronisation (« N changement(s) de la façon de compter refusé(s) par le point : la copie reprend l’état du point, l’écriture refusée est gardée dans le dossier de récupération »). Aucune autre ligne de ce module n’est touchée.
- **Vert** : 2.28 (carte et échéance : lignes de A, du point et de B identiques, date de la cadence refusée réclamée par A refusée à l’origine, point : cartes du 03, 06 et 12 seulement, entrée `operation`/`refused` au dossier de récupération de A pour chaque méthode, message dit). `sync`, `realign`, `recovery` : 82 fichiers, 795 essais verts.
- **Témoins** (verts à l’écriture) : refus d’une écriture sans marque (B met en pause avec l’ancienne unité) : ni réalignement, ni `realign_requested`, ni événement ; refus `FORBIDDEN` d’un changement marqué (droit retiré) : ni réalignement par ce chemin, ni événement. **Mutations** (annulées, `git diff` vide sur `src/` hors correctif) : (1) prédicat `automation.*` toujours vrai → rouges : les deux essais du prédicat « sans marque » et « autre méthode », et le témoin sans marque ; (2) retrait de `code === 'VALIDATION'` seul → témoin FORBIDDEN **resté vert** (le conflit « droit retiré » suffit : `!r.conflict` couvre ce cas) ; (3) retrait de `code === 'VALIDATION' && !r.conflict` → témoin FORBIDDEN rouge ; (4) retrait de `!r.conflict` seul → vert. **Limite écrite** : la condition `code === 'VALIDATION'` n’a pas de témoin distinct (un refus `FORBIDDEN` sans conflit ou `INTERNAL` d’une opération marquée n’est pas produisible avec les vrais modules).
- **Point ancien (lu, non essayé)** : un point resté ancien refuse `modeChangeOn` / `modeChange` par un `VALIDATION` de schéma strict (clé inconnue) : l’auteur est donc réaligné lui aussi, sur la copie de ce point. `alignPreparedSchema` (`sync/realign.ts:794-815`) applique d’abord les migrations de ce poste (dont `automations.0004`, un index seul) à la copie servie : le réalignement n’est pas refusé par la migration absente. Un vrai point d’avant n’est pas observable dans le conteneur : limite (L4 corrigée : le changement refusé par un point ancien ne « reste » plus sur le poste, il va au dossier de récupération).
- **Typecheck** : `tsc -p tsconfig.web.json` : 0 erreur ; `tsc -p tsconfig.node.json` : 58 erreurs de types DOM (10 dans `src/renderer/api/client.ts`, 48 dans `tests/e2e/*.spec.ts`) **introduites par la relance 1** : le commit `98b23a9e` a fait importer `views/automation-mode-change.ts` par `tests/integration/cal-cadence-serveur.test.ts` (fichier du lot), et ce module importait le type `AutomationsUi` de `use-automations.ts`, donc `api/client.ts` et React, dans le programme de `tsconfig.node.json` ; 0 erreur à la tête de départ (`d458cd3c`) et en `c0e5eca7` ; corrigées par ORCH en `7c45555c` (type local `ModeChangeSender`), 0 erreur depuis. Le typecheck complet doit rester à 0 à chaque commit (relance 2, Q5) ; TypeScript 7.0.2 installé par `npm ci`. [Corrigé en relance 2 : la rédaction d'origine attribuait ces erreurs à l'environnement.]

2026-11-09 — **Relance 1, R2 à R6 (écrans et calcul).** Rouges d’abord (commit `Relance 1, R2 à R6 : rouges`, constatés pour la bonne raison : bouton sans `disabled`, `dueToggleState` absent, raisons sans point, phrase du mode absente, `ok: false` au lieu des dates du jour) puis correctifs, un seul commit de code.
- **R2** : `DueRepeatSection` : `due-mode-change` grisé (`disabled`, `aria-describedby`) sans échéance, `DUE_NEEDS_DATE` dite aussi quand une série existe sans date (sous `canSet`) ; `openMode` ne fait rien sans échéance ; un effet remet `mode` à `null` dès que la fenêtre ne peut pas s’afficher.
- **R3** : `dueToggleState` (pur, exporté) : case grisée à la création tant que le nombre est invalide, `RULE_EVERY_MESSAGE` dite ; le clic n’envoie plus jamais `1` à la place ; décocher une série reste possible. Écran : essais de l’état pur (le rendu statique ne tape pas dans le champ) ; l’e2e du nombre invalide est ajouté à R12.
- **R4** : `planDue` (branche jours de travail) : les trois raisons de refus prennent leur point final (`ended`) ; `dueRefused` inchangé ; essai 3.9 corrigé (la raison porte son point) ; deux essais R4 par `planDue` puis `dueRefused`.
- **R5** : `DueRepeatSection` dit la phrase du mode (`due-repeat-mode`, constantes de `automation-repeat-messages`) sous la cadence quand une série est réglée et que le compte peut régler.
- **R6** (retenu par ORCH) : `pendingWorkdays` : `next === null` avec des dates déjà dues rend ces dates ; `WORKDAY_NONE_MESSAGE` seulement sans date due (l’avance de l’échéance et `modeChangeStart` gardent la phrase). L’aperçu du geste (`previewRepeatModeChange`) dit la vraie raison (`dropped.why`) hors le seul cas « jours non lus ». Essai 1.11 revu (première date 2999-12-30 : la date est due) ; cas neuf « absence jusqu’au 31/12/2999 » (dernière carte le 05 → date 07, manquée 06 ; rien dû → la phrase des bornes ; dates perdues d’un changement) ; témoin serveur 2.7 ter (le serveur accepte déjà ces dates, verts avant et après).
- Vitest `tests/unit/cal-cadence-jours` et tout `tests/unit-web` : 233 fichiers, 2 449 essais verts ; `tsc -p tsconfig.web.json` : 0 ; `lint:boundaries` conforme.

2026-11-09 — **Relance 1, R7, R8, R9, R10 (textes).** Rouges d’abord (commit « R7 et R10 : rouges des guides » : 6 rouges, chacun pour la phrase fausse ou absente), puis les guides.
- **R7** : guide 13 `:265` (la promesse du refus ne vaut que pour l’autre façon de compter ; deux gestes de retard : la modification est acceptée et réécrit la répétition avec ses valeurs ; un point ancien : le changement revient à l’état du point, la répétition neuve reste chez l’auteur), guide 04 (« Changer la façon de compter » : le refus du point réaligne la copie et garde l’écriture au dossier de récupération ; même promesse corrigée), L2 et L4 corrigées. **Limite écrite et à dire** : un poste en retard de deux gestes réécrit la répétition (D-60 (1)) ; la refuser demanderait une trace du dernier geste, que la barrière « sans colonne » exclut (décision d’ORCH). Essai témoin 2.7 quater (cas J1) : vert à l’écriture (jours → jours de travail → semaines, puis rejeu « point » d’une modification « jours » : acceptée, répétition réécrite).
- **R8** : 2.25 course 1 rejouée avec la vraie requête (`previewRepeatModeChange` lu sur `automation.list` de A, `paused: false`) : les trois copies convergent (`workday`, 2, 10/08, `paused` 0) ; la phrase de L2 sur la pause « restée appliquée » est retirée (elle ne valait que pour un geste sans `paused`, ou un poste ancien : L4). Le titre de l’essai change en conséquence ; l’ancienne assertion (`paused: 1` chez B) disparaît parce qu’elle était fausse pour le produit.
- **R9** : L5 et les Limites : la sonde porte sur « un jour passé **ou l’un des deux jours suivants** » (`TODAY_SKEW_DAYS` = 2 ; le serveur juge ensuite la date avec les jours de la personne) ; à dire au propriétaire avec la limite (h). Aucun code.
- **R10** : guide 16 `:318` (passage accordé) : la dernière phrase de la puce « Échéance d’un prêt (CAL-j) » est récrite (mêmes mots que les guides 04 et 13) ; guide 04 `:812` : liste des réglages « tous les N jours, jours de travail, semaines ou mois » ; guide 07 `:69` : « sous le tableau, dans « Règles de calcul » » et « un prêt fait avant la mise à jour qui fait voyager les jours de travail (chapitre 16, « Jours de travail portés par un prêt ») » ; `guide-cal-cadence` : balayage de tout `docs/guide` contre sept phrases fausses ; `cal-charge-pret` 4.6 : assertion du guide 07.

2026-11-09 — **Relance 1, R11 (journal), trois entrées d’après coup.** Les lignes de l’étape 0 et de l’étape 2 ne sont pas réécrites (la chronologie reste celle qui a été vécue) ; ces entrées les complètent.
- **Étape 0, point 11, lectures faites après coup (`conformite-4`).** Le point 11 de l’étape 0 demandait des lectures que le journal de l’étape 0 ne porte pas ; les voici, avec ce qu’elles donnent.
  - *Sort, chez l’auteur, d’une opération que le point refuse définitivement* (`sync-server/authority.ts:812-836`) : `port.replay` rend `!r.ok` ; après `dependentRefusal` et `decidedProposalConflict`, `conflictOfRefusal(op, code)` rend `null` pour un refus `VALIDATION` ; le poste (`sync/service.ts`, branche du refus de l’envoi) passe l’opération à l’état `refused` (« refusée par le point (conservée ici, non synchronisée) », `core/sync/journal.ts:59`), **sans rien défaire de l’écriture locale**. Conséquence pour le geste : un changement de la façon de compter refusé par le point restait écrit chez son auteur. C’est le défaut `conformite-1`, que cette lecture, faite en son temps, aurait révélé ; corrigé en R1.
  - *Poste sans `automations.0004` devant la copie servie* : `alignPreparedSchema` (`sync/realign.ts:794-815`) applique d’abord à la copie servie les migrations de ce poste ; un espace dont une migration est inconnue du poste est refusé (`WORKSPACE_TOO_NEW`, `db/migrations.ts:1-5`) : « ne rejoint pas l’équipe » est confirmé (essais 2.17 et 2.17 bis).
  - *Phrase exacte du guide 13 (R2-7)* : « Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter d’une répétition : … » ; elle est corrigée en R7.
  - *Ce que voit l’auteur d’un changement refusé* : la phrase du point, dans l’état « refusée » de la synchronisation ; avant R1, rien d’autre n’était dit et la copie gardait l’écriture. Les essais 2.26 et 2.27 reprennent le récepteur à contrat ancien de `b2-champs-deux-postes.test.ts:129-160` (schémas d’avant recopiés) et le rejeu de source « point » par `capture.replay`.
  - *Bandeau d’ouverture* : `note` est un état de `useOpenRepeats` (`use-open-repeats.ts:107`), non lié à la fenêtre « Automatisations » : il reste affiché quand on la ferme.
  - *`collectProject`* (`projectfile/select.ts:331`, `:338`) lit toutes les colonnes d’une table reprise, sauf `events.seq` : la raison « pas de colonne neuve » est confirmée.
  - *Journal et CSV* : `automation.repeat_saved` (« Carte qui se répète modifiée ») et `automation.due_set` (« Échéance qui se répète réglée ») ont déjà leur libellé (`action-labels.ts:182`, `:188`) ; aucun libellé neuf (`journal-csv-libelles` vert).
  - *Non relu après coup* : la méthode des e2e de charge (`cal-charge-jours.spec.ts`, `cal-pret-jours.spec.ts`). La durée de `cal-pret-jours.spec.ts` est donnée à la preuve finale.
- **Relevé tardif des assertions rendues fausses (`mots-guides-8`).** Nommées d’avance par la fiche (étape 0 point 8 et bloc CAL-l) mais non relevées au journal avant leur modification, elles n’apparaissent qu’aux puces de l’étape 2, dans le commit même de la modification : en (a), `cal-jours-equipe-ecran.test.ts:60` (que la ligne de l’étape 2 (a) dit « relevée à l’étape 0 » : elle ne l’était pas) ; en (c), `cal-pret-jours.test.ts:364-369` et `guide-cal-pret-jours.test.ts:31-33` ; en (h), `cal-gestes-ecrans.test.ts:117-119` (`REPEATS_HELP`) ; en (l), `cal-gestes-ecrans.test.ts:120-132`, `cal-jours-equipe-ecran.test.ts:39-69` (hors `:60`), `guide-cal-pret-jours.test.ts:34-36` et `cal-jours-equipe.spec.ts:50`. Aucune assertion n’a été modifiée hors de la liste fermée.
- **Correction d’une affirmation (`couverture-10`).** Les lignes de l’étape 1 (partie écrans) et de l’étape 2 (i) disent que les comptes d’appels de 3.8 et 3.11 sont « prouvés en intégration (2.10) » : **c’est faux.** 2.10 passe à `runOpening` un contexte qui porte déjà ses jours, sans `use-open-repeats` ni `loadDueDays`, et ne compte rien. Seuls les prédicats `needsDaysBeforePlan` et `needsDaysForMissed` et `planOpenings` sont essayés ; le comptage des lectures des jours aux trois chemins (ouverture, « Créer aussi les cartes manquées », fenêtre du geste) est repris en R12 (`ecrans-6`), ou écrit en limite.

2026-11-09 — **Relance 1, R12 et R13 (essais faibles, témoins).** Travail réparti entre six sessions de travail (une branche de travail chacune, fusionnées dans cet ordre : mots et guides, noyau, serveur 1, serveur 2, charge, écrans). Chaque assertion neuve est rouge à une mutation de `src/` (ou du helper, ou du guide), annulée ensuite ; `git diff --stat src` vide vérifié après la fusion. Les attendus sont recomptés à la main. **Écart de source** : le compte rendu g28 est tronqué (« … ») dans plusieurs « Correction d’un sceptique » et ne contient pas l’identifiant `couverture-15` : les cas de `couverture-15` et certaines valeurs de 1.20 sont écrits d’après la fiche et les valeurs lisibles.
- **`cal-cadence-jours`** (64 essais). *noyau-1* : 1.4 bis (`wd(5,'2026-08-31')` dernière carte 10/08 → `due` 31/08, `missed []` ; `wd(5,'2026-09-01')` → `due` 01/09 puis 08/09 avec `missed ['2026-09-01']` ; 20/08 → rien), 1.9 bis, 1.20 bis. Mutation : `lastDone >= r.firstOn` retiré (`pendingWorkdays`) → 5 rouges ; `d >= reference` retiré (`isWorkdayOccurrence`) → 1.9 bis rouge. *Limite* : le cas en jours du calendrier de 1.20 bis (`cal7`) est un témoin, le mutant équivalent de `planOpening` (`lastDone < firstOn ? 0 :`) ne rougit pas (`lastIndexOnOrBefore` rend −1). *noyau-3, couverture-13* : J de 1.17 ajoutés (cadence 2031-12-28, 29 et 31 ; charge 2031-12-17, 22 et 24) ; mutation du helper : fériés retirés pour `[y]` seul, `[y-1, y]`, `[]` → rouge (cadence et charge) ; l’ancienne version de l’essai reste verte sous ces variantes (contre-preuve) ; `[y, y+1]` est un mutant équivalent (l’année précédente n’entre jamais dans la fenêtre). *couverture-15* : 1.21, changement marqué sur une répétition absente ou illisible, y compris l’échéance illisible avec avance partie de la carte ; quatre mutations de `judgeModeChange` rouges.
- **`cal-cadence-serveur`** (63 essais). *serveur-3, serveur-5* : 2.3 ter, 2.21 bis, 2.27 « reçu » : un rejeu « reçu » s’applique tel quel (opération marquée que le point refuse en MOVED, opération non marquée, `setDueRepeat` dans l’autre mode) ; mutation `decides → true` → rouges 2.3 ter, 2.21 bis, 2.27 reçu (le 2.21 d’origine reste vert, comme dit). *serveur-4, couverture-8* : premiers tirets de 2.25 et de 2.27 ; mutations : `first_on = first_on` (2.25 premier tiret rouge), double mutation `lastOn → null` et conflit de `beginRepeatRun` retiré (une seule des deux gardes ne suffit pas : **limite**), `modeChanged → false` (2.27 premier tiret rouge). *serveur-6* : `refusal()` rend `details` et `json` ; 2.5 asserte que le JSON du refus du 05 ne contient ni 04 ni 06 ; deux mutations de fuite rouges. *serveur-14* : 2.8 bis (11 et 10 refusés en jours de travail, 07 accepté) ; mutation `if (false)` rouge. *serveur-15* : `firstOn` de la course 3 recompté à la main : 12/08 ; mutation double de `isWorkdayOccurrence` rouge (le 11 départage ; **limite** : une seule des deux lignes ne suffit pas). *couverture-7* : 2.26 suit six opérations de A par id jusqu’à `sync_received` de B (quatre `failed`, deux `applied`) ; mutation du contrat ancien (plus permissif) rouge, l’ancien `failed.length > 0` serait resté vert. *couverture-9* : 2.26 ter départage 15 et 21 (24 refusé, 25 accepté) ; mutation rouge. *serveur-7, couverture-11, serveur-8* : 2.22 compare l’empreinte après chaque refus (horloge : après `restoreRepeat`), PAST isolée et MOVED isolée ; six mutations (écriture dans une transaction séparée après chaque refus), trois de `judgeModeChange`, rouges. *serveur-9, couverture-14, serveur-10* : 2.10 asserte `counted = { origin: DEPARTURE_DAYS, nonWorkday: false }` et la phrase exacte ; 2.11 `not.toMatch` ; 2.13 et 2.13 ter (sans responsable : 11/08, origine du départ ; Claire) ; la raison « jours non lus » vaut `DUE_DAYS_UNREAD` **suivi d’un point** (effet de R4) ; sept mutations rouges. *serveur-12, couverture-12* : 2.17 ter, espace avec données (trois répétitions, une exécution, une série) rouvert avec les modules à jour : tables, `sqlite_master` entier sans filtre de nom, `canonicalRows` ; mutations `UPDATE` dans la migration → seul 2.17 ter rouge ; table en plus → 2.17 et 2.17 ter ; l’égalité de l’état commun n’est pas prouvée indépendamment (**limite** : dérivée des mêmes lignes). *Non fait* : les phrases « version plus récente » / « plus ancienne » de 2.17 bis (volet de `couverture-12`) : limite. *R13* : 2.2 (mutation de `isOccurrenceOf`), 2.3 bis (`same` par unité), 2.8 (deux gardes de début de suite redondantes : mutants équivalents), 2.15 (écriture dans `list`) prouvés ; 2.16 : le seul essai en unité `day` ne peut rougir (aucun chemin n’y lit de dates de personne), une seconde jambe en jours de travail est ajoutée (mutation : date du 13 dans le refus → rouge) ; la ligne `list()` seule n’est pas prouvée.
- **`cal-cadence-ecrans` + e2e `cal-cadence-jours`** (62 essais unit-web, 3 essais e2e). Méthode : crochets React tenus à la main (technique de `sm11-versions-ecrans`), composants appelés comme fonctions, vrais gestionnaires appelés. *ecrans-3, couverture-5* : personne et jours lus par le vrai `openMode` (panneau et section) : une lecture, bon projet, `who` = Claire (champ absent), Paul, modèle introuvable, jours non lus ; sept mutations rouges. *Limite* : un `responsable: ''` (vide) donne `who = null`, non asserté. *ecrans-5, couverture-17* : « Annuler » et Échap n’envoient rien, par appels réels du gestionnaire (unit-web) et par l’e2e (espion sur le canal IPC : aucune écriture, historique inchangé, focus rendu au bouton) ; mutations unit-web (neuf) et e2e (E1, E2, E5, E6, E7) rouges. *ecrans-6* : `use-open-repeats` appelle `needsDaysBeforePlan` avant `planOpenings` et `needsDaysForMissed` avant `createMissed`, avec le bon projet (lecture du texte source, **fragile à un renommage**) ; quatre mutations rouges. *ecrans-7* : détection des mots interdits avec bornes Unicode (`év[éè]nements?` détecté ; l’ancien `\b` ne le voyait pas) ; **à dire** : le motif `\b…\b` reste dans `t11-echeance-ecrans`, `t11-repetition-ecrans`, `t11-textes` (hors liste). *ecrans-4* : `MIDNIGHT_WAIT = 10 min + 5 s` compris dans les trois délais (essai de lecture du texte de l’e2e + mutations) ; **jamais lancé à 23 h 55**. *R2 et R3 en e2e* : 0 dans `due-repeat-every` → case grisée, phrase des nombres, aucun `setDueRepeat` ; échéance vidée → `due-mode-change` grisé et phrase dite ; mutations E3 et E4 rouges. *R13* : 3.4, 3.6 (deux), 3.8, 3.14 durcis (des mutations survivaient) puis prouvés. *Non fait* : *couverture-18* et *mots-guides-3* (essai unit-web de `dueSaid` et `dueOffDays` avec la formule du départ) : écrits en limite ; la regex de `cal-mots-depart` (`default…DEPARTURE_DAYS`) est donc conservée.
- **`cal-charge-pret-serveur`, e2e `cal-charge-pret`** (23 essais vitest). *charge-2* : 5.1b (Claire absente les 13 et 14, capacité 5 → cellules [10, 0], capacité de cellule 3, jours de la personne) ; deux mutations rouges (5.1 reste vert : cas dégénéré confirmé). *charge-1* : 5.7 renforcé (compte lecteur partiel, élément caché, recalcul du filtre) ; trois mutations rouges. *charge-3* : 5.9 compte les lectures sans mesure de temps (1 lecture commune, 2 par projet prêté, 3 `carriedStateOf`) par espions sur `readCalendars` et `carriedStateOf` ; deux mutations rouges ; l’optimisation « calendrier porté construit depuis la lecture commune » n’est pas faite (code, hors liste). *E2e* : étiquette « jours de l’équipe » sous Claire chez Marie, phrase « Projet emprunté… » masquée puis visible après ouverture de « Règles de calcul » au clavier, délais avec la garde de minuit ; trois mutations (reconstruction à chaque fois) rouges. *R13* : 4.3, 4.4b, 5.2, 5.5a, 5.5b, 5.6, 5.7, 5.8 prouvés.
- **`cal-mots-depart`, `guide-cal-cadence`** (26 essais). *mots-guides-1* : 6.6 fige la puce des fériés entière. *-2* : chaîne source retirée (valeurs rendues par les essais d’écran). *-4* : 6.4 bis (chemin du départ par `distributeLoad`, `computeWorkloadDetailed`, `dueText`) ; mutation `days === undefined ? null` rouge. *-5* : passages du guide 04 coupés aux sections (`\n### `) ; mutations (accent grave, nom de méthode) rouges. *-6, couverture-20* : personne de la cadence (QL-1) et du compte limité par expressions régulières (celles de l’échéance écrites d’après le guide, la correction du sceptique étant tronquée) ; quatre mutations rouges (deux rougissent la même assertion sans isoler laquelle). *-7* : commentaire de `TEAM_PHRASE` et de `WorkDaysPage` (« transition close ») ; cinq mutations rouges. *R13* : 6.4 (prouvé par 6.4 bis), 6.5, 7.4 prouvés.
- **Instabilité** : l’e2e `cal-charge-pret` échoue environ une fois sur deux ou trois au même pas (titre « Déménagement » après la navigation au clavier chez Marie), aussi sur la version d’avant les ajouts (3 verts sur 4) : instabilité de focus du pas, non corrigée (hors du périmètre de cette relance) ; rejouée à la preuve finale.
- **Incidents de méthode** : deux sessions ont exécuté un script de mutation partagé écrasé par une autre ; aucune n’a laissé de modification (`git diff --stat src` vide après chaque fusion) ; un `git add -A` a embarqué par erreur les dossiers de travail des sessions dans un commit, retiré par le commit suivant (historique non réécrit).

2026-11-09 — **Relance 1, preuve finale** (tête de preuve : voir le dernier commit de la branche ; `TZ=Europe/Paris`). `tsc -p tsconfig.web.json` : 0 erreur ; `tsc -p tsconfig.node.json` : 58 erreurs de types DOM (10 dans `src/renderer/api/client.ts`, 48 dans `tests/e2e/*.spec.ts`) **introduites par la relance 1** : le commit `98b23a9e` a fait importer `views/automation-mode-change.ts` par `tests/integration/cal-cadence-serveur.test.ts` (fichier du lot), et ce module importait le type `AutomationsUi` de `use-automations.ts`, donc `api/client.ts` et React, dans le programme de `tsconfig.node.json` ; 0 erreur à la tête de départ (`d458cd3c`) et en `c0e5eca7` ; corrigées par ORCH en `7c45555c` (type local `ModeChangeSender`), 0 erreur depuis. Le typecheck complet doit rester à 0 à chaque commit (relance 2, Q5) (Demande L7, corrigée ; la rédaction d'origine de cette ligne disait « déjà présentes à la tête de départ », faux). `lint:boundaries` conforme ; `lint:overlaps` et `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement. Vitest (`--maxWorkers=2`) : `tests/unit`, `unit-web`, `qualite`, `security` : 7 861 réussis, 51 ignorés, 14 échecs (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2, tous connus du conteneur) ; `tests/integration` : 6 216 réussis, 96 ignorés, 5 échecs (`documents-one` 4, `formats-pieces` 1, connus). `node scripts/build.mjs` : ok. E2e ciblés (19 fichiers : `cal-*`, `portfolio`, `t11-echeance`, `t11-repetition`) : 26 réussis, 2 échecs, `cal-charge-pret` et `cal-pret-jours`, **au même pas** (le titre « Déménagement » après « Reprendre » au clavier chez Marie) ; rejoués seuls trois fois : `cal-charge-pret` 2 sur 3, `cal-pret-jours` 1 sur 3 ; **mesurés sur la tête de départ du lot (`c0e5eca7`, construite à part) : `cal-pret-jours` 2 sur 4** : instabilité du conteneur déjà présente avant la relance, non corrigée (le pas clavier est hors périmètre). **E2e complet sur le build final, après le dernier correctif de `src/`** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : 502 réussis, 6 ignorés, 2 échecs connus (`documents-one`, `imports-access`) ; `cal-pret-jours` : 5,6 s, `cal-charge-pret` et `cal-cadence-jours` verts dans cette passe.
2026-11-09 — **Relance 2 (D-187), Q1.** Tête de départ `b74b75d0` + fusion de `claude/scr-integration` (`ddef3395`). `node_modules` absent : `npm ci`. Rouge d’abord (commit `CAL-l relance 2, Q1 : essais rouges`) : essai 2.28 A3 (`cal-cadence-serveur`) : A fait le geste (refusé, MOVED, B a fait la carte du 12), puis met en pause la même répétition avec une heure d’origine en avance de 10 min (le point, `Date.now` fixé à 10:00, répond `retry` CLOCK et la garde) ; rouge pour la bonne raison : la ligne de A reste `workday/2/12, paused` pendant que le point garde `day/3`. Correctif (passage CH-122, branche du refus de l’envoi) : `refuseSettingsOnRefusedMode` passe `refused`, avec une phrase propre, les écritures en attente de rang supérieur de même `params.id` (`saveRepeat`) ou `params.itemId` (`setDueRepeat`), tout compte ; elles ne sont plus envoyées dans le cycle et la réponse `retry` qui leur revient est ignorée. Vert : A3 (lignes de A, du point et de B égales, geste et pause au dossier, rien en attente). Témoin neuf « autre répétition » : la pause d’une autre répétition reste réappliquée ; mutation (`same` sans la comparaison de l’identifiant) : il rougit. Témoin A2 (ma lecture : même pause gardée par CLOCK quand le point **accepte** le geste, aucun refus, rien au dossier) : vert avant et après.
2026-11-09 — **Relance 2, Q2.** Rouge d’abord : 2.10 ter (`createMissed`, répétition relue, Claire absente du 08/08 au 31/12/2999) : `created` vide au lieu de `['2026-08-06']`. Correctif (`automation-open.ts`) : champ `daysUnread` posé par `planOpenings` seulement pour `unreadDaysCard`/`unreadPeopleCard` ; `createMissed` ne saute plus que sur `daysUnread` ou `!ctx.dueDays`. Vert : 2.10 ter (le 06 est créé, `failures` vide, phrase sans « : . », cinq `beginRun` au point). Témoin QL-4 2.11 ter (jours non lus : aucun `beginRun`, aucune carte) ; mutation (la condition devient `false`) : 2.11 ter rougit. Témoin 2.10 quater (manquées 03 et 05 de « tous les 2 jours de travail ») : la mutation « tout saut » le fait rougir ; la mutation qui retire seulement `!a.ctx.dueDays` le laisse vert (garde redondante : `createOccurrence` n’envoie rien sans jours), dit en limite.
2026-11-09 — **Relance 2, Q3.** Rouge : 2.28 Q3 (`fetchReducedSnapshot` rejette) : le message disait « la copie reprend l’état du point… » avec « réalignement interrompu » et la phrase de portée. Correctif : la phrase est décidée après le bloc du réalignement (`realigned === true` : inchangée ; sinon « ce poste garde encore le changement refusé ; la copie reprendra l’état du point au prochain réalignement réussi (essayé à chaque synchronisation), et l’écriture refusée ira alors au dossier de récupération »), la phrase de portée n’est plus ajoutée quand ce seul refus a demandé le réalignement. Vert, dont la synchronisation suivante (réalignement réussi, une écriture au dossier). Guide 04 : le réalignement est conditionnel, ses effets sont dits (écritures refusées, conflits de valeur tranchés en faveur du point : limite `r1-5`) ; essai `guide-cal-cadence` 7.1c bis (rouge vu sur les guides d’avant, 3 essais rouges avec 7.3 et R7).
2026-11-09 — **Relance 2, Q4.** Rouge : `datesDroppedByModeChange` rendait `{ ok: false }` sur `WORKDAY_NONE_MESSAGE` (noyau) et l’aperçu n’avait pas de `lost` (écran R6). Correctif : branche « jours de travail », cette raison rend `{ ok: true, dates: [], older: 0 }` ; « trop de dates » reste dite (témoin ajouté au noyau, vert). L’essai R6 de l’écran vérifie : `lost` vide, « prochaine carte le 14/08/2026 », ni phrase des bornes ni « Ces dates… ».
2026-11-09 — **Relance 2, Q5 et Q6.** L7, la ligne « Typecheck » de la relance 1 et la ligne de preuve finale de la relance 1 corrigées (58 erreurs introduites par `98b23a9e`, corrigées par ORCH en `7c45555c`) ; L4 et guide 13 : la répétition neuve reste sur le poste jusqu’au prochain réalignement, que le refus d’un changement déclenche, et elle part alors au dossier avec les autres écritures refusées (essai figé : `guide-cal-cadence` 7.3, R7 et 7.1c bis). `npm run typecheck` : 0 erreur à chaque commit de la relance 2 (vérifié aux commits de code).
2026-11-09 — **Relance 2, Q7 (essais).** `essais-6` : « Le Journal note chaque changement, sans date » vérifié dans les deux passages (boucle de 7.1c) ; mutation « avec sa date » dans la seule section des cartes : 7.1c rougit. `essais-9` : 2.16 réclame le 12 (accepté), le 13 (refusé, NOT_OCCURRENCE), le 14 (accepté) et un samedi 15 (refusé) ; mutation « date suivante attendue ajoutée au refus » : 2.16 rougit (par l’égalité du message avant l’assertion « ni le 14 », qui n’est donc pas isolée). `essais-3` : 2.25 course 3 réclame le 13 avant le 12 : refusé parce que la suite part du 12 ; mutation (`isWorkdayOccurrence` sans `d >= reference`) : course 3 rougit (« promise resolved instead of rejecting »). `essais-10` : 2.10 quater (voir Q2) ; les **lectures** des jours aux trois chemins ne sont pas comptées par un essai (limite écrite). `essais-5` : e2e du geste, deux assertions de plus (`n’ont pas pu être lus`, `ne se lisent pas`), non encore rejouées au moment de cette ligne. `essais-4` : `dueSaid` et `dueOffDays` avec la formule du départ : limite écrite.
2026-11-09 — **Relance 2, Q7 (R13 : mutations refaites, témoins de l’étape 1 ; chaque mutation annulée, `git diff --stat` vide).** Aucun commit de l’étape 1 ne nomme de mutation ; le mot « durci » est retiré : 3.8 et le premier 3.6 n’ont pas changé. 1.1 : `'year'` ajouté à `REPEAT_UNITS` → « expected true to be false ». 1.2 : le test `unit === 'workday'` retiré de la garde 2000-2999 (`automation-repeat.ts:68`) → « expected false to be true ». 1.13 : `addDays(from, every * k + 1)` → « expected '2026-08-07' to be '2026-08-06' ». 1.16 : `void Date.now()` dans `nextOccurrence` → « expected 3 to be 0 ». 3.4 : « Toutes les N semaines » → « Tous les… » → « expected 'Tous les 2 semaines' to be 'Toutes les 2 semaines' ». 3.6 sans origine : `' (?)'` ajouté à `dueAdvanced` → « Échéance avancée au 11/08/2026 (?). ». 3.6 compte qui ne lit pas : minuscule retirée dans `dueRefused` → « L’échéance n’a pas avancé : Les jours… ». 3.8 : `ctx.dueDays?.(null)` dans la branche du calendrier → « expected [ null ] to deeply equal [] ». 3.14 : filtre `d > a.today` dans `createMissed` → « expected [] to have a length of 1 ». 4.3 : `carried === undefined ? null : carried` (`workload.ts:123`) → cellules 5 au lieu de 10. 4.4b : résolveur sur les jours portés (`workload.ts:98`) → « expected … to match object { period: '2026-08-10', capacity: 3 } ». 5.2 : `carriedDays` rend `null` au lieu de `undefined` → 7,5 au lieu de 10. 5.5a : `if (false)` sur le test des lignes vides (`readCarried1`) → 7,5 au lieu de 5. 5.5b : `heldByLend` sans `kind === 'lend'` → 10 au lieu de 5. 5.6 : première date fermée de la copie ajoutée à la phrase → « not to contain '2026-08-19' ». 5.8 : `DELETE` après la lecture → empreintes différentes. 5.7 (trois mutations nommées) : (administrateur) `isTeamDb(db) ||` retiré de `heldByLend` → réponse différente (Claire 3,6 et 7,4 au lieu de 2 et 9) ; (lecteur Bea) la même, isolée par un filtre sur l’acteur dans `carriedDays` → rouge à la ligne 265 ; (lecteur d’un seul objet, Zoé) `carried` passé au recalcul du filtre (`access/service.ts`, `sharedWorkloadOfReadItems`) avec `carriedDays` coupé → `PosError: Les jours de travail portés par ce prêt ne se lisent pas…` à la ligne 266 (exception, non un écart de réponse) ; administrateur et Bea passent par le même chemin, une seule mutation ne les isole pas. 6.5 : « lundi à vendredi » → « to contain 'if (rhythm === null) return \'lundi a… ». 7.4 : « (`automation.saveRepeat`) » ajouté au guide 04 → « not to contain '`' ». 2.8 : `if (false)` sur la garde « date à venir » (`service.ts:~445`) : **2.8 et 2.8 bis rougissent** (« promise resolved instead of rejecting » ; le texte « pas encore venue » n’apparaît pas dans le rouge). Rouges vus pour les mutations déjà nommées : 2.2 (`isOccurrenceOf` sans `isOnSequence`) « promise resolved instead of rejecting » (2.28 course 2 rougit aussi) ; 2.3 bis (`same` par unité) « La façon de compter de cette répétition a été changée sur un autre poste… » ; 2.15 (`UPDATE … SET paused = 1` dans `list` ; `paused = 1 - paused` laissait 2.15 vert, deux lectures se compensant) liste différente ; 2.16 (date du 13 dans le refus) « not to contain '2026-08-13' » (2.14 bis rougit aussi).
2026-11-10 — **Relance 2, preuve finale (Q8).** Tête de preuve : `11a0a2834f0858ed9346f053bf7ae39781fbc04d` ; `git rev-parse HEAD^{tree}` : `1deaa2e8ff39e76b79525f9b266097a6825dae2d` (le commit qui porte cette ligne n’ajoute que du texte à la fiche ; `src/` est celui du build). `claude/scr-integration` (`ddef3395`) est contenue dans la tête. `TZ=Europe/Paris`. `npm run typecheck` : 0 erreur (`tsc -p tsconfig.node.json` et `tsconfig.web.json`) ; `lint:boundaries` conforme ; `lint:overlaps` et `check-overlaps.mjs --statique --chantier CAL-JOURS-DE-TRAVAIL` : aucun chevauchement. Vitest ciblé (`cal-`, `t11-`, `t12-`, `sync`, `realign`, `recovery`, `guide-`, `portfolio`, `migrations-frozen`) : 229 fichiers, 2 668 réussis. Vitest complet par tranches (`--maxWorkers=2`) : `tests/unit`, `unit-web`, `qualite`, `security` : 7 842 réussis, 51 ignorés, 14 échecs (`formats-matrix` 1, `formats-pieces` 1, `one-wasm-component` 10, `one-wasm-parity` 2, connus) + `tl1b-notification` (fichier en échec sous charge ; rejoué seul trois fois : 20 réussis à chaque fois) ; `tests/integration` : 6 223 réussis, 96 ignorés, 5 échecs connus (`documents-one` 4, `formats-pieces` 1). `node scripts/build.mjs` : ok. E2e ciblés (`cal-*`, `portfolio`, `t11-echeance`, `t11-repetition`) : 29 réussis. **E2e complet sur le build final, après le dernier correctif de `src/`** (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : 499 réussis, 6 ignorés, 4 échecs : `documents-one` et `imports-access` (connus) ; `f1b-signature-fichier` (rejoué seul trois fois : 2 réussis à chaque fois, instabilité de charge) ; `cal-charge-pret` (même instabilité du conteneur que la relance 1, au même pas clavier chez Marie : rejoué seul trois fois, 1 réussi sur 3, non corrigé, hors périmètre ; vert dans la passe des e2e ciblés).

## Demandes au coordinateur

1. Inscrire `CAL-JOURS-DE-TRAVAIL` au registre :
   - une ligne de chantier ;
   - les fonctions `CAL.domaine-jours`, `CAL.contrat-jours`, `CAL.jours-personnes`, `CAL.echeances-jours`, `CAL.rappels-jours`, `CAL.gestes-jours`, `CAL.charge-jours`, `CAL.planning-jours`, `CAL.pret-jours`, `CAL.pret-echeance` ;
   - un moment A par lot.
2. Inscrire le besoin de D-132 (2) dans `docs/USE_CASES.md`, au minimum pour UC-15, UC-16, UC-18, UC-19 et UC-21.
3. Inscrire les réponses à Q1 à Q3 (D-134 à cette tête, à relever). Poser **aussitôt** Q6, Q7 et Q8 (elles bloquent CAL-b), puis Q4 avant CAL-e, CAL-f et CAL-j, et Q5 avant CAL-i et CAL-j.
4. T12c :
   - l'intégrer, puis lancer sa correction de D-132 (5) ;
   - à l'intégration, écrire au guide la limite « compté en jours civils pour l'instant » ;
   - décider qui fait CAL-d (T12 en lot T12d, ou ce chantier avec passage ; P-1 : un seul responsable). CAL-d touche aussi `rules/service.ts`.
5. Défaut sans lien avec ce chantier : `todayOf` rend le jour UTC (`projectfile/relay.ts:59-62`). Il sert à `listRelays` (`:66-72`) et à `judgeUntil` (`:143`, `:396`). Correction technique à confier au titulaire du prêt, avec un essai rouge à 00:30 heure de Paris, horloge injectée, **avant CAL-j**.
6. Défaut latent F1A : une table de portée `account` est classée `carried` (`select.ts:56,65-66`). Le corriger avec un essai rouge avant toute table `account`, et compléter `f1a-classement-tables.test.ts`.
7. Faire relire à la source la liste légale des jours fériés (Code du travail L3133-1 et L3134-13) : autoriser `www.legifrance.gouv.fr` pour la session de CAL-b, ou faire confirmer la liste par le propriétaire.
8. F3D d'abord : CAL-i et CAL-j partent après son intégration.
9. Fixer un seul chemin de lecture du calendrier :
   - serveur : voie (b) `workcal/read.ts` et exceptions nominatives dans `check-boundaries.mjs` (COORD), ou voie (a) tables dans `core` ;
   - écran : un crochet hors de `features/workdays/` ;
   - un seul responsable, CAL-b.
10. Avant CAL-c, décider avec K le mécanisme « chacun écrit les siens » (par exemple : méthode toujours permise, dont le service refuse tout autre compte que l'appelant, sauf l'Administrateur ou le N+1 selon Q2). Inscrire les fichiers d'accès touchés. Le poser au propriétaire si c'est une règle neuve.
11. Ratifier PD-1 à PD-5 ; dire PD-2 et PD-3 au propriétaire ; les poser en question si ORCH y voit un choix.
12. Studio, phase 0 (D-133) : durées de phase et formules en jours de travail, hors de ce chantier. Question à poser avec les documents du Studio.
13. Facultatif : une horloge du processus principal injectable pour les e2e, réservée aux versions non empaquetées (`main`, COORD). C'est un point de sécurité à décider, pas à prendre en session. Sans elle, les e2e partent du jour réel.
14. Si Q2 reçoit la réponse 4 : un lot neuf dans la zone de K (moment B, fiche d'ORCH) ; CAL-c, CAL-g et CAL-i suspendus, puis redécoupés. Si Q1 reçoit la réponse 3 : fiche à réécrire.

15. (CAL-a) Le registre n'a que la ligne du chantier : inscrire les fonctions `CAL.domaine-jours` (et `CAL.pâques` ou une entrée équivalente) avec leurs fichiers, pour que CAL-b à CAL-j les citent par fonction.
16. (CAL-a, choix de forme réversibles, à ratifier avant CAL-b) : (a) rythme d'une semaine donné en jours ISO 1 à 7 (1 = lundi) ; (b) priorité « travaillé quand même » > fermé > rythme (Q1) ; (c) `workdaysLeft` rend 0 une fois l'échéance passée (le « en retard de N jours » de Q4 reste à CAL-d) ; (d) `addWorkdays(from, 0)` rend `from` sans le corriger, `n ≥ 1` rend le n-ième jour de travail après `from`, départ exclu (bouton « dans N jours » de Q4) ; (e) erreurs en `RangeError`. CAL-b y ajoutera demi-journées et rythme de deux semaines.

17. (CAL-b) Genre d'événement `workcal_team` : l'énumération `HISTORY_KINDS` (`src/core/contracts/api/core.ts:59`, relevée par `tests/integration/tl2-historique-api.test.ts`) et les libellés de `backup/audit.ts:ENTITY_KIND_LABELS` ne sont pas attribués à CAL-b. En attendant, l'événement `workcal.team_set` est écrit avec `entityKind: 'workspace'`, `entityId: 'workcal_team'` (libellé du Journal : « Jours de travail », par le module). Si ORCH ajoute `workcal_team` aux deux listes, CAL-c remplace le genre (une ligne dans `workcal/service.ts`, deux dans les essais).
18. (CAL-b) Liste des fériés **[H]** : à faire confirmer par le propriétaire (Code du travail L3133-1 et L3134-13) avant toute livraison ; `HOLIDAYS_ARE_HYPOTHESIS` (`public-holidays.ts`) et `holidaysConfirmed` (contrat) passent à vrai à cette confirmation, avec l'essai `cal-feries.test.ts` (« marquée hypothèse »).
19. (CAL-b) Pour CAL-c : le mécanisme « chacun écrit les siens » (Demande 10) reste à décider ; les tables des personnes existent, vides, sans méthode d'écriture. Pour CAL-d : l'exception nominative de `check-boundaries.mjs` pour `rules/service.ts` → `workcal/read.ts` (`readCalendarOf`) est à ajouter avec CAL-d ; aucune exception n'a été nécessaire ici (le seul consommateur est le module lui-même et les essais).

20. (CAL-c) **Fichiers hors « Fichiers attribués » modifiés par nécessité** (changements mécaniques, réversibles ; à ratifier ou à annuler par ORCH). La fiche attribue `navigation.tsx` pour « l'entrée du menu », mais une rubrique naît dans `src/renderer/features/registry.ts` et se range dans `src/core/ui/templates.ts` (garde `a1-menu-defaut` : « aucune dans Autres rubriques »). Sans eux, l'écran n'est pas atteignable ni prouvable. Touchés :
    - `src/renderer/features/registry.ts` (import et entrée `workdaysFeature`, 2 lignes) ; `src/core/ui/templates.ts` (clé `workdays` : groupe « Équipe » du modèle Complet, « Plus » du modèle Personne seule) ;
    - essais exacts de menu : `tests/unit/a1-menu-personne-seule.test.ts` et `tests/unit-web/a1-menu-defaut.test.ts` (22 → 23 rubriques, 19 → 20 modules), `tests/e2e/a1-menu-simple.spec.ts` (`SOUS_PLUS` + « Mes jours de travail ») ;
    - `tests/unit/access.test.ts` : plafond des méthodes toujours permises 84 → 85 (`workcal.setPerson`, « chacun écrit les siens » : le catalogue la permet à tout compte, le service applique la règle, D-150) ;
    - essais de CAL-b adaptés au contrat étendu : `tests/integration/cal-workcal-api.test.ts` (`self`, genre `workcal_team`, table des rythmes, exceptions nominatives `backup/audit.ts` et `backup/anonymize.ts` dans « lecteur serveur unique »), `tests/integration/cal-workcal-portees.test.ts` (cinq tables, genre `workcal_team`) ;
    - `src/renderer/features/help/functions-help.tsx` : non touché (aucune phrase de l'aide n'en dépendait).
21. (CAL-c) **Rythme daté dans le calendrier** : `workdays.ts` (fichier de CAL-a et CAL-b, non attribué à CAL-c) ne connaît qu'un rythme par calendrier. CAL-c range les rythmes datés en base et les rend par `calendarFor(nom, calendriers, { asOf })` (le rythme en vigueur le jour `asOf` sert à tout le calendrier). Un compte qui franchit la date d'un changement de rythme (CAL-d à CAL-g) utilise donc un seul des deux rythmes. À confier : un calendrier à périodes de rythme dans `workdays.ts`, avec ses essais, avant que CAL-g (charge) ne compte au prorata sur plusieurs mois.
22. (CAL-c) `docs/CONTRACTS.md` (non attribué à CAL-c) : ligne à ajouter par COORD — `src/core/contracts/api/workcal.ts` (+ `workcal.setPerson`, `workcal.people`, `WorkcalState.self`, `WorkcalPerson.account` et `rhythms`), `workcal/{service,read,migrations,index}.ts`, `core/domain/workcal-resolve.ts` (`calendarFor(…, { asOf })`), `src/core/contracts/api/core.ts` (`HISTORY_KINDS` + `workcal_person`, `workcal_team`), `src/core/access/catalog.ts` (`workcal.people` lecture sur l'espace, `workcal.setPerson` toujours permise), `workcal.0002_person_accounts_rhythms` (additive : une colonne, un index refait, une table vide ; un poste de la version d'avant ne peut plus rejoindre un point mis à jour, `verify.ts:88-100`).
23. (CAL-c) **Points de sécurité à décider** : (a) le point (`PointAuthority`) accepte `workcal.setPerson` d'après le catalogue seul (méthode permise à tout compte) ; il rejoue l'opération par le même service sous le compte auteur, qui refuse un tiers : **non essayé** avec une opération forgée (seul le refus local est essayé). (b) Le filtre de l'historique du point ne remet aucun événement `workcal.person_*` à un compte limité (relevé : 0 événement), contrairement à la fiche (constat 5) : à confirmer par K. (c) `workcal.get` d'un compte limité ne rend que sa propre personne : un calcul d'écran qui dépendrait des jours des autres (CAL-h, planning) devra passer par le serveur, qui résout le calendrier lui-même.
24. (CAL-c, relance 1, point 2) **Compte limité, protégé, coffre vide** : `workcal.get` et `workcal.setPerson` sont « toujours permises » ; le dispatcher sort avant `callerAccount` (`access/service.ts` ~957 : `if (rule.status === 'always') return;`), donc le refus `missing-verifier` n'est jamais rendu. Le module couvre l'Administrateur (`checkAccess('workcal.people')`) mais pas un compte qui ne lit pas tout. Correctif minimal proposé, **à placer après SM-08** : (a) `src/core/access/catalog.ts` (fichier de K) : drapeau `callerChecked: true` sur les règles `workcal.get` et `workcal.setPerson` ; (b) `access/service.ts`, dans `check()` : `if (rule.status === 'always') { if (rule.callerChecked) this.callerAccount(profile.id); return; }` (l'appel lève `missing-verifier` et ne trace rien) ; (c) retirer le `checkAccess('workcal.people')` du garde de `workcal/index.ts`. Essai rouge prêt : `tests/integration/cal-personnes-relance1.test.ts`, « un compte limité à un projet, protégé, coffre vide… (attend la Demande 24) », marqué `it.fails` (à passer en `it` avec le correctif).

25. (CAL-d) `RuleRecord` (`src/core/contracts/api/rules.ts`, T12 clos, non attribué) n'a pas de `createdAt` : l'écran ne connaît pas le jour de création d'une règle (PD-2) et réclame aussi les cartes déjà en retard ; le serveur refuse (rien d'écrit, `wrote` reste faux). Proposition : ajouter `createdAt` au contrat et à `toRecord`, puis `ruleFrom` dans `planDue`.
26. (CAL-d) Fichier hors liste modifié : `tests/e2e/cal-jours-personne.spec.ts:38` (une assertion) : la phrase « seulement enregistrés » de CAL-c (`ONLY_RECORDED_NOTE`) était devenue fausse ; elle dit maintenant que seules les règles d'échéance comptent ces jours.
27. (CAL-d) `DUE_EDITOR_NOTE` (`kanban-rules-messages.ts`) inchangée : `tests/unit-web/t12-echeances-textes.test.ts` (non attribué) la compare mot pour mot. L'éditeur ne dit donc le compte en jours de travail que par la phrase de la règle ; le guide 04 le dit. À faire avec l'éditeur (T12) : une note.
28. (CAL-e) Fichiers hors liste, **non touchés**, à faire par ORCH ou par un lot qui les possède : (a) `src/renderer/features/reminders/ReminderCenter.tsx` — la phrase de transition (D-162) n'y est pas affichée : le centre dit déjà le compte dans chaque ligne (« dans 3 jours de travail », « en retard de 2 jours de travail ») et dit les jours non lus par `skippedMessages` ; la constante `WORKDAYS_NOTE` (reminders-model.ts) est prête à être affichée dans la zone des notes (à côté de `SETTINGS_NOTE`, que `tests/unit-web/a4-rappels-centre.test.ts:114` compare mot pour mot, donc non modifiée) ; (b) `docs/guide/13-comptes-equipe.md` (`:257` « Limite actuelle » et `:277` la phrase de l'équipe, citée mot pour mot) : ils disent encore que seules les règles d'échéance comptent ces jours ; l'écran dit désormais « Les règles d'échéance du tableau, les rappels et les messages comptent ces jours » (la fiche n'attribue à CAL-e que le guide des rappels, `04-projets-vues.md`).
29. (CAL-e) `docs/guide/` : l'image et le texte du panneau ne sont pas rejoués (`verifier-guide.mjs` exige les captures d'un passage e2e complet avec captures) ; le texte du guide 04 est écrit d'après l'écran réel (essais e2e).

30. (CAL-e) `tests/e2e/m1-mots-refus.spec.ts:165` (non attribué) : `workcal.get` ajouté aux lectures permises pendant l'essai d'une méthode ; à ratifier par ORCH.

2026-11-05 — **Demande 24 faite et intégrée par ORCH (D-159)** : drapeau `callerChecked` sur `workcal.get` et `workcal.setPerson` (`src/core/access/catalog.ts`) ; `AccessService.check()` résout le compte de l'appel (`callerAccount`) pour une méthode toujours permise qui le porte : un compte protégé dont le code a perdu son vérificateur (coffre vide ou verrouillé) est refusé (`missing-verifier`), sans rien inscrire, qu'il lise tout l'espace ou un seul projet ; le garde de `workcal/index.ts` ne fait plus `checkAccess('workcal.people')`. Essai `it.fails` de la relance 1 passé en `it` (rouge sans le changement d'accès : 2 échecs ; vert avec). Relecture adverse (droits ; régressions de parcours) : aucun constat. Produit assemblé : vitest 13 022 réussis (1 échec connu `formats-matrix`), e2e 461 réussis, 0 échec.

2026-11-05 — **Demandes 28 à 30 (CAL-e) traitées par ORCH (D-163)** : 28 faite à l'intégration (phrase `WORKDAYS_NOTE` affichée par `ReminderCenter.tsx`, sauf quand les jours ne sont pas lus ; guide 13 `:257` et `:277`) ; 29 gardée en limite (captures du guide rejouées au prochain passage e2e avec captures) ; 30 ratifiée (`workcal.get`, lecture pure, parmi les lectures permises pendant l'essai d'une méthode).

### Demandes du lot CAL-f (numérotées F1, F2…)

- **F1 (tranchée par ORCH, D-166, choix réversible de cohérence)** : le bouton « échéance dans N jours » lisait `roleKey(…, 'due')` seulement, donc ne trouvait aucun champ sur « Tableau libre » (`builtin.board`, rôle `date`). Fait en relance 1 : il lit l'échéance par `dueKeyOf` (rôle « échéance », sinon « date »), comme les règles, les répétitions et l'échéance qui se répète ; sur « Tableau libre » il écrit la date de la carte (bouton de colonne, de carte, carte neuve). Un type sans l'un ni l'autre : l'aperçu ne l'annonce jamais, la phrase dit « ce type de carte n'a pas d'échéance » (aperçu et note après l'appui). Rien à décider de plus ; à rouvrir seulement si le propriétaire veut un autre comportement.
- **F2 (point ouvert dit par D-164)** : calcul par le serveur pour un compte limité (comme les règles d'échéance de CAL-d) ; aujourd'hui sa carte d'une autre personne reste sans échéance, avec la phrase. Et cadence « tous les N jours de travail » pour les nouvelles répétitions (mode de compte figé à la création, contrôle du serveur) : question au propriétaire, avec la livraison.
- **F3 (limite à reprendre avec CAL-h)** : l'échéance qui se répète (`use-due-repeat.ts`, `automation-due.ts`) garde sa cadence en dates du calendrier ; la phrase « tombe un jour non travaillé » n'y est pas ajoutée (fichiers non attribués).

### Demandes du lot CAL-r (numérotées R1, R2…)

- **R1 — commentaire inexact de `person.rhythm`** (fichiers non attribués à CAL-r : `src/core/contracts/api/workcal.ts:82` et `src/backend/modules/workcal/read.ts:126`). Le contrat dit « Rythme en vigueur aujourd'hui (le dernier de `rhythms`) » ; le serveur y met le **dernier** rythme, même s'il commence dans le futur, et le champ n'est plus lu pour compter dès qu'une personne a une période (CAL-r). Proposition : « Dernier rythme saisi (compatibilité d'affichage) ; ne sert plus à compter dès qu'une période existe : le calcul lit `rhythms` ». ORCH le corrige à l'intégration avec les phrases de limite (guides 04 et 13, commentaires « Demande 21 » de `workcal/read.ts`, `rules-due.ts`, `reminders/data.ts`, `asOf` de `calendarOfDay`).
- **R2 — relevé, pas une demande** : aucun écran ne lit `person.rhythm` (`grep "\.rhythm\b" src/renderer` : l'écran « Mes jours de travail » part de `person.rhythms`, `people-workdays-messages.ts:81`). Seuls le commentaire du contrat et `read.ts:126` sont inexacts (R1).

### Demandes du lot CAL-g (numérotées G1, G2…)

- **G1 (information, à ratifier par ORCH)** : `tests/integration/acces-fuites-charge-colonnes.test.ts` (non attribué, annoncé « resté vrai ») exige que le lecteur partiel reçoive exactement ce que l'administrateur reçoit. Pour le garder vrai sans le modifier, le noyau ne rend l'origine des jours et la capacité de période que pour une ressource d'au moins un élément, pour **tous** les comptes : l'administrateur ne voit donc pas non plus l'origine ni la réduction pour une ressource à capacité seule (il voit sa capacité saisie). Alternative (changer l'essai pour retirer ces deux champs de la comparaison) : à décider par ORCH. **Ratifiée par ORCH (D-174)** : la règle est gardée pour tous les comptes ; guides 06 et 07 la disent.

### Demandes du lot CAL-k (numérotées K1, K2…)

- **K1 (information, aucune action de ma part)** : un poste d'une version sans `workcal.0003` ne rejoint pas l'équipe tant qu'il n'est pas mis à jour ; l'essai (`cal-rythme-equipe-api`) simule un point qui n'a que 0001 et 0002 avec le **code d'aujourd'hui** : le point n'enregistre rien (« rien n'est enregistré, nouvel essai possible »), l'auteur garde sa ligne, la table n'existe pas au point. Un vrai point d'une version antérieure refuserait l'opération autrement (champ `rhythms` inconnu du contrat strict) : non observable dans le conteneur (il faudrait un build d'avant). À confirmer par ORCH avec le guide de mise à jour du point. **Réponse d'ORCH (D-174)** : prise en limite ; le guide 13 dit la règle R-ANCIEN du rythme daté (mettre tous les postes à jour avant de dater le rythme ; un poste resté ancien saute ce changement et ne le rattrape pas).

### Demandes du lot CAL-h (numérotées H1, H2…)

- **H1 (titulaire unique : ORCH, à l'intégration du second de CAL-h et CAL-i)** : reprise du projet emprunté par les lecteurs de CAL-h ; texte et ordre de passage dans « Décisions d'ORCH avant CAL-h ». Le lot ne la fait pas.
- **H2 (information, aucune action de ma part)** : la règle des noms de `calendarFor` (PD-5) retire les espaces de bord et rien d'autre : « claire » et « Claire » sont deux noms. L'essai 1 de la fiche les disait une seule entrée ; il est écrit avec « Claire » et « Claire » entourée d'espaces. Si le propriétaire veut un rapprochement sans casse, c'est un changement de `workcal-resolve.ts` (non attribué) pour tous les lots, à décider par ORCH.
- **H3 (information)** : écart à la liste fermée, sans autre fichier touché. (1) `dueOffNote` est dans `automation-due-messages.ts` (« une phrase neuve, ou un paramètre facultatif »), et non dans `use-due-repeat.ts` : un essai d'intégration qui importerait `use-due-repeat.ts` y amènerait `renderer/api/client.ts` (`window`), qui fait échouer `tsc -p tsconfig.node.json` ; la fonction est donc au fichier de messages, qui n'importe que le noyau et `automation-run.ts` (déjà importé par les essais d'intégration). (2) Le corps de `handle` est extrait dans `advanceDue` (même fichier, comportement identique) pour que l'ordre « jours lus avant d'écrire » soit essayé sur un noyau simulé. (3) La lecture des jours de l'équipe des Références est `loadTeamCalendar`, dans `use-plan-days.ts` (fichier du lot), appelée par `BaselinesTab.tsx`.

### Demandes du lot CAL-i (numérotées I1, I3…)

- **I1 (faite dans le lot, passage D-177)** : `workcal_project_copies` déclarée `unservedTables`, jamais servie par le point, reportée au réalignement ; rouges et verts au journal. La fonction reste à K.
- **I2** : retirée (voir H1).
- **I3 (ORCH, après SM-11)** : `anonymize.ts` : entrée `workcal_project_copies` de `PERSON_NAME_TABLE_COLUMNS` et bloc par forme exacte, non faits.
- **I4 (ORCH, après SM-11)** : texte de la raison de `projectfile.give` dans `recovery-fields.ts`.
- **I5 (question au propriétaire)** : charge partagée (portefeuille) d'un projet emprunté, gardée avec les jours de l'espace.
- **I6 (ORCH, à l'intégration)** : `docs/CONTRACTS.md` (règle §9.1, dérogation de la règle 2, journal), `POINT_SYNCHRONISATION.md:159-160` (dates portées dans l'archive), registre (entrée nominative du passage, note `UC42.replication-partielle`).
- **I7 (ORCH)** : ratifier les deux essais hors liste modifiés (`f1b-etat-stable`, `t5-modeles-creation`).

**Réponses d'ORCH (D-180)** : I1 faite dans le lot (essais 6a et 6b verts) ; I3 et I4 faites par ORCH ; I5 posée au propriétaire (charge partagée d'un projet emprunté : gardée avec les jours de l'espace) ; I6 : `docs/CONTRACTS.md`, guide d'exploitation du point et registre écrits ; I7 ratifiée.

### Demandes du lot CAL-j (numérotées J1, J2…)

- **J1 (ORCH, hors du lot)** : les jours montrés d'un instant (« Donné à Marie le … », « Vous l’avez prêté le … », « Rendu à Paul le … », lignes fermées de la liste, `relay-text.ts` `formatRelayDay(openedAt.slice(0, 10))`, `relay-guard.ts:38`, `relay-messages.ts:67`) sont les jours **UTC** de `openedAt` et de `closedAt` : entre minuit et 1 h ou 2 h heure de Paris, la date dite est celle d'hier. Non touché (liste fermée) ; constat voisin de la Demande 5.
- **J2 (ORCH, à l'intégration ; la transition n'est PAS close)** : l'échéance des prêts passe en jours de travail, **seule la cadence des cartes qui se répètent reste en jours du calendrier** (F2 ouverte). À faire par ORCH : ajouter l'échéance des prêts à `TEAM_PHRASE` (`workdays-messages.ts:17`) et à la phrase de l'équipe du guide 13 (`:294`) en gardant la mention de la cadence ; retirer le prêt de ce qui reste en jours du calendrier au guide 04 (`:845`) et l'ajouter à « Limite actuelle » du guide 13 (`:263-266`) en gardant la cadence ; relire `ONLY_RECORDED_NOTE` (`people-workdays-messages.ts:12-13`), inchangée pour le prêt ; adapter les essais qui figent ces phrases (`cal-gestes-ecrans.test.ts:121-125`, `cal-jours-equipe-ecran.test.ts:40`, `cal-jours-equipe.spec.ts`, `guide-cal-pret-jours.test.ts:34-36`). **Non touchés par ce lot** (liste fermée). Ajouter aussi : `docs/CONTRACTS.md` (`relayDue` avec calendrier facultatif, `due.counted`, `todayOf` au jour local, extension de l'exception de frontière), inventaire de la fiche (ligne CAL-j), `docs/STATUS.md`, registre.
- **J3 (information)** : autres jours UTC hors du prêt (`asOf` de `finance/service.ts`, `access/service.ts`, `portfolio/service.ts` ; tolérance d'horloge d'`automations/service.ts`) ; et `overdueDays` du refus de F3B reste en jours du calendrier (jamais affiché ; la fenêtre dit « il devait être rendu le … » dès le lendemain de l'échéance).
- **J4 (information, ORCH)** : la Demande 5 est livrée avec ce lot (étape 1a) ; si le lot ne devait pas être intégré, l'étape 1a seule (`todayOf` + `cal-pret-aujourdhui`) peut l'être, elle ne change aucun nombre.

### Demandes du lot CAL-l (numérotées L1, L2…)

- **L1 (ORCH, à l'intégration)** : `docs/CONTRACTS.md` (unité `workday` ; contrôle de la cadence par le serveur et exception de frontière `automations/service.ts` → `workcal/read.ts` ; changement de la façon de compter : champs `modeChangeOn` et `modeChange`, changement explicite contrôlé sans calendrier, changement implicite refusé, à l'origine et au point (`decides`), R-ANCIEN ; barrière de version `automations.0004_barriere_jours_travail` ; champ `carried` de la charge partagée et exception étendue de `portfolio/service.ts` ; constante `DEPARTURE_DAYS`) ; inventaire de la fiche ; `docs/STATUS.md` ; registre (`CAL.cadence-jours`, `CAL.charge-jours`) ; bilan du chantier ; `docs/DECISIONS.md`. Les phrases de transition (étape 2 (l)) sont écrites par le lot : ORCH les relit.
- **L2 (information, à dire ; D-184 QL-3)** : changement de la façon de compter pendant que deux postes travaillent. Carte qui se répète : une carte créée ailleurs le jour même fait refuser le changement au point (« La répétition a changé entre-temps… ») ; une carte créée ailleurs un jour antérieur est gardée, et la suite part de la prochaine date choisie au geste, non de cette carte ; un poste qui n'a pas reçu le changement et modifie ou met en pause la répétition est refusé au point (« … a été changée sur un autre poste … ») **quand sa modification porte l'autre façon de compter que celle enregistrée au point** ; si un geste suivant a ramené la répétition dans la façon de compter de l'auteur (un poste ou une copie en retard de deux gestes, par exemple jours → jours de travail → semaines), sa modification est acceptée et réécrit la répétition avec ses valeurs (D-60 (1) ; limite écrite, essai 2.7 quater ; une trace du dernier geste serait nécessaire pour la refuser, ce que la barrière « sans colonne » exclut : décision d'ORCH). **Relance 1, R8 :** le « constat » de la première rédaction (une mise en pause refusée au point resterait appliquée sur le poste refusé) ne valait que pour un geste envoyé sans `paused`, forme que l'écran n'envoie jamais ; avec la requête exacte de l'écran (`paused` compris), les trois copies convergent (essai 2.25 course 1). **Relance 1, R1 :** un changement de la façon de compter refusé définitivement par le point (course 2, « a avancé entre-temps ») ne reste plus écrit chez son auteur : sa copie reprend l'état du point au réalignement de la même synchronisation, l'écriture refusée est gardée au dossier de récupération et le message de synchronisation le dit (essais 2.28). Échéance qui se répète : une avance faite ailleurs avant le changement le fait refuser au point (« L’échéance de cette carte a avancé entre-temps… ») ; une avance faite par un poste qui n'a pas encore reçu le changement compte encore à l'ancienne façon (aucun contrôle de date au point), et l'avance suivante compte avec la nouvelle ; deux postes qui cochent hors ligne « Répéter l’échéance » de la même carte dans deux façons de compter : la seconde est refusée au point (« … a été réglée ou changée sur un autre poste … »). Le serveur ne recompte pas la prochaine date avec les jours de la personne (pas de sonde sur les jours à venir). Les dates de l'ancienne façon qui n'avaient pas donné de carte depuis la dernière carte faite ne sont plus proposées après le changement ; la fenêtre les liste avant ; celles que le bandeau proposait encore ne se créent plus, et le bandeau le dit. En semaines et en mois, le jour de la semaine ou du mois devient celui de la prochaine date (après un février raccourci, le 28) ; le geste ne s'annule pas ; « Modifier » règle un autre jour par la date « À partir du ».
- **L3 (information)** : deux postes qui n'ont pas reçu le même changement de jours peuvent créer chacun une carte, à deux dates voisines ; « Annuler » range celle de trop.
- **L4 (information)** : poste ou point anciens (R-ANCIEN). Un poste sans `automations.0004` refuse les fichiers des postes à jour et ne rejoint pas l'équipe (essais 2.17 et 2.17 bis). Un poste déjà membre resté ancien ne reçoit ni les répétitions « tous les N jours de travail » ni les changements de façon de compter (essai 2.26, récepteur à contrat ancien simulé) ; ses modifications et mises en pause de la même répétition, et ses réglages de l'échéance en service, sont refusés au point quand ils portent l'autre façon de compter que celle enregistrée au point (en retard de deux gestes, sa modification est acceptée et réécrit la répétition avec ses valeurs : R7, essai 2.7 quater) ; une carte qu'il crée à une date de l'ancienne façon est acceptée au point (contrôle de la date à l'origine) et la suite repart d'elle ; une avance qu'il fait compte encore à l'ancienne façon (aucun contrôle de date au point) ; « Ne plus répéter » puis « Répéter l’échéance » remet l'échéance dans l'ancienne façon, et le Journal note une mise de côté puis un réglage (constats, essais 2.26 et 2.27). Un point resté ancien refuse les deux. La répétition « jours de travail » neuve reste sur le poste qui l'a faite **jusqu'au prochain réalignement de ce poste** ; un changement de la façon de compter refusé par ce point (`VALIDATION` de schéma) déclenche ce réalignement à la même synchronisation (R1) : la copie reprend l'état du point, et le changement, la répétition neuve et toute autre écriture refusée de ce poste quittent la copie et sont gardés dans le dossier de récupération (la migration manquante de la copie servie est appliquée avant le report, `alignPreparedSchema` ; lu, non essayé : un vrai point d'avant n'est pas observable dans le conteneur). Guide 13 et essai `guide-cal-cadence` 7.1c bis corrigés en conséquence (relance 2, Q6). Un vrai poste d'avant n'est pas observable dans le conteneur.
- **L5 (information, à dire)** : un client modifié qui a le droit de réclamer une carte qui se répète peut apprendre, refus par refus, si un jour passé **ou l'un des deux jours suivants** (tolérance d'horloge du poste, `TODAY_SKEW_DAYS` = 2 ; le serveur juge ensuite la date avec les jours de la personne) est une date de la cadence d'une autre personne, c'est-à-dire ses fermetures à venir de demain et d'après-demain, pas seulement ses jours passés ;  c'est la même famille que le refus des règles (D-158) et que la limite (h) gardée par D-183 (2). Le changement de la façon de compter n'ajoute aucune sonde : le serveur le juge sans calendrier.

- **L6 (ORCH, réversible ; relance 1, R1, passage accordé D-186, registre CH-122)** : le correctif du défaut bloquant `conformite-1` réutilise le réalignement que le point sait déjà demander (`realign_requested`) : un refus `VALIDATION` (sans conflit) d'un `automation.saveRepeat` portant `modeChangeOn` ou d'un `automation.setDueRepeat` portant `modeChange: true` réaligne l'auteur sur la copie du point, en fin de la même synchronisation. Seules ces deux écritures déclenchent ce réalignement (`isModeChangeOperation`, `automation-repeat.ts`). À inscrire par ORCH : `docs/CONTRACTS.md` (comportement du poste), registre (passage sur `sync/service.ts`, branche du refus et `noteModeChangeRefused`), `docs/STATUS.md`. Alternative écartée : un conflit rendu par le point (`authority.ts`) ; elle touche le titulaire de la synchronisation. **Relance 2 (D-187, Q1 et Q3), même passage CH-122 :** (1) quand une telle écriture marquée est refusée, les écritures **en attente** de rang `local_seq` supérieur qui visent la même répétition (`automation.saveRepeat` de même `params.id`, `automation.setDueRepeat` de même `params.itemId`), quel que soit leur compte, passent aussi `refused` avec une phrase propre et ne sont plus envoyées dans le cycle (`refuseSettingsOnRefusedMode`) : le réalignement les verse au dossier de récupération au lieu de les rejouer « reçues » sans juge ; (2) la phrase « la copie reprend l’état du point… » est décidée après le réalignement (`realigned === true`), sinon elle dit que le poste garde le changement jusqu’au prochain réalignement réussi.
- **L7 (information, corrigée en relance 2, Q5)** : `tsc -p tsconfig.node.json` : 58 erreurs de types DOM (10 dans `src/renderer/api/client.ts`, 48 dans `tests/e2e/*.spec.ts`) **introduites par la relance 1** : le commit `98b23a9e` a fait importer `views/automation-mode-change.ts` par `tests/integration/cal-cadence-serveur.test.ts` (fichier du lot), et ce module importait le type `AutomationsUi` de `use-automations.ts`, donc `api/client.ts` et React, dans le programme de `tsconfig.node.json` ; 0 erreur à la tête de départ (`d458cd3c`) et en `c0e5eca7` ; corrigées par ORCH en `7c45555c` (type local `ModeChangeSender`), 0 erreur depuis. Le typecheck complet doit rester à 0 à chaque commit (relance 2, Q5). `tsc -p tsconfig.web.json` : 0 erreur. Ce n'est pas un état du conteneur : aucun lot suivant ne doit prendre ces 58 erreurs pour un état connu.
- **L8 (ORCH, à l'intégration ; relance 2, Q1 et Q3, même passage CH-122 sur `sync/service.ts`)** : à inscrire avec L6 en `docs/CONTRACTS.md` (comportement du poste), au registre et en `docs/STATUS.md` : (1) le refus définitif d'un changement marqué passe `refused` les écritures en attente de rang supérieur de la même répétition (`saveRepeat` de même `params.id`, `setDueRepeat` de même `params.itemId`), tout compte, ce qui les verse au dossier de récupération au réalignement et les retire de l'envoi du cycle (`refuseSettingsOnRefusedMode`) ; (2) la phrase de synchronisation « la copie reprend l’état du point… » n'est dite que si le réalignement du cycle a abouti ; sinon elle dit que le poste garde le changement jusqu'au prochain réalignement réussi, et la phrase de portée n'est plus ajoutée quand ce seul refus l'a demandé.
- **L9 (information, à dire ; relance 2, `r1-5`)** : le réalignement complet que déclenche le refus d'un changement de la façon de compter tranche aussi, en faveur du point, les conflits de valeur encore ouverts sur ce poste (même sans lien avec la répétition) ; la personne perd le choix « garder la mienne », sa valeur est versée au dossier de récupération. Dit au guide 04 ; non évité : limiter ce réalignement à l'objet concerné serait une décision d'ORCH.
## Limites

- **Conception seulement** : aucune suite vitest ni e2e n'a tourné pour cette fiche. Les résultats [VÉRIFIÉ] viennent des sondes des relevés.
- Recherche dans les branches non intégrées par expressions régulières : un concept nommé autrement a pu échapper. L'étape 0 la refait.
- Liste des jours fériés : connaissance juridique non relue à la source. Les dates d'outre-mer sont incertaines : rien n'est codé par défaut.
- [SUPPOSÉ] seules les tables de portée projet entrent dans le fichier d'un projet (`select.ts:56,66`).
- [SUPPOSÉ] `rules-due.ts` traite un refus du serveur comme une règle sautée.
- Les e2e ne peuvent pas figer la date du serveur (constat 15) : l'indépendance au jour de la semaine se prouve par construction du calendrier, pas par deux dates réelles.
- Estimations non calibrées, probablement basses.
- Rien sous Windows (D-62).

### Limites du lot CAL-a (session du 2026-11-03, tête de départ `1198309f`)

- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d'architecture : conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé » (rejoué après l'écriture du journal) ; `controle-chevauchements*` rejoués : verts.
- `npx vitest run tests/unit/cal-` : 2 fichiers, **45 essais passés** (rouge d'abord : 2 fichiers en échec à l'import).
- `npx vitest run --maxWorkers=2` (complet) : **6 fichiers en échec, 19 essais en échec, 12 702 passés, 147 ignorés** (1 200 fichiers). Tous les échecs sont dans la famille connue de ce conteneur (lecteur OneNote facultatif absent) : `tests/unit/one-wasm-component.test.ts` (10), `tests/integration/documents-one.test.ts` (4), `tests/unit/one-wasm-parity.test.ts` (2), `tests/unit/formats-matrix.test.ts` (1), `tests/unit/formats-pieces.test.ts` (1), `tests/integration/formats-pieces.test.ts` (1). **Non corrigés, non liés à CAL-a.** Aucun échec hors de cette famille.
- `node scripts/ensure-electron.mjs` puis `node scripts/build.mjs` : build terminé. `node scripts/run-e2e.mjs` (complet, 42,9 min, lancé en parallèle du vitest complet) : **453 passés, 7 ignorés, 1 en échec** : `tests/e2e/documents-one.spec.ts:18` (« ONE réel », lecteur OneNote facultatif absent), même famille connue, non corrigé.
- Non-régression seulement : CAL-a ne touche aucun écran ni appelant ; l'e2e prouve que le produit assemblé n'a pas changé, **pas** que les jours de travail y sont comptés (aucun UC n'est couvert ; UC-15, 16, 18, 19 et 21 restent à CAL-b à CAL-h).
- Le domaine n'est appelé par aucun module : il n'y a pas encore de preuve d'intégration sur le produit assemblé.
- Pâques : contrôlé sur 17 dates écrites en dur (2000 à 2005, 2011, 2018 à 2026, 2038) et, sur 2000 à 2999, seulement « dimanche entre le 22 mars et le 25 avril » ; ces 17 dates viennent de la connaissance de l'auteur, pas d'une source relue.
- Le compte parcourt jour par jour (au plus 365 243 jours, plage 2000 à 2999) : borné par construction ; aucune mesure de temps. Les essais ne prouvent pas de performance.
- Hors champ, non faits : demi-journées, rythme de deux semaines, liste des fériés, zones, absences par personne (CAL-b et suivants). Essai Windows : non fait (D-62).

### Limites du lot CAL-b (session du 2026-11-04, tête de départ `9b17250e`)

- **Aucun UC n'est déclaré couvert** : aucun écran, aucun nombre changé, aucun appelant du calendrier hors le module et ses essais. UC-15, 16, 18, 19, 21 restent à CAL-d à CAL-h.
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- Essais rouges d'abord, constatés (8 échecs unitaires, puis « Opération inconnue : workcal.* »), puis verts : `npx vitest run tests/unit/cal- tests/integration/cal-workcal` + `migrations-frozen`, `f3b-garde-inventaire`, `recovery-fields-inventory`, `capture-declarations`, `f1a-classement-tables`, `access` : 13 fichiers, 305 essais passés, 1 ignoré.
- `npx vitest run --maxWorkers=2` (complet, sur le commit final de code `1c62711e`) : **6 fichiers en échec, 19 essais en échec, 12 786 passés, 147 ignorés** ; tous dans la famille connue (lecteur OneNote facultatif absent) : `documents-one` (4), `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` ×2. **Non corrigés, non liés à CAL-b.** Aucun échec hors de cette famille. `tl2-historique-api` avait échoué (genre `workcal_team` absent de `HISTORY_KINDS`) : corrigé en changeant le genre d'événement (Demande 17), vert.
- `node scripts/ensure-electron.mjs` puis `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs` complet (42,9 min, sur ce même code) : **455 passés, 7 ignorés, 1 en échec** : `documents-one.spec.ts:18` (lecteur OneNote), même famille connue, non corrigé.
- L'e2e prouve que le produit assemblé n'a pas changé (non-régression) ; il n'exerce pas `workcal` (aucun écran).
- **Liste des fériés [H]** : écrite de mémoire (L3133-1, L3134-13), non relue à la source ; `HOLIDAYS_ARE_HYPOTHESIS = true`, `holidaysConfirmed: false` ; le propriétaire la confirme avant toute livraison (Demande 18). Dates de Pâques/Ascension contrôlées sur des dates écrites en dur par l'auteur.
- **Concurrence** : deux postes qui écrivent en même temps les jours de l'équipe donnent un conflit « même champ » (valeur du point gardée) ; la saisie refusée reste, chez son auteur seul, une ligne « retirée » (D-64) dont « retiré par » peut différer du point ; les dates actives sont identiques partout, et la ressaisie rend les trois espaces identiques (essayé). Seule la table `workcal_team_days` peut alors différer par ces lignes.
- Poste sans `workcal.0001_init` : essayé avec un point et un poste d'origine mis à jour face à un point sans le module (opération refusée, rien perdu chez l'auteur). Un poste sans le module ne peut pas rejoindre un point qui l'a (« sauvegarde d'une version plus récente »). Pas d'essai d'un poste en retard qui reçoit l'opération par tirage.
- Rythme non daté ; demi-journée d'absence partielle sur un jour « travaillé » de l'équipe : le jour de l'équipe l'emporte (approximation écrite dans `workcal-resolve.ts`) ; fériés calculés au plus une fois par année et par calendrier (mémorisé).
- Le compte parcourt jour par jour (au plus 365 243 jours) ; aucune mesure de temps.
- Rien vu par une personne, rien sous Windows (D-62). Estimation non recalée.

### Limites du lot CAL-c (session du 2026-11-04, tête de départ `22729e12`)

- **UC** : UC-15, 16, 18, 19, 21 ne sont **pas** déclarés couverts (aucun nombre du produit n'utilise encore les jours des personnes : l'écran le dit). Touchés par le stockage et les droits : **UC-36** (qui écrit, qui lit : essayé au serveur et à l'écran), **UC-37** (Journal « qui a changé les jours de qui », sans dates), **UC-03** (export anonymisé).
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : « Frontières d'architecture : conformes ». `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- Essais rouges d'abord, constatés : 16 essais en échec (« Opération inconnue : workcal.setPerson »), puis verts. **Les essais d'écran et les deux e2e ont été écrits après le composant : pas de rouge constaté pour eux.**
- Ciblé (sur le code final) : `npx vitest run tests/unit/cal- tests/integration/cal- tests/unit-web/cal- tests/unit/migrations-frozen.test.ts tests/integration/f3b-garde-inventaire.test.ts tests/integration/recovery-fields-inventory.test.ts tests/integration/capture-declarations.test.ts tests/integration/f1a-classement-tables.test.ts tests/unit/access.test.ts tests/integration/tl2-historique-api.test.ts tests/unit/a1-menu-personne-seule.test.ts tests/unit-web/a1-` : **22 fichiers, 372 essais passés, 1 ignoré**.
- `npx vitest run --maxWorkers=2` (complet, lancé avant le dernier changement de code, voir plus bas) : **6 fichiers en échec, 19 essais en échec, 12 824 passés, 147 ignorés** (1 215 fichiers). Tous dans la famille connue (lecteur OneNote facultatif absent) : `documents-one` (4), `one-wasm-component` (10), `one-wasm-parity` (2), `formats-matrix`, `formats-pieces` ×2. **Non corrigés, non liés à CAL-c.** Aucun échec hors de cette famille.
- `node scripts/ensure-electron.mjs`, `node scripts/build.mjs`, puis `setsid nohup node scripts/run-e2e.mjs > e2e.log` (complet, 40,0 min) : **457 passés, 7 ignorés, 1 en échec** : `documents-one.spec.ts:18` (lecteur OneNote), même famille connue, non corrigé. Les 457 comprennent `cal-jours-personne.spec.ts` et `cal-jours-comptes.spec.ts` ; `a1-menu-simple` passe avec la rubrique neuve.
- **Dernier changement de code après ces deux passages complets** : l'ordre des contrôles de `workcal.setPerson` (le droit avant l'existence du compte, message de refus sans le nom de la personne visée : un refus n'apprend rien). Rejoué après : `cal-personnes-api` (9 essais), le ciblé ci-dessus (372 essais), `node scripts/build.mjs` puis `cal-jours-personne`, `cal-jours-comptes` et `a1-menu-simple` (4 passés). **Le vitest complet et l'e2e complet ne sont pas rejoués sur ce dernier état.**
- **Essais de fuite, un chemin par essai** (`tests/integration/cal-personnes-fuites.test.ts`, 7 essais) : écran d'un lecteur partiel (`workcal.get` réduit à sa personne, `workcal.people` refusée) ; historique sans projet (aucune date ; **relevé : le filtre du point ne remet aucun de ces événements à un compte limité**, Demande 23) ; état servi et réalignement (deux postes et un point : les lignes sont sur le disque du poste limité, exception accordée, mais pas à son écran ; son écriture converge) ; export anonymisé (ni nom de compte, ni nom d'une personne sans compte, ni identifiant) ; dossier de récupération (`none()` et refus de B présenté sans nom ni date) ; portefeuille (charge, capacités, vue d'ensemble : ni nom ni date).
- **Relance 1 (D-156) — limites** : un compte limité, protégé, coffre vide n'est pas refusé par `workcal.*` (Demande 24, essai `it.fails`) ; l'écran n'a été vu que par des essais automatiques (markup statique et Playwright sous Linux), par personne ; rien essayé sous Windows ; l'ancienne ligne d'une personne sans compte homonyme d'un compte reste dans la base (D-64), non comptée par `calendarFor`, retirable par l'Administrateur.
- **Écrit mais non prouvé** : un poste qui forgerait une opération `workcal.setPerson` pour le compte d'un autre (prouvé à la relance 1, point 11 : rejeu local et rejeu reçu du point refusés) ; un poste en retard sans `workcal.0002` (le comportement de CAL-b se retrouve : « sauvegarde d'une version plus récente » ; non essayé pour 0002).
- **Limites de forme** : le rythme daté est rendu par `calendarFor(…, { asOf })` : un seul rythme sert à toute une période comptée (Demande 21) ; les jours d'une personne ne servent encore à aucun nombre ; un compte limité n'a que sa propre personne dans `workcal.get` (le calcul d'écran d'un lot suivant passera par le serveur) ; le brouillon de l'écran est remplacé si l'état change sous lui (un autre poste écrit) ; les rythmes retirés ne se rétablissent que par une ressaisie à la même date (pas de bouton) ; le motif n'existe pas (Q6 (a)) ; la liste d'anonymisation relève `workcal_people.name` et `removed_by`, un nom cité ailleurs dans un texte libre reste la limite connue de `anonymize.ts`.
- Fichiers hors « Fichiers attribués » touchés par nécessité : Demande 20. Guide : `docs/guide/13-comptes-equipe.md`, section « Jours de travail de chaque personne » ; `node docs/guide/verifier-guide.mjs` signale des images absentes de `test-results/screens` et un commit de référence inconnu : **déjà le cas hors de ce lot, non corrigé** (aucune capture du guide n'est produite ici).
- Rien vu par une personne, rien sous Windows (D-62). Estimation non recalée.

### Limites du lot CAL-d (session du 2026-11-05, tête de départ `8aa0e9c2`)

- **UC** : UC-16 (règles d'échéance) et UC-15 (alerte du jeudi pour le lundi) vérifiés sur le produit assemblé pour les seules règles « dans N jours » du tableau ; UC-18, 19, 21 non touchés. Les autres nombres restent en jours du calendrier (dit à l'écran et au guide).
- Critères : table de D-132 (1) (jeudi 6 → lundi 10, N = 3), samedi (PD-1), fermeture de l'équipe, absence de la personne responsable, après l'échéance (PD-2), N = 1 gardé (PD-3), poste sans lecture (PD-4), calendrier de l'écran ignoré, rejeu pris tel quel.
- `typecheck`, `lint:boundaries`, `lint:overlaps` : verts. Vitest ciblé `t12`, `corr-t12`, `cal-` : verts. Vitest complet (`--maxWorkers=2`) : **19 échecs, 12 960 réussis, 147 ignorés** ; tous dans la famille connue (lecteur OneNote absent : `documents-one` 4, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-matrix`, `formats-pieces` ×2), non corrigés.
- `build` puis e2e `t12-echeances*` en deux passes (4 réussis chaque fois), `cal-*` + `a1-menu-simple` (11 réussis), puis **e2e complet : 461 réussis, 7 ignorés, 1 échec** (`documents-one.spec.ts:18`, même famille). Le dernier ajout (essai d'intégration du tour d'écran) est postérieur au vitest complet ; rejoué seul : 8 essais verts.
- Rouge constaté d'abord : unitaire et intégration serveur. **Pas de rouge constaté** pour l'essai d'écran et les deux e2e neufs (écrits avec le code).
- Limites : rien vu par une personne, rien sous Windows (D-62) ; e2e au jour réel avec calendrier explicite, non rejoué à une autre date système ; un compte limité à un projet ne lit que ses jours (son écran choisit avec ceux de l'équipe, le serveur décide) ; un seul rythme sert à toute la période comptée (Demande 21) ; l'écran de l'équipe ne rétablit pas une fermeture retirée (on la ressaisit) et garde tel quel un rythme à demi-journées ou deux semaines ; Demandes 25 à 27 ouvertes ; Demande 24 inchangée (`access/service.ts` non touché).


### Limites du lot CAL-e (session du 2026-11-05, tête de départ `35eda952`)

- **UC** : UC-15 (rappels du projet, rappels du tableau, retards des messages) et UC-19 non touché (les références restent en jours du calendrier) ; UC-16 pour les cartes du tableau. Vérifiés sur le produit assemblé.
- **Nombres passés en jours de travail** : « dans N jours » d'un rappel (jours travaillés d'aujourd'hui à l'échéance, bornes comprises) ; « en retard de N jours » (jours travaillés après l'échéance jusqu'à aujourd'hui, aucun nombre avant le premier) ; « demain » (lendemain civil travaillé) / « au prochain jour de travail » / « tombe un jour non travaillé » ; horizons « échéance proche » (aujourd'hui + 3 jours de travail), jalons, réunions (aujourd'hui + prochain jour de travail), « Me prévenir » du tableau ; « N jours de travail de retard » des messages. **Inchangés** : « en retard » (dates), cases en retard (comptes de cases, aucun nombre de jours), tableau de bord, préparation de réunion, `launch-reminder.ts`, prêt.
- **Propositions à ratifier** : l'horizon « proche » garde sa taille d'avant (3 jours de travail après aujourd'hui) mais l'étiquette peut afficher 4 (bornes comprises) ; une carte tombant un jour non travaillé est annoncée dès le dernier jour travaillé qui précède (même avec « le jour même ») ; la carte du tableau garde le nom de son responsable (seul ajout aux champs conservés).
- **Preuve** : rouge d'abord (`cal-rappels-jours.test.ts` : 23 en échec sur 28 avant le code), commité. `typecheck` web : 0 erreur ; node : seules les erreurs préexistantes des e2e (types DOM), aucune dans `src/` ni dans les essais de ce lot ; `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement. Vitest ciblé (`cal-`, `a4-`, `tl1b-`, `communications`, `t7-`) : vert. **Vitest complet : 20 échecs, 13 065 réussis** ; 19 sont la famille connue (lecteur OneNote absent : `documents-one` 4, `one-wasm-component` 10, `one-wasm-parity` 2, `formats-matrix`, `formats-pieces` ×2), non corrigés ; le 20e, `t12-echeances-sans-effet` (mon chargeur importait `rules-due`, puis un commentaire le nommait), **corrigé** et rejoué vert. Une suite (`tl1b-notification`) a échoué une fois au chargement sous charge, verte seule et au rejeu. Build ; e2e `cal-rappels-jours`, `cal-*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications` : 25 réussis ; e2e complet : voir la ligne suivante.
- Pas de rouge constaté pour l'essai d'écran et l'e2e neufs (écrits avec le code). Les e2e partent du jour réel avec calendrier explicite (sept jours sur sept, fériés retirés ; fermetures et absence autour du jour réel pour `cal-rappels-jours`) ; non rejoués à une autre date système.
- **Limites** : rien vu par une personne, rien sous Windows (D-62) ; un compte limité compte avec ses propres jours et ceux de l'équipe pour les autres (aucune lecture neuve, non écrit à l'écran du centre : Demande 28) ; un seul rythme sert à toute la période comptée (Demande 21) ; phrase du centre `ReminderCenter.tsx` et guide 13 : Demande 28 ; captures du guide non rejouées (Demande 29).

- 2026-11-05, CAL-e, **e2e complet : 472 réussis, 7 ignorés, 2 échecs** : `documents-one.spec.ts:18` (famille connue, lecteur OneNote absent) et `m1-mots-refus.spec.ts:136`, **causé par ce lot** (vert sur la tête de départ, rouge seul avec le code) : l'assertion `:165-166` (« aucun appel d'écriture pendant l'essai d'une méthode ») liste les lectures permises ; le centre de rappels, monté pendant l'essai, lit maintenant `workcal.get` (lecture pure, toujours permise, jamais une écriture). Assertion rendue fausse relevée avant modification : la liste blanche des lectures ne contient pas `workcal.get` ; je l'y ajoute (aucune écriture n'est admise de plus). Fichier hors du bloc « CAL-e » : relevé par l'e2e complet, Demande 30.

### Limites du lot CAL-f

- **UC** : UC-16 (bouton « dans N jours de travail », échéance « N jours de travail après » d'une carte qui se répète) et UC-15 (mêmes jours que les rappels). UC-37 : seul passage accordé par ORCH (D-169) dans `automation-undo.ts`, la clé de l'échéance lue par `dueKeyOf` (« Annuler » remet la date écrite par le bouton sur « Tableau libre ») ; le reste du périmètre n'est pas touché. Cadences inchangées ; serveur et types partagés inchangés (champs facultatifs : `PlanState.dueDays`, `PlanState.templates[].assignee`, `ButtonContext.dueDays`, `ButtonRunResult.notes`, `OpenCreated.dueDays`, `PlanCard.hasDue`, `PlanCard.hasAssignee`, `PlanState.templates[].hasDue`, `PlanState.templates[].hasAssignee`, argument `dueDays` de `readButtonContext`).
- **Fichiers** : `src/core/domain/{automation-steps,automation-repeat}.ts` ; `src/renderer/features/projects/views/{automation-run,automation-open,use-automations,use-open-repeats,automation-messages,automation-repeat-messages}.ts` ; phrases de transition `workdays-messages.ts`, `people-workdays-messages.ts`, commentaire de `WorkDaysPage.tsx` ; guides 04 et 13 ; essais : `cal-gestes-jours` (unitaire), `cal-gestes-ecrans` (unit-web), `cal-gestes-repetitions` (intégration, vrai module : 11 essais du lot, 9 de la relance 1, 6 de la relance 2), `cal-gestes-jours.spec.ts` (e2e) ; adaptés : `t11-gestes`, `t11-repetition`, `t11-execution` (via `t11-exec-montage`), `t11-repetition-ecrans`, `cal-jours-equipe-ecran`, `cal-jours-equipe.spec`. Aucun `automation-run` n'appelle une méthode neuve (`t11-balayage` vert). Le choix des jours (`dueDaysFrom`, pur) est dans `automation-run.ts` ; leur lecture (`loadDueDays`) dans `use-automations.ts`.
- **Règles tenues** : échéance non posée (et phrase) quand les jours ne se lisent pas (compte sans `workcal.people` pour la carte d'une autre personne, lecture refusée ou en échec, aucun jour de travail avant 2999), jamais d'exception après la création d'une carte ; N = 0 aussi (jours non lus = non posée) ; origine des jours et « tombe un jour non travaillé » dits dans l'aperçu, le message après l'appui, la ligne de la carte neuve et le bandeau d'ouverture.
- **Rouge d'abord** commité : unitaire et écran 29 en échec sur 31, intégration 10 sur 11 (la non-régression de la cadence est verte avant le code) ; l'e2e neuf a été écrit après le code (pas de rouge constaté).
- **Preuve** : voir les lignes de journal ci-dessus (vitest en tranches, build, e2e).
- **Limites** : rien vu par une personne, rien sous Windows (D-62) ; e2e au jour réel avec calendrier explicite, non rejoué à une autre date système ; chaque jour compté prend le rythme en vigueur ce jour-là (CAL-r, intégré par ORCH) ; `dueFromToday` n'est plus employée (gardée exportée) ; Demandes F1 à F3 ouvertes. **Relance 1** : (c) **limite non attribuée (F2)** : un compte qui lit les jours de tout l'espace (`workcal.people`) et n'a pas de ligne à son compte compte avec la ligne sans compte de son homonyme (D-156 (c)) ; `dueDaysFrom` regarde les lignes reçues et ne devine pas le lien entre le nom et la personne ; un compte sans `workcal.people` ne reçoit que sa ligne et compte avec elle, sinon avec les jours de l'équipe, jamais avec la ligne d'un homonyme ; le calcul par le serveur (F2) la lèverait ; « Rien à faire » joint désormais toutes les raisons par « ; » ; points (a) et (b) : essais ajoutés, verts dès l'écriture (comportement déjà juste). **Relance 2** : « Annuler » sur « Tableau libre » (passage `automation-undo.ts`, D-169) ; la personne dont on compte les jours est lue sur la carte créée (valeur par défaut du champ « Responsable » comprise) pour la répétition, et l'aperçu de la carte neuve reprend la valeur par défaut du champ.

### Limites du lot CAL-r

- **UC** : UC-15 et UC-16 (règles d'échéance, rappels, messages comptés sur le calendrier d'une personne) ; UC-18 préparé (préalable de CAL-g : `workWeightBetween` essayé à travers un changement). Rien n'est « couvert » pour une personne : aucun écran n'a changé.
- **Fichiers** : `src/core/domain/workdays.ts`, `src/core/domain/workcal-resolve.ts` ; essais : `tests/unit/cal-rythme-periodes.test.ts` (neuf, 14), ajouts à `cal-resolution` (+4), `cal-jours-domaine` (+1), `cal-personnes-api` (+1), `cal-echeances-serveur` (+2, dont l'essai serveur obligatoire d'une règle d'échéance qui franchit le changement) ; fiche (journal, Demandes, limites). Contrat, serveur, écrans, guide : non touchés.
- **Preuves** (tête de travail après `874cb083`) : essais rouges commités d'abord (21 échecs sur le code d'avant), puis verts (84 sur les cinq fichiers) ; `npm run typecheck`, `lint:boundaries`, `lint:overlaps` : conformes ; vitest complet : 13 093 réussis, 19 échecs, 147 ignorés, **tous dans la famille connue du conteneur** (`formats-matrix`, `formats-pieces` unitaire et d'intégration, `one-wasm-component`, `one-wasm-parity`, `documents-one`) ; aucun essai `cal-`, `t12-`, `a4-`, `tl1b-`, `communications` en échec, aucune assertion existante retouchée ; `node scripts/build.mjs` : réussi ; e2e ciblés (`cal-*`, `t12-echeances*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications`) : 29 réussis ; e2e complet sur le build final (`PROJECT_OS_REQUIRE_ACCESS=1`) : 473 réussis, 6 ignorés, 2 échecs d'environnement : `documents-one` (lecteur OneNote absent) et `imports-access` (composant Access non préparé, `component.json` absent de `build/access`, JDK 21 ; rejoué seul : même message, ce n'est pas un échec de charge).
- **Limites** : rien vu par une personne, rien sous Windows (D-62) ; e2e au jour réel, non rejoué à une autre date système ; **le rythme de l'équipe reste unique et non daté** : le changer recompte aussi les jours passés de l'équipe (à reprendre avant CAL-g si la charge passée doit rester figée) ; `asOf` reste passé par les appelants mais n'a plus d'effet pour une personne à périodes (phrases « le rythme en vigueur le jour du tour sert à toute la période comptée », guides 04 et 13, et commentaires « Demande 21 » : à mettre à jour par ORCH) ; les périodes d'une personne à `from` égal : la dernière de la liste l'emporte (le serveur refuse déjà les doublons) ; un début de période avant 2000 vaut dès 2000-01-01 ; un compte limité qui ne lit que sa propre personne garde la limite de CAL-d.
- **Demandes** : R1 (commentaire inexact de `person.rhythm`, contrat et `read.ts`) ouverte ; R2 relevé sans suite.

### Limites du lot CAL-g

- **UC couverts** (à ne dire « couverts » que sur ces preuves) : UC-18 (charge, capacité), UC-21 (charge partagée), UC-36 (lecture partielle sans fuite). Tête de départ `5dbc33ff`.
- **Fichiers modifiés** : `src/core/finance/workload.ts`, `src/core/portfolio/workload.ts`, `src/core/contracts/api/{finance,portfolio}.ts` (champs facultatifs `days`, `capacity`), `src/backend/modules/{finance,portfolio,access}/service.ts`, `scripts/check-boundaries.mjs` (trois exceptions), `WorkloadTab.tsx`, `WorkloadPanel.tsx`, guides 06 et 07 ; essais neufs (cinq) ; essais existants adaptés : `finance.test.ts`, `portfolio-capacity.test.ts`, `e2e/finance.spec.ts`.
- **Commandes et nombres** : typecheck 0 erreur ; `lint:boundaries` et `lint:overlaps` conformes ; build ; vitest complet 24 échecs dont 5 à moi, corrigés (19 propres au conteneur : OneNote/ODB absent, `formats-matrix`, `formats-pieces`) ; e2e complet sur le build final : 473 passés, 3 échecs — `documents-one` (ONE) et `imports-access` (Access), propres au conteneur, et `t6-inserer-colonne` rejoué seul : 3 sur 3 passés (instable, sans lien avec la charge). Vitest complet non relancé après le dernier correctif ; les fichiers concernés l'ont été.
- **Limites** : rien vu par une personne ; rien sous Windows ; `faketime` absent, e2e complet non rejoué à une autre date système ; mesure `PORTFOLIO_BENCH=1` non faite ; le rythme de l'équipe n'était pas daté (CAL-k) : le changer redistribuait les semaines passées (daté depuis l'intégration de CAL-k, D-174 : un nouveau rythme vaut à partir de sa date) ; Alsace-Moselle non datée ; une fermeture, une absence ou un jour travaillé saisi sur une date passée change la charge et la capacité de cette période ; projet emprunté compté avec les jours de l'emprunteur jusqu'à CAL-i ; phrase de transition et `docs/CONTRACTS.md` laissés à ORCH.
- **Demandes** : G1 (voir plus haut).
- **À dire au propriétaire** : période pleine = rythme habituel de la personne (un temps partiel ne réduit pas sa capacité) ; une personne qui travaille une semaine sur deux a une capacité 0 la semaine vide ; un jour travaillé en plus compense une absence de la même période sans dépasser la capacité saisie ; corrections sur des dates passées et Alsace-Moselle non datée ; élément sans jour de travail réparti en jours du calendrier.

### Limites du lot CAL-k

- **UC** : UC-15 et UC-16 (jours de travail de l'équipe comptés, règles d'échéance et rappels qui franchissent un changement de rythme de l'équipe) ; UC-18 préparé (la charge de CAL-g lit le même calendrier). Rien n'est « terminé » pour le chantier : CAL-g, CAL-h, CAL-i restent.
- **Fichiers** : `src/core/contracts/api/workcal.ts`, `src/core/domain/workcal-resolve.ts` ; `src/backend/modules/workcal/{index,migrations,read,service}.ts` ; `src/renderer/features/workdays/{WorkDaysPage.tsx,workdays-messages.ts,team-rhythm-messages.ts}` (neuf) ; `docs/guide/13-comptes-equipe.md` (le seul bullet « Jours de la semaine ») ; essais neufs : `tests/unit/cal-rythme-equipe.test.ts` (16), `tests/integration/cal-rythme-equipe-api.test.ts` (15), `tests/unit-web/cal-rythme-equipe-ecran.test.ts` (18), `tests/e2e/cal-rythme-equipe.spec.ts` (1) ; essais existants modifiés (relevés ci-dessus) : `migrations-frozen` (+1 entrée), `cal-workcal-api` (2 assertions), `cal-workcal-portees` (liste des tables), `cal-jours-equipe.spec.ts` (écran daté). `src/renderer/api/workcal.ts` : aucun changement nécessaire (`saveTeamDays` passe les paramètres tels quels).
- **Preuves** (tête de travail `1d01e7ff` : le code n'a pas changé après le build) : essais rouges commités d'abord (voir le journal) ; `npm run typecheck` (programmes node et web) 0 erreur ; `npm run lint:boundaries` conforme ; `npm run lint:overlaps` aucun chevauchement ; vitest par tranches (`--maxWorkers=2`, le passage complet en une fois a dépassé la limite de 30 minutes d'une commande de fond et n'a pas été exploité) : unit **14 échecs / 7 334 réussis**, unit-web **2 200 réussis**, intégration **5 échecs / 5 948 réussis**, les 19 échecs étant de la famille connue du conteneur (`one-wasm-component` 10, `one-wasm-parity` 2, `formats-matrix` 1, `formats-pieces` 1 + 1, `documents-one` 4 : lecteur OneNote/ODB absent) ; `node scripts/build.mjs` réussi ; **e2e COMPLET** sur ce build, après le dernier correctif de code (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`) : **491 réussis, 6 ignorés, 2 échecs** (`documents-one.spec.ts:18`, `imports-access.spec.ts:25` : lecteur ONE / pilote Access absents du conteneur, même cause que le vitest) ; y compris `cal-rythme-equipe` (1), `cal-jours-equipe` (1, modifié), les autres `cal-*`, `t12-echeances*`, `a4-rappels`, `tl1b-rappels-cartes`, `communications`, tous verts, aucun rejeu nécessaire.
- **Limites** : rien vu par une personne, rien sous Windows (D-62) ; l'e2e part du jour réel et n'a pas été rejoué à une autre date système ; l'e2e `cal-rythme-equipe` n'essaie pas l'effet d'un rythme daté sur une règle d'échéance en application assemblée (cet effet est essayé en unitaire et en intégration sur le vrai module : `cal-rythme-equipe`, `cal-rythme-equipe-api`) ; le point sans `workcal.0003` est simulé avec le code d'aujourd'hui (voir K1) ; le chemin « brouillon sans date » de `paramsOfTeamDraft` (ancien sens) était encore pris par l'écran quand on vidait la date (**corrigé par ORCH, D-174** : il n'est pris que si les cases ont changé, et l'enregistrement est alors refusé sans date ; il sert aux essais de CAL-d).
- **À dire au propriétaire** (Q3 : « un changement de jours ne vaut que pour la suite ») : (1) une **date passée est permise** (correction, comme pour une personne) : l'écran le dit, mais les jours déjà écoulés depuis cette date sont alors recomptés avec le nouveau rythme ; (2) **retirer un rythme déjà commencé** recompte de même les jours passés qui en dépendaient (gardé « retiré », rétablissable) ; (3) la case Alsace-Moselle, une fermeture ou un jour noté sur une date passée restent des corrections du passé (limite de CAL-g, inchangée) ; (4) un rythme de deux semaines ou en demi-journées de l'équipe n'est pas modifiable depuis l'écran (gardé tel quel et dit), comme avant.
- **Hors lot, à faire par ORCH à l'intégration** : `TEAM_PHRASE` et `ONLY_RECORDED_NOTE`, guide 04, les phrases de limite « le rythme de l'équipe n'est pas daté » (guide 13 `:261`, `workdays` / STATUS, fiche et commentaires de `read.ts`/contrat si besoin), `docs/CONTRACTS.md` (ligne `workcal.setTeam` : `rhythms` facultatif, `WorkcalWithdrawn.rhythm`, table `workcal_team_rhythms`). **Fait par ORCH (D-174).**
- **Demandes** : K1 (information).

### Limites du lot CAL-h

- **UC** (à ne dire « couverts » que sur preuve) : **UC-16** (planning et échéance qui se répète en jours de travail) : le Planning grise l'en-tête et les colonnes selon les jours de l'équipe (rythme daté compris, plus de samedi ni de dimanche en dur) et hachure la barre d'un élément selon les jours de sa personne responsable — prouvé par 124 essais neufs dont l'e2e assemblé en équipe (Paul, Sophie, Rémi, Lou), et « tombe un jour non travaillé » de l'échéance qui se répète (F3) prouvée sur le vrai module et sur l'application assemblée. **UC-19** : les écarts des références se comptent en jours de travail de l'équipe (« +10 jours de travail »), prouvé en rendu, en unitaire (échantillon, rythme daté, demi-journée) et en e2e. **UC-36** : `planning.workdays` ne rend à un compte limité que les lignes des éléments qu'il lit (réponse identique à `planningDays` sur ces seuls éléments, 60 tirages ; aucune date d'une personne dont il ne lit aucun élément ; aucun refus inscrit). Rien n'est « terminé » pour le chantier : la reprise du projet emprunté (H1), CAL-i et CAL-j restent.
- **Fichiers modifiés** : `src/core/domain/workday-spans.ts` (neuf), `src/core/domain/timeline-scale.ts` ; `src/core/contracts/api/planning.ts` (neuf), `src/core/contracts/api/index.ts`, `src/backend/modules/planning/{index,service}.ts` (neufs), `src/backend/modules/registry.ts`, `src/core/access/catalog.ts` (l'entrée `planning.workdays`), `src/backend/modules/access/service.ts` (`MODULE_VIEWS`, son cas de `filterModuleView`, ses imports) ; `src/renderer/features/projects/views/{use-plan-days.ts (neuf),timeline-days.css (neuf),TimelineView.tsx,timeline-messages.ts,use-due-repeat.ts,automation-due-messages.ts}`, `src/renderer/features/projects/BaselinesTab.tsx`, `src/renderer/features/workdays/people-workdays-messages.ts` (`COPY_NOTE` seul) ; guides 04, 05, 13 (passages attribués) ; essais neufs : 7 fichiers vitest et 3 e2e (voir l'étape 1) ; essais existants modifiés : `t8-planning-domaine.test.ts` (`:49`), `baselines.spec.ts` (`:89, :93, :105, :121, :122`). Aucune table, aucune migration, aucune écriture, aucun événement ; `workcal/**`, `renderer/api/workcal.ts`, `baselines.ts`, `core/**` du serveur, `styles.css`, `check-boundaries.mjs`, `docs/CONTRACTS.md` : non touchés.
- **Commandes et nombres** : voir « Journal du lot CAL-h », étape 3 (typecheck 0 erreur ; frontières conformes ; chevauchements 0 ; 124 essais neufs verts ; vitest complet 13 490 réussis, 19 échecs de la famille connue du conteneur ; e2e complet 493 réussis, 3 échecs dont 2 de la famille connue et `f1b-signature-fichier` rejoué seul 3 sur 3 vert).
- **Limites** :
  - **(f) Projet emprunté — levée par ORCH (D-180, reprise H1 faite)** : le lot ne passait jamais le projet à `loadCalendarsFor`, à `loadDueDays` ni à `readCalendars` (reprise H1 : ORCH, à l'intégration du second de CAL-h et CAL-i). Un projet emprunté reste compté, au planning (en-tête, hachures), aux références et à l'échéance qui se répète, **avec les jours de l'emprunteur** (une personne nommée chez le prêteur et inconnue chez l'emprunteur compte avec l'équipe locale). L'origine « jours du projet » est livrée et essayée (phrase et titre de barre), pour que la reprise ne touche aucune phrase ; elle n'apparaît pas avant la reprise.
  - **(g) Hachures des personnes** : servies aux seuls comptes à qui `planning.workdays` est acquis sans condition sur le projet (lecture du projet, groupe « Objets » sur le projet, ou la capacité elle-même). Les lecteurs par type, par élément ou sous règle ne voient déjà aucun élément au planning (constaté à l'e2e : Rémi n'a pas d'onglet Planning sur Alpha) ; un lecteur par capacités nommées (Lou) voit les barres **sans hachure**, avec la phrase des droits, et sans aucun refus au Journal. Q2 (1) (« pour ceux qui lisent ce planning ») est donc servi en partie ; l'élargir demande de changer l'aperçu des droits (`access.myPermissions` ne prend qu'un projet : K, hors du lot).
  - Rien vu par une personne ; rien sous Windows (D-62) ; l'e2e part du jour réel et n'est pas rejoué à une autre date système (`faketime` absent).
  - La lecture des jours de l'équipe et celle des jours des responsables se relisent sur `workcal.*`, `access*` et toute écriture du projet ; une fenêtre de dates hors du format AAAA-MM-JJ valide (année au-delà de 9999) ne se lit pas et la phrase « les jours de travail ne se lisent pas depuis ce poste » est alors dite, à tort mais sans effet (rien n'est grisé).
  - La casse des noms (« claire » / « Claire » : deux noms pour `calendarFor`, règle PD-5) : voir H2.
  - L'écart des références en jours de travail utilise les jours de l'équipe seuls (Q1 (1)) : l'écart d'un élément dont le responsable a ses propres jours reste celui de l'équipe.
- **À dire au propriétaire** (propositions réversibles) : (a) sur une ligne, les jours d'une personne ne sont montrés que pendant la période de l'élément ; ailleurs, ce sont ceux de l'équipe. (b) Le grisé n'existe qu'à l'échelle « par jour ». (c) Les écarts des références comptent avec les jours de l'équipe (Q1 (1)), et une demi-journée y compte 1. (d) Les corrections du passé (Alsace-Moselle, fermeture, absence ou rythme saisis sur une date passée) changent le grisé et les écarts de ces jours ; un rythme daté de l'équipe n'en change aucun (essayé sur le vrai module). (e) Un compte limité ne voit pas « tombe un jour non travaillé » pour la carte d'une autre personne dont il ne lit pas les jours (F2 ouverte, D-164). (f) Un projet emprunté reste compté avec les jours de l'emprunteur jusqu'à la reprise H1. (g) Les hachures des personnes ne sont servies qu'aux comptes qui lisent le projet ; le cas des lecteurs par capacités nommées est dit à l'écran.
- **Demandes** : H1 (reprise du projet emprunté : ORCH, inchangée), H2 (casse des noms, information), H3 (écarts à la liste fermée, information).
- **Hors lot, à faire par ORCH à l'intégration** : phrase de transition (`TEAM_PHRASE`, `ONLY_RECORDED_NOTE`, guide 13 « Limite actuelle » et phrase de l'équipe, guide 04 `:844`), `docs/CONTRACTS.md` (module `planning`, `planning.workdays`, filtre d'`access/service.ts`, `workday-spans.ts`, `Graduation.off`), avis à U (la règle `.timeline-day.weekend` de `styles.css:300` n'a plus d'effet), report dans la section CAL-i (I2 retirée), reprise H1 et ses essais (`cal-planning-pret`). **Fait par ORCH (D-179)**, sauf la reprise H1 (à l'intégration de CAL-i) ; avis à U écrit (LIVRAISONS).
- **(h), ajoutée par ORCH (D-179)** : un compte qui écrit un élément d'un projet peut y nommer n'importe quelle personne comme responsable et voir ainsi, au planning, ses jours non travaillés pendant la période de cet élément (fenêtre de 1 200 jours au plus) ; Q2 (1) (« Sophie … sans les voir à l'écran ») n'est donc tenue que pour un compte qui n'écrit aucun élément. Aucune borne technique sans règle du propriétaire (question posée) ; essai `cal-planning-ecrivain`.

### Limites du lot CAL-i

- **UC** : UC-42 (la copie ne quitte pas le poste : essais 6a et 6b verts), UC-15, UC-16, UC-18, UC-36, UC-03 : couverts par les essais d'intégration et l'e2e `cal-pret-jours` sous Linux, postes simulés ; rien sous Windows (D-62).
- **Non fait** : point (i) `anonymize.ts` (I3) ; essais « prêt ouvert avant la mise à jour, rendu après » et « copie rendue avant la mise à jour » (poste ancien non simulé) ; `[À VÉRIFIER]` `disableTeam` après réalignement ; essai de fuite 1 sur `filterResult` seulement indirect ; retour Paul/Marie non rejoué en e2e.
- **Limites I1** : l'archive d'état initial porte la copie (guide d'exploitation, I6) ; sauvegardes et exports du poste de Marie la portent ; effacement au mieux (SSD) ; réinstallation de Marie : copie et ligne de relais perdues ensemble ; report limité à la portée projet directe ; aucun retrait défensif dans la copie servie au réalignement.
- **Autres** : un prêt d'avant la mise à jour ne porte aucun jour ; `portfolio.workload` inchangé (I5) ; reprise des lecteurs de CAL-h : H1 (ORCH) ; instables du conteneur : ONE, `formats-matrix`, `imports-access`.
- **Points (a) à (k) à dire au propriétaire** : (a) rien avec un don définitif ; (b) seuls les jours portés comptent pour un projet prêté ; (c) copie dans le fichier du prêt et du retour seulement ; (d) archive d'état initial chez l'exploitant ; (e) rythme et jours travaillés voyagent ; (f) passé compris ; (g) « nommées » = responsables, ressources, modèles, boutons, valeurs par défaut, corbeille ; (h) charge partagée avec les jours de l'espace ; (i) instantané du jour du prêt ; (j) dates visibles en lecture seule chez l'emprunteur ; (k) reprise sans accord : jours propres.

**Réponses d'ORCH (D-182)** : J1 complétée et confiée au titulaire du prêt (hors lot ; voir le bilan) ; J2 faite ; J3 et J4 : information prise.

### Limites du lot CAL-j

- **UC** : UC-42 (prêt d'un projet) et UC-15 (retards) : **couverts pour l'échéance et le retard d'un prêt**, par les essais d'intégration (`cal-pret-echeance-serveur` 18, `cal-pret-aujourdhui` 10, deux postes simulés, horloges injectées, Paris) et par l'e2e `cal-pret-echeance` sur le build final (deux applications Electron, Linux, postes simulés) ; rien sous Windows (D-62). Ce n'est pas la preuve que tout UC-42 ou UC-15 est couvert : la cadence des cartes qui se répètent reste en jours du calendrier (F2).
- **Fichiers modifiés** : `src/backend/modules/projectfile/relay.ts` (`todayOf`, `listRelays`, import), `src/core/domain/project-relay.ts`, `src/core/domain/relay-text.ts`, `src/core/contracts/project-relay.ts` (commentaires), `src/core/contracts/api/projectfile.ts` (`due.counted`), `docs/guide/16-partage-de-projet.md` (trois passages), `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` (journal, Demandes, limites) ; essais neufs `tests/integration/cal-pret-aujourdhui.test.ts`, `tests/integration/cal-pret-echeance-serveur.test.ts`, `tests/unit/cal-pret-echeance.test.ts`, `tests/unit/guide-cal-pret-echeance.test.ts`, `tests/e2e/cal-pret-echeance.spec.ts`, `tests/e2e/helpers/cal-pret-calendrier.ts` ; essais existants : `tests/integration/f3-relais-table.test.ts` (`:100`, `:102` seulement), `tests/e2e/f3-relais-projet.spec.ts` (ce que le bloc écrit). Aucun autre fichier.
- **Commandes et nombres** : voir « Étape 3, preuve » au journal (typecheck, frontières, chevauchements, vitest ciblé 2 195 et complet 13 836 réussis / 19 échecs connus, build, e2e ciblés 6, e2e complet 498 réussis / 6 ignorés / 2 échecs connus).
- **Limites** : (1) la Demande 5 n'est prouvée qu'en intégration, fuseau fixé à Paris dans le processus d'essai ; le conteneur est en UTC et `faketime` est absent : aucun rejeu à une autre date système ; (2) le **retard** n'est pas observé en e2e (l'horloge du processus principal n'est pas injectable, D-142 ; une date de fin passée est refusée) : il est prouvé en intégration ; (3) l'e2e neuf dépend de l'heure réelle près de minuit (garde de minuit : attente bornée à 10 minutes, contrôle du jour avant chaque assertion qui en dépend) ; (4) témoins **non** prouvés par mutation (verts à l'écriture) : état « en retard le lendemain », `soonDays`, fin `0001-01-01`, « sans calendrier », garde de F3B, date un samedi acceptée, reprise sans accord / « Rendre » → aucune échéance, « lire n'écrit rien », garde du guide ; prouvés : aucune lecture de l'horloge, cas « noms » et « prêt d'avant la mise à jour » ; (5) les jours restants (jamais affichés) ne sont comptés en jours de travail que jusqu'à 3 ans ; (6) un prêt d'avant la mise à jour de CAL-i se compte avec les jours de l'équipe du poste de l'emprunteur (jamais ceux d'une personne) ; (7) la fenêtre de confirmation de celui qui a prêté ne dit aucun nombre ; `overdueDays` du refus de F3B reste en jours du calendrier ; (8) la **transition n'est pas close** : phrases de transition, guides 13 et 04 non touchés (Demande J2) ; (9) rien sous Windows.
- **Points à dire au propriétaire** (D-181, propositions réversibles, non bloquantes) : (a) chez celui qui prête, jours de l'**équipe de son poste** ; chez celui qui tient le projet, jours **portés par le prêt** ; jamais ceux d'une personne ; (b) la copie étant un instantané du jour du prêt, si celui qui a prêté change les jours de son équipe ensuite, les deux postes peuvent dire **deux nombres différents** jusqu'au prochain prêt ; chaque poste garde sa date de fin (« Prolonger ») ; (c) « En retard » **sans nombre** tant qu'aucun jour de travail n'est passé depuis la date de fin (prêt à rendre un vendredi, vu le samedi ou le dimanche) ; « En retard de 1 jour de travail » le lundi ; (d) « tombe un jour non travaillé » est dit dans la liste « Prêts en cours » et dans le bandeau de la fiche à partir du jour de l'échéance ; rien dans le formulaire du prêt (Q4 (d) non retenue) ni dans la fenêtre de confirmation ; la date n'est jamais déplacée ; (e) copie illisible ou date hors de 2000 à 2999 : retard en **jours du calendrier**, et la ligne le dit ; (f) la fenêtre de confirmation ne dit aucun nombre ; (g) Demande 5 : « aujourd'hui » est le jour de l'heure locale de l'ordinateur (avant, entre minuit et 1 h ou 2 h, une date de fin d'hier était acceptée et le retard dit un jour trop tard) ; (h) seule la cadence des répétitions reste en jours du calendrier (F2 ouverte), avec Q3 (dates, filtres de période, préparation de réunion, durées de phase et formules publiées, durées de sécurité) ; restent ouvertes hors de ce lot : I5 (charge partagée d'un projet emprunté), F2, limite (h) de CAL-h.
- **Demandes** : J1 (jours UTC des instants montrés), J2 (phrases de transition, CONTRACTS, inventaire, STATUS, registre : ORCH à l'intégration), J3 (information), J4 (information : la Demande 5 peut être intégrée seule).

### Limites du lot CAL-l

(Réécrites à la fin de la relance 1, D-186. Ce qui est « couvert » l’est sur preuve ; le reste est dit.)

- **UC** : UC-16 (cartes et échéances qui se répètent en jours de travail, changement de la façon de compter) : **couvert** par les essais d’intégration à deux postes et le point (vrais modules, horloge injectée, Paris), y compris le refus définitif du changement par le point (essais 2.28 : l’auteur reprend l’état du point, les trois copies sont égales, aucune carte d’une seconde cadence) ; réserve : le point ancien est lu, non essayé. UC-21 (charge partagée d’un projet emprunté), UC-42 (jours portés pour un projet emprunté) et UC-36 (rien d’un projet non lu ne fuit : `cal-charge-pret-serveur` 5.6 à 5.9, `cal-charge-fuites`) : **couverts** par l’intégration et par les e2e `cal-cadence-jours` et `cal-charge-pret` (ce dernier instable au même pas que `cal-pret-jours`, voir plus bas). UC-15, UC-18 et UC-19 : par les mots seulement. Rien n’a tourné sous Windows (D-62) ; rien n’a été vu par une personne.
- **Fichiers modifiés par la relance 1** : `src/backend/modules/sync/service.ts` (branche du refus de l’envoi, `noteModeChangeRefused`, `paramsOf`, phrase du message : passage CH-122), `src/core/domain/automation-repeat.ts` (`isModeChangeOperation`, `pendingWorkdays`), `src/renderer/features/projects/DueRepeatSection.tsx` (`dueToggleState`, bouton grisé, phrase du mode, effet sur `mode`), `views/automation-due.ts` (point final), `views/automation-mode-change.ts` (vraie raison dans l’aperçu) ; guides 04, 07, 13 et 16 ; essais : `cal-cadence-jours`, `cal-cadence-serveur`, `cal-cadence-ecrans`, `cal-charge-pret`, `cal-charge-pret-serveur`, `cal-mots-depart`, `guide-cal-cadence`, e2e `cal-cadence-jours` et `cal-charge-pret` ; la fiche (journal, Demandes L2, L4, L5 corrigées, L6 et L7, ces Limites).
- **Commandes et nombres** : voir « Relance 1, preuve finale » au journal (vitest 7 861 + 6 216 réussis / 19 échecs connus du conteneur ; e2e complet 502 réussis, 6 ignorés, 2 échecs connus).
- **Limites** : (1) **témoins de l’étape 1 : prouvés par mutation en R13** (journal), sauf mutants équivalents dits : `planOpening` (`lastDone < firstOn ? 0 :`), `[y, y+1]` du helper de 1.17, deux gardes redondantes de 2.8, égalité de l’état commun de 2.17 ter, jambe en unité `day` de 2.16 ; (2) R1 : la condition `code === 'VALIDATION'` n’a pas de témoin distinct de `!r.conflict` (un refus `FORBIDDEN` sans conflit ou `INTERNAL` n’est pas produisible avec les vrais modules) ; (3) **point ancien** (refus `VALIDATION` de schéma strict puis réalignement sur une copie sans `automations.0004`) : lu (`alignPreparedSchema`), non essayé ; un vrai poste ou point d’avant n’est pas observable dans le conteneur ; (4) **deux gestes de retard** : une modification ordinaire d’un poste en retard de deux gestes réécrit la répétition (D-60 (1)) ; la refuser demanderait une trace du dernier geste (essai témoin 2.7 quater) ; (5) **sonde** : un client modifié qui peut réclamer une carte apprend, refus par refus, si **un jour passé ou l’un des deux jours suivants** (`TODAY_SKEW_DAYS` = 2) est une date de la cadence d’une autre personne, c’est-à-dire ses fermetures de demain et d’après-demain (L5) ; (6) non faits en R12 : `couverture-18` et `mots-guides-3` (valeurs rendues de `dueSaid` et `dueOffDays` avec la formule du départ en unit-web), le volet « version plus récente / plus ancienne » de `couverture-12` sur 2.17 bis, et l’optimisation de la lecture partagée du projet porté (code, hors liste) ; le motif `\b…\b` des mots interdits reste dans `t11-echeance-ecrans`, `t11-repetition-ecrans`, `t11-textes` ; l’essai d’`ecrans-6` lit le texte source (fragile à un renommage) ; (7) `faketime` absent, e2e jamais lancés à 23 h 55 (garde de minuit prouvée par lecture du texte et mutations) ; (8) **instabilité du conteneur** : `cal-charge-pret` et `cal-pret-jours` échouent parfois au même pas clavier chez Marie, aussi à la tête de départ (`cal-pret-jours` 2 sur 4) ; (9) étapes (h), (i), (j) livrées en un commit à la première session, la fiche demandait un commit par point ; (10) typecheck node : les 58 erreurs de la relance 1 ne sont pas un état du conteneur (L7 corrigée) ; 0 erreur à la fin de la relance 2 ; **relance 2** : (11) `essais-10` : le **compte des lectures** des jours (ouverture, « Créer aussi les cartes manquées », aperçu du geste) n'est pas prouvé par un essai : seul l'essai d'`ecrans-6` lit le texte source ; 2.10 quater prouve la création, non le nombre de lectures ; (12) `essais-4` / `couverture-18` : les valeurs rendues de `dueSaid` et `dueOffDays` avec la formule du départ ne sont pas essayées ; (13) 2.10 quater : la garde `!a.ctx.dueDays` de `createMissed` est redondante (la mutation qui la retire laisse l'essai vert) ; 2.16 : la mutation « date suivante dans le refus » rougit par l'égalité du message avant l'assertion « ni le 14 », non isolée ; 5.7 : administrateur et lecteur de tout le projet passent par le même chemin, une seule mutation ne les isole pas ; 2.8 : le rouge est « promise resolved instead of rejecting », non le texte « pas encore venue » ; (14) R1 (Q1) : la prémisse « refus `VALIDATION` d'un changement marqué » reste sans témoin distinct de `!r.conflict` ; les réglages d'une répétition **encore non écrits au dossier** (écritures d'un autre compte du poste dont le titulaire n'est pas confirmé) suivent le réalignement ordinaire ; point ancien lu, non essayé ; (15) `r1-5` : voir L9 ; (16) l'essai e2e du geste vérifie que la fenêtre s'ouvre avec les jours lus (deux assertions de plus) ; une fenêtre ouverte sans jours lus n'est essayée qu'en unit-web.
- **Points à dire au propriétaire** (D-185 et relance 1, réversibles, non bloquants) : ceux des points (a) à (k) de la fiche, dont : le geste « Changer la façon de compter… » ne s’annule pas et fixe le jour du mois ou de la semaine de la prochaine date ; un compte qui ne lit pas les jours de la personne ne crée pas la carte et le dit ; il faut mettre à jour tous les postes et le point avant de régler une cadence en jours de travail ; **si le point refuse un changement de la façon de compter (une carte a été faite ailleurs entre-temps), la copie de l’auteur reprend l’état du point, l’écriture est gardée au dossier de récupération et la synchronisation le dit (R1, choix d’ORCH, L6)** ; un poste en retard de deux gestes réécrit la répétition avec ses valeurs ; la sonde porte sur un jour passé ou l’un des deux jours suivants, avec la limite (h) ; **quand le réalignement ne peut pas se faire, la synchronisation le dit et la copie garde le changement jusqu'au prochain réalignement réussi (relance 2, Q3) ; le réalignement tranche aussi les conflits de valeur ouverts en faveur du point (L9)** ; **la phrase « la mise en pause refusée reste appliquée » est retirée** (elle ne valait que pour un geste sans `paused`, que l’écran n’envoie jamais : R8).
- **Demandes** : L1 (ORCH, à l’intégration), L2 (corrigée), L3, L4 (corrigée), L5 (corrigée), L6 (ORCH, réversible : le réalignement après refus, passage CH-122, à inscrire en `docs/CONTRACTS.md`, registre et `STATUS.md`), L7 (corrigée : typecheck node, erreurs introduites par la relance 1), L8 (ORCH : extensions Q1 et Q3 du même passage), L9 (information : conflits de valeur tranchés en faveur du point).

## Règles de travail

- Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués » du lot lancé.
- **Aucune réponse manquante n'est remplacée par un choix de la session** : écris « en attente de la question Qn » et arrête-toi.
- N'invente aucune règle métier :
  - aucune liste nationale codée sans relecture ;
  - aucun motif d'absence tant que Q6 n'a pas de réponse ;
  - aucun déplacement de date ;
  - aucune règle de droit neuve sans le propriétaire.
- Aucun composant neuf ; aucune dépendance au réseau.
- Leçons :
  - **e2e COMPLET avant de livrer** ;
  - droit lu, puis appel par `decisionFor` et `callFor` (D-121) ;
  - **aucune lecture ajoutée au tableau de bord** ;
  - **dates et horloge injectées dans les essais unitaires et d'intégration ; e2e au jour réel avec un calendrier explicite, jamais un essai qui dépend du jour de la semaine** (précédent D-93) ;
  - jamais un essai qui fige des totaux de tout le produit ;
  - de nouveaux libellés peuvent rendre ambigus d'anciens `getByLabel` : e2e complet ;
  - **un calcul refait par le serveur se change avec l'écran**, et le serveur résout lui-même le calendrier ;
  - une table neuve a un `id`, une portée déclarée et un classement F1A ; aucune date personnelle dans un événement sans projet ;
  - pousse souvent : la machine peut redémarrer.
- Restitution : UC, fichiers, commandes et résultats, limites, décisions ouvertes. Jamais « terminé » sans preuve sur le produit assemblé.
