> **Proposition de conception, version 19.3, rédigée le 2026-10-25** dans la session UC08. **Livrées le 2026-10-25, à intégrer (approuvées) : uc08-FF, uc08-LIRE, uc08-LIRE-f, uc08-HIST, uc08-HIST-f** (branche jusqu'à `5346048c`, §9) ; uc08-LST en construction. **La v19.2 est approuvée** (relecture du
> 2026-10-25, `…/scratchpad/v19/relecture-v192.md`, résumé en annexe ; mineurs m1 à m3 reportés, §8.1) **et intégrée** par la
> coordination (`4b6057c5`, branche jusqu'à `1195eee6`). La v19.3 reporte, **avant G0**, les choix de la coordination sur le format
> de la grille : C-34 est **validé avec choix** (`docs/coordination/reponses/REP-20261025-POINT-0344.md` §3, points (1) à (9), défauts
> D1 à D3 de G0) ; le point (8) change la conception de LST (§3.5). Les numéros de ligne sont refaits à la tête. Cadre :
> **UC08-V18-SUITE** (`docs/DECISIONS.md` l. 223) : « Fuites d'abord + un tour (Recommandé) » ; **aucune grille n'est construite avant
> que la relecture l'approuve et que la coordination valide le format** : les deux sont faits ; reste la validation du chiffrage
> (Q-UC08-COUT, posée au propriétaire par la coordination, §4.4) avant G1a. Statut : **approuvée (v19.2) ; v19.3 : choix C-34
> reportés**.
> Branche `claude/chantier-uc08-visibilite`, tête **`1079ea7f`** (celle de la coordination `claude/cool-curie-c6snmd`), **poussée**
> (`origin` à `1079ea7f`) : intégration d'UC08 (`4b6057c5`), de `stu-C2` (`9e9208de`) et de `pil-PIL-V` (`28891d29`), REP
> (`1079ea7f`). Seul ce fichier est modifié, sans commit. Aucune sonde nouvelle : les choix sont reportés tels que le REP les écrit ;
> numéros de ligne relus à la tête (`git diff -U0 1cbae785 1079ea7f`, `sed -n`).

**Légende.** **[V]** vérifié (fichier:ligne à la tête `1079ea7f` ; commande ou sonde nommée) ; **[D]** décision du propriétaire, citée mot pour
mot ; **[C]** choix de la coordination (réversible) ; **[H]** hypothèse ; **[P]** proposition de cette conception ; **[O]** point ouvert.

# Fiche de conception `uc08-visibilite`, version 19.3 : UC-08 et UC-36, la grille des droits fait foi

## 0. Synthèse

1. **Fuites d'abord** [D UC08-V18-SUITE]. État au 2026-10-25 (§3) :
   - **REGEN** intégrée (`c0e0344e`) ; **REGEN-f**, **ACCEPT**, **ACCEPT-f** et **BLANC** (D-SEC-11) intégrées par `4b6057c5` ;
     `pil-PIL-V` intégrée (`28891d29`) ;
   - **LIRE** et **HIST** rebâties sur l'assemblage (`444d36ae`, `4a7c0c40`, branche locale `uc08-lh-asm` sur `1079ea7f`), **en seconde
     relecture** : la lecture est décidée **avant** la capacité ; tout refus d'écriture de service est vidé ; les événements rattachés
     suivent leur élément ;
   - **LST** (listes filtrées objet par objet) : conception approuvée (v19.2), **changée par le point (8) de la coordination** : une
     dépendance vers un élément d'un autre projet que le compte ne lit pas n'est plus retirée ni masquée ; elle est montrée par son
     titre et son état [D R-48 Q-12, Q-13] (§3.5) ; **prête dès l'intégration de LIRE et HIST**.
2. **Grille** (§2.2), rien n'est construit : **format validé par la coordination avec neuf choix** (§2.2.8) et trois corrections de G0
   (D1 à D3) ; N1 (création de projet bornée aux portées projet et espace, par un champ `createScope` lu par une seule fonction), N2
   (état de décision distinct de `load()`), N4 (toute délégation se calcule sur les permissions développées) ; 304 capacités sur 304
   classées, avec 45 exceptions (aucune méthode nouvelle depuis : `git diff 1cbae785 1079ea7f`).
3. **Tranches dans l'ordre** (§3.12) : `access/service.ts` : FRR, BLANC, PIL-V (intégrées) → LIRE → HIST → LST → FIP-a → chaîne de la
   grille. **G0 devient prête** : UC08 la construit (REP §3, « corrections de G0 demandées à UC08 avant son commit de contrat ») ;
   G1a attend la validation du chiffrage. Finitions d'essais **uc08-FF** (REGEN S4, ACCEPT Rht), PW, G4a : prêtes ; RJ en file.
4. **Questions au propriétaire** : aucune nouvelle de cette fiche. Q-UC08-COUT (chiffrage) et les mots de la case `validate` sont posés
   par la coordination (REP §4). **Réponses à la coordination** au §4.6.

## 1. État réel vérifié

### 1.1 Décisions qui font cette version

**Nouveau en v19.3** : (a) [C] **C-34 validé avec choix** (`REP-20261025-POINT-0344.md` §3, 2026-10-25) : neuf choix (§2.2.8) et trois
corrections de G0 (D1 à D3, §3.8) ; (b) [D] **R-48 Q-12, Q-13** (2026-10-05) : « Dépendance vers un projet qu'on ne lit pas : on en voit
le titre et l'état » (réponse en bref, `docs/revue/droits-themes-2026-10-20.md` l. 151, verdict « reste valable » le 2026-10-20) ;
le REP en tire le refus du retrait et du masquage de n4 (§3.5).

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

### 1.2 Code existant (fichier:ligne à `1079ea7f`)

Depuis `1cbae785` (v19.2) [V : `git diff -U0 1cbae785 1079ea7f`] : `access/service.ts` a **45 lignes de plus** (PIL-V : après les
l. 397, 775, 830, 1591 et 3291 de `1cbae785` ; décalage +10 de la l. 398 à 775, +11 jusqu'à 830, +24 jusqu'à 1591, +42 jusqu'à 3291),
`core/handlers.ts` 14 (stu-C2 : +1 avant la l. 77), `entities.ts` 20 (stu-C2) ; `catalog.ts`, `decision.ts`, `presets.ts`,
`core/proposals.ts`, `meetings/**`, `documents/service.ts`, `session.ts` inchangés ; aucune méthode nouvelle (`api/core.ts` : paramètre
`toKey` seulement), donc les mêmes 369 capacités, dont 65 toujours permises et 304 précisées [V : `buildRules` à `1cbae785`,
`v191/rules-head.json`, catalogue et paramètres inchangés depuis].

- **Catalogue** (`src/core/access/catalog.ts`, 702 lignes) : 369 capacités, dont 65 toujours permises et 304 précisées
  (`buildRules`, relevé `v191/rules-head.json`) ; `items.list` l. 189 (cible projet, type si une seule clé `typeKeys`),
  `links.*` l. 197-199, `proposals.accept` l. 209 ; `history.list` l. 213 ; `projects.list` l. 161 (`anyScope`) ; `projects.create`
  l. 164 (espace, sans `anyScope`) ; `meetings.updateAgendaPoint` à `rejectProposal` l. 254-267 en `entity()` ; `documents.inspectFile`
  l. 282 et `shell.openPath` l. 145 (cible fichier, `anyScope`) ; `portfolio.overview` l. 335 (espace, sans `anyScope`) ;
  `recordings.settings` l. 490 (espace, sans `anyScope`).
- **Modèles** (`src/core/access/presets.ts`, 65 lignes) : cinq préréglages l. 12-61 ; Responsable = toutes les lectures + toutes les
  écritures (natures) ; Contributeur l. 26-38 ; Valideur l. 39-54 (gestes précis) ; Observateur l. 55-60.
- **Décision** (`src/core/access/decision.ts`) : `scopeCovers` l. 52, `decide` l. 205 (une règle sans objet visé refuse ; `anyScope`
  accepte une permission sans règle de n'importe quelle portée pour une cible d'espace). **Condition** : `evaluateCondition`
  (`src/core/domain/conditions.ts` l. 78-141, opérations `all`, `any`, `not`, `filled`, comparaisons, `in`) ; schéma `ConditionSchema`
  (`src/core/contracts/method.ts` l. 107-127, union stricte). **Délégation** : `canDelegate` (`delegation.ts` l. 73).
- **Service d'accès** (`src/backend/modules/access/service.ts`, 3 384 lignes) : `load()` l. 566 (rôles lus tels quels, `toRole`
  l. 378), lu par 54 sites, décisions et éditions mêlées (§2.2.2) ; `authorizeServiceWrite` l. 613 ; `accountWritesInProject` l. 717 ;
  `accountReadsItem` l. 733 (sans les modules, utilisé par le point) ; `check()` l. 759 (refus de PIL-V l. 842-855) ;
  **`filterResult` l. 946-1119** : ni `items.list` ni `links.list` n'y ont de cas, la branche par défaut rend le résultat tel quel
  (l. 1116-1117) ; `portfolio.dependencies` y est masqué par `maskDependencies` (l. 949, l. 2171-2187, prédicat MC24-K-1) ;
  `readsAllLiveItems` l. 1612 ; `itemReader` l. 1702 ; `readGranted` l. 1787 ; `readsEveryItem` l. 1946 ;
  **`filterHistoryEvents` l. 2044-2069** : tout événement d'un projet est gardé dès que `history.list` y est accordé (l. 2053) ;
  `filterHistoryForAccount` l. 2152 ; `isReplacementEnd` l. 2195 ; `readsProjectDependencies` l. 2208 ; `readableItemsOf` l. 2262 ;
  garde du renommage « @moi » l. 2981-2993 ; délégation de la (dés)activation l. 2995-2998 ; `roles()` l. 3025 ; `createRole` l. 3092
  (`fromPreset` l. 3099-3104, copie `fromRole` l. 3105-3110, délégation l. 3113) ; `updateRole` l. 3119 (`permsChanged` l. 3132,
  écriture l. 3147) ; `assign` l. 3228 (`wanted` l. 3243) ; `unassign` l. 3250.
- **Gestionnaires du noyau** (`core/handlers.ts`) : `itemsList` l. 78-94 (aucun filtre) ; `assertLinkKindCreatable` l. 136-144 : en
  équipe, `links.create` refuse le genre `produced_by` (`VALIDATION`, règle 1 d'E2).
- **Appels imbriqués** : `documents.exportView` lit les éléments par `ctx.app.call('items.list', …)` (`export-view.ts` l. 82) ; le
  courtier des extensions aussi (`extensions/broker.ts` l. 420). Les deux reçoivent le résultat après `filterResult`
  (`access/index.ts` l. 131-135).
- **Invités** : `guestsOf` (`meetings/guests.ts` l. 25-43) rend les participants de la réunion **et** des réunions dont l'objet est
  `produced_by` (l. 28) et dont la pièce jointe est l'identifiant (l. 29).
- **Portée reçue** (`access/reach.ts`) : `projectReach` l. 54-94 (`entire` dès « Lire un projet » sans règle, l. 62-66) ;
  `COPY_READ_METHODS` l. 155.
- **Concordance** (`sync/concordance.ts` l. 28-42) : empreinte de chaque ligne répliquée sur `SELECT *`, colonnes comprises.
- **Dépendances** : `links.list` (`core/links.ts` l. 64-85) rend les liens du projet et, avec `includeIncoming`, les liens entrants
  d'autres projets ; la charge `toEnd` (D8 : référence, titre, état, catégorie, supprimé ; jamais projet, type ni dates,
  `entities.ts` l. 509-547) n'est servie que si la cible est absente du poste. La vue des dépendances (`portfolio.dependencies`,
  `portfolio/service.ts` l. 617-639, `buildEdges` de `core/portfolio/dependencies.ts` l. 109) est masquée extrémité par extrémité
  (`masking.ts`, `maskEnd` : ni référence, ni titre, ni état ; `nature: 'masked'`), sauf (a) élément lu, (b) projet lu, (c) « Lire les
  dépendances » sans condition sur ce projet, et l'extrémité de remplacement (`replacementEnd`, l. 47, `nature: 'replacement'`).
- **REGEN** (`documents/service.ts`) : `regenerationSources` l. 1424 ; `assertReadsEveryUsedItem` l. 1467 ; appel avant `syncOne`
  l. 1876, ou dans la transaction l. 1931. **ACCEPT** : `assertAcceptance` (`core/proposals.ts` l. 264), `decidedForCaller` l. 162.
- **Écritures de service** : `session.authorizeServiceWrite` (`src/backend/workspace/session.ts` l. 343), hors de la zone d'UC08
  (registre : TECH.capture-operations l. 261, COORD ; TECH.integrite-audit l. 311, DATA ; CH-80).
- **Écran et guides** : `src/renderer/features/access/**` ; cellule UC-08 de `docs/guide/etats.md` l. 16.

### 1.3 Fuites et manques ouverts

| N° | Constat | Preuve | Fermé par |
|---|---|---|---|
| E1, E1-b | Un compte qui écrit un élément sans le lire le modifie et reçoit l'élément entier (Wil, WilP, Wo) ; un refus d'écriture de service transmet les valeurs actuelles de l'élément (M8) | [V : sonde v18 ; relecture v18, `zz-rev18-lire` ; `rev-lhb.md` M2 : tout refus de service] | **LIRE** (reprise) |
| H | `history.list` garde tout événement d'un projet dès que l'historique y est accordé : un compte qui ne lit pas la décision reçoit son titre et sa description | [V : S4 v19, rôle fait de groupes ; relecture v18 B2 ; SEC sonde 2c ; `rev-lhb.md` M1, M2 : événements rattachés, voie « projet »] | **HIST** (reprise, D-SEC-5) |
| L | `items.list`, `links.list` et `baselines.list` (`changeId`) ne sont pas filtrés : `links.list` rend l'identifiant d'un élément illisible du projet (rôle fait de groupes) ; avec une permission « Lister les objets » plus large que « Lire un objet », la liste et l'export d'une vue rendent les éléments illisibles. Une dépendance vers un élément d'un autre projet non lu reste montrée, par son titre et son état [D R-48 Q-12, Q-13 ; point (8) du REP] | [V : S1, S2 v19] | **LST** (§3.5, v19.3) |
| M1-h | `documents.generate` remplit le modèle avec ce que le compte ne lit pas | [V : sondes du tour 3] | **REGEN** (intégrée `c0e0344e`) ; REGEN-f (livrée `a2bc1c02`) |
| ACC | `meetings.acceptProposal` décidé sur la proposition : Max crée une action sans « Créer un objet » | [V : sonde v18] | **ACCEPT** (livrée `60b9bbd9`, `d8e83285`) ; oracle d'un bit sur `proposals.accept` (Ora) : LIRE |
| D-SEC-11 | Un refus de lecture à blanc fabrique son message : `portfolio.overview` d'un compte partiel en 20,9 s | [V : SEC ; `rev-lhb.md`] | **BLANC** (intégrée `4b6057c5`) : 0,7 s |
| J | Journal de l'espace (`backup.audit*`) non filtré | [V : SEC sonde 2c] | SEC-2c (intégrée `536fd49c`) |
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
| **S5** règle « le concerne » (forme du §2.2.2) lue par le code d'aujourd'hui | `access.createRole` accepté ; `items.get` et `items.update` de l'action qui nomme Carla refusés (moins de droits, jamais plus) ; listes refusées sans exception ; aperçu « partiel » ; délégation de « Objets » sans condition par un titulaire de la règle refusée, de la même règle accordée. **Renommage** : le refus cité en v19 venait du schéma (appel sans `rev`, faux positif relevé par n2) ; avec `rev`, la garde (l. 2984 à la tête) refuse en `FORBIDDEN` le renommage par un gestionnaire sans « toutes les capacités » (la règle porte « @moi »), accorde le témoin sans règle et Marc [V : relecture v19, `zz-rev19-concerne.test.ts`, cas 1] | — |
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

**Sondes de la v19.1** (`…/scratchpad/v191/`) [V] :
- **N1, règle bornée de G1c** (`g1c-borne.ts`, sortie `g1c-borne-out.txt`, `buildRules`, `grantsFor` et `decide` de la tête) : Tia
  (écriture sur le type action), Obj (écriture sur un objet) et Rul (écriture sur l'espace sous « @moi ») sont refusés ; Lou
  (Responsable attribué sur un projet) et Cap (« Créer un projet » seule, attribuée sur un projet) sont accordés ; Contributeur refusé.
  **Mutation « `anyScope` générique »** : Tia et Obj accordés.
- **N3, raccourci de `links.list`** (`zz-v191-n3.test.ts`, garde de la relecture `sonde-lst-n3.diff` sur `1cbae785`, sortie
  `n3-out.txt`) : Léa lit tout « Travaux » ; `depends_on` entrant de « Secret » et sortant vers lui, plus un lien interne. Sans LST : 3
  liens, les deux identifiants de « Secret » rendus ; **raccourci limité à l'espace** : 1 lien, l'interne, aucun identifiant de « Secret » ;
  **mutation « raccourci au projet »** (texte de la v19) : 3 liens, les deux identifiants rendus. **Depuis le point (8) du REP
  (v19.3)**, ce résultat-là est le résultat attendu pour les deux `depends_on` de « Secret » (gardés, identifiants seuls sur le PC) ;
  le raccourci au projet redevient juste (§3.5). De même pour S1 : le lien vers l'action de « Fermé » (dépendance vers un autre
  projet) est gardé ; celui vers la décision illisible du projet reste retiré.
- **Couverture à la tête** (`classify191.py` sur `rules-head.json`) : 304 sur 304, 0 orpheline, 0 double, **45 exceptions**
  (`documents.inspectFile` passe à Modèles, n12).

**Relevé de LST par la relecture v19** : sous la garde, **tous** les fichiers d'essai qui activent le mode équipe (149, dont les 43 de
la v19) : 146 réussis, 5 échecs dont 4 d'environnement (`documents-one`) et le seul changement annoncé, `acces-fuites-balayage-complet`
l. 579 (C-37) [V : relecture v19, annexe C]. `filterResult` rend la réponse telle quelle hors du mode équipe (l. 947 à la tête) : la garde ne peut
pas agir ailleurs.

**Sondes antérieures encore valables** : relevé de LIRE (v18 §1.4, rejoué par la relecture v18 : un seul cas rouge, Wo l. 279) ; cas
rouges de LIRE et M8 (`zz-rev18-lire.test.ts`) ; `mine-probe.ts` (M1, forme « champ ») ; REGEN (tour 3 et `rev-regen2.md`) ;
ACCEPT (`rev-accept.md`, sondes S1 à S7) ; RJ (`t2-RJ`, `full-rj.txt`).

### 1.5 Branches, arbres, registre (P-8, refait le 2026-10-25 à `1079ea7f`)

`git fetch --all --prune` : **126** branches distantes [V]. `git log --no-merges HEAD..<branche> --` sur les fichiers des tranches
(`access/**`, `core/access/**`, `api/access.ts`, `session.ts`, `meetings/**`, `core/{proposals,handlers,projects}.ts`,
`documents/service.ts`, `modules/types.ts`, `features/access/**`, `docs/guide/**`, `access.test.ts`) :

| Branche ou arbre | Tête | Recoupement |
|---|---|---|
| coordination `claude/cool-curie-c6snmd` | **`1079ea7f`** (= tête de la branche UC08) | intégration d'UC08 `4b6057c5` (REGEN-f, ACCEPT, ACCEPT-f, BLANC, fiche v19.2 `1195eee6`), `stu-C2` `9e9208de`, `pil-PIL-V` `28891d29` (branche PIL jusqu'à `4c73bcd6`, **après** BLANC) ; `REP-20261025-POINT-0344` (C-34 validé avec choix) ; registre : `access/service.ts` l. 597, `catalog.ts` l. 595, `documents/service.ts` l. 600, `docs/guide/**` l. 603, `core/**` l. 605, intégrations l. 769-775 (point de 03:44Z) et l. 802 (REGEN) |
| `claude/chantier-uc08-visibilite` | `1079ea7f`, poussée | intégrée telle quelle par la coordination ; fiche v19.3 non commitée |
| `claude/chantier-pil-pilotage-cr` | `1079ea7f` | `pil-PIL-V` intégrée (`28891d29`) : C-42 sans objet (§4.3) |
| branche locale `uc08-lh-asm` (LIRE, HIST) | `4a7c0c40` sur `1079ea7f` | **LIRE** `444d36ae` (`access/service.ts` +107, `session.ts`, essais) et **HIST** `4a7c0c40` rebâties sur l'assemblage, en seconde relecture |
| `claude/chantier-stu-studio-methodes` | `901e2896` | `stu-T7-b` en cours (non livré) : `core/methods.ts`, `docs/guide/03-methodes-studio.md` — conforme aux files `core/**` et `docs/guide/**` |
| SD `73a39f98`, SEC `363ef095`, SAV `d26881b7`, AP `d3a56573`, CF `6878e434` | — | aucun commit non intégré sur ces fichiers |
| arbres `agent-a287c302c7e58775d` (REGEN), `agent-ab1526228d2dfe169` (ACCEPT) | `48e7f862`, `8677421f` | copiés sur la branche (`a2bc1c02` ; `60b9bbd9`, `d8e83285`), diffs identiques (`rev-ff.md`) |
| `/dev/shm/asm4/tree` | `1cbae785` | arbre d'assemblage |
| branches anciennes (`devin/*`, `codex/*`, `reprise/*`) | — | plus récent commit non intégré sur ces fichiers : 2026-10-13 |

`check-overlaps.mjs --chantier UC08 --base origin/claude/cool-curie-c6snmd` : « vérification incomplète » (fiche sans section
« Fichiers attribués », voulu) ; `npm run lint:overlaps` : « aucun chevauchement trouvé » [V].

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

Ce qui suit est la proposition de cette fiche, **validée par la coordination avec neuf choix** (C-34, `REP-20261025-POINT-0344.md` §3,
reportés en v19.3 : §2.2.1 à §2.2.8, §3.8) ; G0 en est le commit de contrat. **Changements de la v19.1** : création de
projet bornée (N1), état de décision distinct (N2), mineurs n1, n7, n11 à n15. **Changements de fond depuis la v18** :
plus de portée « trait » (M2), plus de champ `mine` de v18 (M1 ; le nom désigne en v19.3 la case renommée `concerns`, D3), plus de colonne `grid` (m6), table de correspondance complète (M5),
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
| `creer-projet` | Créer un projet [D REV-DE-3 b] | **oui**, par une permission de portée projet ou espace seulement (G1c, N1) | M | non |
| `methodes` | Méthodes et Studio [D REV-ST-2 ; STU-4 option A] | non (espace) | V/M/Publier | non |
| `modeles` | Modèles de documents [D REV-DO-1] | non | V/M (publier compris) | non |
| `comptes` | Comptes et droits [C, point (4) : trois lignes d'administration, REV-DE-3 (a), REV-DR-12 (f)] | non | M | non |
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

**Table B — les 45 exceptions** (méthode → ligne, niveau) :
- **Socle commun** (14, Voir, sans donnée de projet) : `projects.list`, `sync.status`, `sync.profiles`, `sync.test`, `hosting.localStatus`,
  `recordings.settings`, `providers.catalog`, `providers.list`, `providers.get`, `connectors.catalog`, `imports.accessStatus`,
  `imports.odbStatus`, `documents.converterStatus`, `documents.oneStatus` — accordées à tout rôle dont une case est au moins sur Voir.
  **Pas de ligne** pour le socle [C, point (6)] : une case « Aucun » casserait le menu ; la grille porte une **note fixe** (« lectures
  communes accordées à tout rôle qui voit quelque chose ») et la liste est lisible, sans case, dans les modes personnalisation et
  avancé.
  Treize ont `anyScope` ; `recordings.settings` (cible espace, sans `anyScope`) ne serait pas reçu par un rôle attribué sur un projet :
  G1b lui donne `anyScope` (file de `catalog.ts`) (n11).
- **E** : `proposals.accept`, `proposals.reject` (Valider). `documents.inspectFile` reste à Modèles (table A) : son seul appelant est la
  page des modèles (`TemplatesPage.tsx` l. 45) et un fichier hors de l'espace donne une cible d'espace (n12).
- **L** : `items.list`, `links.list`, `proposals.list`.
- **Phases** : `projects.closureOverview` (Voir) ; `phases.decide`, `projects.close`, `projects.reopen` (Valider).
- **Créer un projet** : `projects.create`. **Charge** : `finance.workload`, `finance.capacities` (Voir), `finance.setCapacity` (Modifier).
- **Méthodes** : `meetings.validateConfig`, `meetings.examples`, `risks.validateConfig`, `finance.validateConfig` (Voir) ;
  `methods.publish`, `deprecate`, `reinstate`, `importDefinition`, `studio.importPack`, `packs.import` (Publier) [D REV-ST-2, STU-4 A].
- **Documents** : `sync.contentDeliveries` (Voir). **Enregistrements** : `access.projectReaderCount` (Voir : « lue par N comptes » avant
  un partage, `shares.ts` l. 1093). **Extensions** : `extensions.panels` (Voir).
- **IA** : `recordings.previewExtraction` (Voir), `recordings.extractActions` (Modifier).
- **Réglages** : `connectors.mailAccounts`, `connectors.mailSends`, `recordings.previewRetention` (Voir).

**Vérifié à la tête** [V : `v191/classify191.py` sur `v191/rules-head.json`, sortie `classify191-out.txt` ; la v19 l'était à `0568e518`,
rejoué identique par la relecture] : 304 capacités classées, **0 orpheline, 0 double** ; `shell.openPath`, `shell.showItemInFolder` (E,
Voir) et `projects.list` (socle) compris ; effectifs : Réglages 54, Enregistrements 33, Méthodes 24, Réunions 24, Import 20, Modèles 20,
Documents 19, Comptes 15, socle 14, E 12, Extensions 11, Projet 10, Phases 9, IA 9,
Portefeuille 7, Historique 5, Sauvegardes 5, Charge 3, L 3, Budget 2, K 2, Risques 2, Créer un projet 1.

**Règles de compilation** (fonction pure `compileGrid`, `src/core/access/grid.ts`) :
1. **Chaque capacité a une seule place** (tables A et B, `src/core/access/domains.ts`). Essai : la classification des 304 capacités
   est figée dans un instantané ; une méthode ajoutée par un autre chantier change l'instantané et fait échouer l'essai tant que sa
   place n'est pas relue (pas de trou, pas de surprise).
2. **Familles.** **E** est compilée **pour chaque ligne d'éléments**, sur les types de la ligne (Voir : `items.get`,
   `items.availableTransitions`, `shell.openPath`, `shell.showItemInFolder` ; Modifier : `items.create`,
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
7. **Hors grille** : les 65 capacités toujours permises (61 en v19, plus les quatre `sync.recovery*` de `sd-T1c`) ; le groupe `default`, accordé par « toutes les capacités » seulement ;
   l'invité, permission dérivée réunion par réunion [D REV-DR-12 e].

#### 2.2.2 Niveaux, stockage et compilation

Contrat (additif ; `src/core/contracts/api/access.ts` et `src/core/access/domains.ts`) :

```ts
export const ACCESS_LEVELS = ['none', 'view', 'edit'] as const;                       // Aucun, Voir, Modifier
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export interface AccessGridCell { level: AccessLevel; concerns?: true; validate?: true } // « le concerne » (D3), clé neutre « validate » [C (5)]
export interface AccessGrid { format: 'project-os/access-grid'; version: 1; cells: Record<string, AccessGridCell> } // clé = ligne
// Méthodes nouvelles : access.setRoleGrid { roleId, rev, grid: AccessGrid | null } ; access.setGridLines { lines | null } ;
// access.previewRoleConversion { roleId, grid } (G3) ; access.setCreatorRole { roleId: string | null } (G1c, m2). Résultats : AccessRole.grid?: AccessGrid | null ; AccessPreset.grid?: AccessGrid.
// Inchangés : AccessScope (portée unique du produit, extensions comprises : CH-35), AccessPermission, CapabilitySelector, Condition.
export const CONCERNS_RULE: Condition = {          // api/access.ts (D2, point (1)) : condition existante, ConditionSchema inchangé
  op: 'all', message: 'Seulement ce qui concerne ce compte (règle « le concerne »).',
  conditions: [{ op: 'in', field: 'state', values: [] }, { op: 'eq', field: 'title', value: '@moi' }],
};
```

- **Cases** : une case absente vaut Aucun ; `concerns` (renommé de `mine` avant de figer le format enregistré, D3) n'existe que sur les
  lignes marquées « oui » ; `validate` seulement sur Phases, les lignes d'éléments et Méthodes, et accorde aussi Voir. La clé
  `validate` est neutre et figée par G0 ; **les mots affichés** (« Valider » sur les éléments et « Publier » sur Méthodes, recommandé,
  ou « Valider » partout) **sont posés au propriétaire par la coordination** (REP §4) et repris par G2 [C, point (5)]. Le schéma refuse
  à l'écriture une ligne inconnue, une `version` différente de 1 et un `concerns` ou un `validate` mal placé.
- **Stockage** (m6) : la grille d'un rôle est rangée dans `access_settings`, clé `role_grid:<roleId>` (JSON ci-dessus) ; les lignes
  personnalisées sous `grid_lines`. **Aucune colonne ni migration** : les tables répliquées gardent leur forme, donc la concordance
  (`SELECT *`) d'un poste et d'un point de versions différentes ne change pas. `access.deleteRole` retire aussi la clé. **Règles de
  lecture** [C, point (2)] : une clé `role_grid:<roleId>` **orpheline** (aucun rôle de cet identifiant) est ignorée ; une grille de
  `version` différente de 1 ou qui porte une ligne inconnue est **refusée à l'écriture** (`setRoleGrid`, `VALIDATION`) et **ignorée à la
  décision** (le rôle n'a que ses permissions avancées : moins de droits, jamais plus).
- **Révisions** (n15) : `access.setRoleGrid` exige le `rev` du rôle, l'incrémente (`access_roles.rev`) et invalide l'état : l'éditeur
  avancé (`updateRole`) et l'écran de la grille ne s'écrasent pas sans conflit. `access.setGridLines` exige aussi une révision
  (`access_settings`, clé `grid_lines_rev`), refus `CONFLICT` si elle a changé.
- **Développement dans un état de décision distinct** (M2, **N2**). `load()` reste tel qu'il est : les lignes enregistrées. Un état
  nouveau, `decisionState()`, remplace pour un rôle à grille ses permissions par `compileGrid(grille, lignes, types des projets)` ∪
  ses permissions avancées ; **il n'est jamais écrit ni rendu**. Répartition des 54 lectures de `load()` [V : `grep` à `1cbae785` ; `load()` l. 566 à la tête] :
  - **`decisionState()`** (décider) : `decideFor`, `check`, `readGranted`, `readsEveryItem`, `itemReader`, `readsWithin`,
    `readsProjectDependencies`, `filterPortfolioOverview`, `authorizeServiceWrite`, `accountWritesInProject`, `accountReadsItem`,
    `accountReadsProject`, `accountReach`, `reachFor`, `consequences`, `effective` (aperçu), `projectReaderCount`,
    `accountManagesWorkspace`, `assertManageable`, `readableItemsOf` (l. 2262, `grantsFor` l. 2270), `assertDelegation`
    (permissions détenues par le délégant), et dans `updateAccount` la garde du renommage ;
  - **permissions développées pour le `wanted` d'une délégation** (**N4**, m1, m3) : `assign` (l. 3228, `wanted` l. 3243),
    `unassign` (l. 3250), `createRole({ fromRole })` (l. 3105-3113), `createRole({ fromPreset })` d'un modèle à grille
    (`AccessPreset.grid` ; l. 3099-3104, « Ajouter les modèles manquants », m1), « Rétablir le modèle d'origine » (§2.2.4, m1) et,
    dans `updateAccount` (l. 2997, même garde), la réactivation **et la désactivation** d'un compte
    (m3) calculent ce que le geste accorde ou retire sur les permissions **développées** du rôle, du modèle ou du compte
    (`decisionState()`), grille comprise ; calculé sur `load()` (ou sur `preset.permissions` seules), ce `wanted` ne verrait que les
    permissions avancées enregistrées, et un gestionnaire sans « toutes les capacités » attribuerait, retirerait, copierait, créerait,
    rétablirait, rendrait ou ôterait un rôle à grille dont il ne détient pas les droits (élévation, contraire à `ACCESS_NOTICES`
    « pas d'élévation ») ;
  - **`load()`** (lire ou écrire les rôles tels qu'enregistrés) : `roles()`, `createRole` (`fromRole` : grille et permissions
    avancées enregistrées de la source, l. 3105-3108), `updateRole` (permissions courantes l. 3129, comparaison l. 3132, écriture
    l. 3147), `deleteRole`, `freeRoleName`, `assignments()`, `accounts()`, la lecture et l'écriture des lignes dans `assign` et
    `unassign`, `createAccount`, `selectAccount`, `currentAccount`, `callerAccount`, `status`, `setAccountCode`, `clearAccountCode`,
    `pinAccountIds`, `enableTeam`, `filterHistoryForAccount` (l. 2152 : comptes seulement).
  Classement à confirmer site par site par G1b. **Essais de N4** (G1b) : un gestionnaire qui a le groupe `access` sans « toutes les
  capacités », et sans les droits de la grille du modèle Responsable, est refusé pour `assign` de ce rôle à grille, pour son
  `unassign`, pour `createRole({ fromRole })` de ce rôle, pour `createRole({ fromPreset: 'responsable-projet' })` (m1), pour la
  réactivation et pour la désactivation d'un compte qui le détient (m3) ; il est accordé pour un rôle à grille dont il détient tout ;
  mutation « `wanted` sur `load()` » (et « `preset.permissions` seules ») : les six refus deviennent des accords. « Rétablir le modèle
  d'origine » est essayé au G3, `setCreatorRole` au G1c. **Essais de N2**
  (G1b, avec mutation « `load()` développé ») : renommer un rôle à grille
  (`updateRole` sans permissions), puis réduire sa grille : la capacité retirée est perdue, et `access_roles.permissions` est
  inchangé ; `createRole({ fromRole })` d'un rôle à grille : la copie reçoit la grille et les seules permissions avancées
  enregistrées de la source ; après réduction de la grille de la copie, la capacité est perdue.
  La compilation n'emploie que les portées existantes : espace (restreinte par l'attribution) et **type avec projet**
  (`{ kind: 'type', typeKey, projectId }`) pour une ligne d'éléments, calculée avec la méthode de chaque projet, **toujours avec
  `projectId`** (n14 : plus de forme sans projet, donc aucune fenêtre à la création d'un projet d'une autre méthode). Mémo invalidé à
  toute écriture, locale ou **reçue**, des projets, des méthodes, des rôles, des attributions et d'`access_settings` (n14). Les
  écrans et `access.roles` montrent la grille et les permissions avancées telles qu'enregistrées.
- **Resserrement** : une capacité de la famille E accordée de la même façon, sans « le concerne », par les 7 lignes d'éléments est
  compilée **une fois, sur l'espace** — exactement la permission d'aujourd'hui. Les quatre modèles qui lisent tout (Responsable,
  Contributeur, Valideur, Observateur) restent donc des « lecteurs de tout » (`readsEveryItem`, aperçu, raccourcis), et la portée
  reçue ne change pas pour eux (M2-3).
- **« Le concerne » est une règle** (M1). Le code d'aujourd'hui l'évalue toujours à faux (`in` sur une liste vide) : un poste ou un point
  ancien qui reçoit cette règle accorde moins, jamais plus, sans exception [V : S5]. Tous les sites qui tiennent `rule === null` pour
  « sans condition » la traitent déjà en condition : rien ne la confond avec une permission sans règle [V : S5 pour la délégation
  et l'aperçu ; lecture du code pour `reach.ts` l. 62 et 76, `readGranted`, `readsEveryItem`]. Elle porte « @moi » : la garde du renommage s'applique d'office
  [V : relecture v19, `zz-rev19-concerne.test.ts`]. **Forme validée** [C, point (1)] : une **condition existante** (`all` de
  `in state []` et `eq title '@moi'`), sans toucher `ConditionSchema` (partagé avec les méthodes) ; la constante est dans
  `src/core/contracts/api/access.ts` (D2 : pas dans `domains.ts`, que G1a crée). Le code nouveau la reconnaît **par sa structure**
  (`op` et `conditions`, sans tenir compte de `message`), **avant `bindMe`** (qui remplacerait « @moi » par le nom du compte,
  `decision.ts` l. 233), et l'évalue par le port `concerns` (§2.2.3) ; sans port ou sans objet visé, elle est fausse (refus prudent).
  Son `message` est lisible (n13) : un poste ancien écrit « règle du rôle « … » non remplie : Seulement ce qui concerne ce compte… »,
  pas un jeton ; son texte définitif est fixé avec la maquette de G2.
- **Changement de `decide`** : une seule branche, placée avant `bindMe` — si la règle d'une attribution a la structure de `CONCERNS_RULE`, la décision appelle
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
`handlers.ts` l. 136-144]. Le débordement de `guestsOf` viendrait donc d'acceptations ordinaires, d'où le port borné.

**Ce que « Modifier » compile avec « le concerne »** [D REV-DR-10 « sans créer ni supprimer » ; REV-DO-3 (b)] : `items.update`,
`items.transition`, `proposals.create` d'une modification ou d'une transition (une création ne concerne personne) ; pour Documents,
`documents.importVersion` et `documents.syncExternal` (nouvelle version) ; pour Réunions, `meetings.updateNotes`, `setMeetingType`,
`updateAgendaPoint`, `moveAgendaPoint`, `generateMinutes`, `saveMinutesDraft` — jamais `schedule`, `add*`, `remove*`,
**`updateParticipant`** (relier un compte à un participant revient à inviter et élargit l'accès [C, point (3)]),
`restoreAttachmentFile`, `createProposal`, `acceptProposal`, `rejectProposal`, `publishMinutes`, ni `items.create`, `delete`,
`restore`, `documents.generate`, `importFile`, `setArchived` (m10 ; listes Éléments et Documents gardées par la coordination,
REV-DR-10, REV-DO-3 b). **Limite écrite** [C, point (3)] : `documents.syncExternal` appelé sur **tout le projet** (`{ projectId }`,
sans document désigné) est refusé sous « le concerne » ; il reste permis document par document (`{ documentId }`), pour un document qui
concerne le compte.

**Une seule définition** (n7) : `concerns` est la référence de « ce qui me concerne ». « Mon travail » (PIL-M, intégrée `1bd09f37`)
s'appuie aujourd'hui sur `designatedOn`, donc sur les seuls types à trait `action`, plus les propositions des réunions (D-PIL-3) :
un risque dont Carla est propriétaire la concerne pour la grille, pas pour « Mon travail ». Demande à PIL (C-40) : reprendre le port
quand G1b est intégrée ; d'ici là, l'écart est une limite écrite des deux côtés.

**Où** : `concerns` est un port du service d'accès, appelé par `decide` (poste et point) et par `accountReadsItem`, qui reçoit les
modules du point (aujourd'hui il décide sans eux, l. 733-738). Mémo par appel. Pour une création, `concerns` est faux. Exemples : Carla
(Intervenante) fait avancer « Relancer le fournisseur », qui la nomme, et dépose la nouvelle version du devis lié à cette action ; elle
ne supprime pas l'action, n'en crée pas, ne dépose pas de version du compte rendu du Copil où elle était.

#### 2.2.4 Les neuf modèles et leur contenu par défaut

[D REV-DR-4] modèles modifiables, créables, supprimables. [P] À l'activation du mode équipe, les neuf sont créés comme rôles ordinaires
(`fromPreset` = leur clé) ; l'administrateur les modifie ou les supprime ; « Rétablir le modèle d'origine » et « Ajouter les modèles
manquants » relisent la source fournie (`AccessPreset.grid`, §2.2.2). **Les deux passent par la délégation sur les droits développés**
(m1) : « Ajouter les modèles manquants » est un `createRole({ fromPreset })` dont le `wanted` est la grille du modèle, développée, plus
ses permissions avancées (à la tête, l. 3099-3104, `preset.permissions` seules) ; « Rétablir le modèle d'origine » réécrit la grille et
les permissions avancées du rôle comme `setRoleGrid` et `updateRole` : chaque permission ajoutée ou retirée, une fois développée, doit
être détenue par le délégant (`canDelegate`). Sans cette garde, rétablir un rôle déjà attribué rendrait à ses titulaires des droits que
le délégant ne détient pas. Le premier compte, à l'activation du mode équipe, détient « toutes les capacités » et passe toujours. A = Aucun, V = Voir, M = Modifier, +c = seulement ce qui le concerne, +v = Valider (Publier).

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

**Créer un projet, le créateur devient Responsable** [D REV-DE-3 b ; tranche G1c]. **Règle bornée** (N1) : pour la cible d'espace
de `projects.create`, une permission **sans règle** qui couvre la capacité accorde la création si sa portée effective est **l'espace
ou un projet** ; jamais une portée de type ni d'objet, ni une permission à règle. Léa, responsable de « Travaux » seulement, crée
« Travaux 2 » ; Tia (écriture sur le type action) et Obj (écriture sur un seul objet) ne créent pas [V : `v191/g1c-borne-out.txt` ;
le `anyScope` générique de la v19 les accordait]. **Forme validée** [C, point (7)] : ni `anyScope: 'project'` ni branche propre à
`projects.create`, mais un **champ distinct** de la précision du catalogue, `createScope: 'project'` (portée projet ou espace), lu par
**une seule fonction** du noyau (`createScopeCovers`, `decision.ts`), commune à `decide`, à l'aperçu (`effectiveCapability`) et au
service (`readGranted`). Raison : `anyScope` est testé par vérité à quatre endroits (`decision.ts` l. 238 et 274, `service.ts`
l. 1797, texte de `catalog.ts` l. 694), où une valeur `'project'` serait prise pour `true` sans erreur de type. Une mutation par
endroit (G1c). **Rôles sans grille** : seuls ceux qui détiennent déjà `projects.create` (capacité, groupe `projects` en
écriture ou nature écriture) sur une attribution de projet gagnent la création — c'est l'ouverture décidée ; l'essai
`acces-sens-inchange` l'inscrit comme seul écart. À la création,
dans la même opération, une attribution (créateur, « rôle du créateur », portée le projet créé) est écrite. Le « rôle du créateur »
est le rôle issu du modèle Responsable (`fromPreset: 'responsable-projet'`), tel que l'administrateur l'a modifié [D REV-DR-4] ; s'il a
été supprimé, ou s'il contient « toutes les capacités » ou une capacité du groupe `access`, aucune attribution n'est écrite et
l'écran le dit (pas d'élévation par la création). L'administrateur peut choisir un autre rôle (`access_settings`, clé `creator_role`)
par une méthode nouvelle du contrat, **`access.setCreatorRole { roleId: string | null }`** (m2 ; `null` revient au rôle issu du modèle
Responsable). Choisir ce rôle revient à l'attribuer à chaque futur créateur : **garde = « toutes les capacités » sur l'espace, sans
règle** [C, point (9)], comme `setGridLines` (`assertDelegation` avec `all`) ; s'y ajoute le refus (`VALIDATION`) d'un rôle qui contient
« toutes les capacités » ou une capacité de gestion des comptes (groupe `access`), puisque la création n'en écrirait pas
l'attribution ; le choix est journalisé. Garde desserrable plus tard (vers la délégation sur les permissions développées du rôle).

#### 2.2.5 Mode personnalisation

[D REV-DR-3] [P] :
- **Lignes de l'espace** : `grid_lines` (§2.2.2) permet d'ajouter, supprimer, renommer, regrouper des lignes, de déplacer une
  capacité d'une ligne ou d'un niveau à un autre et de rattacher un type nommé à une ligne d'éléments ; le schéma garde les règles 1
  à 7 (une place par capacité, familles, ligne dépendante). Une capacité retirée de toute ligne n'est plus accordée que par une
  permission avancée ou par « toutes les capacités ».
- **`access.setGridLines` exige « toutes les capacités » sur l'espace, sans règle** (M11) : un changement de lignes change les droits
  compilés de tous les rôles ; même garde que le renommage d'un compte qui détient « @moi » (`assertDelegation` avec `all`, l. 2981-2993) ;
  `setCreatorRole` a la même garde (§2.2.4).
  Essai : un gestionnaire qui a le groupe `access` sans `all` est refusé ; mutation « garde retirée » → il déplace `backup.exportData`
  dans Voir de Projet et l'obtient.
- **Rôles** : `access.setRoleGrid` est soumis à la délégation sans élévation : chaque permission que la grille nouvelle ajoute ou
  retire, une fois développée, doit être détenue par le délégant (`canDelegate`), comme une permission avancée [V : S5, la forme
  « règle » passe déjà par cette vérification]. De même pour **attribuer, retirer, copier un rôle à grille, en
  créer un depuis un modèle à grille, rétablir un modèle, réactiver ou désactiver un compte** (N4, m1, m3, §2.2.2, §2.2.4) : le
  contrôle porte sur les permissions développées.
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
- **Postes et points anciens** (n1) : la réplication rejoue des **opérations**, pas des lignes (`sync/service.ts` l. 2999-3046 à la tête). Un
  point qui ne connaît pas `access.setRoleGrid` la refuse (méthode inconnue) : refus montré, travail gardé ; le point se met à jour
  d'abord (STU-8, choix [C]). Un **poste** ancien ne sait pas rejouer l'opération reçue : elle est consignée `failed`
  (l. 3014, 3040) et la grille lui manque ; il décide sur les seules permissions avancées : moins de droits, jamais plus. **Limite** :
  après la mise à jour de ce poste, la grille lui manque encore, car rien ne rejoue un échec reçu (la liste n'est que
  consultée) et `realign` (l. 3256) ne rattrape que des éléments et des propositions [V : relecture v19, à `0568e518` ; lignes relues à
  la tête] ; c'est l'hypothèse « postes et point de même version » déjà écrite pour
  `recordingShares.*` (CONTRACTS §9.2). **Remède** : réenregistrer la grille (nouvelle opération) ou demander un réalignement ;
  demande à SD (C-41) : que le réalignement de l'espace reprenne aussi `access_settings` (signal `realign-signal`, CONTRACTS l. 416).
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

#### 2.2.8 Points tranchés par la coordination (C-34, `REP-20261025-POINT-0344.md` §3, 2026-10-25) [C]

| Point | Choix de la coordination | Où dans la fiche |
|---|---|---|
| (1) `CONCERNS_RULE` | condition existante, sans toucher `ConditionSchema` ; constante dans `api/access.ts` ; reconnue par sa structure (`op`, `conditions`, sans `message`), avant `bindMe` ; texte du `message` fixé avec la maquette G2 | §2.2.2 |
| (2) stockage | `access_settings`, clé `role_grid:<roleId>`, sans migration ; clé orpheline ignorée ; `version` ≠ 1 ou ligne inconnue : refusée à l'écriture, ignorée à la décision | §2.2.2 |
| (3) « fait avancer » | listes Éléments et Documents gardées ; `meetings.updateParticipant` retiré ; `syncExternal` sur tout le projet refusé sous « le concerne » (limite) | §2.2.3, §4.2 |
| (4) administration | trois lignes (`comptes`, `sauvegardes`, `reglages`) | §2.2.1 |
| (5) libellés | clé neutre `validate` figée par G0 ; mots posés au propriétaire par la coordination, repris par G2 | §2.2.2, §4.4 |
| (6) socle commun | pas de ligne ; note fixe dans la grille ; liste lisible dans les modes personnalisation et avancé | §2.2.1 |
| (7) `projects.create` borné | champ distinct `createScope`, lu par une seule fonction (`decide`, aperçu, service) ; une mutation par endroit | §2.2.4, §3.8 (G1c) |
| (8) dépendance vers un projet illisible | titre et état montrés [D R-48 Q-12, Q-13, reconfirmée le 2026-10-20] ; retrait et masquage de n4 refusés ; LST et G4a s'alignent | §3.5, §3.7 |
| (9) `setCreatorRole` | garde « toutes les capacités », plus le refus des rôles qui contiennent `all` ou une capacité de gestion des comptes ; desserrable plus tard | §2.2.4, §3.8 (G1c) |

### 2.3 Contenus d'une réunion : une règle par information (FRR intégrée, FIP)

Inchangé depuis la v18 : la réunion montre ce qu'elle a écrit, elle ne lit pas l'élément [D D-UC08-7 (1), D-UC08-8] ; i1 (élément créé
par une proposition : titre consigné et référence), i2 et i6 (propositions neutralisées), i4 (voisin d'une alerte retiré) : FRR
(intégrée) ; FIP-a, FIP-b pour l'invité partiel ; i7 (compte rendu) tel quel, brouillon lisible de qui voit les réunions [D REV-DR-12 d].

### 2.4 Contrats et fichiers partagés

| Contrat ou fichier | Responsable | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/access.ts` (grille, `CONCERNS_RULE`, `setRoleGrid`, `setGridLines`, `previewRoleConversion`, `setCreatorRole`) | **Coordination** (format validé, C-34) ; **G0 construite par UC08** (REP §3) | G1b, G1c, G2, G3 | additif ; journal CONTRACTS.md §8 ; `tests/unit/access-contract.test.ts` **nouveau** |
| `src/backend/modules/types.ts` (ports `participantsOf`, créateur, décideur à blanc D-SEC-4) | **Coordination** | G1b, G1c, PIL-V | un commit de contrat en tête de chaque tranche |
| `src/core/access/{domains,grid}.ts` (nouveaux), `decision.ts`, `delegation.ts`, `designation.ts`, `presets.ts`, `masking.ts` | COORD, C-3 (zone IDENTITE) | LST (`masking`), G1a (`domains`, `grid`, `designation`), G1b (`decision`, `delegation`, `presets`), G1c (`decision` : `createScopeCovers`) | une tranche à la fois |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | COORD, C-3 | RJ ; G1b (`moduleEntity()` des écritures de réunion, précision de `setRoleGrid`) ; G1c (champ `createScope` de `projects.create`, point (7)) | file de `catalog.ts` |
| `src/backend/modules/access/{service,reach,index}.ts` | COORD, C-3 | BLANC (intégrée), LIRE, HIST, LST, FF, FIP-a, G0 (`index.ts` : gestionnaires `UNSUPPORTED`, D1), G1b, G1c, G3, T1a, T1c, T1g-n, T2a, G1r-b | file d'`access/service.ts` |
| `src/backend/workspace/session.ts` | hors de la zone d'UC08 (COORD, DATA, R) | LIRE (tout refus de service vidé, M2) | passage C-3 demandé (C-39) |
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
  `ids`) ; un lien du projet n'est rendu que si ses deux extrémités sont lues (une extrémité de remplacement compte comme lue, sa
  charge étant celle que le lien livre déjà, D8) ; une dépendance vers un élément d'un autre projet, que le compte ne lit pas, est
  montrée par sa référence, son titre et son état seulement [D R-48 Q-12, Q-13] : ni type, ni dates, ni projet, et aucun conflit
  calculé sur une date qu'il ne voit pas.
- **Ligne brute pour l'existence** (LIRE, ACCEPT) ; **refus distinguables** (`readRequired`, `generation_unread`, `proposal_acceptance`).
- **Charge** : LST passe par `itemReader` (lots de 400, raccourci « lecteur de tout ») [V : S8] ; « le concerne » : une requête de
  participants ou de liens par élément, mémorisée par appel ; développement de la grille mémorisé.
- **Revue indépendante obligatoire** : LIRE, HIST, LST, FF, RJ, PW, FIP-a, FIP-b, G1a, G1b, G1c, G3, T1a, T1c, T1g-n,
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
cette fiche qui touche une décision ou un filtre d'accès, Opus 5.5 **xhigh** (LIRE, HIST, LST, FF, RJ, PW, FIP-a, FIP-b, REGEN-P,
G1a, G1b, G1c, G3, T1a, T1c, T1g-n, T2a, G1r-b) ; écrans sans décision (G2, T1b, T1g-e, T2b), Opus 5.5 high ; guides, Sonnet 5.5
medium ; **toute relecture hostile, Opus 5.5 xhigh**.

### 3.0 Intégrées ou livrées

- **Intégrées** : T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`), E2 (`c674e4a3`), ACC-1a (`ac9058c7`), RO-1 (`785839a7`), T8-b
  (`f0876a86`), E2-b et FRR (`45794a5f`), **REGEN** (`c0e0344e`, 2026-10-24, registre l. 802) ; **REGEN-f** `a2bc1c02`, **ACCEPT**
  `60b9bbd9`, **ACCEPT-f** `d8e83285`, **BLANC** `1cbae785` et la fiche v19.2 `1195eee6` : **intégrées le 2026-10-25 par `4b6057c5`**
  (registre, « Intégrations du 2026-10-25 (point de 03:44Z) », l. 769-775).

### 3.1 LIRE : pour modifier, il faut voir, pour tout compte (UC08-E1-LIRE, REV-DR-8) — rebâtie sur l'assemblage, en seconde relecture

- **UC.** UC-08 (E1, E1-b), UC-36 ; [D] UC08-E1-LIRE ; REV-DR-8 ; UC08-V18-SUITE (« Je construis tout de suite […] LIRE »).
- **État** : `52addc12` refusée par `rev-lhb.md` (B1, M1, M2, M3) ; **rebâtie sur l'assemblage** : `444d36ae` (branche locale
  `uc08-lh-asm`, sur `1079ea7f` ; `access/service.ts` +107, `session.ts`, essai `acces-lire-pour-modifier` de 16 cas, quatre essais
  adaptés) [V : `git log`, `git show --stat`], **en seconde relecture**. La conception ci-dessous est celle de la reprise.
- **Règle** : en mode équipe, pour tout compte, une capacité d'écriture ou d'administration (non « toujours permise ») dont la cible
  désigne un élément enregistré exige que le compte lise cet élément, par la décision ordinaire : `items.get`, ou `meetings.get` pour un
  type à trait `meeting`, `documents.get` pour un trait `document` ; aucune permission dérivée n'en tient lieu ; jamais au rejeu reçu ;
  mode individuel inchangé. **La lecture est décidée avant la capacité** (M1) : si elle est refusée, le refus est celui de LIRE, le même
  quelle que soit la valeur de l'élément ; la capacité n'est décidée qu'ensuite. Sans cet ordre, Ora (« Modifier » sous la règle
  priorité = haute, sans lecture) recevait `readRequired` sur l'action « haute » et « « priorite » doit être égal à haute » sur
  l'action « normale » : il apprenait la valeur [V : `rev-lhb.md` P1]. Le même ordre ferme l'oracle d'un bit d'ACCEPT sur la voie du
  noyau (n-1, OraV sur `proposals.accept`), où le dispatcher décidait la capacité avant `assertAcceptance`.
- **Où** : (1) `check()`, avant la décision de la capacité ; (2) `authorizeServiceWrite`, avant la décision de service, hors rejeu reçu.
  Élément visé : `target.objectId` reconnu par sa ligne brute de `items`, sinon l'élément rendu par le module (réunion d'un point, d'un
  participant, d'une pièce jointe, d'une proposition, `meetings/access.ts` l. 35-40).
- **Tout refus d'écriture de service est vidé** (M8, M2) : `session.authorizeServiceWrite` lève `FORBIDDEN` avec la cible **sans**
  `subject` (ou nulle), pour **tout** refus, celui de LIRE comme un refus ordinaire ; aujourd'hui `target.subject` porte les valeurs
  actuelles de l'élément, et `connectors.apply` relance ce refus vers le client avec ses détails [V : `rev-lhb.md` P2 : Nob, qui ne lit
  ni n'écrit, recevait SECRET-N]. Une ligne de `src/backend/workspace/session.ts`, **hors de la zone d'UC08** (M3) : demande C-3 à la
  coordination (C-39), à régler avant l'intégration.
- **Refus** : `FORBIDDEN`, « Modification refusée : le compte « X » ne peut pas lire cet élément ; pour modifier, il faut voir.
  Demandez la lecture à une personne qui gère les droits de l'espace. », détails de `check()` plus `readRequired: true`.
- **Essais** (`tests/integration/acces-lire-pour-modifier.test.ts`, nouveau) : rouges Wil, WilP, WilR, Wo (notes, point d'ordre du jour),
  Rex, écriture de service de Wil ; **Ora et OraV** (même refus sur les actions « haute » et « normale ») ; **Nob** (refus de service
  sans aucune valeur) ; gardes Lea, WilR (son action), Sec, création, mode individuel, rejeu reçu, ligne corrompue ; mutations de la v18,
  « capacité décidée avant la lecture » (Ora), « détails gardés sur un refus ordinaire » (Nob), et L1 (permissions dérivées comptées),
  L2 (point (2) limité à `items.update`), L3 (`items.restore` d'un élément supprimé), L4 (identifiants hors de la liste des projets du
  compte), qui survivaient à l'essai livré [V : `rev-lhb.md`].
- **Essais existants adaptés** (annonce P-6) : `acces-fuites-preparation-divergences` l. 279 (Wo) ; `acces-regeneration`, cas Wno (LIRE
  refuse avant REGEN) ; **`acces-acceptation-proposition`, cas Vic** (B1 : sur la voie du noyau, LIRE refuse d'abord, avec
  `readRequired`, au lieu du message d'ACCEPT ; l'essai vérifie alors un refus sans rien de l'élément).
- **Limites annoncées** (guides, G4a) : les écritures `recordings.*` exigent désormais de lire la réunion (Rec refusé sur
  `recordConsent`) ; `links.create` depuis un élément non lu reste permis (cible : le projet) jusqu'à la famille K de la grille.
- **Rang** : après BLANC et PIL-V (intégrées) dans la file d'`access/service.ts`. **O-20** : FRR n'est pas encore marquée « intégrée » au
  registre (l. 597) ; C-35.

### 3.2 HIST : l'historique ne rend que les événements des éléments lus (D-SEC-5, REV-IA-3) — rebâtie sur l'assemblage, en seconde relecture

- **UC.** UC-08, UC-36 ; [D] REV-IA-3 « Le Journal suit la grille (Recommandé) », REV-DR-8 ; UC08-V18-SUITE (« la fuite de
  l'historique ») ; D-SEC-5.
- **État** : `725fcd0a` refusée par `rev-lhb.md` (M1 : les événements rattachés ne suivent pas leur élément ; M2 : la voie « projet »
  ne réduit pas) ; **rebâtie sur l'assemblage** : `4a7c0c40` (après LIRE, branche locale `uc08-lh-asm`), **en seconde relecture**.
  **Point ouvert** [O] (point (8)) : HIST retire l'événement d'un lien dont une extrémité n'est pas lue ; l'événement d'une dépendance
  vers un élément d'un autre projet non lu pourrait être gardé, réduit à la référence, au titre et à l'état (charge `data.toEnd`, déjà
  lue par l'écran, `history-text.ts` l. 104-114). À trancher par la seconde relecture de HIST ou en suite de LST, sans bloquer HIST.
- **Règle** (conception de la reprise) :
  1. un événement d'un élément n'est rendu que si le compte **lit cet élément** (décision de sa lecture, `items.get` ou
     `meetings.get` / `documents.get` selon le trait, permissions dérivées comprises), même quand l'historique du projet est lisible ;
  2. **un événement rattaché suit son élément** (M1) : enregistrement et accord (`recording`, `recording_consent`) → la réunion ;
     point, participant, pièce jointe, compte rendu → la réunion ; version → le document ; proposition → l'objet visé ou à créer ;
     **lien → ses deux extrémités lues** (n6, même règle que LST ; un lien entre projets n'a pas de raccourci « lecteur du projet », N3) ;
  3. la fiche et les événements de portée projet (phases, jalons, références, clôture : `entityKind: 'project'`) suivent `projects.get` ;
  4. **tout événement gardé est réduit** quand le compte ne lit pas tout le projet, quelle que soit la voie (M2 : l'alerte de
     `proposal_accepted`, `divergence_applied`) ;
  5. lecteur sans condition de tout l'espace : réponse inchangée, sans décision une à une (coût mesuré par la relecture : 5 à 37 ms
     sur 1 000 événements sans raccourci) ;
  6. même règle que le Journal (SEC-2c, intégrée `536fd49c`) et au point (`GET /v1/history`).
- **Essais** (`acces-historique-lecture`, nouveau) : Carla ne reçoit ni le titre d'une réunion illisible par ses enregistrements, ni les
  identifiants d'éléments illisibles par les liens, dont une décision du projet « Secret » ; Sec et SecO reçoivent l'alerte retirée ;
  **essai commun HIST/LST** sur un lien ; mutations H1 (réunion illisible gardée), H2 (sans permissions dérivées), H3 (documents
  ignorés), H4 (ligne d'un autre projet gardée), « voie projet non réduite », « une extrémité suffit ».
- **Rang** : après LIRE. Le Journal de SEC (SEC-2c) est **intégré** (`536fd49c`) et ne touche pas `access/service.ts` : c'est **HIST
  qui s'aligne sur la règle du Journal** (événements rattachés et liens retirés de la même façon), et l'essai de HIST compare les deux.

### 3.3 REGEN : générer exige de lire chaque élément que le modèle utilise (UC08-REGEN, REV-DO-3 a) — intégrée ; REGEN-f intégrée (`4b6057c5`)

- **État** : REGEN **intégrée** par la coordination (`c0e0344e`, branche jusqu'à `0568e518`). **REGEN-f** approuvée (`rev-ff.md` : 0
  bloquant, 0 majeur, 1 mineur) et livrée sur la branche (`a2bc1c02`, copie de `48e7f862`) : (e) lecture SQL des références hors des
  éléments vivants et raccourci pour le lecteur de tout l'espace (20 000 références : 0,4 à 0,8 s ; Lea : 4 décisions), sentinelle du
  raccourci de plus de 64 caractères, (f) toute erreur pendant la décision d'un identifiant ramenée au refus unique, (g) cas N1 et N2,
  (h) commentaire du saut au rejeu reçu ; essai à 26 cas.
- **Règle construite** : `documents.generate` n'est permis qu'au compte qui lit chaque élément que le remplissage reprend : la fiche
  (`project.*`), le document (`doc.*`), tous les éléments vivants des types listés, tout identifiant brut d'un champ « référence » repris
  (vivant, supprimé, d'un autre projet ou inconnu, sans oracle) ; pour une correspondance inconnue, la fiche et tous les éléments.
  Jamais « portée `entire` ». Décision avant la conservation de la copie de travail quand les sources se résolvent (l. 1876), sinon dans
  la transaction avant le premier fichier (l. 1931). Refus `FORBIDDEN`, message unique, `reason: 'generation_unread'`.
- **Mineur restant** → uc08-FF (§3.6) : le cas « deux identifiants hors du projet, le premier lisible ».
- **Fonction « lit chaque élément » commune** (C-32, **demande de changement** de la règle du registre, n10) : le registre dit « si
  REGEN arrive la première, elle écrit la fonction et `pil-PIL-V` la réutilise » (l. 597). REGEN est arrivée la première, mais dans
  `documents/service.ts`, sa seule zone. Proposition : le prédicat commun est écrit **dans `access` par PIL-V** (sur `itemReader` et
  `readsAllLiveItems`, l. 1612) — **fait** : `readsWholeProject` (l. 1624, PIL-V intégrée `28891d29`, appelé l. 846 et l. 3335) —, à exposer par le port du décideur à blanc (D-SEC-4) ; **REGEN-P** fait passer REGEN par ce port (essai de
  parité : les 26 cas verts) ; STU-10 l'emploie. **Serveur** : SD (`sd-SRV-VERIF-d`).

### 3.4 ACCEPT : accepter exige le droit d'écrire ou de valider l'élément, et de le voir (REV-RE-1) — intégrée (`4b6057c5`)

- **État** : ACCEPT approuvée au second tour (`rev-accept2.md`, sur `77130eeb` : 0 bloquant, 0 majeur, 4 mineurs) ; ACCEPT-f approuvée
  (`rev-ff.md` : 0 bloquant, 0 majeur, 1 mineur) ; livrées sur la branche : `60b9bbd9` et `d8e83285` (copies de `77130eeb` et `8677421f`).
  Fichiers : `src/backend/modules/core/proposals.ts`, `src/backend/modules/meetings/service.ts`,
  `tests/integration/acces-acceptation-proposition.test.ts` (24 cas) [V : `git show --stat`].
- **Règle** : `assertAcceptance` (`core/proposals.ts` l. 264), sur les deux voies (`meetings.acceptProposal`, `proposals.accept`),
  avant toute écriture, à blanc pour le compte de l'appel, à l'origine et au point, jamais au rejeu reçu :
  - **voir** l'élément tel qu'il est et, pour une modification de champs ou une création, tel qu'il serait avec les valeurs retenues ;
  - **et** « Valider » (`proposals.accept` sur la cible du catalogue et sur l'élément tel qu'il serait) **ou**, voie des réunions
    seulement, « Modifier » (`items.create` ; `items.update` sur l'élément tel qu'il est et tel qu'il serait ; `items.transition`) ;
  - refus `FORBIDDEN`, un message par voie, `reason: 'proposal_acceptance'`.
- **Choix n-2, à valider par la coordination** (C-38 ; `accept-rapport.md`, « Finition ») : une **transition** est décidée, sur les deux
  voies, sur l'élément **tel qu'il est** — pour la lecture, pour « Valider » et pour « Changer l'état » —, comme l'appel direct
  `items.transition`. Conséquence : un valideur sous la règle « état = à faire » valide les transitions qui partent de cet état (Sto
  accepte « à faire » → « terminée »), comme le fait aujourd'hui son appel direct `proposals.accept`. La relecture n'y trouve pas de
  contournement (matrice de 24 comptes × 2 états, aucun écart) [V : `rev-ff.md`].
- **Restes** : n-1 (oracle d'un bit d'Ora sur la voie du noyau) → LIRE (lecture avant la capacité, §3.1) ; **min-5 → SD** (note du §9 :
  dans `sync/service.ts`, bloc MC18-K-1, remettre « en attente » aussi une proposition refusée au point par `meetings.acceptProposal`) ;
  cas Rht → uc08-FF (§3.6).

### 3.5 LST : une liste ne rend que les éléments et les liens que le compte lit (B1) ; une dépendance vers un autre projet est montrée par son titre et son état (R-48) — conception approuvée (v19.2), changée par le point (8) en v19.3, prête dès l'intégration de LIRE et HIST

- **UC.** UC-08, UC-16, UC-21, UC-36 ; [D] REV-DR-8 (« partout »), UC08-SIMPLIFIER (« je bouche toutes les fuites »), REV-DR-7 ;
  **[D] R-48 Q-12, Q-13** (« Dépendance vers un projet qu'on ne lit pas : on en voit le titre et l'état », reconfirmée le 2026-10-20) ;
  [C] point (8) du REP : le retrait et le masquage de n4 sont refusés.
- **Constat** [V : S1, S2] : sans la grille, `links.list` rend l'identifiant d'un élément illisible du projet à un rôle fait de
  groupes ; `items.list` et `documents.exportView` rendent tout à une permission avancée « Lister les objets » plus large que « Lire un
  objet ».
- **Règle** : dans `filterResult` (`access/service.ts`), même modèle que `meetings.list` (l. 1042-1048) :
  - `items.list` garde un élément si le compte le lit (`itemReader(...).item`, même décision que `items.get`, invité et copie
    compris) ; raccourci pour le lecteur sans condition de tout l'espace ou de ce projet (`readsEveryItem`), sûr : la liste ne rend que
    des éléments du projet demandé ;
  - **`links.list`** : chaque lien rendu a une extrémité dans le projet demandé (l'objet source d'un lien du projet, la cible d'un lien
    entrant, `includeIncoming`) ; l'autre est dans ce projet, ou, pour un `depends_on` seulement (`CROSS_PROJECT_LINK_KINDS`), dans un
    autre projet (`core/links.ts` l. 64-85). La liste :
    1. **retire** un lien dont l'extrémité du projet demandé n'est pas lue ;
    2. **retire** un lien dont l'autre extrémité est **dans le projet demandé** et n'est pas lue (inchangé : R-48 porte sur un autre
       projet) ;
    3. **garde** un `depends_on` dont l'autre extrémité est **dans un autre projet**, que le compte la lise ou non (**v19.3** ; la
       v19.2 le retirait) : sur le PC qui détient la cible, le lien est rendu tel que le noyau le donne, **identifiants seuls** (le
       contrat ne sert `toEnd` que pour une cible absente du poste, D4 : inchangé, aucun champ nouveau) ; sur une copie qui ne détient
       pas la cible, avec sa charge `toEnd` (D8), comme aujourd'hui. Le titre et l'état de l'extrémité non lue sont montrés par la vue
       des dépendances, pas par `links.list` ;
    4. une extrémité de remplacement compte comme lue (inchangé).
    **Raccourci** : le lecteur sans condition de tout le projet demandé (`readsEveryItem(account, projectId)`) reçoit la liste entière,
    sans décision ; il redevient juste, puisque (3) garde tout lien vers ou depuis un autre projet, et la limite de N3 (lecteur de
    tout l'espace seulement) tombe. Pour les autres comptes, `itemReader` ne décide que les extrémités du projet demandé.
  - **Vue des dépendances** (`portfolio.dependencies` : onglet « Dépendances » d'un projet, graphe du portefeuille, export `.vsdx`
    tiré du même appel ; filtre `maskDependencies`, l. 2171-2187, et `maskDependencyOverview`, `src/core/access/masking.ts`) :
    1. une extrémité **en clair** le reste : (a) élément lu, (b) projet lu, (c) « Lire les dépendances » sans condition sur ce projet
       (MC24-K-1, inchangé) ; une extrémité de remplacement reste telle quelle (L5-5) ;
    2. **une extrémité qui n'est pas en clair, d'un autre projet que l'extrémité en clair de la même arête, est réduite, et non plus
       masquée** (**v19.3** ; avant : `maskEnd`) : elle montre **sa référence, son titre, son état** (`stateLabel`, `category`) et
       l'indicateur « supprimé », c'est-à-dire le contenu de la charge D8 qu'une copie montre déjà ; ni type, ni dates, ni nom ni statut
       de projet (valeurs neutres de `maskEnd`) ; forme `nature: 'replacement'` (non ouvrable ; rendu déjà connu de l'écran, sans
       contrat nouveau), construite par `replacementEnd` (`core/portfolio/dependencies.ts` l. 47, importé sans changement) ;
       **conflits recalculés sur l'extrémité réduite** (`dependencyConflicts`, l. 71, comme sur une copie : amont supprimé ou annulé
       seulement, jamais un retard ni une date) ; auteur du lien « — » si l'aval n'est pas en clair (inchangé) ;
    3. une arête **sans extrémité en clair**, ou dont l'extrémité qui n'est pas en clair est du même projet que l'autre, reste
       **masquée** (MC24-K-1, rien n'est retiré) : R-48 porte sur la dépendance d'un élément vu vers un autre projet ;
    4. **point ouvert** (C-37) [O] : la clause (b) rend en clair une extrémité qu'un lecteur du projet ne lit pas (règle « @moi »
       aujourd'hui, « le concerne » demain) ; proposition [P] : n'accorder (b) qu'avec la lecture de chaque élément vivant du projet
       (`readsWholeProject`, l. 1624), sinon (2) ou (3).
  - `baselines.list` rend `changeId: null` quand le compte ne lit pas la demande de changement à l'origine de la référence
    (`entities.ts` l. 428) [lecture du code ; essai à écrire].
  Les appels imbriqués (`exportView`, courtier des extensions) reçoivent la liste filtrée. Mode individuel et rejeu reçu : inchangés.
- **Fichiers** : `src/backend/modules/access/service.ts` ; `src/core/access/masking.ts` (réduction à côté de `maskEnd`) ;
  `tests/integration/acces-listes-elements.test.ts` (nouveau). Aucun contrat, aucune migration.
- **Essais** : rouges **Tia** (S1 : le lien vers la décision illisible du projet est retiré, le `depends_on` vers l'action de « Fermé »
  est gardé, identifiants seuls), **Wil** (S2 ; avec `ids` : élément illisible et identifiant inconnu, même réponse), **Léa** (lit tout
  « Travaux » : un `depends_on` entrant de « Secret » et un sortant vers lui sont **gardés**, sans décision ; dans l'onglet
  « Dépendances », leurs extrémités de « Secret » montrent référence, titre et état, sans projet, type ni dates ; un amont de
  « Secret » annulé donne son conflit, un amont en retard n'en donne pas), **Pia** (lit « Travaux » sous « @moi » : le lien interne vers
  une action qui ne la nomme pas est retiré) ; arête entre deux projets que le compte ne lit pas : masquée, gardée ; gardes **Lea** et
  **Observateur** de l'espace (réponse inchangée, compteur de décisions à zéro), **Carla** (S7), lecteur d'un type avec `typeKeys`,
  poste à copie partielle (charge D8 inchangée), mode individuel ; charge : 1 500 éléments sous 1 s [V : S8], `links.list` d'un
  lecteur du projet avec 500 dépendances hors projet (raccourci, aucune décision) ; mutations : filtre retiré ; une seule extrémité
  (lien interne) [V : rouge] ; **dépendance vers un autre projet retirée** (règle de la v19.2 : Léa reçoit 1 lien) ; **extrémité
  réduite avec ses dates** (le conflit « en retard » revient) ; **extrémité masquée au lieu de réduite** ; raccourci accordé à une
  permission à règle ; décision par `projects.get`.
- **Essais existants** : `acces-fuites-balayage-complet` l. 579 (`KNOWN_LIMITS['links.list']`, l. 333 : la limite est levée pour les
  liens du projet), adapté par LST (P-6) ; l'en-tête d'`access-link-ends-mask` (l. 3, l. 71) est corrigé [V : relecture v19,
  annexe C] ; **essais du masquage à adapter** (annonce P-6 ; liste tirée d'un `grep` de `MASKED_ITEM_LABEL`, `isMaskedEnd` et
  `maskDependenc`, à confirmer par un relevé) : `tests/unit/access-masking.test.ts`, `access-link-ends-mask`, `access-portfolio-export`,
  `portfolio-export-vsdx-droits`, `link-ends-portfolio`, et à l'écran `tests/unit-web/portfolio-extremite-masquee.test.ts` (une
  extrémité réduite y prend le rendu de `portfolio-extremite-remplacement`). La levée change deux choix de la coordination
  (`REP-20261009-0940` point 6 ; masquage MC24-K-1 pour le cas (2)) : C-37. Avant l'intégration : suite complète, et e2e qui listent
  des liens ou des dépendances (`tranche1`, `portfolio`, `portfolio-export-vsdx`, `history-amont`, `ux-six-familles`).
- **Effets visibles, écrits comme limites** (G4a) :
  - **n4 (remplacé en v19.3)** : une dépendance vers un élément d'un autre projet que le compte ne lit pas est montrée **par sa
    référence, son titre et son état** : gardée dans `links.list` (identifiants seuls sur le PC, charge D8 sur une copie), réduite dans
    la vue des dépendances ; jamais retirée ni masquée [D R-48 Q-12, Q-13]. Reste masquée une arête dont aucune extrémité n'est vue ;
  - **n5** : l'avertissement avant suppression (« N éléments en dépendent », `ItemEditor.tsx` l. 259) compte de nouveau les dépendants
    d'autres projets (gardés par la règle 3) ; il ne compte pas les dépendants illisibles du même projet (le nombre serait un oracle).
- **Rang** : après HIST, sur `access/service.ts`. Conception approuvée (v19.2) ; le changement du point (8) est relu avec la tranche ;
  **prête dès l'intégration de LIRE et HIST**. Opus 5.5 xhigh ; relecture xhigh ; 2 à 4 h (masquage compris).

### 3.6 uc08-BLANC (intégrée `4b6057c5`) et uc08-FF (finitions d'essais)

- **uc08-BLANC** (D-SEC-11, **fait**) : un seul nom, celui du commit (n3 ; « SWR » de la v19 retiré). Approuvée (`rev-lhb.md`), livrée
  `1cbae785` : dans `authorizeServiceWrite`, une lecture à blanc refusée rend un refus au texte fixe, sans redécider avec la liste des
  projets du compte ni résoudre les noms ; même décision ; tous les appelants n'en gardent que le sens [V : relecture]. Essai
  `acces-refus-a-blanc` (2 cas, espions). Gain sur l'assemblage avec SEC-2a (banc de SEC, 30 permissions de type, 12 000 objets) :
  20,9 s → 0,7 s. Mineurs gardés comme limites : ×4,5 du mode individuel ; la mutation « court-circuit limité à `items.get` » survit.
  **Intégrée** par `4b6057c5` (2026-10-25), avant LIRE et HIST, qui sont rebâties dessus.
- **uc08-FF** (mineurs restants de REGEN-f et d'ACCEPT-f) :
  - REGEN : cas de **deux identifiants hors du projet, le premier lisible** (portée objet, invitation ou copie) : le second est décidé,
    refusé s'il est illisible ; si le cas est rouge à la tête, correctif dans `documents/service.ts` (le premier identifiant lisible
    n'ouvre aucun raccourci) ;
  - ACCEPT : cas **Rht** (lit seulement les actions « à faire », change l'état) : accepté en réunion comme par l'appel direct ;
    mutation B7 (« lecture d'une transition décidée sur l'état visé ») rouge.
  - Fichiers : `tests/integration/acces-regeneration.test.ts`, `tests/integration/acces-acceptation-proposition.test.ts`
    (`documents/service.ts` seulement si S4 est rouge). L'essai d'ACCEPT est aussi adapté par la reprise de LIRE (Vic) : FF passe après
    LIRE sur ce fichier (C-8). Opus 5.5 xhigh ; relecture xhigh ; 1 à 2 h.

### 3.7 RJ, PW, G4a, FIP-a, FIP-b — inchangées depuis la v18, sauf leur rang

- **RJ** : `meetings.rejectProposal` en `moduleEntity()` (`catalog.ts`, une ligne) ; essais MaxE, MaxO ; à son tour dans la file de
  `catalog.ts` (`sd-T1c` intégrée, `cf-CF-Tb` devant).
- **PW** : `partial-write.ts` ne garde que `EXTRACTION_SEND` ; essai réduit ; C-33.
- **G4a** : cellules UC-08 des guides selon la revue ; clause `<état>` pour LIRE, HIST, LST, REGEN, ACCEPT ; limites de LIRE (écritures
  d'enregistrement) et de LST : **une dépendance vers un projet qu'on ne lit pas montre son titre et son état** (point (8), n4
  remplacé ; plus de « retirée » ni de « masquée »), n5 ; premier de la file `docs/guide/**`.
- **FIP-a**, **FIP-b** : invité partiel et ce que produit la réunion (v17-v18, §3.7) ; FIP-a après LST (file du registre l. 597 ;
  PIL-V intégrée) ; FIP-b après FIP-a.

### 3.8 La grille : G0, G1a, G1b, G1c, G2, G3, G4b, G1r-b — approbation et format faits : G0 prête (construite par UC08) ; G1a et la suite attendent la validation du chiffrage

| Tranche | Contenu | Fichiers | Essais | Après |
|---|---|---|---|---|
| **G0** (contrat ; **construite par UC08**, format validé par la coordination, REP §3) | contrat du §2.2.2 : types (`AccessLevel`, `AccessGridCell` avec **`concerns`** (D3) et `validate`, `AccessGrid`, `AccessRole.grid`, `AccessPreset.grid`), **`CONCERNS_RULE` dans `api/access.ts`** (D2), règles de lecture du stockage (point (2)) ; **D1** : les quatre méthodes `setRoleGrid`, `setGridLines`, `previewRoleConversion`, `setCreatorRole` déclarées d'un coup, avec des gestionnaires **`UNSUPPORTED`** dans `access/index.ts` (option (a) retenue [P], comme `stu-C2` ; passage C-3 sur `access/index.ts`, C-43), remplacés par G1b (`setRoleGrid`, `setGridLines`), G1c (`setCreatorRole`) et G3 (`previewRoleConversion`) ; d'ici là, les quatre relèvent de la règle par défaut du catalogue (groupe `default`, « toutes les capacités ») ; option (b) si le passage n'est pas accordé : chaque méthode entre avec sa tranche et G0 ne porte que les types ; ports (`participantsOf`, créateur) ; ligne du journal | `api/access.ts`, `access/index.ts` (C-3), `modules/types.ts`, `docs/CONTRACTS.md` | `tests/unit/access-contract.test.ts` (**nouveau**) : grille valide ; ligne inconnue, `version` ≠ 1, `concerns` ou `validate` mal placé refusés ; `CONCERNS_RULE` acceptée par `ConditionSchema` inchangé ; chaque méthode nouvelle répond `UNSUPPORTED` (mutation : gestionnaire absent → `typecheck` rouge, `Handlers<keyof AccessApi>` exhaustif) | approbation (faite, v19.2) ; format validé (fait, C-34) : **prête** |
| **G1a** (noyau pur) | `domains.ts` (22 lignes, tables A et B, familles, socle sans ligne (point (6)), neuf modèles en **constante nouvelle**, `presets.ts` inchangé, m5 ; `CONCERNS_RULE` lue depuis `api/access.ts`, D2) ; `grid.ts` (`compileGrid`, resserrement) ; `personFieldsOf` | `src/core/access/{domains,grid,designation}.ts` | `acces-grille-compilation.test.ts` (nouveau) : instantané des 304 places, les quatre méthodes de G0 comptées sous la règle par défaut (D1) ; « Modifier » compile « Voir » ; « le concerne » ne compile ni création ni suppression ; K seulement si tout est sur Modifier ; **cinq modèles compilés = `presets.ts`, aux seuls écarts décidés du §2.2.4 près** ; Admin = `all` ; **`tests/integration/acces-sens-inchange.test.ts` (nouveau, m14)** : décisions d'aujourd'hui sur un jeu fixe, instantané | G0 ; validation du chiffrage (§4.4) |
| **G1b** (branchement) | développement dans l'état de décision `decisionState()`, distinct de `load()` (N2, §2.2.2) ; `anyScope` de `recordings.settings` (n11) ; branche de `decide` qui reconnaît `CONCERNS_RULE` par sa structure, avant `bindMe` (point (1)), et port `concerns` (participants, liens) ; grille de `version` ≠ 1, à ligne inconnue ou orpheline ignorée à la décision (point (2)) ; `accountReadsItem` avec les modules ; `setRoleGrid`, `setGridLines` (garde `all`) à la place de leurs gestionnaires `UNSUPPORTED` (D1), précision de `setRoleGrid` (groupe `access`), délégation des grilles ; aperçu (`effective`) ; neuf modèles à l'activation (`presets.ts` lit la constante de G1a ; `access.test.ts` l. 227) ; écritures `meetings.*` en `entity()` et `acceptProposal` passées en `moduleEntity()` ; IA refusée au compte `partial` (§2.2.7) ; portée reçue des rôles à grille (§2.2.6) | `src/core/access/{decision,delegation,presets,catalog}.ts`, `src/backend/modules/access/{service,reach,index}.ts`, `meetings/guests.ts` | `acces-grille-decision.test.ts` (nouveau) : Carla avance son action et dépose la version du devis lié, ne crée ni ne supprime, **ne modifie pas l'action produite par le Copil où elle était** (mutation : `guestsOf` au lieu de `participantsOf`), ne dépose pas de version du compte rendu ; Rémi rédige, publie, transcrit, rejette, n'accepte pas ; Hugo (grille sans Décisions) ; Direction ; ValM ; Valideur à grille : décisions d'aujourd'hui aux écarts décidés près ; listes de Rémi filtrées (LST) ; `setGridLines` refusé sans `all` (mutation) ; **renommer un rôle à grille puis réduire sa grille : capacité perdue, `access_roles.permissions` inchangé ; copie (`fromRole`) d'un rôle à grille : grille copiée, permissions avancées enregistrées seulement** (mutation « `load()` développé », N2) ; **gestionnaire qui a le groupe `access` sans « toutes les capacités » : attribuer, retirer, copier (`fromRole`), créer depuis un modèle à grille (`fromPreset`, m1), réactiver ou désactiver (m3) un compte portant un rôle à grille refusé, accordé pour un rôle dont il détient toute la grille** (mutation « `wanted` sur `load()` » et « `preset.permissions` seules », N4) ; `setRoleGrid` et `setGridLines` en conflit sur une révision périmée (n15) ; grille de `version` 2, à ligne inconnue, ou clé orpheline écrite en base : ignorée, permissions avancées seules (mutation « grille lue telle quelle », point (2)) ; grille reçue par un poste ancien (limite n1) ; portée reçue `partial` d'un rôle à grille qui ne lit pas tout, `entire` inchangée pour un rôle sans grille (mutations) ; `acces-sens-inchange` vert ; rejeu au point réel ; essais `sec2*` rejoués | G1a ; LIRE, HIST, LST, FIP-a (file) ; ACCEPT ; RJ (`catalog.ts`) |
| **G1c** (créateur responsable) | règle bornée de `projects.create` par le champ **`createScope`** (portée projet ou espace, sans règle, N1), lu par la seule fonction `createScopeCovers` (point (7)) ; attribution du créateur dans la même opération (§2.2.4) ; `access.setCreatorRole` à la place de son gestionnaire `UNSUPPORTED`, garde « toutes les capacités » (point (9)) | `catalog.ts`, `decision.ts`, `core/projects.ts`, `access/service.ts`, `modules/types.ts` (port) | `acces-createur-responsable.test.ts` (nouveau) : Léa sur Travaux crée Travaux 2 et en est responsable ; Bruno (Contributeur) ne crée pas ; **Tia (écriture sur le type action) et Obj (écriture sur un objet) ne créent pas ; Rul (écriture sous « @moi ») non plus** (mutation « `anyScope` générique » : Tia et Obj accordés [V : `v191/g1c-borne-out.txt`]) ; **une mutation par endroit** où `createScope` est lu (`decide`, aperçu, service : la fonction contournée accorde Tia) (point (7)) ; cas inscrit dans `acces-sens-inchange` (seul écart des rôles sans grille) ; modèle modifié : rôle modifié donné ; modèle supprimé ou rôle avec `all` : aucune attribution, message ; **`setCreatorRole` : gestionnaire sans `all` refusé, même pour un rôle dont il détient tout ; administrateur accordé ; rôle avec `all` ou une capacité `access` refusé** (mutation « garde retirée » : le gestionnaire choisit le rôle et Léa le reçoit en créant Travaux 2 ; points (9), m2) ; rejeu au point (même attribution) | G1b ; file `core/**` |
| **G2** (écran) | grille dans « Membres et rôles », cases « le concerne » et « Valider », modèles, lecture approchée, mode personnalisation, mode avancé ; R-51 | `src/renderer/features/access/**` | `ux-grille-droits.test.ts`, e2e `grille-droits.spec.ts` | G1b ; maquette montrée au propriétaire |
| **G3** (espaces existants) | « Ajouter les modèles manquants » et « Rétablir le modèle d'origine », par la délégation sur les droits développés (m1) ; `previewRoleConversion` à la place de son gestionnaire `UNSUPPORTED` (D1) ; conversion avec écart par triplet et confirmation de chaque élargissement (§2.2.6) ; point ancien | `access/service.ts`, `RoleEditor.tsx` | `acces-grille-conversion.test.ts` : « @moi » → élargissement listé, conversion refusée sans confirmation, acceptée avec ; mutation « écart par capacité » ; gestionnaire sans `all` : « Ajouter les modèles manquants » et « Rétablir le modèle d'origine » d'un rôle attribué refusés s'il ne détient pas la grille développée (mutation « `preset.permissions` seules », m1) | G2 |
| **G4b** (guides) | chapitre `13-comptes-equipe.md`, cellules UC-08 et UC-36 | `docs/guide/**` | attentes et cas négatifs | G2 ; à son tour dans `docs/guide/**` (m4) |
| **G1r-b** | portée reçue de tous les rôles selon la grille (fin de l'exception des rôles sans grille) | `reach.ts`, `access/service.ts` | Hugo sans grille : `partial`, écrit depuis sa copie | `sd-ECRIT-COPIE-a` à `-d` (SD), relecture de SD |

Chevauchements : **STU** (STU-4 A reprise : ligne Méthodes, Publier) ; **SEC** (SEC-2c après HIST ; SEC-3r lit `domains.ts` ; D-SEC-3 :
portefeuille d'un projet ; D-SEC-4 : port commun ; D-SEC-11 : BLANC, faite) ; **SD** (portée reçue ; `sd-SRV-VERIF-c` règle la grille au point ;
écriture depuis une copie ; REGEN-P) ; **AP** (IA refusée au compte `partial`) ; **CF** (ligne Import ; distinction fichier du PC /
connexion serveur dans `connectors.create` et `update`, règle de CF, P-9 ; limite écrite d'ici là) ; **PIL** (PIL-V et fonction commune ;
boutons ; Valider ; « ce qui me concerne », n7).

### 3.9 Vue partielle et invité sur le poste détenteur : T1a, T1b, T1c, T1g-n, T1g-e — en file

Inchangées depuis la v18 (§3.9), sauf : T1a après G3 dans la file d'`access/service.ts` (m4) ; T1a ajoute ses cas à
`acces-sens-inchange` (créé par G1a).

### 3.10 Droits annoncés : T2a, T2b — en file

Inchangées (v18 §3.10) : `access.myItemRights`, `myTypeRights` par la même fonction que `check()` (grille, `concerns`, LIRE) ; boutons
absents avec la note.

### 3.11 Fichiers, files et chevauchements (C-30)

**État du registre à `1079ea7f`** (l. 597) : `uc08-BLANC` (intégrée `4b6057c5`) et `pil-PIL-V` (intégrée `28891d29`) ; « suivent
`uc08-LIRE`, `uc08-HIST`, `uc08-LST`, `uc08-FIP-a` (ordre de la fiche UC08 v19.2 §3.12) ». D-PIL-19 et C-42 sont donc réglés par
l'intégration : PIL-V est passée avant LIRE, sur BLANC, et LIRE et HIST sont rebâties dessus.

| Fichier | File proposée |
|---|---|
| `src/backend/modules/access/service.ts` (registre l. 597) | **fuites** : `uc08-FRR` (intégrée `45794a5f`) → `uc08-BLANC` (intégrée `4b6057c5`) → `pil-PIL-V` (intégrée `28891d29`) → **`uc08-LIRE`** (`444d36ae`, seconde relecture) → **`uc08-HIST`** (`4a7c0c40`, seconde relecture) → **`uc08-LST`** → `uc08-FIP-a` ; **chaîne de la grille** (attend le chiffrage) : `uc08-G1b` → `uc08-G1c` → `uc08-G3` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-T2a` → `uc08-G1r-b` ; **hors chaîne** : `uc08-FIP-b` (si elle touche ce fichier) et `sd-T4` passent devant la chaîne tant qu'elle attend (n10) ; retirer `uc08-RO-2`, `uc08-T1g-e` ; SEC-2c n'y passe pas |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` (l. 595) | `sd-T1c` (intégrée) → `cf-CF-Tb` → `uc08-RJ` → « à leur tour » : `sec-SEC-2a-cat`, `SAV-2`, `pil-PIL-CR-2`, `uc08-G1b` (`moduleEntity()`, `anyScope` de `recordings.settings`), `uc08-G1c` (règle bornée de `projects.create`), `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a`, tranches d'AP |
| `src/core/access/{decision,delegation,designation,presets}.ts`, `domains.ts`, `grid.ts` | `uc08-G1a` → `uc08-G1b` → `uc08-G1c` (`decision.ts` : `createScopeCovers`) |
| `src/core/access/masking.ts` | `uc08-LST` (réduction d'une extrémité, point (8)) ; aucune autre tranche prévue |
| `src/core/contracts/api/access.ts`, `src/backend/modules/types.ts` | **`uc08-G0`** (construite par UC08 ; méthodes de la grille déclarées d'un coup, D1 (a)), puis commits de contrat de T1g-n, T2a ; D-SEC-4 (port du décideur à blanc) à son tour |
| `src/backend/modules/access/index.ts` | `uc08-G0` (gestionnaires `UNSUPPORTED`, passage C-3, C-43) → `uc08-G1b` → `uc08-G1c` → `uc08-G3`, dans la file d'`access/service.ts` |
| `src/backend/workspace/session.ts` (hors zone : COORD, DATA, R) | passage C-3 demandé pour `uc08-LIRE` (une ligne, M2) (C-39) |
| `src/backend/modules/meetings/**` | `uc08-ACCEPT` (intégrée) → `uc08-FIP-a` → `uc08-G1b` (`guests.ts`) → `uc08-T1g-n` → `pil-PIL-CR-2` à son moment A |
| `src/backend/modules/core/proposals.ts` (zone UC08, hors de la rangée l. 605) | `uc08-ACCEPT` (intégrée) ; aucune autre tranche prévue |
| `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts` (l. 605) | registre : `stu-T7-b` (intégrée) → `stu-T4` → `stu-T5` → `uc08-G1c` (`projects.ts`) ; `uc08-ACCEPT` hors rangée (`core/proposals.ts`) |
| `src/backend/modules/documents/service.ts` (zone SD, l. 600) | `uc08-REGEN` (intégrée) → `uc08-REGEN-f` (intégrée `4b6057c5`) → `uc08-FF` (si S4 est rouge) → file de SD (`sd-FUITE-PC`…) ; `uc08-REGEN-P` à son tour (PIL-V intégrée ; attend D-SEC-4) |
| `src/backend/modules/access/reach.ts` (lu par le point) | `uc08-FIP-a` → `uc08-G1b` → `uc08-G1r-b`, chacune relue par SD |
| `docs/guide/**` (l. 603) | `uc08-G4a` → puis, à leur tour avec STU, PIL et SAV : `uc08-FIP-b`, `uc08-G4b`, `uc08-T2b` |
| essais partagés `acces-acceptation-proposition`, `acces-regeneration`, `acces-fuites-preparation-divergences`, `acces-fuites-balayage-complet`, `acces-canaux-reunion`, `acces-rattachement-reunion` | un responsable à la fois (C-8) : LIRE (Vic, Wno, Wo), puis FF, LST, FIP-a, G1b |

### 3.12 Ordre et état

Définition (C-17) : **prête** = aucune question ouverte, fichiers disjoints de toute tranche en construction, intégrable seule sans
rouvrir un défaut, essais capables d'échouer.

| N° | Tranche | État | Après | Attend aussi |
|---|---|---|---|---|
| — | REGEN | **intégrée** `c0e0344e` | — | — |
| — | REGEN-f, ACCEPT, ACCEPT-f, BLANC ; PIL-V (PIL) | **intégrées** `4b6057c5` ; `28891d29` | — | C-38 (n-2) |
| 1 | **LIRE** | rebâtie sur l'assemblage (`444d36ae`), **seconde relecture** | BLANC, PIL-V (intégrées) | C-39 (`session.ts`), O-20 (C-35) |
| 2 | **HIST** | rebâtie (`4a7c0c40`), **seconde relecture** | LIRE | point ouvert du point (8) (§3.2), sans blocage |
| 3 | **LST** | conception approuvée (v19.2), changée par le point (8) (v19.3) ; **prête dès l'intégration de LIRE et HIST** | HIST (file) | C-37 |
| 4 | **uc08-FF** | prête | LIRE (essai d'ACCEPT) | — |
| 5 | PW, G4a | prêtes | — | — |
| 6 | RJ | en file | `cf-CF-Tb` (file de `catalog.ts`) | — |
| 7 | REGEN-P | en file | D-SEC-4 (PIL-V intégrée) | — |
| 8 | FIP-a ; FIP-b | en file | LST ; FIP-a | — |
| 9 | **G0** | **prête** : approbation (faite, v19.2), format validé (C-34, avec choix) ; **construite par UC08** (REP §3) | — | C-43 (passage C-3 sur `access/index.ts` ; sans lui, option (b), sans attente) |
| 10 | G1a | en file | G0 | **validation du chiffrage** (§4.4) |
| 11 | G1b ; G1c | en file | G1a, LIRE, HIST, LST, FIP-a, RJ ; G1b, file `core/**` | idem |
| 12 | G2 ; G3 ; G4b | en file | G1b ; G2 ; G2 | idem |
| 13 | T1a, T1b, T1c ; T1g-n, T1g-e | en file | G3 (file) ; FIP-a, T1c | — |
| 14 | T2a, T2b | en file | G1b, T1g-n ; T2a, T1b, FIP-b | — |
| 15 | G1r-b | en file | `sd-ECRIT-COPIE-a` à `-d` | **validation du chiffrage de SD** (REV-DR-6) |

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : LIRE, HIST, LST, BLANC, REGEN, ACCEPT, FIP-a refusent, filtrent en plus ou
accélèrent sans changer de sens (LST montre en plus, dans la vue des dépendances, la référence, le titre et l'état décidés par R-48, au
lieu d'un masque) ; G0 n'ajoute que des types et des méthodes qui répondent `UNSUPPORTED` ; FF n'ajoute que des essais (et un correctif si S4 est rouge) ; PW retire du code sans appelant ; G4a
corrige un texte ; RJ ouvre le seul rejet décidé ; G1a ne branche rien ; G1b n'ouvre que ce que la grille accorde, aux seuls rôles à
grille, sans jamais enregistrer la grille développée (N2), et ne retire à aucun compte d'aujourd'hui l'écriture depuis son PC ; G1c
n'ouvre que la création décidée, par une portée projet ou espace (N1) ; G3 ne convertit qu'avec la confirmation de chaque
élargissement ; G1r-b vient après l'écriture depuis une copie.

## 4. Décisions et demandes

### 4.1 Décisions et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| UC08-V18-SUITE | fuites d'abord (LIRE, HIST, puis LST) ; grille relue une dernière fois (approuvée, v19.2), construite seulement après approbation et validation du format (faites) ; G0 d'abord | §3.12 |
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
- LIRE : la lecture est décidée avant la capacité ; aucun refus d'écriture de service ne porte les valeurs de l'élément.
- LST : un lien du projet n'est rendu que si ses deux extrémités sont lues ; « dépendance vers un projet qu'on ne lit pas » [D R-48]
  se lit « `depends_on` dont l'autre extrémité est dans un autre projet que celui de l'extrémité vue », montrée par la référence, le
  titre et l'état (contenu de la charge D8) ; une arête dont aucune extrémité n'est vue reste masquée ; le lecteur sans condition de
  tout le projet est dispensé de décision.
- « Fait avancer » (point (3) de la coordination) : `meetings.updateParticipant` n'en fait pas partie (relier un compte = inviter) ;
  `documents.syncExternal` sur tout le projet est refusé sous « le concerne », permis document par document (limite écrite).
- HIST : un événement suit l'élément auquel il se rattache ; un événement de lien, ses deux extrémités ; tout événement gardé est réduit
  pour qui ne lit pas tout le projet.
- REGEN : les éléments utilisés sont ceux que lit la construction du rendu, tous les éléments d'un type listé et tout identifiant
  référencé compris.
- ACCEPT : « voir » se décide sur l'élément tel qu'il est et, pour une modification ou une création, tel qu'il serait ; « Valider »
  aussi sur les valeurs retenues ; une transition sur l'élément tel qu'il est (choix n-2, C-38).
- Créer un projet : « ouverte au Responsable de projet » se lit « par une permission de portée projet ou espace » (N1).
- Grille : un type appartient à une seule ligne d'éléments ; « le concerne » ne crée jamais et ne passe pas par les éléments produits
  d'une réunion ; liens écrits seulement par qui modifie tous les éléments ; vues à agrégats sans « le concerne » ; Enregistrements suit
  Réunions.
- IA (m9) : « en v1, l'IA ne travaille pas sur une copie partielle » est lu comme « sur un projet où la portée du compte est partielle »,
  y compris sur le PC qui détient tout le projet, et pour les écritures (`run`, `ask`, `extractActions`) : c'est plus large que la lettre
  (« copie partielle »), plus simple et sûr ; réversible.
- Neuf modèles : contenu proposé ; aucun ne change un rôle existant (la création de projet bornée de G1c exceptée, décidée).

### 4.3 Demandes à la coordination

Réponses déjà données (C-3, C-21, O-20, O-21, C-22 ; `REP-20261023-STU-SAV-PIL-SEC.md`) : valables, sauf ce qui cite RO-2, RO-1s,
ACC-1b, ACC-3, ACC-4.

- **C-30** (files) : celles du §3.11, alignées sur le registre à `1079ea7f` : `access/service.ts` = FRR, BLANC, PIL-V (intégrées) → LIRE
  → HIST → LST → FIP-a, puis la chaîne de la grille, que FIP-b et `sd-T4` peuvent dépasser tant qu'elle attend ; y inscrire G0 pour
  `access/index.ts` (D1) et `masking.ts` pour LST.
- **C-31** : C-3 d'`access/**` à COORD pour `uc08-BLANC` (intégrée), `uc08-G0` (`access/index.ts`, C-43), `uc08-HIST`, `uc08-LST`, `uc08-FF`, `uc08-G1b`, `uc08-G1c`, `uc08-G3`,
  `uc08-G1r-b` (comme pour LIRE) ; de `src/core/access/**` pour `uc08-G1a`, `uc08-G1b` ; de `core/proposals.ts` pour `uc08-ACCEPT`
  (intégrée) ; de `src/core/access/masking.ts` pour `uc08-LST` ; passage de `documents/service.ts` à `uc08-REGEN-f`, `-FF`, `-P` (cédé
  par SD) à inscrire.
- **C-32** (M9, n10) : **demande de changement** de la règle du registre l. 597 (« si REGEN arrive la première, elle écrit la fonction et
  `pil-PIL-V` la réutilise ») : REGEN est arrivée la première, mais hors d'`access` ; le prédicat commun est écrit dans `access` par
  PIL-V, exposé par le port du décideur à blanc (D-SEC-4) ; REGEN-P y fait passer REGEN ; STU-10 l'emploie.
- **C-33** : C-3 de `partial-write.ts` et de son essai de `uc08-RO-1s` à `uc08-PW`.
- **C-34** : **fait** — format validé avec choix (`REP-20261025-POINT-0344.md` §3), reportés en v19.3 (§2.2.8) ; G0 est construite
  par UC08 avec D1 à D3. Reste à transmettre le §2.2.1 à STU (STU-4 A reprise), SEC (SEC-3r, portefeuille, Journal), CF (ligne Import ; distinction fichier du PC /
  serveur dans `connectors.create` et `update`), AP (IA refusée au compte `partial`), SD (portée reçue, `sd-SRV-VERIF-c`, `participantsOf`
  au point), PIL (P-9).
- **C-35** : notes du §9 ; FRR « intégrée » au registre avec `45794a5f` (O-20).
- **C-36** (D-SEC-3) : inscrire la conséquence pour la grille : la ligne Portefeuille sur un projet n'a d'effet qu'après
  `sec-SEC-2a-cat` ; `backup.auditFacets` et `auditIntegrity` (espace) : à voir avec SEC-2c (portée quelconque, filtrée).
- **C-37** (LST) : (a) lever la limite écrite « `links.list` sans filtre » (`REP-20261009-0940` point 6, choix [C] du 2026-10-09) pour
  les **liens du projet** au nom de REV-DR-8 (« partout ») ; une dépendance vers un autre projet reste rendue (point (8)) et la charge D8
  reste servie ; (b) dans la vue des dépendances, **réduire au lieu de masquer** l'extrémité d'un autre projet d'une arête vue (change
  MC24-K-1 pour ce cas, au nom de R-48 Q-12, Q-13) ; (c) **point ouvert** : n'accorder la clause (b) de MC24-K-1 (« projet lu ») qu'avec
  la lecture de chaque élément vivant (`readsWholeProject`) [P] ; essais adaptés par LST (§3.5).
- **C-38** (ACCEPT, n-2) : valider le choix de la session : une transition acceptée est décidée sur l'élément tel qu'il est (lecture,
  « Valider », « Changer l'état »), comme l'appel direct `items.transition` (§3.4).
- **C-39** (LIRE, M3) : **passage C-3 sur `src/backend/workspace/session.ts`** pour `uc08-LIRE` (une ligne : cible sans `subject` dans
  tout refus d'écriture de service) ; le fichier relève de TECH.capture-operations (COORD), de TECH.integrite-audit (DATA) et de CH-80.
  À régler avant l'intégration de LIRE ; inscrire aussi LIRE, HIST et BLANC dans la file l. 597.
- **C-40** (n7, P-9 à PIL) : une seule définition de « ce qui me concerne », le port `concerns` de la grille ; « Mon travail » le reprend
  quand G1b est intégrée.
- **C-41** (P-9 à SD) : (a) **min-5 d'ACCEPT** : dans `sync/service.ts`, bloc MC18-K-1, remettre « en attente » aussi une proposition dont
  `meetings.acceptProposal` a été refusé au point (même `params.id`) ; aujourd'hui la proposition reste « acceptée » sur le poste refusé,
  avec un conflit ouvert, le point restant l'autorité ; (b) **n1** : que le réalignement reprenne aussi `access_settings` (grille d'un
  rôle reçue par un poste ancien, puis mis à jour).
- **C-42** (PIL-V) : **sans objet** — la coordination a intégré PIL-V (`28891d29`, branche PIL jusqu'à `4c73bcd6`) après BLANC
  (`4b6057c5`), avant LIRE et HIST, qui sont rebâties dessus (`444d36ae`, `4a7c0c40`) ; l'ordre du registre (l. 597) le dit.
- **C-43** (G0, D1) : le REP laisse deux options ; **UC08 retient (a)** [P] : les quatre méthodes de la grille entrent avec G0,
  gestionnaires `UNSUPPORTED` dans `access/index.ts`, remplacés par G1b, G1c et G3 — le contrat est figé une fois, avant les modules
  qui en dépendent. Demande : **le passage C-3 sur `access/index.ts`** pour G0 (comme `stu-C2` sur `core/handlers.ts`). S'il n'est pas
  accordé, G0 prend l'option (b) (chaque méthode entre avec sa tranche, G0 ne porte que les types), sans attendre. Dans les deux cas,
  l'instantané de G1a compte les méthodes nouvelles sous la règle par défaut.
- C-1, C-2, C-5, C-8, C-10, C-15, C-17, C-19 : inchangées ; C-11 : reprise par LIRE ; C-16 : sans objet.

### 4.4 Questions au propriétaire

**Aucune question nouvelle de cette fiche.** **Q-UC08-COUT a été posée au propriétaire par la coordination** (REP §4, avec les mots
de la troisième case de la grille, point (5) : « Valider » sur les éléments et « Publier » sur Méthodes (recommandé), ou « Valider »
partout) ; texte ci-dessous, inchangé. Le plan de reprise demande que le propriétaire valide les chiffrages de REV-DR-6, 7 et 9 avant
construction ((e) 4 ; REVUE l. 54-55). La grille est la part « PC » de REV-DR-9 ; G1a à G4b en dépendent ; G1r-b dépend aussi de la
validation du chiffrage de SD (écriture depuis une copie, `sync-documents-chiffrage-2026-10-23.md`, non relu). Texte posé (copie
exacte : `…/scratchpad/q-cout.md`) :

> **Q-UC08-COUT — Construire la grille des droits ?** La grille donne à l'écran des droits un tableau simple (Aucun, Voir,
> Modifier, « seulement ce qui le concerne ») et neuf modèles modifiables (tableau du §2.2.4, à joindre). Les rôles d'aujourd'hui
> restent tels quels tant que l'administrateur ne les convertit pas, sauf un point que vous avez décidé : un responsable de projet
> attribué sur un seul projet pourra créer un projet et en devenir responsable. Exemple : Marc crée le compte de Carla avec le modèle
> « Intervenant » ; Carla fait avancer ses actions et dépose la nouvelle version du devis, sans rien supprimer ; tant que l'écriture
> depuis une copie (session SD) n'est pas livrée, elle le fait depuis le PC qui détient le projet, pas depuis le sien. Coût estimé :
> 32 à 49 heures de travail d'agent pour la grille sur les PC (contrat, noyau, écran, conversion des rôles, guides), sans compter
> l'écriture depuis une copie, chiffrée à part par la session SD.
> 1. **Oui, construire dans cet ordre (Recommandé)** : contrat, noyau, écran, puis conversion des espaces existants.
> 2. Construire d'abord le noyau et l'écran ; la conversion plus tard. Un espace déjà en équipe n'aurait alors pas les quatre
>    nouveaux modèles (« Ajouter les modèles manquants » vient avec la conversion) : Carla n'y aurait pas le modèle « Intervenant ».
> 3. Attendre.

### 4.5 Points ouverts sans question

Alignement de l'invité (I-e) ; E3 (C-19) ; liens `produced_by` créés avant E2 ; refus à blanc non tracés ; aperçu d'un modèle réservé à
qui lit tout l'espace ; attribution du créateur au point (même identifiant au rejeu, G1c, avec SD) ; distinction fichier du PC /
connexion serveur dans `connectors.create` et `update` (REV-IA-5 b), laissée à CF, limite écrite d'ici là ; Windows et facturation de
la recette hébergée.

### 4.6 Réponses à la coordination

- **`uc08-ACCEPT` touche-t-elle `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts` ?**
  (`REP-20261025-POINT-0158` §3, STU-18 (2)). **Non.** ACCEPT ne touche que `core/proposals.ts`, `meetings/service.ts` et son essai
  [V : `git show --stat 60b9bbd9` : `src/backend/modules/core/proposals.ts` (127 lignes changées),
  `src/backend/modules/meetings/service.ts` (10), `tests/integration/acces-acceptation-proposition.test.ts` (505) ; `git show --stat
  d8e83285` : `core/proposals.ts` (30) et l'essai (46) ; rien d'autre]. `uc08-ACCEPT` peut donc sortir de l'ordre provisoire de la file `core/**` (registre l. 605) : `stu-T7-b` → `stu-T4` →
  `stu-T5` → `uc08-G1c`. `core/proposals.ts` est dans la zone d'UC08, hors de la liste de cette rangée ; aucune tranche d'une autre
  session ne le touche [V : P-8, §1.5].
- **D-PIL-19** (`pil-PIL-V` avant `uc08-RO-2`) : réglé par l'intégration de PIL-V (`28891d29`), après BLANC et avant LIRE (§3.11).
- **Dette D-SEC-11** : faite par `uc08-BLANC` (`1cbae785`), intégrée (`4b6057c5`) ; un seul nom (la « SWR » de la v19 est retirée).
- **Qui construit G0 ?** (REP §3) : **UC08** — « Corrections de G0 demandées à UC08 avant son commit de contrat » ; la coordination a
  validé le format (C-34) et garde la responsabilité du contrat (`api/access.ts`, journal de CONTRACTS.md). **G0 devient prête** (seule
  tranche nouvellement prête ; G1a attend Q-UC08-COUT ; LST, l'intégration de LIRE et HIST).

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : LIRE en un seul point de `check()` et d'`authorizeServiceWrite` ; LST et HIST dans `filterResult` ;
  FIP ; balayage du catalogue fait par FHL, complété par l'inventaire des lectures non filtrées (§8, B1).
- **Grille plus large qu'un rôle d'aujourd'hui** : un rôle sans grille ne change pas (instantané) ; les cinq modèles comparés à
  `presets.ts` ; conversion seulement avec confirmation de chaque élargissement.
- **Trou dans les lignes** : instantané des 304 places.
- **Poste ou point ancien plus large** : aucune donnée nouvelle n'est lue comme une permission sans condition (S5).
- **Essais existants rendus rouges** : relevés pour LIRE (v18 et `rev-lhb.md` : Wo, Wno, Vic) et LST (149 fichiers, §3.5).
- **Travaux concurrents** : reprises de LIRE et HIST en cours ; `stu-T7-b` sur `core/methods.ts` ; files du registre (C-30) ; P-8 avant
  chaque tranche.
- **Grille enregistrée par erreur** : `load()` et `decisionState()` séparés, essais de renommage et de copie (N2).
- **Charge** : LST par lots et raccourci (S8) ; développement de la grille mémorisé ; refus à blanc sans message (BLANC, livrée).

## 6. Estimations [H]

R-52 : « estimations en durée réelle » ; environ une heure par 100 lignes de source, essais et un tour compris.

| Tranche | Durée d'agent | Attente |
|---|---|---|
| LIRE, HIST (reprises) | faites ; seconde relecture | seconde relecture |
| LST, uc08-FF | 2 à 4 h (vue des dépendances comprise, point (8)) ; 1 à 2 h | intégration de LIRE et HIST ; LIRE |
| PW, G4a, RJ | 0,5 à 1 h ; 1 à 2 h ; 1 à 2 h | — ; — ; file de `catalog.ts` |
| FIP-a, FIP-b ; REGEN-P | 3,5 à 5 h ; 2 à 3,5 h ; 1 à 2 h | PIL-V ; FIP-a ; PIL-V |
| G0, G1a, G1b, G1c, G2, G3, G4b | 1,5 à 2,5 h (D1 à D3) ; 4 à 6 h ; 11 à 16 h (N2 compris) ; 3 à 5 h ; 8 à 12 h ; 3 à 5 h ; 2 à 3 h | G0 : prête ; les autres : validation du chiffrage |
| G1r-b | 1 à 2 h | SD |
| T1a, T1b, T1c, T1g-n, T1g-e | 6 à 9 h ; 3,5 à 5,5 h ; 2 à 3,5 h ; 5,5 à 8 h ; 1,5 à 2,5 h | G3 |
| T2a, T2b | 3 à 4,5 h ; 6 à 10 h | G1b, T1g-n |

Grille (G0 à G4b) : **32,5 à 49,5 h** (G0 + 0,5 h : D1 à D3 ; le chiffre posé au propriétaire, 32 à 49 h, reste dans l'écart) ;
fuites restantes (LST, FF) 3 à 6 h ; total de la fiche **73 à 116 h** (REGEN, REGEN-f, ACCEPT, ACCEPT-f, BLANC intégrées, LIRE et
HIST faites, ne comptent plus). Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes v19** : `…/scratchpad/v19/` (`zz-uc08v19-sondes.test.ts`, `sonde-lst.py`, `classify19.py`, sorties `out-*.txt`,
  `classify19-out.txt`, `full-lst.txt`, `lst.log`). Commandes : `git worktree add --detach /dev/shm/uc08v19/tree 5b62df41` ;
  `ln -s <dépôt>/node_modules /dev/shm/uc08v19/tree/node_modules` ; `python3 -I sonde-lst.py /dev/shm/uc08v19/tree` ; copier l'essai
  dans `tests/integration/` ; `UC08_OUT=<sortie> TMPDIR=/dev/shm/uc08v19/tmp npx vitest run tests/integration/zz-uc08v19-sondes.test.ts`
  (sans garde), puis avec `UC08_LST=1`, puis `UC08_LST=1 UC08_LST_ENDS=one` (mutation) ; suite complète : `UC08_LST=1 UC08_LOG=<journal>
  npx vitest run --maxWorkers=2` (arrêtée) ; relevé ciblé : `UC08_LST=1 UC08_LOG=<journal> npx vitest run --maxWorkers=2 $(cat cibles.txt)`,
  témoin sans la variable ; `python3 -I classify19.py ../v18/rev/rules.json` ; `git worktree remove --force
  /dev/shm/uc08v19/tree`.
- **Sondes v19.1** : `…/scratchpad/v191/`. Capacités à la tête : `node_modules/.bin/esbuild dump-rules.ts --bundle --platform=node
  --format=cjs --outfile=dump-rules.cjs && node dump-rules.cjs > rules-head.json`, puis `python3 -I classify191.py rules-head.json` ;
  N1 : même chaîne pour `g1c-borne.ts` (sortie `g1c-borne-out.txt`) ; N3 : `git worktree add --detach /dev/shm/uc08v191/tree HEAD`,
  lien `node_modules`, `git apply --recount …/v19/rev/sonde-lst-n3.diff`, essai `zz-v191-n3.test.ts` (dérivé de celui de la relecture,
  plus un lien interne), `npx vitest run` (sortie `n3-out.txt`) ; `git worktree remove --force /dev/shm/uc08v191/tree`.
- **Sondes de la relecture v19** : `…/v19/rev/` ; **v18 et sa relecture** : `…/scratchpad/v18/` et `…/v18/rev/`.
- **À rejouer avant chaque tranche** : la sonde de la tranche à la tête de sa file ; avant G1b : `acces-sens-inchange`.

## 8. Réponses aux relectures

### 8.0 Validation du format par la coordination (`REP-20261025-POINT-0344.md` §3 : C-34 validé avec choix ; D1 à D3)

| Point ou défaut | Report en v19.3 | Où |
|---|---|---|
| (1) `CONCERNS_RULE` | condition existante, dans `api/access.ts`, reconnue par sa structure avant `bindMe` | §2.2.2, §3.8 (G0, G1b) |
| (2) stockage | clé orpheline ignorée ; `version` ≠ 1 ou ligne inconnue : refusée à l'écriture, ignorée à la décision | §2.2.2, §3.8 (G0, G1b) |
| (3) « fait avancer » | `meetings.updateParticipant` retiré ; `syncExternal` sur tout le projet refusé sous « le concerne » (limite) | §2.2.3, §4.2 |
| (4) administration | trois lignes (déjà proposées) | §2.2.1 |
| (5) libellés | clé `validate` figée ; mots posés au propriétaire par la coordination | §2.2.2, §4.4 |
| (6) socle | pas de ligne, note fixe | §2.2.1, §3.8 (G1a) |
| (7) `projects.create` | champ `createScope`, une seule fonction, une mutation par endroit | §2.2.4, §3.8 (G1c) |
| (8) dépendance vers un projet illisible | titre et état montrés ; LST et G4a alignés ; `links.list` et vue des dépendances décrits règle par règle | §3.5, §3.7, §2.6, §4.2, C-37 |
| (9) `setCreatorRole` | garde « toutes les capacités », refus des rôles avec `all` ou une capacité `access` | §2.2.4, §2.2.5, §3.8 (G1c) |
| D1 `Handlers` exhaustif | option (a) retenue : gestionnaires `UNSUPPORTED` et C-3 sur `access/index.ts` (C-43) ; (b) si le passage n'est pas accordé | §3.8 (G0), §3.11, §4.3 |
| D2 | `CONCERNS_RULE` dans `api/access.ts`, pas dans `domains.ts` | §2.2.2, §3.8 (G0, G1a) |
| D3 | `mine` renommé `concerns` | §2.2.2, §3.8 (G0) |
| numéros de ligne | refaits à `1079ea7f` (PIL-V : +45 dans `access/service.ts` ; stu-C2 : `handlers.ts`, `entities.ts`) | §1.2 et suivants |

### 8.1 Relecture de la v19.2 (`relecture-v192.md` : approuvée, 0 bloquant, 0 majeur, 3 mineurs ; résumé en annexe)

| Constat | Réponse | Où |
|---|---|---|
| m1 `fromPreset` d'un modèle à grille et « Rétablir le modèle d'origine » non nommés | Les deux passent par la délégation sur les droits développés (grille du modèle plus permissions avancées) ; essais au G1b (`fromPreset`) et au G3 (« Ajouter les modèles manquants », « Rétablir ») | §2.2.2, §2.2.4, §2.2.5, §3.8 (G1b, G3) |
| m2 « rôle du créateur » sans méthode ni garde | `access.setCreatorRole { roleId: string \| null }` ; garde : délégation sur les permissions développées du rôle choisi (ou `all`, au choix de la coordination ; **choisi : `all`**, point (9), v19.3) ; rôle avec `all` ou `access` refusé ; journalisé ; essais au G1c | §2.2.2 (contrat), §2.2.4, §2.2.8 (9), §3.8 (G0, G1c) |
| m3 désactivation et en-tête | Désactivation (l. 2955 à `1cbae785`, l. 2997 à la tête ; même garde) ajoutée à N4 et à l'essai de G1b ; en-tête à la tête `17835fda`, poussée | §2.2.2, §3.8 (G1b), en-tête, légende |

### 8.2 Vérification de la v19.1 (`relecture-v191.md` : N1, N3 et les 15 mineurs corrigés ; LST approuvable ; majeur nouveau N4)

| Constat | Réponse | Où |
|---|---|---|
| **N4** élévation par délégation | `wanted` d'`assign`, `unassign`, `createRole({ fromRole })` et de la réactivation calculé sur les permissions développées (`decisionState()`) ; essais avec un gestionnaire sans `all`, mutation « `wanted` sur `load()` » | §2.2.2, §2.2.5, §3.8 (G1b) |
| (a) deux appels non classés | `readableItemsOf` (l. 2220 à `1cbae785`, 2262 à la tête) → `decisionState()` ; `filterHistoryForAccount` (l. 2110, 2152 à la tête) → `load()` | §2.2.2 |
| (b) HIST et le Journal | SEC-2c est intégrée : HIST s'aligne sur le Journal | §3.2 |
| (c) en-tête et légende | tête `ffb7d69e`, poussée ; lignes datées à `1cbae785` (sources identiques) | en-tête, légende |
| (d) PIL-V en parallèle | C-42 ; §1.5 corrigé (PIL à `5b44a2e2`) ; sans objet depuis l'intégration de PIL-V (`28891d29`, v19.3) | §1.5, §4.3, §9 |
| LST | prête dès l'intégration de LIRE et HIST | §0, §3.5, §3.12 |

### 8.3 Relecture de la v19 (`relecture-v19.md` : 0 bloquant, 3 majeurs, 15 mineurs)

| Constat | Réponse | Où |
|---|---|---|
| **N1** création de projet ouverte à toute écriture | Règle bornée : une permission sans règle de portée projet ou espace, jamais type ni objet ; essais Tia, Obj, Rul refusés, Lou et Cap accordés, mutation « `anyScope` générique » [V : `v191/g1c-borne-out.txt`] ; cas inscrit dans `acces-sens-inchange` ; Q-UC08-COUT corrigée | §2.2.4, §3.8 (G1c), §4.4 |
| **N2** grille développée dans `load()` | État de décision distinct `decisionState()`, jamais écrit ni rendu ; `load()` inchangé ; répartition des 54 lectures ; essais « renommer puis réduire la grille » et « copie d'un rôle à grille », mutation « `load()` développé » | §2.2.2, §3.8 (G1b) |
| **N3** raccourci « lecteur du projet » de `links.list` | Raccourci limité au lecteur de tout l'espace ; `itemReader` décide les seules extrémités hors des projets lus en entier ; essai rouge Léa (entrant et sortant de « Secret »), garde du lien interne, mutation « raccourci au projet » [V : `v191/n3-out.txt`] | §3.5 |
| n1 postes anciens | Phrase corrigée : l'opération reçue échoue (`failed`), la grille manque même après la mise à jour ; limite (hypothèse de CONTRACTS §9.2) et remède (réenregistrer, réalignement : C-41) | §2.2.6 |
| n2 preuve S5 | Faux positif reconnu ; preuve de la relecture (avec `rev`, refus `FORBIDDEN` de la garde) citée | §1.4, §2.2.2 |
| n3 SWR et BLANC | Un seul nom, `uc08-BLANC`, livrée `1cbae785`, avant LST ; D-SEC-11 faite | §3.6, §3.11, §4.6 |
| n4 dépendances entre projets | Trois rendus écrits comme limite, avec C-37 ; choix laissé au contrat (§2.2.8 (8)) | §3.5 |
| n5 effets visibles de LST | Avertissement de suppression et e2e à rejouer écrits ; charge `links.list` d'un lecteur du projet à mesurer | §3.5 |
| n6 événements de lien | Dans la reprise de HIST : deux extrémités lues, pas de raccourci « lecteur du projet » ; essai commun HIST/LST | §3.2 |
| n7 deux « ce qui me concerne » | Le port `concerns` fait référence ; demande à PIL (C-40) ; écart écrit d'ici là | §2.2.3, §4.3 |
| n8 Q-UC08-COUT | Exception de G1c, écriture depuis le PC détenteur avant SD, effet de l'option 2, tableau des modèles joint | §4.4 |
| n9 P-8 | Refait le 2026-10-25 (126 branches, `stu-T7-b` relevée, arbres de LIRE, HIST, REGEN, ACCEPT) | §1.5 |
| n10 file d'`access/service.ts` | Chaîne de la grille séparée, tranches hors chaîne autorisées à passer devant ; C-32 écrite comme demande de changement | §3.11, §4.3 |
| n11 `recordings.settings` au socle | `anyScope` donné par G1b ; exception écrite | §2.2.1 |
| n12 `documents.inspectFile` | Ligne Modèles, Voir (table A) ; 45 exceptions | §2.2.1 |
| n13 jeton brut | Message lisible de `CONCERNS_RULE` | §2.2.2 |
| n14 mémo | Invalidé aussi par les écritures reçues ; plus de forme sans `projectId` | §2.2.2 |
| n15 révisions | `setRoleGrid` exige et incrémente `rev` ; `setGridLines` a une révision | §2.2.2 |
| divers | Partage fichier/serveur des connecteurs écrit comme limite (REV-IA-5 b) ; ACCEPT hors de la rangée `core/**` (§4.6) | §4.5, §4.6 |

### 8.4 Relecture de la v18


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
| **M9** P-8, PIL-V, fonction commune | P-8 refait (126 branches, PIL, SAV, SEC, STU, SD lues) ; PIL-V et HIST dans la file ; SEC-2c retirée de la file ; prédicat commun dans `access` par PIL-V, port D-SEC-4, REGEN-P (C-32) ; D-SEC-11 (BLANC, livrée) | §1.5, §3.3, §3.6, §3.11 |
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

**E2-b** et **FRR** : intégrées le 2026-10-20 par `45794a5f` (notes de la v18 ; la limite « Wo garde i2 et i6 » de FRR tombe avec LIRE).
**REGEN** : intégrée le 2026-10-24 par `c0e0344e` (entrée de la v19 ; registre l. 802).
**Intégration du 2026-10-25** (point de 03:44Z, `REP-20261025-POINT-0344.md` §1-2) : **REGEN-f, ACCEPT, ACCEPT-f, BLANC et la fiche v19.2**
intégrés par **`4b6057c5`** (branche UC08 jusqu'à `1195eee6` : commits `a2bc1c02`, `60b9bbd9`, `d8e83285`, `1cbae785`,
fiche `1195eee6`) ; vérifications de la coordination sur `28891d29` : `typecheck` 0, `lint:boundaries` et `lint:overlaps` conformes,
suite complète 6 200 passés et 5 échecs connus (environnement, délai sous charge de `imports-planning-bornes`, 10/10 seul), e2e
`pil-voir-tout`, `pil-boutons-droits`, `stu-partage-import` 3/3. D-SEC-11 faite (limite de lenteur de SEC-2a levée).

Entrées de livraison (gardées pour la traçabilité ; **intégrées par `4b6057c5`**) :

```text
Tranche : REGEN-f (UC : UC-08 M1-h, UC-25, UC-36) — commit a2bc1c02 sur claude/chantier-uc08-visibilite (copie de 48e7f862), base 9cb46cde (coordination)
Fichiers : modifiés src/backend/modules/documents/service.ts, tests/integration/acces-regeneration.test.ts (26 cas)
Note pour le journal des contrats : aucune (comportement de REGEN précisé : références hors des éléments vivants lues par SQL, toute
  erreur de décision ramenée au refus unique)
Note pour STATUS (UC-08) : finitions de REGEN (charge des références, refus unique) ; M1-h fermée sur le poste
Commandes et résultats (rev-ff.md) : acces-regeneration 26/26 ; 77 fichiers voisins 749/749 ; typecheck, lint:boundaries,
  lint:overlaps sans erreur ; revue indépendante : approuvée (0, 0, 1 mineur → uc08-FF) ; npm run verify après fusion à blanc : à faire
Limites : serveur (SD, sd-SRV-VERIF-d) ; mineur S4 (deux identifiants hors du projet) → uc08-FF
```

```text
Tranche : ACCEPT et ACCEPT-f (UC : UC-08, UC-29, UC-33, UC-36) — commits 60b9bbd9 et d8e83285 (copies de 77130eeb et 8677421f), sur a2bc1c02
Fichiers : modifiés src/backend/modules/core/proposals.ts, src/backend/modules/meetings/service.ts ; nouveau
  tests/integration/acces-acceptation-proposition.test.ts (24 cas)
Note pour le journal des contrats : aucun schéma ; meetings.acceptProposal et proposals.accept exigent « Accepter une proposition »
  (cible du catalogue et élément tel qu'il serait) ou, en réunion, l'écriture portée, et la lecture de l'élément tel qu'il est et tel
  qu'il serait ; une transition est décidée sur l'élément tel qu'il est ; refus FORBIDDEN, reason: 'proposal_acceptance'
Note pour STATUS (UC-08) : fuite de l'acceptation en réunion fermée (Max ne crée plus d'action sans « Créer un objet »)
Commandes et résultats (accept-rapport.md, rev-accept2.md, rev-ff.md) : essai 24/24 ; meetings*, acces-*, access*, proposals* : 59
  fichiers, 543/543 ; suite complète 5 521 réussis, 12 échecs (10 d'environnement, 2 délais sous charge, 13/13 rejoués seuls) ;
  26 mutations attrapées ; revue indépendante : approuvée (ACCEPT 0, 0, 4 ; ACCEPT-f 0, 0, 1)
Limites et décisions ouvertes : n-2 à valider (C-38) ; n-1 (oracle d'Ora sur proposals.accept) → LIRE ; min-5 → SD (C-41 a) ;
  cas Rht → uc08-FF
```

```text
Tranche : BLANC (UC : UC-08, UC-36 ; D-SEC-11) — commit 1cbae785 sur claude/chantier-uc08-visibilite, base ce648495
Fichiers : modifié src/backend/modules/access/service.ts (+6) ; nouveau tests/integration/acces-refus-a-blanc.test.ts (2 cas)
Note pour le journal des contrats : aucune (le refus d'une lecture à blanc a un texte fixe ; les modules n'en lisent que le sens)
Note pour STATUS (UC-08) : D-SEC-11 faite : portefeuille d'un compte partiel 20,9 s → 0,7 s (banc de SEC sur l'assemblage)
Commandes et résultats (blanc-rapport.md, rev-lhb.md) : 78 fichiers sec*, acces-*, access*, portfolio* 591/591 ; 3 mutations
  rouges ; revue indépendante : approuvée (mineurs)
Limites : ×4,5 du mode individuel ; une mutation survit (court-circuit limité à items.get) ; intégration après HIST et après la mise à
  jour du registre, conseillée par la relecture
```

**Notes pour SD** (C-41) : (a) min-5 d'ACCEPT, `sync/service.ts` bloc MC18-K-1 ; (b) réalignement d'`access_settings` (n1).
**Q-UC08-COUT** : posée au propriétaire par la coordination (REP §4), avec les mots de la case `validate` ; G1a l'attend.
**Livrées le 2026-10-25, à intégrer** (approuvées ; branche `claude/chantier-uc08-visibilite` jusqu'à `5346048c`, poussée) :
**uc08-FF** `29a26eb1`, **uc08-LIRE** `74dfbb7e`, **uc08-HIST** `c4b7c6d1`, **uc08-LIRE-f** `6b25b800`, **uc08-HIST-f** `5346048c`.
LST est en construction (non livrée).

```text
Tranche : FF (UC : UC-08, UC-36) — commit 29a26eb1 sur 4be1c471 (coordination 1079ea7f fusionnée)
Fichiers : modifiés tests/integration/acces-regeneration.test.ts, tests/integration/acces-acceptation-proposition.test.ts (essais seuls)
Note pour le journal des contrats : aucune. Note pour STATUS : aucune (essais).
Commandes et résultats (ff-rapport.md) : deux fichiers 52/52 (rejoués par la session sur la branche) ; mutation S4 de REGEN et B7
  d'ACCEPT rouges sur le fond ; typecheck, lint:boundaries, lint:overlaps sans erreur ; revue : mineurs de rev-ff.md fermés
Limites : aucune.
```

```text
Tranche : LIRE et LIRE-f (UC : UC-08 M1, E1, UC-36 ; UC08-E1-LIRE, UC08-DESIGNE-LIT, REV-DR-8) — commits 74dfbb7e et 6b25b800
  (copies de 444d36ae et 2301681c ; base : coordination 1079ea7f, avec REGEN-f, ACCEPT, BLANC, PIL-V)
Fichiers : modifiés src/backend/modules/access/service.ts, src/backend/workspace/session.ts (une ligne : target: null dans tout refus
  d'écriture de service), tests/integration/acces-fuites-preparation-divergences.test.ts (Wo), acces-regeneration (Wno),
  acces-acceptation-proposition (Vic), access-review-m2r1 (V5) — annonces P-6 dans lire-rapport.md ; nouveau
  tests/integration/acces-lire-pour-modifier.test.ts
Note pour le journal des contrats : aucun schéma ; toute écriture sur un élément exige sa lecture (items.get, ou meetings.get /
  documents.get selon le trait), décidée avant la capacité ; refus FORBIDDEN readRequired, sans objectId ni contenu ; tout refus
  d'écriture de service a target: null
Note pour STATUS (UC-08) : « pour modifier, il faut voir » tenu sur le poste (appel direct, point (2), écritures de service)
Commandes et résultats : suite complète sur l'assemblage 1079ea7f + LIRE + HIST : 6 177 réussis, 10 échecs d'environnement connus ;
  essais ciblés 991/991 (112 fichiers, relecture) ; e2e 21/21 (constructeur, premier tour) ; typecheck, lint:boundaries,
  lint:overlaps sans erreur ; revue indépendante (rev-lh2.md, rev-hist3.md) : approuvée, 0 bloquant, 0 majeur ; LM4 fermé par LIRE-f
Limites et décisions ouvertes : C-39 (passage C-3 sur session.ts, à inscrire avant l'intégration) ; links.create/delete restent
  « modifier sans voir » jusqu'à la grille (ligne K) ; écritures recordings.* exigent la lecture de la réunion (à écrire dans les
  guides, G4a) ; « voir » compte l'invitation pour PIL-V et REGEN, pas pour LIRE et HIST (à unifier, D-PIL-2)
```

```text
Tranche : HIST et HIST-f (UC : UC-08, UC-36 ; D-SEC-5, B2, REV-IA-3) — commits c4b7c6d1 et 5346048c (copies de 78061ecd et ab1ba4d5)
Fichiers : modifié src/backend/modules/access/service.ts (filterHistoryEvents) ; nouveau tests/integration/acces-historique-lecture.test.ts
Note pour le journal des contrats : aucun schéma ; history.list et GET /v1/history suivent la lecture de chaque élément (liens : les
  deux extrémités ; propositions, réunions et enregistrements, documents) et, pour un compte qui n'administre pas l'espace, les règles
  du Journal (SEC-5 hors projet à l'administrateur seul, motifs de refus neutres, noms de projets non lus neutres)
Note pour STATUS (UC-36) : l'historique suit la grille de lecture comme le Journal ; D-SEC-5 fermé
Commandes et résultats : suite complète (constructeur, sur 6b25b800 + HIST-f) : 6 340 essais, 10 échecs d'environnement connus ;
  essais ciblés 865/865 (94 fichiers) ; deux fichiers d'historique 24/24 rejoués par la session sur la branche ; 41 mutations sur 42
  rouges (L1b équivalente) ; revue indépendante (rev-hist3.md) : approuvée, 0 bloquant, 0 majeur, mineurs fermés par HIST-f
Limites et décisions ouvertes : règles du Journal recopiées dans access/service.ts (port commun D-SEC-4 à décider) ; choix H2
  (l'invitation ne compte pas) à confirmer, et règle 1 du §3.2 à corriger en ce sens ; pil-PIL-V2 (STU-19) peut passer après HIST
```
**G0** : prête ; construite par UC08 (REP §3), avec D1 à D3 ; D1 : option (a), ou (b) sans le passage C-43.
**Note pour la coordination** (C-42) : sans objet (PIL-V intégrée `28891d29`, après BLANC).
**Note pour la coordination** (C-39) : passage C-3 sur `src/backend/workspace/session.ts` pour LIRE (toujours demandé) ; inscription de
LIRE, HIST et LST dans la file d'`access/service.ts` : faite (registre l. 597).
**Note pour la coordination** (C-43) : passage C-3 sur `src/backend/modules/access/index.ts` pour G0 (option (a) de D1).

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

## Annexe — Relecture de la v19.2 (2026-10-25), en résumé

Source : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v19/relecture-v192.md`
(fiche relue à `17835fda`, code identique à `1cbae785`). Constats de la relecture, **non rejoués par cette session**.

- **Verdict : approuvée, avec 3 mineurs** ; ni bloquant ni majeur.
- **N4 corrigé** : `assign`, `unassign`, `createRole({ fromRole })` et la réactivation dans `updateAccount` délèguent sur les droits
  complets (`decisionState()`) ; les lignes citées (2955, 3063-3071, 3186, 3201, 3208, 2220/2228, 2110) sont exactes ; (a) à (d)
  traités, (d) devenu C-42.
- **L'essai et la mutation de G1b peuvent échouer** (sonde `rev192/zz-rev192-n4.test.ts`) : un gestionnaire du groupe `access` sans
  `all` est refusé (FORBIDDEN) pour les quatre gestes quand les permissions enregistrées du rôle sont ses droits complets, et accordé
  pour le même rôle vu par `load()` sans permission avancée (comme le modèle Responsable) : la mutation « `wanted` sur `load()` » est
  détectable.
- **Autres voies de délégation vérifiées** : `deleteRole` refuse un rôle attribué ; `disableTeam` et `setGridLines` exigent `all` ;
  `setRoleGrid` et la conversion G3 passent par `canDelegate` ; `updateRole` ne touche que les permissions avancées ; aucun import de
  rôles hors `backup.restore` (administrateur) ; un rôle reçu par synchronisation n'est pas redécidé, volontairement (le point fait foi
  avec le même code).
- **Mineurs** : m1 (`fromPreset` d'un modèle à grille, « Rétablir le modèle d'origine »), m2 (`creator_role` sans méthode ni garde),
  m3 (désactivation, en-tête) : reportés dans cette version (§8.0).
- **Interdits respectés** : arbre `/dev/shm/rev192` retiré, `git worktree prune` passé, dépôt inchangé.

2026-11-01 — **Annonce d'ORCH (P-6) : passages accordés à F3B-PRET-CONFIRMATION** (D-63, suite de F3 ; D-87 du propriétaire : confirmation avant modification pendant un prêt, message de fin de prêt) pour `src/backend/modules/core/projects.ts` et `phases.ts` (appel du garde seulement) et `src/backend/modules/portfolio/service.ts` (une ligne de libellé), « uniquement » ce que `docs/chantiers/F3B-PRET-CONFIRMATION.md` écrit dans « Fichiers attribués » ; aucune session ne tourne pour UC08.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1b-α** (D-233 ; décision du propriétaire du 2026-11-15, section D-226, point 14, option (c), « en laissant le choix ») pour `src/core/access/catalog.ts` (trois entrées seulement : `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` ; droits `r` et `w`, jamais `always` ; `tests/unit/access.test.ts` non touché) et `src/backend/modules/core/handlers.ts` (file `core/**` de la zone UC08 : trois gestionnaires `workspace.*` seulement, près des `workspace.*` existants), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués ». Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). Se replacent après elle sur `catalog.ts` : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08, ordre interne gardé), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, à leur moment A), les tranches de CF qui s’y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2`. Sur la file `core/**` : les tranches en pause d’UC08 et de SD (`sd-T0n`, `sd-T0j`, `sd-T6r` sur `phases.ts`) ; `uc08-G1c` (retirée, remplacée par P1a, close) : sans objet. Aucune règle de droit n’est changée : ni `permissions.ts`, ni `pilot-rights.tsx`, ni `access/service.ts`.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D233-DISQUE-SANS-LETTRE, étape 1, session 1c** (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») pour `src/core/access/catalog.ts` (seulement les trois entrées déjà annoncées le 2026-11-16 pour D-233, `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount`, qui reçoivent la marque `anyAccount` (lecture d’ORCH de cette réponse, réversible, à confirmer : tout compte actif choisi sur ce poste ; retrait et liste ouverts de même), et une phrase du commentaire du champ `anyAccount` ; jamais `always` : plafond 85 de `tests/unit/access.test.ts` inchangé, fichier non touché), `src/backend/modules/access/service.ts` (seulement un cas `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` dans le `switch` des résultats objets de `filterResult`, l. 1205-1239 à `944221f7`, qui appelle la règle des fichiers sources de `check` (l. 1075-1078), extraite en une seule méthode sans changer son comportement, et leurs importations : le titre d’un document ou le nom d’un modèle n’est rendu qu’au compte que cette règle laisse lire le dossier ; rien d’autre : ni `decide`, ni `filterHistoryEvents`, ni le reste de `check` ; partage accepté avec la branche en pause `claude/chantier-uc08-visibilite`, dont les ajouts à `filterResult` sont des cas du `switch` des listes) et `src/backend/modules/core/handlers.ts` (file `core/**` : les trois mêmes gestionnaires `workspace.*` seulement ; `canAllowMount` retirée), « uniquement » ce que `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` écrit dans « Fichiers attribués », session 1c. La session part de `99f011aa`, en deux parties (serveur, puis écran), et elle est intégrée au même moment C que 1b-α et 1b-β. Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Le chantier en pause « grille des droits » (UC08) n'est pas touché ; access/service.ts : la règle des fichiers sources de check est extraite en une seule méthode, sans changer son comportement, et un cas pour workspace.mounts, workspace.allowMount et workspace.forgetMount est ajouté à filterResult, qui l'appelle (titre d'un document ou nom d'un modèle rendu au seul compte que cette règle laisse lire le dossier), par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). Rangs inchangés : les tranches nommées dans l’annonce du 2026-11-16 (D-233) se replacent après elle ; sur `access/service.ts`, les tranches de la file (`uc08-FRR` et suivantes) se replacent après elle. **Demandes transmises (P-9)** : (1) quand la tranche RO-2 appliquera `partialWriteRule` (`src/core/access/partial-write.ts`, appelée nulle part à `944221f7`), `workspace.allowMount` et `workspace.forgetMount` (réglages du poste, `anyAccount`, D-234) doivent passer pour un compte de portée partielle ; sans exception, sa règle 8 les refuserait par défaut ; (2) une future tranche de filtrage garde ce cas de `filterResult` tel quel, ou le reprend, sans écrire une autre règle pour ces trois méthodes.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D234-IMPORT-DOCUMENT-SANS-LIEN** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 16, option (a)) pour `src/backend/modules/documents/index.ts` (zone SD, file où `uc08-FIP-a` prend son tour : seulement les gestionnaires `documents.importFile` et `documents.importVersion`, et l’importation de la ligne des conversions, l. 16), « uniquement » ce que `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md` écrit dans « Fichiers attribués ». Elle passe avant `uc08-FIP-a`, qui se replace après les deux D234 (précédent D-152) ; le rang de `uc08-FIP-a` reste fixé à son moment A. Sur `src/backend/modules/documents/service.ts` (file « passages d’UC08 »), `uc08-REGEN-P` reste à son tour. Le chantier en pause « grille des droits » (UC08) n’est pas touché : ni `catalog.ts`, ni `access/**`, ni `core/**`. Aucune session ne tourne pour UC08.

2026-11-16 — **Annonce d’ORCH (P-6) : passages accordés à D234-CHANGEMENT-DOSSIER** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 12, option (a)), à l’étape b, pour `docs/guide/08-documents-modeles.md` (file `docs/guide/**` : seulement les points 1 et 3 de la section « Ranger les documents dans un dossier partagé de l’entreprise », l. 338-343), pour `src/backend/modules/documents/index.ts` (file où `uc08-FIP-a` prend son tour : seulement le gestionnaire `documents.setFolder`) et pour `src/backend/modules/documents/service.ts` (file où `uc08-REGEN-P`, et `uc08-FF` si S4 est rouge, prennent leur tour : seulement la méthode publique nouvelle `folderChangeGuard` et une importation de type), « uniquement » ce que `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` écrit dans « Fichiers attribués ». Elle passe avant les tranches en pause de ces files (`uc08-RO-2`, `uc08-RJ`, `uc08-FIP-b`, `uc08-T2b` sur `docs/guide/**` ; `uc08-FIP-a` sur `documents/index.ts` ; `uc08-FF` et `uc08-REGEN-P` sur `documents/service.ts`), qui se replacent après elle (précédent D-152) ; leurs rangs restent fixés à leur moment A. Le chantier en pause « grille des droits » (UC08) n’est pas touché : ni `catalog.ts`, ni `access/**`, ni `core/**`. Aucune session ne tourne pour UC08.

2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D235-MODELE-ANCIEN-FORMAT** (D-235 ; décision du propriétaire, section D-226, point 8, option (a) ; annoncée en section D-234, point 11, renvoi IMP-4 ; moment A lu sur `integ-g48` `23e06b32`) pour `src/backend/modules/documents/index.ts` (file où `uc08-FIP-a` prend son tour : seulement les gestionnaires `documents.importTemplate`, `documents.importTemplateVersion` et `documents.inspectFile`, aucune importation) et pour `src/backend/modules/documents/service.ts` (file où `uc08-REGEN-P`, et `uc08-FF` si S4 est rouge, prennent leur tour : seulement le commentaire de `withChosenSourceCopy`), « uniquement » ce que `docs/chantiers/D235-MODELE-ANCIEN-FORMAT.md` écrit dans « Fichiers attribués ». En parallèle de `D234-CHANGEMENT-DOSSIER` étape b, fonctions disjointes ; elle passe avant les tranches en pause de ces files (`uc08-FIP-a`, `uc08-FF`, `uc08-REGEN-P`), qui se replacent après elle (précédent D-152) ; leurs rangs restent fixés à leur moment A. Le chantier en pause « grille des droits » (UC08) n’est pas touché. Aucune session ne tourne pour UC08.

## Annonce de la coordination — 2026-11-18 (D-253)

pour information : CONN-M365, AP-T15, PLAN-PDF et RES-PERS ajoutent les entrées de leurs méthodes nouvelles à `src/core/access/catalog.ts`, en blocs nommés, **sans groupe nouveau** dans `ACCESS_GROUPS` ; aucun ne touche la grille des droits, en pause.

2026-11-26 — **Annonce d'ORCH (P-6) : passage borné CH-234 de BAO-8** (étape 4d, relance 1 ; demande BAO-8-D24) pour `src/core/access/catalog.ts` **l. 477 seulement**, dans le bloc `// --- BAO-8` (file de `catalog.ts`) : le libellé de `'finance.exportBudget'` devient « Exporter le budget (exige aussi « Lire le budget » ; avec l'historique des dépassements, « Lire l'historique » des lignes) ». **Texte seulement** : ni méthode, ni groupe, ni règle, ni droit changés ; aucune ligne de vos blocs. L'attente de `tests/integration/coord-d268-refus-projet.test.ts` l. 64 (zone COORD) est alignée sous ce passage. *(Orchestrateur, moment A, D-271.)*

2026-11-26 — **Annonce d'ORCH (P-6) : passage borné CH-171 de BAO-8** (seconde moitié du portefeuille, reprise D-271) pour `src/backend/modules/access/service.ts`, **l. 2391 seulement** (sur `77a8e639d`), dans `filterPortfolioOverview` : le champ nouveau `paidOverrunKind` du budget d'une ligne du portefeuille remis à `null` à côté de `alerts: []`, pour un compte qui ne lit pas tous les éléments du projet ; aucune règle ni décision d'accès changée, aucune autre ligne. *(Orchestrateur, moment A, D-271.)*
