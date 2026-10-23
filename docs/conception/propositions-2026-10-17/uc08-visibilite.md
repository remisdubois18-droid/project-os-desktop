> **Proposition de conception, version 18, rédigée le 2026-10-23** dans la session UC08. Elle succède à la v17 tour 3 (`b85c3639`,
> jamais relue, arrêtée par la pause du 2026-10-20) et applique la **revue complète du propriétaire du 2026-10-20**, qui prime sur tout
> ce qui précède (`docs/DECISIONS.md` l. 240-326 ; journal mot pour mot `docs/revue/REVUE_2026-10-20.md` ; verdicts par ancienne décision
> `docs/revue/droits-themes-2026-10-20.md`), ainsi que le plan de reprise validé le 2026-10-23 (`docs/revue/PLAN_REPRISE_2026-10-20.md`,
> point (d), UC08). Statut : **à relire (v18)** — tour de relecture accordé en plus par le propriétaire. Branche
> `claude/chantier-uc08-visibilite`, base **`4f14dcde`** (fusion de la coordination `976bcdce`) ; depuis, la session a commité deux
> brouillons de cette fiche (`0abd3c7a`, `4fd1e604`), seuls changements ; `src/` et `tests/` y sont ceux de la coordination [V : `git diff
> --stat origin/claude/cool-curie-c6snmd HEAD -- src tests` vide]. Seul ce fichier est modifié ; aucun commit ;
> aucun code. Sondes dans deux arbres détachés de `4f14dcde` sous `/dev/shm/uc08v18/` (`node_modules` relié), retirés ensuite ; scripts et
> sorties sous `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v18/` (hors dépôt).

**Légende.** **[V]** vérifié (fichier:ligne à `4f14dcde`, commande ou sonde nommée) ; **[D]** décision du propriétaire, citée mot pour
mot ; **[C]** choix de la coordination (réversible) ; **[H]** hypothèse ; **[P]** proposition de cette conception ; **[O]** point ouvert.

# Fiche de conception `uc08-visibilite`, version 18 : UC-08 et UC-36, la grille des droits fait foi

## 0. Synthèse

1. **Ce que la revue change** [D] : la grille simple par domaine (Aucun / Voir / Modifier, « seulement ce qui le concerne », « Valider »)
   **fait foi partout** (REV-DR-9) ; « pour modifier, il faut voir » vaut partout, serveur compris (REV-DR-8) ; chacun modifie depuis son
   propre PC et le serveur vérifie (REV-DR-6, REV-DR-7). **Plus de lecture seule imposée à part** au lecteur partiel : D-UC08-2, Q-PART,
   UC08-MOI-PARTIEL, D-UC08-ACC, Q-VIS, Q-COPY, Q-ACC-W et le cœur d'UC08-SIMPLIFIER sont remplacés ; les trois modes de désignation, la
   demande d'accès, le CDC partiel et les droits par champ sont abandonnés ou reportés (REV-DR-12).
2. **Conséquences** [P] : **RO-2 et RO-1s sont supprimées** ; la règle pure de RO-1 est retirée de `partial-write.ts` par une petite
   tranche de nettoyage **PW**, qui garde `EXTRACTION_SEND` (importé par E2-b) ; les reports de la v17 sont rayés (§8).
3. **Intégrées** : E2-b et FRR (`45794a5f`, suite complète verte sur l'assemblage) ; §9 : notes pour la coordination.
4. **Tranches dans l'ordre** (§3.12) : fuites d'abord — **LIRE** (prête, file d'`access/service.ts`), **REGEN** et **ACCEPT** (en
   construction par d'autres agents) ; puis **RJ**, **PW**, **G4a** (guides), **FIP-a** ; la grille : **G0** (contrat, coordination) →
   **G1a** (noyau pur) → **G1b** (branchement) → **G2** (écran) → **G3** (migration) → **G4b** (guides) ; enfin T1a, T1b, T1c, T1g-n,
   T1g-e, FIP-b, T2a, T2b.
5. **Format de la grille proposé** (§2.2), en cinq points : (a) 20 lignes, 14 de projet dont 7 « d'éléments » rattachées aux **traits**
   des types (action, décision, risque, coût, réunion, document, autres) et 6 d'espace ; (b) chaque case vaut Aucun, Voir ou Modifier
   (Modifier comprend Voir), avec « seulement ce qui le concerne » et « Valider » sur les lignes qui les ont ; (c) un rôle porte une grille,
   compilée en permissions ordinaires, plus des permissions avancées facultatives ; deux ajouts au modèle : la portée « trait » et la
   condition « le concerne » (règle « @moi » sur les champs personne, participation à la réunion, document lié) ; (d) neuf modèles fournis,
   créés comme rôles modifiables ; mode personnalisation = lignes modifiables par l'administrateur ; (e) migration additive (colonne
   `grid`), rôles existants inchangés tant que l'administrateur ne les convertit pas, et la portée reçue par un PC suit la grille.
6. **Questions au propriétaire** : aucune indispensable (§4.4).
7. **Chevauchements** (§3.11) : STU (ligne « Méthodes », STU-4), SEC (Journal SEC-2c ; SEC-3 et SEC-4 refaits par domaine, SEC-3r ; portefeuille), SD
   (serveur qui vérifie la grille, portée reçue, écriture depuis une copie, génération au serveur), AP (IA refusée au compte de portée
   partielle en v1), CF (ligne « Importer et connecteurs »), PIL (« tout voir » pour valider et clôturer ; compte rendu Word ou PDF).

## 1. État réel vérifié

### 1.1 Décisions qui font cette version

Revue du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`, lignes citées ; reprises dans `docs/DECISIONS.md` l. 247-326) :

| Id | Réponse du propriétaire (mot pour mot) | Lecture de la coordination |
|---|---|---|
| REV-DR-3 (l. 15) | « Grille simple + mode personnalisation qui permet de modifier la grille simple afin qu'elle réponde a notre besoin et donc ajouter ou supprimer des éléments, role, etc ... » | grille par domaine Aucun / Voir / Modifier + « seulement ce qui le concerne » ; l'administrateur modifie la grille (lignes, rôles) |
| REV-DR-4 (l. 16) | « il faut laisser la possibilité a l'administrateur de modifier,créer ou supprimer un rôle pré-définie,Intervenant,Secrétaire de comité,Direction / lecture synthèse,Gestionnaire financier » | neuf modèles ; remplace les cinq de D-20 |
| REV-DR-6 (l. 31), REV-DR-7 (l. 32) | « Depuis son propre PC (Recommandé) » ; « Oui, en priorité (Recommandé) » | le serveur commun vérifie ; remplace Q-ACC-W et Q-COPY |
| REV-DR-8 (l. 45) | « Oui, partout (Recommandé) » | grille, personnalisation, serveur, génération de documents, envoi à l'IA |
| REV-DR-9 (l. 46) | « La grille fait foi partout (Recommandé) » : chacun modifie ce que sa grille marque « Modifier », depuis son propre PC, et le serveur vérifie ; en v1, l'IA ne travaille pas sur une copie partielle ; coût à chiffrer | plus de lecture seule à part |
| REV-DR-10 (l. 47) | « Ses éléments, réunions, documents liés (Recommandé) » : faire avancer (champs, état, nouvelle version d'un document lié) sans créer ni supprimer | — |
| REV-DR-11 (l. 48) | « Ligne à part, règle par domaine (Recommandé) » : ligne « Importer et connecteurs », fermée par défaut sauf Administrateur et Responsable de projet ; ne crée rien dans un domaine qu'on ne voit pas en entier | — |
| REV-DR-12 (l. 49) | « Tout acter tel quel (Recommandé) » | (a) trois modes et demande d'accès abandonnés ; (b) message clair sur le PC d'un collègue ; (c) CDC partiel reporté ; (d) brouillon du compte rendu lisible de qui voit les réunions ; (e) invité réunion par réunion ; (f) connexions réservées à l'administrateur ; (g) assistant Administration hors grille en v1 ; (h) pas de droits par champ |
| REV-RE-1 (l. 95), REV-RE-2 (l. 96), REV-RE-5 (l. 105) | « tout doit être géré avec les droits et les profils » ; « Ligne à part (Recommandé) » ; « Tout acter (Recommandé) » | accepter = « Valider » ou « Modifier » sur le domaine créé, « Modifier comprend Voir » ; Enregistrer et transcrire : ligne à part ; publier = Modifier sur les réunions ; notice, conservation, partage = ligne administrateur |
| REV-PI-1 (l. 114), REV-PI-2 (l. 115), REV-PI-5 (l. 118) | « Case « Valider » sur la ligne Phases (Recommandé) » ; « Suit la grille + Direction voit les chiffres (Recommandé) » ; « Tout acter (Recommandé) » | jalon, clôture, réouverture ; totaux cohérents avec ce que le compte voit ; (b) boutons absents ; (d) valider, clôturer, photographier exige de tout voir |
| REV-DE-3 (l. 138), REV-ST-2 (l. 148), REV-DO-1 (l. 159) | « Tout acter (Recommandé) » ; « il faut laisser le choix mais de base suit tes recommandation » ; « Admin et Responsable, réglable (Recommandé) » | (a) sauvegarde, export, restauration à l'administrateur ; (b) ligne « Créer un projet » ; Studio : Voir pour tous, Modifier pour le Responsable, publier, déprécier, importer pour l'Administrateur ; modèles de documents |
| REV-DO-3 (l. 161), REV-IA-3 (l. 172), REV-IA-5 (l. 174) | « Tout acter (Recommandé) » ; « Le Journal suit la grille (Recommandé) » ; « Tout acter (Recommandé) » | (a) générer exige de tout voir, PC et serveur ; (b) Carla dépose sans régénérer ni archiver ; (c) fichier = ligne Documents, dossier = ligne Import ; Journal filtré ; « Utilisation de l'IA » ouverte par défaut à Admin et Responsable ; connexion = ligne administrateur |

**Anciennes décisions de ce domaine : verdict vérifié** dans `droits-themes-2026-10-20.md` (verdicts proposés, confirmés par les réponses
REV-DR-8 à REV-DR-12) et dans les mentions en italique de `docs/DECISIONS.md` [V : lecture des deux fichiers] :

| Décision (`DECISIONS.md`) | Verdict (thème) | Effet ici |
|---|---|---|
| D-UC08-2 (l. 121), Q-PART (l. 158), UC08-MOI-PARTIEL (l. 217) | à revoir (th. 3) → **remplacées par REV-DR-9** (annotées) | RO-2 et RO-1s supprimées ; plus de prédicat « partiel » pour écrire |
| UC08-SIMPLIFIER (l. 223) | cœur **remplacé** (annoté) ; « boucher toutes les fuites » reste, en priorité (REV-DR-7) | LIRE, REGEN, ACCEPT, FIP d'abord |
| D-UC08-ACC (l. 118), Q-VIS (l. 162) | remplacée (th. 4) ; sans objet (REV-DR-12 a) | ACC-1b à ACC-9 abandonnées |
| Q-COPY (l. 160), Q-ACC-W (l. 163), R-48 Q-10 (ii) | remplacées par REV-DR-6 | écriture depuis une copie : SD |
| D-UC08-7 (1), 2e phrase (l. 117) | remplacée (th. 2) | — |
| UC08-DESIGNE-LIT (l. 221) | automatique (th. 2) : « Modifier comprend Voir » | compilation (§2.2.2), LIRE |
| UC08-E1-LIRE (l. 222) | à revoir (th. 2) → **réglée par REV-DR-8, « partout »** | LIRE, pour tout compte, serveur compris |
| UC08-REGEN (l. 219), 1re partie ; 2e partie | réglée par REV-DR-8 et REV-DO-3 (a) ; CDC partiel reporté (REV-DR-12 c) | REGEN, pour tout compte ; aucune tranche pour le CDC partiel |
| Q-DES (l. 161), Q-DES-W (l. 176), Q-DES-DOC (l. 184), UC08-RELIRE-DOC (l. 218) | automatiques par « seulement ce qui le concerne » (REV-DR-10) ; « régénère » remplacé (REV-DO-3 b) ; mode « lecture + modification » abandonné | §2.2.3 |
| Q-RO (b) (l. 157), D-UC08-7 (2) (l. 119), UC08-RJ-TOUS (l. 214), UC08-TRANSCRIRE (l. 216), Q-RO-SH (l. 183) | automatiques avec les lignes Réunions et Enregistrements sur « Modifier » ; partage : ligne Enregistrements et réglages à l'administrateur (REV-RE-5 b) | §2.2.1 ; RJ garde son objet (§3.4) |
| Q-RO-IA (l. 175) | **reportée en v1** par REV-DR-9 (annotée) | §2.2.7 |
| UC08-RO-IMPORT (l. 220) | remplacée par REV-DR-9 et REV-DR-11 | ligne « Importer et connecteurs » ; règle par domaine : SEC, CF |
| UC08-TEST-ASSIST (l. 215), Q-AP-ADM (l. 238) | automatique ; reste valable, hors grille (REV-DR-12 g) | `providers.test` : ligne d'espace |
| D-UC08-3 (l. 122) | automatique (th. 1) | T2a, T2b |
| D-UC08-5 (l. 123), D-UC08-6 (l. 124) | restent valables (REV-DR-12 h) | aucun droit par champ, aucune vue réservée |
| D-UC08-7 (1), 1re phrase, D-UC08-8 (l. 120), I-3 (l. 101), D9 (l. 143), D-SD-8 (l. 111), Q-DOC (l. 159) | restent valables | FRR (intégrée), FIP-a, FIP-b |
| D5 (b) (l. 139) | gardé en v1 (th. 9) | §2.2.7 |

### 1.2 Code existant (fichier:ligne à `4f14dcde`)

- **Catalogue** (`src/core/access/catalog.ts`, 689 lignes) : `CapabilityPrecision` l. 12-32 ; `ACCESS_GROUPS` l. 43-71 (27 groupes) ;
  `items.*` l. 182-189 ; `links.*` l. 190-192 ; `proposals.*` l. 193-203 (`proposals.accept` décidée sur l'objet visé ou à créer, l. 202) ;
  `meetings.acceptProposal`, `rejectProposal` en `entity()` l. 259-260 ; `documents.generate` l. 297 ; `imports.execute` l. 344 ;
  `connectors.apply`, `run` l. 386, 395 ; `providers.*` l. 411-433 ; `recordings.*`, `recordingShares.*` l. 441-501 ; `access.*`
  l. 610-634 ; règle par défaut l. 641-643 ; `buildRules` l. 654-663.
- **Modèles** (`src/core/access/presets.ts`, 65 lignes) : cinq préréglages l. 12-61, « aide seulement », copiés dans un rôle (l. 1-4) ;
  le Valideur est fait de gestes précis (`items.transition`, `phases.decide`, `proposals.accept`/`reject`, `meetings.acceptProposal`/
  `rejectProposal`, `publishMinutes`, `projects.close`, l. 40-54).
- **Contrat** (`src/core/contracts/api/access.ts`, 362 lignes) : `AccessScope` l. 29-33 (espace, projet, type, objet) ; `ProjectReach`
  l. 46-47 ; `CapabilitySelector` l. 66-70 ; `AccessPermission` l. 72-80 ; `AccessRole` l. 93-102 ; `AccessPreset` l. 114-119 ; schémas
  l. 220-245 ; `access.createRole`, `updateRole` l. 304-318.
- **Décision** (`src/core/access/decision.ts`, 288 lignes) : `intersectScope` l. 36, `scopeCovers` l. 52 (portée de type : cible typée
  seulement, l. 58-59), `selectorCovers` l. 65, `bindMe` (« @moi ») l. 81, `grantsFor` l. 150, `decide` l. 205, `effectiveCapability`
  l. 267. **Cibles** (`targets.ts`) : `CallTarget` l. 56-65 ; `TargetLookup` l. 67-88 ; `resolveTarget` l. 134-216 ; `resolveCallTarget`
  l. 222-233 (le module n'est consulté que pour une cible non résolue).
- **Portée reçue** (`src/backend/modules/access/reach.ts`) : `projectReach` l. 54-100, partagé par le poste et le point : `entire` dès
  « Lire un projet » sans règle (l. 62-66), même si des types restent illisibles ; `partial` pour une lecture de type, d'objet ou à règle.
- **Service d'accès** (`src/backend/modules/access/service.ts`, 3 333 lignes) : `ACCESS_RULES` l. 99 ; `ACCESS_NOTICES` l. 105-114 ;
  `lookup` l. 435-466 (`item()` analyse les champs en JSON, l. 441) ; `receivedReplayCovers` l. 589 ; **`authorizeServiceWrite`
  l. 600-632** (lecture décidée à blanc l. 612-616 ; décision l. 628 ; refus masqué l. 629-631) ; `accountWritesInProject` l. 701 ;
  `accountReadsItem` l. 717 ; `decideFor` l. 735 ; **`check()` l. 743-839** (décision l. 767 ; invité l. 774-784 ; copie l. 791-801 ;
  fichiers sources l. 805-824 ; **`if (decision.allowed) return;` l. 825** ; trace l. 830 ; détails du refus l. 832-838) ; refus de l'aperçu
  d'un modèle avec les données d'un projet l. 1229 ; `readGranted` l. 1739 ; `readsEveryItem` l. 1898 ; `listsProject` l. 2276,
  `listedMemo` l. 2285 ; `accountReach` l. 2393, `reachFor` l. 2399 ; `effective` l. 3266.
- **Écritures de service** : `decideServiceWrite` (`src/core/access/service-writes.ts` l. 26-50) ; `session.checkServiceWrite` et
  `authorizeServiceWrite` (`src/backend/workspace/session.ts` l. 335, 343 : **sans effet hors d'une opération de service**, un appel direct
  étant contrôlé par le dispatcher) ; `ServiceWriteDecision.details?: unknown` (`src/backend/modules/types.ts` l. 688).
- **Propositions** (`src/backend/modules/core/proposals.ts`) : `designatedObject` l. 130 (ligne brute), `decidedForCaller` l. 160 ;
  `accept` l. 381 ; `decide` l. 448-531 (`authorizeServiceWrite('decide', 'proposals.accept', …)` l. 459, sans effet hors service, puis
  `items.create` l. 474, `items.update` l. 492, `items.transition` l. 504). **Réunions** (`src/backend/modules/meetings/service.ts`) :
  `meetingOfProposal` l. 1085 ; **`acceptProposal` l. 1108-1127** (appelle `proposals.accept`, l. 1113) ; `rejectProposal` l. 1129 ;
  cible des appels `meetings.*` : `meetings/access.ts` l. 23-49 (point, participant, pièce jointe, proposition → la réunion, l. 35-40).
- **Documents** (`src/backend/modules/documents/service.ts`, zone SD) : `previewTemplate` l. 1342 ; `dataContext` l. 1400-1409 (tous les
  éléments vivants du projet) ; `docContext` l. 1422 ; **`generate` l. 1682** : conservation d'une modification hors application **avant la
  transaction** (`syncOne(documentId, 'refuse')`, l. 1690, qui peut enregistrer une version), contexte l. 1737, `buildRenderModel`
  l. 1738, premier fichier écrit l. 1741-1745.
- **Désignation** (ACC-1a) : `designationFieldsOf` l. 21 (champs `person` des types à trait `action`), `designatedOn` l. 44-59
  (`src/core/access/designation.ts`). **Invités** : `guestsOf` (`meetings/guests.ts` l. 25-43 : participants reliés à un compte actif).
- **Règle pure de RO-1** (`src/core/access/partial-write.ts`, 256 lignes) : listes l. 29-112, `EXTRACTION_SEND` l. 94-97 ; **un seul
  importateur**, `providers/service.ts` l. 26 (lu l. 830, E2-b) [V : `grep -rn partial-write src`] ; aucun appelant des fonctions de la
  règle ; essai `tests/unit/acces-lecture-seule-regle.test.ts`.
- **Écrans des droits** : `src/renderer/features/access/{MembersPage,PermissionsTable,RoleEditor}.tsx` (1 346 lignes). **Guides** : cellule
  UC-08 de `docs/guide/etats.md` l. 16, encore écrite selon les décisions des 18 et 19 octobre (lecture seule, trois modes, « Mon
  travail » de la demande d'accès) ; chapitre `docs/guide/13-comptes-equipe.md` ; essai `tests/unit/guide-limites-uc08.test.ts`.

### 1.3 Fuites et manques ouverts

| N° | Constat | Preuve | Fermé par |
|---|---|---|---|
| E1 | Un compte qui écrit un élément sans le lire le modifie et reçoit l'élément entier (Wil, portée `none` ; WilP, « Lire un projet » sans lire les actions) | [V : sonde v18, §1.4 ; C2-WIL, `droits-themes` th. 2] | **LIRE** |
| E1-b | Même chose pour un rédacteur de réunion qui ne lit pas la réunion (Wo : `meetings.updateNotes` accepté) | [V : sonde v18] | **LIRE** |
| M1-h | `documents.generate` remplit le modèle avec tous les éléments du projet sans décision de lecture (Zed, portée `entire` ; Wno, portée `none`) | [V : sondes du tour 3, `pause-2026-10-20/sondes-t3/regen-run.txt`] | **REGEN** |
| ACC | `meetings.acceptProposal` est décidé sur la proposition, résolue au projet : Max (lit tout, écrit les réunions, sans « Créer un objet ») crée une action | [V : sonde v18 ; constat du domaine E, `REVUE_2026-10-20.md` l. 91] | **ACCEPT** |
| M1-g | Invités partiels : décisions et actions produites lues sur le poste détenteur ; documents produits retirés au point | [V : C1, v17] | FIP-a, FIP-b |
| M7 | L'invité ne voit pas sa réunion sur le poste qui détient le projet | [V : v17] | T1g-n, T1g-e |
| M9 | `meetings.rejectProposal` refusé à qui n'écrit les réunions que par type ou par objet | [V : `t2-RJ`] | RJ |
| G | Grille, neuf modèles et personnalisation absents (cinq préréglages) | [V : `presets.ts`] | G0 à G4b |
| R | La portée reçue `entire` naît de « Lire un projet » seul : un PC reçoit des types que son compte ne lit pas, contre le verdict de R-48 (b) (« ce qui est sur « Aucun » ne part pas sur le PC ») | [V : `reach.ts` l. 62-66] | G1b, avec SD |
| P | Les guides décrivent la lecture seule du lecteur partiel et les trois modes comme « conçus, non disponibles » : décisions remplacées | [V : `etats.md` l. 16] | G4a |

### 1.4 Sondes exécutées

**Sonde v18** (arbre détaché de `4f14dcde` ; correctif `sonde-v18.py`, puis `sonde-v18b.py` sur un second arbre ; essai
`zz-uc08v18-sondes.test.ts` ; chaque garde sous une variable d'environnement, pour comparer avec et sans) :
- `UC08_LIRE=1` (dans `check()`, avant la l. 825) et `UC08_LIRE_SW=1` (dans `authorizeServiceWrite`, avant la l. 628, après une décision
  de service accordée, hors rejeu reçu) : une écriture ou administration dont la cible est un élément enregistré est refusée si le compte
  ne le lit pas ; variante `element` (défaut : `items.get`, ou `meetings.get` pour une réunion, `documents.get` pour un document géré) ou
  `strict` (`items.get` seul) ; la sonde b reconnaît l'élément par sa **ligne brute** et, dans `check()`, l'élément d'une entité de module ;
- `UC08_ACCEPT=1` : sonde a, dans `decide` du noyau (deux voies), variante `valider` (écriture équivalente ou `proposals.accept`) ou
  `strict` ; sonde b, dans `meetings.acceptProposal` seulement, stricte, lecture exigée aussi pour une création (variante écartée, §3.3).

| Cas (essai de sonde) | Tête | LIRE `element`, ACCEPT `valider` (forme retenue) | Variantes strictes (ACCEPT : sonde b) |
|---|---|---|---|
| Wil (écrit le type action, ne lit rien) : `items.update` d'une action « SECRET-E1 » | accepté, secret rendu | **refusé**, `readRequired: true`, rien rendu | refusé |
| WilP (« Lire un projet », écrit les actions sans les lire) | accepté, secret rendu | **refusé** | refusé |
| Sec (groupe `meetings` entier, sans `items.get`) : `meetings.updateNotes` | accepté | accepté (lit la réunion par `meetings.get`) | **refusé** |
| Wo (écrit les réunions sans les lire) : `meetings.updateNotes` | accepté | **refusé** | refusé |
| Lea (lit et écrit tout) : `items.update` | accepté | accepté (garde) | accepté |
| Max (lit tout, groupe `meetings` en écriture) : `meetings.acceptProposal` d'une création d'action | accepté | **refusé** | refusé (`proposal_acceptance`) |
| ValM (lit tout, `proposals.accept` sur les actions, `meetings.acceptProposal`) : idem | accepté | accepté (« Valider ») | **refusé** |
| Val (lit tout, `proposals.accept` sur les actions) : `proposals.accept` d'une création | accepté | accepté (voie inchangée) | refusé (sonde a stricte) |
| Lea : `meetings.acceptProposal` | accepté | accepté (garde) | accepté |

**Suites complètes** (`npx vitest run --maxWorkers=3`, sous la charge de deux autres suites complètes lancées en parallèle par les agents
de REGEN et d'ACCEPT) [V : `full-run.txt`, `full2-run.txt`, journaux `full.log`, `full2.log`] :
- **sonde a** (`UC08_LIRE=1 UC08_LIRE_SW=1 UC08_ACCEPT=1`, variantes `element` et `valider` ; 1 439 s) : 519 fichiers, 5 654 essais ;
  **15 échecs dans 10 fichiers** : 10 d'environnement connus (`documents-one` ×4, `extensions-x3-securite` ×2, `extensions-x3` ×1,
  `formats-pieces` ×2, `formats-matrix` ×1) ; 3 dépassements du délai de 20 s sous la charge (`connectors-guards` ×1,
  `controle-chevauchements-portee` ×2 : verts rejoués seuls, avec et sans les gardes) ; **1 dû à LIRE** (`acces-fuites-preparation-divergences`,
  cas Wo, l. 279) ; 1 dû à un défaut de la sonde a, corrigé par la sonde b (`acces-rattachement-reunion` l. 426 : `lookup.item` analyse les
  champs d'une ligne corrompue et lève avant la décision, `INTERNAL` au lieu de `FORBIDDEN`). ACCEPT, variante `valider` sur les deux voies :
  **aucun essai existant rouge** ; en variante stricte sur la voie `proposals.accept`, les deux acceptations de Val (`access-service-writes`,
  P36-2, l. 175-176) le deviendraient. Journal : 9 refus de LIRE dans des cas qui attendaient déjà un refus, désormais donné par LIRE
  (`access-recordings` : Max ×2, écriture sans lecture ; `access-review-r1` R7 : Carla ; `acces-canaux-reunion` C6c : Wil ;
  `acces-fuites-preparation-divergences` : Typ ×3 et Pre ×1 sur `applyDivergence`, écriture de service) ; 5 écritures permises par la seule
  lecture du module (`meetings-access` : Ana ×3 sur des points et participants ; `access-review-r3` T4 : Cid ×2 sur `documents.importVersion`),
  qui seraient rouges en variante stricte ;
- **sonde b** (LIRE `element` à ligne brute et élément de module ; ACCEPT stricte sur la seule voie des réunions ; 957 s) : 519 fichiers,
  5 654 essais ; **13 échecs dans 9 fichiers** : les 10 d'environnement ; 2 dépassements sous la charge (`controle-chevauchements-portee`
  ×1, `import-bornes-enregistrement` ×1 : mesure de durée, 1 126 ms pour une borne de 800 ; verts rejoués seuls avec les gardes) ; **1 dû à
  LIRE**, le même cas Wo ; `acces-rattachement-reunion` vert (ligne brute). **Aucun refus d'ACCEPT dans toute la suite** : aucun essai
  existant n'accepte en réunion sans pouvoir faire l'écriture. Journal : mêmes refus de LIRE dans des cas qui attendaient un refus ;
  17 éléments reconnus par le module (16 acceptations et 1 rejet en réunion : `meetings-copies`, `meetings-guests`,
  `acces-rattachement-reunion`), tous lus, aucun refus.

**Sondes antérieures encore valables** : REGEN (tour 3, `pause-2026-10-20/sondes-t3/` : `regen-Zed`, `regen-Wno`, `regen-Zcr`, `regen-Rul`
rouges ; gardes Lea, Typ, Lcr ; les 22 fichiers qui appellent `documents.generate` : 249 sur 249 verts sous la garde ; charge de
1 500 actions : 0,7 à 0,9 s) ; ligne de RJ rejouée sur toute la suite (aucun essai changé, `full-rj.txt`) ; `t2-RJ`. Les sondes de RO-2
(`full-ro2-regen.txt`, R5n7, guides) ne servent plus (§8).

### 1.5 Branches, arbres, registre (P-8)

Contrôle fait le **2026-10-23** à `4f14dcde` [V : `git fetch --all --prune` (124 branches distantes) ; `git log <coordination>..<branche>
-- <fichiers des tranches>` ; `git worktree list` ; `git diff` des arbres en cours] :

| Branche ou arbre | Tête | Recoupement avec les tranches |
|---|---|---|
| `claude/cool-curie-c6snmd` (coordination) | `976bcdce` | E2-b, FRR, UC08-DESIGNE-LIT intégrées par `45794a5f` ; registre et README à jour de la reprise (STU, SAV, PIL) |
| `claude/chantier-uc08-visibilite` | `4f14dcde` | 6 commits non intégrés, tous dans `docs/` (fiche, note de pause, rapports, sondes) |
| `claude/chantier-sd-documents` | `18ea3355` | **`sd-T1c` en pause** (`b7298bdc`, `2bed4326`) : `src/core/access/catalog.ts` (+13 : quatre méthodes `sync.recovery*` toujours permises), `tests/unit/access.test.ts`, `sync/service.ts` ; tête de la file de `catalog.ts`, avant RJ et G1a |
| `claude/chantier-ap-assistants`, `-cf-connecteurs`, `-sec-fuites-modules`, `-stu-studio-methodes` | `9969e0f5`, `1e6f63f7`, `72469e97`, `f0f9cb5c` | **aucun** fichier des tranches [V : `git log` vide sur ces chemins] ; fiche STU v1 : demande STU-4 (ligne « Méthodes ») ; fiche SEC : SEC-2c (Journal) demande sa place sur `access/service.ts` après LIRE |
| `.claude/worktrees/agent-a287c302c7e58775d` (REGEN, verrouillé) | `9aa5d475` (commit de construction, non poussé) | `documents/service.ts` (+145), `tests/integration/acces-regeneration.test.ts` (nouveau) : décision de lecture avant `syncOne` pour une régénération, dans la transaction pour une création [V : `git show --stat`] |
| `.claude/worktrees/agent-ab1526228d2dfe169` (ACCEPT, verrouillé) | `0c771547` (commit de construction, non poussé) + reprise en cours | `meetings/service.ts` (`assertAcceptable`), `tests/integration/acces-acceptation-proposition.test.ts` (nouveau) ; la reprise ajoute la branche « Valider » (`proposals.accept`) [V : `git show --stat`, `git diff`] |
| `agent-a1d368c51bf0ee80c`, `agent-a3af460e754d95364` | `6c03a99c`, `90da5ace` | arbres d'E2-b et de FRR, terminés, intégrés |
| Branches anciennes (`claude/chantier-a` à `-u`, `devin/*`, `codex/*`, `reprise/2026-10-14-*`) | — | sur ces fichiers, plus récent commit non intégré le **2026-10-13** [V] ; aucune branche SAV ni PIL poussée |

Registre à `4f14dcde` : ligne UC08 l. 89 ; table « ordre de passage » l. 560-582 (`catalog.ts` l. 574 ; `providers/service.ts` l. 575 ;
**`access/service.ts` l. 576 : `uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` → …** ; `docs/guide/**` l. 581 : `uc08-RO-2` → … ; zone SD l. 582) ;
responsables C-3 l. 650-665 (`partial-write.ts` à `uc08-RO-1s`). Ces files citent RO-2 et RO-1s, supprimées : à réécrire (C-30, §4.3).
`npm run lint:overlaps` : « aucun chevauchement trouvé », avec la limite connue de la table des chevauchements coupée après CH-59
(registre l. 676-680) ; `check-overlaps.mjs --chantier UC08` : « vérification incomplète » (fiche sans section « Fichiers attribués », voulu :
les zones sont au registre ; le contrôle signale aussi « aucune base commune » avec l'assemblage, à examiner par la coordination) [V].

## 2. Conception [P]

### 2.1 Principes

- **La grille fait foi partout** [D REV-DR-9] : aucune restriction à part sur un compte « partiel » ; ce qu'une case permet est permis, sur
  le PC qui détient le projet comme, avec REV-DR-6, sur une copie, et le serveur commun le revérifie [D REV-DR-7].
- **Modifier comprend Voir, partout** [D REV-DR-8] : par construction dans la grille (« Modifier » accorde la lecture) et **au contrôle**
  pour toute permission (LIRE) : une permission avancée ou ancienne qui écrit sans lire n'ouvre rien.
- **Générer, valider, clôturer, photographier exigent de tout voir** [D REV-DO-3 (a), REV-PI-5 (d)] : prédicat « lit chaque élément que
  l'opération reprend », jamais une comparaison de la portée à `entire`.
- **Refus par défaut** (R-21) : une capacité qu'aucune ligne n'accorde ne l'est que par une permission avancée ou par « toutes les
  capacités ».
- **Le noyau décide, l'écran annonce** (R-51, D-UC08-3) ; mode individuel inchangé ; **jamais au rejeu reçu** (le point fait foi) ; une
  décision ne repose jamais sur une donnée libre du client ; **les fuites avant les écrans** (REV-DR-7).

### 2.2 Format de la grille : contrat proposé à la coordination (G0)

Les contrats sont à la coordination (CONTRACTS.md §7) ; ce qui suit est la proposition de cette fiche, à valider avant G1a. Fichiers :
`src/core/contracts/api/access.ts`, `src/core/access/{catalog,presets,decision,targets,designation}.ts`, deux fichiers nouveaux du noyau
pur, `src/core/access/domains.ts` (lignes) et `src/core/access/grid.ts` (compilation), et `src/backend/modules/access/reach.ts`.

#### 2.2.1 Lignes (domaines) et correspondance avec le catalogue

Une ligne regroupe des capacités du catalogue en trois niveaux : **voir**, **modifier**, **valider**. Une ligne **de projet** se décide sur
le projet de la cible (attribution sur l'espace ou sur un projet, comme aujourd'hui) ; une ligne **d'espace** ne s'attribue que sur
l'espace. Une **ligne d'éléments** porte des traits : ses capacités d'éléments ne valent que pour les éléments dont le type porte ce trait
dans la méthode du projet (portée « trait », §2.2.2).

| Clé | Ligne | Portée | Voir | Modifier (comprend Voir) | Valider | « le concerne » |
|---|---|---|---|---|---|---|
| `projet` | Projet | projet | `projects.get`, `columnValues`, `migrations`, `migrationPlan`, `access.projectReaderCount`, `extensions.panels`, `documents.exportView` | `projects.update`, `archive`, `unarchive`, `migrate`, `revertMigration` (tout voir, STU), `phases.assignRole` (information, REV-ST-3 f) | — | — |
| `phases` | Phases et jalons | projet | `phases.overview`, `baselines.list`, `compare`, `projects.closureOverview` | `phases.plan`, `baselines.capture` (tout voir) | `phases.decide`, `projects.close`, `reopen` (tout voir) [D REV-PI-1, REV-PI-5 d] | — |
| `actions` | Actions | trait `action` | éléments (`items.list`, `get`, `availableTransitions`), propositions et liens en lecture | `items.create`, `update`, `transition`, `delete`, `restore`, `proposals.create`, `links.*` | `proposals.accept`, `reject` sur ces éléments [D REV-RE-1] | oui |
| `decisions` | Décisions | trait `decision` | idem | idem | idem | oui |
| `risques` | Risques | trait `risk` + groupe `risks` | idem + `risks.register`, `config` | idem | idem | oui |
| `budget` | Budget et charge | trait `cost` + groupe `finance` | idem + `finance.budget`, `workload`, `capacities`, `config` | idem + `finance.setCapacity` | idem | non |
| `autres` | Autres éléments | types sans trait de ligne (`deliverable`, `milestone`, `change`, aucun) | idem | idem | idem | oui |
| `reunions` | Réunions | trait `meeting` + groupe `meetings` hors réglages | éléments + `meetings.list`, `get`, `config`, `preparation`, `checkProposal` | éléments + `schedule`, notes, ordre du jour, participants, pièces jointes, `createProposal`, `rejectProposal` [D UC08-RJ-TOUS], `acceptProposal` (avec ACCEPT), `generateMinutes`, `saveMinutesDraft`, `publishMinutes` [D REV-RE-5 a] | — | oui (ses réunions) |
| `enregistrements` | Enregistrements et transcriptions | groupe `recordings` hors réglages [D REV-RE-2] | `recordings.list`, `meeting`, `transcript`, `captures`, `previewSend`, `audioData`, `sendAllowed`, `recordingShares.list`, `received`, `content`, `copyFile`, `grants`, `authorization` | captures, `recordConsent`, `importAudio`, `transcribe` [D UC08-TRANSCRIRE], `recordingShares.requestGrant`, `publish`, `preview`, `stop`, `purge` [D Q-RO-SH] | — | oui (enregistrements de ses réunions) |
| `documents` | Documents | trait `document` + groupe `documents` | éléments + `documents.list`, `get`, `pathToOpen`, `export*`, `preview*`, `search`, `divergences` | éléments + `generate` (tout voir, REGEN), `importFile` [D REV-DO-3 c], `importVersion`, `syncExternal`, `setArchived`, `applyDivergence` | — | oui (documents liés) |
| `import` | Importer et connecteurs | projet [D REV-DR-11] | `imports.preview`, `list`, `get`, `exportReport`, `scanDocuments`, `connectors.list`, `get`, `inspect`, `analyse`, `syncs`, `getSync` | `imports.execute`, `revert`, `recordDocuments`, `connectors.apply`, `run`, `testRemote` (rien créé dans une ligne d'éléments non vue en entier : SEC, CF) | — | non |
| `ia` | Utilisation de l'IA | projet [D REV-IA-5 c] | `providers.preview`, `runs`, `askPreview`, `askRuns`, `recordings.previewExtraction` | `providers.run`, `ask`, `recordings.extractActions` (avec Enregistrements) | — | non |
| `historique` | Historique et journal | projet [D REV-IA-3] | `history.list`, `backup.auditQuery`, `auditFacets`, `auditExportCsv`, `auditIntegrity` (filtrés selon la grille : SEC-2c) | — | — | non |
| `portefeuille` | Portefeuille | projet [D REV-PI-2] | `portfolio.*` en lecture : vrais chiffres, sans titre, des projets où la ligne est sur Voir (filtrage : SEC) | `portfolio.setCapacity` | — | non |
| `creer-projet` | Créer un projet | espace [D REV-DE-3 b] | — | `projects.create` (le créateur reçoit le modèle Responsable de projet sur ce projet) | — | non |
| `methodes` | Méthodes et Studio | espace [D REV-ST-2 ; STU-4] | `methods.list`, `get`, `validate`, `studio.exportPack`, `readPack`, `packs.list`, `get`, `read`, `resolveTemplates`, `export` | `methods.createDraft`, `updateDraft`, `deleteDraft`, `packs.create`, `import` | `methods.publish`, `deprecate`, `reinstate`, `importDefinition`, `studio.importPack` | non |
| `modeles` | Modèles de documents | espace [D REV-DO-1] | groupe `templates` en lecture | groupe `templates` en écriture | `documents.publishTemplateVersion` | non |
| `comptes` | Comptes et droits | espace | — | groupe `access` (administration) | — | non |
| `sauvegardes` | Sauvegardes et export | espace [D REV-DE-3 a] | `backup.inspect`, `listAutomatic` | `backup.create`, `restore`, `exportData` | — | non |
| `reglages` | Connexions et réglages | espace [D REV-DR-12 f, REV-RE-5 b, REV-IA-5 b] | `sync.status`, `profiles`, `test`, `hosting.localStatus`, `extensions.list`, `get`, `policy`, `activity`, `providers.catalog`, `list`, `get`, `connectors.catalog`, `recordings.settings`, `previewRetention` | `workspace.rename`, `connectors.create`, `update`, `archive`, `setSecret`, `clearSecret`, `setPolicy`, `mail*`, `providers.create` à `disable`, `providers.test` [D UC08-TEST-ASSIST], écritures et administration `extensions.*`, `sync.configure`, `forget`, `movePoint`, `leave`, jetons, `hosting.*`, réglages des enregistrements et des partages, `ui.publishTeamTemplate`, `retireTeamTemplate` | — | non |

Règles de correspondance :
1. **Une ligne et un niveau par capacité précisée** : `CapabilityPrecision` (`catalog.ts` l. 12-32) gagne deux champs facultatifs, `line` et
   `level` (`'view' | 'edit' | 'validate'`) ; à défaut, la ligne vient d'une table « groupe → ligne » de `domains.ts` et le niveau de la
   nature (`read` → voir, `write` → modifier, `admin` → modifier d'une ligne d'espace). Une quarantaine de méthodes seulement portent une
   précision explicite (`projects.create`, `phases.decide`, `projects.close`, `reopen`, `proposals.accept`, `reject`, réglages des
   enregistrements, `providers.test`, `documents.exportView`…). **Essai** : chaque capacité précisée et non « toujours permise » a
   exactement une ligne et un niveau ; une méthode ajoutée plus tard par un autre chantier sans ligne fait échouer l'essai (pas de trou).
2. **Lignes d'éléments** : les capacités dont la cible est un élément (`items.*`, `proposals.create`, `accept`, `reject`, lectures et
   écritures de module sur un élément) sont compilées **en portée « trait »** ; celles dont la cible est le projet sans type (`items.list`
   sans type, `proposals.list`, `links.*`, `meetings.list`, `documents.list`…) en portée projet dès qu'une ligne d'éléments du projet est
   sur Voir (lecture) ou Modifier (écriture) ; leurs résultats restent filtrés objet par objet (`filterResult`, FHL).
3. **Un type, une ligne d'éléments** : la première de l'ordre `reunions`, `documents`, `decisions`, `actions`, `risques`, `budget`, sinon
   `autres`, selon les traits du type dans la méthode du projet ; le mode personnalisation peut changer l'ordre ou rattacher un type nommé
   à une autre ligne (§2.2.5).
4. **Hors grille** : les capacités « toujours permises » ; le groupe `default` (méthodes sans précision), accordé par « toutes les
   capacités » seulement (Administrateur) ; l'assistant Administration [D REV-DR-12 g, Q-AP-ADM] ; l'invité, permission dérivée réunion par
   réunion [D REV-DR-12 e].

#### 2.2.2 Niveaux, cases et compilation

Contrat (additif, `access.ts`) :

```ts
export const ACCESS_LEVELS = ['none', 'view', 'edit'] as const;                    // Aucun, Voir, Modifier
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export interface AccessGridCell { level: AccessLevel; mine?: true; validate?: true }  // « le concerne », « Valider »
export interface AccessGrid { format: 'project-os/access-grid'; version: 1; cells: Record<string, AccessGridCell> } // clé = ligne
export type AccessScope = /* existant */ | { kind: 'trait'; trait: Trait | 'others'; projectId?: string };
export interface AccessPermission { /* existant */ mine?: true }                   // condition « le concerne » (§2.2.3)
export interface AccessRole { /* existant */ grid: AccessGrid | null }             // null : rôle sans grille (permissions seules)
export interface AccessPreset { /* existant */ grid: AccessGrid }
```

- **Cases** : Aucun, Voir ou Modifier ; « Modifier » accorde aussi ce que « Voir » accorde [D REV-DR-8]. `validate` n'existe que sur les
  lignes qui ont une colonne « Valider » ; il accorde aussi Voir (accepter, décider exigent de voir : REV-RE-1, REV-PI-5 d). `mine`
  n'existe que sur les lignes marquées « oui » et restreint **la case entière** (voir et modifier) à ce qui concerne le compte. Une case
  absente vaut Aucun.
- **Compilation** (`compileGrid(grid, lines): AccessPermission[]`, fonction pure de `grid.ts`) : pour chaque ligne et chaque niveau accordé,
  une permission par sélecteur de la ligne (groupe et nature, ou capacité), de portée espace (lignes de projet et d'espace : l'attribution
  la restreint au projet, comme pour les préréglages d'aujourd'hui) ou « trait » (ligne d'éléments ; `intersectScope` la restreint de même),
  avec `mine: true` si la case le porte. **Avec `mine`, « Modifier » ne compile que ce qui fait avancer** :
  `items.update`, `items.transition`, `documents.importVersion`, `documents.syncExternal` (nouvelle version), et pour une réunion ses
  écritures sauf `schedule` [D REV-DR-10 : « sans créer ni supprimer » ; REV-DO-3 b : ni régénérer ni archiver] ; jamais `items.create`,
  `delete`, `restore`, `proposals.create` d'une création, `documents.generate`, `importFile`, `setArchived`.
- **Permissions effectives d'un rôle** = `compileGrid(role.grid)` ∪ `role.permissions` (avancées). Le reste du modèle ne change pas :
  attributions, union, refus par défaut, `grantsFor`, `decide`, aperçu, délégation sans élévation.
- **Décision** (`decision.ts`) : `scopeCovers` accepte la portée « trait » si la cible porte le trait (`CallTarget.traits`, rempli par
  `resolveTarget` à partir du type et de la méthode du projet, `TargetLookup.traitsOf(projectId, typeKey)` nouveau) ; une cible sans type
  n'est pas couverte, comme la portée « type » aujourd'hui (l. 58-59). `decide` accepte une permission `mine` si
  `DecideInput.concerns(target)` est vrai (port du service d'accès, §2.2.3) ; sans port ou sans objet visé, elle ne s'applique pas (refus
  prudent, comme une règle sans sujet).
- **Contrôles qui ne sont pas des cases** : LIRE (§3.1) ; « tout voir » pour générer (REGEN), valider un jalon, clôturer, photographier
  (même prédicat « lit chaque élément », fonction partagée, §3.2) ; ACCEPT (§3.3) ; « rien créé dans une ligne d'éléments non vue en
  entier » pour l'import et les connecteurs (SEC, CF).

#### 2.2.3 « Seulement ce qui le concerne », traduit en conditions existantes

Port `concerns(account, target)` du service d'accès, vrai si l'élément enregistré visé est :
1. **un de ses éléments** : le nom du compte figure dans un champ `person` du type — la règle « @moi » d'aujourd'hui (`ME`, `bindMe`,
   `evaluateCondition` : `eq`, ou `includes` pour une liste), appliquée à chaque champ `person` du type selon la méthode du projet
   (généralisation de `designationFieldsOf` d'ACC-1a à tous les types ; égalité stricte du nom, Q-DES (b), I-b) ;
2. **une de ses réunions** : réunion dont il est participant relié à son compte actif — le port `guestsOf`, limité à la réunion elle-même ;
3. **un document lié** : document (trait `document`) relié, par un lien du même projet dont le genre n'est pas de
   `CROSS_PROJECT_LINK_KINDS`, à un élément qui satisfait 1 ou 2 ; un enregistrement suit sa réunion (2).

Pour une création (cible sans objet), `concerns` est faux : la case ne crée jamais. Un compte dont une case de lecture porte `mine` a la
portée reçue `partial` (copies des seuls éléments qu'il lit, R-48 Q-11). Exemples : Carla (Intervenante) fait avancer « Relancer le
fournisseur », qui la nomme, et dépose la nouvelle version du devis lié ; elle ne supprime pas l'action et n'en crée pas.

#### 2.2.4 Les neuf modèles et leur contenu par défaut

[D REV-DR-4] modèles modifiables, créables, supprimables. [P] À l'activation du mode équipe, les neuf modèles sont **créés comme rôles
ordinaires de l'espace** (`fromPreset` = leur clé), que l'administrateur modifie ou supprime ; `ACCESS_PRESETS` reste la source fournie,
d'où « Rétablir le modèle d'origine » et « Ajouter les modèles manquants ». Clés : les cinq actuelles et `intervenant`,
`secretaire-comite`, `direction`, `gestionnaire-financier`.

A = Aucun, V = Voir, M = Modifier, +c = seulement ce qui le concerne, +v = Valider. Une ligne d'espace n'a d'effet que pour une
attribution sur l'espace (un Responsable attribué sur un seul projet ne crée pas de projet).

| Ligne | Admin. | Resp. de projet | Contributeur | Valideur | Observateur | Intervenant | Secr. de comité | Direction | Gest. financier |
|---|---|---|---|---|---|---|---|---|---|
| Projet | M | M | V | V | V | A | A | V | V |
| Phases et jalons | M+v | M+v | V | V+v | V | A | A | V | V |
| Actions | M+v | M+v | M | V+v | V | M+c | V+c | A | V |
| Décisions | M+v | M+v | M | V+v | V | V+c | A | A | V |
| Risques ; Autres éléments | M+v | M+v | M | V+v | V | M+c | A | A | V |
| Budget et charge | M+v | M+v | V | V+v | V | A | A | A | M+v |
| Réunions | M | M | M | V | V | V+c | M | A | A |
| Enregistrements et transcriptions | M | M | V | V | V | A | M | A | A |
| Documents | M | M | M | V | V | M+c | V+c | A | V |
| Importer et connecteurs ; Utilisation de l'IA | M | M | A | A | A | A | A | A | A |
| Historique et journal | V | V | V | V | V | V | V | A | V |
| Portefeuille | M | M | V | V | V | A | A | V | M |
| Créer un projet | M | M | A | A | A | A | A | A | A |
| Méthodes et Studio | M+v | M | V | V | V | V | V | V | V |
| Modèles de documents | M+v | M | V | V | V | A | V | A | V |
| Comptes et droits ; Sauvegardes et export ; Connexions et réglages | M | A | A | A | A | A | A | A | A |

Sources [D] et choix [P] : Administrateur = « toutes les capacités » (permission `all` gardée, méthodes sans précision et méthodes
futures comprises) ; Responsable, Contributeur, Observateur : contenu actuel (`presets.ts` l. 19-38, 55-60) redit en lignes, sauf ce que les décisions ferment
(importer, IA, connexions, sauvegardes) ; Importer et
IA : Administrateur et Responsable seulement [D REV-DR-11, REV-IA-5 c] ; Méthodes : STU-4 et REV-ST-2 ; Modèles de documents : REV-DO-1 ;
Sauvegardes : REV-DE-3 (a) ; Connexions : REV-DR-12 (f) ; Intervenant et Secrétaire « cochent « seulement ce qui le concerne » sur les
actions » [D REV-DR-12 a, texte du bloc, `droits-themes` l. 417-420] ; Secrétaire : Réunions sur Modifier, il rédige, publie, transcrit et
rejette, sans ouvrir ni accepter l'action proposée (exemple de la question 2, `droits-themes` l. 166-170) ; Direction : liste des projets
avec leur vrai statut (I-3), phases, portefeuille [D REV-PI-2 ; domaine C l. 419-421] ; Gestionnaire financier : budget, charge et
capacités partagées. **Le Valideur change** : il garde « Valider » partout où la ligne l'a, mais n'a plus `items.transition` seul ni
`meetings.publishMinutes` seul (publier = Modifier sur les réunions, REV-RE-5 a) [P]. Le contenu des modèles est montré au propriétaire
avec la maquette de G2, comme la préparation du thème 1 le prévoyait (« à traiter avec la maquette de la grille, pas une question
aujourd'hui », `droits-themes` l. 76-77).

#### 2.2.5 Mode personnalisation

[D REV-DR-3 : « modifier la grille simple afin qu'elle réponde a notre besoin et donc ajouter ou supprimer des éléments, role, etc »] [P] :
- **Lignes de l'espace** : la définition des lignes est une donnée de l'espace (`access_settings`, clé `grid_lines`, JSON
  `project-os/access-grid-lines` v1 ; absente = lignes fournies). L'administrateur (ligne « Comptes et droits ») ajoute, supprime,
  renomme, regroupe des lignes, déplace une capacité d'une ligne ou d'un niveau, rattache un type nommé à une ligne d'éléments. Méthode
  nouvelle `access.setGridLines` (administration), répliquée comme les autres données d'accès. Une capacité retirée de toute ligne n'est
  plus accordée que par une permission avancée ou par « toutes les capacités ».
- **Rôles et modèles** : créer, copier d'un modèle, modifier, supprimer (méthodes existantes) ; chaque rôle a sa grille et, en mode avancé,
  des permissions en plus (éditeur actuel `RoleEditor.tsx` : les « 365 gestes cachés en mode avancé » de REV-DR-3).
- **Interdits** : « modifier sans voir » n'est pas réglable [D REV-DR-8] — la case ne le permet pas, une permission avancée qui le ferait est
  annoncée « sans effet : pour modifier, il faut voir » dans l'aperçu et LIRE la rend inerte ; aucun droit par champ [D REV-DR-12 h] ;
  aucune vue réservée [D D-UC08-6].
- **Délégation sans élévation** (`delegation.ts`) : un compte ne délègue que des cases qu'il détient, sur la même portée ou une portée plus
  étroite (« trait » plus étroite que projet ; une case `mine` plus étroite que la même sans `mine`) ; seul l'administrateur change les
  lignes.

#### 2.2.6 Compatibilité avec les rôles actuels et migration des espaces existants

- **Rôles existants** : `grid` nul, permissions inchangées ; ils décident comme aujourd'hui (LIRE seule s'ajoute). L'écran les montre dans
  la grille par une **lecture approchée** (pour chaque ligne, le niveau entièrement couvert par leurs permissions), avec la mention
  « permissions avancées en plus » s'il en reste. **Conversion** à la demande de l'administrateur, avec l'écart affiché capacité par
  capacité (ce qui serait gagné ou perdu) ; jamais en silence.
- **Schéma** : migration additive nouvelle `access.0003_role_grid` (`ALTER TABLE access_roles ADD COLUMN grid TEXT`) ; aucune migration
  livrée n'est touchée (règle 11) ; entrée dans `tests/unit/migrations-frozen.test.ts` par la coordination.
- **Modèles** : un espace déjà en équipe ne reçoit pas d'office les quatre nouveaux modèles ; l'écran propose « Ajouter les modèles
  manquants » (rôles non attribués) ; à l'activation du mode équipe, les neuf sont créés.
- **Postes et points anciens** : un point qui ne connaît pas `grid` refuse un `access.createRole` ou `updateRole` qui le porte (schéma
  strict) : refus montré, travail gardé (dossier de récupération de `sd-T1c`) ; le point se met à jour d'abord (limite écrite). Un poste
  ancien qui reçoit un rôle à grille décide sur ses seules permissions avancées (moins de droits, jamais plus).
- **Portée reçue** (`reach.ts`, même fonction au poste et au point) : `entire` si le compte lit tout le projet — « Projet » sur Voir et chaque
  ligne d'éléments sur Voir sans « le concerne », ou lecture sans règle de tout le projet par permission avancée ; sinon `partial` dès qu'une
  lecture existe [D R-48 (b), devenue automatique]. Changement : un compte qui avait « Lire un projet » sans lire tous les types ne reçoit
  plus sur son PC que ce qu'il lit. Fichiers de SD touchés par l'effet (`sync/service.ts` `entireProjectsNow` l. 814-822,
  `sync-server/authority.ts` `partialCopies`) : relecture et essais de SD (§3.11).

#### 2.2.7 Ce que la grille ne fait pas en v1

- **IA sur une copie partielle** [D REV-DR-9 ; Q-RO-IA reportée ; D5 (b)] : en v1, `providers.preview`, `run`, `ask`, `askPreview`,
  `recordings.previewExtraction` et `extractActions` sur un projet sont refusés au compte dont la portée reçue sur ce projet est `partial`,
  même si sa ligne « Utilisation de l'IA » est sur Modifier (message : « En première version, l'assistant ne travaille que sur un projet
  que votre compte voit en entier. ») ; prédicat mémorisé par (compte, projet, opération), conception reprise de RO-2 (relecture du tour 2,
  majeur 3 : R5n7 à 92 s sans mémo). L'assistant Administration et `providers.test` n'y sont pas soumis (cibles d'espace).
- **Remplissage d'une partie du CDC** [D REV-DR-12 c] ; **droits par champ** [D REV-DR-12 h] ; **vue réservée** [D D-UC08-6] ; **assistant
  Administration dans la grille** [D REV-DR-12 g].

#### 2.2.8 Points que la coordination tranche avec le contrat

(1) portée « trait », ou à défaut compilation en portées « type » méthode par méthode (moins sûre : une clé de type peut changer de sens
d'une méthode à l'autre) ; (2) `mine` comme champ de la permission ou comme forme nouvelle de `rule` ; (3) lignes de l'espace dans
`access_settings` ou dans une table propre ; (4) liste exacte des capacités « qui font avancer » ; (5) une ou trois lignes d'espace pour
l'administration ; (6) libellés à l'écran (« Valider » ; « Publier » sur Méthodes et Modèles).

### 2.3 Contenus d'une réunion : une règle par information (FRR intégrée, FIP)

> La réunion montre ce qu'elle a écrit ; elle ne lit pas l'élément [D D-UC08-7 (1), D-UC08-8]. Avec la grille, « ne lit pas l'élément » se
> dit de la ligne de l'élément (Aucun, ou « le concerne » qui ne le couvre pas).

| Information | Compte qui ne lit pas l'élément | Responsable |
|---|---|---|
| i1. Élément créé par une proposition de création | titre consigné et référence ; champs et état retirés | FRR (intégrée) ; FIP-a, FIP-b |
| i2, i6. Proposition acceptée ; élément visé par une modification | champs, `expected`, `toState`, `baseRev` neutralisés | FRR (intégrée) |
| i4. Élément voisin d'une alerte | retiré | intégré |
| i5. Élément repris à l'ordre du jour | titre du point, non ouvrable ; invité : neutre (Q-3) | — |
| i7. Compte rendu | tel quel [D] ; brouillon lisible de qui voit les réunions [D REV-DR-12 d] | — |

### 2.4 Contrats et fichiers partagés

| Contrat ou fichier | Responsable | Tranches | Nature |
|---|---|---|---|
| `src/core/contracts/api/access.ts` (grille, portée « trait », `mine`, `access.setGridLines`, paramètre `grid`) | **Coordination** (G0) | G1a, G1b, G2 | additif ; journal CONTRACTS.md §8 |
| `src/core/access/{domains,grid}.ts` (nouveaux), `catalog.ts`, `presets.ts`, `decision.ts`, `targets.ts`, `designation.ts`, `delegation.ts` | COORD, C-3 (zone IDENTITE) | G1a, G1b ; RJ (une ligne de `catalog.ts`) | file de `catalog.ts` |
| `src/backend/modules/access/{service,reach,index,migrations}.ts` | COORD, C-3 | LIRE, FIP-a, G1b, G3, T1a, T1c, T1g-n, T2a | file d'`access/service.ts` |
| `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | COORD, C-3 | **PW** seule | règle retirée ; `EXTRACTION_SEND` gardée |
| `src/backend/modules/meetings/service.ts`, `meetings/guests.ts` | COORD, C-3 (zone UC08) | ACCEPT (en construction) ; FIP-a ; T1g-n | une tranche à la fois |
| `src/backend/modules/documents/service.ts` | **zone SD**, passage C-3 cédé (plan de reprise, (a)) | REGEN (en construction) | une tranche |
| `src/backend/modules/documents/{index,managed}.ts`, `sync-server/authority.ts`, `sync/service.ts` | zone SD | FIP-a, FIP-b ; effet de G1b (portée reçue) | rang au moment A |
| `src/renderer/features/access/**` | COORD (écrans du noyau) | G2 | — |
| `docs/guide/**`, `tests/unit/guide-limites-uc08.test.ts` | COORD (S) | G4a, FIP-b, G4b, T2b | file `docs/guide/**` |

### 2.5 Compatibilité avec les postes et les points anciens

- LIRE, ACCEPT : décisions du noyau à l'origine et au point (le point rejoue l'opération par le dispatcher, comme pour E2), jamais au rejeu
  reçu. Un point ancien accepte ce qu'un poste à jour refuse (limite) ; un poste ancien envoie ce que le point à jour refuse (refus montré,
  travail gardé).
- REGEN : décision locale (`documents.*` n'est ni capté ni rejoué) ; la vérification au serveur que demande REV-DO-3 (a) relève de SD.
- G1b : le point d'abord (schéma strict, §2.2.6) ; portée reçue identique au poste et au point (même fonction).
- RJ, FIP-a, FIP-b, T1a, T1c : comme en v17 (point ancien : état d'aujourd'hui).

### 2.6 Sécurité

- **Aucun contenu dans un refus** : LIRE refuse avant le gestionnaire (rien n'est rendu) ; REGEN et ACCEPT : un seul message, sans titre,
  référence, nombre ni valeur ; un projet hors de la liste du compte n'est pas nommé (`shownName`, l. 763-764).
- **Ligne brute pour l'existence** : LIRE et ACCEPT reconnaissent l'élément visé par sa ligne de la table `items`, sans analyser ses
  champs (leçon d'E2 : `lookup.item` analyse le JSON et lève sur une ligne corrompue avant la décision) [V : sonde a, cas « ligne de
  réunion corrompue » d'`acces-rattachement-reunion` rouge sous la garde naïve, vert sous la sonde b].
- **Refus distinguables** : `readRequired: true` (LIRE), `reason: 'generation_unread'` (REGEN), `reason: 'proposal_acceptance'` (ACCEPT).
- **Charge** : LIRE ajoute au plus deux décisions par écriture visée (aucun parcours du catalogue) ; « le concerne » : une requête de
  participants ou de liens par élément, mémorisée par opération ; IA partielle : prédicat mémorisé (§2.2.7).
- **Revue indépendante obligatoire** : LIRE, REGEN, ACCEPT, RJ, PW, FIP-a, FIP-b, G1a, G1b, G3, T1a, T1c, T1g-n, T2a.

### 2.7 Limites de cette version

- Pas de droits par champ ni de vue réservée [D] ; le compte rendu nomme les éléments et leurs titres (i7) ; « Préparer le compte rendu »
  reste ouvert à tout rédacteur de la réunion (D-UC08-7 (2), R1), automatique avec la ligne Réunions.
- **Création hors de LIRE** : la réponse d'une création rend l'élément créé, dont les valeurs viennent de l'appel ; ACCEPT exige la lecture
  de l'élément à créer pour une acceptation en réunion.
- **Refus décidés à blanc non tracés** : REGEN, ACCEPT, E2-b, règle 3 d'E2 et `applyDivergence` ne laissent pas de trace au journal des
  refus.
- **Valideur avant la grille** : il garde l'acceptation, en réunion comme hors réunion, par sa capacité `proposals.accept` décidée sur
  l'élément (ACCEPT, branche « Valider ») ; la lecture d'un élément à créer n'est décidée qu'en réunion.
- Rattachement à une réunion (E2) : critère « est une réunion » par le trait ; limite de la migration qui le retire (note d'E2).
- « Vérifié » (R-30) demande Windows, deux postes réels et la recette humaine ; l'essai à deux vrais PC est reporté (REV-EQ-5 b).

## 3. Tranches fonctionnelles

« Terminé » : parcours réel dans l'application assemblée, `npm run verify` vert après fusion à blanc (CONTRACTS.md §6). **Modèle et
effort** (`docs/chantiers/README.md` l. 29-42 ; une tâche d'accès monte d'un cran) : construction d'une tranche d'accès Opus 5.5, xhigh
(LIRE, REGEN, ACCEPT, G1b) ou high (RJ, PW, FIP, G1a, G3, T1, T2a) ; relecture hostile Opus 5.5, xhigh ; écran Opus 5.5, high ; guides
Sonnet 5.5, medium, relus par Opus 5.5, high.

### 3.0 Intégrées

T0 (`0489843f`), T1e (`53108180`), T8 (`989041f2`), E2 (`c674e4a3`), ACC-1a (`ac9058c7`), RO-1 (`785839a7`), T8-b (`f0876a86`) ;
**E2-b et FRR** (`45794a5f`, 2026-10-20 ; §9).

### 3.1 LIRE : pour modifier, il faut voir, pour tout compte (UC08-E1-LIRE, REV-DR-8) — prête (file d'`access/service.ts`)

- **UC.** UC-08 (M1, constats E1 et E1-b), UC-36 ; [D] UC08-E1-LIRE : « même règle que pour Zoé, on ne modifie que ce qu'on peut lire ; Wil
  est refusé tant que ses rôles ne lui donnent pas aussi la lecture ; aucune fuite, une petite tranche de plus » ; REV-DR-8 : « Oui, partout
  (Recommandé) » (grille, personnalisation, serveur, génération, IA).
- **Règle** [P] : en mode équipe, pour **tout compte**, une capacité de nature écriture ou administration (non « toujours permise ») dont la
  cible désigne un **élément enregistré** n'est accordée que si le même compte **lit cet élément** par la décision ordinaire : `items.get`
  sur la cible, ou, pour un élément dont le type porte le trait `meeting`, `meetings.get`, et pour le trait `document`, `documents.get` —
  la lecture qui rend cet élément dans son module [V : Sec lit la réunion par `meetings.get` et reçoit déjà l'élément entier dans
  `MeetingDetail.meeting`]. Aucune permission dérivée (invité, copie) n'en tient lieu : la surface d'un invité est bornée à la copie
  (`GUEST_READ_METHODS`, `reach.ts` l. 114-122), et une écriture lui rendrait le détail de la réunion. Jamais au rejeu reçu ; mode
  individuel inchangé ; lectures et méthodes « toujours permises » hors de la règle.
- **Élément visé** : (a) `target.objectId` s'il a une ligne dans la table `items` (suppression logique comprise), reconnue **par sa ligne
  brute**, sans analyser ses champs (§2.6) ; (b) sinon, dans `check()`, l'élément rendu par le module qui connaît l'identifiant
  (`lookupWith(modules).moduleTarget`) : la réunion d'un point d'ordre du jour, d'un participant, d'une pièce jointe ou d'une proposition de
  réunion (`meetings/access.ts` l. 35-40) — sans quoi Wo modifierait un point de l'ordre du jour d'une réunion qu'il ne lit pas.
- **Où** : (1) `check()`, après la décision ordinaire, les permissions dérivées et les fichiers sources, avant `if (decision.allowed)
  return;` (l. 825) ; (2) `authorizeServiceWrite`, après une décision de service accordée (l. 628), pour une cible d'élément, hors rejeu
  reçu : les écritures de service (connecteur, import, extension, assistant, report d'un écart) et les décisions à blanc des modules
  (`decidedForCaller`, `applyDivergence`) suivent la même règle. Fonction privée `readsElement(account, target)`, réemployée par T2a.
- **Ce qui est couvert** : `items.update`, `transition`, `delete`, `restore` ; `proposals.create` d'une modification ou d'une transition,
  `proposals.accept`, `reject` d'une proposition sur un élément (règle `proposal`, `targets.ts` l. 161-172) — ce qui referme P4 de FRR
  (Rex recevait `expected` et `baseRev`) et rend « le voir » à la voie `proposals.accept` pour un élément existant ; les écritures de module
  sur un élément (`meetings.*` sur `meetingId` ou sur une partie de réunion, `recordings.*` résolues à la réunion, `documents.*` sur
  `documentId`, dont `generate` d'un document existant). **Hors de la règle** : la création (aucun élément enregistré : `newItem`,
  `project()`), les cibles d'espace et de projet sans objet, les entités qui ne sont pas des éléments (lien, connexion, lot d'import,
  attribution).
- **Refus** [P] : `FORBIDDEN`, message « Modification refusée : le compte « X » ne peut pas lire cet élément ; pour modifier, il faut voir.
  Demandez la lecture à une personne qui gère les droits de l'espace. », détails habituels de `check()` (`capability`, `label`, `account`,
  `projectId` masqué hors de la liste du compte, `objectId` si le projet est montré) **plus `readRequired: true`** ; trace `recordDenial` ;
  le gestionnaire n'est pas appelé : rien n'est rendu. Service : `{ allowed: false, message: « Écriture refusée pendant <opération> : … »,
  details: { capability, account, operation, readRequired: true } }`.
- **Fichiers** : `src/backend/modules/access/service.ts` (`check`, `authorizeServiceWrite`, `readsElement`) ; nouveau
  `tests/integration/acces-lire-pour-modifier.test.ts` ; essais existants adaptés (relevé ci-dessous). Aucun contrat, aucune migration ;
  guides : clause écrite par G4a.
- **Lancement** : prête. File d'`access/service.ts` : `uc08-FRR` (intégrée `45794a5f`) → **`uc08-LIRE`** → `SEC-2c` → `uc08-FIP-a` →
  `uc08-G1b` → … (C-30) ; C-3 d'`access/**` à COORD pour `uc08-LIRE` (C-31). Aucune autre tranche en construction sur ce fichier [V : §1.5].
- **Essais** (`acces-lire-pour-modifier`, mode équipe ; « rouge » : échoue avant LIRE ; chaque refus vérifie `readRequired: true`, l'absence
  de tout contenu de l'élément dans la réponse d'erreur et l'élément inchangé, relu par l'administratrice) :
  - **rouges** [V : sonde v18] : **Wil** (écrit le type action, ne lit rien ; portée `none`) : `items.update`, `items.transition`,
    `items.delete` d'une action dont la description contient « SECRET-E1 » ; **WilP** (« Lire un projet », écrit les actions sans les
    lire ; portée `entire`) ; **WilR** (lit les actions sous « @moi », écrit le type action) sur une action qui ne le nomme pas ; **Wo**
    (écrit les réunions sans les lire) : `meetings.updateNotes`, et `meetings.updateAgendaPoint` d'un point de cette réunion (élément tenu
    par le module) ; **Rex** (lit les réunions, groupe `proposals` en écriture) : `proposals.reject` d'une modification d'un élément qu'il
    ne lit pas (P4 de FRR) ; **écriture de service** : `session.checkServiceWrite` d'une opération « import » de Wil, `items.update` d'une
    action → `{ allowed: false, details.readRequired: true }` ;
  - **gardes** : **Lea** (lit et écrit tout) : modification acceptée, réponse complète ; **WilR** sur une action qui le nomme : acceptée ;
    **Sec** (groupe `meetings` entier, sans `items.get`) : `meetings.updateNotes` accepté (lecture de l'élément par son module) ; création
    d'une action par Wil : inchangée ; mode individuel : inchangé ; rejeu reçu d'une écriture de Wil acceptée par le point : appliqué ;
    **ligne de réunion corrompue** (`acces-rattachement-reunion`, champs illisibles) : aucune `WORKSPACE_INVALID` avant la décision ;
  - **mutations** : garde retirée → Wil passe ; lecture du projet (`projects.get`) au lieu de l'élément → WilP passe ; lecture décidée sur la
    cible typée sans sujet → WilR (action qui le nomme) refusée ; permissions dérivées comptées → « Wil invité d'une réunion qui a produit
    l'action » passe ; point (2) retiré → l'écriture de service est accordée ; élément de module ignoré (b) → Wo modifie le point de l'ordre
    du jour ; `items.get` seul (variante stricte) → garde Sec rouge ; existence par `lookup.item` → cas de la ligne corrompue rouge.
- **Essais existants qui deviennent rouges** [V : suites complètes sous les sondes a et b, §1.4] : **un seul cas**.

  | Fichier (responsable) | Cas | Cause | Adaptation, par qui |
  |---|---|---|---|
  | `tests/integration/acces-fuites-preparation-divergences.test.ts` (COORD : chantier `fuites-preparation-divergences` intégré ; modifié par FRR) | « meetings.updateNotes et meetings.setMeetingType : même détail réduit que meetings.get (lecteur-rédacteur, rédacteur seul) », l. 279 | Wo écrit la réunion par une permission d'objet sans la lire : `meetings.updateNotes` lui est désormais refusé | **LIRE**, annonce P-6 : la partie Wo devient « refus `FORBIDDEN`, `readRequired: true`, notes inchangées, relues par l'administratrice » ; la partie Rui (lit et écrit la réunion) ne change pas ; la limite « Wo garde i2 et i6 » de FRR tombe (§9) |

  **Verts dont le refus vient désormais de LIRE** (la revue de LIRE vérifie que le refus que chaque cas examine reste essayé par un
  compte qui lit l'élément, sinon LIRE ajoute ce cas, annonce P-6) : `access-recordings` (Max, transcription et extraction en écriture
  sans lecture), `access-review-r1` R7 (Carla), `acces-canaux-reunion` C6c (Wil, `proposals.create`), `acces-fuites-preparation-divergences`
  (Typ ×3, Pre ×1 : `applyDivergence`, écriture de service). **Verts par la seule lecture du module**, rouges sous la variante stricte :
  `meetings-access` (Ana : points et participants), `access-review-r3` T4 (Cid : `documents.importVersion`).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 2 à 3,5 h.

### 3.2 REGEN : générer exige de lire chaque élément que le modèle utilise (UC08-REGEN, REV-DO-3 a) — en construction

- **UC.** UC-08 (M1-h), UC-25, UC-36 ; [D] UC08-REGEN (« celui qui génère le CDC complet doit tout voir ») ; REV-DR-8 ; REV-DO-3 (a)
  (« générer exige de tout voir, PC et serveur, en priorité »).
- **Règle** [P, consigne de la session] : `documents.generate` — régénération d'un document existant (`documentId`) comme création d'un
  document rempli depuis un modèle — et **toute génération qui remplit un modèle avec les objets du projet** ne sont permises qu'au compte
  qui **lit chaque élément que le modèle utilise** ; à défaut d'un calcul sûr, chaque élément vivant du projet et sa fiche. **Le prédicat
  n'est jamais « portée `entire` »** ni « lit tout l'espace » ; il vaut pour tout compte en mode équipe ; mode individuel inchangé.
- **Éléments utilisés** (déduits des correspondances de la version du modèle et du contexte, comme `buildRenderModel`) : la fiche du projet
  si une correspondance lit `project.*` (« Lire un projet ») ; le document si une correspondance lit `doc.*` ; pour chaque liste, **tous**
  les éléments vivants du type listé, quel que soit le filtre `open`/`closed` (`listItems`, `sources.ts` l. 344-353 : le filtre lit l'état
  de chacun) ; tout élément désigné par un champ « référence » lu (`fieldText` l. 270-275) ; rien pour `generation.*`.
- **Décision** : à blanc (`session.checkServiceWrite`, méthode de lecture), pour le compte de l'appel, opération `document` (même
  construction qu'`applyDivergence`) ; raccourci de charge par type listé (cible typée sans objet), accordé seulement à une lecture sans
  condition de tout le type.
- **Où** : **avant toute écriture** — pour une régénération, avant la conservation d'une modification hors application (`syncOne(…,
  'refuse')`, l. 1690, qui peut enregistrer une version) ; pour une création, dans la transaction, après `buildRenderModel` (l. 1738) et
  avant le premier fichier (l. 1741), le document créé étant annulé avec elle [V : construction `9aa5d475`]. Refus : aucun
  fichier, aucune version, aucun événement.
- **Refus** : `FORBIDDEN`, un seul message quel que soit l'élément illisible : « Génération refusée : le modèle reprend des éléments que le
  compte « X » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu'il reprend. Demandez cette lecture à
  une personne qui gère les droits de l'espace. » ; détails `{ capability: 'documents.generate', reason: 'generation_unread' }` ; non
  tracé (décision à blanc).
- **Hors de REGEN** : l'aperçu d'un modèle avec les données d'un projet garde son refus plus large (qui ne lit pas tout l'espace,
  `access/service.ts` l. 1229) ; `meetings.generateMinutes` n'est pas une génération de modèle (R1) ; le CDC partiel (REV-DR-12 c).
  **À partager** [P] : la fonction « lit chaque élément » sert aussi à « valider, clôturer, photographier exige de tout voir »
  (REV-PI-5 d, PIL ou COORD) et au compte rendu Word ou PDF avec un modèle (REV-RE-4, PIL) : elle est exportée par le module des documents
  ou placée dans `access` à G1b, au choix de la coordination (C-32).
- **Serveur** [D REV-DO-3 (a)] : le point ne rejoue pas `documents.generate` ; vérifier au serveur qu'une version générée l'a été par un
  compte qui lit tout ce que le modèle reprend relève de **SD** (dépôt de la version au point, `sync-server/authority.ts`) ; note P-9.
- **Fichiers** : `src/backend/modules/documents/service.ts` (`generate` et fonctions privées) ; `tests/integration/acces-regeneration.test.ts`
  (nouveau, nom retenu par la construction `9aa5d475`, hors des essais `documents*` de la zone SD). Aucun contrat, aucune migration, aucun écran (`GenerateDialog.tsx` l. 33 affiche
  l'erreur par le chemin commun).
- **Essais** (repris de la v17, sonde du tour 3) : rouges **Zed** (« Lire un projet », lit et écrit les notes ; portée `entire`), **Wno**
  (portée `none`), **Zcr** (création), **Rul** (« @moi », une action ne le nomme pas), **RulF** (action terminée hors de la liste
  « ouvertes »), **Ref** (champ « référence » vers une décision non lue) ; gardes **Lea**, **Typ** (lit les types sans règle, sans tout
  l'espace), **Lcr**, mode individuel ; mutations : prédicat « portée non partielle », prédicat « lit tout l'espace », filtre appliqué avant
  la décision, raccourci accordé à une permission à règle, références non suivies, décision après la conservation ou après le premier
  fichier (« aucune version de plus » échoue), message qui nomme l'élément ; charge : 1 500 actions sous 5 s.
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 2 à 3,5 h.

### 3.3 ACCEPT : accepter exige le droit de créer, de modifier ou de valider l'élément visé, et de le voir (REV-RE-1) — en construction

- **UC.** UC-08, UC-29, UC-33, UC-36 ; [D] REV-RE-1 : « tout doit être géré avec les droits et les profils » ; REV-DR-8.
- **Constat** [V : sonde v18] : `meetings.acceptProposal` est en `entity()` (`catalog.ts` l. 259), résolu au projet par l'historique ; la
  création ou la modification qu'elle porte passe par les services du noyau hors opération de service, donc sans décision
  (`session.authorizeServiceWrite` sans effet, `session.ts` l. 343-346). Max (lit tout, écrit les réunions) crée une action sans « Créer un
  objet ».
- **Règle** [P, consigne de la session ; REV-RE-1 : « Valider » ou « Modifier » sur le domaine créé] : accepter en réunion n'est accordé
  que si le compte de l'appel **voit** l'élément visé et a, sur cet élément, **ou bien** le droit de faire lui-même l'écriture que porte la
  proposition, **ou bien** la capacité propre « Accepter une proposition » (`proposals.accept`, décidée sur l'élément visé ou à créer,
  P36-2 : la forme d'aujourd'hui de « Valider », que la case de la grille compilera) ; décidé à blanc (`decidedForCaller`,
  `core/proposals.ts` l. 160) sur la vraie cible, avec les valeurs retenues :
  - création : `items.create` (ou `proposals.accept`) et `items.get` sur l'élément à créer (projet, type, titre et champs de la proposition
    et des modifications de l'acceptation, état initial du workflow, champs calculés) ;
  - modification : `items.get` sur l'élément courant ; `items.update` sur l'élément tel qu'il serait (ou `proposals.accept`) ;
  - transition : `items.get` ; `items.transition` vers l'état proposé (ou `proposals.accept`).
  Avant toute écriture ; élément visé introuvable : cible non résolue ; jamais au rejeu reçu (`attachmentCheckedHere`) ; à l'origine et au
  point ; toujours accordé en mode individuel. Avec LIRE, accepter en réunion exige aussi de lire la réunion (élément rendu par le
  module). Refus `FORBIDDEN`, un seul message sans titre ni valeur, `reason: 'proposal_acceptance'`.
  **Aucune permission nouvelle** : la case « Valider » vient avec la grille, qui la compile en `proposals.accept` sur les éléments de la
  ligne ; ACCEPT n'a alors rien à changer. Le rejet ne change pas. Variante écartée : l'écriture équivalente seule (sonde b, stricte) ôterait
  au préréglage Valideur, qui n'a ni « Créer » ni « Modifier un objet », l'acceptation en réunion jusqu'à la grille [V : ValM refusé].
- **Voie `proposals.accept`** : déjà décidée sur l'élément visé ou à créer par sa capacité propre (`catalog.ts` l. 202, P36-2) ; elle
  n'est concernée que par « le voir » : pour un élément existant, LIRE l'exige ; pour une création, la lecture de l'élément à créer n'est
  pas décidée (limite jusqu'à G1b, où « Valider » compile la lecture) [P : aucun préréglage n'a `proposals.accept` sans lecture].
- **Écart relevé dans l'arbre de construction** [V : `0c771547` et sa reprise en cours, `git diff` vers 15 h UTC] : la lecture de
  l'élément à créer n'y est pas décidée pour une création ; la consigne (« et de le voir ») la demande ; à ajouter avant la livraison, ou à
  justifier par la relecture (les valeurs rendues sont celles de la proposition, que le compte lit).
- **Fichiers** : `src/backend/modules/meetings/service.ts` (`assertAcceptable`, appelé dans `acceptProposal` avant les alertes et
  `proposals.accept`) ; `tests/integration/acces-acceptation-proposition.test.ts` (nouveau) ; essais existants adaptés.
- **Essais** : rouges **Max** (lit tout, groupe `meetings` en écriture) : acceptation d'une création d'action, d'une modification et d'une
  transition ; **MaxL** (écrit les actions sans les lire) : modification refusée ; **Cara** (« @moi », crée des actions à son nom) :
  création d'une action qui ne la nomme pas refusée ; gardes **Lea** et **Basile** (écrit les actions), Cara sur une action qui la nomme,
  mode individuel, rejeu reçu ; **ValM** (lit tout, `proposals.accept` sur les actions, `meetings.acceptProposal`) : accepté (branche
  « Valider ») ; mutations : contrôle retiré, valeurs de la proposition sans les modifications de l'acceptation (Cara passe), lecture
  omise, branche « Valider » décidée sur le projet au lieu de l'élément, écriture décidée sur le projet, message qui nomme l'élément.
- **Essais existants touchés** [V : sondes a et b, §1.4] : **aucun**, ni sous la forme retenue (sonde a, deux voies) ni sous la variante
  stricte de la voie des réunions (sonde b : aucun refus d'ACCEPT dans la suite) ; seule la variante stricte de la voie `proposals.accept`
  (écartée) rendrait rouges les deux acceptations de Val (`access-service-writes`, P36-2, l. 175-176).
- **Modèle et effort** : construction Opus 5.5, xhigh ; relecture Opus 5.5, xhigh. **Estimation** : 1,5 à 3 h.

### 3.4 RJ : rejet d'une proposition de réunion décidé sur la réunion — en file (`catalog.ts` : après `sd-T1c`)

- **UC.** UC-08 (M9), UC-29 ; [D] UC08-RJ-TOUS (« toute personne qui peut modifier une réunion peut en rejeter les propositions […] ;
  l'acceptation ne change pas ») ; devenu automatique avec la grille (ligne Réunions), mais la décision ne voit pas encore le type : RJ en
  est la condition, pour la grille comme pour les rôles d'aujourd'hui.
- **Comportement** [V : `t2-RJ` ; ligne rejouée sur toute la suite, aucun essai existant changé, `full-rj.txt`] : `catalog.ts` l. 260,
  `entity()` → `moduleEntity()` ; le module rend la réunion de la proposition (`meetings/access.ts` l. 35-40), typée par `fromModule` ;
  proposition hors réunion : même « Cette proposition ne provient pas d'une réunion. » (`meetings/service.ts` l. 1088) ;
  `meetings.acceptProposal` ne change pas. Avec LIRE, le rejet exige aussi de lire la réunion.
- **Suite à G1b** [P] : les autres écritures `meetings.*` en `entity()` (points, participants, pièces jointes : `catalog.ts` l. 247-256) ont
  le même défaut ; G1b les passe en `moduleEntity()` avec la portée « trait », relevé compris.
- **Fichiers** : `src/core/access/catalog.ts` (une ligne) ; `tests/integration/acces-rejet-reunion.test.ts` (nouveau).
- **Essais** : rouges **MaxE** (lit tout, n'écrit que le type réunion) et **MaxO** (n'écrit que l'objet Copil) rejettent une proposition de
  Copil ; gardes MaxO2 (objet Copil2) et TiaE (type action) refusés, Basile accepté, `meetings.acceptProposal` inchangé (mutation :
  acceptation typée aussi), proposition hors réunion, rejeu au point réel.
- **Modèle et effort** : Opus 5.5, high ; relecture xhigh. **Moment A** : C-3 (`catalog.ts`). **Estimation** : 1 à 2 h.

### 3.5 PW : retrait de la règle de lecture seule de `partial-write.ts` — prête

- **Pourquoi** [D REV-DR-9] : la règle pure de RO-1 (intégrée `785839a7`) impose une lecture seule au compte partiel, avec des exceptions ;
  elle n'a aucun appelant et la décision qui la fondait est remplacée. La laisser, c'est laisser une règle contraire aux décisions qu'une
  tranche future pourrait brancher.
- **Contenu** : `partial-write.ts` ne garde que `EXTRACTION_SEND` (valeur et export inchangés : `{ method: 'providers.run', topLevelMethod:
  'recordings.extractActions' }`), avec l'en-tête « Envoi à l'assistant fait par l'extraction des actions d'une transcription, reconnu par
  E2-b (`providers/service.ts`, refus avant l'envoi). La règle de lecture seule du compte partiel (RO-1, `785839a7`) est retirée : la
  grille fait foi (REV-DR-9). » ; tout le reste est retiré (listes, `PartialWriteCall`, `partialWriteRule`, `partialWriteRefused`,
  `partialWritePreview`, `explainPartial`, textes). Le nom du fichier est gardé pour ne pas toucher `providers/service.ts` (file d'AP :
  `ap-T3` pourra déplacer l'import, note P-9).
- **Essais** : `tests/unit/acces-lecture-seule-regle.test.ts` réduit à `EXTRACTION_SEND` (valeur exacte, gelée) et à « le module n'exporte
  rien d'autre » ; mutation : constante retirée → `npm run typecheck` échoue sur `providers/service.ts`.
- **Fichiers** : les deux ci-dessus (C-3 accordée à `uc08-RO-1s`, à reporter sur `uc08-PW`, C-33). **Modèle et effort** : Opus 5.5, high ;
  relecture high. **Estimation** : 0,5 à 1 h.

### 3.6 G4a : guides selon la revue (cellule UC-08) — prête (`docs/guide/**`)

- **Contenu** : la cellule UC-08 de `docs/guide/etats.md` (l. 16) et de `03-methodes-studio.md` (l. 9) est réécrite : décisions du
  2026-10-20 citées (REV-DR-8 à REV-DR-12) ; lecture seule du lecteur partiel, trois modes, « Mon travail » de la demande d'accès, écritures
  de réunion « gardées » : **retirés** (décisions remplacées) ; grille simple, neuf modèles, personnalisation : « conçu, non disponible » ;
  « pour modifier, il faut voir » (LIRE), génération (REGEN), acceptation (ACCEPT) : `<état>` (« intégré, non vérifié de bout en bout » ou
  « conçu, non disponible » selon l'intégration) ; limites gardées (droits par champ, vue réservée, compte rendu, copie partielle reçue en
  lecture seule jusqu'à REV-DR-6).
- **Essais** : `tests/unit/guide-limites-uc08.test.ts` réécrit : présence des décisions et des états, absence de « lecture seule du lecteur
  partiel : conçu », de « demande d'accès », de « mode « lecture et modification » » ; mutations : un segment retiré, un état faux.
- **Lancement** : premier de la file `docs/guide/**` (RO-2 supprimée) ; une seconde passe à l'intégration de LIRE, REGEN ou ACCEPT si elle
  vient après G4a (clause `<état>`). **Modèle et effort** : Sonnet 5.5, medium, relu par Opus 5.5, high. **Estimation** : 1 à 2 h.

### 3.7 FIP-a et FIP-b : l'invité et ce que produit la réunion (M1-g) — en file

- **FIP-a** (poste détenteur ; `fuites-invite-produits`, partie 1) [D 10A, Q-14, Q-DOC (a)] : la permission dérivée « invité » couvre la
  réunion, ses pièces jointes et ses documents produits ; pour une décision ou une action produite, elle ne s'applique que si la portée du
  compte est autre que `partial`. Fichiers : `modules/types.ts` (`guestRelation`, `ManagedDocumentPorts`), nouveau
  `documents/managed.ts`, `documents/index.ts`, `meetings/guests.ts`, `access/reach.ts`, `access/service.ts` ; essais
  `acces-relation-invite.test.ts`, `documents-geres.test.ts` (nouveaux), `acces-canaux-reunion` (B5, B5d). Rouges : Bea et Cara (invitées
  partielles) sur la décision produite ; gardes : Gil et un invité `entire` ; égalité du port avec `docContext`. **Lancement** : après LIRE
  (et SEC-2c si elle passe avant) ; C-3 avec SD pour `documents/{index,managed}.ts`. Opus 5.5, xhigh. 3,5 à 5 h.
- **FIP-b** (point ; partie 2) [D Q-DOC (a)] : `guestProducedFiltered` (`authority.ts`) remet à l'invité partiel les documents produits par
  la réunion, en lecture seule, même masqués par sa règle ; décisions et actions produites restent filtrées (10A). Essai A3d (deux postes,
  point réel) ; guides : « documents produits : intégré ». **Lancement** : FIP-a intégrée ; C-3 avec SD (`authority.ts`) ; tour de
  `docs/guide/**` après G4a. Opus 5.5, xhigh. 2 à 3,5 h.

### 3.8 La grille : G0, G1a, G1b, G2, G3, G4b

| Tranche | Contenu | Fichiers | Essais | Après |
|---|---|---|---|---|
| **G0** (coordination) | contrat du §2.2.2 et du §2.2.5 : types, schémas, `access.setGridLines`, paramètre `grid` de `createRole` et `updateRole`, ligne du journal des contrats | `src/core/contracts/api/access.ts`, `docs/CONTRACTS.md` | `tests/unit/access-contract.test.ts` (schémas : grille valide, case inconnue refusée, `mine` sur une ligne qui ne l'a pas refusé) | validation de ce format |
| **G1a** (noyau pur) | lignes fournies (`domains.ts`), compilation (`grid.ts`), `line` et `level` du catalogue, neuf modèles (`presets.ts`), `personFieldsOf` (généralise `designationFieldsOf`) ; aucun branchement | `src/core/access/{domains,grid,catalog,presets,designation}.ts` (`domains.ts`, `grid.ts` nouveaux) | `acces-grille-compilation.test.ts` (nouveau) : chaque capacité précisée a une ligne et un niveau ; « Modifier » compile « Voir » ; `mine` ne compile ni création ni suppression ; neuf modèles = table du §2.2.4 (instantané) ; Administrateur = `all` ; `tests/unit/access.test.ts` (cinq clés → neuf, l. 227) | G0 ; `sd-T1c`, RJ (file de `catalog.ts`) |
| **G1b** (branchement) | portée « trait » et port `concerns` (`decision.ts`, `targets.ts`) ; permissions effectives = grille ∪ avancées ; portée reçue (`reach.ts`) ; IA refusée au compte `partial` (§2.2.7, prédicat mémorisé) ; lecture de l'élément à créer pour la voie `proposals.accept` ; écritures `meetings.*` en `entity()` passées en `moduleEntity()` ; délégation ; aperçu (`effective`) ; migration `access.0003_role_grid` ; création des neuf rôles à l'activation du mode équipe | `src/core/access/{decision,targets,delegation,catalog}.ts`, `src/backend/modules/access/{service,reach,index,migrations}.ts`, `core/proposals.ts` (lecture à la création) | `acces-grille-decision.test.ts` (nouveau) : Carla (Intervenante) fait avancer son action et dépose la nouvelle version du devis lié, ne supprime ni ne crée ; Rémi (Secrétaire) rédige, publie, transcrit, rejette, n'ouvre ni n'accepte l'action proposée ; Hugo (tout sauf décisions) ; Direction : portefeuille sans détail ; ValM accepte en réunion avec la case « Valider » ; IA refusée à Rémi (`partial`), permise à Bruno ; portée reçue `partial` pour « Projet » V + Décisions A (mutation : ancienne règle → `entire`) ; mémo du prédicat (compteur, mutation) ; `acces-sens-inchange` (rôle sans grille : décisions inchangées, instantané) ; rejeu au point réel | G1a ; LIRE, FIP-a (file d'`access/service.ts`) ; ACCEPT intégrée |
| **G2** (écran) | grille dans « Membres et rôles » : lignes, trois niveaux, cases « le concerne » et « Valider », modèles, lecture approchée d'un rôle sans grille, mode personnalisation (lignes), mode avancé (éditeur actuel) ; R-51 : une ligne sur Aucun retire la rubrique du menu | `src/renderer/features/access/**` | `tests/unit-web/ux-grille-droits.test.ts`, e2e `tests/e2e/grille-droits.spec.ts` (Marc crée Carla Intervenante ; Carla fait avancer son action ; « Supprimer » absent) | G1b ; maquette montrée au propriétaire (contenu des modèles) |
| **G3** (migration des espaces) | espace d'équipe existant : rôles inchangés, « Ajouter les modèles manquants », conversion d'un rôle avec l'écart affiché ; point et poste anciens (refus montré, travail gardé) | `src/backend/modules/access/service.ts` (conversion, écart), `src/renderer/features/access/RoleEditor.tsx` | `acces-grille-migration.test.ts` (espace d'essai d'avant G1b rouvert : décisions identiques, aucun rôle changé ; conversion : écart exact) ; essai de rejeu vers un point sans `grid` | G2 |
| **G4b** (guides) | chapitre `13-comptes-equipe.md` (grille, modèles, personnalisation, exemples Carla, Rémi, Direction) ; cellules UC-08 et UC-36 de `etats.md` | `docs/guide/**`, `tests/unit/guide-limites-uc08.test.ts` | attentes et cas négatifs ; captures relues | G2 |

Chevauchements : **STU** (ligne « Méthodes » : la demande STU-4 est reprise telle quelle au §2.2.1 ; stu-T2 lit la grille quand G1b est
intégrée) ; **SEC** (SEC-2c, Journal filtré selon la grille : sur `access/service.ts` après LIRE ; SEC-3r (SEC-3 et SEC-4 refaits par domaine : « rien créé dans une
ligne d'éléments non vue en entier ») lit `domains.ts` après G1a ; portefeuille : vrais chiffres de la Direction, après G1b) ; **SD** (serveur
qui vérifie la grille, REV-DR-7 ; écriture depuis une copie, REV-DR-6, garde « copie reçue, en lecture seule » de `core/handlers.ts`
l. 114-121 ; portée reçue de G1b ; génération au serveur ; message clair sur le PC d'un collègue, REV-DR-12 b) ; **AP** (IA refusée au compte
`partial` : règle posée par G1b dans `check()`, sans toucher `providers/**` ; D5 (b) sur la copie reste à AP) ; **CF** (ligne « Importer
et connecteurs » ; règle par domaine des connecteurs) ; **PIL** (« tout voir » pour valider, clôturer, photographier, REV-PI-5 d ; boutons
du pilotage, REV-PI-5 b ; compte rendu avec un modèle, même prédicat que REGEN).

Estimations [H] : G0 1 à 2 h (coordination) ; G1a 4 à 6 h ; G1b 9 à 14 h ; G2 8 à 12 h ; G3 3 à 5 h ; G4b 2 à 3 h.

### 3.9 Vue partielle et invité sur le poste détenteur : T1a, T1b, T1c, T1g-n, T1g-e — en file

Reprises de la v17, sans la lecture seule de RO-2 ; « partiel » y garde son seul sens de lecture (`reachFor(...) === 'partial'`).
- **T1a** (noyau) : `projects.list` accordé à tout compte actif qui détient une lecture (C-2) ; `projects.partialView({ id })` ; aperçu exact
  par les fonctions de `check()` (LIRE comprise). Fichiers : `api/core.ts`, `entities.ts`, `core/handlers.ts`, `core/projects.ts`,
  `catalog.ts`, `access/service.ts`, nouveau `access/partial-read.ts` ; essais `acces-vue-partielle`, `acces-apercu-garde`,
  `acces-sens-inchange`, `acces-vue-partielle-charge`, `acces-vue-partielle-sync`. Après G1b (`access/service.ts`), à son tour sur
  `catalog.ts`. Opus 5.5, xhigh. 6 à 9 h.
- **T1b** (écrans) : bandeau « Vous voyez une partie de ce projet » ; composants d'écriture selon les droits annoncés (T2a) ; l'onglet des
  documents ne lance pas le relevé automatique (`DocumentsTab.tsx` l. 78-91) sans écriture de tout le projet ; e2e Tia, Carla, Mia. Après
  T1a. Opus 5.5, high. 3,5 à 5,5 h.
- **T1c** : historique du projet dans la vue partielle (`access/service.ts`, `partial-read.ts`), filtre de FHL. Après T1b. 2 à 3,5 h.
- **T1g-n**, **T1g-e** : invité sur le poste qui détient le projet (`meetings.listGuestViews`, `meetings.guestView`, lectures `derived` ;
  écrans `AllMeetingsPage.tsx`, `GuestCopyPanel.tsx`) [D REV-DR-12 e : invité réunion par réunion]. Après FIP-a et T1c ; C-5.
  5,5 à 8 h ; 1,5 à 2,5 h.

### 3.10 Droits annoncés : T2a, T2b — en file

- **T2a** (noyau) [D D-UC08-3 (c), automatique avec la grille] : `access.myItemRights`, `access.myTypeRights`, par la même fonction que
  `check()` (grille, `concerns`, LIRE, copie reçue). Carla : sur son action, `update` et `transition` vrais, `delete` faux ; Tia : `update`
  faux sur une action qu'elle ne lit pas. Fichiers : `api/access.ts`, `access/service.ts`, `catalog.ts`. Après G1b et T1g-n. 3 à 4,5 h.
- **T2b** (écrans et parcours) : boutons absents avec la note (`ItemEditor.tsx`, `ProjectPage.tsx`, `item-rights.ts`) ; onglets déduits des
  lignes (R-51) ; e2e Carla ; guides à « Vérifié sous Linux ». Les boutons du Studio sont à STU (stu-T2), ceux du pilotage à PIL, ceux des
  documents à SD ; aide commune `src/renderer/components/permissions.ts`. Après T2a, T1b, FIP-b. 6 à 10 h.

### 3.11 Fichiers, files et chevauchements

| Fichier | Tranches (dans l'ordre) | File proposée (C-30) |
|---|---|---|
| `src/backend/modules/access/service.ts` | LIRE, FIP-a, G1b, G3, T1a, T1c, T1g-n, FIP-b (si), T2a | `uc08-FRR` (intégrée) → **`uc08-LIRE`** → `SEC-2c` → `uc08-FIP-a` → `uc08-G1b` → `uc08-G3` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si) → `uc08-T2a` → `sd-T4` |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | RJ, G1a, G1b, T1a, T1g-n, T2a | `sd-T1c` → `uc08-RJ` → `uc08-G1a` → `uc08-G1b` ; puis, à leur tour, T1a, T1g-n, T2a (UC08) et `ap-T6`, `ap-T9`, `ap-T15`, `ap-T14` (AP) |
| `src/core/access/{decision,targets,delegation,designation,presets}.ts`, `domains.ts`, `grid.ts` | G1a, G1b | une à la fois, avec `catalog.ts` |
| `src/core/contracts/api/access.ts` | G0, puis T1g-n, T2a | coordination |
| `src/core/access/partial-write.ts` et son essai | PW | `uc08-PW` seule |
| `src/backend/modules/meetings/service.ts`, `guests.ts` | ACCEPT, FIP-a, T1g-n | `uc08-ACCEPT` → `uc08-FIP-a` → `uc08-T1g-n` |
| `src/backend/modules/core/proposals.ts` | G1b (lecture à la création, voie `proposals.accept`) | file de `core/**` partagée avec STU (stu-T4, stu-T5 touchent d'autres fichiers) |
| `src/backend/modules/documents/service.ts` (zone SD) | REGEN | `uc08-REGEN` (passage cédé), puis la file de SD |
| `src/backend/modules/access/reach.ts` (lu par le point) | FIP-a, G1b | relecture par SD à G1b |
| `docs/guide/**`, `guide-limites-uc08.test.ts` | G4a, FIP-b, G4b, T2b | `uc08-G4a` → `uc08-FIP-b` → `uc08-G4b` → `uc08-T2b` ; un tour à LIRE, REGEN ou ACCEPT si elle est intégrée après G4a |
| `src/renderer/features/access/**` | G2, G3 | coordination (écrans du noyau) |
| `documents/{index,managed}.ts`, `sync-server/authority.ts` (zone SD) | FIP-a ; FIP-b | rang au moment A (registre l. 582) |
| essais partagés `acces-canaux-reunion`, `acces-fuites-preparation-divergences`, `acces-rattachement-reunion` | LIRE (adaptations), FIP-a, G1b | un responsable à la fois (C-8) |

### 3.12 Ordre et état

Définition (C-17) : **prête** = aucune question ouverte, fichiers disjoints de toute tranche en construction ou prise au registre,
intégrable seule sans rouvrir un défaut, essais capables d'échouer.

| N° | Tranche | État | Prête dès l'intégration de |
|---|---|---|---|
| 1 | **LIRE** | **prête** (inscription C-30, C-31) | — (FRR intégrée) |
| 2 | **REGEN** | **en construction** (arbre `agent-a287c302c7e58775d`) | — |
| 3 | **ACCEPT** | **en construction** (arbre `agent-ab1526228d2dfe169`) | — |
| 4 | **PW** | **prête** (C-33) | — |
| 5 | **G4a** | **prête** | — |
| 6 | RJ | en file | `sd-T1c` |
| 7 | FIP-a | en file | LIRE (et SEC-2c si elle passe avant) ; ACCEPT (`meetings/**`) |
| 8 | G0 | à la coordination | validation de ce format |
| 9 | G1a | en file | G0, RJ |
| 10 | G1b | en file | G1a, FIP-a, ACCEPT |
| 11 | G2 | en file | G1b |
| 12 | G3 | en file | G2 |
| 13 | G4b | en file | G2 |
| 14 | T1a, T1b, T1c | en file | G1b ; puis l'une après l'autre |
| 15 | T1g-n, T1g-e | en file | FIP-a, T1c ; T1g-n, T1b |
| 16 | FIP-b | en file | FIP-a, G4a |
| 17 | T2a, T2b | en file | G1b, T1g-n ; T2a, T1b, FIP-b |

**Aucune tranche intégrée seule ne rouvre un défaut** [P] : LIRE, REGEN, ACCEPT, FIP-a ne font que refuser en plus ; PW retire du code
sans appelant ; G4a corrige un texte ; RJ ouvre le seul rejet décidé par UC08-RJ-TOUS ; G1a ne branche rien ; G1b ouvre ce que la grille
accorde, jamais à un rôle sans grille (instantané de `acces-sens-inchange`), et ferme la portée reçue trop large ; T1a n'ouvre ni
l'historique ni `meetings.*` ; T2a et T2b annoncent ce que décide `check()`.

## 4. Décisions et demandes

### 4.1 Décisions et leur traduction

| Décision [D] | Traduction | Où |
|---|---|---|
| REV-DR-3, REV-DR-4, REV-DR-10 | grille, neuf modèles, personnalisation ; « le concerne » = ses éléments, ses réunions, documents liés, sans créer ni supprimer | §2.2 ; G0 à G4b |
| REV-DR-8, UC08-E1-LIRE, UC08-DESIGNE-LIT | lecture de l'élément exigée pour l'écrire, pour tout compte, poste et point ; « Modifier » compile « Voir » | LIRE ; G1a |
| REV-DR-9 | aucune lecture seule à part ; IA refusée au compte `partial` en v1 | PW ; G1b (§2.2.7) |
| REV-DR-6, REV-DR-7 | écriture depuis son PC, serveur qui vérifie | SD ; G1b fournit la même décision au point |
| REV-DR-11, REV-DO-3 (c) | ligne « Importer et connecteurs » ; fichier = Documents, dossier = Import | §2.2.1 ; SEC, CF |
| REV-DR-12 (a) à (h) | modes et demande d'accès abandonnés ; CDC partiel reporté ; brouillon lisible des lecteurs des réunions ; invité réunion par réunion ; connexions à l'administrateur ; assistant Administration hors grille ; pas de droits par champ | §2.2 ; §8 |
| REV-RE-1, REV-RE-2, REV-RE-5 | ACCEPT : « Valider » (`proposals.accept` sur l'élément) ou « Modifier » (écriture équivalente), et voir ; ligne Enregistrements ; publier = Modifier sur les réunions | ACCEPT ; G1b ; §2.2.1 |
| REV-PI-1, REV-PI-2, REV-PI-5 | « Valider » sur Phases ; portefeuille selon la grille, Direction voit les chiffres ; tout voir pour valider | §2.2.1 ; SEC ; PIL |
| REV-DO-3 (a), (b), UC08-REGEN | générer exige de tout voir ; dépôt sans régénérer ni archiver avec « le concerne » | REGEN ; §2.2.2 |
| REV-DE-3 (a), (b), REV-ST-2, REV-DO-1, REV-IA-3, REV-IA-5 | lignes et modèles par défaut | §2.2.1, §2.2.4 |
| UC08-RJ-TOUS | rejet décidé sur la réunion | RJ |
| D-UC08-7 (1), D-UC08-8, D-SD-8, Q-DOC (a) | titres consignés, documents produits remis à l'invité | FRR (intégrée) ; FIP-a, FIP-b |
| D-UC08-3, D-UC08-5, D-UC08-6 | boutons absents ; ni champ ni vue réservée | T2a, T2b ; limites |

### 4.2 Interprétations [P], restrictives et réversibles

- LIRE : « lire l'élément » = décision ordinaire de la lecture qui le rend (`items.get`, ou `meetings.get` pour une réunion, `documents.get`
  pour un document géré), sans permission dérivée ; l'élément d'une partie de réunion est la réunion ; la création n'est pas une
  modification d'un élément enregistré.
- REGEN : les éléments utilisés sont ceux que lit la construction du modèle de rendu, tous les éléments d'un type listé compris.
- ACCEPT : « voir » se décide aussi pour l'élément à créer, avec les valeurs retenues ; jusqu'à la grille, `proposals.accept` décidée sur
  l'élément est la forme de « Valider », en réunion comme hors réunion.
- Grille : un type appartient à une seule ligne d'éléments ; « le concerne » ne crée jamais ; un participant compte s'il est relié à son
  compte ; la portée reçue `entire` exige de tout lire.
- Neuf modèles : contenu proposé, montré au propriétaire avec la maquette (G2) ; aucun ne change un rôle existant.

### 4.3 Demandes à la coordination

Réponses déjà données (passage `c08a1ac9`, registre l. 560-582 et 650-665) : C-3, C-21, O-20, O-21, C-22 (v17) ; elles restent valables
sauf ce qui cite RO-2, RO-1s, ACC-1b, ACC-3, ACC-4 (C-30, C-33).

- **C-30** (files du registre) : `access/service.ts` (l. 576) : `uc08-FRR` (intégrée `45794a5f`) → `uc08-LIRE` → `SEC-2c` →
  `uc08-FIP-a` → `uc08-G1b` → `uc08-G3` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si) → `uc08-T2a` → `sd-T4` ;
  `catalog.ts` (l. 574) : `sd-T1c` → `uc08-RJ` → `uc08-G1a` → `uc08-G1b`, puis les autres à leur tour ; `docs/guide/**` (l. 581) :
  `uc08-G4a` → `uc08-FIP-b` → `uc08-G4b` → `uc08-T2b` ; ligne nouvelle `meetings/service.ts` : `uc08-ACCEPT` → `uc08-FIP-a` →
  `uc08-T1g-n` ; ligne nouvelle `documents/service.ts` : `uc08-REGEN`, puis SD. Retirer `uc08-RO-2`, `uc08-RO-1s`, `uc08-T1g-e` de la file
  d'`access/service.ts` (T1g-e est un écran).
- **C-31** : C-3 d'`access/**` à COORD pour `uc08-LIRE`, `uc08-G1b`, `uc08-G3` (comme pour FIP-a, T1a, T1c, T1g-n, T2a) ; de
  `src/core/access/**` pour `uc08-G1a`, `uc08-G1b` ; de `meetings/service.ts` pour `uc08-ACCEPT` (zone UC08, déjà en construction) ;
  passage de `documents/service.ts` à `uc08-REGEN` (cédé par SD, plan de reprise) à inscrire.
- **C-32** : où placer la fonction « lit chaque élément » (documents ou `access`), partagée par REGEN, PIL (tout voir pour valider,
  clôturer, photographier) et le compte rendu avec un modèle.
- **C-33** : l'attribution C-3 de `partial-write.ts` et de son essai passe de `uc08-RO-1s` à `uc08-PW`.
- **C-34** : **valider le format de la grille** (§2.2, points du §2.2.8) et écrire G0 ; transmettre §2.2.1 à STU (STU-4 reprise), SEC
  (SEC-2c, SEC-3r, portefeuille), CF (ligne « Importer et connecteurs »), AP (IA refusée au compte `partial` par G1b), SD (portée reçue,
  serveur, REV-DR-6) et PIL (P-9).
- **C-35** : notes de §9 (E2-b et FRR intégrées) : ligne du journal des contrats, ligne de STATUS, limites de FRR à faire acter.
- C-1 (amender le REP-2200 : plus de lecture seule imposée, la grille), C-2 (`projects.list` accordé à tout compte qui lit), C-5, C-8,
  C-10, C-15, C-17, C-19 (E3) : inchangées ; C-11 (E1) : **reprise par LIRE** ; C-16 (état intermédiaire avant RO-2) : sans objet.

### 4.4 Questions au propriétaire

Aucune indispensable. Les choix de cette version découlent des réponses du 20 octobre ; le contenu des neuf modèles (§2.2.4) est montré
au propriétaire avec la maquette de G2, comme la préparation de la revue le prévoyait (« à traiter avec la maquette de la grille, pas
une question aujourd'hui »), sans retenir de tranche.

### 4.5 Points ouverts sans question

Alignement de l'invité (I-e) ; écrans de la réunion dans la vue partielle ; E3 (publication des brouillons d'un autre compte, C-19) ;
liens `produced_by` créés avant E2 ; refus « à blanc » non tracés ; aperçu d'un modèle réservé à qui lit tout l'espace (plus large que
REGEN) ; lecture de l'élément à créer par la voie `proposals.accept` (jusqu'à G1b) ; Windows et facturation de la recette hébergée.

## 5. Risques et parades

- **Fuite par un canal non contrôlé** : LIRE en un seul point de `check()` et d'`authorizeServiceWrite`, pour tout compte ; règle par
  information des réunions (FRR) ; FIP.
- **Grille plus large qu'un rôle d'aujourd'hui** : un rôle sans grille ne change pas (instantané `acces-sens-inchange`) ; conversion
  seulement à la demande, écart affiché.
- **Trou dans les lignes** : essai « chaque capacité précisée a une ligne et un niveau ».
- **Portée reçue réduite** (G1b) : un PC reçoit moins qu'avant pour un compte qui ne lit pas tous les types ; relecture et essais de SD ;
  rien n'est perdu côté poste (copies retirées selon R-35 Q2).
- **Essais existants rendus rouges** par LIRE et ACCEPT : relevés (§3.1, §3.3), chacun avec son adaptation et son responsable.
- **Travaux concurrents** : REGEN et ACCEPT en construction ; files du registre (C-30) ; P-8 avant chaque tranche.
- **Charge** : LIRE au plus deux décisions par écriture ; « le concerne » et IA partielle mémorisés.
- **Contradiction entre fiches** (STU, SEC, SD, AP, CF, PIL) : notes P-9 avant G1a (C-34).

## 6. Estimations [H]

R-52 : « estimations en durée réelle » ; environ une heure par 100 lignes de source, essais et un tour compris.

| Tranche | Durée d'agent | Attente |
|---|---|---|
| LIRE | 2 à 3,5 h (adaptations comprises) | aucune |
| REGEN, ACCEPT | 2 à 3,5 h ; 1,5 à 3 h | en construction |
| PW, G4a, RJ | 0,5 à 1 h ; 1 à 2 h ; 1 à 2 h | — ; — ; `sd-T1c` |
| FIP-a, FIP-b | 3,5 à 5 h ; 2 à 3,5 h | LIRE ; FIP-a |
| G0, G1a, G1b, G2, G3, G4b | 1 à 2 h ; 4 à 6 h ; 9 à 14 h ; 8 à 12 h ; 3 à 5 h ; 2 à 3 h | validation du format |
| T1a, T1b, T1c, T1g-n, T1g-e | 6 à 9 h ; 3,5 à 5,5 h ; 2 à 3,5 h ; 5,5 à 8 h ; 1,5 à 2,5 h | G1b |
| T2a, T2b | 3 à 4,5 h ; 6 à 10 h | G1b, T1g-n |

Total : **68 à 108,5 h**, dont fuites (LIRE, REGEN, ACCEPT) 5,5 à 10 h, nettoyage et guides (PW, G4a, RJ) 2,5 à 5 h et grille 27 à 42 h. La v17 (quatorze tranches) comptait 44,5 à 71 h sans la grille ; RO-2
(6 à 9 h), RO-1s (1 à 2 h) et les reports (34,5 à 52,5 h, modes compris) sont retirés. Aucune bibliothèque nouvelle.

## 7. Reproduire les constats

- **Sondes v18** : `…/scratchpad/v18/` (`sonde-v18.py`, `sonde-v18b.py`, `zz-uc08v18-sondes.test.ts`, sorties `full-run.txt`,
  `full2-run.txt`, journaux `full.log`, `full2.log`). Commandes : `git worktree add --detach /dev/shm/uc08v18/tree 4f14dcde` ; `ln -s
  <dépôt>/node_modules /dev/shm/uc08v18/tree/node_modules` ; `python3 -I sonde-v18b.py /dev/shm/uc08v18/tree` ; `UC08_LIRE=1
  UC08_LIRE_SW=1 UC08_ACCEPT=1 UC08_LOG=<journal> TMPDIR=/dev/shm/uc08v18/tmp npx vitest run --maxWorkers=3` (puis sans les variables,
  témoin ; `UC08_LIRE_VARIANT=strict`, `UC08_LIRE_MOD=0` pour les mutations) ; `git worktree remove --force /dev/shm/uc08v18/tree`.
- **Sondes du tour 3 de la v17** (REGEN, RJ) : `pause-2026-10-20/sondes-t3/` du dépôt ; commandes au §7 de la v17 (`b85c3639`).
- **À rejouer avant chaque tranche** : la sonde de la tranche à la tête de sa file ; avant G1b : `acces-sens-inchange` (instantané).

## 8. Ce qui est remplacé ou retiré depuis la v17

| Retiré ou changé | Raison |
|---|---|
| **RO-2** (lecture seule imposée au compte `partial`, exception de la personne désignée, essai `acces-lecture-seule-noyau`, adaptations de 28 cas existants, texte des guides) | D-UC08-2, Q-PART, UC08-MOI-PARTIEL, UC08-SIMPLIFIER remplacées par REV-DR-9 ; ce qui reste utile passe ailleurs : le mémo du prédicat (§2.2.7, G1b), le refus de l'IA au compte partiel (G1b), le refus de l'import et des connecteurs (ligne de la grille, SEC, CF) |
| **RO-1s** (réduction des exceptions de `partial-write.ts`) | même raison ; remplacée par **PW** (retrait de la règle, `EXTRACTION_SEND` gardée) |
| `partial-write.ts`, RO-1, son essai | **RO-1** reste intégrée (`785839a7`) comme historique ; sa règle est retirée par PW ; l'essai est réduit à `EXTRACTION_SEND` |
| Reports de la v17 §3.6 : RO-1b, ACC-1b, ACC-2, ACC-3, ACC-4, ACC-5, ACC-9, T8-c | modes et demande d'accès abandonnés (REV-DR-12 a) ; écritures de réunion, partage, documents liés : lignes de la grille (REV-DR-9, 10, RE-2) ; T8-c : remplacée par G4a |
| Exception unique (`designatedIn`, `DESIGNATED_WRITES`) | « seulement ce qui le concerne » (REV-DR-10), compilée par la grille |
| §1.3.1 (inventaire du compte partiel), §2.8 (fenêtre RJ / RO-2, conseil « Lire un projet » pour le rédacteur), essais Rémi-D, Tia, Carla de RO-2 | sans objet sans lecture seule ; les cas utiles passent à G1b (Carla, Rémi) |
| Ordre : LIRE avant FIP-a, puis RO-2 | LIRE, puis SEC-2c, FIP-a, G1b (C-30) |
| §9 : lignes proposées pour le journal des contrats et pour STATUS | notes pour la coordination (§9) |
| Questions | aucune ouverte (Q-E1 répondue : UC08-E1-LIRE) |

Relectures précédentes : v17 tour 2 (0 bloquant, 4 majeurs, 9 mineurs : majeurs 1 et 4 traités par REGEN et UC08-DESIGNE-LIT, toujours
valables sous la forme de REGEN et LIRE ; majeurs 2 et 3 et mineurs propres à RO-2 sans objet) ; v17 tour 1, v16, v15, v14, v6 à v13 :
réponses dans les versions du dépôt (`094e1efa`, `8adfbe26`, `52339cf8`, `b1806751`, §8). Rapports : `pause-2026-10-20/rapports/`.

## 9. Livraisons intégrées et notes pour la coordination

**E2-b** (refus avant l'envoi d'un appel direct à l'assistant avec une réunion source non citable ; UC-08 M3, UC-40) et **FRR** (réponses de
la réunion selon les décisions du 18 octobre ; UC-08 M1-d, UC-29) sont **intégrées** le 2026-10-20 par `45794a5f` (commits de branche
`5be81fe9` et `93c63c87`), « suite complète verte » sur l'assemblage selon la coordination (plan de reprise, en-tête) [V : `git show
--stat 45794a5f` : les onze fichiers attendus]. Notes pour la coordination (C-35), à reporter par elle :

- **Journal des contrats** (CONTRACTS.md §8) : E2-b : aucun changement de contrat. FRR : « Comportement de `meetings.get`, `updateNotes`,
  `setMeetingType`, `schedule` et `createProposal` pour un compte qui ne lit pas tout : l'objet illisible créé par une proposition de
  création de la réunion est rendu réduit (référence, titre consigné par le premier événement `created`, provenance consignée ; état et
  champs vides, révision 0) dans `produced[]` et `resultItem`, par une seule règle, que l'objet soit supprimé ou non et même si son lien
  `produced_by` a été retiré ; ces entrées viennent en fin de `produced[]`, dans l'ordre des propositions ; propositions i2 et i6
  neutralisées. Aucun schéma modifié. »
- **STATUS, ligne UC-08** : « M1-d fermé par uc08-FRR (`45794a5f`) ; refus avant l'envoi d'un appel direct à l'assistant avec une réunion
  source non citable, uc08-E2-b (`45794a5f`) ; intégrés (Linux) ; restent E1 (LIRE), M1-h (REGEN), acceptation (ACCEPT), M1-g (FIP-a,
  FIP-b), M7 (T1g), M9 (RJ) ; grille des droits : conçue (fiche v18), non construite ; lecture seule du lecteur partiel : abandonnée
  (REV-DR-9) ».
- **Limites de FRR à faire acter** (relecture du tour 2 de FRR, mineurs 1 et 3) : `produced[]` d'un lecteur partiel plus large que celui
  d'un lecteur de tout (lien retiré ou objet supprimé : prix voulu de la non-déduction ; le commentaire « liens `produced_by` » de
  `MeetingDetail.produced` ne vaut plus pour ce compte) ; ordre de `produced[]` ; Wo (écrit la réunion sans la lire) gardait i2 et i6 :
  avec LIRE, son écriture est refusée ; provenance consignée au lieu de `manual` ; A1 relève de la copie au point ; P4 (Rex,
  `proposals.reject`) fermé par LIRE.
- **Registre** : `uc08-E2-b` et `uc08-FRR` « intégrées » avec l'empreinte `45794a5f` (règle O-20) ; `tests/integration/acces-rattachement-reunion.test.ts`
  (essai d'E2) modifié par E2-b avec l'accord de la session UC08 ; file de `providers/service.ts` ouverte à `ap-T3`, qui garde le contrôle
  d'E2-b en tête de `run()` et rejoue `acces-rattachement-envoi`.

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
