# Chantier PIL — Pilotage et comptes rendus

Créée le 2026-10-23 par la coordination (session `session_01DicSTsgHcvBZyier39WbgU`) ; tenue ensuite par la session du chantier
(`session_01QoYNqNXPuTcauJe2rArdeW`, branche `claude/chantier-pil-pilotage-cr`). C'est l'état de reprise si la session s'arrête.

Repères : **[D]** décision confirmée du propriétaire ; **[V]** vérifié dans le code ou par exécution (tête `976bcdce`) ; **[H]**
hypothèse ; **[P]** proposition de PIL ; **[O]** point ouvert. Estimations en heures et en cycles (un cycle = construction →
relecture hostile → intégration ; règle 14 de `docs/chantiers/README.md`).

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantiers (b) 7 et 8 du plan : champ personne = liste des comptes + saisie libre,
boutons du pilotage absents sans droit, « Mon travail », référence de constat, case « Valider » sur Phases (REV-PI-1, 3, 5) ;
compte rendu en Word ou PDF avec un modèle (REV-RE-4). Zone proposée par la coordination : écrans et services du pilotage,
génération du compte rendu (passage C-3 sur `documents/**` avec SD).

## État (journal)

- 2026-10-23 : session lancée ; branche alignée sur `origin/claude/cool-curie-c6snmd` (`976bcdce`) ; `npm ci` fait.
- 2026-10-23 : lectures obligatoires faites ; trois sondes en lecture seule sur le code (pilotage et droits, champ personne,
  compte rendu et génération), points clés revérifiés à la main.
- 2026-10-23 : fiche v1 poussée (`PIL-fiche`). Relecture hostile indépendante (Opus 5.5, xhigh) : **« à réviser »**, 23 constats
  (1 bloquant, 11 majeurs, 11 mineurs ; §9). Constats décisifs revérifiés par PIL : 1, 2, 3, 8, 9 exacts.
- 2026-10-23 : **fiche v2** (ce document) : tous les constats traités (§9). Changements de fond : PIL-V passe dans la décision
  d'accès (`access.check`), plus dans les services ; le fichier du compte rendu devient un **document géré relié à la réunion**
  (plus une pièce jointe, que l'invité ne reçoit pas) ; PDF seulement fidèle au modèle ; « me concerne » = définition de la grille,
  sans troisième sens ; PIL-B attend la distinction « accordé ailleurs / sous condition ». Seconde relecture à faire. Aucun code.

---

## 1. Périmètre

### 1.1 Décisions à mettre en œuvre [D]

| Id | Décision | Ce que PIL en fait |
|---|---|---|
| REV-PI-1 | Case « Valider » sur la ligne Phases : décider un jalon, clôturer, rouvrir ; « Modifier » : dates, référence, archiver | **Utilisateur** de la grille (contrat COORD, construction UC08) : PIL demande la répartition des méthodes (D-PIL-1) et y branche ses écrans. |
| REV-PI-3 | Liste des comptes + saisie libre pour le champ « personne » | Tranche **PIL-P**. |
| REV-PI-5 a | Référence de simple constat permise à tout moment | Déjà vrai [V] ; essai qui le fige (PIL-B) ; guide (D-PIL-6). |
| REV-PI-5 b | Boutons du pilotage absents, avec une note, sans droit | Tranche **PIL-B**. |
| REV-PI-5 c | « Mon travail » d'abord ce qui vous concerne, bouton « Tous mes projets » | Tranche **PIL-M**. |
| REV-PI-5 d | Décider un jalon, clôturer, photographier exige de voir tout ce que cela reprend | Tranche **PIL-V**. |
| REV-RE-4 | Compte rendu en Word ou PDF à partir de la version publiée, avec un modèle de l'organisation, rangé comme document de la réunion | Tranches **PIL-CR-0**, **PIL-CR-1**, **PIL-CR-2**. |

Décisions voisines : REV-DR-8, REV-DR-9, REV-DR-10, REV-RE-5 a (publier = Modifier sur les réunions), REV-DO-1 (modèles gérés
par Admin et Responsable), REV-DO-3 a (générer exige de tout voir), D-SD-8 et Q-DOC (l'invité reçoit les documents produits par
la réunion), R-48 Q-8 (un nom extérieur sans compte ne reçoit rien), Q-DES (b) et UC08-DESIGNE-LIT (désignation), D-UC08-3,
D-UC08-7 (1) et D-UC08-8 (comptes rendus rendus tels quels au lecteur de la réunion), R-41, R-50 Q2, R-51.

### 1.2 Hors périmètre de PIL

| Sujet | Responsable |
|---|---|
| Contrat et construction de la grille, neuf modèles, mode personnalisation | COORD (contrat), UC08 |
| Totaux du portefeuille pour un compte partiel (REV-PI-2) | SEC |
| Vue « Direction / lecture synthèse » | grille (UC08), après le contrat |
| « En attente du serveur » (D-SD-16), référence différente d'un PC à l'autre (A5) | SD |
| Générer un document exige de tout voir (REGEN) | UC08 (PIL-CR s'y conforme) |
| Remise à l'invité d'un document produit masqué par sa règle (Q-DOC, tranche FIP-b) | UC08 |
| Méthodes complètes avec documents, risques, budget, charge (REV-PI-4) | STU |
| Disposition qui suit la personne sur tous ses PC (R-51) | non attribué [O] |

---

## 2. État réel vérifié [V] (tête `976bcdce`)

### 2.1 Services du pilotage et droits

| Méthode | Implémentation | Catalogue (`src/core/access/catalog.ts`) |
|---|---|---|
| `phases.overview`, `phases.decide`, `phases.plan` | `src/backend/modules/core/phases.ts:134`, `:313`, `:241` | l. 173-175, groupe `milestones` |
| `phases.assignRole` | `phases.ts:188` (accepte `accountId` ; vérifie seulement qu'il existe, l. 198-200 : compte désactivé accepté, nom non comparé) | l. 179, `projects` |
| `projects.closureOverview`, `projects.close` | `phases.ts:380`, `:397` | l. 163-164 |
| `projects.reopen`, `archive`, `unarchive` | `phases.ts:443`, `:447`, `:451` | l. 165-167 |
| `baselines.list`, `capture`, `compare` | `src/backend/modules/core/baselines.ts:50`, `:55`, `:123` | l. 170-172, `milestones` |
| `finance.setCapacity` (portée projet), `portfolio.setCapacity` (portée **espace**) | `finance/service.ts:100`, `portfolio/service.ts:616` | l. 326, 337 |

- Appel direct : contrôlé par `access.check` selon le catalogue ; un refus y est inscrit au journal (`recordDenial`,
  `access/service.ts:743-870`). Un `FORBIDDEN` levé dans un service n'est pas inscrit (et un `record` dans la même transaction est
  annulé). `access.check` n'est pas rejoué pour une opération reçue d'un autre PC (`receivedReplayCovers`, l. 756), un contrôle
  placé dans un service le serait.
- **Aucun contrôle « voir tout ce que cela reprend »** : prérequis (`phases.ts:127`) et instantané (`baselines.ts:75`, coût l. 104)
  lisent tous les éléments ; seul un masquage de la réponse existe (`filterModuleView`, `access/service.ts:1150-1165`).
- Décision « à blanc » de lecture, sans trace : `src/backend/modules/portfolio/reads.ts` (SEC) et deux copies (`extensions`,
  `imports`) ; l'en-tête demande un emplacement commun. Raccourci **par type** (`allOfType`, `reads.ts:91-92`), comme REGEN.
- `modules/core` ne peut pas importer `access` (`lint:boundaries`).
- **Pas de grille dans le code.** Modèle Valideur actuel : `phases.decide`, `projects.close`, sans `projects.reopen`.
- **`'partial'` ne veut pas dire « sous condition » seulement** : `grantsFor` ignore la cible (`core/access/decision.ts:150-174`,
  `:267-285`) ; un droit accordé sur un **autre** projet rend `'partial'` (sonde de la relecture : Léa, responsable de Travaux,
  `phases.decide` `partial` sur Voirie, où l'appel est refusé ; même cas pour `portfolio.setCapacity` avec un droit limité à un
  projet, `tests/unit/access.test.ts:191`).

### 2.2 Écrans du pilotage

- Aucun bouton d'écriture du pilotage ne consulte les droits (statut du projet seulement) : `PhasesTab.tsx:198`, `:268`, `:405` ;
  `ClosurePanel.tsx:40`, `:52`, `:58` (« Archiver » n'apparaît que sur un projet clôturé) ; `BaselinesTab.tsx:301` ;
  `finance/WorkloadTab.tsx:286` ; `portfolio/WorkloadPanel.tsx:180`.
- `src/renderer/components/permissions.ts` (zone IDENTITE `UC36.comptes-droits` et U CH-48) : `permissionFor` fait deux appels
  (`access.status`, `access.myPermissions`) par méthode, `'yes'` hors équipe ; `readProjectRights` traite `'partial'` comme refus
  (l. 100).

### 2.3 Champ « personne »

- `FIELD_TYPES` contient `person` (`core/contracts/method.ts:49`, « v1 : nom libre ; deviendra une référence d'acteur ») ; valeur
  = le nom ; saisie : `FieldInput.tsx:120`, un `<input type="text">`. `FieldInput` sert dans neuf écrans (fiche d'élément, fiche et
  création de projet, dialogues des réunions, Studio).
- Ressource de la charge = valeur d'un champ `person` comparée après `trim()` (`core/finance/workload.ts:159`) ; capacités par nom.
- Rôles de projet : `{ person, accountId | null, label }` ; l'écran n'envoie jamais `accountId` (`PhasesTab.tsx:272`).
- Liste des comptes lisible par tout compte : `access.status.selectableAccounts` (id, nom, comptes actifs ; capacité `always`).
  `access.accounts` est d'administration. Hors équipe : aucun compte, nom de la personne = `profile.get().name`.
- Désignation : `core/access/designation.ts` compare le **nom exact** aux champs `person` des types porteurs du trait `action`
  (l. 20-31) ; aucun appelant dans `src/`. C'est la règle de la grille (Q-DES (b), UC08-DESIGNE-LIT).

### 2.4 « Mon travail »

- `my-work/data.ts:103-140` : `projects.list`, puis par projet `projects.get`, `items.list`, `meetings.list`, `proposals.list` ;
  **aucun filtre par personne**. `MeetingSummary` ne porte pas les participants (`contracts/api/meetings.ts:188-197`).

### 2.5 Compte rendu et documents

- Version publiée : `meeting_minutes` immuable (`meetings/migrations.ts:78-93`), sections `{ key, kind, title, body }` ; lue par
  `meetings.get` ; **rendue telle quelle** à tout lecteur de la réunion (FRR intégrée par `45794a5f`, `access/service.ts:1806-1807`,
  D-UC08-7 (1), D-UC08-8). Aucun fichier, export ni impression (`MinutesPanel.tsx`).
- Génération : `DocumentService.generate` (`documents/service.ts:1682-1795`) remplit un modèle rattaché à **une méthode et un type
  de document** (`contracts/api/documents.ts:486-487`, `577-578`) ; balises `{{nom}}` et lignes `{{liste.colonne}}` ; **texte
  multiligne déjà géré** (`wordml.ts:127-131` `w:br`, `odf.ts:197-199`). Sources : projet, document, génération, listes d'éléments
  par type (`core/documents/sources.ts:56-80`) ; aucune source réunion.
- PDF : `ctx.print.htmlToPdf` réservé au module `documents` et `UNSUPPORTED` hors de l'application de bureau (`modules/types.ts:135-140`) ;
  DOCX/ODT → PDF par LibreOffice **s'il est installé** (`documents.exportPdf`).
- Invité : `GUEST_READ_METHODS` (`access/reach.ts:114-122`) = `items.get`, `documents.get`, `pathToOpen`, `exportPdf`, `previewPdf`,
  `previewFile` ; **les pièces jointes ne lui sont pas remises** (`reach.ts:108-109` ; copie invitée = métadonnées,
  `core/meetings/guest.ts:99`). Un document relié `produced_by` à la réunion est dans `guestsOf` (`meetings/guests.ts:25-29`).
- `meetings.addAttachment` est captée pour la copie entre PC (`meetings/index.ts:75-77`) ; le module `documents` n'a pas de
  `replication` (`documents/index.ts:219-220`) [V relecture].
- La méthode simple n'a aucun type de document.

### 2.6 Branches non intégrées (P-8)

`git fetch --all --prune` le 2026-10-23 : UC08 `b6831e59`, SEC `53cce43a`, SD `598cd81c`, AP `d49f907a`, CF `31998413` ; STU, SAV
sans branche poussée. Aucune ne touche en code les chemins de §5 (`git diff --name-only`), sauf SD sur `catalog.ts`. La fiche SD
prévoit des tranches sur `core/phases.ts`, `decide`, `close`, `capture` (T0n, T0j, T6r ; `sync-documents.md:1328-1332`, `1677-1678`).

---

## 3. Tranches, dépendances, ordre

| Tranche | Objet | UC | Attend | Estimation |
|---|---|---|---|---|
| **PIL-B** | Boutons du pilotage absents avec note ; référence de constat figée | UC-19, 20, 22, 18, 21, 08 | D-PIL-0 ; D-PIL-9 (« accordé ailleurs ») | 5 à 7 h, 1 cycle |
| **PIL-M** | « Mon travail » : ce qui me concerne d'abord | UC-15 | D-PIL-0, D-PIL-7 | 4 à 6 h, 1 cycle |
| **PIL-P** | Champ personne : comptes + saisie libre ; rôles reliés au compte | UC-16, 18, 20, 36 | D-PIL-0 ; C-3 `FieldInput.tsx` | 3 à 5 h, 1 cycle |
| **PIL-V** | Décider, clôturer, photographier exige de lire tout le projet | UC-19, 20, 22, 08 | D-PIL-2 (place dans la file d'`access/service.ts` ou tranche UC08) | 4 à 6 h, 1 cycle, + attente de la file |
| **PIL-CR-0** | Contrat détaillé du compte rendu en document (sources, port, droits) ; fiche relue | UC-32, 23, 25 | REGEN conçue (UC08) | 3 à 4 h |
| **PIL-CR-1** | Sources réunion/compte rendu, modèle par défaut, génération | UC-32, 23, 25 | PIL-CR-0 ; contrat COORD (port, sources) ; C-3 `documents/**` (SD, après REGEN), `core/documents/**` (FORMATS) | 8 à 12 h, 2 cycles |
| **PIL-CR-2** | « Créer le document du compte rendu », export Word/PDF, rangement | UC-32, 30, 25 | PIL-CR-1 ; tour sur `catalog.ts` (D-PIL-8) ; C-3 `meetings/**`, `MinutesPanel.tsx` | 6 à 8 h, 1 à 2 cycles |

Ordre [P] : PIL-P → PIL-M → PIL-B → PIL-V → PIL-CR-0 → CR-1 → CR-2. PIL-P et PIL-M n'attendent que la dérogation D-PIL-0 ;
PIL-B attend aussi D-PIL-9. Les attentes externes (files de `catalog.ts`, `access/service.ts`, `documents/service.ts`, REGEN,
contrat de la grille) ne sont pas estimables par PIL ; la durée propre est de 33 à 48 h, 8 à 9 cycles.

**Plan de reprise** : « STU, SAV, PIL : fiche d'abord, relue, **après le contrat de la grille** » (`PLAN_REPRISE`, (d)). PIL-P,
PIL-M et PIL-B ne dépendent pas du contrat (les écrans lisent les permissions effectives) ; PIL demande une dérogation écrite
pour ces trois tranches (D-PIL-0). Sans elle, PIL attend le contrat. Les notes des écrans n'emploient pas le vocabulaire de la
grille avant son contrat (« vous n'avez pas le droit de décider ce jalon »).

---

## 4. Conception par tranche

### 4.1 PIL-B — Boutons absents sans droit (REV-PI-5 a, b ; D-UC08-3)

- Un bouton d'écriture du pilotage est **absent** si le refus est certain : décision `'no'`, ou droit accordé seulement **sur un
  autre projet** (D-PIL-9). Il reste si la décision est accordée ou soumise à une condition réelle. Le statut du projet reste
  vérifié comme aujourd'hui.
- Une note par panneau, à la place des boutons retirés : « Vous pouvez consulter les phases ; vous n'avez pas le droit de décider
  ce jalon ni de changer sa date. » Aucune note ne cite un élément.
- Correspondance : `PhasesTab` (« Décider le jalon… » `phases.decide` ; date prévue et « Utiliser cette date » `phases.plan` ; rôle
  `phases.assignRole`) ; `ClosurePanel` (`projects.close`, `reopen`, `archive`, `unarchive`) ; `BaselinesTab` (`baselines.capture`) ;
  `WorkloadTab` (`finance.setCapacity`) ; `WorkloadPanel` (`portfolio.setCapacity`, portée espace).
- Chargement : une fonction `permissionsFor(methods, projectId)` (un `access.status` et un `access.myPermissions` par projet)
  ajoutée à `permissions.ts` (C-3 demandé), plutôt qu'une copie. Rechargement au changement de compte.
- Lecteur partiel du projet : **pas** de retrait au titre de PIL-V (un lecteur dont la lecture dépend d'une règle peut lire chaque
  élément ; le refus n'est pas certain).
- REV-PI-5 a : essai qui fige la référence de constat ; bulle de `BaselinesTab` vérifiée.

**Fichiers.** `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx`, `src/renderer/features/finance/WorkloadTab.tsx`,
`src/renderer/features/portfolio/WorkloadPanel.tsx`, `src/renderer/components/permissions.ts` (C-3), essais.

**Essais (échouent sur la tête actuelle).**
- `tests/unit-web/pil-boutons-droits.test.tsx` : cinq écrans, faux `call` : refus de chaque méthode tour à tour → bouton absent,
  note présente ; accordé → présent ; condition réelle → présent ; **accordé sur un autre projet seulement → absent** ; hors
  équipe → présents ; projet clôturé puis archivé : boutons de statut corrects ; changement de compte : droits rechargés.
- `tests/e2e/pil-boutons-droits.spec.ts` : équipe ; Observateur sur un projet par phases : ni « Décider le jalon… » ni
  « Clôturer » ; Valideur : « Décider le jalon… » présent, date prévue absente, et sur le projet **clôturé** « Rouvrir » et
  « Archiver » absents ; Léa (responsable de Travaux) sur Voirie : aucun bouton ; aucun refus au journal pendant le parcours.
- `tests/integration/pil-reference-constat.test.ts` : trois références sans demande de changement, acceptées et numérotées.

### 4.2 PIL-P — Champ personne : comptes + saisie libre (REV-PI-3)

- Un champ `person` propose la **liste des comptes actifs** (`selectableAccounts`) en saisie (`<input list>` + `<datalist>`, natif,
  aucune bibliothèque) ; la saisie libre reste permise (Paul, prestataire sans compte). Hors équipe : le nom du profil.
  PIL ne propose **pas** d'autres noms (rien qui viendrait d'éléments).
- La valeur enregistrée reste **le nom** [P, réversible] : aucun changement de contrat ni migration ; la désignation et la charge
  comparent des noms ; choisir dans la liste garantit le nom exact. Un nom tapé qui ne diffère d'un compte que par la casse, les
  espaces ou les accents affiche « Vouliez-vous dire « Carla » (compte de l'équipe) ? », sans rien corriger seul.
- Le changement est fait dans `FieldInput` (cas `person`) : les neuf écrans qui l'utilisent en profitent sans paramètre nouveau.
- Rôles de projet : même saisie ; un nom choisi dans la liste envoie l'`accountId`. Contrôle serveur souhaité (compte actif, nom
  égal) : `core/phases.ts`, hors zone, demandé (D-PIL-10).
- Limite écrite : un compte renommé ne se retrouve plus dans les champs déjà remplis (D-PIL-4).

**Fichiers.** `src/renderer/components/FieldInput.tsx` (C-3, zone U), `src/renderer/components/PersonInput.tsx` (nouveau),
`src/renderer/features/projects/PhasesTab.tsx`, essais.

**Essais.** `tests/unit-web/pil-champ-personne.test.tsx` : liste = comptes actifs (pas les désactivés) ; nom libre gardé tel quel ;
aide pour « carla », pas pour « Paul » ; hors équipe, nom du profil ; aucun appel de lecture d'éléments. `tests/e2e/pil-champ-personne.spec.ts` :
Léa choisit « Carla » ; la charge de Carla n'est pas coupée en deux ; « Paul » tapé accepté ; rôle « décideur » relié au compte.

### 4.3 PIL-M — « Mon travail » : ce qui me concerne d'abord (REV-PI-5 c)

- Deux modes : **« Ce qui me concerne »** (par défaut) et **« Tous mes projets »** (contenu actuel) ; choix mémorisé sur le poste.
- « Me concerne » = **la définition de la grille**, sans troisième sens : élément désigné par `designatedOn` (champ `person` d'un
  type `action` égal à mon nom exact, Q-DES (b)) ; réunion dont je suis participant (REV-DR-10) ; proposition d'une telle réunion.
  Nom : `currentAccount.name` (équipe), `profile.get().name` (individuel). `designatedOn` est appelée, pas réécrite.
- Conséquence assumée : une décision dont je suis seulement `decideur` (type sans trait `action`) n'est pas dans « me concerne » ;
  elle reste dans « Tous mes projets ». Si le propriétaire veut l'y voir, c'est la définition de la grille qui change (D-PIL-3).
- Réunions : participants lus par `meetings.get` pour les seules réunions de la semaine (encart existant ; quelques appels).
- Rien ne me concerne : message et bouton « Tous mes projets ».

**Fichiers.** `src/renderer/features/my-work/{data.ts,MyWorkPage.tsx,MyWorkFullList.tsx}` (transfert, D-PIL-7), essais.

**Essais.** `tests/unit-web/pil-mon-travail-moi.test.ts` : trois personnes ; « me concerne » : seulement les actions, réunions et
propositions de Bruno ; « bruno » ne compte pas (nom exact) ; individuel : nom du profil ; « Tous mes projets » : tout. Témoins
`ux-mon-travail-liste`, `ux-mon-travail-copie` et l'e2e `ux-mon-travail-liste.spec.ts` gardés verts (adaptation annoncée si le mode
par défaut les touche).

### 4.4 PIL-V — Voir tout ce que cela reprend (REV-PI-5 d ; REV-DR-8)

- `phases.decide`, `projects.close`, `baselines.capture` refusés, en équipe, au compte qui **ne lit pas chaque élément vivant du
  projet** et sa fiche. Prédicat « lit chaque élément », jamais « portée `entire` » (règle de REGEN). Message sans oracle : « Décider
  ce jalon demande de voir tous les éléments du projet. »
- **Placement** : dans la décision d'accès (`access.check`), comme toute autre règle d'accès : le refus est inscrit au journal par
  `recordDenial` (un seul événement, celui de l'appel) et **n'est pas rejoué** pour une opération reçue d'un autre PC
  (`receivedReplayCovers`). PIL ne touche donc pas `core/{phases,baselines}.ts` (où passent les tranches T0n, T0j, T6r de SD).
- Décision à blanc par le port de lecture commun (D-PIL-2), raccourci **par type** (comme `allOfType` et REGEN).
- Pourquoi « tout le projet » : la photo reprend tout ; un prérequis peut porter sur un type entier. Un calcul plus fin reste
  possible plus tard sans changer la règle.
- Hors champ : `reopen`, `archive`, `plan`, `assignRole` (rien de repris) ; mode individuel (tout est lu).
- Serveur commun (REV-DR-7) : la même règle devra y être vérifiée ; transmis à SD (R-4).

**Fichiers.** `src/backend/modules/access/service.ts` (file : rang à fixer par la coordination, D-PIL-2 ; ou tranche confiée à UC08,
même fichier, même prédicat que REGEN), essais.

**Essais.** `tests/integration/pil-voir-tout.test.ts` : compte avec les trois droits mais une règle de lecture limitée à un type :
trois `FORBIDDEN`, rien d'écrit, **un** refus au journal par appel ; même compte lisant tout : trois succès ; compte qui lit tout
par une règle (« @moi » partout) : accepté ; mode individuel : succès ; opération reçue d'un autre PC rejouée telle quelle ; mesure
du temps sur 1 500 éléments (seuil 1 s, à confirmer). Témoins `phases`, `baselines`, `access-phase-roles` verts.

### 4.5 PIL-CR — Compte rendu en Word ou PDF avec un modèle (REV-RE-4)

**Décidé [D]** : fichier Word ou PDF à partir de la version publiée, avec un modèle de l'organisation, rangé comme document de la
réunion. **Usage principal** : remettre le compte rendu à quelqu'un qui n'utilise pas le logiciel (Paul sans compte) → fichier
**exporté** puis envoyé par la personne (R-48 Q-8 : le logiciel n'envoie rien à un nom sans compte). Usage second : un invité de la
réunion qui a un compte le lit dans le logiciel (D-SD-8).

**Architecture [P], à arrêter en PIL-CR-0.**
1. **Le compte rendu en fichier est un document géré** de la réunion : un élément d'un type de document de la méthode, relié
   `produced_by` à la réunion (déjà dans `guestsOf`), versionné, généré par `documents.generate` comme tout document. Une version
   publiée du compte rendu = une version du document. Pas de pièce jointe (non remise à l'invité, §2.5).
2. **Modèle** : un modèle de document ordinaire rattaché à ce type (REV-DO-1, contrat inchangé), avec des **sources nouvelles**
   résolues depuis la réunion reliée : `reunion.titre|date|lieu|type|reference`, `cr.version|publie_le|publie_par|motif`, listes
   `cr.sections` (titre, texte) et `cr.participants` (nom, présence). Lecture par un **port du module réunions** déclaré dans
   `modules/types.ts` (précédent `MeetingGuestPorts`). Modèle par défaut fourni : `generique.compte_rendu` v2 (bibliothèque).
3. **Méthode sans type de document** (méthode simple) : le bouton n'est pas proposé et l'écran dit pourquoi (« la méthode du projet
   n'a pas de type de document ; demandez à l'administrateur ») ; les méthodes de STU en auront (REV-PI-4). [O] : à confirmer
   avec STU que chaque méthode complète a un type « Document ».
4. **PDF** : seulement fidèle au modèle, par LibreOffice installé (`documents.exportPdf` existant). Sans LibreOffice, Word reste
   possible et l'écran le dit ; **pas** de PDF à mise en page fixe (c'était l'option 2, non retenue par le propriétaire).
5. **Sources limitées (R-CR-1)** : un document dont le type sert au compte rendu ne reçoit que `reunion.*`, `cr.*`, le nom et le code
   du projet et `generation.*` (refus à l'association des sources), pour qu'un modèle importé ne fasse pas entrer des éléments du
   projet dans un fichier lu par tout lecteur de la réunion et remis à l'invité (Q-DOC). La version publiée elle-même est rendue
   telle quelle au lecteur de la réunion (D-UC08-7 (1)) : pas de fuite nouvelle. REGEN s'applique à `generate` comme au reste.
6. **Droits** : créer ou régénérer le document du compte rendu = droits de `documents.generate` (REGEN compris) **et** lecture de la
   réunion ; bouton absent sans droit (règle de PIL-B). Le choix d'exiger aussi « Modifier » sur les réunions est à arrêter en
   CR-0 avec la grille (D-PIL-8).
7. **Interface** : `MinutesPanel`, sur une version publiée : « Créer le document… » (modèle présélectionné) puis « Exporter en
   Word… » / « Exporter en PDF… » (hors de l'espace, remplacement après confirmation, R-41).
8. Équipe : le document passe par la copie des documents (zone SD) ; « en attente du serveur » (D-SD-16) : un document ne se crée
   que pour une version numérotée.

**Fichiers [P].** CR-1 : `src/core/documents/sources.ts`, `library.ts` (FORMATS, C-3), `src/backend/modules/documents/**` (SD, C-3,
après REGEN), `src/backend/modules/types.ts` (déclaration du port : COORD). CR-2 : `src/backend/modules/meetings/**` (fourniture du
port ; C-3 COORD), `src/renderer/features/meetings/MinutesPanel.tsx` (U, C-3), tour sur `catalog.ts` si une clé est nécessaire.

**Essais [P].** Intégration : document généré depuis la version 2 (pas le brouillon, pas la version 1) ; DOCX relu, balises remplies,
sauts de ligne gardés ; source d'élément refusée à l'association ; lien `produced_by` posé ; invité avec compte : `documents.get`
accordé ; compte sans droit : refus ; REGEN. e2e (application de bureau) : Léa publie, crée le document, l'exporte en Word ; PDF si
LibreOffice présent, sinon message.

---

## 5. Zone demandée au registre (moment A, par la coordination)

| Chemin | Responsable actuel [V registre] | Demande |
|---|---|---|
| `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx` | COORD (UC20, UC22, UC19), écrans confiés à U (CH-48) | PIL |
| `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` | E clos / COORD, U | C-3 (PIL-B) |
| `src/renderer/components/permissions.ts` | IDENTITE (`UC36.comptes-droits`), U | C-3 (PIL-B : `permissionsFor`) |
| `src/renderer/components/FieldInput.tsx`, `src/renderer/components/PersonInput.tsx` (nouveau) | U (CH-48) | C-3 (PIL-P) |
| `src/renderer/features/my-work/**` | IDENTITE (`ERGO.mon-travail`, branche `codex/corrections-identite` absente du dépôt) | transfert (D-PIL-7) |
| `src/backend/modules/access/service.ts` | file de passage (UC08…) | rang pour PIL-V, ou PIL-V confiée à UC08 (D-PIL-2) |
| `src/core/documents/{sources,library}.ts`, `src/backend/modules/documents/**` | FORMATS ; SD | C-3 au moment A de PIL-CR-1 |
| `src/backend/modules/meetings/**`, `src/renderer/features/meetings/MinutesPanel.tsx` | COORD (C-3 UC08), U | C-3 au moment A de PIL-CR-2 |
| `tests/unit-web/pil-*`, `tests/integration/pil-*`, `tests/e2e/pil-*` | — | PIL |

PIL ne touche ni `core/{phases,baselines}.ts`, ni `catalog.ts`, `presets.ts`, `decision.ts`, `designation.ts`, ni `portfolio/**`
backend, hors d'un tour inscrit.

## 6. Demandes au coordinateur

| Id | Statut | Demande | Bloque |
|---|---|---|---|
| D-PIL-0 | en attente d'une réponse | Dérogation au plan de reprise (d) pour PIL-P, PIL-M, PIL-B avant le contrat de la grille (écrans sur les permissions effectives, vocabulaire neutre). | PIL-P, M, B |
| D-PIL-1 | en attente d'une réponse | Contrat de la grille, ligne « Phases, jalons et clôture » : Voir = `phases.overview`, `projects.closureOverview`, `baselines.list`, `baselines.compare` ; Modifier = `phases.plan`, `phases.assignRole`, `baselines.capture`, `projects.archive`, `projects.unarchive` ; Valider = `phases.decide`, `projects.close`, `projects.reopen`. Capacités : ligne « Budget et charge » (`portfolio.setCapacity` : portée espace). | notes définitives de PIL-B |
| D-PIL-2 | en attente d'une réponse | PIL-V dans `access.check` : rang dans la file d'`access/service.ts`, ou tranche confiée à UC08 (même prédicat et même port que REGEN). Port de lecture commun (décision à blanc, raccourci par type) : qui le pose, où. | PIL-V |
| D-PIL-3 | en attente d'une réponse | « Me concerne » de « Mon travail » = désignation de la grille + réunions dont on est participant ; une décision dont on est seulement décideur n'y figure pas. À porter au propriétaire si la coordination juge que REV-PI-5 c l'exige. | rien (PIL-M construite sur cette définition) |
| D-PIL-4 | proposition | Champ `person` → référence de compte (renommage) : changement de contrat partagé, hors PIL. | rien |
| D-PIL-5 | proposition | `Participants.tsx` : proposer les comptes par `selectableAccounts` revient à **inviter** un compte (lecture invité ouverte) ; à décider par la zone réunions. | rien |
| D-PIL-6 | en attente d'une réponse | Tour dans la file de `docs/guide/**` (chapitres 5 et 9) après les tranches. | fin |
| D-PIL-7 | en attente d'une réponse | Transfert de `src/renderer/features/my-work/**` (`ERGO.mon-travail`) à PIL. | PIL-M |
| D-PIL-8 | en attente d'une réponse | Compte rendu en document : droits exigés (génération + lecture de la réunion, ou + « Modifier » sur les réunions) et éventuelle clé du catalogue (tour de file). | PIL-CR-2 |
| D-PIL-9 | en attente d'une réponse | `access.myPermissions` : distinguer « accordé sur un autre projet » de « accordé sous condition » (`decision.ts`, `grantsFor` ignore la cible) ; C-3 au responsable de `core/access/**`. | PIL-B |
| D-PIL-10 | proposition | `phases.assignRole` : refuser un compte désactivé ou un nom différent du compte (`core/phases.ts`, COORD). | rien |
| D-PIL-11 | en attente d'une réponse | Contrat COORD pour PIL-CR-1 : port de lecture du compte rendu publié dans `modules/types.ts` ; sources `reunion.*`, `cr.*` et leur restriction. | PIL-CR-1 |

Questions au propriétaire : **aucune** à ce stade. Choix montrés au rapport : nom enregistré plutôt qu'identifiant ; PDF seulement
avec LibreOffice ; compte rendu en document géré (bouton absent pour une méthode sans type de document) ; « me concerne » sans les
décisions dont on est seulement décideur.

## 7. Risques et limites

- R-1 : nom exact pour « me concerne » et la charge (atténué par PIL-P).
- R-2 : renommage d'un compte (D-PIL-4).
- R-3 : PIL-B dépend de D-PIL-9 ; sans elle, bouton affiché à Léa sur Voirie (refus certain).
- R-4 : PIL-V et le serveur commun (REV-DR-7) ; D-SD-16 : à transmettre à SD.
- R-5 : coût de PIL-V sur un gros projet (mesuré dans l'essai).
- R-6 : PDF impossible sans LibreOffice (annoncé ; Word reste).
- R-7 : remise à l'invité d'un document que sa règle masquerait : FIP-b (UC08), non construite.

## 8. Suite

Seconde relecture hostile de la v2 ; puis inscription de la zone par la coordination et réponses aux demandes ; puis PIL-P (moment A,
contrôle des chevauchements, essais capables d'échouer, relecture hostile, `npm run verify`, identifiant dans le titre du commit).

## 9. Relecture hostile de la v1 (2026-10-23) et suites

Verdict « à réviser ». Constats et traitement en v2 :

| N° | Gravité | Constat (résumé) | Suite |
|---|---|---|---|
| 1 | bloquant | Invité : pièces jointes non remises | Corrigé : document géré relié `produced_by` (§4.5-1) ; essai invité limité à `documents.get` ; R-7 |
| 2 | majeur | FRR et E2-b intégrées (`45794a5f`) | Corrigé §2.5, §2.6 |
| 3 | majeur | R-CR-1 mal fondé ; vraie fuite = sources d'éléments dans un modèle importé ; REGEN non appliqué | Corrigé §4.5-5, -6 |
| 4 | majeur | `'partial'` = aussi « accordé ailleurs » (sonde exécutée) | §2.1, D-PIL-9, essai « Léa sur Voirie » |
| 5 | majeur | « Un seul refus tracé » impossible dans un service | PIL-V placée dans `access.check` (§4.4) |
| 6 | majeur | Rejeu reçu | Idem (`receivedReplayCovers`) + essai |
| 7 | majeur | `core/{phases,baselines}.ts` partagés avec SD | PIL n'y touche plus |
| 8 | majeur | Plan : après le contrat de la grille | D-PIL-0 ; vocabulaire neutre |
| 9 | majeur | `designatedOn` limitée au trait `action` ; troisième sens | « me concerne » = définition de la grille ; D-PIL-3 |
| 10 | majeur | Participants absents de `MeetingSummary` | `meetings.get` pour les réunions de la semaine (§4.3) |
| 11 | majeur | `FieldInput` dans neuf écrans ; source des noms | Noms d'éléments retirés ; changement dans `FieldInput` seul |
| 12 | majeur | Usage « Compte rendu » = changement de contrat ; pièce jointe depuis `documents` non répliquée | Plus d'usage nouveau ni de pièce jointe : type de document de la méthode (§4.5) ; D-PIL-11 |
| 13 | mineur | Essai Valideur/Archiver déjà vert ; cas manquants | Essais complétés (§4.1) |
| 14 | mineur | Raccourci par type | Corrigé (§4.4) |
| 15 | mineur | Lecteur partiel ≠ refus certain ; message oracle | Corrigé (§4.1, §4.4) |
| 16 | mineur | Multiligne déjà géré | Corrigé (§2.5) |
| 17 | mineur | PDF sans modèle = option non retenue ; `ctx.print` hors bureau | PDF fixe retiré (§4.5-4) |
| 18 | mineur | UC mal étiquetés | Corrigé (§3) |
| 19 | mineur | Identifiant de session | Corrigé (en-tête) |
| 20 | mineur | `assignRole` : compte désactivé ; D-PIL-5 = inviter | D-PIL-10 ; D-PIL-5 reformulée |
| 21 | mineur | `pilot-rights.ts` intenable | `permissionsFor` dans `permissions.ts` (C-3) |
| 22 | mineur | Persona Paul | Paul sans compte = fichier exporté (§4.5) |
| 23 | mineur | Estimations sans attentes | §3 : attentes nommées, non estimées |
