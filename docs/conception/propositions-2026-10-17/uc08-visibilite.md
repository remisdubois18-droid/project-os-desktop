> **Proposition de conception, révisée le 2026-10-19 selon les décisions du propriétaire du 2026-10-18.** Statut :
> **non approuvée, 2 défaut(s) majeur(s) en annexe**. Questions nouvelles : [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md) §7. Les sondes citées sous `/tmp` et `/dev/shm` ne sont pas conservées.

> **Fiche de conception révisée le 2026-10-19 (version 11)** selon les arbitrages du propriétaire du 18 octobre 2026
> (`docs/DECISIONS.md`, section « Arbitrages du propriétaire — 18 octobre 2026 », commit `02b621af`) et selon la
> relecture d'architecte de la version 10 (huit défauts, dont un majeur : §8). Statut : **à relire** (relecture
> d'architecte à refaire sur cette version). Les décisions du 18 octobre sont citées mot pour mot et marquées **[D]**. Les
> interprétations qu'elles exigent sont marquées **[H]** et posées au propriétaire (§4.4) : **Q-RO**, **Q-PART**, **Q-DOC**,
> **Q-COPY**, **Q-DES**, **Q-VIS** et **Q-ACC-W**. Chaque tranche touchée par une question est **bloquée** et isolée ; les
> tranches « en file » ne construisent que ce que toutes les options ont en commun (§3.3).
> Les chemins `/tmp/…` et `/dev/shm/…` cités désignent des sondes de la session de conception, qui ne sont pas conservées.

# Fiche de conception `uc08-visibilite`, version 11 : UC-08, ce que les vues respectent des droits

Révision de la v10 (conservée dans la session de conception : `…/scratchpad/uc08v11/v10-original.md` ; la v9 :
`…/scratchpad/uc08v10/v9-original.md` ; la v7 et son annexe sont dans le dépôt : `docs/conception/propositions-2026-10-17/`).
Rédigée le 2026-10-19, en lecture seule : le dépôt n'a pas été modifié par cette révision (`git status` vide ; la sonde
nouvelle RO2 a tourné dans une archive de `dfacd919` sous `/dev/shm/uc08v13`, retirée à la fin ; RO1, sonde de la v10,
sous `/dev/shm/uc08v12`).

**Base de cette révision.**

- **Tête : `dfacd919`** (2026-10-19). Le code source de `src/` est celui de `41a6bc9a` : les **cinq** commits suivants
  (`b0d42d78`, `4cf708a5`, `02b621af`, `218036f7`, `dfacd919`) ne modifient chacun qu'un fichier de `docs/` ; `src/` et
  `tests/` sont inchangés [V : `git log 41a6bc9a..HEAD --stat`].
- **Sondes rejouées à `dfacd919`** [V] (archive `git archive HEAD`, `node_modules` copié, sondes copiées dans
  `tests/integration/`) : C2 (inventaire des écritures de la réunion), A1 (refus de `acceptProposal`), J2 (aperçu de
  `history.list`), C1 (canaux), P1 (postes des lecteurs et des invités, point réel), H1 et H2 (historique), W1 à W6. Leurs
  relevés sont **identiques**, octet pour octet (`cmp`), à ceux relevés en v7 : avec le troisième tour des fuites pour C1, C2, P1,
  H1, H2, A1 et J2 ; à `c502f493` pour W1 à W6, sauf W4 (l'aperçu de `preparation` ne fuit plus : correctif intégré)
  [V : `…/patches17/v9/preuves/`]. Le « troisième tour » de la v7 est donc l'état de la tête pour les méthodes de la réunion.
- **Sonde nouvelle de la v11** [V] (archive de `dfacd919`, `/dev/shm/uc08v13` ; source et relevé
  `…/scratchpad/uc08v11/zz-uc08v13-ro2.test.ts` et `ro2.txt`) :
  - **RO2** : cible de `proposals.create` et décision des propositions de la réunion, poste détenteur, trois comptes de portée
    `partial`. **Rémi** (lit et écrit le seul type « réunion ») : `proposals.create` d'une modification d'action et d'une
    création d'action, avec `sourceKind: 'meeting'` et `sourceId` = la réunion : **refusés** (`FORBIDDEN`, « type « action » ») ;
    création d'un élément de type réunion : acceptée ; `meetings.acceptProposal` : refusée. **Tia** (lit et écrit le seul type
    « action ») : les deux `proposals.create` sur une action : **acceptés**, rattachés à la réunion Copil qu'elle ne lit pas
    (`meetings.get` refusé) ; l'administrateur les voit parmi les propositions de Copil ; `sourceKind` libre (`'bidon'`) accepté ;
    `sourceId` d'une réunion d'un autre projet : `VALIDATION` ; `sourceId` inconnu : `NOT_FOUND`. **Max** (lit et écrit le seul
    type « réunion » ; groupe `meetings` en écriture sur le projet) : portée `partial` ; `meetings.acceptProposal` (crée une
    action) et `meetings.rejectProposal` **acceptées** ; `proposals.accept` refusée ; `items.get` et `items.update` d'une action
    refusés (§1.3.1, §1.10, RO-a, Q-RO).
- **Sonde de la v10** [V] (archive de `dfacd919`, `/dev/shm/uc08v12`, relevé `…/scratchpad/uc08v10/ro.txt`) :
  - **RO1** : écritures de l'élément réunion et portée de trois comptes, poste détenteur. **Rémi** (lit et écrit le seul type
    « réunion », portée `partial`) : `items.update` de la réunion, `items.transition` vers « tenue », `items.delete`,
    `items.restore`, `meetings.updateNotes` et `meetings.schedule` **avec** `typeKey` sont **acceptés** ; `meetings.schedule`
    **sans** `typeKey` est refusé (la cible se résout au projet). **Basile** (groupe `projects` sur l'espace, groupe `items` sur le
    seul type « action », groupe `meetings` sur l'espace) : portée **`entire`**, `items.get` d'une décision refusé,
    `items.update` d'une action accepté. **Pia** (groupes `meetings` et `items` de portée projet, sans règle, sans
    « Lire un projet ») : **aucune portée** pour le projet dans l'aperçu (`none`), et pourtant `items.get` d'une décision,
    `items.update` d'une action et de la réunion acceptés (§1.2, I-i ; §4.4, Q-PART).
- **Sondes nouvelles de la v9** [V] :
  - **D1** : le poste d'une personne désignée sur une action qu'elle ne lit pas (point réel). Zoé (lit le seul type
    « réunion », désignée sur CIBLE-ZOE) : copies reçues `item:reunion` et `project:alpha` seulement, `items.get(CIBLE-ZOE)`
    refusé sur le poste détenteur **et** sur son poste. Yves (aucun rôle, désigné sur CIBLE-YVES) : aucune copie,
    `projects.list` et `items.get` refusés partout (§1.3, M8) ;
  - **H3** : données de `meetings.proposal_accepted` rendues à Mia (lectrice de la seule réunion) : `itemId`, `itemRef`,
    `alertsAtDecision[]` avec `targetId` (identifiant de l'action voisine) et `targetRef` (« A-1 ») ; le **titre** de
    l'action voisine n'y figure pas (§1.3, M1-f).
- **Chantiers, registre et arbres de travail** [V, contrôle P-8 refait le 2026-10-19 de 12 h 44 à 12 h 48 :
  `git for-each-ref` (154 références), `git worktree list`, `git status` et `git diff HEAD --numstat` de chaque arbre,
  `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` l. 355-444] : voir §1.6. En bref : `fuites-preparation-divergences`
  (quatre tours), `sync-finance-portefeuille` (quatre tours), `realign-magasin-sauvegardes`, `fuites-message-fournisseur` et
  `realign-copie-chaque-cycle` sont **intégrés** ; **`fuites-historique-listes` est en cours, dans un sixième tour** : l'arbre
  verrouillé `.claude/worktrees/wf_a5baaab1-a48-3` (créé à 12 h 43, modifié à 12 h 48) reprend le contenu de
  `wf_a5baaab1-a48-1` (non verrouillé, changements indexés, modifié pour la dernière fois à 11 h 51) et l'étend ; sa règle
  d'historique et son essai d'historique sont inchangés ; l'arbre de relecture `/dev/shm/review18-fhl` n'existe plus ;
  `fuites-reunion-reponses`, `fuites-invite-produits`, T1e, ACC-1 à ACC-8, RO-a à RO-c n'existent dans aucune branche ni
  aucun arbre [V : `git grep` sur les branches et les arbres]. L'état a changé trois fois dans la journée : P-8 est à refaire
  avant chaque tranche.

- **Légende.**
  - **[V]** vérifié : fichier et ligne, commande ou essai exécuté (pour cette révision : lecture du dépôt à `dfacd919`,
    `git log`, `grep`, sondes rejouées ou nouvelles).
  - **[D]** décision du propriétaire, citée mot pour mot.
  - **[C]** choix de la coordination (réversible, R-42), avec sa référence.
  - **[H]** hypothèse.
  - **[P]** proposition de cette conception.
  - **[O]** point ouvert.

## 0. Synthèse

1. **D'où vient la phrase.** STATUS (l. 55) dit « vérifié (Linux), hors visibilité réglée par vue ou par champ ». Cette phrase
   réunit deux sujets : des manques réels face aux textes en vigueur (M1, M2, M3, M7, M8), et des droits par champ ou par vue
   (M6), que le propriétaire a maintenant écartés pour l'instant (D-UC08-5, D-UC08-6).
2. **Les décisions du 18 octobre 2026, en une page** [D] (texte exact au §1.1) :
   - **Lecteur de réunions sans lecture des actions** (D-UC08-7 (1), D-UC08-8) : il voit le compte rendu en entier et le titre
     des éléments de la réunion, y compris le titre d'un élément repris à l'ordre du jour ou visé par une proposition ; il
     n'ouvre pas un élément qui ne le concerne pas.
   - **Personne désignée** (responsable ou intervenante) sur une action qu'elle ne lit pas (D-UC08-ACC) : l'administrateur ou
     le créateur de la réunion choisit entre trois modes (demande d'accès à l'administrateur, accès automatique en lecture,
     accès automatique en lecture et modification), pour l'action et ses documents liés.
   - **Rédacteur** (D-UC08-7 (2), R1) : « Préparer le compte rendu » reste possible, comme aujourd'hui.
   - **Lecteur partiel** (D-UC08-2, D-UC08-3) : lecture seule partout, imposée par le noyau, sauf sur les actions où il est
     désigné ; les boutons de modification sont absents quand il ne peut certainement pas modifier, avec une note. **Qui est
     « un compte qui ne lit qu'une partie d'un projet »** n'est pas défini par le texte : la portée `partial` du code laisse
     dehors des comptes qui ne lisent pas tout (Basile, Pia : RO1). Question **Q-PART** (§4.4).
   - **Pas de droits par champ** (D-UC08-5 (A)) ; **pas de vue réservée à des rôles** (D-UC08-6 (A)) : limites écrites.
3. **Ce que les décisions ferment** : M1-d (canaux d'une réunion) et M1-f1 (historique d'une réunion) cessent d'être des
   « fuites à qualifier » : la règle est fixée. Ce qui reste à retirer à un lecteur de la réunion est étroit : les **champs et
   valeurs**, l'**état actuel** et les **indices** (`stale`, `baseRev`, `expected`) d'un élément qu'il ne lit pas, l'élément
   **voisin** d'une alerte de similarité (y compris son identifiant et sa référence dans l'historique), et les valeurs de la fiche
   citées par un écart de document (M1-f2, aucun texte ne les rend visibles). Les **titres** que la réunion a écrits sont
   rendus. Le compte rendu reste tel quel, et la préparation relit l'état actuel (R1) : limite acceptée, écrite au §2.8.
4. **Ce que les décisions ouvrent** : des tranches nouvelles pour l'accès des personnes désignées (**ACC-1** à **ACC-5**, en file ;
   **ACC-6**, **ACC-7**, **ACC-8**, bloquées par Q-DES, Q-VIS, Q-COPY) et pour la lecture seule imposée par le noyau (**RO-a**, en
   file ; **RO-b**, bloquée par Q-RO ; **RO-c**, bloquée par Q-PART) ; un **T2a** désormais nécessaire (boutons absents) ; les
   tranches **T4, T5, T6, T7 et T2c (version v7) disparaissent** ou changent de contenu (§3).
5. **Manques restants** :
   - **M1-e** copies partielles lues par un autre compte choisi [V : W5 rejouée] : la tranche **T1e** (`sync/copies.ts`, règle
     des copies de réunion, §3), **prête dès le moment A fait**, parce qu'elle est sur le chemin critique de T1a ;
   - **M1-g** invité sur le poste détenteur : la règle de masquage (10A) n'y est pas appliquée [V : C1, P1 rejouées] ; FIP-a (en
     file) pour les décisions et actions, FIP-b (Q-DOC) pour les documents produits ;
   - **M2** vue partielle sur le poste détenteur : non tenue ; **M7** : lien direct seulement ;
   - **E1** écriture sans lecture (C-11, élargi : `proposals.create`, `meetings.acceptProposal` de Max) ;
   - **E2 (nouveau)** rattachement d'une proposition à une réunion sans droit sur elle : `proposals.create` prend `sourceKind` et
     `sourceId` du client, et le noyau ne contrôle que l'existence de la source dans le projet [V : RO2, Tia] (§1.10, C-18) ;
   - **M8 (nouveau)** : une personne désignée sur une action qu'elle ne lit pas ne reçoit rien sur son poste, ni action ni
     document lié (D1 : Zoé, Yves) ; l'exception de D-UC08-ACC n'est pas encore traduite pour les postes à copie (ACC-5).
6. **Constats de coordination (zone sync)** : **CS-1 corrigé** par `41a6bc9a` (restes dans le registre) ; **CS-2 corrigé** par
   `90850a5c` (`realign-magasin-sauvegardes`, intégré) ; `sync-finance-portefeuille` intégré.
7. **Ce que la v11 change** (relecture de la v10, §8) :
   - **Exception 3 de RO-a bornée à sa cible** (défaut majeur) : `proposals.create` n'y entre plus par `sourceKind: 'meeting'`,
     chaîne libre du client ; il n'y entre que si sa cible (élément visé ou à créer) se résout à une réunion. `resolvesToMeeting` ne
     lit que la cible résolue de l'appel. Faits de Q-RO et effet de son option (b) refaits d'après RO2. Gardes de RO-a écrites pour
     un compte qui appelle chaque méthode aujourd'hui (Rémi, **Max** pour `acceptProposal` et `rejectProposal`), et cas **Tia**
     rouge à la tête (proposition rattachée à une réunion sur une action non désignée : refusée après RO-a).
   - **Constat E2** (nouveau, RO2) : rattachement libre d'une proposition à une réunion. Transmis à la coordination (C-18, §1.10).
   - **FIP-a** ne lit plus `document_details` depuis le module des réunions : un **port du module des documents**
     (`managedDocuments`) dit si un objet est un document géré, au critère de `docContext` ; ACC-2 et §2.8 suivent ce critère.
   - **P-8 refait** à 12 h 48 (sixième tour de FHL dans un nouvel arbre ; lignes et chiffres mis à jour).
   - **T0, T8, T1e « prêtes dès le moment A fait »** : elles attendent l'attribution de leurs fichiers (C-3). C-17 le dit.
   - Ligne C6b et étape 6 refaites (Rémi refusé ; E1 et E2 relevés avec Wil) ; ligne C7b (Max) ; migration d'ACC-1 au §3.1 ;
     effet de T1e sur la garde « copie reçue » décrit et essayé ; chevauchements relevés avec les autres fiches (`sync-documents`
     T0m, T1d, T3, T4 ; `connecteurs-familles` CF-R, CF5).

   **Ce que la v10 avait changé** (relecture de la v9, conservé) :
   - **RO-a ne tranche plus Q-RO** (défaut majeur) : son exception 3 couvre **toute écriture du groupe des réunions et toute écriture
     dont la cible se résout à une réunion** (`items.update`, `items.transition`, `items.delete`, `items.restore` de la réunion,
     `meetings.schedule`, `proposals.create` rattaché à la réunion), énumérées dans son essai [V : RO1] et dans Q-RO.
     **[Dépassé depuis la v11** : `proposals.create` n'entre dans l'exception que par sa cible, jamais par `sourceKind` ; voir RO-a.**]**
   - **Q-RO dit l'effet exact de chaque option** (défaut majeur) ; la portée du mot « partiel » devient la question **Q-PART** ;
     RO-a ne construit que ce que toutes ses options ont en commun (portée `partial`) ; **RO-c** porte le reste.
   - **Une tranche « prête »** l'est au sens strict : aucune décision ouverte, fichiers disjoints de toute autre tranche prête et de
     tout chantier en cours, intégrable seule, essais capables d'échouer. Trois tranches le sont : **T0, T8, T1e** **[Dépassé
     depuis la v11** : « prêtes dès le moment A fait », C-3, C-17**]**. Les autres
     sont **en file** (aucune décision ouverte, mais `access/service.ts` est tenu par `fuites-historique-listes`) ou **bloquées**.
   - Recouvrements de décisions posés au propriétaire au lieu d'être tranchés par la fiche : **Q-DOC** (D-SD-8 et 10A, documents
     produits), **Q-COPY** (D-UC08-ACC et Q-11, copies), **Q-DES** et **Q-VIS** (désignation) ; `fuites-invite-produits` est
     scindé (**FIP-a** en file, **FIP-b** bloqué).
   - Définition du « document produit » alignée sur `docContext` (trait **ou** ligne) ; `proposals.create` retiré de
     `fuites-reunion-reponses` (E1 reste à C-11) ; attribution des fichiers complétée (ACC-1, ACC-3, ACC-4 ; `accountReadsItem` à
     ACC-5 seul) ; §1.4, §1.6 et textes internes refaits à la tête.

   **Ce que la v9 avait changé** (relecture de la v8, conservé) :
   - **Source du titre consigné** (défaut majeur) : le titre d'un élément créé est lu dans l'événement `created` de l'élément ;
     l'essai de la matrice contrôle les chemins `produced[]` et `proposals[].resultItem` un par un (§2.3, §3.4).
   - **Historique aligné sur `fuites-historique-listes`** (défaut majeur) : `proposal_accepted` et `agenda_*` sont rendus tels
     quels, seules les cibles d'alertes illisibles sont retirées ; plus aucune règle d'historique n'est transmise à ce chantier
     (§2.3, C-6).
   - **Personnes désignées sur un poste à copie** (défaut majeur) : tranche **ACC-5** et sonde D1 ; la copie reste en lecture
     seule (Q-10 (ii)), limite et question Q-ACC-W (§2.8, §4.4).
   - **Lecture seule** (défaut majeur) : **RO-a** (tout sauf le contenu de la réunion) est prête **[Dépassé depuis la v10** : RO-a
     est « en file », §3.3**]** et placée avant T2a et T2c ;
     **RO-b** (contenu de la réunion) attend Q-RO, dont les options disent maintenant leur effet exact ; l'état intermédiaire
     avant RO-a est écrit (§2.8).
   - **Invités et documents produits** (défaut majeur) : `fuites-invite-produits` laisse aux invités les documents produits
     par la réunion (D-SD-8), sur le poste détenteur **et** au point (§2.3, C-10).
   - L'état des chantiers, les lignes de code et la liste des essais qui changent sont refaits à la tête (§1.4, §1.6, T1a) ; les
     incohérences internes et la colonne « Rouge avant » sont corrigées d'après les sondes rejouées (§3.4).
8. **Tranches** (liste unique, §3.3) :
   - **Prêtes dès le moment A fait** (attribution de leurs fichiers, C-3 ; aucune décision du propriétaire) : **T0, T8, T1e**.
     Aucune tranche n'est prête avant ce moment A.
   - **En file**, sans question au propriétaire, dans l'ordre : `fuites-reunion-reponses`, **FIP-a**, T1a, T1b, T1c, T1g-n, T1g-e,
     ACC-1, ACC-2, RO-a, ACC-5, T2a, ACC-3, T2b, T2c, T3, ACC-4. Chacune devient prête quand les choix de coordination qui la touchent
     sont pris (moment A : C-1 à C-18 selon la tranche) et que le chantier ou la tranche qui tient son fichier est intégré
     (`fuites-historique-listes` d'abord).
   - **Bloquées par une question** : RO-b (Q-RO), RO-c (Q-PART), FIP-b (Q-DOC), ACC-6 (Q-DES), ACC-7 (Q-VIS), ACC-8 (Q-COPY).
   - **Supprimées** : T4, T5, T6, T7.
9. **Statut proposé pour STATUS** [P] : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec
   manques M1 (M1-e, M1-g, fuites en correction), M2, M7, M8 » ; lecture seule du lecteur partiel et accès des personnes désignées
   « décidés le 2026-10-18, en construction » ; granularité par champ « non prévue pour l'instant (décision D-UC08-5) » ;
   vue réservée à des rôles « non prévue pour l'instant (décision D-UC08-6) ». Ligne écrite par la coordination à l'intégration
   (C-4), et non par T8, pour garder T8 disjointe des autres fiches.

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
- **Limite écrite dans l'aperçu des droits** (`access/service.ts` l. 86) : un compte qui lit sous une règle « @moi »
  « peut donc lire ou écrire dans un projet absent de sa liste ». Elle contredit le point 1 du REP-2200.
- **[D] Arbitrages du propriétaire du 18 octobre 2026** (`docs/DECISIONS.md`, section « Arbitrages du propriétaire — 18 octobre
  2026 (fiches de conception du 2026-10-17) », « Réponses données dans la conversation, question par question »), cités mot
  pour mot :

  | Code | Décision (mot pour mot) |
  |---|---|
  | D-UC08-7 (1) | « Une personne qui lit les réunions d'un projet, sans lire ses actions, voit le compte rendu en entier et le titre des éléments de la réunion ; elle n'ouvre pas un élément qui ne la concerne pas. Une personne désignée sur une action (responsable ou intervenante) doit pouvoir ouvrir cette action et ses documents liés : voir D-UC08-ACC. » |
  | D-UC08-ACC | « Accès d'une personne désignée sur une action qu'elle ne lit pas : le mode est choisi par l'administrateur ou par le créateur de la réunion, parmi trois : demande d'accès à l'administrateur, accès automatique en lecture, accès automatique en lecture et modification. Il couvre l'action et les documents qui lui sont liés. » |
  | D-UC08-7 (2) | « R1 : « Préparer le compte rendu » reste possible pour tout rédacteur de la réunion, même s'il ne lit pas tous les éléments repris. » |
  | D-UC08-8 | « (b) avec la règle D-UC08-ACC : le titre d'un élément repris à l'ordre du jour ou visé par une proposition reste visible au lecteur de la réunion ; il n'ouvre pas l'élément, sauf s'il y est désigné. » |
  | D-UC08-2 | « Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). » |
  | D-UC08-3 | « (c) : quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont absents, avec une note qui l'explique (même règle que le menu, R-51). » |
  | D-UC08-5 | « (A) : pas de droits par champ pour l'instant ; la limite est écrite. » |
  | D-UC08-6 | « (A) : pas de vue réservée à des rôles pour l'instant ; une vue n'est masquée que si aucun de ses types n'est lisible ; une capacité « voir la vue » pourra s'ajouter plus tard. » |

  Même section, décisions connexes qui touchent cette fiche : **D-SD-8** (« A : l'invité d'une réunion reçoit en lecture seule
  les documents produits par la réunion (par exemple le fichier du compte rendu). ») ; **D-SD-2** (« B : un compte en accès
  partiel qui lit un document en reçoit le fichier à la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. »,
  fiche `sync-documents`) ; **I-3** (« A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. »,
  ferme le point ouvert « statut du projet » du §2.6) ; **D1 à D9 (assistants)**, dont D9 (« A : un objet n'est envoyé à l'IA
  que si le compte lit cet objet ; un droit de module ne suffit pas. »), qui suit la même règle de lecture.
- Aucune autre réponse du propriétaire depuis la v7 ne cite D-UC08 [V : `docs/DECISIONS.md`].

### 1.2 Ce que les textes disent, ce que la coordination a choisi, ce qui reste ouvert

**Ce qui découle directement des textes du propriétaire** :

- Un compte ne reçoit que ce qu'il lit : « respecte […] lecture […] autorisées » (UC-08) ; « Refus par défaut pour un accès non
  accordé » (R-21).
- Une personne à accès partiel reçoit sur **son** poste sa partie, en lecture seule (Q-10 (ii)) ; **et, sur tout poste, elle est
  en lecture seule, imposée par le noyau, sauf sur les actions où elle est désignée** (D-UC08-2 [D]). *Cette seconde moitié n'est
  pas encore le comportement du code* : le noyau accepte aujourd'hui les écritures d'un lecteur partiel selon ses rôles [V : W2].
  Elle est construite par **RO-a** (portée `partial`, hors réunion), **RO-b** (réunion, Q-RO) et **RO-c** (autres comptes qui ne
  lisent pas tout, Q-PART) ; jusque-là, la « lecture seule » de la vue partielle est un état de l'écran (§2.8, état intermédiaire).
- Un invité voit la réunion où il est invité (R-48), avec « les décisions et actions créées par la réunion » (Q-14). S'il lit
  une partie du projet, les éléments créés suivent ses règles de masquage ; le compte rendu lui est envoyé (10A) ; **il reçoit en
  lecture seule les documents produits par la réunion** (D-SD-8).
- **Un lecteur des réunions voit le compte rendu en entier et le titre des éléments de la réunion ; il n'ouvre pas un élément
  qui ne le concerne pas** (D-UC08-7 (1), D-UC08-8 [D]).
- **Une personne désignée sur une action peut l'ouvrir, avec ses documents liés, selon le mode choisi** (D-UC08-ACC [D]), **sur
  son poste comme sur le poste qui détient le projet** (« doit pouvoir ouvrir cette action et ses documents liés », D-UC08-7 (1)).
- **Les boutons de modification sont absents quand le compte ne peut certainement pas modifier** (D-UC08-3 (c) [D]).
- Aucune sauvegarde n'est purgée sans choix explicite (R-14).

**Ce qui est un choix de la coordination ou d'un chantier** [C] (réversible) :

- La fiche du projet est servie par « Lire un projet » (`catalog.ts` l. 155).
- Le lecteur partiel voit, sur le poste détenteur, nom, méthode, statut et éléments lisibles, sans fiche (REP-2200). Son
  « Lecture seule » à l'écran doit devenir **imposée par le noyau** (D-UC08-2 [D]) : le REP-2200 est amendé en ce sens (C-1).
- Les troisième et quatrième tours de `fuites-preparation-divergences` (intégrés, `f12c67eb`) retirent de `meetings.get` les objets
  produits illisibles, l'objet issu illisible et les alertes illisibles, et exigent la lecture de l'élément pour **ajouter** un
  point (`addAgendaPoint`). **Ce retrait des objets produits est plus strict que la décision** « le titre des éléments de la
  réunion » : il est à ajuster (C-6, `fuites-reunion-reponses`).
- Le même tour compte la permission dérivée « invité » comme une lecture (M1-g, C-10).
- Le document de l'invité ne porte pas les propositions de la réunion [V : C1 rejouée] ; l'invité ne reçoit pas l'historique
  (`reach.ts` l. 103-104).

**Interprétations de cette fiche, à réviser si le propriétaire l'entend autrement** : celles marquées [P] sont réversibles et ne
bloquent rien ; celles marquées **[H]** (I-b, I-g, I-h, I-i) sont posées au propriétaire (§4.4) et ne sont construites que dans leur
part commune à toutes les options :

- **I-a. « Titre »** s'entend du texte que la réunion a elle-même écrit : titre d'un point, titre proposé, titre de l'élément visé
  tel que consigné dans la proposition, **titre retenu à l'acceptation d'une création**. Ce dernier se lit dans l'événement
  `created` de l'élément (`data.title`, inscrit à la création, immuable : l'historique est en ajout seul) ; il n'est lu **ni dans
  la proposition** (qui garde le titre proposé, `payload.title`) **ni dans l'élément** (dont le titre actuel peut avoir changé).
  **Les champs, les valeurs actuelles, l'état actuel, la révision et l'indicateur « périmée » d'un élément que le compte ne lit pas
  restent masqués** (R-21, « refus par défaut »). Le texte des décisions ne cite que le titre.
- **I-b. « Désignée »** [H, question **Q-DES**, §4.4] : le nom du compte figure dans un champ de type personne (`person`, nom
  libre, v1 : `src/core/contracts/method.ts` l. 49), comparé comme la règle « @moi » (`decision.ts` l. 81-95). Faits [V] : dans
  la méthode fournie, le type « action » porte le trait `action` (`simple-1.3.0.ts` l. 27) et un seul champ personne,
  `responsable`, désigné comme rôle `assignee` (l. 31, 53) ; le type « décision » porte le trait `decision` et son rôle
  `assignee` est `decideur` (l. 88, 91). Aucune méthode fournie n'a de champ « intervenant ». Le texte dit « responsable ou
  intervenante » d'une « action ». **Ce que les tranches en file construisent** : la lecture la plus étroite, commune à toutes
  les options de Q-DES — le champ du rôle `assignee` d'un type porteur du trait `action`. L'élargissement éventuel (autres champs
  personne, autres types) est la tranche ACC-6, bloquée par Q-DES.
- **I-c. Sauf sur les actions où il est désigné** (D-UC08-2) : sur une action où il est désigné, la garde de lecture seule du
  noyau ne s'applique pas, **ni sur les documents qui lui sont liés** (D-UC08-ACC : « l'action et les documents qui lui sont
  liés ») ; ses droits ordinaires (`decide()`) s'y appliquent, et, s'il ne la lit pas, le mode de D-UC08-ACC s'y ajoute.
- **I-d. Priorité entre l'administrateur et le créateur de la réunion** pour le mode de D-UC08-ACC : le créateur choisit à la
  création ; l'administrateur fixe le mode par défaut de l'équipe et peut le changer sur toute réunion ; le dernier choix
  vaut, journalisé. [C], R-42.
- **I-e. L'invité** garde sa règle propre (Q-3 : « un intitulé neutre » pour les points repris d'un élément ; 10A). Les décisions
  du 18 octobre visent « le lecteur de la réunion ». Alignement éventuel de l'invité : [O] (§4.4), sans effet sur les tranches.
- **I-f. « Modifier » (mode lecture et modification)** couvre la modification des champs et les transitions de l'action et des
  documents liés ; **ni la suppression, ni la création** [P].
- **I-g. Documents produits par la réunion, pour un invité dont la règle les masque** [H, question **Q-DOC**, §4.4] : D-SD-8
  (« l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion ») et 10A (« règles de masquage
  appliquées à l'invité », pour les « éléments produits par une réunion ») se recouvrent pour un invité de portée `partial` dont
  la règle masque un document produit. D-SD-8 a été posée sans ce cas (`DECISIONS_A_PRENDRE.md` l. 160-170 : « reçoit-il le
  fichier ? »). La fiche ne tranche pas : **FIP-a** laisse ce cas tel qu'aujourd'hui, **FIP-b** l'applique après la réponse.
  **Un « document produit »** est un objet lié par `produced_by` que le module des documents traite comme un document géré : son
  type porte le trait `document` **ou** il a une ligne `document_details` — le critère de `docContext` (`documents/service.ts`
  l. 1242). Une ligne seule ne suffit pas : un élément de type document créé hors du module (par exemple par `proposals.accept`)
  n'a sa ligne qu'à sa première génération (l. 1515-1524). **Ce critère est lu par un port du module des documents**
  (`managedDocuments`, créé par FIP-a), jamais par une lecture de `document_details` hors de ce module : un module n'utilise
  `session.db` que « pour ses propres tables » et « ne peut pas importer un autre module » (`docs/CONTRACTS.md` l. 117-119).
- **I-h. Ce que voit, en mode « demande », une personne désignée qui ne lit ni l'action ni une réunion qui la cite** [H, question
  **Q-VIS**, §4.4]. La fiche proposait « référence et titre ». **Ce que les tranches en file construisent** : rien pour cette
  personne tant que Q-VIS n'a pas de réponse (elle voit le titre si elle lit une réunion qui cite l'action, D-UC08-8 ; elle
  ouvre l'action si le mode est `read` ou `read_write`). L'entrée « référence et titre » est la tranche ACC-7, bloquée par Q-VIS.
- **I-i. « Un compte qui ne lit qu'une partie d'un projet »** (D-UC08-2) [H, question **Q-PART**, §4.4]. Faits [V : `reach.ts`
  l. 61-65, l. 67-83 ; RO1] : la portée `partial` du code ne couvre pas deux sortes de comptes qui ne lisent pas tout le projet —
  (1) **Basile** : « Lire un projet » accordé sans règle, éléments restreints (lit les actions, pas les décisions) : portée
  **`entire`** ; (2) **Pia** : lectures de portée projet sans règle, sans « Lire un projet » : portée **`none`**, alors qu'elle
  lit et écrit des éléments. Les comptes en écriture seule (Wes : aucune lecture) ne « lisent » aucune partie : ils relèvent
  d'E1 (C-11). **RO-a construit le cas commun à toutes les options** : portée `partial`. **RO-c** étend la garde selon la
  réponse.

**Ce que les textes laissent ouvert** [O] :

- Qui, de l'administrateur et du créateur, l'emporte (I-d) : choix de coordination, pas de question au propriétaire. Quand
  plusieurs réunions citent la même action avec des modes différents : **le mode le plus fermé** s'applique (`request` <
  `read` < `read_write`), par le refus par défaut (R-21) [C, C-12 ; la v9 disait « le plus ouvert », contraire à ce principe].
- Ce qu'un compte qui écrit un élément sans le lire reçoit en réponse (E1, C-11).
- L'invité sur un poste partagé qui détient le projet (M7) : lien direct seulement, 10A non appliqué (M1-g).
- Le mode de D-UC08-ACC applicable **avant** que ni l'administrateur ni le créateur n'aient choisi : le mode « demande d'accès à
  l'administrateur » est le défaut [P], parce que c'est le seul qui n'ouvre rien tout seul (R-21).
- **Écrire sur un poste à copie partielle** : D-UC08-ACC offre « l'accès automatique en lecture et modification », et Q-10 (ii)
  veut la copie « en lecture seule » (« ne peut plus modifier, depuis ce poste, même ses propres éléments »). Les deux décisions se
  recouvrent pour une personne désignée dont le poste ne détient qu'une copie : question Q-ACC-W (§4.4). Aucune tranche en file
  ne la construit ni n'en écrit le texte ; la garde existante « copie reçue, en lecture seule » reste.
- **Copier une action désignée que la règle du compte masque** : D-UC08-ACC (« doit pouvoir ouvrir cette action ») et Q-11
  (« Éléments cachés par une règle » → « ne sont pas copiés ») se recouvrent : question **Q-COPY** (§4.4). ACC-5 ne copie que les
  actions désignées **qui ne sont pas cachées par une règle** du compte ; ACC-8 fera le reste selon la réponse.

### 1.3 Exigences et état

| N° | Exigence | Source | État au 2026-10-19 (`dfacd919`) |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08 et R-21 [D] | **Non tenu** : M1-a, M1-b et M1-c fermés (`3c425fce`, `f12c67eb`) ; M1-d : règle fixée par D-UC08-7 (1) et D-UC08-8 [D] (§2.3), correction par `fuites-reunion-reponses` ; M1-f : relève de `fuites-historique-listes` (en cours), dont le tour en cours applique déjà une règle conforme aux décisions ; M1-e : tranche T1e (prête dès le moment A fait) ; M1-g : FIP-a (en file) et FIP-b (Q-DOC) [V] |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle | UC-08, R-21 [D] ; Q-10 [D] ; REP-2200 [C] | **Poste à copie** : tenu à l'écran pour un lecteur par type ; tenu au noyau pour « @moi », sans essai d'écran [V]. **Poste détenteur** : non tenu (`projects.get` refusé, chargement sans fin, refus affiché) [V]. *Lecture seule imposée par le noyau* (D-UC08-2) : non construite [V : W2] |
| M3 | Une modification non autorisée est refusée par le noyau, expliquée et tracée | UC-08, UC-36, R-21 | **Tenu, sauf le rattachement d'une proposition à une réunion sans droit sur elle** (E2, §1.10) [V : RO2] ; `documents.applyDivergence` corrigé (`f12c67eb`) [V : F1] |
| M4 | Quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont absents, avec une note | D-UC08-3 (c) [D] | Tout est proposé ; refus expliqué et inscrit [V] ; à construire : T2a, T2b |
| M5 | Un champ calculé n'est modifiable ni à l'écran ni par l'API | UC-08, UC-11 | **Tenu** [V] |
| M6 | Visibilité ou modification réglée par champ ou par vue | lecture (ii) d'UC-08, ou R-21 | **Absent** [V] ; **écarté pour l'instant** par D-UC08-5 (A) et D-UC08-6 (A) [D] : limites écrites (T8) |
| M7 | Un invité voit la réunion où il est invité | R-48 [D] ; 10A [D] | Sur son poste : tenu, 10A appliqué [V : P1]. Sur le poste détenteur : lien direct seulement, 10A non appliqué (M1-g) [V : W3, C1] |
| **M8** | Une personne désignée sur une action qu'elle ne lit pas l'ouvre, avec ses documents liés, selon le mode choisi, **sur tout poste** | D-UC08-ACC, D-UC08-7 (1) [D] | **Non tenu** (rien n'est construit). Poste détenteur : `items.get` refusé. **Son poste : aucune copie de l'action ni des documents liés** [V : D1 : Zoé, copies `item:reunion` et `project:alpha` seulement ; Yves, aucune copie, `projects.list` refusé]. Tranches ACC-1 à ACC-5 (en file), ACC-6 à ACC-8 (bloquées) |

**Détail de M1** [V] :

| Code | Lecture | Ce qui fuit | Preuve | Traitement |
|---|---|---|---|---|
| M1-a | `projects.list` | description, fiche, comptes | `acces-resume-projet-partiel.test.ts` vert | **fermé** (`3c425fce`) |
| M1-b | `meetings.preparation` | actions, décisions du projet | C1, C2 rejouées à `dfacd919` : aucun secret (`c502f493` : secrets) | **fermé** (`f12c67eb`, `fuites-preparation-divergences`) |
| M1-c | `documents.divergences` | fiche du projet, objets illisibles | essai du chantier intégré | **fermé** (`f12c67eb`) |
| **M1-d** | **tout canal de la réunion** (inventaire du §1.3.1) : `meetings.get` ; écritures qui rendent le détail (`updateNotes`, `setMeetingType`, `schedule`) ; **écritures qui rendent un point ou l'ordre du jour (`addAgendaPoint`, `updateAgendaPoint`, `moveAgendaPoint`)** ; `createProposal`, `checkProposal` ; écritures qui rendent le compte rendu (`generateMinutes`, `saveMinutesDraft`, `publishMinutes`) | d1 à d7 ci-dessous | C1, C2, rv9 rejouées à `dfacd919` | d1, d2 et `addAgendaPoint` : chantier des fuites (intégré, `f12c67eb`) ; d1 : à ajuster (le titre est désormais rendu) ; d3 à d7 : **règle fixée** [D] (§2.3) : titres rendus, champs et indices retirés, compte rendu entier ; `fuites-reunion-reponses` |
| M1-e | copies partielles (`projects.list`, `items.get`) | copies du titulaire lues par un autre compte sans rôle | W5 (Yan) rejouée à `dfacd919` | **tranche T1e** (prête dès le moment A fait, §3) : même règle que les copies de réunion (`meetings/service.ts` l. 1418-1425) |
| **M1-f** | `history.list({ entityId })` sur le poste ; `GET /v1/history` servi par le point (`sync.remoteHistory`) | **f1, réunion** : `proposal_accepted` (référence et titre de l'élément créé, `itemRef`, `targetRef` des alertes) ; `agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed` (titre d'un point repris d'un élément) [V : C2, les quatre]. **f2, document** : `divergence_applied` (`data.from` et `summary` : valeur de la fiche, titre d'un élément illisible) | H1, H2 (poste détenteur), P1-MIA (son poste, point réel), C2, H3 ; rejouées à `dfacd919` | `fuites-historique-listes` (registre ; tour en cours dans l'arbre `wf_a5baaab1-a48-1`, **non intégré**) : `proposal_accepted` et `agenda_*` rendus tels quels (D-UC08-7 (1), D-UC08-8), `targetId`/`targetRef` des alertes illisibles retirés, `divergence_applied` réduit (f2) : **conforme aux décisions** (§2.3, C-6) |
| **M1-g** | `items.get` d'un élément créé par la réunion, sur le poste détenteur, par la permission dérivée « invité » | un invité qui lit une partie du projet lit un élément que sa règle masque | C1-CARA, C1-BEA ; leur copie au point ne le porte pas (P1) ; rejouées à `dfacd919` | décisions et actions créées : **FIP-a** (10A, en file) ; documents produits : **FIP-b** (Q-DOC, bloquée) ; conflit avec l'essai « invité relié » du chantier des fuites intégré (`tests/integration/acces-fuites-preparation-divergences.test.ts` l. 297) à régler (C-10) |

**M1-d, information par information** [V : sondes C1 et C2 ; Mia lit le seul type « réunion » ; Rémi lit et écrit ce
seul type ; poste détenteur ; relevés `v8-out-canaux-*.txt`, `v10-out-ecritures-*.txt`] :

| | Information | Où, dans la réponse | `c502f493` | `dfacd919` (3e et 4e tours intégrés) |
|---|---|---|---|---|
| d1 | État actuel d'un élément créé (titre, champs, référence) | `produced[]`, `proposals[].resultItem` | rendu (« SECRETE-APRES », « SECRETE-MODIFIEE », « SECRETE-CHAMP ») | **retiré** |
| d2 | Titre d'un élément voisin (alerte de similarité) | `proposals[].alerts`, `meetings.checkProposal`, `meetings.createProposal` | rendu (« SECRETE-VOISINE ») | **retiré** |
| d3 | Texte d'une proposition acceptée (titre et champs proposés) ; identifiant de l'élément créé | `proposals[].proposal.payload`, `.resultItemId` | rendu (« SECRETE-PRODUITE », « SECRETE-CHAMP », « SECRETE-DECISION ») | **rendu** |
| d4 | Valeurs actuelles d'un élément existant visé par une proposition de modification rattachée à la réunion | `proposals[].proposal.expected` ; `payload.title` quand le titre ne change pas (« SECRETE-CIBLE ») ; valeurs proposées (« SECRETE-NOUVEAU ») | rendu | **rendu** |
| d5 | Titre d'un élément repris à l'ordre du jour, et son identifiant | `agenda[].title`, `agenda[].itemId` (titre par défaut « réf. — titre », `meetings/service.ts` l. 649) dans `meetings.get`, `updateNotes`, `setMeetingType` ; **`title` et `itemId` de la réponse de `updateAgendaPoint` ; chaque point de la réponse de `moveAgendaPoint`** ; réponse de `addAgendaPoint` pour un élément illisible | rendu (« SECRETE-AGENDA », « SECRETE-AUTRE » ; `addAgendaPoint` : « SECRETE-CIBLE ») | **rendu**, sauf `addAgendaPoint` (refusé) |
| d6 | Compte rendu : référence, type, titre et faits clés de chaque élément créé **et de chaque élément existant modifié par une proposition acceptée**, tels qu'à la préparation ; propositions en attente (dont le titre d'une modification) et rejetées ; titres des points (sections « Ordre du jour », « Faits », « Points incertains ») | `minutesDraft.sections[]`, `minutesVersions[].sections[]` ; réponses de `generateMinutes`, `saveMinutesDraft`, `publishMinutes` | rendu (« SECRETE-PRODUITE », « SECRETE-CHAMP », « SECRETE-MODIFIEE », « SECRETE-CIBLE », « SECRETE-NOUVEAU », « SECRETE-MAJ », « SECRETE-AGENDA », « SECRETE-AUTRE ») | **rendu** |
| **d7** (nouveau) | Indices sur un élément visé illisible : il a changé ou a été supprimé depuis la proposition ; sa révision ; son identifiant | `proposal.stale` (recalculé à chaque lecture, `core/proposals.ts` l. 114-118), `proposal.baseRev`, `proposal.targetItemId`, et `proposal.resultItemId` d'une modification ou d'une transition acceptée | rendu : `stale` passe de `false` à `true` quand l'administrateur modifie l'élément visé ; `baseRev` = 1 | **rendu** (même relevé) |

- **Rédacteur de la réunion (Rémi)**. Seule `generateMinutes` relit l'état actuel des éléments : elle lit chaque élément
  créé ou modifié par une proposition acceptée par la session du module (`safeItem`, `meetings/service.ts`
  l. 446-452, appelé l. 1182) ; `buildMinutes` écrit `${item.ref} [Type] ${item.title}${faits clés}` (`src/core/meetings/minutes.ts`
  l. 88-97). Rémi reçoit ce texte en réponse (« SECRETE-APRES », titre changé après l'acceptation ; « SECRETE-CIBLE »,
  « SECRETE-NOUVEAU », élément modifié). `saveMinutesDraft` et `publishMinutes` ne relisent rien : ils rendent le
  brouillon. La préparation reste ouverte tant que le projet est actif et la réunion non annulée
  (`assertContentWritable`, l. 252-255 : seul l'état « annulée » est refusé ; `projects.ts` l. 186-190 : projet actif) :
  après la tenue et après une publication aussi. Le brouillon régénéré est ensuite rendu à tout lecteur de la réunion
  et à tout invité. Même relevé à `dfacd919` [V : C1, C2 rejouées].
- Pour Mia et Rémi, `items.get` de l'action créée, de la décision créée et des actions reprises : FORBIDDEN [V].
  `meetings.list` et `proposals.list` : FORBIDDEN (règle du projet). Aperçu par projet de `meetings.get` : `partial`.
- Ce que voit Mia **sur son propre poste** [V : P1-MIA, rejouée à `dfacd919`, identique à `c502f493`] : copies
  `item:reunion` et `project:alpha` ; **aucun secret dans la base locale entière** (toutes les tables) ;
  `meetings.get` local : FORBIDDEN ; seul `sync.remoteHistory` porte les secrets (« SECRETE-AGENDA »,
  « SECRETE-PRODUITE », « SECRETE-MODIFIEE », dans `data.summary`). Cause : la copie partielle ne porte que l'en-tête du
  projet et les éléments lus (`authority.ts`, `partialCopies`, l. 2016-2082 : projet candidat si `accountReach` = `partial`, objets servis si `accountReadsItem`).
- Ce que reçoivent les invités **sur leur poste** [V : P1] :
  - Bea (lit les actions, invitée) : liste des éléments créés réduite à l'action (la décision est retirée) ; compte rendu
    tel quel (« SECRETE-MODIFIEE », titre de la décision, y figure) ; ordre du jour neutre (« SECRETE-AGENDA » absent du
    document) ;
  - Cara (règle « @moi », invitée) : liste vide ; compte rendu tel quel ;
  - aucune proposition, aucun historique (`sync.remoteHistory` sans secret).
  - Cause : `guestProducedFiltered` (`authority.ts` l. 1827-1836) et `guestAgendaTitle` (`src/core/meetings/guest.ts`
    l. 30-37 : neutre dès que le point porte un `itemId`). Essai existant : `tests/integration/meetings-copies.test.ts`
    l. 380-434.

#### 1.3.1 Inventaire fermé des canaux d'une réunion (nouveau)

Source : toutes les clés `meetings.*` du catalogue (`src/core/access/catalog.ts` l. 237-268) et leurs réponses
(`src/core/contracts/api/meetings.ts` l. 400-425, 545-546) ; puis les autres méthodes dont la cible est la réunion
(cible `item('meetingId')`, `item()` ou `entity()` résolue à la réunion). La sonde C2 appelle chacune pour Rémi et Mia et
liste les clés `meetings.*` non appelées : `addAttachment`, `removeAttachment`, `restoreAttachmentFile` (fichier source
exigé), `config`, `validateConfig`, `examples`, `list`, `listInvited`, `getGuestCopy` [V : C2, ligne « couverture »].
Elles sont classées ci-dessous par le contrat et par C1 et P1.

| Méthode | Réponse | Cite un élément illisible ? | Rémi, `c502f493` [V : C2, rv9] | Rémi, `dfacd919` [V : C2 rejouée] | Règle de la v9 (§2.3) [P] |
|---|---|---|---|---|---|
| `meetings.get` | `MeetingDetail` | oui (d1 à d7) | 13 secrets | 11 secrets (d3 à d7) ; `produced[]` et `resultItem` vides | i1 à i7 (§2.3) ; `produced[]` et `resultItem` : titre consigné, sans champs |
| `meetings.updateNotes`, `meetings.setMeetingType` | `MeetingDetail` | oui | comme `get` | comme `get` | comme `get` |
| `meetings.schedule` | `MeetingDetail` d'une réunion neuve | non : points par défaut du type, sans élément (l. 539-551) | refusé dans la sonde (sans `typeKey`) | sans `typeKey` : refusé ; **avec `typeKey` : accepté** [V : RO1] | comme `get` (sans effet) ; écriture : **exception 3 de RO-a** (cible `newItem` d'un type réunion) |
| `meetings.preparation` | `Preparation` | oui | 8 secrets | aucun | intégré (`f12c67eb`) |
| `meetings.checkProposal` | `ProposalAlert[]` | oui (voisins) | 6 secrets | aucun | intégré (`f12c67eb`) |
| `meetings.createProposal` | `MeetingProposal` | oui (alertes) | 6 secrets | aucun hors son propre texte | intégré (`f12c67eb`) ; i2, i6 sans effet (proposition neuve) |
| **`meetings.addAgendaPoint`** | `AgendaPoint` | oui (élément repris) | titre rendu (« SECRETE-CIBLE ») | **refusé** (lecture exigée) | i5 (sans effet pour qui lit l'élément) |
| **`meetings.updateAgendaPoint`** | `AgendaPoint` | oui | « SECRETE-AGENDA », `itemId` | **rendu** | **i5** |
| **`meetings.moveAgendaPoint`** | `AgendaPoint[]` | oui | « SECRETE-AGENDA », « SECRETE-AUTRE », « SECRETE-CIBLE », `itemId` | **rendu** (deux secrets) | **i5** |
| `meetings.removeAgendaPoint` | `null` | non | `null` | `null` | — |
| `meetings.addParticipant`, `updateParticipant`, `removeParticipant` | `Participant`, `null` | non (nom, rôle, présence, compte relié ; contrat l. 84-99) | aucun secret | aucun | — |
| `meetings.addAttachment`, `removeAttachment`, `restoreAttachmentFile` | `Attachment`, `null` | non (nom, chemin, taille, empreinte ; contrat l. 117-131) | non sondé (fichier source) | non sondé | — |
| `meetings.acceptProposal`, `meetings.rejectProposal` | `{ proposal, item }`, `Proposal` | oui | **refusé** : la cible `entity()` d'une proposition se résout au projet ; seule une écriture des réunions sur tout le projet la couvre [V : A1, message « sur le projet « Alpha » — accordée seulement sur les objets de type « reunion » »] | Rémi : refusé [V : A1, RO2]. **Max** (portée `partial`, groupe `meetings` en écriture sur le projet) : **accepté**, l'acceptation crée l'action [V : RO2] | inchangé pour la lecture ; écriture : **exception 3 de RO-a** (groupe `meetings`), gardée pour Max (ligne C7b) jusqu'à Q-RO ; la réponse rend l'élément créé à qui ne le lit pas : E1 (C-11) |
| `meetings.generateMinutes` | `MinutesDraft` | oui (état actuel, d6) | 11 secrets dont « SECRETE-APRES » | 11 secrets | i7 tel quel (limite acceptée) ; D-UC08-7 (2), R1 [D] |
| `meetings.saveMinutesDraft`, `meetings.publishMinutes` | `MinutesDraft`, `MinutesVersion` | oui (texte du brouillon) | 11 secrets | 11 secrets | i7 tel quel |
| `meetings.list` | `MeetingSummary[]` | non (élément réunion, compteurs) | refusé (règle du projet) | refusé | — |
| `meetings.config`, `validateConfig`, `examples` | configuration | non | hors réunion | hors réunion | — |
| `meetings.listInvited`, `meetings.getGuestCopy` (`always`) | copies du poste | règle 10A appliquée au point [V : P1] | — | — | inchangé |
| `items.get`, `items.availableTransitions`, `items.update` de la réunion | `Item` de la réunion | non | aucun secret | aucun | — |
| `history.list({ entityId: réunion })` | événements | oui (M1-f) | `agenda_added`, `agenda_updated`, `agenda_moved`, `agenda_removed`, `proposal_accepted` (dont `targetId`/`targetRef` de l'action voisine [V : H3]) | mêmes | règle de `fuites-historique-listes` (§2.3) |
| `recordings.meeting`, `recordings.list({ meetingId })`, `recordings.captures` | enregistrements, transcriptions, accords | non : le module ne lit de la réunion que titre, date et participants (`recordings/service.ts` l. 443-452) ; l'assistant n'envoie que la transcription (l. 1319-1322) | aucun secret | aucun | — |
| `sync.remoteHistory` (poste), `GET /v1/history` (point) | événements | oui (M1-f) | P1 : trois secrets | mêmes | règle de `fuites-historique-listes` (§2.3) |
| Document de l'invité (point ; poste détenteur après T1g-n) | `GuestMeetingDocument` | compte rendu tel quel (10A) | P1 | P1 | inchangé (10A) |
| **`proposals.create`** (`sourceKind: 'meeting'`) *(ajouté en v8, défaut de l'annexe ; cible corrigée en v11)* | `Proposal` | oui : titre de l'élément visé (`payload.title`), valeurs proposées, `expected`, `toState` d'une **modification** ou d'une **transition** | non sondé par C2 ; sonde rv11 de la relecture : rendu à qui l'écrit sans le lire (E1) [V : annexe] | **cible : l'élément visé ou à créer, jamais la réunion** (`catalog.ts` l. 196-199). Rémi : modification et création d'action **refusées**, création d'un élément de type réunion acceptée ; Tia (écrit les actions, ne lit pas la réunion) : **acceptées et rattachées à la réunion** [V : RO2] | la proposition rendue **par les lectures de la réunion** suit i6 (`proposalFor`, détail) ; **la réponse de `proposals.create` elle-même n'est pas filtrée** par cette fiche : c'est E1 (C-11, ouvert), ligne C6b ; le rattachement sans droit sur la réunion : E2 (C-18) ; écriture : exception 3 de RO-a **seulement si la cible est un élément de type réunion** ; sinon, garde de lecture seule de RO-a (cas Tia) |
| **`recordings.startCapture`, `recordings.recordConsent`, `recordings.importAudio`** *(v8)* | état de capture, accord, import | non : le module ne lit de la réunion que titre, date et participants | aucune fuite trouvée [V : annexe, lecture du code, non rejouée] | idem | classées « sans élément » par l'essai |
| **Méthodes `moduleEntity` des enregistrements résolues à la réunion** (`transcript`, `previewExtraction`, `extractActions`, `previewSend`…, par `resolveRecordingsAccessTarget`) *(v8)* | transcription, aperçus | non : l'aperçu de l'assistant n'envoie que la transcription (l. 1319-1322) | aucune fuite trouvée [V : annexe, non rejouée] | idem | classées « sans élément » |
| **`items.transition`, `items.delete`, `items.restore` de la réunion** *(v8)* | `Item` de la réunion | non | aucune fuite trouvée [V : annexe, non rejouée] | **acceptés pour Rémi**, comme `items.update` [V : RO1, transition vers « tenue »] | classées « sans élément » ; écriture : **exception 3 de RO-a** |

**Règle de fermeture de l'inventaire (v8, G1)** [P] : l'essai classe **toute règle du catalogue (`ACCESS_RULES`) dont la cible se
résout à la réunion** (`item('meetingId')`, `item()`, `entity()`, `moduleEntity(…)` résolue à la réunion), et non plus
seulement les clés `meetings.*`. Une règle nouvelle non classée fait échouer l'essai. La liste des règles concernées est
établie par l'essai lui-même (parcours du catalogue et de `resolveRecordingsAccessTarget`), puis figée. **`proposals.create`** y
figure comme **canal** (sa réponse cite l'élément visé) et non comme règle dont la cible est la réunion : sa cible est l'élément visé
ou à créer (`catalog.ts` l. 196-199), et `CallTarget` ne porte ni `sourceKind` ni `sourceId` (`core/access/targets.ts` l. 56-65). G1
le classe « canal rattaché, cible hors réunion », sauf la création d'un élément d'un type réunion (cible `newItem` d'un type réunion).

- Messages d'erreur : `addAgendaPoint` d'un élément déjà inscrit rend `CONFLICT` « A-1 figure déjà… » (référence seule)
  à la tête ; refusé depuis `f12c67eb` [V : C2 rejouée]. Aucun message relevé ne porte un secret [V : C2].
- Mia (lecture seule) : toute écriture de la réunion lui est refusée [V : C2, `updateNotes` FORBIDDEN]. Ses canaux sont
  les lectures de ce tableau.

**M1-g** [V : C1, `c502f493` puis rejouée à `dfacd919`] : sur le poste détenteur, Cara (règle « @moi ») et Bea (type « action ») lisent par
`items.get` la décision créée par la réunion ; Cara lit aussi l'action créée. Leurs rôles ne le permettent pas. Le point
retire ces deux éléments de leur copie (P1). Gil (invité sans aucun droit) les lit aussi : c'est Q-14. Cause : `guestsOf`
(`meetings/guests.ts` l. 25-43) rend les invités de la réunion pour tout élément lié par `produced_by` ; `guestReadGranted`
(`reach.ts` l. 135-146) accorde sans regarder la portée du compte ; `check()` l'applique (`access/service.ts`
l. 598-611). Le chantier intégré `f12c67eb` s'appuie sur cette permission pour `meetings.get` et `meetings.preparation` (son essai
« invité relié à un compte (R-48, ADR-K11 (b)) : objets produits par sa réunion rendus comme sur la base » : Gus lit la
seule réunion par une portée objet, sa portée est donc `partial`).

**Sonde F1 (M3)** [V, `3c425fce`] : Red, lecture et écriture sur le seul document. `items.get(A-1)`, `items.update(A-1)`,
`projects.get` : FORBIDDEN. Mais `documents.applyDivergence` est accepté pour « objectif », « projet » et
« actions[A-1].titre ». Corrigé par le chantier des fuites (intégré, `f12c67eb`).

**Sondes M1-f** [V, `c502f493`, rejouées à `dfacd919` : identiques ; H3 nouvelle] :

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
- **H3** (poste détenteur, rejouée à `dfacd919` ; nouvelle). Mia lit le seul type « réunion ». `history.list({ entityId: <réunion> })` rend
  l'événement `meetings.proposal_accepted` d'une création acceptée sous un titre modifié (« Titre retenu MODIFIEE »), avec des
  clés `ref, title, summary, proposalId, itemId, itemRef, modified, alertsAtDecision` ; `alertsAtDecision` = `[{ kind:
  'duplicate_item', targetId: <identifiant de l'action voisine illisible>, targetRef: 'A-1', score: 1 }]`. **Le titre de l'action
  voisine n'y figure pas** : seuls son identifiant et sa référence fuient. `history.list({ entityId: <élément créé> })` : FORBIDDEN.
  Conséquence pour la matrice (§3.4) : la case « VOISINE absent » est vraie dès la tête et ne contrôle rien ; ce qui est exigé
  absent, ce sont `targetId` et `targetRef` des cibles illisibles.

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

### 1.4 Code existant (fichier:ligne à `dfacd919`)

Les fichiers modifiés depuis `c502f493` (`access/service.ts`, `meetings/service.ts`, `authority.ts`, `documents/service.ts`,
`sync/service.ts`) ont été relus à `dfacd919` : leurs lignes sont celles de la tête. Les lignes des fichiers inchangés ont été
contrôlées (`catalog.ts` l. 154-155, 206, 237-268, 569-573, 651-660 ; `reach.ts` l. 95-146 ; `api/meetings.ts` ;
`entities.ts` l. 555-605 ; `core/proposals.ts` l. 114-118 et 340-341 ; `minutes.ts` ; `method.ts` l. 49 ; `simple-1.3.0.ts` l. 31 et 88).

**Lecture des projets et filtrage.**

- `projects.list` est accordé « à toute portée » (`catalog.ts` l. 154). `decide()` ne l'accorde que par une permission
  sans règle (`decision.ts` l. 238).
- Filtre de `projects.list` (`access/service.ts` l. 759-777) : projet lu entier → résumé entier ; copie → résumé de la
  copie ; sinon `partialSummary` (l. 1306), seulement si `readsWithin` (l. 1193-1202) et au moins un élément lisible.
- `listsProject` (l. 1277-1280) et `listedMemo` (l. 1286-1291).
- Le point n'envoie que `{ projectId, name, methodPart }` et les éléments lus, et seulement si un élément est lisible
  (`authority.ts`, `partialCopies`, l. 2016-2082 : projet candidat si `accountReach` = `partial`, objets servis si `accountReadsItem`).

**Réunions** [V] :

- `meetings.get` (`meetings/service.ts` l. 468-489) : agenda, participants, pièces, propositions (`meetingProposals`,
  l. 427-444 : toutes les propositions de source « réunion », alertes, élément issu), éléments créés (`produced`,
  l. 454-457), brouillon et versions du compte rendu.
- **Ordre du jour** :
  - points par défaut du type insérés à la planification, `item_id` NULL, **sans événement par point** (l. 539-551) ;
    événement `meetings.scheduled` de la réunion dans la même transaction (l. 553-559) ;
  - `addAgendaPoint` (l. 599-673) : seul autre endroit qui insère un point (l. 657-668) ; titre par défaut
    `${ref} — ${title}` (l. 649) ; inscrit toujours `agenda_added` avec `itemId` (l. 670), et depuis la première version
    du module [V : `git log -S"'agenda_added'"`, `58d98cc0`] ;
  - `updateAgendaPoint` (l. 675-704) rend le point (`AgendaPoint`) ; un renvoi du titre inchangé n'écrit rien (l. 690, `changes`
    vide) ; `moveAgendaPoint` (l. 706-723) rend tout l'ordre du jour (`AgendaPoint[]`) ; `removeAgendaPoint` (l. 725-740) supprime
    la ligne (l. 731) et rend `null` ;
  - aucun autre fichier n'insère dans `meeting_agenda` [V : `grep "INTO meeting_agenda" src/`] ; la table est répliquée
    (`meetings/index.ts` l. 81).
- **Écriture du contenu** : `assertContentWritable` (l. 252-255) ne refuse que la réunion annulée (et le projet non actif,
  `projects.ts` l. 186-190) ; `assertAgendaWritable` (l. 258-261) refuse aussi la réunion tenue.
- **Compte rendu** : `generateMinutes` (l. 1173-1236) relit chaque élément issu d'une proposition acceptée (`safeItem`,
  l. 446-452, appelé l. 1182) ; `saveMinutesDraft` (l. 1238) et `publishMinutes` (l. 1340) ne relisent rien. `buildMinutes`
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
- **Cible et source de `proposals.create`** [V] : la règle est `firstOf[item('itemId'), newItem(projectId, targetTypeKey)]`
  (`catalog.ts` l. 196-199) : l'élément visé (modification, transition) ou l'élément à créer (création), jamais la réunion ;
  `CallTarget` n'a ni `sourceKind` ni `sourceId` (`core/access/targets.ts` l. 56-65) ; `sourceKind` est une chaîne libre envoyée par
  le client (`api/core.ts` l. 49) ; `ProposalService.create` ne contrôle de `sourceId` que son existence dans le projet
  (`core/proposals.ts` l. 140-143 : « La source doit appartenir au projet. »), ni son genre ni le droit de l'appelant sur elle ; pour
  une création, le contrôle des écritures de service prend `sourceId` comme objet (l. 200-205). Conséquence : E2 (§1.10).
- Acceptation : l'autorisation (`authorizeServiceWrite('decide', 'proposals.accept', …)`, `core/proposals.ts` l. 341)
  passe avant tout contrôle qui dépend du contenu ; seul « déjà traitée » (statut) la précède (l. 340). **Titre retenu** [V] : à
  l'acceptation d'une création, `title = overrides.title || payload.title` (l. 346) crée l'élément ; la proposition garde son
  `payload.title` (seuls le statut et `result_item_id` sont mis à jour, l. 388) ; l'événement `meetings.proposal_accepted`
  (`meetings/service.ts` l. 1119-1124) ne porte le titre **que dans le texte de son `summary`** (ses données : `proposalId`,
  `itemId`, `itemRef`, `modified`, `alertsAtDecision`) ; la seule source structurée du titre retenu est l'événement `created`
  de l'élément (`core/items.ts` l. 234-241, `data.title`).
- Document de l'invité : `guestDocument` (`meetings/service.ts` l. 1382), `buildGuestDocument` (`guest.ts` l. 74) ;
  clés : `meetingId`, `projectId`, `projectName`, `title`, `date`, `meetingTypeLabel`, `category`, `generalNotes`,
  `agenda`, `participants`, `attachments`, `produced`, `minutesDraft`, `minutesVersions`, `computedAt` [V : C1]. Le point
  filtre `produced` (10A, `guestProducedFiltered`, `authority.ts` l. 1827-1836) **pour la seule portée `partial`** (l. 1835 :
  `if (reach !== 'partial') return doc`) : un invité de portée `guest`, `none` ou `entire` reçoit la liste entière, documents
  compris ; un invité `partial` ne reçoit que ce qu'il lit (`accountReadsItem`), **documents produits compris**.
- Copies de réunion d'un autre compte : `guestCopies` (`meetings/service.ts` l. 1418-1434) ne rend rien si le compte choisi
  est un compte de l'espace autre que le titulaire du jeton (`sync_state.token_account`, l. 1421-1425). Les copies `item` et
  `project` (port `stationCopies`, `sync/copies.ts` l. 62-79) n'ont pas cette garde : c'est M1-e. Le même port sert trois
  lecteurs [V] : les lectures de copies du noyau (`projects.get`, `items.get` et leurs listes), le contrôle d'accès
  (`copyReadGranted` par `copiesPort` et `copyHeld`, `access/service.ts` l. 1353-1365) et **la garde d'écriture « copie reçue, en
  lecture seule »** (`core/handlers.ts` l. 113-121 : `itemCopy`, `projectCopy`). La même règle du titulaire est déjà écrite dans le
  module `sync` pour les lectures à la demande (`requireTokenHolder`, `sync/service.ts` l. 1698-1704).

**Historique** [V] :

- `history.list` : règle `firstOf: [project(), entity('entityId')]` (`catalog.ts` l. 206). Stockage : table `events`
  (`workspace/session.ts` l. 358), **en ajout seul** : déclencheurs `events_no_update` et `events_no_delete`
  (`src/backend/modules/core/migrations.ts` l. 145-152). Seul retrait : les genres propres au poste (`stationEventKinds`), à la remise d'une
  copie (`sync/station.ts` l. 146-160) ; seul le module des enregistrements en déclare (`recordings/index.ts` l. 108).
  Les événements d'une réunion ne sont donc jamais retirés.
- `meetings/service.ts` `record()` (l. 287-294) inscrit l'événement **sur la réunion**, avec un `summary`. Événements qui
  citent un autre objet :
  - `agenda_added` (l. 670) : titre du point, `itemId` — **le seul** qui porte `itemId` ;
  - `agenda_updated` (l. 701), `agenda_moved` (l. 720) : titre du point, `agendaId` seul ;
  - `agenda_removed` (l. 737) : titre et notes du point, `agendaId` ;
  - `proposal_accepted` (l. 1119-1124) : référence et titre de l'élément créé (dans le `summary`), `itemId`, `itemRef`,
    `alertsAtDecision[].targetId`/`targetRef` (ni titre, ni score textuel) ;
  - `proposal_rejected` (l. 1137) : titre proposé (contenu de la réunion).
- `documents/service.ts` l. 2376-2382 : `divergence_applied` sur **le document**, `summary` avec la provenance,
  `data.from`.
- Filtre à `dfacd919` : `filterHistoryEvents` (`access/service.ts` l. 1081-1098) trie **par entité de l'événement** seulement. Il
  ne retire rien de `summary` ni de `data`. Point : `filterHistoryForAccount` (l. 1107-1111) ; `authority.history`
  (`authority.ts` l. 611-636) sert `GET /v1/history`. Poste : `sync.remoteHistory` (`sync/service.ts` l. 1531-1568),
  capacité `always` (`catalog.ts` l. 569-573). **Chantier en cours `fuites-historique-listes`** (arbre `wf_a5baaab1-a48-1`,
  11 h 51 : `access/service.ts` +864/−15 ; arbre `wf_a5baaab1-a48-3`, sixième tour, en cours : +922/−15 à 12 h 48) : réduit les
  événements d'un objet lu sans tout le projet — `OBJECT_CONTENT_EVENTS` (l. 226 ; l. 229 dans le sixième tour),
  `reduceObjectEvents` (l. 1878 ; l. 1936), `reduceAcceptedProposal` (l. 1937 ; l. 1995) ; voir §2.3. Ces lignes bougent à chaque
  tour : P-8 à refaire.

**Filtre intégré (`f12c67eb`)** [V : `access/service.ts` l. 716-760] : `filterResult` a un cas pour `meetings.preparation`, `meetings.get`,
`meetings.updateNotes`, `meetings.setMeetingType`, `meetings.schedule`, `meetings.createProposal` (réponses objet) et
`meetings.checkProposal` (liste). **Aucun cas** pour `addAgendaPoint`, `updateAgendaPoint`, `moveAgendaPoint`, ni pour
le compte rendu. `filterMeetingDetail` ne touche ni `agenda` ni `proposal` (seulement `alerts`, `resultItem`,
`produced`). Lecture par lots : `itemReader` (privé, l. 810).

**Invités** [V] :

- `GUEST_READ_METHODS` (`reach.ts` l. 114-122) : liste positive (`items.get`, `items.availableTransitions`, `documents.get`, `documents.pathToOpen`, `documents.exportPdf`, `documents.previewPdf`, `documents.previewFile`), sans `meetings.get` ni `history.list`.
- `guestsOf` (`meetings/guests.ts` l. 25-43) : la réunion, ses éléments créés (`produced_by`), ses pièces.
- `guestReadGranted` (`reach.ts` l. 135-146) : aucune condition sur la portée du compte.
- Port des invités : `MeetingGuestPorts.guestsOf` et `guestDocument` (`modules/types.ts` l. 419-428). Aucun port ne rend
  « les réunions où ce compte est invité ». **Aucun port du module des documents ne dit si un objet est un document géré**
  (`modules/types.ts` l. 735-746 : `meetingGuests`, `linkEnds`, `stationCopies` seulement ; `documents/index.ts`, `documentsModule`
  à partir de la l. 183) ; le
  module des documents est monté dans tout espace (`modules/registry.ts` l. 32). `guestsOf` ne lit que les tables de la réunion,
  `links` et `access_accounts` (`meetings/guests.ts` l. 25-43).
- `meetings.listInvited` et `meetings.getGuestCopy` sont `always` (`catalog.ts` l. 267-268).

**Usages de `projects.get` comme test « lit le projet entier »** [V] :

| Fichier:ligne | Usage |
|---|---|
| `sync/service.ts` l. 803-822 et 2351-2368 | **plus d'appel `projects.get`** depuis `41a6bc9a` : `entireProjectsNow` lit `access.myPermissions().reach` (`entire`) |
| `extensions/service.ts` l. 1354, l. 1743-1752 | accord d'une extension ; `canReadProject` |
| `extensions/broker.ts` l. 402-408 | lecture de la fiche par une extension |
| `documents/export-view.ts` l. 77 | export d'une vue |
| `recordings/shares.ts` l. 221-225 | `readsProject` : décision lue dans l'aperçu |
| `access/service.ts` l. 531-534 | `accountReadsProject` (point : `authority.ts` l. 598, 1783, 2212) |
| `access/service.ts` l. 766, 783, 1016, 1164, 1179, 1278 | filtres, dépendances, compte des lecteurs, `listsProject` |
| `access/reach.ts` l. 62-66 | réception `entire` |

**Lecteurs de l'aperçu `access.myPermissions`** : recensement complet [V : `grep "myPermissions"` dans `src/backend` ;
tous les appels de `permissionFor`, `isAllowed`, `callIfAllowed`, `callOrIfAllowed` et `readProjectRights` dans
`src/renderer`].

| Lecteur (fichier:ligne) | Décision lue | T1a | T1c | T1g-n |
|---|---|---|---|---|
| `sync/service.ts` l. 2351-2368 (`entireProjectsNow`) | avec un compte : `reach` (`entire`) de l'aperçu ; **sans compte** (mode individuel ou aucun compte choisi) : décision de **`projects.get`** sur l'espace (l. 2359-2361) ; jamais `projects.list` (`41a6bc9a`) | — (T1a ne change ni `reach` ni `projects.get`) ; **ACC-2/ACC-5 ne doivent pas non plus les changer** | — | — |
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

- `check()` (`access/service.ts` l. 571-667) : `always` rend la main tout de suite (l. 581) ; sinon décision (l. 595),
  permission « invité » (l. 598-611), « copie » (l. 613-628), refus tracé (`recordDenial`, l. 658) ; refus identique réinscrit
  après 60 s (l. 92).
- `copyReadGranted` (`reach.ts` l. 177-210) accorde une cible d'espace dès qu'un projet est détenu en copie.
- `effective()` (l. 2267-2312) calcule une ligne **par règle du catalogue** et compte `counts` sur toutes. Il reflète la copie par projet, pas à l'espace. Il ne reflète jamais l'invité.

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
`RoleEditor.tsx` l. 107 ; `projectReach` (`reach.ts` l. 58) ; `readsWithin` (l. 1193) ; `validatePermissions`
(l. 1989). `ACCESS_RULES` (`access/service.ts` l. 74) porte toutes les clés.

**Essais qui lisent le statut ou les `counts`** [V] : `tests/unit/access.test.ts` l. 52 et l. 108 ;
`tests/integration/access.test.ts` l. 48 et l. 146 ; `tests/qualite/droits-propagations.spec.ts` l. 49 ;
`tests/qualite/droits-balayage.spec.ts` l. 36, 84 et 114.

**Avis de changement.** Chaque événement produit un avis `{ entityKind, entityId, projectId }`
(`workspace/session.ts` l. 372).

### 1.5 Essais exécutés

**À `dfacd919`, archive `/dev/shm/uc08v11/head`** [V] (relevés gardés hors dépôt : `…/scratchpad/patches17/v9/preuves/`, §7) :

| Sonde | Fichier | Relevé à `dfacd919` |
|---|---|---|
| **C2** (inventaire des canaux, poste détenteur) | `zz-uc08v10-ecritures.test.ts` | rejouée : résumé **identique** (`diff`) à celui du troisième tour des fuites à `c502f493` ; §1.3, §1.3.1 |
| **J2** (aperçu de `history.list`, Doc) | `zz-uc08v10-journal-doc.test.ts` | rejouée : identique (`cmp`) |
| **A1** (refus de `acceptProposal`) | `zz-uc08v10-accept.test.ts` | rejouée : identique (`cmp`) |
| **C1, P1** (canaux ; postes des lecteurs et des invités, point réel) | `zz-uc08v8-canaux.test.ts`, `zz-uc08v8-poste.test.ts` | rejouées : identiques (`cmp`) |
| **H1, H2** (historique) | `zz-uc08v6-hist.test.ts` | rejouées : identiques (`cmp`) |
| **W1 à W6** (aperçu, copies, invités) | `zz-uc08v5-w.test.ts` | rejouées : identiques, sauf W4 (`preparation` ne fuit plus : correctif intégré) |
| **H3** (nouvelle) | `zz-uc08v11-hist3.test.ts` | §1.3 : `alertsAtDecision` rend `targetId` et `targetRef` d'une action illisible, pas son titre |
| **D1** (v9) | `zz-uc08v11-designe.test.ts` | §1.3, M8 : Zoé (désignée, lit la réunion) : copies `item:reunion`, `project:alpha` ; Yves (désigné, aucun rôle) : aucune copie ; `items.get` des actions désignées refusé partout |
| **RO1** (v10, archive `/dev/shm/uc08v12`) | `zz-uc08v12-ro.test.ts` (copie : `…/scratchpad/uc08v10/`) | Rémi : écritures de l'élément réunion et `schedule` avec `typeKey` acceptées ; Basile : `entire`, décision illisible, action écrite ; Pia : aucune portée, tout lu et écrit (§0, base) |
| **RO2** (v11, archive `/dev/shm/uc08v13`) | `zz-uc08v13-ro2.test.ts` (copie et relevé : `…/scratchpad/uc08v11/`) | Rémi : `proposals.create` d'action refusé, de réunion accepté ; Tia : `proposals.create` d'action accepté et rattaché à une réunion qu'elle ne lit pas ; `sourceKind` libre ; Max (portée `partial`) : `acceptProposal`, `rejectProposal` acceptées (§0, base ; §1.10) |

**Reprises, anciennes** [V, non rejouées ici, même source ou source antérieure à `c502f493`] : S1 à S10, B1, B2 (`882c901e`) ;
F1 (`3c425fce`) ; simulations de T1a sur 77 fichiers (`3c425fce` : 632 essais, 3 échecs, `acces-copies` l. 81, 115, 154),
de T1g-n et de C-2 (`882c901e`). **Les trois simulations sont périmées pour T1a** (CS-1 corrigé, `acces-resume-projet` et
`fuites-preparation-divergences` intégrés depuis) : T1a les refait à la tête (§3, T1a).

**Non exécuté ici** [O] : aucun e2e. La sonde e2e de la v2 (Tia, Carla, Gil, `fc0f3a65`) reste la référence pour le
chargement sans fin et le refus affiché. Les pièces jointes (`addAttachment`…) ne sont pas sondées : classées par leur
contrat. Les écrans ne sont pas rejoués.

### 1.6 Branches non intégrées, chantiers en cours, registre (procédure P-8)

Contrôle refait le **2026-10-19, de 12 h 44 à 12 h 48**, à `dfacd919` [V]. **Il reste à refaire avant chaque tranche** : l'état a
changé trois fois pendant les révisions de cette fiche (dernier changement observé : nouvel arbre de FHL à 12 h 43).

**Écart assumé à P-8.** P-8 demande `git fetch --all --prune`. La consigne de lecture seule l'interdit. Contrôles faits à
la place : branches locales et de suivi, arbres de travail (lecture sans verrou : `git --no-optional-locks`), `git grep` des
noms de fonctions de cette fiche dans toutes les branches et tous les arbres.

**Branches** [V : `git for-each-ref` (154 références à 12 h 44 ; 153 à 11 h 35 ; 162 à 163 plus tôt dans la journée : des
branches d'arbres retirés ont disparu, une branche d'arbre nouveau est apparue), `git diff --name-only` du point de fusion de chacune] : aucune branche nouvelle depuis la v6. Non intégrées qui touchent les fichiers de cette fiche : `coord-csvtail`, `coord-k17`, `mc22-essai` (`access/service.ts`,
`authority.ts`, `core/proposals.ts`, `core/access/{index,masking}.ts` : masquage du graphe des dépendances, 2026-10-01),
`mc-essai-90` (`catalog.ts`, 2026-10-06). Aucune ne touche `filterHistoryEvents`, `filterHistoryForAccount`, `guestReadGranted`,
`meetingCopies`, `guestProducedFiltered`, `partialCopies` ni `history.list` [V]. `origin/claude/recette-windows` n'a aucun
ancêtre commun. **Aucune branche ni aucun arbre ne contient `designatedAccess`, `myDesignatedItems`, `requestItemAccess`,
`meeting_access_mode`, `guestRelation`, `proposalFor`, `producedFor`, `partialWriteRefused`, `copyCandidateProjects`,
`resolvesToMeeting`, `managedDocuments` ni `isManagedDocument`** [V : `git grep` de `src/` et `tests/` dans les 154 références
locales et de suivi, et `grep` dans les arbres de travail, à 12 h 44].

**Arbres de travail** [V : `git worktree list`, `git status` de chacun] :

| Arbre | Base | Chantier | État |
|---|---|---|---|
| `.claude/worktrees/wf_a5baaab1-a48-1` (**non verrouillé** à 12 h 44) | `dfacd919` | **`fuites-historique-listes`** (cinquième tour) | changements **indexés**, dernière modification le 2026-10-19 à 11 h 51 : `access/service.ts` +864/−15 ; **six** essais nouveaux, 2 139 lignes (`acces-fuites-{balayage-complet,balayage,charge-colonnes,historique,imports-apercu,listes}.test.ts`, dont `balayage-complet`, 559 lignes, modifié à 11 h 46) ; `OBJECT_CONTENT_EVENTS` l. 226, `reduceObjectEvents` l. 1878, `reduceAcceptedProposal` l. 1937 |
| `.claude/worktrees/wf_a5baaab1-a48-3` (verrouillé) | `dfacd919` | **`fuites-historique-listes`** (sixième tour) | **en cours** : créé à 12 h 43 avec le contenu de `a48-1` (fichiers identiques, `cmp`), modifié à 12 h 48 (`access/service.ts` +922/−15 : avertissements des exécutions d'assistant, `filterAssistantRun`, `proposalTitles` ; limites écrites) ; mêmes six essais ; `OBJECT_CONTENT_EVENTS` l. 229, `reduceObjectEvents` l. 1936, `reduceAcceptedProposal` l. 1995. **Règle d'historique inchangée depuis les tours précédents** : `proposal_accepted` et `agenda_*` rendus tels quels (`itemId`, `itemRef`, `modified`, référence et titre dans le résumé), seules les cibles d'alerte illisibles retirées (et leur compte dans le résumé), `divergence_applied` réduit ; essai `acces-fuites-historique.test.ts` l. 133-141 (attente l. 138 : données égales à l'original, `alertsAtDecision: []`) [V : lecture de l'arbre]. Les cellules A5, B4, C9 et F1 du §3.4 restent justes |
| `…/scratchpad/audit/wt-q` | `d848508a` (2026-10-14) | `coord-p6-sheetjs` (audit) | inactif depuis le 2026-10-14 ; modifie notamment `access/index.ts` et `modules/types.ts` : à revérifier par P-8 avant ACC-1, FIP-a et T1g-n, qui touchent ces fichiers |

Les arbres des tours précédents de `fuites-historique-listes` (`wf_bdcb406a-169-1`, `-169-15`, `wf_63d42a67-728-2`, `-5`) et les arbres
restés des chantiers intégrés (`wf_63d42a67-728-1`, `wf_3b489709-056-3`, `wf_58980922-ff9-3`, `wf_11fd408f-62e-1`, `-2`, `-5`, `-6`)
**n'existent plus** à 11 h 35 ; l'arbre de relecture `/dev/shm/review18-fhl`, vu par la relecture de la v10, n'existe plus à
12 h 44 [V : `git worktree list`, `ls /dev/shm`]. L'état change en cours de journée : P-8 est à refaire avant chaque tranche.

- **Un seul chantier en cours touche ces fonctions : `fuites-historique-listes`**, qui tient `filterHistoryEvents` et `filterResult`
  (et donc tout `access/service.ts` tant qu'il n'est pas intégré).
  Il ne touche ni `guestReadGranted`, ni l'ordre du jour, ni le compte rendu, ni `filterMeetingDetail`, ni les copies [V].
  **Il applique déjà les décisions du 18 octobre** pour l'historique (rendre les titres consignés, retirer les identifiants
  d'alertes illisibles) : la v8, qui lui transmettait une règle différente (`itemRef` retiré), contredisait l'état de l'arbre.
  Cette fiche n'ajoute **aucune** règle à ce chantier (§2.3, C-6).
- Les quatre tours de `fuites-preparation-divergences` sont intégrés ; ses restes inscrits au registre (l. 394-411) : report dans
  la fiche exigeant « Lire un projet », écriture sans lecture du document, valeur de la fiche dans l'historique du document
  (= `fuites-historique-listes`), coût des comptes partiels, natures `document` et `meeting` hors de `ServiceOperationKind`.
  E1 (§1.9) en est un cas hors documents.
- **Six méthodes de réunion** filtrées par `fuites-preparation-divergences` hors de son inscription : `meetings.get`,
  `meetings.createProposal`, `meetings.checkProposal`, `meetings.updateNotes`, `meetings.setMeetingType`,
  `meetings.schedule` [V]. À inscrire (C-6).
- Registre [V : l. 362-438] : `sync-finance-portefeuille` (l. 382), `fuites-preparation-divergences` (l. 403),
  `realign-magasin-sauvegardes` et `fuites-message-fournisseur` (l. 423) et `realign-copie-chaque-cycle` (l. 436) sont notés
  « intégrés ». **`sync-fichiers-hors-portee` (l. 362-369) et `acces-resume-projet` (l. 387-393) ne portent aucune mention
  « intégré »**, alors qu'ils le sont (`778db792`, `3c425fce`) : la coordination doit les noter (C-4). Le registre ne contient ni `fuites-reunion-reponses`, ni `fuites-invite-produits`, ni
  `acces-canaux-reunion` [V : grep] (C-6).

**Statuts contradictoires du registre** (à régler au moment A, P-10) [V] :

- `access/**`, `core/access/**`, `features/access/**` : `UC36.comptes-droits` (l. 186) IDENTITE, « en développement »,
  branche disparue ; K « actif » (l. 68) ; « IDENTITE et K clos, repris par COORD » (l. 380) ; `CONTRACTS.md` §1 :
  « **Chantier K** (seul) » pour les précisions.
- `permissions.ts` et `my-work/**` : IDENTITE (l. 186) et U (CH-48). `features/meetings/**` : U (CH-48).
- `modules/core/handlers.ts` et `core/projects.ts` : **aucune ligne** [V : grep].
- `tests/qualite/**`, `tests/unit/access.test.ts`, `tests/integration/access.test.ts` : aucune ligne [V : grep].
- Hypothèse de travail [H] : COORD tient `access`, `core/access`, le catalogue, `modules/core`, `modules/types.ts`,
  `meetings` (noyau), `sync-server/authority.ts` et la zone sync ; U tient les écrans.

### 1.7 Constat CS-1, zone sync (UC-42) : **corrigé** (`41a6bc9a`) ; ce qui en reste pour cette fiche

CS-1 (un poste qui détient une copie partielle se réaligne à chaque synchronisation et inscrit des refus `projects.get` au
Journal) est corrigé par `realign-copie-chaque-cycle` (approuvé au premier tour, intégré le 2026-10-18) [V : registre l. 432-438].

- **Mécanisme corrigé** [V : `sync/service.ts` l. 2351-2368] : `entireProjectsNow` lit `access.myPermissions().reach` (`entire`) au
  lieu de `projects.list` puis `projects.get` ; les copies sont exclues ; plus aucun refus tracé. Les relevés d'origine (S1 à S10,
  B1, `882c901e`) restent dans les preuves de la v7.
- **Restes inscrits au registre** : gain sans signal du point d'un projet détenu seulement en copie ; ligne reçue `pending` d'un projet
  en copie redemandée à chaque cycle (`contents.ts`).
- **Conséquences pour T1a** : la v7 en faisait une dépendance et la v8 gardait un essai « rouge si T1a sans CS-1 ». **Cela n'a
  plus d'objet** : la portée courante ne lit plus la décision de `projects.list`, donc T1a (qui la change) ne la touche pas.
  L'essai `acces-vue-partielle-sync` devient une **garde** (T1a ne réintroduit ni réalignement par cycle ni refus tracé) ; ses
  cas S7, S9-Carla, S10-Carla, simulés « rouges » sous T1a en v7, sont à **rejouer à la tête** [H : verts attendus].
- **Même règle pour ACC-2 et ACC-5** : aucune ne doit changer `reach` (`entire`), sous peine de rouvrir CS-1.
- **Effet sur T0** : le témoin e2e `uc08-copie-regle` consigne le nombre de `sync.realigned` sans l'asserter.

### 1.8 Constat CS-2, zone sync : le réalignement efface les sauvegardes automatiques — **corrigé** (`90850a5c`)

- **Preuve d'origine** [V : B2, `882c901e`] : un fichier posé dans `files/backup/auto/` disparaissait au réalignement légitime.
- **Traitement** : `realign-magasin-sauvegardes` est **intégré** dans `90850a5c` (registre l. 412-417 ; son message de commit ne
  le dit pas, découpage manqué) ; c'est la tranche T1b de la fiche `sync-documents`. **Restes inscrits** (l. 418-431) : pertes
  au réalignement d'un document ou d'un import fait sur ce poste, magasin de la copie servie non élagué. Aucune tranche de cette
  fiche n'en dépend ; l'essai de CS-1 garde son fichier témoin (R-14).

### 1.9 Constat E1 : écriture sans lecture (hors réunion, à transmettre)

- **Preuve** [V : C2-WIL, `c502f493`, rejouée à `dfacd919`] : Wil écrit les actions et les décisions, sans les lire (`items.get` :
  FORBIDDEN). `items.update` d'une action rend l'élément entier : titre (« SECRETE-CIBLE ») et champs (« SECRETE-NOUVEAU »).
- **Portée** : toute écriture qui rend l'objet écrit (`items.update`, `items.transition`, `proposals.accept`,
  `meetings.acceptProposal` pour un compte qui écrit les réunions sur tout le projet (Max, portée `partial`, reçoit l'action
  créée, qu'il ne lit pas [V : RO2]), **`proposals.create` d'une modification
  ou d'une transition** : titre de l'élément visé, valeurs proposées, `expected`, `toState`). Le contrat rend un `Item` non nul.
- **Textes** : R-21 : « Refus par défaut pour un accès non accordé ». Les rôles « écriture seule » sont prévus
  (`reach.ts` l. 15 ; `access/service.ts` l. 86). Aucun texte ne dit ce qu'un tel compte reçoit en réponse [O].
- **Traitement** : hors de cette fiche (aucune réunion en cause). La coordination le qualifie (C-11). `fuites-preparation-divergences`
  le nomme « point ouvert » pour la fiche du projet (§1.6). **La matrice de cette fiche ne tranche pas E1** : la réponse de
  `proposals.create` est relevée, non exigée (ligne C6b).

### 1.10 Constat E2 : rattachement d'une proposition à une réunion sans droit sur elle (nouveau, à transmettre)

- **Preuve** [V : RO2, `dfacd919`] : Tia lit et écrit le seul type « action », ne lit pas la réunion Copil (`meetings.get` :
  FORBIDDEN). `proposals.create` d'une modification de l'action A et d'une création d'action, avec `sourceKind: 'meeting'` et
  `sourceId` = Copil : **acceptés**. L'administrateur voit ensuite ces deux propositions parmi celles de Copil (`meetings.get`).
  `sourceKind: 'bidon'` est accepté aussi. Seuls refus : `sourceId` d'une réunion d'un autre projet (`VALIDATION`) et `sourceId`
  inconnu (`NOT_FOUND`).
- **Cause** [V] : `sourceKind` est une chaîne libre (`api/core.ts` l. 49) ; la cible contrôlée est l'élément visé ou à créer
  (`catalog.ts` l. 196-199) ; `ProposalService.create` ne contrôle de `sourceId` que son existence dans le projet
  (`core/proposals.ts` l. 140-143). Le détail de la réunion lit toutes les propositions de source « réunion » de cette réunion
  (`meetingProposals`, `meetings/service.ts` l. 427-428) ; la préparation du compte rendu les reprend (l. 1179 ; section « En
  attente »).
- **Effet** : un compte sans droit d'écriture sur une réunion écrit dans son contenu (liste des propositions, puis compte rendu
  préparé). Ce n'est pas une fuite de lecture ; c'est une **modification non autorisée** (M3). Elle vaut pour tout compte qui peut
  proposer sur un élément, partiel ou non. Aucun écran ni aucun module ne crée aujourd'hui une proposition de source « réunion »
  par `proposals.create` (seul `meetings.createProposal`, `meetings/service.ts` l. 1071) [V : `grep`].
- **Traitement** : hors des tranches de cette fiche. La coordination le qualifie (**C-18**, §4.3) ; `core/proposals.ts` est aussi
  touché par la tranche T0n de la fiche `sync-documents`. RO-a n'en dépend pas : elle ne lit jamais `sourceKind`. La matrice relève
  le cas (ligne C6b, Wil), sans l'exiger.

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point.** Un projet figure dans la liste d'un lecteur partiel si et seulement si le point
  lui en enverrait une copie : (`projectReach(...) === 'partial'` **ou** compte désigné sur au moins un élément dont le mode
  accorde la lecture, ACC-2 et ACC-5) et au moins un élément lisible (REP-2200 point 1 [C]).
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
- **Inventaire fermé.** Toute méthode `meetings.*` du catalogue **et toute autre règle du catalogue dont la cible se résout à la
  réunion** (`item('meetingId')`, `item()`, `entity()`, `moduleEntity(…)` résolue à la réunion : `recordings.*`, `items.*`), ainsi
  que **`proposals.create` comme canal de réponse** (sa cible est l'élément visé ou à créer, jamais la réunion, §1.4), est classée
  dans l'essai partagé (ligne G1) : « cite un élément », « sans élément », « refus exigé », « copie
  du poste ». Une règle nouvelle non classée fait échouer l'essai. Ajouter une méthode à la réunion oblige donc à dire sa règle.
- **L'historique d'un objet ne rend jamais plus que la lecture de cet objet au même compte.** Ce qu'un événement cite
  d'un autre objet suit la règle de cette information (§2.3).
- **Une lecture distincte pour la vue partielle** : `projects.partialView({ id })`, à la place du point 2 du REP-2200
  (C-1).
- **Permissions dérivées dans `check()`**, jamais dans un rôle. Une permission dérivée « invité » est une lecture et ne contourne
  jamais une règle de masquage du compte (10A, M1-g). **Exception décidée** : la permission dérivée « désigné » (ACC-2) peut
  ouvrir, selon le mode choisi, l'action sur laquelle le compte est désigné et ses documents liés, en lecture ou en lecture et
  modification (D-UC08-ACC [D]) ; jamais une création ni une suppression.
- **Un seul « lit ? » par compte** (v9, responsables fixés en v10) : un élément est lu par un compte s'il l'est par la décision
  ordinaire **ou** si le compte y est désigné avec un mode qui accorde la lecture. **ACC-2** crée cette fonction (`readsItem`) et
  la branche dans `check()`, `itemReader`, `readableItemsOf` et l'aperçu ; **ACC-5**, et lui seul, y branche `accountReadsItem`
  (le point : copies, document de l'invité), avec l'exclusion des éléments cachés par une règle (Q-11, Q-COPY) ; T2a la lit pour
  `access.myItemRights`. Sans elle, le poste détenteur et le poste de la personne désignée donneraient deux réponses (M8).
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
| `projects.list`, `projects.partialView` pour une personne désignée | ACC-2 | le projet est listé, réduit aux éléments désignés ouverts (mode lecture ou lecture et modification) ; `reach` inchangé | M8 ; I-h ; CS-1 |
| `access.myDesignatedItems` (nouvelle, « toujours permise ») | ACC-2 | les actions où le compte est désigné et dont il voit déjà le titre (mode ouvert, ou réunion lisible qui les cite) : référence, titre, mode, ouverte ou non | I-h (Q-VIS : le reste, ACC-7) ; sert « Mon travail » et la demande d'accès |
| aperçu de l'espace | T1a | `projects.list` : `granted` quand la garde l'accorde. `history.list` : règle du §2.1 | même fonction que `check()` |
| `history.list({ projectId })` | **T1c** | accordée pour un projet de la liste ; filtre de `fuites-historique-listes` | M1-f [V : H1 simulé] |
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

**Règle fixée par le propriétaire** [D] (D-UC08-7 (1), D-UC08-8 (b) avec D-UC08-ACC, §1.1) : le lecteur de la réunion voit
**le compte rendu en entier et le titre des éléments de la réunion** ; il **n'ouvre pas** un élément qui ne le concerne pas,
« sauf s'il y est désigné ». Traduction technique [P], avec l'interprétation I-a (§1.2) :

> **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément.** Le texte que la réunion a elle-même consigné est rendu
> tel quel : titre d'un point, notes, motif, titre proposé, titre de l'élément visé tel que la proposition le consigne, titre
> retenu à l'acceptation tel que l'événement `created` de l'élément l'a inscrit. **Exceptions, qui décrivent l'élément et non la
> réunion** : les champs et valeurs proposés pour un élément que le compte ne lit pas (i2, i6). Tout ce qui vient de l'élément
> lui-même (champs, état actuel, révision, indicateur « périmée », valeurs avant) est retiré tant que le compte ne lit pas cet
> élément. L'identifiant et la référence d'un élément dont le titre est rendu le sont aussi (ils servent à demander l'accès,
> ACC-3) ; l'ouverture est refusée par `items.get`.

| Information | Compte qui ne lit pas l'élément | Réponses des méthodes de la réunion (§1.3.1) | Historique, poste et point | Copie du poste du lecteur | Document de l'invité (point ; poste détenteur après T1g-n) | Responsable |
|---|---|---|---|---|---|---|
| i1. Élément créé par la réunion | **titre consigné rendu** (celui de l'événement `created` : titre retenu à l'acceptation) ; référence rendue ; champs et état actuel retirés ; non ouvrable | `produced[]` et `proposals[].resultItem` (création) : **entrée réduite de forme `Item`** (modèle `itemFromCopy`, `core/items.ts` l. 75-96 : `fields` vide, `state` et `phase` nuls, dates vides) portant le titre consigné (aujourd'hui l'entrée est retirée : **à ajuster**) | `proposal_accepted` **rendu tel quel** (`itemId`, `itemRef`, référence et titre dans le résumé) ; seules les cibles d'alerte illisibles sont retirées (i4) : **règle de `fuites-historique-listes`, déjà dans son arbre** | non copié | liste filtrée (10A) ; **documents produits : selon Q-DOC** (I-g ; aujourd'hui filtrés au point, lisibles sur le poste détenteur) | `fuites-reunion-reponses` (`producedFor`) ; `fuites-historique-listes` ; FIP-a ; FIP-b (Q-DOC) ; T1g-n |
| i2. Proposition de création acceptée | titre proposé **rendu** (`payload.title`) ; **champs proposés retirés** (`payload.fields` vide) ; `resultItemId` rendu | `proposals[].proposal` | `proposal_rejected` rendu | non copié | non remise | `fuites-reunion-reponses` (`proposalFor`) |
| i3. Proposition de création en attente ou rejetée | rendue en entier (contenu de la réunion : aucun élément n'existe) | rendue | `proposal_rejected` rendu | non copié | non remise | inchangé |
| i4. Élément voisin cité par une alerte de similarité | **retiré** (le voisin n'est pas un élément de la réunion) | retiré (4e tour intégré, inchangé) | `alertsAtDecision` : **`targetId` et `targetRef` des cibles illisibles retirés** [V : H3 : ils fuient à la tête] | non copié | non remis | 4e tour ; `fuites-historique-listes` |
| i5. Élément existant repris à l'ordre du jour | **titre du point rendu tel que la réunion l'a écrit** (« A-1 — titre ») ; `itemId` rendu ; notes et marque « incertain » rendues ; élément non ouvrable | `agenda[]`, réponses `AgendaPoint` et `AgendaPoint[]` : **aucun filtre** (plus de titre neutre pour le lecteur) | `agenda_added`, `_updated`, `_moved`, `_removed` **rendus tels quels** | non copié | **neutre pour l'invité (Q-3, inchangé)** | aucun changement pour le lecteur ; invité inchangé |
| i6. Élément existant visé par une proposition de modification ou de **transition** | **titre de la proposition rendu** ; **`expected`, `payload.fields`, `toState`, `baseRev` à `null`, `stale` à `false`** ; nature, statut, décideur, motif rendus ; `targetItemId`, `resultItemId` rendus ; `resultItem` à `null` | `proposals[].proposal` | — (aucun événement) | non copié | non remis | `fuites-reunion-reponses` (`proposalFor`) |
| i7. Compte rendu (brouillon, versions, réponses de la préparation, de l'enregistrement, de la publication) | **tel quel, en entier** [D] | tel quel | — | non copié | tel quel (10A) | inchangé |
| i8. Valeur de la fiche, élément illisible cité par un écart de document | fiche ou élément illisible : **retiré** (aucun texte ne le rend visible) | — | `divergence_applied` : provenance, `from`, `key`, `to` retirés, résumé neutre | — | — | `fuites-historique-listes` (même règle que `documents.divergences`, intégrée) |

**Désigné sur l'élément** (D-UC08-ACC) : un compte désigné sur une action lit cette action, et ses documents liés, **si le mode
choisi l'accorde** (lecture, ou lecture et modification) ; la décision d'accès est alors positive, et toutes les lignes ci-dessus
rendent l'élément **inchangé** (comme pour un compte qui le lit). Mode « demande d'accès » : tant que l'administrateur n'a pas
accordé, la ligne s'applique telle quelle (titre visible, élément non ouvrable) et la fiche offre « Demander l'accès » (ACC-3).

**Historique : cette fiche ne transmet plus de règle** (CTRL-5, une seule fonction, un seul responsable). Le chantier
`fuites-historique-listes` (registre l. 439-444) a, dans ses arbres en cours (`wf_a5baaab1-a48-1`, puis `wf_a5baaab1-a48-3` pour son sixième tour, à 12 h 48), la règle des décisions du 18 octobre :
`proposal_accepted` et `agenda_*` rendus tels quels, cibles d'alerte illisibles retirées, `divergence_applied` réduit [V : § 1.6].
La v8 lui demandait de retirer `itemRef` ; **c'était contraire à son arbre et à la décision** (la référence et le titre sont dans le
résumé, I-a). Les cellules « historique » de ce tableau et de la matrice (§3.4 : A5, B4, C9, F1) **décrivent la sortie de ce
chantier et la contrôlent** ; elles ne lui prescrivent rien. Si son tour suivant la change, on change la cellule, dans un
commit de l'essai seul.

**Une seule fonction par information** [P] (`src/backend/modules/access/citations.ts`, fonctions pures, sans base) :

- `proposalFor(proposal, reads)` : i2 et i6 (retrait des champs et des indices, titre gardé), pour toute proposition rendue
  par une lecture ou une écriture de la réunion (détail, réponse de `createProposal`). **Pas pour la réponse de
  `proposals.create`** : elle est rendue à celui qui écrit, c'est E1 (C-11, ouvert) ;
- `producedFor(entry, creationTitle, reads)` : i1, entrée réduite au titre consigné ; `creationTitle` est fourni par la fonction
  de lecture du service (ci-dessous) ;
- `agendaPointFor(point, reads, audience)` : i5, **utile seulement pour l'invité** (audience « invité », Q-3) ; pour le lecteur,
  identité ;
- textes neutres (invité, éléments retirés) : constantes du même fichier, relues par `docs/ergonomie/TON.md`.

`reads` est l'interface de lecture (`itemReader`, `item(id) → boolean`), passée par `access/service.ts` ; elle dit aussi si le
compte est **désigné** sur l'élément et si le mode lui accorde la lecture (ACC-2, `designatedReadGranted`).

**Source du titre consigné d'un élément créé** (défaut majeur de la relecture de la v8) [P, faits vérifiés §1.4] :

- Ce titre n'est **pas** dans la proposition acceptée (elle garde `payload.title`, le titre proposé), **pas** structuré dans
  `proposal_accepted` (texte du résumé seulement), **pas** dans l'élément (son titre actuel peut avoir changé : « APRES »).
- **Source retenue : l'événement `created` de l'élément** (`entity_kind = 'item'`, `action = 'created'`, `data.title`, `core/items.ts`
  l. 234-241), qui porte exactement le titre avec lequel l'élément a été créé, c'est-à-dire `overrides.title || payload.title`
  (`core/proposals.ts` l. 346). Il est immuable (historique en ajout seul : déclencheurs `events_no_update` et `events_no_delete`,
  `src/backend/modules/core/migrations.ts` l. 149-152) et lu par l'index `events_entity (entity_id, seq)` (l. 146).
- **Lecture** : une requête par réponse, par lot d'identifiants (`SELECT entity_id, data FROM events WHERE entity_kind = 'item'
  AND action = 'created' AND entity_id IN (…)`), dans `access/service.ts` ; `citations.ts` reste pur. Sans événement trouvé (cas non attendu :
  l'historique est en ajout seul) : le titre de la proposition (`payload.title`) pour `resultItem` ; pour une entrée de `produced[]` sans
  proposition, l'intitulé neutre « Élément créé par la réunion, non visible pour votre compte ».
- **Aucun changement de `meetings/service.ts`, aucun contrat, aucune migration** : l'événement existe déjà. L'autre choix
  (inscrire le titre dans les données de `proposal_accepted`) exigerait de modifier une fonction du module des réunions et
  laisserait les événements déjà inscrits sans titre ; il est écarté [P, C-15].
- Conséquence : un renommage ultérieur de l'élément (APRES) n'apparaît **que** dans le compte rendu préparé après (i7, R1), jamais
  dans `produced[]`, `resultItem` ni l'historique.
- **La matrice contrôle par chemin** (§3.4, B1) : titre exigé dans `produced[*].title` et `proposals[*].resultItem.title`, champs
  absents de ces deux chemins, APRES absent de tout chemin hors `minutesDraft` et `minutesVersions`. Une recherche « dans le JSON
  entier » ne suffit pas : MODIFIEE et PRODUITE figurent aussi dans le compte rendu et dans `proposals[*].proposal.payload.title`.

**Règles d'application** :

- Un compte qui lit l'élément, ou tout le projet, ou qui est désigné avec un mode qui accorde la lecture, reçoit la réponse
  inchangée (essai `toEqual` sur la réponse entière).
- Les événements déjà inscrits sont réduits **à la lecture** : aucune réécriture de `events`.
- Aucune forme de réponse ne change : `AgendaPoint.itemId: string | null`, `Proposal.resultItemId`, `targetItemId`, `baseRev`,
  `expected`, `toState` admettent `null` ; `stale` est un booléen [V : `api/meetings.ts` l. 70-82, `entities.ts` l. 555-605]. L'entrée
  réduite de `produced[]` (i1) garde la forme `Item` (modèle `itemFromCopy`) : **vérifier qu'elle passe le schéma** (premier pas de
  la tranche, essai unitaire) [H].
- **Garde contre l'écrasement du titre** (défaut de l'annexe de la v7, i5) : le lecteur voit le vrai titre d'un point repris, le
  champ « Renommer » n'est plus prérempli d'un intitulé neutre pour lui. **À la tête**, `updateAgendaPoint` ne réécrit rien si rien ne
  change (`meetings/service.ts` l. 690) [V]. Un essai le fige (ligne C4b) ; pour l'**invité**, qui ne peut pas écrire, le cas ne se
  pose pas.
- Aucune provenance de point n'est plus nécessaire pour le lecteur : **la fonction `agendaProvenance` et sa garde
  « `meetings.scheduled` » ne sont plus requises** ; elles ne servent que si l'alignement de l'invité (§4.4) est décidé.

### 2.4 Contrats partagés touchés, avec leur responsable

| Contrat ou fichier partagé | Responsable écrit | Tranche | Nature |
|---|---|---|---|
| `src/core/contracts/api/core.ts` | Coordination (`CONTRACTS.md` §1) | T1a | **Additif** : `projects.partialView`, `z.strictObject({ id: idSchema })`, résultat `ProjectPartialView` |
| `src/core/contracts/entities.ts` | Coordination | T1a | **Additif** : `ProjectVisibility`, `ProjectSummary.visibility?`, `ProjectPartialView` |
| `modules/core/handlers.ts`, `core/projects.ts` | aucune ligne ; COORD [H] — C-3 | T1a | gestionnaire ; `projectProjection()` |
| `src/core/access/catalog.ts` | « Chantier K (seul) », K clos → COORD — C-3 | T1a, T1g-n, ACC-2, T2a, ACC-3, RO-a | T1a : `projects.partialView`. T1g-n : deux lectures `derived` (invité). ACC-2 : la marque `derived: 'designated'` (lecture, et modification), `access.myDesignatedItems` (`always`). T2a : deux `always`. ACC-3 : `access.requestItemAccess` (`always`). RO-a : aucune entrée nouvelle. **Plafond `always` : de 61 à 65** (`tests/unit/access.test.ts` l. 80-108, motif écrit) |
| `src/core/access/decision.ts` | IDENTITE ou COORD — C-3 | T1g-n, ACC-1, ACC-2 | une condition dans `selectorCovers` (les règles `derived` ne sont couvertes par aucun sélecteur) ; ACC-1 : fonction pure `designatedOn(item, accountName, method)`, qui lit **une seule constante** `DESIGNATION_FIELDS` (champ du rôle `assignee` des types porteurs du trait `action`, I-b) ; ACC-6 ne change que cette constante |
| `src/core/contracts/api/access.ts` | module `access` (C-3) | T1g-n, T2a, ACC-1, ACC-2, ACC-3 | T1g-n : statut `derived`, champ `derived?` d'`access.catalog`. T2a : `access.myItemRights`, `access.myTypeRights`. ACC-1 : `access.designatedAccessSetting` (lecture et écriture, administrateur). ACC-2 : `access.myDesignatedItems`. ACC-3 : `access.requestItemAccess`, `access.listAccessRequests`, `access.decideAccessRequest` |
| `src/core/contracts/api/meetings.ts` | COORD [H] — C-3 | T1g-n, ACC-1 | T1g-n : `meetings.listGuestViews`, `meetings.guestView`. ACC-1 : `meetings.setDesignatedAccess({ meetingId, mode })` ; champ `designatedAccessMode` du détail |
| **`src/backend/modules/types.ts`** (`MeetingGuestPorts`, ports des modules) | COORD (contrat des ports) ; aussi touché par `sync-documents` T1d et `connecteurs-familles` CF-R, CF5 (autres fiches, en série) | FIP-a, puis T1g-n, puis ACC-1 | **Additif** : `guestRelation(session, objectId, accountId)` → `'meeting' \| 'attachment' \| 'produced' \| null` (C-10) ; **port nouveau `ManagedDocumentPorts.isManagedDocument(session, itemId)`** et champ `BackendModule.managedDocuments?`, fournis par le module des documents (critère de `docContext`, I-g) : `access` en tire `produced_document` ou `produced_item` (FIP-a) ; `meetingsOfGuest(session, accountId)` (T1g-n) ; ACC-1 : port `designatedAccessModeFor(session, itemId)` (mode applicable à un élément : le plus fermé des réunions qui le citent, sinon réglage de l'équipe) |
| **`src/backend/sync-server/authority.ts`** | K repris par COORD [H] — C-3 | **ACC-5** (`partialCopies`) ; FIP-b (`guestProducedFiltered`, bloquée par Q-DOC) | fonctions du point, sans contrat ni protocole ; en série avec les tranches T4 et T5 de la fiche `sync-documents`, qui y touchent aussi (P-8 avant chaque tranche). FIP-a ne le modifie pas |
| `src/backend/modules/documents/index.ts`, nouveau `src/backend/modules/documents/managed.ts` | module des documents : FORMATS ou L, repris par COORD [H] — C-3 | **FIP-a** | déclaration et prédicat du port `managedDocuments` ; `documents/service.ts` non modifié ; `documents/index.ts` aussi touché par `sync-documents` T3 et T4 (`refusedWrites`, autre fiche, en série) |
| `src/backend/modules/sync/copies.ts` (port `stationCopies`) | K repris par COORD [H] — C-3 | **T1e** | garde du titulaire du jeton, sans changement de contrat ; change aussi la réponse de la garde d'écriture « copie reçue » pour un autre compte choisi (T1e) |
| `src/core/contracts/method.ts` | Coordination | aucune | **plus nécessaire** : D-UC08-5 (A) et D-UC08-6 (A) écartent les propriétés par champ et par vue |
| Protocole de synchronisation | K / COORD | aucune | ACC-5 sert les mêmes documents `project` et `item` : `x-pos-caps` inchangé ; T4 et T5 (v7) supprimées |
| Migrations | — | aucune pour T0 à T3 | **ACC-1** : table `meeting_access_mode` (`meetings/migrations.ts`, déclarée répliquée dans `meetings/index.ts`) et réglage d'équipe (`access/migrations.ts`, ou capacités partagées selon C-13) ; **ACC-3** : table `access_requests` (`access/migrations.ts`). Réplication : **recommandée, indispensable à ACC-5 et ACC-3** (C-13) |

Hors de cette fiche : `fuites-historique-listes` (registre) touche `access/service.ts` ; `fuites-reunion-reponses` touche
`access/service.ts` et `access/citations.ts`, sans contrat ; aucune forme de réponse ne change (§2.3).

Règle de travail : un commit de contrat seul d'abord, inscrit au journal `CONTRACTS.md` §8. Un seul responsable modifie un
contrat à la fois. **`fuites-historique-listes` (en cours), `fuites-reunion-reponses`, FIP-a, FIP-b, T1a, T1c, T1g-n, ACC-1,
ACC-2, RO-a, ACC-5, T2a, ACC-3, RO-b, RO-c, ACC-6, ACC-7 et ACC-8 touchent `access/service.ts` : ils passent en série.**

### 2.5 Compatibilité avec les postes et les points anciens

- **T0, T1b, T1g-e, T2b, T2c, T3** : écrans seulement.
- **T1a** : lectures seulement. Le point sert les mêmes copies [V code]. Le poste ne change pas sa portée servie : depuis `41a6bc9a`,
  `sync` lit `access.myPermissions().reach` (`entireProjectsNow`, `sync/service.ts` l. 2351-2368) et non plus l'aperçu de
  `projects.list`. `visibility` et `projects.partialView` sont additifs.
- **T1c** : lecture locale seulement.
- **`fuites-historique-listes`** : le filtre corrigé sert aussi `GET /v1/history`. Un poste ne peut pas corriger ce que sert
  un **point ancien** : la correction vaut quand le point est mis à jour. À dire dans la note de version. Les réponses
  des écritures de la réunion (`fuites-reunion-reponses`) sont filtrées sur le poste qui les sert : aucun effet du point.
- **FIP-a** : décision locale du poste détenteur ; le point ne change pas. **FIP-b** (après Q-DOC) : si le point change
  (`guestProducedFiltered`), un point ancien garde l'état d'aujourd'hui.
- **T1e** : lecture locale des copies ; aucun effet du point ; un poste ancien garde M1-e.
- **T1g-n** : lectures locales ; port additif ; `derived` ne circule pas entre postes.
- **T2a** : lectures « toujours permises ». **RO-a, RO-b** : décision locale du noyau, au poste comme au point ; un point ancien
  peut accepter encore les écritures d'un lecteur partiel qu'un poste à jour refuse [H : le point applique-t-il la garde aux opérations
  reçues d'un poste ancien ? à contrôler au premier pas de RO-a, `check()` l. 571 et `receivedReplayCovers`].
- **ACC-1** : migration ; réplication (C-13). **ACC-2, ACC-3** : lectures et écritures locales de décision ; le mode et les demandes
  circulent comme le décidera C-13. **ACC-5** : le point sert, à un poste qui annonce `partial-v2`, les mêmes documents `item`
  qu'avant, en plus grand nombre ; un poste ancien les reçoit sans rien perdre ; un point ancien ne les sert pas (limite dite à
  l'administrateur).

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
  rendent `{ known: false }`. **Identifiants** : `itemId` d'un point, `resultItemId` et `targetItemId` **sont rendus** (leur titre l'est,
  §2.3) ; seuls `baseRev`, `expected` et `toState` sont à `null` pour un élément illisible (i2, i6).
- **Ordre de la liste** : tri par nom puis identifiant (l. 685-687), gardé.
- **Statut du projet** : décidé (I-3 : « A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. »).
- **Règle « @moi »** : compare le nom du compte à des champs libres (`decision.ts` l. 81-95). Limite existante.
- **Poste partagé et copies (M1-e)** : refléter la copie dans l'aperçu exact rendrait la fuite officielle. T1a attend
  **T1e** (prête dès le moment A fait, §3). Après T1e, un autre compte choisi reçoit `NOT_FOUND` en écrivant sur l'identifiant
  d'une copie, comme pour un identifiant inconnu : la réponse ne révèle plus la copie du titulaire.
- **Historique (M1-f)** : ouvrir `history.list({ projectId })` au lecteur partiel avant `fuites-historique-listes` rendrait la
  fuite officielle [V : H1 simulé, H3 : `targetId`/`targetRef`]. D'où T1c, séparé, après ce chantier.
- **Invité sur le poste détenteur (M1-g)** : T1g-n et T1g-e attendent FIP-a. Sans lui, ouvrir une réunion invitée depuis
  l'écran de T1g-e ferait lire par `items.get` une décision ou une action que la règle du compte masque. Un document produit que
  la règle masque reste lisible sur le poste détenteur (état d'aujourd'hui) jusqu'à la réponse à Q-DOC (FIP-b).
- **Personne désignée (ACC-2, ACC-5)** : la désignation est un nom libre ; qui peut modifier une action peut s'y désigner (§2.8). La
  copie servie au poste ne contient que l'action et ses documents liés ; elle est retirée dès que la désignation, le mode ou la
  réplication du mode changent. Le point lit le mode dans sa base (C-13) : **si le mode ne parvenait pas au point, ACC-5 ne servirait
  rien (fermé par défaut)**, jamais trop.
- **Lectures « invité seulement » (T1g-n)** : sans marque, un rôle « toutes les capacités » les couvrirait
  (`selectorCovers` l. 67-68). La marque `derived` ferme ces voies. **L'aperçu suit la garde** : `denied` pour un compte
  qu'aucune réunion n'invite (R-21 ; `counts.granted` inchangé pour Ève et Lou).
- **Contrôle local** : contournable par qui détient les fichiers (limite d'UC-36).
- **Charge** : décision par `decideFor` quand seul le sens sert ; permission dérivée évaluée seulement après un refus
  ordinaire ; citations relues par lots (`itemReader`) ; **titres de création : une requête par réponse, par lot** (index
  `events_entity`) ; désignation : évaluée seulement pour un compte qui n'est pas déjà lecteur de tout le projet, mémorisée par appel
  (la désignation est cherchée dans le champ désignant, I-b : requête bornée au projet) [H : à mesurer par l'essai de charge de
  T1a, 20 projets × 100 éléments]. `meetingsOfGuest` : une requête par compte, mémorisée par appel.
- **Revue indépendante** obligatoire pour T1e, T1a, T1c, T1g-n, ACC-2, ACC-3, ACC-5, ACC-8, RO-a, RO-b, RO-c, T2a,
  `fuites-historique-listes`, `fuites-reunion-reponses`, FIP-a et FIP-b.

### 2.7 Hors ligne, conflits, réalignement, Windows

- **Hors ligne** : toutes les lectures de T0 à T3 sont locales.
- **Droits ou objet changés entre l'affichage et l'enregistrement** : le noyau décide à l'écriture (M3). T1b relit la
  vue sur les avis du projet, `access_*` et `workspace` ; T1g-e sur `meeting*`, `item`, `access_*`, `workspace` ; T2b sur
  tout avis de l'objet. Réalignement : avis émis ou non, à vérifier par l'essai de T2b [H].
- **Conflit d'écriture concurrente** : inchangé (`rev`). Le brouillon du compte rendu garde sa fusion à trois points
  (aucun écrasement silencieux, `meetings/service.ts` l. 1224-1237).
- **Titulaire du jeton** : les boucles de `sync/service.ts` (l. 803-822, 2351-2368) ne tournent que pour le titulaire choisi.
  Défauts : CS-1 et CS-2, **corrigés** (`41a6bc9a`, `90850a5c`).
- **Windows** : aucun code propre à Windows. Chaque tranche ajoute ses e2e à la recette hébergée. Une exécution demande
  l'accord de coût déjà donné (« go pour les github actions », 2026-10-15) et une facturation en état de marche [O].

### 2.8 Limites de la conception (à écrire dans les guides, C-4)

- **Pas de droits par champ pour l'instant** [D : D-UC08-5 (A)]. Un compte qui lit un élément en lit tous les champs ; un
  compte qui peut le modifier peut en modifier tous les champs (sauf les champs calculés, M5). Limite écrite dans
  `docs/guide/` (tranche T8).
- **Pas de vue réservée à des rôles pour l'instant** [D : D-UC08-6 (A)]. Une vue n'est masquée que si aucun de ses types n'est
  lisible (T3). Une capacité « voir la vue » pourra s'ajouter plus tard, sans casser l'existant : la décision la prévoit.
- **Le compte rendu nomme les éléments et leurs titres** (i7) : pour chaque élément créé et chaque élément existant modifié par
  une proposition acceptée, référence, titre et faits clés au moment de sa préparation ; titres des propositions en attente ;
  titres des points dans les sections « Ordre du jour », « Faits » et « Points incertains ». **Acceptée par le propriétaire** :
  « le compte rendu en entier » (D-UC08-7 (1)), « on envoie le compte rendu » (10A).
- **La préparation relit l'état actuel** [D : R1] : qui écrit la réunion peut, à tout moment, relire le titre et les faits clés
  actuels des éléments repris et créés, même sans les lire, et le brouillon régénéré est remis à tous. Décision : « « Préparer
  le compte rendu » reste possible pour tout rédacteur de la réunion, même s'il ne lit pas tous les éléments repris. » La
  ligne D1 de la matrice **fige** cet état.
- **Un titre est un texte libre de la réunion** : il peut avoir été écrit à la main et ne plus correspondre au titre de
  l'élément après un renommage. Le lecteur voit le titre consigné, jamais le titre actuel (hors compte rendu préparé après).
- **Désignation par nom libre** (I-b) : le champ de type personne est un nom libre en v1 ; la comparaison avec le nom du compte
  est celle de « @moi » (`decision.ts` l. 81-95). Deux comptes homonymes sont désignés ensemble ; un nom mal orthographié ne
  désigne personne. La limite disparaîtra avec la référence d'acteur (UC-36, `method.ts` l. 49). Jusqu'à la réponse à Q-DES,
  seul le champ du rôle `assignee` d'un type porteur du trait `action` désigne (une « intervenante » dans un autre champ ne
  l'est pas).
- **La règle « @moi » compare** le nom du compte à des champs libres : on peut se retirer de son élément en changeant son nom
  dans le champ, sauf si le noyau l'interdit (la lecture seule du lecteur partiel, RO-a, ne l'interdit pas sur une action où il
  est désigné : I-c).
- **`methods.get` reste refusé** au lecteur sous règle seule ; la vue partielle n'en a pas besoin.
- **Les écrans hors du parcours principal** appellent encore `projects.list` sans lire le droit.
- **Lecture sans règle de portée projet, sans `projects.get`** (Pia) : `projectReach` rend `none`, T1a ne liste pas le projet
  (`reach.ts` l. 67-70, « cas rare ») [O]. Pia lit et écrit pourtant les éléments [V : RO1].
- **Qui est « lecteur partiel » pour la lecture seule** [H, Q-PART] : RO-a ne vise que la portée `partial`. Deux sortes de comptes
  qui ne lisent pas tout le projet gardent leurs écritures selon leurs rôles jusqu'à la réponse à Q-PART : Basile (« Lire un
  projet », éléments restreints, portée `entire`) et Pia (portée `none`). Un compte en écriture seule ne lit rien : E1 (C-11).
- **`stale` à `false`** pour une modification qui vise un élément illisible : un compte qui pourrait l'accepter sans lire
  l'élément (E1) recevrait le refus « périmée » à l'acceptation, expliqué.
- **La vue partielle ne montre ni l'ordre du jour, ni les propositions, ni le compte rendu d'une réunion lisible**, sur le poste
  détenteur (aucun onglet « Réunions ») ni sur le poste du lecteur (la copie ne les porte pas, P1) [V]. Les décisions
  du 18 octobre disent ce qu'un lecteur des réunions **voit** de la réunion ; elles n'ordonnent pas d'écran dans la vue partielle.
  Une tranche pourra les ouvrir [O, non chiffrée, §4.4].
- **Écriture sans lecture (E1)** : hors de cette fiche (C-11, élargi à `proposals.create`).
- **Mode « demande d'accès »** : une décision humaine de l'administrateur est toujours requise ; l'application ne décide
  jamais à sa place (CLAUDE.md).
- **Mode automatique** : l'accès est ouvert sans l'administrateur dès qu'une réunion désigne la personne ; la désignation
  elle-même est faite par qui modifie l'action. Un compte qui peut se désigner sur une action peut donc, en mode automatique,
  s'en ouvrir l'accès : **limite à dire à l'administrateur** quand il choisit ce mode (texte de l'écran ACC-4) [P].
- **État intermédiaire avant RO-a** [P] : de T1a à ACC-2, la « lecture seule » d'un lecteur partiel n'est **pas** imposée par le noyau
  (W2 : le noyau accepte l'écriture d'un lecteur partiel selon ses rôles). La vue partielle (T1b) ne rend aucun composant d'écriture
  (REP-2200) ; c'est un **état de l'écran** (masquer n'est pas protéger, R-51), et STATUS dit « décidé, en construction ». T2a, T2b et T2c
  ne sont livrées qu'**après** RO-a, pour que « absent » dise ce que le noyau refuse. Les boutons de la fiche d'un élément ouverte depuis
  la vue partielle suivent le noyau tel qu'il est.
- **Copie d'une personne désignée en lecture seule** [D Q-10 (ii)] : la copie du poste ne porte que l'action désignée et ses documents
  liés, en lecture seule (garde existante « copie reçue, en lecture seule ») ; le mode « lecture et modification » ne s'exerce pas
  depuis un poste à copie partielle. Question **Q-ACC-W** (§4.4) : aucune tranche ne construit ni n'écrit autre chose avant sa réponse.
- **Action désignée cachée par une règle du compte** [H, Q-COPY] : ACC-5 ne la copie pas (Q-11 à la lettre) ; elle s'ouvre sur un
  poste qui détient le projet (ACC-2).
- **Mode « demande »** : l'action n'est pas servie avant l'accord. La personne en voit le titre si elle lit une réunion qui la cite
  (D-UC08-8) ; sinon, rien jusqu'à la réponse à Q-VIS (I-h, ACC-7). L'accord (ACC-3) crée une attribution de portée objet : la copie
  suit par le chemin ordinaire.
- **Documents produits par la réunion, invité partiel** (I-g, Q-DOC) : jusqu'à la réponse, un document produit que sa règle masque
  reste lisible sur le poste détenteur et absent de sa copie (état d'aujourd'hui) ; après FIP-a, il ne lit plus les décisions ni les
  actions créées que sa règle masque (10A).
- **Document lié** (D-UC08-ACC) : défini par un lien (`links`) entre l'action et un **document géré au sens de `docContext`** (type
  porteur du trait `document`, ou ligne `document_details`), lu par le port `managedDocuments` du module des documents (FIP-a ;
  ACC-2, premier pas) ; un document qui cite l'action sans lien enregistré n'est pas lié.
- **Autre compte choisi sur un poste à copie** (T1e) : une écriture sur l'identifiant d'une copie du titulaire rend `NOT_FOUND`, et
  non plus « copie reçue, en lecture seule » ; le titulaire et le poste sans compte choisi gardent ce message. Rien n'est écrit, avant
  comme après.
- **Rattachement d'une proposition à une réunion** (E2, §1.10) : jusqu'à la décision de C-18, un compte qui peut proposer sur un
  élément peut rattacher sa proposition à toute réunion du projet ; elle apparaît dans le détail et le compte rendu préparé de cette
  réunion. RO-a ne change rien à ce rattachement : elle décide sur la cible, jamais sur la source.
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » s'entend, pour chaque tranche, au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel
dans l'application assemblée ; `npm run verify` vert après fusion à blanc (moment C) ; e2e verts sous Windows hébergé
dès qu'une exécution est possible ; « vérifié » seulement après la recette humaine Windows 11 (12B).

### T0 : expliquer au lieu de charger sans fin ou d'afficher un refus brut (aucune décision du propriétaire ; prête dès le moment A fait)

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
- **Dépendances.** Aucune décision du propriétaire. **Attente : C-3** (attribution de ses fichiers) : `my-work/**` est revendiqué
  par IDENTITE (registre l. 186 et l. 290, « en développement ») et par U (CH-48) ; les écrans `features/projects/**` et
  `features/meetings/**` sont des fichiers de COORD transférés à U pour la durée de sa mission (l. 77, U « actif »). **Prête dès le
  moment A fait** [V, 2026-10-19, 12 h 44] : aucun fichier commun avec un chantier en cours (§1.6 : les arbres `wf_a5baaab1-a48-1` et
  `-3` ne modifient que `access/service.ts` et des essais ; `wt-q`, inactif, aucun de ces écrans) ni avec T8 ou T1e ; aucune des autres fiches de cette série (`sync-documents`, `connecteurs-familles`, `assistants-projet-admin`) ne cite ces
  écrans [V : `grep`]. Ses essais e2e sont rouges à la tête (chargement sans fin : sonde e2e de la v2).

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
  - `sync/**` non modifié (CS-1 corrigé, `41a6bc9a`).
- **Comportement.**
  - `listsProject`, `partialSummary` : `readsWithin` remplacé par `reachFor(...) === 'partial'`, avec au moins un
    élément lisible.
  - `projects.list` : accordé à tout compte actif qui détient une lecture (C-2) ; `visibility: { partial: true,
    source: 'rules' }`.
  - `projects.partialView({ id })` : projet de la liste ; projection, méthode épinglée, `moduleData: {}`, éléments
    décidés un par un par `items.get`.
  - `history.list({ projectId })` : inchangé (T1c). `meetings.*` : inchangé.
  - Aperçu exact par les mêmes fonctions que `check()`, règle de l'espace du §2.1 ; texte de la limite (l. 86) et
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
    point : aucun `access_denial` ; perte réelle : un réalignement. **Garde** : vert à la tête (`41a6bc9a` : la portée
    courante lit `reach`, non l'aperçu de `projects.list`) ; rouge si T1a réintroduit un réalignement par cycle ou un refus tracé.
    Les cas S7, S9-Carla, S10-Carla, rouges sous T1a en v7, sont **à rejouer à la tête** [H : verts attendus].
  - `acces-vue-partielle-charge` : 20 projets × 100 éléments ; compteurs et durées ; seuils [P] : chemins ordinaires
    ≤ 1,2 × la base ; listes et aperçu ≤ 300 ms.
  - **Essais existants qui changent** : [H] la liste de la v7 (simulation sur 77 fichiers à `3c425fce` : `acces-copies.test.ts`
    l. 81, 115, 154) est **périmée** (CS-1, `acces-resume-projet` et `fuites-preparation-divergences` intégrés depuis) ; **la simulation
    est refaite à `dfacd919` en premier pas de la tranche** et la liste est reportée ici ; tout écart hors liste est un défaut.
  - Rejoués : `access*`, `acces-*` (dont `acces-canaux-reunion` s'il est intégré), `copies-*`, `projects*`, `sync-*`
    d'intégration ; e2e `access-*`, `copie-partielle`, `uc08-copie-regle`.
- **Terminé quand** : ces essais sont verts sur l'assemblage, CS-1 compris ; revue de sécurité faite ;
  `copie-partielle.spec.ts` et `uc08-copie-regle.spec.ts` verts sans modification.
- **Dépendances.** T0 ; CS-1 corrigé (`41a6bc9a`, restes du registre revérifiés par l'essai) ; `fuites-preparation-divergences`
  intégré (`f12c67eb`) ; **T1e intégrée** (M1-e) ; C-1, C-2, C-3. Pas de dépendance au **contenu** de `fuites-historique-listes` :
  T1a n'ouvre ni l'historique ni les réunions. Mais **même fichier** (`access/service.ts`) : T1a est en file derrière lui,
  `fuites-reunion-reponses` et FIP-a.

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
    méthode, « Fiche projet » réduite, « Historique » ; aucun composant d'écriture ni de création (REP-2200 ; D-UC08-3 (c) [D] : la note explique pourquoi). **Jusqu'à RO-a, c'est un état
    de l'écran, non une garde du noyau** (§2.8) ; la fiche d'un élément ouverte depuis la vue suit T2b une fois livrée ; lecture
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
    réunion directement. **Il ne prouve pas non plus la lecture seule imposée par le noyau** : RO-a.
  - unit-web : règle d'abstention (`denied` seulement ; capacité absente : appel) ; « Historique » : appel si `yes`,
    note sinon.
  - Rejoués : `uc08-copie-regle`, `copie-partielle`, `ux-copie-partielle`, `ux-mon-travail-copie`,
    `ux-changement-compte`, `ux-six-familles`, `ux-droits-sans-trace`, `ui-plural-unique`,
    `tests/unit-web/history-libelles.test.ts`, `tests/e2e/history-amont.spec.ts`.
- **Terminé quand** : ces essais sont verts sur l'assemblage.
- **Dépendances.** T0 (mêmes fichiers), T1a ; en série avec T1g-e (`AllMeetingsPage.tsx`).

### T1c : historique du projet dans la vue partielle (noyau ; après `fuites-historique-listes` et T1b)

- **UC.** UC-08 (M2), UC-37 (historique) ; R-21.
- **Fichiers** (COORD [H], C-3) : `src/backend/modules/access/service.ts` (`check`, `effective`),
  `src/backend/modules/access/partial-read.ts` (`history.list` ajouté à `PARTIAL_READ_METHODS`, cible projet
  seulement) ; essai nouveau `tests/e2e/uc08-vue-partielle-historique.spec.ts` ; essais étendus `acces-apercu-garde`,
  `acces-sens-inchange`, **`acces-canaux-reunion`** (canal `history.list({ projectId })` ajouté). **Aucun écran
  modifié** : `ProjectHistory.tsx` passe déjà par l'aperçu (T1b).
- **Contrats.** Aucun.
- **Comportement.** `history.list({ projectId })` accordé pour un projet de la liste du compte ; résultat filtré par
  `filterHistoryEvents` **corrigé par `fuites-historique-listes`**. Aperçu par projet : `granted` par la même fonction. Aperçu
  de l'espace : inchangé (`partial`) ; menu inchangé (§2.2).
- **Lecteurs de l'aperçu touchés** (§1.4) : `ItemEditor.tsx` l. 108 (appelle désormais `history.list({ entityId })`
  pour un élément d'un projet listé), `CockpitView.tsx` l. 264 (absent de la vue partielle), `ProjectHistory.tsx`
  (T1b). `copy.tsx` l. 131 et `menu/rights.ts` : décision inchangée.
- **Essais.**
  - `acces-canaux-reunion`, canal `history.list({ projectId })` : Mia, Doc, Tia, Carla, poste détenteur ; mêmes cases
    que les lignes B4 et F1 du §3.4 ; événements d'objets illisibles absents ; administrateur et lecteur entier : mêmes
    événements (`toEqual`). **Rouge à la tête** (refus) et **rouge si T1c passe avant `fuites-historique-listes`** [V : H1
    simulé, cinq événements avec les secrets].
  - e2e : Mia et Doc, vue partielle : onglet « Historique » rempli, aucun texte « SECRETE- » ; fiche de la réunion :
    historique rempli (`ItemEditor` appelle), sans titre secret ; aucun `access_denial` ; relance. Ici l'écran appelle :
    cet e2e contrôle bien l'affichage d'une donnée filtrée.
  - `acces-apercu-garde` : `history.list({ projectId })` par projet, mêmes comptes. `acces-sens-inchange` : cellules
    listées `history.list` (cible projet) pour les comptes listés.
  - Rejoués : `acces-vue-partielle`, `uc08-vue-partielle`, `audit.test.ts` (UC37), `ux-droits-sans-trace`.
- **Terminé quand** : ces essais sont verts sur l'assemblage et la revue indépendante est faite.
- **Dépendances.** T1a, T1b ; **`fuites-historique-listes` intégré** (C-6 ; sa règle est celle du §2.3, déjà dans son arbre) et **`fuites-reunion-reponses` intégré** (il crée l'essai partagé) ; en série avec T1g-n sur `access/service.ts`. D-UC08-8
  est décidée : plus aucune attente d'une réponse du propriétaire.

### T1g-n : invité sur le poste qui détient le projet, noyau (après C-5 et FIP-a ; en file)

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
  - `authority.ts` n'est pas modifié par T1g-n (FIP-b le modifiera peut-être, selon Q-DOC) ; la règle du point y reste ; l'essai
    d'égalité ci-dessous tient les deux postes ensemble. Fusion en une seule fonction : après FIP-b et les tranches T4 et T5 de
    `sync-documents` [P].
- **Règle de décision et d'aperçu** (une seule fonction pure, appelée par `check()` et `effective()`) :
  - `meetings.listGuestViews` : accordée à un compte **actif** que `meetingsOfGuest` nomme pour **au moins une**
    réunion réelle non supprimée du poste ; refusée sinon ;
  - `meetings.guestView({ meetingId })` : accordée si `guestsOf(meetingId)` nomme le compte actif ; à l'espace :
    `partial` si le compte est invité quelque part, `denied` sinon ;
  - mode individuel : `granted` pour les deux (`tests/integration/access.test.ts` l. 48).
- **Effet de la marque, par consommateur** : `decide()` refuse toujours une règle `derived` ; délégation et « détient une
  lecture » : non concernés, par `selectorCovers` ; `validatePermissions` refuse un rôle qui en nomme une ; éditeur des
  rôles : ne les voit pas ; **balayage des droits : les essaie** ; plafond `always` inchangé à ce stade (61).
- **Comportement.**
  - `listGuestViews({ from?, to?, limit? })` → `GuestMeetingSummary[]` : réunions réelles non supprimées où le compte
    est participant relié ; `filterResult` ne garde que celles où `items.get` ordinaire lui est refusé
    (REP-20261008-1700-K-L3 point 3).
  - `guestView({ meetingId })` → `guestDocument(meetingId)` (Q-3, Q-7, Q-14, Q-15, Q-21 (b)), **puis la règle 10A** :
    pour un invité de portée `partial`, la liste `produced` suit **la même règle que le point** (`guestProducedFiltered` à la date
    de la tranche : éléments qu'il lit ; FIP-b la changera pour les documents produits si Q-DOC le demande) ; compte rendu tel quel ;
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
  - `acces-canaux-reunion` : canal « document de l'invité, poste détenteur » ajouté (ligne E3 du §3.4).
  - Rejoués : `meetings-guests`, `meetings-copies`, `collaboration-l7-preuve`, `access-delegation`,
    `tests/unit/sync-portees.test.ts`, `access-ui-precisions`, `access-review-r1`, `access-precisions-m` ; e2e
    `access-consequences-reach`.
- **Terminé quand** : ces essais sont verts sur l'assemblage et la revue indépendante est faite.
- **Dépendances.** C-5 ; C-3 ; `fuites-preparation-divergences` intégré ; **FIP-a intégré** (C-10) ;
  en série avec T1a, T1c et T2a (`access/service.ts`, `catalog.ts`). Non touchée par Q-DOC : elle reprend la règle du point telle
  qu'elle est, et son essai d'égalité oblige FIP-b à changer les deux postes ensemble.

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

### T8 : écrire les limites décidées dans les guides (prête dès le moment A fait)

- **UC.** UC-08 (statut honnête).
- **Fichiers** (documentation, S/COORD ; C-4) : `docs/guide/etats.md` (ligne UC-08, l. 16), `docs/guide/03-methodes-studio.md`
  (ligne UC-08, l. 9) ; essai nouveau `tests/unit/guide-limites-uc08.test.ts`. **Ni `docs/STATUS.md` ni le registre** : les autres
  fiches de cette série y écrivent aussi (COORD à l'intégration) ; la ligne UC-08 de STATUS (§0.9) et les mentions « intégré » du
  registre (§1.6) relèvent de C-4.
- **Contenu.** Seulement ce qui est décidé **et** vrai du produit aujourd'hui : pas de droits par champ pour l'instant (D-UC08-5
  (A)) ; pas de vue réservée à des rôles pour l'instant, une vue n'est masquée que si aucun de ses types n'est lisible, « voir la
  vue » prévu plus tard (D-UC08-6 (A)) ; le compte rendu nomme les éléments et leurs titres (i7 ; D-UC08-7) ; la lecture seule du
  lecteur partiel et l'accès des personnes désignées sont « décidés le 2026-10-18, en construction ». **Rien sur la désignation, les
  copies ni Q-ACC-W** : ces comportements ne sont pas construits et dépendent de questions ouvertes ; ACC-4 écrira leur guide.
- **Essais.** Rejoué : `tests/unit-web/ux-aide-etats.test.ts` (la page d'aide affiche `etats.md`). `guide-limites-uc08.test.ts` lit les deux guides et exige, sur la ligne UC-08 : la mention des droits par champ « non
  prévus pour l'instant » et de la vue réservée ; l'absence de « visibilité selon les droits non faite » (`03-methodes-studio.md`
  l. 9) et de « sauf la visibilité selon les droits » (`etats.md` l. 16). **Rouge à la tête** (ces deux phrases y sont) ;
  `npm run verify` vert (liens des guides).
- **Terminé quand** : l'essai est vert sur l'assemblage ; les deux textes disent la même chose que le §2.8 ; aucune formulation
  « vérifié » sans les réserves de R-30 (Windows, deux postes, recette humaine).
- **Dépendances.** Aucune décision du propriétaire. **Attente : C-3** (attribution de `docs/guide/**` : S, auteur du guide ; U,
  CH-76, « Zone : docs/guide/** », livré ; ou COORD) ; la ligne UC-08 de STATUS relève de C-4, hors de T8. **Prête dès le moment A
  fait** [V, 12 h 44] : fichiers disjoints de T0, de T1e, des chantiers en cours et des autres fiches de la série (`grep` : aucune ne
  cite `etats.md` ou `03-methodes-studio.md` comme fichier à modifier ; `connecteurs-familles` et `assistants-projet-admin` modifient
  `docs/guide/12-connecteurs-assistants.md`, autre fichier).

### `fuites-reunion-reponses` : réponses de la réunion, règle des décisions du 18 octobre (chantier de sécurité, COORD)

- **UC.** UC-08 (M1-d), UC-29. **Remplace** la partie « réponses des méthodes » du `fuites-historique` de la v7 ; la partie
  historique est dans `fuites-historique-listes` (registre, CTRL-5).
- **Fichiers** (COORD [H], C-3) : `src/backend/modules/access/service.ts` (`filterMeetingDetail` : `produced` **ajusté** pour
  rendre l'entrée réduite au titre consigné au lieu de retirer l'entrée ; `reduceMeetingProposal` : `resultItem` réduit, proposition
  réduite ; `filterMeetingProposal` ; `filterResult` : cas `meetings.createProposal` (**pas** `proposals.create`, qui relève d'E1,
  C-11) ; une fonction privée de lecture par lot des titres de création, `creationTitles(ids)`, §2.3) ; nouveau
  `src/backend/modules/access/citations.ts` (`proposalFor`, `producedFor`, `agendaPointFor` pour l'invité) ; essais nouveaux
  `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts` (§3.4) ; essai
  `acces-fuites-preparation-divergences` adapté là où il exige le **retrait** de l'entrée produite (la décision veut le titre).
  Aucun contrat ; `meetings/service.ts` non modifié ; aucune migration.
- **Comportement.** Lignes i1, i2, i3, i6 du §2.3 pour `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`,
  `createProposal`, `meetings.preparation` ; la réponse de `proposals.create` n'est pas touchée (ligne C6b) ; ordre du jour inchangé pour le lecteur (i5) ; compte rendu
  inchangé (i7). Alertes voisines toujours retirées (i4). **Titre de l'entrée produite : événement `created` de l'élément** (§2.3,
  C-15) ; entrée de forme `Item` réduite (champs vides) dont le premier pas vérifie qu'elle passe le schéma de `MeetingDetail` [H].
- **Essais.** Ligne par ligne de la matrice du §3.4 (B1, B2, B3, B7, C1, C3, C4 à C6, D1, E1, F2, G1) ; **B1 par chemin** (le titre
  consigné dans `produced[*].title` et `proposals[*].resultItem.title`, champs absents de ces chemins, APRES absent hors compte
  rendu) ; un compte qui lit l'élément reçoit la réponse égale à la base (`toEqual`) ; la fonction pure `proposalFor` et `producedFor`
  sont essayées seules.
- **Terminé quand** : `acces-canaux-reunion` (lignes de ce chantier) et `acces-citations` verts sur l'assemblage (poste
  détenteur) ; `acces-fuites-preparation-divergences`, `meetings*`, `access*` rejoués verts ; revue indépendante faite.
- **Dépendances.** `fuites-preparation-divergences` intégré [V : `f12c67eb`] ; en série avec `fuites-historique-listes` (en cours) et
  FIP-a (`access/service.ts`) ; C-6, C-15. **En file** : aucune question au propriétaire, mais C-6 et C-15 sont à prendre au moment
  A, et `access/service.ts` est tenu par le chantier en
  cours. Il **ne dépend pas** du contenu de `fuites-historique-listes` (aucune
  fonction commune) ; les lignes « historique » de la matrice ne passent qu'après son intégration (colonne « Corrigé par »).

### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions créées, 10A sur le poste détenteur (chantier de sécurité, COORD ; en file)

- **UC.** UC-30, UC-08 (M1-g). Remplace la description de la v9, qui faisait primer D-SD-8 sur 10A sans décision (I-g, Q-DOC).
- **Règle** [D 10A, Q-14 ; P] : la permission dérivée « invité » couvre la réunion et ses pièces jointes, comme aujourd'hui. Pour un
  **objet produit qui n'est pas un document géré** (`produced_item` : décision, action…), elle ne s'applique que si la portée du
  compte est **autre que `partial`** (`guest`, `none`, `entire` : même test que le point, `guestProducedFiltered`, `authority.ts`
  l. 1835 `if (reach !== 'partial') return doc`) ; pour une portée `partial`, la décision ordinaire décide seule (10A). Pour un
  **document produit** (`produced_document`, critère de `docContext` : trait `document` ou ligne `document_details`, I-g) : **rien
  ne change** (lisible sur le poste détenteur, filtré au point pour un invité partiel), jusqu'à la réponse à Q-DOC (FIP-b).
- **Qui classe** [P, CONTRACTS.md l. 117-119] : le module des réunions dit seulement qu'un objet est produit par la réunion
  (`guestRelation` → `'produced'`, lien `produced_by`, comme `guestsOf` aujourd'hui) ; **le module des documents** dit si cet objet est
  un document géré, par un port (`managedDocuments.isManagedDocument`), seul lecteur de `document_details` ; le module `access`
  combine les deux réponses, et trouve le port parmi les modules comme il trouve `stationCopies` (`access/service.ts` l. 1353-1355).
  Aucun module ne lit la table d'un autre. Sans le port (module des documents absent : inatteignable dans le produit assemblé,
  `modules/registry.ts` l. 32), un objet produit est classé `produced_item` (décision ordinaire, refus par défaut, R-21).
- **Fichiers** (COORD [H], module des documents : FORMATS ou L repris par COORD [H] ; C-3) :
  - `src/backend/modules/types.ts` (`MeetingGuestPorts.guestRelation` ; interface `ManagedDocumentPorts` et champ
    `BackendModule.managedDocuments?` ; additifs, commit de contrat seul) ;
  - **module des documents** : nouveau `src/backend/modules/documents/managed.ts` (prédicat du critère de `docContext` : l'objet du
    noyau a un type qui porte le trait `document` dans la méthode de son projet, lu par `session.items` et `session.projects`, **ou**
    une ligne `document_details`, table du module) ; `src/backend/modules/documents/index.ts` (déclaration `managedDocuments`) ;
    **`documents/service.ts` non modifié** : `docContext` (l. 1234-1243) garde son test ; leur fusion en une fonction est [P] pour la
    prochaine tranche qui touche ce fichier, et l'essai d'égalité ci-dessous garde l'accord d'ici là ;
  - `src/backend/modules/meetings/guests.ts` (`guestRelation` : tables de la réunion, `links` et `access_accounts`, comme `guestsOf` ;
    **aucune lecture de `document_details`**) ;
  - `src/backend/modules/access/reach.ts` (`guestReadGranted` : relation, classement et portée) ;
  - `src/backend/modules/access/service.ts` (`check` ; port `managedDocuments` trouvé parmi les modules ; lecture du troisième tour
    qui compte la permission dérivée) ;
  - essais : `acces-canaux-reunion` étendu (lignes B5, B5d-garde), essai « invité relié » du chantier des fuites adapté ;
    `tests/unit/acces-relation-invite.test.ts` (nouveau : relation et classement) ; `tests/integration/documents-geres.test.ts`
    (nouveau : port du module des documents).
  - **`authority.ts` n'est pas modifié.**
- **Essais.** Rouge à la tête [V : C1-CARA, C1-BEA, rejouées] : Bea et Cara, `items.get` de la décision créée : FORBIDDEN après la
  tranche ; Gil (portée `guest`) : accordé ; un invité de portée `entire` (lecteur du projet aux éléments restreints, cas Basile) :
  accordé, comme au point ; liste `produced` de `meetings.get` égale, pour un invité partiel qui lit la réunion, à celle de sa copie,
  **hors documents produits**. Classement (port `managedDocuments`, `documents-geres`) : objet d'un type porteur du trait `document`
  **sans** ligne `document_details` (créé par `proposals.accept`) → vrai ; objet avec ligne, dont le type a perdu le trait → vrai ;
  décision → faux ; **égalité avec `docContext`** : pour chaque objet de la fixture, le port rend vrai si et seulement si
  `documents.get` ne lève pas « Cet élément n’est pas un document géré. » (échoue si les deux critères divergent). Relation
  (unitaire) : `'produced'` pour un objet lié par `produced_by`, quel que soit son type ; sans port : `produced_item`.
  **Gardes (Q-DOC)** : `documents.get` d'un document produit par Bea, sur le poste détenteur : accordé avant **et** après ; liste de
  sa copie : sans le document, avant et après. Ces gardes échouent si FIP-a tranche Q-DOC dans un sens ou dans l'autre.
- **Terminé quand** : ces essais sont verts sur l'assemblage, `meetings-copies` et `meetings-guests` rejoués verts, la revue
  indépendante faite, et la décision de la coordination sur le conflit de C-10 inscrite au registre.
- **Dépendances.** Après le dernier tour de `fuites-preparation-divergences` (**fait**, `f12c67eb`) ; avant T1g-n ; en série sur
  `access/service.ts` (après `fuites-historique-listes` et `fuites-reunion-reponses`) ; en série avec les tranches T3 et T4 de
  `sync-documents` (`documents/index.ts`) et avec celles qui touchent `modules/types.ts` (`sync-documents` T1d ;
  `connecteurs-familles` CF-R, CF5). T5 de `sync-documents` rend le **fichier** des documents produits ; elle suppose
  `GUEST_READ_METHODS` inchangé, ce que FIP-a garde. **Estimation** : 3,5 à 5 h (port des documents compris, §6).

### FIP-b (`fuites-invite-produits`, partie 2) : documents produits pour un invité partiel (**bloquée par Q-DOC**)

- **Contenu selon la réponse** : (a) D-SD-8 prime → `guestProducedFiltered` (`authority.ts`) garde aussi les documents produits
  dans la liste de l'invité partiel, et `guestProducedFor` (T1g-n, s'il est intégré) de même ; (b) 10A prime → la permission
  dérivée « invité » ne couvre plus un document produit que la règle de l'invité partiel masque, sur le poste détenteur.
- **Essais** : lignes A3d et B5d du §3.4, dont les cases suivent la réponse ; égalité des deux postes.
- **Fichiers** : (a) `authority.ts`, `access/service.ts` ; (b) `reach.ts`, `access/service.ts`. **Estimation** : 1,5 à 2,5 h.
- **Dépendances.** Q-DOC ; FIP-a ; `authority.ts` en série avec ACC-5 et les tranches T4 et T5 de `sync-documents`.

### T1e : copies partielles réservées au titulaire du jeton (M1-e ; prête dès le moment A fait)

- **UC.** UC-08 (M1), UC-36, UC-42 ; R-48 Q-4 [D] (« Poste partagé par plusieurs comptes » → « seulement ce que lit le compte qui
  synchronise ») ; règle déjà appliquée aux copies de réunion [C : revue CTRL nº 9, M109-1, `meetings/service.ts` l. 1419-1425].
- **Constat** [V : W5 rejouée à `dfacd919`] : sur le poste à copie de Lou, Yan (autre compte choisi, aucun rôle) obtient
  `projects.list` du projet copié. Cause : le port `stationCopies` (`sync/copies.ts` l. 62-79) rend les copies quel que soit le
  compte choisi ; `copyReadGranted` (`reach.ts` l. 177-210) les accorde.
- **Fichiers** (K repris par COORD [H], C-3) : `src/backend/modules/sync/copies.ts` seulement (les quatre fonctions du port rendent
  « aucune copie » quand le compte choisi est un compte de l'espace autre que `sync_state.token_account`, même test que
  `guestCopies` et que `requireTokenHolder` du même module, `sync/service.ts` l. 1698-1704 : lecture de `sync_state`, table du
  module, et de `access_accounts`, comme ces deux fonctions ; la fusion des deux tests en une fonction est [P] pour la prochaine
  tranche qui touche `sync/service.ts`) ; essai nouveau `tests/integration/copies-titulaire.test.ts`. **Ni `access/service.ts`, ni
  contrat.**
- **Effet sur les écritures, voulu** [V : code, `core/handlers.ts` l. 113-121 ; P] : la garde « copie reçue, en lecture seule » lit
  `itemCopy` et `projectCopy` du même port. Après T1e, un autre compte choisi qui écrit sur l'identifiant d'une copie (par exemple
  avec un rôle qui écrit les éléments sur l'espace) reçoit **`NOT_FOUND`** au lieu de `FORBIDDEN` « copie reçue » : pour lui, cet
  identifiant n'existe pas sur ce poste. C'est la même réponse qu'un identifiant inconnu ; elle ne révèle pas la copie du titulaire.
  Rien n'est écrit, avant comme après. Le titulaire et le poste sans compte choisi gardent `FORBIDDEN` « copie reçue ».
- **Essais.** Yan sur le poste de Lou : `projects.list`, `items.get` d'une copie, `history.list()` : refusés (comme un compte sans
  lecture) — **rouge à la tête** [V : W5] ; aperçu de Yan : `projects.list` `denied` ; Lou (titulaire) : inchangé (garde) ; aucun
  compte choisi (profil du poste) : inchangé ; copies de réunion : inchangées. **Garde d'écriture** : Wanda (autre compte choisi,
  rôle qui écrit les éléments et les projets sur l'espace) : `items.update` d'une copie d'élément et `projects.update` d'une copie
  de projet : `FORBIDDEN` « copie reçue » à la tête [V : code, non sondé], **`NOT_FOUND` après** (case rouge à la tête) ; tables
  réelles et table des copies inchangées ; Lou (titulaire) et poste sans compte choisi : `FORBIDDEN` « copie reçue » avant et après
  (garde). Rejoués : `acces-copies`, `copies-v2`,
  `audit-identity-copies`, `ux-mon-travail-copie`, e2e `copie-partielle`.
- **Terminé quand** : ces essais sont verts sur l'assemblage ; revue indépendante faite.
- **Dépendances.** Aucune décision du propriétaire. **Attente : C-3** (attribution de `modules/sync/**` : K, registre l. 201 et
  l. 242, est noté « actif » l. 68, alors que d'autres lignes disent « K clos, repris par COORD », l. 387 et l. 394). **Prête dès le
  moment A fait** [V, 12 h 44] : `sync/copies.ts` n'est modifié par aucun chantier en cours (§1.6), par aucune autre tranche de cette
  fiche ni par les autres fiches de la série (`grep`). **Estimation** : ~40 à 80 lignes, un essai
  (~250 lignes), un ou deux tours : **2 à 3,5 h**. Elle débloque T1a (chemin critique).


### ACC-1 : mode d'accès des personnes désignées, stockage et choix (noyau + contrat, après FIP-a ; en file)

- **UC.** UC-08 (D-UC08-ACC), UC-36.
- **Fichiers** (COORD [H], C-3) :
  - contrats (commit seul) : `src/core/contracts/api/meetings.ts` (`meetings.setDesignatedAccess({ meetingId, mode })`,
    champ `designatedAccessMode` du détail), `src/core/contracts/api/access.ts` (`access.designatedAccessSetting`),
    `src/backend/modules/types.ts` (port `designatedAccessModeFor(session, itemId)`) ;
  - module des réunions : `meetings/service.ts` (mode choisi à la création et modifiable, événement
    `meetings.access_mode_set`), `meetings/index.ts` (**table déclarée répliquée**, comme `meeting_agenda`, l. 81),
    `meetings/guests.ts` ou fichier voisin (`designatedAccessModeFor`) ;
  - module `access` : réglage d'équipe (mode par défaut) dans `src/backend/modules/access/service.ts` et sa méthode exposée dans
    `src/backend/modules/access/index.ts` ; fonction pure `designatedOn(item, accountName, method)` et constante
    `DESIGNATION_FIELDS` (`src/core/access/decision.ts` ou fichier voisin) ;
  - migrations : table `meeting_access_mode` (`meetings/migrations.ts`) et réglage d'équipe (`access/migrations.ts`, ou capacités
    partagées selon C-13), **répliqués** (C-13) ;
  - essais nouveaux : `tests/unit/acces-designation.test.ts`, `tests/integration/acces-mode-designe.test.ts`.
- **Comportement** [D] D-UC08-ACC, [P] pour le détail :
  - trois modes : `request` (demande d'accès à l'administrateur), `read` (accès automatique en lecture), `read_write` (accès
    automatique en lecture et modification) ;
  - choisi **par l'administrateur ou par le créateur de la réunion** (I-d, [C]) : le créateur à la création, l'administrateur
    par défaut d'équipe et sur toute réunion ; chaque changement est journalisé avec son auteur ;
  - défaut tant que personne n'a choisi : `request` (§1.2) ;
  - mode applicable à une action : celui de la réunion qui la **cite** (ordre du jour, proposition de la réunion qui la vise, ou
    lien `produced_by` ; définition exacte fixée au premier pas [H]) ; si plusieurs réunions la citent, **le plus fermé** [C, C-12 :
    refus par défaut, R-21] ; sinon le défaut d'équipe ;
  - `designatedOn` : le nom du compte figure dans le champ du rôle `assignee` d'un type porteur du trait `action` (I-b, lecture
    commune à toutes les options de Q-DES).
- **Essais.** Unitaire : `designatedOn` (nom égal, nom différent, champ vide, casse, méthode sans rôle `assignee`, **décision dont
  le `decideur` porte le nom : non désigné**, **second champ personne d'une action : non désigné** — ces deux cases échouent si la
  tranche élargit la désignation avant Q-DES) ; intégration : créateur choisit, administrateur change, compte quelconque refusé,
  journal, défaut `request`, action citée par deux réunions (`read` et `request` → `request`), action jamais citée (défaut
  d'équipe), mode individuel (garde inactive) ; **mode et réglage présents dans la base
  du point** après une synchronisation (condition d'ACC-5).
- **Terminé quand** : ces essais sont verts sur l'assemblage ; `meetings*` rejoués ; revue indépendante faite.
- **Dépendances.** FIP-a intégré (même `types.ts`, `guests.ts`) ; en série sur `access/service.ts`, `access/index.ts` et
  `access/migrations.ts` (avec ACC-3) ; `meetings/service.ts` et `meetings/index.ts` en série avec la tranche T0m de `sync-documents` ; C-12,
  C-13 ; **ne change aucune décision de lecture ou d'écriture** : le mode est enregistré, sans effet tant que ACC-2 n'est pas
  intégré. **En file.**

### ACC-2 : accès des personnes désignées, lecture et modification, poste détenteur (noyau ; après ACC-1)

- **UC.** UC-08, UC-36 ; R-21 (contrôle effectif côté autorité et localement, audit).
- **Fichiers** : `src/core/access/catalog.ts` (marque `derived: 'designated'` ; `access.myDesignatedItems`, `always`),
  `src/core/access/decision.ts`, `src/backend/modules/access/reach.ts` (`DESIGNATED_READ_METHODS`, `DESIGNATED_WRITE_METHODS`,
  fonction pure `designatedGranted()`), `src/backend/modules/access/service.ts` (`check`, `effective`, `filterResult` : l'élément
  désigné est rendu entier ; **fonction nouvelle `readsItem`**, le « lit ? » unique, branchée dans `check()`, `itemReader` et
  `readableItemsOf`, §2.1 ; **`accountReadsItem` n'est pas modifié** : le point ne sert rien de plus avant ACC-5),
  `access/partial-read.ts` (créé par T1a : `partialReadGranted()` compte les éléments désignés), `access/index.ts` ; essais
  nouveaux `tests/integration/acces-designe-lecture.test.ts`, `tests/unit/access-derivees-designe.test.ts`.
- **Comportement** (D-UC08-ACC [D] ; listes exactes de méthodes à fixer par lecture du catalogue au premier pas [H]) :
  - **mode `read`** : lecture de l'action (`items.get`, `items.availableTransitions`, fiche, liens, historique de l'objet, filtré
    comme tout historique) et des **documents qui lui sont liés** (lecture seule, y compris le fichier : D-SD-2 B, tranche T5 de
    `sync-documents`) ; « lié » = lien (`links`) entre l'action et un document géré **au sens de `docContext`** (trait `document` ou
    ligne `document_details`), lu par le port `managedDocuments` créé par FIP-a, tout genre, dans un sens ou dans l'autre [H : genres
    de lien à fixer au premier pas par lecture de `links.list`] ;
  - **mode `read_write`** : en plus, modification des champs et transitions de l'action et des documents liés (I-f) ; ni création,
    ni suppression ;
  - **mode `request`** : aucune permission dérivée (la demande relève d'ACC-3) ;
  - **les éléments désignés lisibles comptent comme « éléments lisibles » du compte** : `readableItemsOf` les ajoute aux éléments
    de ses rôles, et `listsProject`, `partialSummary` et `projects.partialView` (T1a) n'exigent plus `readsWithin` quand le compte a
    au moins un élément désigné ouvert : le projet est listé, réduit à ces éléments ;
    **`projectReach` ne change pas** (CS-1 : `reach` `entire` reste la seule entrée de la portée servie) ;
  - **`access.myDesignatedItems({ projectId? })`** (« toujours permise ») → `[{ itemId, ref, title, typeKey, projectId, mode, open }]` :
    les actions où le compte est désigné **et dont il voit déjà le titre** — mode `read` ou `read_write` (`open` vrai), ou mode
    `request` quand il lit une réunion qui cite l'action (D-UC08-8 ; `open` faux). **Pas d'entrée** pour une action en mode
    `request` qu'il ne voit par aucun autre chemin (I-h, Q-VIS : ACC-7) ; sert « Mon travail » et le bouton « Demander l'accès »
    (ACC-4) ;
  - **jamais pour un compte désactivé** ; jamais pour une autre action que celles où le nom figure ; jamais d'effet sur
    `decide()` pour une capacité existante (`acces-sens-inchange`) ;
  - **amendement du §2.1** : une permission dérivée « désigné » **peut** ouvrir un élément que la règle de masquage du compte
    cache : c'est la décision elle-même (D-UC08-7 (1), D-UC08-ACC). La règle 10A de l'invité (M1-g) ne change pas.
- **Limite dite** : sur un poste à copie partielle, ces décisions n'ont d'effet que si la copie porte l'action : **ACC-5**.
- **Aperçu** : l'aperçu de l'espace et par projet reste exact (même fonction que `check()`) ; `access.myItemRights` (T2a) la lit.
- **Essais.** Carla (désignée, règle « @moi » ne couvrant pas l'action), Tia (type action, désignée sur une action d'un autre
  type), Mia (lit les réunions, désignée sur CIBLE), **Yves (aucun rôle, désigné)**, Gil (invité et désigné), Noor (lit tout) ; pour
  chaque mode : lecture de l'action, d'un document lié, d'un document non lié (refusé), d'une autre action (refusée), écriture
  (selon le mode), suppression (refusée), compte désactivé, retrait de la désignation (l'accès disparaît à la lecture suivante),
  changement de mode (effet immédiat), mode individuel ; **Yves : mode `read` : `projects.list` rend le projet réduit à ses actions
  désignées, `myDesignatedItems` les nomme, `reach` inchangé (`none`) ; mode `request` : `myDesignatedItems` vide (garde de
  Q-VIS)** ; **Zoé, poste à copie : copies inchangées après ACC-2 (garde : `accountReadsItem` intact)**. `acces-sens-inchange` : cellules listées = la capacité dérivée et
  `projects.list` pour les comptes désignés ; rien d'autre ne change. Balayage des droits étendu. Le test de portée servie de CS-1
  (`sync-portee-copie-stable`) rejoué vert.
- **Terminé quand** : ces essais sont verts sur l'assemblage ; `access*`, `acces-*`, `droits-balayage` rejoués ; revue
  indépendante faite.
- **Dépendances.** ACC-1 ; en série avec T1a, T1c, T1g-n (`access/service.ts`, `catalog.ts`) ; C-3, C-12. **En file.**

### RO-a : lecture seule imposée par le noyau au compte de portée `partial`, hors réunion (noyau ; après ACC-2 ; en file)

- **UC.** UC-08 (M2), UC-36 ; Q-10 [D], D-UC08-2 [D]. **Aucune décision ouverte ne change son contenu** : RO-a construit ce que
  toutes les options de Q-RO et de Q-PART ont en commun. Elle laisse **exactement comme aujourd'hui** ce que Q-RO tranchera
  (exception 3) et les comptes que Q-PART pourrait ajouter (Basile, Pia) ; RO-b et RO-c les fixeront.
- **Fichiers prévus** (COORD [H], C-3) : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite` l. 449 :
  **une seule fonction pour les deux**), `src/backend/modules/access/partial-read.ts` (fonctions pures `partialWriteRefused()` et
  **`resolvesToMeeting(target, lookup)`**), `ACCESS_NOTICES` (texte du refus expliqué, `TON.md`) ; essais
  `tests/integration/acces-lecture-seule-noyau.test.ts`, `tests/unit/acces-resout-reunion.test.ts` (nouveau), étendu
  `acces-canaux-reunion` (ligne G1 : l'ensemble des règles que `resolvesToMeeting` reconnaît est égal à l'ensemble que G1 classe
  « réunion » ; `proposals.create` y est classé « canal rattaché, cible hors réunion »).
- **`resolvesToMeeting` ne lit que la cible résolue de l'appel** (`CallTarget` : `typeKey`, `objectId`, `core/access/targets.ts`
  l. 56-65), **jamais `sourceKind` ni `sourceId`**, chaînes libres du client [V : `api/core.ts` l. 49 ; RO2]. Elle rend vrai si le
  type de la cible (`typeKey`, ou à défaut le type de l'objet `objectId`) porte le trait `meeting`, ou si la cible est une entité de
  la réunion (point, participant, pièce, `moduleEntity` des enregistrements). **Piège relevé** [V : `core/proposals.ts` l. 200-205] :
  pour une création, la cible de l'écriture de service porte `objectId` = `sourceId` (la réunion) et `typeKey` = le type à créer ;
  `typeKey` prime donc sur `objectId`. Sans cette règle, `authorizeServiceWrite` laisserait une création d'action rattachée à une
  réunion passer par l'exception 3.
- **Prédicat** [H, interprétation minimale de D-UC08-2, Q-PART] : la garde vise un compte dont `projectReach(...) === 'partial'`
  sur le projet de la cible. Toute option de Q-PART range ces comptes parmi ceux qui « ne lisent qu'une partie d'un projet » :
  ils n'ont pas « Lire un projet » sans règle (`reach.ts` l. 62-65).
- **Comportement.** Pour un tel compte, toute capacité d'écriture (catalogue, nature `write`) dont la cible est ce projet ou un objet
  du projet est refusée avec une explication et inscrite (M3), **sauf** :
  1. **une action où le compte est désigné, et les documents qui lui sont liés** (I-c ; D-UC08-2 « sauf sur les actions où il est
     désigné (accès selon D-UC08-ACC) » et D-UC08-ACC « l'action et les documents qui lui sont liés ») : la garde ne s'applique
     pas, les droits ordinaires s'y appliquent, le mode d'ACC-2 s'y ajoute ;
  2. les capacités `always` ;
  3. **toute écriture du groupe `meetings`, et toute écriture dont la cible se résout à une réunion** (même règle de fermeture
     que G1, §1.3.1) : cible `item()` ou `item('meetingId')` d'un objet d'un type porteur du trait `meeting` ; `entity()` d'un
     point, d'un participant ou d'une pièce ; `moduleEntity(…)` des enregistrements résolue à la réunion ; cible `newItem` d'un
     type porteur du trait `meeting` (dont `proposals.create` d'une **création d'un élément de type réunion** [V : RO2, Rémi
     accepté]). **`proposals.create` d'une modification, d'une transition ou d'une création d'un autre type n'y entre pas, quel que
     soit `sourceKind`** : sa cible est l'élément visé ou à créer (`catalog.ts` l. 196-199) [V : RO2]. Liste à la tête
     [V : catalogue ; RO1, RO2] : `items.update`, `items.transition` (dont « tenue »), `items.delete`,
     `items.restore` de la réunion ; `meetings.schedule` et `items.create` d'un type réunion ; `meetings.setMeetingType`,
     `updateNotes`, `addAgendaPoint`, `updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint`, `addParticipant`,
     `updateParticipant`, `removeParticipant`, `addAttachment`, `removeAttachment`, `restoreAttachmentFile`, `createProposal`,
     `acceptProposal`, `rejectProposal`, `generateMinutes`, `saveMinutesDraft`, `publishMinutes` ; `recordings.startCapture`,
     `recordConsent`, `importAudio` et les autres écritures `moduleEntity` résolues à la réunion ; `proposals.create` d'un
     élément de type réunion. **Toutes inchangées jusqu'à la réponse à Q-RO** (RO-b). `meetings.acceptProposal` et
     `meetings.rejectProposal` (groupe `meetings`, cible résolue au projet) en font partie : aujourd'hui, un compte de portée
     `partial` qui écrit le groupe `meetings` sur le projet les appelle (Max [V : RO2]) ;
  4. le mode individuel (garde inactive).
- **État du noyau avant la tranche** [V : W2, RO1, RO2] : Tia, Oto, Carla n'ont pas `projects.get` mais Carla écrit `items.update`
  sur son élément ; Tia écrit ses actions et propose (`proposals.create`) une modification ou une création d'action rattachée à une
  réunion qu'elle ne lit pas ; Rémi écrit, tient, supprime et rétablit la réunion, et en planifie une autre ; Max accepte et rejette
  les propositions de la réunion ; le noyau accepte selon les rôles.
- **Essais prévus.** Tia (type action) : `items.update` d'une action non désignée refusé, désignée acceptée ; `items.create` d'une
  action refusé ; `links.create` refusé ; Carla (« @moi », désignée) : sa priorité acceptée, celle de Dan refusée ; **un document lié
  à l'action de Carla : écriture acceptée si le mode est `read_write`, refusée sinon** ; Oto (objet) ; Noor (lit tout) inchangé.
  **Exception 3 bornée, rouge à la tête** : Tia, `proposals.create` d'une modification d'une action **non désignée** et d'une
  création d'action, avec `sourceKind: 'meeting'` et `sourceId` = la réunion : acceptés à la tête [V : RO2], **refusés après** ; la
  même modification sur son action désignée : acceptée ; même cas par `authorizeServiceWrite` (écriture de service, `objectId` =
  la réunion, `typeKey` = `action`) : refusé. Unitaire `acces-resout-reunion` : `resolvesToMeeting` rend faux pour une cible
  d'action ou de création d'action, quel que soit `sourceKind`, vrai pour une création d'un type réunion et pour chaque règle que G1
  classe « réunion ».
  **Gardes de Q-RO, une case par méthode de l'exception 3, chacune avec un compte qui l'appelle aujourd'hui** : Rémi pour les
  écritures du contenu, de l'élément réunion, `meetings.schedule` avec `typeKey` et `proposals.create` d'un élément de type
  réunion (acceptées avant et après, RO1, RO2, C2) ; **Max pour `meetings.acceptProposal` et `meetings.rejectProposal`** (acceptées
  avant et après [V : RO2]) ; la case échoue si RO-a en refuse une. Les refus de Rémi sur `acceptProposal`, `rejectProposal` et
  `proposals.create` d'une action sont relevés, mais ne comptent pas comme gardes : refusés avant comme après, ils ne verraient pas
  un changement de ces méthodes. **Gardes de Q-PART** : Basile (`entire`) et Pia (`none`) : `items.update` d'une action et de la réunion, même décision
  avant et après. Mode individuel inchangé ; refus expliqué, une ligne au Journal. **Essais existants qui changent** : liste à
  établir par simulation à la tête avant la tranche [H : la simulation de la v7 est périmée].
- **Terminé quand** : ces essais sont verts sur l'assemblage ; `access*`, `acces-*`, `droits-*` rejoués ; revue indépendante faite.
- **Dépendances.** ACC-1 (`designatedOn`), ACC-2 (documents liés, mode) ; en série sur `access/service.ts`. N'attend ni Q-RO ni
  Q-PART : leurs cas sont figés par des gardes.

### RO-b : l'écriture de la réunion par un compte de portée `partial` (noyau) — **bloquée par la question Q-RO (§4.4)**

- **UC.** UC-08, UC-29 ; D-UC08-2 et D-UC08-7 (2) [D].
- **Pourquoi bloquée.** D-UC08-2 dit « lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné » ;
  D-UC08-7 (2) dit qu'un rédacteur de la réunion peut préparer le compte rendu « même s'il ne lit pas tous les éléments repris ».
  Un rédacteur qui lit et écrit seulement le type « réunion » (Rémi, §3.4) est de portée `partial` : appliquée à la lettre, la garde
  lui retirerait l'écriture de la réunion. Aucun texte ne dit lequel l'emporte. **Question au propriétaire** (§4.4, Q-RO).
- **Contenu selon la réponse** : option (a) : supprimer l'exception 3 de RO-a et adapter les essais de la réunion ;
  option (b) : garder l'exception 3, **sauf** `meetings.acceptProposal` (qui crée ou modifie un élément du projet), refusée : la
  garde Max d'`acceptProposal` devient un refus, celle de `rejectProposal` reste ; option (b') : la liste que le propriétaire aura
  retenue. Dans tous les cas : `acces-canaux-reunion` (lignes C1 à C9, C7b) et les gardes de RO-a fixent le choix. ~20 à 40 lignes.
- **Dépendances.** Q-RO ; RO-a.

### RO-c : lecture seule des autres comptes qui ne lisent pas tout le projet — **bloquée par la question Q-PART (§4.4)**

- **UC.** UC-08, UC-36 ; D-UC08-2 [D].
- **Contenu selon la réponse** : option (a) : rien à construire (les gardes de RO-a deviennent des essais définitifs) ; option (b) :
  étendre le prédicat de RO-a aux comptes qui lisent une partie du projet sans lire « Lire un projet » sans règle **et** chaque
  élément : Basile (portée `entire`, `items.get` restreint) et Pia (portée `none`, lectures de portée projet). Prédicat pur
  `readsWholeProject(held, rules, project)` dans `partial-read.ts` ; même exceptions que RO-a, et la réponse à Q-RO pour la réunion.
- **Fichiers** : `access/partial-read.ts`, `access/service.ts`, `acces-lecture-seule-noyau.test.ts`. **Estimation** : 2,5 à 4 h.
- **Dépendances.** Q-PART ; RO-a ; Q-RO si le compte écrit une réunion.

### ACC-5 : copies partielles des personnes désignées (point de synchronisation ; après ACC-2)

- **UC.** UC-08, UC-42 ; Q-10 (ii), D-UC08-ACC, D-SD-2 B.
- **Constat** [V : D1] : le point choisit les copies d'un compte par `accountReach` = `partial` puis `accountReadsItem`, qui n'appelle
  que `decideFor` (`authority.ts` l. 2016-2082, `access/service.ts` l. 545-550), sans permission dérivée. Sur le poste d'une personne
  désignée, **l'action et ses documents liés ne sont jamais copiés** : Zoé (lit la réunion) reçoit `item:reunion` et `project:alpha` ;
  Yves (aucun rôle, `reach` `none`) ne reçoit **rien**. L'exception de D-UC08-2 et D-UC08-ACC n'a donc aucun effet sur ces postes.
- **Fichiers** : `src/backend/modules/access/service.ts` (**seule tranche qui modifie `accountReadsItem`** : il appelle `readsItem`
  d'ACC-2, **moins les éléments cachés par une règle du compte** (Q-11, Q-COPY) ; nouvelles méthodes `copyCandidateProjects(accountId)`
  et `hiddenByRule(accountId, itemId)` : une lecture du compte couvre l'élément par sa portée, mais sa règle est fausse sur lui [H :
  définition fixée au premier pas]) ; `src/backend/sync-server/authority.ts` (`partialCopies` : un projet est candidat si
  `accountReach` = `partial` **ou** si le compte est désigné, avec un mode qui ouvre, sur au moins un élément du projet ; les éléments
  servis sont les éléments lisibles ordinaires et les éléments désignés ouverts non cachés par une règle, **documents liés compris**) ;
  effet de bord voulu : `guestProducedFiltered`, qui lit `accountReadsItem`, garde un élément produit sur lequel l'invité partiel
  est désigné (même réponse que le poste détenteur après ACC-2) ; essai nouveau
  `tests/integration/acces-copies-designes.test.ts` (point réel) ; essais étendus `acces-copies`, `acces-canaux-reunion` (lignes
  H6 à H9).
- **Comportement.**
  - Mode `read` ou `read_write` : la copie du poste porte le document `project` (nom, méthode : comme toute copie partielle, **au moins
    un élément lisible**), l'action désignée et ses documents liés ; elle est retirée (`withdraw`) au tirage suivant quand la
    désignation est retirée, ou le mode repassé à `request`, ou l'action sortie des éléments ouverts.
  - Mode `request` : rien n'est servi (l'action n'est ni copiée ni listée) ; le titre est visible dans la réunion si le compte la
    lit (I-h, D-UC08-8).
  - **La copie reste en lecture seule** (Q-10 (ii) [D], garde « copie reçue, en lecture seule » du noyau, `access/service.ts` l. 613-628) :
    **le mode `read_write` ne s'exerce pas sur un poste à copie partielle** (§2.8, Q-ACC-W) ; il s'exerce sur un poste qui détient les
    lignes réelles du projet.
  - Après une attribution de portée objet accordée par l'administrateur (ACC-3), le chemin ordinaire s'applique (`accountReach`
    `partial`) sans ACC-5.
  - `reach` ne change pas (`entireProjectsNow` ne lit que `entire`) ; la portée servie (règle B, `served_scope`) ne contient pas ces
    copies : aucun réalignement (CS-1).
- **Essais** (point réel, second poste) : Zoé, mode `read` : après deux synchronisations, copies `item:CIBLE` et son document lié ;
  `items.get` local accordé ; `items.update` local refusé « copie reçue, en lecture seule » ; **Carla désignée sur une action que
  sa règle masque : aucune copie (garde de Q-COPY)** ; mode `read_write` : mêmes copies,
  écriture locale refusée, **écriture accordée sur le poste détenteur** ; mode `request` : aucune copie de CIBLE ; retour à `request`
  ou retrait de la désignation : copie retirée au tirage suivant ; **Yves** : mode `read`, copie `project` + CIBLE-YVES, `projects.list`
  local rend le projet ; mode `request` : aucune copie ; Zoé désignée sur une action d'un autre type que ceux qu'elle lit ; aucun
  `sync.realigned` ni `access_denial` au second cycle (garde de CS-1) ; poste ancien (sans `partial-v2`) : copies sans `state`.
- **Terminé quand** : ces essais sont verts sur l'assemblage avec un point réel ; `copies-*`, `sync-*` d'intégration, `acces-copies`
  rejoués ; revue indépendante faite.
- **Dépendances.** ACC-1 (mode répliqué : **le point lit le mode dans sa base**, C-13), ACC-2 ; `authority.ts` en série avec FIP-b et
  les tranches T4 et T5 de `sync-documents` ; T1e intégrée (garde du titulaire sur le poste) ; C-3. **En file.**

### ACC-3 : demande d'accès à l'administrateur (noyau ; après ACC-2)

- **UC.** UC-08, UC-36.
- **Fichiers** : `src/core/contracts/api/access.ts` (`access.requestItemAccess({ itemId })`, `access.listAccessRequests`,
  `access.decideAccessRequest`), module `access` (`src/backend/modules/access/service.ts`, `src/backend/modules/access/index.ts`,
  migration de la table `access_requests` dans `access/migrations.ts`, **répliquée**, C-13 ; même fichier qu'ACC-1, en série),
  `src/core/access/catalog.ts`
  (`requestItemAccess` : lecture « toujours permise » pour un compte désigné ; les deux autres : capacité de gestion des droits) ;
  essai `tests/integration/acces-demande.test.ts`.
- **Comportement** [D] « demande d'accès à l'administrateur » ; détail [P] :
  - un compte **désigné** sur l'action peut demander l'accès à l'action et à ses documents liés ; un autre compte est refusé ;
  - la demande est inscrite (auteur, action, date) et **parvient à l'administrateur par la réplication** ; une même demande en
    attente n'est pas dupliquée ;
  - **l'administrateur décide** (accorder lecture, accorder lecture et modification, refuser) : décision humaine, jamais
    automatique ; accorder crée une attribution de portée **objet** (mécanisme existant, révocable) sur l'action et ses
    documents liés ; refuser inscrit le refus ;
  - mode `read` ou `read_write` choisi ensuite : la demande en attente est clôturée par l'accès automatique.
- **Essais.** Carla demande ; Ève (non désignée) refusée ; doublon ; l'administrateur accorde (lecture puis modification),
  refuse ; accès effectif après accord et retiré à la révocation ; journal ; relance ; **demande faite depuis un poste et décidée
  depuis un autre** (point réel).
- **Terminé quand** : essais verts sur l'assemblage ; `access-delegation`, `access*` rejoués ; revue indépendante.
- **Dépendances.** ACC-2 ; C-3, C-13 ; la zone des attributions (IDENTITE/COORD, C-3) ; en série sur `access/service.ts`,
  `access/index.ts`. Non touchée par Q-VIS : la demande exige d'être désigné, elle ne rend aucun titre. **En file.**

### ACC-4 : écrans de l'accès des personnes désignées (écrans ; après ACC-3, ACC-5, T2a et T1g-e)

- **UC.** UC-08.
- **Fichiers** (U, CH-48) : `meetings/MeetingView.tsx` ou formulaire de réunion (choix du mode par le créateur), page des
  paramètres de l'équipe (choix du mode par défaut et des réunions par l'administrateur), `meetings/PreparationPanel.tsx`
  (liste des éléments : titre visible, non ouvrable, bouton « Demander l'accès » ou « Ouvrir » selon le mode),
  `my-work/MyWorkPage.tsx` et `my-work/data.ts` (« Actions où je suis désigné·e », par `access.myDesignatedItems` ; **mêmes
  fichiers que T0 et T1b : en série après eux**), page « Membres et rôles » (`MembersPage.tsx` : liste des demandes et décision) ;
  guide `docs/guide/` de l'accès des personnes désignées ; essais `tests/e2e/uc08-acces-designe.spec.ts`,
  `tests/unit-web/ux-acces-designe.test.ts`.
- **Comportement.** Texte de l'écran de choix, par mode, avec la limite du mode automatique (§2.8) ; un titre non ouvrable est
  rendu avec une note (même règle que le menu, R-51) ; aucun bouton d'ouverture ni de modification pour un élément que le noyau
  refuserait certainement (T2a, qui lit aussi la garde « copie reçue, en lecture seule ») ; **aucun texte propre à Q-ACC-W**.
- **Essais.** e2e : créateur choisit « lecture » ; Carla désignée ouvre l'action ; Mia lit le titre, pas l'action, bouton absent
  avec note ; mode « demande » : Carla demande, l'administrateur accorde, Carla ouvre ; **Yves (aucun rôle), poste détenteur : ouvre
  son action depuis « Mon travail » en mode `read`** ; Zoé sur son poste (point réel) : l'action et le document lié sont ouverts
  en lecture seule ; aucun `access_denial` ; relance.
- **Terminé quand** : essais verts sur l'assemblage ; parcours manuel des six comptes.
- **Dépendances.** ACC-3, ACC-5, T2a, T1g-e (même `AllMeetingsPage.tsx` si touché, en série) ; T0 et T1b (`my-work/**`). **En file.**

### ACC-6, ACC-7, ACC-8 : extensions de l'accès des personnes désignées — **bloquées par Q-DES, Q-VIS, Q-COPY (§4.4)**

- **ACC-6 (Q-DES)** : si le propriétaire élargit la désignation (tous les champs personne d'une action, ou de tout élément), changer
  la constante `DESIGNATION_FIELDS` (`designatedOn`, ACC-1) et les deux cases « non désigné » de son essai. 1 à 2 h.
- **ACC-7 (Q-VIS)** : selon la réponse, `myDesignatedItems` rend aussi, en mode `request`, l'entrée d'une action que le compte ne
  voit par aucun autre chemin (référence et titre, ou seulement l'existence) ; écran de « Mon travail » (ACC-4). 1,5 à 2,5 h.
- **ACC-8 (Q-COPY)** : si D-UC08-ACC prime sur Q-11, retirer l'exclusion `hiddenByRule` d'`accountReadsItem` (ACC-5) et inverser
  la garde Carla. 1,5 à 2,5 h.
- Fichiers : `core/access/decision.ts` (ACC-6) ; `access/service.ts` (ACC-6 à ACC-8) ; `my-work/**` (ACC-7) ; leurs essais.

### T2a : droits par objet et par type lus par le noyau (nécessaire : D-UC08-3 (c) et D-UC08-6 (A) ; après RO-a)

- **Fichiers.** `api/access.ts`, `catalog.ts`, `access/service.ts`, `access/index.ts` ; essai
  `tests/integration/acces-droits-objet.test.ts`.
- **Contrats.** `access.myItemRights({ itemIds })` (500 au plus) → `{ known: false }` ou `{ known: true, update, transition,
  delete }` ; `access.myTypeRights({ projectId, typeKeys })` → `all`, `some` ou `none`. « Toujours permises ». Plafond `always`
  de 61 à 65 avec ACC-2 et ACC-3 (§2.4), motif écrit (`tests/unit/access.test.ts` l. 80-108).
- **Règle de calcul** : **la même fonction que `check()`**, y compris la permission dérivée « désigné » (ACC-2), **la lecture seule du
  noyau (RO-a)** et la garde « copie reçue, en lecture seule ». « Certainement » signifie : la décision du noyau est un refus qui ne
  dépend pas d'un état que l'écran ne connaît pas (version de l'objet, conflit). Un doute rend `known: true` avec la capacité à `true` :
  mieux vaut un bouton présent qu'une note fausse.
- **Essais.** Égalité avec `decide()` et `check()` pour chaque compte et chaque mode de désignation ; **Tia (lecteur partiel) :
  `update: false` sur une action non désignée, `true` sur une désignée** ; objet absent et illisible indiscernables ; rien au
  Journal ; compte désactivé.
- **Dépendances.** ACC-2, **RO-a** (sans lui, la réponse serait « oui » à un lecteur partiel et deviendrait « non » à l'intégration de
  RO-a : la fonction est la même, mais la tranche n'est pas livrée dans un état faux) ; en série après T1a, T1c, T1g-n ; C-3. **En
  file.** Les réponses à Q-RO et Q-PART changent ce que `check()` refuse, donc ce que T2a rend, sans changer T2a.

### T2b : boutons de modification absents, avec une note (D-UC08-3 (c) ; après T2a)

- **Fichiers** (écrans) : `ItemEditor.tsx`, `ProjectPage.tsx` (création), vues qui créent ; nouveau `item-rights.ts` ; essais
  `ux-modification-annoncee`, `uc08-modification`.
- **Comportement** [D] : quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont
  **absents** (et non inactifs), avec une note qui l'explique, « même règle que le menu (R-51) » : la note renvoie à l'endroit
  où le refus est expliqué. Le noyau refuse de toute façon (masquer n'est pas protéger).
- **Essais.** Obi, Dana (valideur), Carla `@moi` (désignée : boutons présents), Mia (lit la réunion, titre visible, boutons
  absents), changement de droits reçu pendant l'affichage, relance ; rejoués `ux-saisie-fiable`, `ux-garde-sortie`,
  `ux-droits-sans-trace`, `ux-fiche-statut`, `ux-comprendre-les-champs`.
- **Dépendances.** T2a, T1b.

### T2c : modifier ses actions désignées dans la vue partielle (D-UC08-2, exception ; après T2b **et RO-a**)

- **Fichiers.** `partial-view.tsx`, `ProjectPage.tsx`, `ItemEditor.tsx`.
- **Essais.** Carla modifie sa priorité (action où son nom figure) ; elle ne peut pas modifier celle de Dan (boutons absents, noyau
  refuse) ; **Tia lit ses actions, boutons absents hors désignation : exact seulement une fois RO-a intégré** (avant lui, le noyau
  accepte l'écriture de Tia selon ses rôles, W2, et T2a rendrait `update: true` : l'essai échouerait ; c'est pourquoi T2c est
  placée **après** RO-a) ; aucun refus inscrit ; relance.
- **Dépendances.** T1b, T2a, T2b, **RO-a**.

### T3 : onglets de vue déduits des types lisibles (D-UC08-6 (A) ; après T2a)

- **Règle** [D] : « une vue n'est masquée que si aucun de ses types n'est lisible ». Aucune vue réservée à des rôles.
- **Fichiers** : `projectNavAdapter.ts`, `ProjectPage.tsx` ; essais `uc08-vues-derivees` (unit-web et e2e).
- **Dépendances.** T2a (`myTypeRights`), T1b.

### Tranches supprimées

- **T4** (droits par champ) et **T5** (projection par champ) : **supprimées** par D-UC08-5 (A) : « pas de droits par champ pour
  l'instant ; la limite est écrite » (T8).
- **T6** (vue réservée à des rôles) : **supprimée** par D-UC08-6 (A) ; la capacité « voir la vue » viendra plus tard, sans
  tranche aujourd'hui.
- **T7** (préparation du compte rendu limitée) : **supprimée** par D-UC08-7 (2), R1.

### 3.1 Fichiers par tranche et chevauchements (vérifiés par les imports, les essais et les arbres en cours)

Abréviations : FRR = `fuites-reunion-reponses` ; FHL = `fuites-historique-listes` (registre, **en cours**) ; FIP-a, FIP-b =
`fuites-invite-produits`, parties 1 et 2. **Tranches bloquées** (colonne « Bl. ») : RO-b, RO-c, FIP-b, ACC-6, ACC-7, ACC-8 ; leurs
fichiers sont dits dans leur tranche. Contrôle P-8 du 2026-10-19 (12 h 44-12 h 48) : aucun fichier de ce tableau n'est modifié par
un chantier en cours autre que FHL (`access/service.ts`, deux arbres) ; l'arbre d'audit inactif `wt-q` modifie `access/index.ts` et
`modules/types.ts` [V : §1.6]. Colonne « Autre chantier » : on y nomme aussi les tranches **des autres fiches de la série** qui
modifient le même fichier [V : `grep` des fiches `sync-documents`, `connecteurs-familles`, `assistants-projet-admin`].

| Fichier | T0 | T8 | T1e | T1a | T1b | T1c | T1g-n | T1g-e | ACC-1 | ACC-2 | RO-a | ACC-5 | T2a | ACC-3 | T2b/T2c | T3 | ACC-4 | FRR | FIP-a | Bl. | Autre chantier (à `dfacd919`) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `access/service.ts` |  |  |  | ✔ |  | ✔ | ✔ |  | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |  |  |  | ✔ | ✔ | ✔ (sauf ACC-6 seul) | **FHL (en cours)** |
| `access/citations.ts` (nouveau) |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  | — |
| `access/partial-read.ts` (nouveau) |  |  |  | ✔ |  | ✔ |  |  |  | ✔ | ✔ |  |  |  |  |  |  |  |  | RO-b, RO-c | — |
| `access/reach.ts` |  |  |  |  |  |  | ✔ |  |  | ✔ |  |  |  |  |  |  |  |  | ✔ | FIP-b (b) | — |
| `access/index.ts` |  |  |  |  |  |  | ✔ |  | ✔ | ✔ |  |  | ✔ | ✔ |  |  |  |  |  |  | `wt-q` (inactif) |
| `core/access/catalog.ts` |  |  |  | ✔ |  |  | ✔ |  |  | ✔ |  |  | ✔ | ✔ |  |  |  |  |  |  | — |
| `core/access/decision.ts` |  |  |  |  |  |  | ✔ |  | ✔ | ✔ |  |  |  |  |  |  |  |  |  | ACC-6 | — |
| `contracts/api/core.ts`, `entities.ts` |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `contracts/api/meetings.ts` |  |  |  |  |  |  | ✔ |  | ✔ |  |  |  |  |  |  |  |  |  |  |  | — |
| `contracts/api/access.ts` |  |  |  |  |  |  | ✔ |  | ✔ | ✔ |  |  | ✔ | ✔ |  |  |  |  |  |  | — |
| `modules/types.ts` |  |  |  |  |  |  | ✔ |  | ✔ |  |  |  |  |  |  |  |  |  | ✔ |  | `wt-q` (inactif) ; `sync-documents` T1d, `connecteurs-familles` CF-R et CF5 (autres fiches, en série) |
| `modules/core/handlers.ts`, `projects.ts` |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `meetings/service.ts` |  |  |  |  |  |  | ✔ |  | ✔ |  |  |  |  |  |  |  |  |  |  |  | T1g-n puis ACC-1 ; `sync-documents` T0m (autre fiche, en série) |
| `meetings/guests.ts` |  |  |  |  |  |  | ✔ |  | ✔ |  |  |  |  |  |  |  |  |  | ✔ |  | FIP-a avant T1g-n |
| `meetings/index.ts` |  |  |  |  |  |  | ✔ |  | ✔ |  |  |  |  |  |  |  |  |  |  |  | `sync-documents` T0m (`refusedWrites`, autre fiche, en série) |
| `meetings/migrations.ts` (`meeting_access_mode`) |  |  |  |  |  |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  | — |
| `access/migrations.ts` (réglage d'équipe selon C-13 ; `access_requests`) |  |  |  |  |  |  |  |  | ✔ |  |  |  |  | ✔ |  |  |  |  |  |  | — |
| `documents/index.ts`, `documents/managed.ts` (nouveau) |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  | `sync-documents` T3 et T4 (`documents/index.ts`, autre fiche, en série) |
| **`sync-server/authority.ts`** |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  |  |  |  |  |  | FIP-b (a) | `sync-documents` T4 et T5 (autre fiche, en série) |
| **`sync/copies.ts`** |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `sync/service.ts`, `sync/realign.ts`, `sync/station.ts` |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | aucune tranche (chantiers intégrés) |
| `ProjectPage.tsx` | ✔ |  |  |  | ✔ |  |  |  |  |  |  |  |  |  | ✔ | ✔ |  |  |  |  | — |
| `ProjectsPage.tsx` | ✔ |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `my-work/MyWorkPage.tsx` | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  | ACC-7 | — |
| `my-work/data.ts` |  |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  | ACC-7 | — |
| `WorkspaceLayout.tsx`, `ProjectHistory.tsx` |  |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `AllMeetingsPage.tsx` | ✔ |  |  |  | ✔ |  |  | ✔ |  |  |  |  |  |  |  |  | ✔ (si touché) |  |  |  | — |
| `GuestCopyPanel.tsx` |  |  |  |  |  |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `ItemEditor.tsx`, `views/*` |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  |  |  |  | T1c : décision lue |
| `MeetingView.tsx`, `PreparationPanel.tsx`, paramètres d'équipe, `MembersPage.tsx` |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  |  | — |
| `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md` |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — (STATUS et registre : COORD, C-4) |
| guide de l'accès des personnes désignées (`docs/guide/`) |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  |  | — |
| `tests/unit/guide-limites-uc08.test.ts` (nouveau) |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `tests/integration/copies-titulaire.test.ts` (nouveau) |  |  | ✔ |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | — |
| `tests/integration/acces-canaux-reunion.test.ts` (nouveau) |  |  |  |  |  | ✔ | ✔ |  |  | ✔ | ✔ | ✔ |  |  |  |  |  | ✔ | ✔ | RO-b, FIP-b | **créé** par FRR ; T1a le rejoue ; un responsable à la fois (C-8) |
| `tests/unit/acces-citations.test.ts` (nouveau) |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  |  | — |
| `tests/unit/acces-relation-invite.test.ts`, `tests/integration/documents-geres.test.ts` (nouveaux) |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ |  | — |
| `tests/integration/acces-lecture-seule-noyau.test.ts`, `tests/unit/acces-resout-reunion.test.ts` (nouveaux) |  |  |  |  |  |  |  |  |  |  | ✔ |  |  |  |  |  |  |  |  | RO-b, RO-c | — |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | ✔ | ✔ |  | essai « invité relié » à revoir par FIP-a (C-10) |
| `tests/integration/acces-copies.test.ts`, `acces-resume-projet-partiel.test.ts` |  |  |  | ✔ |  |  |  |  |  |  |  | ✔ |  |  |  |  |  |  |  |  | — |
| `tests/unit/access.test.ts` |  |  |  |  |  |  | ✔ |  |  | ✔ |  |  | ✔ | ✔ |  |  |  |  |  |  | plafond `always` (61 → 65) et `derived` |
| `tests/qualite/droits-balayage.spec.ts` |  |  |  |  |  |  | ✔ |  |  | ✔ |  |  |  |  |  |  |  |  |  |  | rejoué par T1a, T2a |

Rejoués sans modification : `tests/integration/access.test.ts` (T1a, T1g-n, ACC-2, RO-a), `tests/qualite/droits-propagations.spec.ts`
(T1g-n, ACC-2), `tests/e2e/copie-partielle.spec.ts` (T0, T1e, T1a, T1b, ACC-5), `tests/unit-web/ux-aide-etats.test.ts` (T8).

**Disjoints réellement** [V par la table, les imports et le `grep` des autres fiches de la série] :

- **T0, T8 et T1e** entre elles, avec toutes les autres tranches de la série et avec tous les chantiers en cours : ce sont les
  seules tranches **prêtes dès le moment A fait** (C-3, C-17).
- T1c, T1g-n, ACC-2, RO-a, RO-b, RO-c, T2a, ACC-3 avec tous les écrans.
- **Pas disjoints**, en série : FHL (en cours), FRR, FIP-a, T1a, T1c, T1g-n, ACC-1, ACC-2, RO-a, ACC-5, T2a, ACC-3 et les tranches
  bloquées (`access/service.ts`) ; T1a, T1c, ACC-2, RO-a, RO-b, RO-c (`partial-read.ts`) ; T1g-n, ACC-1, ACC-2, T2a, ACC-3
  (`access/index.ts`, `api/access.ts`) ; T1a, T1g-n, ACC-2, T2a, ACC-3 (`catalog.ts`) ; T1g-n, ACC-1, ACC-2, ACC-6 (`decision.ts`) ;
  FIP-a, T1g-n, ACC-1 (`types.ts`, `guests.ts`), **avec `sync-documents` T1d et `connecteurs-familles` CF-R, CF5 (`types.ts`)** ;
  T1g-n, ACC-1 (`meetings/service.ts`, `meetings/index.ts`), **avec `sync-documents` T0m** ; ACC-1, ACC-3 (`access/migrations.ts`) ;
  **FIP-a avec `sync-documents` T3 et T4 (`documents/index.ts`)** ; **ACC-5, FIP-b (`authority.ts`), avec les
  tranches T4 et T5 de `sync-documents`** ; T0, T1b, T1g-e, ACC-4 (`AllMeetingsPage.tsx`) ; T0, T1b, ACC-4, ACC-7 (`my-work/**`) ;
  T0, T1b, T2b, T2c, T3 (`ProjectPage.tsx`) ; FRR, FIP-a, T1c, T1g-n, ACC-2, RO-a, ACC-5, RO-b, FIP-b (`acces-canaux-reunion`, un
  responsable à la fois, C-8).

Aucune tranche ne modifie `permissions.ts`, `sync/service.ts` ni `delegation.ts`. **Seules ACC-5 et FIP-b modifient `authority.ts`**
(fonctions du point, sans contrat). **Seule T1e modifie `sync/copies.ts`.** **Seule ACC-5 modifie `accountReadsItem`** ; **seule ACC-2
crée `readsItem`**. **T1a ne change aucune entrée lue par `sync/service.ts`** (`entireProjectsNow` lit `reach` et, sans compte, la
décision de `projects.get`) ; l'essai `acces-vue-partielle-sync` le garde. **T1c change une entrée lue par `ItemEditor.tsx` et
`CockpitView.tsx`** (FHL avant T1c).

### 3.2 Ordre exact

1. **Moment A de la coordination** : C-1 à C-17 (§4.3) ; une ligne de registre par fonction nouvelle (`UC08.lecture-limitee` T0,
   `UC08.limites-ecrites` T8, `UC08.copies-titulaire` T1e, `UC08.vue-partielle` T1a/T1b, `UC08.vue-partielle-historique` T1c,
   `UC30.invite-poste-detenteur` T1g-n/T1g-e, `UC08.acces-designe` ACC-1 à ACC-8, `UC08.lecture-seule-noyau` RO-a à RO-c,
   `UC08.droits-objet` T2a, `UC08.ecritures-annoncees` T2b/T2c, `UC08.vues-derivees` T3) ; inscription de `fuites-reunion-reponses`
   et de `fuites-invite-produits` (deux parties) ; **aucune règle n'est plus à transmettre à `fuites-historique-listes`** (C-6) ;
   décision sur le conflit de C-10 ; réplication du mode et des demandes (C-13) ; mentions « intégré » manquantes du registre (C-4) ;
   qualification d'E2 (C-18). **L'attribution des fichiers de T0, T8 et T1e (C-3) passe en premier.**
2. **Dès le moment A fait**, en parallèle : **T0, T8, T1e** (fichiers disjoints, aucune décision du propriétaire).
3. **Questions au propriétaire** (§4.4), en même temps : Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES, Q-VIS, Q-ACC-W.
4. **Série de `access/service.ts`**, un chantier à la fois : `fuites-historique-listes` (en cours) ; puis
   **`fuites-reunion-reponses`** ; puis **FIP-a** ; puis **T1a** (après T0 et T1e) ; puis **T1c** (après T1b) et **T1g-n** (après C-5),
   l'un après l'autre ; puis **ACC-1**, **ACC-2**, **RO-a**, **ACC-5**, **T2a**, **ACC-3**.
5. **Écrans**, chacun dès que sa tranche de noyau est intégrée : **T1b** (après T0, T1a) ; **T1g-e** (après T1g-n, T1b) ; **T2b**
   (après T2a, T1b) ; **T2c** (après T2b **et RO-a**) ; **T3** (après T2a, T1b) ; **ACC-4** (après ACC-3, ACC-5, T2a, T1g-e, T0, T1b).
6. **Tranches bloquées**, chacune quand sa question a une réponse et que sa tranche de base est intégrée : RO-b (Q-RO, RO-a) ;
   RO-c (Q-PART, RO-a) ; FIP-b (Q-DOC, FIP-a) ; ACC-6 (Q-DES, ACC-1) ; ACC-7 (Q-VIS, ACC-2, ACC-4) ; ACC-8 (Q-COPY, ACC-5).

**Aucune tranche intégrée seule ne rouvre un défaut** [P, vérifié tranche par tranche] :

- T0, T8 seuls : aucun appel changé ; T8 ne décrit que des comportements vrais à la tête.
- T1e seule : retire à un autre compte choisi ce que le titulaire a reçu ; une écriture de ce compte sur une copie rend `NOT_FOUND`
  au lieu de « copie reçue » (aucune écriture, avant comme après) ; le titulaire et le poste sans compte choisi sont inchangés.
- T1a seul : impossible sans T0 (chargement sans fin des « @moi ») et sans T1e (M1-e rendue officielle par l'aperçu) ; n'ouvre ni
  l'historique ni `meetings.*` à un compte nouveau ; CS-1 est corrigé (restes du registre : l'essai de T1a les revérifie).
- T1b : consomme T1a ; « Historique » et le détail de la réunion s'abstiennent ; **« lecture seule » y est un état de l'écran jusqu'à
  RO-a** (§2.8) : le noyau n'est pas plus ouvert qu'avant, l'écran n'affiche pas de bouton d'écriture dans la vue partielle.
- T1c seul : impossible sans FHL : `acces-canaux-reunion` est rouge sinon.
- T1g-n seul : impossible sans FIP-a ; aucun écran ne l'appelle. T1g-e : consomme T1g-n.
- FRR seul : **ouvre** les titres consignés (décision) et **réduit** le reste : aucune lecture nouvelle pour un compte qui ne
  lisait pas la réunion ; la réponse de `proposals.create` est inchangée (E1).
- FIP-a seul : réduit les décisions et actions créées lues par un invité partiel ; documents produits inchangés (Q-DOC).
- ACC-1 seul : n'ouvre rien (mode enregistré, sans effet). ACC-2 : ouvre l'action d'une personne désignée selon un mode choisi
  par un humain ; défaut `request`, qui n'ouvre rien ; le point est inchangé. **ACC-5 : sert la copie de ces mêmes actions, sauf celles
  cachées par une règle ; sans ACC-2, rien à servir.** ACC-3 : décision humaine. ACC-4 : consomme ACC-3 et ACC-5.
- RO-a : réduit ce que peut écrire un compte de portée `partial` hors réunion, y compris une proposition rattachée à une réunion qui
  vise un autre élément (cas Tia) ; n'ouvre rien ; laisse la réunion (Rémi, Max), Basile et Pia tels qu'aujourd'hui (gardes) ; ne
  décide jamais sur `sourceKind`. RO-b, RO-c : réduisent ou figent seulement.
- T2a avant RO-a : **évité par l'ordre** (le calcul serait exact mais décrirait un noyau qui ne refuse pas encore) ; T2c avant RO-a :
  **évitée** (son essai Tia échouerait).

### 3.3 Tranches : prêtes, en file, bloquées

**Cette liste est la seule** : celle de la synthèse (§0, point 8) et le résumé transmis lui sont identiques. Définition appliquée :
une tranche est **prête** si aucune décision ouverte ne la touche (question au propriétaire **ou choix de coordination**, C-17), si
ses fichiers sont disjoints de toute autre tranche prête et de tout chantier en cours, si elle est intégrable seule sans rouvrir un
défaut et si ses essais peuvent échouer.

Une tranche qui n'attend que l'attribution de ses fichiers au registre (C-3) est « **prête dès le moment A fait** » : le moment A
précède tout lancement (§3.2, point 1). Aucune tranche n'est prête avant.

**Prêtes dès le moment A fait** (C-3) :

1. **T0** : message au lieu du chargement sans fin (écrans ; e2e rouges à la tête).
2. **T8** : limites décidées écrites dans les guides (essai rouge à la tête).
3. **T1e** : copies partielles réservées au titulaire du jeton, M1-e (`sync/copies.ts` ; essai rouge à la tête, W5).

**En file** (aucune question au propriétaire ; chacune devient prête quand ses choix de coordination sont pris, au moment A, et que
le chantier ou la tranche qui tient son fichier est intégré), dans l'ordre :

4. **`fuites-reunion-reponses`** (après `fuites-historique-listes`, en cours) : titres consignés rendus, valeurs et indices
   retirés, inventaire G1 fermé.
5. **FIP-a** : 10A sur le poste détenteur pour les décisions et actions créées (M1-g).
6. **T1a** : lecture distincte de la vue partielle, aperçu exact.
7. **T1b** : écrans de la vue partielle, abstention sans trace, sans composant d'écriture.
8. **T1c** : historique du projet dans la vue partielle (après FHL).
9. **T1g-n**, 10. **T1g-e** : invité sur le poste détenteur.
11. **ACC-1** : mode d'accès des personnes désignées (stockage et choix).
12. **ACC-2** : accès en lecture, lecture et modification, sur le poste détenteur.
13. **RO-a** : lecture seule imposée par le noyau à la portée `partial`, hors réunion.
14. **ACC-5** : copies partielles des personnes désignées (poste à copie).
15. **T2a** : droits par objet et par type.
16. **ACC-3** : demande d'accès à l'administrateur.
17. **T2b** : boutons absents avec note. 18. **T2c** : actions désignées dans la vue partielle. 19. **T3** : onglets déduits.
20. **ACC-4** : écrans de l'accès des personnes désignées.

**Bloquées par une question au propriétaire** : **RO-b** (Q-RO), **RO-c** (Q-PART), **FIP-b** (Q-DOC), **ACC-6** (Q-DES), **ACC-7**
(Q-VIS), **ACC-8** (Q-COPY). Q-ACC-W ne bloque aucune tranche écrite : l'option (b) demanderait une conception de la zone sync.
**Supprimées** : T4, T5, T6, T7.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

- **Fichiers** : `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts`, créés par
  `fuites-reunion-reponses` (COORD), étendus par FIP-a, T1c, T1g-n, ACC-2, ACC-5, RO-a, puis par les tranches bloquées RO-b et FIP-b,
  rejoués par T1a.
  Un seul responsable à la fois (C-8).
- **Méthode** de test : un type de réunion « Copil » avec toutes les sections (participants, ordre du jour, faits, validées,
  en attente, rejetées, incertains) et un point par défaut ; un second type « Point » (aller-retour de `setMeetingType`).
  **Les assertions portent sur des chemins** (`produced[*].title`, `proposals[*].resultItem.title`, `proposals[*].proposal.payload`,
  `agenda[*]`, `minutesDraft`, `minutesVersions`) : une recherche « dans le JSON entier » ne distingue pas un titre rendu par un chemin
  autorisé (le compte rendu) d'un titre rendu par un chemin à contrôler (défaut majeur de la relecture de la v8, §8).
- **Chaînes** (reprises des sondes C1 et C2, **redéfinies selon les décisions**) :
  - **titres consignés par la réunion, qui doivent être PRÉSENTS** pour Mia et Rémi (lecteurs de la réunion), dans les chemins
    indiqués à la ligne B1 : AGENDA (action reprise à l'ordre du jour, avec des notes ; titre visé de la modification en attente),
    AUTRE (seconde action reprise, incertaine), CIBLE (action modifiée par une proposition acceptée, titre inchangé), PRODUITE
    (titre de l'action créée), DECISION (titre **proposé** de la décision créée) et MODIFIEE (titre **retenu** de la décision
    créée : celui de l'événement `created`), MAJ (nouveau titre proposé pour AGENDA, en attente), ATTENTE (création en attente), REJ
    (création rejetée), DEFAUT (point par défaut du type), **TRANS** (titre de l'action visée par une **transition** rattachée, en
    attente), **DOCP** (titre d'un document géré produit par la réunion : élément d'un type porteur du trait `document`, accepté par
    proposition, **sans** ligne `document_details` tant qu'il n'est pas généré ; classé `produced_document` par le critère de
    `docContext`, I-g) ;
  - **valeurs qui doivent être ABSENTES** pour Mia et Rémi hors compte rendu : CHAMP (champ de l'action créée), NOUVEAU (valeur
    proposée et appliquée), VOISINE (action voisine : n'apparaît dans aucune réponse, mais `targetId` et `targetRef` de la voisine
    apparaissent dans l'historique, [V : H3]), APRES (titre de l'action créée changé après la première version), ACTUEL (champ
    actuel d'une action reprise) et, pour les fiches, VALFICHE (valeur de la fiche citée par un écart de document) ;
  - **indices absents** : `expected`, `baseRev` non nul, `stale` vrai, `toState`, `fields` non vides des chemins ci-dessus,
    `targetId` et `targetRef` des alertes illisibles de l'historique (`itemId` et `itemRef` d'un titre rendu sont, eux,
    **présents**, §2.3).
  - Les textes propres aux comptes essayés (propositions de Rémi, notes) ne portent aucun marqueur.
- **Comptes** : Mia (lit le type « réunion »), Rémi (lit et écrit ce type), Bea (invitée, lit les actions), Cara (invitée,
  « @moi »), Gil (invité sans droit), Noor (lit tout le projet), **Zoé** (désignée sur CIBLE : son nom figure dans le champ
  « Responsable » ; lit le seul type « réunion »), **Yves** (désigné sur CIBLE-Y, aucun rôle), **Max** (lit et écrit le seul type « réunion », groupe `meetings` en écriture sur le
  projet : portée `partial`), **Wil** (écrit les actions sans les lire), administrateur, mode individuel.

**Séquence** (ordre imposé ; chaque relevé nomme son étape) :

1. **Préparation, mode individuel** : méthode (avec un type porteur du trait `document`, [H]) ; actions AGENDA, AUTRE, CIBLE, CIBLE-Y,
   VOISINE, TRANS ; un document lié à CIBLE ; réunion « Copil » (point par défaut DEFAUT) ; points repris AGENDA (notes) et AUTRE
   (incertain) ; PRODUITE/CHAMP acceptée **sous un titre voisin de VOISINE, de sorte que l'acceptation porte une alerte vers elle**
   (garde : `alertsAtDecision` non vide) ; DECISION acceptée sous le titre MODIFIEE ; **DOCP (document) accepté** ; ATTENTE en attente ;
   REJ rejetée ; modification MAJ de AGENDA rattachée par `proposals.create`, en attente ; modification de CIBLE (NOUVEAU) rattachée
   et acceptée ; **transition de TRANS rattachée par `proposals.create`, en attente** ; deux créations sans marqueur, MAXA et
   MAXR, en attente (pour Max, étape 6) ; compte rendu préparé et publié (version 1) ;
   puis l'action créée renommée APRES.
2. **Équipe** : mode équipe, comptes, rôles ; Bea, Cara et Gil invités ; Zoé et Yves désignés (CIBLE, CIBLE-Y) ; mode d'accès de
   la réunion à `request` (défaut).
3. **Relevé A, avant toute écriture des comptes** : synchronisation des postes de Bea, Cara et Mia (point réel) ; copies de Bea et
   Cara ; base entière et `sync.remoteHistory` du poste de Mia ; `GET /v1/history` pour Mia.
4. **Relevé B, poste détenteur, lectures** : Mia (`meetings.get`, `preparation`, `checkProposal`, `history.list`, `items.get`) ;
   Bea, Cara, Gil (`items.get` des éléments créés, `documents.get` de DOCP) ; Noor, administrateur, mode individuel ; **Zoé et Yves
   en mode `request`**.
5. **Changement de l'élément visé** : l'administrateur modifie AGENDA (priorité) et TRANS (état). Mia relit `meetings.get`.
6. **Relevé C, Rémi, écritures, dans cet ordre** : `updateNotes` ; `setMeetingType` (Point puis Copil) ; `addAgendaPoint`
   (CIBLE, puis un titre libre) ; `updateAgendaPoint` (notes, puis incertain, puis **renvoi du titre inchangé**) du point
   AGENDA ; `moveAgendaPoint` ; `addParticipant`, `updateParticipant`, `removeParticipant` ; `createProposal`, `checkProposal` ;
   `proposals.create` (modification et transition d'une action, rattachées à la réunion : **refus attendu**, Rémi n'écrit pas les
   actions [V : RO2]) ; `acceptProposal` et `rejectProposal` (ATTENTE : **refus attendu**, A1) ; `items.get`,
   `items.update`, `items.availableTransitions`, **`items.transition`, `items.delete`, `items.restore`** de la réunion ;
   `recordings.meeting`, `recordings.list`, `recordings.captures`, **`recordings.startCapture`, `recordConsent`, `importAudio`,
   `transcript`, `previewExtraction`, `extractActions`, `previewSend`** ; `history.list`. Puis **Max** : `rejectProposal` (MAXR),
   `acceptProposal` (MAXA). Puis **Wil** : `proposals.create` d'une modification de CIBLE rattachée à la réunion (relevé d'E1 et
   d'E2).
7. **Relevé D, Rémi prépare** : `generateMinutes`, `saveMinutesDraft`, `publishMinutes` (version 2).
8. **Relevé E, après la préparation** : Mia (`meetings.get`) ; nouvelle synchronisation, copies de Bea et Cara ; document de
   l'invité au point.
9. **Relevé F, retraits** : Rémi retire le point AUTRE, le point par défaut et le point libre ; Mia et Rémi relisent
   l'historique (poste et point).
10. **Relevé H, personnes désignées** : l'administrateur passe le mode à `read`, relevé de Zoé et Yves (poste détenteur **et leurs
    postes, point réel, deux synchronisations**) ; puis `read_write` ; puis retire la désignation ; puis remet `request`.
11. **Relevé G, inventaire** : toute règle du catalogue dont la cible se résout à la réunion figure dans la table de classement
    de l'essai (§1.3.1, règle de fermeture).

**Matrice attendue** (« présents » : exigés ; « absents » : exigés absents). Colonne « Rouge à `dfacd919` » : **recalculée d'après
les sondes rejouées** [V : C2, C1, P1, H1, H3, D1 à `dfacd919`] ; une case « non (garde) » est verte à la tête et ne peut
échouer qu'après une modification fautive. Colonne « Corrigé par » : la tranche ou le chantier qui la fait passer.

| Ligne | Compte, canal | Présents exigés | Absents exigés | Rouge à `dfacd919` | Corrigé par |
|---|---|---|---|---|---|
| A1 | Bea, Cara : copie, compte rendu (version 1, brouillon) | AGENDA, AUTRE, CIBLE, NOUVEAU, PRODUITE, CHAMP, MODIFIEE, ATTENTE, MAJ, REJ, DEFAUT | APRES, DECISION, VOISINE | non (garde : filtre qui retire trop) [V : P1] | — |
| A2 | Bea, Cara : copie, liste des points | DEFAUT ; « Point n — élément du projet » (neutre : invité, Q-3) | AGENDA, AUTRE | non (garde) [V : P1] | — |
| A3 | Bea : copie, `produced` ; Cara : copie, `produced` | Bea : CHAMP, APRES ; Cara : liste vide | Bea : MODIFIEE | non (garde) [V : P1] | — |
| **A3d** | Bea, Cara (portée partielle) : copie, `produced`, **document produit** ; Gil (portée `guest`) : même copie | Gil : DOCP présent ; **Bea, Cara : selon Q-DOC** — (a) présent, (b) absent | — | Gil : non (garde : portée `guest`, liste entière, `authority.ts` l. 1835). Bea, Cara : à la tête **absent** [V code : `guestProducedFiltered` filtre tout `produced` par `accountReadsItem` pour la portée `partial`] ; FIP-a garde cet état (case de garde) ; rouge sous (a) jusqu'à FIP-b | FIP-b (Q-DOC) |
| A4 | Mia : base locale entière de son poste | — | tous les marqueurs | non (garde) [V : P1] | — |
| A5 | Mia : `sync.remoteHistory`, `GET /v1/history` | titres rendus : AGENDA, PRODUITE, MODIFIEE, REJ ; `itemId`, `itemRef` de l'élément créé ; alerte de l'acceptation de PRODUITE **présente pour un compte qui lit tout** | `targetId` et `targetRef` de VOISINE | **oui** pour `targetId`/`targetRef` [V : H3] ; « VOISINE » (titre) n'est jamais présent : cette case ne contrôle rien, elle n'est pas comptée | `fuites-historique-listes` |
| A6 | Doc (lit le seul document) : `history.list({ entityId: <document> })`, `GET /v1/history` | version, résumé neutre | VALFICHE, SECRETE-A1 (`data.from`, `key`, `to`, provenance) | **oui** [V : H2 : `divergence_applied` porte « Action SECRETE-A1 » et « Objectif SECRETE-FICHE »] | `fuites-historique-listes` |
| B1 | Mia : `meetings.get` hors compte rendu, **par chemin** | `produced[*].title` ∋ PRODUITE, MODIFIEE, DOCP ; `proposals[*].resultItem.title` ∋ PRODUITE, MODIFIEE, DOCP ; `…proposal.payload.title` ∋ PRODUITE, DECISION, CIBLE, MAJ, ATTENTE, REJ, TRANS, DOCP ; `agenda[*].title` ∋ AGENDA, AUTRE, DEFAUT ; `itemId` des points repris ; notes | CHAMP, NOUVEAU dans tout chemin `fields` ou `payload.fields` ; `expected` non nul ; `toState` ; `baseRev` non nul ; `stale` vrai ; VOISINE, ACTUEL ; **APRES hors `minutesDraft` et `minutesVersions`** | **oui** [V : C2 : `produced[]` et `resultItem` vides ; CHAMP et NOUVEAU dans `payload.fields` ; `expected` présent] | `fuites-reunion-reponses` |
| B2 | Mia : `meetings.get`, compte rendu (version 1) | comme A1 | APRES, DECISION, VOISINE | non (garde) [V : C2] | — |
| B3 | Mia : `preparation`, `checkProposal` | titres consignés de la préparation | VOISINE, CHAMP, NOUVEAU, ACTUEL | non (garde : « `preparation {}` », « `checkProposal {}` ») [V : C2] | — |
| B4 | Mia : `history.list({ entityId })` (poste) | REJ, AGENDA, AUTRE, PRODUITE, MODIFIEE (titres rendus) ; `itemId`, `itemRef` | CHAMP ; `targetId`/`targetRef` illisibles | **oui** pour les cibles [V : H3] | `fuites-historique-listes` |
| B5 | Bea, Cara, Gil : `items.get` des décisions et actions créées (poste détenteur) | Gil : accordés ; Bea : action accordée | Cara : deux refusés ; Bea : décision refusée | **oui** [V : C1] | FIP-a |
| **B5d** | Bea, Cara, Gil : `documents.get` et `items.get` de DOCP (poste détenteur) ; écriture | Gil : lecture accordée ; **Bea, Cara : selon Q-DOC** — (a) accordée, (b) refusée si leur règle masque DOCP ; document d'une autre réunion refusé | écriture refusée | à la tête : accordée aux trois (la permission dérivée couvre tous les produits, `reach.ts` l. 114-146) ; **FIP-a la garde accordée** (rouge si FIP-a tranche Q-DOC) ; rouge sous (b) jusqu'à FIP-b | FIP-b (Q-DOC) |
| B6 | Noor, administrateur, mode individuel : chaque canal des relevés B à F | réponse égale à la base (`toEqual`) | — | non (garde) | — |
| B7 | Mia : `meetings.get` après le changement de AGENDA et de TRANS | `stale: false`, `baseRev: null`, `expected: null` pour les deux | `stale: true`, `baseRev` non nul | **oui** [V : C2 : `stale` passe à `true`, `baseRev` = 1] | `fuites-reunion-reponses` |
| B8 | Mia : `items.get` de CIBLE, PRODUITE, TRANS, DECISION | — (refusé, **le titre reste visible dans `meetings.get`**) | contenu de l'élément | non (garde) [V : C2] | — |
| C1 | Rémi : `meetings.get`, `updateNotes`, `setMeetingType` (×2) | comme B1 | comme B1 | **oui** [V : C2] | `fuites-reunion-reponses` |
| C2 | Rémi : `addAgendaPoint` de CIBLE | **refus** `FORBIDDEN` (lecture exigée), message sans secret | CIBLE dans le message | non (garde) [V : C2] | — |
| C3 | Rémi : `addAgendaPoint` à titre libre | réponse de même forme que celle de l'administrateur | — | non (garde) [V : C2] | — |
| C4 | Rémi : `updateAgendaPoint` (notes, incertain) du point AGENDA | **titre AGENDA rendu**, notes de Rémi, `uncertain`, `itemId` | — | **non (garde)** : à la tête aucun cas de `filterResult` ne traite cette réponse et elle rend déjà le vrai titre [V : C2 « SECRETE-AGENDA »] ; la case échoue si un filtre est ajouté | — |
| C4b | Rémi : `updateAgendaPoint` avec le titre inchangé | aucun événement `agenda_updated`, titre conservé | titre remplacé par un intitulé neutre | non (garde) [V : `meetings/service.ts` l. 690] | — |
| C5 | Rémi : `moveAgendaPoint` | DEFAUT, titre libre, titres AGENDA et AUTRE rendus, `itemId` | — | **non (garde)** : même raison que C4 [V : C2 « SECRETE-AGENDA », « SECRETE-AUTRE »] | — |
| C6a | Rémi : `createProposal`, `checkProposal` | son propre titre ; alertes lisibles | VOISINE dans `alerts` ; CHAMP, NOUVEAU d'une autre proposition | non (garde) [V : C2 : « SECRETE-VOISINE » seulement dans `proposal.payload.title`, texte de Rémi] | — |
| **C6b** | Rémi : `proposals.create` (modification, transition) d'une action, rattaché à la réunion | refus `FORBIDDEN` : la cible est l'action, que Rémi n'écrit pas | toute chaîne de l'action dans le message | non (garde faible : refusé avant comme après) [V : RO2] | — |
| **C6c** | Wil (écrit les actions sans les lire) : `proposals.create` d'une modification de CIBLE rattachée à la réunion | **relevé, non exigé** : la réponse (E1) et le rattachement accepté (E2) ; aucune tranche de cette fiche ne filtre cette réponse ni ne refuse ce rattachement (FRR non plus) | (si C-11 retient (i) : `expected`, `toState`, titre actuel de CIBLE ; si C-18 retient (i) : refus) | **non exigée** : E1 et E2, hors périmètre ; la ligne n'échoue pas | C-11, C-18 |
| C7 | Rémi : `acceptProposal`, `rejectProposal` | refus `FORBIDDEN` | — | non (garde faible : refusées avant comme après ; elle ne voit pas un changement de ces méthodes pour qui peut les appeler, d'où C7b) [V : A1, RO2] | — |
| **C7b** | Max (portée `partial`, groupe `meetings` en écriture sur le projet) : `rejectProposal` (MAXR), `acceptProposal` (MAXA) | **chaque décision acceptée**, même décision qu'à la base ; réponse d'`acceptProposal` relevée (elle rend l'action créée, que Max ne lit pas : E1) | marqueurs des autres éléments dans les réponses | non (garde) [V : RO2] ; **rouge si RO-a refuse l'une d'elles** ; change seulement avec RO-b (Q-RO (a) : deux refus ; (b) : `acceptProposal` refusée) | — |
| C8 | Rémi : participants ; réunion : `items.update`, `items.transition` (« tenue »), `items.delete`, `items.restore` ; `meetings.schedule` **avec** `typeKey` ; `recordings.*` (écritures comprises) | **chaque écriture acceptée**, même décision qu'à la base | tous les marqueurs dans les réponses | non (garde) [V : C2 ; RO1 pour la réunion et `schedule`] ; **rouge si RO-a refuse une écriture de l'exception 3** ; la case change seulement avec RO-b (Q-RO) | — |
| C9 | Rémi : `history.list({ entityId })` | comme B4 | comme B4 | **oui** pour les cibles [V : H3] | `fuites-historique-listes` |
| D1 | Rémi : `generateMinutes`, `saveMinutesDraft`, `publishMinutes` | AGENDA, AUTRE, CIBLE, NOUVEAU, CHAMP, MODIFIEE, **APRES**, ATTENTE, MAJ, REJ, DEFAUT, **TRANS** | PRODUITE (remplacé par APRES), DECISION, VOISINE | non (garde) [V : C2]. **Cases qui figent R1** [D] : « Préparer le compte rendu » reste possible, état actuel relu ; CIBLE, NOUVEAU, TRANS exigés **présents** | — |
| E1 | Mia : `meetings.get`, compte rendu (version 2) | comme D1 | comme D1 | non (limite i7, acceptée) | — |
| E2 | Bea, Cara : copie après la nouvelle synchronisation, compte rendu | A1 et APRES | DECISION, VOISINE | non (10A) [V : P1] | — |
| E3 | Document de l'invité au point ; poste détenteur (T1g-n) | égal à la copie de Bea et de Cara, `computedAt` mis à part | — | — (T1g-n) | `T1g-n` |
| F1 | Mia, Rémi : historique après les retraits (poste et point) | DEFAUT, titre libre, AUTRE (titres rendus), REJ ; `itemId`, `itemRef` | `targetId`/`targetRef` illisibles | **oui** pour les cibles [V : H3] | `fuites-historique-listes` |
| F2 | Unitaire `acces-citations` : `proposalFor` (modification, transition, élément lu, élément non lu, élément supprimé) ; `producedFor` (titre de création, élément lu, événement `created` absent) | titre rendu, champs vides, indices neutres ; égalité pour un élément lu | — | — | `fuites-reunion-reponses` |
| G1 | Inventaire des règles du catalogue dont la cible se résout à la réunion | chaque règle classée | règle non classée | — | `fuites-reunion-reponses` |
| **H1** | Zoé, mode `request` (poste détenteur) : `items.get(CIBLE)`, documents liés ; `access.requestItemAccess` | `items.get` refusé ; demande acceptée ; `myDesignatedItems` nomme CIBLE (`open: false`) | contenu de CIBLE | **oui** : rien n'est construit [V : D1] | ACC-2, ACC-3 |
| **H2** | Zoé et Yves, mode `read` (poste détenteur) : `items.get(CIBLE)`, document lié ; écriture ; suppression ; autre action ; document non lié | lecture accordée sur CIBLE et son document lié | écriture, suppression, autre action, document non lié refusés | **oui** [V : D1 : refusé] | ACC-2 |
| **H3** | Zoé et Yves, mode `read_write` (poste détenteur) | lecture et modification de CIBLE et de son document lié ; réponses de `meetings.get` rendent CIBLE **entière** | suppression refusée ; autre action refusée | **oui** | ACC-2 |
| **H4** | Zoé, désignation retirée | lecture et écriture refusées à la lecture suivante | — | — | ACC-2 |
| **H5** | Mia, désignée nulle part, mode `read_write` | `items.get(CIBLE)` refusé | contenu de CIBLE | non (garde : le mode ne vaut que pour les désignés) | ACC-2 |
| **H6** | **Poste de Zoé** (point réel, deux synchronisations), mode `read` | copies `item:CIBLE` et `item:<document lié>` ; `items.get` local accordé ; `items.update` local **refusé** « copie reçue, en lecture seule » | autre action ; document non lié | **oui** [V : D1 : copies `item:reunion`, `project:alpha` seulement] | ACC-5 |
| **H7** | Poste de Zoé, mode `request` ; puis retour à `request` ou désignation retirée | aucune copie de CIBLE ; copie retirée au tirage suivant | contenu de CIBLE | non (garde) pour `request` ; retrait : oui | ACC-5 |
| **H8** | **Poste d'Yves** (aucun rôle), mode `read` | copie `project` + `item:CIBLE-Y` ; `projects.list` local rend le projet | autre action | **oui** [V : D1 : aucune copie, `projects.list` refusé] | ACC-5 |
| **H9** | Postes de Zoé et d'Yves, tous modes | aucun `sync.realigned` ni `access_denial` au second cycle | — | non (garde de CS-1) | — |
| **H10** | Yves (poste détenteur), mode `read` | `projects.list` rend le projet réduit à CIBLE-Y ; `access.myDesignatedItems` nomme CIBLE-Y ; `reach` inchangé (`none`) | autres actions du projet | **oui** [V : D1 : `projects.list` refusé] | ACC-2 |

Lignes ajoutées par les autres tranches : `history.list({ projectId })` (T1c, mêmes cases que B4 et F1) ; `projects.list`,
`projects.partialView` (T1a : aucun secret) ; `meetings.guestView` (T1g-n : ligne E3) ; refus des écritures d'un compte de portée
`partial` (RO-a : Tia refusée sur une action non désignée, `items.update` et `proposals.create` rattaché à la réunion compris, acceptée
sur son action désignée ; Carla acceptée sur la sienne ; Rémi et Max inchangés, chacun sur les méthodes de l'exception 3 qu'il appelle
aujourd'hui ; Basile et Pia inchangés) ; G1 étendue par RO-a (`resolvesToMeeting` = ensemble « réunion » de G1) ; écriture de la
réunion par un compte partiel (RO-b, après Q-RO) ; Basile et Pia (RO-c, après Q-PART).

- **Ce qui le rend capable d'échouer** : rouge à `dfacd919` sur les lignes marquées « oui » ; rouge si un filtre retire un **titre
  consigné** (B1), le compte rendu, une proposition en attente ou un titre de point par défaut (A1, A2, B1, B2, D1, E1, F1) ;
  rouge si un filtre est ajouté à `updateAgendaPoint` ou `moveAgendaPoint` (C4, C5) ; rouge si FIP-a change le sort des documents
  produits avant Q-DOC (gardes A3d, B5d) ; rouge si RO-a refuse une écriture de la réunion avant Q-RO (C8, C7b) ; rouge si une règle du catalogue dont la cible se résout à la réunion est ajoutée sans
  classement (G1) ; rouge si l'ordre de la séquence change (A1 et E2 diffèrent par APRES) ; rouge si l'événement `created` n'est
  plus la source du titre (B1 : MODIFIEE ≠ DECISION).
- **Si le propriétaire répond autrement**, seules les cases de la matrice changent, dans un commit de l'essai seul, puis la
  règle (§2.3).

## 4. Décisions

### 4.1 Décisions du propriétaire (prises le 18 octobre 2026) et leur traduction

Texte exact au §1.1 ; ci-dessous, ce que chacune remplace et où elle s'applique.

| Décision [D] | Remplace dans la v7 | Traduction | Où |
|---|---|---|---|
| **D-UC08-7 (1)** | question 1, options (a) à (d) | Le lecteur des réunions voit le compte rendu en entier et le titre des éléments de la réunion ; il n'ouvre pas un élément qui ne le concerne pas. **Ni (a) ni (b) ni (c) ni (d) à la lettre** : titres rendus (proche de (b)), champs et état actuel masqués (proche de (a)), compte rendu entier (jamais (c)) | §2.3 (i1, i2, i7) ; FRR ; règle déjà dans l'arbre de FHL |
| **D-UC08-ACC** | décision nouvelle | trois modes, choisis par l'administrateur ou le créateur de la réunion, pour l'action et ses documents liés, **sur tout poste** | ACC-1 à ACC-5 ; ACC-6 à ACC-8 (Q-DES, Q-VIS, Q-COPY) |
| **D-UC08-7 (2)** | question 2, (R1), (R2), (R3) | **R1** : préparation inchangée | §2.8 ; ligne D1 ; T7 supprimée |
| **D-UC08-8** | options (a), (b) | **(b)** « avec la règle D-UC08-ACC » : titre visible, élément non ouvrable sauf désignation | §2.3 (i5, i6) |
| **D-UC08-2** | options (a1), (a2), (b) | lecture seule imposée par le noyau, sauf actions désignées **et leurs documents liés** ; « ne lit qu'une partie » : portée `partial` au moins [H, Q-PART] | RO-a (en file), RO-b (Q-RO), RO-c (Q-PART), T1b, T2c |
| **D-UC08-3** | options (a), (b), (c) | **(c)** : boutons absents, note | T1b, T2a, T2b |
| **D-UC08-5** | options (A) à (D) | **(A)** : pas de droits par champ, limite écrite | T8 ; T4, T5 supprimées |
| **D-UC08-6** | options (A), (B), (B'), (C) | **(A)** : vue masquée seulement si aucun type lisible ; « voir la vue » plus tard | T3 ; T6 supprimée |

**Effets sur les tranches de la v7, un par un** :

- **T7** : supprimée (R1).
- **T2a** : devient **nécessaire** (D-UC08-3 (c), D-UC08-6 (A)).
- **T2c** : change de contenu (actions désignées dans la vue partielle) et se place **après RO-a**.
- **T4, T5, T6** : supprimées.
- **T1b** : la vue partielle ne rend aucun composant d'écriture (REP-2200) ; la garde du noyau vient avec RO-a (état intermédiaire écrit, §2.8).
- **T1c** : dépend de `fuites-historique-listes` (registre), pas d'un chantier propre.
- **`fuites-historique` (v7)** : scindé (§0, C-6) ; la v9 ne transmet plus aucune règle à `fuites-historique-listes`.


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
  projects}.ts`, `modules/types.ts`, `sync-server/authority.ts`, l'API et le service des réunions, `UC30.reunions-partagees`, `permissions.ts`,
  `my-work/**`, `features/access/**`, les écrans, le module des documents pour le port `managedDocuments` (FIP-a), et les essais
  `tests/qualite/droits-*.spec.ts`, `tests/unit/access.test.ts`, `tests/integration/access.test.ts`. **À trancher en premier** : les
  fichiers de T0 (`features/projects/**`, `features/meetings/**`, `my-work/**` : IDENTITE, registre l. 186 et 290, et U, CH-48), de
  T8 (`docs/guide/**` : S, U par CH-76, ou COORD) et de T1e (`modules/sync/**` : K, « actif » l. 68, ou COORD, l. 387 et 394). Ces
  trois tranches sont prêtes dès que leurs fichiers ont un responsable inscrit.
- **C-4** : corriger la ligne UC-08 de STATUS (§0.9) à l'intégration (les guides sont dans T8). Noter `acces-resume-projet`
  (registre l. 387-393, `3c425fce`) et `sync-fichiers-hors-portee` (l. 362-369, `778db792`) « intégrés » : le registre ne le dit
  pas aujourd'hui [V].
- **C-5** : conception de T1g. **(a1) recommandé** : deux lectures `derived`, accordées seulement à un compte invité,
  `denied` sinon, `granted` en mode individuel, port additif `meetingsOfGuest` [V : simulation, 1 seul échec, l. 52,
  adapté]. (a2) comptées à part : déconseillé (deux échecs sans `counts.derived`). (a') sans marque : déconseillé.
- **C-6 : périmètre de sécurité des réunions et de l'historique (révisé en v9).**
  - **M1-d : inscrire le reste** au registre ; **règle fixée par les décisions** (§2.3), non plus « état provisoire ».
  - **Historique : aucun second chantier, et plus aucune règle à transmettre.** `fuites-historique-listes` est inscrit (registre
    l. 439-444) et en cours (arbre `wf_a5baaab1-a48-1`, non intégré). **Il applique déjà** les décisions du 18 octobre :
    `proposal_accepted` et `agenda_*` rendus tels quels, cibles d'alerte illisibles retirées, `divergence_applied` réduit [V : § 1.6].
    La v8 lui demandait de retirer `itemRef` ; **ce n'était ni dans la décision ni dans son arbre** (son essai l. 133-141 exige des
    données égales à l'original hors alertes). La coordination ne lui transmet qu'un constat : sa règle est conforme à la fiche, qui la
    contrôle sans la prescrire. Un seul responsable de la fonction (CTRL-5).
  - **Ouvrir `fuites-reunion-reponses`** [P] (sécurité, UC-08 ; COORD) : voir sa tranche (§3). Fichiers :
    `src/backend/modules/access/service.ts`, nouveau `src/backend/modules/access/citations.ts`, essais nouveaux
    `acces-canaux-reunion` et `acces-citations` (§3.4), essai du chantier des fuites adapté ; aucun contrat, aucune migration ;
    **ne couvre plus** les trois méthodes d'ordre du jour (`addAgendaPoint` reste refusé sans lecture ; `updateAgendaPoint` et
    `moveAgendaPoint` rendent le titre du point : **c'est la décision**, et ce sont des gardes d'essai, pas des corrections) ;
    ordre : après `fuites-historique-listes` (même fichier) ; avant T1c ; **terminé quand** : `acces-canaux-reunion` et
    `acces-citations` verts sur l'assemblage (poste détenteur et point réel), avec la matrice et la séquence du §3.4 ; revue
    indépendante faite.
  - Inscrire aussi **`fuites-invite-produits`** en deux parties (FIP-a, FIP-b ; C-10), la tranche T1e et l'essai partagé.
  - M1-e : inscrire la tranche **T1e** (`copies-titulaire`, prête dès le moment A fait, §3) : même règle que les copies de réunion, par le port
    `stationCopies` (`sync/copies.ts`) ; estimée à 2 à 3,5 h ; elle débloque T1a. ACC-5 (point) et T1e (poste) ne touchent pas les
    mêmes fichiers.
- **C-7** : CS-1 (§1.7) : **corrigé** par `realign-copie-chaque-cycle` (`41a6bc9a`). Restes inscrits au registre ; l'essai
  `acces-vue-partielle-sync` de T1a et la ligne H9 les revérifient. Rien à ouvrir.
- **C-8** : `acces-sens-inchange` et `acces-canaux-reunion` sont des essais partagés : un seul responsable à la fois
  (celui de la tranche en cours). **L'instantané « avant » d'`acces-sens-inchange` est contrôlé par la revue
  indépendante** : elle crée un arbre détaché à la base de fusion, y copie l'essai de la tranche, l'enregistre
  (`ENREGISTRER=1`) et compare le fichier obtenu à celui versé (`cmp`). L'instantané porte le commit de base ; il est
  déterministe (clés triées, noms de comptes, aucune date ni identifiant). Un écart refuse la tranche.
- **C-9** : CS-2 : **corrigé** par `realign-magasin-sauvegardes` (`90850a5c`). Rien à ouvrir.
- **C-10 : M1-g, l'invité sur le poste détenteur : la règle 10A et D-SD-8 (révisé en v9).**
  - Constat [V] (§1.3) : sur le poste détenteur, la permission dérivée « invité » ouvre `items.get` d'un élément créé à
    un invité dont la règle le masque ; le point le retire de sa copie (10A).
  - **Conflit à régler** : l'essai « invité relié à un compte (R-48, ADR-K11 (b)) : objets produits par sa réunion rendus comme sur
    la base » (`tests/integration/acces-fuites-preparation-divergences.test.ts` l. 297, **intégré** dans `f12c67eb`) exige qu'un invité
    de portée partielle (Gus, portée objet sur la réunion) reçoive les éléments créés dans `meetings.get` et `meetings.preparation`.
    Le point les lui retire (10A, `guestProducedFiltered`). Les deux postes donnent deux réponses. Cette fiche ne reconçoit pas ce
    tour ; elle signale le conflit. Si la coordination doute que 10A vaille sur le poste détenteur, elle pose la question au
    propriétaire, avec ces faits.
  - **Chantier `fuites-invite-produits`** [P] (sécurité, UC-30, UC-08 ; COORD), **en deux parties** (§3). **FIP-a** : la permission
    dérivée « invité » ne couvre une décision ou action créée que si la portée du compte est **autre que `partial`** (`guest`, `none`,
    `entire` : même test que `guestProducedFiltered`, `authority.ts` l. 1835) ; pour la portée `partial`, la décision ordinaire décide
    seule (10A) ; réunion, pièces et documents produits inchangés ; le classement « document produit » vient d'un port du module
    des documents (`managedDocuments`), jamais d'une lecture de `document_details` hors de ce module (`CONTRACTS.md` l. 117-119). **FIP-b** : documents produits pour un invité partiel, après
    **Q-DOC** (§4.4) ; la v9 tranchait ce recouvrement de D-SD-8 et 10A par une interprétation ; la v10 le pose au propriétaire.
  - Ordre : après le dernier tour des fuites (fait) ; avant T1g-n ; **terminé quand** : essais verts sur l'assemblage,
    `meetings-copies` et `meetings-guests` rejoués verts, revue indépendante faite, décision sur le conflit inscrite au registre.
- **C-11 : E1, écriture sans lecture (élargi).** Qualifier le constat du §1.9 : (i) réduire la réponse d'une écriture à ce que le
  compte lit (le contrat rend un `Item` non nul : question de contrat) ; (ii) ou écrire la limite (« qui écrit un élément le voit
  en réponse ») et la dire au propriétaire ; (iii) ou poser la question au propriétaire. **Portée élargie** (annexe, sonde
  rv11) : `proposals.create` d'une modification ou d'une transition rend aussi le titre de l'élément visé et les valeurs
  proposées à un compte qui l'écrit sans le lire (Wil : `payload.title` « SECRETE-CIBLE », `payload.fields` « SECRETE-NOUVEAU ») ;
  `meetings.acceptProposal` rend l'élément créé à un compte qui ne le lit pas (Max, portée `partial` [V : RO2]).
  Rattacher au point ouvert du quatrième tour des fuites (fiche du projet). Hors des tranches de cette fiche.
- **C-12 : D-UC08-ACC, choix de coordination** (R-42, réversibles) : défaut `request` ; priorité administrateur / créateur (I-d) ;
  **« le plus fermé »** quand plusieurs réunions citent l'action (v10 : « le plus ouvert » allait contre le refus par défaut) ; défaut
  d'équipe pour une action jamais citée ; « modifier » sans suppression ni création (I-f). La portée de la désignation (I-b) et ce
  que voit une personne désignée en mode « demande » (I-h) **ne sont plus des choix de coordination** : questions Q-DES et Q-VIS. À
  inscrire au registre des décisions comme choix de la coordination, avec renvoi à la décision D-UC08-ACC.
- **C-13 : réplication du mode d'accès et des demandes** (ACC-1, ACC-3, ACC-5). **Recommandé : tables répliquées** (déclaration
  comme `meeting_agenda`, `meetings/index.ts` l. 81), réglage d'équipe par le mécanisme des capacités partagées (`5b755ca9`, fiche
  `sync-documents`). **Ce n'est plus un détail** : ACC-5 exige que **le point** lise le mode pour décider des copies, et ACC-3 que la
  demande faite sur un poste parvienne à l'administrateur. Contrôle de la zone sync avant ACC-1 : un seul responsable de la fonction
  (CTRL-5).
- **C-14 (nouveau) : amender le REP-2200** (C-1) sur trois points : lecture seule imposée par le noyau (D-UC08-2) ; boutons
  absents (D-UC08-3 (c)) ; accès des personnes désignées (D-UC08-ACC). Et le principe « une permission dérivée ne contourne
  jamais une règle de masquage » : vrai pour l'invité (10A), **amendé pour la personne désignée** (§2.1, ACC-2).
- **C-15 (nouveau) : source du titre consigné d'un élément créé** (R-42, réversible). L'événement `created` de l'élément
  (`data.title`), lu par lot dans `access/service.ts` (§2.3). Écartés : (ii) inscrire le titre dans les données de
  `proposal_accepted` (modifie une fonction du module des réunions, laisse sans titre les événements déjà inscrits) ; (iii) le titre
  actuel de l'élément (rendrait APRES, que la matrice interdit hors compte rendu). À inscrire au registre des décisions avec renvoi à
  D-UC08-7 (1).
- **C-16 : découpage de RO et état intermédiaire** (R-42). RO-a (portée `partial`, hors réunion) est en file et passe avant
  T2a et T2c ; RO-b (réunion) attend Q-RO ; RO-c (autres comptes) attend Q-PART ; l'exception 3 de RO-a (toute écriture du groupe
  des réunions ou dont la cible résolue est une réunion ; jamais par `sourceKind`) est provisoire et figée par des gardes (Rémi,
  Max). **État intermédiaire avant RO-a** (T1a
  à ACC-2) : la « lecture seule » de la vue partielle est un état de l'écran (§2.8). La coordination accepte cet état (recommandé) ou place RO-a
  avant T1b, ce qui suppose ACC-1 et ACC-2 d'abord et retarde la vue partielle (non recommandé).
- **C-17 : définition d'une tranche « prête »** (révisée en v11) : aucune décision ouverte ne la touche, **choix de coordination
  compris** ; fichiers disjoints de toute autre tranche prête et de tout chantier en cours ; intégrable seule sans rouvrir un défaut ;
  essais capables d'échouer. Une tranche qui n'attend que l'attribution de ses fichiers (C-3) est « **prête dès le moment A fait** » :
  T0, T8 et T1e ; aucune tranche n'est prête avant. Une tranche sans décision ouverte qui partage un fichier tenu est « en file ».
  Appliquée au §3.3.
- **C-18 (nouveau) : E2, rattachement d'une proposition à une réunion** (§1.10). Qualifier : (i) pour `sourceKind: 'meeting'`,
  exiger que `sourceId` soit une réunion du projet et que l'appelant passe le contrôle de `meetings.createProposal` sur elle
  (recommandé : R-21, « refus par défaut pour un accès non accordé » ; aucun écran ni module n'en dépend, §1.10) ; (ii) refuser
  `sourceKind: 'meeting'` hors du module des réunions ; (iii) écrire la limite. Fichier : `core/proposals.ts`, aussi touché par la
  tranche T0n de `sync-documents` (en série). Hors des tranches de cette fiche ; la ligne C6c relève le cas.

### 4.4 Questions au propriétaire et points ouverts

Chaque question cite les décisions en cause mot pour mot, donne les faits vérifiés et l'effet exact de chaque option. Une
recommandation [P] est donnée ; elle n'engage que la fiche. **Aucune ne bloque les tranches prêtes ou en file** : chacune bloque
seulement la tranche nommée, et les tranches en file figent son cas par une garde d'essai.

**Q-RO — écriture de la réunion par un compte de portée `partial`** (bloque RO-b)

- Question : « Un rédacteur de réunion qui ne lit qu'une partie du projet (par exemple le seul type « réunion ») peut-il écrire la
  réunion, préparer son compte rendu et décider des propositions de la réunion ? »
- Décisions en cause, mot pour mot : D-UC08-2 : « Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout,
  imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). » D-UC08-7 (2) : « R1 : « Préparer le
  compte rendu » reste possible pour tout rédacteur de la réunion, même s'il ne lit pas tous les éléments repris. »
- Faits [V : catalogue, RO1, RO2, C2, A1 ; pièces jointes et enregistrements : par le catalogue, non sondés] : à la tête,
  **Rémi** (lit et écrit le seul type « réunion », portée `partial`) écrit : notes, type, ordre du jour, participants, pièces,
  propositions de création par `meetings.createProposal`, compte rendu ; **la réunion elle-même** (`items.update` : titre, date ;
  `items.transition` : « tenue », « annulée » ; `items.delete`, `items.restore`) ; **une réunion neuve** (`meetings.schedule` avec
  `typeKey` ; `items.create` ou `proposals.create` d'un élément de type réunion) ; enregistrements (`recordings.*`). Il **n'écrit
  pas** `meetings.acceptProposal` ni `meetings.rejectProposal` (cible résolue au projet), ni `proposals.create` d'une modification
  ou d'une création d'action, même rattachée à la réunion : la cible de `proposals.create` est l'élément visé ou à créer
  (`catalog.ts` l. 196-199). **Max** (même lecture et même écriture que Rémi, plus le groupe `meetings` en écriture sur le projet ;
  portée `partial`) accepte et rejette les propositions de la réunion ; l'acceptation crée l'élément dans le projet. Le rattachement
  d'une proposition à une réunion (`sourceKind`, `sourceId`) est une donnée libre du client, que le noyau ne contrôle pas (E2,
  §1.10) : il ne compte pas comme « écrire la réunion » dans cette question.
- Options :
  - **(a) À la lettre de D-UC08-2** : un compte de portée `partial` n'écrit aucune de ces méthodes. **Effet exact** : Rémi ne peut
    plus planifier, déplacer, renommer, tenir, annuler ni supprimer une réunion, ni en écrire le contenu, ni préparer le compte
    rendu ; Max ne peut plus accepter ni rejeter une proposition de la réunion. D-UC08-7 (2) garde un effet **seulement si Q-PART
    reçoit la réponse (a)** : pour les rédacteurs qui ne lisent pas tous les
    éléments repris sans être de portée `partial` (Basile : « Lire un projet », éléments restreints ; Pia). Avec Q-PART (b), D-UC08-7
    (2) n'a plus aucun effet. Cases C1 à C9 et D1 de la matrice : « refus » pour Rémi ; C7b : « refus » pour Max.
  - **(b) Exception pour la réunion** : un compte de portée `partial` garde, selon ses rôles, les écritures de la réunion
    ci-dessus et `meetings.rejectProposal`, **sauf `meetings.acceptProposal`** (qui crée ou modifie un élément du projet),
    refusée. **Effet exact** : D-UC08-7 (2) s'applique à tout rédacteur ; Rémi garde tout ce qu'il écrit aujourd'hui ; Max garde le
    rejet et perd l'acceptation ; **toute autre écriture d'un compte de portée `partial` suit D-UC08-2** (RO-a), y compris
    `proposals.create` qui vise une action où il n'est pas désigné, même rattachée à une réunion par `sourceKind` ; un rédacteur
    partiel relit, en préparant, l'état actuel des éléments repris (limite R1, §2.8). Hors de cette question : le rattachement d'une
    proposition à une réunion sans droit sur elle (E2, C-18), qui touche tout compte, partiel ou non.
  - **(b')** Comme (b), avec une liste que le propriétaire choisit (par exemple sans `items.delete` de la réunion, ou avec
    `meetings.acceptProposal`).
- Recommandation [P] : **(b)**, qui tient les deux décisions. RO-a laisse ces écritures comme aujourd'hui en attendant, et seulement
  celles-là (gardes Rémi et Max).

**Q-PART — qui « ne lit qu'une partie d'un projet »** (bloque RO-c)

- Question : « Un compte qui ne lit pas tout le projet sans être dans le cas « portée partielle » du code — par exemple qui lit le
  projet mais seulement ses actions, ou qui lit les éléments d'un projet sans en lire la fiche — est-il en lecture seule au sens de
  D-UC08-2 ? »
- Décision en cause : D-UC08-2 (citée plus haut).
- Faits [V : `reach.ts` l. 61-65, 67-83 ; RO1 ; `DECISIONS_A_PRENDRE.md` l. 698, sonde P7] : la portée `partial` exige l'absence de
  « Lire un projet » accordé sans règle. **Basile** (« Lire un projet » sur l'espace, éléments du seul type « action ») est de
  portée `entire` : il ne lit pas les décisions et écrit les actions. **Pia** (lectures de portée projet sans règle, sans « Lire un
  projet ») n'a aucune portée (`none`) : elle lit et écrit les éléments et la réunion. La coordination définit déjà « lecture
  partielle d'un projet » par la portée `partial` (REP-2200 point 1 [C]) pour la vue partielle.
- Options :
  - **(a) Portée `partial` seulement** : Basile et Pia gardent leurs écritures selon leurs rôles. **Effet exact** : RO-a est
    complète ; un compte qui lit « Lire un projet » sans tous les éléments écrit ce que ses rôles permettent.
  - **(b) Tout compte qui ne lit pas tout le projet** (fiche et chaque élément) : Basile et Pia passent en lecture seule, sauf
    actions désignées (et réunion selon Q-RO). **Effet exact** : tranche RO-c ; Basile ne peut plus modifier les actions qu'il lit.
- Recommandation [P] : **(a)** : elle suit la définition déjà en vigueur et le modèle des postes (un compte `entire` reçoit les lignes
  réelles du projet, Q-10 ne le met pas en lecture seule) ; (b) rendrait en lecture seule tout compte privé d'un seul type.

**Q-DOC — documents produits par la réunion, invité dont la règle les masque** (bloque FIP-b)

- Question : « Un invité qui lit déjà une partie du projet, et dont la règle masque un document produit par la réunion (par exemple le
  fichier du compte rendu), reçoit-il ce document ? »
- Décisions en cause, mot pour mot : D-SD-8 : « A : l'invité d'une réunion reçoit en lecture seule les documents produits par la
  réunion (par exemple le fichier du compte rendu). » R-53, sujet 10 : « Éléments produits par une réunion, vus par un invité (zone 2
  m9) », option « **A** : règles de masquage appliquées à l'invité ». Précision : « on envoie le compte rendu ».
- Faits [V : `authority.ts` l. 1827-1836 ; `reach.ts` l. 114-146 ; `DECISIONS_A_PRENDRE.md` l. 160-170] : D-SD-8 a été posée sans
  le cas de l'invité partiel. Aujourd'hui, ce document est **lisible sur le poste détenteur** (permission dérivée) et **absent de la
  copie** de l'invité au point (filtre de la portée `partial`) : deux réponses.
- Options : **(a) D-SD-8 prime** : l'invité le reçoit en lecture seule, sur les deux postes ; **(b) 10A prime** : sa règle s'applique,
  il ne le reçoit sur aucun poste.
- Recommandation [P] : **(a)** : D-SD-8 vise ces objets nommément, et le compte rendu est déjà envoyé à tout invité (10A, précision).

**Q-COPY — copie d'une action désignée que la règle du compte masque** (bloque ACC-8)

- Question : « Une personne désignée sur une action que sa règle de masquage lui cache reçoit-elle cette action sur son poste à
  copie, quand le mode lui en ouvre l'accès ? »
- Décisions en cause, mot pour mot : D-UC08-7 (1) : « Une personne désignée sur une action (responsable ou intervenante) doit pouvoir
  ouvrir cette action et ses documents liés : voir D-UC08-ACC. » R-48 Q-11 : « Éléments cachés par une règle » → « ne sont pas
  copiés ».
- Faits [V : `authority.ts` l. 2016-2082, `access/service.ts` l. 545-550 ; D1] : aujourd'hui aucune action désignée n'est copiée.
  ACC-2 l'ouvre sur le poste détenteur ; ACC-5 la copie si aucune règle ne la cache.
- Options : **(a) D-UC08-ACC prime** : copiée, en lecture seule ; **(b) Q-11 prime** : non copiée ; ouverte sur un poste qui
  détient le projet.
- Recommandation [P] : **(a)** : la décision la plus récente nomme la personne désignée ; la copie reste en lecture seule.

**Q-DES — qui est « désignée » sur « une action »** (bloque ACC-6)

- Question : « Quels champs désignent une personne « responsable ou intervenante », et sur quels éléments ? »
- Décision en cause : D-UC08-7 (1) (citée plus haut) et D-UC08-ACC : « Accès d'une personne désignée sur une action qu'elle ne lit
  pas : […] ».
- Faits [V : `simple-1.3.0.ts` l. 27, 31, 53, 88, 91 ; `method.ts` l. 49, 242] : le type « action » porte le trait `action` et un
  champ personne, `responsable`, rôle `assignee` ; le type « décision » a le rôle `assignee` sur `decideur` ; aucun champ
  « intervenant » dans les méthodes fournies ; une méthode du Studio peut en ajouter ; un champ personne est un nom libre.
- Options : **(a)** le champ du rôle `assignee` des types porteurs du trait `action` ; **(b)** tout champ personne des types porteurs
  du trait `action` ; **(c)** tout champ personne de tout élément.
- Recommandation [P] : **(b)** : elle couvre « intervenante » dans une méthode qui a ce champ, sans ouvrir les décisions ni les
  autres éléments. Les tranches en file construisent (a), commune aux trois.

**Q-VIS — ce que voit, en mode « demande », une personne désignée qui ne lit ni l'action ni une réunion qui la cite** (bloque ACC-7)

- Question : « En mode « demande d'accès », que voit d'une action une personne désignée qui ne lit rien du projet ? »
- Décision en cause : D-UC08-ACC (« demande d'accès à l'administrateur »).
- Faits : sans aucune entrée, cette personne ne sait pas qu'elle est désignée et ne peut pas demander l'accès ; un lecteur de la
  réunion voit déjà le titre (D-UC08-8).
- Options : **(a)** la référence et le titre de l'action, dans « Mon travail » ; **(b)** seulement l'existence (« une action vous
  désigne dans un projet ») ; **(c)** rien : la demande n'est possible que depuis une réunion qu'elle lit.
- Recommandation [P] : **(a)** : sans elle, le mode « demande » ne sert pas à une personne extérieure au projet.

**Q-ACC-W — modifier depuis un poste à copie partielle** (aucune tranche écrite ne l'attend)

- Question : « Une personne désignée sur une action avec le mode « accès automatique en lecture et modification », dont le poste ne
  détient qu'une copie partielle du projet, doit-elle pouvoir modifier l'action depuis ce poste ? »
- Rappel : Q-10 (ii) : « seulement sa partie, en lecture seule » (« ne peut plus modifier, depuis ce poste, même ses propres
  éléments ») ; D-UC08-ACC : « accès automatique en lecture et modification ».
- Options : **(a) non** : la modification se fait sur un poste qui détient les lignes réelles du projet (rien à construire) ;
  **(b) oui** : exception à Q-10 (ii), avec un chemin d'écriture sur copie rejoué au point (conception de la zone sync, à chiffrer).
- Recommandation [P] : **(a)** jusqu'à ce qu'une équipe réelle le demande. La garde existante « copie reçue, en lecture seule » reste.

**Points ouverts sans question** :

- **Alignement de l'invité** (I-e) : l'invité garde « un intitulé neutre » (Q-3) pour les points repris d'un élément ; le
  lecteur voit le titre (D-UC08-8). Si le propriétaire veut que l'invité voie aussi le titre, une ligne du §2.3 change, sans
  autre tranche.
- **Écrans de la réunion dans la vue partielle** (§2.8) : non demandés par les décisions ; à décider quand une personne le
  réclamera.
- **E1** (C-11) ; **conflit de C-10** ; **Windows et facturation** (§2.7).

## 5. Risques et parades

- **Fuite par une lecture ouverte au lecteur partiel.** Parade : liste fermée par tranche (§2.2), essais sur le contenu,
  instantané « sens inchangé » contrôlé par la revue, revue indépendante.
- **Fuite par un canal non contrôlé** (défaut majeur des deux dernières relectures). Parade : inventaire fermé (§1.3.1),
  sondé méthode par méthode ; ligne G1 de l'essai (clé non classée = échec) ; règle par information (§2.3) appliquée par
  une seule fonction ; essai sur tous les canaux, écritures et base locale entière comprises.
- **Fuite par un indice non textuel** (`stale`, `baseRev`, identifiants). Parade : cases d'indices des lignes B1 et B7 (C4 et C5 gardent
  les titres de l'ordre du jour).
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
- **Perte des sauvegardes automatiques** (CS-1, CS-2) : corrigée (`41a6bc9a`, `90850a5c`). Parade : témoin dans l'essai de CS-1.
- **Travaux concurrents** : `fuites-historique-listes` (en cours, seul chantier qui touche ces fonctions), `fuites-reunion-reponses`,
  FIP-a, FIP-b, tranches T4 et T5 de `sync-documents` (`authority.ts`), T0m, T1d, T3, T4 de `sync-documents` et CF-R, CF5 de
  `connecteurs-familles` (`meetings/**`, `types.ts`, `documents/index.ts`), T1e (`sync/copies.ts`) ; arbre d'audit `wt-q` (inactif,
  `access/index.ts`, `types.ts`). Parade : ordre du §3.2 ; P-8 refait avant chaque tranche (il l'a été trois fois le 2026-10-19 :
  les arbres ont changé entre la v9, la v10 et la v11).
- **Base mouvante.** Parade : fonctions citées, pas seulement des lignes ; relecture de la version intégrée.
- **Points anciens** pour `fuites-historique-listes` (§2.5) ; **postes anciens** : aucune tranche ne change le protocole.
- **Accès ouvert par la désignation à une personne qui s'est désignée elle-même** (ACC-2, mode automatique). Parade : défaut
  `request` ; texte de l'écran de choix qui dit la limite ; désignation et changement de mode journalisés ; essai H2 à H5.
- **Filtre trop sévère** (titres retirés alors que la décision les veut visibles). Parade : cases « présents » de la matrice
  (B1, C4, C5), qui échouent si un titre consigné disparaît.
- **Deux décisions qui se contredisent ou se recouvrent** (D-UC08-2 et D-UC08-7 (2) ; D-SD-8 et 10A ; D-UC08-ACC et Q-11). Parade :
  une question par recouvrement (Q-RO, Q-DOC, Q-COPY) ; la tranche touchée est bloquée ; la tranche en file laisse le cas comme
  aujourd'hui et le fige par une garde (C8, A3d, B5d, garde Carla d'ACC-5).
- **Interprétation présentée comme une décision** (portée de « partiel », de « désignée », de ce que voit une personne désignée).
  Parade : marquée [H], posée au propriétaire (Q-PART, Q-DES, Q-VIS) ; les tranches en file ne construisent que le cas commun à
  toutes les options.
- **Boutons absents à tort** (D-UC08-3 (c)). Parade : « certainement » (T2a) ; doute = bouton présent ; le noyau refuse de
  toute façon.
- **Deux responsables ou deux règles pour l'historique** (CTRL-5). Parade : la v9 ne prescrit plus rien à `fuites-historique-listes` ;
  les cellules d'historique de la matrice sont des gardes sur sa sortie (colonne « Corrigé par »).
- **Réplication du mode d'accès** (C-13). Parade : contrôle de la zone sync avant ACC-1 ; ACC-5 fermé par défaut si le mode n'est pas au point.
- **Personne désignée sans copie de son action** (M8). Parade : ACC-5, sonde D1, lignes H6 à H10 sur point réel.
- **Titre consigné pris dans la mauvaise source** (défaut majeur de la v8). Parade : source unique (événement `created`, C-15),
  assertions par chemin (B1), essai unitaire de `producedFor` (F2).
- **Documents produits mal classés** (élément de type document sans ligne `document_details`). Parade : critère de `docContext`
  (trait ou ligne) ; essai unitaire de classement (FIP-a) ; fixture DOCP sans ligne.
- **Exception contournable par un paramètre du client** (défaut majeur de la relecture de la v10 : `sourceKind`). Parade :
  `resolvesToMeeting` ne lit que la cible résolue de l'appel, `typeKey` avant `objectId` (piège de l'écriture de service) ; cas Tia
  rouge à la tête ; unitaire `acces-resout-reunion`.
- **Garde qui ne garde rien** (compte refusé avant comme après). Parade : chaque garde de l'exception 3 est écrite avec un compte qui
  appelle la méthode aujourd'hui (Rémi, Max) ; les refus de Rémi sont relevés, non comptés.
- **Écriture dans une réunion sans droit sur elle** (E2). Parade : constat transmis (C-18) ; ligne C6c relevée.
- **Lecture de la table d'un autre module** (FIP-a, v10). Parade : port du module des documents ; essai d'égalité avec `docContext`.
- **« Lecture seule imposée par le noyau » annoncée avant d'être vraie.** Parade : état intermédiaire écrit (§2.8), STATUS « décidé,
  en construction », RO-a avant T2a et T2c.

## 6. Estimations recalculées [H]

R-52 demande des « estimations en durée réelle » [D]. La durée réelle vient surtout des tours de relecture.

**Deux points d'étalonnage** [V : registre et `git show --numstat`, repris de la v7 ; aucun chantier de cette fiche n'est intégré] :

| Chantier | Inscrit | Intégré | Durée | Source modifiée | Essais | Tours |
|---|---|---|---|---|---|---|
| `acces-resume-projet` | `cbc6e4e1` 00:31Z | `3c425fce` 04:43Z | 4 h 12 | 298 lignes (+268/−30), un fichier | 435 lignes | deux |
| `sync-fichiers-hors-portee` | `0b031dad` 23:48Z (veille) | `778db792` 04:43Z | 4 h 55 | 420 lignes (+391/−29), neuf fichiers | +732/−2, quatre fichiers | deux |

- Règle gardée : environ une heure par 100 lignes de source, essais et un tour compris ; une demi-fois de plus pour un second
  tour. Les chantiers de sécurité qui touchent plusieurs canaux prennent plus de tours (`fuites-preparation-divergences` en a eu quatre).
  **Autre point de comparaison, à la tête** : `fuites-historique-listes` ajoute 864 à 922 lignes à `access/service.ts` et six essais
  (2 139 lignes), après six tours, toujours en cours [V : arbres `wf_a5baaab1-a48-1` et `-3`, 12 h 48] : les estimations de `fuites-reunion-reponses`
  et d'ACC-2 sont de cet ordre ou en dessous.

| Tranche | Contenu estimé | Durée d'agent [H] | Attente avant de pouvoir partir |
|---|---|---|---|
| T0 | ~200 lignes d'écran ; 1 unit-web ; 2 e2e | 2,5 à 4 h | aucune |
| T8 | deux guides ; un essai unitaire | 1 à 1,5 h | aucune |
| **T1e** | ~40 à 80 lignes (`sync/copies.ts`) ; un essai (~250 lignes) ; un ou deux tours | 2 à 3,5 h | aucune |
| `fuites-reunion-reponses` | ~180 à 260 lignes (`proposalFor`, `producedFor`, lecture par lot des titres de création) ; ~750 lignes d'essai ; trois tours | 6 à 8,5 h | `fuites-historique-listes` |
| FIP-a | ~100 à 170 lignes (port des réunions, **port des documents** `managed.ts`, `reach.ts`, `service.ts`) ; trois essais ; deux ou trois tours | 3,5 à 5 h | `fuites-reunion-reponses` |
| T1a | ~400 lignes ; 5 essais nouveaux ; 2 adaptés ; simulation à refaire à la tête ; deux tours | 6 à 9 h | T0, T1e, FIP-a (série), C-1, C-2 |
| T1b | ~330 lignes d'écran ; 1 unit-web ; 1 e2e (six comptes) | 3,5 à 5,5 h | T0, T1a |
| T1c | ~60 lignes de noyau ; 1 e2e ; 3 essais étendus | 2 à 3,5 h | T1b, `fuites-historique-listes` |
| T1g-n | ~420 lignes ; 2 essais nouveaux ; 2 adaptés ; deux tours | 5,5 à 8 h | T1a, C-5, FIP-a |
| T1g-e | ~130 lignes d'écran ; 1 unit-web ; 1 e2e | 1,5 à 2,5 h | T1g-n, T1b |
| ACC-1 | ~250 lignes ; migration répliquée ; contrats ; 2 essais ; deux tours | 4 à 6 h | FIP-a, C-12, C-13 |
| ACC-2 | ~350 à 450 lignes de noyau (dérivée « désigné », `readableItemsOf` étendu, `myDesignatedItems`) ; catalogue ; 2 essais nouveaux, 2 adaptés ; deux tours | 6,5 à 10 h | ACC-1 |
| RO-a | ~170 à 250 lignes (dont `resolvesToMeeting`) ; essai nouveau avec une garde par méthode de l'exception 3 ; essais existants adaptés (simulation à refaire) ; deux tours | 5,5 à 8 h | ACC-2 |
| ACC-5 | ~170 à 250 lignes (`partialCopies`, `accountReadsItem`, `hiddenByRule`, candidats) ; 1 essai point réel ; lignes H6 à H9 ; deux tours | 5,5 à 8 h | ACC-2, C-13 |
| T2a | ~150 lignes ; 1 essai ; calcul par la décision du noyau (désignation, lecture seule, copie) | 3 à 4,5 h | RO-a, ACC-2 |
| ACC-3 | ~320 lignes ; table répliquée ; 1 essai (deux postes) ; deux tours | 5,5 à 8 h | ACC-2, C-13 |
| T2b | ~300 lignes d'écran ; 2 essais | 3 à 5 h | T2a, T1b |
| T2c | ~100 lignes ; 1 essai | 1,5 à 2,5 h | T2b, RO-a |
| T3 | ~100 lignes ; 2 essais | 1,5 à 2,5 h | T2a, T1b |
| ACC-4 | ~350 lignes d'écran (dont « Mon travail ») ; 1 e2e ; 1 unit-web | 4,5 à 7 h | ACC-3, ACC-5, T2a, T1g-e |
| RO-b | ~20 à 40 lignes ; essais de la réunion adaptés (**bloquée** : Q-RO) | 1,5 à 3 h | Q-RO, RO-a |
| RO-c | ~60 à 100 lignes (`readsWholeProject`) ; essais (**bloquée** : Q-PART) | 2,5 à 4 h | Q-PART, RO-a |
| FIP-b | ~30 à 60 lignes ; lignes A3d, B5d (**bloquée** : Q-DOC) | 1,5 à 2,5 h | Q-DOC, FIP-a |
| ACC-6 | une constante, deux cases d'essai (**bloquée** : Q-DES) | 1 à 2 h | Q-DES, ACC-1 |
| ACC-7 | `myDesignatedItems`, « Mon travail » (**bloquée** : Q-VIS) | 1,5 à 2,5 h | Q-VIS, ACC-2, ACC-4 |
| ACC-8 | `accountReadsItem`, garde Carla (**bloquée** : Q-COPY) | 1,5 à 2,5 h | Q-COPY, ACC-5 |

- Tranches de la fiche **prêtes ou en file**, hors `fuites-reunion-reponses` et FIP-a : **T0, T8, T1e, T1a, T1b, T1c, T1g-n, T1g-e,
  ACC-1, ACC-2, RO-a, ACC-5, T2a, ACC-3, T2b, T2c, T3, ACC-4 : 64,5 à 99 h** d'agent. Avec `fuites-reunion-reponses` (6 à 8,5 h) et
  FIP-a (3,5 à 5 h) : **74 à 112,5 h**. Avec les six tranches bloquées (9,5 à 16,5 h) : **83,5 à 129 h**. (v10 : 73,5 à 112 h et 83 à
  128,5 h ; l'écart vient du port des documents de FIP-a. Les cas Tia et Max de RO-a et la garde d'écriture de T1e tiennent dans
  leurs estimations : mêmes harnais. v9 : 61 à 94 h, 70 à 107,5 h, 71,5 à 110,5 h.)
- **Chemin critique de T1a** : T0 (2,5 à 4 h) et T1e (2 à 3,5 h), prêtes dès le moment A fait, en parallèle ; puis la série de `access/service.ts` :
  `fuites-historique-listes` (en cours), `fuites-reunion-reponses` (6 à 8,5 h), FIP-a (3,5 à 5 h). T1a peut partir après environ
  9,5 à 13,5 h d'agent de cette série, plus le reste de `fuites-historique-listes` [H]. T0 et T1e partent dès le moment A (C-3).
- Hors de cette fiche, pour mémoire [H] : `fuites-historique-listes` (en cours, estimation du registre) ; CS-1 et CS-2 : faits ;
  E1 : non chiffré (C-11) ; tranches T4 et T5 de `sync-documents` : chiffrées par leur fiche ; Q-ACC-W (b) : non chiffré.
- **Délai calendaire** : non chiffré. La série sur `access/service.ts` (dix-huit tranches et chantiers, bloquées comprises) fixe le
  rythme.
- Aucune bibliothèque nouvelle (D-06, R-52 Q-23).

## 7. Reproduire les constats

Preuves gardées hors dépôt :

- **v13 (révision v11 de la fiche, à `dfacd919`)** : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/uc08v11/`
  - source : `zz-uc08v13-ro2.test.ts` (RO2) ; relevé : `ro2.txt` ; version précédente de la fiche : `v10-original.md` ; script des
    remplacements : `apply.py`, `e1.py` à `e8.py` ;
  - commande, depuis une archive de la tête (`git archive dfacd919` sous `/dev/shm/uc08v13/head`, `node_modules` relié,
    `vitest.sonde.mts` avec `cacheDir: '/dev/shm/uc08v13/vitecache'`) :
    `TMPDIR=/dev/shm/uc08v13/tmp SONDE_OUT=/dev/shm/uc08v13/out/ro2.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v13-ro2.test.ts`
    (un essai, vert, 5,7 s ; archive retirée ensuite).
- **v12 (révision v10 de la fiche, à `dfacd919`)** : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/uc08v10/`
  - source : `zz-uc08v12-ro.test.ts` (RO1) ; relevé : `ro.txt` ; version précédente de la fiche : `v9-original.md` ;
  - commande, depuis une archive de la tête (`git archive dfacd919`, `node_modules` relié, `vitest.sonde.mts` avec
    `cacheDir: '/dev/shm/uc08v12/vitecache'`) :
    `TMPDIR=/dev/shm/uc08v12/tmp SONDE_OUT=$PWD/out/ro.txt npx vitest run --config vitest.sonde.mts tests/integration/zz-uc08v12-ro.test.ts`.
- **v11 (révision v9 de la fiche, à `dfacd919`)** :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches17/v9/preuves/`
  - sources nouvelles : `zz-uc08v11-designe.test.ts` (D1 : postes de Zoé et d'Yves, point réel), `zz-uc08v11-hist3.test.ts` (H3 :
    données de `proposal_accepted`) ;
  - relevés : `ecritures-head.txt` et `resume-head11.txt` (C2), `uc08v8-canaux-head.txt` (C1), `uc08v8-poste-head.txt` (P1),
    `uc08v6-hist-head.txt` (H1, H2), `uc08v5-w-head.txt` (W1 à W6), `uc08v10-accept-head.txt` (A1), `uc08v10-journal-doc-head.txt`
    (J2), `uc08v11-designe-head.txt` (D1), `uc08v11-hist3-head.txt` (H3), et les journaux `log-*.txt` ;
  - comparaison : les relevés C2, C1, P1, H1, H2, A1, J2 sont **identiques** (`cmp`) à ceux du troisième tour de la v7 ; W4 diffère
    (correctif intégré).
- **v10 (reprises)** :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/uc08-preuves-v10/`
  (sources `zz-uc08v10-*.test.ts`, `vitest.sonde.mts`, `resume.py` ; relevés `v10-out-*`).
- **v8 (reprises)** : `…/conception/v4/uc08-preuves-v8/` : `zz-uc08v8-canaux.test.ts` (C1), `zz-uc08v8-poste.test.ts` (P1),
  `zz-uc08v8-journal.test.ts` (J1), `zz-uc08v6-hist.test.ts` (H1, H2), `zz-uc08v5-w.test.ts` (W1 à W7) et leurs relevés.
- Plus anciennes, même source : `…/conception/v3/uc08-preuves-v6/` (S10, B1, B2, simulations de T1g-n et de C-2) ;
  `…/conception/v3/uc08-preuves-v5/` (W, S1 à S9, F1, 77 fichiers) ; scripts
  `…/scratchpad/rv-uc08v2-scripts/sim_t1a.py`, `…/conception/v3/uc08-preuves-v4/sim_c2_actif.py`,
  `…/conception/v3/uc08-preuves-v5/sim_t1a_apercu.py` (**périmés pour T1a** : à refaire à la tête).

Commandes, depuis une archive de la tête (`git archive HEAD`, `node_modules` copié), `TMPDIR` et `cacheDir` sous `/dev/shm` ; sondes
copiées dans `tests/integration/` ; `vitest.sonde.mts` du dossier v10 avec `cacheDir` adapté :

```bash
export TMPDIR=/dev/shm/uc08v11/tmp
for t in zz-uc08v10-ecritures zz-uc08v10-accept zz-uc08v10-journal-doc zz-uc08v8-canaux zz-uc08v8-poste zz-uc08v6-hist \
         zz-uc08v5-w zz-uc08v11-designe zz-uc08v11-hist3; do
  SONDE_OUT=$PWD/out/$t.txt npx vitest run --config vitest.sonde.mts tests/integration/$t.test.ts
done
python3 -I resume.py out/zz-uc08v10-ecritures.txt
```

Pour reprendre une sonde comme essai du dépôt, la responsabilité doit d'abord être attribuée (§3.2, point 1).

## 8. Réponses à la relecture

### Réponses à la relecture d'architecte de la version 10 (2026-10-19), défaut par défaut

Verdict de la v10 : non approuvée, un défaut majeur et sept mineurs. Chacun est traité ci-dessous, avec sa vérification à la tête
(`dfacd919`, `git status` vide) et, pour le majeur, une sonde nouvelle (RO2, archive `/dev/shm/uc08v13`, retirée ensuite).

**Majeur — l'exception 3 de RO-a et les faits de Q-RO incluent `proposals.create` « rattaché à une réunion (`sourceKind:
'meeting'`) ».** **Juste. Corrigé.**

- Vérifié [V] : `catalog.ts` l. 196-199 (cible `firstOf[item('itemId'), newItem(projectId, targetTypeKey)]`) ; `core/access/targets.ts`
  l. 56-65 (`CallTarget` : ni `sourceKind` ni `sourceId`) ; `api/core.ts` l. 49 (`sourceKind` : chaîne libre) ; `core/proposals.ts`
  l. 140-143 (seul contrôle de `sourceId` : existence dans le projet) et l. 200-205 (pour une création, l'écriture de service prend
  `sourceId` comme objet). **RO2** reproduit la sonde de la relecture et l'étend : Rémi refusé sur `proposals.create` d'une action,
  accepté sur la création d'un élément de type réunion ; Tia acceptée, et ses propositions apparaissent dans la réunion qu'elle ne lit
  pas ; `sourceKind: 'bidon'` accepté ; **Max** (portée `partial`, groupe `meetings` en écriture sur le projet) accepte et rejette
  les propositions de la réunion.
- Corrigé :
  - **RO-a** : `proposals.create` n'entre dans l'exception 3 que si sa cible est un élément de type réunion ; `resolvesToMeeting` ne
    lit que la cible résolue (`typeKey` avant `objectId`, pour ne pas laisser passer l'écriture de service d'une création dont
    `objectId` est la réunion : piège trouvé en vérifiant l. 200-205) ; jamais `sourceKind`.
  - **Gardes** : chacune avec un compte qui appelle la méthode aujourd'hui — Rémi pour les écritures de la réunion, **Max pour
    `acceptProposal` et `rejectProposal`** (ligne C7b) ; les refus de Rémi sont relevés, non comptés. **Cas Tia** rouge à la tête :
    proposition rattachée à une réunion sur une action non désignée, refusée après RO-a ; unitaire `acces-resout-reunion`.
  - **Q-RO** : faits refaits (Rémi n'écrit ni `proposals.create` d'une action ni les décisions de proposition ; Max les décisions) ;
    effet exact de (a) et (b) refait : sous (b), toute écriture d'un compte `partial` hors de la réunion suit D-UC08-2, y compris
    `proposals.create` sur une action non désignée ; Max garde le rejet et perd l'acceptation.
  - §0.7, §1.3.1 (lignes `proposals.create` et `acceptProposal`), §1.4, §2.1, §2.8, §3.4 (C6b, C6c, C7, C7b, étape 6), §4.3 (C-16)
    et la réponse « même raison » de la v9 (marquée **[Dépassé depuis la v11]**) suivent.
- **Constat nouveau, hors relecture : E2** (§1.10). Le rattachement d'une proposition à une réunion n'est pas contrôlé : Tia écrit
  dans la liste des propositions d'une réunion qu'elle ne lit ni n'écrit. Ce n'est ni le rédacteur de Q-RO ni une lecture ; c'est
  une modification non autorisée (M3), pour tout compte. Transmis à la coordination (**C-18**, option recommandée : exiger le droit
  de `meetings.createProposal` sur la réunion) ; aucune tranche de cette fiche ne le corrige (`core/proposals.ts` est aussi touché
  par `sync-documents` T0n).

**Mineur — FIP-a fait lire `document_details` par `meetings/guests.ts` ; ACC-2 et §2.8 gardent la définition par la ligne.**
**Juste. Corrigé.**

- Vérifié [V] : `CONTRACTS.md` l. 117-119 ; `modules/types.ts` l. 735-746 (aucun port du module des documents) ; `docContext`
  (`documents/service.ts` l. 1234-1243) ; `access/service.ts` l. 1353-1355 (le module `access` trouve un port parmi les modules) ;
  `meetings/guests.ts` l. 25-43 (`guestsOf` ne lit que les tables de la réunion, `links` et `access_accounts`).
- Corrigé : port **`managedDocuments.isManagedDocument`** du module des documents (`documents/managed.ts`, `documents/index.ts`,
  `modules/types.ts`) ; `guestRelation` rend seulement `'produced'` ; `access` combine. Essai d'égalité du port avec `docContext`.
  ACC-2, §2.8 et I-g définissent le document lié ou produit par le critère de `docContext`, lu par ce port. Fichiers ajoutés à
  FIP-a, au §2.4 et au §3.1, avec les chevauchements nouveaux (`sync-documents` T3, T4 sur `documents/index.ts`). Estimation de
  FIP-a : 3,5 à 5 h (au lieu de 3 à 4,5 h) ; sommes du §6 refaites.

**Mineur — contrôle P-8 déjà périmé.** **Juste. Corrigé.** À 12 h 44-12 h 48 [V : `git worktree list`, `git diff HEAD --numstat`,
`cmp`] : `wf_a5baaab1-a48-1` n'est plus verrouillé (changements indexés, 11 h 51, +864/−15, six essais, 2 139 lignes ;
`OBJECT_CONTENT_EVENTS` l. 226, `reduceAcceptedProposal` l. 1937 : les chiffres de la relecture, « +879/−15 », comptaient les
879 lignes changées) ; un **sixième tour** a démarré dans `wf_a5baaab1-a48-3` (verrouillé, créé à 12 h 43 avec le même contenu,
+922/−15 à 12 h 48 : avertissements des exécutions d'assistant). L'essai d'historique est identique (`cmp`) ; l'attente de la l. 138
est inchangée ; A5, B4, C9 et F1 restent justes. `/dev/shm/review18-fhl` n'existe plus. §0, §1.4, §1.6, §3.1, §5, §6 mis à jour.

**Mineur — C6b et l'étape 6 présentent `proposals.create` de Rémi comme un cas d'E1.** **Juste. Corrigé.** Rémi est refusé [V : RO2].
C6b devient une garde faible (refus) ; **C6c** relève E1 et E2 avec **Wil**, qui écrit les actions sans les lire ; l'étape 6 dit
« refus attendu » pour Rémi et ajoute Max et Wil ; Max et Wil sont dans la liste des comptes.

**Mineur — C-17 dit « prête » alors que T0, T8 et T1e attendent des choix de coordination.** **Juste. Corrigé.** Vérifié [V] au
registre : `my-work/**` à IDENTITE (l. 186, l. 290) et à U (CH-48) ; écrans de COORD transférés à U (l. 77) ; `docs/guide/**` (S ;
U, CH-76) ; `modules/sync/**` à K, « actif » (l. 68), contre « K clos, repris par COORD » (l. 387, l. 394). C-17 compte désormais les
choix de coordination parmi les décisions ouvertes ; T0, T8 et T1e sont « **prêtes dès le moment A fait** » (titres, §0.8, §3.2,
§3.3, C-3, C-6) ; C-3 met leur attribution en premier. **Aucune tranche n'est prête avant le moment A.**

**Mineur — passages historiques qui disent RO-a « prête ».** **Juste. Corrigé.** Renvois **[Dépassé depuis la v10]** au §0.7 (« Ce que
la v9 avait changé ») et dans les réponses à la relecture de la v8 (RO scindée ; Q-RO et RO) ; renvois **[Dépassé depuis la v11]**
là où la v10 disait T0, T8, T1e « prêtes » et `proposals.create` « même raison ».

**Mineur — migration d'ACC-1 absente du tableau du §3.1.** **Juste. Corrigé.** Lignes `meetings/migrations.ts`
(`meeting_access_mode`, ACC-1) et `access/migrations.ts` (réglage d'équipe selon C-13, ACC-1 ; `access_requests`, ACC-3) ;
`meetings/index.ts` (déclaration répliquée, ACC-1) séparée de `meetings/guests.ts` ; ACC-1, ACC-3 et le §2.4 nomment ces fichiers ;
ACC-1 et ACC-3 sont en série sur `access/migrations.ts`. Relevé en plus : `meetings/service.ts` et `meetings/index.ts` sont aussi
touchés par `sync-documents` T0m, et `modules/types.ts` par `sync-documents` T1d et `connecteurs-familles` CF-R, CF5 (§3.1).

**Mineur — T1e change sans essai la réponse de la garde « copie reçue ».** **Juste. Corrigé.** Vérifié [V : `core/handlers.ts`
l. 113-121 ; `sync/copies.ts` l. 62-79]. T1e décrit l'effet (autre compte choisi : `NOT_FOUND` au lieu de `FORBIDDEN` « copie
reçue », rien d'écrit) et le retient [P] : c'est la réponse d'un identifiant inconnu, qui ne révèle pas la copie du titulaire. Essai :
Wanda, `items.update` et `projects.update` sur une copie, rouge à la tête ; Lou et poste sans compte choisi, garde. §2.6, §2.8 et
§3.2 le disent. Relevé en plus : T1e lit `access_accounts` comme `requireTokenHolder` du même module (`sync/service.ts`
l. 1698-1704) ; la fusion des deux tests est [P], hors de T1e, pour garder `sync/service.ts` hors de la tranche.

**Constats de cette révision, hors relecture** [V]

- E2 (§1.10, C-18), ci-dessus.
- Piège de l'écriture de service de `proposals.create` (`objectId` = `sourceId`) : RO-a lit `typeKey` avant `objectId`.
- `meetings.acceptProposal` rend l'élément créé à un compte partiel qui ne le lit pas (Max) : ajouté à la portée d'E1 (C-11).
- Le contrôle P-8 a changé une troisième fois dans la journée : il reste à refaire avant chaque tranche.

### Réponses à la relecture d'architecte de la version 9 (2026-10-19), défaut par défaut

Verdict de la v9 : non approuvée, deux défauts majeurs et douze mineurs. Chacun est traité ci-dessous, avec sa vérification à la tête
(`dfacd919`).

**Majeur 1 — RO-a tranche Q-RO : l'exception 3 laisse dehors les écritures de l'élément réunion et `meetings.schedule`.**
**Juste. Corrigé.**

- Vérifié [V] : `catalog.ts` l. 185-189 (`items.update`, `items.transition`, `items.delete`, `items.restore` : cible `item()`),
  l. 184 (`items.create`, `newItem`), l. 242 (`meetings.schedule`, `newItem`) ; sonde **RO1** : Rémi met à jour, tient, supprime et
  rétablit la réunion, et planifie une réunion avec `typeKey` ; sans `typeKey`, la cible se résout au projet et l'appel est refusé.
  RO-a, telle qu'écrite en v9, lui aurait retiré ces écritures avant la réponse du propriétaire, et son essai ne les nommait pas.
- Corrigé : l'exception 3 couvre **toute écriture du groupe des réunions et toute écriture dont la cible se résout à une réunion**,
  par une fonction pure `resolvesToMeeting` contrôlée contre G1 ; la liste est énumérée dans RO-a et dans Q-RO ; `proposals.create`
  rattaché à la réunion y entre aussi (même raison). **[Dépassé depuis la v11** : faux ; la cible de `proposals.create` est
  l'élément visé ou à créer et `sourceKind` est libre ; les gardes « pour Rémi » ne gardaient rien pour `acceptProposal` ; voir la
  réponse au défaut majeur de la v10**]** L'essai de RO-a porte **une garde par méthode** (même décision avant et après) ;
  la ligne C8 exige maintenant que chaque écriture soit **acceptée** (elle échoue si RO-a en refuse une). Les options de Q-RO disent
  l'effet sur ces écritures ; (b) ne retire que `meetings.acceptProposal`, qui écrit hors de la réunion.

**Majeur 2 — l'effet annoncé de l'option (a) de Q-RO est faux ; RO-a rétrécit D-UC08-2 sans le dire.** **Juste. Corrigé.**

- Vérifié [V] : `reach.ts` l. 62-65 (`entire` dès « Lire un projet » sans règle, quelles que soient les restrictions d'`items.get`) ;
  `DECISIONS_A_PRENDRE.md` l. 698 (sonde P7, Basile) ; **RO1** : Basile est `entire`, ne lit pas une décision, écrit une action ; de
  plus, **Pia** (lectures de portée projet sans règle, sans « Lire un projet ») n'a **aucune** portée et écrit tout : second cas, que la
  relecture ne citait pas.
- Corrigé : la portée du mot « partiel » est l'interprétation **I-i** [H], posée au propriétaire (**Q-PART**) ; RO-a est décrite
  comme la lecture minimale, commune à toutes les options (portée `partial`), avec des gardes pour Basile et Pia ; **RO-c** (bloquée)
  porte l'extension ; §1.2, §2.8 et §4.1 le disent. L'option (a) de Q-RO dit maintenant que D-UC08-7 (2) garde un effet pour Basile
  et Pia si Q-PART reçoit (a), et n'en a plus si Q-PART reçoit (b).

**Mineur — contrôle P-8 périmé (arbre du quatrième tour de FHL absent).** **Juste. Corrigé, et refait plus tard dans la journée.**
À 11 h 35, ni `wf_bdcb406a-169-1` ni `-169-15` n'existent ; le tour en cours est dans `.claude/worktrees/wf_a5baaab1-a48-1`
(verrouillé, `access/service.ts` +816/−15, cinq essais dont `acces-fuites-imports-apercu.test.ts`). La règle d'historique est la même
(`OBJECT_CONTENT_EVENTS` l. 220, `reduceAcceptedProposal` l. 1889, essai l. 133-141, attente l. 138 **[Dépassé depuis la v11** : chiffres
et lignes de 12 h 48 au §1.6**]**) : A5, B4, C9 et F1 restent
justes. Les arbres restés des chantiers intégrés ont été retirés ; 153 références (§1.6).

**Mineur — le registre ne note pas `acces-resume-projet` ni `sync-fichiers-hors-portee` « intégrés ».** **Juste. Corrigé.** §1.6 dit
le fait exact (l. 362-369, 387-393 : aucune mention ; mentions aux l. 382, 403, 423, 436 pour les autres) ; la correction du registre
reste à la coordination (C-4) et n'est plus dans T8.

**Mineur — `entireProjectsNow` lit `projects.get` sans compte, pas `projects.list`.** **Juste. Corrigé.** `sync/service.ts`
l. 2359-2361 [V] ; ligne du tableau du §1.4 réécrite ; la conclusion (T1a ne touche pas la portée servie) est inchangée.

**Mineur — définition du « document produit » incompatible avec la fixture DOCP.** **Juste. Corrigé.** Critère de `docContext`
(`documents/service.ts` l. 1242 : trait `document` **ou** ligne) [V] ; un document créé hors du module n'a sa ligne qu'à la première
génération (l. 1515-1524) [V]. I-g, FIP-a (implémentation et essai unitaire de classement) et la fixture DOCP (sans ligne) suivent ce
critère.

**Mineur — I-g fait primer D-SD-8 sur 10A par une interprétation.** **Juste. Corrigé** : posé au propriétaire (**Q-DOC**), au lieu
d'un choix de la fiche ; `fuites-invite-produits` est scindé : **FIP-a** (décisions et actions, en file) garde les documents produits
tels qu'aujourd'hui, figés par les gardes A3d et B5d ; **FIP-b** (bloquée) applique la réponse sur les deux postes.

**Mineur — `proposals.create` filtré par FRR alors qu'E1 est hors périmètre.** **Juste. Corrigé** : `proposals.create` est retiré de
FRR (§2.3, §1.3.1, FRR, C6b) ; la proposition rendue par les lectures de la réunion suit toujours i6 ; la réponse de l'écriture reste à
C-11.

**Mineur — attribution des fichiers incomplète (ACC-1, ACC-3, ACC-4 ; `accountReadsItem`).** **Juste. Corrigé.** ACC-1 et ACC-3
nomment `access/service.ts` et `access/index.ts` ; ACC-4 nomme `my-work/MyWorkPage.tsx` et `my-work/data.ts`, en série après T0 et
T1b ; **ACC-2 crée `readsItem`** et ne touche pas `accountReadsItem`, que **seule ACC-5** modifie (avec l'exclusion de Q-11) ; table et
listes du §3.1 refaites.

**Mineur — FIP : « portée `none` » au lieu de « toute portée autre que `partial` ».** **Juste. Corrigé.** `reach.ts` l. 85-90 (`guest`)
et `authority.ts` l. 1835 (`reach !== 'partial'`) [V] ; FIP-a et C-10 écrivent « autre que `partial` » (`guest`, `none`, `entire`) ; l'essai
de FIP-a ajoute Gil (`guest`) et un invité `entire`.

**Mineur — recouvrement ACC-5 / Q-11 non examiné.** **Juste. Corrigé** : posé au propriétaire (**Q-COPY**) ; ACC-5 ne copie pas une
action désignée cachée par une règle du compte (garde Carla) ; **ACC-8** (bloquée) fera l'autre option.

**Mineur — désignation : champs retenus, portée d'« action », I-h « sans effet », « le plus ouvert ».** **Juste. Corrigé.**
`simple-1.3.0.ts` l. 27, 31, 53, 88, 91 [V]. La portée de la désignation est posée (**Q-DES**) ; les tranches en file construisent la
lecture la plus étroite (rôle `assignee` d'un type porteur du trait `action`), avec deux cases qui échouent si elle s'élargit ; I-h est
posée (**Q-VIS**) et ACC-2 ne rend plus d'entrée qu'à un compte qui voit déjà le titre ; « le plus ouvert » devient « le plus fermé »
(C-12, refus par défaut).

**Mineur — textes internes périmés.** **Juste. Corrigé.** Cinq commits de documents depuis `41a6bc9a` (et non trois) ;
`meetings.scheduled` aux l. 553-559 ; la phrase finale « Non rejoué pour cette révision… » est datée et renvoie à la v9 ; la réponse
à la relecture de la v6 sur i6 porte un renvoi à la règle actuelle.

**Mineur — chemin critique : M1-e sans chantier ni estimation.** **Juste. Corrigé.** La règle se déduit de Q-4 [D] et du précédent
`guestCopies` (`meetings/service.ts` l. 1418-1425) [V] ; le correctif tient dans `sync/copies.ts` (port `stationCopies`, l. 62-79),
qu'aucun chantier ni aucune tranche ne touche : c'est la tranche **T1e**, **prête** **[Dépassé depuis la v11** : « prête dès le
moment A fait », C-3**]**, estimée à 2 à 3,5 h ; le chemin critique de T1a
est chiffré au §6.

**Constats de cette révision, hors relecture** [V]

- La règle « prête » appliquée strictement (C-17) ne laisse que **T0, T8, T1e** prêtes **[Dépassé depuis la v11** : « prêtes dès
  le moment A fait »**]** : toutes les autres tranches de noyau partagent
  `access/service.ts`, tenu par le chantier en cours. La v9 appelait « prêtes » dix-neuf tranches en série ; la v10 les appelle « en
  file ».
- T8 n'écrit plus dans `docs/STATUS.md` ni dans le registre, que les autres fiches de la série modifient aussi ; elle ne décrit que des
  comportements vrais à la tête, et son essai est rouge à la tête.
- RO1 montre un cas de plus pour Q-PART (Pia, portée `none`, lit et écrit tout).

### Réponses à la relecture d'architecte de la version 8 (2026-10-19), défaut par défaut

Verdict de la v8 : non approuvée, cinq défauts majeurs et cinq mineurs (le cinquième mineur est tronqué dans le texte transmis). Chacun est traité ci-dessous. **La relecture transmise est
tronquée** à la fin du dernier défaut (« … VOISINE en A5 : `alertsAtDecision` ne porte qu »). Par prudence, **toute la colonne
« Rouge » de la matrice a été recalculée** d'après les sondes rejouées à la tête, et non seulement les trois cellules citées.

**Majeur — `fuites-reunion-reponses` : la source du « titre retenu à l'acceptation » est fausse (B1 ne peut passer que par
l'analyse d'un texte de résumé).** **Juste. Corrigé.**

- Vérifié [V] : `core/proposals.ts` l. 346 (`title = overrides.title || payload.title` crée l'élément), l. 388 (seuls le statut et
  `result_item_id` sont mis à jour : `payload` garde le titre proposé) ; `meetings/service.ts` l. 1119-1124 (`proposal_accepted` :
  titre dans le texte du résumé seulement ; données `proposalId`, `itemId`, `itemRef`, `modified`, `alertsAtDecision`) ; `core/items.ts`
  l. 234-241 (événement `created`, `data.title`) ; `events_entity` (index) et déclencheurs d'ajout seul
  (`modules/core/migrations.ts` l. 145-152). Sonde H3 : les clés de `proposal_accepted` rendues à Mia.
- Corrigé : **source = événement `created` de l'élément**, lu par lot dans `access/service.ts` ; ni contrat, ni migration, ni
  changement de `meetings/service.ts` ; autres choix écartés et dits (§2.3, C-15). I-a corrigée. Matrice : B1 contrôle **par
  chemin** (`produced[*].title`, `proposals[*].resultItem.title`, `payload.fields`), APRES hors compte rendu ; fonction `producedFor`
  essayée seule (F2). L'autre faiblesse (le retrait de `produced[]` n'était détecté que par MODIFIEE, alors que MODIFIEE figure aussi
  dans le compte rendu) est levée par les assertions par chemin : sur la sonde C2, MODIFIEE n'apparaît que dans `minutesDraft` et
  `minutesVersions`, `produced[]` étant vide.

**Majeur — la règle de l'historique entre en conflit avec `fuites-historique-listes` (CTRL-5).** **Juste. Corrigé.**

- Vérifié [V] : l'arbre `wf_bdcb406a-169-1` (base `dfacd919`, troisième tour, modifié le 2026-10-19 08:26) rend `proposal_accepted`
  tel quel (`itemId`, `itemRef`, référence et titre dans le résumé) et ne retire que les cibles d'alerte illisibles
  (`reduceAcceptedProposal`) ; son essai `acces-fuites-historique.test.ts` l. 133-141 exige des données égales à l'original hors
  alertes ; `agenda_*` rendus tels quels. La v8 demandait de retirer `itemRef` : contraire à la décision (la référence et le titre sont
  dans le résumé) et à l'arbre ; elle se contredisait avec I-a. Le §1.6 de la v8 affirmait qu'aucun chantier en cours ne touchait
  l'historique : le contrôle P-8 n'avait pas été refait.
- Corrigé : i1, i4, i5, i8, A5, B4, C9, F1 alignés sur l'arbre ; **plus aucune règle transmise** à `fuites-historique-listes` (C-6) ;
  les cellules d'historique décrivent et contrôlent sa sortie (colonne « Corrigé par ») ; §1.6 refait (contrôle P-8 du 2026-10-19 :
  162 références, onze arbres, `git grep` des fonctions de la fiche). Les lignes A5, B4, C9, F1 passent après son intégration.

**Majeur — D-UC08-ACC et l'exception de D-UC08-2 ne sont traduites que pour le poste qui détient le projet.** **Juste. Corrigé.**

- Vérifié [V] : `authority.ts` l. 2016-2082 (`partialCopies` : `accountReach` = `partial`, puis `accountReadsItem`), `access/service.ts`
  l. 545-550 (`accountReadsItem` n'appelle que `decideFor`). **Sonde D1 (nouvelle, point réel)** : Zoé (lit la réunion, désignée sur
  CIBLE-ZOE) reçoit `item:reunion` et `project:alpha` seulement, `items.get` refusé sur son poste ; Yves (aucun rôle, désigné) ne reçoit
  aucune copie et `projects.list` lui est refusé.
- Corrigé : exigence **M8** (§1.3), tranche **ACC-5** (copies des personnes désignées, `partialCopies` et `accountReadsItem`), « lit ? »
  unique (§2.1), `readableItemsOf` étendu et `access.myDesignatedItems` dans ACC-2 (une personne sans autre droit trouve son action),
  lignes H6 à H10, réplication du mode rendue indispensable (C-13). **La copie reste en lecture seule** (Q-10 (ii) [D]) : le mode
  « lecture et modification » ne s'exerce pas sur un poste à copie ; limite écrite (§2.8) et question non bloquante **Q-ACC-W**
  (§4.4).

**Majeur — T2c est déclarée prête et placée avant RO, alors que son comportement est celui de RO ; incohérence §0.8 / §3.3.**
**Juste. Corrigé.**

- Vérifié [V] : W2 (le noyau accepte l'écriture d'un lecteur partiel selon ses rôles) ; l'essai de RO fait écrire Tia sur ses actions.
- Corrigé : **RO scindée** — **RO-a** (tout sauf le contenu de la réunion ; prête **[Dépassé depuis la v10** : « en file »,
  §3.3**]** ; exceptions : actions désignées **et documents
  liés**, `always`, contenu de la réunion provisoirement inchangé) et **RO-b** (contenu de la réunion, après Q-RO) ; **T2a et T2c
  placées après RO-a** ; une seule liste de tranches prêtes, identique au §0, au §3.3 et au résumé transmis ; **état intermédiaire
  avant RO-a écrit** (§2.8) ; §1.2 ne présente plus la lecture seule comme déjà « imposée par le noyau » ; T1b dit que la lecture
  seule y est un état de l'écran.

**Majeur — `fuites-invite-produits` contredit D-SD-8.** **Juste. Corrigé.**

- Vérifié [V] : `meetings/guests.ts` l. 25-43 (`guestsOf` couvre tout objet produit) ; `reach.ts` l. 114-122 (documents dans
  `GUEST_READ_METHODS`) ; `authority.ts` l. 1827-1836 (`guestProducedFiltered` filtre tout `produced` par `accountReadsItem`) ; fiche
  `sync-documents` T5 (« `GUEST_READ_METHODS` inchangé »). D-SD-8 : « l'invité d'une réunion reçoit en lecture seule les documents
  produits par la réunion (par exemple le fichier du compte rendu) ».
- Corrigé : tranche **`fuites-invite-produits`** écrite (§3) — permission dérivée = réunion, pièces **et documents produits** (relation
  `produced_document`, document géré = ligne de `document_details` **[Dépassé depuis la v10** : critère de `docContext`, trait ou
  ligne ; depuis la v11, lu par le port `managedDocuments` du module des documents**]**) ; décisions et actions créées : ordinaire pour la portée partielle
  (10A) ; **même règle au point** (`guestProducedFiltered`) ; interprétation I-g ; lignes A3d et B5d ; C-10 réécrit.

**Mineur — état des chantiers périmé.** **Juste. Corrigé.** §0, §1.6, §1.7, §1.8, §3.1, §3.2, C-7, C-9 et §5 refaits :
`realign-magasin-sauvegardes` et `fuites-message-fournisseur` (`90850a5c`), `sync-finance-portefeuille` (quatre tours),
`fuites-preparation-divergences` (quatrième tour) sont intégrés ; les quatre arbres omis (`wf_63d42a67-728-1/2/5`,
`wf_bdcb406a-169-1`) sont décrits ; T1g-n et le §1.7 ne disent plus « en cours » ce qui est intégré.

**Mineur — faits de code périmés.** **Juste. Corrigé.** Lignes de `access/service.ts`, `meetings/service.ts`, `authority.ts`,
`documents/service.ts` et `sync/service.ts` relevées à la tête (§1.4) ; `sync/service.ts` ne lit plus l'aperçu de `projects.list`
(`entireProjectsNow`, l. 2351-2368) : tables du §1.4, phrase du §2.5, essai `acces-vue-partielle-sync` (devenu une **garde**) et
§1.7 corrigés ; la « liste complète » des essais qui changent avec T1a (simulation à `3c425fce`) est dite **périmée** et à refaire à
la tête (T1a, RO-a).

**Mineur — Q-RO et RO.** **Juste. Corrigé.** L'option (a) dit qu'elle **vide D-UC08-7 (2) de tout effet** (un rédacteur qui lit tout
le projet lit tous les éléments repris) ; l'exception (1) de RO-a couvre l'action désignée **et ses documents liés** (D-UC08-ACC) ;
la partie de RO indépendante de Q-RO forme la tranche prête RO-a **[Dépassé depuis la v10** : RO-a est « en file » ; depuis la v11,
son exception 3 est bornée à la cible de l'appel**]** (§4.4, §3).

**Mineur — incohérences internes.** **Juste. Corrigé.** §2.6 : les identifiants sont rendus (le titre l'est), `baseRev` seul est nul ;
le principe encadré du §2.3 nomme ses exceptions (champs proposés, i2 et i6) ; §2.1 : l'inventaire fermé couvre toute règle du
catalogue dont la cible se résout à la réunion (G1) ; T1g-n renvoie à la ligne E3 ; **C6 est scindée** — C6a (`createProposal`,
`checkProposal`, exigée) et C6b (`proposals.create`, **relevée, non exigée** : cas d'E1, C-11 reste à qualifier).

**Mineur — essais, colonne « Rouge avant ».** **Juste. Corrigé.** C4 et C5 sont des **gardes** vertes à la tête (`updateAgendaPoint` et
`moveAgendaPoint` rendent déjà le vrai titre, aucun cas de `filterResult` ne les traite : C2 rejouée) ; A5 : « VOISINE » (le titre) n'est
jamais dans l'historique (`alertsAtDecision` ne porte que `targetId` et `targetRef`, sonde H3) : la case exige l'absence de
`targetId`/`targetRef` des cibles illisibles, rouge à la tête ; C6 : la cellule « oui » reposait sur une sonde de Wil, pas de Rémi,
et devient C6a (garde) et C6b (hors périmètre) ; la colonne « Corrigé par » est ajoutée.

**Constats de cette révision, hors relecture** [V]

- Les sondes C1, C2, A1, J2, P1, H1, H2, W1 à W6 rejouées à `dfacd919` rendent les mêmes relevés que le troisième tour des fuites à
  `c502f493` (W4 mis à part : correctif intégré).
- `updateAgendaPoint` ne réécrit rien si le titre est inchangé (`meetings/service.ts` l. 690) : la garde de l'annexe de la v7 est
  vérifiée au code.
- À la tête, `resultItemId` reste rendu par le détail de la réunion (commentaire de `filterMeetingDetail`, `access/service.ts`
  l. 940-949) : cohérent avec la décision (l'identifiant d'un élément dont le titre est rendu l'est aussi).

### Réponses aux relectures précédentes

Réponses aux relectures précédentes (v7 et avant), **conservées pour mémoire** (leurs numéros de ligne sont ceux de l'époque, `c502f493`) : celles qui parlent de D-UC08-7 / D-UC08-8 ouverts,
de T7 ou d'un chantier `fuites-historique` sont dépassées par les décisions du 18 octobre et par la v8 (voir plus haut).
Ci-dessous, chaque défaut de la relecture de la v6, dans son ordre.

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
  matrice. **[Dépassé depuis la v9]** : par D-UC08-8, le titre est rendu, donc `targetItemId` et `resultItemId` le sont aussi ; seuls
  `expected`, `payload.fields`, `toState`, `baseRev` sont mis à `null` et `stale` à `false` (règle actuelle : §2.3, i2 et i6 ; §2.6).

**Constats de cette révision, hors relecture** [V] :

- E1 : un compte qui écrit sans lire reçoit l'élément entier en réponse (`items.update`, C2-WIL) ; transmis (C-11).
- Le compte rendu reprend aussi l'état actuel des éléments existants modifiés par une proposition acceptée (d6).
- État des chantiers : quatrième tour des fuites en cours (`documents/service.ts` seulement ; `access/service.ts` et
  `meetings/service.ts` inchangés) ; quatrième tour de T6 (patch du 20:22Z, sans recouvrement avec cette fiche) ; second
  arbre de `fuites-message-fournisseur`. Aucun ne touche l'historique, l'ordre du jour ni le compte rendu (§1.6).


### Réponses à la relecture d'architecte du 2026-10-17 (annexe de la v7), défaut par défaut

Verdict de la v7 : non approuvée, un défaut majeur et six mineurs. Chacun est traité ci-dessous ; l'annexe d'origine est
conservée dans la v7.

**Majeur — D-UC08-7, question 2, option (R3) : libellé faux pour les modifications et transitions ; cases de D1 qui ne contrôlent
pas CIBLE ni NOUVEAU.** **Juste ; sans objet pour la suite, par la décision.**

- Le propriétaire a répondu **R1** : « R1 : « Préparer le compte rendu » reste possible pour tout rédacteur de la réunion, même
  s'il ne lit pas tous les éléments repris. » (D-UC08-7 (2)). (R2) et (R3) disparaissent, **la tranche T7 aussi**. Le propriétaire
  n'a donc pas choisi sur la prémisse fausse de (R3).
- Traité quand même, pour que l'essai ne laisse plus passer ce qu'il ne contrôle pas : la ligne D1 exige maintenant **CIBLE,
  NOUVEAU, TRANS présents** (état actuel relu, R1 figé), en plus de APRES ; un changement futur de la règle (un nouveau R2/R3)
  les ferait échouer visiblement (§3.4).
- Fait exact consigné (§2.8) : la préparation reprend, pour une modification ou une transition, `item?.title ?? p.payload.title`
  et les champs de l'élément ; retirer l'élément de `resultItems` n'aurait pas suffi [V : annexe, sonde rv11-r3, non rejouée].

**Mineur — D-UC08-7 question 1 et D-UC08-8 se recouvrent sur les modifications acceptées ; Q1 (b) + D-UC08-8 (a) se contredisent.**
**Juste. Corrigé.** Les deux questions étaient fondues par la réponse : D-UC08-7 (1) porte sur ce que la réunion a **créé** (liste
des éléments créés, propositions de création) ; **les modifications et transitions relèvent de D-UC08-8 seule** (ligne i6 du
§2.3). Les deux réponses se composent sans contradiction : titre visible, valeurs et indices masqués, élément non ouvrable.
Le responsable de `fuites-reunion-reponses` n'a rien à trancher.

**Mineur — option (d) : libellé qui ne correspond pas à l'effet ; même écart, plus léger, pour (a).** **Juste ; sans objet.** Le
propriétaire n'a retenu ni (a) ni (d) ; il a décidé la règle en toutes lettres. Les faits sur l'invité sont dits tels quels
(§1.3 : l'invité ne reçoit ni les propositions ni l'historique de la réunion) et la règle de l'invité n'est pas présentée comme
celle du lecteur (I-e).

**Mineur — propositions de transition rattachées à la réunion absentes des faits, de la séquence et de la matrice.** **Juste.
Corrigé.**

- Faits : la transition est dans l'inventaire (§1.3.1, `proposals.create`), dans la règle i6 (§2.3 : titre rendu, `expected`,
  `toState`, `baseRev` à `null`, `stale` à `false`, champs retirés) ; la v7 gardait `toState` et laissait un indice sur l'état
  de l'élément : **aligné** (masqué).
- Séquence (§3.4) : action TRANS, transition rattachée par `proposals.create`, modifiée par l'administrateur à l'étape 5.
- Matrice : TRANS exigé présent (titre) en B1, B3, D1 ; `toState`, `expected`, `stale` vrai exigés absents ; ligne F2 unitaire
  (`proposalFor` pour modification et transition).

**Mineur — E1 : portée incomplète (`proposals.create`).** **Juste. Corrigé** à C-11 (portée élargie, sonde rv11 : Wil reçoit
`payload.title` et `payload.fields`). Toujours hors des tranches de cette fiche.

**Mineur — écrasement silencieux du titre d'un point par l'intitulé neutre (i5).** **Juste ; la cause disparaît.** Le lecteur de
la réunion voit désormais le vrai titre du point repris (D-UC08-8 (b)) : le champ « Renommer » n'est plus prérempli d'un
intitulé neutre pour lui ; l'invité, qui seul voit l'intitulé neutre, ne peut pas écrire. Garde d'essai quand même (§2.3, ligne
C4b) : un titre renvoyé inchangé ne réécrit rien. [V : `meetings/service.ts` l. 641-653, lecture de l'annexe ; non rejoué.]

**Mineur — l'inventaire « fermé » ne l'est que pour les clés `meetings.*`.** **Juste. Corrigé** : règle de fermeture de G1 étendue
à toute règle du catalogue dont la cible se résout à la réunion (§1.3.1) ; lignes ajoutées pour `recordings.startCapture`,
`recordConsent`, `importAudio`, les méthodes `moduleEntity` des enregistrements, `items.transition`, `items.delete`,
`items.restore` de la réunion, `proposals.create`. Aucune fuite trouvée par ces méthodes (lecture du code de l'annexe) ; la
liste exacte des règles est établie par l'essai (étape 11 de la séquence).

**Constats de cette révision, hors relecture** [V : lecture du dépôt, `git log`, registre]

- Le chantier `fuites-historique-listes` est inscrit et en cours : la v7 proposait un `fuites-historique` qui le recouvrait
  (CTRL-5). **Corrigé** (§0, C-6).
- CS-1 et `fuites-preparation-divergences` sont intégrés (`41a6bc9a`, `f12c67eb`) : dépendances de T1a levées ; essai de T1a
  conservé pour les restes du registre.
- **Conflit entre deux décisions** (D-UC08-2 et D-UC08-7 (2)) pour le rédacteur partiel : **Q-RO** (§4.4). Seule RO-b attend.
- (Texte de la v8, conservé pour mémoire.) Non rejoué pour la v8 : les sondes de la v7. **Depuis, la v9 a rejoué C1, C2, A1, J2,
  P1, H1, H2 et W1 à W6 à `dfacd919`** (en-tête et §1.5) ; rv9 et rv11 restent non rejouées.


## Annexe — dernière relecture d'architecte (2026-10-19)

- **major** — RO-a tranche encore une partie de Q-RO, et aucune garde ne peut le voir. Cette fois, c'est par l'assistant.
  
  **Le texte de RO-a.** La garde refuse au compte de portée `partial` « toute capacité d'écriture dont la cible est ce projet ». Or `providers.run` (« Envoyer une demande à un assistant », nature write, cible `project()`, catalog.ts l. 423) n'entre dans aucune exception.
  
  **L'effet sur l'extraction.** `recordings.extractActions` est déclarée « inchangée jusqu'à la réponse à Q-RO » par l'exception 3 (l. 1789-1791) et rangée par C8 parmi les écritures acceptées. Elle appelle pourtant `providers.run` par le dispatcher (recordings/service.ts l. 1354), et le dispatcher contrôle chaque appel imbriqué (dispatcher.ts l. 278). De plus, les propositions créées par l'assistant sont des écritures de service `proposals.create` de cible {typeKey du type d'action, objectId = la réunion} (providers/service.ts l. 872-882 ; core/proposals.ts l. 200-205). La règle « typeKey avant objectId » de `resolvesToMeeting` les fait refuser.
  
  **Sondes de relecture à dfacd919** (`…/scratchpad/rev-uc08v11/`) :
  - Rexia (lit et écrit le seul type réunion, groupes `proposals` et `providers` en écriture sur le projet, portée `partial`) passe aujourd'hui le contrôle de `providers.run`. Le gestionnaire répond `NOT_FOUND` sur une configuration inconnue, donc le contrôle est passé.
  - Rex (même profil sans `providers`) et Gus (lecture et écriture de la seule réunion, portée objet) sont de portée `partial`. Pour eux, l'écriture de service d'une proposition d'action rattachée à la réunion (`sourceKind` 'ai', `sourceId` = réunion) est acceptée aujourd'hui. Elle s'affiche dans le panneau des assistants de la réunion (`MeetingProposalsPanel` filtre `sourceId` = réunion).
  
  **Conséquences après RO-a :**
  - L'extraction des actions d'une réunion par l'assistant est retirée à tout rédacteur partiel. La même proposition faite à la main (`meetings.createProposal`, exception 3) reste permise.
  - La fiche dit que RO-a « laisse exactement comme aujourd'hui ce que Q-RO tranchera » : c'est faux pour ce cas.
  - La garde C8 est écrite pour Rémi, qui n'a pas `providers.run` : refusé avant et après, il ne voit rien. Cela contredit la règle de la fiche elle-même : « chaque garde avec un compte qui appelle la méthode aujourd'hui ». Une garde qui ne vérifie que l'acceptation de l'appel passerait aussi : les refus de propositions ne sont que des avertissements (providers/service.ts l. 861-862).
  - Les faits de Q-RO (« enregistrements (recordings.*) ») et l'effet exact des options (a) et (b) n'en disent rien. Sous (b), le propriétaire perd sans le savoir l'extraction par l'assistant, alors que la saisie manuelle de la même proposition est gardée.
  
  **Lien avec une autre fiche.** La fiche `assistants-projet-admin` (AC-15, O-9) attend que `uc08` inscrive l'effet de RO-a sur `providers.ask`, `askPropose` et `assistantProposals.publish`. La v11 ne nomme aucune méthode `providers.*`.
  
  **Correction :**
  - classer `providers.run` et `providers.preview`, ainsi que les écritures de service de l'assistant rattachées à une réunion, dans l'inventaire G1 et dans l'exception 3. La décision ne peut pas reposer sur `sourceItemId`, chaîne libre du client : elle doit passer par une cible résolue, par exemple `recordings.extractActions` ;
  - écrire la garde avec un compte qui a l'assistant ;
  - reprendre les faits et les effets de Q-RO ;
  - inscrire l'interaction avec `assistants-projet-admin`.
- **major** — E2 est mal qualifié, et le remède recommandé (C-18) ne le ferme pas.
  
  **Ce que dit la fiche.** Au §1.10, E2 n'est « pas une fuite de lecture ; c'est une modification non autorisée (M3) ». Les options (i) et (ii) de C-18 portent sur `sourceKind: 'meeting'`.
  
  **Ce que fait le code :**
  - À l'acceptation d'une création, `proposals.accept` crée un lien `produced_by` vers `sourceId`, quel que soit `sourceKind` (core/proposals.ts l. 360).
  - `guestsOf` accorde alors à tout invité de la réunion la lecture de l'élément (meetings/guests.ts l. 25-43 ; reach.ts l. 135-146).
  - L'élément entre dans `produced[]` du détail et du document de l'invité. Le point ne le filtre que pour la portée `partial` (authority.ts l. 1835).
  
  **Sonde de relecture** (dfacd919, `rev11c.txt`) :
  - Tia fait `proposals.create` d'une création, avec `sourceKind: 'bidon'` et `sourceId` = Copil.
  - L'administrateur l'accepte par `proposals.accept`.
  - L'élément figure dans `produced` de Copil, et Gil, invité sans aucun rôle, le lit par `items.get`.
  
  **Conséquences.** E2 ouvre donc aussi une lecture à des invités sans droit, et ne se limite pas à `sourceKind: 'meeting'`. Les options (i) et (ii) de C-18 ne le ferment pas. L'option (i) affirme en outre « aucun écran ni module n'en dépend ». Or le panneau des assistants de la réunion repose sur `sourceKind: 'ai'` avec `sourceId` = réunion, et `providers.run` accepte un `sourceItemId` libre du client, sans autre contrôle que son appartenance au projet (providers/service.ts l. 670-672).
  
  **Pourquoi c'est dans le périmètre de la fiche.** FIP-a, Q-DOC et 10A supposent que `produced_by` désigne les éléments produits par la réunion. Après FIP-a, un élément ainsi rattaché reste lisible par les invités de portée `guest`, `none` ou `entire`. La ligne M3 (« tenu, sauf E2 ») et M1-g n'en disent rien.
  
  **Correction :**
  - requalifier E2 en défaut de sécurité en lecture, avec le chemin par l'acceptation ;
  - revoir les options de C-18 : contrôler `sourceId` lui-même ou le lien `produced_by` à l'acceptation, et pas `sourceKind` ;
  - dire l'effet sur FIP-a, M1-g et M7.
- **minor** — La preuve RO2 est mal attribuée.
  
  **Ce que dit la fiche** (§0 et §1.10) : « l'administrateur les voit parmi les propositions de Copil [V : RO2] ».
  
  **Ce que prouve réellement la sonde.** Son passage à l'administrateur a échoué :
  - `access.selectAccount({ accountId: null })` est refusé par le schéma (`idSchema`, api/access.ts l. 262) ;
  - `access.listAccounts` n'existe pas (la méthode est `access.accounts`) : le relevé RO2-ACCOUNTS est `[]` ;
  - la ligne RO2-ADMIN-Copil a donc été lue sous le compte de Rémi, sélectionné en dernier.
  
  Le fait reste vrai : la sonde de relecture le confirme, Camille étant réellement sélectionnée.
  
  **Fait non relevé par la fiche.** Rémi, qui ne lit pas les actions, voit la proposition de Tia sur l'action A (titre « Action A TIA »). C'est un effet d'E2 sur les lecteurs de la réunion, que la fiche ne mentionne pas.
- **minor** — Désignation de soi-même et interprétation I-c non dites.
  
  **Désignation à la création.** L'exception 1 de RO-a ne dit pas sur quelles valeurs la désignation est lue pour une création (`items.create`, ou `proposals.create` d'une création : cible `newItem` dont les valeurs sont celles proposées). Si elle est lue sur ces valeurs, comme `decide()` évalue les règles d'une cible `newItem`, Tia crée une action avec `responsable: 'Tia'` et échappe à la lecture seule. L'essai « `items.create` d'une action refusé » ne fixe pas ce champ et ne le verrait pas.
  
  **I-c non marquée.** I-c applique, sur une action désignée, les droits ordinaires du compte, suppression comprise, et ignore le mode pour un compte qui lit l'action. C'est une interprétation de « (accès selon D-UC08-ACC) ». Elle n'est marquée ni [H] ni [P] et n'est pas posée au propriétaire, alors qu'elle ouvre des écritures.
- **minor** — Au §6, la colonne « Attente avant de pouvoir partir » vaut encore « aucune » pour T0, T8 et T1e. Cela contredit C-17, le §3.3 et le §0.8, qui disent ces trois tranches « prêtes dès le moment A fait » et en attente de C-3.
- **minor** — Le port `managedDocuments` ne reproduit pas exactement `docContext`.
  
  **L'écart.** `docContext` refuse aussi quand le type n'existe plus dans la méthode (`!type || …`, documents/service.ts l. 1242). Le port, tel que décrit (« trait document ou ligne `document_details` »), répond vrai sur la seule ligne.
  
  **Pourquoi l'essai ne le voit pas.** La fixture de l'essai d'égalité ne contient pas ce cas.
  
  Références à corriger au passage :
  - `docContext` est aux l. 1235-1244, et non 1234-1243 ;
  - le tri de la liste cité au §2.6 (« l. 685-687 », sans fichier) est à handlers.ts l. 39 et à access/service.ts l. 775.
- **minor** — L'effet exact de l'option (a) de Q-RO omet un conflit avec D-UC08-ACC. Sous (a), le créateur d'une réunion qui est de portée `partial` ne pourrait plus choisir le mode de D-UC08-ACC : `meetings.setDesignatedAccess` (ACC-1) est une écriture du groupe des réunions. Or D-UC08-ACC dit que le mode est « choisi par l'administrateur ou par le créateur de la réunion ». Le propriétaire doit le savoir pour choisir.
