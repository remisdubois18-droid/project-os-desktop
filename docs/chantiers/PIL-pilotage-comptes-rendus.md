# Chantier PIL — Pilotage et comptes rendus

Créée le 2026-10-23 par la coordination ; tenue ensuite par la session du chantier (branche `claude/chantier-pil-pilotage-cr`,
session de domaine lancée par la coordination `session_01DicSTsgHcvBZyier39WbgU`). C'est l'état de reprise si la session s'arrête.

Repères de lecture : **[D]** décision confirmée du propriétaire ; **[V]** vérifié dans le code ou par exécution à la tête
`976bcdce` ; **[H]** hypothèse ; **[P]** proposition de la session PIL ; **[O]** point ouvert. Estimations en heures et en cycles
(un cycle = construction → relecture hostile → intégration ; règle 14 de `docs/chantiers/README.md`).

## Origine

Revue complète du propriétaire du 2026-10-20 (`docs/revue/REVUE_2026-10-20.md`) et plan de reprise validé le 2026-10-23
(`docs/revue/PLAN_REPRISE_2026-10-20.md`) : chantiers (b) 7 et 8 du plan : champ personne = liste des comptes + saisie libre,
boutons du pilotage absents sans droit, « Mon travail », référence de constat, case « Valider » sur Phases (REV-PI-1, 3, 5) ;
compte rendu en Word ou PDF avec un modèle (REV-RE-4). Zone proposée par la coordination : écrans et services du pilotage
(phases, jalons, références, charge, portefeuille hors fuites SEC), génération du compte rendu (passage C-3 sur
`documents/**` avec SD).

## État

- 2026-10-23 : session lancée ; branche alignée sur `origin/claude/cool-curie-c6snmd` (`976bcdce`, avance rapide) ; `npm ci` fait.
- 2026-10-23 : lectures obligatoires faites (CLAUDE.md et ses six documents, section « Revue complète » de `DECISIONS.md`,
  `REVUE_2026-10-20.md`, `domaine-C`, `domaine-E`, plan de reprise, `chantiers/README.md`, `controle/PROCEDURE.md`, registre).
  Trois sondes en lecture seule (Opus 5.5) sur le code : pilotage et droits, champ personne et comptes, compte rendu et
  génération ; points clés revérifiés à la main (§2). `git fetch --all --prune` : aucune branche non intégrée ne touche le
  code du pilotage, du champ personne, de « Mon travail » ni de la génération (§2.6).
- 2026-10-23 : **fiche v1** (ce document) rédigée ; relecture hostile à suivre (§8). Aucun code écrit.

---

## 1. Périmètre

### 1.1 Décisions à mettre en œuvre [D]

| Id | Décision (mot pour mot ou lecture de la coordination) | Ce que PIL en fait |
|---|---|---|
| REV-PI-1 | Case « Valider » sur la ligne Phases : décider un jalon, clôturer, rouvrir ; « Modifier » : dates, référence, archiver | **Utilisateur** de la grille (UC08 la construit, la coordination fixe son contrat). PIL demande la répartition exacte des méthodes (§6, D-PIL-1) et branche ses écrans dessus. |
| REV-PI-3 | Liste des comptes + saisie libre pour le champ « personne » ; Paul sans compte reste un nom tapé | Tranche **PIL-P**. |
| REV-PI-5 a | Référence de simple constat permise à tout moment | Déjà vrai dans le code [V] ; PIL ajoute un essai qui le fige et demande la correction du guide (tranche **PIL-B**, §4.1). |
| REV-PI-5 b | Boutons du pilotage absents, avec une note, pour qui n'a pas le droit (D-UC08-3 appliquée) | Tranche **PIL-B**. |
| REV-PI-5 c | « Mon travail » montre d'abord ce qui vous concerne, bouton « Tous mes projets » | Tranche **PIL-M**. |
| REV-PI-5 d | Décider un jalon, clôturer, prendre une référence exige de voir tout ce que le contrôle ou la photo reprend | Tranche **PIL-V**. |
| REV-RE-4 | Compte rendu remis en Word ou PDF à partir de la version publiée, avec un modèle de l'organisation, rangé comme document de la réunion | Tranches **PIL-CR-0** (conception détaillée et sondes), **PIL-CR-1**, **PIL-CR-2**. |

Décisions voisines qui s'appliquent : REV-DR-8 (« pour modifier, il faut voir »), REV-DR-9 (la grille fait foi partout),
REV-DR-10 (« seulement ce qui le concerne » = ses éléments, réunions, documents liés), REV-RE-5 a (publier = Modifier sur les
réunions), REV-DO-1 (modèles de documents gérés par Admin et Responsable), D-SD-8 et Q-DOC (l'invité reçoit les documents produits
par la réunion), D-UC08-3, R-41 (un export ne remplace un fichier qu'après confirmation), R-50 Q2 et R-51 (« Mon travail »).

### 1.2 Hors périmètre de PIL (et responsable)

| Sujet | Responsable | Raison |
|---|---|---|
| Format et construction de la grille (`catalog.ts`, `presets.ts`, neuf modèles, mode personnalisation) | COORD (contrat), UC08 (construction) | Plan de reprise (b) 1 ; PIL en est utilisateur. |
| Totaux du portefeuille cohérents pour un compte partiel (REV-PI-2) | SEC | Fuite, `portfolio/**`. |
| Vue « Direction / lecture synthèse » du portefeuille | grille (UC08), après le contrat | Consigne de lancement. |
| Jalon, clôture, référence et compte rendu « en attente du serveur » en équipe (D-SD-16) ; référence différente d'un PC à l'autre (A5) | SD | Fiche `sync-documents`, tranche T0m. PIL n'y touche pas ; PIL-V et PIL-CR ne doivent pas l'empêcher (§7, R-4). |
| Générer un document exige de tout voir (REV-DO-3 a, tranche REGEN) | UC08 | PIL réutilise le même prédicat (§4.4, §4.5). |
| Accepter une proposition selon les droits (REV-RE-1) | UC08 | Fuite, `meetings/**`. |
| Méthodes complètes avec risques, budget, charge (REV-PI-4) | STU | — |
| Disposition qui suit la personne sur tous ses PC (R-51 « me suit partout ») | non attribué [O] | Signalé ; PIL garde le choix « ce qui me concerne / tous » sur le poste (§4.3). |

---

## 2. État réel vérifié [V] (tête `976bcdce`)

### 2.1 Services du pilotage et droits

| Méthode | Implémentation | Clé du catalogue (`src/core/access/catalog.ts`) |
|---|---|---|
| `phases.overview`, `phases.decide`, `phases.plan` | `src/backend/modules/core/phases.ts:134`, `:313`, `:241` | l. 173-175, groupe `milestones` |
| `phases.assignRole` | `phases.ts:188` (accepte déjà `accountId`, vérifié contre `access_accounts`, l. 198-200) | l. 179, groupe `projects` |
| `projects.closureOverview`, `projects.close` | `phases.ts:380`, `:397` | l. 163-164, `projects` |
| `projects.reopen`, `projects.archive`, `projects.unarchive` | `phases.ts:443`, `:447`, `:451` (privé `setStatus` l. 424) | l. 165-167, `projects` |
| `baselines.list`, `baselines.capture`, `baselines.compare` | `src/backend/modules/core/baselines.ts:50`, `:55`, `:123` | l. 170-172, `milestones` |
| `finance.setCapacity`, `portfolio.setCapacity` | `finance/service.ts:100`, `portfolio/service.ts:616` | l. 326-327, 336-338 |

- Le contrôle d'un appel direct est fait par le répartiteur selon le catalogue ; `authorizeServiceWrite` (`workspace/session.ts:343`)
  ne joue que pour les écritures de service (connecteur, import, extension, assistant).
- **Aucun contrôle « voir tout ce que cela reprend »** : les prérequis d'un jalon lisent tous les éléments
  (`phases.ts:127`, `this.s.items.list({ projectId })`) ; l'instantané d'une référence aussi (`baselines.ts:75`, et le coût prévu
  l. 104). Le seul traitement est un **masquage de la réponse** après coup (`access/service.ts:1150-1165`, `filterModuleView` :
  `checks[].failing` illisibles retirés pour `phases.*` et `projects.closureOverview`). Conséquence (constat du domaine C) : qui
  décide un jalon peut accorder une dérogation sans voir ce qui manque.
- Une **décision « à blanc » de lecture**, sans trace, existe déjà : `src/backend/modules/portfolio/reads.ts` (SEC), par
  `session.checkServiceWrite` sur une méthode de lecture ; deux copies existent dans `extensions` et `imports` ; l'en-tête demande
  « un emplacement commun, ou un port de lecture d'`access` » à la coordination. La tranche REGEN d'UC08 décide de la même façon
  (fiche UC08 tour 3, l. 343 : « décision à blanc de lecture de chaque élément repris », mesure 0,7 à 0,9 s pour 1 500 actions).
- **Pas de grille dans le code** : aucun `grid`, `grille`, `Valider` dans `src/core/access` ni `src/backend/modules/access`.
  Modèle Valideur actuel (`presets.ts:43-55`) : `phases.decide`, `projects.close`, sans `projects.reopen` (contraire à REV-PI-1,
  à régler par la grille).

### 2.2 Écrans du pilotage

- Aucun bouton d'écriture du pilotage ne consulte les droits ; ils ne dépendent que du statut du projet :
  `PhasesTab.tsx:198`, `:268`, `:405` (`writable = status === 'active'`) ; `ClosurePanel.tsx:40`, `:52`, `:58` ;
  `BaselinesTab.tsx:301` ; `finance/WorkloadTab.tsx:286` ; `portfolio/WorkloadPanel.tsx:180` (seulement `disabled={busy}`).
- Motif réutilisable : `src/renderer/components/permissions.ts` (`permissionFor(method, projectId)` → `'yes' | 'no' | 'partial'`,
  sans trace au journal, `'yes'` hors équipe ; `readProjectRights`, `callIfAllowed`). Exemple d'usage : `ItemEditor.tsx:103-107`.
  `partial-read-notice.tsx` fournit les notes de lecture limitée.
- Aucun essai ne vérifie qu'un bouton du pilotage est absent sans droit (cohérent : la fonction n'existe pas).

### 2.3 Champ « personne »

- `FIELD_TYPES` contient `person` (`src/core/contracts/method.ts:49`, commentaire : « v1 : nom libre ; deviendra une référence
  d'acteur avec UC-36 »). Valeur stockée : **le nom, en texte libre**. Saisie : `FieldInput.tsx:120` traite `person` comme `text`
  (un `<input type="text">`, aucune liste).
- Champs `person` des méthodes fournies : `responsable` (projet, action), `decideur` (décision), `demandeur` (changement) ; les
  participants de réunion sont un `longtext` dans les méthodes, et une table propre au module (`Participants.tsx`, avec `accountId`
  facultatif). Propriétaire d'un risque : champ `person` ou `text` (`risks/config.ts:73`). Ressource de la charge : valeur d'un champ
  `person`, comparée après `trim()` (`finance/workload.ts:158`) ; capacités indexées **par nom**.
- Rôles de projet : `projects.role_assignments` = `{ person, accountId | null, label }` ; l'écran n'envoie jamais `accountId`
  (`PhasesTab.tsx:272`).
- Liste des comptes lisible par **tout** compte : `access.status.selectableAccounts` (id, nom, comptes actifs ;
  `contracts/api/access.ts:202`, capacité `always`). `access.accounts` est de nature administration (refusée au Contributeur).
  Hors équipe : aucun compte ; le nom de la personne est `profile.get().name` (« Modifier mon nom »).
- « Concerne » : `src/core/access/designation.ts` (`designatedOn`) compare le **nom exact** du compte (casse et espaces comptent)
  aux champs `person` des types porteurs du trait `action` ; **aucun appelant** dans `src/`. La fiche UC08 (tour 3) en fait la règle
  de la grille (« désignée une personne citée dans tout champ personne d'un élément de type action », UC08-DESIGNE-LIT).

### 2.4 « Mon travail »

- Pas d'API dédiée : `my-work/data.ts:103-140` assemble `projects.list`, puis par projet `projects.get`, `items.list`,
  `meetings.list`, `proposals.list`, avec `computeCockpit`. **Aucun filtre par personne** : `assignee` n'est qu'affiché
  (`data.ts:89`). Identité : `access.status.currentAccount` (équipe) ou `profile.get` (individuel).

### 2.5 Compte rendu et génération de documents

- Version publiée : table `meeting_minutes` (`meetings/migrations.ts:78-93`), immuable (déclencheurs), `sections` en JSON
  `{ key, kind, title, body }` (corps en texte brut), `published_at`, `published_by` (nom), `reason`, `checksum`. Publication :
  `publishMinutes` (`meetings/service.ts:1340-1372`), clé `meetings.publishMinutes` (`catalog.ts:263`). Lecture : par `meetings.get`
  (`minutesVersions`). `minutesText` (`core/meetings/minutes.ts:126`) n'a aucun appelant. **Aucun fichier** produit, aucun export,
  aucune impression (`MinutesPanel.tsx`).
- Génération de documents : `DocumentService.generate` (`documents/service.ts:1682-1795`), modèles DOCX/ODT remplis par le code
  du dépôt (`src/core/documents/wordml.ts`, `odf.ts` ; aucune bibliothèque tierce), balises `{{nom}}` et lignes de tableau
  `{{liste.colonne}}`. Sources possibles (`core/documents/sources.ts:56-80`) : projet, document lui-même, génération, listes
  d'éléments par type ; **aucune source réunion ni compte rendu**. Un modèle est rattaché à une méthode et à un type de document.
  Bibliothèque : `generique.compte_rendu` v1 (`core/documents/library.ts:48-61`), qui ne connaît pas les sections du compte rendu.
- PDF : (a) HTML → PDF par `ctx.print.htmlToPdf`, **réservé au module `documents`** (`modules/types.ts:135-140`) ;
  (b) DOCX/ODT → PDF par LibreOffice **seulement s'il est installé** (`documents.exportPdf`, `converterStatus`).
- Rattachement à une réunion : pièces jointes (`meetings.addAttachment`, table `meeting_attachments`) ou objet relié par lien
  `produced_by`. L'invité lit les deux : `guestsOf` (`meetings/guests.ts:25-29`) reconnaît la réunion, ses objets `produced_by` et
  ses pièces jointes ; `GUEST_READ_METHODS` (`access/reach.ts:114-122`). La méthode simple n'a **aucun type de document** (D-1 retiré).
- Ports entre modules : déclarés dans `src/backend/modules/types.ts` (contrat de la coordination ; précédent `MeetingGuestPorts`).

### 2.6 Branches non intégrées (P-8)

`git fetch --all --prune` le 2026-10-23 ; écarts à `976bcdce` : UC08 (`b6831e59`, fiche et sondes seulement, FRR `93c63c87` et
E2-b `5be81fe9` livrées, non intégrées), SEC (`53cce43a`), SD (`598cd81c`, `sd-T1c` à moitié), AP (`d49f907a`), CF (`31998413`) ;
STU et SAV : pas encore de branche poussée. `git diff --stat` vers ces branches : **aucune** ne touche `src/backend/modules/core/
{phases,baselines}.ts`, `src/renderer/features/{projects,my-work,finance}/**`, `FieldInput.tsx`, `documents/**`, `core/documents/**`,
`meetings/**` en code. Aucune fonction du périmètre n'existe ailleurs.

---

## 3. Découpage en tranches (vue d'ensemble)

| Tranche | Objet | UC | Dépend de | Estimation |
|---|---|---|---|---|
| **PIL-B** | Boutons du pilotage absents avec une note, sans droit ; référence de constat figée par essai | UC-19, 20, 22, 18, 21, UC-08 | zone inscrite | 4 à 6 h, 1 cycle |
| **PIL-M** | « Mon travail » : d'abord ce qui me concerne, bouton « Tous mes projets » | UC-15 (R-50) | zone ; D-PIL-3 (définition de « concerne ») | 4 à 6 h, 1 cycle |
| **PIL-P** | Champ personne : liste des comptes + saisie libre ; rôles de projet reliés au compte | UC-16, 18, 20, UC-36 | zone (C-3 sur `FieldInput.tsx`) | 5 à 8 h, 1 à 2 cycles |
| **PIL-V** | Décider, clôturer, photographier exige de lire tout le projet (refus explicite) | UC-19, 20, 22, UC-08 | D-PIL-2 (port de lecture commun) ; C-3 sur `core/{phases,baselines}.ts` | 4 à 6 h, 1 cycle |
| **PIL-CR-0** | Conception détaillée du compte rendu en fichier : sondes (texte multiligne dans `wordml`, PDF), contrat des ports | UC-32, UC-28 | FRR intégrée (titres réduits du lecteur), REGEN conçue | 3 à 4 h, fiche relue |
| **PIL-CR-1** | Rendu : modèle de compte rendu par défaut, sources réunion/compte rendu, DOCX/ODT, PDF | UC-32, UC-28 | PIL-CR-0 ; C-3 `documents/**` (SD), port dans `types.ts` (COORD) | 8 à 12 h, 2 cycles |
| **PIL-CR-2** | Bouton « Créer le fichier », rangement avec la réunion, droits, invité | UC-32, UC-33, UC-42 | PIL-CR-1 ; C-3 `meetings/**`, `MinutesPanel.tsx` ; tour sur `catalog.ts` | 6 à 8 h, 1 à 2 cycles |

Ordre proposé [P] : PIL-B → PIL-M → PIL-P → PIL-V → PIL-CR-0 → PIL-CR-1 → PIL-CR-2. PIL-B, PIL-M et PIL-P ne touchent que des
écrans et ne dépendent pas du contrat de la grille : `permissionFor` lit les permissions effectives (`access.myPermissions`), qui
suivront la grille sans changement d'écran le jour où elle remplacera les modèles actuels. Total estimé : 34 à 50 h, 8 à 10 cycles.

---

## 4. Conception par tranche

### 4.1 PIL-B — Boutons absents sans droit (REV-PI-5 a, b ; D-UC08-3)

**Comportement [P].**
- Chaque bouton d'écriture du pilotage n'est affiché que si `permissionFor(méthode, projectId)` ≠ `'no'` **et** que le statut du
  projet le permet (règle actuelle gardée). `'partial'` (droit soumis à une condition sur l'élément) garde le bouton : le refus
  n'est pas certain (D-UC08-3 : « quand le refus est certain »).
- À la place d'un bouton retiré, une note courte et unique par zone, du type de celle des autres écrans : « Vous pouvez consulter
  ces phases ; décider un jalon demande le droit « Valider » sur les phases. » Une seule note par panneau, pas une par bouton.
- Correspondance bouton → méthode (aujourd'hui ; la grille n'y change rien côté écran) :

| Écran | Bouton | Méthode |
|---|---|---|
| `PhasesTab` | « Décider le jalon… » | `phases.decide` |
| `PhasesTab` | date prévue, « Utiliser cette date » | `phases.plan` |
| `PhasesTab` | rôle du projet (pilote, décideur attendu) | `phases.assignRole` |
| `ClosurePanel` | « Clôturer le projet… » / « Rouvrir… » / « Archiver » / « Sortir des archives » | `projects.close` / `reopen` / `archive` / `unarchive` |
| `BaselinesTab` | « Prendre une référence… » | `baselines.capture` |
| `WorkloadTab` | saisie de capacité du projet | `finance.setCapacity` |
| `WorkloadPanel` (portefeuille) | saisie de capacité partagée | `portfolio.setCapacity` (portée espace) |

- Les droits sont chargés une fois par projet affiché (un seul `access.myPermissions` par projet, mis en cache le temps de
  l'écran, rechargé au changement de compte comme `ItemEditor` le fait) ; aucun appel n'est tracé au journal (`permissionFor`).
- REV-PI-5 a : rien à changer dans le service (une seconde référence sans `changeId` est acceptée, sonde S4 du domaine C) ; PIL
  ajoute l'essai qui le fige et une note dans la bulle de `BaselinesTab` si elle dit autre chose. La phrase du guide
  (chapitre 5 : « les suivantes s'appuient sur une demande de changement approuvée ») est à corriger : demande à la file de
  `docs/guide/**` (§6, D-PIL-6).

**Fichiers [P].** `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx`,
`src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx`, nouveau
`src/renderer/features/projects/pilot-rights.ts` (chargement des droits du pilotage pour un projet, au-dessus de
`permissionFor`, sans le dupliquer), essais nouveaux.

**Essais capables d'échouer [P].**
- `tests/unit-web/pil-boutons-droits.test.tsx` : rendu des cinq écrans avec un faux `call` (`access.status.team = true`,
  `myPermissions` refusant chaque méthode tour à tour) : le bouton visé est absent, la note présente ; avec `'granted'` ou
  `'partial'`, le bouton est présent ; hors équipe, tous présents. Témoin : l'essai échoue sur la tête actuelle (boutons présents).
- `tests/e2e/pil-boutons-droits.spec.ts` : espace en équipe, comptes Observateur et Valideur (modèles actuels) sur un projet par
  phases : l'Observateur ne voit ni « Décider le jalon… » ni « Clôturer », le Valideur voit « Décider le jalon… » mais pas la date
  prévue ni « Archiver » ; aucun refus n'est inscrit au journal pendant le parcours.
- `tests/integration/pil-reference-constat.test.ts` : trois références successives sans demande de changement, sur un projet sans
  changement approuvé : toutes acceptées, numérotées 1 à 3.

### 4.2 PIL-P — Champ personne : comptes + saisie libre (REV-PI-3)

**Comportement [P].**
- Un champ de type `person` propose, en saisie, la **liste des comptes actifs de l'équipe** (`access.status.selectableAccounts`,
  lisible par tout compte) suivie des **noms déjà utilisés dans le projet** (valeurs des champs `person` du projet, distinctes) ;
  la saisie libre reste permise (Paul). Hors équipe : votre nom (`profile.get`) puis les noms déjà utilisés.
- La valeur enregistrée reste **le nom** (texte), sans changement de contrat ni migration [P, choix réversible] : `designatedOn`,
  la charge et les capacités comparent déjà des noms ; choisir dans la liste garantit le nom exact du compte (« Carla », pas
  « Carla M. »). Un nom tapé proche d'un compte (casse, espaces, accents différents) affiche une aide non bloquante : « Vouliez-vous
  dire « Carla » (compte de l'équipe) ? » ; rien n'est corrigé sans clic.
- Rôles de projet (`PhasesTab`) : même saisie ; un nom choisi dans la liste envoie aussi l'`accountId` (déjà accepté par
  `phases.assignRole`).
- **Limite écrite [H]** : un compte renommé après coup ne se retrouve plus dans les champs déjà remplis (comparaison par nom). Le
  passage à une référence de compte (commentaire de `method.ts:49`) est un changement de contrat partagé (désignation, charge,
  imports, exports, formules, copies d'équipe) : hors de PIL, proposé à la coordination (§6, D-PIL-4).
- Participants d'une réunion : `Participants.tsx` invite un compte par `access.accounts` (administration seulement). Passer à
  `selectableAccounts` donnerait la liste à qui tient la réunion ; c'est la zone réunions (UC08/U) : demande, pas tranche PIL
  (§6, D-PIL-5).

**Fichiers [P].** `src/renderer/components/FieldInput.tsx` (cas `person` seulement ; zone U, C-3 demandé), nouveau
`src/renderer/components/PersonInput.tsx` (C-3, même zone), `src/renderer/features/projects/PhasesTab.tsx` (rôles), essais.
Composant HTML natif `<input list>` + `<datalist>` (aucune bibliothèque ; reprise d'abord : rien à ajouter, la plateforme suffit).

**Essais [P].**
- `tests/unit-web/pil-champ-personne.test.tsx` : la liste contient les comptes actifs (pas les désactivés), puis les noms du
  projet sans doublon ; un nom libre est enregistré tel quel ; l'aide « Vouliez-vous dire » apparaît pour « carla » et pas pour
  « Paul » ; hors équipe, le nom du profil est proposé.
- `tests/e2e/pil-champ-personne.spec.ts` : Léa choisit « Carla » pour une action ; Carla (compte) voit l'action dans « Mon travail »
  (après PIL-M) et la charge de Carla n'est pas coupée en deux ; Paul tapé reste accepté.
- `tests/integration/pil-roles-compte.test.ts` : `phases.assignRole` avec `accountId` d'un compte de l'équipe : vue
  `ProjectRoleView.accountId` renseignée ; compte inconnu refusé (déjà codé, figé par l'essai).

### 4.3 PIL-M — « Mon travail » : ce qui me concerne d'abord (REV-PI-5 c ; REV-DR-10)

**Comportement [P].**
- Deux modes : **« Ce qui me concerne »** (par défaut) et **« Tous mes projets »** (le contenu actuel). Bouton à bascule en tête de
  l'écran ; le choix est mémorisé sur le poste, comme les autres réglages de « Mon travail » (R-51 « me suit partout » reste non
  construit, hors PIL).
- « Me concerne » (définition proposée, D-PIL-3) : un élément dont **un champ `person`** vaut mon nom exact (même règle que
  `designatedOn`, étendue à tous les types : une décision dont je suis `decideur`, un risque dont je suis propriétaire) ; une
  réunion dont je suis participant (`accountId` = mon compte, ou nom égal hors équipe) ; une proposition d'une telle réunion. Mon
  nom : `currentAccount.name` en équipe, `profile.get().name` sinon.
- Écart volontaire avec la grille [P] : la désignation de la grille (UC08) ne retient que les types porteurs du trait `action`
  (faire avancer un élément) ; « Mon travail » est un **affichage**, qui doit montrer aussi « les décisions à prendre » dont je suis
  décideur (encart existant). Les deux utilisent la même comparaison de nom (`designatedOn` réutilisée, pas réécrite) ; à confirmer
  par UC08 (D-PIL-3).
- Rien ne me concerne : l'écran le dit et propose « Tous mes projets » (jamais un écran vide muet).

**Fichiers [P].** `src/renderer/features/my-work/{data.ts,MyWorkPage.tsx,MyWorkFullList.tsx}` (ligne `ERGO.mon-travail` du registre :
IDENTITE, « en développement » sur `codex/corrections-identite`, aucune branche de ce nom au dépôt [V] ; transfert à demander,
D-PIL-7), essais.

**Essais [P].**
- `tests/unit-web/pil-mon-travail-moi.test.ts` : jeu de données à trois personnes ; mode « me concerne » : seulement les éléments,
  réunions et propositions de Bruno ; « Tous mes projets » : tout ; « bruno » (casse) ne compte pas (règle de nom exact, figée) ;
  hors équipe, le nom du profil sert.
- Témoins existants à garder verts : `ux-mon-travail-liste`, `ux-mon-travail-copie`, e2e `ux-mon-travail-liste.spec.ts` (adapté au
  mode par défaut si besoin, adaptation annoncée).

### 4.4 PIL-V — Voir tout ce que cela reprend (REV-PI-5 d ; REV-DR-8)

**Comportement [P].**
- `phases.decide`, `projects.close` et `baselines.capture` sont refusés, en équipe, au compte qui **ne lit pas chaque élément vivant
  du projet** (et la fiche projet), avec `FORBIDDEN` et un message clair : « Pour décider ce jalon, il faut voir tous les éléments du
  projet ; certains vous sont masqués. » Prédicat : « lit chaque élément », jamais « portée `entire` » (même règle que REGEN).
- Pourquoi « tout le projet » et pas « les seuls éléments que les prérequis citent » : la photo d'une référence reprend tout le
  projet ; un prérequis peut porter sur un type entier ; et un calcul plus fin ne serait sûr qu'avec le moteur des prérequis. Un
  calcul plus fin pour le jalon est possible plus tard sans changer la règle.
- `projects.reopen`, `projects.archive`, `phases.plan`, `phases.assignRole` : ne reprennent ni contrôle ni photo, pas concernés.
- Décision à blanc, sans trace par élément ; **un seul** refus tracé, celui de l'appel. Raccourci : si la permission de lecture
  d'`items.get` est accordée sans condition sur le projet, la décision est prise une fois (le relevé de REGEN mesure 0,4 à 0,6 s
  pour 1 500 actions avec raccourci, 0,7 à 0,9 s sans).
- Écran : PIL-B affiche en plus, à qui lit partiellement le projet (`PartialReadNotice` déjà présent sur la page du projet), la
  note « Décider un jalon demande de voir tout le projet » à la place du bouton (refus certain).
- Hors équipe : rien ne change (tout est lu).

**Fichiers [P].** `src/backend/modules/core/phases.ts` (`decide`, `close`), `src/backend/modules/core/baselines.ts` (`capture`)
(lignes UC20, UC22, UC19 : COORD ; C-3 demandé), lecture par le **port de lecture commun** demandé (D-PIL-2) — PIL n'ajoute pas une
quatrième copie de `portfolio/reads.ts` ; essais nouveaux.

**Essais [P].** `tests/integration/pil-voir-tout.test.ts` : en équipe, un compte qui a `phases.decide`, `projects.close`,
`baselines.capture` mais ne lit qu'un type d'éléments (règle de portée sur le type) : trois refus `FORBIDDEN`, aucune décision,
aucune clôture, aucune référence écrite, un événement de refus par appel ; même compte, lecture de tout : trois succès ; compte qui
lit tout sauf un élément désigné à un autre : refus (cas limite) ; mode individuel : succès. Témoins `phases.test.ts`,
`baselines.test.ts`, `access-phase-roles.test.ts` verts.

### 4.5 PIL-CR — Compte rendu en Word ou PDF avec un modèle (REV-RE-4)

**Ce qui est décidé [D].** Fichier Word ou PDF **à partir de la version publiée**, **avec un modèle de l'organisation**, **rangé
comme document de la réunion**, que l'invité reçoit (D-SD-8, Q-DOC).

**Architecture proposée [P], à arrêter en PIL-CR-0.**
1. **Modèle.** Un modèle de compte rendu est un modèle de document de la bibliothèque de l'espace (géré par Admin et Responsable,
   REV-DO-1), avec un **usage « Compte rendu de réunion »** au lieu d'un rattachement à un type de document de méthode (la méthode
   simple n'en a pas). Sources nouvelles : `reunion.titre`, `reunion.date`, `reunion.lieu`, `reunion.type`, `reunion.reference`,
   `cr.version`, `cr.publie_le`, `cr.publie_par`, `cr.motif` ; listes `cr.sections` (titre, texte), `cr.participants` (nom,
   présence) ; `project.*` et `generation.*` existantes. Un **modèle par défaut** fourni (version 2 de `generique.compte_rendu`,
   neutre, sans charte d'organisation) ; l'organisation importe le sien (`documents.importTemplate`, inspection du contenu actif
   existante).
2. **Rendu** dans le module `documents` (il possède les modèles, le remplissage `wordml`/`odf`, la conversion LibreOffice et le
   seul port d'impression) : nouvelle opération qui lit la version publiée par un **port de lecture du module réunions** déclaré
   dans `modules/types.ts` (précédent `MeetingGuestPorts`), remplit le modèle et rend DOCX, ODT ou PDF.
3. **PDF.** Avec LibreOffice installé : conversion du DOCX rempli (fidèle au modèle). Sans LibreOffice : PDF à mise en page fixe
   par `print-html` + `htmlToPdf`, **annoncé comme tel** avant la création (« sans le modèle de votre organisation ; Word reste
   fidèle »). Aucune dépendance obligatoire (CLAUDE.md).
4. **Rangement.** Le fichier est enregistré comme **pièce jointe de la réunion** (une par version publiée et par format,
   nom `CR-<référence>-v<n>.docx|pdf`, empreinte), par un port d'écriture du module réunions, ou comme document relié `produced_by`
   quand la méthode a un type de document [O, PIL-CR-0]. Les deux sont lus par l'invité aujourd'hui (§2.5). La pièce jointe marche
   avec toutes les méthodes, d'où la préférence [P].
5. **Droits.** Créer le fichier = « Modifier » sur les réunions (comme publier, REV-RE-5 a) ; nouvelle clé du catalogue au groupe
   `meetings`, portée la réunion (tour dans la file de `catalog.ts`, D-PIL-8). Bouton absent sans droit (PIL-B appliqué).
6. **Interface.** `MinutesPanel` : sur une version publiée, « Créer le fichier… » (Word, PDF ; modèle choisi parmi les modèles
   d'usage « Compte rendu », le défaut présélectionné) ; « Exporter… » pour l'écrire hors de l'espace (remplacement après
   confirmation, R-41).

**Risques à lever en PIL-CR-0 [O].**
- **R-CR-1 (fuite)** : le fichier rangé est lu par tous ceux qui lisent la réunion. S'il est créé par un compte qui lit plus qu'un
  autre lecteur de la réunion, et que la lecture de la version publiée est réduite pour ce dernier (titres consignés réduits, FRR
  d'UC08, livrée, non intégrée), le fichier rendrait au second ce que son écran lui cache. Options : (a) rendre le fichier depuis la
  version telle que **tout** lecteur de la réunion la lit ; (b) exiger que le créateur lise chaque élément cité **et** réserver la
  pièce jointe aux lecteurs complets. Recommandation provisoire : (a), à confirmer avec UC08 après l'intégration de FRR.
- **R-CR-2** : texte multiligne d'une section dans une balise `{{…}}` de `wordml.ts` (sauts de ligne, puces « - ») : à sonder ;
  sinon une ligne de tableau par paragraphe.
- **R-CR-3** : D-SD-16 (compte rendu publié hors ligne « en attente du serveur ») : un fichier ne se crée que sur une version
  numérotée ; à aligner avec SD.

**Fichiers [P].** CR-1 : `src/backend/modules/documents/**` (zone SD, C-3 demandé, après REGEN d'UC08 sur `generate` si elle passe
avant), `src/core/documents/{sources,library}.ts` (zone FORMATS, C-3 demandé), `src/backend/modules/types.ts` (déclaration du port
par la coordination). CR-2 : `src/backend/modules/meetings/**` (fourniture des ports ; C-3 à la coordination, comme pour UC08),
`src/renderer/features/meetings/MinutesPanel.tsx` (zone U, C-3), `src/core/access/catalog.ts` (tour de file), essais.

**Essais [P].** Intégration : modèle par défaut rempli depuis la version 2 (et non le brouillon ni la version 1) ; DOCX relu (balises
toutes remplies, aucun marqueur de valeur absente) ; PDF commence par `%PDF-` ; sans LibreOffice, PDF fixe et avertissement ;
pièce jointe créée une fois par version et format (seconde demande : refus ou même fichier, à arrêter) ; invité Paul lit le fichier ;
Olga (sans Modifier) refusée ; R-CR-1 couvert par un essai à deux comptes. e2e : Léa publie, crée le Word, l'exporte.

---

## 5. Zone demandée au registre (moment A, par la coordination)

| Chemin | Responsable actuel [V registre] | Demande |
|---|---|---|
| `src/renderer/features/projects/{PhasesTab,ClosurePanel,BaselinesTab}.tsx` | COORD (UC20, UC22, UC19) ; fichiers d'écran confiés à U (CH-48) | attribution à PIL (PIL-B, PIL-P, PIL-V) |
| `src/renderer/features/projects/pilot-rights.ts` (nouveau) | — | PIL |
| `src/renderer/features/finance/WorkloadTab.tsx`, `src/renderer/features/portfolio/WorkloadPanel.tsx` | E (clos) / COORD, U (CH-48) | C-3 pour PIL-B |
| `src/renderer/features/my-work/**` | IDENTITE (`ERGO.mon-travail`, branche absente) | transfert à PIL (D-PIL-7) |
| `src/renderer/components/FieldInput.tsx`, `src/renderer/components/PersonInput.tsx` (nouveau) | U (CH-48) | C-3 pour PIL-P |
| `src/backend/modules/core/{phases,baselines}.ts` | COORD | C-3 pour PIL-V |
| `src/backend/modules/documents/**`, `src/core/documents/{sources,library}.ts` | SD ; FORMATS | C-3 pour PIL-CR-1, à son moment A |
| `src/backend/modules/meetings/**`, `src/renderer/features/meetings/MinutesPanel.tsx` | COORD (C-3 UC08), U | C-3 pour PIL-CR-2, à son moment A |
| `tests/unit-web/pil-*`, `tests/integration/pil-*`, `tests/e2e/pil-*` (nouveaux) | — | PIL |
| `docs/chantiers/PIL-pilotage-comptes-rendus.md` | PIL | — |

PIL ne touche ni `access/service.ts`, ni `catalog.ts`, ni `presets.ts` hors d'un tour de file inscrit ; ni `portfolio/**` backend (SEC).

## 6. Demandes au coordinateur

| Id | Statut | Demande | Ce qui attend |
|---|---|---|---|
| D-PIL-1 | en attente d'une réponse | Contrat de la grille, ligne « Phases, jalons et clôture » : **Voir** = `phases.overview`, `projects.closureOverview`, `baselines.list`, `baselines.compare` ; **Modifier** = `phases.plan`, `phases.assignRole`, `baselines.capture`, `projects.archive`, `projects.unarchive` ; **Valider** = `phases.decide`, `projects.close`, `projects.reopen` (REV-PI-1). Capacités : ligne « Budget et charge ». | rien chez PIL (les écrans suivent `myPermissions`) ; cohérence des notes de PIL-B |
| D-PIL-2 | en attente d'une réponse | Port de lecture commun « le compte lit-il chaque élément vivant de ce projet ? » (décision à blanc, sans trace), demandé aussi par l'en-tête de `portfolio/reads.ts` et utile à REGEN. Qui le pose et où (session, `access`, `modules/types.ts`) ? | PIL-V |
| D-PIL-3 | en attente d'une réponse | Définition de « me concerne » pour « Mon travail » (§4.3) : tous les champs `person` (et non les seuls types `action` de la grille), participants des réunions ; même comparaison de nom (`designatedOn`). À confirmer avec UC08. | PIL-M (construction possible sur la proposition, réversible) |
| D-PIL-4 | proposition | Passage du champ `person` à une référence de compte (renommage) : changement de contrat partagé, hors PIL ; à planifier ou à écrire comme limite. | rien |
| D-PIL-5 | proposition | `Participants.tsx` : proposer les comptes par `selectableAccounts` à qui tient la réunion (zone réunions). | rien |
| D-PIL-6 | en attente d'une réponse | Tour dans la file de `docs/guide/**` pour le chapitre 5 (référence de constat, boutons absents) et le chapitre 9 (fichier du compte rendu), après les tranches. | rien avant la fin |
| D-PIL-7 | en attente d'une réponse | `ERGO.mon-travail` : IDENTITE sur une branche inexistante ; transfert de `src/renderer/features/my-work/**` à PIL. | PIL-M |
| D-PIL-8 | en attente d'une réponse | Tour sur `catalog.ts` pour la clé de création du fichier du compte rendu (PIL-CR-2). | PIL-CR-2 |

Questions au propriétaire : **aucune** à ce stade. Les choix techniques (nom enregistré plutôt qu'identifiant, pièce jointe, PDF
fixe sans LibreOffice) sont réversibles et ne changent pas ses décisions ; ils lui seront montrés au rapport.

## 7. Risques et limites

- R-1 : `'partial'` garde un bouton qui sera peut-être refusé ; c'est la règle de D-UC08-3 (refus certain seulement).
- R-2 : nom exact (casse, espaces) pour « me concerne » et la charge ; atténué par la liste (PIL-P) et l'aide « Vouliez-vous dire ».
- R-3 : renommage d'un compte (D-PIL-4).
- R-4 : PIL-V ajoute un refus à des gestes qui seront aussi « en attente du serveur » (D-SD-16) ; le serveur commun devra appliquer
  la même règle (REV-DR-7) : à transmettre à SD avec PIL-V.
- R-5 : coût de PIL-V sur un gros projet (mesure prévue dans l'essai, seuil de 1 s pour 1 500 éléments à confirmer).
- R-6 : PDF sans LibreOffice non fidèle au modèle (annoncé).
- R-CR-1 à 3 : §4.5.

## 8. Relecture et suite

- Relecture hostile de cette fiche (agent distinct, Opus 5.5, effort xhigh) : à faire ; constats et suites consignés ci-dessous.
- Après la relecture : la coordination inscrit la zone (§5) ; PIL commence par PIL-B (moment A, contrôle des chevauchements,
  essais capables d'échouer, relecture hostile, `npm run verify`, identifiant de tranche dans le titre du commit).
