> **Proposition de conception, version 17 (tour 3), révisée le 2026-10-20** selon la **relecture hostile du tour 2 de la v17** (non
> approuvée : 0 bloquant, 4 majeurs, 9 mineurs ; réponses au §8), les décisions **UC08-DESIGNE-LIT** et **UC08-E1-LIRE** du propriétaire
> (`docs/DECISIONS.md` l. 216, 217), la traduction d'**UC08-REGEN** demandée par la session UC08 pour ce tour, le passage de la coordination **`c08a1ac9`** (C-3,
> C-21, O-20, O-21) et l'état réel des livraisons. Statut : **à relire (tour 3)** — dernier tour de relecture permis. Branche
> `claude/chantier-uc08-visibilite`, base de cette révision **`f959094f`** (fusion de la coordination `c08a1ac9` dans la branche, sur
> `5be81fe9`, E2-b) ; la branche porte en plus `ea735359` et `27d595ae` (brouillons de cette fiche, commités par la session) et, entre
> les deux, **FRR** (`93c63c87`). Intégrées : T0 (`0489843f`),
> T1e (`53108180`), T8 (`989041f2`), **E2** (`c674e4a3`), **ACC-1a** (`ac9058c7`), **RO-1** (`785839a7`), **T8-b** (`f0876a86`) ; d'autres
> domaines : `sd-T3a` (`7129ee55`), `sd-T2c` (`dd69c3ab`), `ap-T0` (`2f9d3406`), **`ap-T17`** (`80250b0c`, par `bdf95890`). **Livrée sur la
> branche, à intégrer** : **E2-b** (`5be81fe9`) et **FRR** (`93c63c87`), relectures approuvées, finitions faites ; §9. **Première
> version : 14 tranches à construire** (§3.3), dont **RO-1s prête maintenant** et **REGEN prête dès l'attribution C-3** (zone SD) ; reports : §3.6. Questions au propriétaire : aucune ouverte (Q-E1, posée à ce tour, a reçu la réponse **UC08-E1-LIRE** : tranche LIRE).
> Les chemins sous `/tmp` et `/dev/shm` désignent des sondes ou des arbres de session, non conservés dans le dépôt.

# Fiche de conception `uc08-visibilite`, version 17 (tour 3) : UC-08, ce que les vues respectent des droits

Révision du tour 2 de la v17 (`094e1efa`, non approuvé), rédigée le 2026-10-20 dans la session UC08. Seul ce fichier est modifié ; aucun
commit ; aucun code. Sondes (§1.5) dans un arbre détaché de `37b7e14a` sous `/dev/shm/uc08v17t3/tree` (`node_modules` relié ; fichiers
d'E2-b repris de `5be81fe9`, et pour `access.test.ts` la version de `f959094f`), retiré ensuite. Chaque fichier:ligne cité pour une
tranche de la première version est relu à `f959094f` (`grep -n`, `sed -n`) ; les références de la section des reports (§3.6) gardent la
tête de leur version (`8adfbe26`, `52339cf8`) et le disent.

**Base de cette révision.**

- **Base réelle : `f959094f`** = fusion de la coordination `c08a1ac9` dans la branche, sur `5be81fe9` (E2-b : `providers/service.ts`,
  `AssistantsTab.tsx`, `acces-rattachement-envoi.test.ts` nouveau, `acces-rattachement-reunion.test.ts` adapté), lui-même sur `37b7e14a`
  (UC08-DESIGNE-LIT, `docs/DECISIONS.md` seul) et `094e1efa` (fiche du tour 2) [V : `git log`, `git show --stat`]. La fusion n'apporte dans
  `src/` et `tests/` que **`ap-T17`** : `src/core/access/catalog.ts` l. 64 (libellé du groupe `providers`, une ligne remplacée, aucun
  décalage) et `tests/unit/access.test.ts` (+145) ; **`src/backend/modules/access/service.ts` n'y change pas** [V : `git diff --stat 5be81fe9
  f959094f -- src tests` ; `git diff 5be81fe9 f959094f -- src/backend/modules/access/service.ts` vide]. `src/` et `tests/` de `37b7e14a` sont
  ceux de `e5a35efb` [V] : les numéros de ligne du tour 2 restent justes, sauf `providers/service.ts` (E2-b : +1 après la l. 25, +14 après
  la l. 818). Hors code, la fusion apporte : `docs/DECISIONS.md` (Q-CF-F, Q-SD-18, Q-SD-19, SEC-1 à SEC-4, Q-AP-ADM inscrites ;
  UC08-PERIMETRE annotée « Remplacée pour la première version par UC08-SIMPLIFIER » ; la section UC08 est désormais aux l. 205-218 :
  UC08-RJ-TOUS l. 209, UC08-REGEN l. 214, UC08-RO-IMPORT l. 215, UC08-DESIGNE-LIT l. 216, **UC08-E1-LIRE l. 217** (réponse à Q-E1,
  inscrite par la session en `07acc3c9`), UC08-SIMPLIFIER l. 218), le registre (C-3, C-21,
  O-20, O-21 de ce tour, table « ordre de passage » l. 557-579), les fiches des autres sessions et `docs/guide/08-documents-modeles.md`
  (l. 82-83, phrase OneNote, hors de la cellule UC-08).
- **Coordination** (`origin/claude/cool-curie-c6snmd`) : **`c08a1ac9`** (passage du 2026-10-20 après les fusions de domaine : SEC
  `4119a10e`, CF `b34502b7`, UC08 `58745fc4`, AP `bdf95890` dont `ap-T17`, SD `128724b4` dont T12b).
- **Livraisons et constructions** : E2-b approuvée (relecture `…/scratchpad/rev-e2b.md` : 0 bloquant, 0 majeur, 4 mineurs), finitions
  (`6c03a99c`), poussée en `5be81fe9` ; FRR : relecture du tour 1 non approuvée (`…/scratchpad/rev-frr.md` : suppression déduite par
  différence, régression d'un lecteur de tout invisible), finitions (`6c8d7f5f`), relecture du tour 2 **approuvée**
  (`…/scratchpad/rev-frr2.md` : 0 bloquant, 0 majeur, 3 mineurs), finition X7 (essai B11), commit **`93c63c87`** sur la branche
  (sur `ea735359`), suivi de `27d595ae` (brouillon de cette fiche, commité par la session). FRR change `access/service.ts` (+101) :
  les numéros de ligne de ce fichier cités ici sont ceux de `f959094f`, avec leur correspondance après FRR au §1.4.

**Légende.** **[V]** vérifié (fichier et ligne à `f959094f`, commande, ou sonde nommée) ; **[D]** décision du propriétaire, citée mot pour
mot ; **[C]** choix de la coordination (réversible, R-42) ; **[H]** hypothèse ou interprétation ; **[P]** proposition de cette conception ;
**[O]** point ouvert.

## 0. Synthèse

1. **Les décisions qui font la première version** [D] : UC08-SIMPLIFIER (l. 218, texte au §1.1) : « Je bouche toutes les fuites
   (sécurité). Un compte qui ne lit qu'une partie d'un projet est en lecture seule, avec une seule exception : modifier les champs et l'état
   de l'action où il est désigné. […] » ; **UC08-DESIGNE-LIT** (l. 216) : « Zoé ne modifie l'action où elle est désignée que si ses droits
   lui permettent aussi de la lire ; sinon l'administrateur lui donne la lecture (par exemple la règle « @moi ») ; aucune fuite. » ;
   **UC08-REGEN** (l. 214) : « celui qui génère le CDC complet doit tout voir » ; **UC08-E1-LIRE** (l. 217) : « même règle que pour Zoé,
   on ne modifie que ce qu'on peut lire ; Wil est refusé tant que ses rôles ne lui donnent pas aussi la lecture ». Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et
   le mode « lecture + modification » de Q-DES-W restent acquises pour la suite.
2. **Première version** [P, traduction] :
   - **fuites bouchées** : E2-b (livrée, `5be81fe9`), FRR (livrée, `93c63c87`), **REGEN** (nouvelle : la génération d'un document n'est permise
     qu'au compte qui lit chaque élément que le modèle reprend, **quel que soit ce compte**), **LIRE** (nouvelle : une écriture sur un
     élément n'est accordée que si sa lecture l'est, pour tout compte ; constat E1), FIP-a, FIP-b, la vue partielle T1a, T1b, T1c,
     l'invité sur le poste détenteur T1g-n, T1g-e ;
   - **lecture seule du compte partiel, une seule exception** : `items.update` et `items.transition` **de l'action visée elle-même, dans le
     projet de la cible, où le compte est désigné et qu'il lit** (B1, UC08-DESIGNE-LIT : la décision ordinaire de lecture sur la cible doit
     être accordée) ; tout le reste lui est refusé, réunions, assistant, partage, documents, import et connecteurs compris (UC08-RO-IMPORT) :
     RO-1s (retrait des exceptions reportées de RO-1, déjà intégrée) puis RO-2 (branchement, prédicat mémorisé par compte, projet et
     opération) ;
   - **rejet d'une proposition de réunion pour les comptes non partiels** (UC08-RJ-TOUS) : RJ, à son rang de la file de `catalog.ts`
     (après `sd-T1c`) ; si elle est intégrée avant RO-2, la fenêtre entre les deux est une limite écrite (§2.8) ;
   - **droits annoncés à l'écran** (D-UC08-3 (c), D-UC08-6 (A)) : T2a, T2b.
3. **Reportées après la première version** (§3.6) : `MEETING_WRITES`, `MEETING_SHARES` et l'extraction pour le compte partiel ;
   `DESIGNATED_DOCUMENT_WRITES` ; RO-1b ; les trois modes (ACC-1b, ACC-2, ACC-3, ACC-4, ACC-5, ACC-9) ; le remplissage partiel du CDC
   (UC08-REGEN, à concevoir) ; T8-c (absorbée par RO-2).
4. **Ce que devient RO-1** (intégrée) : tranche **RO-1s**, qui retire de `partial-write.ts` les exceptions reportées et garde une seule règle
   et un seul aperçu ; elle **garde `EXTRACTION_SEND`**, que E2-b importe désormais (`providers/service.ts` l. 26, 830) [V].
5. **Défauts du tour 2** (§8) : majeur 1 → tranche **REGEN** (prédicat « lit chaque élément repris », tout compte ; M1-h fermée) ; majeur 2
   → sonde refaite avec `authorizeServiceWrite` et rejouée sur toute la suite : **cinq** fichiers d'essais existants rouges (28 cas, plus
   les 6 cas des guides que RO-2 réécrit), plus 6 cas de l'essai de FRR (`acces-canaux-reunion`), un rouge sans le mémo (R5n7), deux dont le refus vient désormais de RO-2, chacun avec son
   responsable et son adaptation (dont la garde Gus d'E2 et `acces-resume-projet-partiel`) ; majeur 3 → prédicat **mémorisé par (compte, projet, opération)**,
   R5n7 rejoué : 92,4 s sans mémo, 3,3 s avec (borne 30 s) ; majeur 4 → exception soumise à la lecture (UC08-DESIGNE-LIT), cas rouge et
   mutation, phrase fausse corrigée, limite E1 écrite ; m1 à m9 traités.
6. **Ordre** (§3.2) : RO-1s et REGEN dès maintenant ; FRR → LIRE → FIP-a → RO-2 sur `access/service.ts` (LIRE à inscrire, C-21) ; RJ dès `sd-T1c` sur `catalog.ts` ;
   puis T1a → T1b → T1c → T1g-n → T1g-e → FIP-b → T2a → T2b, selon la table du registre « Fichiers partagés entre sessions : ordre de
   passage » (l. 557-579), mise à jour par la coordination à ce passage (C-3, C-21, O-21 : §4.3) ; reste à obtenir : l'attribution **C-3**
   de `documents/service.ts` pour REGEN (à SD, ou à COORD pour cette tranche).
7. **Statut proposé pour STATUS** [P] (C-4) : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec manques
   M1-g, M1-h (REGEN), M2, M7, M8 (première version : exception unique), M9 » ; « M1-d fermé par uc08-FRR » et refus avant l'envoi d'un
   appel direct à l'assistant « intégré » à l'intégration de FRR et d'E2-b (§9) ; lecture seule du lecteur partiel sur le poste détenteur « conçu, non disponible (UC08-SIMPLIFIER) »
   jusqu'à RO-2 ; écritures de réunion, assistant, partage, documents liés et modes d'accès des personnes désignées « reportés après la
   première version (UC08-SIMPLIFIER) » ; granularité par champ et vue réservée « non prévues pour l'instant (D-UC08-5, D-UC08-6) » ; copie
   partielle reçue « vérifié (Linux) ». Elle remplace la fin de STATUS l. 55.

## 1. État réel vérifié

### 1.1 Textes applicables, cités mot pour mot

- **UC-08** (`docs/USE_CASES.md` l. 21) : « Une vue publiée utilise les objets configurés et respecte visibilité, lecture et
  modification autorisées. »
- **[D] R-21** (`REP-20260928-0615-R-21.md` l. 10) : « […] Refus par défaut pour un accès non accordé, contrôle effectif côté autorité et
  localement, audit, aperçu des permissions effectives. Ce besoin ne veut pas dire accorder tous les droits à chacun. »
- **[D] R-48, ADR-K11** (`REP-20261005-0900-R-48-choix.md` l. 10-31) : Q-10 « (ii) seulement sa partie, en lecture seule » ; Q-11 « Éléments
  cachés par une règle » → « ne sont pas copiés » ; Q-4 « seulement ce que lit le compte qui synchronise » ; Q-3 « un intitulé neutre » ;
  Q-14 « le compte rendu entier » et « il voit aussi les décisions et actions créées par la réunion dans le projet ». **[D] Q-21 (b)** :
  compte rendu et brouillon « tels quels ». **[D] R-53, sujet 10** : « **A** : règles de masquage appliquées à l'invité » ; « on envoie le
  compte rendu ». **[D] R-14**, **R-51** (« masquer n'est pas une protection, les droits restent contrôlés par le noyau »), **R-52**
  (« estimations en durée réelle »). **[C] REP-20261009-2200-K-U-VUE-PARTIELLE** (lecture partielle ⇔ `projectReach(...) === 'partial'`) ;
  **[C] REP-20261008-1700-K-L3** point 4 (permission dérivée « invité »).
- **[D] Arbitrages du 18 octobre 2026** (`docs/DECISIONS.md` l. 91-146) :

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

  Connexes : **D-SD-8** (l. 111) « A : l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion (par exemple le
  fichier du compte rendu). » ; **I-3** (l. 101) « A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. » ;
  **D9 (assistants)** (l. 143) « A : un objet n'est envoyé à l'IA que si le compte lit cet objet ; un droit de module ne suffit pas. »
- **[D] Arbitrages du 19 octobre 2026** (`docs/DECISIONS.md` l. 148-176) :

  | Code | Décision (mot pour mot) |
  |---|---|
  | Q-RO | « (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet. » |
  | Q-PART | « (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. » |
  | Q-DOC | « (a) : D-SD-8 prime ; l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait. » |
  | Q-COPY | « (a) : une action ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule. » |
  | Q-DES | « (b) : est désignée une personne citée dans tout champ « personne » d'un élément de type action. » |
  | Q-VIS | « (a) : en mode « demande d'accès », la personne désignée voit dans « Mon travail » la référence et le titre de l'action, avec la demande d'accès. » |
  | Q-ACC-W | « (a) : une personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le projet. » |
  | Q-RO-IA | « (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est refusée. » |
  | Q-DES-W | « (b) : sur une action où il est désigné, un compte de portée partielle modifie les champs et change l'état selon ses rôles, mais ne supprime ni ne crée ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne lit pas l'action. » |

- **[D] Arbitrages du 20 octobre 2026** (`docs/DECISIONS.md` l. 179-185 et 209-218) :

  | Code | Décision ou réponse (mot pour mot) |
  |---|---|
  | Q-RO-SH | « (a) : un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies, selon ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace. Un compte dont les rôles ne permettent pas ce partage reste refusé. » |
  | Q-DES-DOC | « (b) : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère une nouvelle version, sans l'archiver ni le supprimer ; les versions précédentes restent. » |
  | UC08-PERIMETRE | « Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule, personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans report après la première version. » Annotée par la coordination (`c08a1ac9`) : « **Remplacée pour la première version par UC08-SIMPLIFIER** […] ; texte d'origine gardé. » |
  | UC08-RJ-TOUS (I-n) | « Oui, pour tous (Recommandé) » : « toute personne qui peut modifier une réunion peut en rejeter les propositions, qu'elle lise tout le projet (Max) ou seulement une partie (Rémi) ; l'acceptation ne change pas. » |
  | UC08-TEST-ASSIST (I-j) | « Oui, il reste permis (Recommandé) » : « le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ; Rémi le garde si ses rôles dans l'espace le permettent. » |
  | UC08-TRANSCRIRE (I-l) | « Oui, il transcrit (Recommandé) » : « transcrire fait partie de « tenir » sa réunion (Q-RO) ; selon ses rôles ; le service de transcription reste celui de l'espace. » |
  | UC08-MOI-PARTIEL (I-i) | « Oui, lecture seule (Recommandé) » : « Carla est en lecture seule, sauf les exceptions déjà décidées (actions où elle est désignée, ses réunions). » |
  | UC08-RELIRE-DOC | « Oui, c'est un dépôt (Recommandé) » : « le bouton enregistre une nouvelle version ; les précédentes restent ; même résultat qu'un dépôt de version. » |
  | UC08-REGEN | Réponse du propriétaire, mot pour mot : « si elle doit généré le CDC faut bien qu'elle puisse voir tous les éléments car sinon il serait incomplet par contre si on demande a une personne de remplir qu'une partie du cdc il faut qu'elle voit que la partie qui la concerne ». Reformulation reposée, réponse mot pour mot : « celui qui génère le CDC complet doit tout voir, et celui qui ne remplit qu'une partie ne voit que sa partie ». « **Revu aussitôt par UC08-SIMPLIFIER** (ci-dessous) : le remplissage partiel est reporté après la première version. » |
  | UC08-RO-IMPORT | Question : « Pour Carla, qu'est-ce qui l'emporte ? » Réponse : « La lecture seule (Recommandé) » : « sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur ; la règle de SEC-3 reste vraie pour les autres comptes (à transmettre aux sessions SEC et CF par la coordination). » |
  | **UC08-DESIGNE-LIT** (l. 216) | Question : « Zoé est désignée responsable de l'action « Commander les matériaux », mais ses droits ne lui permettent pas d'ouvrir cette action (elle ne lit que les réunions). Aujourd'hui, si elle modifie l'état de l'action, le logiciel lui renvoie l'action entière, description comprise : elle lit ce qu'elle ne devrait pas lire. Que faire en première version ? » Réponse : « Il faut pouvoir la lire (Recommandé) » : « Zoé ne modifie l'action où elle est désignée que si ses droits lui permettent aussi de la lire ; sinon l'administrateur lui donne la lecture (par exemple la règle « @moi ») ; aucune fuite. » |
  | **UC08-E1-LIRE** (Q-E1, l. 217) | Question : « Wil a le droit de modifier les actions du projet « Travaux », mais pas de les lire (c'est réglable dans les rôles). Quand il change le titre d'une action, le logiciel lui renvoie l'action entière, description comprise : il lit ce qu'il ne devrait pas lire. Que faire en première version ? » Réponse : « Lire pour modifier (Recommandé) » : « même règle que pour Zoé, on ne modifie que ce qu'on peut lire ; Wil est refusé tant que ses rôles ne lui donnent pas aussi la lecture ; aucune fuite, une petite tranche de plus. » |
  | UC08-SIMPLIFIER | Question : « Pour la gestion des droits, quelle ambition pour la première version ? » Réponse : « Simplifier (Recommandé) » — option décrite : « Je bouche toutes les fuites (sécurité). Un compte qui ne lit qu'une partie d'un projet est en lecture seule, avec une seule exception : modifier les champs et l'état de l'action où il est désigné. Je reporte après la première version : les écritures de réunion de Rémi, le partage d'enregistrements, les documents liés, les trois modes de désignation et le remplissage partiel du CDC. Environ la moitié des tranches en moins. » « Change, pour la première version, UC08-PERIMETRE (« tout garder ») ; les décisions Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et le mode « lecture + modification » de Q-DES-W restent acquises pour la suite, non construites en première version (à relire par la coordination). » |

- **[D] Q-AP-ADM** (inscrite par AP, `e9aec0ef`, intégrée sur la coordination : `docs/DECISIONS.md` de `128724b4` l. 231) : « Réponse du propriétaire, mot pour mot : « Autoriser » — option
  retenue : « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent,
  puisqu'il ne lit aucune donnée du projet Voirie. » »
- **[D] SEC-1, SEC-3, SEC-4** (inscrites par SEC, `7fb14b69`, `9f7530fb`, `1ec4b11c` ; `docs/DECISIONS.md` de la coordination `128724b4`
  l. 222, 224, 225) : SEC-3 « Pas de création par import (Recommandé) » (« pour un compte partiel, l'import ne fait que mettre à jour les
  objets qu'il voit ») ; SEC-4 « Même règle (Recommandé) » (option : « pour ce compte, l'import d'un dossier ne fait que rattacher les
  fichiers aux documents qu'il voit »). UC08-RO-IMPORT tranche ce qui l'emporte pour un compte partiel sur un projet où il est partiel.

### 1.2 Ce que les textes disent pour la première version, et les traductions

**Règle de la première version** [D UC08-SIMPLIFIER, UC08-DESIGNE-LIT, D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL, UC08-RO-IMPORT] :

- Un compte de portée partielle au sens du code (`projectReach(...) === 'partial'`, `reach.ts` l. 54-83, lecture sous règle « @moi »
  comprise, l. 67-76) est en lecture seule sur ce projet, sur tout poste. Une seule exception : **modifier les champs et l'état de l'action
  où il est désigné, s'il peut la lire** (UC08-DESIGNE-LIT : « Zoé ne modifie l'action où elle est désignée que si ses droits lui
  permettent aussi de la lire »).
- Traduction [P] (I-c, I-k, B1, UC08-DESIGNE-LIT) : `items.update` et `items.transition` (`catalog.ts` l. 185, 187), **sur l'action visée
  elle-même** (`target.objectId`), **élément enregistré du projet de la cible** (`lookup.item(objectId).projectId === target.projectId`),
  dont le type porte le trait `action` et où le nom du compte figure dans un champ `person` (`designatedOn`, ACC-1a,
  `src/core/access/designation.ts` l. 44-59, méthode **de ce projet**), **et dont la lecture est accordée par la décision ordinaire** :
  `decide` de « Lire un objet » (`items.get`, `catalog.ts` l. 183, même cible `item()` que `items.update`) sur cette cible, pour ce compte —
  ni permission dérivée (invité, copie), ni désignation n'en tiennent lieu. Jamais une action d'un autre projet, jamais un élément relié à
  une action (lien `links`, genre `depends_on` entre projets compris, `CROSS_PROJECT_LINK_KINDS`, `entities.ts` l. 487), jamais les valeurs
  de l'appel (I-k).
- « selon ses rôles » (Q-DES-W) : la lecture seule ne fait que ne pas refuser ; la décision ordinaire décide.
- Tout le reste est refusé au compte partiel sur ce projet, en particulier : les écritures de ses réunions et le rejet de leurs
  propositions (Q-RO, reporté), « Préparer le compte rendu » compris (R1 reportée pour lui, §2.8), la transcription (UC08-TRANSCRIRE,
  reportée avec Q-RO), l'extraction et la publication (Q-RO-IA, reportées), le partage des enregistrements (Q-RO-SH, reporté), toute
  écriture d'un document, dépôt, génération et « Enregistrer comme nouvelle version » compris (Q-DES-DOC, UC08-RELIRE-DOC, reportés),
  l'import et les connecteurs (UC08-RO-IMPORT), toute acceptation, suppression, rétablissement et création, `links.*`, `providers.run` et
  `providers.ask` sur le projet.
- **Hors du prédicat** (cible d'espace, aucune donnée du projet) : `providers.test` [D UC08-TEST-ASSIST] ; l'assistant Administration,
  `providers.ask` et `providers.askPreview` sans `projectId` (cible d'espace : `project()` sans paramètre, `targets.ts` l. 138-142) [D
  Q-AP-ADM]. Toute autre cible d'espace est hors du prédicat **par construction** (le prédicat porte sur le projet de la cible) [P, règle de
  conception, non attribuée à une décision] ; les effets dans un projet d'une écriture de cible d'espace (`extensions.run`, `backup.restore`…)
  passent par `authorizeServiceWrite`, où RO-2 pose la même règle (point 2 de RO-2).
- **Comptes non partiels** (portée `entire` ou `none`, invités) : rôles inchangés (Q-PART (a)) ; **le rejet d'une proposition d'une
  réunion est décidé sur la réunion** [D UC08-RJ-TOUS] : tranche RJ ; pour un compte partiel, ce rejet est une écriture de sa réunion,
  reportée (refusée par RO-2 ; fenêtre si RJ précède RO-2, §2.8).
- **Désignation par mode** (D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W, `read_write` de Q-DES-W) : reportée. **En première version, la désignation
  n'ouvre rien à qui ne lit pas l'action** : un compte partiel désigné sur une action qu'il ne lit pas ne la modifie pas (refus de lecture
  seule, rien n'est rendu) [D UC08-DESIGNE-LIT] ; un compte **non partiel** dont les rôles écrivent une action sans la lire la modifiait
  selon ses rôles et recevait en réponse l'élément entier (constat E1, §1.8) : **UC08-E1-LIRE** l'interdit à tout compte (tranche LIRE ; même
  prédicat que la condition (d) de RO-2). (Le tour 2 écrivait « n'en reçoit rien de plus » : c'était faux pour le compte partiel qui écrit
  les actions, relecture du tour 2, majeur 4 [V : sonde `designe-non-lecteur`] ; c'est vrai après RO-2 avec UC08-DESIGNE-LIT [V : sonde
  `designe-Remi`, §1.5].)

**Génération d'un document** [D UC08-REGEN ; tranche REGEN] : « celui qui génère le CDC complet doit tout voir ». Traduction [P, consigne de
la session UC08 au tour 3] : `documents.generate` — régénération d'un document existant (`documentId`) comme création d'un document rempli
depuis un modèle — n'est permise qu'au compte qui **lit chaque élément que le modèle reprend** (fiche du projet, document, tous les
éléments des types listés, éléments désignés par un champ « référence » lu ; à défaut d'un calcul sûr de ces éléments, tous les éléments du
projet) ; le prédicat est « lit chaque élément », **jamais « portée `entire` »** ; il vaut **pour tout compte** en mode équipe. Aujourd'hui,
`generate` (`documents/service.ts` l. 1682) remplit la version avec **tous** les objets du projet (`dataContext`, l. 1400-1409, appelé
l. 1737) sans décision de lecture : un compte de portée `entire` qui ne lit qu'un type (« Lire un projet » et les notes) régénère et
reçoit le contenu des actions qu'il ne lit pas [V : sonde `regen-entire` de la relecture du tour 2, rejouée `regen-Zed`, §1.5], un compte
de portée `none` qui écrit les documents aussi (ancienne limite M1-h, `regen-Wno`). L'aperçu d'un modèle avec les données d'un projet est
déjà refusé à qui ne lit pas tout l'espace (`access/service.ts` l. 1227-1239) : REGEN ne le change pas (§3, REGEN).

**Ce qui reste décidé et construit en première version** [D] : un compte ne reçoit que ce qu'il lit (UC-08, R-21) ; sur son poste, une
personne à accès partiel reçoit sa partie en lecture seule (Q-10 (ii)) ; un lecteur des réunions voit le compte rendu entier et le titre des
éléments de la réunion (D-UC08-7 (1), D-UC08-8) ; un invité reçoit le compte rendu, les décisions et actions créées selon sa règle (10A),
et les documents produits même masqués (D-SD-8, Q-DOC (a)) ; boutons absents avec note (D-UC08-3 (c)) ; vue masquée si aucun type lisible
(D-UC08-6 (A)).

**Interprétations gardées** [P] : I-a (« titre » = texte consigné par la réunion, événement `created`, `core/items.ts` l. 234-241) ; I-b
(désignée, Q-DES (b), nom libre, égalité stricte) ; I-k (valeurs enregistrées) ; I-e (invité : intitulé neutre, [O]) ; I-g (document
produit = document géré au critère de `docContext`, `documents/service.ts` l. 1422, lu par le port `managedDocuments`, FIP-a). Les autres
(I-c à I-o du tour 1 : réunions, assistant, partage, documents liés, modes) passent au §3.6.

### 1.3 Exigences et état

| N° | Exigence | Source | État à `f959094f` |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08, R-21 [D] | **Non tenu** : M1-a, b, c, e, f fermés ; M1-d : **fermé par FRR** (livrée, `93c63c87`, à intégrer) ; M1-g : FIP-a, FIP-b ; **M1-h** (génération par un compte qui ne lit pas tout ce que le modèle reprend, portée `entire` ou `none`) : **REGEN** ; **E1** (réponse d'une écriture sur un élément non lu, tout compte) : **LIRE** (UC08-E1-LIRE) ; E2 intégrée (`c674e4a3`) ; E2-b livrée (`5be81fe9`) |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle ; il y est en lecture seule, sauf l'action où il est désigné et qu'il lit | D-UC08-2, Q-PART, UC08-MOI-PARTIEL, UC08-SIMPLIFIER, UC08-DESIGNE-LIT, UC08-RO-IMPORT [D] | Poste à copie : tenu. Poste détenteur : message (T0), vue partielle non construite (T1a, T1b). Lecture seule du noyau : règle pure intégrée (RO-1, listes plus larges), à réduire (RO-1s) et à brancher (RO-2) |
| M3 | Une modification non autorisée est refusée, expliquée, tracée | UC-08, UC-36, R-21 | Tenu, sauf l'envoi avant refus d'un appel direct : **fermé par E2-b** (livrée, à intégrer) ; refus « à blanc » non tracés (E2-b, REGEN : limite, §2.8) |
| M4 | Boutons absents avec note | D-UC08-3 (c) [D] | Non tenu : T2a, T2b |
| M5 | Champ calculé non modifiable | UC-08, UC-11 | Tenu [V] |
| M6 | Droits par champ ou par vue | lecture (ii) d'UC-08 | Écarté pour l'instant (D-UC08-5, D-UC08-6) : limites écrites (T8) |
| M7 | Un invité voit la réunion où il est invité | R-48, 10A, D-SD-8 [D] | Son poste : tenu ; documents produits masqués : FIP-b. Poste détenteur : T1g-n, T1g-e |
| M8 | Une personne désignée… | D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W, Q-DES-W, UC08-DESIGNE-LIT [D] | **Première version** : seule l'exception de la lecture seule (RO-2), pour une action que le compte lit. Modes : reportés (§3.6) |
| M9 | Toute personne qui peut modifier une réunion en rejette les propositions | Q-RO (b), UC08-RJ-TOUS [D] | Non tenu pour un compte dont l'écriture ne couvre que les réunions : `meetings.rejectProposal` (`entity()`, `catalog.ts` l. 260) résolu sans type (`targets.ts` l. 149-157), refusé (`decision.ts` l. 58-59) [V : `t2-RJ`]. Première version : comptes non partiels (RJ) ; compte partiel : reporté (RO-2) |

**M1-d, information par information** (FRR, livrée ; spécification du tour 1, avec les écarts actés au §3, FRR) [V : C1, C2 à `dfacd919` ;
`filterMeetingDetail`, `access/service.ts` l. 1792] : d1 état actuel d'un élément créé (retiré en entier, à rendre pour l'objet créé par une
proposition de création seulement, i1) ; d2 titre d'un élément voisin d'une alerte (retiré) ; d3 champs proposés d'une proposition acceptée
(à retirer, i2) ; d4 valeurs actuelles d'un élément visé (à retirer, i6) ; d5 titre d'un élément repris à l'ordre du jour (conforme,
D-UC08-8) ; d6 compte rendu (conforme, i7) ; d7 indices `stale`, `baseRev`, `expected` (à neutraliser, i6). La fuite nouvelle relevée au
tour 1 de la relecture de FRR (suppression déduite par la différence entre `produced[]` et `resultItem`) est fermée par une règle unique
(`reducedCreations`, `access/citations.ts`) [V : relecture du tour 2, sonde P1 élargie].

**M1-g** [V : C1] : sur le poste détenteur, Cara (« @moi ») et Bea (type « action »), invitées, lisent par `items.get` la décision créée par
la réunion ; `guestsOf` (`meetings/guests.ts` l. 25-43) nomme les invités pour tout objet lié par `produced_by` ; `guestReadGranted`
(`reach.ts` l. 135-146) accorde sans regarder la portée ; au point, `guestProducedFiltered` (`authority.ts` l. 1843) filtre les documents
produits aussi (FIP-b).

#### 1.3.1 Inventaire de la première version, pour un compte de portée `partial` sur le projet de la cible

| Méthodes | Avant RO-2 | Après RO-2 (première version) | Décision |
|---|---|---|---|
| `items.update`, `items.transition` de **l'action visée où il est désigné et qu'il lit** (décision ordinaire `items.get` accordée), même projet | selon les rôles | **gardées selon ses rôles** | UC08-SIMPLIFIER, Q-DES-W, UC08-DESIGNE-LIT |
| les mêmes sur une action désignée **qu'il ne lit pas** | selon les rôles (élément entier rendu, [V : `designe-Remi`]) | **refusées** (rien n'est rendu) | **UC08-DESIGNE-LIT** |
| les mêmes sur une action non désignée, sur une action d'un autre projet, sur un élément relié à son action | selon les rôles | **refusées** | UC08-SIMPLIFIER ; B1 |
| `items.delete`, `items.restore`, `items.create`, `proposals.create` (sur son action comme ailleurs) | selon les rôles | **refusées** (sur son action désignée et lue : texte `designated` de RO-1s) | Q-DES-W, D-UC08-2 |
| écritures `meetings.*` (`schedule`, `updateNotes`, `generateMinutes`, ordre du jour, participants, pièces jointes, propositions, compte rendu), `items.*` d'une réunion, `meetings.rejectProposal`, `proposals.reject` | selon les rôles (Rémi : sauf le rejet, M9, jusqu'à RJ) | **refusées** | Q-RO (b) et R1 reportés pour lui (UC08-SIMPLIFIER) |
| `meetings.acceptProposal`, `proposals.accept` | selon les rôles | **refusées** | Q-RO (b), D-UC08-2 |
| `recordings.*` d'écriture (capture, accord, import audio, transcription, extraction) et `providers.run` imbriqué | selon les rôles | **refusées** | Q-RO, UC08-TRANSCRIRE, Q-RO-IA reportés |
| `recordingShares.publishProposals`, `publish`, `requestGrant`, `preview`, `stop`, `purge` | selon les rôles | **refusées** | Q-RO-IA, Q-RO-SH reportés |
| `documents.generate`, `importVersion`, `syncExternal`, `setArchived`, `applyDivergence`, `importFile` | selon les rôles (`generate` : sans décision de lecture, M1-h) | **refusées** (`generate` : aussi réservée, pour tout compte, au lecteur de chaque élément repris — REGEN) | Q-DES-DOC, UC08-RELIRE-DOC reportés ; UC08-REGEN |
| `imports.execute` (`catalog.ts` l. 344), `connectors.run` (l. 395), `connectors.apply` (l. 386) | selon les rôles | **refusées** | **UC08-RO-IMPORT** |
| `providers.run` direct, `providers.ask` sur le projet, `links.create`, `links.delete`, toute administration précisée visant le projet | selon les rôles | **refusées** | Q-RO-IA, D-UC08-2 |
| écritures de service d'un compte partiel dans ce projet (opérations import, connecteur, extension, assistant…), décisions à blanc comprises (`checkServiceWrite`) | selon les rôles | **refusées** (point 2 de RO-2) | D-UC08-2, UC08-RO-IMPORT |
| `providers.test` ; `providers.ask` / `askPreview` sans projet (assistant Administration) | selon les rôles dans l'espace | **inchangées** (hors prédicat) | UC08-TEST-ASSIST ; Q-AP-ADM |
| lectures, méthodes « toujours permises » | — | inchangées | — |

### 1.4 Code existant (fichier:ligne à `f959094f`)

- **Accès** (`src/backend/modules/access/service.ts`, 3 264 lignes au compte de `wc -l`, la dernière vide : code jusqu'à la l. 3263) :
  `ACCESS_RULES` l. 97 ; `ACCESS_NOTICES` l. 103 ; `MASKED_PROJECT` l. 118 ; `lookup` l. 433 ; `lookupWith` l. 467 ; `invalidate` l. 484 ;
  `load` l. 551 ; `receivedReplayCovers` l. 587 ; `authorizeServiceWrite` l. 598-631 (lecture décidée à blanc l. 610-614 ; décision sans les
  noms l. 626 ; refus masqué l. 627-629) ; `accountReadsProject` l. 680 ; `accountWritesInProject` (`sd-T3a`) l. 699-709 ; `accountReadsItem`
  l. 715 ; `decideFor` l. 733 ; `check()` l. 741-837 (rejeu reçu l. 756 ; `listedMemo` et `shownName` l. 761-762 ; invité l. 772-782 ; copie
  partielle l. 789-799 ; fichiers sources l. 803-822 ; `if (decision.allowed) return;` l. 823 ; `recordDenial` l. 828, `FORBIDDEN` et ses
  détails `capability`, `label`, `account`, `projectId` masqué, `objectId` l. 830-836) ; `filterResult` l. 914 ; tri de la liste l. 984 ;
  `filterModuleView` l. 1129 (refus de `documents.previewTemplate` avec les données d'un projet l. 1227-1239) ; `readsAllItems` l. 1585 ;
  `filterMeetingDetail` l. 1792 ; `filterMeetingProposal` l. 1803 ; `reduceMeetingProposal` l. 1812 ; `filterAlerts` l. 1817 ;
  `readsEveryItem` l. 1829 ; `readsWithin` l. 2121 ; `readableItemsOf` l. 2145 ; `listsProject` l. 2207 ; `listedMemo` l. 2216-2222 (mémo
  **par appel** de `check` ou d'`authorizeServiceWrite`) ; `partialSummary` l. 2236 ; `guestPort` l. 2272 ; `copiesPort` l. 2283 ;
  `accountReach` l. 2324 ; `reachFor` l. 2330 ; `effective` l. 3197.
- **Après FRR** (`93c63c87`, sur la branche, non intégrée ; `access/service.ts` 3 333 lignes) [V : `grep -n` à `93c63c87`] : +2 lignes jusqu'à
  `filterModuleView` (`ACCESS_NOTICES` l. 105, `invalidate` l. 486, `load` l. 553, `authorizeServiceWrite` l. 600-633, `decideFor` l. 735,
  `check()` l. 743-839 avec `listedMemo` l. 763 et `if (decision.allowed) return;` l. 825, `filterModuleView` l. 1131, refus de
  `documents.previewTemplate` l. 1229) ; puis `filterMeetingDetail` l. 1809, `readsEveryItem` l. 1898, `listedMemo` l. 2285, `accountReach`
  l. 2393, `reachFor` l. 2399, `effective` l. 3266. RO-2, qui vient après FRR, relit ces lignes à son moment A.
- **Décisions de service** : `decideServiceWrite` (`src/core/access/service-writes.ts`, refus avec `details: { capability, account,
  operation }` l. 37-41) ; `session.checkServiceWrite` (décision à blanc, `src/backend/workspace/session.ts` l. 335) et
  `session.authorizeServiceWrite` (l. 343) ; `callInfo` (l. 177 : `operationId` de l'appel de premier niveau, partagé par ses appels
  imbriqués, `null` hors appel).
- **Règle pure intégrée (RO-1)** : `src/core/access/partial-write.ts` (256 lignes) — listes l. 29-112, `EXTRACTION_SEND` l. 94-97,
  `PartialWriteCall` l. 133-149, textes l. 156-171, `partialWriteRule` l. 190-211 (règles 1 à 8), `partialWriteRefused` l. 214,
  `resolvesToMeeting` l. 224, `partialWritePreview` l. 244 ; essai `tests/unit/acces-lecture-seule-regle.test.ts` (394 lignes). **Un seul
  importateur depuis E2-b** : `providers/service.ts` l. 26 (`EXTRACTION_SEND`, lu l. 830) [V : `grep -rn partial-write src`] ; aucun
  appelant des fonctions de la règle.
- **Désignation (ACC-1a)** : `designationFieldsOf` l. 21, `designatedOn` l. 44-59 (`src/core/access/designation.ts`).
- **Catalogue** (`src/core/access/catalog.ts`, à `f959094f` ; `ap-T17` y a changé la l. 64, sans décalage) : défaut « portée « espace » »
  l. 5-7 ; `entity`, `moduleEntity` l. 79, 81 ; `items.get` l. 183, `items.*` l. 184-189 ; `links.*` l. 191-192 ; `proposals.*`
  l. 196-203 ; `meetings.acceptProposal`, `rejectProposal`, `generateMinutes` l. 259-261 ; documents l. 297-316 (`documents.generate`
  l. 297, cible `firstOf` : document, sinon projet) ; `imports.execute` l. 344 ; `connectors.apply` l. 386, `connectors.run` l. 395 ;
  `providers.test` l. 421, `run` l. 423, `askPreview`, `ask` l. 425-426 (`project()`) ; `buildRules` l. 654.
- **Cibles et décision** : `targets.ts` (`resolveTarget` l. 134-216, `item`/`entity`/`moduleEntity` l. 147-159 ; `resolveCallTarget`
  l. 222-233 ; `fromModule` l. 240-249) ; `decision.ts` l. 58-59 (portée de type : cible typée seulement).
- **Réunions** (`meetings/service.ts`, inchangé) : `context()` l. 241 ; `meetingOfProposal` l. 1085 ; `acceptProposal` l. 1108 ;
  `rejectProposal` l. 1129 ; « Cette proposition ne provient pas d’une réunion. » l. 1088 ; `meetings/access.ts` l. 16-41.
- **Noyau** : propositions du noyau (`core/proposals.ts` : `attachmentCheckedHere` l. 112, `designatedObject` l. 130, `decidedForCaller`
  l. 160, création l. 328-330, `assertCitableSource` l. 356, acceptation l. 518-520, rejet l. 550) ; `assertLinkKindCreatable`
  (`core/handlers.ts` l. 135), `assertProducedByRemovable` (l. 156) ; garde « copie reçue, en lecture seule » (`core/handlers.ts` l. 114-122).
- **Assistants** (`providers/service.ts`, après E2-b) : `prepare` l. 772 ; `preview` l. 815 ; `run` l. 819, **contrôle d'E2-b** l. 820-832
  (avant `prepare`, l. 833) ; `recordingGuard.defer` lu l. 941.
- **Documents** (`documents/service.ts`, zone SD) : `previewTemplate` l. 1342 ; `dataContext` l. 1400-1409 (`items: this.s.items.list({
  projectId })`, tous les éléments vivants) ; `docContext` l. 1422 ; `generate` l. 1682 (contexte l. 1737, `buildRenderModel` l. 1738,
  premier fichier écrit l. 1741-1744) ; `applyDivergence` l. 2487, lectures décidées à blanc avant d'écrire (`projects.get`, `items.get`,
  cible typée sans objet pour un élément introuvable) l. 2552-2578, 2627. **Sources** (`src/core/documents/sources.ts`) : `parseSource`
  l. 76 (portées `project`, `doc`, `generation`), `fieldText` l. 270-275 (un champ « référence » rend « réf. — titre » de l'élément
  désigné), `resolveScalar` l. 290, `resolveColumn` l. 327, `listItems` l. 344-353 (filtre `open`/`closed` sur l'état de chaque élément du
  type), `buildRenderModel` l. 373.
- **Point** (`sync-server/authority.ts`) : `guestProducedFiltered` l. 1843 ; `partialCopies` l. 2032. **Sync** : `entireProjectsNow`
  (`sync/service.ts` l. 814-822).
- **Guides** (T8, T8-b) : cellule UC-08 de `docs/guide/etats.md` l. 16 et de `docs/guide/03-methodes-studio.md` l. 9 ; essai
  `tests/unit/guide-limites-uc08.test.ts` (R1 l. 42-45, états l. 46-51, décisions l. 55-58, Q-RO l. 59-66, Q-RO-IA et Q-DES-W l. 67-75,
  personnes désignées l. 76-81).
- **Écrans** : `ProjectPage.tsx` l. 204 (T0) ; `DocumentsTab.tsx` l. 78-91 (relevé automatique au retour) ; `AssistantsTab.tsx` (indice
  d'E2-b) ; `GenerateDialog.tsx` l. 33 (appel de `documents.generate`, erreur affichée par le chemin commun).

### 1.5 Essais exécutés et sondes

**Sonde du tour 3** (arbre détaché de `37b7e14a` sous `/dev/shm/uc08v17t3/tree`, `node_modules` relié, `TMPDIR` sous `/dev/shm` ; les
quatre fichiers d'E2-b repris de `5be81fe9` par `git checkout 5be81fe9 -- …` ; correctif `sonde-t3.py`, essais `zz-uc08t3-sondes.test.ts`,
`zz-uc08t3-charge.test.ts`, sorties gardées sous
`/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/t3/`). Chaque garde est sous une variable
d'environnement, pour comparer avec et sans :

- `UC08_RO2=1` : garde de RO-2 dans `check()`, après une décision accordée (avant la l. 823), pour une méthode précisée d'écriture ou
  d'administration de cible projet ; `UC08_RO2_SW=1` : **la même garde dans `authorizeServiceWrite`** (hors rejeu reçu, après une décision
  de service accordée ; le correctif du relecteur du tour 2, repris) ; prédicat `reachFor(...) === 'partial'` **mémorisé par (compte,
  projet, opération)** (`UC08_MEMO=0` le retire) ; exception : `items.update`/`items.transition`, élément enregistré du projet de la cible,
  désigné, **et lu** par la décision ordinaire `items.get` (`UC08_DESIGNE_LIT=0` retire cette dernière condition) ;
- `UC08_REGEN=1` : dans `generate`, après `buildRenderModel` et avant le premier fichier, décision à blanc de lecture de chaque élément
  repris (fiche, document, éléments des types listés avec le raccourci par type, éléments désignés par un champ « référence ») ;
- `UC08_RJ=1` : ligne de RJ (`meetings.rejectProposal` en `moduleEntity()`).

Résultats [V] :

| Sonde | Sans la garde | Avec la garde |
|---|---|---|
| `regen-Zed` (« Lire un projet », lit et écrit les notes ; portée `entire` ; le compte de la relecture) | régénération acceptée, 1 → 2 versions, l'aperçu rend « SECRET-REGEN » | **`FORBIDDEN` `generation_unread`**, 1 version, rien de rendu |
| `regen-Wno` (écrit les notes, ne lit rien ; portée `none`, ancienne M1-h) | acceptée, 1 → 2 versions | **refusée**, 1 version |
| `regen-Zcr` (« Lire un projet », lit les notes, écrit tout l'espace) : **création** d'un document | acceptée, 1 → 2 documents, secret rendu | **refusée**, 1 document |
| `regen-Rul` (lit les actions sous « @moi » ; une action ne le nomme pas) | acceptée, secret rendu | **refusée** |
| `regen-Lea` (lit tout l'espace) ; `regen-Typ` (« Lire un projet », lit les types note et action **sans règle**, portée `entire` sans lire tout l'espace) ; `regen-Lcr` (création, lit et écrit tout) | acceptées | **acceptées** (gardes : le prédicat n'est ni « portée `entire` » ni « tout l'espace ») |
| `designe-Remi` (lit le seul type réunion, écrit les actions, désigné sur l'action ; `items.get` : `FORBIDDEN`) | `items.update` accepté, la réponse rend titre et description (« SECRET-DESIGNE ») | **`FORBIDDEN`, `readOnly: true`**, ni titre ni description dans la réponse ; **sous `UC08_DESIGNE_LIT=0`** : accepté, secret rendu (mutation attrapée) |
| `designe-Carla` (« @moi », écrit les actions, désignée) | accepté | **accepté** (garde) |
| R5n7 de `connectors-references-uniques` (Bob, portée `entire`, 5 000 lignes), mode « choix » | 3,2 à 3,8 s | **sans mémo : 92,4 s (rouge, borne 30 s)** ; **avec mémo : 3,3 s** ; mode « sans choix » : 0,8 à 0,9 s dans les quatre cas ; 6 calculs du prédicat pour les deux cas (mémo manqué) |
| 22 fichiers d'essais qui appellent `documents.generate` (liste par `grep`) | — | **249 sur 249 verts** sous `UC08_REGEN=1` ; aucun refus tracé (89 générations, chacune décidée en 1 à 5 lectures à blanc) |
| `acces-rattachement-envoi` (E2-b) et `acces-rattachement-reunion` (E2, adapté par E2-b), à `5be81fe9` | 29 sur 29 | sous `UC08_RO2=1 UC08_RO2_SW=1` : **E2-b 8 sur 8 vert** ; E2 **10 rouges** (liste au §3, RO-2) |
| `acces-fuites-preparation-divergences`, `acces-resume-projet-partiel`, `connectors-lecteur-partiel`, `connectors-references-uniques`, avec toutes les gardes | verts | **16, 1, 1 rouges ; `connectors-references-uniques` 13 sur 13 vert** (mémo) |
| Essais de FRR à `93c63c87` (arbre détaché `/dev/shm/uc08v17t3/frr`, partie RO-2 de `sonde-t3.py`) : `acces-canaux-reunion`, `acces-fuites-preparation-divergences`, `acces-citations` | 86 sur 86 | sous `UC08_RO2=1 UC08_RO2_SW=1` : **6 rouges sur 34** (C1, C3, C4-C4b-C5, C6a, C8, D1 : Rémi), **16 sur 39**, `acces-citations` vert |
| `e1` (Wil : écrit le type action, ne lit rien ; portée `none`) | `items.get` `FORBIDDEN` ; `items.update` accepté, la réponse rend la description (« SECRET-E1 ») | — (aucune garde de cette fiche : Q-E1) |
| Charge de REGEN (`zz-uc08t3-charge`, 1 500 actions listées) | Rul (« @moi », nommé dans toutes) 0,9 s ; Lea (lit tout) 0,6 s | Rul : 1 503 lectures à blanc, **0,7 à 0,9 s** ; Lea : 3 lectures (raccourci par type), 0,4 à 0,6 s |

**Suite complète avec toutes les gardes de RO-2 et REGEN** (`UC08_RO2=1 UC08_RO2_SW=1 UC08_REGEN=1 npx vitest run tests/integration
tests/unit --maxWorkers=2`, sous la charge d'une autre suite lancée en parallèle ; 1 403 s) [V : `full-ro2-regen.txt`] : 508 fichiers, 5 538
essais (dont les 9 cas de sonde et les 8 d'E2-b) ; **44 échecs dans 11 fichiers** : 10 d'environnement connus (`documents-one` ×4,
`extensions-x3-securite` ×2, `extensions-x3` ×1, `formats-pieces` ×2, `formats-matrix` ×1) ; **28 dus à RO-2** (`acces-fuites-preparation-divergences`
16, `acces-rattachement-reunion` 10, `acces-resume-projet-partiel` 1, `connectors-lecteur-partiel` 1) ; 6 dus au texte de RO-2 appliqué aux
guides de l'arbre pendant la suite (`guide-limites-uc08`, les 6 cas que RO-2 réécrit) ; **aucun dû à REGEN** ; `connectors-references-uniques`
vert, R5n7 compris, avec le mémo et sous charge. Refus tracés hors des fichiers rouges : `recordings.extractActions` de Tya
(`access-recordings.test.ts`) et d'Obé (`access-mission3.test.ts`), dans des cas qui attendent déjà un refus : verts, mais leur refus vient
désormais de RO-2 (masquage, §3, RO-2).

**Ligne de RJ sur toute la suite à la tête** (m6 ; `UC08_RJ=1`, sans les autres gardes, guides du dépôt, `--maxWorkers=3`, 974 s) [V :
`full-rj.txt`] : 507 fichiers, 5 529 essais ; **10 échecs, tous d'environnement connus** (les six mêmes fichiers) : **aucun essai existant
ne change**. Complément à `f959094f` (`catalog.ts` et `tests/unit/access.test.ts` d'`ap-T17` repris dans l'arbre) : `access.test.ts`,
`acces-lecture-seule-regle`, `access-precisions-m` : 49 sur 49, avec et sans la ligne de RJ [V].

**Guides** (`sonde-guides-ro2-t3.mjs`, Node seul, lecture des deux guides du dépôt) : texte de la cellule UC-08 que RO-2 écrit (§3, RO-2,
point 4) et ses 23 attentes par guide (16 présences, 7 absences) : à la tête, 36 fausses sur 46 ; avec le texte, **46 sur 46** ; mutations
« ce qui reste permis » gardé : 4 fausses ; « partage omis » : 2 ; « R1 non restreinte » (m2) : 4 ; « exception sans lecture »
(UC08-DESIGNE-LIT) : 4 ; « clause LIRE omise » : 2 ; « conseil omis » (m3) : 2 ; tour de RJ après RO-2 : attentes de RJ 44 sur 46 avant,
46 sur 46 après [V]. Le
texte appliqué aux guides de l'arbre fait échouer les 6 cas de `guide-limites-uc08.test.ts` que RO-2 réécrit (l. 46, 59, 67, deux
guides) ; le cas R1 (l. 42) reste vert, d'où son extension par RO-2 ; `tests/unit-web/ux-aide-etats.test.ts` reste vert (3 sur 3) ; cellule
d'`etats.md` : 3 350 → 4 436 signes [V].

**Sonde `ro2s` du tour 2** (à `e5a35efb`, garde dans `check()` seule) : 38 échecs dans 11 fichiers, dont 26 dus à la garde
(`acces-fuites-preparation-divergences` 16, `acces-rattachement-reunion` 9, `connectors-lecteur-partiel` 1). **Sa borne était fausse**
(relecture du tour 2, majeur 2) : elle n'essayait pas `authorizeServiceWrite`, que la fiche disait inatteignable par un compte partiel ;
or les analyses d'un connecteur ou d'un import, des modules (`decidedForCaller`, `documents.applyDivergence`) et des essais l'appellent
**à blanc**, ligne par ligne. La sonde du relecteur (`…/v17/rev-t2/sonde-ro2s-check-et-servicewrite.patch`, `resultats-suite.txt`,
`ro2s.log`), reprise ici, ajoute deux fichiers et un cas : `acces-rattachement-reunion` 10 (Gus, opération « assistant »),
`acces-resume-projet-partiel` 1 (Tiw, opération « import »), `connectors-references-uniques` 1 (R5n7, charge seule, aucun refus).

**Sondes antérieures** (code inchangé pour ce qu'elles mesurent) : relecture du tour 1 (`…/v17/rev-t1/` : lien inter-projets,
régénération, `REV17_RO2`) ; `t2-RJ`, `t2-suites` (v16) ; C1, C2, A1, P1, D1, RO1, RO2, W2 (`dfacd919`) ; rev11b, rev12, rev13 ; sources
dans le bloc-notes d'une session antérieure, absent de ce conteneur. Sonde statique du catalogue (`sonde-catalogue.mjs`) : 89 écritures ou
administrations précisées hors espace ; avec RO-1s, 2 « partielles », 87 « refusées » — confirmé **par exécution** de `buildRules` par la
relecture du tour 2 (`rev-t2/ro1s.out`).

### 1.6 Branches, chantiers en cours, registre (procédure P-8)

Contrôle refait le **2026-10-20** à `f959094f` (relecture du tour 2, mineur 5 ; demande de la session après la fusion) [V : `git fetch
--all --prune` (123 branches distantes) ; `git rev-list --count` et `git diff --stat` contre la coordination `origin/claude/cool-curie-c6snmd`
= `c08a1ac9` ; `git log <coordination>..<branche> -- <fichiers des tranches de la première version et essais qu'elles touchent>` ;
`git worktree list` ; `git grep`].

| Branche ou arbre | Tête | Non intégré (contre `c08a1ac9`) | Fichiers touchés hors fiches | Recoupement avec la première version |
|---|---|---|---|---|
| `claude/chantier-uc08-visibilite` | `27d595ae` (brouillon de cette fiche) sur `93c63c87` (FRR) sur `ea735359` sur `f959094f` | 6 commits : `37b7e14a` (UC08-DESIGNE-LIT), `5be81fe9` (E2-b), la fusion `f959094f`, `ea735359` et `27d595ae` (brouillons de cette fiche), `93c63c87` (**FRR**) | E2-b : `providers/service.ts`, `AssistantsTab.tsx`, `acces-rattachement-envoi.test.ts` (nouveau), `acces-rattachement-reunion.test.ts` ; FRR : `access/service.ts` (+101), `access/citations.ts`, `acces-canaux-reunion.test.ts`, `acces-citations.test.ts` (nouveaux), `acces-fuites-preparation-divergences.test.ts` | E2-b et FRR à intégrer (§9) ; `acces-rattachement-reunion`, `acces-canaux-reunion`, `acces-fuites-preparation-divergences` repris par RO-2 |
| `claude/cool-curie-c6snmd` (coordination) | `c08a1ac9` | — | depuis `094e1efa` : **`ap-T17`** (`80250b0c`) : `catalog.ts` l. 64, `tests/unit/access.test.ts` (+145) ; registre (C-3, C-21, O-20, O-21) | **tête de la file de `catalog.ts` intégrée** : la file reprend à `sd-T1c` → `uc08-RJ` |
| `claude/chantier-ap-assistants` | `370eefdc` | **0** (intégrée par `bdf95890`) | — | fiche AP v12.1 : **`ap-T3`**, et non plus `ap-T0p`, change `run()` et `prepare` ; **O-21** : `ap-T0p` sort de la file de `providers/service.ts` |
| `claude/chantier-cf-connecteurs` | `4cd5738a` | 0 (intégrée par `b34502b7`) | — | `connectors-lecteur-partiel`, `connectors-references-uniques` (zone CF) touchés par RO-2 (§3, RO-2) |
| `claude/chantier-sec-fuites-modules` | `06eb2030` | 17 commits (dernière fusion de la coordination : `157fb758` ; tranche SEC-1 livrée) | `extensions/**`, `imports/**`, `portfolio/**` (SEC-1 à SEC-4), essais `sec-*`, `acces-fuites-imports-apercu`, `acces-fuites-balayage-complet`, `capture-precablage`, `portfolio-bench` | **aucun fichier des tranches ni des essais qu'elles touchent** [V : `git log` vide sur ces chemins] ; `acces-fuites-imports-apercu.test.ts` appelle `documents.generate` : REGEN le rejoue sur la version de SEC si SEC est intégrée avant elle |
| `claude/chantier-sd-documents` | `56ceda6c` | 5 commits (fiche v18, **T3a-f** livrée, deux fusions) | `sync/service.ts`, `documents-one-gros.test.ts`, `sync-depot-ecrivain-limite.test.ts` | **aucun fichier des tranches** [V] ; file de `documents/service.ts` dans la fiche SD v18 : `T2b → T2c → T2 → T3 → …`, **aucune tranche en construction** ; prochaine tranche de SD : T1c (`catalog.ts`) → **REGEN demande sa place sur `documents/service.ts` (C-3, §4.3)** |
| `.claude/worktrees/agent-a1d368c51bf0ee80c` | `6c03a99c` (verrouillé) | — | E2-b, finitions | poussée en `5be81fe9` (même arbre de fichiers) |
| `.claude/worktrees/agent-a3af460e754d95364` | `90da5ace` (FRR, sur `4239f2f9`) | — | les 5 fichiers de FRR | **FRR** reprise sur la branche en `93c63c87` (même contenu, finition X7 comprise) ; ouvre la file d'`access/service.ts` ; sous RO-2, ses essais `acces-canaux-reunion` (6 cas) et `acces-fuites-preparation-divergences` (16 cas) passent au rouge [V : arbre de `93c63c87`] (§3, RO-2) |

- **Branches anciennes** (`claude/*` des chantiers A à U, `devin/*`, `codex/*`, `reprise/2026-10-14-*`, `claude/recette-windows`) : sur les
  fichiers des tranches de la première version (`documents/service.ts` compris), le plus récent commit non intégré date du **2026-10-13**
  [V : `git log <coordination>..<branche> -- <fichiers>`, toutes branches] ; historique d'avant la reprise du 2026-10-14 [H].
- **Chantiers actifs sans branche lisible** : IDENTITE (`src/core/access/**`, `src/backend/modules/access/**`, registre l. 191) et AUDIO
  (`recordings/**`, l. 261, 307) : aucune branche `codex/corrections-*` au dépôt. **C-3 accordée par la coordination** (registre l. 627-642) :
  `partial-write.ts` à `uc08-RO-1s` seule ; `access/**` à COORD pour FIP-a, RO-2, T1a, T1c, T1g-n, T2a ; aucune tranche de la première
  version ne touche `recordings/**`.
- **Zone SD** (registre l. 88) : `src/backend/modules/documents/**` et les essais `documents*` ; REGEN y touche `documents/service.ts` (C-3
  à obtenir) et nomme son essai hors de cette zone (`acces-generation-lecture.test.ts`) ; `documents/{index,managed}.ts` et
  `sync-server/authority.ts` restent à SD, le rang de FIP-a et de FIP-b y est fixé à leur moment A (registre l. 579).
- **Noms nouveaux** : aucune référence ne contient `designatedIn`, `meetingOfCall`, `acces-lecture-seule-noyau`, `acces-rejet-reunion`,
  `acces-generation-lecture`, `generation_unread` dans `src/` ou `tests/` [V : `git grep`] ; `partial-write.ts` n'est importé que par
  `providers/service.ts` (`EXTRACTION_SEND`, E2-b) [V].
- **Registre à `f959094f`** (identique à celui de `c08a1ac9` [V]) : table « Fichiers partagés entre sessions : ordre de passage »
  **l. 557-579** (règle réécrite par O-20, l. 559-567 : « intégrée » = marquée au registre avec l'empreinte de son commit d'intégration ;
  titres de commit portant l'identifiant de tranche ; files l. 571-579 : `catalog.ts` l. 571, `providers/service.ts` l. 572,
  `access/service.ts` l. 573, `docs/guide/**` l. 578, zone SD l. 579) ; « État au 2026-10-20 » l. 552-555 (empreintes : E2 `c674e4a3`,
  ACC-1a `ac9058c7`, RO-1 `785839a7`, T8-b `f0876a86`) ; réponses aux demandes C-3 et C-21 de cette fiche l. 627-642 ; lignes annotées
  (l. 545 : `partial-write.ts` « RO-1 → RO-1s seule » ; l. 677 : « Bloquée » et ACC-1b retirée) ; reste au texte d'avant : l. 548-550 (« En
  file (fiche v16) »), sans effet sur l'ordre.
- **Contrôle automatique** : `npm run lint:overlaps` : « aucun chevauchement trouvé » ; **limite connue** (registre l. 652-656, 692-693) :
  la table « Chevauchements connus » n'est lue que jusqu'à CH-59 ; ce verdict ne vaut donc pas pour les entrées suivantes (chantier ouvert
  par COORD).

### 1.7 Constats de la zone sync

CS-1, CS-2, M1-e corrigés. Règle gardée : **aucune tranche ne change `reach` (`entire`)**, seule entrée de la portée servie
(`entireProjectsNow`, `sync/service.ts` l. 814-822). `accountWritesInProject` (`sd-T3a`, l. 699) sur-approxime le dépôt d'un contenu au point
(« **avec ou sans règle, la règle n'étant pas évaluée** ») : RO-2 n'y touche pas ; une opération refusée par RO-2 au point n'est jamais
acceptée, le contenu déposé reste orphelin (sans lecture possible) [P : limite acceptée, ce n'est pas une décision d'écriture « hors des
rôles » au sens de la l. 696-697].

### 1.8 Constat E1 : écriture sans lecture — fermé par la tranche LIRE (UC08-E1-LIRE)

Wil écrit les actions sans les lire : `items.update` lui rend l'élément entier [V : C2-WIL ; sonde `e1` à la tête : Wil, portée `none`,
`items.get` refusé, `items.update` accepté, réponse avec la description] ; `meetings.acceptProposal` rend à Max l'action créée [V : RO2] ;
P4 de FRR : `proposals.reject` rend à Rex une proposition de modification avec `expected` et `baseRev`. Même famille : le compte partiel
désigné qui écrit l'action sans la lire (UC08-DESIGNE-LIT) et la génération sans lecture (REGEN). **Décision UC08-E1-LIRE** (réponse à
Q-E1, posée à ce tour) : on ne modifie que ce qu'on peut lire, pour tout compte — **tranche LIRE** de la première version (§3), qui ferme
`items.update` de Wil et P4 ; reste hors de la règle la **création** (aucun élément enregistré visé), donc la réponse de l'acceptation
d'une proposition de création (Max) : limite (§2.8).

### 1.9 E2 : intégrée (`c674e4a3`)

Les trois chemins qui créaient un lien `produced_by` vers une réunion sans droit sur elle sont fermés par E2 (règles 1 à 3 :
`assertLinkKindCreatable`, `assertProducedByRemovable`, `assertCitableSource`) ; limite de la migration qui retire le trait `meeting`
(§2.8, note du constructeur). L'envoi au fournisseur avant le refus pour un appel direct est fermé par E2-b (livrée, `5be81fe9`, §3).

### 1.10 Constat E3 : publication des brouillons d'un autre compte du poste (à la coordination, C-19)

`publishProposals` ne compare pas l'auteur de l'extraction au compte qui publie (`recordings/shares.ts` l. 878-892) [V : code]. En première
version, un compte partiel ne publie rien (RO-2) ; le reste est à qualifier par la coordination (C-19).

## 2. Conception [P]

### 2.1 Principes

- **Une seule décision, celle du point** : un projet figure dans la liste d'un lecteur partiel si et seulement si le point lui en enverrait
  une copie (portée `partial`), avec au moins un élément lisible.
- **Aucune capacité existante ne change de sens** hors des cellules listées par chaque tranche (`acces-sens-inchange`).
- **Une même information suit une même règle sur chaque canal** (§2.3).
- **Une exception ne se décide jamais sur une donnée libre du client** : seulement sur la cible résolue, l'élément enregistré visé, la
  méthode de premier niveau de l'opération posée par le dispatcher, ou une décision du noyau ; un paramètre libre peut seulement resserrer
  (E2-b compris : extraction reconnue par `callInfo()`, jamais par `recordingGuard.defer`, m8).
- **Le point fait foi au rejeu reçu** : aucun contrôle ajouté n'est refait au rejeu d'une opération reçue.
- **La lecture seule est une restriction posée après la décision ordinaire** : elle ne change jamais un refus en accord.
- **Refus par défaut, exception unique** [D UC08-SIMPLIFIER, UC08-DESIGNE-LIT] : toute méthode **précisée** dont la cible vise un projet est
  refusée au compte `partial` sauf l'exception, qui exige que le compte lise l'action visée ; une méthode sans précision vise l'espace (`catalog.ts` l. 5-7) et reste hors du prédicat (mineur 7).
- **L'aperçu dit ce que fait la garde, par la même fonction** (R-21) : `partialWriteRefused` et `partialWritePreview` de RO-1s.
- **Le noyau filtre, l'écran annonce** (R-51). **Rien en mode individuel.** **Sécurité d'abord** : les fuites avant les écrans.

### 2.2 Lectures ouvertes, par tranche

| Lecture | Tranche | Après la tranche | Raison |
|---|---|---|---|
| `projects.list` | T1a | accordée à tout compte actif qui détient une lecture ; filtrée, marquée `visibility` | REP-2200 point 1 ; C-2 |
| `projects.partialView` (nouvelle) | T1a | accordée pour un projet de la liste | REP-2200 point 2 |
| `history.list({ projectId })` et son aperçu | T1c | accordés pour un projet de la liste, filtre de FHL | M1-f fermé |
| `meetings.listGuestViews`, `meetings.guestView` (nouvelles, `derived`) | T1g-n | invité sur le poste détenteur | M7 |

### 2.3 Contenus d'une réunion : une règle par information (FRR, FIP-a)

> **La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément** [D D-UC08-7 (1), D-UC08-8 ; P pour la traduction]. Le texte consigné
> par la réunion est rendu tel quel ; ce qui vient de l'élément lui-même (champs, état actuel, révision, « périmée », valeurs avant) est
> retiré tant que le compte ne lit pas l'élément.

| Information | Compte qui ne lit pas l'élément | Canaux | Responsable |
|---|---|---|---|
| i1. Élément créé par l'acceptation d'une proposition de création listée dans `proposals[]` | titre consigné (`created`) et référence rendus ; champs et état retirés ; tout autre objet de `produced[]` illisible reste retiré | `produced[]`, `resultItem` | FRR ; FIP-a, FIP-b |
| i2. Création acceptée | titre proposé ; `payload.fields` vide | `proposals[].proposal` | FRR |
| i3. Création en attente ou rejetée | rendue en entier | — | — |
| i4. Élément voisin d'une alerte | retiré | `filterAlerts` | intégré |
| i5. Élément repris à l'ordre du jour | titre du point, `itemId`, notes ; non ouvrable | aucun filtre ; invité : neutre (Q-3) | — |
| i6. Élément visé par une modification | titre de la proposition ; `expected`, `payload.fields`, `toState`, `baseRev` à `null`, `stale` à `false` | `proposals[].proposal` | FRR |
| i7. Compte rendu | tel quel [D] | partout | — |
| i8. Valeur de la fiche citée par un écart | retirée | historique (FHL) | intégré |

### 2.4 Contrats et fichiers partagés, avec leur responsable

| Contrat ou fichier | Responsable (C-3) | Tranches de la première version | Nature |
|---|---|---|---|
| `src/core/access/partial-write.ts` et son essai | COORD (zone IDENTITE au registre) | RO-1 (intégrée) → **RO-1s** ; RO-2 l'importe sans le modifier ; E2-b importe `EXTRACTION_SEND` | fonctions pures ; non exportées par `src/core/access/index.ts` |
| **comportement des écritures d'un compte de portée `partial`** | Coordination | **RO-2** | aucun schéma ; refus `FORBIDDEN` nouveaux (`readOnly: true`) ; journal `CONTRACTS.md` §8 et ligne d'`ACCESS_NOTICES` |
| **comportement de `documents.generate`** (tout compte) | Coordination ; fichier en zone SD | **REGEN** | aucun schéma ; refus `FORBIDDEN` nouveau (`reason: 'generation_unread'`) ; journal `CONTRACTS.md` §8 |
| `src/backend/modules/documents/service.ts` (`generate`) | **zone SD** (registre l. 88) | **REGEN** | C-3 avec SD |
| `src/core/access/catalog.ts` | COORD | RJ (une ligne), T1a, T1g-n, T2a | file du registre (§3.2) |
| `src/core/contracts/api/core.ts`, `entities.ts` | Coordination | T1a | additif : `projects.partialView`, `ProjectVisibility` |
| `src/core/contracts/api/meetings.ts`, `access.ts` | COORD, module `access` | T1g-n ; T2a | additif |
| `src/backend/modules/types.ts` (contrat des modules) | COORD | FIP-a (`managedDocuments`, `guestRelation`), T1g-n (`meetingsOfGuest`) | crochets facultatifs additifs ; journal « Module backend » |
| `src/backend/modules/documents/{index,managed}.ts` | **zone SD** (registre l. 88) | FIP-a | C-3 avec SD |
| `src/backend/sync-server/authority.ts` | **zone SD** | FIP-b | C-3 avec SD |
| Guides (`docs/guide/etats.md`, `03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`) | COORD (S) | **RO-2** (cellule réécrite selon UC08-SIMPLIFIER, UC08-DESIGNE-LIT, R1, conseil, REGEN ; absorbe T8-c), FIP-b, T2b ; RJ et REGEN si elles viennent après RO-2 | file `docs/guide/**` (registre l. 578) |

### 2.5 Compatibilité avec les postes et les points anciens

- RO-1s : aucun appelant de la règle. Écrans (T1b, T1g-e, T2b) : aucun effet de version.
- **REGEN** : décision locale, sur le poste qui génère (`documents.*` n'est ni capté ni rejoué : module sans `replication`, méthodes `undeclared`,
  fiche SD v18 l. 491) ; un poste
  ancien garde la génération d'aujourd'hui (limite).
- **RJ** : décision prise sur la réunion à l'origine et au point (rejeu avec les contrôles du compte auteur ; `meeting_proposals` répliquée) ;
  jamais au rejeu reçu ; un point ancien refuse le rejet d'un compte qui n'écrit que la réunion (refus montré).
- **RO-2** : décision du noyau dans `check()` et `authorizeServiceWrite`, à l'origine et au point, jamais au rejeu reçu. Un point ancien
  accepte des écritures qu'un poste à jour refuse (limite) ; un poste ancien envoie des écritures que le point à jour refuse (refus montré,
  travail gardé selon `sd-T1c`).
- T1a, T1c : lectures ; `reach` inchangé. FRR : réponses filtrées sur le poste qui les sert. FIP-a : décision locale. FIP-b : un point ancien
  garde l'état d'aujourd'hui.

### 2.6 Sécurité

- **Non-divulgation, essais sur le contenu, canal par canal** (§3.4), indices compris, contenus attendus (un filtre qui retire trop échoue).
- **Existence d'un objet** : `projects.partialView` hors liste : refus au nom neutre ; RO-2 : le refus de lecture seule ne nomme que le
  projet de la liste du compte (`shownName`, l. 762), jamais l'objet ; REGEN : un seul message, qui ne nomme ni l'élément illisible ni son
  type ni leur nombre.
- **Exception unique liée à l'objet visé et à sa lecture** (B1, UC08-DESIGNE-LIT) : la désignation est lue sur l'élément enregistré qui est la
  cible même de l'appel, du projet de la cible, et la décision ordinaire de lecture sur cette cible doit être accordée ; un lien écrit par
  le compte ailleurs (genre `depends_on`, inter-projets) n'ouvre rien ; un compte désigné qui ne lit pas l'action ne reçoit rien (refus
  avant le gestionnaire).
- **Désignation par nom libre** (I-b) : un compte qui peut modifier une action peut y écrire un nom, ce qui ouvre à cette personne les champs
  et l'état de l'action **si ses rôles le permettent déjà et qu'elle la lit** (la lecture seule ne fait que ne pas refuser) ; un compte
  partiel désigné peut retirer son propre nom et perd l'exception à l'appel suivant.
- **Refus distinguable** : le refus de RO-2 porte les détails habituels du contrôle (`check()` : `capability`, `label`, `account`, `projectId`
  masqué, `objectId` ; `authorizeServiceWrite` : `capability`, `account`, `operation`) **plus `readOnly: true`** (m8), que les essais
  vérifient, pour qu'un refus d'un gestionnaire (`not_author`, `VALIDATION`) ou de REGEN (`generation_unread`) ne passe pas pour celui de
  la lecture seule.
- **Charge** (relecture du tour 2, majeur 3) : le prédicat de RO-2 (`reachFor`) est **mémorisé par (compte, projet, opération)**, remis à
  zéro à chaque opération et à chaque relecture de l'état des droits, sans mémo hors opération ; la désignation n'est évaluée qu'après une
  décision ordinaire accordée, pour un compte `partial` et une cible à objet (une lecture de l'élément, une méthode de projet, une décision
  de lecture). Garde : R5n7 (5 000 lignes, borne 30 s) [V : 92,4 s sans mémo, 3,3 s avec]. REGEN : une décision à blanc par type listé
  pour un lecteur sans condition, sinon une par élément repris [V : 1 500 éléments sous règle, 1 503 lectures, 0,7 à 0,9 s contre 0,9 s
  sans REGEN].
- **Revue indépendante obligatoire** : RO-1s, REGEN, FIP-a, RO-2, RJ, T1a, T1c, T1g-n, FIP-b, T2a (E2-b et FRR : faites, approuvées).

### 2.7 Hors ligne, conflits, Windows

Lectures locales. RO-2 : décision locale à l'origine, refaite au point. Droits ou objet changés entre l'affichage et l'enregistrement : le
noyau décide à l'écriture. Conflits : inchangés (`rev`). Windows : aucun code propre ; e2e dans la recette hébergée.

### 2.8 Limites de la première version

Les guides en reçoivent, par RO-2, le texte exact du §3 (RO-2, point 4) ; les autres restent écrites ici et, pour celles qui changent une
réponse, dans la ligne `CONTRACTS.md` §8 de leur tranche.

- **Pas de droits par champ ni de vue réservée à des rôles pour l'instant** [D D-UC08-5, D-UC08-6].
- **Le compte rendu nomme les éléments et leurs titres** (i7), y compris d'éléments que le lecteur ne peut pas ouvrir [D R1].
- **« Préparer le compte rendu »** [D D-UC08-7 (2), R1] : ouvert à tout rédacteur de la réunion **qui n'est pas de portée partielle** ; pour un
  rédacteur partiel, reporté avec les écritures de sa réunion (UC08-SIMPLIFIER) ; écrit aux guides par RO-2 (m2).
- **Lecture seule du compte partiel** [D UC08-SIMPLIFIER, UC08-DESIGNE-LIT] : une seule exception, les champs et l'état de l'action de ce
  projet où il est désigné **et qu'il peut lire** ; un rédacteur partiel ne tient plus sa réunion (ni notes, ni ordre du jour, ni compte
  rendu, ni enregistrement, ni rejet) tant que Q-RO (b) n'est pas construite. **Conseil d'usage, écrit aux guides par RO-2** (m3) : pour
  qu'un rédacteur tienne une réunion, lui donner « Lire un projet » sur ce projet, ce qui le sort de la portée partielle (Q-PART) [V :
  portée `entire` dès « Lire un projet » sans règle] ; il voit alors la fiche du projet.
- **Import et connecteurs** [D UC08-RO-IMPORT] : un compte partiel n'importe aucun fichier et ne lance aucun connecteur sur ce projet.
- **Génération d'un document** [D UC08-REGEN] : réservée, pour tout compte, au lecteur de chaque élément que le modèle reprend (REGEN) ; un
  compte qui générait sans lire ce que le modèle reprend (« Lire un projet » et un seul type, ou portée `none`) ne génère plus ; le refus
  ne dit pas quel élément manque ; l'aperçu d'un modèle avec les données d'un projet reste réservé à qui lit tout l'espace (refus plus
  large, inchangé) ; le remplissage d'une partie d'un document est reporté.
- **Personne désignée qui ne lit pas l'action** : la désignation ne lui ouvre rien en première version (modes reportés) ; compte partiel :
  refus, rien n'est rendu (UC08-DESIGNE-LIT ; l'administrateur lui donne la lecture, par exemple « @moi »).
- **Lire pour modifier** [D UC08-E1-LIRE] : une écriture sur un élément enregistré n'est accordée, pour tout compte, que si sa lecture
  l'est (LIRE) ; un rôle qui écrit sans lire ne modifie plus rien de ce qu'il ne lit pas. **Reste hors de la règle la création** (aucun
  élément enregistré visé) : la réponse d'une création rend l'élément créé, dont les valeurs viennent de l'appel, ou de la proposition que
  le compte lit pour `meetings.acceptProposal` (constat RO2 : Max, compte non partiel qui ne lit pas le type créé) [P : limite, la décision
  dit « modifier »].
- **Copie partielle reçue** : en lecture seule (Q-10 (ii)) ; l'exception de la désignation ne s'applique que sur un poste qui détient le
  projet (Q-ACC-W).
- **Documents produits** [D Q-DOC (a)] : remis à tout invité en lecture seule ; avant FIP-b, absents de la copie d'un invité partiel dont la
  règle les masque.
- **Rattachement à une réunion** (E2, intégrée ; E2-b, livrée) : liens déjà créés gardés ; avant l'intégration d'E2-b, texte envoyé au
  fournisseur pour un appel direct non rattachable. **Critère « est une réunion » d'E2** (note du constructeur, mot pour mot) : « Critère
  « est une réunion » d'E2 : le type de l'objet porte le trait `meeting` dans la méthode de son projet. Après une migration qui retire ce
  trait d'un type conservé (EC-22), une ancienne réunion garde ses participants et ouvre encore la lecture à ses invités (`guestsOf`), mais
  E2 la traite comme un autre élément : la règle 3 n'y demande que « Lire un objet », la règle 2 aucune décision de plus (case relevée dans
  `acces-rattachement-reunion`) ».
- **Refus décidés à blanc non tracés** : le refus d'E2-b (avant l'envoi) et celui de REGEN ne laissent pas de trace au journal des refus
  (décision à blanc, comme la règle 3 d'E2 et `applyDivergence`) ; M3 « tracée » n'est tenue que pour les refus du contrôle d'appel.
- **Rejet décidé sur la réunion** [D UC08-RJ-TOUS] : pour les comptes non partiels en première version. **Fenêtre si RJ est intégrée
  avant RO-2** (ordre de la file de `catalog.ts`, choix de la coordination ; relecture du tour 2, m4) : entre les deux, un compte partiel
  qui écrit les réunions (Rémi) peut rejeter une proposition de sa réunion — écriture permise par UC08-RJ-TOUS (« qu'elle lise tout le
  projet (Max) ou seulement une partie (Rémi) »), reportée par UC08-SIMPLIFIER ; aucune donnée de plus ne lui est rendue (la réponse est
  celle de `meetings.rejectProposal`, filtrée comme les autres réponses de la réunion) ; les guides, encore au texte de T8-b, disent ce
  rejet « conçu, non disponible » jusqu'à RO-2, qui le refuse et réécrit la cellule (`<état de RJ>`).
- **Désignation par nom libre** : homonymes désignés ensemble ; un nom mal orthographié ne désigne personne.
- « Vérifié » au sens de R-30 demande Windows, deux postes réels et la recette humaine (12B).

## 3. Tranches fonctionnelles

« Terminé » au sens de `docs/DELIVERY_PLAN.md` et de `CONTRACTS.md` §6 : parcours réel dans l'application assemblée ; `npm run verify` vert
après fusion à blanc. **Modèle et effort** (`docs/chantiers/README.md` l. 9-22) : une tâche d'accès « monte d'un cran (au moins Opus 5.5,
high) » : construction d'une tranche d'accès **Opus 5.5, xhigh** ; relecture hostile Opus 5.5, xhigh ; sonde ciblée d'accès Opus 5.5, high ;
écran sans décision d'accès Opus 5.5, high.

### Tranches intégrées

T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`), **E2** (`c674e4a3`), **ACC-1a** (`ac9058c7`), **RO-1** (`785839a7`, devenue plus large que
la première version : RO-1s), **T8-b** (`f0876a86`). Notes de leurs constructeurs : §3.5.

### Tranche livrée sur la branche, à intégrer : E2-b

**E2-b : refus avant l'envoi d'un appel direct avec une réunion source non citable** (UC-08 M3, UC-40) — commit **`5be81fe9`** sur
`claude/chantier-uc08-visibilite` (tiré de `6c03a99c`, finitions de la relecture sur `8c915873`, base `4239f2f9`) ; relecture hostile
**approuvée** (0 bloquant, 0 majeur, 4 mineurs, tous traités par les finitions : cas S4, commentaire, `EXTRACTION_SEND` importé, fichier
hors liste à inscrire) ; entrée du §9.

- **Comportement intégré** [V : code à `5be81fe9`] : dans `run()` seulement (`providers/service.ts` l. 819), avant `prepare` (l. 833), si
  `p.sourceItemId` est donné et que l'opération n'est pas l'envoi imbriqué de l'extraction — `callInfo().method ===
  EXTRACTION_SEND.topLevelMethod && callInfo().depth > 0` (l. 829-830), jamais un paramètre du client (`recordingGuard.defer` compris) —
  `assertCitableSource` (règle 3 d'E2) : `FORBIDDEN`, même message pour une source inconnue, d'un autre projet ou non accessible, aucune
  requête au fournisseur ; jamais au rejeu reçu ; toujours accordé en mode individuel.
- **Fichiers** : `src/backend/modules/providers/service.ts` (+14), `src/renderer/features/providers/AssistantsTab.tsx` (indice),
  `tests/integration/acces-rattachement-envoi.test.ts` (nouveau, 8 cas), **`tests/integration/acces-rattachement-reunion.test.ts`** (essai
  d'E2, cas « Direct, source Copil » : `FORBIDDEN` et zéro requête). **Ce dernier fichier n'était pas dans la liste de la tranche** : la
  modification est faite **avec l'accord de la session UC08** ; à inscrire au registre à l'intégration (note de la relecture d'E2-b, C-21).
- **Note pour AP** (relecture d'E2-b) : depuis la fiche AP v12, c'est la tranche **`ap-T3`**, et non plus `ap-T0p`, qui change `run()` et
  `prepare`. **`ap-T3` devra garder le contrôle d'E2-b en tête de `run()`, avant `prepare`, et rejouer `acces-rattachement-envoi`**. Depuis
  **O-21** (acceptée, registre l. 572 et 623-625), `ap-T0p` sort de la file de `providers/service.ts` : la file est `uc08-E2-b` → `ap-T3` →
  `ap-T4` → `ap-T5` ; les numéros de ligne de `service.ts` cités par AP après la l. 818 sont décalés par E2-b (+14 à `5be81fe9`) (C-22).
- **Conséquence pour RO-1s** : `partial-write.ts` a désormais un importateur (`EXTRACTION_SEND`, l. 26) : RO-1s le garde (§3, RO-1s).
- **Sous la garde de RO-2** [V : sonde du tour 3] : `acces-rattachement-envoi` reste vert (8 sur 8) ; RO-2 n'a rien à y adapter.

### Tranche livrée sur la branche, à intégrer : FRR

**FRR (`fuites-reunion-reponses`) : réponses de la réunion selon les décisions du 18 octobre** (UC-08 M1-d, UC-29) — commit **`93c63c87`**
sur `claude/chantier-uc08-visibilite` (titre `uc08-FRR : …`, règle O-20 ; même contenu que `90da5ace` de l'arbre
`agent-a3af460e754d95364`, finition X7 comprise) ; relecture hostile du tour 1 non approuvée (`…/scratchpad/rev-frr.md`), du tour 2
**approuvée** (`…/scratchpad/rev-frr2.md` : 0 bloquant, 0 majeur, 3 mineurs : 1 → limite à faire acter ci-dessous ; 2 → essai B11 ajouté,
mutation X7 rouge ; 3 → documentation à la coordination) ; entrée du §9.

- **Comportement livré** [V : rapports du constructeur et de la relecture] : au lecteur de la réunion, l'objet illisible créé par une
  proposition de création de la réunion est rendu réduit (référence, titre consigné par l'événement `created`, provenance consignée ; état
  et champs vides, révision 0) dans `produced[]` et `resultItem`, par **une seule règle** (`reducedCreations`, `access/citations.ts`), que
  l'objet soit supprimé ou non ; tout autre objet illisible reste retiré ; propositions i2 et i6 neutralisées (champs, `expected`, `toState`,
  `baseRev` ; `stale` faux) ; `proposals.create` inchangé (E1). Canaux : `meetings.get`, `updateNotes`, `setMeetingType`, `schedule`,
  `createProposal`.
- **Fichiers** : `src/backend/modules/access/service.ts` (+101), `src/backend/modules/access/citations.ts` (nouveau),
  `tests/integration/acces-canaux-reunion.test.ts` (nouveau, matrice §3.4), `tests/unit/acces-citations.test.ts` (nouveau),
  `tests/integration/acces-fuites-preparation-divergences.test.ts` (adapté). Aucun contrat, aucune migration.
- **Limites à faire acter** [P, relevées par le constructeur et la relecture ; à écrire aussi dans `CONTRACTS.md` §8, ligne du §9] :
  1. **le `produced[]` d'un lecteur partiel peut être plus large que celui d'un lecteur de tout** : si le lien `produced_by` d'un objet
     créé par la réunion est retiré, ou si l'objet est supprimé, l'objet disparaît de la liste du module, donc pour l'administratrice et
     pour les lecteurs de l'objet, mais le lecteur de la réunion qui ne le lit pas garde l'entrée réduite (tirée des propositions, non des
     liens) — prix voulu de la non-déduction : rien n'est déductible et la réunion montre ce qu'elle a écrit ; le commentaire du contrat
     (`MeetingDetail.produced` : « liens `produced_by` ») ne vaut plus pour ce compte [V : relecture du tour 2, Q1 et Q3] ;
  2. **ordre de `produced[]`** : pour un compte qui passe par la réduction, les entrées réduites viennent **en fin de liste, dans l'ordre
     des propositions**, et non dans l'ordre `type_key, seq` du module (une position tirée de la liste dirait la suppression) ; le lecteur de
     tout l'espace garde l'ordre du module ;
  3. **Wo, qui écrit la réunion sans la lire, garde i2 et i6** [P] : les réductions ne font que retirer ; plus strict qu'avant FRR,
     conforme à la colonne « compte qui ne lit pas l'élément » du §2.3 ; sa réponse ne porte aucune entrée réduite (`produced` sans objet
     illisible, `resultItem` à `null`) ;
  4. **la provenance consignée** (événement `created` : `validatedBy`, `validatedAt`, `modified`) **remplace `manual`** dans l'entrée réduite
     (m2 de la relecture du tour 1) : rien de neuf n'est divulgué (l'historique rend déjà `data.modified`, la proposition `decidedBy` et
     `decidedAt`) ;
  5. **A1 relève de la copie au point** (m5) : la ligne A1 de la matrice vérifie la copie construite par `sync-server/authority.ts`, pas le
     code de FRR (l'attendu « titre consigné retiré → A1 » du §3.4 de la v14 était faux ; la mutation N8 de la copie le fait échouer) ;
  6. **P4 : `proposals.reject` rend à Rex** (lit les réunions, groupe `proposals` en écriture) la proposition MAJFZQ avec `expected` et
     `baseRev` : hors FRR, sans régression, **relève d'E1** (C-11, Q-E1).
- **Notes pour la suite** : sans événement `created` lisible (copie partielle, historique incomplet), aucune entrée réduite (refus
  prudent) ; aucun e2e ne montre encore un lecteur partiel sur l'écran de la réunion (T1b) ; les numéros de ligne d'`access/service.ts`
  après FRR sont au §1.4.
- **Sous la garde de RO-2** [V : arbre détaché de `93c63c87`, sonde du tour 3] : `acces-canaux-reunion` 6 cas rouges sur 34 (C1, C3,
  C4-C4b-C5, C6a, C8, D1 : Rémi, partiel) et `acces-fuites-preparation-divergences` 16 sur 39 ; `acces-citations` vert (13) ; adaptation par
  RO-2 (§3, RO-2 ; §3.4).

### Tranches de la première version

#### RO-1s : retrait des exceptions reportées de la règle pure — prête maintenant

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL, UC08-SIMPLIFIER, UC08-DESIGNE-LIT.
- **Pourquoi une tranche** [P] : RO-1 (intégrée) contient les exceptions du tour 1 (réunions, extraction, publication) dans la règle **et**
  dans l'aperçu. Que RO-2 n'en appelle qu'une partie laisserait l'aperçu annoncer « partielle : sur les réunions » des capacités que la
  garde refuse (R-21) et des chemins de code vivants que rien n'essaie. Retirer les exceptions de la règle pure, sans appelant, est le
  changement le moins risqué : un fichier, un essai, aucun comportement de l'application.
- **Lancement** : prête maintenant — RO-1 intégrée (`785839a7`), aucune autre tranche sur `partial-write.ts` ; **un importateur depuis
  E2-b** (`providers/service.ts` l. 26, `EXTRACTION_SEND` seul), aucun appelant des fonctions de la règle [V].
- **Fichiers** : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`.
- **Contenu** :
  - **garde** `DESIGNATED_WRITES` (`items.update`, `items.transition`), `partialWriteRule`, `partialWriteRefused`, `partialWritePreview`,
    `explainPartial`, `PARTIAL_WRITE_MESSAGES`, et **`EXTRACTION_SEND`** (exporté, valeur inchangée), dont le commentaire devient :
    « Envoi à l'assistant fait par l'extraction des actions d'une transcription : reconnu par E2-b (`providers/service.ts`, refus avant
    l'envoi) ; la classe de passage `extraction` du compte partiel est reportée (Q-RO-IA, UC08-SIMPLIFIER). » ;
  - **retire** `ACCEPTANCES`, `MEETING_WRITES`, `MEETING_MODULE_METHODS`, `CALL_MEETING_METHODS`, `PUBLICATION_SERVICE_WRITE`,
    `MEETING_NAMESPACE_REFUSED`, `ASSISTANT_PREFIXES`, `resolvesToMeeting`, `CallMeeting`, les classes de passage `meeting`, `extraction`,
    `publication` et les refus `acceptance`, `assistant` ; l'en-tête du module dit : « Exceptions reportées après la première version
    (UC08-SIMPLIFIER) : réunions (Q-RO (b)), extraction et publication (Q-RO-IA), partage (Q-RO-SH), documents liés (Q-DES-DOC) — fiche
    `uc08-visibilite` §3.6 ; conception et code du tour 1 : `785839a7`. L'exception unique ne vaut que pour une action que le compte lit
    (UC08-DESIGNE-LIT) : `designatedIn` n'est donné par l'appelant qu'à cette condition. » ;
  - **`PartialWriteCall`** = `{ method: string; nature: AccessNature; always: boolean; targetProjectId: string; designatedIn: string | null }`
    — `designatedIn` : projet de l'élément enregistré visé (la cible elle-même) sur lequel le compte est désigné **et qu'il lit**, calculé
    par RO-2 **pour toute méthode dont la cible a un objet** (m1) ; `null` sinon ;
  - **règles** : 1. `nature === 'read'` ou `always` → `pass: 'not_write'` ; 2. `designatedIn !== null && designatedIn === targetProjectId &&
    DESIGNATED_WRITES.has(method)` → `pass: 'designated'` ; 3. refus `designated` si `designatedIn === targetProjectId`, sinon `read_only` ;
  - **textes** [P, apostrophes typographiques, préfixe commun] : `read_only` « Lecture seule : votre compte ne lit qu’une partie de ce
    projet. » ; `designated` « Sur une action de ce projet où vous êtes désigné·e, votre compte, qui ne lit qu’une partie de ce projet, peut en
    modifier les champs et en changer l’état ; toute autre écriture lui est refusée. » ; aperçu `partial` : « Lecture seule : votre compte ne
    lit qu’une partie de ce projet ; permise seulement sur les actions où vous êtes désigné·e et que vous pouvez lire (modifier, changer
    l’état). » ;
  - **aperçu** : `null` pour une lecture, une méthode « toujours » ou une cible `workspace` ; `partial` (classe `designated`) pour
    `DESIGNATED_WRITES` ; `denied` (texte `read_only`) sinon.
- **Essais** (l'essai de RO-1 est réécrit ; « capable d'échouer » = la mutation nommée le fait échouer) :
  - lecture et `always` : aucun refus ;
  - `items.update`, `items.transition` avec `designatedIn` = projet de la cible → passent ; **`designatedIn` = un autre projet → refus
    `read_only`** (B1 ; mutation : égalité de projet retirée) ; `designatedIn` `null` → refus `read_only` ;
  - avec `designatedIn` = projet de la cible : `items.delete`, `items.restore`, `items.create`, `proposals.create`, `links.create`,
    `documents.importVersion` → refus `designated` (mutation : `items.delete` ajoutée à `DESIGNATED_WRITES`) — classe atteignable depuis que
    RO-2 calcule `designatedIn` pour toute cible à objet (m1 ; cas d'intégration au §3, RO-2) ;
  - reportés et UC08-RO-IMPORT, avec `designatedIn` `null` : `meetings.updateNotes`, `meetings.generateMinutes`, `meetings.rejectProposal`,
    `meetings.acceptProposal`, `proposals.accept`, `recordings.transcribe`, `recordings.extractActions`, `providers.run`,
    `recordingShares.publish`, `recordingShares.publishProposals`, `documents.generate`, `documents.syncExternal`, `imports.execute`,
    `connectors.run`, `connectors.apply` → refus `read_only` (mutation : liste `MEETING_WRITES` remise avec une règle qui la laisse passer) ;
  - administration et écriture du projet (note du constructeur de RO-1) : `connectors.setSecret`, `access.assign` (nature `admin`),
    `projects.update` → refus `read_only`, `denied` dans l'aperçu ;
  - textes des refus et de l'aperçu fixés mot pour mot (R-21, R-51) ;
  - **cohérence, énoncé unique** : pour chaque règle `R` de `buildRules(API_MODULE_PARAMS)` de nature `write` ou `admin`, non « toujours », de
    cible autre que `workspace`, `E(R)` = classes de passage sur toutes les combinaisons de `designatedIn` (`null`, projet de la cible, autre
    projet) ; `partialWritePreview(R)` vaut `denied` si `E(R)` est vide, `partial` avec `E(R)` sinon ; **aucune combinaison ne rend
    `pass: 'not_write'`** (note du constructeur) ; `null` pour toute autre règle — l'exemple de cible d'espace `providers.test` est
    commenté par [D UC08-TEST-ASSIST] ;
  - **liste exacte des capacités « partielles »** : `['items.transition', 'items.update']` (la décision) ; les comptes (89 au catalogue, 87
    refusées) ne sont donnés qu'en valeur de sonde, jamais en assertion ;
  - **`EXTRACTION_SEND`** : `{ method: 'providers.run', topLevelMethod: 'recordings.extractActions' }`, exporté (garde de l'importateur
    d'E2-b ; mutation : constante retirée → `npm run typecheck` échoue sur `providers/service.ts`).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`src/core/access/**`, zone IDENTITE).
  **Estimation** : 1 à 2 h.

#### REGEN : génération d'un document réservée au compte qui lit chaque élément repris (UC08-REGEN), pour tout compte — prête dès l'attribution C-3

- **UC.** UC-08 (M1-h), UC-25 (génération depuis les données de référence), UC-36 ; [D] UC08-REGEN : « celui qui génère le CDC complet doit
  tout voir ». Fermeture de la relecture du tour 2, majeur 1.
- **Traduction** [P, consigne de la session UC08 au tour 3] : la **régénération** (`documents.generate` avec `documentId`) et la
  **génération qui remplit un modèle avec les objets du projet** (`documents.generate` sans `documentId`, création d'un document) ne sont
  permises qu'au compte qui **lit chaque élément que le modèle reprend** ; à défaut d'un calcul sûr de ces éléments (version du modèle ou
  correspondances illisibles), qu'au compte qui lit **tous** les éléments vivants du projet et sa fiche. Le prédicat est « lit chaque
  élément », jamais « portée `entire` » ni « lit tout l'espace » ; il vaut **pour tout compte** en mode équipe (`partial`, `entire`, `none`,
  invité), pas seulement pour le compte partiel. Mode individuel : inchangé. Jamais au rejeu reçu (`attachmentCheckedHere`,
  `core/proposals.ts` l. 112), par principe, bien que `documents.*` ne soit pas rejoué (§2.5).
- **Mécanisme vérifié** [V] : `generate` (`documents/service.ts` l. 1682) prend la dernière version publiée du modèle, construit le
  contexte avec **tous** les éléments vivants du projet (`dataContext` l. 1400-1409, appelé l. 1737) et le modèle de rendu
  (`buildRenderModel` l. 1738), puis écrit le fichier (l. 1741-1744) et la version, sans aucune décision de lecture. `access/service.ts`
  ne filtre pas la réponse de `generate` sur ce point et `readsEveryItem` (l. 1829) n'y est pas appelé ; le seul refus voisin est celui de
  l'aperçu avec les données d'un projet (`filterModuleView`, l. 1227-1239), réservé à qui lit tout l'espace (`readsEveryItem(account, null)`,
  l. 1130) — plus large que nécessaire, limite écrite par son auteur. Le module des documents décide déjà des lectures à blanc avant
  d'écrire pour `applyDivergence` (`checkServiceWrite` de `projects.get` et `items.get`, cible typée sans objet pour un élément introuvable,
  l. 2552-2578, 2627) : REGEN reprend ce mécanisme, sans contrat nouveau.
- **Éléments repris** (déduits des correspondances de la version utilisée et du contexte de la génération, comme `buildRenderModel`) :
  - la **fiche du projet**, si une correspondance simple lit `project.*` (nom, code, description, méthode, champs ; `parseSource`,
    `sources.ts` l. 76) → « Lire un projet » (`projects.get`) sur le projet ;
  - le **document** lui-même, si une correspondance lit `doc.*` → `items.get` sur le document (pour une création : l'élément créé dans la
    transaction) ;
  - pour chaque liste, **tous les éléments vivants du type listé** dans le projet, quel que soit le filtre `open`/`closed` (`listItems`,
    l. 344-353 : le filtre lit l'état de chacun ; un élément écarté dirait son état par son absence) → `items.get` sur chacun ;
  - tout élément **désigné par un champ « référence »** lu par une correspondance (fiche, document ou colonne : `fieldText`, l. 270-275,
    rend « réf. — titre ») → `items.get` sur lui ; identifiant inconnu : cible non résolue, comme `items.get` ;
  - les données de génération (`generation.*`) : rien.
- **Décision** : chaque lecture est décidée **à blanc** (`session.checkServiceWrite`, méthode de lecture, aucune écriture ni trace), pour le
  compte de l'appel, avec l'opération `document` (même construction qu'`applyDivergence`, l. 2507-2513) : même décision qu'un appel direct
  de cette lecture, permissions dérivées comprises (`authorizeServiceWrite` l. 610-614). **Raccourci de charge** : pour chaque type listé,
  une décision `items.get` sur la cible typée sans objet (`{ projectId, typeKey }`), accordée seulement à une lecture sans condition de tout
  le type dans ce projet (type, projet ou espace ; une règle « @moi » ou une portée objet ne la couvrent pas, l. 2552-2556) : aucun élément
  de ce type n'est alors décidé un par un.
- **Où** : dans `generate`, dans la transaction, juste après `buildRenderModel` (l. 1738) et **avant le premier fichier écrit** (l. 1741) :
  un refus annule la transaction (document créé compris) ; aucun fichier, aucune version, aucun événement.
- **Refus** [P] : `FORBIDDEN`, message unique quel que soit l'élément illisible (ni titre, ni référence, ni nombre) : « Génération refusée :
  le modèle reprend des éléments que le compte « X » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu'il
  reprend. Demandez cette lecture à une personne qui gère les droits de l'espace. » ; détails `{ capability: 'documents.generate', reason:
  'generation_unread' }`. Décision à blanc : non tracée au journal des refus (comme `applyDivergence` et E2-b ; limite, §2.8).
- **Hors de REGEN** : l'aperçu d'un modèle avec les données d'un projet garde son refus (qui ne lit pas tout l'espace) ; `meetings.generateMinutes`
  n'est pas une génération de modèle (R1, §2.8) ; `documents.divergences` reste filtré par `filterDivergences` ; le remplissage d'une partie
  d'un document (UC08-REGEN, seconde moitié) reste reporté (§3.6).
- **Fichiers** : `src/backend/modules/documents/service.ts` (`generate` et une fonction privée nouvelle) ; `tests/integration/acces-generation-lecture.test.ts`
  (nouveau, hors des essais `documents*` de la zone SD). Aucun contrat, aucune migration, aucun écran (`GenerateDialog.tsx` l. 33 affiche
  l'erreur par le chemin commun). Guides : la clause de REGEN est écrite par RO-2 (point 4, `<état de REGEN>`) ; si REGEN est intégrée
  après RO-2, elle demande un tour de `docs/guide/**` pour passer cette clause à « intégré, non vérifié de bout en bout » (C-21).
- **Responsable de zone** : `src/backend/modules/documents/**` est la zone de la session **SD** (registre l. 88). **Attribution C-3 à
  demander** à la coordination avec l'accord de SD : la fonction `generate` de `documents/service.ts` et une fonction privée nouvelle, pour
  la tranche `uc08-REGEN`, inscrite dans la file de `documents/service.ts` de la fiche SD v18 (`T2b → T2c → T2 → T3 → …`, aucune tranche en
  construction) **avant `sd-T2`**, et une ligne `documents/service.ts` créée dans la table « ordre de passage » du registre (C-21). À
  défaut, SD construit REGEN sur cette spécification.
- **Lancement** : prête dès l'attribution C-3 (aucune dépendance aux autres tranches UC08 ; aucun fichier partagé avec une tranche en
  construction [V : P-8, §1.6]).
- **Essais** (`acces-generation-lecture`, mode équipe, méthode `noteMethod` et modèle « Note » de `tests/fixtures/documents/method.ts`
  (`NOTE_BINDINGS` : fiche, document, liste des actions ouvertes) ; action « SECRET-REGEN » créée après la première génération ; « rouge »
  : échoue avant REGEN ; chaque refus vérifie `reason: 'generation_unread'`, l'absence de version ou de document de plus, relue par
  l'administratrice, et l'absence de « SECRET-REGEN » dans l'aperçu du document) :
  - **rouges** [V : sonde, §1.5] : **Zed** (« Lire un projet », lecture et écriture des notes ; portée `entire` : le compte de la relecture
    du tour 2) — régénération refusée ; **Wno** (écrit les notes, ne lit rien ; portée `none`) — refusée ; **Zcr** (« Lire un projet », lit
    les notes, écrit tout l'espace) — **création** refusée, aucun document créé ; **Rul** (lit les actions sous « @moi », une action ne le
    nomme pas) — refusée ; **RulF** (comme Rul, l'action qui ne le nomme pas est **terminée**, hors de la liste « ouvertes ») — refusée ;
    **Ref** (lit tout sauf le type décision ; une colonne « référence » d'une action listée désigne une décision) — refusée (méthode d'essai
    étendue d'un champ « référence » au besoin) ;
  - **gardes** : **Lea** (lit tout l'espace, écrit les notes) — acceptée, document complet ; **Typ** (« Lire un projet », lit les types note
    et action **sans règle**, sans lire tout l'espace) — acceptée : le prédicat n'est ni « portée `entire` » ni « tout l'espace » ; **Lcr**
    (lit et écrit tout) — création acceptée ; mode individuel — inchangé (aucun cas de rejeu : `documents.*` n'est ni capté ni rejoué,
    §2.5) ;
  - **mutations** : prédicat « portée non partielle » (`accountReach !== 'partial'`) → Zed passe ; prédicat « lit tout l'espace » (celui
    de l'aperçu, `readsEveryItem(account, null)`) → Typ refusé ; filtre de la liste appliqué avant la
    décision (seuls les éléments rendus) → RulF passe ; raccourci par type accordé à une permission à règle → Rul passe ; références non
    suivies → Ref passe ; décision placée après l'écriture du fichier → « aucune version de plus » échoue ; message qui nomme l'élément →
    l'assertion du message unique échoue ;
  - **charge** : 1 500 actions listées, lecteur sous règle nommé dans toutes (une décision par élément) : génération acceptée sous 5 s [P :
    borne ; sonde : 0,7 à 0,9 s pour 1 503 lectures à blanc, 0,9 s sans REGEN] ; lecteur sans condition : au plus une décision par type
    listé, plus la fiche et le document (compteur ; mutation : raccourci par type retiré → compteur rouge) [V : 3 lectures pour Lea].
- **Effets sur les autres essais** [V : sonde, §1.5] : aucun des 22 fichiers qui appellent `documents.generate` ne change (249 sur 249) ;
  `acces-fuites-imports-apercu.test.ts` est modifié par SEC (non intégrée) : à rejouer sur sa version. Dans l'essai de RO-2, le refus de
  `documents.generate` à Zoé (partielle) doit rester celui de RO-2 (`readOnly: true`), et non celui de REGEN.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 2 à 3,5 h.

#### LIRE : lire pour modifier, pour tout compte (UC08-E1-LIRE) — en file (`access/service.ts` : après FRR)

- **UC.** UC-08 (M1, constat E1), UC-36 ; [D] **UC08-E1-LIRE** (l. 217) : « même règle que pour Zoé, on ne modifie que ce qu'on peut lire ;
  Wil est refusé tant que ses rôles ne lui donnent pas aussi la lecture ; aucune fuite, une petite tranche de plus. » ; UC08-DESIGNE-LIT
  (même règle pour la personne désignée). Ferme le constat E1 (§1.8), laissé jusqu'ici à la coordination (C-11).
- **Règle** [P, traduction] : en mode équipe, pour **tout compte**, une écriture ou une administration (nature autre que `read`) **dont la
  cible résolue est un élément enregistré** (`target.objectId` tel que `lookup.item(objectId)` existe) n'est accordée que si **la décision
  ordinaire de lecture de cet élément** l'est aussi : `decideFor('items.get', target, account).allowed` (`access/service.ts` l. 733 à
  `f959094f`, l. 735 après FRR), même cible `item()` que `items.update`, sans permission dérivée (invité, copie). **C'est le prédicat de la
  condition (d) de RO-2 (UC08-DESIGNE-LIT)** : LIRE le pose une fois, pour tous ; RO-2, qui vient après, n'a plus à le refaire (§3, RO-2).
  Jamais au rejeu reçu (le point fait foi) ; mode individuel inchangé ; méthodes « toujours » et lectures hors de la règle.
- **Où** : (1) `check()`, après la décision ordinaire accordée, les permissions dérivées et les fichiers sources, avant
  `if (decision.allowed) return;` (l. 823 à `f959094f`, l. 825 après FRR), avant la garde de RO-2 ; (2) `authorizeServiceWrite`
  (l. 598-631, l. 600-633 après FRR), après une décision de service accordée, pour une cible d'élément enregistré, hors rejeu reçu — les
  écritures de service (report d'un écart, import, connecteur, extension, assistant) suivent la même règle.
- **Ce qui est couvert** (cibles résolues sur un élément) : `items.update`, `transition`, `delete`, `restore` ; les écritures de module dont
  la cible est l'élément (`meetings.*` sur `meetingId`, `documents.*` sur `documentId`…) ; `proposals.*` dont la cible est l'élément visé
  par la proposition (règle `proposal`, `targets.ts` l. 161-172 : refermant aussi P4 de FRR, `proposals.reject` qui rendait à Rex la
  proposition MAJFZQ avec `expected` et `baseRev`). **Hors de la règle** : la création (aucun élément enregistré : `newItem`, `project()`),
  `links.delete` et `meetings.acceptProposal` (cible `entity()` d'un identifiant qui n'est pas un élément), les cibles d'espace.
- **Refus** [P] : `FORBIDDEN`, détails habituels de `check()` (`capability`, `label`, `account`, `projectId` masqué, `objectId`) plus
  `readRequired: true` ; message : « Modification refusée : le compte « X » ne peut pas lire cet élément ; on ne modifie que ce qu'on peut
  lire. Demandez la lecture à une personne qui gère les droits de l'espace. » ; trace `recordDenial` ; le gestionnaire n'est pas appelé :
  **rien n'est rendu**. Service : `{ allowed: false, message, details: { capability, account, operation, readRequired: true } }`.
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, une fonction `readsTarget` réemployée par RO-2) ;
  `tests/integration/acces-lire-pour-modifier.test.ts` (nouveau) ; essais existants adaptés (table ci-dessous). Aucun contrat, aucune
  migration ; guides : une clause, écrite par RO-2 (point 4, `<état de LIRE>`), ou un tour de `docs/guide/**` si LIRE vient après RO-2.
- **Lancement** : file d'`access/service.ts` : `uc08-FRR` → **`uc08-LIRE`** → `uc08-FIP-a` → `uc08-RO-2` → … [P : à inscrire par la
  coordination, C-21 ; LIRE, courte, ferme une fuite et donne à RO-2 son prédicat (d)] ; C-3 de `access/**` à COORD pour `uc08-LIRE`,
  comme pour les autres tranches UC08 de ce fichier (§4.3).
- **Essais** (`acces-lire-pour-modifier`, mode équipe ; « rouge » : échoue avant LIRE ; chaque refus vérifie `readRequired: true`,
  l'absence de tout contenu de l'élément dans la réponse d'erreur, et l'élément inchangé, relu par l'administratrice) :
  - **rouges** [V : sonde `e1`, §1.5] : **Wil** (écrit le type action, ne lit rien ; portée `none`) : `items.update`, `items.transition`,
    `items.delete` d'une action dont la description contient « SECRET-E1 » → refusés (avant LIRE : modification acceptée, description rendue) ;
    **WilP** (« Lire un projet » et écriture des actions, sans lecture des actions ; portée `entire`) → refusé ; **Rémi-D** (lit le seul type
    réunion, écrit les actions, désigné ; UC08-DESIGNE-LIT) → refusé [V : `designe-Remi`] ; **WilR** (lit les actions sous « @moi », écrit le
    type action) : une action qui ne le nomme pas → refusée ; **Wo** (écrit les réunions sans les lire) : `meetings.updateNotes` → refusé ;
    **écriture de service** : `session.checkServiceWrite` d'une opération « import » de Wil, `items.update` d'une action → `{ allowed: false,
    readRequired: true }` ;
  - **gardes** : **Lea** (lit tout l'espace, écrit les actions) : modification acceptée, réponse complète [V] ; WilR sur une action qui le
    nomme : acceptée ; **Carla** (« @moi », désignée, partielle) : acceptée (garde aussi de RO-2) ; création d'une action par Wil (aucun
    élément enregistré) : inchangée ; mode individuel : inchangé ; rejeu reçu d'une écriture de Wil acceptée par le point : appliqué ;
  - **mutations** : garde retirée → Wil passe ; prédicat « lit le projet » (`projects.get`) au lieu de l'élément → WilP passe ; lecture
    décidée sur la cible typée sans sujet → WilR (action qui le nomme) refusée, la garde échoue ; permissions dérivées comptées → cas « Wil
    invité d'une réunion qui a produit l'action » passe ; point (2) retiré → l'écriture de service est accordée.
- **Essais existants qui passent au rouge** [V : suite complète sous la garde, arbre détaché de `07acc3c9`, §1.5] : E1RES
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 1,5 à 3 h.

#### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions produites, 10A sur le poste détenteur — en file (après LIRE)

- **UC.** UC-30, UC-08 (M1-g) ; [D] 10A, Q-14, Q-DOC (a).
- **Lancement** : FRR et LIRE intégrées (file d'`access/service.ts` : `uc08-FRR` → `uc08-LIRE` → **`uc08-FIP-a`**) ; `sd-T2c` intégrée [V] ; C-3 avec SD pour
  `documents/{index,managed}.ts` ; `types.ts` en série avec `sd-T1d`, CF-R, CF5 au moment A.
- **Règle** [P] : la permission dérivée « invité » couvre la réunion, ses pièces jointes et ses documents produits ; pour une décision ou une
  action produite, elle ne s'applique que si la portée du compte est autre que `partial`.
- **Fichiers** : `src/backend/modules/types.ts` (`guestRelation`, `ManagedDocumentPorts`, `BackendModule.managedDocuments?`) ; nouveau
  `src/backend/modules/documents/managed.ts` ; `documents/index.ts` ; `meetings/guests.ts` ; `access/reach.ts` ; `access/service.ts` ;
  essais `tests/unit/acces-relation-invite.test.ts`, `tests/integration/documents-geres.test.ts` (nouveaux), `acces-canaux-reunion` (B5, B5d),
  `acces-fuites-preparation-divergences.test.ts` si FRR l'a laissé à adapter, essai « invité relié » adapté (C-10).
- **Essais** : rouges — Bea et Cara (invitées partielles) refusées sur la décision produite ; gardes — Gil et un invité `entire` accordés ;
  égalité du port avec `docContext` (`documents/service.ts` l. 1422) sur tous les objets d'un projet d'essai ; B5d (document produit remis).
  Mutations : permission dérivée sans regarder la portée (état de la tête) → Bea, Cara ; port qui s'écarte de `docContext` → égalité ; document
  produit retiré → B5d.
- **Modèle et effort** : Opus 5.5, xhigh. **Estimation** : 3,5 à 5 h.

#### RO-2 : lecture seule imposée par le noyau au compte de portée `partial` (exception unique) — en file (après FIP-a, LIRE et RO-1s)

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), Q-DES-W (b) (exception), UC08-DESIGNE-LIT, UC08-MOI-PARTIEL, UC08-SIMPLIFIER,
  UC08-RO-IMPORT, UC08-TEST-ASSIST, Q-AP-ADM.
- **Lancement** : file d'`access/service.ts` : `uc08-FRR` → `uc08-LIRE` → `uc08-FIP-a` → **`uc08-RO-2`** ; RO-1s et LIRE intégrées ; ACC-1a et
  E2 intégrées [V] ;
  E2-b intégrée de préférence (sinon RO-2 rejoue `acces-rattachement-envoi` à l'intégration d'E2-b) ; première de la file `docs/guide/**`.
  N'attend ni RJ ni REGEN : son texte des guides et ses essais tiennent compte de leur état.
- **Prédicat** : compte (de l'appel, ou de l'opération de service) dont `reachFor(account, projectId)` vaut `'partial'` (`access/service.ts`
  l. 2330) sur le projet de la cible résolue ; mode équipe ; hors rejeu reçu ; cible d'espace hors prédicat (`providers.test` [D
  UC08-TEST-ASSIST], assistant Administration [D Q-AP-ADM]). **Mémorisé par (compte, projet, opération)** (relecture du tour 2, majeur 3) :
  l'opération est `callInfo().operationId` (l'appel de premier niveau, partagé par ses appels imbriqués et par les décisions à blanc qu'il
  fait faire) ; le mémo est remis à zéro quand l'opération change ou quand l'état des droits est relu (`invalidate`, l. 484 ; objet rendu
  par `load`, l. 551) ; hors opération (`operationId` `null` : appel direct de `checkServiceWrite` par un essai, opération de service lancée
  hors du dispatcher), aucun mémo. Raison [V] : `reachFor` parcourt les permissions et les règles de lecture du catalogue ; l'analyse d'un
  connecteur appelle `authorizeServiceWrite` une fois par ligne ; sans mémo, R5n7 passe de 3,2 à 92,4 s pour un compte **non partiel**
  (le coût est celui du seul calcul) ; avec le mémo, 3,3 s et 6 calculs du prédicat pour les deux cas (§1.5).
- **Exception (`designatedIn`)**, calculée **pour toute méthode précisée dont la cible a un objet** (m1), pour un compte du prédicat, après
  une décision ordinaire accordée : `item = this.lookup.item(target.objectId)` ; `designatedIn = item.projectId` si **(a)** `item` existe,
  **(b)** `item.projectId === target.projectId` (B1), **(c)** `designatedOn(item, account.name, this.s.projects.methodOf(this.s.projects.get(
  item.projectId)))` (ACC-1a), **(d)** la cible est lue par la décision ordinaire — `readsTarget` de LIRE (`decideFor('items.get', target,
  account)`, sans permission dérivée) [D UC08-DESIGNE-LIT, UC08-E1-LIRE] ; sinon `null`. **Même prédicat que LIRE**, qui l'impose déjà à
  tout compte avant la garde de RO-2 : avec LIRE intégrée, (d) ne refuse rien de plus et n'est gardée que pour que `designatedIn` dise
  exactement la décision (aperçu, texte `designated`). `partialWriteRefused` de RO-1s ne laisse passer que `items.update` et
  `items.transition` avec `designatedIn` égal au projet de la cible ; une autre écriture sur cette action reçoit le texte `designated`.
- **Comportement** :
  1. **`check()`** : après la décision ordinaire, les permissions dérivées et les fichiers sources (avant `if (decision.allowed) return;`,
     l. 823), si la décision est accordée et le prédicat vrai : `partialWriteRefused({ method, nature, always, targetProjectId:
     target.projectId, designatedIn })` ; refus `FORBIDDEN`, message de RO-1s, trace `recordDenial` (l. 828), **détails habituels de
     `check()`** — `capability`, `label`, `account`, `projectId` (masqué hors de la liste du compte, `shownName`/`visible`, l. 761-762),
     `objectId` si le projet est montré (l. 830-836) — **plus `readOnly: true`** (m8). Rien n'est exécuté ni rendu : le gestionnaire n'est
     pas appelé ;
  2. **`authorizeServiceWrite`** (l. 598-631) : **même règle** pour le compte de l'opération, après une décision de service accordée
     (l. 626), hors rejeu reçu ; refus `{ allowed: false, message, details }` : message de service ordinaire (« Écriture refusée pendant
     <opération> : » suivi du texte de RO-1s, nom de projet masqué comme l. 627-629), **détails habituels de `decideServiceWrite`** —
     `capability`, `account`, `operation` (`service-writes.ts` l. 37-41) — **plus `readOnly: true`**. Ce point n'est pas une simple défense
     en profondeur (le tour 2 le disait inatteignable, à tort) : il est atteint par les décisions à blanc des analyses d'import et de
     connecteur, des modules (`decidedForCaller`, `core/proposals.ts` l. 160, règle 3 d'E2 ; `applyDivergence`) et des essais, et c'est le
     seul verrou des effets dans un projet d'une écriture de cible d'espace (`extensions.run`, `backup.restore`…, relecture du tour 2, §4) ;
  3. **aperçu** (`effective`, l. 3197) : pour un projet où le compte est `partial`, chaque capacité d'écriture accordée prend la décision et
     l'explication de `partialWritePreview` ; `ACCESS_NOTICES` (l. 103) gagne la ligne [P] « Un compte qui ne lit qu’une partie d’un projet
     y est en lecture seule, sauf pour modifier les champs et l’état d’une action de ce projet où il est désigné et qu’il peut lire ; les
     écritures de ses réunions, l’assistant, le partage des enregistrements, les documents liés et les modes d’accès des personnes désignées
     sont reportés après la première version. » ;
  4. **guides** (absorbe T8-c) — cellule UC-08 des deux guides, texte exact [P, essayé par `sonde-guides-ro2-t3.mjs`, §1.5] :
     - « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) » devient « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19 ; revues le 2026-10-20 par
       UC08-SIMPLIFIER, UC08-MOI-PARTIEL, UC08-RO-IMPORT, UC08-DESIGNE-LIT, UC08-E1-LIRE, UC08-REGEN, UC08-RJ-TOUS, UC08-TEST-ASSIST,
       `DECISIONS.md`, 2026-10-20) » ;
     - **R1** (m2) : « « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et les faits clés
       actuels d’éléments qu’il ne lit pas » devient « « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion qui n’est pas
       de portée partielle, qui peut relire le titre et les faits clés actuels d’éléments qu’il ne lit pas (D-UC08-7) ; pour un rédacteur de
       portée partielle, il est reporté avec les écritures de sa réunion (UC08-SIMPLIFIER) » ;
     - « lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer à un compte de
       portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet »), sauf sur les actions où il est
       désigné (D-UC08-2, Q-PART) » devient « lecture seule du lecteur partiel : intégré, non vérifié de bout en bout sur le poste qui détient
       le projet, où le noyau l’impose à un compte de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire
       un projet », ou sous une règle « @moi », UC08-MOI-PARTIEL), avec une seule exception : sur une action de ce projet où il est désigné et
       qu’il peut lire, il en modifie les champs et en change l’état selon ses rôles (D-UC08-2, Q-PART, UC08-SIMPLIFIER, UC08-DESIGNE-LIT) ;
       il n’y importe aucun fichier et n’y lance aucun connecteur (UC08-RO-IMPORT) ; conseil : pour qu’un rédacteur tienne une réunion, lui
       donner « Lire un projet » sur ce projet, ce qui le sort de la portée partielle (Q-PART) » — **c'est la recommandation d'usage du §2.8,
       portée par RO-2** (m3) [V : `projects.get` sans règle donne la portée `entire`, `reach.ts` l. 54-83 ; sonde `regen-Zed`] ;
     - le segment de T8-b qui va de « un rédacteur de réunion à portée partielle garde les écritures de sa réunion selon ses rôles » à
       « refus de la supprimer et de créer un élément : conçu, non disponible » devient « reportés après la première version
       (UC08-SIMPLIFIER), décidés mais non construits pour un compte de portée partielle : les écritures de sa réunion et le rejet de ses
       propositions (Q-RO), l’extraction et la publication des actions par l’assistant (Q-RO-IA), le partage des enregistrements (Q-RO-SH),
       les documents liés à une action désignée (Q-DES-DOC, UC08-RELIRE-DOC) et le remplissage d’une partie d’un document (UC08-REGEN) ;
       jusque-là, ces écritures lui sont refusées comme toute autre, l’acceptation d’une proposition comprise (Q-RO) ; rejet d’une proposition
       d’une réunion par toute personne qui peut modifier cette réunion sans être de portée partielle (UC08-RJ-TOUS) : <état de RJ> ;
       le test de connexion d’un assistant réglé pour l’espace ne touche aucun projet : hors de la lecture seule, selon les rôles dans
       l’espace (UC08-TEST-ASSIST) ; génération d’un document depuis un modèle, nouveau document ou nouvelle version, réservée au compte qui
       lit chaque élément que le modèle reprend, quel que soit ce compte (UC08-REGEN) : <état de REGEN> ; modification d’un élément réservée
       au compte qui peut le lire, quel que soit ce compte (UC08-E1-LIRE) : <état de LIRE> », où `<état de RJ>`, `<état de REGEN>` et
       `<état de LIRE>` valent « intégré, non vérifié de bout en bout » si la tranche est intégrée, « conçu, non disponible » sinon ; une tranche
       intégrée après RO-2 prend un tour de `docs/guide/**` pour passer sa clause (registre l. 578) [V : les deux états essayés, 46 sur 46] ;
     - « accès des personnes désignées : conçu, non disponible ( » devient « accès d’une personne désignée qui ne lit pas l’action (trois
       modes) : reporté après la première version (UC08-SIMPLIFIER), conçu, non disponible ( » ;
     - `guide-limites-uc08.test.ts` : le cas R1 (l. 42-45) est étendu (« qui n’est pas de portée partielle », report du rédacteur partiel) ;
       les attentes de T8-b sur la clause Q-RO, Q-RO-IA, Q-DES-W et la lecture seule « conçu, non disponible » (cas l. 46-51, 59-66, 67-75)
       sont remplacées par les seize attentes et les sept cas négatifs de `sonde-guides-ro2-t3.mjs`, dont `not.toMatch(/ce qui reste
       permis/)`, `not.toMatch(/garde les écritures de sa réunion/)`, `not.toMatch(/reportés après la première version[^;]*: intégré/)`,
       `not.toMatch(/reste ouvert à tout rédacteur de la réunion, qui peut/)`, `not.toMatch(/où il est désigné, il en modifie/)` [V : 36
       fausses à la tête, 46 sur 46 avec le texte, six mutations attrapées ; §1.5].
- **Capacités retirées** : la table du §1.3.1. **Inchangés** : comptes `entire`, `none`, invités ; mode individuel ; lectures ; « toujours » ;
  cibles d'espace ; rejeu reçu ; `accountWritesInProject` (§1.7).
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, `effective`, `ACCESS_NOTICES`, mémo du
  prédicat) ; guides (trois fichiers) ; `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau) ; `tests/integration/acces-canaux-reunion.test.ts`
  (C7b, C8, C10 réécrites, §3.4) ; **essais existants qui passent au rouge** — sonde du relecteur du tour 2 (`check()` et
  `authorizeServiceWrite`) reprise et rejouée au tour 3 avec le mémo et UC08-DESIGNE-LIT (§1.5) ; chacun est adapté par RO-2 avec
  l'attribution de son fichier (C-3) et l'annonce P-6 à son responsable, sauf mention contraire :

  | Fichier (responsable) | Cas rouges sous RO-2 | Cause | Adaptation, par qui |
  |---|---|---|---|
  | `tests/integration/acces-fuites-preparation-divergences.test.ts` (COORD, chantier `fuites-preparation-divergences` intégré ; FRR le modifie) | 16 sur 39 [V à `37b7e14a` et sur la version de FRR, `93c63c87`] | comptes `partial` (Red, Wri, Wpj, Cel, Pre, Typ, Rul : `documents.applyDivergence`, `documents.syncExternal` ; Rui, Gus : `meetings.addAgendaPoint`, `updateNotes`, `createProposal`) refusés par RO-2 avant le filtre ou le refus du module que le cas vérifie | **RO-2** : portée qui n'est pas `partial` là où le cas porte sur le module (portée `none` pour un rédacteur sans lecture, « Lire un projet » sinon), sans changer ce que vérifie le cas ; un cas « compte partiel : refus de lecture seule, `readOnly: true` » par méthode |
  | `tests/integration/acces-canaux-reunion.test.ts` (FRR ; essai partagé, un responsable à la fois, C-8) | **6 sur 34** [V : arbre de `93c63c87`] : C1, C3, C4-C4b-C5, C6a, C8, D1 | Rémi (lit et écrit le type réunion : `partial`) : ses écritures de réunion (`updateNotes`, `setMeetingType`, `addAgendaPoint`, `updateAgendaPoint`, `createProposal`, `addParticipant`, `generateMinutes`) sont refusées par RO-2 avant le filtre de FRR que ces lignes vérifient | **RO-2** : C1, C3, C4-C5, C6a et D1 passent à un rédacteur qui n'est pas de portée `partial` (Rémi reçoit « Lire un projet » : le filtre de FRR s'applique toujours, il ne lit pas les actions ; D1 : R1 pour un rédacteur non partiel) ; C8 devient « refus de lecture seule » (déjà prévu, §3.4) ; une ligne « Rémi partiel : refus de lecture seule » par canal ; la revue vérifie que les mutations de FRR (N1 à N12, X1 à X7) restent rouges |
  | `tests/integration/acces-rattachement-reunion.test.ts` (COORD, essai d'E2 ; adapté par E2-b avec l'accord de la session UC08) | **10 sur 21** à `5be81fe9` [V] : l. 154 (Tia), 211 (gardes de Rémi), **224 (garde Gus d'E2, opération « assistant », refus par `authorizeServiceWrite`)**, 303 (chaîne rev12, Lia), 349 (Lia, règle 2), 370 (gardes de Rémi-L), 383 (`to_id` absent, Lia), 405 (ligne corrompue, Lia et Wil), 449 (garde AUTRE, Lia), 469 (réunion encore typée, Lia) | Tia, Lia, Rémi, Rémi-L, Gus sont de portée `partial` (l. 100-126) : RO-2 refuse avant la règle d'E2 que le cas examine | **RO-2** : chaque compte partiel reçoit une portée qui n'est pas `partial` en gardant la permission qu'E2 examine (Tia, Rémi, Rémi-L, Lia : « Lire un projet » ; **Gus : « Lire un projet » en plus de sa portée objet sur Copil**, qui reste celle que la règle 3 décide) ; cas ajoutés « Lia partielle : refus de lecture seule » et « Gus partiel : refus de lecture seule, opération « assistant », `readOnly: true` » ; la revue indépendante de RO-2 vérifie que chaque cas d'E2 reste rouge sous sa mutation (`assertLinkKindCreatable`, `assertProducedByRemovable`, `assertCitableSource`) **et que la mutation M8 de la relecture d'E2-b (règle 3 sautée dans l'opération « assistant ») reste tuée par le cas Gus** |
  | `tests/integration/acces-resume-projet-partiel.test.ts` (COORD, chantier `acces-resume-projet` ; T1a l'adapte ensuite) | **1 sur 17** : l. 247 (charge), assertions `serviceWrite('action')` « accordé » l. 271, 283, 299, 305 | Tiw (lit et écrit le seul type action sur Beta : `partial`) ; `checkServiceWrite` appelé directement, opération « import » | **RO-2** : l'écriture accordée du cas de charge est portée par un compte non partiel (écrit le type action sur Beta sans le lire, portée `none`), ce que le cas mesure (aucun nom masqué résolu pour un accord) restant identique ; cas ajouté « Tiw : refus de lecture seule, `readOnly: true` » |
  | `tests/integration/connectors-lecteur-partiel.test.ts` (**zone CF**) | 1 sur 1 (l. 32) | `connectors.run` de Coline, qui lit un objet du projet [D UC08-RO-IMPORT] | **CF** avant l'intégration de RO-2 (note ci-dessous), ou RO-2 avec annonce P-6 si CF n'a pas de tranche prête |
  | `tests/integration/connectors-references-uniques.test.ts` (**zone CF**) | 0 avec le mémo ; R5n7 (l. 327, deux modes) rouge sans lui (92,4 s, borne l. 347 : 30 s) | charge du prédicat seule (Bob, `entire`, aucun refus) | **aucune adaptation** : rejoué par RO-2 comme garde de charge (essais ci-dessous) |
  | `tests/integration/acces-rattachement-envoi.test.ts` (E2-b) | 0 (8 sur 8) [V] | — | aucune ; rejoué |
  | `tests/integration/access-recordings.test.ts`, `access-mission3.test.ts` (COORD, chantier K) | 0 (verts) [V : suite complète] | Tya et Obé (portée `partial`, limités à la réunion) : `recordings.extractActions` refusé par RO-2 avant le refus du module que le cas vérifie (M2R3-K-1 : préparer ou envoyer à un assistant reste une permission du projet) | aucune adaptation obligatoire ; la revue de RO-2 vérifie que le refus du module reste essayé par un compte **non partiel** (sinon RO-2 en ajoute un, annonce P-6) |
  | `tests/unit/guide-limites-uc08.test.ts` (COORD (S)) | 6 (l. 46, 59, 67, deux guides) ; l. 42 à étendre | texte de RO-2 | **RO-2** (point 4) |

- **Essais** (`acces-lecture-seule-noyau`, mode équipe ; « rouge » : échoue avant RO-2 ; chaque refus vérifie les détails habituels
  (`capability`, `label`, `account`, `projectId` masqué ou non selon la liste du compte) **et `readOnly: true`**) :
  - **Carla** (« @moi », UC08-MOI-PARTIEL ; désignée sur l'action A1 du projet Q, qu'elle lit par sa règle ; rôle qui écrit les objets de Q) :
    `items.update` (titre, champ, phase) et `items.transition` de A1 acceptés avant et après (garde [V : W2, `designe-Carla`] ; mutation :
    `DESIGNATED_WRITES` vidée) ; `items.delete` et `items.restore` de A1 : refusés avec **le texte `designated`** de RO-1s (rouges ;
    mutation : `designatedIn` calculé pour les seules `DESIGNATED_WRITES` → texte `read_only`, m1) ; `proposals.create` d'une modification
    de A1 : refusé (rouge) ; une décision de Q où elle est nommée (`decideur`, sans trait `action`) : `items.update` refusé (rouge ; mutation :
    prédicat sans la lecture sous règle) ; A1 dont elle retire son nom : modification acceptée, la suivante refusée (garde d'I-k) ;
  - **UC08-DESIGNE-LIT** : **Rémi-D** (lit le seul type réunion, écrit le type action ; désigné responsable de l'action A3, dont la
    description contient « SECRET-DESIGNE » ; `items.get` de A3 : `FORBIDDEN`) : `items.update` et `items.transition` de A3 → refusés,
    rien n'est rendu (ni titre ni « SECRET-DESIGNE », A3 inchangée) — **rouge de LIRE** (essai de LIRE), **garde ici** : le refus reste vrai
    avec RO-2 (`readRequired: true` de LIRE) [V : `designe-Remi` : accepté avant, élément entier rendu ; refusé sous la garde] ; variante :
    Rémi-D reçoit « @moi » sur le type action → la modification passe, `designatedIn` est son projet (garde : « l'administrateur lui donne
    la lecture » ; mutation : `designatedIn` calculé sans (c) → une action non désignée lue passerait, cas Tia rouge) ;
  - **B1** : Carla, désignée sur l'action B1 du projet P (où elle lit tout), partielle dans Q, rôle qui écrit les actions de Q :
    `items.update` d'une action A2 de Q où elle n'est pas nommée → refusé (rouge) ; un élément de Q relié à B1 par un lien `depends_on`
    écrit par elle depuis P (`core/links.ts`, `CROSS_PROJECT_LINK_KINDS`) : `items.update` refusé (rouge) [mutations : désignation cherchée
    sur le compte (une action quelconque où il est nommé) au lieu de la cible ; désignation suivie par les liens ; égalité de projet retirée
    dans RO-2 — chacune fait passer un de ces cas] ;
  - **Tia** (lit et écrit le seul type « action ») : `items.update` d'une action non désignée, `items.create` d'une action à son nom,
    `items.update` qui l'ajoute au responsable, `links.create` : refusés (rouges [V : RO1, RO2]) ;
  - **Rémi** (lit et écrit le type réunion) : `meetings.updateNotes`, `meetings.schedule`, `items.update` de Copil,
    `recordings.transcribe`, `meetings.generateMinutes` : refusés (rouges ; reportés, UC08-SIMPLIFIER) ;
  - **Max** (lit le seul type réunion, groupe `meetings` en écriture **sur le projet** : la décision ordinaire accepte le rejet comme
    l'acceptation, seule RO-2 les refuse) : `meetings.acceptProposal`, `meetings.rejectProposal` (MAXR) refusés, `readOnly: true` (rouges
    [V : RO2, `t2-RJ`] ; **mutation : prédicat vidé → les deux acceptés**) ; **Rémi** (écrit le seul type réunion),
    `meetings.rejectProposal` : **si RJ est intégrée avant RO-2**, refusé par RO-2 seule, `readOnly: true` (rouge ; mutation : prédicat
    vidé → accepté) ; **sinon** la décision ordinaire le refuse déjà, sans `readOnly`, et le cas n'est pas une garde de RO-2 (m7) : il est
    porté par l'essai de RJ ;
  - **Rexia** : `recordings.extractActions`, `providers.run` direct (sans source puis avec Copil), `recordingShares.publishProposals`
    refusés, aucune requête au fournisseur simulé (rouges [V : rev11b]) ;
  - **UC08-RO-IMPORT** : Carla, `imports.execute` d'un fichier sur Q, `connectors.run` et `connectors.apply` d'une connexion de Q :
    refusés (rouges) ; les mêmes par Basile (`entire`) : acceptés (gardes) ; **écriture de service** : `session.checkServiceWrite` d'une
    opération « import » de Carla sur Q (`items.create`) → `{ allowed: false, details.readOnly: true }`, même décision par une opération
    « connecteur » (rouges ; mutation : point 2 retiré → accordé) ;
  - **documents** : Zoé (lit et écrit le seul type `note`, documents gérés), `documents.generate` avec `documentId` : refusé **par RO-2**
    (`readOnly: true`, et non `generation_unread` de REGEN) (rouge [V : `zz-rev17-regeneration`]) ; `documents.importVersion`,
    `documents.syncExternal({ documentId })` : refusés (rouges) ;
  - **hors prédicat** : Rémi, `providers.test` (rôles dans l'espace) : accepté avant et après (garde [D UC08-TEST-ASSIST] ; mutation :
    prédicat appliqué aux cibles d'espace) ; **demande O-17 d'AP**, mot pour mot : « RO-2 rejoue `providers-admin-ask` (face Q-AP-ADM : compte
    de portée `partial` admis auprès de l'assistant Administration, aucune donnée de projet envoyée ni rendue) si elle est intégrée après T2
    des assistants. Si T2 vient après RO-2, T2 rejoue l'essai elle-même. » ;
  - **gardes de Q-PART (a)** : Basile (`entire`) et Pia (`none`) : `items.update`, `items.delete`, `meetings.updateNotes`, `providers.run`
    direct, `documents.setArchived` acceptés avant et après ; MaxE (lit tout) : écritures de la réunion acceptées ; **Rédac** (« Lire un
    projet », écrit le type réunion : le conseil des guides ; portée `entire` [V : `regen-Zed`, même forme]) : `meetings.updateNotes` et
    `meetings.generateMinutes` acceptés avant et après (garde du conseil, m3 ; mutation : prédicat « ne lit pas tous les types » au lieu de
    `partial` → refusé) ; mode individuel inchangé ;
  - **rejeu reçu** : une écriture de Tia acceptée par le point avant que sa portée devienne `partial` est appliquée sans `receivedFailed`
    (garde) ;
  - **charge** (majeur 3) : **R5n7** de `connectors-references-uniques.test.ts` (l. 327, deux modes, 5 000 lignes, borne existante
    `expect(ms).toBeLessThan(30_000)` l. 347) rejoué vert avec RO-2 [V sonde : 3,3 s avec le mémo] ; **mutation : mémo retiré → 92,4 s,
    rouge** [V] ; plus, dans `acces-lecture-seule-noyau`, un compteur des calculs de portée (espion sur `projectReach` ou compteur de
    l'essai) : une analyse de connecteur de 500 lignes par un compte partiel ne calcule le prédicat **qu'une fois** par (compte, projet)
    (mutation : mémo calculé à chaque décision → compteur rouge) ; « Lire un projet » donné à ce compte entre deux analyses : la seconde
    n'est plus refusée (mutation : mémo jamais remis à zéro, ni par l'opération ni par l'état des droits → seconde analyse encore refusée,
    rouge) ;
  - **aperçu** : Tia sur le projet : `items.update` « partielle » (texte de RO-1s), `meetings.updateNotes` et `proposals.accept` « refusées » ;
    Basile : aperçu inchangé (`toEqual`) ; refus expliqué, une ligne au Journal.
- **Notes à transmettre (P-9)** :
  - **CF** : [D UC08-RO-IMPORT] « sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur » : RO-2 refuse `connectors.run`
    et `connectors.apply` (cible `entity()`, `catalog.ts` l. 386, 395) à un compte de portée `partial` sur le projet de la connexion, et ses
    écritures de service ; la phrase de la fiche CF « Les écritures d'un connecteur restent soumises au noyau objet par objet » vaut pour les
    autres comptes ; `connectors-lecteur-partiel.test.ts` (Coline) passe au rouge : à adapter par CF avant l'intégration de RO-2, ou par
    RO-2 avec annonce P-6 ; **R5n7 de `connectors-references-uniques.test.ts` devient la garde de charge de RO-2** (aucune modification du
    fichier) ;
  - **SEC** (SEC-1, SEC-3, SEC-4) : RO-2 refuse `imports.execute` (`optProject('target.projectId')`, l. 344) et les écritures de service
    d'un import à un compte de portée `partial` sur le projet cible ; « la règle de SEC-3 reste vraie pour les autres comptes »
    (UC08-RO-IMPORT) ; l'import partiel conçu par SEC (SEC-3, SEC-4) ne vaut que pour un compte qui n'est pas en lecture seule sur ce
    projet ;
  - **AP** (AC-15, O-17) : `providers.ask` et `askPreview` **sur un projet** refusés au compte partiel ; sur l'espace (assistant
    Administration), hors prédicat (Q-AP-ADM) ; O-17 rejouée ci-dessus.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh ; sonde de rejeu avant construction (`sonde-t3.py` à la
  tête de la file, FRR et FIP-a comprises) : Opus 5.5, high. **Estimation** : 6 à 9 h.

#### RJ : rejet d'une proposition de réunion décidé sur la réunion, comptes non partiels — en file (`catalog.ts` : après `sd-T1c`)

- **UC.** UC-08 (M9), UC-29, UC-36 ; [D] UC08-RJ-TOUS (« toute personne qui peut modifier une réunion peut en rejeter les propositions […] ;
  l'acceptation ne change pas »). En première version, seuls les comptes non partiels en profitent : pour un compte partiel, RO-2 refuse le
  rejet (écriture de sa réunion, reportée).
- **Lancement** : file de `catalog.ts` fixée par la coordination (registre l. 571, C-21) : `ap-T17` (intégrée, `bdf95890`) → `sd-T1c` →
  **`uc08-RJ`** ; RJ part quand `sd-T1c` est intégrée. **Avant ou après RO-2** (m4) : si RJ est intégrée **avant** RO-2, la fenêtre entre
  les deux (un compte partiel qui écrit les réunions peut rejeter) est une limite écrite (§2.8) et RJ ne touche pas les guides (RO-2 écrira
  `<état de RJ>` « intégré ») ; si elle est intégrée **après** RO-2, elle prend un tour de `docs/guide/**` pour passer sa clause (registre
  l. 578).
- **Comportement** [V : `t2-RJ` ; ligne de RJ rejouée sur toute la suite à la tête, aucun essai existant changé, §1.5] : `catalog.ts` l. 260, `entity()` →
  `moduleEntity()` (aide l. 81) ; le module des réunions rend la réunion de la proposition (`meetings/access.ts` l. 20, 35-41), typée par
  `fromModule` (`targets.ts` l. 240-249) ; proposition hors réunion : même « Cette proposition ne provient pas d’une réunion. »
  (`meetings/service.ts` l. 1088) ; **`meetings.acceptProposal` ne change pas** (l. 259). Aucun contrat, aucune migration, aucun écran.
  **Guides, seulement si RJ vient après RO-2** : la clause « (UC08-RJ-TOUS) : conçu, non disponible » écrite par RO-2 devient
  « (UC08-RJ-TOUS) : intégré, non vérifié de bout en bout » dans les deux guides, et l'attente correspondante de `guide-limites-uc08.test.ts`
  suit [V : `sonde-guides-ro2-t3.mjs`, 44 sur 46 avant ce tour, 46 sur 46 après].
- **Fichiers** : `src/core/access/catalog.ts` (une ligne) ; `tests/integration/acces-rejet-reunion.test.ts` (nouveau) ; si RJ vient après
  RO-2 : guides (trois fichiers, une clause).
- **Essais** (mode équipe) :
  - **rouges** : **MaxE** (lit tout le projet, n'écrit que le type réunion : le Max de la question UC08-RJ-TOUS) et **MaxO** (lit tout le
    projet, n'écrit que l'objet Copil) rejettent une proposition de Copil ; motif au journal de la réunion (`proposal_rejected`) [V : code,
    `decision.ts` l. 58-59 ; même mécanisme que Rémi et Obj1 dans `t2-RJ`] ;
  - **gardes** : MaxO2 (lit tout, écrit l'objet Copil2) et TiaE (lit tout, écrit le type action) refusés avant et après ; **Basile** (lit tout le
    projet, groupe `meetings` en écriture sur le projet) : rejet accepté avant et après, **`meetings.acceptProposal` accepté avant et après** ;
    `meetings.acceptProposal` refusé à MaxE et MaxO avant et après (mutation : `acceptProposal` typée aussi) ; proposition hors réunion :
    même `VALIDATION` (mutation : résolution par l'historique cassée) ; la même opération de MaxE rejouée au point réel : acceptée,
    proposition rejetée sur les deux postes ; **Rémi** (partiel, écrit le seul type réunion), **seulement si RO-2 est intégrée avant RJ** :
    rejet refusé avant RJ par la décision ordinaire, **après RJ par RO-2 (`readOnly: true`)** — RO-2 est alors la seule barrière du rejet
    (mutation : prédicat de RO-2 vidé → rejet accepté) ; si RJ vient avant RO-2, ce cas est porté par l'essai de RO-2 ;
  - **guides** (si RJ vient après RO-2) : l'attente « (UC08-RJ-TOUS) : intégré, non vérifié de bout en bout » (mutation : clause laissée
    « conçu, non disponible »).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`catalog.ts`, une ligne du bloc des
  réunions, accordée par la coordination, registre l. 634 ; `docs/guide/**`, une clause si RJ vient après RO-2). **Estimation** : 1 à 2 h.

#### T1a : lecture distincte de la vue partielle et aperçu exact (noyau) — en file (après RO-2 ; sur `catalog.ts`, à son tour après RJ)

- **Lancement** : RO-2 intégrée (`access/service.ts`) ; sur `catalog.ts`, à son tour après RJ (registre l. 571) ; E2 intégrée (`core/handlers.ts`) ; C-1, C-2 ;
  `acces-resume-projet-partiel.test.ts` dans l'état laissé par RO-2 (cas de charge adapté).
- **Fichiers** : contrats `api/core.ts`, `entities.ts` ; `modules/core/handlers.ts`, `modules/core/projects.ts` ; `catalog.ts`
  (`projects.partialView`) ; `access/service.ts` (`check`, `effective`, `filterResult`, `listsProject`, `partialSummary`) ; nouveau
  `access/partial-read.ts` ; essais nouveaux `acces-vue-partielle`, `acces-apercu-garde`, `acces-sens-inchange` (+ instantané),
  `acces-vue-partielle-charge`, `acces-vue-partielle-sync` ; adaptés `acces-copies`, `acces-resume-projet-partiel`.
- **Comportement** : `listsProject`, `partialSummary` : `reachFor(...) === 'partial'` avec au moins un élément lisible ; `projects.list`
  accordé à tout compte actif qui détient une lecture (C-2) ; `projects.partialView({ id })` ; aperçu exact par les fonctions de `check()`
  (lecture seule de RO-2 comprise). Essais : lecture partielle de Tia, Carla, Mia ; aucun champ ni objet illisible ; `reach` inchangé
  (garde CS-1) ; instantané « avant » des capacités inchangées. **Modèle** : Opus 5.5, xhigh. **Estimation** : 6 à 9 h.

#### T1b : écrans de la vue partielle — en file (après T1a)

- **Fichiers** : `ProjectPage.tsx`, `ProjectsPage.tsx`, `ProjectHistory.tsx`, `my-work/data.ts`, `WorkspaceLayout.tsx`, `AllMeetingsPage.tsx`,
  nouveaux `projects/partial-view.tsx`, `projects/project-list-read.ts` ; `tests/unit-web/ux-vue-partielle.test.ts`,
  `tests/e2e/uc08-vue-partielle.spec.ts`.
- **Comportement** : bandeau « … Lecture seule. » ; aucun composant d'écriture, sauf les champs et l'état d'une action où le compte est
  désigné ; note D-UC08-3 ; l'onglet des documents ne lance pas le relevé automatique (`DocumentsTab.tsx` l. 78-91 : écriture de tout le
  projet, refusée par RO-2) ; « Historique » par `callIfAllowed`. e2e Tia, Carla (modifie et fait avancer son action), Mia, Doc ; aucun
  `access_denial`. **Modèle** : Opus 5.5, high. **Estimation** : 3,5 à 5,5 h.

#### T1c : historique du projet dans la vue partielle — en file (après T1b)

`access/service.ts`, `access/partial-read.ts` ; e2e `uc08-vue-partielle-historique` ; essais étendus `acces-apercu-garde`,
`acces-sens-inchange`, `acces-canaux-reunion`. **Modèle** : Opus 5.5, xhigh. **Estimation** : 2 à 3,5 h.

#### T1g-n, T1g-e : invité sur le poste qui détient le projet — en file (après FIP-a et T1c ; C-5)

- **T1g-n** (noyau) : `meetings.listGuestViews`, `meetings.guestView`, lectures `derived` ; fichiers `api/meetings.ts`, `api/access.ts`,
  `types.ts`, `catalog.ts`, `decision.ts`, `reach.ts`, `access/service.ts`, `access/index.ts`, `meetings/{service,index,guests}.ts` ; essais
  `meetings-invite-poste-detenteur`, `access-derivees` ; ligne E3 de la matrice. **Modèle** : Opus 5.5, xhigh. 5,5 à 8 h.
- **T1g-e** (écrans) : `AllMeetingsPage.tsx`, `GuestCopyPanel.tsx` ; e2e Gil, Cara, Ève. **Modèle** : Opus 5.5, high. 1,5 à 2,5 h.

#### FIP-b (`fuites-invite-produits`, partie 2) : documents produits remis à l'invité partiel, au point — en file (après RO-2 sur les guides)

- **Lancement** : FIP-a intégrée ; file `docs/guide/**` : `uc08-RO-2` → **`uc08-FIP-b`** (RJ entre deux si elle vient après RO-2) ; C-3 avec SD (`sync-server/authority.ts`) ;
  `access/service.ts` seulement si T1g-n est intégrée.
- **Comportement** [D Q-DOC (a)] : `guestProducedFiltered` (`authority.ts` l. 1843) remet à l'invité partiel les documents produits par la
  réunion, en lecture seule, même masqués par sa règle ; les décisions et actions produites restent filtrées (10A). Guides : « documents
  produits : intégré, non vérifié de bout en bout ». Essai A3d (deux postes, point réel). **Modèle** : Opus 5.5, xhigh. **Estimation** : 2 à
  3,5 h.

#### T2a : droits annoncés, noyau (D-UC08-3 (c), D-UC08-6 (A)) — en file (après T1g-n)

`access.myItemRights`, `access.myTypeRights`, par la même fonction que `check()` (lecture seule de RO-2, copie reçue) ; fichiers
`api/access.ts`, `access/service.ts`, `catalog.ts` (à son tour, registre l. 571) ; essai `acces-droits-annonces`. Tia : `update: false` hors
désignation ; Carla : sur son action désignée, `update` et `transition` selon ses rôles, `delete: false`. **Modèle** : Opus 5.5, xhigh.
**Estimation** : 3 à 4,5 h.

#### T2b : droits annoncés, écrans et parcours (anciennes T2b, T2c, T3) — en file (après T2a et T1b)

Boutons absents avec note (`ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`) ; onglets déduits des types lisibles
(`projectNavAdapter.ts`) ; e2e : Carla modifie et fait avancer son action désignée, « Supprimer » absent avec la note ; Tia : boutons absents ;
guides : cellules de la lecture seule à « Vérifié sous Linux » (tour de `docs/guide/**` après FIP-b, registre l. 578). **Modèle** : Opus 5.5, high.
**Estimation** : 6 à 10 h.

### 3.1 Fichiers par tranche et chevauchements

Les files citées sont celles de la table « Fichiers partagés entre sessions : ordre de passage » du registre (l. 557-579, à `f959094f`),
mise à jour par la coordination à son passage `c08a1ac9` (C-21, O-21) ; une tranche n'y commence qu'après l'**intégration** de la
précédente, au sens de la règle O-20 (l. 559-567 : marquée « intégré » au registre avec l'empreinte de son commit d'intégration).

| Fichier | Tranches de la première version (dans l'ordre) | File du registre |
|---|---|---|
| `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | **RO-1s** (garde `EXTRACTION_SEND`, importé par E2-b) | `uc08-RO-1s` seule ; RO-2 l'importe sans l'écrire (l. 632-633) |
| `src/backend/modules/documents/service.ts` (`generate`) | **REGEN** | **zone SD**, hors de la table ; file de la fiche SD v18 `T2 → T3 → …` ; REGEN avant `sd-T2` (C-3, C-21 à obtenir) |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | **RJ**, T1a, T1g-n, T2a | `ap-T17` (intégrée, `bdf95890`) → `sd-T1c` → `uc08-RJ` ; puis, à leur tour, une à la fois dans l'ordre de leur moment A : `uc08-T1a` → `uc08-T1g-n` → `uc08-T2a` et `ap-T6` → `ap-T9` → `ap-T15` → `ap-T14` (l. 571) |
| `providers/service.ts`, `AssistantsTab.tsx` | **E2-b** (livrée, `5be81fe9`) | `uc08-E2-b` → `ap-T3` (garde le contrôle d'E2-b en tête de `run()`, rejoue `acces-rattachement-envoi`) → `ap-T4` → `ap-T5` ; `ap-T0p` sortie (O-21, l. 572) |
| `access/service.ts` | **FRR** (livrée, `93c63c87`), **LIRE**, **FIP-a**, **RO-2**, T1a, T1c, T1g-n, FIP-b (si elle le touche), T2a | `uc08-FRR` → **`uc08-LIRE`** (à inscrire, C-21) → `uc08-FIP-a` → `uc08-RO-2` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si elle touche ce fichier) → `uc08-T2a` (l. 573) |
| `docs/guide/**` (`etats.md`, `03-methodes-studio.md`, `guide-limites-uc08.test.ts`) | **RO-2**, FIP-b, T2b ; RJ et REGEN si elles viennent après RO-2 | `uc08-RO-2` → `uc08-FIP-b` → `uc08-T2b` ; `uc08-RJ` entre deux si elle est intégrée après `uc08-RO-2` (l. 578) ; REGEN de même (à inscrire, C-21) |
| `documents/{index,managed}.ts`, `sync-server/authority.ts` | FIP-a ; FIP-b | **zone SD** ; rang de FIP-a et de FIP-b fixé à leur moment A (l. 579) |
| `tests/integration/acces-canaux-reunion.test.ts` | créé par FRR ; étendu par FIP-a, RO-2, T1c, T1g-n | un responsable à la fois (C-8) |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | FRR, FIP-a, RO-2 | — |
| `tests/integration/acces-rattachement-reunion.test.ts` | E2-b (livrée, accord UC08), RO-2 | — |
| `tests/integration/acces-resume-projet-partiel.test.ts` | RO-2, T1a | — |
| `tests/integration/connectors-lecteur-partiel.test.ts` | RO-2 (ou CF) | **zone CF** ; adaptateur choisi au moment A de RO-2 (l. 641-642) |
| `tests/integration/connectors-references-uniques.test.ts` | RO-2 le rejoue (garde de charge), sans le modifier | **zone CF** |
| `modules/types.ts`, `meetings/**` | FIP-a, T1g-n | C-3 à la coordination pour ces deux tranches ; `types.ts` avec `sd-T1d`, `cf-CF-R`, `cf-CF5` au moment A (l. 639-640) |
| `reach.ts`, `decision.ts`, `access/index.ts`, `contracts/api/{meetings,access}.ts` | FIP-a (`reach.ts`), T1g-n, T2a (`access.ts`) | — |
| `contracts/api/core.ts`, `entities.ts`, `core/handlers.ts`, `core/projects.ts`, `access/partial-read.ts` | T1a ; T1c (`partial-read.ts`) | — |
| écrans | T1b, T1g-e, T2b | — |

### 3.2 Ordre imposé

1. **Moment A de chaque tranche, par la coordination** (P-8, C-3, contrôle automatique, revue indépendante) ; la table « Fichiers partagés
   entre sessions : ordre de passage » du registre (l. 557-579) fait foi.
2. **Sécurité d'abord** : E2-b et FRR (livrées) ; RO-1s (prête maintenant) ; REGEN (prête dès C-3) ; puis LIRE, FIP-a, RO-2 ; les
   écrans après leur noyau.
3. **`providers/service.ts`, `AssistantsTab.tsx`** : **`uc08-E2-b`** (livrée) → `ap-T3` → `ap-T4` → `ap-T5` (O-21 : `ap-T0p` sortie).
4. **`documents/service.ts`** : **`uc08-REGEN`** avant `sd-T2` (C-3 à obtenir de la coordination et de SD).
5. **`access/service.ts`** : **`uc08-FRR`** (ouvre la file) → **`uc08-LIRE`** [P, à inscrire, C-21] → `uc08-FIP-a` → `uc08-RO-2` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` →
   `uc08-FIP-b` (si elle touche ce fichier) → `uc08-T2a`.
6. **`catalog.ts`** (remplace le point 5 du tour 2) : `ap-T17` (intégrée) → `sd-T1c` → **`uc08-RJ`**, puis `uc08-T1a` → `uc08-T1g-n` →
   `uc08-T2a` et `ap-T6` → `ap-T9` → `ap-T15` → `ap-T14`, chacune à son tour, une à la fois, dans l'ordre des moments A, l'ordre interne de
   chaque session gardé [C : registre l. 571, choix réversible de la coordination].
7. **`docs/guide/**`** : **`uc08-RO-2`** → `uc08-FIP-b` → `uc08-T2b` ; `uc08-RJ` (et REGEN) entre deux si elles sont intégrées après RO-2.
8. **`partial-write.ts`** : RO-1s seule (RO-2 l'importe ; E2-b importe `EXTRACTION_SEND`).
9. **Écrans**, chacun après sa tranche de noyau : T1b (T1a) ; T1g-e (T1g-n, T1b) ; T2b (T2a, T1b).

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : RO-1s (sans appelant de la règle ; `EXTRACTION_SEND` gardé) ; REGEN (resserre
une écriture pour tout compte, n'ouvre rien) ; E2-b (resserre) ; FRR (rend des titres décidés) ; FIP-a (réduit) ; **RO-2 (réduit les
écritures d'un compte `partial`, ne décide jamais sur une donnée libre ; l'exception exige la lecture)** ; RJ (ouvre le seul rejet décidé
par UC08-RJ-TOUS, l'acceptation inchangée ; avant RO-2, il l'ouvre aussi au compte partiel qui écrit les réunions, comme la décision le
dit, jusqu'à RO-2 : fenêtre écrite, §2.8, sans donnée rendue de plus) ; T1a (n'ouvre ni l'historique ni `meetings.*`) ; T1c (FHL intégré) ;
FIP-b (élargit une lecture décidée, après E2) ; T2a, T2b (annoncent ce que décide `check()`).

### 3.3 Tranches de la première version : état et intégration qui les rend prêtes

Définition (C-17) : **prête** = aucune question ouverte, fichiers disjoints de toute tranche prête ou en construction ou prise au registre,
intégrable seule sans rouvrir un défaut, essais capables d'échouer ; sinon l'ordre est écrit.

| N° | Tranche | État | Devient prête dès l'intégration sur `origin/claude/cool-curie-c6snmd` de |
|---|---|---|---|
| — | E2-b | **livrée** sur la branche (`5be81fe9`), approuvée | — (à intégrer, §9) |
| — | FRR | **livrée** sur la branche (`93c63c87`), approuvée | — (à intégrer, §9) |
| 1 | **RO-1s** | **prête maintenant** (C-3 accordée, registre l. 632) | — (RO-1 intégrée) |
| 2 | **REGEN** | **prête dès l'attribution C-3** (zone SD) | — |
| 3 | RJ | en file | `sd-T1c` (`ap-T17` intégrée) |
| 4 | **LIRE** | en file | FRR (et son inscription dans la file, C-21) |
| 5 | FIP-a | en file | LIRE |
| 6 | RO-2 | en file | FIP-a, LIRE et RO-1s |
| 7 | T1a | en file | RO-2 ; sur `catalog.ts`, RJ puis son tour |
| 8 | T1b | en file | T1a |
| 9 | T1c | en file | T1b |
| 10 | T1g-n | en file | T1c, FIP-a ; sur `catalog.ts`, son tour |
| 11 | T1g-e | en file | T1g-n, T1b |
| 12 | FIP-b | en file | RO-2 (guides), FIP-a |
| 13 | T2a | en file | T1g-n ; sur `catalog.ts`, son tour |
| 14 | T2b | en file | T2a, T1b, FIP-b (guides) |

Quatorze tranches à construire, plus E2-b et FRR livrées, contre vingt-trois au tour 1 (§6). **Bloquée** : aucune.
**Question** : aucune (Q-E1 répondue : UC08-E1-LIRE, tranche LIRE).

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

Créé par FRR (`93c63c87`, 34 cas ; spécification de la matrice : v14 du dépôt, `b1806751`, §3.4, avec les ajustements de FRR et les lignes
B6, B6b, B10, B11 ajoutées par ses finitions ; A1 relève de la copie au point, limite 5 de FRR). Lignes changées par la première version :

| Ligne | Compte, canal | Présents exigés | Rouge à la tête | Corrigé par |
|---|---|---|---|---|
| C7b | Max (partiel) : `rejectProposal`, `acceptProposal` ; **MaxE, Basile** (non partiels) : `rejectProposal`, `acceptProposal` | Max : refus de lecture seule pour les deux ; MaxE : rejet accepté, acceptation refusée ; Basile : les deux acceptés | Max : oui (rejet et acceptation acceptés à la tête) ; MaxE : rejet (M9) | RO-2 (Max) ; RJ (MaxE) |
| C8 | Rémi (partiel) : participants, réunion, `schedule`, `recordings.*` | **refus de lecture seule** (reporté, UC08-SIMPLIFIER) | oui (acceptés à la tête) | RO-2 |
| C10 | Rexia : extraction, publication, `providers.run` direct | refus, aucune requête | oui | RO-2 |
| C1, C3, C4-C4b-C5, C6a, D1 | Rémi : `get`, `updateNotes`, `setMeetingType`, ordre du jour, `createProposal`, préparation (R1) | inchangés pour un rédacteur **non partiel** (Rémi avec « Lire un projet ») ; Rémi partiel : refus de lecture seule | verts à `93c63c87` ; **rouges sous RO-2** [V] | RO-2 (adaptation) |
| G1 | Inventaire (§1.3.1) | chaque règle classée | — | FRR ; RO-1s (unitaire) |

C10b (publication après retrait) et les gardes de rejet des comptes partiels du tour 1 sont sans objet en première version.

### 3.5 Notes des constructeurs des tranches intégrées (2026-10-20), reprises mot pour mot

Source : `docs/chantiers/controle/notes/2026-10-20-notes-constructeurs.md`, section « Fiche `uc08-visibilite (session UC08)` ». Les numéros de
ligne cités par les notes sont ceux des versions de la fiche qui portaient la spécification (v14 `b1806751` pour E2 et ACC-1a, v16
`52339cf8` pour RO-1 et T8-b) ; cette version ne recopie plus ces spécifications : **les textes proposés ci-dessous en tiennent lieu pour
décrire le comportement intégré**. Ce qui s'applique à un texte de cette version y est reporté (indiqué « repris »).

**`uc08-E2` (intégrée, `c674e4a3`)** — notes de fiche :

- « uc08-visibilite §3, E2, règle 2, puce « `to_id` n'est pas une réunion » (l. 821-822) — texte actuel : « la décision ordinaire suffit,
  car un tel lien n'ouvre aucune lecture (`guestsOf` ne trouve d'invités que dans `meeting_participants`, rempli pour une réunion seulement,
  §1.4) » — texte proposé : « la décision ordinaire suffit : `guestsOf` lit les participants (`meeting_participants`) de tout `to_id` d'un
  lien `produced_by`, sans regarder le trait ; un tel lien n'ouvre donc de lecture que vers une ancienne réunion dont le type a perdu le
  trait `meeting` par migration (EC-22), limite écrite au §2.8 » »
- « uc08-visibilite §3, E2, règle 2 (b) et règle 3 — phrase à ajouter après « si la ligne du lien existe et que son genre est `produced_by` :
  lecture de `to_id` ; » : « l'objet désigné (`to_id`, ou `sourceId` pour la règle 3) est lu dans sa ligne brute, mêmes colonnes que
  `lookup.item` du module `access`, jamais par `ItemService.get` : une ligne corrompue (valeurs hors méthode, champs illisibles) ne lève pas
  `WORKSPACE_INVALID` avant la décision ; si les champs sont illisibles, la cible n'a pas de sujet (une permission à condition ne la couvre
  pas) ; la ligne est signalée ensuite par le service ordinaire, après une décision accordée » »
- « uc08-visibilite §2.8 (Limites de la conception) — puce à ajouter : « Critère « est une réunion » d'E2 : […] (case relevée dans
  `acces-rattachement-reunion`) » » — **repris** au §2.8, mot pour mot.
- « uc08-visibilite §1.4 (l. 396-398) — texte actuel : « un lien `produced_by` vers un élément qui n'est pas une réunion n'ouvre aucune
  lecture. » — texte proposé : « un lien `produced_by` vers un élément sans participants n'ouvre aucune lecture ; un type qui a perdu le trait
  `meeting` par migration garde les participants de ses anciennes réunions (limite d'E2, §2.8). » »
- « uc08-visibilite §0 (l. 69) et §8 (l. 1844), texte actuel « un tel lien n'ouvre aucune lecture » — texte proposé : « un tel lien n'ouvre
  aucune lecture, sauf vers une ancienne réunion dont le type a perdu le trait (limite écrite, §2.8) » »
- « uc08-visibilite §3, E2, Essais, puce « `links.delete` d'un lien `produced_by` vers Copil » — sous-puces à ajouter : « **`to_id` absent de
  la table des éléments** (lien redirigé vers un identifiant absent, comme vers un objet hors de la copie détenue) : Lia refusée `FORBIDDEN`,
  détails `{ capability: 'meetings.createProposal', reason: 'produced_by_link' }`, lien gardé ; l'administrateur le retire (rouge à la tête ;
  rouge sous « if (!to.meeting) return; ») » et « **ligne de réunion corrompue** (valeur hors méthode, puis champs illisibles ;
  `ItemService.get` lève `WORKSPACE_INVALID`) : Lia reçoit le refus de la règle 2, Wil le refus commun de la règle 3 (identique à une source
  inconnue), l'administrateur retire le lien ; Rémi (décision accordée) reçoit ensuite `WORKSPACE_INVALID` du service ordinaire » »
- « uc08-visibilite §3, E2, Essais, garde « messagerie et extension (`sourceId: null`) : inchangées » — texte proposé : « messagerie et
  extension (`sourceId: null`) : les appels de `connectors/mail-service.ts` (opération `connector`, `ProposalService.create`) et de
  `extensions/broker.ts` (opération `extension`, `proposals.create` par le dispatcher) sont rejoués pour Direct (aucun droit sur tout l'espace
  ni `meetings`) : acceptés avant et après ; `connectors-mail` et `extensions-*` rejoués » »
- « uc08-visibilite §3, E2, Essais, garde Obs (l. 911-912) — à préciser : « `recordings.previewExtraction` sur une transcription réelle de
  Copil, connexion inconnue : `NOT_FOUND` « Connexion à un fournisseur introuvable » avant et après » »

Défauts mineurs restants (jugement de la session) : (1) cas « champs illisibles : cible sans sujet » non couvert par un compte à permission
à condition ; (2) garde Obs avec un `configId` inventé ; (3) aucun compte à « Créer une proposition depuis une réunion » sur le seul projet
du lien — **à reprendre comme cases d'essai par la revue indépendante d'E2-b** (même fichier d'essai voisin, aucun code) [P].

**`uc08-ACC-1a` (intégrée, `ac9058c7`)** — notes de fiche :

- « docs/conception/propositions-2026-10-17/uc08-visibilite.md, §3 ACC-1a, case « Essais » (l. 962). Texte actuel : « `designationFieldsOf
  (simple 1.3.0)` = `{ action: ['responsable'] }` exactement ». Texte proposé : « `designationFieldsOf(simple 1.3.0)` = `new Map([['action',
  ['responsable']]])` exactement (forme unique : ReadonlyMap, dans la signature comme dans les essais) ». »
- « Même fiche, même case (l. 961). Texte actuel : « champ `responsable` du projet (l. 17, hors type) : non désigné ». Texte proposé : « champ
  `person` du projet que le type action ne déclare pas (méthode d'essai, `chef_projet`), porté par un élément de type action : non désigné, et
  absent de `designationFieldsOf` ; la clé `responsable` sur un type sans trait `action` (`reunion`) : non désignée ». »
- « Même fiche, même case, à ajouter après « second champ `person` d'un type action (« intervenant », méthode d'essai) : désigné ». Texte
  proposé : « ; champ non `person` du type action (`description`, longtext) : non désigné ; champs `text` et `url` ajoutés au type action de la
  méthode d'essai : absents de `designationFieldsOf` et non désignés ; clé que le type action ne déclare pas : non désignée ». »
- « Même fiche, même case, fin (l. 963-964). Texte actuel : « capables d'échouer après sur la casse, le second champ, `decideur` et la
  dépendance à la méthode. » Texte proposé : « capables d'échouer après sur la casse, le second champ, `decideur`, la dépendance à la
  méthode, le filtre sur le type `person` (champs `text`/`url`) et l'exclusion des champs du projet. » »

Défauts mineurs restants : commentaires de `tests/unit/acces-designation.test.ts` (deux formulations, titres « exactement » et pluriel) —
à corriger par la coordination, sans effet sur le comportement [P].

**`uc08-RO-1` (intégrée, `785839a7`)** — notes de fiche :

- « §2 (l. 669-670), « Refus par défaut, exceptions en listes fermées » : remplacer « une méthode absente des listes, y compris une méthode
  ajoutée plus tard au catalogue, est refusée » par « une méthode précisée visant le projet et absente des listes, y compris une méthode
  ajoutée plus tard au catalogue, est refusée ». » — **repris** (§2.1).
- « §3, RO-1, « Liste ouverte ou fermée » (l. 994-995) : remplacer « Une méthode absente des listes est refusée par la règle 8 et `denied` dans
  l'aperçu » par « Une méthode précisée visant le projet et absente des listes est refusée par la règle 8 et `denied` dans l'aperçu ». »
- « §3, RO-1, Essais, cas des acceptations (l. 1005-1006) : remplacer « (échoue si la règle 4 passe avant la règle 2) » par « ; le classement
  fermé vérifie en outre que `ACCEPTANCES` n'a aucun élément commun avec `MEETING_WRITES` ni avec `DESIGNATED_WRITES` ». » — sans objet
  après RO-1s (listes retirées).
- « §3, RO-1, Essais, cohérence (l. 1028-1035) : après « soit `E(R)` l'ensemble des classes par lesquelles `partialWriteRule` laisse passer un
  appel… », ajouter « ; aucune combinaison ne rend `pass: 'not_write'` (une capacité du prédicat n'est jamais « pas une écriture » : sinon elle
  serait ouverte au compte partiel alors que l'aperçu la dit refusée) ». » — **repris** dans RO-1s.
- « §3, RO-1, Essais, cas : ajouter « administration et écriture du projet : `connectors.setSecret` et `access.assign` (nature `admin`) et
  `projects.update` → refus `read_only` ; toute administration du prédicat lue au catalogue → refusée (`assistant` pour un préfixe de
  l'assistant, `read_only` sinon), sur une réunion comme ailleurs, et `denied` dans l'aperçu [D D-UC08-2 : lecture seule partout] ». » —
  **repris** dans RO-1s (sans la classe `assistant`, retirée).
- « §3, RO-1, Essais, cas : ajouter « textes des refus `read_only`, `acceptance`, `designated` et `assistant` fixés mot pour mot (R-21, R-51) » ;
  et §3, RO-1, règle 8 (l. 965-970) : écrire les apostrophes des quatre textes en typographique (’), comme dans `explainPartial` (l. 989) et
  comme le code, qui partage le préfixe « Lecture seule : votre compte ne lit qu’une partie de ce projet » entre refus et aperçu. » —
  **repris** dans RO-1s (deux textes).
- « §3, RO-1, Essais, `resolvesToMeeting` (l. 1026-1027) : remplacer « vrai pour une création (`newItem`) d'un type réunion quel que soit
  `sourceKind` » par « pour une création (`newItem`), les paramètres bruts (`sourceKind`, `sourceId`, `sourceItemId` compris) passés tels quels
  comme cible : vrai pour un type réunion, faux pour un type action, quelle que soit la source déclarée ». » — sans objet après RO-1s
  (reporté, §3.6).
- « §3, RO-2, « Fichiers » (l. 1211-1214), et §3.1 (l. 1383) : ajouter `tests/unit/acces-lecture-seule-regle.test.ts` aux fichiers de RO-2.
  Raison : l'essai de liste exacte, l'essai de publication et l'aperçu de RO-1 décrivent l'état de RO-1. Une réponse « oui » à Q-RO-SH
  (méthodes ajoutées à `CALL_MEETING_METHODS`) les fait échouer. La branche des documents liés (Q-DES-DOC) change l'aperçu de
  `documents.importVersion`, que l'essai attend `denied`. RO-2 doit donc mettre ces cas à jour. De même, ajouter ce fichier à ACC-3 (§3, ACC-3,
  « Fichiers », l. 1341-1342, et §3.1) si ACC-3 modifie une liste existante ou ajoute une classe de passage. Cela ne préjuge ni Q-RO-SH ni
  Q-DES-DOC. » — en première version, **RO-1s** porte ce fichier ; RO-2 ne le touche pas.
- « §3.1 (l. 1383), colonne « Tranches de cette fiche » : écrire « RO-2 (`partial-write.ts` et essai) » et « ACC-3 (`partial-write.ts`, et
  l'essai si elle touche une liste existante) » au lieu de « RO-2 (`partial-write.ts`), ACC-3 (`partial-write.ts`) ». » — remplacé par la
  ligne RO-1s du §3.1 ; ACC-3 reportée.

Défauts mineurs restants : boucles des règles 5 et 7, texte `assistant` de l'aperçu, ordre de la règle 8 — sans objet après RO-1s (règles
retirées) ; chemins d'essais voisins corrigés ; exemple `providers.test` de l'essai — gardé, commenté par [D UC08-TEST-ASSIST].

**`uc08-T8b` (intégrée, `f0876a86`)** — notes de fiche :

- « Annexe finale, défaut mineur de T8-b : la clause Q-RO des guides ne dit plus « ne peut pas accepter une proposition ». Elle garde les
  écritures de la réunion selon les rôles, ce qui reste permis, et donne l'état « conçu, non disponible » à deux refus, tous deux décidés par
  Q-RO et non construits : le rejet d'une proposition pour un rédacteur limité aux réunions (tranche RJ, M9, §2.8), et l'acceptation d'une
  proposition. La fiche doit dire « conçu, non disponible » pour ces deux refus, et jamais sur ce que le code permet déjà. »
- « T8-b : l'essai porte deux cas négatifs. Aucun « conçu, non disponible » ne doit apparaître, avant le prochain point-virgule, après
  « écritures de sa réunion », « publier ces propositions » ou « en change l’état selon ses rôles ». Le motif est sans deux-points, pour
  rattraper les formes « (conçu, non disponible) » et « — conçu, non disponible ». La branche « écritures de sa réunion » est dans l'essai
  Q-RO. »
- « Le rejet d'une proposition pour un rédacteur limité aux réunions reste sans fonction construite (`meetings.rejectProposal` est en
  `entity()` dans catalog.ts, résolu sans type, refusé à une portée de type dans decision.ts). La fiche ne doit pas écrire que le guide le
  laisse sans état : il porte « décidé par Q-RO : conçu, non disponible ». »

Jugement : RO-2 réécrit ce segment de la cellule (UC08-SIMPLIFIER : les écritures de la réunion du compte partiel sont reportées, plus
« permises ») ; le défaut mineur restant (« le rejet présenté comme un refus ») disparaît avec ce texte, qui dit « décidés mais non
construits ». Les cas négatifs de T8-b sont remplacés par ceux de RO-2 (§3, RO-2, point 4).

### 3.6 Reporté après la première version (UC08-SIMPLIFIER)

**Décisions acquises, non construites en première version** [D] : Q-RO (b) (écritures de sa réunion et rejet pour le rédacteur partiel),
UC08-TRANSCRIRE (avec Q-RO), Q-RO-IA (a) (extraction et publication), Q-RO-SH (a) (partage), Q-DES-DOC (b) et UC08-RELIRE-DOC (documents liés),
D-UC08-ACC avec Q-VIS, Q-COPY, Q-ACC-W et le mode « lecture + modification » de Q-DES-W (trois modes), UC08-REGEN (remplissage d'une partie
d'un document).

**Tranches reportées** (conception au tour 1 de la v17, `8adfbe26`, et en v16, `52339cf8` ; leurs références fichier:ligne sont celles de ces
têtes, non relues ici) :

| Tranche | Objet | Décisions |
|---|---|---|
| RO-1b, puis extension de RO-2 | `MEETING_WRITES` (36), `MEETING_MODULE_METHODS`, extraction (`EXTRACTION_SEND`), publication (`CALL_MEETING_METHODS`), `MEETING_SHARES` (5), `DESIGNATED_DOCUMENT_WRITES` (5) ; port `meetingOfCall` (réunion d'un enregistrement, `recordings/**`) ; calcul de `targetIsMeeting`, `callMeeting`, `designatedDocument` | Q-RO, UC08-TRANSCRIRE, Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC |
| ACC-1b | mode d'accès des personnes désignées (`meetings.setDesignatedAccess`, migration `meetings.0004_designated_access`) | D-UC08-ACC |
| ACC-2 | accès des personnes désignées sur le poste détenteur (`read`, `read_write`), « Mon travail » (`access.myDesignatedItems`) | D-UC08-ACC, Q-VIS, Q-DES-W, Q-DES-DOC |
| ACC-3 | demande d'accès à l'administrateur (mode `request`) | D-UC08-ACC |
| ACC-4 | écrans de l'accès des personnes désignées | D-UC08-ACC, Q-VIS |
| ACC-5 | copies des personnes désignées au point | Q-COPY, Q-ACC-W |
| ACC-9 | « Mon travail » sur un poste à copie (`sync.remoteDesignatedItems`) | Q-VIS |
| (à concevoir) | **remplissage d'une partie d'un document** par une personne qui ne voit que sa partie (besoin nouveau) | UC08-REGEN |
| T8-c | guides des décisions du 20 octobre : **absorbée par RO-2** (§3, RO-2, point 4) | — |

**À reprendre quand ces tranches seront relancées** (défauts du tour 1 qui ne valent que pour elles) :

- **B1, documents liés** : exiger que l'action, le document et le lien appartiennent au projet de la cible (`links.project_id`, projet de
  l'action, projet du document égaux) et exclure les genres de `CROSS_PROJECT_LINK_KINDS` ; cas rouge « lien `depends_on` de P vers un
  document de Q → refus » et sa mutation [relecture du tour 1, sonde `zz-rev17-lien-inter-projets`].
- **M1, régénération** : UC08-REGEN — la génération complète est réservée, pour tout compte, au lecteur de chaque élément repris (tranche
  **REGEN** de la première version) ; `documents.generate` ne revient dans `DESIGNATED_DOCUMENT_WRITES` qu'avec ce contrôle, qui s'applique
  alors aussi à la personne désignée ; le remplissage partiel est la fonction nouvelle à concevoir.
- **m5** : (a) `documents.applyDivergence` vers le document lui-même est une modification des champs du document ; (b) « sa réunion » pour
  le partage ne doit pas refuser l'arrêt d'un partage à son auteur selon le poste ; (c) Q-DES-DOC ne dit pas « selon ses rôles ».
- **m3** : cas négatif des guides étendu à « compte comme un dépôt ».
- **UC08-DESIGNE-LIT et les modes** [P] : la condition (d) de RO-2 (lecture ordinaire de l'action) devient « lecture ordinaire **ou** lecture
  ouverte par le mode » (`read`, `read_write` de D-UC08-ACC) quand ACC-2 sera construite ; en mode « demande d'accès », aucune écriture tant
  que la demande n'est pas accordée ; la réponse d'une écriture ne rend jamais plus que ce que le compte lit.
- **`EXTRACTION_SEND`** : gardée par RO-1s pour E2-b ; RO-1b la reprend comme classe de passage `extraction`.
- **M2** : la garde de rejet « accepté à Max » ne vaut qu'avant RO-2 ; essais des comptes partiels sur les réunions à porter par RO-2.
- `accountWritesInProject` (`sd-T3a`) : toute décision d'écriture **hors des rôles** (mode `read_write`) l'étend, avec un cas à l'essai (3)
  de `sync-depot-ecrivain-limite.test.ts` (règle écrite par `sd-T3a`, `access/service.ts` l. 696-697).

**Estimation des reports** [H] : RO-1b et extension de RO-2 5 à 8 h ; ACC-1b 3,5 à 5,5 h ; ACC-2 7 à 11 h ; ACC-3 5,5 à 8 h ; ACC-4 5 à 7,5 h ;
ACC-5 5 à 7,5 h ; ACC-9 3 à 5 h ; remplissage partiel : non estimé.

## 4. Décisions

### 4.1 Décisions et leur traduction en première version

| Décision [D] | Première version | Où |
|---|---|---|
| D-UC08-7 (1), D-UC08-8 | titres consignés rendus, champs et état masqués, compte rendu entier | §2.3 ; FRR ; FHL |
| D-UC08-7 (2) | R1 : préparation inchangée pour un rédacteur **non partiel** ; pour un rédacteur partiel, reportée avec les écritures de sa réunion (UC08-SIMPLIFIER) ; écrit aux guides | §2.8 ; RO-2 (guides) |
| D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL | lecture seule imposée par le noyau, prédicat `partial` (lecture sous règle comprise), mémorisé par compte, projet et opération | RO-1s, RO-2 ; T1b ; T2b |
| **UC08-SIMPLIFIER** | exception unique : `items.update`, `items.transition` de l'action visée, même projet, désignation ; le reste reporté (§3.6) | RO-1s, RO-2 |
| **UC08-DESIGNE-LIT** | l'exception exige que la décision ordinaire de lecture (`items.get`) sur l'action visée soit accordée ; sinon refus de lecture seule, rien n'est rendu | RO-1s (texte), RO-2 (condition (d), essai Rémi-D) |
| Q-DES-W (b) | « selon ses rôles » pour l'exception ; mode `read_write` reporté | RO-2 ; §3.6 |
| **UC08-RO-IMPORT** | `imports.execute`, `connectors.run`, `connectors.apply` et les écritures de service d'un compte partiel refusés ; notes à SEC et CF | RO-2 |
| **UC08-REGEN** | génération (nouvelle version ou nouveau document) réservée, **pour tout compte**, au lecteur de chaque élément que le modèle reprend ; remplissage partiel reporté | **REGEN** ; RO-2 (compte partiel) ; §3.6 |
| **UC08-E1-LIRE** | toute écriture sur un élément enregistré exige sa lecture (décision ordinaire), pour tout compte ; création hors de la règle (limite) | **LIRE** ; RO-2 (condition (d), même prédicat) |
| UC08-RJ-TOUS | rejet décidé sur la réunion, comptes non partiels (fenêtre écrite si RJ précède RO-2) | RJ ; RO-2 |
| UC08-TEST-ASSIST, Q-AP-ADM | cibles d'espace hors prédicat | RO-2 (gardes, O-17) |
| D-UC08-3 (c), D-UC08-6 (A) | boutons absents avec note ; onglets déduits des types lisibles | T2a, T2b ; T1b |
| D-UC08-5 | limites écrites ; `items.update` pris en entier | T8 ; RO-2 (guides) |
| Q-DOC (a), D-SD-8 | documents produits remis à tout invité | FIP-a (B5d), FIP-b |
| Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC, UC08-TRANSCRIRE, D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W | acquises, reportées | §3.6 |
| UC08-PERIMETRE | changée par UC08-SIMPLIFIER pour la première version | — |

### 4.2 Interprétations [P] de la première version, restrictives et réversibles

- L'exception porte sur **l'objet visé lui-même**, du projet de la cible (B1) ; jamais par un lien ; « pouvoir lire » = décision ordinaire
  `items.get` sur cette cible, sans permission dérivée (UC08-DESIGNE-LIT).
- « selon ses rôles » : la lecture seule ne fait que ne pas refuser.
- `items.update` pris en entier (titre, champs, phase), faute de droits par champ (D-UC08-5).
- Cibles d'espace hors prédicat **par construction** ; seuls `providers.test` et l'assistant Administration sont nommés par une décision ;
  leurs effets dans un projet passent par `authorizeServiceWrite`, où RO-2 pose la même règle.
- REGEN : les éléments repris sont ceux que lit la construction du modèle de rendu, **tous les éléments du type d'une liste filtrée
  compris** (le filtre lit leur état) ; le document lui-même est compté quand le modèle le lit, même s'il vient d'être créé.
- REGEN s'applique à tout compte, `entire` compris, ce que la décision demande (« doit tout voir ») ; un compte qui génère aujourd'hui sans
  lire ce que le modèle reprend perd la génération (aucun essai existant ne change [V]).
- LIRE : « lire l'élément » = décision ordinaire de « Lire un objet » (`items.get`) sur la cible, sans permission dérivée ; la création
  n'est pas une modification d'un élément enregistré (hors de la règle).
- Aucune ne ferme une écriture que la première version garde, ni n'en ouvre une qu'elle refuse ; aucune question ouverte au propriétaire.

### 4.3 Choix et signalements à la coordination (moment A)

**Réponses déjà données par la coordination** (passage `c08a1ac9`, registre l. 557-579 et 623-642) [C] :

- **C-3** : `partial-write.ts` à `uc08-RO-1s` seule (RO-2 l'importe sans l'écrire) ; `catalog.ts` à `uc08-RJ`, `uc08-T1a`, `uc08-T1g-n`,
  `uc08-T2a`, chacune à son rang ; `access/**` à COORD pour FIP-a, RO-2, T1a, T1c, T1g-n, T2a, une à la fois ; `documents/{index,managed}.ts`
  (FIP-a) et `sync-server/authority.ts` (FIP-b) restent à SD, rang fixé à leur moment A ; `types.ts` et `meetings/**` (FIP-a, T1g-n) à la
  coordination ; l'adaptateur de `connectors-lecteur-partiel.test.ts` (CF ou RO-2 avec annonce P-6) choisi au moment A de RO-2.
- **C-21** : ACC-1b, ACC-3, ACC-4 retirées des files ; files d'`access/service.ts`, de `docs/guide/**` et de `catalog.ts` telles que §3.1 ;
  lignes l. 545 et 677 annotées.
- **O-20** : règle de la table réécrite (« intégrée » = marquée au registre avec son empreinte) ; les titres des commits de la session
  portent l'identifiant de la tranche (`uc08-RO-1s : …`, `uc08-REGEN : …`) ; empreintes des tranches intégrées : E2 `c674e4a3`, ACC-1a
  `ac9058c7`, RO-1 `785839a7`, T8-b `f0876a86`.
- **O-21** : `ap-T0p` sort de la file de `providers/service.ts` (`uc08-E2-b` → `ap-T3` → `ap-T4` → `ap-T5`).
- **C-22** : transmis : CF et SEC reçoivent UC08-RO-IMPORT ; AP reçoit O-17 et AC-15, limités aux demandes qui portent sur un projet.
- UC08-PERIMETRE annotée « Remplacée pour la première version par UC08-SIMPLIFIER » ; STATUS tenu par la coordination (C-4).

**Demandes restantes** :

- **C-1** : amender le REP-2200 (lecture seule imposée par le noyau, exception unique de UC08-SIMPLIFIER soumise à la lecture,
  UC08-DESIGNE-LIT ; boutons absents).
- **C-2** : `projects.list` accordé à tout compte qui détient une lecture (recommandé).
- **C-3 de REGEN** : `src/backend/modules/documents/service.ts` (`generate` et une fonction privée nouvelle) est dans la zone de la session
  SD (registre l. 88) : attribution à demander **à SD, ou à COORD pour cette seule tranche**, comme pour les tranches UC08 précédentes ; à
  défaut, SD construit REGEN sur cette spécification. **C-21 de REGEN** : rang de `uc08-REGEN` dans la file de `documents/service.ts` de la
  fiche SD (avant `sd-T2`), une ligne pour ce fichier dans la table « ordre de passage » si la coordination l'y inscrit, et REGEN dans la
  file de `docs/guide/**` si elle est intégrée après RO-2.
- **À inscrire à l'intégration d'E2-b** : `tests/integration/acces-rattachement-reunion.test.ts` (essai d'E2) modifié par E2-b avec
  l'accord de la session UC08 (relecture d'E2-b, mineur 1) ; marquer `uc08-E2-b` « intégrée » avec son empreinte (O-20), ce qui ouvre
  `ap-T3` sur `providers/service.ts`.
- **C-4** : ligne UC-08 de STATUS (§0.7) à l'intégration.
- **C-5** : conception de T1g, (a1) recommandé. **C-8** : essais partagés et guides, un responsable à la fois. **C-10** : essai « invité
  relié » et 10A. **C-11** : E1 — **repris par cette fiche** : la décision UC08-E1-LIRE en fait la tranche LIRE (§3) ; reste à la
  coordination la seule limite de la création (§2.8). **C-15** : titre consigné lu dans `created`. **C-16** : état
  intermédiaire avant RO-2 accepté. **C-17** : définition de « prête ». **C-19** : E3.
- **C-3 et C-21 de LIRE** : `src/backend/modules/access/service.ts` à COORD pour `uc08-LIRE` (zone IDENTITE, comme FIP-a, RO-2, T1a, T1c,
  T1g-n, T2a) ; file d'`access/service.ts` : `uc08-FRR` → **`uc08-LIRE`** → `uc08-FIP-a` → `uc08-RO-2` → … [P] ; `docs/guide/**` : la
  clause de LIRE est écrite par RO-2 (`<état de LIRE>`), sans tour propre si LIRE précède RO-2 ; nouvel essai
  `tests/integration/acces-lire-pour-modifier.test.ts` et essais existants adaptés (§3, LIRE).
- **C-22 (complément)** : à CF, R5n7 de `connectors-references-uniques` devient la garde de charge de RO-2 (sans modification du fichier) ;
  à SEC, REGEN rejoue `acces-fuites-imports-apercu` sur sa version ; à AP, la note d'E2-b (`ap-T3` garde le contrôle en tête de `run()` et
  rejoue `acces-rattachement-envoi`) ; à SD, la demande C-3 de REGEN.
- **Registre** : l. 548-550 (« En file (fiche v16) ») à annoter comme les l. 545 et 677.

### 4.4 Questions au propriétaire

Aucune ouverte. UC08-DESIGNE-LIT tranche ce que la relecture du tour 2 relevait sur l'exception (majeur 4) ; UC08-REGEN, telle que traduite
par la session UC08 pour ce tour, tranche la génération (majeur 1). **Q-E1**, posée à ce tour (« Wil a le droit de modifier les actions
du projet « Travaux », mais pas de les lire […] Que faire en première version ? »), a reçu la réponse **UC08-E1-LIRE** : « Lire pour
modifier (Recommandé) » (`docs/DECISIONS.md` l. 217) ; traduction : tranche LIRE (§3).

### 4.5 Points ouverts sans question

Alignement de l'invité (I-e) ; écrans de la réunion dans la vue partielle ; réponse d'une création à un compte qui ne lit pas le type créé
(§2.8) ; E3 (C-19) ; liens `produced_by` créés avant E2 ; contenu
déposé au point par un compte partiel sans opération acceptée (§1.7) ; refus « à blanc » non tracés (E2-b, REGEN) ; aperçu d'un modèle avec
les données d'un projet réservé à qui lit tout l'espace (refus plus large que REGEN, limite de son auteur) ; adaptateur de
`connectors-lecteur-partiel` (moment A de RO-2) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : inventaire (§1.3.1), règle par information, essai sur tous les canaux (FRR, FIP-a).
- **Exception plus large que la décision** : une seule exception, liée à l'objet visé du même projet (B1) et à sa lecture
  (UC08-DESIGNE-LIT) ; mutations écrites (RO-1s, RO-2).
- **Aperçu qui annonce plus que la garde** : RO-1s retire les exceptions de l'aperçu avec celles de la règle (cohérence à énoncé unique).
- **Lecture seule qui casse le travail courant** : un rédacteur partiel ne tient plus sa réunion en première version (décision assumée,
  UC08-SIMPLIFIER) ; conseil d'usage écrit aux guides par RO-2 (§2.8) ; un compte qui générait un document sans lire ce que le modèle
  reprend ne génère plus (REGEN, décision UC08-REGEN) ; essais existants relevés par la sonde du tour 3 (`check()` et
  `authorizeServiceWrite`) et attribués (§3, RO-2).
- **Charge de la lecture seule** : prédicat mémorisé par (compte, projet, opération) ; garde R5n7 (borne 30 s) dans les essais de RO-2.
- **Contradiction entre fiches** (CF, SEC, AP) : notes P-9 (C-22) avant l'intégration de RO-2.
- **Garde qui ne garde rien** : chaque refus vérifie `details.capability` et `readOnly` (m4) ; chaque garde a un compte qui passe la méthode à
  la tête.
- **Travaux concurrents** : files du registre (§3.2, C-21) ; P-8 avant chaque tranche ; zone SD pour REGEN (C-3) ; E2-b livrée, FRR en
  finitions.
- **Points anciens** (E2, RJ, RO-2, FIP-b) : limites dites (§2.5).

## 6. Estimations [H]

R-52 : « estimations en durée réelle ». Étalonnage : environ une heure par 100 lignes de source, essais et un tour compris.

| Tranche | Contenu | Durée d'agent | Attente |
|---|---|---|---|
| E2-b | livrée (`5be81fe9`) | — | intégration |
| FRR | livrée (`93c63c87`) | — | intégration |
| **RO-1s** | ~60 lignes retirées, ~40 écrites ; essai réécrit | 1 à 2 h | aucune |
| **REGEN** | ~60 à 90 lignes (`generate`, éléments repris, décisions à blanc) ; essai d'intégration (~300 lignes) | 2 à 3,5 h | C-3 (SD) |
| **LIRE** | ~30 à 50 lignes (`readsTarget`, deux gardes) ; essai d'intégration (~250 lignes) ; essais existants adaptés | 1,5 à 3 h | FRR |
| FIP-a | ~100 à 170 lignes ; trois essais | 3,5 à 5 h | LIRE |
| **RO-2** | ~100 à 140 lignes (branchement dans `check` et `authorizeServiceWrite`, mémo, désignation, aperçu) ; essai d'intégration (~500 lignes) ; guides ; essais existants adaptés | 6 à 9 h | FIP-a, LIRE, RO-1s |
| RJ | une ligne ; un essai d'intégration (~220 lignes, rejeu au point réel) ; une clause des guides si elle vient après RO-2 | 1 à 2 h | `sd-T1c` |
| T1a | ~400 lignes ; cinq essais | 6 à 9 h | RO-2 ; RJ sur `catalog.ts` |
| T1b | ~340 lignes d'écran | 3,5 à 5,5 h | T1a |
| T1c | ~60 lignes | 2 à 3,5 h | T1b |
| T1g-n, T1g-e | ~420 et ~130 lignes | 5,5 à 8 h ; 1,5 à 2,5 h | T1c, FIP-a ; T1g-n, T1b |
| FIP-b | ~40 à 80 lignes | 2 à 3,5 h | RO-2 (guides), FIP-a |
| T2a | ~150 lignes | 3 à 4,5 h | T1g-n |
| T2b | ~500 lignes d'écran et e2e | 6 à 10 h | T2a, T1b, FIP-b |

- **Première version** (quatorze tranches) : **44,5 à 71 h** (tour 2 : 40 à 63 h ; écart : REGEN, LIRE, mémo et adaptations de RO-2,
  tour de guides éventuel de RJ), plus les finitions de FRR. Tour 1 : 81 à 124,5 h restantes (vingt-trois tranches). **Reports** : §3.6 (34,5 à 52,5 h, plus le
  remplissage partiel).
- Chemin critique de RO-2 : l'intégration de FRR, puis FIP-a (3,5 à 5 h). REGEN et RO-1s en parallèle, dès maintenant (REGEN après C-3). Aucune
  bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes du tour 3** : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/t3/`
  (`sonde-t3.py`, `zz-uc08t3-sondes.test.ts`, `zz-uc08t3-charge.test.ts`, `sonde-guides-ro2-t3.mjs`, `apply-guides.mjs`, sorties
  `sondes-t3.out`, `r5n7.out`, `charge.out`, `full-ro2-regen.txt`, `full-rj.txt`, journaux `*-log.txt`). Commandes : `git worktree add
  --detach /dev/shm/uc08v17t3/tree 37b7e14a` ; `ln -s <dépôt>/node_modules /dev/shm/uc08v17t3/tree/node_modules` ; `git -C
  /dev/shm/uc08v17t3/tree checkout 5be81fe9 -- src/backend/modules/providers/service.ts src/renderer/features/providers/AssistantsTab.tsx
  tests/integration/acces-rattachement-envoi.test.ts tests/integration/acces-rattachement-reunion.test.ts` ; `python3 -I sonde-t3.py
  /dev/shm/uc08v17t3/tree` ; copier les deux essais `zz-*` dans `tests/integration/` ; `UC08_RO2=1 UC08_RO2_SW=1 UC08_REGEN=1
  UC08_LOG=<journal> TMPDIR=/dev/shm/uc08v17t3/tmp npx vitest run <fichiers>` (puis sans les variables, témoin ; `UC08_MEMO=0`,
  `UC08_DESIGNE_LIT=0` pour les mutations ; `UC08_RJ=1` seule pour la ligne de RJ) ; `node sonde-guides-ro2-t3.mjs <dépôt> concu|integre` ;
  `git worktree remove --force /dev/shm/uc08v17t3/tree`.
- **Essais de FRR sous RO-2** : `git worktree add --detach /dev/shm/uc08v17t3/frr 93c63c87`, `node_modules` relié, partie `access/service.ts`
  de `sonde-t3.py` appliquée, puis `UC08_RO2=1 UC08_RO2_SW=1 npx vitest run` des trois essais de FRR (sortie `frr-log.txt`).
- **Sondes du tour 2 et de sa relecture** : `…/v17/t2/` (`sonde-ro2s.py`, `run-ro2s.txt`, `ro2s.log`, `sonde-guides-ro2.mjs`) ;
  `…/v17/rev-t2/` (`sonde-ro2s-check-et-servicewrite.patch`, `resultats-suite.txt`, `zz-rev17t2-sondes.test.ts`, `ro1s.out`).
- **Sondes de la relecture du tour 1** : `…/v17/rev-t1/` (lien inter-projets, régénération, `REV17_RO2`).
- **À rejouer à la tête avant RO-2** : `sonde-t3.py` sur la tête de la file (FRR et FIP-a intégrées), RO1, RO2, rev11b, W2 ; avant REGEN :
  `zz-uc08t3-sondes` (cas `regen-*`) ; avant RJ : la ligne de RJ sur toute la suite.

## 8. Réponses à la relecture

### Relecture hostile du tour 2 de la v17 (2026-10-20, non approuvée) : 0 bloquant, 4 majeurs, 9 mineurs

Vérifications faites à `f959094f` : `git fetch`, P-8 (§1.6) ; références des tranches relues ; sonde du tour 3 (§1.5) : RO-2 complète
(`check()` et `authorizeServiceWrite`, mémo, UC08-DESIGNE-LIT), REGEN, ligne de RJ, guides.

**Majeur 1 — UC08-REGEN non traduite : un compte `entire` qui ne lit pas tout régénère.** **Juste** [V : sonde `regen-Zed`, même résultat
que celle du relecteur]. Nouvelle tranche **REGEN** (§3) : la génération — régénération et création d'un document rempli depuis un modèle —
n'est permise qu'au compte qui lit chaque élément que le modèle reprend (fiche, document, tous les éléments des types listés, éléments
désignés), décidé à blanc par le mécanisme d'`applyDivergence`, pour tout compte ; le prédicat n'est pas « portée `entire` ». Mécanisme
vérifié dans `documents/service.ts` (`generate`, `dataContext`, `buildRenderModel`, `applyDivergence`) et `access/service.ts`
(`readsEveryItem`, refus de `documents.previewTemplate`) ; zone SD : C-3 à demander (§4.3). Essais : rouges Zed, Wno (ancienne M1-h), Zcr
(création), Rul, RulF, Ref ; gardes Lea, Typ, Lcr ; sept mutations ; garde de charge. La limite M1-h disparaît (§1.2, §2.8).

**Majeur 2 — `authorizeServiceWrite` exclu de la sonde : deux fichiers de plus.** **Juste** [V : sonde du relecteur reprise avec le mémo et
UC08-DESIGNE-LIT]. La borne fausse est retirée (§1.5) ; le point 2 de RO-2 est décrit comme atteint par les décisions à blanc (§3, RO-2).
Table complète des fichiers existants touchés (§3, RO-2) : `acces-fuites-preparation-divergences` (16, aussi sur la version de FRR),
`acces-canaux-reunion` (6, essai de FRR, à `93c63c87`), `acces-rattachement-reunion`
(**10** à `5be81fe9`, dont **la garde Gus d'E2**, refusée par `authorizeServiceWrite` dans l'opération « assistant » : Gus garde sa portée
objet sur Copil et reçoit « Lire un projet » ; la revue de RO-2 vérifie que la mutation M8 de la relecture d'E2-b reste tuée),
**`acces-resume-projet-partiel`** (1, Tiw : écriture accordée portée par un compte non partiel, refus de Tiw ajouté), `connectors-lecteur-partiel`
(1, CF), `connectors-references-uniques` (0 avec le mémo, garde de charge), `acces-rattachement-envoi` (0), guides (6, plus l'extension du
cas R1), et deux fichiers verts dont le refus vient désormais de RO-2 (`access-recordings`, `access-mission3` : la revue vérifie que la
barrière du module reste essayée par un compte non partiel) ; chacun avec son responsable et son adaptateur ; suite complète rejouée avec
toutes les gardes (§1.5 : 28 échecs dus à RO-2, aucun à REGEN, les autres d'environnement ou du texte des guides).

**Majeur 3 — prédicat calculé à chaque décision à blanc : R5n7 à ~100 s.** **Juste** [V : 92,4 s sans mémo, sous la même garde]. Prédicat
**mémorisé par (compte, projet, opération)**, remis à zéro à chaque opération et à chaque relecture de l'état des droits ; hors opération,
pas de mémo (§3, RO-2) ; R5n7 avec le mémo : 3,3 s (témoin 3,2 à 3,8 s). Essais de RO-2 : R5n7 rejoué comme garde de charge (borne 30 s,
mutation « mémo retiré »), compteur des calculs du prédicat, cas « droits changés entre deux analyses ». §2.6 « Charge » réécrit.

**Majeur 4 — l'exception rend l'élément entier à un compte qui ne le lit pas.** **Juste** [V : `designe-Remi` sans la garde]. Décision du
propriétaire **UC08-DESIGNE-LIT** : l'exception exige que la décision ordinaire de lecture (`items.get`) sur l'action visée soit accordée
(condition (d), §3, RO-2) ; cas rouge Rémi-D (refusé, `readOnly: true`, ni titre ni description dans la réponse, action inchangée) et
mutation (condition retirée → accepté, secret rendu [V]) ; phrase du §1.2 corrigée ; limite E1 des comptes non partiels écrite au §2.8 et
rattachée à C-11 ; cellule des guides : « où il est désigné et qu’il peut lire ».

**m1 — `designatedIn` calculé pour les seules écritures de l'exception : classe `designated` inatteignable.** **Juste.** RO-2 calcule
`designatedIn` pour toute méthode précisée dont la cible a un objet ; cas d'intégration Carla `items.delete` de A1 → texte `designated`, et
sa mutation (§3, RO-2) ; RO-1s le dit dans `PartialWriteCall`.

**m2 — clause R1 des guides fausse pour le rédacteur partiel.** **Juste** [V : `sonde-guides-ro2-t3.mjs`]. RO-2 réécrit la clause R1 (« qui
n’est pas de portée partielle … reporté avec les écritures de sa réunion ») ; §4.1 et §2.8 alignés ; le cas R1 de l'essai des guides est
étendu, mutation « R1 non restreinte » attrapée (4 vérifications fausses).

**m3 — recommandation d'usage annoncée, écrite par aucune tranche.** **Juste.** RO-2 l'écrit dans la cellule des guides (« conseil : … lui
donner « Lire un projet » sur ce projet, ce qui le sort de la portée partielle (Q-PART) ») [V : `projects.get` sans règle donne `entire`] ;
attente et mutation « conseil omis » (2 fausses) ; garde Rédac dans l'essai de RO-2.

**m4 — fenêtre entre RJ et RO-2.** **Juste.** La coordination a fixé la file de `catalog.ts` (`sd-T1c` → `uc08-RJ`, registre l. 571,
passage `c08a1ac9`) : RJ peut donc précéder RO-2. La fenêtre est écrite comme limite (§2.8 : un compte partiel qui écrit les réunions peut
rejeter jusqu'à RO-2, comme UC08-RJ-TOUS le dit, sans donnée rendue de plus ; les guides le disent encore non disponible) ; RO-2 écrit
`<état de RJ>` selon l'ordre réel ; si RJ vient après RO-2, elle prend un tour de guides [V : les deux états essayés, 46 sur 46].

**m5 — P-8 périmé.** **Juste.** Refait à `f959094f` contre la coordination `c08a1ac9` (§1.6) : branche SD présente (`56ceda6c`, T3a-f,
aucun fichier de la première version ; file de `documents/service.ts` sans tranche en construction) ; `ap-T17` **intégrée** (`80250b0c`,
par `bdf95890` : `catalog.ts` l. 64, `access.test.ts`), donc la tête de la file de `catalog.ts` est passée ; AP et CF sans commit non
intégré ; SEC (17 commits, aucun fichier des tranches) ; FRR livrée sur la branche (`93c63c87`) ; branches anciennes : rien après le 2026-10-13 ;
`access/service.ts` inchangé par la fusion [V].

**m6 — ligne de RJ non rejouée à la tête.** **Juste.** Rejouée sur toute la suite (§1.5) : aucun essai existant ne change (5 529 essais, 10 échecs d'environnement connus) ; `access.test.ts`
d'`ap-T17` vert avec et sans la ligne. Le [V] de RJ ne renvoie plus au tour 1.

**m7 — garde de RO-2 sans mutation (rejet de Rémi).** **Juste.** Le cas est retiré de l'essai de RO-2 ; le rouge est porté par Max (groupe
`meetings` sur le projet : seule RO-2 le refuse ; mutation « prédicat vidé ») ; le rejet de Rémi entre dans l'essai de RJ, où, après RJ,
seule RO-2 le refuse (même mutation).

**m8 — détails du refus.** **Juste.** `check()` : détails habituels (`capability`, `label`, `account`, `projectId` masqué, `objectId`) plus
`readOnly: true` ; `authorizeServiceWrite` : détails de `decideServiceWrite` (`capability`, `account`, `operation`) plus `readOnly: true`,
message masqué (§3, RO-2 ; §2.6).

**m9 — exactitude.** **Juste.** `access/service.ts` : 3 264 lignes au compte de `wc -l`, dont une dernière vide (code jusqu'à la l. 3263) ;
`designatedOn` l. 44-59 ; tête réelle relue après commit (`f959094f`, puis `ea735359`, brouillon de cette fiche) ; la suite de 5 521 essais est confirmée par la relecture.

**Ce que la relecture approuvait et qui reste** : application fidèle d'UC08-SIMPLIFIER (exception plus étroite que la décision, rien d'autre
ouvert, 2 « partielles » et 87 « refusées » confirmés par `buildRules`) ; reports exacts ; ordre et registre ; essais de RO-1s et de RJ
capables d'échouer ; références.

### Relectures précédentes, en résumé

- **v17, tour 1** (1 bloquant, 2 majeurs, 9 mineurs) : réponses dans la v17 tour 2 (`094e1efa`, §8).
- **v16** (approuvée, 8 mineurs) : réponses au tour 1 de la v17 (`8adfbe26`, §8).
- **v15 tour 1** (2 majeurs, 5 mineurs) et **v14** (5 mineurs) : réponses dans la v16 du dépôt (`52339cf8`, §8).
- **v6 à v13** : réponses dans la v14 du dépôt (`b1806751`, §8).

## 9. Livraisons à intégrer

Chaque tranche construite par la session ajoute une entrée ; la coordination la relit au moment C et la recopie à l'intégration.

| Tranche | Commit (`claude/chantier-uc08-visibilite`) | Fichiers | Ligne proposée pour le journal des contrats (`CONTRACTS.md` §8) | Ligne proposée pour STATUS (UC-08) | Commandes et résultats |
|---|---|---|---|---|---|
| **E2-b** (UC-08 M3, UC-40) | **`5be81fe9`** (tiré de `6c03a99c` ; base `4239f2f9`) | modifiés : `src/backend/modules/providers/service.ts`, `src/renderer/features/providers/AssistantsTab.tsx`, `tests/integration/acces-rattachement-reunion.test.ts` (accord de la session UC08) ; nouveau : `tests/integration/acces-rattachement-envoi.test.ts` | aucun (aucun contrat, aucune migration) | voir l'entrée ci-dessous | voir l'entrée ci-dessous |
| **FRR** (UC-08 M1-d, UC-29) | **`93c63c87`** (sur `ea735359` ; même contenu que `90da5ace`, base `4239f2f9`) | nouveaux : `src/backend/modules/access/citations.ts`, `tests/integration/acces-canaux-reunion.test.ts`, `tests/unit/acces-citations.test.ts` ; modifiés : `src/backend/modules/access/service.ts`, `tests/integration/acces-fuites-preparation-divergences.test.ts` | voir l'entrée ci-dessous | « M1-d fermé par uc08-FRR » (entrée ci-dessous) | voir l'entrée ci-dessous |

```text
Tranche : E2-b (UC : UC-08 M3, UC-40) — commit 5be81fe9 sur claude/chantier-uc08-visibilite (tiré de 6c03a99c, finitions de 8c915873),
  base 4239f2f9 ; titre du commit « Refus avant l'envoi d'un appel direct avec une réunion source non citable (UC-08, tranche E2-b) »,
  antérieur à la règle O-20 : identifiant au registre uc08-E2-b, à marquer « intégrée » avec l'empreinte du commit d'intégration
Fichiers : nouveau tests/integration/acces-rattachement-envoi.test.ts (8 cas : 4 rouges, 4 gardes) ;
  modifiés src/backend/modules/providers/service.ts (run() : règle 3 d'E2 avant prepare ; EXTRACTION_SEND importé de
  core/access/partial-write.ts), src/renderer/features/providers/AssistantsTab.tsx (indice),
  tests/integration/acces-rattachement-reunion.test.ts (cas « Direct, source Copil » : FORBIDDEN, aucune requête ; fichier d'E2 modifié
  avec l'accord de la session UC08, à inscrire au registre)
Journal des contrats : aucun
STATUS, ligne UC-08 : « E2-b (5be81fe9) : refus FORBIDDEN avant l'envoi d'un appel direct à l'assistant avec une réunion source non
  citable (règle 3 d'E2 avant prepare, même refus pour une source inconnue, d'un autre projet ou non accessible, aucune requête au
  fournisseur) ; exception de l'extraction reconnue par la méthode de premier niveau de l'opération, jamais par un paramètre du client ;
  intégré (Linux) ; e2e providers-meeting-source et providers verts sur 8c915873 »
Commandes et résultats : suite complète à 6c03a99c : 5 375 réussis, 10 échecs, tous d'environnement connus (documents-one ×4,
  extensions-x3-securite ×2, extensions-x3 ×1, formats-pieces ×2, formats-matrix ×1), 5 échecs attendus, 139 ignorés ; essais ciblés
  29/29 (acces-rattachement-envoi 8, acces-rattachement-reunion 21) ; npm run typecheck, lint:boundaries, lint:overlaps propres ;
  mutations : tête (contrôle retiré) 4 cas sur 8 rouges ; contrôle après prepare, exception retirée, exception lue sur
  recordingGuard.defer, M1 de la relecture (extraction = depth > 0 seul) : 1 cas rouge chacune (M1 : le cas S4) ; e2e
  providers-meeting-source et providers 2/2, qualité parcours 3 : 3/3 (sur 8c915873) ;
  revue indépendante : approuvée (0 bloquant, 0 majeur, 4 mineurs, traités par 6c03a99c) ;
  npm run verify après fusion à blanc sur la coordination : à faire par la coordination au moment C
Limites et décisions ouvertes : l'aperçu (providers.preview) garde les réponses de prepare et ne dit pas si la réunion est citable ; avec
  une source non citable, une empreinte fausse donne FORBIDDEN et non CONFLICT ; refus décidé à blanc, non tracé au journal des refus
  (comme la règle 3 d'E2) ; « jamais au rejeu reçu » non essayé (providers.run n'est pas capté) ; ap-T3 (et non ap-T0p) changera run() et
  prepare : elle garde ce contrôle en tête de run() et rejoue acces-rattachement-envoi ; partial-write.ts a désormais un importateur
  (EXTRACTION_SEND), que RO-1s garde.
```

```text
Tranche : FRR, fuites-reunion-reponses (UC : UC-08 M1-d, UC-29) — commit 93c63c87 sur claude/chantier-uc08-visibilite (titre
  « uc08-FRR : réponses de la réunion selon les décisions du 18 octobre (UC-08, tranche FRR) », règle O-20), sur ea735359 ; même contenu
  des cinq fichiers que 90da5ace (base 4239f2f9), finitions des deux relectures et X7 comprises
Fichiers : nouveaux src/backend/modules/access/citations.ts (reducedCreations, citedItemOf, producedFor…),
  tests/integration/acces-canaux-reunion.test.ts (matrice, 34 cas), tests/unit/acces-citations.test.ts ;
  modifiés src/backend/modules/access/service.ts (filterMeetingDetail, filterMeetingProposal, reduceMeetingProposal, meetingReductions),
  tests/integration/acces-fuites-preparation-divergences.test.ts (attentes de FRR ; cas Wo rétabli)
Journal des contrats : | 2026-10-20 | src/backend/modules/access/service.ts, access/citations.ts (coordination ; tranche uc08-FRR de la fiche
  uc08-visibilite, D-UC08-7 (1), D-UC08-8) | Comportement de meetings.get, updateNotes, setMeetingType, schedule et createProposal pour un
  compte qui ne lit pas tout. Au lecteur de la réunion, l'objet illisible créé par une proposition de création de la réunion est rendu
  réduit (ref, titre consigné par le premier événement created, provenance consignée au lieu de manual ; état et champs vides, rev 0) dans
  produced[] et resultItem, par une seule règle, que l'objet soit supprimé ou non, et même si son lien produced_by a été retiré : le
  produced[] de ce compte peut donc être plus large que celui d'un lecteur de tout (le commentaire « liens produced_by » de
  MeetingDetail.produced ne vaut plus pour lui) ; ces entrées réduites viennent en fin de produced[], dans l'ordre des propositions (le
  lecteur de tout l'espace garde l'ordre du module). Tout autre objet illisible reste retiré, comme pour un compte qui ne lit pas la
  réunion ; à ce compte (Wo), aucune entrée réduite, mais i2 et i6 neutralisés. Propositions i2 et i6 neutralisées (champs, expected,
  toState, baseRev ; stale faux). proposals.create et proposals.reject inchangés (E1, C-11) | Aucun schéma modifié. Plus ouvert : titres
  consignés et décidés. Plus strict : champs proposés et indices |
STATUS, ligne UC-08 : « M1-d fermé par uc08-FRR (93c63c87) : les réponses de la réunion (meetings.get, updateNotes, setMeetingType,
  schedule, createProposal) rendent au lecteur de la réunion le titre consigné des objets qu'elle a créés, sans dépendre de leur
  suppression ni du lien produced_by, et neutralisent champs et indices (i1 restreint, i2, i3, i6) ; intégré (Linux) ; restent M1-g
  (FIP-a, FIP-b) et E1 (C-11) »
Commandes et résultats : npx vitest run tests/integration/acces-* tests/unit/acces-* : 226/226 (16 fichiers ; B11 ajouté par la
  finition X7) ; npm run typecheck, lint:boundaries, lint:overlaps : sans erreur ; node scripts/build.mjs puis
  node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts tests/e2e/meetings-invite.spec.ts tests/e2e/providers-meeting-source.spec.ts : 6/6 ;
  suite complète de l'assemblage (E2-b, FRR, fusion de la coordination f959094f) à 93c63c87 : 5 427 réussis, 10 échecs, tous
  d'environnement connus (documents-one ×4, extensions-x3-securite ×2, extensions-x3 ×1, formats-pieces ×2, formats-matrix ×1),
  5 échecs attendus, 139 ignorés ; typecheck, lint:boundaries et lint:overlaps propres ; rouges avant : service.ts et citations.ts de d02400eb avec les essais nouveaux, B10 (suppression)
  et le cas Wo en échec ; mutations (une à une, rouge montré, retirées) : N1 (stale gardé), N2 (i3 trop filtré), N3 (élément cité =
  resultItemId : citedItemOf, B6 Pat, B6b Tom), N4, N7, N8 (copie au point : A1, E2), m1, m2, m3a, m3b, N9 et N11 (suppression : B10), N10
  (réduction sans lecture de la réunion : cas Wo), N12 (méthode recordings.* non classée : G1), X1 à X6 de la relecture, X7 (dernier
  created retenu : B11) ; revue indépendante : tour 1 non approuvée (2 majeurs), tour 2 approuvée (0 bloquant, 0 majeur, 3 mineurs,
  traités : limite à faire acter, X7, documentation) ; npm run verify après fusion à blanc sur la coordination : à faire par la
  coordination au moment C
Limites et décisions ouvertes (à faire acter) : produced[] d'un lecteur partiel plus large que celui d'un lecteur de tout (lien produced_by
  retiré ou objet supprimé : prix voulu de la non-déduction) ; ordre de produced[] (entrées réduites en fin de liste, dans l'ordre des
  propositions) ; Wo, qui écrit la réunion sans la lire, garde i2 et i6 [P] ; la provenance consignée remplace manual (m2) ; A1 relève
  de la copie au point (m5) ; P4 (Rex, proposals.reject) relève d'E1 (C-11, Q-E1) ; sans événement created lisible, aucune entrée
  réduite ; aucun e2e d'un lecteur partiel sur l'écran de la réunion (T1b). Sous la garde de RO-2, acces-canaux-reunion (6 cas) et
  acces-fuites-preparation-divergences (16 cas) passent au rouge : adaptés par RO-2 (fiche, §3, RO-2).
```

Gabarit d'une entrée (titre du commit : `uc08-<tranche> : …`, règle O-20) :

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

**Relecture du tour 2 de la v17** (rapport `…/scratchpad/v17/relecture-t2.md`, sondes `…/v17/rev-t2/`) : non approuvée, 0 bloquant,
4 majeurs (UC08-REGEN non traduite ; `authorizeServiceWrite` exclu de la sonde ; charge du prédicat ; exception qui rend l'élément entier),
9 mineurs ; réponses au §8. L'annexe de la relecture du tour 3 sera ajoutée après relecture. (Relecture du tour 1 : rapport
`…/scratchpad/v17/relecture-t1.md`, résumé et réponses au §8 du tour 2.)
