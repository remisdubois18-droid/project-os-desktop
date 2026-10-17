> **Proposition de conception, 2026-10-17.** Statut : **non approuvée** : la dernière relecture d'architecte laisse 1 défaut(s) majeur(s), reproduits en annexe. Rien de cette fiche n'est décidé : les décisions
> du propriétaire sont regroupées dans [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md). Les chemins `/tmp/…` et
> `/dev/shm/…` cités désignent des sondes de la session de conception, qui ne sont pas conservées.

# Fiche de conception `uc08-visibilite`, version 7 : UC-08, ce que les vues respectent des droits

Révision de la v6 après sa relecture d'architecte (relevés de la relecture :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/relecture-uc08v9/`).
Rédigée le 2026-10-17, en lecture seule. Le dépôt n'a pas été modifié (`git status` vide au début et à la fin, tête
`c502f493`). Les sondes ont tourné dans deux arbres détachés sous `/dev/shm/uc08v10`, avec `TMPDIR` et le cache de
Vitest dedans, retirés à la fin :

- `head` : `git archive c502f493`, `node_modules` copié ;
- `t3` : même source, plus le patch du troisième tour des fuites
  (`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches14/fuites-preparation-divergences-t3.patch`,
  sha256 `1396279c…`). Ses fichiers `access/service.ts` et `meetings/service.ts` sont **identiques** à ceux de l'arbre
  `wf_3b489709-056-3` à 20:40Z [V : `cmp`] ; `documents/service.ts` et l'essai du chantier y ont changé depuis
  (quatrième tour en cours, §1.6).

Sources des sondes et relevés, hors dépôt :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/uc08-preuves-v10/`
(nouveaux) et `…/conception/v4/uc08-preuves-v8/` (repris) (§7). La v6 est gardée telle quelle dans
`…/uc08-preuves-v10/uc08-visibilite-v6.md`.

- **Bases.**
  - v6 relue à `c502f493`.
  - Tête : `c502f493` (2026-10-17 07:55Z), registre seul. Le code source est **identique** à `3c425fce` [V : `git diff
    --stat 3c425fce c502f493`, un seul fichier, le registre]. Les lignes citées valent pour `3c425fce`, `882c901e`,
    `be8de3b2` et `c502f493`.
  - Sondes de cette version (C2, J2, A1) et sondes rejouées (rv9 de la relecture, C1, P1) : à `c502f493` et avec le
    troisième tour. C1 et P1 rejouées rendent des relevés **identiques** (`cmp`) à ceux de la v6. Les sondes S1 à S10,
    B1, B2, F1, H1, H2, J1, W1 à W7 et les simulations de T1a, T1g-n et C-2 sont reprises : même source.
- **Légende.**
  - **[V]** vérifié : fichier et ligne, commande ou essai exécuté.
  - **[D]** décision du propriétaire, citée mot pour mot.
  - **[C]** choix de la coordination (réversible, R-42), avec sa référence.
  - **[H]** hypothèse.
  - **[P]** proposition de cette conception.
  - **[O]** point ouvert.

## 0. Synthèse

1. **D'où vient la phrase.** STATUS (l. 55) dit « vérifié (Linux), hors visibilité réglée par vue ou par champ ».
   Cette phrase réunit deux sujets.
2. **Premier sujet : des manques réels face aux textes en vigueur.**
   - **M1, non-divulgation : non tenu** [V] :
     - M1-a `projects.list` : **fermé** (`3c425fce`) ;
     - M1-b `meetings.preparation`, M1-c `documents.divergences` : chantier `fuites-preparation-divergences`, troisième
       tour en relecture, quatrième en cours. Fermés avec le troisième tour [V : C1, C2 sur l'arbre `t3`] ;
     - **M1-d, canaux d'une réunion : reste ouvert, même avec le correctif en cours** [V : C1, C2, rv9, tête et `t3`].
       L'inventaire complet des méthodes dont la cible est la réunion est au §1.3.1. À la tête, douze méthodes rendent
       ce qu'un élément illisible contient. Le troisième tour en filtre six et refuse `addAgendaPoint`. Il en laisse
       huit rendre ce qu'il tient pour « contenu de la réunion » : `meetings.get`, `updateNotes`, `setMeetingType`, deux
       écritures de l'ordre du jour et les trois écritures du compte rendu. **Nouveau dans cette version** : `meetings.updateAgendaPoint` et `meetings.moveAgendaPoint` rendent
       au rédacteur le titre réel d'un point repris d'un élément, et son `itemId` ; les indicateurs `stale` et `baseRev`
       d'une proposition de modification disent quand l'élément visé change ;
     - M1-e copies partielles lues par un autre compte choisi : hors de tout chantier inscrit [V : W5] ;
     - M1-f l'historique d'un objet lisible porte le texte d'objets illisibles, sur le poste et par le point [V : H1,
       H2, P1, C2]. Hors de tout chantier inscrit ;
     - M1-g sur le poste qui détient le projet, l'invitation ouvre la lecture des éléments créés par la réunion sans la
       règle de masquage du compte (décision 10A) [V : C1, P1].
   - **M2, vue partielle : non tenu sur le poste qui détient les données** [V].
   - **M3** : tenu sauf `documents.applyDivergence` [V : F1], corrigé par le chantier des fuites.
   - **M5** : tenu [V]. **M7** (invité sur le poste détenteur) : lien direct seulement [V].
   - **M4** n'est pas une exigence écrite. Elle dépend de D-UC08-3.
3. **Ce que l'état prudent ne ferme pas, dit tel quel.** Aucun filtrage ne ferme M1-d sans retenir le compte rendu : il
   nomme les éléments créés et les éléments modifiés par la réunion. Le propriétaire a accepté cela pour l'invité
   partiel : « on envoie le compte rendu » (10A). De plus, **qui écrit la réunion peut refaire la préparation du compte
   rendu à tout moment** et relire ainsi l'état actuel de ces éléments. Aucun texte ne tranche pour une personne qui lit
   ou écrit la réunion sans être invitée : **D-UC08-7**, posée en deux questions indépendantes (lecteur, rédacteur).
4. **Constats de coordination, zone sync (UC-42)**, non corrigés par cette fiche :
   - **CS-1** [V] (§1.7) : sur un poste à copie partielle, chaque synchronisation déclenche un réalignement complet, avec
     des refus inscrits au Journal. Chantier à lancer **après** le troisième tour (puis le quatrième, en cours) de
     `sync-finance-portefeuille` (même `sync/service.ts`) [C]. Dépendance de T1a.
   - **CS-2** [V] (§1.8) : le réalignement efface `files/backup/auto`. **Objet du chantier en cours**
     `realign-magasin-sauvegardes`. Cité comme dépendance, non reconçu.
   - **E1** [V] (§1.9, nouveau) : un compte qui écrit un élément sans le lire reçoit l'élément entier en réponse
     (`items.update`). Hors réunion ; à qualifier par la coordination (C-11).
5. **Second sujet : des droits par champ ou par vue.** Aucun code ne les porte [V]. Les textes du propriétaire sont
   ambigus. Questions : D-UC08-5, D-UC08-6.
6. **Décision de coordination déjà prise** : `REP-20261009-2200-K-U-VUE-PARTIELLE` [C]. Seule la partie « copie » est
   construite [V]. Amendement proposé (C-1).
7. **Ce que la v7 corrige dans la conception.**
   - **Inventaire fermé des canaux d'une réunion** (§1.3.1) : chaque méthode `meetings.*` du catalogue, et chaque autre
     méthode dont la cible est la réunion, est classée, sondée pour Rémi (rédacteur) et Mia (lectrice), à la tête et
     avec le troisième tour. Un essai échoue si une méthode nouvelle n'est pas classée.
   - **i5 (point repris) appliquée par une seule fonction** au détail, aux réponses `AgendaPoint` et `AgendaPoint[]`, et
     à l'historique (§2.3). Inscrite à M1-d (d5) et au chantier `fuites-historique` (C-6).
   - **i6 complétée** : `stale`, `baseRev` et `resultItemId` d'une proposition qui vise un élément illisible ; **i2** :
     `resultItemId` d'une création (§2.3).
   - **Matrice de `acces-canaux-reunion`** : une ligne par compte et par canal, Rémi compris, avec ce qui est rouge à la
     tête et avec le troisième tour ; **séquence de l'essai écrite** (§3.4).
   - **D-UC08-7 réécrite** : deux questions indépendantes. Le cas du rédacteur n'est plus attaché à une option du
     lecteur. Les faits de la préparation sont écrits (§4.1).
   - **Faits du compte rendu corrigés** : sections qui reprennent le titre d'un point, type par défaut, modifications
     acceptées (§1.4, D-UC08-8, §2.8).
   - **Provenance d'un point par défaut retiré** : titre rendu, avec une garde écrite (§2.3).
   - Écart J1/Doc corrigé : cellule sondée (J2).
8. **Tranches.**
   - Sans aucune décision ouverte : **T0**.
   - Sans décision du propriétaire, après des choix de coordination et des correctifs d'autres zones : **T1a**,
     **T1b**, **T1c**, **T1g-n**, **T1g-e**.
   - Après une décision du propriétaire : **T2a**, **T2b**, **T2c**, **T3**, **T4** à **T6** ; et une tranche de plus si
     D-UC08-7 reçoit (c) ou (d) (question 1), ou (R2) ou (R3) (question 2).
9. **Statut proposé pour STATUS** [P] : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré,
   avec manques M1 (fuites en correction ou à qualifier, dont réunion, historique et invité sur le poste détenteur,
   §1.3), M2, M3 partiel, M7 » ; modifications refusées « question au propriétaire (D-UC08-3) » ; granularité par champ
   ou par vue « question au propriétaire (D-UC08-5, D-UC08-6), textes ambigus ».

## 1. État réel vérifié

### 1.1 Textes applicables, cités mot pour mot

- **UC-08** (`docs/USE_CASES.md` l. 21). Acteur : « Administrateur : composer formulaires, écrans, vues et tableaux de
  bord. » Critère : « Une vue publiée utilise les objets configurés et respecte visibilité, lecture et modification
  autorisées. »
- **[D] R-21** (`docs/coordination/reponses/REP-20260928-0615-R-21.md` l. 10, réponse exacte) : « R-21 CONFIRMÉ :
  « prévoir toutes les possibilités ». Concrétisation : rôles et permissions personnalisables, sans liste fermée de rôles
  imposée ; catalogue de toutes les capacités, portées espace/projet/objet et règles explicites. […] Nouveau module =
  permissions ajoutables au catalogue. Refus par défaut pour un accès non accordé, contrôle effectif côté autorité et
  localement, audit, aperçu des permissions effectives. Ce besoin ne veut pas dire accorder tous les droits à chacun. »
  - La portée « type d'objet » est un choix réversible de la coordination (même rapport, l. 20) [C].
- **[D] R-48, choix sur l'étude ADR-K11** (`docs/coordination/reponses/REP-20261005-0900-R-48-choix.md` l. 10-31 ;
  `docs/coordination/REGISTRE_DECISIONS.md` l. 718-726) :
  - Q-10, « Collègue à accès partiel : que reçoit son poste ? » → « (ii) seulement sa partie, en lecture seule » ;
  - Q-11, « Éléments cachés par une règle » → « ne sont pas copiés » ;
  - Q-4, « Poste partagé par plusieurs comptes » → « seulement ce que lit le compte qui synchronise » ;
  - Q-3, « Point d'ordre du jour repris d'un élément : ce que voit l'invité » → « un intitulé neutre » ;
  - Q-14, « Compte rendu reçu par l'invité » → « le compte rendu entier » ; **Q-14 (supplément)** : « il voit aussi les
    décisions et actions créées par la réunion dans le projet » ;
  - **la question Q-14 posée** (`docs/chantiers/K-collaboration.md` l. 9110-9112) : « **Ce que voit un invité**
    (hypothèse de la coordination, « à confirmer ») : objet, date, participants, ordre du jour (titres), notes, pièces
    jointes, **compte rendu publié** (qui contient les décisions et actions acceptées du projet) ; voit-il aussi les
    **propositions** et les **objets produits** par la réunion ? » ;
  - Q-16, « Sauvegardes déjà faites ; enregistrements personnels » → « j'accepte ; enregistrements personnels effacés
    de son ordinateur ». La question posée : « Les **sauvegardes et exports** déjà faits sur un poste ne peuvent pas
    être retirés : l'acceptez-vous ? » (`K-collaboration.md` l. 9114) ;
  - registre (l. 720) : « Ce que voit l'invité : un intitulé neutre pour les points repris d'un élément (Q-3), le
    compte rendu entier et les décisions et actions créées par la réunion (Q-14), le brouillon partagé avec les
    participants (Q-7), le nom du projet (Q-15) » ;
  - décision d'origine (l. 716) : « il faut que tout les membres lié au projet et a l'équipe et s'ils sont invité voit
    la réunion » ;
  - précision dite au propriétaire (l. 734) : une personne limitée par une règle « ne peut plus modifier, depuis ce
    poste, même ses propres éléments (conséquence de Q-10 (ii)) ».
- **[D] Q-21 (b)** (`docs/coordination/reponses/REP-20261006-1347-R-48-Q21.md` l. 6-15) : « Q-21 b ». Rédaction de la
  coordination : « l'invité reçoit le compte rendu et le brouillon **tels quels**, titres des éléments compris.
  L'intitulé neutre (Q-3) ne remplace le titre que dans la **liste des points** ».
- **[D] R-53, sujet 10** (`docs/coordination/reponses/REP-20261015-R-53.md` l. 5 et 23 ; `REGISTRE_DECISIONS.md`
  l. 778-781). Réponse exacte : « 1B, 2B, 3B, 4C, 5C, 6A+B, 7A, 8C, 9A, 10A, 11A, 12B ». Sujet 10 : « Éléments produits
  par une réunion, vus par un invité (zone 2 m9) », option « **A** : règles de masquage appliquées à l'invité ».
  **Précision du propriétaire** (2026-10-15, après le premier rapport) : « on envoie le compte rendu ». Consignation de
  la coordination : « Le compte rendu (brouillon et versions, Q-21 (b)) est **envoyé à tout invité, partiel compris** :
  la règle de masquage ne vaut que pour la liste des éléments produits ; le compte rendu peut nommer une décision que
  cette règle masque (accepté par le propriétaire). » Le constat d'origine (m9,
  `docs/chantiers/controle/revues/2026-10-14-reprise-zone-2-synchro-r48.md` l. 79-80) portait sur la copie de réunion
  servie par le point.
- **[D] R-14** (`docs/coordination/reponses/REP-20260927-2150-R-14.md`, réponse exacte) : « R-14 : restaurer comme
  copie ; aucune purge automatique sans choix explicite. »
- **[D] R-51** (`REGISTRE_DECISIONS.md` l. 763) : « une rubrique qu'une personne ne peut pas utiliser est absente de
  son menu, toujours accessible dans « Toutes les rubriques » avec le refus expliqué ; masquer n'est pas une protection,
  les droits restent contrôlés par le noyau ».
- **[D] R-52** (`REGISTRE_DECISIONS.md` l. 772) : « estimations en durée réelle » (point (1)). Appliqué au §6.
- **[C] REP-20261009-2200-K-U-VUE-PARTIELLE** (coordination, 2026-10-09 22:00), cité mot pour mot :
  - point 1 (l. 27-29) : « « lecture partielle d'un projet » ⇔ `projectReach(...) === 'partial'` (même fonction que
    le point). `readsWithin` est remplacé par elle dans le filtrage de `projects.list`, le nom des refus et
    `authorizeServiceWrite` » ;
  - point 2 (l. 30-36) : « `projects.get` accordé ; résultat **réduit** […] `items.list` accordé ; résultat filtré objet
    par objet […] `projects.list` : […] `counts` **recalculés sur les seuls objets lisibles**. Jamais une écriture ;
    toute autre méthode garde sa décision actuelle. » ;
  - point 3 (l. 37-40) : marque `visibility?: ProjectVisibility`, `source: 'copy' | 'rules'` ;
  - écrans (l. 46-72) : bandeau « … Lecture seule. », onglets réduits, « Aucun bouton de création ni d'écriture »
    (l. 53-54) ; « Réunions où vous êtes invité » par `meetings.listInvited`, **sur le poste de l'invité** (l. 68-72) ;
  - essais attendus (l. 85-87) : « compte à règle « seulement mes éléments » et compte de portée type, sur un poste qui
    détient tout : `projects.list` (projet listé, compteurs = objets lisibles), `projects.get` réduit […], `items.list`
    filtré, écriture toujours refusée, méthode hors liste refusée » ;
  - fichiers attribués (l. 76-81) : K tient `access/service.ts`, `access/reach.ts`, `modules/core/projects.ts`
    (« visibilité des copies »), `entities.ts` ; U tient les écrans ;
  - **Construit** [V] : la vue « copie » seulement (MC119). **Non construit** [V] : tout le cas « rules ».
- **[C] REP-20261008-1700-K-L3** point 4 : permission dérivée « invité », « portée `object`, ni rôle ni attribution
  enregistrés, fournie par le port `guestsOf` du module des réunions ».
- **[C] Exclusion de l'historique et de `meetings.get` pour l'invité** (`src/backend/modules/access/reach.ts`
  l. 95-113) : « `meetings.get` joint les identifiants de comptes des participants, les `itemId` et titres réels des
  objets liés » ; « `history.list` : les événements de la réunion portent `actor_id`/`accountId`, les `itemId` et titres
  réels des objets liés, noms et empreintes des pièces — la neutralisation du document invité serait contournée ». Le
  risque est donc connu pour l'invité. Il n'est pas traité pour un lecteur de la réunion par type ou par objet (M1-d,
  M1-f).
- **[C] Réponse B-1** (`docs/coordination/QUESTIONS.md` l. 504) : « visibilité selon les droits : R-03 ». R-03 ne parle
  ni de champ ni de vue [V].
- **Conception D-B1 du Studio** (`docs/chantiers/B-studio.md` l. 74-77) : « Visibilité ≠ sécurité ». Conception de
  chantier, pas une décision du propriétaire.
- **Critères de « terminé »** (`docs/CONTRACTS.md` §6, l. 137-155) : un parcours e2e par UC revendiqué ; « aucun
  échec silencieux ».
- **Limite écrite dans l'aperçu des droits** (`access/service.ts` l. 81) : un compte qui lit sous une règle « @moi »
  « peut donc lire ou écrire dans un projet absent de sa liste ». Elle contredit le point 1 du REP-2200.
- Aucune réponse nouvelle du propriétaire depuis la v6 [V : `docs/coordination/reponses/`, dernier fichier
  `REP-20261015-R-53.md` ; aucun texte ne cite D-UC08].

### 1.2 Ce que les textes disent, ce que la coordination a choisi, ce qui reste ouvert

**Ce qui découle directement des textes du propriétaire** :

- Un compte ne reçoit que ce qu'il lit : « respecte […] lecture […] autorisées » (UC-08) ; « Refus par défaut pour un
  accès non accordé » (R-21).
- Une personne à accès partiel reçoit sur **son** poste sa partie, en lecture seule (Q-10 (ii)).
- Un invité voit la réunion où il est invité (R-48), avec « les décisions et actions créées par la réunion » (Q-14).
  S'il lit une partie du projet, les éléments créés suivent ses règles de masquage ; le compte rendu lui est envoyé
  (10A).
- Aucune sauvegarde n'est purgée sans choix explicite (R-14).

**Ce qui est un choix de la coordination ou d'un chantier** [C] (réversible) :

- La fiche du projet est servie par « Lire un projet » (`catalog.ts` l. 155).
- Le lecteur partiel voit, sur le poste détenteur, nom, méthode, statut et éléments lisibles, sans fiche (REP-2200).
- Sur le poste détenteur, le REP-2200 dit « Lecture seule » à l'écran, « Jamais une écriture ; toute autre méthode garde
  sa décision actuelle » au noyau, et « écriture toujours refusée » dans ses essais. Deux lectures possibles (D-UC08-2).
- Le troisième tour de `fuites-preparation-divergences` retire de `meetings.get` les objets produits illisibles,
  l'objet issu illisible et les alertes illisibles. Il écrit (en-tête de `filterMeetingDetail`) : « Les propositions de
  la réunion, son ordre du jour, ses notes et ses comptes rendus sont le contenu de la réunion : rendus tels quels
  (limite écrite : l'intitulé d'un point repris d'un objet, ou le brouillon du compte rendu, peut citer un objet
  illisible — point ouvert) » [V : patch du troisième tour].
- Le même tour compte la permission dérivée « invité » comme une lecture : « sans la permission dérivée « invité », un
  participant relié à un compte perdait les objets produits par sa réunion » [V : patch]. Voir M1-g.
- Le même tour exige que qui ajoute un point repris d'un élément lise cet élément (`addAgendaPoint`, registre l. 397-399)
  [V : C2 `t3`, refus].
- Le document de l'invité ne porte pas les propositions de la réunion [V : C1, clés du document] ; l'invité ne reçoit
  pas l'historique (`reach.ts` l. 103-104).

**Ce que les textes laissent ouvert** [O] :

- « visibilité » dans UC-08 : (i) composition de la vue, (ii) droit distinct de la lecture, (iii) synonyme.
- « prévoir toutes les possibilités » (R-21) peut couvrir des droits par champ, ou non.
- Ce que l'écran propose quand une modification sera refusée (D-UC08-3).
- L'invité sur un poste partagé qui détient le projet (M7).
- **Ce que la réunion a créé ou modifié, pour une personne qui lit la réunion sans être invitée** : Q-14 et 10A ne visent
  que l'invité (D-UC08-7, question 1).
- **Ce que la préparation du compte rendu montre à qui écrit la réunion sans lire ces éléments** : aucun texte
  (D-UC08-7, question 2).
- **Un élément existant cité par la réunion, pour cette même personne** : point d'ordre du jour repris d'un élément,
  proposition de modification d'un élément. Q-3 et Q-21 (b) ne visent que l'invité (D-UC08-8).
- Ce qu'un compte qui écrit un élément sans le lire reçoit en réponse (E1, C-11).

### 1.3 Exigences et état

| N° | Exigence | Source | État au 2026-10-17 (`c502f493`) |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08 et R-21 [D] | **Non tenu** : M1-a fermé ; M1-b, M1-c en correction ; M1-d reste ouvert avec la correction (à qualifier, D-UC08-7, D-UC08-8) ; M1-e, M1-f, M1-g hors chantier [V] |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle | UC-08, R-21 [D] ; Q-10 [D] ; REP-2200 [C] | **Poste à copie** : tenu à l'écran pour un lecteur par type ; tenu au noyau pour « @moi », sans essai d'écran [V]. **Poste détenteur** : non tenu (`projects.get` refusé, chargement sans fin, refus affiché) [V] |
| M3 | Une modification non autorisée est refusée par le noyau, expliquée et tracée | UC-08, UC-36, R-21 | **Tenu, sauf `documents.applyDivergence`** [V : F1] |
| M4 | *Conditionnelle* (D-UC08-3 (b) ou (c)) : l'écran ne propose pas une modification certainement refusée | aucun texte ne l'exige | Tout est proposé ; refus expliqué et inscrit [V] |
| M5 | Un champ calculé n'est modifiable ni à l'écran ni par l'API | UC-08, UC-11 | **Tenu** [V] |
| M6 | Visibilité ou modification réglée par champ ou par vue | lecture (ii) d'UC-08, ou R-21 | **Absent** [V] ; non tranché (D-UC08-5, D-UC08-6) |
| M7 | Un invité voit la réunion où il est invité | R-48 [D] ; 10A [D] | Sur son poste : tenu, 10A appliqué [V : P1]. Sur le poste détenteur : lien direct seulement, 10A non appliqué (M1-g) [V : W3, C1] |

**Détail de M1** [V] :

| Code | Lecture | Ce qui fuit | Preuve | Traitement |
|---|---|---|---|---|
| M1-a | `projects.list` | description, fiche, comptes | `acces-resume-projet-partiel.test.ts` vert | **fermé** (`3c425fce`) |
| M1-b | `meetings.preparation` | actions, décisions du projet | C1, C2 tête : secrets ; `t3` : aucun | `fuites-preparation-divergences` (3e tour) |
| M1-c | `documents.divergences` | fiche du projet, objets illisibles | essai du chantier rouge à la tête | même chantier |
| **M1-d** | **tout canal de la réunion** (inventaire du §1.3.1) : `meetings.get` ; écritures qui rendent le détail (`updateNotes`, `setMeetingType`, `schedule`) ; **écritures qui rendent un point ou l'ordre du jour (`addAgendaPoint`, `updateAgendaPoint`, `moveAgendaPoint`)** ; `createProposal`, `checkProposal` ; écritures qui rendent le compte rendu (`generateMinutes`, `saveMinutesDraft`, `publishMinutes`) | d1 à d7 ci-dessous | C1, C2, rv9, tête et `t3` | d1, d2 et `addAgendaPoint` : chantier en cours ; d3 à d7 : **à qualifier** (D-UC08-7, D-UC08-8), état provisoire proposé (§2.3, `fuites-historique`) |
| M1-e | copies partielles (`projects.list`, `items.get`) | copies du titulaire lues par un autre compte sans rôle | W5 (Yan) rejouée à `c502f493` | hors chantier inscrit (C-6) |
| **M1-f** | `history.list({ entityId })` sur le poste ; `GET /v1/history` servi par le point (`sync.remoteHistory`) | **f1, réunion** : `proposal_accepted` (référence et titre de l'élément créé, `itemRef`, `targetRef` des alertes) ; `agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed` (titre d'un point repris d'un élément) [V : C2, les quatre]. **f2, document** : `divergence_applied` (`data.from` et `summary` : valeur de la fiche, titre d'un élément illisible) | H1, H2 (poste détenteur), P1-MIA (son poste, point réel), C2 ; identiques avec `t3` | f1 : à qualifier (D-UC08-7, D-UC08-8) ; f2 : à corriger, sans décision. Chantier proposé `fuites-historique` (C-6) |
| **M1-g** | `items.get` d'un élément créé par la réunion, sur le poste détenteur, par la permission dérivée « invité » | un invité qui lit une partie du projet lit un élément que sa règle masque | C1-CARA, C1-BEA ; leur copie au point ne le porte pas (P1) | à corriger (10A) ; chantier proposé `fuites-invite-produits` (C-10) ; conflit avec le troisième tour à régler (C-10) |

**M1-d, information par information** [V : sondes C1 et C2 ; Mia lit le seul type « réunion » ; Rémi lit et écrit ce
seul type ; poste détenteur ; relevés `v8-out-canaux-*.txt`, `v10-out-ecritures-*.txt`] :

| | Information | Où, dans la réponse | Tête | Avec le 3e tour |
|---|---|---|---|---|
| d1 | État actuel d'un élément créé (titre, champs, référence) | `produced[]`, `proposals[].resultItem` | rendu (« SECRETE-APRES », « SECRETE-MODIFIEE », « SECRETE-CHAMP ») | **retiré** |
| d2 | Titre d'un élément voisin (alerte de similarité) | `proposals[].alerts`, `meetings.checkProposal`, `meetings.createProposal` | rendu (« SECRETE-VOISINE ») | **retiré** |
| d3 | Texte d'une proposition acceptée (titre et champs proposés) ; identifiant de l'élément créé | `proposals[].proposal.payload`, `.resultItemId` | rendu (« SECRETE-PRODUITE », « SECRETE-CHAMP », « SECRETE-DECISION ») | **rendu** |
| d4 | Valeurs actuelles d'un élément existant visé par une proposition de modification rattachée à la réunion | `proposals[].proposal.expected` ; `payload.title` quand le titre ne change pas (« SECRETE-CIBLE ») ; valeurs proposées (« SECRETE-NOUVEAU ») | rendu | **rendu** |
| d5 | Titre d'un élément repris à l'ordre du jour, et son identifiant | `agenda[].title`, `agenda[].itemId` (titre par défaut « réf. — titre », `meetings/service.ts` l. 613) dans `meetings.get`, `updateNotes`, `setMeetingType` ; **`title` et `itemId` de la réponse de `updateAgendaPoint` ; chaque point de la réponse de `moveAgendaPoint`** ; réponse de `addAgendaPoint` pour un élément illisible | rendu (« SECRETE-AGENDA », « SECRETE-AUTRE » ; `addAgendaPoint` : « SECRETE-CIBLE ») | **rendu**, sauf `addAgendaPoint` (refusé) |
| d6 | Compte rendu : référence, type, titre et faits clés de chaque élément créé **et de chaque élément existant modifié par une proposition acceptée**, tels qu'à la préparation ; propositions en attente (dont le titre d'une modification) et rejetées ; titres des points (sections « Ordre du jour », « Faits », « Points incertains ») | `minutesDraft.sections[]`, `minutesVersions[].sections[]` ; réponses de `generateMinutes`, `saveMinutesDraft`, `publishMinutes` | rendu (« SECRETE-PRODUITE », « SECRETE-CHAMP », « SECRETE-MODIFIEE », « SECRETE-CIBLE », « SECRETE-NOUVEAU », « SECRETE-MAJ », « SECRETE-AGENDA », « SECRETE-AUTRE ») | **rendu** |
| **d7** (nouveau) | Indices sur un élément visé illisible : il a changé ou a été supprimé depuis la proposition ; sa révision ; son identifiant | `proposal.stale` (recalculé à chaque lecture, `core/proposals.ts` l. 114-118), `proposal.baseRev`, `proposal.targetItemId`, et `proposal.resultItemId` d'une modification ou d'une transition acceptée | rendu : `stale` passe de `false` à `true` quand l'administrateur modifie l'élément visé ; `baseRev` = 1 | **rendu** (même relevé) |

- **Rédacteur de la réunion (Rémi)**. Seule `generateMinutes` relit l'état actuel des éléments : elle lit chaque élément
  créé ou modifié par une proposition acceptée par la session du module (`safeItem`, `meetings/service.ts`
  l. 1137-1150) ; `buildMinutes` écrit `${item.ref} [Type] ${item.title}${faits clés}` (`src/core/meetings/minutes.ts`
  l. 88-97). Rémi reçoit ce texte en réponse (« SECRETE-APRES », titre changé après l'acceptation ; « SECRETE-CIBLE »,
  « SECRETE-NOUVEAU », élément modifié). `saveMinutesDraft` et `publishMinutes` ne relisent rien : ils rendent le
  brouillon. La préparation reste ouverte tant que le projet est actif et la réunion non annulée
  (`assertContentWritable`, l. 252-255 : seul l'état « annulée » est refusé ; `projects.ts` l. 186-190 : projet actif) :
  après la tenue et après une publication aussi. Le brouillon régénéré est ensuite rendu à tout lecteur de la réunion
  et à tout invité. Même relevé avec le troisième tour [V : C1, C2].
- Pour Mia et Rémi, `items.get` de l'action créée, de la décision créée et des actions reprises : FORBIDDEN [V].
  `meetings.list` et `proposals.list` : FORBIDDEN (règle du projet). Aperçu par projet de `meetings.get` : `partial`.
- Ce que voit Mia **sur son propre poste** [V : P1-MIA, rejouée à `c502f493` et avec `t3`, identique] : copies
  `item:reunion` et `project:alpha` ; **aucun secret dans la base locale entière** (toutes les tables) ;
  `meetings.get` local : FORBIDDEN ; seul `sync.remoteHistory` porte les secrets (« SECRETE-AGENDA »,
  « SECRETE-PRODUITE », « SECRETE-MODIFIEE », dans `data.summary`). Cause : la copie partielle ne porte que l'en-tête du
  projet et les éléments lus (`authority.ts`, `partialCopies`, l. 1792-1880).
- Ce que reçoivent les invités **sur leur poste** [V : P1] :
  - Bea (lit les actions, invitée) : liste des éléments créés réduite à l'action (la décision est retirée) ; compte rendu
    tel quel (« SECRETE-MODIFIEE », titre de la décision, y figure) ; ordre du jour neutre (« SECRETE-AGENDA » absent du
    document) ;
  - Cara (règle « @moi », invitée) : liste vide ; compte rendu tel quel ;
  - aucune proposition, aucun historique (`sync.remoteHistory` sans secret).
  - Cause : `guestProducedFiltered` (`authority.ts` l. 1624-1634) et `guestAgendaTitle` (`src/core/meetings/guest.ts`
    l. 30-37 : neutre dès que le point porte un `itemId`). Essai existant : `tests/integration/meetings-copies.test.ts`
    l. 380-434.

#### 1.3.1 Inventaire fermé des canaux d'une réunion (nouveau)

Source : toutes les clés `meetings.*` du catalogue (`src/core/access/catalog.ts` l. 237-268) et leurs réponses
(`src/core/contracts/api/meetings.ts` l. 400-425, 545-546) ; puis les autres méthodes dont la cible est la réunion
(cible `item('meetingId')`, `item()` ou `entity()` résolue à la réunion). La sonde C2 appelle chacune pour Rémi et Mia et
liste les clés `meetings.*` non appelées : `addAttachment`, `removeAttachment`, `restoreAttachmentFile` (fichier source
exigé), `config`, `validateConfig`, `examples`, `list`, `listInvited`, `getGuestCopy` [V : C2, ligne « couverture »].
Elles sont classées ci-dessous par le contrat et par C1 et P1.

| Méthode | Réponse | Cite un élément illisible ? | Rémi, tête [V : C2, rv9] | Rémi, 3e tour [V : C2, rv9] | Règle après `fuites-historique` [P] |
|---|---|---|---|---|---|
| `meetings.get` | `MeetingDetail` | oui (d1 à d7) | 13 secrets | 11 secrets (d3 à d7) | i1 à i7 (§2.3) |
| `meetings.updateNotes`, `meetings.setMeetingType` | `MeetingDetail` | oui | comme `get` | comme `get` | comme `get` |
| `meetings.schedule` | `MeetingDetail` d'une réunion neuve | non : points par défaut du type, sans élément (l. 539-551) | refusé dans la sonde (sans `typeKey`) | refusé | comme `get` (sans effet) |
| `meetings.preparation` | `Preparation` | oui | 8 secrets | aucun | 3e tour |
| `meetings.checkProposal` | `ProposalAlert[]` | oui (voisins) | 6 secrets | aucun | 3e tour |
| `meetings.createProposal` | `MeetingProposal` | oui (alertes) | 6 secrets | aucun hors son propre texte | 3e tour ; i2, i6 sans effet (proposition neuve) |
| **`meetings.addAgendaPoint`** | `AgendaPoint` | oui (élément repris) | titre rendu (« SECRETE-CIBLE ») | **refusé** (lecture exigée) | i5 (sans effet pour qui lit l'élément) |
| **`meetings.updateAgendaPoint`** | `AgendaPoint` | oui | « SECRETE-AGENDA », `itemId` | **rendu** | **i5** |
| **`meetings.moveAgendaPoint`** | `AgendaPoint[]` | oui | « SECRETE-AGENDA », « SECRETE-AUTRE », « SECRETE-CIBLE », `itemId` | **rendu** (deux secrets) | **i5** |
| `meetings.removeAgendaPoint` | `null` | non | `null` | `null` | — |
| `meetings.addParticipant`, `updateParticipant`, `removeParticipant` | `Participant`, `null` | non (nom, rôle, présence, compte relié ; contrat l. 84-99) | aucun secret | aucun | — |
| `meetings.addAttachment`, `removeAttachment`, `restoreAttachmentFile` | `Attachment`, `null` | non (nom, chemin, taille, empreinte ; contrat l. 117-131) | non sondé (fichier source) | non sondé | — |
| `meetings.acceptProposal`, `meetings.rejectProposal` | `{ proposal, item }`, `Proposal` | oui | **refusé** : la cible `entity()` d'une proposition se résout au projet ; seule une écriture des réunions sur tout le projet la couvre [V : A1, message « sur le projet « Alpha » — accordée seulement sur les objets de type « reunion » »] | refusé | inchangé ; refus gardé par l'essai ; un compte qui écrit tout le projet sans le lire relève d'E1 (C-11) |
| `meetings.generateMinutes` | `MinutesDraft` | oui (état actuel, d6) | 11 secrets dont « SECRETE-APRES » | 11 secrets | i7 tel quel (limite) ; D-UC08-7, question 2 |
| `meetings.saveMinutesDraft`, `meetings.publishMinutes` | `MinutesDraft`, `MinutesVersion` | oui (texte du brouillon) | 11 secrets | 11 secrets | i7 tel quel |
| `meetings.list` | `MeetingSummary[]` | non (élément réunion, compteurs) | refusé (règle du projet) | refusé | — |
| `meetings.config`, `validateConfig`, `examples` | configuration | non | hors réunion | hors réunion | — |
| `meetings.listInvited`, `meetings.getGuestCopy` (`always`) | copies du poste | règle 10A appliquée au point [V : P1] | — | — | inchangé |
| `items.get`, `items.availableTransitions`, `items.update` de la réunion | `Item` de la réunion | non | aucun secret | aucun | — |
| `history.list({ entityId: réunion })` | événements | oui (M1-f) | `agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed`, `proposal_accepted` | mêmes | i1, i4, i5, i8 |
| `recordings.meeting`, `recordings.list({ meetingId })`, `recordings.captures` | enregistrements, transcriptions, accords | non : le module ne lit de la réunion que titre, date et participants (`recordings/service.ts` l. 443-452) ; l'assistant n'envoie que la transcription (l. 1319-1322) | aucun secret | aucun | — |
| `sync.remoteHistory` (poste), `GET /v1/history` (point) | événements | oui (M1-f) | P1 : trois secrets | mêmes | i1, i4, i5, i8 |
| Document de l'invité (point ; poste détenteur après T1g-n) | `GuestMeetingDocument` | compte rendu tel quel (10A) | P1 | P1 | inchangé (10A) |

- Messages d'erreur : `addAgendaPoint` d'un élément déjà inscrit rend `CONFLICT` « A-1 figure déjà… » (référence seule)
  à la tête ; refusé avant avec le troisième tour [V : C2]. Aucun message relevé ne porte un secret [V : C2].
- Mia (lecture seule) : toute écriture de la réunion lui est refusée [V : C2, `updateNotes` FORBIDDEN]. Ses canaux sont
  les lectures de ce tableau.

**M1-g** [V : C1, tête et `t3`] : sur le poste détenteur, Cara (règle « @moi ») et Bea (type « action ») lisent par
`items.get` la décision créée par la réunion ; Cara lit aussi l'action créée. Leurs rôles ne le permettent pas. Le point
retire ces deux éléments de leur copie (P1). Gil (invité sans aucun droit) les lit aussi : c'est Q-14. Cause : `guestsOf`
(`meetings/guests.ts` l. 25-43) rend les invités de la réunion pour tout élément lié par `produced_by` ; `guestReadGranted`
(`reach.ts` l. 135-146) accorde sans regarder la portée du compte ; `check()` l'applique (`access/service.ts`
l. 541-555). Le troisième tour s'appuie sur cette permission pour `meetings.get` et `meetings.preparation` (son essai
« invité relié à un compte (R-48, ADR-K11 (b)) : objets produits par sa réunion rendus comme sur la base » : Gus lit la
seule réunion par une portée objet, sa portée est donc `partial`).

**Sonde F1 (M3)** [V, `3c425fce`] : Red, lecture et écriture sur le seul document. `items.get(A-1)`, `items.update(A-1)`,
`projects.get` : FORBIDDEN. Mais `documents.applyDivergence` est accepté pour « objectif », « projet » et
« actions[A-1].titre ». Corrigé dans le chantier des fuites.

**Sondes M1-f** [V, `c502f493`, identiques avec `t3`] :

- **H1** (poste détenteur). Mia lit le seul type « réunion ». `history.list({ entityId: <réunion> })` : accepté, 5
  événements. « SECRETE-PRODUITE » et « SECRETE-ALERTE » portés par `meetings.proposal_accepted` ; « SECRETE-AGENDA »
  par `meetings.agenda_added`. `history.list({ projectId })` : FORBIDDEN.
- **H2** (poste détenteur). Doc lit le seul document. `projects.get` et `items.get(A-1)` : FORBIDDEN.
  `history.list({ entityId: <document> })` : accepté ; deux `documents.divergence_applied` portent `data.from` =
  « Action SECRETE-A1 » et « Objectif SECRETE-FICHE ».
- **C2** (poste détenteur, Rémi) : `agenda_added` (« SECRETE-AGENDA », « SECRETE-AUTRE »), `agenda_updated`,
  `agenda_moved` (« SECRETE-AGENDA »), `agenda_removed` (« SECRETE-AUTRE »), `proposal_accepted` (« SECRETE-PRODUITE »,
  « SECRETE-MODIFIEE ») ; `proposal_rejected` porte le titre proposé (« SECRETE-REJ »). Le point par défaut retiré
  laisse son titre dans `agenda_removed`.
- **P1-MIA** (son poste, point réel) : voir plus haut.

**Chemin d'écran** [V : code ; contenu par P1] :

- Sur le poste du lecteur : l'onglet « Historique » d'une copie (`ProjectHistory.tsx` l. 55) et la fiche d'un élément
  copié (`copy.tsx` l. 222) montrent `RemoteHistory`, qui appelle le point **à l'ouverture** (`remote-history.tsx`
  l. 211-213). Texte affiché : le `summary` (`history-text.ts` l. 92-95 et 146-147). **M1-f est affiché à la tête.**
- Sur le poste détenteur, aucun écran ne montre d1 à d7 à Mia aujourd'hui. La page du projet charge sans fin (M2). Dans
  la fiche d'un élément, `ItemEditor.tsx` lit l'historique (l. 108) et les participants de la tenue (l. 523-530, par
  `meetings.get`) par `callIfAllowed` avec l'aperçu **par projet**, qui dit `partial` : les deux s'abstiennent. Le
  détail complet de la réunion (`MeetingView.tsx` l. 193, propositions par `ReviewPanel.tsx` l. 219-244) n'est atteint
  que par l'onglet « Réunions » du projet, absent de la vue partielle (REP-2200). **L'appel direct au noyau, lui, est
  accepté** : masquer n'est pas protéger (R-51).

### 1.4 Code existant (fichier:ligne à `c502f493`)

**Lecture des projets et filtrage.**

- `projects.list` est accordé « à toute portée » (`catalog.ts` l. 154). `decide()` ne l'accorde que par une permission
  sans règle (`decision.ts` l. 238).
- Filtre de `projects.list` (`access/service.ts` l. 665-690) : projet lu entier → résumé entier ; copie → résumé de la
  copie ; sinon `partialSummary` (l. 936), seulement si `readsWithin` (l. 823-832) et au moins un élément lisible.
- `listsProject` (l. 907-910) et `listedMemo` (l. 916-921).
- Le point n'envoie que `{ projectId, name, methodPart }` et les éléments lus, et seulement si un élément est lisible
  (`authority.ts`, `partialCopies`, l. 1792-1880).

**Réunions** [V] :

- `meetings.get` (`meetings/service.ts` l. 468-489) : agenda, participants, pièces, propositions (`meetingProposals`,
  l. 427-444 : toutes les propositions de source « réunion », alertes, élément issu), éléments créés (`produced`,
  l. 454-457), brouillon et versions du compte rendu.
- **Ordre du jour** :
  - points par défaut du type insérés à la planification, `item_id` NULL, **sans événement par point** (l. 539-551) ;
    événement `meetings.scheduled` de la réunion dans la même transaction (l. 552-558) ;
  - `addAgendaPoint` (l. 599-637) : seul autre endroit qui insère un point (l. 619-632) ; titre par défaut
    `${ref} — ${title}` (l. 613) ; inscrit toujours `agenda_added` avec `itemId` (l. 634), et depuis la première version
    du module [V : `git log -S"'agenda_added'"`, `58d98cc0`] ;
  - `updateAgendaPoint` (l. 639-668) rend le point (`AgendaPoint`) ; `moveAgendaPoint` (l. 670-687) rend tout l'ordre du
    jour (`AgendaPoint[]`) ; `removeAgendaPoint` (l. 689-704) supprime la ligne (l. 695) et rend `null` ;
  - aucun autre fichier n'insère dans `meeting_agenda` [V : `grep "INTO meeting_agenda" src/`] ; la table est répliquée
    (`meetings/index.ts` l. 81).
- **Écriture du contenu** : `assertContentWritable` (l. 252-255) ne refuse que la réunion annulée (et le projet non actif,
  `projects.ts` l. 186-190) ; `assertAgendaWritable` (l. 258-261) refuse aussi la réunion tenue.
- **Compte rendu** : `generateMinutes` (l. 1137-1183) relit chaque élément issu d'une proposition acceptée (`safeItem`,
  l. 1145-1148) ; `saveMinutesDraft` (l. 1202) et `publishMinutes` (l. 1304-1335) ne relisent rien. `buildMinutes`
  (`src/core/meetings/minutes.ts` l. 118-123). Sections, selon leur genre :
  - « Ordre du jour » (`agenda`, l. 79-80) : titre de chaque point ;
  - « Faits » (`facts`, l. 81-87) : titre et notes de chaque point non incertain qui a des notes, puis notes générales ;
  - « Décisions et actions validées » (`validated`, l. 88-97) : pour chaque proposition acceptée (création, **mais aussi
    modification ou transition**), référence, type, titre et faits clés **de l'élément actuel**, sinon ceux de la
    proposition (`item?.title ?? p.payload.title`) ;
  - « En attente » (`pending`, l. 98-102) : titre et faits proposés (pour une modification, `payload.title` est le
    nouveau titre, ou le titre actuel s'il ne change pas : `entities.ts` l. 565-569) ;
  - « Rejetées » (`rejected`, l. 103-107) ; « Points incertains » (`uncertain`, l. 108-112) : titre et notes de chaque
    point incertain ;
  - le type par défaut (`DEFAULT_MEETING_TYPE`, `src/core/meetings/config.ts` l. 54-65) a « Participants », « Faits et
    échanges », « Décisions et actions validées », « Propositions en attente », « Points incertains » : pas de section
    « Ordre du jour » ; le titre d'un point y figure dès qu'il a des notes ou est incertain.
- **Proposition** (`src/core/contracts/entities.ts` l. 555-605) : `payload` (titre, champs), `resultItemId` (« Objet créé
  (création) ou objet modifié (modification, transition) à l'acceptation »), `expected` (valeurs avant),
  `targetItemId`, `baseRev`, `toState`, `stale` (« l'objet visé a changé depuis la proposition (révision différente) ou a
  été supprimé », calculé à la lecture, `core/proposals.ts` l. 114-118). Une proposition de modification rattachée à une
  réunion ne se crée que par `proposals.create` (`sourceKind: 'meeting'`) : `meetings.createProposal` ne crée que des
  créations (`api/meetings.ts` l. 360-367) ; aucun écran ne le fait [V : grep].
- Acceptation : l'autorisation (`authorizeServiceWrite('decide', 'proposals.accept', …)`, `core/proposals.ts` l. 341)
  passe avant tout contrôle qui dépend du contenu ; seul « déjà traitée » (statut) la précède (l. 340).
- Document de l'invité : `guestDocument` (`meetings/service.ts` l. 1346), `buildGuestDocument` (`guest.ts` l. 74) ;
  clés : `meetingId`, `projectId`, `projectName`, `title`, `date`, `meetingTypeLabel`, `category`, `generalNotes`,
  `agenda`, `participants`, `attachments`, `produced`, `minutesDraft`, `minutesVersions`, `computedAt` [V : C1]. Le point
  filtre `produced` (10A, `authority.ts` l. 1624-1634).

**Historique** [V] :

- `history.list` : règle `firstOf: [project(), entity('entityId')]` (`catalog.ts` l. 206). Stockage : table `events`
  (`workspace/session.ts` l. 358), **en ajout seul** : déclencheurs `events_no_update` et `events_no_delete`
  (`core/migrations.ts` l. 149-152). Seul retrait : les genres propres au poste (`stationEventKinds`), à la remise d'une
  copie (`sync/station.ts` l. 146-160) ; seul le module des enregistrements en déclare (`recordings/index.ts` l. 108).
  Les événements d'une réunion ne sont donc jamais retirés.
- `meetings/service.ts` `record()` (l. 287-294) inscrit l'événement **sur la réunion**, avec un `summary`. Événements qui
  citent un autre objet :
  - `agenda_added` (l. 634) : titre du point, `itemId` — **le seul** qui porte `itemId` ;
  - `agenda_updated` (l. 665), `agenda_moved` (l. 684) : titre du point, `agendaId` seul ;
  - `agenda_removed` (l. 701) : titre et notes du point, `agendaId` ;
  - `proposal_accepted` (l. 1083-1088) : référence et titre de l'élément créé, `itemId`, `itemRef`,
    `alertsAtDecision[].targetId`/`targetRef` ;
  - `proposal_rejected` (l. 1101) : titre proposé (contenu de la réunion).
- `documents/service.ts` l. 2223-2229 : `divergence_applied` sur **le document**, `summary` avec la provenance,
  `data.from`.
- Filtre : `filterHistoryEvents` (`access/service.ts` l. 711-727) trie **par entité de l'événement** seulement. Il ne
  retire rien de `summary` ni de `data`. Point : `filterHistoryForAccount` (l. 737-741) ; `authority.history`
  (`authority.ts` l. 610-623) sert `GET /v1/history`. Poste : `sync.remoteHistory` (`sync/service.ts` l. 1483-1515),
  capacité `always` (`catalog.ts` l. 569-573).

**Filtre du troisième tour** [V : patch] : `filterResult` a un cas pour `meetings.preparation`, `meetings.get`,
`meetings.updateNotes`, `meetings.setMeetingType`, `meetings.schedule`, `meetings.createProposal` (réponses objet) et
`meetings.checkProposal` (liste). **Aucun cas** pour `addAgendaPoint`, `updateAgendaPoint`, `moveAgendaPoint`, ni pour
le compte rendu. `filterMeetingDetail` ne touche ni `agenda` ni `proposal` (seulement `alerts`, `resultItem`,
`produced`). Lecture par lots : `itemReader` (privé).

**Invités** [V] :

- `GUEST_READ_METHODS` (`reach.ts` l. 114-122) : liste positive, sans `meetings.get` ni `history.list`.
- `guestsOf` (`meetings/guests.ts` l. 25-43) : la réunion, ses éléments créés (`produced_by`), ses pièces.
- `guestReadGranted` (`reach.ts` l. 135-146) : aucune condition sur la portée du compte.
- Port des invités : `MeetingGuestPorts.guestsOf` et `guestDocument` (`modules/types.ts` l. 419-428). Aucun port ne rend
  « les réunions où ce compte est invité ».
- `meetings.listInvited` et `meetings.getGuestCopy` sont `always` (`catalog.ts` l. 267-268).

**Usages de `projects.get` comme test « lit le projet entier »** [V] :

| Fichier:ligne | Usage |
|---|---|
| `sync/service.ts` l. 808-835 (appel l. 827) | contenus partagés reçus : `projects.list` puis `projects.get` |
| `sync/service.ts` l. 2291-2310 (appel l. 2300) | `readableProjectsNow`, portée courante du titulaire |
| `extensions/service.ts` l. 1354, l. 1743-1752 | accord d'une extension ; `canReadProject` |
| `extensions/broker.ts` l. 402-408 | lecture de la fiche par une extension |
| `documents/export-view.ts` l. 77 | export d'une vue |
| `recordings/shares.ts` l. 221-225 | `readsProject` : décision lue dans l'aperçu |
| `access/service.ts` l. 474-477 | `accountReadsProject` (point : `authority.ts` l. 597, 1580, 2009) |
| `access/service.ts` l. 678, 695, 794, 809, 908 | filtres, dépendances, compte des lecteurs, `listsProject` |
| `access/reach.ts` l. 62-66 | réception `entire` |

**Lecteurs de l'aperçu `access.myPermissions`** : recensement complet [V : `grep "myPermissions"` dans `src/backend` ;
tous les appels de `permissionFor`, `isAllowed`, `callIfAllowed`, `callOrIfAllowed` et `readProjectRights` dans
`src/renderer`].

| Lecteur (fichier:ligne) | Décision lue | T1a | T1c | T1g-n |
|---|---|---|---|---|
| `sync/service.ts` l. 820-824 | `projects.list` (espace) | **change** (CS-1) | — | — |
| `sync/service.ts` l. 2295-2297 | `projects.list` (espace) | **change** (CS-1, S7) | — | — |
| `recordings/shares.ts` l. 221-225 | `projects.get` par projet | — | — | — |
| `core/handlers.ts` l. 170-179 | `finance.budget` par projet | — | — | — |
| `ItemEditor.tsx` l. 108 | `history.list` **par projet** | — | **change** : `partial` → `granted` pour un projet listé | — |
| `ItemEditor.tsx` l. 103, 526 | `items.update`, `meetings.get` par projet | — | — | — |
| `CockpitView.tsx` l. 264 | `history.list` par projet | — | **change** (tableau de bord absent de la vue partielle, REP-2200) | — |
| `CockpitView.tsx` l. 263, 267 | `proposals.list`, `phases.overview` | — | — | — |
| `copy.tsx` l. 131 | `history.list` par projet d'une copie | — | — (une copie n'est pas un projet réel listé) | — |
| `ProjectPage.tsx` l. 95, 103, 111 | `projects.get`, `phases.overview`, `proposals.list` | — (T1b change l'appel) | — | — |
| `ProjectsPage.tsx` l. 36, 44 | `reach`, `portfolio.overview` | — | — | — |
| `my-work/data.ts` l. 104 | `projects.get`, `items.list`, `meetings.list`, `proposals.list` | — | — | — |
| `AllMeetingsPage.tsx` l. 47 | `meetings.list` | — | — | — |
| `shell/menu/rights.ts` l. 22-31 (témoin `journal: 'history.list'`, `menu/model.ts` l. 34) | `history.list` (espace, « Journal ») | poste à copie : `partial` → `granted` ; poste détenteur : inchangé ; rubrique affichée avant et après | inchangé | — |
| `MembersPage.tsx` l. 768, `PermissionsTable.tsx` | tout, affichage et `counts` | texte | texte | **lignes nouvelles** ; `counts` inchangés pour un compte non invité (C-5 (a1)) |
| `PointMoveLeave.tsx` l. 42, `remote-history.tsx` l. 231, `Participants.tsx` l. 29, menus `ui.*`, `providers/reads.ts`, `recordings/reads.ts`, `panels-load.ts` | autres méthodes | — | — | — |

**Usages d'`items.list`** [V] : `broker.ts` l. 410-418, `export-view.ts` l. 82, `RecordingsPage.tsx` l. 569,
`ProjectPage.tsx` l. 98, `my-work/data.ts` l. 138, `providers/reads.ts` l. 11. D'où une lecture distincte (§2.1).

**Contrôle d'un appel et aperçu.**

- `check()` (`access/service.ts` l. 514-616) : `always` rend la main tout de suite (l. 524) ; sinon décision (l. 538),
  permission « invité » (l. 541-555), « copie » (l. 556-572), refus tracé (l. 603-616) ; refus identique réinscrit après
  60 s (l. 87).
- `copyReadGranted` (`reach.ts` l. 177-210) accorde une cible d'espace dès qu'un projet est détenu en copie.
- `effective()` (l. 1897-1947) calcule une ligne **par règle du catalogue** (l. 1913) et compte `counts` sur toutes
  (l. 1934-1935). Il reflète la copie par projet, pas à l'espace. Il ne reflète jamais l'invité.

  | Sonde | Compte, poste | Appel | Aperçu `history.list` (espace / projet) |
  |---|---|---|---|
  | W1 | Lou (« @moi »), Tia (type), poste à copie | `history.list()` OK | `partial` / — |
  | J1 | Mia (type « réunion »), Tia (type « action »), Carla (« @moi »), Oto (portée objet), poste détenteur | `history.list()` et `({ projectId })` FORBIDDEN ; `({ entityId })` d'un élément lu : OK | `partial` / `partial` |
  | **J2** (nouveau) | Doc (le seul document, portée objet), poste détenteur | mêmes résultats que J1 | `partial` / `partial` |
  | J1 | Noor (lit le projet), poste détenteur | `history.list()` FORBIDDEN ; `({ projectId })` OK | `partial` / `granted` |
  | J1 | Ève (aucun rôle), poste détenteur | tout FORBIDDEN | `denied` / `denied` |
  | W6 | Ocap (« Lire un objet » seul), titulaire | `projects.list` OK | `projects.list` `denied` |
  | W5 | Yan, aucun rôle, poste à copie de Lou | `projects.list` OK | `projects.list` `denied` |
  | W3 | Gil, invité, poste détenteur | `items.get(réunion)` OK | `items.get` `denied` |

- `permissionFor` lit l'aperçu par projet quand un projet est donné (`permissions.ts` l. 25-33). `callIfAllowed`
  s'abstient pour `partial` comme pour `denied`.
- `access.myPermissions` n'accepte que `{ projectId? }` (`api/access.ts` l. 328).

**Écrans qui appellent `projects.list` directement** [V] : `WorkspaceLayout.tsx` l. 105, `ProjectsPage.tsx` l. 32,
`ProjectPage.tsx` l. 90, `ProjectHistory.tsx` l. 27, `my-work/data.ts` l. 105, `AllMeetingsPage.tsx` l. 48,
`RecordingsPage.tsx` l. 565, `ImportWizard.tsx` l. 79, `PolicyPanel.tsx` l. 23, `InstallDialog.tsx` l. 121,
`CodePanel.tsx` l. 219 et 270, `TemplateView.tsx` l. 237, `MailPanel.tsx` l. 33, `ConnectionForm.tsx` l. 48,
`MembersPage.tsx` l. 560, 639, 727, 767.

**Page du projet.** `ProjectPage.tsx` l. 86-95 (`baseRead`), l. 199-200 (`<Spinner />` sans limite), l. 226-236
(création). L'historique appelle `history.list({ projectId })` **directement** (`ProjectHistory.tsx` l. 26).

**Catalogue.** Statuts : `precise`, `default`, `always` (`api/access.ts` l. 133 ; `buildRules`, `catalog.ts`
l. 651-660). Consommateurs : `selectorCovers` (`decision.ts` l. 65-78) ; délégation (`delegation.ts` l. 99) ;
`RoleEditor.tsx` l. 107 ; `projectReach` (`reach.ts` l. 58) ; `readsWithin` (l. 825) ; `validatePermissions`
(l. 1619-1624). `ACCESS_RULES` (`access/service.ts` l. 69) porte toutes les clés.

**Essais qui lisent le statut ou les `counts`** [V] : `tests/unit/access.test.ts` l. 52 et l. 108 ;
`tests/integration/access.test.ts` l. 48 et l. 146 ; `tests/qualite/droits-propagations.spec.ts` l. 49 ;
`tests/qualite/droits-balayage.spec.ts` l. 36, 84 et 114.

**Avis de changement.** Chaque événement produit un avis `{ entityKind, entityId, projectId }`
(`workspace/session.ts` l. 372).

### 1.5 Essais exécutés

**À `c502f493`, arbres `/dev/shm/uc08v10/head` et `/dev/shm/uc08v10/t3`** [V] (relevés au §7) :

| Sonde | Fichier | Relevé |
|---|---|---|
| **C2** (inventaire des canaux, poste détenteur ; nouveau) | `zz-uc08v10-ecritures.test.ts` | §1.3, §1.3.1 ; tête et `t3` |
| **J2** (aperçu de `history.list`, Doc ; nouveau) | `zz-uc08v10-journal-doc.test.ts` | §1.4 ; tête et `t3` identiques |
| **A1** (refus de `acceptProposal` ; nouveau) | `zz-uc08v10-accept.test.ts` | §1.3.1 ; tête et `t3` identiques |
| rv9 (relecture, rejouée) | `relecture-uc08v9/zz-rv9-agenda.test.ts` | identique (`diff`) aux relevés de la relecture |
| C1, P1 (rejouées) | `zz-uc08v8-canaux.test.ts`, `zz-uc08v8-poste.test.ts` | identiques (`cmp`) aux relevés de la v6 |

**Reprises, même source** [V] : J1, H1, H2, W1 à W7 (`c502f493`) ; S1 à S10, B1, B2 (`882c901e`) ; F1 et les deux
simulations de T1a sur 77 fichiers (`3c425fce` : 632 essais, 3 échecs, `acces-copies` l. 81, 115, 154) ; simulations de
T1g-n et de C-2 (`882c901e`).

**Non exécuté ici** [O] : aucun e2e. La sonde e2e de la v2 (Tia, Carla, Gil, `fc0f3a65`) reste la référence pour le
chargement sans fin et le refus affiché. Les pièces jointes (`addAttachment`…) ne sont pas sondées : classées par leur
contrat.

### 1.6 Branches non intégrées, chantiers en cours, registre (procédure P-8)

Contrôle refait vers 20:40Z à `c502f493` [V]. **Il reste à refaire avant chaque tranche** : l'état a changé trois fois
pendant les révisions de cette fiche.

**Écart assumé à P-8.** P-8 demande `git fetch --all --prune`. La consigne de lecture seule l'interdit. Contrôles faits à
la place : branches locales et de suivi, arbres de travail (lecture sans verrou : `git --no-optional-locks`).

**Branches** [V : `git for-each-ref --sort=-committerdate`] : aucune branche nouvelle depuis la v6. Non intégrées qui
touchent les fichiers de cette fiche : `coord-csvtail`, `coord-k17`, `mc22-essai` (`access/service.ts`, `authority.ts`,
2026-10-01), `mc-essai-90` (`catalog.ts`, 2026-10-06). Aucune ne touche `filterHistoryEvents`,
`filterHistoryForAccount`, `guestReadGranted`, `meetingCopies`, `guestProducedFiltered` ni `history.list` [V : `grep` sur
leurs diffs]. `origin/claude/recette-windows` n'a aucun ancêtre commun.

**Arbres de travail et chantiers en cours** [V] :

| Arbre | Base | Chantier | Fichiers modifiés |
|---|---|---|---|
| `.claude/worktrees/wf_58980922-ff9-3` | `882c901e` | `sync-finance-portefeuille` (T6) ; patch du quatrième tour `patches14/sync-finance-portefeuille-t4.patch` (20:22Z) | `sync/{service,index}.ts`, `authority.ts`, `finance/**`, `portfolio/**`, `api/finance.ts`, `conflicts.ts`, trois écrans. Le patch du quatrième tour ajoute `src/core/contracts/api/finance.ts` ; il ne touche ni `readableProjectsNow`, ni `contentFlows`, ni `remoteHistory`, ni les filtres d'historique [V : `grep -c`, 0] |
| `.claude/worktrees/wf_3b489709-056-3` (verrouillé) | `be8de3b2` | `fuites-preparation-divergences` : **quatrième tour en cours** | `access/service.ts` et `meetings/service.ts` identiques au troisième tour [V : `cmp`] ; `documents/service.ts` (report dans la fiche du projet, champ « référence ») et l'essai du chantier modifiés à 20:21-20:26Z |
| `.claude/worktrees/wf_11fd408f-62e-1` | `c502f493` | `realign-magasin-sauvegardes` (CS-2) | `sync/realign.ts`, `sync/station.ts`, deux essais nouveaux |
| `.claude/worktrees/wf_11fd408f-62e-2` et `wf_11fd408f-62e-5` (verrouillé) | `c502f493` | `fuites-message-fournisseur` | `providers/service.ts`, `core/providers/{protocols,transcription}.ts`, deux essais |
| `…/scratchpad/audit/wt-q` | 2026-10-14 | `coord-p6-sheetjs` (audit) | inactif |

- **Aucun chantier en cours ne touche l'historique, `guestReadGranted`, l'ordre du jour ni le compte rendu.**
- Le quatrième tour des fuites pose un point ouvert « écriture sans lecture » dans un commentaire de `documents/service.ts`
  [V : diff de l'arbre]. E1 (§1.9) en est un cas hors documents.
- **Six méthodes de réunion** filtrées par `fuites-preparation-divergences` hors de son inscription : `meetings.get`,
  `meetings.createProposal`, `meetings.checkProposal`, `meetings.updateNotes`, `meetings.setMeetingType`,
  `meetings.schedule` [V : patch]. À inscrire (C-6).
- Registre : `acces-resume-projet` et `sync-fichiers-hors-portee` sont intégrés (`3c425fce`, `778db792` [V : `git
  log`]), mais le registre ne le dit pas encore (l. 362-389) (C-4).

**Statuts contradictoires du registre** (à régler au moment A, P-10) [V] :

- `access/**`, `core/access/**`, `features/access/**` : `UC36.comptes-droits` (l. 186) IDENTITE, « en développement »,
  branche disparue ; K « actif » (l. 68) ; « IDENTITE et K clos, repris par COORD » (l. 380) ; `CONTRACTS.md` §1 :
  « **Chantier K** (seul) » pour les précisions.
- `permissions.ts` et `my-work/**` : IDENTITE (l. 186) et U (CH-48). `features/meetings/**` : U (CH-48).
- `modules/core/handlers.ts` et `core/projects.ts` : **aucune ligne** [V : grep].
- `tests/qualite/**`, `tests/unit/access.test.ts`, `tests/integration/access.test.ts` : aucune ligne [V : grep].
- Hypothèse de travail [H] : COORD tient `access`, `core/access`, le catalogue, `modules/core`, `modules/types.ts`,
  `meetings` (noyau) et la zone sync ; U tient les écrans.

### 1.7 Constat CS-1, zone sync (UC-42) : à transmettre, non corrigé ici

Ce constat porte sur `src/backend/modules/sync/service.ts`, dans le périmètre de `sync-finance-portefeuille` (troisième
tour en relecture, quatrième en cours). Le chantier qui le corrige part **après** ce chantier [C]. Cette fiche le décrit,
le prouve et en fait une **dépendance de T1a**. Elle ne le corrige pas.

**CS-1 (a) : réalignement complet à chaque synchronisation** [V].

- Situation : poste qui détient une copie partielle ; titulaire du jeton choisi ; aperçu de `projects.list` à l'espace
  égal à `granted` ou `partial`.
- Preuves :

  | Sonde | Titulaire, poste | Aperçu `projects.list` | À chaque synchronisation |
  |---|---|---|---|
  | S2b, S3b | Tia (type), Carla (« @moi »), point réel, copie | `granted`, `partial` | `sync.scope_changed` (source « poste ») puis `sync.realigned` |
  | S1 à S3 | Noor, Tia, Carla, copie ajoutée par un relais | `granted`, `granted`, `partial` | idem |
  | S8 | Tia, Carla : lecture entière à la jonction, restreinte ensuite | `granted`, `partial` | 1er cycle : signal du point, un réalignement (correct) ; puis à chaque cycle |
  | S10, 2e cycle | Tia, Carla, sans signal du point | `granted`, `partial` | idem |
  | B1 | Tia, point réel, copie | `granted` | `realigned: true` dès la première synchronisation |
  | S4 | Ocap (« Lire un objet » seul) | `denied` | rien |

- **Effet sur les sauvegardes** [V : B1] : un fichier posé dans `files/backup/auto/` est présent avant la première
  synchronisation et absent après (CS-2, §1.8). Chaque cycle retélécharge aussi tout l'état réduit.
- Cause, dans le code :
  - `readableProjectsNow` (`sync/service.ts` l. 2291-2310) prend toute la liste `projects.list`, copies comprises, puis
    appelle `projects.get`, accordé sur une copie par la permission « copie » (`reach.ts` l. 205) ;
  - la portée servie (`noteScopeChange`, l. 2322-2333) ne contient jamais les copies (règle B, `authority.ts` l. 1811) ;
  - le commentaire (l. 2285-2287) dit : « Seuls les projets connus de la copie sont candidats ». Le code ne le fait pas ;
  - garde actuelle : aperçu `denied` → ensemble vide (l. 2297).

**CS-1 (b) : refus inscrit par la réception des contenus partagés** [V : S9]. Poste qui garde les lignes réelles d'un
projet que le titulaire ne lit plus en entier, avec un partage actif. S9-Tia (tête) : `access_denial` `projects.get` au
premier cycle. S9-Carla : aucun à la tête ; un sous T1a simulé. Cause : `contentFlows` (l. 808-835) appelle
`projects.get` sur un projet listé en résumé projeté. Le commentaire l. 810 dit « aucun refus tracé ».

**CS-1 (c) : refus inscrit par la comparaison locale** [V : S10]. Même poste, restriction au point, **sans signal du
point**. S10-Tia, à la tête : un réalignement (correct) **et un refus `projects.get` inscrit sous son nom**. S10-Carla :
un refus sous T1a simulé. Cause : `readableProjectsNow` appelle `projects.get` (l. 2300) par le contrôle (`topCall`).
**La piste (a) seule ne ferme pas (c)** : le projet réel est connu de la copie.

**Effet de T1a sur CS-1** [V : simulations] : S7 (Ocap) : un réalignement à chaque cycle sous T1a, rien à la tête.
S9-Carla et S10-Carla : un refus inscrit sous T1a. **Régressions dues à T1a.**

**Réfuté** [V code] : un titulaire n'appelle pas les contenus partagés de ses copies (`contents.ts` l. 269-286, 334).

**Pistes pour le responsable de la zone** [P] : (a) candidats limités aux projets connus de la copie
(`copyProjects()` et `served_scope`), ou entrées `copy: true` ignorées ; (b) décision lue dans l'aperçu par projet
(`access.myPermissions({ projectId })`, sans trace), comme `recordings/shares.ts` l. 221-225. **(b) est nécessaire pour
(b) et (c).**

**Essai attendu du correctif** (rouge à la tête [V : S2b, S3b, S9-Tia, S10-Tia, B1]) : titulaire par type et titulaire
« @moi », poste à copie, point réel, deux synchronisations : au second cycle, aucun `sync.scope_changed` ni
`sync.realigned`, le fichier témoin de `files/backup/auto` toujours là ; poste à lignes réelles, partage actif,
restriction au point : aucun `access_denial` ; même poste sans signal du point : un réalignement, aucun
`access_denial` ; perte réelle d'un projet entier (S8) : un réalignement, gardé.

**Ordre** [C/P] : après l'intégration du dernier tour de `sync-finance-portefeuille`. Responsable : COORD (K repris),
à inscrire (C-7).

**Effet sur T0** : le témoin e2e `uc08-copie-regle` tourne dans l'état CS-1 (a). Il consigne le nombre de
`sync.realigned` sans l'asserter.

### 1.8 Constat CS-2, zone sync : le réalignement efface les sauvegardes automatiques

- **Preuve** [V : B2, `882c901e`] : Noor lit Alpha entier et rejoint. Un fichier témoin est posé dans
  `files/backup/auto/`. Après le retrait de son attribution, réalignement légitime : **le fichier a disparu.**
- **Cause** [V code] : `realign.ts` l. 27-28 (« ancienne copie supprimée entière ») ; seuls les dossiers `stationFileDirs`
  sont reportés, par la boucle des l. 718-733 ; `files/backup/auto` (`core/backup/format.ts` l. 28) n'en fait pas
  partie.
- **Textes** : [D] R-14 : « aucune purge automatique sans choix explicite » ; [D] Q-16 : « j'accepte » à la question des
  « **sauvegardes et exports** déjà faits ».
- **Traitement** : **objet du chantier en cours `realign-magasin-sauvegardes`** (registre l. 405-410). Il est la tranche
  T1b de la fiche `sync-documents`, dont l'ordre sur `realign.ts` est T1b → T2 → T3 → T3c → T4 (`sync-documents.md`
  l. 932). Cette fiche ne le reconçoit pas. Elle n'en dépend pour aucune tranche ; l'essai de CS-1 garde son fichier
  témoin.

### 1.9 Constat E1 : écriture sans lecture (nouveau ; hors réunion, à transmettre)

- **Preuve** [V : C2-WIL, tête et `t3`] : Wil écrit les actions et les décisions, sans les lire (`items.get` :
  FORBIDDEN). `items.update` d'une action rend l'élément entier : titre (« SECRETE-CIBLE ») et champs
  (« SECRETE-NOUVEAU »).
- **Portée** : toute écriture qui rend l'objet écrit (`items.update`, `items.transition`, `proposals.accept`,
  `meetings.acceptProposal` pour un compte qui écrit les réunions sur tout le projet). Le contrat rend un `Item` non nul.
- **Textes** : R-21 : « Refus par défaut pour un accès non accordé ». Les rôles « écriture seule » sont prévus
  (`reach.ts` l. 15 ; `access/service.ts` l. 81). Aucun texte ne dit ce qu'un tel compte reçoit en réponse [O].
- **Traitement** : hors de cette fiche (aucune réunion en cause). La coordination le qualifie (C-11). Le quatrième tour
  des fuites le nomme « point ouvert » pour la fiche du projet (§1.6).

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point.** Un projet figure dans la liste d'un lecteur partiel si et seulement si le point
  lui en enverrait une copie : `projectReach(...) === 'partial'` et au moins un élément lisible (REP-2200 point 1 [C]).
- **Aucune capacité existante ne change de sens.** `decide()` et `effectiveCapability()` restent inchangés pour toute
  capacité existante. `check()` et l'aperçu ne changent que pour les lectures listées (§2.2). L'essai
  `acces-sens-inchange` le vérifie.
- **Tout lecteur de l'aperçu est recensé** (§1.4). Une tranche qui change une décision de l'aperçu nomme chaque lecteur
  touché, avec un essai de ce lecteur.
- **Une même information suit une même règle, sur chaque canal.** Canaux d'une réunion : **toute méthode de
  l'inventaire du §1.3.1**, lectures et écritures ; `history.list` sur le poste ; `GET /v1/history` au point ; la copie
  du poste du lecteur ; le document de l'invité, au point et sur le poste détenteur. La règle de chaque information est
  écrite une fois (§2.3) et appliquée par une seule fonction par information (`citations.ts`). Un essai la contrôle sur
  tous les canaux (§3.4).
- **Inventaire fermé** (nouveau). Toute méthode `meetings.*` du catalogue est classée dans l'essai partagé : « cite un
  élément », « sans élément », « refus exigé », « copie du poste ». Une clé nouvelle non classée fait échouer l'essai.
  Ajouter une méthode à la réunion oblige donc à dire sa règle.
- **L'historique d'un objet ne rend jamais plus que la lecture de cet objet au même compte.** Ce qu'un événement cite
  d'un autre objet suit la règle de cette information (§2.3).
- **Une lecture distincte pour la vue partielle** : `projects.partialView({ id })`, à la place du point 2 du REP-2200
  (C-1).
- **Permissions dérivées dans `check()`**, jamais dans un rôle. Jamais une écriture. Une permission dérivée ne contourne
  jamais une règle de masquage du compte (10A, M1-g).
- **L'aperçu dit ce que fait la garde, par la même fonction**, appelée par `check()` et par `effective()`. Espace :
  `granted` si l'appel sans cible est accepté ; `partial` s'il est refusé mais accepté pour au moins une cible, **projet
  ou objet** ; `denied` sinon. **Mode individuel : `granted`** (garde inactive). Cette règle ne change aucune cellule
  du poste détenteur pour `history.list` [V : J1, J2] (§2.2).
- **Un écran ne s'abstient que sur un aperçu exact.** Sinon il appelle et explique le refus.
- **Le noyau filtre, l'écran annonce.** Masquer n'est pas protéger (R-51). Un essai d'écran ne compte jamais comme
  preuve de protection.
- **Rien en mode individuel** (garde inactive, `access/index.ts` l. 120).

### 2.2 Lectures ouvertes au lecteur partiel, par tranche, et lectures laissées refusées

| Lecture | Tranche | Après la tranche | Raison |
|---|---|---|---|
| `projects.list` | T1a | accordée à tout compte actif qui détient au moins une lecture ; résultat filtré, marqué `visibility` | REP-2200 point 1 ; C-2 ; un compte sans lecture reste refusé (R-21 ; `tests/integration/access.test.ts` l. 140) |
| `projects.partialView` (nouvelle) | T1a | accordée pour un projet de la liste | remplace REP-2200 point 2 |
| aperçu de l'espace | T1a | `projects.list` : `granted` quand la garde l'accorde. `history.list` : règle du §2.1 | même fonction que `check()` |
| `history.list({ projectId })` | **T1c** | accordée pour un projet de la liste ; filtre de `fuites-historique` | M1-f [V : H1 simulé] |
| aperçu par projet de `history.list` | **T1c** | `granted` pour un projet de la liste | lu par `ItemEditor.tsx` l. 108, `CockpitView.tsx` l. 264, `ProjectHistory.tsx` après T1b |
| `history.list()` (espace) | aucune | inchangée | aucune permission dérivée nouvelle |

**Cellules de l'aperçu de l'espace pour `history.list`** (règle du §2.1) [V : W1, J1, J2] :

| Poste | Comptes | Tête | Après T1a | Après T1c | Menu « Journal » |
|---|---|---|---|---|---|
| à copie | Tia, Lou (`history.list()` accepté par la copie) | `partial` [V : W1] | **`granted`** (cellule listée) | `granted` | affiché avant et après |
| détenteur | Mia, Tia, Carla, Oto [V : J1], Doc [V : J2] (accepté pour un objet) | `partial` | `partial` | `partial` | affiché, inchangé |
| détenteur | Noor (accepté pour le projet) | `partial` [V : J1] | `partial` | `partial` | affiché, inchangé |
| détenteur | Ève (aucune lecture) | `denied` [V : J1] | `denied` | `denied` | absent, inchangé |

**Ce que T1a garde, explicitement** : `history.list({ projectId })` refusé au lecteur partiel ; aperçu par projet de
`history.list` à `partial`. Les écrans qui le lisent continuent de s'abstenir. L'essai de T1a le vérifie (Mia, Doc).

**Lectures inchangées** (refusées au lecteur partiel) : `projects.get`, `items.list`, `projects.columnValues`,
`phases.overview`, `proposals.list`, `links.list`, `meetings.list`, onglets de modules, `documents.exportView`,
`portfolio.*`.

**Lectures déjà accordées par une portée partielle, qui rendent trop** (M1-b à M1-g) : aucune tranche de cette fiche ne
les ouvre ni ne s'appuie sur elles. La vue partielle n'appelle ni `meetings.*` ni `documents.*`. Leur correction est
celle des chantiers des fuites (§2.3, C-6, C-10).

### 2.3 Contenus d'une réunion : une règle par information, sur chaque canal

**État provisoire proposé** [P], jusqu'aux réponses à D-UC08-7 et D-UC08-8 :

- question 1 de D-UC08-7 et D-UC08-8 : option (a) ;
- question 2 de D-UC08-7 (rédacteur) : **aucun changement** du comportement actuel (R1). Ce n'est pas un choix : c'est
  l'état du code, figé par une case de l'essai (§3.4, ligne D1) pour qu'une réponse le change de façon visible.

Choix de la coordination, réversible (R-42), noté provisoire. Il ne ferme pas M1-d : le compte rendu reste tel quel
(limite écrite, comme pour l'invité, 10A). Il est appliqué par `fuites-historique` (C-6), après l'intégration du dernier
tour des fuites.

| Information | Compte qui ne la lit pas | Réponses des méthodes de la réunion (§1.3.1) | Historique, poste et point | Copie du poste du lecteur | Document de l'invité (point ; poste détenteur après T1g-n) | Responsable |
|---|---|---|---|---|---|---|
| i1. État actuel d'un élément créé | élément illisible | retiré (3e tour) | `proposal_accepted` : « Proposition acceptée : élément créé par la réunion, non visible pour votre compte » ; `itemId`, `itemRef` retirés | non copié | liste filtrée (10A) | 3e tour ; `fuites-historique` ; T1g-n |
| i2. Texte d'une proposition de création acceptée ; identifiant de l'élément créé | élément créé illisible | titre « Élément créé par la réunion, non visible pour votre compte », champs vides, **`resultItemId` à `null`** | — | non copié | non remis | `fuites-historique` (`proposalFor`) |
| i3. Proposition de création en attente ou rejetée | — (contenu de la réunion) | rendue | `proposal_rejected` rendu | non copié | non remise | inchangé |
| i4. Élément voisin cité par une alerte | élément illisible | retiré (3e tour) | `alertsAtDecision` : cible illisible retirée (`targetId`, `targetRef`) | non copié | non remis | 3e tour ; `fuites-historique` |
| i5. Élément existant repris à l'ordre du jour | élément illisible | **`agenda[]` de `MeetingDetail`, réponse `AgendaPoint` (`addAgendaPoint`, `updateAgendaPoint`), chaque point de la réponse `AgendaPoint[]` (`moveAgendaPoint`)** : titre `neutralAgendaTitle(position)` (« Point 2 — élément du projet »), `itemId` à `null`, notes et marque « incertain » rendues | `agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed` : « point repris d'un élément du projet », sans position ; `itemId` retiré ; provenance ci-dessous | non copié | neutre (Q-3) | `fuites-historique` (`agendaPointFor`, `historyEventFor`) |
| i6. Élément existant visé par une proposition de modification ou de transition | élément visé illisible | titre « Modification d'un élément du projet, non visible pour votre compte » ; champs vides ; **`expected`, `targetItemId`, `baseRev`, `resultItemId` à `null` ; `stale` à `false`** ; nature, statut, état visé (`toState`), décideur et motif rendus | — (aucun événement de la réunion) | non copié | non remis | `fuites-historique` (`proposalFor`) |
| i7. Compte rendu (brouillon, versions, réponses de la préparation, de l'enregistrement, de la publication) | — | **tel quel** (limite : il nomme les éléments créés et modifiés, et les titres des points) | — | non copié | tel quel (10A) | inchangé |
| i8. Valeur de la fiche, élément illisible cité par un écart de document | fiche ou élément illisible | — | `divergence_applied` : `data.from` retiré, provenance neutre | — | — | `fuites-historique` (même règle que `documents.divergences`) |

**Une seule fonction par information** [P] (`src/backend/modules/access/citations.ts`, fonctions pures, sans base) :

- `agendaPointFor(point, reads)` : i5, pour tout point rendu (détail, réponse d'un point, liste) ;
- `proposalFor(proposal, reads)` : i2 et i6, pour toute proposition rendue (détail, `createProposal`) ;
- `historyEventFor(event, reads, provenance)` : i1, i4, i5, i8, pour tout événement (poste et point) ;
- `agendaProvenance(events)` : provenance d'un point d'après les événements de sa réunion (ci-dessous) ;
- textes neutres : constantes du même fichier, relues par `docs/ergonomie/TON.md`.

`reads` est l'interface de lecture du troisième tour (`itemReader`, `item(id) → boolean`), passée par
`access/service.ts`. `filterResult` appelle ces fonctions dans ses cas existants (`meetings.get`, `updateNotes`,
`setMeetingType`, `schedule`, `createProposal`) et dans **trois cas nouveaux** : `meetings.addAgendaPoint` et
`meetings.updateAgendaPoint` (réponse objet), `meetings.moveAgendaPoint` (réponse liste).

**Provenance d'un point dans l'historique** [P] :

- point vivant : sa ligne de `meeting_agenda` (`item_id`) ;
- point retiré : l'événement `agenda_added` du même `agendaId`, lu dans `events` (une requête par réunion) ; son
  `itemId` décide ;
- **point sans `agenda_added`** : c'est un point par défaut du type, inséré à la planification sans élément (l. 539-551 ;
  seul autre insert, l. 619-632, qui inscrit toujours `agenda_added` avec `itemId`, depuis `58d98cc0`). Son titre est
  **rendu** (texte de la méthode), dans `agenda_removed` comme dans ses `agenda_updated` et `agenda_moved` ;
- **garde** : ce rendu exige l'événement `meetings.scheduled` de la même réunion (inscrit dans la transaction qui insère
  les points par défaut, l. 552-558). Sans lui, l'historique de la réunion est incomplet sur ce poste : le point est tenu
  pour repris d'un élément illisible (intitulé neutre). Faits qui fondent la règle [V] : historique en ajout seul
  (`core/migrations.ts` l. 149-152) ; aucun genre de la réunion n'est retiré à la remise d'une copie (`stationEventKinds`
  déclaré par le seul module des enregistrements). Hypothèse [H] : les événements d'une réunion arrivent au point et sur
  un poste avec les lignes qu'ils décrivent (même opération) ; la garde couvre le cas contraire.

**Règles d'application** :

- Un compte qui lit l'élément, ou tout le projet, reçoit la réponse inchangée (essai `toEqual` sur la réponse entière).
- Les événements déjà inscrits sont réduits **à la lecture** : aucune réécriture de `events`.
- Aucune forme de réponse ne change : `AgendaPoint.itemId: string | null`, `Proposal.resultItemId`, `targetItemId`,
  `baseRev`, `expected` admettent `null` ; `stale` est un booléen [V : `api/meetings.ts` l. 70-82, `entities.ts`
  l. 577-593].
- Si le propriétaire choisit autre chose, la ligne de l'information change sur tous les canaux à la fois, par la même
  fonction :
  - D-UC08-7, question 1 (b) : i2 et `proposal_accepted` rendus tels quels ;
  - D-UC08-7, question 1 (c) : en plus de (a), i7 retenu (« Compte rendu non disponible pour votre compte ») pour qui ne
    lit pas tout le projet, **sur tous les canaux**, réponses de la préparation comprises ;
  - D-UC08-7, question 1 (d) : i1 et i2 rendus, et permission dérivée nouvelle pour ouvrir les éléments créés (tranche
    de plus) ;
  - D-UC08-7, question 2 (R2) ou (R3) : `generateMinutes` change (tranche de plus, `meetings/service.ts`) ;
  - D-UC08-8 (b) : i5 et i6 rendus tels quels.

### 2.4 Contrats partagés touchés, avec leur responsable

| Contrat ou fichier partagé | Responsable écrit | Tranche | Nature |
|---|---|---|---|
| `src/core/contracts/api/core.ts` | Coordination (`CONTRACTS.md` §1) | T1a | **Additif** : `projects.partialView`, `z.strictObject({ id: idSchema })`, résultat `ProjectPartialView` |
| `src/core/contracts/entities.ts` | Coordination | T1a | **Additif** : `ProjectVisibility`, `ProjectSummary.visibility?`, `ProjectPartialView` |
| `modules/core/handlers.ts`, `core/projects.ts` | aucune ligne ; COORD [H] — C-3 | T1a | gestionnaire ; `projectProjection()` |
| `src/core/access/catalog.ts` | « Chantier K (seul) », K clos → COORD — C-3 | T1a, T1g-n, T2a | T1a : `projects.partialView`. T1g-n : deux lectures `derived`. T2a : deux `always` |
| `src/core/access/decision.ts` | IDENTITE ou COORD — C-3 | T1g-n | une condition dans `selectorCovers` |
| `src/core/contracts/api/access.ts` | module `access` (C-3) | T1g-n, T2a | T1g-n : statut `derived`, champ `derived?` d'`access.catalog`. T2a : `access.myItemRights`, `access.myTypeRights` |
| `src/core/contracts/api/meetings.ts` | COORD [H] — C-3 | T1g-n | **Additif** : `meetings.listGuestViews`, `meetings.guestView` |
| **`src/backend/modules/types.ts`** (`MeetingGuestPorts`) | COORD (contrat des ports) | **`fuites-invite-produits`**, puis **T1g-n** | **Additif** : `guestRelation(session, objectId, accountId)` → `'meeting' \| 'produced' \| 'attachment' \| null` (C-10) ; puis `meetingsOfGuest(session, accountId)` (T1g-n) |
| `src/core/contracts/method.ts` | Coordination | aucune | seulement si D-UC08-6 (B) ou D-UC08-5 (D) |
| Protocole de synchronisation | K / COORD | T4, T5 | `x-pos-caps` |
| Migrations | — | aucune pour T0 à T3 | T4 seulement |

Hors de cette fiche : `fuites-historique` touche `access/service.ts` et un fichier nouveau `access/citations.ts`, sans
contrat ; aucune forme de réponse ne change (§2.3).

Règle de travail : un commit de contrat seul d'abord, inscrit au journal `CONTRACTS.md` §8. Un seul responsable modifie
un contrat à la fois. **T1a, T1c, T1g-n, T2a, `fuites-historique` et `fuites-invite-produits` touchent
`access/service.ts` : ils passent en série.**

### 2.5 Compatibilité avec les postes et les points anciens

- **T0, T1b, T1g-e, T2b, T2c, T3** : écrans seulement.
- **T1a** : lectures seulement. Le point sert les mêmes copies [V code]. **Le poste, lui, change** : `sync` lit l'aperçu
  de `projects.list` (CS-1). `visibility` et `projects.partialView` sont additifs.
- **T1c** : lecture locale seulement.
- **`fuites-historique`** : le filtre corrigé sert aussi `GET /v1/history`. Un poste ne peut pas corriger ce que sert
  un **point ancien** : la correction vaut quand le point est mis à jour. À dire dans la note de version. Les réponses
  des écritures de la réunion sont filtrées sur le poste qui les sert : aucun effet du point.
- **`fuites-invite-produits`** : décision locale ; le point applique déjà 10A à la copie.
- **T1g-n** : lectures locales ; port additif ; `derived` ne circule pas entre postes.
- **T2a** : lectures « toujours permises ». **T4** : risque réel (`accessPermissionSchema` strict). **T5** : nouvelle
  version de protocole.

### 2.6 Sécurité

- **Non-divulgation, essais sur le contenu, canal par canal** (§3.4). Chaque essai cherche des chaînes secrètes dans le
  JSON entier de la réponse ou dans le message d'erreur : code, description, fiche, auteur, titre et champs d'un élément
  illisible, titre proposé, titre retenu à l'acceptation, titre changé après l'acceptation, titre d'un élément repris à
  l'ordre du jour, valeurs d'un élément visé, valeur de la fiche citée par un événement.
- **Indices** : l'essai contrôle aussi les champs qui ne sont pas du texte : `itemId` d'un point, `resultItemId`,
  `targetItemId`, `baseRev`, `expected`, et `stale` relu après un changement de l'élément visé.
- **Contenus attendus** : l'essai exige aussi la présence de ce que la règle garde (compte rendu, proposition en
  attente, titre d'un point par défaut). Un filtre qui retire trop échoue.
- **Existence d'un objet.** `projects.partialView` hors liste : refus au nom neutre « (projet non visible) ».
  `meetings.guestView` hors invitation : refus tracé, sans titre. `access.myItemRights` : objet absent ou illisible
  rendent `{ known: false }`. Identifiants à `null` pour un élément illisible (i2, i5, i6).
- **Ordre de la liste** : tri par nom puis identifiant (l. 685-687), gardé.
- **Statut du projet** : point ouvert d'`acces-resume-projet` [O].
- **Règle « @moi »** : compare le nom du compte à des champs libres (`decision.ts` l. 81-95). Limite existante.
- **Poste partagé et copies (M1-e)** : refléter la copie dans l'aperçu exact rendrait la fuite officielle. T1a attend
  M1-e (C-6).
- **Historique (M1-f)** : ouvrir `history.list({ projectId })` au lecteur partiel avant `fuites-historique` rendrait la
  fuite officielle [V : H1 simulé]. D'où T1c, séparé, après ce chantier.
- **Invité sur le poste détenteur (M1-g)** : T1g-n et T1g-e attendent `fuites-invite-produits`. Sans lui, ouvrir une
  réunion invitée depuis l'écran de T1g-e ferait lire par `items.get` un élément que la règle du compte masque.
- **Lectures « invité seulement » (T1g-n)** : sans marque, un rôle « toutes les capacités » les couvrirait
  (`selectorCovers` l. 67-68). La marque `derived` ferme ces voies. **L'aperçu suit la garde** : `denied` pour un compte
  qu'aucune réunion n'invite (R-21 ; `counts.granted` inchangé pour Ève et Lou).
- **Contrôle local** : contournable par qui détient les fichiers (limite d'UC-36).
- **Charge** : décision par `decideFor` quand seul le sens sert ; permission dérivée évaluée seulement après un refus
  ordinaire ; citations relues par lots (`itemReader` du troisième tour) ; provenance des points : une requête par
  réunion. `meetingsOfGuest` : une requête par compte, mémorisée par appel.
- **Revue indépendante** obligatoire pour T1a, T1c, T1g-n, T2a, `fuites-historique` et `fuites-invite-produits`.

### 2.7 Hors ligne, conflits, réalignement, Windows

- **Hors ligne** : toutes les lectures de T0 à T3 sont locales.
- **Droits ou objet changés entre l'affichage et l'enregistrement** : le noyau décide à l'écriture (M3). T1b relit la
  vue sur les avis du projet, `access_*` et `workspace` ; T1g-e sur `meeting*`, `item`, `access_*`, `workspace` ; T2b sur
  tout avis de l'objet. Réalignement : avis émis ou non, à vérifier par l'essai de T2b [H].
- **Conflit d'écriture concurrente** : inchangé (`rev`). Le brouillon du compte rendu garde sa fusion à trois points
  (aucun écrasement silencieux, `meetings/service.ts` l. 1188-1201).
- **Titulaire du jeton** : les boucles de `sync/service.ts` (l. 816, 2292) ne tournent que pour le titulaire choisi.
  Défauts : CS-1. Sauvegardes effacées au réalignement : CS-2, chantier en cours.
- **Windows** : aucun code propre à Windows. Chaque tranche ajoute ses e2e à la recette hébergée. Une exécution demande
  l'accord de coût déjà donné (« go pour les github actions », 2026-10-15) et une facturation en état de marche [O].

### 2.8 Limites de la conception

- La règle d'écriture `@moi` est évaluée avant l'écriture : on peut se retirer de son élément.
- `methods.get` reste refusé au lecteur sous règle seule ; la vue partielle n'en a pas besoin.
- Les écrans hors du parcours principal appellent encore `projects.list` sans lire le droit.
- Lecture sans règle de portée projet, sans `projects.get` (Pia) : `projectReach` rend `none`, T1a ne liste pas le
  projet (`reach.ts` l. 67-70, « cas rare ») [O].
- **Le compte rendu nomme les éléments** (i7) : pour chaque élément créé et chaque élément existant modifié par une
  proposition acceptée, référence, titre et faits clés au moment de sa préparation ; titres des propositions en attente
  (dont le titre actuel d'un élément visé quand il ne change pas) ; titres des points dans les sections « Ordre du
  jour », « Faits » et « Points incertains ». Ni l'état provisoire ni les options (a), (b) et (d) de la question 1 de
  D-UC08-7 ne le changent. C'est la limite que le propriétaire a acceptée pour l'invité (10A, Q-21 (b)).
- **La préparation relit l'état actuel** : tant que la question 2 de D-UC08-7 n'est pas tranchée, qui écrit la réunion
  peut relire à tout moment le titre et les faits clés actuels des éléments repris, et le brouillon régénéré est remis à
  tous (§1.3).
- **Un point repris d'un élément illisible reste neutre, même renommé** : même règle que l'invité
  (`guestAgendaTitle`, `guest.ts` l. 35-37). Le rédacteur qui le renomme voit l'intitulé neutre en réponse. Il peut
  écrire le titre et les notes d'un point dont il ne lit pas le titre (contenu de la réunion ; M3 inchangé).
- **`stale` à `false`** pour une modification qui vise un élément illisible : un compte qui pourrait l'accepter sans lire
  l'élément (E1) recevrait le refus « périmée » à l'acceptation, expliqué.
- **La vue partielle ne montre ni l'ordre du jour, ni les propositions, ni le compte rendu d'une réunion lisible**, sur
  le poste détenteur (aucun onglet « Réunions ») ni sur le poste du lecteur (la copie ne les porte pas, P1) [V]. Une
  tranche pourra les ouvrir après `fuites-historique` et D-UC08-7 [O, non chiffrée].
- Écriture sans lecture (E1) : hors de cette fiche (C-11).
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » s'entend, pour chaque tranche, au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel
dans l'application assemblée ; `npm run verify` vert après fusion à blanc (moment C) ; e2e verts sous Windows hébergé
dès qu'une exécution est possible ; « vérifié » seulement après la recette humaine Windows 11 (12B).

### T0 : expliquer au lieu de charger sans fin ou d'afficher un refus brut (aucune décision)

- **UC.** UC-08, UC-36 (« aucun échec silencieux »).
- **Règle** [P] : **aucun appel contrôlé n'est ajouté, retiré ni conditionné.** Seuls changent le rendu d'une lecture
  abstenue ou refusée, et des lectures « toujours permises » ajoutées pour choisir un message.
- **Fichiers** (écrans ; U par CH-48, C-3) : `ProjectPage.tsx` (l. 199-200 seulement), `ProjectsPage.tsx` (rendu de
  l'erreur de la l. 32), `my-work/MyWorkPage.tsx`, `meetings/AllMeetingsPage.tsx` (rendu de l'erreur), nouveau
  `projects/partial-read-notice.tsx` ; essais nouveaux `tests/unit-web/ux-lecture-limitee.test.ts`,
  `tests/e2e/uc08-lecture-limitee.spec.ts`, `tests/e2e/uc08-copie-regle.spec.ts`. `permissions.ts`,
  `WorkspaceLayout.tsx` et `my-work/data.ts` ne sont pas modifiés.
- **Contrats.** Aucun.
- **Comportement.**
  - Page d'un projet dont la lecture de base s'est abstenue : message au lieu de `<Spinner />`, choisi par
    `permissionFor('projects.get', projectId)` : `partial` → « Votre compte ne lit qu'une partie de ce projet. La vue
    partielle n'est pas encore disponible sur ce poste. » ; `no` → « Votre compte ne lit pas ce projet. » ; lien vers
    « Membres et rôles ».
  - « Projets », « Mon travail », « Réunions » : un `FORBIDDEN` de `projects.list` est rendu par un message expliqué,
    avec « Détails » (message du noyau, R-51).
  - Textes soumis à `docs/ergonomie/TON.md` ; pluriels par `plural()`.
- **Essais.**
  - unit-web : choix du message ; **suite d'appels identique à la tête** pour `loadMyWork()` et `loadAllMeetings()`
    (Tia, Lou sur poste à copie, Ocap, Carla) ; Lou et Ocap : le projet copié est rendu.
  - e2e `uc08-lecture-limitee` (poste détenteur) : Tia, Oto, Carla, Gil, Mia : projet ouvert → message, aucun
    « Chargement… » après 3 s ; liste refusée → message ; relance.
  - e2e `uc08-copie-regle` (point réel, second poste) : Lou « @moi » ; témoin vert avant et après ; consigne les
    `sync.realigned` sans les asserter.
  - Rejoués : `ux-changement-compte`, `audit-identity-copies`, `ux-mon-travail-liste`, `ux-mon-travail-copie`,
    `ux-permissions`, `ux-petite-fenetre`, `ui-plural-unique` ; e2e `ux-droits-sans-trace`, `copie-partielle`,
    `access*.spec.ts`.
- **Terminé quand** : ces essais sont verts sur l'assemblage ; le parcours manuel des six comptes ne montre ni
  chargement sans fin ni refus brut.
- **Limite assumée** : Carla et Gil ont encore un refus inscrit à l'ouverture de « Projets » (un par minute au plus).
- **Dépendances.** Aucune décision. Attribution des fichiers d'écran (C-3). Aucun fichier commun avec un chantier en
  cours [V : §1.6].

### T1a : lecture distincte de la vue partielle et aperçu exact (noyau)

- **UC.** UC-08 (M2), UC-36 (aperçu, R-21) ; alignement R-48.
- **Fichiers** (COORD [H], C-3) :
  - contrats : `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts` (commit de contrat seul) ;
  - noyau : `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/projects.ts` (`projectProjection()`) ;
  - accès : `src/core/access/catalog.ts` (entrée `projects.partialView`), `src/backend/modules/access/service.ts`
    (`check`, `effective`, `filterResult`, `listsProject`, `partialSummary`), nouveau
    `src/backend/modules/access/partial-read.ts` (`PARTIAL_READ_METHODS` = `projects.list`, `projects.partialView` ;
    `partialReadGranted()`, `workspaceReadGranted()`) ; `reach.ts` et `decision.ts` non modifiés ;
  - essais nouveaux : `tests/integration/acces-vue-partielle.test.ts`, `acces-apercu-garde.test.ts`,
    `acces-sens-inchange.test.ts` (+ `fixtures/acces-sens-avant.json`), `acces-vue-partielle-charge.test.ts`,
    `acces-vue-partielle-sync.test.ts` ;
  - essais adaptés : `acces-copies.test.ts`, `acces-resume-projet-partiel.test.ts` (si objets entiers comparés) ;
  - `sync/**` non modifié (CS-1 corrigé avant).
- **Comportement.**
  - `listsProject`, `partialSummary` : `readsWithin` remplacé par `reachFor(...) === 'partial'`, avec au moins un
    élément lisible.
  - `projects.list` : accordé à tout compte actif qui détient une lecture (C-2) ; `visibility: { partial: true,
    source: 'rules' }`.
  - `projects.partialView({ id })` : projet de la liste ; projection, méthode épinglée, `moduleData: {}`, éléments
    décidés un par un par `items.get`.
  - `history.list({ projectId })` : inchangé (T1c). `meetings.*` : inchangé.
  - Aperçu exact par les mêmes fonctions que `check()`, règle de l'espace du §2.1 ; texte de la limite (l. 81) et
    `ACCESS_NOTICES` ajustés.
- **Essais.**
  - `acces-vue-partielle` : Tia (type), Oto (objet), Carla (règle), Lou (poste mixte), Mia (type « réunion »), Doc
    (document seul) :
    - ensemble rendu = ensemble que le point copierait ; aucune chaîne secrète dans le JSON de `projects.list` et de
      `projects.partialView` ;
    - Mia et Doc : `history.list({ projectId })` toujours FORBIDDEN ; aperçu par projet de `history.list` toujours
      `partial`. Ce cas échoue si T1a ouvre l'historique ;
    - élément supprimé : projet retiré ; projet sans élément lisible : refus au nom neutre ; mode individuel ;
      relance ;
    - Ève, Gil, Wes (écriture seule) : refusés sur `projects.list` (échoue avec l'option « tout compte actif »).
  - `acces-apercu-garde` : comptes Tia, Oto, Ocap, Carla, Lou, Mia, Doc, Noor, Gil, Ève, Wes, compte désactivé ; postes
    détenteur, à copie (titulaire, autre compte choisi), mixte ; méthodes `projects.list`, `history.list()`,
    `projects.partialView`, `history.list({ projectId })` (par projet) : aperçu conforme. **Cellules du §2.2** ;
    rouge à la tête pour Lou, Ocap, `history.list()` de Tia sur poste à copie [V : W1, W6] ; vert à la tête pour les
    cellules du poste détenteur, qui doivent rester `partial` [V : J1, J2].
  - `acces-sens-inchange` :
    - comparé : résultat de `check()` et décision de l'aperçu, pour chaque capacité, quatre cibles, mêmes comptes et
      deux postes ; plus `accountReadsProject`, `accountReadsItem`, `accountReach` ;
    - **avant** : instantané enregistré à la base intégrée de la tranche (`ENREGISTRER=1`), versé avec elle, avec le
      commit de base inscrit dedans. **La revue indépendante le régénère à la base de fusion et le compare (`cmp`)**
      (C-8). Un écart refuse la tranche ;
    - **après** : égalité, sauf les cellules listées par la tranche, qui doivent prendre la valeur listée. Une cellule
      changée hors liste, une cellule listée inchangée, ou une capacité absente de l'instantané et non listée, fait
      échouer l'essai ;
    - cellules listées par T1a : `projects.list` (check et aperçu) pour les comptes concernés ; `history.list()`
      (aperçu de l'espace, poste à copie : Tia, Lou) ; `projects.partialView` (capacité nouvelle).
  - `acces-vue-partielle-sync` (harnais de `sync-realign.test.ts`, point réel) : Ocap et Carla, titulaires sur poste à
    copie, deux synchronisations : aucun `sync.scope_changed`, `sync.realigned` ni `access_denial` au second cycle ;
    Tia et Carla, poste à lignes réelles avec partage, restriction : aucun `access_denial` ; même poste sans signal du
    point : aucun `access_denial` ; perte réelle : un réalignement. Rouge si T1a est intégré sans CS-1 [V : S7,
    S9-Carla, S10-Carla sous simulation].
  - `acces-vue-partielle-charge` : 20 projets × 100 éléments ; compteurs et durées ; seuils [P] : chemins ordinaires
    ≤ 1,2 × la base ; listes et aperçu ≤ 300 ms.
  - **Essais existants qui changent**, liste complète [V : simulation, 77 fichiers] : `acces-copies.test.ts` l. 81,
    115 (« le réel prime » renforcé : nom réel servi), 154 (`[]` au lieu de `FORBIDDEN`) ; tout autre est un défaut.
  - Rejoués : `access*`, `acces-*` (dont `acces-canaux-reunion` s'il est intégré), `copies-*`, `projects*`, `sync-*`
    d'intégration ; e2e `access-*`, `copie-partielle`, `uc08-copie-regle`.
- **Terminé quand** : ces essais sont verts sur l'assemblage, CS-1 compris ; revue de sécurité faite ;
  `copie-partielle.spec.ts` et `uc08-copie-regle.spec.ts` verts sans modification.
- **Dépendances.** T0 ; correctif de CS-1 (C-7) ; `fuites-preparation-divergences` intégré (dernier tour) ; M1-e corrigé
  (C-6) ; C-1, C-2, C-3. Pas de dépendance à `fuites-historique` : T1a n'ouvre ni l'historique ni les réunions.

### T1b : écrans de la vue partielle, et abstention sans trace (après T0 et T1a)

- **UC.** UC-08 (M2).
- **Fichiers** (écrans, U, C-3) : `ProjectPage.tsx`, `ProjectsPage.tsx`, `ProjectHistory.tsx`, `my-work/data.ts`,
  `WorkspaceLayout.tsx`, `AllMeetingsPage.tsx` (l. 48 seulement), nouveaux `projects/partial-view.tsx` et
  `projects/project-list-read.ts` ; essais nouveaux `tests/unit-web/ux-vue-partielle.test.ts`,
  `tests/e2e/uc08-vue-partielle.spec.ts`.
- **Contrats.** Aucun nouveau.
- **Comportement.**
  - `project-list-read.ts` : un seul chemin pour `projects.list` dans le parcours principal ; abstention seulement si
    l'aperçu de l'espace dit `denied`.
  - Page du projet (REP-2200) : `data-partial="rules"`, bandeau « Vue partielle : … Lecture seule. », onglets vues de la
    méthode, « Fiche projet » réduite, « Historique » ; aucun bouton d'écriture (sous réserve de D-UC08-2) ; lecture
    par `projects.partialView` quand `projects.get` n'est pas acquis et `projects.partialView` l'est.
  - « Historique » (`ProjectHistory.tsx` l. 26) : `history.list({ projectId })` passe par `callIfAllowed(…, projectId)`.
    Abstention : « L'historique de ce projet n'est pas disponible pour votre compte. » Aucun appel, aucun refus inscrit.
  - Fiche d'une réunion lisible : `ItemEditor.tsx` garde ses deux abstentions (historique l. 108, participants de la
    tenue l. 526). Le détail de la réunion n'est pas lu (§2.8).
  - Liste vide, cartes, « Mon travail » : comme en v4.
- **Essais.**
  - e2e : Tia voit ses actions, pas la décision ; Carla les siennes, pas celles de Dan ; Kanban et calendrier
    cohérents ; « Mon travail » ; Mia : la réunion est listée, l'action créée ne l'est pas ; onglet « Historique » : la
    note ; Doc : le document, ni la fiche ni A-1 ; **aucun `access_denial`** pour Tia, Oto, Carla, Gil, Mia, Doc ;
    relance. Ce cas échoue si `ProjectHistory` appelle encore directement (refus inscrit) ou si l'aperçu par projet dit
    `granted` avant T1c.
  - **Ce que cet e2e ne prouve pas** : la protection des contenus de la réunion. L'écran s'abstient ; il ne lit pas le
    détail. La protection est contrôlée au noyau par `acces-canaux-reunion` (§3.4), qui appelle chaque méthode de la
    réunion directement.
  - unit-web : règle d'abstention (`denied` seulement ; capacité absente : appel) ; « Historique » : appel si `yes`,
    note sinon.
  - Rejoués : `uc08-copie-regle`, `copie-partielle`, `ux-copie-partielle`, `ux-mon-travail-copie`,
    `ux-changement-compte`, `ux-six-familles`, `ux-droits-sans-trace`, `ui-plural-unique`,
    `tests/unit-web/history-libelles.test.ts`, `tests/e2e/history-amont.spec.ts`.
- **Terminé quand** : ces essais sont verts sur l'assemblage.
- **Dépendances.** T0 (mêmes fichiers), T1a ; D-UC08-2 pour les boutons ; en série avec T1g-e (`AllMeetingsPage.tsx`).

### T1c : historique du projet dans la vue partielle (noyau ; après `fuites-historique` et T1b)

- **UC.** UC-08 (M2), UC-37 (historique) ; R-21.
- **Fichiers** (COORD [H], C-3) : `src/backend/modules/access/service.ts` (`check`, `effective`),
  `src/backend/modules/access/partial-read.ts` (`history.list` ajouté à `PARTIAL_READ_METHODS`, cible projet
  seulement) ; essai nouveau `tests/e2e/uc08-vue-partielle-historique.spec.ts` ; essais étendus `acces-apercu-garde`,
  `acces-sens-inchange`, **`acces-canaux-reunion`** (canal `history.list({ projectId })` ajouté). **Aucun écran
  modifié** : `ProjectHistory.tsx` passe déjà par l'aperçu (T1b).
- **Contrats.** Aucun.
- **Comportement.** `history.list({ projectId })` accordé pour un projet de la liste du compte ; résultat filtré par
  `filterHistoryEvents` **corrigé par `fuites-historique`**. Aperçu par projet : `granted` par la même fonction. Aperçu
  de l'espace : inchangé (`partial`) ; menu inchangé (§2.2).
- **Lecteurs de l'aperçu touchés** (§1.4) : `ItemEditor.tsx` l. 108 (appelle désormais `history.list({ entityId })`
  pour un élément d'un projet listé), `CockpitView.tsx` l. 264 (absent de la vue partielle), `ProjectHistory.tsx`
  (T1b). `copy.tsx` l. 131 et `menu/rights.ts` : décision inchangée.
- **Essais.**
  - `acces-canaux-reunion`, canal `history.list({ projectId })` : Mia, Doc, Tia, Carla, poste détenteur ; mêmes cases
    que les lignes B4 et F1 du §3.4 ; événements d'objets illisibles absents ; administrateur et lecteur entier : mêmes
    événements (`toEqual`). **Rouge à la tête** (refus) et **rouge si T1c passe avant `fuites-historique`** [V : H1
    simulé, cinq événements avec les secrets].
  - e2e : Mia et Doc, vue partielle : onglet « Historique » rempli, aucun texte « SECRETE- » ; fiche de la réunion :
    historique rempli (`ItemEditor` appelle), sans titre secret ; aucun `access_denial` ; relance. Ici l'écran appelle :
    cet e2e contrôle bien l'affichage d'une donnée filtrée.
  - `acces-apercu-garde` : `history.list({ projectId })` par projet, mêmes comptes. `acces-sens-inchange` : cellules
    listées `history.list` (cible projet) pour les comptes listés.
  - Rejoués : `acces-vue-partielle`, `uc08-vue-partielle`, `audit.test.ts` (UC37), `ux-droits-sans-trace`.
- **Terminé quand** : ces essais sont verts sur l'assemblage et la revue indépendante est faite.
- **Dépendances.** T1a, T1b ; **`fuites-historique` intégré** (C-6) ; en série avec T1g-n sur `access/service.ts`. Si la
  coordination ne retient pas l'état provisoire (a) de D-UC08-8 (C-6), T1c attend la réponse du propriétaire.

### T1g-n : invité sur le poste qui détient le projet, noyau (après C-5 et `fuites-invite-produits`)

- **UC.** UC-08 (M7), UC-30 ; R-48 [D] ; 10A [D].
- **Conception recommandée** (C-5 (a1)) : deux lectures nouvelles **marquées `derived`**, accordées seulement par la
  permission dérivée « invité ». `meetings.listInvited` et `meetings.getGuestCopy` restent inchangés.
- **Fichiers** (COORD [H], C-3) :
  - contrats : `src/core/contracts/api/meetings.ts` ; `src/core/contracts/api/access.ts` (statut `derived` ; champ
    `derived?: CapabilityEntry[]` d'`access.catalog`) ; `src/backend/modules/types.ts` (`MeetingGuestPorts.
    meetingsOfGuest`, additif) ;
  - catalogue : `src/core/access/catalog.ts` (précision `derived: 'guest'`, `buildRules` rend `derived`) ;
  - décision : `src/core/access/decision.ts` (`selectorCovers` : une règle `derived` n'est couverte par aucun
    sélecteur ; texte d'explication) ;
  - accès : `src/backend/modules/access/reach.ts` (`meetings.guestView` dans `GUEST_READ_METHODS` ; fonction pure
    `guestListGranted()`), `src/backend/modules/access/service.ts` (`check`, `effective`, `filterResult`,
    `validatePermissions` ; **méthode exportée `guestProducedFor(doc, accountId, projectId)`**, même règle que
    `guestProducedFiltered` du point), `src/backend/modules/access/index.ts` (`access.catalog` : `derived` hors de
    `capabilities`) ;
  - module : `src/backend/modules/meetings/service.ts` (`listGuestViews`, `guestView`), `meetings/index.ts`,
    `meetings/guests.ts` (`meetingsOfGuest`) ;
  - essais nouveaux : `tests/integration/meetings-invite-poste-detenteur.test.ts`, `tests/unit/access-derivees.test.ts` ;
  - essais adaptés : `tests/unit/access.test.ts` l. 52 (ajout de `derived`, plafond `derived` = 2 avec son motif) ;
    `tests/qualite/droits-balayage.spec.ts` l. 84 et 114 (balayage étendu à `access.catalog().derived`) ;
    `acces-canaux-reunion` (deux clés `meetings.*` nouvelles à classer, §3.4 ligne G1).
  - `authority.ts` n'est pas modifié (`sync-finance-portefeuille` en cours) ; la règle 10A du point y reste ; l'essai
    d'égalité ci-dessous tient les deux ensemble. Fusion en une seule fonction : après T6 [P].
- **Règle de décision et d'aperçu** (une seule fonction pure, appelée par `check()` et `effective()`) :
  - `meetings.listGuestViews` : accordée à un compte **actif** que `meetingsOfGuest` nomme pour **au moins une**
    réunion réelle non supprimée du poste ; refusée sinon ;
  - `meetings.guestView({ meetingId })` : accordée si `guestsOf(meetingId)` nomme le compte actif ; à l'espace :
    `partial` si le compte est invité quelque part, `denied` sinon ;
  - mode individuel : `granted` pour les deux (`tests/integration/access.test.ts` l. 48).
- **Effet de la marque, par consommateur** : `decide()` refuse toujours une règle `derived` ; délégation et « détient une
  lecture » : non concernés, par `selectorCovers` ; `validatePermissions` refuse un rôle qui en nomme une ; éditeur des
  rôles : ne les voit pas ; **balayage des droits : les essaie** ; plafond `always` inchangé (61).
- **Comportement.**
  - `listGuestViews({ from?, to?, limit? })` → `GuestMeetingSummary[]` : réunions réelles non supprimées où le compte
    est participant relié ; `filterResult` ne garde que celles où `items.get` ordinaire lui est refusé
    (REP-20261008-1700-K-L3 point 3).
  - `guestView({ meetingId })` → `guestDocument(meetingId)` (Q-3, Q-7, Q-14, Q-15, Q-21 (b)), **puis la règle 10A** :
    pour un invité de portée `partial`, la liste `produced` ne garde que les éléments qu'il lit ; compte rendu tel quel ;
    portée incalculable : ni liste ni compte rendu.
- **Essais.**
  - intégration `meetings-invite-poste-detenteur` :
    - Gil (invité, aucun rôle) : la liste rend « Copil », le document est égal à `guestDocument`, aucun refus ; aperçu :
      `listGuestViews` `granted`, `guestView` `partial` ;
    - **Bea (type « action ») et Cara (« @moi »)** : `produced` réduit comme au point ; compte rendu présent ;
      **égalité** du document de `guestView` sur le poste détenteur et de la copie reçue par leur poste (point réel,
      `computedAt` mis à part) [rouge si 10A n'est pas appliqué : V, C1 et P1] ;
    - Ève (non invitée) : aperçu `denied` pour les deux, `counts.granted` = 0 ; appel direct : `FORBIDDEN`, inscrit ;
    - Ada (lectrice, invitée aussi) : liste vide ; compte désactivé : refusé ; retrait de l'invitation : la réunion
      disparaît, l'aperçu passe à `denied` ; rôle « toutes les capacités » : n'ouvre pas `guestView` hors invitation ;
      mode individuel : `granted`.
  - unitaire `access-derivees` : `selectorCovers` (`all`, `nature: read`, `group: meetings`) ; délégation ;
    `validatePermissions` ; `projectReach` inchangé ; `access.catalog` ; plafonds.
  - Gardés verts sans modification, capables d'échouer [V : simulation] : `tests/integration/access.test.ts` l. 48 et
    l. 146 ; `tests/qualite/droits-propagations.spec.ts` l. 49.
  - `droits-balayage.spec.ts` étendu : Bob, sans rôle ni invitation, refusé sur les deux lectures.
  - `acces-sens-inchange` : cellules listées = les deux capacités nouvelles, valeur par compte et par cible ; aucune
    cellule existante ne change.
  - `acces-canaux-reunion` : canal « document de l'invité, poste détenteur » ajouté (ligne H1 du §3.4).
  - Rejoués : `meetings-guests`, `meetings-copies`, `collaboration-l7-preuve`, `access-delegation`,
    `tests/unit/sync-portees.test.ts`, `access-ui-precisions`, `access-review-r1`, `access-precisions-m` ; e2e
    `access-consequences-reach`.
- **Terminé quand** : ces essais sont verts sur l'assemblage et la revue indépendante est faite.
- **Dépendances.** C-5 ; C-3 ; `fuites-preparation-divergences` intégré ; **`fuites-invite-produits` intégré** (C-10) ;
  en série avec T1a, T1c et T2a (`access/service.ts`, `catalog.ts`).

### T1g-e : invité sur le poste qui détient le projet, écrans (après T1g-n)

- **UC.** UC-08 (M7), UC-30.
- **Fichiers** (U, CH-48) : `meetings/AllMeetingsPage.tsx` (section « Réunions où je suis invité »),
  `meetings/GuestCopyPanel.tsx` ; essais nouveaux `tests/e2e/uc08-invite-poste-detenteur.spec.ts`,
  `tests/unit-web/ux-invite-poste-detenteur.test.ts`.
- **Comportement.** La section fusionne les copies reçues (`listInvited`) et les réunions réelles (`listGuestViews` par
  `callIfAllowed`). Ouvrir une réunion réelle : `meetings.guestView`. Bandeau [P] : « Vous êtes invité à cette réunion :
  lecture seule, le projet ne vous est pas ouvert. »
- **Essais.** e2e : Gil, poste détenteur : « Copil » listée, ouverte en lecture seule, aucun `access_denial` ; Cara :
  la liste des éléments créés est vide, le compte rendu est affiché ; ouvrir un élément créé qu'elle ne lit pas n'est
  pas proposé ; Ève : section vide expliquée, aucun appel, aucun `access_denial` ; relance. unit-web : fusion sans
  doublon.
- **Terminé quand** : ces essais sont verts sur l'assemblage.
- **Dépendances.** T1g-n ; T0 et T1b (même `AllMeetingsPage.tsx`, en série).

### T2a : droits par objet et par type lus par le noyau (seulement si une décision les utilise)

- **Utile seulement si** D-UC08-2 (b), D-UC08-3 (b) ou (c), ou D-UC08-6 (A) est choisie.
- **Fichiers.** `api/access.ts`, `catalog.ts`, `access/service.ts`, `access/index.ts` ; essai
  `tests/integration/acces-droits-objet.test.ts`.
- **Contrats.** `access.myItemRights({ itemIds })` (500 au plus) → `{ known: false }` ou `{ known: true, update,
  transition, delete }` ; `access.myTypeRights({ projectId, typeKeys })` → `all`, `some` ou `none`. « Toujours
  permises ». Plafond `always` de 61 à 63, motif écrit (`tests/unit/access.test.ts` l. 80-108).
- **Essais.** Égalité avec `decide()` ; objet absent et illisible indiscernables ; rien au Journal ; compte désactivé.
- **Dépendances.** Une décision du propriétaire ; en série après T1a, T1c et T1g-n ; C-3.

### T2b : modifications impossibles annoncées (après D-UC08-3 (b) ou (c))

- **Fichiers** (écrans) : `ItemEditor.tsx`, `ProjectPage.tsx` (création), vues qui créent ; nouveau `item-rights.ts` ;
  essais `ux-modification-annoncee`, `uc08-modification`.
- **Essais.** Obi, Dana (valideur), Carla `@moi`, changement reçu, relance ; rejoués `ux-saisie-fiable`,
  `ux-garde-sortie`, `ux-droits-sans-trace`, `ux-fiche-statut`, `ux-comprendre-les-champs`.
- **Dépendances.** D-UC08-3 (b) ou (c), T2a, T1b.

### T2c : écritures dans la vue partielle (seulement si D-UC08-2 (b))

- **Fichiers.** `partial-view.tsx`, `ProjectPage.tsx`, `ItemEditor.tsx`. **Essais.** Carla modifie sa priorité ; Dan
  en lecture seule ; aucun refus ; relance. **Dépendances.** D-UC08-2 (b), T1b, T2a.

### T3 : onglets de vue déduits des types lisibles (seulement si D-UC08-6 (A))

- **Fichiers** : `projectNavAdapter.ts`, `ProjectPage.tsx` ; essais `uc08-vues-derivees` (unit-web et e2e).
  **Dépendances.** D-UC08-6 (A), T2a, T1b.

### T4, T5, T6

- **T4** (D-UC08-5 (B)) : contrat `access` (`fields`), garde de chaque chemin d'écriture, protocole (`x-pos-caps`),
  écran des rôles. Non chiffré (XL).
- **T5** (D-UC08-5 (C)/(D), non recommandée) : projection de chaque lecture ; ADR de K d'abord. Non chiffré (XXL).
- **T6** (D-UC08-6 (B)/(B')) : capacité « voir la vue » (B') ou propriété de vue dans la méthode (B).

### T7 : préparation du compte rendu limitée (seulement si D-UC08-7, question 2, (R2) ou (R3))

- **Fichiers** (COORD [H], C-3) : `src/backend/modules/meetings/service.ts` (`generateMinutes` seulement) ; essai étendu
  `acces-canaux-reunion` (ligne D1 du §3.4) ; texte du refus soumis à `TON.md`.
- **Comportement.** (R2) : refus expliqué si un élément repris n'est pas lisible par le compte (décision par
  `checkServiceWrite` sur `items.get`, comme le troisième tour des fuites dans `documents/service.ts`) ;
  `saveMinutesDraft` et `publishMinutes` inchangés. (R3) : les éléments illisibles sont retirés de `resultItems`
  (`buildMinutes` écrit alors le titre et les champs proposés, sans référence).
- **Terminé quand** : la ligne D1 (cases changées dans un commit de l'essai seul) est verte sur l'assemblage, et
  `meetings*.test.ts` rejoués verts.
- **Dépendances.** La réponse du propriétaire ; après `fuites-historique` (même essai partagé, un responsable à la fois).

### 3.1 Fichiers par tranche et chevauchements (vérifiés par les imports, les essais et les arbres en cours)

| Fichier | T0 | T1a | T1b | T1c | T1g-n | T1g-e | T2a | T2b/T2c | T3 | T7 | Autre chantier (à `c502f493`) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `access/service.ts` | | ✔ | | ✔ | ✔ | | ✔ | | | | `fuites-preparation-divergences` (3e tour en relecture, 4e en cours) ; puis `fuites-historique`, `fuites-invite-produits` (proposés) |
| `access/citations.ts` (nouveau) | | | | | | | | | | | `fuites-historique` (proposé) |
| `access/partial-read.ts` (nouveau) | | ✔ | | ✔ | | | | | | | — |
| `access/reach.ts` | | | | | ✔ | | | | | | `fuites-invite-produits` (proposé), avant T1g-n |
| `access/index.ts` | | | | | ✔ | | ✔ | | | | — |
| `core/access/catalog.ts` | | ✔ | | | ✔ | | ✔ | | | | — |
| `core/access/decision.ts` | | | | | ✔ | | | | | | — |
| `contracts/api/core.ts`, `entities.ts` | | ✔ | | | | | | | | | — |
| `contracts/api/meetings.ts` | | | | | ✔ | | | | | | — |
| `contracts/api/access.ts` | | | | | ✔ | | ✔ | | | | — |
| `modules/types.ts` | | | | | ✔ | | | | | | `fuites-invite-produits` (proposé, `guestRelation`), avant T1g-n |
| `modules/core/handlers.ts`, `projects.ts` | | ✔ | | | | | | | | | — |
| `meetings/service.ts` | | | | | ✔ | | | | | ✔ | 3e tour des fuites (`addAgendaPoint` seulement) ; T1g-n et T7 après lui, l'un après l'autre |
| `meetings/index.ts` | | | | | ✔ | | | | | | — |
| `meetings/guests.ts` | | | | | ✔ | | | | | | `fuites-invite-produits` (proposé), avant T1g-n |
| `sync/service.ts`, `authority.ts` | | | | | | | | | | | T6 (3e tour, 4e en cours) ; correctif CS-1 après lui |
| `sync/realign.ts`, `sync/station.ts` | | | | | | | | | | | `realign-magasin-sauvegardes` (en cours) |
| `ProjectPage.tsx` | ✔ | | ✔ | | | | | ✔ | ✔ | | — |
| `ProjectsPage.tsx` | ✔ | | ✔ | | | | | | | | — |
| `MyWorkPage.tsx` | ✔ | | | | | | | | | | — |
| `my-work/data.ts`, `WorkspaceLayout.tsx`, `ProjectHistory.tsx` | | | ✔ | | | | | | | | — |
| `AllMeetingsPage.tsx` | ✔ | | ✔ | | | ✔ | | | | | — |
| `GuestCopyPanel.tsx` | | | | | | ✔ | | | | | — |
| `ItemEditor.tsx`, `views/*` | | | | (décision lue) | | | | ✔ | | | — |
| `tests/integration/acces-canaux-reunion.test.ts` (nouveau) | | rejoué | | **étendu** | **étendu** | | | | | **étendu** | créé par `fuites-historique`, étendu par `fuites-invite-produits` |
| `tests/unit/acces-citations.test.ts` (nouveau) | | | | | | | | | | | `fuites-historique` |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | | | | | | | | | | | 3e et 4e tours ; essai « invité relié » à revoir par `fuites-invite-produits` (C-10) |
| `tests/integration/acces-copies.test.ts` | | ✔ | | | | | | | | | — |
| `tests/integration/acces-resume-projet-partiel.test.ts` | | ✔ | | | | | | | | | — |
| `tests/unit/access.test.ts` | | rejoué | | | **adapté (l. 52)** | | ✔ (plafond) | | | | — |
| `tests/integration/access.test.ts` | | rejoué | | | rejoué, inchangé | | | | | | — |
| `tests/qualite/droits-balayage.spec.ts` | | rejoué | | | **adapté (l. 84, 114)** | | rejoué | | | | — |
| `tests/qualite/droits-propagations.spec.ts` | | | | | rejoué, inchangé | | | | | | — |
| `tests/e2e/copie-partielle.spec.ts` | rejoué | rejoué | rejoué | | | | | | | | — |

**Disjoints réellement** [V par la table et les imports] :

- T0 avec T1a, T1c, T1g-n, T2a et T7 (écrans contre noyau).
- T0 avec tous les chantiers en cours.
- T1c avec tous les écrans ; T1g-n avec tous les écrans.
- **Pas disjoints**, en série : T0, T1b, T1g-e (`AllMeetingsPage.tsx`) ; T1a, T1c, T1g-n, T2a, `fuites-historique`,
  `fuites-invite-produits` (`access/service.ts`) ; T1a, T1c (`partial-read.ts`) ; T1a, T1g-n, T2a (`catalog.ts`) ;
  T1g-n, T2a (`api/access.ts`, `access/index.ts`) ; `fuites-invite-produits`, T1g-n (`reach.ts`, `types.ts`,
  `guests.ts`) ; T1g-n, T7 et le dernier tour des fuites (`meetings/service.ts`) ; T0, T1b, T2b, T2c, T3
  (`ProjectPage.tsx`) ; `fuites-historique`, `fuites-invite-produits`, T1c, T1g-n, T7 (`acces-canaux-reunion`, un
  responsable à la fois, C-8).

Aucune tranche ne modifie `permissions.ts`, `sync/**`, `authority.ts` ni `delegation.ts`. **T1a change une entrée lue
par `sync/service.ts`** (CS-1 avant T1a). **T1c change une entrée lue par `ItemEditor.tsx` et `CockpitView.tsx`**
(`fuites-historique` avant T1c).

### 3.2 Ordre exact

1. **Moment A de la coordination** : C-1 à C-11 (§4.3) ; une ligne de registre par fonction nouvelle
   (`UC08.lecture-limitee` T0, `UC08.vue-partielle` T1a/T1b, `UC08.vue-partielle-historique` T1c,
   `UC30.invite-poste-detenteur` T1g-n/T1g-e, `UC08.droits-objet` T2a, `UC08.ecritures-annoncees` T2b/T2c,
   `UC08.vues-derivees` T3) ; inscription de `fuites-historique` (avec les **huit méthodes de réunion** dont il change le filtre et
   l'historique) et de `fuites-invite-produits` ; décision sur le conflit de C-10 **avant l'intégration du dernier tour
   des fuites**.
2. **Tout de suite** : T0.
3. **En parallèle, hors de cette fiche** :
   - `fuites-preparation-divergences` termine ses tours et s'intègre ; **puis `fuites-historique`** ; **puis
     `fuites-invite-produits`** (même `access/service.ts`, un à la fois ; l'ordre de ces deux peut s'inverser) ;
   - `sync-finance-portefeuille` termine ses tours et s'intègre, puis **le correctif de CS-1** ;
   - `realign-magasin-sauvegardes` (CS-2) suit l'ordre de `sync-documents` sur `realign.ts` ; aucune tranche de cette
     fiche n'en dépend ;
   - la correction de M1-e (`sync/copies.ts`).
4. **T1a**, quand T0, le dernier tour des fuites, CS-1 et M1-e sont intégrés.
5. **T1b**, après T0 et T1a.
6. **T1c**, après T1b et `fuites-historique`. **T1g-n**, après T1a, C-5 et `fuites-invite-produits`. T1c et T1g-n
   passent l'un après l'autre (`access/service.ts`), dans l'ordre où ils sont prêts.
7. **T1g-e**, après T1g-n et T1b.
8. **Après les décisions du propriétaire** : T2a dès la première réponse qui l'utilise ; puis T2b, T2c, T3, T4 à T6 ;
   T7 si D-UC08-7 (question 2) reçoit (R2) ou (R3). Une réponse à D-UC08-7 (question 1) ou D-UC08-8 autre que (a)
   change la règle de `fuites-historique` (§2.3) ; (d) de la question 1 demande une tranche de plus, à chiffrer alors.

**Aucune tranche intégrée seule ne rouvre un défaut** [P, vérifié tranche par tranche] :

- T0 seul : aucun appel changé.
- T1a seul : impossible sans T0 (chargement sans fin des « @moi ») et sans CS-1 (S7, S10-Carla) ; n'ouvre ni
  l'historique ni `meetings.*` à un compte nouveau ; Mia avait déjà `meetings.get`.
- T1b : consomme T1a ; « Historique » et le détail de la réunion s'abstiennent.
- T1c seul : impossible sans `fuites-historique` : `acces-canaux-reunion` est rouge sinon [V : H1 simulé].
- T1g-n seul : impossible sans `fuites-invite-produits` (essai d'égalité et matrice) ; aucun écran ne l'appelle.
- T1g-e : consomme T1g-n.
- T7 : réduit ce que reçoit le rédacteur ; n'ouvre rien.
- `fuites-historique` seul : réduit, n'ouvre rien ; ne vaut au point qu'avec un point mis à jour (§2.5).
- `fuites-invite-produits` seul : réduit ; passe après le dernier tour des fuites, dont il change un essai (C-10).

### 3.3 Tranches qui ne dépendent d'aucune décision ouverte

- **T0** : aucune décision du propriétaire, aucun choix de coordination ouvert, aucun correctif d'une autre zone.

Pour mémoire, sans décision du propriétaire mais après des choix de coordination ou des correctifs d'autres zones :

- **T1a, T1b** : C-1, C-2, C-3, C-6 (M1-e), C-7 (CS-1).
- **T1c** : en plus, C-6 (`fuites-historique` intégré, état provisoire (a) de D-UC08-8 retenu). Sinon, T1c attend
  D-UC08-8.
- **T1g-n, T1g-e** : C-5, C-10. Si la coordination choisit C-5 (c), elles ne sont pas construites.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

- **Fichiers** : `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts`, créés par
  `fuites-historique` (COORD), étendus par `fuites-invite-produits`, T1c, T1g-n et T7, rejoués par T1a. Un seul
  responsable à la fois (C-8).
- **Méthode** de test : un type de réunion « Copil » avec toutes les sections (participants, ordre du jour, faits,
  validées, en attente, rejetées, incertains) et un point par défaut ; un second type « Point » (aller-retour de
  `setMeetingType`).
- **Secrets** (repris des sondes C1 et C2) : AGENDA (action reprise à l'ordre du jour, avec des notes ; aussi le
  titre visé de la modification en attente) ; AUTRE (seconde action reprise, marquée incertaine) ; CIBLE (action
  modifiée par une proposition acceptée, titre inchangé) ; NOUVEAU (valeur proposée et appliquée) ; VOISINE (action
  voisine, alertes) ; PRODUITE et CHAMP (action créée) ; DECISION (titre proposé) et MODIFIEE (titre retenu) de la
  décision créée ; APRES (titre de l'action créée changé après la première version) ; ATTENTE (création en attente) ;
  REJ (création rejetée) ; MAJ (nouveau titre proposé pour AGENDA, en attente) ; DEFAUT (point par défaut du type). Les
  textes propres aux comptes essayés (propositions de Rémi, notes) ne portent aucun marqueur.
- **Comptes** : Mia (lit le type « réunion »), Rémi (lit et écrit ce type), Bea (invitée, lit les actions), Cara
  (invitée, « @moi »), Gil (invité sans droit), Noor (lit tout le projet), administrateur, mode individuel.

**Séquence** (ordre imposé ; chaque relevé nomme son étape) :

1. **Préparation, mode individuel** : méthode ; actions AGENDA, AUTRE, CIBLE, VOISINE ; réunion « Copil » (point par
   défaut DEFAUT) ; points repris AGENDA (notes) et AUTRE (incertain) ; PRODUITE/CHAMP acceptée ; DECISION acceptée
   sous le titre MODIFIEE ; ATTENTE en attente ; REJ rejetée ; modification MAJ de AGENDA rattachée par
   `proposals.create`, en attente ; modification de CIBLE (NOUVEAU) rattachée et acceptée ; compte rendu préparé et
   publié (version 1) ; puis l'action créée renommée APRES.
2. **Équipe** : mode équipe, comptes, rôles ; Bea, Cara et Gil invités.
3. **Relevé A, avant toute écriture des comptes** : synchronisation des postes de Bea, Cara et Mia (point réel) ; copies
   de Bea et Cara ; base entière et `sync.remoteHistory` du poste de Mia ; `GET /v1/history` pour Mia.
4. **Relevé B, poste détenteur, lectures** : Mia (`meetings.get`, `preparation`, `checkProposal`, `history.list`,
   `items.get`) ; Bea, Cara, Gil (`items.get` des éléments créés) ; Noor, administrateur, mode individuel.
5. **Changement de l'élément visé** : l'administrateur modifie AGENDA (priorité). Mia relit `meetings.get` (ligne B7).
6. **Relevé C, Rémi, écritures, dans cet ordre** : `updateNotes` ; `setMeetingType` (Point puis Copil) ;
   `addAgendaPoint` (CIBLE, puis un titre libre) ; `updateAgendaPoint` (notes, puis incertain) du point AGENDA ;
   `moveAgendaPoint` ; `addParticipant`, `updateParticipant`, `removeParticipant` ; `createProposal`, `checkProposal` ;
   `acceptProposal` et `rejectProposal` (ATTENTE) ; `items.get`, `items.update`, `items.availableTransitions` de la
   réunion ; `recordings.meeting`, `recordings.list`, `recordings.captures` ; `history.list`.
7. **Relevé D, Rémi prépare** : `generateMinutes`, `saveMinutesDraft`, `publishMinutes` (version 2).
8. **Relevé E, après la préparation** : Mia (`meetings.get`) ; nouvelle synchronisation, copies de Bea et Cara ;
   document de l'invité au point.
9. **Relevé F, retraits** : Rémi retire le point AUTRE, le point par défaut et le point libre ; Mia et Rémi relisent
   l'historique (poste et point).
10. **Relevé G, inventaire** : toute clé `meetings.*` de `ACCESS_RULES` figure dans la table de classement de l'essai.

**Matrice attendue, état provisoire du §2.3** (« présents » : exigés ; « absents » : exigés absents) :

| Ligne | Compte, canal | Présents exigés | Absents exigés | Rouge à la tête [V] | Rouge avec le 3e tour [V] |
|---|---|---|---|---|---|
| A1 | Bea, Cara : copie, compte rendu (version 1, brouillon) | AGENDA, AUTRE, CIBLE, NOUVEAU, PRODUITE, CHAMP, MODIFIEE, ATTENTE, MAJ, REJ, DEFAUT | APRES, DECISION, VOISINE | non (garde : filtre qui retire trop) | non |
| A2 | Bea, Cara : copie, liste des points | DEFAUT ; « Point n — élément du projet » | AGENDA, AUTRE | non [P1] | non |
| A3 | Bea : copie, `produced` ; Cara : copie, `produced` | Bea : CHAMP, APRES ; Cara : liste vide | Bea : MODIFIEE | non [P1] | non |
| A4 | Mia : base locale entière de son poste | — | tous | non [P1] (garde) | non |
| A5 | Mia : `sync.remoteHistory`, `GET /v1/history` | REJ | AGENDA, AUTRE, PRODUITE, CHAMP, MODIFIEE, VOISINE | **oui** [P1 : AGENDA, PRODUITE, MODIFIEE] | **oui** [P1 `t3`] |
| B1 | Mia : `meetings.get` hors compte rendu | ATTENTE, REJ, DEFAUT ; intitulés neutres | AGENDA, AUTRE, CIBLE, NOUVEAU, VOISINE, PRODUITE, CHAMP, DECISION, MODIFIEE, APRES, MAJ ; `itemId` des points repris, `resultItemId`, `targetItemId`, `baseRev`, `expected` non nuls | **oui** [C2 : 13 secrets] | **oui** [C2 : AGENDA, AUTRE, CIBLE, NOUVEAU, PRODUITE, CHAMP, DECISION, MAJ ; indices] |
| B2 | Mia : `meetings.get`, compte rendu (version 1) | comme A1 | APRES, DECISION, VOISINE | non (garde) | non |
| B3 | Mia : `preparation`, `checkProposal` | — | tous | **oui** [C2] | non |
| B4 | Mia : `history.list({ entityId })` (poste) | REJ | AGENDA, AUTRE, PRODUITE, MODIFIEE, CHAMP ; `itemId`, `itemRef`, `targetId`/`targetRef` illisibles | **oui** [C2, H1] | **oui** [C2, H1] |
| B5 | Bea, Cara, Gil : `items.get` des éléments créés (poste détenteur) | Gil : deux accordés ; Bea : action accordée | Cara : deux refusés ; Bea : décision refusée | **oui** [C1] | **oui** [C1] (`fuites-invite-produits`) |
| B6 | Noor, administrateur, mode individuel : chaque canal des relevés B à F | réponse égale à la base (`toEqual`) | — | non (garde) | non |
| B7 | Mia : `meetings.get` après le changement de AGENDA, proposition MAJ | `stale: false`, `baseRev: null` | `stale: true` ; `baseRev` non nul | **oui** [C2 : `stale` passe à vrai] | **oui** [C2] |
| C1 | Rémi : `meetings.get`, `updateNotes`, `setMeetingType` (×2) | comme B1 | comme B1 | **oui** [C2] | **oui** [C2] |
| C2 | Rémi : `addAgendaPoint` de CIBLE | refus `FORBIDDEN`, message sans secret | CIBLE | **oui** [C2 : titre rendu] | non [C2 : refusé] |
| C3 | Rémi : `addAgendaPoint` à titre libre | réponse de même forme que celle de l'administrateur | — | non | non |
| C4 | Rémi : `updateAgendaPoint` (notes, incertain) du point AGENDA | intitulé neutre, notes de Rémi, `uncertain` | AGENDA ; `itemId` non nul | **oui** [rv9, C2] | **oui** [rv9, C2] |
| C5 | Rémi : `moveAgendaPoint` | DEFAUT, titre libre, intitulés neutres | AGENDA, AUTRE ; `itemId` des points repris | **oui** [rv9, C2] | **oui** [rv9, C2] |
| C6 | Rémi : `createProposal`, `checkProposal` | — | VOISINE, AGENDA, AUTRE, CIBLE, APRES, ATTENTE | **oui** [C2] | non |
| C7 | Rémi : `acceptProposal`, `rejectProposal` | refus `FORBIDDEN` | — | non (garde) [rv9, C2, A1] | non |
| C8 | Rémi : participants, réunion (`items.*`), `recordings.*` | — | tous | non (garde) [C2] | non |
| C9 | Rémi : `history.list({ entityId })` | comme B4 | comme B4 | **oui** [C2] | **oui** [C2] |
| D1 | Rémi : `generateMinutes`, `saveMinutesDraft`, `publishMinutes` | AGENDA, AUTRE, CIBLE, NOUVEAU, CHAMP, MODIFIEE, **APRES**, ATTENTE, MAJ, REJ, DEFAUT | PRODUITE (titre remplacé par APRES), DECISION, VOISINE | non | non. **Cases qui figent l'état actuel du rédacteur** (question 2 de D-UC08-7, R1) : (R2) → refus exigé ; (R3) → APRES et la référence absents, PRODUITE présent |
| E1 | Mia : `meetings.get`, compte rendu (version 2) | comme D1 | comme D1 | non | non (limite i7) |
| E2 | Bea, Cara : copie après la nouvelle synchronisation, compte rendu | A1 et APRES | DECISION, VOISINE | non | non (10A) |
| E3 | Document de l'invité au point ; poste détenteur (T1g-n) | égal à la copie de Bea et de Cara, `computedAt` mis à part | — | — | — |
| F1 | Mia, Rémi : historique après les retraits (poste et point) | DEFAUT (point par défaut retiré), titre libre retiré, REJ | AUTRE (point repris retiré, dans `agenda_removed` et ses `agenda_updated` antérieurs), AGENDA | **oui** [C2 : `agenda_removed` porte AUTRE] | **oui** [C2] |
| F2 | Unitaire `acces-citations` : provenance sans `meetings.scheduled` ; sans `agenda_added` ; `agenda_added` à `itemId` lisible, illisible, nul | neutre ; rendu ; rendu ; neutre ; rendu | — | — | — |
| G1 | Inventaire des clés `meetings.*` | chaque clé classée | clé non classée | — | — |

Lignes ajoutées par les autres tranches : `history.list({ projectId })` (T1c, mêmes cases que B4 et F1) ;
`projects.list`, `projects.partialView` (T1a : aucun secret) ; `meetings.guestView` (T1g-n : ligne E3) ; `items.get`
des éléments créés pour Bea et Cara (`fuites-invite-produits` : ligne B5).

- **Ce qui le rend capable d'échouer** : rouge à la tête et avec le seul troisième tour sur les lignes marquées
  « oui » [V : C1, C2, rv9, H1, P1] ; rouge si un filtre retire le compte rendu, une proposition en attente, un titre de
  point par défaut ou un titre libre (lignes A1, A2, B1, B2, D1, E1, F1) ; rouge si une méthode de la réunion est
  ajoutée sans classement (G1) ; rouge si l'ordre de la séquence change (A1 et E2 diffèrent par APRES).
- **Si le propriétaire répond autrement**, seules les cases de la matrice changent, dans un commit de l'essai seul, puis
  la règle (§2.3).

## 4. Décisions

### 4.1 Décisions du propriétaire

**D-UC08-7 (réécrite). Ce qu'une réunion a créé ou modifié, pour une personne qui lit ou écrit la réunion sans lire ces
éléments.** Deux questions indépendantes : toute réponse à l'une se combine avec toute réponse à l'autre.

- **Faits** [V : sondes C1, C2 et P1, à `c502f493` et avec le correctif en cours] :
  - quatre endroits montrent un élément créé, ou un élément existant modifié, par la réunion :
    1. la liste des éléments créés, et l'élément issu d'une proposition acceptée ;
    2. les propositions examinées : titre et champs tels que proposés, et l'identifiant de l'élément créé ou modifié ;
    3. le compte rendu, brouillon et versions publiées : référence, type, titre et faits clés de chaque élément créé et
       de chaque élément existant modifié, tels qu'au moment où il est préparé ;
    4. l'historique de la réunion : « Proposition acceptée : A-3 « titre » », sur le poste qui détient le projet et,
       par le serveur de synchronisation, sur le poste de la personne ;
  - aujourd'hui, les quatre lui montrent tout ;
  - le correctif en cours retire (1). Il laisse (2) et (3), qu'il tient pour « le contenu de la réunion ». Il ne touche
    pas (4) ;
  - sur son propre poste, elle ne reçoit ni propositions ni compte rendu : seulement la réunion elle-même et
    l'historique (4) ;
  - **la préparation du compte rendu** relit l'état actuel de chaque élément créé ou modifié, quels que soient les
    droits de qui la lance. Elle reste possible tant que le projet est actif et que la réunion n'est pas annulée :
    après la tenue, et après une publication aussi. Qui écrit la réunion peut donc relire, à tout moment, le titre et
    les faits clés actuels de ces éléments, même s'il ne les lit pas. Le brouillon ainsi refait est ensuite remis à
    toute personne qui lit la réunion et à tout invité. Enregistrer ou publier ne relit rien ;
  - aucun écran ne lui montre (1) à (3) aujourd'hui ; l'onglet « Historique » d'une copie lui montre (4).
- **Ce que vous avez décidé pour l'invité**, mot pour mot :
  - Q-14 : « le compte rendu entier » ; supplément : « il voit aussi les décisions et actions créées par la réunion dans
    le projet ». La question demandait : « voit-il aussi les **propositions** et les **objets produits** par la
    réunion ? » ;
  - 10A : « règles de masquage appliquées à l'invité » ; puis : « on envoie le compte rendu ». Consigné : la règle de
    masquage ne vaut que pour la liste des éléments produits ; le compte rendu peut nommer un élément que cette règle
    masque ;
  - pour l'invité, aujourd'hui : (1) filtré par ses droits s'il lit une partie du projet ; (2) non remis ; (3) remis
    tel quel ; (4) non remis.
- **Rien n'est écrit** pour une personne qui lit la réunion par un rôle sans être invitée, ni pour une personne qui
  l'écrit.

**Question 1 : la personne qui lit la réunion.** Que voit-elle de ce que la réunion a créé ou modifié ?

- **(a) Comme l'invité qui lit une partie du projet.** (1) selon ses droits. (2) et (4) : un élément qu'elle ne lit pas
  apparaît comme « élément créé par la réunion, non visible pour votre compte », sans titre, champs ni référence. (3)
  tel quel. Limite : le compte rendu nomme ces éléments, dans l'état de sa dernière préparation, et la question 2 dit
  si un rédacteur peut le refaire.
- **(b) Ce qui est écrit en réunion appartient à la réunion.** (1) selon ses droits. (2), (3) et (4) tels quels. Elle
  lit le titre et les champs proposés, la référence et le titre retenus à l'acceptation. Elle ne lit pas l'état actuel
  d'un élément, sauf dans un compte rendu préparé après. C'est l'état du correctif en cours pour (1) à (3). Même limite
  que (a).
- **(c) Refus par défaut, compte rendu compris.** Comme (a) ; de plus, le compte rendu ne lui est remis que si elle lit
  tout le projet. Effet : un lecteur des seules réunions ne lit plus aucun compte rendu, alors qu'un invité partiel en
  reçoit un (10A). Combinée à la réponse (R1) de la question 2, un rédacteur qui ne lit pas tout le projet pourrait
  préparer un compte rendu qu'il ne lit pas.
- **(d) Comme l'invité sans droit (Q-14, supplément).** Les quatre endroits montrent tout ; elle peut ouvrir les
  éléments créés en lecture seule. Effet : revient sur le filtre (1) du correctif en cours ; elle en voit plus qu'un
  invité partiel (10A).
- **Recommandation** : **(a)**. C'est votre règle pour l'invité partiel, appliquée au public le plus proche. Elle garde
  le compte rendu, que vous avez voulu envoyer même à l'invité partiel. Choisissez (b) si, pour vous, ce qui est écrit
  pendant la réunion appartient à la réunion. La différence entre (a) et (b) est faible dès qu'un compte rendu est
  préparé après l'acceptation.

**Question 2 : la personne qui écrit la réunion et prépare le compte rendu.** Que lui montre la préparation, quand
elle ne lit pas tous les éléments repris ?

- **(R1) Comme aujourd'hui.** La préparation reprend l'état actuel de tous les éléments. Elle le lit dans la réponse et
  dans le brouillon, à tout moment ; le brouillon est ensuite remis à tous.
- **(R2) Préparation réservée à qui lit tous les éléments repris.** Sinon, refus expliqué. Elle peut encore modifier et
  publier le brouillon existant. Effet : un secrétaire qui ne lit que les réunions ne prépare plus seul ; une personne
  qui lit les éléments le fait. Le brouillon existant reste lisible (limite de la question 1).
- **(R3) Préparation permise, sans ce qu'elle ne lit pas.** Un élément qu'elle ne lit pas est écrit tel que proposé
  (titre et champs de la proposition, sans référence). Effet : le compte rendu dépend de qui le prépare. Un titre changé
  à l'acceptation (« modifiée avant validation ») est remplacé par le titre proposé : le compte rendu dit alors autre
  chose que la décision prise [V code : `minutes.ts` l. 92-95].
- **Recommandation** : **(R2)**. Elle suit votre règle « Refus par défaut pour un accès non accordé » (R-21), sans
  produire un compte rendu inexact comme (R3). Choisissez (R1) si un rédacteur de réunion doit pouvoir préparer seul le
  compte rendu, quels que soient ses droits sur les éléments.
- **Effet dans les essais** : la ligne D1 du §3.4 fige aujourd'hui (R1) (« SECRETE-APRES » présent pour Rémi). Elle est
  à revoir selon votre réponse.

- **Bloque** : aucune tranche de cette fiche. État provisoire proposé à la coordination : (a) pour la question 1, sur
  les quatre endroits (C-6) ; rien de changé pour la question 2. Votre réponse à la question 1 fixe la règle de
  `fuites-historique` ; (d) demande une tranche de plus. (R2) ou (R3) demandent T7.

**D-UC08-8 (élargie). Un élément existant cité par la réunion, que la personne ne lit pas.**

- **Question.** La personne lit la réunion, pas l'élément. Que voit-elle d'un point de l'ordre du jour repris de cet
  élément, ou d'une proposition de modifier cet élément ?
- **Faits** [V : C1, C2, P1] :
  - un point repris d'un élément prend par défaut le titre « A-1 — titre de l'élément ». Elle le lit dans la liste des
    points, dans la réponse quand elle ajoute, modifie ou déplace un point (si elle écrit la réunion), dans
    l'historique (« Point ajouté à l'ordre du jour : … »), et dans le compte rendu :
    - section « Ordre du jour » : tous les points ;
    - section « Faits » : chaque point qui a des notes et n'est pas incertain ;
    - section « Points incertains » : chaque point marqué incertain ;
    - le type de réunion par défaut (méthode sans configuration) n'a pas de section « Ordre du jour », mais a « Faits et
      échanges » et « Points incertains » : le titre y figure dès que le point a des notes ou est incertain ;
  - une proposition de modifier un élément existant porte ses valeurs actuelles, son titre actuel quand il ne change
    pas, son numéro de révision et un indicateur « périmée », recalculé à chaque lecture : il dit si l'élément a changé
    ou a été supprimé depuis la proposition. Acceptée, elle désigne l'élément, et le compte rendu reprend son titre et
    ses faits clés actuels. En attente, son titre figure au compte rendu. Elle n'est rattachée à une réunion que par
    l'interface de programmation, aucun écran ne le fait ;
  - le correctif en cours exige que la personne qui **ajoute** un point lise l'élément. Il ne change pas ce que lit la
    personne qui **lit** ou **modifie** la réunion.
- **Ce que vous avez décidé pour l'invité** : Q-3 : « un intitulé neutre » ; Q-21 : « Q-21 b ». Rédaction de la
  coordination : l'intitulé neutre ne vaut que dans la liste des points ; le compte rendu est remis tel quel. Aujourd'hui
  l'invité lit « Point 2 — élément du projet » [V : P1].
- **Options.**
  - **(a) Comme l'invité** : intitulé neutre dans la liste des points, dans les réponses et dans l'historique ;
    proposition de modification : valeurs, titre, révision et indicateur « périmée » de l'élément masqués ; compte rendu
    tel quel.
  - **(b) Titre visible** : le point fait partie de la réunion ; elle voit le titre et la proposition, pas l'élément.
- **Recommandation** : **(a)**, votre règle pour l'invité. Limite à savoir : un titre repris dans le compte rendu reste
  lisible, comme pour l'invité (Q-21 (b)).
- **Bloque** : T1c seulement si la coordination ne retient pas (a) comme état provisoire (C-6). Votre réponse fixe ce
  que fait `fuites-historique` pour ces citations.

**Autres décisions** (inchangées sur le fond) :

| ID | Question | Options | Recommandation |
|---|---|---|---|
| D-UC08-2 | Sur le poste qui détient le projet, une personne qui n'en lit qu'une partie peut-elle modifier ce que ses droits lui permettent (par exemple ses propres actions) ? Votre décision Q-10 dit, pour **son** poste : « (ii) seulement sa partie, en lecture seule ». Aujourd'hui, sur le poste détenteur, le noyau accepte ces modifications (W2). Le texte de la coordination se lit de deux façons : « Aucun bouton de création ni d'écriture » et « Jamais une écriture ; toute autre méthode garde sa décision actuelle » décrivent un masquage à l'écran ; « écriture toujours refusée » (essais attendus) peut décrire un refus du noyau. | **(a1)** Lecture seule à l'écran seulement : le noyau accepte toujours ce que ses rôles permettent, par un autre écran, un import ou une extension ; un masquage, « pas une protection » (R-51). **(a2)** Lecture seule imposée par le noyau, sur tout poste ; ses rôles d'écriture dans ce projet deviennent sans effet. **(b)** Selon ses droits sur le poste détenteur ; sur son poste, Q-10 reste. | **(b)**. Avec (a1) ou (a2), « modifier mes éléments » ne sert sur aucun poste à qui ne lit que ses éléments. Si vous voulez « lecture seule partout », préférez **(a2)** à (a1) |
| D-UC08-3 | Quand votre compte ne peut certainement pas modifier un élément, que montre l'écran ? Pour le menu, vous avez décidé (R-51) : « absente de son menu, toujours accessible dans « Toutes les rubriques » avec le refus expliqué ». | (a) Comme aujourd'hui : tout est proposé, refus expliqué après coup et inscrit. (b) Fiche en lecture seule avec une note ; boutons visibles mais inactifs, avec la raison. (c) Comme le menu : boutons absents, note. | **(b)**. (c) si vous préférez la règle du menu. (a) ne demande aucun travail |
| D-UC08-5 | Voulez-vous des droits **par champ** ? « prévoir toutes les possibilités » (R-21) peut les couvrir ; la concrétisation cite « portées espace/projet/objet et règles explicites » ; UC-08 cite « visibilité ». | (A) Non : limite écrite. (B) Modification seulement (XL ; point mis à jour d'abord). (C) Lecture et modification (XXL ; un poste qui reçoit tout garde ces champs). (D) Champs « confidentiels » dans la méthode. | Trancher d'abord la lecture de vos textes. Si oui : **(B)**. Sinon : **(A)**. (C) et (D) déconseillées (R-51) |
| D-UC08-6 | Voulez-vous **réserver des vues** à certains rôles ? UC-08 nomme l'acteur « Administrateur : composer formulaires, écrans, vues et tableaux de bord » et cite « visibilité ». | (A) Non : vue masquée seulement quand aucun de ses types n'est lisible (T3). (B) La méthode déclare les rôles par vue. (B') Une capacité « voir la vue » par vue. (C) Chacun masque ce qu'il veut. | **(A)** maintenant, compatible avec (B') plus tard |

Décision déjà demandée par un autre chantier, non reprise ici : le statut d'un projet projeté (`acces-resume-projet`)
[O].

Pas de décision demandée pour CS-2 (R-14 et Q-16 la règlent ; chantier en cours), pour M1-g (10A la règle ; C-10), ni
pour E1 à ce stade (C-11 : la coordination qualifie d'abord).

### 4.2 Choix de coordination déjà en vigueur, rappelés au propriétaire sans question

- **Ce que voit le lecteur partiel** : nom, méthode, statut et éléments lisibles ; ni fiche, ni tableau de bord, ni
  onglets de modules (REP-2200 [C]). Appui [D] : R-21. La fiche relève de « Lire un projet » par un choix du catalogue
  [C].
- **Lecteur « mes éléments » listé** : oui, dès qu'il lit au moins un élément (REP-2200 point 1 [C]).
- **L'invité ne reçoit ni les propositions ni l'historique de la réunion** (document invité ; `reach.ts` l. 103-104)
  [C].

### 4.3 Choix à prendre par la coordination (moment A), sans le propriétaire

- **C-1** : amender le point 2 du REP-2200 (`projects.get` et `items.list` gardent leur sens ; `projects.partialView` ;
  `visibility`). Dire ce que voulait dire « écriture toujours refusée ».
- **C-2** : `projects.list` accordé à « tout compte qui détient une lecture » (recommandé) plutôt qu'à « tout compte
  actif » [V : `tests/integration/access.test.ts` l. 140 rouge sous simulation]. Les lectures `derived` ne comptent pas.
- **C-3** : responsables uniques au registre pour `access`, `core/access`, le catalogue, `modules/core/{handlers,
  projects}.ts`, `modules/types.ts`, l'API et le service des réunions, `UC30.reunions-partagees`, `permissions.ts`,
  `my-work/**`, `features/access/**`, les écrans, et les essais `tests/qualite/droits-*.spec.ts`,
  `tests/unit/access.test.ts`, `tests/integration/access.test.ts`.
- **C-4** : corriger la ligne UC-08 de STATUS (§0.9) et les guides (`docs/guide/etats.md` l. 16,
  `docs/guide/03-methodes-studio.md` l. 9) au fil des tranches. Noter `acces-resume-projet` et
  `sync-fichiers-hors-portee` « intégrés » au registre.
- **C-5** : conception de T1g. **(a1) recommandé** : deux lectures `derived`, accordées seulement à un compte invité,
  `denied` sinon, `granted` en mode individuel, port additif `meetingsOfGuest` [V : simulation, 1 seul échec, l. 52,
  adapté]. (a2) comptées à part : déconseillé (deux échecs sans `counts.derived`). (a') sans marque : déconseillé.
  (b) changer les capacités `always` : déconseillé. (c) ne rien construire : limite à dire au propriétaire.
- **C-6 : périmètre de sécurité des réunions et de l'historique.**
  - **M1-d : inscrire le reste** au registre (d3 à d7, réponses de `updateAgendaPoint` et `moveAgendaPoint`, le
    rédacteur du compte rendu) ; état provisoire du §2.3, noté provisoire (R-42), avec sa limite (compte rendu tel
    quel).
  - Inscrire les **six méthodes de réunion** filtrées par le chantier des fuites hors de son inscription (§1.6).
  - **Ouvrir `fuites-historique`** [P] (sécurité, UC-08, UC-29, UC-37, UC-42 ; COORD) :
    - fichiers : `src/backend/modules/access/service.ts` (`filterResult` : **cas nouveaux `meetings.addAgendaPoint`,
      `meetings.updateAgendaPoint`, `meetings.moveAgendaPoint`** ; `filterMeetingDetail` : ordre du jour et
      propositions ; `filterMeetingProposal` ; `filterHistoryEvents` ; lecture de la provenance des points) ; nouveau
      `src/backend/modules/access/citations.ts` (`agendaPointFor`, `proposalFor`, `historyEventFor`,
      `agendaProvenance`, textes neutres) ; essais nouveaux `tests/integration/acces-canaux-reunion.test.ts` et
      `tests/unit/acces-citations.test.ts` (§3.4) ; aucun contrat ; `meetings/service.ts`, `documents/service.ts` et
      `core/proposals.ts` non modifiés (réduction à la lecture) ;
    - méthodes de réunion filtrées après lui : `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`,
      `createProposal`, `checkProposal`, `preparation` (du troisième tour) et `addAgendaPoint`, `updateAgendaPoint`,
      `moveAgendaPoint` (nouvelles) ; plus `history.list` et `GET /v1/history` ;
    - événements traités : `meetings.agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed` (provenance du
      §2.3), `proposal_accepted` (texte neutre, `itemId`, `itemRef`, cibles illisibles d'`alertsAtDecision`),
      `documents.divergence_applied` (`data.from`, provenance) ;
    - essai **rouge à la tête et avec le seul troisième tour** sur les lignes marquées du §3.4 [V : C1, C2, rv9, H1,
      H2, P1] ;
    - ordre : après l'intégration du dernier tour des fuites (même fichier, fonctions qu'il crée) ; avant T1c ;
    - compatibilité : vaut au point quand le point est mis à jour (§2.5) ;
    - **terminé quand** : `acces-canaux-reunion` et `acces-citations` sont verts sur l'assemblage (poste détenteur et
      point réel), avec la matrice et la séquence du §3.4 ; `acces-fuites-preparation-divergences`, `meetings*` et
      `access*` rejoués verts ; revue indépendante faite.
  - M1-e : ouvrir un chantier. Proposition [P] : même règle que les copies de réunion, par le port `stationCopies`
    (`sync/copies.ts`).
- **C-7** : CS-1 (§1.7) : chantier à lancer après le dernier tour de `sync-finance-portefeuille` ; piste (b)
  nécessaire ; essai attendu élargi. T1a en dépend.
- **C-8** : `acces-sens-inchange` et `acces-canaux-reunion` sont des essais partagés : un seul responsable à la fois
  (celui de la tranche en cours). **L'instantané « avant » d'`acces-sens-inchange` est contrôlé par la revue
  indépendante** : elle crée un arbre détaché à la base de fusion, y copie l'essai de la tranche, l'enregistre
  (`ENREGISTRER=1`) et compare le fichier obtenu à celui versé (`cmp`). L'instantané porte le commit de base ; il est
  déterministe (clés triées, noms de comptes, aucune date ni identifiant). Un écart refuse la tranche.
- **C-9** : CS-2 : **déjà inscrit** (`realign-magasin-sauvegardes`, en cours). Rien à ouvrir.
- **C-10 : M1-g, l'invité sur le poste détenteur et la règle 10A.**
  - Constat [V] (§1.3) : sur le poste détenteur, la permission dérivée « invité » ouvre `items.get` d'un élément créé à
    un invité dont la règle le masque ; le point le retire de sa copie (10A).
  - **Conflit à régler avant l'intégration du dernier tour des fuites** : son essai « invité relié à un compte (R-48,
    ADR-K11 (b)) : objets produits par sa réunion rendus comme sur la base » exige qu'un invité de portée partielle (Gus,
    portée objet sur la réunion) reçoive les éléments créés dans `meetings.get` et `meetings.preparation`. Le point les
    lui retire (10A, `guestProducedFiltered`). Les deux postes donnent deux réponses. Cette fiche ne reconçoit pas ce
    tour ; elle signale le conflit. Si la coordination doute que 10A vaille sur le poste détenteur, elle pose la question
    au propriétaire, avec ces faits.
  - **Chantier proposé `fuites-invite-produits`** [P] (sécurité, UC-30, UC-08 ; COORD) :
    - règle : la permission dérivée « invité » couvre la réunion et ses pièces ; elle ne couvre un élément créé que si
      le compte n'a aucune lecture sur le projet (portée `none`, Q-14) ; pour une portée `partial`, la décision ordinaire
      décide seule (10A) ;
    - fichiers : `src/backend/modules/types.ts` (`MeetingGuestPorts.guestRelation`, additif, commit de contrat seul),
      `src/backend/modules/meetings/guests.ts` (implémentation), `src/backend/modules/access/reach.ts`
      (`guestReadGranted` : relation et portée), `src/backend/modules/access/service.ts` (`check`, et la lecture du
      troisième tour qui compte la permission dérivée) ; essais : `acces-canaux-reunion` étendu (ligne B5), essai
      « invité relié » du chantier des fuites adapté ;
    - essai rouge à la tête [V : C1-CARA, C1-BEA] : Bea et Cara, `items.get` de la décision créée : FORBIDDEN ; Gil :
      accordé ; liste `produced` de `meetings.get` égale, pour un invité partiel qui lit la réunion, à celle de sa
      copie ;
    - ordre : après le dernier tour des fuites ; avant T1g-n ;
    - **terminé quand** : ces essais sont verts sur l'assemblage, `meetings-copies` et `meetings-guests` rejoués verts,
      la revue indépendante faite, et la décision de la coordination sur le conflit inscrite au registre.
- **C-11 (nouveau) : E1, écriture sans lecture.** Qualifier le constat du §1.9 : (i) réduire la réponse d'une écriture
  à ce que le compte lit (le contrat rend un `Item` non nul : question de contrat) ; (ii) ou écrire la limite (« qui
  écrit un élément le voit en réponse ») et la dire au propriétaire ; (iii) ou poser la question au propriétaire. Le
  rattacher au point ouvert du quatrième tour des fuites (fiche du projet). Hors des tranches de cette fiche.

## 5. Risques et parades

- **Fuite par une lecture ouverte au lecteur partiel.** Parade : liste fermée par tranche (§2.2), essais sur le contenu,
  instantané « sens inchangé » contrôlé par la revue, revue indépendante.
- **Fuite par un canal non contrôlé** (défaut majeur des deux dernières relectures). Parade : inventaire fermé (§1.3.1),
  sondé méthode par méthode ; ligne G1 de l'essai (clé non classée = échec) ; règle par information (§2.3) appliquée par
  une seule fonction ; essai sur tous les canaux, écritures et base locale entière comprises.
- **Fuite par un indice non textuel** (`stale`, `baseRev`, identifiants). Parade : cases d'indices des lignes B1, B7,
  C4, C5.
- **Protection apparente par un écran qui s'abstient.** Parade : un e2e ne compte jamais comme preuve de protection ;
  l'essai du noyau appelle directement.
- **Lecteur de l'aperçu oublié.** Parade : table complète (§1.4) ; essais de chaque lecteur touché ; cellules listées
  (§2.2).
- **Filtre qui retire trop** (compte rendu, proposition en attente, point par défaut). Parade : cases « présents » de la
  matrice.
- **Essai qui passe ou échoue pour une autre raison que le filtre.** Parade : séquence imposée (§3.4), relevés nommés par
  étape.
- **Deux postes, deux réponses pour l'invité** (M1-g, 10A). Parade : C-10 ; essai d'égalité de T1g-n.
- **Écran qui s'abstient à tort.** Parade : T0 ne change aucun appel ; abstention en T1b sur un aperçu prouvé exact.
- **Régression des modules qui testent `projects.get`.** Parade : `decide()` inchangé ; `acces-sens-inchange`.
- **Coût des décisions objet par objet.** Parade : lots (§2.6), compteurs et seuils.
- **Capacité accordée sans rôle.** Parade : `derived` et règle (a1).
- **Perte des sauvegardes automatiques** (CS-1, CS-2). Parade : chantier en cours ; témoin dans l'essai de CS-1.
- **Travaux concurrents** : tours des fuites et de T6 en cours, `fuites-historique`, `fuites-invite-produits`, CS-1,
  `realign-magasin-sauvegardes`, M1-e. Parade : ordre du §3.2 ; P-8 refait avant chaque tranche.
- **Base mouvante.** Parade : fonctions citées, pas seulement des lignes ; relecture de la version intégrée.
- **Points anciens** pour `fuites-historique` (§2.5) ; **postes anciens** en T4.

## 6. Estimations recalculées [H]

R-52 demande des « estimations en durée réelle » [D]. La durée réelle vient surtout des tours de relecture.

**Deux points d'étalonnage** [V : registre et `git show --numstat`] ; aucun chantier intégré depuis :

| Chantier | Inscrit | Intégré | Durée | Source modifiée | Essais | Tours |
|---|---|---|---|---|---|---|
| `acces-resume-projet` | `cbc6e4e1` 00:31Z | `3c425fce` 04:43Z | 4 h 12 | 298 lignes (+268/−30), un fichier | 435 lignes | deux |
| `sync-fichiers-hors-portee` | `0b031dad` 23:48Z (veille) | `778db792` 04:43Z | 4 h 55 | 420 lignes (+391/−29), neuf fichiers | +732/−2, quatre fichiers | deux |

- Règle gardée : environ une heure par 100 lignes de source, essais et un tour compris ; une demi-fois de plus pour un
  second tour. Elle donne 4 h 30 et 6 h 18 pour ces deux chantiers, contre 4 h 12 et 4 h 55 : un peu prudente.
- Indice de plus [V : arbres en cours] : le chantier des fuites en est à son **quatrième** tour, `sync-finance-
  portefeuille` aussi. Les chantiers de sécurité qui touchent plusieurs canaux prennent plus de tours que la règle ne le
  dit. Les estimations de `fuites-historique` et de `fuites-invite-produits` comptent trois tours.

| Tranche | Contenu estimé | Durée d'agent [H] | Attente avant de pouvoir partir |
|---|---|---|---|
| T0 | ~200 lignes d'écran ; 1 unit-web ; 2 e2e | 2,5 à 4 h | aucune |
| T1a | ~400 lignes ; 5 essais nouveaux ; 2 adaptés ; deux tours | 6 à 9 h | T0, dernier tour des fuites, CS-1, M1-e, C-1, C-2 |
| T1b | ~330 lignes d'écran ; 1 unit-web ; 1 e2e (six comptes) | 3,5 à 5,5 h | T0, T1a |
| T1c | ~60 lignes de noyau ; 1 e2e ; 3 essais étendus | 2 à 3,5 h | T1b, `fuites-historique` |
| T1g-n | ~420 lignes (port, règle 10A, égalité avec le point) ; 2 essais nouveaux ; 2 adaptés ; deux tours | 5,5 à 8 h | T1a, C-5, `fuites-invite-produits` |
| T1g-e | ~130 lignes d'écran ; 1 unit-web ; 1 e2e | 1,5 à 2,5 h | T1g-n, T1b |
| T2a | ~150 lignes ; 1 essai | 2 à 3 h | une décision du propriétaire |
| T2b | ~300 lignes d'écran ; 2 essais | 3 à 5 h | D-UC08-3, T2a |
| T2c | ~100 lignes ; 1 essai | 1,5 à 2,5 h | D-UC08-2 (b) |
| T3 | ~100 lignes ; 2 essais | 1,5 à 2,5 h | D-UC08-6 (A) |
| T7 | ~40 à 80 lignes ; 1 essai étendu | 2 à 3,5 h | D-UC08-7, question 2 (R2) ou (R3) |
| T4, T5, T6 | — | non chiffré | D-UC08-5, D-UC08-6 |

- Sans décision du propriétaire (T0, T1a, T1b, T1c, T1g-n, T1g-e) : **21 à 32,5 h** d'agent (inchangé depuis la v6).
- Avec T2a, T2b, T2c et T3 : 29 à 45,5 h. Avec T7 en plus : 31 à 49 h.
- Hors de cette fiche, pour mémoire [H] :
  - `fuites-historique` (élargi : historique, propositions et indices, ordre du jour sur trois réponses de plus,
    provenance des points avec sa garde, essai de tous les canaux avec séquence et point réel, essai unitaire) : ~280 à
    380 lignes de source, ~650 lignes d'essai, trois tours : **7 à 10 h** (v6 : 6 à 9 h) ;
  - `fuites-invite-produits` : ~60 à 100 lignes, port additif, un essai étendu, un essai adapté, trois tours : 2 à
    3,5 h ;
  - correctif de CS-1 : 2,5 à 4 h ;
  - CS-2 : chiffré par la fiche `sync-documents` (tranche T1b) ;
  - correctif de M1-e : non chiffré ; E1 : non chiffré (dépend de C-11).
- Une réponse (d) à la question 1 de D-UC08-7 ajoute une tranche, non chiffrée ici (≥ 3 h [H]).
- **Délai calendaire** : non chiffré. T1a attend trois correctifs d'autres zones ; T1c et T1g-n en attendent un de plus
  chacun.
- Aucune bibliothèque nouvelle (D-06, R-52 Q-23).

## 7. Reproduire les constats

Preuves gardées hors dépôt :

- **v10 (nouvelles)** :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/uc08-preuves-v10/`
  - sources : `zz-uc08v10-ecritures.test.ts` (C2), `zz-uc08v10-journal-doc.test.ts` (J2), `zz-uc08v10-accept.test.ts`
    (A1), `vitest.sonde.mts`, `resume.py` (résumé des relevés par secret ; lancé avec `python3 -I`) ;
  - relevés : `v10-out-ecritures-head.txt`, `v10-out-ecritures-t3.txt` et leurs résumés `v10-resume-ecritures-*.txt` ;
    `v10-out-journal-doc-{head,t3}.txt` ; `v10-out-accept-{head,t3}.txt` ; `v10-out-rv9-{head,t3}.txt` (sonde de la
    relecture, rejouée) ;
  - la v6 de cette fiche : `uc08-visibilite-v6.md`.
- **v8 (reprises)** : `…/conception/v4/uc08-preuves-v8/` : `zz-uc08v8-canaux.test.ts` (C1), `zz-uc08v8-poste.test.ts`
  (P1), `zz-uc08v8-journal.test.ts` (J1), `zz-uc08v6-hist.test.ts` (H1, H2), `zz-uc08v5-w.test.ts` (W1 à W7) et leurs
  relevés. C1 et P1 rejouées à la tête et avec le troisième tour : relevés identiques (`cmp`).
- Plus anciennes, même source : `…/conception/v3/uc08-preuves-v6/` (S10, B1, B2, simulations de T1g-n et de C-2) ;
  `…/conception/v3/uc08-preuves-v5/` (W, S1 à S9, F1, 77 fichiers) ; scripts
  `…/scratchpad/rv-uc08v2-scripts/sim_t1a.py`, `…/conception/v3/uc08-preuves-v4/sim_c2_actif.py`,
  `…/conception/v3/uc08-preuves-v5/sim_t1a_apercu.py`.

Commandes, depuis un arbre détaché (`git archive c502f493`, `node_modules` copié), `TMPDIR` et `cacheDir` sous
`/dev/shm` ; sondes copiées dans `tests/integration/` :

```bash
SONDE_OUT=$PWD/out-ecritures.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v10-ecritures.test.ts
SONDE_OUT=$PWD/out-journal-doc.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v10-journal-doc.test.ts
SONDE_OUT=$PWD/out-accept.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v10-accept.test.ts
SONDE_OUT=$PWD/out-canaux.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v8-canaux.test.ts
SONDE_OUT=$PWD/out-poste.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v8-poste.test.ts
python3 -I resume.py out-ecritures.txt
# Troisième tour des fuites : patch -p1 < …/patches14/fuites-preparation-divergences-t3.patch, puis les mêmes commandes.
```

Pour reprendre une sonde comme essai du dépôt, la responsabilité doit d'abord être attribuée (§3.2, point 1).

## 8. Réponses à la relecture

Les réponses aux relectures précédentes restent valables. Ci-dessous, chaque défaut de la relecture de la v6, dans son
ordre.

**Majeur — deux écritures de la réunion rendent le titre réel d'un point repris ; aucun canal contrôlé par la fiche ;
matrice sans ligne pour Rémi ; séquence non fixée.** **Juste.** Corrigé, et généralisé pour qu'un troisième canal ne
puisse plus manquer.

- Vérifié [V] :
  - sonde rv9 rejouée à la tête et avec le troisième tour : relevés identiques à ceux de la relecture (`diff`) ;
  - `catalog.ts` l. 247-248 : cible `entity()` du point ; `api/meetings.ts` l. 410-411 : `AgendaPoint` et
    `AgendaPoint[]` ; `filterResult` du troisième tour : aucun cas pour elles (§1.4) ;
  - la v6 ne les nommait ni à M1-d, ni à i5, ni au §3.4, ni à C-6 : exact ;
  - **inventaire complet** (C2, toutes les clés `meetings.*` et les autres méthodes dont la cible est la réunion) :
    aucune autre méthode ne rend un élément illisible hors de celles déjà traitées ; `addAgendaPoint` rendait le titre à
    la tête (fermé par le troisième tour) ; `acceptProposal` et `rejectProposal` sont refusés sauf écriture des réunions
    sur tout le projet (A1) ; participants, pièces, `items.*` de la réunion et enregistrements ne citent aucun élément.
- Conception corrigée :
  - M1-d (d5) nomme `updateAgendaPoint`, `moveAgendaPoint` et `addAgendaPoint` (§1.3) ; inventaire fermé (§1.3.1) ;
  - i5 appliquée par `agendaPointFor` au détail, aux réponses `AgendaPoint` et `AgendaPoint[]`, et par
    `historyEventFor` à l'historique (§2.3) ; trois cas nouveaux de `filterResult` inscrits à `fuites-historique`
    (C-6) ;
  - matrice : une ligne par compte et par canal, Rémi compris (C1 à C9, D1), avec ce qui est rouge à la tête et avec le
    troisième tour, d'après C2 et rv9 ; ligne G1 : toute clé `meetings.*` nouvelle doit être classée (§3.4) ;
  - séquence écrite en dix étapes ; les copies de Bea et Cara sont relevées avant (A1) et après (E2) la préparation par
    Rémi.

**Mineur — D-UC08-7 : le cas du rédacteur n'est fermé que par (c), portée sous-dite.** **Juste.** Corrigé, sans
trancher.

- Vérifié [V] : `assertContentWritable` (l. 252-255) ne refuse que l'annulation ; `generateMinutes` (l. 1137-1150) relit
  l'état actuel par `safeItem` ; `saveMinutesDraft` et `publishMinutes` ne relisent rien ; C2 : « SECRETE-APRES »,
  « SECRETE-CIBLE », « SECRETE-NOUVEAU » dans la réponse de la préparation.
- Corrigé : D-UC08-7 est posée en **deux questions indépendantes** ; le fait de la préparation (à tout moment, puis remise
  à tous) est dans les faits et dans la limite de chaque option de la question 1 ; la question 2 a trois options (R1,
  R2, R3), une recommandation (R2) et ses effets ; (c) n'est plus attachée à la préparation ; la ligne D1 de la matrice
  est dite « figée sur l'état actuel, à revoir selon la réponse ». Tranche T7 prévue pour (R2) ou (R3).

**Mineur — faits sur le compte rendu (D-UC08-8, §1.4, §2.8) ; Doc non sondé par J1.** **Juste.** Corrigé.

- Vérifié [V] : `minutes.ts` l. 81-87 (`facts`) et l. 108-112 (`uncertain`) reprennent le titre ; `DEFAULT_MEETING_TYPE`
  (`config.ts` l. 54-65) sans section « Ordre du jour » ; C2 : « SECRETE-AGENDA » dans les sections « Ordre du jour » et
  « Faits », « SECRETE-AUTRE » dans « Ordre du jour » et « Points incertains ». **Plus large** : la section « Validées »
  reprend aussi l'état actuel d'un élément existant modifié par une proposition acceptée (« SECRETE-CIBLE »,
  « SECRETE-NOUVEAU »), et « En attente » le titre d'une modification.
- Corrigé : §1.4 (toutes les sections), D-UC08-8 (faits), D-UC08-7 (élément modifié), §2.8 (limite). Doc : sonde J2,
  mêmes cellules que J1 (`partial` / `partial`) ; le §2.2 cite J2.

**Mineur — provenance d'un point par défaut retiré.** **Juste.** Corrigé : titre rendu, avec une garde.

- Vérifié [V] : deux seuls inserts (l. 539-551 sans événement par point, l. 619-632 avec `agenda_added` et `itemId`
  depuis `58d98cc0`) ; historique en ajout seul (`core/migrations.ts` l. 149-152) ; aucun genre de la réunion retiré à la
  remise d'une copie ; C2 : le point par défaut retiré laisse son titre dans `agenda_removed`.
- Choix [P] (§2.3) : sans `agenda_added`, le point est un point par défaut et son titre est rendu, à condition que
  l'événement `meetings.scheduled` de la réunion soit présent ; sinon, intitulé neutre. Cas d'essai : ligne F1 (point par
  défaut retiré, titre rendu ; point repris retiré, neutre ; point libre retiré, rendu) et ligne F2 (fonction pure, cinq
  cas, dont l'historique incomplet).

**Mineur — i6 laisse `stale`, `baseRev` et `resultItemId`.** **Juste.** Corrigé.

- Vérifié [V] : `core/proposals.ts` l. 114-118 ; C2 : pour Mia, `stale` passe de `false` à `true` quand l'administrateur
  modifie l'élément visé ; `baseRev` = 1 ; `resultItemId` présent pour la modification acceptée de CIBLE ; même relevé
  avec le troisième tour.
- Corrigé : i6 met `expected`, `targetItemId`, `baseRev`, `resultItemId` à `null` et `stale` à `false`, titre neutre,
  champs vides ; i2 met `resultItemId` à `null` (§2.3) ; limite écrite pour `stale` (§2.8) ; lignes B1 et B7 de la
  matrice.

**Constats de cette révision, hors relecture** [V] :

- E1 : un compte qui écrit sans lire reçoit l'élément entier en réponse (`items.update`, C2-WIL) ; transmis (C-11).
- Le compte rendu reprend aussi l'état actuel des éléments existants modifiés par une proposition acceptée (d6).
- État des chantiers : quatrième tour des fuites en cours (`documents/service.ts` seulement ; `access/service.ts` et
  `meetings/service.ts` inchangés) ; quatrième tour de T6 (patch du 20:22Z, sans recouvrement avec cette fiche) ; second
  arbre de `fuites-message-fournisseur`. Aucun ne touche l'historique, l'ordre du jour ni le compte rendu (§1.6).


## Annexe — dernière relecture d'architecte (2026-10-17)

Verdict : non approuvée.

- **major** — D-UC08-7, question 2, option (R3) : le libellé « Préparation permise, sans ce qu'elle ne lit pas » est faux pour les modifications et les transitions. Pour une modification dont le titre ne change pas, `payload.title` est le titre de l'élément visé (entities.ts l. 565-569). Pour une transition, c'est aussi le titre de l'objet, et `expected.state` en donne l'état (core/proposals.ts l. 176-185). minutes.ts l. 91-95 écrit `item?.title ?? p.payload.title` et `item?.fields ?? p.payload.fields`. Retirer l'élément illisible de `resultItems`, comme le prévoit T7 (R3), laisse donc dans « Validées » le titre et les valeurs appliquées d'un élément que le rédacteur ne lit pas. Vérifié par la sonde rv11-r3 à c502f493 : `resultItems` vide → « - [Action] Action SECRETE-CIBLE (Responsable : Zoé SECRETE-NOUVEAU) » et « - [Action] Action SECRETE-TRANS ». Les titres des points repris restent aussi dans « Ordre du jour », « Faits » et « Points incertains ». L'« Effet » de R3 ne cite que le titre changé à l'acceptation. Les cases R3 de la ligne D1 (« APRES et la référence absents, PRODUITE présent ») ne contrôlent ni CIBLE ni NOUVEAU : une T7 (R3) qui fuit les passerait. Le propriétaire choisirait sur une prémisse fausse. À faire : réécrire R3 avec les faits exacts, ou lui faire appliquer la règle i6 aux modifications et transitions, et ajouter ces cas à D1.
- **minor** — D-UC08-7, question 1, et D-UC08-8 se recouvrent sur les modifications acceptées. D-UC08-7 porte sur ce que la réunion a « créé ou modifié » : faits (2) « identifiant de l'élément créé ou modifié », (3) « chaque élément existant modifié ». Mais l'option (a) ne parle que d'« élément créé », et le §2.3 rattache la question 1 au seul i2 (créations) et D-UC08-8 à i6. Les réponses Q1 (b) + D-UC08-8 (a) se contredisent : (b) promet « (2) tels quels », la règle masquerait par i6. Le responsable de `fuites-historique` devrait trancher à la place du propriétaire. À faire : écrire que les modifications et transitions relèvent de D-UC08-8 seule, ou fondre les deux questions.
- **minor** — D-UC08-7, option (d), « Comme l'invité sans droit (Q-14, supplément). Les quatre endroits montrent tout » : la même section dit que l'invité ne reçoit ni (2) ni (4), et le §4.2 le rappelle. Le libellé ne correspond pas à l'effet décrit. Même écart, plus léger, pour (a), « comme l'invité partiel », qui rend (2) et (4) neutralisés alors que l'invité ne les reçoit pas. À dire tel quel au propriétaire.
- **minor** — Propositions de transition rattachées à la réunion (proposals.create, sourceKind meeting) : absentes des faits d4 et de D-UC08-8, de la séquence et de la matrice du §3.4. La sonde rv11 (tête et t3, identiques hors alertes) montre que Mia lit dans `meetings.get` le titre de l'élément illisible (« SECRETE-TRANS », `payload.title`), son état avant (`expected.state` = « a_faire »), `toState` et `stale` (vrai après un changement de l'élément). Le compte rendu les reprend aussi (« En attente », « Validées »). i6 couvre bien les transitions en principe, mais aucun essai n'échoue si le filtre les oublie. De plus, i6 vide les champs proposés d'une modification et garde `toState`, la valeur proposée d'une transition (l'état actuel de l'élément illisible si la transition est acceptée). Règle à justifier ou à aligner ; cas d'essai à ajouter.
- **minor** — E1 (§1.9) : la portée est incomplète. `proposals.create` d'une modification ou d'une transition rend aussi le titre de l'élément visé et les valeurs proposées à un compte qui l'écrit sans le lire. Sonde rv11 : Wil reçoit `payload.title` « SECRETE-CIBLE » et `payload.fields` « SECRETE-NOUVEAU ». À ajouter à C-11.
- **minor** — Écrasement silencieux possible avec i5 : `updateAgendaPoint` remplace le titre dès que `params.title.trim() !== row.title` (meetings/service.ts l. 641-653). Un rédacteur qui voit l'intitulé neutre et le renvoie inchangé (PreparationPanel.tsx l. 13-30, champ « Renommer » prérempli) remplace le vrai titre par « Point n — élément du projet » pour tous les lecteurs et pour le compte rendu suivant. Aujourd'hui, cela ne passe que par un appel direct (pas d'écran dans la vue partielle), mais le §2.8 prévoit d'ouvrir ces écrans. Aucune garde ni aucun essai n'est prévu : par exemple, ignorer côté noyau un titre égal à l'intitulé neutre pour un point dont l'élément est illisible.
- **minor** — L'inventaire « fermé » n'est fermé que pour les clés `meetings.*` : la ligne G1 ne vérifie qu'elles. Le §1.3.1 dit classer aussi les autres méthodes dont la cible se résout à la réunion, mais il omet `recordings.startCapture`, `recordConsent` et `importAudio` (`item('meetingId')`), les méthodes `moduleEntity` que `resolveRecordingsAccessTarget` résout à la réunion (`transcript`, `previewExtraction`, `extractActions`, `previewSend`…), et `items.transition`, `delete` et `restore` de la réunion. Je n'ai trouvé aucune fuite par elles (lecture du code : l'aperçu de l'assistant n'envoie que la transcription). Pour rester fermée, G1 devrait classer toute règle du catalogue dont la cible se résout à la réunion.
