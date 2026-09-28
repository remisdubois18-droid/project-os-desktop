# Extensions qui exécutent du code — architecture et plan de vérification de sécurité (R-17)

Tenu par la coordination. Créé le 2026-09-27, mis à jour le 2026-09-28. Sources :
`docs/coordination/reponses/REP-20260927-2206-R-17.md`, `REP-20260928-0615-R-29.md` (décision déléguée).
**Rien de ce document n'est implémenté.** La conception est une recommandation de la coordination ; les choix
techniques restent réversibles tant qu'ils ne sont pas consignés en ADR.

## 1. Besoin confirmé par le propriétaire

- L'application cible **autorise des extensions qui exécutent du code**, à condition **d'isoler l'exécution** et de
  **demander explicitement les permissions** nécessaires.
- **Aucune extension n'obtient silencieusement accès aux fichiers, au réseau ou aux données.**
- Préparer l'architecture et un **plan de vérification de sécurité**.
- **Octroi et signature (R-29, décision déléguée à la coordination le 2026-09-28, en vigueur, révisable par le
  propriétaire)** : voir section 3.2.

## 2. État actuel du code (vérifié le 2026-09-27 ; mis à jour le 2026-09-28 à l'intégration de N, `ecedcf3`)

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
  « Activité des extensions » les présente.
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
