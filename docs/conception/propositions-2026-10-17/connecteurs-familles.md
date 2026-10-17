> **Proposition de conception, 2026-10-17.** Statut : **non approuvée** : la dernière relecture d'architecte laisse 1 défaut(s) majeur(s), reproduits en annexe. Rien de cette fiche n'est décidé : les décisions
> du propriétaire sont regroupées dans [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md). Les chemins `/tmp/…` et
> `/dev/shm/…` cités désignent des sondes de la session de conception, qui ne sont pas conservées.

# Fiche de conception `connecteurs-familles` v7 : un connecteur testé par famille d'outils (UC-39, R-18, R-26, R-30)

Révisée le 2026-10-17, en lecture seule, sur `claude/cool-curie-c6snmd`, tête `a0d77cd4` (v6 relue à `c502f493`).
Entre `c502f493` et `a0d77cd4`, cinq commits, arrivés pendant la révision :

- `5b755ca9` (21:21) : intégration de `sync-finance-portefeuille` (T6 de `sync-documents`) — `finance/**`,
  `portfolio/**`, `sync/{service,index}.ts`, `sync-server/authority.ts`, `core/sync/conflicts.ts`, contrat `finance.ts`,
  trois écrans, essais, documents, registre ;
- `f12c67eb` (21:54) : intégration de `fuites-preparation-divergences` — `access/service.ts`, `documents/service.ts`,
  `meetings/service.ts`, essais ;
- `e034ecd4` (22:08) : registre ; chantiers `realign-copie-chaque-cycle` (constat CS-1, `sync/service.ts`) et
  `fuites-historique-listes` (`access/service.ts`) lancés ;
- `90850a5c` (22:25) : intégration de `fuites-message-fournisseur` et de `realign-magasin-sauvegardes`
  (`providers/**`, `core/providers/**`, `sync/realign.ts`, `sync/station.ts`, essais) ; `a0d77cd4` (22:25) : registre.

Aucun ne touche les connecteurs : `git diff --stat c502f493..a0d77cd4 -- src/backend/modules/connectors
src/core/connectors src/core/contracts/api/connectors.ts src/renderer/features/connectors src/core/access
src/backend/modules/core src/core/sync/protocol.ts` est vide. Les numéros de ligne du code des connecteurs valent pour
toutes ces têtes ; `projectOfEntity` est passé à `access/service.ts:293`. Dans le registre, à `a0d77cd4` : CH-39 : 528 ;
CH-78 : 536 ; CH-86 : 544 ; `acces-resume-projet` : 387-393.

Aucun fichier du dépôt n'a été modifié (`git status` vide avant et après). Aucun `git fetch`. Les essais ont tourné
dans des arbres `git archive` sous `/dev/shm/cf-v7-revision/` :

- à `c502f493` : `base` (code de la tête relue) ; `e1a6` (CF-E1a v6 : `patch-e1d-v5.py` puis `patch-e1a6.py` ; écart
  identique, lignes triées, à `v6-sur-tete.diff`) ; un premier `e1a7` et `e1d7`, où R3 d ne visait que le préfixe du
  type (annexe K, K7) ;
- à `5b755ca9` : `tete` ; `e1a7g` (CF-E1a v7 finale : les trois scripts, dont `patch-e1a7.py`) ; `e1d7g` (`e1a7g`
  plus le prototype de CF-E1b). Deux arbres intermédiaires (`e1a7f`, `e1d7f`) ont précédé un dernier ajustement des
  motifs de R5 (motif écrit après le recalcul de R4) ; mêmes résultats, hors ces motifs (`intermediaire-e1a7f/`) ;
- à `a0d77cd4`, sous `/dev/shm/cf-v7-revision2/` : `tete`, `e1a7` et `e1d7` (mêmes scripts ; écart identique, lignes
  triées, à `v7-sur-tete.diff`) : dernier passage complet (annexe K8).

`TMPDIR`, les caches de Vitest et `node_modules` (dossier propre de liens vers chaque paquet du dépôt) étaient sous ce
dossier ; le fichier temporaire de Vite s'y est écrit. Le dossier `node_modules/.vite-temp` du dépôt a changé d'heure
(21:54) : d'autres sessions ont un `node_modules` qui est un lien vers celui du dépôt ; rien n'y est suivi par git. Les deux
dossiers `/dev/shm/cf-v7-revision/` et `/dev/shm/cf-v7-revision2/` sont retirés à la fin. Sources, écarts et sorties :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-connecteurs-familles-v7/`.
Sondes des versions précédentes : `…/scratchpad/conception/v4/sondes-connecteurs-familles-v6/`,
`…/scratchpad/conception/v3/sondes-connecteurs-familles-v5/` et `-v4/`, `…/scratchpad/conception/v2/sondes-connecteurs-familles*/`,
`…/scratchpad/relecture-cf-v6/` (sondes U6, EU6 et R5n de la relecture), `…/scratchpad/relecture-cf-v5/`,
`…/scratchpad/rv-cf3-sondes/` et `…/scratchpad/rv-cf5-sondes/`.

Marques : **[V]** vérifié (code lu ou essai exécuté, avec sa référence) ; **[D]** décision du propriétaire (citée mot
pour mot) ; **[C]** choix écrit de la coordination ou d'un chantier (réversible) ; **[H]** hypothèse ; **[P]**
proposition de cette fiche ; **[O]** point ouvert.

---

## 0. En bref

- **Textes du propriétaire** [D] (cités au §1.1) : R-26 exige « plateforme extensible et catalogue de connecteurs »,
  « standards et modules ajoutables sans modifier le cœur », et « Un connecteur non testé n'est jamais affiché
  fonctionnel ». R-30 dit « R-26 implique plateforme extensible + catalogue concret vérifié ».
- **Sens de « vérifié » pour un connecteur : point ouvert** [O]. La définition de « terminé » dit : « Un écran, une
  maquette, une API isolée ou un test simulé ne suffisent pas » (`DELIVERY_PLAN.md:5`). R-26 dit : « pas de credential
  nécessaire pour commencer la conception et les tests sur serveurs simulés ». Aucun texte ne dit si un serveur simulé
  est un « test simulé ». C'est D-CF-1.
- **État réel** [V] : messagerie, agendas et fichiers ont un connecteur réseau, testé sur serveur simulé seulement.
  Gestion de projet : fichier seulement. Connaissance et Développement : rien. Pas d'OAuth. Pas de pagination. Aucune
  extension ne peut apporter un connecteur.
- **Fichier d'échange partagé : quatre chemins d'écrasement dans le code actuel** [V, annexes H à K]. Deux postes d'une
  équipe ou deux espaces peuvent relier le même fichier ; un même espace, non (`service.ts:650-657`).
  1. Après un réalignement, une ligne au lien orphelin est rapprochée de l'objet d'un autre compte (H1, C).
  2. Sans réalignement, une ligne écrite ailleurs dont la référence désigne ici un autre objet le réécrit, par défaut
     et même par politique ; message faux « Première synchronisation » (P, Q, E6).
  3. **Nouveau en v7** (sondes U6 et EU6 de la relecture) : une ligne écrite ailleurs dont la référence est inconnue
     ici est créée, par défaut et par politique, et sa référence est réécrite dans le fichier. L'autre poste ou
     l'autre espace relie ensuite la ligne réécrite, par son lien, à un autre de ses objets, et le réécrit sans
     avertissement. Doublons. Même chose entre deux espaces qui synchronisent des types différents : un objet de plus
     à chaque tour (X7, nouveau).
  4. À la première synchronisation d'un poste sur un fichier déjà écrit ailleurs, la règle de l'import (référence,
     puis titre) et la création d'une référence inconnue s'appliquent à la confirmation (PP6 ; essai unitaire I7).
- **Références en double** (v5) [V, annexe I] : le code actuel peut écrire dans le fichier une référence déjà portée
  par une autre ligne, même en mode individuel (S). La première ligne l'emporte ensuite (S, D). Variante en équipe : une
  création refusée garde sa référence, une autre la reçoit (F).
- **Mode équipe** [V] : écritures locales, perdues au réalignement ; même objet sous deux références selon le poste
  (X) ; comptes de messagerie et propositions jamais envoyés au point (H3).
- **CF-E1a v7** (moteur, service, politique ; sans décision du propriétaire) :
  - R2 : clés ambiguës jamais rapprochées ;
  - R3 b et R3 c : rapprochement par référence seulement sur le choix « Relier la ligne à cet objet », jamais par
    politique ;
  - **R3 d (nouveau)** : hors première synchronisation, une référence de la forme des références Project OS d'un type
    de la méthode (préfixe-n), qu'aucun objet disponible de ce type ne porte ici, n'est pas créée par défaut. La ligne
    est « à revoir » ; « Créer l'objet » est un choix explicite ; jamais par politique ;
  - R4 : aucune référence écrite deux fois ; **calcul linéaire ; la ligne d'origine d'une cascade est nommée** ;
  - **R5 borné** : une seule simulation des écritures du noyau par analyse, puis contrôle des créations sans réécrire
    en base ;
  - R6 : contrôle final ; sous politique, **les lignes signalées sont nommées** au lieu de « Rien à synchroniser ».
  - Prototype à `5b755ca9`, rejoué à `a0d77cd4` : chemins 1 à 3 fermés dans les sondes (H1, Z, C, P6, Q7, E6, U7,
    EU7, X7) ; 5 000 lignes
    analysées en 0,33 à 0,49 s (1,18 à 1,67 s avec 4 999 créations choisies), contre 17,5 s pour 400 lignes avec la v6 ; à
    `a0d77cd4`, 100 fichiers et 762 essais existants verts ; types verts.
- **Limites écrites** : la première synchronisation (chemin 4) reste appliquée à la confirmation, jamais par politique,
  et une ligne rapprochée n'y peut pas être écartée seule (`allowed: []`) ; « Créer l'objet » réécrit la cellule, ce que
  le message dit ; un poste à une version sans CF-E1a réécrit encore en croix ; un outil tiers dont les identifiants
  ont la forme préfixe-n d'un type demande un choix par ligne nouvelle. Point ouvert technique (§5, point 11).
- **Règle d'usage** : équivalence écrite sur `spreadsheet.direction` seul ; `calendar.direction` (agenda) hors de la
  règle 2.
- **Tranches sans aucune décision ouverte** (§3.5) : CF-E1a, CF-E0, CF-E1b, CF0, CF1a, CF-R. Environ 6,1 à 9,1 unités.
- **Minimum qui couvre les six familles de R-26** au niveau « testé sur serveur simulé » : CF-E0, CF-E1a, CF0, CF1a,
  CF1b, CF4, plus CF-T si D-CF-12 = B, B2 ou C. Environ 7,9 à 11,3 unités (8,5 à 12,6 avec CF-T en B2).
- **Décisions du propriétaire** : douze, D-CF-1 à D-CF-12 (§4). Faits de D-CF-6 corrigés (quatre chemins). Aucune
  décision nouvelle : R3 d et R5 borné sont des choix techniques de M (§1.1, §2.11).

---

## 1. État réel vérifié

### 1.1 Textes en vigueur, mot pour mot, et ce qui n'en est pas

**Textes du propriétaire** [D] :

| Réf. | Texte relayé du propriétaire | Source |
|---|---|---|
| R-18 | « R-18 : connecteurs par fichiers ET connexions à des outils ; demander priorités, comptes et données échangées, bâtir une architecture extensible. » | `docs/coordination/reponses/REP-20260927-2150-R-18.md:10` |
| R-26 | « R-26 CONFIRMÉ ET PRÉCISÉ : à « tous », le propriétaire précise « plateforme extensible et catalogue de connecteurs » couvrant toutes les familles d'outils, avec standards et modules ajoutables sans modifier le cœur. Dresser un catalogue initial concret (messagerie, agendas, fichiers, connaissance, gestion de projet, développement), à capacités explicites, avec import/export, synchronisation, conflits, authentification selon les APIs. Ajouter un nouvel outil doit rester possible. Comptes choisis dans l'application ; pas de credential nécessaire pour commencer la conception et les tests sur serveurs simulés. Un connecteur non testé n'est jamais affiché fonctionnel. » | `REP-20260928-0615-R-26.md:10` |
| R-30 | « R-30 CONFIRMÉ : « oui », cohérent avec la demande d'application finie : 42 cas d'usage vérifiés avant diffusion. Versions de travail pour recette permises. R-26 implique plateforme extensible + catalogue concret vérifié ; l'infinité des outils existants ne doit pas devenir un critère de sortie imprécis. » | `REP-20260928-0615-R-30.md:10` |
| Version diffusable | Le « oui » de R-30 répond à « Validez-vous la définition révisée de la version diffusable proposée dans `docs/DELIVERY_PLAN.md` ? » (`REP-…-R-30.md:4`). Cette définition : « les cas UC-01 à UC-42 vérifiés dans l'application assemblée selon la définition de « terminé » ci-dessus », dont « connecteurs vers des outils (R-18) » et « recette Windows réussie » | `docs/DELIVERY_PLAN.md:48-59` |
| Définition de « terminé » (renvoyée par la définition validée) | « Un cas d'usage est terminé seulement si un parcours utilisateur réel fonctionne dans l'application assemblée, persiste ses données, traite les erreurs principales et a été vérifié par un test ou une démonstration reproductible. Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas. » | `docs/DELIVERY_PLAN.md:5` |
| D-12, D-13 | La version diffusée comprend les droits d'équipe et « un même espace depuis plusieurs ordinateurs » | `docs/DECISIONS.md:20-21` |
| R-14 | « Restaurer comme copie ; aucune purge automatique sans choix explicite » | `docs/coordination/REGISTRE_DECISIONS.md:180` |

**Registre des décisions** (résumé, pas un texte du propriétaire) : D-22 « Plateforme extensible et catalogue de
connecteurs couvrant toutes les familles d'outils ; aucun connecteur non testé affiché fonctionnel ; tests sur
serveurs simulés (R-26, 2026-09-28) » (`docs/DECISIONS.md:30`). Ce résumé ne dit pas non plus si ces tests suffisent
pour « vérifié ».

**Consignes du dépôt** (`CLAUDE.md`, sans auteur indiqué ; citées, pas rangées en [D]) :

- « Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle IA pour les fonctions
  essentielles. »
- « Exécute réellement les vérifications. Une maquette, un écran seul ou un test simulé ne clôt pas un cas d'usage. »
  (`CLAUDE.md:22`)

**Choix ou textes de la coordination, pas du propriétaire** [C] :

- États `conçu` → `testé sur serveur simulé` → `vérifié sur un compte réel` : `docs/conception/FOURNISSEURS.md:104-105`,
  `REP-…-R-26.md:21`, sous « Recommandation ou choix technique réversible de la coordination (pas une décision du
  propriétaire) » ; code : `src/core/providers/status.ts:1-13` (`verified` : « seulement après une recette consignée
  avec le propriétaire »).
- « Un connecteur est un **module ajoutable** (fourni avec l'application ou par une extension exécutable […]) ; le cœur
  ne change pas pour en ajouter un » : `FOURNISSEURS.md:96-98`.
- « « vérifié » au sens de `docs/DELIVERY_PLAN.md` : parcours réel dans l'application assemblée, tests exécutés,
  recette Windows réussie » : `REP-…-R-30.md:17`, sous « Recommandation […] de la coordination ».
  `DELIVERY_PLAN.md:90-94` la répète. Cette paraphrase omet la phrase « un test simulé ne suffi[t] pas » de la l. 5.
- « les comptes réels, les déploiements payants et l'accès à des données réelles restent à traiter avec le
  propriétaire » : `REP-…-R-26.md:23`, même rubrique.
- Suivi : « WebDAV, CalDAV, IMAP/SMTP : intégrés, serveurs simulés seulement » ; « Reste : comptes réels »
  (`docs/STATUS.md:86`, ligne UC-39).
- `UC-39` : « ajout d'outil sans modifier le cœur » (`docs/USE_CASES.md:72`), reformulation de R-26.

**Règles à portée limitée** [V] : « Aucun coût supplémentaire autorisé sans arbitrage nouveau » appartient à
R-FONC004-WINDOWS (`docs/DECISIONS.md:81`), limité à la campagne Actions Windows de X4.

**Question du propriétaire déjà ouverte** [O] : la reprise unique d'une lecture coupée (WebDAV, CalDAV) attend un choix
A, B ou C (`docs/OPEN_QUESTIONS.md:111`). La source REST reprendra la même règle, quelle qu'elle soit (§2.6).

**Aucun texte sur les références en double** [V] : ni le propriétaire, ni le registre, ni les fiches J et M ne fixent
le traitement d'une référence portée par deux lignes (recherche `en double`, `doublon`, `par sa référence` dans
`docs/`). Le comportement actuel (« la première ligne l'emporte », `spreadsheet.ts:369-381`) n'est écrit nulle part. Le
changer est un choix technique de M, pas une décision métier.

**Textes sur le rapprochement par référence** (nouveau en v6) [V] :

- Commentaire du moteur, écrit par J (responsable reporté sur M) : « Première synchronisation : export des objets du
  type, ou rapprochement avec un fichier existant par `buildPlan` de l'import (référence puis titre) ; ensuite, une
  ligne n'est reconnue que par sa référence Project OS (colonne des identifiants), jamais par son titre. »
  (`spreadsheet.ts:16-18`).
- Fiche J : « rapprochement initial (première synchronisation, par référence puis titre) : `buildPlan` »
  (`J-connecteurs.md:43-44`) ; C-J-8 : « recherche des références non reliées par table | revue du code (`refIndex`,
  `unlinkedByRef`) » (`J-connecteurs.md:251`).
- Principe de J, sous « Principes (décidés par la coordination) » : « Aucune correction silencieuse ; aucune valeur
  devinée. » (`J-connecteurs.md:27`).
- Opérations sensibles : RC-04, « valeurs prudentes par défaut, réversibles » (`REGISTRE_DECISIONS.md:545-556`) ;
  contrat COORD : « Chaque consommateur garde sa correspondance entre ses opérations et ces catégories »
  (`sensitive-operations.ts:8-9`) ; libellé de `first_synchronisation` : « Première synchronisation (premier envoi hors
  du poste ou premier rapprochement) » (`sensitive-operations.ts:37-42`).
- Ligne à référence inconnue (nouveau en v7) : « Référence « A-3 » inconnue pour ce type : la ligne est traitée
  comme une nouvelle ligne. » (`spreadsheet.ts:389`) ; à la création : « Référence d'origine d'un autre outil :
  conservée dans la provenance (comme l'import). » (commentaire, l. 792). Le code ne vise que l'identifiant d'un autre
  outil. Aucun texte ne parle d'une référence Project OS écrite par un autre poste, un autre espace ou une connexion
  d'un autre type. La traiter autrement est un choix technique de M (même fondement que R3 b : `J-connecteurs.md:27`,
  RC-04).
- Aucun texte ne dit **pourquoi** une ligne sans lien est rapprochée hors première synchronisation, ni si ce
  rapprochement doit s'appliquer sans choix. La v5 écrivait « voulue pour relier une ligne à la main » : c'était une
  interprétation, retirée. Le changer est un choix technique de M (aucun texte du propriétaire).

**Organisation** [V] : depuis le 2026-10-14, « seule la coordination fait évoluer le code » ; les chantiers ouverts
sont suspendus (`REGISTRE_RESPONSABILITES.md:311-317`). Les responsables cités ici sont ceux du registre (M, K, N,
IDENTITE) ; pendant la reprise, la coordination (COORD) fait leur travail (`REGISTRE…:362,373`, « K repris par
COORD »).

### 1.2 Ce qui existe, par famille [V]

| Famille | Connecteur | Code | État affiché | Preuve |
|---|---|---|---|---|
| Messagerie | `imap-smtp` | `mail-service.ts`, `mail-wire.ts` (lecture `EXAMINE`/`BODY.PEEK` ; SMTP `AUTH PLAIN` seulement) | testé sur serveur simulé | `tests/integration/connectors-mail.test.ts`, e2e `connectors-mail.spec.ts` |
| Agendas | `caldav`, `file-calendar` | `caldav.ts` (PROPFIND, GET, PUT et DELETE conditionnels) ; ICS sortant et entrant | testé sur serveur simulé ; fichier : « testé (tests automatisés du dépôt) » | `connectors-caldav.test.ts`, `connectors-calendar-import.test.ts` |
| Fichiers | `webdav` | `remote.ts` (GET, PUT conditionnel, PROPFIND, reprise unique `remote.ts:87-151`) | testé sur serveur simulé | `connectors-webdav.test.ts`, e2e `connectors-webdav.spec.ts` |
| Gestion de projet | `file-spreadsheet` | `src/core/connectors/spreadsheet.ts` (`planSheetSync`, l. 277) | testé (tests du dépôt) ; UC-39 « vérifié (Linux) » pour les fichiers (`STATUS.md:86`) | `connectors.test.ts`, e2e `connectors.spec.ts` |
| Connaissance | `confluence-notion` | aucun | conçu | `src/core/connectors/catalog.ts:107` |
| Développement | `github-gitlab` | aucun | conçu | `catalog.ts:106` |
| Gestion de projet (API) | `jira`, `trello` | aucun | conçu | `catalog.ts:104-105` |
| Contacts (famille ajoutée par [C]) | `carddav`, `ldap` | lecture vCard commune `src/core/imports/vcard.ts` ; `vcardTable` rend la colonne `Identifiant` (l. 316-331) | conçu | `catalog.ts:100-101` |
| Microsoft 365, Google | `microsoft-graph`, `google` | aucun | conçu | `catalog.ts:102-103` |

Socle commun [V] :

- **Activation et genre** :
  - `connectorActivatable` (`catalog.ts:114-117`) n'est contrôlé qu'à la création (`service.ts:722`), et pour CalDAV à
    la validation (`service.ts:637-638`). La modification (`service.ts:768`), le test (`:411`), la politique (`:426`),
    l'analyse (`:517`, `:948`), l'application (`:1192`) et l'exécution (`:523`) ne le contrôlent pas.
  - `service.ts:722` classe tout genre réseau autre que `caldav` comme `webdav`. `validate` ne regarde que `caldav`.
  - `remoteOf` et `config` lisent le JSON de la base sans le contrôler (`service.ts:336-338`, `:556-558`).
- **Transport borné unique** : `boundedFetch` (`src/core/providers/transport.ts:70`) ; la fonction d'échange `send`
  (`remote.ts:125-151`) fixe `maxBytes: CONNECTOR_MAX_BYTES` (`remote.ts:137` ; 10 Mio,
  `contracts/api/connectors.ts:40`), **par échange**.
- **Précédent de budget total** : la lecture CalDAV additionne les octets et s'arrête au-delà de `CONNECTOR_MAX_BYTES`
  (`caldav.ts:160-168`).
- **Empreinte réduite** : pour CalDAV, l'empreinte porte sur l'état des événements, pas sur les octets
  (`stateSha`, `service.ts:463-470` ; `calendarStateKey`, `src/core/connectors/ics.ts:367`).
- **Processus** : le backend tourne dans le processus principal d'Electron (`src/main/main.ts:8,223`).
- **Mode entrant** : `SheetInput.mode = 'calendar-incoming'` (`spreadsheet.ts:107`) impose `idColumn = 'UID'`
  (`spreadsheet.ts:283`). Réseau et politique refusés (`INCOMING_MANUAL`, `service.ts:288,431,525,964`). Garantie :
  « empreinte recontrôlée après les écritures du noyau, avant validation de la transaction. Source changée ou refus
  tardif → objets et liens annulés » (`docs/chantiers/M-fournisseurs.md:4044-4045`, `service.ts:1304-1305`). Un UID en
  double est déjà refusé à la lecture de l'agenda (`ics.ts:353`).
- **Rapprochement** (`spreadsheet.ts:362-391`), hors première synchronisation :
  - une clé déjà vue est une erreur pour la **seconde** ligne seulement ; la **première l'emporte** (l. 369-374) ;
  - une ligne est reliée par son lien (`linkByKey`, l. 318, 375-381). Le lien est rangé par sa clé, la référence
    écrite (`row_key`, `service.ts:1432-1433`). Si un autre poste ou un autre espace réécrit la référence d'une ligne,
    ce poste relie la ligne réécrite à l'objet de son lien et applique la comparaison, sans avertissement (U6) ;
  - sans lien vivant, elle est **rapprochée par sa référence** de tout objet non relié de cette référence
    (`unlinkedByRef`, l. 364 ; l. 382-388). Aucun choix n'est offert (`allowed` vide) ; la comparaison s'applique par
    défaut (`compareRow`, l. 567-712) ;
  - sinon, c'est une **ligne nouvelle** (l. 389) : création par défaut (`newFileRow`, l. 715 ; `allowed: ['create',
    'skip']`, l. 778-779), et la cellule reçoit la référence de l'objet créé (`fileOp: fill`, l. 798 ; « Réécriture :
    l'identifiant « A-3 » sera remplacé… », l. 796). Rien ne distingue une référence Project OS écrite par un autre
    poste, un autre espace ou une connexion d'un autre type d'un identifiant d'un autre outil ;
  - messages de ce rapprochement : « Ligne reliée à A-2 par sa référence. » (l. 386) **et** « Première
    synchronisation : ligne rapprochée de A-2 par sa référence. » (l. 678 ; condition `!link && by !== 'link'`, sans
    `first`) ; note de champ « Première synchronisation : le fichier est maître de ce champ. » (l. 616-618 ; condition
    sur le lien seul). Hors première synchronisation, ces deux textes sont faux (sondes P, Q, E6) ;
  - aucun contrôle ne garantit qu'après l'application une référence n'est portée que par une ligne : la réécriture de
    la cellule (`needsId`, l. 652-657, 708), l'objet créé (`fill`, l. 798), l'objet ajouté (l. 480) et la ligne remise
    (`restore_row`, l. 440, 456) écrivent la référence sans regarder les autres lignes ; le lien prend cette référence
    comme clé (`row_key`, `service.ts:1432-1433`).
- **Un fichier, une connexion par espace** : la création et la modification refusent un fichier déjà relié par une
  connexion non retirée du même espace (`service.ts:650-657` ; sonde X7-un-espace). Deux postes d'une équipe (tables
  propres au poste) ou deux espaces peuvent relier le même fichier.
- **Politique** : la catégorie `first_synchronisation` ne regarde que `a.first` (`policy.ts:33-34`) ; `policyVerdict`
  (l. 57-69) ne compte pas une ligne `matched` hors première synchronisation. `run` analyse sans aucun choix
  (`service.ts:523-546`, `analyseFull(id, {}, …)`).
- **Décisions de ligne** : `CONNECTOR_ROW_DECISIONS` (`contracts/api/connectors.ts:113`), lues par le schéma des choix
  (l. 171) et par `SYNC_DECISION_LABELS` (`src/renderer/features/connectors/labels.ts:49-58`, `Record` complet : une
  valeur ajoutée sans libellé casse le contrôle de types). L'écran affiche toute décision de `allowed` sans code propre
  (`SyncPanel.tsx:288-296`).
- **Références** : aucun service ne modifie `items.ref` (pas de `SET ref` dans `src/backend`) ; une référence vient du
  compteur du projet (`nextRef`, `core/items.ts:176-180`). Aucun service ne retire un objet de la base (`DELETE FROM
  items` absent de `src/backend`). Seul un réalignement rend un objet absent ou change sa référence sur un poste. Le
  fichier ne porte que la référence : rien n'y dit quel poste ou quel espace l'a écrite.
- **Simulation des écritures à l'analyse** : `refusals` (`service.ts:1489-1516`) rejoue les écritures du noyau dans une
  transaction annulée, ligne par ligne sous un point de reprise ; elle crée donc les objets et connaît leur référence.
  Elle est sautée si une transaction est déjà ouverte (l. 1491). Ses refus sont appliqués **après** le plan
  (l. 1017-1026) : une ligne annulée garde la référence actuelle de sa cellule. `items.create` contrôle l'accès
  (`authorizeServiceWrite`, `src/backend/modules/core/items.ts:210`) avant de prendre la référence (`nextRef`, l. 211 ;
  compteur par projet et préfixe, l. 176-181) : une création refusée ne consomme aucune référence ; la t-ième création
  réussie reçoit la t-ième valeur du compteur.
- **« Rien à synchroniser »** : vrai quand aucune ligne n'a d'écriture d'objet ou de fichier et que les liens à écrire
  sont des mises à jour (`service.ts:1089-1095`). Une ligne signalée (`signal` : ligne disparue, objet supprimé) compte
  comme « rien à faire ». La politique rend alors « Rien à synchroniser. » (`policy.ts:67`) et l'écran de confirmation
  « Rien à synchroniser : Project OS et le fichier sont à jour. » (`SyncPanel.tsx:159`), même si une ligne attend un
  choix. Après une application par politique, l'écran ne donne que deux nombres (`ConnectionAccess.tsx:160-163`) ; les
  lignes signalées n'y sont pas citées.
- **Schéma** : `spreadsheetConfigSchema` et `remoteConfigSchema` sont stricts (`contracts/api/connectors.ts:52,131`) ;
  `REMOTE_KINDS = ['webdav', 'caldav']` (l. 129). CHECK figés `kind IN ('spreadsheet','calendar')` (`migrations.ts:13`)
  et `transport IN ('file','webdav')` (`migrations.ts:74`). L'agenda porte déjà son propre `direction` :
  `'outgoing'` facultatif pour l'agenda sortant, `'incoming'` pour l'agenda entrant (`contracts/api/connectors.ts:86`,
  `:102`).
- **Gestionnaires** : `createHandlers` rend `Handlers<keyof ConnectorsApi & string>` (`connectors/index.ts:43`), type
  complet (`src/backend/modules/types.ts:26-28`). Toute méthode ajoutée au contrat exige son gestionnaire dans
  `index.ts`, dans la même tranche. Le catalogue « ne dépend d'aucun espace ouvert » (`index.ts:56`).
- **Réplication** (`connectors/index.ts:33-37`) : tables de connexion, liens et traces propres au poste ;
  `stationFileDirs: ['connectors']` ; `uncapturedMethods: ['connectors.*']` ; aucun `stationEventKinds`. Toute méthode
  `connectors.*` est rangée « locale, déclarée » (`api/dispatcher.ts:71`, `core/sync/journal.ts:36`), **messagerie
  comprise**, bien que ses tables aient une portée de projet (`index.ts:39-41` ; choix de M,
  `M-fournisseurs.md:3859-3863`). L'historique reste commun, avec le nom de fichier seul (choix de M, `service.ts:760`,
  MC88-M-3).
- **Droits** : précisions `connectors.*` dans `src/core/access/catalog.ts:379-408` (IDENTITE, `REGISTRE…:186,243`).
  Une règle `entity()` cherche le projet par l'historique (`projectOfEntity`, `access/service.ts:293` à `a0d77cd4`), puis, si
  l'élément reste introuvable, demande au module (`resolveCallTarget`, `src/core/access/targets.ts:222-233` ;
  `fromModule`, l. 240-246 ; crochet `resolveAccessTarget`, `types.ts:728`). Le module des connecteurs ne déclare pas ce
  crochet ; les réunions, documents, packs et enregistrements le font (`meetings/index.ts:70`,
  `documents/index.ts:198`, `packs/index.ts:28`, `recordings/index.ts:119`).
- **Lecture du point** : `sync.status` est une lecture du groupe `sync` (`access/catalog.ts:501`). `sync.node` est
  toujours permis (`access/catalog.ts:513-517`). Ses états : `individual`, `unavailable` (coffre indisponible),
  `not-registered` (aucun point, ou poste non inscrit), `unreadable` (coffre illisible après l'inscription),
  `registered` (`contracts/api/sync.ts:119-125` ; `sync/service.ts:1016-1060`). `registered` suppose l'équipe, un
  point et ce poste inscrit. `SyncStatus.point` dit si un point est configuré (`contracts/api/sync.ts:42-50`).
- **Secrets** : `SECRET_PARAM` (`src/core/contracts/capture.ts:77`) ; `vaultLockedError` (`src/backend/app/secrets.ts:139`).
- **États** : `PROVIDER_STATUSES` (`src/core/providers/status.ts:13`, M, `TECH.etats-integration`, `REGISTRE…:211`) est
  lu par les contrats `providers.ts:191`, `sync.ts:35,78`, `hosting.ts:114`. `isActivatable` n'active que
  `simulated` et `verified` (`status.ts:26-27`).

Petit écart [V] : `file-calendar` déclare seulement « export » (`catalog.ts:47`) alors que l'agenda ICS entrant existe.

### 1.3 Ce que le moteur ne sait pas faire [V]

- Lire une liste d'enregistrements d'une API : il ne lit qu'un fichier, local, WebDAV ou collection CalDAV assemblée.
- Paginer, gérer un quota : rien sur `Link`, `Retry-After`, `RateLimit` dans les connecteurs.
- Authentifier autrement qu'aucune, Basic ou Bearer (`WEBDAV_AUTHS`, `contracts/api/connectors.ts:125`) : pas d'OAuth.
- Ouvrir le navigateur du système : `openExternal` absent ; fenêtres refusées (`main.ts:148`).
- Suivre le proxy et les certificats du système : `fetch` de Node (`remote.ts:137`, `providers/http.ts:18`).
- Tester une connexion par `GET` : le test actuel envoie un `PROPFIND` (annexe E, V1 ; H4, S1).
- Garantir qu'une référence n'est portée que par une ligne du fichier (§1.2, Rapprochement ; annexe I).
- Savoir si une référence du fichier a été écrite par ce poste, un autre poste ou un autre espace (§1.2, Références).
- Distinguer, dans la colonne des références, une référence Project OS écrite ailleurs d'un identifiant d'un autre
  outil : seule la forme (préfixe d'un type de la méthode, tiret, nombre) les sépare (§2.11, R3 d).

### 1.4 Références en double et fichier partagé, en mode individuel [V, annexes I, J et K]

Sondes à un seul poste, ou à deux espaces, sans point :

- **S** (création sous une référence déjà portée ; v5) : le fichier a la ligne reliée « A-1 », une ligne « A-2 ; Ligne
  ignorée » (référence inconnue, ignorée par choix) et une ligne nouvelle « ; Nouvelle ». L'application crée « Nouvelle »
  sous **A-2** et écrit A-2 dans sa ligne : le fichier a **deux lignes A-2**. À l'analyse suivante, la première ligne A-2
  est reliée à l'objet créé : changement proposé, sans choix, Titre « Nouvelle » → « Ligne ignorée ». Appliqué : l'objet
  A-2 s'appelle « Ligne ignorée » ; la ligne « Nouvelle » reste en erreur « en double ».
- **D** (doublon fait à la main ; v5) : une copie modifiée de la ligne reliée A-1 est collée au-dessus d'elle. La copie
  l'emporte : Titre « Premier » → « Copie modifiée à la main », appliqué par défaut ; la ligne d'origine est en erreur.
- **R** (essai de `planSheetSync` ; v5) : un objet relié dont la ligne a disparu, et une ligne ignorée qui porte sa
  référence. « Remettre la ligne » est proposé ; choisi, il écrit une seconde ligne de même référence (clés finales
  A-1, A-2, A-2).
- **E6** (v6) : deux espaces individuels distincts (aucune équipe, aucun point), un projet de même code « ALP » dans
  chacun, un même fichier relié depuis les deux. Le connecteur de l'espace 1 crée « Ligne de Camille » sous A-2 et écrit
  A-2 dans le fichier. L'espace 2 a son propre objet A-2 « Objet de Bob », non relié. Analyse de l'espace 2 : ligne 3
  `matched/update`, sans choix, avec « Première synchronisation : ligne rapprochée de A-2 par sa référence. » et la note
  « Première synchronisation : le fichier est maître de ce champ. ». Appliqué : l'objet de Bob s'appelle « Ligne de
  Camille ».
- **EU6** (sonde de la relecture), rejouée avec attentes sous le nom **EU7** (nouveau en v7) : deux espaces
  individuels, un même fichier. L'espace 1 a « Objet de Camille » (A-2) et crée « Ligne de Camille » (A-3) ; son
  connecteur écrit A-3 et A-2 dans le fichier. L'espace 2 n'a que A-1.
  - Code actuel (`c502f493` et `5b755ca9`) et CF-E1a v6 : analyse de l'espace 2, lignes 3 et 4 `new_in_file/create`
    par défaut (« Référence « A-3 » inconnue pour ce type : la ligne est traitée comme une nouvelle ligne. » ;
    « Réécriture : l'identifiant « A-3 » sera remplacé… »). Appliqué : l'espace 2 crée deux objets et réécrit les
    références en croix (A-3 devient A-2, A-2 devient A-3). Analyse suivante de l'espace 1 : lignes 3 et 4
    `linked/update`, sans choix ni avertissement. Appliqué : `{"ref":"A-2","title":"Ligne de Camille"}` pour « Objet
    de Camille ».
  - CF-E1a v7 : lignes 3 et 4 `signal`, `keep`, `allowed: ['keep', 'create']` ; rien d'écrit ; l'espace 1 reste
    `linked/unchanged` ; « Objet de Camille » intact.
- **X7** (nouveau en v7) : deux espaces individuels relient le même fichier, l'un pour les actions (préfixe A), l'autre
  pour les décisions (préfixe D). Chacun analyse et applique par défaut, tour à tour.
  - Code actuel (`5b755ca9`) et CF-E1a v6 : à chaque tour, chaque espace crée un objet pour la ligne que l'autre vient
    de réécrire, puis réécrit sa référence. Six objets en trois tours ; leurs lignes « disparues » restent signalées.
  - Premier prototype v7 (R3 d limité au préfixe du type) : même résultat (`premier-passage-c502f493/`).
  - CF-E1a v7 finale (R3 d sur les préfixes de tous les types de la méthode) : la première synchronisation de l'espace
    2 crée « D-1 » à la confirmation (chemin 4) ; ensuite, la ligne D-1 est « à revoir » dans l'espace 1. Deux objets.
- **Aucun bandeau** ne s'affiche en mode individuel (CF-E0 : `individual` → `null`). L'information passe par le
  message de la ligne (CF-E1a) et par le guide.

S, D et R rejoués sur `base` : mêmes sorties qu'à `be8de3b2`. Avec CF-E1a v7, S change : la ligne « A-2 ; Ligne
ignorée » est une référence de forme Project OS inconnue ici ; elle reste « à revoir » au lieu d'être créée par
défaut au tour S2 ; la ligne « ; Nouvelle » reste en erreur (« … figure déjà à la ligne 3 du fichier, qui attend votre
choix … ») ; aucun objet ni doublon n'est écrit.

### 1.5 Mode équipe [V]

**Déjà écrit** : `COLLABORATION.md:251-253` : « une connexion à fichier, une extension installée, un import n'existent
que sur leur poste ; […] K présente « écrit localement, non synchronisé » ».

**Essai de l'annexe A** (v1, rejoué à `fc0f3a65`) :

- E1 : `connectors.apply` et `connectors.create` sont « locaux, déclarés » ; l'objet créé n'est ni au point ni sur un
  autre poste.
- E2 : une modification captée de l'objet créé par le connecteur est refusée par le point (`NOT_FOUND`).
- E3 : un objet partagé modifié par le connecteur diverge (A garde la valeur du fichier ; point et B l'ancienne).

**Essai de l'annexe C** (rejoué à `c502f493` et à `5b755ca9`, sonde `realign`) : connexion créée et appliquée sur le
poste B par Bob, compte limité aux projets Alpha et Beta ; retrait de son attribution sur Beta ; B se réaligne.

- R3 : l'objet créé par le connecteur disparaît de B. Le lien reste et désigne un objet absent (« lien orphelin »). Le
  titre de l'objet partagé revient à la valeur du point. L'historique de la connexion passe de 2 lignes à 0. La trace
  `connector_syncs` reste (1 ligne) et la copie précédente reste sous `files/connectors/<connexion>/` (1).
- R4 : Bob ne peut plus analyser sa propre connexion : « élément introuvable : seule une permission sur tout l'espace
  s'applique ». Cause : le projet d'une connexion n'est cherché que dans l'historique (§1.2, Droits).
- R5 : l'analyse par le service, hors contrôle d'accès, propose de recréer l'objet : « Référence « A-2 » inconnue pour
  ce type ».
- **Projet perdu** (connexion sur Beta, H2 de la v4) : connexion, liens, trace, historique et copies précédentes
  disparaissent de B. Rien de Beta ne reste.

**Fichier relié depuis deux postes, sans réalignement** (sondes P et Q de la relecture v5 ; P6 et Q6 avec attentes ;
U6 de la relecture v6, rejouée avec attentes sous le nom U7). Une connexion par poste, sur le même fichier ; aucune
édition de la colonne des références ; aucun réalignement.

- **P** : Bob crée sur B un objet ordinaire, répliqué (A-2 sur B et au point). Avant de le recevoir, Camille ajoute une
  ligne au fichier ; son connecteur crée l'objet sur A, localement, sous A-2, et écrit A-2 dans le fichier. Analyse de
  B : ligne 3 `matched/update`, Titre « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A ». Appliqué par
  défaut : l'objet de Bob est réécrit sur B ; le point garde l'ancien titre ; l'historique de B porte « updated » par
  Bob. La divergence dure jusqu'au réalignement de B (écriture locale, E1).
- **Q** : rôles inversés ; politique de la connexion de A : `toProject`, `toFile`, `createItems`. `connectors.run`
  rend `applied: true`, `reasons: []` ; l'objet de Camille prend le titre de la ligne de Bob, sans confirmation.
- **U6/U7** (référence inconnue, nouveau en v7) : Bob crée sur B un objet ordinaire (A-2 sur B et au point). Son
  connecteur ajoute cet objet au fichier et crée « Ligne de Bob » sous A-3, objet local. Fichier : `A-1 ; A-3 Ligne de
  Bob ; A-2 Objet ordinaire de Bob`. Sur A, qui n'a pas encore reçu A-2, Camille lance `connectors.run` (politique
  `toProject`, `toFile`, `createItems`).
  - Code actuel (`c502f493` et `5b755ca9`) et CF-E1a v6 : `applied: true`, `reasons: []`. Les deux références sont
    inconnues sur A : deux créations par défaut, références réécrites en croix (A-3 devient A-2 et A-2 devient A-3).
    Sur B, les liens sont rangés par référence : lignes 3 et 4 `linked/update`, `allowed: []`, aucun avertissement.
    Appliqué : l'objet de Bob, répliqué, s'appelle « Ligne de Bob » sur B seulement ; historique de B : `created`,
    puis `updated` par Bob ; le point garde l'ancien titre. A garde un doublon de l'objet de Bob (A-3 local, A-4 reçu),
    puis sa politique ajoute A-4 au fichier.
  - CF-E1a v7 : `applied: false`, « Rien n'est écrit : 2 ligne(s) signalée(s) attendent votre choix ou une correction
    du fichier (ligne 3, ligne 4). Ouvrez « Analyser la synchronisation » pour choisir. » ; lignes 3 et 4 `new_in_file/
    signal`, `allowed: ['keep', 'create']` ; fichier inchangé ; B `linked/unchanged` (trois lignes) ; objet de Bob
    intact, historique `created` seul ; aucun doublon sur A. Après réception de A-2, la ligne 4 est proposée au
    rattachement (`matched/signal`, `keep|link`, R3 b) ; la ligne 3 reste « à revoir ».
- **PP6** (première synchronisation) : comme P, mais B crée sa connexion après l'écriture de A. Première analyse de
  B : `first: true`, ligne 3 `matched/update` par la règle de l'import ; appliquée à la confirmation, avec le même
  écrasement ; jamais par politique (catégorie `first_synchronisation`, `policy.ts:33-34`). Une ligne rapprochée y a
  `allowed: []` (`compareRow`, `spreadsheet.ts:669`) : la personne ne peut pas l'écarter seule.
- **F** (sonde de la relecture v5 ; F6 et F7 avec attentes) : mode équipe, un poste, sans point. Rôle « Partiel » :
  lecture, `items.create`, `items.update`, groupe `connectors`, sans `items.transition`. Lignes : A-1 (reliée) ; « A-2 ;
  Ligne en cours ; En cours » (référence inconnue ; la création exige une transition : refusée à la simulation) ; « ;
  Ligne à faire ; À faire ». Code actuel : la création de la ligne 4 reçoit A-2 ; deux lignes A-2 écrites, sans rien
  signaler. CF-E1a v5 : chaque application refusée par R6, sans ligne nommée. CF-E1a v6 : ligne 4 en erreur, ligne 3
  nommée. CF-E1a v7 : sans choix, la ligne 3 est « à revoir » (R3 d) et la ligne 4 est en erreur (« … figure déjà à la
  ligne 3 du fichier, qui attend votre choix … ») ; avec le choix « Créer l'objet » pour la ligne 3, comme la v6.

**Collisions de référence après réalignement** (sondes H1, Z, C de la v5 ; rôles de Bob : « collab », « espace »,
« groupes », annexe H1) :

- **X, référence différente selon le poste** (tous les arbres) : Bob crée sur B, par le connecteur, l'objet « A-2 ».
  Camille crée sur A un objet ordinaire ; le point lui donne aussi « A-2 ». B le reçoit sous « A-3 », car « A-2 » est
  déjà pris sur B (`UNIQUE (project_id, ref)`, `core/migrations.ts:97`). Le même objet porte « A-2 » sur A et au point,
  « A-3 » sur B, jusqu'au réalignement de B.
- **H1 (ligne orpheline et objet non relié de même référence)** : après le réalignement, la ligne « A-2 » de Bob a un
  lien orphelin ; l'objet de Camille porte « A-2 » sur B et n'est relié à rien. Le moteur rapproche la ligne de cet
  objet par sa référence. L'application réécrit le titre de l'objet de Camille **sur B seulement** ; le point garde
  l'ancien titre ; l'historique de B porte « updated » par Bob.
- **Z (référence réécrite vers celle d'une ligne orpheline)** : comme H1, mais avant le réalignement l'objet de Camille
  est ajouté au fichier sous « A-3 ». Après le réalignement, il porte « A-2 » sur B ; sa ligne garde « A-3 ». La ligne
  de Camille est réécrite en « A-2 » : deux lignes A-2. Au tour suivant, la première (celle de Bob) l'emporte et
  réécrit l'objet de Camille.
- **C (création sous la clé d'une ligne orpheline)** : Bob crée deux objets sur B (A-2, A-3) ; Camille un objet sur A
  (A-2 au point) ; B se réaligne (compteur du point : 3). Bob ajoute une ligne au fichier. L'objet créé reçoit A-3, que
  porte déjà la ligne orpheline « A-3 ».

Résultats (`base` : code de `c502f493` ; `tete` : code de `5b755ca9`, mêmes fichiers des connecteurs ; `e1a6` : CF-E1a
v6 ; `e1a7` : CF-E1a v7 finale, arbre `e1a7g` ; annexes J et K) :

| Sonde | `base` et `tete` | `e1a6` (v6) | `e1a7` (v7) |
|---|---|---|---|
| P6 (deux postes, confirmation) | **écrasement** de l'objet de Bob sur B | ligne « à revoir », objet intact | idem v6 |
| Q6, Q7 (deux postes, politique) | `applied: true`, objet de Camille **réécrit** | objet intact ; raison « Rien à synchroniser. » | objet intact ; raison « Rien n'est écrit : 1 ligne(s) signalée(s) … (ligne 3) » |
| U7 (deux postes, référence inconnue) | `applied: true` ; références réécrites en croix ; objet de Bob **réécrit** sur B par lien ; doublon sur A | idem `base` | `applied: false`, deux lignes nommées ; fichier inchangé ; objet de Bob intact ; aucun doublon |
| E6 (deux espaces, référence d'un autre objet) | **écrasement** | « à revoir », objet intact | idem v6 |
| EU7 (deux espaces, référence inconnue) | **écrasement** (« Objet de Camille » → « Ligne de Camille ») | idem `base` | « à revoir », objet intact |
| X7 (deux espaces, deux types) | six objets en trois tours | idem `base` | deux objets ; ligne « à revoir » |
| M6 (cas légitime : objet répliqué, même référence partout) | relié par défaut ; `link` refusé par le schéma | « à revoir », puis relié sur choix `link` | idem v6 |
| F6, F7 (équipe, refus partiel) | **deux lignes A-2 écrites** | ligne 4 en erreur, ligne 3 nommée | sans choix : ligne 3 « à revoir », ligne 4 nomme la ligne 3 ; avec le choix : comme v6 ; fichier sans doublon |
| PP6 (première synchronisation, témoin) | écrasement à la confirmation | idem (le message nomme l'objet et son auteur) | idem v6 |
| R5n7, 400 lignes (dernière refusée) | 0,28 s ; 400 créations ; doublon écrit à la dernière ligne | 17,5 s ; 401 lignes en erreur | 0,06 s ; ligne 3 en erreur, 400 lignes « à revoir » |
| R5n7, 5 000 lignes | 2,9 s ; doublon écrit | non mesuré (environ une heure par extrapolation de la relecture) | 0,33 à 0,49 s ; avec 4 999 créations choisies : 1,18 à 1,67 s, deux erreurs (ligne 3, ligne 5001) |

Résultats v5, rejoués en v7 (`e1a7` donne les sorties de `e1a6`, hors la sonde S ;
annexe K5) :

| Sonde, rôle | `base` | `e1c` (v4) | `e1da` (v5) | `e1a6`, `e1a7` |
|---|---|---|---|---|
| H1, « collab » et « groupes » | refus R4 | ligne « à revoir », objet de Camille intact | refus R4 | refus R4 (objet intact avec CF-E1b) |
| H1, « espace » | **écrasement** sur B | objet intact | objet intact | objet intact |
| Z, « collab » | refus R4 | **écrasement** (Z2), historique « updated » × 2 par Bob | refus R4 | refus R4 (objet intact avec CF-E1b) |
| Z, « espace » | objet intact ; ligne orpheline recréée en A-3 (référence locale) | **écrasement** | objet intact ; sortie Z5 | objet intact ; sortie Z5 |
| C, « espace » | **écrasement** (ligne « A-2 ; Bob 1 » rapprochée de l'objet de Camille, H1) | **écrasement** de l'objet créé (doublon A-3, puis la première ligne l'emporte) | création refusée avec motif, rien d'écrit | idem v5 |
| R6 (sans collision) | refus R4 | aucune recréation | refus R4 | refus R4 ; aucune recréation avec CF-E1b |

**Messagerie** (annexe H3, v4 ; code inchangé depuis) : sur B, Bob crée un compte de messagerie et une proposition
depuis un message. Le journal les range « locaux, déclarés ». Le point n'a ni le compte ni la proposition. Au
réalignement, B perd les deux. Rien ne le dit à l'écran.

Conséquences [V] : aucune garde n'existe en équipe ; aucun écart n'est ouvert (`docs/coordination/ECARTS.md`, aucune
ligne sur les connecteurs en équipe, sur les références en double, sur le rapprochement par référence ni sur les
références inconnues) ; la ligne UC-39 de `STATUS.md:86` ne dit rien du mode équipe.

### 1.6 Données reçues conservées [V]

Essai de l'annexe D (fichier de deux lignes, l'une créée, l'autre **ignorée**) :

- T1 : la trace `connector_syncs.details` contient la ligne ignorée, courriel et téléphone compris. Chaque ligne garde
  `base`, `project`, `file`, `result` (`ConnectorFieldChange`, `contracts/api/connectors.ts:363-382` ; `project`,
  `file`, `result` sont des chaînes obligatoires, l. 369-371).
- T2 : `connector_links.base` garde la dernière valeur lue de chaque champ relié. Le lien, donc sa base, reste :
  - après la suppression de l'objet dans Project OS (décision par défaut « garder », `deletedRow`,
    `spreadsheet.ts:540-563`) ;
  - après le retrait de la connexion (`archive` ne touche pas aux liens, `service.ts:853-860`) ;
  - comme lien orphelin après un réalignement (R3 : lien « A-2 » vers un objet absent).
- T3 : la trace refuse modification et suppression (`IMMUTABLE`). Elle ne disparaît qu'avec les données propres au
  poste : projet perdu au réalignement (Beta : trace 0) ; copie servie par le point à la jonction, qui n'en contient pas.
- T4 : chaque application qui réécrit le fichier garde la **version précédente entière** sous
  `files/connectors/<connexion>/` (`service.ts:1277`, écriture `:1315-1322`), en local comme sur WebDAV.
- `files/connectors/` est propre au poste (`connectors/index.ts:35` ; `docs/CONTRACTS.md:907-908`) : hors de l'état
  initial et de tout état servi ; gardé au réalignement pour un projet gardé, retiré pour un projet perdu.
- Les sauvegardes copient la base entière (`VACUUM INTO`, `backup/archive.ts:291`) et les fichiers gérés `files/…`
  (`archive.ts:203-225` ; seule exclusion : les sauvegardes automatiques, `src/core/backup/format.ts:130-132`).
- L'export anonymisé ne remplace que les noms connus (`backup/anonymize.ts:1-25`).

Une source entrante (CF1a) n'écrit jamais vers la source : elle ne produit pas de copie T4. T1, T2 et T3 la concernent.

### 1.7 Extensibilité : ce qui existe [V]

- Extensions déclaratives : contributions `method`, `template`, `pack` seulement
  (`src/core/contracts/api/extensions.ts:59`). La nature `connector` est refusée comme du code
  (`src/core/extensions/manifest.ts:69-72`). La table `extension_contributions` a un CHECK sur ces trois natures
  (`extensions/migrations.ts:186`).
- Une contribution est installée par appel au module qui la porte (`extensions/service.ts:740-770`).
- Extensions à code : X1, X2, X3 intégrés ; X4 non fait ; code « non activé sous Windows et macOS (échec explicite) »
  (`docs/conception/EXTENSIONS_CODE.md:6-16`). Leurs écritures appliquées sous `network.hosts` exigent une validation
  humaine (SEC-G-1, CH-86, `REGISTRE…:544`).
- Fiche M : « Hors mission : […] connecteurs apportés par une extension (après le lot X3 du chantier N) »
  (`M-fournisseurs.md:82-83`).

Conséquence : sous Windows, la seule voie possible pour la sortie, sans X4, est une extension **déclarative**.

### 1.8 Essais exécutés pour cette révision (v7)

1. **Sondes de la relecture v6** (U6, EU6, R5n), reprises avec attentes : U7, EU7, R5n7 (deux variantes : sans choix,
   et avec le choix « Créer l'objet » pour chaque ligne nouvelle ; 25, 400 et 5 000 lignes). Plus Q7 (Q6 et la raison de
   la politique), F7 (F6 sans choix et avec choix), X7 (deux espaces, deux types) et l'essai unitaire
   `cf-e1a7.unit.test.ts` (I4 à I8, Pol7, R4n, R5n). Arbres `base`, `e1a6`, `tete`, `e1a7g`.
2. **Sondes v5 et v6** (Z « collab » et « espace », H1 trois rôles, C, S, D, réalignement Alpha, P6, Q6, E6, M6, F6,
   PP6, unitaires U-* et `cf-e1a6`) sur `base`, `e1a6` et `e1a7g`. Comparaison des sorties `e1a6` et `e1a7g`, lignes
   triées, identifiants et chemins masqués : seule différence, S (R3 d) ; l'ordre d'affichage des liens de C varie d'un
   passage à l'autre (identifiants tirés au hasard) (`comparaison-sondes-v5-v6-*.txt`).
3. **Non-régression** sur `e1a7g` (`5b755ca9`) : 98 fichiers, 745 essais (connecteurs, fournisseurs et droits,
   `documents-access`, `sync-retrait-declencheurs`, `sync-etat-reduit-fichiers-objets`, `tests/unit-web/`) : tous verts
   (charge moyenne 3 à 9). Au premier passage (`c502f493`, charge 15 à 18) : 744 verts, EC-58 en délai dépassé ; seul :
   vert, 10,5 s (`base` : 10,2 s). Contrôle de types `tsconfig.node.json` et `tsconfig.web.json` sur `e1a7g` : 0 erreur
   hors sondes (les 5 erreurs restantes viennent des gabarits de sonde, comparaisons de rôles constants).
4. **CF-E1a v7 avec CF-E1b** (`e1d7g`) : 22 fichiers, 40 essais de sonde verts ; R4 levé ; Z et H1 aux rôles « collab »
   et « groupes » : objet de Camille intact ; aucune recréation.
5. `node scripts/controle/check-overlaps.mjs --chantier M --base HEAD` à `5b755ca9` : code 2, même verdict
   (`chevauchements-M.txt`). Annexe A (écritures en équipe) rejouée à `5b755ca9` : mêmes sorties.
6. Recherche P-8 refaite (§1.9).
7. Parcours e2e non relancés (la construction écrit dans `dist/`).
8. **Dernier passage à `a0d77cd4`** (annexe K8) : `fuites-preparation-divergences` et `realign-magasin-sauvegardes`,
   que CF-E1b attendait, sont intégrés. Toutes les sondes sur `e1a7` et sur `e1d7` : 25 fichiers, 46 essais verts
   chacun ; R4 levé avec CF-E1b ; objet de Camille intact. Sur `tete` : U7, EU7, Q7, F7, X7, P6, E6, R5n7 et 7 unitaires
   sur 8 rouges ; témoins (I6, annexe A, X7-un-espace) verts. Non-régression sur `e1a7` : 100 fichiers, 762 essais verts
   (la liste compte deux fichiers d'essais nouveaux, venus des intégrations). Types : 0 erreur hors sondes.

### 1.9 Branches et arbres non intégrés (procédure P-8)

- 24 branches ont des commits absents de `HEAD`. Recherche
  `oauth|carddav|nextPageToken|rel="?next|confluence|gitlab|jira|trello|mediawiki|pagination|Retry-After|orphelin|orphan|resolveConnectorsAccessTarget|teamNotice|TeamNotice|writtenDuplicate|fixedKeys|settleReferences|settleCreations|foreignRef|refShape|refMatch|unlinkedByRef|'link'|premier rapprochement|first_synchronisation|inconnue pour ce type`
  sur les lignes ajoutées de `src/**` (`git diff HEAD...<branche>`) : **aucune correspondance**.
- Arbres de travail à `a0d77cd4` (lus par `git worktree list` et `GIT_OPTIONAL_LOCKS=0 git status`, sans
  modification) :
  - en cours : `.claude/worktrees/wf_63d42a67-728-1` (`e034ecd4`) : `realign-copie-chaque-cycle` (CS-1) —
    `sync/service.ts`, essai `sync-portee-copie-stable` ; `wf_63d42a67-728-2` (`e034ecd4`) : `fuites-historique-listes`
    — `access/service.ts`, essais ;
  - chantiers intégrés dont l'arbre reste listé : `wf_11fd408f-62e-1` et `-6` (`realign-magasin-sauvegardes`), `-2` et
    `-5` (`fuites-message-fournisseur`), tous deux intégrés par `90850a5c` ; `wf_3b489709-056-3`
    (`fuites-preparation-divergences`, quatrième tour, intégré par `f12c67eb`) ; `wf_58980922-ff9-3`
    (`sync-finance-portefeuille`, intégré par `5b755ca9`) ;
  - `scratchpad/audit/wt-q` (`d848508a`, 2026-10-14) : composant XLSB, aucun fichier des connecteurs ;
  - aucun ne touche les connecteurs (fichiers modifiés lus, et listes des patches `patches14`, `patches15`).
- **Conclusion** [V, limitée] : aucune implémentation des familles manquantes, d'OAuth, d'une règle de lien orphelin,
  d'unicité des références, d'un rapprochement explicite ni d'un traitement des références inconnues dans les branches
  et arbres accessibles. Les branches de sept chantiers (dont IDENTITE et DATA) sont inaccessibles [O] (contrôle des
  chevauchements : code 2, « vérification incomplète », annexe I8).

### 1.10 Ce qui manque face aux textes

1. Connaissance et Développement (R-26) : aucun connecteur.
2. Gestion de projet « vers des outils » (R-18) : fichier seulement.
3. Moteur : pas d'enregistrements par API, ni pagination, ni quotas, ni budget mémoire total.
4. « authentification selon les APIs » (R-26) : pas d'OAuth.
5. « modules ajoutables sans modifier le cœur » (R-26) : aucun outil ne s'ajoute sans nouvelle version du produit, et
   aucune extension ne peut apporter un connecteur (§1.7). Le sens de « cœur » n'est pas fixé [O] → D-CF-10.
6. « catalogue concret vérifié » (R-30) : la définition validée exige l'application assemblée, un parcours réel et la
   recette Windows ; elle exclut « un test simulé » (`DELIVERY_PLAN.md:5`). Aucun connecteur n'a passé la recette
   Windows sur l'application installée (`STATUS.md:86`). Les textes ne disent pas si un serveur simulé est un « test
   simulé » [O] → D-CF-1.
7. Mode équipe (D-12, D-13) : écritures non répliquées, perdues au réalignement, référence différente selon le poste,
   rattachement par référence et écrasement local, avec ou sans réalignement, références réécrites en croix (§1.5,
   U6).
8. Garde d'usage (§1.2) : l'activation n'est contrôlée qu'à la création.
9. « conflits » (R-26) : une référence en double, écrite par le connecteur lui-même, réécrit un objet par défaut
   (§1.4) ; une ligne sans lien réécrit l'objet que sa référence désigne sur ce poste, par défaut et par politique,
   même s'il s'agit d'un autre objet (§1.4, E6 ; §1.5, P, Q) ; une ligne écrite ailleurs dont la référence est
   inconnue ici est créée par défaut et par politique, et sa référence réécrite : l'autre poste ou l'autre espace
   réécrit alors ses objets par lien (§1.4, EU6 ; §1.5, U6) ; deux espaces qui relient un même fichier pour des types
   différents créent un objet de plus à chaque tour (§1.4, X7). Défauts du parcours « fichiers » déjà livré.

---

## 2. Conception

### 2.1 Principes [P]

- Réutiliser le moteur existant : correspondances, maître par champ, analyse sans écriture, empreinte, application
  confirmée, trace, politique RC-04. On ajoute des **sources** et une **publication**.
- Standards d'abord, puis **descriptions** (données, sans code) pour les API REST.
- Lecture d'abord : une source est maîtresse de ses champs. Rien n'est écrit vers elle (D-CF-5).
- Rien d'activable sans essai, et **rien d'utilisable qui ne soit contrôlé à chaque usage** : un genre ou un sens que
  la version ne traite pas est refusé partout, avant toute requête (§2.18, dès CF0).
- **Références uniques et rapprochement sûr** (§2.11, CF-E1a) :
  - une ligne reliée est rapprochée de l'objet de son lien, par sa clé : la protection est donc de ne jamais
    réécrire, sans choix, une référence qu'un autre poste ou un autre espace a pu écrire ;
  - une clé ambiguë (portée par plusieurs lignes, ou dont le seul lien est orphelin) n'est rapprochée de rien ;
  - hors première synchronisation, un rapprochement par référence et la création d'une référence de forme Project OS
    inconnue ici n'écrivent rien sans le choix explicite de la personne, et jamais par politique ;
  - le connecteur n'écrit jamais dans le fichier une référence que porte une autre ligne après l'application, même
    quand une ligne est annulée après le plan ;
  - les contrôles restent bornés : une seule simulation des écritures du noyau par analyse ; le reste en temps
    linéaire.
- Une version ancienne ne doit pas pouvoir lire une forme nouvelle comme une ancienne (§2.19).
- Rien n'est perdu en silence en équipe : tant que les écritures ne sont pas répliquées, l'écran le dit (CF-E0).
- Aucune dépendance nouvelle pour CF0 à CF5 : `fetch`, `node:crypto`, `node:http` suffisent.

### 2.2 Trois schémas d'échange

| Schéma | Sens | Moteur | Familles | Persistance |
|---|---|---|---|---|
| A. Fichier d'échange (existant) | deux sens, maître par champ | `planSheetSync` | Gestion de projet (fichier), Fichiers, Agendas | `connector_connections` (propre au poste) |
| B. Source d'enregistrements entrante [P] | outil → Project OS | `planSheetSync`, mode entrant généralisé | Développement, Gestion de projet (API), Contacts ; plus tard Microsoft 365 et Google | `connector_connections` : `kind = 'spreadsheet'`, `transport = 'webdav'` (« réseau »), `remote.kind = 'rest' \| 'carddav' \| 'git'`, **toujours** `spreadsheet.direction: 'incoming'` ; pas de colonne nouvelle |
| C. Publication [P] | Project OS → outil | plan pur `planPages` | Connaissance | tables `connector_page_*`, migration nouvelle |

Pourquoi B sans colonne nouvelle [V et P] : les CHECK figés interdisent un nouveau genre ou transport ; reconstruire
`connector_connections`, référencée par `connector_links` et `connector_syncs`, est impraticable ; CalDAV a ouvert la
voie (`transport = 'webdav'`, protocole dans `remote.kind`). Conséquence : le seul moyen de distinguer une source d'un
fichier WebDAV est `remote.kind`, d'où l'équivalence du §2.18.

**Ce que fait la version actuelle d'une connexion `rest`** [V, annexes E et G3] : elle la lit comme du WebDAV
(`service.ts:336-338`, `:722`). Le test envoie `PROPFIND`. L'analyse fait `GET` et lit le corps comme un tableur. Avec
un corps lisible comme tableur, elle applique en deux sens et envoie `PUT` (G3, U3). D'où la règle d'usage (§2.18) et
la barrière de version (§2.19).

### 2.3 Source d'enregistrements entrante (schéma B) [P]

**Configuration** : `spreadsheetConfigSchema.direction?: 'incoming'` (champ nouveau du **tableur**). La règle d'usage
(§2.18) impose l'équivalence : une connexion `rest`, `carddav` ou `git` a toujours `spreadsheet.direction: 'incoming'`
et tous ses maîtres à « la source » (`master: 'file'`) ; `spreadsheet.direction` n'existe sur aucune autre connexion de
tableur. Refus à la création, à la modification et à chaque usage. La colonne des identifiants est celle de
l'identifiant distant.

`calendar.direction` est un autre champ, déjà au contrat (`'outgoing'` facultatif pour l'agenda sortant, `'incoming'`
pour l'agenda ICS entrant, `contracts/api/connectors.ts:86,102`). Il n'est pas touché et reste hors de la règle 2 du
§2.18 : l'agenda entrant local reste permis, avec ses gardes actuelles (`INCOMING_MANUAL`, `service.ts:288,431,525`).

**Moteur** : `SheetInput.mode` devient `'incoming'` (type interne à M), avec la clé donnée par la configuration.
L'agenda entrant garde `UID`. Ses essais sont rejoués (`connectors-calendar-import.test.ts`).

**Identité** : identifiant distant exact, jamais rapproché par titre ni par référence. Un enregistrement absent est
signalé, jamais supprimé. La liste est lue sans filtre d'état (par exemple `state=all`). Les règles R1, R2 et R3 a de
CF-E1a (§2.11) valent aussi ; R3 b, R3 c et R3 d sont sans objet (aucun rapprochement par référence ni référence
Project OS dans une source).

**Écritures dans Project OS** : services du noyau ; workflow appliqué (transition interdite = erreur de ligne) ; décision
d'accès des écritures de service au nom du compte qui confirme (`service.ts:1015-1027`) ; première synchronisation
confirmée ; aucune politique au premier lot.

**Lecture à l'application** [P] : relecture de la source juste avant l'application et comparaison d'empreinte. Source
changée depuis l'analyse : `CONFLICT`, « relancez l'analyse » (même règle que WebDAV, `service.ts:1213,1262`).
L'instantané gardé de la v1 est écarté (il retirait la garantie de `M-fournisseurs.md:4044-4045`).

**Empreinte d'une source** [P] :

- Sur le modèle de CalDAV (`stateSha`, `service.ts:463-470` ; `calendarStateKey`, `ics.ts:367`) : l'empreinte porte sur
  l'état utile, pas sur les octets reçus.
- Forme canonique : les lignes normalisées, **triées par identifiant distant** (comparaison par code de caractère),
  **réduites à l'identifiant et aux colonnes reliées**, en JSON à clés triées. Empreinte : SHA-256 de cette forme.
- Le rang (`line`) d'une ligne est son rang dans cet ordre. L'analyse publiée, qui entre dans l'empreinte d'application
  (`checksumOf`, `service.ts:1172-1179`), est donc stable quand l'ordre des pages change.
- La taille affichée est celle de la forme canonique.
- Essais (CF1a) : pages rendues dans un autre ordre, et champ non relié changé (`updated_at`), entre analyse et
  application → application acceptée ; colonne reliée changée → `CONFLICT`. Le premier essai échoue avec une empreinte
  des octets.

Limite écrite [V par lecture] : la transaction du noyau est synchrone. Une lecture réseau ne peut pas s'y faire. Un
changement de la source pendant les écritures se verra à l'analyse suivante. Rien n'est perdu : la source est maîtresse
et rien ne lui est écrit.

**Aucune écriture vers la source** : l'application d'une source entrante n'appelle jamais `PUT`, `POST`, `PATCH`,
`DELETE` ni `PROPFIND`. Le test de connexion d'une source utilise un `GET` de la première page.

**Bornes mémoire** [P] :

- **Budget total** de `CONNECTOR_MAX_BYTES` (10 Mio) pour toute la lecture, pages comprises, sur le modèle de
  `caldav.ts:160-168`. Chaque échange reçoit `maxBytes` = budget restant. Signature de l'échange :
  `exchange(remote, secret, method, extra?, body?, url?, opts?: { maxBytes?: number })` (paramètre facultatif ajouté ;
  défaut `CONNECTOR_MAX_BYTES`, comportement actuel inchangé) — écrit dans CF1a (§3.2).
- Chaque page est convertie aussitôt en lignes normalisées ; le corps brut est libéré.
- Tableau borné : 5 000 lignes (`CONNECTOR_MAX_ROWS`), cellules bornées (titre : `TITLE_MAX_LENGTH`).
- Essai : 50 pages de 1 Mio → refus à 10 Mio avec message ; hausse du tas mesurée et bornée (meilleure de trois
  mesures, règle MC58-COORD-4) ; rien d'écrit.

**Données reçues** [V, §1.6] : la règle pour les sources nouvelles est D-CF-12. Tant qu'elle n'est pas prise, aucune
source entrante n'est activable (CF1b, CF3, CF6, CF7 l'attendent ; §4).

### 2.4 Source REST décrite (descripteur) [P]

Le descripteur est une donnée validée par un schéma zod (`src/core/connectors/descriptor.ts`) :

```ts
interface RestSourceDescriptor {
  format: 'project-os/connector-descriptor'; formatVersion: 1;
  id: string;                    // 'gitlab-issues'
  version: number;               // entier ; augmente à tout changement de colonnes ou de pointeurs
  label: string;
  family: ConnectorFamily; alsoFamilies?: ConnectorFamily[];
  baseUrl: { suggested: string | null; hint: string };
  auth: ('bearer' | 'basic' | 'oauth2')[]; tokenHint: string;  // 'oauth2' refusé avant CF5
  headers?: Record<string, string>;            // fixes ; jamais Authorization, Cookie, Proxy-*, Host
  resource: { path: string; params: { key: string; label: string; pattern: string }[];
              query: Record<string, string>; filters?: { key: string; label: string; pattern: string }[] };
  pagination: { kind: 'link-header' | 'next-page-header' | 'offset-total' | 'body-cursor' | 'odata-next-link';
                pageSize: number; cursorPointer?: string; nextLinkPointer?: string };
  records: { at: string; id: string; skipIf?: string[];
             columns: { label: string; pointer: string; as: 'text' | 'date' | 'datetime' | 'list' | 'url'; listItem?: string }[] };
  docsUrl: string; checkedAgainst: string;
}
```

- **Aucun code** : pointeurs JSON (RFC 6901) bornés, aucune expression.
- **Gabarit d'adresse** : valeurs encodées ; adresse finale de même origine et sous le chemin de base (règle
  d'`allowedUrl`, `remote.ts:71-85`, étendue au genre `rest`). Pour `rest`, `remote.url` est l'adresse de base saisie.
- **Ce que la connexion range** (`remote.source`, forme complète écrite dans CF0) :

  ```ts
  const sourceKey = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
  const sourceValues = z.record(sourceKey, z.string().max(500))
    .refine((r) => Object.keys(r).length <= 20, '20 valeurs au plus.');
  // dans remoteConfigSchema (strict) :
  source: z.strictObject({
    descriptor: sourceKey,                 // identifiant du descripteur
    version: z.number().int().min(1),      // version du descripteur au moment du réglage
    params: sourceValues,                  // valeurs de resource.params, par clé
    filters: sourceValues.optional(),      // valeurs de resource.filters, par clé
  }).optional(),
  ```

  - Jamais un secret dans `params` ni `filters` (le jeton reste au coffre ; `SECRET_PARAM`).
  - `source` présent ⇔ `remote.kind = 'rest'` (règle d'usage, §2.18).
  - Les valeurs sont contrôlées à chaque usage contre le descripteur (CF1a) : clé inconnue, valeur manquante ou hors
    motif → refus avec motif.
  - Changer une valeur change le périmètre d'une politique (`scopeOf` lit `remote`, `service.ts:369-374`) : la
    politique doit être reconfirmée.
  - CF1a, CF2, CF3 et CF7 ne changent pas cette forme.
- **Versions** : colonnes et pointeurs forment un contrat persistant ; tout changement augmente `version`. À chaque
  usage : descripteur absent, entrée non activable ou version différente → refus avec motif (« Le connecteur a
  changé : vérifiez les correspondances »), rien n'est lu ni écrit. Issue : `connectors.update` avec la version à jour ;
  la règle juge les valeurs nouvelles (§2.18), les liens restent. La base des liens est rangée par cible
  (`{"title": …}`, annexe D, T2).
- **Rangement** : un fichier d'entrées de catalogue par outil (`src/core/connectors/catalog/<outil>.ts`), un fichier par
  descripteur (`src/core/connectors/descriptors/<id>.ts`). L'entrée désigne son descripteur ; aucune liste à part.
- **Source des descripteurs** : `src/backend/modules/connectors/descriptor-source.ts` (CF1a) rend
  `availableDescriptors(session): { descriptor, entryId, activatable, origin }[]`. En CF1a : les descripteurs des
  entrées du catalogue fourni. En CF-X : plus les descripteurs installés (§2.12). La règle d'usage et le moteur ne
  passent que par cette fonction. `ConnectorService` reçoit en option une autre source (essais du moteur avec un
  descripteur d'essai, sans entrée de catalogue ni `index.ts`).

Exemples réalistes [H, à relire sur la documentation au moment du lot] : GitHub mêle demandes de fusion et tickets
(`skipIf: ['/pull_request']`) ; Jira Cloud pagine par `nextPageToken` sur `/rest/api/3/search/jql` ; Trello accepte un
en-tête `Authorization`.

### 2.5 Pagination et quotas [P]

Aides pures `src/core/connectors/paging.ts` et `rate-limit.ts`, testées seules :

- Suivant : `Link: <…>; rel="next"` (RFC 8288), `X-Next-Page`, `offset`/`total`, curseur du corps, `@odata.nextLink`.
  Adresse suivante d'une autre origine ou hors du chemin de base : refusée, le secret ne part pas. Jeton déjà vu ou page
  vide : arrêt.
- Bornes : 50 pages, 5 000 enregistrements, budget total de 10 Mio (§2.3), délai par échange (`timeoutSeconds`,
  30 s), budget de l'analyse 5 minutes.
- Liste incomplète (borne, échec en route) : rien n'est conclu, aucune disparition déduite (règle `unreadable`,
  `spreadsheet.ts:118,293`). L'analyse est refusée avec le motif.
- Quotas : 429, ou 403 avec `X-RateLimit-Remaining: 0`. `Retry-After` et `RateLimit-*` lus. Une seule attente si elle
  tient en 10 s et dans le budget ; sinon arrêt lisible. Quota restant affiché ou « inconnu », jamais inventé.

### 2.6 Transport, hors ligne, erreurs, Windows [P]

- **Un seul échange borné** : `rest.ts` n'appelle pas `fetch` lui-même. CF1a exporte de `remote.ts` la fonction
  d'échange actuelle (`send`, `remote.ts:125-151`) sous le nom `exchange`, avec le paramètre `maxBytes` facultatif
  (§2.3). La source REST hérite de la reprise unique d'une lecture coupée (`remote.ts:87-122`), telle que la décidera
  `OPEN_QUESTIONS.md:111`, du délai sur l'échange entier et des messages d'erreur.
- **Essais imposés** : serveur injoignable (`ECONNREFUSED`) ; délai dépassé ; coupure avant réponse sur connexion
  réutilisée (une reprise) ; coupure au milieu de la page 2 (analyse refusée, aucune disparition conclue) ; le serveur
  simulé enregistre chaque méthode et l'essai exige `GET` seulement, test de connexion compris.
- **Proxy et autorité de certification d'entreprise** : tranche CF-R (§2.13).
- **OAuth sous Windows** : essai hébergé de la boucle locale et du navigateur (CF5).

### 2.7 Authentification [P]

**Sans OAuth** (minimum) : jeton en `Bearer` ; `Basic` courriel + jeton (Atlassian Cloud) ; secret au coffre sous
`connectors/<id>`, lié à l'origine et au compte. Portées minimales affichées [H : noms exacts au lot].

**OAuth 2.0 pour applications natives** (CF5, si D-CF-4 ≠ C) :

- Code d'autorisation avec PKCE S256 (RFC 8252, RFC 7636). Retour sur `http://127.0.0.1:<port>/oauth/<aléa>`, un seul
  passage, `state` et `Host` contrôlés, 5 minutes. Variante par appareil (RFC 8628) si offerte.
- Navigateur ouvert par un port nouveau du processus principal (COORD), adresse `https` du point d'autorisation
  seulement, **montrée avant** dans l'écran `OAuthConnect.tsx` (CF5) ; sinon affichée pour copie.
- Coffre v2 `{ v: 2, kind: 'oauth2', apiOrigin, tokenOrigin, clientId, account, refreshToken, accessToken, expiresAt,
  scopes }`. Origine ou `clientId` différents : « reconnexion nécessaire ».
- **Coffre verrouillé ou en échec** :
  - le secret est lu avant tout rafraîchissement ; un coffre verrouillé rend `vaultLockedError` : invite de
    déverrouillage, aucun rafraîchissement ;
  - après une rotation, le nouveau jeton de rafraîchissement est écrit avant l'usage du jeton d'accès ;
  - si cette écriture échoue : jetons gardés en mémoire pour la session seulement ; l'ancien jeton n'est jamais
    réutilisé ; la connexion passe « reconnexion nécessaire ». Cet état est rangé dans une **colonne nouvelle**
    `connector_connections.auth_state` (`NULL` ou `'reconnect'`), par une **migration de CF5** (`ALTER TABLE … ADD
    COLUMN`, numéro donné à l'intégration). Pas dans `remote` : `scopeOf` y lit la portée d'une politique
    (`service.ts:369-374`) ; pas dans le coffre, qui vient d'échouer. Essai avec un coffre qui échoue après la
    rotation, puis redémarrage : ancien jeton jamais envoyé.
- `invalid_grant` : reconnexion, rien n'est écrit. `clearSecret` révoque (RFC 7009) si déclaré, puis efface.
- `oauth2` n'est accepté que pour `remote.kind = 'rest'` et la messagerie, jamais pour WebDAV ni CalDAV.
- Messagerie (CF5b) : XOAUTH2 pour IMAP et SMTP ; choix du mode dans `MailPanel.tsx`, champ `auth` facultatif du JSON
  `imap`/`smtp` (colonnes texte, `migrations.ts:92-104` : pas de migration) et du schéma `connectors.mailCreate`.

### 2.8 Minimum par famille [P]

| Famille | Existant | Ajout minimal | Tranche | État visé | « Vérifié » pour la sortie |
|---|---|---|---|---|---|
| Messagerie | IMAP/SMTP | rien ; XOAUTH2 si D-CF-4 ≠ C | (CF5b) | simulé | selon D-CF-1 [O], plus recette Windows |
| Agendas | CalDAV, ICS | rien | — | simulé | idem |
| Fichiers | WebDAV | rien | — | simulé | idem |
| Connaissance | — | publication vers **un** wiki (D-CF-2) | CF4 | simulé | idem |
| Gestion de projet | CSV, XLSX | références uniques et rapprochement explicite (CF-E1a) ; tickets par API, même source que Développement | CF-E1a, CF1b (+ CF2) | simulé | idem |
| Développement | — | tickets d'**une** forge (D-CF-3) | CF1b, CF2 | simulé | idem |
| Contacts (ajout [C]) | — | CardDAV entrant | CF3 (si D-CF-7) | simulé | idem |

### 2.9 Connaissance : publication des comptes rendus [P]

- Objet : la dernière version **publiée** d'un compte rendu (`MinutesVersion`, `contracts/api/meetings.ts:175-186`), lue
  par `ctx.app.call('meetings.get')` sous les droits du compte. Jamais un brouillon.
- Cible : un espace et une page parente réservés. Une page par réunion, titre déterministe, **marquée** comme page de
  Project OS (propriété de contenu `project-os-meeting = <id>` sur Confluence [H : à vérifier sur la v2 de l'API]).
- Plan pur `pages.ts` : à créer ; à mettre à jour ; inchangée ; **modifiée dans le wiki** depuis la dernière publication
  (signalée, jamais écrasée sans choix) ; **supprimée** (signalée, recréée sur choix).
- Rendu échappé pour le format du wiki, sans lien actif ni macro ; aperçu exact des octets envoyés avant l'accord.
- Concurrence : version attendue (Confluence : `version.number` = actuelle + 1 ; 409 → relire et présenter).
- **Deux postes, copie restaurée** : avant toute création, la page marquée est cherchée ; une page trouvée, publiée d'un
  autre poste, est **adoptée** et montrée comme telle, jamais doublée. Chaque lien garde la dernière version distante
  connue ; une copie restaurée voit la page « modifiée dans le wiki » et ne l'écrase jamais sans choix. Essais : deux
  espaces sur un même wiki simulé ; copie restaurée qui publie une version plus ancienne.
- Trace immuable : qui, quand, quelles pages, empreinte et taille, version écrite ; jamais le texte. Publication
  interrompue : selon D-CF-8. Aucune suppression distante.

### 2.10 Contacts (CardDAV) et Git [P]

- **CardDAV** (CF3) : `PROPFIND` profondeur 1 sur un carnet, puis `GET` des `.vcf` ; nombre et octets bornés en total.
  Lecture par `parseVCards` et `vcardTable`. Clé : colonne `Identifiant` (`vcard.ts:330`), valeur de `UID`. Une carte
  sans `UID` est une erreur de ligne [H : RFC 6352 §5.1, à relire au lot]. `parseMultistatus` (`caldav.ts:58`) reçoit un
  indicateur `addressbook` additif ; essais CalDAV rejoués. La référence R-21 reste dans les capacités de l'entrée
  (`providers-textes.test.ts:40`, `providers.spec.ts:61-66`). Le `PROPFIND` de lecture est permis pour CardDAV ; aucun
  `PUT`, `POST`, `PATCH`, `DELETE`.
- **Git** (CF7, facultatif) : `GET <dépôt>/info/refs?service=git-upload-pack`, lecture `pkt-line` ; étiquettes et
  branches sans dates. Le genre `git` est au contrat dès CF0 (refusé par la règle d'usage) : CF7 ne touche ni le
  contrat ni `ConnectionForm.tsx`.

### 2.11 Références uniques, rapprochement par référence et mode équipe [P]

**CF-E1a v7, sans décision : rapprochement sûr et références uniques.** Prototype : `patch-e1d-v5.py` (v5),
`patch-e1a6.py` (v6), puis `patch-e1a7.py` (v7). Écarts : `v7-sur-tete.diff` (615 lignes : `spreadsheet.ts` +347/−25,
`service.ts` +31/−5, `policy.ts` +16/−3, contrat +1/−1, libellé +1) et `v7-sur-v6.diff` (406 lignes), dans
`…/sondes-connecteurs-familles-v7/`.

Règles (`src/core/connectors/spreadsheet.ts`, `planSheetSync` ; `src/backend/modules/connectors/service.ts`, analyse et
application ; `src/core/connectors/policy.ts`) :

- **R1. Lien orphelin** : lien dont l'objet n'est pas dans les objets du projet sur ce poste (supprimés compris). Seul
  un réalignement en produit aujourd'hui (§1.2, Références).
- **R2. Clé ambiguë** (hors première synchronisation) : aucune ligne de cette clé n'est rapprochée, ni par lien, ni
  par référence, ni recréée ; rien n'est écrit pour elle. Les objets reliés sous cette clé ne sont ni « disparus du
  fichier » ni ajoutés. Un objet non relié de cette référence n'est pas ajouté au fichier (signal). Une clé est
  ambiguë quand :
  - a. **plusieurs lignes la portent** (remplace « la première l'emporte », `spreadsheet.ts:369-381`). Toutes ces
    lignes sont en erreur : « Référence « A-2 » en double : lignes 3, 4. Aucune de ces lignes n'est rapprochée d'un
    objet ; rien n'est écrit pour elles. Retirez ou corrigez les lignes en trop. » Le message nommera aussi l'objet
    relié sous cette clé, s'il y en a un [P, non prototypé] ;
  - b. **son seul lien est orphelin** : ligne « à revoir » (`new_in_file`, `signal`, `keep` seul) ; pour l'agenda
    entrant : « Événement relié à un objet qui n'est plus sur ce poste (retiré par un réalignement) : il n'est ni
    rapproché d'un autre objet ni recréé. Rien n'est écrit pour lui. » ;
  - c. **plusieurs liens vivants la portent** (données anciennes) : erreur.
- **R3. Clé non ambiguë** :
  - a. **lien vivant** : la ligne est reliée par son lien (un lien vivant l'emporte sur un lien orphelin de même clé).
    Inchangé.
  - b. **rapprochement par référence, hors première synchronisation** (v6) : sans lien vivant, et égale à la référence
    d'un objet non relié, la ligne est **proposée** (`kind: 'matched'`), mais **rien n'est écrit par défaut** :
    `status: 'signal'`, `decision: 'keep'`, `allowed: ['keep', 'link']`. Messages [V, annexe J] :
    - par défaut : « La ligne 3 n'est reliée à aucun objet par cette connexion. Sa référence A-2 est celle de l'objet
      « Objet ordinaire de Bob » (créé par Bob). Rien n'est écrit par défaut : choisissez « Relier la ligne à cet
      objet » seulement si la ligne le désigne. Une référence écrite depuis un autre poste ou un autre espace peut
      désigner un autre objet. », suivi de l'aperçu « Si vous la reliez : Titre de l'objet … → … » ;
    - choix `link` (« Relier la ligne à cet objet ») : la comparaison actuelle s'applique (changements, lien) ; message
      « La ligne 3 est reliée par votre choix à l'objet « Objet partagé » (A-2) (créé par Camille). Vérifiez qu'elle
      le désigne … » ;
    - ligne en erreur ou en conflit : inchangée, message ajouté.
  - c. **jamais par politique** (v6, filet étendu en v7) : une ligne `matched` de décision `link`, hors première
    synchronisation, compte dans la catégorie `first_synchronisation` (« premier rapprochement ») de `policyVerdict`.
    Une ligne `new_in_file` de décision `create` créée sur le choix de R3 d donne une raison hors catégorie : « 1
    création(s) pour une référence inconnue ici, de la forme des références Project OS : à confirmer. » Aucune
    catégorie ni liste nouvelle (CH-39 reste résolu). C'est un filet : `run` analyse sans choix.
  - d. **référence de forme Project OS sans objet ici, hors première synchronisation** (nouveau en v7 ; défaut majeur
    de la relecture v6) :
    - Condition : la clé, sans espaces de bord, a la forme `<préfixe>-<n>` (casse ignorée ; `n` sans zéro de tête),
      où `<préfixe>` est celui d'un type d'objet de la méthode du projet (`def.objectTypes[].refPrefix`), et aucun
      objet disponible de ce type ne la porte ici (inconnue, objet supprimé, ou objet déjà relié à une autre ligne).
    - Effet : la ligne n'est pas créée par défaut. `kind: 'new_in_file'`, `status: 'signal'`, `decision: 'keep'`,
      `allowed: ['keep', 'create']` ; ni objet, ni fichier, ni lien. Elle est signalée à chaque analyse. Jamais par
      politique (`run` analyse sans choix ; filet de R3 c).
    - Messages [V, annexe K] : « La ligne 3 porte la référence A-3, de la forme des références Project OS de ce
      type, mais aucun objet de ce type ne la porte sur ce poste. Elle a pu être écrite depuis un autre poste ou un
      autre espace. Rien n'est écrit par défaut. » ; puis « « Créer l'objet dans Project OS » crée un objet ici et
      remplace A-3 dans le fichier par sa référence, si elle diffère. Le poste ou l'espace qui a écrit A-3 reliera
      ensuite cette ligne à un autre de ses objets. » Variantes : « l'objet A-3 est supprimé sur ce poste », « l'objet
      A-3 est déjà relié à une autre ligne » ; préfixe d'un autre type : « La ligne 3 porte la référence D-4 : elle a
      la forme des références du type « Décision », pas de ce type (« Action »). Elle a pu être écrite par une
      connexion d'un autre type, depuis un autre poste ou un autre espace. »
    - Choix `create` : la création actuelle s'applique (provenance, réécriture de la cellule), précédée de « Ligne 3
      créée par votre choix. » et du même avertissement.
    - Ne change pas : une clé vide, ou de toute autre forme (identifiant d'un autre outil : « T-9 », « PROJ-12 »,
      « A-03 »), garde le comportement actuel (R3 e). L'agenda entrant n'est pas concerné (R8).
  - e. sinon : ligne nouvelle, créée par défaut ; la référence d'origine reste dans la provenance (inchangé).
  - f. **messages vrais** : « Première synchronisation : ligne rapprochée … » seulement si `first` (l. 678) ; il nomme
    l'objet et son auteur. Hors première synchronisation, la note de champ dit « Ligne encore jamais synchronisée par
    cette connexion : le fichier est maître de ce champ. » (l. 616-618). « Ligne reliée à A-2 par sa référence. »
    (l. 386) est retiré. À la première synchronisation, une ligne créée dont la référence a la forme de R3 d porte en
    tête : « Première synchronisation : la référence A-3 a la forme des références Project OS de ce type, mais aucun
    objet de ce type ne la porte sur ce poste. Si elle a été écrite depuis un autre poste ou un autre espace, celui-ci
    reliera ensuite cette ligne à un autre de ses objets. » (témoin I7).
  - g. **« Rien à synchroniser »** : faux si une ligne `matched` porte un lien à écrire (condition ajoutée à
    `service.ts:1089-1095`, v6). Sous politique, quand rien n'est à écrire mais que des lignes sont signalées, la
    raison les nomme (au plus dix) : « Rien n'est écrit : 2 ligne(s) signalée(s) attendent votre choix ou une
    correction du fichier (ligne 3, ligne 4). Ouvrez « Analyser la synchronisation » pour choisir. » « Rien à
    synchroniser. » reste pour une analyse sans ligne signalée. Toute ligne `signal` compte (R2 b, R3 b, R3 d, R4,
    ligne disparue, objet supprimé) : la règle vaut aussi pour les lignes signalées du code actuel.
  - **Pourquoi tous les modes, pas l'équipe seule** [V, E6, EU7, X7] : deux espaces individuels qui partagent un
    fichier donnent le même écrasement (E6, EU7) et la même suite de créations (X7). Une règle limitée à l'équipe le
    laisserait ouvert, et ferait lire au moteur le mode de l'espace (`access.status`, contrat d'IDENTITE).
  - **Pourquoi la forme des références, et pas toute référence inconnue** [V, I6] : une colonne des références remplie
    par un autre outil (« T-9 », « PROJ-12 ») est le cas visé par le code (`spreadsheet.ts:792`, « Référence d'origine
    d'un autre outil »). Ces lignes gardent la création par défaut et la provenance. Une référence de forme Project OS,
    elle, a pu être écrite par un connecteur de Project OS ; la réécrire réécrit aussi, chez l'autre, l'objet relié à
    cette clé (U6).
  - **Pourquoi les préfixes de tous les types** [V, X7] : avec le seul préfixe du type, deux espaces qui relient un même
    fichier pour des types différents (actions, décisions) recréent un objet à chaque tour (premier prototype v7, K7).
  - **Pourquoi un choix et pas un refus** [V, M6, U7] : les cas légitimes existent. En équipe, une ligne écrite par un
    autre poste désigne un objet qui arrivera par la synchronisation ; après réception, la ligne devient un
    rapprochement par référence (R3 b, U7). Entre deux espaces, la personne peut vouloir créer l'objet ici, en sachant
    que la cellule sera réécrite. `create` redonne le comportement actuel, sur choix.
  - **Choix technique de M [C], pas une décision du propriétaire** : aucun texte du propriétaire ne fixe ce cas (§1.1).
    Même fondement que R3 b : « Aucune correction silencieuse ; aucune valeur devinée. » (`J-connecteurs.md:27`) et
    « valeurs prudentes par défaut, réversibles » (RC-04). Aucune capacité retirée. Réversible.
  - **Coût** :
    - R3 b : un choix de plus quand ce rapprochement sert (ligne recollée après « Ne plus synchroniser cet objet »,
      référence tapée à la main, fichier partagé entre postes). Une nouvelle connexion sur un fichier dont la connexion
      a été retirée n'est pas concernée : c'est une première synchronisation (règle de l'import). Deux connexions
      actives d'un même espace ne peuvent pas relier le même fichier (`service.ts:650-657` ; sonde X7-un-espace : la
      seconde création est refusée, « un fichier n'appartient qu'à une connexion »).
    - R3 d : un choix par ligne nouvelle dont la référence a la forme d'un type de la méthode, hors première
      synchronisation. Cas d'un outil tiers dont les identifiants ont cette forme (préfixe A et tickets « A-12 ») :
      chaque ligne nouvelle demande un choix. Contournement : vider la colonne des références de ces lignes, ou passer
      par l'import. Limite écrite (§2.17).
    - Aucun essai existant ne couvre ces cas hors première synchronisation (recherche dans `tests/`) ; aucun ne change
      (745 essais verts).
- **R4. Références uniques après l'application** :
  - « Clé finale » d'une ligne : sa clé actuelle si l'application ne réécrit pas sa référence ; sinon la référence
    écrite. Une ligne retirée n'a pas de clé finale. Une ligne annulée (par R4, R5, un refus d'accès, ou laissée « à
    revoir » par R2 b, R3 b, R3 d) garde sa clé actuelle.
  - Une écriture de référence vers la clé finale d'une **autre** ligne n'est pas faite. Sont visées : la cellule d'une
    ligne reliée réécrite (`needsId`), la ligne ajoutée pour un objet du projet, la ligne remise (`restore_row`). La
    ligne visée peut être orpheline, en erreur, ignorée, retenue, annulée ou « à revoir ».
  - La ligne ou l'objet sort alors « à revoir » (`signal`, `keep`), **sans aucune écriture**. « Remettre la ligne » est
    retiré des choix. Message : « La référence de cet objet est A-2, différente de celle de la ligne, et A-2 figure
    déjà à la ligne 3 du fichier : rien n'est écrit pour cette ligne (ni l'objet, ni le fichier, ni le lien).
    Retirez ou corrigez la ligne 3. »
  - **Ligne d'origine nommée** (nouveau en v7) : quand la ligne 3 est elle-même retenue par une autre, le message dit
    « La ligne 3 ne peut pas non plus être réécrite : la ligne à corriger est la ligne 5000. » (essai R4n : chaîne de
    4 997 réécritures, la ligne à corriger est la première des deux lignes en double au bout).
  - **Calcul linéaire** (nouveau en v7) : `settleReferences(table, idIdx, rows)` (fonction pure exportée, interne à M)
    tient une liste de travail. Une clé devient fixe une fois ; chaque réécriture est retenue au plus une fois ; les
    réécritures sont indexées par leur clé cible. La v6 refaisait une passe complète par ligne retenue : 4,5 à 6,1 s pour la
    chaîne R4n de 5 000 lignes ; la v7 : 0,14 à 0,21 s (annexe K3).
  - Pourquoi la clé **finale** et pas la valeur actuelle : si deux objets reliés échangent leurs références au
    réalignement (W), la règle à la lettre bloquerait les deux réécritures, qui ne créent aucun doublon. Essai U-W :
    les deux réécritures restent permises. Essai U-Z1 : Z reste bloqué. Essai W-annulé : une réécriture annulée après
    le plan garde sa clé ; l'autre est retenue.
- **R5. Création, bornée** (service, à l'analyse ; nouveau en v7, remplace « jusqu'à stabilité » de la v6) :
  - **Une seule simulation** des écritures du noyau par analyse (`refusals`, `service.ts:1489-1516`). Elle rend les
    refus d'accès, comme aujourd'hui, et la référence obtenue par chaque création réussie, dans l'ordre d'application.
    Une création refusée n'en consomme aucune : l'accès est contrôlé avant le compteur (`core/items.ts:210-211`).
  - Puis `settleCreations(table, idIdx, rows, made)` (fonction pure exportée, interne à M), **sans réécrire en base** :
    la t-ième création retenue recevra la t-ième référence obtenue. Une création dont la référence prévue est portée
    **aujourd'hui** par une autre ligne du fichier (toute ligne non retirée, quelle que soit sa décision), ou par la clé
    finale d'une réécriture, est annulée. Sa ligne garde sa clé actuelle, déjà comptée : aucune cascade, un seul
    passage. Une création dont la référence prévue est sa propre clé actuelle est permise (la cellule ne change pas).
  - Puis R4 est recalculé une fois (les lignes annulées gardent leur clé).
  - Motif : écrit par `explainCreationClashes` (pure, interne à M), **après** le recalcul de R4, selon l'état final de
    la ligne qui porte la référence ; la ligne nommée est toujours celle qui la porte :
    - ligne « à revoir » (R3 b ou R3 d) : « La référence A-2 que recevrait l'objet créé figure déjà à la ligne 4 du
      fichier, qui attend votre choix : rien n'est créé pour cette ligne. Décidez d'abord de la ligne 4 (créer ou
      relier son objet, retirer la ligne ou corriger sa référence), puis relancez l'analyse. » (R5n7 sans choix, F7) ;
    - ligne créée ou réécrite par la même application : « … figure aujourd'hui à la ligne 4 du fichier, que cette
      application crée ou réécrit : rien n'est créé pour cette ligne cette fois. Relancez l'analyse après
      l'application. » (R5n, R5n7 avec choix) ;
    - sinon (ligne en erreur, orpheline, inchangée, ignorée) : « … figure déjà à la ligne 4 du fichier : rien n'est créé
      pour cette ligne. Retirez ou corrigez la ligne 4, puis relancez l'analyse. » (C, F7 avec choix ; texte de la v6).
  - Prudence voulue : la règle compare aux clés actuelles, pas aux clés finales. Une création dont la référence prévue
    est la clé d'une ligne que cette application réécrit attend l'analyse suivante. Elle ne produit jamais de doublon.
  - Coût [V, annexe K4] : à 5 000 lignes, analyse de 0,33 à 0,49 s sans choix (une création, 4 998 lignes « à revoir »)
    et de 1,18 à 1,67 s avec 4 999 créations choisies (une simulation de 4 998 créations), contre 17,5 s pour 400 lignes avec la v6.
    Simulation sautée (transaction déjà ouverte, `service.ts:1491`) : aucune référence prévue, R6 reste le filet.
  - F7 : sans choix, ligne 3 « à revoir » (R3 d), ligne 4 en erreur, qui nomme la ligne 3 ; avec le choix « Créer
    l'objet » pour la ligne 3 : ligne 3 refusée (« items.transition »), ligne 4 en erreur qui nomme la ligne 3 ; A-1
    appliqué ; trois applications acceptées ; fichier sans doublon.
- **R6. Contrôle final** (service, dans la transaction, après les écritures du noyau) : fonction pure
  `writtenDuplicateKeys` (`spreadsheet.ts`). Une clé portée après l'application par au moins deux lignes, et par plus de
  lignes qu'avant → `CONFLICT`, rien n'est modifié, « relancez l'analyse ». Filet pour une simulation sautée ou un
  décalage des références. Un doublon déjà présent dans le fichier lu, que l'application ne touche pas (R2 a), n'est pas
  compté. Il ne se déclenche dans aucune sonde avec R5 borné.
- **R7. Sortie** : la personne retire la ligne orpheline ou vide sa référence ; l'analyse suivante applique les règles
  ordinaires (Z5 : la ligne de Camille est réécrite en A-2, puis stable ; Y4 : l'objet de Camille est proposé à
  l'ajout).
- **R8. Agenda entrant et sources entrantes de CF1a** : R1, R2, R3 a ; R3 b à R3 d et R4 à R6 sans objet (aucun
  rapprochement par référence, aucune référence Project OS, aucune écriture du fichier). Un UID en double est déjà
  refusé à la lecture (`ics.ts:353`).

**Contrat** : une seule valeur additive, la décision `link` dans `CONNECTOR_ROW_DECISIONS`
(`contracts/api/connectors.ts:113` ; M, `REGISTRE…:194` ; journal tenu par COORD, `CONTRACTS.md` §8), et son libellé
`link: 'Relier la ligne à cet objet'` (`labels.ts`, obligatoire : le `Record` est complet). R3 d n'emploie que des
décisions existantes (`keep`, `create`). Aucune autre forme partagée ne change. L'écran affiche déjà `allowed`, les
erreurs et les avertissements (`SyncPanel.tsx:288-296`) : aucun code d'écran nouveau dans CF-E1a. Ajouts internes à M :
`SheetPlan.fixedKeys`, `settleReferences`, `settleCreations`, `explainCreationClashes`, `writtenDuplicateKeys`,
`refMatchRow`, `foreignRefRow`.

**Compatibilité de `link`** [V par lecture] : une version ancienne ne propose ni n'accepte `link` (schéma des choix,
l. 171) ; un choix ne vient que de l'écran de la même version. Une trace écrite avec `decision: 'link'` reste lisible :
l'historique n'affiche pas les décisions (`SyncHistory.tsx` n'importe que `SYNC_FAILURE_LABELS` et
`SYNC_STATUS_LABELS`).

**Effet vérifié** [V, annexes I, J et K] :

- `e1a7g` (CF-E1a v7, `5b755ca9`) : P6, Q7, E6, U7, EU7 : objet d'autrui intact, aucun « updated » ; X7 : deux objets ;
  M6 : ligne reliée sur choix, puis `linked/unchanged` ; F6, F7 : lignes nommées, applications acceptées, aucun
  doublon ; R5n7 : bornes tenues à 5 000 lignes ; unitaires I1 à I8, Pol, Pol7, W-annulé, R4n, R5n verts ; sondes v5
  (H1, Z, C, D, réalignement, U-*) : sorties de `e1a6` ; S : « à revoir » au lieu d'une
  création par défaut.
- `e1a6` (CF-E1a v6) : U7, EU7, X7 : écrasement ou créations répétées ; Q7 : « Rien à synchroniser. » ; R5n7 : 17,5 s
  pour 400 lignes, toutes en erreur ; R4n : 6,1 s et message sans ligne d'origine.
- `base` et `tete` : P6, Q7, E6, U7, EU7, X7 : écrasement ou créations répétées ; F6, F7 : deux lignes A-2 écrites ;
  R5n7 : doublon écrit.
- Non-régression sur `e1a7g` : 98 fichiers, 745 essais verts ; contrôle de types vert.

**Ce que la règle ne change pas** (limites écrites) :

- Une ligne reliée à un objet présent garde son comportement, y compris la réécriture locale d'un objet partagé dont le
  fichier est maître (E3). CF-E0 le dit.
- **Première synchronisation** : rapprochement par référence puis titre, par la règle de l'import
  (`J-connecteurs.md:43-44` ; `imports/plan.ts:207-212`), et création d'une ligne à référence inconnue, comme
  aujourd'hui. En équipe ou entre espaces, si un autre poste a déjà écrit dans le fichier une référence qui désigne ici
  un autre objet, ou aucun, la ligne est rapprochée de cet objet, ou créée et sa cellule réécrite. Le changement est
  montré (objet et auteur, ou avertissement de R3 f) ; il est appliqué à la confirmation, jamais par politique (PP6,
  I7). Une ligne rapprochée a `allowed: []` : la personne ne peut pas l'écarter seule ; elle renonce à toute la
  synchronisation, ou corrige le fichier. Point ouvert technique (§5, point 11).
- Choix explicite « Créer l'objet » d'une ligne R3 d : la cellule est réécrite ; l'autre poste ou l'autre espace relie
  ensuite la ligne à un autre de ses objets. Le message le dit avant le choix.
- **Poste ou espace à une version sans CF-E1a** : il crée et réécrit encore en croix (U6) ; un poste à jour relie alors
  la ligne réécrite, par son lien, à un autre objet. Aucune parade dans CF-E1a (§2.15).
- Données écrites par une version sans CF-E1a (lien orphelin et lien vivant de même clé, H1 arbre `base`) : le lien
  vivant l'emporte (U-L). L'objet déjà réécrit le reste jusqu'au réalignement suivant ; l'échange suit ensuite la règle
  ordinaire (E3).
- Les liens orphelins restent en base, sans effet (§5, point 6).
- Un événement d'agenda entrant relié à un objet retiré par un réalignement n'est pas recréé. Pour le reprendre : retirer
  la connexion et en créer une autre.

**CF-E0, sans décision : affichage factuel**, qui ne tranche pas D-CF-6.

- **Condition du bandeau** : fonction pure `teamNotice(node, status)` dans
  `src/renderer/features/connectors/team-notice.ts`, qui rend `'point'`, `'equipe'` ou `null` :
  - `node.state === 'individual'` → `null` ;
  - `status` lisible et `status.point === null` (on sait qu'aucun point n'est configuré) → `null` ;
  - `node.state === 'registered'` → `'point'` ;
  - tout autre cas (`not-registered`, `unavailable`, `unreadable`, avec un point configuré ou quand `status` n'est pas
    lisible) → `'equipe'`.
  - Pourquoi afficher quand `status` n'est pas lisible : dans les états `unavailable` et `unreadable`, les écritures des
    connecteurs restent locales et seront perdues de même au prochain réalignement ; un rôle sans le groupe `sync` ne
    peut pas savoir s'il y a un point. Le texte `'equipe'` est conditionnel, donc vrai sans point.
  - `node` vient de `call('sync.node')`, toujours permis (`access/catalog.ts:513-517`).
  - `status` vient de `callIfAllowed('sync.status', {})` (`src/renderer/components/permissions.ts:41`), qui rend `null`
    pour un rôle sans le groupe `sync` ni la nature « lecture » (H1, rôle « groupes »).
  - Pas `access.status.team` : il ne dit rien du point.
- **Emplacements du bandeau** : `SyncPanel.tsx` (avant l'analyse et la confirmation), `ConnectionAccess.tsx` (près du
  bouton « Appliquer selon la politique », l. 154-155) et `MailPanel.tsx` (en tête du panneau).
- **Textes du bandeau** [V par les annexes A, C, H1, H3, I, J et K] :
  - Tableur et agenda, `'point'` : « Ce poste se synchronise avec un point. Ce que cette synchronisation crée ou modifie
    reste sur ce poste : rien n'est envoyé au point. Un objet créé ici peut recevoir une référence que le point donne
    aussi à un autre objet. Un réalignement de ce poste peut retirer ces objets et rétablir les valeurs du point. »
  - Tableur et agenda, `'equipe'` : « Espace d'équipe. Ce que cette synchronisation crée ou modifie reste sur ce poste :
    rien n'est envoyé au point de l'équipe. Si ce poste se synchronise avec un point, un objet créé ici peut recevoir
    une référence que le point donne aussi à un autre objet, et un réalignement peut retirer ces objets et rétablir les
    valeurs du point. »
  - **Tableur seulement, en plus** (`'point'` et `'equipe'` ; corrigé en v7) : « Un fichier relié depuis plusieurs
    postes peut porter des références écrites ailleurs. Une telle référence peut désigner ici un autre objet, ou aucun.
    Vérifiez chaque ligne rapprochée par sa référence ou dont la référence est inconnue ici : créer son objet remplace
    sa référence dans le fichier, et l'autre poste reliera ensuite la ligne à un autre de ses objets. »
  - Messagerie, `'point'` : « Ce poste se synchronise avec un point. Les comptes de messagerie et les propositions créés
    ici restent sur ce poste : rien n'est envoyé au point. Un réalignement de ce poste peut les retirer. »
  - Messagerie, `'equipe'` : « Espace d'équipe. Les comptes de messagerie et les propositions créés ici restent sur ce
    poste : rien n'est envoyé au point de l'équipe. Si ce poste se synchronise avec un point, un réalignement peut les
    retirer. »
  - Ces textes disent seulement : écritures locales, références différentes selon le poste, référence du fichier qui
    peut désigner un autre objet ou aucun, réécriture à la création, retrait au réalignement. Ils sont vrais avant et
    après CF-E1a v7 et CF-E1b (sorties X, R3, H3, P, U7, PP6) : avant CF-E1a, l'analyse montre la création ou
    l'écrasement ; après, la ligne « à revoir » et la première synchronisation. En mode individuel, aucun bandeau : le
    message de ligne de CF-E1a porte l'information (E6, EU7, X7).
- **Lignes signalées** (nouveau en v7 ; défaut mineur de la relecture v6) : fonction pure `pendingRows(rows)` dans
  `src/renderer/features/connectors/pending-rows.ts` : lignes `signal`, avec leur numéro (ou référence) ; au plus dix
  citées.
  - `SyncPanel.tsx:159` : si `nothingToDo` et au moins une ligne signalée, « Rien à écrire. 2 ligne(s) signalée(s)
    ci-dessous attendent votre choix ou une correction du fichier. » au lieu de « Rien à synchroniser : Project OS et
    le fichier sont à jour. » ;
  - `ConnectionAccess.tsx:160-163` : après une application par politique, « 2 ligne(s) signalée(s) n'ont pas été
    traitées (ligne 3, ligne 4) : utilisez « Analyser la synchronisation » pour choisir. » (lu dans `runResult.analysis`,
    déjà rendu par `connectors.run`, `contracts/api/connectors.ts:522-529`) ;
  - vrai avant et après CF-E1a : le code actuel produit déjà des lignes signalées (ligne disparue du fichier, objet
    supprimé) ; CF-E1a en ajoute (R2 b, R3 b, R3 d, R4).
- **Essais** :
  - `tests/unit-web/connectors-equipe-bandeau.test.ts` : la fonction pure sur treize cas : `individual` (sans `status`,
    avec point) ; `registered` (sans `status`, avec point) ; `not-registered`, `unavailable` et `unreadable`, chacun
    sans `status`, avec point et sans point. Rendu statique des cinq textes ; la phrase du tableur absente pour un
    agenda et pour la messagerie ;
  - `tests/unit-web/connectors-lignes-signalees.test.ts` (nouveau) : `pendingRows` (aucune, une, douze lignes) ; rendu
    des deux messages ; rouge avec les textes actuels ;
  - `tests/e2e/connectors-equipe-bandeau.spec.ts` (nouveau ; même harnais que `copie-partielle.spec.ts` : point réel,
    second poste qui rejoint) : compte au rôle « groupes » (groupes `projects`, `items`, `connectors`, sans nature
    « lecture ») → texte `'point'` dans les trois emplacements, phrase du tableur dans `SyncPanel.tsx` et
    `ConnectionAccess.tsx` d'une connexion de tableur. Cet essai **échoue** avec un branchement sur `sync.status` seul
    (sonde H1, W0) ;
  - `tests/e2e/connectors-lignes-signalees.spec.ts` (nouveau, mode individuel) : ligne retirée du fichier → « Rien à
    écrire. 1 ligne(s) signalée(s) … » ; politique appliquée avec une autre ligne modifiée → le compte rendu cite la
    ligne signalée ;
  - e2e `connectors.spec.ts` (individuel) : bandeau absent, rejoué ; ses attentes « Rien à synchroniser : … à jour »
    (l. 106, 131, 298) supposent aucune ligne signalée [H : à vérifier au moment A].
- Écart nouveau proposé à `ECARTS.md` (COORD, numéro attribué par elle). Réserve proposée sur la ligne UC-39 de
  `STATUS.md:86` : « vérifié (Linux), hors mode équipe ».

**CF-E1b, sans décision : accès du compte à sa connexion après réalignement.** Ne s'intègre **jamais** sans CF-E1a :
seule, elle ouvre H1, Z et C aux comptes limités (arbre `e1b` de la v4 ; arbre `e1c`, Z « collab »).

- Le module déclare `resolveAccessTarget` (`types.ts:728`), dans un fichier nouveau
  `src/backend/modules/connectors/access.ts` (prototype `e1-connectors-access.ts`), comme les réunions, documents et
  packs. Pour `connectors.*` hors messagerie : `id` (ou `connectionId` pour `connectors.syncs`, ou la connexion de la
  trace pour `connectors.getSync`) → `{ projectId: connector_connections.project_id, objectId }`. Le crochet n'est
  consulté que si l'historique ne donne pas le projet (`targets.ts:231-232`). Un projet absent du poste reste refusé
  (`fromModule` contrôle `isProject`, `targets.ts:244`).
- Effets [V, annexes I, J et K ; arbres `e1d`, `e1d6`, `e1d7g`] : R4 levé ; ligne orpheline « à revoir » ; Z et H1 au
  rôle « collab » sans écrasement ; l'historique reste commun (choix de M pour MC88-M-3) ; aucune ligne ni copie du
  projet perdu ne reste.
- Avec CF-E1a v7, R3 b, R3 c et R3 d valent aussi pour un compte limité : CF-E1b n'ouvre aucun rapprochement ni
  création sans choix (`e1d7g` : P6, Q7, E6, F7, M6, U7, EU7, X7 verts).
- Ses essais à deux postes ont été rejoués après l'intégration de `fuites-preparation-divergences` (`f12c67eb` ;
  `access/service.ts`, dont `projectOfEntity`, l. 293) et de `realign-magasin-sauvegardes` (`90850a5c` ; `realign.ts`,
  `station.ts`) : verts à `a0d77cd4` (annexe K8). Rejeu obligatoire après `fuites-historique-listes`
  (`access/service.ts`, en cours) et `realign-copie-chaque-cycle` (`sync/service.ts`, en cours). Aucune attente ne
  porte sur `files/backup/auto/` ni `files/.contents`.
- **Limite écrite** : les lignes d'historique (Journal) des connexions écrites sur ce poste se perdent au réalignement
  (2 → 0) ; la trace `connector_syncs` reste et l'écran de la connexion la montre. Cas général des méthodes non
  captées : point ouvert de K (§5).
- **Variante écartée, avec preuve** (v3, G4) : `stationEventKinds: ['connector', 'connector_sync']`. Elle revient sur le
  choix de M pour MC88-M-3 (`service.ts:760`, `M-fournisseurs.md:3894-3897`, constat fermé
  `revues/2026-10-14-reprise-zone-3-mc90.md:26`) ; elle casse `connectors-station.test.ts:81` et
  `connectors-portees.test.ts:57` ; `realign.ts:431-435` reporte **tout** l'historique propre au poste, sans filtre de
  projet (2 lignes de Beta gardées sur B).

**CF8, si D-CF-6 = B** : écritures répliquées.

1. Méthode captée `connectors.commitWrites { projectId, typeKey, writes[] }` : créations avec identifiants imposés,
   mises à jour et transitions avec révision attendue. Elle ne lit aucune table propre au poste au rejeu, sur le modèle
   de `recordingShares.publishProposals` (`recordings/shares.ts:860-930`).
2. Précision d'accès `project(projectId)`, nature écriture.
3. Contrôles au point : services du noyau, sous le compte auteur, dans une opération de service `connector` : décision
   d'accès objet par objet (D3-3), workflow et transitions, révision attendue. Un refus refuse toute l'opération et
   nomme la ligne.
4. Provenance fixée par la méthode (`connector`), jamais lue des paramètres. Limite écrite : un client modifié peut se
   dire connecteur ; le compte auteur, lui, vient du jeton.
5. Références : une création répliquée reçoit sa référence du point. La référence locale provisoire n'est jamais
   écrite dans le fichier avant l'accord du point [O, moment A de CF8] — sinon X (§1.5) se reproduit dans le fichier.
   **Même avec des références données par le point, un poste qui n'a pas encore reçu l'objet voit une référence
   inconnue** (U7) : R3 d la laisse « à revoir » ; après réception, R3 b la propose au rattachement. R3 b à R3 d et R4 à
   R6 restent en vigueur. Un `link` proposé par défaut pour une référence donnée par le point est un point ouvert de
   CF8 [O] (§5, point 13).
6. Messagerie (H3) : comptes (`mailCreate`, `mailArchive`) et propositions (`mailPropose`) passent par des méthodes
   captées, ou restent locaux avec le bandeau de `MailPanel.tsx`. Choix technique au moment A de CF8 [O].
7. Atomicité à l'origine [O] : écritures captées puis liens et trace propres au poste ; état intermédiaire tracé, table
   et migration à concevoir au moment A de CF8.
8. **Poste ancien** [V par lecture] : un poste resté à une version qui ne connaît pas la méthode reçoit l'opération, le
   rejeu échoue, elle est comptée « reçue(s) non appliquée(s) ici » (`sync/service.ts:2965` pour le compte, `:3009`
   pour le message, à `5b755ca9`) et `last_seq` avance : l'objet manque sur ce poste jusqu'à un réalignement. Choix technique au moment A de CF8 (K, COORD) [O] :
   - (i) méthode nouvelle et **capacité annoncée** par le poste (précédents `SYNC_CAP_LINK_END`, `SYNC_CAP_COPIES_ACK`,
     `SYNC_CAP_REALIGN_SIGNAL`, `src/core/sync/protocol.ts:347,364,376`) ;
   - (ii) écritures captées sous les méthodes du noyau déjà connues (`items.create`, `items.update`, transitions).
   Recommandation : (ii) si la capture imbriquée le permet sans perte de provenance ; sinon (i).
9. Essais : annexes A, C, H1, I (Z, C) et J (P, Q, PP6) inversées (objet au point et sur B, même référence partout,
   modification acceptée, objet présent après réalignement) ; **U7 inversée** : B crée « Ligne de Bob » par
   `commitWrites`, référence donnée par le point, écrite dans le fichier après l'accord ; A, avant réception, n'écrit
   rien (ligne « à revoir ») ; après réception, la ligne est proposée au rattachement (ou reliée par défaut selon le
   point 13) ; B et le point inchangés, aucun doublon ; H3 inversée ; « point ancien » ; **« poste ancien »** ; e2e à
   deux postes.
10. CF8 retire les bandeaux de CF-E0 qu'elle rend faux (fichiers au §3.3). La synthèse des lignes signalées reste.
11. **Ordre** : CF8 touche `sync/**` dans l'option (i) ; elle vient après `realign-copie-chaque-cycle` (constat CS-1 :
    réalignement à chaque synchronisation d'un poste à copie ; `sync/service.ts`, en cours, `wf_63d42a67-728-1`).
    `sync-finance-portefeuille` (`5b755ca9`) et `realign-magasin-sauvegardes` (`90850a5c`) sont intégrés.

### 2.12 Descripteur apporté par une extension déclarative [P] (si D-CF-10 = B ou D)

- Nature de contribution nouvelle `connector-source`, dossier `connectors/`, fichier JSON au format
  `project-os/connector-descriptor` v1 (`KNOWN_FORMATS`, `manifest.ts:53-57`). Le nom `connector` reste refusé comme du
  code (`manifest.ts:69-72`).
- Installation par appel au module des connecteurs (`connectors.readDescriptor`, `connectors.importDescriptor`,
  `connectors.setDescriptorEnabled`), comme les autres contributions (`extensions/service.ts:740-770`).
- Rangement : table propre au poste `connector_descriptors` (id, version, JSON, empreinte, extension d'origine,
  activé), migration nouvelle ; `extension_contributions` reconstruite pour la nature nouvelle (précédent
  `extensions.0005`).
- **Catalogue et activation** :
  - `connectors.catalog` reste indépendant de tout espace ouvert (`index.ts:56`). Méthode nouvelle
    `connectors.installedDescriptors` (espace requis) pour les descripteurs installés, avec origine et signature.
    `ProvidersPage.tsx` affiche les deux listes quand un espace est ouvert.
  - L'activation d'un descripteur installé passe par `availableDescriptors(session)` (`descriptor-source.ts`, §2.4),
    que CF-X étend par `descriptors-store.ts`. La règle d'usage (`usable.ts`) et `service.ts` ne changent pas.
    `connectorActivatable` reste réservé au catalogue fourni.
- Sécurité : aucun code ; en-têtes interdits (§2.4) ; adresse saisie par la personne ; secret lié à l'origine ;
  écritures dans Project OS par le moteur, confirmées.
- État affiché : D-CF-11. Le libellé est calculé par `descriptors-store.ts` (M), **sans nouvel état** dans
  `PROVIDER_STATUSES` (§2.14).
- Désinstallation ou désactivation : la connexion est refusée à l'usage (§2.18), jamais supprimée.

### 2.13 Réseau d'entreprise (CF-R) [P], sans décision du propriétaire

- Constat [V] : `fetch` de Node, sans proxy ni magasin de certificats du système (`remote.ts:137`, `http.ts:18`).
- Proposition, choix technique de la coordination au moment A :
  - (a) port facultatif `httpFetch` dans `ModuleContext`, fourni par le processus principal avec `net.fetch`
    d'Electron ; repli sur `fetch` de Node hors Electron (point, essais) ;
  - (b) option `--use-system-ca` de Node pour TLS (IMAP, SMTP) [H : disponibilité dans le Node d'Electron 44].
- [H] `net.fetch` doit respecter `redirect: 'manual'` et l'interruption par signal : essai avant adoption.
- Essais : proxy local `CONNECT` et autorité privée sous Linux ; même essai sur le Windows hébergé.

### 2.14 Contrats partagés touchés

Additifs, sauf deux changements de sens écrits ci-dessous (valeurs retenues de CF-T ; barrière de version de CF0).
Aucune migration publiée n'est modifiée. Un seul responsable modifie un contrat à la fois ; les tranches qui touchent le
même contrat sont intégrées l'une après l'autre (§3.4).

| Contrat | Responsable (registre) | Changement | Tranche |
|---|---|---|---|
| `src/core/contracts/api/connectors.ts` | M (`REGISTRE…:194`) ; journal COORD (`CONTRACTS.md` §8) | **CF-E1a** : `CONNECTOR_ROW_DECISIONS += 'link'` (additif, l. 113) ; R3 d n'emploie que `keep` et `create`. **CF0** : `REMOTE_KINDS += 'rest','carddav','git'` et type exporté `RemoteKind` ; `remoteConfigSchema.source?` sous sa forme complète (§2.4) ; `spreadsheetConfigSchema.direction?: 'incoming'` (tableur seulement ; `calendar.direction` inchangé) ; `ConnectorAnalysis.source?`. Aucune méthode, aucun `oauth2`. Tous refusés à l'usage tant qu'une tranche ne les traite pas (§2.18). **CF-T** (B, B2, C) : `ConnectorSyncDetail.valuesWithheld?: true` ; avec lui, `project`, `file`, `result` de `ConnectorFieldChange` (l. 369-371) valent `''` et signifient « non conservé » ; B2 : `base` vaut `null` et signifie « non conservé » ; C : méthode de purge. **CF4** : `connectors.pages*`. **CF-X** : `connectors.installedDescriptors`, `readDescriptor`, `importDescriptor`, `setDescriptorEnabled`. **CF5** : `oauth2` pour `rest`, `connectors.oauth*`. **CF5b** : `auth?` de `connectors.mailCreate`. **CF8** : `connectors.commitWrites` | CF-E1a, CF0, CF-T, CF4, CF-X, CF5, CF5b, CF8 |
| `src/renderer/features/connectors/labels.ts` (`SYNC_DECISION_LABELS`) | M | **CF-E1a** : libellé de `link` (obligatoire, `Record` complet) | CF-E1a |
| `src/core/connectors/policy.ts` (correspondance avec la liste commune ; CH-39 résolu, `REGISTRE…:528`) | M | **CF-E1a** : une ligne `matched` de décision `link`, hors première synchronisation, compte dans `first_synchronisation` ; filet de R3 d (raison hors catégorie) ; raison « lignes signalées » au lieu de « Rien à synchroniser. » quand des lignes sont signalées ; aucune catégorie ni liste nouvelle. Essai d'équivalence de `CONNECTOR_SENSITIVE_ORDER` et de l'ancienne implémentation rejoué sans changement (vert) | CF-E1a |
| `ConnectorCatalogDescriptor` (`src/core/connectors/catalog.ts`) | M | **CF0** : `alsoFamilies?`, `descriptor?: { id, version }` ; entrées rangées par outil. **CF9** (si D-CF-1 = B) : `realServerTrial?: { date, by, server, note }` et son libellé | CF0, CF9 |
| Format `project-os/connector-descriptor` v1 (`descriptor.ts`) | M | interne jusqu'à CF-X ; figé à l'intégration de CF-X | CF1a, CF-X |
| Rapprochement et références (`planSheetSync`, `SheetPlan`, `settleReferences`, `settleCreations`, `writtenDuplicateKeys` ; internes à M) | M | **CF-E1a** : R1 à R6, dont R3 b et R3 d ; `SheetPlan.fixedKeys` ; R4 et R5 linéaires. **CF1a** : mode `'incoming'` généralisé sur R1, R2, R3 a | CF-E1a, CF1a |
| Migrations de `connectors` | M ; gel à l'intégration (règle 11, `docs/chantiers/README.md:59-61`, par l'intégrateur, COORD pendant la reprise) | **CF0** : barrière de version (§2.19, index sans effet sur les données) ; CF4 : `connector_page_*` ; CF-X : `connector_descriptors` ; CF5 : `auth_state` ; CF8 : état intermédiaire ; CF-T (C) : purge. Numéros à l'intégration. CF-E1a : aucune | CF0, CF4, CF-X, CF5, CF8, CF-T |
| `src/core/providers/status.ts` (`PROVIDER_STATUSES`) | M (`TECH.etats-integration`, `REGISTRE…:211`) ; lu par providers, hosting, sync | **non modifié** [P]. Ajouter un état casse le contrôle de types (`HostingPage.tsx:47`, G5), change `providers.ts:191`, `sync.ts:35,78`, `hosting.ts:114`, et `isActivatable` ne l'activerait pas (`status.ts:26-27`) | — |
| `resolveAccessTarget` (`src/backend/modules/types.ts:728`) | COORD (`TECH.capture-operations`, `REGISTRE…:244`), crochet de K-3 | employé, non modifié | CF-E1b |
| `sync.node`, `sync.status` (`contracts/api/sync.ts:38-66,118-145`) | K (COORD pendant la reprise) | lus, non modifiés ; CF-E0 lit les cinq états de `SyncNode.state` | CF-E0 |
| `ConnectorPolicyRun.analysis` (`contracts/api/connectors.ts:522-529`) | M | lu, non modifié : CF-E0 y lit les lignes signalées | CF-E0 |
| `src/core/contracts/api/extensions.ts`, `src/core/extensions/manifest.ts`, migrations des extensions | N (`REGISTRE…:189`) | nature `connector-source` ; `extension_contributions` reconstruite | CF-X |
| `src/core/providers/secret-binding.ts` | M (`TECH.transport-http`, `REGISTRE…:210`) | format v2 OAuth ; v1 lu comme avant | CF5 |
| `src/backend/modules/types.ts` (`ModuleContext`) | COORD (`REGISTRE…:244`) ; la tenue par `sync-fichiers-hors-portee` (`REGISTRE…:366`) n'a plus d'objet (chantier intégré par `778db792`) | port `httpFetch` (CF-R) ; port d'ouverture du navigateur (CF5) | CF-R, CF5 |
| `src/core/access/catalog.ts` | IDENTITE (`REGISTRE…:186,243`) | précisions des méthodes nouvelles ; `commitWrites` en `project()` | CF-T (C), CF4, CF-X, CF5, CF8 |
| Déclaration de réplication (`connectors/index.ts:33-37`) | M | tables nouvelles (CF4, CF-X) ; exclusion de `commitWrites` et des méthodes de messagerie captées (CF8). CF-E1b n'y touche pas | CF4, CF-X, CF8 |
| Capacités du protocole (`src/core/sync/protocol.ts`) | K (COORD pendant la reprise) | option (i) de CF8 : capacité nouvelle [O] | CF8 |
| `src/core/contracts/sensitive-operations.ts` (`TECH.operations-sensibles`, `REGISTRE…:245`) | COORD | **aucun** : la catégorie `first_synchronisation` et son libellé « premier rapprochement » existent | — |

### 2.15 Compatibilité avec les versions et points anciens

- **Version ancienne, même poste ou copie restaurée** [V, G3] : la version actuelle lit une connexion `rest`, `carddav`
  ou `git` comme du WebDAV et peut envoyer `PUT` si le corps se lit comme un tableur ; elle applique en deux sens une
  connexion de tableur « entrante ». Parade : barrière de version de CF0 (§2.19) ; toute version qui la connaît a la
  règle d'usage (§2.18). Essai « version ancienne » : un espace ouvert par la version de CF0 est refusé par la version
  précédente (`WORKSPACE_TOO_NEW`). Sans la barrière, la protection ne tient qu'au format du corps : limite à écrire.
- **Version ancienne face à un lien orphelin, un doublon, une ligne sans lien ou une référence inconnue** : une version
  sans CF-E1a v7 garde le rattachement par référence (H1, C, P, Q, E6), « la première ligne l'emporte » (S, D, Z) et
  la création avec réécriture d'une référence inconnue (U7, EU7, X7). CF-E1a n'a pas de migration. Avec l'ordre CF-E1a
  → CF0 (§3.4) et si la barrière est retenue, toute version qui connaît la barrière a CF-E1a : un espace ouvert par une
  version ≥ CF0 ne s'ouvre plus dans une version sans CF-E1a. Reste la fenêtre entre les deux versions, et le cas sans
  barrière : limite écrite. Une ligne laissée « à revoir » n'écrit rien : une version ancienne qui la relit la
  rapproche ou la crée, comme aujourd'hui.
- **Postes d'une équipe, ou espaces, à des versions différentes, sur un même fichier** (nouveau en v7) : la barrière ne
  joue pas entre deux postes (chacun ouvre sa propre copie). Un poste sans CF-E1a crée et réécrit en croix (U6) ; un
  poste à jour relie alors la ligne réécrite, par son lien, à un autre objet. Aucune parade dans CF-E1a. Limite écrite
  et note de version : « tous les postes et espaces qui relient un même fichier d'échange doivent avoir la version de
  CF-E1a ». Précédent : la limite de T6, « tous les postes d'une équipe à jour avant d'écrire des capacités »
  (commit `5b755ca9`).
- Décision `link` : voir §2.11, Compatibilité de `link`.
- CF4, CF-X, CF5, CF8 (migrations) : l'espace devient illisible par une version qui ne les connaît pas. À écrire dans les
  notes de version.
- **CF8, point ancien** : un point qui ne connaît pas `connectors.commitWrites` la refuse [H] ; essai.
- **CF8, poste ancien** : voir §2.11, CF8 point 8 ; essai obligatoire.

### 2.16 Sécurité [P]

- **Droits** : chaque méthode nouvelle a sa précision (IDENTITE). Publication et OAuth en administration.
- **Lecture qui consomme** [O] : `connectors.analyse` est une lecture (`access/catalog.ts:385`). Pour une source
  réseau, elle consomme le quota du jeton enregistré. Question à IDENTITE : garder « lecture » avec un libellé qui le
  dit, ou passer « écriture » comme `testRemote` (l. 394). Recommandation : garder et le dire.
- **Cible d'accès** : le crochet de CF-E1b ne rend que le projet de la ligne de connexion du poste ; un projet absent
  reste refusé.
- **Intégrité des objets d'autrui** (corrigé en v7) :
  - une ligne reliée est rapprochée de l'objet de son lien, par sa clé. Si un autre poste ou un autre espace a réécrit
    la référence de cette ligne, le lien désigne une ligne qui n'est plus la sienne, et ce poste ne peut pas le voir
    (U6). La protection est donc chez celui qui écrit : avec CF-E1a v7, hors première synchronisation, un poste ne
    réécrit jamais par défaut ni par politique une référence de forme Project OS qu'il ne connaît pas (R3 d) ;
  - une clé ambiguë (doublon, lien orphelin seul) n'est rapprochée de rien ;
  - hors première synchronisation, une ligne sans lien n'écrit dans aucun objet sans le choix explicite « Relier la
    ligne à cet objet », et jamais par politique (R3 b, R3 c) ;
  - le connecteur n'écrit jamais une référence déjà portée par une autre ligne, même après une annulation (R4 à R6).
  - Vérifié sur H1, Z, C (annexe I), P6, Q6, E6, F6 (annexe J), U7, EU7, X7, Q7, F7 (annexe K).
  - Restent, écrits comme limites : la première synchronisation d'un fichier déjà écrit ailleurs (règle de l'import),
    montrée, confirmée, jamais par politique (PP6, I7 ; §5, point 11) ; le choix explicite « Créer l'objet » d'une
    ligne R3 d, annoncé ; un poste ou un espace à une version sans CF-E1a (§2.15).
- **Données envoyées** : source entrante : la requête seulement. Publication : le texte, montré avant l'accord.
- **Données reçues** : non fiables ; JSON et textes bornés ; aucun HTML rendu ; adresses affichées comme texte.
  Conservées dans les objets, la base des liens (y compris liens orphelins et connexions retirées), la trace immuable
  (lignes ignorées comprises), les copies précédentes (connexions en deux sens) et les sauvegardes [V, §1.6]. Règle des
  sources nouvelles : D-CF-12.
- **Secrets** : coffre, liés à l'origine ; jamais dans une adresse ni un paramètre capté (`SECRET_PARAM`,
  `capture.ts:77`) ; masqués dans les messages ; jamais dans `remote.source`.
- **Réseau** : `GET` seulement pour une source REST (`PROPFIND` de lecture permis pour CardDAV) ; redirections jamais
  suivies ; suivant de même origine ; écoute OAuth sur `127.0.0.1`, usage unique, `Host` contrôlé. Genre ou sens non
  traité : aucune requête (§2.18).
- **Disponibilité** : l'analyse tourne dans le processus principal d'Electron (§1.2). CF-E1a v7 la borne : une seule
  simulation des écritures par analyse, calculs linéaires ; 5 000 lignes en moins de 2 s dans les sondes (annexe K4).
- **Licences** : aucune dépendance nouvelle avant LDAP.

### 2.17 Limites [P]

- « Testé sur serveur simulé » prouve la conformité au profil écrit d'après la documentation (`checkedAgainst`), pas au
  service réel.
- Aucune synchronisation planifiée.
- Pièces jointes, commentaires et historique des tickets non repris.
- Récurrences d'agenda lues à la première occurrence.
- Une source réseau ne peut pas être relue dans la transaction (§2.3).
- L'historique (Journal) des connexions d'un poste se perd au réalignement (§2.11).
- Avant CF8 : en équipe, référence différente selon le poste et lignes orphelines « à revoir » après réalignement.
- Avec CF-E1a v7 : une ligne en double, une ligne orpheline, une création refusée (R5), une ligne rapprochée par sa
  référence (R3 b) ou une ligne à référence de forme Project OS inconnue ici (R3 d) restent en erreur ou « à revoir »
  jusqu'à un choix de la personne ou une correction du fichier. Le motif nomme la ligne à corriger ou à décider : pour
  R5, la ligne qui porte la référence ; pour R4, la ligne d'origine d'une cascade. Le contrôle final R6 ne nomme que la
  référence ; il ne sert que de filet (simulation sautée).
- R5 compare aux clés actuelles du fichier : une création dont la référence prévue est celle d'une ligne que la même
  application réécrit attend l'analyse suivante.
- R3 d : un outil tiers dont les identifiants ont la forme préfixe-n d'un type de la méthode (par exemple « A-12 »)
  demande un choix par ligne nouvelle, hors première synchronisation. Contournement : vider ces références ou passer
  par l'import.
- « Créer l'objet » sur une ligne R3 d réécrit la cellule ; le poste ou l'espace qui l'avait écrite relie ensuite la
  ligne à un autre de ses objets. Le message le dit.
- Première synchronisation d'un fichier déjà écrit depuis un autre poste ou un autre espace : rapprochement par
  référence, puis par titre, et création d'une référence inconnue, appliqués à la confirmation (PP6, I7). Une ligne
  rapprochée a `allowed: []` (`spreadsheet.ts:669`) : la personne ne peut pas écarter un seul rapprochement faux ; elle
  renonce à toute la synchronisation, ou corrige le fichier (§5, point 11).
- Postes ou espaces à des versions différentes sur un même fichier (§2.15).

### 2.18 Règle d'usage des connexions (CF0, complétée en CF1a) [P, prototype vérifié]

- Fonction unique `usageProblem(kind, remote, config, ctx)` dans `src/backend/modules/connectors/usable.ts` (M).
- **Entrée de catalogue d'une connexion** : fichier local → `file-spreadsheet` ou `file-calendar` ; réseau →
  `remote.kind` (`webdav`, `caldav`, `carddav`, `git`) ; `rest` → l'entrée qui porte le descripteur
  `remote.source.descriptor` (par `availableDescriptors`, dès CF1a ; en CF0 : aucune).
- **Refus, dans l'ordre** :
  1. genre réseau non traité par la version (CF0 : tout sauf `webdav` et `caldav` ; CF1a : plus `rest`) ;
  2. **équivalence du sens du tableur** : `remote.kind` ∈ {`rest`, `carddav`, `git`} ⇔ (`kind = 'spreadsheet'` et
     `spreadsheet.direction = 'incoming'`). Refus : une source sans ce sens ; `spreadsheet.direction = 'incoming'` sur
     une connexion de tableur locale, WebDAV ou CalDAV. En CF0, `spreadsheet.direction` est toujours refusé.
     `calendar.direction` (agenda) est hors de cette règle : l'agenda ICS entrant local reste permis
     (`contracts/api/connectors.ts:102` ; gardes `INCOMING_MANUAL`, `service.ts:288,431,525`) ;
  3. source entrante : tout `master` vaut `file` (« la source ») ; sinon refus ;
  4. `remote.source` présent ⇔ `remote.kind = 'rest'` ;
  5. entrée absente ou non activable (`designed`) ;
  6. (CF1a) descripteur absent, version différente, valeur de `params` ou `filters` manquante, inconnue ou hors motif.
- **Contrôlée à** : `create` (remplace le contrôle de `service.ts:722`), `update` (même pour un simple libellé),
  `testRemote`, `setPolicy`, `analyseAny` et `analyseFull` (donc `analyse`, `apply`, `run`), `applyAny`, `run`.
  Toujours avant toute lecture réseau et toute écriture.
- **`create` et `update` jugent les valeurs nouvelles**, après fusion avec la connexion rangée. Une modification qui
  corrige une forme rangée invalide est acceptée ; une modification qui la laisse invalide, même pour un libellé, est
  refusée (H4, S4 et S5). Une modification qui remet la version du descripteur à jour est donc possible, sans retirer la
  connexion ni perdre ses liens.
- **Messages** : `create` rend le motif précis, pas le message générique « pas encore testé » du prototype (H4, S3).
  Exemples : « Le connecteur « rest » n'est pas encore testé : il ne peut pas être utilisé. » ; « Une source « rest »
  est toujours entrante : connexion inutilisable. Rien n'est lu ni écrit. » ; « Source entrante : la source est maître
  de tous les champs. Rien n'est lu ni écrit. »
- **Reste permis** : `list`, `get`, `syncs`, `getSync`, `archive`, `setSecret`, `clearSecret`, `catalog` (lire et
  retirer une connexion inutilisable).
- **Prototype** [V, H4, v4] (`garde4-service.diff`, `garde4-contract.diff`) : il ne lit que `spreadsheet.direction` :
  - règle de CF0 : création, test, analyse, application, exécution, modification refusées ; 0 requête ;
  - CF1a simulée (`rest` traité, entrée d'essai activable) avec la règle de la v3 (« sens permis, non exigé ») :
    connexion `rest` rangée sans `direction`, maîtres « fichier » → `PROPFIND`, `GET`, `GET`, `PUT`, corps distant
    réécrit (« A-1;Objet local ») ;
  - même cas avec la règle v4 : refus partout, 0 requête, corps intact ; maître « Project OS » sur une source
    entrante : refusé ; création sans sens : refusée ; création entrante : acceptée ;
  - 18 fichiers, 299 essais existants verts ; contrôle de types vert.
- Effet de bord bienvenu : une entrée ramenée à `designed` arrête aussi les connexions existantes (§1.10, point 8).

### 2.19 Barrière de version (CF0) [P, choix technique de la coordination]

- Constat [V] : §2.15. Chemins réels : retour à une version ancienne sur le même poste ; restauration d'une sauvegarde
  (base copiée entière, `archive.ts:291`) sur un poste resté ancien.
- Proposition : CF0 ajoute une migration des connecteurs (index sans effet sur les données, par exemple sur
  `connector_connections(transport)`). Une version qui ne la connaît pas refuse l'espace (`WORKSPACE_TOO_NEW`,
  `src/backend/db/migrations.ts:1-5,35-44`) et la restauration (`archive.ts:674-679`, « migrations inconnues »). Ce
  second contrôle s'applique toujours : `known` est obligatoire (`VerifyOptions.known`, `archive.ts:432`) et le module
  des sauvegardes le fournit à chaque inspection et restauration (`backup/index.ts:31,343,352`).
- Effet de l'ordre CF-E1a → CF0 : la barrière couvre aussi CF-E1a (§2.15).
- Coût : un espace ouvert par une version ≥ CF0 ne s'ouvre plus dans une version < CF0. C'est l'effet de toute
  migration nouvelle.
- Alternative : pas de barrière ; limite écrite (« protection par le format du corps seulement »). Non recommandée.
- Choix de la coordination au moment A de CF0 [O] ; ce n'est pas une décision métier.

---

## 3. Tranches

**Deux niveaux de fin.** Une tranche est **terminée** quand : son critère ci-dessous est atteint ; ses essais
nouveaux et existants passent sur l'application assemblée ; `npm run verify` est vert ; le parcours visible, s'il y en
a un, est essayé dans l'application assemblée. Le statut d'**UC-39** ne change pas pour autant : « vérifié » suit
`DELIVERY_PLAN.md:5`, la recette Windows, et la réponse à D-CF-1. Une tranche de moteur sans entrée activable est
« intégrée », jamais présentée comme une fonction livrée.

**Règle d'intégration** : aucune tranche ne s'intègre si elle rouvre un défaut. Les gardes sont écrites par tranche
(colonne « Ne s'intègre pas sans »). Une tranche qui corrige un défaut porte un essai rouge à la tête et rouge avec le
prototype précédent quand celui-ci a été réfuté (U7, EU7, X7, Q7, F7, R5n7, R4n avec CF-E1a v6 ; P6, Q6, E6, F6 avec la
v5 ; Z, C avec la v4 ; Z « collab » pour CF-E1b).

### 3.1 Vue d'ensemble

| Tranche | Contenu | Dépend de (tranches) | Ne s'intègre pas sans | Décisions | Taille |
|---|---|---|---|---|---|
| CF-E1a | Rapprochement sûr et références uniques : R1 à R6, dont R3 b, R3 c et R3 d ; R4 et R5 bornés ; raisons de la politique (moteur, service, politique, décision `link`, libellé) | — | ses essais rouges puis verts (U7, EU7, X7, Q7, F7, R5n7, P6, Q6, E6, F6, H1, Z, C, S, D, U-*, I1 à I8, Pol7, R4n, R5n) | aucune | 1,0–1,4 |
| CF-E0 | Affichage factuel : bandeau (`sync.node` et `sync.status`, cinq états, phrase du tableur), lignes signalées (deux messages), trois emplacements, témoin, e2e, écart, réserve UC-39 | — | — | aucune | 0,6–0,9 |
| CF-E1b | Cible d'accès des connexions (`resolveAccessTarget`) | CF-E1a, CF-E0 (témoin) | CF-E1a | aucune | 0,2–0,4 |
| CF0 | Contrats additifs (forme complète de `source`), règle d'usage, barrière, catalogue rangé par outil, emplacements d'écran | CF-E1a (`service.ts`, `contracts/api/connectors.ts`, ordre de fichier) | règle d'usage dans la même tranche | aucune (barrière : choix de coordination) | 0,8–1,2 |
| CF1a | Moteur des sources entrantes, équivalence du sens, empreinte, pagination, quotas, budget, versions | CF0, CF-E1a | équivalence dans la même tranche | aucune | 2,7–3,7 |
| CF-R | Proxy et certificats du système | CF1a | — | aucune | 0,8–1,5 |
| CF-T | Conservation des valeurs reçues | CF1a | — | D-CF-12 = B, B2 ou C | 0,4–1 (B) ; 0,6–1,3 (B2, C) |
| CF1b | Premier descripteur de forge, e2e paramétré | CF1a ; CF-T si D-CF-12 ≠ A | CF-T si D-CF-12 ≠ A | D-CF-3, D-CF-12 | 0,6–0,9 |
| CF2 | Descripteurs suivants (un sous-lot par outil) | CF1b | — | D-CF-3 | 0,3–0,6 chacun |
| CF3 | CardDAV entrant | CF1a ; CF-T si D-CF-12 ≠ A | CF-T si D-CF-12 ≠ A | D-CF-7, D-CF-12 | 0,8–1,2 |
| CF4 | Publication vers un wiki | CF0 ; jamais en même temps que CF-E1b sur `index.ts` | — | D-CF-2, D-CF-5, D-CF-8 | 2,2–3,2 |
| CF-X | Descripteur apporté par une extension déclarative | CF1a | — | D-CF-10 (B ou D), D-CF-11 | 1,6–2,6 |
| CF5 | OAuth natif, écran, port navigateur (COORD), migration `auth_state` | CF1a, CF-R (`types.ts`, `main.ts`) | — | D-CF-4 ≠ C | 2,5–3,5 + 0,5 |
| CF5b | XOAUTH2 messagerie | CF5, CF-E0 (`MailPanel.tsx`) | — | D-CF-4 ≠ C | 0,6–1,1 |
| CF6 | Microsoft 365 et Google | CF5 ; CF-T si D-CF-12 ≠ A | CF-T si D-CF-12 ≠ A | D-CF-4 = A ou B, D-CF-12 | 1–2 par fournisseur |
| CF7 | Git en lecture des références | CF1a ; CF-T si D-CF-12 ≠ A | CF-T si D-CF-12 ≠ A | D-CF-3, D-CF-12 | 0,7–1 |
| CF8 | Écritures répliquées (tableur, agenda, messagerie), références, poste ancien | CF1a, CF-E1b ; chantier `realign-copie-chaque-cycle` (CS-1) intégré (`sync/service.ts`) | — | D-CF-6 = B | 3,0–4,7 |
| CF9 | Essais sur services réels | tranches du périmètre | — | D-CF-1 (B ou C), D-CF-9 | 1–2 (B) + temps du propriétaire |

Unité : le lot CalDAV de la mission 4 (b) de M (`caldav.ts` 272 lignes, serveur simulé 172, essais 293, e2e partiel).

**CF-E1b et CF4** : aucune dépendance de fonction. Les deux touchent `connectors/index.ts` ; elles ne le modifient pas
en même temps. CF-E1b, sans décision, est attendue la première ; si CF4 arrive avant, CF-E1b se rebase sur elle.
CF-E1b n'est donc pas un préalable de CF4, ni du minimum des six familles.

### 3.2 Détail des tranches sans décision

**CF-E1a — Rapprochement sûr et références uniques** (M ; K relit ; COORD pour le journal et le guide)

- Fichiers :
  - `src/core/connectors/spreadsheet.ts` : R1 à R4 dans `planSheetSync` ; R3 b (`refMatchRow`) ; **R3 d
    (`foreignRefRow`, préfixes des types de la méthode)** ; messages vrais (l. 386, 616-618, 678) et avertissement de
    première synchronisation (R3 f) ; `settleReferences` (R4, linéaire, ligne d'origine) ; **`settleCreations` et
    `explainCreationClashes` (R5)** ;
    `SheetPlan.fixedKeys` ; `writtenDuplicateKeys` (R6) ; commentaire d'en-tête (l. 16-18) mis à jour ;
  - `src/backend/modules/connectors/service.ts` : **R5 borné dans l'analyse** (l. 1017-1026 : une simulation, puis
    `settleCreations`, `settleReferences`, puis `explainCreationClashes`) ; `refusals` (l. 1489-1516) rend aussi la référence de chaque création
    réussie ; R6 dans `applyCore` après `applySheet` (l. 1285) ; « rien à synchroniser » (l. 1089-1095) ;
  - `src/core/connectors/policy.ts` : R3 c (l. 33-34), filet de R3 d et raison des lignes signalées (l. 63-67) ;
  - `src/core/contracts/api/connectors.ts` : `link` (l. 113) ;
  - `src/renderer/features/connectors/labels.ts` : libellé de `link` ;
  - `tests/unit/connectors-lien-orphelin.test.ts` (nouveau, `planSheetSync` seul) : U-Z1, U-Z2, U-D, U-R, U-W, U-H1,
    U-L (constat), I1, I2, I3, W-annulé, **I4 à I8, R4n** (chaîne de 5 000 lignes, plan en moins de 3 s, ligne
    d'origine nommée), **R5n** (`settleCreations` sur 5 000 lignes, moins de 1 s, ligne qui bloque nommée) ; agenda
    entrant (lien orphelin, message propre) ; `writtenDuplicateKeys` : doublon ajouté par une création compté, doublon
    déjà présent et non touché non compté, ligne retirée non comptée ;
  - `tests/unit/connectors-policy.test.ts` (existant, étendu) : Pol (rapprochement choisi sensible ; « à revoir » non
    sensible) et **Pol7** (filet de R3 d ; lignes signalées nommées ; « Rien à synchroniser. » sans ligne signalée) ;
    l'essai d'équivalence de `CONNECTOR_SENSITIVE_ORDER` (l. 118-119) et de l'ancienne implémentation est rejoué sans
    changement ;
  - `tests/integration/connectors-lien-orphelin.test.ts` (nouveau ; point réel, deux postes) : H1 ; Z avec sortie Z5 ;
    C ; R6 sans collision ; sortie Y4 (rôle « espace ») ; P6, **Q7**, M6, **U7** ; PP6 (témoin) ;
  - `tests/integration/connectors-references-uniques.test.ts` (nouveau ; un poste ou deux espaces) : S, D
    (individuel) ; E6, **EU7, X7, X7-un-espace** ; **F7** (équipe, un poste, refus partiel, sans et avec choix) ;
    **R5n7** (5 000 lignes, chaîne décalée, dernière refusée ; sans choix et avec 4 999 créations choisies ; analyse
    en moins de 30 s, deux motifs attendus) ;
  - `tests/e2e/connectors-rapprochement.spec.ts` (nouveau) : application assemblée ; ligne sans lien rapprochée par sa
    référence : « Ne rien faire (signalé à nouveau) » par défaut, rien d'écrit ; « Relier la ligne à cet objet »
    choisi : application, puis ligne reliée ; **ligne à référence de forme Project OS inconnue : « Ne rien faire » par
    défaut, rien d'écrit ; « Créer l'objet dans Project OS » choisi : création, avertissement visible** ;
  - COORD : `docs/CONTRACTS.md` §8 (journal : `link`, additif) ; `docs/guide/12-connecteurs-assistants.md` (deux
    phrases : « Relier la ligne à cet objet » ; référence inconnue écrite ailleurs).
- Essais capables d'échouer [V, annexes I, J et K] :
  - à la tête (`5b755ca9` et `a0d77cd4`, arbres `tete`) : U7 (`applied: true`, objet de Bob réécrit sur B), EU7 (« Objet de Camille »
    retitré), X7 (six objets), Q7, P6, E6, F7, R5n7 (doublon écrit) ; unitaires I4, I5, I7, I8, Pol7, R4n, R5n : rouges ;
    les essais des v5 et v6 (H1 « espace », C, S, D, U-Z1, U-Z2, U-D, U-R, U-H1, I1, I2, Pol, W-annulé, M6, F6) : rouges
    à `c502f493`, même code des connecteurs ;
  - avec CF-E1a v6 (`e1a6`) : U7, EU7, X7, Q7 (« Rien à synchroniser. »), F7 (sans choix, ligne 3 à créer par défaut,
    puis refusée par la simulation), I4, I5, I7,
    I8, Pol7, R4n (6,1 s, aucune ligne d'origine), R5n (fonction absente), R5n7 (17,5 s pour 400 lignes, toutes en
    erreur) : rouges ;
  - avec la v5 (`e1da`) : P6, Q6, E6, F6, I1, I2, Pol, W-annulé, M6 : rouges ; avec la v4 (`e1c`) : Z « espace », C, S,
    D, U-Z1, U-Z2, U-D, U-R : rouges ;
  - avec CF-E1a v7 (`e1a7g`) : tous verts. Témoins verts partout : I3, I6, PP6.
  - Attentes écrites : objet d'autrui inchangé (titre et historique) dans P6, Q7, E6, U7, EU7, H1, Z, C ; X7 : au plus
    deux objets ; lignes P6, Q7, E6 en `signal`, `allowed: ['keep', 'link']`, sans « Première synchronisation » ;
    lignes U7, EU7, X7 en `signal`, `allowed: ['keep', 'create']` ; Q7 et U7 : `run` n'écrit rien et sa raison nomme les
    lignes ; M6 : ligne reliée après `link`, puis `linked/unchanged` ; F7 : trois applications acceptées, motif qui
    nomme la ligne 3, fichier sans doublon ; après **chaque** application, aucune clé portée par deux lignes du fichier
    si elle ne l'était pas avant ; Z5 et Y4 ; U-W : deux réécritures permises ; R4n, R5n, R5n7 : durées bornées et
    ligne nommée.
- Essais existants rejoués : `tests/unit/connectors*.test.ts`, `tests/integration/connectors*.test.ts` (dont
  `connectors-calendar-import.test.ts` et `connectors.test.ts`, qui couvre les identifiants d'un autre outil « T-1 »,
  « T-2 », « T-7 », « T-9 »), `tests/unit/providers*.test.ts`, `tests/integration/providers*.test.ts`,
  `tests/unit/access*.test.ts`, `tests/integration/access*.test.ts`, `documents-access.test.ts`,
  `sync-retrait-declencheurs.test.ts`, `sync-etat-reduit-fichiers-objets.test.ts`, `tests/unit-web/` (prototype à
  `5b755ca9` : 98 fichiers, 745 essais verts) ; e2e `connectors.spec.ts`.
- Terminé : essais rouges puis verts ; aucune écriture pour une clé ambiguë ; aucun objet réécrit par un rapprochement
  par référence sans le choix `link` ; **aucune création par défaut ni par politique d'une référence de forme Project
  OS inconnue ici, hors première synchronisation** ; aucun rapprochement ni création de ce genre appliqué par
  politique ; aucune application bloquée sans ligne nommée (F7) ; aucun doublon écrit ; **analyse de 5 000 lignes
  bornée (R5n7) ; une seule simulation des écritures par analyse** ; Z5 et Y4 vérifiés ; e2e
  `connectors-rapprochement.spec.ts` vert dans l'application assemblée ; journal des contrats et guide écrits par
  COORD ; verify vert.
- Dépendances : aucune. **Peut s'intégrer seule** [V, arbre `e1a7g` = tête plus CF-E1a seule] : elle retient des
  écritures et contrôle l'état final du fichier ; les seules capacités nouvelles, `link` et le choix `create` d'une
  ligne R3 d, redonnent le comportement actuel, sur choix, jamais par politique. Elle corrige aussi des défauts du mode
  individuel (S, D, R, E6, EU7, X7) : elle vient en premier.

**CF-E0 — Affichage factuel : bandeau d'équipe et lignes signalées** (M ; COORD pour les documents)

- Fichiers : `src/renderer/features/connectors/team-notice.ts` (nouveau, fonction pure) ; `TeamNotice.tsx` (nouveau ;
  lit `sync.node` et `callIfAllowed('sync.status')` ; reçoit le genre de la connexion pour la phrase du tableur) ;
  **`src/renderer/features/connectors/pending-rows.ts` (nouveau, fonction pure)** ; `SyncPanel.tsx` (bandeau ; message
  de la l. 159) ; `ConnectionAccess.tsx` (bandeau ; compte rendu de la politique, l. 160-171) ; `MailPanel.tsx` ;
  `tests/unit-web/connectors-equipe-bandeau.test.ts` (nouveau) ; **`tests/unit-web/connectors-lignes-signalees.test.ts`
  (nouveau)** ; `tests/e2e/connectors-equipe-bandeau.spec.ts` (nouveau) ; **`tests/e2e/connectors-lignes-signalees.spec.ts`
  (nouveau)** ; `tests/integration/connectors-equipe-constat.test.ts` (nouveau, témoin de l'état actuel : E1 à E3, X,
  R1 à R4, messagerie M1 à M3 ; R4 inversé plus tard par CF-E1b, le reste par CF8). COORD :
  `docs/coordination/ECARTS.md`, ligne UC-39 de `docs/STATUS.md`.
- Imports vérifiés : `callIfAllowed` (`permissions.ts:41`) ; `sync.status` côté interface (`SyncPage.tsx:38`) ;
  `sync.node` sans paramètre (`contracts/api/sync.ts:313`) ; états de `SyncNode` (`contracts/api/sync.ts:119-125`) ;
  `ConnectorPolicyRun.analysis` (`contracts/api/connectors.ts:527`).
- Essais existants : e2e `connectors.spec.ts` (individuel, bandeau absent) et `connectors-mail.spec.ts` rejoués.
- Essais capables d'échouer : `connectors-lignes-signalees.test.ts` et `connectors-lignes-signalees.spec.ts` sont
  rouges avec les textes actuels (« Rien à synchroniser : Project OS et le fichier sont à jour. » affiché avec une
  ligne disparue ; compte rendu de la politique sans la ligne) ; l'e2e du bandeau est rouge avec un branchement sur
  `sync.status` seul.
- Terminé : fonction du bandeau verte sur ses treize cas ; phrase du tableur présente pour un tableur, absente pour un
  agenda et la messagerie ; e2e vert avec le rôle « groupes » dans les trois emplacements ; bandeau absent en
  individuel ; lignes signalées citées dans les deux messages ; témoin vert ; écart ouvert ; réserve écrite ; verify
  vert.
- Dépendances : aucune. Fichiers disjoints de CF-E1a (CF-E1a ne touche ni `SyncPanel.tsx` ni `ConnectionAccess.tsx` :
  le libellé de `link` est dans `labels.ts`, les raisons de la politique dans `policy.ts`). Ses textes sont vrais avant
  et après CF-E1a et CF-E1b.

**CF-E1b — Accès du compte à sa connexion après réalignement** (M ; K relit)

- Fichiers : `src/backend/modules/connectors/access.ts` (nouveau, crochet ; prototype `e1-connectors-access.ts`) ;
  `src/backend/modules/connectors/index.ts` (import et une ligne `resolveAccessTarget`) ;
  `tests/integration/connectors-acces-realignement.test.ts` (nouveau : annexe C étendue, Alpha et Beta ; H1 et Z avec
  le rôle « collab » ; P6, Q7 et U7 avec le rôle « collab ») ; `tests/integration/connectors-equipe-constat.test.ts`
  (R4 inversé).
- Essai capable d'échouer [V] : Z au rôle « collab » est **rouge avec le prototype de la v4** (`e1c` : écrasement,
  historique « updated » × 2 par Bob) et vert avec CF-E1a v5, v6 et v7 (`e1d`, `e1d6`, `e1d7g`). H1 au rôle « collab »
  est rouge sans CF-E1a (arbre `e1b` de la v4) et vert avec elle.
- Essais existants rejoués sans changement : `connectors-station.test.ts`, `connectors-portees.test.ts`,
  `tests/integration/access*.test.ts`, `documents-access.test.ts`, `tests/unit/access*.test.ts`.
- Terminé : compte limité au projet : analyse permise après réalignement ; ligne orpheline « à revoir » ; **objet de
  Camille intact dans H1, Z, P6, Q7 et U7** (titre et historique) ; aucune recréation ; projet perdu : connexion, liens,
  trace, copies et historique absents ; historique commun inchangé (témoin MC88-M-3 vert) ; verify vert.
- Dépendances : CF-E1a intégrée (garde) ; CF-E0 (témoin). Essais rejoués à `a0d77cd4`, après l'intégration de
  `fuites-preparation-divergences` et de `realign-magasin-sauvegardes` ; à rejouer après `fuites-historique-listes` et
  `realign-copie-chaque-cycle` (§2.11).

**CF0 — Contrats additifs, règle d'usage et pré-câblage** (M ; journal COORD)

- Fichiers :
  - `src/core/contracts/api/connectors.ts` (formes du §2.14, CF0 seulement ; `RemoteKind` ; `source` complet ;
    `spreadsheet.direction`) ;
  - `src/backend/modules/connectors/usable.ts` (nouveau, §2.18, règles 1 à 5 ; la règle 2 refuse tout
    `spreadsheet.direction` et ignore `calendar.direction`) et `src/backend/modules/connectors/service.ts` (8 points
    d'appel ; `create` et `update` jugent les valeurs nouvelles ; motif précis à la création ; prototype :
    `garde4-service.diff`) ;
  - `src/backend/modules/connectors/migrations.ts` (barrière de version, §2.19, si la coordination la retient) ;
  - `src/core/connectors/catalog.ts` et `src/core/connectors/catalog/<outil>.ts` (un fichier par outil : 5 existants
    et `carddav`, `ldap`, `microsoft-graph`, `google`, `jira`, `trello`, `gitlab`, `github`, `confluence`, `notion` ;
    ordre de `CONNECTOR_CATALOG` conservé ; les rangs combinés `github-gitlab` et `confluence-notion` restent affichés
    tels quels, chacun dans un des deux fichiers) ;
  - `src/renderer/features/connectors/ConnectionForm.tsx` (état `remoteKind` typé `RemoteKind`, l. 55 ; emplacement du
    sous-formulaire de source) ; `ConnectorsPage.tsx` (libellé du protocole, l. 160 ; emplacement de panneaux après
    `MailPanel`, l. 213) ; `src/renderer/features/connectors/sources/registry.ts`, `sources/RestSourceForm.tsx`,
    `sources/CarddavForm.tsx`, `sources/GitForm.tsx`, `panels/PagesPanel.tsx` (composants vides, sans effet : ce ne
    sont pas des protections) ;
  - `src/renderer/features/providers/connector-families.ts` (nouveau, fonction pure : famille et `alsoFamilies`) et
    `src/renderer/features/providers/ProvidersPage.tsx` (colonne « Famille », l. 319) ;
  - essais nouveaux : `tests/unit/connectors-contract.test.ts` (schémas, dont `source` : clé hors motif, plus de 20
    valeurs, clé en trop refusées) ; `tests/unit/providers-familles.test.ts` ;
    `tests/integration/connectors-usage-guard.test.ts` (sondes G1 à G3 et H4 inversées : création `rest`, `carddav`,
    `git` et « entrante » refusées ; connexion rangée dans la base, avec ou sans `spreadsheet.direction` :
    `testRemote`, `analyse`, `apply`, `run`, `setPolicy`, `update` refusés, 0 requête, fichier intact ; `update` qui
    corrige la forme accepté ; `archive` permis ; WebDAV, CalDAV et fichiers inchangés ; **agenda ICS entrant local
    (`calendar.direction = 'incoming'`) : création, analyse et application permises**) ; si barrière : ouverture et
    restauration refusées d'un espace qui porte une migration inconnue.
- Essais existants touchés : témoin « conçu » déplacé de `carddav` vers `ldap` dans
  `tests/integration/connectors-webdav.test.ts:97`, `connectors-caldav.test.ts:73`, `tests/e2e/providers.spec.ts:55` ;
  `tests/unit/migrations-frozen.test.ts` (gel de la barrière, par l'intégrateur). Rejoués sans changement :
  `connectors-policy.test.ts:80-86`, `providers-textes.test.ts:33-41`, `access.test.ts`,
  **`connectors-calendar-import.test.ts`** (règle 2), e2e `connectors.spec.ts`, `connectors-webdav.spec.ts`,
  `providers.spec.ts`.
- Imports vérifiés : sans `RemoteKind`, `ConnectionForm.tsx:55` ne passe pas le contrôle de types (G2) ; avec, 0 erreur
  (H5).
- Terminé : essais nouveaux verts ; verify vert ; page « Fournisseurs » identique pour les entrées actuelles, sauf la
  capacité « import (entrant) » de `file-calendar` ; journal des contrats écrit par COORD.
- Dépendances : après CF-E1a sur `service.ts` et `contracts/api/connectors.ts` (ordre de fichier). `index.ts` n'est pas
  touché (aucune méthode nouvelle).

**CF1a — Moteur des sources entrantes réseau** (M)

- Fichiers : `src/core/connectors/spreadsheet.ts` (mode `'incoming'` généralisé, sur R1, R2, R3 a de CF-E1a) ;
  `src/core/connectors/paging.ts`, `rate-limit.ts`, `descriptor.ts` (nouveaux) ;
  `src/backend/modules/connectors/service.ts` (aiguillage vers `sources/` ; voie entrante réseau ; relecture et
  empreinte canonique à l'application ; test par `GET` ; option de source de descripteurs) ;
  `src/backend/modules/connectors/usable.ts` (règle 1 avec `rest` ; **règles 2 et 3, équivalence du sens** ; règle 6) ;
  `descriptor-source.ts` (nouveau) ; `remote.ts` (export d'`exchange` avec `maxBytes` facultatif, racine `rest`) ;
  `sources/index.ts`, `sources/rest.ts` (nouveaux), `sources/carddav.ts`, `sources/git.ts` (nouveaux, refus « non
  testé », derrière la règle d'usage) ; `src/renderer/features/connectors/sources/RestSourceForm.tsx` (rempli, piloté
  par le descripteur) ; `tests/helpers/simulated/rest-server.ts`, `tests/helpers/simulated/rest-profiles/generique.ts` ;
  `tests/unit/connectors-paging.test.ts`, `connectors-rate-limit.test.ts`, `connectors-descriptor.test.ts` ;
  `tests/integration/connectors-rest.test.ts` ; `tests/integration/connectors-usage-guard.test.ts` (cas CF1a).
- Essais de la règle d'usage (descripteur d'essai injecté, entrée activable) :
  - **« connexion `rest` rangée dans la base sans `spreadsheet.direction`, entrée activable → refus partout, 0 requête
    `PUT`, `POST`, `PATCH`, `DELETE`, `PROPFIND` »** : rouge avec la règle de la v3 (H4 : `PUT` envoyé), vert avec la v4 ;
  - source entrante avec un maître « Project OS » : refus ; création sans sens : refus ; création entrante : acceptée ;
  - modification qui retire le sens : refus ; modification qui l'ajoute : acceptée (H4, S4, S5) ;
  - version du descripteur changée : refus à chaque usage ; `update` avec la version à jour : accepté, liens gardés,
    analyse ensuite permise.
- Essais du moteur (par le service) : trois pages assemblées par genre de pagination ; plus de 5 000 refusé ; budget de
  10 Mio dépassé refusé, tas borné ; 429 avec attente unique puis réussite ; attente trop longue : arrêt ; 403 et quota
  nul ; 401 ; suivant d'une autre origine refusé, aucune requête reçue par l'autre serveur ; hors du chemin de base
  refusé ; curseur répété ; injoignable ; délai ; coupure avant réponse (une reprise) ; coupure en page 2 ; méthodes
  reçues : `GET` seulement ; secret masqué ; première synchronisation sensible ; création confirmée ; changement distant
  reporté ; transition interdite en erreur de ligne ; ticket disparu signalé ; ticket fermé = changement de statut ;
  **pages dans un autre ordre et champ non relié changé entre analyse et application : accepté** ; colonne reliée
  changée : `CONFLICT` ; lien orphelin : ni rapproché ni recréé ; identifiant distant en double : aucune des lignes
  rapprochée (R2 a) ; entrée `designed` : refus à chaque usage.
- Essais existants rejoués : `connectors-calendar-import.test.ts`, `connectors.test.ts`, `connectors-webdav.test.ts`
  (`remote.ts` remanié), `connectors-caldav.test.ts`, `tests/unit/connectors.test.ts`, `connectors-guards.test.ts`,
  `connectors-lien-orphelin.test.ts`, `connectors-references-uniques.test.ts`.
- Terminé : intégré, essais verts sur l'assemblage ; aucune entrée activable (aucun changement visible).
- Dépendances : CF0 ; CF-E1a (`spreadsheet.ts`, R1 à R3). `index.ts` non touché.

**CF-R — Proxy et certificats du système** (COORD pour le port ; M pour les transports)

- Fichiers : `src/backend/modules/types.ts` (port facultatif) ; `src/backend/app/backend-app.ts` ; `src/main/main.ts` ;
  `src/backend/modules/connectors/remote.ts` ; `src/backend/modules/providers/http.ts` ;
  `tests/integration/transport-proxy.test.ts` (nouveau).
- Terminé : essai proxy et autorité privée vert sous Linux et sur le Windows hébergé ; repli Node vérifié pour le point
  et les essais.
- Dépendances : CF1a (`remote.ts`). Zone `src/main/**` de CH-78 (`REGISTRE…:536`, **actif**) à examiner au moment A,
  par la procédure de chevauchement. `providers/http.ts` n'est pas dans le périmètre de `fuites-message-fournisseur`
  (`protocols.ts`, `transcription.ts`, `providers/service.ts`) [V, arbre `wf_11fd408f-62e-2`].

### 3.3 Détail des tranches qui attendent une décision

**CF-T — Conservation des valeurs reçues** (D-CF-12 = B, B2 ou C) : `contracts/api/connectors.ts`
(`valuesWithheld?`) ; `service.ts` (écriture de la trace des sources réseau entrantes : champ, sens, issue, empreinte ;
lignes ignorées par identifiant distant ; B2 : base des liens en empreinte) ; `SyncHistory.tsx` (l. 78 : « valeur non
conservée ») ; B2 : écran de l'analyse (« dernier état : non conservé ») ; C : migration, méthode de purge, précision
d'accès, `index.ts`. Essais : annexe D inversée sur une source entrante ; B2 : base sans valeur en clair, comparaison à
trois points inchangée (changement distant, changement local signalé) ; coffre verrouillé → analyse refusée avec
`vaultLockedError` ; essais existants `connectors.test.ts` et `connectors-calendar-import.test.ts` inchangés (sources
hors du périmètre). Terminé : aucune valeur reçue en clair dans `connector_syncs.details` (et, en B2, dans
`connector_links.base`) d'une source entrante ; écran lisible. Ne tourne pas en même temps qu'une autre tranche sur
`service.ts`.

**CF1b — Premier descripteur** (D-CF-3, D-CF-12) : `src/core/connectors/descriptors/<forge>-issues.ts` ;
`catalog/<forge>.ts` (et l'autre moitié du rang combiné, `alsoFamilies: ['Gestion de projet']`) ; une ligne d'import
dans `catalog.ts` si la forge n'a pas de fichier créé en CF0 (Gitea/Forgejo) ;
`tests/helpers/simulated/rest-profiles/<forge>-issues.ts` ; `tests/integration/connectors-rest-<forge>.test.ts` ;
`tests/e2e/connectors-rest.spec.ts` (nouveau, paramétré par les entrées REST `simulated`). Terminé : entrée `simulated`
avec sa preuve ; e2e vert (création, secret, test, analyse, application, redémarrage, nouvelle analyse sans
changement) ; trace conforme à D-CF-12 ; FOURNISSEURS §4.1 et STATUS mis à jour par COORD.

**CF2 — Descripteurs suivants** (D-CF-3) : par outil, ses quatre fichiers, plus une ligne d'import dans `catalog.ts` si
l'outil n'a pas de fichier créé en CF0. Deux sous-lots sur le même fichier de catalogue (GitHub et GitLab) sont intégrés
l'un après l'autre.

**CF3 — CardDAV** (D-CF-7, D-CF-12) : `sources/carddav.ts` (rempli) ; `caldav.ts` (indicateur additif) ;
`catalog/carddav.ts` ; `sources/CarddavForm.tsx` (rempli) ; `tests/helpers/simulated/carddav-server.ts` ;
`tests/integration/connectors-carddav.test.ts` ; `tests/e2e/connectors-carddav.spec.ts`. Essais existants :
`connectors-caldav.test.ts` rejoué ; `providers-textes.test.ts:40` et `providers.spec.ts:61-66` gardés. Dépend de CF1a
(et de CF-T si D-CF-12 ≠ A) ; en parallèle de CF1b et CF2 (fichiers disjoints). Terminé : `carddav` `simulated`, e2e
vert.

**CF4 — Publication** (D-CF-2, D-CF-5, D-CF-8) : `contracts/api/connectors.ts` (`pages*`) ;
`src/core/access/catalog.ts` ; `src/core/connectors/pages.ts` ; `src/backend/modules/connectors/pages-service.ts`,
`<wiki>.ts` ; `migrations.ts` (ajout seul) ; `index.ts` (gestionnaires, tables, `hasProjectData`) ;
`catalog/<wiki>.ts`, plus une ligne d'import dans `catalog.ts` si le wiki n'a pas de fichier créé en CF0 (MediaWiki,
XWiki) ; `panels/PagesPanel.tsx` (rempli) ; `tests/helpers/simulated/wiki-server.ts` ;
`tests/integration/connectors-pages.test.ts` ; `tests/e2e/connectors-pages.spec.ts`. Essais existants touchés :
`connectors-portees.test.ts:46-58` ; `connectors-station.test.ts` (si tables propres au poste) ;
`migrations-frozen.test.ts`. Essais nouveaux : deux postes et copie restaurée (§2.9). Terminé : wiki `simulated`,
migration figée, e2e vert. `index.ts` : jamais en même temps que CF-E1b (§3.1).

**CF-X — Descripteur d'extension** (D-CF-10, D-CF-11) :

- N : `contracts/api/extensions.ts`, `manifest.ts`, `extensions/service.ts`, `extensions/migrations.ts`,
  `src/renderer/features/extensions/labels.ts`.
- M : `contracts/api/connectors.ts` (`installedDescriptors`, `*Descriptor`) ; `connectors/index.ts` (gestionnaires,
  table) ; `descriptors-store.ts` (nouveau : table, état affiché selon D-CF-11, activable) ; `descriptor-source.ts`
  (descripteurs installés ajoutés) ; `migrations.ts` ; `ProvidersPage.tsx` (liste des descripteurs installés, origine,
  signature, infobulle propre : l'infobulle actuelle de `simulated`, l. 21, ne vaut pas pour un profil de l'éditeur).
  `service.ts`, `usable.ts` et `catalog.ts` ne sont pas touchés.
- IDENTITE : `access/catalog.ts`.
- Essais : `tests/unit/extensions-connector-source.test.ts`, `tests/integration/extensions-connector-source.test.ts`
  (installer, lister, créer, analyser, désinstaller → refus à l'usage ; `connectors.catalog` sans espace ouvert
  inchangé), e2e. Existants : `tests/integration/extensions.test.ts`, `extensions-station.test.ts`,
  `connectors-portees.test.ts`, `migrations-frozen.test.ts`. Chevauchement à examiner : CH-86 (`REGISTRE…:544`, zone
  `src/core/extensions/**`, **actif**).
- Terminé : un descripteur apporté par une extension, sans nouvelle version de l'application, passe l'e2e ; format
  figé.

**CF5 — OAuth** (D-CF-4 ≠ C) : `src/core/providers/secret-binding.ts` (v2) ; `sources/rest.ts` et `oauth.ts` (nouveau,
boucle locale, PKCE) ; `service.ts` (lecture du secret et rafraîchissement, état `auth_state`) ; `migrations.ts`
(`auth_state`) ; `contracts/api/connectors.ts` (`oauth2`, `connectors.oauth*`) ; `index.ts` ; `access/catalog.ts` ;
`types.ts`, `backend-app.ts`, `src/main/main.ts` (port d'ouverture du navigateur, COORD, après CF-R) ;
`src/renderer/features/connectors/sources/OAuthConnect.tsx` (nouveau : adresse montrée avant, ou à copier) et
`RestSourceForm.tsx` (bouton). Essais : boucle locale, `state`, `Host`, expiration ; coffre verrouillé ; coffre en échec
après rotation puis redémarrage ; `invalid_grant` ; révocation ; Windows hébergé ; `migrations-frozen.test.ts`.
Terminé : connexion OAuth simulée de bout en bout, e2e vert.

**CF5b — XOAUTH2** (D-CF-4 ≠ C) : `mail-service.ts`, `mail-wire.ts` ; `contracts/api/connectors.ts` (`auth?` de
`mailCreate`) ; `MailPanel.tsx` (choix du mode, après le bandeau de CF-E0) ; `connectors-mail.test.ts` étendu ; e2e
`connectors-mail.spec.ts` rejoué.

**CF6 — Microsoft 365, Google** (D-CF-4 = A ou B, D-CF-12) : un descripteur et une entrée par fournisseur ; une ligne
d'import dans `catalog.ts` n'est pas nécessaire (fichiers créés en CF0) ; profils simulés ; essais.

**CF7 — Git** (D-CF-3, D-CF-12) : `sources/git.ts` (rempli), `sources/GitForm.tsx` (rempli), `catalog/git.ts` (nouveau ;
une ligne d'import dans `catalog.ts`), serveur simulé, essais. Ni contrat ni `ConnectionForm.tsx`.

**CF8 — Écritures répliquées** (D-CF-6 = B) : `contracts/api/connectors.ts` (`commitWrites`) ; `access/catalog.ts` ;
`service.ts` ; `mail-service.ts` (méthodes captées ou bandeau gardé, §2.11, CF8 point 6) ; `index.ts` ; `migrations.ts`
(état intermédiaire) ; selon l'option du §2.11, CF8 point 8 : `src/core/sync/protocol.ts` et `sync/**` (K/COORD, après
`realign-copie-chaque-cycle`) ; retrait des bandeaux rendus faux : `TeamNotice.tsx`,
`team-notice.ts`, `SyncPanel.tsx`, `ConnectionAccess.tsx`, `MailPanel.tsx`, `tests/unit-web/connectors-equipe-bandeau.test.ts`,
`tests/e2e/connectors-equipe-bandeau.spec.ts` (supprimés ou inversés ; la synthèse des lignes signalées reste) ;
`tests/integration/connectors-equipe-constat.test.ts` (inversé) ; `connectors-portees.test.ts:57` ; e2e deux postes ;
COORD : ligne de l'écart, réserve UC-39. Terminé : annexes A, C, H1, I (Z, C), J (P, Q, PP6), K (U7) et H3 inversées
sur l'assemblage ; essais « point ancien » et « poste ancien » verts ; bandeaux retirés.

**CF9** (D-CF-1, D-CF-9) : `docs/exploitation/RECETTE_CONNECTEURS.md` ; `scripts/qualification/connecteurs/**` ;
`catalog/<id>.ts` (état, preuve, `realServerTrial` si B) ; `catalog.ts` (libellé de `realServerTrial`) ;
`ProvidersPage.tsx` (infobulle) ; `tests/unit/connectors-policy.test.ts:84` (`not.toBe('verified')` devient
« `verified` exige une `RealAccountVerification` »).

### 3.4 Fichiers chauds et ordre exact

| Fichier | Tranches, dans l'ordre d'intégration |
|---|---|
| `src/core/connectors/spreadsheet.ts` | CF-E1a → CF1a |
| `src/core/connectors/policy.ts` | CF-E1a seulement |
| `contracts/api/connectors.ts` | **CF-E1a → CF0** → puis une à la fois, dans l'ordre d'arrivée des décisions : CF-T, CF4, CF-X, CF5 → CF5b, CF8 |
| `src/renderer/features/connectors/labels.ts` | CF-E1a ; ensuite seulement une tranche qui ajoute une décision |
| `connectors/service.ts` | **CF-E1a → CF0** → CF1a → puis une à la fois : CF-T, CF5, CF8 |
| `connectors/usable.ts` | CF0 → CF1a |
| `connectors/descriptor-source.ts` | CF1a → CF-X |
| `connectors/index.ts` | CF-E1b et CF4 jamais en même temps (CF-E1b attendue la première) → puis une à la fois : CF-T (C), CF-X, CF5, CF8 |
| `connectors/remote.ts` | CF1a → CF-R |
| `connectors/mail-service.ts` | CF5b → CF8 |
| `connectors/migrations.ts` | CF0 (barrière) → puis une à la fois : CF4, CF-X, CF5, CF8, CF-T (C) ; numéros à l'intégration |
| `access/catalog.ts` | une à la fois : CF-T (C), CF4, CF-X, CF5, CF8 |
| `src/backend/modules/types.ts` | CF-R → CF5 |
| `src/main/main.ts`, `src/backend/app/backend-app.ts` | CF-R → CF5 |
| `src/core/connectors/catalog.ts` | CF0 → puis une à la fois, seulement pour un outil sans fichier créé en CF0 : CF1b, CF2, CF4 (Gitea/Forgejo, MediaWiki, XWiki…), CF7 (`git`) → CF9 |
| `tests/unit/connectors-policy.test.ts` | CF-E1a → CF9 |
| `tests/integration/connectors-portees.test.ts` | une à la fois : CF4, CF-X, CF8 |
| `tests/integration/connectors-equipe-constat.test.ts` | CF-E0 → CF-E1b → CF8 |
| `tests/unit/connectors-lien-orphelin.test.ts`, `tests/integration/connectors-lien-orphelin.test.ts` | CF-E1a → (CF1a pour les cas de source ; CF8 si ses attentes changent) |
| `tests/integration/connectors-references-uniques.test.ts`, `tests/e2e/connectors-rapprochement.spec.ts` | CF-E1a seulement |
| `tests/integration/connectors-usage-guard.test.ts` | CF0 → CF1a |
| `SyncPanel.tsx`, `ConnectionAccess.tsx` | CF-E0 → CF8 |
| `MailPanel.tsx` | CF-E0 → CF5b → CF8 |
| `ConnectorsPage.tsx`, `ConnectionForm.tsx` | CF0 seulement |
| `ProvidersPage.tsx` | CF0 → CF-X → CF9 |
| `caldav.ts` | CF3 seulement |
| `sources/RestSourceForm.tsx` | CF0 (vide) → CF1a → CF5 |
| `docs/CONTRACTS.md` (journal, COORD) | une écriture par tranche de contrat, dans l'ordre de la ligne `contracts/api/connectors.ts` |
| `docs/guide/12-connecteurs-assistants.md` (COORD) | CF-E1a (deux phrases) → tranches suivantes |
| `sync/**`, `src/core/sync/protocol.ts` | `sync-finance-portefeuille` (`5b755ca9`) et `realign-magasin-sauvegardes` (`90850a5c`) **intégrés** ; `realign-copie-chaque-cycle` (CS-1, `sync/service.ts`, `wf_63d42a67-728-1`), en cours → CF8 |

Ordre proposé, exact :

1. **CF-E1a et CF-E0 en parallèle.** Fichiers disjoints : CF-E1a tient `spreadsheet.ts`, `service.ts`, `policy.ts`,
   `contracts/api/connectors.ts`, `labels.ts`, ses essais, le journal et le guide ; CF-E0 tient `SyncPanel.tsx`,
   `ConnectionAccess.tsx`, `MailPanel.tsx`, ses fichiers nouveaux (`team-notice.ts`, `TeamNotice.tsx`,
   `pending-rows.ts`, essais), `ECARTS.md` et `STATUS.md`.
2. **CF0, après CF-E1a** (`service.ts`, `contracts/api/connectors.ts`). En parallèle : **CF-E1b, après CF-E1a et
   CF-E0** (fichiers disjoints de CF0 : `access.ts`, `index.ts`, ses essais). Jamais CF-E1b avant CF-E1a.
3. CF1a, après CF0 et CF-E1a. L'équivalence du sens est dans la même tranche.
4. CF-R, après CF1a.
5. En parallèle, dès leurs décisions : CF-T (D-CF-12) ; CF4 (D-CF-2, D-CF-5, D-CF-8 ; `index.ts` jamais en même temps
   que CF-E1b) ; CF-X (D-CF-10, D-CF-11). Les fichiers chauds s'intègrent dans l'ordre du tableau.
6. CF1b (dès D-CF-3 et D-CF-12, après CF-T si D-CF-12 ≠ A), puis CF2 ; CF3 (dès D-CF-7 et D-CF-12).
7. CF8 (dès D-CF-6 = B, après `realign-copie-chaque-cycle`).
8. CF5 (après CF-R), CF5b, CF6 (dès D-CF-4).
9. CF7 (facultatif).
10. Recette Windows de l'application installée ; CF9 selon D-CF-1.

Aucune tranche intégrable seule ne rouvre un défaut : CF-E1a est la première et n'en rouvre aucun (preuve `e1a7g`,
tête plus CF-E1a seule) ; CF-E0 n'écrit rien ; CF-E1b est gardée par CF-E1a ; CF0 et CF1a portent leur règle d'usage
dans la même tranche ; les tranches de §3.3 ne rendent rien activable avant leurs décisions. Les chantiers en cours
(`realign-copie-chaque-cycle` : `sync/service.ts` ; `fuites-historique-listes` : `access/service.ts`) ne touchent aucun
fichier de CF-E1a, de CF-E0 ni de CF-E1b (§1.9) ; CF-E1b rejoue ses essais après eux.

### 3.5 Tranches qui ne dépendent d'aucune décision ouverte

| Tranche | Pourquoi aucune décision | Garde d'intégration | Taille |
|---|---|---|---|
| CF-E1a | retient des écritures fautives (doublon, clé ambiguë, création sous une référence portée, rapprochement par référence non choisi, création d'une référence de forme Project OS inconnue) et contrôle l'état final ; borne le coût de l'analyse ; ne tranche pas D-CF-6 ; choix techniques de M, prudents et réversibles, sans texte du propriétaire (§1.1) ; aucune capacité retirée (`link`, `create` sur choix) | ses essais rouges à la tête et avec `e1a6`, verts avec elle ; aucune autre tranche requise (`e1a7g`) | 1,0–1,4 |
| CF-E0 | affichage factuel de l'état actuel (bandeau, lignes signalées) ; ne tranche pas D-CF-6 | aucune | 0,6–0,9 |
| CF-E1b | correction d'une résolution d'accès, sans changer le sens des échanges ni l'historique | après CF-E1a | 0,2–0,4 |
| CF0 | formes additives refusées à l'usage ; aucun outil choisi ; barrière = choix technique de coordination | règle d'usage dans la tranche ; après CF-E1a (`service.ts`, contrat) | 0,8–1,2 |
| CF1a | moteur générique, lecture seule, aucune entrée activable | équivalence du sens dans la tranche ; après CF0 et CF-E1a | 2,7–3,7 |
| CF-R | choix technique réversible de la coordination | — | 0,8–1,5 |

Total : environ 6,1 à 9,1 unités. Conditions hors décision : choix de la coordination sur la barrière (§2.19) ; examen
de CH-78 pour CF-R.

---

## 4. Décisions du propriétaire

Aucune n'est prise par cette fiche. Les textes du propriétaire sont au §1.1.

| Id | Question | Options | Recommandation | Bloque |
|---|---|---|---|---|
| **D-CF-1** [O] | Pour la sortie, un connecteur essayé dans l'application assemblée contre un **serveur simulé** est-il « vérifié » ? Textes : définition de « terminé », renvoyée par la définition que le « oui » de R-30 a validée : « Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas » (`DELIVERY_PLAN.md:5`, `:48-50`). R-26 : « pas de credential nécessaire pour commencer la conception et les tests sur serveurs simulés ». Consigne du dépôt : « un test simulé ne clôt pas un cas d'usage » (`CLAUDE.md:22`). Registre : D-22 « tests sur serveurs simulés » (`DECISIONS.md:30`), résumé de R-26. Suivi de la coordination : « serveurs simulés seulement », « Reste : comptes réels » (`STATUS.md:86`) ; recommandation de la coordination : « les comptes réels […] restent à traiter avec le propriétaire » (`REP-…-R-26.md:23`). Deux lectures possibles : (1) « test simulé » vise un parcours simulé (écran, API isolée) ; le parcours réel de l'application contre un serveur simulé suffit. (2) Un serveur simulé est un « test simulé » ; « pour commencer » laisse entendre que des essais réels viendront ensuite. Les textes ne tranchent pas | A. Lecture 1 : serveur simulé + application assemblée + recette Windows ; aucun essai sur un vrai service. B. A, plus un essai sur un logiciel serveur réel installé par l'équipe (Radicale ou Nextcloud, un serveur de messagerie libre, GitLab CE, MediaWiki…), sans compte chez un tiers. C. A, plus un essai sur un compte d'essai chez l'éditeur (données fictives). D. Liste fixée connecteur par connecteur | **B** pour les standards et les outils hébergeables ; **C** seulement pour un outil sans version hébergeable retenu en D-CF-2 ou D-CF-3. « Vérifié sur un compte réel » réservé à C ; B affiché « essayé sur un serveur réel » (attribut propre aux connecteurs, §2.14) | CF9 ; le statut « vérifié » d'UC-39 |
| **D-CF-2** | Outil prioritaire pour Connaissance | Confluence ; MediaWiki ; XWiki ; Notion (contrôle de conflit inconnu [H]) ; pages Markdown sur WebDAV | L'outil réellement employé par les premiers utilisateurs ; à défaut Confluence, puis MediaWiki si une solution libre hébergée est voulue | CF4 |
| **D-CF-3** | Outil prioritaire pour Développement et gestion de projet par API | GitLab ; GitHub ; Gitea/Forgejo ; Jira en plus ; Git seul (CF7) | GitLab d'abord (hébergeable, même API en ligne), GitHub ensuite ; Jira si employé | CF1b, CF2, CF7 |
| **D-CF-4** | OAuth : qui enregistre les applications (`client_id`) chez Microsoft, Google, Atlassian ? Rappels : « Aucune dépendance obligatoire à […] un abonnement » (`CLAUDE.md`) ; « déploiements payants […] à traiter avec le propriétaire » est une recommandation de la coordination (`REP-…-R-26.md:23`) | A. Le propriétaire (comptes de développeur, vérification d'éditeur, audit Google possible [H]) ; B. Chaque organisation saisit son `client_id` ; C. Pas d'OAuth pour la sortie | **B**, conception compatible avec A ; aucun coût engagé sans accord | CF5, CF5b, CF6 |
| **D-CF-5** | Sens des échanges visibles | Tickets et contacts : lecture seule, ou deux sens ; comptes rendus : publication seule, ou lecture aussi | Lecture seule pour tickets et contacts ; publication seule pour le wiki | CF4 (et toute écriture vers un outil) |
| **D-CF-6** | Connecteurs en mode équipe. **Faits** [V] (§1.5, annexes H à K) : ce que créent ou modifient tableur, agenda et messagerie reste sur le poste (E1, H3) ; une modification ultérieure de l'objet est refusée par le point (`NOT_FOUND`, E2) ; un objet partagé diverge (E3) ; **le même objet peut porter deux références selon le poste** (X) ; au réalignement, objets, comptes de messagerie et propositions disparaissent du poste (R3, H3). **Dans le code actuel**, un fichier relié depuis deux postes fait réécrire l'objet d'un autre compte, sur un poste seulement, par quatre chemins : (1) après un réalignement, une ligne au lien orphelin rapprochée par sa référence (H1, C ; compte dont la permission « connecteurs » couvre l'espace) ; (2) sans réalignement, une ligne écrite par l'autre poste dont la référence désigne ici un autre objet, par défaut et même par politique (P, Q) ; (3) sans réalignement, une ligne écrite par l'autre poste dont la référence est inconnue ici : créée par défaut et par politique, sa référence réécrite ; l'autre poste relie ensuite la ligne réécrite, par son lien, à un autre de ses objets et le réécrit sans avertissement ; doublons (U6, U7) ; (4) la première synchronisation d'un poste sur un fichier déjà écrit, à la confirmation (PP6). Les chemins 2 et 3 existent aussi entre deux espaces individuels (E6, EU7, X7) : ils ne sont pas propres à l'équipe. **CF-E1a v7, sans décision**, ferme les chemins 1 à 3 dans les sondes : ligne « à revoir », rien d'écrit sans le choix « Relier la ligne à cet objet » ou « Créer l'objet », jamais par politique (H1, Z, C, P6, Q7, U7). Restent : la première synchronisation (règle de l'import), montrée et confirmée ; le choix explicite « Créer l'objet », annoncé ; un poste à une version sans CF-E1a. Même avec des références données par le point (option B), un poste qui n'a pas encore reçu l'objet voit une référence inconnue : CF-E1a la laisse « à revoir » | A. Limite écrite et affichée (CF-E0, CF-E1a, CF-E1b, sans décision) ; pertes au réalignement acceptées et dites ; lignes orphelines, lignes rapprochées par leur référence et références inconnues « à revoir » ; références différentes selon le poste jusqu'au réalignement. B. Écritures répliquées (CF8) avant la sortie : tableur, agenda, messagerie ; références données par le point. C. En mode équipe avec un point : application, création de compte de messagerie et propositions refusées (analyse et lecture permises) | **B** avant la sortie ; CF-E0, CF-E1a, CF-E1b d'ici là | CF8 |
| **D-CF-7** | Contacts et annuaires (famille ajoutée par la coordination, absente de R-26) | CardDAV et LDAP ; CardDAV seulement ; non | CardDAV seulement ; LDAP après la sortie (dépendance à évaluer) | CF3 |
| **D-CF-8** | Publication interrompue | A. Tout ou rien (bruit dans l'historique du wiki) ; B. Page par page, trace exacte, reprise sans doublon | **B** | CF4 |
| **D-CF-9** | Conditions des essais sur services réels (si D-CF-1 = B ou C) | Qui fournit les serveurs ou comptes ; données fictives seulement ; accès réseau pendant l'essai ; aucun coût | Serveurs installés par l'équipe (B) ou comptes d'essai fournis par le propriétaire (C) ; données fictives ; une session consignée par connecteur | CF9 |
| **D-CF-10** | « standards et modules ajoutables sans modifier le cœur » (R-26) : par quelle voie pour la sortie ? Le mot « cœur » n'est pas défini par le propriétaire | A. Descripteurs fournis avec l'application seulement : chaque outil demande une nouvelle version du produit ; B. A, plus descripteurs apportés par une **extension déclarative**, possible sous Windows (CF-X) ; C. Connecteurs apportés par une **extension à code** : bloqué sous Windows tant que X4 n'est pas fait (`EXTENSIONS_CODE.md:6-16`) ; D. B pour la sortie, C après X4 | **D** | CF-X |
| **D-CF-11** | État affiché d'un descripteur apporté par une extension (« Un connecteur non testé n'est jamais affiché fonctionnel ») | A. L'extension joint un profil de serveur simulé ; Project OS le rejoue à l'installation ; état distinct « testé par l'éditeur (profil joint), non vérifié par Project OS » ; activable ; B. « Conçu » jusqu'à un test de connexion réussi sur le service, par un administrateur, tracé, propre au poste ; C. Jamais activable (revient à D-CF-10 A) | **A**, origine et signature affichées ; B en complément | CF-X |
| **D-CF-12** | Valeurs reçues d'une source. **Faits** [V] (§1.6) : la trace immuable garde les valeurs de chaque ligne lue, lignes ignorées comprises (T1) ; **la base des liens garde la dernière valeur lue de chaque champ relié**, et le lien reste après la suppression de l'objet dans Project OS, après le retrait de la connexion et comme lien orphelin après un réalignement (T2) ; copies précédentes entières sous `files/connectors/` pour les connexions en deux sens (T4) ; les sauvegardes copient tout. Rappel R-14 : « aucune purge automatique sans choix explicite ». **Moment** : une source entrante activable livrée avant la décision garde ces valeurs sans moyen de les retirer dans l'application : la trace refuse modification et suppression ; elle ne disparaît qu'avec les données propres au poste (projet perdu au réalignement) ; les sauvegardes déjà faites la gardent. Une décision B prise plus tard ne retire pas ces données, ce qui revient à A pour elles | Contenu : A. Garder (état actuel), le dire à l'écran. B. Pour les sources réseau entrantes : la trace garde champ, sens, issue et empreinte, jamais les valeurs ; lignes ignorées par leur identifiant distant seulement (« valeur non conservée ») ; la base des liens garde les valeurs. B2. B, plus la base des liens en empreinte (HMAC-SHA-256, clé propre à la connexion gardée au coffre du poste [H : coffre hors des sauvegardes de l'espace, à vérifier]) : la comparaison à trois points garde l'égalité ; l'écran affiche « dernier état : non conservé » ; coffre verrouillé : analyse refusée. C. B2, plus une purge explicite et tracée (trace et base) des valeurs d'une connexion retirée, sur choix d'un administrateur. Portée : S1. sources nouvelles seulement ; S2. aussi les connexions existantes à partir de la décision (trace, base et copies précédentes) | **B2, portée S1**, au moins pour les contacts (CF3) et les tickets ; C plus tard si le besoin apparaît. Aucune source entrante activable avant la décision (CF1b, CF3, CF6, CF7 l'attendent). Les valeurs écrites dans les objets restent dans leur historique, hors de cette question | CF-T, CF1b, CF3, CF6, CF7 |

---

## 5. Points ouverts de coordination (pas du propriétaire) [O]

1. Précision de `connectors.analyse` pour une source réseau (IDENTITE ; §2.16).
2. Branches inaccessibles de sept chantiers : P-8 incomplet pour elles (§1.9).
3. `UC_PARTAGE` : UC-39 dans les fiches de M, Q, S, sans découpage au registre (moment A).
4. Barrière de version de CF0 : la retenir ou écrire la limite (§2.19).
5. Méthodes « locales, déclarées » d'autres modules (par exemple un import) : historique perdu de même au
   réalignement [H, non essayé] ; à vérifier par K.
6. Liens orphelins : jamais retirés aujourd'hui (deux liens « A-2 » après Z5) ; sans effet avec CF-E1a. Retrait (au
   réalignement, ou à l'application quand la clé n'est plus dans le fichier) à décider par K et M au moment A de CF8.
7. Atomicité de CF8 à l'origine ; option (i) ou (ii) pour le poste ancien ; références provisoires (§2.11).
8. `UID` obligatoire en CardDAV (RFC 6352) ; `net.fetch` et `redirect: 'manual'` ; `--use-system-ca` (§2.10, §2.13).
9. Registre : `sync-fichiers-hors-portee` (`REGISTRE…:362-369`) et `acces-resume-projet` (`:387-393`) sont intégrés
   (`778db792`, `3c425fce`) mais encore rangés sous « Chantiers de construction lancés », sans la mention ;
   `sync-finance-portefeuille`, `fuites-preparation-divergences`, `fuites-message-fournisseur` et
   `realign-magasin-sauvegardes` la portent (l. 382, 403, 422). La tenue de `types.ts` par le premier
   (`REGISTRE…:366`) n'a plus d'objet. À mettre à jour par COORD.
10. CH-78 (`REGISTRE…:536`) et CH-86 (`:544`) sont **actifs** : examen de chevauchement avant CF-R, CF5 et CF-X.
11. **Première synchronisation d'un fichier déjà écrit depuis un autre poste ou un autre espace** (PP6, I7 ; choix de
    M) : la règle de l'import rapproche par référence, puis par titre (`J-connecteurs.md:43-44` ;
    `imports/plan.ts:207-212`), et une ligne à référence inconnue est créée, sa cellule réécrite. C'est montré (objet
    et auteur ; avertissement de R3 f) et appliqué à la confirmation, jamais par politique. Une ligne rapprochée a
    `allowed: []` (`spreadsheet.ts:669`) : la personne ne peut pas écarter un seul rapprochement faux ; elle renonce à
    toute la synchronisation, ou corrige le fichier. Options :
    - (a) proposer « Ne rien faire (signalé à nouveau) » sur une ligne rapprochée ou créée à la première
      synchronisation, défaut inchangé. Après la première application, la ligne suit R3 b ou R3 d. Coût : faible
      (décisions existantes) ;
    - (b) laisser « à revoir » par défaut, à la première synchronisation, un rapprochement par référence dont le titre
      diffère et une référence de forme Project OS inconnue. Pour : ferme PP6. Contre : un fichier exporté puis
      modifié, relié par une connexion nouvelle, demanderait un choix par ligne modifiée ;
    - (c) statu quo, limite écrite.
    Recommandation : (a) au moment A de CF-E1a si M l'accepte sans élargir la tranche, sinon au moment A de CF8, avec
    les références données par le point ; (b) seulement si un essai avec les fichiers des premiers utilisateurs le
    justifie. D'ici là : limite écrite, messages (CF-E1a), phrase du bandeau (CF-E0), témoins PP6 et I7, à inverser si
    la règle change.
12. Écarts à ouvrir par COORD pour les références en double, le rapprochement par référence et les références inconnues
    écrites ailleurs (chemins 2 et 3, X7 ; §1.4, §1.5), en plus de celui du mode équipe (CF-E0) ; réserve possible sur
    UC-39 tant que CF-E1a n'est pas intégrée.
13. CF8 : proposer `link` par défaut pour une ligne dont la référence a été donnée par le point et écrite après son
    accord ? Seulement si l'information est rangée (le fichier ne la porte pas, §1.2) ; moment A de CF8.
14. Guide : deux phrases dans `docs/guide/12-connecteurs-assistants.md` (COORD, avec CF-E1a) : « Relier la ligne à cet
    objet » ; référence écrite ailleurs et inconnue ici. Le guide ne dit rien aujourd'hui du rapprochement par
    référence (recherche `référence`, `rapproch`, `reli` : aucune ligne).
15. **Versions différentes sur un même fichier** (§2.15) : note de version à écrire par COORD. Faut-il refuser, en
    équipe, d'appliquer une connexion de tableur quand un poste annonce une version sans CF-E1a ? Il faudrait une
    capacité annoncée (précédents `src/core/sync/protocol.ts:347,364,376`) : à examiner par K et M au moment A de CF8,
    avec l'option (i).
16. **Identifiants d'un outil tiers de forme préfixe-n** (R3 d, §2.17) : fréquence à mesurer au moment A de CF-E1a sur
    des fichiers réels des premiers utilisateurs. Si le cas est courant : réglage additif de la connexion
    (« la colonne des références vient d'un autre outil »), contrat de M, tranche à part.

---

## 6. Risques et registre

**Registre (moment A)**, lignes nouvelles `prévu` : `UC39.references-uniques` (M ; remplace `UC39.lien-orphelin` ;
couvre aussi le rapprochement par référence, les références inconnues écrites ailleurs et la décision `link`),
`UC39.equipe-affichage` (M), `UC39.acces-connexion-realignement` (M), `UC39.regle-usage` (M), `UC39.source-rest` (M),
`UC39.descripteur-<id>` (M), `UC39.carddav` (M), `UC39.publication-pages` (M), `UC39.descripteur-extension` (M et N),
`UC39.oauth` (M), `UC39.ecritures-equipe` (M, K), `UC39.valeurs-recues` (M), `TECH.reseau-entreprise` (COORD, M),
`TECH.port-navigateur` (COORD), `IF.precisions-acces-connecteurs` (IDENTITE), `UC39.essais-services-reels` (COORD).

| Risque | Effet | Parade |
|---|---|---|
| Rapprochement par référence d'un autre objet (fichier partagé entre postes ou entre espaces) | objet d'autrui réécrit par défaut, même par politique | CF-E1a R3 b et R3 c ; essais P6, Q7, E6 |
| Référence inconnue écrite ailleurs (nouveau en v7) | création par défaut et par politique, cellule réécrite ; l'autre côté réécrit son objet par lien ; doublons ; créations répétées entre deux types | CF-E1a R3 d (préfixes de tous les types) et filet de R3 c ; essais U7, EU7, X7 rouges à la tête et avec `e1a6` |
| Rapprochement ou création à la première synchronisation d'un fichier écrit ailleurs | objet d'autrui réécrit, ou cellule réécrite, à la confirmation ; aucun refus ligne par ligne | messages (objet et auteur ; R3 f) ; bandeau ; témoins PP6 et I7 ; §5, point 11 |
| Poste ou espace à une version sans CF-E1a sur le même fichier | réécriture en croix, objet réécrit par lien chez l'autre | note de version ; §2.15 ; §5, point 15 |
| Référence en double écrite par le connecteur | objet réécrit par la mauvaise ligne, par défaut, même en individuel | CF-E1a (R2 à R6), essais S, D, U-R |
| Coût de l'analyse (processus principal) | analyse quadratique : 17,5 s pour 400 lignes avec la v6 ; 4,5 à 6,1 s pour la chaîne R4n de la v6 | R5 borné (une simulation par analyse), R4 et R5 linéaires ; essais R4n, R5n, R5n7 à 5 000 lignes, avec durée bornée |
| Motif qui renvoie à la ligne voisine | la personne corrige la mauvaise ligne | R5 compare aux clés actuelles (la ligne nommée porte la référence) ; R4 nomme la ligne d'origine ; essais R4n, R5n |
| Correction qui retient une écriture et en libère une autre | nouvel écrasement (cas Z de la relecture v4) | R4 calculé sur l'état final ; R5 ; contrôle final R6 ; essais Z et C rouges avec `e1c` |
| Outil tiers aux identifiants de forme préfixe-n | un choix par ligne nouvelle | limite écrite ; mesure au moment A (§5, point 16) |
| Contrat élargi avant le moteur | `PUT` vers une source, fichier source réécrit | règle d'usage dans CF0 (§2.18), essai imposé |
| Source sans sens entrant après CF1a | chemin en deux sens, `PUT` vers la source | équivalence du sens dans CF1a, essai rouge/vert (H4) |
| Version ancienne face à une forme nouvelle | même effet | barrière de version (§2.19) |
| Rattachement par référence après réalignement | objet d'un autre compte réécrit sur un poste | CF-E1a, avant CF-E1b (H1, Z, C) |
| Profils simulés mal compris | « testé » mais incompatible | `checkedAgainst` ; relecture hostile ; D-CF-1 |
| API qui changent | lecture interrompue | protection des boucles, arrêt lisible, profil daté, version du descripteur |
| Ordre de pages instable | `CONFLICT` à chaque application | empreinte canonique triée, réduite aux colonnes reliées (§2.3) |
| Proxy ou autorité d'entreprise | aucun connecteur réseau ne joint son serveur | CF-R |
| Écritures perdues en équipe | objets, comptes de messagerie, propositions disparus ; références différentes | CF-E0 (dit), CF-E1a, CF-E1b, CF8 (si D-CF-6 = B) |
| Données personnelles dans la trace et la base | conservation sans purge | D-CF-12 avant toute source entrante activable |
| Mémoire du processus principal | arrêt de l'application (précédent EC-58) | budget total, aucun instantané, essai mesuré |
| Fichiers chauds | conflits de fusion | ordre du §3.4 ; pré-câblage CF0 |
| Descripteur d'extension trompeur | faux « testé » | D-CF-11 ; libellé distinct ; origine affichée |
| Poste ancien en équipe (CF8) | objet manquant sur ce poste | option (i) ou (ii), essai « poste ancien » |

---

## 7. Estimations recalculées [H]

| Ensemble | Tranches | Unités |
|---|---|---|
| Sans aucune décision | CF-E1a, CF-E0, CF-E1b, CF0, CF1a, CF-R | 6,1 à 9,1 |
| Six familles au niveau simulé | CF-E0, CF-E1a, CF0, CF1a, CF1b, CF4 (+ CF-T si D-CF-12 ≠ A) | 7,9 à 11,3 (8,5 à 12,6 avec CF-T en B2) ; + CF-E1b (0,2 à 0,4) si l'on veut aussi lever R4 en équipe |
| Ensemble recommandé sans Microsoft 365 ni Google | CF-E1a, CF-E0, CF-E1b, CF0, CF1a, CF1b, CF2 (×2), CF-T (B2), CF3, CF4, CF-X, CF8, CF-R, CF9 (B) | 16,5 à 26,2 |
| En plus : OAuth, XOAUTH2, Microsoft 365, Google | CF5 (avec le port COORD), CF5b, CF6 (×2) | 5,6 à 9,1 |
| Hors estimation | recette Windows de l'application installée, essais à deux postes réels, temps du propriétaire | — |

Écarts avec la v6 (5,8 à 8,8 ; 7,6 à 11,0 et 8,2 à 12,3 ; 16,2 à 25,9 ; 5,6 à 9,1) :

- CF-E1a passe de 0,8–1,2 à 1,0–1,4 (+0,2). Prototype v7 sur la v6 : `spreadsheet.ts` +195/−53 (R3 d, R4 linéaire,
  `settleCreations`, `explainCreationClashes`), `service.ts` +26/−34 (R5 plus simple), `policy.ts` +10/−1 ; essais U7, EU7, X7, X7-un-espace,
  Q7, F7, R5n7, I4 à I8, Pol7, R4n, R5n ; un scénario e2e de plus ; une phrase de guide de plus.
- CF-E0 passe de 0,5–0,8 à 0,6–0,9 (+0,1) : fonction `pendingRows`, deux messages, un essai d'interface, un e2e.
- CF8 : taille inchangée ; essai U7 inversé ajouté ; T6 et `realign-magasin-sauvegardes` intégrés retirent deux
  attentes ; reste `realign-copie-chaque-cycle`.

---

## Annexe A — Écritures en équipe (essai de la v1, rejoué en v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/annexe-a-equipe.test.ts`. Rejouée en v7 à `5b755ca9`
  (copie aux imports relatifs, `…/sondes-connecteurs-familles-v7/annexe-a-equipe.test.ts` ; sortie
  `sorties-annexe-a-tete-5b755ca9.txt`) : mêmes sorties qu'à `fc0f3a65`, ci-dessous. Le témoin de CF-E0 la rejoue.
- Sorties à `fc0f3a65` :

```
E0 application : applied {"toProject":2,"toFile":1,"unchanged":0,"conflicts":0,"unresolved":0,"errors":0,"signals":0}
E1 journal A (connectors.*) : [["connectors.apply","local","declared"],["connectors.create","local","local-path"]]
E1 objet créé : sur A true ; au point false ; sur B false
E3 titre de « Avant équipe » : A = Avant équipe (modifié dans le fichier) ; point = Avant équipe ; B = Avant équipe
E2 bilan A : 0 opération(s) envoyée(s), 1 refusée(s) par le point, 0 reçue(s) et appliquée(s).
E2 journal A (items.update) : [["items.update","refused",null,{"code":"NOT_FOUND","message":"Élément introuvable."}]]
```

## Annexe C — Réalignement après écritures de connecteur

Rejouée en v5 (annexe I6) et en v6 à `c502f493` (`sorties-sondes-v5-base.txt` : R3 objet ABSENT, liens A-1 présent et
A-2 absent, historique 0, trace 1 ; R4 analyse refusée ; R5 recréation proposée). Beta (projet perdu) : annexe H2 de
la v4.

## Annexe D — Valeurs reçues dans la trace (v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/trace-valeurs.test.ts`. Fichier de deux lignes ;
  l'une créée, l'autre ignorée (« Ignorée — bob.martin@exemple.test, 06 12 34 56 78 »).

```
T1 trace contient la ligne ignorée : true ; objet créé pour elle : false
T2 base des liens : ["{\"title\":\"Importée — alice@exemple.test\"}"]
T3 modification de la trace : IMMUTABLE: la trace d'une synchronisation ne se modifie pas
T3 suppression de la trace : IMMUTABLE: la trace d'une synchronisation ne se supprime pas
```

## Annexe E — Connexion « rest » lue par la version actuelle (v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/version-ancienne-rest.test.ts`. Corps **JSON** :
  refus dû au format, pas au genre.

```
V1 test de connexion : … ; requêtes : ["PROPFIND /api/v4/projects/1/issues"]
V2 analyse : problèmes ["La colonne « Titre » est absente du fichier, alors que le fichier est maître de « Titre »."] ; … ; requêtes : ["GET /api/v4/projects/1/issues"]
V3 application : refusée : La synchronisation ne peut pas être appliquée. ; requêtes : ["GET /api/v4/projects/1/issues"]
```

## Annexe F — Sources externes (consultées le 2026-10-16 pour la v1, à revérifier au moment des lots)

- Google : OAuth exigé pour IMAP, SMTP, POP, CalDAV et CardDAV des comptes Workspace depuis le 14 mars 2025
  (<https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth>).
- Microsoft : MC786329, SMTP AUTH de base désactivé par défaut fin décembre 2026, retrait annoncé au second semestre 2027
  (<https://www.itelio.com/en/microsoft-message-center/MC786329>).
- Atlassian Jira : `/rest/api/3/search/jql`, `nextPageToken`
  (<https://confluence.atlassian.com/display/JIRAKB/Run+JQL+search+query+using+Jira+Cloud+REST+API>).
- Confluence v2 : version « actuelle + 1 », conflit 409 (<https://jira.atlassian.com/browse/CONFCLOUD-76640>).
- GitLab : autorisation par appareil depuis la version 17.1 (<https://docs.gitlab.com/api/oauth2>).

## Annexe G — Sondes de la v3 (2026-10-17, `39332af5`), résumé

Sources et écarts : `…/scratchpad/conception/v2/sondes-connecteurs-familles-v3/`. Les fichiers exercés
(`connectors/service.ts`, contrats, `ConnectionForm.tsx`, `status.ts`, `HostingPage.tsx`) n'ont pas changé depuis
(`git diff --stat 39332af5..HEAD -- src/backend/modules/connectors/ src/core/connectors/ src/core/contracts/api/connectors.ts` :
4 lignes de `connectors/index.ts`, `stationFileDirs`).

- **G1** (contrat élargi sans garde) : création `carddav` et `rest` acceptées ; `PROPFIND`, puis `GET` et `PUT` ;
  connexion « entrante » sur fichier local : fichier réécrit (« GL-17 » → « A-1 »).
- **G2** (règle d'usage de CF0) : mêmes créations refusées ; 18 fichiers, 299 essais verts ; contrôle de types :
  `ConnectionForm.tsx(55,69): error TS2345` sans `RemoteKind`, 0 erreur avec.
- **G3** (forme rangée non traitée) : arbre `cf0` : testRemote, analyse, run, setPolicy acceptés, fichier réécrit ;
  arbre `garde` : tout refusé, 0 requête ; arbre `base` (U3) : connexion `rest` rangée, corps lisible comme tableur →
  `GET`, `GET`, `PUT`.
- **G4** (CF-E1, deux variantes) : `e1a` (`stationEventKinds`) casse `connectors-portees.test.ts` et
  `connectors-station.test.ts:81`, garde 2 lignes de Beta ; `e1b` (`resolveAccessTarget`) lève R4, recrée « A-2 ».
- **G5** (`PROVIDER_STATUSES` + `'trial'`) : `HostingPage.tsx(47,7): error TS2741`.

## Annexe H — Sondes de la v4 (2026-10-17, `3c425fce`), résumé

Sources et sorties : `…/scratchpad/conception/v3/sondes-connecteurs-familles-v4/`. Rôles de Bob (H1) : « collab »
(lecture et écriture, attribué sur Alpha et Beta) ; « espace » (collab, plus un rôle « Connecteurs », groupe
`connectors`, attribué sur l'espace) ; « groupes » (groupes `projects`, `items`, `connectors`, sans nature
« lecture », attribué sur Alpha et Beta).

- **H1** : W0 : `sync.status` refusé au rôle « groupes », `sync.node` lu `registered`. X : B a « A-2 » (créé par le
  connecteur) et « A-3 » (objet de Camille), le point « A-2 » (objet de Camille). Y1 : arbre `base`, rôle « espace » :
  écrasement ; arbre `e1b` : écrasement pour les trois rôles ; arbre `e1c` : ligne « à revoir », objet de Camille
  intact. Y4 (ligne retirée) : objet de Camille proposé à l'ajout.
- **H2** (annexe C, Alpha et Beta) : R3, R4, R5 comme au §1.5 ; Beta : connexion, liens, trace, copies et historique
  absents ; « 1 dossier(s)/fichier(s) de projet perdu non reporté(s) ». R6 : `e1b` recrée « A-2 », `e1c` ne recrée rien.
- **H3** (messagerie) :

```
M1 journal B : [["connectors.mailPropose","local","declared"],["connectors.mailSetSecret","local","secret"],["connectors.mailCreate","local","declared"]]
M2 proposition au point : false ; compte de messagerie au point : false ; proposition sur B : true
M3 réalignement : true ; proposition sur B après : false ; compte sur B après : false
```

- **H4** (équivalence du sens, arbre `garde4`) : règle de la v3 : `PROPFIND`, `GET`, `GET`, `PUT`, corps distant
  réécrit ; règle v4 : 0 requête, corps intact ; création sans sens refusée, création entrante acceptée.
- **H5** : `base` et `e1c` : 45 fichiers, 437 essais verts ; `garde4` : 18 fichiers, 299 essais verts.

## Annexe I — Sondes de la v5 (2026-10-17, `be8de3b2`)

Arbres : `git archive be8de3b2` sous `/dev/shm/cf-v5-sondes/{base,e1c,e1da,e1d}`. Écarts : `e1c` = prototype de la v4 ;
`e1da` = `patch-e1d.py` seul (CF-E1a v5) ; `e1d` = `e1da` + `e1-connectors-access.ts` + une ligne d'`index.ts`
(CF-E1a v5 et CF-E1b). Sources et sorties : `…/scratchpad/conception/v3/sondes-connecteurs-familles-v5/`. Rejouées en
v6 sur `base`, `e1da` et `e1a6` à `c502f493`. Contrôle par extraits sur `base` (Y1 « espace », C3, R3 à R5, U-*) :
mêmes sorties qu'à `be8de3b2`. Comparaison complète, lignes triées, de `e1a6` et `e1da` : identiques, hors une taille
d'état reçu.

**I1 — Essais unitaires de `planSheetSync`** (`[ligne, genre, état, référence, écriture d'objet, écriture du fichier,
choix]`) :

```
base U-Z1 [[2,"linked","unchanged","A-1",null,null,""],[3,"new_in_file","create",null,"create","fill","create|skip"],[4,"linked","update","A-2",null,"set+id",""]]
base U-Z2 [[2,"linked","unchanged","A-1",null,null,""],[3,"linked","update","A-2","update",null,""],[4,"new_in_file","error",null,null,null,""]]
base U-D  [[2,"linked","update","A-1","update",null,""],[3,"new_in_file","error",null,null,null,""]]
base U-R  [...,[3,"new_in_file","skip",...],[null,"missing_in_file","create","A-2",null,"fill","keep|restore_row|delete_item|unlink"]] ; clés finales ["A-1","A-2","A-2"]
base U-H1 [[2,"linked","unchanged","A-1",null,null,""],[3,"matched","update","A-2","update",null,""]]
e1c  U-Z1 [...,[3,"new_in_file","signal",null,null,null,"keep"],[4,"linked","update","A-2",null,"set+id",""]] ; clés finales ["A-1","A-2","A-2"]
e1c  U-Z2, U-D, U-R : comme base ; U-H1 : vert
e1d  U-Z1 [...,[3,"new_in_file","signal",null,null,null,"keep"],[4,"linked","signal","A-2",null,null,"keep"]] ; clés finales ["A-1","A-2","A-3"]
e1d  U-Z2 [[2,"linked","unchanged","A-1",null,null,""],[3,"new_in_file","error",null,null,null,""],[4,"new_in_file","error",null,null,null,""]]
e1d  U-D  [[2,"new_in_file","error",null,null,null,""],[3,"new_in_file","error",null,null,null,""]]
e1d  U-R  [...,[null,"missing_in_file","signal","A-2",null,null,"keep|delete_item|unlink"]] ; clés finales ["A-1","A-2"]
tous U-W  [[2,"linked","update","A-3",null,"set+id",""],[3,"linked","update","A-2",null,"set+id",""]] ; clés finales ["A-3","A-2"]
tous U-L  [[2,"linked","unchanged","A-1",null,null,""],[3,"linked","update","A-2","update",null,""]]
Bilan : base 5 rouges, 2 verts ; e1c 4 rouges, 3 verts ; e1da et e1d 7 verts.
```

**I2 — Z, rôle « espace »** (après réalignement : fichier `A-1 ; A-2 « Créé par le connecteur sur B » ; A-3 « Créé sur
A (X) »`, liens `A-1`, `A-2 (absent)`, `A-3 → Camille`) :

```
base Z1 application {"toProject":1,"toFile":2,...} ; fichier A-1 / A-3 « Créé par le connecteur sur B » / A-2 « Créé sur A (X) » ; objet de Camille intact
e1c  Z1 fichier : "…A-2;Créé par le connecteur sur B\r\nA-2;Créé sur A (X)\r\n"
e1c  Z2 analyse : ligne 3 linked/update Titre « Créé sur A (X) » → « Créé par le connecteur sur B » ; ligne 4 error « en double »
e1c  Z4 objet de Camille sur B (avant sortie) : {"ref":"A-2","title":"Créé par le connecteur sur B"} ; historique : created Camille, updated Bob, updated Bob
e1da, e1d Z1 : ligne 3 signal (lien orphelin) ; ligne 4 linked/signal « La référence de cet objet est A-2, différente de celle de la ligne, et A-2 figure déjà à la ligne 3 du fichier : rien n’est écrit pour cette ligne (ni l’objet, ni le fichier, ni le lien). Retirez ou corrigez la ligne 3. »
e1da, e1d Z1, Z2, Z3 application : {"toProject":0,"toFile":0,"unchanged":1,"conflicts":0,"unresolved":0,"errors":0,"signals":2} ; fichier inchangé
e1da, e1d Z5 (ligne orpheline retirée) : linked/update « Réécriture : l’identifiant « A-3 » … remplacé par la référence A-2 » ; application {"toFile":1} ; Z6 : unchanged ; fichier "A-1;Avant équipe / A-2;Créé sur A (X)"
e1da, e1d Z4 objet de Camille sur B : {"ref":"A-2","title":"Créé sur A (X)"} ; historique : [["created","Camille"]]
```

Rôle « collab » : `base` et `e1da` : refus R4 ; `e1c` : écrasement, historique « updated » × 2 par Bob ; `e1d` : comme
`e1d` au rôle « espace ».

**I3 — H1** (Y1) :

```
base, espace : matched/update Titre « Créé sur A (X) » → « Créé par le connecteur sur B » ; objet sur B « Créé par le connecteur sur B », au point « Créé sur A (X) » ; historique B : created Camille, updated Bob
base, collab et groupes ; e1da, collab et groupes : analyse refusée (R4)
e1c (trois rôles), e1da (espace), e1d (trois rôles) : ligne « à revoir », objet de Camille non ajouté ; application {"toProject":0,"toFile":0,"unchanged":1,...,"signals":2} ; objet intact ; historique : created Camille
Y4 (e1c, e1da espace, e1d) : [["linked","unchanged",null,"A-1"],["new_in_project","create","add","A-2","Créé sur A (X)"],["new_in_project","create","add","A-3","Créé sur A (Y)"]]
```

**I4 — C, rôle « espace »** (après réalignement : B a A-1 et A-2 « Créé sur A (X) » ; liens A-2 et A-3 orphelins ; Bob
ajoute « ; Ligne ajoutée par Bob ») :

```
base C3 : ligne « A-2;Bob 1 » matched/update Titre « Créé sur A (X) » → « Bob 1 » ; application {"toProject":3,"toFile":2,...} ; B : A-2 « Bob 1 »
e1c  C3 : création sous A-3 ; fichier "…A-3;Bob 2\r\nA-3;Ligne ajoutée par Bob\r\n"
e1c  C4 : ligne 4 linked/update Titre « Ligne ajoutée par Bob » → « Bob 2 » ; ligne 5 error « en double » ; B : A-3 « Bob 2 »
e1da, e1d C3 : ligne 5 error « La référence A-3 que recevrait l’objet créé figure déjà à la ligne 4 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 4, puis relancez l’analyse. » ; application {"toProject":0,"toFile":0,"unchanged":1,...,"errors":1,"signals":3} ; fichier inchangé ; C4, C5 : idem
```

**I5 — S et D, mode individuel** :

```
base, e1c S1 : fichier "A-1;Premier / A-2;Ligne ignorée / A-2;Nouvelle" ; S2 analyse : ligne 3 linked/update Titre « Nouvelle » → « Ligne ignorée » ; ligne 4 error « en double » ; S2 objets [["A-1","Premier"],["A-2","Ligne ignorée"]]
e1d S1 : ligne 4 error « La référence A-2 que recevrait l’objet créé figure déjà à la ligne 3 du fichier : rien n’est créé pour cette ligne. … » ; rien de créé ; S2 (ligne 3 non ignorée) : A-2 « Ligne ignorée », A-3 « Nouvelle », fichier sans doublon ; S3 : unchanged
base, e1c D1 : ligne 2 linked/update Titre « Premier » → « Copie modifiée à la main » ; application {"toProject":1,...,"errors":1} ; objet A-1 « Copie modifiée à la main »
e1d D1, D2 : lignes 2 et 3 error « Référence « A-1 » en double : lignes 2, 3. Aucune de ces lignes n’est rapprochée d’un objet ; rien n’est écrit pour elles. … » ; objet A-1 « Premier »
```

**I6 — Annexe C, Alpha** :

```
tous les arbres : R2 réalignement effectué ; R3 objet créé ABSENT ; liens A-1 (présent), A-2 (absent) ; historique 2 → 0 ; trace 1 ; copies précédentes 1
base, e1da : R4 analyse refusée (« élément introuvable : seule une permission sur tout l’espace s’applique ») ; R5 (service) : base : new_in_file create « Référence « A-2 » inconnue » ; e1da : new_in_file signal (lien orphelin)
e1c, e1d : R4 analyse permise ; R6 application {"toProject":1,"toFile":0,...,"signals":1} ; objets recréés : []
```

**I7 — Non-régression et types (v5)** : 46 fichiers, 441 essais verts sur `e1da` et `e1d` seuls ; 47 fichiers, 264
essais de plus sur `e1d` ; contrôle de types vert.

**I8 — Chevauchements** : `node scripts/controle/check-overlaps.mjs --chantier M --base HEAD` → code 2, « Verdict :
vérification incomplète », sept branches introuvables (QA, FORMATS, ODB-PACK, ODB, DATA, IDENTITE, AUDIO), cinq
`UC_PARTAGE` (UC-30, UC-31, UC-39, UC-40, UC-41). Même résultat à `c502f493` (`chevauchements-M.txt`). Le script
n'écrit aucun fichier ; `git status` vide après.

## Annexe J — Sondes de la v6 (2026-10-17, `c502f493`)

Arbres : `git archive c502f493` sous `/dev/shm/cf-v6-revision/{base,e1da,e1a6}` ; `node_modules` : dossier de liens
vers les paquets du dépôt ; configuration `vitest.sonde.config.mts` (cache et `TMPDIR` sous `/dev/shm/cf-v6-revision/`).
Commande type : `npx vitest run --config vitest.sonde.config.mts tests/integration/sondes/ tests/unit/sondes/
--reporter=verbose --silent=false`. `e1da` = `patch-e1d.py` ; `e1a6` = `patch-e1d.py` puis `patch-e1a6.py` (le script
rejoué sur une copie neuve de `e1da` redonne `e1a6` octet pour octet). Sources : `p6.test.ts`, `q6.test.ts`,
`f6.test.ts`, `m6.test.ts`, `e6.test.ts`, `pp6.test.ts`, `cf-e1a6.unit.test.ts`. Sorties : `sorties-tete-pqfs.txt`,
`sorties-v6-{base,e1da,e1a6}.txt`, `out-e6-*.txt`, `out-pp6-*.txt`, `sorties-finales-sondes-e1a6.txt`,
`sorties-sondes-v5-*.txt`, `sorties-e1d6.txt`, `non-regression-e1a6-finale.txt`. Écarts : `v6-sur-tete.diff`, `v6-sur-v5.diff`. Tout dans
`…/scratchpad/conception/v4/sondes-connecteurs-familles-v6/`.

**J1 — P6** (deux postes ; analyse et application confirmées sur B) :

```
base, e1da P3-B : ligne 3 matched/update « Première synchronisation : ligne rapprochée de A-2 par sa référence. », « Ligne reliée à A-2 par sa référence. » ; Titre « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A »
base, e1da P4 : B : A-2 « Ligne ajoutée par Camille sur A » ; point : A-2 « Objet ordinaire de Bob » ; historique B : [["created","Bob"],["updated","Bob"]]
e1a6 P3-B : ligne 3 matched/signal, decision keep, allowed ["keep","link"] ; « La ligne 3 n’est reliée à aucun objet par cette connexion. Sa référence A-2 est celle de l’objet « Objet ordinaire de Bob » (créé par Bob). Rien n’est écrit par défaut : … » ; « Si vous la reliez : Titre de l’objet « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A ». »
e1a6 P3-B application : {"toProject":0,"toFile":0,"unchanged":1,...,"signals":1} ; P4 : B et point : A-2 « Objet ordinaire de Bob » ; historique B : [["created","Bob"]]
```

**J2 — Q6** (deux postes ; politique sur A) :

```
base, e1da Q2 run : {"applied":true,"reasons":[],"rows":[[2,"linked","unchanged","A-1",[]],[3,"matched","update","A-2",["Première synchronisation : …","Ligne reliée à A-2 par sa référence."]]]} ; A : A-2 « Ligne ajoutée par Bob sur B » ; point : A-2 « Objet ordinaire de Camille »
e1a6 Q2 run : {"applied":false,"reasons":["Rien à synchroniser."],"rows":[...,[3,"matched","signal","A-2",["La ligne 3 n’est reliée à aucun objet …","Si vous la reliez : …"]]]} ; A et point : A-2 « Objet ordinaire de Camille »
```

**J3 — E6** (deux espaces individuels, un fichier) :

```
tous E6 fichier : "Référence;Titre\r\nA-1;Premier\r\nA-2;Ligne de Camille\r\n"
base E6 analyse de Bob, ligne 3 : matched/update, allowed [] ; « Première synchronisation : ligne rapprochée de A-2 par sa référence. » ; note « Première synchronisation : le fichier est maître de ce champ. » ; objet de Bob après : {"ref":"A-2","title":"Ligne de Camille"}
e1da : objet de Bob après : {"ref":"A-2","title":"Ligne de Camille"}
e1a6 : matched/signal, keep, allowed ["keep","link"] ; objet de Bob après : {"ref":"A-2","title":"Objet de Bob"}
```

**J4 — M6** (cas légitime : objet répliqué « Objet partagé », ajouté au fichier par A, reconnu par B) :

```
base M2-B : ligne 3 matched/unchanged, allowed [] (relié par défaut) ; M3 : choix link refusé : VALIDATION « Invalid option: expected one of "create"|"skip"|"add"|"keep"|"restore_row"|"delete_item"|"unlink"|"remove_row" »
e1a6 M2-B : ligne 3 matched/signal, keep, allowed ["keep","link"] ; application {"signals":1}
e1a6 M3-B (choix link) : matched/unchanged « La ligne 3 est reliée par votre choix à l’objet « Objet partagé » (A-2) (créé par Camille). Vérifiez qu’elle le désigne : … » ; application {"unchanged":2}
e1a6 M4-B : ligne 3 linked/unchanged ; objet intact
```

**J5 — F6** (équipe, un poste, rôle sans `items.transition`) :

```
base F1 : application {"toProject":1,"toFile":1,"unchanged":1,"errors":1} ; objets A-1, A-2 « Ligne à faire » ; fichier "…A-2;Ligne en cours;En cours\r\nA-2;Ligne à faire;À faire\r\n" ; F6 clés ["A-1","A-2","A-2"]
e1da F1, F2, F3 : application refusée « La référence A-2 figurerait sur plusieurs lignes du fichier après l’application : rien n’a été modifié. Relancez l’analyse. » ; F6 issues ["refused","refused","refused"]
e1a6 F1 : ligne 3 error « Écriture refusée pour le compte « Bob » : … (items.transition) … » ; ligne 4 error « La référence A-2 que recevrait l’objet créé figure déjà à la ligne 3 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 3, puis relancez l’analyse. » ; application {"toProject":0,"toFile":0,"unchanged":1,"errors":2} ; F6 clés ["A-1","A-2"] ; issues ["applied","applied","applied"]
```

**J6 — PP6** (première synchronisation de B après l'écriture de A ; témoin) :

```
base PP4-B : first ; ligne 3 matched/update « Première synchronisation : ligne rapprochée de A-2 par sa référence. » ; application {"toProject":1} ; PP5 : B : A-2 « Ligne ajoutée par Camille sur A » ; point : « Objet ordinaire de Bob » ; historique B : created Bob, updated Bob
e1a6 PP4-B : même chose ; message « Première synchronisation : ligne rapprochée de A-2 (« Objet ordinaire de Bob », créé par Bob) par sa référence. »
```

**J7 — Unitaires `cf-e1a6.unit.test.ts`** (`[ligne, genre, état, référence, objet, fichier, lien, décision, choix]`) :

```
e1a6 U-I1 [[2,"linked","unchanged","A-1",null,null,"set",null,""],[3,"matched","signal","A-2",null,null,null,"keep","keep|link"]]
e1a6 U-I2 [[2,"linked","unchanged","A-1",null,null,"set",null,""],[3,"matched","update","A-2","update",null,"set","link","keep|link"]]
e1a6 U-I3 [[2,"matched","update","A-2","update",null,"set",null,""]]   (première synchronisation : inchangé)
e1a6 U-Pol {"allowed":false,"reasons":["1 ligne(s) sans lien reliée(s) à un objet par leur référence : premier rapprochement, à confirmer."]} {"allowed":true,"reasons":[]}
e1a6 U-Wa [[2,"linked","error","A-3",null,null,null,null,""],[3,"linked","signal","A-2",null,null,null,"keep","keep"]] ; clés fixes [["A-2",2],["A-3",3]]
Bilan : base et e1da : I1, I2, Pol, W-annulé rouges, I3 vert ; e1a6 : 5 verts.
```

**J8 — CF-E1a v6 avec CF-E1b** (arbre `e1d6`) :

```
toutes les sondes : Test Files 19 passed (19) ; Tests 30 passed (30)
Z collab Z1 application {"toProject":0,"toFile":0,"unchanged":1,...,"signals":2} ; Z4 objet de Camille sur B {"ref":"A-2","title":"Créé sur A (X)"} ; historique [["created","Camille"]] ; Z5 fichier "A-1;Avant équipe / A-2;Créé sur A (X)"
H1 collab et groupes Y1 : objet de Camille sur B et au point « Créé sur A (X) » ; historique B : created Camille
réalignement Alpha R4 : analyse permise ; ligne orpheline new_in_file/signal ; R6 : objets « Créé par le connecteur sur B » recréés : []
```

**J9 — Non-régression et types (v6)** :

```
e1a6 : Test Files 1 failed | 97 passed (98) ; Tests 1 failed | 744 passed (745) ; échec : connectors-guards EC-58 « Test timed out in 20000ms » (charge moyenne 12,8 à 20,8)
connectors-guards seul : e1a6 6 898 ms, vert ; base 9 725 ms, vert (deux autres mesures : e1a6 11 290 ms, base 10 201 ms)
toutes les sondes sur e1a6 : Test Files 19 passed (19) ; Tests 30 passed (30)
tsc -p tsconfig.node.json et tsc -p tsconfig.web.json sur e1a6 : 0 erreur hors tests/integration/sondes/ (les 5 erreurs restantes viennent des gabarits de sonde, comparaisons de rôles constants)
```

## Annexe K — Sondes de la v7 (2026-10-17, `c502f493` puis `5b755ca9`)

Arbres : `git archive` sous `/dev/shm/cf-v7-revision/` (en-tête). Configuration `vitest.sonde.config.mts` (cache et
`TMPDIR` sous ce dossier). Commande type : `npx vitest run --config vitest.sonde.config.mts tests/integration/sondes/
tests/unit/sondes/ --reporter=verbose --silent=false`. `e1a7g` = `tete` + `patch-e1d-v5.py` + `patch-e1a6.py` +
`patch-e1a7.py` ; `e1d7g` = `e1a7g` + `e1-connectors-access.ts` (copié en `access.ts`) + deux lignes d'`index.ts`.
Sources : `u7.test.ts`, `eu7.test.ts`, `q7.test.ts`, `f7.test.ts`, `x7.test.ts`, `x7-un-espace.test.ts`,
`r5n7.test.ts`, `cf-e1a7.unit.test.ts`, `patch-e1a7.py`. Sorties : `sorties-v7-tete-5b755ca9.txt`,
`sorties-x7-unit7-tete-5b755ca9.txt`, `sorties-unit7-tete-5b755ca9.txt`, `sorties-x7-unit7-e1a6.txt`,
`sorties-integ-{base,e1a6}.txt`, `sorties-unit-{base,e1a6}.txt`, `sorties-r5n7-{base,e1a6}.txt`,
`sorties-sondes-e1a7-final.txt`, `sorties-r5n7-5000-e1a7-final.txt`, `non-regression-e1a7-final.txt`,
`types-e1a7-final.txt`, `sorties-sondes-e1d7-final.txt`, `sorties-x7-un-espace-tete.txt`,
`comparaison-sondes-v5-v6-*.txt`, `chevauchements-M.txt`, le premier passage dans `premier-passage-c502f493/` et le
dernier dans `tete-a0d77cd4/`.
Écarts : `v7-sur-tete.diff`, `v7-sur-v6.diff`. Tout dans `…/scratchpad/conception/v4/sondes-connecteurs-familles-v7/`.

**K1 — U7** (deux postes, point réel ; référence inconnue écrite par B ; politique sur A) :

```
tete U2 run A : {"applied":true,"reasons":[]} ; lignes 3 et 4 new_in_file/create (« Référence « A-3 » inconnue pour ce type … », « Réécriture … »)
tete U2 A : [["A-1","Avant équipe"],["A-2","Ligne de Bob"],["A-3","Objet ordinaire de Bob"]] ; fichier A-1 / A-2 Ligne de Bob / A-3 Objet ordinaire de Bob
tete U4 analyse de B : lignes 3 et 4 linked/update, allowed [] ; U4 objet ordinaire de Bob sur B : {"ref":"A-2","title":"Ligne de Bob"} ; historique : [["created","Bob"],["updated","Bob"]]
tete U3 et U5 A : … ["A-3","Objet ordinaire de Bob"],["A-4","Objet ordinaire de Bob"] (doublon)
e1a7g U2 run A : {"applied":false,"reasons":["Rien n’est écrit : 2 ligne(s) signalée(s) attendent votre choix ou une correction du fichier (ligne 3, ligne 4). Ouvrez « Analyser la synchronisation » pour choisir."]}
e1a7g U2 A : [["A-1","Avant équipe"]] ; fichier inchangé ; U3 A : [["A-1","Avant équipe"],["A-2","Objet ordinaire de Bob"]]
e1a7g U4 objet ordinaire de Bob sur B : {"ref":"A-2","title":"Objet ordinaire de Bob"} ; historique : [["created","Bob"]]
e1a7g U5 : ligne 3 new_in_file/signal keep|create ; ligne 4 matched/signal keep|link ; A sans doublon
```

`e1a6` : comme `tete` (U7 rouge : `applied: true`).

**K2 — EU7, X7, X7-un-espace** :

```
tete EU2 espace 2 : [["A-1","Premier"],["A-2","Ligne de Camille"],["A-3","Objet de Camille"]] ; EU3 objet de Camille : {"ref":"A-2","title":"Ligne de Camille"}
e1a7g EU2 espace 2 : [["A-1","Premier"]] ; fichier inchangé ; EU3 objet de Camille : {"ref":"A-2","title":"Objet de Camille"}
tete X1-D : D-1 créé (première synchronisation de l'espace 2) ; X2-A : A-2 créé ; X2-D : D-2 ; X3-A : A-3 ; X3-D : D-3 ; « X7 objets créés au total : 6 »
e1a6 : « X7 objets créés au total : 6 » ; premier prototype v7 (préfixe du type seul) : 6
e1a7g X1-D : D-1 créé à la confirmation (chemin 4) ; X2-A analyse : [[2,"new_in_file","signal","keep|create"],[null,"missing_in_file","signal",…]] ; « X7 objets créés au total : 2 »
tete X7-un-espace seconde connexion : [{"message":"Ce fichier est déjà utilisé par la connexion « Actions » : un fichier n’appartient qu’à une connexion."}]
```

**K3 — Unitaires `cf-e1a7.unit.test.ts`** (`[ligne, genre, état, référence, objet, fichier, lien, décision, choix]`) :

```
e1a7g U-I4 [[2,"linked","unchanged","A-1",…],[3,"new_in_file","signal",null,null,null,null,"keep","keep|create"],[4,"new_in_file","signal",…,"keep","keep|create"]]
e1a7g U-I5 [3,"new_in_file","create",null,"create","fill","fromItem","create","keep|create"] « Ligne 3 créée par votre choix. … »
e1a7g U-I6 lignes « T-9 », « A-03 », « PROJ-12 » : create|skip, création par défaut (témoin, vert partout)
e1a7g U-I7 (première synchronisation) [2,"new_in_file","create",…,"create|skip"] « Première synchronisation : la référence A-3 a la forme … »
e1a7g U-I8 [3,"new_in_file","signal",…,"keep","keep|create"] « … D-4 : elle a la forme des références du type « Décision », pas de ce type (« Action ») … »
e1a7g U-Pol7 filet : {"allowed":false,"reasons":["1 création(s) pour une référence inconnue ici, …"]} ; signalées : « Rien n’est écrit : 2 ligne(s) signalée(s) … (ligne 3, ligne 4) … » ; sans ligne signalée : « Rien à synchroniser. » ; création ordinaire : allowed
e1a7g U-R4n n=4997 : plan 137 à 203 ms ; réécritures retenues 4997 ; ligne 3 : « … La ligne 4 ne peut pas non plus être réécrite : la ligne à corriger est la ligne 5000. »
e1a7g U-R5n n=4998 : contrôle 15 à 27 ms ; erreurs 2 (lignes 3 et 5001) ; créations 4997 ; ligne 3 : « … figure aujourd’hui à la ligne 4 du fichier, que cette application crée ou réécrit : rien n’est créé pour cette ligne cette fois. Relancez l’analyse après l’application. »
e1a6 U-R4n : plan 4 546 à 6 095 ms ; message sans ligne d'origine ; U-R5n : settleCreations absente
tete et e1a6 : unitaires 7 rouges sur 8 (I6 vert, témoin), X7 rouge ; base (version à 7 essais, sans I8) : 6 rouges sur 7
```

**K4 — R5n7** (service, un poste, rôle « Partiel », dernière ligne refusée à la simulation) :

```
base  n=400 : 280 ms ; 400 créations ; 1 erreur (ligne 403) → doublon A-401 écrit ; n=4998 : 2 913 ms, doublon écrit
tete  n=400 : 319 ms ; même comportement
e1a6  n=25 : 190 ms, 26 erreurs ; n=400 : 17 541 ms, 401 erreurs, chaque motif renvoie à la ligne suivante
e1a7g n=25  sans choix : 13 ms ; 1 erreur (ligne 3, « … qui attend votre choix … ») ; 25 lignes signalées ; avec choix : 25 ms
e1a7g n=400 sans choix : 53 ms ; avec choix : 181 ms ; 2 erreurs (lignes 3, 403 ; ligne 3 : « … que cette application crée ou réécrit … ») ; 399 créations
e1a7g n=4998 sans choix : 328 ms ; 1 erreur ; 4 998 signalées ; avec 4 999 créations choisies : 1 184 ms ; 2 erreurs (lignes 3, 5001) ; 4 997 créations
arbre intermédiaire e1a7f (charge 8 à 9) : n=400 : 59 et 208 ms ; n=4998 : 487 et 1 670 ms
```

**K5 — Sondes v5 et v6 rejouées** : `e1a7g` donne les sorties de `e1a6` (lignes triées, identifiants et chemins
masqués), sauf le texte du motif de R5 (C3, C4, C5, F1, F2, F3) et la sonde S (ligne 3 « à revoir » par R3 d ; S2 et
S3 : objets `[["A-1","Premier"]]`, fichier inchangé, ligne 4 en erreur). Toutes vertes sur `e1a7g` et `e1d7g`.

**K6 — Non-régression, types, CF-E1b** :

```
e1a7g (5b755ca9) : Test Files 98 passed (98) ; Tests 745 passed (745) ; toutes les sondes : 25 fichiers, 46 essais verts
premier passage e1a7 (c502f493) : 744 passed, EC-58 « Test timed out in 20000ms » (charge 15 à 18) ; seul : vert 10 487 ms (base 10 196 ms)
tsc -p tsconfig.node.json et tsconfig.web.json sur e1a7g : 0 erreur hors tests/integration/sondes/ (5 erreurs des gabarits de sonde)
e1d7g : Test Files 22 passed (22) ; Tests 40 passed (40) ; R4 analyse permise ; Z4 objet de Camille {"ref":"A-2","title":"Créé sur A (X)"}
```

**K7 — Premier passage, à `c502f493`** : un premier prototype limitait R3 d au préfixe du type. U7, EU7, Q7, F7, R5n7,
R4n, R5n y étaient verts ; X7 a montré qu'il ne suffisait pas (six objets en trois tours). R3 d a été étendue aux
préfixes de tous les types de la méthode, puis tout a été rejoué à `5b755ca9` (K1 à K6).

**K8 — Dernier passage, à `a0d77cd4`** (`/dev/shm/cf-v7-revision2/` ; sorties dans `tete-a0d77cd4/`) :

```
e1a7 (v7) : toutes les sondes : Test Files 25 passed (25) ; Tests 46 passed (46)
e1d7 (v7 et CF-E1b) : Test Files 25 passed (25) ; Tests 46 passed (46) ; R4 analyse après réalignement : problèmes [] ; Z4 objet de Camille sur B {"ref":"A-2","title":"Créé sur A (X)"}
tete : Tests 15 failed | 3 passed (18) : U7, EU7, Q7, F7, X7, P6, E6, R5n7 (n=400) et I4, I5, I7, I8, Pol7, R4n, R5n rouges ; I6, annexe A (constat), X7-un-espace verts
e1a7, non-régression : Test Files 100 passed (100) ; Tests 762 passed (762)
tsc -p tsconfig.node.json et tsconfig.web.json sur e1a7 : 0 erreur hors tests/integration/sondes/ (5 au total, gabarits de sonde)
```

---

## 8. Réponses à la relecture

### 8.1 Relectures précédentes — rappel

- v1 : défauts 1 et 3 à 11 traités (extensibilité, mode équipe, données gardées, budget mémoire, P-8, relecture et
  empreinte, versions des descripteurs, Windows et hors ligne) ; défaut 2 corrigé en v3.
- v2 : défauts 1 à 7 traités en v3.
- v3 : défaut majeur 2 (sens des sources) corrigé en v4, confirmé. Défauts mineurs 3 à 8 traités en v4, confirmés.
  Défaut majeur 1 (rattachement par référence) traité en partie en v4, puis en v5.
- v4 : défaut majeur 1 (CF-E1a v4 ne fermait pas le rattachement ; Z) corrigé en v5 (R1 à R8), confirmé par la
  relecture de la v5 (Z, H1, C, S, D rejoués ; 254 essais verts) ; défauts mineurs 2 à 4 corrigés, confirmés.
- v5 : défaut majeur 1 (rapprochement par référence d'un autre objet ; P et Q) corrigé en v6 pour ce qu'il visait,
  confirmé par la relecture de la v6 (patch rejoué, P6, Q6, E6, F6, M6, unitaires) ; défaut mineur 2 (clés fixes)
  corrigé en v6, confirmé. Ci-dessous (§8.2), la réponse de la v6, gardée telle quelle.

### 8.2 Cinquième relecture (v5)

Réponse écrite en v6, gardée telle quelle. Deux de ses mesures sont remplacées en v7 (§8.3) : « R5 jusqu'à stabilité »
devient R5 borné ; les estimations sont refaites.

**Défaut 1 (majeur) — le rattachement par référence d'un autre objet (R3) reste ouvert par le chemin le plus courant en
équipe, et s'applique sans confirmation sous une politique.** **Juste, et plus large que dit.**

- Vérifié [V, annexe J] :
  - P et Q rejoués tels quels à `c502f493` : mêmes sorties qu'en relecture, sur `base` comme sur `e1da`.
  - Cause dans le code : `unlinkedByRef` et le rapprochement par référence sans choix (`spreadsheet.ts:364, 382-388`) ;
    `first_synchronisation` ne regarde que `a.first` (`policy.ts:33-34`) ; `policyVerdict` ne compte pas la ligne
    (l. 57-69).
  - Messages faux : l. 678 (condition sans `first`) et, en plus de ce que dit la relecture, la note de champ
    l. 616-618 (« Première synchronisation : le fichier est maître de ce champ. », vue dans E6).
  - Plus large : le même écrasement a lieu **en mode individuel** quand deux espaces partagent un fichier (sonde
    nouvelle E6). Et la **première synchronisation** d'un poste sur un fichier déjà écrit par un autre poste fait de
    même à la confirmation (sonde nouvelle PP6).
- Réfuté en partie : « « voulue pour relier une ligne à la main », que rien ne source : `J-connecteurs.md:43-44` ne
  décrit que la première synchronisation ». Juste pour le motif : aucun texte ne dit « relier à la main » ; il est
  retiré. Mais la règle elle-même est écrite par J : « ensuite, une ligne n'est reconnue que par sa référence Project
  OS » (`spreadsheet.ts:16-18`) et C-J-8 (`J-connecteurs.md:251`, `unlinkedByRef`). Le §1.1 cite ces textes.
- Fait (CF-E1a v6, §2.11) :
  - (a) de la relecture → **R3 c** : un rapprochement choisi hors première synchronisation compte dans
    `first_synchronisation` (« premier rapprochement »). Écart avec la lettre : la correspondance est dans
    `policy.ts` (M), pas dans `sensitive-operations.ts` (COORD) : le contrat dit que « chaque consommateur garde sa
    correspondance » et la catégorie existe déjà ; aucune liste nouvelle (CH-39).
  - (b) → **R3 b**, dans **tous les modes** et pas seulement en équipe (preuve E6) : ligne « à revoir », rien d'écrit
    par défaut ; le choix explicite « Relier la ligne à cet objet » (décision additive `link`) garde le cas légitime
    (M6). Le point 11 de la v5 est donc tranché dans CF-E1a, comme choix technique de M (aucun texte du propriétaire ;
    « aucune valeur devinée », J:27 ; RC-04).
  - (c) → essais **P6 et Q6** avec attentes, rouges à la tête et avec `e1da`, verts avec `e1a6` ; plus E6 (rouge
    partout sauf `e1a6`), M6 (cas légitime) et PP6 (témoin).
  - (d) → faits de D-CF-6 réécrits (trois chemins, dont P et Q) ; §2.11 (règle et limites) ; §2.16 (intégrité) ;
    phrase nouvelle du bandeau CF-E0 pour le tableur (« Une référence écrite dans le fichier depuis un autre poste
    peut désigner ici un autre objet … ») ; messages des l. 386, 616-618 et 678 corrigés, et celui de la première
    synchronisation nomme l'objet et son auteur.
  - « Rien à synchroniser » corrigé pour une ligne reliée sur choix (sans quoi M6 l'aurait affiché).
  - Prototype `e1a6` : P6, Q6, E6, F6, M6 verts ; sondes v5 identiques à `e1da` ; 744 essais verts sur 745 (un délai
    sous charge, vert seul) ; types verts. CF-E1a passe à 0,8–1,2 et touche trois fichiers de plus (`policy.ts`,
    contrat, `labels.ts`), tous disjoints de CF-E0.
  - Reste, écrit comme limite et point ouvert technique (§2.11, §5 point 11) : la première synchronisation (PP6). Ce
    n'est pas un défaut ouvert par CF-E1a : la règle de l'import est inchangée, montrée, confirmée, jamais par
    politique.

**Défaut 2 (mineur) — clés fixes de R4 et R5 périmées après les annulations de la simulation ; R6 rejette chaque
application sans nommer de ligne.** **Juste.**

- Vérifié [V, annexe J5] : F rejoué à `c502f493` ; `e1da` : trois refus « La référence A-2 figurerait sur plusieurs
  lignes … », sans ligne nommée. Cause confirmée : les refus sont appliqués après le plan (`service.ts:1017-1026`) ;
  une ligne annulée garde sa clé actuelle, absente de `plan.fixedKeys`. Le code actuel (`base`) écrit, lui, deux
  lignes A-2 (constat du code actuel, ajouté aux constats).
- Fait :
  - R4 complété : une ligne annulée garde sa clé actuelle ; calcul extrait dans `settleReferences`, appelée par le
    plan et par le service ;
  - R5 jusqu'à stabilité : après chaque passe qui annule une ligne, R4 est recalculé, puis la simulation rejouée ;
  - essais **F6** (intégration ; rouge à la tête et avec `e1da`, vert avec `e1a6`) et **W-annulé** (unitaire, chaîne
    W avec une réécriture annulée) ajoutés aux critères de CF-E1a ;
  - §2.17 corrigé : le message dit quelle ligne corriger (F6) ; R6 ne nomme que la référence et ne sert que de filet.

**Autres corrections trouvées en révisant** :

- Tête `c502f493` (registre seulement) ; numéros du registre mis à jour (CH-78 : 509 ; CH-86 : 517).
- Chantiers en cours cités comme dépendances, sans les reconcevoir : `sync-finance-portefeuille` (T6),
  `realign-magasin-sauvegardes` et le chantier du constat CS-1 avant CF8 (`sync/**`) ; rejeu des essais de CF-E1b
  après `fuites-preparation-divergences` et `realign-magasin-sauvegardes` ; `fuites-message-fournisseur` sans recouvrement
  avec CF-R (`providers/http.ts` hors de son périmètre).
- P-8 refait (24 branches, aucune correspondance) ; arbres de travail actuels listés ; contrôle des chevauchements
  rejoué (même verdict).
- Estimations refaites : sans décision 5,8 à 8,8 ; six familles 7,6 à 11,0 (8,2 à 12,3 avec CF-T en B2) ; ensemble
  recommandé 16,2 à 25,9.
- Aucune décision métier n'est prise : les règles R3 b et R3 c sont des choix techniques de M, réversibles. Les douze
  décisions restent ouvertes.

### 8.3 Sixième relecture (v6)

**Défaut 1 (majeur) — le cas « même fichier relié depuis deux postes, ou depuis deux espaces » reste ouvert par une
référence écrite ailleurs et inconnue ici.** **Juste, et un peu plus large que dit.**

- Vérifié [V, annexe K1, K2] :
  - U6 et EU6 rejoués avec attentes (U7, EU7) : sorties de la relecture retrouvées sur `base` (`c502f493`), `tete`
    (`5b755ca9`) et `e1a6`. U7 : `applied: true, reasons: []` sur A ; références réécrites en croix ; sur B, lignes
    `linked/update`, `allowed: []`, aucun avertissement ; objet de Bob « Ligne de Bob » sur B seulement, historique
    `created` puis `updated` ; doublon sur A (A-3 local, A-4 reçu). EU7 : « Objet de Camille » → « Ligne de Camille ».
  - Cause dans le code : une référence inconnue fait une ligne nouvelle, créée par défaut (`spreadsheet.ts:389`,
    `newFileRow` l. 778-779) et réécrite (l. 796-798) ; le lien est rangé par sa clé (`row_key`, `service.ts:1432-1433` ;
    `linkByKey`, l. 318). Rien ne distingue une référence Project OS écrite ailleurs d'un identifiant d'un autre outil.
  - Les affirmations citées étaient fausses ou incomplètes : §0 et faits de D-CF-6 (trois chemins seulement) ; §2.16
    (« n'est rapprochée que de l'objet de son lien » : vrai à la lettre, mais le lien désigne une ligne réécrite) ;
    §2.11 « Pourquoi tous les modes » ; phrase du bandeau (« ligne rapprochée par sa référence » seulement ; aucun
    bandeau en individuel) ; CF8, points 5 et 9.
  - Plus large : deux espaces qui relient le même fichier pour des types différents (actions et décisions) recréent un
    objet à chaque tour, par défaut (sonde nouvelle X7 : six objets en trois tours). Avec la règle proposée par la
    relecture (préfixe du type seul), X7 reste ouvert (premier prototype, K7). Dans un même espace, le cas n'existe
    pas : un fichier n'appartient qu'à une connexion active (`service.ts:650-657`, sonde X7-un-espace).
- Fait (CF-E1a v7, §2.11), sans décision du propriétaire (choix technique de M, même fondement que R3 b : J:27 et
  RC-04) :
  - **R3 d** : hors première synchronisation, une référence de forme `<préfixe>-<n>`, où le préfixe est celui d'un type
    de la méthode, sans objet disponible de ce type ici, n'est pas créée par défaut : « à revoir », choix explicite
    `create`, jamais par politique (filet ajouté à `policyVerdict`). Une clé vide ou d'une autre forme garde le
    comportement actuel (provenance ; essai témoin I6) ;
  - première synchronisation : création inchangée, avec un avertissement nouveau (R3 f ; témoin I7) ;
  - essais **U7, EU7, X7, X7-un-espace**, plus I4, I5, I7, I8 : rouges à la tête et avec `e1a6`, verts avec `e1a7g` ;
  - faits de D-CF-6 réécrits (quatre chemins) ; §0, §1.2, §1.4, §1.5, §1.10, §2.11 (R3 d, « Pourquoi tous les modes »,
    « Pourquoi la forme », « Pourquoi les préfixes de tous les types »), §2.16 (intégrité réécrite : la protection est
    chez celui qui écrit) ;
  - phrase du bandeau CF-E0 réécrite (« peut désigner ici un autre objet, ou aucun … créer son objet remplace sa
    référence … ») ; en individuel, le message de ligne porte l'information (dit au §1.4 et au §2.11) ;
  - CF8 : point 5 (une référence donnée par le point reste inconnue tant que l'objet n'est pas reçu : R3 d, puis R3 b)
    et point 9 (U7 inversée) ;
  - §2.15 : postes ou espaces à des versions différentes sur un même fichier, limite écrite et point ouvert 15.
- Coût écrit : un outil tiers dont les identifiants ont la forme préfixe-n demande un choix par ligne nouvelle
  (§2.17 ; §5, point 16).

**Défaut 2 (majeur) — R5 « jusqu'à stabilité » a un coût quadratique dans le processus principal.** **Juste, et vrai
aussi de R4.**

- Vérifié [V, annexe K4, K3] : R5n rejoué (R5n7) : `e1a6`, 400 lignes, 17,5 s et 401 lignes en erreur, chaque motif
  renvoyant à la ligne suivante. En plus de la relecture : le calcul de R4 de la v6 (`settleReferences`) refaisait une
  passe complète par ligne retenue ; sur une chaîne de 4 997 réécritures (R4n), le plan seul prend 4,5 à 6,1 s, et le
  motif renvoie lui aussi à la ligne voisine.
- Fait (§2.11, R4 et R5) :
  - R5 borné : **une seule simulation** des écritures du noyau par analyse ; elle rend aussi la référence obtenue par
    chaque création. Puis `settleCreations`, sans réécrire en base, compare les références prévues aux **clés
    actuelles** du fichier : une création annulée garde une clé déjà comptée, donc aucune cascade ; un seul passage.
    C'est la première correction proposée par la relecture ;
  - R4 linéaire (liste de travail, chaque réécriture retenue au plus une fois) ; le motif nomme la **ligne d'origine**
    d'une cascade (« la ligne à corriger est la ligne 5000 ») ;
  - motif de R5 vrai dans tous les cas : la ligne nommée porte la référence, et le motif est écrit après le recalcul
    de R4, selon l'état final de cette ligne : « Décidez d'abord de la ligne 4 … » (ligne « à revoir ») ; « Relancez
    l'analyse après l'application » (ligne créée ou réécrite par la même application) ; sinon le texte de la v6,
    « Retirez ou corrigez la ligne 4, puis relancez l'analyse » ;
  - essais **R5n7** (service, 5 000 lignes, sans choix et avec 4 999 créations choisies, durée bornée à 30 s, motifs
    attendus), **R4n** et **R5n** (pur, 5 000 lignes, durées bornées) : rouges avec `e1a6`, verts avec `e1a7g` (0,33 à
    0,49 s et 1,18 à 1,67 s ; 0,14 à 0,21 s ; 15 à 27 ms) ;
  - §6 : la parade « au plus une simulation de plus par ligne annulée » est retirée ; §2.16 et §2.17 : bornes et
    motifs écrits.
- Limite écrite : la comparaison aux clés actuelles est prudente ; une création dont la référence prévue est celle d'une
  ligne réécrite par la même application attend l'analyse suivante (§2.17).

**Défaut 3 (mineur) — messages et limites autour de R3 b.** **Juste, les deux points.**

1. « Rien à synchroniser » sous politique alors qu'une ligne attend un choix : vérifié (Q7 sur `e1a6` : « Rien à
   synchroniser. ») ; c'est aussi le cas du code actuel avec une ligne disparue (`policy.ts:67`, `service.ts:1095`), et
   l'écran de confirmation dit « … sont à jour » (`SyncPanel.tsx:159`). Fait :
   - `policyVerdict` (CF-E1a) : quand rien n'est à écrire et que des lignes sont signalées, la raison les nomme
     (« Rien n'est écrit : 2 ligne(s) signalée(s) … (ligne 3, ligne 4) … ») ; essais Pol7 et Q7, U7 ; même règle pour
     R2 b et toute ligne `signal` ;
   - quand d'autres lignes s'appliquent, le compte rendu de la politique cite les lignes signalées, et l'écran de
     confirmation ne dit plus « à jour » : fonction `pendingRows` et deux messages dans CF-E0 (fichiers déjà tenus par
     CF-E0 ; vrai avant et après CF-E1a) ; essais `connectors-lignes-signalees.test.ts` et `.spec.ts`. Pas de champ
     nouveau au contrat : `ConnectorPolicyRun.analysis` existe.
2. Limite PP6 : vérifié (`compareRow`, `spreadsheet.ts:669` : `allowed: []`). Écrit au §1.5 (PP6), au §2.11 (Ce que la
   règle ne change pas), au §2.17 et au §5, point 11, avec trois options et une recommandation (proposer « Ne rien
   faire » à la première synchronisation, défaut inchangé).

**Autres corrections trouvées en révisant** :

- Tête `a0d77cd4` : cinq commits arrivés pendant la révision, aucun sur les connecteurs ; tous les essais rejoués à
  `5b755ca9`, puis à `a0d77cd4` (K8) ; numéros du registre mis à jour (CH-39 : 528 ; CH-78 : 536 ; CH-86 : 544 ;
  `acces-resume-projet` : 387-393) ; `projectOfEntity` à `access/service.ts:293` ; `sync/service.ts:2965,3009` pour le
  poste ancien de CF8.
- Chantiers : la consigne de la tâche donnait en cours `sync-finance-portefeuille`, `fuites-preparation-divergences`,
  `realign-magasin-sauvegardes` et `fuites-message-fournisseur`. À `a0d77cd4`, les quatre sont intégrés
  (`5b755ca9`, `f12c67eb`, `90850a5c`). Le chantier du constat CS-1 est lancé (`realign-copie-chaque-cycle`), ainsi que
  `fuites-historique-listes`. CF8 n'attend plus que le premier ; CF-E1b rejoue ses essais après les deux. Aucun ne
  touche les fichiers de CF-E1a ou de CF-E0.
- §2.11, Coût de R3 b : la v6 citait « deuxième connexion sur le même fichier ». Dans un même espace, c'est impossible
  tant que la première est active (`service.ts:650-657`) ; après son retrait, c'est une première synchronisation.
  Corrigé.
- Sonde S : avec R3 d, la ligne « A-2 ; Ligne ignorée » n'est plus créée par défaut ; écrit au §1.4 et en K5.
- Estimations refaites : sans décision 6,1 à 9,1 ; six familles 7,9 à 11,3 (8,5 à 12,6 avec CF-T en B2) ; ensemble
  recommandé 16,5 à 26,2.
- Aucune décision métier n'est prise : R3 d, R5 borné et les raisons de la politique sont des choix techniques de M,
  réversibles. Les douze décisions restent ouvertes.


## Annexe — dernière relecture d'architecte (2026-10-17)

Verdict : non approuvée.

- **major** — Le chemin 3 (référence écrite ailleurs, inconnue ici, créée par défaut et par politique, cellule réécrite) n'est fermé que si les deux espaces ont la même méthode. Il reste ouvert entre deux espaces dont les méthodes ont des préfixes différents, ce que la fiche ne dit nulle part. Cause : R3 d construit sa forme « Project OS » à partir des seuls préfixes de la méthode locale (`refShape`, `def.objectTypes[].refPrefix`, patch-e1a7.py). Une référence écrite par un espace qui utilise une autre méthode est donc traitée comme l'identifiant d'un autre outil (R3 e) : création par défaut, cellule réécrite, et cela aussi par politique, puisque le filet de `policyVerdict` exige `allowed.includes('keep')`. Sondes de relecture rejouées sur la tête `a0d77cd4` et sur CF-E1a v7 (patch identique à `v7-sur-tete.diff`), rouges dans les deux arbres. (a) X7m cas 4, deux méthodes fournies : l'espace 1 utilise « phases », type Livrable (L) ; l'espace 2 utilise « simple », type Action (A). La politique de l'espace 2 (toProject, toFile, createItems) rend `connectors.run` → `applied: true, reasons: []`. Elle crée « Premier » et « Objet de Camille » à partir des lignes L-1 et L-2 de l'espace 1 et réécrit leurs références (fichier : A-2, A-1, A-3). Dans l'espace 1, les objets L-1 et L-2 deviennent « disparus du fichier », avec « Supprimer l'objet » parmi les choix, et les trois lignes sont « à revoir ». (b) X7m cas 3 : même résultat sous politique avec une méthode importée par `methods.importDefinition` (T, J, K) face à « simple ». (c) X7m cas 1, même type Action des deux côtés, méthode importée face à « simple » : 6 objets en 3 tours par défaut, exactement la boucle X7 que la fiche dit fermée. Affirmations fausses ou trop larges qui en découlent : §0 (« chemins 1 à 3 fermés … X7 ») ; §1.3 (« seule la forme (préfixe d'un type de la méthode, tiret, nombre) les sépare ») ; §2.11 « Pourquoi les préfixes de tous les types » et « Pourquoi tous les modes » ; §2.16 (« un poste ne réécrit jamais par défaut ni par politique une référence de forme Project OS qu'il ne connaît pas ») ; faits de D-CF-6 (« ferme les chemins 1 à 3 »), donc présentés faux au propriétaire ; critère « Terminé » de CF-E1a ; §6. Le §2.17 ne contient pas cette limite et aucun essai prévu ne la couvre. Correction attendue, choix technique de M sans décision du propriétaire : au minimum, fermer la voie de la politique. Hors première synchronisation, toute création `new_in_file` dont la cellule porte un identifiant non vide qui serait réécrit doit donner une raison « à confirmer » dans `policyVerdict`. Le défaut sous confirmation ne change pas, et le témoin I6 reste valable. Il faut aussi écrire la limite qui reste sous confirmation (création montrée avec « Réécriture … »), ajouter les essais X7m (cas 3 et 4 rouges à la tête et avec la v7) et corriger les phrases citées et les faits de D-CF-6. Il faut enfin envisager le réglage du §5, point 16. Sources et sorties : …/scratchpad/relecture-cf-v7/x7m.test.ts, sorties-x7m-tete.txt, sorties-x7m-e1a7.txt.
- **minor** — Défaut mineur 3.1 traité seulement pour les lignes `signal` ; les lignes en erreur restent masquées sous politique, et CF-E1a en ajoute (création annulée par R5, doublon R2 a). `run` applique dès que `policyVerdict` n'a aucune raison : `nothingToDo` est faux à cause de la ligne en erreur, et `policyVerdict` ne regarde pas les erreurs. Sonde U7b (U7 prolongée, CF-E1a v7) : Camille ajoute une ligne sans référence. Sa création est annulée par R5 (« La référence A-3 … figure déjà à la ligne 3 du fichier, qui attend votre choix … Décidez d'abord de la ligne 3 »). Pourtant `connectors.run` rend `applied: true, reasons: []`, rien n'est écrit, et l'écran dirait « Synchronisation appliquée selon la politique : 0 ligne(s) … » (`ConnectionAccess.tsx:160-163`). Le `pendingRows` de CF-E0 ne compte que les lignes `signal` : la ligne de Camille n'est citée nulle part. Correction : compter aussi les lignes `error` dans `pendingRows`, dans le compte rendu de la politique et dans la raison « Rien n'est écrit » ; ajouter le cas à `connectors-lignes-signalees.spec.ts`.
- **minor** — En équipe, avant CF8, le §2.11 (« Pourquoi un choix et pas un refus ») affirme : « une ligne écrite par un autre poste désigne un objet qui arrivera par la synchronisation ; après réception, la ligne devient un rapprochement par référence ». C'est faux pour un objet créé par le connecteur de l'autre poste : il reste local (E1) et n'arrive jamais. U7 le montre déjà (la ligne 3 reste « à revoir »). De plus, comme les compteurs des postes suivent le point, cette ligne bloque sur l'autre poste la création suivante dont la référence prévue est la sienne (U7b : nouvelle ligne de Camille en erreur). Le motif de R5 propose alors « créer ou relier son objet », alors que relier est impossible. Cette conséquence manque au §2.17 et à la description de l'option A de D-CF-6. Correction : écrire la limite, ne pas proposer « relier » quand aucun objet ne porte la référence, et compléter les faits de D-CF-6. Sources : …/scratchpad/relecture-cf-v7/u7b.test.ts, sorties-u7b-e1a7.txt.
