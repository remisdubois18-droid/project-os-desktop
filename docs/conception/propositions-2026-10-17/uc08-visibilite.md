> **Proposition de conception, version 19, rédigée le 2026-10-24** dans la session UC08. Elle succède à la v18 (`1dd06a78`), non
> approuvée par sa relecture hostile (2 bloquants, 12 majeurs, 15 mineurs ; rapport hors dépôt `…/scratchpad/v18/relecture-v18.md`).
> Le propriétaire a décidé **UC08-V18-SUITE** (`docs/DECISIONS.md` l. 223) : « Fuites d'abord + un tour (Recommandé) » — les fuites
> déjà validées (LIRE et la fuite de l'historique) se construisent tout de suite ; la proposition de grille est corrigée et relue une
> fois de plus ; **aucune grille n'est construite avant que la relecture l'approuve et que la coordination valide le format**.
> Statut : **à relire (v19, dernier tour accordé par UC08-V18-SUITE)**. Branche `claude/chantier-uc08-visibilite`, tête **`5b62df41`**
> (poussée ; REGEN y est tirée ; la session a depuis commité un brouillon de cette fiche, `96e57bcf`, seul changement) ; assemblage
> de coordination lu : `origin/claude/cool-curie-c6snmd` **`70102898`**. Seul ce fichier
> est modifié, sans commit ; aucun code du dépôt n'est changé. Sondes dans un arbre détaché de `5b62df41` sous `/dev/shm/uc08v19/`
> (`node_modules` relié), retiré ensuite ; scripts et sorties sous
> `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v19/` (hors dépôt).

**Légende.** **[V]** vérifié (fichier:ligne à `5b62df41`, commande ou sonde nommée) ; **[D]** décision du propriétaire, citée mot pour
mot ; **[C]** choix de la coordination (réversible) ; **[H]** hypothèse ; **[P]** proposition de cette conception ; **[O]** point ouvert.

# Fiche de conception `uc08-visibilite`, version 19 : UC-08 et UC-36, la grille des droits fait foi

## 0. Synthèse

1. **Fuites d'abord** [D UC08-V18-SUITE]. **LIRE** (pour modifier, il faut voir ; refus de service vidé, M8) et **HIST** (`history.list`
   filtré par la lecture de chaque élément, D-SEC-5) sont en construction par un autre agent ; **REGEN** est approuvée au second tour
   et tirée sur la branche (`5b62df41`), ses finitions `uc08-REGEN-f` sont commitées dans leur arbre (`ba3586e3`), à relire ; **ACCEPT**, refusée au premier tour, est en
   finitions. Nouvelle tranche de fuite **LST** : `items.list` et `links.list` filtrés objet par objet. La sonde S1 montre que la fuite
   existe **aujourd'hui, sans la grille** : un rôle fait de groupes seulement lit par `links.list` l'identifiant d'un élément qu'il ne
   lit pas ; avec une permission avancée, `items.list` et l'export d'une vue rendent tout (§1.4).
2. **Format de la grille révisé** (§2.2), sans rien construire : 22 lignes qui couvrent les 304 capacités précisées (table A
   groupe × nature, table B de 46 exceptions, vérifiées par script) ; aucune extension d'`AccessScope` ni d'`AccessPermission` ; la
   grille est développée en permissions ordinaires à la lecture de l'état d'accès ; « seulement ce qui le concerne » est une règle
   que le code ancien refuse toujours ; listes compilées sans condition et filtrées objet par objet ; les cinq modèles actuels gardent
   leurs écritures, sauf ce que des décisions changent.
3. **Tranches dans l'ordre** (§3.12) : LIRE → HIST → LST (file d'`access/service.ts`) ; REGEN-f ; ACCEPT ; puis RJ, PW, G4a, FIP-a ;
   la grille seulement après l'approbation de cette relecture, la validation du format (C-34) et celle du chiffrage (§4.4) : G0 → G1a →
   G1b → G1c → G2 → G3 → G4b ; G1r-b après l'écriture depuis une copie (SD) ; enfin T1, T2.
4. **Questions au propriétaire** : aucune nouvelle. Une validation déjà prévue par le plan de reprise (chiffrage, (e) 4) est écrite
   prête à poser au §4.4, pour après l'approbation de la relecture.

## 1. État réel vérifié

### 1.1 Décisions qui font cette version

Revue du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`, lignes citées ; reprises dans `docs/DECISIONS.md`, section « Revue complète ») :

| Id | Réponse du propriétaire (mot pour mot) | Lecture de la coordination |
|---|---|---|
| REV-DR-3 (l. 15) | « Grille simple + mode personnalisation qui permet de modifier la grille simple afin qu'elle réponde a notre besoin et donc ajouter ou supprimer des éléments, role, etc ... » | grille par domaine Aucun / Voir / Modifier + « seulement ce qui le concerne » ; l'administrateur modifie la grille (lignes, rôles) |
| REV-DR-4 (l. 16) | « il faut laisser la possibilité a l'administrateur de modifier,créer ou supprimer un rôle pré-définie,Intervenant,Secrétaire de comité,Direction / lecture synthèse,Gestionnaire financier » | neuf modèles |
| REV-DR-6 (l. 31), REV-DR-7 (l. 32) | « Depuis son propre PC (Recommandé) » ; « Oui, en priorité (Recommandé) » | le serveur commun vérifie ; écriture depuis une copie : SD |
| REV-DR-8 (l. 45) | « Oui, partout (Recommandé) » | grille, personnalisation, serveur, génération, IA |
| REV-DR-9 (l. 46) | « La grille fait foi partout (Recommandé) » : […] en v1, l'IA ne travaille pas sur une copie partielle ; coût à chiffrer | plus de lecture seule à part |
| REV-DR-10 (l. 47) | « Ses éléments, réunions, documents liés (Recommandé) » : faire avancer (champs, état, nouvelle version d'un document lié) sans créer ni supprimer | — |
| REV-DR-11 (l. 48) | « Ligne à part, règle par domaine (Recommandé) » : ligne « Importer et connecteurs », fermée par défaut sauf Administrateur et Responsable de projet ; ne crée rien dans un domaine qu'on ne voit pas en entier | — |
| REV-DR-12 (l. 49) | « Tout acter tel quel (Recommandé) » | (a) trois modes et demande d'accès abandonnés ; (b) message clair sur le PC d'un collègue ; (c) CDC partiel reporté ; (d) brouillon du compte rendu lisible de qui voit les réunions ; (e) invité réunion par réunion ; (f) connexions réservées à l'administrateur ; (g) l'assistant Administration n'aide ni à régler la grille ni les rôles (`droits-themes` l. 436) ; (h) pas de droits par champ |
| REV-RE-1, 2, 5 (l. 95, 96, 105) | « tout doit être géré avec les droits et les profils » ; « Ligne à part (Recommandé) » ; « Tout acter (Recommandé) » | accepter = « Valider » ou « Modifier » sur le domaine créé ; Enregistrer et transcrire : ligne à part ; publier = Modifier sur les réunions ; notice, conservation, partage = ligne administrateur |
| REV-PI-1, 2, 5 (l. 114, 115, 118) | « Case « Valider » sur la ligne Phases (Recommandé) » ; « Suit la grille + Direction voit les chiffres (Recommandé) » ; « Tout acter (Recommandé) » | jalon, clôture, réouverture ; (b) boutons absents ; (d) valider, clôturer, photographier exige de tout voir |
| REV-DE-3 (l. 138) | « Tout acter (Recommandé) » | (a) sauvegarde, export, restauration à l'administrateur, « Vérifier une sauvegarde reste ouvert à tous » (`domaine-A` l. 435-436) ; (b) « Léa, responsable de « Travaux », crée « Travaux 2 » et en devient responsable » (l. 438-441) |
| REV-ST-2 (l. 148) | « il faut laisser le choix mais de base suit tes recommandation » | Voir pour tous, Modifier (brouillons, packs) pour le Responsable, publier, déprécier et importer pour l'Administrateur |
| REV-DO-1 (l. 159), REV-DO-3 (l. 161) | « Admin et Responsable, réglable (Recommandé) » ; « Tout acter (Recommandé) » | « Modifier » (publier compris) pour Administrateur et Responsable, « Voir » pour les autres (`domaine-D` l. 240-241) ; (a) générer exige de tout voir ; (b) Carla dépose sans régénérer ni archiver ; (c) fichier = Documents, dossier = Import |
| REV-IA-3 (l. 172), REV-IA-5 (l. 174) | « Le Journal suit la grille (Recommandé) » ; « Tout acter (Recommandé) » | (b) relier un projet à un fichier de son PC = ligne Import ; régler une connexion à un serveur = administrateur (`domaine-F` l. 361-366) ; (c) « Utilisation de l'IA » ouverte par défaut à Admin et Responsable, fermée pour les sept autres |
| **UC08-V18-SUITE** (`DECISIONS.md` l. 223, 2026-10-23) | « Fuites d'abord + un tour (Recommandé) » : « Je construis tout de suite les fuites déjà validées (LIRE, et la fuite de l'historique), et je corrige la proposition de grille avec un tour de relecture de plus. Aucune grille n'est construite avant que la relecture l'approuve et que la coordination valide le format. » | ce tour est le dernier |

**Anciennes décisions** : verdicts inchangés depuis la v18 (table de la v18 §1.1, vérifiée par sa relecture, §0) — D-UC08-2, Q-PART,
UC08-MOI-PARTIEL remplacées par REV-DR-9 ; UC08-SIMPLIFIER : cœur remplacé, « boucher toutes les fuites » reste en priorité ;
D-UC08-ACC, Q-VIS abandonnées ; Q-COPY, Q-ACC-W remplacées par REV-DR-6 ; UC08-DESIGNE-LIT, UC08-E1-LIRE réglées par REV-DR-8 ;
UC08-REGEN réglée par REV-DR-8 et REV-DO-3 (a) ; Q-RO-IA reportée ; UC08-RJ-TOUS, UC08-TRANSCRIRE, Q-RO-SH, UC08-TEST-ASSIST, Q-AP-ADM,
D-UC08-3, 5, 6, 7 (1), 8, I-3, D9, D-SD-8, Q-DOC, D5 (b) : restent valables.

### 1.2 Code existant (fichier:ligne à `5b62df41`)

Les sources sont celles de la coordination `4f14dcde`, plus REGEN : `git diff 4f14dcde 5b62df41 -- src tests` ne touche que
`documents/service.ts` et `tests/integration/acces-regeneration.test.ts` ; `git diff 20fc84d2 5b62df41 -- src tests` est vide (code
approuvé de REGEN) [V].

- **Catalogue** (`src/core/access/catalog.ts`, 689 lignes) : 365 capacités, dont 61 toujours permises et 304 précisées
  (`buildRules`, relevé `rules.json` de la relecture v18) ; `items.list` l. 182 (cible projet, type si une seule clé `typeKeys`),
  `links.*` l. 190-192, `proposals.accept` l. 202 ; `history.list` l. 206 ; `projects.list` l. 154 (`anyScope`) ; `projects.create`
  l. 157 (espace, sans `anyScope`) ; `meetings.updateAgendaPoint` à `rejectProposal` l. 247-260 en `entity()` ; `documents.inspectFile`
  l. 275 et `shell.openPath` l. 138 (cible fichier, `anyScope`) ; `portfolio.overview` l. 328 (espace, sans `anyScope`).
- **Modèles** (`src/core/access/presets.ts`, 65 lignes) : cinq préréglages l. 12-61 ; Responsable = toutes les lectures + toutes les
  écritures (natures) ; Contributeur l. 26-38 ; Valideur l. 39-54 (gestes précis) ; Observateur l. 55-60.
- **Décision** (`src/core/access/decision.ts`) : `scopeCovers` l. 52, `decide` l. 205 (une règle sans objet visé refuse ; `anyScope`
  accepte une permission sans règle de n'importe quelle portée pour une cible d'espace). **Condition** : `evaluateCondition`
  (`src/core/domain/conditions.ts` l. 78-141, opérations `all`, `any`, `not`, `filled`, comparaisons, `in`) ; schéma `ConditionSchema`
  (`src/core/contracts/method.ts` l. 107-127, union stricte). **Délégation** : `canDelegate` (`delegation.ts` l. 73).
- **Service d'accès** (`src/backend/modules/access/service.ts`, 3 333 lignes) : `load()` l. 553 (rôles lus tels quels, `toRole`
  l. 375) ; `authorizeServiceWrite` l. 600 ; `accountWritesInProject` l. 701 ; `accountReadsItem` l. 717 (sans les modules, utilisé par
  le point) ; `check()` l. 743 ; **`filterResult` l. 916-1089** : ni `items.list` ni `links.list` n'y ont de cas, la branche par
  défaut rend le résultat tel quel (l. 1086-1087) ; `itemReader` l. 1654 ; `readGranted` l. 1739 ; `readsAllLiveItems` l. 1582 ;
  `readsEveryItem` l. 1898 ; **`filterHistoryEvents` l. 1996-2021** : tout événement d'un projet est gardé dès que `history.list` y est
  accordé (l. 2005) ; `isReplacementEnd` l. 2147 ; garde du renommage « @moi » l. 2936.
- **Gestionnaires du noyau** (`core/handlers.ts`) : `itemsList` l. 77-93 (aucun filtre) ; `assertLinkKindCreatable` l. 135-143 : en
  équipe, `links.create` refuse le genre `produced_by` (`VALIDATION`, règle 1 d'E2).
- **Appels imbriqués** : `documents.exportView` lit les éléments par `ctx.app.call('items.list', …)` (`export-view.ts` l. 82) ; le
  courtier des extensions aussi (`extensions/broker.ts` l. 420). Les deux reçoivent le résultat après `filterResult`
  (`access/index.ts` l. 131-135).
- **Invités** : `guestsOf` (`meetings/guests.ts` l. 25-43) rend les participants de la réunion **et** des réunions dont l'objet est
  `produced_by` (l. 28) et dont la pièce jointe est l'identifiant (l. 29).
- **Portée reçue** (`access/reach.ts`) : `projectReach` l. 54-94 (`entire` dès « Lire un projet » sans règle, l. 62-66) ;
  `COPY_READ_METHODS` l. 155.
- **Concordance** (`sync/concordance.ts` l. 28-42) : empreinte de chaque ligne répliquée sur `SELECT *`, colonnes comprises.
- **REGEN** (`documents/service.ts`) : `regenerationSources` l. 1418 ; `assertReadsEveryUsedItem` l. 1461 ; appel avant `syncOne`
  l. 1842, ou dans la transaction l. 1897.
- **Écran et guides** : `src/renderer/features/access/**` ; cellule UC-08 de `docs/guide/etats.md` l. 16.

### 1.3 Fuites et manques ouverts

| N° | Constat | Preuve | Fermé par |
|---|---|---|---|
| E1, E1-b | Un compte qui écrit un élément sans le lire le modifie et reçoit l'élément entier (Wil, WilP, Wo) ; un refus d'écriture de service transmet les valeurs actuelles de l'élément (M8) | [V : sonde v18 ; relecture v18, `zz-rev18-lire`] | **LIRE** (en construction) |
| H | `history.list` garde tout événement d'un projet dès que l'historique y est accordé : un compte qui ne lit pas la décision reçoit son titre et sa description | [V : S4 v19, rôle fait de groupes ; relecture v18 B2 ; SEC sonde 2c] | **HIST** (en construction, D-SEC-5) |
| L | `items.list`, `links.list` et `baselines.list` (`changeId`) ne sont pas filtrés : `links.list` rend l'identifiant d'un élément illisible, y compris d'un projet que le compte ne lit pas (rôle fait de groupes) ; avec une permission « Lister les objets » plus large que « Lire un objet », la liste et l'export d'une vue rendent les éléments illisibles | [V : S1, S2 v19] | **LST** (nouvelle) |
| M1-h | `documents.generate` remplit le modèle avec ce que le compte ne lit pas | [V : sondes du tour 3] | **REGEN** (livrée sur la branche, `5b62df41`) |
| ACC | `meetings.acceptProposal` décidé sur la proposition : Max crée une action sans « Créer un objet » | [V : sonde v18] | **ACCEPT** (finitions) |
| J | Journal de l'espace (`backup.audit*`) non filtré | [V : SEC sonde 2c] | SEC-2c (zone SEC) |
| M1-g, M7, M9 | invités partiels (produits) ; invité sur le poste détenteur ; rejet en réunion par type ou objet | v17 | FIP-a, FIP-b ; T1g ; RJ |
| R | La portée reçue `entire` naît de « Lire un projet » seul : un PC reçoit des types que son compte ne lit pas | [V : `reach.ts` l. 62-66] | G1b pour les rôles à grille ; G1r-b pour tous, après l'écriture depuis une copie (SD) |
| G | Grille, neuf modèles et personnalisation absents | [V : `presets.ts`] | G0 à G4b |
| P | Guides écrits selon des décisions remplacées | [V : `etats.md` l. 16] | G4a |

### 1.4 Sondes exécutées

**Sondes v19** (arbre détaché de `5b62df41` ; essai `zz-uc08v19-sondes.test.ts`, garde de sonde `sonde-lst.py` sous `UC08_LST=1` ;
sorties `out-sans.txt`, `out-0.txt`, `out-1.txt`, `out-lst.txt`, `out-mut.txt`) [V] :

| Cas | Sans garde (tête) | Garde LST |
|---|---|---|
| **S1** Tia, rôle fait de groupes : Projets en lecture et Liens en lecture sur Travaux, Objets en lecture sur le type action de Travaux | `items.get` décision : refusé ; `items.list` sans type : refusé ; `items.list` type action : aucune décision ; **`links.list` rend l'identifiant de la décision illisible et celui d'une action du projet « Fermé », que Tia ne lit pas** (genres, auteur du lien) | les deux liens sont retirés |
| **S2** Wil, permission avancée « Lister les objets » sur l'espace, « Lire un objet » sur le type action, export de vue | **`items.list` rend SECRET-DEC, SECRET-D1, SECRET-ACTION, SECRET-A2** ; **`documents.exportView` (vue « décisions ») écrit un fichier qui contient SECRET-DEC** | liste : l'action seulement ; fichier sans la décision |
| **S3** Carla, Objets en lecture sous « @moi » | `items.list` refusé, avec ou sans type (règle sans objet) | — |
| **S4** Tia, Objets en lecture sur le type action, Historique en lecture | **`history.list` rend SECRET-DEC et SECRET-D1** (B2, avec un rôle d'aujourd'hui) | hors LST (HIST) |
| **S5** règle « le concerne » (forme du §2.2.2) lue par le code d'aujourd'hui | `access.createRole` accepté ; `items.get` et `items.update` de l'action qui nomme Carla refusés (moins de droits, jamais plus) ; listes refusées sans exception ; aperçu « partiel » ; délégation de « Objets » sans condition par un titulaire de la règle refusée, de la même règle accordée ; renommage du compte sans « toutes les capacités » refusé (la règle porte « @moi ») | — |
| **S5b** opération nouvelle `{ op: 'concerns' }` | refusée par le schéma de `createRole` ; écrite en base, **`items.get` lève une erreur interne** (« Le contrôle des droits a échoué ») | — |
| **S6** Carla participante de Copil ; action « SECRET-PROD » créée par une proposition acceptée en réunion | **`guestsOf(action)` contient Carla**, qui n'y est pas nommée ; `links.create` d'un `produced_by` par l'administratrice : refusé (`VALIDATION`) | — |
| **S7** Carla : « Lister les objets » et « Lister les liens » sans condition, « Lire un objet » sous « @moi » (forme compilée du §2.2.2) | la liste rend les trois éléments du projet | **sa seule action ; aucun lien** ; Lea (toutes les lectures) : 3 éléments et 2 liens, inchangés |
| **S8** charge : 1 500 actions de plus, Carla puis Lea | 15 ms ; 18 ms | Carla : 501 éléments en 96 ms ; Lea : 12 ms (raccourci « lecteur de tout ») |
| Mutation « une seule extrémité du lien suffit » (`UC08_LST_ENDS=one`) | — | **S7 rouge** : Tia reçoit de nouveau l'identifiant de la décision |

**Essais existants sous la garde LST** : la suite complète, lancée sous la charge d'une autre suite, a été arrêtée après 40 minutes ;
sa sortie partielle (`full-lst.txt`) ne montre que les 10 échecs d'environnement connus (`documents-one`, `formats-*`,
`extensions-x3*`) et 2 délais dépassés (`controle-chevauchements-portee`). Relevé fait sur les **43 fichiers** qui appellent
`items.list`, `links.list`, l'export de vue ou le courtier des extensions en mode équipe (`cibles.txt` ; `UC08_LST=1 … npx vitest run
--maxWorkers=2 $(cat cibles.txt)`, 122 s) : **406 réussis, 1 échec, 58 ignorés** ; 26 filtrages journalisés (`lst.log`). Le seul échec,
`acces-fuites-balayage-complet.test.ts` l. 579, est voulu : l'essai verrouille la limite écrite « `links.list` : liens rendus sans
filtre » et dit lui-même qu'il échouera le jour où elle sera levée ; témoin sans garde : 8 sur 8 (`temoin-balayage.txt`). Les essais
des extrémités de remplacement (`access-link-ends-mask`, `link-ends-remise`) et des copies (`acces-copies`, `copies-partielles`) restent
verts : la charge D8 n'est pas touchée.

**Sondes antérieures encore valables** : relevé de LIRE (v18 §1.4, rejoué par la relecture v18 : un seul cas rouge, Wo l. 279) ; cas
rouges de LIRE et M8 (`zz-rev18-lire.test.ts`) ; `mine-probe.ts` (M1, forme « champ ») ; REGEN (tour 3 et `rev-regen2.md`) ;
ACCEPT (`rev-accept.md`, sondes S1 à S7) ; RJ (`t2-RJ`, `full-rj.txt`).

### 1.5 Branches, arbres, registre (P-8, refait le 2026-10-24)

`git fetch --all --prune` : **126** branches distantes [V]. `git log --no-merges <coordination>..<branche> --` sur les fichiers des
tranches (`access/**`, `core/access/**`, `api/access.ts`, `session.ts`, `meetings/**`, `core/{proposals,handlers,projects}.ts`,
`documents/service.ts`, `modules/types.ts`, `features/access/**`, `docs/guide/**`, `access.test.ts`) :

| Branche ou arbre | Tête | Recoupement |
|---|---|---|
| coordination `claude/cool-curie-c6snmd` | `70102898` | zones STU, SAV, PIL inscrites ; réponses `REP-20261023-STU-SAV-PIL-SEC.md` (D-PIL-2, D-PIL-16, STU-4 reporté, STU-10, D-SEC-3 à 5) ; registre : UC08 l. 89, `catalog.ts` l. 594, `access/service.ts` l. 596, `docs/guide/**` l. 601, zone SD l. 602, `core/**` l. 603 |
| `claude/chantier-uc08-visibilite` | `5b62df41` | REGEN (`documents/service.ts`, essai) ; `e904a8e8` (UC08-V18-SUITE) |
| `claude/chantier-sd-documents` | `4a7e33c3` | seul `5c63a0fb` (`sd-T1c`, 2026-10-20 : `catalog.ts`, `access.test.ts`) ; chiffrage du 2026-10-23 « proposition, non relue » (`sync-documents-chiffrage-2026-10-23.md` : `sd-SRV-VERIF-a` à `-d`, `sd-ECRIT-COPIE-a` à `-d`) ; Q-SD-24 |
| `claude/chantier-sec-fuites-modules` | `fdfc5d35` | aucun ; fiche : D-SEC-3 à 5, D-SEC-11 (à UC08), « SEC-2c ne touche pas `access/service.ts` » |
| `claude/chantier-pil-pilotage-cr` | `467bcd21` | aucun ; PIL-V « dans `access.check` », une seule fonction « lit chaque élément vivant du projet », port pour REGEN et STU-10 (fiche l. 351-364) |
| `claude/chantier-stu-studio-methodes` | `30d4a690` | aucun ; STU-4 option A (fiche l. 419) ; `stu-C1` en cours (contrats de méthode, hors des fichiers d'UC08) |
| `claude/chantier-sav-sauvegarde-export`, `-ap-assistants`, `-cf-connecteurs` | `746f42ea`, `adbd4213`, `1e6f63f7` | aucun |
| arbre `agent-a287c302c7e58775d` (REGEN) | **`ba3586e3`** (`uc08-REGEN-f`, parent `20fc84d2`, non poussé, 2026-10-24 20:41 UTC) | `documents/service.ts`, `acces-regeneration.test.ts` (22 cas) : mineurs (e) à (h) de `rev-regen2.md` |
| arbre `agent-ab1526228d2dfe169` (ACCEPT) | `91c19b20` + modifications non commitées de `core/proposals.ts`, `meetings/service.ts` et de l'essai | `assertAcceptance` déplacée dans le noyau pour les deux voies (§3.4) |
| arbre `agent-aba4886dc6f31217f` (verrouillé), `/dev/shm/asm2/tree` | `5b62df41`, propres | [H] arbre de LIRE et HIST (autre agent) et arbre d'assemblage ; rien à lire à cette heure |
| branches anciennes (`devin/*`, `codex/*`, `reprise/*`) | — | plus récent commit non intégré sur ces fichiers : 2026-10-13 |

`check-overlaps.mjs --chantier UC08 --base origin/claude/cool-curie-c6snmd` : « vérification incomplète » (fiche sans section
« Fichiers attribués », voulu : les zones sont au registre) ; `npm run lint:overlaps` : « aucun chevauchement trouvé » [V].

## 2. Conception [P]

### 2.1 Principes

- **La grille fait foi partout** [D REV-DR-9] ; **Modifier comprend Voir, partout** [D REV-DR-8] : par construction dans la grille, et
  au contrôle pour toute permission (LIRE).
- **Une liste ne rend que ce que le compte lit** : toute lecture qui rend plusieurs éléments est filtrée objet par objet, par la même
  décision que `items.get` (FHL, LST, HIST). C'est ce qui permet de compiler une liste sans condition.
- **Générer, valider, clôturer, photographier exigent de tout voir** [D REV-DO-3 (a), REV-PI-5 (d)] : prédicat « lit chaque élément »,
  jamais « portée `entire` ».
- **Refus par défaut** (R-21) ; **le noyau décide, l'écran annonce** (R-51) ; **jamais au rejeu reçu** ; mode individuel inchangé.
- **Rien n'est plus large pour un poste ou un point ancien** : une donnée nouvelle qu'il ne comprend pas lui donne moins de droits,
  jamais plus (§2.2.6).

### 2.2 Format de la grille : contrat proposé à la coordination (G0)

Ce qui suit est la proposition de cette fiche ; la coordination la valide (C-34) avant G1a. **Changements de fond depuis la v18** :
plus de portée « trait » (M2), plus de champ `mine` (M1), plus de colonne `grid` (m6), table de correspondance complète (M5),
modèles fidèles à l'existant et aux décisions (M3, M4), listes filtrées (B1).

#### 2.2.1 Lignes et correspondance avec le catalogue

Une ligne regroupe des capacités en niveaux **Voir**, **Modifier** (comprend Voir) et, sur certaines lignes, **Valider** (« Publier »
sur Méthodes). **Une ligne n'a pas de portée propre** : chaque capacité garde la cible du catalogue, et une attribution sur un
projet n'accorde que les capacités dont la cible est dans ce projet (comme aujourd'hui). Une **ligne d'éléments** vaut pour les types
qui lui sont rattachés dans la méthode de chaque projet.

| Clé | Ligne | Effet d'une attribution sur un projet | Voir / Modifier / Valider | « le concerne » |
|---|---|---|---|---|
| `projet` | Projet | oui | V/M | non |
| `phases` | Phases et jalons | oui | V/M/Valider [D REV-PI-1] | non |
| `actions`, `decisions`, `risques`, `budget`, `autres`, `reunions`, `documents` | 7 lignes d'éléments (traits `action`, `decision`, `risk`, `cost`, aucun trait de ligne, `meeting`, `document`) | oui | V/M/Valider (accepter, rejeter une proposition) [D REV-RE-1] | oui, sauf `budget` |
| `charge` | Charge et capacités du projet | oui | V/M | non |
| `enregistrements` | Enregistrements et transcriptions [D REV-RE-2] | oui (suit la ligne Réunions, règle 6) | V/M | celui de Réunions |
| `import` | Importer et connecteurs [D REV-DR-11, REV-IA-5 b] | oui | V/M | non |
| `ia` | Utilisation de l'IA [D REV-IA-5 c] | oui | V/M | non |
| `historique` | Historique et journal [D REV-IA-3] | oui, sauf filtres et intégrité du journal (espace) | V | non |
| `portefeuille` | Portefeuille [D REV-PI-2] | après D-SEC-3 pour `overview`, `workload`, `dependencies` ; capacités partagées : espace | V/M | non |
| `extensions` | Extensions (liste, activité ; lancer) [P, `domaine-F` §6.1] | panneaux d'un projet seulement | V/M | non |
| `creer-projet` | Créer un projet [D REV-DE-3 b] | **oui** (`anyScope`, G1c) | M | non |
| `methodes` | Méthodes et Studio [D REV-ST-2 ; STU-4 option A] | non (espace) | V/M/Publier | non |
| `modeles` | Modèles de documents [D REV-DO-1] | non | V/M (publier compris) | non |
| `comptes` | Comptes et droits | non | M | non |
| `sauvegardes` | Sauvegardes et export [D REV-DE-3 a] | non | V/M | non |
| `reglages` | Connexions et réglages [D REV-DR-12 f, REV-RE-5 b, REV-IA-5 b] | non | V/M | non |

**Table A — groupe × nature → ligne** (niveau : lecture → Voir ; écriture ou administration → Modifier). La nature « administration »
des groupes `connectors`, `extensions`, `providers`, `recordings` va à `reglages`. Les familles **E** (capacités d'éléments, compilées
par ligne d'éléments), **L** (listes) et **K** (liens) sont décrites à la règle 2.

| Groupe | Ligne | Groupe | Ligne | Groupe | Ligne |
|---|---|---|---|---|---|
| `workspace` | `reglages` | `backup` | `sauvegardes` | `portfolio` | `portefeuille` |
| `methods`, `studio`, `packs` | `methodes` | `meetings` | `reunions` | `imports`, `connectors` | `import` |
| `projects` | `projet` | `documents` | `documents` | `extensions` | `extensions` |
| `items`, `proposals`, `files` | E | `templates` | `modeles` | `providers` | `ia` |
| `links` | K | `risks` | `risques` | `recordings` | `enregistrements` |
| `milestones` | `phases` | `finance` | `budget` | `access` | `comptes` |
| `history` | `historique` | `sync`, `interface` | `reglages` | `default` | hors grille (« toutes les capacités ») |

**Table B — les 46 exceptions** (méthode → ligne, niveau) :
- **Socle commun** (14, Voir, sans donnée de projet) : `projects.list`, `sync.status`, `sync.profiles`, `sync.test`, `hosting.localStatus`,
  `recordings.settings`, `providers.catalog`, `providers.list`, `providers.get`, `connectors.catalog`, `imports.accessStatus`,
  `imports.odbStatus`, `documents.converterStatus`, `documents.oneStatus` — accordées à tout rôle dont une case est au moins sur Voir.
- **E** : `documents.inspectFile` (Voir, fichier : suit l'élément dont il dépend) ; `proposals.accept`, `proposals.reject` (Valider).
- **L** : `items.list`, `links.list`, `proposals.list`.
- **Phases** : `projects.closureOverview` (Voir) ; `phases.decide`, `projects.close`, `projects.reopen` (Valider).
- **Créer un projet** : `projects.create`. **Charge** : `finance.workload`, `finance.capacities` (Voir), `finance.setCapacity` (Modifier).
- **Méthodes** : `meetings.validateConfig`, `meetings.examples`, `risks.validateConfig`, `finance.validateConfig` (Voir) ;
  `methods.publish`, `deprecate`, `reinstate`, `importDefinition`, `studio.importPack`, `packs.import` (Publier) [D REV-ST-2, STU-4 A].
- **Documents** : `sync.contentDeliveries` (Voir). **Enregistrements** : `access.projectReaderCount` (Voir : « lue par N comptes » avant
  un partage, `shares.ts` l. 1093). **Extensions** : `extensions.panels` (Voir).
- **IA** : `recordings.previewExtraction` (Voir), `recordings.extractActions` (Modifier).
- **Réglages** : `connectors.mailAccounts`, `connectors.mailSends`, `recordings.previewRetention` (Voir).

**Vérifié** [V : `classify19.py` sur `rules.json`, sortie `classify19-out.txt`] : 304 capacités classées, **0 orpheline, 0 double** ;
`shell.openPath`, `shell.showItemInFolder` (E, Voir) et `projects.list` (socle) compris ; effectifs : Réglages 54, Enregistrements 33,
Méthodes 24, Réunions 24, Import 20, Modèles 19, Documents 19, Comptes 15, socle 14, E 13, Extensions 11, Projet 10, Phases 9, IA 9,
Portefeuille 7, Historique 5, Sauvegardes 5, Charge 3, L 3, Budget 2, K 2, Risques 2, Créer un projet 1.

**Règles de compilation** (fonction pure `compileGrid`, `src/core/access/grid.ts`) :
1. **Chaque capacité a une seule place** (tables A et B, `src/core/access/domains.ts`). Essai : la classification des 304 capacités
   est figée dans un instantané ; une méthode ajoutée par un autre chantier change l'instantané et fait échouer l'essai tant que sa
   place n'est pas relue (pas de trou, pas de surprise).
2. **Familles.** **E** est compilée **pour chaque ligne d'éléments**, sur les types de la ligne (Voir : `items.get`,
   `items.availableTransitions`, `shell.openPath`, `shell.showItemInFolder`, `documents.inspectFile` ; Modifier : `items.create`,
   `update`, `transition`, `delete`, `restore`, `proposals.create` ; Valider : `proposals.accept`, `reject`). **L** (`items.list`,
   `links.list`, `proposals.list`) est compilée **sans condition**, au niveau du projet, dès qu'une ligne d'éléments est au moins sur
   Voir, avec ou sans « le concerne » ; de même `meetings.list` avec Réunions, `documents.list` et `documents.search` avec Documents.
   Leurs résultats sont filtrés objet par objet (LST, FHL). **K** (`links.create`, `links.delete`) n'est compilée que si **toutes**
   les lignes d'éléments sont sur Modifier sans « le concerne » : nul ne crée ni ne supprime un lien entre des éléments qu'il ne
   modifie pas tous (M4).
3. **Un type, une ligne d'éléments** : la première de l'ordre `reunions`, `documents`, `decisions`, `actions`, `risques`, `budget` dont
   le type porte le trait, sinon `autres` ; le mode personnalisation peut rattacher un type nommé (clé de méthode et clé de type) à une
   autre ligne. Chaque type appartient donc à une seule ligne (M2-1).
4. **Vues de module à agrégats** d'une ligne d'éléments (`risks.register`, `finance.budget`) : compilées sans condition si la ligne est
   sur Voir **sans** « le concerne » ; avec « le concerne », non compilées (leurs totaux portent sur tout le projet, limite écrite de
   FHL). Configurations (`risks.config`, `finance.config`, `meetings.config`) : comme les listes.
5. **« Le concerne »** restreint la case entière par la règle `CONCERNS_RULE` (§2.2.2) ; avec elle, Modifier ne compile que ce qui
   fait avancer (§2.2.3).
6. **Ligne dépendante** : Enregistrements reprend les types et le « le concerne » de Réunions, et ne dépasse pas son niveau ; avec
   « le concerne », son Modifier se réduit à Voir (démarrer une capture crée un enregistrement) ; ses listes (`recordings.list`,
   `recordingShares.list`, `received`, `grants`, `authorization`, `autoRetention`) ne sont compilées que si Réunions est sur Voir sans
   « le concerne ».
7. **Hors grille** : les 61 capacités toujours permises ; le groupe `default`, accordé par « toutes les capacités » seulement ;
   l'invité, permission dérivée réunion par réunion [D REV-DR-12 e].

#### 2.2.2 Niveaux, stockage et compilation

Contrat (additif ; `src/core/contracts/api/access.ts` et `src/core/access/domains.ts`) :

```ts
export const ACCESS_LEVELS = ['none', 'view', 'edit'] as const;                       // Aucun, Voir, Modifier
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export interface AccessGridCell { level: AccessLevel; mine?: true; validate?: true }     // « le concerne », « Valider »
export interface AccessGrid { format: 'project-os/access-grid'; version: 1; cells: Record<string, AccessGridCell> } // clé = ligne
// Méthodes nouvelles : access.setRoleGrid { roleId, rev, grid: AccessGrid | null } ; access.setGridLines { lines | null } ;
// access.previewRoleConversion { roleId, grid } (G3). Résultats : AccessRole.grid?: AccessGrid | null ; AccessPreset.grid?: AccessGrid.
// Inchangés : AccessScope (portée unique du produit, extensions comprises : CH-35), AccessPermission, CapabilitySelector, Condition.
export const CONCERNS_RULE: Condition = {                                                 // domains.ts : « seulement ce qui le concerne »
  op: 'all', message: 'project-os/le-concerne',
  conditions: [{ op: 'in', field: 'state', values: [] }, { op: 'eq', field: 'title', value: '@moi' }],
};
```

- **Cases** : une case absente vaut Aucun ; `mine` n'existe que sur les lignes marquées « oui » ; `validate` seulement sur Phases, les
  lignes d'éléments et Méthodes, et accorde aussi Voir. Le schéma refuse une ligne inconnue et un `mine` ou un `validate` mal placé.
- **Stockage** (m6) : la grille d'un rôle est rangée dans `access_settings`, clé `role_grid:<roleId>` (JSON ci-dessus) ; les lignes
  personnalisées sous `grid_lines`. **Aucune colonne ni migration** : les tables répliquées gardent leur forme, donc la concordance
  (`SELECT *`) d'un poste et d'un point de versions différentes ne change pas. `access.deleteRole` retire aussi la clé.
- **Développement à la lecture** (M2) : l'état de décision (`load()`) remplace, pour un rôle à grille, ses permissions par
  `compileGrid(grille, lignes, types des projets)` ∪ ses permissions avancées. La compilation n'emploie que les portées existantes :
  espace (restreinte par l'attribution), et **type avec projet** (`{ kind: 'type', typeKey, projectId }`) pour une ligne d'éléments,
  calculée avec la méthode de chaque projet ; sans `projectId` quand une clé de type a la même ligne dans tous les projets. Mémo
  recalculé quand les données d'accès, les projets ou leurs méthodes changent. Les écrans et `access.roles` montrent la grille et
  les permissions avancées telles qu'enregistrées, jamais le développement.
- **Resserrement** : une capacité de la famille E accordée de la même façon, sans « le concerne », par les 7 lignes d'éléments est
  compilée **une fois, sur l'espace** — exactement la permission d'aujourd'hui. Les quatre modèles qui lisent tout (Responsable,
  Contributeur, Valideur, Observateur) restent donc des « lecteurs de tout » (`readsEveryItem`, aperçu, raccourcis), et la portée
  reçue ne change pas pour eux (M2-3).
- **« Le concerne » est une règle** (M1). Le code d'aujourd'hui l'évalue toujours à faux (`in` sur une liste vide) : un poste ou un point
  ancien qui reçoit cette règle accorde moins, jamais plus, sans exception [V : S5]. Tous les sites qui tiennent `rule === null` pour
  « sans condition » la traitent déjà en condition : rien ne la confond avec une permission sans règle [V : S5 pour la délégation,
  l'aperçu et le renommage ; lecture du code pour `reach.ts` l. 62 et 76, `readGranted`, `readsEveryItem`]. Elle porte « @moi » : la garde du renommage s'applique d'office
  [V : S5]. Le code nouveau la reconnaît à sa forme exacte et l'évalue par le port `concerns` (§2.2.3) ; sans port ou sans objet
  visé, elle est fausse (refus prudent).
- **Changement de `decide`** : une seule branche — si la règle d'une attribution est `CONCERNS_RULE`, la décision appelle
  `DecideInput.concerns(target)` au lieu d'`evaluateCondition`. Le reste du modèle ne change pas : attributions, union, refus par
  défaut, `grantsFor`, aperçu, délégation sans élévation, portée reçue. Pourquoi pas une opération nouvelle `{ op: 'concerns' }` : le
  schéma ancien la refuse, et un rôle reçu par un poste ancien fait lever une erreur interne à chaque décision [V : S5b].
- **Contrôles qui ne sont pas des cases** : LIRE ; HIST et LST (filtres) ; « tout voir » pour générer (REGEN), décider un jalon,
  clôturer, photographier (PIL-V, fonction commune, §3.3) ; ACCEPT ; « rien créé dans une ligne d'éléments non vue en entier » pour
  l'import et les connecteurs (SEC-3r, CF).

#### 2.2.3 « Seulement ce qui le concerne » : le port `concerns`, borné

`concerns(account, target)` est vrai si l'élément enregistré visé est (M12) :
1. **un de ses éléments** : le nom du compte figure dans un champ `person` du type (règle « @moi » d'aujourd'hui, appliquée à chaque
   champ `person` selon la méthode du projet ; `personFieldsOf`, généralisation de `designationFieldsOf` ; égalité stricte du nom) ;
2. **une de ses réunions** : réunion dont il est participant relié à son compte actif — **la réunion seule**, par un port nouveau
   `participantsOf(meetingId)` du module des réunions (`modules/types.ts`, `meetings/guests.ts`), et non par `guestsOf`, qui couvre
   aussi les éléments produits par la réunion [V : S6] ;
3. **un document lié à un de ses éléments (1)** : document relié à un élément qui satisfait (1), par un lien du même projet dont le
   genre n'est ni `produced_by` ni un genre de `CROSS_PROJECT_LINK_KINDS`. Les réunions (2) n'ouvrent aucun document : le compte rendu,
   produit par la réunion, n'est donc jamais « lié » à l'Intervenante (conséquence relevée par la relecture, écartée par
   construction). Un enregistrement suit sa réunion (règle 6).

En équipe, un `produced_by` ne naît que de l'acceptation d'une proposition de réunion : `links.create` le refuse [V : S6 ;
`handlers.ts` l. 135-143]. Le débordement de `guestsOf` viendrait donc d'acceptations ordinaires, d'où le port borné.

**Ce que « Modifier » compile avec « le concerne »** [D REV-DR-10 « sans créer ni supprimer » ; REV-DO-3 (b)] : `items.update`,
`items.transition`, `proposals.create` d'une modification ou d'une transition (une création ne concerne personne) ; pour Documents,
`documents.importVersion` et `documents.syncExternal` (nouvelle version) ; pour Réunions, `meetings.updateNotes`, `setMeetingType`,
`updateAgendaPoint`, `moveAgendaPoint`, `updateParticipant`, `generateMinutes`, `saveMinutesDraft` — jamais `schedule`, `add*`,
`remove*`, `restoreAttachmentFile`, `createProposal`, `acceptProposal`, `rejectProposal`, `publishMinutes`, ni `items.create`,
`delete`, `restore`, `documents.generate`, `importFile`, `setArchived` (m10 ; liste exacte tranchée avec G0, §2.2.8 (3)).

**Où** : `concerns` est un port du service d'accès, appelé par `decide` (poste et point) et par `accountReadsItem`, qui reçoit les
modules du point (aujourd'hui il décide sans eux, l. 717). Mémo par appel. Pour une création, `concerns` est faux. Exemples : Carla
(Intervenante) fait avancer « Relancer le fournisseur », qui la nomme, et dépose la nouvelle version du devis lié à cette action ; elle
ne supprime pas l'action, n'en crée pas, ne dépose pas de version du compte rendu du Copil où elle était.

#### 2.2.4 Les neuf modèles et leur contenu par défaut

[D REV-DR-4] modèles modifiables, créables, supprimables. [P] À l'activation du mode équipe, les neuf sont créés comme rôles ordinaires
(`fromPreset` = leur clé) ; l'administrateur les modifie ou les supprime ; « Rétablir le modèle d'origine » et « Ajouter les modèles
manquants » relisent la source fournie. A = Aucun, V = Voir, M = Modifier, +c = seulement ce qui le concerne, +v = Valider (Publier).

| Ligne | Admin. | Resp. | Contrib. | Valideur | Observ. | Intervenant | Secr. de comité | Direction | Gest. financier |
|---|---|---|---|---|---|---|---|---|---|
| Projet | M | M | V | V | V | A | A | V | V |
| Phases et jalons | M+v | M+v | V | V+v | V | A | A | V | V |
| Actions | M+v | M+v | M | V+v | V | M+c | V+c | A | V |
| Risques ; Autres éléments | M+v | M+v | M | V+v | V | M+c | A | A | V |
| Décisions | M+v | M+v | M | V+v | V | V+c | A | A | V |
| Budget | M+v | M+v | M | V+v | V | A | A | A | M+v |
| Réunions | M+v | M+v | M | V+v | V | V+c | M | A | V |
| Documents | M+v | M+v | M | V+v | V | M+c | V+c | A | V |
| Charge et capacités | M | M | V | V | V | A | A | V | M |
| Enregistrements et transcriptions | M | M | V | V | V | A | M | A | A |
| Importer et connecteurs ; Utilisation de l'IA | M | M | A | A | A | A | A | A | A |
| Historique et journal | V | V | V | V | V | A | A | A | V |
| Portefeuille | M | M | V | V | V | A | A | V | M |
| Extensions | M | M | V | V | V | A | A | A | A |
| Créer un projet | M | M | A | A | A | A | A | A | A |
| Méthodes et Studio | M+v | M | V | V | V | V | V | V | V |
| Modèles de documents | M | M | V | V | V | V | V | V | V |
| Comptes et droits | M | A | A | A | A | A | A | A | A |
| Sauvegardes et export | M | V | V | V | V | V | V | V | V |
| Connexions et réglages | M | V | V | V | V | A | A | A | A |
| Permissions avancées en plus | « toutes les capacités » | — | — | `items.transition`, `meetings.acceptProposal`, `rejectProposal`, `publishMinutes` | — | — | — | — | — |

**Les cinq modèles actuels gardent leurs écritures** (M4). Leur compilation est comparée capacité par capacité à `presets.ts` par
un essai de G1a ; seuls ces écarts, tous décidés, sont permis :
- Responsable : perd `packs.import` [D REV-ST-2, STU-4 A] ; gagne `documents.publishTemplateVersion` [D REV-DO-1] ; attribué sur un
  seul projet, il crée un projet et en devient responsable [D REV-DE-3 b, G1c] ;
- Valideur : gagne `projects.reopen` [D REV-PI-1 : « Décider un jalon, clôturer, rouvrir » → case « Valider »] ; garde ses gestes
  précis en permissions avancées (`items.transition`, acceptation, rejet et publication en réunion) — rien n'est retiré ;
- Contributeur, Valideur, Observateur : perdent les **lectures** des lignes Import et IA [D REV-DR-11 « fermée par défaut sauf
  Administrateur et Responsable » ; REV-IA-5 (c) « fermée pour les sept autres modèles »] ;
- toutes les autres lectures restent : Sauvegardes sur Voir pour tous [D REV-DE-3 a : « Vérifier une sauvegarde reste ouvert à tous »] ;
  lectures de réglages par le socle et la ligne Réglages (m7) ; Extensions sur Voir.
- Pourquoi deux lignes Budget et Charge : avec une seule, le Contributeur aurait gagné `finance.setCapacity` (Modifier) ou perdu la
  modification des éléments de coût (Voir), qu'il a aujourd'hui.

**Les quatre nouveaux modèles** [P, à montrer au propriétaire avant G1a, m15] : **Intervenant** fait avancer ses actions, risques,
autres éléments et documents liés, voit ses décisions et ses réunions [`droits-themes` l. 417-420 ; `domaine-C` l. 419-421] ;
**Secrétaire de comité** tient les réunions (rédige, publie, transcrit, rejette), voit ses actions et les documents qui le concernent,
sans ouvrir ni accepter l'action proposée (exemple de la question 2, `droits-themes` l. 166-170) ; **Direction** : liste des projets,
phases, charge, portefeuille [D REV-PI-2] ; **Gestionnaire financier** lit tout le projet et modifie budget, charge et capacités.
Tous voient les méthodes [D REV-ST-2 « Voir pour tous »], les modèles de documents [D REV-DO-1 « Voir pour les autres »] et les
sauvegardes [D REV-DE-3 a]. **Historique sur Aucun** pour les trois modèles qui ne lisent pas tout, tant que HIST n'est pas
intégrée (B2) ; le Gestionnaire financier, qui lit tout, l'a sur Voir.

**Créer un projet, le créateur devient Responsable** [D REV-DE-3 b ; tranche G1c] : `projects.create` reçoit `anyScope` (une
permission sur n'importe quelle portée l'accorde : Léa, responsable de « Travaux » seulement, crée « Travaux 2 ») ; à la création,
dans la même opération, une attribution (créateur, « rôle du créateur », portée le projet créé) est écrite. Le « rôle du créateur »
est le rôle issu du modèle Responsable (`fromPreset: 'responsable-projet'`), tel que l'administrateur l'a modifié [D REV-DR-4] ; s'il a
été supprimé, ou s'il contient « toutes les capacités » ou une capacité du groupe `access`, aucune attribution n'est écrite et
l'écran le dit (pas d'élévation par la création). L'administrateur peut choisir un autre rôle (`access_settings`, clé `creator_role`).

#### 2.2.5 Mode personnalisation

[D REV-DR-3] [P] :
- **Lignes de l'espace** : `grid_lines` (§2.2.2) permet d'ajouter, supprimer, renommer, regrouper des lignes, de déplacer une
  capacité d'une ligne ou d'un niveau à un autre et de rattacher un type nommé à une ligne d'éléments ; le schéma garde les règles 1
  à 7 (une place par capacité, familles, ligne dépendante). Une capacité retirée de toute ligne n'est plus accordée que par une
  permission avancée ou par « toutes les capacités ».
- **`access.setGridLines` exige « toutes les capacités » sur l'espace, sans règle** (M11) : un changement de lignes change les droits
  compilés de tous les rôles ; même garde que le renommage d'un compte qui détient « @moi » (`assertDelegation` avec `all`, l. 2936-2944).
  Essai : un gestionnaire qui a le groupe `access` sans `all` est refusé ; mutation « garde retirée » → il déplace `backup.exportData`
  dans Voir de Projet et l'obtient.
- **Rôles** : `access.setRoleGrid` est soumis à la délégation sans élévation : chaque permission que la grille nouvelle ajoute ou
  retire, une fois développée, doit être détenue par le délégant (`canDelegate`), comme une permission avancée [V : S5, la forme
  « règle » passe déjà par cette vérification].
- **Interdits** : « modifier sans voir » n'est pas réglable [D REV-DR-8] ; aucun droit par champ [D REV-DR-12 h] ; aucune vue
  réservée [D D-UC08-6].

#### 2.2.6 Compatibilité, conversion et portée reçue

- **Rôles existants** : sans grille, ils décident comme aujourd'hui (LIRE, HIST et LST s'y ajoutent) ; essai `acces-sens-inchange`
  (créé par G1a, avant tout branchement : décisions d'un jeu fixe, instantané) gardé vert par G1b. L'écran les montre par une lecture
  approchée, avec « permissions avancées en plus ».
- **Conversion** (G3, M10) : `access.previewRoleConversion` rend l'écart sur le **triplet (capacité, portée effective, condition)**,
  calculé sur les permissions développées : un élargissement est une permission nouvelle qu'aucune permission ancienne ne couvre (même
  portée ou plus large, règle nulle ou identique — la règle de `canDelegate`). Exemples d'élargissements montrés : « @moi » devient
  « le concerne » (« couvre aussi ses réunions et les documents liés à ses éléments ») ; une portée de type devient la ligne (« couvre
  aussi les types X, Y de la méthode M ») ; la portée reçue change (« ce PC ne recevra plus que ce que le compte voit ; modifier depuis
  ce PC attend l'écriture depuis une copie »). Une portée d'objet n'a pas d'équivalent : elle reste en permission avancée. La conversion
  est **refusée** si un élargissement n'est pas confirmé un par un (`accept`). Essai et mutation « écart par capacité seulement ».
- **Modèles** : un espace déjà en équipe ne reçoit pas d'office les quatre nouveaux modèles ; « Ajouter les modèles manquants » les crée
  (non attribués).
- **Postes et points anciens** : un point qui ne connaît pas `access.setRoleGrid` la refuse (méthode inconnue) : refus montré, travail
  gardé ; le point se met à jour d'abord (STU-8, choix [C]). Un poste ancien ignore `role_grid:*` et décide sur les seules permissions
  avancées : moins de droits, jamais plus [V : S5 pour la règle ; la clé est une donnée qu'il ne lit pas].
- **Portée reçue** (M7, R) : pour un **rôle à grille**, `entire` exige Projet sur Voir et chaque ligne d'éléments sur Voir sans « le
  concerne » (la compilation resserrée le donne) ; sinon `partial`. Un **rôle sans grille** garde la règle d'aujourd'hui jusqu'à G1r-b,
  qui l'étend à tous **après** l'écriture depuis une copie de SD (`sd-ECRIT-COPIE-a` à `-d`). Ainsi aucun compte d'aujourd'hui ne perd
  l'écriture depuis son PC ; un rôle à grille qui ne lit pas tout (Intervenant, Secrétaire, Direction) ne reçoit sur son PC que ce
  qu'il lit, et n'y écrit qu'avec SD (REV-DR-6). Fonction partagée par le poste et le point (`reach.ts`), qui reçoit, avec l'état
  développé, la liste des rôles à grille ; relecture de SD.

#### 2.2.7 Ce que la grille ne fait pas en v1

- **IA sur une copie partielle** [D REV-DR-9 ; Q-RO-IA reportée ; D5 (b)] : en v1, `providers.preview`, `run`, `ask`, `askPreview`,
  `recordings.previewExtraction` et `extractActions` sur un projet sont refusés au compte dont la portée sur ce projet est `partial`,
  même si sa ligne « Utilisation de l'IA » est sur Modifier ; prédicat mémorisé par (compte, projet, opération). Lecture restrictive
  écrite au §4.2 (m9). L'assistant Administration (`providers.ask` sans projet) relève de la même ligne, sur l'espace ; en v1 il n'aide
  ni à régler la grille ni les rôles [D REV-DR-12 g ; D2] (m8).
- CDC partiel [D REV-DR-12 c] ; droits par champ [D REV-DR-12 h] ; vue réservée [D D-UC08-6].

#### 2.2.8 Points que la coordination tranche avec le contrat (C-34)

(1) forme exacte de `CONCERNS_RULE` (proposée ci-dessus) ou opération nouvelle, avec son coût sur les postes anciens [V : S5b] ;
(2) stockage de la grille dans `access_settings` ou table nouvelle (avec l'effet sur la concordance, m6) ; (3) liste exacte de ce qui
« fait avancer » ; (4) une ou trois lignes d'espace pour l'administration ; (5) libellés (« Valider », « Publier ») ; (6) le socle
commun (14 lectures) en ligne visible ou non.

### 2.3 Contenus d'une réunion : une règle par information (FRR intégrée, FIP)

Inchangé depuis la v18 : la réunion montre ce qu'elle a écrit, elle ne lit pas l'élément [D D-UC08-7 (1), D-UC08-8] ; i1 (élément créé
par une proposition : titre consigné et référence), i2 et i6 (propositions neutralisées), i4 (voisin d'une alerte retiré) : FRR
(intégrée) ; FIP-a, FIP-b pour l'invité partiel ; i7 (compte rendu) tel quel, brouillon lisible de qui voit les réunions [D REV-DR-12 d].

### 2.4 Contrats et fichiers partagés

| Contrat ou fichier | Responsable | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/access.ts` (grille, `setRoleGrid`, `setGridLines`, `previewRoleConversion`) | **Coordination** (G0) | G1b, G2, G3 | additif ; journal CONTRACTS.md §8 ; `tests/unit/access-contract.test.ts` **nouveau** |
| `src/backend/modules/types.ts` (ports `participantsOf`, créateur, décideur à blanc D-SEC-4) | **Coordination** | G1b, G1c, PIL-V | un commit de contrat en tête de chaque tranche |
| `src/core/access/{domains,grid}.ts` (nouveaux), `decision.ts`, `delegation.ts`, `designation.ts`, `presets.ts` | COORD, C-3 (zone IDENTITE) | G1a (`domains`, `grid`, `designation`), G1b (`decision`, `delegation`, `presets`) | une tranche à la fois |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | COORD, C-3 | RJ ; G1b (`moduleEntity()` des écritures de réunion, précisions des méthodes nouvelles) ; G1c (`anyScope` de `projects.create`) | file de `catalog.ts` |
| `src/backend/modules/access/{service,reach,index}.ts` | COORD, C-3 | LIRE, HIST, LST, SWR, FIP-a, G1b, G1c, G3, T1a, T1c, T1g-n, T2a, G1r-b | file d'`access/service.ts` |
| `src/backend/workspace/session.ts` | COORD | LIRE (M8 : détails du refus vidés) | une tranche |
| `src/backend/modules/meetings/{service,guests,access}.ts` | COORD, C-3 (zone UC08) | ACCEPT, FIP-a, G1b (`participantsOf`), T1g-n | une tranche à la fois |
| `src/backend/modules/core/{proposals,projects}.ts` | file `core/**` (zone UC08) | ACCEPT (`proposals.ts`) ; G1c (`projects.ts`) | une tranche à la fois, avec STU |
| `src/backend/modules/documents/service.ts` | **zone SD**, passage C-3 cédé | REGEN, REGEN-f, REGEN-P | une tranche |
| `src/renderer/features/access/**` | COORD (écrans du noyau) | G2, G3 | — |
| `docs/guide/**`, `tests/unit/guide-limites-uc08.test.ts` | COORD (S) | G4a, FIP-b, G4b, T2b | file `docs/guide/**` |

### 2.5 Compatibilité avec les postes et les points anciens

- LIRE, ACCEPT, LST, HIST : décisions et filtres du noyau à l'origine et au point (le point rejoue l'opération par le dispatcher ; HIST
  sert aussi `GET /v1/history`), jamais au rejeu reçu. Un point ancien accepte ce qu'un poste à jour refuse (limite) ; un poste ancien
  envoie ce que le point à jour refuse (refus montré, travail gardé).
- REGEN : décision locale ; la vérification au serveur relève de SD (`sd-SRV-VERIF-d`).
- Grille : §2.2.6.

### 2.6 Sécurité

- **Aucun contenu dans un refus** : LIRE refuse avant le gestionnaire ; au point (2), les détails du refus d'une écriture de service
  sont vidés de la cible et de ses valeurs (M8, `session.ts`) ; REGEN et ACCEPT : un seul message, sans titre, référence, nombre ni
  valeur ; un projet hors de la liste du compte n'est pas nommé.
- **Aucun oracle par les listes** : LST retire de la même façon un élément illisible et un identifiant inconnu (`items.list` avec
  `ids`) ; un lien n'est rendu que si ses deux extrémités sont lues (une extrémité de remplacement compte comme lue, sa charge étant
  celle que le lien livre déjà, D8).
- **Ligne brute pour l'existence** (LIRE, ACCEPT) ; **refus distinguables** (`readRequired`, `generation_unread`, `proposal_acceptance`).
- **Charge** : LST passe par `itemReader` (lots de 400, raccourci « lecteur de tout ») [V : S8] ; « le concerne » : une requête de
  participants ou de liens par élément, mémorisée par appel ; développement de la grille mémorisé.
- **Revue indépendante obligatoire** : LIRE, HIST, LST, REGEN-f, ACCEPT, SWR, RJ, PW, FIP-a, FIP-b, G1a, G1b, G1c, G3, T1a, T1c, T1g-n,
  T2a, G1r-b.

### 2.7 Limites de cette version

- Pas de droits par champ ni de vue réservée [D] ; le compte rendu nomme les éléments (i7) ; « Préparer le compte rendu » reste ouvert à
  tout rédacteur de la réunion (D-UC08-7 (2)).
- **Agrégats** : les totaux d'une vue de module restent ceux du projet (limite de FHL) ; c'est pourquoi la règle 4 ne les compile pas
  avec « le concerne ». Portefeuille : SEC-2a.
- **Un rôle à grille qui ne lit pas tout n'écrit pas depuis son PC** avant l'écriture depuis une copie (SD) ; il écrit depuis le PC qui
  détient le projet (§2.2.6).
- **Sans « Lire un projet »**, un compte n'ouvre pas la page du projet avant T1a (vue partielle) : Intervenant et Secrétaire.
- Refus décidés à blanc non tracés (REGEN, ACCEPT, E2-b, `applyDivergence`).
- « Vérifié » (R-30) demande Windows, deux postes réels et la recette humaine (REV-EQ-5 b).

## 3. Tranches fonctionnelles

« Terminé » : parcours réel dans l'application assemblée, `npm run verify` vert après fusion à blanc (CONTRACTS.md §6). **Modèle et
effort** (`docs/chantiers/README.md` l. 29-42 : construction high, une tâche d'accès monte d'un cran) (m1) : toute construction de
cette fiche qui touche une décision ou un filtre d'accès, Opus 5.5 **xhigh** (LIRE, HIST, LST, REGEN-f, ACCEPT, SWR, RJ, PW, FIP-a,
FIP-b, G1a, G1b, G1c, G3, T1a, T1c, T1g-n, T2a, G1r-b) ; écrans sans décision (G2, T1b, T1g-e, T2b), Opus 5.5 high ; guides, Sonnet 5.5
medium ; **toute relecture hostile, Opus 5.5 xhigh**.

### 3.0 Intégrées ou livrées

Intégrées : T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`), E2 (`c674e4a3`), ACC-1a (`ac9058c7`), RO-1 (`785839a7`), T8-b
(`f0876a86`), E2-b et FRR (`45794a5f`). **Livrée sur la branche, non intégrée** : REGEN (`5b62df41`, §9).

### 3.1 LIRE : pour modifier, il faut voir, pour tout compte (UC08-E1-LIRE, REV-DR-8) — en construction (autre agent)

- **UC.** UC-08 (E1, E1-b), UC-36 ; [D] UC08-E1-LIRE ; REV-DR-8 ; UC08-V18-SUITE (« Je construis tout de suite […] LIRE »).
- **Règle** : en mode équipe, pour tout compte, une capacité d'écriture ou d'administration (non « toujours permise ») dont la cible
  désigne un élément enregistré n'est accordée que si le compte lit cet élément par la décision ordinaire : `items.get`, ou
  `meetings.get` pour un type à trait `meeting`, `documents.get` pour un trait `document` ; aucune permission dérivée n'en tient lieu ;
  jamais au rejeu reçu ; mode individuel inchangé. Élément visé : `target.objectId` reconnu par sa ligne brute de `items`, sinon
  l'élément rendu par le module (réunion d'un point, d'un participant, d'une pièce jointe, d'une proposition, `meetings/access.ts`
  l. 35-40). Où : (1) `check()`, avant `if (decision.allowed) return;` ; (2) `authorizeServiceWrite`, après une décision de service
  accordée, hors rejeu reçu.
- **M8, refus vidé** : au point (2), le refus ne transmet plus la cible ni ses valeurs. Aujourd'hui `session.authorizeServiceWrite`
  lève `FORBIDDEN` avec `{ operation, action, method, target, details }`, et `target.subject` porte les valeurs actuelles de l'élément
  (`core/items.ts`), qui remontent au client [V : relecture v18, sonde M8, SECRET-E1 rendu]. LIRE vide ces détails (`session.ts` entre
  dans ses fichiers) ; essai : le refus de l'import de Wil sur `items.update` ne contient aucune valeur de l'élément, mutation
  « détails gardés ».
- **Refus** : `FORBIDDEN`, « Modification refusée : le compte « X » ne peut pas lire cet élément ; pour modifier, il faut voir.
  Demandez la lecture à une personne qui gère les droits de l'espace. », détails de `check()` plus `readRequired: true`.
- **Essais** (`tests/integration/acces-lire-pour-modifier.test.ts`, nouveau) : rouges Wil, WilP, WilR (action qui ne le nomme pas), Wo
  (`updateNotes`, point d'ordre du jour), Rex (`proposals.reject`), écriture de service de Wil — tous joués rouges par la relecture
  v18 (`zz-rev18-lire.test.ts`) (m2) ; gardes Lea, WilR (son action), Sec (lecture par le module), création, mode individuel, rejeu
  reçu, ligne corrompue ; mutations de la v18, plus « détails du refus gardés ».
- **Essais existants** : un seul rouge, `acces-fuites-preparation-divergences.test.ts` l. 279 (Wo), adapté par LIRE (annonce P-6).
- **Rang** : premier après FRR dans la file d'`access/service.ts` (C-30). **O-20** (m3) : FRR n'est pas encore marquée « intégrée » au
  registre avec son empreinte (la file l. 596 la cite en tête) ; la coordination le fait avant l'intégration de LIRE (C-35).

### 3.2 HIST : l'historique ne rend que les événements des éléments lus (D-SEC-5, REV-IA-3) — en construction (autre agent)

- **UC.** UC-08, UC-36 ; [D] REV-IA-3 « Le Journal suit la grille (Recommandé) », REV-DR-8 ; UC08-V18-SUITE (« la fuite de
  l'historique ») ; D-SEC-5 (attribuée à UC08 par la coordination).
- **Constat** : `filterHistoryEvents` garde tout événement d'un projet dès que `history.list` y est accordé (l. 2005) ; la lecture de
  l'objet n'est jamais vérifiée [V : S4, avec un rôle fait de groupes ; relecture v18 B2 ; SEC sonde 2c].
- **Règle** (conception de la construction en cours, à confirmer par sa livraison) : le droit Historique ne suffit plus ; un
  événement d'un élément n'est rendu que si le compte **lit cet élément** (décision de `items.get`, permissions dérivées comprises,
  `itemReader`) ; un événement de la fiche, s'il lit la fiche (`projects.get`) ; un événement rattaché à un élément (réunion et ses
  parties, document, proposition, lien) suit cet élément ; le lecteur de tout le projet garde une réponse inchangée ; les événements
  gardés restent réduits comme aujourd'hui (`reduceObjectEvents`). Même fonction au point (`GET /v1/history`).
- **Fichiers** : `src/backend/modules/access/service.ts` ; un essai nouveau (nom fixé par la construction).
- **Rang** : après LIRE, **avant le Journal de SEC** : SEC-2c ne touche pas `access/service.ts` (fiche SEC, « Information UC08 ») ; elle
  applique la même règle dans `backup/audit.ts` et s'intègre après HIST pour s'y aligner (SEC demande des règles communes).

### 3.3 REGEN : générer exige de lire chaque élément que le modèle utilise (UC08-REGEN, REV-DO-3 a) — approuvée, livrée sur la branche

- **État** : approuvée au second tour (`rev-regen2.md` : 0 bloquant, 0 majeur, 7 mineurs) ; commit de branche **`5b62df41`**, même code
  que `20fc84d2` approuvé [V] ; **finitions `uc08-REGEN-f`** commitées dans l'arbre `agent-a287c302c7e58775d` (`ba3586e3`, non tirées
  sur la branche, non relues) : (e) lecture SQL des références hors des éléments vivants et raccourci pour le lecteur de tout l'espace
  (20 000 références : 0,4 à 0,8 s ; Lea : 4 décisions), (f) toute erreur pendant la décision d'un identifiant ramenée au refus unique,
  (g) cas N1 et N2 posés en base, (h) commentaire du saut au rejeu reçu ; essai à 22 cas [V : `git show ba3586e3`].
- **Règle construite** (m13) : `documents.generate` (régénération et création) n'est permis qu'au compte qui lit chaque élément que
  le remplissage reprend : la fiche si une correspondance lit `project.*` ; le document si une correspondance lit `doc.*` ; tous les
  éléments vivants des types listés, quel que soit le filtre ; **tout identifiant brut d'un champ « référence » repris — vivant,
  supprimé, d'un autre projet ou inconnu, sans oracle d'existence** ; pour une correspondance d'une sorte inconnue, la fiche et tous
  les éléments. Jamais « portée `entire` ». Décisions à blanc (`checkServiceWrite`), raccourci par type pour un lecteur sans condition.
- **Placement exact** : régénération, **avant la conservation de la copie de travail** (`syncOne`, l. 1842-1845) quand les sources se
  résolvent ; sinon (modèle archivé, version absente, méthode ou type différents, `PosError` de la résolution) la conservation garde sa
  place d'avant REGEN et la décision est prise dans la transaction, avant le premier fichier (l. 1897) — la génération échoue alors de
  toute façon sur sa propre erreur ; création : dans la transaction, avant le premier fichier. Refus : `FORBIDDEN`, message unique,
  `reason: 'generation_unread'`, non tracé.
- **Fonction « lit chaque élément » commune** (M9) : REGEN est arrivée la première, mais dans `documents/service.ts` (sa seule zone),
  pas dans `access`. Proposition (C-32) : le prédicat commun « le compte lit chaque élément d'un ensemble (fiche, types, identifiants),
  avec raccourci par type » est écrit **dans `access` par PIL-V**, sur `itemReader` et `readsAllLiveItems` (l. 1582, déjà le prédicat
  « lit chaque élément vivant du projet ») ; il est exposé par le port commun du décideur de lecture à blanc (D-SEC-4, contrat de la
  coordination). Puis **REGEN-P** (UC08, passage SD) remplace la boucle de REGEN par ce port, en gardant dans le module des documents
  ce qui lui est propre (quels éléments un modèle reprend) ; essai de parité : les 17 cas d'`acces-regeneration` verts sous le port,
  mutation. STU-10 (`projects.migrate`) prend le même port. Ainsi une seule mise en œuvre du prédicat, comme P-1 l'exige.
- **Serveur** [D REV-DO-3 (a)] : SD (`sd-SRV-VERIF-d`). Livraison et notes : §9.

### 3.4 ACCEPT : accepter exige le droit d'écrire ou de valider l'élément, tel qu'il est et tel qu'il serait, et de le voir (REV-RE-1) — en finitions

- **État** : refusée au premier tour (`rev-accept.md`, 2 majeurs) ; finitions en cours dans l'arbre `agent-ab1526228d2dfe169`
  (`91c19b20` + `core/proposals.ts`, `meetings/service.ts` et l'essai modifiés, non commités) [V : `git status`, `git diff` de
  `core/proposals.ts` : la fonction et l'appel de la voie noyau].
- **Règle des finitions** (m13 de la v18 ; MAJ-1, min-1, min-2 de `rev-accept.md`) : une seule fonction
  `assertAcceptance(session, proposition, modifications, voie)` dans `core/proposals.ts`, appelée **sur les deux voies** —
  `meetings.acceptProposal` (voie « réunion ») et `proposals.accept` (voie « noyau ») — avant toute écriture, à blanc pour le compte
  de l'appel (`decidedForCaller`), à l'origine et au point, jamais au rejeu reçu (`attachmentCheckedHere`). Accordée si :
  - **voir** : `items.get` sur l'**élément tel qu'il est** (modification, transition) **et** sur l'**élément tel qu'il serait** écrit
    avec les valeurs retenues (proposition et modifications de l'acceptation ; création : état initial et champs calculés) ;
  - **et** l'une des branches [D REV-RE-1] : **« Valider »** — `proposals.accept` décidé sur la cible du catalogue elle-même
    (`resolveTarget` de la règle `proposal`, min-1) **et** sur la même cible avec l'élément tel qu'il serait (MAJ-1 : les valeurs
    retenues, sur les deux voies) ; **ou « Modifier »** (voie réunion seulement : la voie noyau est déjà décidée par le dispatcher sur
    « Accepter une proposition ») — `items.create` sur l'élément à créer, ou `items.update` / `items.transition` sur l'élément tel qu'il
    est **et** tel qu'il serait (min-2).
  - Refus `FORBIDDEN`, un message unique par voie, `reason: 'proposal_acceptance'`.
- **MAJ-2** : les finitions ajoutent le cas qui prouve le **refus au point** (Tia accepte sur son poste après le retrait de son rôle au point : `refused: 1`,
  la proposition reste en attente au point ; mutation « contrôle sauté au rejeu au point » rouge).
- **Limites** : min-5 (après un refus au point, la proposition reste « acceptée » sur le poste, conflit ouvert) ; la voie noyau exige
  désormais la lecture de l'élément à créer : la limite « jusqu'à G1b » de la v18 tombe.
- **Fichiers** : `src/backend/modules/meetings/service.ts`, `src/backend/modules/core/proposals.ts` (file `core/**`),
  `tests/integration/acces-acceptation-proposition.test.ts` (nouveau). Avec la grille, la case « Valider » se compile en
  `proposals.accept` sur les éléments de la ligne : ACCEPT n'a rien à changer.

### 3.5 LST : une liste ne rend que les éléments et les liens que le compte lit (B1) — nouvelle, à relire

- **UC.** UC-08, UC-16, UC-21, UC-36 ; [D] REV-DR-8 (« partout »), UC08-SIMPLIFIER (« je bouche toutes les fuites », gardé), REV-DR-7
  (priorité) ; condition de la règle 2 de la grille (§2.2.1).
- **Constat** [V : S1, S2] : sans la grille, `links.list` rend l'identifiant d'un élément illisible, même d'un projet non lu, à un rôle
  fait de groupes ; `items.list` et `documents.exportView` rendent tout à une permission avancée « Lister les objets » plus large que
  « Lire un objet ». Un rôle sous « @moi » est refusé (S3) : pas de fuite, mais pas de liste non plus.
- **Règle** : dans `filterResult` (`access/service.ts`), deux cas nouveaux, même modèle que `meetings.list` (l. 1012-1018) :
  `items.list` garde un élément si le compte le lit (`itemReader(...).item`, même décision que `items.get`, invité et copie compris) ;
  `links.list` garde un lien si le compte **lit ses deux extrémités** (une extrémité de remplacement, `isReplacementEnd`, compte comme
  lue) ; `baselines.list` rend `changeId: null` quand le compte ne lit pas la demande de changement à l'origine de la référence (le
  champ est l'identifiant d'un élément, `entities.ts` l. 408 ; aucun cas aujourd'hui) [V : lecture du code ; non sondé] ; lecteur sans
  condition de tout l'espace ou du projet (`readsEveryItem`) : réponse inchangée, sans décision une à une. Les appels imbriqués (`exportView`, courtier des extensions) reçoivent la liste filtrée. Mode individuel et rejeu reçu : inchangés
  (`filterResult` n'agit qu'en équipe).
- **Fichiers** : `src/backend/modules/access/service.ts` ; `tests/integration/acces-listes-elements.test.ts` (nouveau). Aucun contrat,
  aucune migration ; guides : clause `<état>` de G4a.
- **Essais** : rouges **Tia** (S1 : décision et action d'un projet non lu absentes de `links.list`), **Wil** (S2 : `items.list` sans
  la décision ; `exportView` sans SECRET-DEC), **Wil** avec `ids` (élément illisible et identifiant inconnu : même réponse) ; gardes
  **Lea** et **Observateur** (réponse inchangée, compteur de décisions à zéro), **Carla** (S7 : liste compilée sans condition, lecture
  « @moi » : sa seule action), lecteur d'un type avec `typeKeys`, poste qui détient une copie partielle (liste des copies inchangée),
  mode individuel ; charge 1 500 éléments sous 1 s [V : S8, 96 ms] ; mutations : filtre retiré ; une seule extrémité [V : rouge] ;
  raccourci accordé à une permission à règle ; décision par `projects.get` au lieu de `items.get`.
- **Essais existants** [V : 43 fichiers sous la garde, §1.4] :

  | Fichier (responsable) | Cas | Cause | Adaptation |
  |---|---|---|---|
  | `tests/integration/acces-fuites-balayage-complet.test.ts` (COORD, chantier FHL intégré) | l. 579 : « les limites écrites fuient encore » ; `KNOWN_LIMITS['links.list']` (l. 333) | la limite est levée | **LST** retire `links.list` des limites écrites (annonce P-6) ; le reste de l'essai, qui vérifie qu'aucune réponse ne nomme un objet illisible, devient plus strict |
  | `tests/integration/access-link-ends-mask.test.ts` (COORD) | aucun cas rouge | en-tête (l. 3) et titre du cas l. 71 disent « `links.list` n'est pas filtré » | **LST** corrige le texte : « filtré objet par objet ; l'extrémité de remplacement compte comme lue » |

  La levée de cette limite change un choix de la coordination (`REP-20261009-0940` point 6, 2026-10-09 : « pas de nouveau filtrage,
  un test le verrouille ») antérieur à REV-DR-8 : demande C-37. **Avant l'intégration**, LST rejoue la suite complète.

- **Rang** : après HIST dans la file d'`access/service.ts`. **Modèle et effort** : Opus 5.5 xhigh ; relecture xhigh. **Estimation** :
  1,5 à 3 h.

### 3.6 SWR : refus à blanc sans message (D-SEC-11) — proposée

SEC demande à UC08 (D-SEC-11, fiche SEC) que la décision de lecture à blanc refusée (`checkServiceWrite`, branche lecture) ne
fabrique pas le texte du refus (~70 µs, des milliers par `portfolio.overview` d'un compte partiel). [P] Une ligne dans
`authorizeServiceWrite` : refus à blanc sans message, avec un essai de charge et une mutation ; après LST. Opus 5.5 xhigh ; 0,5 à 1 h.

### 3.7 RJ, PW, G4a, FIP-a, FIP-b — inchangées depuis la v18, sauf leur rang

- **RJ** : `meetings.rejectProposal` en `moduleEntity()` (`catalog.ts`, une ligne) ; essais MaxE, MaxO ; après `sd-T1c` (file de
  `catalog.ts`).
- **PW** : `partial-write.ts` ne garde que `EXTRACTION_SEND` ; essai réduit ; C-33. Opus 5.5 xhigh (m1).
- **G4a** : cellules UC-08 des guides selon la revue ; clause `<état>` pour LIRE, HIST, LST, REGEN, ACCEPT ; premier de la file
  `docs/guide/**`.
- **FIP-a**, **FIP-b** : invité partiel et ce que produit la réunion (v17-v18, §3.7) ; FIP-a après LST (file) et ACCEPT (`meetings/**`) ;
  FIP-b après FIP-a, à son tour dans `docs/guide/**`.

### 3.8 La grille : G0, G1a, G1b, G1c, G2, G3, G4b, G1r-b — rien n'est lancé avant l'approbation, la validation du format et du chiffrage

| Tranche | Contenu | Fichiers | Essais | Après |
|---|---|---|---|---|
| **G0** (coordination) | contrat du §2.2.2 (types, `setRoleGrid`, `setGridLines`, `previewRoleConversion`, `CONCERNS_RULE`), ports (`participantsOf`, créateur), ligne du journal | `api/access.ts`, `modules/types.ts`, `docs/CONTRACTS.md` | `tests/unit/access-contract.test.ts` (**nouveau**) : grille valide, ligne inconnue, `mine` ou `validate` mal placé refusés | approbation de cette relecture ; validation du format (C-34) |
| **G1a** (noyau pur) | `domains.ts` (22 lignes, tables A et B, familles, socle, `CONCERNS_RULE`, neuf modèles en **constante nouvelle**, `presets.ts` inchangé, m5) ; `grid.ts` (`compileGrid`, resserrement) ; `personFieldsOf` | `src/core/access/{domains,grid,designation}.ts` | `acces-grille-compilation.test.ts` (nouveau) : instantané des 304 places ; « Modifier » compile « Voir » ; « le concerne » ne compile ni création ni suppression ; K seulement si tout est sur Modifier ; **cinq modèles compilés = `presets.ts`, aux seuls écarts décidés du §2.2.4 près** ; Admin = `all` ; **`tests/integration/acces-sens-inchange.test.ts` (nouveau, m14)** : décisions d'aujourd'hui sur un jeu fixe, instantané | G0 ; validation du chiffrage (§4.4) |
| **G1b** (branchement) | développement dans `load()` ; branche `CONCERNS_RULE` de `decide` et port `concerns` (participants, liens) ; `accountReadsItem` avec les modules ; `setRoleGrid`, `setGridLines` (garde `all`), délégation des grilles ; aperçu (`effective`) ; neuf modèles à l'activation (`presets.ts` lit la constante de G1a ; `access.test.ts` l. 227) ; écritures `meetings.*` en `entity()` et `acceptProposal` passées en `moduleEntity()` ; IA refusée au compte `partial` (§2.2.7) ; portée reçue des rôles à grille (§2.2.6) | `src/core/access/{decision,delegation,presets,catalog}.ts`, `src/backend/modules/access/{service,reach,index}.ts`, `meetings/guests.ts` | `acces-grille-decision.test.ts` (nouveau) : Carla avance son action et dépose la version du devis lié, ne crée ni ne supprime, **ne modifie pas l'action produite par le Copil où elle était** (mutation : `guestsOf` au lieu de `participantsOf`), ne dépose pas de version du compte rendu ; Rémi rédige, publie, transcrit, rejette, n'accepte pas ; Hugo (grille sans Décisions) ; Direction ; ValM ; Valideur à grille : décisions d'aujourd'hui aux écarts décidés près ; listes de Rémi filtrées (LST) ; `setGridLines` refusé sans `all` (mutation) ; portée reçue `partial` d'un rôle à grille qui ne lit pas tout, `entire` inchangée pour un rôle sans grille (mutations) ; `acces-sens-inchange` vert ; rejeu au point réel ; essais `sec2*` rejoués | G1a ; LIRE, HIST, LST, FIP-a (file) ; ACCEPT ; RJ (`catalog.ts`) |
| **G1c** (créateur responsable) | `anyScope` de `projects.create` ; attribution du créateur dans la même opération (§2.2.4) | `catalog.ts`, `core/projects.ts`, `access/service.ts`, `modules/types.ts` (port) | `acces-createur-responsable.test.ts` (nouveau) : Léa sur Travaux crée Travaux 2 et en est responsable ; Bruno (Contributeur) ne crée pas ; modèle modifié : rôle modifié donné ; modèle supprimé ou rôle avec `all` : aucune attribution, message ; rejeu au point (même attribution) | G1b ; file `core/**` |
| **G2** (écran) | grille dans « Membres et rôles », cases « le concerne » et « Valider », modèles, lecture approchée, mode personnalisation, mode avancé ; R-51 | `src/renderer/features/access/**` | `ux-grille-droits.test.ts`, e2e `grille-droits.spec.ts` | G1b ; maquette montrée au propriétaire |
| **G3** (espaces existants) | « Ajouter les modèles manquants » ; conversion avec écart par triplet et confirmation de chaque élargissement (§2.2.6) ; point ancien | `access/service.ts`, `RoleEditor.tsx` | `acces-grille-conversion.test.ts` : « @moi » → élargissement listé, conversion refusée sans confirmation, acceptée avec ; mutation « écart par capacité » | G2 |
| **G4b** (guides) | chapitre `13-comptes-equipe.md`, cellules UC-08 et UC-36 | `docs/guide/**` | attentes et cas négatifs | G2 ; à son tour dans `docs/guide/**` (m4) |
| **G1r-b** | portée reçue de tous les rôles selon la grille (fin de l'exception des rôles sans grille) | `reach.ts`, `access/service.ts` | Hugo sans grille : `partial`, écrit depuis sa copie | `sd-ECRIT-COPIE-a` à `-d` (SD), relecture de SD |

Chevauchements : **STU** (STU-4 A reprise : ligne Méthodes, Publier) ; **SEC** (SEC-2c après HIST ; SEC-3r lit `domains.ts` ; D-SEC-3 :
portefeuille d'un projet ; D-SEC-4 : port commun ; D-SEC-11 : SWR) ; **SD** (portée reçue ; `sd-SRV-VERIF-c` règle la grille au point ;
écriture depuis une copie ; REGEN-P) ; **AP** (IA refusée au compte `partial`) ; **CF** (ligne Import ; distinction fichier du PC /
connexion serveur dans `connectors.create` et `update`, règle de CF, P-9) ; **PIL** (PIL-V et fonction commune ; boutons ; Valider).

### 3.9 Vue partielle et invité sur le poste détenteur : T1a, T1b, T1c, T1g-n, T1g-e — en file

Inchangées depuis la v18 (§3.9), sauf : T1a après G3 dans la file d'`access/service.ts` (m4) ; T1a ajoute ses cas à
`acces-sens-inchange` (créé par G1a).

### 3.10 Droits annoncés : T2a, T2b — en file

Inchangées (v18 §3.10) : `access.myItemRights`, `myTypeRights` par la même fonction que `check()` (grille, `concerns`, LIRE) ; boutons
absents avec la note.

### 3.11 Fichiers, files et chevauchements (C-30)

| Fichier | File proposée |
|---|---|
| `src/backend/modules/access/service.ts` (registre l. 596) | `uc08-FRR` (intégrée `45794a5f`) → **`uc08-LIRE`** → **`uc08-HIST`** → **`uc08-LST`** → `uc08-SWR` → `pil-PIL-V` (à son tour ; fonction commune) → `uc08-FIP-a` → `uc08-G1b` → `uc08-G1c` → `uc08-G3` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si) → `uc08-T2a` → `uc08-G1r-b` → `sd-T4` ; retirer `uc08-RO-2`, `uc08-T1g-e` ; `SEC-2c` n'y passe pas |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` (l. 594) | `sd-T1c` → `uc08-RJ` → « à leur tour » : `sec-SEC-2a-cat` (après `SEC-2a`), `SAV-2`, `pil-PIL-CR-2`, `uc08-G1b`, `uc08-G1c`, `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a`, tranches d'AP |
| `src/core/access/{decision,delegation,designation,presets}.ts`, `domains.ts`, `grid.ts` | `uc08-G1a` → `uc08-G1b` |
| `src/core/contracts/api/access.ts`, `src/backend/modules/types.ts` | coordination : G0, puis commits de contrat de G1b, G1c, PIL-V (D-SEC-4), T1g-n, T2a |
| `src/backend/workspace/session.ts` | `uc08-LIRE` |
| `src/backend/modules/meetings/**` | `uc08-ACCEPT` → `uc08-FIP-a` → `uc08-G1b` (`guests.ts`) → `uc08-T1g-n` → `pil-PIL-CR-2` à son moment A |
| `src/backend/modules/core/**` (l. 603) | `uc08-ACCEPT` (`proposals.ts`, déjà lancée) ; puis à leur moment A : `stu-T3a`, `stu-T4`, `stu-T5`, `uc08-G1c` (`projects.ts`) |
| `src/backend/modules/documents/service.ts` (zone SD) | `uc08-REGEN` (livrée) → `uc08-REGEN-f` → file de SD (`sd-FUITE-PC`…) ; `uc08-REGEN-P` à son tour, après PIL-V |
| `src/backend/modules/access/reach.ts` (lu par le point) | `uc08-FIP-a` → `uc08-G1b` → `uc08-G1r-b`, chacune relue par SD |
| `docs/guide/**` (l. 601) | `uc08-G4a` → puis, à leur tour avec STU, PIL et SAV : `uc08-FIP-b`, `uc08-G4b`, `uc08-T2b` (m4) |
| essais partagés `acces-canaux-reunion`, `acces-fuites-preparation-divergences`, `acces-rattachement-reunion` | un responsable à la fois (C-8) : LIRE, puis LST, FIP-a, G1b |

### 3.12 Ordre et état

Définition (C-17) : **prête** = aucune question ouverte, fichiers disjoints de toute tranche en construction, intégrable seule sans
rouvrir un défaut, essais capables d'échouer.

| N° | Tranche | État | Après | Attend aussi |
|---|---|---|---|---|
| 1 | **LIRE** | en construction (autre agent) | FRR (intégrée) | O-20 (C-35) avant l'intégration |
| 2 | **HIST** | en construction (autre agent) | LIRE (file) | — |
| 3 | **REGEN-f** | commitée dans son arbre (`ba3586e3`), à relire | REGEN (livrée `5b62df41`) | — |
| 4 | **ACCEPT** | en finitions | — | seconde relecture |
| 5 | **LST** | **prête si cette relecture l'approuve** | HIST (file) | — |
| 6 | SWR | prête si approuvée | LST | — |
| 7 | PW, G4a | prêtes | — | — |
| 8 | RJ | en file | `sd-T1c` | — |
| 9 | FIP-a ; FIP-b | en file | LST, ACCEPT ; FIP-a | — |
| 10 | REGEN-P | en file | PIL-V, D-SEC-4 | — |
| 11 | G0 | à la coordination | approbation de la relecture | validation du format (C-34) |
| 12 | G1a | en file | G0 | **validation du chiffrage** (§4.4) |
| 13 | G1b ; G1c | en file | G1a, LIRE, HIST, LST, FIP-a, ACCEPT, RJ ; G1b | idem |
| 14 | G2 ; G3 ; G4b | en file | G1b ; G2 ; G2 | idem |
| 15 | T1a, T1b, T1c ; T1g-n, T1g-e | en file | G3 (file) ; FIP-a, T1c | — |
| 16 | T2a, T2b | en file | G1b, T1g-n ; T2a, T1b, FIP-b | — |
| 17 | G1r-b | en file | `sd-ECRIT-COPIE-a` à `-d` | **validation du chiffrage de SD** (REV-DR-6) |

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : LIRE, HIST, LST, SWR, REGEN, ACCEPT, FIP-a refusent ou filtrent en plus ; PW
retire du code sans appelant ; G4a corrige un texte ; RJ ouvre le seul rejet décidé ; G1a ne branche rien (`presets.ts` inchangé) ;
G1b n'ouvre que ce que la grille accorde, aux seuls rôles à grille (instantané `acces-sens-inchange`), et ne retire à aucun compte
d'aujourd'hui l'écriture depuis son PC (portée reçue inchangée sans grille, M7) ; G1c ouvre la création décidée ; G3 ne convertit qu'avec
la confirmation de chaque élargissement ; G1r-b vient après l'écriture depuis une copie.

## 4. Décisions et demandes

### 4.1 Décisions et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| UC08-V18-SUITE | fuites d'abord (LIRE, HIST, puis LST) ; grille relue une dernière fois, construite seulement après approbation et validation du format | §3.12 |
| REV-DR-3, 4, 10 | grille, neuf modèles, personnalisation ; « le concerne » borné (ses éléments, ses réunions seules, documents liés à ses éléments) | §2.2 ; G0 à G4b |
| REV-DR-8, UC08-E1-LIRE, UC08-DESIGNE-LIT | lire pour écrire, partout ; une liste ne rend que ce qui est lu | LIRE ; LST ; HIST ; G1a |
| REV-DR-9 | aucune lecture seule à part ; IA refusée au compte `partial` en v1 | PW ; G1b |
| REV-DR-6, 7 | écriture depuis son PC, serveur qui vérifie ; portée reçue des rôles à grille, puis de tous après SD | SD ; G1b ; G1r-b |
| REV-DR-11, REV-DO-3 (c), REV-IA-5 (b) | ligne Import (fichier du PC compris) ; connexions serveur et messagerie : Réglages | §2.2.1 ; CF ; SEC |
| REV-DR-12 (a) à (h) | modes abandonnés ; CDC partiel reporté ; brouillon lisible ; invité réunion par réunion ; connexions à l'administrateur ; l'assistant Administration n'aide pas à régler la grille ; pas de droits par champ | §2.2 ; §2.2.7 |
| REV-RE-1, 2, 5 | ACCEPT (« Valider » ou « Modifier », voir, valeurs retenues) ; ligne Enregistrements ; publier = Modifier | ACCEPT ; §2.2.1 |
| REV-PI-1, 2, 5 | « Valider » sur Phases (rouvrir compris) ; portefeuille selon la grille ; tout voir pour valider | §2.2.1 ; SEC ; PIL-V |
| REV-DO-1, REV-DO-3 (a), (b), UC08-REGEN | Modèles : Modifier publier compris pour Admin et Responsable, Voir pour les autres ; générer exige de tout voir ; dépôt sans régénérer | REGEN ; §2.2.3 ; §2.2.4 |
| REV-DE-3 (a), (b), REV-ST-2, REV-IA-3, REV-IA-5 (c) | lignes et modèles par défaut ; créateur responsable | §2.2.4 ; G1c |
| UC08-RJ-TOUS ; D-UC08-3, 5, 6, 7 (1), 8 ; D-SD-8 ; Q-DOC (a) | rejet sur la réunion ; boutons absents ; ni champ ni vue réservée ; titres consignés ; documents produits à l'invité | RJ ; T2 ; FRR ; FIP |

### 4.2 Interprétations [P], restrictives et réversibles

- LIRE : « lire l'élément » = la lecture qui le rend dans son module, sans permission dérivée ; la création n'est pas une modification.
- LST : un lien n'est rendu que si ses deux extrémités sont lues.
- HIST : un événement suit l'élément auquel il se rattache (détails selon la construction).
- REGEN : les éléments utilisés sont ceux que lit la construction du rendu, tous les éléments d'un type listé et tout identifiant
  référencé compris.
- ACCEPT : « voir » se décide sur l'élément tel qu'il est et tel qu'il serait ; « Valider » aussi sur les valeurs retenues.
- Grille : un type appartient à une seule ligne d'éléments ; « le concerne » ne crée jamais et ne passe pas par les éléments produits
  d'une réunion ; liens écrits seulement par qui modifie tous les éléments ; vues à agrégats sans « le concerne » ; Enregistrements suit
  Réunions.
- IA (m9) : « en v1, l'IA ne travaille pas sur une copie partielle » est lu comme « sur un projet où la portée du compte est partielle »,
  y compris sur le PC qui détient tout le projet, et pour les écritures (`run`, `ask`, `extractActions`) : c'est plus large que la lettre
  (« copie partielle »), plus simple et sûr ; réversible.
- Neuf modèles : contenu proposé ; aucun ne change un rôle existant.

### 4.3 Demandes à la coordination

Réponses déjà données (C-3, C-21, O-20, O-21, C-22 ; `REP-20261023-STU-SAV-PIL-SEC.md`) : valables, sauf ce qui cite RO-2, RO-1s,
ACC-1b, ACC-3, ACC-4.

- **C-30** (files) : celles du §3.11 ; en particulier HIST et LST après LIRE, SEC-2c hors d'`access/service.ts`, PIL-V « à son tour » après
  SWR, G1r-b en fin de file ; `meetings/**` et `core/**` avec ACCEPT ; `documents/service.ts` avec REGEN-f et REGEN-P.
- **C-31** : C-3 d'`access/**` à COORD pour `uc08-HIST`, `uc08-LST`, `uc08-SWR`, `uc08-G1b`, `uc08-G1c`, `uc08-G3`, `uc08-G1r-b` (comme
  pour LIRE) ; de `src/core/access/**` pour `uc08-G1a`, `uc08-G1b` ; de `session.ts` pour `uc08-LIRE` ; de `core/proposals.ts` pour
  `uc08-ACCEPT` ; passage de `documents/service.ts` à `uc08-REGEN`, `-f`, `-P` (cédé par SD) à inscrire.
- **C-32** (M9) : prédicat « lit chaque élément » dans `access`, écrit par PIL-V, exposé par le port du décideur à blanc (D-SEC-4) ;
  REGEN-P y fait passer REGEN ; STU-10 l'emploie. Le registre (« si REGEN arrive la première, elle écrit la fonction ») est à corriger :
  REGEN est arrivée la première, mais hors d'`access`.
- **C-33** : C-3 de `partial-write.ts` et de son essai de `uc08-RO-1s` à `uc08-PW`.
- **C-34** : **valider le format de la grille** (§2.2, points du §2.2.8) et écrire G0 **après l'approbation de cette relecture** ;
  transmettre le §2.2.1 à STU (STU-4 A reprise), SEC (SEC-3r, portefeuille, Journal), CF (ligne Import ; distinction fichier du PC /
  serveur dans `connectors.create` et `update`), AP (IA refusée au compte `partial`), SD (portée reçue, `sd-SRV-VERIF-c`, `participantsOf`
  au point), PIL (P-9).
- **C-35** : notes du §9 ; FRR « intégrée » au registre avec `45794a5f` (O-20).
- **C-36** (D-SEC-3) : inscrire la conséquence pour la grille : la ligne Portefeuille sur un projet n'a d'effet qu'après
  `sec-SEC-2a-cat` ; `backup.auditFacets` et `auditIntegrity` (espace) : à voir avec SEC-2c (portée quelconque, filtrée).
- **C-37** (LST) : lever la limite écrite « `links.list` sans filtre » (`REP-20261009-0940` point 6, choix [C] du 2026-10-09, fait pour
  les copies réduites) au nom de REV-DR-8 (« partout ») ; l'extrémité de remplacement (D8) reste servie ; essais adaptés par LST
  (§3.5).
- C-1, C-2, C-5, C-8, C-10, C-15, C-17, C-19 : inchangées ; C-11 : reprise par LIRE ; C-16 : sans objet.

### 4.4 Questions au propriétaire

**Aucune question nouvelle.** Le plan de reprise demande que le propriétaire valide les chiffrages de REV-DR-6, 7 et 9 avant
construction ((e) 4 ; REVUE l. 54-55). La grille est la part « PC » de REV-DR-9 ; G1a à G4b en dépendent ; G1r-b dépend aussi de la
validation du chiffrage de SD (écriture depuis une copie, `sync-documents-chiffrage-2026-10-23.md`, non relu). Texte prêt à poser,
**après l'approbation de cette relecture et la validation du format** (le chiffrage peut encore changer d'ici là) :

> **Q-UC08-COUT — Construire la grille des droits ?** La grille donne à l'écran des droits un tableau simple (Aucun, Voir,
> Modifier, « seulement ce qui le concerne ») et neuf modèles modifiables ; les rôles d'aujourd'hui restent tels quels tant que
> l'administrateur ne les convertit pas. Exemple : Marc crée le compte de Carla avec le
> modèle « Intervenant » ; Carla fait avancer ses actions et dépose la nouvelle version du devis, sans rien supprimer. Coût estimé :
> 31 à 48 heures de travail d'agent pour la grille sur les PC (contrat, noyau, écran, conversion des rôles, guides), sans compter
> l'écriture depuis une copie, chiffrée à part par la session SD.
> 1. **Oui, construire dans cet ordre (Recommandé)** : contrat, noyau, écran, puis conversion des espaces existants.
> 2. Construire d'abord le noyau et l'écran, la conversion des rôles existants plus tard.
> 3. Attendre.

### 4.5 Points ouverts sans question

Alignement de l'invité (I-e) ; E3 (C-19) ; liens `produced_by` créés avant E2 ; refus à blanc non tracés ; aperçu d'un modèle réservé à
qui lit tout l'espace ; attribution du créateur au point (même identifiant au rejeu, G1c, avec SD) ; Windows et facturation de la
recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : LIRE en un seul point de `check()` et d'`authorizeServiceWrite` ; LST et HIST dans `filterResult` ;
  FIP ; balayage du catalogue fait par FHL, complété par l'inventaire des lectures non filtrées (§8, B1).
- **Grille plus large qu'un rôle d'aujourd'hui** : un rôle sans grille ne change pas (instantané) ; les cinq modèles comparés à
  `presets.ts` ; conversion seulement avec confirmation de chaque élargissement.
- **Trou dans les lignes** : instantané des 304 places.
- **Poste ou point ancien plus large** : aucune donnée nouvelle n'est lue comme une permission sans condition (S5).
- **Essais existants rendus rouges** : relevés pour LIRE (v18) et LST (§3.5).
- **Travaux concurrents** : LIRE, HIST, REGEN-f, ACCEPT en construction ; files du registre (C-30) ; P-8 avant chaque tranche.
- **Charge** : LST par lots et raccourci (S8) ; développement de la grille mémorisé ; SWR.

## 6. Estimations [H]

R-52 : « estimations en durée réelle » ; environ une heure par 100 lignes de source, essais et un tour compris.

| Tranche | Durée d'agent | Attente |
|---|---|---|
| LIRE, HIST | 2 à 3,5 h ; 2 à 3,5 h | en construction |
| REGEN-f, ACCEPT (finitions) | 1 à 2 h ; 1 à 2 h | en construction |
| LST, SWR | 1,5 à 3 h ; 0,5 à 1 h | approbation de cette relecture |
| PW, G4a, RJ | 0,5 à 1 h ; 1 à 2 h ; 1 à 2 h | — ; — ; `sd-T1c` |
| FIP-a, FIP-b ; REGEN-P | 3,5 à 5 h ; 2 à 3,5 h ; 1 à 2 h | LST ; FIP-a ; PIL-V |
| G0, G1a, G1b, G1c, G2, G3, G4b | 1 à 2 h ; 4 à 6 h ; 10 à 15 h ; 3 à 5 h ; 8 à 12 h ; 3 à 5 h ; 2 à 3 h | validation du format et du chiffrage |
| G1r-b | 1 à 2 h | SD |
| T1a, T1b, T1c, T1g-n, T1g-e | 6 à 9 h ; 3,5 à 5,5 h ; 2 à 3,5 h ; 5,5 à 8 h ; 1,5 à 2,5 h | G3 |
| T2a, T2b | 3 à 4,5 h ; 6 à 10 h | G1b, T1g-n |

Grille (G0 à G4b) : **31 à 48 h** ; fuites restantes (LST, SWR, finitions) 4 à 8 h ; total de la fiche **76,5 à 123,5 h**. Aucune
bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes v19** : `…/scratchpad/v19/` (`zz-uc08v19-sondes.test.ts`, `sonde-lst.py`, `classify19.py`, sorties `out-*.txt`,
  `classify19-out.txt`, `full-lst.txt`, `lst.log`). Commandes : `git worktree add --detach /dev/shm/uc08v19/tree 5b62df41` ;
  `ln -s <dépôt>/node_modules /dev/shm/uc08v19/tree/node_modules` ; `python3 -I sonde-lst.py /dev/shm/uc08v19/tree` ; copier l'essai
  dans `tests/integration/` ; `UC08_OUT=<sortie> TMPDIR=/dev/shm/uc08v19/tmp npx vitest run tests/integration/zz-uc08v19-sondes.test.ts`
  (sans garde), puis avec `UC08_LST=1`, puis `UC08_LST=1 UC08_LST_ENDS=one` (mutation) ; suite complète : `UC08_LST=1 UC08_LOG=<journal>
  npx vitest run --maxWorkers=2` (arrêtée) ; relevé ciblé : `UC08_LST=1 UC08_LOG=<journal> npx vitest run --maxWorkers=2 $(cat cibles.txt)`,
  témoin sans la variable ; `python3 -I classify19.py ../v18/rev/rules.json` ; `git worktree remove --force
  /dev/shm/uc08v19/tree`.
- **Sondes v18 et de sa relecture** : `…/scratchpad/v18/` et `…/v18/rev/`.
- **À rejouer avant chaque tranche** : la sonde de la tranche à la tête de sa file ; avant G1b : `acces-sens-inchange`.

## 8. Réponses à la relecture de la v18

| Constat | Réponse | Où |
|---|---|---|
| **B1** listes | Le filtrage objet par objet de `items.list` et `links.list` est conçu (deux extrémités pour un lien ; une extrémité de remplacement compte comme lue) ; un seul essai existant change, voulu (limite écrite levée, C-37) [V : 43 fichiers] ; la fuite existe déjà sans la grille [V : S1 rôle de groupes, S2 permission avancée et export de vue], d'où la **tranche de fuite LST**, en file après HIST. La grille compile les listes sans condition (règle 2) : plus de dilemme, la liste de Carla ne rend que ses éléments [V : S7]. Inventaire des 72 lectures de cible projet ou espace sans cas de `filterResult` [V : script sur `rules.json` et `filterResult`] : `items.list` et `links.list` rendent des éléments (avec `exportView` et le courtier des extensions, qui passent par `items.list`) ; `baselines.list` rend l'identifiant d'une demande de changement (`changeId`), retiré aussi par LST ; les autres rendent des réglages, des nombres ou relèvent d'une autre tranche (HIST, SEC-2c, SEC pour les extensions) ; les vues à agrégats ne sont pas compilées avec « le concerne » (règle 4) | §1.3, §1.4, §2.2.1, §3.5 |
| **B2** historique | HIST, en construction ; d'ici là Historique sur Aucun pour Intervenant, Secrétaire et Direction ; le Gestionnaire financier lit tout | §3.2, §2.2.4 |
| **M1** champ `mine` | Forme « règle » `CONCERNS_RULE`, toujours fausse pour le code ancien, sans exception, et traitée en condition par tous les sites `rule === null` [V : S5] ; l'opération nouvelle est écartée [V : S5b] ; les phrases « le reste ne change pas » et « moins, jamais plus » sont maintenant exactes | §2.2.2 |
| **M2** portée « trait » | Abandonnée : la grille est développée en portées existantes (espace ; type avec projet, par méthode) ; `AccessScope` et le contrat des extensions (CH-35) ne changent pas ; resserrement pour les lecteurs de tout ; règle 3 : un type, une ligne | §2.2.2 |
| **M3** valeurs par défaut | REV-DO-1 : Modèles sans colonne Valider, Responsable publie, Voir pour les sept autres ; REV-ST-2 et STU-4 A : `packs.import` dans Publier (Administrateur) ; REV-DE-3 (b) : `anyScope` et G1c (créateur responsable, modèle modifié ou supprimé, pas d'élévation) ; REV-IA-5 (b) : `connectors.create`, `update`, `archive` dans Import (Responsable), secrets, politique et messagerie dans Réglages | §2.2.1, §2.2.4 |
| **M4** écritures | Les cinq modèles comparés à `presets.ts` (essai de G1a), aux seuls écarts décidés ; Valideur avec ses gestes précis en avancé ; Responsable garde Extensions (ligne nouvelle), `providers.test` (IA), Import ; liens seulement à qui modifie tout (Secrétaire : aucun) ; ligne Charge à part pour le Contributeur | §2.2.1, §2.2.4 |
| **M5** couverture | Tables A et B complètes ; 304 sur 304, 0 orpheline, 0 double [V : `classify19.py`] ; `shell.*`, `projects.list`, `imports.*Status`, `extensions.inspect`, `origins`, `sync.contentDeliveries` placés ; Carla ouvre le devis lié (`shell.openPath` suit la ligne Documents et « le concerne ») ; plus de jokers ; l'essai porte sur une place par capacité, familles comprises | §2.2.1 |
| **M6** `anyScope` | D-SEC-3 citée (portefeuille d'un projet après `sec-SEC-2a-cat`) ; colonne « effet sur un projet » ; filtres et intégrité du journal : espace, à voir avec SEC-2c (C-36) | §2.2.1, §4.3 |
| **M7** copie en lecture seule | Portée reçue changée seulement pour les rôles à grille ; rôles sans grille inchangés jusqu'à G1r-b, après `sd-ECRIT-COPIE` ; aucun compte d'aujourd'hui ne perd l'écriture depuis son PC ; le Gestionnaire financier lit tout (`entire`). Dépendance à SD écrite : l'Intervenante et le Secrétaire n'écrivent depuis leur propre PC qu'avec `sd-ECRIT-COPIE-a` et `-b` (REV-DR-6) ; avant, ils écrivent depuis le PC qui détient le projet ; la recette « depuis son PC » de ces deux modèles attend SD | §2.2.6, §3.8 |
| **M8** refus de LIRE | Dans LIRE (consigne de construction) : détails vidés, `session.ts` dans ses fichiers, essai et mutation | §3.1 |
| **M9** P-8, PIL-V, fonction commune | P-8 refait (126 branches, PIL, SAV, SEC, STU, SD lues) ; PIL-V et HIST dans la file ; SEC-2c retirée de la file ; prédicat commun dans `access` par PIL-V, port D-SEC-4, REGEN-P (C-32) ; D-SEC-11 (SWR) | §1.5, §3.3, §3.6, §3.11 |
| **M10** conversion | Écart sur le triplet, élargissements nommés, conversion refusée sans confirmation de chacun ; portée d'objet gardée en avancé | §2.2.6, G3 |
| **M11** élévation par les lignes | `setGridLines` exige « toutes les capacités » sans règle ; essai et mutation ; `setRoleGrid` soumis à `canDelegate` | §2.2.5 |
| **M12** `concerns` | Port nouveau `participantsOf` (réunion seule) au lieu de `guestsOf` [V : S6, débordement réel] ; documents liés seulement à ses éléments, sans `produced_by` (le compte rendu n'est jamais « lié ») ; ports et fichiers dans G1b ; `accountReadsItem` reçoit les modules du point ; essais négatifs avec mutation. Précision : en équipe, `links.create` refuse `produced_by` [V : S6] ; le débordement venait des acceptations | §2.2.3, G1b |
| m1 | Efforts alignés sur le README : toute construction d'accès en xhigh, toute relecture hostile en xhigh | §3 |
| m2 | Références refaites à `5b62df41` (`proposals.ts` l. 477 et 494, `meetings/access.ts` 45 lignes, `projectReach` l. 54-94) ; cas rouges de LIRE attribués à la sonde de la relecture | §1.2, §3.1 |
| m3 | O-20 écrite comme condition d'intégration de LIRE ; LIRE inscrite dans la file | §3.1, §3.11 |
| m4 | T1a après G3 ; G4b à son tour dans `docs/guide/**` | §3.11, §3.12 |
| m5 | G1a ne touche pas `presets.ts` (constante nouvelle) ; G1b la branche | §3.8 |
| m6 | Plus de colonne : grille dans `access_settings` ; concordance inchangée | §2.2.2 |
| m7 | Sauvegardes sur Voir pour tous [D] ; `sync.status`, `recordings.settings` au socle ; `access.projectReaderCount` dans Enregistrements | §2.2.1 |
| m8 | (g) relu : l'assistant n'aide pas à régler la grille ; il relève de la ligne IA | §2.2.7 |
| m9 | Interprétation écrite | §4.2 |
| m10 | Liste sans création ni suppression | §2.2.3 |
| m11 | Plus de doubles : noms exacts, tables A et B | §2.2.1 |
| m12 | Dépendances de la validation du chiffrage écrites ; question prête | §3.12, §4.4 |
| m13 | REGEN et ACCEPT décrites à l'état de leurs arbres, placement exact de REGEN | §3.3, §3.4 |
| m14 | `acces-sens-inchange` créé par G1a ; `access-contract.test.ts` marqué nouveau | §3.8 |
| m15 | Les neuf modèles montrés au propriétaire avant G1a, avec les écarts décidés | §2.2.4 |

**Retiré ou changé depuis la v18** : portée « trait » ; champ `mine` ; colonne `grid` et migration `access.0003` ; colonne Valider des
Modèles ; jokers de la table ; prédicat « lit chaque élément » laissé au choix (C-32 tranchée en proposition) ; SEC-2c dans la file
d'`access/service.ts` ; Historique sur Voir pour les modèles partiels ; changement de la portée reçue pour tous à G1b. Relectures
précédentes : v18 (ce tableau) ; v17 et antérieures : réponses dans les versions du dépôt (`b85c3639`, `094e1efa`, `8adfbe26`, §8).

## 9. Livraisons et notes pour la coordination

**E2-b** et **FRR** : intégrées le 2026-10-20 par `45794a5f` ; notes inchangées depuis la v18 (journal des contrats, STATUS, limites de
FRR à faire acter, registre O-20). Ajout : la limite « Wo garde i2 et i6 » de FRR tombe avec LIRE.

**REGEN** — livrée sur la branche, **non intégrée** (aucune empreinte d'intégration) :

```text
Tranche : REGEN (UC : UC-08 M1-h, UC-25, UC-36) — commit 5b62df41 sur claude/chantier-uc08-visibilite, base 4f14dcde
  (même code que 20fc84d2, approuvé au second tour)
Fichiers : nouveaux tests/integration/acces-regeneration.test.ts ; modifiés src/backend/modules/documents/service.ts
Note pour le journal des contrats : module documents, comportement, aucun schéma — en équipe, documents.generate (régénération et
  création) est refusé (FORBIDDEN, reason: 'generation_unread', capability: 'documents.generate', message unique) si le compte ne lit
  pas chaque élément que le remplissage reprend : fiche, document, tous les éléments vivants des types listés, tout identifiant d'un
  champ « référence » repris (vivant, supprimé, d'un autre projet ou inconnu) ; décision à blanc, avant la conservation de la copie
  de travail, jamais au rejeu reçu ; additif, mode individuel et lecteur de tout inchangés.
Note pour STATUS (UC-08) : M1-h fermée sur le poste par uc08-REGEN (livrée, à intégrer) : générer un document exige de lire chaque
  élément repris ; côté serveur, REV-DO-3 (a) reste à SD.
Commandes et résultats : acces-regeneration 17/17 (13 rouges sur la base) ; 24 fichiers qui appellent documents.generate 300/300 ;
  npm run typecheck, lint:boundaries, lint:overlaps sans erreur ; suite complète 5 514 verts, 12 échecs (10 d'environnement connus,
  2 délais sous charge, verts rejoués seuls) ; e2e 16/16 avant l'amend, non relancé après ; revue indépendante : approuvée au second
  tour (rev-regen2.md : 0 bloquant, 0 majeur, 7 mineurs) ; npm run verify après fusion à blanc sur la coordination : à faire.
Limites et décisions ouvertes : serveur (SD, sd-SRV-VERIF-d) ; document cible illisible non repris → LIRE ; oracles résiduels (au
  moins un élément caché, temps faible) ; refus non tracé ; défaut antérieur de la transaction de generate (à SD) ; cession C-3 de
  documents/service.ts à inscrire ; previewTemplate plus large ; mineurs (e) à (h) → uc08-REGEN-f (ba3586e3 dans son arbre, à relire).
```

**ACCEPT**, **LIRE**, **HIST** : livraison à venir, même gabarit.

Gabarit d'une entrée de livraison (titre du commit `uc08-<tranche> : …`, règle O-20) :

```text
Tranche : <nom> (UC : …) — commit <empreinte> sur claude/chantier-uc08-visibilite, base <empreinte de la coordination>
Fichiers : <nouveaux> ; <modifiés>
Note pour le journal des contrats : <changement> (ou « aucune »)
Note pour STATUS (UC-08) : <phrase proposée, avec l'état de la légende>
Commandes et résultats : npm run check (<résultat>) ; npx vitest run <essais> (<n> réussis, rouges avant : <n>) ;
  npm run verify après fusion à blanc sur la coordination ; revue indépendante : <verdict>
Limites et décisions ouvertes : …
```
