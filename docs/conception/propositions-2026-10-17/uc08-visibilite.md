> **Proposition de conception, révisée le 2026-10-19 selon les décisions du propriétaire des 18 et 19 octobre 2026.** Statut : **approuvée par la relecture d'architecte du 2026-10-19 (v14)**, 5 défaut(s) mineur(s) en annexe, à reprendre à la prochaine révision.
> Tranches déclarées prêtes par la fiche : E2; ACC-1a. Questions au propriétaire : 2 (voir [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md)). Les sondes citées sous `/tmp` et `/dev/shm` ne sont pas conservées.

> **Proposition de conception, révisée le 2026-10-19 (version 14) selon les décisions du propriétaire du 18 et du
> 19 octobre 2026** (`docs/DECISIONS.md`, sections « Arbitrages du propriétaire — 18 octobre 2026 » et « Arbitrages du
> propriétaire — 19 octobre 2026 », commit `d7f357db`) et selon la relecture d'architecte de la version 13 (un défaut
> majeur, cinq mineurs : §8). Statut : **non approuvée, à relire**. Les décisions sont citées mot pour mot et marquées
> **[D]**. Les sept questions posées en v11 (Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES, Q-VIS, Q-ACC-W) sont **tranchées** et
> appliquées ; deux questions restent posées au §4.4 : **Q-RO-IA** et **Q-DES-W** (elles ne bloquent que RO). Les chemins
> sous `/tmp` et `/dev/shm` désignent des sondes de session, non conservées dans le dépôt.

# Fiche de conception `uc08-visibilite`, version 14 : UC-08, ce que les vues respectent des droits

Révision de la v13 (copie hors dépôt, relue par l'architecte le 2026-10-19 ; la v11 est dans le dépôt :
`docs/conception/propositions-2026-10-17/uc08-visibilite.md`). Rédigée le 2026-10-19 en lecture seule : le dépôt n'a pas été
modifié. **Une sonde nouvelle** (v14, §1.5) a été exécutée dans un arbre détaché de `fcb702ee` sous `/dev/shm`, retiré
ensuite ; la sonde de la relecture de la v13 (`…/scratchpad/rev-uc08v13/`, source `zz-rev13.test.ts`, relevé `rev13.txt`) a
été lue.

**Base de cette révision.**

- **Tête : `fcb702ee`** (`git log -1`). Depuis `4a291a08` (base de la v13) [V : `git diff --stat 4a291a08 fcb702ee`] : **aucun
  fichier de `src/` ne change** ; seuls changent des documents (registre, décisions, fiches persistées des assistants v8 et des
  connecteurs v12, deux notes de conception) et les guides de T8 avec leur essai :
  - **`989041f2`** : tranche **T8** de cette fiche **intégrée** (`docs/guide/03-methodes-studio.md`, `docs/guide/etats.md`,
    `tests/unit/guide-limites-uc08.test.ts`, 84 lignes) ;
  - `f0a70fff` (`sync-documents` T12), `da565878` (`connecteurs-familles` CF-C) : notes de conception des autres fiches,
    intégrées ; `337d1507`, `583f3d9c`, `fcb702ee` : fiches persistées, registre (moment A de la seconde vague : CF0, CF-E1b),
    registre des décisions.
  - Toute référence « fichier:ligne » de `src/` vérifiée « à `4a291a08` » dans cette fiche vaut donc à `fcb702ee` ; les
    références nouvelles de la v14 ont été relues à `fcb702ee` (`grep -n`, `sed -n`).
- **Intégrés depuis `dfacd919`** (base de la v11) : `e7c7ed4d` (`fuites-historique-listes`), **`0489843f` (T0)**, **`53108180`
  (T1e)**, **`989041f2` (T8)** de cette fiche ; `27160be4`, `d7bd07e2`, `dfbe8fc1`, `ef745ae6` (autres fiches).
- **Contrôle P-8** refait le 2026-10-19 à 21 h 12 (§1.6) : 157 références ; arbres en cours `wf_36d785df-315-1` (CF0) et
  `wf_36d785df-315-2` (CF-E1b), plus l'arbre de relecture `/dev/shm/rel-cf-E1b/tree` (même contenu que `-2`) ; arbres des trois
  tranches documentaires (`wf_479d42bf-e3f-1` à `-3`) inactifs, leur contenu intégré ; arbre d'audit `wt-q` inactif depuis le
  2026-10-14. **Fiches voisines relues** (copies de `patches20`) : `sync-documents` v12 (T1c, T2c, T3a déclarées prêtes par leur
  fiche, non approuvée), `assistants-projet-admin` v8 (T0, approuvée, en attente au registre), `connecteurs-familles` v12 (CF0,
  CF-E1b, approuvée, en cours).

**Légende.** **[V]** vérifié (fichier et ligne à `fcb702ee`, commande, ou sonde nommée avec sa base) ; **[D]** décision du
propriétaire, citée mot pour mot ; **[C]** choix de la coordination (réversible, R-42) ; **[H]** hypothèse ou interprétation ;
**[P]** proposition de cette conception ; **[O]** point ouvert.

## 0. Synthèse

1. **D'où vient la phrase.** STATUS (l. 55) dit « vérifié (Linux), hors visibilité réglée par vue ou par champ ». La phrase
   réunit des manques réels face aux décisions (M1, M2, M3, M7, M8) et des droits par champ ou par vue (M6), écartés pour
   l'instant (D-UC08-5, D-UC08-6).
2. **Les décisions du 19 octobre, pour cette fiche** [D] (texte exact au §1.1) :
   - **Q-RO (b)** : le rédacteur de portée partielle garde les écritures de sa réunion, rejet des propositions compris, mais
     n'accepte pas une proposition ;
   - **Q-PART (a)** : la lecture seule de D-UC08-2 ne vise que la portée partielle « au sens du code » ;
   - **Q-DOC (a)** : D-SD-8 prime, l'invité reçoit en lecture seule les documents produits, même masqués par sa règle ;
   - **Q-COPY (a)** : une action ouverte à la personne désignée est copiée sur son poste, en lecture seule ;
   - **Q-DES (b)** : est désignée une personne citée dans tout champ « personne » d'un élément de type action ;
   - **Q-VIS (a)** : en mode « demande d'accès », la personne désignée voit la référence et le titre dans « Mon travail » ;
   - **Q-ACC-W (a)** : pas de modification depuis une copie partielle ; depuis un poste qui détient le projet.
3. **Ce que la v14 change** (relecture de la v13, §8) :
   - **E2, gardes rendues exactes à la tête** (majeur) : la sonde de la relecture (rev13) et la sonde v14 montrent qu'un
     rédacteur de **portée de type** (Rémi) n'a jamais `links.delete` : la cible d'un lien se résout au lien lui-même, sans type
     (`core/access/targets.ts` l. 154-157), qu'une portée de type ne couvre pas (`core/access/decision.ts` l. 58-59). La
     **règle 2 d'E2 est réécrite avec la condition réelle** : `links.delete` d'un lien `produced_by` vers une réunion exige
     **à la fois** la décision ordinaire de `links.delete` (inchangée) **et** la décision à blanc de « Créer une proposition
     depuis une réunion » sur la réunion ; E2 n'ouvre jamais `links.delete` à un compte qui ne l'a pas. Rémi est relevé
     « refusé avant et après » ; la garde est tenue par **Rémi-L** (Rémi plus le groupe `links` en écriture sur le projet :
     accepté à la tête, sonde v14) ; l'extracteur de la garde reçoit « Créer une proposition » (sans quoi la publication est
     refusée à la tête, rev13) ; §2.8 corrigé ;
   - **règle 2 définie quand `toId` n'est pas une réunion** (aucune décision de plus : un tel lien n'ouvre aucune lecture,
     sonde v14) ; **nature de l'opération de la décision à blanc** de la règle 3 écrite, sans toucher au contrat
     `ServiceOperationKind` (`workspace/call-context.ts` l. 17) ;
   - **envoi au fournisseur avant le refus** (« Réunion source ») : tranche **E2-b**, en file après la T0 des assistants
     (même `providers/service.ts`) : refus avant l'envoi dans `run()` seulement, et indice de l'écran corrigé ;
   - **ACC-1a** : égalité stricte écrite (case « casse » : non désigné) ; signature alignée sur ce que rend
     `TargetLookup.item` (`{ typeKey, subject: { fields } }`, `targets.ts` l. 69) ; la constante devient une fonction de la
     méthode du projet (`designationFieldsOf(method)`) ;
   - **T8 intégrée** (`989041f2`) et alignée sur la légende des guides (« conçu, non disponible ») ; la ligne STATUS
     proposée (point 7) aussi ; RO, FIP-b et ACC-4 **complètent la cellule UC-08 des guides et leur essai**, sans écrire de
     second texte ;
   - ordre entre fiches : `sync-documents` T1c ajoutée à la série de `migrations-frozen.test.ts` ; inscription au registre de la
     coupe d'ACC-1 (ACC-1a, ACC-1b) et de l'ordre `catalog.ts` (T1c, T0 des assistants, puis ACC-1b) demandée au moment A ; la
     contrainte « `ap-T0` après `uc08-E2` » du registre (l. 492) devient sans objet (E2 ne touche plus `providers/service.ts`).
4. **Manques restants** :
   - **M1-d** (réponses de la réunion) : FRR ; **M1-g** (invité sur le poste détenteur) : FIP-a, FIP-b ;
   - **M2** (vue partielle sur le poste détenteur) et lecture seule imposée par le noyau : T1a, T1b, RO ;
   - **M3** : sauf E2 (§1.9) ; **M7** : lien direct seulement ; **M8** (personne désignée) : ACC-1a, ACC-1b, ACC-2 à ACC-5, ACC-9 ;
   - **E1** (écriture sans lecture) : à la coordination (C-11) ; **E2** : tranches E2 et E2-b ;
   - **fermés** : **M1-e** (T1e, `53108180`) et **M1-f** (`fuites-historique-listes`, `e7c7ed4d`) ; **M6** : limites écrites (T8,
     `989041f2`).
5. **Tranches** (liste unique, §3.3) :
   - **intégrées** : **T0** (`0489843f`), **T1e** (`53108180`), **T8** (`989041f2`) ;
   - **prêtes dès le moment A fait**, dans l'ordre, fichiers disjoints entre elles, des tranches prêtes des fiches voisines et du
     code en cours :
     1. **E2** (rattachement à une réunion) : `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/proposals.ts`,
        `tests/integration/acces-rattachement-reunion.test.ts` (nouveau), `tests/integration/acces-rattachement-deux-postes.test.ts`
        (nouveau) ;
     2. **ACC-1a** (désignation, fonction pure) : `src/core/access/designation.ts` (nouveau), `tests/unit/acces-designation.test.ts`
        (nouveau) ;
   - **en file derrière une tranche prête d'une autre fiche** : **FRR** (après `sync-documents` T3a) ; **ACC-1b** (après
     `sync-documents` T1c et la T0 des assistants) ; **E2-b** (après E2 et la T0 des assistants) ;
   - **en file** (aucune question ouverte ; un fichier est tenu par une tranche précédente) : FIP-a, T1a, T1b, T1c, T1g-n, T1g-e,
     ACC-2, ACC-5, FIP-b, ACC-9, ACC-3, T2a, T2b, T2c, T3, ACC-4 (T2a, T2c et ACC-4 attendent aussi RO) ;
   - **bloquée** : **RO** (Q-RO-IA, Q-DES-W) ;
   - **supprimées** : T4, T5, T6, T7 (décisions du 18 octobre) ; RO-c (Q-PART) ; ACC-6, ACC-7, ACC-8 (fondues) ; RO-IA, RO-DES
     (fondues dans RO).
6. **Questions restantes au propriétaire** (§4.4) : **Q-RO-IA** (extraction des actions par l'assistant, pour un rédacteur de
   portée partielle) ; **Q-DES-W** (écritures d'un compte de portée partielle sur une action où il est désigné).
7. **Statut proposé pour STATUS** [P], dans les mots de la légende des guides (`docs/guide/README.md` l. 29 : « Conçu, non
   disponible ») : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec manques M1-d, M1-g, M2,
   M7, M8 et E2 » ; lecture seule du lecteur partiel sur le poste détenteur, et accès des personnes désignées : « conçu, non
   disponible (décidé les 18 et 19 octobre 2026) » ; copie partielle reçue en lecture seule « vérifié (Linux) » (e2e
   `copie-partielle.spec.ts`) ; granularité par champ « non prévue pour l'instant (D-UC08-5) » ; vue réservée à des rôles « non
   prévue pour l'instant (D-UC08-6) » ; limites écrites dans les guides (`989041f2`). Ligne écrite par la coordination à
   l'intégration (C-4) ; elle remplace « Reste : visibilité ou modification réglée par vue ou par champ, absente (granularité
   attendue non tranchée : hypothèse) » de STATUS l. 55, tranchée par D-UC08-5 et D-UC08-6.

## 1. État réel vérifié

### 1.1 Textes applicables, cités mot pour mot

- **UC-08** (`docs/USE_CASES.md` l. 21) : « Une vue publiée utilise les objets configurés et respecte visibilité, lecture et
  modification autorisées. »
- **[D] R-21** (`docs/coordination/reponses/REP-20260928-0615-R-21.md` l. 10) : « […] Refus par défaut pour un accès non
  accordé, contrôle effectif côté autorité et localement, audit, aperçu des permissions effectives. Ce besoin ne veut pas dire
  accorder tous les droits à chacun. »
- **[D] R-48, étude ADR-K11** (`REP-20261005-0900-R-48-choix.md` l. 10-31 ; `REGISTRE_DECISIONS.md` l. 718-726) : Q-10
  « (ii) seulement sa partie, en lecture seule » ; Q-11, « Éléments cachés par une règle » → « ne sont pas copiés » ; Q-4
  « seulement ce que lit le compte qui synchronise » ; Q-3 « un intitulé neutre » ; Q-14 « le compte rendu entier » et « il voit
  aussi les décisions et actions créées par la réunion dans le projet » ; précision (l. 734) : une personne limitée par une règle
  « ne peut plus modifier, depuis ce poste, même ses propres éléments (conséquence de Q-10 (ii)) ».
- **[D] Q-21 (b)** (`REP-20261006-1347-R-48-Q21.md`) : l'invité reçoit le compte rendu et le brouillon « tels quels », titres
  compris ; l'intitulé neutre (Q-3) ne vaut que pour la liste des points.
- **[D] R-53, sujet 10** (`REP-20261015-R-53.md` l. 5 et 23) : « **A** : règles de masquage appliquées à l'invité » ; précision
  du propriétaire : « on envoie le compte rendu ».
- **[D] R-14** : « restaurer comme copie ; aucune purge automatique sans choix explicite. » **[D] R-51** : « […] masquer n'est pas
  une protection, les droits restent contrôlés par le noyau ». **[D] R-52** : « estimations en durée réelle ».
- **[C] REP-20261009-2200-K-U-VUE-PARTIELLE** : « lecture partielle d'un projet » ⇔ `projectReach(...) === 'partial'` (point 1) ;
  `projects.get` réduit, `items.list` filtré, « Jamais une écriture » (point 2) ; écrans en lecture seule, « Aucun bouton de
  création ni d'écriture ». Construit [V] : la vue « copie » seulement. Non construit : le cas « rules ».
- **[C] REP-20261008-1700-K-L3** point 4 : permission dérivée « invité », « portée `object`, ni rôle ni attribution
  enregistrés, fournie par le port `guestsOf` du module des réunions ».
- **Limite écrite dans l'aperçu des droits** (`access/service.ts` l. 109, `ACCESS_NOTICES`) : un compte « en écriture seule, ou
  qui lit un projet sous une règle « @moi », peut donc lire ou écrire dans un projet absent de sa liste ».
- **Critères de « terminé »** (`docs/CONTRACTS.md` §6) : un parcours e2e par UC revendiqué ; « aucun échec silencieux ».
- **[D] Arbitrages du 18 octobre 2026** (`docs/DECISIONS.md` l. 91-146), mot pour mot :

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

  Décisions connexes, même section : **D-SD-8** (l. 111) « A : l'invité d'une réunion reçoit en lecture seule les documents
  produits par la réunion (par exemple le fichier du compte rendu). » ; **D-SD-2** (l. 105) « B : un compte en accès partiel qui
  lit un document en reçoit le fichier à la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. » ; **I-3**
  (l. 101) « A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. » ; **D5 (assistants)** (l. 139)
  « (a) A et (b) A : en équipe, propositions en brouillon puis « Publier dans l'équipe » ; les copies partielles reçues ne sont
  jamais envoyées. » ; **D9 (assistants)** (l. 143) « A : un objet n'est envoyé à l'IA que si le compte lit cet objet ; un droit
  de module ne suffit pas. »
- **[D] Arbitrages du 19 octobre 2026** (`docs/DECISIONS.md` l. 148-169, « Réponses données dans la conversation
  (`docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md` §7) »), mot pour mot, pour cette fiche :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO | « (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet. » |
  | Q-PART | « (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. » |
  | Q-DOC | « (a) : D-SD-8 prime ; l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait. » |
  | Q-COPY | « (a) : une action ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule. » |
  | Q-DES | « (b) : est désignée une personne citée dans tout champ « personne » d'un élément de type action. » |
  | Q-VIS | « (a) : en mode « demande d'accès », la personne désignée voit dans « Mon travail » la référence et le titre de l'action, avec la demande d'accès. » |
  | Q-ACC-W | « (a) : une personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le projet. » |

  Option (b) de Q-RO telle que posée (`DECISIONS_A_PRENDRE.md` l. 713) : « Exception pour la réunion : le compte garde les
  écritures de la réunion et le rejet des propositions, mais l'acceptation (qui crée ou modifie un élément du projet) est
  refusée. Toute autre écriture suit D-UC08-2. » Option (b) de Q-DES telle que posée (l. 750) : « Tout champ personne des types
  qui portent le trait « action ». »

### 1.2 Ce que les textes disent, et les interprétations restantes

**Ce qui découle des textes** [D] :

- Un compte ne reçoit que ce qu'il lit (UC-08, R-21). Sur son poste, une personne à accès partiel reçoit sa partie, en lecture
  seule (Q-10 (ii)) ; **sur tout poste**, un compte de portée partielle au sens du code est en lecture seule imposée par le
  noyau, sauf sur les actions où il est désigné (D-UC08-2, Q-PART (a)) ; s'il rédige une réunion, il garde les écritures de sa
  réunion et le rejet des propositions, pas l'acceptation (Q-RO (b)). *Ce n'est pas encore le comportement du code* : le noyau
  accepte les écritures d'un lecteur partiel selon ses rôles [V : W2, RO1, RO2 ; code de `check()` inchangé, `access/service.ts`
  l. 720-816]. Tranche RO.
- Un lecteur des réunions voit le compte rendu entier et le titre des éléments de la réunion ; il n'ouvre pas un élément qui ne
  le concerne pas (D-UC08-7 (1), D-UC08-8).
- Une personne désignée (citée dans un champ « personne » d'un élément de type action, Q-DES (b)) ouvre l'action et ses documents
  liés selon le mode (D-UC08-ACC) ; sur son poste à copie, l'action ouverte est copiée en lecture seule (Q-COPY (a)) et n'y est
  jamais modifiée (Q-ACC-W (a)) ; en mode « demande », elle en voit la référence et le titre dans « Mon travail » (Q-VIS (a)).
- Un invité reçoit le compte rendu (10A), les décisions et actions créées par la réunion selon sa règle de masquage (10A), et en
  lecture seule les documents produits par la réunion, même masqués par sa règle (D-SD-8, Q-DOC (a)).
- Boutons de modification absents quand le compte ne peut certainement pas modifier (D-UC08-3 (c)).

**Interprétations** ([P] réversibles ; [H] posées au propriétaire quand elles ouvrent ou ferment une écriture) :

- **I-a. « Titre »** [P] : texte que la réunion a écrit — titre d'un point, titre proposé, titre de l'élément visé tel que
  consigné dans la proposition, titre retenu à l'acceptation lu dans l'événement `created` de l'élément (`data.title`,
  `core/items.ts` l. 234-241). Champs, valeurs actuelles, état actuel, révision et indicateur « périmée » d'un élément illisible
  restent masqués (R-21).
- **I-b. « Désignée »** [D Q-DES (b)] : le nom du compte figure dans un champ de type `person` (`src/core/contracts/method.ts`
  l. 49 : « v1 : nom libre ») d'un élément dont le type porte le trait `action` (option posée : « types qui portent le trait
  « action » »), comparé comme la règle « @moi » : `bindMe` remplace `@moi` par le nom du compte (`decision.ts` l. 81-95), puis
  `eq` compare **à l'égalité stricte** (`core/domain/conditions.ts` l. 63-67 : `a === b`, ou `includes` pour une valeur
  tableau), **sans normalisation** : « tia » ne désigne pas « Tia », « Tia » suivi d'une espace non plus. Méthode fournie [V] :
  type « action », trait `action` (`simple-1.3.0.ts` l. 27), champ `responsable` (l. 31) ; le type « décision » et son champ
  `decideur` (l. 88) ne désignent pas. Les champs qui désignent dépendent de la méthode du projet (types porteurs du trait,
  champs `person` de ces types) : ils sont calculés par projet, jamais fixés en constante.
- **I-k. Valeurs lues pour la désignation** [P] (mineur de la relecture) : la désignation est lue sur les valeurs
  **enregistrées** de l'élément existant visé (`lookup.item(objectId)`, qui rend `{ projectId, typeKey, subject: { title, state,
  fields } }`, `core/access/targets.ts` l. 69 ; `access/service.ts` l. 434-439), jamais sur les valeurs de l'appel ni sur
  `target.subject` : pour une cible de genre `proposal` d'une création ou `newItem`, `subject` porte les valeurs **proposées**
  (`targets.ts` l. 171, l. 183-187). Une cible sans `objectId` (création par `items.create`, `proposals.create` d'une création)
  n'est jamais une action désignée ; une modification qui
  ajoute son nom à une action non désignée est refusée par la lecture seule (la décision porte sur l'état avant l'appel).
- **I-c. Écritures sur une action désignée** [H, question **Q-DES-W**, §4.4] : la v11 appliquait les droits ordinaires du compte
  (suppression comprise) et ignorait le mode pour un compte qui lit l'action ; le relecteur relève qu'elle ouvre des écritures
  sans être posée. **RO attend la réponse** (v13, mineur 4 de la relecture de la v12 : un état d'attente « comme aujourd'hui »
  serait plus ouvert que la lettre de D-UC08-2) ; RO applique l'option retenue.
- **I-d. Administrateur et créateur** [C, C-12] : le créateur choisit le mode à la création ; l'administrateur fixe le défaut de
  l'équipe et peut le changer sur toute réunion ; le dernier choix vaut, journalisé.
- **I-e. L'invité** garde « un intitulé neutre » pour les points repris (Q-3) ; alignement sur le lecteur : [O], sans tranche.
- **I-f. « Modifier »** [P] (mode « lecture et modification ») : champs et transitions de l'action et des documents liés ; ni
  suppression ni création.
- **I-g. Document produit** [D Q-DOC (a) pour la règle ; P pour la définition] : objet lié par `produced_by` à la réunion que le
  module des documents traite comme un document géré, **exactement au critère de `docContext`** (`documents/service.ts`
  l. 1415-1424 ; test l. 1422 : `!type || (!type.traits.includes('document') && !details)` lève « Cet élément n'est pas un
  document géré. ») : **le type existe dans la méthode du projet, et** il porte le trait `document` **ou** l'objet a une ligne
  `document_details`. Une ligne dont le type a disparu de la méthode ne suffit pas (défaut mineur de la relecture). Un élément de
  type document créé hors du module n'a sa ligne qu'à sa première génération (l. 1712-1717). Lu par un port du module des
  documents (`managedDocuments`, FIP-a).
- **I-h. Mode « demande »** [D Q-VIS (a)] : référence et titre de l'action, dans « Mon travail », avec la demande d'accès ; [P] le
  nom du projet n'est rendu que si le projet figure dans la liste du compte, sinon « (projet non visible) » (`MASKED_PROJECT`,
  `access/service.ts` l. 118) : la décision ne cite que la référence et le titre.
- **I-i. « Portée partielle au sens du code »** [D Q-PART (a)] : `projectReach(...) === 'partial'` (`reach.ts` l. 54-83). Le code y
  range aussi la lecture **sous règle** couvrant le projet (l. 67-76 : « ou permission de lecture à règle couvrant le projet ») ;
  la parenthèse de la décision (« lecture limitée à un type ou à des objets ») ne la cite pas. **La fiche suit les mots « au sens
  du code »** [H] : Carla et Lou (« @moi ») sont en lecture seule ; Basile (« Lire un projet », portée `entire`) et Pia (portée
  `none`) gardent leurs rôles. Si le propriétaire entendait exclure la lecture sous règle, une ligne du prédicat de RO change.
- **I-j. Assistant** [H, question **Q-RO-IA**, §4.4] : Q-RO (b) ne nomme ni l'extraction des actions par l'assistant ni la
  publication de ses brouillons, qui passent par deux écritures de projet (`providers.run`, `recordingShares.publishProposals`).
  **RO attend la réponse** (même raison qu'I-c) et applique l'option retenue.

**Points laissés ouverts** [O] : E1 (C-11) ; invité sur un poste partagé (M7, lien direct) ; écrans de la réunion dans la vue
partielle ; alignement de l'invité (I-e).

### 1.3 Exigences et état

| N° | Exigence | Source | État à `fcb702ee` |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08, R-21 [D] | **Non tenu** : M1-a, b, c, e, f fermés ; M1-d : `fuites-reunion-reponses` ; M1-g : FIP-a, FIP-b ; E2 (§1.9) : tranche E2 |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle | UC-08, R-21, Q-10 [D] ; REP-2200 [C] | Poste à copie : tenu à l'écran. Poste détenteur : message expliqué au lieu du chargement sans fin (T0, `ProjectPage.tsx` l. 204), vue partielle non construite (T1a, T1b). Lecture seule imposée par le noyau : non construite (RO) |
| M3 | Une modification non autorisée est refusée, expliquée, tracée | UC-08, UC-36, R-21 | Tenu, **sauf E2** (rattachement d'une proposition ou d'un lien à une réunion sans droit sur elle) [V : RO2, rev11c ; code §1.9] |
| M4 | Boutons de modification absents avec une note quand le compte ne peut certainement pas modifier | D-UC08-3 (c) [D] | Tout est proposé ; refus expliqué et tracé ; T2a, T2b |
| M5 | Un champ calculé n'est modifiable ni à l'écran ni par l'API | UC-08, UC-11 | Tenu [V] |
| M6 | Visibilité ou modification réglée par champ ou par vue | lecture (ii) d'UC-08 | Écarté pour l'instant (D-UC08-5, D-UC08-6) : limites écrites dans les guides par T8 (**intégrée**, `989041f2` ; essai `tests/unit/guide-limites-uc08.test.ts`) |
| M7 | Un invité voit la réunion où il est invité | R-48, 10A, D-SD-8 [D] | Son poste : tenu (10A) ; documents produits masqués par sa règle **absents** de sa copie (Q-DOC (a) les veut : FIP-b). Poste détenteur : lien direct seulement (T1g-n, T1g-e) |
| M8 | Une personne désignée ouvre l'action et ses documents liés selon le mode, sur tout poste ; en mode « demande », elle en voit référence et titre | D-UC08-ACC, D-UC08-7 (1), Q-COPY, Q-VIS, Q-ACC-W [D] | Non tenu : rien n'est construit [V : D1 à `dfacd919`, code inchangé : `partialCopies` sert les seuls éléments de `accountReadsItem`, `authority.ts` l. 2032-2098, `access/service.ts` l. 694-699] |

**Détail de M1** :

| Code | Lecture | Ce qui fuit | Traitement |
|---|---|---|---|
| M1-a | `projects.list` | description, fiche, comptes | fermé (`3c425fce`) |
| M1-b | `meetings.preparation` | éléments du projet | fermé (`f12c67eb`) |
| M1-c | `documents.divergences` | fiche, objets illisibles | fermé (`f12c67eb`) |
| **M1-d** | canaux de la réunion (§1.3.1) | d3 à d7 ci-dessous ; d1 retiré à l'excès | `fuites-reunion-reponses` (en file après `sync-documents` T3a, §3.3) |
| M1-e | copies d'un autre compte choisi | copies du titulaire lues par Yan | **fermé** par T1e (`53108180`) : `copiesOfChosenAccount` dans `sync/copies.ts` l. 55-61 |
| M1-f | `history.list`, `GET /v1/history` | titres et identifiants dans les données d'événements | **fermé** par `fuites-historique-listes` (`e7c7ed4d`) : `reduceObjectEvents` et `reduceAcceptedProposal` (`access/service.ts` l. 1938-2012), `OBJECT_CONTENT_EVENTS` (l. 229-251 : `agenda_*` et `proposal_rejected` rendus tels quels) [V : code ; non rejoué ici] |
| **M1-g** | `items.get` d'un élément produit, poste détenteur, permission dérivée « invité » | un invité partiel lit une décision ou une action que sa règle masque | FIP-a ; documents produits : FIP-b (Q-DOC (a)) |

**M1-d, information par information** [V : sondes C1 et C2 à `dfacd919` ; Mia lit le seul type « réunion », Rémi le lit et
l'écrit ; code inchangé à `4a291a08` : `meetings/service.ts` et `filterMeetingDetail` (`access/service.ts` l. 1771-1779)] :

| | Information | Où | État à la tête |
|---|---|---|---|
| d1 | État actuel d'un élément créé | `produced[]`, `proposals[].resultItem` | **retiré en entier**, titre compris (plus strict que D-UC08-7 (1) : à ajuster, titre consigné rendu **pour l'objet créé par une proposition de création de la réunion seulement**, i1) ; un objet relié par un tiers (`links.create`) est retiré, ce qui doit rester [V : rev12, `REV12-MIA {"produced":[]}`] |
| d2 | Titre d'un élément voisin (alerte) | `alerts`, `checkProposal`, `createProposal` | retiré (`filterAlerts`, l. 1796-1798) |
| d3 | Texte d'une proposition acceptée (titre et **champs** proposés) | `proposals[].proposal.payload` | rendu (les champs sont à retirer : i2) |
| d4 | Valeurs actuelles d'un élément visé par une modification rattachée | `proposal.expected`, `payload` | rendu (à retirer : i6) |
| d5 | Titre et identifiant d'un élément repris à l'ordre du jour | `agenda[]`, réponses d'`updateAgendaPoint`, `moveAgendaPoint` | rendu : **conforme** à D-UC08-8 |
| d6 | Compte rendu (référence, titre, faits clés) | brouillon, versions, réponses de la préparation | rendu : **conforme** (i7) |
| d7 | Indices sur un élément visé illisible | `stale`, `baseRev`, `expected` | rendu (à neutraliser : i6) |

**M1-g** [V : C1 à `dfacd919`, code inchangé] : sur le poste détenteur, Cara (« @moi ») et Bea (type « action »), invitées, lisent
par `items.get` la décision créée par la réunion ; leur copie au point ne la porte pas. Cause : `guestsOf`
(`meetings/guests.ts` l. 25-43) nomme les invités pour tout objet lié par `produced_by` à la réunion ; `guestReadGranted`
(`reach.ts` l. 135-146) accorde sans regarder la portée ; `check()` l'applique (`access/service.ts` l. 751-761). Au point,
`guestProducedFiltered` (`authority.ts` l. 1843-1853) ne filtre `produced` que pour la portée `partial` (l. 1851 :
`if (reach !== 'partial') return doc`), et le filtre par `accountReadsItem`, **documents produits compris** : un document produit
masqué par la règle d'un invité partiel est absent de sa copie, ce que Q-DOC (a) corrige (FIP-b).

#### 1.3.1 Inventaire fermé des canaux d'une réunion

Source : clés `meetings.*` du catalogue (`src/core/access/catalog.ts` l. 237-268), autres règles dont la cible se résout à la
réunion, et canaux rattachés dont la cible est ailleurs (`proposals.create`, assistant). Relevés de Rémi à `dfacd919` [V : C2,
RO1, RO2] ; code inchangé à `4a291a08` sauf l'historique.

| Méthode | Cite un élément illisible ? | État à la tête | Règle (§2.3) | Écriture par un compte de portée `partial` après RO |
|---|---|---|---|---|
| `meetings.get`, `updateNotes`, `setMeetingType`, `schedule` | oui (d1 à d7) | 11 secrets (d3 à d7) ; `produced[]` vide | i1 à i7 | `schedule` (cible `newItem` d'un type réunion), `updateNotes`, `setMeetingType` : gardées (Q-RO (b)) |
| `meetings.preparation`, `checkProposal` | oui | aucun secret (`f12c67eb`) | — | `preparation` est une lecture |
| `meetings.createProposal` | alertes | aucun secret hors son texte | i2, i6 sans effet | gardée (écriture de sa réunion) |
| `meetings.addAgendaPoint` | élément repris | refusé sans lecture de l'élément (`meetings/service.ts` l. 633) | i5 | gardée |
| `meetings.updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint` | oui (titre du point) | rendu | i5 (aucun filtre pour le lecteur) | gardées |
| participants, pièces jointes | non | — | — | gardées |
| **`meetings.acceptProposal`** (cible `entity()`, l. 259) | oui | Rémi refusé ; **Max accepté** [V : RO2] | inchangé ; réponse : E1 | **refusée** [D Q-RO (b)] |
| `meetings.rejectProposal` (l. 260) | oui | Max accepté [V : RO2] | inchangé | **gardée** [D Q-RO (b)] |
| `meetings.generateMinutes`, `saveMinutesDraft`, `publishMinutes` | oui (d6) | rendu | i7 tel quel (R1) | gardées [D Q-RO (b) : « préparer et publier le compte rendu »] |
| `meetings.list`, `config`, `validateConfig`, `examples` | non | `meetings.list` filtré par `fuites-historique-listes` (`filterResult`, l. 989) | — | lectures |
| `meetings.listInvited`, `getGuestCopy` (`always`, l. 267-268) | 10A au point | inchangé | inchangé | — |
| `items.update`, `items.transition`, `items.delete`, `items.restore` de la réunion (l. 185-189) | non | acceptés pour Rémi [V : RO1] | — | gardées (« planifier, tenir ») |
| `history.list({ entityId: réunion })`, `sync.remoteHistory`, `GET /v1/history` | oui (M1-f) | **réduit** par `fuites-historique-listes` (`e7c7ed4d`) | règle de ce chantier, contrôlée par la matrice | lectures |
| `recordings.meeting`, `list`, `captures` ; `startCapture`, `recordConsent`, `importAudio`, `moduleEntity` résolues à la réunion (l. 468-492) | non | aucun secret | — | gardées, **sauf l'extraction** (ligne suivante) |
| **`recordings.extractActions`** (l. 492, cible transcription → réunion) et son appel imbriqué **`providers.run`** (l. 423, cible `project()`) | non (transcription seule, `recordings/service.ts` l. 1319-1321) | Rexia (portée `partial`, groupes `providers` et `proposals` en écriture sur le projet) passe `providers.run` [V : rev11b] ; en équipe, brouillons seulement (`defer: team`, l. 1354 ; `providers/service.ts` l. 825-847) | — | **selon la réponse à Q-RO-IA** (RO attend la réponse) |
| **`recordingShares.publishProposals`** (l. 457, cible `project()`) | non | écritures de service `proposals.create`, `sourceId: null` (`recordings/shares.ts` l. 909-913) | — | **selon la réponse à Q-RO-IA** |
| **`providers.run`** appelé directement (onglet des assistants, `sourceItemId` libre, `providers/service.ts` l. 670-673 ; sans `recordingGuard`, donc sans `defer` : propositions créées avec `sourceId` = `sourceItemId`, l. 878) | non | accepté selon les rôles | rattachement : E2 (règle 3, dans `ProposalService.create`) ; refus avant l'envoi : E2-b | refusé, **sauf** (option (a) de Q-RO-IA) source = une réunion que le compte écrit |
| `providers.preview`, `recordings.previewExtraction` (lectures) | non | Obs (préréglage Observateur) passe le contrôle de `providers.preview` avec la source Copil [V : rev12, `REV12-OBS`, `NOT_FOUND` sur la connexion, donc après l'accès] | — | lectures, hors RO ; **inchangées par E2** (v13) |
| **`proposals.create`** (cible `firstOf[item('itemId'), newItem(…)]`, l. 196-199 : l'élément visé ou à créer, jamais la réunion) | oui (réponse : titre visé, valeurs proposées) | Rémi : création d'un élément de type réunion acceptée, d'une action refusée ; Tia : modification et création d'action **acceptées et rattachées à une réunion qu'elle ne lit pas** [V : RO2] | proposition rendue par les lectures de la réunion : i6 ; réponse de l'écriture : E1 (C-11) ; rattachement : E2 (tranche E2) | gardée seulement si la cible est un élément de type réunion ; sinon refusée (sauf action désignée, exception 1) |
| `links.create` (l. 191, cible `project()`) | non | accepte le genre `produced_by` vers une réunion, même d'un objet que l'auteur ne lit pas [V : rev12, Lia ; `core/links.ts` l. 122-161] | i1 : objet relié retiré (FRR) | refusé (écriture de projet) ; genre réservé par E2 |
| `links.delete` (l. 192, cible `entity()`) d'un lien `produced_by` | non | la cible se résout **au lien** (`targets.ts` l. 154-157 : `{ projectId, objectId: <lien> }`, sans `typeKey`) : accepté pour un compte qui a « Supprimer un lien » sur le projet ou l'espace (Lia [V : rev13, sonde v14 Rémi-L]), **refusé à un rédacteur de portée de type** (Rémi : « accordée seulement sur les objets de type « reunion » » [V : rev13, v14]) ; contrôle de service (`core/links.ts` l. 169) sans effet hors opération de service | — | refusé (écriture de projet) ; E2 exige **en plus** « Créer une proposition depuis une réunion » sur la réunion visée (règle 2) |
| `proposals.accept`, `proposals.reject` (l. 202-203, cible `proposal`) | oui | selon les rôles | — | `proposals.accept` **refusée** dans tous les cas [D Q-RO (b)] ; `proposals.reject` gardée si l'objet visé ou à créer est de type réunion (exception 3), refusée sinon |

**Règle de fermeture (G1)** [P] : l'essai partagé classe toute règle du catalogue dont la cible se résout à la réunion, plus les
canaux rattachés `proposals.create`, `proposals.accept`, `proposals.reject`, `providers.run`, `providers.preview`,
`recordingShares.publishProposals`, `links.create` et `links.delete` (classe « canal rattaché, cible hors réunion ») ; une règle nouvelle non classée fait échouer l'essai.

### 1.4 Code existant (fichier:ligne à `4a291a08`, identique à `fcb702ee` pour `src/`)

**Accès** (`src/backend/modules/access/service.ts`, 3 243 lignes) :

- `check()` l. 720-816 : `always` rend la main (l. 730) ; rejeu reçu (l. 735) ; décision (l. 744) ; permission dérivée
  « invité » (l. 751-761) ; « copie partielle » (l. 768-778) ; fichiers sources (l. 782-801) ; refus tracé (`recordDenial`,
  l. 807) ; refus identique réinscrit après 60 s (`DENIAL_REPEAT_MS`, l. 115).
- `authorizeServiceWrite` l. 598-631 : écriture de service, avec la lecture décidée « à blanc » (l. 610-614) ; dans la session,
  le contrôle ne s'exerce que dans une opération de service (`workspace/session.ts` l. 343-351 : `if (!operation) return;`) ;
  `checkServiceWrite` (l. 335-337) rend la décision à blanc, employée par `addAgendaPoint` (`meetings/service.ts` l. 633).
- `accountReadsProject` l. 680-683 ; `accountReadsItem` l. 694-699 (seulement `decideFor('items.get')`) ; `decideFor` l. 712-715.
- `filterResult` l. 893 : cas des réunions l. 899-908 ; `projects.list` l. 941-965 (tri par nom puis identifiant, l. 963 ; même tri
  pour les copies, `core/handlers.ts` l. 39) ; `history.list` l. 966 ; `meetings.checkProposal` l. 984 ; `meetings.list` l. 989 ;
  `proposals.list` l. 996.
- `itemReader` l. 1631 ; `readGranted` l. 1716 ; `filterPreparation` l. 1751-1760 ; **`filterMeetingDetail` l. 1771-1779** (objets
  produits et objet issu retirés s'ils sont illisibles, propositions réduites aux alertes) ; `reduceMeetingProposal` l. 1791-1793 ;
  `filterAlerts` l. 1796-1798.
- Historique : `filterHistoryEvents` l. 1906-1931 ; `reduceObjectEvents` l. 1938-1989 ; `reduceAcceptedProposal` l. 1997-2005 (« Objet
  produit : rendu tel quel, référence et titre compris (D-UC08-7 (1), troisième tour) ») ; `filterHistoryForAccount` l. 2014-2018.
- `readsWithin` l. 2100 ; `readableItemsOf` l. 2124 ; `listsProject` l. 2186-2189 ; `listedMemo` l. 2195 ; `partialSummary` l. 2215 ;
  `guestPort` l. 2251 ; `copiesPort` l. 2262 ; `copyHeld` l. 2268 ; `accountReach` l. 2303 ; `reachFor` l. 2309 ;
  `validatePermissions` l. 2898 ; `effective` l. 3176.

**Portée et invités** (`src/backend/modules/access/reach.ts`, inchangé) : `projectReach` l. 54-94 (`entire` l. 61-65, `partial`
l. 67-83, `guest` l. 85-90) ; exclusion de `meetings.get` et `history.list` pour l'invité, commentaire l. 95-113 ;
`GUEST_READ_METHODS` l. 114-122 ; `guestReadGranted` l. 135-146 ; `copyReadGranted` l. 177-210.

**Réunions** (`src/backend/modules/meetings/service.ts`, inchangé) : `assertContentWritable` l. 252-255 ; `record()` l. 287-294 ;
`meetingProposals` l. 427-444 (propositions de source « réunion » de cette réunion, l. 428) ; `safeItem` l. 446-452 ; `produced`
l. 454-457 (liens `produced_by` vers la réunion) ; points par défaut l. 539-551, événement `meetings.scheduled` l. 553-559 ;
`addAgendaPoint` l. 599-673 (décision à blanc l. 633 ; titre par défaut l. 649 ; `agenda_added` l. 670) ; `updateAgendaPoint`
(rien d'écrit si rien ne change, l. 690) ; `createProposal` (source « réunion », l. 1071) ; `proposal_accepted` l. 1119-1124 ;
`proposal_rejected` l. 1137 ; préparation relit l'état actuel (`safeItem`, l. 1182) ; `guestCopies` l. 1418-1426 (copies de réunion
réservées au titulaire du jeton). Réplication : `replicatedTables` (`meetings/index.ts` l. 81). Port des invités :
`guestsOf` (`meetings/guests.ts` l. 25-43 ; l. 28 : tout lien `produced_by` partant de l'objet).

**Propositions et liens** (inchangés) :

- `src/backend/modules/core/proposals.ts` : `read()` calcule `stale` (l. 114-118) ; `create()` : seul contrôle de la source, son
  existence dans le projet (l. 140-143 : « La source doit appartenir au projet. ») ; écriture de service d'une proposition :
  cible `objectId` = l'élément visé, **ou `sourceId` pour une création** (l. 200-205) ; `accept()` : décision l. 341, titre retenu
  l. 346, **lien `produced_by` vers `sourceId` quel que soit `sourceKind`** (l. 360), mise à jour l. 387-388.
- `src/core/contracts/api/core.ts` l. 49 : `sourceKind: z.string().min(1).max(64)` (chaîne libre) ; l. 246 : `links.create` prend
  un `kind` libre (`z.string().min(1).max(64)`).
- `src/backend/modules/core/links.ts` : `create()` l. 122-161 (genre au motif `LINK_KIND_PATTERN`, l. 59 ; aucune liste de genres
  réservés ; écriture de service contrôlée l. 140, sans effet hors opération de service) ; `core/handlers.ts` l. 195 :
  `'links.create': (p) => write(() => s().links.create(p))`. Catalogue : `links.create` cible `project()` (`catalog.ts` l. 191).
- `src/backend/modules/core/links.ts` : `delete()` l. 163-187 (écriture de service contrôlée l. 169, sur l'objet de départ du
  lien, sans effet hors opération de service) ; `core/handlers.ts` l. 196 : `'links.delete': (p) => write(() =>
  s().links.delete(p.id))`. Catalogue : `links.delete` cible `entity()` (`catalog.ts` l. 192).
- `src/core/access/targets.ts` l. 56-65 : `CallTarget` n'a ni `sourceKind` ni `sourceId` ; l. 67-69 : `TargetLookup.item` rend
  `{ projectId, typeKey, subject }` (`subject` : `title`, `state`, `fields`, l. 49-53) ; **résolution d'une cible `entity()`**
  (l. 147-160) : un élément rend son type (l. 153) ; un autre identifiant (un lien, par exemple) rend `{ projectId, objectId }`
  **sans `typeKey`** par `projectOfEntity` (l. 156-157 ; `access/service.ts` l. 442-443, premier événement de l'entité).
- `src/core/access/decision.ts` l. 58-59 : une portée de type ne couvre qu'une cible qui porte ce type (`target.typeKey !==
  undefined && target.typeKey === scope.typeKey`) ; donc **jamais** la cible d'un lien.
- `src/core/access/service-writes.ts` l. 26-50 : `decideServiceWrite` ; la nature de l'opération ne sert qu'au libellé du
  message (l. 36) et au détail du refus (l. 40), jamais à la décision. `src/backend/workspace/call-context.ts` l. 17 :
  `ServiceOperationKind = 'connector' | 'import' | 'extension' | 'assistant'` ; `meetings/service.ts` l. 614-633 :
  `addAgendaPoint` forme une opération de nature `'meeting'`, hors de ce type (conversion forcée, commentaire l. 614-615).
- `src/backend/modules/meetings/guests.ts` l. 25-43 : `guestsOf` prend tout `toId` d'un lien `produced_by` comme réunion, puis
  n'y trouve des invités que dans `meeting_participants` (l. 31-41), que le module ne remplit que pour une réunion (`context()`,
  `meetings/service.ts` l. 246 : « Cet élément n’est pas une réunion. ») : un lien `produced_by` vers un élément qui n'est pas une
  réunion n'ouvre aucune lecture.

**Assistant** (inchangé) :

- `catalog.ts` l. 93 (`EXTRACTION_NOTE` : « une permission limitée à la réunion ne suffit pas ») ; l. 422-423 (`providers.preview`
  lecture, `providers.run` écriture, cible `project()`) ; l. 457 (`recordingShares.publishProposals`, écriture, `project()`) ; l. 487,
  492 (`previewExtraction`, `extractActions`, cible la transcription).
- `recordings/service.ts` : `extractionInput` l. 1319-1322 (`sourceItemId: t.meeting_id`, l. 1321) ; `previewExtraction` l. 1330 (appel
  imbriqué `providers.preview`, l. 1332) ; `extractActions` l. 1342-1354 (en équipe, `defer: team`, appel imbriqué `providers.run`,
  l. 1354) ; `recordings/shares.ts` : `checkedHere` l. 393-396 (« Contrôles à l'origine et au point (pas au rejeu d'une opération
  reçue du point : le point fait foi) »).
- `providers/service.ts` : `prepare` (l. 654, commun à `preview`, l. 704, et à `run`, l. 708) contrôle `sourceItemId` par son seul
  projet (l. 670-673) et n'envoie que le texte de l'appel (`p.text`, l. 679), jamais le contenu de la source ; en équipe avec
  `defer`, brouillons sur le poste, **aucune proposition** (l. 825-847) ; sinon opération de service `kind: 'assistant'` (l. 872) et
  `proposals.create` `sourceKind: 'ai'`, `sourceId: p.sourceItemId` (l. 875-878) ; un refus `FORBIDDEN` ne touche que sa
  proposition (l. 900-906 : toute autre erreur annule l'ensemble) ; tout refusé : « Aucune proposition n'a pu être créée pour ce
  compte (droits). » (l. 914).
- `recordings/shares.ts` : `publishProposals` (opération `kind: 'assistant'`, l. 898 ; `proposals.create`, `sourceId: null`,
  l. 908-918).
- Écran : `AssistantsTab.tsx` l. 141-160 (« Réunion source (facultatif) », lit `meetings.get`) ; `MeetingProposalsPanel.tsx` l. 14
  (propositions dont `sourceId` est la réunion).
- Dispatcher : un appel imbriqué hérite de l'opération du premier niveau (`dispatcher.ts` l. 203-206 ; `operation.method` est la
  méthode de premier niveau, l. 211-213) ; chaque appel imbriqué passe les contrôles (`execute`, l. 274-283).

**Point de synchronisation** (`src/backend/sync-server/authority.ts`) : `accountReadsProject` employé l. 598, 1799, 2228 ;
`history` l. 611-636 ; `guestProducedFiltered` l. 1843-1853 ; `partialCopies` l. 2032-2098 (projet candidat si `accountReach` =
`partial`, l. 2047 ; éléments servis si `accountReadsItem`, l. 2057 ; retraits l. 2078-2083).

**Ports des modules** (`src/backend/modules/types.ts`) : `MeetingGuestPorts` l. 445-454 ; `BackendModule` l. 702, ports
`meetingGuests`, `linkEnds`, `stationCopies` l. 765-772 ; aucun port du module des documents.

**Copies du poste** (`src/backend/modules/sync/copies.ts`, après T1e) : `copiesOfChosenAccount` (l. 55, 60) ; port
`stationCopiesPorts` l. 86-103 ; garde « copie reçue, en lecture seule » du noyau (`core/handlers.ts` l. 113-121).

**Documents** (`documents/service.ts`, après `sync-documents` T2b) : `docContext` l. 1415-1424 ; ligne `document_details` créée à la
première génération d'un document créé hors du module (l. 1712-1717) ; `divergence_applied` l. 2630.

**Écrans** [V] : `ProjectPage.tsx` : `baseRead` l. 88-97, `PartialReadNotice` l. 204 (T0), `<Spinner />` l. 205 ; `ProjectsPage.tsx`
l. 33 ; `AllMeetingsPage.tsx` l. 49 ; `my-work/data.ts` l. 104-105 ; `ProjectHistory.tsx` l. 26 (`history.list` appelé
directement) ; `ItemEditor.tsx` l. 108 (historique) et l. 526 (`meetings.get`), par `callIfAllowed` ; `CockpitView.tsx` l. 264.

**Essais qui lisent le statut ou les plafonds** : `tests/unit/access.test.ts` l. 52 et l. 108 (`always` ≤ 61) ;
`tests/integration/acces-fuites-preparation-divergences.test.ts` l. 297 (« invité relié à un compte […] objets produits par sa
réunion rendus comme sur la base »).

### 1.5 Essais exécutés et sondes

**Une sonde nouvelle pour la v14** (v14, dernière ligne du tableau). Sondes de référence (relevés hors dépôt, §7) :

| Sonde | Base | Valable à `fcb702ee` ? |
|---|---|---|
| C1, C2 (canaux de la réunion), A1 (`acceptProposal`), P1 (postes des lecteurs et invités, point réel) | `dfacd919` | oui pour les réponses de la réunion (code inchangé) ; **non pour l'historique** (FHL intégré) |
| H1, H2, H3 (historique) | `dfacd919` | **non** : FHL intégré ; attendu réduit [V : code l. 1938-2012] |
| W1 à W6 (aperçu, copies, invités) | `dfacd919` | W5 **non** (T1e intégrée ; essai `copies-titulaire.test.ts` du dépôt) ; autres : oui |
| D1 (personnes désignées), RO1, RO2 (écritures d'un compte `partial`) | `dfacd919` | oui (code inchangé) |
| rev11 (relecture : Rex, Gus, Tia, panneau des assistants) | `dfacd919` | oui |
| rev11b (relecture : Rexia passe `providers.run`) | `dfacd919` | oui |
| rev11c (relecture : création proposée par Tia avec `sourceKind: 'bidon'`, `sourceId` = Copil, acceptée ; Gil, invité sans rôle, lit l'élément) | `dfacd919` | oui |
| **rev12** (relecture de la v12 : Lia, qui ne lit que le type « reunion » et écrit les liens, pose `links.create({ fromId: SECRETE-S, toId: Copil, kind: 'produced_by' })` alors que son `items.get(S)` est `FORBIDDEN` ; Gil refusé sur `items.get(S)` avant, accordé après ; `meetings.get` : `produced: []` pour Lia et Mia, `["SECRETE-S"]` pour l'administrateur ; Obs passe le contrôle de `providers.preview` avec la source Copil, refusé sur `meetings.createProposal(Copil)`) | `4a291a08` (arbre détaché sous `/dev/shm`, retiré ensuite) | oui |
| **rev13** (relecture de la v13) : Rémi (type « reunion » en lecture et écriture) : `meetings.createProposal(Copil)` et `proposals.create` d'un élément de type réunion avec `sourceId` = Copil acceptés ; **`links.delete` d'un lien `produced_by` (posé par l'acceptation d'une proposition de Copil) refusé `FORBIDDEN`** (« accordée seulement sur les objets de type « reunion » ») ; Lia (groupe `links` sur l'espace) : accepté ; **Ext** (lecture du projet, groupe `recordings`, « Envoyer une demande à un assistant », sans « Créer une proposition ») : écriture de service `proposals.create` d'une opération `assistant` avec `sourceId: null` (celle de `publishProposals`) **refusée** ; Ext2 (le même avec le groupe `proposals`) : acceptée | `4a291a08` (arbre détaché sous `/dev/shm`, retiré) | oui |
| **v14** (cette révision ; source `zz-uc08v14.test.ts`, relevé `v14.txt`) : **Rémi** : `links.delete` refusé `FORBIDDEN`, décision à blanc de `meetings.createProposal(Copil)` accordée ; **Rémi-L** (Rémi plus le groupe `links` en écriture sur le projet) : décision à blanc accordée, **`links.delete` accepté** ; **Direct** (lecture du projet, « Envoyer une demande à un assistant », groupe `proposals` en écriture sur le projet, sans droit `meetings`) : décision à blanc de `meetings.createProposal(Copil)` **refusée**, écriture de service `proposals.create` d'une action avec `sourceId` = Copil dans une opération `assistant` **acceptée** (l'état qu'E2 ferme) ; **Tia** (type action) : décision à blanc `items.get(AUTRE)` accordée, `meetings.createProposal(Copil)` refusée ; `proposals.create` avec `sourceId` = AUTRE (une action) accepté, puis acceptée par l'administrateur : lien `produced_by` vers AUTRE créé (cas « `toId` n'est pas une réunion »). Décisions à blanc formées par `checkServiceWrite` avec une opération de nature `'meeting'` (comme `addAgendaPoint`) : le refus cite « l'opération « meeting » » dans son message, non rendu par E2 | **`fcb702ee`** (archive de la tête sous `/dev/shm/uc08v14`, `node_modules` relié ; arbre retiré après la sonde) | oui |

**Correction d'attribution** (défaut mineur de la relecture) : la v11 attribuait à RO2 le fait « l'administrateur voit les
propositions de Tia parmi celles de Copil ». Le passage de RO2 à l'administrateur a échoué (`access.selectAccount({ accountId:
null })` refusé par le schéma, `api/access.ts` l. 262 ; la méthode est `access.accounts`, non `access.listAccounts`) : la ligne
« RO2-ADMIN-Copil » a été lue sous le compte de Rémi. **Le fait est établi par la sonde de relecture rev11** (Camille
réellement choisie : `REV11-OWNER {"current":"Camille","titles":[…,"Action A TIA"]}`). Il en ressort un second fait : **Rémi, qui ne
lit pas les actions, voit la proposition de Tia** (« Action A TIA ») dans sa réunion (effet d'E2 sur les lecteurs de la réunion).

**Non exécuté** [O] : aucun e2e ; écrans non rejoués.

### 1.6 Branches, chantiers en cours, registre (procédure P-8)

Contrôle du **2026-10-19 à 21 h 12**, à `fcb702ee` [V : `git for-each-ref` (157 références), `git --no-optional-locks worktree
list`, `status` de chaque arbre, `git log HEAD..<réf>` sur les fichiers d'E2 et d'ACC-1a]. **Écart assumé** : pas de `git fetch`
(lecture seule).

| Arbre | Base | Contenu | Recouvrement avec cette fiche |
|---|---|---|---|
| `.claude/worktrees/wf_36d785df-315-1` (verrouillé) | `583f3d9c` | **CF0** (`connecteurs-familles`) : `connectors/{migrations,service}.ts`, `usable.ts`, `core/connectors/catalog.ts` et `catalog/`, contrat `connectors.ts`, écrans des connecteurs et des fournisseurs, essais `connectors-usage-guard*` | aucun ; l'entrée de `migrations-frozen.test.ts` de CF0 est ajoutée par l'intégrateur (série du §3.1) |
| `.claude/worktrees/wf_36d785df-315-2` et `/dev/shm/rel-cf-E1b/tree` (relecture) | `583f3d9c` | **CF-E1b** : `connectors/access.ts` (nouveau), `connectors/index.ts`, deux essais des connecteurs | aucun |
| `.claude/worktrees/wf_479d42bf-e3f-1` à `-3` | `4a291a08` | contenus de sd-T12, uc08-T8, cf-C, **intégrés** (`f0a70fff`, `989041f2`, `da565878`) ; inactifs | aucun |
| `/dev/shm/cfC-rev-15254`, `/dev/shm/vg-head` | `4a291a08` | arbres de relecture (note cf-C ; tête sans changement) | aucun |
| `…/scratchpad/audit/wt-q` | `d848508a` (2026-10-14) | audit `coord-p6-sheetjs`, inactif : `access/index.ts`, `modules/types.ts`, `api/dispatcher.ts`, `core/contracts/bridge.ts`… | aucune tranche prête ; à revérifier avant FIP-a, T1g-n, ACC-2 (`types.ts`, `access/index.ts`) |

- **Aucune branche ni aucun arbre** ne contient `designatedOn`, `designationFieldsOf`, `assertCitableSource`,
  `assertProducedByRemovable`, `RESERVED_LINK_KINDS`, `reservedLinkKind`, `myDesignatedItems`, `meeting_access_mode`,
  `setDesignatedAccess`, `partialWriteRefused`, `resolvesToMeeting`, `managedDocuments`, `guestRelation`, `proposalFor`,
  `producedFor`, `partialView` [V : `git grep` de `src/` et `tests/` dans les 157 références, `grep -r` des arbres, 21 h 12].
- **Fichiers d'E2 et d'ACC-1a dans les branches non intégrées** [V : `git log HEAD..<réf> -- <fichiers>`] : seules `coord-csvtail`,
  `coord-k17` et `mc22-essai` portent un commit touchant `core/proposals.ts` (fusion « Essai MC20 : R », 2026-10-01) ; `git cherry
  HEAD <réf>` n'y trouve aucun commit absent de la tête (déjà relevé par le registre, l. 488-489). Aucune ne touche
  `core/handlers.ts`, `designation.ts` ni les essais prévus.
- **`fuites-historique-listes` intégré** (`e7c7ed4d`) : `access/service.ts` est libre de ce chantier. Ses restes inscrits
  (registre l. 445-449) ne recouvrent aucune tranche de la fiche.
- **Registre à `fcb702ee`** : uc08-T0, uc08-T1e et uc08-T8 closes (l. 458-468) ; la seconde vague (l. 470-492) lance CF0 et CF-E1b et
  tient **`ap-T0` en attente « après `uc08-E2` si elle est lancée ; jamais en même temps que `sd-T1c`, `uc08-ACC-1` ou `cf-CF0` »**
  (l. 491-492). Cette ligne nomme encore ACC-1 (coupée en ACC-1a et ACC-1b depuis la v13) et lie `ap-T0` à E2, qui ne touche plus
  `providers/service.ts` : correction à inscrire au moment A (§3.2, C-3). `sync-fichiers-hors-portee` et `acces-resume-projet` ne
  portent toujours aucune mention « intégré » ; `fuites-reunion-reponses` et `fuites-invite-produits` n'y sont pas (C-4, C-6).
- **Autres fiches** (copies de `patches20`) — **tranches déclarées prêtes** et fichiers partagés avec cette fiche [V : lecture de
  leurs §3.3, §4.1 et §3.5] :
  - `sync-documents` v12 (non approuvée, relecture en cours) : **T1c** : `src/core/access/catalog.ts`, `tests/unit/access.test.ts`
    (et `sync/**`, `contracts/api/sync.ts`), plus, à l'intégration, l'entrée de sa migration dans `tests/unit/migrations-frozen.test.ts`
    (sa fiche, §3.3, ligne T1c) ; **T3a** : `src/backend/modules/access/service.ts` (`accountWritesInProject`),
    `sync-server/authority.ts`, `sync/contents.ts` (série « FHL → T3a → T4 ») ; **T2c** (`documents/**`) : aucun fichier commun ;
  - `assistants-projet-admin` v8 (approuvée) : **T0** (en attente au registre) : `providers/service.ts`, `src/core/access/catalog.ts`
    (bloc `providers`), `tests/unit/migrations-frozen.test.ts` ; `AssistantsTab.tsx` est tenu par ses T4 puis T5 (sa fiche, l. 1061) ;
  - `connecteurs-familles` v12 (approuvée) : **CF0**, **CF-E1b** (en cours) : aucun fichier commun, hors l'entrée de CF0 dans
    `migrations-frozen.test.ts`.
  L'ordre entre fiches retenu pour chaque fichier commun est au §3.1 et au §3.2.

### 1.7 Constats de la zone sync

CS-1 (réalignement à chaque synchronisation) corrigé par `41a6bc9a` ; CS-2 (sauvegardes effacées) corrigé par `90850a5c` ; M1-e
corrigé par T1e (`53108180`). Règle gardée : **aucune tranche ne change `reach` (`entire`)**, seule entrée de la portée servie
(`entireProjectsNow`, `sync/service.ts` l. 2351-2368) ; l'essai `acces-vue-partielle-sync` de T1a et la ligne H9 le gardent.

### 1.8 Constat E1 : écriture sans lecture (à la coordination, C-11)

Wil écrit les actions sans les lire : `items.update` lui rend l'élément entier [V : C2-WIL] ; `proposals.create` d'une
modification lui rend titre visé et valeurs ; `meetings.acceptProposal` rend à Max l'action créée, qu'il ne lit pas [V : RO2].
Aucun texte ne dit ce que reçoit un tel compte. Hors des tranches de cette fiche ; la ligne C6c de la matrice relève le cas.

### 1.9 Constat E2 : rattachement à une réunion sans droit sur elle — **défaut de sécurité en lecture** (requalifié)

- **Trois chemins** créent un lien `produced_by` d'un élément vers une réunion sans que l'auteur ait de droit sur cette réunion :
  1. **`proposals.create` puis acceptation** : la source (`sourceId`) n'est contrôlée que par son projet
     (`core/proposals.ts` l. 140-143), quel que soit `sourceKind` (chaîne libre, `api/core.ts` l. 49) ; à l'acceptation d'une
     création, `accept()` crée le lien `produced_by` vers `sourceId` (l. 360). [V : RO2 (Tia, `sourceKind: 'meeting'` et
     `'bidon'`, acceptés) ; rev11c (création proposée par Tia, `sourceKind: 'bidon'`, `sourceId` = Copil, acceptée par
     l'administrateur ; l'élément figure dans `produced` de Copil ; **Gil, invité sans aucun rôle, le lit par `items.get`**)] ;
  2. **`providers.run` puis acceptation** : `sourceItemId` libre, contrôlé par son seul projet (`providers/service.ts`
     l. 670-673), devient `sourceId` des propositions de l'assistant quand l'appel n'est pas différé (l. 878) — appel direct de
     l'onglet des assistants ; l'extraction en équipe est différée (brouillons, l. 825-847) et la publication pose
     `sourceId: null` (`recordings/shares.ts` l. 913) [V : code] ;
  3. **`links.create` de genre `produced_by`** : aucun genre réservé (`core/links.ts` l. 122-161 ; `api/core.ts` l. 246) ; le
     contrôle porte sur le projet (`catalog.ts` l. 191) ; **aucune acceptation n'est nécessaire, ni la lecture de l'objet relié**
     [V : **rev12**, Lia : lien accepté alors que `items.get(S)` lui est refusé ; Gil, invité sans rôle, lit S après le lien].
- **Effet en lecture** : `guestsOf` nomme les invités de la réunion pour tout objet qui a un lien `produced_by` vers elle
  (`meetings/guests.ts` l. 28) ; `guestReadGranted` leur accorde `items.get` et les lectures de document (`reach.ts` l. 114-146) ;
  l'élément entre dans `produced[]` du détail (`meetings/service.ts` l. 454-457) et dans le document de l'invité, que le point ne
  filtre que pour la portée `partial` (`authority.ts` l. 1851). Un tiers qui peut proposer, lancer l'assistant ou créer un lien
  sur le projet **ouvre donc la lecture d'un élément à tous les invités d'une réunion**, y compris un élément qu'il ne lit pas
  lui-même (le lien ne demande pas la lecture de `fromId` hors opération de service, `core/links.ts` l. 128 et l. 140).
- **Effet en écriture** (M3) : une proposition de source « réunion » rattachée par un tiers apparaît dans le détail et le compte
  rendu préparé de la réunion (`meetings/service.ts` l. 428, l. 1179) ; Rémi la voit [V : rev11].
- **Effet sur les décisions et tranches** : FIP-a, Q-DOC et 10A supposent que `produced_by` désigne ce que la réunion a produit.
  Après FIP-a, un élément rattaché par E2 reste lisible par les invités de portée `guest`, `none` ou `entire` ; après FIP-b
  (Q-DOC (a)), **un document rattaché par E2 serait servi aussi au point aux invités partiels** : FIP-b passe après E2 (§3).
  M1-g et M7 en sont élargis tant qu'E2 est ouvert.
- **Effet sur les réponses de la réunion, si FRR rendait tout `produced[]`** (majeur 1 de la relecture de la v12) : le chemin 3
  deviendrait un **oracle de titres** — Lia lirait par `meetings.get` le titre de tout objet qu'elle relie, sans le lire. Aujourd'hui
  `filterMeetingDetail` retire l'entrée (`access/service.ts` l. 1777) [V : rev12, `REV12-LIA-MEETING {"produced":[]}`]. FRR ne
  rend donc l'entrée réduite que pour un objet **créé par une proposition de création listée dans la réunion** (§2.3, i1).
- **Retrait d'un lien** : `links.delete` (`catalog.ts` l. 192, cible `entity()`) est décidé sur **le lien lui-même**, résolu sans
  type (`targets.ts` l. 154-157) : il est ouvert à tout compte qui a « Supprimer un lien » sur le projet ou l'espace, **quelle que
  soit la réunion**, et fermé à tout compte dont la permission est limitée à des types (une portée de type ne couvre jamais un
  lien, `decision.ts` l. 58-59) [V : rev13, v14 : Lia acceptée, Rémi refusé]. Un tiers qui a les liens sur le projet sans écrire
  la réunion (Lia) peut donc retirer à la réunion un objet produit, et aux invités leur accès ; **un rédacteur de la réunion de
  portée de type (Rémi) ne le peut pas**, avant comme après E2. E2 **resserre** : elle exige en plus le droit de proposer depuis
  cette réunion ; elle n'ouvre `links.delete` à personne (règle 2, §3).
- **Remède** (C-18 révisé, §4.3) : contrôler la source et le lien eux-mêmes, jamais `sourceKind` — tranche **E2** (§3).
- **Hors de ce que ferme E2** [V : code] : une proposition de création **déjà en attente** avec une `sourceId` posée avant E2 (ou
  reçue d'un point ancien) crée encore le lien à son acceptation (`core/proposals.ts` l. 360, inchangé) ; les liens déjà créés
  restent (R-14 par analogie). Limite écrite (§2.8) et case relevée dans l'essai d'E2.
- **Fait voisin, gardé tel quel** [V : rev11, Gus] : pour une **création**, l'écriture de service est décidée sur
  `objectId = sourceId` (`core/proposals.ts` l. 203) ; Gus, qui n'écrit que la réunion (portée objet), y passe pour une
  proposition d'action de l'assistant alors que son `proposals.create` direct est refusé. Ce fait touche Q-RO-IA (§4.4) ; E2 ne
  le change pas.

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point** : un projet figure dans la liste d'un lecteur partiel si et seulement si le point lui
  en enverrait une copie (portée `partial`, ou désignation ouverte, ACC-2, ACC-5), avec au moins un élément lisible.
- **Aucune capacité existante ne change de sens** hors des cellules listées par chaque tranche (`acces-sens-inchange`).
- **Tout lecteur de l'aperçu est recensé** ; une tranche qui change une décision de l'aperçu essaie chaque lecteur touché.
- **Une même information suit une même règle sur chaque canal** (§2.3), appliquée par une seule fonction.
- **Inventaire fermé** (G1, §1.3.1).
- **Une exception ne se décide jamais sur une donnée libre du client** (`sourceKind`, `sourceId`, `sourceItemId`) : seulement sur
  la cible résolue de l'appel, la méthode de premier niveau de l'opération, ou une décision « à blanc » du noyau sur l'objet
  désigné. Un paramètre libre peut seulement **resserrer** (refuser), jamais ouvrir.
- **Le point fait foi au rejeu reçu** (MC34-M-3, `sync/service.ts` l. 2948-2950 : « les modules n'y refont pas les contrôles de
  l'état local ») : un contrôle ajouté par une tranche dans un module (E2, ACC-1b) est fait **à l'origine et au point**, jamais au
  rejeu d'une opération reçue (`callInfo().replayed && replaySource === 'received'`), sur le modèle de `checkedHere`
  (`recordings/shares.ts` l. 393-396). Un contrôle placé dans `check()` suit déjà cette règle (`receivedReplayCovers`, l. 735) ;
  une décision à blanc d'une **règle d'écriture** par `checkServiceWrite` ne la suit pas d'elle-même (`authorizeServiceWrite` ne
  saute que la décision d'une règle de lecture, `access/service.ts` l. 610-614) : la tranche saute le contrôle elle-même.
- **Permissions dérivées dans `check()`**, jamais dans un rôle. « Invité » : lecture, sans contourner la règle de masquage pour
  les décisions et actions produites (10A), **sauf les documents produits** (D-SD-8, Q-DOC (a)). « Désigné » (ACC-2) : peut
  ouvrir l'action et ses documents liés selon le mode, même cachés par une règle (D-UC08-ACC, Q-COPY (a)) ; jamais création ni
  suppression.
- **Un seul « lit ? » par compte** : `readsItem` (ACC-2), branché dans `check()`, `itemReader`, `readableItemsOf` et l'aperçu ;
  `accountReadsItem` (point) y est branché par ACC-5 seule.
- **L'aperçu dit ce que fait la garde, par la même fonction.** **Le noyau filtre, l'écran annonce** (R-51). **Rien en mode
  individuel.**

### 2.2 Lectures ouvertes, par tranche

| Lecture | Tranche | Après la tranche | Raison |
|---|---|---|---|
| `projects.list` | T1a | accordée à tout compte actif qui détient une lecture ; filtrée, marquée `visibility` | REP-2200 point 1 ; C-2 |
| `projects.partialView` (nouvelle) | T1a | accordée pour un projet de la liste | remplace REP-2200 point 2 |
| `projects.list`, `projects.partialView` pour une personne désignée | ACC-2 | projet listé, réduit aux actions désignées ouvertes ; `reach` inchangé | M8 ; CS-1 |
| `access.myDesignatedItems` (nouvelle, « toujours permise ») | ACC-2 | **toutes** les actions où le compte est désigné : référence, titre, mode, ouverte ou non ; projet nommé s'il est listé | Q-VIS (a) |
| même liste sur un poste à copie | ACC-9 | lecture à la demande servie par le point (comme `sync.remoteHistory`) | Q-VIS (a) sur tout poste |
| `history.list({ projectId })` et son aperçu | T1c | accordés pour un projet de la liste ; filtre de FHL (intégré) | M1-f fermé |
| `history.list()` (espace) | aucune | inchangée | — |

Lectures inchangées pour le lecteur partiel : `projects.get`, `items.list`, `projects.columnValues`, `phases.overview`,
`proposals.list`, `links.list`, `meetings.list`, onglets de modules, `documents.exportView`, `portfolio.*`.

### 2.3 Contenus d'une réunion : une règle par information, sur chaque canal

> **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément** [D D-UC08-7 (1), D-UC08-8 ; P pour la traduction]. Le
> texte consigné par la réunion est rendu tel quel. Ce qui vient de l'élément lui-même (champs, état actuel, révision, « périmée »,
> valeurs avant) est retiré tant que le compte ne lit pas l'élément ; les champs proposés pour un élément illisible aussi (i2, i6).
> Identifiant et référence d'un élément dont le titre est rendu le sont aussi (ils servent à demander l'accès) ; l'ouverture est
> refusée par `items.get`.

| Information | Compte qui ne lit pas l'élément | Réponses de la réunion | Historique (FHL, intégré) | Copie du lecteur | Document de l'invité | Responsable |
|---|---|---|---|---|---|---|
| i1. Élément créé par la réunion — **seulement l'objet créé par l'acceptation d'une proposition de création listée dans `proposals[]` du détail** (`proposal.kind === 'create'`, `resultItemId` = l'objet) | titre consigné (événement `created`) et référence rendus ; champs et état retirés ; **tout autre objet de `produced[]` illisible (lien posé par `links.create`, proposition d'une autre source) reste retiré**, comme à la tête | `produced[]`, `resultItem` : **entrée réduite de forme `Item`** (modèle `itemFromCopy`, `core/items.ts` l. 76) ; aujourd'hui retirée : à ajuster ; `resultItem` d'une modification ou d'une transition : `null`, comme à la tête | `proposal_accepted` rendu ; cibles d'alerte illisibles retirées (`reduceAcceptedProposal`, l. 1997-2005) | non copié | décisions et actions : 10A ; **documents produits : rendus (Q-DOC (a))** | FRR ; FIP-a, FIP-b |
| i2. Création acceptée | titre proposé rendu ; `payload.fields` vide ; `resultItemId` rendu | `proposals[].proposal` | rendu | non copié | non remise | FRR (`proposalFor`) |
| i3. Création en attente ou rejetée | rendue en entier | rendue | rendu | non copié | non remise | — |
| i4. Élément voisin d'une alerte | retiré | retiré (`filterAlerts`) | retiré (FHL) | — | — | intégré |
| i5. Élément repris à l'ordre du jour | titre du point, `itemId`, notes rendus ; non ouvrable | aucun filtre | rendu (`OBJECT_CONTENT_EVENTS`, l. 235-238) | — | neutre (Q-3) | — |
| i6. Élément visé par une modification ou une transition | titre de la proposition rendu ; `expected`, `payload.fields`, `toState`, `baseRev` à `null`, `stale` à `false` ; `targetItemId`, `resultItemId` rendus | `proposals[].proposal` | — | — | — | FRR (`proposalFor`) |
| i7. Compte rendu | tel quel [D] | tel quel | rendu | — | tel quel (10A) | — |
| i8. Valeur de la fiche citée par un écart de document | retirée | — | `divergence_applied` réduit (FHL, l. 1977-1984) | — | — | intégré |

**Désigné sur l'élément** : si le mode ouvre la lecture (ACC-2), toutes les lignes rendent l'élément inchangé ; en mode
« demande », la ligne s'applique telle quelle et « Mon travail » nomme l'action (Q-VIS (a)).

**Une seule fonction par information** (`src/backend/modules/access/citations.ts`, pures) : `proposalFor` (i2, i6 ; pas pour la
réponse de `proposals.create`, qui est E1) ; `producedFor` (i1) ; `agendaPointFor` (i5, invité seulement). **Source du titre
consigné** [P, C-15] : l'événement `created` de l'élément (`core/items.ts` l. 234-241), immuable (déclencheurs `events_no_update`,
`events_no_delete`, `core/migrations.ts` l. 149-152), lu par lot (index `events_entity`, l. 146) dans `access/service.ts`. Aucun
changement de `meetings/service.ts`, aucun contrat, aucune migration.

**Règles d'application** : un compte qui lit l'élément, ou tout le projet, ou qui y est désigné avec un mode ouvert, reçoit la
réponse inchangée (`toEqual`) ; aucune forme de réponse ne change ; les événements sont réduits à la lecture.

**Pourquoi i1 est restreint** (majeur 1 de la relecture de la v12) : un lien `produced_by` peut être posé par un tiers qui ne lit
pas l'objet (§1.9, chemin 3, rev12). Rendre le titre de tout objet de `produced[]` ferait de `meetings.get` un oracle de titres,
avant E2 et, pour les liens déjà forgés, après E2. Le critère retenu se lit dans la réponse elle-même (`access` ne lit pas les tables
`meeting_*`, `CONTRACTS.md` l. 117-119) : l'objet doit être le `resultItemId` d'une proposition de **création** que la réunion liste
(`meetingProposals`, `meetings/service.ts` l. 427-444 : source « réunion » de cette réunion). Le titre de cette proposition est
déjà rendu (d3, i2) ; FRR y ajoute le titre retenu à l'acceptation et la référence. Une proposition de source « réunion »
rattachée par un tiers **avant E2** reste listée (§2.8) : son titre l'était déjà ; l'objet créé n'apporte que le titre retenu par
la personne qui l'a acceptée.

### 2.4 Contrats et fichiers partagés, avec leur responsable

| Contrat ou fichier | Responsable (C-3) | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/core.ts`, `entities.ts` | Coordination | T1a | additif : `projects.partialView`, `ProjectVisibility`, `ProjectPartialView` |
| `src/core/contracts/api/core.ts` (**comportement** de `links.create`, `links.delete`, `proposals.create`) | Coordination | **E2** | aucun changement de schéma ; le genre `produced_by` est refusé à la création par l'API (`VALIDATION`) ; son retrait par l'API exige, en plus de « Supprimer un lien », « Créer une proposition depuis une réunion » sur la réunion visée ; la source d'une proposition est décidée à blanc : entrée au journal `CONTRACTS.md` §8 par la coordination à l'intégration |
| `src/core/contracts/api/meetings.ts` | COORD [H] | **ACC-1b**, T1g-n | ACC-1b : `meetings.setDesignatedAccess`, `meetings.setDesignatedAccessDefault`, `designatedAccessMode` du détail (additif) ; T1g-n : `listGuestViews`, `guestView` |
| `src/core/contracts/api/access.ts` | module `access` | T1g-n, ACC-2, T2a, ACC-3 | `derived`, `myDesignatedItems`, `myItemRights`, `myTypeRights`, demandes d'accès |
| `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts` | K repris par COORD | **ACC-9** | lecture à la demande des actions désignées (additif, comme `sync.remoteHistory`) |
| `src/core/access/catalog.ts` | COORD | ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a ; **après `sync-documents` T1c et la T0 des assistants** (prêtes dans leurs fiches) | capacités nouvelles ; plafond `always` (`tests/unit/access.test.ts` l. 108) relevé avec motif par chaque tranche qui en ajoute |
| `src/core/access/designation.ts` (nouveau) | COORD | **ACC-1a** | fonctions pures `designationFieldsOf(method)` (champs qui désignent, par type, selon la méthode du projet) et `designatedOn(item, accountName, method)` (Q-DES (b)) ; non exportées par `src/core/access/index.ts` (import direct) |
| `src/backend/modules/types.ts` | COORD | FIP-a, T1g-n, ACC-2 | ports additifs : `guestRelation`, `managedDocuments`, `meetingsOfGuest`, `designatedAccessModeFor` |
| `src/backend/sync-server/authority.ts` | K repris par COORD | ACC-5, FIP-b, ACC-9 | fonctions du point ; en série avec `sync-documents` T4 et T5 |
| Migrations | — | ACC-1b (`meetings/migrations.ts`, `meetings.0004_designated_access` : mode par réunion, défaut d'équipe), ACC-3 (`access/migrations.ts` : demandes) | tables répliquées (C-13) ; **chaque migration figée à son intégration** dans `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, l. 126 ; règle 11, l. 6-7), une entrée par intégration, dans l'ordre d'intégration (avec `sync-documents` T1c et ses suites, la T0 des assistants et CF0, qui y ajoutent la leur) |

### 2.5 Compatibilité avec les postes et les points anciens

- Écrans (T1b, T1g-e, T2b, T2c, T3, ACC-4) : aucun effet de version.
- T1a, T1c : lectures ; le point sert les mêmes copies ; `reach` inchangé.
- `fuites-reunion-reponses` : réponses filtrées sur le poste qui les sert. FIP-a : décision locale. **FIP-b** : un point ancien
  garde l'état d'aujourd'hui (documents produits masqués absents de la copie d'un invité partiel).
- **E2** : contrôles **à l'origine et au point** ; **jamais au rejeu d'une opération reçue** (§2.1) : un poste à jour applique
  donc une opération que le point a acceptée, même si son propre état des droits diffère (changement d'administration local non
  encore envoyé, compte retiré) ou si le point est ancien (lien `produced_by` accepté par un point qui ne connaît pas E2) — pas de
  `receivedFailed` ni de réalignement de ce fait. Un point ancien accepte encore les rattachements qu'un poste à jour refuse à
  l'origine ; ces rattachements, et les liens déjà créés, restent (limite, §2.8).
- **ACC-1b** : la vérification « créateur de la réunion ou administrateur » suit la même règle (à l'origine et au point).
- **RO** : décision du noyau dans `check()` et `authorizeServiceWrite` ; au rejeu reçu, `check()` ne refait pas la décision
  (`receivedReplayCovers`, l. 735) ; `authorizeServiceWrite` la refait pour une règle d'écriture : RO y saute sa propre règle au
  rejeu reçu (§2.1). Un point ancien peut accepter des écritures qu'un poste à jour refuse à l'origine (limite dite).
- ACC-1b, ACC-3 : migrations, tables répliquées (C-13). ACC-5 : un point ancien ne sert pas les copies des personnes désignées
  (limite dite). ACC-9 : un point ancien ne répond pas à la lecture à la demande (message « liste disponible avec un point à jour »).

### 2.6 Sécurité

- **Non-divulgation, essais sur le contenu, canal par canal** (§3.4), avec les indices (`itemId`, `resultItemId`, `targetItemId`,
  `baseRev`, `expected`, `stale` relu après un changement) et les contenus attendus (un filtre qui retire trop échoue).
- **Existence d'un objet** : `projects.partialView` hors liste : refus au nom neutre « (projet non visible) » ; `access.myItemRights` :
  objet absent ou illisible rendent `{ known: false }` ; **E2** : refus du rattachement au même message pour une source inconnue
  et une source non accessible (aucun oracle).
- **Ordre de la liste** : tri par nom puis identifiant (`access/service.ts` l. 963, `core/handlers.ts` l. 39), gardé.
- **Copies d'un autre compte choisi** : fermé (T1e) ; une écriture sur l'identifiant d'une copie du titulaire rend `NOT_FOUND`.
- **Désignation** : nom libre (I-b) ; lue sur les valeurs enregistrées (I-k). Un compte qui modifie une action peut y écrire un
  nom : en mode automatique, il ouvre l'accès à cette personne (limite dite à l'administrateur, ACC-4).
- **Q-VIS (a)** : `myDesignatedItems` rend référence et titre d'une action que le compte ne lit pas : c'est la décision ; jamais
  champs, état ni documents ; projet masqué s'il n'est pas listé (I-h).
- **Lectures « invité seulement » et « désigné »** : marque `derived`, couverte par aucun sélecteur (un rôle « toutes les
  capacités » ne les ouvre pas).
- **Charge** : décisions par lots (`itemReader`) ; titres de création en une requête par réponse ; désignation évaluée seulement
  pour un compte qui ne lit pas tout le projet [H : à mesurer, 20 projets × 100 éléments].
- **Revue indépendante obligatoire** pour FRR, E2, E2-b, ACC-1a, ACC-1b, FIP-a, FIP-b, T1a, T1c, T1g-n, ACC-2, RO, ACC-5, ACC-9, T2a,
  ACC-3.

### 2.7 Hors ligne, conflits, Windows

- Lectures locales sauf ACC-9 (en ligne seulement, limite dite).
- Droits ou objet changés entre l'affichage et l'enregistrement : le noyau décide à l'écriture ; les écrans relisent sur les avis.
- Conflits : inchangés (`rev`) ; brouillon du compte rendu : fusion existante.
- Windows : aucun code propre ; e2e ajoutés à la recette hébergée (Q-CF-B ne vaut que pour les connecteurs).

### 2.8 Limites de la conception (à écrire dans les guides)

Les guides portent déjà, depuis T8 (`989041f2`), la cellule UC-08 de `docs/guide/etats.md` (l. 16) et de
`docs/guide/03-methodes-studio.md` (l. 9), gardée par `tests/unit/guide-limites-uc08.test.ts`. Chaque tranche qui rend
disponible une partie de cette cellule la **complète** (état, mention de la décision) avec son essai, sans écrire un second
texte : RO (lecture seule, Q-RO), FIP-b (documents produits, Q-DOC, absente de la cellule aujourd'hui), ACC-4 (personnes
désignées). Un responsable à la fois sur ces trois fichiers (C-8).

- **Pas de droits par champ ni de vue réservée à des rôles pour l'instant** [D D-UC08-5, D-UC08-6].
- **Le compte rendu nomme les éléments et leurs titres** (i7), y compris d'éléments que le lecteur ne peut pas ouvrir, au moment de
  sa préparation ; la préparation relit l'état actuel [D R1] : un rédacteur qui ne lit pas un élément repris en reçoit, en
  préparant, le titre et les faits clés actuels, et le brouillon régénéré est remis à tous les lecteurs et invités. Écrite par T8
  (« « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et les faits clés actuels
  d’éléments qu’il ne lit pas »).
- **Lecture seule du lecteur partiel** [D D-UC08-2, Q-PART (a), Q-RO (b)] : imposée par le noyau après RO ; **avant RO**, c'est un
  état de l'écran (la vue partielle n'a aucun composant d'écriture ; le noyau accepte selon les rôles). Les guides disent « conçu,
  non disponible sur le poste qui détient le projet » (T8) ; la ligne STATUS proposée emploie les mêmes mots (§0.7). Les comptes de portée `entire` ou `none` qui ne lisent pas tout gardent leurs rôles (Basile, Pia).
- **Rédacteur partiel** [D Q-RO (b)] : garde les écritures de sa réunion et le rejet ; n'accepte pas. L'extraction par l'assistant :
  selon la réponse à Q-RO-IA (RO n'est pas construite avant).
- **Action désignée d'un compte partiel** : selon la réponse à Q-DES-W (RO n'est pas construite avant).
- **Copie d'une personne désignée** [D Q-COPY (a), Q-ACC-W (a)] : l'action ouverte et ses documents liés sont copiés, même cachés
  par sa règle, **en lecture seule** ; pour modifier, la personne utilise un poste qui détient le projet.
- **Mode « demande »** : décision humaine de l'administrateur ; la personne voit référence et titre dans « Mon travail » (Q-VIS (a)) ;
  sur un poste à copie, en ligne seulement (ACC-9).
- **Documents produits** [D Q-DOC (a)] : remis à tout invité en lecture seule ; avant FIP-b, absents de la copie d'un invité
  partiel dont la règle les masque.
- **Rattachement à une réunion** : jusqu'à E2, tout compte qui peut proposer, lancer l'assistant ou créer un lien sur un projet
  peut ouvrir un élément aux invités d'une réunion (§1.9). **Après E2** :
  - les liens déjà créés restent (aucune purge sans choix explicite, R-14 par analogie) ; ils restent lisibles des invités ; ils ne
    donnent pas de titre aux lecteurs de la réunion qui ne lisent pas l'objet (i1 restreint, FRR) ; **seul un compte qui a à la
    fois « Supprimer un lien » sur le projet ou l'espace et « Créer une proposition depuis une réunion » sur cette réunion peut les
    retirer** (`links.delete`, règle 2 d'E2) — l'administrateur, ou un rédacteur à qui l'on a aussi donné les liens sur le projet ;
    un rédacteur dont les droits sont limités à des types ne le peut pas (la cible d'un lien n'a pas de type, §1.9) ; la liste des
    liens `produced_by` sans proposition de création de la réunion peut être présentée à l'administrateur [O, non chiffré] ;
  - **une proposition de création déjà en attente avec une source posée avant E2** (ou reçue d'un point ancien) crée encore le lien
    à son acceptation (`core/proposals.ts` l. 360 inchangé) : la personne qui accepte voit la source dans la proposition ; aucune
    autre parade dans E2 [P : réversible, voir §4.3 C-18] ;
  - les propositions de source « réunion » rattachées par un tiers avant E2 restent listées dans la réunion (leur titre l'était
    déjà, d3) ;
  - un compte qui n'a pas « Créer une proposition depuis une réunion » sur la réunion source perd le rattachement des propositions
    de l'assistant appelé directement (onglet des assistants, « Réunion source ») : chaque proposition est refusée (avertissement,
    `providers/service.ts` l. 900-906) ; **entre E2 et E2-b, le texte est déjà parti chez le fournisseur** (le contrôle n'a lieu
    qu'à la création des propositions, l. 872-914) et l'indice de l'écran promet encore le rattachement (`AssistantsTab.tsx`
    l. 144) ; **après E2-b**, l'appel est refusé avant tout envoi et l'indice dit la condition ; la personne relance sans source.
- **Document lié** : lien (`links`) entre l'action et un document géré au critère exact de `docContext` (I-g) ; un document qui cite
  l'action sans lien enregistré n'est pas lié.
- **Désignation par nom libre** : deux homonymes sont désignés ensemble ; un nom mal orthographié ne désigne personne.
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel dans l'application assemblée ; `npm run
verify` vert après fusion à blanc ; e2e verts sous Windows hébergé dès qu'une exécution est possible.

### Tranches intégrées

- **T0 : expliquer au lieu de charger sans fin** — **intégrée** (`0489843f`, registre l. 458 et l. 465). Fichiers : `ProjectPage.tsx`,
  `ProjectsPage.tsx`, `my-work/MyWorkPage.tsx`, `meetings/AllMeetingsPage.tsx`, `projects/partial-read-notice.tsx` (nouveau) ; essais
  `tests/unit-web/ux-lecture-limitee.test.ts`, `tests/e2e/uc08-lecture-limitee.spec.ts`, `tests/e2e/uc08-copie-regle.spec.ts`. Effet à
  la tête : `PartialReadNotice` à la place du `<Spinner />` quand la lecture de base s'est abstenue (`ProjectPage.tsx` l. 204).
  Limite gardée : un refus inscrit à l'ouverture de « Projets » pour Carla et Gil (un par minute au plus).
- **T1e : copies partielles réservées au titulaire du jeton (M1-e)** — **intégrée** (`53108180`). Fichiers : `sync/copies.ts`
  (`copiesOfChosenAccount`, l. 55, 60), `tests/integration/copies-titulaire.test.ts` (221 lignes). Effet : un autre compte choisi ne
  lit plus les copies du titulaire ; une écriture de sa part sur l'identifiant d'une copie rend `NOT_FOUND`.
- **T8 : écrire les limites décidées dans les guides** — **intégrée** (`989041f2`, approuvée au quatrième tour ; registre l. 465-468).
  Fichiers : `docs/guide/03-methodes-studio.md` (en-tête de colonne l. 5, ligne UC-08 l. 9), `docs/guide/etats.md` (ligne UC-08,
  l. 16), `tests/unit/guide-limites-uc08.test.ts` (nouveau, 84 lignes). **Contenu à la tête**, dans les mots de la légende des guides
  (`docs/guide/README.md` l. 29 : « Conçu, non disponible ») : limites décidées le 2026-10-18 (D-UC08-2, -5, -6, -7, -8, -ACC) et
  précisées le 2026-10-19 (Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W) ; droits par champ et vue réservée « non prévus pour
  l'instant » ; masquage d'une vue sans type lisible « conçu, non disponible » ; compte rendu en entier, éléments nommés y compris
  ceux que le lecteur ne lit pas, « Préparer le compte rendu » ouvert à tout rédacteur (R1) ; titre visible sans ouverture
  (D-UC08-8) ; lecture seule du lecteur partiel « conçu, non disponible sur le poste qui détient le projet » (D-UC08-2, Q-PART),
  copie partielle déjà en lecture seule (« vérifié sous Linux, e2e `copie-partielle.spec.ts`, vert sur l’application assemblée,
  CH-93 ») ; rédacteur partiel (Q-RO) « conçu, non disponible » ; **accès des personnes désignées « conçu, non disponible »,
  avec Q-DES, Q-VIS, Q-COPY et Q-ACC-W** (la v13 les excluait à tort « au motif de questions ouvertes » : elles sont tranchées le
  19 octobre et la cellule les cite) ; réserves de R-30. L'essai exige ces mentions et **interdit « en construction »** et
  « décidé(s), à construire ». **Hors de la cellule** : Q-DOC (documents produits remis à l'invité, D-SD-8), à ajouter par FIP-b
  quand elle est construite (§2.8).
- **Suites de T8 dans les tranches en file** (aucune ne double la cellule) : RO, FIP-b et ACC-4 modifient la cellule UC-08 des deux
  guides et `tests/unit/guide-limites-uc08.test.ts` quand elles rendent disponible ce qu'elles construisent ; un seul responsable à
  la fois sur ces trois fichiers (C-8).

### E2 : rattachement d'une proposition ou d'un lien à une réunion (sécurité en lecture) — **prête dès le moment A fait (1)**

- **UC.** UC-08 (M1, M3), UC-30 ; R-21, 10A, D-SD-8. Chantier de sécurité, COORD (modules du noyau, C-3).
- **Règle** [P, C-18 révisé] — trois contrôles, faits **par l'API** (gestionnaire ou service appelé par lui), **à l'origine et au
  point, jamais au rejeu d'une opération reçue** (`callInfo().replayed && replaySource === 'received'` : « le point fait foi »,
  MC34-M-3, §2.1). **Chaque contrôle resserre** : il s'ajoute à la décision ordinaire de la méthode (dispatcher), qui reste faite
  d'abord et inchangée ; aucun n'ouvre une capacité que la décision ordinaire refuse.
  1. **Genre `produced_by` réservé au noyau, à la création** : `links.create` appelé par l'API le refuse (`VALIDATION`, « Ce genre
     de lien est posé par l'acceptation d'une proposition de réunion ; il ne se crée pas à la main. ») ; le contrôle est dans le
     gestionnaire (`core/handlers.ts` l. 195), pour que `LinkService.create`, appelé par `accept()` (`core/proposals.ts` l. 360),
     reste inchangé. Les autres genres sont inchangés (`relates_to`, `depends_on` de l'onglet des dépendances,
     `DependenciesTab.tsx` l. 38 ; `meetings.agenda_item` et `decided_in`, posés par le module des réunions, ne servent à aucune
     lecture accordée : seul `produced_by` est lu par `guestsOf`, `meetings/guests.ts` l. 28).
  2. **Retrait d'un lien `produced_by` vers une réunion : il faut aussi pouvoir proposer depuis cette réunion** (réécrite en v14,
     majeur de la relecture de la v13). Condition réelle, dans l'ordre :
     - (a) la **décision ordinaire** de `links.delete`, faite par le dispatcher sur la cible du catalogue (`catalog.ts` l. 192,
       `entity()`), qui se résout **au lien**, sans type (`targets.ts` l. 154-157) : elle n'est accordée qu'à un compte qui a
       « Supprimer un lien » sur le projet ou l'espace, **jamais à une permission limitée à des types** (`decision.ts` l. 58-59)
       [V : rev13, v14 : Rémi refusé, Lia et Rémi-L acceptés]. **E2 ne la change pas** et n'ouvre `links.delete` à personne ;
     - (b) puis, dans le gestionnaire (`core/handlers.ts` l. 196), avant `links.delete(p.id)`, si la ligne du lien existe et que
       son genre est `produced_by` : lecture de `to_id` ; **si `to_id` est un élément dont le type, dans la méthode du projet,
       porte le trait `meeting`**, décision à blanc de `meetings.createProposal` (« Créer une proposition depuis une réunion »,
       `catalog.ts` l. 258) sur `{ projectId, typeKey, objectId: to_id, subject }` pour le compte de l'appel ; refus : `FORBIDDEN`,
       « Retrait refusé : ce lien rattache un élément à la réunion qui l'a produit ; le retirer demande aussi « Créer une
       proposition depuis une réunion » sur cette réunion. » (ni titre ni référence) ;
     - **`to_id` n'est pas une réunion** (élément d'un autre type, cas qui existe après E2 : la règle 3 admet une source lisible
       qui n'est pas une réunion, et `accept()` pose `produced_by` vers elle, l. 360 [V : v14, Tia, source AUTRE]) : **aucune
       décision de plus** ; la décision ordinaire suffit, car un tel lien n'ouvre aucune lecture (`guestsOf` ne trouve d'invités
       que dans `meeting_participants`, rempli pour une réunion seulement, §1.4) ;
     - **`to_id` absent de la table des éléments** : décision à blanc sur la cible non résolue `{ projectId: null, objectId: to_id }`
       (même procédé qu'`addAgendaPoint`, `meetings/service.ts` l. 630-633) : seule une permission sur tout l'espace la passe ;
     - lien introuvable : `NOT_FOUND` du service, comme aujourd'hui (aucun contrôle d'E2 avant).
     Aucun écran ne retire un lien `produced_by` aujourd'hui (seul appel de `links.delete` par un écran : `DependenciesTab.tsx`
     l. 107). **Qui peut retirer un lien forgé, après E2** : un compte qui a **à la fois** « Supprimer un lien » sur le projet ou
     l'espace et « Créer une proposition depuis une réunion » sur la réunion (l'administrateur ; un rédacteur à qui l'on a donné
     aussi les liens sur le projet, comme Rémi-L) ; **pas** un rédacteur de portée de type (Rémi), ni avant ni après E2.
  3. **Source d'une proposition contrôlée par le noyau** : dans `ProposalService.create` (`core/proposals.ts` l. 140-143), quand
     `sourceId` est donné, quel que soit `sourceKind`, par une méthode publique **`assertCitableSource(projectId, sourceId)`** du
     service (réemployée par E2-b), **avant** les refus « introuvable » et « La source doit appartenir au projet. » (sinon ils
     diraient l'existence d'une source illisible) :
     - source trouvée dont le type porte le trait `meeting` : décision à blanc de `meetings.createProposal` sur elle ; autre
       source trouvée : décision à blanc de `items.get` sur elle (permissions dérivées comprises : `authorizeServiceWrite` décide une
       règle de lecture comme `check`, `access/service.ts` l. 604-614) ; source introuvable : décision à blanc de `items.get` sur la
       cible non résolue (comme `addAgendaPoint`) ;
     - **opération de la décision à blanc** (mineur de la relecture) : si l'appel est déjà une opération de service
       (`callInfo().service`, par exemple l'opération `assistant` de `providers.run`, l. 872), **cette opération telle quelle** ;
       sinon, une opération formée pour le compte de l'appel (`actor`), de nature **`'meeting'`, comme `addAgendaPoint`**
       (`meetings/service.ts` l. 623-629, nature l. 624 : conversion forcée hors de `ServiceOperationKind`, `workspace/call-context.ts` l. 17).
       **La nature n'a aucun effet sur la décision** (`decideServiceWrite` ne s'en sert que pour le libellé, `service-writes.ts`
       l. 36 et l. 40) et E2 rend son propre message ; E2 **ne modifie ni `call-context.ts` ni `modules/types.ts`** ; l'ajout d'une
       nature au contrat reste le point ouvert déjà inscrit pour `addAgendaPoint` et les écarts de documents (commentaires
       `meetings/service.ts` l. 614-615, `documents/service.ts` l. 2464) ;
     - refus : **`FORBIDDEN`** (le code que `providers.run` traite comme le refus d'une seule proposition, `providers/service.ts`
       l. 900-906), **un seul message pour une source inconnue et une source non accessible**, sans titre ni référence : « La
       source indiquée n'existe pas ou ce compte ne peut pas y rattacher une proposition. » ; en mode individuel, la décision à blanc
       est toujours accordée (`session.ts` l. 335-337 ; `access/service.ts` l. 599) : comportement inchangé, `NOT_FOUND` compris.
- **Chemins fermés** : chemin 1 (règle 3), chemin 2 (règle 3 : les propositions de l'assistant passent par
  `ProposalService.create`, l. 875-878), chemin 3 (règle 1). La règle 3 de la v12 (contrôle tôt dans `prepare`) reste retirée :
  `prepare` est commun à l'aperçu et à l'envoi (l. 704, l. 708) et n'envoie que `p.text` (l. 679). **L'envoi inutile** d'un appel
  direct avec une réunion source que le compte ne peut pas citer est traité à part, par **E2-b** (en file).
- **Capacités retirées par E2, liste fermée** :
  - `links.create` de genre `produced_by` par l'API, pour tout compte ;
  - `links.delete` d'un lien `produced_by` **vers une réunion**, par un compte qui a « Supprimer un lien » mais pas « Créer une
    proposition depuis une réunion » sur cette réunion (Lia) ;
  - `proposals.create` avec une `sourceId` que le compte ne peut pas citer (réunion qu'il n'écrit pas au sens de
    `meetings.createProposal`, autre élément qu'il ne lit pas) ;
  - `providers.run` **non différé** avec une réunion source que le compte ne peut pas citer : chaque proposition est refusée
    (avertissement ; texte déjà envoyé jusqu'à E2-b) ;
  - en équipe, la réponse `NOT_FOUND` à une source inconnue devient le refus `FORBIDDEN` commun, pour un compte qui ne lit pas tout
    l'espace (aucun oracle d'existence).
  **Inchangés** : la décision ordinaire de `links.delete` (Rémi reste refusé, Lia et l'administrateur restent soumis au catalogue) ;
  `links.delete` d'un lien `produced_by` vers un élément qui n'est pas une réunion ; `providers.preview`,
  `recordings.previewExtraction`, `recordings.extractActions` (en équipe, différée : aucune proposition, `providers/service.ts`
  l. 825-847), `recordingShares.publishProposals` (`sourceId: null`, `recordings/shares.ts` l. 913), `meetings.createProposal` et
  `meetings.acceptProposal` pour qui écrit la réunion, messagerie et extensions (`sourceId: null`, `connectors/mail-service.ts`
  l. 275, `extensions/broker.ts` l. 541), tout le mode individuel.
- **Fichiers** : `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/proposals.ts` ; essais nouveaux
  `tests/integration/acces-rattachement-reunion.test.ts` (poste détenteur) et `tests/integration/acces-rattachement-deux-postes.test.ts`
  (deux postes, point réel). Aucun contrat de schéma ; entrée de comportement au journal `CONTRACTS.md` §8 par la coordination à
  l'intégration. **Ni `providers/service.ts`, ni `catalog.ts`, ni `call-context.ts`, ni `modules/types.ts`.**
- **Essais** (mode équipe) — « rouge » : échoue à la tête ; « garde » : verte à la tête, échoue seulement après une modification
  fautive ; « relevé » : constaté, même résultat avant et après, non compté comme garde. **Chaque garde est écrite avec un compte
  dont la sonde montre qu'il passe la méthode à la tête** (rev13, v14) :
  - Tia (lit et écrit le seul type « action ») : `proposals.create` d'une création et d'une modification d'action avec
    `sourceId` = Copil, `sourceKind: 'meeting'` puis `'bidon'` : acceptés à la tête [V : RO2], **refusés `FORBIDDEN`** après
    (rouge) ; même appel avec `sourceId` = AUTRE (action qu'elle lit) : accepté avant [V : v14] et après (garde) ;
  - chaîne rev11c : création proposée par Tia (`'bidon'`, Copil), acceptée par l'administrateur, puis `items.get` par Gil : accordé
    à la tête [V : rev11c] ; après : la proposition n'existe pas (rouge) ;
  - **chaîne rev12** : Lia (lit le seul type « reunion », groupe `links` en écriture) : `links.create({ fromId: SECRETE-S, toId:
    Copil, kind: 'produced_by' })` accepté à la tête et Gil lit S ensuite [V : rev12] ; après : **`VALIDATION`**, aucun lien, Gil
    toujours refusé sur `items.get(S)` (rouge) ; même appel avec `relates_to` : accepté avant et après (garde) ;
  - **`links.delete` d'un lien `produced_by` vers Copil** (posé par l'acceptation d'une proposition de Copil) :
    - **Lia** (groupe `links` sur l'espace, n'écrit pas Copil) : accepté à la tête [V : rev13], **refusé `FORBIDDEN`** après, message
      de la règle 2 (rouge) ;
    - **Rémi** (type « reunion » en lecture et écriture) : **refusé avant et après** par la décision ordinaire, message du catalogue
      (« Supprimer un lien ») [V : rev13, v14] (relevé : la case échoue si E2 remplace ce refus par le sien, ou si une
      modification ouvre `links.delete` aux portées de type) ;
    - **Rémi-L** (Rémi plus le groupe `links` en écriture sur le projet) : **accepté avant** [V : v14] **et après** (garde) ;
    - administrateur : accepté avant et après (garde ; `meetings-copies.test.ts` l. 449 rejoué) ;
  - **lien `produced_by` vers un élément qui n'est pas une réunion** (AUTRE, posé par l'acceptation de la proposition de Tia de
    source AUTRE [V : v14]) : retiré par Lia avant et après (garde : aucune décision de plus) ; Gil (invité de Copil) ne lit
    l'élément créé ni avant ni après (garde : un tel lien n'ouvre aucune lecture) ;
  - **assistant direct** (fournisseur simulé) : compte **Direct** (lecture du projet, « Envoyer une demande à un assistant », groupe
    `proposals` en écriture sur le projet, aucun droit `meetings`), `providers.run` sans `recordingGuard`, `sourceItemId` = Copil : à
    la tête, propositions créées avec `sourceId` = Copil [V : v14, écriture de service acceptée ; code l. 875-878] ; après : **aucune
    proposition** de source Copil, `refused` = toutes, avertissement « Aucune proposition n'a pu être créée pour ce compte
    (droits). » (l. 914) (rouge) ; même appel sans source : propositions créées avant et après (garde) ;
  - Wil (écrit les actions sans les lire) : rattachement à Copil refusé ; source = une action qu'il ne lit pas : refusée ; **source
    inconnue** (identifiant au format valide, absent) : même code et même message (rouge : `NOT_FOUND` à la tête) ;
  - **proposition rattachée avant E2, acceptée après** : la proposition est écrite dans la base de l'essai par le service (comme si
    elle venait d'un point ancien), puis acceptée par l'administrateur après E2 : lien `produced_by` **créé** (relevé : limite
    écrite, §2.8) ;
  - **gardes**, chacune avec un compte qui appelle la méthode aujourd'hui :
    - **Rémi** : `meetings.createProposal` sur Copil et `proposals.create` d'un élément de type réunion avec `sourceId` = Copil :
      acceptés avant [V : rev13] et après ;
    - **Gus** (portée objet sur Copil) : écriture de service d'une proposition d'action de l'assistant rattachée à Copil acceptée
      avant [V : rev11] et après ;
    - **Obs** (préréglage Observateur) : `providers.preview` et `recordings.previewExtraction` avec la source Copil : même décision
      d'accès avant et après [V : rev12 : le contrôle passe, `NOT_FOUND` sur la connexion] ;
    - **extracteur sans le groupe meetings** : lecture du projet, groupe `recordings`, « Envoyer une demande à un assistant » **et
      « Créer une proposition »** (groupe `proposals`) sur le projet, aucun droit `meetings` : `recordings.extractActions` en
      équipe crée ses brouillons, puis `recordingShares.publishProposals` publie ses propositions, avant et après [V : rev13, Ext2,
      écriture de service de la publication acceptée] ; **sans « Créer une proposition »** (Ext), la publication est refusée avant
      [V : rev13] et après (relevé) ;
    - messagerie et extension (`sourceId: null`) : inchangées ; mode individuel : inchangé (`recordings.test.ts` l. 465 :
      proposition de l'assistant de source = la réunion, rejoué ; e2e `providers-meeting-source.spec.ts` rejoué) ; un message de
      refus ne contient ni le titre ni la référence de la source ;
  - **deux postes, point réel** (`acces-rattachement-deux-postes`) : poste A : Rémi, `meetings.createProposal` sur Copil, accepté au
    point ; poste B : l'administrateur y retire **localement** à Rémi l'écriture de Copil, changement non encore envoyé ; B tire
    l'opération : **appliquée**, `receivedFailed` = 0, aucun `sync.realigned` ; même essai pour un `links.create` de genre
    `produced_by` **rejoué comme reçu** (`source: 'received'`, opération acceptée par un point ancien) et pour un `links.delete` d'un
    lien `produced_by` par Rémi-L dont l'écriture de Copil est retirée localement sur B : appliqués [H : moyen d'injecter
    l'opération reçue fixé au premier pas, par l'appel de rejeu de `sync/service.ts` l. 2951] ; une mutation qui retire le saut au
    rejeu reçu fait échouer ces cases.
- **Pourquoi prête** : aucune question du propriétaire (R-21 : « Refus par défaut pour un accès non accordé » ; le remède ne lit que
  la cible, la ligne du lien et une décision à blanc, jamais `sourceKind`) ; fichiers disjoints d'ACC-1a, des tranches prêtes des
  fiches voisines (aucune ne touche `core/handlers.ts` ni `core/proposals.ts`, §1.6) et des arbres en cours (CF0, CF-E1b) ;
  `sync-documents` T0n (en file) touchera `core/proposals.ts` après elle ; intégrable seule (elle ne fait que resserrer, jamais au
  rejeu reçu ; aucune lecture ouverte ; capacités retirées listées) ; essais rouges à la tête et gardes vérifiées par sonde.
  **Moment A** : C-18 (option retenue), C-3.
- **Terminé quand** : essais verts sur l'assemblage ; `proposals*`, `meetings*`, `providers*`, `recordings*`, `links*`, `sync-*`
  d'intégration et l'e2e `providers-meeting-source` rejoués verts ; revue indépendante faite. **Estimation** : 3,5 à 5,5 h.

### ACC-1a : désignation, fonctions pures (Q-DES (b)) — **prête dès le moment A fait (2)**

- **UC.** UC-08 (D-UC08-ACC, Q-DES (b)). Coupée de l'ACC-1 de la v12 (`catalog.ts` partagé avec deux tranches prêtes des fiches
  voisines).
- **Contenu** : nouveau `src/core/access/designation.ts`, deux fonctions pures, sans état :
  - **`designationFieldsOf(method: MethodDefinition): ReadonlyMap<string, readonly string[]>`** : pour chaque type de la méthode
    **du projet** qui porte le trait `action`, les clés de ses champs de type `person` (`src/core/contracts/method.ts` l. 49)
    [D Q-DES (b)] ; calculée à partir de la méthode (la v13 disait « constante `DESIGNATION_FIELDS` » : faux, l'ensemble dépend de
    la méthode du projet) ;
  - **`designatedOn(item: { typeKey: string; subject: { fields: FieldValues } }, accountName: string, method: MethodDefinition):
    boolean`** : l'argument a **la forme que rend `TargetLookup.item`** (`{ projectId, typeKey, subject }`, `targets.ts` l. 67-69 ;
    `access/service.ts` l. 434-439), dont la fonction ne lit que `typeKey` et `subject.fields` : ACC-2 et RO l'appellent depuis
    `check()` et `authorizeServiceWrite` par `designatedOn(lookup.item(target.objectId), …)`, **jamais avec `target.subject`** (I-k :
    pour une cible `proposal` d'une création ou `newItem`, `subject` porte les valeurs proposées, `targets.ts` l. 171 et
    l. 183-187) ; une cible sans `objectId` n'est jamais désignée (responsabilité de l'appelant, écrite dans le commentaire) ;
  - **comparaison** : celle d'une règle « @moi » après `bindMe`, c'est-à-dire **l'égalité stricte** de `eq`
    (`core/domain/conditions.ts` l. 63-67 : `a === b` ; pour une valeur tableau, `includes`) ; **aucune normalisation** (ni casse,
    ni espaces).
  Aucun appelant à l'intégration : ACC-2 et RO la branchent. Pas d'ajout à `src/core/access/index.ts` (import direct), pour rester
  sur deux fichiers nouveaux.
- **Fichiers** : `src/core/access/designation.ts` (nouveau), `tests/unit/acces-designation.test.ts` (nouveau).
- **Essais** : nom égal (« Tia » / « Tia ») : désigné ; **casse** (« tia » dans le champ, compte « Tia ») : **non désigné** ;
  espace finale (« Tia ») : non désigné ; nom différent ; champ vide ou absent : non désigné ; **second champ `person` d'un type
  action (« intervenant », méthode d'essai) : désigné** ; **champ `decideur` d'une décision (`simple-1.3.0.ts` l. 88) : non
  désigné** ; champ `responsable` du projet (l. 17, hors type) : non désigné ; type sans trait `action` dont un champ `person` porte
  le nom : non désigné ; type absent de la méthode : non désigné ; `designationFieldsOf(simple 1.3.0)` = `{ action: ['responsable'] }`
  exactement ; deux méthodes différentes pour le même élément : résultats différents (la fonction ne fige rien). Rouges à la tête
  (module absent) ; capables d'échouer après sur la casse, le second champ, `decideur` et la dépendance à la méthode.
- **Pourquoi prête** : aucune question (Q-DES décidée ; Q-DES-W ne touche pas la définition) ; deux fichiers nouveaux, touchés par
  aucune autre tranche, prête ou en cours ; intégrable seule (aucun appelant, rien ne change) ; essais rouges à la tête. **Moment
  A** : C-3 (`src/core/access/**`). **Estimation** : 1 à 1,5 h.

### E2-b : refus avant l'envoi d'un appel direct avec une réunion source non citable — en file (après E2 et la T0 des assistants)

- **UC.** UC-08 (M3), UC-40 ; R-21 ; D9 (assistants) pour l'esprit (« un objet n'est envoyé à l'IA que si le compte lit cet objet »).
  Mineur de la relecture de la v13.
- **Constat** [V : code] : un compte qui lit une réunion sans pouvoir y proposer peut la choisir comme « Réunion source » dans
  l'onglet des assistants (la liste propose toute réunion lisible, `AssistantsTab.tsx` l. 61-66, l. 161-168 ; l'indice promet le
  rattachement, l. 144) ; après E2, son texte part chez le fournisseur (`run()`, boucle d'envoi l. 734), puis toutes ses
  propositions sont refusées (l. 872-914) : envoi inutile, qui peut coûter.
- **Comportement** [P] : dans `run()` **seulement** (ni `prepare`, commun à l'aperçu, ni le chemin différé `recordingGuard.defer`,
  l. 825) : après `prepare` (l. 709) et avant la boucle d'envoi (l. 734), si `p.sourceItemId` est donné et que l'appel n'est pas
  différé, `this.s.proposals.assertCitableSource(p.projectId, p.sourceItemId)` (règle 3 d'E2, même décision, même message) ; refus
  `FORBIDDEN` **avant tout envoi**, aucune trace d'envoi (comme un refus de `prepare`) ; jamais au rejeu reçu (même méthode). Écran :
  l'indice dit la condition (« Les actions validées seront reliées à cette réunion si votre compte peut y créer des propositions ;
  sinon rien n'est envoyé. ») ; filtrer la liste demanderait les droits par élément (T2a) : [O], après T2a.
- **Fichiers** : `src/backend/modules/providers/service.ts` (`run()`), `src/renderer/features/providers/AssistantsTab.tsx` (indice,
  l. 144) ; essai nouveau `tests/integration/acces-rattachement-envoi.test.ts`.
- **Essais** (fournisseur simulé qui compte les requêtes reçues) : Direct, source Copil : **une requête reçue après E2 seule, aucune
  après E2-b**, refus `FORBIDDEN` (rouge) ; Direct sans source : requête et propositions (garde) ; un compte qui écrit Copil et a
  l'assistant, source Copil : requête et propositions rattachées (garde) ; Obs, `providers.preview` avec la source Copil : même
  décision (garde : `prepare` inchangé) ; extraction en équipe (différée) : brouillons créés (garde) ; e2e `providers-meeting-source`
  (mode individuel) rejoué vert.
- **Dépendances** : **E2** (méthode `assertCitableSource`) ; `providers/service.ts` **après la T0 des assistants** (approuvée, en
  attente au registre ; elle extrait `RunLedger` de `run()`, assistants v8 §4.1) et dans l'ordre que la coordination fixe avec la T3
  de cette fiche voisine ; `AssistantsTab.tsx` : ordre au moment A avec ses T4 et T5 (assistants v8, l. 1061). Aucune question.
  **Estimation** : 1,5 à 2,5 h.

### `fuites-reunion-reponses` (FRR) : réponses de la réunion selon les décisions du 18 octobre — en file (après `sync-documents` T3a)

- **UC.** UC-08 (M1-d), UC-29. Chantier de sécurité, COORD.
- **Fichiers** : `src/backend/modules/access/service.ts` (`filterMeetingDetail`, l. 1771-1779 : `produced` rendu par l'entrée réduite
  au titre consigné **pour le seul objet créé par une proposition de création listée dans le détail** au lieu d'être retiré ;
  `reduceMeetingProposal`, l. 1791-1793 : `resultItem` réduit pour une création, `null` sinon, proposition réduite par `proposalFor` ;
  `filterMeetingProposal`, l. 1782 ; lecture par lot des titres de création `creationTitles(ids)`) ; nouveau
  `src/backend/modules/access/citations.ts` ; essais nouveaux `tests/integration/acces-canaux-reunion.test.ts` (§3.4) et
  `tests/unit/acces-citations.test.ts` ; `tests/integration/acces-fuites-preparation-divergences.test.ts` adapté là où il exige le
  **retrait** de l'entrée produite (la décision veut le titre). Aucun contrat, aucune migration, `meetings/service.ts` non modifié.
- **Comportement** : lignes i1 (restreinte, §2.3), i2, i3, i6 pour `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`,
  `createProposal` ; ordre du jour (i5) et compte rendu (i7) inchangés ; la réponse de `proposals.create` n'est pas touchée (E1).
  Premier pas : vérifier que l'entrée réduite de forme `Item` passe le schéma de `MeetingDetail` [H].
- **Essais** : les lignes de la matrice (§3.4) dont la colonne « Corrigé par » est FRR, FHL ou vide — A1, A2, A3, A4, A5, A6, B1, B2,
  B3, B4, B6, B7, B8, **B9**, C1 à C6b, C7, C8, C9, D1, E1, E2, F1, F2, G1 — et la ligne C6c en relevé ; **rouges à la tête : B1,
  B7, C1** [V : C2 à `dfacd919` ; code inchangé] ; gardes : les autres, dont **B9** (objet relié par `links.create` : retiré avant
  et après ; la case échoue si FRR rend une entrée sans proposition de création) et **A5, A6, B4, C9, F1** (historique, FHL intégré).
  B9 pose le lien par `links.create` si E2 n'est pas intégrée, sinon par le service du noyau (`LinkService.create`, comme un lien
  forgé avant E2 ou reçu d'un point ancien) : la case garde son sens dans les deux ordres.
- **Dépendances** : **`sync-documents` T3a** (même fichier `access/service.ts`, déclarée prête par sa fiche, avant FRR dans l'ordre
  retenu au §3.2) ; aucune dépendance de contenu à E2 (i1 restreint : FRR n'ouvre aucun titre d'un objet relié par un tiers, avant
  comme après E2).
- **Pourquoi pas prête aujourd'hui** : seul le fichier `access/service.ts`, partagé avec T3a (C-17 : « disjoints de toute autre
  tranche prête »). Elle le devient dès T3a intégrée, ou si la coordination inverse l'ordre (alors T3a attend FRR). Pour le reste :
  aucune question du propriétaire ; intégrable seule (titres décidés, rendus seulement pour l'objet créé par une proposition de la
  réunion) ; essais rouges à la tête. **Moment A** : C-3, C-6, C-15.
- **Terminé quand** : `acces-canaux-reunion` (lignes de FRR) et `acces-citations` verts sur l'assemblage ; `acces-fuites-*`,
  `meetings*`, `access*` rejoués verts ; revue indépendante faite. **Estimation** : 6 à 8,5 h.

### ACC-1b : mode d'accès des personnes désignées — en file (après `sync-documents` T1c et la T0 des assistants, sur `catalog.ts`)

- **UC.** UC-08 (D-UC08-ACC), UC-36.
- **Fichiers** (COORD [H], C-3) :
  - contrat (commit seul) : `src/core/contracts/api/meetings.ts` (`meetings.setDesignatedAccess({ meetingId, mode })`,
    `meetings.setDesignatedAccessDefault({ mode })`, champ `designatedAccessMode` du détail) ;
  - catalogue : `src/core/access/catalog.ts` (`setDesignatedAccess` : écriture, cible `item('meetingId')` ; `setDesignatedAccessDefault` :
    administration ; aucune méthode « toujours permise », `tests/unit/access.test.ts` inchangé) ;
  - module des réunions : `src/backend/modules/meetings/service.ts` (mode choisi à la création et modifiable ; créateur de la réunion
    ou compte qui administre l'espace, décision à blanc, **faite à l'origine et au point, jamais au rejeu reçu**, §2.1 ; événement
    `meetings.access_mode_set` ; fonction de service `modeFor(itemId)` : mode applicable à une action),
    `src/backend/modules/meetings/index.ts` (**tables déclarées répliquées** et leurs `tableScopes`, comme `meeting_agenda`, l. 81
    et l. 89), `src/backend/modules/meetings/migrations.ts` (migration `meetings.0004_…`, après `meetings.0003_attachment_project`,
    l. 111 : mode par réunion ; défaut de l'équipe) ;
  - **`tests/unit/migrations-frozen.test.ts`** : empreinte de la migration ajoutée à `INTEGRATED` (l. 126) à l'intégration (règle 11,
    mineur 1 de la relecture de la v12) ;
  - essai nouveau `tests/integration/acces-mode-designe.test.ts`.
  - **Ni `access/service.ts`, ni `types.ts`** : le port qui rend le mode au module `access` (`designatedAccessModeFor`) est déclaré
    par ACC-2, qui le consomme.
- **Comportement** [D D-UC08-ACC ; P et C-12 pour le détail] : trois modes `request`, `read`, `read_write` ; défaut `request` tant que
  personne n'a choisi ; choix par le créateur ou l'administrateur, journalisé ; mode applicable à une action : celui de la réunion
  qui la cite (ordre du jour, proposition de la réunion qui la vise, ou lien `produced_by`), **le plus fermé** si plusieurs la citent
  (C-12), sinon le défaut d'équipe [H : définition de « cite » fixée au premier pas par lecture des tables de la réunion].
  **Aucune décision de lecture ou d'écriture ne change** : le mode est enregistré, sans effet avant ACC-2.
- **Essais** : le créateur choisit, l'administrateur change, un autre compte est refusé (expliqué, tracé) ; journal ; défaut
  `request` ; action citée par deux réunions (`read` et `request` → `request`) ; action jamais citée (défaut d'équipe) ; mode
  individuel ; **mode et défaut présents dans la base du point après une synchronisation** (point réel) ; **rejeu reçu** : un choix
  accepté au point est appliqué sur un poste où le créateur a perdu localement ses droits (non envoyé), sans `receivedFailed` ; Rémi
  (portée `partial`, créateur) choisit le mode de sa réunion. Rouges à la tête : tous (méthodes absentes) ; capables d'échouer après :
  la règle « le plus fermé », la réplication, le rejeu reçu ; l'essai des migrations figées échoue si la migration change après son
  intégration.
- **Dépendances** : `catalog.ts` après `sync-documents` T1c et la T0 des assistants, dans l'ordre que fixe la coordination (§3.2) ;
  `migrations-frozen.test.ts` : une entrée par intégration (`sync-documents` T1c, T0 des assistants, CF0, ACC-1b, dans l'ordre
  d'intégration), jamais deux tranches en même temps ; **au registre**, la ligne d'attente d'`ap-T0` (l. 491-492) nomme encore
  « `uc08-ACC-1` » : la coordination y inscrit ACC-1a et ACC-1b et l'ordre `catalog.ts` « T1c → ap-T0 → ACC-1b » (ou celui
  qu'elle fixe) au moment A ;
  `meetings/service.ts` et `meetings/index.ts` : avant `sync-documents` T0m (en file) et T1g-n. Aucune question du propriétaire.
  **Moment A** : C-3, C-12, C-13 (réplication, lieu du défaut d'équipe).
- **Terminé quand** : essais verts sur l'assemblage ; `meetings*`, `access*`, `migrations-frozen` rejoués ; revue indépendante faite.
  **Estimation** : 3,5 à 5,5 h.

### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions produites, 10A sur le poste détenteur — en file (après FRR)

- **UC.** UC-30, UC-08 (M1-g).
- **Règle** [D 10A, Q-14, Q-DOC (a) ; P] : la permission dérivée « invité » couvre la réunion, ses pièces jointes et **ses documents
  produits** (inchangé : D-SD-8, Q-DOC (a)) ; pour une **décision ou action produite** (`produced_item`), elle ne s'applique que si la
  portée du compte est autre que `partial` (`guest`, `none`, `entire`, même test que `authority.ts` l. 1851) ; pour la portée
  `partial`, la décision ordinaire décide seule (10A).
- **Qui classe** (`CONTRACTS.md` l. 117-119 : un module ne lit que ses tables) : le module des réunions dit qu'un objet est produit
  (`guestRelation` → `'produced'`) ; le module des documents dit s'il est un document géré (`managedDocuments.isManagedDocument`, critère
  **exact** de `docContext`, I-g) ; `access` combine. Sans le port : `produced_item` (refus par défaut).
- **Fichiers** : `src/backend/modules/types.ts` (`guestRelation`, `ManagedDocumentPorts`, `BackendModule.managedDocuments?`) ;
  nouveau `src/backend/modules/documents/managed.ts` ; `src/backend/modules/documents/index.ts` ; `src/backend/modules/meetings/guests.ts` ;
  `src/backend/modules/access/reach.ts` ; `src/backend/modules/access/service.ts` ; essais `tests/unit/acces-relation-invite.test.ts`,
  `tests/integration/documents-geres.test.ts` (nouveaux), `acces-canaux-reunion` étendu (B5, B5d), essai « invité relié »
  (`acces-fuites-preparation-divergences.test.ts` l. 297) adapté (C-10).
- **Essais** : rouges à la tête [V : C1] : Bea et Cara, `items.get` de la décision produite : refusé après ; Gil (`guest`) et un invité
  `entire` : accordés. Classement : type `document` sans ligne → vrai ; ligne et type porteur du trait → vrai ; **ligne dont le type n'existe
  plus dans la méthode → faux** (défaut mineur de la relecture) ; décision → faux ; **égalité avec `docContext`** sur chaque objet de la
  fixture (le port rend vrai si et seulement si `documents.get` ne lève pas « Cet élément n'est pas un document géré. »). Garde B5d :
  `documents.get` d'un document produit par Bea et Cara, poste détenteur : accordé avant et après (Q-DOC (a)).
- **Dépendances** : FRR (même `access/service.ts`) ; en série avec `sync-documents` T2c (prête dans sa fiche, avant FIP-a), T3, T4
  (`documents/index.ts`) et T1d,
  `connecteurs-familles` CF-R, CF5 (`types.ts`). **Estimation** : 3,5 à 5 h.

### FIP-b (`fuites-invite-produits`, partie 2) : documents produits pour un invité partiel, au point (Q-DOC (a)) — en file

- **Règle** [D Q-DOC (a)] : au point, `guestProducedFiltered` (`authority.ts` l. 1843-1853) garde, pour un invité de portée `partial`,
  les éléments qu'il lit **et les documents produits** (classés par le port `managedDocuments`, que le point trouve parmi
  `this.app.modules` [H : premier pas]) ; `guestProducedFor` de T1g-n, s'il est intégré, suit la même règle (essai d'égalité des deux
  postes, ligne E3). Le **fichier** du document produit relève de `sync-documents` T5 (D-SD-2).
- **Fichiers** : `src/backend/sync-server/authority.ts` ; `src/backend/modules/access/service.ts` si T1g-n est intégré ; essais
  `acces-canaux-reunion` (A3d), `meetings-copies` étendu ; **suite de T8** : `docs/guide/etats.md` (l. 16),
  `docs/guide/03-methodes-studio.md` (l. 9), `tests/unit/guide-limites-uc08.test.ts` — la cellule UC-08 reçoit la mention de Q-DOC
  (« l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait ») avec
  l'état atteint, et l'essai l'exige ; un responsable à la fois sur ces fichiers (RO, ACC-4).
- **Essais** : A3d : Bea et Cara, copie, document produit **présent** après (absent à la tête [V : code l. 1851-1852]) ; décisions et
  actions masquées toujours absentes (garde de 10A) ; Gil : inchangé.
- **Dépendances** : FIP-a (port) ; **E2 intégrée** (sinon un document rattaché par un tiers serait servi aux invités partiels :
  défaut élargi ; les liens forgés avant E2 restent, limite du §2.8) ; `authority.ts` en série avec ACC-5, ACC-9 et `sync-documents`
  T3a, T0r, T4, T5 (série de ce fichier dans sa fiche) ; `access/service.ts` (si T1g-n est intégrée) après ACC-5. **Estimation** :
  2 à 3,5 h.

### T1a : lecture distincte de la vue partielle et aperçu exact (noyau) — en file (après FIP-a)

- **UC.** UC-08 (M2), UC-36.
- **Fichiers** : contrats `api/core.ts`, `entities.ts` (commit seul) ; `modules/core/handlers.ts`, `modules/core/projects.ts`
  (`projectProjection()`) ; `catalog.ts` (`projects.partialView`) ; `access/service.ts` (`check`, `effective`, `filterResult`,
  `listsProject`, `partialSummary`) ; nouveau `access/partial-read.ts` ; essais nouveaux `acces-vue-partielle`, `acces-apercu-garde`,
  `acces-sens-inchange` (+ instantané), `acces-vue-partielle-charge`, `acces-vue-partielle-sync` ; adaptés `acces-copies`,
  `acces-resume-projet-partiel`.
- **Comportement** : `listsProject`, `partialSummary` : `readsWithin` remplacé par `reachFor(...) === 'partial'` avec au moins un
  élément lisible ; `projects.list` accordé à tout compte actif qui détient une lecture (C-2) ; `projects.partialView({ id })` ;
  aperçu exact par les fonctions de `check()` ; `history.list({ projectId })` et `meetings.*` inchangés.
- **Essais** : comme en v11 (Tia, Oto, Carla, Lou, Mia, Doc ; Ève, Gil, Wes refusés ; cellules de l'aperçu ; instantané contrôlé par la
  revue, C-8 ; charge ; synchronisation : garde de CS-1). La liste des essais existants qui changent est établie par simulation à la tête
  au premier pas.
- **Dépendances** : T0 et T1e intégrées ; FIP-a (série sur `access/service.ts`) ; E2 (`core/handlers.ts`) ; ACC-1b (`catalog.ts`) ;
  C-1, C-2. **Estimation** : 6 à 9 h.

### T1b : écrans de la vue partielle — en file (après T1a)

- **Fichiers** : `ProjectPage.tsx`, `ProjectsPage.tsx`, `ProjectHistory.tsx`, `my-work/data.ts`, `WorkspaceLayout.tsx`,
  `AllMeetingsPage.tsx` (l. 49), nouveaux `projects/partial-view.tsx`, `projects/project-list-read.ts` ; essais
  `tests/unit-web/ux-vue-partielle.test.ts`, `tests/e2e/uc08-vue-partielle.spec.ts`.
- **Comportement** : page du projet en vue partielle (bandeau « … Lecture seule. », aucun composant d'écriture, note D-UC08-3) — **état de
  l'écran jusqu'à RO** ; « Historique » par `callIfAllowed` (`ProjectHistory.tsx` l. 26 appelle aujourd'hui directement) ; le
  `PartialReadNotice` de T0 reste pour un compte hors liste.
- **Essais** : e2e Tia, Carla, Mia, Doc ; aucun `access_denial` ; un e2e ne prouve ni la protection des contenus de la réunion ni la
  lecture seule du noyau. **Estimation** : 3,5 à 5,5 h.

### T1c : historique du projet dans la vue partielle — en file (après T1b)

- **Fichiers** : `access/service.ts`, `access/partial-read.ts` ; e2e `uc08-vue-partielle-historique` ; essais étendus
  `acces-apercu-garde`, `acces-sens-inchange`, `acces-canaux-reunion` (canal `history.list({ projectId })`).
- **Comportement** : `history.list({ projectId })` accordé pour un projet de la liste, filtré par la règle de FHL (intégrée). **Plus
  aucune attente d'un chantier.** Essais : rouges à la tête (refus) ; mêmes cases que B4 et F1. **Estimation** : 2 à 3,5 h.

### T1g-n, T1g-e : invité sur le poste qui détient le projet — en file (après FIP-a et T1c ; C-5)

- **T1g-n** (noyau) : `meetings.listGuestViews`, `meetings.guestView`, lectures marquées `derived` (C-5 (a1)) ; `guestProducedFor` suit la
  règle du point (10A, documents produits rendus si FIP-b est intégré) ; fichiers : `api/meetings.ts`, `api/access.ts`, `types.ts`
  (`meetingsOfGuest`), `catalog.ts`, `decision.ts`, `reach.ts`, `access/service.ts`, `access/index.ts`, `meetings/service.ts`,
  `meetings/index.ts`, `meetings/guests.ts` ; essais `meetings-invite-poste-detenteur`, `access-derivees` ; égalité du document avec la
  copie de Bea et Cara (ligne E3). **Estimation** : 5,5 à 8 h.
- **T1g-e** (écrans) : `AllMeetingsPage.tsx`, `GuestCopyPanel.tsx` ; e2e Gil, Cara, Ève. **Estimation** : 1,5 à 2,5 h.

### ACC-2 : accès des personnes désignées sur le poste détenteur, et « Mon travail » (noyau) — en file (après ACC-1a, ACC-1b, T1g-n, E2)

- **UC.** UC-08, UC-36 ; D-UC08-ACC, Q-VIS (a).
- **Fichiers** : `types.ts` (port `designatedAccessModeFor`), `meetings/index.ts` et `meetings/guests.ts` ou fichier voisin (fourniture du
  port, à partir de `modeFor` d'ACC-1b), `catalog.ts` (marque `derived: 'designated'` ; `access.myDesignatedItems`, « toujours permise »),
  `decision.ts` (règles `derived` hors sélecteurs), `access/reach.ts` (`designatedGranted()`), `access/service.ts` (`readsItem`, branché dans
  `check()`, `itemReader`, `readableItemsOf`, l'aperçu ; `accountReadsItem` non modifié), `access/partial-read.ts`, `access/index.ts`,
  `api/access.ts` ; essais `acces-designe-lecture`, `access-derivees-designe`.
- **Comportement** : mode `read` : lecture de l'action et de ses documents liés (lien vers un document géré, port `managedDocuments`) ;
  `read_write` : en plus, modification des champs et transitions (I-f) ; `request` : aucune permission dérivée. Les éléments désignés
  ouverts comptent comme lisibles (projet listé, réduit) ; `projectReach` inchangé. **`access.myDesignatedItems({ projectId? })` →
  `[{ itemId, ref, title, typeKey, projectId, projectName, mode, open }]` pour toutes les actions où le compte est désigné**, mode
  `request` compris (`open: false`) [D Q-VIS (a)] ; `projectName` masqué si le projet n'est pas listé (I-h).
- **Essais** : Carla, Tia, Mia, Yves, Gil, Noor, chaque mode ; **Yves, mode `request` : `myDesignatedItems` nomme CIBLE-Y (`open:
  false`), rien d'autre de l'action (champs, état, documents) ; projet masqué** ; mode `read` : `projects.list` rend le projet réduit,
  `reach` inchangé ; Zoé désignée par un second champ `person` : ouverte ; Zoé, poste à copie : copies inchangées après ACC-2 (garde) ;
  `acces-sens-inchange` ; balayage des droits ; **case d'E2 rejouée** : Tia tente de rattacher à Copil (mode `read`) une action où
  Zoé est désignée (`proposals.create` avec `sourceId` = Copil, `links.create` de genre `produced_by`) : refusé, l'action reste
  fermée à Zoé.
- **Dépendances** : ACC-1a (`designatedOn`), ACC-1b (`modeFor`) ; T1g-n (série d'`access/service.ts`) ; **E2** (mineur 5 de la
  relecture de la v12 : le mode applicable passe par « le lien `produced_by` » ou « la proposition de la réunion qui la vise »,
  que l'on peut forger avant E2 avec `sourceKind: 'meeting'` ou `links.create` ; sans E2, un tiers ouvrirait une action à une
  personne désignée en la rattachant à une réunion de mode `read`). **Estimation** : 7 à 11 h.

### RO : lecture seule imposée par le noyau au compte de portée `partial` — **bloquée par Q-RO-IA et Q-DES-W (§4.4)** ; en file après ACC-3

- **UC.** UC-08 (M2), UC-36 ; D-UC08-2, Q-PART (a), Q-RO (b) [D]. Fusion de RO-a et RO-b de la v11, et, en v13, de RO-IA et RO-DES
  de la v12.
- **Pourquoi bloquée** (mineur 4 de la relecture de la v12) : la v12 laissait « comme aujourd'hui », en attendant les réponses,
  l'assistant pour sa réunion et les écritures sur une action désignée. Cet état d'attente est plus ouvert que la lettre des
  décisions (option (b) de Q-RO telle que posée : « Toute autre écriture suit D-UC08-2 » ; D-UC08-2 : « accès selon D-UC08-ACC » ;
  R-21 : refus par défaut). Appliquer la lettre en attendant retirerait, avec le défaut `request`, la modification de leurs propres
  actions à Carla et Tia, que l'une des options rendrait ensuite. **RO n'est donc construite qu'après les deux réponses**, sans état
  d'attente. Elle est placée en fin de série d'`access/service.ts` (§3.2) : aucune tranche de la série ne l'attend, sauf T2a, T2c et
  ACC-4 (écrans des droits annoncés).
- **Prédicat** [D Q-PART (a), I-i] : compte dont `projectReach(...) === 'partial'` sur le projet de la cible.
- **Comportement.** Pour un tel compte, toute capacité de nature `write` ou `admin` dont la cible résolue est ce projet ou un de ses
  objets est **refusée**, expliquée (« Lecture seule : votre compte ne lit qu'une partie de ce projet. ») et tracée, au contrôle d'un appel
  (`check()`) **et** au contrôle des écritures de service (`authorizeServiceWrite`), par **une seule fonction** pure
  (`partialWriteRefused`, `access/partial-read.ts`) ; **jamais au rejeu d'une opération reçue** (§2.1, §2.5), **sauf** :
  1. **une action où le compte est désigné et les documents qui lui sont liés** — désignation lue sur l'élément **enregistré** par
     `designatedOn` (ACC-1a ; I-k : une cible `newItem` n'en est jamais une) ; documents liés au critère de `docContext` (port
     `managedDocuments`) ; **ce qui y est permis suit la réponse à Q-DES-W** : (a) les droits ordinaires du compte (suppression
     comprise) ; (b) ses droits ordinaires sans suppression ni création ; (c) le seul mode d'ACC-2 (`read_write` : champs et
     transitions) ;
  2. les capacités `always` ;
  3. **les écritures de sa réunion** [D Q-RO (b)] : toute écriture dont la cible résolue est une réunion — `resolvesToMeeting(target,
     lookup)` ne lit que la cible (`typeKey` d'abord, puis le type de `objectId` ; entités de la réunion ; `moduleEntity` des
     enregistrements résolues à la réunion ; `newItem` d'un type réunion), **jamais `sourceKind`, `sourceId` ni `sourceItemId`** — y compris
     `meetings.rejectProposal`, `meetings.setDesignatedAccess` et `proposals.reject` d'une proposition dont l'objet visé ou à créer est
     de type réunion, **sauf toute acceptation : `meetings.acceptProposal` et `proposals.accept` sont refusées** quelle que soit la
     cible [D : « ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet »] (mineur 3 de la relecture
     de la v12 : la cible de genre `proposal` de `proposals.accept`, `catalog.ts` l. 202, se résout à l'objet à créer, qui peut être
     de type réunion) ;
  4. **l'assistant pour sa réunion, selon la réponse à Q-RO-IA** : (a) `providers.run` dont `sourceItemId` désigne une réunion sur
     laquelle le compte passe la décision à blanc de `meetings.createProposal`, `recordings.extractActions` (exception 3 par sa cible),
     et `recordingShares.publishProposals` **seulement pour une extraction d'une transcription d'une réunion que le compte écrit**
     (décision à blanc dans `recordings/shares.ts`, table `recording_extractions` du module) ; (b) aucune exception : `providers.run`,
     `recordingShares.publishProposals` et les écritures de service des opérations `kind: 'assistant'` (`providers/service.ts` l. 872 ;
     `recordings/shares.ts` l. 898) sont refusés. Dans les deux options, `providers.run` sans source ou avec une autre source est
     refusé (seul `sourceItemId` resserre) ;
  5. le mode individuel.
- **Effet sur les méthodes prévues par `assistants-projet-admin`** (AC-15 et O-9 de cette fiche) : `providers.ask`,
  `providers.askPropose` et `assistantProposals.publish`, écritures de projet, sont refusées à un compte de portée `partial` (hors
  exception 4, qui ne nomme que les méthodes existantes) : même sens que la règle propre de cette fiche (« exige `projects.get` »),
  seul le message diffère ; RO-c n'existant plus (Q-PART (a)), le cas « lit le projet mais pas tous ses types » d'O-9 ne change pas.
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`), `src/backend/modules/access/partial-read.ts`
  (`partialWriteRefused`, `resolvesToMeeting`), `ACCESS_NOTICES` ; option (a) de Q-RO-IA : aussi `src/backend/modules/recordings/shares.ts` ;
  essais `tests/integration/acces-lecture-seule-noyau.test.ts`, `tests/unit/acces-resout-reunion.test.ts` (nouveaux) ;
  `acces-canaux-reunion` (G1, C7b, C8, C10) ; **suite de T8** : `docs/guide/etats.md` (l. 16), `docs/guide/03-methodes-studio.md`
  (l. 9) et `tests/unit/guide-limites-uc08.test.ts` — dans la cellule UC-08, « lecture seule du lecteur partiel : conçu, non
  disponible sur le poste qui détient le projet » et « un rédacteur de réunion à portée partielle […] (Q-RO) : conçu, non disponible »
  passent à l'état atteint selon la légende (« Intégré, non vérifié de bout en bout » tant que T2c n'a pas son e2e), avec la règle
  retenue pour Q-RO-IA et Q-DES-W ; l'essai change ses attentes en conséquence.
- **Essais** — rouges à la tête [V : W2, RO1, RO2, rev11b] :
  - Tia : `items.update` d'une action non désignée refusé ; **`items.create` d'une action avec `responsable: 'Tia'` refusé** ;
    **`items.update` qui ajoute « Tia » au responsable d'une action non désignée refusé** ; **`proposals.create` d'une création avec
    `responsable: 'Tia'` refusé** (I-k) ; `proposals.create` d'une modification d'une action non désignée : refusé ; même cas par
    écriture de service (`objectId` = la réunion, `typeKey` = `action`) : refusé ; `links.create` refusé ;
  - **Max** : `meetings.acceptProposal` (MAXA) **refusée** après (acceptée à la tête [V : RO2]) ; **`proposals.accept` d'une proposition
    de création d'un élément de type réunion**, par Max à qui l'essai donne « Accepter une proposition » sur le type réunion : accordée à
    la tête [H : déduit de la cible, `catalog.ts` l. 202, non sondé], **refusée** après ; `proposals.reject` de la même : accordée avant
    et après ;
  - **Rexia** : `providers.run` sans source : refusé après (accepté à la tête [V : rev11b]) ; extraction et publication pour Copil :
    acceptées après selon (a), refusées selon (b) (accepté à la tête) ;
  - **Carla, action désignée (« @moi »)** : `items.update` et `items.delete` de son action : selon la réponse à Q-DES-W ((a) : accordés ;
    (b) : modification accordée, suppression refusée ; (c) : refusés en mode `request`, modification accordée en `read_write`) ;
  - **rejeu reçu** : une écriture de Tia acceptée par le point avant que sa portée devienne `partial` est appliquée sur un poste à jour
    (aucun `receivedFailed`) ;
  - unitaire `acces-resout-reunion` : faux pour une cible d'action ou de création d'action quel que soit `sourceKind` ; vrai pour une
    création d'un type réunion et pour chaque règle que G1 classe « réunion » ;
  - **gardes, chacune avec un compte qui appelle la méthode aujourd'hui** : Rémi (écritures du contenu et de l'élément réunion,
    `schedule` avec `typeKey`, `proposals.create` d'un élément de type réunion, `generateMinutes`, `saveMinutesDraft`, `publishMinutes`) ;
    **Max, `meetings.rejectProposal` (MAXR)** acceptée avant et après ; **Basile (`entire`) et Pia (`none`)** : `items.update` d'une
    action et de la réunion acceptés avant et après (essai définitif de Q-PART (a)) ; Noor ; mode individuel ; refus expliqué, une
    ligne au Journal.
- **Dépendances** : **réponses à Q-RO-IA et Q-DES-W** ; ACC-1a (`designatedOn`), FIP-a (port des documents), ACC-2 (mode, pour
  l'option (c) de Q-DES-W) ; série d'`access/service.ts` après ACC-3 ; C-3, C-16. **Estimation** : 8 à 13 h.

### ACC-5 : copies des personnes désignées (point) — en file (après ACC-2)

- **UC.** UC-08, UC-42 ; Q-10 (ii), D-UC08-ACC, Q-COPY (a), Q-ACC-W (a) [D].
- **Comportement** : au point, un projet est candidat si `accountReach` = `partial` **ou** si le compte est désigné, avec un mode qui ouvre,
  sur au moins un élément du projet ; sont servis les éléments lisibles ordinaires et **les actions désignées ouvertes, même cachées par une
  règle du compte** (Q-COPY (a) : plus d'exclusion `hiddenByRule`), avec leurs documents liés ; retirées au tirage suivant quand la
  désignation, le mode ou la citation changent. La copie reste en lecture seule (garde « copie reçue, en lecture seule »,
  `core/handlers.ts` l. 113-121) [D Q-ACC-W (a)]. `reach` et la portée servie inchangés (CS-1).
- **Fichiers** : `access/service.ts` (seule tranche qui modifie `accountReadsItem` : il appelle `readsItem` d'ACC-2 ;
  `copyCandidateProjects(accountId)`), `sync-server/authority.ts` (`partialCopies`, l. 2032-2098) ; effet voulu sur `guestProducedFiltered` :
  un élément produit sur lequel l'invité est désigné est gardé ; essai `tests/integration/acces-copies-designes.test.ts` (point réel) ;
  `acces-copies`, `acces-canaux-reunion` (H6 à H9) étendus.
- **Essais** : Zoé, mode `read` : copies `item:CIBLE` et son document lié ; `items.update` local refusé « copie reçue » ; **Carla désignée sur
  une action que sa règle masque : copiée** (rouge à la tête [V : D1, code l. 2057]) ; `read_write` : écriture locale refusée, écriture sur le
  poste détenteur accordée ; `request` : aucune copie ; retrait : copie retirée ; Yves, mode `read` : copie `project` + CIBLE-Y ; aucun
  `sync.realigned` au second cycle. **Dépendances** : ACC-2 (série d'`access/service.ts`) ; `authority.ts` en série avec FIP-b, ACC-9
  et les tranches de `sync-documents` qui le touchent (T3a, T0r, T4, T5 : ordre au moment A) ; C-13.
  **Estimation** : 5 à 7,5 h.

### ACC-9 : « Mon travail » sur un poste à copie, actions désignées en mode « demande » (Q-VIS (a)) — en file (après ACC-5)

- **Pourquoi** : sur le poste d'une personne désignée sans autre droit (Yves, portée `none`), le point ne sert rien en mode `request`
  (ACC-5) ; « Mon travail » ne peut donc pas nommer l'action sans une lecture servie par le point [V : D1].
- **Conception** [P] : lecture à la demande, « toujours permise », sur le modèle de `sync.remoteHistory` (`catalog.ts` l. 569-573 ; route
  `/v1/history`, `sync-server/server.ts` l. 221) : `sync.remoteDesignatedItems` → `GET /v1/designated`, servi pour le compte du jeton, même
  liste qu'`access.myDesignatedItems` calculée au point ; en ligne seulement. La demande d'accès part par ACC-3 (opération répliquée).
- **Fichiers** : `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/backend/sync-server/server.ts`,
  `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/service.ts`, `src/backend/modules/sync/index.ts`, `catalog.ts`,
  `my-work/data.ts` ; essai `tests/integration/sync-designes-distant.test.ts` (point réel).
- **Essais** : Yves, poste sans copie, mode `request` : la liste rend CIBLE-Y (référence, titre), rien d'autre ; mode `read` : la copie
  d'ACC-5 suffit ; compte non désigné : liste vide ; hors ligne : message. **Estimation** : 3 à 5 h.

### ACC-3 : demande d'accès à l'administrateur — en file (après ACC-2 ; série d'`access/service.ts` après FIP-b)

- **Fichiers** : `api/access.ts` (`requestItemAccess`, `listAccessRequests`, `decideAccessRequest`), `access/service.ts`, `access/index.ts`,
  `access/migrations.ts` (table `access_requests`, répliquée, C-13), `catalog.ts` ; essai `acces-demande`.
- **Comportement** : un compte désigné demande l'accès à l'action et à ses documents liés ; l'administrateur décide (décision humaine) ;
  accorder crée une attribution de portée objet ; demande faite sur un poste, décidée sur un autre. **Estimation** : 5,5 à 8 h.

### T2a, T2b, T2c, T3 : droits annoncés à l'écran (D-UC08-3 (c), D-UC08-6 (A)) — en file

- **T2a** (noyau, après RO) : `access.myItemRights`, `access.myTypeRights`, par la même fonction que `check()` (désignation, lecture seule,
  copie reçue). Tia : `update: false` sur une action non désignée ; sur une action désignée, selon la réponse à Q-DES-W appliquée par
  RO.
  **Estimation** : 3 à 4,5 h.
- **T2b** (écrans, après T2a, T1b) : boutons absents avec note (`ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`). 3 à 5 h.
- **T2c** (après T2b, RO) : Carla modifie son action désignée **en mode `read_write`** (cas commun aux trois options de Q-DES-W) ; Tia :
  boutons absents hors désignation. 1,5 à 2,5 h.
- **T3** (après T2a, T1b) : onglets déduits des types lisibles (`projectNavAdapter.ts`, `ProjectPage.tsx`). 1,5 à 2,5 h.

### ACC-4 : écrans de l'accès des personnes désignées — en file (après ACC-3, ACC-5, ACC-9, T2a, T1g-e)

- **Fichiers** : `MeetingView.tsx` (choix du mode par le créateur), paramètres de l'équipe (défaut), `PreparationPanel.tsx` (titre visible,
  « Demander l'accès » ou « Ouvrir »), `my-work/MyWorkPage.tsx` et `my-work/data.ts` (« Actions où je suis désigné·e », **mode `request`
  compris, avec la demande d'accès**, Q-VIS (a)), `MembersPage.tsx` (demandes) ; e2e `uc08-acces-designe`, unit-web `ux-acces-designe`.
- **Guides : la cellule existante est complétée, jamais doublée** (relecture de la v13) : T8 a déjà écrit, dans la cellule UC-08 de
  `docs/guide/etats.md` (l. 16) et de `docs/guide/03-methodes-studio.md` (l. 9), « accès des personnes désignées : conçu, non
  disponible » avec Q-DES, Q-VIS, Q-COPY et Q-ACC-W. ACC-4 **modifie cette cellule** (état atteint selon la légende, « Vérifié sous
  Linux » avec l'e2e `uc08-acces-designe`) et y ajoute la limite du mode automatique (« un compte qui écrit un nom dans un champ
  « personne » d'une action ouvre, en mode automatique, l'accès à cette personne ») ; la phrase de Q-ACC-W (« elle ne la modifie pas
  depuis une copie partielle mais depuis un poste qui détient le projet ») est gardée ; `tests/unit/guide-limites-uc08.test.ts`
  change ses attentes en conséquence. Un paragraphe d'usage (« Demander l'accès », « Ouvrir ») peut s'ajouter au chapitre des
  réunions ou de « Mon travail », sans répéter les limites de la cellule. Fichiers : ces trois fichiers en plus des écrans.
  **Estimation** : 5 à 7,5 h.

### Tranches supprimées

- T4, T5 (droits et projection par champ) : D-UC08-5 (A). T6 (vue réservée) : D-UC08-6 (A). T7 (préparation limitée) : D-UC08-7 (2).
- **RO-c** : Q-PART (a) (« les autres gardent ce que leur rôle permet »).
- **ACC-6** (Q-DES) fondue dans ACC-1a ; **ACC-7** (Q-VIS) dans ACC-2, ACC-4 et ACC-9 ; **ACC-8** (Q-COPY) dans ACC-5.
- **RO-IA** et **RO-DES** (v12) : fondues dans RO, qui attend les deux réponses (v13).
- **ACC-1** (v12) : coupée en **ACC-1a** et **ACC-1b** (v13).

### 3.1 Fichiers par tranche et chevauchements

Contrôle P-8 de 21 h 12, à `fcb702ee` : aucun fichier de ce tableau n'est modifié par un arbre en cours (CF0 et CF-E1b ne touchent que
des fichiers des connecteurs et des fournisseurs ; l'entrée de CF0 dans `migrations-frozen.test.ts` est ajoutée à l'intégration) ;
`wt-q` (inactif) modifie `access/index.ts` et `modules/types.ts`. Colonne « Autres fiches » : tranches des fiches voisines relues (§1.6) ; **en gras,
celles que leur fiche déclare prêtes** ; l'ordre entre fiches retenu pour le fichier est donné quand une tranche prête le partage.

| Fichier | Tranches de cette fiche (dans l'ordre) | Autres fiches, et ordre retenu |
|---|---|---|
| `access/service.ts` | FRR, FIP-a, T1a, T1c, T1g-n, ACC-2, ACC-5, FIP-b (si T1g-n), ACC-3, RO, T2a | **`sync-documents` T3a** (`accountWritesInProject`) **avant FRR** ; `sync-documents` T4 après (sa série : « FHL → T3a → T4 ») |
| `access/citations.ts` (nouveau) | FRR | — |
| `access/partial-read.ts` (nouveau) | T1a, T1c, ACC-2, RO | — |
| `access/reach.ts` | FIP-a, T1g-n, ACC-2 | — |
| `access/index.ts` | T1g-n, ACC-2, ACC-3 | `wt-q` (inactif) |
| `access/migrations.ts` | ACC-3 | — |
| `core/access/catalog.ts` | ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a | **`sync-documents` T1c** et **T0 des assistants** **avant ACC-1b** (entre elles : ordre de la coordination) ; puis les tranches suivantes de ces fiches et de `connecteurs-familles` (AC-6) au moment A |
| `tests/unit/access.test.ts` (plafond `always`, l. 108) | T1g-n, ACC-2, ACC-9, T2a, ACC-3 (ACC-1b n'y touche pas : aucune méthode « toujours permise ») | **`sync-documents` T1c** avant T1g-n |
| `core/access/decision.ts` | T1g-n, ACC-2 | — |
| `core/access/designation.ts` (nouveau) | **ACC-1a** | — |
| `contracts/api/core.ts`, `entities.ts` | T1a ; E2 (comportement seulement, journal de la coordination) | — |
| `contracts/api/meetings.ts` | ACC-1b, T1g-n | — |
| `contracts/api/access.ts` | T1g-n, ACC-2, T2a, ACC-3 | — |
| `contracts/api/sync.ts`, `core/sync/protocol.ts`, `sync-server/server.ts`, `modules/sync/service.ts`, `modules/sync/index.ts` | ACC-9 | **`sync-documents` T1c** (`sync/service.ts`, `sync/index.ts`, `contracts/api/sync.ts`) et ses suites (T0, T0r…) avant ACC-9 : ordre au moment A |
| `modules/types.ts` | FIP-a, T1g-n, ACC-2 | `sync-documents` T1d, `connecteurs-familles` CF-R, CF5 ; `wt-q` |
| `modules/core/handlers.ts` | **E2**, T1a | — |
| `modules/core/proposals.ts` | **E2** | `sync-documents` T0n après E2 |
| `modules/core/projects.ts` | T1a | — |
| `providers/service.ts` | **E2-b** (`run()` seulement) | **T0 des assistants avant E2-b** ; T3 de cette fiche voisine : ordre au moment A, jamais en même temps |
| `renderer/features/providers/AssistantsTab.tsx` | **E2-b** (indice, l. 144) | T4 puis T5 des assistants (leur fiche, l. 1061) : ordre au moment A, jamais en même temps |
| `recordings/shares.ts` | RO (option (a) de Q-RO-IA) | — |
| `meetings/service.ts`, `meetings/index.ts` | ACC-1b, T1g-n, ACC-2 (`index.ts`) | `sync-documents` T0m : ordre au moment A |
| `meetings/migrations.ts` | ACC-1b | `sync-documents` T0m (`meeting_pending_publications`) : migration suivante, ordre au moment A |
| `tests/unit/migrations-frozen.test.ts` | ACC-1b (empreinte de `meetings.0004_…`), ACC-3 (`access.…`) | **`sync-documents` T1c** (sa migration du dossier de récupération ; puis T0, T0r, T3v, T3e, T2…), **T0 des assistants** (`providers.0003_runs_scope`), **CF0** (barrière de `connectors/migrations.ts`, en cours) : une entrée par intégration, ajoutée par l'intégrateur, dans l'ordre d'intégration, jamais deux tranches en même temps |
| `meetings/guests.ts` | FIP-a, T1g-n, ACC-2 | — |
| `documents/index.ts`, `documents/managed.ts` (nouveau) | FIP-a | **`sync-documents` T2c** (`documents/index.ts`) avant FIP-a ; T3, T4 : ordre au moment A |
| `sync-server/authority.ts` | ACC-5, FIP-b, ACC-9 | **`sync-documents` T3a** avant ACC-5 ; T0r, T3, T4, T5 : ordre au moment A |
| `ProjectPage.tsx` | T1b, T2b, T2c, T3 | — |
| `ProjectsPage.tsx`, `WorkspaceLayout.tsx`, `ProjectHistory.tsx` | T1b | — |
| `my-work/MyWorkPage.tsx`, `my-work/data.ts` | T1b (`data.ts`), ACC-9 (`data.ts`), ACC-4 | — |
| `AllMeetingsPage.tsx` | T1b, T1g-e, ACC-4 (si touché) | — |
| `docs/guide/etats.md`, `03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | T8 (**intégrée**, `989041f2`) ; puis RO, FIP-b, ACC-4 (cellule UC-08 complétée, un responsable à la fois) | — |
| `tests/integration/acces-canaux-reunion.test.ts` | **créé par FRR** ; étendu par FIP-a, T1c, T1g-n, ACC-2, ACC-5, FIP-b, RO (H8b : essai propre d'ACC-9) | un responsable à la fois (C-8) |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | FRR, FIP-a | — |
| `tests/integration/acces-rattachement-reunion.test.ts`, `acces-rattachement-deux-postes.test.ts` (nouveaux) | **E2** | — |
| `tests/integration/acces-rattachement-envoi.test.ts` (nouveau) | E2-b | — |
| `tests/unit/acces-designation.test.ts` (nouveau) | **ACC-1a** | — |
| `tests/integration/acces-mode-designe.test.ts` (nouveau) | ACC-1b | — |

**Disjoints réellement** [V par la table et la lecture des listes des fiches voisines, §1.6] : **E2 et ACC-1a** entre elles, avec les
tranches déclarées prêtes des fiches voisines (`sync-documents` T1c, T2c, T3a ; T0 des assistants ; CF0, CF-E1b) et avec les arbres
en cours (CF0, CF-E1b). E2 ne touche ni `providers/service.ts`, ni `AssistantsTab.tsx`, ni aucun fichier du module `access`, ni
`call-context.ts`, ni `modules/types.ts` ; ACC-1a ne touche que deux fichiers nouveaux. E2-b, qui touche `providers/service.ts`,
n'est **pas** dans la liste des prêtes (en file derrière la T0 des assistants).

### 3.2 Ordre exact

1. **Moment A** (coordination) : C-3 pour E2, ACC-1a (puis FRR, ACC-1b) ; C-6 (inscription de FRR et de `fuites-invite-produits`) ;
   C-12, C-13 (ACC-1b) ; C-15 (FRR) ; C-18 (E2) ; **ordre entre fiches** pour chaque fichier commun (table du §3.1) ; puis, pour les
   tranches en file, C-1, C-2, C-5, C-10, C-16 ; mentions « intégré » du registre (C-4) ; **au registre** : remplacer « `uc08-ACC-1` »
   par ACC-1a et ACC-1b dans la ligne d'attente d'`ap-T0` (l. 491-492), y inscrire l'ordre `catalog.ts` retenu (recommandé :
   `sd-T1c` → `ap-T0` → `uc08-ACC-1b`) et la série de `migrations-frozen.test.ts` (§3.1) ; retirer la condition « après `uc08-E2` »
   d'`ap-T0` (E2 ne touche plus `providers/service.ts`) et inscrire à sa place « `uc08-E2-b` après `ap-T0` ».
2. **Dès le moment A fait, en parallèle** : **E2**, **ACC-1a**.
3. **Questions au propriétaire** (§4.4), en même temps : Q-RO-IA, Q-DES-W.
4. **Entre fiches** [P, recommandation à la coordination, réversible] :
   - `access/service.ts` : `sync-documents` **T3a**, puis **FRR** (T3a ne change qu'une fonction et sa fiche la déclare prête avant ;
     FRR est la première de la longue série de cette fiche ; si la coordination préfère FRR d'abord, T3a l'attend : jamais les deux en
     même temps) ;
   - `catalog.ts` : `sync-documents` **T1c** et la **T0 des assistants** (ordre entre elles : coordination), puis **ACC-1b** ;
   - `migrations-frozen.test.ts` : une entrée par intégration, dans l'ordre d'intégration ;
   - `providers/service.ts` : E2 n'y touche plus ; la recommandation « E2 avant T0 » de la fiche des assistants devient sans objet ;
     **E2-b** y passe **après la T0 des assistants** (et après E2, dont elle emploie la méthode) ; avec la T3 des assistants : ordre
     de la coordination, jamais en même temps ;
   - `AssistantsTab.tsx` : E2-b et les T4, T5 des assistants : ordre de la coordination, jamais en même temps ;
   - guides UC-08 et leur essai (`etats.md`, `03-methodes-studio.md`, `guide-limites-uc08.test.ts`) : RO, FIP-b et ACC-4, dans l'ordre
     de leur intégration, un responsable à la fois.
5. **Série d'`access/service.ts`** (cette fiche) : (T3a) → FRR → FIP-a → T1a → T1c → T1g-n → ACC-2 → ACC-5 → FIP-b (si T1g-n est
   intégrée) → ACC-3 → RO (après les deux réponses) → T2a.
6. **Série de `catalog.ts`** : (T1c, T0 des assistants) → ACC-1b → T1a → T1g-n → ACC-2 → ACC-9 → ACC-3 → T2a.
7. **Série d'`authority.ts`** : (T3a) → ACC-5 → FIP-b (après E2 et FIP-a) → ACC-9 ; les tranches suivantes de `sync-documents` (T0r…)
   s'y insèrent au moment A.
8. **Écrans**, chacun après sa tranche de noyau : T1b (T1a) ; T1g-e (T1g-n, T1b) ; T2b (T2a, T1b) ; T2c (T2b, RO) ; T3 (T2a, T1b) ;
   ACC-4 (ACC-3, ACC-5, ACC-9, T2a, T1g-e).

**Aucune tranche intégrée seule ne rouvre un défaut** [P] :

- E2 : ne fait que resserrer, à l'origine et au point ; jamais au rejeu reçu ; la décision ordinaire de chaque méthode reste faite
  d'abord ; capacités retirées listées, aucune autre (gardes Obs, extracteur avec « Créer une proposition », Rémi, Rémi-L, Gus,
  administrateur, lien vers un élément qui n'est pas une réunion) ; Rémi reste refusé sur `links.delete`, comme à la tête.
  E2-b : refuse plus tôt ce qu'E2 refuse déjà, dans `run()` seulement ; l'aperçu et l'extraction différée sont inchangés.
  ACC-1a : fonctions pures sans appelant.
- FRR : rend des titres décidés, et seulement pour l'objet créé par une proposition de création de la réunion ; un lien forgé n'ouvre
  aucun titre, avant comme après E2 (B9). ACC-1b : enregistre un mode sans effet.
- FIP-a : réduit. **FIP-b : élargit une lecture décidée (Q-DOC (a)) ; placée après E2**, sinon elle porterait au point les documents
  rattachés par un tiers.
- T1a : n'ouvre ni l'historique ni `meetings.*` ; T0 et T1e sont intégrées. T1c : FHL intégré.
- ACC-2 : ouvre selon un mode choisi par un humain (défaut `request`) ; placée après E2, sinon un rattachement forgé ouvrirait une
  action ; rend référence et titre en mode `request` (décision Q-VIS).
- RO : réduit les écritures d'un compte de portée `partial` ; construite après les réponses, sans état d'attente ; ne décide jamais sur
  une donnée libre du client.
- ACC-5, ACC-9 : servent ce qu'ACC-2 ouvre déjà ; T2a et T2c avant RO sont évitées par l'ordre.

### 3.3 Tranches : intégrées, en cours, prêtes, en file, bloquées

Définition (C-17) : **prête** = aucune question ouverte du propriétaire, fichiers disjoints de toute autre tranche prête (**de cette fiche
et des fiches voisines**, relecture de la v12) et de tout code en cours, intégrable seule sans rouvrir un défaut, essais capables
d'échouer ; « **dès le moment A fait** » : il ne lui manque que les choix de coordination nommés dans sa tranche (attribution C-3 comprise).

- **Intégrées** : T0 (`0489843f`), T1e (`53108180`), **T8** (`989041f2`). Chantier extérieur intégré : `fuites-historique-listes`
  (`e7c7ed4d`).
- **En cours** : aucune tranche de cette fiche.
- **Prêtes dès le moment A fait**, dans l'ordre :
  1. **E2** — `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/proposals.ts`,
     `tests/integration/acces-rattachement-reunion.test.ts` (nouveau), `tests/integration/acces-rattachement-deux-postes.test.ts`
     (nouveau) ;
  2. **ACC-1a** — `src/core/access/designation.ts` (nouveau), `tests/unit/acces-designation.test.ts` (nouveau).
- **En file derrière une tranche prête d'une autre fiche** (aucune question ; seul un fichier les retient) :
  - **FRR** — après `sync-documents` T3a (`access/service.ts`) ; fichiers : `src/backend/modules/access/service.ts`,
    `src/backend/modules/access/citations.ts` (nouveau), `tests/integration/acces-canaux-reunion.test.ts` (nouveau),
    `tests/unit/acces-citations.test.ts` (nouveau), `tests/integration/acces-fuites-preparation-divergences.test.ts` ;
  - **ACC-1b** — après `sync-documents` T1c et la T0 des assistants (`catalog.ts`) ; fichiers : `src/core/contracts/api/meetings.ts`,
    `src/core/access/catalog.ts`, `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/index.ts`,
    `src/backend/modules/meetings/migrations.ts`, `tests/unit/migrations-frozen.test.ts` (entrée à l'intégration),
    `tests/integration/acces-mode-designe.test.ts` (nouveau) ;
  - **E2-b** — après E2 (cette fiche) et la T0 des assistants (`providers/service.ts`) ; fichiers :
    `src/backend/modules/providers/service.ts`, `src/renderer/features/providers/AssistantsTab.tsx`,
    `tests/integration/acces-rattachement-envoi.test.ts` (nouveau).
- **En file** (ordre du §3.2) : FIP-a, T1a, T1b, T1c, T1g-n, T1g-e, ACC-2, ACC-5, FIP-b, ACC-9, ACC-3, T2b, T3 ; **T2a, T2c, ACC-4**
  attendent aussi RO.
- **Bloquée** : RO (Q-RO-IA, Q-DES-W).
- **Supprimées** : T4, T5, T6, T7, RO-c, ACC-6, ACC-7, ACC-8, RO-IA, RO-DES ; ACC-1 coupée en ACC-1a et ACC-1b.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

- **Fichiers** : `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts`, créés par FRR ; chaque ligne est
  ajoutée par la tranche de sa colonne « Corrigé par » (FRR pour les gardes) ; un responsable à la fois (C-8).
- **Méthode** : type de réunion « Copil » avec toutes les sections et un point par défaut ; type « Point » (aller-retour de
  `setMeetingType`) ; méthode avec un type porteur du trait `document` [H] ; **assertions par chemin** (`produced[*].title`,
  `proposals[*].resultItem.title`, `proposals[*].proposal.payload`, `agenda[*]`, `minutesDraft`, `minutesVersions`).
- **Chaînes PRÉSENTES** pour Mia et Rémi (titres consignés) : AGENDA, AUTRE, CIBLE, PRODUITE, DECISION (titre proposé), MODIFIEE (titre
  retenu, événement `created`), MAJ, ATTENTE, REJ, DEFAUT, TRANS, DOCP (document produit, type porteur du trait `document`, sans ligne
  `document_details`). **ABSENTES** hors compte rendu : CHAMP, NOUVEAU, VOISINE, APRES, ACTUEL, VALFICHE, **SECRETE-S** (action reliée par Lia, partout). **Indices absents** : `expected`,
  `baseRev` non nul, `stale` vrai, `toState`, `fields` non vides, `targetId`/`targetRef` d'alertes illisibles dans l'historique.
- **Comptes** : Mia (lit le type « réunion »), Rémi (le lit et l'écrit), Max (comme Rémi, plus le groupe `meetings` en écriture sur le
  projet), Rexia (comme Rémi, plus `providers` et `proposals` en écriture sur le projet), Bea (invitée, lit les actions), Cara (invitée,
  « @moi »), Gil (invité sans droit), Noor (lit tout), Zoé (désignée sur CIBLE par « Responsable » ; lit les réunions), Yves (désigné sur
  CIBLE-Y, aucun rôle), Zed (désigné sur CIBLE-Z par un second champ `person` « Intervenant » d'une méthode qui le déclare), Wil (écrit les
  actions sans les lire), Carla (« @moi », désignée), **Lia** (lit le seul type « réunion », groupe `links` en écriture sur le
  projet, comme dans rev12), administrateur, mode individuel.

**Séquence** (ordre imposé) :

1. Préparation, mode individuel : actions AGENDA, AUTRE, CIBLE, CIBLE-Y, CIBLE-Z, VOISINE, TRANS ; document lié à CIBLE ; réunion « Copil »
   (DEFAUT) ; points repris AGENDA (notes) et AUTRE (incertain) ; PRODUITE/CHAMP acceptée sous un titre voisin de VOISINE (alerte) ; DECISION
   acceptée sous MODIFIEE ; DOCP accepté ; ATTENTE en attente ; REJ rejetée ; MAJ (modification de AGENDA) et TRANS (transition) rattachées
   en attente ; NOUVEAU (modification de CIBLE) acceptée ; MAXA et MAXR en attente ; compte rendu publié (v1) ; l'action créée renommée APRES.
2. Équipe : comptes, rôles ; Bea, Cara, Gil invités ; Zoé, Yves, Zed, Carla désignés ; mode `request` (défaut) ; action SECRETE-S
   reliée à Copil par un lien `produced_by` : par `links.create` de Lia si E2 n'est pas intégrée, sinon par le service du noyau
   (`LinkService.create`, lien forgé avant E2 ou reçu d'un point ancien).
3. Relevé A : synchronisation des postes de Bea, Cara, Mia (point réel) ; copies ; base locale de Mia ; `GET /v1/history`.
4. Relevé B (poste détenteur, lectures) : Mia ; Bea, Cara, Gil ; Noor, administrateur, mode individuel ; Zoé, Yves, Zed en `request`.
5. L'administrateur modifie AGENDA (priorité) et TRANS (état) ; Mia relit `meetings.get`.
6. Relevé C, écritures : Rémi (`updateNotes`, `setMeetingType` ×2, `addAgendaPoint`, `updateAgendaPoint` dont un renvoi inchangé,
   `moveAgendaPoint`, participants, `createProposal`, `checkProposal`, `proposals.create` d'action rattachée : refus attendu, `acceptProposal`
   et `rejectProposal` : refus attendu, `items.*` de la réunion, `recordings.*`, `history.list`) ; Max (`rejectProposal` MAXR, `acceptProposal`
   MAXA) ; Rexia (extraction et publication sur un fournisseur simulé, `providers.run` sans source) ; Wil (`proposals.create` rattaché à Copil).
7. Relevé D : Rémi prépare (`generateMinutes`, `saveMinutesDraft`, `publishMinutes` v2).
8. Relevé E : Mia ; nouvelle synchronisation de Bea et Cara ; document de l'invité au point.
9. Relevé F : Rémi retire AUTRE, le point par défaut et un point libre ; historique relu (poste et point).
10. Relevé H : modes `read`, `read_write`, retrait, retour à `request` (poste détenteur et postes de Zoé, Yves, Carla ; point réel).
11. Relevé G : inventaire (G1).

**Matrice attendue** (« Rouge » : à `fcb702ee` (même `src/` que `4a291a08`), d'après les sondes à `dfacd919` sur du code inchangé, ou d'après le code quand il a changé ;
« garde » : verte à la tête, échoue seulement après une modification fautive) :

| Ligne | Compte, canal | Présents exigés | Absents exigés | Rouge à la tête | Corrigé par |
|---|---|---|---|---|---|
| A1 | Bea, Cara : copie, compte rendu | AGENDA, AUTRE, CIBLE, NOUVEAU, PRODUITE, CHAMP, MODIFIEE, ATTENTE, MAJ, REJ, DEFAUT | APRES, DECISION, VOISINE | garde [V : P1] | — |
| A2 | Bea, Cara : copie, points | DEFAUT ; « Point n — élément du projet » | AGENDA, AUTRE | garde [V : P1] | — |
| A3 | Bea, Cara : copie, `produced` (décisions, actions) | Bea : CHAMP, APRES ; Cara : liste vide | Bea : MODIFIEE | garde [V : P1] | — |
| **A3d** | Bea, Cara : copie, `produced`, **document DOCP** ; Gil | **Bea, Cara, Gil : DOCP présent** [D Q-DOC (a)] | — | **oui** pour Bea et Cara [V : code `authority.ts` l. 1851-1852] ; Gil : garde | FIP-b |
| A4 | Mia : base locale entière | — | tous les marqueurs | garde [V : P1] | — |
| A5 | Mia : `sync.remoteHistory`, `GET /v1/history` | AGENDA, PRODUITE, MODIFIEE, REJ ; `itemId`, `itemRef` | `targetId`, `targetRef` de VOISINE | **garde** (FHL intégré [V : code l. 1997-2005 ; non rejoué]) | FHL (intégré) |
| A6 | Doc : historique du document | version, résumé neutre | VALFICHE, SECRETE-A1 | garde (FHL [V : code l. 1977-1984]) | FHL (intégré) |
| B1 | Mia : `meetings.get` par chemin | `produced[*].title` ∋ PRODUITE, MODIFIEE, DOCP ; `resultItem.title` idem ; `payload.title` ∋ PRODUITE, DECISION, CIBLE, MAJ, ATTENTE, REJ, TRANS, DOCP ; `agenda[*].title` ∋ AGENDA, AUTRE, DEFAUT | CHAMP, NOUVEAU dans `fields` ; `expected` ; `toState` ; `baseRev` ; `stale` vrai ; VOISINE, ACTUEL ; APRES hors compte rendu | **oui** [V : C2] | FRR |
| B2 | Mia : compte rendu v1 | comme A1 | APRES, DECISION, VOISINE | garde | — |
| B3 | Mia : `preparation`, `checkProposal` | titres consignés | VOISINE, CHAMP, NOUVEAU, ACTUEL | garde [V : C2] | — |
| B4 | Mia : `history.list({ entityId })` | REJ, AGENDA, AUTRE, PRODUITE, MODIFIEE ; `itemId`, `itemRef` | CHAMP ; cibles illisibles | garde (FHL) | FHL (intégré) |
| B5 | Bea, Cara, Gil : `items.get` des décisions et actions produites | Gil : accordés ; Bea : action | Cara : deux refusés ; Bea : décision refusée | **oui** [V : C1] | FIP-a |
| B5d | Bea, Cara, Gil : `documents.get` de DOCP (poste détenteur) | **lecture accordée aux trois** [D Q-DOC (a)] | écriture | garde (accordée à la tête, `reach.ts` l. 114-146) ; échoue si FIP-a la retire | — |
| B6 | Noor, administrateur, mode individuel | égal à la base | — | garde | — |
| B7 | Mia après le changement de AGENDA, TRANS | `stale: false`, `baseRev: null`, `expected: null` | `stale: true` | **oui** [V : C2] | FRR |
| B8 | Mia : `items.get` de CIBLE, PRODUITE, TRANS, DECISION | refus ; titre visible dans `meetings.get` | contenu | garde | — |
| **B9** | Mia, Lia : `meetings.get`, `updateNotes`, `createProposal` (toute réponse de la réunion), après le lien de SECRETE-S | `produced` ne contient que les objets créés par une proposition de création de la réunion | SECRETE-S (titre, référence, identifiant) ; aucune entrée de `produced` sans proposition de création | garde [V : rev12, `produced: []`] ; échoue si FRR rend une entrée sans proposition (oracle de titres) | FRR |
| C1 | Rémi : `meetings.get`, `updateNotes`, `setMeetingType` | comme B1 | comme B1 | **oui** [V : C2] | FRR |
| C2 | Rémi : `addAgendaPoint` de CIBLE | refus sans secret | CIBLE | garde | — |
| C3 | Rémi : `addAgendaPoint` libre | réponse normale | — | garde | — |
| C4, C4b, C5 | Rémi : `updateAgendaPoint`, renvoi inchangé, `moveAgendaPoint` | titres rendus, aucun `agenda_updated` au renvoi | intitulé neutre | garde (`meetings/service.ts` l. 690) | — |
| C6a | Rémi : `createProposal`, `checkProposal` | son titre ; alertes lisibles | VOISINE ; CHAMP, NOUVEAU d'une autre | garde | — |
| C6b | Rémi : `proposals.create` d'une action rattachée | refus (cible : l'action) | chaîne de l'action | garde faible [V : RO2] | — |
| C6c | Wil : `proposals.create` d'une modification de CIBLE rattachée à Copil | **relevé ici** (décision et réponse) ; le refus du rattachement est **exigé par l'essai propre d'E2** (`acces-rattachement-reunion`), la réponse d'une écriture acceptée reste relevée (E1) | — | rattachement accepté à la tête [V : RO2, cas Tia] | E2 ; C-11 |
| C7 | Rémi : `acceptProposal`, `rejectProposal` | refus | — | garde faible [V : A1] | — |
| **C7b** | Max : `rejectProposal` (MAXR), `acceptProposal` (MAXA) ; `proposals.accept` et `proposals.reject` d'une proposition de création d'un élément de type réunion | MAXR et `proposals.reject` acceptés ; **MAXA et `proposals.accept` refusés** [D Q-RO (b)] | marqueurs | **oui** pour MAXA [V : RO2] et `proposals.accept` [H : non sondé] ; rejets : garde | RO |
| C8 | Rémi : participants, réunion (`items.update`, `transition`, `delete`, `restore`), `schedule` avec `typeKey`, `recordings.*` hors extraction | chaque écriture acceptée | marqueurs | garde [V : C2, RO1] ; échoue si RO en refuse une | — |
| C9 | Rémi : `history.list({ entityId })` | comme B4 | comme B4 | garde (FHL) | FHL (intégré) |
| **C10** | Rexia : extraction et publication pour Copil ; `providers.run` sans source | extraction et publication : **selon la réponse à Q-RO-IA** ((a) : autant de brouillons créés et de propositions publiées qu'à la base — un refus de proposition n'est qu'un avertissement ; (b) : refus) ; `providers.run` sans source : **refus** | — | `providers.run` sans source : **oui** [V : rev11b] ; extraction : rouge selon (b), garde selon (a) | RO |
| D1 | Rémi : préparation, enregistrement, publication | AGENDA, AUTRE, CIBLE, NOUVEAU, CHAMP, MODIFIEE, APRES, ATTENTE, MAJ, REJ, DEFAUT, TRANS | PRODUITE (remplacé par APRES), DECISION, VOISINE | garde : fige R1 [D] | — |
| E1 | Mia : compte rendu v2 | comme D1 | comme D1 | limite i7 acceptée | — |
| E2 | Bea, Cara : copie après synchronisation | A1 et APRES | DECISION, VOISINE | garde (10A) | — |
| E3 | Document de l'invité, point et poste détenteur | égaux, `computedAt` mis à part | — | — | T1g-n |
| F1 | Mia, Rémi : historique après retraits | DEFAUT, libre, AUTRE, REJ ; `itemId`, `itemRef` | cibles illisibles | garde (FHL) | FHL (intégré) |
| F2 | Unitaire `proposalFor`, `producedFor` | titre rendu, champs vides, indices neutres ; égalité pour un élément lu | — | — | FRR |
| G1 | Inventaire (§1.3.1) | chaque règle et canal classés | règle non classée | — | FRR ; RO (`resolvesToMeeting` = classe « réunion ») |
| H1 | Zoé, Yves, Zed en `request` (poste détenteur) | `items.get` refusé ; `myDesignatedItems` nomme CIBLE, CIBLE-Y, CIBLE-Z (`open: false`), référence et titre seulement | champs, état, documents de l'action ; nom d'un projet non listé | **oui** [V : D1] | ACC-2 |
| H2 | Zoé, Yves, Zed en `read` | lecture de l'action et du document lié | écriture, suppression, autre action, document non lié | **oui** [V : D1] | ACC-2 |
| H3 | `read_write` | lecture et modification (champs, transition) | suppression, autre action | **oui** | ACC-2 |
| H4 | désignation retirée | refus à la lecture suivante | — | — | ACC-2 |
| H5 | Mia, désignée nulle part | refus | contenu de CIBLE | garde | — |
| H6 | poste de Zoé, `read` | copies `item:CIBLE` et document lié ; `items.update` local refusé « copie reçue » | autre action | **oui** [V : D1] | ACC-5 |
| H6b | poste de Carla, action désignée masquée par sa règle, `read` | **copie présente**, en lecture seule [D Q-COPY (a)] | — | **oui** | ACC-5 |
| H7 | poste de Zoé, `request`, puis retrait | aucune copie ; copie retirée | — | garde ; retrait : oui | ACC-5 |
| H8 | poste d'Yves, `read` | copie `project` + CIBLE-Y | autre action | **oui** [V : D1] | ACC-5 |
| H8b | poste d'Yves, `request`, en ligne | « Mon travail » nomme CIBLE-Y (référence, titre), demande d'accès possible | contenu | **oui** | ACC-9, ACC-3 |
| H9 | postes de Zoé et Yves | aucun `sync.realigned` ni `access_denial` au second cycle | — | garde (CS-1) | — |
| H10 | Yves (poste détenteur), `read` | `projects.list` rend le projet réduit ; `reach` inchangé | autres actions | **oui** [V : D1] | ACC-2 |

Lignes ajoutées par d'autres tranches : T1a (`projects.list`, `projects.partialView`, aucun secret), T1c (`history.list({ projectId })`),
T1g-n (E3), RO (Tia, Carla, Basile, Pia ; I-k), E2 (son essai propre, rejoué ici pour C6c ; B9 garde le sens d'i1 dans les deux ordres
d'intégration de FRR et d'E2).

- **Ce qui rend l'essai capable d'échouer** : lignes « oui » rouges à la tête ; gardes qui échouent si un filtre retire un titre consigné
  (A1, A2, B1, B2, D1, E1, F1), si un filtre est ajouté à l'ordre du jour (C4, C5), si FIP-a retire un document produit (B5d), si RO
  refuse une écriture de la réunion décidée gardée (C7b MAXR, C8) ou traite l'extraction autrement que la réponse à Q-RO-IA (C10), si
  FRR rend le titre d'un objet relié par un tiers (B9), si l'historique se remet à
  fuir (A5, A6, B4, C9, F1), si la séquence change (A1 et E2 diffèrent par APRES), si l'événement `created` n'est plus la source du titre
  (B1 : MODIFIEE ≠ DECISION).

## 4. Décisions

### 4.1 Décisions du 18 octobre et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| D-UC08-7 (1) | titres consignés rendus, champs et état masqués, compte rendu entier | §2.3 ; FRR ; FHL (intégré) |
| D-UC08-ACC | trois modes, choisis par le créateur ou l'administrateur, pour l'action et ses documents liés | ACC-1a, ACC-1b, ACC-2, ACC-3, ACC-5, ACC-9, ACC-4 |
| D-UC08-7 (2) | R1 : préparation inchangée | §2.8 ; ligne D1 ; T7 supprimée |
| D-UC08-8 | titre visible, élément non ouvrable sauf désignation | §2.3 (i5, i6) |
| D-UC08-2 | lecture seule imposée par le noyau, sauf actions désignées | RO ; T1b ; T2c |
| D-UC08-3 | boutons absents avec note | T2a, T2b |
| D-UC08-5, D-UC08-6 | limites écrites ; vue masquée si aucun type lisible | T8 ; T3 ; T4, T5, T6 supprimées |

### 4.2 Décisions du 19 octobre et leur effet

| Décision [D] | Effet sur la conception | Tranches |
|---|---|---|
| Q-RO (b) | exception 3 de RO = écritures dont la cible résolue est une réunion, rejet compris, **toute acceptation refusée** (`meetings.acceptProposal`, `proposals.accept`) ; ligne C7b : MAXA et `proposals.accept` refusés, MAXR et `proposals.reject` gardés | RO |
| Q-PART (a) | prédicat de RO : `projectReach === 'partial'` (I-i) ; Basile et Pia gardent leurs rôles (essais définitifs) | RO ; RO-c supprimée |
| Q-DOC (a) | documents produits remis à tout invité, sur les deux postes ; FIP-a garde la permission dérivée pour eux ; FIP-b les garde au point | FIP-a (garde B5d), FIP-b (A3d) |
| Q-COPY (a) | ACC-5 copie les actions désignées ouvertes, même cachées par une règle ; garde Carla inversée (H6b) | ACC-5 ; ACC-8 supprimée |
| Q-DES (b) | `designationFieldsOf(method)` = tout champ `person` des types porteurs du trait `action`, selon la méthode du projet ; comparaison stricte du nom | ACC-1a ; ACC-6 supprimée |
| Q-VIS (a) | `myDesignatedItems` rend aussi les actions en mode `request` (référence, titre) ; « Mon travail » les montre, avec la demande ; sur un poste à copie : lecture servie par le point | ACC-2, ACC-4, ACC-9 ; ACC-7 supprimée |
| Q-ACC-W (a) | la copie reste en lecture seule ; le guide dit de modifier depuis un poste qui détient le projet | ACC-5 ; ACC-4 (texte) |

### 4.3 Choix de la coordination (moment A), sans le propriétaire

- **C-1** : amender le REP-2200 (point 2 ; lecture seule imposée par le noyau ; boutons absents ; personnes désignées).
- **C-2** : `projects.list` accordé à tout compte qui détient une lecture (recommandé).
- **C-3** : responsables uniques au registre. **En premier** : `modules/core/{handlers,proposals}.ts` (aucune ligne au registre) pour E2 ;
  `src/core/access/designation.ts` (nouveau) pour ACC-1a ; ensuite `access/**` (FRR, après T3a de `sync-documents`, qui y écrit
  `accountWritesInProject` sous la responsabilité de K) ; `core/contracts/api/meetings.ts`, `core/access/catalog.ts`, `meetings/**`
  (C, « clos », l. 60) pour ACC-1b ; `providers/service.ts` et `AssistantsTab.tsx` pour E2-b (après la T0 des assistants, qui reçoit
  `providers/**` de la même façon). **Ordre entre fiches** sur chaque fichier commun (§3.1, §3.2 points 1 et 4), **inscrit au
  registre** : la ligne d'attente d'`ap-T0` nomme encore « `uc08-ACC-1` » et « après `uc08-E2` » (registre l. 491-492), à remplacer
  (§3.2 point 1).
- **C-4** : ligne UC-08 de STATUS (§0.7, dans les mots de la légende des guides : « conçu, non disponible ») à l'intégration ; mentions
  « intégré » de `sync-fichiers-hors-portee` et `acces-resume-projet`.
- **C-5** : conception de T1g, (a1) recommandé.
- **C-6** : inscrire FRR (en file après T3a) et `fuites-invite-produits` (deux parties) ; **plus aucune règle d'historique à transmettre** (FHL intégré,
  conforme : la matrice le garde).
- **C-8** : essais partagés, un responsable à la fois ; instantané « avant » contrôlé par la revue.
- **C-10** : conflit de l'essai « invité relié » (`acces-fuites-preparation-divergences.test.ts` l. 297) avec 10A pour les décisions et
  actions produites ; **plus de conflit pour les documents produits** (Q-DOC (a)).
- **C-11** : E1 (écriture sans lecture) : qualifier ; hors des tranches.
- **C-12** : défaut `request` ; priorité créateur / administrateur ; « le plus fermé » ; défaut d'équipe ; « modifier » sans suppression ni
  création. La portée de la désignation et la vue en mode « demande » sont décidées (Q-DES, Q-VIS).
- **C-13** : tables du mode, du défaut et des demandes **répliquées** (déclaration comme `meeting_agenda`, `meetings/index.ts` l. 81) ;
  le point lit le mode dans sa base (ACC-5, ACC-9) ; lieu du défaut d'équipe (table du module des réunions, recommandé).
- **C-15** : titre consigné lu dans l'événement `created` (recommandé).
- **C-16** : état intermédiaire avant RO (lecture seule de l'écran ; le noyau accepte selon les rôles) accepté (recommandé) ; il dure
  jusqu'aux réponses à Q-RO-IA et Q-DES-W et à la construction de RO.
- **C-17** : définition de « prête » (§3.3).
- **C-18 (révisé)** : E2. Options : **(i) contrôler la source et le lien** : genre `produced_by` réservé au noyau dans `links.create` ; son
  retrait vers une réunion demande, **en plus** de la décision ordinaire de `links.delete` (projet ou espace), le droit de proposer
  depuis cette réunion (v14 : la v13 disait à tort « réservé à qui écrit la réunion », ce qu'un rédacteur de portée de type n'obtient
  jamais, la cible d'un lien n'ayant pas de type) ; source d'une proposition décidée à blanc (`meetings.createProposal` sur une réunion,
  `items.get` sur un autre élément), quel que soit `sourceKind`, ce qui couvre aussi les propositions de l'assistant ; contrôles à
  l'origine et au point, jamais au rejeu reçu (v13 : sans contrôle tôt dans `prepare`) ; **(ii)** ne créer le lien `produced_by` à l'acceptation que si la
  proposition a été créée par `meetings.createProposal` ou par l'extraction d'une transcription de cette réunion (ferme les chemins 1 et 2,
  pas le chemin 3, et laisse les rattachements faits dans le contenu de la réunion) ; **(iii)** écrire la limite. Les options de la v11
  (porter sur `sourceKind: 'meeting'`) ne fermaient ni le chemin par `sourceKind: 'bidon'` ni l'assistant ni `links.create`, et l'affirmation
  « aucun écran ni module n'en dépend » était fausse (panneau des assistants, `sourceKind: 'ai'`). **Recommandé : (i)** (R-21, refus par
  défaut ; aucun produit existant ne rattache sans écrire la réunion, sauf la « Réunion source » de l'onglet des assistants, qui suppose de
  lire la réunion à l'écran, `AssistantsTab.tsx` l. 155). Tranches E2 et E2-b (refus avant l'envoi). Une proposition déjà en attente avec une source posée avant E2
  crée encore le lien à son acceptation (§2.8) : la combiner avec (ii) pour les seules propositions créées avant E2 demanderait de
  marquer les propositions à l'intégration (migration) ; non retenu, limite écrite [P, réversible].

### 4.4 Questions au propriétaire

Chaque question cite les décisions en cause, donne les faits vérifiés et l'effet exact de chaque option ; la recommandation [P] n'engage
que la fiche. Les deux ne bloquent que RO (et, par elle, T2a, T2c et ACC-4) ; RO n'est pas construite avant les réponses, il n'y a
donc pas d'état d'attente propre à ces questions : le noyau reste tel qu'aujourd'hui pour tout compte de portée `partial` (C-16).

**Q-RO-IA — extraction des actions par l'assistant, pour un rédacteur de réunion de portée partielle** (bloque RO)

- **Question** : « Un rédacteur de réunion de portée partielle peut-il faire extraire par l'assistant les actions de la transcription de
  sa réunion, puis publier ces propositions dans l'équipe ? »
- **Décisions en cause** : Q-RO : « (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir,
  préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un
  élément du projet. » (option posée : « Toute autre écriture suit D-UC08-2. ») ; D-UC08-2 ; D5 (assistants) : « en équipe, propositions en
  brouillon puis « Publier dans l'équipe » ».
- **Faits** [V : code à `fcb702ee` ; rev11, rev11b] :
  - l'extraction (`recordings.extractActions`, cible la transcription, donc la réunion, `catalog.ts` l. 492) appelle `providers.run`
    (`recordings/service.ts` l. 1354), écriture dont la cible est **le projet** (`catalog.ts` l. 423 ; note l. 93 : « une permission limitée
    à la réunion ne suffit pas ») ; en équipe, elle ne crée que des brouillons sur le poste (`providers/service.ts` l. 825-847) ;
  - la publication (`recordingShares.publishProposals`, écriture sur **le projet**, l. 457) crée des propositions **non rattachées à la
    réunion** (`sourceId: null`, `recordings/shares.ts` l. 909-913) : elles paraissent dans les propositions du projet, pas dans le panneau
    de la réunion ;
  - la saisie à la main de la même proposition (`meetings.createProposal`, cible la réunion, l. 258) est une écriture de sa réunion,
    gardée par Q-RO (b) ;
  - aujourd'hui, Rexia (portée `partial`, groupes `providers` et `proposals` en écriture sur le projet) passe `providers.run` [V : rev11b] ;
    Gus (portée objet sur la réunion seulement) passe l'écriture de service d'une proposition d'action de l'assistant rattachée à sa réunion,
    alors que son `proposals.create` direct est refusé [V : rev11 ; cause : `core/proposals.ts` l. 203] ;
  - une proposition, extraite ou saisie, n'est acceptée que par un compte qui peut accepter ; le rédacteur partiel ne le peut plus (Q-RO (b)) ;
  - E2 et E2-b ne changent ni l'extraction (différée en équipe, aucune proposition) ni la publication (`sourceId: null`) ;
  - tant que la question est ouverte, RO n'est pas construite : le noyau accepte l'extraction et la publication selon les rôles, pour tout
    compte, comme aujourd'hui (aucune règle nouvelle n'est appliquée en attendant).
- **Options** :
  - **(a) Garder l'extraction pour sa réunion** : l'extraction, l'envoi qu'elle fait à l'assistant et la publication des brouillons d'une
    transcription de **sa** réunion restent permis selon ses rôles ; toute autre demande à l'assistant lui est refusée. **Effet** : Rexia
    garde l'extraction et la publication ; ses propositions publiées paraissent dans le projet, non rattachées à la réunion ; RO resserre
    la publication à une extraction d'une transcription de sa réunion (`recordings/shares.ts` en plus dans ses fichiers).
  - **(b) À la lettre de « Toute autre écriture suit D-UC08-2 »** : l'extraction échoue (envoi refusé) et la publication est refusée. **Effet** :
    le rédacteur partiel saisit les propositions à la main dans la réunion (`meetings.createProposal`) ; Rexia perd l'extraction ; un compte
    de portée entière ou sans portée (Q-PART (a)) n'est pas touché.
- **Recommandation [P] : (a)** : l'assistant ne fait que proposer, et Q-RO (b) place la limite à l'acceptation ; la même proposition saisie à
  la main est gardée.

**Q-DES-W — écritures d'un compte de portée partielle sur une action où il est désigné** (bloque RO)

- **Question** : « Sur une action où il est désigné, un compte qui ne lit qu'une partie du projet écrit-il selon ses rôles, ou seulement selon
  le mode d'accès choisi pour les personnes désignées ? »
- **Décisions en cause** : D-UC08-2 : « Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf
  sur les actions où il est désigné (accès selon D-UC08-ACC). » ; D-UC08-ACC : « Accès d'une personne désignée sur une action qu'elle ne lit
  pas : le mode est choisi […] parmi trois : demande d'accès à l'administrateur, accès automatique en lecture, accès automatique en lecture et
  modification. Il couvre l'action et les documents qui lui sont liés. »
- **Faits** [V : W2, RO1 à `dfacd919`, code inchangé] : aujourd'hui un compte de portée `partial` écrit selon ses rôles partout ; ses rôles peuvent
  comprendre la suppression (`items.delete`, `catalog.ts` l. 188). Carla (« @moi ») modifie ses propres actions par son rôle ; ses propres actions
  sont, en pratique, celles où elle est désignée. D-UC08-ACC définit les modes pour une action « qu'elle ne lit pas » ; Carla et Tia lisent leurs
  actions désignées. Le mode par défaut, avant tout choix, est « demande » (C-12, recommandé). Sur un poste à copie, rien n'est modifiable (Q-ACC-W
  (a)) : la question ne vaut que sur un poste qui détient le projet. Tant que la question est ouverte, RO n'est pas construite (le noyau
  accepte selon les rôles, comme aujourd'hui). La désignation est lue sur les valeurs enregistrées de l'action (I-k), dans toutes les
  options.
- **Options** :
  - **(a) Ses rôles** (suppression comprise) ; le mode ne s'ajoute que pour une action qu'il ne lit pas. **Effet** : Carla et Tia gardent tout ce
    que leurs rôles permettent sur leurs actions désignées ; c'est l'état d'aujourd'hui.
  - **(b) Ses rôles, sans supprimer ni créer** : modifier les champs et changer l'état ; le mode `read_write` ouvre la même chose à qui ne lit pas
    l'action. **Effet** : Carla modifie ses actions, ne les supprime plus.
  - **(c) Le mode seul** : `read_write` permet de modifier les champs et l'état ; `read` et `request` ne permettent rien, même si ses rôles le
    permettent. **Effet** : avec le défaut `request`, Carla et Tia ne modifient plus leurs actions tant qu'un créateur de réunion ou
    l'administrateur n'a pas choisi `read_write` ; RO dépend alors aussi d'ACC-2 (mode).
- **Recommandation [P] : (b)** : elle garde le travail quotidien sur ses propres actions, retire la suppression à un compte « en lecture seule
  partout », et suit le sens de « modifier » retenu pour le mode (I-f).

**Points ouverts sans question** : alignement de l'invité sur le lecteur (I-e) ; écrans de la réunion dans la vue partielle ; E1 (C-11) ; liens
`produced_by` créés avant E2 (§2.8) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : inventaire fermé (G1), règle par information, essai sur tous les canaux.
- **Exception contournable par un paramètre du client** (`sourceKind`, `sourceId`, `sourceItemId`) : une exception ne lit que la cible résolue, la
  méthode de premier niveau ou une décision à blanc ; un paramètre libre ne fait que resserrer (§2.1) ; cas Tia et Rexia rouges à la tête.
- **Lecture ouverte par un lien posé par un tiers** (E2) : tranche E2 avant FIP-b et ACC-2 ; i1 restreint (FRR) ; case B9.
- **Divergence au rejeu reçu** : un contrôle ajouté n'est jamais refait au rejeu d'une opération reçue (§2.1) ; essai à deux postes (E2,
  ACC-1b).
- **Capacité retirée sans le dire** : E2 liste les capacités qu'elle retire ; gardes Obs et extracteur sans le groupe meetings.
- **Envoi au fournisseur inutile** (« Réunion source » non citable) : E2-b refuse avant l'envoi ; jusque-là, limite écrite (§2.8).
- **Garde qui ne garde rien, ou garde rouge à la tête** : chaque garde est écrite avec un compte **dont une sonde montre qu'il passe la
  méthode à la tête** (Rémi, Rémi-L, Max, Rexia, Carla, l'extracteur avec « Créer une proposition ») ; la v13 en avait deux rouges à la
  tête (Rémi sur `links.delete`, l'extracteur sans « Créer une proposition » sur la publication), trouvées par la sonde rev13 et
  corrigées en v14 (sonde v14) ; les refus avant comme après sont relevés, non comptés. Un texte de règle qui contredit une garde est
  corrigé sur le code, jamais en ouvrant une capacité (règle 2 d'E2).
- **Décision tranchée par la fiche à la place du propriétaire** : RO attend les réponses à Q-RO-IA et Q-DES-W ; aucun état d'attente propre.
- **Filtre qui retire trop** : cases « présents » ; **indices non textuels** : B1, B7.
- **Protection apparente par un écran** : un e2e ne prouve jamais une protection.
- **Deux postes, deux réponses** (invité, désignés) : essais d'égalité (E3, H6, H8).
- **Désignation de soi-même** : lue sur les valeurs enregistrées (I-k) ; mode automatique : limite dite à l'administrateur.
- **Travaux concurrents** : séries du §3.2, ordre entre fiches pour chaque fichier commun (§3.1) ; P-8 avant chaque tranche.
- **Points anciens** (FIP-b, E2, RO, ACC-5, ACC-9) : limites dites (§2.5).

## 6. Estimations [H]

R-52 : « estimations en durée réelle ». Étalonnage gardé : environ une heure par 100 lignes de source, essais et un tour compris ; une
demi-fois de plus par tour supplémentaire. Points de comparaison intégrés le 2026-10-19 : T1e (+26/−2 de source, 221 lignes d'essai) et T0
(+16/−5 d'écran plus 95 lignes nouvelles, trois essais, 532 lignes) [V : `git show --stat 53108180 0489843f`].

| Tranche | Contenu | Durée d'agent | Attente avant de pouvoir partir |
|---|---|---|---|
| T0, T1e, T8 | — | intégrées (`0489843f`, `53108180`, `989041f2`) | — |
| **E2** | ~80 à 140 lignes (trois contrôles, saut au rejeu reçu) ; deux essais (~450 lignes, dont un à deux postes) ; deux tours | 3,5 à 5,5 h | moment A (C-3, C-18) |
| **ACC-1a** | ~40 à 70 lignes ; un essai unitaire | 1 à 1,5 h | moment A (C-3) |
| E2-b | ~20 à 40 lignes (un appel, un indice) ; un essai avec fournisseur simulé | 1,5 à 2,5 h | E2 ; T0 des assistants (`providers/service.ts`) |
| FRR | ~180 à 260 lignes ; ~800 lignes d'essai (B9 compris) ; trois tours | 6 à 8,5 h | `sync-documents` T3a ; moment A (C-3, C-6, C-15) |
| ACC-1b | ~200 à 250 lignes ; migration répliquée ; contrat ; un essai | 3,5 à 5,5 h | `sync-documents` T1c, T0 des assistants ; moment A (C-3, C-12, C-13) |
| FIP-a | ~100 à 170 lignes ; trois essais | 3,5 à 5 h | FRR |
| T1a | ~400 lignes ; cinq essais | 6 à 9 h | FIP-a, E2, ACC-1b ; C-1, C-2 |
| T1b | ~330 lignes d'écran | 3,5 à 5,5 h | T1a |
| T1c | ~60 lignes | 2 à 3,5 h | T1b |
| T1g-n | ~420 lignes | 5,5 à 8 h | T1c, FIP-a ; C-5 |
| T1g-e | ~130 lignes d'écran | 1,5 à 2,5 h | T1g-n, T1b |
| ACC-2 | ~380 à 480 lignes (Q-VIS compris) | 7 à 11 h | T1g-n, ACC-1a, ACC-1b, E2 |
| ACC-5 | ~150 à 230 lignes ; point réel | 5 à 7,5 h | ACC-2 ; C-13 |
| FIP-b | ~40 à 80 lignes | 2 à 3,5 h | FIP-a, E2 ; série `authority.ts` après ACC-5 |
| ACC-9 | ~200 à 300 lignes (lecture à la demande) | 3 à 5 h | ACC-5, FIP-b (`authority.ts`) |
| ACC-3 | ~320 lignes ; table répliquée | 5,5 à 8 h | ACC-2 ; série après FIP-b ; C-13 |
| RO | ~240 à 340 lignes (exceptions 1 à 4 selon les réponses, `resolvesToMeeting`) ; gardes par méthode | 8 à 13 h | **Q-RO-IA, Q-DES-W** ; ACC-3 (série), ACC-2 ; C-16 |
| T2a | ~150 lignes | 3 à 4,5 h | RO |
| T2b | ~300 lignes d'écran | 3 à 5 h | T2a, T1b |
| T2c | ~100 lignes | 1,5 à 2,5 h | T2b, RO |
| T3 | ~100 lignes | 1,5 à 2,5 h | T2a, T1b |
| ACC-4 | ~350 lignes d'écran | 5 à 7,5 h | ACC-3, ACC-5, ACC-9, T2a, T1g-e |

- **Prêtes** (E2, ACC-1a) : **4,5 à 7 h**, en parallèle. **En file derrière une autre fiche** (FRR, ACC-1b, E2-b) : **11 à 16,5 h**.
  **En file** : **58,5 à 90,5 h** (mises à jour des guides comprises dans RO, FIP-b et ACC-4). **Bloquée** (RO) : **8 à 13 h**. Total
  restant : **82 à 127 h** (v13 : 80,5 à 124,5 h hors T8 ; écart : E2-b ajoutée).
- **Chemin critique de T1a** : T3a (autre fiche), puis FRR (6 à 8,5 h) et FIP-a (3,5 à 5 h) ; en parallèle E2 et ACC-1b (après T1c et la
  T0 des assistants) : T1a peut partir 9,5 à 13,5 h d'agent après l'intégration de T3a, si ACC-1b est intégrée d'ici là.
- Hors de cette fiche : E1 (C-11) ; `sync-documents` T4, T5 (fichier des documents produits) ; Windows.
- Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

Preuves gardées hors dépôt (sous `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :

- **v14 (cette révision)** : `uc08v14/` — source `zz-uc08v14.test.ts`, relevé `v14.txt` (Rémi refusé sur `links.delete` ; Rémi-L
  accepté ; Direct : décision à blanc de `meetings.createProposal(Copil)` refusée, écriture de service rattachée à Copil acceptée ;
  Tia : source AUTRE acceptée, lien `produced_by` vers AUTRE après acceptation), à `fcb702ee` (archive sous `/dev/shm/uc08v14`,
  `node_modules` relié, lancée par `TMPDIR=/dev/shm/uc08v14/tmp npx vitest run tests/integration/zz-uc08v14.test.ts` avec la
  configuration du dépôt ; arbre retiré).
- **Relecture de la v13** : `rev-uc08v13/` — source `zz-rev13.test.ts`, relevé `rev13.txt` (Rémi refusé sur `links.delete`, Lia
  acceptée ; Ext refusé sur l'écriture de service de la publication, Ext2 accepté), à `4a291a08` (arbre détaché, retiré).

- **Relecture de la v12** : `rev-uc08v12/` — source `zz-rev12.test.ts`, relevé `rev12.txt` (Lia relie SECRETE-S à Copil par
  `links.create`, Gil la lit ensuite ; `produced` vide pour Lia et Mia ; Obs passe `providers.preview`, refusé sur
  `meetings.createProposal`), à `4a291a08` (arbre détaché sous `/dev/shm`, retiré).
- **Relecture de la v11** : `rev-uc08v11/` — sources `zz-rev11.test.ts`, `zz-rev11b.test.ts`, `zz-rev11c.test.ts` ; relevés `rev11.txt`
  (Rex, Gus, Tia, propositions vues par Camille, panneau des assistants), `rev11b.txt` (Rexia, `providers.run`), `rev11c.txt` (création
  rattachée par Tia, lue par Gil), à `dfacd919`.
- **v11** : `uc08v11/` (RO2 : `zz-uc08v13-ro2.test.ts`, `ro2.txt`) ; **v10** : `uc08v10/` (RO1) ; **v9** : `patches17/v9/preuves/` (C1, C2,
  P1, H1 à H3, W1 à W6, A1, J2, D1) ; plus anciennes : `conception/v3/`, `conception/v4/`.
- Commande type (archive de la tête, `node_modules` relié, `TMPDIR` et `cacheDir` sous `/dev/shm`, sonde copiée dans `tests/integration/`) :
  `SONDE_OUT=$PWD/out/<sonde>.txt npx vitest run --config vitest.sonde.mts tests/integration/<sonde>.test.ts`.
- À rejouer à la tête avant FRR : C2 (réponses de la réunion) et rev12 (case B9) ; avant E2 : RO2, rev11c, rev12 (rouges attendus),
  rev13 et v14 (gardes et relevés de `links.delete` et de la publication) ; avant FIP-b : P1 (copies des invités) ; H1 à H3 deviennent
  des gardes de FHL. Pour reprendre une sonde comme essai du dépôt, sa responsabilité doit d'abord être attribuée (C-3).

## 8. Réponses à la relecture

### Relecture d'architecte de la version 13 (2026-10-19) : un défaut majeur, cinq mineurs

Vérifications faites à `fcb702ee` (dépôt en lecture seule ; `src/` identique à `4a291a08`, `git diff --stat`). Sonde de la relecture
lue (`…/scratchpad/rev-uc08v13/`) ; **sonde v14** exécutée dans une archive de la tête sous `/dev/shm/uc08v14`, retirée ensuite (source et
relevé dans `…/scratchpad/uc08v14/`). Chaque fichier:ligne nouveau de la v14 a été relu à la tête (`grep -n`, `sed -n`).

**Majeur — E2, déclarée prête : deux gardes rouges à la tête, et une règle 2 fondée sur une affirmation fausse.** **Juste. Corrigé.**

- Vérifié [V] :
  - la cible d'un `links.delete` se résout au lien, sans `typeKey` (`core/access/targets.ts` l. 154-157 ; `projectOfEntity`,
    `access/service.ts` l. 442-443) ; une portée de type ne couvre qu'une cible typée (`core/access/decision.ts` l. 58-59) ;
  - rev13 et sonde v14 : **Rémi** (type « reunion » en lecture et écriture) est refusé `FORBIDDEN` sur `links.delete` (« accordée
    seulement sur les objets de type « reunion » ») ; **Lia** (groupe `links` sur l'espace) est acceptée ; **Rémi-L** (Rémi plus le
    groupe `links` sur le projet) est accepté (v14) ;
  - rev13 : l'extracteur sans « Créer une proposition » (Ext) est refusé sur l'écriture de service `proposals.create` d'une
    opération `assistant`, celle que fait `publishProposals` (`recordings/shares.ts` l. 897-922, erreur relancée l. 919-922) ; Ext2,
    avec le groupe `proposals`, passe.
- Corrigé :
  - **règle 2 réécrite avec la condition réelle** (§3, E2) : (a) la décision ordinaire de `links.delete`, faite d'abord par le
    dispatcher et **inchangée** (projet ou espace ; jamais une portée de type) ; (b) **puis**, pour un lien `produced_by` vers une
    réunion, la décision à blanc de `meetings.createProposal` sur cette réunion. Le texte dit expressément qu'E2 **n'ouvre
    `links.delete` à personne** et qu'un rédacteur de portée de type ne peut retirer un tel lien ni avant ni après E2 ; la phrase
    « le retrait d'un lien forgé avant E2 reste possible pour un rédacteur de la réunion » est retirée ;
  - **§2.8 et §1.9 corrigés** : seul un compte qui a **à la fois** « Supprimer un lien » sur le projet ou l'espace et « Créer une
    proposition depuis une réunion » sur la réunion peut retirer un lien forgé (l'administrateur ; un rédacteur à qui l'on a aussi
    donné les liens sur le projet) ; la ligne `links.delete` de l'inventaire (§1.3.1) dit la résolution réelle de la cible ;
  - **gardes de l'essai d'E2** : Rémi est **relevé** « refusé avant et après », message du catalogue (la case échoue si E2 remplace ce
    refus par le sien ou si une modification ouvre `links.delete` aux portées de type) ; la garde de retrait est tenue par **Rémi-L**
    (accepté à la tête, v14) et par l'administrateur (`meetings-copies.test.ts` l. 449) ; Lia reste le cas rouge ;
  - **l'extracteur de la garde reçoit « Créer une proposition »** (groupe `proposals` sur le projet), comme Ext2 ; Ext, sans ce droit,
    est relevé « publication refusée avant et après » ;
  - **parade du §5 précisée** : chaque garde est écrite avec un compte dont une sonde montre qu'il passe la méthode à la tête ; un
    texte de règle qui contredit une garde est corrigé sur le code, jamais en ouvrant une capacité.

**Mineur — envoi au fournisseur avant le refus de toutes les propositions (« Réunion source »), indice trompeur.** **Juste. Traité par
une tranche en file.**

- Vérifié [V] : le contrôle de la source n'a lieu qu'à la création des propositions, après l'envoi (`providers/service.ts` l. 734,
  l. 872-914) ; l'indice promet le rattachement (`AssistantsTab.tsx` l. 144) ; la liste propose toute réunion lisible (l. 61-66,
  l. 161-168).
- Fait : tranche **E2-b** (§3) : refus avant l'envoi dans `run()` seulement (après `prepare`, l. 709, avant la boucle d'envoi, l. 734 ;
  ni `prepare`, ni le chemin différé, l. 825), par la même méthode qu'E2 (`assertCitableSource`) ; indice corrigé ; essai qui compte
  les requêtes reçues par le fournisseur simulé. **En file après la T0 des assistants**, qui tient `providers/service.ts`, et après E2 ;
  `AssistantsTab.tsx` en série avec les T4 et T5 des assistants. Filtrer la liste attend les droits par élément (T2a) : [O]. Limite
  écrite jusque-là (§2.8).

**Mineur — E2 : règle 2 quand `toId` n'est pas une réunion ; nature de l'opération de la décision à blanc.** **Juste. Écrit.**

- Vérifié [V] : sonde v14 : une proposition de Tia de source AUTRE (action qu'elle lit) est acceptée, et son acceptation pose un lien
  `produced_by` vers AUTRE (`core/proposals.ts` l. 360) ; `guestsOf` ne trouve d'invités que dans `meeting_participants`
  (`meetings/guests.ts` l. 31-41), rempli pour une réunion seulement (`meetings/service.ts` l. 246) ; la nature de l'opération ne sert
  qu'au libellé (`core/access/service-writes.ts` l. 36, l. 40) ; `ServiceOperationKind` est dans `workspace/call-context.ts` l. 17 (et
  non dans `modules/types.ts`).
- Écrit (§3, E2) :
  - **`toId` n'est pas une réunion** : aucune décision de plus, la décision ordinaire suffit (un tel lien n'ouvre aucune lecture) ;
    garde ajoutée (retrait par Lia avant et après ; Gil ne lit l'élément ni avant ni après) ; **`toId` absent** : décision à blanc sur
    la cible non résolue (permission d'espace seulement) ;
  - **nature** : dans une opération de service, l'opération en cours telle quelle ; hors opération, une opération pour le compte de
    l'appel, de nature `'meeting'` comme `addAgendaPoint` (`meetings/service.ts` l. 623-629), sans effet sur la décision ; **E2 ne
    touche ni `call-context.ts` ni `modules/types.ts`** ; l'ajout d'une nature au contrat reste le point ouvert déjà inscrit
    (commentaires `meetings/service.ts` l. 614-615, `documents/service.ts` l. 2464).

**Mineur — ACC-1a : égalité stricte, signature, « constante ».** **Juste. Corrigé, avec une précision sur la signature.**

- Vérifié [V] : `eq` (`core/domain/conditions.ts` l. 63-67) compare `a === b` ; `TargetLookup.item` (`targets.ts` l. 69) et
  `lookup.item` (`access/service.ts` l. 434-439) rendent `{ projectId, typeKey, subject: { title, state, fields } }` — **et non**
  `{ typeKey, fields }` comme le disait la relecture : les champs sont sous `subject`.
- Corrigé (§1.2 I-b et I-k, §3 ACC-1a) : la case « casse » attend **« non désigné »** en toutes lettres (et une case « espace finale ») ;
  `designatedOn(item: { typeKey; subject: { fields } }, accountName, method)` prend la forme que rend `lookup.item`, et le texte
  interdit de lui passer `target.subject` (valeurs proposées d'une création, `targets.ts` l. 171, l. 183-187) ; la « constante
  `DESIGNATION_FIELDS` » devient **`designationFieldsOf(method)`**, calculée sur la méthode du projet, avec une case qui échoue si la
  fonction fige l'ensemble.

**Mineur — T8 « en cours » alors qu'elle est intégrée ; vocabulaire hors légende.** **Juste. Corrigé.**

- Vérifié [V] : `989041f2` (« Guides : limites décidées de UC-08 écrites et essayées (tranche uc08-T8) ») ; registre l. 465-468 ; le
  contenu intégré est celui du patch approuvé au quatrième tour (`patches21/uc08-T8-t4.patch`), avec trois finitions (« D-UC08-2,
  Q-PART », « vert sur l’application assemblée, CH-93 », intitulé d'une case de l'essai) [V : comparaison des lignes du patch et de
  `git diff 4a291a08 fcb702ee`] ; la légende (`docs/guide/README.md` l. 29) dit « Conçu, non disponible » ; l'essai interdit « en
  construction » et « décidé(s), à construire ».
- Corrigé : T8 **marquée intégrée** (§0.5, §3, §3.1, §3.3, §6) ; son contenu est décrit tel qu'intégré, **désignation, copies et
  Q-ACC-W compris** (la v13 les excluait « au motif de questions ouvertes », tranchées le 19 octobre) ; la ligne STATUS proposée
  (§0.7) et le §2.8 emploient « conçu, non disponible » ; **RO, FIP-b et ACC-4 complètent la cellule UC-08 et son essai, sans la
  doubler** (ACC-4 : « la cellule existante est complétée, jamais doublée » ; FIP-b y ajoute Q-DOC, absente de la cellule).

**Mineur — ordre entre fiches pour ACC-1b : `sync-documents` T1c omise de `migrations-frozen.test.ts` ; registre qui nomme encore
ACC-1.** **Juste. Corrigé.**

- Vérifié [V] : `sync-documents` v12 §3.3 (ligne T1c : « à l'intégration, entrée de sa migration dans
  `tests/unit/migrations-frozen.test.ts` ») ; registre à `fcb702ee`, l. 491-492 (« jamais en même temps que `sd-T1c`, `uc08-ACC-1` ou
  `cf-CF0` », « après `uc08-E2` si elle est lancée »).
- Corrigé : ligne `migrations-frozen.test.ts` du §3.1 (T1c et ses suites, T0 des assistants, CF0, puis ACC-1b et ACC-3, une entrée
  par intégration) ; §2.4 et dépendances d'ACC-1b alignés ; §3.2 point 1 et C-3 : au moment A, la coordination remplace
  « `uc08-ACC-1` » par ACC-1a et ACC-1b, inscrit l'ordre `catalog.ts` (recommandé : `sd-T1c` → `ap-T0` → `uc08-ACC-1b`), retire la
  condition « après `uc08-E2` » d'`ap-T0` (plus aucun fichier commun) et inscrit « `uc08-E2-b` après `ap-T0` ».

**Constats de cette révision, hors relecture** [V]

- Tête passée de `4a291a08` à `fcb702ee` : aucun fichier de `src/` changé ; T8, sd-T12 et cf-C intégrées ; CF0 et CF-E1b en cours dans
  `wf_36d785df-315-1` et `-2` (fichiers des connecteurs et des fournisseurs seulement) : aucun recouvrement avec E2 ni ACC-1a (§1.6).
- En équipe, la règle 3 d'E2 change la réponse à une source **inconnue** (`NOT_FOUND` aujourd'hui, `core/proposals.ts` l. 141 par
  `items.get`) en refus commun `FORBIDDEN` pour un compte qui ne lit pas tout l'espace (aucun oracle d'existence) ; capacité retirée
  ajoutée à la liste fermée et case Wil rendue rouge.
- Branches non intégrées touchant `core/proposals.ts` : `coord-csvtail`, `coord-k17`, `mc22-essai` (fusion « Essai MC20 : R » du
  2026-10-01), sans commit absent de la tête (`git cherry`).

**Ce qui n'est pas fait** [O] : la sonde v14 a vérifié les décisions à blanc et les gardes nouvelles, pas le saut au rejeu reçu ni le
cas « `toId` absent » (essais à écrire par E2) ; la cible exacte de `proposals.accept` pour une création d'un type réunion reste déduite
du catalogue (RO) ; la disjonction avec les fiches voisines se refait au moment A (la fiche `sync-documents` est en relecture).

### Relecture d'architecte de la version 12 (2026-10-19) : quatre défauts majeurs, cinq mineurs (réponses de la v13, conservées)

> Réponses écrites pour la v13. Ce qu'elles disent de la règle 2 d'E2 (« `links.delete` […] exige la décision à blanc de
> `meetings.createProposal` », « Rémi accepté avant et après »), de la garde de l'extracteur (sans « Créer une proposition ») et de
> T8 « en cours » est **corrigé par la v14** (réponses ci-dessus).

Vérifications faites à `4a291a08` (dépôt en lecture seule ; aucune sonde nouvelle ; sonde de la relecture lue dans
`…/scratchpad/rev-uc08v12/`). Chaque fichier:ligne nouveau de la v13 a été relu à la tête (`grep -n`, `sed -n`).

**Majeur 1 — FRR, intégrée avant E2, ouvre un oracle de titres.** **Juste. Corrigé, sans dépendre de l'ordre.**

- Vérifié [V] : `filterMeetingDetail` retire aujourd'hui l'objet produit illisible (`access/service.ts` l. 1777) ; rev12 : Lia relie
  SECRETE-S à Copil par `links.create` alors que `items.get(S)` lui est refusé, `produced: []` pour Lia et Mia, Gil lit S après le lien.
  Le chemin 3 d'E2, « non sondé » en v12, est confirmé (§1.9).
- Corrigé : **i1 ne vaut plus que pour l'objet créé par l'acceptation d'une proposition de création listée dans `proposals[]` du
  détail** (§2.3) ; tout autre objet de `produced[]` illisible reste retiré, comme à la tête. Le critère se lit dans la réponse
  (`access` ne lit pas les tables `meeting_*`). Le titre de la proposition était déjà rendu (d3) ; FRR n'ajoute que le titre retenu à
  l'acceptation et la référence. FRR n'ouvre donc aucun titre d'un objet relié par un tiers, **avant comme après E2, liens déjà forgés
  compris** ; la dépendance d'ordre à E2 n'est plus nécessaire à sa sécurité. Case **B9** ajoutée (Lia et Mia, toute réponse de la
  réunion : SECRETE-S absente ; rouge si FRR rend une entrée sans proposition), avec un lien posé par `links.create` (ou par le service
  si E2 est déjà intégrée). Limite écrite (§2.8) : une proposition de source « réunion » rattachée par un tiers avant E2 reste listée.

**Majeur 2 — Les contrôles d'E2 sont refaits au rejeu reçu, contre MC34-M-3.** **Juste. Corrigé.**

- Vérifié [V] : `sync/service.ts` l. 2948-2950 (« les modules n'y refont pas les contrôles de l'état local ») ; `check()` saute la décision
  (`access/service.ts` l. 735) ; `authorizeServiceWrite` ne saute que la décision d'une règle de lecture (l. 610-614) ; précédent dans un
  module : `checkedHere` (`recordings/shares.ts` l. 393-396).
- Corrigé : principe ajouté (§2.1) ; les contrôles d'E2 (et la vérification « créateur ou administrateur » d'ACC-1b, et la règle de RO
  dans `authorizeServiceWrite`) sont faits **à l'origine et au point, jamais au rejeu reçu** ; §2.5 réécrit ; essai nouveau
  `acces-rattachement-deux-postes` (point réel : `meetings.createProposal` accepté au point, appliqué sur un poste où le droit est retiré
  localement, `receivedFailed` = 0 ; `links.create` de genre `produced_by` accepté par un point ancien, appliqué), capable d'échouer si
  le saut est retiré.

**Majeur 3 — La règle 3 d'E2 retire l'aperçu et l'extraction sans gain de sécurité ; l'essai de l'aperçu ne peut pas échouer.**
**Juste. Corrigé.**

- Vérifié [V] : `prepare` est commun à `preview` (l. 704) et à `run` (l. 708) ; `recordings.previewExtraction` appelle `providers.preview`
  avec `sourceItemId = t.meeting_id` (`recordings/service.ts` l. 1321, l. 1332) ; `prepare` n'envoie que `p.text` (l. 679), jamais le contenu
  de la source ; en équipe, l'extraction est différée (l. 1354 ; `providers/service.ts` l. 825-847) et la publication pose `sourceId: null`
  (`recordings/shares.ts` l. 913) ; rev12 : Obs passe `providers.preview`, refusé sur `meetings.createProposal`.
- Corrigé : **la règle 3 est retirée** ; le chemin de l'assistant est fermé par la règle de la source dans `ProposalService.create`
  (désormais règle 3), qui rend `FORBIDDEN` (refus d'une seule proposition, `providers/service.ts` l. 900-906) ; **E2 ne touche plus
  `providers/service.ts`** ; la phrase « Rien d'autre ne change » est remplacée par la **liste fermée des capacités retirées** (quatre) et
  des capacités inchangées ; gardes ajoutées : **Obs** (`providers.preview`, `recordings.previewExtraction`), **extracteur sans le groupe
  meetings** (`recordings.extractActions` puis `publishProposals`, en équipe) ; l'essai « aperçu refusé » est remplacé par un essai de
  `providers.run` direct (propositions de source Copil créées à la tête, aucune après), capable d'échouer.

**Majeur 4 — Les fichiers des tranches prêtes ne sont pas disjoints de ceux des tranches prêtes des fiches voisines.** **Juste. Corrigé.**

- Vérifié [V : lecture de `sync-documents` v12 §3.3, `assistants-projet-admin` v8 §4.1, `connecteurs-familles` v12 §3.5] : T3a modifie
  `access/service.ts` ; T1c modifie `catalog.ts` et `tests/unit/access.test.ts` ; la T0 des assistants modifie `providers/service.ts`,
  `catalog.ts` et `migrations-frozen.test.ts` ; CF0 ajoute une entrée à `migrations-frozen.test.ts`.
- Corrigé :
  - **E2** ne touche plus `providers/service.ts` (majeur 3) : disjointe de la T0 des assistants ; elle reste prête ;
  - **ACC-1 est coupée** : **ACC-1a** (`designation.ts` et son essai, deux fichiers nouveaux) est prête ; **ACC-1b** (contrat, catalogue,
    réunions, migration) passe **après T1c et la T0 des assistants** sur `catalog.ts` ;
  - **FRR** passe **après T3a** sur `access/service.ts` (recommandation [P] : T3a d'abord, une fonction, déjà avant FRR dans la série de
    sa fiche ; la coordination peut inverser, jamais les deux en même temps) ;
  - la colonne « Autres fiches » du §3.1 nomme, pour chaque fichier commun, la tranche voisine et l'ordre retenu ; le §3.2 (point 4)
    écrit l'ordre entre fiches ; la définition de « prête » (§3.3) dit « de cette fiche et des fiches voisines ».

**Mineur 1 — ACC-1 doit figer sa migration dans `migrations-frozen.test.ts`.** **Juste. Corrigé** : fichier ajouté à ACC-1b (liste
`INTEGRATED`, l. 126 ; règle 11, l. 6-7) ; série « une entrée par intégration » avec la T0 des assistants et CF0 (§3.1, §2.4).

**Mineur 2 — (a) proposition en attente rattachée avant E2 ; (b) `links.delete` d'un lien `produced_by`.** **Juste. Corrigé.**

- (a) Écrit (§1.9, §2.8, §4.3 C-18) : `core/proposals.ts` l. 360 inchangé, le lien est créé à l'acceptation ; case relevée dans l'essai
  d'E2 ; une parade par marquage des propositions anciennes (migration) est décrite et non retenue [P].
- (b) **Règle 2 d'E2** : `links.delete` d'un lien `produced_by` exige la décision à blanc de `meetings.createProposal` sur la réunion
  (`core/handlers.ts` l. 196) ; aucun écran ne retire un tel lien (`DependenciesTab.tsx` l. 107 ne retire que des `depends_on`) ; case :
  Lia refusée après, Rémi accepté avant et après.

**Mineur 3 — RO laisse passer `proposals.accept` quand la cible est une réunion.** **Juste. Corrigé** : l'exception 3 exclut toute
acceptation (`meetings.acceptProposal` et `proposals.accept`, `catalog.ts` l. 202) ; `proposals.reject` d'une proposition dont l'objet est
de type réunion reste gardée ; case C7b étendue (Max, à qui l'essai donne « Accepter une proposition » sur le type réunion).

**Mineur 4 — L'état d'attente de RO est plus ouvert que la lettre des décisions.** **Juste. Corrigé par la seconde voie proposée** :
**RO attend les réponses** à Q-RO-IA et Q-DES-W, sans état d'attente ; RO-IA et RO-DES sont fondues dans RO, dont les exceptions 1 et 4
sont écrites option par option ; RO passe en fin de série d'`access/service.ts` (après ACC-3) pour ne retenir que T2a, T2c et ACC-4. La
première voie (appliquer la lettre en attendant) n'est pas retenue : avec le défaut `request`, elle retirerait à Carla et Tia la
modification de leurs propres actions, que l'option (a) ou (b) de Q-DES-W rendrait ensuite. Les deux questions restent neutres ; leurs
faits sont mis à jour (E2 ne change pas l'extraction ; aucune règle nouvelle n'est appliquée en attendant).

**Mineur 5 — dépendance d'ACC-2 à E2 non écrite ; FIP-b absente de la série d'`access/service.ts`.** **Juste. Corrigé** : ACC-2 dépend
d'E2 (en-tête, dépendances, case rejouée : un rattachement forgé n'ouvre pas l'action à Zoé) ; série du §3.2 : « … ACC-5 → FIP-b (si T1g-n
est intégrée) → ACC-3 → RO → T2a ».

**Constats de cette révision, hors relecture** [V]

- `providers/service.ts` : lignes relevées à la tête (contrôle de la source l. 670-673, différé l. 825-847, refus d'une proposition
  l. 900-906, avertissement l. 914) ; `recordings/service.ts` l. 1332 (et non l. 1331) pour l'appel de `providers.preview`.
- `links.delete` : l. 163-187 de `core/links.ts`, contrôle de service l. 169.
- Contrôle P-8 refait à 20 h 12 : mêmes arbres, mêmes 155 références ; aucun des symboles prévus (y compris `RESERVED_LINK_KINDS`) n'existe
  dans une branche ou un arbre.
- Estimations recalculées (§6) : 80,5 à 124,5 h.

**Ce qui n'est pas fait** [O] : aucune sonde nouvelle (B9, le saut au rejeu reçu et les gardes Obs et extracteur sont des essais à écrire,
non des faits sondés en v13, sauf ce que rev12 a relevé) ; la cible exacte de `proposals.accept` pour une création d'un type réunion est
déduite du catalogue, non sondée ; les fiches voisines peuvent encore changer leurs listes de tranches prêtes : la disjonction se refait au
moment A.

### Relecture d'architecte de la version 11 (2026-10-19) : deux défauts majeurs, cinq mineurs (réponses de la v12, conservées)

> Réponses écrites pour la v12. Ce qu'elles disent de l'exception 4 de RO « comme aujourd'hui jusqu'à Q-RO-IA », de la garde Carla, de
> RO-IA, de RO-DES, de la règle 3 d'E2 (contrôle tôt dans `prepare`) et d'ACC-1 prête est **dépassé par la v13** (réponses ci-dessus).

Vérifications faites à `4a291a08` (dépôt en lecture seule ; aucune sonde nouvelle ; sondes de la relecture lues dans
`…/scratchpad/rev-uc08v11/`). Les décisions du 19 octobre, prises entre la relecture et cette révision, changent le cadre de plusieurs
réponses : elles sont dites.

**Majeur 1 — RO-a tranche une partie de Q-RO par l'assistant, et aucune garde ne peut le voir.** **Juste. Corrigé.**

- Vérifié [V] : `providers.run` est une écriture de cible `project()` (`catalog.ts` l. 423) ; `recordings.extractActions` l'appelle
  (`recordings/service.ts` l. 1354) et chaque appel imbriqué passe les contrôles (`dispatcher.ts` l. 274-283) ; hors équipe, les propositions
  de l'assistant sont des écritures de service `proposals.create` (`providers/service.ts` l. 872-882) de cible `{ typeKey: action, objectId:
  sourceId }` (`core/proposals.ts` l. 203) ; **en équipe, l'extraction ne crée que des brouillons** (l. 822-847) et la publication passe par
  `recordingShares.publishProposals`, autre écriture de projet, avec `sourceId: null` (`catalog.ts` l. 457, `recordings/shares.ts` l. 908-918) :
  fait que la relecture ne citait pas, qui élargit le sujet. Rexia passe `providers.run` aujourd'hui [V : rev11b].
- Entre-temps, le propriétaire a répondu **Q-RO (b)** ; son texte ne nomme pas l'assistant, et l'option posée disait « Toute autre écriture suit
  D-UC08-2 ». Le propriétaire n'a donc pas choisi en connaissant l'effet sur l'extraction : la fiche **pose la question Q-RO-IA** (§4.4), neutre,
  avec les faits ci-dessus, au lieu de trancher.
- Corrigé :
  - **inventaire G1** : `providers.run`, `providers.preview`, `recordingShares.publishProposals`, `links.create` classés « canal rattaché, cible
    hors réunion » ; `recordings.extractActions` reste dans la classe « réunion » par sa cible (§1.3.1) ;
  - **RO, exception 4** : l'assistant pour sa réunion reste comme aujourd'hui jusqu'à Q-RO-IA ; la décision ne repose jamais sur `sourceItemId`
    pour ouvrir : `providers.run` est refusé **sauf** quand `sourceItemId` désigne une réunion que le compte écrit (décision à blanc de
    `meetings.createProposal`), ce qui ne fait que resserrer l'état d'aujourd'hui ; les écritures de service sont reconnues par la nature de
    l'opération (`kind: 'assistant'`, posée par le module, `providers/service.ts` l. 872, `recordings/shares.ts` l. 898), non par un paramètre ;
  - **garde avec un compte qui a l'assistant** : Rexia, ligne C10 (extraction et publication : même décision avant et après ; la case vérifie
    la création des brouillons et des propositions, pas seulement l'acceptation de l'appel, puisque les refus de propositions ne sont que des
    avertissements, `providers/service.ts` l. 900-906) ; `providers.run` sans source : refusé après, rouge à la tête ;
  - **faits et effets** : Q-RO-IA dit l'effet exact de (a) et (b) ;
  - **`assistants-projet-admin`** (AC-15, O-9) : effet de RO sur `providers.ask`, `askPropose` et `assistantProposals.publish` inscrit dans la
    tranche RO ; le cas RO-c d'O-9 disparaît (Q-PART (a)) ; à transmettre au moment A.

**Majeur 2 — E2 mal qualifié, et C-18 ne le ferme pas.** **Juste. Corrigé.**

- Vérifié [V] : `accept()` crée `produced_by` vers `sourceId` quel que soit `sourceKind` (`core/proposals.ts` l. 360) ; `guestsOf` en tire les
  invités (`meetings/guests.ts` l. 28) ; `guestReadGranted` accorde (`reach.ts` l. 135-146) ; le point ne filtre `produced` que pour `partial`
  (`authority.ts` l. 1851) ; rev11c : Gil lit l'élément créé par la proposition de Tia (`sourceKind: 'bidon'`). Relevé en plus : **un troisième
  chemin, direct** : `links.create` accepte le genre `produced_by` (aucun genre réservé, `core/links.ts` l. 122-140 ; `api/core.ts` l. 246) ; et
  `providers.run` prend un `sourceItemId` libre (l. 670-672).
- Corrigé : E2 est **requalifié en défaut de sécurité en lecture**, avec ses trois chemins et l'effet en écriture (§1.9) ; **C-18 révisé** :
  options portant sur la source et le lien eux-mêmes, jamais sur `sourceKind` ; l'affirmation « aucun écran ni module n'en dépend » est retirée
  (panneau des assistants, `MeetingProposalsPanel.tsx` l. 14 ; onglet des assistants, `AssistantsTab.tsx` l. 141-160) ; **tranche E2** écrite,
  prête dès le moment A fait ; effets sur FIP-a, M1-g, M7 dits (§1.9) ; **FIP-b placée après E2**, sinon elle porterait au point les documents
  rattachés par un tiers ; ligne C6c relevée dans l'essai partagé, refus exigé par l'essai propre d'E2.

**Mineur — preuve RO2 mal attribuée.** **Juste. Corrigé** (§1.5) : le fait « l'administrateur voit les propositions de Tia dans Copil » est
attribué à rev11 (Camille choisie), et non plus à RO2, dont le passage à l'administrateur a échoué (`api/access.ts` l. 262 ; méthode
`access.accounts`). **Fait relevé** : Rémi voit la proposition de Tia (« Action A TIA ») ; dit au §1.9 comme effet d'E2.

**Mineur — désignation de soi-même et interprétation I-c non dites.** **Juste. Corrigé.**

- I-k (§1.2) : la désignation est lue sur l'élément enregistré ; une cible `newItem` n'est jamais désignée ; essais RO : `items.create` d'une
  action avec `responsable: 'Tia'`, `items.update` qui ajoute « Tia », `proposals.create` d'une création avec ce champ : refusés.
- I-c est marquée [H] et **posée au propriétaire (Q-DES-W)**, neutre, avec l'effet exact de trois options ; RO la laisse comme aujourd'hui,
  figée par une garde (Carla), et RO-DES appliquera la réponse.

**Mineur — §6 : « aucune » attente pour T0, T8, T1e.** **Juste ; dépassé et corrigé.** T0 et T1e sont intégrées ; T8 est en cours de reprise ;
la colonne dit, pour chaque tranche prête, les choix du moment A qu'elle attend.

**Mineur — `managedDocuments` ne reproduit pas exactement `docContext`.** **Juste. Corrigé.** Critère réécrit (I-g) : le type existe dans la
méthode **et** (trait `document` **ou** ligne) ; fixture complétée (ligne dont le type a disparu → faux). Références corrigées à la tête :
`docContext` l. 1415-1424 (test l. 1422) après `sync-documents` T2b (la relecture citait l. 1235-1244 à `dfacd919`) ; tri de la liste :
`core/handlers.ts` l. 39 et `access/service.ts` l. 963.

**Mineur — effet de Q-RO (a) sur D-UC08-ACC omis.** **Juste ; sans objet par la décision.** Le propriétaire a répondu (b) : le créateur d'une
réunion de portée `partial` garde `meetings.setDesignatedAccess` (écriture de sa réunion, exception 3 de RO) ; ACC-1 l'essaie (Rémi choisit le
mode de sa réunion).

**Constats de cette révision, hors relecture** [V]

- `fuites-historique-listes` intégré (`e7c7ed4d`) : M1-f fermé ; lignes A5, A6, B4, C9, F1 devenues des gardes ; T1c n'attend plus de chantier ;
  `access/service.ts` libre : FRR devient prête.
- T0 et T1e intégrées ; T8 refusée au second tour (« limite du compte rendu sous-déclarée ») et en reprise : la limite du compte rendu est
  réécrite au §2.8 et dans le contenu attendu de T8.
- Q-VIS (a) sur un poste à copie demande une lecture servie par le point : tranche **ACC-9**.
- La parenthèse de Q-PART ne cite pas la lecture sous règle, que « le sens du code » range en `partial` : la fiche suit « au sens du code » (I-i).
- Fait voisin d'E2 gardé tel quel : l'écriture de service d'une création est décidée sur `objectId = sourceId` (`core/proposals.ts` l. 203) ; il
  est cité dans Q-RO-IA (cas Gus) et E2 ne le change pas.
- ACC-1 ne touche plus `access/service.ts` ni `types.ts` (le port du mode passe à ACC-2) : elle devient prête en parallèle de FRR et d'E2.

### Relectures précédentes (versions 6 à 10)

Réponses conservées dans la v11 du dépôt (`docs/conception/propositions-2026-10-17/uc08-visibilite.md` à `4a291a08`, §8) ; leurs numéros de
ligne sont ceux de leur époque (`c502f493` ou `dfacd919`). Celles qui parlent de RO-a, RO-b, RO-c, ACC-6, ACC-7, ACC-8, FIP-b « bloquée » ou des
questions Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES, Q-VIS, Q-ACC-W comme ouvertes sont dépassées par les décisions du 19 octobre (§4.2).

## Annexe — dernière relecture d'architecte (v14, 2026-10-19), texte reçu
Verdict : approuvée.
- **minor** : E2 (prête), règles 2 et 3 : le critère « le type porte le trait meeting dans la méthode du projet » n'est pas celui qui ouvre la lecture. `guestsOf` (meetings/guests.ts l. 25-43) prend tout `to_id` d'un lien `produced_by` et lit ses invités dans `meeting_participants`, sans regarder le trait. Or une migration de méthode peut retirer le trait d'un type conservé (EC-22, `core/contracts/entities.ts` l. 196-200 : « signalés, jamais bloquants. Les éléments et leurs données restent »). Dans ce cas, l'ancienne réunion garde ses participants et ouvre encore la lecture à ses invités, mais E2 la traite comme « pas une réunion » : la règle 3 ne demande plus qu'un `items.get` sur la source, et la règle 2 n'ajoute aucune décision. La phrase « un tel lien n'ouvre aucune lecture (… rempli pour une réunion seulement) » (§1.4, §3 règle 2, §8) est donc inexacte dans ce cas. Ce n'est pas bloquant : il faut un geste d'administration rare, E2 ne rouvre rien et resserre quand même. Correction : écrire la limite au §2.8 avec une case relevée dans `acces-rattachement-reunion`, ou aligner le critère des deux règles sur le port `meetingGuests` (`modules/types.ts` l. 445-454).
- **minor** : E2 : la règle 1 refuse `links.create` de genre `produced_by` « pour tout compte », sans condition de mode, alors que la liste fermée des capacités dit « Inchangés : … tout le mode individuel ». Il faut trancher : soit la règle 1 ne vaut qu'en équipe, soit on retire « tout le mode individuel » et on ajoute la case. Aucun essai ni écran actuel ne crée ce genre par l'API (vérifié par grep), donc rien ne casse. Par ailleurs, la règle 2 ne dit pas quelle opération porte sa décision à blanc : le paragraphe « opération de la décision à blanc » n'est écrit que pour la règle 3. Il faut y renvoyer explicitement.
- **minor** : ACC-1a : `designationFieldsOf` est déclarée `ReadonlyMap<string, readonly string[]>`, mais l'essai attend `designationFieldsOf(simple 1.3.0) = { action: ['responsable'] }` exactement, une forme d'objet. Il faut choisir une seule forme (Map ou objet) dans la signature et dans la case. Le fond est exact : à la tête, le type action de `simple-1.3.0.ts` n'a qu'un champ `person` (`responsable`, l. 31).
- **minor** : E2-b (en file, non prête) : `prepare` (providers/service.ts l. 670-673) contrôle `sourceItemId` avant le contrôle prévu, placé après l. 709. Il rend `NOT_FOUND` pour une source inconnue et `VALIDATION` pour une source d'un autre projet, l'aperçu compris. La promesse « même décision, même message » (aucun oracle d'existence, §2.6) ne vaut donc pas sur ce chemin. Il faut l'écrire comme limite ou la traiter dans E2-b.
- **minor** : Fiches voisines et P-8 : la copie de `sync-documents` dans patches20 est désormais en v13 (21 h 11), alors que la fiche cite la v12. En v13, T3a touche aussi `modules/sync/service.ts` et T1c passe après T3a. Ni la description de T3a au §1.6 ni la ligne `modules/sync/service.ts` du §3.1 (série avant ACC-9) ne nomment T3a sur ce fichier. Aucun effet sur E2 ni sur ACC-1a : le §3.3 de `sync-documents` v13 les déclare sans fichier commun. Côté arbres, `/dev/shm/rel-cf-E1b/tree` n'existe plus et `/dev/shm/rel-cf-CF0/tree` est apparu (583f3d9c, connecteurs seulement) : le P-8 est à refaire au moment A, comme la fiche le prévoit.

Synthèse du relecteur : Relecture hostile de uc08-visibilite v14, à la tête fcb702ee. La consigne disait 4a291a08, mais `git log` donne fcb702ee : les trois tranches documentaires, T8 comprise, y sont déjà intégrées. Le dépôt n'a pas été modifié. Fiche : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches20/fiches/uc08-visibilite.md

**Résultat : approuvée.** Les deux tranches déclarées prêtes (E2 et ACC-1a) le sont réellement. Il reste cinq défauts mineurs, aucun bloquant ni majeur.

**Décisions**
- Celles du 18 octobre (`docs/DECISIONS.md` l. 91-146) et du 19 octobre (l. 148-169) sont citées mot pour mot : D-UC08-*, D-SD-8, D-SD-2, I-3, D5, D9, et Q-RO à Q-ACC-W.
- Les options (b) de Q-RO et de Q-DES telles que posées sont exactes (`DECISIONS_A_PRENDRE.md` l. 713 et l. 750).
- Q-RO-IA et Q-DES-W sont posées de façon neutre, étayées par les faits, et ne bloquent que RO.

**Défauts de la relecture de la v13, contrôlés dans le code**
- Le majeur est corrigé :
  - la cible de `links.delete` se résout bien au lien, sans type (`targets.ts` l. 154-157) ;
  - une portée de type ne couvre jamais un lien (`decision.ts` l. 59) ;
  - la règle 2 resserre sans rien ouvrir ;
  - Rémi est relevé « refusé avant et après » ; les gardes sont Rémi-L et l'administrateur ;
  - l'extracteur reçoit « Créer une proposition ».
- Les relevés v14.txt et rev13.txt confirment chaque garde. `/dev/shm/uc08v14` est bien retiré.
- Les cinq mineurs sont traités : E2-b en file, cas « toId pas une réunion », nature `'meeting'` comme `addAgendaPoint`, égalité stricte de `eq` (`conditions.ts` l. 63-67), T8 décrite telle qu'intégrée, registre l. 491-492.

**Références vérifiées**
Une soixantaine de références fichier:ligne sont exactes, notamment :
- `core/proposals.ts` l. 140-143, 200-205 et 360 ;
- `core/links.ts` l. 122-187 ;
- `core/handlers.ts` l. 195-196 ;
- `session.ts` l. 335-351 (`checkServiceWrite`, `authorizeServiceWrite`, `callInfo` avec `replaySource`) ;
- `access/service.ts` l. 598-631 (seule une règle de lecture est sautée au rejeu reçu) ;
- `meetings/service.ts` l. 614-633 ;
- `catalog.ts` l. 192, 258, 422-492 ;
- `call-context.ts` l. 17 ;
- `service-writes.ts` l. 36 et 40.

Les contrôles d'E2 tournent bien au point (rejeu `source: 'point'`, `authority.ts` l. 746) et sont sautés au rejeu reçu (`sync/service.ts` l. 2951). L'essai à deux postes peut donc échouer si l'on retire ce saut. Les sommes d'estimation sont justes (82 à 127 h).

**Disjonction**
- J'ai lu les listes de fichiers de `ap-T0` (assistants v8), de `sync-documents` v13 (T2c, T3a, T1c) et les arbres réels de CF0 et CF-E1b (44 et 4 fichiers, connecteurs et fournisseurs seulement).
- Aucun ne touche `core/handlers.ts`, `core/proposals.ts` ni `src/core/access/designation.ts`.
- Aucun symbole prévu n'existe dans les 157 références (`git grep`).
- Aucun appelant, essai ou écran ne crée par l'API un lien `produced_by` ni ne passe une `sourceId` non nulle en équipe. Hors propositions de réunion et assistant direct, toutes les `sourceId` sont nulles (messagerie, extensions, publication).

**Défauts mineurs**
1. E2, règles 2 et 3 : le critère « trait meeting » diffère de celui de `guestsOf`, qui lit les participants. Après le retrait du trait par une migration de méthode (EC-22), l'ancienne réunion ouvre encore la lecture à ses invités. À écrire comme limite ou à aligner sur le port `meetingGuests`.
2. E2, règle 1 : elle vaut aussi en mode individuel, ce qui contredit « tout le mode individuel inchangé ». La règle 2 ne dit pas quelle opération porte sa décision à blanc.
3. ACC-1a : la signature rend une Map, mais l'essai attend un objet.
4. E2-b (en file) : `prepare` répond `NOT_FOUND` ou `VALIDATION` avant le contrôle prévu, ce qui laisse un oracle d'existence.
5. `sync-documents` est maintenant en v13 (T3a touche aussi `sync/service.ts`), et un arbre de relecture de CF0 est apparu : le P-8 est à refaire au moment A.

**Non fait par moi :** aucune sonde nouvelle. Le cas du trait retiré est établi par la lecture du code, pas par une sonde.
