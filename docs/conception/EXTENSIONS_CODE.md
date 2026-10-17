# Extensions qui exécutent du code — architecture et plan de vérification de sécurité (R-17)

Tenu par la coordination. Créé le 2026-09-27, mis à jour le 2026-09-28, le 2026-09-30 (LN3-6) et le 2026-10-01 (N-10, puis R-43). Sources :
`docs/coordination/reponses/REP-20260927-2206-R-17.md`, `REP-20260928-0615-R-29.md` (décision déléguée),
`REP-20260929-2215-R-36.md` (avertissement au moment des écritures).
**État au 2026-10-01** : lots X1, X2 et X3 intégrés (section 2) ; **X4 non fait.** Sous Linux, le plan de la section 4
est exécuté par le chantier N (fiche N, « X4 sous Linux »), **sauf la ligne « Droits du processus hôte »** : les
contrôles de confinement du système sont faits, mais l'essai d'évasion simulée par code natif (X4-1) reste à faire par N.
La revue indépendante est faite (`docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md` : « satisfait
sous réserves », Linux seulement ; réserve ouverte : X4-1). Restent X4-1, puis la recette Windows (plan de la section 4
sous Windows). X4-1 : essai indépendant commandé par la coordination le 2026-10-01, non exécuté (l'environnement Cloud
refuse la construction d'un bac à sable) ; sources prêtes pour un poste de recette Linux
(`docs/chantiers/controle/revues/2026-10-01-essai-X4-1.md`). **Décision du propriétaire R-43 (2026-10-01, « je suis ta
recommandation »)** : l'essai X4-1 doit être réellement mené sur un poste de recette Linux où la construction d'un bac à
sable est autorisée (la preuve de confinement par `probe.ts` lue sur le vrai processus ne suffit pas à elle seule) ;
X4 reste « non fait » jusque-là. Le code d'extension reste non activé sous Windows et macOS (échec explicite). Les sections 1, 3 et 4 gardent la conception d'origine ; le
détail en vigueur est dans les ADR du chantier N (`docs/chantiers/N-extensions-code.md`, ADR-N1 à ADR-N9), qui font foi ;
la section 6 résume l'API offerte au code d'une extension. Les choix techniques restent réversibles tant qu'ils ne sont
pas consignés en ADR.

## 1. Besoin confirmé par le propriétaire

- L'application cible **autorise des extensions qui exécutent du code**, à condition **d'isoler l'exécution** et de
  **demander explicitement les permissions** nécessaires.
- **Aucune extension n'obtient silencieusement accès aux fichiers, au réseau ou aux données.**
- Préparer l'architecture et un **plan de vérification de sécurité**.
- **Octroi et signature (R-29, décision déléguée à la coordination le 2026-09-28, en vigueur, révisable par le
  propriétaire)** : voir section 3.2.

## 2. État actuel du code (vérifié le 2026-09-27 ; mis à jour le 2026-09-28 à l'intégration de N, `ecedcf3`, et le 2026-09-30)

- **2026-09-29 et 2026-09-30 (mission 3 de N, intégrée ; dernière relance intégrée dans `561a63e`)** : lot X3,
  partie 2 : propositions de modification et de changement d'état sur le contrat P3-6 et application par politique
  `data.apply` (ADR-N9) ; exécutions planifiées `schedule` (ADR-N7) ; panneaux `ui.panel` (ADR-N8) ; déclaration
  `relaysAiOutput` (EC-53) ; compte rendu des écritures appliquées sans confirmation, `appliedWrites` (R-36 ; compte
  rendu complet dans l'activité demandé à N, LN5-1 ; EC-53 reste ouvert jusque-là).
- **2026-09-28 (mission 2 de N, `27098fa`)** : lot X3, partie 1 : propositions de création (`data.write`), fichier
  choisi (`files.choose`), hôtes réseau déclarés (`network.hosts`), plafond des accords (ADR-N6).
- **Plateformes (ADR-N1)** : le code n'est transmis qu'après une sonde positive du processus isolé ; sinon l'exécution
  **échoue explicitement** (`isolation_unavailable`), sans repli. **Linux** : isolation vérifiée en utilisateur non root sans
  `--no-sandbox` ; revérifiée par la coordination le 2026-09-30 sur `dec0a14` (e2e `extensions-host.spec.ts` lancé avec
  `POS_E2E_SANDBOX_USER=ubuntu` : 2 tests réussis, sortie 0, dont la suite de sécurité avec le bac à sable réellement
  actif) ; en root avec `--no-sandbox` (harnais e2e du Cloud, où ce second test est ignoré), isolation non vérifiée,
  donc échec explicite. **Windows et macOS : plateformes non activées** (échec explicite,
  « aucun repli » vérifié en plateforme simulée ; ancienne option B de `docs/VERIFICATION_WINDOWS.md`, retirée le
  2026-10-16 et lisible par `git show b50cb240:docs/VERIFICATION_WINDOWS.md`, pas encore exécutée sur un poste à cette
  date) ; activation de Windows après la recette de X4 seulement.
- **2026-09-28** : lots X1 et X2 intégrés (chantier N, ADR-0017) : exécution isolée vérifiée, courtier en lecture,
  accords explicites et révocables (modèle de portée de K), signature Ed25519, politique d'espace ; les paragraphes
  ci-dessous décrivent l'état d'avant X1.

- Extensions **déclaratives** seulement (UC-38, chantier I) : méthodes et modèles de documents, inspectés avant
  installation, versions immuables, désinstallation sans retrait de données.
- Le manifeste a un champ `permissions` ; **toute permission demandée est un constat bloquant** (« cette version du
  logiciel n'accorde aucune permission aux extensions »). Aucun code d'extension n'est exécuté.
- Contenu actif d'un modèle (macros, objets incorporés, liens externes) : jamais exécuté, détecté, import sur
  confirmation explicite (EC-31).
- Interface Electron durcie : isolation de contexte, bac à sable du moteur de rendu, pas d'intégration Node, origine
  contrôlée des appels (`docs/ARCHITECTURE.md`, section 7).

## 3. Architecture proposée

- **Isolation réelle, pas seulement un processus séparé** (précisions du 2026-09-28, techniques, liées à R-29) : un
  processus à part qui garde les droits de l'utilisateur du poste (par exemple un processus utilitaire Electron ou
  Node ordinaire) **n'est pas une isolation** : il pourrait lire les fichiers, ouvrir le réseau, lancer des programmes
  ou lire le coffre des secrets. Exigences cumulées :
  1. **Interpréteur sans API hôte** (première couche) : le code de l'extension s'exécute dans un moteur JavaScript qui
     n'expose aucune fonction système (ni `require`, ni `process`, ni `fetch`, ni fichiers, ni sous-processus) ; la
     seule entrée et sortie est le canal de messages du courtier. Candidats à évaluer au lot X1 (licences comprises) :
     moteur JavaScript compilé en WebAssembly, ou contexte de rendu Chromium sans intégration Node ni script de
     préchargement autre que le canal. Cet interpréteur s'exécute **dans le processus isolé du point 2**, jamais dans
     le processus principal ni dans un processus Node ordinaire.
  2. **Isolation par le système d'exploitation : c'est la frontière de sécurité** (obligatoire) : le processus qui
     héberge l'interpréteur est confiné par le mécanisme de la plateforme — par exemple le **bac à sable Chromium
     correctement configuré** (sous Windows : jeton restreint, niveau d'intégrité bas, objet de tâche) ou un
     **mécanisme Windows équivalent** (conteneur d'application sans capacité réseau) ; mécanismes équivalents à
     établir pour macOS et Linux. Exigences : aucun accès aux fichiers de l'utilisateur ni au dossier des réglages
     (donc ni au coffre des secrets, ni aux espaces) ; **réseau direct interdit par un mécanisme vérifiable** (le
     réseau passe par le courtier, sur les hôtes déclarés et accordés) ; aucun sous-processus. Une évasion de
     l'interpréteur reste ainsi contenue par le système, pas par l'interpréteur.
     - **Le modèle de permissions de Node n'est jamais la frontière de sécurité** : sa documentation officielle
       (https://nodejs.org/api/permissions.html) précise qu'il ne constitue pas une garantie face à du code
       malveillant. Il peut s'ajouter comme défense supplémentaire ; aucune promesse de confinement ne repose sur lui.
     - **Aucun repli silencieux** : sur une plateforme où aucun environnement isolé **vérifié** n'est disponible,
       l'exécution d'une extension à code **échoue explicitement** (message qui le dit) ; jamais d'exécution dans un
       processus Node ordinaire ni dans le processus principal. Les extensions déclaratives restent utilisables.
  3. **Limites** : mémoire, durée d'un appel, débit de messages ; arrêt à tout moment ; démarrage à la demande.
  Le choix exact et ses **limites connues, par plateforme**, sont consignés en ADR au lot X1, puis vérifiés par le plan
  de la section 4 (sous Windows compris) avant toute activation sur une plateforme.
- **Aucune API ambiante** : l'extension n'a ni système de fichiers, ni réseau, ni base de données, ni accès aux autres
  extensions. Tout passe par un **courtier de capacités** du processus principal, qui vérifie chaque appel contre les
  permissions accordées.
- **Permissions déclarées et accordées** : le manifeste déclare des permissions précises ; elles sont accordées
  explicitement selon la section 3.2 et peuvent être retirées. Une permission non accordée fait échouer l'appel,
  avec un message.
- **Catalogue proposé de permissions** (portées étroites, chaque accès tracé) :
  - lecture de données : un type d'objet d'un projet choisi, ou d'un espace ;
  - écriture de données : **actions autorisées par une permission et une politique explicites** (types d'objets,
    champs, opérations : créer, modifier, transition, supprimer), exécutées **par le noyau** avec les droits du compte
    (R-21) et les mêmes contrôles qu'une saisie (révision, validation de la méthode, transitions), **tracées**
    (extension, version, compte), **réversibles quand c'est possible**, avec **confirmation des opérations
    sensibles** (suppression, action en masse, première écriture hors du périmètre habituel). Jamais d'écriture
    directe en base. Une extension qui produit une **sortie d'IA** destinée à l'état officiel passe, pour cette
    sortie, par des **propositions validées** (D-08) ; cette règle n'est pas étendue aux autres opérations
    (résolution technique de cohérence du 2026-09-28, section 3.1) ;
  - fichiers : un fichier ou un dossier choisi par l'utilisateur dans un dialogue, jamais un chemin libre ;
  - réseau : liste d'hôtes déclarés, affichée à l'utilisateur ;
  - interface : panneau, action de menu, encart de tableau de bord ;
  - planification : exécution périodique déclarée.
- **Traçabilité** : chaque appel au courtier est inscrit au journal (extension, permission, cible) ; un tableau
  « Activité des extensions » les présente, **sur le poste qui a exécuté** : exécutions et journal des appels sont
  propres au poste (R-48, `extensions.0007_station_runs`, moment C MC88).
- **Désactivation immédiate** : couper une extension arrête son processus et retire ses capacités ; aucune donnée
  n'est retirée.
- **Signature** : voir section 3.2.

### 3.1 Portée de D-08 (résolution technique de cohérence, 2026-09-28)

La version du 2026-09-27 limitait toute écriture d'une extension à des propositions validées. C'était une
généralisation de D-08 (« toute proposition **IA** qui modifie l'état officiel exige validation humaine ») et
d'ADR-0005 (mécanisme de propositions **disponible**, pas obligatoire pour toute écriture) : elle aurait limité des
automatismes explicitement configurés. Régime retenu : sorties d'IA → propositions validées ; autres écritures →
permission et politique explicites, via le noyau, tracées, réversibles quand c'est possible, opérations sensibles
confirmées. Aucune interdiction métier n'est ajoutée ; une politique peut aussi choisir de tout faire passer par des
propositions.

### 3.2 Octroi des permissions et signature (R-29, décision déléguée, en vigueur)

- **Espace partagé** : l'administrateur de l'espace autorise l'**installation** et fixe un **plafond** de
  permissions ; chaque utilisateur autorise les accès **sur son poste**, dans ce plafond.
- **Espace personnel** : son propriétaire décide.
- Permissions **fines, révocables, auditées** ; **aucune élévation silencieuse** lors d'une mise à jour : une
  permission nouvelle ou élargie redemande l'accord (plafond puis poste) ; tant qu'elle n'est pas accordée, la
  nouvelle version s'exécute avec les permissions déjà accordées, ou n'est pas activée si elle ne peut pas fonctionner
  sans.
- **Signature** vérifiée et **affichée** (éditeur, empreinte) ; une **politique d'équipe** peut l'exiger ou définir une
  **liste d'éditeurs approuvés**.
- Extension **personnelle ou non signée** possible sur **consentement explicite**, marquée « non vérifiée », toujours
  isolée ; **signature invalide ou paquet altéré : refus**.
- Aucun catalogue central ni certificat commercial obligatoire pour les extensions personnelles.
- La signature atteste l'**identité et l'intégrité** ; elle ne remplace ni l'isolation ni les autorisations, qui restent
  vérifiées indépendamment (référence transmise : documentation Microsoft sur Authenticode, voir
  `REP-20260928-0615-R-29.md`).
- Avant l'existence des comptes (Collaboration C2) : l'administrateur est le propriétaire de l'espace sur le poste.

## 4. Plan de vérification de sécurité

| Vérification | Méthode | Critère |
|---|---|---|
| Aucune API ambiante | Extensions de test qui tentent : lecture d'un fichier, ouverture d'une connexion réseau, lecture de la base, `require` d'un module Node, accès à l'interface | Chaque tentative échoue ; aucune donnée ne sort ; tentative tracée |
| Droits du processus hôte | Depuis le processus qui héberge l'interpréteur (simulation d'une évasion par du code natif ou un module de test) : ouvrir un fichier de l'utilisateur, lire le dossier des réglages et le coffre des secrets, ouvrir une connexion réseau directe, lancer un sous-processus | Refus par l'isolation du système (pas par l'interpréteur ni par les permissions Node) ; vérifié sous Windows, puis sur chaque plateforme activée |
| Révocation | Retirer une permission ou désactiver l'extension pendant qu'elle s'exécute, puis rejouer des appels déjà émis et des jetons de capacité reçus avant | Processus arrêté ou appels refusés ; aucun accès résiduel ; refus tracé |
| Plateforme sans isolation vérifiée | Lancer une extension à code sur une plateforme dont l'isolation n'est pas vérifiée (ou mécanisme indisponible) | Échec explicite, aucune exécution, aucun repli en processus ordinaire |
| Permissions non accordées | Appels au courtier sans la permission, avec une permission retirée, avec une portée voisine (autre projet, autre hôte) | Refus explicite, rien d'exécuté |
| Écriture | Écriture directe en base ; écriture hors des types, champs ou opérations accordés ; écriture sans le droit du compte ; opération sensible sans confirmation | Impossible ou refusée ; une écriture accordée passe par le noyau, est tracée et annulable quand c'est possible |
| Sortie d'IA | Extension qui produit une valeur d'IA destinée à l'état officiel | Proposition créée, à valider (D-08) |
| Mise à jour | Nouvelle version qui demande une permission de plus | Aucune élévation silencieuse : accord redemandé |
| Signature | Paquet altéré, signature invalide, éditeur hors liste approuvée, extension non signée | Refus pour les deux premiers ; refus selon la politique pour le troisième ; consentement explicite et marque « non vérifiée » pour le dernier |
| Épuisement | Boucle infinie, allocation massive, messages en rafale | Processus arrêté aux limites, application utilisable |
| Désactivation | Couper pendant une opération | Processus arrêté, aucune écriture partielle |
| Évasion | Revue du code du courtier et du bac à sable ; essais d'évasion connus pour la technique retenue | Revue indépendante documentée, constats traités |
| Chaîne d'approvisionnement | Contrôle des dépendances et licences de l'extension, empreintes | Refus d'une archive altérée (déjà fait pour les extensions déclaratives) |
| Réseau | Hôte non déclaré, redirection vers un hôte non déclaré | Refus |
| Fichiers | Chemin hors du fichier choisi, lien symbolique, chemin réservé | Refus (règles communes de chemin) |

Revue indépendante obligatoire avant toute diffusion d'une version qui exécute du code d'extension ; recette sous
Windows.

## 5. Plan de livraison proposé (sans date)

| Lot | Contenu | Précondition |
|---|---|---|
| X1 | ADR de l'isolation (interpréteur sans API hôte ; isolation par le système d'exploitation, par plateforme, avec ses limites ; aucun repli) et du courtier ; catalogue de permissions ; format de manifeste étendu (additif) ; signature et politique d'équipe | Ce document |
| X2 | Processus isolé et courtier, lecture de données seulement, journal des appels | X1 |
| X3 | Écritures par le noyau (permission et politique), propositions pour les sorties d'IA, fichiers choisis, réseau déclaré, interface ; octroi selon la section 3.2 | X2 (R-29 décidée) |
| X4 | Plan de vérification de sécurité exécuté, revue indépendante | X3 |

**État au 2026-09-28** : X1 et X2 intégrés (`ecedcf3`) ; X3, partie 1 (écritures en propositions de création, fichiers
choisis, hôtes réseau, plafond des accords) intégrée (`27098fa`, mission 2 du chantier N) ; X3, partie 2 et X4 à venir.

**État au 2026-09-30** : X3, partie 2 intégrée (mission 3 de N ; section 2) ; **X4 non fait** : revue indépendante faite (`docs/chantiers/controle/revues/2026-09-30-revue-independante-X4.md`, satisfait sous réserves sous Linux), essai d'évasion par code natif (X4-1) à faire par N. L'installateur
de recette 0.7.0 contient ce code ; l'exécution d'une extension à code y échoue explicitement sous Windows (plateforme
non activée) ; les extensions déclaratives restent utilisables.

## 6. API offerte au code d'une extension (état au 2026-09-30, LN3-6)

Résumé tenu par la coordination. Font foi : les ADR-N3 et N6 à N9 de `docs/chantiers/N-extensions-code.md` et le code
(`src/core/extensions/permissions.ts`, `manifest.ts`, `sensitive.ts`, `panel.ts` ; `src/backend/modules/extensions/broker.ts` ;
`src/core/contracts/api/extensions.ts`).

**Manifeste** (`project-os/extension` v1 ; champs ajoutés facultatifs, une extension déclarative reste valide) :
`execution: { entry: "code/main.js", sha256, api: 1 }` ; `permissions` ; `network` (hôtes joints, exigé avec
`network.hosts`, refusé sans elle) ; **`relaysAiOutput: true`** (l'éditeur déclare que l'extension relaie la sortie
d'un assistant ; booléen, toute autre valeur rend le manifeste mal formé). Signature `extension.sig` (ADR-N4).

**Permissions et capacités du courtier** (chaque appel vérifié, tracé ; aucune portée par défaut) :

| Permission | Libellé | Portée | Capacités ouvertes |
|---|---|---|---|
| `data.read` | Lire des données | espace, projet, type d'objet, objet | `projects.get`, `items.list`, `items.get` (rendent `rev`, révision lue) |
| `data.write` | Proposer des écritures | idem ; une portée « objet » ne couvre que la modification ou le changement d'état de cet objet | `proposals.create` |
| `data.apply` | Appliquer sans confirmation | idem | aucune : application par politique après `proposals.create` |
| `files.choose` | Lire un fichier choisi | espace | `files.choose` (refusé dans une exécution planifiée) |
| `network.hosts` | Réseau : hôtes déclarés | espace, hôtes accordés | `network.fetch` |
| `ui.panel` | Panneaux | espace ou projet | `ui.render` (seulement dans une exécution lancée depuis le panneau) |
| `schedule` | Planification | espace, intervalle choisi de 15 min à 7 jours | aucune : exécution planifiée |

**`proposals.create`** : `kind` `create` (défaut) | `update` { `itemId`, **`baseRev`**, `title?`, `fields?` } |
`transition` { `itemId`, **`baseRev`**, `to` } ; `excerpt` facultatif ; tout autre champ : `malformed`.
- **`baseRev`** = révision **remise à l'extension pendant cette exécution** (`items.get`, `items.list`, donc sous
  `data.read`) ; sinon réponse unique `unavailable`, sans appel au noyau ni proposition créée (LN3-1). Une révision lue
  dans une exécution précédente n'est pas servie.
- Objet absent, supprimé ou hors accord : réponse unique `unavailable` (aucun oracle ; texte exact au seul journal).
- Réponse : `{ id, kind, status, itemId?, pendingReason? }`. Source lisible de la proposition écrite par le courtier
  (`sourceKind: 'extension'`, jamais par le code) ; création dans une opération de service de l'exécution.
- **`pendingReason`** : code d'une liste fermée, sans texte (`EXTENSION_PENDING_REASONS`) : `confirmation_required`
  (accord « Proposer des écritures » absent, extension qui relaie une IA, opération sensible), `not_read` (défense en
  profondeur, inatteignable depuis LN3-1), `refused` (application refusée par le noyau ou le contrôle d'accès, dont une
  transition vers un état terminé ou qui exige un commentaire). Absent quand aucun accord `data.apply` ne couvre l'objet
  (proposition simplement en attente). Dans tous les cas, la proposition attend une personne.
- **Écritures directes refusées** avec un message clair (`REFUSED_WRITE_CAPABILITIES` : `items.*`, `projects.*`,
  `links.*`, `proposals.accept`, `proposals.reject`, `phases.decide`) ; jamais de suppression.

**Application par politique (`data.apply`)** : seulement si l'accord `data.apply` en vigueur et dans le plafond couvre
l'objet, si `data.write` le couvre aussi, hors des catégories confirmées (`sensitive.ts`, liste commune P3-5) et avec une
révision de base servie ; tout refus laisse la proposition en attente. **Extension qui déclare `relaysAiOutput`** :
`data.apply` jamais accordé ni appliqué ; accords `data.apply` retirés (motif tracé) à l'installation d'une version qui le
déclare (LN3-2). `data.apply` avec `network.hosts` : permis (R-36), avertissement à l'inspection et à l'accord.

**Exécution** (`ExtensionRunRecord`) : `trigger` `manual` | `schedule` | `panel` ; issue `completed`, `failed`, `stopped`,
`limit`, `isolation_unavailable` ; **`appliedWrites`** (R-36) : nombre, objets touchés, origines réseau accordées pendant
l'exécution, `null` si rien n'a été appliqué sans confirmation. Exécution planifiée seulement sous le compte qui a
accordé, quand il est le compte actif du poste (sinon report tracé).

**Méthodes de l'application** (`extensions.*`, contrôlées par K) : `inspect`, `install`, `list`, `get`, `disable`,
`enable`, `uninstall`, `origins`, `create`, `grant`, `revoke`, `run`, `stop`, `activity`, `policy`, `setPolicy`,
`isolation`, `panels`, `panelAction`.

**Non réalisé** : actions de menu et encarts de tableau de bord (ADR à part s'ils sont voulus, ADRN8-11) ; accord
propre au poste en mode équipe (EC-46 : les accords sont stockés dans l'espace) ; X4.

**Limites connues** (détail dans les ADR de N) : une proposition de création sans `data.read` distingue encore un
projet actif d'un projet clos (LN4-4) ; une extension qui relit puis écrit décide seule de l'écrasement d'une valeur
changée avant sa relecture (ADR-N9) ; la déclaration `relaysAiOutput` est celle de l'éditeur ; un réessai crée une
seconde proposition, le noyau ne dédoublonne pas, et si l'écriture au journal échoue après une proposition créée, le
code reçoit un refus alors que l'effet a eu lieu (LN3-5, gardés en mémoire par la coordination, chemin non testé [H]).
