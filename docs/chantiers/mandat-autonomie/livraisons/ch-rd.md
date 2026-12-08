# Livraison ch-rd — réserves d'un jalon validé avec réserves : suivies une à une, avec une tâche au Kanban, toutes liées (mandat D-288, D-293 Q27)

- Branche `claude/mandat-ch-rd`, base `288c79ef533f1393960236957bd61c49e11effad` (branche `claude/mandat-autonomie-cp`, inscription CH-340).
  Historique complet récupéré (`git fetch --unshallow origin`) ; `git cat-file -e 990da057^{commit}` réussit.
- Décision confirmée : **D-293 (Q27)**, mot pour mot : « Oui et cela ce remplit automatiquement et créer les tâches dans le kanban aussi
  tout doit être lié et bien sûr le chef de projet peux refuser ou il sélectionné celle qui doit être suivie ».
- Lignes : **CH-RD** (`SUIVI.md:644`) et sa ressaisie (`SUIVI.md:113`) ; `DECISIONS_OUVERTES_PROPRIETAIRE.md` n° 84 (réponse D-293, à
  noter par la coordination) ; **EXT-E3** en partie (des réserves avec une action à suivre).
- Données fictives dans tous les essais (Claire Martin, « Paie fictive »). Statut : **livré sur la branche, non intégré** ; « terminé »
  attend l'intégration et la vérification sur le produit assemblé par la coordination.

## Ce que le chef de projet peut faire

Claire enregistre « Validé avec réserves » sur un point de validation ou sur la sortie d'une étape : Project OS ouvre d'office
**Suivre ces réserves ?**, une ligne par réserve, préremplie et modifiable ; elle décoche ce qui ne mérite pas de suivi (ou choisit
**Ne rien suivre**) puis confirme. Chaque ligne cochée devient une réserve à l'état initial et une action « Lever la réserve : … » au
tableau, reliées entre elles et rattachées à la décision ; **Annuler** défait tout en une fois.

## Parcours à l'écran

- **Fenêtre** (`ReserveFollowView`) : « Décision « Validé avec réserves » — point « Go MEP » de l’étape « Exigences », par Claire
  Martin. » ; une case et un champ par ligne ; une ligne déjà suivie est décochée, non modifiable, et dit « déjà suivie (RS-1) » ; au-delà
  de 20 lignes **non suivies** : « 2 lignes de plus ne sont pas proposées (20 au plus) : … » (offertes une fois les premières suivies) ; plusieurs types d'action au tableau : liste « Type de
  l’action » (le premier par défaut). Boutons : **Ne rien suivre** (aucun appel) et **Suivre les N réserves** (« Suivre la réserve » pour
  une). Droits lus à l'ouverture : tant qu'ils ne sont pas lus, « Lecture de vos droits… » et pas de bouton ; création ou lien refusés
  d'avance : « Votre compte ne peut pas créer d’éléments ou poser de liens dans ce projet : les réserves restent en texte. ».
- **Après** : « 2 réserves suivies : RS-1, RS-2, chacune reliée à son action au tableau (A-1, A-2). » ; **Annuler** (si `items.delete`
  et `links.delete` sont à « oui ») ; **Terminer**.
- **Panne** : « 1 réserve suivie ; « Corriger le libellé » n’a pas abouti : <motif> (RS-3 est créée, sans action). » ou
  « … (RS-1 et A-1 sont créées, sans lien). » ; **Reprendre** ou **Relier à nouveau** continuent sans rien recréer. Pendant les
  écritures : « Enregistrement en cours : 1 réserve suivie sur 2. », et la fenêtre ne se ferme pas ; fermée sur une panne, elle se
  rouvre sur le même déroulé (bouton « Suivre ces réserves… » gardé).
- **Annuler** : « 4 éléments mis à la corbeille (restaurables) : A-1, RS-1, A-2, RS-2 ; 2 liens retirés. » ; si la réserve ou son
  action a été modifiée depuis sa création (relecture `items.get`) : « RS-2 et A-2 gardées : A-2 a été modifiée depuis, la paire reste
  avec son lien. ».
- **Historique des décisions** (onglet « Étapes et jalons », fiche du projet pour la clôture) : « Réserves suivies : RS-1 (ouverte),
  RS-2 (levée) » (références cliquables) et **Suivre ces réserves…** tant qu'une ligne n'est pas suivie et que le projet s'écrit.
- **Recette**, « Réserves des décisions de jalon » : même résumé, plus les actions reliées (« RS-1 (ouverte) — 1 action : A-1 ») et le même
  bouton ; la phrase « Pour suivre une de ces réserves jusqu’à sa levée, créez une réserve. » est remplacée par « « Suivre ces
  réserves… » fait de chaque ligne une réserve suivie jusqu’à sa levée, avec une action au tableau reliée à elle et à la décision. »
  (méthode non éligible : son motif).
- **Méthode non éligible** : après la décision, avis non modal « Réserves non suivies une à une. <motif> » avec **Fermer l’avis** ;
  aucun élément créé.
- **Clôture avec réserves** : rien n'est créé (projet en lecture) ; sous la décision de clôture : « Projet clôturé : ces réserves
  restent en texte. Rouvrez le projet pour les suivre une à une. » ; après réouverture, **Suivre ces réserves…**.

## Règles (une seule implémentation chacune)

- `src/core/quality/reserve-follow.ts` (noyau pur, nouveau) :
  - `followTypes(def)` : type réserve (`resolveQualityConfig(...).config.reserves.typeKey`), son champ de rôle `description` (texte ou
    texte long, non calculé : même règle que `describeInto`), type d'action (trait `action`, présent dans une vue `kanban`, autre que le
    type réserve, ordre de la méthode). Motifs : `NO_RESERVE_TYPE`, `NO_DESCRIPTION_FIELD`, `NO_ACTION_TYPE` (textes de la consigne).
  - `reserveLines(text)` : fins de ligne ramenées, découpage sur les sauts de ligne ; une seule ligne non vide avec « ; » découpée sur
    « ; » ; puces et numéros de tête retirés (`-`, `–`, `—`, `•`, `*`, `·`, `1.`, `1)`, `(1)`, `a)` ; un numéro doit être suivi d'un
    espace : « 1.5 jour » reste entier) ; « ; » final retiré ; vides et doublons (casse et espaces) écartés ; jamais sur la virgule ni le
    point ; `reserveLines` rend 20 lignes au plus ; la fenêtre (`followLines`) applique la limite aux seules lignes non suivies.
  - `originKey(decision)` / `decisionOrigin(decision, place)` : « Réserve de la décision « Validé avec réserves » du 08/12/2026 à
    14:32:05 (Claire Martin), point « Go MEP » de l’étape « Exigences ». ». Clé = nature, date et heure **à la seconde**, auteur ; le
    libellé du jalon n'en fait pas partie.
  - `decisionPlace(def, d)` : « point « X » de l’étape « Y » », « jalon « Y » », « clôture du projet » ; l'historique de l'onglet
    « Étapes et jalons » l'emploie désormais (texte identique à l'ancien calcul local, retiré de `PhasesTab`).
  - `reserveFollowDraft` (titre = ligne bornée par `boundedTitle` ; description = provenance, puis la ligne entière si elle est coupée)
    et `actionFollowDraft` (« Lever la réserve : … » ; description = « Action pour lever la réserve RS-n « … ». » puis provenance) :
    `describeInto` réutilisé ; aucun état, ni personne ni échéance.
  - `followedFrom(def, decision, items)` : **la seule règle** qui retrouve les réserves suivies (non supprimées, du type réserve,
    description contenant la clé), avec `reserveStatus` ; employée par l'onglet des étapes, la clôture, la recette et la fenêtre.
  - `followLines`, `hasUnfollowed` (ligne déjà suivie = titre égal, casse et espaces ignorés), `latestDecision` (plus récente par
    `decidedAt`, à égalité l'ordre rendu par le noyau, `decided_at DESC, rowid DESC`).
- `src/renderer/components/reserve-follow.tsx` (nouveau, partagé par `features/projects` et `features/quality`, comme
  `linked-create.tsx`) : `ReserveFollowRun` (déroulé sans JSX : verrou, reprise, « Annuler »), `readFollowRights` / `canFollow`,
  `ReserveFollowView` / `ReserveFollowDialog`, `FollowOutcome`, `FollowSummary`, `followAfterDecision` (fenêtre d'office ou avis) et
  `useReserveFollow` (branchement commun des trois écrans). Le lien posé est `CHAIN_LINK_KIND` (`relates`), action → réserve.
- `src/renderer/components/reserve-follow.css` : feuille neuve (garde UI-SOMBRE : aucune déclaration ajoutée à une feuille de 990da057).
- `PhasesTab.tsx` : `DECISION_LABELS.approved_with_reserves` lit `RESERVES_DECISION_LABEL` (même texte) ; `DecisionHistory` reçoit la
  prop facultative `follow` ; les deux `onSubmit` gardent la vue rendue par `phases.decide` et appellent `follow.afterDecision` ; avis et
  fenêtre rendus. `ClosurePanel.tsx` : `follow` passé à son `DecisionHistory`, fenêtre rendue. `RecetteTab.tsx` : `MilestoneReserves`
  (phrase remplacée, résumé, actions reliées lues dans `links.list` déjà lu) ; `RecetteView` reçoit `follow`, `followReason`,
  `followDialog` (facultatifs) ; `RecetteTab` reste la racine rendue (l'essai `mandat-x-q-ecrans` lit cette racine).

**Droits.** Lus sans trace (`decisionFor`) **à l'ouverture de la fenêtre seulement** : `items.create`, `links.create`, `items.delete`,
`links.delete` ; les appels partent sous le compte de cette lecture (`callFor`). Le geste est offert si création et lien ne sont pas
« non » (« partiel » : le noyau décide selon le type ; un refus arrête le déroulé avec son motif). `bao14-lectures` reste inchangé et vert.

**Interaction avec l3-6.** Aucun `board.placeCard` : l'action n'a aucun rangement. Mode « Non » ou sans réponse : elle apparaît dans la
colonne des cartes nouvelles, à l'état initial (vérifié en intégration et en e2e). Mode « Oui » : la règle de l3-6 s'applique sans
rien à coder ici ; essai croisé à poser par la coordination à l'intégration.

## Contrat, migration, droits

Aucun contrat, aucune méthode d'API, aucune migration, aucun droit nouveau. Appels employés, tous existants : `phases.decide` (inchangé,
sa réponse est seulement gardée), `items.create`, `links.create`, `items.get` (relecture avant « Annuler », relance 1), `items.delete`, `links.delete`, `links.list` (déjà lu par la recette),
`phases.overview`, `projects.closureOverview`. `docs/CONTRACTS.md` § 8 : aucune ligne à ajouter.

## Changements visibles (justifiés, testés)

| Avant | Après | Pourquoi |
|---|---|---|
| « Validé avec réserves » enregistré : rien d'autre. | Fenêtre « Suivre ces réserves ? » d'office (méthode éligible) ; sinon avis non modal avec le motif. | D-293 Q27. |
| Historique des décisions : texte des réserves seul. | Plus « Réserves suivies : … » et « Suivre ces réserves… » (méthode éligible). | « Tout doit être lié ». |
| Recette : « … Pour suivre une de ces réserves jusqu’à sa levée, créez une réserve. » | Phrase remplacée ; résumé, actions reliées, bouton. | La phrase devenait fausse. |
| Clôture avec réserves : rien. | Phrase du projet clôturé ; bouton après réouverture. | Projet clôturé en lecture. |
| Méthodes sans type réserve (bibliothèque, « Méthode par phases ») | Un avis non modal après un « Validé avec réserves » ; la capture `12-phases` de `tests/e2e/phases.spec.ts` le montre désormais (à relire, pas une erreur). | Le motif est dit. |

Les actions créées comptent dans les nombres du projet et dans les prérequis (par exemple « Aucune action ne reste ouverte » à la
clôture) : c'est voulu. Projets existants : aucune donnée changée ; une décision passée avec réserves offre « Suivre ces réserves… » si la
méthode est éligible.

## Lignes couvertes et preuves

| Exigence de la consigne | Unitaire | Écrans (unit-web) | Intégration | e2e |
|---|---|---|---|---|
| Découpage (puces, numéros, « ; », vides, doublons, > 20, > 500 signes) | ✓ | ✓ (au-delà de 20) | — | ✓ (trois lignes) |
| Éligibilité, quatre motifs | ✓ | ✓ (avis, Recette) | — | ✓ (e) |
| Brouillons : provenance, état non choisi | ✓ | ✓ (appels exacts) | ✓ (état initial) | ✓ (description lue) |
| `followedFrom` : clé stable, supprimée exclue | ✓ | ✓ | ✓ | ✓ (relance f) |
| `latestDecision` | ✓ | ✓ | ✓ | ✓ |
| Préremplie, modifiable ; déjà suivie décochée | — | ✓ | — | ✓ (a, d) |
| Aucun appel avant confirmation ; « Ne rien suivre » zéro appel | — | ✓ | ✓ | ✓ (d) |
| Verrou, reprise sans recréation, « Relier à nouveau » | — | ✓ | ✓ | ✓ (c) |
| « Annuler » : corbeille, liens, élément modifié gardé | — | ✓ | ✓ | ✓ (b) |
| Lien `relates` action → réserve | — | ✓ | ✓ | ✓ (a : `links.list`, et onglet Recette sous la décision, « RS-1 (ouverte) — 1 action : A-1 ») |
| Tableau : sans rangement, colonne des cartes nouvelles | — | — | ✓ (`board.get`) | ✓ (a) |
| Ouverture d'office seulement si éligible ; sinon avis | — | ✓ | — | ✓ (a, e) |
| Projet en lecture : aucun bouton ; clôture : phrase puis bouton | — | ✓ | — | ✓ (g) |
| Espace d'équipe simulé : Observatrice ; sans `items.create` sur le type réserve ; sans `links.create` | — | — | ✓ | — |
| `bao14-lectures` inchangé | — | ✓ (rejoué) | — | — |

Non couvert : mode « Oui » de l3-6 (essai croisé à l'intégration) ; poste Windows et fichiers Office réels (Q12) ; aucune trace e2e d'un
compte d'équipe (accès limité essayé en intégration, D-291 Q25).

## Fichiers modifiés

- Nouveaux : `src/core/quality/reserve-follow.ts`, `src/renderer/components/reserve-follow.tsx`,
  `src/renderer/components/reserve-follow.css`, `tests/unit/mandat-ch-rd-reserves.test.ts`, `tests/unit-web/mandat-ch-rd-ecrans.test.ts`,
  `tests/integration/mandat-ch-rd-reserves.test.ts`, `tests/e2e/mandat-ch-rd-reserves.spec.ts`, `tests/fixtures/mandat-ch-rd/methode.ts`,
  cette note.
- Modifiés : `src/renderer/features/projects/PhasesTab.tsx`, `src/renderer/features/projects/ClosurePanel.tsx`,
  `src/renderer/features/quality/RecetteTab.tsx`, `docs/guide/05-phases-jalons.md` (§ « Décider un jalon », nouvelle sous-section
  « Suivre les réserves une à une » ; § « La recette », puce « Réserves »).
- Aucun essai existant modifié.

## Commandes exécutées et résultats

| Commande | Résultat |
|---|---|
| `git fetch --unshallow origin` ; `git cat-file -e 990da057^{commit}` | historique complet ; commit présent |
| Essais rouges sur la base (worktree jetable de `288c79ef5`, seuls les fichiers d'essai et la fixture copiés) : `npx vitest run` des trois fichiers | 3 fichiers en échec (module `reserve-follow` absent). L'e2e n'a pas été joué sur la base (il faudrait construire la base) : rouge par construction, la fenêtre n'existe pas. |
| `npx vitest run tests/unit/mandat-ch-rd-reserves.test.ts tests/unit-web/mandat-ch-rd-ecrans.test.ts tests/integration/mandat-ch-rd-reserves.test.ts` | 3 fichiers, 44 essais verts |
| `npx vitest run tests/unit-web/` (suite complète) | 500 fichiers, 5 002 essais verts (une première passe a trouvé une vraie régression, `projet-champ-reference` : `ClosurePanel` rendu sans `ctx.method` ; corrigée au commit `6d1014e3a`) |
| Essais voisins de la consigne, `tests/unit-web/` (bao14-*, mandat-x-q-*, mandat-j3-*, mandat-j1-decideurs, w4-6-boutons-grises, f2-ecrans, phase-roles, sm14-*, pil-guide-constat, cal-mots-depart, m1-mots-*, a1-*, aud-*-pluriels, onglets-projet-garde, pil-boutons-droits, ui-sombre) | compris dans la suite complète ci-dessus ; `bao14-lectures` vert et inchangé ; `mandat-x-q-ecrans` vert (après avoir gardé `RecetteView` à la racine de `RecetteTab`) |
| Mêmes motifs dans `tests/unit/` et `tests/integration/` (dont `ui-sombre-clair-identique`, `pil-guide-constat`, `cal-mots-depart`, `onglets-projet-garde`) | 36 fichiers, 295 essais verts |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. » |
| `npm run lint:overlaps` (statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `mandat-ch-rd-reserves`, `phases`, `mandat-j3-go-mep`, `phase-roles`, `sm14-points`, `mandat-l2-preuve-jalon`, `bao14-recette`, `mandat-x-q-chaines`, `sm30-recette-principale`, `pil-boutons-droits` (`--trace off`) | 43 verts (au commit `396af3439`, l'étape « fiche de l'action » de mon e2e corrigée ensuite) ; après le dernier commit : `mandat-ch-rd-reserves`, `phases`, `bao14-recette`, `mandat-x-q-chaines` rejoués, 11 verts |

Captures : `test-results/screens/mandat-ch-rd-fenetre.png`, `-recette`, `-tableau`, `-panne`, `-avis`, `-cloture`. La capture `12-phases`
(`phases.spec.ts`) montre désormais l'avis non modal (méthode par phases sans type réserve) : à relire, pas une erreur.

## Mutations (une à la fois, restaurée après)

Chaque mutation est appliquée seule, les essais `mandat-ch-rd-*` concernés sont joués, puis le fichier est restauré. Toutes rougissent
(dernière passe, sur le code final) :

| Mutation | Essais rouges |
|---|---|
| M1 découpage sans retrait des puces (`reserveLines`) | 8 (unitaire, écrans) |
| M2 création sans confirmation (« Ne rien suivre » lance le déroulé) | 1 (écrans) |
| M3 lien action → réserve omis | 6 (écrans, intégration) |
| M4 « Annuler » ne retire que les réserves | 3 (écrans, intégration) |
| M5 ligne déjà suivie reproposée cochée (`followLines`) | 4 (unitaire, écrans) |
| M6 proposition faite alors que la méthode n'a pas de type réserve (`followAfterDecision`) | 1 (écrans) |
| M7 réserve rendue « Bloquante » d'office (transition après création) | 3 (écrans, intégration) |
| M8 phrase de provenance absente (`reserveFollowDraft`) | 5 (unitaire, écrans, intégration) |

## Commits

- `8b7fcc6c02241572bb5dca3b8e1a0958c58c971e` — tranche : noyau, fenêtre, branchement des trois écrans, guide 05, essais.
- `396af3439908c8c7526d68441e9a43cdd0741be8` — suites de la relecture indépendante.
- `6d1014e3aff673bc6686802c9255230b846e0b89` — branchement tolérant un écran rendu sans méthode ; e2e de la fiche de l'action.
- Le commit de cette note (hash donné dans le message de fin de session).

## Choix de la session, à confirmer

1. **Lien décision → réserve par la phrase de provenance** (lecture de la coordination) : pas de contrat ; limite : si la personne
   efface la phrase de la description, la réserve n'est plus rattachée et la ligne peut être reproposée. Option écartée : le contrat
   solide (table `milestone_decision_followups`, `phases.followReserves`, `MilestoneDecision.followedIds`, migration core), taille L.
2. **Clé à la seconde** (la consigne donne l'exemple « à 14:32 ») : deux décisions « validé avec réserves » de la même personne dans la
   même minute (deux points décidés coup sur coup) auraient la même clé ; la seconde les distingue. L'heure est l'heure locale du poste :
   changer le fuseau horaire du poste après coup détacherait les réserves (V1 : un poste, D-289).
3. **Type réserve avec champ de description obligatoire** : sinon rien n'est proposé, avec le motif.
4. **Clôture avec réserves** : rien n'est créé (projet en lecture) ; phrase, puis bouton après réouverture. La phrase n'est dite que pour
   un projet **clôturé** (pas archivé).
5. **Droits** : « partiel » pour `items.create` ou `links.create` laisse offrir le geste (le noyau décide selon le type ; un refus
   arrête le déroulé, inscrit au Journal comme tout refus du noyau) ; « non » ne l'offre pas.
6. **« Annuler »** : un lien n'est retiré que si ses deux bouts sont partis à la corbeille ; si l'un est gardé (modifié depuis), le lien
   reste.
7. **Ligne déjà suivie** = une réserve retrouvée pour cette décision dont le titre égale la ligne (casse et espaces ignorés), ou dont la
   description garde la ligne d'origine (« Texte de la décision : « … ». », écrit quand la personne a modifié la ligne dans la fenêtre).
8. **Compte sans `links.create`** (écart à la lettre de la consigne § 5, qui attend « R et T gardés, Relier à nouveau offert ») : le
   geste n'est **pas offert** quand le lien est refusé d'avance, pour ne pas créer de réserves sans action reliée. L'intégration
   prouve aussi le cas où l'appel part quand même (droit retiré entre la lecture et l'appel) : réserve et action gardées, « Relier à
   nouveau » pose le seul lien manquant une fois le droit revenu.
9. **Avis non modal** pour toute méthode sans type réserve, y compris les méthodes de la bibliothèque : le chef de projet sait pourquoi
   rien n'est proposé.

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

- Guide 04 (responsable : l3-6), paragraphe sur les colonnes du tableau et les cartes nouvelles, texte : « Une action née d’une réserve
  apparaît dans la colonne des cartes nouvelles, ou dans la colonne de son statut si le projet l’a choisi. »

## Questions pour le propriétaire

Aucune bloquante. Les choix 1, 2, 4, 7 et 8 ci-dessus sont réversibles ; le choix 1 (lien textuel plutôt qu'un contrat) est celui que la
coordination a déjà retenu.

## Relecture indépendante

Un agent en lecture seule a relu le diff avec la consigne, sans mes conclusions. Retenu et corrigé (commit `396af3439`) :

- déroulé perdu à la fermeture de la fenêtre (une panne devenait irréparable : la réserve créée sans action était ensuite « déjà
  suivie ») : le déroulé est gardé par l'écran, par décision ; la fenêtre rouverte reprend « Reprendre » ou « Relier à nouveau » ; le
  bouton « Suivre ces réserves… » reste offert tant qu'un déroulé est inachevé ; la croix, Échap et « Terminer » attendent la fin des
  écritures ;
- ligne modifiée dans la fenêtre reproposée ensuite comme non suivie : le texte d'origine est écrit dans la description
  (« Texte de la décision : « … ». ») et reconnu ; essais unitaire et e2e (d) ajoutés ;
- « Annuler » refusé autrement que par une modification : l'état restait « annulé » ; désormais le compte rendu est dit, « Annuler »
  reste offert et le nouvel essai ne rejoue pas ce qui est déjà retiré ;
- fausse alerte pendant un déroulé normal : phase « en cours » (`role="status"`) ;
- lecture des droits en échec dite comme telle ; règle du champ de description reprise de `describeInto` (plus de copie) ; aide de la
  recette dite seulement si le projet s'écrit ; « -5 % » et « *important* » ne perdent plus leur premier signe ; lignes rendues
  identiques créées une fois ; majuscule après deux-points de l'avis ;
- l'étape e2e « fiche de l'action » ne prouvait pas le lien : réécrite (description de l'action) ; le lien est prouvé par
  `links.list` et par le résumé de la Recette, qui ne nomme l'action qu'à travers le lien.

Non retenu, avec la raison :

- clé de provenance en heure locale (le relecteur proposait `decidedAt` brut) : la phrase reste lisible par la personne ; V1 = un poste
  (D-289) ; limite écrite (choix 2) ;
- essai Observatrice qui n'appelle que la lecture des droits : la fenêtre n'offre rien quand `canFollow` est faux (prouvé à l'écran) ;
  le déroulé n'est donc jamais lancé sous ce compte ; l'essai vérifie qu'aucun refus n'est inscrit ;
- « PhasesTab ouvre d'office » prouvé par la fonction pure et l'e2e (a), pas par un rendu statique (pas de DOM dans unit-web) ;
- écart « compte sans `links.create` » : choix gardé, écrit au choix 8.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué.
- Lien décision → réserve textuel (choix 1) ; fuseau horaire du poste (choix 2).
- Mode « Oui » de l3-6 non essayé ici (tranche parallèle) ; essai croisé à poser à l'intégration.
- La **fiche d'un élément** ne liste pas les liens `relates` (comportement existant, hors des fichiers de la tranche) : le lien réserve
  ↔ action se lit dans l'onglet Recette, sous la décision (« RS-1 (ouverte) — 1 action : A-1 ») ; la matrice de traçabilité ne montre pas
  une réserve née d'une décision ; la description de l'action nomme sa réserve et la décision.
  Proposition pour une tranche future : une section « Éléments reliés » dans la fiche.
- Déroulé gardé en mémoire, au niveau du module (relance 1) : il survit aux changements d'onglet et au remontage des écrans ; **seule
  une relance de l'application** le perd. Une réserve créée sans son action reste alors « déjà suivie » ; l'action se crée à la main
  (la réserve dit sa décision d'origine), et aucun geste de l'interface ne pose un lien `relates` à la main.
- Observatrice (ou tout compte sans droit de créer) dans un projet modifiable : elle voit « Suivre ces réserves… », puis la fenêtre lui
  dit qu'elle n'a pas le droit. Gardé : les droits ne sont lus qu'à l'ouverture de la fenêtre (`bao14-lectures` inchangé).
- L'onglet Recette lit les décisions de jalon par `phases.overview` (décisions d'étape et de point) ; les décisions de clôture ne s'y
  montrent pas (inchangé) : elles se suivent depuis la fiche du projet.

## Relance 1 (moment C, consigne `ch-rd-relance1.md` sur `ed986c629`)

Verdict de la coordination : « prête avec corrections ». Corrigé sur `claude/mandat-ch-rd`, sans fusion d'une autre branche.

**Bloquants**

- **B1** — guide 05 : « (lien lisible dans les deux fiches et dans la matrice) » remplacé par « Le lien se lit dans l’onglet
  **Recette**, sous la décision : « RS-1 (ouverte) — 1 action : A-1 » ; la description de l’action nomme aussi sa réserve et la décision. » ;
  la ligne du tableau des preuves et la limite de cette note sont corrigées.
- **B2** — magasin des déroulés au niveau du module (`RUNS`, clé `projet:décision`, `keptRun` / `keepRun`), commun aux trois écrans ;
  le crochet n'a plus de magasin à lui ; commentaires et limite corrigés (seule une relance de l'application perd le déroulé). Essai
  unit-web « panne, écran démonté puis remonté : bouton gardé, fenêtre rouverte sur « Reprendre » » ; mutation M9.

**Non bloquants**

1. La phrase d'origine (`sourcePhrase`) est **toujours** écrite dans la description de la réserve ; reconnaissance par le titre gardée
   pour les réserves créées avant (essai « réserve renommée après coup »). Changement visible : une ligne de plus dans la description
   (« Texte de la décision : « … ». »).
2. Champ de description de type `text` (500 signes) : la partie variable (ligne d'origine, ligne citée par l'action) est coupée avec
   « … » pour que le texte tienne ; la provenance reste entière. Essai unitaire ; mutation M15.
3. Limite de 20 appliquée aux lignes non suivies (`followLines`) ; « N lignes de plus… » gardé. Essai ; mutation M13.
4. Clé de provenance : constante figée `ORIGIN_KIND_WORDS` (« ne jamais changer »), distincte de `RESERVES_DECISION_LABEL` ; même valeur,
   aucune réserve déjà créée ne se détache. Essai.
5. « Reprendre » / « Relier à nouveau » ne sont plus offerts, ni joués, dès qu'une annulation a commencé. Essai ; mutation M10.
6. « Annuler » garde **la paire** (avec son lien) dès que la réserve ou l'action a été modifiée : relecture `items.get` avant la
   corbeille ; « RS-1 et A-1 gardées : A-1 a été modifiée depuis, la paire reste avec son lien. ». `KEPT_MODIFIED` remplacé par
   `keptPair`. Essai ; mutation M11.
7. Puces : retirées seulement si suivies d'une espace, pour tous les signes (`-`, `–`, `—`, `•`, `*`, `·`) ; « –5 % » reste entier.
   Essai ; mutation M14.
8. CH-12 : `norm` exporté du noyau et employé par la fenêtre (`chosen`) ; JSDoc en double retiré.
9. Observatrice : comportement gardé, écrit en limite.

**Signatures** : `reserveFollowDraft(type, line, origin, source?)` et `actionFollowDraft(type, reserveRef, line, origin)` sont
inchangées. Leur **résultat** change : la description de la réserve porte toujours la phrase d'origine, et un champ `text` est borné.
L'essai croisé de la coordination (`tests/integration/mandat-croise-rd-l3-6.test.ts`) est à relire s'il compare la description
mot pour mot. `followLines` rend désormais les lignes suivies au-delà de 20.

**Vérifications rejouées** (historique complet, `990da057` présent) :

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit-web/` (suite complète) | 500 fichiers, 5 003 essais verts |
| Voisins de la consigne dans `tests/unit/` et `tests/integration/`, dont `mandat-ch-rd-*` | 36 fichiers, 299 essais verts |
| `npm run typecheck` ; `npm run lint:boundaries` ; `npm run lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-ch-rd-reserves.spec.ts tests/e2e/phases.spec.ts --trace off` | 4 verts |

**Mutations rejouées** sur le code de la relance, une à la fois, restaurées : M1 à M8 rouges comme avant ; nouvelles :

| Mutation | Essais rouges |
|---|---|
| M9 magasin vidé au montage de l'écran (comportement d'avant B2) | 1 (écrans) |
| M10 « Reprendre » après une annulation commencée | 1 (écrans) |
| M11 paire non gardée (pas de relecture avant la corbeille) | 1 (écrans) |
| M12 phrase d'origine seulement si la ligne est modifiée | 4 (unitaire) |
| M13 limite de 20 sur toutes les lignes | 1 (unitaire) |
| M14 tiret collé retiré | 2 (unitaire) |
| M15 champ `text` non borné | 1 (unitaire) |

**Complément de la relance 1** (rouge trouvé par la coordination sur l'assemblage) : `tests/unit/ui-plural-unique.test.ts` refusait
le pluriel écrit à la main `action{actions.length > 1 ? 's' : ''}` du résumé. Remplacé par `plural()` : le résumé dit désormais
« RS-1 (ouverte) — 1 action : A-1 » (guide 05, essais et note alignés). Rejoué ensuite, historique complet :

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/` (suite complète) | 762 fichiers verts, 2 sautés ; 11 243 essais verts, 49 sautés (sautés d'avant la tranche, non liés) |
| `npx vitest run tests/unit-web/` (suite complète) | 500 fichiers, 5 003 essais verts |
| `npm run typecheck` ; `lint:boundaries` ; `lint:overlaps` | sans erreur ; conformes ; aucun chevauchement |
| e2e `mandat-ch-rd-reserves` et `phases` (produit reconstruit) | 4 verts |
