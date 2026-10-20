> **Proposition de conception, révisée le 2026-10-19 selon les décisions du propriétaire des 18 et 19 octobre 2026.** Statut : **approuvée par la relecture d'architecte du 2026-10-19 (v16)**, 8 défaut(s) mineur(s) en annexe, à reprendre à la prochaine révision.
> Tranches déclarées prêtes par la fiche : T8-b; RO-1. Questions au propriétaire : 2 (voir [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md)). Les sondes citées sous `/tmp` et `/dev/shm` ne sont pas conservées.

> **Proposition de conception, version 16, révisée le 2026-10-19 vers minuit selon les décisions Q-RO-IA (a) et Q-DES-W (b)
> du propriétaire** (`docs/DECISIONS.md` l. 171-176) **et la relecture du tour 1 de la v15** (non approuvée : deux défauts majeurs
> sur RO-1, cinq mineurs). Statut : **non approuvée, à relire (tour 2 de la reprise de RO)**. Tête de la consigne : `b1806751` ;
> **tête réelle lue : `12395101`** (quatre commits de plus : `cf-CF0` et `cf-E1b` intégrées, moment A de `ap-T0` ; aucun fichier de
> `src/` ni de `tests/` cité par cette fiche n'y change, §1.6). Tranches intégrées : T0, T1e, T8. En construction : E2, ACC-1a
> (troisième vague du registre). **Prêtes : T8-b, RO-1** (§3.3), RO-1 refaite. **Nouvelle : RJ** (rejet d'une proposition de
> réunion décidé sur la réunion, manque M9 relevé par la relecture), en file derrière `ap-T0` (`catalog.ts`). RO-2 en file ; elle
> attend aussi deux questions au propriétaire (**Q-RO-SH**, **Q-DES-DOC**, §4.4). Les chemins sous `/tmp` et `/dev/shm` désignent
> des sondes ou des arbres de session, non conservés dans le dépôt.

# Fiche de conception `uc08-visibilite`, version 16 : UC-08, ce que les vues respectent des droits

Révision de la v15 (tour 1, non approuvée ; texte de travail gardé hors dépôt :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/uc08v15t2/uc08-visibilite.v15-tour1.md`),
elle-même révision de la v14 (approuvée le 2026-10-19, dans le dépôt : `docs/conception/propositions-2026-10-17/uc08-visibilite.md`).
Rédigée le 2026-10-19 vers minuit en lecture seule : le dépôt n'a pas été modifié. **Trois sondes nouvelles** (§1.5 : `t2-RJ`,
`t2-RO1`, `t2-suites`) dans une archive de `c48c2955` sous `/dev/shm`, retirée ensuite ; chaque fichier:ligne nouveau a été relu à
la tête (`grep -n`, `sed -n`).

**Base de cette révision.**

- **Tête réelle : `12395101`** (« Registre : moment A de ap-T0 »). Depuis `b1806751` (tête de la consigne) : `5b6cd1a6` (CF0) et
  `43d0b2ad` (CF-E1b) changent les connecteurs, `ProvidersPage.tsx`, `contracts/api/connectors.ts` et une entrée de
  `tests/unit/migrations-frozen.test.ts` ; `c48c2955` et `12395101` changent `docs/` (contrats, statut, registre). [V : `git diff
  --stat b1806751 12395101 -- src/core/access src/backend/modules/{access,meetings,recordings,core,providers,documents,sync}
  src/backend/{workspace,api,sync-server} docs/guide tests/unit/guide-limites-uc08.test.ts` vide ; `docs/DECISIONS.md` et
  `DECISIONS_A_PRENDRE.md` inchangés.] Toute référence « fichier:ligne » de `src/` vérifiée à `4a291a08`, `fcb702ee` ou `b1806751`
  dans cette fiche vaut donc à `12395101`.
- **Intégrées de cette fiche** : **T0** (`0489843f`), **T1e** (`53108180`), **T8** (`989041f2`). **En construction** (registre
  l. 503-519, troisième vague) : **E2** et **ACC-1a**, avec `sd-T2c` et `sd-T3a` de la fiche `sync-documents` (finitions dans
  `.claude/worktrees/wf_51026898-fa3-1` à `-4`, à `b1806751`). **Quatrième vague** (registre l. 521-535) : **`ap-T0`** lancée
  (`wf_7a5f0ca1-042-1`, à `12395101`) ; elle tient `src/core/access/catalog.ts` (« aucune autre tranche dessus », AC-6) et
  `providers/service.ts`. `cf-CF0` et `cf-E1b` sont intégrées.
- **Contrôle P-8** refait le 2026-10-19 à 23 h 50 (§1.6).

**Légende.** **[V]** vérifié (fichier et ligne à `12395101`, commande, ou sonde nommée avec sa base) ; **[D]** décision du
propriétaire, citée mot pour mot ; **[C]** choix de la coordination (réversible, R-42) ; **[H]** hypothèse ou interprétation ;
**[P]** proposition de cette conception ; **[O]** point ouvert.

## 0. Synthèse

1. **D'où vient la phrase.** STATUS (l. 55) dit « vérifié (Linux), hors visibilité réglée par vue ou par champ ». La phrase
   réunit des manques réels face aux décisions (M1, M2, M3, M7, M8) et des droits par champ ou par vue (M6), écartés pour
   l'instant (D-UC08-5, D-UC08-6).
2. **Les décisions du 19 octobre au soir, pour cette fiche** [D] (texte exact au §1.1) :
   - **Q-RO-IA (a)** : le rédacteur de réunion de portée partielle fait extraire par l'assistant les actions de la transcription de
     sa réunion et publie ces propositions selon ses rôles ; il ne les accepte pas ; **toute autre demande à l'assistant lui est
     refusée** ;
   - **Q-DES-W (b)** : sur une action où il est désigné, le compte de portée partielle **modifie les champs et change l'état selon
     ses rôles, mais ne supprime ni ne crée** ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne
     lit pas l'action.
   Elles s'ajoutent à celles du 18 octobre et du 19 octobre (Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES, Q-VIS, Q-ACC-W), déjà appliquées.
3. **Ce que la v16 change** (relecture du tour 1 de la v15, §8) :
   - **RO-1 refaite** (prête) : la règle reste une fonction pure (`src/core/access/partial-write.ts`), mais chaque exception est
     désormais bornée par une **liste fermée de méthodes** écrite dans le fichier (`MEETING_WRITES`, `DESIGNATED_WRITES`,
     `ACCEPTANCES`, `CALL_MEETING_METHODS`, envoi de l'extraction, écriture de service de la publication) ; une méthode hors des
     listes est refusée au compte de portée `partial` (refus par défaut, R-21). L'aperçu (`partialWritePreview`) se calcule sur les
     mêmes listes, et l'essai de cohérence a un seul énoncé, vérifié par une sonde sur le catalogue réel : **0 capacité incohérente
     sur 88** d'écriture ou d'administration visant un projet (38 « partielles », 50 « refusées ») ; les deux mutations relevées par
     la relecture (règle des réunions ou règle de la publication sans liste) donnent 50 et 84 incohérences [V : sonde `t2-RO1`] ;
   - **la réunion d'une proposition de réunion est reconnue** : RO-1 reçoit, pour les méthodes `meetings.*` dont la cible est une
     partie de réunion, la réunion que rend le module des réunions (`resolvesToMeeting`) ; le rejet d'une proposition de sa réunion
     n'est donc plus refusé par la lecture seule (défaut majeur 1) ;
   - **manque M9, relevé par la relecture et vérifié** : aujourd'hui, un rédacteur des réunions qui n'écrit pas tout le projet (Rémi,
     portée type « réunion ») ne peut pas rejeter une proposition de sa réunion, parce que la cible de `meetings.rejectProposal` est
     résolue par l'historique de la proposition, sans type [V : sonde de relecture, et `t2-RJ`] ; Q-RO (b) lui garde pourtant « rejeter
     une proposition ». **Tranche nouvelle RJ** : une ligne du catalogue (`entity()` → `moduleEntity()`), essayée par la sonde
     `t2-RJ` (Rémi et un compte limité à la réunion passent ; un compte d'une autre réunion et Tia restent refusés ; l'acceptation
     ne change pas ; 21 fichiers d'essais existants verts) ; **en file derrière `ap-T0`**, qui tient `catalog.ts` ;
   - **T8-b** (prête) : texte reformulé pour que « conçu, non disponible » porte sur les **restrictions** (refus de toute autre demande
     à l'assistant ; ni suppression ni création), pas sur ce qui est déjà permis selon les rôles (mineur de la relecture) ;
   - **dépendants mis à jour** : RO-2 (calcul de `targetIsMeeting` avec le module, `callMeeting` limité à `CALL_MEETING_METHODS`,
     gardes de rejet de Rémi et de Max, après RJ et après ACC-1a) ; **ACC-1b** ajoute `meetings.setDesignatedAccess` à `MEETING_WRITES`
     (série de `partial-write.ts`) ; **ACC-3** range sa demande d'accès dans une liste propre ; matrice C7b ;
   - **interprétations signalées au propriétaire** (§4.5, sans question bloquante) : la transcription n'est pas une demande à
     l'assistant (I-l) ; le rejet d'une proposition de réunion suit le droit d'écrire la réunion pour tout compte (I-n, effet de RJ) ;
   - **mineurs** : `ACCESS_RULES` situé (`access/service.ts` l. 97) et l'essai unitaire nommé sur `buildRules(API_MODULE_PARAMS)` ;
     « ACC-1a (intégrée) » corrigé ; référence de Q-RO-SH corrigée (`requireAuthor`, `recordings/shares.ts` l. 669).
   - Restent de la v15 : **deux questions au propriétaire** (§4.4), **Q-RO-SH** (partage de la transcription de sa réunion) et
     **Q-DES-DOC** (documents liés à une action désignée), qui ne retiennent que RO-2 et la partie documents d'ACC-2.
4. **Manques restants** :
   - **M1-d** (réponses de la réunion) : FRR ; **M1-g** (invité sur le poste détenteur) : FIP-a, FIP-b ;
   - **M2** (vue partielle sur le poste détenteur) : T1a, T1b ; **lecture seule imposée par le noyau** : RO-1, RO-2 ;
   - **M3** : sauf E2 (§1.9, en construction) ; **M7** : lien direct seulement ; **M8** (personne désignée) : ACC-1a (en
     construction), ACC-1b, ACC-2 à ACC-5, ACC-9 ;
   - **M9** (rejet d'une proposition de sa réunion par un rédacteur qui n'écrit pas tout le projet) : RJ ;
   - **E1** (écriture sans lecture) : à la coordination (C-11) ; **E2** : tranches E2 (en construction) et E2-b ;
   - **fermés** : **M1-e** (T1e) et **M1-f** (`fuites-historique-listes`, `e7c7ed4d`) ; **M6** : limites écrites (T8).
5. **Tranches** (liste unique, §3.3) :
   - **intégrées** : T0, T1e, T8 ; **en construction** : E2, ACC-1a ;
   - **prêtes**, dans l'ordre, fichiers disjoints entre elles, des tranches en construction ou prises au registre (dont `ap-T0`) et
     des tranches prêtes des fiches voisines :
     1. **T8-b** (guides : Q-RO-IA, Q-DES-W) : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`,
        `tests/unit/guide-limites-uc08.test.ts` ;
     2. **RO-1** (règle pure de la lecture seule) : `src/core/access/partial-write.ts` (nouveau),
        `tests/unit/acces-lecture-seule-regle.test.ts` (nouveau) ;
   - **en file derrière une tranche d'une autre fiche** : **RJ** (après `ap-T0`, en construction, `catalog.ts`) ; **FRR** (après
     `sd-T3a`, en construction) ; **ACC-1b** (après `ap-T0`, `sd-T1c` et RJ sur `catalog.ts`, et après RO-1) ; **E2-b** (après E2, en construction, et
     `ap-T0`) ;
   - **en file** : FIP-a, **RO-2** (après RJ ; attend aussi Q-RO-SH et Q-DES-DOC), T1a, T1b, T1c, T1g-n, T1g-e, ACC-2 (attend aussi
     Q-DES-DOC), ACC-5, FIP-b, ACC-9, ACC-3, T2a, T2b, T2c, T3, ACC-4 ;
   - **bloquée** : aucune ; **supprimées** : T4, T5, T6, T7, RO-c, ACC-6, ACC-7, ACC-8, RO-IA, RO-DES ; **RO** (v14) coupée en RO-1 et
     RO-2.
6. **Questions au propriétaire** (§4.4) : **Q-RO-SH**, **Q-DES-DOC** ; Q-RO-IA et Q-DES-W sont tranchées. Interprétations signalées
   sans question (§4.5) : I-i, I-l, I-n.
7. **Statut proposé pour STATUS** [P], dans les mots de la légende des guides (`docs/guide/README.md` l. 29 : « Conçu, non
   disponible ») : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec manques M1-d, M1-g, M2,
   M7, M8, M9 et E2 » ; lecture seule du lecteur partiel sur le poste détenteur, rédacteur partiel (Q-RO, Q-RO-IA), actions désignées
   (Q-DES-W) et accès des personnes désignées : « conçu, non disponible (décidé les 18 et 19 octobre 2026) » ; copie partielle reçue en
   lecture seule « vérifié (Linux) » (e2e `copie-partielle.spec.ts`) ; granularité par champ « non prévue pour l'instant
   (D-UC08-5) » ; vue réservée à des rôles « non prévue pour l'instant (D-UC08-6) » ; limites écrites dans les guides (`989041f2`,
   puis T8-b). Ligne écrite par la coordination à l'intégration (C-4) ; elle remplace « Reste : visibilité ou modification réglée
   par vue ou par champ, absente (granularité attendue non tranchée : hypothèse) » de STATUS l. 55.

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
- **[D] D-17** (`docs/DECISIONS.md` l. 25) : « Audio et transcription engagés, fournisseur non figé (R-04) ; […] assistants
  facultatifs, fournisseur au choix (R-19) » : transcription et assistants sont deux familles distinctes (I-l).
- **[C] REP-20261009-2200-K-U-VUE-PARTIELLE** : « lecture partielle d'un projet » ⇔ `projectReach(...) === 'partial'` (point 1) ;
  `projects.get` réduit, `items.list` filtré, « Jamais une écriture » (point 2) ; écrans en lecture seule, « Aucun bouton de
  création ni d'écriture ». Construit [V] : la vue « copie » seulement. Non construit : le cas « rules ».
- **[C] REP-20261008-1700-K-L3** point 4 : permission dérivée « invité », « portée `object`, ni rôle ni attribution
  enregistrés, fournie par le port `guestsOf` du module des réunions ».
- **Limite écrite dans l'aperçu des droits** (`access/service.ts` l. 103-112, `ACCESS_NOTICES`) : un compte « en écriture seule, ou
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
- **[D] Arbitrages du 19 octobre 2026 au soir** (`docs/DECISIONS.md` l. 171-176, « Réponses données dans la conversation le
  19 octobre 2026 au soir (`DECISIONS_A_PRENDRE.md` §8) »), mot pour mot :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO-IA | « (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est refusée. » |
  | Q-DES-W | « (b) : sur une action où il est désigné, un compte de portée partielle modifie les champs et change l'état selon ses rôles, mais ne supprime ni ne crée ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne lit pas l'action. » |

  Options telles que posées (`DECISIONS_A_PRENDRE.md` §8) : Q-RO-IA (a) (l. 891) : « Garder l'extraction pour sa réunion :
  l'extraction, l'envoi qu'elle fait à l'assistant et la publication des brouillons d'une transcription de sa réunion restent
  permis selon ses rôles ; toute autre demande à l'assistant lui est refusée. Les propositions publiées paraissent dans les
  propositions du projet, sans rattachement à la réunion (sourceId: null, recordings/shares.ts l. 913). » ; Q-DES-W (b) (l. 901) :
  « Ses rôles, sans supprimer ni créer : il modifie les champs et change l'état ; le mode read_write ouvre la même chose à qui ne lit
  pas l'action. Carla modifie ses actions mais ne les supprime plus. »

### 1.2 Ce que les textes disent, et les interprétations restantes

**Ce qui découle des textes** [D] :

- Un compte ne reçoit que ce qu'il lit (UC-08, R-21). Sur son poste, une personne à accès partiel reçoit sa partie, en lecture
  seule (Q-10 (ii)) ; **sur tout poste**, un compte de portée partielle au sens du code est en lecture seule imposée par le
  noyau (D-UC08-2, Q-PART (a)), avec trois exceptions décidées :
  - **sa réunion** : il garde les écritures de sa réunion et le rejet des propositions ; **aucune acceptation** (Q-RO (b)) ;
  - **l'assistant pour sa réunion** : il fait extraire les actions de la transcription de sa réunion et publie ces propositions
    selon ses rôles ; **toute autre demande à l'assistant lui est refusée** (Q-RO-IA (a)) ;
  - **ses actions désignées** : il en **modifie les champs et en change l'état selon ses rôles ; il ne supprime ni ne crée**
    (Q-DES-W (b)).
  *Ce n'est pas encore le comportement du code* : le noyau accepte les écritures d'un lecteur partiel selon ses rôles [V : W2, RO1,
  RO2 ; `check()` inchangé, `access/service.ts` l. 720-816]. Tranches RO-1 et RO-2. **Et l'une des écritures gardées manque déjà
  aujourd'hui** (M9) : un rédacteur des réunions qui n'écrit pas tout le projet ne peut pas rejeter une proposition de sa réunion
  par `meetings.rejectProposal` (cible résolue sans type, §1.3.1) [V : sonde de relecture `sonde-ro1-rejet`, sonde `t2-RJ`]. Tranche RJ.
- Le mode « lecture + modification » (`read_write`) ouvre la même chose (champs et état, ni suppression ni création) à une personne
  désignée qui ne lit pas l'action (Q-DES-W (b)) : tranche ACC-2.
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
  l. 49 : « v1 : nom libre ») d'un élément dont le type porte le trait `action`, comparé comme la règle « @moi » (`bindMe`,
  `decision.ts` l. 81-95, puis `eq` à l'égalité stricte, `core/domain/conditions.ts` l. 63-67), **sans normalisation**. Méthode
  fournie [V] : type « action », trait `action` (`simple-1.3.0.ts` l. 27), champ `responsable` (l. 31) ; le type « décision » et son
  champ `decideur` (l. 88) ne désignent pas. Fonctions `designationFieldsOf(method)` et `designatedOn(item, accountName, method)`
  (ACC-1a, en construction).
- **I-k. Valeurs lues pour la désignation** [P] : la désignation est lue sur les valeurs **enregistrées** de l'élément existant visé
  (`lookup.item(objectId)`, `{ projectId, typeKey, subject: { title, state, fields } }`, `core/access/targets.ts` l. 69 ;
  `access/service.ts` l. 434-439), jamais sur les valeurs de l'appel ni sur `target.subject` (valeurs **proposées** pour une cible
  `proposal` d'une création ou `newItem`, `targets.ts` l. 171, l. 183-187). Une cible sans `objectId` (création) n'est jamais une
  action désignée ; une modification qui ajoute son nom à une action non désignée est refusée (la décision porte sur l'état avant
  l'appel).
- **I-c. Écritures sur une action désignée** [D Q-DES-W (b) ; P pour la traduction en méthodes] :
  - « modifie les champs » = **`items.update`** (`catalog.ts` l. 185 ; titre, champs et phase de rattachement, `api/core.ts`
    l. 218-225) pris en entier : il n'y a pas de droits par champ (D-UC08-5 (A)) ;
  - « change l'état » = **`items.transition`** (`catalog.ts` l. 187), dérogation comprise si ses rôles la permettent ;
  - « ne supprime ni ne crée » : **`items.delete`** (l. 188), **`items.restore`** (l. 189, qui ramène un élément supprimé : rangé avec
    la suppression [P]), `items.create` (l. 184) et toute création refusés (une création n'a pas d'`objectId` : jamais une action
    désignée, I-k ; la création d'un élément **de type réunion** reste « planifier » sa réunion, I-o) ;
  - **toute autre écriture dont la cible est l'action** est refusée : `proposals.create` d'une modification de l'action (il la
    modifie directement), liens (`links.*`, cible projet ou lien), documents [P : lettre de la décision, qui énumère ce qui est
    permis] ;
  - « selon ses rôles » : la règle de lecture seule **ne fait que ne pas refuser** ces deux méthodes ; la décision ordinaire (rôles,
    règles, permissions dérivées) décide ensuite, inchangée ;
  - désignation lue sur l'action enregistrée (I-k), que le compte la lise ou non ; s'il ne la lit pas, ses rôles ne la couvrent en
    général pas, et seul le mode `read_write` (ACC-2) l'ouvre.
- **I-d. Administrateur et créateur** [C, C-12] : le créateur choisit le mode à la création ; l'administrateur fixe le défaut de
  l'équipe et peut le changer sur toute réunion ; le dernier choix vaut, journalisé.
- **I-e. L'invité** garde « un intitulé neutre » pour les points repris (Q-3) ; alignement sur le lecteur : [O], sans tranche.
- **I-f. « Modifier » en mode `read_write`** [D Q-DES-W (b) pour l'action : « la même chose » que I-c] : `items.update` et
  `items.transition` de l'action ; ni suppression ni création. **Documents liés** : ce que « modifier » y ouvre (champs et état
  seulement, ou aussi une nouvelle version) n'est dit par aucune décision : **question Q-DES-DOC** (§4.4), qui ne touche que RO-2 et
  ACC-2.
- **I-g. Document produit** [D Q-DOC (a) pour la règle ; P pour la définition] : objet lié par `produced_by` à la réunion que le
  module des documents traite comme un document géré, **exactement au critère de `docContext`** (`documents/service.ts`
  l. 1415-1424 ; test l. 1422) : le type existe dans la méthode du projet, **et** il porte le trait `document` **ou** l'objet a une
  ligne `document_details`. Lu par un port du module des documents (`managedDocuments`, FIP-a). Le même critère définit un
  « document lié » à une action (lien `links` entre l'action et un document géré).
- **I-h. Mode « demande »** [D Q-VIS (a)] : référence et titre de l'action, dans « Mon travail », avec la demande d'accès ; [P] le
  nom du projet n'est rendu que si le projet figure dans la liste du compte, sinon « (projet non visible) » (`MASKED_PROJECT`,
  `access/service.ts` l. 118).
- **I-i. « Portée partielle au sens du code »** [D Q-PART (a)] : `projectReach(...) === 'partial'` (`reach.ts` l. 54-83). Le code y
  range aussi la lecture **sous règle** couvrant le projet (l. 67-76) ; la parenthèse de la décision (« lecture limitée à un type ou à
  des objets ») ne la cite pas. **La fiche suit les mots « au sens du code »** [H] : Carla et Lou (« @moi ») sont en lecture seule ;
  Basile (« Lire un projet », portée `entire`) et Pia (portée `none`) gardent leurs rôles. Si le propriétaire entendait exclure la
  lecture sous règle, une ligne du prédicat de RO-2 change.
- **I-j. Assistant pour sa réunion** [D Q-RO-IA (a) ; P pour la traduction en méthodes] :
  - « faire extraire […] les actions de la transcription de sa réunion » = **`recordings.extractActions`** (`catalog.ts` l. 492),
    dont la cible se résout à la réunion de la transcription (`moduleEntity('transcriptId')` → `{ projectId, objectId: meeting_id }`,
    `recordings/service.ts` l. 1403-1406), **et son appel imbriqué `providers.run`** (`recordings/service.ts` l. 1354), reconnu par la
    **méthode de premier niveau de l'opération** (`callInfo().method`, `workspace/session.ts` l. 182, et `depth` > 0, l. 183 ; un appel
    imbriqué hérite de l'opération du premier niveau, `api/dispatcher.ts` l. 206 ; les contrôles s'exécutent dans ce contexte,
    l. 276-278), jamais par un paramètre du client ;
  - « publier ces propositions » = **`recordingShares.publishProposals`** (`catalog.ts` l. 457, cible `project()`) et ses écritures de
    service `proposals.create` (opération `kind: 'assistant'`, `recordings/shares.ts` l. 897-898 ; `sourceId: null`, l. 913) ;
    « ces » = les brouillons d'une extraction d'une transcription **de sa réunion** : vérifié à l'origine, où l'extraction est connue
    (ligne `recording_extractions`, table propre au poste, `recordings/index.ts` l. 52-57 ; relue à l'origine seulement,
    `recordings/shares.ts` l. 878-892) ; **au point, les brouillons et la transcription n'existent pas** (aucune table propre au poste
    n'y voyage) : la publication y est décidée par sa méthode et les rôles (limite, §2.8) ;
  - « selon ses rôles » : décision ordinaire inchangée (« Envoyer une demande à un assistant » sur le projet pour l'appel imbriqué,
    note `EXTRACTION_NOTE`, `catalog.ts` l. 93 ; « Créer une proposition » sur chaque type visé pour la publication) ;
  - « toute autre demande à l'assistant lui est refusée » : `providers.run` appelé directement (onglet des assistants), **même avec
    une réunion source qu'il écrit** ; `providers.run` imbriqué dans une autre opération ; les demandes prévues par la fiche
    `assistants-projet-admin` (`providers.ask`, écriture sur le projet, et `providers.askPropose`, `assistantProposals.publish`).
    Les lectures qui n'envoient rien (`providers.preview`, `recordings.previewExtraction`, `providers.askPreview` prévue) ne sont pas
    des demandes [P]. `providers.test` (cible l'espace, aucune donnée du projet, `catalog.ts` l. 421) est hors du prédicat de RO
    (cible hors du projet) [P].
- **I-l. Transcription** [H, signalée au propriétaire sans question bloquante, §4.5 ; appui : D-17] : transcrire un enregistrement
  (`recordings.transcribe`, `catalog.ts` l. 491, cible résolue à la réunion ; appel imbriqué `providers.transcribe`, « toujours
  permis », l. 425-430) n'est pas une demande à l'assistant au sens de Q-RO-IA : écriture de sa réunion (« tenir »), gardée. Elle
  garde un envoi : l'audio de sa réunion part chez le fournisseur de transcription choisi (D-17 : « Audio et transcription engagés,
  fournisseur non figé (R-04) », famille distincte des assistants). Si le propriétaire range la transcription parmi les demandes à
  l'assistant, `recordings.transcribe` sort de `MEETING_WRITES` (une ligne de RO-1) et la ligne C8 change.
- **I-m. Partage d'une transcription ou de l'audio de sa réunion** [O, **question Q-RO-SH**, §4.4] : `recordingShares.publish`,
  `requestGrant` (`catalog.ts` l. 442-443, cible `project()`), `preview` (l. 467, résolue au projet, `recordings/service.ts`
  l. 1439-1442), `stop`, `purge` (l. 444-445, résolues au projet, l. 1434-1437) ne sont nommés ni par Q-RO ni par Q-RO-IA ; leur cible
  est le projet. À la lettre (« Toute autre écriture suit D-UC08-2 »), ils seraient refusés ; ils publient pourtant le contenu de sa
  réunion. RO-2 attend la réponse.
- **I-n. Rejet d'une proposition de réunion** [D Q-RO (b) pour le compte de portée partielle ; H pour les autres comptes, signalée au
  propriétaire sans question bloquante, §4.5] : Q-RO (b) range « rejeter une proposition » parmi « les écritures de sa réunion ».
  La fiche en tire que le rejet d'une proposition **d'une réunion** (`meetings.rejectProposal`) se décide sur **la réunion**, comme
  ses autres écritures, et non sur la proposition : c'est la tranche RJ (cible résolue par le module des réunions). Effet pour un
  compte qui n'est pas de portée partielle : un compte qui lit tout le projet mais n'écrit que les réunions (ou une seule réunion)
  pourra rejeter les propositions de ces réunions, ce qui lui est refusé aujourd'hui [V : `t2-RJ`, comptes Obj1 et Rémi]. Rien
  d'autre ne change : l'acceptation (`meetings.acceptProposal`, `catalog.ts` l. 259) garde sa cible, et le rejet par l'onglet des
  propositions (`proposals.reject`, l. 203) reste décidé sur l'élément visé.
- **I-o. Écritures de sa réunion, liste fermée** [D Q-RO (b) ; P pour la liste] : « planifier, tenir, préparer et publier le compte
  rendu, rejeter une proposition » = les méthodes dont la cible est la réunion ou une de ses parties : les écritures `meetings.*`
  sauf l'acceptation (18), les écritures `recordings.*` dont la cible est une réunion (11 : capture, accord, import, transcription,
  extraction), `items.create`, `items.update`, `items.transition`, `items.delete`, `items.restore` d'un élément de type réunion,
  `proposals.create` et `proposals.reject` d'un élément de type réunion (liste exacte : RO-1, `MEETING_WRITES`). Une autre méthode
  dont la cible serait par hasard une réunion (un document, un lien, un connecteur) n'est pas une écriture de sa réunion : refusée.

**Points laissés ouverts** [O] : E1 (C-11) ; invité sur un poste partagé (M7, lien direct) ; écrans de la réunion dans la vue
partielle ; alignement de l'invité (I-e) ; publication de brouillons extraits par un autre compte du même poste (constat E3, §1.10).

### 1.3 Exigences et état

| N° | Exigence | Source | État à `12395101` |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08, R-21 [D] | **Non tenu** : M1-a, b, c, e, f fermés ; M1-d : `fuites-reunion-reponses` ; M1-g : FIP-a, FIP-b ; E2 (§1.9) : tranche E2, en construction |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle ; il y est en lecture seule | UC-08, R-21, Q-10, D-UC08-2, Q-PART, Q-RO, Q-RO-IA, Q-DES-W [D] ; REP-2200 [C] | Poste à copie : tenu à l'écran. Poste détenteur : message expliqué au lieu du chargement sans fin (T0, `ProjectPage.tsx` l. 204), vue partielle non construite (T1a, T1b). Lecture seule imposée par le noyau : non construite (RO-1, RO-2) |
| M3 | Une modification non autorisée est refusée, expliquée, tracée | UC-08, UC-36, R-21 | Tenu, **sauf E2** (rattachement d'une proposition ou d'un lien à une réunion sans droit sur elle) [V : RO2, rev11c ; code §1.9] |
| M4 | Boutons de modification absents avec une note quand le compte ne peut certainement pas modifier | D-UC08-3 (c) [D] | Tout est proposé ; refus expliqué et tracé ; T2a, T2b |
| M5 | Un champ calculé n'est modifiable ni à l'écran ni par l'API | UC-08, UC-11 | Tenu [V] |
| M6 | Visibilité ou modification réglée par champ ou par vue | lecture (ii) d'UC-08 | Écarté pour l'instant (D-UC08-5, D-UC08-6) : limites écrites dans les guides par T8 (**intégrée**, `989041f2`) |
| M7 | Un invité voit la réunion où il est invité | R-48, 10A, D-SD-8 [D] | Son poste : tenu (10A) ; documents produits masqués par sa règle **absents** de sa copie (Q-DOC (a) les veut : FIP-b). Poste détenteur : lien direct seulement (T1g-n, T1g-e) |
| M8 | Une personne désignée ouvre l'action et ses documents liés selon le mode, sur tout poste ; en mode « demande », elle en voit référence et titre ; en `read_write`, elle en modifie les champs et l'état | D-UC08-ACC, D-UC08-7 (1), Q-COPY, Q-VIS, Q-ACC-W, Q-DES-W [D] | Non tenu : rien n'est construit [V : D1 à `dfacd919`, code inchangé : `partialCopies` sert les seuls éléments de `accountReadsItem`, `authority.ts` l. 2032-2098, `access/service.ts` l. 694-699] |
| **M9** | Un rédacteur de réunion de portée partielle **garde** le rejet d'une proposition de sa réunion | Q-RO (b) [D] ; I-n | **Non tenu** pour un rédacteur dont l'écriture ne couvre que les réunions (portée type ou objet) : `meetings.rejectProposal` (cible `entity()`, `catalog.ts` l. 260) est résolu par l'historique de la proposition, sans type (`targets.ts` l. 149-157), donc refusé par la décision ordinaire (`decision.ts` l. 58-59) [V : sonde de relecture (Rémi refusé, « accordée seulement sur les objets de type « reunion » ») et `t2-RJ` (Rémi et Obj1 refusés à la tête)] ; tenu pour un compte qui écrit les réunions sur tout le projet (Max) [V : `t2-RJ`]. Tranche RJ |

**Détail de M1** :

| Code | Lecture | Ce qui fuit | Traitement |
|---|---|---|---|
| M1-a | `projects.list` | description, fiche, comptes | fermé (`3c425fce`) |
| M1-b | `meetings.preparation` | éléments du projet | fermé (`f12c67eb`) |
| M1-c | `documents.divergences` | fiche, objets illisibles | fermé (`f12c67eb`) |
| **M1-d** | canaux de la réunion (§1.3.1) | d3 à d7 ci-dessous ; d1 retiré à l'excès | `fuites-reunion-reponses` (en file après `sd-T3a`, §3.3) |
| M1-e | copies d'un autre compte choisi | copies du titulaire lues par Yan | **fermé** par T1e (`53108180`) : `copiesOfChosenAccount` dans `sync/copies.ts` l. 55-61 |
| M1-f | `history.list`, `GET /v1/history` | titres et identifiants dans les données d'événements | **fermé** par `fuites-historique-listes` (`e7c7ed4d`) : `reduceObjectEvents` et `reduceAcceptedProposal` (`access/service.ts` l. 1938-2012), `OBJECT_CONTENT_EVENTS` (l. 229-251) |
| **M1-g** | `items.get` d'un élément produit, poste détenteur, permission dérivée « invité » | un invité partiel lit une décision ou une action que sa règle masque | FIP-a ; documents produits : FIP-b (Q-DOC (a)) |

**M1-d, information par information** [V : sondes C1 et C2 à `dfacd919` ; Mia lit le seul type « réunion », Rémi le lit et
l'écrit ; code inchangé : `meetings/service.ts` et `filterMeetingDetail` (`access/service.ts` l. 1771-1779)] :

| | Information | Où | État à la tête |
|---|---|---|---|
| d1 | État actuel d'un élément créé | `produced[]`, `proposals[].resultItem` | **retiré en entier**, titre compris (plus strict que D-UC08-7 (1) : à ajuster pour l'objet créé par une proposition de création de la réunion seulement, i1) ; un objet relié par un tiers (`links.create`) est retiré, ce qui doit rester [V : rev12] |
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
`guestProducedFiltered` (`authority.ts` l. 1843-1853) ne filtre `produced` que pour la portée `partial` (l. 1851), et le filtre par
`accountReadsItem`, **documents produits compris** : un document produit masqué par la règle d'un invité partiel est absent de sa
copie, ce que Q-DOC (a) corrige (FIP-b).

#### 1.3.1 Inventaire fermé des canaux d'une réunion et de la lecture seule

Source : clés `meetings.*` du catalogue (`src/core/access/catalog.ts` l. 237-268), autres règles dont la cible se résout à la
réunion, canaux rattachés dont la cible est ailleurs (`proposals.*`, `links.*`, assistant, partage des enregistrements), et écritures
d'une action désignée. Relevés de Rémi à `dfacd919` [V : C2, RO1, RO2] ; code inchangé depuis, sauf l'historique (FHL).

| Méthode | Cite un élément illisible ? | État à la tête | Règle (§2.3) | Écriture par un compte de portée `partial` après RO-2 |
|---|---|---|---|---|
| `meetings.get`, `updateNotes`, `setMeetingType`, `schedule` | oui (d1 à d7) | 11 secrets (d3 à d7) ; `produced[]` vide | i1 à i7 | `schedule` (cible `newItem` d'un type réunion), `updateNotes`, `setMeetingType` : gardées [D Q-RO (b)] |
| `meetings.preparation`, `checkProposal` | oui | aucun secret (`f12c67eb`) | — | `preparation` est une lecture |
| `meetings.createProposal` | alertes | aucun secret hors son texte | i2, i6 sans effet | gardée (écriture de sa réunion) |
| `meetings.addAgendaPoint` | élément repris | refusé sans lecture de l'élément (`meetings/service.ts` l. 633) | i5 | gardée |
| `meetings.updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint` | oui (titre du point) | rendu | i5 | gardées (cible résolue à la réunion **et typée** : l'identifiant d'un point n'a aucun événement, `resolveCallTarget` consulte donc le module, `targets.ts` l. 231-232, qui rend la réunion, `meetings/access.ts` l. 35-41, typée par `fromModule`, l. 240-249) [V : sonde de relecture, Rémi passe `updateAgendaPoint`] |
| participants, pièces jointes (`updateParticipant`, `removeParticipant`, `removeAttachment`, `restoreAttachmentFile`, cible `entity()`) | non | — | — | gardées (même chemin : les événements de la réunion portent l'identifiant de la réunion, `meetings/service.ts` l. 287-295) |
| **`meetings.acceptProposal`** (cible `entity()`, l. 259) | oui | Rémi refusé ; **Max accepté** [V : RO2, `t2-RJ`] | inchangé ; réponse : E1 | **refusée** [D Q-RO (b)] |
| **`meetings.rejectProposal`** (cible `entity()`, l. 260) | oui | **cible non typée** : l'identifiant est celui d'une proposition du noyau, qui a ses propres événements (`modules/core/proposals.ts` l. 228-232, l. 430) ; `resolveTarget` la résout par l'historique en `{ projectId, objectId }` sans type (`targets.ts` l. 149-157) et le module des réunions n'est pas consulté (l. 231). **Rémi refusé (M9)**, Max accepté [V : sonde de relecture ; `t2-RJ`] | inchangé | **gardée** [D Q-RO (b)] : décision ordinaire par **RJ** (cible résolue par le module, puis typée) ; lecture seule : règle 4 de RO-1, avec la réunion rendue par le module pour les méthodes `meetings.*` (`resolvesToMeeting`), que RJ soit intégrée ou non |
| `meetings.generateMinutes`, `saveMinutesDraft`, `publishMinutes` | oui (d6) | rendu | i7 tel quel (R1) | gardées [D Q-RO (b)] ; aucun appel imbriqué (`meetings/service.ts` : aucun `this.call`) |
| `meetings.list`, `config`, `validateConfig`, `examples` | non | `meetings.list` filtré (`filterResult`, l. 989) | — | lectures |
| `meetings.listInvited`, `getGuestCopy` (`always`, l. 267-268) | 10A au point | inchangé | inchangé | — |
| `items.update`, `items.transition`, `items.delete`, `items.restore` **de la réunion** (l. 185-189) | non | acceptés pour Rémi [V : RO1] | — | gardées (« planifier, tenir ») |
| `history.list({ entityId: réunion })`, `sync.remoteHistory`, `GET /v1/history` | oui (M1-f) | **réduit** par FHL (`e7c7ed4d`) | règle de FHL | lectures |
| `recordings.meeting`, `list`, `captures` ; `startCapture`, `recordConsent`, `importAudio`, `transcribe` et les autres règles résolues à la réunion (l. 468-492) | non | aucun secret | — | gardées (« tenir » ; transcription : I-l) |
| **`recordings.extractActions`** (l. 492, cible transcription → réunion) | non (transcription seule, `recordings/service.ts` l. 1319-1321) | en équipe, brouillons seulement (`defer: team`, l. 1353-1354 ; `providers/service.ts` l. 825-847) | — | **gardée selon ses rôles** [D Q-RO-IA (a)] (cible : sa réunion) |
| **`providers.run` imbriqué dans `recordings.extractActions`** (l. 423, cible `project()`) | non | Rexia (portée `partial`, groupes `providers` et `proposals` en écriture sur le projet) passe [V : rev11b] | — | **gardé selon ses rôles** [D Q-RO-IA (a)] (méthode de premier niveau `recordings.extractActions`, `depth` > 0) |
| **`recordingShares.publishProposals`** (l. 457, cible `project()`) et ses écritures de service `proposals.create` | non | écritures de service, `sourceId: null` (`recordings/shares.ts` l. 909-913) | — | **gardée selon ses rôles si l'extraction publiée est d'une transcription d'une réunion dont il peut extraire les actions** (vérifié à l'origine) ; au rejeu au point : par sa méthode (limite) [D Q-RO-IA (a)] |
| **`providers.run` appelé directement** (onglet des assistants ; `sourceItemId` libre, `providers/service.ts` l. 670-673) ou imbriqué dans une autre opération | non | accepté selon les rôles ; rattachement : E2 | — | **refusé**, même avec une réunion source qu'il écrit [D Q-RO-IA (a) : « toute autre demande à l'assistant lui est refusée »] |
| `providers.preview`, `recordings.previewExtraction` (lectures) | non | Obs passe le contrôle de `providers.preview` avec la source Copil [V : rev12] | — | lectures, hors RO |
| **`recordingShares.publish`, `requestGrant`, `preview`, `stop`, `purge`** (l. 442-445, 467 ; cible : le projet) | non | selon les rôles | — | **selon la réponse à Q-RO-SH** (§4.4) ; RO-2 ne part pas avant |
| **`proposals.create`** (cible `firstOf[item('itemId'), newItem(…)]`, l. 196-199) | oui (réponse : titre visé, valeurs proposées) | Rémi : création d'un élément de type réunion acceptée, d'une action refusée ; Tia : modification et création d'action **acceptées et rattachées à une réunion qu'elle ne lit pas** [V : RO2] | proposition rendue par les lectures de la réunion : i6 ; réponse de l'écriture : E1 (C-11) ; rattachement : E2 | gardée seulement si la cible est un élément de type réunion ; sinon refusée, **action désignée comprise** (I-c) |
| `links.create` (l. 191, cible `project()`) | non | accepte le genre `produced_by` vers une réunion [V : rev12] ; E2 le réserve au noyau (en construction) | i1 : objet relié retiré (FRR) | refusé (écriture de projet) |
| `links.delete` (l. 192, cible `entity()`, résolue au lien, sans type) | non | voir E2 (§1.9) | — | refusé (cible sans type, ni réunion ni action) |
| `proposals.accept`, `proposals.reject` (l. 202-203, cible `proposal`) | oui | selon les rôles ; Rémi refusé sur `proposals.reject` d'une création d'action de sa réunion (« type « action » ») [V : sonde de relecture] | — | `proposals.accept` **refusée** dans tous les cas [D Q-RO (b), Q-RO-IA] ; `proposals.reject` gardée si l'objet visé ou à créer est de type réunion, refusée sinon : **le rejet d'une proposition de sa réunion passe par `meetings.rejectProposal`** (I-n), qui inscrit aussi le motif au journal de la réunion (`meetings/service.ts` l. 1129-1140) |
| **`items.update`, `items.transition` d'une action où le compte est désigné** (désignation sur l'action enregistrée) | non | acceptés selon les rôles [V : W2 pour Carla] | — | **gardées selon ses rôles** [D Q-DES-W (b)] |
| **`items.delete`, `items.restore` d'une action désignée ; `items.create`** | non | acceptés selon les rôles | — | **refusées** [D Q-DES-W (b) : « ne supprime ni ne crée »] |
| écritures d'un **document lié** à une action désignée (`items.update`, `items.transition` du document ; `documents.importVersion`, `generate`, `setArchived`, l. 297-314) | non | selon les rôles | — | **selon la réponse à Q-DES-DOC** (§4.4) ; RO-2 ne part pas avant |

**Règle de fermeture (G1)** [P] : l'essai partagé classe toute règle du catalogue dont la cible se résout à la réunion, plus les
canaux rattachés `proposals.create`, `proposals.accept`, `proposals.reject`, `providers.run`, `providers.preview`,
`recordingShares.*`, `links.create` et `links.delete`. **Pour la lecture seule, RO-1 ferme la liste autrement** (§3, RO-1) : les
exceptions sont des listes fermées de méthodes ; toute autre écriture est refusée au compte de portée `partial`, y compris une
méthode ajoutée plus tard (refus par défaut, aucun essai à mettre à jour) ; seules les écritures `meetings.*` et `recordings.*` qui
visent un projet doivent être classées explicitement (une nouvelle fait échouer l'essai de RO-1 : couplage écrit avec ACC-1b,
§3.2).

### 1.4 Code existant (fichier:ligne à `12395101`, identique à `b1806751`, `fcb702ee` et `4a291a08` pour les fichiers cités)

**Accès** (`src/backend/modules/access/service.ts`, 3 243 lignes) :

- `ACCESS_RULES` l. 97 (`buildRules(API_MODULE_PARAMS)`, calculé une fois) ; les essais unitaires d'accès construisent le même
  catalogue par `buildRules(API_MODULE_PARAMS)` (`tests/unit/access.test.ts` l. 30 ; `buildRules`, `src/core/access/catalog.ts`
  l. 651 ; `API_MODULE_PARAMS`, `src/core/contracts/api/index.ts` l. 38), sans importer le service ;
- `ACCESS_NOTICES` l. 103-112 ; `MASKED_PROJECT` l. 118 ; `lookup` l. 433-464 ; `lookupWith(modules)` l. 467-478 (ajoute
  `moduleTarget`, crochet `resolveAccessTarget` de chaque module).
- `check()` l. 720-816 : `always` rend la main (l. 730) ; cible résolue (l. 731) ; rejeu reçu (l. 735) ; décision (l. 744) ;
  permission dérivée « invité » (l. 751-761) ; « copie partielle » (l. 768-778) ; fichiers sources (l. 782-801) ; refus tracé
  (`recordDenial`, l. 807) ; refus identique réinscrit après 60 s (`DENIAL_REPEAT_MS`, l. 115).
- `authorizeServiceWrite` l. 598-631 : écriture de service, avec la lecture décidée « à blanc » (l. 610-614) ; dans la session,
  le contrôle ne s'exerce que dans une opération de service (`workspace/session.ts` l. 343-351) ; `checkServiceWrite`
  (`session.ts` l. 335-337) rend la décision à blanc.
- `accountReadsProject` l. 680-683 ; `accountReadsItem` l. 694-699 ; `decideFor` l. 712-715 ; `accountReach` l. 2303-2307 ;
  `reachFor` l. 2309 ; `effective` (aperçu) l. 3176-3226 (une décision par capacité : `granted`, `partial`, `denied`, avec explication).
- `filterResult` l. 893 ; `filterMeetingDetail` l. 1771-1779 ; `reduceMeetingProposal` l. 1791-1793 ; `filterAlerts` l. 1796-1798 ;
  historique l. 1906-2018 ; `readsWithin` l. 2100 ; `readableItemsOf` l. 2124 ; `listsProject` l. 2186-2189 ; `partialSummary`
  l. 2215 ; `guestPort` l. 2251 ; `copiesPort` l. 2262.

**Contexte d'un appel** : `workspace/session.ts` l. 177-189 (`callInfo()` : `method` = méthode de l'appel de premier niveau, l. 182 ;
`depth`, l. 183 ; `replayed`, `replaySource`, l. 184-185 ; `service`, l. 187) ; `workspace/call-context.ts` l. 86-100 (`CallFrame`) ;
`api/dispatcher.ts` l. 200-235 (un appel imbriqué hérite de l'opération, l. 206 ; premier niveau, l. 235) et l. 276-278 (contrôles
dans le contexte de l'appel).

**Portée et invités** (`src/backend/modules/access/reach.ts`) : `projectReach` l. 54-94 ; `GUEST_READ_METHODS` l. 114-122 ;
`guestReadGranted` l. 135-146 ; `copyReadGranted` l. 177-210.

**Cibles** (`src/core/access/targets.ts`) : `CallTarget` l. 56-65 ; `TargetLookup` l. 67-88 (`item` l. 69, `moduleTarget` l. 78) ;
`resolveTarget` l. 134-216 (genres `item`, `entity`, `moduleEntity` l. 147-160 : objet du noyau typé, sinon, hors `item`, projet de
l'entité d'après l'historique **sans type**, l. 155-157) ; `resolveCallTarget` l. 222-233 (pour `moduleEntity`, le module d'abord,
l. 225-229 ; sinon le module n'est consulté que si la cible reste non résolue, l. 231-232) ; `fromModule` l. 240-249 (l'objet rendu
par le module est typé par `itemTarget`, l. 245-247). `src/core/access/decision.ts` l. 58-59 : une portée de type ne couvre qu'une
cible typée.

**Réunions** (`src/backend/modules/meetings/service.ts`) : `context()` l. 240-248 (méthode du projet, l. 243 ; **« Cet élément n'est pas
une réunion. » si le type ne porte pas le trait `meeting`**, l. 246) ; `assertContentWritable` l. 252-255 ; `meetingProposals`
l. 427-444 ; `produced` l. 454-457 ; `addAgendaPoint` l. 599-673 (décision à blanc l. 633) ; `proposal_accepted` l. 1119-1124 ;
`guestCopies` l. 1418-1426 ; `meetingOfProposal` l. 1085-1090 (« Cette proposition ne provient pas d’une réunion. », l. 1088) ;
`acceptProposal` l. 1108-1127 ; `rejectProposal` l. 1129-1140 ; `record` (événements à l'identifiant de la réunion) l. 287-295.
Cibles du module : `meetings/access.ts` l. 23-45 (seulement pour une méthode `meetings.*`, l. 24 ; point, participant, pièce jointe,
proposition → la réunion, `MEETING_PARTS` l. 16-21, boucle l. 35-41) ; tables répliquées, dont `meeting_proposals`
(`meetings/index.ts` l. 81). Port des invités : `guestsOf` (`meetings/guests.ts` l. 25-43). Catalogue : `meetings.acceptProposal` et
`meetings.rejectProposal`, cible `entity()` (`catalog.ts` l. 259-260) ; aides `entity`, `moduleEntity` (l. 79, l. 81).

**Propositions et liens** : `core/proposals.ts` (`create()` l. 140-143 et 200-205 ; `accept()` l. 341-388, lien `produced_by` l. 360) ;
`core/links.ts` (`create()` l. 122-161 ; `delete()` l. 163-187) ; `core/handlers.ts` l. 195-196 ; `api/core.ts` l. 49, l. 218-236
(`items.update` : `title`, `fields`, `phase` ; `items.transition` : `to`, `comment`, `derogation`), l. 246.

**Enregistrements et assistant** :

- `catalog.ts` l. 93 (`EXTRACTION_NOTE`) ; l. 421 (`providers.test`, cible l'espace) ; l. 422-423 (`providers.preview` lecture,
  `providers.run` écriture, `project()`) ; l. 425-430 (`providers.transcribe`, « toujours ») ; l. 438 (`recordingShares.setAuthorization`,
  administration) ; l. 442-445 (`requestGrant`, `publish` : `project()` ; `stop`, `purge` : `moduleEntity('shareId')`) ; l. 457
  (`publishProposals`, `project()`) ; l. 467 (`recordingShares.preview`, écriture, `moduleEntity('recordingId')`) ; l. 487-492
  (`previewExtraction`, `sendAllowed`, `recordConsent`, `importAudio`, `transcribe`, `extractActions`).
- `recordings/index.ts` l. 52-66 (`RECORDINGS_STATION_TABLES` : enregistrements, transcriptions, **extractions**, citations… propres
  au poste) ; l. 119 (`resolveAccessTarget`).
- `recordings/service.ts` : `extractionInput` l. 1319-1322 (`sourceItemId: t.meeting_id`) ; `extractActions` l. 1342-1384 (mode équipe
  l. 1353 ; appel imbriqué `providers.run` l. 1354 ; ligne `recording_extractions` l. 1360-1370, auteur `by_name` l. 1367) ;
  `resolveRecordingsAccessTarget` l. 1388-1420 (transcription → réunion, l. 1403-1406) ; `resolveRecordingSharesAccessTarget`
  l. 1430-1445 (`shareId` → projet, l. 1434-1437 ; `recordingId` → projet, l. 1439-1442 ; aucun `extractionId`).
- `recordings/shares.ts` : `checkedHere` l. 393-396 ; `publish` l. 633-669 (l. 646 : l'auteur annoncé, `authorAccountId`, doit être
  le compte appelant ; l. 669 : `requireAuthor(rec)`, seul l'auteur de l'enregistrement partage ; définition l. 310) ; `publishProposals` l. 872-928
  (origine : extraction relue, l. 878-892 — « Cette extraction n’existe plus sur ce poste », l. 883 ; projet, l. 890 ; opération
  `assistant`, l. 897-898 ; `sourceId: null`, l. 913 ; extraction marquée publiée, l. 924) ; **l'auteur de l'extraction n'est pas
  comparé au compte qui publie** (constat E3, §1.10).
- `providers/service.ts` : `prepare` l. 654-702 (contrôle de `sourceItemId` l. 670-673 : `NOT_FOUND` par `items.get`, `VALIDATION`
  « La source doit appartenir au projet. ») ; `preview` l. 704-706 ; `run` l. 708 (appelle `prepare`, l. 709 ; boucle d'envoi l. 734) ;
  différé `recordingGuard.defer` l. 825-847 ; opération `assistant` l. 872 ; propositions l. 875-878 ; refus d'une proposition
  l. 900-906 ; « Aucune proposition n'a pu être créée pour ce compte (droits). » l. 914.
- Écran : `AssistantsTab.tsx` l. 141-168 (« Réunion source (facultatif) » ; indice l. 144).

**Documents** : `docContext` (`documents/service.ts` l. 1415-1424) ; capacités d'écriture d'un document : `documents.generate` (l. 297),
`importVersion` (l. 299), `setArchived` (l. 314), `applyDivergence` (l. 316).

**Point de synchronisation** (`src/backend/sync-server/authority.ts`) : `guestProducedFiltered` l. 1843-1853 ; `partialCopies`
l. 2032-2098.

**Ports des modules** (`src/backend/modules/types.ts`) : `MeetingGuestPorts` l. 445-454 ; `BackendModule` l. 702 ; aucun port du
module des documents.

**Copies du poste** (`src/backend/modules/sync/copies.ts`, après T1e) : garde « copie reçue, en lecture seule » du noyau
(`core/handlers.ts` l. 113-121).

**Écrans** [V] : `ProjectPage.tsx` l. 88-97, l. 204-205 ; `ProjectsPage.tsx` l. 33 ; `AllMeetingsPage.tsx` l. 49 ;
`my-work/data.ts` l. 104-105 ; `ProjectHistory.tsx` l. 26 ; `ItemEditor.tsx` l. 108, l. 526.

**Guides** (T8, `989041f2`) : cellule UC-08 de `docs/guide/etats.md` (l. 16) et de `docs/guide/03-methodes-studio.md` (l. 9, en-tête
de colonne l. 5) ; essai `tests/unit/guide-limites-uc08.test.ts` (84 lignes ; la liste « précisées le 2026-10-19 par Q-RO, Q-PART,
Q-DES, Q-VIS, Q-COPY, Q-ACC-W » y est exigée mot pour mot). La cellule ne cite ni Q-RO-IA ni Q-DES-W [V : `sed -n 16p`].

### 1.5 Essais exécutés et sondes

**Sondes nouvelles de la v16** (archive de `c48c2955` sous `/dev/shm/uc08v15t2/tree`, `node_modules` relié, retirée après usage ;
sources et sorties gardées sous `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/uc08v15t2/`) :

- **`t2-RJ`** (`zz-rj.test.ts`, sorties `out/rj-tete.txt` et `out/rj-rj.txt`), mode équipe, projet « Alpha », réunions Copil et
  Copil2, une proposition de création d'action par compte depuis Copil, comptes tous de portée `partial` : Rémi (lit et écrit le
  type réunion), Max (lit le type réunion ; groupe `meetings` en écriture sur le projet), Obj1 (lit et écrit l'objet Copil), Obj2
  (lit et écrit l'objet Copil2), Tia (lit et écrit le type action). **À la tête** : `meetings.rejectProposal` refusé à Rémi, Obj1,
  Obj2, Tia, accepté à Max ; `meetings.acceptProposal` refusé à tous sauf Max ; sur une proposition qui ne vient pas d'une
  réunion, Max reçoit `VALIDATION` « Cette proposition ne provient pas d’une réunion. ». **Avec la seule ligne de RJ**
  (`catalog.ts` l. 260, `entity()` → `moduleEntity()`) : rejet **accepté à Rémi et Obj1**, toujours refusé à Obj2 et Tia, toujours
  accepté à Max ; acceptation inchangée pour tous ; proposition hors réunion : même `VALIDATION`.
- **`t2-suites`** (même archive, ligne de RJ appliquée) : `meetings.test.ts`, `meetings-edge.test.ts`, `meetings-copies.test.ts`,
  `tests/unit/access.test.ts` (4 fichiers, 45 essais) et 17 fichiers d'essais d'accès (ceux qui citent une méthode `meetings.*`,
  plus `access-precisions-m` et `access-precisions-mission3`) (`access-delegation`, `access-mission3`, `access-recordings`, `access-review-m2`, `-r2`, `-r3`, `acces-copies`,
  `acces-fuites-balayage(-complet)`, `acces-fuites-executions-assistant`, `-historique`, `-listes`, `-preparation-divergences`,
  `access-precisions-m`, `meetings-access`, unitaires `access-reach`, `access-precisions-mission3` : 140 essais) : **tous verts**.
- **`t2-RO1`** (`zz-ro1t2.test.ts`, sorties `out/ro1-*.txt`) : RO-1 telle que la v16 l'écrit (§3), sur `buildRules(API_MODULE_PARAMS)`.
  170 écritures ou administrations non « toujours » ; 82 visent l'espace (hors prédicat, aperçu `null`) ; sur les **88** autres,
  essai de cohérence à l'énoncé unique du §3 : **0 incohérente** ; 38 « partielles » (liste exacte dans `out/ro1-ok.txt`), 50
  « refusées », dont `links.create`, `links.delete`, `connectors.run`, `recordingShares.stop`, `documents.importVersion` ; les 30
  écritures `meetings.*` et `recordings.*` visant un projet sont toutes classées ; aucune méthode des listes n'est absente du
  catalogue. **Mutations** : règle 4 sans `MEETING_WRITES` → 50 incohérentes ; règle 6 sans `CALL_MEETING_METHODS` → 84.
- Sonde de la relecture du tour 1 (`sonde-ro1-rejet.test.ts`, `rejet.txt`, `b1806751`) : Rémi passe `updateAgendaPoint`, est refusé
  sur `meetings.rejectProposal` (« accordée seulement sur les objets de type « reunion » ») et sur `proposals.reject` (« type
  « action » »). Sonde `sonde-ro1.test.ts` : RO-1 de la v15 à la lettre, 103 incohérences sur 170.

**Sondes antérieures**, toujours valables pour ce qu'elles mesurent (code inchangé) :

| Sonde | Base | Valable à `12395101` ? |
|---|---|---|
| C1, C2 (canaux de la réunion), A1 (`acceptProposal`), P1 (postes des lecteurs et invités, point réel) | `dfacd919` | oui pour les réponses de la réunion ; **non pour l'historique** (FHL intégré) |
| H1, H2, H3 (historique) | `dfacd919` | **non** : FHL intégré |
| W1 à W6 (aperçu, copies, invités) | `dfacd919` | W5 **non** (T1e intégrée) ; autres : oui |
| D1 (personnes désignées), RO1, RO2 (écritures d'un compte `partial`) | `dfacd919` | oui |
| rev11, rev11b (Rexia passe `providers.run`), rev11c | `dfacd919` | oui |
| rev12 (Lia, `links.create` de genre `produced_by` ; Obs, `providers.preview`) | `4a291a08` | oui |
| rev13 (Rémi refusé sur `links.delete` ; Ext refusé, Ext2 accepté sur la publication) | `4a291a08` | oui |
| v14 (Rémi, Rémi-L, Direct, Tia ; décisions à blanc) | `fcb702ee` | oui |

**Faits que la fiche tient du code, sans sonde** [V : code ; à rejouer par les essais de RO-2] : Carla supprime aujourd'hui son action
désignée si son rôle porte « Supprimer un objet » (`items.delete`, `catalog.ts` l. 188 ; aucune règle de lecture seule dans `check()`) ;
Rexia publierait aujourd'hui une extraction d'une réunion qu'elle ne peut plus extraire (aucune décision sur la réunion dans
`publishProposals`, `recordings/shares.ts` l. 872-928) ; un compte du poste publie les brouillons d'une extraction faite par un autre
(constat E3).

**Non exécuté** [O] : aucun e2e ; écrans non rejoués.

### 1.6 Branches, chantiers en cours, registre (procédure P-8)

Contrôle du **2026-10-19 à 23 h 50**, à `12395101` [V : `git for-each-ref` (163 références), `git --no-optional-locks worktree
list`, `status` de chaque arbre, `git log HEAD..<réf>` et `git cherry HEAD <réf>` sur les fichiers des tranches prêtes et de RJ,
`git grep` des noms nouveaux dans toutes les références]. **Écart assumé** : pas de `git fetch` (lecture seule).

| Arbre | Base | Contenu (tranche) | Recouvrement avec cette fiche |
|---|---|---|---|
| `.claude/worktrees/wf_51026898-fa3-1` (et `wf_e1fdde96-548-1`, construction antérieure, `cdd64cdc`) | `b1806751` | **`sd-T3a`** (finitions) : `access/service.ts`, `sync/contents.ts`, `sync/service.ts`, `sync-server/authority.ts`, essai `sync-depot-ecrivain-limite` | `access/service.ts` (FRR, FIP-a, **RO-2**… après), `authority.ts` (ACC-5, FIP-b, ACC-9 après), `sync/service.ts` (ACC-9 après) ; **aucun fichier de T8-b, de RO-1 ni de RJ** |
| `wf_51026898-fa3-2` (et `wf_e1fdde96-548-2`) | `b1806751` | **`uc08-E2`** (finitions) : `core/handlers.ts`, `core/proposals.ts`, deux essais | tranche de cette fiche ; T1a (`core/handlers.ts`) après |
| `wf_51026898-fa3-3` (et `wf_e1fdde96-548-3`) | `b1806751` | **`uc08-ACC-1a`** (finitions) : `src/core/access/designation.ts`, `tests/unit/acces-designation.test.ts` | tranche de cette fiche ; RO-1 n'importe pas ce module |
| `wf_51026898-fa3-4` (et `wf_e1fdde96-548-4`, `/dev/shm/fin-sd-T2c/tete`) | `b1806751` | **`sd-T2c`** (finitions) : `documents/{index,one,service}.ts`, deux essais | `documents/index.ts` (FIP-a après) |
| `wf_7a5f0ca1-042-1` (verrouillé) | `12395101` | **`ap-T0`** (construction ; à 23 h 50 : `contracts/api/providers.ts`, `core/providers/{index,ask,consent}.ts`) ; au registre aussi `catalog.ts` (trois lignes du bloc providers), `providers/**`, `migrations-frozen.test.ts`, `tests/unit/access-precisions-m.test.ts` | **`catalog.ts` : RJ, ACC-1b après** ; `providers/service.ts` : E2-b après ; `migrations-frozen.test.ts` : ACC-1b, ACC-3 après ; **aucun fichier de T8-b ni de RO-1** |
| `wf_9585b7fa-da6-1`, `-2` | `b1806751` | `cf-CF0`, `cf-E1b` : **intégrées** (`5b6cd1a6`, `43d0b2ad`) ; arbres restants | aucun |
| `…/scratchpad/audit/wt-q` | `d848508a` (2026-10-14) | audit `coord-p6-sheetjs`, inactif | à revérifier avant FIP-a, T1g-n, ACC-2 (`types.ts`, `access/index.ts`) |

- **Aucune branche ni aucun arbre** ne contient `partialWriteRefused`, `partialWritePreview`, `resolvesToMeeting`, `MEETING_WRITES`
  ni `partial-write` dans `src/` ou `tests/` [V : `git grep` dans les 163 références ; `grep -r` des arbres ; seule la fiche elle-même
  les nomme].
- **Fichiers de T8-b, de RO-1 et de RJ dans les branches non intégrées** [V : `git log HEAD..<réf> -- <fichiers>`] : `coord-csvtail`,
  `coord-k17`, `mc17-essai`, `mc22-essai`, `mc28-essai` à `mc31-essai` portent d'anciennes fusions d'essai touchant
  `docs/guide/etats.md` ou `03-methodes-studio.md` ; `mc-essai-90` touche `catalog.ts` ; `git cherry HEAD <réf>` n'y trouve
  **aucun** commit absent de la tête. Aucune ne touche `partial-write.ts`, `acces-lecture-seule-regle.test.ts` ni
  `acces-rejet-reunion.test.ts`.
- **Registre à `12395101`** : uc08-T0, T1e, T8 closes (l. 456-474) ; seconde vague close (`cf-CF0`, `cf-E1b` intégrées, l. 476-501) ;
  **troisième vague** (l. 503-519) : `sd-T2c`, `sd-T3a`, `uc08-E2`, `uc08-ACC-1a` lancées ; **quatrième vague** (l. 521-535) :
  `ap-T0` lancée, « AC-6 (`catalog.ts`, `providers/service.ts` : aucune autre tranche dessus ; `sd-T1c`, `uc08-ACC-1b` et `uc08-E2-b`
  attendent `ap-T0`) » ; en file `sd-T1c`, `uc08-FRR`, `uc08-ACC-1b`, `uc08-E2-b` ; **« Bloquée : `uc08-RO`, par Q-RO-IA et Q-DES-W »**
  (l. 538-539) : à remplacer au moment A (§3.2, point 1).
- **Fiches voisines** (dépôt, `12395101`, toutes approuvées) :
  - `sync-documents` v13 (T2c et T3a en construction ; T1c en file après T3a et `ap-T0`) : **T3a** touche `access/service.ts`,
    `authority.ts`, `sync/{contents,service}.ts` ; **T1c** touche `sync/{realign,station,index,recovery,recovery-fields,service}.ts`,
    `contracts/api/sync.ts`, **`catalog.ts`**, `tests/unit/access.test.ts`, écrans `sync/**`, et une entrée de
    `migrations-frozen.test.ts`. **Sa révision en cours** (v15 hors dépôt, tour 2, Q-SD-17) déclare prêtes **T12b** (documentaire) et
    **T1c** ; elle garde « T1c d'abord sur `catalog.ts` » ; aucune des deux ne touche les guides de UC-08, `partial-write.ts` ni
    `acces-rejet-reunion.test.ts` [V : `grep` de la fiche de travail] ;
  - `assistants-projet-admin` v8 : **T0** en construction (ci-dessus) ; AC-15 de cette fiche (l. 250-253) attend de RO le refus de
    `providers.ask`, `askPropose` et `assistantProposals.publish` au compte `partial` : tenu par RO-1 (refus par défaut ; classe
    `assistant`, I-j) ;
  - `connecteurs-familles` v12 : CF0, CF-E1b intégrées.
  Aucune tranche prête ou en construction d'une fiche voisine ne touche `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`,
  `tests/unit/guide-limites-uc08.test.ts` ni un fichier nouveau de `src/core/access/` autre que `designation.ts` ; aucune n'ajoute
  d'écriture `meetings.*` ni `recordings.*` au catalogue [V : `grep` des quatre fiches, dont la révision de `sync-documents`].

### 1.7 Constats de la zone sync

CS-1 corrigé par `41a6bc9a` ; CS-2 par `90850a5c` ; M1-e par T1e. Règle gardée : **aucune tranche ne change `reach` (`entire`)**,
seule entrée de la portée servie (`entireProjectsNow`, `sync/service.ts` l. 2351-2368) ; l'essai `acces-vue-partielle-sync` de T1a et
la ligne H9 le gardent.

### 1.8 Constat E1 : écriture sans lecture (à la coordination, C-11)

Wil écrit les actions sans les lire : `items.update` lui rend l'élément entier [V : C2-WIL] ; `proposals.create` d'une
modification lui rend titre visé et valeurs ; `meetings.acceptProposal` rend à Max l'action créée, qu'il ne lit pas [V : RO2].
Aucun texte ne dit ce que reçoit un tel compte. Hors des tranches de cette fiche ; la ligne C6c de la matrice relève le cas. Après
RO-2, un compte de portée `partial` désigné sur une action qu'il ne lit pas mais que ses rôles lui laissent modifier (cas de Wil, s'il
était désigné) la modifie « selon ses rôles » (Q-DES-W) et reçoit l'élément entier en réponse : même constat E1.

### 1.9 Constat E2 : rattachement à une réunion sans droit sur elle — défaut de sécurité en lecture (tranche E2, en construction)

Constat et remède inchangés depuis la v14 (texte complet : v14 du dépôt, §1.9, et tranche E2 ci-dessous) :

- **trois chemins** créent un lien `produced_by` d'un élément vers une réunion sans droit sur elle : `proposals.create` puis
  acceptation (source contrôlée par son seul projet, `core/proposals.ts` l. 140-143 ; lien posé l. 360) [V : RO2, rev11c] ;
  `providers.run` direct puis acceptation (`providers/service.ts` l. 670-673, l. 878) ; `links.create` de genre `produced_by`
  (`core/links.ts` l. 122-161) [V : rev12] ;
- **effet** : `guestsOf` (`meetings/guests.ts` l. 28) ouvre la lecture de l'objet à tous les invités de la réunion ;
- **remède** : tranche E2 (C-18 (i)), en construction ; E2-b (refus avant l'envoi) en file.
- **Interaction avec RO** : RO-2 refuse à un compte de portée `partial` `links.create`, `links.delete` et `providers.run` direct, et ne
  garde `proposals.create` que pour un élément de type réunion ; E2 ferme les mêmes chemins pour tous les comptes ; les deux ne font
  que resserrer et s'appliquent dans l'ordre (décision ordinaire, contrôle d'E2 dans le gestionnaire, puis RO dans `check()`, qui
  s'exécute avant le gestionnaire, `api/dispatcher.ts` l. 276-278).

### 1.10 Constat E3 : publication des brouillons d'un autre compte du poste (à la coordination, C-19)

`recordingShares.publishProposals` relit à l'origine l'extraction (`recordings/shares.ts` l. 878-892) mais ne compare pas son auteur
(`by_name`, écrit à l'extraction, `recordings/service.ts` l. 1367) au compte qui publie : sur un poste partagé, un compte choisi publie
dans l'équipe les brouillons extraits par un autre [V : code ; non sondé]. Ce n'est pas propre au compte partiel. Pour un compte de
portée `partial`, RO-2 exige en plus que la réunion de l'extraction soit une réunion dont il peut extraire les actions (I-j), ce qui
borne le cas à « sa réunion ». Le reste (compte non partiel) est hors des décisions de cette fiche : à qualifier par la coordination
(C-19), sans tranche ici.

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point** : un projet figure dans la liste d'un lecteur partiel si et seulement si le point lui
  en enverrait une copie (portée `partial`, ou désignation ouverte, ACC-2, ACC-5), avec au moins un élément lisible.
- **Aucune capacité existante ne change de sens** hors des cellules listées par chaque tranche (`acces-sens-inchange`).
- **Tout lecteur de l'aperçu est recensé** ; une tranche qui change une décision de l'aperçu essaie chaque lecteur touché.
- **Une même information suit une même règle sur chaque canal** (§2.3), appliquée par une seule fonction.
- **Inventaire fermé** (G1, §1.3.1).
- **Une exception ne se décide jamais sur une donnée libre du client** (`sourceKind`, `sourceId`, `sourceItemId`) : seulement sur
  la cible résolue de l'appel, la **méthode de premier niveau de l'opération** (`callInfo().method`, posée par le dispatcher), une
  réponse d'un module sur ses propres tables (`resolveAccessTarget`), ou une décision « à blanc » du noyau sur l'objet désigné. Un
  paramètre libre peut seulement **resserrer** (refuser), jamais ouvrir.
- **Le point fait foi au rejeu reçu** (MC34-M-3, `sync/service.ts` l. 2948-2950) : un contrôle ajouté par une tranche est fait **à
  l'origine et au point**, jamais au rejeu d'une opération reçue (`callInfo().replayed && replaySource === 'received'`) ; `check()`
  suit déjà cette règle (`receivedReplayCovers`, l. 735) ; `authorizeServiceWrite` ne saute que la décision d'une règle de lecture
  (l. 610-614) : RO-2 y saute sa propre règle elle-même.
- **Permissions dérivées dans `check()`**, jamais dans un rôle. « Invité » : lecture, sans contourner la règle de masquage pour
  les décisions et actions produites (10A), **sauf les documents produits** (D-SD-8, Q-DOC (a)). « Désigné » (ACC-2) : ouvrir
  l'action et ses documents liés selon le mode ; en `read_write`, champs et état (Q-DES-W) ; jamais création ni suppression.
- **La lecture seule est une restriction posée après la décision ordinaire** [P] : elle ne change jamais un refus en accord ; quand la
  décision ordinaire (et les permissions dérivées) accordent, elle peut refuser ; son refus a son propre message et sa trace. Un
  manque de la décision ordinaire face à une écriture que les décisions gardent (M9) se corrige donc dans la décision ordinaire
  (tranche RJ), jamais par la lecture seule.
- **Refus par défaut, exceptions en listes fermées** [P, R-21] : chaque exception de la lecture seule nomme les méthodes qu'elle
  laisse passer ; une méthode absente des listes, y compris une méthode ajoutée plus tard au catalogue, est refusée au compte de
  portée `partial`. Une donnée calculée par l'appelant (réunion de la cible, réunion de l'appel, désignation) ne compte que pour les
  méthodes de la liste qui la prévoit.
- **Un seul « lit ? » par compte** : `readsItem` (ACC-2), branché dans `check()`, `itemReader`, `readableItemsOf` et l'aperçu ;
  `accountReadsItem` (point) y est branché par ACC-5 seule.
- **L'aperçu dit ce que fait la garde, par la même fonction** (R-21 : « aperçu des permissions effectives ») : `partialWriteRefused`
  et `partialWritePreview` partagent leurs listes (RO-1). **Le noyau filtre, l'écran annonce** (R-51). **Rien en mode individuel.**

### 2.2 Lectures ouvertes, par tranche

| Lecture | Tranche | Après la tranche | Raison |
|---|---|---|---|
| `projects.list` | T1a | accordée à tout compte actif qui détient une lecture ; filtrée, marquée `visibility` | REP-2200 point 1 ; C-2 |
| `projects.partialView` (nouvelle) | T1a | accordée pour un projet de la liste | remplace REP-2200 point 2 |
| `projects.list`, `projects.partialView` pour une personne désignée | ACC-2 | projet listé, réduit aux actions désignées ouvertes ; `reach` inchangé | M8 ; CS-1 |
| `access.myDesignatedItems` (nouvelle, « toujours permise ») | ACC-2 | **toutes** les actions où le compte est désigné : référence, titre, mode, ouverte ou non ; projet nommé s'il est listé | Q-VIS (a) |
| même liste sur un poste à copie | ACC-9 | lecture à la demande servie par le point | Q-VIS (a) sur tout poste |
| `history.list({ projectId })` et son aperçu | T1c | accordés pour un projet de la liste ; filtre de FHL | M1-f fermé |
| `history.list()` (espace) | aucune | inchangée | — |

Lectures inchangées pour le lecteur partiel : `projects.get`, `items.list`, `projects.columnValues`, `phases.overview`,
`proposals.list`, `links.list`, `meetings.list`, onglets de modules, `documents.exportView`, `portfolio.*`.

### 2.3 Contenus d'une réunion : une règle par information, sur chaque canal

> **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément** [D D-UC08-7 (1), D-UC08-8 ; P pour la traduction]. Le
> texte consigné par la réunion est rendu tel quel. Ce qui vient de l'élément lui-même (champs, état actuel, révision, « périmée »,
> valeurs avant) est retiré tant que le compte ne lit pas l'élément ; les champs proposés pour un élément illisible aussi (i2, i6).
> Identifiant et référence d'un élément dont le titre est rendu le sont aussi ; l'ouverture est refusée par `items.get`.

| Information | Compte qui ne lit pas l'élément | Réponses de la réunion | Historique (FHL, intégré) | Copie du lecteur | Document de l'invité | Responsable |
|---|---|---|---|---|---|---|
| i1. Élément créé par la réunion — **seulement l'objet créé par l'acceptation d'une proposition de création listée dans `proposals[]` du détail** | titre consigné (événement `created`) et référence rendus ; champs et état retirés ; **tout autre objet de `produced[]` illisible reste retiré** | `produced[]`, `resultItem` : entrée réduite de forme `Item` (modèle `itemFromCopy`, `core/items.ts` l. 76) | `proposal_accepted` rendu ; cibles d'alerte illisibles retirées | non copié | décisions et actions : 10A ; **documents produits : rendus (Q-DOC (a))** | FRR ; FIP-a, FIP-b |
| i2. Création acceptée | titre proposé rendu ; `payload.fields` vide ; `resultItemId` rendu | `proposals[].proposal` | rendu | non copié | non remise | FRR |
| i3. Création en attente ou rejetée | rendue en entier | rendue | rendu | non copié | non remise | — |
| i4. Élément voisin d'une alerte | retiré | retiré (`filterAlerts`) | retiré (FHL) | — | — | intégré |
| i5. Élément repris à l'ordre du jour | titre du point, `itemId`, notes rendus ; non ouvrable | aucun filtre | rendu | — | neutre (Q-3) | — |
| i6. Élément visé par une modification ou une transition | titre de la proposition rendu ; `expected`, `payload.fields`, `toState`, `baseRev` à `null`, `stale` à `false` ; `targetItemId`, `resultItemId` rendus | `proposals[].proposal` | — | — | — | FRR |
| i7. Compte rendu | tel quel [D] | tel quel | rendu | — | tel quel (10A) | — |
| i8. Valeur de la fiche citée par un écart de document | retirée | — | `divergence_applied` réduit (FHL) | — | — | intégré |

**Désigné sur l'élément** : si le mode ouvre la lecture (ACC-2), toutes les lignes rendent l'élément inchangé ; en mode
« demande », la ligne s'applique telle quelle et « Mon travail » nomme l'action (Q-VIS (a)).

**Une seule fonction par information** (`src/backend/modules/access/citations.ts`, pures) : `proposalFor` (i2, i6) ; `producedFor`
(i1) ; `agendaPointFor` (i5, invité seulement). Source du titre consigné [P, C-15] : l'événement `created` de l'élément
(`core/items.ts` l. 234-241), immuable (`core/migrations.ts` l. 149-152). **Pourquoi i1 est restreint** : un lien `produced_by` peut
être posé par un tiers qui ne lit pas l'objet (§1.9, rev12) ; rendre le titre de tout objet de `produced[]` ferait de `meetings.get`
un oracle de titres.

### 2.4 Contrats et fichiers partagés, avec leur responsable

| Contrat ou fichier | Responsable (C-3) | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/core.ts`, `entities.ts` | Coordination | T1a | additif : `projects.partialView`, `ProjectVisibility`, `ProjectPartialView` |
| `src/core/contracts/api/core.ts` (**comportement** de `links.create`, `links.delete`, `proposals.create`) | Coordination | **E2** (en construction) | aucun changement de schéma ; entrée au journal `CONTRACTS.md` §8 à l'intégration |
| **comportement des écritures d'un compte de portée `partial`** (toutes les méthodes d'écriture du catalogue) | Coordination | **RO-2** | aucun changement de schéma ; refus `FORBIDDEN` nouveaux, listés (§3, RO-2) ; entrée au journal `CONTRACTS.md` §8 et ligne de l'aperçu (`ACCESS_NOTICES`) à l'intégration |
| `src/core/access/partial-write.ts` (nouveau) | COORD | **RO-1** (création) ; ACC-1b (`meetings.setDesignatedAccess` dans `MEETING_WRITES`), RO-2 (documents liés ; partage selon Q-RO-SH), ACC-3 (demande d'accès) | fonctions pures `partialWriteRefused`, `partialWritePreview`, `resolvesToMeeting` et listes fermées ; non exportées par `src/core/access/index.ts` (import direct) |
| `src/core/contracts/api/meetings.ts` | COORD [H] | ACC-1b, T1g-n | ACC-1b : `meetings.setDesignatedAccess`, `meetings.setDesignatedAccessDefault`, `designatedAccessMode` ; T1g-n : `listGuestViews`, `guestView` |
| `src/core/contracts/api/access.ts` | module `access` | T1g-n, ACC-2, T2a, ACC-3 | `derived`, `myDesignatedItems`, `myItemRights`, `myTypeRights`, demandes d'accès |
| `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts` | K repris par COORD | ACC-9 | lecture à la demande des actions désignées (additif) |
| `src/core/access/catalog.ts` | COORD | **RJ** (cible de `meetings.rejectProposal`), ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a ; après `ap-T0` (en construction) et selon l'ordre du §3.2 avec `sd-T1c` | capacités nouvelles : une écriture nouvelle est **refusée par défaut** au compte de portée `partial` (RO-1, aucune mise à jour d'essai) ; **une écriture `meetings.*` ou `recordings.*` visant un projet doit être classée dans `partial-write.ts`**, sinon l'essai de RO-1 échoue (ACC-1b seule, dans les tranches connues) |
| `src/core/access/designation.ts` (nouveau) | COORD | **ACC-1a** (en construction) | `designationFieldsOf(method)` (rend une `Map`, arbre `wf_e1fdde96-548-3` l. 21) et `designatedOn(item, accountName, method)` |
| `src/backend/modules/recordings/service.ts` (`resolveRecordingSharesAccessTarget`) | M repris par COORD | **RO-2** | branche `extractionId` → réunion de l'extraction, à l'origine seulement, sans effet sur la résolution ordinaire (§3, RO-2) |
| `src/backend/modules/types.ts` | COORD | FIP-a, T1g-n, ACC-2 | ports additifs : `guestRelation`, `managedDocuments`, `meetingsOfGuest`, `designatedAccessModeFor` |
| `src/backend/sync-server/authority.ts` | K repris par COORD | ACC-5, FIP-b, ACC-9 | fonctions du point ; en série avec `sd-T3a` (en construction), `sd-T0r`, T4, T5 |
| Migrations | — | ACC-1b (`meetings.0004_designated_access`), ACC-3 (`access_requests`) | tables répliquées (C-13) ; chaque migration figée à son intégration dans `tests/unit/migrations-frozen.test.ts`, une entrée par intégration |
| Guides : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | COORD (S) | T8 (intégrée), **T8-b**, puis RO-2, FIP-b, ACC-4 | cellule UC-08 complétée, jamais doublée ; un responsable à la fois (C-8) |

### 2.5 Compatibilité avec les postes et les points anciens

- Écrans (T1b, T1g-e, T2b, T2c, T3, ACC-4) : aucun effet de version. T8-b : documentation et essai seulement.
- RO-1 : aucun appelant, aucun effet.
- **RJ** : la décision du rejet d'une proposition de réunion se prend sur la réunion, à l'origine et au point (le point rejoue
  l'opération avec les contrôles d'accès du compte auteur, `modules/types.ts` l. 264-271, et y trouve la même proposition :
  `meeting_proposals` est répliquée, `meetings/index.ts` l. 81) ; jamais au rejeu reçu (`receivedReplayCovers`, l. 735). **Un point
  ancien refuse** le rejet d'un compte qui n'écrit que la réunion : le refus est montré et la proposition reste en attente (limite).
- T1a, T1c : lectures ; le point sert les mêmes copies ; `reach` inchangé.
- FRR : réponses filtrées sur le poste qui les sert. FIP-a : décision locale. FIP-b : un point ancien garde l'état d'aujourd'hui.
- **E2** (en construction) : contrôles à l'origine et au point, jamais au rejeu reçu ; un point ancien accepte encore les rattachements
  qu'un poste à jour refuse (limite, §2.8).
- **RO-2** : décision du noyau dans `check()` (à l'origine et au point ; jamais au rejeu reçu : `receivedReplayCovers`, l. 735) et dans
  `authorizeServiceWrite` (RO-2 y saute sa règle au rejeu reçu, §2.1). Un poste à jour applique donc une écriture qu'un point ancien a
  acceptée d'un compte partiel (pas de `receivedFailed` de ce fait) ; **un point ancien accepte des écritures qu'un poste à jour
  refuse à l'origine** (limite dite) ; un poste ancien envoie des écritures que le point à jour refuse (refus montré, travail gardé
  au dossier de récupération selon `sd-T1c`).
- **Publication par un compte partiel** (RO-2) : à l'origine, la réunion de l'extraction est résolue par le module (table propre au
  poste) ; au point, elle ne l'est pas : la publication y passe par sa méthode (limite, §2.8).
- ACC-1b, ACC-3 : migrations, tables répliquées (C-13). ACC-5 : un point ancien ne sert pas les copies des personnes désignées. ACC-9 :
  un point ancien ne répond pas à la lecture à la demande.

### 2.6 Sécurité

- **Non-divulgation, essais sur le contenu, canal par canal** (§3.4), avec les indices (`itemId`, `resultItemId`, `targetItemId`,
  `baseRev`, `expected`, `stale`) et les contenus attendus (un filtre qui retire trop échoue).
- **Existence d'un objet** : `projects.partialView` hors liste : refus au nom neutre ; `access.myItemRights` : objet absent ou
  illisible rendent `{ known: false }` ; E2 : refus commun pour une source inconnue et une source non accessible ; **RO-2** : le refus
  de lecture seule ne nomme que le projet de la liste du compte (même règle que `check()` : `shownName`, l. 740-741, message recalculé l. 805) et jamais l'objet
  visé ; la publication d'une extraction inconnue est refusée au même message qu'une extraction d'une autre réunion.
- **Ordre de la liste** : tri par nom puis identifiant (`access/service.ts` l. 963, `core/handlers.ts` l. 39), gardé.
- **Désignation** : nom libre (I-b) ; lue sur les valeurs enregistrées (I-k). Un compte qui modifie une action peut y écrire un
  nom : en mode automatique, il ouvre l'accès à cette personne (limite dite à l'administrateur, ACC-4). Un compte partiel désigné
  peut, en modifiant son action, **y retirer son propre nom** (champ comme un autre, Q-DES-W) : il perd alors l'exception à l'appel
  suivant (limite dite).
- **Q-VIS (a)** : `myDesignatedItems` rend référence et titre d'une action que le compte ne lit pas ; jamais champs, état ni documents.
- **Lectures « invité seulement » et « désigné »** : marque `derived`, couverte par aucun sélecteur.
- **Lecture seule par la méthode de premier niveau** : l'exception de l'extraction lit `callInfo().method` et `depth`, posés par le
  dispatcher (`api/dispatcher.ts` l. 206, l. 235) ; un client ne choisit pas l'appel imbriqué ni ses paramètres
  (`extractionInput`, `recordings/service.ts` l. 1319-1322).
- **Charge** : RO-2 n'évalue la désignation et la réunion qu'après une décision ordinaire accordée, et seulement pour un compte de
  portée `partial` (une lecture de l'élément, une de la méthode du projet ; pour les huit méthodes de `MEETING_MODULE_METHODS`, au plus
  une requête par table de parties puis une pour la réunion, `meetings/access.ts` l. 35-41, l. 28-31) [H : à mesurer avec l'essai de charge de T1a].
- **Revue indépendante obligatoire** pour FRR, E2, E2-b, ACC-1a, ACC-1b, FIP-a, FIP-b, T1a, T1c, T1g-n, ACC-2, **RO-1, RO-2**, ACC-5,
  ACC-9, T2a, ACC-3.

### 2.7 Hors ligne, conflits, Windows

- Lectures locales sauf ACC-9 (en ligne seulement). RO-2 : décision locale à l'origine, refaite au point.
- Droits ou objet changés entre l'affichage et l'enregistrement : le noyau décide à l'écriture.
- Conflits : inchangés (`rev`) ; brouillon du compte rendu : fusion existante.
- Windows : aucun code propre ; e2e ajoutés à la recette hébergée.

### 2.8 Limites de la conception (à écrire dans les guides)

Les guides portent, depuis T8 (`989041f2`), la cellule UC-08 de `docs/guide/etats.md` (l. 16) et de
`docs/guide/03-methodes-studio.md` (l. 9), gardée par `tests/unit/guide-limites-uc08.test.ts`. **T8-b** y ajoute Q-RO-IA et
Q-DES-W ; RO-2 (lecture seule, rédacteur partiel, actions désignées), FIP-b (documents produits, Q-DOC) et ACC-4 (personnes
désignées) la complètent quand elles rendent disponible ce qu'elles construisent, sans écrire de second texte (C-8).

- **Pas de droits par champ ni de vue réservée à des rôles pour l'instant** [D D-UC08-5, D-UC08-6].
- **Le compte rendu nomme les éléments et leurs titres** (i7), y compris d'éléments que le lecteur ne peut pas ouvrir ; un rédacteur
  qui ne lit pas un élément repris en reçoit, en préparant, le titre et les faits clés actuels [D R1] (écrit par T8).
- **Lecture seule du lecteur partiel** [D D-UC08-2, Q-PART (a)] : imposée par le noyau après RO-2 ; avant, c'est un état de
  l'écran (T1b, après RO-2 dans l'ordre retenu). Les comptes de portée `entire` ou `none` qui ne lisent pas tout gardent leurs rôles.
- **Rédacteur partiel** [D Q-RO (b), Q-RO-IA (a)] : garde les écritures de sa réunion et le rejet (le rejet d'une proposition de sa
  réunion se fait depuis la réunion, `meetings.rejectProposal`, décidé sur la réunion après RJ ; depuis l'onglet des propositions, il
  n'est permis que pour un élément de type réunion, I-n) ; n'accepte aucune proposition ;
  fait extraire les actions de la transcription de sa réunion et publie ces propositions selon ses rôles ; **toute autre demande à
  l'assistant lui est refusée, y compris une demande directe dans l'onglet des assistants avec sa réunion comme source**. Ses
  propositions publiées paraissent dans les propositions du projet, sans rattachement à la réunion (`sourceId: null`).
  **Au point**, la réunion de l'extraction publiée n'est pas connue (les brouillons ne quittent pas le poste) : un client modifié
  pourrait y publier des propositions qui ne viennent d'aucune extraction de sa réunion ; elles restent des propositions en attente,
  soumises à « Créer une proposition » sur chaque type, qu'il ne peut pas accepter, et qu'il pourrait aussi créer par
  `meetings.createProposal` dans sa réunion [P : limite acceptée].
- **Partage de la transcription de sa réunion par un rédacteur partiel** : selon la réponse à Q-RO-SH (RO-2 ne part pas avant).
- **Action désignée d'un compte partiel** [D Q-DES-W (b)] : il en modifie les champs (titre, valeurs, phase : `items.update` en entier,
  D-UC08-5) et en change l'état selon ses rôles ; il ne la supprime pas, ne la rétablit pas et ne crée aucun élément, pas même une
  proposition sur elle. Une action où il se désigne lui-même par une modification n'était pas désignée avant l'appel : refusée (I-k).
- **Documents liés à une action désignée** : selon la réponse à Q-DES-DOC (RO-2 et la partie documents d'ACC-2 ne partent pas avant).
- **Copie d'une personne désignée** [D Q-COPY (a), Q-ACC-W (a)] : l'action ouverte et ses documents liés sont copiés, même cachés
  par sa règle, en lecture seule ; pour modifier, la personne utilise un poste qui détient le projet.
- **Mode « demande »** : décision humaine de l'administrateur ; la personne voit référence et titre dans « Mon travail » (Q-VIS (a)) ;
  sur un poste à copie, en ligne seulement (ACC-9).
- **Documents produits** [D Q-DOC (a)] : remis à tout invité en lecture seule ; avant FIP-b, absents de la copie d'un invité partiel
  dont la règle les masque.
- **Rattachement à une réunion** (E2, en construction) : limites de la v14 inchangées (liens déjà créés gardés ; proposition en
  attente rattachée avant E2 qui crée encore le lien à son acceptation ; entre E2 et E2-b, texte déjà envoyé au fournisseur pour un
  appel direct non rattachable ; après E2-b, refus avant l'envoi, sauf l'aperçu, qui dit encore « introuvable » ou « autre projet »
  pour une source donnée — oracle d'existence limité à un compte qui peut préparer une demande sur le projet).
- **Document lié** : lien (`links`) entre l'action et un document géré au critère exact de `docContext` (I-g).
- **Désignation par nom libre** : deux homonymes sont désignés ensemble ; un nom mal orthographié ne désigne personne.
- **Rejet décidé sur la réunion** (RJ, I-n) : tout compte qui écrit une réunion en rejette les propositions, qu'il lise ou non tout le
  projet ; un point ancien refuse encore ce rejet à un compte qui n'écrit que la réunion.
- **Transcription** (I-l) : transcrire l'enregistrement de sa réunion reste permis au rédacteur partiel, avec l'envoi de l'audio au
  fournisseur de transcription choisi ; ce n'est pas une demande à l'assistant.
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel dans l'application assemblée ; `npm run
verify` vert après fusion à blanc ; e2e verts sous Windows hébergé dès qu'une exécution est possible. Définition de « prête »
(C-17) au §3.3.

### Tranches intégrées

- **T0 : expliquer au lieu de charger sans fin** — intégrée (`0489843f`). `PartialReadNotice` à la place du `<Spinner />`
  (`ProjectPage.tsx` l. 204).
- **T1e : copies partielles réservées au titulaire du jeton (M1-e)** — intégrée (`53108180`) : `copiesOfChosenAccount`
  (`sync/copies.ts` l. 55, 60), `tests/integration/copies-titulaire.test.ts`.
- **T8 : écrire les limites décidées dans les guides** — intégrée (`989041f2`) : cellule UC-08 des deux guides, essai
  `tests/unit/guide-limites-uc08.test.ts`, dans les mots de la légende (« conçu, non disponible »). Ne cite ni Q-RO-IA ni Q-DES-W
  (décidées après) : **T8-b**.

### Tranches en construction (troisième vague du registre, l. 503-519)

- **E2 : rattachement d'une proposition ou d'un lien à une réunion** (sécurité en lecture) — arbre `wf_51026898-fa3-2` (finitions ;
  construction dans `wf_e1fdde96-548-2`) ; fichiers
  `src/backend/modules/core/{handlers,proposals}.ts`, `tests/integration/acces-rattachement-reunion.test.ts`,
  `tests/integration/acces-rattachement-deux-postes.test.ts`. Spécification : v14 du dépôt (`b1806751`), §3, inchangée par les v15 et v16.
  Défauts mineurs 1 et 2 de l'annexe de la v14 : **traités dans la construction** [V : arbre, non intégré, non relu par cette
  fiche] — règle 1 limitée au mode équipe (« Mode individuel inchangé », commentaire de `assertLinkKindCreatable`) ; règle 2 portée
  par la même opération que la règle 3 (`decidedForCaller`) ; critère « trait `meeting` » et sa limite écrits dans `proposals.ts`. La
  relecture adversariale de la tranche en juge.
- **ACC-1a : désignation, fonctions pures (Q-DES (b))** — arbre `wf_51026898-fa3-3` (finitions ; construction dans
  `wf_e1fdde96-548-3`) ; fichiers `src/core/access/designation.ts`,
  `tests/unit/acces-designation.test.ts`. Défaut mineur 3 de l'annexe (forme `Map` ou objet) : **traité dans la construction**
  (`designationFieldsOf` rend une `ReadonlyMap`, l. 21) [V : arbre, non intégré]. Q-DES-W ne change pas la désignation.

### T8-b : les guides écrivent Q-RO-IA et Q-DES-W — **prête (1)**

- **UC.** UC-08 (limites décidées, « aucune fonction sans preuve ») ; [D] Q-RO-IA, Q-DES-W. Suite documentaire de T8 (même
  responsable, COORD (S), C-8).
- **Fichiers** : `docs/guide/etats.md` (ligne UC-08, l. 16), `docs/guide/03-methodes-studio.md` (ligne UC-08, l. 9),
  `tests/unit/guide-limites-uc08.test.ts`.
- **Règle de rédaction** [P, v16] : l'état « conçu, non disponible » porte sur **la restriction** que les décisions ajoutent, jamais
  sur ce que le code permet déjà selon les rôles. Aujourd'hui, un compte de portée partielle fait extraire les actions de la
  transcription de sa réunion et publie ces propositions selon ses rôles [V : rev11b, rev13 Ext2], et Carla modifie son action
  désignée selon ses rôles [V : W2] ; ce qui manque, ce sont les refus : toute autre demande à l'assistant, l'acceptation de ces
  propositions, la suppression de l'action et toute création.
- **Contenu** [P, mots exacts proposés ; la coordination peut les reprendre] — dans la cellule UC-08 des deux guides :
  - la liste des précisions devient « précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W,
    `DECISIONS.md`, 2026-10-19 » ;
  - après « … ne peut pas accepter une proposition (Q-RO) : conçu, non disponible », ajouter : « ; il peut faire extraire par
    l’assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles, ce qui reste permis
    (Q-RO-IA) ; refus de l’acceptation de ces propositions et de toute autre demande à l’assistant : conçu, non disponible ; sur une
    action où il est désigné, un compte de portée partielle en modifie les champs et en change l’état selon ses rôles, ce qui reste
    permis (Q-DES-W) ; refus de la supprimer et de créer un élément : conçu, non disponible » ;
  - dans la parenthèse de l'accès des personnes désignées (déjà sous « conçu, non disponible »), ajouter : « ; en mode « lecture et
    modification », elle en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W ».
  Rien sur Q-RO-SH, Q-DES-DOC ni sur le rejet (M9, RJ) : le guide ne décrit que le décidé, et la phrase de T8 « garde les écritures
  de sa réunion […] : conçu, non disponible » couvre déjà le rejet.
- **Essais** (`guide-limites-uc08.test.ts`) : l'attente « précisées le 2026-10-19 par … » devient
  `/précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W, `DECISIONS\.md`, 2026-10-19/` ; cas
  nouveaux : `/publier ces propositions selon ses rôles, ce qui reste permis \(Q-RO-IA\)/`, `/refus de l’acceptation de ces
  propositions et de toute autre demande à l’assistant : conçu, non disponible/`, `/en change l’état selon ses rôles, ce qui reste
  permis \(Q-DES-W\)/`, `/refus de la supprimer et de créer un élément : conçu, non disponible/`, `/« lecture et modification », elle
  en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W/` ; **cas négatif** (le défaut que la
  relecture a relevé) : `expect(ligne).not.toMatch(/(publier ces propositions|en change l’état selon ses rôles)[^;]*: conçu, non
  disponible/)` ; l'interdiction de « en construction » et « décidé(s), à construire » est gardée. **Rouges à la tête** (mentions
  absentes, [V : `sed -n 16p docs/guide/etats.md`, `sed -n 9p docs/guide/03-methodes-studio.md`]) ; capables d'échouer après si une
  mention disparaît ou si l'état revient sur ce qui est permis.
- **Pourquoi prête** : aucune question (Q-RO-IA et Q-DES-W tranchées ; le texte ne dit rien des questions ouvertes) ; trois fichiers
  touchés par aucune tranche en construction (dont `ap-T0`), prise au registre ou prête d'une fiche voisine (§1.6) ; RO-2, FIP-b et
  ACC-4 les toucheront après (un responsable à la fois) ; intégrable seule (documentation et essai ; aucune fonction annoncée comme
  disponible) ; essais rouges à la tête. **Moment A** : C-3 (responsable des guides pour T8-b). **Estimation** : 0,5 à 1 h.

### RO-1 : règle pure de la lecture seule d'un compte de portée partielle — **prête (2)**

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), Q-RO (b), Q-RO-IA (a), Q-DES-W (b). Coupée de la RO de la v14 (comme
  ACC-1a l'a été d'ACC-1) pour que la règle soit écrite et essayée dès maintenant ; RO-2 la branche. **Refaite en v16** selon les
  deux défauts majeurs de la relecture (§8) : exceptions bornées par des listes fermées de méthodes, réunion d'une partie de réunion
  reconnue par le module, aperçu et essai de cohérence sur les mêmes listes, un seul énoncé.
- **Fichiers** : `src/core/access/partial-write.ts` (nouveau), `tests/unit/acces-lecture-seule-regle.test.ts` (nouveau). Aucun ajout à
  `src/core/access/index.ts` (import direct). Le module n'importe que des types : `CallTarget` (`src/core/access/targets.ts` l. 56-65),
  `AccessNature` (`src/core/contracts/api/access.ts` l. 26), `CapabilityRule` (`src/core/access/catalog.ts` l. 35) ; ni
  `designation.ts` (ACC-1a, en construction) ni aucun module du back-end. L'essai construit le catalogue comme les essais unitaires
  d'accès : `buildRules(API_MODULE_PARAMS)` (`catalog.ts` l. 651 ; `src/core/contracts/api/index.ts` l. 38 ; même usage que
  `tests/unit/access.test.ts` l. 30), sans importer le service d'accès (où le même catalogue est `ACCESS_RULES`,
  `src/backend/modules/access/service.ts` l. 97).
- **Listes fermées** (exportées, `ReadonlySet<string>` sauf mention) [D pour leur source ; P pour la liste exacte] :
  - `ACCEPTANCES` = `meetings.acceptProposal`, `proposals.accept` [D Q-RO (b) ; Q-RO-IA « il ne peut pas les accepter »] ;
  - `DESIGNATED_WRITES` = `items.update`, `items.transition` [D Q-DES-W (b), I-c] ;
  - `MEETING_WRITES` (36) [D Q-RO (b), I-o] : `items.create`, `items.update`, `items.transition`, `items.delete`, `items.restore`,
    `proposals.create`, `proposals.reject` ; `meetings.schedule`, `setMeetingType`, `updateNotes`, `addAgendaPoint`,
    `updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint`, `addParticipant`, `updateParticipant`, `removeParticipant`,
    `addAttachment`, `removeAttachment`, `restoreAttachmentFile`, `createProposal`, `rejectProposal`, `generateMinutes`,
    `saveMinutesDraft`, `publishMinutes` (18) ; `recordings.startCapture`, `appendCapture`, `pauseCapture`, `resumeCapture`,
    `stopCapture`, `abortCapture`, `recoverCapture`, `recordConsent`, `importAudio`, `transcribe` (I-l), `extractActions` (11) ;
  - `MEETING_MODULE_METHODS` (8) : les méthodes `meetings.*` de `MEETING_WRITES` dont la règle de cible est `entity()` ou
    `moduleEntity()` : `updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint`, `updateParticipant`, `removeParticipant`,
    `removeAttachment`, `restoreAttachmentFile`, `rejectProposal` ; pour elles seules, la réunion rendue par le module des réunions
    compte (`resolvesToMeeting`) ;
  - `EXTRACTION_SEND` = `{ method: 'providers.run', topLevelMethod: 'recordings.extractActions' }` [D Q-RO-IA (a)] ;
  - `CALL_MEETING_METHODS` = `recordingShares.publishProposals` [D Q-RO-IA (a)] : **seules méthodes qui reçoivent `callMeeting`** ;
  - `PUBLICATION_SERVICE_WRITE` = `{ method: 'proposals.create', topLevelMethod: 'recordingShares.publishProposals' }` ;
  - `MEETING_NAMESPACE_REFUSED` = ensemble vide (écriture `meetings.*` ou `recordings.*` qu'une tranche voudrait refuser au compte
    partiel en le disant) ;
  - préfixes de la classe de refus `assistant` : `providers.`, `assistantProposals.` (AC-15 d'`assistants-projet-admin`).
- **Contenu** — fonctions pures, sans état ; l'appelant (RO-2) ne les appelle que pour un compte dont la portée sur le projet de la
  cible est `partial`, en mode équipe, hors rejeu reçu, après une décision ordinaire accordée :
  - **`PartialWriteCall`** = `{ method: string; nature: AccessNature; always: boolean; topLevelMethod: string | null; nested: boolean;
    serviceWrite: boolean; targetIsMeeting: boolean; designatedAction: boolean; callMeeting: 'writable' | 'not_writable' |
    'unverifiable' | null }` :
    - `method`, `nature`, `always` : la capacité décidée (pour une écriture de service : la méthode du noyau, par exemple
      `proposals.create`) ;
    - `topLevelMethod`, `nested` : `callInfo().method` et `callInfo().depth > 0` (`workspace/session.ts` l. 182-183 ; tout appel de
      premier niveau a une opération, même non capturé, `api/dispatcher.ts` l. 211-235 ; un appel imbriqué en hérite, l. 206) ;
    - `serviceWrite` : décision prise dans `authorizeServiceWrite` ;
    - `targetIsMeeting` : rendu par `resolvesToMeeting` ;
    - `designatedAction` : l'appelant a trouvé, sur l'élément **enregistré** visé (`lookup.item(objectId)`), que le compte y est
      désigné (`designatedOn`, ACC-1a) ; faux sans `objectId` (I-k) ;
    - `callMeeting` : pour une méthode de `CALL_MEETING_METHODS` seulement, réunion de l'appel résolue par l'appelant (la réunion de
      l'extraction publiée) ; `'unverifiable'` au rejeu au point ; ignoré pour toute autre méthode ;
  - **`partialWriteRule(call): { pass: 'not_write' | 'designated' | 'meeting' | 'extraction' | 'publication' } | { refusal:
    PartialWriteRefusal }`**, règles dans l'ordre (la première qui s'applique) :
    1. `nature === 'read'` ou `always` → `pass: 'not_write'` (une lecture n'est pas une demande à l'assistant, I-j) ;
    2. `method ∈ ACCEPTANCES` → refus `acceptance` ;
    3. `designatedAction` et `method ∈ DESIGNATED_WRITES` → `pass: 'designated'` [D Q-DES-W (b)] ;
    4. `targetIsMeeting` et `method ∈ MEETING_WRITES` → `pass: 'meeting'` [D Q-RO (b)] ;
    5. `method === EXTRACTION_SEND.method`, `nested` et `topLevelMethod === EXTRACTION_SEND.topLevelMethod` → `pass: 'extraction'`
       [D Q-RO-IA (a) : l'envoi que fait l'extraction] ;
    6. `method ∈ CALL_MEETING_METHODS` et `callMeeting` vaut `'writable'` ou `'unverifiable'` → `pass: 'publication'` [D Q-RO-IA (a)] ;
    7. `serviceWrite`, `method === PUBLICATION_SERVICE_WRITE.method` et `topLevelMethod === PUBLICATION_SERVICE_WRITE.topLevelMethod` →
       `pass: 'publication'` (écritures de service de la publication, dont l'appel de premier niveau est passé par la règle 6 ; la
       décision ordinaire « Créer une proposition » reste faite) ;
    8. sinon → refus : `designated` si `designatedAction` (« Sur une action où vous êtes désigné·e, votre compte, qui ne lit qu'une
       partie de ce projet, peut en modifier les champs et en changer l'état, mais ni la supprimer ni créer d'élément. »), `assistant`
       si `method` commence par un préfixe de la classe (« Lecture seule : votre compte ne lit qu'une partie de ce projet ; seule
       l'extraction des actions de la transcription de votre réunion vous est permise auprès de l'assistant. »), sinon `read_only`
       (« Lecture seule : votre compte ne lit qu'une partie de ce projet. ») ; le refus `acceptance` dit : « … ; accepter une
       proposition demande de lire tout le projet. » [P : textes] ;
  - **`partialWriteRefused(call): PartialWriteRefusal | null`** : la même règle, réduite au refus (ce qu'appelle RO-2) ;
  - **`resolvesToMeeting(input: { method: string; target: CallTarget; moduleObjectTypeKey: string | null }, isMeetingType: (typeKey:
    string) => boolean): boolean`** : vrai si et seulement si `target.typeKey` est donné et `isMeetingType(target.typeKey)`, **ou**
    `method ∈ MEETING_MODULE_METHODS` et `moduleObjectTypeKey` est donné et `isMeetingType(moduleObjectTypeKey)`. `isMeetingType` :
    « le type porte le trait `meeting` dans la méthode du projet », critère même du module des réunions (`meetings/service.ts` l. 246).
    `moduleObjectTypeKey` : type de l'objet que le module des réunions nomme pour l'appel (`moduleTarget`), s'il est dans le projet de
    la cible ; calculé par RO-2 pour les seules méthodes de `MEETING_MODULE_METHODS`. Pourquoi cette entrée : la cible de
    `meetings.rejectProposal` (et d'`acceptProposal`) est résolue par l'historique de la proposition, **sans type** (M9, §1.3.1) ; sans
    elle, la règle 4 refuserait le rejet même à Max (défaut majeur 1 de la relecture). Les autres parties d'une réunion (points,
    participants, pièces jointes) arrivent déjà typées, faute d'événements à leur identifiant (§1.3.1) ; les cibles des
    enregistrements aussi (`recordings/service.ts` l. 1388-1420) ; une cible `newItem` ou `proposal` de création porte le type à créer
    (`targets.ts` l. 171, l. 183-187). Jamais `sourceKind`, `sourceId` ni `sourceItemId` ;
  - **`partialWritePreview(rule: CapabilityRule): { decision: 'partial' | 'denied'; classes: PassClass[]; explanation: string } |
    null`** : pour l'aperçu (`effective`) d'un projet où le compte est `partial`. `null` pour une lecture, une méthode `always` ou une
    règle de cible `workspace` (hors prédicat). Sinon, **sur les mêmes listes** : `denied` (explication du refus `acceptance`) pour
    `ACCEPTANCES` ; classes = `designated` si `DESIGNATED_WRITES`, `meeting` si `MEETING_WRITES`, `extraction` si
    `method === EXTRACTION_SEND.method`, `publication` si `CALL_MEETING_METHODS` ou `method === PUBLICATION_SERVICE_WRITE.method` ;
    aucune classe → `denied` (explication de la règle 8) ; sinon `partial` avec `explainPartial(classes)` : « Lecture seule : votre
    compte ne lit qu’une partie de ce projet ; permise seulement » suivi, joints par « et », de « sur les actions où vous êtes
    désigné·e (modifier, changer l’état) », « sur les réunions », « pour l’extraction des actions de la transcription de votre
    réunion », « pour la publication des actions extraites de votre réunion » [P : textes]. Une capacité qui ne vise jamais une
    réunion (`links.create`, `links.delete`, `connectors.run`, `documents.importVersion`, `recordingShares.stop`…) est donc `denied`,
    et l'aperçu ne l'annonce plus « seulement sur les réunions » (défaut majeur 2) [V : `t2-RO1`].
- **Liste ouverte ou fermée** (tranché) : **ouverte pour le catalogue, fermée pour les exceptions**. Une méthode absente des listes est
  refusée par la règle 8 et `denied` dans l'aperçu ; l'essai de cohérence parcourt le catalogue tel qu'il est : une tranche qui ajoute
  une méthode (`sd-T1c`, `ap-T0`, T1a, ACC-2, ACC-9, T2a…) n'a rien à changer dans RO-1 et ne la casse pas. **Seul couplage** : une
  écriture `meetings.*` ou `recordings.*` qui vise un projet doit être classée (`MEETING_WRITES`, `ACCEPTANCES` ou
  `MEETING_NAMESPACE_REFUSED`) ; parmi les tranches connues, seule **ACC-1b** en ajoute une (`meetings.setDesignatedAccess`, cible
  `item('meetingId')`) : elle l'inscrit dans `MEETING_WRITES` (§3, ACC-1b ; série de `partial-write.ts` au §3.2). Aucune tranche des
  fiches voisines n'en ajoute [V : `grep` des fiches, §1.6]. RJ (`rejectProposal` : `entity()` → `moduleEntity()`) ne change pas
  `MEETING_MODULE_METHODS` (règle `entity` ou `moduleEntity`) : RO-1 et RJ s'intègrent dans n'importe quel ordre.
- **Essais** (`acces-lecture-seule-regle.test.ts`, unitaire) — **rouges à la tête** (module absent) :
  - **cas** (chacun échoue si la règle dite change) :
    - lecture et `always` : aucun refus ;
    - `meetings.acceptProposal` sur une réunion et `proposals.accept` d'une création de type réunion (`targetIsMeeting`) : refus
      `acceptance` (échoue si la règle 4 passe avant la règle 2) ;
    - action désignée : `items.update`, `items.transition` → passent (`designated`) ; `items.delete`, `items.restore`,
      `proposals.create`, `links.create`, `documents.importVersion` → refus `designated` ; `items.create` (sans `objectId`,
      `designatedAction` faux, type action) → refus `read_only` ;
    - réunion : `meetings.updateNotes`, `proposals.reject`, `items.delete` d'une réunion, `items.create` et `meetings.schedule` d'un
      type réunion, `recordings.transcribe` → passent (`meeting`) ; `documents.importVersion`, `links.delete`, `connectors.run` avec
      `targetIsMeeting` vrai → **refusés** (hors `MEETING_WRITES`) ;
    - **rejet d'une proposition de réunion** : `resolvesToMeeting({ method: 'meetings.rejectProposal', target: { projectId, objectId }
      (sans type), moduleObjectTypeKey: 'reunion' })` → vrai, puis `meetings.rejectProposal` passe (`meeting`) — cas de Max à la tête et
      de Rémi après RJ ; même entrée pour `links.delete` → faux ; `meetings.rejectProposal` sans réponse du module (`null`) → faux, refus
      `read_only` ;
    - assistant : `providers.run` imbriqué sous `recordings.extractActions` → passe (`extraction`) ; `providers.run` de premier niveau
      (avec ou sans réunion source : RO-1 ne lit aucun paramètre) → refus `assistant` ; `providers.run` imbriqué sous `imports.execute`
      → refus ; `providers.ask` et `assistantProposals.publish` (noms prévus par la T0 des assistants, absents du catalogue à la tête)
      → refus `assistant` ;
    - publication : `recordingShares.publishProposals` avec `callMeeting` `writable` ou `unverifiable` → passe ; `not_writable` ou
      `null` → refus ; **`recordingShares.stop`, `purge`, `preview`, `publish`, `requestGrant` avec `callMeeting` `writable`** → refus
      `read_only` (hors `CALL_MEETING_METHODS` : état de RO-1 ; une réponse « oui » à Q-RO-SH les y ajoute dans RO-2) ; écriture de
      service `proposals.create` sous `recordingShares.publishProposals` → passe ; sous `imports.execute` ou `providers.run` → refus ;
      écriture de service `links.create` sous `recordingShares.publishProposals` → refus ;
    - `resolvesToMeeting` : vrai pour une cible typée d'un type réunion ; faux pour une action, une cible sans type hors
      `MEETING_MODULE_METHODS`, une cible d'espace ; vrai pour une création (`newItem`) d'un type réunion quel que soit `sourceKind` ;
  - **cohérence sur tout le catalogue, énoncé unique** : pour chaque règle `R` de `buildRules(API_MODULE_PARAMS)` de nature `write`
    ou `admin`, de statut autre que `always`, et dont la cible n'est pas `workspace`, soit `E(R)` l'ensemble des classes par lesquelles
    `partialWriteRule` laisse passer un appel de méthode `R.method`, sur **toutes** les combinaisons de `targetIsMeeting` (faux, vrai),
    `designatedAction` (faux, vrai), `callMeeting` (`writable`, `not_writable`, `unverifiable`, `null`), `nested` (faux, vrai),
    `serviceWrite` (faux, vrai) et `topLevelMethod` (`null`, `recordings.extractActions`, `recordingShares.publishProposals`,
    `imports.execute`) ; alors `partialWritePreview(R)` vaut `{ decision: 'denied' }` si `E(R)` est vide, et `{ decision: 'partial',
    classes: E(R), explanation: explainPartial(E(R)) }` sinon ; pour toute autre règle (lecture, `always`, cible `workspace`),
    `partialWritePreview` rend `null` ;
  - **classement fermé des réunions** : toute écriture `meetings.*` ou `recordings.*` de cible autre que `workspace` est dans
    `MEETING_WRITES`, `ACCEPTANCES` ou `MEETING_NAMESPACE_REFUSED` ; chaque méthode des listes existe au catalogue ; chaque méthode de
    `MEETING_WRITES` a une règle de cible `item`, `entity`, `moduleEntity`, `newItem`, `proposal` ou `firstOf` ; `MEETING_MODULE_METHODS`
    est exactement l'ensemble des méthodes `meetings.*` de `MEETING_WRITES` dont la règle est `entity` ou `moduleEntity` ;
  - **capables d'échouer** [V : `t2-RO1`, même code écrit dans une sonde] : à la tête du catalogue, 0 incohérence sur 88 ; la règle 4
    sans `MEETING_WRITES` (défaut de la v15) en donne 50, la règle 6 sans `CALL_MEETING_METHODS` 84 ; une écriture `meetings.*` non
    classée fait échouer le classement fermé.
- **Pourquoi prête** : aucune question (les cinq décisions qu'elle traduit sont prises ; I-l et I-n sont signalées sans question,
  §4.5, et ne changeraient qu'une ligne de `MEETING_WRITES` ; Q-RO-SH et Q-DES-DOC ne changent pas ses règles : une réponse « oui » à
  Q-RO-SH ajoute des méthodes à `CALL_MEETING_METHODS` dans RO-2, et les documents liés sont une liste ajoutée par RO-2 après
  Q-DES-DOC) ; deux fichiers nouveaux, touchés par aucune tranche en construction (`ap-T0` comprise), prise au registre ou prête d'une
  fiche voisine (§1.6) ; indépendante d'`ap-T0` et de RJ (catalogue lu tel qu'il est, aucun fichier commun) ; intégrable seule (aucun
  appelant : rien ne change) ; essais rouges à la tête. **Moment A** : C-3 (`src/core/access/**`, comme ACC-1a). **Estimation** :
  2 à 3 h.

### RJ : rejet d'une proposition de réunion décidé sur la réunion (M9) — en file (après `ap-T0`, `catalog.ts`)

- **UC.** UC-08 (M9), UC-29, UC-36 ; [D] Q-RO (b) (« garde les écritures de sa réunion (… rejeter une proposition) ») ; I-n [H pour
  les comptes qui ne sont pas de portée partielle, §4.5].
- **Constat** [V : sonde de relecture ; `t2-RJ`] : `meetings.rejectProposal` a pour cible `entity()` (`catalog.ts` l. 260) ; son `id`
  est celui d'une proposition du noyau, qui a ses propres événements (`modules/core/proposals.ts` l. 228-232, l. 430) ; la cible est
  donc résolue par l'historique en `{ projectId, objectId: id de la proposition }`, **sans type** (`targets.ts` l. 155-157), et le
  module des réunions n'est pas consulté (l. 231). Une écriture limitée au type réunion ne couvre pas une cible sans type
  (`decision.ts` l. 58-59), ni une écriture limitée à l'objet réunion (l'objet est la proposition) : Rémi et Obj1 sont refusés. Max
  (groupe `meetings` en écriture sur le projet) passe.
- **Comportement** : `catalog.ts` l. 260, `entity()` → `moduleEntity()` (aide l. 81). `resolveCallTarget` consulte alors d'abord le
  module (`targets.ts` l. 225-229) avec le seul paramètre `id` ; le module des réunions rend la réunion de la proposition
  (`meetings/access.ts` l. 20, l. 35-41), typée par `fromModule` (l. 245-247). Proposition qui ne vient pas d'une réunion : le module ne
  la connaît pas, la résolution reste celle d'aujourd'hui, et le gestionnaire répond « Cette proposition ne provient pas d’une
  réunion. » (`meetings/service.ts` l. 1088). **`meetings.acceptProposal` ne change pas** (`entity()`, l. 259) : la typer ouvrirait
  l'acceptation, donc la création d'éléments du projet, à qui n'écrit que les réunions (contraire à Q-RO (b)). Aucun contrat, aucune
  migration, aucun écran.
- **Qui change** [V : `t2-RJ`] : seuls les comptes dont l'écriture couvre la réunion sans couvrir tout le projet (portée type
  « réunion » ou objet = la réunion) gagnent le rejet des propositions **de cette réunion** ; un compte limité à une autre réunion
  (Obj2), un compte limité au type action (Tia) et un compte qui écrit tout le projet (Max) ne changent pas ; l'acceptation ne change
  pour personne. Au point, même décision (rejeu avec les contrôles du compte auteur ; `meeting_proposals` répliquée) ; point ancien :
  refus montré (§2.5).
- **Fichiers** : `src/core/access/catalog.ts` (une ligne) ; `tests/integration/acces-rejet-reunion.test.ts` (nouveau).
- **Essais** (mode équipe ; comptes de `t2-RJ`) : Rémi et Obj1 rejettent une proposition de Copil (**rouges** à la tête [V]) et le
  motif est inscrit au journal de la réunion (`proposal_rejected`) ; Obj2 (autre réunion) et Tia (type action) refusés avant et après
  (gardes) ; Max accepté avant et après (garde) ; `meetings.acceptProposal` refusé à Rémi, Obj1, Obj2 et Tia, accepté à Max, avant et
  après (garde : échoue si l'acceptation est typée par erreur) ; proposition hors réunion : même `VALIDATION` qu'à la tête (garde de la
  résolution par l'historique) ; la même opération de Rémi rejouée au point réel : acceptée, la proposition rejetée sur les deux postes ;
  aucun essai existant ne change [V : `t2-suites`, 21 fichiers verts avec la ligne de RJ].
- **Pourquoi en file et non prête** : aucune question (I-n est signalée sans question ; une réponse contraire du propriétaire pour les
  comptes non partiels ne retirerait pas RJ, qu'exige Q-RO (b) pour le compte partiel, mais demanderait une règle distincte — rejet
  décidé sur la réunion pour le seul compte de portée partielle —, que la fiche ne recommande pas) ; intégrable seule (ne fait qu'ouvrir une écriture décidée) ; essais
  rouges à la tête ; **mais `catalog.ts` est tenu par `ap-T0`** (quatrième vague, « aucune autre tranche dessus »). **Ordre imposé**
  (`catalog.ts`, un responsable à la fois) : `ap-T0` → RJ si `sd-T1c` n'est pas lancée (elle attend aussi `sd-T3a`), sinon `sd-T1c` →
  RJ ; puis ACC-1b. **Moment A** : C-3 (`catalog.ts`, COORD, une ligne du bloc des réunions). **Estimation** : 1 à 1,5 h.

### E2-b : refus avant l'envoi d'un appel direct avec une réunion source non citable — en file (après E2 et `ap-T0`)

- **UC.** UC-08 (M3), UC-40 ; R-21 ; D9 (assistants) pour l'esprit.
- **Constat** [V : code] : un compte qui lit une réunion sans pouvoir y proposer peut la choisir comme « Réunion source »
  (`AssistantsTab.tsx` l. 61-66, l. 161-168 ; indice l. 144) ; après E2, son texte part chez le fournisseur (`run()`, boucle d'envoi
  l. 734), puis toutes ses propositions sont refusées (l. 872-914).
- **Comportement** [P, corrigé en v15 selon le défaut 4 de l'annexe] : dans `run()` **seulement**, **avant `prepare`** (l. 709) — et
  non après, comme l'écrivait la v14 : `prepare` contrôle déjà `sourceItemId` (l. 670-673) et rendrait `NOT_FOUND` pour une source
  inconnue et `VALIDATION` pour une source d'un autre projet, avant le contrôle prévu — si `p.sourceItemId` est donné et que l'appel
  n'est pas différé (`recordingGuard.defer`, l. 825), `this.s.proposals.assertCitableSource(p.projectId, p.sourceItemId)` (règle 3
  d'E2, même décision, même message) ; refus `FORBIDDEN` avant tout envoi ; jamais au rejeu reçu. L'aperçu (`preview`, l. 704-706)
  garde les réponses de `prepare` : limite (§2.8). Écran : l'indice dit la condition (« Les actions validées seront reliées à cette
  réunion si votre compte peut y créer des propositions ; sinon rien n'est envoyé. »).
- **Avec RO** : pour un compte de portée `partial`, RO-2 refuse `providers.run` direct avant même le gestionnaire (`check()`,
  Q-RO-IA) ; E2-b vaut pour les autres comptes.
- **Fichiers** : `src/backend/modules/providers/service.ts` (`run()`), `src/renderer/features/providers/AssistantsTab.tsx` (indice,
  l. 144) ; essai nouveau `tests/integration/acces-rattachement-envoi.test.ts`.
- **Essais** (fournisseur simulé qui compte les requêtes) : Direct, source Copil : une requête après E2 seule, aucune après E2-b, refus
  `FORBIDDEN` (rouge) ; **Direct, source inconnue et source d'un autre projet : même code et même message qu'une source non citable,
  aucune requête** (rouge : `NOT_FOUND` et `VALIDATION` à la tête) ; Direct sans source : requête et propositions (garde) ; compte qui
  écrit Copil, source Copil : rattachées (garde) ; Obs, `providers.preview` avec la source Copil : même décision (garde : `prepare`
  inchangé) ; extraction en équipe (différée) : brouillons créés (garde) ; e2e `providers-meeting-source` rejoué.
- **Dépendances** : E2 ; `providers/service.ts` après `ap-T0` (registre l. 493) ; `AssistantsTab.tsx` : ordre au moment A avec les T4
  et T5 des assistants. Aucune question. **Estimation** : 1,5 à 2,5 h.

### `fuites-reunion-reponses` (FRR) : réponses de la réunion selon les décisions du 18 octobre — en file (après `sd-T3a`)

- **UC.** UC-08 (M1-d), UC-29. Chantier de sécurité, COORD.
- **Fichiers** : `src/backend/modules/access/service.ts` (`filterMeetingDetail`, l. 1771-1779 ; `reduceMeetingProposal`, l. 1791-1793 ;
  `filterMeetingProposal`, l. 1782 ; lecture par lot des titres de création) ; nouveau `src/backend/modules/access/citations.ts` ; essais
  nouveaux `tests/integration/acces-canaux-reunion.test.ts` (§3.4) et `tests/unit/acces-citations.test.ts` ;
  `tests/integration/acces-fuites-preparation-divergences.test.ts` adapté. Aucun contrat, aucune migration.
- **Comportement** : lignes i1 (restreinte), i2, i3, i6 pour `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`,
  `createProposal` ; ordre du jour (i5) et compte rendu (i7) inchangés ; la réponse de `proposals.create` n'est pas touchée (E1).
- **Essais** : lignes de la matrice dont la colonne « Corrigé par » est FRR, FHL ou vide ; rouges à la tête : B1, B7, C1 ; gardes :
  les autres, dont B9 (objet relié par un tiers : retiré avant et après).
- **Dépendances** : `sd-T3a` (même `access/service.ts`, en construction) ; aucune dépendance de contenu à E2 ni à RO. **Moment A** :
  C-3, C-6, C-15. **Estimation** : 6 à 8,5 h.

### ACC-1b : mode d'accès des personnes désignées — en file (après `ap-T0`, `sd-T1c` et RJ sur `catalog.ts` ; après RO-1 sur `partial-write.ts`)

- **UC.** UC-08 (D-UC08-ACC), UC-36.
- **Fichiers** : `src/core/contracts/api/meetings.ts` ; `src/core/access/catalog.ts` (`setDesignatedAccess` : écriture, cible
  `item('meetingId')` ; `setDesignatedAccessDefault` : administration, cible l'espace) ; **`src/core/access/partial-write.ts`** (une
  entrée : `meetings.setDesignatedAccess` dans `MEETING_WRITES`, écriture de sa réunion, D-UC08-ACC « choisi par […] le créateur de la
  réunion » ; sans elle, le classement fermé de l'essai de RO-1 échoue, et RO-2 la refuserait au créateur partiel) et
  `tests/unit/acces-lecture-seule-regle.test.ts` (un cas : la méthode passe sur une réunion) ;
  `src/backend/modules/meetings/{service,index,migrations}.ts` ; `tests/unit/migrations-frozen.test.ts` (entrée à l'intégration) ;
  `tests/integration/acces-mode-designe.test.ts` (nouveau).
- **Comportement** [D D-UC08-ACC ; C-12] : trois modes `request`, `read`, `read_write` ; défaut `request` ; choix par le créateur ou
  l'administrateur, journalisé, à l'origine et au point ; mode applicable à une action : celui de la réunion qui la cite, le plus fermé
  si plusieurs ; aucune décision de lecture ou d'écriture ne change avant ACC-2.
- **Essais** : comme en v14 (créateur, administrateur, refus d'un tiers, journal, « le plus fermé », réplication au point réel, rejeu
  reçu ; Rémi, portée `partial`, créateur, choisit le mode de sa réunion — garde aussi après RO-2).
- **Dépendances** : `catalog.ts` après `ap-T0` et `sd-T1c` (registre l. 527, l. 537-538) et après RJ (§3.2) ; `partial-write.ts` et son
  essai après RO-1 ; `migrations-frozen.test.ts` : une entrée par intégration ; `meetings/**` avant `sd-T0m` et T1g-n. Aucune question.
  **Estimation** : 3,5 à 5,5 h.

### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions produites, 10A sur le poste détenteur — en file (après FRR)

- **UC.** UC-30, UC-08 (M1-g).
- **Règle** [D 10A, Q-14, Q-DOC (a) ; P] : la permission dérivée « invité » couvre la réunion, ses pièces jointes et ses documents
  produits ; pour une décision ou action produite, elle ne s'applique que si la portée du compte est autre que `partial`.
- **Fichiers** : `src/backend/modules/types.ts` (`guestRelation`, `ManagedDocumentPorts`, `BackendModule.managedDocuments?`) ; nouveau
  `src/backend/modules/documents/managed.ts` ; `documents/index.ts` ; `meetings/guests.ts` ; `access/reach.ts` ; `access/service.ts` ;
  essais `tests/unit/acces-relation-invite.test.ts`, `tests/integration/documents-geres.test.ts` (nouveaux), `acces-canaux-reunion`
  étendu (B5, B5d), essai « invité relié » adapté (C-10).
- **Essais** : comme en v14 (Bea et Cara refusées sur la décision produite ; Gil et un invité `entire` accordés ; égalité du port avec
  `docContext` ; garde B5d).
- **Dépendances** : FRR (`access/service.ts`) ; `documents/index.ts` après `sd-T2c` (en construction) ; `types.ts` en série avec
  `sd-T1d`, CF-R, CF5. **Le port `managedDocuments` sert aussi RO-2 et ACC-2 (documents liés).** **Estimation** : 3,5 à 5 h.

### RO-2 : lecture seule imposée par le noyau au compte de portée `partial` — en file (après FIP-a et RJ ; attend Q-RO-SH et Q-DES-DOC)

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), Q-RO (b), Q-RO-IA (a), Q-DES-W (b).
- **Prédicat** [D Q-PART (a), I-i] : compte (de l'appel, ou de l'opération de service) dont `reachFor(account, projectId)` vaut
  `'partial'` (`access/service.ts` l. 2309 ; `reach.ts` l. 54-83) sur le projet de la cible résolue ; mode équipe ; cible d'espace :
  hors prédicat.
- **Comportement** :
  1. **`check()`** (l. 720-816) : après la décision ordinaire, les permissions dérivées et les fichiers sources, **si la décision est
     accordée** et le prédicat vrai, `partialWriteRefused({ … })` (RO-1) avec :
     - `topLevelMethod`, `nested` : `this.s.callInfo()` (les contrôles s'exécutent dans le contexte de l'appel, `api/dispatcher.ts`
       l. 276-278) ;
     - `targetIsMeeting` : `resolvesToMeeting({ method, target, moduleObjectTypeKey }, t => trait meeting du type dans
       this.s.projects.methodOf(projet))`, avec `moduleObjectTypeKey` calculé **pour les seules méthodes de `MEETING_MODULE_METHODS`**
       (RO-1) : `this.lookupWith(modules).moduleTarget(method, params)` ; si la réponse nomme un objet du même projet que la cible,
       son type (`this.lookup.item(objectId)?.typeKey`), sinon `null`. Le module des réunions répond aussi au point
       (`meeting_proposals` est répliquée, `meetings/index.ts` l. 81) ;
     - `designatedAction` : `target.objectId` donné et `designatedOn(this.lookup.item(target.objectId), account.name, méthode)`
       (ACC-1a) ;
     - `callMeeting` : pour les méthodes de `CALL_MEETING_METHODS` seulement (RO-1 : `recordingShares.publishProposals`) — hors rejeu, réunion de l'extraction par
       `this.lookupWith(modules).moduleTarget(method, params)`, que le module des enregistrements résout désormais (point 3) en
       `{ projectId, objectId: meeting_id }` ; `'writable'` si la décision **ordinaire** de `recordings.extractActions` sur cette réunion
       est accordée (« sa réunion » = une réunion dont il peut faire extraire les actions, I-j), `'not_writable'` sinon ou si le module
       ne la trouve pas ; au rejeu au point (`replaySource` `point` ou non dite) : `'unverifiable'` ;
     refus : `FORBIDDEN`, message de RO-1, nom du projet masqué selon `listsProject` (comme le refus ordinaire : `shownName`, l. 740-741 ; message recalculé, l. 805), trace par
     `recordDenial` (l. 807) ;
  2. **`authorizeServiceWrite`** (l. 598-631) : même règle pour le compte de l'opération (`serviceWrite: true`), **sauf au rejeu
     reçu** (`callInfo().replayed && replaySource === 'received'`) ; elle couvre aussi les décisions à blanc des modules
     (`checkServiceWrite`) : une décision à blanc de « Créer une proposition depuis une réunion » sur une réunion (E2) reste accordée
     par la règle 4 ;
  3. **module des enregistrements** : `resolveRecordingSharesAccessTarget` (`recordings/service.ts` l. 1430-1445) gagne une branche
     `extractionId` : extraction lue dans `recording_extractions` jointe à `recording_transcripts`, rendue `{ projectId, objectId:
     meeting_id }` **seulement si `projectId` des paramètres est celui de l'extraction** ; la résolution ordinaire de
     `publishProposals` (règle `project()`, `catalog.ts` l. 457) ne consulte le module que pour un projet inconnu (`targets.ts`
     l. 230-232), auquel cas la branche rend `undefined` : **aucun effet sur la décision ordinaire** (case d'essai) ;
  4. **documents liés à une action désignée** : branche ajoutée à `partial-write.ts` selon la réponse à Q-DES-DOC (champs et état du
     document ; ou en plus `documents.importVersion` et `documents.generate` ; ou rien), document lié reconnu par un lien `links` entre
     l'action désignée et un document géré (port `managedDocuments`, FIP-a) ;
  5. **partage des transcriptions** (`recordingShares.publish`, `requestGrant`, `preview`, `stop`, `purge`) : selon la réponse à Q-RO-SH
     — refus (règle 8 de RO-1, rien à ajouter), ou ajout des méthodes retenues à `CALL_MEETING_METHODS` dans `partial-write.ts`, avec
     la réunion de l'enregistrement ou du partage résolue comme au point 3 (`callMeeting`) et la même limite au point ;
  6. **aperçu** (`effective`, l. 3176-3226) : pour un projet où le compte est `partial`, chaque capacité d'écriture accordée prend la
     décision et l'explication de `partialWritePreview` (RO-1) ; `ACCESS_NOTICES` (l. 103-112) gagne la ligne de la lecture seule et de
     ses exceptions.
- **Capacités retirées par RO-2, liste fermée** (compte de portée `partial`, projet concerné, mode équipe) : toute écriture ou
  administration dont la cible est le projet ou un de ses objets, **sauf** : écritures de ses réunions (rejet compris) ;
  `recordings.extractActions` et son `providers.run` imbriqué ; `recordingShares.publishProposals` d'une extraction de sa réunion et ses
  écritures de service ; `items.update` et `items.transition` d'une action désignée ; selon les réponses, documents liés et partage des
  transcriptions. **Retirées en particulier** : toute acceptation (`meetings.acceptProposal`, `proposals.accept`) ; `providers.run`
  direct, même avec sa réunion comme source ; `items.delete`, `items.restore` d'une action désignée ; `items.create` ;
  `proposals.create` hors élément de type réunion ; `links.*` ; les demandes prévues par la T0 des assistants (`providers.ask`…).
  **Inchangés** : tout compte de portée `entire`, `none` ou `guest` (Basile, Pia, invités) ; le mode individuel ; les lectures ; les
  méthodes « toujours permises » ; le rejeu reçu.
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, `effective`, `ACCESS_NOTICES`) ;
  `src/core/access/partial-write.ts` (branche des documents liés) ; `src/backend/modules/recordings/service.ts`
  (`resolveRecordingSharesAccessTarget`) ; essais `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau),
  `tests/integration/acces-canaux-reunion.test.ts` (G1, C7b, C8, C10, C10b) ; **suite de T8 et T8-b** : `docs/guide/etats.md` (l. 16),
  `docs/guide/03-methodes-studio.md` (l. 9), `tests/unit/guide-limites-uc08.test.ts` — « lecture seule du lecteur partiel », « rédacteur
  partiel » (Q-RO, Q-RO-IA) et « action désignée d'un compte partiel » (Q-DES-W) passent de « conçu, non disponible » à « Intégré, non
  vérifié de bout en bout » (jusqu'à l'e2e de T2c), avec la règle retenue pour Q-RO-SH et Q-DES-DOC.
- **Essais** (`acces-lecture-seule-noyau`, mode équipe ; « rouge » : échoue à la tête ; « garde » : verte à la tête, échoue après une
  modification fautive) :
  - **Tia** (lit et écrit le seul type « action », portée `partial`) : `items.update` d'une action non désignée refusé ; `items.create`
    d'une action avec `responsable: 'Tia'` refusé ; `items.update` qui ajoute « Tia » au responsable d'une action non désignée refusé ;
    `proposals.create` d'une création avec ce champ refusé ; `links.create` refusé (rouges [V : RO1, RO2]) ;
  - **Carla** (« @moi », désignée sur ses actions) : `items.update` (titre, champ, phase) et `items.transition` de son action :
    acceptés avant et après (garde [V : W2]) ; **`items.delete` et `items.restore` de son action : refusés** (rouges [V : code,
    `catalog.ts` l. 188-189, aucune règle de lecture seule à la tête]) ; `proposals.create` d'une modification de son action : refusé ;
    une action qu'elle se retire (champ vidé) : modification acceptée, puis `items.update` suivant refusé (garde de I-k) ;
  - **Max** : `meetings.acceptProposal` (MAXA) refusée (rouge [V : RO2, `t2-RJ`]) ; `proposals.accept` d'une création d'un élément de
    type réunion, avec « Accepter une proposition » sur ce type : refusée (rouge [H : déduit de la cible, `catalog.ts` l. 202, non
    sondé]) ; `proposals.reject` de la même et **`meetings.rejectProposal` d'une proposition de création d'action de Copil (MAXR)** :
    acceptées avant et après (gardes [V : RO2, `t2-RJ`] ; MAXR échoue si RO-2 refuse le rejet ; le cas « cible sans type, réunion
    rendue par le module » est essayé dans l'unitaire de RO-1) ;
  - **Rémi et Obj1** (écrivent le type réunion, ou l'objet Copil) : `meetings.rejectProposal` d'une proposition de création d'action de
    Copil : **acceptée après RJ et après RO-2** (garde [V : `t2-RJ`] ; échoue si RO-2 refuse le rejet) ; `meetings.acceptProposal` :
    refusée avant et après ;
  - **Rexia** (portée `partial`, extrait les actions de Copil) : en équipe, `recordings.extractActions` de Copil crée ses brouillons et
    `recordingShares.publishProposals` publie autant de propositions qu'à la tête (gardes [V : rev11b ; rev13 Ext2]) ; **`providers.run`
    direct sans source, puis avec Copil comme source : refusés, aucune requête au fournisseur simulé** (rouges [V : rev11b]) ;
    **publication d'une extraction de Copil après que l'administrateur lui a retiré l'extraction sur Copil (permission d'objet retirée,
    portée toujours `partial`) : refusée à l'origine** (rouge [V : code, aucune décision sur la réunion dans `publishProposals`]) ; la
    même opération **rejouée au point** (source `point`) : acceptée (relevé : limite du §2.8) ; extraction inconnue (identifiant au
    format valide) : refus au même message ;
  - **résolution ordinaire inchangée** : `recordingShares.publishProposals` avec un `projectId` inconnu et une extraction valide : même
    refus qu'à la tête (garde du point 3) ;
  - **rejeu reçu** : une écriture de Tia acceptée par le point avant que sa portée devienne `partial` est appliquée sur un poste à jour,
    sans `receivedFailed` (garde) ; même cas pour une écriture de service de publication ;
  - **aperçu** : pour Tia sur le projet, `items.update` « partielle » avec l'explication de RO-1, `items.delete` « partielle » (réunions
    seulement), `proposals.accept` « refusée » ; pour Basile, aperçu inchangé (`toEqual`) ;
  - **gardes, chacune avec un compte qui appelle la méthode aujourd'hui** : Rémi (écritures du contenu et de l'élément réunion,
    `schedule` avec `typeKey`, `proposals.create` d'un élément de type réunion, `generateMinutes`, `saveMinutesDraft`, `publishMinutes`,
    `setDesignatedAccess` si ACC-1b est intégrée, enregistrements et transcription de Copil) ; **Basile (`entire`) et Pia (`none`)** :
    `items.update` d'une action et de la réunion, `items.delete`, `providers.run` direct acceptés avant et après (essai de Q-PART (a)) ;
    E2 : décision à blanc de « Créer une proposition depuis une réunion » pour Rémi : accordée avant et après ; Noor ; mode individuel ;
    refus expliqué, une ligne au Journal ;
  - selon les réponses : Q-DES-DOC (Zoé et Carla sur le document lié CDC : champs, état, version, archivage) ; Q-RO-SH (Rémi partage la
    transcription de Copil, puis arrête le partage).
- **Effet sur `assistants-projet-admin`** (AC-15, O-9) : `providers.ask`, `askPropose` et `assistantProposals.publish` refusés à un compte
  de portée `partial` (règle 8 de RO-1, classe `assistant` pour les préfixes `providers.` et `assistantProposals.`) ; à transmettre au
  moment A.
- **Dépendances** : RO-1 ; après ACC-1a (en construction) ; **après RJ** (gardes de rejet de Rémi et d'Obj1) ; FIP-a (port
  `managedDocuments`) ; **réponses à Q-RO-SH et Q-DES-DOC** ; série d'`access/service.ts` : `sd-T3a` → FRR → FIP-a → **RO-2** → T1a ;
  série de `partial-write.ts` : RO-1 → ACC-1b (si elle est intégrée avant) → RO-2 ; `recordings/service.ts` : aucune autre tranche ;
  guides après T8-b. N'attend ni ACC-1b ni ACC-2 (Q-DES-W (b) : selon ses rôles, sans le mode) ; si ACC-1b est intégrée avant RO-2,
  la garde `setDesignatedAccess` de Rémi s'ajoute. **Estimation** : 7 à 11 h.

### T1a : lecture distincte de la vue partielle et aperçu exact (noyau) — en file (après RO-2)

- **UC.** UC-08 (M2), UC-36.
- **Fichiers** : contrats `api/core.ts`, `entities.ts` ; `modules/core/handlers.ts` (après E2), `modules/core/projects.ts` ; `catalog.ts`
  (`projects.partialView`) ; `access/service.ts` (`check`, `effective`, `filterResult`, `listsProject`, `partialSummary`) ; nouveau
  `access/partial-read.ts` ; essais nouveaux `acces-vue-partielle`, `acces-apercu-garde`, `acces-sens-inchange` (+ instantané),
  `acces-vue-partielle-charge`, `acces-vue-partielle-sync` ; adaptés `acces-copies`, `acces-resume-projet-partiel`.
- **Comportement** : `listsProject`, `partialSummary` : `reachFor(...) === 'partial'` avec au moins un élément lisible ;
  `projects.list` accordé à tout compte actif qui détient une lecture (C-2) ; `projects.partialView({ id })` ; aperçu exact par les
  fonctions de `check()` (lecture seule de RO-2 comprise).
- **Dépendances** : RO-2 (série d'`access/service.ts`) ; E2 (`core/handlers.ts`) ; ACC-1b (`catalog.ts`) ; C-1, C-2. **Estimation** :
  6 à 9 h.

### T1b : écrans de la vue partielle — en file (après T1a)

- **Fichiers** : `ProjectPage.tsx`, `ProjectsPage.tsx`, `ProjectHistory.tsx`, `my-work/data.ts`, `WorkspaceLayout.tsx`,
  `AllMeetingsPage.tsx`, nouveaux `projects/partial-view.tsx`, `projects/project-list-read.ts` ; essais
  `tests/unit-web/ux-vue-partielle.test.ts`, `tests/e2e/uc08-vue-partielle.spec.ts`.
- **Comportement** : page du projet en vue partielle (bandeau « … Lecture seule. », aucun composant d'écriture hors réunion, note
  D-UC08-3) — la lecture seule est déjà imposée par le noyau (RO-2 avant T1a) ; « Historique » par `callIfAllowed`.
- **Essais** : e2e Tia, Carla, Mia, Doc ; aucun `access_denial`. **Estimation** : 3,5 à 5,5 h.

### T1c : historique du projet dans la vue partielle — en file (après T1b)

- **Fichiers** : `access/service.ts`, `access/partial-read.ts` ; e2e `uc08-vue-partielle-historique` ; essais étendus
  `acces-apercu-garde`, `acces-sens-inchange`, `acces-canaux-reunion`. **Estimation** : 2 à 3,5 h.

### T1g-n, T1g-e : invité sur le poste qui détient le projet — en file (après FIP-a et T1c ; C-5)

- **T1g-n** (noyau) : `meetings.listGuestViews`, `meetings.guestView`, lectures `derived` ; fichiers `api/meetings.ts`, `api/access.ts`,
  `types.ts`, `catalog.ts`, `decision.ts`, `reach.ts`, `access/service.ts`, `access/index.ts`, `meetings/service.ts`, `meetings/index.ts`,
  `meetings/guests.ts` ; essais `meetings-invite-poste-detenteur`, `access-derivees` ; ligne E3. **Estimation** : 5,5 à 8 h.
- **T1g-e** (écrans) : `AllMeetingsPage.tsx`, `GuestCopyPanel.tsx` ; e2e Gil, Cara, Ève. **Estimation** : 1,5 à 2,5 h.

### ACC-2 : accès des personnes désignées sur le poste détenteur, et « Mon travail » (noyau) — en file (après ACC-1b, T1g-n, E2 ; attend Q-DES-DOC)

- **UC.** UC-08, UC-36 ; D-UC08-ACC, Q-VIS (a), **Q-DES-W (b)**.
- **Fichiers** : `types.ts` (port `designatedAccessModeFor`), `meetings/index.ts` et `meetings/guests.ts` ou fichier voisin, `catalog.ts`
  (marque `derived: 'designated'` ; `access.myDesignatedItems`, « toujours permise »), `decision.ts`, `access/reach.ts`
  (`designatedGranted()`), `access/service.ts` (`readsItem`, branché dans `check()`, `itemReader`, `readableItemsOf`, l'aperçu),
  `access/partial-read.ts`, `access/index.ts`, `api/access.ts` ; essais `acces-designe-lecture`, `access-derivees-designe`.
- **Comportement** : mode `read` : lecture de l'action et de ses documents liés ; **`read_write` : en plus, `items.update` et
  `items.transition` de l'action — « la même chose » que Q-DES-W (b) : ni `items.delete`, ni `items.restore`, ni création** ; sur les
  documents liés, ce que fixe la réponse à Q-DES-DOC ; `request` : aucune permission dérivée. Une permission dérivée « désigné » d'écriture
  n'est jamais refusée par RO-2 sur l'action (règle 3 de RO-1). `access.myDesignatedItems({ projectId? })` comme en v14 (Q-VIS (a)).
- **Essais** : comme en v14 (Carla, Tia, Mia, Yves, Gil, Noor, chaque mode ; Yves en `request` ; Zoé désignée par un second champ ;
  case d'E2 rejouée) ; **H3 (`read_write`) : modification et transition accordées ; suppression, rétablissement, création (`items.create`,
  `proposals.create` sur l'action) refusés** ; Zoé, portée `partial` désignée sur une action que sa règle cache, `read_write` : modification
  accordée (dérivée), suppression refusée (RO-2 et mode).
- **Dépendances** : ACC-1a, ACC-1b ; T1g-n (série d'`access/service.ts`) ; E2 ; **Q-DES-DOC** (documents liés) ; port `managedDocuments`
  (FIP-a). **Estimation** : 7 à 11 h.

### ACC-5 : copies des personnes désignées (point) — en file (après ACC-2)

- **UC.** UC-08, UC-42 ; Q-10 (ii), D-UC08-ACC, Q-COPY (a), Q-ACC-W (a) [D].
- **Comportement** : au point, un projet est candidat si `accountReach` = `partial` ou si le compte est désigné avec un mode qui ouvre ;
  sont servis les éléments lisibles et les actions désignées ouvertes, même cachées par une règle (Q-COPY (a)), avec leurs documents
  liés ; la copie reste en lecture seule (`core/handlers.ts` l. 113-121, Q-ACC-W (a)) ; `reach` inchangé (CS-1). Q-DES-W ne change rien :
  la modification se fait sur un poste qui détient le projet.
- **Fichiers** : `access/service.ts` (`accountReadsItem` → `readsItem` ; `copyCandidateProjects`), `sync-server/authority.ts`
  (`partialCopies`) ; essai `tests/integration/acces-copies-designes.test.ts` ; `acces-copies`, `acces-canaux-reunion` (H6 à H9) étendus.
- **Dépendances** : ACC-2 ; `authority.ts` en série avec FIP-b, ACC-9 et `sd-T3a` (en construction), `sd-T0r`, T4, T5. **Estimation** :
  5 à 7,5 h.

### ACC-9 : « Mon travail » sur un poste à copie, actions désignées en mode « demande » (Q-VIS (a)) — en file (après ACC-5)

- **Conception** [P] : lecture à la demande, « toujours permise », sur le modèle de `sync.remoteHistory` : `sync.remoteDesignatedItems`
  → `GET /v1/designated` ; en ligne seulement.
- **Fichiers** : `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/backend/sync-server/server.ts`,
  `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/service.ts`, `src/backend/modules/sync/index.ts`, `catalog.ts`,
  `my-work/data.ts` ; essai `tests/integration/sync-designes-distant.test.ts`.
- **Dépendances** : ACC-5 ; `sync/service.ts` après `sd-T3a` (en construction) et `sd-T1c` et ses suites (ordre au moment A).
  **Estimation** : 3 à 5 h.

### ACC-3 : demande d'accès à l'administrateur — en file (après ACC-2 ; série d'`access/service.ts` après FIP-b)

- **Fichiers** : `api/access.ts` (`requestItemAccess`, `listAccessRequests`, `decideAccessRequest`), `access/service.ts`, `access/index.ts`,
  `access/migrations.ts` (table `access_requests`, répliquée), `catalog.ts`, **`src/core/access/partial-write.ts`** ; essai `acces-demande`.
- **Comportement** : un compte désigné demande l'accès à l'action et à ses documents liés ; l'administrateur décide (décision humaine).
  **Avec RO-2** : la demande d'un compte de portée `partial` désigné sur l'action (cas de Carla sur une action que sa règle cache) ne doit
  pas être refusée par la lecture seule : ACC-3 ajoute dans `partial-write.ts` une liste propre `DESIGNATED_REQUESTS`
  (`access.requestItemAccess`), permise quand `designatedAction` est vrai (une demande n'écrit rien dans le projet) [P] ; jamais dans
  `DESIGNATED_WRITES`, qui reste « champs et état » (Q-DES-W). ACC-3 l'ajoute aussi à la classe `designated` de
  `partialWritePreview` ; l'essai de cohérence de RO-1 vérifie que les deux fonctions suivent la même liste.
- **Estimation** : 5,5 à 8 h.

### T2a, T2b, T2c, T3 : droits annoncés à l'écran (D-UC08-3 (c), D-UC08-6 (A)) — en file

- **T2a** (noyau, après ACC-3) : `access.myItemRights`, `access.myTypeRights`, par la même fonction que `check()` (désignation, lecture
  seule de RO-2, copie reçue). Tia : `update: false` sur une action non désignée ; **sur une action désignée : `update` et `transition`
  selon ses rôles, `delete: false`** (Q-DES-W). **Estimation** : 3 à 4,5 h.
- **T2b** (écrans, après T2a, T1b) : boutons absents avec note (`ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`). 3 à 5 h.
- **T2c** (après T2b) : **Carla modifie et fait avancer son action désignée ; le bouton « Supprimer » est absent avec la note** (Q-DES-W) ;
  Tia : boutons absents hors désignation ; e2e qui fait passer les cellules des guides à « Vérifié sous Linux » pour la lecture seule
  (suite de RO-2). 1,5 à 2,5 h.
- **T3** (après T2a, T1b) : onglets déduits des types lisibles (`projectNavAdapter.ts`, `ProjectPage.tsx`). 1,5 à 2,5 h.

### ACC-4 : écrans de l'accès des personnes désignées — en file (après ACC-3, ACC-5, ACC-9, T2a, T1g-e)

- **Fichiers** : `MeetingView.tsx`, paramètres de l'équipe, `PreparationPanel.tsx`, `my-work/MyWorkPage.tsx` et `my-work/data.ts`,
  `MembersPage.tsx` ; e2e `uc08-acces-designe`, unit-web `ux-acces-designe` ; **guides** (cellule UC-08 complétée, jamais doublée) :
  état atteint pour l'accès des personnes désignées, limite du mode automatique, phrase de Q-ACC-W gardée, phrase de Q-DES-W (T8-b)
  gardée. **Estimation** : 5 à 7,5 h.

### Tranches supprimées ou coupées

- T4, T5 (droits et projection par champ) : D-UC08-5 (A). T6 (vue réservée) : D-UC08-6 (A). T7 (préparation limitée) : D-UC08-7 (2).
- RO-c : Q-PART (a). ACC-6 dans ACC-1a ; ACC-7 dans ACC-2, ACC-4, ACC-9 ; ACC-8 dans ACC-5. RO-IA, RO-DES (v12) fondues dans RO (v13).
- ACC-1 (v12) coupée en ACC-1a et ACC-1b ; **RO (v14) coupée en RO-1 et RO-2 (v15)**.

### 3.1 Fichiers par tranche et chevauchements

Contrôle P-8 de 23 h 50, à `12395101` (§1.6). Colonne « Autres fiches et registre » : tranches en construction (registre) et tranches des
fiches voisines ; l'ordre retenu est donné quand elles partagent le fichier.

| Fichier | Tranches de cette fiche (dans l'ordre) | Autres fiches et registre, ordre retenu |
|---|---|---|
| `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | T8 (intégrée), **T8-b**, RO-2, FIP-b, ACC-4 | aucune |
| `src/core/access/partial-write.ts` (nouveau), `tests/unit/acces-lecture-seule-regle.test.ts` (nouveau) | **RO-1**, ACC-1b (une entrée et un cas), RO-2 (`partial-write.ts`), ACC-3 (`partial-write.ts`) | aucune |
| `src/core/access/designation.ts`, `tests/unit/acces-designation.test.ts` | ACC-1a (en construction) | — |
| `modules/core/handlers.ts`, `modules/core/proposals.ts` | E2 (en construction), T1a (`handlers.ts`) | `sd-T0n` après E2 (`proposals.ts`) |
| `access/service.ts` | FRR, FIP-a, **RO-2**, T1a, T1c, T1g-n, ACC-2, ACC-5, FIP-b (si T1g-n), ACC-3, T2a | **`sd-T3a` (en construction) avant FRR** ; `sd-T4` après |
| `access/citations.ts` (nouveau) | FRR | — |
| `access/partial-read.ts` (nouveau) | T1a, T1c, ACC-2 | — |
| `access/reach.ts` | FIP-a, T1g-n, ACC-2 | — |
| `access/index.ts` | T1g-n, ACC-2, ACC-3 | `wt-q` (inactif) |
| `access/migrations.ts` | ACC-3 | — |
| `core/access/catalog.ts` | **RJ**, ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a | **`ap-T0` (en construction, « aucune autre tranche dessus », registre l. 527) avant RJ** ; `sd-T1c` avant ou après RJ selon le §3.2 point 6, jamais en même temps ; les deux avant ACC-1b |
| `tests/integration/acces-rejet-reunion.test.ts` (nouveau) | RJ | — |
| `tests/unit/access.test.ts` | T1g-n, ACC-2, ACC-9, T2a, ACC-3 | `sd-T1c` avant T1g-n |
| `core/access/decision.ts` | T1g-n, ACC-2 | — |
| `contracts/api/core.ts`, `entities.ts` | T1a ; E2 (comportement) ; RO-2 (comportement) | — |
| `contracts/api/meetings.ts` | ACC-1b, T1g-n | — |
| `contracts/api/access.ts` | T1g-n, ACC-2, T2a, ACC-3 | — |
| `contracts/api/sync.ts`, `core/sync/protocol.ts`, `sync-server/server.ts`, `modules/sync/service.ts`, `modules/sync/index.ts` | ACC-9 | **`sd-T3a` (en construction, `sync/service.ts`)**, puis `sd-T1c` et ses suites, avant ACC-9 (défaut 5 de l'annexe de la v14 : T3a nommée) |
| `modules/types.ts` | FIP-a, T1g-n, ACC-2 | `sd-T1d`, CF-R, CF5 ; `wt-q` |
| `modules/core/projects.ts` | T1a | — |
| `recordings/service.ts` | **RO-2** (`resolveRecordingSharesAccessTarget`) | aucune |
| `providers/service.ts` | E2-b | **`ap-T0` avant E2-b** ; T3 des assistants : ordre au moment A |
| `renderer/features/providers/AssistantsTab.tsx` | E2-b | T4, T5 des assistants : ordre au moment A |
| `meetings/service.ts`, `meetings/index.ts` | ACC-1b, T1g-n, ACC-2 (`index.ts`) | `sd-T0m` : ordre au moment A |
| `meetings/migrations.ts` | ACC-1b | `sd-T0m` |
| `tests/unit/migrations-frozen.test.ts` | ACC-1b, ACC-3 | `cf-CF0` (intégrée), **`ap-T0` (en construction)**, `sd-T1c` et ses suites : une entrée par intégration |
| `meetings/guests.ts` | FIP-a, T1g-n, ACC-2 | — |
| `documents/index.ts`, `documents/managed.ts` (nouveau) | FIP-a | **`sd-T2c` (en construction) avant FIP-a** ; T3, T4 : ordre au moment A |
| `sync-server/authority.ts` | ACC-5, FIP-b, ACC-9 | **`sd-T3a` (en construction) avant ACC-5** ; `sd-T0r`, T3, T4, T5 : ordre au moment A |
| `ProjectPage.tsx` | T1b, T2b, T2c, T3 | — |
| `ProjectsPage.tsx`, `WorkspaceLayout.tsx`, `ProjectHistory.tsx` | T1b | — |
| `my-work/MyWorkPage.tsx`, `my-work/data.ts` | T1b, ACC-9, ACC-4 | — |
| `AllMeetingsPage.tsx` | T1b, T1g-e, ACC-4 | — |
| `tests/integration/acces-canaux-reunion.test.ts` | créé par FRR ; étendu par FIP-a, **RO-2**, T1c, T1g-n, ACC-2, ACC-5, FIP-b | un responsable à la fois (C-8) |
| `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau) | RO-2 | — |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | FRR, FIP-a | — |
| `tests/integration/acces-rattachement-envoi.test.ts` (nouveau) | E2-b | — |
| `tests/integration/acces-mode-designe.test.ts` (nouveau) | ACC-1b | — |

**Disjoints réellement** [V par la table, §1.6] : **T8-b et RO-1** entre elles, avec les tranches en construction (E2, ACC-1a, `sd-T2c`,
`sd-T3a`, `ap-T0`), avec les tranches en file au registre (`sd-T1c`, FRR, ACC-1b, E2-b) et avec les tranches déclarées prêtes des
fiches voisines (`sd-T1c`, T12b de la révision de `sync-documents`). RO-1 n'importe pas `designation.ts` et ne modifie pas `catalog.ts`
(type `CapabilityRule` seulement ; l'essai construit le catalogue par `buildRules(API_MODULE_PARAMS)`). **RJ** partage `catalog.ts`
avec `ap-T0` (en construction) et `sd-T1c` : en file, ordre écrit au §3.2.

### 3.2 Ordre exact

1. **Moment A** (coordination) : C-3 pour **T8-b** (guides, COORD (S)) et **RO-1** (`src/core/access/partial-write.ts`, COORD) ; **au
   registre** : remplacer « Bloquée : `uc08-RO`, par Q-RO-IA et Q-DES-W » (l. 538-539) par « `uc08-RO-1` prête ; `uc08-RJ` en file
   (après `ap-T0`, `catalog.ts`) ; `uc08-RO-2` en file (après `uc08-FIP-a` et `uc08-RJ` ; attend Q-RO-SH et Q-DES-DOC) » ; inscrire
   l'ordre des guides (T8-b → RO-2 → FIP-b → ACC-4, un responsable à la fois) et celui de `partial-write.ts` (point 7) ; inscrire les
   deux questions dans `DECISIONS_A_PRENDRE.md` et les trois interprétations signalées (§4.5) dans la restitution au propriétaire ;
   transmettre à `assistants-projet-admin` l'effet de RO (AC-15) ; C-19 (constat E3).
2. **Dès le moment A fait, en parallèle** (et en parallèle des tranches en construction, `ap-T0` comprise) : **T8-b**, **RO-1**.
3. **Questions au propriétaire** (§4.4), en même temps : Q-RO-SH, Q-DES-DOC.
4. **Entre fiches** [P, réversible] : `access/service.ts` : `sd-T3a` (en construction) puis FRR ; `catalog.ts` : `ap-T0` (en
   construction), puis RJ et `sd-T1c` dans l'ordre du point 6, puis ACC-1b ; `migrations-frozen.test.ts` : une entrée par intégration ; `providers/service.ts` : `ap-T0` puis E2-b ; `AssistantsTab.tsx` :
   E2-b et les T4, T5 des assistants, jamais en même temps ; `documents/index.ts` : `sd-T2c` puis FIP-a ; `authority.ts` : `sd-T3a` puis
   ACC-5.
5. **Série d'`access/service.ts`** (cette fiche) : (`sd-T3a`) → FRR → FIP-a → **RO-2** (après les deux réponses) → T1a → T1c → T1g-n →
   ACC-2 → ACC-5 → FIP-b (si T1g-n est intégrée) → ACC-3 → T2a. **RO-2 passe avant T1a** (v14 : en fin de série) : elle n'attend plus les
   questions du 19 octobre, et la lecture seule du noyau doit précéder la vue partielle à l'écran (T1b) qui l'annonce. Si les réponses à
   Q-RO-SH et Q-DES-DOC tardent, la coordination peut faire passer T1a avant RO-2 (aucun fichier de RO-2 hors `access/service.ts` n'est
   touché par T1a) ; T1b annoncerait alors une lecture seule de l'écran seulement, comme en v14 (C-16).
6. **Série de `catalog.ts`** : (`ap-T0`) → **RJ** dès l'intégration d'`ap-T0` si `sd-T1c` n'est pas encore lancée (elle attend aussi
   `sd-T3a`), sinon (`sd-T1c`) → RJ ; puis ACC-1b → T1a → T1g-n → ACC-2 → ACC-9 → ACC-3 → T2a. Jamais deux de ces tranches en même
   temps.
7. **Série de `partial-write.ts`** et de son essai : RO-1 → ACC-1b → RO-2 → ACC-3 (ACC-1b peut venir après RO-2 : chacune ajoute ses
   entrées ; jamais en même temps).
8. **Série d'`authority.ts`** : (`sd-T3a`) → ACC-5 → FIP-b (après E2 et FIP-a) → ACC-9.
9. **Écrans**, chacun après sa tranche de noyau : T1b (T1a) ; T1g-e (T1g-n, T1b) ; T2b (T2a, T1b) ; T2c (T2b) ; T3 (T2a, T1b) ; ACC-4
   (ACC-3, ACC-5, ACC-9, T2a, T1g-e).

**Aucune tranche intégrée seule ne rouvre un défaut** [P] :

- T8-b : documentation ; dit « conçu, non disponible » pour ce qui ne l'est pas.
- RO-1 : fonctions pures sans appelant.
- RJ : ouvre le seul rejet d'une proposition de réunion à qui écrit la réunion (Q-RO (b), I-n) ; l'acceptation ne change pas (garde).
- E2 (en construction), E2-b : ne font que resserrer ; ACC-1a : fonctions pures sans appelant.
- FRR : rend des titres décidés, seulement pour l'objet créé par une proposition de création de la réunion ; ACC-1b : enregistre un mode
  sans effet.
- FIP-a : réduit. FIP-b : élargit une lecture décidée (Q-DOC (a)) ; placée après E2.
- **RO-2 : réduit les écritures d'un compte de portée `partial`** ; ne décide jamais sur une donnée libre du client ; garde ce que les
  décisions gardent (gardes Rémi, Obj1, Max, Rexia, Carla, Basile, Pia ; rejet compris) ; ne change pas la résolution ordinaire (case du point 3) ; intégrée
  avant ACC-2, elle ne refuse pas encore de permission dérivée (il n'y en a pas) ; après ACC-2, la règle 3 de RO-1 laisse passer les
  écritures dérivées de l'action.
- T1a : n'ouvre ni l'historique ni `meetings.*`. T1c : FHL intégré.
- ACC-2 : ouvre selon un mode choisi par un humain (défaut `request`), après E2 ; ACC-3 : sa demande classée par RO-1.
- ACC-5, ACC-9 : servent ce qu'ACC-2 ouvre déjà ; T2a et T2c après RO-2 par l'ordre.

### 3.3 Tranches : intégrées, en construction, prêtes, en file

Définition (C-17) : **prête** = aucune question ouverte du propriétaire, fichiers disjoints de toute autre tranche prête (de cette fiche
et des fiches voisines), de toute tranche en construction ou prise au registre, intégrable seule sans rouvrir un défaut, essais capables
d'échouer ; sinon l'ordre imposé est écrit.

- **Intégrées** : T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`). Chantier extérieur intégré : `fuites-historique-listes`
  (`e7c7ed4d`).
- **En construction** (troisième vague) : **E2** (`wf_51026898-fa3-2`), **ACC-1a** (`wf_51026898-fa3-3`). Tranche d'une fiche voisine
  qui retient des tranches de cette fiche : **`ap-T0`** (quatrième vague, `wf_7a5f0ca1-042-1`).
- **Prêtes**, dans l'ordre (aucun ordre imposé entre elles : fichiers disjoints) :
  1. **T8-b** — `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` ;
  2. **RO-1** — `src/core/access/partial-write.ts` (nouveau), `tests/unit/acces-lecture-seule-regle.test.ts` (nouveau).
- **En file derrière une tranche d'une autre fiche ou en construction** (aucune question ; un fichier les retient) :
  - **RJ** — après `ap-T0` (en construction, `catalog.ts`), ordre avec `sd-T1c` au §3.2 point 6 ; fichiers : `catalog.ts` (une ligne),
    `tests/integration/acces-rejet-reunion.test.ts` (nouveau) ;
  - **FRR** — après `sd-T3a` (en construction, `access/service.ts`) ; fichiers : `access/service.ts`, `access/citations.ts` (nouveau),
    `acces-canaux-reunion.test.ts` (nouveau), `acces-citations.test.ts` (nouveau), `acces-fuites-preparation-divergences.test.ts` ;
  - **ACC-1b** — après `ap-T0`, `sd-T1c` et RJ (`catalog.ts`) et après RO-1 (`partial-write.ts`) ; fichiers : `contracts/api/meetings.ts`,
    `catalog.ts`, `partial-write.ts` (une entrée) et son essai (un cas), `meetings/{service,index,migrations}.ts`,
    `migrations-frozen.test.ts` (entrée), `acces-mode-designe.test.ts` (nouveau) ;
  - **E2-b** — après E2 (en construction) et `ap-T0` ; fichiers : `providers/service.ts`, `AssistantsTab.tsx`,
    `acces-rattachement-envoi.test.ts` (nouveau).
- **En file** (ordre du §3.2) : FIP-a ; **RO-2** (après RJ ; attend aussi **Q-RO-SH** et **Q-DES-DOC**) ; T1a, T1b, T1c, T1g-n, T1g-e ; **ACC-2**
  (attend aussi **Q-DES-DOC**) ; ACC-5, FIP-b, ACC-9, ACC-3, T2a, T2b, T2c, T3, ACC-4.
- **Bloquée** : aucune (RO de la v14, bloquée par Q-RO-IA et Q-DES-W, est remplacée par RO-1, prête, et RO-2, en file).
- **Supprimées ou coupées** : T4, T5, T6, T7, RO-c, ACC-6, ACC-7, ACC-8, RO-IA, RO-DES ; ACC-1 → ACC-1a, ACC-1b ; RO → RO-1, RO-2.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

- **Fichiers** : `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts`, créés par FRR ; chaque ligne est
  ajoutée par la tranche de sa colonne « Corrigé par » ; un responsable à la fois (C-8).
- **Méthode, chaînes, comptes et séquence** : comme en v14 (dépôt, §3.4), avec Rexia ainsi définie : portée `partial` (lit et écrit le
  type « réunion »), groupes `providers` et `proposals` en écriture sur le projet, groupe `recordings` en écriture **sur Copil seulement**
  (portée objet), pour que l'administrateur puisse le lui retirer au relevé C (ligne C10b). Comptes : Mia, Rémi, Max, Rexia, Bea, Cara,
  Gil, Noor, Zoé, Yves, Zed, Wil, Carla, Lia, administrateur, mode individuel.

**Matrice attendue** (« Rouge » : à `12395101`, d'après les sondes sur du code inchangé, ou d'après le code ; « garde » : verte à la tête,
échoue seulement après une modification fautive). Lignes inchangées depuis la v14 : A1 à A6, B1 à B9, C1 à C6c, C8, C9, D1, E1 à E3, F1,
F2, H1 à H10 (texte : v14 du dépôt, §3.4). Lignes changées ou nouvelles :

| Ligne | Compte, canal | Présents exigés | Absents exigés | Rouge à la tête | Corrigé par |
|---|---|---|---|---|---|
| **C7b** | Max : `rejectProposal` (MAXR), `acceptProposal` (MAXA) ; `proposals.accept` et `proposals.reject` d'une proposition de création d'un élément de type réunion. **Rémi et Obj1** : `rejectProposal` (RRJ) et `acceptProposal` d'une proposition de création d'action de Copil | MAXR, RRJ et `proposals.reject` acceptés ; **MAXA, `proposals.accept` et l'acceptation de Rémi et d'Obj1 refusés** [D Q-RO (b), Q-RO-IA] | marqueurs | **oui** pour MAXA [V : RO2, `t2-RJ`], `proposals.accept` [H : non sondé] et **RRJ** [V : `t2-RJ`, manque M9] ; MAXR, `proposals.reject` : garde | RRJ : **RJ** ; MAXA, `proposals.accept` : RO-2 ; gardes de rejet rejouées par RO-2 |
| C8 | Rémi : participants, réunion (`items.update`, `transition`, `delete`, `restore`), `schedule` avec `typeKey`, `recordings.*` dont `transcribe` | chaque écriture acceptée | marqueurs | garde [V : C2, RO1] ; échoue si RO-2 en refuse une | — |
| **C10** | Rexia : extraction (`recordings.extractActions` et son `providers.run` imbriqué) et publication pour Copil ; `providers.run` direct, sans source puis avec Copil comme source | extraction et publication : **autant de brouillons créés et de propositions publiées qu'à la tête** [D Q-RO-IA (a)] (un refus de proposition n'est qu'un avertissement : la case compte les propositions) ; `providers.run` direct : **refus**, aucune requête au fournisseur simulé [D Q-RO-IA : « toute autre demande à l'assistant lui est refusée »] | — | `providers.run` direct : **oui** [V : rev11b] ; extraction et publication : garde | RO-2 |
| **C10b** | Rexia, après le retrait par l'administrateur de son groupe `recordings` sur Copil : publication d'une extraction de Copil faite avant le retrait ; même opération rejouée au point | à l'origine : **refus**, aucune proposition ; au point : acceptée (relevé, limite) | — | origine : **oui** [V : code] | RO-2 |
| G1 | Inventaire (§1.3.1) et cohérence de RO-1 | chaque règle et canal classés | règle non classée | — | FRR ; RO-1 (cohérence et classement fermé des réunions, unitaire) ; RO-2 (`resolvesToMeeting` avec la réponse du module = classe « réunion ») |

- **Ce qui rend l'essai capable d'échouer** : lignes « oui » rouges à la tête ; gardes qui échouent si un filtre retire un titre consigné
  (A1, A2, B1, B2, D1, E1, F1), si un filtre est ajouté à l'ordre du jour (C4, C5), si FIP-a retire un document produit (B5d), si RO-2
  refuse une écriture de la réunion gardée (C7b MAXR et RRJ, C8) ou l'extraction et la publication de sa réunion (C10), si FRR rend le titre
  d'un objet relié par un tiers (B9), si l'historique se remet à fuir (A5, A6, B4, C9, F1), si la séquence change, si l'événement
  `created` n'est plus la source du titre (B1).

## 4. Décisions

### 4.1 Décisions du 18 octobre et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| D-UC08-7 (1) | titres consignés rendus, champs et état masqués, compte rendu entier | §2.3 ; FRR ; FHL (intégré) |
| D-UC08-ACC | trois modes, choisis par le créateur ou l'administrateur, pour l'action et ses documents liés | ACC-1a, ACC-1b, ACC-2, ACC-3, ACC-5, ACC-9, ACC-4 |
| D-UC08-7 (2) | R1 : préparation inchangée | §2.8 ; ligne D1 ; T7 supprimée |
| D-UC08-8 | titre visible, élément non ouvrable sauf désignation | §2.3 (i5, i6) |
| D-UC08-2 | lecture seule imposée par le noyau, sauf actions désignées | RO-1, RO-2 ; T1b ; T2c |
| D-UC08-3 | boutons absents avec note | T2a, T2b, T2c |
| D-UC08-5, D-UC08-6 | limites écrites ; vue masquée si aucun type lisible ; `items.update` pris en entier (I-c) | T8 ; T3 ; T4, T5, T6 supprimées |

### 4.2 Décisions du 19 octobre (et du soir) et leur effet

| Décision [D] | Effet sur la conception | Tranches |
|---|---|---|
| Q-RO (b) | écritures de sa réunion gardées (règle 4 de RO-1, liste fermée `MEETING_WRITES`, I-o), rejet compris (réunion d'une proposition rendue par le module, `resolvesToMeeting`) ; **rejet rendu possible au rédacteur qui n'écrit que les réunions** (M9, RJ) ; **toute acceptation refusée** (règle 2) | RO-1, RJ, RO-2 ; C7b |
| Q-PART (a) | prédicat de RO-2 : `projectReach === 'partial'` (I-i) ; Basile et Pia gardent leurs rôles | RO-2 ; RO-c supprimée |
| Q-DOC (a) | documents produits remis à tout invité, sur les deux postes | FIP-a (B5d), FIP-b (A3d) |
| Q-COPY (a) | ACC-5 copie les actions désignées ouvertes, même cachées par une règle | ACC-5 |
| Q-DES (b) | `designationFieldsOf(method)` ; comparaison stricte du nom | ACC-1a (en construction) |
| Q-VIS (a) | `myDesignatedItems` rend aussi les actions en mode `request` | ACC-2, ACC-4, ACC-9 |
| Q-ACC-W (a) | la copie reste en lecture seule | ACC-5 ; ACC-4 (texte) |
| **Q-RO-IA (a)** | extraction de sa réunion (cible : la réunion) et son `providers.run` imbriqué (méthode de premier niveau) gardés ; publication d'une extraction de sa réunion gardée (réunion résolue à l'origine, pour les seules méthodes de `CALL_MEETING_METHODS` ; au point, par sa méthode) ; `providers.run` direct et toute autre demande à l'assistant refusés ; aucune acceptation ; transcription gardée comme écriture de sa réunion (I-l, signalée) | RO-1 (règles 4 à 8), RO-2 (`callMeeting`, branche du module) ; T8-b ; C10, C10b ; AC-15 d'`assistants-projet-admin` |
| **Q-DES-W (b)** | action désignée : `items.update` et `items.transition` selon ses rôles ; ni `items.delete`, ni `items.restore`, ni création (règle 3 de RO-1) ; mode `read_write` : la même chose pour qui ne lit pas l'action | RO-1, RO-2 ; ACC-2 (H3) ; ACC-3 (demande) ; T2a, T2c ; T8-b |

### 4.3 Choix de la coordination (moment A), sans le propriétaire

- **C-1** : amender le REP-2200 (point 2 ; lecture seule imposée par le noyau, avec les exceptions de Q-RO, Q-RO-IA, Q-DES-W ; boutons
  absents ; personnes désignées).
- **C-2** : `projects.list` accordé à tout compte qui détient une lecture (recommandé).
- **C-3** : responsables uniques au registre. **En premier** : guides pour **T8-b** (COORD (S), comme T8) ; `src/core/access/partial-write.ts`
  (nouveau) pour **RO-1** ; ensuite `access/**` (FRR après `sd-T3a`, puis FIP-a, RO-2), `recordings/service.ts` pour RO-2 (zone de M,
  reprise par la coordination pour cette seule fonction), `core/contracts/api/meetings.ts`, `catalog.ts`, `meetings/**` pour ACC-1b,
  `providers/service.ts` et `AssistantsTab.tsx` pour E2-b (après `ap-T0`) ; `catalog.ts` pour **RJ** (une ligne du bloc des réunions,
  après `ap-T0`). Ligne du registre l. 538-539 à remplacer (§3.2 point 1).
- **C-4** : ligne UC-08 de STATUS (§0.7) à l'intégration ; mentions « intégré » de `sync-fichiers-hors-portee` et `acces-resume-projet`.
- **C-5** : conception de T1g, (a1) recommandé.
- **C-6** : inscrire FRR (après `sd-T3a`) et `fuites-invite-produits` (deux parties).
- **C-8** : essais partagés et guides, un responsable à la fois ; instantané « avant » contrôlé par la revue.
- **C-10** : conflit de l'essai « invité relié » avec 10A pour les décisions et actions produites.
- **C-11** : E1 (écriture sans lecture) : qualifier ; hors des tranches.
- **C-12** : défaut `request` ; priorité créateur / administrateur ; « le plus fermé » ; défaut d'équipe ; « modifier » = champs et état,
  sans suppression ni création (désormais [D Q-DES-W (b)] pour l'action ; documents liés : Q-DES-DOC).
- **C-13** : tables du mode, du défaut et des demandes répliquées ; lieu du défaut d'équipe (table du module des réunions, recommandé).
- **C-15** : titre consigné lu dans l'événement `created` (recommandé).
- **C-16** : état intermédiaire avant RO-2 (le noyau accepte selon les rôles) accepté jusqu'à l'intégration de RO-2 ; si T1a passe avant
  RO-2 (§3.2 point 5), l'écran de T1b annonce une lecture seule que le noyau n'impose pas encore (comme en v14).
- **C-17** : définition de « prête » (§3.3).
- **C-18** : E2, option (i) retenue au moment A de la troisième vague (registre l. 508).
- **C-19** (nouveau) : constat E3 (publication par un compte du poste des brouillons extraits par un autre, §1.10) : qualifier (comparer
  `by_name` ou un identifiant de compte au compte qui publie, ou écrire la limite) ; hors des tranches de cette fiche, sauf ce que RO-2
  borne pour un compte partiel.

### 4.4 Questions au propriétaire

Chaque question cite les décisions en cause, donne un exemple concret, les options et leur effet ; la recommandation [P] n'engage que la
fiche. Elles sont nées de la reprise de RO selon Q-RO-IA et Q-DES-W : elles ne touchent ni T8-b ni RO-1 (prêtes), seulement RO-2 et,
pour la seconde, ACC-2, toutes deux en file derrière d'autres tranches (aucun retard tant que FRR et FIP-a ne sont pas intégrées).

**Q-RO-SH — partage de la transcription de sa réunion par un rédacteur qui ne lit qu'une partie du projet** (attendue par RO-2)

- **Question** : « Un rédacteur de réunion qui ne lit qu'une partie du projet peut-il partager avec l'équipe la transcription (ou l'audio)
  de l'enregistrement de sa réunion, et arrêter ce partage ? »
- **Exemple** : Rémi ne voit, dans le projet « Travaux », que les réunions. Il a enregistré et transcrit le comité du 12 mars. Peut-il
  cliquer sur « Partager avec l'équipe » pour que les membres du projet lisent la transcription, puis, plus tard, arrêter ce partage ?
- **Ce qui est déjà décidé** : Q-RO (b) lui garde « les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu,
  rejeter une proposition) » ; Q-RO-IA (a) lui permet de faire extraire les actions de cette transcription et de publier ces propositions.
  Le partage de la transcription n'est cité par aucune des deux ; l'option (b) de Q-RO telle que posée disait « Toute autre écriture suit
  D-UC08-2 » (lecture seule).
- **Faits** : partager, demander l'autorisation de partager, préparer, arrêter et supprimer les copies sont aujourd'hui des droits sur le
  projet entier (`catalog.ts` l. 442-445, 467) ; le partage suppose déjà l'autorisation du responsable de l'espace
  (`recordingShares.setAuthorization`, l. 438) et seul l'auteur de l'enregistrement partage (`requireAuthor(rec)`,
  `recordings/shares.ts` l. 669 ; la l. 646 vérifie en plus que l'auteur annoncé est le compte qui appelle) ; sans réponse, la lecture
  seule les refuserait.
- **Options** :
  - **(a) Oui, comme les autres écritures de sa réunion** : il partage, demande l'autorisation, arrête et supprime les copies, pour un
    enregistrement de sa réunion, selon ses rôles.
  - **(b) Arrêter seulement** : il ne partage pas, mais peut arrêter un partage déjà fait et en supprimer les copies (par exemple un
    partage fait quand il lisait tout le projet).
  - **(c) Non** : tout lui est refusé ; un autre membre partage pour lui.
- **Recommandation [P] : (a)** : c'est le contenu de sa réunion, il peut déjà en publier les actions extraites (Q-RO-IA), et le partage
  reste soumis à l'autorisation du responsable.

**Q-DES-DOC — documents liés à une action où la personne est désignée** (attendue par RO-2 et ACC-2)

- **Question** : « Sur un document lié à une action où elle est désignée, que peut faire une personne qui a le droit de modifier
  l'action ? »
- **Exemple** : Zoé est responsable de l'action « Rédiger le cahier des charges », liée au document « CDC ». Elle peut modifier l'action
  (champs, état). Peut-elle aussi déposer une nouvelle version du document « CDC », ou le régénérer depuis son modèle ?
- **Ce qui est déjà décidé** : D-UC08-ACC : l'accès « couvre l'action et les documents qui lui sont liés » ; Q-DES-W (b) : sur l'action,
  elle « modifie les champs et change l'état […], mais ne supprime ni ne crée ». Rien ne dit si « modifier » un document lié veut dire ses
  champs et son état seulement, ou aussi son contenu.
- **Faits** : déposer une version (`documents.importVersion`, `catalog.ts` l. 299) ou régénérer (`documents.generate`, l. 297) ajoute une
  version sans effacer les précédentes ; archiver (`documents.setArchived`, l. 314) retire le document des listes. Vaut pour un compte qui
  ne lit qu'une partie du projet (selon ses rôles) et pour une personne désignée en mode « lecture et modification ».
- **Options** :
  - **(a) Comme l'action** : champs et état du document seulement ; pas de nouvelle version.
  - **(b) Champs, état et nouvelle version** (dépôt ou régénération) ; ni archivage ni suppression.
  - **(c) Rien** : le document lié reste en lecture seule ; seule l'action se modifie.
- **Recommandation [P] : (b)** : une version ne supprime rien (les précédentes restent), et produire le document est souvent le travail
  même de l'action.

### 4.5 Interprétations signalées au propriétaire, sans question bloquante

La légende réserve le statut [H] aux interprétations qui ouvrent ou ferment une écriture ; elles sont dites au propriétaire dans la
restitution de la fiche, avec ce qui changerait s'il les refuse. Aucune ne retient une tranche prête : chacune ne change qu'une ligne
nommée.

- **I-i** (lecture sous règle « @moi » comptée comme portée partielle, « au sens du code ») : Carla et Lou sont en lecture seule après
  RO-2. Refus du propriétaire : une ligne du prédicat de RO-2.
- **I-l** (« la transcription n'est pas une demande à l'assistant au sens de Q-RO-IA ») : Rémi pourra toujours transcrire
  l'enregistrement de sa réunion, ce qui envoie l'audio au fournisseur de transcription choisi (D-17 : famille distincte des
  assistants). Refus du propriétaire : `recordings.transcribe` sort de `MEETING_WRITES` (RO-1) et la ligne C8 change.
- **I-n** (« le rejet d'une proposition de réunion se décide sur la réunion, pour tout compte ») : avec RJ, un compte qui lit tout le
  projet mais n'écrit que les réunions pourra rejeter les propositions de ces réunions, ce qui lui est refusé aujourd'hui ; pour le
  compte de portée partielle, c'est Q-RO (b) elle-même. Refus du propriétaire pour les autres comptes : RJ resterait, mais limitée au
  compte de portée partielle (règle distincte, non recommandée).

**Points ouverts sans question** (techniques ou de coordination) : alignement de l'invité sur le lecteur (I-e) ; écrans de la réunion dans
la vue partielle ; E1 (C-11) ; E3 (C-19) ; liens `produced_by` créés avant E2 ; publication au point sans réunion vérifiable (limite
acceptée [P], §2.8) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : inventaire fermé (G1), règle par information, essai sur tous les canaux.
- **Exception contournable par un paramètre du client** : RO-1 ne lit que la cible résolue, la méthode de premier niveau (posée par le
  dispatcher), une réponse du module sur ses tables et des décisions du noyau ; jamais `sourceItemId` (cas Rexia, `providers.run` direct
  avec sa réunion comme source : refusé).
- **Lecture ouverte par un lien posé par un tiers** (E2) : tranche E2 avant FIP-b et ACC-2 ; i1 restreint (FRR) ; case B9.
- **Divergence au rejeu reçu** : un contrôle ajouté n'est jamais refait au rejeu d'une opération reçue (§2.1) ; essais à deux postes
  (E2, ACC-1b, RO-2).
- **Capacité retirée sans le dire** : RO-2 liste les capacités qu'elle retire et ce qui est inchangé ; gardes Basile et Pia ; aperçu sur
  les mêmes listes que la règle, vérifié par l'essai de cohérence à énoncé unique (RO-1).
- **Exception plus large que la décision** (défaut de la v15 : une donnée de l'appelant ouvrait toute méthode) : chaque exception est
  bornée par une liste fermée de méthodes ; mutations essayées (`t2-RO1`) ; une méthode nouvelle est refusée par défaut.
- **Aperçu qui annonce plus que la garde** (R-21) : l'aperçu se calcule sur les listes, pas sur le genre de cible ; `links.delete`,
  `connectors.run`, `documents.importVersion`… sont « refusées » [V : `t2-RO1`].
- **Lecture seule qui casse la réunion** : gardes Rémi (contenu, élément réunion, enregistrements, compte rendu, **rejet après RJ**),
  Obj1 (rejet) et Max (rejet) ; la réunion d'une proposition est lue par le module (`resolvesToMeeting`).
- **Écriture gardée qui manquait déjà** (M9) : relevée par la relecture, vérifiée (`t2-RJ`) et corrigée dans la décision ordinaire (RJ),
  sans toucher à l'acceptation.
- **Résolution ordinaire changée par la branche du module** : la branche `extractionId` ne répond que pour le projet de l'extraction ; case
  « projet inconnu » de RO-2.
- **Garde qui ne garde rien** : chaque garde est écrite avec un compte dont une sonde ou le code montre qu'il passe la méthode à la tête.
- **Décision tranchée par la fiche à la place du propriétaire** : partage des transcriptions et documents liés posés (Q-RO-SH, Q-DES-DOC) ;
  RO-2 ne part pas avant les réponses ; T8-b n'écrit que le décidé.
- **Filtre qui retire trop** : cases « présents » ; **indices non textuels** : B1, B7.
- **Protection apparente par un écran** : un e2e ne prouve jamais une protection.
- **Deux postes, deux réponses** : essais d'égalité (E3, H6, H8).
- **Travaux concurrents** : séries du §3.2 ; P-8 avant chaque tranche ; la fiche `sync-documents` en révision ce soir (§1.6).
- **Points anciens** (FIP-b, E2, RO-2, ACC-5, ACC-9) : limites dites (§2.5).

## 6. Estimations [H]

R-52 : « estimations en durée réelle ». Étalonnage gardé : environ une heure par 100 lignes de source, essais et un tour compris ; une
demi-fois de plus par tour supplémentaire.

| Tranche | Contenu | Durée d'agent | Attente avant de pouvoir partir |
|---|---|---|---|
| T0, T1e, T8 | — | intégrées | — |
| E2, ACC-1a | — | en construction (v14 : 3,5 à 5,5 h et 1 à 1,5 h) | — |
| **T8-b** | deux cellules, deux cas d'essai | 0,5 à 1 h | moment A (C-3) |
| **RO-1** | ~150 à 220 lignes pures (listes, règle, aperçu) ; un essai unitaire (cas, cohérence sur le catalogue, classement fermé) ; second tour | 2 à 3 h | moment A (C-3) |
| RJ | une ligne du catalogue ; un essai d'intégration (~200 lignes, dont un rejeu au point réel) | 1 à 1,5 h | `ap-T0` ; ordre avec `sd-T1c` |
| E2-b | ~20 à 40 lignes ; un essai avec fournisseur simulé | 1,5 à 2,5 h | E2 ; `ap-T0` |
| FRR | ~180 à 260 lignes ; ~800 lignes d'essai ; trois tours | 6 à 8,5 h | `sd-T3a` ; C-3, C-6, C-15 |
| ACC-1b | ~200 à 250 lignes ; migration ; contrat ; un essai ; une entrée de `partial-write.ts` | 3,5 à 5,5 h | `ap-T0`, `sd-T1c`, RJ, RO-1 ; C-3, C-12, C-13 |
| FIP-a | ~100 à 170 lignes ; trois essais | 3,5 à 5 h | FRR |
| **RO-2** | ~150 à 230 lignes (branchement, réunion par le module, aperçu, branche du module des enregistrements, documents liés) ; essai d'intégration (~500 lignes) | 7 à 11 h | FIP-a, RJ ; **Q-RO-SH, Q-DES-DOC** |
| T1a | ~400 lignes ; cinq essais | 6 à 9 h | RO-2, E2, ACC-1b ; C-1, C-2 |
| T1b | ~330 lignes d'écran | 3,5 à 5,5 h | T1a |
| T1c | ~60 lignes | 2 à 3,5 h | T1b |
| T1g-n | ~420 lignes | 5,5 à 8 h | T1c, FIP-a ; C-5 |
| T1g-e | ~130 lignes d'écran | 1,5 à 2,5 h | T1g-n, T1b |
| ACC-2 | ~380 à 480 lignes | 7 à 11 h | T1g-n, ACC-1a, ACC-1b, E2 ; Q-DES-DOC |
| ACC-5 | ~150 à 230 lignes ; point réel | 5 à 7,5 h | ACC-2 ; C-13 |
| FIP-b | ~40 à 80 lignes | 2 à 3,5 h | FIP-a, E2 ; ACC-5 |
| ACC-9 | ~200 à 300 lignes | 3 à 5 h | ACC-5, FIP-b |
| ACC-3 | ~320 lignes ; table répliquée | 5,5 à 8 h | ACC-2 ; FIP-b ; C-13 |
| T2a | ~150 lignes | 3 à 4,5 h | ACC-3 |
| T2b | ~300 lignes d'écran | 3 à 5 h | T2a, T1b |
| T2c | ~100 lignes | 1,5 à 2,5 h | T2b |
| T3 | ~100 lignes | 1,5 à 2,5 h | T2a, T1b |
| ACC-4 | ~350 lignes d'écran | 5 à 7,5 h | ACC-3, ACC-5, ACC-9, T2a, T1g-e |

- **Prêtes** (T8-b, RO-1) : **2,5 à 4 h**, en parallèle. **En file derrière une autre fiche** (RJ, FRR, ACC-1b, E2-b) : **12 à 18 h**.
  **En file** (FIP-a, RO-2, T1a à ACC-4) : **65,5 à 101,5 h**. Total restant hors tranches en construction : **80 à 123,5 h** (v15 :
  78,5 à 121,5 h ; écart : RJ ajoutée, 1 à 1,5 h ; RO-1 refaite, 2 à 3 h contre 1,5 à 2,5 h).
- **Chemin critique de RO-2** : `sd-T3a` (en construction), puis FRR (6 à 8,5 h) et FIP-a (3,5 à 5 h), et les deux réponses ; RJ (après
  `ap-T0`) n'est pas sur ce chemin.
- Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

Preuves gardées hors dépôt (sous `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`) :
`uc08v14/` (sonde v14, `fcb702ee`) ; `rev-uc08v13/`, `rev-uc08v12/`, `rev-uc08v11/` (relectures) ; `uc08v11/` (RO2) ; `uc08v10/` (RO1) ;
`patches17/v9/preuves/` (C1, C2, P1, H1 à H3, W1 à W6, A1, J2, D1) ; **`uc08v15t2/`** (v16 : `zz-rj.test.ts`, `zz-ro1t2.test.ts`,
`zz-dump.test.ts`, sorties `out/` ; texte de la v15 du tour 1) ; `sonde-ro1-rejet.test.ts`, `rejet.txt`, `sonde-ro1.test.ts` (relecture
du tour 1). Commande type (archive de la tête, `node_modules` relié, `TMPDIR` et
`cacheDir` sous `/dev/shm`) : `SONDE_OUT=$PWD/out/<sonde>.txt npx vitest run --config vitest.sonde.mts tests/integration/<sonde>.test.ts`.
Les sondes unitaires (`zz-ro1t2`, `zz-dump`) se lancent de même sous `tests/unit/` ; `zz-rj` sous `tests/integration/`, une fois à la
tête et une fois avec la ligne de RJ (`sed` sur `catalog.ts` l. 260 dans l'archive). À rejouer à la tête avant RO-2 : RO1, RO2, rev11b
(Rexia), W2 (Carla), `t2-RJ` ; les cas « déduits du code » (Carla supprime son action,
Rexia publie après retrait) deviennent des cases de l'essai de RO-2. Pour reprendre une sonde comme essai du dépôt, sa responsabilité
doit d'abord être attribuée (C-3).

## 8. Réponses à la relecture

### Relecture d'architecte du tour 1 de la v15 (2026-10-19, non approuvée) : deux défauts majeurs, cinq mineurs

Vérifications faites à `12395101` (tête réelle ; la consigne nommait `b1806751`, sans écart sur les fichiers cités, §1.6) : sources de
la relecture relues (`sonde-ro1-rejet.test.ts`, `rejet.txt`, `sonde-ro1.test.ts`) ; trois sondes nouvelles (`t2-RJ`, `t2-RO1`,
`t2-suites`, §1.5) dans une archive retirée ensuite ; P-8 refait (§1.6) ; dépôt non modifié.

**Majeur 1 — RO-1 : la règle 4 ne reconnaît pas la réunion d'une proposition de réunion ; le rejet gardé par Q-RO (b) serait perdu.**
**Juste, et vérifié.** La cible de `meetings.rejectProposal` (`entity()`, `catalog.ts` l. 260) est l'identifiant d'une proposition du
noyau, qui a ses propres événements (`modules/core/proposals.ts` l. 228-232, l. 430) ; `resolveTarget` la résout par l'historique, sans
type (`targets.ts` l. 155-157), et le module des réunions n'est pas consulté (l. 231). L'affirmation de la v15 (« les cibles des parties
d'une réunion […] propositions arrivent typées ») était fausse pour les propositions ; elle reste vraie pour les points, participants et
pièces jointes, dont l'identifiant n'a aucun événement (`meetings/service.ts` l. 287-295) [V : sonde de relecture, Rémi passe
`updateAgendaPoint`]. **Traitement** :
- **RO-1** : `resolvesToMeeting` reçoit `{ method, target, moduleObjectTypeKey }` et accepte, pour les seules méthodes de
  `MEETING_MODULE_METHODS` (les huit écritures `meetings.*` de cible `entity()` ou `moduleEntity()`), la réunion que rend le module des
  réunions ; cas unitaire « cible sans type, réunion rendue par le module » (passe) et son contraire pour `links.delete` (refusé) ;
  l'essai de RO-1 ne fournit plus `targetIsMeeting: true` à la main pour ce cas ;
- **RO-2** : calcule `moduleObjectTypeKey` par `moduleTarget` pour ces méthodes (le module répond aussi au point : `meeting_proposals`
  répliquée) ; gardes de rejet de **Max (MAXR)**, **Rémi et Obj1 (RRJ)** ;
- **manque d'aujourd'hui inscrit** : **M9** (§1.3, §1.3.1, §0) — Rémi est déjà refusé par la décision ordinaire. Corrigé par la voie
  « catalogue » que la relecture nommait, **écrite avec son ordre** : tranche **RJ** (`meetings.rejectProposal` : `entity()` →
  `moduleEntity()`, une ligne), essayée en sonde : Rémi et Obj1 passent, Obj2 et Tia restent refusés, Max inchangé, l'acceptation
  inchangée pour tous, proposition hors réunion inchangée, 21 fichiers d'essais existants verts [V : `t2-RJ`, `t2-suites`]. Elle change
  la décision ordinaire pour les comptes qui écrivent une réunion sans écrire tout le projet : c'est Q-RO (b) pour le compte partiel, et
  l'interprétation I-n, signalée au propriétaire (§4.5), pour les autres. `meetings.acceptProposal` garde sa cible (la typer ouvrirait
  l'acceptation à qui n'écrit que les réunions). RJ est **en file derrière `ap-T0`**, qui tient `catalog.ts` depuis le moment A de la
  quatrième vague ; ordre avec `sd-T1c` écrit (§3.2 point 6) ; RO-2 vient après RJ ;
- `proposals.reject` reste gardé sur une cible de type réunion seulement : le rejet d'une proposition **d'action** de sa réunion passe
  par `meetings.rejectProposal` (écrit au §1.3.1, §2.8 et I-n).

**Majeur 2 — RO-1 : l'essai de cohérence et `partialWritePreview` se contredisent ; l'aperçu serait faux (R-21).** **Juste, et
reproduit** (103 incohérences à la lettre de la v15). **Traitement, point par point** :
1. **Règle 6 sans liste** : `callMeeting` ne compte plus que pour `CALL_MEETING_METHODS` (`recordingShares.publishProposals`) ; règle 7
   bornée à `proposals.create` sous `recordingShares.publishProposals` ; cas unitaires `recordingShares.stop`, `purge`, `preview`,
   `publish`, `requestGrant` avec `callMeeting` `writable` → refusés. La même borne vaut pour la règle 4 (`MEETING_WRITES`, 36 méthodes
   nommées, I-o) : une donnée de l'appelant n'ouvre que les méthodes de sa liste. Mutations : sans ces listes, 50 et 84 incohérences
   [V : `t2-RO1`].
2. **Classement par genre de cible** : abandonné. L'aperçu se calcule sur les mêmes listes que la règle ; `links.delete`, `links.create`,
   `connectors.*`, `documents.*`, `imports.revert`, `access.unassign`, `recordingShares.stop`, `purge`, `preview` sont `denied` ; 38
   capacités « partielles », chacune avec la classe exacte qui la laisse passer [V : `t2-RO1`, liste dans `out/ro1-ok.txt`].
3. **Liste ouverte ou fermée** : tranché (§3, RO-1) — **ouverte pour le catalogue** (une méthode nouvelle est refusée par défaut et
   `denied` dans l'aperçu ; l'essai parcourt le catalogue tel qu'il est ; `sd-T1c`, `ap-T0`, T1a… n'ont rien à changer et ne le cassent
   pas), **fermée pour les exceptions** ; seul couplage : une écriture `meetings.*` ou `recordings.*` visant un projet doit être classée
   — dans les tranches connues, **ACC-1b** seule (`meetings.setDesignatedAccess`), qui touche désormais `partial-write.ts` (une entrée)
   et son essai (un cas), dans la série RO-1 → ACC-1b → RO-2 → ACC-3 (§3.1, §3.2 point 7) ; aucune fiche voisine n'en ajoute [V : `grep`].
   La phrase « une capacité nouvelle sans classe fait échouer l'essai » est retirée (§1.3.1, §2.4).
4. **Deux énoncés** : un seul, au §3 (RO-1, « cohérence sur tout le catalogue, énoncé unique »), repris par G1 sans reformulation.

**Mineur 1 — `ACCESS_RULES` situé dans « catalog.ts ».** **Juste.** Corrigé : `ACCESS_RULES` est `src/backend/modules/access/service.ts`
l. 97 ; l'essai de RO-1 construit le catalogue par `buildRules(API_MODULE_PARAMS)` (`catalog.ts` l. 651, `contracts/api/index.ts` l. 38),
comme `tests/unit/access.test.ts` l. 30, sans importer le service (§1.4, §3).

**Mineur 2 — « ACC-1a (intégrée) » dans les dépendances de RO-2.** **Juste.** Corrigé : « après ACC-1a (en construction) » ; arbres de
finitions de la troisième vague nommés (`wf_51026898-fa3-2`, `-3`).

**Mineur 3 — T8-b : « conçu, non disponible » posé sur des phrases qui décrivent aussi ce qui est permis.** **Juste.** Texte reformulé :
l'extraction, la publication et la modification de l'action désignée « restent permises » selon les rôles ; l'état « conçu, non
disponible » porte sur les refus (acceptation, toute autre demande à l'assistant, suppression, création) ; cas d'essai négatif ajouté
pour que l'ancienne lecture fasse échouer l'essai.

**Mineur 4 — I-l (transcription) non signalée au propriétaire.** **Juste.** I-l passe en [H] et figure au §4.5 (« la transcription
n'est pas une demande à l'assistant au sens de Q-RO-IA »), avec l'envoi de l'audio au fournisseur de transcription et la ligne qui
changerait en cas de refus. Même traitement pour I-n (effet de RJ sur les comptes non partiels) et rappel d'I-i.

**Mineur 5 — Q-RO-SH, « Faits » : référence de ligne.** **Juste.** Corrigé : `requireAuthor(rec)`, `recordings/shares.ts` l. 669 ; la
l. 646 compare l'auteur annoncé au compte appelant.

**Ce que la relecture approuvait et qui est gardé** : citations des décisions (inchangées) ; traductions restrictives [P]
(`items.restore` avec la suppression, proposition sur une action désignée refusée, exception lue sur la méthode de premier niveau) ;
Q-RO-SH et Q-DES-DOC (seule la référence de ligne change) ; T8-b prête.

**Ce qui n'est pas fait** [O] : RO-2, ACC-2 et leurs essais restent à écrire ; `proposals.accept` d'une création de type réunion pour Max
reste déduit du catalogue (non sondé) ; le rejeu au point réel de RJ n'a pas été sondé (il figure dans l'essai de RJ) ; les arbres en
construction n'ont été que lus.

### Relecture d'architecte de la version 14 (2026-10-19, approuvée) : cinq défauts mineurs (annexe de la v14 du dépôt) — réponses de la v15, gardées

Vérifications faites à `b1806751` (dépôt en lecture seule ; aucune sonde nouvelle ; arbres en construction lus sans les modifier).
Consigne de cette révision : traiter les défauts qui touchent ce que la v15 change.

**Mineur 1 — E2, règles 2 et 3 : critère « trait `meeting` » différent de celui de `guestsOf`.** **Juste ; traité dans la tranche E2 en
construction**, que la v15 ne change pas. [V : arbre `wf_e1fdde96-548-2`, non intégré] : le commentaire de `assertProducedByRemovable`
renvoie au « critère et limite » écrits dans `proposals.ts`. Pour **RO**, que la v15 change, le critère « trait `meeting` » est le bon :
c'est celui du module des réunions, qui refuse ses écritures sur un type sans le trait (`meetings/service.ts` l. 246) ; une ancienne
réunion dont le trait est retiré n'est plus « sa réunion » : ses écritures sont refusées au compte partiel (sens strict) — écrit dans
`resolvesToMeeting` (RO-1).

**Mineur 2 — E2, règle 1 en mode individuel ; opération de la décision à blanc de la règle 2.** **Juste ; traité dans la construction**
[V : même arbre] : `assertLinkKindCreatable` ne refuse qu'en mode équipe (« Mode individuel inchangé ») ; la règle 2 passe par
`decidedForCaller`, comme la règle 3. Aucun texte de la v15 ne dépend de ce point.

**Mineur 3 — ACC-1a : `Map` ou objet.** **Juste ; traité dans la construction** [V : arbre `wf_e1fdde96-548-3`,
`src/core/access/designation.ts` l. 21 : `ReadonlyMap<string, readonly string[]>`]. RO-1 ne dépend pas de cette forme (elle reçoit
`designatedAction` calculé par RO-2) ; RO-2 appelle `designatedOn`, dont la signature est celle de la v14.

**Mineur 4 — E2-b : `prepare` répond `NOT_FOUND` ou `VALIDATION` avant le contrôle prévu.** **Juste. Corrigé** (§3, E2-b) : le contrôle
`assertCitableSource` passe **avant `prepare`** dans `run()` (l. 709), ce qui donne un seul code et un seul message pour une source
inconnue, d'un autre projet ou non citable ; case d'essai ajoutée (rouge à la tête). L'aperçu (`preview`, qui passe par `prepare`) garde
ses réponses : limite écrite (§2.8), l'aperçu étant réservé à un compte qui peut préparer une demande sur le projet. Pour un compte
partiel, RO-2 refuse `providers.run` direct avant le gestionnaire (Q-RO-IA).

**Mineur 5 — `sync-documents` en v13 ; arbres de P-8 changés.** **Juste. Corrigé** : P-8 refait à 23 h (§1.6) — les arbres de la seconde
vague sont désormais `wf_9585b7fa-da6-1` et `-2` (finitions de `cf-CF0`, `cf-E1b`), ceux de la troisième vague `wf_e1fdde96-548-1` à `-4`,
avec deux arbres de relecture sous `/dev/shm` ; `sync-documents` v13 est la version du dépôt (approuvée, `cdd64cdc`) ; T3a y touche aussi
`modules/sync/service.ts` : nommée dans la ligne de ce fichier au §3.1 (avant ACC-9) et dans le tableau de P-8. La fiche
`sync-documents` étant de nouveau en révision ce soir (Q-SD-17), la disjonction se refait au moment A.

**Constats de la v15 (tour 1), hors relecture** [V]

- Q-RO-IA (a) et Q-DES-W (b) décidées (`docs/DECISIONS.md` l. 175-176) : RO réécrite et coupée (RO-1 prête, RO-2 en file) ; ACC-2, ACC-3,
  T2a, T2c, ACC-4 et la matrice mis à jour ; T8-b ajoutée.
- En traduisant Q-RO-IA en méthodes : la publication est décidée au point sans connaître la réunion de l'extraction (tables propres au
  poste, `recordings/index.ts` l. 52-57) : limite écrite ; l'auteur d'une extraction n'est pas comparé au compte qui publie (constat E3,
  C-19).
- En reprenant l'inventaire pour RO : le partage des transcriptions (`recordingShares.*`, cible projet) et les documents liés à une action
  désignée ne sont couverts par aucune décision : deux questions neutres (Q-RO-SH, Q-DES-DOC), qui ne retiennent que RO-2 et ACC-2.
- La demande d'accès d'ACC-3 serait refusée par la lecture seule à un compte partiel désigné : ACC-3 la classe dans RO-1.
- `effective()` (aperçu, `access/service.ts` l. 3176) n'était pas dans les fichiers de RO en v14 alors que R-21 exige l'aperçu des
  permissions effectives : ajouté à RO-2, avec `partialWritePreview` dans RO-1 et un essai de cohérence sur tout le catalogue.

**Ce qui n'était pas fait en v15** [O] : aucune sonde ; les cas « Carla supprime son action » et « Rexia publie après retrait » sont déduits du code ;
la cible exacte de `proposals.accept` pour une création d'un type réunion reste déduite du catalogue ; les arbres en construction n'ont été
que lus.

### Relectures précédentes (versions 6 à 13)

Réponses conservées dans la v14 du dépôt (`docs/conception/propositions-2026-10-17/uc08-visibilite.md` à `b1806751`, §8), avec la
relecture de la v14 en annexe ; leurs numéros de ligne sont ceux de leur époque. Ce qu'elles disent de RO « bloquée », de l'exception 4
« selon la réponse à Q-RO-IA », de l'exception 1 « selon la réponse à Q-DES-W », de T8 « en cours » ou d'E2 et ACC-1a « prêtes » est
dépassé par les v15 et v16.

## Annexe — dernière relecture d'architecte (v16, 2026-10-19), texte reçu
Verdict : approuvée.
- **minor** : T8-b n'applique pas sa propre règle à toute la cellule. La fiche pose que « conçu, non disponible » porte sur la restriction, jamais sur ce que le code permet déjà. Pourtant elle garde telle quelle la phrase de T8 « garde les écritures de sa réunion mais ne peut pas accepter une proposition (Q-RO) : conçu, non disponible », et s'appuie même sur cette lecture pour dire que la phrase « couvre déjà le rejet ». Or ces écritures sont permises aujourd'hui, sauf le rejet pour un rédacteur limité aux réunions (M9). Une fois T8-b intégrée, la même cellule suivra donc deux conventions côte à côte (« conçu, non disponible » pour les écritures de la réunion, « ce qui reste permis » pour l'extraction). De plus, « Pourquoi prête » affirme « aucune fonction annoncée comme disponible » alors que le texte annonce « ce qui reste permis ». À corriger dans T8-b : récrire la clause Q-RO (écritures de la réunion permises selon les rôles, sauf le rejet pour un rédacteur limité aux réunions ; refus de l'acceptation : conçu, non disponible), mettre à jour l'attente l. 60 de l'essai et étendre le cas négatif à cette clause. Vérifié dans une sonde (arbre détaché de 12395101 sous /dev/shm, retiré ensuite) : le texte proposé, en l'état, fait échouer 4 essais à la tête et passe 32 essais sur 32 avec ux-aide-etats ; le cas négatif attrape bien l'ancien défaut.
- **minor** : L'exemple de la question Q-RO-SH induit en erreur. Rémi, qui n'écrit que le type « réunion », est refusé dès aujourd'hui par la décision ordinaire sur recordingShares.publish et requestGrant : leur cible est project() (catalog.ts l. 442-443), et une portée de type ne couvre qu'une cible typée (decision.ts l. 58-59). L'option (a) « selon ses rôles » ne lui ouvrirait donc rien, sauf si ses rôles couvrent tout le projet ou si l'on change le catalogue comme pour RJ, ce qui ouvrirait aussi le partage aux comptes non partiels, comme I-n. C'est le même mécanisme que M9. Il faut le dire dans la question avant de la poser au moment A. Seule RO-2 est concernée.
- **minor** : Cas d'essai de RO-1 mal motivé. La fiche dit que le cas « proposals.accept d'une création de type réunion → refus acceptance » échoue « si la règle 4 passe avant la règle 2 ». C'est inexact : aucune des deux acceptations n'est dans MEETING_WRITES ni dans DESIGNATED_WRITES, donc l'ordre des règles 2 et 4 ne change rien. Il faut plutôt ajouter au classement fermé deux assertions : ACCEPTANCES n'a aucun élément commun avec MEETING_WRITES, ni avec DESIGNATED_WRITES. Les autres essais restent capables d'échouer : sonde t2-RO1 rejouée à 12395101, 0 incohérence sur 88 capacités.
- **minor** : I-j range providers.test (cible l'espace), et en général toute demande à l'assistant dont la cible est l'espace, hors du prédicat, sous le seul marqueur [P]. Cela s'écarte de la lettre de Q-RO-IA (« toute autre demande à l'assistant lui est refusée »). Selon la légende, cette interprétation devrait être en [H] et signalée au propriétaire au §4.5, comme I-l. Les règles de RO-1 n'en dépendent pas ; seul le prédicat de RO-2 changerait.
- **minor** : Une limite n'est pas écrite (§2.8, RO-2). Le rédacteur partiel ne pourra plus rejeter les propositions qu'il publie lui-même à partir de l'extraction de sa réunion. Elles ont sourceId null : meetings.rejectProposal répond VALIDATION « ne provient pas d'une réunion », et proposals.reject sur un type autre que réunion sera refusé par la règle 8.
- **minor** : Inexactitudes du contrôle P-8 (§1.6), sans recouvrement avec les fichiers de T8-b ou de RO-1. L'arbre de sd-T2c (wf_51026898-fa3-4) touche aussi docs/formats/MATRICE.md, docs/guide/08-documents-modeles.md et src/core/formats/pieces.ts, absents de la fiche et du registre. Il faut au moins nommer le guide, puisque T8-b est une tranche de guide, et signaler l'écart à la coordination. L'essai modifié par ap-T0 est tests/integration/access-precisions-m.test.ts, et non tests/unit (erreur reprise du registre).
- **minor** : La formule « une méthode absente des listes, y compris une méthode ajoutée plus tard au catalogue, est refusée au compte partiel » (§2.1, RO-1) est trop large. Une méthode ajoutée sans précision suit la règle par défaut : cible l'espace (catalog.ts l. 5-7), donc hors du prédicat. Il faut écrire « une méthode précisée visant le projet ».
- **minor** : I-n et RJ : RJ ouvre le rejet aux comptes non partiels qui n'écrivent que les réunions, sans réponse du propriétaire. Or la légende dit que les [H] qui ouvrent une écriture sont « posées au propriétaire » ; ici elles ne sont que signalées. RJ n'est pas déclarée prête : il suffit que le moment A de RJ consigne que le propriétaire a été informé, ou que RJ soit conditionnée à son silence.

Synthèse du relecteur : J'approuve la fiche v16, tour 2 de la reprise de RO. Il ne reste aucun défaut bloquant ou majeur ; huit défauts mineurs sont à corriger. Le dépôt n'a pas été modifié.

**Tête réelle.** Le dépôt est bien à 12395101, comme le dit l'auteur. Entre b1806751 et 12395101, aucun fichier de src/ ou de tests/ cité par la fiche n'a changé (diff vide).

**Décisions.** Q-RO-IA (a) et Q-DES-W (b) sont citées mot pour mot (DECISIONS.md l. 175-176). Leurs options sont reprises telles que posées (DECISIONS_A_PRENDRE.md l. 891 et 901), et D-UC08-2, Q-RO, Q-PART et Q-DES sont exactes. Elles sont traduites fidèlement :
- extraction par l'assistant et publication permises selon les rôles ;
- toute acceptation refusée, et providers.run direct refusé ;
- sur une action désignée, items.update et items.transition seulement ;
- en read_write (ACC-2), la même chose.

La fiche ne tranche rien à la place du propriétaire : Q-RO-SH et Q-DES-DOC lui sont posées. La question Q-RO-SH doit toutefois être corrigée avant d'être posée (mineur 2).

**Références vérifiées à la tête.** Une trentaine de références fichier:ligne sont exactes, notamment targets.ts, catalog.ts, meetings/access.ts, recordings/service.ts, recordings/shares.ts, check() et callInfo. Ces comptes aussi sont justes : MEETING_WRITES = 36, MEETING_MODULE_METHODS = 8, et 11 écritures recordings.* visant une réunion. M9 est confirmé par les sorties de t2-RJ. Le rapport ne cite aucun fait tiers.

**Sondes faites par moi** (arbre détaché de 12395101 sous /dev/shm, retiré ensuite) :
- T8-b avec le texte proposé : 4 échecs à la tête, 32 essais sur 32 verts avec le texte (dont ux-aide-etats, qui affiche etats.md dans l'application). Le cas négatif attrape l'ancien défaut.
- t2-RO1 rejouée : 0 incohérence sur 88.
- t2-RO1 avec le catalogue et le contrat de l'arbre ap-T0 (providers.ask, askPreview, askRuns) : 89 capacités, 0 incohérence. RO-1 n'est donc pas cassée par ap-T0.

**Tranches déclarées prêtes.**
- **T8-b** est réellement prête. Ses fichiers ne sont touchés par aucun arbre en construction (sd-T2c touche un autre guide, 08-documents-modeles.md). Les huit branches qui touchent ces fichiers n'ont aucun commit absent de la tête (git cherry). Aucune tranche prête d'une fiche voisine n'y touche : T12b, T1c et T16 des assistants ont d'autres fichiers. Elle est documentaire et intégrable seule, et ses essais peuvent échouer. Le mineur 1 (cohérence de la cellule) est à corriger dans cette tranche.
- **RO-1** est réellement prête. Ses deux fichiers sont nouveaux et absents de toutes les références et de tous les arbres. Elle n'importe que des types et n'a aucun appelant ; elle ne dépend ni d'ap-T0 ni de RJ. Les paramètres de meetings.* et recordingShares.publishProposals sont des z.strictObject : un client ne peut pas y ajouter un identifiant pour forcer la réponse du module. Le seul couplage, ACC-1b avec meetings.setDesignatedAccess, est écrit dans l'ordre.

Les autres tranches sont en file, avec un ordre écrit : RJ après ap-T0 (avec sd-T1c), puis ACC-1b ; RO-2 après RJ et FIP-a, et après les deux réponses du propriétaire.

**Défauts mineurs** (détail dans la liste) :
1. La cellule du guide garde la clause Q-RO sous « conçu, non disponible », contrairement à la règle que T8-b se donne.
2. L'exemple de Rémi dans Q-RO-SH est trompeur : il est refusé dès aujourd'hui par la décision ordinaire, quelle que soit l'option.
3. Un cas d'essai de RO-1 est mal motivé ; il faut plutôt vérifier que les listes sont disjointes.
4. L'exception de providers.test, dont la cible est l'espace, est notée [P] au lieu d'une interprétation [H] signalée au propriétaire.
5. Une limite manque : le rédacteur partiel ne peut pas rejeter les propositions qu'il publie lui-même.
6. Le contrôle P-8 omet trois fichiers de sd-T2c et se trompe de chemin pour l'essai d'ap-T0.
7. La formule « refusée par défaut » est trop large pour une méthode sans précision.
8. I-n n'est que signalée au propriétaire, alors que RJ ouvre une écriture.

Fiche relue : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches24/uc08-visibilite.md. Scripts de la sonde T8-b : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/rev-uc08v16t2/t8b.py et /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/rev-uc08v16t2/t8b-cases.py.
