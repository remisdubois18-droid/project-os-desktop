> **Proposition de conception, version 17 (tour 2), révisée le 2026-10-20** selon la décision **UC08-SIMPLIFIER** du propriétaire
> (première version simplifiée), **UC08-REGEN** et **UC08-RO-IMPORT** (`docs/DECISIONS.md` l. 211-213), **Q-AP-ADM** (branche AP) et la
> **relecture hostile du tour 1 de la v17** (non approuvée : 1 bloquant, 2 majeurs, 9 mineurs ; réponses au §8). Statut : **à relire
> (tour 2)**. Branche `claude/chantier-uc08-visibilite`, tête réelle `e56869dc` (fusion `df8988fc` de la coordination `157fb758`, les
> décisions UC08 du 2026-10-20, puis le brouillon de cette fiche commité par la coordination). Intégrées : T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`), **E2** (`c674e4a3`), **ACC-1a**
> (`ac9058c7`), **RO-1** (`785839a7`), **T8-b** (`f0876a86`) ; d'autres domaines : `sd-T3a` (`7129ee55`), `sd-T2c` (`dd69c3ab`), `ap-T0`
> (`2f9d3406`). En construction par d'autres agents : **E2-b**, **FRR** (comportement inchangé par ce tour). **Première version : 12
> tranches à construire** (§3.3), dont **RO-1s prête maintenant** ; tranches et exceptions **reportées après la première version** :
> §3.6. Questions au propriétaire : aucune. Les chemins sous `/tmp` et `/dev/shm` désignent des sondes ou des arbres de session, non
> conservés dans le dépôt.

# Fiche de conception `uc08-visibilite`, version 17 (tour 2) : UC-08, ce que les vues respectent des droits

Révision du tour 1 de la v17 (`8adfbe26`, non approuvé), rédigée le 2026-10-20 dans la session UC08. Seul ce fichier est modifié ; aucun
commit ; aucun code. Sondes (§1.5) dans un arbre détaché de `e5a35efb` sous `/dev/shm/uc08v17t2/tree` (`node_modules` relié), retiré
ensuite. Chaque fichier:ligne cité pour une tranche de la première version est relu à `e5a35efb` (`grep -n`, `sed -n`) ; les références
de la section des reports (§3.6) gardent la tête de leur version (`8adfbe26`, `52339cf8`) et le disent.

**Base de cette révision.**

- **Tête réelle : `e56869dc`** (= `e5a35efb` + le brouillon de cette fiche, commité par la coordination ; aucun fichier de `src/` ni
  de `tests/` n'y change) ; `e5a35efb` = `df8988fc` (fusion de `origin/claude/cool-curie-c6snmd` = `157fb758` dans cette branche) + `4239f2f9`
  (UC08-REGEN, UC08-SIMPLIFIER) + `e5a35efb` (UC08-RO-IMPORT) [V : `git log`]. Depuis la tête du tour 1 (`33866b7c`), 39 fichiers de
  `src/` et `tests/` ont changé (E2, ACC-1a, RO-1, T8-b, `sd-T3a`, `sd-T2c`, `ap-T0`) [V : `git diff --stat 33866b7c e5a35efb -- src
  tests`] : les numéros de ligne d'`access/service.ts` (+21 après la l. 690, `accountWritesInProject`), de `core/proposals.ts`,
  `core/handlers.ts`, `providers/service.ts` et `documents/service.ts` ont bougé et sont relus.
- **Décisions nouvelles** : UC08-REGEN, UC08-RO-IMPORT, UC08-SIMPLIFIER (`docs/DECISIONS.md` l. 211-213) ; Q-AP-ADM, inscrite sur la
  branche AP (`origin/claude/chantier-ap-assistants`, `docs/DECISIONS.md` l. 216, `e9aec0ef`), pas encore sur la coordination.
- **Constructions en cours** dans ce conteneur (`git worktree list`, lus sans y toucher) : E2-b, `.claude/worktrees/agent-a1d368c51bf0ee80c`,
  commit détaché `8c915873` (`providers/service.ts`, `AssistantsTab.tsx`, essai), en relecture (`/dev/shm/reve2b/tree`) ; FRR,
  `.claude/worktrees/agent-a3af460e754d95364`, à `4239f2f9`, rien de modifié à la relève.

**Légende.** **[V]** vérifié (fichier et ligne à `e5a35efb`, commande, ou sonde nommée) ; **[D]** décision du propriétaire, citée mot pour
mot ; **[C]** choix de la coordination (réversible, R-42) ; **[H]** hypothèse ou interprétation ; **[P]** proposition de cette conception ;
**[O]** point ouvert.

## 0. Synthèse

1. **La décision qui change la fiche** [D] UC08-SIMPLIFIER (l. 213, texte au §1.1) : « Je bouche toutes les fuites (sécurité). Un compte qui
   ne lit qu'une partie d'un projet est en lecture seule, avec une seule exception : modifier les champs et l'état de l'action où il est
   désigné. Je reporte après la première version : les écritures de réunion de Rémi, le partage d'enregistrements, les documents liés, les
   trois modes de désignation et le remplissage partiel du CDC. » Elle change UC08-PERIMETRE pour la première version ; les décisions
   Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et le mode « lecture + modification » de Q-DES-W restent acquises pour la suite.
2. **Première version** [P, traduction] :
   - **fuites bouchées** : E2-b et FRR (en construction), FIP-a, FIP-b, la vue partielle T1a, T1b, T1c, l'invité sur le poste détenteur
     T1g-n, T1g-e ;
   - **lecture seule du compte partiel, une seule exception** : `items.update` et `items.transition` **de l'action visée elle-même, dans le
     projet de la cible, où le compte est désigné** (B1) ; tout le reste lui est refusé, réunions, assistant, partage, documents, import et
     connecteurs compris (UC08-RO-IMPORT) ; la régénération d'un document aussi (UC08-REGEN) : RO-1s (retrait des exceptions reportées de
     RO-1, déjà intégrée) puis RO-2 (branchement) ;
   - **rejet d'une proposition de réunion pour les comptes non partiels** (UC08-RJ-TOUS) : RJ ;
   - **droits annoncés à l'écran** (D-UC08-3 (c), D-UC08-6 (A), non reportés) : T2a, T2b (T2b, T2c et T3 du tour 1 réunies).
3. **Reportées après la première version** (§3.6, section propre) : `MEETING_WRITES`, `MEETING_SHARES` et l'extraction pour le compte partiel ;
   `DESIGNATED_DOCUMENT_WRITES` ; RO-1b ; les trois modes (ACC-1b, ACC-2, ACC-3, ACC-4, ACC-5, ACC-9) ; le remplissage partiel du CDC (besoin
   nouveau, UC08-REGEN, à concevoir) ; T8-c (absorbée par RO-2, qui réécrit la cellule des guides).
4. **Ce que devient RO-1** (intégrée, listes plus larges que la première version) : **tranche RO-1s**, qui retire de `partial-write.ts` les
   exceptions reportées et garde une seule règle et un seul aperçu [P : choix le moins risqué, §3, RO-1s] ; RO-2 l'appelle telle quelle.
5. **Défauts du tour 1** (§8) : B1 appliqué à l'action désignée (même projet, cas rouge et mutation ; contrainte des documents liés écrite au
   §3.6) ; M1 sans objet en première version (régénération refusée au compte partiel, limite M1-h) ; M2 : essais existants que RO-2 fait
   passer au rouge relevés par une sonde de la règle simplifiée, attribués, notes à CF, SEC, AP ; m1 à m9 traités.
6. **Ordre** (§3.2) selon la table du registre « Fichiers partagés entre sessions : ordre de passage » ; la simplification retire
   `uc08-ACC-1b` de la file de `catalog.ts`, `uc08-ACC-3` de celle d'`access/service.ts` et `uc08-ACC-4` de celle de `docs/guide/**`, et
   demande d'y inscrire T1a, T1c, T1g-n, T2a, T2b et, au besoin, RJ (§4.3, C-21).
7. **Statut proposé pour STATUS** [P] (C-4) : composition dans le Studio « vérifié (Linux) » ; respect des droits « intégré, avec manques
   M1-d, M1-g, M2, M7, M8 (première version : exception unique), M9 et M3 (E2-b) » ; lecture seule du lecteur partiel sur le poste
   détenteur « conçu, non disponible (UC08-SIMPLIFIER) » jusqu'à RO-2 ; écritures de réunion, assistant, partage, documents liés et modes
   d'accès des personnes désignées « reportés après la première version (UC08-SIMPLIFIER) » ; granularité par champ et vue réservée « non
   prévues pour l'instant (D-UC08-5, D-UC08-6) » ; copie partielle reçue « vérifié (Linux) ». Elle remplace la fin de STATUS l. 55.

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

- **[D] Arbitrages du 20 octobre 2026** (`docs/DECISIONS.md` l. 179-185 et 206-213) :

  | Code | Décision ou réponse (mot pour mot) |
  |---|---|
  | Q-RO-SH | « (a) : un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies, selon ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace. Un compte dont les rôles ne permettent pas ce partage reste refusé. » |
  | Q-DES-DOC | « (b) : sur un document lié à une action où elle est désignée, une personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère une nouvelle version, sans l'archiver ni le supprimer ; les versions précédentes restent. » |
  | UC08-PERIMETRE | « Tout garder : le périmètre de la fiche `uc08-visibilite` (sécurité et lecture seule, personnes désignées avec les trois modes, écrans) est construit en entier, dans l'ordre prévu (sécurité d'abord), sans report après la première version. » |
  | UC08-RJ-TOUS (I-n) | « Oui, pour tous (Recommandé) » : « toute personne qui peut modifier une réunion peut en rejeter les propositions, qu'elle lise tout le projet (Max) ou seulement une partie (Rémi) ; l'acceptation ne change pas. » |
  | UC08-TEST-ASSIST (I-j) | « Oui, il reste permis (Recommandé) » : « le test ne touche aucun projet ; la lecture seule du projet ne s'applique pas ; Rémi le garde si ses rôles dans l'espace le permettent. » |
  | UC08-TRANSCRIRE (I-l) | « Oui, il transcrit (Recommandé) » : « transcrire fait partie de « tenir » sa réunion (Q-RO) ; selon ses rôles ; le service de transcription reste celui de l'espace. » |
  | UC08-MOI-PARTIEL (I-i) | « Oui, lecture seule (Recommandé) » : « Carla est en lecture seule, sauf les exceptions déjà décidées (actions où elle est désignée, ses réunions). » |
  | UC08-RELIRE-DOC | « Oui, c'est un dépôt (Recommandé) » : « le bouton enregistre une nouvelle version ; les précédentes restent ; même résultat qu'un dépôt de version. » |
  | UC08-REGEN | Réponse du propriétaire, mot pour mot : « si elle doit généré le CDC faut bien qu'elle puisse voir tous les éléments car sinon il serait incomplet par contre si on demande a une personne de remplir qu'une partie du cdc il faut qu'elle voit que la partie qui la concerne ». Reformulation reposée, réponse mot pour mot : « celui qui génère le CDC complet doit tout voir, et celui qui ne remplit qu'une partie ne voit que sa partie ». « **Revu aussitôt par UC08-SIMPLIFIER** (ci-dessous) : le remplissage partiel est reporté après la première version. » |
  | UC08-RO-IMPORT | Question : « Pour Carla, qu'est-ce qui l'emporte ? » Réponse : « La lecture seule (Recommandé) » : « sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur ; la règle de SEC-3 reste vraie pour les autres comptes (à transmettre aux sessions SEC et CF par la coordination). » |
  | UC08-SIMPLIFIER | Question : « Pour la gestion des droits, quelle ambition pour la première version ? » Réponse : « Simplifier (Recommandé) » — option décrite : « Je bouche toutes les fuites (sécurité). Un compte qui ne lit qu'une partie d'un projet est en lecture seule, avec une seule exception : modifier les champs et l'état de l'action où il est désigné. Je reporte après la première version : les écritures de réunion de Rémi, le partage d'enregistrements, les documents liés, les trois modes de désignation et le remplissage partiel du CDC. Environ la moitié des tranches en moins. » « Change, pour la première version, UC08-PERIMETRE (« tout garder ») ; les décisions Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et le mode « lecture + modification » de Q-DES-W restent acquises pour la suite, non construites en première version (à relire par la coordination). » |

- **[D] Q-AP-ADM** (branche AP, `docs/DECISIONS.md` l. 216, `e9aec0ef`) : « Réponse du propriétaire, mot pour mot : « Autoriser » — option
  retenue : « Le refus ne vise que les demandes sur le projet. Camille garde l'assistant Administration si ses rôles le lui permettent,
  puisqu'il ne lit aucune donnée du projet Voirie. » »
- **[D] SEC-1, SEC-3** (branche SEC, `docs/DECISIONS.md` l. 211, 213, `7fb14b69`, `9f7530fb`) : SEC-3 « Pas de création par import
  (Recommandé) » (« pour un compte partiel, l'import ne fait que mettre à jour les objets qu'il voit »). UC08-RO-IMPORT tranche ce qui
  l'emporte pour un compte partiel sur un projet où il est partiel.

### 1.2 Ce que les textes disent pour la première version, et les traductions

**Règle de la première version** [D UC08-SIMPLIFIER, D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL, UC08-RO-IMPORT, UC08-REGEN] :

- Un compte de portée partielle au sens du code (`projectReach(...) === 'partial'`, `reach.ts` l. 54-83, lecture sous règle « @moi »
  comprise, l. 67-76) est en lecture seule sur ce projet, sur tout poste. Une seule exception : **modifier les champs et l'état de l'action
  où il est désigné**.
- Traduction [P] (I-c, I-k, B1) : `items.update` et `items.transition` (`catalog.ts` l. 185, 187), **sur l'action visée elle-même**
  (`target.objectId`), **élément enregistré du projet de la cible** (`lookup.item(objectId).projectId === target.projectId`), dont le type
  porte le trait `action` et où le nom du compte figure dans un champ `person` (`designatedOn`, ACC-1a, `src/core/access/designation.ts`
  l. 43-58, méthode **de ce projet**). Jamais une action d'un autre projet, jamais un élément relié à une action (lien `links`, genre
  `depends_on` entre projets compris, `CROSS_PROJECT_LINK_KINDS`, `entities.ts` l. 487), jamais les valeurs de l'appel (I-k).
- « selon ses rôles » (Q-DES-W) : la lecture seule ne fait que ne pas refuser ; la décision ordinaire décide.
- Tout le reste est refusé au compte partiel sur ce projet, en particulier : les écritures de ses réunions et le rejet de leurs
  propositions (Q-RO, reporté), la transcription (UC08-TRANSCRIRE, reportée avec Q-RO), l'extraction et la publication (Q-RO-IA,
  reportées), le partage des enregistrements (Q-RO-SH, reporté), toute écriture d'un document, dépôt, régénération et « Enregistrer comme
  nouvelle version » compris (Q-DES-DOC, UC08-RELIRE-DOC, reportés ; régénération : UC08-REGEN), l'import et les connecteurs
  (UC08-RO-IMPORT), toute acceptation, suppression, rétablissement et création, `links.*`, `providers.run` et `providers.ask` sur le projet.
- **Hors du prédicat** (cible d'espace, aucune donnée du projet) : `providers.test` [D UC08-TEST-ASSIST] ; l'assistant Administration,
  `providers.ask` et `providers.askPreview` sans `projectId` (cible d'espace : `project()` sans paramètre, `targets.ts` l. 138-142) [D
  Q-AP-ADM]. Toute autre cible d'espace est hors du prédicat **par construction** (le prédicat porte sur le projet de la cible) [P, règle de
  conception, non attribuée à une décision ; m5 (d)].
- **Comptes non partiels** (portée `entire` ou `none`, invités) : rôles inchangés (Q-PART (a)) ; **le rejet d'une proposition d'une
  réunion est décidé sur la réunion** [D UC08-RJ-TOUS] : tranche RJ ; pour un compte partiel, ce rejet est une écriture de sa réunion,
  reportée.
- **Désignation par mode** (D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W, `read_write` de Q-DES-W) : reportée ; en première version, une personne
  désignée qui ne lit pas l'action n'en reçoit rien de plus (ni lecture, ni « Mon travail »).

**Ce qui reste décidé et construit en première version** [D] : un compte ne reçoit que ce qu'il lit (UC-08, R-21) ; sur son poste, une
personne à accès partiel reçoit sa partie en lecture seule (Q-10 (ii)) ; un lecteur des réunions voit le compte rendu entier et le titre des
éléments de la réunion (D-UC08-7 (1), D-UC08-8) ; un invité reçoit le compte rendu, les décisions et actions créées selon sa règle (10A),
et les documents produits même masqués (D-SD-8, Q-DOC (a)) ; boutons absents avec note (D-UC08-3 (c)) ; vue masquée si aucun type lisible
(D-UC08-6 (A)).

**Interprétations gardées** [P] : I-a (« titre » = texte consigné par la réunion, événement `created`, `core/items.ts` l. 234-241) ; I-b
(désignée, Q-DES (b), nom libre, égalité stricte) ; I-k (valeurs enregistrées) ; I-e (invité : intitulé neutre, [O]) ; I-g (document
produit = document géré au critère de `docContext`, `documents/service.ts` l. 1422, lu par le port `managedDocuments`, FIP-a). Les autres
(I-c à I-o du tour 1 : réunions, assistant, partage, documents liés, modes) passent au §3.6.

**Limite M1-h** (régénération, relecture M1) [D UC08-REGEN ; V : sonde de relecture `regeneration.out`] : `documents.generate` d'un
document existant remplit la version avec **tous** les objets du projet (`dataContext`, `documents/service.ts` l. 1400-1409, appelé par `generate` l. 1737),
sans filtre d'accès ; « celui qui génère le CDC complet doit tout voir ». En première version, RO-2 la refuse à tout compte partiel ; un
compte de portée `none` qui écrit les documents sans lire le projet garde la génération : même famille que le constat E1 (§1.8, C-11).
L'aperçu d'un modèle avec les données d'un projet est déjà refusé à qui ne lit pas tout l'espace (`access/service.ts` l. 1227).

### 1.3 Exigences et état

| N° | Exigence | Source | État à `e5a35efb` |
|---|---|---|---|
| M1 | Aucune lecture ne rend au compte une donnée qu'il ne lit pas | UC-08, R-21 [D] | **Non tenu** : M1-a, b, c, e, f fermés ; M1-d : FRR (en construction) ; M1-g : FIP-a, FIP-b ; M1-h : limite (§1.2) ; E2 : **intégrée** (`c674e4a3`), E2-b en construction |
| M2 | Un compte qui lit une partie d'un projet voit cette partie, et seulement elle ; il y est en lecture seule, sauf l'action où il est désigné | D-UC08-2, Q-PART, UC08-MOI-PARTIEL, UC08-SIMPLIFIER, UC08-RO-IMPORT [D] | Poste à copie : tenu. Poste détenteur : message (T0), vue partielle non construite (T1a, T1b). Lecture seule du noyau : règle pure intégrée (RO-1, listes plus larges), à réduire (RO-1s) et à brancher (RO-2) |
| M3 | Une modification non autorisée est refusée, expliquée, tracée | UC-08, UC-36, R-21 | Tenu, sauf l'envoi avant refus (E2-b, en construction) |
| M4 | Boutons absents avec note | D-UC08-3 (c) [D] | Non tenu : T2a, T2b |
| M5 | Champ calculé non modifiable | UC-08, UC-11 | Tenu [V] |
| M6 | Droits par champ ou par vue | lecture (ii) d'UC-08 | Écarté pour l'instant (D-UC08-5, D-UC08-6) : limites écrites (T8) |
| M7 | Un invité voit la réunion où il est invité | R-48, 10A, D-SD-8 [D] | Son poste : tenu ; documents produits masqués : FIP-b. Poste détenteur : T1g-n, T1g-e |
| M8 | Une personne désignée… | D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W, Q-DES-W [D] | **Première version** : seule l'exception de la lecture seule (RO-2). Modes : reportés (§3.6) |
| M9 | Toute personne qui peut modifier une réunion en rejette les propositions | Q-RO (b), UC08-RJ-TOUS [D] | Non tenu pour un compte dont l'écriture ne couvre que les réunions : `meetings.rejectProposal` (`entity()`, `catalog.ts` l. 260) résolu sans type (`targets.ts` l. 149-157), refusé (`decision.ts` l. 58-59) [V : `t2-RJ`]. Première version : comptes non partiels (RJ) ; compte partiel : reporté |

**M1-d, information par information** (FRR, en construction, spécification inchangée) [V : C1, C2 à `dfacd919` ; `filterMeetingDetail`,
`access/service.ts` l. 1792] : d1 état actuel d'un élément créé (retiré en entier, à rendre pour l'objet créé par une proposition de création
seulement, i1) ; d2 titre d'un élément voisin d'une alerte (retiré) ; d3 champs proposés d'une proposition acceptée (à retirer, i2) ; d4
valeurs actuelles d'un élément visé (à retirer, i6) ; d5 titre d'un élément repris à l'ordre du jour (conforme, D-UC08-8) ; d6 compte rendu
(conforme, i7) ; d7 indices `stale`, `baseRev`, `expected` (à neutraliser, i6).

**M1-g** [V : C1] : sur le poste détenteur, Cara (« @moi ») et Bea (type « action »), invitées, lisent par `items.get` la décision créée par
la réunion ; `guestsOf` (`meetings/guests.ts` l. 25-43) nomme les invités pour tout objet lié par `produced_by` ; `guestReadGranted`
(`reach.ts` l. 135-146) accorde sans regarder la portée ; au point, `guestProducedFiltered` (`authority.ts` l. 1843) filtre les documents
produits aussi (FIP-b).

#### 1.3.1 Inventaire de la première version, pour un compte de portée `partial` sur le projet de la cible

| Méthodes | Avant RO-2 | Après RO-2 (première version) | Décision |
|---|---|---|---|
| `items.update`, `items.transition` de **l'action visée où il est désigné**, même projet | selon les rôles | **gardées selon ses rôles** | UC08-SIMPLIFIER, Q-DES-W |
| les mêmes sur une action non désignée, sur une action d'un autre projet, sur un élément relié à son action | selon les rôles | **refusées** | UC08-SIMPLIFIER ; B1 |
| `items.delete`, `items.restore`, `items.create`, `proposals.create` (sur son action comme ailleurs) | selon les rôles | **refusées** | Q-DES-W, D-UC08-2 |
| écritures `meetings.*` (`schedule`, `updateNotes`, ordre du jour, participants, pièces jointes, propositions, compte rendu), `items.*` d'une réunion, `meetings.rejectProposal`, `proposals.reject` | selon les rôles (Rémi : sauf le rejet, M9) | **refusées** | Q-RO (b) reporté (UC08-SIMPLIFIER) |
| `meetings.acceptProposal`, `proposals.accept` | selon les rôles | **refusées** | Q-RO (b), D-UC08-2 |
| `recordings.*` d'écriture (capture, accord, import audio, transcription, extraction) et `providers.run` imbriqué | selon les rôles | **refusées** | Q-RO, UC08-TRANSCRIRE, Q-RO-IA reportés |
| `recordingShares.publishProposals`, `publish`, `requestGrant`, `preview`, `stop`, `purge` | selon les rôles | **refusées** | Q-RO-IA, Q-RO-SH reportés |
| `documents.generate`, `importVersion`, `syncExternal`, `setArchived`, `applyDivergence`, `importFile` | selon les rôles | **refusées** | Q-DES-DOC, UC08-RELIRE-DOC reportés ; UC08-REGEN |
| `imports.execute` (`catalog.ts` l. 344), `connectors.run` (l. 395), `connectors.apply` (l. 386) | selon les rôles | **refusées** | **UC08-RO-IMPORT** |
| `providers.run` direct, `providers.ask` sur le projet, `links.create`, `links.delete`, toute administration précisée visant le projet | selon les rôles | **refusées** | Q-RO-IA, D-UC08-2 |
| `providers.test` ; `providers.ask` / `askPreview` sans projet (assistant Administration) | selon les rôles dans l'espace | **inchangées** (hors prédicat) | UC08-TEST-ASSIST ; Q-AP-ADM |
| lectures, méthodes « toujours permises » | — | inchangées | — |

### 1.4 Code existant (fichier:ligne à `e5a35efb`)

- **Accès** (`src/backend/modules/access/service.ts`, 3 264 lignes) : `ACCESS_RULES` l. 97 ; `ACCESS_NOTICES` l. 103 ; `MASKED_PROJECT` l. 118 ;
  `lookup` l. 433 ; `lookupWith` l. 467 ; `receivedReplayCovers` l. 587 ; `authorizeServiceWrite` l. 598-631 ; `accountReadsProject` l. 680 ;
  `accountWritesInProject` (`sd-T3a`) l. 699-709 ; `accountReadsItem` l. 715 ; `decideFor` l. 733 ; `check()` l. 741-837 (rejeu reçu l. 756 ;
  `shownName` l. 762 ; invité l. 772-782 ; copie partielle l. 789-799 ; fichiers sources l. 803-822 ; `if (decision.allowed) return;` l. 823 ;
  `recordDenial` l. 828, `FORBIDDEN` l. 830) ; `filterResult` l. 914 ; tri de la liste l. 984 ; `filterMeetingDetail` l. 1792 ; `filterMeetingProposal` l. 1803 ;
  `reduceMeetingProposal` l. 1812 ; `filterAlerts` l. 1817 ; `readsWithin` l. 2121 ; `readableItemsOf` l. 2145 ; `listsProject` l. 2207 ;
  `partialSummary` l. 2236 ; `guestPort` l. 2272 ; `copiesPort` l. 2283 ; `accountReach` l. 2324 ; `reachFor` l. 2330 ; `effective` l. 3197.
- **Règle pure intégrée (RO-1)** : `src/core/access/partial-write.ts` (256 lignes) — listes l. 29-112, `PartialWriteCall` l. 133-149, textes
  l. 156-171, `partialWriteRule` l. 190-211 (règles 1 à 8), `partialWriteRefused` l. 214, `resolvesToMeeting` l. 224, `partialWritePreview`
  l. 244 ; essai `tests/unit/acces-lecture-seule-regle.test.ts` (394 lignes). Aucun appelant [V : `grep -rn partial-write src`].
- **Désignation (ACC-1a)** : `designationFieldsOf` l. 21, `designatedOn` l. 43 (`src/core/access/designation.ts`).
- **Catalogue** (`src/core/access/catalog.ts`) : défaut « portée « espace » » l. 5-7 ; `entity`, `moduleEntity` l. 79, 81 ; `items.*` l. 184-189 ;
  `links.*` l. 191-192 ; `proposals.*` l. 196-203 ; `meetings.acceptProposal`, `rejectProposal` l. 259-260 ; documents l. 297-316 ;
  `imports.execute` l. 344 ; `connectors.apply` l. 386, `connectors.run` l. 395 ; `providers.test` l. 421, `run` l. 423, `askPreview`,
  `ask` l. 425-426 (`project()`) ; `buildRules` l. 654.
- **Cibles et décision** : `targets.ts` (`resolveTarget` l. 134-216, sans type l. 155-157 ; `resolveCallTarget` l. 222-233 ; `fromModule`
  l. 240-249) ; `decision.ts` l. 58-59 (portée de type : cible typée seulement).
- **Réunions** (`meetings/service.ts`, inchangé) : `context()` l. 241 ; `meetingOfProposal` l. 1085 ; `acceptProposal` l. 1108 ;
  `rejectProposal` l. 1129 ; « Cette proposition ne provient pas d’une réunion. » l. 1088 ; `meetings/access.ts` l. 16-41.
- **Noyau** : propositions du noyau, avec leurs propres événements (`core/proposals.ts` : création l. 328-330, acceptation l. 518-520, rejet
  l. 550) ; E2 : `assertCitableSource` (`core/proposals.ts` l. 356), `assertLinkKindCreatable` (`core/handlers.ts` l. 135),
  `assertProducedByRemovable` (l. 156) ; garde « copie reçue, en lecture seule » (`core/handlers.ts` l. 114-122) ; tri l. 40.
- **Assistants** (`providers/service.ts`, après `ap-T0`) : `prepare` l. 771 ; `preview` l. 814 ; `run` l. 818 ; `recordingGuard`
  (contrat, `contracts/api/providers.ts`) ; `recordingGuard.defer` lu l. 927.
- **Documents** (`documents/service.ts`, après `sd-T2c`) : `generate` l. 1682 ; `dataContext` l. 1400 (appelé par `generate` l. 1737) ; `docContext` l. 1422.
- **Point** (`sync-server/authority.ts`) : `guestProducedFiltered` l. 1843 ; `partialCopies` l. 2032. **Sync** : `entireProjectsNow`
  (`sync/service.ts` l. 814-822).
- **Guides** (T8, T8-b) : cellule UC-08 de `docs/guide/etats.md` l. 16 et de `docs/guide/03-methodes-studio.md` l. 9 ; essai
  `tests/unit/guide-limites-uc08.test.ts` (cas des états l. 46-51, des décisions l. 55-58, de Q-RO l. 59-66, de Q-RO-IA et Q-DES-W l. 67-75, des personnes désignées l. 76-81).
- **Écrans** : `ProjectPage.tsx` l. 204 (T0) ; `DocumentsTab.tsx` l. 78-91 (relevé automatique au retour) ; `AssistantsTab.tsx` (indice).

### 1.5 Essais exécutés et sondes

**Sonde `ro2s` de la v17, tour 2** (arbre détaché de `e5a35efb` sous `/dev/shm/uc08v17t2/tree`, `node_modules` relié ; correctif
`sonde-ro2s.py`, sorties `run-ro2s.txt`, `ro2s.log`, gardés sous
`/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/t2/`) : une garde ajoutée dans `check()`
après une décision accordée (l. 823) refuse, à un compte de portée `partial` sur le projet de la cible, toute écriture ou administration
précisée **sauf** `items.update` et `items.transition` de l'action visée, du même projet, où il est désigné (`designatedOn`) : c'est la
règle de la première version (borne de RO-2 : `authorizeServiceWrite` non touché). Commande : `UC08_RO2S=1 npx vitest run tests/integration
tests/unit`.

Résultats [V] : 5 521 essais dans 506 fichiers ; avec la sonde, 38 en échec dans 11 fichiers ; chaque fichier en échec rejoué seul, avec et
sans la sonde (témoin, `ro2s-temoin.txt`) :

| Fichier | Avec la sonde | Témoin | Cause | Responsable |
|---|---|---|---|---|
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | 16 en échec sur 39 | 39 verts | comptes de portée `partial` : `documents.applyDivergence` et `documents.syncExternal` (Red, Wri, Wpj, Cel, Pre, Typ, Rul), `meetings.addAgendaPoint`, `updateNotes`, `createProposal` (Rui, Gus) | COORD (chantier `fuites-preparation-divergences`, intégré) |
| `tests/integration/acces-rattachement-reunion.test.ts` | 9 en échec sur 21 | 21 verts | comptes de portée `partial` : `links.delete`, `links.create` (Lia, Rémi-L), `proposals.create` (Tia), `meetings.createProposal` (Rémi) | COORD (E2, intégrée `c674e4a3`) |
| `tests/integration/connectors-lecteur-partiel.test.ts` | 1 sur 1 | vert | `connectors.run` (Coline, qui lit un objet du projet) | **CF** (CF-E1a) |
| `documents-one`, `extensions-x3-securite`, `extensions-x3`, `formats-pieces` (intégration et unitaire), `formats-matrix` | 4, 2, 1, 1, 1, 1 | mêmes échecs | environnement (lecteur OneNote, composants facultatifs) | — |
| `imports-planning-bornes`, `import-bornes-enregistrement` (unitaires) | en échec dans la suite complète | verts seuls, avec et sans la sonde | charge (bornes de durée) | — |

Refus relevés (`ro2s.log`, 33) : `documents.applyDivergence` 10, `documents.syncExternal` 5, `meetings.addAgendaPoint` 4, `links.delete` 4,
`proposals.create` 3, `recordings.extractActions` 2, `meetings.createProposal` 2, `meetings.updateNotes` 1, `links.create` 1,
`connectors.run` 1 ; **aucun essai existant ne passe par l'exception** (aucune entrée « désignée »). Borne : `authorizeServiceWrite` non
touché par la sonde (aucune opération de service d'un compte partiel n'y arrive : leur appel de premier niveau est refusé avant). **Guides** :
le texte de RO-2 appliqué dans l'arbre fait échouer 6 cas de `guide-limites-uc08.test.ts` (l. 46, 59, 67, sur les deux guides), ceux que
RO-2 réécrit ; `tests/unit-web/ux-aide-etats.test.ts` reste vert (3 sur 3) [V].

**Sonde `sonde-guides-ro2`** (Node seul, lecture des deux guides du dépôt) : texte de la cellule UC-08 que RO-2 écrit (§3, RO-2) et ses
attentes : à la tête, 26 vérifications fausses sur 34 ; avec le texte, 34 sur 34, que RJ soit intégrée ou non ; mutation « ce qui reste
permis » gardé pour l'exception : 4 fausses ; mutation « partage omis » des reports : 2 fausses [V].

**Sonde statique du catalogue** (`sonde-catalogue.mjs`, à `e5a35efb`) : 89 écritures ou administrations précisées hors espace (87 lues, plus
`access.assign`, `access.unassign`, écrites par étalement) ; `ap-T0` a ajouté `providers.ask` (`project()`) [V]. Avec RO-1s : 2
« partielles » (`items.update`, `items.transition`), 87 « refusées » [V, lecture statique ; à confirmer par `buildRules` dans l'essai].

**Sondes de la relecture du tour 1** (`…/scratchpad/v17/rev-t1/`) : `zz-rev17-lien-inter-projets` (B1 : lien `depends_on` de P vers un
document de Q, `link.ok: true`, `reachQ: "partial"`) ; `zz-rev17-regeneration` (M1 : `previewV2HasSecret: true`) ; `REV17_RO2` (M2 : listes
du tour 1 ; 9 essais rouges) ; ligne de RJ sur toute la suite (aucun essai existant changé, 5 388 essais, 10 échecs d'environnement).

**Sondes antérieures** (code inchangé pour ce qu'elles mesurent) : `t2-RJ`, `t2-suites` (v16) ; C1, C2, A1, P1, D1, RO1, RO2, W2 (`dfacd919`) ;
rev11b, rev12, rev13 ; sources dans le bloc-notes d'une session antérieure, absent de ce conteneur.

### 1.6 Branches, chantiers en cours, registre (procédure P-8)

Contrôle du **2026-10-20**, à `e56869dc` (`src/` et `tests/` identiques à `e5a35efb`) [V : `git fetch --all --prune` ; `git branch -r` ; `git rev-list --count` et `git diff --stat`
contre `origin/claude/cool-curie-c6snmd` = `157fb758` ; `git worktree list` ; `git grep`].

| Branche ou arbre | Tête | Non intégré | Fichiers touchés | Recoupement avec la première version |
|---|---|---|---|---|
| `claude/chantier-uc08-visibilite` | `e56869dc` | 8 commits | `docs/DECISIONS.md` (section UC08, l. 202-213), cette fiche (brouillon du tour 2 commité par la coordination) | — |
| `claude/chantier-ap-assistants` | `25da0a15` | 8 commits | `docs/DECISIONS.md` (Q-AP-ADM, l. 216), fiche AP v11 (approuvée, r3) | aucun fichier ; contenu : Q-AP-ADM (§1.2), O-17 (RO-2), T0p (point d'insertion d'E2-b), O-13 (E2-b d'abord) |
| `claude/chantier-cf-connecteurs` | `4cd5738a` | 4 commits | `docs/DECISIONS.md` (Q-CF-F), fiche CF | aucun fichier ; contenu : « les écritures d'un connecteur restent soumises au noyau objet par objet » (contredit par UC08-RO-IMPORT pour un compte partiel : note à CF, §3, RO-2) |
| `claude/chantier-sec-fuites-modules` | `f151749d` | 5 commits | `docs/DECISIONS.md` (SEC-1, SEC-2, SEC-3), fiche SEC | aucun fichier ; contenu : import d'un compte partiel (SEC-1, SEC-3) — UC08-RO-IMPORT (note à SEC, §3, RO-2) |
| `claude/chantier-sd-documents` | **absente du dépôt** | — | — | session SD lancée (registre l. 88) ; zone `documents/**`, `sync-server/**` : FIP-a, FIP-b (C-3, §4.3) |
| `.claude/worktrees/agent-a1d368c51bf0ee80c` (et `/dev/shm/reve2b/tree`, relecture) | `8c915873` (commit détaché, sur aucune branche) | 1 commit | `providers/service.ts`, `AssistantsTab.tsx`, essai | **E2-b** construite, en relecture, non intégrée (contrôle au début de `run()`, avant `prepare`, extraction reconnue par `callInfo()`, « jamais par `recordingGuard.defer` ») |
| `.claude/worktrees/agent-a3af460e754d95364` | `4239f2f9` | rien | — | **FRR** en construction |

- **Branches anciennes** (`claude/*` des chantiers A à U, `devin/*`, `codex/*`, `reprise/2026-10-14-*`) : sur les fichiers des tranches de la
  première version, le plus récent commit non intégré date du 2026-10-13 [V au tour 1, relecture du tour 1 ; aucune de ces branches n'a
  bougé depuis] ; historique d'avant la reprise du 2026-10-14 [H].
- **Chantiers actifs sans branche lisible** : IDENTITE (`src/core/access/**`, `src/backend/modules/access/**`, registre l. 191 ;
  `UC36.ecritures-services` l. 254 est « intégré ») et AUDIO (`recordings/**`, l. 261, 307) : aucune branche `codex/corrections-*` au dépôt.
  RO-1s, RO-2, T1a, T1c, T1g-n, T2a touchent la zone IDENTITE (C-3 comme les tranches précédentes) ; **plus aucune tranche de la première
  version ne touche `recordings/**`** (le port `meetingOfCall` du tour 1 est reporté).
- **Noms nouveaux** : aucune référence ne contient `designatedIn`, `meetingOfCall`, `acces-lecture-seule-noyau`, `acces-rejet-reunion` dans
  `src/` ou `tests/` [V : `git grep`] ; `partial-write.ts` n'est importé par aucun fichier de `src/` [V].
- **Registre à `e5a35efb`** : table « Fichiers partagés entre sessions : ordre de passage » (l. 543-559) ; « État au 2026-10-20 » (l. 539-541 :
  E2, ACC-1a, RO-1, T8-b intégrées) ; lignes périmées : l. 534 (« ordre ensuite sur `partial-write.ts` : RO-1 → ACC-1b → RO-2 → ACC-3 ») et
  l. 578 (« Bloquée : `uc08-RO` ») ; l. 574 porte désormais le bon chemin d'`access-precisions-m` (mineur 6 de la v16 levé).

### 1.7 Constats de la zone sync

CS-1, CS-2, M1-e corrigés. Règle gardée : **aucune tranche ne change `reach` (`entire`)**, seule entrée de la portée servie
(`entireProjectsNow`, `sync/service.ts` l. 814-822). `accountWritesInProject` (`sd-T3a`, l. 699) sur-approxime le dépôt d'un contenu au point
(« **avec ou sans règle, la règle n'étant pas évaluée** ») : RO-2 n'y touche pas ; une opération refusée par RO-2 au point n'est jamais
acceptée, le contenu déposé reste orphelin (sans lecture possible) [P : limite acceptée, ce n'est pas une décision d'écriture « hors des
rôles » au sens de la l. 696-697].

### 1.8 Constat E1 : écriture sans lecture (à la coordination, C-11)

Wil écrit les actions sans les lire : `items.update` lui rend l'élément entier [V : C2-WIL] ; `meetings.acceptProposal` rend à Max l'action
créée [V : RO2]. Même famille : la génération d'un document par un compte de portée `none` (M1-h). Hors des tranches de cette fiche.

### 1.9 E2 : intégrée (`c674e4a3`)

Les trois chemins qui créaient un lien `produced_by` vers une réunion sans droit sur elle sont fermés par E2 (règles 1 à 3 :
`assertLinkKindCreatable`, `assertProducedByRemovable`, `assertCitableSource`) ; limite de la migration qui retire le trait `meeting`
(§2.8, note du constructeur). Reste l'envoi au fournisseur avant le refus pour un appel direct (E2-b, en construction).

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
- **Refus par défaut, exception unique** [D UC08-SIMPLIFIER] : toute méthode **précisée** dont la cible vise un projet est refusée au compte
  `partial` sauf l'exception ; une méthode sans précision vise l'espace (`catalog.ts` l. 5-7) et reste hors du prédicat (mineur 7).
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
| `src/core/access/partial-write.ts` et son essai | COORD (zone IDENTITE au registre) | RO-1 (intégrée) → **RO-1s** ; RO-2 l'importe sans le modifier | fonctions pures ; non exportées par `src/core/access/index.ts` |
| **comportement des écritures d'un compte de portée `partial`** | Coordination | **RO-2** | aucun schéma ; refus `FORBIDDEN` nouveaux ; journal `CONTRACTS.md` §8 et ligne d'`ACCESS_NOTICES` |
| `src/core/access/catalog.ts` | COORD | RJ (une ligne), T1a, T1g-n, T2a | file du registre (§3.2) |
| `src/core/contracts/api/core.ts`, `entities.ts` | Coordination | T1a | additif : `projects.partialView`, `ProjectVisibility` |
| `src/core/contracts/api/meetings.ts`, `access.ts` | COORD, module `access` | T1g-n ; T2a | additif |
| `src/backend/modules/types.ts` (contrat des modules) | COORD | FIP-a (`managedDocuments`, `guestRelation`), T1g-n (`meetingsOfGuest`) | crochets facultatifs additifs ; journal « Module backend » |
| `src/backend/modules/documents/{index,managed}.ts` | **zone SD** (registre l. 88) | FIP-a | C-3 avec SD |
| `src/backend/sync-server/authority.ts` | **zone SD** | FIP-b | C-3 avec SD |
| Guides (`docs/guide/etats.md`, `03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`) | COORD (S) | **RO-2** (cellule réécrite selon UC08-SIMPLIFIER ; absorbe T8-c), FIP-b, T2b ; RJ si elle vient après RO-2 | file `docs/guide/**` (§3.2) |

### 2.5 Compatibilité avec les postes et les points anciens

- RO-1s : aucun appelant. Écrans (T1b, T1g-e, T2b) : aucun effet de version.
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
  projet de la liste du compte (`shownName`, l. 762), jamais l'objet.
- **Exception unique liée à l'objet visé** (B1) : la désignation est lue sur l'élément enregistré qui est la cible même de l'appel, du projet
  de la cible ; un lien écrit par le compte ailleurs (genre `depends_on`, inter-projets) n'ouvre rien.
- **Désignation par nom libre** (I-b) : un compte qui peut modifier une action peut y écrire un nom, ce qui ouvre à cette personne les champs
  et l'état de l'action **si ses rôles le permettent déjà** (la lecture seule ne fait que ne pas refuser) ; un compte partiel désigné peut
  retirer son propre nom et perd l'exception à l'appel suivant.
- **Refus distinguable** (m4) : le refus de RO-2 porte `details: { capability, readOnly: true }` [P], que les essais vérifient, pour qu'un refus
  d'un gestionnaire (`not_author`, `VALIDATION`) ne passe pas pour celui de la lecture seule.
- **Charge** : RO-2 n'évalue la désignation qu'après une décision ordinaire accordée, pour un compte `partial`, et pour les deux méthodes de
  l'exception (une lecture de l'élément, une méthode de projet).
- **Revue indépendante obligatoire** : E2-b, FRR, RO-1s, RJ, FIP-a, RO-2, T1a, T1c, T1g-n, FIP-b, T2a.

### 2.7 Hors ligne, conflits, Windows

Lectures locales. RO-2 : décision locale à l'origine, refaite au point. Droits ou objet changés entre l'affichage et l'enregistrement : le
noyau décide à l'écriture. Conflits : inchangés (`rev`). Windows : aucun code propre ; e2e dans la recette hébergée.

### 2.8 Limites de la première version (à écrire dans les guides par RO-2)

- **Pas de droits par champ ni de vue réservée à des rôles pour l'instant** [D D-UC08-5, D-UC08-6].
- **Le compte rendu nomme les éléments et leurs titres** (i7), y compris d'éléments que le lecteur ne peut pas ouvrir [D R1].
- **Lecture seule du compte partiel** [D UC08-SIMPLIFIER] : une seule exception, les champs et l'état de l'action de ce projet où il est
  désigné ; un rédacteur partiel ne tient plus sa réunion (ni notes, ni ordre du jour, ni compte rendu, ni enregistrement, ni rejet) tant
  que Q-RO (b) n'est pas construite ; un rédacteur qui doit tenir une réunion reçoit une lecture de tout le projet ou une permission qui
  couvre le projet hors de la portée partielle [P : recommandation d'usage à écrire au guide].
- **Import et connecteurs** [D UC08-RO-IMPORT] : un compte partiel n'importe aucun fichier et ne lance aucun connecteur sur ce projet.
- **Régénération d'un document** [D UC08-REGEN] : refusée au compte partiel ; un compte de portée `none` qui écrit les documents la garde
  (M1-h, E1).
- **Personne désignée qui ne lit pas l'action** : aucun accès en première version (modes reportés).
- **Copie partielle reçue** : en lecture seule (Q-10 (ii)) ; l'exception de la désignation ne s'applique que sur un poste qui détient le
  projet (Q-ACC-W).
- **Documents produits** [D Q-DOC (a)] : remis à tout invité en lecture seule ; avant FIP-b, absents de la copie d'un invité partiel dont la
  règle les masque.
- **Rattachement à une réunion** (E2, intégrée) : liens déjà créés gardés ; entre E2 et E2-b, texte déjà envoyé au fournisseur pour un appel
  direct non rattachable. **Critère « est une réunion » d'E2** (note du constructeur, mot pour mot) : « Critère « est une réunion » d'E2 : le
  type de l'objet porte le trait `meeting` dans la méthode de son projet. Après une migration qui retire ce trait d'un type conservé (EC-22),
  une ancienne réunion garde ses participants et ouvre encore la lecture à ses invités (`guestsOf`), mais E2 la traite comme un autre
  élément : la règle 3 n'y demande que « Lire un objet », la règle 2 aucune décision de plus (case relevée dans `acces-rattachement-reunion`) ».
- **Rejet décidé sur la réunion** [D UC08-RJ-TOUS] : pour les comptes non partiels en première version.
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

### Tranches en construction (autres agents) — comportement inchangé par ce tour

- **E2-b : refus avant l'envoi d'un appel direct avec une réunion source non citable** (UC-08 M3, UC-40) — fichiers
  `src/backend/modules/providers/service.ts` (`run()`, l. 818), `src/renderer/features/providers/AssistantsTab.tsx` (indice),
  `tests/integration/acces-rattachement-envoi.test.ts` (nouveau) ; arbre `agent-a1d368c51bf0ee80c`. Comportement : dans `run()` seulement,
  **au début, avant `prepare`** (l. 771, appelé par `run()`), si `p.sourceItemId` est donné et que **l'opération n'est pas l'envoi imbriqué
  de l'extraction**, reconnu par la méthode de premier niveau de l'opération (`callInfo().method === 'recordings.extractActions'` et
  `callInfo().depth > 0`, posés par le dispatcher), **jamais par un paramètre du client** (`recordingGuard.defer` compris, contrat public de
  `providers.run`) [m8], `this.s.proposals.assertCitableSource(p.projectId, p.sourceItemId)` (règle 3 d'E2, `core/proposals.ts` l. 356) ;
  refus `FORBIDDEN` avant tout envoi, même code et même message pour une source inconnue, d'un autre projet ou non accessible ; jamais au
  rejeu reçu. Essais (fournisseur simulé qui compte les requêtes) : Direct, source Copil : aucune requête, refus (rouge) ; source inconnue
  et d'un autre projet : même refus, aucune requête (rouge) ; sans source : requête (garde) ; compte qui écrit Copil : rattachées (garde) ;
  extraction (méthode de premier niveau) : brouillons créés (garde) ; **appel direct qui passe `recordingGuard.defer: true`** : refusé
  avant l'envoi (rouge ; mutation : exception lue sur `defer`). Ordre : première sur ces fichiers (registre, file `providers/service.ts`),
  puis `ap-T0p` ; la refonte de `run()` et `prepare` par T0p (fiche AP v11) vient après et garde ce contrôle en tête de `run()`.
- **FRR (`fuites-reunion-reponses`)** (UC-08 M1-d, UC-29) — `access/service.ts` (`filterMeetingDetail`, `filterMeetingProposal`,
  `reduceMeetingProposal`), nouveau `access/citations.ts`, essais `acces-canaux-reunion.test.ts` (§3.4), `acces-citations.test.ts`,
  `acces-fuites-preparation-divergences.test.ts` adapté ; arbre `agent-a3af460e754d95364` ; spécification du tour 1 inchangée (lignes i1
  restreinte, i2, i3, i6 ; i5, i7 inchangées) ; ouvre la file d'`access/service.ts`.

### Tranches de la première version

#### RO-1s : retrait des exceptions reportées de la règle pure — prête maintenant

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL, UC08-SIMPLIFIER.
- **Pourquoi une tranche** [P] : RO-1 (intégrée) contient les exceptions du tour 1 (réunions, extraction, publication) dans la règle **et**
  dans l'aperçu. Que RO-2 n'en appelle qu'une partie (en passant `targetIsMeeting: false`, `callMeeting: null`) laisserait l'aperçu annoncer
  « partielle : sur les réunions » des capacités que la garde refuse (R-21 : l'aperçu dit ce que fait la garde) et des chemins de code vivants
  que rien n'essaie. Retirer les exceptions de la règle pure, sans appelant, est le changement le moins risqué : un fichier, un essai, aucun
  comportement de l'application.
- **Lancement** : prête maintenant — RO-1 intégrée (`785839a7`), aucune autre tranche sur `partial-write.ts`, aucun appelant [V].
- **Fichiers** : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`.
- **Contenu** :
  - **garde** `DESIGNATED_WRITES` (`items.update`, `items.transition`), `partialWriteRule`, `partialWriteRefused`, `partialWritePreview`,
    `explainPartial`, `PARTIAL_WRITE_MESSAGES` ;
  - **retire** `ACCEPTANCES`, `MEETING_WRITES`, `MEETING_MODULE_METHODS`, `EXTRACTION_SEND`, `CALL_MEETING_METHODS`,
    `PUBLICATION_SERVICE_WRITE`, `MEETING_NAMESPACE_REFUSED`, `ASSISTANT_PREFIXES`, `resolvesToMeeting`, `CallMeeting`, les classes de
    passage `meeting`, `extraction`, `publication` et les refus `acceptance`, `assistant` ; l'en-tête du module dit : « Exceptions reportées
    après la première version (UC08-SIMPLIFIER) : réunions (Q-RO (b)), extraction et publication (Q-RO-IA), partage (Q-RO-SH), documents liés
    (Q-DES-DOC) — fiche `uc08-visibilite` §3.6 ; conception et code du tour 1 : `785839a7` » ;
  - **`PartialWriteCall`** = `{ method: string; nature: AccessNature; always: boolean; targetProjectId: string; designatedIn: string | null }`
    — `designatedIn` : projet de l'élément enregistré visé (la cible elle-même) sur lequel le compte est désigné, calculé par RO-2 ; `null`
    sinon ;
  - **règles** : 1. `nature === 'read'` ou `always` → `pass: 'not_write'` ; 2. `designatedIn !== null && designatedIn === targetProjectId &&
    DESIGNATED_WRITES.has(method)` → `pass: 'designated'` ; 3. refus `designated` si `designatedIn === targetProjectId`, sinon `read_only` ;
  - **textes** [P, apostrophes typographiques, préfixe commun] : `read_only` « Lecture seule : votre compte ne lit qu’une partie de ce
    projet. » ; `designated` « Sur une action de ce projet où vous êtes désigné·e, votre compte, qui ne lit qu’une partie de ce projet, peut en
    modifier les champs et en changer l’état ; toute autre écriture lui est refusée. » ; aperçu `partial` : « Lecture seule : votre compte ne
    lit qu’une partie de ce projet ; permise seulement sur les actions où vous êtes désigné·e (modifier, changer l’état). » ;
  - **aperçu** : `null` pour une lecture, une méthode « toujours » ou une cible `workspace` ; `partial` (classe `designated`) pour
    `DESIGNATED_WRITES` ; `denied` (texte `read_only`) sinon.
- **Essais** (l'essai de RO-1 est réécrit ; « capable d'échouer » = la mutation nommée le fait échouer) :
  - lecture et `always` : aucun refus ;
  - `items.update`, `items.transition` avec `designatedIn` = projet de la cible → passent ; **`designatedIn` = un autre projet → refus
    `read_only`** (B1 ; mutation : égalité de projet retirée) ; `designatedIn` `null` → refus `read_only` ;
  - avec `designatedIn` = projet de la cible : `items.delete`, `items.restore`, `items.create`, `proposals.create`, `links.create`,
    `documents.importVersion` → refus `designated` (mutation : `items.delete` ajoutée à `DESIGNATED_WRITES`) ;
  - reportés et UC08-RO-IMPORT, avec `designatedIn` `null` : `meetings.updateNotes`, `meetings.rejectProposal`, `meetings.acceptProposal`,
    `proposals.accept`, `recordings.transcribe`, `recordings.extractActions`, `providers.run`, `recordingShares.publish`,
    `recordingShares.publishProposals`, `documents.generate`, `documents.syncExternal`, `imports.execute`, `connectors.run`,
    `connectors.apply` → refus `read_only` (mutation : liste `MEETING_WRITES` remise avec une règle qui la laisse passer) ;
  - administration et écriture du projet (note du constructeur de RO-1) : `connectors.setSecret`, `access.assign` (nature `admin`),
    `projects.update` → refus `read_only`, `denied` dans l'aperçu ;
  - textes des refus et de l'aperçu fixés mot pour mot (R-21, R-51) ;
  - **cohérence, énoncé unique** : pour chaque règle `R` de `buildRules(API_MODULE_PARAMS)` de nature `write` ou `admin`, non « toujours », de
    cible autre que `workspace`, `E(R)` = classes de passage sur toutes les combinaisons de `designatedIn` (`null`, projet de la cible, autre
    projet) ; `partialWritePreview(R)` vaut `denied` si `E(R)` est vide, `partial` avec `E(R)` sinon ; **aucune combinaison ne rend
    `pass: 'not_write'`** (note du constructeur) ; `null` pour toute autre règle — l'exemple de cible d'espace `providers.test` est
    commenté par [D UC08-TEST-ASSIST] ;
  - **liste exacte des capacités « partielles »** : `['items.transition', 'items.update']` (la décision) ; les comptes (89 au catalogue, 87
    refusées) ne sont donnés qu'en valeur de sonde, jamais en assertion (m7).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`src/core/access/**`, zone IDENTITE).
  **Estimation** : 1 à 2 h.

#### RJ : rejet d'une proposition de réunion décidé sur la réunion, comptes non partiels — en file (`catalog.ts`)

- **UC.** UC-08 (M9), UC-29, UC-36 ; [D] UC08-RJ-TOUS (« toute personne qui peut modifier une réunion peut en rejeter les propositions […] ;
  l'acceptation ne change pas »). En première version, seuls les comptes non partiels en profitent : pour un compte partiel, RO-2 refuse le
  rejet (écriture de sa réunion, reportée).
- **Lancement** : file du registre pour `catalog.ts` : `ap-T17` → `sd-T1c` → **`uc08-RJ`** ; RJ part quand `sd-T1c` est intégrée.
- **Comportement** [V : `t2-RJ` ; ligne de RJ rejouée sur toute la suite par la relecture du tour 1, aucun essai existant changé] :
  `catalog.ts` l. 260, `entity()` → `moduleEntity()` (aide l. 81) ; le module des réunions rend la réunion de la proposition
  (`meetings/access.ts` l. 20, 35-41), typée par `fromModule` (`targets.ts` l. 240-249) ; proposition hors réunion : même « Cette proposition
  ne provient pas d’une réunion. » (`meetings/service.ts` l. 1088) ; **`meetings.acceptProposal` ne change pas** (l. 259). Aucun contrat,
  aucune migration, aucun écran, **aucun guide** (RO-2 écrit l'état du rejet ; si RJ est intégrée après RO-2, elle demande un tour de
  `docs/guide/**` pour une clause, C-21).
- **Fichiers** : `src/core/access/catalog.ts` (une ligne) ; `tests/integration/acces-rejet-reunion.test.ts` (nouveau).
- **Essais** (mode équipe ; **uniquement des comptes non partiels**, pour que RO-2 ne change pas cet essai — M2) :
  - **rouges** : **MaxE** (lit tout le projet, n'écrit que le type réunion : le Max de la question UC08-RJ-TOUS) et **MaxO** (lit tout le
    projet, n'écrit que l'objet Copil) rejettent une proposition de Copil ; motif au journal de la réunion (`proposal_rejected`) [V : code,
    `decision.ts` l. 58-59 ; même mécanisme que Rémi et Obj1 dans `t2-RJ`] ;
  - **gardes** : MaxO2 (lit tout, écrit l'objet Copil2) et TiaE (lit tout, écrit le type action) refusés avant et après ; **Basile** (lit tout le
    projet, groupe `meetings` en écriture sur le projet) : rejet accepté avant et après, **`meetings.acceptProposal` accepté avant et après**
    (garde de l'acceptation portée par un compte non partiel, M2) ; `meetings.acceptProposal` refusé à MaxE et MaxO avant et après
    (mutation : `acceptProposal` typée aussi) ; proposition hors réunion : même `VALIDATION` (mutation : résolution par l'historique cassée) ;
    la même opération de MaxE rejouée au point réel : acceptée, proposition rejetée sur les deux postes.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Moment A** : C-3 (`catalog.ts`, une ligne du bloc des
  réunions). **Estimation** : 1 à 1,5 h.

#### FIP-a (`fuites-invite-produits`, partie 1) : décisions et actions produites, 10A sur le poste détenteur — en file (après FRR)

- **UC.** UC-30, UC-08 (M1-g) ; [D] 10A, Q-14, Q-DOC (a).
- **Lancement** : FRR intégrée (file d'`access/service.ts` : `uc08-FRR` → **`uc08-FIP-a`**) ; `sd-T2c` intégrée [V] ; C-3 avec SD pour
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

#### RO-2 : lecture seule imposée par le noyau au compte de portée `partial` (exception unique) — en file (après FIP-a et RO-1s)

- **UC.** UC-08 (M2), UC-36 ; [D] D-UC08-2, Q-PART (a), Q-DES-W (b) (exception), UC08-MOI-PARTIEL, UC08-SIMPLIFIER, UC08-RO-IMPORT,
  UC08-REGEN, UC08-TEST-ASSIST, Q-AP-ADM.
- **Lancement** : file d'`access/service.ts` : `uc08-FRR` → `uc08-FIP-a` → **`uc08-RO-2`** ; RO-1s intégrée ; ACC-1a et E2 intégrées [V] ;
  première de la file `docs/guide/**`. N'attend pas RJ (ses essais tiennent compte de l'état de RJ).
- **Prédicat** : compte (de l'appel, ou de l'opération de service) dont `reachFor(account, projectId)` vaut `'partial'` (`access/service.ts`
  l. 2330) sur le projet de la cible résolue ; mode équipe ; hors rejeu reçu ; cible d'espace hors prédicat (`providers.test` [D
  UC08-TEST-ASSIST], assistant Administration [D Q-AP-ADM]).
- **Comportement** :
  1. **`check()`** : après la décision ordinaire, les permissions dérivées et les fichiers sources (avant `if (decision.allowed) return;`,
     l. 823), si la décision est accordée et le prédicat vrai : `partialWriteRefused({ method, nature, always, targetProjectId:
     target.projectId, designatedIn })`, où `designatedIn` n'est calculé que pour `DESIGNATED_WRITES` avec `target.objectId` : `item =
     this.lookup.item(target.objectId)` ; si `item` existe, **`item.projectId === target.projectId`** et `designatedOn(item, account.name,
     this.s.projects.methodOf(this.s.projects.get(item.projectId)))` (ACC-1a), alors `item.projectId`, sinon `null` ; refus `FORBIDDEN`,
     message de RO-1s, nom du projet masqué (`shownName`), trace `recordDenial`, `details: { capability: method, readOnly: true }` [P] ;
  2. **`authorizeServiceWrite`** (l. 598-631) : même règle pour le compte de l'opération, sauf au rejeu reçu (défense en profondeur : en
     première version, les opérations de service d'un compte partiel — import, connecteur, publication, extraction — sont déjà refusées à leur
     appel de premier niveau) ;
  3. **aperçu** (`effective`, l. 3197) : pour un projet où le compte est `partial`, chaque capacité d'écriture accordée prend la décision et
     l'explication de `partialWritePreview` ; `ACCESS_NOTICES` (l. 103) gagne la ligne [P] « Un compte qui ne lit qu’une partie d’un projet
     y est en lecture seule, sauf pour modifier les champs et l’état d’une action de ce projet où il est désigné ; les écritures de ses
     réunions, l’assistant, le partage des enregistrements, les documents liés et les modes d’accès des personnes désignées sont reportés
     après la première version. » ;
  4. **guides** (absorbe T8-c) — cellule UC-08 des deux guides, texte exact [P, essayé par `sonde-guides-ro2`] :
     - « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19) » devient « Q-RO-IA, Q-DES-W, `DECISIONS.md`, 2026-10-19 ; revues le 2026-10-20 par
       UC08-SIMPLIFIER, UC08-MOI-PARTIEL, UC08-RO-IMPORT, UC08-RJ-TOUS, UC08-TEST-ASSIST, `DECISIONS.md`, 2026-10-20) » ;
     - « lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer à un compte de
       portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet »), sauf sur les actions où il est
       désigné (D-UC08-2, Q-PART) » devient « lecture seule du lecteur partiel : intégré, non vérifié de bout en bout sur le poste qui détient
       le projet, où le noyau l’impose à un compte de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire
       un projet », ou sous une règle « @moi », UC08-MOI-PARTIEL), avec une seule exception : sur une action de ce projet où il est désigné,
       il en modifie les champs et en change l’état selon ses rôles (D-UC08-2, Q-PART, UC08-SIMPLIFIER) ; il n’y importe aucun fichier et n’y
       lance aucun connecteur (UC08-RO-IMPORT) » ;
     - le segment de T8-b qui va de « un rédacteur de réunion à portée partielle garde les écritures de sa réunion selon ses rôles » à
       « refus de la supprimer et de créer un élément : conçu, non disponible » devient « reportés après la première version
       (UC08-SIMPLIFIER), décidés mais non construits pour un compte de portée partielle : les écritures de sa réunion et le rejet de ses
       propositions (Q-RO), l’extraction et la publication des actions par l’assistant (Q-RO-IA), le partage des enregistrements (Q-RO-SH),
       les documents liés à une action désignée (Q-DES-DOC, UC08-RELIRE-DOC) et le remplissage d’une partie d’un document (UC08-REGEN) ;
       jusque-là, ces écritures lui sont refusées comme toute autre, l’acceptation d’une proposition comprise (Q-RO) ; rejet d’une proposition
       d’une réunion par toute personne qui peut modifier cette réunion sans être de portée partielle (UC08-RJ-TOUS) : <état de RJ> ; le test
       de connexion d’un assistant réglé pour l’espace ne touche aucun projet : hors de la lecture seule, selon les rôles dans l’espace
       (UC08-TEST-ASSIST) », où `<état de RJ>` est « intégré, non vérifié de bout en bout » si RJ est intégrée, « conçu, non disponible »
       sinon ;
     - « accès des personnes désignées : conçu, non disponible ( » devient « accès d’une personne désignée qui ne lit pas l’action (trois
       modes) : reporté après la première version (UC08-SIMPLIFIER), conçu, non disponible ( » ;
     - `guide-limites-uc08.test.ts` : les attentes de T8-b sur la clause Q-RO, Q-RO-IA, Q-DES-W et la lecture seule « conçu, non
       disponible » (cas l. 46-51, 59-66, 67-75) sont remplacées par les douze attentes et les cinq cas négatifs de `sonde-guides-ro2.mjs`, dont
       `not.toMatch(/ce qui reste permis/)`, `not.toMatch(/garde les écritures de sa réunion/)`, `not.toMatch(/reportés après la première
       version[^;]*: intégré/)` [V : 26 fausses à la tête, 34 sur 34 avec le texte, deux mutations attrapées].
- **Capacités retirées** : la table du §1.3.1. **Inchangés** : comptes `entire`, `none`, invités ; mode individuel ; lectures ; « toujours » ;
  cibles d'espace ; rejeu reçu ; `accountWritesInProject` (§1.7).
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, `effective`, `ACCESS_NOTICES`) ; guides (trois
  fichiers) ; `tests/integration/acces-lecture-seule-noyau.test.ts` (nouveau) ; `tests/integration/acces-canaux-reunion.test.ts` (C7b, C8,
  C10 réécrites, §3.4) ; **essais existants qui passent au rouge** (sonde `ro2s`, §1.5), adaptés par RO-2 avec leur attribution (C-3, P-6)
  ou par leur responsable :

  - `tests/integration/acces-fuites-preparation-divergences.test.ts` (16 cas ; COORD ; file de ce fichier : FRR → FIP-a → RO-2) : ses
    comptes de portée `partial` y vérifient les réponses des modules (refus communs, sans indice) ; RO-2 leur donne une portée qui n'est pas
    `partial` là où le cas porte sur le filtre du module (portée `none` pour un rédacteur sans lecture, lecture de tout le projet sinon), sans
    changer ce que vérifie le cas, et ajoute un cas « compte partiel : refus de lecture seule, `readOnly: true` » par méthode (C-3, P-6) ;
  - `tests/integration/acces-rattachement-reunion.test.ts` (9 cas ; E2, COORD) : même traitement pour Lia, Rémi-L, Tia et Rémi ; la
    revue indépendante de RO-2 vérifie que chaque cas d'E2 reste rouge sous sa mutation d'E2 (`assertLinkKindCreatable`,
    `assertProducedByRemovable`, `assertCitableSource`) ; un cas « Lia partielle : refus de lecture seule avant E2 » s'ajoute ;
  - `tests/integration/connectors-lecteur-partiel.test.ts` (1 cas ; **zone CF**) : `connectors.run` de Coline refusé [D UC08-RO-IMPORT] ; à
    adapter par CF avant l'intégration de RO-2 (note ci-dessous), ou par RO-2 avec annonce P-6 si CF n'a pas de tranche prête ;
  - `tests/unit/guide-limites-uc08.test.ts` (6 cas) : réécrits par RO-2 (point 4).

- **Essais** (`acces-lecture-seule-noyau`, mode équipe ; « rouge » : échoue avant RO-2 ; chaque refus vérifie `details.capability` et
  `readOnly: true`, m4) :
  - **Carla** (« @moi », UC08-MOI-PARTIEL ; désignée sur l'action A1 du projet Q ; rôle qui écrit les objets de Q) : `items.update` (titre,
    champ, phase) et `items.transition` de A1 acceptés avant et après (garde [V : W2] ; mutation : `DESIGNATED_WRITES` vidée) ;
    `items.delete`, `items.restore` de A1, `proposals.create` d'une modification de A1 : refusés (rouges) ; une décision de Q où elle est
    nommée (`decideur`, sans trait `action`) : `items.update` refusé (rouge ; mutation : prédicat sans la lecture sous règle) ; A1 dont elle
    retire son nom : modification acceptée, la suivante refusée (garde d'I-k) ;
  - **B1** : Carla, désignée sur l'action B1 du projet P (où elle lit tout), partielle dans Q, rôle qui écrit les actions de Q :
    `items.update` d'une action A2 de Q où elle n'est pas nommée → refusé (rouge) ; un élément de Q relié à B1 par un lien `depends_on`
    écrit par elle depuis P (`core/links.ts`, `CROSS_PROJECT_LINK_KINDS`) : `items.update` refusé (rouge) [mutations : désignation cherchée
    sur le compte (une action quelconque où il est nommé) au lieu de la cible ; désignation suivie par les liens ; égalité de projet retirée
    dans RO-2 — chacune fait passer un de ces cas] ;
  - **Tia** (lit et écrit le seul type « action ») : `items.update` d'une action non désignée, `items.create` d'une action à son nom,
    `items.update` qui l'ajoute au responsable, `links.create` : refusés (rouges [V : RO1, RO2]) ;
  - **Rémi** (lit et écrit le type réunion) : `meetings.updateNotes`, `meetings.schedule`, `items.update` de Copil,
    `recordings.transcribe`, `meetings.generateMinutes` : refusés (rouges ; reportés, UC08-SIMPLIFIER) ; `meetings.rejectProposal` : refusé
    (garde si RJ n'est pas intégrée, rouge sinon) ;
  - **Max** (lit le type réunion, groupe `meetings` sur le projet) : `meetings.acceptProposal`, `meetings.rejectProposal` (MAXR) refusés
    (rouges [V : RO2, `t2-RJ`]) ;
  - **Rexia** : `recordings.extractActions`, `providers.run` direct (sans source puis avec Copil), `recordingShares.publishProposals`
    refusés, aucune requête au fournisseur simulé (rouges [V : rev11b]) ;
  - **UC08-RO-IMPORT** : Carla, `imports.execute` d'un fichier sur Q, `connectors.run` et `connectors.apply` d'une connexion de Q :
    refusés (rouges) ; les mêmes par Basile (`entire`) : acceptés (gardes) ;
  - **UC08-REGEN** : Zoé (lit et écrit le seul type `note`, documents gérés), `documents.generate` avec `documentId` : refusé (rouge [V :
    `zz-rev17-regeneration`]) ; `documents.importVersion`, `documents.syncExternal({ documentId })` : refusés (rouges) ;
  - **hors prédicat** : Rémi, `providers.test` (rôles dans l'espace) : accepté avant et après (garde [D UC08-TEST-ASSIST] ; mutation :
    prédicat appliqué aux cibles d'espace) ; **demande O-17 d'AP**, mot pour mot : « RO-2 rejoue `providers-admin-ask` (face Q-AP-ADM : compte
    de portée `partial` admis auprès de l'assistant Administration, aucune donnée de projet envoyée ni rendue) si elle est intégrée après T2
    des assistants. Si T2 vient après RO-2, T2 rejoue l'essai elle-même. » ;
  - **gardes de Q-PART (a)** : Basile (`entire`) et Pia (`none`) : `items.update`, `items.delete`, `meetings.updateNotes`, `providers.run`
    direct, `documents.setArchived` acceptés avant et après ; MaxE (lit tout) : écritures de la réunion acceptées ; mode individuel inchangé ;
  - **rejeu reçu** : une écriture de Tia acceptée par le point avant que sa portée devienne `partial` est appliquée sans `receivedFailed`
    (garde) ;
  - **aperçu** : Tia sur le projet : `items.update` « partielle » (texte de RO-1s), `meetings.updateNotes` et `proposals.accept` « refusées » ;
    Basile : aperçu inchangé (`toEqual`) ; refus expliqué, une ligne au Journal.
- **Notes à transmettre (P-9)** :
  - **CF** : [D UC08-RO-IMPORT] « sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur » : RO-2 refuse `connectors.run`
    et `connectors.apply` (cible `entity()`, `catalog.ts` l. 386, 395) à un compte de portée `partial` sur le projet de la connexion ; la
    phrase de la fiche CF « Les écritures d'un connecteur restent soumises au noyau objet par objet » vaut pour les autres comptes ;
    `tests/integration/connectors-lecteur-partiel.test.ts` (Coline) passe au rouge : à adapter par CF avant l'intégration de RO-2, ou par RO-2
    avec annonce P-6 si CF n'a pas de tranche prête ;
  - **SEC** (SEC-1, SEC-3) : RO-2 refuse `imports.execute` (`optProject('target.projectId')`, l. 344) à un compte de portée `partial` sur le
    projet cible ; « la règle de SEC-3 reste vraie pour les autres comptes » (UC08-RO-IMPORT) ; l'import partiel conçu par SEC ne vaut que
    pour un compte qui n'est pas en lecture seule sur ce projet ;
  - **AP** (AC-15, O-17) : `providers.ask` et `askPreview` **sur un projet** refusés au compte partiel ; sur l'espace (assistant
    Administration), hors prédicat (Q-AP-ADM) ; O-17 rejouée ci-dessus.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh ; sonde de rejeu avant construction (`ro2s` à la tête) :
  Opus 5.5, high. **Estimation** : 5 à 8 h.

#### T1a : lecture distincte de la vue partielle et aperçu exact (noyau) — en file (après RO-2)

- **Lancement** : RO-2 intégrée (`access/service.ts`) ; tour de `catalog.ts` après RJ (C-21) ; E2 intégrée (`core/handlers.ts`) ; C-1, C-2.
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

- **Lancement** : FIP-a intégrée ; file `docs/guide/**` : `uc08-RO-2` → **`uc08-FIP-b`** ; C-3 avec SD (`sync-server/authority.ts`) ;
  `access/service.ts` seulement si T1g-n est intégrée.
- **Comportement** [D Q-DOC (a)] : `guestProducedFiltered` (`authority.ts` l. 1843) remet à l'invité partiel les documents produits par la
  réunion, en lecture seule, même masqués par sa règle ; les décisions et actions produites restent filtrées (10A). Guides : « documents
  produits : intégré, non vérifié de bout en bout ». Essai A3d (deux postes, point réel). **Modèle** : Opus 5.5, xhigh. **Estimation** : 2 à
  3,5 h.

#### T2a : droits annoncés, noyau (D-UC08-3 (c), D-UC08-6 (A)) — en file (après T1g-n)

`access.myItemRights`, `access.myTypeRights`, par la même fonction que `check()` (lecture seule de RO-2, copie reçue) ; fichiers
`api/access.ts`, `access/service.ts`, `catalog.ts` (tour à demander, C-21) ; essai `acces-droits-annonces`. Tia : `update: false` hors
désignation ; Carla : sur son action désignée, `update` et `transition` selon ses rôles, `delete: false`. **Modèle** : Opus 5.5, xhigh.
**Estimation** : 3 à 4,5 h.

#### T2b : droits annoncés, écrans et parcours (anciennes T2b, T2c, T3) — en file (après T2a et T1b)

Boutons absents avec note (`ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`) ; onglets déduits des types lisibles
(`projectNavAdapter.ts`) ; e2e : Carla modifie et fait avancer son action désignée, « Supprimer » absent avec la note ; Tia : boutons absents ;
guides : cellules de la lecture seule à « Vérifié sous Linux » (tour de `docs/guide/**` après FIP-b, C-21). **Modèle** : Opus 5.5, high.
**Estimation** : 6 à 10 h.

### 3.1 Fichiers par tranche et chevauchements

| Fichier | Tranches de la première version (dans l'ordre) | Autres, ordre du registre |
|---|---|---|
| `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | **RO-1s** | aucune |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | **RJ**, T1a, T1g-n, T2a | `ap-T17` → `sd-T1c` → `uc08-RJ` → (~~`uc08-ACC-1b`~~) → `ap-T6` → `ap-T9` → `ap-T15` → `ap-T14` ; T1a, T1g-n, T2a à inscrire (C-21) |
| `providers/service.ts`, `AssistantsTab.tsx` | **E2-b** (en construction) | `uc08-E2-b` → `ap-T0p` → `ap-T3` → `ap-T4` → `ap-T5` |
| `access/service.ts` | **FRR** (en construction), **FIP-a**, **RO-2**, T1a, T1c, T1g-n, FIP-b (si T1g-n), T2a | `uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` → (~~`uc08-ACC-3`~~) ; T1a, T1c, T1g-n, T2a à inscrire après RO-2 (C-21) |
| `docs/guide/**` (`etats.md`, `03-methodes-studio.md`, `guide-limites-uc08.test.ts`) | **RO-2**, FIP-b, T2b ; RJ si intégrée après RO-2 | `uc08-RO-2` → `uc08-FIP-b` → (~~`uc08-ACC-4`~~) ; T2b à sa place, RJ au besoin (C-21) |
| `tests/integration/acces-canaux-reunion.test.ts` | créé par FRR ; étendu par FIP-a, RO-2, T1c, T1g-n | un responsable à la fois (C-8) |
| `tests/integration/acces-fuites-preparation-divergences.test.ts` | FRR, FIP-a, RO-2 | — |
| `modules/types.ts` | FIP-a, T1g-n | `sd-T1d`, CF-R, CF5 au moment A |
| `documents/{index,managed}.ts`, `sync-server/authority.ts` | FIP-a ; FIP-b | **zone SD** (C-3) |
| `meetings/{service,index,guests}.ts`, `reach.ts`, `decision.ts`, `access/index.ts`, `contracts/api/{meetings,access}.ts` | FIP-a (`guests.ts`, `reach.ts`), T1g-n, T2a (`access.ts`) | — |
| `contracts/api/core.ts`, `entities.ts`, `core/handlers.ts`, `core/projects.ts`, `access/partial-read.ts` | T1a ; T1c (`partial-read.ts`) | — |
| écrans | T1b, T1g-e, T2b | — |

### 3.2 Ordre imposé

1. **Moment A de chaque tranche, par la coordination** (P-8, C-3, contrôle automatique, revue indépendante) ; la table « Fichiers partagés
   entre sessions : ordre de passage » du registre (l. 543-559) fait foi : une tranche ne commence sur un fichier qu'après l'intégration de
   celle qui la précède dans la file.
2. **Sécurité d'abord** : E2-b et FRR (en construction) ; RO-1s (prête maintenant) ; puis FIP-a, RO-2 ; les écrans après leur noyau.
3. **`providers/service.ts`, `AssistantsTab.tsx`** : **`uc08-E2-b` d'abord** → `ap-T0p` → `ap-T3` → `ap-T4` → `ap-T5`.
4. **`access/service.ts`** : **`uc08-FRR`** (ouvre la file) → `uc08-FIP-a` → `uc08-RO-2` → T1a → T1c → T1g-n → FIP-b (si T1g-n) → T2a.
5. **`catalog.ts`** : `ap-T17` → `sd-T1c` → **`uc08-RJ`** → T1a → T1g-n → T2a (insérées par la coordination, C-21) → tranches d'AP.
6. **`docs/guide/**`** : **`uc08-RO-2`** → `uc08-FIP-b` → T2b ; RJ entre deux si elle est intégrée après RO-2.
7. **`partial-write.ts`** : RO-1s seule (RO-2 l'importe).
8. **Écrans**, chacun après sa tranche de noyau : T1b (T1a) ; T1g-e (T1g-n, T1b) ; T2b (T2a, T1b).

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : RO-1s (sans appelant) ; RJ (ouvre le seul rejet décidé, l'acceptation
inchangée) ; E2-b (resserre) ; FRR (rend des titres décidés) ; FIP-a (réduit) ; **RO-2 (réduit les écritures d'un compte `partial`, ne décide
jamais sur une donnée libre)** ; T1a (n'ouvre ni l'historique ni `meetings.*`) ; T1c (FHL intégré) ; FIP-b (élargit une lecture décidée,
après E2) ; T2a, T2b (annoncent ce que décide `check()`).

### 3.3 Tranches de la première version : état et intégration qui les rend prêtes

Définition (C-17) : **prête** = aucune question ouverte, fichiers disjoints de toute tranche prête ou en construction ou prise au registre,
intégrable seule sans rouvrir un défaut, essais capables d'échouer ; sinon l'ordre est écrit.

| N° | Tranche | État | Devient prête dès l'intégration sur `origin/claude/cool-curie-c6snmd` de |
|---|---|---|---|
| — | E2-b | en construction (agent) | — |
| — | FRR | en construction (agent) | — |
| 1 | **RO-1s** | **prête maintenant** | — (RO-1 intégrée) |
| 2 | RJ | en file | `sd-T1c` (après `ap-T17`) |
| 3 | FIP-a | en file | FRR |
| 4 | RO-2 | en file | FIP-a et RO-1s |
| 5 | T1a | en file | RO-2 (et RJ sur `catalog.ts`) |
| 6 | T1b | en file | T1a |
| 7 | T1c | en file | T1b |
| 8 | T1g-n | en file | T1c, FIP-a |
| 9 | T1g-e | en file | T1g-n, T1b |
| 10 | FIP-b | en file | RO-2 (guides), FIP-a |
| 11 | T2a | en file | T1g-n |
| 12 | T2b | en file | T2a, T1b, FIP-b (guides) |

Douze tranches à construire, plus E2-b et FRR en construction, contre vingt-trois au tour 1 (§6). **Bloquée** : aucune. **Question** : aucune.

### 3.4 Essai partagé `acces-canaux-reunion` : chaque canal, chaque secret

Créé par FRR (spécification de la matrice : v14 du dépôt, `b1806751`, §3.4 ; lignes A1 à A6, B1 à B9, C1 à C6c, C9, D1, E1 à E3, F1, F2, H1
à H10 inchangées). Lignes changées par la première version :

| Ligne | Compte, canal | Présents exigés | Rouge à la tête | Corrigé par |
|---|---|---|---|---|
| C7b | Max (partiel) : `rejectProposal`, `acceptProposal` ; **MaxE, Basile** (non partiels) : `rejectProposal`, `acceptProposal` | Max : refus de lecture seule pour les deux ; MaxE : rejet accepté, acceptation refusée ; Basile : les deux acceptés | Max : oui (rejet et acceptation acceptés à la tête) ; MaxE : rejet (M9) | RO-2 (Max) ; RJ (MaxE) |
| C8 | Rémi (partiel) : participants, réunion, `schedule`, `recordings.*` | **refus de lecture seule** (reporté, UC08-SIMPLIFIER) | oui (acceptés à la tête) | RO-2 |
| C10 | Rexia : extraction, publication, `providers.run` direct | refus, aucune requête | oui | RO-2 |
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
- **M1, régénération** : UC08-REGEN — la régénération complète est réservée à qui lit tout le projet ; `documents.generate` ne revient pas
  dans `DESIGNATED_DOCUMENT_WRITES` sans ce contrôle ; le remplissage partiel est la fonction nouvelle à concevoir.
- **m5** : (a) `documents.applyDivergence` vers le document lui-même est une modification des champs du document ; (b) « sa réunion » pour
  le partage ne doit pas refuser l'arrêt d'un partage à son auteur selon le poste ; (c) Q-DES-DOC ne dit pas « selon ses rôles ».
- **m3** : cas négatif des guides étendu à « compte comme un dépôt ».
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
| D-UC08-7 (2) | R1 : préparation inchangée | §2.8 |
| D-UC08-2, Q-PART (a), UC08-MOI-PARTIEL | lecture seule imposée par le noyau, prédicat `partial` (lecture sous règle comprise) | RO-1s, RO-2 ; T1b ; T2b |
| **UC08-SIMPLIFIER** | exception unique : `items.update`, `items.transition` de l'action visée, même projet, désignation ; le reste reporté (§3.6) | RO-1s, RO-2 |
| Q-DES-W (b) | « selon ses rôles » pour l'exception ; mode `read_write` reporté | RO-2 ; §3.6 |
| **UC08-RO-IMPORT** | `imports.execute`, `connectors.run`, `connectors.apply` refusés au compte partiel ; notes à SEC et CF | RO-2 |
| **UC08-REGEN** | régénération refusée au compte partiel (M1-h) ; remplissage partiel reporté | RO-2 ; §3.6 |
| UC08-RJ-TOUS | rejet décidé sur la réunion, comptes non partiels | RJ |
| UC08-TEST-ASSIST, Q-AP-ADM | cibles d'espace hors prédicat | RO-2 (gardes, O-17) |
| D-UC08-3 (c), D-UC08-6 (A) | boutons absents avec note ; onglets déduits des types lisibles | T2a, T2b ; T1b |
| D-UC08-5 | limites écrites ; `items.update` pris en entier | T8 ; RO-2 (guides) |
| Q-DOC (a), D-SD-8 | documents produits remis à tout invité | FIP-a (B5d), FIP-b |
| Q-RO (b), Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC, UC08-TRANSCRIRE, D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W | acquises, reportées | §3.6 |
| UC08-PERIMETRE | changée par UC08-SIMPLIFIER pour la première version | — |

### 4.2 Interprétations [P] de la première version, restrictives et réversibles

- L'exception porte sur **l'objet visé lui-même**, du projet de la cible (B1) ; jamais par un lien.
- « selon ses rôles » : la lecture seule ne fait que ne pas refuser.
- `items.update` pris en entier (titre, champs, phase), faute de droits par champ (D-UC08-5).
- Cibles d'espace hors prédicat **par construction** ; seuls `providers.test` et l'assistant Administration sont nommés par une décision.
- `authorizeServiceWrite` applique la même règle (défense en profondeur).
- Aucune ne ferme une écriture que la première version garde, ni n'en ouvre une qu'elle refuse ; aucune question au propriétaire.

### 4.3 Choix et signalements à la coordination (moment A)

- **C-1** : amender le REP-2200 (lecture seule imposée par le noyau, exception unique de UC08-SIMPLIFIER ; boutons absents).
- **C-2** : `projects.list` accordé à tout compte qui détient une lecture (recommandé).
- **C-3** : responsables uniques au registre : `partial-write.ts` pour **RO-1s** (COORD, zone IDENTITE) ; `catalog.ts` pour **RJ** (file du
  registre) ; `access/**` pour FIP-a, RO-2, T1a, T1c, T1g-n, T2a (zone IDENTITE) ; **`documents/{index,managed}.ts` (FIP-a) et
  `sync-server/authority.ts` (FIP-b) avec la session SD**, dont c'est la zone (registre l. 88) ; `types.ts`, `meetings/**` (FIP-a, T1g-n) ;
  essais existants que RO-2 change (§3, RO-2) : `connectors-lecteur-partiel.test.ts` (zone CF) par CF ou par RO-2 avec annonce P-6.
- **C-4** : ligne UC-08 de STATUS (§0.7) à l'intégration.
- **C-5** : conception de T1g, (a1) recommandé. **C-8** : essais partagés et guides, un responsable à la fois. **C-10** : essai « invité
  relié » et 10A. **C-11** : E1 (et M1-h pour un compte `none`). **C-15** : titre consigné lu dans `created`. **C-16** : état intermédiaire
  avant RO-2 accepté. **C-17** : définition de « prête ». **C-19** : E3.
- **C-21 (nouveau) : files du registre** (table « ordre de passage », l. 543-559) — ce que la simplification retire et ce qu'elle demande :
  - **retirées** : `uc08-ACC-1b` de la file de `catalog.ts`, `uc08-ACC-3` de celle d'`access/service.ts`, `uc08-ACC-4` de celle de
    `docs/guide/**` (reportées, §3.6) ;
  - **à inscrire** : `access/service.ts` : `uc08-RO-2` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si elle touche ce fichier) →
    `uc08-T2a` ; `catalog.ts` : après `uc08-RJ`, `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a`, à leur tour parmi les tranches d'AP ; `docs/guide/**` :
    `uc08-T2b` à la place de `uc08-ACC-4`, et `uc08-RJ` après `uc08-RO-2` si RJ est intégrée après RO-2 ;
  - **registre à corriger** : l. 534 (« RO-1 → ACC-1b → RO-2 → ACC-3 » : désormais RO-1 → RO-1s, RO-2 n'écrivant pas `partial-write.ts`) ;
    l. 578 (« Bloquée : `uc08-RO` ») ; la ligne UC08 (l. 89) : première version selon UC08-SIMPLIFIER, `recordings/**` hors de la zone utile.
- **C-22 (nouveau) : transmissions P-9** : à CF et à SEC l'effet d'UC08-RO-IMPORT (notes du §3, RO-2) ; à AP, O-17 reprise dans RO-2 et
  AC-15 limité aux demandes sur un projet (Q-AP-ADM).

### 4.4 Questions au propriétaire

Aucune. UC08-SIMPLIFIER, UC08-REGEN et UC08-RO-IMPORT tranchent ce que le tour 1 laissait ouvert (régénération, import et connecteurs) ;
Q-AP-ADM tranche l'assistant Administration.

### 4.5 Points ouverts sans question

Alignement de l'invité (I-e) ; écrans de la réunion dans la vue partielle ; E1 (C-11, M1-h) ; E3 (C-19) ; liens `produced_by` créés avant
E2 ; contenu déposé au point par un compte partiel sans opération acceptée (§1.7) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : inventaire (§1.3.1), règle par information, essai sur tous les canaux (FRR, FIP-a).
- **Exception plus large que la décision** : une seule exception, liée à l'objet visé du même projet (B1) ; mutations écrites (RO-1s, RO-2).
- **Aperçu qui annonce plus que la garde** : RO-1s retire les exceptions de l'aperçu avec celles de la règle (cohérence à énoncé unique).
- **Lecture seule qui casse le travail courant** : un rédacteur partiel ne tient plus sa réunion en première version (décision assumée,
  UC08-SIMPLIFIER) ; recommandation d'usage écrite au guide (§2.8) ; essais existants relevés par la sonde `ro2s` et attribués.
- **Contradiction entre fiches** (CF, SEC, AP) : notes P-9 (C-22) avant l'intégration de RO-2.
- **Garde qui ne garde rien** : chaque refus vérifie `details.capability` et `readOnly` (m4) ; chaque garde a un compte qui passe la méthode à
  la tête.
- **Travaux concurrents** : files du registre (§3.2, C-21) ; P-8 avant chaque tranche ; E2-b et FRR en construction ne changent pas.
- **Points anciens** (E2, RJ, RO-2, FIP-b) : limites dites (§2.5).

## 6. Estimations [H]

R-52 : « estimations en durée réelle ». Étalonnage : environ une heure par 100 lignes de source, essais et un tour compris.

| Tranche | Contenu | Durée d'agent | Attente |
|---|---|---|---|
| E2-b, FRR | — | en construction | — |
| **RO-1s** | ~60 lignes retirées, ~40 écrites ; essai réécrit | 1 à 2 h | aucune |
| RJ | une ligne ; un essai d'intégration (~200 lignes, rejeu au point réel) | 1 à 1,5 h | `sd-T1c` |
| FIP-a | ~100 à 170 lignes ; trois essais | 3,5 à 5 h | FRR |
| **RO-2** | ~80 à 120 lignes (branchement, désignation, aperçu) ; essai d'intégration (~450 lignes) ; guides ; essais existants adaptés | 5 à 8 h | FIP-a, RO-1s |
| T1a | ~400 lignes ; cinq essais | 6 à 9 h | RO-2 |
| T1b | ~340 lignes d'écran | 3,5 à 5,5 h | T1a |
| T1c | ~60 lignes | 2 à 3,5 h | T1b |
| T1g-n, T1g-e | ~420 et ~130 lignes | 5,5 à 8 h ; 1,5 à 2,5 h | T1c, FIP-a ; T1g-n, T1b |
| FIP-b | ~40 à 80 lignes | 2 à 3,5 h | RO-2, FIP-a |
| T2a | ~150 lignes | 3 à 4,5 h | T1g-n |
| T2b | ~500 lignes d'écran et e2e | 6 à 10 h | T2a, T1b, FIP-b |

- **Première version** (douze tranches) : **40 à 63 h**, plus E2-b et FRR en construction (7,5 à 11 h). Tour 1 : 81 à 124,5 h restantes (vingt-
  trois tranches) ; **environ la moitié**, comme l'annonçait UC08-SIMPLIFIER. **Reports** : §3.6 (34,5 à 52,5 h, plus le remplissage partiel).
- Chemin critique de RO-2 : FRR (en construction), puis FIP-a (3,5 à 5 h). Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes du tour 2** : scripts et sorties sous `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/t2/`
  (`sonde-ro2s.py`, `run-ro2s.txt`, `ro2s.log`, `sonde-guides-ro2.mjs`) et `…/v17/sonde-catalogue.mjs`. Commandes : `git worktree add --detach
  /dev/shm/uc08v17t2/tree e5a35efb` ; `ln -s <dépôt>/node_modules /dev/shm/uc08v17t2/tree/node_modules` ; `python3 -I sonde-ro2s.py
  /dev/shm/uc08v17t2/tree/src/backend/modules/access/service.ts` ; `UC08_RO2S=1 UC08_LOG=/dev/shm/uc08v17t2/ro2s.log npx vitest run
  tests/integration tests/unit` (puis les fichiers en échec sans `UC08_RO2S`, témoin) ; `node sonde-guides-ro2.mjs <dépôt> concu|integre` ;
  `git worktree remove --force /dev/shm/uc08v17t2/tree`.
- **Sondes de la relecture du tour 1** : `…/v17/rev-t1/` (lien inter-projets, régénération, `REV17_RO2`).
- **À rejouer à la tête avant RO-2** : `ro2s` (sur la tête de la file), RO1, RO2, rev11b, W2.

## 8. Réponses à la relecture

### Relecture hostile du tour 1 de la v17 (2026-10-20, non approuvée) : 1 bloquant, 2 majeurs, 9 mineurs

Vérifications faites à `e5a35efb` : `git fetch`, P-8 (§1.6) ; références des tranches de la première version relues ; sondes `ro2s`,
`sonde-guides-ro2`, catalogue statique (§1.5). La décision UC08-SIMPLIFIER, prise après la relecture, change le périmètre : chaque défaut est
traité pour la première version, ou écrit au §3.6 pour la reprise.

**B1 — `designatedDocument` sans contrainte de projet.** **Juste** [V : sonde `zz-rev17-lien-inter-projets`]. En première version, les
documents liés sont reportés ; la contrainte s'applique à **l'exception unique** : `designatedIn` n'est vrai que pour l'élément enregistré
qui est la cible même de l'appel, du projet de la cible (`item.projectId === target.projectId`), désignation lue avec la méthode de ce projet ;
jamais par un lien. Cas rouges : action d'un autre projet ; élément relié par `depends_on` depuis P ; mutations : égalité retirée dans RO-1s
(cas unitaire) ou dans RO-2, désignation cherchée sur le compte ou suivie par les liens (cas d'intégration) (§3, RO-1s et RO-2). La contrainte
pour les documents liés (projets égaux, genres inter-projets exclus) est écrite au §3.6 pour la reprise.

**M1 — Régénération d'un document : fuite non relevée.** **Juste** [V : sonde `zz-rev17-regeneration`]. Sans objet en première version :
`documents.generate` (comme toute écriture d'un document) est refusée au compte partiel par RO-2, conformément à UC08-REGEN (« celui qui
génère le CDC complet doit tout voir »). Écrit comme limite **M1-h** (§1.2, §2.8) : un compte de portée `none` garde la génération (E1, C-11).
Essai rouge : Zoé, `documents.generate` avec `documentId` (§3, RO-2). Pour la reprise des documents liés : §3.6.

**M2 — RO-2 fait échouer des essais existants hors de ses fichiers, et contredit l'essai de RJ.** **Juste.** (1) Sonde `ro2s` de la règle
simplifiée sur toute la suite (§1.5) ; les fichiers rouges sont listés dans RO-2 avec leur responsable et la manière de les adapter (C-3,
P-6). (2) Notes P-9 à CF (`connectors.run`, `connectors.apply`), à SEC (`imports.execute`), fondées sur UC08-RO-IMPORT, et à AP (C-22). (3)
L'essai de RJ n'emploie plus que des comptes non partiels ; la garde de l'acceptation est portée par Basile (§3, RJ).

**m1 — P-8 périmé.** **Juste.** P-8 refait à `e5a35efb` (§1.6) : AP `25da0a15` (v11 approuvée, Q-AP-ADM, O-17), SEC `f151749d` (SEC-1 à
SEC-3), CF `4cd5738a` (Q-CF-F), SD lancée sans branche poussée, arbres d'E2-b et de FRR. Q-AP-ADM cité (§1.1), O-17 reprise mot pour mot
(RO-2), point d'insertion d'E2-b relu (début de `run()`, avant `prepare` ; T0p vient après, registre).

**m2 — Mineur 3 de la v16 mal traité.** **Juste.** Sans objet : RO-1s retire `ACCEPTANCES` et réécrit l'essai ; les assertions de
disjonction n'ont plus d'objet ; la motivation fausse disparaît.

**m3 — T8-c : cas négatif incapable d'échouer sur une clause.** **Juste** [V : `guides-mut.out`]. T8-c est absorbée par RO-2, dont les cas
négatifs ne laissent aucune clause sans garde : `not.toMatch(/ce qui reste permis/)` porte sur toute la cellule (mutation attrapée, §1.5).

**m4 — Gardes de RO-2 incapables d'échouer sous leur mutation.** **Juste.** Chaque refus des essais de RO-2 vérifie `details.capability` et
`readOnly: true` (refus du contrôle d'accès, pas d'un gestionnaire). Les deux gardes citées (partage par Rémi, `stop` d'un partage) sont
reportées avec le partage.

**m5 — Interprétations [P] qui ferment ou ouvrent une écriture décidée.** (a), (b), (c) : **justes**, sans objet en première version
(documents liés et partage reportés) ; écrits au §3.6 pour la reprise. (d) : **juste** : seuls `providers.test` (UC08-TEST-ASSIST) et
l'assistant Administration (Q-AP-ADM, décision obtenue depuis) sont attribués à une décision ; les autres cibles d'espace sont hors du
prédicat par construction, écrit [P] (§1.2, §4.2).

**m6 — Ordre et registre.** **Juste.** ACC-1b est reportée ; l'ordre de `catalog.ts` suit désormais la table du registre (`ap-T17` →
`sd-T1c` → `uc08-RJ`) ; lignes l. 534 et l. 578 du registre signalées (C-21).

**m7 — Comptes écrits en dur.** **Juste.** RO-1s n'assert que la liste exacte des capacités « partielles » (la décision) ; les comptes du
catalogue sont des valeurs de sonde.

**m8 — E2-b : exception décidée sur un paramètre du client.** **Juste.** Texte corrigé (§3, E2-b) : extraction reconnue par la méthode de
premier niveau de l'opération (`callInfo()`), cas rouge « appel direct avec `recordingGuard.defer: true` » ; le constructeur l'applique déjà
[V : arbre `agent-a1d368c51bf0ee80c`, lu sans y toucher].

**m9 — Exactitude.** **Juste.** `resolveRecordingsAccessTarget` l. 1388, `context()` l. 241, `UC36.ecritures-services` « intégré » (l. 254) ;
les essais du dépôt sont lançables (`node_modules` présent) : la sonde `ro2s` a tourné sur toute la suite.

**Ce que la relecture approuvait et qui reste** : citations des décisions (inchangées, plus UC08-REGEN, UC08-RO-IMPORT, UC08-SIMPLIFIER,
Q-AP-ADM) ; RJ (ligne vérifiée sur toute la suite) ; inventaire et références.

### Relectures précédentes, en résumé

- **v16** (approuvée, 8 mineurs) : réponses au tour 1 de la v17 (`8adfbe26`, §8).
- **v15 tour 1** (2 majeurs, 5 mineurs) et **v14** (5 mineurs) : réponses dans la v16 du dépôt (`52339cf8`, §8).
- **v6 à v13** : réponses dans la v14 du dépôt (`b1806751`, §8).

## 9. Livraisons à intégrer

Aucune livraison pour l'instant. Chaque tranche construite par la session ajoute une entrée ; la coordination la relit au moment C et la
recopie à l'intégration.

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

L'annexe de la relecture du tour 2 de la v17 sera ajoutée après relecture. (Relecture du tour 1 : rapport
`…/scratchpad/v17/relecture-t1.md`, résumé et réponses au §8.)
