> **Proposition de conception, 2026-10-17.** Statut : **non approuvée** : la dernière relecture d'architecte laisse 3 défaut(s) majeur(s), reproduits en annexe. Rien de cette fiche n'est décidé : les décisions
> du propriétaire sont regroupées dans [`DECISIONS_A_PRENDRE.md`](DECISIONS_A_PRENDRE.md). Les chemins `/tmp/…` et
> `/dev/shm/…` cités désignent des sondes de la session de conception, qui ne sont pas conservées.

# Fiche de conception `sync-documents` v7 : documents et pièces synchronisés par empreinte (UC-42, lot C5)

Révisée le 2026-10-17 (nuit) après la relecture d'architecte de la v6 (refus : 1 défaut majeur, 2 mineurs). Lecture
seule sur `claude/cool-curie-c6snmd`. Tête lue : `c502f493` (registre seul depuis `3c425fce`). `src/` et `tests/` sont
identiques à `3c425fce` [V, `git diff --stat 3c425fce c502f493 -- src tests` vide]. Les numéros de ligne du §1.2 valent
pour les deux.

Je n'ai modifié aucun fichier du dépôt. Mes arbres sont tirés par `git archive` (rien n'est écrit dans `.git`), sous
`/dev/shm/sdv8/`, et retirés à la fin (annexe B). J'ai lu, sans rien y écrire, l'état des arbres de travail des chantiers
en cours (`git status`, `git diff`). Sondes, mutation et sorties, hors dépôt :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v8/`.

Marques : **[V]** vérifié (code lu ou essai exécuté, avec sa référence) ; **[D]** décision confirmée du propriétaire
(citée mot pour mot) ; **[C]** choix écrit de la coordination ou d'un chantier (réversible) ; **[H]** hypothèse ;
**[P]** proposition de cette fiche ; **[O]** point ouvert.

**UC visés** : UC-42 (travail d'équipe), UC-27 (versions validées), UC-23 à UC-26 (modèles, fichiers), UC-28
(divergences) ; par T6 : UC-18, UC-21 ; par T6r : UC-09, UC-20 (rôles de projet) ; par T1b : UC-29 (pièces jointes) ;
par T0r : UC-22 (clôture) en équipe.

**Chantiers dont la fiche dépend, non reconçus ici** (registre `REGISTRE_RESPONSABILITES.md`, l. 358-416) :
- `sync-fichiers-hors-portee` (T1) : intégré (`778db792`). `acces-resume-projet` : intégré (`3c425fce`).
- `sync-finance-portefeuille` (T6), **troisième tour** : patch `patches14/sync-finance-portefeuille-t3.patch` (07:30),
  copie identique dans `patches15/interrompu/wf_58980922-ff9-3.patch` [V, `cmp`, v6]. **Quatrième tour en construction**
  dans l'arbre `.claude/worktrees/wf_58980922-ff9-3` (base `882c901e`) : `authority.ts` modifié à 19:43, `finance/service.ts`
  à 19:40, `conflicts.ts` à 19:39 [V, lecture seule]. Ce qu'il change et qui touche cette fiche : §1.2 et §2.17. Je ne
  l'ai pas relancé. Dossiers `/dev/shm/sfp-t4-*` d'une autre session : non lus [O].
- `fuites-preparation-divergences`, troisième tour : `patches14/fuites-preparation-divergences-t3.patch` (07:47) ;
  arbre `wf_3b489709-056-3` (base `be8de3b2`) en cours, `documents/service.ts` modifié à 20:26 [V, lecture seule].
  Touche `access/service.ts`, `documents/service.ts`, `meetings/service.ts`.
- **`realign-magasin-sauvegardes`** = **T1b** de cette fiche (registre, l. 405-410). Patch
  `patches15/realign-magasin-sauvegardes-t1.patch` (20:06) : il retire toujours les contenus du travail non envoyé d'un
  projet perdu et les compte (`contentsUnsentDropped`), écrit comme « comportement provisoire » jusqu'à D-SD-9 [V,
  lecture du patch]. La fiche y renvoie (§2.8, §3.1) et ne le reconçoit pas.
- `fuites-message-fournisseur` (`patches15`) : `providers/**`, sans recouvrement avec cette fiche [V].
- Constat **CS-1** (réalignement à chaque synchronisation d'un poste à copie) : chantier à lancer après T6, sur
  `sync/service.ts`. Il entre dans la suite de ce fichier (§3.2).

---

## 0. En bref

- **Exigences** [D] : R-03 : « les membres d'une équipe doivent travailler sur le même espace depuis plusieurs
  ordinateurs ». UC-42 (révision du 2026-09-27) : « la version diffusée comprend le travail d'équipe (même espace depuis
  plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits) ». UC-27 : « Une version validée demeure
  consultable ; la nouvelle version ne remplace pas silencieusement l'ancienne. » Garde-fou : « Une divergence entre
  sources est visible et arbitrable. Une synchronisation ne choisit pas automatiquement quelle vérité métier écraser. »
- **Point à confirmer** [O] : `docs/STATUS.md:96` range toujours la synchronisation des documents, finances,
  portefeuille, imports et packs parmi les décisions du propriétaire : **D-SD-0**. T6 n'est intégrée qu'après sa réponse,
  ou après une décision de la coordination écrite et présentée comme telle (§3.2).
- **Ce que la v7 change** :
  - **R-ECR-7, écritures refusées et contrôles de l'état** (§2.2). (a) Un contrôle de l'état local est joué **à l'appel
    et au point**, jamais au retour ni chez un poste qui reçoit. Liste par méthode. (b) Aucune écriture refusée au point
    ne reste appliquée sans arbitrage : chaque méthode est rangée « au retour » (α), « recouverte » (β) ou « à
    arbitrer » (γ). Tout refus est présenté.
  - **Publication de modèle** (T4) : elle porte l'état validé (association, correspondances, version de méthode),
    vérifié au point ; chaque poste fige la même ligne ; elle n'est écrite sur son poste qu'au retour. L'abandon d'un
    brouillon aussi.
  - **Preuve** : mutation v7 sur T6 tour 3. Les sondes h2b, h3 et h4 du relecteur, et quatre nouvelles (h4-inv, h7,
    h7b, h1), sont vertes ; six contre-mutations, chacune rouge sur son essai [V, §1.3].
  - **Nouvelle tranche T0r** (K et noyau) : mécanisme commun des écritures refusées, et deux défauts de la tête prouvés
    ici (§1.2, pc1 et pc2). T3 et T4 en dépendent.
  - **Contrat « opération désignée »** (T3) : une méthode locale ne peut pas aujourd'hui produire une opération captée
    par un appel imbriqué [V]. Le contrat est nommé.
  - **T6** : la fiche écrit la propriété dont elle dépend (**CA-14**). La forme L et CA-7 sont écrites sous condition de
    la forme finale de T6.
  - Corrections : **six** lecteurs muets, pas sept ; **forme A** pour une ligne sans métadonnée commune ; trace de C17
    gardée.
- **Décisions du propriétaire** : D-SD-0 à D-SD-13. Complétées : D-SD-9 (document créé puis refusé), D-SD-12 (faits).
- **Découpage** : T1b (chantier), T0, T0k, T0r, T2, T3a, T3+T3v, T3b, T3c, T4, T5, T6, T6r, T7, T8, T9, T10 ; T1
  intégrée. **Sans décision ouverte du propriétaire** : T1b (sous condition, §3.3), T0, T0k, T0r, T2, T3a, T6r, T9.
- **Taille** [H] : 62 à 94 cycles restants, recette Windows et deux PC réels en plus (§6).

---

## 1. État réel vérifié

### 1.1 Textes qui s'appliquent

| Source | Texte | Nature |
|---|---|---|
| R-03 (REP-20260927-2200) | « les membres d'une équipe doivent travailler sur le même espace depuis plusieurs ordinateurs » ; « Conserve l'autonomie hors ligne et la non-dépendance à un abonnement comme principes déjà exprimés » | [D] |
| R-03 (REP-20260927-2203) | « Concevoir comptes, rôles, synchronisation, travail hors ligne et conflits en conséquence » | [D] |
| UC-42, révision du 2026-09-27 | « la version diffusée comprend le travail d'équipe (même espace depuis plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits) » | [D] |
| UC-27 (`USE_CASES.md:50`) | « Une version validée demeure consultable ; la nouvelle version ne remplace pas silencieusement l'ancienne. » ; R-07 : « aucun cycle documentaire imposé (un cycle n'existe que si la méthode en déclare un) » | [D] |
| UC-26 (R-02) | « la modification d'un fichier reste faite dans l'éditeur du poste » | [D] |
| R-14 (`REP-20260927-2150-R-14.md:10`) | « R-14 : restaurer comme copie ; aucune purge automatique sans choix explicite. » La justification (l. 13) parle des sauvegardes : « aucune purge automatique des sauvegardes sans choix explicite » | [D] |
| R-16 | « aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue » | [D] |
| R-48 (`REP-20261004-2330-R-48.md:13`) | Question : « acceptez-vous que le titre et la date soient enregistrés sur les postes de toute l'équipe, cachés à l'écran ? » ; réponse : « Je refuse » ; « chaque poste ne reçoit que les projets qu'il peut lire » | [D] |
| R-48, Q-5 (question de l'ADR-K11 v3, `K-collaboration.md:9616`, présentée le 2026-10-05) | « **Perte d'accès** : acceptez-vous qu'un poste **hors ligne** garde ses copies jusqu'à sa reconnexion ? » ; réponse : « j'accepte » (`REP-20261005-0900-R-48-choix.md:28`) | [D] |
| R-48, Q-16, Q-1, Q-10, Q-14 | « j'accepte ; enregistrements personnels effacés de son ordinateur » ; « non (seulement les membres du projet) » ; « (ii) seulement sa partie, en lecture seule » ; « le compte rendu entier » ; « il voit aussi les décisions et actions créées par la réunion dans le projet » | [D] |
| R-51 (l. 14-15) | « Me suit partout » ; « Proposer, jamais imposer » | [D] |
| CTRL-5 (`CLAUDE.md`, 2026-09-27) | « chaque fonction a un seul responsable, inscrit au registre » | [D] |
| Garde-fous (`ARCHITECTURE_GUARDRAILS.md:19, 21`) | « Une divergence entre sources est visible et arbitrable. Une synchronisation ne choisit pas automatiquement quelle vérité métier écraser. » | [D] |
| `COLLABORATION.md` §5 et §6 « (proposition) » | « une version de document reste en ajout seul » ; « Deux nouvelles versions d'un même document → Deux versions conservées, divergence signalée » ; « la publication d'une version [de méthode] exige la connexion au point » | [C] |
| ADR-K11 v4 §B.5 (`K-collaboration.md:10227-10233`, écrite à 09:19Z, après la réponse) | « des écritures faites hors ligne sur un projet dont l'accès a été retiré ne sont jamais transmises : elles restent au journal, avec leur motif » | [C], lecture de K |
| Règle « le point fait foi » (MC34-M-3 ; ADR-K11 §A.3, `K-collaboration.md:8881-8884`) | « en rejeu reçu (`replaySource === 'received'`), les gestionnaires d'accès (K) ne contrôlent plus l'existence locale d'un projet ou d'un objet cité. Le point l'a déjà fait, avec le même code. » ; « Les contrôles restent entiers à l'origine et au point. » | [C] |
| Rejeu reçu refusé (`K-collaboration.md:4592-4597`) | « consigné `failed`, compté au bilan […] annoncé en tête du journal, avertissement « Écart avec le point » […] Rien n'est corrigé ni renvoyé automatiquement. » | [C] |
| Accord de K sur l'ADR-U1 §5 (`K-collaboration.md:10839-10842`) | « préférences personnelles « dernière écriture acceptée par le point gagne » : **admis**, à condition que `ui.setPreferences` ne contrôle **aucune révision au rejeu** (rejeu identique partout) et que le poste qui perd soit prévenu par la notification de l'option A » | [C] |
| Surface invité (`access/reach.ts:114-122`) | `GUEST_READ_METHODS` comprend `documents.get`, `pathToOpen`, `exportPdf`, `previewPdf`, `previewFile` | [C] |
| Registre (`REGISTRE_RESPONSABILITES.md:359`, commit `0b031dad`) | T1 et T6 lancés comme « tranches sans décision du propriétaire en attente » | [C], classement de la coordination ; il ne cite ni D-SD-0 ni `STATUS.md:96` |
| Registre (l. 405-410, `c502f493`) | `realign-magasin-sauvegardes` : « tranche T1b de la fiche `sync-documents` » ; `sync/realign.ts`, `sync/station.ts`, essais nouveaux ; « pas `sync/service.ts` » | [C] |
| `STATUS.md:96` | Décision listée : « synchronisation des documents, finances, portefeuille, imports et packs ou limite écrite (UC-42) » | [O] |

### 1.2 Ce qui existe (références relues sur `c502f493`)

| Élément | Fichier:ligne | Constat |
|---|---|---|
| Déclaration de Documents | `documents/index.ts:198-207` | Portées seulement ; aucune `replication`. Modèles : portée `workspace` [V] |
| Schéma | `documents/migrations.ts:4-117` | `document_versions` : `UNIQUE (document_id, version)`, `relative_path UNIQUE`, ni mise à jour ni suppression ; version de modèle publiée figée par déclencheur (`:48-53`) ; `document_templates` : `updated_at`, `updated_by` communs à toutes les clés, `archived_at` ; `document_details` : `archived_at`, `archived_by`, aucune colonne `updated_*` [V] |
| **Colonne mixte** | `documents/service.ts:594, 986-987, 1303, 1980-1981` | L'état archivé **est** `archived_at !== null` (modèle `:594`, document `:1303`). La même colonne porte l'heure de l'archivage ; `archived_by` son auteur [V] |
| Numéro de version | `documents/service.ts:1392-1395` | `MAX(version) + 1` lu localement [V] |
| Version validée | `documents/service.ts:1349-1364` | Pour chaque `transitioned` vers « terminé » : version de plus haut numéro dont `created_at <= e.at` [V, sonde S4] |
| Archivage d'un document | `documents/service.ts:1968-1983` | Relit la copie de travail avant sa transaction (`:1972`) ; `assertWritable` (`:1971, 1976`) ; fichier géré exigé (`:1977-1979`) ; **sort tôt sur valeur égale** (`:1980`) ; pose `archived_at`/`archived_by` (`:1981`) [V] |
| Écritures de modèle | `documents/service.ts:880-910, 968-992` | `associateTemplate` sort tôt (`:884`), puis deux contrôles qui ne protègent qu'un changement : modèle de bibliothèque (`:885-887`), versions publiées (`:888-890`). `dissociateTemplate` sort tôt (`:902`), contrôle des versions publiées (`:903-905`). `updateTemplate` : `archived_at` écrit seulement si la valeur change (`:986-987`), sortie (`:990`). Toutes appellent `touchTemplate`, qui écrit `updated_at`/`updated_by` sans condition (`:970-972`) [V] |
| **Contrôles de l'état des modèles** | `documents/service.ts:706-709, 945-952, 1000, 1050-1054, 1089, 1496` | `checkAssociation` lit le catalogue des méthodes (`:706-709`). Nouvelle version : modèle archivé (`:945`), brouillon déjà présent (`:947-949`), format (`:952`). `setBindings` : brouillon exigé (`:1000`). Publication : brouillon (`:1050`), archivé (`:1052`), association (`:1053`), validation des correspondances sur la base locale (`:1054`). Abandon : brouillon (`:1089`), puis fichier retiré du disque (`removeQuietly`). Génération : modèle archivé (`:1496`). `scope` n'est jamais modifié après la création [V, `grep`] |
| Usage à l'écran | `TemplateView.tsx:220, 369, 439, 441, 578, 583` | `setBindings`, `associateTemplate`, `dissociateTemplate`, archiver/restaurer (`updateTemplate`, seul appel), publier, abandonner : tous à l'écran [V, `grep`] |
| Événements des documents | `documents/service.ts:479-481` | `record(…)` n'écrit **aucun `changes`** ; les 10 événements de modèle ont `projectId` nul [V] |
| Heure des écritures | `workspace/session.ts:127-129, 136, 280` | Hors rejeu, `now()` relit l'horloge à chaque appel ; l'heure de l'opération (`at`) est relue après le gestionnaire ; `clockNow()` rend toujours l'horloge. Au rejeu, `now()` rend `at` [V, sonde H4] |
| Méthodes non captées | `core/contracts/capture.ts:55` ; `recordings/index.ts:107` ; `api/dispatcher.ts:66-76, 201, 215, 245` | `sync.*`, `backup.*`, `workspace.*`… : méthodes du poste ; un paramètre chemin local rend la méthode non capturable (`:70`) ; `recordings.*` : déclarées non captées. La raison est posée à l'ouverture de l'opération (`:215`). **Un appel imbriqué non capturable rend ensuite toute l'opération non captée** (`:245`) [V] |
| **Appel imbriqué** | `api/dispatcher.ts:203-206` ; `workspace/session.ts:264-270` ; `sync/service.ts:3548` | Un appel imbriqué **rejoint l'opération de l'appel parent** : une méthode locale (non captée) ne peut pas produire une opération captée par `app.call`. Une transaction n'est signalée à la capture que si elle écrit l'historique ou des lignes. Précédent de K pour une écriture d'arbitrage : `journalResolution` inscrit lui-même l'opération au journal [V] |
| Crochet de capture | `modules/types.ts:200-204` ; `sync/index.ts:401-406` ; `sync/service.ts:576, 1210` | `CaptureHook` : `onTransaction`, `onCallEnd`, aucun `journals`. Le module `sync` journalise si le poste est inscrit, ou si l'espace est d'équipe avec un point (`:1210`) ; `isTeam()` est privée (`:576`). Aucun module ne sait aujourd'hui s'il est capté en équipe [V] |
| Mesures faites avec `now()` | `sync/service.ts:2708` ; `recordings/service.ts:627-628, 759` | Décalage d'horloge mesuré dans `syncNow` ; temps actif et fenêtre de pause d'une capture [V] |
| Historique | `core/migrations.ts:131-144` ; `session.ts:353-372` | `events` ne porte pas l'identifiant de l'opération ; `events` est « reproduit » par le rejeu (`core/index.ts:29`), hors des empreintes (`concordance.ts:37-45`) [V] |
| Portée des événements | `core/index.ts:56` ; `sync/scopes.ts:160` | `events` : portée projet par `project_id` ; une valeur nulle donne la portée espace [V] |
| Rôles de projet | `core/phases.ts:206-207` | Sortie anticipée sur valeur égale ; `role_assignments` écrit par `JSON.stringify` dans l'ordre d'insertion ; aucune colonne `updated_*` [V, sondes H1, H2] |
| Fiche du projet | `core/projects.ts:186-190, 282, 305, 308-316` | `assertWritable` : `FORBIDDEN` « Ce projet est clôturé ou archivé » si le projet n'est pas actif (`:186-190`) ; `requireRev` (`:282`) ; sortie sur valeur égale (`:305`) ; `updated_at`, `updated_by`, `rev + 1` communs (`:308-316`) [V] |
| Objets du noyau | `core/items.ts:195, 263, 329, 384, 404` | `create`, `update`, `transition`, `delete`, `restore` jouent `assertWritable` à chaque exécution, rejeu reçu compris [V] |
| **Refus d'un module au point** | `authority.ts:736-760, 913-932` | Un refus du gestionnaire au rejeu du point donne un conflit seulement par `conflictOfRefusal` : `FORBIDDEN` → « droit retiré », quelle qu'en soit la cause (`:927`) ; `IMMUTABLE` pour `items.*`, `CONFLICT` pour `projects.create` ; **aucun conflit** pour un refus `CONFLICT`, `IMMUTABLE`, `VALIDATION` ou `NOT_FOUND` d'un module [V] |
| Refus reçu par le poste | `sync/service.ts:2748-2752` ; `:3948-3958` | L'opération passe `refused`, motif au journal ; conflit enregistré seulement s'il est fourni. L'écriture reste appliquée sur le poste. « Droit retiré » : choix « prendre acte » seul [V] |
| **Rejeu reçu refusé** | `sync/service.ts:2886-2899, 2943, 3687-3697` | Consigné `failed`, compté (« N reçue(s) non appliquée(s) ici »). La liste du journal, qui nourrit l'avertissement « Écart avec le point », est **filtrée par compte** (B-17) : un échec d'une opération d'un autre compte n'est jamais montré au compte choisi [V, sonde pc2] |
| Analyse C4 du point | `authority.ts:806-835` | Seulement `items.*` et `proposals.create` [V] |
| Événement de transition | `core/items.ts:369` ; `core/proposals.ts:384` | `transitioned` ; `proposals.accept` écrit le même [V] |
| Arbitrage d'un `transition-invalid` | `sync/index.ts:603-622` (MC18-K-3) | Opération renvoyée seule, sans écriture ni événement local [V] |
| Réalignement d'un objet | `sync/index.ts:556-700` ; `sync/service.ts:3254-3270` | « Garder celle du point » : écritures locales non envoyées, objets du noyau seulement (`realignAsPoint` refuse toute autre méthode) [V] |
| Envoi puis tirage | `sync/service.ts:2576` puis `:2826` | L'envoi précède le tirage. Une opération qui attend son contenu retient les suivantes (`:2644-2646`). Une opération trop grosse passe « locale » sans rien retenir (`:2648-2651`) [V] |
| Retour d'une opération du poste | `sync/service.ts:2849` ; `authority.ts:1184` | Le point sert au poste ses propres opérations ; le poste les saute, sauf marque `at-return` [V] |
| Hors de portée | `sync/realign.ts:470-481` ; `sync/service.ts:2510-2519, 2630-2634` | Une opération en attente d'un projet perdu passe `local` / `out-of-scope` ; elle n'est **jamais** renvoyée, même si l'accès revient [V] |
| Échange du réalignement | `sync/realign.ts:916-950` | L'ancienne copie est mise de côté, puis **supprimée entière** après l'échange (`:940`) [V] |
| Réapplication après réalignement | `sync/service.ts:1771-1820` | Rejoue toutes les opérations en attente : nouveaux événements [V] |
| Report du magasin au réalignement | `sync/realign.ts:734-745` ; `sync/station.ts:339-349` | Tous les contenus désignés par une ligne `managedFiles` de la copie d'origine, sans filtre de projet. Défaut [V, sondes de la v5] ; **objet du chantier `realign-magasin-sauvegardes`** |
| Tables propres au poste au réalignement | `sync/realign.ts:560-567` | Ligne d'un projet perdu (`project_id`) non reportée [V] |
| Portée d'une ligne (fil) | `core/sync/protocol.ts:383-388` | `rowScopeSchema` : `workspace`, `project`, `account` seulement [V] |
| Lecteurs de la sorte de portée | voir §2.9 | Admission par **toutes** les portées (`every`) ; **six** lecteurs n'échouent pas au typage si une sorte s'ajoute [V, sonde `grant`] |
| Portée servie | `authority.ts:1176, 1503` ; `sync/service.ts:2255` | `{ accountId, projects }` : aucun droit hors projet [V] |
| Codes des contenus | `core/sync/protocol.ts:79-89` | `no_write_access` existe ; `no_read_access` n'existe pas [V] |
| Lecture d'un contenu | `authority.ts:2003-2026` | Servi à un lecteur du projet s'il est au magasin pour ce projet, qu'une ligne le désigne ou non (`:2026`) [V] |
| Dépôt | `authority.ts:1987` ; `access/service.ts:479` | `PUT` exige `accountWritesProject` [V] |
| Refus au dépôt | `sync/contents.ts:104, 610-619, 640-642` | `401` et `403` lus comme « jeton refusé » [V] |
| Colonne `reason` | `sync/service.ts:566, 1274, 1924, 3052, 3433` | Écrasée par `old-node` ou `not-registered` [V] |
| Relevé hors application | `documents/service.ts:1723-1770` ; `DocumentsTab.tsx:81-89` | Compare à la dernière version ; à chaque retour du focus [V] |
| Résultats documentaires | `contracts/api/documents.ts:693-698, 714, 717, 719` | `generate` → `version: DocumentVersion` ; `syncExternal` → `version: number` [V] |
| `applyDivergence` | `documents/service.ts:2194-2223` | Relit la version, puis `projects.update` ou `items.update` [V] |
| Lecture d'un modèle | `access/catalog.ts:272-273` ; `core/access/decision.ts:150-174, 238` | `getTemplate` en `anyScope` [V] |
| Restauration comme copie | `backup/archive.ts:749-783` ; `sync/service.ts:563-567, 3684` | Opérations « ancien nœud », renvoyables après inscription [V] |
| Invités | `meetings/guests.ts:25-43` ; `authority.ts:2019` | `guestsOf` reçoit l'identifiant de la version, pas du document [V] |
| Bornes | `protocol.ts:76, 141, 171` ; `server.ts:273` ; `sync/service.ts:3790, 2648-2651` | 128 Mio ; ≤ 10 000 ; `entityId` ≤ 64 ; corps 8 Mo ; opération > 4 Mio jamais envoyée [V] |

**Deux défauts de la tête prouvés ici** (code de K et du noyau, sonde `sdv8-tete-projet-clos.test.ts` sur `c502f493`) [V] :
- **pc1** : B change un objet sans tirer ; A clôture le projet et synchronise. Au point, l'écriture de B est refusée
  (`FORBIDDEN` « Ce projet est clôturé ou archivé »). B garde « Titre de B », le point « Préparer le comité »
  (`differingTables` : `items`). Le conflit présenté dit « droit retiré pendant le travail hors ligne » : Lou n'a perdu
  aucun droit. Seul « prendre acte » est offert. Divergence durable.
- **pc2** : A change un objet et synchronise ; B, sans tirer, clôture le projet. La clôture est acceptée au point, après
  la modification de A. Reçue sur B, la modification échoue (`assertWritable`, projet clos **sur B**). Aucun conflit.
  Le journal de B ne la montre pas au compte choisi (Lou : 0 échec listé ; Camille : 1). Divergence durable.
- Ils relèvent de la même classe que le défaut majeur de la relecture (R-ECR-7). Aucun chantier en cours ne les traite.
  Tranche proposée : **T0r** (§3.1).

**État de T6, troisième tour** (patch de 07:30 sur `c502f493`) [V, lecture du patch] :
- `setCapacity` réécrit la ligne à valeur égale avec `latestWrite` (heure, puis nom) et déclare l'écriture sans
  événement par **`noteUnrecordedWrite`** (`core/sync/conflicts.ts`, type `UnrecordedWrite`) ;
- au point, **`supersededEqualWrite`** (`authority.ts`) refuse sans conflit une saisie égale quand un autre nœud a écrit
  une autre valeur de la même clé depuis la base de l'auteur ; **`rememberEntityKeys`** garde les clés d'une écriture
  égale, pour qu'une écriture concurrente suivante de la même clé soit un conflit (essai C16) ;
- la limite générale est écrite dans `analyzeEntityWrite` (colonnes absentes des changements, JSON, heure et auteur) ;
- mode individuel : une ressaisie égale par l'API change heure et auteur (limite écrite par T6).

**État de T6, quatrième tour en construction** (arbre `wf_58980922-ff9-3`, lecture seule, fichiers de 19:12 à 19:43 ;
non relancé, susceptible de changer) [V, lecture] :
- `latestWrite` est retiré de `src` ; à valeur égale, la ligne prend l'heure et l'auteur de la saisie (affectation) ;
- `supersededEqualWrite` refuse une saisie égale dès qu'un autre nœud a écrit **quoi que ce soit** sur l'entité depuis
  la base (`index.rowsFor(w.entityId, op.baseSeq).length`) ;
- **contexte figé** (`pinnedParams`) : le point ajoute à l'opération qu'il distribue les valeurs relues par son rejeu
  (unité et période d'une capacité) ; un poste qui reçoit les reprend telles quelles, sans relire son état. C'est la règle
  R-ECR-7a, appliquée par T6 à ses deux méthodes.

### 1.3 Essais et sondes exécutés pour la v7

Commandes : `npx vitest run <fichiers>` dans chaque arbre, `TMPDIR=/dev/shm/sdv8/tmp`. Sorties :
`…/sondes-sync-documents-v8/resultats.log`.

1. **Reproduction de la relecture** (`t63m` = T6 tour 3 + `mutation_v6.py` + attendu C10 v5) : `rvw8` (h2), (h2b),
   (h3), (h4) rouges, (h1) vert [V]. Les faits sont ceux du relecteur : h2b : B `method_key` vide et `updated_by` Lou,
   point `test.documents` et Camille, version brouillon sur B ; h4 : publication reçue `FAILED` (IMMUTABLE « Ce modèle
   est archivé ») ; h3 : publication reçue `FAILED` (VALIDATION).
2. **Sondes v7** (`sdv8-refus-modeles.test.ts`) sur `t63m` : `6 failed | 1 passed` — (h2b), (h3), (h4), (h4-inv), (h7),
   (h7b) rouges ; (h1) vert. (h7b) montre un défaut de plus : le point publie les correspondances de B (changées et
   valides), A fige les siennes [V].
3. **Mutation R-ECR v7** (`mutation_v7.py` sur `t63m`, arbre `t7`) : `sonde/` (rv7 ×2, sdv6-recr-modeles ×4,
   sdv6-recr-capacites ×5, sdv7 ×4, rvw8 ×5, sdv8 ×7) + fichiers de T6 : `1 failed | 63 passed | 5 expected fail`. Le seul
   rouge est le témoin d'égalité stricte des déclarations (artefact, déjà présent en v6) [V].
4. **Suites voisines sur `t7`** (12 fichiers, dont `documents.test.ts` en mode individuel) : `184 passed | 4 failed`. Les
   4 sont les témoins « module Documents non capté », comme en v6 [V].
5. **Contre-mutations v7**, chacune sur sa copie, sur sdv8 + rvw8 (12 essais) [V] :
   - contrôles de l'état gardés à la réception (`RECV_CHECKS`) : 7 rouges (h2, h2b ×2, h3 ×2, h4 ×2) ;
   - publication sans les correspondances validées (`NO_PIN_BINDINGS`) : h3 ×2 rouges ;
   - publication sans l'association validée (`NO_PIN_ASSOC`) : h2b ×2 rouges ;
   - point qui ne vérifie pas l'état validé (`NO_POINT_EQUAL`) : h7b rouge ;
   - publication appliquée à l'appel (`NO_RETURN_APPLY`) : h4-inv, h7, h7b rouges ;
   - refus non présenté (`NO_REFUSAL_CONFLICT`) : h2b, h3, h4-inv, h7, h7b rouges.
6. **Variante du relecteur** (`supersededEqualWrite` à l'entité, sémantique du quatrième tour de T6) sur `t7` : (h1) ×2
   et (assoc-2) rouges ; C10 ×2 rouges par l'attendu d'auteur de la forme P ; tout le reste vert [V].
7. **C17 sans l'attendu du refus** (mutation v6 `NO_SUPERSEDED`), trace gardée (`c17-sans-refus.log`) : vert quand
   `identical()` suit le tirage de A ; rouge, état transitoire, s'il est contrôlé avant ce tirage [V].
8. **Tête** : pc1 et pc2 rouges (§1.2) [V].
9. **Toujours valables de la v6** (confirmés par la relecture) : T6 tour 3 seul `42 passed | 5 expected fail` ; mutation
   v6 `51 passed` ; huit contre-mutations v6 ; sorte `grant` : 4 lignes en erreur de typage, **6** lecteurs muets.
10. **Branches non intégrées** (24) : aucune n'ajoute `refusedWrite`, `refused-write`, `pinParams`, `pinnedParams`,
    `designate`, `onOwnReturn`, `capturing()`, `journals?`, `rowScopeAdmits`, `grant`, `noteUnrecordedWrite` ni
    `supersededEqualWrite` [V, `git diff HEAD...<branche>`].

Essais des versions précédentes : annexe A.

### 1.4 Branches et arbres non intégrés (procédure P-8)

- `git branch -a --no-merged HEAD` : 24 branches. `coord-csvtail`, `coord-k17`, `mc22-essai` (2026-10-01) touchent
  `sync/{index,service}.ts` ; `mc-essai-88`, `mc-essai-89` touchent `documents/index.ts`. Aucune ne porte une fonction
  de cette fiche (§1.3 point 10). Limite : pas de `git fetch`.
- Arbres de travail : `wf_11fd408f-62e-1` (`realign-magasin-sauvegardes`), `wf_11fd408f-62e-2`
  (`fuites-message-fournisseur`), `wf_58980922-ff9-3` (T6, quatrième tour), `wf_3b489709-056-3`
  (`fuites-preparation-divergences`). Lus sans écriture.
- [O] **CH-40** (registre, l. 444, « accepté ») confie à R, chantier « actif » (l. 75), `finance/service.ts`,
  `portfolio/service.ts`, `core/phases.ts`, `core/history.ts` et `imports/service.ts`. T6 touche les deux premiers ; T6r
  et T0 les deux suivants ; T8 le dernier. La coordination clôt CH-40 ou obtient l'accord de R avant (P-8).
- [O] La ligne `TECH.integrite-audit` (l. 294) donne `workspace/session.ts` à DATA, branche `codex/corrections-access`,
  « en développement ». Cette branche n'existe pas ici [V, `git branch -a`]. À confirmer avant T0.
- [O] `core/items.ts` (T0r) n'a pas de ligne propre au registre [V, `grep`]. La coordination nomme son responsable avant
  T0r (P-8).

### 1.5 Chantiers en construction ou inscrits : conséquences

| Chantier | Périmètre au registre [V] | Conséquence pour cette fiche |
|---|---|---|
| T6, troisième puis quatrième tour | `finance/index.ts`, `portfolio/index.ts`, `sync/{service,index}.ts`, `sync-server/authority.ts`, `core/sync/conflicts.ts`, `ConflictsSection.tsx`, trois témoins, `setCapacity` et son événement, `WorkloadTab.tsx`, `WorkloadPanel.tsx` | Seul responsable de la détection. Ces fichiers lui sont réservés jusqu'à son intégration. La fiche dépend de CA-14 (§2.17) |
| `realign-magasin-sauvegardes` (T1b) | `sync/realign.ts`, `sync/station.ts`, essais | La fiche y renvoie. T2, T3 et T4 attendent son intégration (même fichier, et sinon le magasin garderait aussi versions et modèles d'un projet perdu) |
| `fuites-preparation-divergences`, troisième tour | `access/service.ts` ; `documents.divergences` et `applyDivergence` ; `addAgendaPoint` | T2, T3, T3a et T4 attendent ce chantier (`documents/service.ts`, `access/service.ts`) |
| `fuites-message-fournisseur` | `providers/**` | Aucun recouvrement |
| CS-1 (à lancer après T6) | `sync/service.ts` | Même fichier que T0k, T0r, T3, T3v, T4, T5 : un chantier à la fois (§3.2) |

### 1.6 Ce qui manque face à l'exigence

1. Réplication des documents et des modèles par le canal existant.
2. Numérotation des versions concurrentes ; divergence de deux versions sur la même base.
3. Validation qui converge et couvre ce que le valideur avait reçu.
4. Copie de travail propre au poste, jamais remplacée d'office.
5. Report du travail en attente au réalignement, sans reporter ce qui sort de la portée (T1b), sans perte irréversible
   du travail non envoyé avant D-SD-9.
6. Écritures répliquées d'une ligne existante qui convergent (R-ECR v7), heure d'opération identique partout.
7. Savoir, dans un module, si l'opération est captée en équipe (T0, T0k).
8. **Écriture refusée au point jamais laissée appliquée sans arbitrage ; contrôles de l'état jamais rejoués à la
   réception** (R-ECR-7, T0r, T3, T4).
9. Dépôt d'un écrivain limité.
10. Modèles : clé « espace » au point, lecture et retrait alignés sur la décision d'accès, événements compris ;
    publication figée identique partout.
11. Restauration comme copie et sortie d'équipe avec du travail en attente.
12. Imports, packs, interface : formes rejouables.
13. Une méthode locale qui produit une opération captée (opération désignée).

---

## 2. Conception

### 2.1 Principes [P]

- Le canal `ManagedFiles` / `/v1/contents` est réutilisé. Aucun second canal.
- Les octets ne vont jamais dans une opération. Une opération porte des `fileRef` et des métadonnées.
- Ce qui n'est pas déterministe est calculé à l'origine, puis désigné par une opération captée (§2.4, « opération
  désignée »).
- Jamais d'écrasement d'office : ni d'une copie de travail, ni d'une valeur saisie ailleurs.
- Une opération ne crée pas et n'attend pas à la fois : ce qui s'applique sur le poste et ce qui s'applique au retour
  du point sont deux opérations.
- Un fait qui dépend de l'acceptation du point (numéro de version, validation, publication) n'est écrit sur le poste
  d'origine **qu'au retour de l'opération au tirage**.
- **Un contrôle fondé sur l'état local** (document ou modèle archivé, brouillon, association, projet clôturé…) est joué
  **à l'appel et au point**, jamais au retour ni chez un poste qui reçoit. Là, le point fait foi
  (`replaySource === 'received'`, MC34-M-3 étendue, R-ECR-7a).
- **Aucune écriture refusée par le point ne reste appliquée sur son poste sans arbitrage** ; tout refus est présenté
  (R-ECR-7b).
- **Avant la réponse à D-SD-9**, aucun réalignement n'ajoute de retrait sans retour du travail de ce poste non accepté
  par le point. Ce que la tête retire déjà (copie de travail modifiée, T1) reste retiré et compté (§2.8).
- **Mode individuel** : comportement inchangé, à deux exceptions écrites. (1) T0 : une opération captée garde une seule
  heure, lue la première fois. (2) T6 : une capacité ressaisie à l'identique par l'API met à jour heure et auteur (choix
  de T6). Les modules de documents gardent leur sortie anticipée et leur publication immédiate hors équipe
  (`session.capturing()` faux, T0 et T0k) [V, §1.3 point 4]. Les essais existants restent verts, sauf ceux listés au §3.

### 2.2 Règle R-ECR v7 : écritures répliquées d'une ligne existante [P]

**Constat** [V].
- Le poste d'origine applique son écriture tout de suite. Le point la lui renvoie au tirage (`authority.ts:1184`) ; il
  la saute (`sync/service.ts:2849`). Entre les deux, il rejoue les écritures des autres postes que le point a placées
  **avant** la sienne. L'ordre diffère donc entre l'origine et le point.
- Une écriture refusée par le point reste appliquée sur son poste, jusqu'à ce qu'une écriture reçue la recouvre. Rien
  ne garantit qu'une écriture reçue la recouvre (h2b, pc1).
- Un poste qui reçoit rejoue les contrôles de son propre état : une écriture acceptée au point peut y échouer (h4, h3,
  pc2).
- Une écriture égale ici peut changer la valeur ailleurs : rejouée sur un poste qui a une autre valeur.
- Tout effet qui dépend de l'ordre, de la valeur en place, de l'état local ou d'une écriture refusée diverge.

**Cas prouvés** :

| Cas | Sonde | Tête | T6 tour 3 | R-ECR v6 (mutation v6) | R-ECR v7 (mutation v7) |
|---|---|---|---|---|---|
| (i) Même clé, valeurs différentes, refus au point | C5, H1, sdv6 (i) | rouge (H1) | vert (capacités, H1) | vert | vert |
| (ii) Clés différentes, même ligne, colonne commune | sdv6 (ii) ×2 | sans objet | sans objet pour les capacités | vert ; rouge sans port | vert |
| (ii') Colonne JSON qui réunit des clés (RV1) | H2 | rouge | rouge (`it.fails`) | inchangé : T6r | inchangé : T6r |
| (iii) Même valeur sur deux postes (C10) | C10, H5, sdv6 (iii) | sans objet | vert (capacités) | vert | vert |
| (iii-X) Même archivage sur deux postes | rv7 (iii-arch) | sans objet | — | vert | vert |
| (iv) ABA | C17, sdv6 ABA ×4, sdv7 (iv-arch) | sans objet | vert (capacités) | vert | vert |
| (v) Écriture plus récente du même poste retenue pendant le retour de la précédente | P1, sdv6 « retenue » | — | vert | vert | vert |
| (v-X) Archivage, puis désarchivage retenu | rv7 (v-arch) | — | — | vert | vert |
| (vi) Heure lue deux fois | H4 | rouge (18 sur 60) | rouge (27 sur 60) | T0 | T0 |
| (vii) Écriture égale, puis changement concurrent de la même clé | C16, sdv7 (vii) | — | vert (capacités) | vert | vert |
| (viii) Contrôle qui ne protège qu'un changement, à valeur égale | sdv7 (viii) ×2 | sans objet | — | vert | vert ; rouge sous la règle d'entité de T6 tour 4 (assoc-2) |
| (viii') Écriture égale d'une clé mixte pendant l'écriture d'une autre clé | rvw8 (h1), sdv8 (h1) | — | — | vert | vert ; rouge sous la règle d'entité de T6 tour 4 |
| **(ix) Contrôle de l'état local rejoué à la réception** | rvw8 et sdv8 (h4), (h3), (h2) ; pc2 | rouge (pc2) | — | rouge | vert ; rouge sous `RECV_CHECKS` |
| **(x) Écriture refusée par un contrôle du module, non recouverte** | rvw8 et sdv8 (h2b), (h3) ; pc1 | rouge (pc1) | — | rouge | vert ; rouge sans état validé porté, ou sans refus présenté |
| **(xi) Écriture figée appliquée sur son poste avant le refus** | sdv8 (h4-inv), (h7), (h7b) | — | — | rouge | vert ; rouge sous `NO_RETURN_APPLY` |
| **(xii) État figé différent d'un poste à l'autre** | sdv8 (h7b) | — | — | rouge | vert ; rouge sous `NO_POINT_EQUAL` |

(Les sondes (vii) s'appellent `vi-c16`, les sondes (viii) `assoc-1`, `assoc-2` dans `sdv7-modeles-v6.test.ts`.)

**Responsables** (CTRL-5).
- Détection et arbitrage des écritures concurrentes : T6 seul (registre, ligne `sync-finance-portefeuille`).
- Appel du port au retour : **K, en T3** (`sync/service.ts`), après le commit de contrat de COORD (`onOwnReturn?`).
- `session.capturing()` et `CaptureHook.journals?` : contrat de COORD (T0) ; implémentation par K (T0k).
- **Écritures refusées (R-ECR-7b)** : mécanisme commun de K (T0r : sorte de conflit, appel des ports au point et sur
  le poste) ; contrat des ports par COORD (T0r) ; ports de chaque module par son responsable.
- La règle : COORD, dans `CONTRACTS.md` §9.
- Application dans chaque module : T6 pour `setCapacity` ; FORMATS pour les documents (T3, T4) ; R ou COORD pour
  `core/phases.ts` (T6r) ; responsable du noyau pour `core/items.ts` (T0r) ; U pour l'interface (T9) ; DATA pour les
  imports (T8).

**Règle.** Toute méthode captée qui modifie une ligne existante d'une table répliquée suit R-ECR-0 à R-ECR-7. Les objets
du noyau suivent la machinerie d'objets de K pour R-ECR-1 à R-ECR-4, et R-ECR-7 par T0r.

- **R-ECR-0, heure de l'opération.** Pendant une opération captée, `session.now()` rend une seule heure : celle lue la
  première fois, inscrite comme `at`. Même heure au point et au rejeu (déjà le cas). Faux aujourd'hui (H4). Un appel
  imbriqué non capturable rend l'opération non captée en cours de route (`dispatcher.ts:245`) : l'heure reste figée
  jusque-là, puis `now()` relit l'horloge. C'est sans effet : une opération non captée n'est jamais rejouée. Tranche T0.
- **R-ECR-1, clés déclarées, valeur égale comprise.** Toute clé que l'écriture affecte est déclarée.
  - Écriture qui change au moins une clé : l'événement porte `changes` pour **toutes** les clés affectées ; une clé
    égale y figure avec `before` = `after` (comme l'unité et la période de `setCapacity`).
  - Écriture entièrement égale : aucun événement d'historique. Elle se déclare par `noteUnrecordedWrite` (T6), avec son
    entité et toutes ses clés. C'est la convention du §9 pour une écriture égale sans événement.
  - Raison : au point, `rememberEntityKeys` retient ces clés ; une écriture concurrente suivante de la même clé devient
    un conflit. Sans elle, le poste qui rejoue l'écriture égale y change la valeur, et diverge (cas vii) [V].
  - La détection de T6 s'applique : même clé, valeur différente, écriture concurrente d'un autre nœud → conflit
    présenté (« saisir », « prendre acte »).
- **R-ECR-2, affectation.** Une écriture ne lit pas la ligne pour calculer ce qu'elle écrit, sauf les clés de contexte
  de la règle 2 de T6. Interdits : `rev + 1`, une somme, une fusion. Une colonne JSON qui réunit plusieurs clés est
  écrite sous forme canonique : clés triées. Un compteur n'est permis que sur un objet du noyau. À reprendre par leur
  responsable : `ui_team_templates` (`ui/service.ts:266, 298`, U, avant sa réplication en T9) ;
  `meeting_minutes_drafts` (`meetings/service.ts:1266`, table déjà répliquée ; divergence non sondée ici [H], [O] pour
  C).
- **R-ECR-3, colonnes et formes.** Chaque table range ses colonnes en trois classes, écrites dans sa déclaration :
  - **valeur** : écrite par les seules écritures de sa clé, par affectation. Jamais touchée par le port ;
  - **métadonnée pure** : `updated_at`, `updated_by` communs à la ligne. Écrite par toute écriture de la ligne, valeur
    égale comprise (R-ECR-4) ;
  - **colonne mixte** : sa nullité porte la valeur d'une clé, son contenu une métadonnée de cette clé. Exemple :
    `archived_at` (archivé ⇔ non nul ; heure de l'archivage), avec sa compagne `archived_by`. Écrite à **chaque**
    écriture qui porte la clé, valeur égale comprise : `archived_at` = heure de l'opération pour un archivage, nul pour
    un désarchivage.

  Chaque table suit **une seule** des trois formes suivantes :
  - **Forme A (affectation seule)** : ligne sans métadonnée pure ni colonne mixte. Affectation, clés déclarées (R-ECR-1),
    aucune sortie anticipée en équipe (R-ECR-4) ; ni port ni réécriture de métadonnée. Exemple :
    `project_phases.role_assignments` (T6r, aucune colonne `updated_*`, §1.2).
  - **Forme P (port au retour)**, obligatoire pour une ligne dont les clés sont écrites par des opérations séparées et
    partagent une métadonnée pure ou une colonne mixte (modèles ; documents par choix d'une forme unique du module).
    Affectation partout. Au retour d'une opération sur son poste d'origine, K appelle le port `onOwnReturn` de chaque
    module, à la place de l'opération dans l'ordre du point, dans la transaction du tirage, sans capture ni historique,
    jamais pour une opération reçue ni refusée. Le port :
    - réaffirme les métadonnées pures sans condition, avec `op.at` et `op.accountName` ;
    - réaffirme une colonne mixte **seulement si la ligne porte encore la valeur que l'opération a écrite**, et jamais
      pour la valeur nulle. Pour `archived_at` : `… WHERE id = ? AND archived_at IS NOT NULL` pour un archivage, rien
      pour un désarchivage ;
    - ne touche jamais une colonne de valeur ;
    - pour une méthode « au retour » (R-ECR-5, classe α), écrit l'effet lui-même, avec les valeurs portées par
      l'opération servie par le point.
    Résultat : la dernière écriture retenue par le point, partout. Une écriture refusée ne revient jamais (le port n'est
    pas appelé). Ses colonnes ne sont recouvertes **que dans la classe β** de R-ECR-7b ; sinon elle est α ou γ.
  - **Forme L (celle que T6 intègre)**, admise seulement pour une ligne dont **chaque écriture affecte toutes ses clés
    de valeur** (capacités : capacité, unité, période). Affectation quand la valeur change. À valeur égale : métadonnées
    réécrites (`latestWrite` au tour 3, affectation au tour 4 en construction), `noteUnrecordedWrite`, et refus sans
    conflit par `supersededEqualWrite` au point. Prouvée sur le tour 3 (§1.3 point 9). **Écrite sous condition** : la
    fiche retient la forme que T6 intègre, pourvu qu'elle tienne CA-7 et CA-14 (§2.17).
  - **Jamais deux formes sur une même table.** Un port qui réaffirme et `latestWrite` ne commutent pas (contre-mutation
    v6 `LATEST_KEPT` : C10 « B écrit la première » rouge) [V].
  - **`supersededEqualWrite` et la forme P** [V, §1.3 point 6] : la règle du tour 3 (refus seulement si l'une des clés
    de l'écriture égale a reçu une autre valeur d'un autre nœud) est compatible avec la forme P. La règle d'entité du
    quatrième tour en construction (refus dès qu'un autre nœud a écrit sur l'entité) ne l'est pas : (h1) et (assoc-2)
    rougissent. Une écriture égale de `archived_at` refusée n'est pas recouverte par une écriture de la description.
    La fiche exige donc CA-14 de T6 (§2.17), sans reconcevoir T6. En forme P, la convergence ne dépend pas de ce
    refus : sans lui, C17 donne trois espaces identiques une fois que A a tiré ; contrôlés juste après le cycle de B,
    ils diffèrent encore, état transitoire (`c17-sans-refus.log`) [V].
- **R-ECR-4, aucune sortie anticipée en équipe ; à valeur égale, aucun contrôle de changement.** Quand
  `session.capturing()` est vrai, une écriture égale à la valeur en place écrit quand même ses métadonnées pures et ses
  colonnes mixtes, et se déclare (R-ECR-1). Elle ne joue pas les contrôles qui ne protègent qu'un changement :
  « modèle de bibliothèque » (`documents/service.ts:885-887`) et « versions publiées » (`:888-890`, `:903-905`). Elle
  garde les contrôles du droit et de l'état de l'objet, **à l'appel et au point seulement** (R-ECR-7a). Au point, la
  valeur « égale » est jugée sur l'état du point : une écriture égale à l'origine qui change au point y joue ses
  contrôles. Hors équipe, un module garde sa sortie anticipée. T6 réécrit dans les deux modes (son choix, écrit).
  `capturing()` n'a d'effet qu'après T0k [V, v6, `NO_CAPTURING`].
- **R-ECR-5, ligne figée et effet irréversible.** Une écriture qui fige une ligne (publication d'une version de modèle,
  déclencheur `:48-53`) ou qui retire un fichier du disque (abandon d'un brouillon de modèle) n'est écrite sur son poste
  qu'au retour (`appliedOnReturn`, contrat T3). À l'appel, elle écrit seulement une ligne propre au poste (« en attente
  du point »), pour être captée (`session.ts:264-270`). La publication porte l'état validé (**P-PUB**, §2.9). Une
  seconde publication est refusée au point et n'est appliquée nulle part. Sous D-SD-12 B, la publication est en plus
  refusée hors ligne.
- **R-ECR-6, valeur « dernière écriture acceptée par le point gagne ».** Là où un choix écrit l'admet (préférences,
  ADR-U1 §5), la valeur suit la forme P comme une métadonnée pure, sauf si une écriture plus récente du même poste sur
  la même clé n'est pas encore revenue (elle réaffirmera à son tour ; essai v). À faire confirmer par K et U [C].
- **R-ECR-7, contrôles de l'état et écritures refusées** (nouvelle) :
  - **R-ECR-7a, contrôles de l'état local à l'appel et au point seulement.** Un contrôle qui lit l'état local (autre que
    la forme des paramètres) est joué à l'appel (`replaySource` nul) et au rejeu du point (`'point'`). Il n'est jamais
    joué au retour (port `onOwnReturn`, `onApplied`) ni au rejeu reçu (`'received'`) : le point l'a joué dans son ordre,
    avec le même code. Une garde d'idempotence (« déjà écrit ») reste permise. C'est MC34-M-3 étendue, comme K l'a fait
    pour l'accès (ADR-K11 §A.3) et T6 pour l'unité d'une capacité (contexte figé). Contrôles concernés :

    | Module, méthode | Contrôles de l'état local (à l'appel et au point) |
    |---|---|
    | `documents.setArchived` | projet écrivable (`assertWritable`, `:1971, 1976`) ; fichier géré présent (`:1977-1979`) |
    | `documents.recordVersion` (T3) | projet écrivable ; document non archivé (§2.4) |
    | `documents.create` (T3) | projet écrivable |
    | `generate`, `importVersion`, `syncExternal` (locales) | à l'appel seulement : `assertWritable` (`:1247, 1505, 1627`), modèle archivé (`:1496`) ; l'opération désignée rejoue au point ses propres contrôles |
    | `associateTemplate` | bibliothèque (`:885-887`) ; versions publiées (`:888-890`) ; catalogue des méthodes (`checkAssociation`, `:706-709`) |
    | `dissociateTemplate` | versions publiées (`:903-905`) |
    | `setBindings` | brouillon (`:1000`) |
    | `publishTemplateVersion` | brouillon (`:1050`) ; archivé (`:1052`) ; association (`:1053`) ; validation (`:1054`) ; au point, état validé égal au sien (P-PUB) |
    | `discardTemplateDraft` | brouillon (`:1089`) |
    | `recordTemplateVersion` (T4) | archivé (`:945`) ; brouillon déjà présent (`:947-949`) ; format (`:952`) |
    | Noyau, `items.create/update/transition/delete/restore` (T0r) | projet écrivable (`core/items.ts:195, 263, 329, 384, 404`) |

  - **R-ECR-7b, aucune écriture refusée laissée appliquée sans arbitrage.** Chaque méthode captée est rangée, dans la
    déclaration de son module, dans une classe :
    - **α « au retour »** : rien n'est appliqué sur son poste avant l'acceptation (R-ECR-5) ; une ligne propre au poste
      seulement. Refusée : la ligne en attente garde le motif ; rien à réaligner. Le refus est présenté.
    - **β « recouverte »** : chaque refus possible au point par un contrôle du module a pour cause une opération acceptée
      avant elle, que le poste n'a pas encore reçue (sinon le contrôle de l'appel aurait refusé). Sa réception récrit
      **toutes** les colonnes que l'écriture refusée a écrites (valeur, métadonnée pure, colonne mixte). Le module
      écrit la liste des causes et de l'opération qui recouvre, avec un essai par cause. Le refus est présenté
      (`refused-write`, « prendre acte »).
    - **γ « à arbitrer »** : tout autre refus (droit retiré, projet clôturé, objet supprimé sans recouvrement, création
      refusée). Conflit `refused-write` (ou « droit retiré » pour un droit) présenté à l'auteur, avec « garder celle du
      point » (port `refusedWrites.realign` du module : écrit ici, sans capture, la valeur du point des seules colonnes
      qui portent encore la valeur refusée) et « prendre acte » (valeur gardée, non synchronisée, dite).
    - Un refus pour un droit retiré est toujours γ, quelle que soit la méthode : aucune opération reçue ne le recouvre.

**Formes et classes pour les documents et les modèles** (FORMATS, forme P pour tout le module) :

| Méthode | Clés (R-ECR-1) | Colonnes (R-ECR-3) | Contrôles de changement (R-ECR-4) | Classe et causes de refus (R-ECR-7b) |
|---|---|---|---|---|
| `setArchived` | `archived` | mixtes : `archived_at`, `archived_by` (`document_details`) | aucun ; conservation de la copie à l'appel seulement | γ : projet clôturé ou archivé au point, droit retiré ; « garder celle du point » rétablit `archived_at`/`archived_by` du point [H, essai T3 (22)] |
| `documents.create` | création | — | — | γ : projet clôturé, droit retiré. « Garder celle du point » retire l'objet ici, sauf travail non accepté (mesure provisoire de D-SD-9) |
| `acknowledgeParallel` | ligne d'ajout seul | — | — | γ : droit retiré ; « garder celle du point » retire la ligne ici |
| `recordVersion` | — | — | — | α |
| `updateTemplate` | `name`, `description`, `archived` | pures : `updated_at`, `updated_by` ; mixte : `archived_at` | aucun [V, mutation] | β : modèle supprimé par l'abandon de son seul brouillon (reçu : lignes retirées) [H] ; γ : droit retiré |
| `associateTemplate` | `association` (`method_key` et `type_key` ensemble) | pures | sautés à valeur égale : bibliothèque, versions publiées [V, (viii)] ; `checkAssociation` gardé, à l'appel et au point (catalogue) | β : versions publiées au point (reçue : la publication porte l'association, P-PUB) [H, analogue de h2b] ; bibliothèque : jamais au point seul (`scope` jamais modifié) [V] ; γ : droit retiré |
| `dissociateTemplate` | `association` | pures | sauté à valeur égale : versions publiées | β : versions publiées au point (P-PUB) [V, h2b] ; γ : droit retiré |
| `setBindings` | `versions.<id>.bindings` (ligne de brouillon) | pures du modèle | — | β : version publiée au point (P-PUB porte les correspondances) [V, h3] ; brouillon abandonné au point (reçu : ligne retirée) [H] ; γ : droit retiré |
| `publishTemplateVersion` | `versions.<id>.status`, plus l'état validé déclaré (association, correspondances, version de méthode) | écrite au retour (R-ECR-5) | — | α [V, h4-inv, h7, h7b] |
| `discardTemplateDraft` | `versions.<id>` (retrait) | écrite au retour | — | α ; retrait contre modification : conflit (comme C7 de T6) |
| `createTemplate`, `recordTemplateVersion` (T4) | création | — | — | `createTemplate` γ (droit retiré : « garder celle du point » retire le modèle ici) ; `recordTemplateVersion` α |
| `generate` sur un document existant | `template_id` (`:1527`) | valeur | — | porté par `recordVersion` : α |

Aucune migration n'est nécessaire pour R-ECR-3 et R-ECR-4. R-ECR-5 demande une table propre au poste pour les modèles
(`document_template_pending`, `documents.0007`, T4).

**Essais par tranche** (chacun rouge sans la pièce citée [V, §1.3 point 5 et v6]) :
- (i) même clé, valeurs différentes : conflit présenté, trois espaces identiques. Rouge sans R-ECR-1 ;
- (ii) clés différentes, même ligne, B plus tard puis horloge de B en retard : aucun conflit, trois espaces identiques,
  métadonnées comprises. Rouge sans port (forme P) ;
- (iii) même valeur sur deux postes : aucun conflit, trois espaces identiques. Rouge sans R-ECR-4 ou sans port ;
- (iv) ABA, dans les deux ordres d'heure : trois espaces identiques ;
- (v) écriture plus récente gardée (autre compte) pendant le retour de la précédente : la valeur ne recule jamais. Rouge
  si le port réaffirme une valeur ;
- (vi) horloge réelle, sans horloge à pas : trois espaces identiques, heures de création comprises. Rouge sans T0 ;
- (vii) écriture égale sur A, puis changement de la même clé sur B sans tirer : conflit sur B, trois espaces
  identiques. Rouge si les clés égales ne sont pas déclarées ;
- (viii) pour chaque contrôle de changement : ressaisie égale après un état qui ferait refuser un changement : aucun
  refus, ni à l'appel ni au point. Rouge si le contrôle est joué ;
- (viii') écriture égale d'une colonne mixte pendant l'écriture d'une autre clé de la ligne (h1) : trois espaces
  identiques. Rouge sous la règle d'entité de `supersededEqualWrite` ;
- (ix) pour chaque contrôle de l'état local (R-ECR-7a) : opération acceptée au point avant un changement local qui
  ferait échouer le contrôle chez le poste qui reçoit : appliquée, aucun `receivedFailed`, trois espaces identiques.
  Rouge si le contrôle est joué à la réception ;
- (x) pour chaque cause de refus (R-ECR-7b) : β : trois espaces identiques et refus présenté ; γ : conflit présenté,
  puis trois espaces identiques après « garder celle du point », divergence dite après « prendre acte ». Rouge si le
  refus n'est pas présenté ou pas recouvert ;
- (xi) pour chaque méthode α, dans l'ordre inverse (cause acceptée d'abord) : refusée, rien d'appliqué sur son poste,
  refus présenté, trois espaces identiques. Rouge si l'effet est écrit à l'appel ;
- pour chaque colonne mixte : (iii-X) même valeur sur deux postes et (v-X) valeur suivie de son contraire retenu.

**Preuve** [V, §1.3 points 1 à 6] : `mutation_v6.py` (port, `capturing()`, affectation, modèles répliqués,
`updateTemplate` et `associateTemplate` sous R-ECR v6), puis `mutation_v7.py` :
- versions de modèle répliquées (pour que les empreintes voient les écarts) ;
- R-ECR-7a : contrôles de l'état sautés au rejeu reçu pour `associateTemplate`, `dissociateTemplate`, `setBindings`,
  `discardTemplateDraft` et la publication ;
- P-PUB : la publication porte l'association, les correspondances et la version de méthode validées à l'appel ; le
  point refuse si son état diffère ; un poste qui reçoit les écrit telles quelles ;
- R-ECR-5 : en équipe, la publication est écrite au retour (la mutation touche les métadonnées à l'appel pour être
  captée ; la conception écrit une ligne propre au poste) ;
- R-ECR-7b : refus d'un contrôle du module présenté (la mutation emploie la sorte `reference`, faute de
  `refused-write`).
Les 7 sondes sdv8, les 5 rvw8 et les essais des versions précédentes passent. Chacune des six contre-mutations fait
rougir l'essai annoncé. Non prouvés par la mutation [P] : la classe γ (port `realign`), l'abandon au retour, la
création refusée, l'opération désignée ; essais écrits en T0r, T3 et T4.

**Limites** [P] :
- Forme P : pendant qu'une écriture plus récente du même poste attend (autre compte, contenu), « modifié le / par » et
  « archivé le » de ce poste peuvent montrer l'écriture précédente, jusqu'au retour de la suivante. La valeur ne recule
  jamais (essais v et v-X).
- L'ordre du point fait foi, pas l'horloge : sous horloges décalées, « modifié le » peut reculer.
- Historique (`events`, reproduit, hors empreintes) : à valeur égale, l'historique de B garde sa saisie, celui du point
  la première. [O] pour T6 : limite écrite, ou événement « valeur confirmée » (CA-7).
- Classe α : hors ligne, une publication ou un abandon reste « en attente du point » sur son poste.
- Classe γ, « prendre acte » : la valeur du poste reste, non synchronisée ; la divergence est dite sur le poste.
- Poste d'une version antérieure, sans le port ni R-ECR-7 : ses métadonnées et ses rejeux reçus peuvent diverger (§2.13).

### 2.3 Données [P]

| Donnée | Statut | Portée | Tranche |
|---|---|---|---|
| `document_details` | Répliquée ; `working_path` calculé à l'origine ; `archived_at`/`archived_by` colonnes mixtes | projet | T3 |
| `document_versions` (+ `base_version_id`, `operation_id`, `documents.0005`) | Répliquée ; fichiers gérés (`projectPath`) | projet | T3 |
| `document_version_acks` (nouvelle, `documents.0005`) | Répliquée, ajout seul : `id`, `document_id`, `version_id`, `by`, `at` | projet | T3 |
| `document_validations` (nouvelle, `documents.0006`) | Répliquée, ajout seul, écrite seulement par le port de K : `operation_id` (clé primaire), `document_id`, `version_id`, `state`, `validated_at`, `validated_by` | projet | T3v |
| `document_templates`, `document_template_versions` | Répliquées ; versions = fichiers gérés de clé « espace » ; `archived_at` colonne mixte ; ligne publiée écrite avec l'état validé porté (P-PUB) | `grant` de `documents.getTemplate` (§2.9) | T4 |
| `document_template_pending` (nouvelle, `documents.0007`) | Propre au poste : `operation_id`, `kind` (`publish`, `discard`, `version`), `template_id`, `version_id`, `created_at` ; retirée au retour ou gardée avec le motif d'un refus | — | T4 |
| Événements des modèles (`events`, `entity_kind = 'document_template'`) | Reproduits | même `grant` que les modèles (§2.9) | T4 |
| Copie de travail `files/documents/<id>/<nom>` | Propre au poste, jamais servie, jamais déposée | — | T2 |
| `document_working_copies` (nouvelle, `documents.0004`) | Propre au poste : `document_id`, `project_id`, `file_path`, `base_version_id`, `base_sha256`, `ref_version_id`, `ref_sha256`, `updated_at` | — | T2 |
| `document_texts` (nouvelle, `documents.0004`) | Propre au poste : texte de recherche par version | — | T2 |
| `document_pending_versions` (nouvelle, `documents.0005`, si D-SD-1 A) | Propre au poste : `version_id` futur, `operation_id`, `document_id`, `project_id`, `file_path`, `sha256`, `size`, `base_version_id`, métadonnées, `created_at` | — | T3 |
| `events.operation_id` (nouvelle colonne, migration du noyau) | Reproduite : identifiant de l'opération qui a écrit l'événement | — | T0 |

Une migration par tranche : une migration intégrée est figée (`migrations-frozen`). Les tables propres au poste portent
`project_id` et `file_path` pour la règle du réalignement (`realign.ts:560-567`). `document_template_pending` n'a pas de
projet : au réalignement, ses lignes suivent le verdict `grant` de la copie préparée (T4).

### 2.4 Méthodes : sur le poste et au retour du point [P, selon D-SD-1 A]

| Méthode | Sur le poste, à l'appel | Opération(s) captée(s) | Au point, à la réception, au retour |
|---|---|---|---|
| `documents.importFile` (locale) | Lit, convertit, met au magasin, dépose ; crée la copie ; contrôles de l'état | 1) `documents.create`, appliquée tout de suite ; 2) `documents.recordVersion` (v1), appliquée au retour ; toutes deux **désignées** (ci-dessous) | 1) crée l'objet ; 2) numérote v1 dans l'ordre du point. Refus : `create` γ, `recordVersion` α |
| `documents.generate` (non captée) | Rendu local, dépôt | Nouveau : `create` puis `recordVersion` ; existant : `recordVersion` seule ; désignées | Idem |
| `documents.importVersion`, `syncExternal` (non captées) | Travail local sur la copie, dépôt | `recordVersion` au retour, désignée | Numérotée dans l'ordre du point |
| `documents.applyDivergence` (non captée) | Relit la version, calcule l'écart | `projects.update` ou `items.update`, puis `documents.noteDivergenceApplied` (événement seul), désignées | Rejeu sans lecture de fichier. `items.update` : analyse C4. `projects.update` : `requireRev` au rejeu (`projects.ts:282`), puis détection de T6 |
| `documents.setArchived` | Contrôles de l'état ; conservation de la copie (non captée : `recordVersion` désignée si elle a changé), puis archivage | `setArchived` seule, R-ECR v7 (§2.2, colonnes mixtes) | Au point : contrôles de l'état ; appliquée, ou refusée et présentée (γ). À la réception : écrite sans contrôle de l'état local, jamais de lecture de fichier |
| `documents.acknowledgeParallel` (nouvelle) | Appliquée | Telle quelle (ligne d'ajout seul) | Appliquée ; refus γ |
| `documents.refreshWorkingCopy` (nouvelle, propre au poste) | §2.5 | Aucune | — |
| `documents.adoptPendingVersions` (nouvelle, locale) | §2.11 | Aucune | — |
| Modèles : `importTemplate`, `addFromLibrary`, `copyTemplate`, `importTemplateVersion` | Locales, dépôt, contrôles de l'état | `createTemplate` (appliquée tout de suite), puis `recordTemplateVersion` (au retour, D-SD-12), désignées | Idem ; refus : `createTemplate` γ, `recordTemplateVersion` α |
| `updateTemplate`, `setBindings`, `associateTemplate`, `dissociateTemplate` | Appliquées après les contrôles de l'état | Telles quelles ; R-ECR v7 | Au point : contrôles de l'état ; appliquée, ou refusée et présentée (`refused-write`, β ou γ). À la réception et au retour : aucun contrôle de l'état local |
| `publishTemplateVersion` | Contrôles et validation ; ligne « publication en attente du point » seulement (R-ECR-5) | Telle quelle, avec l'état validé (P-PUB) ; appliquée au retour | Au point : contrôles, état validé égal au sien, validation ; publiée, ou refusée et présentée. Partout ailleurs : l'état porté est écrit tel quel, puis la ligne est figée |
| `discardTemplateDraft` | Ligne « abandon en attente du point » ; brouillon et fichier gardés | Telle quelle ; appliquée au retour | Au point : brouillon exigé ; appliquée, ou refusée et présentée. Au retour et à la réception : ligne et fichier retirés |
| Lectures, aperçus, exports, `pathToOpen`, `divergences`, `search` | — | Jamais | — |

Conséquences :

- **Opération désignée** (contrat nouveau, T3). Une méthode locale (non captée : chemin local, rendu) ne peut pas
  produire une opération captée par un appel imbriqué : celui-ci rejoint l'opération locale (`dispatcher.ts:203-206`)
  et n'est jamais capté [V]. Contrat : `CaptureHook.designate?(session, { method, params, createdIds, changes })`
  (COORD, `types.ts`), implémenté par K (`sync/service.ts`, comme `journalResolution`, `:3548`). La méthode locale
  l'appelle dans la transaction de son écriture locale. K inscrit l'opération au journal (« à envoyer », ou « locale :
  poste non inscrit »), avec ses identifiants créés. Au point et chez un poste qui reçoit, l'opération est rejouée par
  le gestionnaire de `method`. La méthode désignée doit être capturable (aucun chemin local). Hors équipe :
  `designate` absent, rien n'est inscrit.
- **Hors ligne, un document nouveau existe tout de suite** sur son poste, sans version acceptée. `pathToOpen` ouvre la
  copie de travail. Ailleurs : « version en attente sur le poste de X ».
- **À l'appel, `recordVersion` n'écrit que la ligne `document_pending_versions`** et avance la référence de la copie
  (§2.5). Au retour, le gestionnaire écrit `document_versions`, retire la ligne en attente et avance la base.
- **« Appliquée au retour » se déduit de la déclaration** (`appliedOnReturn`), jamais d'une marque posée dans `reason`,
  écrasée par `old-node` et `not-registered` [V]. Au réalignement, une telle opération n'est jamais réappliquée.
- **Retour sauté** (après un réalignement, `createdIds` déjà présents) : K appelle quand même le port `onApplied` ;
  FORMATS retire la ligne en attente et avance base et référence. À l'ouverture, une ligne en attente dont la version
  existe est retirée de même. Même règle pour `document_template_pending`.
- **Ordre sur le poste d'origine.** `setArchived` d'une copie modifiée désigne d'abord `recordVersion` (appliquée au
  retour), puis capte `setArchived` (appliquée tout de suite). Le refus « version reçue sur un document archivé » est
  évalué à l'appel et au point seulement (R-ECR-7a). Au retour et chez un poste qui reçoit, la version acceptée est
  écrite, archivé ou non. Essai T3 (19).
- **Document archivé au point quand la version arrive** : `recordVersion` est refusée au rejeu du point, avec ce motif.
  La version reste en attente sur son poste (α). Jamais une version perdue en silence (aujourd'hui, `syncOne` rend
  `null` sur un document archivé, `service.ts:1758`).
- **Un refus du point** laisse la ligne en attente avec son motif. L'écran lit l'état au journal par `operation_id`.
- Champs portés par `recordVersion`, calculés à l'origine : `fileRef`, `projectId`, `workingName`, `baseVersionId`,
  `stateAtCreation`, note ≤ 2 000. Taille bornée (quelques Kio, loin des 4 Mio de `:2648-2651`) : essai unitaire.
  Identifiants par `session.newEntityId()`. `operation_id` : `callInfo().operationId`, identique partout
  (`dispatcher.ts:212`, `id: replay?.id ?? newId()`) [V].

**Changements de contrat non additifs, assumés** (FORMATS, `contracts/api/documents.ts`, commit de contrat de T3) :
- `documents.generate` : `version: DocumentVersion | null`, plus `pendingVersion: PendingDocumentVersion | null` ;
- `documents.syncExternal` : `version: number | null`, plus `pending: boolean` ;
- appelants à reprendre [V] : `GenerateDialog.tsx:34`, `DocumentView.tsx:237`, `DocumentsTab.tsx:49-50` ; 57 appels de
  `generate` dans 17 fichiers d'essai et 47 de `syncExternal` dans 14, soit 20 fichiers distincts (typage seulement).
- Ajouts : `pathToOpen` gagne `pendingVersionId?`. `previewFile`, `previewPdf` et les exports gardent `version: number`.
- T4 (additif) : `publishTemplateVersion` gagne `methodKey?`, `typeKey?`, `bindings?` (état validé, P-PUB) ;
  `TemplateDetail` gagne `pending: { kind, operationId, refusal }[]`. 36 appels de `publishTemplateVersion` dans 21
  fichiers d'essai [V, `grep`] : inchangés (champs facultatifs, remplis à l'appel).

Sous D-SD-1 B ou C, `generate` et `syncExternal` ne changent pas (§4).

### 2.5 Copie de travail [P]

**Base et référence** (table `document_working_copies`) :
- `base_version_id`, `base_sha256` : la version acceptée d'où vient la copie.
- `ref_version_id`, `ref_sha256` : le dernier contenu enregistré depuis cette copie sur ce poste (base acceptée, ou
  dernière version en attente de ce poste).
- Le relevé et la conservation qui précède `generate`, `importVersion` et `setArchived` comparent la copie à
  `ref_sha256`. Égale : aucune version.
- Une version enregistrée depuis la copie porte `baseVersionId = ref_version_id`. Puis la référence avance sur elle.
- Au retour d'une version de ce poste : `base_version_id` avance sur elle.
- **Mode individuel** : base = référence = dernière version, toujours.

**Version reçue d'un autre poste** : la copie n'est jamais remplacée d'office.
- « En retard » si une version acceptée hors de sa chaîne porte un numéro plus grand que sa base. Le document affiche
  « version N+1 disponible ; votre copie est sur la version N ».
- Action explicite « Mettre à jour ma copie » (`documents.refreshWorkingCopy`). Refusée si la copie diffère de sa
  référence, si un fichier témoin d'ouverture est présent (LibreOffice `.~lock.<nom>#`, Office `~$…`) [H], ou si
  l'écriture échoue.
- Pourquoi jamais d'office : un éditeur qui ne verrouille pas garde N en mémoire ; l'enregistrement suivant effacerait
  N+1 sans signal.

**Copie servie** : jamais. `stationFiles` déclare `document_details.working_path` (ligne répliquée) : le retrait marche
pour toute archive. La migration `documents.0004` remplit `document_working_copies` pour les espaces existants.

**Passage en équipe** : l'archive transmise au point contient les copies du poste [V, `authority.ts:2270-2278`]. Le
point les retire à l'ouverture (T2).

Répartition : T2 pose la table, la base, la référence, le retrait des copies servies, la migration et les textes. T3
ajoute la chaîne des versions en attente, l'état « en retard » et `refreshWorkingCopy`.

### 2.6 Versions : numéro, versions parallèles [P, avec D-SD-1]

- **Numéro (D-SD-1 A recommandée)** : `MAX + 1` dans l'ordre du point ; même numéro partout. Sur le poste d'origine,
  au retour, toutes les versions qui la précèdent au point ont déjà été tirées (tirage dans l'ordre).
- **Versions parallèles** : une version V est parallèle si sa base n'est pas la version numérotée juste avant elle.
  Calcul fait par le module sur des lignes répliquées, identique partout. Aucun changement de protocole.
  - Vue par tout lecteur du document : « v4 créée par Lou depuis v2, en parallèle de v3 (Camille) » ; marque « versions
    parallèles à examiner ».
  - Arbitrage : ouvrir chaque version ; enregistrer une nouvelle version ; « Prendre acte » (`acknowledgeParallel`).
    Aucune fusion de contenu.
- **`stateAtCreation`** : calculé à l'origine, porté par l'opération.
- **Version reçue sans contenu** (`404 unknown_content` ou `410`) : ligne écrite ; « fichier introuvable au point » ;
  fichier posé s'il arrive plus tard (`contents.ts:658-664`).
- **Texte de recherche** : vide dans `content_text` pour les versions synchronisées ; extrait sur chaque poste dans
  `document_texts`.

### 2.7 Validation en équipe : R-VAL v4 [P, avec D-SD-13]

**Défauts constatés** [V] : (a) sur le poste du valideur, « garder la mienne » n'écrit aucun événement local
(`sync/index.ts:603-622`) ; (b) `proposals.accept` écrit le même `transitioned` (`core/proposals.ts:384`) ; (c) le
calcul actuel par `created_at` compte une version arrivée après la validation (S4, rouge à la tête) ; (d) après un retour
au brouillon, la validation refusée compte encore (S3).

**Règle proposée** (D-SD-13 A, recommandée) :

1. **Refus au point.** Le point refuse un passage dans un état de catégorie « terminé » d'un document quand une
   écriture de contenu de ce document, **venue d'un autre nœud**, a été acceptée après la base causale de l'opération
   (`baseSeq`). Quelle que soit la méthode (`items.transition`, `proposals.accept`, opération de service). Conflit
   `transition-invalid`, champs `state` et `version`. Rien n'est appliqué.
2. **Écritures du même nœud** : jamais comptées. Un poste envoie ses opérations dans l'ordre où il les a faites. Une
   opération qui attend son contenu retient les suivantes (`sync/service.ts:2644-2646`) [V]. Une opération passée
   « locale » (trop grosse `:2648-2651`, hors de portée, ancien nœud) ne retient rien : elle n'atteint jamais le point, et
   le calcul local l'exclut (point 6). `recordVersion` ne peut pas dépasser 4 Mio (§2.4). « Enregistrer puis valider »
   ne crée jamais de conflit.
3. **Une validation acceptée couvre la version en place dans l'ordre du point.**
4. **Ligne `document_validations`**, écrite seulement par le port `onApplied` du module, appelé par K, jamais par une
   méthode : au point et sur un poste qui reçoit, dans la transaction du rejeu ; sur le poste d'origine, **au retour de
   l'opération au tirage** (`sync/service.ts:2849`). Jamais à la réponse de l'envoi : l'envoi précède le tirage
   (`:2576`, `:2826`), et les versions du valideur lui-même ne sont écrites qu'à leur retour (D-SD-1 A). Valeurs
   identiques partout : clé primaire = `operation_id` ; `validated_at` = heure de l'opération (R-ECR-0) ;
   `validated_by` = auteur ; `version_id` = version de plus haut numéro dont la ligne précède la validation dans l'ordre
   du point.
5. **Rang local d'une version** : numéro `events.seq` de l'événement écrit dans la transaction qui a inséré sa ligne
   `document_versions`. Sous D-SD-1 A, la ligne d'une version de ce poste n'est écrite qu'au retour : son rang suit
   l'ordre du point. Une version sans événement local (antérieure au passage en équipe) précède tout.
6. **Calcul de « version validée »** (FORMATS, `lastValidation`) : lignes `document_validations`, plus le calcul par
   l'historique en ordre local (rangs du point 5), sans les événements des opérations de ce poste **non appliquées** par
   le point (en attente, locales, refusées, prises d'acte), reconnus par `events.operation_id` (T0). Une réapplication
   après réalignement recrée des événements qui portent le même identifiant : la validation en attente ne compte jamais
   deux fois. Port K `syncFacts.unappliedOwnOps()`.
7. **Sortie d'équipe et adoption** : après `sync.leave` ou une adoption, ces opérations sont « locales » ; leurs
   événements comptent de nouveau, en ordre local. Le document le dit : « validation de vN comptée sur ce poste
   seulement ».
8. **Affichage** : passage de ce poste pas encore revenu → « validation de vN en attente du point ». Refusé →
   « validation non retenue par le point : une version est arrivée d'un autre poste entre-temps ».
9. **Arbitrage**, avec les choix existants de K : « garder la mienne » (MC18-K-3 renvoie le passage, base à jour,
   `sync/service.ts:3576` ; à son retour, la ligne est écrite sur le poste du valideur aussi) ; « garder celle du point »
   (MC16-K-4 : aucune ligne ; l'événement refusé est exclu) ; « prendre acte » (statut du poste gardé, non synchronisé ;
   aucune ligne, partout).
10. **Ordre inverse** (validation acceptée avant la version) : validée = N partout ; N+1 « à examiner » partout.

**Mécanisme** : K1 (point, `authority.ts`, transaction du rejeu) : détection du point 1, avec les notices
`transitioned`, la déclaration `contentWrites` et le journal du point (autres nœuds seulement). K2 (point, poste qui
reçoit, poste d'origine au retour, retour sauté) : appel du port `onApplied`. K3 (poste, `sync/service.ts`) :
`syncFacts.unappliedOwnOps()` et `pointSeqOf(operationId)`. K4 (écran, `ConflictsSection.tsx`) : libellé du champ
`version`. FORMATS : table, port, calcul, affichage.

**Essais** (T3v ; chacun échoue sans la pièce citée) :
- (1) version de B acceptée, puis validation de A hors ligne : conflit chez A ; pour chacun des trois arbitrages, A, B
  et le point identiques sur `lastValidatedVersion`, `awaitingReview` et `document_validations`. Sans K2 au retour,
  « garder la mienne » laisse A sans validation ;
- (2) ordre inverse : validée N partout, N+1 à examiner partout ;
- (3) proposition de transition acceptée en concurrence d'une version : même conflit ;
- (4) « enregistrer puis valider » sans synchroniser entre les deux : aucun conflit ;
- (5) poste qui rejoint après coup : même résultat ;
- (6) réalignement avec une validation en attente : comptée une seule fois, puis la même partout. Rouge sans T0 ;
- (7) `sync.leave` avec une validation en attente : comptée en local, et dit ;
- (8) version **en attente du valideur**, puis validation, envoyées dans le même cycle : sur le poste du valideur,
  `document_validations.version_id` désigne cette version, comme au point. Rouge si la ligne est écrite à la réponse
  d'envoi ;
- (9) mode individuel : essais existants inchangés (`documents.test.ts:300-377`) ; S4 vert.

### 2.8 Réalignement et travail en attente [P, avec D-SD-9]

- **Défaut de la tête** : le report du magasin (`realign.ts:734-745`) lit `designatedContents` sur la copie d'origine
  (`station.ts:339-349`), sans filtre de projet [V, sondes de la v5]. **C'est l'objet du chantier
  `realign-magasin-sauvegardes`** (T1b), en construction. La fiche ne le reconçoit pas. Elle fixe ce qu'elle attend de
  lui pour T2, T3 et T4.
- **Règle attendue du report** (reprise par le patch du chantier, 20:06 [V, lecture]). Un contenu de `files/.contents`
  est reporté s'il est désigné :
  - (a) par une ligne de la copie préparée ;
  - (b) par une ligne de la copie d'origine dont le projet est gardé (`projectColumn` ; une table sans colonne de
    projet ne passe que par (a)) ;
  - (c) par le `fileRef` d'une opération de ce poste encore envoyable (projet gardé, ou projet créé sur ce poste et
    jamais servi).
- **Contenus du travail non envoyé d'un projet perdu** (opération de ce poste passée « hors de votre portée » par ce
  réalignement ou avant). Jusqu'à la réponse à D-SD-9, la fiche propose qu'ils restent dans le magasin de ce poste [P].
  Ils ne sont jamais envoyés : leur opération ne l'est jamais (`sync/service.ts:2510-2519, 2630-2634`) [V]. Le magasin
  d'un poste n'est servi à personne. Ils sont comptés à part au bilan : « N contenu(s) de votre travail non envoyé,
  gardés sur ce poste : accès au projet retiré ».
  - Pourquoi : l'opération reste au journal, mais l'ancienne copie est supprimée entière après l'échange
    (`realign.ts:940`) [V]. Les retirer ici serait une perte sans retour, avant que le propriétaire choisisse. La tête
    les garde aujourd'hui (par l'effet du défaut) : les garder ne crée aucun état nouveau.
  - État du chantier [V, patch de 20:06] : il les retire et les compte (`contentsUnsentDropped`), sous le titre
    « comportement provisoire […] leur sort définitif […] est la décision D-SD-9 du propriétaire ». C'est l'option B de
    D-SD-9, prise avant la réponse. La coordination choisit [C] : (1) le chantier les garde, comme ci-dessus
    (recommandé) ; (2) le propriétaire répond à D-SD-9 avant l'intégration du chantier.
  - Limite écrite [H] : un contenu reçu, puis réutilisé par une écriture de ce poste non envoyée (même empreinte), reste
    aussi. C'est un contenu que la personne a manipulé elle-même.
- **Contenus d'une écriture déjà acceptée par le point**, et orphelins : non reportés, non comptés (essai du chantier).
- **Rien n'est retiré tant que le poste est hors ligne** : le réalignement n'a lieu qu'à une synchronisation (Q-5 [D]).
- **T4** : un contenu de clé « espace » suit la même règle, avec le verdict `grant` de la copie préparée.
- **Lignes `document_pending_versions` d'un projet gardé** : reportées (règle `project_id`/`file_path`,
  `realign.ts:560-567`).
- **Copie de travail modifiée et non enregistrée d'un projet perdu** : T1 (intégré) ne la reporte plus. C'est déjà une
  perte sans retour dans la tête [V, relecture de la v5]. T2 reconduit ce comportement et le compte au bilan : « N
  copie(s) de travail modifiée(s) non reportée(s) : accès au projet retiré ». Le changer avant D-SD-9 serait aussi
  choisir à la place du propriétaire. Fait porté dans D-SD-9.
- **Document créé sur ce poste et refusé par le point** (classe γ, projet clôturé ou droit retiré) : « garder celle du
  point » n'est pas offert tant qu'il porte une copie de travail modifiée ou une version en attente ; il reste sur le
  poste, marqué « non synchronisé ». Même question que D-SD-9 (§4).
- **Choix final** pour ces sortes de travail : **D-SD-9** (T3c).

### 2.9 Modèles [P, avec D-SD-10 et D-SD-12]

- **Clé « espace » au point** (K) : le magasin du point gagne une clé (empreinte, espace). Point ouvert C5 de K
  (`types.ts:493-496`).
- **Portée par la décision d'accès.** Portée de table `{ kind: 'method', method: 'documents.getTemplate' }` (COORD,
  `types.ts`). Elle donne aux lignes une **nouvelle sorte de portée de ligne** `{ kind: 'grant', method }` (K,
  `rowScopeSchema`, `protocol.ts:383-388`). Admission : le compte obtient la décision de cette méthode, cible espace
  (`decide`, `anyScope`). `GET` d'un contenu de clé espace suit la même décision.
  - Pourquoi une sorte nouvelle : traduire la portée en plusieurs portées `account` casserait l'admission, qui exige
    **toutes** les portées d'une opération (`every`, `sync/service.ts:2279`, `authority.ts:1130`) [V].
- **Lecteurs de la sorte de portée**. Une seule fonction d'admission ne remplace pas les lecteurs qui ne décident pas une
  admission. Sonde [V, v6] : avec `grant` ajoutée, le typage échoue à 4 lignes seulement ; **six** lecteurs
  l'ignoreraient en silence.

  | Lecteur | Rôle | Avec `grant` aujourd'hui |
  |---|---|---|
  | `sync/service.ts:2279` | admission au tirage (poste) | erreur de typage |
  | `authority.ts:1130` | admission au tirage (point) | erreur de typage |
  | `authority.ts:1282` | portée d'un objet disparu | erreur de typage |
  | `authority.ts:1444` | clé de regroupement | erreur de typage |
  | `authority.ts:1216` | extension de la portée servie | muet |
  | `authority.ts:1302` | relevé des projets touchés | muet |
  | `authority.ts:2361-2363` | partage projets / comptes de la mémoire de portée | muet |
  | `sync/service.ts:2113-2114` | garde « objet absent » | muet |
  | `sync/realign.ts:198-206` | preuve gardé / perdu | muet |
  | `access/service.ts:395` | rejeu reçu couvert | muet |
  | `sync/scopes.ts:73, 208, 246` | `switch` sur la portée de **table** | à étendre pour `method` |

  Règle : le premier commit de K en T4 réécrit **chaque** lecteur de la sorte de ligne (4 + 6 = 10) en `switch (s.kind)`
  exhaustif, terminé par `assertNever(s)`. Les lecteurs d'admission partagent `rowScopeAdmits(scope, view)`. Les autres
  gardent leur rôle, mais avec le même `switch`. Essai : sur ce commit, ajouter `grant` sans le traiter fait échouer
  `npm run typecheck` aux 10 lecteurs (refaire la sonde). `backup/audit.ts:183` n'en est pas un.
- **Rejeu reçu couvert** : `receivedReplayCovers` couvre aussi une opération de portée `grant` dont la méthode est celle
  de la portée, cible espace.
- **Événements des modèles** : `project_id` nul (`documents/service.ts:479-481`), donc portée espace (`scopes.ts:160`,
  `core/index.ts:56`). Règle : la portée de table de `events` gagne une portée par genre d'entité (COORD, `types.ts` ;
  déclaration dans `core/index.ts`) ; le module documents déclare `document_template` →
  `{ kind: 'method', method: 'documents.getTemplate' }`.
- **Perte du droit** : la portée servie gagne `grants` (`authority.ts:1503`, `:1176` ; `sync/service.ts:2255` ;
  `PullResponseV2.scopeChanged`). Un droit perdu rend `scopeChanged`, puis le réalignement retire les lignes `grant` non
  obtenues (`realign.ts`, preuve `lost`), leurs fichiers (`objectFileDirs` `documents/modeles`, T1), leurs événements et
  leurs contenus du magasin (§2.8). La vue réduite lit `grants` (`sync/reduced.ts`).
- **Espaces déjà en service** : aujourd'hui, les lignes de modèles sont de portée `workspace` (`documents/index.ts:203-204`).
  Une portée servie inscrite avant T4 n'a pas de `grants` : T4 la lit comme « tous les droits », ce qui est vrai de ce
  qui a été remis. Au premier tirage après la mise à jour, un compte sans le droit reçoit `scopeChanged`, puis le
  réalignement retire lignes, fichiers, événements et contenus.
- **Compatibilité** : un poste qui n'annonce pas la capacité ne reçoit jamais une opération de portée `grant` : retenue
  et signalée (précédent `link-end`).
- **Pas de nouveau code `403`** : un compte qui ne lit pas reçoit `404 unknown_content` (`authority.ts:2023`).
- **Dépôt** : `PUT` de clé espace accepté si la décision d'une écriture du groupe `templates` est accordée.
- **R-ECR v7** pour toutes les écritures de modèle (forme P, classes du §2.2). Sous D-SD-12 A, deux versions
  concurrentes d'un même modèle sont « parallèles » selon le §2.6.
- **P-PUB, publication qui porte l'état validé** [P, prouvée par mutation, §1.3] :
  - l'opération distribuée par le point porte l'association (`methodKey`, `typeKey`), les correspondances (`bindings`)
    et la version de méthode (`methodVersion`) que le point a validées ;
  - elles sont égales à celles de l'origine : sinon le point refuse (« l'association ou les correspondances de ce
    modèle ont changé au point depuis votre validation »), refus présenté, rien appliqué sur le poste d'origine (α) ;
  - chaque poste, au retour comme à la réception, écrit ces valeurs par affectation, puis la ligne figée : la même
    ligne partout. Aucun poste ne relit ses correspondances ni son catalogue de méthodes ;
  - **mise en œuvre**, choix technique de K et FORMATS, écrit en tête de T4 [C] : (i) contexte figé du point
    (`pinnedParams`, T6 quatrième tour) si T6 l'intègre : la publication déclare ces clés dans ses `changes`, la
    détection de T6 rend le refus des clés concurrentes (recommandé : un seul mécanisme) ; (ii) sinon, paramètres
    complétés à l'appel (contrat COORD `session.pinParams(patch)`, `call-context.ts` et `session.ts` : ajoute des champs
    déclarés au schéma aux paramètres captés, avant la première transaction, jamais au rejeu) et égalité vérifiée au
    point. La mutation prouve la forme (ii). Les essais sont les mêmes.
- **Modèles `private`** : D-SD-10.

### 2.10 Droits, dépôt, invités [P]

- **Écriture** : contrôlée localement puis au point sous le compte auteur (existant).
- **Dépôt d'un écrivain limité** (T3a) :
  - `PUT` d'un contenu de projet accepté si le compte a au moins une écriture qui atteint le projet :
    `accountWritesInProject` (K, `access/service.ts`), pour ce seul usage.
  - Un `403` de code `no_write_access` n'est plus lu comme « jeton refusé » (`contents.ts:104, 640-642`). Le contenu
    passe « refusé pour ce compte ». Les autres dépôts du cycle continuent.
  - **Risque à trancher par K, choix technique de sécurité** : `GET` sert à tout lecteur du projet un contenu présent au
    magasin pour ce projet, qu'une ligne le désigne ou non (`authority.ts:2026`). Après T3a, un écrivain limité peut
    rendre des octets lisibles par les lecteurs du projet qui connaissent leur empreinte, sans opération acceptée. C'est
    déjà vrai pour un écrivain du projet entier. Bornes : 128 Mio ; orphelins retirés après 7 jours
    (`authority.ts:206-209`). Options de K : (i) admettre ce risque, écrit ; (ii) ne servir qu'un contenu désigné par une
    ligne acceptée (environ +1 cycle). T3a n'est « terminée » qu'avec le choix écrit de K.
- **Lecture** : `GET` aux lecteurs du projet (existant).
- **Copies partielles** (Q-10) : objet copié, sans versions ni fichiers par défaut ; suite selon D-SD-2.
- **Invités** : la surface arbitrée [C] accorde `documents.get` et `pathToOpen` sur un objet produit par la réunion.
  Le fichier n'est pas servi : `guestsOf` reçoit l'identifiant de la version. D-SD-8.
- **Contenu actif** reçu d'un autre membre : D-SD-6 (T3b).
- **Conflit `refused-write`** : `describe`, au point, ne rend les valeurs du point que si le compte auteur lit l'entité
  au point (décision d'accès) ; sinon des champs sans valeur, et « prendre acte » seul (T0r).

### 2.11 Sauvegarde, restauration, sortie d'équipe [P]

- **Sauvegarde d'un poste** : tout `files/`, magasin compris (existant). Les sauvegardes automatiques perdues au
  réalignement relèvent du chantier `realign-magasin-sauvegardes` (R-14).
- **Restauration comme copie** : la copie reste un espace d'équipe ; ses opérations passent « ancien nœud »,
  renvoyables après inscription [V].
- **Adoption** : `documents.adoptPendingVersions` (FORMATS, T3), offerte sans nœud inscrit ou après `sync.leave`.
  Elle numérote les versions en attente à la suite, dans l'ordre de création. Elle neutralise leurs opérations (port K
  `syncFacts.retireAdopted(opIds)`, « locales, adoptées », jamais renvoyables). Jamais automatique. En T4, la même
  adoption applique les publications et abandons de modèle en attente.
- **Restauration sur place** : reprise depuis `last_seq` ; doublons idempotents ; contenus redemandés (existant).
- **Sauvegarde du point** : après une restauration ancienne, les postes redéposent (`contents.ts:568-581`).
- **Intégrité** : `pathToOpen` contrôle l'empreinte (`service.ts:1915-1919`). Preuve en T10.

### 2.12 Contrats partagés : un responsable, un commit en tête de tranche

Chaque tranche ouvre par un commit de contrat seul, par le responsable du contrat, avec ses essais. `types.ts` est à
COORD ; ses commits se suivent, un par tranche.

| Contrat | Responsable | Ajout ou changement | Tranche | Additif ? |
|---|---|---|---|---|
| `workspace/session.ts`, `workspace/call-context.ts` | COORD | Heure d'opération figée pour une opération captée (R-ECR-0) ; `record()` pose `operation_id` ; `session.notify` (ADR-U1 §4.4) ; `session.capturing()` (vrai pendant un rejeu ; sinon opération captée et `captureHook.journals(session)` vrai) | T0 | comportement de `now()` changé dans une opération captée ; reste additif |
| `src/backend/modules/types.ts` | COORD | `CaptureHook.journals?(session): boolean` (absent : faux) | T0 | oui |
| `modules/core/migrations.ts` | COORD | Migration : `events.operation_id` | T0 | oui |
| `sync/index.ts`, `sync/service.ts` | K | Implémentation de `journals` : même condition que `journalTransaction` (`sync/service.ts:1210`), méthode publique | T0k | oui |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.refusedWrites?` : `classOf(method)` (α, β, γ) ; `describe(session, op, error)` au point → entité, projet, champs `{ key, mine, theirs }` ; `realign(session, conflict)` sur le poste, écritures locales sans capture | T0r | oui |
| `src/core/sync/conflicts.ts`, `src/core/sync/protocol.ts`, `src/core/contracts/api/sync.ts` | K | Sorte de conflit `refused-write` (libellé « écriture non retenue par le point »), choix `theirs`, `acknowledge` ; jamais remise à un poste qui n'annonce pas la capacité | T0r | oui (capacité annoncée) |
| `sync-server/authority.ts`, `sync/index.ts`, `sync/service.ts`, `ConflictsSection.tsx` | K | `conflictOfRefusal` appelle `refusedWrites.describe` ; « projet clôturé » distingué de « droit retiré » ; `resolveConflict` appelle `realign` ; échec d'un rejeu reçu signalé au compte choisi [C de K, B-17] | T0r | oui |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.stationFiles` | T2 | oui |
| idem | COORD | `ReplicationDeclaration.onOwnReturn?` (R-ECR-3, forme P) ; `ManagedFilesDeclaration.projectPath?` ; `ReplicationDeclaration.appliedOnReturn?` ; `ReplicationDeclaration.onApplied?` ; `BackendModule.syncFacts?` (`retireAdopted`) ; **`CaptureHook.designate?`** (opération désignée, §2.4) | T3 | oui |
| `sync/service.ts` | K | Implémentation de `designate` (comme `journalResolution`, `:3548`) ; appel de `onOwnReturn` | T3 | oui |
| idem | COORD | `ReplicationDeclaration.contentWrites?` ; `syncFacts.unappliedOwnOps`, `syncFacts.pointSeqOf` | T3v | oui |
| idem | COORD | `TableScope` : `{ kind: 'method', method }` ; portée de table par genre d'entité (pour `events`) | T4 | oui |
| `workspace/call-context.ts`, `workspace/session.ts` | COORD | `session.pinParams(patch)`, seulement si P-PUB suit la mise en œuvre (ii) (§2.9) | T4 | oui |
| `src/backend/modules/core/index.ts` | COORD | Portée des événements de modèle | T4 | oui |
| `src/core/sync/protocol.ts` | K | T3 : capacité `documents-v1`, fonctions annoncées ; T4 : `rowScopeSchema` + `grant`, `scopeChanged.grants`, clé de contenu « espace » | T3, T4 | oui (capacité annoncée) |
| Lecteurs de `RowScope` (§2.9) et `sync/scopes.ts` | K | `switch` exhaustifs, `rowScopeAdmits` | T4 (premier commit) | oui |
| `src/core/sync/conflicts.ts` | K | Champ `version` d'un `transition-invalid` | T3v | oui |
| `noteUnrecordedWrite`, `supersededEqualWrite`, `pinnedParams` | T6 (puis K) | Employés tels quels par les modules ; propriété CA-14 exigée de `supersededEqualWrite` | — | — |
| `src/core/access/catalog.ts` | K | Précisions des nouvelles méthodes `documents.*` | T3, T4 | oui |
| `src/core/contracts/api/documents.ts` | FORMATS | T2 : `workingCopy` ; T3 : `create`, `recordVersion`, `pendingVersions`, `adoptPendingVersions`, `refreshWorkingCopy`, `acknowledgeParallel`, `noteDivergenceApplied`, `pathToOpen.pendingVersionId`, `DocumentVersion.baseVersionId` et `parallelTo`, résultats de `generate` et `syncExternal` ; T3v : `DocumentDetail.validationPending` ; T4 : `createTemplate`, `recordTemplateVersion`, `publishTemplateVersion` (`methodKey?`, `typeKey?`, `bindings?`), `TemplateDetail.pending` | T2 à T4 | **T3 non** sous D-SD-1 A |
| `src/core/contracts/api/imports.ts` | DATA | `imports.apply` | T8 | oui |
| `src/core/contracts/api/packs.ts` | G | `packs.record` | T7 | oui |
| `docs/CONTRACTS.md` §9 | COORD | R-ECR v7 (classes de colonnes, formes A, P et L, convention de l'écriture égale, contrôles de changement, R-ECR-7) ; limites de T6 ; règle du report du magasin (T1b) ; règle de chaque tranche | T6, T0r, T1b puis toutes | — |
| Migrations | FORMATS ; COORD pour le noyau | `documents.0004` (T2), `documents.0005` (T3), `documents.0006` (T3v), `documents.0007` (T4), migration du noyau (T0) | T0, T2, T3, T3v, T4 | figées une fois intégrées |

Implémentations liées : appel de `onOwnReturn` par K dans `sync/service.ts` (T3) ; ports de chaque module en forme P ;
ports `refusedWrites` du noyau (T0r), des documents (T3) et des modèles (T4).

### 2.13 Compatibilité [P]

- Hypothèse écrite [C] (`CONTRACTS.md` §9.2) : postes et point de même version.
- **Point ancien** : le poste lit `/v1/health`. Toute opération de documents reste « en attente : point à mettre à
  jour ». La réaffirmation au retour ne demande rien au point : il sert déjà au poste ses propres opérations
  (`authority.ts:1184`) [V].
- **Poste ancien** face à un point à jour : il n'annonce pas `documents-v1` ; le point retient ses opérations
  `documents.*` et ne lui remet aucune opération de portée `grant`, ni aucun conflit `refused-write`. Les capacités
  suivent la forme de T6, sans port : aucun écart nouveau pour elles.
- T0 : un poste d'avant T0 rejoue avec l'heure de l'opération (déjà le cas) ; seule l'écriture locale change.
- T0r : un poste d'avant T0r garde l'échec d'un rejeu reçu sur un projet clos localement (pc2) ; limite écrite.
- **Espaces d'équipe existants** avec des documents écrits localement : D-SD-4. Modèles déjà remis : §2.9.

### 2.14 Sécurité [P]

- Droits : refus par défaut, contrôle local puis au point (existant). Dépôt : §2.10. Lecture et retrait des modèles :
  §2.9.
- Portée : T1, puis **T1b** (chantier `realign-magasin-sauvegardes`) avant tout ajout de contenus (T3, T4).
- Contenus du travail non envoyé d'un projet perdu : gardés sur le poste, jamais envoyés ni servis, jusqu'à D-SD-9
  (§2.8).
- Données envoyées au point : octets des versions et des modèles ; métadonnées (identifiants, empreinte, taille, nom,
  note, correspondances, valeurs de référence, `stateAtCreation`, `baseVersionId`). Jamais de chemin local ni de secret.
- Imports : fichier source selon D-SD-11.
- Intégrité : empreinte au dépôt, à la réception, avant l'ouverture ; versions en lecture seule.
- Métadonnées déclarées par l'origine : un auteur qui écrit peut les forger, sans droit nouveau (limite écrite).
  L'état validé d'une publication (P-PUB) est vérifié au point contre l'état du point.
- `document_validations` n'est jamais écrite par une méthode.
- Événements des modèles : même portée que les modèles (§2.9). Lecteurs de portée exhaustifs (§2.9).
- R-ECR-7a ne saute que les contrôles de l'**état** au rejeu reçu, jamais un contrôle de droit du poste (le rejeu reçu
  est déjà couvert par `receivedReplayCovers` et la portée servie). `refusedWrites.realign` n'écrit que sur le poste,
  sans capture ni envoi ; `describe` ne rend que ce que le compte auteur lit au point (§2.10).

### 2.15 Limites [P]

- Pas d'édition simultanée ni de fusion de contenu (D-SD-7).
- Espace disque doublé (magasin et `versions/`).
- Coût de `ManagedFiles` à chaque cycle : mesure en T10 [H].
- Une opération > 4 Mio n'est jamais envoyée [V] : borne des imports (D-SD-3).
- Lecteur ONE absent sous Windows : aperçu et texte indisponibles sur ce poste.
- R-ECR v7, forme P : « modifié le / par » et « archivé le » suivent l'ordre du point ; ils peuvent montrer brièvement
  l'écriture précédente du poste (§2.2).
- Une écriture égale en équipe n'écrit rien à l'historique (convention de T6) ; elle change « modifié le / par ».
- T0 : toutes les écritures d'une opération captée longue portent la même heure.
- Classe α : publication et abandon d'un brouillon de modèle « en attente du point » hors ligne.
- Classe γ : après « prendre acte », la valeur du poste reste non synchronisée, dite sur le poste.

### 2.16 Autres modules

| Module | Verdict proposé | Comment | Dépend de |
|---|---|---|---|
| Finance, portefeuille | À synchroniser | T6 (réplication, détection, `setCapacity` en forme L) | D-SD-0 |
| Rôles de projet (`core/phases.ts`) | Convergents | T6r : JSON canonique, compte associé dans les changements, R-ECR-1 et R-ECR-4 ; forme A (aucune métadonnée pure) | CH-40, T0k |
| Objets du noyau (`core/items.ts`) | Convergents face à une clôture | T0r : R-ECR-7a (`assertWritable` à l'appel et au point) ; R-ECR-7b (refus pour projet clôturé présenté et arbitrable) | aucune décision du propriétaire |
| Imports | À synchroniser sous une forme rejouable | `imports.preview` et `execute` locales ; `imports.apply` désignée ; `revert` capté sous R-ECR v7 ; fichier source D-SD-11 ; au-delà de 4 Mio : D-SD-3 | D-SD-0, D-SD-3, D-SD-11 |
| Packs | À synchroniser | `packs.record` captée (≤ 1 Mio) ; même clé et même version des deux côtés → refus présenté | D-SD-0 |
| Interface | À synchroniser | ADR-U1 §4. Préférences : R-ECR-6. `ui_team_templates` : R-ECR-2 (pas de `rev + 1`). À faire confirmer par K et U [C] | aucune décision du propriétaire (R-51 [D]) |
| Réunions (`meeting_minutes_drafts`) | Hors de cette fiche | `rev + 1` contraire à R-ECR-2 ; divergence non sondée [H] ; [O] pour C | — |
| `ui_station_preferences`, `ui_meta`, connecteurs | Propres au poste | Déjà déclarés | — |

### 2.17 Critères d'acceptation de T6 (seul responsable de la détection)

**Modèle adopté** [V, tour 3, 07:30] : détection générique dans la transaction du rejeu au point
(`entityWriteConflict`, `ConcurrencyIndex`) ; opérations d'autres nœuds seulement ; règle pure `analyzeEntityWrite` ;
règle 2 limitée au contexte ; `noteUnrecordedWrite`, `rememberEntityKeys`, `supersededEqualWrite` ; `latestWrite` à
valeur égale ; « saisir », « prendre acte », « renvoyer ma saisie ». **Quatrième tour en construction** [V, lecture,
§1.2] : `latestWrite` retiré, `supersededEqualWrite` à l'entité, contexte figé. La fiche ne reconçoit pas T6 ; elle
écrit les propriétés dont elle dépend.

**Critères** (à recopier par la coordination dans la fiche du chantier, P-9) :

| N° | Critère | Preuve attendue | Lecture du 2026-10-17 (nuit) |
|---|---|---|---|
| CA-1 | Tous les `it()` des fichiers du chantier verts et stables sur l'assemblage (T1 intégrée + T6) | Cinq exécutions de suite sans échec | tour 3 : `37 passed | 5 expected fail` dans ses deux fichiers ; 42 avec les sondes ABA [V, v6] |
| CA-2 | Écriture plus récente du même poste retenue pendant le retour de la précédente : ni retour en arrière, ni conflit avec soi-même | Essai P1 ; rouge sans la garde « autres nœuds » | tour 3 : sonde « retenue » verte [V] |
| CA-3 | `CONTRACTS.md` §9 écrit R-ECR v7 comme contrat des modules (classes de colonnes, formes A, P et L, convention de l'écriture égale, contrôles de changement, R-ECR-7) ; corrige « mêmes valeurs partout » ; écrit les limites (événement sans `changes`, point ancien, poste sans port) | Relecture de §9 | limite générale écrite dans `analyzeEntityWrite` [V] ; §9 à faire |
| CA-4 | Aucune régression des conflits d'objets | Suites `sync-conflicts*`, `sync-*`, `capture-*` vertes | à relancer sur le tour intégré |
| CA-5 | Parcours à l'écran : conflit présenté, « saisir », « prendre acte », « renvoyer » | e2e `sync-capacites.spec.ts` | journal du tour 3 (`sfp-t3r/e2e-final2.log` : 10 passed), non relancé ici |
| CA-6 | Une seule ligne au registre pour cette fonction | Ligne `sync-finance-portefeuille` | tenu [V] |
| **CA-7** (sous condition) | **Forme L, telle que T6 l'intègre**, pour les capacités : même valeur et ABA, finance et portefeuille, dans les deux ordres d'heure : aucun conflit, trois espaces identiques, heure et auteur compris. §9 écrit : forme L réservée à une ligne dont chaque écriture affecte toutes ses clés de valeur ; jamais deux formes sur une table (preuve v6 : `LATEST_KEPT`). Historique à valeur égale : limite écrite ou événement « valeur confirmée » [O] | C10 ×2, C17, C20, sondes ABA ×4 et « retenue » | tour 3 : verts [V] ; tour 4 : non relancé |
| CA-8 | **C11, R6** : ressaisie de la même valeur après « prendre acte », droit rendu : envoyée, trois espaces identiques | C11b en `it` | tour 3 : vert [V] |
| CA-9 | **RV1** : clés différentes sur la même ligne (`phases.assignRole`) | `it.fails` avec limite écrite au §9 ; correctif confié à T6r | tour 3 : `it.fails` ; H2 rouge [V] |
| CA-10 | Heure lue deux fois : limite écrite au §9, renvoi à T0 | §9 ; essai H4 en T0 | tour 3 : 27 sur 60 [V] |
| CA-11 | Audits ouverts (A2, A3 réunions ; A5 références ; A6 compte d'un rôle) : chacun vert, ou `it.fails` avec limite écrite et responsable nommé | §9 et rapport | quatre `it.fails` ; A6 confié à T6r |
| ~~CA-12~~ | **Retiré** (v6) : le port au retour n'est pas demandé à T6. K le construit en T3 | — | — |
| CA-13 | Défauts de la relecture du second tour (S4, S7, S10, MX13, écrans de charge) traités | Relecture du troisième tour | sondes de relecture présentes (`review14-sfp-t3/`), verdict non trouvé [O] |
| **CA-14** (nouveau) | **`supersededEqualWrite` compatible avec la forme P** : il ne refuse une écriture égale que si l'une de **ses clés** a reçu une autre valeur d'un autre nœud depuis la base (règle du tour 3), **ou** il ignore les entités d'une table déclarée en forme P (déclaration du module). §9 l'écrit | (h1) et (assoc-2) rejoués sur la version intégrée de T6, avec la mutation de la fiche ou avec T4 : verts | tour 3 : verts [V] ; sémantique du tour 4 en construction : rouges [V, §1.3 point 6] |

T6 peut être intégrée avant T0 : l'écart H4 existe déjà dans la tête pour toute écriture captée. T6 intégrée seule ne
rouvre pas l'ABA (tour 3 vert [V]). Elle ne rouvre pas (h1) tant que les modèles ne sont pas répliqués : CA-14 conditionne
**T4**, pas l'intégration de T6.

---

## 3. Découpage en tranches

« Terminé » garde le sens de `DELIVERY_PLAN.md` : parcours réel sur l'assemblage, persistance après réouverture,
erreurs principales traitées, `npm run verify`, `npm run lint:overlaps`, `migrations-frozen`, revue indépendante,
statut « intégré ». « Vérifié » seulement après la recette Windows et deux PC réels (CH-V, 12B).

Responsables : K pour `sync/**`, `sync-server/**`, `core/sync/**`, `core/access/catalog.ts`, `access/service.ts` (repris
par COORD quand la coordination conduit le chantier) ; FORMATS pour `documents/**` ; DATA pour `imports/**` ; G pour
`packs/**` ; U pour `ui/**` ; R pour les fichiers de CH-40 tant que R est actif ; responsable du noyau à nommer pour
`core/items.ts` (§1.4) ; COORD pour `types.ts`, `session.ts`, `call-context.ts`, `dispatcher.ts`, `core/migrations.ts`,
`core/index.ts`, `CONTRACTS.md`, `STATUS.md`, registre ; Q et S pour T10. Un seul chantier par fichier à la fois.

### 3.1 Tranches

**T1b — Magasin des contenus au réalignement** = chantier **`realign-magasin-sauvegardes`** (en construction, K repris
par COORD ; périmètre du registre)
- Ce que la fiche attend de lui, en plus de son propre périmètre (sauvegardes automatiques, R-14) : règle (a), (b), (c)
  du §2.8 ; compte au bilan ; §9 de `CONTRACTS.md`.
- Essais attendus : (1) pièce jointe vivante de Beta : contenu retiré après la perte et le réalignement, et à la
  synchronisation suivante (rouge à la tête [V, v5]) ; (2) même contenu joint à Alpha et à Beta : gardé ; (3) pièce jointe
  ajoutée hors ligne sur Alpha, en attente : reportée puis envoyée ; (4) pièce jointe en attente sur Beta : contenu
  **gardé** sur le poste, jamais envoyé, compté à part, opération « hors de votre portée » (rouge si le contenu est
  retiré) — provisoire jusqu'à D-SD-9 ; (5) poste resté hors ligne : contenus présents jusqu'à sa reconnexion (Q-5) ;
  (6) module témoin.
- Terminé quand : (1) à (6) verts sur l'assemblage ; suites `sync-realign*`, `sync-etat-reduit*`, `meetings-*` vertes.
- Dépend de : rien (fichiers libres). Aucune décision du propriétaire, à la condition du §2.8 : si la coordination fait
  retirer les contenus de (4), comme le patch de 20:06, l'intégration attend D-SD-9.

**T0 — Heure d'opération, opération des événements, contrat de capture**
- Contenu :
  - R-ECR-0 borné : pour une opération captée (`op.uncaptured === null`, hors rejeu), l'heure lue la première fois est
    rendue par `now()` ensuite et inscrite comme `at`. Après un appel imbriqué non capturable (`dispatcher.ts:245`),
    `now()` relit l'horloge ; l'opération n'est plus rejouée. Méthodes du poste et non captées gardent l'horloge.
    `clockNow()` inchangé ;
  - `events.operation_id` posé par `record()` ;
  - `session.notify` (ADR-U1 §4.4, option A) ;
  - contrat `session.capturing()` et `CaptureHook.journals?` ; tant que T0k n'est pas intégrée, `capturing()` est faux
    hors rejeu : aucun changement de comportement.
- Fichiers : COORD : `src/backend/workspace/call-context.ts`, `src/backend/workspace/session.ts`,
  `src/backend/modules/types.ts` (`CaptureHook`), `src/backend/modules/core/migrations.ts` (migration nouvelle),
  `src/backend/modules/core/history.ts` (lecture du champ, sous réserve de CH-40).
- Essais nouveaux : (1) H4 (60 objets, horloge réelle : aucun écart ; rouge aujourd'hui, 18 sur 60 [V]) ; (2)
  `sync.syncNow` avec une horloge qui avance pendant le cycle : décalage mesuré à la fin de l'envoi (rouge si l'heure de
  `syncNow` est figée) ; (3) capture en pause : fenêtre et temps actif inchangés ; (4) opération captée à deux
  transactions : même heure partout ; (5) opération qui appelle en imbriqué une méthode non capturable : heure figée
  avant l'appel, horloge après, opération jamais envoyée ; (6) même `operation_id` sur l'événement à l'origine, au point
  et après réapplication ; (7) `notify` ; (8) `capturing()` vrai pendant un rejeu, faux hors rejeu sans `journals` ;
  (9) mode individuel : suites existantes vertes.
- Terminé quand : H4 vert sur l'assemblage, (2) à (9) verts.
- Dépend de : confirmations P-8 (§1.4 : `TECH.integrite-audit`, CH-40). Aucune décision du propriétaire.

**T0k — Implémentation de `CaptureHook.journals`** (K)
- Contenu : `journals(session)` rend la condition de `journalTransaction` (poste inscrit, ou espace d'équipe avec un
  point ; `sync/service.ts:1210`), par une méthode publique du service.
- Fichiers : K : `src/backend/modules/sync/index.ts` (crochet), `src/backend/modules/sync/service.ts` (méthode).
- Essais : poste inscrit : `capturing()` vrai dans une opération captée, faux dans `sync.syncNow` et `recordings.*` ;
  espace individuel : faux ; espace d'équipe non inscrit avec un point : vrai ; session fermée : faux. Essai témoin de
  bout en bout : écriture égale captée en équipe (rouge sans T0k [V, v6, `NO_CAPTURING`]).
- Terminé quand : essais verts ; suites `capture-*`, `sync-replication*` vertes.
- Dépend de : T0 (contrat) ; T6 intégrée (mêmes fichiers) ; ordre avec T0r et CS-1 sur `sync/service.ts`, fixé par la
  coordination. Aucune décision du propriétaire.

**T0r — Écritures refusées et rejeu reçu : mécanisme commun et noyau** (nouvelle ; K, COORD, responsable du noyau)
- Contenu :
  - contrat `ReplicationDeclaration.refusedWrites?` (COORD) ;
  - sorte `refused-write`, appel de `describe` au point par `conflictOfRefusal`, appel de `realign` par
    `resolveConflict`, « projet clôturé » distingué de « droit retiré » (K ; le moyen, code ou détail, est le choix de
    K [C]) ;
  - noyau : `assertWritable` joué à l'appel et au point seulement dans `items.*` (R-ECR-7a) ; port `refusedWrites` des
    objets (« garder celle du point » pour un objet d'un projet clôturé au point, écrit comme la réception) ;
  - échec d'un rejeu reçu signalé au compte choisi sur le poste, même s'il n'en est pas l'auteur : au moins le nombre et
    l'objet, sans le détail d'un autre compte si B-17 l'exige [C de K].
- Fichiers : COORD : `src/backend/modules/types.ts` ; K : `src/core/sync/conflicts.ts`, `src/core/sync/protocol.ts`,
  `src/core/contracts/api/sync.ts`, `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/index.ts`,
  `src/backend/modules/sync/service.ts`, `src/renderer/features/sync/ConflictsSection.tsx`,
  `src/renderer/features/sync/ReceivedDivergence.tsx` ; responsable du noyau : `src/backend/modules/core/items.ts`.
- Essais nouveaux : (pc1) B change un objet sans tirer, A clôture : conflit présenté « projet clôturé au point »,
  « garder celle du point » → trois espaces identiques ; « prendre acte » → divergence dite (rouge à la tête [V]) ;
  (pc2) A change un objet, B clôture sans tirer : modification appliquée sur B, aucun `receivedFailed`, trois espaces
  identiques (rouge à la tête [V]) ; (pc3) échec d'un rejeu reçu d'un autre compte : signalé au compte choisi ; (pc4)
  module témoin avec `refusedWrites` : chaque classe α, β, γ ; (pc5) poste sans la capacité : aucun conflit
  `refused-write` remis ; suites `sync-conflicts*` vertes.
- Terminé quand : (pc1) à (pc5) verts sur l'assemblage ; aucune régression des suites `sync-*`, `items*`, `projects*`.
- Dépend de : T6 intégrée (mêmes fichiers) ; ordre avec T0k et CS-1 ; nomination du responsable de `core/items.ts`
  (P-8). Aucune décision du propriétaire.

**T1** — Fichiers hors portée retirés des états réduits, réalignés et rejoints. **Intégré** (`778db792`).

**T6** (quatrième tour en construction) — Capacités répliquées et détection des écritures concurrentes. Périmètre du
registre. Terminé : CA-1 à CA-11 et CA-13 (§2.17). CA-14 avant T4. Dépend : D-SD-0 pour l'intégration (§3.2 étape 3) ;
CH-40 pour `{finance,portfolio}/service.ts`.

**T6r — Rôles de projet convergents**
- Contenu : RV1 (JSON canonique de `role_assignments`, R-ECR-2) ; A6 (`roles.<clé>.accountId` dans les changements de
  `phases.assignRole`) ; R-ECR-1 (écriture égale déclarée par `noteUnrecordedWrite`) ; R-ECR-4 (pas de sortie anticipée
  quand `capturing()`, `phases.ts:206`) ; forme A.
- Fichiers : R (ou COORD si R est clos) : `src/backend/modules/core/phases.ts` ; essais RV1 et A6 de
  `tests/integration/sync-capacites-equipe.test.ts` passés de `it.fails` à `it`.
- Essais : RV1, A6 ; H1, H2 ; « prendre acte » puis ressaisie du même rôle : captée ; écriture égale de A, puis autre
  personne sur B sans tirer : conflit sur B (cas vii) ; mode individuel : sortie anticipée gardée.
- Terminé quand : RV1 et A6 verts sur l'assemblage ; essais `phases*` verts.
- Dépend : T6 intégrée (même fichier d'essai) ; **T0 et T0k** (`capturing()`) ; CH-40. Aucune décision du propriétaire.

**T2 — Copie de travail propre au poste**
- Contenu : base et référence ; relevé contre la référence ; `document_texts` ; retrait des copies servies et à
  l'ouverture du point ; migration avec remplissage ; projet perdu reconduit et compté.
- Fichiers : COORD : `types.ts` (`stationFiles`) ; FORMATS : `documents/{service,team,migrations,index}.ts` (`team.ts`
  nouveau), `contracts/api/documents.ts` (additif), `DocumentsTab.tsx`, `DocumentView.tsx` ; K :
  `sync/{station,reduced,realign}.ts`.
- Essais : (1) copie modifiée absente du point et de l'état initial, recréée chez le poste qui rejoint ; (2) archive
  antérieure à `0004` : copie retirée ; (3) espace migré : lignes remplies, relevé inchangé ; (4) texte de recherche
  après redémarrage ; (5) réalignement : copie d'un projet gardé reportée, d'un projet perdu comptée.
- Terminé : mode individuel identique ; parcours prouvé.
- Dépend : T1b intégrée (`realign.ts`, `station.ts`) ; `fuites-preparation-divergences` (`documents/service.ts`).

**T3a — Dépôt d'un écrivain limité**
- Fichiers : K : `access/service.ts` (`accountWritesInProject`), `sync-server/authority.ts` (ligne du `PUT`),
  `sync/contents.ts`.
- Essais : écrivain limité au type `note` dépose (200) ; un `403 no_write_access` ne bloque pas les autres dépôts ;
  pièce jointe d'un écrivain limité ; selon le choix de K, contenu non désigné lu ou refusé.
- Terminé : sonde S2 de la v2 devenue essai vert ; choix de K écrit (§2.10).
- Dépend : `fuites-preparation-divergences` ; T6 et T0r (`authority.ts`).

**T3 — Documents de projet synchronisés** (jamais intégrée sans T3v)
- Contenu : `replication`, `create`, `recordVersion`, versions en attente et chaîne, `appliedOnReturn`, retour sauté
  (`onApplied`), **opération désignée** (contrat et implémentation), versions parallèles et prises d'acte, contenus
  reportés (§2.8 (c)), adoption, version sans contenu, `applyDivergence` rejouable, **appel du port `onOwnReturn` par
  K** (forme P), archivage sous R-ECR v7 (colonnes mixtes, contrôles de l'état à l'appel et au point, classe γ),
  `refusedWrites` des documents, refus « document archivé » à l'appel et au point seulement, `refreshWorkingCopy`.
- Fichiers : COORD : `types.ts` ; K : `core/sync/protocol.ts`, `core/access/catalog.ts`,
  `sync/{contents,service,realign}.ts`, `sync-server/authority.ts` ; FORMATS : `documents/**`,
  `contracts/api/documents.ts` (non additif), `renderer/features/documents/**`.
- Essais existants : 20 fichiers d'essai de `generate` et `syncExternal` (typage).
- Essais nouveaux (deux postes, un point réel) : (1) A génère, B retrouve objet, version, fichier ; (2) B relève, A
  reçoit v2, copie non remplacée ; (3) hors ligne des deux côtés : v3 et v4 identiques partout, v4 parallèle partout ;
  (4) droit retiré : en attente avec motif ; (5) lecteur d'un autre projet : 404 ; (6) redémarrage avec version en
  attente ; (7) point ou poste ancien ; (8) gain et perte de portée avec version en attente ; (9) éditeur qui ne
  verrouille pas ; (10) document nouveau hors ligne ; (11) version reçue sans contenu ; (12) restauration comme copie,
  adoption, inscription : aucun renvoi ; (13) trois retours du focus : une seule version en attente ; (14) R-ECR (i) à
  (viii) sur `setArchived`, plus (iii-X) archivage du même document sur deux postes et (v-X) archivage puis
  désarchivage retenu, `archived_at`/`archived_by` compris ; (15) `applyDivergence` rejouée : même valeur ; (16)
  réalignement entre acceptation et tirage : ligne en attente retirée, base avancée ; (17) archivage sur A, nouvelle
  version sur B : version refusée au point avec motif, gardée en attente ; (18) taille maximale d'une opération
  `recordVersion` < 4 Mio ; (19) archivage d'une copie modifiée, un seul poste qui écrit : A, B et le point identiques ;
  (20) perte de projet : contenus des versions du projet perdu retirés du magasin, sauf ceux désignés par une ligne
  gardée ou par une écriture non envoyée (§2.8) ; (21) port : appelé une fois par opération de ce poste revenue, à sa
  place, dans la transaction du tirage ; jamais pour une opération reçue ni refusée (essai unitaire de K) ; **(22)
  [H] B archive un document sans tirer, A clôture le projet : archivage refusé au point, conflit `refused-write` sur B ;
  « garder celle du point » → trois espaces identiques ; « prendre acte » → divergence dite. Rouge sans T0r et le port
  des documents** ; **(23) (ix) A enregistre une version (acceptée), B archive le document sans tirer : la version reçue
  est écrite sur B, archivé ou non, aucun `receivedFailed`** ; **(24) document créé hors ligne, refusé (projet clôturé)
  : conflit présenté ; « garder celle du point » absent tant que la copie de travail est modifiée (mesure provisoire de
  D-SD-9)** ; **(25) opération désignée : `importFile` en équipe inscrit `documents.create` puis
  `documents.recordVersion`, rejouées au point avec les mêmes identifiants. Rouge si elles sont produites par un appel
  imbriqué**. E2e : version de A ouvrable sur B.
- Terminé : critère C5 satisfait sur l'assemblage sous Linux, **avec T3v intégrée dans le même moment**.
- Dépend : T0, T0k, T0r, T1b, T2, T3a, T6 ; D-SD-0, D-SD-1, D-SD-13.

**T3v — Validation en équipe (R-VAL v4)**
- Fichiers : COORD : `types.ts` ; K : `sync-server/authority.ts` (K1, K2), `sync/service.ts` (K2, K3),
  `core/sync/conflicts.ts`, `ConflictsSection.tsx` (K4) ; FORMATS : `documents/{service,migrations,index}.ts`,
  `DocumentView.tsx`, `contracts/api/documents.ts` (additif).
- Essais : §2.7, (1) à (9).
- Terminé : A, B et point identiques après chacun des trois arbitrages ; S4 vert ; intégrée avec T3.
- Dépend : T3 (développée après, intégrée ensemble) ; T0 ; D-SD-13.

**T3b — Avertissement de contenu actif reçu**
- Fichiers : FORMATS : `documents/service.ts`, `DocumentView.tsx`.
- Essai : version à macros de A ouverte sur B : avertissement avant la première ouverture.
- Terminé : parcours prouvé sur l'assemblage, selon D-SD-6.
- Dépend : T3+T3v ; D-SD-6.

**T3c — Travail non accepté par le point**
- Fichiers : K : `sync/realign.ts` ; FORMATS : écran, port `refusedWrites` des documents (cas « créé puis refusé »).
- Essai : perte de portée avec copie modifiée, version en attente et pièce jointe en attente ; document créé puis refusé
  (projet clôturé) : comportement de D-SD-9 ; les comptes de T1b et T2 restent justes ; en ligne et hors ligne.
- Terminé : comportement décidé, prouvé en ligne et hors ligne.
- Dépend : T3+T3v ; D-SD-9 ; ordre sur `realign.ts` avec T4 (§3.2).

**T4 — Modèles synchronisés**
- Contenu : **premier commit de K : `switch` exhaustifs de tous les lecteurs (§2.9)** ; clé espace ; portée `grant` ;
  rejeu reçu couvert ; portée servie `grants` ; portée des événements de modèle ; retrait à la perte du droit (lignes,
  fichiers, événements, contenus) et pour les espaces existants ; dépôt ; `createTemplate`, `recordTemplateVersion` ;
  R-ECR v7 (forme P, ports, colonne mixte `archived_at`, clés égales déclarées, contrôles de changement sautés,
  **contrôles de l'état à l'appel et au point, classes α, β, γ**) ; **P-PUB** (mise en œuvre écrite en tête, §2.9) ;
  publication et abandon au retour (R-ECR-5, `document_template_pending`) ; `refusedWrites` des modèles.
- Fichiers : COORD : `types.ts` (`method`, portée par genre d'entité), `core/index.ts`, et `call-context.ts`,
  `session.ts` si P-PUB suit (ii) ; K : `core/sync/protocol.ts`, `sync/{scopes,service,realign,contents,reduced}.ts`,
  `sync-server/{authority,contents}.ts`, `access/service.ts` (`receivedReplayCovers`) ; FORMATS : `documents/**`
  (dont `documents.0007`), `contracts/api/documents.ts` (additif), `TemplatesPage.tsx`, `TemplateView.tsx`.
- Essais : A importe et publie, B génère depuis ce modèle ; compte sans lecture : ni ligne, ni fichier, ni événement de
  modèle dans son état réduit et ses tirages, aucun 404 répété ; rôle retiré, en ligne et hors ligne : lignes, fichiers,
  événements et contenus du magasin retirés au tirage suivant ; archive d'un espace d'avant T4, poste d'un compte sans
  lecture : retirés au premier tirage ; dépôt refusé sans écriture `templates` ; R-ECR (i) à (viii) sur
  `updateTemplate` (deux renommages ; renommage contre description ; même nom ; ABA ; écriture égale puis renommage
  concurrent), (iii-X) et (v-X) sur l'archivage (sondes rv7), (viii) sur `associateTemplate` et `dissociateTemplate`,
  (viii') (h1) ; **R-ECR-7, sondes de la fiche [V, mutation] : (h2b) B dissocie, A publie ; (h3) B change les
  correspondances, A publie ; (h4) A publie et synchronise, B archive sans tirer ; (h4-inv) B archive et synchronise, A
  publie sans tirer ; (h7) B change les correspondances et synchronise, A publie sans tirer ; (h7b) même chose avec des
  correspondances valides : trois espaces identiques, versions comprises, aucun `receivedFailed`, refus présenté ;
  [P] (h5) B abandonne le brouillon, A publie : abandon refusé, fichier gardé sur B ; (h6) B associe à une autre méthode,
  A publie ; (h8) création de modèle refusée (droit retiré) : « garder celle du point » le retire ici ; (h9)
  correspondances refusées pour un droit retiré : « garder celle du point » → identiques** ; seconde publication : refus
  présenté, jamais appliquée sur le poste qui l'a faite ; poste ancien : aucune opération `grant` remise ; rejeu reçu
  d'une opération `grant` : aucune décision refaite ; ajouter `grant` sans la traiter : `npm run typecheck` rouge aux 10
  lecteurs ; selon D-SD-10 et D-SD-12.
- Terminé : parcours UC-23 à UC-25 en équipe ; (h1) et (assoc-2) verts sur la version intégrée de T6 (CA-14).
- Dépend : T3+T3v ; T0r ; T1b ; CA-14 de T6 ; D-SD-10 ; D-SD-12.

**T5 — Copies partielles et invités**
- Fichiers : K : `sync-server/authority.ts` (version rapportée à son document avant `guestsOf`), `sync/service.ts` ;
  FORMATS : écran.
- Essais : compte partiel selon D-SD-2 ; invité selon D-SD-8.
- Terminé : comportements décidés, prouvés avec un point réel.
- Dépend : T4 (`authority.ts`) ; D-SD-2 ; D-SD-8.

**T7 — Packs** : G : `contracts/api/packs.ts`, `packs/**`. Pack de 1 Mio sur A, présent sur B ; même clé et version
des deux côtés → refus présenté. Terminé : parcours prouvé ; modèles résolus sur B après T4. Dépend : D-SD-0 ; T4
pour les modèles.

**T8 — Imports** : DATA : `imports/**`, `contracts/api/imports.ts`, `renderer/features/imports/**`. Import CSV sur A
→ objets et lot sur B ; annulation concurrente sous R-ECR v7 : essais (i) à (xi) ; rejeu sans lecteur Access ni ODB ;
> 4 Mio selon D-SD-3 ; source selon D-SD-11. Dépend : T0, T0k, T0r ; T3 (port au retour, opération désignée,
`recordDocuments`) ; D-SD-0, D-SD-3, D-SD-11. Terminé : parcours prouvé. [O] CH-40 cite `imports/service.ts`.

**T9 — Interface** : U : `ui/**`, `core/ui/**`. Essais d'ADR-U1 §4.3 ; même disposition changée sur deux postes du
même compte hors ligne : trois espaces identiques, horloge réelle ; `ui_team_templates` sans `rev + 1`. Terminé :
parcours prouvé. Dépend : **T0** (`notify`, R-ECR-0) ; T3 si les préférences suivent la forme P (port) ;
confirmation écrite de K et U sur R-ECR-6 [C].

**T10 — Preuve d'assemblage** : Q : `tests/qualite/**` ; S : guide ; COORD : `STATUS.md`, registre. Deux
applications et un point réel ; sauvegarde et restauration comme copie ; restauration ancienne du point ; mesure à
5 000 versions. Terminé : préalable au statut « vérifié ». Dépend : toutes.

### 3.2 Ordre exact

Suite par fichier partagé (une tranche à la fois, dans cet ordre) [V, périmètres du registre et des patches] :

| Fichier | Suite |
|---|---|
| `sync-server/authority.ts` | T6 → T0r → T3a → T3 → T3v → T4 → T5 |
| `sync/service.ts` | T6 → T0k, T0r et CS-1 (l'un après l'autre, ordre de la coordination) → T3 → T3v → T4 → T5 |
| `sync/index.ts` | T6 → T0k → T0r |
| `core/sync/conflicts.ts`, `ConflictsSection.tsx` | T6 → T0r → T3v |
| `core/sync/protocol.ts`, `contracts/api/sync.ts` | T0r → T3 → T4 |
| `core/items.ts` | T0r |
| `sync/realign.ts` | T1b → T2 → T3 → T3c → T4 (si D-SD-9 n'a pas de réponse quand T4 est prête : T4 puis T3c) |
| `sync/station.ts` | T1b → T2 |
| `sync/reduced.ts` | T2 → T4 |
| `sync/scopes.ts` | T4 |
| `sync/contents.ts` | T3a → T3 → T4 |
| `access/service.ts` | `fuites-preparation-divergences` → T3a → T4 |
| `documents/service.ts` | `fuites-preparation-divergences` → T2 → T3 → T3v → T3b → T3c → T4 |
| `DocumentView.tsx` | T2 → T3 → T3v → T3b |
| `types.ts` | T0 → T0r → T2 → T3 → T3v → T4 |
| `session.ts`, `call-context.ts` | T0 → T4 (si P-PUB suit (ii)) → T9 (lecture seulement) |
| `core/phases.ts` | T6r |
| `tests/integration/sync-capacites-equipe.test.ts` | T6 → T6r |

Étapes :
1. **Maintenant** : chantier `realign-magasin-sauvegardes` (T1b), avec la condition du §2.8 ; T6, quatrième tour ;
   `fuites-preparation-divergences`, troisième tour ; `fuites-message-fournisseur` ; lever CH-40, `TECH.integrite-audit`
   et le responsable de `core/items.ts` (P-8) ; **T0** (fichiers disjoints des chantiers en cours [V]).
2. Après T1b et `fuites-preparation-divergences` : **T2**.
3. **Intégrer T6** quand CA-1 à CA-11 et CA-13 sont tenus **et** que l'une des deux conditions est remplie :
   - le propriétaire a répondu à D-SD-0 ;
   - ou la coordination a écrit, au registre des décisions, une décision qui lit R-03 comme couvrant finance et
     portefeuille, présentée comme sa décision [C], réversible, et `STATUS.md:96` est mis à jour en ce sens.
   La ligne 359 du registre des responsabilités est un classement ; elle ne vaut pas décision sur D-SD-0. Si le
   propriétaire choisit D-SD-0 B, la coordination demande à T6 de retirer ses deux déclarations `replication` et garde le
   mécanisme générique, nécessaire aux documents [P].
4. Après T6 : **T0k**, **T0r** et CS-1, l'un après l'autre ; puis **T3a**. Après T0 et T0k : **T6r**.
5. Après T0 et la confirmation de K et U : **T9** (après T3 si les préférences suivent la forme P).
6. Après T0, T0k, T0r, T1b, T2, T3a, T6, D-SD-0, D-SD-1 et D-SD-13 : **T3**, puis **T3v** ; les deux intégrées au même
   moment.
7. Puis T3b (D-SD-6), T3c (D-SD-9) et T4 (CA-14, D-SD-10, D-SD-12), dans l'ordre du tableau ; puis T5 (D-SD-2, D-SD-8).
8. T7 après D-SD-0 ; sa partie « modèles » après T4. T8 après T0, T0k, T0r, T3, D-SD-0, D-SD-3, D-SD-11.
9. T10 en dernier.

Aucune tranche intégrée seule ne rouvre un défaut :
- T3 attend T3v : sinon la validation reste calculée par `created_at` (S4) ;
- T3 et T4 attendent T1b : sinon le magasin d'un projet perdu garderait aussi les versions et les modèles ;
- T6r, T3 et T4 attendent T0k : sans `capturing()`, l'écriture égale n'est pas captée en équipe [V, v6, `NO_CAPTURING`] ;
- **T3 et T4 attendent T0r** : sans le mécanisme commun, une écriture refusée reste appliquée sans arbitrage (h2b, pc1) ;
- **T4 porte R-ECR-7 et P-PUB dans la même tranche** : la réplication des modèles sans eux rouvre h2b, h3, h4, h4-inv,
  h7 et h7b [V, §1.3 points 2 et 5] ;
- **T4 attend CA-14** : sous la règle d'entité, (h1) et (assoc-2) sont rouges [V] ;
- T4 commence par les `switch` exhaustifs : sinon six lecteurs ignorent `grant` [V] ;
- T6 intégrée seule ne rouvre rien : ABA vert au tour 3 [V] ; les modèles ne sont pas répliqués avant T4.

### 3.3 Tranches sans décision ouverte du propriétaire

- **T1b** (chantier `realign-magasin-sauvegardes`) : corrige un défaut de sécurité présent aujourd'hui. R-48 [D] et
  Q-5 [D] suffisent, **à condition** qu'il garde les contenus du travail non envoyé (§2.8). S'il les retire (patch de
  20:06), il attend D-SD-9.
- **T0** : corrige un écart présent aujourd'hui (H4). Attend seulement deux confirmations du registre (P-8).
- **T0k** : implémentation technique d'un contrat de T0. Attend T6 (fichiers).
- **T0r** : corrige pc1 et pc2, présents aujourd'hui. Choix techniques de K seulement. Attend T6 (fichiers) et la
  nomination du responsable de `core/items.ts`.
- **T1** : intégrée (`778db792`).
- **T2** : corrige un défaut d'attribution présent aujourd'hui. Pour un projet perdu, reconduit le comportement actuel.
- **T3a** : corrige un blocage présent aujourd'hui. Attend un choix technique écrit de K (§2.10), pas le propriétaire.
- **T6r** : corrige RV1 et A6, présents aujourd'hui (H2). Attend T6, T0k et CH-40.
- **T9** : R-51 [D]. Attend T0 et une confirmation technique de K et U.

T6 n'est pas dans cette liste : son intégration attend D-SD-0 ou une décision écrite de la coordination (§3.2 étape 3).

### 3.4 Lignes proposées au registre

- `realign-magasin-sauvegardes` : déjà inscrit (T1b) ; y ajouter la condition du §2.8 (coordination) ;
- `UC42.heure-operation` (COORD, T0 : heure d'opération, `operation_id`, contrat `capturing()`) ;
- `UC42.capture-equipe` (K, T0k : implémentation de `journals`) ;
- `UC42.ecritures-refusees` (K pour le mécanisme, COORD pour le contrat, responsable du noyau pour `core/items.ts`,
  T0r) ;
- `UC42.roles-projet-convergents` (R ou COORD, T6r) ;
- `UC42.copie-travail-poste` (FORMATS pour le module, K pour `stationFiles`, T2) ;
- `UC42.depot-ecrivain-limite` (K, T3a) ;
- `UC42.reaffirmation-retour` (K, T3 : appel du port `onOwnReturn`, opération désignée) ;
- `UC42.documents-equipe` (FORMATS, T3 à T5, partie module, ports compris) ;
- `UC42.documents-transport` (K, T3 à T5, partie canal et point, portée `grant`, lecteurs exhaustifs) ;
- `UC42.validation-equipe` (K pour la détection et le port, FORMATS pour le calcul, T3v) ;
- `UC42.replication-packs` (G, T7) ; `UC42.replication-imports` (DATA, T8) ; ERGO (U, T9).

La détection des écritures concurrentes reste dans `sync-finance-portefeuille` (CA-6). R-ECR v7 n'a pas de ligne
propre : c'est un contrat écrit par COORD (§9), appliqué par chaque module ; son mécanisme commun est T0r.

---

## 4. Décisions du propriétaire

Aucune règle métier n'est tranchée par cette fiche. Les choix du §2 sont techniques et réversibles, à consigner en ADR
par la coordination et K.

| N° | Question | Options | Recommandation | Bloque |
|---|---|---|---|---|
| **D-SD-0** | `STATUS.md:96` : synchroniser documents, finances, portefeuille, imports et packs, ou écrire une limite ? R-03 dit « les membres d'une équipe doivent travailler sur le même espace depuis plusieurs ordinateurs ». Lire R-03 comme suffisant est une interprétation [H] | **A.** Oui, les cinq, avec les limites des autres décisions. **B.** Documents seulement ; limite écrite pour les quatre autres (T6 retire alors ses deux déclarations ; le mécanisme reste). **C.** Liste au cas par cas | **A** : lecture la plus fidèle de « le même espace » | intégration de T6, T3 à T5, T3v, T7, T8 |
| **D-SD-1** | Numéro d'une version créée sur un poste en équipe, surtout hors ligne | **A.** Version « en attente » sans numéro jusqu'au point ; numéro dans l'ordre du point. Coût : `appliedOnReturn`, deux opérations par document nouveau, deux résultats de contrat changés, adoption. **B.** Numéro local immédiat ; en concurrence, la version change de numéro sur son poste ; +2 à 3 cycles. **C.** Enregistrer une version exige la connexion au point ; restreint le hors ligne, que R-03 demande de conserver (« Conserve l'autonomie hors ligne ») | **A** | T3 |
| **D-SD-2** | Compte en accès partiel (Q-10) qui lit un document : reçoit-il le fichier ? | **A.** Non : objet visible, « fichier disponible sur les postes qui lisent tout le projet ». **B.** Oui, à la demande, lecture seule. **C.** Oui, d'office | **B** en T5 ; **A** jusque-là | T5 |
| **D-SD-3** | Import en équipe au-delà de 4 Mio par opération | **A.** Refus expliqué, découpage proposé. **B.** Découpage automatique. **C.** Import non synchronisé (limite écrite) | **A** | T8 |
| **D-SD-4** | Espaces d'équipe existants : documents et imports restés locaux | **A.** « Envoyer à l'équipe ». **B.** Envoi automatique à la mise à jour. **C.** Aucun traitement, limite écrite | Confirmer d'abord qu'aucun espace réel n'existe (R-46 E) ; si oui **C**, sinon **A** | T3 (reprise) |
| **D-SD-5** | Borne d'une version en équipe | **A.** 50 Mo. **B.** Plus haut en usage seul, jamais synchronisée au-delà de 128 Mio | **A** | T3 si B |
| **D-SD-6** | Version à contenu actif reçue d'un autre membre | **A.** Avertissement avant la première ouverture sur ce poste. **B.** Rien de plus | **A** | T3b |
| **D-SD-7** | Deux personnes modifient le même document | **A.** Aucune réservation : deux versions, parallèles, signalées. **B.** Réservation facultative, jamais bloquante hors ligne | **A** ; B plus tard | — |
| **D-SD-8** | Invité d'une réunion qui a produit un document : reçoit-il le fichier ? Le propriétaire a dit « il voit aussi les décisions et actions créées par la réunion dans le projet » ; la surface arbitrée [C] accorde déjà `documents.get` et `pathToOpen` | **A.** Oui, en lecture seule. **B.** Non ; `documents.*` retirées de `GUEST_READ_METHODS`. **C.** Comme B, sans retirer les méthodes | **A**. Je signale que le texte du propriétaire ne cite que « décisions et actions » | T5 |
| **D-SD-9** (complétée) | Travail **fait sur ce poste et pas encore accepté** par le point. Deux cas. (1) Projet dont l'accès est perdu : copie de travail modifiée et non enregistrée ; version enregistrée en attente (son contenu au magasin) ; pièce jointe en attente. (2) **Document créé sur ce poste, refusé par le point** parce que le projet a été clôturé, ou le droit d'écriture retiré, entre-temps. **Faits** [V] : l'opération reste au journal et n'est jamais renvoyée, même si l'accès revient ; l'ancienne copie est supprimée entière après le réalignement ; depuis T1 (intégré), la copie de travail modifiée n'est déjà plus reportée ; la tête garde aujourd'hui les contenus en attente (par un défaut que corrige T1b) ; le chantier T1b les retire, « comportement provisoire » (patch de 20:06) ; pour le cas (2), la conception présente un conflit, et « garder celle du point » retirerait l'objet de ce poste. **Textes** : Q-5 [D], question : « acceptez-vous qu'un poste hors ligne garde ses copies jusqu'à sa reconnexion ? » ; réponse : « j'accepte ». R-48 [D] : « chaque poste ne reçoit que les projets qu'il peut lire ». Q-16 [D] : « j'accepte ; enregistrements personnels effacés de son ordinateur ». R-14 [D] : « aucune purge automatique sans choix explicite » ; sa justification parle des sauvegardes, l'appliquer au travail non envoyé est une interprétation [H]. Lecture de K, écrite après Q-5 [C] : « elles restent au journal ». Aucun texte ne parle des contenus ni d'un document refusé | **A.** Gardés sur ce poste dans un dossier de récupération propre au poste, jamais servi, présentés, exportables et effaçables par la personne. **B.** Effacés, en le disant au bilan. **C.** Export proposé, puis effacement ; gardés jusqu'au choix de la personne | **A** : aucune perte silencieuse du travail de la personne. **En attendant votre réponse**, je propose qu'aucun retrait nouveau ne soit fait (§2.8) : les contenus en attente restent sur le poste ; la copie de travail reste traitée comme aujourd'hui ; un document créé puis refusé reste sur le poste, marqué « non synchronisé », sans « garder celle du point » tant qu'il porte du travail non accepté | T3c ; T1b si la coordination fait retirer les contenus |
| **D-SD-10** | Modèle `private` (« modèle de travail de l'utilisateur ») en équipe | **A.** Reste sur le poste de son auteur : portée par ligne, +3 à 4 cycles. **B.** Synchronisé aux comptes qui lisent les modèles ; libellé « modèle de l'équipe (hors bibliothèque) » ; avertissement à l'import quand des métadonnées identifiantes sont gardées. **C.** Synchronisé, montré à son seul auteur. Analogie à juger par vous : en R-48, vous avez refusé « titre et date enregistrés sur les postes de toute l'équipe, cachés à l'écran » (« Je refuse »). C ressemble à ce schéma | **B**. Si l'analogie de C ne vaut pas pour vous, C est le moins coûteux pour garder la discrétion | T4 |
| **D-SD-11** | Fichier source d'un import (base Access ou ODB entière possible, ≤ 10 Mio) en équipe | **A.** Propre au poste qui importe ; seules les lignes validées voyagent. **B.** Envoyé, avec avertissement. **C.** Seule la table importée voyage, en CSV | **A** : minimisation | T8 |
| **D-SD-12** (faits complétés) | Nouvelle version ou publication d'un modèle hors ligne. **Faits** : sous A comme sous B, la publication et l'abandon d'un brouillon ne sont écrits sur le poste qu'au retour du point (R-ECR-5) ; sans cela, une publication refusée au point resterait figée sur son poste, et un abandon refusé aurait déjà effacé le fichier [V, h4-inv, h7 ; `removeQuietly`] ; hors ligne, ils restent « en attente du point » | **A.** Comme les documents (en attente, numéro au point, versions parallèles). **B.** Connexion au point exigée, comme écrit pour les méthodes (§5 [C]) | **B** : action rare d'administration, précédent écrit | T4 |
| **D-SD-13** | Une personne valide un document (passage dans un état « terminé ») pendant qu'une nouvelle version arrive d'un autre poste. Quelle version est validée ? UC-27 [D] : « la nouvelle version ne remplace pas silencieusement l'ancienne ». Lire cette phrase comme « la validation couvre ce que la personne avait reçu » est une interprétation [P]. **Cette décision bloque T3** : T3 n'est jamais intégrée sans T3v | **A.** Le point refuse la validation quand une version d'un autre poste est arrivée depuis ce que le valideur avait reçu ; il revalide en connaissance de cause. Les versions enregistrées sur son propre poste avant sa validation comptent comme vues. T3v : 6 à 8 cycles. **B.** Le point accepte ; la validation couvre la version en place dans l'ordre du point, même non vue ; aucun signal. 5 à 7. **C.** Limite écrite : chaque poste calcule la version validée selon son ordre de réception ; en concurrence, elle peut différer d'un poste à l'autre, et c'est signalé. 2 à 3. **D.** C maintenant, puis A dans une tranche suivante. 2 à 3, puis 5 à 6 | **A** : aucune validation d'une version non reçue, même résultat partout. **D** si vous voulez les documents en équipe plus tôt | T3, T3v |

---

## 5. Risques

| Risque | Effet | Parade |
|---|---|---|
| Écriture répliquée hors R-ECR v7 | Poste divergent sans conflit (cas ii à xii) | R-ECR v7 au §9 ; essais (i) à (xi) par tranche |
| **Contrôle de l'état local joué à la réception** | Opération acceptée au point absente d'un poste, en silence (h4, h3, pc2) | R-ECR-7a ; essai (ix) [V, `RECV_CHECKS`] |
| **Écriture refusée laissée appliquée** | Divergence durable, sans arbitrage (h2b, pc1) | R-ECR-7b, T0r ; essai (x) [V, `NO_REFUSAL_CONFLICT`] |
| **Publication figée différente d'un poste à l'autre** | Version publiée qui n'est pas la même partout (h3, h7b) | P-PUB ; essais h3, h7b [V, `NO_PIN_BINDINGS`, `NO_POINT_EQUAL`] |
| **Publication ou abandon écrits à l'appel** | Version figée ou fichier effacé sur un poste, refusés au point (h4-inv, h7) | R-ECR-5 ; essai (xi) [V, `NO_RETURN_APPLY`] |
| **Règle d'entité de `supersededEqualWrite` sur une table en forme P** | Écriture égale d'une colonne mixte refusée, non recouverte (h1, assoc-2) | CA-14 avant T4 [V, variante] |
| Méthode locale qui appelle en imbriqué une méthode captée | Opération jamais capturée, document absent du point | Opération désignée (T3) ; essai T3 (25) |
| Colonne mixte traitée comme métadonnée pure | Valeur qui recule au retour (v-X) | Classe « mixte » ; port sous condition ; essai (v-X) [V, v6] |
| Colonne mixte écrite seulement sur changement | Divergence durable sans conflit (iii-X) | R-ECR-4 ; essai (iii-X) [V, v6] |
| Clé égale non déclarée | Valeur changée en silence sur le poste qui rejoue (vii) | R-ECR-1 ; essai (vii) [V, v6] |
| Contrôle de changement joué à valeur égale | Faux refus, message faux (viii) | R-ECR-4 ; essai (viii) [V, v6] |
| Deux formes sur une même table | Divergence de C10 | Une seule forme par table ; CA-7 [V, v6] |
| `capturing()` non implémenté | Écriture égale non captée en équipe | T0k avant T6r, T3, T4 [V, v6] |
| Port oublié par un module en forme P | Métadonnées divergentes (ii) | Essai (ii) par méthode [V, v6] |
| Contenus d'un projet perdu gardés au magasin | Octets lisibles sur un poste qui ne lit plus le projet | T1b avant T2, T3 et T4 |
| Travail non envoyé retiré avant D-SD-9 | Perte sans retour, choix pris à la place du propriétaire | Condition du §2.8 ; essai T1b (4) |
| Heure lue deux fois | Colonnes datées différentes entre origine et point (H4) | T0 avant T3, T4, T8, T9 |
| T3 intégrée seule | Version validée par `created_at` (S4) | T3 et T3v intégrées ensemble |
| Copie remplacée d'office | Changements perdus sans signal | §2.5 ; essai T3 (9) |
| Validation écrite à la réponse d'envoi | Version validée différente sur le poste du valideur | Écriture au retour du tirage ; essai T3v (8) |
| `403` lu comme jeton refusé | Cycle de dépôt bloqué | T3a |
| Sorte de portée `grant` ignorée par un lecteur muet | Opération retenue, rejeu qui refait les décisions, ligne mal retirée | `switch` exhaustifs en tête de T4 ; essai de typage [V] |
| Événements de modèle remis à tous | Noms et résumés de modèles sur des postes sans droit | Portée des événements par genre d'entité (T4) |
| `describe` qui rend des valeurs non lues | Valeurs d'un objet montrées à un compte qui ne le lit plus | Valeurs rendues seulement si l'auteur lit l'entité au point (§2.10) |
| Recouvrement CH-40, CS-1 ou `core/items.ts` | Deux chantiers sur un même fichier | P-8 avant T6, T6r, T0, T0k, T0r et T8 |
| D-SD-0 tranchée par la coordination sans écrit | Décision du propriétaire prise à sa place | Étape 3 du §3.2 |
| Changement non additif du contrat documentaire | Essais et écrans cassés | Trois écrans et 20 fichiers listés ; un seul commit FORMATS |
| Windows (ACL du magasin, `shell.openPath`, éditeurs) | Non prouvé | Recette hébergée puis machine virtuelle, avec l'accord du propriétaire |

---

## 6. Estimation recalculée [H]

En cycles, unité de R-48 (33 à 54 cycles). Restant à faire à partir d'aujourd'hui.

| Tranche | Taille | Cycles | Écart avec la v6 |
|---|---|---|---|
| T1b (chantier en cours) | S | 1–2 | inchangé (condition du §2.8 : essai (4) inversé) |
| T0 | S | 1–2 | inchangé |
| T0k | S | 1 | inchangé |
| T0r | M | 2–4 | nouvelle (mécanisme commun, noyau, pc1, pc2) |
| T1 | — | 0 | intégrée |
| T6 (reste : CA-1 à CA-11, CA-13 ; CA-14 avant T4) | M | 2–4 | inchangé (CA-14 : propriété à écrire, sans reconception) |
| T6r | S | 1–2 | inchangé |
| T2 | M | 4–6 | inchangé |
| T3a | S | 1–2 | inchangé |
| T3 | XL | 13–17 | v6 : 12–16 (opération désignée, ports `refusedWrites`, essais 22 à 25) |
| T3v | L | 6–8 | inchangé |
| T3b | S | 1–2 | inchangé |
| T3c | S | 2–3 | inchangé (cas « créé puis refusé » ajouté, même décision) |
| T4 | L | 11–15 | v6 : 9–13 (R-ECR-7, P-PUB, publication et abandon au retour, `documents.0007`, dix essais) |
| T5 | M | 3–5 | inchangé |
| T7 | S | 2–3 | inchangé |
| T8 | L | 5–8 | inchangé |
| T9 | M | 3–5 | inchangé |
| T10 | M | 3–5 | inchangé |
| **Total** | | **62–94** | v6 : 57–87 |

Effet des décisions : D-SD-13 B ramène T3v à 5–7 ; C à 2–3 ; D à 2–3 puis 5–6. D-SD-1 C retire 2 à 3 cycles de T3 ;
D-SD-1 B en ajoute 2 à 3 (et 1 à T3v). D-SD-2 A ramène T5 à 1–2. D-SD-9 A ajoute environ 1 à T3c ; B l'allège d'autant.
D-SD-10 A ajoute 3 à 4. D-SD-11 A retire environ 1 de T8. D-SD-12 B retire 1 à 2 de T4. D-SD-0 B retire T7 et T8 et
réduit T6 d'environ 1. Si T6 intègre le contexte figé avec la propriété voulue, T4 perd environ 1 cycle (P-PUB, mise en
œuvre (i)). Recette Windows et deux PC réels en plus.

---

## Annexe A — Essais des versions précédentes (hors dépôt)

- v1 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/essai/documents-equipe.test.ts`.
- v2 : essai C5 du premier tour de T6 et sondes S1, S2, confirmés par le relecteur.
- v3 : P1, S3 et l'état de T6 de 02:46 :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v2/sondes-sync-documents-v3/`.
- Relecture de la v3 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v2/relecture3-sondes-sync-documents/`.
- v4 : H1 à H5, P1, S4 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/sondes-sync-documents-v5/`.
- Relecture de la v4 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/relecture-v4-sondes-sync-documents/`.
- v5 : magasin, R-ECR v5, T0 borné, T1b :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/sondes-sync-documents-v6/`.
- Relecture de la v5 : `rv7-archive.test.ts`, `rv7-correctif-archivage.patch` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/relecture-v5-sondes-sync-documents/`.
- v6 : `mutation_v6.py`, huit contre-mutations, `sdv7-modeles-v6.test.ts` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v7/`.
- Relecture de la v6 : `rvw8-hostile.test.ts`, `rvw8-variante-supersede-entite.patch`, `resultats.txt` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/relecture-v6-sondes-sync-documents/`.

## Annexe B — Sondes de la v7 (arbres détachés, retirés)

- Arbres : `git archive c502f493 | tar -x` dans `/dev/shm/sdv8/head` ; `t63` = head + `git apply` de
  `patches14/sync-finance-portefeuille-t3.patch` ; `t63m` = t63 + `mutation_v6.py` + `sdv6-c10-attendu-v5.patch` ;
  `t7` = t63m + `mutation_v7.py` ; une copie par contre-mutation (`contre-mutations-v7.sh`, retirée après usage) ;
  `t7ent` = t7 + `rvw8-variante-supersede-entite.patch` (retirée). `node_modules` : liens vers le dépôt sauf `.vite` et
  `.vite-temp`. `TMPDIR=/dev/shm/sdv8/tmp`.
- Sondes : `tests/integration/sonde/` (rv7, sdv6-recr-*, sdv7, rvw8, sdv8), copiées dans les arbres ;
  `sdv8-tete-projet-clos.test.ts` dans `head`.
- Copies et sorties :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v8/`
  (`LISEZMOI.txt`, `resultats.log`, `mutation_v7.py`, `sdv8-mutation-v7.diff`, `sdv8-refus-modeles.test.ts`,
  `contre-mutations-v7.sh`, `contre-mutations-v7.log`, `variante-supersede-entite.log`, `c17-sans-refus.log`,
  `c17-sans-refus.extrait.ts`, `sdv8-tete-projet-clos.test.ts`, `tete-projet-clos.log`, `t7-sondes.log`,
  `t7-voisines.log`, `base-v6.txt`).
- Retrait à la fin : `rm -rf /dev/shm/sdv8`.

---

## 7. Réponses à la relecture

Relecture de la v6 (refus : 1 défaut majeur, 2 mineurs). Les réponses aux relectures précédentes sont dans les versions
antérieures de la fiche ; leurs corrections restent en place (le relecteur les a confirmées).

**Majeur — Écriture de modèle refusée au point, ou appliquée avant une opération placée avant elle : divergence durable
(T4).** **Confirmé** [V].
- Code relu : les contrôles de l'état des modèles (`documents/service.ts:885-890, 903-905, 1000, 1050-1054, 1089`) ;
  `conflictOfRefusal` ne rend aucun conflit pour un refus d'un module hors `FORBIDDEN` (`authority.ts:913-932`) ; le
  poste garde l'écriture refusée (`sync/service.ts:2748-2752`) ; un rejeu reçu refusé n'est que consigné et compté
  (`:2886-2899`). Les trois parcours passent par l'écran (`TemplateView.tsx:220, 439, 441, 578`).
- Sondes reproduites sur la mutation v6 : (h2), (h2b), (h3), (h4) rouges, faits identiques à ceux du relecteur. J'ai
  trouvé trois cas de plus, rouges aussi : (h4-inv) et (h7), publication faite sans avoir tiré, refusée au point mais
  figée sur son poste ; (h7b), correspondances changées et valides : le point publie celles de B, A fige les siennes.
- Les deux affirmations fausses sont corrigées : §2.4 (« appliquées, ou conflit présenté » ; « appliquée, ou refus
  présenté ») est réécrit méthode par méthode, avec le comportement au point, à la réception et au retour ; §2.2
  (« ses métadonnées sont recouvertes ») est remplacé : recouvertes seulement dans la classe β.
- (a) **Règle et liste** : R-ECR-7a, contrôles de l'état local à l'appel et au point, jamais au retour ni à la
  réception ; liste par méthode pour les documents (T3), les modèles (T4) et le noyau (T0r) : archivage, brouillon,
  association, validation, bibliothèque, versions publiées, catalogue, projet écrivable. R-ECR-4 et §2.1 le disent.
  C'est MC34-M-3 étendue, comme K l'a écrit pour l'accès (« Les contrôles restent entiers à l'origine et au point ») et
  comme T6 le fait au quatrième tour pour l'unité d'une capacité.
- (b) **Aucune écriture refusée laissée appliquée sans arbitrage** : R-ECR-7b, classes α (au retour : publication,
  abandon, nouvelle version), β (recouverte, avec la liste des causes et l'opération qui recouvre, refus présenté) et
  γ (conflit `refused-write`, « garder celle du point » par un port du module, ou « prendre acte »). Des trois voies
  proposées, j'en retiens deux, ensemble : la publication porte l'état validé (P-PUB) et chaque poste fige la même
  ligne ; un conflit « garder celle du point » pour ce qui n'est pas recouvert. Je n'ai pas retenu un rétablissement
  automatique depuis le point : il ferait choisir la synchronisation sans arbitrage, contre le garde-fou [D].
- (c) **Essais** : h2b, h3, h4 en T4, avec h4-inv, h7, h7b (prouvés), h5, h6, h8, h9 [P]. En T3, l'analogue
  `setArchived` refusé par `assertWritable` (essai 22, [H]), la réception sur un document archivé localement (23), le
  document créé puis refusé (24).
- **Preuve** : mutation v7 sur T6 tour 3 : 63 verts (seul rouge, l'artefact connu), 184 verts dans les suites voisines ;
  six contre-mutations, chacune rouge sur son essai (§1.3).
- **Constats de plus, sur le code de la tête** : l'analogue du noyau existe aujourd'hui (pc1 : refus pour projet
  clôturé présenté comme « droit retiré », « prendre acte » seul ; pc2 : modification reçue refusée par la clôture
  locale, cachée au compte choisi) [V]. Nouvelle tranche **T0r**, dont T3 et T4 dépendent. **Constat de conception** :
  une méthode locale ne peut pas produire une opération captée par un appel imbriqué (`dispatcher.ts:203-206`) ; le
  contrat « opération désignée » est ajouté à T3.

**Mineur 1 — La forme P dépend de `supersededEqualWrite` au tour 3 ; le quatrième tour le change.** **Confirmé** [V].
- Lecture de l'arbre de T6 (`authority.ts` à 19:43) : refus dès qu'un autre nœud a écrit sur l'entité ; `latestWrite`
  retiré de `src`. Variante du relecteur rejouée sur la mutation v7 : (h1) ×2 et (assoc-2) rouges.
- **Corrigé**, sans reconcevoir T6 : critère **CA-14** au §2.17 (refus seulement si une clé de l'écriture égale a reçu
  une autre valeur d'un autre nœud, ou tables en forme P ignorées) ; preuve attendue : (h1) et (assoc-2) rejoués sur la
  version intégrée de T6. « Forme L » devient « la forme que T6 intègre » et CA-7 est écrit sous condition. CA-14
  conditionne T4, pas l'intégration de T6. Le contexte figé du quatrième tour est cité comme mise en œuvre possible de
  P-PUB, sans en faire une exigence de T6.

**Mineur 2 — Inexactitudes.** **Confirmé**, les trois points [V].
- **Six** lecteurs muets, pas sept (`authority.ts:1216, 1302, 2361-2363` ; `sync/service.ts:2113-2114` ;
  `realign.ts:198-206` ; `access/service.ts:395`). 4 + 6 = 10, comme l'essai de typage. Corrigé au §0, §1.2, §1.3, §2.9
  et §3.2.
- R-ECR-3 range maintenant chaque table dans **une seule des trois formes** : A (affectation seule, ligne sans
  métadonnée commune, `project_phases`, T6r), P, L.
- **Trace de C17 gardée** (`c17-sans-refus.log`, extrait de l'essai). Précision : sans l'attendu du refus, les trois
  espaces sont identiques après le tirage de A ; contrôlés juste après le cycle de B, ils diffèrent encore (état
  transitoire). La phrase du §2.2 est réécrite en ce sens.

**Hors relecture, mis à jour** : patch de `realign-magasin-sauvegardes` de 20:06 (retire toujours les contenus non
envoyés, « comportement provisoire ») ; arbre de `fuites-preparation-divergences` en cours ; branches non intégrées
relues (aucune fonction de la fiche). Estimation : 62 à 94 cycles.


## Annexe — dernière relecture d'architecte (2026-10-17)

Verdict : non approuvée.

- **major** — R-ECR-7 is stated for every method, but it is only applied to items.*, documents and templates. T6r, one of the fiche's own tranches, claims convergence it does not deliver.
  
  What the fiche says:
  - R-ECR-7 covers « Toute méthode captée qui modifie une ligne existante d'une table répliquée » (§2.2).
  - CA-3 makes it the contract of all modules in CONTRACTS.md §9.
  - §3.3 says « T0r : corrige pc1 et pc2, présents aujourd'hui ».
  - §2.16 lists « Objets du noyau | Convergents face à une clôture ».
  - But the R-ECR-7a table and T0r only cover `assertWritable` in `core/items.ts`.
  
  Where the gap is [V, head c502f493]: `assertWritable` is also replayed on received operations in:
  - `core/phases.ts:191, 244, 324`;
  - `core/links.ts:127, 167`;
  - `core/proposals.ts:138, 421`;
  - `core/baselines.ts:58`;
  - `meetings/service.ts:253, 511, 1075, 1096`;
  - `imports/service.ts:592, 1061` (T8);
  - `finance/service.ts:65` (T6).
  
  Probes `rvw9-noyau-clos.test.ts`, red at head:
  - (pc2-role) A assigns a role, B closes the project without pulling. On B, `phases.assignRole` received ends FORBIDDEN « Ce projet est clôturé ». B has role null, the point has Dominique. No conflict. Durable divergence.
  - (pc1-role) B assigns a role offline, A closes. The point refuses it as `right-removed`, with « prendre acte » as the only choice. B keeps « Lou-Sponsor », the point has nothing.
  - (pc2-link) `links.create` received ends FORBIDDEN on B: 0 links on B, 1 at the point.
  
  What this means for the fiche:
  - T6r (`phases.assignRole`) claims « Rôles de projet convergents » (forme A) without R-ECR-7a/7b, without the refusal port, without tests (ix)/(x), and without depending on T0r.
  - No inventory, tranche or written limit covers links, proposals, baselines or meetings. Unlike R-ECR-2, which names `ui_team_templates` and `meeting_minutes_drafts`.
  - The T0r estimate (2 to 4 cycles) is based on items.* only.
  
  Needed:
  - Extend T0r, or add a named tranche, for every caller of assertWritable on a replicated table. Or write the limit with an owner for each.
  - Add R-ECR-7 and the T0r dependency to T6r.
  - Make the R-ECR-7a table exhaustive.
  
  Probes and log: `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/relecture-v7-sondes-sync-documents/` (`rvw9-noyau-clos.test.ts`, `tete-rvw9.log`).
- **major** — The new « opération désignée » contract does not fix the operation time, so H4 (two time reads) comes back on the main path of T3.
  
  The chain:
  - The designated operation mirrors writes made by a local, uncaptured method (importFile, generate, applyDivergence, createTemplate). Its effect is « appliquée tout de suite » on the origin.
  - T0 explicitly freezes `now()` only for captured operations: « Méthodes du poste et non captées gardent l'horloge » (§3.1). `now()` = `replay?.at || clock()` [V, `session.ts:127-129`].
  - The contract `designate?(session, { method, params, createdIds, changes })` carries no `at`. It is modelled on `journalResolution`, which takes `at = this.s.now()` at journaling time [V, `sync/service.ts:3548-3576`].
  - The point and the receiving postes replay with `op.at`. The origin keeps the times of its own local writes.
  - The fiche's sentence (§2.2 R-ECR-0) « une opération non captée n'est jamais rejouée : sans effet » no longer holds once designate exists.
  
  Proof on the precedent itself: `rvw9-designate-heure.test.ts` (des-1, stepping clock on B), red at head. After « garder la mienne » (nested items.update, then journalResolution):
  - B `items.updated_at` 20:41:06.644, while the point and A have 20:41:09.644;
  - `differingTables(B, point) = [items]`, durable.
  
  With a real clock this is H4 (18 of 60 at head). Every document or template created in team mode would diverge on its timestamps.
  
  Also missing:
  - local events carry the operation_id of the local operation, not that of the designated one (breaks T0 test (6) and the recognition in R-VAL point 6);
  - T3 test (25) only checks identifiers and cannot fail on this.
  
  Needed:
  - T0 freezes the time of any operation that designates (or of every operation), and `designate` inherits that `at` and that operation_id;
  - a test « importFile/generate/applyDivergence en équipe, horloge réelle et horloge à pas : A, B et point identiques (empreintes) ».
- **major** — Part of the previous major defect remains, in the β/γ classes of R-ECR-7b. One cause of refusal for associateTemplate is neither listed nor recovered, and the contract cannot express a class per cause.
  
  The contradiction:
  - The T0r contract is `refusedWrites.classOf(method)`: one class per method.
  - The table, however, classes by cause (β « versions publiées », γ « droit retiré »).
  - `associateTemplate` is classed β, yet `checkAssociation` (`documents/service.ts:706-709, 881`, kept « à l'appel et au point », even at equal value under R-ECR-4) can refuse at the point after a method version accepted earlier. `method_versions` is replicated.
  - Receiving that method version does not rewrite the association, so the β condition (« sa réception récrit toutes les colonnes ») is false.
  
  Probe `rvw9-catalogue.test.ts` (cat-1), on tree t7 (T6 round 3 + mutation v6 + C10 + mutation v7), red:
  - A imports test.documents 1.1.0, where « note » loses the document trait. B, without pulling, associates the template with note.
  - The point refuses: VALIDATION « Le type « Note » n'est pas un type de document ».
  - B keeps `method_key` test.documents / updated_by Lou; the point keeps '' / Camille.
  - `differB = [document_templates]`, with « prendre acte » as the only choice.
  
  Needed:
  - classOf(method, error), or the class returned by `describe`;
  - the catalog cause as γ for associateTemplate (and for the equal-value re-association);
  - a complete list of causes per method (the NOT_FOUND cases are missing too), with a test per cause.
  
  Log: `cat-1.log` in the same folder.
- **minor** — Factual error behind forme A, carried over from the previous review and repeated by the revision.
  
  `role_assignments` is a column of the `projects` table (`core/migrations.ts:286` ; `phases.ts:155, 207`), not of `project_phases`. The `projects` row does carry `updated_at`, `updated_by` and `rev` (`core/migrations.ts:66-70` ; `projects.ts:308-316`).
  
  The following are therefore false:
  - R-ECR-3, forme A « `project_phases.role_assignments` (… aucune colonne `updated_*`) »;
  - §1.2 « Rôles de projet … aucune colonne updated_* [V] »;
  - §2.16 « forme A (aucune métadonnée pure) ».
  
  The classification also clashes with « Les objets du noyau suivent la machinerie d'objets de K » and with « Jamais deux formes sur une même table ». Rewrite the form of the projects row (noyau object; assignRole writes a JSON key without metadata) and fix the [V].
- **minor** — The γ « garder celle du point » for items, as specified in T0r (« écrit comme la réception »), cannot meet the pc1 test (« trois espaces identiques »), because of the rev counter.
  
  Proof at head (`rvw9-designate-heure.test.ts`, theirs-1, red):
  - after a same-field conflict, receiving the winning operation on top of the refused local write sets B's `items.rev` to 3, while the point has 2;
  - « garder celle du point » does not correct it;
  - `differB = [items]`.
  
  The contract `describe → { key, mine, theirs }` carries neither rev nor updated_at/updated_by. R-ECR-2 allows a counter « sur un objet du noyau » as though that machinery converged, which it does not.
  
  Needed:
  - specify that the items port writes the point's row (rev and metadata included), and that describe carries those values;
  - hand to K the head finding: a durable rev divergence after every refused C4 conflict.
- **minor** — Security: T0r asks that the failure of a received replay from another account be shown to the chosen account with « au moins le nombre et l'objet » (§3.1).
  
  SEC-B-17 (`docs/securite/SEC-B_AUTORISATION.md:14`) was fixed precisely because « un refus peut nommer un projet invisible du lecteur ». Showing the object to an account that does not read it would bring that leak back.
  
  Needed: write « le nombre ; l'objet seulement si le compte choisi le lit », with a test (a chosen account without read access sees no name).
- **minor** — Stale state and inconsistencies in the fiche.
  
  1. **T6 round 4 has been delivered.** The patch `patches14/sync-finance-portefeuille-t4.patch` (20:22, before this revision) exists and confirms the entity rule:
     - `supersededEqualWrite: if (!index.rowsFor(w.entityId, op.baseSeq).length) continue;`, patch l. 911-916;
     - so CA-14 is not met by the delivered round.
     - The fiche still says « quatrième tour en construction … non relancé ». It should say that the delivered round breaks CA-14, so that the coordination passes it to T6 before T4.
  2. **Ordering of `types.ts`.** §3.2 gives « T0 → T0r → T2 », which contradicts step 2, where T2 comes after T1b and fuites while T0r waits for T6.
  3. **Registry reference.** CH-40 is at line 460 of the registry (c502f493), not line 444, and it also covers `core/baselines.ts`.
- **minor** — Possible decision taken in place of the owner. §3.2 step 3 allows T6 to be integrated on a decision of the coordination that « lit R-03 comme couvrant finance et portefeuille ». `STATUS.md:96` lists that question among the owner's decisions (D-SD-0).
  
  Even labelled [C] and reversible, this path settles a product decision in place of a human (CLAUDE.md). Keep only « réponse du propriétaire », or « question posée au propriétaire » if the coordination needs to unblock it.
