> **Proposition de conception, version 17, révisée le 2026-10-20 selon les décisions du propriétaire du 20 octobre 2026**
> (Q-RO-SH (a), Q-DES-DOC (b), UC08-PERIMETRE, `docs/DECISIONS.md` l. 183-185 ; réponses de la session UC08 : UC08-RJ-TOUS,
> UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-MOI-PARTIEL, UC08-RELIRE-DOC, l. 206-210) **et la relecture d'architecte de la v16** (approuvée, huit défauts
> mineurs, §8). Statut : **à relire (tour 1 de la v17)**. Branche `claude/chantier-uc08-visibilite`, tête `3672ea36` (coordination
> `84004abf` et les réponses du 2026-10-20 dans `DECISIONS.md`) ; tête de la coordination : `5500afbd`. Intégrées : **T0** (`0489843f`),
> **T1e** (`53108180`), **T8** (`989041f2`). En construction ou en finitions par la coordination : **E2, ACC-1a, T8-b, RO-1**. D'autres
> domaines, qui retiennent des tranches de cette fiche : **`sd-T3a`, `ap-T0`** (et `sd-T2c`, pour FIP-a). Tranches préparées pour la suite
> des intégrations (§3) : T8-c, RO-1b, RJ, E2-b, FRR, ACC-1b, FIP-a, RO-2. Questions au propriétaire : aucune (UC08-RELIRE-DOC,
> posée par la v17, tranchée (a) le 2026-10-20). Les chemins sous `/tmp` et `/dev/shm` désignent des sondes ou des arbres de session, non conservés dans
> le dépôt.

# Fiche de conception `uc08-visibilite`, version 17 : UC-08, ce que les vues respectent des droits

Révision de la v16 (approuvée le 2026-10-19, persistée par la coordination dans `52339cf8`), rédigée le 2026-10-20 dans la session
UC08. Seul ce fichier est modifié ; aucun commit ; aucun code. **Deux sondes** (§1.5 : `sonde-guides`, `sonde-catalogue`) dans un arbre
détaché de `33866b7c` sous `/dev/shm/uc08v17/tree` (`git worktree add --detach`), retiré ensuite (`git worktree remove`) ; aucun essai du
dépôt n'a pu être lancé (pas de `node_modules` dans ce conteneur). Chaque fichier:ligne nouveau a été relu à la tête (`grep -n`, `sed -n`).

**Base de cette révision.**

- **Tête : `3672ea36`** (= `33866b7c` + la réponse UC08-RELIRE-DOC, une ligne de `docs/DECISIONS.md`, l. 210 [V : `git diff --stat`]).
  `git diff --stat 12395101 33866b7c -- src tests` est vide [V] : toute référence de `src/` ou de `tests/` vérifiée à
  `12395101` par la v16 et par sa relecture vaut à la tête ; les références nouvelles de la v17 sont relues à `33866b7c`.
- **Coordination** (`origin/claude/cool-curie-c6snmd`) : `5500afbd` = `84004abf` + « README des chantiers : sessions UC08, AP et SEC
  créées » (`docs/chantiers/README.md`, `docs/chantiers/SEC-fuites-modules.md`) [V : `git show --stat 5500afbd`].
- **Intégrées** : T0, T1e, T8, et le chantier extérieur `fuites-historique-listes` (`e7c7ed4d`) [V : `git merge-base --is-ancestor`].
- **Non intégrées et non poussées** : E2, ACC-1a, T8-b, RO-1 (coordination), `sd-T3a`, `sd-T2c`, `ap-T0` (autres domaines). Aucun de leurs
  noms (`assertLinkKindCreatable`, `assertCitableSource`, `designatedOn`, `partialWriteRefused`, `resolvesToMeeting`, `MEETING_WRITES`,
  `accountWritesInProject`, « Q-RO-IA » dans `docs/guide/`) n'existe dans les 124 références [V : `git grep`] ; leurs arbres sont dans le
  conteneur de la coordination, hors de portée de cette session (§1.6).

**Légende.** **[V]** vérifié (fichier et ligne à `33866b7c`, commande, ou sonde nommée avec sa base) ; **[D]** décision du propriétaire,
citée mot pour mot ; **[C]** choix de la coordination (réversible, R-42) ; **[H]** hypothèse ou interprétation ; **[P]** proposition de
cette conception ; **[O]** point ouvert.

## 0. Synthèse

1. **Décisions du 20 octobre, pour cette fiche** [D] (texte exact au §1.1) :
   - **Q-RO-SH (a)** : le rédacteur de réunion à portée partielle « dont les rôles permettent de partager les enregistrements du
     projet » partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies,
     selon ses rôles ; « Un compte dont les rôles ne permettent pas ce partage reste refusé » ;
   - **Q-DES-DOC (b)** : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action en
     modifie les champs et l'état et en dépose ou régénère une nouvelle version, sans l'archiver ni le supprimer ;
   - **UC08-PERIMETRE** : tout le périmètre est construit, « dans l'ordre prévu (sécurité d'abord), sans report » ;
   - réponses de la session : **UC08-RJ-TOUS** (le rejet d'une proposition de réunion est permis à toute personne qui peut modifier la
     réunion : I-n), **UC08-TEST-ASSIST** (`providers.test` reste permis selon les rôles dans l'espace : I-j), **UC08-TRANSCRIRE**
     (transcrire fait partie de « tenir » sa réunion : I-l), **UC08-MOI-PARTIEL** (Carla, lecture sous règle « @moi », est en lecture
     seule : I-i), **UC08-RELIRE-DOC** (« Enregistrer comme nouvelle version » d'un document lié modifié dans Word est un dépôt de
     version : I-f).
2. **Ce que la v17 change** :
   - **deux listes fermées nouvelles** [D pour leur source ; P pour la liste] : `MEETING_SHARES` (`recordingShares.publish`, `requestGrant`,
     `preview`, `stop`, `purge`) et `DESIGNATED_DOCUMENT_WRITES` (`items.update`, `items.transition`, `documents.importVersion`,
     `documents.generate` d'un document existant, `documents.syncExternal` d'un document). RO-1 étant à la coordination, elles forment la **tranche RO-1b** (même fichier,
     `partial-write.ts`, après RO-1) ; RO-2 les branche ; ACC-2 (`read_write`) reprend la même liste pour les documents liés ;
   - **catalogue inchangé** : `recordingShares.publish` et `requestGrant` gardent la cible `project()` (`catalog.ts` l. 442-443) ; Rémi
     (portée type « réunion ») reste refusé par la décision ordinaire (`decision.ts` l. 58-59), ce que Q-RO-SH (a) dit expressément (mineur 2) ;
   - **réunion d'un enregistrement** lue par un **port nouveau `meetingOfCall`** du module des enregistrements (RO-2), jamais par
     `resolveAccessTarget` : y ajouter la réunion typerait la cible de `stop`, `purge` et `preview` (`moduleEntity`, l. 444-445, 467) et
     ouvrirait le partage à qui n'écrit que les réunions ;
   - **plus aucune interprétation en attente** : I-i, I-j, I-l, I-n deviennent [D] ; **RJ n'attend plus rien du propriétaire** (mineur 8) ;
   - **huit mineurs de la relecture v16 traités** (§8) ; pour T8-b (mineur 1) et RO-1 (mineurs 3 et 7), **notes aux constructeurs** avec le
     texte exact (§3), non appliquées par la fiche ; texte de T8-b corrigé essayé en sonde ;
   - **tranches préparées** pour la suite des intégrations (§3), chacune avec fichiers, condition de lancement, essais capables d'échouer et
     mutation, modèle et effort ; **T8-c** ajoutée (guides des décisions du 20 octobre) ; **ordre imposé** au §3.2 ; section **« Livraisons à
     intégrer »** (§9, vide) ;
   - **question posée par la v17 et tranchée** : **UC08-RELIRE-DOC** (§4.4) — (a) « Oui, c'est un dépôt » : `documents.syncExternal` d'un
     document lié entre dans `DESIGNATED_DOCUMENT_WRITES` (RO-1b) et la liste d'ACC-2 ; **plus aucune question ouverte**.
3. **Tranches** (§3.3) :
   - **intégrées** : T0, T1e, T8 ; **à la coordination** : E2, ACC-1a, T8-b, RO-1 ;
   - **préparées, prêtes dès l'intégration de** : **T8-c** (T8-b) ; **RO-1b** (RO-1) ; **RJ** (`ap-T0`, T8-c) ; **E2-b** (E2, `ap-T0`) ;
     **FRR** (`sd-T3a`) ; **ACC-1b** (`ap-T0`, RJ, RO-1b) ; **FIP-a** (FRR, `sd-T2c`) ; **RO-2** (FIP-a, RJ, RO-1b, ACC-1a, E2, T8-c) ;
   - **en file** : T1a, T1b, T1c, T1g-n, T1g-e, ACC-2, ACC-5, FIP-b, ACC-9, ACC-3, T2a, T2b, T2c, T3, ACC-4 ;
   - **bloquée** : aucune ; **supprimées** : T4, T5, T6, T7, RO-c, ACC-6, ACC-7, ACC-8, RO-IA, RO-DES.
4. **Manques restants** : M1-d (FRR) ; M1-g (FIP-a, FIP-b) ; M2 (vue partielle : T1a, T1b ; lecture seule du noyau : RO-1, RO-1b, RO-2) ;
   M3 sauf E2 ; M7 (lien direct seulement) ; M8 (ACC-1a, ACC-1b, ACC-2 à ACC-5, ACC-9) ; M9 (RJ) ; E1 (C-11) ; E3 (C-19). Fermés : M1-e
   (T1e), M1-f (`e7c7ed4d`) ; M6 : limites écrites (T8).
5. **Statut proposé pour STATUS** [P], dans les mots de la légende des guides (`docs/guide/README.md` l. 29 : « Conçu, non
   disponible ») : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec manques M1-d, M1-g, M2, M7, M8, M9 et
   E2 » ; lecture seule du lecteur partiel sur le poste détenteur, rédacteur partiel (Q-RO, Q-RO-IA, Q-RO-SH), actions et documents liés
   désignés (Q-DES-W, Q-DES-DOC) et accès des personnes désignées : « conçu, non disponible (décidé du 18 au 20 octobre 2026) » ; copie
   partielle reçue en lecture seule « vérifié (Linux) » (e2e `copie-partielle.spec.ts`) ; granularité par champ « non prévue pour
   l'instant (D-UC08-5) » ; vue réservée à des rôles « non prévue pour l'instant (D-UC08-6) » ; limites écrites dans les guides (`989041f2`,
   puis T8-b, T8-c). Ligne écrite par la coordination à l'intégration (C-4) ; elle remplace la fin de STATUS l. 55 (« hors visibilité réglée
   par vue ou par champ »).

## 1. État réel vérifié

### 1.1 Textes applicables, cités mot pour mot

- **UC-08** (`docs/USE_CASES.md` l. 21) : « Une vue publiée utilise les objets configurés et respecte visibilité, lecture et
  modification autorisées. »
- **[D] R-21** (`docs/coordination/reponses/REP-20260928-0615-R-21.md` l. 10) : « […] Refus par défaut pour un accès non accordé, contrôle
  effectif côté autorité et localement, audit, aperçu des permissions effectives. Ce besoin ne veut pas dire accorder tous les droits à
  chacun. »
- **[D] R-48, étude ADR-K11** (`REP-20261005-0900-R-48-choix.md` l. 10-31 ; `REGISTRE_DECISIONS.md` l. 718-726) : Q-10 « (ii) seulement sa
  partie, en lecture seule » ; Q-11, « Éléments cachés par une règle » → « ne sont pas copiés » ; Q-4 « seulement ce que lit le compte qui
  synchronise » ; Q-3 « un intitulé neutre » ; Q-14 « le compte rendu entier » et « il voit aussi les décisions et actions créées par la
  réunion dans le projet » ; précision (l. 734) : une personne limitée par une règle « ne peut plus modifier, depuis ce poste, même ses
  propres éléments (conséquence de Q-10 (ii)) ».
- **[D] Q-21 (b)** (`REP-20261006-1347-R-48-Q21.md`) : l'invité reçoit le compte rendu et le brouillon « tels quels », titres compris ;
  l'intitulé neutre (Q-3) ne vaut que pour la liste des points.
- **[D] R-53, sujet 10** (`REP-20261015-R-53.md` l. 5 et 23) : « **A** : règles de masquage appliquées à l'invité » ; « on envoie le compte
  rendu ».
- **[D] R-14** : « restaurer comme copie ; aucune purge automatique sans choix explicite. » **[D] R-51** : « […] masquer n'est pas une
  protection, les droits restent contrôlés par le noyau ». **[D] R-52** : « estimations en durée réelle ».
- **[D] D-17** (`docs/DECISIONS.md` l. 25) : « Audio et transcription engagés, fournisseur non figé (R-04) ; […] assistants facultatifs,
  fournisseur au choix (R-19) ».
- **[C] REP-20261009-2200-K-U-VUE-PARTIELLE** : « lecture partielle d'un projet » ⇔ `projectReach(...) === 'partial'` (point 1) ;
  `projects.get` réduit, `items.list` filtré, « Jamais une écriture » (point 2) ; écrans en lecture seule, « Aucun bouton de création ni
  d'écriture ». Construit [V] : la vue « copie » seulement.
- **[C] REP-20261008-1700-K-L3** point 4 : permission dérivée « invité », « portée `object`, ni rôle ni attribution enregistrés, fournie par
  le port `guestsOf` du module des réunions ».
- **Limite écrite dans l'aperçu des droits** (`access/service.ts` l. 103-112, `ACCESS_NOTICES`) : un compte « en écriture seule, ou qui lit
  un projet sous une règle « @moi », peut donc lire ou écrire dans un projet absent de sa liste ».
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

  Connexes, même section : **D-SD-8** (l. 111) « A : l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion
  (par exemple le fichier du compte rendu). » ; **D-SD-2** (l. 105) « B : un compte en accès partiel qui lit un document en reçoit le
  fichier à la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. » ; **I-3** (l. 101) « A : un lecteur partiel voit le vrai
  statut d'un projet dans la liste des projets. » ; **D5 (assistants)** (l. 139) « (a) A et (b) A : en équipe, propositions en brouillon puis
  « Publier dans l'équipe » ; les copies partielles reçues ne sont jamais envoyées. » ; **D9 (assistants)** (l. 143) « A : un objet n'est
  envoyé à l'IA que si le compte lit cet objet ; un droit de module ne suffit pas. »
- **[D] Arbitrages du 19 octobre 2026** (`docs/DECISIONS.md` l. 148-169) :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO | « (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet. » |
  | Q-PART | « (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. » |
  | Q-DOC | « (a) : D-SD-8 prime ; l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait. » |
  | Q-COPY | « (a) : une action ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule. » |
  | Q-DES | « (b) : est désignée une personne citée dans tout champ « personne » d'un élément de type action. » |
  | Q-VIS | « (a) : en mode « demande d'accès », la personne désignée voit dans « Mon travail » la référence et le titre de l'action, avec la demande d'accès. » |
  | Q-ACC-W | « (a) : une personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le projet. » |

  Options telles que posées (`DECISIONS_A_PRENDRE.md`) : Q-RO (b) (l. 713) « Exception pour la réunion : le compte garde les écritures de la
  réunion et le rejet des propositions, mais l'acceptation (qui crée ou modifie un élément du projet) est refusée. Toute autre écriture suit
  D-UC08-2. » ; Q-DES (b) (l. 750) « Tout champ personne des types qui portent le trait « action ». »
- **[D] Arbitrages du 19 octobre 2026 au soir** (`docs/DECISIONS.md` l. 171-176) :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO-IA | « (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est refusée. » |
  | Q-DES-W | « (b) : sur une action où il est désigné, un compte de portée partielle modifie les champs et change l'état selon ses rôles, mais ne supprime ni ne crée ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne lit pas l'action. » |

  Option Q-RO-IA (a) telle que posée (`DECISIONS_A_PRENDRE.md` l. 891) : « […] Les propositions publiées paraissent dans les propositions du
  projet, sans rattachement à la réunion (sourceId: null, recordings/shares.ts l. 913). »
- **[D] Arbitrages du 20 octobre 2026** (`docs/DECISIONS.md` l. 179-185, « Réponses données dans la conversation le 20 octobre 2026
  (`DECISIONS_A_PRENDRE.md` §9) ») :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO-SH | « (a) : un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies, selon ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace. Un compte dont les rôles ne permettent pas ce partage reste refusé. » |
  | Q-DES-DOC | « (b) : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère une nouvelle version, sans l'archiver ni le supprimer ; les versions précédentes restent. » |
  | UC08-PERIMETRE | « Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule, personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans report après la première version. » |

  Question Q-RO-SH telle que posée (`DECISIONS_A_PRENDRE.md` l. 912-917) : « Un rédacteur de réunion qui ne lit qu'une partie du projet, mais
  dont les rôles permettent de partager les enregistrements du projet, peut-il partager […] ? Correction de la relecture : un compte dont
  les rôles ne visent que le type « réunion » est déjà refusé aujourd'hui par la décision ordinaire (`recordingShares.publish` et
  `requestGrant` visent le projet, `catalog.ts` l. 442-443) ; la question ne vaut que pour un compte dont les rôles couvrent le projet. » ;
  option Q-DES-DOC (b) (l. 930) : « Champs, état et nouvelle version (dépôt ou régénération), sans archivage ni suppression. »
- **[D] Réponses de la session UC08, 2026-10-20** (`docs/DECISIONS.md` l. 202-210, section « Visibilité selon les droits (session `UC08`…) ») :

  | Code | Réponse (mot pour mot, question abrégée) |
  |---|---|
  | UC08-RJ-TOUS (I-n) | « Oui, pour tous (Recommandé) » : « toute personne qui peut modifier une réunion peut en rejeter les propositions, qu'elle lise tout le projet (Max) ou seulement une partie (Rémi) ; l'acceptation ne change pas. » (Max y « lit tout le projet « Travaux », mais n'a le droit de modifier que les réunions ».) |
  | UC08-TEST-ASSIST (I-j) | « Oui, il reste permis (Recommandé) » : « le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ; Rémi le garde si ses rôles dans l'espace le permettent. » |
  | UC08-TRANSCRIRE (I-l) | « Oui, il transcrit (Recommandé) » : « transcrire fait partie de « tenir » sa réunion (Q-RO) ; selon ses rôles ; le service de transcription reste celui de l'espace. » |
  | UC08-MOI-PARTIEL (I-i) | « Oui, lecture seule (Recommandé) » : « Carla est en lecture seule, sauf les exceptions déjà décidées (actions où elle est désignée, ses réunions). » |
  | UC08-RELIRE-DOC (I-f) | « Oui, c'est un dépôt (Recommandé) » : « le bouton enregistre une nouvelle version ; les précédentes restent ; même résultat qu'un dépôt de version. » (Question : Zoé, action « Rédiger le cahier des charges » liée au document « CDC », bouton « Enregistrer comme nouvelle version » après une modification dans Word.) |

### 1.2 Ce que les textes disent, et les traductions

**Ce qui découle des textes** [D] :

- Un compte ne reçoit que ce qu'il lit (UC-08, R-21). Sur son poste, une personne à accès partiel reçoit sa partie, en lecture seule
  (Q-10 (ii)) ; **sur tout poste**, un compte de portée partielle au sens du code, **lecture sous règle « @moi » comprise**
  (UC08-MOI-PARTIEL), est en lecture seule imposée par le noyau (D-UC08-2, Q-PART (a)), avec ces exceptions décidées :
  - **sa réunion** : il garde les écritures de sa réunion, la transcription comprise (UC08-TRANSCRIRE), et le rejet des propositions ;
    **aucune acceptation** (Q-RO (b)) ;
  - **l'assistant pour sa réunion** : extraction des actions de la transcription de sa réunion et publication de ces propositions selon
    ses rôles ; **toute autre demande à l'assistant lui est refusée** (Q-RO-IA (a)) ; le test de connexion d'un assistant réglé pour
    l'espace n'est pas concerné (UC08-TEST-ASSIST) ;
  - **le partage des enregistrements de sa réunion**, si ses rôles permettent de partager les enregistrements du projet (Q-RO-SH (a)) ;
  - **ses actions désignées** : champs et état selon ses rôles, ni suppression ni création (Q-DES-W (b)) ;
  - **les documents liés à ses actions désignées**, s'il a le droit de modifier l'action : champs, état, nouvelle version déposée ou
    régénérée, « Enregistrer comme nouvelle version » compris (UC08-RELIRE-DOC) ; ni archivage ni suppression (Q-DES-DOC (b)).
  *Ce n'est pas encore le comportement du code* : le noyau accepte les écritures d'un compte partiel selon ses rôles [V à `dfacd919` :
  W2, RO1, RO2 ; `check()` inchangé, `access/service.ts` l. 720-816]. Tranches RO-1, RO-1b, RO-2.
- **Le rejet d'une proposition de réunion est permis à toute personne qui peut modifier la réunion** (UC08-RJ-TOUS) ; aujourd'hui, un
  compte dont l'écriture ne couvre que les réunions (type ou objet) en est refusé (M9) [V : `t2-RJ` à `c48c2955`, code inchangé]. Tranche RJ.
- Le mode « lecture + modification » (`read_write`) ouvre la même chose, sur l'action et sur ses documents liés, à une personne désignée
  qui ne lit pas l'action (Q-DES-W (b), Q-DES-DOC (b) : « une personne qui a le droit de modifier cette action ») : tranche ACC-2.
- Un lecteur des réunions voit le compte rendu entier et le titre des éléments de la réunion ; il n'ouvre pas un élément qui ne le
  concerne pas (D-UC08-7 (1), D-UC08-8).
- Une personne désignée ouvre l'action et ses documents liés selon le mode (D-UC08-ACC) ; sur son poste à copie, l'action ouverte est
  copiée en lecture seule (Q-COPY (a)) et n'y est jamais modifiée (Q-ACC-W (a)) ; en mode « demande », elle en voit la référence et le
  titre dans « Mon travail » (Q-VIS (a)).
- Un invité reçoit le compte rendu (10A), les décisions et actions créées par la réunion selon sa règle de masquage (10A), et en lecture
  seule les documents produits par la réunion, même masqués par sa règle (D-SD-8, Q-DOC (a)).
- Boutons de modification absents quand le compte ne peut certainement pas modifier (D-UC08-3 (c)).

**Traductions et interprétations** ([P] réversibles ; [D] quand une décision les a tranchées) :

- **I-a. « Titre »** [P] : texte que la réunion a écrit — titre d'un point, titre proposé, titre de l'élément visé tel que consigné dans la
  proposition, titre retenu à l'acceptation lu dans l'événement `created` (`data.title`, `core/items.ts` l. 234-241). Champs, valeurs
  actuelles, état actuel, révision et indicateur « périmée » d'un élément illisible restent masqués (R-21).
- **I-b. « Désignée »** [D Q-DES (b)] : le nom du compte figure dans un champ de type `person` (`src/core/contracts/method.ts` l. 49 : « v1 :
  nom libre ») d'un élément dont le type porte le trait `action`, comparé comme la règle « @moi » (`bindMe`, `decision.ts` l. 81-95 ; `eq`,
  `core/domain/conditions.ts` l. 63-67), sans normalisation. Méthode fournie [V] : type « action », trait `action` (`simple-1.3.0.ts` l. 27),
  champ `responsable` (l. 31) ; « décision » et `decideur` (l. 88) ne désignent pas. Fonctions `designationFieldsOf`, `designatedOn` (ACC-1a).
- **I-k. Valeurs lues pour la désignation** [P] : valeurs **enregistrées** de l'élément existant visé (`lookup.item(objectId)`,
  `access/service.ts` l. 434-439), jamais celles de l'appel ni `target.subject` d'une création (`targets.ts` l. 171, l. 183-187). Une cible
  sans `objectId` n'est jamais une action désignée ; une modification qui ajoute son nom à une action non désignée est refusée.
- **I-c. Écritures sur une action désignée** [D Q-DES-W (b) ; P pour les méthodes] : « modifie les champs » = `items.update` (`catalog.ts`
  l. 185) pris en entier (D-UC08-5 (A)) ; « change l'état » = `items.transition` (l. 187), dérogation comprise selon ses rôles ; « ne
  supprime ni ne crée » : `items.delete` (l. 188), `items.restore` (l. 189, rangé avec la suppression [P]), `items.create` (l. 184) refusés ;
  toute autre écriture dont la cible est l'action refusée (`proposals.create`, `links.*`) ; « selon ses rôles » : la lecture seule ne fait
  que ne pas refuser ; la décision ordinaire décide.
- **I-d. Administrateur et créateur** [C, C-12] : le créateur choisit le mode à la création ; l'administrateur fixe le défaut de l'équipe et
  peut le changer sur toute réunion ; le dernier choix vaut, journalisé.
- **I-e. L'invité** garde « un intitulé neutre » pour les points repris (Q-3) ; alignement sur le lecteur : [O], sans tranche.
- **I-f. Documents liés à une action désignée** [D Q-DES-DOC (b), UC08-RELIRE-DOC ; P pour les méthodes] :
  - « modifie les champs et l'état du document » = `items.update`, `items.transition` **du document** ;
  - « en dépose […] une nouvelle version » = `documents.importVersion` (`catalog.ts` l. 299, cible `item('documentId')`) ; « régénère » =
    `documents.generate` **avec `documentId`** (l. 297, `firstOf[item('documentId'), project()]` : avec `documentId`, la cible est le
    document ; sans, c'est une création, refusée) ;
  - « sans l'archiver ni le supprimer » : `documents.setArchived` (l. 314), `items.delete` et `items.restore` du document refusés ; aussi
    `documents.applyDivergence` (l. 316 ; il écrit la fiche du projet, I-2 de `DECISIONS.md`), `documents.importFile` (l. 298, création),
    `links.*` ;
  - **« Enregistrer comme nouvelle version »** (`documents.syncExternal({ documentId })`, l. 300, cible le document) : un dépôt
    [D UC08-RELIRE-DOC] ; dans la liste ; le relevé de tout le projet (`syncExternal({ projectId })`) vise le projet, sans `objectId` :
    refusé dans tous les cas (aucun document lié n'est la cible) ;
  - « une personne qui a le droit de modifier cette action » : compte désigné sur l'action enregistrée (I-k) **et** dont la décision
    ordinaire `items.update` sur l'action est accordée (ou, après ACC-2, la permission dérivée `read_write`) ; la décision ordinaire sur le
    document décide ensuite (« selon ses rôles ») ;
  - **liste unique** `DESIGNATED_DOCUMENT_WRITES` (RO-1b), reprise par RO-2 (compte partiel) et ACC-2 (`read_write`).
- **I-g. Document produit, document lié** [D Q-DOC (a) pour la règle ; P pour la définition] : document géré au critère exact de
  `docContext` (`documents/service.ts` l. 1415-1424 : le type existe dans la méthode du projet, **et** il porte le trait `document` **ou**
  l'objet a une ligne `document_details`), lu par un port du module des documents (`managedDocuments`, FIP-a). Produit : lié par
  `produced_by` à la réunion. **Lié à une action** : un lien `links` (table du noyau, `core/migrations.ts` l. 101-110, tout genre, dans les
  deux sens) entre l'action et ce document.
- **I-h. Mode « demande »** [D Q-VIS (a)] : référence et titre de l'action dans « Mon travail », avec la demande ; [P] nom du projet rendu
  seulement s'il figure dans la liste du compte, sinon « (projet non visible) » (`MASKED_PROJECT`, `access/service.ts` l. 118).
- **I-i. « Portée partielle au sens du code »** [D Q-PART (a), **UC08-MOI-PARTIEL**] : `projectReach(...) === 'partial'` (`reach.ts`
  l. 54-83), **lecture sous règle comprise** (l. 67-76) : Carla et Lou (« @moi ») sont en lecture seule, sauf leurs actions désignées et
  leurs réunions ; Basile (« Lire un projet », `entire`) et Pia (`none`) gardent leurs rôles.
- **I-j. Assistant pour sa réunion** [D Q-RO-IA (a) ; **D UC08-TEST-ASSIST** pour le test ; P pour les méthodes] :
  - « faire extraire » = `recordings.extractActions` (`catalog.ts` l. 492 ; cible résolue à la réunion de la transcription,
    `recordings/service.ts` l. 1403-1406) **et son appel imbriqué `providers.run`** (l. 1354), reconnu par la méthode de premier niveau de
    l'opération (`callInfo().method`, `workspace/session.ts` l. 182 ; `depth` > 0, l. 183 ; `api/dispatcher.ts` l. 206, l. 276-278), jamais
    par un paramètre du client ;
  - « publier ces propositions » = `recordingShares.publishProposals` (`catalog.ts` l. 457) et ses écritures de service `proposals.create`
    (`kind: 'assistant'`, `recordings/shares.ts` l. 897-898 ; `sourceId: null`, l. 913) ; « ces » = brouillons d'une extraction **de sa
    réunion**, vérifiée à l'origine (extraction propre au poste, `recordings/index.ts` l. 52-66 ; relue l. 878-892) ; au point, invérifiable
    (limite, §2.8) ;
  - « toute autre demande à l'assistant lui est refusée » : `providers.run` direct, même avec sa réunion comme source ; `providers.run`
    imbriqué dans une autre opération ; `providers.ask`, `askPropose`, `assistantProposals.publish` (fiche `assistants-projet-admin`) ;
  - **`providers.test`** (`catalog.ts` l. 421, cible l'espace, aucune donnée de projet) : **hors du prédicat de RO-2 [D UC08-TEST-ASSIST]**.
    La même raison (« le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ») vaut pour toute cible d'espace ; pour
    l'assistant Administration, l'interprétation appartient à la fiche `assistants-projet-admin` (I-AP-1, v9 sur sa branche) ;
  - les lectures qui n'envoient rien (`providers.preview`, `recordings.previewExtraction`) ne sont pas des demandes [P].
- **I-l. Transcription** [**D UC08-TRANSCRIRE**] : `recordings.transcribe` (`catalog.ts` l. 491 ; appel imbriqué `providers.transcribe`,
  « toujours », l. 425-430) est une écriture de sa réunion (« tenir »), dans `MEETING_WRITES` ; le service de transcription est celui de
  l'espace.
- **I-m. Partage des enregistrements de sa réunion** [D Q-RO-SH (a) ; P pour les méthodes et pour « sa réunion »] :
  - méthodes : `recordingShares.publish`, `requestGrant` (`catalog.ts` l. 442-443, `project()`), `stop`, `purge` (l. 444-445,
    `moduleEntity('shareId')` → projet), `preview` (l. 467, `moduleEntity('recordingId')` → projet ; non captée,
    `contracts/api/recordingShares.ts` l. 123-133) ; liste `MEETING_SHARES` (RO-1b) ; le reste des `recordingShares.*` est administration de
    l'espace ou lecture ;
  - « dont les rôles permettent de partager les enregistrements du projet » : la décision ordinaire, **inchangée**, sur la cible `project()`
    (ou le projet de la ligne) ; **aucun changement de catalogue** : un compte dont l'écriture ne couvre que le type réunion (Rémi) est
    refusé par la décision ordinaire (`decision.ts` l. 58-59) et le reste (« Un compte dont les rôles ne permettent pas ce partage reste
    refusé ») ;
  - « de sa réunion » : la réunion de l'enregistrement, lue par le module sur ses tables à partir des identifiants que le gestionnaire
    emploie — `recordingId` → `recordings.meeting_id` (table propre au poste, `recordings/migrations.ts` l. 40-56) ; `shareId` →
    `recording_shares.recording_id` (table répliquée sans réunion, l. 234-253) → `recordings.meeting_id` ; jamais le paramètre `meetingId` de
    `requestGrant` (donnée du client, comparée à l'enregistrement par le gestionnaire à l'origine seulement, `recordings/shares.ts` l. 587) ;
    **« sa »** = une réunion du projet, de type à trait `meeting`, dont il peut tenir les enregistrements : décision ordinaire accordée pour au
    moins une de `recordings.startCapture`, `recordConsent`, `importAudio` (cible `item('meetingId')`, `catalog.ts` l. 469, 489-490) sur
    cette réunion [P, même construction que la publication, I-j] ;
  - le gestionnaire garde ses contrôles : auteur de l'enregistrement (`requireAuthor`, `recordings/shares.ts` l. 310-313 ; appelé l. 588 et
    l. 669 ; `preview`, l. 1102) ou du partage (`changeState`, l. 752) ; autorisation du responsable (portée invoquée, l. 671-673, 687) ; accord
    d'enregistrement (l. 670).
- **I-n. Rejet d'une proposition de réunion** [**D UC08-RJ-TOUS**] : `meetings.rejectProposal` se décide sur **la réunion**, pour tout
  compte (tranche RJ, cible résolue par le module des réunions). L'acceptation (`meetings.acceptProposal`, `catalog.ts` l. 259) garde sa
  cible ; le rejet par l'onglet des propositions (`proposals.reject`, l. 203) reste décidé sur l'élément visé.
- **I-o. Écritures de sa réunion, liste fermée** [D Q-RO (b) ; P pour la liste] : `MEETING_WRITES` (36 méthodes, RO-1) — `meetings.*` sauf
  l'acceptation (18), `recordings.*` dont la cible est une réunion (11), `items.create`, `update`, `transition`, `delete`, `restore` et
  `proposals.create`, `reject` d'un élément de type réunion. Une autre méthode dont la cible serait par hasard une réunion est refusée.

**Points laissés ouverts** [O] : E1 (C-11) ; invité sur un poste partagé (M7, lien direct) ; écrans de la réunion dans la vue partielle ;
alignement de l'invité (I-e) ; publication de brouillons extraits par un autre compte du même poste (E3, §1.10).

### 1.3 Exigences et état

| N° | Exigence | Source | État à `33866b7c` |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08, R-21 [D] | **Non tenu** : M1-a, b, c, e, f fermés ; M1-d : FRR ; M1-g : FIP-a, FIP-b ; E2 (§1.9) : à la coordination |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle ; il y est en lecture seule | UC-08, R-21, Q-10, D-UC08-2, Q-PART, Q-RO, Q-RO-IA, Q-RO-SH, Q-DES-W, Q-DES-DOC, UC08-MOI-PARTIEL [D] ; REP-2200 [C] | Poste à copie : tenu à l'écran. Poste détenteur : message expliqué (T0, `ProjectPage.tsx` l. 204), vue partielle non construite (T1a, T1b). Lecture seule imposée par le noyau : non construite (RO-1 à la coordination, RO-1b, RO-2) |
| M3 | Une modification non autorisée est refusée, expliquée, tracée | UC-08, UC-36, R-21 | Tenu, **sauf E2** [V : RO2, rev11c ; code §1.9] |
| M4 | Boutons de modification absents avec une note quand le compte ne peut certainement pas modifier | D-UC08-3 (c) [D] | Tout est proposé ; refus expliqué et tracé ; T2a, T2b |
| M5 | Un champ calculé n'est modifiable ni à l'écran ni par l'API | UC-08, UC-11 | Tenu [V] |
| M6 | Visibilité ou modification réglée par champ ou par vue | lecture (ii) d'UC-08 | Écarté pour l'instant (D-UC08-5, D-UC08-6) : limites écrites (T8, `989041f2`) |
| M7 | Un invité voit la réunion où il est invité | R-48, 10A, D-SD-8 [D] | Son poste : tenu ; documents produits masqués par sa règle absents de sa copie (FIP-b). Poste détenteur : lien direct seulement (T1g-n, T1g-e) |
| M8 | Une personne désignée ouvre l'action et ses documents liés selon le mode ; en mode « demande », référence et titre ; en `read_write`, champs et état de l'action, et champs, état et nouvelle version de ses documents liés | D-UC08-ACC, D-UC08-7 (1), Q-COPY, Q-VIS, Q-ACC-W, Q-DES-W, Q-DES-DOC [D] | Non tenu : rien n'est construit (`partialCopies` sert les seuls éléments de `accountReadsItem`, `authority.ts` l. 2032-2098 ; `access/service.ts` l. 694-699) |
| **M9** | Toute personne qui peut modifier une réunion en rejette les propositions | Q-RO (b), **UC08-RJ-TOUS** [D] | **Non tenu** pour un compte dont l'écriture ne couvre que les réunions (portée type ou objet), de portée partielle ou non : cible de `meetings.rejectProposal` (`entity()`, `catalog.ts` l. 260) résolue par l'historique de la proposition, sans type (`targets.ts` l. 149-157), refusée par la décision ordinaire (`decision.ts` l. 58-59) [V : `t2-RJ`, comptes partiels Rémi et Obj1 ; même mécanisme pour un compte qui lit tout le projet, d'après le code, non sondé]. Tranche RJ |

**Détail de M1** : M1-a (`projects.list`, fermé `3c425fce`) ; M1-b (`meetings.preparation`, fermé `f12c67eb`) ; M1-c
(`documents.divergences`, fermé `f12c67eb`) ; **M1-d** (canaux de la réunion, ci-dessous : FRR) ; M1-e (copies d'un autre compte, fermé par
T1e, `sync/copies.ts` l. 55-61) ; M1-f (`history.list`, fermé par `e7c7ed4d`, `access/service.ts` l. 1938-2012) ; **M1-g** (`items.get`
d'un élément produit par un invité partiel sur le poste détenteur : FIP-a ; documents produits : FIP-b).

**M1-d, information par information** [V : sondes C1, C2 à `dfacd919` ; code inchangé : `meetings/service.ts`, `filterMeetingDetail`,
`access/service.ts` l. 1771-1779] :

| | Information | Où | État à la tête |
|---|---|---|---|
| d1 | État actuel d'un élément créé | `produced[]`, `proposals[].resultItem` | **retiré en entier**, titre compris (plus strict que D-UC08-7 (1) : à ajuster pour l'objet créé par une proposition de création de la réunion seulement, i1) ; un objet relié par un tiers reste retiré [V : rev12] |
| d2 | Titre d'un élément voisin (alerte) | `alerts`, `checkProposal`, `createProposal` | retiré (`filterAlerts`, l. 1796-1798) |
| d3 | Texte d'une proposition acceptée (titre et **champs** proposés) | `proposals[].proposal.payload` | rendu (champs à retirer : i2) |
| d4 | Valeurs actuelles d'un élément visé par une modification rattachée | `proposal.expected`, `payload` | rendu (à retirer : i6) |
| d5 | Titre et identifiant d'un élément repris à l'ordre du jour | `agenda[]`, `updateAgendaPoint`, `moveAgendaPoint` | rendu : **conforme** à D-UC08-8 |
| d6 | Compte rendu (référence, titre, faits clés) | brouillon, versions, préparation | rendu : **conforme** (i7) |
| d7 | Indices sur un élément visé illisible | `stale`, `baseRev`, `expected` | rendu (à neutraliser : i6) |

**M1-g** [V : C1 à `dfacd919`, code inchangé] : sur le poste détenteur, Cara (« @moi ») et Bea (type « action »), invitées, lisent par
`items.get` la décision créée par la réunion ; leur copie au point ne la porte pas. Cause : `guestsOf` (`meetings/guests.ts` l. 25-43)
nomme les invités pour tout objet lié par `produced_by` ; `guestReadGranted` (`reach.ts` l. 135-146) accorde sans regarder la portée ;
`check()` l'applique (`access/service.ts` l. 751-761). Au point, `guestProducedFiltered` (`authority.ts` l. 1843-1853) filtre `produced`
pour la portée `partial` par `accountReadsItem`, documents produits compris (Q-DOC (a) corrige : FIP-b).

#### 1.3.1 Inventaire fermé des canaux d'une réunion et de la lecture seule

Source : clés `meetings.*` (`catalog.ts` l. 237-268), règles dont la cible se résout à la réunion, canaux rattachés (`proposals.*`, `links.*`,
assistant, partage des enregistrements), écritures d'une action désignée et de ses documents liés. Relevés de Rémi à `dfacd919` [V : C2,
RO1, RO2] ; code inchangé depuis, sauf l'historique (FHL).

| Méthode | Cite un élément illisible ? | État à la tête | Règle (§2.3) | Écriture par un compte de portée `partial` après RO-2 |
|---|---|---|---|---|
| `meetings.get`, `updateNotes`, `setMeetingType`, `schedule` | oui (d1 à d7) | 11 secrets (d3 à d7) ; `produced[]` vide | i1 à i7 | écritures gardées [D Q-RO (b)] |
| `meetings.preparation`, `checkProposal` | oui | aucun secret (`f12c67eb`) | — | lectures |
| `meetings.createProposal` | alertes | aucun secret hors son texte | i2, i6 sans effet | gardée |
| `meetings.addAgendaPoint` | élément repris | refusé sans lecture de l'élément (`meetings/service.ts` l. 633) | i5 | gardée |
| `meetings.updateAgendaPoint`, `moveAgendaPoint`, `removeAgendaPoint`, participants, pièces jointes | oui (titre du point) / non | rendu | i5 | gardées (cible résolue à la réunion et typée : `targets.ts` l. 231-232, `meetings/access.ts` l. 35-41, `fromModule` l. 240-249) [V : sonde de relecture v15, Rémi passe `updateAgendaPoint`] |
| **`meetings.acceptProposal`** (`entity()`, l. 259) | oui | Rémi refusé ; Max (partiel, groupe `meetings` sur le projet) accepté [V : RO2, `t2-RJ`] | réponse : E1 | **refusée** [D Q-RO (b)] |
| **`meetings.rejectProposal`** (`entity()`, l. 260) | oui | **cible non typée** (proposition du noyau, `modules/core/proposals.ts` l. 228-232, l. 430 ; `targets.ts` l. 149-157) : Rémi et Obj1 refusés (M9), Max accepté [V : `t2-RJ`] | — | **gardée** [D Q-RO (b), UC08-RJ-TOUS] : décision ordinaire par RJ ; lecture seule : règle 4 de RO-1 avec la réunion rendue par le module (`resolvesToMeeting`) |
| `meetings.generateMinutes`, `saveMinutesDraft`, `publishMinutes` | oui (d6) | rendu | i7 tel quel (R1) | gardées |
| `meetings.list`, `config`, `validateConfig`, `examples` ; `listInvited`, `getGuestCopy` (`always`) | non | `meetings.list` filtré (`filterResult`, l. 893) | — | lectures |
| `items.update`, `transition`, `delete`, `restore` **de la réunion** | non | acceptés pour Rémi [V : RO1] | — | gardées (« planifier, tenir ») |
| `history.list({ entityId: réunion })`, `sync.remoteHistory`, `GET /v1/history` | oui (M1-f) | réduit par FHL | règle de FHL | lectures |
| `recordings.*` résolues à la réunion (l. 468-492), dont **`transcribe`** | non | aucun secret | — | gardées (« tenir ») [D UC08-TRANSCRIRE pour `transcribe`] |
| **`recordings.extractActions`** et son **`providers.run` imbriqué** | non | Rexia passe [V : rev11b] | — | **gardés selon ses rôles** [D Q-RO-IA (a)] |
| **`recordingShares.publishProposals`** (`project()`, l. 457) et ses écritures de service | non | `sourceId: null` (`recordings/shares.ts` l. 913) | — | **gardée** si l'extraction est d'une réunion dont il peut extraire les actions (origine) ; au point, par sa méthode (limite) [D Q-RO-IA (a)] |
| **`providers.run` direct** ou imbriqué ailleurs | non | accepté selon les rôles | — | **refusé**, même avec sa réunion comme source [D Q-RO-IA (a)] |
| `providers.test` (cible l'espace, l. 421) | non | selon les rôles dans l'espace | — | **hors du prédicat**, inchangé [D UC08-TEST-ASSIST] |
| `providers.preview`, `recordings.previewExtraction` | non | lectures | — | hors RO |
| **`recordingShares.publish`, `requestGrant`, `preview`, `stop`, `purge`** (l. 442-445, 467 ; cible : le projet) | non | selon les rôles sur le projet ; Rémi refusé (cible non typée) [V : code, `decision.ts` l. 58-59 ; non sondé] | — | **gardées selon ses rôles pour un enregistrement de sa réunion** [D Q-RO-SH (a)] (`MEETING_SHARES`, RO-1b ; réunion par le port `meetingOfCall`, RO-2) ; Rémi reste refusé par la décision ordinaire |
| **`proposals.create`** (l. 196-199) | oui | Tia : modification et création d'action rattachées à une réunion qu'elle ne lit pas [V : RO2] | i6 ; réponse : E1 ; rattachement : E2 | gardée si la cible est un élément de type réunion ; sinon refusée, action désignée comprise |
| `links.create` (l. 191), `links.delete` (l. 192) | non | `produced_by` accepté [V : rev12] ; E2 à la coordination | i1 (FRR) | refusés |
| `proposals.accept`, `proposals.reject` (l. 202-203) | oui | selon les rôles | — | `accept` **refusée** [D Q-RO (b)] ; `reject` gardée pour un élément de type réunion, sinon refusée (le rejet d'une proposition de sa réunion passe par `meetings.rejectProposal`) |
| **`items.update`, `items.transition` d'une action désignée** | non | acceptés selon les rôles [V : W2] | — | **gardées selon ses rôles** [D Q-DES-W (b)] |
| **`items.delete`, `items.restore` d'une action désignée ; `items.create`** | non | acceptés selon les rôles | — | **refusées** [D Q-DES-W (b)] |
| **document lié à une action désignée** : `items.update`, `items.transition` du document, `documents.importVersion` (l. 299), `documents.generate` avec `documentId` (l. 297) | non | selon les rôles | — | **gardées selon ses rôles, s'il a le droit de modifier l'action** [D Q-DES-DOC (b)] (`DESIGNATED_DOCUMENT_WRITES`, RO-1b) |
| document lié : `documents.setArchived` (l. 314), `items.delete`, `items.restore`, `documents.applyDivergence` (l. 316) ; `documents.generate` sans `documentId`, `documents.importFile` (l. 298) | non | selon les rôles | — | **refusées** [D Q-DES-DOC (b) : « sans l'archiver ni le supprimer » ; création : D-UC08-2] |
| document lié : `documents.syncExternal({ documentId })` (l. 300, « Enregistrer comme nouvelle version ») | non | selon les rôles | — | **gardée selon ses rôles, s'il a le droit de modifier l'action** [D UC08-RELIRE-DOC] (`DESIGNATED_DOCUMENT_WRITES`) ; `syncExternal({ projectId })` refusée |

**Règle de fermeture (G1)** [P] : l'essai partagé classe toute règle dont la cible se résout à la réunion, plus `proposals.create`,
`proposals.accept`, `proposals.reject`, `providers.run`, `providers.preview`, `recordingShares.*`, `links.create`, `links.delete`. **Pour la
lecture seule**, RO-1 et RO-1b ferment la liste par des listes de méthodes : toute **méthode précisée dont la cible vise un projet**,
absente des listes, est refusée au compte de portée `partial` ; une méthode sans précision a la cible « espace » (`catalog.ts` l. 5-7) et
reste hors du prédicat (mineur 7). Seules les écritures `meetings.*`, `recordings.*` et `recordingShares.*` qui visent un projet doivent
être classées explicitement (classement fermé de l'essai de RO-1, étendu par RO-1b).

### 1.4 Code existant (fichier:ligne à `33866b7c`, identique à `12395101` pour `src/` et `tests/`)

**Accès** (`src/backend/modules/access/service.ts`, 3 243 lignes) : `ACCESS_RULES` l. 97 (`buildRules(API_MODULE_PARAMS)` ; les essais
unitaires construisent le même catalogue, `tests/unit/access.test.ts` l. 30 ; `buildRules`, `catalog.ts` l. 651) ; `ACCESS_NOTICES`
l. 103-112 ; `MASKED_PROJECT` l. 118 ; `lookup` l. 433-464 (lit directement les tables du noyau : `items`, `projects`, `events`, `proposals`) ;
`lookupWith(modules)` l. 467-478 (crochet `resolveAccessTarget`) ; `receivedReplayCovers` l. 587 ; `authorizeServiceWrite` l. 598-631 (lecture
décidée « à blanc » l. 610-614) ; `accountReadsProject` l. 680-683 ; `accountReadsItem` l. 694-699 ; `decideFor` l. 712-715 ; `check()`
l. 720-816 (`always` l. 730 ; cible l. 731 ; rejeu reçu l. 735 ; décision l. 744 ; invité l. 751-761 ; copie partielle l. 768-778 ; fichiers
sources l. 782-801 ; `recordDenial` l. 807) ; `filterResult` l. 893 ; `filterMeetingDetail` l. 1771-1779 ; `reduceMeetingProposal`
l. 1791-1793 ; `filterAlerts` l. 1796-1798 ; `accountReach` l. 2303-2307 ; `reachFor` l. 2309 ; `effective` (aperçu) l. 3176-3226.

**Contexte d'un appel** : `workspace/session.ts` l. 177-189 (`callInfo()` : `method` l. 182, `depth` l. 183, `replayed`, `replaySource`
l. 184-185) ; `api/dispatcher.ts` l. 200-235 (appel imbriqué : opération héritée l. 206) et l. 276-278 (contrôles dans le contexte).

**Portée et invités** (`access/reach.ts`) : `projectReach` l. 54-94 (lecture sous règle couvrante l. 67-76) ; `GUEST_READ_METHODS` l. 114-122 ;
`guestReadGranted` l. 135-146 ; `copyReadGranted` l. 177-210.

**Cibles et décision** : `targets.ts` (`CallTarget` l. 56-65 ; `TargetLookup` l. 67-88 ; `itemTarget` l. 122 ; `resolveTarget` l. 134-216,
`entity`/`moduleEntity` l. 148-160, historique sans type l. 155-157 ; `resolveCallTarget` l. 222-233 : module d'abord pour `moduleEntity`,
l. 225-229 ; `fromModule` l. 240-249). `decision.ts` l. 58-59 : une portée de type ne couvre qu'une cible typée. `catalog.ts` l. 1-7 : une
méthode sans précision relève de la règle par défaut, « portée « espace » ».

**Réunions** (`meetings/service.ts`) : `context()` l. 240-248 (« Cet élément n'est pas une réunion. », l. 246) ; `addAgendaPoint` l. 599-673 ;
`meetingOfProposal` l. 1085-1090 (« Cette proposition ne provient pas d’une réunion. », l. 1088) ; `acceptProposal` l. 1108-1127 ;
`rejectProposal` l. 1129-1140 ; `record` l. 287-295. Cibles du module : `meetings/access.ts` l. 16-45 (`MEETING_PARTS` l. 16-21, dont
`meeting_proposals` ; boucle l. 35-41). Port des invités : `guestsOf` (`meetings/guests.ts` l. 25-43).

**Propositions et liens** : `core/proposals.ts` (`create()` l. 140-143, 200-205 ; `accept()` l. 341-388, lien `produced_by` l. 360) ;
`core/links.ts` (`list` l. 64 ; `create()` l. 122-161 ; `delete()` l. 163-187) ; table `links` (`core/migrations.ts` l. 101-110 : `from_id`,
`to_id`, `kind`) ; `api/core.ts` l. 218-236 (`items.update` : `title`, `fields`, `phase` ; `items.transition` : `to`, `comment`, `derogation`).

**Enregistrements et partage** :

- `catalog.ts` l. 93 (`EXTRACTION_NOTE`) ; l. 421 (`providers.test`, espace) ; l. 422-423 (`providers.preview`, `providers.run`, `project()`) ;
  l. 425-430 (`providers.transcribe`, « toujours ») ; l. 438-441 (administration du partage : `setAuthorization`, `decideGrant`,
  `stopAsManager`, `purgeAsManager`) ; l. 442-445 (`requestGrant`, `publish` : `project()` ; `stop`, `purge` : `moduleEntity('shareId')`) ;
  l. 457 (`publishProposals`, `project()`) ; l. 467 (`recordingShares.preview`, écriture, `moduleEntity('recordingId')`) ; l. 469
  (`startCapture`, `item('meetingId')`) ; l. 487-492 (`previewExtraction`, `sendAllowed`, `recordConsent`, `importAudio`, `transcribe`,
  `extractActions`).
- `contracts/api/recordingShares.ts` : méthodes captées l. 107-120 (`requestGrant`, `publish`, `stop`, `purge`, `publishProposals`) ; lectures
  non captées l. 123-133 (dont `preview`) ; paramètres de `requestGrant` l. 230 (`recordingId`, `projectId`, `meetingId`), de `publish`
  l. 246-260 (`recordingId`, `projectId`, `authorAccountId`…).
- `recordings/index.ts` : `RECORDINGS_STATION_TABLES` l. 52-66 (`recordings`, `recording_transcripts`, `recording_extractions`… propres au
  poste) ; `RECORDINGS_REPLICATED_TABLES` l. 69 (`recording_shares`, `recording_share_authorizations`, `recording_share_grants`…) ;
  `resolveAccessTarget` l. 119.
- `recordings/migrations.ts` : `recordings` l. 40-56 (`meeting_id` l. 42, `created_by`) ; `recording_shares` l. 234-253 (`recording_id`
  l. 246, **aucune colonne de réunion**) ; `recording_share_grants` l. 268-278 (`meeting_id` l. 271). Aucune ligne `recordings` n'est
  supprimée : la conservation n'efface que l'audio (`audio_deleted_at`, `recordings/service.ts` l. 396) [V : `grep`].
- `recordings/service.ts` : `extractionInput` l. 1319-1322 ; `extractActions` l. 1342-1384 (appel imbriqué `providers.run` l. 1354 ; ligne
  `recording_extractions` l. 1360-1370) ; `resolveRecordingsAccessTarget` l. 1386-1420 (`recordingId` → réunion l. 1393-1396 ; transcription →
  réunion l. 1403-1406) ; `resolveRecordingSharesAccessTarget` l. 1430-1445 (`shareId` → projet l. 1434-1437 ; `recordingId` → projet
  l. 1439-1442).
- `recordings/shares.ts` : `localRecording` l. 300-307 (« Enregistrement introuvable sur ce poste. ») ; `requireAuthor` l. 310-313 ;
  `meetingOfProject` l. 361 ; `checkedHere` l. 393-396 ; `requestGrant` l. 579-611 (réunion du projet l. 583 ; enregistrement de la réunion
  l. 587 ; auteur l. 588) ; `publish` l. 633-700 (auteur annoncé l. 646 ; auteur de l'enregistrement l. 669 ; accord l. 670 ; portée invoquée
  l. 671-673, 687) ; `changeState` l. 732-786 (auteur du partage l. 752) ; `stop` l. 788 ; `purge` l. 796 ; `publishProposals` l. 872-928
  (extraction relue l. 878-892 ; opération `assistant` l. 897 ; `sourceId: null` l. 913) ; `preview` l. 1073-1117 (auteur l. 1102).
- `providers/service.ts` : `prepare` l. 654-702 (`sourceItemId` l. 670-673) ; `preview` l. 704-706 ; `run` l. 708 (boucle d'envoi l. 734) ;
  `recordingGuard.defer` l. 825-847 ; propositions l. 875-914. Écran : `AssistantsTab.tsx` l. 141-168 (indice l. 144).

**Documents** : `docContext` (`documents/service.ts` l. 1415-1424) ; `generate` l. 1675 (`documentId` facultatif) ; `importVersion` l. 1927 ;
`syncExternal` l. 2033-2047 (copie de travail enregistrée comme nouvelle version) ; contrats `contracts/api/documents.ts` l. 616-624
(`generate`), l. 636 (`importVersion`), l. 637-649 (`syncExternal` : `{ projectId, automatic? }` ou `{ documentId }`), l. 659 (`setArchived`) ;
écrans : `DocumentView.tsx` l. 234-238 (bandeau « Le fichier a été modifié hors de l’application » et bouton « Enregistrer comme nouvelle
version » → `syncExternal({ documentId })`) ; `DocumentsTab.tsx` l. 47-55, 78-91 (relevé automatique au retour, `syncExternal({ projectId,
automatic: true })`).

**Ports des modules** (`src/backend/modules/types.ts`) : `MeetingGuestPorts` l. 445-454 ; `BackendModule` l. 702 ; `resolveAccessTarget?`
l. 754 ; aucun port du module des documents ; aucun port « réunion d'un appel ».

**Point de synchronisation** (`sync-server/authority.ts`) : `guestProducedFiltered` l. 1843-1853 ; `partialCopies` l. 2032-2098. **Copies du
poste** : `sync/copies.ts` (après T1e) ; garde « copie reçue, en lecture seule » (`core/handlers.ts` l. 113-121).

**Guides** (T8, `989041f2`) : cellule UC-08 de `docs/guide/etats.md` l. 16 et de `docs/guide/03-methodes-studio.md` l. 9 (en-tête l. 5) ; essai
`tests/unit/guide-limites-uc08.test.ts` (84 lignes ; l. 56 « précisées le 2026-10-19 par … » ; l. 60 « garde les écritures de sa réunion mais
ne peut pas accepter une proposition (Q-RO) » ; l. 82 en-tête « des 2026-10-18 et 2026-10-19 »). Légende des états : `docs/guide/README.md`
l. 23-29.

**Écrans** [V à `12395101`] : `ProjectPage.tsx` l. 88-97, l. 204-205 ; `ProjectsPage.tsx` l. 33 ; `AllMeetingsPage.tsx` l. 49 ;
`my-work/data.ts` l. 104-105 ; `ProjectHistory.tsx` l. 26 ; `ItemEditor.tsx` l. 108, l. 526.

### 1.5 Essais exécutés et sondes

**Sondes de la v17** (arbre détaché de `33866b7c` sous `/dev/shm/uc08v17/tree`, retiré ensuite ; scripts et sorties gardés sous
`/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/`) — Node seul, sans dépendance :

- **`sonde-guides`** (`sonde-guides.mjs`, sortie `sonde-guides.out`) : applique aux deux guides de l'arbre, dans l'ordre, le texte de T8-b
  (v16), la correction du mineur 1 (§3, note à T8-b), T8-c et la clause de RJ (§3), puis rejoue les expressions de
  `guide-limites-uc08.test.ts` (l. 22-76, 82, avec les attentes changées par chaque tranche). Résultats : tête, attentes de la tête : 61
  vérifications vraies sur 61 ; **tête, attentes de T8-b corrigée : 20 fausses** ; **T8-b v16 sans la correction : 8 fausses, dont le cas
  négatif** (l'ancienne convention est attrapée) ; T8-b corrigée : 77 sur 77 ; T8-b corrigée, attentes de T8-c : 21 fausses ; T8-c : 93 sur
  93 ; T8-c, attentes de RJ : 4 fausses ; RJ : 95 sur 95 (rejouée à `3672ea36`, UC08-RELIRE-DOC comprise). Cellule UC-08 d’`etats.md` : 2 531 signes à la tête, 4 799 après RJ. **Non
  exécuté** : vitest, `ux-aide-etats` (qui affiche `etats.md` dans l'application).
- **`sonde-catalogue`** (`sonde-catalogue.mjs`, sortie `sonde-catalogue.out`) : lecture statique de `CAPABILITY_PRECISIONS` (`catalog.ts`),
  sans exécuter le module. 86 écritures ou administrations précisées, non « toujours », de cible autre que l'espace, plus deux entrées
  écrites par étalement que l'analyseur ne lit pas et relevées à la main (`access.assign`, `access.unassign`, l. 629-630) : **88**, comme
  `t2-RO1` en v16 [V]. Classement : v16 (RO-1) 38 « partielles », 50 « refusées » ; **avec RO-1b : 46 « partielles », 42 « refusées »** (les cinq
  de `MEETING_SHARES`, `documents.importVersion`, `documents.generate` et `documents.syncExternal` passent « partielles ») [V : sonde
  rejouée à `3672ea36` après UC08-RELIRE-DOC]. Toutes les méthodes des listes existent
  au catalogue ; `ACCEPTANCES` n'a aucun élément commun avec les autres listes ; écritures `recordingShares.*` hors espace : exactement
  `requestGrant`, `publish`, `stop`, `purge`, `publishProposals`, `preview` ; aucune écriture `meetings.*` ou `recordings.*` hors espace non
  classée [V].

**Sondes antérieures**, valables pour ce qu'elles mesurent (code inchangé) : `t2-RJ`, `t2-RO1`, `t2-suites` (v16, `c48c2955`) ; sonde de
relecture `sonde-ro1-rejet` (`b1806751`) ; C1, C2, A1, P1, D1, RO1, RO2, W1 à W6 (`dfacd919` ; W5 et l'historique dépassés par T1e et FHL) ;
rev11, rev11b, rev11c (`dfacd919`) ; rev12, rev13 (`4a291a08`) ; v14 (`fcb702ee`). Leurs fichiers sont dans le bloc-notes d'une session
antérieure (`…/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/`), **absent de ce conteneur** [V : `ls`] ; la relecture de la v16 a rejoué
`t2-RO1` à `12395101` (0 incohérence sur 88) et avec le catalogue de l'arbre `ap-T0` (89 capacités, 0 incohérence).

**Faits tenus du code, sans sonde** [V : code ; à rejouer par les essais de RO-2] : Carla supprime aujourd'hui son action désignée si son
rôle le permet (`catalog.ts` l. 188 ; aucune règle de lecture seule dans `check()`) ; Rexia publierait une extraction d'une réunion qu'elle
ne peut plus extraire (`publishProposals`, `recordings/shares.ts` l. 872-928, sans décision sur la réunion) ; Rémi est refusé sur
`recordingShares.publish` par la décision ordinaire (cible `project()`, portée de type) ; un compte qui lit tout le projet mais n'écrit que
le type réunion est refusé sur `meetings.rejectProposal` (même mécanisme que Rémi).

**Non exécuté** [O] : aucun essai du dépôt (pas de `node_modules`) ; aucun e2e ; écrans non rejoués.

### 1.6 Branches, chantiers en cours, registre (procédure P-8)

Contrôle du **2026-10-20**, à `33866b7c` [V : `git fetch --all --prune` ; `git branch -r` (122 branches distantes, 124 références avec
les deux branches locales) ; `git log`, `git cherry` et `git rev-list` contre `origin/claude/cool-curie-c6snmd` ; `git log <coord>..<réf> --
<fichiers des tranches préparées>` sur toutes les références ; `git grep` des noms nouveaux ; `git worktree list`].

**Branches de session** (domaines du 2026-10-20) :

| Branche | Tête | Non intégré | Fichiers touchés | Recoupement avec cette fiche |
|---|---|---|---|---|
| `claude/chantier-uc08-visibilite` | `780de184` | 3 commits | `docs/DECISIONS.md` (section UC08, l. 202-210 : `33866b7c`, `3672ea36`) ; cette fiche (v17 avant UC08-RELIRE-DOC, `780de184`, commit de la coordination) | source des réponses du 20 octobre (§1.1) ; cette fiche s'y ajoute |
| `claude/chantier-ap-assistants` | `2ed0bf2c` | 1 commit | `assistants-projet-admin.md` (v9, brouillon en relecture) | aucun fichier ; contenu : **AC-18** (E2-b modifie `providers/service.ts` et `AssistantsTab.tsx`, zone AP, demande O-13) ; **T0p** « une tranche à la fois avec `uc08-E2-b` ; si les deux sont prêtes le même jour, E2-b d'abord » ; **I-AP-1** (assistant Administration, cible d'espace, hors prédicat de RO-2) ; O-14 (chemin d'`access-precisions-m.test.ts`) |
| `claude/chantier-cf-connecteurs` | `1521ac6d` | 1 commit | `connecteurs-familles.md` (v13) | aucun ; tranches prêtes CF1a et CF-V : `src/core/connectors/**`, `src/backend/modules/connectors/**`, écrans et essais des connecteurs, `tests/helpers/simulated/**` — disjoints |
| `claude/chantier-sec-fuites-modules` | `5d7e7e67` | 1 commit | `docs/chantiers/SEC-fuites-modules.md` | aucun ; zone `extensions`, `portfolio`, `imports` ; **exclut** `access/service.ts`, `documents/**`, `core/**`, `recordings/**`, `meetings/**` (registre l. 91) |
| `claude/chantier-sd-documents` | **absente du dépôt** | — | — | session SD « prévu » (registre l. 88 ; README des chantiers l. 48) |

**Arbres de la coordination** (E2, ACC-1a, T8-b, RO-1 ; `sd-T3a`, `sd-T2c`, `ap-T0`) : **hors de ce conteneur** (`git worktree list` ne
montre que l'arbre de session) et **non poussés** (§ « Base ») : leur contenu n'est pas relu par la v17 — **vérification incomplète** pour
ce qui n'est décrit qu'au registre. La v16 les avait lus à `12395101` (E2 : défauts mineurs 1 et 2 de la v14 traités ; ACC-1a :
`designationFieldsOf` rend une `ReadonlyMap`, l. 21).

**Branches anciennes** : sur les fichiers des tranches préparées (guides, `catalog.ts`, `access/service.ts`, `providers/service.ts`,
`AssistantsTab.tsx`, `meetings/**`, `recordings/**`, `types.ts`, `documents/index.ts`, `reach.ts`, `migrations-frozen.test.ts` et les essais
nommés au §3), des commits absents de la coordination par leur empreinte (`git cherry`) existent dans les anciennes branches `claude/*`
(chantiers A à U), `devin/*`, `codex/*` et `reprise/2026-10-14-*` ; **le plus récent date du 2026-10-13** (`reprise/2026-10-14-*`,
`codex/qualification-one-windows`) [V] ; la dernière intégration de la coordination sur `catalog.ts` et `access/service.ts` date du 2026-10-19
(`e7c7ed4d`). [H] : historique d'avant la reprise du 2026-10-14, intégré par la coordination sous d'autres empreintes ; à revérifier au
moment C si l'une de ces branches est rouverte.

**Chantiers actifs au registre sans branche lisible** : DATA, IDENTITE, AUDIO… (`codex/corrections-*`, registre l. 80-86) : **aucune branche
`codex/corrections-*` au dépôt** [V : `git branch -r`], comme l'avait relevé AC-5 d'`ap-T0` (registre l. 543-544). Leurs zones recoupent cette
fiche : **IDENTITE** — `src/core/access/**`, `src/backend/modules/access/**` (`UC36.comptes-droits` l. 191, `UC36.ecritures-services`
l. 254, en développement) ; **AUDIO** — `src/backend/modules/recordings/service.ts`, `index.ts`, `migrations.ts` (`UC30.capture-micro`
l. 261, `UC30.conservation-audit` l. 307, en développement). Les tranches précédentes de cette fiche ont été attribuées par C-3 ; RO-2
(`recordings/{service,index}.ts`) demande la même conciliation au moment A (§4.3, C-3).

**Noms nouveaux** : aucune référence ne contient `partialWriteRefused`, `partialWritePreview`, `resolvesToMeeting`, `MEETING_WRITES`,
`MEETING_SHARES`, `DESIGNATED_DOCUMENT`, `designationFieldsOf`, `designatedOn`, `meetingOfCall`, `acces-rejet-reunion` ni
`acces-lecture-seule` dans `src/` ou `tests/` [V : `git grep`, 124 références].

**Registre à `33866b7c`** : ligne `UC08` (l. 89 : « aucune construction avant l'intégration par la coordination de `uc08-E2`, `uc08-ACC-1a`,
`uc08-T8b`, `uc08-RO-1` ») ; troisième vague (l. 508-525 : `sd-T2c`, avec ses finitions `08-documents-modeles.md`, `pieces.ts`, `MATRICE.md`,
l. 515-516 ; `sd-T3a` ; `uc08-E2` ; `uc08-ACC-1a`) ; cinquième vague (l. 527-537 : `uc08-T8b`, `uc08-RO-1` ; « En file (fiche v16) :
`uc08-RJ` […], `uc08-RO-2` (après Q-RO-SH et Q-DES-DOC […]) ») ; quatrième vague (l. 539-557 : `ap-T0`). **Deux lignes périmées**, à
corriger par la coordination [C] : l. 556-557 « Bloquée : `uc08-RO`, par Q-RO-IA et Q-DES-W » (RO coupée en RO-1, RO-1b, RO-2 ; les questions
sont tranchées) ; l. 552 `tests/unit/access-precisions-m.test.ts` — le fichier est `tests/integration/access-precisions-m.test.ts` [V : `ls`]
(mineur 6 ; demande O-14 de la fiche AP).

**Fiches voisines** : `sync-documents` v13 (dépôt) : `sd-T1c` touche `catalog.ts`, `tests/unit/access.test.ts`, une entrée de
`migrations-frozen.test.ts` (ordre au §3.2) ; `sd-T0m` touche `meetings/**` ; `sd-T1d` touche `types.ts`. Aucune fiche voisine ne touche
`partial-write.ts`, les guides de UC-08 ni les essais nouveaux de cette fiche, et aucune n'ajoute d'écriture `meetings.*`, `recordings.*` ou
`recordingShares.*` au catalogue [V : `grep` des fiches du dépôt et des branches AP et CF].

### 1.7 Constats de la zone sync

CS-1 corrigé par `41a6bc9a` ; CS-2 par `90850a5c` ; M1-e par T1e. Règle gardée : **aucune tranche ne change `reach` (`entire`)**, seule
entrée de la portée servie (`entireProjectsNow`, `sync/service.ts` l. 2351-2368) ; l'essai `acces-vue-partielle-sync` de T1a et la ligne H9
le gardent.

### 1.8 Constat E1 : écriture sans lecture (à la coordination, C-11)

Wil écrit les actions sans les lire : `items.update` lui rend l'élément entier [V : C2-WIL] ; `proposals.create` d'une modification lui
rend titre visé et valeurs ; `meetings.acceptProposal` rend à Max l'action créée [V : RO2]. Aucun texte ne dit ce que reçoit un tel compte.
Hors des tranches de cette fiche ; la ligne C6c de la matrice le relève. Même constat pour un compte partiel désigné sur une action ou un
document lié qu'il ne lit pas mais que ses rôles lui laissent modifier (Q-DES-W, Q-DES-DOC).

### 1.9 Constat E2 : rattachement à une réunion sans droit sur elle (tranche E2, à la coordination)

Trois chemins créent un lien `produced_by` vers une réunion sans droit sur elle : `proposals.create` puis acceptation (`core/proposals.ts`
l. 140-143 ; lien l. 360) [V : RO2, rev11c] ; `providers.run` direct puis acceptation (`providers/service.ts` l. 670-673, l. 878) ;
`links.create` de genre `produced_by` (`core/links.ts` l. 122-161) [V : rev12]. Effet : `guestsOf` ouvre la lecture de l'objet à tous les
invités. Remède : E2 (C-18 (i)) ; E2-b (refus avant l'envoi). Avec RO : RO-2 refuse au compte partiel `links.*` et `providers.run` direct,
et ne garde `proposals.create` que pour un élément de type réunion ; les deux ne font que resserrer (spécification d'E2 : v14 du dépôt,
`b1806751`, §3).

### 1.10 Constat E3 : publication des brouillons d'un autre compte du poste (à la coordination, C-19)

`publishProposals` relit l'extraction (`recordings/shares.ts` l. 878-892) sans comparer son auteur (`by_name`, `recordings/service.ts`
l. 1367) au compte qui publie [V : code ; non sondé]. Pour un compte partiel, RO-2 borne le cas à « sa réunion » ; le reste est à
qualifier par la coordination (C-19).

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point** : un projet figure dans la liste d'un lecteur partiel si et seulement si le point lui en enverrait
  une copie (portée `partial`, ou désignation ouverte, ACC-2, ACC-5), avec au moins un élément lisible.
- **Aucune capacité existante ne change de sens** hors des cellules listées par chaque tranche (`acces-sens-inchange`).
- **Une même information suit une même règle sur chaque canal** (§2.3), appliquée par une seule fonction ; inventaire fermé (G1, §1.3.1).
- **Une exception ne se décide jamais sur une donnée libre du client** (`sourceKind`, `sourceId`, `sourceItemId`, `meetingId` de
  `requestGrant`) : seulement sur la cible résolue, la méthode de premier niveau de l'opération, une réponse d'un module sur ses propres
  tables à partir des identifiants que son gestionnaire emploie, ou une décision « à blanc » du noyau. Un paramètre libre peut seulement
  resserrer.
- **Une donnée calculée pour la lecture seule ne devient jamais une cible de décision** : la réunion d'un enregistrement passe par un port
  propre (`meetingOfCall`, RO-2), pas par `resolveAccessTarget`, qui donne la cible de `stop`, `purge` et `preview` (`moduleEntity`).
- **Le point fait foi au rejeu reçu** (MC34-M-3) : un contrôle ajouté est fait à l'origine et au point, jamais au rejeu d'une opération
  reçue (`callInfo().replayed && replaySource === 'received'`) ; `check()` suit déjà cette règle (l. 735) ; RO-2 la suit dans
  `authorizeServiceWrite`.
- **Permissions dérivées dans `check()`**, jamais dans un rôle. « Invité » : lecture, sans contourner la règle de masquage pour les
  décisions et actions produites (10A), sauf les documents produits (Q-DOC (a)). « Désigné » (ACC-2) : ouvrir l'action et ses documents
  liés selon le mode ; en `read_write`, champs et état de l'action (Q-DES-W) et `DESIGNATED_DOCUMENT_WRITES` sur ses documents liés
  (Q-DES-DOC) ; jamais création, suppression ni archivage.
- **La lecture seule est une restriction posée après la décision ordinaire** : elle ne change jamais un refus en accord ; un manque de la
  décision ordinaire face à une écriture décidée (M9) se corrige dans la décision ordinaire (RJ).
- **Refus par défaut, exceptions en listes fermées** [R-21] : chaque exception nomme les méthodes qu'elle laisse passer ; **une méthode
  précisée dont la cible vise un projet**, absente des listes, y compris ajoutée plus tard, est refusée au compte de portée `partial` ; une
  méthode sans précision a la cible « espace » (`catalog.ts` l. 5-7) et reste hors du prédicat (mineur 7). Une donnée calculée par
  l'appelant (réunion de la cible, réunion de l'appel, désignation, document lié) ne compte que pour les méthodes de la liste qui la prévoit.
- **Un seul « lit ? » par compte** : `readsItem` (ACC-2), branché dans `check()`, `itemReader`, `readableItemsOf` et l'aperçu ;
  `accountReadsItem` (point) y est branché par ACC-5 seule.
- **L'aperçu dit ce que fait la garde, par la même fonction** (R-21) : `partialWriteRefused` et `partialWritePreview` partagent leurs
  listes (RO-1, RO-1b). **Le noyau filtre, l'écran annonce** (R-51). **Rien en mode individuel.**
- **Sécurité d'abord** [D UC08-PERIMETRE] : à disponibilité égale, une tranche de sécurité passe avant une tranche d'écran.

### 2.2 Lectures ouvertes, par tranche

| Lecture | Tranche | Après la tranche | Raison |
|---|---|---|---|
| `projects.list` | T1a | accordée à tout compte actif qui détient une lecture ; filtrée, marquée `visibility` | REP-2200 point 1 ; C-2 |
| `projects.partialView` (nouvelle) | T1a | accordée pour un projet de la liste | remplace REP-2200 point 2 |
| `projects.list`, `projects.partialView` pour une personne désignée | ACC-2 | projet listé, réduit aux actions désignées ouvertes et à leurs documents liés ; `reach` inchangé | M8 ; CS-1 |
| `access.myDesignatedItems` (nouvelle, « toujours permise ») | ACC-2 | **toutes** les actions où le compte est désigné : référence, titre, mode, ouverte ou non ; projet nommé s'il est listé | Q-VIS (a) |
| même liste sur un poste à copie | ACC-9 | lecture à la demande servie par le point | Q-VIS (a) sur tout poste |
| `history.list({ projectId })` et son aperçu | T1c | accordés pour un projet de la liste ; filtre de FHL | M1-f fermé |

Lectures inchangées pour le lecteur partiel : `projects.get`, `items.list`, `projects.columnValues`, `phases.overview`, `proposals.list`,
`links.list`, `meetings.list`, onglets de modules, `documents.exportView`, `portfolio.*`, `history.list()` (espace).

### 2.3 Contenus d'une réunion : une règle par information, sur chaque canal

> **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément** [D D-UC08-7 (1), D-UC08-8 ; P pour la traduction]. Le texte
> consigné par la réunion est rendu tel quel. Ce qui vient de l'élément lui-même (champs, état actuel, révision, « périmée », valeurs
> avant) est retiré tant que le compte ne lit pas l'élément ; les champs proposés pour un élément illisible aussi (i2, i6). Identifiant et
> référence d'un élément dont le titre est rendu le sont aussi ; l'ouverture est refusée par `items.get`.

| Information | Compte qui ne lit pas l'élément | Réponses de la réunion | Historique (FHL) | Copie du lecteur | Document de l'invité | Responsable |
|---|---|---|---|---|---|---|
| i1. Élément créé par la réunion — **seulement l'objet créé par l'acceptation d'une proposition de création listée dans `proposals[]`** | titre consigné (`created`) et référence rendus ; champs et état retirés ; tout autre objet de `produced[]` illisible reste retiré | `produced[]`, `resultItem` : entrée réduite de forme `Item` (modèle `itemFromCopy`, `core/items.ts` l. 76) | `proposal_accepted` rendu | non copié | décisions et actions : 10A ; documents produits : rendus (Q-DOC (a)) | FRR ; FIP-a, FIP-b |
| i2. Création acceptée | titre proposé rendu ; `payload.fields` vide ; `resultItemId` rendu | `proposals[].proposal` | rendu | non copié | non remise | FRR |
| i3. Création en attente ou rejetée | rendue en entier | rendue | rendu | non copié | non remise | — |
| i4. Élément voisin d'une alerte | retiré | retiré (`filterAlerts`) | retiré | — | — | intégré |
| i5. Élément repris à l'ordre du jour | titre du point, `itemId`, notes rendus ; non ouvrable | aucun filtre | rendu | — | neutre (Q-3) | — |
| i6. Élément visé par une modification ou une transition | titre de la proposition rendu ; `expected`, `payload.fields`, `toState`, `baseRev` à `null`, `stale` à `false` ; `targetItemId`, `resultItemId` rendus | `proposals[].proposal` | — | — | — | FRR |
| i7. Compte rendu | tel quel [D] | tel quel | rendu | — | tel quel (10A) | — |
| i8. Valeur de la fiche citée par un écart de document | retirée | — | `divergence_applied` réduit | — | — | intégré |

**Désigné sur l'élément** : si le mode ouvre la lecture (ACC-2), toutes les lignes rendent l'élément inchangé ; en mode « demande », la ligne
s'applique et « Mon travail » nomme l'action (Q-VIS (a)). **Une seule fonction par information** (`access/citations.ts`, pures) :
`proposalFor` (i2, i6), `producedFor` (i1), `agendaPointFor` (i5, invité). Source du titre consigné [C-15] : l'événement `created`
(`core/items.ts` l. 234-241), immuable (`core/migrations.ts` l. 149-152). **i1 restreint** : un lien `produced_by` posé par un tiers ferait
de `meetings.get` un oracle de titres (§1.9, rev12).

### 2.4 Contrats et fichiers partagés, avec leur responsable

| Contrat ou fichier | Responsable (C-3) | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/core.ts`, `entities.ts` | Coordination | T1a | additif : `projects.partialView`, `ProjectVisibility`, `ProjectPartialView` |
| `contracts/api/core.ts` (**comportement** de `links.create`, `links.delete`, `proposals.create`) | Coordination | **E2** (coordination) | aucun schéma ; journal `CONTRACTS.md` §8 à l'intégration |
| **comportement des écritures d'un compte de portée `partial`** | Coordination | **RO-2** | aucun schéma ; refus `FORBIDDEN` nouveaux, listés ; journal et ligne d'`ACCESS_NOTICES` à l'intégration |
| `src/core/access/partial-write.ts` (nouveau) et son essai | COORD | **RO-1** (coordination) → **RO-1b** (`MEETING_SHARES`, `DESIGNATED_DOCUMENT_WRITES`) → ACC-1b (`meetings.setDesignatedAccess`) → RO-2 → ACC-3 (`DESIGNATED_REQUESTS`) | fonctions pures et listes fermées ; non exportées par `src/core/access/index.ts` |
| `src/backend/modules/types.ts` (contrat des modules) | COORD | FIP-a (`managedDocuments`, `guestRelation`), **RO-2 (`meetingOfCall`)**, T1g-n (`meetingsOfGuest`), ACC-2 (`designatedAccessModeFor`) | crochets facultatifs additifs ; journal « Module backend » à chaque intégration |
| `src/backend/modules/recordings/{service,index}.ts` | M repris par COORD ; **zone AUDIO au registre** (l. 261, 307) | **RO-2** (`meetingOfRecordingsCall`, port) | fonction nouvelle et une ligne ; `resolveRecordingSharesAccessTarget` **inchangée** |
| `src/core/contracts/api/meetings.ts` | COORD [H] | ACC-1b, T1g-n | `setDesignatedAccess`, `setDesignatedAccessDefault`, `designatedAccessMode` ; `listGuestViews`, `guestView` |
| `src/core/contracts/api/access.ts` | module `access` | T1g-n, ACC-2, T2a, ACC-3 | `derived`, `myDesignatedItems`, `myItemRights`, `myTypeRights`, demandes d'accès |
| `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts` | K repris par COORD | ACC-9 | lecture à la demande des actions désignées (additif) |
| `src/core/access/catalog.ts` | COORD | **RJ** (une ligne), ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a ; après `ap-T0` | capacité nouvelle précisée et visant un projet : refusée par défaut au compte `partial` ; écriture `meetings.*`, `recordings.*` ou `recordingShares.*` visant un projet : à classer dans `partial-write.ts` |
| `src/core/access/designation.ts` | COORD | **ACC-1a** (coordination) | `designationFieldsOf(method)`, `designatedOn(item, accountName, method)` |
| `src/backend/sync-server/authority.ts` | K repris par COORD | ACC-5, FIP-b, ACC-9 | en série avec `sd-T3a`, `sd-T0r` |
| Migrations | — | ACC-1b (`meetings.0004_designated_access`), ACC-3 (`access_requests`) | tables répliquées (C-13) ; une entrée de `migrations-frozen.test.ts` par intégration |
| Guides : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | COORD (S) | T8 (intégrée), **T8-b** (coordination), **T8-c**, **RJ**, RO-2, FIP-b, ACC-4 | cellule UC-08 complétée, jamais doublée ; un responsable à la fois (C-8) |

### 2.5 Compatibilité avec les postes et les points anciens

- Écrans (T1b, T1g-e, T2b, T2c, T3, ACC-4) : aucun effet de version. T8-c : documentation et essai. RO-1b : aucun appelant.
- **RJ** : décision prise sur la réunion, à l'origine et au point (rejeu avec les contrôles du compte auteur, `modules/types.ts`
  l. 264-271 ; `meeting_proposals` répliquée, `meetings/index.ts` l. 81) ; jamais au rejeu reçu. Un point ancien refuse le rejet d'un compte
  qui n'écrit que la réunion : refus montré, proposition en attente (limite).
- T1a, T1c : lectures ; `reach` inchangé. FRR : réponses filtrées sur le poste qui les sert. FIP-a : décision locale. FIP-b : un point ancien
  garde l'état d'aujourd'hui. **E2** : un point ancien accepte encore les rattachements qu'un poste à jour refuse (limite).
- **RO-2** : décision du noyau dans `check()` et `authorizeServiceWrite`, à l'origine et au point, jamais au rejeu reçu. Un point ancien
  accepte des écritures qu'un poste à jour refuse à l'origine (limite) ; un poste ancien envoie des écritures que le point à jour refuse
  (refus montré, travail gardé selon `sd-T1c`). **Publication et partage** : la réunion d'une extraction ou d'un enregistrement est connue à
  l'origine seulement (tables propres au poste) ; au point, la méthode passe sur ses rôles (`'unverifiable'`, limite, §2.8). Le port
  `meetingOfCall` est facultatif : un module qui ne le fournit pas laisse ses méthodes hors des exceptions (refus).
- ACC-1b, ACC-3 : migrations, tables répliquées (C-13). ACC-5 : un point ancien ne sert pas les copies des personnes désignées. ACC-9 : un
  point ancien ne répond pas à la lecture à la demande.

### 2.6 Sécurité

- **Non-divulgation, essais sur le contenu, canal par canal** (§3.4), indices compris (`itemId`, `resultItemId`, `targetItemId`, `baseRev`,
  `expected`, `stale`) et contenus attendus (un filtre qui retire trop échoue).
- **Existence d'un objet** : `projects.partialView` hors liste : refus au nom neutre ; `access.myItemRights` : `{ known: false }` pour un
  objet absent ou illisible ; E2 : refus commun pour une source inconnue et non accessible ; **RO-2** : le refus de lecture seule ne nomme que
  le projet de la liste du compte (`shownName`, l. 740-741 ; message recalculé l. 805), jamais l'objet ; la publication d'une extraction
  inconnue et le partage d'un enregistrement inconnu sont refusés au même message qu'une extraction ou un enregistrement d'une réunion
  qu'il ne tient pas.
- **Ordre de la liste** : tri par nom puis identifiant (`access/service.ts` l. 963, `core/handlers.ts` l. 39), gardé.
- **Désignation** : nom libre (I-b), lue sur les valeurs enregistrées (I-k). Un compte qui modifie une action peut y écrire un nom (en mode
  automatique, il ouvre l'accès à cette personne : limite dite à l'administrateur, ACC-4). Un compte partiel désigné peut retirer son propre
  nom (Q-DES-W) et perd l'exception à l'appel suivant.
- **Document lié** : un compte qui peut créer un lien (`links.create`) entre une action et un document géré ouvre ce document, dans les
  limites de `DESIGNATED_DOCUMENT_WRITES`, à la personne désignée sur l'action qui peut la modifier (limite dite, ACC-4) ; un compte partiel
  ne crée aucun lien (refusé).
- **Partage** : la réunion de l'enregistrement est lue par un port propre à la lecture seule ; la cible de décision de `stop`, `purge` et
  `preview` reste le projet (garde de RO-2 : un compte qui n'écrit que le type réunion reste refusé) ; le gestionnaire garde l'auteur, la
  portée invoquée et l'autorisation du responsable.
- **Q-VIS (a)** : `myDesignatedItems` rend référence et titre d'une action non lue ; jamais champs, état ni documents.
- **Lectures « invité seulement » et « désigné »** : marque `derived`, couverte par aucun sélecteur.
- **Lecture seule par la méthode de premier niveau** : `callInfo().method` et `depth`, posés par le dispatcher (`api/dispatcher.ts` l. 206,
  l. 235).
- **Charge** : RO-2 n'évalue désignation, document lié et réunion qu'après une décision ordinaire accordée, pour un compte `partial`, et pour
  les seules méthodes des listes qui les prévoient ; un document lié coûte une requête sur `links` et, par action liée, une lecture et une
  décision à blanc [H : à mesurer avec l'essai de charge de T1a].
- **Revue indépendante obligatoire** pour FRR, E2, E2-b, ACC-1a, ACC-1b, FIP-a, FIP-b, T1a, T1c, T1g-n, ACC-2, RO-1, **RO-1b**, **RJ**,
  RO-2, ACC-5, ACC-9, T2a, ACC-3.

### 2.7 Hors ligne, conflits, Windows

Lectures locales sauf ACC-9 (en ligne seulement). RO-2 : décision locale à l'origine, refaite au point. Droits ou objet changés entre
l'affichage et l'enregistrement : le noyau décide à l'écriture. Conflits : inchangés (`rev`). Windows : aucun code propre ; e2e ajoutés à
la recette hébergée.

### 2.8 Limites de la conception (à écrire dans les guides)

Les guides portent la cellule UC-08 (T8) ; T8-b y ajoute Q-RO-IA et Q-DES-W ; **T8-c** les décisions du 20 octobre ; RJ, RO-2, FIP-b et ACC-4
changent l'état de ce qu'elles rendent disponible, sans second texte (C-8).

- **Pas de droits par champ ni de vue réservée à des rôles pour l'instant** [D D-UC08-5, D-UC08-6].
- **Le compte rendu nomme les éléments et leurs titres** (i7), y compris d'éléments que le lecteur ne peut pas ouvrir ; un rédacteur qui ne
  lit pas un élément repris en reçoit, en préparant, le titre et les faits clés actuels [D R1].
- **Lecture seule du lecteur partiel** [D D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL] : imposée par le noyau après RO-2 ; avant, c'est un état
  de l'écran. Les comptes de portée `entire` ou `none` gardent leurs rôles ; un compte qui lit sous une règle « @moi » est compté partiel.
- **Rédacteur partiel** [D Q-RO (b), Q-RO-IA (a), UC08-TRANSCRIRE] : garde les écritures de sa réunion, la transcription comprise, et le
  rejet (depuis la réunion, `meetings.rejectProposal`) ; n'accepte aucune proposition ; fait extraire les actions de la transcription de sa
  réunion et publie ces propositions ; **toute autre demande à l'assistant lui est refusée**, y compris une demande directe avec sa réunion
  comme source ; ses propositions publiées paraissent dans les propositions du projet, sans rattachement à la réunion (`sourceId: null`).
- **Il ne peut pas rejeter les propositions qu'il a publiées depuis l'extraction de sa réunion** (mineur 5) [V : code ; conséquence de
  Q-RO-IA (a), option « sans rattachement à la réunion »] : `meetings.rejectProposal` répond « Cette proposition ne provient pas d’une
  réunion. » (`meetings/service.ts` l. 1088), et `proposals.reject` d'un type autre que réunion est refusé par la règle 8 de RO-1 ; un compte
  qui écrit le projet les rejette.
- **Au point**, la réunion d'une extraction publiée ou d'un enregistrement partagé n'est pas connue (tables propres au poste) : un client
  modifié pourrait y publier des propositions qui ne viennent d'aucune extraction de sa réunion, ou partager un enregistrement d'une réunion
  qu'il ne tient plus ; les propositions restent en attente, soumises à « Créer une proposition », et le partage reste soumis à l'auteur de
  l'enregistrement (vérifié à l'origine), à la portée invoquée et à l'autorisation du responsable (contrôlées au point par la table
  répliquée) [P : limite acceptée].
- **Partage des enregistrements de sa réunion** [D Q-RO-SH (a)] : permis à un rédacteur partiel dont les rôles permettent de partager les
  enregistrements du projet, pour une réunion dont il tient les enregistrements (I-m) ; s'il a perdu ce droit sur la réunion, le partage lui
  est refusé à l'origine. Un rédacteur dont l'écriture ne couvre que les réunions (Rémi) reste refusé. **Arrêter ou supprimer son partage
  depuis un poste qui n'a pas l'enregistrement** reste permis (réunion invérifiable ; le gestionnaire n'accepte que l'auteur du partage) [P].
- **Action désignée d'un compte partiel** [D Q-DES-W (b)] : champs (titre, valeurs, phase) et état selon ses rôles ; ni suppression, ni
  rétablissement, ni création, pas même une proposition sur elle ; une action où il se désigne lui-même par une modification n'était pas
  désignée avant l'appel : refusée (I-k).
- **Documents liés à une action désignée** [D Q-DES-DOC (b)] : s'il peut modifier l'action, champs, état, nouvelle version déposée
  (`importVersion`) ou régénérée (`generate` du document) ; ni archivage ni suppression ; les versions précédentes restent ; pas de nouveau
  document ni de report d'écart dans la fiche du projet. « Enregistrer comme nouvelle version » après une modification dans Word est un
  dépôt [D UC08-RELIRE-DOC]. **Le relevé automatique des fichiers modifiés au retour dans l'application** vise tout le projet : refusé au compte
  partiel (T1b ne le lance pas en vue partielle).
- **Copie d'une personne désignée** [D Q-COPY (a), Q-ACC-W (a)] : l'action ouverte et ses documents liés sont copiés, même cachés par sa règle,
  en lecture seule ; pour modifier, la personne utilise un poste qui détient le projet.
- **Mode « demande »** : décision humaine de l'administrateur ; référence et titre dans « Mon travail » (Q-VIS (a)) ; sur un poste à copie, en
  ligne seulement (ACC-9).
- **Documents produits** [D Q-DOC (a)] : remis à tout invité en lecture seule ; avant FIP-b, absents de la copie d'un invité partiel dont la
  règle les masque.
- **Rattachement à une réunion** (E2) : liens déjà créés gardés ; proposition en attente rattachée avant E2 qui crée encore le lien à son
  acceptation ; entre E2 et E2-b, texte déjà envoyé au fournisseur pour un appel direct non rattachable ; après E2-b, refus avant l'envoi,
  sauf l'aperçu (oracle d'existence limité à un compte qui peut préparer une demande sur le projet).
- **Désignation par nom libre** : deux homonymes sont désignés ensemble ; un nom mal orthographié ne désigne personne.
- **Rejet décidé sur la réunion** [D UC08-RJ-TOUS] : toute personne qui peut modifier une réunion en rejette les propositions, qu'elle lise
  ou non tout le projet ; l'acceptation ne change pas ; un point ancien refuse encore ce rejet à un compte qui n'écrit que la réunion.
- **Test de connexion d'un assistant** [D UC08-TEST-ASSIST] : hors de la lecture seule du projet, selon les rôles dans l'espace.
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel dans l'application assemblée ; `npm run verify` vert
après fusion à blanc ; e2e verts sous Windows hébergé dès que possible. « Prête » (C-17) : §3.3. **Modèle et effort** : table « Modèle et
effort par tâche » de `docs/chantiers/README.md` (l. 9-22) ; une tâche qui touche la sécurité ou l'accès aux données « monte d'un cran (au
moins Opus 5.5, high) » : construction d'une tranche d'accès = **Opus 5.5, xhigh** ; relecture hostile = Opus 5.5, xhigh ; sonde ciblée
d'accès = Opus 5.5, high ; guide décrivant des droits = Opus 5.5, high (au lieu de Sonnet 5.5, medium).

### Tranches intégrées

- **T0** — intégrée (`0489843f`) : `PartialReadNotice` au lieu du `<Spinner />` (`ProjectPage.tsx` l. 204).
- **T1e** — intégrée (`53108180`) : `copiesOfChosenAccount` (`sync/copies.ts` l. 55, 60), `tests/integration/copies-titulaire.test.ts`.
- **T8** — intégrée (`989041f2`) : cellule UC-08 des deux guides, `tests/unit/guide-limites-uc08.test.ts`.

### Tranches à la coordination (construction ou finitions), avec les notes aux constructeurs

- **E2** (rattachement à une réunion, sécurité en lecture) : `src/backend/modules/core/{handlers,proposals}.ts`,
  `tests/integration/acces-rattachement-reunion.test.ts`, `tests/integration/acces-rattachement-deux-postes.test.ts` (registre l. 522-523).
  Spécification : v14 du dépôt (`b1806751`), §3. Aucune note nouvelle.
- **ACC-1a** (désignation, fonctions pures) : `src/core/access/designation.ts`, `tests/unit/acces-designation.test.ts` (l. 524-525).
  Aucune note nouvelle ; Q-DES-DOC ne change pas la désignation.
- **T8-b** (guides de Q-RO-IA et Q-DES-W) : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`
  (l. 531-532). Spécification : v16 (`52339cf8`), §3 « T8-b ». **Note aux constructeurs (mineur 1), texte exact proposé, non appliqué par
  la fiche** :
  - dans la cellule UC-08 des deux guides, remplacer « garde les écritures de sa réunion mais ne peut pas accepter une proposition (Q-RO) :
    conçu, non disponible » par « garde les écritures de sa réunion, ce qui reste permis selon ses rôles (Q-RO) ; rejet d’une proposition de
    sa réunion par un rédacteur dont l’écriture ne couvre que les réunions : conçu, non disponible ; refus de l’acceptation d’une
    proposition (Q-RO) : conçu, non disponible », le reste du texte de T8-b suivant inchangé (« ; il peut faire extraire par l’assistant
    … ») ;
  - dans `guide-limites-uc08.test.ts`, l'attente de la l. 60 devient trois attentes : `/garde les écritures de sa réunion, ce qui reste permis
    selon ses rôles \(Q-RO\)/`, `/rejet d’une proposition de sa réunion par un rédacteur dont l’écriture ne couvre que les réunions : conçu,
    non disponible/`, `/refus de l’acceptation d’une proposition \(Q-RO\) : conçu, non disponible/` ; le cas négatif de T8-b devient
    `expect(ligne).not.toMatch(/(garde les écritures de sa réunion|publier ces propositions|en change l’état selon ses rôles)[^;]*: conçu, non
    disponible/)` ;
  - dans « Pourquoi prête » de T8-b, lire « aucune fonction **nouvelle** annoncée comme disponible : les mentions « ce qui reste permis »
    décrivent des écritures déjà livrées selon les rôles ».
  Essayé [V : `sonde-guides`] : à la tête, ces attentes donnent 20 vérifications fausses ; le texte v16 sans la correction, 8 (dont le cas
  négatif) ; le texte corrigé, 77 sur 77.
- **RO-1** (règle pure de la lecture seule) : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`
  (l. 533-534). Spécification : v16 (`52339cf8`), §3 « RO-1 », résumée ci-dessous pour RO-1b. **Notes aux constructeurs (mineurs 3 et 7),
  texte exact proposé, non appliqué par la fiche** :
  - cas « `proposals.accept` d'une création de type réunion (`targetIsMeeting`) : refus `acceptance` » : remplacer la motivation « échoue si la
    règle 4 passe avant la règle 2 » par « échoue si une acceptation entre dans une liste d'exceptions » ;
  - ajouter au bloc « classement fermé des réunions » : `expect([...ACCEPTANCES].filter((m) => MEETING_WRITES.has(m))).toEqual([])` et
    `expect([...ACCEPTANCES].filter((m) => DESIGNATED_WRITES.has(m))).toEqual([])` (mutation qui les fait échouer : `meetings.acceptProposal`
    ajoutée à `MEETING_WRITES`, que ni les cas ni la cohérence n'attrapent, la règle 2 passant avant la règle 4) ;
  - si un commentaire de `partial-write.ts` ou de l'essai reprend la formule « une méthode absente des listes, y compris une méthode ajoutée
    plus tard au catalogue, est refusée », écrire « une méthode précisée dont la cible vise un projet, absente des listes, est refusée ; une
    méthode sans précision vise l'espace (`catalog.ts` l. 5-7) et reste hors du prédicat ».
  **Résumé de RO-1** (v16) : listes `ACCEPTANCES` (`meetings.acceptProposal`, `proposals.accept`), `DESIGNATED_WRITES` (`items.update`,
  `items.transition`), `MEETING_WRITES` (36, I-o), `MEETING_MODULE_METHODS` (8), `EXTRACTION_SEND`, `CALL_MEETING_METHODS`
  (`recordingShares.publishProposals`), `PUBLICATION_SERVICE_WRITE`, `MEETING_NAMESPACE_REFUSED` (vide), préfixes `assistant` (`providers.`,
  `assistantProposals.`) ; entrée `PartialWriteCall` (`method`, `nature`, `always`, `topLevelMethod`, `nested`, `serviceWrite`,
  `targetIsMeeting`, `designatedAction`, `callMeeting`) ; règles : 1 lecture ou `always` → passe ; 2 `ACCEPTANCES` → refus `acceptance` ;
  3 action désignée et `DESIGNATED_WRITES` → passe ; 4 réunion et `MEETING_WRITES` → passe ; 5 envoi de l'extraction → passe ; 6
  `CALL_MEETING_METHODS` et `callMeeting` ∈ {`writable`, `unverifiable`} → passe ; 7 écriture de service de la publication → passe ; 8 refus
  (`designated`, `assistant` ou `read_only`) ; `partialWriteRefused`, `resolvesToMeeting`, `partialWritePreview` sur les mêmes listes ; essai :
  cas, cohérence à énoncé unique sur `buildRules(API_MODULE_PARAMS)`, classement fermé.

### Tranches d'autres domaines qui retiennent des tranches de cette fiche

- **`sd-T3a`** (K, C-3 ; registre l. 517-521) : `access/service.ts`, `sync-server/authority.ts`, `sync/{contents,service}.ts` ; avant FRR et
  ACC-5.
- **`sd-T2c`** (FORMATS ; l. 513-516) : `documents/{index,one,service}.ts` et ses finitions ; avant FIP-a (`documents/index.ts`).
- **`ap-T0`** (COORD, C-3 ; l. 548-553) : `catalog.ts` (trois lignes du bloc providers), `providers/**`, `migrations-frozen.test.ts`,
  `tests/integration/access-precisions-m.test.ts` ; avant RJ, ACC-1b (`catalog.ts`) et E2-b (`providers/service.ts`).

### Tranches préparées pour la suite des intégrations

#### T8-c : les guides écrivent les décisions du 20 octobre — prête dès l'intégration de T8-b

- **UC.** UC-08 (limites décidées) ; [D] Q-RO-SH (a), Q-DES-DOC (b), UC08-RJ-TOUS, UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-MOI-PARTIEL.
- **Lancement** : T8-b intégrée sur `origin/claude/cool-curie-c6snmd` (mêmes trois fichiers). Aucune question.
- **Fichiers** : `docs/guide/etats.md` (l. 16), `docs/guide/03-methodes-studio.md` (l. 9 et en-tête l. 5), `tests/unit/guide-limites-uc08.test.ts`.
- **Contenu** [P, mots exacts, essayés en sonde] — dans la cellule UC-08 des deux guides, telle que T8-b corrigée l'aura laissée :
  - « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) » devient « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19 ; puis le 2026-10-20 par Q-RO-SH,
    Q-DES-DOC, UC08-RJ-TOUS, UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-MOI-PARTIEL, UC08-RELIRE-DOC, `DECISIONS.md`, 2026-10-20) » ;
  - après « sauf sur les actions où il est désigné (D-UC08-2, Q-PART) », ajouter « ; un compte qui lit sous une règle « @moi » y est compté
    (UC08-MOI-PARTIEL) » ;
  - « rejet d’une proposition de sa réunion par un rédacteur dont l’écriture ne couvre que les réunions : conçu, non disponible » devient
    « rejet d’une proposition d’une réunion par toute personne qui peut modifier cette réunion, même si son écriture ne couvre que les
    réunions (UC08-RJ-TOUS) : conçu, non disponible » ;
  - après « publier ces propositions selon ses rôles, ce qui reste permis (Q-RO-IA) », ajouter « ; il transcrit l’enregistrement de sa réunion
    par le service de transcription de l’espace, selon ses rôles, ce qui reste permis (UC08-TRANSCRIRE) ; s’il a le droit de partager les
    enregistrements du projet, il partage la transcription ou l’audio de sa réunion, demande l’autorisation, arrête le partage et en supprime
    les copies selon ses rôles et l’autorisation du responsable de l’espace, ce qui reste permis (Q-RO-SH) ; le test de connexion d’un
    assistant réglé pour l’espace ne touche aucun projet : il reste permis selon ses rôles dans l’espace (UC08-TEST-ASSIST) » ;
  - après « refus de la supprimer et de créer un élément : conçu, non disponible », ajouter « ; sur un document lié à cette action, s’il a le
    droit de modifier l’action, il en modifie les champs et l’état et en dépose ou régénère une nouvelle version selon ses rôles, ce qui reste
    permis, les versions précédentes restant (Q-DES-DOC) ; « Enregistrer comme nouvelle version » après une modification dans Word compte
    comme un dépôt (UC08-RELIRE-DOC) ; refus de l’archiver et de le supprimer : conçu, non disponible » ;
  - dans la parenthèse de l'accès des personnes désignées, après « sans la supprimer ni créer d’élément, Q-DES-W », ajouter « ; sur un
    document lié à l’action, elle en modifie les champs et l’état et en dépose ou régénère une nouvelle version, sans l’archiver ni le
    supprimer, Q-DES-DOC » ;
  - en-tête de colonne du guide Studio : « des 2026-10-18 et 2026-10-19 » devient « des 2026-10-18, 2026-10-19 et 2026-10-20 ».
- **Essais** : l'attente « précisées le 2026-10-19 par … » de T8-b s'étend à « … ; puis le 2026-10-20 par Q-RO-SH, Q-DES-DOC, UC08-RJ-TOUS,
  UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-MOI-PARTIEL, UC08-RELIRE-DOC, `DECISIONS\.md`, 2026-10-20 » ; l. 82 : « des 2026-10-18, 2026-10-19 et 2026-10-20 » ;
  l'attente du rejet de T8-b est remplacée par `/par toute personne qui peut modifier cette réunion, même si son écriture ne couvre que les
  réunions \(UC08-RJ-TOUS\) : conçu, non disponible/` ; cas nouveaux : `/un compte qui lit sous une règle « @moi » y est compté
  \(UC08-MOI-PARTIEL\)/`, `/transcrit l’enregistrement de sa réunion par le service de transcription de l’espace, selon ses rôles, ce qui reste
  permis \(UC08-TRANSCRIRE\)/`, `/arrête le partage et en supprime les copies selon ses rôles et l’autorisation du responsable de l’espace, ce
  qui reste permis \(Q-RO-SH\)/`, `/il reste permis selon ses rôles dans l’espace \(UC08-TEST-ASSIST\)/`, `/en dépose ou régénère une nouvelle
  version selon ses rôles, ce qui reste permis, les versions précédentes restant \(Q-DES-DOC\)/`, `/« Enregistrer comme nouvelle version » après une modification dans Word compte comme un dépôt \(UC08-RELIRE-DOC\)/`,
  `/refus de l’archiver et de le supprimer : conçu, non disponible/`, `/sans l’archiver ni le supprimer, Q-DES-DOC/` ; **cas négatif étendu** :
  `/(garde les écritures de sa réunion|publier ces propositions|en change l’état selon ses rôles|transcrit l’enregistrement|partage la
  transcription|test de connexion|régénère une nouvelle version selon ses rôles)[^;]*: conçu, non disponible/`.
- **Capables d'échouer** [V : `sonde-guides`] : sur la cellule de T8-b corrigée, 21 vérifications fausses ; avec le texte, 93 sur 93.
  Mutations : retirer une mention fait échouer sa case ; écrire « : conçu, non disponible » dans le segment d'une écriture qui reste permise
  fait échouer le cas négatif.
- **Modèle et effort** : Opus 5.5, high (guide qui décrit des droits) ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (COORD (S)).
  **Estimation** : 0,5 à 1 h.

#### RO-1b : listes fermées du partage et des documents liés — prête dès l'intégration de RO-1

- **UC.** UC-08 (M2), UC-36 ; [D] Q-RO-SH (a), Q-DES-DOC (b). Tranche suivante de RO-1, qui est à la coordination ; même fichier.
- **Lancement** : RO-1 intégrée (`partial-write.ts` et son essai existent sur la coordination). Aucune question (UC08-RELIRE-DOC tranchée).
- **Fichiers** : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`. Aucun autre ; aucun appelant.
- **Contenu** [D pour la source ; P pour la liste] :
  - `MEETING_SHARES` = `recordingShares.publish`, `recordingShares.requestGrant`, `recordingShares.preview`, `recordingShares.stop`,
    `recordingShares.purge` (5) ;
  - `DESIGNATED_DOCUMENT_WRITES` = `items.update`, `items.transition`, `documents.importVersion`, `documents.generate`,
    `documents.syncExternal` (5) [D Q-DES-DOC (b), UC08-RELIRE-DOC] ; exportée pour ACC-2 ;
  - `PartialWriteCall.designatedDocument: boolean` : l'appelant a trouvé que la cible (`objectId` donné) est un document géré lié à une action
    enregistrée où le compte est désigné et qu'il a le droit de modifier (I-f) ; faux sans `objectId` (`documents.generate` sans
    `documentId`, `documents.importFile`) ;
  - `callMeeting` : calculé pour `CALL_MEETING_METHODS` **et** `MEETING_SHARES` ; ignoré pour toute autre méthode ;
  - **règle 3b** (après la règle 3) : `designatedDocument` et `method ∈ DESIGNATED_DOCUMENT_WRITES` → `pass: 'designated_document'` ;
  - **règle 6b** (après la règle 6) : `method ∈ MEETING_SHARES` et `callMeeting` vaut `'writable'` ou `'unverifiable'` → `pass: 'share'` ;
  - **règle 8** : refus `designated_document` si `designatedDocument` (« Sur un document lié à une action où vous êtes désigné·e, votre compte,
    qui ne lit qu'une partie de ce projet, peut en modifier les champs et l'état et en déposer ou régénérer une version, mais ni l'archiver
    ni le supprimer. ») ; sinon comme RO-1 [P : texte] ;
  - `partialWritePreview` : classes `designated_document` (« sur les documents liés à vos actions désignées (modifier, changer l’état,
    déposer ou régénérer une version) ») et `share` (« pour le partage des enregistrements de votre réunion »), sur les mêmes listes [P : textes].
- **Essais** (unitaire ; rouges sur la coordination après RO-1 : listes absentes) :
  - **document lié** : avec `designatedDocument` vrai, `items.update`, `items.transition`, `documents.importVersion`, `documents.generate`,
    `documents.syncExternal` → passent (`designated_document`) ; `documents.setArchived`, `items.delete`, `items.restore`, `documents.applyDivergence`,
    `documents.importFile`, `links.create` → refus `designated_document` ;
    avec `designatedDocument` faux, `documents.importVersion` → refus `read_only` ;
  - **partage** : chaque méthode de `MEETING_SHARES` avec `callMeeting` `writable` ou `unverifiable` → passe (`share`) ; `not_writable` ou
    `null` → refus `read_only` ; `links.create` et `recordingShares.publishProposals` avec `callMeeting` `writable` : inchangés (refus ;
    publication) ; `recordingShares.stopAsManager` (administration de l'espace) → aperçu `null` ;
  - **exclusions explicites** : `documents.setArchived`, `documents.applyDivergence`, `documents.importFile`, `items.delete`, `items.restore`
    ∉ `DESIGNATED_DOCUMENT_WRITES` ; `ACCEPTANCES` disjointe de `MEETING_SHARES` et de `DESIGNATED_DOCUMENT_WRITES` (suite de la note du
    mineur 3) ;
  - **cohérence** : l'énoncé unique de RO-1, avec `designatedDocument` (faux, vrai) ajouté aux combinaisons ; **classement fermé** étendu :
    toute écriture `recordingShares.*` de cible autre que l'espace est dans `CALL_MEETING_METHODS`, `MEETING_SHARES` ou
    `MEETING_NAMESPACE_REFUSED` ;
  - **comptes attendus** [V : `sonde-catalogue`, rejouée à `3672ea36`] : sur 88 capacités, 46 « partielles », 42 « refusées » (RO-1 : 38 et 50).
- **Mutations qui font échouer** : règle 6b sans `MEETING_SHARES` (`callMeeting` ouvre toute méthode) → cas `links.create` et cohérence ;
  `documents.setArchived` dans la liste → exclusion explicite et cas ; règle 3b sans liste → cas `items.delete` d'un document lié ;
  `documents.syncExternal` retirée de la liste → son cas « passe » (UC08-RELIRE-DOC) ; aperçu sans la classe `share` → cohérence (cinq
  capacités) ; `recordingShares.*` nouvelle non classée → classement fermé.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`src/core/access/**`, zone IDENTITE
  au registre, comme RO-1). **Estimation** : 1,5 à 2,5 h.

#### RJ : rejet d'une proposition de réunion décidé sur la réunion (M9) — prête dès l'intégration d'`ap-T0` et de T8-c

- **UC.** UC-08 (M9), UC-29, UC-36 ; [D] Q-RO (b), **UC08-RJ-TOUS** (« toute personne qui peut modifier une réunion peut en rejeter les
  propositions […] ; l'acceptation ne change pas »). Plus aucune attente du propriétaire (mineur 8).
- **Lancement** : `ap-T0` intégrée (`catalog.ts`, « aucune autre tranche dessus », registre l. 545) et T8-c intégrée (guides) ; jamais en même
  temps que `sd-T1c` (`catalog.ts`) : si `sd-T1c` est lancée la première, RJ la suit.
- **Comportement** [V : `t2-RJ` à `c48c2955`, code inchangé] : `catalog.ts` l. 260, `entity()` → `moduleEntity()` (aide l. 81).
  `resolveCallTarget` consulte d'abord le module (`targets.ts` l. 225-229) avec le seul paramètre `id` ; le module des réunions rend la réunion
  de la proposition (`meetings/access.ts` l. 20, 35-41), typée par `fromModule` (l. 245-247). Proposition hors réunion : le module ne la
  connaît pas ; « Cette proposition ne provient pas d’une réunion. » (`meetings/service.ts` l. 1088). **`meetings.acceptProposal` ne change
  pas** (l. 259). Aucun contrat, aucune migration, aucun écran.
- **Fichiers** : `src/core/access/catalog.ts` (une ligne) ; `tests/integration/acces-rejet-reunion.test.ts` (nouveau) ; guides
  (`docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`) : « (UC08-RJ-TOUS) : conçu, non
  disponible » devient « (UC08-RJ-TOUS) : intégré, non vérifié de bout en bout » ; l'attente de T8-c change d'autant et un cas négatif
  `/\(UC08-RJ-TOUS\) : conçu, non disponible/` s'ajoute [V : `sonde-guides`, 4 fausses avant, 95 sur 95 après].
- **Essais** (mode équipe ; comptes de `t2-RJ`, plus **MaxE**, le Max de la question UC08-RJ-TOUS : lit tout le projet, n'écrit que le type
  réunion) :
  - **rouges à la tête** : Rémi (partiel, type réunion), Obj1 (partiel, objet Copil) [V : `t2-RJ`] et MaxE [V : code, non sondé] rejettent une
    proposition de Copil ; motif inscrit au journal de la réunion (`proposal_rejected`) ;
  - **gardes** : Obj2 (autre réunion) et Tia (type action) refusés avant et après ; Max (partiel, groupe `meetings` sur le projet) accepté
    avant et après ; `meetings.acceptProposal` refusé à Rémi, Obj1, Obj2, Tia et MaxE, accepté à Max, avant et après ; proposition hors
    réunion : même `VALIDATION` qu'à la tête ; la même opération de Rémi rejouée au point réel : acceptée, proposition rejetée sur les deux
    postes ; aucun essai existant ne change [V : `t2-suites`, 21 fichiers verts avec la ligne de RJ] ;
  - **mutations** : `acceptProposal` typée aussi (`moduleEntity()`) → garde d'acceptation de Rémi, Obj1, MaxE ; ligne de RJ retirée → cas
    rouges ; résolution par l'historique cassée → garde « hors réunion ».
- **Modèle et effort** : construction Opus 5.5, xhigh (décision d'accès) ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`catalog.ts`,
  une ligne du bloc des réunions ; guides, COORD (S)). **Estimation** : 1,5 à 2 h.

#### E2-b : refus avant l'envoi d'un appel direct avec une réunion source non citable — prête dès l'intégration d'E2 et d'`ap-T0`

- **UC.** UC-08 (M3), UC-40 ; R-21 ; D9 (assistants).
- **Lancement** : E2 et `ap-T0` intégrées. Zone AP (`providers/service.ts`, `AssistantsTab.tsx` : AC-18 de la fiche AP v9) : une tranche à la
  fois avec T0p, T3, T4, T5 des assistants ; E2-b d'abord si elles sont prêtes le même jour (proposé par la fiche AP v9 ; ordre fixé par la
  coordination, O-13).
- **Comportement** [P, v15] : dans `run()` seulement, **avant `prepare`** (l. 709), si `p.sourceItemId` est donné et que l'appel n'est pas
  différé (`recordingGuard.defer`, l. 825), `this.s.proposals.assertCitableSource(p.projectId, p.sourceItemId)` (règle 3 d'E2, même
  message) ; refus `FORBIDDEN` avant tout envoi ; jamais au rejeu reçu. L'aperçu garde les réponses de `prepare` (limite). Indice de l'écran :
  « Les actions validées seront reliées à cette réunion si votre compte peut y créer des propositions ; sinon rien n'est envoyé. » Pour un
  compte partiel, RO-2 refuse `providers.run` direct avant le gestionnaire.
- **Fichiers** : `src/backend/modules/providers/service.ts` (`run()`), `src/renderer/features/providers/AssistantsTab.tsx` (indice, l. 144),
  `tests/integration/acces-rattachement-envoi.test.ts` (nouveau).
- **Essais** (fournisseur simulé qui compte les requêtes) : **rouges** — Direct, source Copil : une requête après E2 seule, aucune après
  E2-b, refus `FORBIDDEN` ; Direct, source inconnue et source d'un autre projet : même code et même message, aucune requête ; **gardes** —
  Direct sans source : requête et propositions ; compte qui écrit Copil, source Copil : rattachées ; Obs, `providers.preview` avec Copil :
  même décision ; extraction en équipe (différée) : brouillons créés ; e2e `providers-meeting-source` rejoué. **Mutations** : contrôle placé
  après `prepare` → la source inconnue rend `NOT_FOUND` ; exception `defer` retirée → garde de l'extraction.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 1,5 à 2,5 h.

#### FRR (`fuites-reunion-reponses`) : réponses de la réunion selon les décisions du 18 octobre — prête dès l'intégration de `sd-T3a`

- **UC.** UC-08 (M1-d), UC-29. Sécurité, COORD.
- **Lancement** : `sd-T3a` intégrée (`access/service.ts`). Moment A : C-3, C-6, C-15.
- **Fichiers** : `src/backend/modules/access/service.ts` (`filterMeetingDetail` l. 1771-1779, `filterMeetingProposal` l. 1782,
  `reduceMeetingProposal` l. 1791-1793 ; lecture par lot des titres de création) ; nouveau `src/backend/modules/access/citations.ts` ; essais
  nouveaux `tests/integration/acces-canaux-reunion.test.ts` (§3.4), `tests/unit/acces-citations.test.ts` ;
  `tests/integration/acces-fuites-preparation-divergences.test.ts` adapté. Aucun contrat, aucune migration.
- **Comportement** : lignes i1 (restreinte), i2, i3, i6 pour `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`, `createProposal` ;
  i5 et i7 inchangées ; la réponse de `proposals.create` n'est pas touchée (E1).
- **Essais** : lignes de la matrice dont « Corrigé par » est FRR, FHL ou vide ; rouges à la tête : B1, B7, C1 ; gardes : les autres, dont B9.
  **Mutations** : titre rendu pour tout objet de `produced[]` → B9 ; titre consigné retiré → A1, B1 ; source du titre autre que `created` → B1.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 6 à 8,5 h.

#### ACC-1b : mode d'accès des personnes désignées — prête dès l'intégration d'`ap-T0`, de RJ et de RO-1b

- **UC.** UC-08 (D-UC08-ACC), UC-36.
- **Lancement** : `ap-T0` et RJ intégrées (`catalog.ts`), `sd-T1c` intégrée si elle a été lancée avant (jamais en même temps) ; RO-1 et RO-1b
  intégrées (`partial-write.ts`). Moment A : C-3 (`catalog.ts`, `meetings/**`, contrat des réunions), C-12, C-13.
- **Fichiers** : `src/core/contracts/api/meetings.ts` ; `src/core/access/catalog.ts` (`setDesignatedAccess` : écriture, `item('meetingId')` ;
  `setDesignatedAccessDefault` : administration, espace) ; `src/core/access/partial-write.ts` (`meetings.setDesignatedAccess` dans
  `MEETING_WRITES`) et son essai (un cas) ; `src/backend/modules/meetings/{service,index,migrations}.ts` ; `tests/unit/migrations-frozen.test.ts`
  (entrée à l'intégration) ; `tests/integration/acces-mode-designe.test.ts` (nouveau).
- **Comportement** [D D-UC08-ACC ; C-12] : modes `request`, `read`, `read_write` ; défaut `request` ; choix par le créateur ou
  l'administrateur, journalisé, à l'origine et au point ; mode applicable à une action : celui de la réunion qui la cite, le plus fermé si
  plusieurs ; aucune décision de lecture ou d'écriture ne change avant ACC-2.
- **Essais** : créateur, administrateur, refus d'un tiers, journal, « le plus fermé », réplication au point réel, rejeu reçu ; Rémi (partiel,
  créateur) choisit le mode de sa réunion. **Mutations** : « le plus ouvert » → cas « le plus fermé » ; tiers accepté → refus ; contrôle refait au
  rejeu reçu → cas du rejeu ; entrée de `MEETING_WRITES` omise → classement fermé de RO-1.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 3,5 à 5,5 h.

#### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions produites, 10A sur le poste détenteur — prête dès l'intégration de FRR et de `sd-T2c`

- **UC.** UC-30, UC-08 (M1-g) ; [D] 10A, Q-14, Q-DOC (a).
- **Lancement** : FRR (`access/service.ts`) et `sd-T2c` (`documents/index.ts`) intégrées ; `types.ts` en série avec `sd-T1d`, CF-R, CF5 au moment A.
- **Règle** [P] : la permission dérivée « invité » couvre la réunion, ses pièces jointes et ses documents produits ; pour une décision ou une
  action produite, elle ne s'applique que si la portée du compte est autre que `partial`.
- **Fichiers** : `src/backend/modules/types.ts` (`guestRelation`, `ManagedDocumentPorts`, `BackendModule.managedDocuments?`) ; nouveau
  `src/backend/modules/documents/managed.ts` ; `documents/index.ts` ; `meetings/guests.ts` ; `access/reach.ts` ; `access/service.ts` ; essais
  `tests/unit/acces-relation-invite.test.ts`, `tests/integration/documents-geres.test.ts` (nouveaux), `acces-canaux-reunion` (B5, B5d), essai
  « invité relié » adapté (C-10). Le port `managedDocuments` sert aussi RO-2 et ACC-2 (documents liés).
- **Essais** : rouges — Bea et Cara (invitées partielles) refusées sur la décision produite ; gardes — Gil et un invité `entire` accordés ;
  égalité du port avec `docContext` sur tous les objets d'un projet d'essai ; B5d (document produit remis). **Mutations** : permission dérivée
  sans regarder la portée (état de la tête) → Bea, Cara ; port qui s'écarte de `docContext` → égalité ; document produit retiré → B5d.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 3,5 à 5 h.

#### RO-2 : lecture seule imposée par le noyau au compte de portée `partial` — prête dès l'intégration de FIP-a, RJ, RO-1b, ACC-1a, E2 et T8-c

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), Q-RO (b), Q-RO-IA (a), Q-RO-SH (a), Q-DES-W (b), Q-DES-DOC (b), UC08-MOI-PARTIEL,
  UC08-TRANSCRIRE, UC08-TEST-ASSIST.
- **Lancement** : FIP-a (série d'`access/service.ts` et de `types.ts` ; port `managedDocuments`), RJ (gardes de rejet), RO-1b (listes), ACC-1a
  (`designatedOn`), E2 (garde de la décision à blanc de Rémi) et T8-c (guides) intégrées. Aucune question. Moment A : C-3 pour `access/**` (zone IDENTITE au registre),
  `recordings/{service,index}.ts` (zone AUDIO, l. 261, 307) et `types.ts` (COORD) ; transmettre à `assistants-projet-admin` l'effet sur
  `providers.ask`, `askPropose`, `assistantProposals.publish` (AC-15).
- **Prédicat** [D Q-PART (a), UC08-MOI-PARTIEL, UC08-TEST-ASSIST] : compte (de l'appel, ou de l'opération de service) dont
  `reachFor(account, projectId)` vaut `'partial'` (`access/service.ts` l. 2309 ; `reach.ts` l. 54-83, lecture sous règle comprise) sur le
  projet de la cible résolue ; mode équipe ; hors rejeu reçu ; **cible d'espace hors prédicat** (`providers.test` compris).
- **Comportement** :
  1. **`check()`** (l. 720-816) : après la décision ordinaire, les permissions dérivées et les fichiers sources, **si la décision est
     accordée** et le prédicat vrai, `partialWriteRefused({ … })` avec :
     - `topLevelMethod`, `nested` : `this.s.callInfo()` ;
     - `targetIsMeeting` : `resolvesToMeeting({ method, target, moduleObjectTypeKey }, t => trait meeting du type dans la méthode du projet)`,
       `moduleObjectTypeKey` calculé pour les seules méthodes de `MEETING_MODULE_METHODS` par `lookupWith(modules).moduleTarget(method,
       params)` (objet du même projet que la cible, sinon `null`) ;
     - `designatedAction` : `target.objectId` donné et `designatedOn(lookup.item(target.objectId), account.name, méthode)` (ACC-1a) ;
     - **`designatedDocument`** : pour les seules méthodes de `DESIGNATED_DOCUMENT_WRITES` et une cible avec `objectId` : l'objet est un
       document géré (port `managedDocuments`, FIP-a) **et** un lien `links` (`from_id` ou `to_id` égal à l'objet ; `core/migrations.ts`
       l. 101-110) le relie à une action enregistrée où `designatedOn(...)` est vrai **et** dont la décision ordinaire `items.update` est
       accordée au compte (`decideFor`, l. 712-715) — après ACC-2, ou la permission dérivée `read_write` ;
     - **`callMeeting`** : pour les seules méthodes de `CALL_MEETING_METHODS` et de `MEETING_SHARES` : réunion de l'appel par le port
       `meetingOfCall` (point 3) ; `'writable'` si cette réunion est du projet de la cible, de type à trait `meeting`, et si la décision
       ordinaire est accordée — `recordings.extractActions` sur la réunion pour `publishProposals` (I-j) ; au moins une de
       `recordings.startCapture`, `recordConsent`, `importAudio` sur la réunion pour `MEETING_SHARES` (I-m) ; `'not_writable'` sinon, ou si
       le port ne trouve rien à l'origine, **sauf** `stop` et `purge` : `'unverifiable'` (enregistrement resté sur un autre poste ; le
       gestionnaire n'accepte que l'auteur du partage, `recordings/shares.ts` l. 752) ; au rejeu au point : `'unverifiable'` ;
     refus : `FORBIDDEN`, message de RO-1 ou RO-1b, nom du projet masqué selon `listsProject` (`shownName`, l. 740-741), trace `recordDenial`
     (l. 807) ;
  2. **`authorizeServiceWrite`** (l. 598-631) : même règle pour le compte de l'opération (`serviceWrite: true`), sauf au rejeu reçu ; elle
     couvre les décisions à blanc des modules (`checkServiceWrite`) : la décision à blanc de « Créer une proposition depuis une réunion » sur
     une réunion (E2) reste accordée par la règle 4 ;
  3. **port `meetingOfCall`** (nouveau, facultatif, `BackendModule`, `src/backend/modules/types.ts`) : `meetingOfCall?(call: { method: string;
     params: unknown }, session: WorkspaceSession): { projectId: string; meetingId: string } | undefined` — « réunion d'un appel, lue par le
     module sur ses propres tables à partir des identifiants que son gestionnaire emploie ; sert la seule lecture seule, jamais la cible d'une
     décision ». Module des enregistrements (`recordings/service.ts`, fonction nouvelle `meetingOfRecordingsCall` ; `recordings/index.ts`, une
     ligne) : `publishProposals` : `extractionId` → `recording_extractions.transcript_id` → `recording_transcripts.meeting_id` (si le
     `projectId` des paramètres est celui de la transcription) ; `publish`, `requestGrant`, `preview` : `recordingId` → `recordings.meeting_id`,
     `project_id` ; `stop`, `purge` : `shareId` → `recording_shares.recording_id` → `recordings` ; jamais le paramètre `meetingId` de
     `requestGrant`. **`resolveRecordingSharesAccessTarget` (l. 1430-1445) reste inchangée** (la v16 y prévoyait une branche `extractionId` :
     remplacée par le port) ;
  4. **aperçu** (`effective`, l. 3176-3226) : pour un projet où le compte est `partial`, chaque capacité d'écriture accordée prend la décision et
     l'explication de `partialWritePreview` ; `ACCESS_NOTICES` (l. 103-112) gagne la ligne de la lecture seule et de ses exceptions.
- **Capacités retirées, liste fermée** (compte `partial`, projet concerné, mode équipe) : toute écriture ou administration précisée dont la
  cible est le projet ou un de ses objets, **sauf** : écritures de ses réunions, transcription et rejet compris ; `recordings.extractActions`
  et son `providers.run` imbriqué ; `publishProposals` d'une extraction de sa réunion et ses écritures de service ; le partage des
  enregistrements de sa réunion (`MEETING_SHARES`) ; `items.update`, `items.transition` d'une action désignée ; `DESIGNATED_DOCUMENT_WRITES`
  d'un document lié. **Retirées en particulier** : toute acceptation ; `providers.run` direct ; `items.delete`, `items.restore` d'une action
  désignée ou d'un document lié ; `documents.setArchived`, `applyDivergence`, `importFile`, `generate` sans document ; `items.create` ;
  `proposals.create` hors élément de type réunion ; `links.*` ; `providers.ask`, `askPropose`, `assistantProposals.publish` ; le relevé des
  documents du projet (`documents.syncExternal({ projectId })`). **Inchangés** : comptes `entire`, `none`, `guest` ; mode individuel ; lectures ;
  méthodes « toujours » ; cibles d'espace (`providers.test`) ; rejeu reçu.
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, `effective`, `ACCESS_NOTICES`) ;
  `src/backend/modules/types.ts` (port `meetingOfCall`) ; `src/backend/modules/recordings/service.ts` (`meetingOfRecordingsCall`),
  `src/backend/modules/recordings/index.ts` (une ligne) ; `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau) ;
  `tests/integration/acces-canaux-reunion.test.ts` (C7b, C8, C10, C10b, G1) ; guides (trois fichiers) : chaque « refus … : conçu, non
  disponible » de la lecture seule et « lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet » passent
  à « intégré, non vérifié de bout en bout » (jusqu'à l'e2e de T2c) ; `partial-write.ts` n'est pas touché (listes de RO-1b).
- **Essais** (`acces-lecture-seule-noyau`, mode équipe ; « rouge » : échoue sur la coordination avant RO-2 ; « garde » : verte avant, échoue
  après une modification fautive ; la mutation qui fait échouer est nommée) :
  - **Tia** (partielle, lit et écrit le type « action ») : `items.update` d'une action non désignée, `items.create` d'une action à son nom,
    `items.update` qui l'ajoute au responsable, `proposals.create` d'une création, `links.create` : refusés (rouges [V : RO1, RO2]) ;
  - **Carla** (« @moi », UC08-MOI-PARTIEL ; désignée sur l'action A1, liée au document géré CDC ; rôle qui écrit les objets et les documents
    du projet) :
    - action : `items.update` (titre, champ, phase) et `items.transition` de A1 acceptés avant et après (garde [V : W2] ; mutation :
      `DESIGNATED_WRITES` retirée de la règle 3) ; `items.delete`, `items.restore` de A1 refusés (rouges) ; `proposals.create` d'une
      modification de A1 refusé ; A1 dont elle retire son nom : modification acceptée, la suivante refusée (garde d'I-k) ;
    - lecture sous règle : `items.update` d'une décision où elle est nommée (`decideur`, sans trait `action`), lue et modifiable selon ses
      rôles : refusé (rouge ; mutation : prédicat limité aux portées de type ou d'objet) ;
    - **document lié** [D Q-DES-DOC (b)] : `items.update`, `items.transition`, `documents.importVersion`, `documents.generate` (avec
      `documentId`) de CDC acceptés avant et après (gardes ; mutation : `importVersion` retirée de la liste) ; `documents.setArchived`,
      `items.delete`, `items.restore` de CDC et `documents.applyDivergence` refusés (rouges ; mutation : `setArchived` dans la liste) ;
      `documents.generate` sans `documentId` et `documents.importFile` refusés (rouges) ; CDC2, document géré non lié à A1 :
      `documents.importVersion` refusé (rouge ; mutation : `designatedDocument` vrai pour tout document géré) ; document lié à une action où
      elle n'est pas désignée : refusé (rouge) ; Carla après retrait de son droit de modifier A1 (toujours désignée) : `importVersion` de CDC
      refusé (rouge ; mutation : condition « droit de modifier l'action » omise) ; objet lié qui n'est pas un document géré : `items.update`
      refusé (garde du port) ; `documents.syncExternal({ documentId: CDC })` (« Enregistrer comme nouvelle version ») accepté avant et après
      (garde, UC08-RELIRE-DOC ; mutation : `syncExternal` retirée de la liste) ; `documents.syncExternal({ projectId })` refusé (rouge) ;
  - **Max** (partiel, lit le type réunion ; groupes `meetings` et `recordings` en écriture sur le projet) : `meetings.acceptProposal`
    (MAXA) refusée (rouge [V : RO2, `t2-RJ`]) ; `proposals.accept` d'une création d'un type réunion refusée (rouge [H : déduit de la cible,
    non sondé]) ; `proposals.reject` et `meetings.rejectProposal` (MAXR) acceptés avant et après (gardes ; mutation : rejet hors de
    `MEETING_WRITES`) ;
  - **partage** [D Q-RO-SH (a)] — **Max**, auteur de l'enregistrement de Copil, partage autorisé par le responsable : `recordingShares.preview`,
    `requestGrant`, `publish`, `stop`, `purge` acceptés avant et après (gardes ; mutations : `MEETING_SHARES` retirée de la règle 6b ;
    `callMeeting` non calculé pour ces méthodes) ; **Max après retrait de ses droits d'enregistrement sur Copil** (il garde « Partager une
    transcription avec l'équipe » sur le projet) : `publish` refusé à l'origine (rouge ; mutation : `'writable'` dès que l'enregistrement est
    trouvé) ; la même opération rejouée au point : acceptée (relevé de la limite) ; `stop` depuis un second poste sans l'enregistrement :
    accepté (garde de `'unverifiable'`) ; enregistrement inconnu : refus au même message qu'un enregistrement d'une réunion qu'il ne tient pas ;
    **Rémi** (partiel, type réunion) : `publish` et `requestGrant` refusés avant et après par la décision ordinaire (garde de « reste
    refusé » et du mineur 2 ; mutation : cible de `publish` typée par le module) ; **résolution ordinaire inchangée** : `stop` d'un partage de
    Max demandé par un compte qui n'écrit que le type réunion : refusé avant et après (garde ; mutation : `resolveRecordingSharesAccessTarget`
    rend la réunion) ;
  - **Rémi et Obj1** : `meetings.rejectProposal` d'une proposition de Copil accepté après RJ et après RO-2 (garde [V : `t2-RJ`]) ;
    `acceptProposal` refusé ; `recordings.transcribe` d'un enregistrement de Copil accepté (garde C8, UC08-TRANSCRIRE) ; `providers.test`
    accepté si ses rôles dans l'espace le permettent (garde, UC08-TEST-ASSIST ; mutation : prédicat appliqué aux cibles d'espace) ;
  - **Rexia** (partielle ; extrait les actions de Copil ; groupe `recordings` sur Copil seulement) : extraction et publication comme à la
    tête (gardes [V : rev11b, rev13]) ; `providers.run` direct sans source, puis avec Copil : refusés, aucune requête (rouges [V : rev11b]) ;
    publication après retrait de l'extraction sur Copil : refusée à l'origine (rouge [V : code]) ; rejouée au point : acceptée (limite) ;
    extraction inconnue : même message ;
  - **résolution ordinaire inchangée** : `publishProposals` avec un `projectId` inconnu : même refus qu'à la tête ;
  - **rejeu reçu** : une écriture de Tia acceptée par le point avant que sa portée devienne `partial` est appliquée sans `receivedFailed`
    (garde) ; même cas pour une écriture de service de publication ;
  - **aperçu** : Tia : `items.update` « partielle » (explication de RO-1), `proposals.accept` « refusée » ; Max : `recordingShares.publish`
    « partielle » (classe `share`) ; Carla : `documents.importVersion` « partielle » (`designated_document`), `documents.setArchived`
    « refusée » ; Basile : inchangé (`toEqual`) ;
  - **gardes de Q-PART (a)** : Basile (`entire`) et Pia (`none`) : `items.update` d'une action et de la réunion, `items.delete`,
    `providers.run` direct, `documents.setArchived` acceptés avant et après ; E2 : décision à blanc de « Créer une proposition depuis une
    réunion » pour Rémi accordée avant et après ; mode individuel inchangé ; refus expliqué, une ligne au Journal.
- **Effet sur `assistants-projet-admin`** (AC-15) : `providers.ask`, `askPropose`, `assistantProposals.publish` refusés au compte `partial`
  (règle 8, classe `assistant`) ; l'assistant Administration (cible d'espace) hors prédicat (I-AP-1 de cette fiche voisine).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh ; sondes de rejeu avant construction (RO1, RO2, rev11b, W2,
  `t2-RJ` à la tête) : Opus 5.5, high. **Estimation** : 8 à 12 h.

### Tranches en file (après les tranches préparées)

- **T1a** — lecture distincte de la vue partielle et aperçu exact (noyau), après RO-2 (`access/service.ts`), E2 (`core/handlers.ts`), ACC-1b
  (`catalog.ts`) ; C-1, C-2. Fichiers : `api/core.ts`, `entities.ts`, `modules/core/handlers.ts`, `modules/core/projects.ts`, `catalog.ts`
  (`projects.partialView`), `access/service.ts` (`check`, `effective`, `filterResult`, `listsProject`, `partialSummary`), nouveau
  `access/partial-read.ts` ; essais nouveaux `acces-vue-partielle`, `acces-apercu-garde`, `acces-sens-inchange` (+ instantané),
  `acces-vue-partielle-charge`, `acces-vue-partielle-sync` ; adaptés `acces-copies`, `acces-resume-projet-partiel`. 6 à 9 h.
- **T1b** — écrans de la vue partielle (après T1a) : `ProjectPage.tsx`, `ProjectsPage.tsx`, `ProjectHistory.tsx`, `my-work/data.ts`,
  `WorkspaceLayout.tsx`, `AllMeetingsPage.tsx`, nouveaux `projects/partial-view.tsx`, `projects/project-list-read.ts` ; bandeau « … Lecture
  seule. », aucun composant d'écriture hors réunion, actions et documents liés désignés ; **l'onglet des documents ne lance pas le relevé
  automatique** (`DocumentsTab.tsx` l. 78-91, écriture de tout le projet refusée par RO-2) ; essais `ux-vue-partielle`, e2e
  `uc08-vue-partielle` (Tia, Carla, Mia, Doc ; aucun `access_denial`). 3,5 à 5,5 h.
- **T1c** — historique du projet dans la vue partielle (après T1b) : `access/service.ts`, `access/partial-read.ts` ; e2e
  `uc08-vue-partielle-historique`. 2 à 3,5 h.
- **T1g-n, T1g-e** — invité sur le poste détenteur (après FIP-a et T1c ; C-5) : `meetings.listGuestViews`, `meetings.guestView` ; fichiers
  `api/meetings.ts`, `api/access.ts`, `types.ts`, `catalog.ts`, `decision.ts`, `reach.ts`, `access/service.ts`, `access/index.ts`,
  `meetings/{service,index,guests}.ts` ; écrans `AllMeetingsPage.tsx`, `GuestCopyPanel.tsx`. 5,5 à 8 h et 1,5 à 2,5 h.
- **ACC-2** — accès des personnes désignées sur le poste détenteur et « Mon travail » (après ACC-1b, T1g-n, E2) : port
  `designatedAccessModeFor` (`types.ts`), `catalog.ts` (`derived: 'designated'`, `access.myDesignatedItems`), `decision.ts`, `reach.ts`
  (`designatedGranted()`), `access/service.ts` (`readsItem`), `access/partial-read.ts`, `access/index.ts`, `api/access.ts`. **Mode `read_write`** :
  `DESIGNATED_WRITES` sur l'action et **`DESIGNATED_DOCUMENT_WRITES` (importée de `partial-write.ts`) sur ses documents liés** [D Q-DES-W (b),
  Q-DES-DOC (b)] ; ni suppression, ni rétablissement, ni archivage, ni création. Essais : H3 (`read_write` : modification, transition, nouvelle
  version du document lié accordées, « Enregistrer comme nouvelle version » compris (UC08-RELIRE-DOC ; mutation : liste d'ACC-2 distincte de
  celle de RO-1b, sans `syncExternal`) ; suppression, archivage, création refusés) ; Zoé (partielle, désignée sur une action que sa règle cache,
  `read_write`) : modification et dépôt de version accordés (dérivés), archivage refusé. 7 à 11 h.
- **ACC-5** — copies des personnes désignées (après ACC-2) : `access/service.ts`, `authority.ts` (`partialCopies`) ;
  `acces-copies-designes`. 5 à 7,5 h.
- **FIP-b** — documents produits remis à l'invité partiel (Q-DOC (a)), au point (après FIP-a, E2, ACC-5) : `authority.ts`
  (`guestProducedFiltered`), guides. 2 à 3,5 h.
- **ACC-9** — « Mon travail » sur un poste à copie, mode « demande » (après ACC-5) : `sync.remoteDesignatedItems` → `GET /v1/designated` ;
  `contracts/api/sync.ts`, `core/sync/protocol.ts`, `sync-server/{server,authority}.ts`, `modules/sync/{service,index}.ts`, `catalog.ts`,
  `my-work/data.ts`. 3 à 5 h.
- **ACC-3** — demande d'accès à l'administrateur (après ACC-2, FIP-b) : `api/access.ts`, `access/{service,index,migrations}.ts`, `catalog.ts`,
  `partial-write.ts` (`DESIGNATED_REQUESTS` = `access.requestItemAccess`, permise quand `designatedAction` est vrai ; classe `designated` de
  l'aperçu). 5,5 à 8 h.
- **T2a, T2b, T2c, T3** — droits annoncés à l'écran (D-UC08-3 (c), D-UC08-6 (A)) : T2a (`access.myItemRights`, `myTypeRights`, par la même
  fonction que `check()` ; Tia : `update: false` hors désignation ; Carla : action désignée `update`, `transition` selon ses rôles,
  `delete: false` ; document lié : `update`, `transition`, version selon ses rôles, `archive: false`, `delete: false`), 3 à 4,5 h ; T2b
  (boutons absents avec note, `ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`), 3 à 5 h ; T2c (e2e : Carla modifie, fait avancer et
  dépose une version ; « Supprimer » et « Archiver » absents avec la note ; cellules des guides à « Vérifié sous Linux »), 1,5 à 2,5 h ; T3
  (onglets déduits des types lisibles), 1,5 à 2,5 h.
- **ACC-4** — écrans de l'accès des personnes désignées (après ACC-3, ACC-5, ACC-9, T2a, T1g-e) : `MeetingView.tsx`, paramètres de l'équipe,
  `PreparationPanel.tsx`, `my-work/MyWorkPage.tsx`, `my-work/data.ts`, `MembersPage.tsx` ; guides (état atteint ; limites du mode automatique
  et du document lié). 5 à 7,5 h.

### Tranches supprimées ou coupées

T4, T5 (droits et projection par champ) : D-UC08-5 (A) ; T6 (vue réservée) : D-UC08-6 (A) ; T7 (préparation limitée) : D-UC08-7 (2) ; RO-c :
Q-PART (a) ; ACC-6 dans ACC-1a, ACC-7 dans ACC-2, ACC-4, ACC-9, ACC-8 dans ACC-5 ; RO-IA, RO-DES (v12) fondues dans RO (v13) ; ACC-1 → ACC-1a,
ACC-1b ; RO (v14) → RO-1, RO-2 (v15), puis RO-1b (v17).

### 3.1 Fichiers par tranche et chevauchements

Contrôle P-8 du 2026-10-20 (§1.6). Colonne « Autres » : tranches d'autres domaines ou à la coordination, et l'ordre retenu.

| Fichier | Tranches de cette fiche (dans l'ordre) | Autres, ordre retenu |
|---|---|---|
| `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | T8 (intégrée), T8-b (coordination), **T8-c**, **RJ**, RO-2, FIP-b, ACC-4 | `sd-T2c` touche un autre guide (`08-documents-modeles.md`) |
| `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | RO-1 (coordination), **RO-1b**, ACC-1b, ACC-3 | aucune |
| `src/core/access/designation.ts`, `tests/unit/acces-designation.test.ts` | ACC-1a (coordination) | — |
| `src/core/access/catalog.ts` | **RJ**, ACC-1b, T1a, T1g-n, ACC-2, ACC-9, ACC-3, T2a | **`ap-T0` avant RJ** ; `sd-T1c` avant ou après RJ, jamais en même temps ; les deux avant ACC-1b |
| `tests/integration/acces-rejet-reunion.test.ts` (nouveau) | RJ | — |
| `providers/service.ts`, `AssistantsTab.tsx` | **E2-b** | **`ap-T0` avant E2-b** ; T0p, T3, T4, T5 des assistants après (E2-b d'abord si prêtes le même jour) |
| `tests/integration/acces-rattachement-envoi.test.ts` (nouveau) | E2-b | — |
| `access/service.ts` | **FRR**, **FIP-a**, **RO-2**, T1a, T1c, T1g-n, ACC-2, ACC-5, FIP-b (si T1g-n), ACC-3, T2a | **`sd-T3a` avant FRR** ; `sd-T4` après ; zone IDENTITE au registre |
| `access/citations.ts` (nouveau), `tests/unit/acces-citations.test.ts` | FRR | — |
| `tests/integration/acces-canaux-reunion.test.ts` | créé par FRR ; étendu par FIP-a, RO-2, T1c, T1g-n, ACC-2, ACC-5, FIP-b | un responsable à la fois (C-8) |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | FRR, FIP-a | — |
| `contracts/api/meetings.ts`, `meetings/{service,index,migrations}.ts` | **ACC-1b**, T1g-n, ACC-2 (`index.ts`) | `sd-T0m` : ordre au moment A |
| `tests/unit/migrations-frozen.test.ts` | ACC-1b, ACC-3 | `ap-T0`, `sd-T1c` : une entrée par intégration |
| `tests/integration/acces-mode-designe.test.ts` (nouveau) | ACC-1b | — |
| `modules/types.ts` | **FIP-a**, **RO-2**, T1g-n, ACC-2 | `sd-T1d`, CF-R, CF5 : ordre au moment A |
| `documents/index.ts`, `documents/managed.ts` (nouveau) | FIP-a | **`sd-T2c` avant FIP-a** |
| `meetings/guests.ts`, `access/reach.ts` | FIP-a, T1g-n, ACC-2 | — |
| `recordings/service.ts`, `recordings/index.ts` | **RO-2** | zone AUDIO au registre (C-3) |
| `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau) | RO-2 | — |
| `access/partial-read.ts` (nouveau) | T1a, T1c, ACC-2 | — |
| `access/index.ts`, `core/access/decision.ts`, `contracts/api/access.ts` | T1g-n, ACC-2, ACC-3 (`index.ts`), T2a (`access.ts`) | — |
| `tests/unit/access.test.ts` | T1g-n, ACC-2, ACC-9, T2a, ACC-3 | `sd-T1c` avant T1g-n |
| `contracts/api/sync.ts`, `core/sync/protocol.ts`, `sync-server/server.ts`, `modules/sync/{service,index}.ts` | ACC-9 | `sd-T3a`, puis `sd-T1c` et ses suites, avant ACC-9 |
| `sync-server/authority.ts` | ACC-5, FIP-b, ACC-9 | `sd-T3a` avant ACC-5 ; `sd-T0r` : ordre au moment A |
| écrans (`ProjectPage.tsx`, `ProjectsPage.tsx`, `my-work/**`, `AllMeetingsPage.tsx`, `DocumentsTab.tsx`…) | T1b, T1g-e, T2b, T2c, T3, ACC-4 | — |

**Disjoints réellement** [V par la table et le §1.6] : T8-c et RO-1b entre elles et avec toute tranche d'un autre domaine ; RJ ne partage
`catalog.ts` qu'avec `ap-T0` et `sd-T1c`, et les guides qu'avec les tranches de cette fiche ; E2-b ne partage ses fichiers qu'avec la zone AP.

### 3.2 Ordre imposé

1. **Moment A de chaque tranche, par la coordination** (P-8 refait, C-3, contrôle automatique, revue indépendante) ; la session UC08 ne
   construit qu'après la relance de la coordination (registre l. 89).
2. **Sécurité d'abord** [D UC08-PERIMETRE] : à disponibilité égale, FRR, E2-b, FIP-a, RO-1b, RJ, RO-2 passent avant les écrans ; T8-c
   (documentation) part dès qu'elle est prête, ne partageant aucun fichier avec elles.
3. **Guides** : T8 (intégrée) → T8-b (coordination) → **T8-c** → **RJ** → RO-2 → FIP-b → ACC-4 ; une à la fois.
4. **`partial-write.ts` et son essai** : RO-1 (coordination) → **RO-1b** → ACC-1b → ACC-3 ;
   jamais deux en même temps.
5. **`catalog.ts`** : `ap-T0` → **RJ** (ou `sd-T1c` → RJ, si `sd-T1c` est lancée la première) → ACC-1b → T1a → T1g-n → ACC-2 → ACC-9 → ACC-3 → T2a.
6. **`access/service.ts`** : `sd-T3a` → **FRR** → **FIP-a** → **RO-2** → T1a → T1c → T1g-n → ACC-2 → ACC-5 → FIP-b (si T1g-n) → ACC-3 → T2a.
   RO-2 passe avant T1a : la lecture seule du noyau précède la vue partielle qui l'annonce (C-16).
7. **`types.ts`** : FIP-a → RO-2 → T1g-n → ACC-2 (avec `sd-T1d`, CF-R, CF5 au moment A).
8. **`providers/service.ts`, `AssistantsTab.tsx`** : `ap-T0` → **E2-b** → T0p, T3, T4, T5 des assistants.
9. **`documents/index.ts`** : `sd-T2c` → FIP-a. **`recordings/**`** : RO-2 seule dans cette fiche. **`meetings/**`** : ACC-1b → T1g-n
   (`sd-T0m` au moment A). **`migrations-frozen.test.ts`** : une entrée par intégration. **`authority.ts`** : `sd-T3a` → ACC-5 → FIP-b → ACC-9.
10. **Écrans**, après leur tranche de noyau : T1b (T1a) ; T1g-e (T1g-n, T1b) ; T2b (T2a, T1b) ; T2c (T2b) ; T3 (T2a, T1b) ; ACC-4 (ACC-3, ACC-5,
    ACC-9, T2a, T1g-e).

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : T8-c (documentation ; ne dit « conçu, non disponible » que pour ce qui ne
l'est pas) ; RO-1b (fonctions pures sans appelant) ; RJ (ouvre le seul rejet décidé, l'acceptation inchangée) ; E2, E2-b (resserrent) ; FRR
(rend des titres décidés, pour l'objet créé par une proposition de création seulement) ; ACC-1b (enregistre un mode sans effet) ; FIP-a
(réduit) ; **RO-2** (réduit les écritures d'un compte `partial`, ne décide jamais sur une donnée libre, garde ce que les décisions gardent,
ne change pas la résolution ordinaire) ; T1a (n'ouvre ni l'historique ni `meetings.*`) ; ACC-2 (ouvre selon un mode choisi par un humain,
défaut `request`, après E2) ; ACC-5, ACC-9 (servent ce qu'ACC-2 ouvre) ; T2a, T2c (après RO-2).

### 3.3 Tranches : état et intégration qui les rend prêtes

Définition (C-17) : **prête** = aucune question ouverte du propriétaire qui la touche, fichiers disjoints de toute autre tranche prête, en
construction ou prise au registre, intégrable seule sans rouvrir un défaut, essais capables d'échouer ; sinon l'ordre imposé est écrit.

- **Intégrées** : T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`) ; extérieure : `fuites-historique-listes` (`e7c7ed4d`).
- **À la coordination** (construction ou finitions) : E2, ACC-1a, T8-b (note du mineur 1), RO-1 (notes des mineurs 3 et 7).
- **D'autres domaines, qui en retiennent** : `sd-T3a`, `sd-T2c`, `ap-T0`.
- **Prêtes dès une intégration sur `origin/claude/cool-curie-c6snmd`** :

  | Intégration attendue | Tranche qui devient prête | Fichiers de la tranche |
  |---|---|---|
  | T8-b | **T8-c** | guides (trois fichiers) |
  | RO-1 | **RO-1b** | `partial-write.ts`, son essai |
  | `ap-T0` et T8-c (et `sd-T1c` si elle est lancée avant) | **RJ** | `catalog.ts` (une ligne), `acces-rejet-reunion.test.ts`, guides |
  | E2 et `ap-T0` | **E2-b** | `providers/service.ts`, `AssistantsTab.tsx`, `acces-rattachement-envoi.test.ts` |
  | `sd-T3a` | **FRR** | `access/service.ts`, `access/citations.ts`, trois essais |
  | `ap-T0`, RJ, RO-1b (et `sd-T1c` si lancée avant) | **ACC-1b** | contrat et module des réunions, `catalog.ts`, `partial-write.ts`, migration, essais |
  | FRR et `sd-T2c` | **FIP-a** | `types.ts`, `documents/{managed,index}.ts`, `meetings/guests.ts`, `reach.ts`, `access/service.ts`, essais |
  | FIP-a, RJ, RO-1b, ACC-1a, E2, T8-c | **RO-2** | `access/service.ts`, `types.ts`, `recordings/{service,index}.ts`, essais, guides |

- **En file** : T1a, T1b, T1c, T1g-n, T1g-e, ACC-2, ACC-5, FIP-b, ACC-9, ACC-3, T2a, T2b, T2c, T3, ACC-4.
- **Bloquée** : aucune. **Question au propriétaire** : aucune.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

- **Fichiers** : `tests/integration/acces-canaux-reunion.test.ts` et `tests/unit/acces-citations.test.ts`, créés par FRR ; chaque ligne est
  ajoutée par la tranche de sa colonne « Corrigé par » ; un responsable à la fois (C-8).
- **Méthode, chaînes, comptes et séquence** : comme en v14 (dépôt `b1806751`, §3.4), Rexia ainsi définie : partielle (lit et écrit le type
  réunion), groupes `providers` et `proposals` en écriture sur le projet, groupe `recordings` en écriture sur Copil seulement. Comptes : Mia,
  Rémi, Max, **MaxE**, Rexia, Bea, Cara, Gil, Noor, Zoé, Yves, Zed, Wil, Carla, Lia, administrateur, mode individuel.

**Matrice attendue** (« Rouge » : sur la coordination, d'après les sondes sur du code inchangé, ou d'après le code ; « garde » : verte, échoue
après une modification fautive). Lignes inchangées depuis la v14 : A1 à A6, B1 à B9, C1 à C6c, C8, C9, D1, E1 à E3, F1, F2, H1 à H10.
Lignes changées :

| Ligne | Compte, canal | Présents exigés | Absents exigés | Rouge à la tête | Corrigé par |
|---|---|---|---|---|---|
| **C7b** | Max : `rejectProposal` (MAXR), `acceptProposal` (MAXA) ; `proposals.accept`, `proposals.reject` d'une création d'un type réunion. **Rémi, Obj1, MaxE** : `rejectProposal` (RRJ) et `acceptProposal` d'une création d'action de Copil | MAXR, RRJ, `proposals.reject` acceptés ; MAXA, `proposals.accept` et les acceptations de Rémi, Obj1, MaxE refusés [D Q-RO (b), UC08-RJ-TOUS] | marqueurs | oui pour MAXA [V], `proposals.accept` [H], RRJ [V pour Rémi et Obj1 ; code pour MaxE] ; MAXR, `proposals.reject` : garde | RRJ : RJ ; MAXA, `proposals.accept` : RO-2 ; gardes de rejet rejouées par RO-2 |
| C8 | Rémi : participants, réunion (`items.update`, `transition`, `delete`, `restore`), `schedule`, `recordings.*` dont `transcribe` | chaque écriture acceptée [D UC08-TRANSCRIRE pour `transcribe`] | marqueurs | garde [V : C2, RO1] | — |
| C10 | Rexia : extraction et publication pour Copil ; `providers.run` direct, sans source puis avec Copil | autant de brouillons et de propositions qu'à la tête ; `providers.run` direct refusé, aucune requête | — | `providers.run` direct : oui [V : rev11b] | RO-2 |
| C10b | Rexia après retrait de son groupe `recordings` sur Copil : publication d'une extraction faite avant ; même opération rejouée au point | origine : refus ; point : acceptée (limite) | — | origine : oui [V : code] | RO-2 |
| G1 | Inventaire (§1.3.1) et cohérence de RO-1, RO-1b | chaque règle et canal classés | règle non classée | — | FRR ; RO-1, RO-1b (unitaire) ; RO-2 (`resolvesToMeeting`, `callMeeting`) |

Le partage des enregistrements et les documents liés sont essayés par RO-2 dans `acces-lecture-seule-noyau` (comptes Max, Rémi, Carla), pas
dans cette matrice, qui ne porte que les canaux de la réunion.

## 4. Décisions

### 4.1 Décisions du 18 octobre et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| D-UC08-7 (1) | titres consignés rendus, champs et état masqués, compte rendu entier | §2.3 ; FRR ; FHL |
| D-UC08-ACC | trois modes, choisis par le créateur ou l'administrateur, pour l'action et ses documents liés | ACC-1a, ACC-1b, ACC-2, ACC-3, ACC-5, ACC-9, ACC-4 |
| D-UC08-7 (2) | R1 : préparation inchangée | §2.8 ; ligne D1 ; T7 supprimée |
| D-UC08-8 | titre visible, élément non ouvrable sauf désignation | §2.3 (i5, i6) |
| D-UC08-2 | lecture seule imposée par le noyau, sauf actions désignées | RO-1, RO-1b, RO-2 ; T1b ; T2c |
| D-UC08-3 | boutons absents avec note | T2a, T2b, T2c |
| D-UC08-5, D-UC08-6 | limites écrites ; vue masquée si aucun type lisible ; `items.update` pris en entier | T8 ; T3 ; T4, T5, T6 supprimées |

### 4.2 Décisions du 19 et du 20 octobre et leur effet

| Décision [D] | Effet sur la conception | Tranches |
|---|---|---|
| Q-RO (b) | écritures de sa réunion gardées (`MEETING_WRITES`), rejet compris ; toute acceptation refusée | RO-1, RJ, RO-2 ; C7b |
| Q-PART (a) | prédicat de RO-2 : `projectReach === 'partial'` ; Basile et Pia gardent leurs rôles | RO-2 |
| Q-DOC (a) | documents produits remis à tout invité, sur les deux postes | FIP-a (B5d), FIP-b |
| Q-COPY (a), Q-ACC-W (a) | ACC-5 copie les actions désignées ouvertes, même cachées ; la copie reste en lecture seule | ACC-5 ; ACC-4 |
| Q-DES (b) | `designationFieldsOf(method)` ; comparaison stricte du nom | ACC-1a |
| Q-VIS (a) | `myDesignatedItems` rend aussi les actions en mode `request` | ACC-2, ACC-4, ACC-9 |
| Q-RO-IA (a) | extraction et son `providers.run` imbriqué gardés ; publication d'une extraction de sa réunion gardée ; `providers.run` direct et toute autre demande refusés | RO-1 (règles 4 à 8), RO-2 ; T8-b ; C10, C10b |
| Q-DES-W (b) | action désignée : `items.update`, `items.transition` ; ni suppression, ni rétablissement, ni création ; `read_write` : la même chose | RO-1, RO-2 ; ACC-2 ; ACC-3 ; T2a, T2c ; T8-b |
| **Q-RO-SH (a)** | `MEETING_SHARES` ; réunion de l'enregistrement par le port `meetingOfCall` ; catalogue inchangé (Rémi refusé par la décision ordinaire) | RO-1b, RO-2 ; T8-c |
| **Q-DES-DOC (b)** | `DESIGNATED_DOCUMENT_WRITES` (champs, état, `importVersion`, `generate` du document) ; ni archivage ni suppression ; condition « droit de modifier l'action » ; même liste pour `read_write` | RO-1b, RO-2, ACC-2, T2a, T2c, ACC-4 ; T8-c |
| **UC08-PERIMETRE** | tout le périmètre, sécurité d'abord (§3.2 point 2) | toutes |
| **UC08-RJ-TOUS** | RJ pour tout compte qui peut modifier la réunion ; MaxE dans les essais | RJ ; C7b ; T8-c |
| **UC08-TEST-ASSIST** | cible d'espace hors prédicat ; garde `providers.test` | RO-2 ; T8-c |
| **UC08-TRANSCRIRE** | `recordings.transcribe` reste dans `MEETING_WRITES` | RO-1 ; C8 ; T8-c |
| **UC08-MOI-PARTIEL** | lecture sous règle dans le prédicat ; cas de Carla | RO-2 ; T8-c |
| **UC08-RELIRE-DOC** | `documents.syncExternal` d'un document lié dans `DESIGNATED_DOCUMENT_WRITES` ; relevé du projet toujours refusé | RO-1b, RO-2, ACC-2 ; T8-c |

### 4.3 Choix de la coordination (moment A), sans le propriétaire

- **C-1** : amender le REP-2200 (point 2 ; lecture seule imposée par le noyau, avec les exceptions de Q-RO, Q-RO-IA, Q-RO-SH, Q-DES-W, Q-DES-DOC ;
  boutons absents ; personnes désignées).
- **C-2** : `projects.list` accordé à tout compte qui détient une lecture (recommandé).
- **C-3** : responsables uniques au registre. Pour les tranches préparées : guides pour **T8-c** et la clause de **RJ** (COORD (S)) ;
  `partial-write.ts` pour **RO-1b** (COORD ; zone IDENTITE au registre) ; `catalog.ts` pour **RJ** et ACC-1b (après `ap-T0`) ;
  `providers/service.ts` et `AssistantsTab.tsx` pour **E2-b** (zone AP : AC-18, O-13) ; `access/**` pour **FRR**, **FIP-a**, **RO-2** (zone
  IDENTITE) ; `recordings/{service,index}.ts` pour **RO-2** (zone AUDIO, `codex/corrections-audio`, branche absente du dépôt) ; `types.ts`,
  `documents/{index,managed}.ts`, `meetings/**` pour FIP-a, RO-2, ACC-1b. **Registre** : remplacer l. 556-557 (« Bloquée : `uc08-RO` … ») et
  la ligne « En file (fiche v16) » (l. 536-537) par l'état du §3.3 ; corriger l. 552 (`tests/integration/access-precisions-m.test.ts`).
- **C-4** : ligne UC-08 de STATUS (§0.5) à l'intégration.
- **C-5** : conception de T1g, (a1) recommandé. **C-6** : inscrire FRR et `fuites-invite-produits` (deux parties).
- **C-8** : essais partagés et guides, un responsable à la fois ; instantané « avant » contrôlé par la revue.
- **C-10** : conflit de l'essai « invité relié » avec 10A. **C-11** : E1 : qualifier ; hors des tranches.
- **C-12** : défaut `request` ; priorité créateur / administrateur ; « le plus fermé » ; défaut d'équipe ; « modifier » = [D Q-DES-W (b),
  Q-DES-DOC (b)].
- **C-13** : tables du mode, du défaut et des demandes répliquées ; défaut d'équipe dans la table du module des réunions (recommandé).
- **C-15** : titre consigné lu dans l'événement `created` (recommandé).
- **C-16** : état intermédiaire avant RO-2 (le noyau accepte selon les rôles) accepté jusqu'à RO-2 ; RO-2 avant T1a (§3.2 point 6).
- **C-17** : définition de « prête » (§3.3). **C-18** : E2, option (i) (registre l. 508).
- **C-19** : constat E3 (§1.10) : qualifier ; hors des tranches, sauf ce que RO-2 borne pour un compte partiel.
- **C-20** (nouveau) : port `meetingOfCall` ajouté au contrat des modules (`types.ts`) par RO-2 : entrée « Module backend » au journal
  `CONTRACTS.md` §8 à l'intégration ; un seul responsable de `types.ts` à la fois (§3.2 point 7).

### 4.4 Questions au propriétaire

**Aucune question ouverte.** La seule question de la v17, née de la traduction de Q-DES-DOC (b) en méthodes, est tranchée :
**UC08-RELIRE-DOC** [D] (`docs/DECISIONS.md` l. 210, 2026-10-20) : « Oui, c'est un dépôt (Recommandé) » : « le bouton enregistre une
nouvelle version ; les précédentes restent ; même résultat qu'un dépôt de version. » Effet : `documents.syncExternal` d'un document lié
entre dans `DESIGNATED_DOCUMENT_WRITES` (RO-1b), donc dans la liste de RO-2 et d'ACC-2. Question telle que posée, gardée pour mémoire :

**UC08-RELIRE-DOC — enregistrer comme nouvelle version un document lié modifié dans Word**

- **Question** : « Zoé est responsable de l'action « Rédiger le cahier des charges », liée au document « CDC » du projet
  « Travaux ». Vous avez décidé qu'elle peut déposer ou régénérer une nouvelle version de ce document, sans l'archiver ni le supprimer. Elle
  ouvre « CDC » depuis Project OS, corrige trois paragraphes dans Word, enregistre, puis revient dans Project OS. Un bandeau dit « Le
  fichier a été modifié hors de l'application » avec un bouton « Enregistrer comme nouvelle version ». Faut-il lui permettre ce bouton ? »
- **Options** :
  - **(a) Oui, c'est un dépôt de version (Recommandé)** : le bouton enregistre la version 4 ; les versions 1 à 3 restent.
  - **(b) Non** : seuls « Importer une version » (choisir un fichier) et « Régénérer » lui sont permis ; pour garder ses corrections, Zoé
    importe le fichier qu'elle a enregistré.
- **Ce qui ne change pas, quelle que soit la réponse** : la vérification automatique de tous les documents du projet au retour dans
  l'application vise tout le projet : elle reste refusée à Zoé ; archiver et supprimer le document restent refusés.
- **Pourquoi (a)** : même résultat qu'un dépôt (une version de plus, rien d'effacé), et c'est la manière habituelle de travailler sur un
  document ouvert depuis l'application.
- **Faits** [V] : le bouton appelle `documents.syncExternal({ documentId })` (`DocumentView.tsx` l. 234-238 ; `catalog.ts` l. 300, cible le
  document) qui enregistre la copie de travail comme nouvelle version (`documents/service.ts` l. 2033-2047 ; contrat l. 637-649) ; « Importer
  une version » est `documents.importVersion` (l. 299). Vaut pour un compte qui ne lit qu'une partie du projet et pour une personne désignée
  en mode « lecture et modification ».

### 4.5 Interprétations : toutes tranchées

I-i, I-j (test), I-l et I-n sont tranchées le 2026-10-20 (UC08-MOI-PARTIEL, UC08-TEST-ASSIST, UC08-TRANSCRIRE, UC08-RJ-TOUS) ; Q-RO-SH et
Q-DES-DOC le sont aussi, et UC08-RELIRE-DOC (« Enregistrer comme nouvelle version » est un dépôt). Restent des traductions [P], restrictives et réversibles, qui n'ouvrent aucune écriture non décidée : I-a, I-c
(`items.restore` avec la suppression), I-f (condition « droit de modifier l'action » ; `generate` sans document = création), I-k, I-m
(« sa réunion » = réunion dont il tient les enregistrements ; arrêt et suppression d'un partage permis quand l'enregistrement est sur un autre
poste, l'auteur du partage étant contrôlé par le gestionnaire), I-o. Aucune interprétation ouvrant ou fermant une écriture n'attend.

**Points ouverts sans question** (techniques ou de coordination) : alignement de l'invité (I-e) ; écrans de la réunion dans la vue
partielle ; E1 (C-11) ; E3 (C-19) ; liens `produced_by` créés avant E2 ; publication et partage au point sans réunion vérifiable (limite
acceptée, §2.8) ; assistant Administration d'un compte partiel (I-AP-1, fiche voisine) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : inventaire fermé (G1), règle par information, essai sur tous les canaux.
- **Exception contournable par un paramètre du client** : RO-1 et RO-1b ne lisent que la cible résolue, la méthode de premier niveau, une
  réponse d'un module sur ses tables à partir des identifiants de son gestionnaire et des décisions du noyau ; jamais `sourceItemId` ni le
  `meetingId` de `requestGrant`.
- **Exception qui change la décision ordinaire** (risque du mineur 2) : la réunion d'un enregistrement passe par un port propre, jamais par
  la cible ; gardes de Rémi (partage refusé) et de « `stop` par un compte qui n'écrit que le type réunion ».
- **Lecture ouverte par un lien posé par un tiers** : E2 avant FIP-b et ACC-2 ; i1 restreint (FRR) ; B9 ; document lié : limite dite (§2.6).
- **Divergence au rejeu reçu** : aucun contrôle ajouté n'est refait au rejeu reçu ; essais à deux postes (E2, RJ, ACC-1b, RO-2).
- **Capacité retirée sans le dire** : RO-2 liste ce qu'elle retire et ce qui est inchangé ; gardes Basile et Pia ; aperçu sur les mêmes listes
  (cohérence à énoncé unique).
- **Exception plus large que la décision** : chaque exception bornée par une liste fermée ; mutations essayées (`t2-RO1` ; RO-1b) ; une méthode
  précisée nouvelle visant un projet est refusée par défaut.
- **Lecture seule qui casse la réunion ou le travail de l'action** : gardes Rémi, Obj1, Max, MaxE, Rexia, Carla (action, document lié).
- **Garde qui ne garde rien** : chaque garde est écrite avec un compte dont une sonde ou le code montre qu'il passe la méthode à la tête.
- **Décision tranchée par la fiche à la place du propriétaire** : « Enregistrer comme nouvelle version » posé et tranché (UC08-RELIRE-DOC) ;
  les guides n'écrivent que le décidé.
- **Guide qui annonce une protection inexistante** (R-51) : cas négatifs de T8-b et T8-c ; RJ et RO-2 changent l'état de ce qu'elles livrent.
- **Filtre qui retire trop** : cases « présents » ; **indices non textuels** : B1, B7. **Protection apparente par un écran** : un e2e ne prouve
  jamais une protection. **Deux postes, deux réponses** : essais d'égalité (E3, H6, H8).
- **Travaux concurrents** : séries du §3.2 ; P-8 avant chaque tranche ; zones IDENTITE et AUDIO du registre sans branche lisible (C-3).
- **Points anciens** (FIP-b, E2, RJ, RO-2, ACC-5, ACC-9) : limites dites (§2.5).

## 6. Estimations [H]

R-52 : « estimations en durée réelle ». Étalonnage gardé : environ une heure par 100 lignes de source, essais et un tour compris ; une
demi-fois de plus par tour supplémentaire.

| Tranche | Contenu | Durée d'agent | Attente avant de pouvoir partir |
|---|---|---|---|
| T0, T1e, T8 | — | intégrées | — |
| E2, ACC-1a, T8-b, RO-1 | — | à la coordination | — |
| **T8-c** | deux cellules, une dizaine de cas d'essai | 0,5 à 1 h | T8-b |
| **RO-1b** | ~60 à 100 lignes pures ; cas, cohérence, classement | 1,5 à 2,5 h | RO-1 |
| **RJ** | une ligne du catalogue ; un essai d'intégration (~220 lignes, rejeu au point réel) ; une clause des guides | 1,5 à 2 h | `ap-T0`, T8-c |
| **E2-b** | ~20 à 40 lignes ; un essai avec fournisseur simulé | 1,5 à 2,5 h | E2, `ap-T0` |
| **FRR** | ~180 à 260 lignes ; ~800 lignes d'essai ; trois tours | 6 à 8,5 h | `sd-T3a` |
| **ACC-1b** | ~200 à 250 lignes ; migration ; contrat ; un essai ; une entrée de `partial-write.ts` | 3,5 à 5,5 h | `ap-T0`, RJ, RO-1b |
| **FIP-a** | ~100 à 170 lignes ; trois essais | 3,5 à 5 h | FRR, `sd-T2c` |
| **RO-2** | ~200 à 280 lignes (branchement, désignation, document lié, port et réunion des enregistrements, aperçu) ; essai d'intégration (~650 lignes) | 8 à 12 h | FIP-a, RJ, RO-1b, ACC-1a, E2, T8-c |
| T1a | ~400 lignes ; cinq essais | 6 à 9 h | RO-2, E2, ACC-1b ; C-1, C-2 |
| T1b | ~340 lignes d'écran | 3,5 à 5,5 h | T1a |
| T1c | ~60 lignes | 2 à 3,5 h | T1b |
| T1g-n, T1g-e | ~420 et ~130 lignes | 5,5 à 8 h ; 1,5 à 2,5 h | T1c, FIP-a ; T1g-n, T1b |
| ACC-2 | ~380 à 480 lignes | 7 à 11 h | T1g-n, ACC-1b, E2 |
| ACC-5 | ~150 à 230 lignes ; point réel | 5 à 7,5 h | ACC-2 |
| FIP-b | ~40 à 80 lignes | 2 à 3,5 h | FIP-a, E2, ACC-5 |
| ACC-9 | ~200 à 300 lignes | 3 à 5 h | ACC-5 |
| ACC-3 | ~320 lignes ; table répliquée | 5,5 à 8 h | ACC-2, FIP-b |
| T2a, T2b, T2c, T3 | ~150, ~300, ~100, ~100 lignes | 3 à 4,5 h ; 3 à 5 h ; 1,5 à 2,5 h ; 1,5 à 2,5 h | ACC-3 ; T2a, T1b ; T2b ; T2a, T1b |
| ACC-4 | ~350 lignes d'écran | 5 à 7,5 h | ACC-3, ACC-5, ACC-9, T2a, T1g-e |

- **Préparées** (T8-c, RO-1b, RJ, E2-b, FRR, ACC-1b, FIP-a, RO-2) : **26 à 39 h**. **En file** (T1a à ACC-4) : **55 à 85,5 h**. Total restant
  hors tranches à la coordination : **81 à 124,5 h** (v16 : 80 à 123,5 h, T8-b et RO-1 comprises ; écart : T8-c et RO-1b ajoutées, RJ et RO-2
  élargies).
- **Chemin critique de RO-2** : `sd-T3a`, puis FRR et FIP-a (9,5 à 13,5 h) ; RJ, RO-1b et T8-c n'y sont pas, leurs attentes (`ap-T0`, RO-1,
  T8-b) étant plus courtes.
- Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes de la v17** : scripts et sorties sous
  `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/` (`sonde-guides.mjs`, `sonde-guides.out`,
  `sonde-catalogue.mjs`, `sonde-catalogue.out`, `p8.out`). Commandes : `git worktree add --detach /dev/shm/uc08v17/tree 33866b7c` ; `node
  sonde-guides.mjs /dev/shm/uc08v17/tree` ; `node sonde-catalogue.mjs /dev/shm/uc08v17/tree` ; `git worktree remove --force
  /dev/shm/uc08v17/tree`. Aucune dépendance ; les guides de l'arbre ne sont écrits que si l'on passe `--ecrire` (non fait).
- **Sondes antérieures** (bloc-notes de la session `d0258111…`, absent de ce conteneur) : `uc08v15t2/` (v16 : `zz-rj.test.ts`,
  `zz-ro1t2.test.ts`) ; `uc08v14/`, `rev-uc08v13/` à `rev-uc08v11/`, `uc08v11/`, `uc08v10/`, `patches17/v9/preuves/`. Commande type de la v16
  (archive de la tête, `node_modules` relié) : `SONDE_OUT=$PWD/out/<sonde>.txt npx vitest run --config vitest.sonde.mts
  tests/integration/<sonde>.test.ts`.
- **À rejouer à la tête avant RO-2** : RO1, RO2, rev11b (Rexia), W2 (Carla), `t2-RJ` ; les cas « déduits du code » (Carla supprime son
  action, Rexia publie après retrait, Rémi refusé sur le partage, MaxE refusé sur le rejet) deviennent des cases des essais de RJ et RO-2.
  Pour reprendre une sonde comme essai du dépôt, sa responsabilité doit d'abord être attribuée (C-3).

## 8. Réponses à la relecture

### Relecture d'architecte de la v16 (2026-10-19, approuvée) : réponses de la v17

Vérifications faites à `33866b7c` (tête réelle) : `git fetch`, P-8 (§1.6) ; `grep -n` et `sed -n` des références nouvelles ; deux sondes
(§1.5) dans un arbre détaché retiré ensuite ; aucun fichier hors de cette fiche modifié.

**Mineur 1 — T8-b n'applique pas sa propre règle à toute la cellule (clause Q-RO sous « conçu, non disponible »).** **Juste.** T8-b est à
la coordination, en finitions : la correction est écrite comme **note aux constructeurs** (§3, « Tranches à la coordination », T8-b), avec
le texte exact de la clause, les trois attentes qui remplacent la l. 60 de l'essai, le cas négatif étendu à la clause et la phrase de
« Pourquoi prête » (« aucune fonction **nouvelle** annoncée comme disponible »). Essayé [V : `sonde-guides`] : 20 vérifications fausses à la
tête, 8 avec le texte v16 non corrigé (dont le cas négatif), 77 sur 77 avec le texte corrigé. Non appliqué par la fiche. T8-c et RJ suivent
la même convention (cas négatif étendu).

**Mineur 2 — L'exemple de Q-RO-SH induit en erreur (Rémi refusé dès aujourd'hui par la décision ordinaire).** **Juste.** La coordination a
corrigé la question avant de la poser (`DECISIONS_A_PRENDRE.md` l. 914-917) et la décision Q-RO-SH (a) porte « dont les rôles permettent de
partager les enregistrements du projet » et « Un compte dont les rôles ne permettent pas ce partage reste refusé ». La v17 en tire : catalogue
inchangé (cible `project()` de `publish` et `requestGrant` gardée) ; Rémi reste refusé, garde de RO-2 ; le bénéficiaire est un compte partiel
dont les rôles couvrent le partage sur le projet (Max des essais) ; la réunion de l'enregistrement est lue par un port propre, pour ne pas
typer la cible de `stop`, `purge`, `preview` (même mécanisme que M9, évité ici). La question est close : l'exemple n'a plus lieu d'être.

**Mineur 3 — Cas d'essai de RO-1 mal motivé ; vérifier la disjonction des listes.** **Juste.** RO-1 est à la coordination : **note aux
constructeurs** (§3, RO-1) avec la nouvelle motivation et les deux assertions de disjonction (`ACCEPTANCES` ∩ `MEETING_WRITES`,
`ACCEPTANCES` ∩ `DESIGNATED_WRITES`) et la mutation qu'elles seules attrapent ; RO-1b étend la disjonction à `MEETING_SHARES` et
`DESIGNATED_DOCUMENT_WRITES` [V : `sonde-catalogue`, intersection vide].

**Mineur 4 — `providers.test` rangé hors du prédicat sous le seul marqueur [P].** **Juste.** Posé par la session, tranché :
**UC08-TEST-ASSIST** (« le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas »), cité au §1.1 ; I-j le marque [D] ;
garde dans RO-2. Pour les autres demandes visant l'espace (assistant Administration), l'interprétation est I-AP-1 de la fiche voisine, qui
s'appuie sur la même raison.

**Mineur 5 — Limite non écrite : le rédacteur partiel ne peut plus rejeter les propositions qu'il publie.** **Juste.** Écrite au §2.8, avec
ses causes (`sourceId: null`, l. 913 ; `meetings/service.ts` l. 1088 ; règle 8) ; conséquence de l'option Q-RO-IA (a) posée (« sans
rattachement à la réunion »), non une question nouvelle.

**Mineur 6 — Inexactitudes du contrôle P-8 (fichiers de `sd-T2c` ; chemin de l'essai d'`ap-T0`).** **Juste.** P-8 refait (§1.6) : le registre
porte désormais les finitions de `sd-T2c` (`08-documents-modeles.md`, `pieces.ts`, `MATRICE.md`, l. 515-516), guide distinct de ceux de UC-08 ;
le chemin de l'essai d'`ap-T0` est `tests/integration/access-precisions-m.test.ts` [V : `ls`] ; le registre l. 552 garde l'erreur : signalée
à la coordination (C-3 ; demande O-14 de la fiche AP).

**Mineur 7 — « refusée par défaut » trop large pour une méthode sans précision.** **Juste** [V : `catalog.ts` l. 5-7]. Corrigé au §1.3.1, au
§2.1 et dans le résumé de RO-1 : « une méthode **précisée** dont la cible vise un projet » ; une méthode sans précision vise l'espace et reste
hors du prédicat ; note aux constructeurs de RO-1 pour les commentaires.

**Mineur 8 — I-n seulement signalée alors que RJ ouvre une écriture.** **Juste.** Posé par la session, tranché : **UC08-RJ-TOUS** (« Oui, pour
tous ») ; I-n est [D] ; RJ n'attend plus rien du propriétaire ; MaxE (lit tout le projet, n'écrit que le type réunion, le Max de la question)
rejoint les cas rouges de RJ.

**Ce que la relecture approuvait et qui est gardé** : citations des décisions ; traductions restrictives (`items.restore` avec la
suppression, proposition sur une action désignée refusée, exception lue sur la méthode de premier niveau) ; RO-1 et T8-b (à la coordination,
avec les notes) ; listes `MEETING_WRITES` (36), `MEETING_MODULE_METHODS` (8) ; ordre RJ après `ap-T0`.

**Ce qui n'est pas fait** [O] : aucun essai du dépôt exécuté (pas de `node_modules`) ; arbres de la coordination non relus (hors conteneur) ;
`proposals.accept` d'une création de type réunion pour Max et le refus de MaxE sur le rejet restent déduits du code ; les comptes de RO-1b
viennent d'une lecture statique du catalogue, pas de l'exécution de `buildRules`.

### Relectures précédentes (versions 6 à 16), en résumé

- **v16** (relecture ci-dessus) : texte complet de l'annexe dans la v16 du dépôt (`52339cf8`).
- **v15, tour 1** (non approuvée : deux majeurs, cinq mineurs) : majeur 1 (la règle 4 de RO-1 ne reconnaissait pas la réunion d'une
  proposition) traité par `resolvesToMeeting` et la tranche RJ ; majeur 2 (aperçu et cohérence contradictoires) traité par les listes fermées
  et l'énoncé unique ; réponses complètes : v16 du dépôt, §8.
- **v14** (approuvée, cinq mineurs) : traités dans E2, ACC-1a (constructions) et E2-b (contrôle avant `prepare`) ; réponses : v15 et v16, §8.
- **v6 à v13** : réponses dans la v14 du dépôt (`b1806751`, §8) ; ce qu'elles disent de RO « bloquée », de T8 « en cours » ou d'E2 et ACC-1a
  « prêtes » est dépassé.

## 9. Livraisons à intégrer

Aucune livraison pour l'instant (v17 : conception seule ; la session construit après la relance de la coordination, registre l. 89). Chaque
tranche construite par la session ajoute une entrée ; la coordination la relit au moment C et la recopie à l'intégration.

| Tranche | Commit (`claude/chantier-uc08-visibilite`) | Fichiers | Ligne proposée pour le journal des contrats (`CONTRACTS.md` §8) | Ligne proposée pour STATUS (UC-08) | Commandes et résultats |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

Gabarit d'une entrée :

```text
Tranche : <nom> (UC : …) — commit <empreinte> sur claude/chantier-uc08-visibilite, base <empreinte de la coordination>
Fichiers : <nouveaux> ; <modifiés>
Journal des contrats : | <date> | <contrat ou « Module backend »> | <changement> | <Additif / comportement> |  (ou « aucun »)
STATUS, ligne UC-08 : <phrase exacte à ajouter ou remplacer, avec l'état de la légende>
Commandes et résultats : npm run check (<résultat>) ; npx vitest run <essais> (<n> réussis, rouges avant : <n>) ;
  npm run verify après fusion à blanc sur la coordination (<n> essais, <n> e2e) ; revue indépendante : <verdict>
Limites et décisions ouvertes : …
```

## Annexe

L'annexe de la relecture de la v17 sera ajoutée après relecture. (Annexe de la v16 : résumée au §8 ; texte complet dans la v16 du dépôt,
`52339cf8`.)
