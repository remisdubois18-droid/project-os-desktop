# Chantier K — Collaboration : comptes, rôles et permissions (lots C1, C2)

- **Branche** : `claude/chantier-k-collaboration` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-36 (« Administrateur : gérer comptes, rôles et droits. Un utilisateur n'accède qu'aux opérations
  autorisées ; le mode local individuel n'exige pas un annuaire ») ; préparation d'UC-42 (décisions techniques de la
  synchronisation, **sans** réplication dans cette mission) ; UC-42 (réplication C3, conflits C4, fichiers C5, changement de
  point C7 (d)(e), missions 3 et vague 7) ; **mission 4 (R-48)** : UC-42 (réplication partielle), UC-29 à UC-33 (réunions
  partagées, module des réunions, CH-49), UC-21 (dépendances vers un projet non lu, L5). **UC-37 : contribution seulement, non responsable** (LIV-20260930-1845-K) : K
  écrit dans le journal du noyau (COORD) les événements des comptes et des droits (`access.*`, refus tracés) ; l'écran
  du journal est à A ; aucune fonction d'UC-37 n'est au nom de K au registre.
- **Décisions du propriétaire** (lire les rapports) : R-01 (application finie avec droits d'équipe), R-03
  (`REP-20260927-2150-R-03`, `-2200-R-03`, `-2203-R-03` : comptes et rôles, même espace depuis plusieurs ordinateurs,
  hébergement local ou cloud au choix, aucun obligatoire, hors ligne conservé), **R-21**
  (`REP-20260928-0615-R-21` : « prévoir toutes les possibilités »), R-29 (octroi des permissions d'extension,
  s'appuie sur ces rôles plus tard). Résolutions techniques RC-01 et **RC-03** (catalogue déduit, précisions tenues
  par K seul, règle par défaut ; `docs/coordination/REGISTRE_DECISIONS.md`).
- **Conception de référence** : `docs/conception/COLLABORATION.md` (§3 à §8) ; aide-mémoire OWASP sur l'autorisation
  (https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).
- **Dépend de** (lecture seule) : API interne et dispatcher (`src/backend/api/dispatcher.ts`), crochet de contrôle
  d'accès **`guardApi`** pré-câblé le 2026-09-28 (`src/backend/modules/types.ts`, test
  `tests/integration/api-guard.test.ts`), contrat de toutes les méthodes (`API_PARAM_SCHEMAS`,
  `src/core/contracts/api/index.ts`), session et auteur des écritures (`WorkspaceSession.actor`, profil local
  `profile.*`), historique en ajout seul (`history.*`, table `events`), coffre des secrets du poste
  (vue du module reçue dans son contexte, `ctx.secrets`, clés `access/…`, `src/backend/app/secrets.ts`) si un secret local est nécessaire.
- **Responsable** au registre : lignes `UC36.comptes-droits` et `UC42.synchronisation` (décisions techniques
  seulement dans cette mission).

## Principes (confirmés par le propriétaire, R-21)

- Rôles et permissions **personnalisables**, **aucune liste fermée de rôles imposée**.
- **Catalogue de toutes les capacités** ; portées **espace, projet, objet** ; **règles explicites**.
- **Préréglages modifiables** (administrateur, responsable de projet, contributeur, valideur, observateur),
  proposés **seulement comme aide** (copiés, puis modifiables ou supprimables).
- **Nouveau module = permissions ajoutables au catalogue**, sans modifier le cœur.
- **Refus par défaut** d'un accès non accordé ; contrôle effectif côté autorité **et** localement ; **audit** ;
  **aperçu des permissions effectives**. Ce besoin ne veut pas dire accorder tous les droits à chacun.
- **Mode individuel inchangé** : un espace sans équipe n'a ni compte ni annuaire ; son propriétaire a toutes les
  capacités. **Aucun test existant ne doit changer de comportement** tant qu'un espace n'est pas passé en équipe.
- Aucune dépendance obligatoire à un serveur, un cloud ou un abonnement ; aucune règle métier d'organisation.

## Choix techniques de départ (coordination, réversibles ; à confirmer ou corriger par ADR proposée)

- **Capacité** = une méthode d'API (`items.create`, `phases.decide`, `documents.validate`…). Le catalogue se
  **déduit automatiquement** de toutes les méthodes de `API_PARAM_SCHEMAS` : une méthode ajoutée par un autre chantier
  y apparaît sans rien modifier (RC-03). K précise dans ses propres fichiers (`src/core/access/**`, seul
  emplacement) : libellé, nature (lecture, écriture, administration), **résolution de la portée** à partir des
  paramètres (projet, objet, type d'objet), et la courte liste justifiée des méthodes **toujours permises** (ex.
  `app.info`, informations de l'espace ouvert). **Règle par défaut** d'une méthode sans précision : portée
  « espace », traitée comme une **écriture**, accordée seulement par une permission explicite — jamais permise par
  défaut en mode équipe. Les autres chantiers (L, M, N) ne déclarent rien : une portée plus fine pour leurs méthodes
  vous parvient par la coordination.
- **Portées** : la portée « objet » s'appuie sur les identifiants stables du noyau (UUID v7 des objets, projets et
  espaces) ; la portée « type d'objet » sur la clé du type dans la méthode du projet.
- **Publication des comptes rendus** (ligne `UC36.comptes-droits`, permission `minutes.publish` proposée par le
  chantier C, `docs/chantiers/C-reunions.md`, question C-6) : c'est la capacité `meetings.publishMinutes` du catalogue
  déduit, déjà soumise au contrôle du dispatcher. Le point de contrôle unique `assertCanPublish` du module Réunions
  (`src/backend/modules/meetings/service.ts`) n'est pas réécrit ; s'il doit consulter votre décision, c'est une
  demande au coordinateur (consigne de la mission 1 ; pendant la mission 4, le module des réunions est à K, CH-49). Aucune règle d'attribution par défaut (qui publie relève de l'organisation).
- **Identité des ressources** (ligne `UC36.comptes-droits` ; questions E-5 et F-4) : une ressource de la charge est
  aujourd'hui la valeur libre d'un champ `person` (capacités par projet et partagées). Le rattachement d'une
  ressource à un compte est à **proposer en ADR** ; les modules Finance et Portefeuille (fichiers de la coordination)
  ne sont pas modifiés dans cette mission.
- **Permission** = capacité (ou groupe de capacités) × portée (espace ; projet ; type d'objet ; objet) × règle
  facultative (condition sur l'objet, avec le langage de conditions des méthodes, `src/core/domain/conditions.ts`).
- **Rôle** = ensemble nommé de permissions ; **attribution** = compte × rôle × portée ; **permissions effectives** =
  union des attributions ; l'aperçu dit **pourquoi** (quelle attribution) une capacité est accordée ou refusée.
- **Point d'application** : le crochet `guardApi` du module `access` (appelé pour tout appel d'API, après la
  validation des paramètres ; une erreur `FORBIDDEN` dit quelle permission manque ; toute autre erreur d'un contrôle
  est une panne, rendue `INTERNAL`, et refuse l'appel). **Appels imbriqués** : un module qui appelle l'API
  (`ctx.app.call`, par exemple les 16 appels du module Extensions) passe par les mêmes contrôles, sans marque
  « interne » ; un module qui agit pour le compte courant n'a pas plus de droits que lui (test
  `tests/integration/api-guard.test.ts`). Si une lecture interne légitime doit échapper au contrôle, le **proposer**
  à la coordination, jamais la contourner. Les écritures qui ne passent pas par le dispatcher (application d'un
  connecteur, d'une extension, d'un import par les services du noyau) relèvent d'un second point de contrôle dans les
  services : le **proposer** à la coordination (moment B), ne pas modifier les services.
- **Courtier des extensions à code (chantier N)** : ses lectures passent par le dispatcher, donc par votre contrôle ;
  l'accord des permissions d'une extension reste à N. Publiez un **modèle de portée unique** (espace, projet, type,
  objet) dans `src/core/access/**` : N le reprendra pour l'octroi par rôles (lot X3) au lieu d'en concevoir un
  second.
- **Passage en espace d'équipe** : action explicite du propriétaire ; il devient le premier compte administrateur ;
  le refus par défaut s'applique alors. Retour au mode individuel : à concevoir (sans perte de l'historique).
- **Compte courant sur un poste** avant le point de synchronisation (C3) : choix du compte et, si retenu,
  authentification locale ; **limite à écrire en clair** : sur un seul poste, quiconque a accès aux fichiers de
  l'espace peut contourner un contrôle local ; l'autorité réelle viendra du point de synchronisation (C3). Ne jamais
  présenter le contrôle local comme une protection contre l'accès direct aux fichiers.

## Mission 1 (lots C1 puis C2)

1. **Décisions techniques proposées** (section « ADR proposées » de cette fiche ; la coordination les consigne) :
   comptes et identité (compte ↔ auteur de l'historique, passage en équipe) ; modèle et algorithme de décision des
   permissions ; protocole de synchronisation (journal d'opérations et horodatage logique hybride, ou bibliothèque de
   réplication éprouvée — licences évaluées avant adoption), **conception seulement** ; numérotation des références
   créées hors ligne ; chiffrement éventuel de la copie locale.
2. **C1 — contrats et catalogue** : contrat `access.*` (comptes, rôles, préréglages, attributions, catalogue,
   permissions effectives), logique pure dans `src/core/access/**` (catalogue déduit, résolution des portées,
   décision, préréglages), migrations `access.NNNN_nom`, audit (événements d'historique lisibles pour chaque
   changement de compte, de rôle, de permission, d'attribution, et pour les refus).
3. **C2 — droits appliqués** : `guardApi` du module `access` ; écrans de l'espace « Membres et rôles » (comptes,
   rôles personnalisables, préréglages, attributions, **aperçu des permissions effectives**), passage en espace
   d'équipe, choix du compte courant ; message clair à chaque refus.

Hors mission : point de synchronisation et réplication (C3 à C5), hébergements (C6, C7), masquage des boutons dans les
écrans des autres modules (lot « droits dans les modules », plus tard : un refus s'affiche déjà par le bandeau
d'erreur commun), octroi des permissions d'extension (chantier N, lot X3).

## Mission 2 (UC-42, UC-36) — conception achevée de la synchronisation, précisions des capacités, premiers éléments du point

Moment A du 2026-09-28 : `docs/chantiers/controle/revue-2026-09-28-moment-A-missions2-KLMN.md` (décisions D2-1 à
D2-10 de la coordination, choix techniques réversibles ; revues publiées dans `docs/chantiers/controle/revues/`).
Préalables : relance 3 intégrée ; M intégré (`e716b89`) ; le point 2 après l'intégration de N. Contrat, module et
module d'interface `sync` pré-câblés vides et inscrits.

1. **ADR-K3 complétée** (ADR-0012 à faire accepter) : mécanisme de capture et d'application des opérations (crochet de
   session, rejeu d'appels d'API ou jeux de modifications SQLite, à mesurer dans Electron 44 ; une opération reçue
   s'applique par le dispatcher ou les services du noyau, EC-44), périmètre de C3 (entités du noyau d'abord), références
   créées hors ligne (ADR-K4 : collisions `UNIQUE (project_id, ref)` et `code UNIQUE`), **proposition pour EC-46**
   (identité du poste, données propres au poste), sécurité du point (HTTPS hors du poste, identifiants jamais dans
   l'espace ni les sauvegardes, premier administrateur, limites, protocole seul exposé, jamais l'API générique ni
   `shell.*`), promotion après C5 en réutilisant l'archive de sauvegarde, états repris de `TECH.etats-integration`
   (`src/core/providers/status.ts`). Le contrat de capture est ensuite pré-câblé par la coordination (responsable unique
   de `session.ts` et `types.ts`).
2. **Précisions des capacités** (`src/core/access/**`, RC-03), après l'intégration de N : méthodes de M (demande M-2 :
   `providers.preview`, `providers.run`, `providers.runs` et `connectors.*` à la portée « projet » ; réglages →
   administration) et de N (`extensions.isolation` toujours permise ; `policy`, `activity` en lecture ; `grant`,
   `revoke`, `setPolicy` en administration ; `run`, `stop` en écriture) ; `recordings.setRetention` et
   `recordings.applyRetention` en administration, portée espace, dès que M a poussé son contrat (D2-10) ; tests.
3. **Logique pure** (`src/core/sync/**`) : horodatage logique hybride et ordre des opérations ; l'identifiant du nœud est
   un **paramètre** ; aucun identifiant de poste créé ni stocké (D2-5).
4. **Squelette du point** (`src/backend/sync-server/**`) : serveur local de test, processus séparé construit et lancé
   dans un test comme `tests/integration/backup-interruptions.test.ts` (sans modifier `build.mjs` ni `package.json`,
   D2-4) ; authentification refusée sans jeton ; HTTPS exigé hors de la boucle locale par `checkEndpoint` ; limites de
   taille et d'essais ; aucune donnée métier répliquée ; client côté poste par `boundedFetch` ; jeton dans
   `ctx.secrets` (clé `sync/<nom>`), lié à son adresse par `bindSecret` (D2-1, fonctions de M en lecture seule).
5. **Écran de configuration minimal** (R-22) dans `src/renderer/features/sync/**` : adresse du point (rangée dans les
   tables du module `sync` de l'espace), profil d'hébergement décrit par ses faits (`COLLABORATION.md` §3.1), état
   « conçu » ; rien n'est activé pour un espace individuel. Terme : « point de synchronisation de l'équipe ».

- **Hors mission** : capture et réplication réelles, créations concurrentes, promotion, C4 (mission 3), C5 à C7.
- **Critères** : espace individuel et non synchronisé strictement inchangé (suite existante sans modification) ; jeton
  absent de l'espace, de la sauvegarde, de l'export et de l'historique ; aucun identifiant de poste ; `npm run verify` ;
  `npm run licenses` si une dépendance est envisagée (revue de licence avant adoption).

## Mission 3 (UC-42 réplication C3, UC-36 suites) — lancée partiellement le 2026-09-29 (LIV-20260929-0850-K)

Moment A du 2026-09-29 : `docs/chantiers/controle/revue-2026-09-29-moment-A-missions3.md` (version 2, §3 ; choix réversibles D3-1 à D3-10 ; revue indépendante
`docs/chantiers/controle/revues/2026-09-29-moment-A-missions3.md`). Mission 2 close le 2026-09-29 (décision du
propriétaire R-32, périmètre de la mission seulement : ni validation finale du chantier, ni validation des cas
d'usage, ni diffusion). **Rien n'est à faire avant la livraison du lancement** (accord du propriétaire, vérification de
levée, pré-câblages nommés pour les parties qui en dépendent). **Lancement partiel du 2026-09-29** (LIV-20260929-0850-K, R-33, D3-9
révisé, périmètre inchangé) : point 5 (suites de la mission 2), point 6 (précisions d'accès, à mesure des demandes
transmises) et ADR préparatoire (dont les demandes précises de K pour P3-1 et P3-2) démarrent ; **points 1 à 4 après
les pré-câblages P3-1 et P3-2 et leur revue indépendante**. Contenu, préalables, critères et hors mission : document
du moment A ; résumé et limites conservées (R-32) ci-dessous.

- **Contenu** : capture et journal d'opérations local sur le contrat pré-câblé (P3-1) ; inscription d'un poste
  (identifiant de nœud attribué par le point, gardé dans le coffre du poste, D3-1) ; jeton par compte et révocation ;
  réplication des entités du noyau, rejouées par le dispatcher sous le compte auteur (ADR d'abord : état initial de
  l'espace d'équipe, backend dans le point) ; décision d'accès des écritures des services (EC-44, P3-2) ; précisions
  d'accès des méthodes neuves des autres chantiers.
- **Limites et suites conservées** : aucune donnée encore synchronisée entre postes (EC-34) ; C4 (conflits, créations
  concurrentes, références hors ligne, ADR-0013), C5 (fichiers), C6 et C7 (hébergements, promotion), chiffrement de la
  copie locale (ADR-0014), entrée de lancement empaquetée du point : hors mission ; M2R2-K-6 (affichage à l'écran) ;
  R2-K-3 (formes de chemin Windows à tester ; casse non repliée sous macOS : limite écrite, non essayé) ; M2R4-M-6
  (jeton du premier compte d'équipe au retour au mode individuel, attribué à K) ; M2R7-K-1 (`[0]` sous TLS) ;
  M2R7-K-2 (ligne M2R2-K-4 à sortir des points ouverts) ; contrôle d'accès local sans protection contre qui détient le
  fichier de l'espace (ADR-K1) ; pas de TLS mutuel ; limiteur partagé derrière une même adresse ; Windows, macOS,
  écoute IPv6 réelle et résolveur réel non vérifiés.

## Mission 4 (UC-42, UC-29 à UC-33 ; R-48) — construction de la réplication partielle et des réunions partagées — moment A du 2026-10-06

- **Sources** : décisions du propriétaire R-48 (`docs/coordination/reponses/REP-20261004-2330-R-48.md`,
  `REP-20261005-0900-R-48-choix.md`, **Q-21 option (b)** : `REP-20261006-1347-R-48-Q21.md`) et Q-23
  (`REP-20261006-1347-R-52-Q23.md`) ; étude ADR-K11 v4 (§A à §H) modifiée par la v5 (journal, 2026-10-05T10:43Z) ;
  réponses de la coordination aux demandes C-1 à C-7 : `docs/coordination/reponses/REP-20261006-1400-K-R48.md` ;
  frontière avec U : fiche `docs/chantiers/U-ergonomie.md` § « Frontière avec K ».
- **UC** : UC-42 (réplication partielle par projet), UC-29 à UC-33 (réunions partagées avec lecteurs et invités),
  UC-36 (droits des copies), UC-21 (dépendances vers un projet non lu, L5).
- **Rien n'est construit avant la livraison de lancement** (après la relecture indépendante de ce moment A).

### Lots et ordre

| Lot | Contenu (ADR-K11 v4 §G, v5) | Fichiers | Avant |
|---|---|---|---|
| **L0 Contrats** | portées déclarées par table répliquée : espace, projet, lien à deux extrémités **et compte** (MC68-K-4, préférences de U) ; relevé des tables sans portée (le refus vient avec L2, MC86-K-5) ; ports « document de réunion pour invité » et « invités d'un objet » ; extension C-6 de l'historique propre au poste ; `CONTRACTS.md` §9 réécrit (C-4) ; protocole 2 ; contrat `meetings.*` (participant relié à un compte, « réunions où je suis invité », lecture d'une copie de réunion) ; conséquences d'accès « projet entier / partie / invité » ; **étude U-16 (a)** (garde par compte attendu) ; **pour U** : accord écrit sur l'ADR-U1 §4.1 à §5 (MC71-UC-4) et précisions d'accès `ui.*` au catalogue (MC71-UC-15, MC73-UA-5), avec la portée « compte » ; **portée de toutes les tables répliquées** (MA48-1, ci-dessous) | fichiers de K ; **autorisation ponctuelle** pendant L0 : `src/backend/modules/types.ts` (ajouts, et le seul commentaire de règle de `stationEventKinds` (C-6) ; types et signatures existants inchangés) et `docs/CONTRACTS.md` §9 ; déclarations de portée dans `src/backend/modules/core/index.ts`, `recordings/index.ts` (M) : par demande à leur responsable, texte fourni par K | — |
| **L1 Point** | v4 §G ; réserve MC65-K-3 ; l'essai « rien hors portée à l'état initial » porte sur les tables qui ont une portée déclarée (les autres : comportement actuel, ci-dessous) | fichiers de K | L0 |
| **L2 Poste** | v4 §G ; réserves MC65-K-1, K-2, K-7 ; refus des espaces du protocole 1 (C-5, accepté) ; refus d'une table sans portée activé, essai « rien hors portée » sur toutes les tables | fichiers de K ; `backup/audit.ts` (A) par demande si l'exception nominative ne suffit pas | L1 ; déclarations de portée des dix modules faites par leurs responsables |
| **L3 Droits** | v4 §G | fichiers de K | L0 |
| **Préalable C5** | présence au point avant l'envoi et le rejeu ; variantes `fileRef` du module des réunions (C-2) | fichiers de K | L0 |
| **L4 Réunions** | réplication déclarée (brouillon compris, Q-7) ; rejeu des écritures vérifié ; participant relié et invitation ; document pour invité selon **Q-21 (b)** (compte rendu et brouillon tels quels, intitulé neutre seulement dans la liste des points) ; liste des réunions où l'on est invité ; pièces jointes par C5 ; **fusion du brouillon par `node-diff3`** (Q-23) : par section, une section modifiée d'un seul côté prend cette modification ; modifiée des deux côtés, elle est fusionnée à trois points si les changements ne se chevauchent pas, sinon refus et rechargement (v4, choix R-42 n° 10) ; **note d'étude en tête de L4 avant le code** (MA48-9) : où se fait la fusion (poste qui enregistre, contre la révision de base) et comment le rejeu reste identique sur chaque poste (l'opération porte le texte fusionné, jamais une nouvelle fusion au rejeu), avec l'essai qui le prouve | module des réunions (C-1, ci-dessous) ; libellés des actions nouvelles de l'historique (`action-labels.ts`, `history-text.ts`, COORD) par demande à la coordination (garde `history-libelles`, MA48-8) | L2, L3, préalable C5 ; `node-diff3` dans `package.json` (pré-câblage Q-23 de la coordination) |
| **L5 Noyau** | extrémités de remplacement (Q-13) ; **C-7 option (A)** : lecture des copies partielles par `projects.get`, `items.get`, `items.list` | **moment B de L5** (fichiers de la coordination, de R et de F) | L2 |
| **L6 Hébergement** | v4 §G ; refus de lancement Q-17 présenté comme proposition | **moment B de L6** (fichiers de O) | L0 |
| **L7 Preuve** | deux postes, un lecteur, un invité, un compte partiel ; vérification à deux instances | **moment B de L7** (Q) | L4, L5, changements d'écran de U |

- **Portée de toutes les tables (MA48-1, MA48B-1)** : aujourd'hui seuls `core`, `access` et `recordings` déclarent
  une réplication. **Dix modules** ont des tables sans déclaration : documents (L), packs (G), connectors et providers
  (M), finance, portfolio, imports (leur responsable au registre), meetings (K), `ui` (U : `ui_preferences`,
  `ui_team_templates`) et `extensions` (N, six tables) ; `document_details` et `finance_capacities` sont reliées à
  `projects`. **Comportement actuel [V par la relecture]** : un module sans déclaration `replication` n'a aucune
  méthode captée (`backend-app.ts`, `dispatcher.ts`) ; ses tables ne partent que dans l'état initial
  (`sync/station.ts`) et ses écritures suivantes ne sont jamais remises aux autres postes. Ordre : (1) L0 ajoute un
  **champ de portée distinct de `replication`** : déclarer la portée d'une table **n'active pas** la capture des
  méthodes de son module (activer la capture d'un autre module est une décision distincte, hors R-48, demandée par son
  responsable) ; K écrit dans sa fiche la portée proposée de chaque table des dix modules (ou « propre au poste ») ;
  (2) la coordination la transmet à chaque responsable, qui l'ajoute dans son `index.ts` (texte fourni par K) ; (3)
  l'état réduit ne copie une table que selon sa portée déclarée ; le refus d'une table sans portée est activé avec L2
  (préalable : les déclarations des dix modules). D'ici là, une table sans déclaration garde le comportement actuel
  (copiée seulement dans l'état initial) : limite dite, R-48 n'est pas tenu pour ces tables tant que leur portée n'est
  pas déclarée.
- **Essais des autres chantiers qui appellent `meetings.*`** (MA48-10 : M, U, Q, coordination) : K les garde verts
  sans les modifier ; un changement attendu passe par une demande. `tests/unit/meetings.test.ts` (désormais à K)
  essaie aussi `config.ts` et `similarity.ts` (R) : R passe par K pour ce fichier.
- **Autorisation de L0** (MA48-2, MA48-11) : ajouts dans `src/backend/modules/types.ts` et correction du seul commentaire
  de règle de `stationEventKinds` (« et nulle part ailleurs », C-6) ; types et signatures existants inchangés ;
  `docs/CONTRACTS.md` §9 seulement (le journal du §8 reste écrit par la coordination). Elle prend fin à l'intégration
  de L0 : `types.ts` et `CONTRACTS.md` sortent alors de CH-49 et de la liste ci-dessous ; chaque moment C de L0 vérifie
  que la coordination n'y a pas touché.
- **État intermédiaire** (MA48-14) : entre l'intégration de L1/L2 et celle de L5, les liens entre projets hors portée
  manquent dans l'état réduit (extrémités de remplacement en L5) et une copie partielle n'est pas lisible par les
  écrans (C-7 en L5). Aucun espace réel en équipe aujourd'hui (R-46 E).
- **« Réunions où je suis invité »** (MA48-13) : concevoir la méthode en pensant à une éventuelle `meetings.listAcross`
  (réponse U-10 (c) à U, si la mesure à 30 projets dépasse une seconde) : cette demande de U vient désormais à K.
- **Écrans** : aucun fichier d'écran hors de ceux de K. Les changements d'écran de R-48 (v5 §2) sont faits par U
  (CH-48) après la livraison de la méthode et de la donnée par K.
- **Chiffrage de K** (hypothèse, v5 §3) avec Q-21 (b) et C-7 (A) : 38 à 65 cycles pour L0 à L7 ; +1 à 2 pour la
  fusion `node-diff3`. **Part lancée maintenant** (L0 à L4 et préalable C5) : 31 à 54 cycles (30 à 51 de la v4 §G,
  +0 à 1 pour la portée « compte », +1 à 2 pour `node-diff3`) ; L5 à L7 : 8 à 13. Limites (MA48-7) : double compte
  possible de `MeetingView.tsx` dans la base L4 (MC69-K-4) ; reprise du module des réunions (C-1) et déclarations de
  portée des autres modules non chiffrées : K les chiffre en cycles dans l'étude de L0. Toute estimation en heures ou
  en cycles (règle 14).
- **Critères** : chaque lot avec ses essais (v4 §G, colonne « Essais ») et des mutations ; `npm run verify` vert ;
  mode individuel inchangé ; un lot = un moment C ; contrôle des chevauchements après chaque poussée.
- **Hors mission** : changements d'écran (U) ; enregistrements et transcriptions pour les invités (Q-1 : non) ;
  écriture en direct à plusieurs (non demandée) ; Windows (recette de nuit).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/access.ts` (méthodes `access.*` ; pré-câblé vide)
- `src/core/access/**` (logique pure : catalogue, portées, décision, préréglages, aperçu)
- `src/backend/modules/access/**` (migrations `access.NNNN_nom`, service, `guardApi`)
- `src/renderer/features/access/**` (section « Membres et rôles », choix du compte)
- `tests/unit/access*.test.ts`, `tests/integration/access*.test.ts`, `tests/e2e/access*.spec.ts`
- Mission 2 (UC-42) : `src/core/contracts/api/sync.ts` (méthodes `sync.*` ; pré-câblé vide), `src/core/sync/**`,
  `src/backend/sync-server/**`, `src/backend/modules/sync/**` (pré-câblé vide), `src/renderer/features/sync/**`
  (pré-câblé vide, inscrit), `tests/unit/sync*.test.ts`, `tests/integration/sync*.test.ts`, `tests/e2e/sync*.spec.ts`
- `tests/unit-web/sync*.test.ts` (tests de composant des écrans de K ; attribué par la coordination le 2026-10-02,
  réponse à K-19, ligne `UC42.changement-point-c7` du registre)
- C5 (UC-42, ligne `UC42.fichiers-c5` du registre : « magasin de l'espace : fichiers nouveaux à inscrire dans la fiche de
  K ») : `src/backend/content-store/**` (magasin des contenus de l'espace et implémentation de `FilesPort`) ; tests
  `tests/integration/sync-magasin-espace.test.ts`
- Mission 4 (R-48, C-1, registre CH-49, pour la durée de la mission) : module des réunions `src/backend/modules/meetings/**`,
  `src/core/meetings/examples.ts`, `src/core/meetings/index.ts`, `src/core/meetings/minutes.ts`,
  `src/core/meetings/preparation.ts`, et les fichiers nouveaux `src/core/meetings/guest.ts` (document pour invité) et
  `src/core/meetings/merge.ts` (fusion du brouillon) (`config.ts` et `similarity.ts` restent à R, CH-40),
  `src/core/contracts/api/meetings.ts`, `tests/unit/meetings*.test.ts`, `tests/integration/meetings*.test.ts` ; **autorisation ponctuelle pendant L0** :
  `src/backend/modules/types.ts` (ajouts, et le seul commentaire de règle de `stationEventKinds` (C-6) ; types et signatures existants inchangés) et `docs/CONTRACTS.md` §9
- Mission MC118 (R-48 « défauts et limites », arbitrages `REP-20261009-2100-K-BALAYAGE-DUREE`,
  `REP-20261009-2100-K-TRANSPORT-FLUX`, `REP-20261009-2230-K-COPIES-PJ-HISTORIQUE`) : en plus des chemins déjà
  attribués (`src/backend/sync-server/**`, `src/backend/modules/sync/**`, `src/core/sync/**`, essais `sync*`
  ci-dessus, `docs/chantiers/K-collaboration.md`, `src/core/contracts/api/sync.ts`, `src/core/access/**`) —
  `src/core/providers/transport.ts` (ajout `bodyStream`/`sink`, arbitrage TRANSPORT-FLUX),
  `src/backend/modules/extensions/network.ts` (`pinnedFetch`/`httpsFetch` : transport https partagé dont
  dépend le transport des fichiers gérés — élargissement ponctuel autorisé par la coordination, rapporté par
  l'agent comme hors périmètre du REP mais nécessaire ; limité au chemin de flux, appelants existants
  inchangés), `tests/integration/point-balayage*.test.ts` (essais du balayage, hors du préfixe `sync*`),
  `docs/CONTRACTS.md` (registre des extensions de contrat du lot).
- `docs/chantiers/K-collaboration.md`

Tout autre fichier est en lecture seule, en particulier le dispatcher, `src/backend/modules/types.ts` (hors autorisation de L0), la session, le
profil local, `docs/conception/COLLABORATION.md` et les registres de modules : les besoins vont dans « Demandes au
coordinateur ».

## Résultats attendus

1. Un espace individuel se comporte exactement comme aujourd'hui (toute la suite de tests existante passe sans
   changement).
2. Un propriétaire passe son espace en équipe, crée des comptes, crée ou copie des rôles (préréglages), attribue des
   rôles par espace ou par projet ; un compte n'accède qu'aux opérations autorisées ; tout refus est expliqué et
   tracé ; l'aperçu des permissions effectives dit pourquoi.
3. Toute méthode d'API, y compris celles ajoutées par un autre chantier, figure au catalogue sans modification du
   cœur.
4. ADR proposées rédigées (comptes, permissions, synchronisation, références hors ligne).

## Critères de validation

- Unitaires : refus par défaut ; union des attributions ; portées espace, projet, type, objet ; règle explicite ;
  préréglages copiés puis modifiés ; catalogue couvrant **toutes** les méthodes de `API_PARAM_SCHEMAS` : chaque
  méthode reçoit une règle, précisée ou par défaut (RC-03) ; le test liste pour information les méthodes sous la
  règle par défaut et **n'échoue pas** quand un autre chantier ajoute une méthode.
- Secrets : **aucun secret ni empreinte d'authentification** (mot de passe, jeton) dans un export, une sauvegarde ou
  un historique lisible ; l'export et la sauvegarde copient aujourd'hui toutes les tables des modules
  (`src/backend/modules/backup/export.ts`) : si K stocke une empreinte dans l'espace, demander à la coordination un
  crochet d'exclusion (fichier de la coordination), ne pas modifier la sauvegarde.
- Audit lisible : les libellés des événements du module `access` dans le journal (`JournalPage.tsx`,
  `history-text.ts`, fichiers de la coordination) sont pré-inscrits par la coordination ; un libellé manquant est une
  demande.
- Intégration : mode individuel inchangé ; mode équipe : chaque préréglage accepte et refuse ce qu'il doit, sur les
  API réelles ; refus tracés ; persistance après réouverture ; migration additive.
- e2e `tests/e2e/access*.spec.ts` (Electron réel) : passage en équipe → rôle personnalisé → attribution → changement
  de compte → action refusée avec message → aperçu des permissions → relance : état conservé.
- `npm run verify` et `npm run licenses` verts.

## Demandes au coordinateur

Format du protocole `docs/coordination/README.md` (une entrée par question, ID stable `K-<n>`, statut exact
`en attente d'une réponse`, session, branche, commit, contexte, options, ce qui est bloqué, ce qui peut continuer).

### K-1 — Libellés lisibles des événements `access` dans le journal et l'historique du projet
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pouvez-vous ajouter les libellés des types d'élément du module access dans le journal (et, si retenu, un sujet lisible tiré de `data.summary`) ? »
- Contexte : Le module inscrit ses événements avec `entityKind` `access_account`, `access_role`, `access_assignment`, `access_denial` (refus) et `workspace` (passage en équipe), action `access.*` et un résumé français dans `data.summary`. Vérifié dans l'e2e : le journal affiche « access_denial · projects.create » et « access_account · <UUID> » ; le résumé n'apparaît qu'au « Détail ». Fichiers de la coordination : `src/renderer/features/history/JournalPage.tsx` (`KIND_LABELS`), `src/backend/modules/backup/audit.ts` (sujet), `src/renderer/features/projects/history-text.ts` (historique du projet : sujet « access_denial » + résumé).
- Options : (a) libellés proposés : `access_account` → « Compte », `access_role` → « Rôle », `access_assignment` → « Attribution », `access_denial` → « Refus d'accès » ; sujet = `data.summary` quand il existe pour ces types ; (b) libellés seuls.
- Bloqué : rien (lisibilité du journal seulement ; l'audit est complet)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-1
- Historique des réponses : REP-20260928-0900-K-1

### K-2 — Compte courant affiché dans le cadre de l'espace
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « En mode équipe, le cadre de l'espace peut-il afficher le compte courant (au lieu du profil du poste) et un rappel quand aucun compte n'est choisi, avec un lien vers « Membres et rôles » ? »
- Contexte : `WorkspaceLayout.tsx` affiche « Connecté localement : <profil du poste> » ; en mode équipe, l'auteur des écritures est le compte choisi (capture e2e `access-03-apercu`). Sans compte choisi, chaque écran affiche le refus « aucun compte n'est choisi sur ce poste… Choisissez votre compte dans « Membres et rôles » ». `FeatureModule` n'offre pas de point d'extension pour un bandeau d'espace. Connexe : `BackendApp.updateProfile` remet `session.actor` au profil ; le module `access` le resynchronise au prochain appel (aucune écriture entre-temps), sans modification demandée.
- Options : (a) le cadre appelle `access.status` (toujours permise) et affiche le compte ; (b) point d'extension `FeatureModule.workspaceBanner` rendu par le cadre, fourni par K ; (c) rien.
- Bloqué : rien (le choix du compte se fait dans la section)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-2
- Historique des réponses : REP-20260928-0900-K-2

### K-3 — Portée des identifiants secondaires (points d'ordre du jour, participants, pièces, versions et modèles de documents)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pour les méthodes qui reçoivent un identifiant secondaire, K peut-il lire la table du module qui le contient, ou un crochet de module qui rend le projet d'un identifiant est-il préférable ? »
- Contexte : La cible d'un appel se résout par les objets du noyau, puis par l'historique (`events.entity_id` → `project_id`). Les identifiants secondaires (`meetings.updateAgendaPoint`, `…Participant`, `…Attachment`, `meetings.acceptProposal` si l'identifiant n'est pas dans l'historique, `documents.*` par `versionId` ou `templateId`) restent souvent introuvables : la cible est alors l'espace et seule une permission sur tout l'espace les accorde (refus prudent, expliqué). Un compte limité à un projet ne peut donc pas modifier l'ordre du jour d'une réunion de son projet.
- Options : (a) crochet de module `resolveAccessTarget?(method, params, session): { projectId, objectId? } | null` dans `BackendModule` (types.ts, coordination), fourni par chaque module ; (b) K lit en lecture seule les tables des modules concernés (couplage au schéma d'un autre module, tests rejoués au moment C) ; (c) statu quo.
- Bloqué : la portée « projet » de ces méthodes (refus prudent en attendant)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-3
- Historique des réponses : REP-20260928-0900-K-3

### K-4 — Filtrage des résultats de listes selon les droits de lecture
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Faut-il filtrer les résultats des listes de l'espace (projets, historique sans projet, portefeuille, journal) selon les droits de lecture du compte, et par quel mécanisme ? »
- Contexte : Le crochet `guardApi` décide avant l'appel ; il ne voit pas le résultat. Les listes nécessaires à la navigation (`projects.list`, `methods.list`, `methods.get`, modèles de documents) sont accordées par une permission sur n'importe quelle portée ; leurs résultats ne sont pas filtrés (un compte limité à un projet voit les noms des autres projets, pas leur contenu). R-21 : « contrôle effectif » ; la fiche place le masquage dans les écrans au lot « droits dans les modules ».
- Options : (a) crochet de résultat `filterApiResult?(ctx) => (call, result) => result` dans `BackendModule`, appelé par le dispatcher après le gestionnaire (coordination), K filtre `projects.list` et les listes de l'espace ; (b) filtrage dans chaque service au lot « droits dans les modules » ; (c) limite écrite seulement.
- Bloqué : le filtrage des listes (limite écrite dans le compte rendu)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-4
- Historique des réponses : REP-20260928-0900-K-4

### K-5 — Second point de contrôle pour les écritures des services (connecteurs, imports, extensions)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pour le moment B : les écritures faites par les services du noyau au nom d'un connecteur, d'un import ou d'une extension doivent-elles repasser par la décision de K objet par objet ? »
- Contexte : `connectors.apply`, `imports.execute`, `imports.recordDocuments`, `extensions.install` sont contrôlées à l'entrée (capacité × portée du projet visé) ; leurs écritures internes passent par les services (ex. `ItemService`) sans contrôle par type ou par objet. Une permission `connectors.apply` sur un projet permet donc de créer, par le connecteur, des objets de types que le compte ne pourrait pas créer à la main. La fiche interdit de modifier les services.
- Options : (a) crochet de service `session.authorize(method, target)` appelé par les services d'écriture, fourni par K (fichiers de la coordination) ; (b) règle écrite : la permission de l'opération globale suffit (politique RC-01/RC-04) ; (c) plus tard.
- Bloqué : rien dans cette mission
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-5
- Historique des réponses : REP-20260928-0900-K-5

### K-6 — Migration `access.0001_initial` à figer à l'intégration
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:15Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « À l'intégration, pouvez-vous ajouter `access.0001_initial` à la liste `INTEGRATED` de `tests/unit/migrations-frozen.test.ts` (règle 11) ? »
- Contexte : Première migration du module (tables `access_settings`, `access_accounts`, `access_roles`, `access_assignments`, `access_local_choices`), additive ; aucun secret ni empreinte d'authentification (test d'intégration). Fichier de test de la coordination.
- Options : (a) figer à l'intégration ; (b) autre moment.
- Bloqué : rien
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-0900-K-6
- Historique des réponses : REP-20260928-0900-K-6

### K-7 — Modèle de portée des permissions d'extension de N (information, revue NOUVEAU-KLMN-5)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 8c4b9be — 2026-09-28T08:25Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Le modèle de portée des accords de permissions d'extension de N (`GrantScopeFacts`, `scopeAllows`, `scopeText` dans `src/core/extensions/permissions.ts`, branche N `8e0e3b2`) doit-il converger vers le modèle unique publié par K avant l'intégration, ou seulement au lot X3 ? »
- Contexte : le contrôle automatique (`check-overlaps --chantier K`, après `git fetch` des branches L, M, N) signale `SYMBOLE_DOUBLE scopeText` (K : `src/core/access/decision.ts` ; N : `src/core/extensions/permissions.ts`). N a une portée « espace ou projet × liste de types » pour l'accord d'une extension sur le poste (X2). Le modèle de K (`AccessScope` espace, projet, type, objet ; `intersectScope`, `scopeCovers`, `scopeText`) l'exprime entièrement (une permission de type par type, ou de projet). Aucun fichier de N n'est modifié par K.
- Options : (a) N réutilise `AccessScope` et `scopeCovers` de `src/core/access` dès X2 (adaptateur trivial) ; (b) convergence au lot X3 (octroi par rôles), dette inscrite ; (c) deux modèles acceptés (déconseillé : NOUVEAU-KLMN-5).
- Bloqué : rien chez K
- Peut continuer : tout
- Réponse en vigueur : REP-20260928-0900-K-7
- Historique des réponses : REP-20260928-0900-K-7

### K-8 — Libellés du journal pour le point de synchronisation
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 243a4b7 — 2026-09-28T11:47Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pouvez-vous ajouter les libellés du module `sync` dans le journal et l'historique (type d'élément `sync_point`, actions `sync.*`) ? »
- Contexte : Le module `sync` inscrit `sync.point_configured` et `sync.point_forgotten` (type `sync_point`, résumé dans `data.summary`, jamais le jeton). Fichiers de la coordination : `JournalPage.tsx` (`KIND_LABELS`, `MODULE_ACTION_LABELS`), `history-text.ts`, `backup/audit.ts` (sujet).
- Options : (a) `sync_point` → « Point de synchronisation », module `sync` → « Point de synchronisation », sujet = résumé ; (b) libellés seuls.
- Bloqué : rien (lisibilité seulement)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-1240-K-8
- Historique des réponses : REP-20260928-1240-K-8

### K-9 — Contrat de capture des opérations (ADR-K3 complément, point 1)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 243a4b7 — 2026-09-28T11:47Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pouvez-vous pré-câbler le contrat de capture selon la forme proposée, ou en retenir une autre ? »
- Contexte : ADR-K3 (complément de la mission 2) recommande de capter l'appel d'API validé au moment de `record()` et de le rejouer par le dispatcher sous le compte auteur. Forme proposée : `BackendModule.replicatedTables?: string[]` (tables répliquées déclarées par leur responsable ; les autres, dont les tables propres au poste, jamais) ; `WorkspaceSession.onOperation?(op: { method: string; params: unknown; createdIds: string[]; entity: { kind: string; id: string }; baseRev: number | null; changes: Change[]; accountId: string })` appelé dans la transaction de `record()` quand un appel d'API est en cours ; le dispatcher expose la méthode et les paramètres validés à la session pendant l'appel ; paramètre d'identifiant imposé pour le rejeu d'une création, réservé au point. Fichiers de la coordination : `session.ts`, `types.ts`, `dispatcher.ts`.
- Options : (a) forme proposée ; (b) jeux de modifications SQLite (mesurés disponibles dans Electron 44) comme mécanisme d'échange (déconseillé : contournent conditions et droits) ; (c) autre forme.
- Bloqué : la capture et la réplication (hors mission 2 de toute façon)
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-1240-K-9
- Historique des réponses : REP-20260928-1240-K-9

### K-10 — Masquer le nom d'un projet invisible dans un refus (revue R3-K-4)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 243a4b7 — 2026-09-28T11:49Z
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Retenez-vous le masquage du nom et de l'identifiant d'un projet invisible dans les refus, avec l'adaptation d'une assertion de `tests/integration/meetings-access.test.ts` (fichier de la coordination) ? »
- Contexte : la revue R3-K-4 laissait le choix « masquer ou écrire la limite ». Le masquage a été écrit puis retiré : il faisait échouer `meetings-access.test.ts:63` (le test attend « Bêta » dans le message refusé à Ana, limitée à Alpha). Limite écrite en attendant (aperçu, ADR-K2). Proposition : un projet est « visible » si le compte détient au moins une permission dont la portée effective touche ce projet (espace, projet, type ou objet du projet) ; sinon le message dit « (projet non visible) » et `details.projectId`, `details.objectId` sont nuls ; la trace du refus garde le projet réel. Adaptation du test de la coordination : attendre « (projet non visible) » au lieu de « Bêta ».
- Options : (a) masquage et adaptation du test par la coordination, puis K rétablit le masquage ; (b) limite écrite (état actuel).
- Bloqué : rien
- Peut continuer : tout le reste
- Réponse en vigueur : REP-20260928-1240-K-10
- Historique des réponses : REP-20260928-1240-K-10

### K-11 — Confirmation des choix de l'ADR-K6 qui touchent N et les pré-câblages P3-1, P3-2
- Statut : répondue
- Répondant attendu : coordination (avec N pour les points 2 et 4)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit d796b4f — 2026-09-29
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Retenez-vous, pour P3-1, P3-2 et N, les propositions de l'ADR-K6 : (a) état initial par l'archive de sauvegarde et backend embarqué dans le point ; (b) coffre illisible = poste non inscrit, file conservée non envoyée, réinscription avec nouveau nœud, accords propres au poste non appliqués sans repli ; (c) méthode `sync.node` toujours permise ; (d) exécution planifiée sous le compte qui a planifié ; (e) les demandes précises du point 5 (type `CapturedCall`, crochet dans la transaction de l'appel de premier niveau avec profondeur d'appel, déclarations par module, rejeu et identifiants imposés, `authorizeWrite` avec `dryRun` et décision simulable) ? »
- Contexte : LIV-20260929-0850-K, partie C ; D3-1, D3-2, D3-3 ; A3-K-4, A3L-3, A3L-4, A3L-8, A3L-9. Fait du code : `app.call` et `invoke` ne distinguent pas un appel imbriqué (`backend-app.ts:112-120`) ; la capture « une seule fois par appel de premier niveau » exige un contexte d'appel dans le dispatcher (fichier de la coordination).
- Options : pour chaque lettre, retenir, modifier ou écarter ; (e) peut être repris tel quel ou adapté au pré-câblage.
- Bloqué : points 1 à 4 de la mission 3 (déjà après P3-1 et P3-2 revus) ; rien d'autre.
- Peut continuer : point 6 (précisions d'accès) et les suites.
- Réponse en vigueur : REP-20260929-0945-K-11 ((a), (b), (c) retenues ; (d) non retenue : règle de N ; (e) base du
  pré-câblage, plusieurs transactions par appel de premier niveau)
- Historique des réponses : REP-20260929-0945-K-11

### Précisions d'accès proposées pour les méthodes non encore intégrées (mission 3, point 6)

Proposition de K ; **code après l'intégration** de chaque méthode sur `claude/cool-curie-c6snmd` (LIV-20260929-0955-K) ;
règle par défaut prudente (écriture, portée espace, permission explicite) en attendant. Contrats lus sur les branches
des responsables, en lecture seule.

| Méthode (chantier, branche) | Nature | Portée (cible) | Autres règles |
|---|---|---|---|
| `documents.exportView` (L, `claude/chantier-l-formats`) | lecture | projet (`projectId`) | fichier écrit hors de l'espace (`targetPath`, refus dans l'espace par L) : aucune écriture de l'espace, donc lecture |
| `packs.list`, `packs.get`, `packs.resolveTemplates` (G, `claude/chantier-g-studio-2`) | lecture | espace, accordée par une lecture sur n'importe quelle portée (`anyScope`, comme `documents.library`) | définitions de l'espace, non filtrées (limite déjà écrite) |
| `packs.read` (G) | lecture | espace, `anyScope` | `sources: ['path']` : un fichier de l'espace doit être couvert par une lecture de l'élément dont il dépend ; hors de l'espace, permis |
| `packs.create` (G) | écriture | espace | — |
| `packs.import` (G) | écriture | espace | `sources: ['path']` (même règle) |
| `packs.export` (G) | **lecture** | espace | même règle que `studio.exportPack` (lecture, espace) : lecture de la bibliothèque et écriture d'un fichier choisi **hors** de l'espace (aucune écriture de l'espace) |
| panneaux `ui.panel` (N, à venir) | lecture | projet du panneau (lire un panneau de projet = lire le projet) ; panneau de l'espace : espace | action d'un panneau : règle d'`extensions.run` ; jamais « toujours permise » (revue de l'ADR-N8) |
| capture du micro (M, à venir) | selon la demande de M | réunion (objet) quand l'identifiant de réunion est un paramètre, sinon entité du module (`moduleEntity`) | morceaux d'audio : méthode non captée (D3-2) |
| `sync.node` (K, point 2) | — | — | **toujours permise** (K-11 (c)) ; liste courte : 27 |

### K-12 — Audio, transcriptions et conservation en mode équipe (EC-52, ADR-K7)
- Statut : répondue — `docs/coordination/reponses/REP-20260929-1545-K-12.md` : option (a) retenue comme valeur prudente
  réversible (choix de la coordination, aucune règle de partage décidée) ; contrat `ReplicationDeclaration.stationFileDirs`
  ajouté par la coordination ; retrait générique fait par K (relance LK3, voir le journal du 2026-09-29, LIV-20260929-1615-K)
- Répondant attendu : coordination (M consulté ; décision du propriétaire pour toute règle de partage)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit 721729f — 2026-09-29
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pour l'état initial du point et `sync.join`, retenez-vous l'exclusion de l'audio et des transcriptions (option (a) de l'ADR-K7 : filtre de l'état initial, fichier de la coordination, tables désignées par M), ou leur réplication avec la conservation (option (b), après une décision du propriétaire sur le partage et C5), ou la limite actuelle (option (c)) ? »
- Contexte : revue M3-K-12 ; R-31 (conservation) ; l'archive de sauvegarde copie `files/recordings/…` ; `recordings` et `meetings` non déclarés pour la réplication. Limite présentée à l'écran en attendant.
- Options : (a), (b), (c) de l'ADR-K7.
- Bloqué : rien dans K (la réplication C3 n'est accessible par aucun écran et le point n'a pas d'entrée empaquetée).
- Peut continuer : tout le reste.

### K-17 — Export `.vsdx` du graphe des dépendances : masquer les objets illisibles avant d'écrire le fichier (MC19-K-8)

- Statut : **close** (LIV-20261001-1650-K)
- Répondant attendu : coordination (`src/backend/modules/portfolio/export-vsdx.ts`, fichier de la coordination)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — relance LK15 — 2026-10-01
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Le filtre des résultats de K masque désormais `portfolio.dependencies` (objets d'un projet non
  lisible : « élément d'un projet non accessible »). L'export `.vsdx` écrit son fichier dans le gestionnaire, avant tout
  filtre de résultat : pouvez-vous y ajouter, avant `dependencyGraph(overview, …)`, l'appel
  `accessService(session).maskDependencies(overview, session.actor)` (méthode de K, sans effet hors du mode équipe) ? »
- Contexte : choix MC19-K-8 de la coordination ; méthode et logique pure livrées par K (`src/core/access/masking.ts`,
  `src/backend/modules/access/service.ts`) ; testé pour `portfolio.dependencies`.
- Options : (a) appel ajouté par la coordination ; (b) export refusé en mode équipe quand une extrémité est illisible.
- Bloqué : le masquage du fichier `.vsdx` seulement. Peut continuer : tout le reste.
- Réponse en vigueur : option (a) par une autre voie — l'export lit les dépendances par un appel imbriqué de `portfolio.dependencies` (filtre des résultats de K appliqué ; `d7191dc`, `a87f272`) ; l'appel proposé aurait fait importer le module des droits par celui du portefeuille (frontières).

### K-21 — C5 : branchement de `ModuleContext.files` et attribution de `src/backend/content-store/**`

- Statut : **répondue** (LIV-20261004-0520-K, moment C MC48 : option (a) ; attribution confirmée au registre ;
  branchement par la coordination après les corrections de sécurité de K, conditionné aux relances MC49 et MC50)
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — LIV-20261003-1935-K (point 7) — 2026-10-04
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « (1) Le magasin des contenus de l'espace et l'implémentation de `FilesPort` sont livrés par K sous
  `src/backend/content-store/store.ts` (`WorkspaceContentStore`, constructeur `(dossier de l'espace, modules)`),
  inscrits dans la fiche de K d'après la ligne `UC42.fichiers-c5` (« fichiers nouveaux à inscrire dans la fiche de K ») :
  confirmez-vous cette attribution au registre ? (2) Pouvez-vous brancher `ModuleContext.files` dans
  `src/backend/app/backend-app.ts` (§9.1 point 10 : fichier de la coordination), une instance par espace ouvert, puis le
  rendre obligatoire quand vous le jugerez prêt ? »
- Contexte : `stage`, `has`, `pathOf`, `materialize` tenus par `tests/integration/sync-magasin-espace.test.ts` (rangement
  par empreinte en lecture seule, copie atomique vérifiée, refus de `CONTENTS_DIR` et de ses alias, des dossiers propres
  au poste, des segments non portables, des liens qui sortent de `files/`). Aucun réseau : la présence au point avant
  l'envoi et avant le rejeu (§9.1 point 9) est la tranche suivante de K, dans `src/backend/modules/sync/**`.
- Options : (a) attribution confirmée, branchement par la coordination ; (b) autre emplacement (par exemple
  `src/backend/modules/sync/files-store.ts`) : K déplace le fichier.
- Bloqué : l'emploi de `ctx.files` par un module (aucun appelant aujourd'hui).
- Peut continuer : dépôt et lecture par empreinte côté `sync` (fichiers de K).

### K-20 — Test de bout en bout de M : copie reçue d'un contenu partagé sur un poste lecteur (tranche C de K-14)

- Statut : **répondue** (LIV-20261003-1825-K : option (a), choix réversible R-42 de la coordination ; réception branchée dans le cycle par K le 2026-10-03, M remplacera son assertion après l'intégration). **Correction de vérité (MC37-KD-7)** : l'essai cité ci-dessous était inexact — avec la réception branchée, le test de M **réussissait** (aucun compte choisi sur B à son étape 1) et seul le test « lecteur » de K échouait ; l'assertion de M échoue seulement si Lou est choisie sur B avant la synchronisation.
- Répondant attendu : chantier M (`tests/integration/recordings-shares.test.ts`), arbitrage coordination
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — LIV-20261002-1800-K (point 4) — 2026-10-02
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Le test « partage accepté au point et reçu par B sans texte » cherche le texte dans **toutes** les
  tables de B hors `items` et `events`, `recording_share_contents` compris. Avec la réception de K (§9.1 point 6), un
  poste dont le compte lit le projet reçoit, comme prévu, une copie `received` (`held`, texte dans `content`). Pouvez-vous
  exclure de cette recherche la ligne `direction = 'received'` de `recording_share_contents` (ou vérifier qu'elle n'existe
  que pour un compte lecteur), en gardant la recherche sur les tables répliquées, les paramètres captés et `events.data` ? »
- Contexte : essai fait (réception branchée dans le cycle) : seul ce test échoue (« poste B TEXTE-PRIVE… : expected
  [ 'recording_share_contents' ] to deeply equal [] »).
- Options : (a) M adapte l'assertion ; (b) K ne reçoit qu'à la demande (`sync.receiveContents`, méthode à ajouter au
  contrat). Choix réversible de K en attendant (R-42) : réception livrée (`SyncService.receiveContents`), essayée par les
  tests de K, **non branchée dans le cycle** (`CONTENT_RECEPTION_IN_CYCLE = false`).
- Bloqué : le branchement de la réception dans la synchronisation.

### K-19 — Fichier de test de composant de K sous `tests/unit-web/` (MC31-K-3)

- Statut : **répondue** (LIV-20261002-1530-K : option (a) retenue, `tests/unit-web/sync*.test.ts` attribué à K). Historique : le contrôle des chevauchements (14:26:57Z) signalait le fichier
  « hors attribution » (**bloquant**). L'option (b) est impossible : sous `tests/unit`, le fichier est vérifié par la
  configuration TypeScript du nœud (sans types DOM) et `npm run typecheck` échoue (essai `0d6e2b3`, 14:27:55Z) ; il
  doit rester sous `tests/unit-web` (configuration web). Test remis à sa place ; **option (a) demandée** : attribuer
  `tests/unit-web/sync*` à K. Le constat reste dans l'historique de la branche (aucune réécriture) jusqu'à la décision.
- Répondant attendu : coordination (registre des responsabilités, fichiers attribués à K)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — LIV-20261002-1330-K — 2026-10-02
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pouvez-vous ajouter `tests/unit-web/sync*` (et `tests/unit-web/access*`) aux fichiers attribués à K,
  comme `tests/unit-web/recordings*` pour M ? Le test de composant demandé par MC31-K-3 y est écrit
  (`tests/unit-web/sync-point-move-leave.test.ts`). »
- Contexte : MC31-K-3 demande un test de composant sous `tests/unit-web` ; la liste de K ne nomme que `tests/unit|integration|e2e`.
- Options : (a) attribuer le motif à K ; (b) déplacer le test sous un autre chemin de K (environnement `node` seulement).
- Bloqué : rien.

### K-16 — Rejeu local : compte du contrôle d'accès distinct de l'auteur inscrit à l'historique (MC14-K-4)

- Statut : **option (a) livrée et employée** (EC-56 livré par la coordination, LIV-20261002-1135-K ; employé par K dans
  `realignAsPoint` : `actorId`/`actorName` = compte qui arbitre ; compte emprunté lu au journal de réception, revue
  EC56-1 ; **MC14-K-4 repris**). Réponse antérieure : répondue (LIV-20261001-0230-K, moment C MC15)
- Répondant attendu : coordination (dispatcher, `src/backend/api/**`, et `ReplicationDeclaration`/`ReplayRequest` dans `src/backend/modules/types.ts`)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — relance LK10 — 2026-10-01
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Pouvez-vous ajouter à `ReplayRequest` un champ facultatif `actorId` (auteur inscrit à l'historique,
  par défaut `accountId`), le contrôle d'accès restant fait sur `accountId` ? Le réalignement sans droit d'écriture
  (« garder celle du point », MC12-K-3) inscrirait alors l'identifiant du compte qui arbitre, et non celui du compte
  emprunté pour le seul contrôle d'accès (MC14-K-4). »
- Contexte : aujourd'hui `actor = { id: accountId, name: accountName }` (`dispatcher.ts`) ; K écrit déjà le nom du compte
  qui arbitre avec la mention « réalignement sur le point (sans droit d'écriture) » (MC13-K-3), mais l'`actor_id` reste
  celui du compte emprunté.
- Options : (a) champ `actorId` ; (b) garder l'état actuel (limite écrite) ; (c) retirer le repli sans droit et
  n'offrir que « prendre acte ».
- Bloqué : rien (MC14-K-4 repris par EC-56, fermé au moment C MC31).
- Réponse en vigueur : option (a), EC-56 livré et employé (LIV-20261002-1135-K). Réponse précédente : option (b) gardée, option (a) devenue l'écart EC-56.

### K-15 — Décision d'une proposition venue du point : méthode du noyau pour l'enregistrer (QA-07, MC14-K-2)

- Statut : en attente d'une réponse
- Répondant attendu : coordination (et R, responsable des propositions)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — relance LK10 — 2026-10-01
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « Une acceptation (ou un rejet) reçue du point que ce poste ne peut pas rejouer (proposition
  périmée ici) doit être enregistrée telle que le point l'a prise. K l'écrit aujourd'hui directement dans la table
  `proposals` (statut, auteur, date, opération ; contenu non appliqué, arbitré par un conflit) : choix réversible.
  Voulez-vous une méthode ou un service du noyau (ex. `recordReplicatedDecision`) que K appellerait à la place ? »
- Options : (a) méthode du noyau, écrite par R ; (b) écriture directe par K (état actuel, limite écrite).
- Bloqué : rien. Peut continuer : tout.
- Réponse en vigueur : aucune

### K-14 — ADR-K8 révisée (révision 3) : nouvelle revue et ajout de contrat

- Statut : **révision 4, alignée, lot publié** (`docs/CONTRACTS.md` §9, LIV-20261002-1135-K) ; commit de contrat seul de
  K livré (§9.3 point 1), code générique ensuite ; choix métier R-46 (A à F) en attente du propriétaire (propositions
  prudentes du §9 appliquées d'ici sa réponse)
- Répondant attendu : coordination (M pour sa partie de l'ADR commune ; propriétaire pour Q1 à Q5)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit `f678c97` (révision 3 ; révision 4, alignement : voir le journal du 2026-09-30, LIV-20260930-1520-K) — 2026-09-30
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte (mise à jour après REP-20260930-1255-R-35) : « L'ADR-K8, révision 3, conçue selon les choix du
  propriétaire (Q1 à Q5), est prête pour la nouvelle revue. Retenez-vous l'ajout de contrat unique et additif proposé en
  (b) point 7 (`ReplicationDeclaration.sharedContent`), ou une autre forme ? Pouvez-vous transmettre à M les points qui
  le concernent (partie commune) ? Aucun code de partage avant votre réponse. »
- Contexte : revue `2026-09-30-revue-ADR-K8.md` (ADK8-1 à ADK8-16) ; réponse à K-13 (LIV-20260930-1040-K) ; R-35.
- Options : (b3) avec l'ajout proposé ; (b3) avec un ajout de forme différente ; ou l'arrêt de la fonction (le retrait
  K-12 reste la valeur par défaut).
- Bloqué : le code du partage (par consigne) ; rien d'autre.
- Peut continuer : tout le reste.

### K-13 — Partage des enregistrements (R-35) : ADR-K8 à revoir avec M

- Statut : répondue — LIV-20260930-1040-K et revue `2026-09-30-revue-ADR-K8.md` (verdict « à reprendre avant tout
  code » ; (b1) écartée ; révision demandée : voir ADR-K8 révision 2 et K-14). Commit de la question : `24c210d`
  (ADK8-16).
- Répondant attendu : coordination (M consulté pour le réglage, ses écrans et ses tables ; le propriétaire pour « qui choisit »)
- Pris en charge par : aucune
- Posée par : chantier K — session session_01TsxmU9TyRUTBy3aQdZaDYk — branche claude/chantier-k-collaboration — commit (voir le journal du 2026-09-29, LIV-20260929-2345-K) — 2026-09-29
- Session destinataire : session_01TsxmU9TyRUTBy3aQdZaDYk
- Question exacte : « L'ADR-K8 (fiche K) est prête pour la revue de la coordination. Pouvez-vous (1) la faire relire par M
  pour le réglage, ses écrans et ses tables (choix du mécanisme (b1) ou (b2), liens de clés étrangères de
  `recording_transcripts` vers les accords, conservation) ; (2) dire si le contrat de réplication doit changer (option
  (b1)) ou non (option (b2), recommandée par K) ; (3) trancher avec le propriétaire le point LK4-10 (extrait de
  transcription dans `proposals.source_excerpt`, événements d'historique des enregistrements) et, quand il répond, « qui
  choisit » (trois possibilités décrites, aucune retenue par K) ? Aucun code de partage avant cette revue. »
- Contexte : REP-20260929-2215-R-35 ; revue `2026-09-29-levee-relance2-mission3-K.md` (LK4-10) ; fonction
  `UC42.partage-enregistrements` (K responsable, M consulté).
- Options : celles de l'ADR-K8.
- Bloqué : le code du partage (par consigne) ; rien d'autre.
- Peut continuer : tout le reste (le partage reste refusé par défaut : c'est le retrait K-12).

## ADR proposées

Toutes : **choix techniques réversibles** proposés par le chantier K (nature : hypothèse technique, pas une décision du
propriétaire) ; à consigner par la coordination. Les ADR K-1 et K-2 sont **implémentées** (commits cités au journal) ;
K-3 à K-5 sont **de la conception seulement**.

### ADR-K1 — Comptes et identité (implémentée)

- **Mode individuel** (état par défaut, inchangé) : aucun compte, aucun annuaire ; le crochet `guardApi` ne fait rien ;
  l'auteur de l'historique reste le profil du poste.
- **Compte** = entité de l'espace (`access_accounts`, UUID v7, nom unique sans casse, actif ou désactivé, jamais
  supprimé pour garder la lisibilité de l'historique). Aucun mot de passe, jeton ni empreinte n'est stocké dans
  l'espace (test d'intégration sur les colonnes) : l'export et la sauvegarde, qui copient toutes les tables, n'en
  contiennent donc aucun ; aucun crochet d'exclusion n'est nécessaire.
- **Passage en équipe** (`access.enableTeam`, action explicite et confirmée) : le compte du propriétaire reprend
  **l'identifiant du profil du poste**, si bien que les événements antérieurs et postérieurs portent le même auteur ;
  il reçoit un rôle copié du préréglage « Administrateur » (toutes les capacités), attribué sur tout l'espace ; le
  refus par défaut s'applique aussitôt. Événements `access.team_enabled`, `access.account_created`,
  `access.role_created`, `access.assigned`.
- **Compte ↔ auteur de l'historique** : en mode équipe, `session.actor` = compte choisi sur le poste (id et nom) ;
  l'historique en ajout seul porte donc le compte ; le profil du poste est rappelé dans l'événement de choix.
- **Compte courant sur un poste** : table `access_local_choices` (profil du poste → compte), donnée propre au poste,
  à ne jamais répliquer (ADR-K3). Choix et abandon tracés (`access.account_selected`, `access.account_left`).
  **Aucune authentification locale dans C2** : sur un seul poste, quiconque accède aux fichiers contourne tout contrôle
  local ; un code local ne changerait pas cette limite. L'authentification viendra du point de synchronisation (C3,
  mot de passe puis fournisseur d'identité facultatif) ; un code local facultatif pourra s'ajouter, stocké dans le
  coffre du poste (`ctx.secrets`, clés `access/…`), jamais dans l'espace. Limite affichée dans l'écran et rendue par
  `access.status.limitNotice`.
- **Retour au mode individuel** (`access.disableTeam`, motif obligatoire ; exige « toutes les capacités » sur tout
  l'espace, sans règle, car il les rend toutes au poste — relance 1, revue R1-K-10) : le contrôle cesse ; comptes, rôles, attributions et historique sont conservés ; un nouveau passage en équipe les retrouve (le
  rôle administrateur du propriétaire n'est pas recréé s'il existe). **Limite (M2R4-M-6, mission 3)** : le premier
  compte d'équipe porte l'identifiant du profil du poste ; un jeton d'accord d'envoi qu'il a émis (M, lié au compte)
  reste donc valable après le retour au mode individuel, où l'auteur est ce même profil. Cohérent (même personne, même
  poste) et gardé tel quel ; un jeton émis par un autre compte est refusé. Aucune authentification sur le poste (ci-dessus).
- **Ressources et comptes** (E-5, F-4, proposition) : une ressource reste la valeur libre d'un champ `person`. Le
  rattachement proposé : le **nom du compte** est la valeur de ressource par défaut (règle `@moi`, ADR-K2) ; plus tard,
  un champ facultatif « autres noms de ressource » sur le compte (migration additive `access.0002`) et un sélecteur de
  comptes dans les champs `person` (lot « droits dans les modules »). Finance et Portefeuille ne sont pas modifiés ; la
  question « capacité par projet ou partagée » (R-12) reste ouverte.
- **Publication des comptes rendus** (question C-6) : capacité `meetings.publishMinutes` du catalogue (écriture,
  portée de la réunion) ; `assertCanPublish` n'est pas modifié ; aucune règle d'attribution par défaut (le préréglage
  « Valideur » la contient, à titre d'exemple modifiable).

### ADR-K2 — Modèle et algorithme de décision des permissions (implémentée)

- **Capacité** = méthode d'API. **Catalogue déduit** de `API_MODULE_PARAMS` (RC-03) au lancement ; précisions dans
  `src/core/access/catalog.ts` seul (libellé, nature, groupe, résolution de la cible, `anyScope`, motif « toujours
  permise ») ; au 2026-09-28, les **195** méthodes connues (176 des autres modules et 19 `access.*`) ont toutes une précision : **174** précisées (nature, groupe, cible) et **21** toujours permises ; **0** sous la règle par défaut (compte vérifié le 2026-09-28 après intégration de L, relance 1). **Règle par défaut**
  d'une méthode ajoutée ensuite : portée espace, écriture, groupe `default` ; accordée **seulement** par son nom, le
  groupe `default` ou « toutes les capacités » (les sélecteurs de groupe ou de nature ne la couvrent pas) ; le test
  d'exhaustivité l'accepte et la liste pour information.
- **Sélecteur** : une capacité ; un groupe (facultativement d'une nature) ; toutes les capacités d'une nature ;
  toutes les capacités (y compris futures). **Permission** = sélecteur × portée (espace ; projet ; type d'objet,
  éventuellement dans un projet ; objet) × règle facultative (langage `Condition` des méthodes ; `@moi` = nom du
  compte). **Rôle** = ensemble nommé de permissions, libre ; **préréglages** (administrateur, responsable de projet,
  contributeur, valideur, observateur) copiés puis modifiables, jamais appliqués tels quels. **Attribution** = compte
  × rôle × (espace | projet).
- **Modèle de portée unique** (`src/core/access/decision.ts`, `intersectScope`, `scopeCovers`) : repris par le
  chantier N pour l'octroi des permissions d'extension (lot X3).
- **Algorithme** (`decide`) : 1) méthode toujours permise → accord (21 méthodes : poste, ouverture d'espace, suivi d'une
  sauvegarde en cours, choix de compte et ses propres droits ; motif écrit pour chacune) ; 2) aucun compte choisi ou compte désactivé → refus ; 3) cible résolue depuis les
  paramètres validés (projet, objet du noyau, entité via l'historique ; identifiant introuvable → cible « espace »,
  prudente) ; 4) pour chaque attribution du compte et chaque permission dont le sélecteur couvre la capacité : portée
  effective = intersection (attribution de projet × permission d'espace = ce projet ; × autre projet = vide) ; elle
  doit couvrir la cible ; une règle exige un objet visé (valeurs actuelles, ou valeurs fournies pour une création) et
  doit être remplie ; 5) **union** : une permission suffit ; 6) listes de l'espace marquées `anyScope`
  (`projects.list`, `methods.list`…) : accordées par la capacité sur n'importe quelle portée ; 7) sinon **refus**, avec
  un message qui nomme la capacité, la cible et ce qui manque (portées où elle est accordée, règle non remplie, aucun
  rôle). Aucune permission implicite ni héritée.
- **Point d'application** : `guardApi` du module `access`, pour tout appel (appels imbriqués compris) ; `FORBIDDEN`
  avec `details` (capacité, compte, projet, objet). Panne d'un contrôle → `INTERNAL` par le dispatcher (refus).
- **Cible fournie par les modules** (relance 1, K-3) : si la résolution ordinaire n'aboutit pas (identifiant
  secondaire), le crochet `resolveAccessTarget` des modules est consulté (lecture seule) avant la règle prudente
  (`resolveCallTarget`). **Entités tenues par un module** (règle `moduleEntity`, décision M2R2-K-3, relance 3 de la
  mission 2) : pour les identifiants `recordings.*` (enregistrement, transcription), le crochet du module est consulté
  **d'abord** (il rend la réunion), avec le seul paramètre de la règle, puis l'historique ; une permission limitée à
  une réunion (objet) ou au type « réunion » couvre ainsi ses enregistrements et transcriptions. **Limite (décision
  M2R3-K-1, relance 4)** : préparer ou envoyer à un assistant (`providers.preview`, `providers.run`, appelées par
  `recordings.previewExtraction` et `recordings.extractActions`) reste une permission **du projet**, car l'extraction
  crée des propositions dans le projet : un compte limité à une réunion peut transcrire son audio (envoi au moteur
  activé) mais pas en extraire les actions. **Réponse contradictoire** (décision M2R3-K-2) : si l'objet rendu par le
  crochet appartient à un autre projet que celui qu'annonce le module, la cible est prudente (tout l'espace) ; un projet
  inconnu rendu par le module est ignoré ; le refus dit « données incohérentes » (relance 5, M2R4-K-4). Le texte de
  portée de `previewExtraction` et `extractActions` dit qu'elles demandent aussi une permission d'assistant sur le
  projet. **Fichiers** (`shell.openPath`, `shell.showItemInFolder`) : portée du projet de l'élément
  dont l'identifiant figure dans le chemin (`files/documents/<objet>/…`, `files/meetings/<réunion>/…`,
  `files/imports/<lot>/…`). Relance 2 (R1-K-3, R1-K-4) : chemin rendu relatif au dossier **réel** de l'espace (liens
  et `..` résolus), identifiants comparés sans casse ; refus prudent (seule une permission sur tout l'espace
  s'applique) hors de `files/`, avec un identifiant inconnu ou sans identifiant ; entité connue hors projet (modèle) →
  espace, accordée par une lecture sur n'importe quelle portée ; hors de l'espace : refus prudent pour ouvrir ou
  montrer, cible « espace » pour `documents.inspectFile` (examen d'un fichier de l'utilisateur à importer), qui suit la
  même règle pour un fichier de l'espace. Relance 3 (R2-K-1) : le chemin relatif vient de l'aide commune
  `relativeWithin` (`src/backend/util/paths.ts`, règle `TECH.chemin-dans-dossier`, lecture seule) : aucune seconde
  règle (« ..x » est bien dans l'espace). **Fichiers sources** (R2-K-5) : les méthodes qui copient ou lisent un fichier
  choisi (`meetings.addAttachment`, `documents.importVersion`, `documents.importFile`, `documents.importTemplate`,
  `documents.importTemplateVersion`, `connectors.inspect`, `connectors.create`, `connectors.update`,
  `imports.preview`, `imports.execute`, `imports.scanDocuments`, `studio.readPack`, `extensions.inspect`,
  `backup.inspect`) contrôlent aussi ce fichier comme « Ouvrir un fichier de l'espace » ; un fichier hors de l'espace
  (choisi dans la boîte de dialogue) reste permis. **Limites** (R2-K-3) : un chemin réseau vers le poste lui-même
  (`\\localhost\C$\…`) ou un lecteur substitué est vu hors de l'espace (donc examinable, et copiable par les 14 méthodes à fichier source, jamais ouvert) ; sous macOS, la
  casse n'est pas ignorée par la règle commune. (R2-K-6) Un modèle de document connu de l'historique est accordé par
  une lecture sur n'importe quelle portée. Mission 2 (suites de la revue de la relance 3) : (R3-K-3) le fichier source
  est permis dès qu'**une lecture précisée** du compte couvre l'élément dont il dépend (lecture du document, de l'objet,
  ou « Ouvrir un fichier de l'espace ») ; **relance 1 de la mission 2 (M2-K-1)** : seules comptent les lectures de
  l'élément dont dépend le fichier, d'après son dossier (`files/documents/…` : « Lire un objet », « Lire un document »,
  « Ouvrir un document » ; `files/meetings/…` : « Lire un objet », « Lire une réunion » ; `files/imports/…` : « Lire un
  import » ; `files/connectors/…` : « Lire une connexion »), plus « Ouvrir un fichier de l'espace » (`fileReaders`) ;
  aucune autre lecture (« Lire une réunion » pour un document, « Lister les projets » pour la base) n'en tient lieu ;
  **confirmation de la coordination** (relance 2 de la mission 2, réversible) : « Lire un objet » (`items.get`) sur le
  projet suffit pour copier le fichier d'un document ou une pièce jointe de réunion (lecture de l'élément ; la copie
  sort de l'espace) ; (R3-K-4, K-10 (a), **M2R1-K-1 (a)**) un refus ne nomme un projet, ni ne donne son identifiant ou
  celui de l'objet, que si ce projet figure dans la liste des projets du compte (« Lire un projet », ou lecture plus
  étroite dans le projet, `readsWithin`) ; une permission sur l'espace sans lecture ne suffit pas ; sinon « (projet non
  visible) », `details.projectId` nul, `details.objectId` absent ; la trace du refus garde le projet réel ; (R3-K-5) le renommage vers un nom utilisé comme **titre** d'objet exige aussi
  « toutes les capacités » (une règle peut porter sur `title`) ; la comparaison reste exacte, sensible à la casse,
  comme celle des règles. **Attribution** : `access.assign` prend la portée demandée (`scope.projectId`), `access.unassign` celle
  de l'attribution ; un gestionnaire limité à un projet attribue donc sur ce projet seulement.
- **Pas d'élévation de privilèges** (relance 1, revue du moment C, essais E1 et E2 ; `src/core/access/delegation.ts`) :
  en mode équipe, `access.createRole`, `access.updateRole` (permissions ajoutées **et** retirées), `access.assign`,
  `access.unassign` et la (dés)activation d'un compte ne portent que sur des permissions que le compte courant
  **détient lui-même** sans règle (ou avec la même règle — voir la limite « @moi » ci-dessous), sur une portée qui **contient** la portée effective visée
  (espace ⊇ projet ⊇ type du projet ⊇ objet du projet) ; pour un groupe ou une nature, chaque capacité couverte doit
  être détenue ; « toutes les capacités » (donc un rôle administrateur) et le groupe des méthodes sans précision ne
  s'accordent que par un compte qui les détient tels quels, « toutes » **sur tout l'espace** ; le retour au mode
  individuel (qui rend toutes les capacités au poste) exige « toutes les capacités » sur tout l'espace. Refus
  `FORBIDDEN` expliqué (`details.reason = 'delegation'`) et tracé (`access.denied`, inscrit après l'annulation de la
  transaction). Principe de moindre privilège, aucune règle d'organisation.
  **Renommer un compte** (relance 2, R1-K-2 ; relance 3, R2-K-4, décision (a)) : le nom d'un compte donne son sens à
  `@moi` ; renommer un compte **qui détient une règle `@moi`**, ou lui donner un nom **déjà présent comme valeur d'un
  objet**, exige « toutes les capacités » sur tout l'espace ; sinon le gestionnaire des comptes renomme librement. Un nom de ressource
  stable, distinct du nom, relève de R-12 (ouverte) et n'est pas fait.
  **Limites écrites** : (R1-K-7) « la même règle » `@moi` accordée à un autre compte s'applique aux objets de ce compte
  (Bob peut créer un compte « Carla » et lui attribuer sa règle, s'il détient « Créer un compte » et « Attribuer un
  rôle » ; même ordre que le choix non authentifié du compte) ; (R1-K-9) un groupe ou une nature est contrôlé sur le
  catalogue du jour : une méthode précisée plus tard dans ce groupe sera accordée par le rôle sans que l'auteur de
  l'attribution l'ait détenue (même ordre que « toutes les capacités » qui couvre les méthodes futures).
- **Filtrage des résultats** (relance 1, K-4 ; relance 2, R1-K-5, R1-K-6, R1-K-8) : crochet `filterApiResult` :
  `projects.list` garde les projets lisibles (« Lire un projet ») et ceux où le compte détient une lecture de portée
  plus étroite (type, objet) ; `history.list` garde les événements des projets dont l'historique est lisible et, hors
  projet, seulement avec une lecture de l'historique sur tout l'espace (une recherche par `entityId` pouvait montrer les
  événements d'autres projets, par exemple les refus, dont l'identifiant d'entité est le nom de la méthode) ;
  `portfolio.targets` garde les objets des projets lisibles. Non filtrés (limite affichée) : les définitions de
  l'espace accordées à toute portée (méthodes, modèles de documents, exemples de réunions, origine des contributions) ;
  `portfolio.dependencies` d'un projet lisible, qui peut nommer des objets d'autres projets liés. Le portefeuille
  entier et le journal sans projet exigent une permission sur tout l'espace.
- **Écritures indirectes** (K-5, règle en vigueur jusqu'à l'écart EC-44) : pour un connecteur, un import, une extension
  ou un assistant, la permission de l'opération globale suffit ; les objets qu'elle écrit ne sont pas contrôlés un par
  un. Limite affichée dans l'aperçu.
- **Audit** : chaque changement de compte, rôle (permissions avant et après, en clair), attribution, mode et compte
  courant est un événement d'historique ; chaque **refus** est tracé (`access.denied`, projet visé, compte, message) ;
  un refus identique répété en moins d'une minute n'est pas réinscrit, le suivant indique le nombre de répétitions
  (évite une boucle écran → refus → notification → rechargement). Limite : un refus survenu dans un appel imbriqué
  au sein d'une transaction annulée ensuite disparaît avec elle.
- **Anti-blocage** : un changement qui laisserait l'espace d'équipe sans compte actif capable d'« Attribuer un rôle »
  sur tout l'espace, **ou sans compte actif détenant « toutes les capacités » sur tout l'espace, sans règle**
  (relance 2, R1-K-1 : sinon plus personne ne pourrait les rendre ni revenir au mode individuel), est refusé et annulé
  (`VALIDATION`) : retrait d'une attribution, désactivation d'un compte, modification des permissions d'un rôle (et toute
  suppression future passe par le même contrôle).
- **Aperçu** (`access.effective`, `access.myPermissions`) : pour chaque capacité, « toujours permise », « accordée »,
  « accordée ailleurs ou sous condition », « refusée », avec le rôle, l'attribution et la portée effective ; plus les
  **règles et limites** (`notices` : pas d'élévation, écritures indirectes, listes, fichiers, contrôle local).

### ADR-K3 — Protocole de synchronisation (conception seulement, lots C3 à C5)

- **Recommandation** : **journal d'opérations propre au produit**, dérivé de l'historique existant, plutôt qu'une
  bibliothèque de réplication générique. Motifs : les données sont relationnelles avec des invariants métier
  (workflow, conditions de transition, versions immuables) que l'autorité doit **revalider** par les mêmes services et
  la même décision d'accès (`src/core/access`) ; les conflits doivent être **présentés** et arbitrés
  (`COLLABORATION.md` §6), pas fusionnés silencieusement comme le font les structures CRDT génériques.
- **Opération** : entité, champs modifiés (avant, après), révision de base (`rev`), compte, poste, **horodatage
  logique hybride** (HLC : temps physique, compteur, identifiant de poste) ; l'identité des entités reste l'UUID v7.
  Le poste envoie ses opérations en attente et reçoit celles des autres par numéro de séquence de l'autorité
  (HTTPS, reprise idempotente par identifiant d'opération). L'autorité ordonne, contrôle les droits avec la même
  logique pure, rejette en conservant (opération refusée présentée, jamais perdue).
- **Tables propres au poste, jamais répliquées** : `access_local_choices`, verrou, réglages, coffre des secrets.
- **Bibliothèques évaluées sur le papier** (aucune adoptée, **licences à vérifier** sur leurs sources officielles avant
  toute adoption, `npm run licenses`) : moteurs CRDT pour documents (type Automerge, Yjs), réplication de SQLite par
  extension native (type cr-sqlite), services de synchronisation de bases (type ElectricSQL, PowerSync). Écartées pour
  le modèle principal pour les motifs ci-dessus ; un moteur CRDT reste envisageable pour l'édition simultanée d'un
  texte long (notes de réunion), après revue de licence.
- **Hébergement** (R-22, décision du propriétaire, `REP-20260928-0934-R-22` ; `conception/COLLABORATION.md` §3.1) :
  un seul logiciel de point de synchronisation, installable là où la personne ou l'équipe le décide (poste, serveur
  local, cloud de son choix, exploitant de son choix) ; aucun service géré par l'éditeur, aucun fournisseur ni
  abonnement imposé ; le protocole ci-dessus ne dépend d'aucun service propre à un hébergeur (HTTPS, stockage SQLite ou
  base standard) ; profils d'hébergement décrits par leurs faits (localisation, sécurité, conservation) et présentés
  avant le choix ; états « conçu », « testé », « vérifié » comme les connecteurs ; passage d'un hébergement à l'autre
  explicite et réversible (lot C7). Aucune compatibilité promise avec un hébergeur non testé.
- **Droits hors ligne** : le poste garde une copie des rôles et attributions (les tables `access_*` sont répliquées) ;
  la décision locale est la même que celle de l'autorité ; un droit retiré s'applique à la reconnexion (opérations
  refusées, conservées, présentées).


#### ADR-K3, complément de la mission 2 (2026-09-28) — à consigner comme ADR-0012

**Nature** : choix techniques réversibles proposés par K (aucune décision du propriétaire). **Implémenté dans cette
mission** : logique pure `src/core/sync/**` (horodatage logique hybride, ordre total des opérations), squelette du point
`src/backend/sync-server/**` (processus séparé, protocole seul, état « conçu »), module et écran `sync` (adresse, profil
d'hébergement, jeton du poste, essai de connexion). **Non implémenté** : capture, réplication, conflits (C3 suite, C4).

1. **Capture et application des opérations — mesure et choix.**
   - *Mesure* (2026-09-28, conteneur Linux) : `node:sqlite` expose `createSession()` et `applyChangeset()` sous Node
     22.22.2 **et sous Electron 44.4.5 (Node 24.21.0**, exécuté par `ELECTRON_RUN_AS_NODE=1` avec le binaire du
     dépôt) ; un jeu de modifications de 28 octets est produit, et son application sur une base divergente signale le
     conflit (rappel `onConflict`, application annulée). Non mesuré : Windows, taille et coût sur un espace réel.
   - *Options* : (a) jeux de modifications SQLite (session) ; (b) rejeu des appels d'API validés ; (c) crochet de
     session qui publie l'opération d'entité (champs avant et après, révision) à chaque `record()`.
   - *Recommandation* : **(b) + (c)** — l'opération échangée est l'**appel d'API validé** (méthode, paramètres
     validés, identifiants créés, révision de base, compte, horodatage logique), capté par un crochet de la session
     au moment de `record()` (même transaction) ; elle **s'applique par le dispatcher** chez l'autorité et sur chaque
     poste, **sous le compte auteur**, donc avec les mêmes contrôles d'accès (K) et les mêmes conditions de workflow
     que la saisie (EC-44 : aucune écriture ne contourne les services du noyau). Les jeux de modifications (a) sont
     **écartés comme mécanisme d'échange** (ils écrivent des lignes sans conditions ni droits) et gardés comme outil
     possible de vérification (comparer deux copies après rejeu).
   - *Condition* : le rejeu d'une **création** doit reproduire les identifiants créés à l'origine (UUID v7) :
     paramètre d'identifiant imposé par le rejeu, réservé au point (créations concurrentes : hors mission). Les
     méthodes du poste (`shell.*`, `workspace.*`, `profile.*`, coffre) et les tables propres au poste ne sont jamais
     captées.
   - *Contrat de capture* : pré-câblé par la coordination (responsable unique de `session.ts` et `types.ts`) ; forme
     proposée en demande K-9.
2. **Périmètre de C3** : entités du noyau d'abord (projets, objets, liens, propositions, phases et jalons, références
   de projet, méthodes publiées), puis les modules un par un (tables déclarées répliquées par leur responsable). Les
   fichiers (C5) et les conflits présentés (C4) viennent ensuite. La publication d'une version de méthode et la
   numérotation définitive des références exigent la connexion au point (autorité).
3. **Références créées hors ligne** : voir ADR-K4 (collisions sur `UNIQUE (project_id, ref)` et `projects.code UNIQUE`).
4. **Proposition pour EC-46 — identité du poste et données propres au poste.**
   - *Identité* : aucun identifiant de poste n'est créé avant C3 (D2-5). À l'**inscription d'un poste au point**, c'est
     le point qui attribue l'identifiant de nœud (court, unique dans l'espace ; l'horodatage le reçoit en paramètre) ;
     le poste le garde **hors de l'espace**, dans ses réglages (dossier des réglages, par espace), avec son jeton dans le
     coffre du poste. Une sauvegarde restaurée sur un autre poste **n'emporte donc pas** l'identité : ce poste se
     réinscrit (pas de collision de nœud) ; sur le même poste, l'identité est conservée.
   - *Données propres au poste* : dans l'espace, dans des tables **déclarées non répliquées** (liste tenue par le contrat
     de capture), avec une colonne de profil ou de nœud : compte choisi (`access_local_choices`, déjà par profil du
     poste), accords d'extension propres au poste (N, R-29, D2-9), réglages locaux. Le coffre du poste garde les secrets.
   - *Sauvegarde et restauration* : ces tables suivent la sauvegarde (aucun secret) ; restaurées ailleurs, leurs lignes
     d'un autre nœud sont inertes.
5. **Sécurité du point** (implémenté pour le squelette) : jeton exigé sur toute requête, comparé en temps constant sur
   son empreinte ; essais refusés limités par adresse (429) ; corps borné (413) ; protocole seul exposé (`/v1/…`),
   jamais l'API interne générique ni `shell.*` (404) ; écoute sur la boucle locale par défaut, **toute autre adresse
   exige HTTPS** (certificat fourni), sinon démarrage refusé ; côté poste, adresse contrôlée par `checkEndpoint`
   (**HTTPS toujours exigé hors de la boucle locale**, décision de la coordination M2-K-2 : plus d'accord « liaison non
   chiffrée », le jeton ne part jamais en clair ; relance 2 : http seulement vers les **littéraux** `localhost`,
   `127.x.x.x`, `[::1]`, jamais un nom `*.localhost`, envoyé au résolveur du réseau, M2R1-K-2 ; contrôle dans le module
   `sync`, `checkPointEndpoint`, avec son propre message, M2R1-K-3 ; relance 3 : « ce poste » = règle unique
   `isLoopbackHost` de M, décision M2R2-K-5, et une liaison en clair n'utilise aucune résolution de nom : `localhost` est
   contacté par `127.0.0.1`, en-tête `Host` inchangé, décision M2R2-K-2 ; relance 4 : le point lui-même écoute sur
   `127.0.0.1` quand `localhost` est demandé, décision M2R3-K-3, et son adresse liée est classée par `addresses.ts` de N,
   règle unique des adresses IP ; relance 5 : sans TLS, seul `localhost` (écouté sur `127.0.0.1`) ou une adresse IP
   littérale est admis, `[::1]` ramené à `::1`, tout autre hôte refusé avant l'écoute sans résolution, M2R4-K-2 ; une
   écoute impossible donne un message lisible et la sortie 2 ; mission 3 : entre crochets, seule une adresse IPv6
   littérale, `[0]` refusé au lieu d'écouter sur toutes les interfaces, M2R7-K-1), client `boundedFetch` (délai, taille, redirections non suivies), jeton
   lié à l'adresse par `bindSecret` (jamais envoyé à une autre adresse), jamais dans l'espace, l'historique, la
   sauvegarde ni l'export (test). **Premier administrateur** : le jeton d'amorçage du point (environnement du
   processus, jamais un fichier de l'espace) est remis au propriétaire qui promeut l'espace ; il devient le premier
   compte administrateur du point, qui émet ensuite un jeton par compte (C3). Relance 1 : l'adresse **réellement liée**
   est contrôlée après l'écoute (M2-K-11 : un nom `localhost` redéfini ne suffit pas) ; le limiteur d'essais ne garde que
   les adresses aux échecs récents (M2-K-10). Limites : pas de TLS mutuel ; révocation d'un jeton = C3 ; au-delà de 5
   essais refusés dans la fenêtre, une adresse est bloquée même avec le bon jeton : des postes derrière une même adresse
   (traduction d'adresses) peuvent se bloquer l'un l'autre pendant la fenêtre.
6. **Promotion** (après C5, lot C7) : réutiliser l'**archive de sauvegarde** existante comme état initial envoyé au
   point (format et contrôles déjà testés : empreintes, base, migrations), puis inscription des postes.
7. **États** repris de `TECH.etats-integration` (`src/core/providers/status.ts`) : le point et chaque profil
   d'hébergement sont **« conçus »** ; « testé sur serveur simulé » quand un test automatisé exercera la réplication ;
   « vérifié » seulement après une recette avec le propriétaire (R-22 : aucune compatibilité promise avec un hébergeur
   non testé).
8. **Hébergement** : un seul logiciel de point ; profils décrits par leurs faits (où sont les données, qui exploite,
   sécurité, conservation) dans l'écran, sans recommandation ni fournisseur (R-22).

### ADR-K4 — Références lisibles créées hors ligne (conception seulement)

- **Recommandation** : **plages réservées par poste** quand il est connecté (l'autorité attribue au poste une plage de
  numéros par préfixe de projet, ex. 20 numéros), si bien qu'une référence créée hors ligne est **définitive** tant
  que la plage n'est pas épuisée ; au-delà, **référence provisoire** marquée (ex. « A-?3 » affichée « provisoire »),
  remplacée par un numéro définitif à la synchronisation, avec un événement d'historique « référence attribuée »
  (l'identité reste l'UUID v7 ; les liens ne dépendent jamais de la référence). Conséquence acceptée : numéros non
  consécutifs dans le temps. Alternative écartée : numérotation seulement à la synchronisation (toute création hors
  ligne serait provisoire).

- **Collisions** (mission 2 ; constat corrigé à la relance LK3, revue LK3-6) : une création distante **n'échoue pas** sur
  une référence déjà prise : le rejeu passe par le même dispatcher, qui attribue la référence suivante du compteur local
  (essai E4 de la revue, vérifié par les tests de K : A `A-1/A-2`, point `A-1/A-2`, B `A-2/A-1`). La même création porte
  donc des références **différentes** selon les postes ; l'écart est détecté et présenté (`sync_divergences`, à l'envoi
  et à la réception, M3-K-1), jamais corrigé en C3. Seul `projects.code UNIQUE` peut encore refuser un rejeu (code en
  double : refus présenté). Proposition pour C4 : l'autorité seule rend une référence **définitive** ; une référence provisoire reste unique par
  construction (suffixe du nœud attribué par le point), puis est remplacée par l'autorité (événement « référence
  attribuée ») ; un code de projet en double est présenté comme conflit (C4) et jamais renommé en silence. La création
  concurrente reste hors mission.

### ADR-K5 — Chiffrement de la copie locale (conception seulement)

- **Recommandation** : pas de chiffrement applicatif de la base dans cette étape ; s'appuyer sur le chiffrement du
  disque du poste (BitLocker sous Windows, FileVault, LUKS), documenté comme prérequis d'une politique d'équipe ; clés
  et jetons dans le coffre du poste (`ctx.secrets`). Option ultérieure : base chiffrée (type SQLCipher, licence et
  compatibilité avec `node:sqlite` à évaluer) avec clé protégée par le coffre du poste ; sauvegardes chiffrées de même.
  Décision de confidentialité : réservée au propriétaire si elle devient une exigence.

### ADR-K6 — Préparation de C3 : état initial, backend du point, coffre illisible, nœud du poste, compte d'une exécution planifiée, demandes pour P3-1 et P3-2 (proposée, mission 3, 2026-09-29)

Statut : **proposée**, puis **(a), (b), (c) retenues ; (d) remplacée par la règle de N ; (e) base du pré-câblage**
(REP-20260929-0945-K-11) (conception seulement, aucun code de capture ni de réplication ; D3-9 révisé). À relire par la
coordination avant P3-1 et P3-2 ; les points 1 à 4 de la mission 3 s'appuieront dessus après la revue de ces
pré-câblages. Faits du code cités : `dispatcher.ts` (validation, `guardApi`, gestionnaire, `filterApiResult`) ;
`backend-app.ts:112-120` (`app.call` passe par le même `invoke`, donc un appel imbriqué est contrôlé comme un appel de
premier niveau, sans marque d'imbrication) ; `session.ts:97-111` (`record()` exige une transaction, auteur =
`session.actor`) ; services du noyau `src/backend/modules/core/**` (identifiants par `newId()`) ; `ModuleContext.secrets`
(vue du coffre propre au module) ; archive de sauvegarde `backup.create`/`backup.restore` (`modules/backup/archive.ts`).

**1. État initial de l'espace d'équipe en C3 et backend dans le point (A3-K-4).**
- *Proposition* : l'état initial est **l'archive de sauvegarde existante** (`backup.create`) de l'espace du
  propriétaire, déposée au point au moment de la mise en place (même format, même manifeste, mêmes contrôles de
  `backup.restore` : version, empreintes, migrations). Le point restaure l'archive dans son dossier d'espace, puis chaque
  poste qui s'inscrit reçoit la même archive (ou la sienne s'il est l'origine) et **l'horodatage de base** du point :
  seules les opérations postérieures sont échangées. Aucune seconde forme d'instantané ; les fichiers gérés de l'archive
  restent hors réplication jusqu'à C5 (état initial seulement).
- *Proposition* : le point **embarque le même backend** (`BackendApp` sans Electron, même noyau, mêmes services, mêmes
  migrations ; `desktop: false`, coffre du processus du point) et rejoue les opérations par le **même dispatcher** sous le
  compte auteur : une seule logique de validation, de contrôle d'accès et de workflow. Le point n'expose toujours que le
  protocole (`/v1/…`), jamais l'API générique ni `shell.*`. Conséquence : le processus du point est construit avec le
  backend (taille, dépendances natives `node:sqlite` : aucune dépendance nouvelle) ; l'entrée de lancement empaquetée
  reste demandée à la coordination quand C3 fonctionne.
- *Alternative écartée* : un schéma propre au point (tables d'opérations seules) : le point ne pourrait pas revalider
  les conditions de workflow ni la numérotation définitive (autorité, ADR-K3).
- *Limite écrite (C3 ; corrigée à la relance LK3, revue LK3-6)* : créations concurrentes d'objets : **appliquées** au
  point et sur chaque poste, chacun attribuant la référence suivante de son compteur ; les références d'une même création
  peuvent donc différer d'un poste à l'autre ; l'écart est détecté et présenté des deux côtés (M3-K-1), jamais corrigé
  avant C4 (ADR-0013). Code de projet en double (`projects.code UNIQUE`) : refusé par l'autorité, conservé et présenté
  au poste émetteur. *(Texte d'origine, faux : « refusées par l'autorité, conservées, présentées » pour toutes les
  créations concurrentes.)*

**2. Coffre du poste illisible après l'inscription (A3L-4, avec N pour les accords).**
- Nœud et jeton sont gardés dans le coffre du poste, clés `sync/node-<espace>` et `sync/point-<espace>` (D3-1 ; la
  seconde existe déjà). *Proposition* :
  - coffre **indisponible** (poste sans chiffrement) : inscription impossible, état affiché comme pour le jeton
    (`unavailable`) ; aucun nœud ; comportement actuel (accords au niveau de l'espace, D2-9) ;
  - coffre **illisible** après l'inscription (trousseau changé : lecture `INTERNAL`) : le poste est traité comme
    **non inscrit** ; la synchronisation est suspendue ; la **file d'envoi est conservée, non envoyée**, et présentée ;
    une **réinscription guidée** attribue un **nouveau nœud** ; les opérations en file horodatées avec l'ancien nœud sont
    présentées pour renvoi explicite (jamais renvoyées en silence sous un autre nœud) ; les lignes propres au poste de
    l'ancien nœud deviennent inertes ;
  - **accords propres au poste** (N) : ne s'appliquent plus tant que le poste n'est pas réinscrit ; **aucun repli
    silencieux** sur l'accord de l'espace : l'extension redemande l'accord (à confirmer avec N par la coordination) ;
  - `sync.forget` efface l'adresse, le jeton **et** le nœud (retour à « non inscrit ») ; la file d'envoi n'est jamais
    effacée par `forget` (présentée, suppression explicite seulement).
- Le nœud **de ce poste** n'est lu que dans le coffre, jamais déduit de l'espace ni d'une sauvegarde restaurée (A3L-2) ;
  il figure normalement dans les horodatages et les lignes propres au poste.

**3. Lecture du nœud de ce poste et de l'état d'inscription par les autres modules (A3L-3).**
- *Proposition de contrat* (fichier de K, `src/core/contracts/api/sync.ts`, ajouté au point 2 de la mission 3) :
  `sync.node` — paramètres : aucun ; résultat :
  `{ state: 'individual' | 'unavailable' | 'not-registered' | 'unreadable' | 'registered'; node: string | null; since: string | null }`
  (`node` non nul seulement pour `registered`). Appelée par `ctx.app.call('sync.node')`, jamais par lecture du coffre de
  `sync`.
- *Précision d'accès* : **toujours permise** (motif : état du poste nécessaire à l'application des données propres au
  poste ; aucune donnée de l'espace ; ni jeton ni adresse rendus). La liste courte des méthodes toujours permises
  passe à 27 (plafond du test : 30).
- *Non capturée* (méthode du poste, D3-2).

**4. Compte d'une exécution planifiée d'extension (`schedule`, N).**
- *Décision de la coordination* (REP-20260929-0945-K-11, (d) ; règle de N, ADR-N7) : une exécution planifiée n'a lieu
  **que si le compte actif du poste est celui qui a planifié** (en mode individuel : le profil du poste) ; sinon elle est
  **reportée et tracée**. Lancée par le dispatcher, le contrôle d'accès de K s'applique à ce compte (compte désactivé ou
  permission retirée → refus tracé) ; ses écritures passent par le crochet D3-3 avec ce compte. **Aucune exécution sous
  un compte non actif** : l'exécution sous le compte auteur reste réservée au rejeu par le module `sync` (D3-2).
- *Proposition initiale de K (non retenue)* : exécution sous le compte qui a planifié même s'il n'est pas actif. Aucune
  suite demandée par K pour l'instant.

**5. Demandes précises pour le contrat de capture P3-1 et le crochet P3-2** (la coordination s'en sert pour le
pré-câblage ; aucune implémentation par K avant la revue).

*P3-1 — capture (D3-2).*
1. **Type unique** (`src/core/sync/operations.ts` sera aligné par K) :
   `CapturedCall = { id: string /* UUID v7, idempotence */; method: string; params: unknown /* paramètres validés, forme JSON */; createdIds: string[] /* dans l'ordre de création, appels imbriqués compris */; baseRevs: Record<string, number> /* révision lue de chaque entité modifiée, si connue */; accountId: string | null; accountName: string; hlc: string | null /* posé par sync */; at: string }`.
   `SyncOperation` devient la forme échangée (dérivée : `CapturedCall` + `hlc` + nœud) ; plus de `changes`.
2. **Point d'appel** : un crochet `onCapture(call)` appelé **dans la transaction** de l'appel de premier niveau, **une
   seule fois**, après le gestionnaire réussi et avant la validation de la transaction, seulement si l'appel a écrit au
   moins un événement (`record()`) dans une table déclarée répliquée ; annulé avec la transaction. Les appels imbriqués
   (`ctx.app.call`) ne sont **pas** captés séparément : leurs identifiants créés s'ajoutent à `createdIds` de l'appel de
   premier niveau. Il faut donc que le dispatcher sache la profondeur (contexte d'appel, par exemple
   `AsyncLocalStorage`) : aujourd'hui `app.call` et `invoke` ne la distinguent pas.
3. **Déclarations par module** : `replicatedTables: string[]`, `stationTables: string[]` (propres au poste, jamais
   captées, marquées du nœud), `uncapturedMethods: string[]` (méthodes du poste : `shell.*`, `workspace.*`, `profile.*`,
   `app.*`, coffre `*.setToken`, `*.setKey`, `*.setSecret`, `sync.*`, `access.selectAccount`), et **règle des
   paramètres binaires ou des chemins locaux** : méthode déclarée « fichier » (morceaux d'audio, fichier choisi, import
   de pack, de modèle, d'extension) jamais captée ; ses écritures dans l'espace sont captées **par leur effet** ou
   renvoyées à C5 (à trancher au pré-câblage ; K propose : non captée, résultat marqué « local jusqu'à C5 »).
4. **Rejeu sous le compte auteur** : `replay(call, { accountId, accountName, createdIds })` réservé au module `sync`
   (jamais au contrat d'API ni à l'interface) : exécute l'appel par le dispatcher avec `session.actor` = compte auteur
   **le temps de l'appel**, contrôle d'accès de K appliqué à ce compte (mêmes gardes), historique écrit à son nom.
5. **Identifiants imposés** : pendant un rejeu, `newId()` des services du noyau (et de tout service qui crée une entité
   répliquée) prend l'identifiant suivant de `createdIds` ; divergence (plus ou moins d'identifiants consommés) =
   rejeu refusé, conservé, présenté. Jamais accepté d'un appel de l'interface. Valable sur le point **et** sur chaque
   poste.
6. **Horodatage** : le crochet reçoit l'heure du poste ; `hlc` est posé par `sync` (nœud du coffre, `tick`) ; en
   individuel ou non inscrit : aucune capture (`onCapture` absent ou sans effet), comportement actuel inchangé.
7. **Tests exigés au pré-câblage** : capture d'un appel qui crée 2 entités dont une par appel imbriqué ; annulation
   (transaction annulée → rien) ; méthode non captée ; rejeu sous un autre compte (historique à son nom, refus d'accès
   appliqué) ; identifiants imposés ; mode individuel inchangé.

*Écart retenu par la coordination (REP-20260929-0945-K-11, (e))* : un appel de premier niveau peut comporter
**plusieurs transactions** (appels imbriqués, connecteurs, import) ; le pré-câblage signalera au crochet chaque
transaction de l'appel (identifiant de l'opération, méthode, paramètres, compte, rang, identifiants créés dans la
transaction), puis la fin de l'appel (réussi ou non, nombre de transactions). *Proposition de K pour un appel
interrompu entre deux transactions* (à confirmer au point 1) : l'opération est gardée dans la file avec l'état
« interrompue » et ses transactions déjà validées, **jamais envoyée ni rejouée en silence** ; elle est présentée avec
ce qui a été écrit localement ; l'utilisateur choisit de la compléter (nouvel appel, nouvelle opération) ou de la
laisser locale.

*P3-2 — crochet d'autorisation des écritures des services (D3-3, EC-44).*
1. **Forme** : `authorizeWrite(input) → { allowed: true } | { allowed: false; message: string; details }`, appelé par
   les services d'écriture du noyau (`items`, `links`, `proposals`, `phases`, `projects`) **avant** l'écriture, dans la
   transaction, quand l'écriture est faite **au nom d'une opération de service** (connecteur, import, extension,
   assistant) ; jamais pour un appel direct de l'interface (déjà contrôlé par `guardApi`).
2. **Entrée** : `{ operation: 'connector' | 'import' | 'extension' | 'assistant'; operationId: string; accountId: string | null; action: 'create' | 'update' | 'delete' | 'link' | 'propose'; target: { projectId: string | null; typeKey?: string; objectId?: string; subject?: { title; state; fields } } }` : la cible est déjà résolue par le noyau (objet existant, ou objet à créer avec son type et ses valeurs) ; K fournit la décision dans `src/core/access/**`, par la même `decide()` (méthode équivalente : `items.create`, `items.update`, `items.delete`, `links.create`, `proposals.create`).
3. **Compte** : celui qui a **configuré ou lancé** l'opération (porté par l'opération, pas le compte courant du poste
   au moment de l'application) ; compte désactivé → refus.
4. **Refus par objet présenté à l'analyse** (connecteurs, import) : le crochet doit pouvoir être appelé **à blanc**
   (`dryRun`) pendant l'analyse, pour lister les objets refusés avant l'application ; à l'application, un refus
   inattendu annule l'opération entière (jamais une application partielle silencieuse).
5. **Décision simulable** (A3L-9) : une implémentation de test injectable (`setWriteAuthorizer(fn)`, réservée aux
   tests) ; la décision réelle de K la remplace au point 4.
6. **Mode individuel** : crochet sans effet (toujours permis), comportement actuel inchangé.

### ADR-K7 — Audio, transcriptions et conservation en mode équipe (proposée, relance de la mission 3, 2026-09-29 ; EC-52, M3-K-12, R-31 ; corrigée à la relance LK3)

Statut : **option (a) appliquée** comme valeur prudente réversible (REP-20260929-1545-K-12, choix de la coordination) ;
aucune règle de partage des enregistrements n'est décidée ici (décision du propriétaire).

- **Constat** (revue M3-K-12, lu dans le code ; corrigé à la revue LK3-10) : l'état initial du point et `sync.join`
  copiaient l'archive de sauvegarde complète : fichiers gérés (`files/recordings/…` : **audio et captures**) et base
  (**transcriptions** : `recording_transcripts.text`, avec `recording_extractions`). En C3, seuls `core`, `access` et
  `sync` déclarent leur réplication : `recordings` et `meetings` ne sont pas synchronisés après l'état initial (ni
  l'audio, ni les réunions elles-mêmes) ; une conservation appliquée sur un poste (R-31) ne s'appliquait ni au point ni
  aux autres postes, qui gardaient leur copie.
- **Options** :
  - (a) **exclure** l'audio et les transcriptions (dossier `files/recordings` et tables d'enregistrement) de l'état
    initial et de `sync.join` : aucune copie hors du poste qui a enregistré. *Corrigé (LK3-10)* : les réunions ne sont
    **pas** synchronisées en C3 (module `meetings` non déclaré) ; seuls les objets du noyau qui en découlent (actions
    acceptées, par exemple) le sont ;
  - (a′) exclure **l'audio seul** (fichiers et captures) et garder les transcriptions dans la copie : option du
    propriétaire (le texte issu de la voix circule alors) ;
  - (b) **répliquer** l'audio avec la conservation : M déclare la réplication des enregistrements, la conservation
    devient une opération capturée et rejouée sur chaque poste et au point ; le fichier audio suit la synchronisation
    des fichiers (C5) ; exige une règle de partage décidée par le propriétaire (qui voit l'audio d'une réunion) ;
  - (c) garder l'état antérieur avec la limite écrite et présentée ;
  - (d) **filtrer l'état initial par les droits de lecture** du compte qui rejoint (seuls les enregistrements des
    projets qu'il lit) : option du propriétaire ; demande un état initial propre à chaque compte (plus d'archive unique) ;
  - (e) **propager seulement la conservation** (suppression appliquée partout) sans répliquer l'audio : option du
    propriétaire ; ne vaut que si une copie existe ailleurs (donc avec (a′), (b) ou (c)).
- **Appliqué (relance LK3)** : retrait **générique** des tables `stationTables` et des dossiers `stationFileDirs` de
  **tous les modules** (contrat `ReplicationDeclaration`, coordination) : au premier chargement de l'état initial par le
  point (`openPointWorkspace`) et dans `sync.join`, entre la restauration et l'ouverture de l'espace
  (`src/backend/modules/sync/station.ts`, aucune liste codée en dur ; `sync_divergences`, journal et choix du compte
  compris, LK3-7). Clés étrangères contrôlées après le retrait : une table répliquée qui pointerait vers une ligne
  retirée annule tout (erreur de déclaration, message exact). **Effectif pour l'audio dès que la déclaration de M
  (`stationTables` des enregistrements, `stationFileDirs: ['recordings']`) est intégrée** : sur la base de cette
  relance, `recordings` ne déclare encore rien ; le test de K déclare ces données comme M le prévoit
  (`tests/integration/sync-relance-lk3.test.ts`).
- **Recommandation de K** : (a) en C3, puis une option du propriétaire ((a′), (b), (d) ou (e)) après sa décision sur le
  partage et C5. Limite présentée sur l'écran « Point de synchronisation » (note « Limites de la synchronisation »).
- Demande : **K-12** (répondue).
- **Suite (R-35, 2026-09-29)** : le propriétaire laisse le partage au choix de l'utilisateur ; le retrait ci-dessus
  devient la **valeur par défaut** (non partagé). Mise en œuvre du choix : **ADR-K8** (proposée, K-13).
- **Limites écrites (revue LK4-11, LK4-1)** :
  - le retrait de l'audio n'agit qu'avec la déclaration de M (intégrée depuis `bc3f627`) ; sans elle, tout serait copié ;
  - la table `actors` (personnes vues sur le poste), déclarée propre au poste par `core`, est retirée elle aussi : le
    point et le poste qui rejoint ne connaissent que leurs propres acteurs (l'historique garde les noms) ;
  - **un point créé avant cette version garde sa copie** (audio compris) : aucune purge automatique ; pour la retirer,
    arrêter le point, supprimer son dossier `espace` (pas le fichier des jetons) et le redémarrer avec une nouvelle
    archive (les postes rejoignent de nouveau) ;
  - retrait atomique avec la restauration (LK4-1) : restauration dans un dossier de préparation voisin
    (`.<nom>.preparation-pos`), retrait, puis renommage ; un arrêt ou un échec entre deux étapes ne laisse jamais la
    cible avec ces données ; suppressions et renommage avec reprises (fichier verrouillé) ; **non vérifié sous Windows**
    (antivirus, `EBUSY` réel) ;
  - le bouton « Réinscrire ce poste… », le bandeau d'horloge et l'heure d'origine au journal n'ont pas d'e2e (lecture
    du code seulement).
  - verrou persistant au premier démarrage du point ou pendant `sync.join` (LK5-5) : l'audio de l'archive peut rester
    dans le dossier masqué de préparation jusqu'au prochain essai réussi ; il n'est **jamais servi** ; le démarrage (ou
    `sync.join`) est refusé avec un message qui nomme l'étape (restauration, retrait, renommage, nettoyage d'une
    préparation interrompue) et dit « Rien n'a été créé dans le dossier choisi » ; un dossier choisi vide est rendu tel
    quel (LK6-b4) ;
  - `sync.join` (LK6-b1, LK6-4) : un échec jusqu'à l'ouverture de l'espace rejoint rouvre l'espace ouvert auparavant (et
    dit où l'espace rejoint a été créé s'il n'a pas pu être ouvert) ; un échec de la réouverture elle-même est dit, jamais
    absorbé (non testé : difficile à provoquer) ; un échec de l'inscription laisse l'espace rejoint ouvert, non inscrit,
    et le message le dit ;
  - **copies d'un même espace sur un poste (LK6-1, choix réversible, à revoir)** : chaque copie a son identifiant (tiré à
    l'ouverture, lié à son dossier, `sync_state`), donc **son jeton et son nœud** dans le coffre ; `sync.forget` dans une
    copie ne touche pas l'autre. Conséquence : **déplacer ou renommer le dossier d'un espace inscrit** en fait une autre
    copie : jeton à saisir de nouveau, inscription à refaire, opérations en attente passées « ancien nœud »
    (renvoyables). Les inscriptions faites avant cette version (clés sans identifiant de copie) sont à refaire.

### ADR-K8 — Partage de l'audio et des transcriptions au choix de l'utilisateur (proposée, révision 3 du 2026-09-30 ; R-35, EC-52, `UC42.partage-enregistrements`)

Statut : **proposée, révision 3, à revoir par la coordination (K-14) ; aucun code de partage avant cette revue.**
Révision 1 (`24c210d`) : revue « à reprendre » (`revues/2026-09-30-revue-ADR-K8.md`, ADK8-1 à ADK8-16) ; révision 2
(`f9717ef`) : mécanisme (b3) ; **révision 3 : conçue selon les choix du propriétaire** (REP-20260929-2215-R-35 et
REP-20260930-1255-R-35, décisions confirmées), sans plus décrire d'options. Ce qui suit, hors de ces décisions, est une
**proposition technique réversible de K**. La partie de M (écrans, contenu de la copie, réglage d'espace, conservation,
accords, méthodes, événements, citation) est rédigée par M dans sa fiche ; les deux parties forment l'ADR commune.
Recommandation de la coordination rappelée : faire valider Q2, Q4 et Q5 par le délégué à la protection des données du
propriétaire avant toute mise en service.

**(a) Décisions appliquées (propriétaire)**

| Sujet | Décision | Conception |
|---|---|---|
| Défaut | non partagé | aucun partage sans les deux gestes ci-dessous ; retrait K-12 inchangé |
| Qui choisit (Q1) | le responsable **autorise**, puis **la personne qui a enregistré choisit** à chaque réunion | `recordingShares.setAuthorization` (administration de l'espace) ; `recordingShares.publish` (compte **auteur** de l'enregistrement seulement) |
| Portée de l'autorisation (Q1) | paramétrable : **à venir**, **anciens**, **un enregistrement choisi** (combinables, interprétation de la coordination) | réglage répliqué de M : `future` (enregistrements créés après la date de l'autorisation), `past` (créés avant), liste d'enregistrements choisis ; un partage n'est admis que si l'une des portées actives couvre l'enregistrement ; retirer une portée arrête les **nouveaux** partages qu'elle couvrait et **signale** les partages existants à l'auteur et au responsable |
| Arrêter, faire supprimer partout (Q1) | **l'auteur ou le responsable** | `stop` et `purge` : compte auteur du partage, ou capacité d'administration de l'espace |
| Qui reçoit (Q2) | **seulement les comptes qui lisent le projet** de la réunion ; perte du droit : **copie retirée du poste, annoncé** ; reprise du droit : copie renvoyée | texte servi par le point au moment de la demande, après décision d'accès ((b) point 3) |
| Citation (Q3) | reste sur le poste de l'auteur ; les autres voient la mention « issue d'un enregistrement non partagé » | citation rangée dans une table propre au poste dès l'extraction (M) ; la proposition répliquée ne porte que la mention |
| Historique (Q3) | lignes des enregistrements **retirées de l'historique commun** | `stationEventActions` retirées de l'état initial ; aucune nouvelle ligne répliquée (méthodes non captées) |
| Arrêt (Q4) | **deux choix** : « Arrêter » (copies gardées, signalées) ; « Arrêter et faire supprimer les copies reçues » (chaque poste prévenu, suppression à la reconnexion) | `stop` ; `purge` |
| Retrait d'accord (Q5) | plus de nouveau partage ; copies signalées « accord retiré » ; suppression partout **proposée** à l'auteur | `recordingShares.flagConsentWithdrawn`, émis depuis la file durable ((b) point 4) ; `publish` refusé à l'origine pour cet enregistrement |

**(b) Mécanisme (b3) : métadonnées dans le journal, texte hors du journal**
1. **Opérations captées sans texte** : espace de méthodes de M **distinct** de `recordings.*` (qui reste non capté) :
   `recordingShares.setAuthorization`, `publish`, `stop`, `purge`, `flagConsentWithdrawn`. Paramètres : métadonnées
   seulement (identifiant du partage, projet, titre et date de la réunion, auteur, date de création de
   l'enregistrement, sorte `transcript` — `audio` après C5 —, version, taille, `text_sha256`, règle de conservation).
   Table **répliquée** des métadonnées (M), sans clé étrangère vers les tables propres au poste. **Aucun texte dans
   `sync_ops.params` ni dans `sync_authority_log`** (ADK8-1). Contrôles au rejeu (point et postes) : `publish` — compte
   = auteur déclaré, portée d'autorisation active couvrant la date ou l'identifiant, pas d'« accord retiré » ;
   `stop`/`purge` — auteur du partage ou administration. **Limite** : l'enregistrement (donnée propre au poste) n'existe
   qu'à l'origine ; le point se fie à l'origine pour l'auteur et la date déclarés (le compte, lui, est authentifié par
   le jeton).
2. **Canal du texte (K)**, routes du protocole : `PUT /v1/contents/<partage>` (dépôt par l'auteur, après application
   de `publish` ; empreinte et taille vérifiées ; rangé **hors de l'espace du point**, dans son dossier de données :
   jamais dans `/v1/snapshot` ni dans une sauvegarde de l'espace du point) ; `GET /v1/contents/<partage>` (servi
   **seulement** si le partage est actif et si le compte du jeton **lit le projet** au moment de la demande, décision
   d'accès du point ; sinon 403 droit, 410 arrêté ou supprimé ; chaque remise tracée : compte, nœud, heure) ; à
   l'application de `stop` ou `purge`, le texte est supprimé du point dans la transaction du rejeu.
3. **Réception et droit de lecture (Q2)** : à chaque synchronisation, le poste demande les contenus des partages actifs
   qu'il n'a pas (compte du jeton) ; texte rangé dans une **table propre au poste** (M), empreinte vérifiée. Pour chaque
   copie détenue, le poste redemande l'état au point (`HEAD /v1/contents/<partage>`, sans texte) : **403 → copie
   retirée du poste et annoncée** (« copie retirée : droit de lecture perdu sur le projet … ») ; **410 après `purge` →
   copie supprimée et annoncée** ; **410 après `stop` → copie gardée et signalée** « partage arrêté par … le … ». Reprise
   du droit : la demande suivante renvoie la copie. Limite : sur un poste, le texte reçu appartient au compte du jeton ;
   un autre compte choisi localement n'est filtré que par l'API (choix de compte non authentifié localement, limite déjà
   écrite).
4. **File durable (M) → opérations (K)** : table propre au poste où M dépose les opérations qui naissent hors d'un
   appel ou d'une méthode non captée (conservation automatique à l'ouverture, purge manuelle, retrait d'accord →
   `flagConsentWithdrawn`) ; `sync` transforme chaque élément en opération captée **dans la même transaction** que son
   retrait de la file ; jamais « ancien nœud » sans le dire (réinscription : présentée, renvoyable).
5. **Copie autonome (ADK8-4)** : rattachée au **projet** (droits : écriture pour l'auteur, lecture pour recevoir) ;
   porte le titre et la date de la réunion ; rattachée à la réunion quand elle existe sur le poste.
6. **Conservation (R-31, ADK8-3)** : la copie porte sa règle (sorte, durée, justification, échéance) ; la purge à
   l'origine émet `purge` par la file ; le point et tout poste qui détient la capacité de conservation l'appliquent
   aux copies orphelines (poste d'origine perdu, jeton révoqué), avec aperçu et trace, automatiquement seulement si le
   responsable l'active.
7. **Ajout de contrat** : remplacé par le lot de contrat publié par la coordination — `docs/CONTRACTS.md` §9 (règles 1
   à 13, part de K au §9.3, ordre au §9.6 ; `ReplicationDeclaration.sharedContent`, `managedFiles`,
   `stationEventKinds`, `ModuleContext.files`, `ReplayRequest.source`), qui fait foi (LIV-20261002-1135-K).
   `sync` lit ces déclarations génériquement ; aucun nom de M n'est codé dans K.

**(c) Citation et historique (Q3, ADK8-9)** : la citation est rangée **dès l'extraction** dans une table propre au
poste (M) ; la proposition répliquée ne porte que la mention « issue d'un enregistrement non partagé » (proposition de
K : même mention sans texte quand la transcription est partagée, avec le renvoi vers la copie ; le texte ne voyage que
par le canal) ; propositions déjà faites : **migration sur le poste d'origine avant l'archive**, jamais un filtre à
l'état initial (concordance). Lignes d'historique des enregistrements : retirées de l'état initial par
`stationEventActions` ; les opérations `recordingShares.*` ne portent pas de texte. Réplication des actions extraites
après l'inscription : **EC-54** (M responsable, K consulté), hors de cette ADR.

**(d) Audio et C5 (ADK8-13)** : désactivé et dit à l'écran jusqu'à C5 ; ensuite même canal (dépôt, service selon les
droits, suppression à l'arrêt et à la purge), toutes versions purgées, sauvegardes du point couvertes ou limite écrite.

**(e) Écran de l'auteur (ADK8-5, ADK8-8)** : avant de partager : destinataires de la notice, profil et adresse du
point, nombre de comptes qui lisent le projet ; état déduit de l'opération (« demandé, pas encore au point »,
« partagé le … », « refusé : motif ») ; avant d'arrêter : nombre de remises tracées et les **deux choix** (Q4) ; après
un retrait d'accord : « accord retiré » et proposition de suppression partout (Q5).

**(f) Chemins (ADK8-6)**

| Chemin | Comportement | Test |
|---|---|---|
| Espace existant | rien n'est partagé sans autorisation **et** choix de l'auteur | autorisation absente → refus ; autorisation sans choix → rien |
| Mode individuel | méthodes réservées au mode équipe ; aucune ligne avant le passage en équipe | refus ; état initial sans copie |
| Espace rejoint | métadonnées par `sync.join` ; texte demandé ensuite, selon les droits | aucun octet avant la demande ; avec et sans droit |
| Espace restauré | contenus des partages arrêtés par `purge` supprimés à l'ouverture et à la synchronisation (annoncé) ; comme nouvel état initial, contenus retirés (K-12) | ancienne sauvegarde après `stop` et après `purge` |
| Réinscription | opérations de partage, d'arrêt, de purge : « ancien nœud », présentées, renvoyables ; file rejouée | réinscription intercalée ; poste non inscrit |
| Erreur | refus, taille dépassée (refusée **avant** l'envoi), poste non inscrit : jamais affiché « partagé » | chaque cas |

**(g) Contenu de la copie (ADK8-12)** : version de la transcription au moment du partage (segments : choix de M) ; une
nouvelle version n'est jamais envoyée d'elle-même (l'auteur la partage ; le partage précédent est arrêté) ; taille
maximale vérifiée avant l'envoi ; `text_sha256` vérifiée au dépôt et à la réception ; présentée « partagée par X le … ».

**(h) Limites écrites** : l'enregistrement d'une personne **absente ou partie ne peut être partagé par personne
d'autre** (Q1 : seul l'auteur partage ; le responsable peut seulement arrêter ou faire supprimer) ; une copie déjà
recopiée hors de Project OS (export, copier-coller) ne peut pas être rattrapée (dit à l'écran) ; une sauvegarde de poste
contient les copies reçues et la conservation n'atteint pas les archives déjà faites (ADK8-15) ; le point se fie à
l'origine pour l'auteur et la date d'un enregistrement ((b) point 1) ; l'audio attend C5.

**(i) Tests (REP-20260930-1255-R-35, ADK8-11)** : autorisation absente → partage refusé ; portées « à venir »,
« anciens », « un enregistrement » (chacune seule et combinées ; retrait d'une portée) ; seul l'auteur partage (autre
compte, même administrateur → refusé) ; arrêt et suppression par l'auteur **ou** le responsable (autre compte →
refusé) ; copie servie aux seuls lecteurs du projet (recherche brute des octets sur le disque d'un non-lecteur : aucun) ;
perte du droit → copie retirée du poste et annoncée ; reprise du droit → copie renvoyée ; proposition avec la mention
et sans citation sur les autres postes ; lignes d'historique des enregistrements absentes de l'historique commun (point
et poste qui rejoint) ; deux choix d'arrêt (« Arrêter » : copies gardées et signalées ; « Arrêter et faire supprimer » :
copies supprimées) ; poste hors ligne pendant la suppression → supprimée à la reconnexion ; retrait d'accord → plus de
nouveau partage, copies signalées, proposition de suppression à l'auteur ; octets du texte absents du point et de
l'origine (journaux compris) après l'arrêt et après la purge ; `GET /v1/ops?after=0` et `/v1/contents` par un autre
compte ; poste qui rejoint après l'arrêt ; conservation automatique à l'ouverture ; réinscription ; mode individuel ;
restauration ; taille maximale ; nouveau partage après un arrêt ; réunion créée après l'inscription ; mutations sur la
purge et sur le contrôle de lecture ; **e2e sur deux postes avec un vrai processus de point**.

**(j) Responsabilités (ADK8-10)** : ligne `UC42.partage-enregistrements` à découper au moment du code (coordination) :
K — lecture générique de la déclaration, canal du texte, file d'émission, point, journaux, retrait à la perte du droit,
tests d'assemblage ; M — tables, méthodes `recordingShares.*`, réglage d'autorisation, citation, file, écrans,
conservation, accords.

**Révision 4 (vague 7, 2026-09-30, alignée le 2026-09-30 vers 18:45Z) — alignement avec M** (revue
`2026-09-30-revue-ADR-K8-r3.md`, ADK9-1, ADK9-2, ADK9-8, ADK9-9 ; conception seulement, aucun code de partage).
Répartition retenue : **noms de M** (M possède méthodes et tables), **forme de contrat de K** (file lue par `sync`).
**Table d'alignement reproduite à l'identique de la fiche de M** (`docs/chantiers/M-fournisseurs.md`, branche
`claude/chantier-m-fournisseurs`, `7574d01`) ; elle remplace la table que K avait écrite (`recordingsTeam.*`,
abandonné par M et par K) :

### Table d'alignement (à reproduire à l'identique dans la fiche de K, ADK9-1)

| Élément | Nom retenu | Forme, droits, répliqué ou propre au poste |
|---|---|---|
| Espace de méthodes | `recordingShares.*` (distinct de `recordings.*`, qui reste non capté) | nouvelle clé de l'index de l'API et nouveau fichier de contrat attribué à M, préparés par la coordination (ADK9-3) ; précisions d'accès au catalogue de K |
| Autoriser (Q1) | `recordingShares.setAuthorization { future: bool, past: bool }` | administration de l'espace ; ligne unique répliquée `recording_share_authorizations` (future, past, date d'effet de chaque portée, compte, date) |
| Demander / accorder un enregistrement choisi | `recordingShares.requestGrant { recordingId, projectId, meetingTitle, meetingDate }` ; `recordingShares.decideGrant { grantId, accepted }` | demande : auteur du partage (compte, ADK9-4) ; décision : administration ; table répliquée `recording_share_grants` (sans texte) |
| Partager (Q1) | `recordingShares.publish { shareId, recordingId, projectId, kind: 'transcript', version, sizeBytes, textSha256, meetingTitle, meetingDate, recordingCreatedAt, authorAccountId, retention }` | compte = auteur déclaré (`created_by_account_id`, ADK9-4) ; une portée active couvre l'enregistrement ; pas d'« accord retiré » ; ligne répliquée `recording_shares` (métadonnées seulement) |
| Mettre à jour | nouveau `publish`, puis `stop` de l'ancien partage (forme de K) | l'écran le fait en un geste (« partager la nouvelle version ») |
| Arrêter (Q4) | `recordingShares.stop { shareId }` ; `recordingShares.stopAsManager { shareId }` | `stop` : écriture sur le projet, le gestionnaire vérifie « auteur » ; `stopAsManager` : administration (ADK9-10) ; copies gardées et signalées |
| Faire supprimer partout (Q4) | `recordingShares.purge { shareId }` ; `recordingShares.purgeAsManager { shareId }` | mêmes droits ; copies supprimées, poste hors ligne à la reconnexion |
| Retrait d'accord (Q5) | `recordingShares.flagConsentWithdrawn { shareId }` | émis depuis la file ; admis au rejeu pour l'auteur déclaré de la ligne (ADK9-9) |
| Copie échue (R-31) | `recordingShares.retire { shareId }` | admis au rejeu, quel que soit le compte, **seulement** quand l'échéance portée par la ligne répliquée est atteinte (ADK9-7) |
| Publier les actions extraites (EC-54) | `recordingShares.publishProposals { … }` | droit de proposer sur le type visé ; voir EC-54 |
| Contenus reçus ou publiés | `recording_share_contents` (share_id, project_id, author_account_id, kind, sha256, size, content, received_at, state) | **propre au poste** ; `sharedContent.contentTable` |
| File durable | `recording_share_outbox` (id, method, params, account_id, account_name, created_at) | **propre au poste** ; `sharedContent.outboxTable` ; méthodes admises : `flagConsentWithdrawn`, `purge`, `retire` (`outboxMethods`, ADK9-9) |
| Citation (Q3) | `recording_excerpts` (proposal_id, excerpt, recording_id, created_at) | **propre au poste**, dans tous les modes (ADK9-6) |
| Contrat | `ReplicationDeclaration.sharedContent` de K, corrigé par ADK9-2 (méthodes en listes pour `stop`/`purge`, `outboxMethods`) | décidé et écrit par la coordination seule |

Divergences de la révision précédente de M abandonnées : `recordingsTeam.*`, `recording_share_policy`,
`recording_received_copies`, `recording_share_retractions`, `ctx.capture.enqueue` et le geste « mettre à jour la copie ».

### Partie de M (écrans, tables, conservation, identité, citation)

**Écart restant, noté par K** : la borne de taille. M écrit « refus avant l'envoi au-delà de la limite du canal de K
(aujourd'hui 64 Kio…), valeur lue dans le contrat commun ». K fixe cette valeur dans le contrat commun :
`SHARED_CONTENT_MAX_BYTES` (`src/core/sync/protocol.ts`, 4 Mio), avec une route `/v1/contents` bornée à part des 64 Kio
des autres routes (ADK9-8). M lit la constante ; aucune autre divergence connue de K. Les deux fiches concordent pour le
reste : la coordination peut publier le lot de contrat unique. *(2026-09-30T21:30Z, MC11-K-8 : la coordination a
désigné cette table, telle qu'à `b30795c` (`recordingShares.*`), comme celle qui fait foi ; M la reprend ; elle n'est plus
changée ici sans accord de M et de la coordination.)*

**Réponses du point sur `/v1/contents` et action du poste (ADK9-8)** : codes d'erreur propres ; taille bornée par
une seule constante `SHARED_CONTENT_MAX_BYTES` (`src/core/sync/protocol.ts`, K), employée par la vérification de M avant
l'envoi et par le serveur (route à part de la borne de 64 Kio).

| Réponse | Action du poste |
|---|---|
| 404 `unknown_content` (droit de lecture perdu, ou contenu inconnu : la route ne les distingue pas) | copie retirée, annonce « contenu plus disponible pour ce compte » (MC12-K-6) |
| compte désactivé (403) | copie retirée, annonce exacte |
| jeton refusé (403 « Jeton refusé ») | copies **masquées** jusqu'à un jeton valable, annonce exacte (jamais retirées pour cette cause : un nouveau jeton révoque l'ancien) |
| `share_stopped` (410) | copie gardée, signalée « partage arrêté » |
| `share_purged` (410) | copie supprimée, annonce |
| 5xx, réseau coupé | inchangée, nouvel essai à la synchronisation suivante |

Limite : le retrait se fait à la prochaine synchronisation ; un poste qui ne se reconnecte plus garde sa copie (le
chiffrement local, ADR-K5, n'est pas fait).

Note (2026-09-30, MC11-K-6, puis MC12-K-6) : la route `/v1/contents` répond `404 unknown_content` pour un contenu dont
aucun projet n'est lisible par le compte (existence non révélée). Choix de la coordination (MC12-K-6, réversible, à
revoir) : la table suit la route réelle, « 404 → copie retirée » (ligne mise à jour le 2026-09-30T23:30Z ; l'ancienne
ligne « `no_read_access` (403) » et la ligne « `unknown_share` (404) → copie masquée » sont remplacées). M la reprend à
l'identique.

**File des opérations nées hors d'un appel (ADK9-9)** : pour chaque élément, `sync` appose le **compte du jeton**,
valide les paramètres par les schémas de l'API, n'accepte que les méthodes déclarées dans `outboxMethods`, et présente
sans l'envoyer tout élément refusé. Droits au rejeu : `retire` admis quel que soit le compte quand l'échéance portée par
la ligne répliquée est atteinte ; `flagConsentWithdrawn` admis pour l'auteur déclaré de la ligne. Tests : ouverture
qui applique la conservation puis synchronisation ; réinscription intercalée ; poste non inscrit ; méthode non déclarée
dans la file.

### ADR-K9 — Conflits de synchronisation (C4) (proposée et appliquée, vague 7, 2026-09-30 ; R-40)

Statut : **choix techniques réversibles de K** (règle R-42 : « choix réversible, à revoir »), dans le cadre de
`COLLABORATION.md` §6 et d'ADR-0013 ; aucune décision du propriétaire n'est prise ici.

- **Où se décide un conflit** : **au point**, seul arbitre de l'ordre (ADR-K3). Une opération porte désormais, en plus
  de ses révisions de base, les **changements** que son auteur a faits (clé, valeur avant, valeur après), lus dans
  l'événement d'historique écrit dans la même transaction (`sync_ops.changes`, migration `sync.0005_conflicts`).
- **Modification d'un objet déjà modifié ailleurs** (`items.update`, révision dépassée) : le point compare, clé par
  clé (titre, phase, champs **fournis par l'auteur**), la valeur actuelle à la valeur de base :
  - aucune clé touchée des deux côtés → **fusion automatique** : l'opération est rejouée, réduite aux clés changées,
    sur la révision actuelle ; tracée au journal du point (« fusion automatique ») et distribuée réduite ;
  - une clé changée des deux côtés avec des valeurs différentes → **conflit `same-field`** : refus avec les trois
    valeurs (base, sienne, celle du point) ; rien n'est appliqué au point ;
  - une clé changée des deux côtés vers la même valeur → pas de conflit.
- **Transition devenue invalide** (`items.transition`, révision dépassée) : rejouée sur la révision actuelle si l'état de
  départ n'a pas changé ; sinon, ou si le workflow la refuse, **conflit `transition-invalid`** avec sa cause.
- **Suppression d'un côté, modification de l'autre** : modification d'un objet supprimé au point, ou suppression d'un
  objet modifié depuis la lecture → **conflit `deleted-modified`** (restauration possible).
- **Droit retiré pendant un travail hors ligne** : refus du rejeu `FORBIDDEN` → **conflit `right-removed`** (garder la
  décision du point seulement).
- **Code de projet en double** : **conflit `project-code`**, arbitrage par un nouveau code saisi (renvoi de la création).
- **Références lisibles** : les écarts déjà détectés (M3-K-1) sont présentés comme **conflits `reference`** (information,
  « garder celle du point » les acquitte) ; la numérotation définitive reste la question ouverte de l'ADR-K4.
- **Versions de documents** : non synchronisées en C3 (modules non déclarés) : **limite écrite**, sorte
  `document-version` réservée pour C5.
- **Réalignement à la réception** : l'état du point fait foi. Une opération reçue que le poste ne peut pas appliquer à
  cause de sa propre écriture non retenue (révision dépassée, objet supprimé ici seulement) est rejouée sur la révision
  locale (après restauration locale si besoin) : le poste rejoint l'état du point ; sa propre valeur reste dans le
  conflit.
- **Corrections de la revue du moment C (MC10-K-1 à K-4)** : la concurrence est détectée sur l'**objet touché**,
  quelle que soit la méthode (objets écrits par chaque opération appliquée, lus dans ses événements : `proposals.accept`
  compris ; migration `sync.0006_conflict_memory`) ; un conflit présente **toute** l'opération (clés en conflit et
  autres clés changées), jamais une moitié appliquée en silence ; l'issue d'un refus (conflit compris) est mémorisée au
  point et rendue à l'identique à une reprise (doublon) ; « garder celle du point » n'est offert que s'il réaligne ce
  poste : pour un droit retiré, un écart de référence, un code en double ou une version de document, le choix est
  « prendre acte » (la valeur de ce poste y reste, non synchronisée, et c'est dit).
- **Arbitrage** (`sync.resolveConflict`, écran « Conflits » de la page du point) : « garder la mienne » (nouvelle écriture
  sur l'état actuel, envoyée à la synchronisation suivante : les deux valeurs restent dans l'historique), « garder celle
  du point » (ce poste est réaligné, pour **toutes** les clés du conflit, par écritures locales non envoyées ; une clé
  changée ici depuis le constat est gardée ; revue MC11-K-1), « saisir » (valeurs choisies). Tracé (qui, quand,
  choix). Seuls les conflits du compte choisi sont présentés (plus les écarts de références, visibles de tous sur le
  poste). Chaque écriture d'arbitrage passe par les contrôles d'accès de l'objet visé.
- **Refus dû à une opération précédente refusée du même poste (revues MC11-K-2, MC12-K-1, MC12-K-4)** : le motif de
  l'origine est repris. Droit retiré → refus « droit retiré » (le conflit « droit retiré » de l'origine se prend en
  acte). Révision dépassée → une proposition de modification acceptée hors ligne est présentée comme un conflit
  `same-field` (valeurs de ce poste non appliquées, valeurs du point : les faits seulement) ou `transition-invalid`.
  Autre → motif réel.
- **Proposition reçue sur un objet dont la révision locale est décalée (revue MC12-K-2)** : la création d'une
  proposition de modification ou de transition déjà acceptée par le point, refusée ici pour révision de base dépassée,
  est rejouée sur la révision locale ; son acceptation, reçue ensuite, s'applique ici. Choix réversible, à revoir : la
  révision locale n'est pas recopiée de celle du point (compteur propre au poste, table du noyau) ; le rejeu s'adapte.
- **« Garder celle du point » sans droit d'écriture (revues MC12-K-3, MC13-K-3)** : si le compte choisi n'écrit plus
  dans le projet (refus `FORBIDDEN` seulement ; toute autre erreur est rendue telle quelle), et s'il lit encore l'objet,
  l'écriture locale de réalignement est rejouée comme la réception, jamais envoyée. Règle en vigueur (EC-56 fermé,
  MC31) : le contrôle d'accès du rejeu se fait sous le compte auteur de la **dernière opération reçue du point** qui a
  touché l'objet (journal de réception `sync_received_entities`, migration `sync.0007`, propre au poste ; un
  réalignement n'y figure jamais) ; l'historique inscrit comme auteur le compte qui arbitre (`actorId`/`actorName`,
  EC-56), avec la mention « réalignement sur le point (sans droit d'écriture) » ; colonnes d'auteur du contenu
  inchangées. Limites : objet reçu avant `sync.0007`, ou dernier auteur reçu sans droit (un plus ancien en aurait) :
  « prendre acte » seulement (MC31-K-5, `COLLABORATION.md` §5.1). « Prendre acte » est offert pour toutes les sortes de
  conflits : aucun conflit sans issue. Choix réversible, à revoir.
- **Propositions émises depuis un poste (revue MC13-K-1)** : au point, une `proposals.create` (modification ou
  transition) suit la même référence causale que les écritures directes : si aucune opération d'un autre nœud n'a
  touché l'objet depuis la base du poste (`baseSeq`), sa `baseRev` (révision locale, décalée après un refus ou un
  arbitrage) est réécrite à la révision du point ; sinon, refus pour révision dépassée, inscrit au journal du poste.
- **Un seul conflit par clé divergente (revue MC14-K-1)** : une clé déjà présentée par un conflit ouvert de même
  sorte sur le même objet y est rattachée (valeur du point mise à jour) ; à l'arbitrage d'un conflit, ses clés sont
  retirées des autres conflits ouverts sur l'objet, et un conflit vidé est clos avec le même choix.
- **Décision d'une proposition (revue MC14-K-2, QA-07 ; sorte `proposal-decision`)** : une acceptation ou un rejet
  reçu que ce poste ne peut pas rejouer est enregistré tel que le point l'a pris (jamais « en attente », donc jamais
  rejetable ici) ; un rejet local contraire est remis en attente puis l'acceptation rejouée ; une décision contraire de
  ce poste est présentée (« prendre acte »). Au point, une acceptation ou un rejet d'une proposition déjà décidée en
  sens contraire est présenté (valeurs acceptées contre valeurs du point, ou écart de décision). Écriture directe de
  la décision dans `proposals` : choix réversible, à revoir (demande K-15).
- **Effet d'une décision de proposition (revues MC15-K-1, MC15-K-2)** : au point, une acceptation refusée (proposition
  déjà décidée, dans le même sens ou non) présente l'effet resté sur le poste — valeurs (modification, y compris un
  autre contenu accepté ailleurs), statut (`transition-invalid`), objet créé ici seulement (`deleted-modified`, clé
  `exists` : « garder celle du point » le retire ici, ou prendre acte) ; sur le poste, une acceptation reçue non
  rejouable présente de même son effet, y compris quand ce poste l'a aussi acceptée (objet créé au point absent d'ici :
  prendre acte). Décision reçue inscrite à l'historique (« décision reçue du point », MC15-K-4).
- **Regroupement (MC15-K-3, MC15-K-5, MC15-K-8)** : la valeur « au point » d'un conflit né d'un refus à l'envoi (état le
  plus récent du point) n'est pas remplacée par celle d'une opération reçue ; le message est complété, jamais perdu ; un
  nouveau conflit ne cite que ses clés ; à l'arbitrage, seuls les conflits du compte qui arbitre et ceux sans compte
  sont clos avec lui.
- **Refus reformulé (MC16-K-1)** : seul un refus `CONFLICT` d'une acceptation ou d'un rejet d'une proposition
  **réellement déjà décidée au point** reçoit le message « Proposition déjà décidée au point… » ; tout autre refus (droit
  retiré `FORBIDDEN`, transition bloquée, proposition périmée encore en attente) garde son code et son message exacts.
- **Retour au statut du point interdit par le workflow (MC16-K-4)** : limite écrite — « garder celle du point » échoue
  avec un message exact (« Le workflow ne permet pas de revenir ici au statut du point… ») ; seul « prendre acte » reste.
- **Objets du point absents d'un poste (MC16-K-8)** : dits à chaque synchronisation tant qu'ils manquent (« N objet(s) du
  point absent(s) de ce poste »), même après « prendre acte » ; à terme, recopier l'objet du point (non fait).
- **Décision d'une proposition venue du point : méthodes du noyau de R (K-15, MC18-K-6)** : `recordReplicatedDecision`
  (statut, auteur et heure du point, `decision_operation` = identifiant de l'opération du point, historique écrit par
  `session.record()` au nom du décideur du point, `recordedAs`) et `resetReplicatedDecision` remplacent les écritures
  directes de K dans `proposals` et `events` (supprimées). Une décision du point de même statut qu'une décision déjà
  prise ici (autre opération) ne remplace rien (MC18-R-2).
- **Acceptation faite hors ligne, refusée par le point (choix de la coordination MC18-K-1, réversible)** : la proposition
  est remise « en attente » sur ce poste (`resetReplicatedDecision`), dit au compte rendu de la synchronisation ; son
  effet resté ici est présenté par le conflit ; une décision du point reçue ensuite est enregistrée ou rejouée. L'écart
  de statut d'un objet que le workflow de ce poste interdit de réaligner reste une limite, **dite à chaque
  synchronisation tant qu'il dure** (« N objet(s) au statut différent de celui du point »), même après « prendre acte ».
- **Relance LK15 (MC19-K-1 à K-6)** : une décision du point de même statut qu'ici est portée par la méthode de R
  (`decision_operation`, rien remplacé) ; une proposition dont la décision vient du point n'est jamais remise en attente
  (poste partagé : acceptation d'un autre compte envoyée plus tard) ; remise en attente écrite dans la transaction du
  refus. Acceptation refusée pour droit retiré : son effet (valeurs, statut, objet créé ici seul) est présenté par le
  point, et le motif « droit retiré » par le poste. Écart de statut comparé au dernier statut connu du point (noté à
  chaque transition reçue, ou constaté par un conflit) : l'alerte s'éteint quand le point rejoint ce poste. « Garder la
  mienne » d'un statut déjà atteint envoie le passage avec un commentaire (celui de l'opération d'origine, sinon un texte
  d'arbitrage) ; le passage est évalué sur ce poste comme au point (transition prévue, ses conditions sur les valeurs
  actuelles, règles du type, MC21-K-3) : non permis → refus des faits, rien renvoyé. Reprise d'une opération du point
  déjà enregistrée : rien d'ajouté. Messages avec les libellés des statuts (MC20-K-3, MC21-K-5).
- **Graphe des dépendances (MC19-K-8, choix de la coordination, réversible)** : en mode équipe, un objet d'un projet que
  le compte ne peut pas lire est masqué dans `portfolio.dependencies` (« élément d'un projet non accessible », projet
  « projet non accessible », conflits neutres ; statut du projet et indicateur « supprimé » neutres, prédicat
  `isMaskedEnd` pour l'onglet et l'export, MC20-K-2) par le filtre des résultats ; l'export `.vsdx` lit les dépendances
  par un appel imbriqué de l'API, donc masqué de même (K-17 close). **Règle de la coordination, forme définitive (MC24-K-1,
  LIV-20261001-2130-K, choix réversible ; remplace celles de MC21 et MC23)** : une extrémité est en clair seulement si
  (a) le compte peut lire **cet objet** (décision de `items.get`), ou (b) le compte peut lire **le projet de l'objet**
  (décision de `projects.get`), ou (c) le compte a « Lire les dépendances » attribué **sans condition** et **sur ce
  projet précisément** (portée de projet). La règle ne dépend pas du projet demandé : l'onglet d'un projet et le
  portefeuille entier masquent les mêmes objets. Testé (réponse et fichier) : une permission sur tout l'espace (KL6,
  KM2, KM2s), une permission sous condition (KN6, KN6c, KN4), la lecture d'un type ou d'un objet (KM3, KM3t, KN7, KN1)
  ne lèvent pas le masque des autres objets ; ce sont les cas essayés, pas une preuve de toutes les combinaisons.
  Limites : sur un lien à extrémité masquée restent les identifiants opaques (objet, projet, projet du lien), la date
  de création du lien, l'indicateur « entre projets », le nombre et le genre des conflits (contrat de la coordination, non affichés, MC21-K-4, MC23-K-4).
- **« Garder la mienne » d'un statut déjà atteint ici (MC18-K-3, MC21-K-3)** : passage évalué comme au point (workflow,
  conditions, règles) ; non permis → refus des faits (« … le point n'admet pas ce passage depuis « X » : <raison>. Prenez
  acte, ou gardez celle du point. ») ; permis → envoyé au point seul, avec un commentaire (rien à écrire ici).
- **Objet du point absent, supprimé puis restauré au point (MC18-K-4)** : repère propre au poste, le conflit d'origine
  n'est jamais réécrit ; restauré au point, l'objet est de nouveau dit absent tant qu'il manque.
- **Refus d'une décision de proposition (MC17-K-1, MC17-K-2)** : un refus « transition bloquée » d'une acceptation
  présente le statut réel (objet visé, statut accepté ici contre statut du point, projet) ; « garder celle du point »
  réaligne ou, si le workflow l'interdit ici, refuse avec un message exact (jamais un « ok » sans effet). Une
  acceptation hors ligne d'une proposition devenue périmée au point (encore en attente) présente son effet (valeurs
  acceptées ici contre valeurs du point), son message d'origine gardé. Limite : le statut de la proposition reste
  « acceptée » ici et « en attente » au point jusqu'à une décision prise au point (alors reçue et appliquée ici).
- **Réponse du point illisible (MC17-K-3)** : dite avec sa cause (« Réponse du point illisible à l'envoi (…) : versions
  différentes du point et de ce poste ? »), jamais « Synchronisation interrompue. » seule.
- **Objet du point supprimé ensuite au point (MC17-K-4)** : n'est plus compté « absent de ce poste » (état concordant).
- **Version du protocole (MC15-K-7)** : `project-os-sync/1` inchangé ; un conflit d'une sorte inconnue du poste est
  ignoré à l'analyse (refus et message gardés au journal), jamais une erreur qui interromprait la synchronisation.
  Choix réversible, à revoir (postes et point supposés de même version ; sinon version du protocole à augmenter).
- **Proposition émise refusée pour concurrence réelle (MC14-K-5)** : refus inscrit au journal du poste (« refusée par
  le point ») ; pas de conflit (la proposition, périmée, se refait).
- **Acceptation reçue d'une proposition périmée ici (revue MC13-K-2)** : objet modifié sur ce poste depuis la
  réception de la proposition ; l'acceptation reste « reçue non appliquée » mais un conflit est présenté (valeurs du
  point, contenu de la proposition et modifications de l'acceptation, contre valeurs d'ici ; statut pour une
  transition), visible de tous les comptes du poste ; « garder celle du point » réaligne, « garder la mienne » envoie.
- **Objets touchés d'une opération (revue MC11-K-7)** : ceux de **toutes** ses transactions sont fusionnés au journal du
  point (et non seulement ceux de la première).

### ADR-K10 — Changement de point et sortie d'un poste (C7 (d), (e)) (appliquée, vague 7, 2026-09-30 ; choix réversibles, à revoir)

**Écrans (LIV-20261002-0940-K, attribués à K par la coordination, R-42)** : section « Point déménagé » et « Sortie de ce
poste » de la page « Point de synchronisation » (`src/renderer/features/sync/PointMoveLeave.tsx`), gardées par les mêmes
permissions que l'API ; parcours `tests/e2e/sync-move-leave.spec.ts`. Linux seulement (Windows non vérifié).

- **Déménagement du point** (même dossier du point recopié ailleurs, même numéro d'ordre) : le point a une identité
  (`pointId`, tirée au premier démarrage, gardée dans son dossier). `GET /v1/identity` **sans jeton** rend seulement le
  protocole et cette identité (aucune donnée de l'espace), pour qu'un poste vérifie la nouvelle adresse **avant** d'y
  envoyer son jeton (`/v1/health`, lui, exige un jeton ; correction MC11-K-10). Le poste garde l'identité vue à l'inscription (`sync_state`). `sync.movePoint { url, profile? }` :
  identité lue à la nouvelle adresse ; égale → adresse changée, jeton et nœud **reliés de nouveau** à la nouvelle
  origine dans le coffre (sans réinscription, file conservée) ; différente ou absente → refus avec le motif exact.
- **Limite (revue MC11-K-5)** : l'identité du point est **publique** (lue sans jeton) ; elle protège d'une erreur
  d'adresse (autre point réel), **pas d'un serveur hostile** qui la recopierait : celui-ci serait accepté et recevrait le
  jeton à la synchronisation suivante. La garde reste l'administrateur qui saisit l'adresse (droit d'administration),
  puis TLS ; une preuve d'identité (certificat épinglé, C6 (d), ou signature du point) n'est pas livrée. Écrit aussi au
  contrat (`sync.movePoint`).
- **Nouveau point depuis une archive** (numéro remis à 0, autre identité) : pas de déménagement ; chaque poste rejoint de
  nouveau (`sync.join`) ; les opérations non envoyées restent présentées et renvoyables (« ancien nœud »). Limite.
- **Sortie d'un poste inscrit** : `sync.leave { confirm: true }` : le point détache le nœud du poste (ses opérations
  suivantes sont refusées « nœud non attribué »), le poste efface son nœud, son jeton et l'adresse du point ; ses
  opérations non envoyées restent présentées (« poste non inscrit »), jamais perdues ; le retour au mode individuel
  (`access.disableTeam`) redevient possible. Le point garde l'historique des opérations reçues de ce poste. Le poste lit
  la réponse du point (`left`, MC11-K-4) : « nœud détaché au point » seulement si le point l'a détaché ; sinon « le
  point n'avait pas ce nœud attribué à ce compte ». Un compte ne détache jamais le nœud d'un autre compte.

### ADR-K11 — Réplication partielle par projet et réunions partagées (R-48) (étude de conception, **non appliquée** ; réponses du propriétaire reçues le 2026-10-05, Q-21 ouverte ; aucun lot avant le moment A)

Étude au journal : **version 4** (« 2026-10-05T09:19Z »), limitée aux réponses du propriétaire (Q-1 à Q-20), **modifiée par
la version 5** (« 2026-10-05T10:43Z » : mécanisme de Q-21 (a), responsables des écrans et chemin critique, chiffrage entier,
portée « par compte », Q-17, termes). Versions 1 à 3 au journal pour la trace. Question ouverte : Q-21. Numéro choisi parce
qu'ADR-K9 et ADR-K10 sont déjà pris (C-3).

## Journal

### 2026-09-28T07:47Z — LIV-20260928-0746-K reçu

- Session `session_01TsxmU9TyRUTBy3aQdZaDYk`, branche `claude/chantier-k-collaboration`, base vérifiée : `ecc747c`
  (`origin/claude/cool-curie-c6snmd`, même commit). Lu : `CLAUDE.md`, `docs/chantiers/README.md` (règles 1 à 13),
  cette fiche, `docs/coordination/README.md`, RC-01 à RC-04, revue du moment A (NOUVEAU-KLMN-1 à 14),
  `docs/conception/COLLABORATION.md`, dispatcher, `types.ts`, `api-guard.test.ts`, session, coffre du poste.
- Reste à faire : ADR proposées, lot C1 (contrat, logique pure, migrations, audit), lot C2 (garde, écrans, e2e).

### 2026-09-28T08:00Z — Lot C1 (contrat, logique pure, migration, audit) — commit `000cadb`

- Fait : contrat `access.*` (19 méthodes) ; `src/core/access/` (catalogue déduit, précisions des 176 méthodes
  existantes, règle par défaut, portées, décision expliquée, aperçu, préréglages) ; module `access` (migration
  `access.0001_initial`, service, audit, anti-blocage, crochet `guardApi`).
- Vérifié : `npx vitest run` complet — 744 tests existants inchangés et verts avant ajout des tests de K ; tests de K
  21 verts. Défaut trouvé et corrigé par le test d'anti-blocage : l'état en mémoire survivait à une transaction
  annulée (écriture désormais toujours suivie d'une relecture).

### 2026-09-28T08:10Z — Lot C2 (écrans, e2e) — commit `8c4b9be`

- Fait : section « Membres et rôles » ; e2e `tests/e2e/access.spec.ts`. Binaire Electron absent après `npm ci`
  (téléchargement non fait) : installé par `node node_modules/electron/install.js` (aucune dépendance changée).
- Vérifié : e2e vert (Electron réel, Linux, `--no-sandbox` du harnais). Deux défauts vus par l'e2e et corrigés :
  refus parasites tracés au changement de compte (onglets d'administration et catalogue relus par la notification).

### 2026-09-28T08:30Z — Fin de mission

- Fusion de `origin/claude/cool-curie-c6snmd` (`e6e3490`, documents seulement) ; `npm run verify` vert ; contrôle des
  chevauchements ; fusion d'essai avec L, M, N ; compte rendu ci-dessous.

### 2026-09-28T09:33Z — LIV-20260928-0915-K reçu (relance 1)

- Fusion de `origin/claude/cool-curie-c6snmd` (`1bf81ba` : mission 1 intégrée `3af58a1`, crochets `resolveAccessTarget`
  et `filterApiResult`, e2e adapté par la coordination, CH-38 — version conservée). Réponses K-1 à K-7 lues
  (`REP-20260928-0900-K-*`) ; statuts passés à `répondue`.
- Reste à faire : élévation de privilèges ; K-3 ; K-4 ; limite K-5 ; `shell.openPath` ; comptes de la fiche.

## Compte rendu final (mission 1, lots C1 et C2) — 2026-09-28

**UC couverts** : UC-36 (comptes, rôles, droits ; mode individuel sans annuaire) — **intégré sur la branche, vérifié
sous Linux** (tests d'intégration sur les API réelles et e2e Electron) ; **non vérifié sous Windows**. UC-37 : audit
des droits dans l'historique existant (lisibilité du journal : K-1). UC-42 : décisions techniques seulement
(ADR-K3 à K-5), aucune réplication.

**Résultats attendus de la fiche** : 1) mode individuel inchangé — les 744 tests existants passent sans modification ;
2) passage en équipe, comptes, rôles créés ou copiés des préréglages puis modifiés, attributions par espace ou par
projet, refus par défaut, refus expliqué et tracé, aperçu avec le « pourquoi » — vérifiés ; 3) toute méthode figure au
catalogue sans modification du cœur — vérifié (test d'une méthode ajoutée ; fusion d'essai avec L, M, N : 217
méthodes, 22 méthodes de M et N sous la règle par défaut, protégées) ; 4) ADR proposées K1 à K5 rédigées.

**Fichiers modifiés** (tous attribués) : `src/core/contracts/api/access.ts` ; `src/core/access/{catalog,targets,
decision,presets,index}.ts` ; `src/backend/modules/access/{index,migrations,service}.ts` ;
`src/renderer/features/access/{index.tsx,MembersPage.tsx,RoleEditor.tsx,PermissionsTable.tsx,access.css}` ;
`tests/unit/access.test.ts` (11) ; `tests/integration/access.test.ts` (10) ; `tests/e2e/access.spec.ts` (1) ; cette fiche.

**Commandes et résultats** (Linux, conteneur Cloud, 2026-09-28) :
- `npm run verify` après fusion de la coordination `e6e3490` : typecheck et frontières conformes ; contrôle statique
  des chevauchements « aucun chevauchement » ; vitest **765 réussis**, 4 ignorés (dont les 21 tests de K) ; Playwright
  **51 réussis** (dont `access.spec.ts`).
- `node scripts/controle/check-overlaps.mjs --chantier K` (après `git fetch` de L, M, N) : 0 bloquant ; à examiner :
  `DECISION_LABELS` (renommé `ACCESS_DECISION_LABELS`, local au fichier) et `scopeText` chez N (K-7).
- Fusion d'essai K + L + M + N (copie isolée, supprimée ensuite) : aucun conflit, `tsc` propre, vitest **879
  réussis**.
- `npm run licenses` : non exécuté — aucune dépendance ajoutée ni modifiée.

**Limites** :
- **Contrôle local** : il guide et trace ; il ne protège pas contre une personne qui accède directement aux fichiers
  de l'espace ; le choix du compte n'est pas authentifié (écrit dans l'écran et dans `access.status`).
- Listes de l'espace non filtrées selon les droits (K-4) ; identifiants secondaires résolus à l'espace (K-3) ;
  écritures internes des services non recontrôlées objet par objet (K-5).
- Refus identiques répétés en moins d'une minute : un seul événement, le suivant compte les répétitions ; un refus dans
  un appel imbriqué d'une transaction annulée n'est pas conservé.
- Compte courant non affiché dans le cadre de l'espace (K-2) ; types d'événements `access_*` sans libellé (K-1).
- Masquage des boutons interdits dans les autres écrans : hors mission (le refus s'affiche par le bandeau commun).
- Windows : rien de ce lot n'y est vérifié.

**Décisions encore ouvertes** : K-1 à K-7 (coordination) ; ADR-K1 à K-5 à consigner ; du propriétaire : aucune
nouvelle (R-22 répondue le 2026-09-28, `REP-20260928-0934-R-22`, prise en compte dans ADR-K3 ; le rattachement ressources ↔ comptes, R-12, reste ouvert).

### 2026-09-28T09:44Z — Relance 1 faite — commit `94d2f44`

- Fait : voir la section « Relance 1 » ci-dessous. Vérifié : `npm run verify` vert (828 tests, 52 e2e).

## Relance 1 (LIV-20260928-0915-K) — compte rendu — 2026-09-28

**Fait** (fichiers attribués seulement) :
1. **Pas d'élévation de privilèges** : `src/core/access/delegation.ts` (`heldPermissions`, `scopeContains`,
   `canDelegate`, `asGranted`) ; contrôle dans `service.ts` pour `access.createRole`, `access.updateRole` (ajouts et
   retraits), `access.assign`, `access.unassign`, `access.updateAccount` (activation), `access.disableTeam` ; refus
   `FORBIDDEN` expliqué et tracé (`access.denied`, inscrit après l'annulation de la transaction). ADR-K2 mise à jour.
   Correction liée : `access.assign` prend la portée demandée et `access.unassign` celle de l'attribution (un
   gestionnaire limité à un projet attribue sur ce projet, jamais au-delà).
2. **K-3** : `resolveCallTarget` consulte `resolveAccessTarget` des modules (`ctx.app.modules`, lecture seule) quand la
   résolution ordinaire n'aboutit pas, avant la règle prudente.
3. **K-4** : `filterApiResult` du module `access` : `projects.list` filtrée (projets lisibles). Autres listes : voir
   ADR-K2 et les limites de l'aperçu.
4. **K-5** : limite écrite dans l'aperçu (`EffectivePermissions.notices`, affichées sous « Règles et limites du contrôle
   des droits ») et dans l'ADR-K2.
5. **Fichiers** : `shell.openPath` et `shell.showItemInFolder` résolus au projet de l'élément du chemin (règle `path`).
   **Comptes** de la fiche corrigés (174 précisées + 21 toujours permises = 195 méthodes ; 0 sous la règle par défaut).
6. Méthodes de M et N : non précisées (en attente de leur intégration, comme demandé).
- Modèle de portée gardé stable pour N (K-7) : `AccessScope`, `scopeCovers`, `intersectScope`, `scopeText` inchangés.
- Contrat : champ `notices` ajouté à `EffectivePermissions` (additif, fichier de K).

**Vérifié** (Linux, 2026-09-28, après fusion de l'assemblage `1bf81ba`) :
- `npm run verify` : typecheck, frontières, contrôle statique conformes ; vitest **828 réussis**, 4 ignorés ;
  Playwright **52 réussis** (dont `access.spec.ts` dans la version adaptée par la coordination, CH-38, conservée).
- Nouveaux tests : `tests/integration/access-delegation.test.ts` (6 : E1, E2, cas voisins, portée plus étroite, module
  d'essai `resolveAccessTarget`, liste filtrée, fichiers, limites de l'aperçu) ; `tests/unit/access.test.ts` (+5 :
  inclusion des portées, délégation, groupes et règles, crochet de module, chemins). Assertion de
  `tests/integration/access.test.ts` adaptée : Bob ne voit plus que le projet « Alpha » (filtrage K-4).
- `check-overlaps --chantier K` : 0 bloquant ; CH-35 (chez N) signalé pour information.
- `npm run licenses` : non exécuté, aucune dépendance changée.

**Limites** :
- Le choix du compte reste non authentifié (contrôle local) : quiconque ouvre l'espace sur le poste peut choisir un
  compte administrateur ; la règle anti-élévation vaut entre comptes honnêtes et contre les erreurs, pas contre
  l'accès direct aux fichiers (limite déjà écrite).
- L'écran « Membres et rôles » n'ouvre les onglets d'administration qu'à un compte qui gère les droits sur tout
  l'espace ; un gestionnaire limité à un projet n'agit que par l'API (pas d'écran dédié).
- Définitions de l'espace non filtrées ; écritures indirectes non contrôlées objet par objet (EC-44) ; identifiants
  secondaires à l'espace tant que leur module n'implémente pas `resolveAccessTarget` (Documents : L ; Réunions : EC-43).
- Windows : non vérifié.

**Questions** : aucune nouvelle.

### 2026-09-28T09:49Z — LIV-20260928-0950-K reçu

- R-22 répondue : ADR-K3 complétée (hébergement au choix, aucun service de l'éditeur ni abonnement imposé) ; mention
  « R-22 reste ouverte » remplacée. R-31 : rien à faire tant que les méthodes de M (P3, P4) n'existent pas ; leur
  précision (libellé, portée espace, écriture) viendra sur demande de M ou de la coordination.

### 2026-09-28T10:22Z — LIV-20260928-1025-K reçu (relance 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`9ff246b`). Revue de la relance 1 lue
  (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance1-K.md`, essais R0 à R9). Heures du journal corrigées
  (R1-K-11 : 09:44Z et 09:49Z, heures des commits `e9dd304` et `b632831`).
- Reste à faire : R1-K-1 (bloquant), R1-K-2 à R1-K-6, mineurs R1-K-7 à R1-K-12.

### 2026-09-28T10:30Z — Relance 2 faite — commit `24f1043`

- Voir la section « Relance 2 » ci-dessous.

## Relance 2 (LIV-20260928-1025-K) — compte rendu — 2026-09-28

**Fait** (fichiers attribués seulement) :
- **R1-K-1 (bloquant)** : `assertManageable` exige aussi un compte **actif** détenant « toutes les capacités » sur tout
  l'espace, sans règle ; il couvre le retrait d'une attribution, la désactivation et la modification des permissions
  d'un rôle. Message, ADR-K1, ADR-K2 et `notices` mis à jour.
- **R1-K-2** : renommer un autre compte, ou se renommer en détenant une règle `@moi`, exige « toutes les capacités » sur
  tout l'espace (option (a) retenue par la coordination ; (b) relève de R-12, non fait).
- **R1-K-3** : règle `path` : chemin réel relatif au dossier de l'espace (`relativeToWorkspace`), identifiants sans
  casse, refus prudent hors de `files/`, avec `..`, identifiant inconnu ou sans identifiant ; l'accord « n'importe
  quelle portée » ne s'applique plus à une cible non résolue.
- **R1-K-4** : `documents.inspectFile` suit la même règle pour un fichier de l'espace ; un fichier hors de l'espace
  (import de modèle) reste examinable.
- **R1-K-5, R1-K-6, R1-K-8** : `filterResult` filtre `history.list`, `portfolio.targets`, et garde dans `projects.list`
  un projet où le compte a une lecture de type ou d'objet ; limite écrite pour `portfolio.dependencies`.
- **R1-K-7, R1-K-9, R1-K-10** : écrits dans l'ADR-K1 et l'ADR-K2, et dans les limites de l'aperçu.
- **R1-K-11** : heures du journal corrigées (09:44Z et 09:49Z) ; heures lues par `date -u` au moment d'écrire.
- **R1-K-12** : assertion e2e sur l'affichage des limites de l'aperçu (`tests/e2e/access.spec.ts`).

**Vérifié** (Linux, après fusion de `9ff246b`) : `npm run verify` vert : typecheck, frontières et contrôle statique
conformes ; vitest **839 réussis**, 4 ignorés ; Playwright **52 réussis**. Les essais R0 à R9 de la revue sont repris
dans `tests/integration/access-review-r1.test.ts` (11 tests) avec les résultats attendus après correction. Ce fichier
a été copié du fichier texte de la revue, puis modifié : résultats attendus corrigés et une ligne de journalisation
ajustée (erreur de type sur `TemplateSlot.name`). Autres tests : `access.test.ts` (message d'anti-blocage),
`access-delegation.test.ts` (fichier sans identifiant : refus prudent), `tests/unit/access.test.ts` (chemins prudents,
casse, fichier hors de l'espace à examiner).

**Limites** : les ouvertures de modèles de documents par `shell.openPath` exigent désormais une lecture sur tout
l'espace, sauf si le modèle est connu de l'historique ; les dépendances d'un projet lisible peuvent nommer des objets
d'autres projets ; limites R1-K-7 et R1-K-9 écrites ; le choix du compte n'est toujours pas authentifié ; Windows non
vérifié.

**Questions** : aucune nouvelle. C3 n'est pas commencé : il attend l'intégration de cette relance.

### 2026-09-28T10:54Z — LIV-20260928-1055-K reçu (relance 3)

- Fusion de `origin/claude/cool-curie-c6snmd` (`58eb7e5` : aide commune `relativeWithin`). Revue de la relance 2 lue
  (`docs/chantiers/controle/revues/2026-09-28-moment-C-relance2-K.md`, essais S1 à S11).

### 2026-09-28T11:01Z — Relance 3 faite — commit `4988218`

## Relance 3 (LIV-20260928-1055-K) — compte rendu — 2026-09-28

**Fait** :
- **R2-K-1 (bloquant)** : `relativeToWorkspace` est supprimée. Le chemin relatif vient de l'aide commune
  `relativeWithin` (`src/backend/util/paths.ts`, lecture seule).
- **R2-K-2** : `history.list` garde l'événement d'un objet dont l'historique est lisible pour ce compte (lecture
  limitée à un type, à un objet ou à une règle `@moi`). Les autres événements des projets non lisibles restent masqués.
- **R2-K-4** : décision (a) appliquée. Le renommage exige « toutes les capacités » seulement si le compte renommé
  détient une règle `@moi`, ou si le nouveau nom figure comme valeur d'un objet. ADR-K2 et `notices[0]` corrigés.
- **R2-K-5** : la précision `sources` de 14 méthodes contrôle le fichier choisi comme « Ouvrir un fichier de
  l'espace ». Un fichier hors de l'espace reste permis.
- **R2-K-3, R2-K-6** : limites écrites dans l'aperçu (`notices`), dans l'ADR-K2 et dans `targetRuleText`.

**Vérifié** : `npm run verify` vert après fusion de `58eb7e5` : vitest **853 réussis**, 4 ignorés ; Playwright
**52 réussis** ; contrôle statique conforme. Les essais S1 à S11 sont repris dans
`tests/integration/access-review-r2.test.ts`, avec les résultats attendus après correction. Seules modifications :
l'aide commune remplace ma fonction supprimée, et des cas de renommage refusés ainsi qu'un fichier source hors de
l'espace permis ont été ajoutés.

**Limites** : chemin réseau vers le poste lui-même ou lecteur substitué vu hors de l'espace ; casse non ignorée sous
macOS ; choix du compte non authentifié ; Windows non vérifié.

**Questions** : aucune nouvelle.

### 2026-09-28T11:37Z — LIV-20260928-1145-K reçu (relance 3 intégrée ; mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`55974b3`). Revue de la relance 3 lue (R3-K-1 à R3-K-6, essais T1 à T7) ;
  section « Mission 2 » et décisions D2-1 à D2-10 lues.
- Reste à faire : suites de revue R3-K-1, R3-K-3 à R3-K-6 ; mission 2 (points 1 à 5).

### 2026-09-28T11:54Z — Mission 2 faite (sauf précisions de N et `recordings.*`, en attente de leur intégration) — tête `bf71541`

## Mission 2 (LIV-20260928-1145-K) — compte rendu — 2026-09-28

**UC** : UC-42 (point de synchronisation de l'équipe : conception achevée, logique pure, squelette, écran — état
« conçu », **aucune réplication**) ; UC-36 (précisions des capacités de M ; suites de la revue de la relance 3).

**Fait** :
0. Suites de revue : R3-K-1 (essais T1 à T7 repris, `tests/integration/access-review-r3.test.ts` : fichiers sources des
   méthodes non testées) ; R3-K-3 (fichier source couvert par une lecture précisée de l'élément, message juste) ; R3-K-4
   (**limite écrite**, masquage proposé en K-10 : il faisait échouer un test de la coordination) ; R3-K-5 (titre d'objet
   au renommage) ; R3-K-6 (textes, essai S9 libellé « ancienne règle »).
1. ADR-K3 complétée (à consigner comme ADR-0012) : mesure dans Electron 44 (`createSession`, `applyChangeset`
   disponibles), choix « appel d'API validé capté à `record()` et rejoué par le dispatcher sous le compte auteur »,
   périmètre C3, **proposition EC-46**, sécurité du point, premier administrateur, promotion par l'archive de
   sauvegarde, états ; ADR-K4 : collisions `UNIQUE (project_id, ref)` et `projects.code`.
2. Précisions des 20 méthodes de M (demande M-2 ; groupe « Fournisseurs et assistants ») et des 7 méthodes `sync.*`.
   Méthodes de N et `recordings.*` : **non faites**, en attente de leur intégration (aucune n'existe sur l'assemblage).
3. `src/core/sync/` : horodatage logique hybride (`tick`, `receive` avec dérive bornée, forme texte triable) et ordre
   total des opérations (doublons, illisibles) ; nœud en paramètre, aucun identifiant de poste créé ni stocké.
4. `src/backend/sync-server/` : processus séparé (jeton de 24 caractères au moins, comparaison en temps constant,
   essais limités, corps borné, protocole seul, HTTPS exigé hors de la boucle locale) ; module `sync` (migration
   `sync.0001_point`, adresse et profil dans l'espace, jeton dans le coffre du poste lié par `bindSecret`, essai de
   connexion par `boundedFetch`) ; rien pour un espace individuel.
5. Écran « Point de synchronisation » (profils décrits par leurs faits, R-22 ; état « conçu » ; jeton du poste).

**Fichiers** (tous attribués) : `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts`,
`src/core/contracts/api/sync.ts`, `src/core/sync/{hlc,operations,index}.ts`, `src/backend/sync-server/{server,main}.ts`,
`src/backend/modules/sync/{index,service}.ts`, `src/renderer/features/sync/{index.tsx,SyncPage.tsx}` ; tests
`tests/unit/sync.test.ts` (6), `tests/integration/sync.test.ts` (3), `tests/e2e/sync.spec.ts` (1),
`tests/integration/access-review-r3.test.ts` (7), `tests/integration/access-precisions-m.test.ts` (2) ; tests de K
adaptés ; cette fiche.

**Vérifié** (Linux, conteneur, après fusion de `55974b3`) : `npm run verify` vert. Typecheck, frontières et contrôle
statique conformes ; vitest **983 réussis**, 4 ignorés ; Playwright **56 réussis** (dont `sync.spec.ts` et
`access.spec.ts`). La fusion suivante, `2295ec4`, n'apporte que des documents (registre, livraisons) ; seul le
contrôle statique des chevauchements a été relancé après elle, conforme. Le jeton est absent de l'historique et du
fichier de l'espace (test), donc de la sauvegarde et de l'export qui copient ce fichier. `npm run licenses` : non
exécuté, aucune dépendance ajoutée (esbuild déjà présent, utilisé seulement dans le test).

**Limites** :
- Aucune donnée n'est synchronisée ; point et profils « conçus » seulement.
- Pas de TLS mutuel ; la révocation d'un jeton relève de C3.
- Dans l'Electron du conteneur (Linux sans trousseau), le coffre du poste est indisponible : aucun jeton ne peut y être
  enregistré, et l'écran le dit (vérifié en e2e).
- Refus qui nomme un projet invisible (K-10).
- Windows non vérifié ; mesure des jeux de modifications faite sous Linux seulement.

**Questions** : K-8 (libellés du journal pour `sync`), K-9 (contrat de capture), K-10 (masquage R3-K-4).

### 2026-09-28T12:29Z — LIV-20260928-1245-K reçu (relance 1 de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`a3da923` : N intégré, libellés `sync` du journal, test `meetings-access`
  adapté pour K-10). Revue lue (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2-K.md`, essais U1 à U7) ;
  réponses K-8, K-9, K-10 lues.
- Reste à faire : M2-K-1 (bloquant), M2-K-2, M2-K-3, précisions de N, K-10 (masquage), mineurs M2-K-4 à M2-K-11.

### 2026-09-28T12:39Z — Relance 1 de la mission 2 faite — commit `c5d43c2`

## Relance 1 de la mission 2 (LIV-20260928-1245-K) — compte rendu — 2026-09-28

**Fait** :
- **M2-K-1 (bloquant)** : un fichier source doit être couvert par une lecture de l'élément dont il dépend, d'après
  son dossier (`fileReaders`), ou par « Ouvrir un fichier de l'espace ». U1 (Mia) et U2 (Noé) sont refusés.
- **M2-K-2** : `allowInsecure` est retiré du contrat, du service, de la migration `sync.0001_point` (non figée) et de
  l'écran. HTTPS est toujours exigé hors de la boucle locale.
- **M2-K-3** : `access-precisions-m.test.ts` vérifie chaque méthode listée, sans total.
- **Précisions de N** : `extensions.isolation` toujours permise ; `policy` et `activity` en lecture ; `grant`, `revoke`
  et `setPolicy` en administration ; `run` et `stop` en écriture ; toutes à la portée de l'espace (D2-9). Les méthodes
  `recordings.*` et `providers.transcribe` de M ne sont pas encore sur l'assemblage : elles seront précisées à
  l'annonce de l'intégration de la mission 2 de M.
- **K-10 (a)** : masquage rétabli. Un projet n'est nommé que si une permission du compte le touche ; sinon
  « (projet non visible) », et l'identifiant n'est pas donné.
- **Mineurs** :
  - M2-K-4 : test des 6 méthodes restantes (`tests/integration/access-sources.test.ts`) ;
  - M2-K-5 : compteurs validés dans `receive` et `tick` ;
  - M2-K-6 : `SYNC_PROTOCOL` déclaré une seule fois, dans `src/core/sync` ;
  - M2-K-7 : commentaire de `sources` corrigé ;
  - M2-K-8 : phrase « Espace individuel : rien n'est activé » dans l'écran et l'e2e ;
  - M2-K-9 : absorbé par M2-K-2 ;
  - M2-K-10 : limiteur purgé, limite écrite ;
  - M2-K-11 : adresse réellement liée contrôlée après l'écoute.
- Essais U1 à U7 repris dans `tests/integration/access-review-m2.test.ts`, avec les résultats attendus après
  correction. U3 est réécrit pour M2-K-2 : l'ancien accord est refusé, rien n'est envoyé. U6 montre que les compteurs
  invalides sont refusés.

**Vérifié** (Linux, après fusion de `a3da923`) : `npm run verify` vert. Typecheck, frontières et contrôle statique
conformes ; vitest **1041 réussis**, 4 ignorés ; Playwright **58 réussis**.

**Limites** : limiteur partagé par des postes derrière une même adresse ; pas de TLS mutuel ; Windows non vérifié.

**Questions** : aucune nouvelle.

### 2026-09-28T13:31Z — LIV-20260928-1335-K reçu (mission 2 intégrée ; relance 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`1d9d72a` : mission 2 intégrée, `sync.0001_point` figée). Revue lue
  (`docs/chantiers/controle/revues/2026-09-28-moment-C-mission2r1-K.md`).

### 2026-09-28T13:38Z — Relance 2 de la mission 2 faite — commit `8ee46be`

## Relance 2 de la mission 2 (LIV-20260928-1335-K) — compte rendu — 2026-09-28

**Fait** :
- **M2R1-K-1 (a)** : un projet n'est nommé dans un refus que s'il figure dans la liste des projets du compte (même règle
  que `filterResult`) ; `touchesProject` supprimé. Test V5 (Noé).
- **M2R1-K-2** : `checkPointEndpoint` (module `sync`) accepte http seulement vers `localhost`, `127.x.x.x` et `[::1]` ;
  `*.localhost` est refusé. `src/core/providers/endpoint.ts` (M) n'est pas modifié.
- **M2R1-K-3** : message propre au point : « HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (…) ».
- **M2R1-K-4** : un test pour chacune des 5 corrections, dans `tests/unit/sync-point.test.ts` et
  `tests/integration/access-review-m2r1.test.ts` :
  - identifiant d'objet masqué ;
  - adresse http déjà enregistrée refusée à l'essai ;
  - horloge locale contrôlée dans `receive` ;
  - purge du limiteur, par la fonction `pruneFailures` exportée ;
  - adresse réellement liée (`checkBoundAddress`).
- **Confirmation** (« Lire un objet » suffit pour copier le fichier d'un document ou une pièce jointe) écrite dans l'ADR-K2.
- **Précisions** de `providers.transcribe` et `recordings.*` : non écrites, en attente de la liste de la coordination
  après l'intégration de M.

**Vérifié** (Linux, après fusion de `1d9d72a`) : `npm run verify` vert : vitest **1094 réussis**, 4 ignorés ;
Playwright **58 réussis** ; contrôle statique conforme. La migration figée `sync.0001_point` n'est pas modifiée.

**Limites** :
- Le test de purge vérifie `pruneFailures`, mais pas son appel dans le serveur : retirer cet appel ne ferait échouer
  aucun test.
- Même faiblesse `*.localhost` dans `checkEndpoint` de M (signalée par la coordination).
- Windows non vérifié.

**Questions** : aucune nouvelle.

### 2026-09-28T14:01Z — LIV-20260928-1355-K reçu (complément de la relance 2 : précisions de M)

- Fusion de `origin/claude/cool-curie-c6snmd` (`be4694a` : M intégré).
- À faire plus tard (information de la coordination) : quand la relance 3 de M, qui corrige `isLoopbackHost`
  (`*.localhost`), sera intégrée, `isLiteralLoopback` du module `sync` sera remplacée par la règle commune de M, pour
  qu'il n'y ait qu'une seule règle. Pas maintenant.

### 2026-09-28T14:09Z — Complément de la relance 2 fait — commit `b30d27f`

**Fait** : précisions des 17 méthodes de M, selon la liste de la coordination (groupe propre « Enregistrements et
transcriptions ») :
- administration, portée espace : `setRetention`, `applyRetention`, `setNotice` ;
- lecture, portée espace : `settings`, `previewRetention` ;
- lecture, portée projet facultative : `list` (réunion ou projet) ;
- lecture, portée projet : `meeting`, `transcript`, `previewSend`, `previewExtraction`, `sendAllowed` (réunion,
  enregistrement ou transcription ; crochet `resolveAccessTarget` du module pour les identifiants secondaires) ;
  *correction (revue M2R2-K-3) : à `b30d27f`, le crochet n'était consulté que si l'historique ne trouvait pas le
  projet ; une permission limitée à la réunion ne couvrait donc pas ses enregistrements ni ses transcriptions. Corrigé
  par la relance 3 (règle `moduleEntity`, voir ADR-K2 et ci-dessous) pour la lecture des enregistrements et
  transcriptions et pour la transcription ; `previewExtraction` et `extractActions` restent soumises à une permission
  du projet (appels imbriqués `providers.preview` et `providers.run` ; décision M2R3-K-1, relance 4).*
- écriture, portée projet : `recordConsent`, `importAudio` (avec `sources: ['sourcePath']`), `transcribe`,
  `extractActions` ;
- toujours permises : `providers.transcribe`, `recordings.redeemSendConsent` (autorisation portée par le jeton
  d'accord ; motif écrit).

Aucune méthode de l'assemblage n'est sous la règle par défaut (247 méthodes : 221 précisées, 26 toujours permises).

**Vérifié** : `npm run verify` vert après fusion de `be4694a` : vitest **1134 réussis**, 4 ignorés ; Playwright
**59 réussis**. Tests :
- `access-precisions-m.test.ts` : liste nommée (natures, portées, `sources`) et recensement ;
- `access-recordings.test.ts`, repris de l'essai E25, en mode équipe :
  - Lou, qui lit et écrit sur le projet, extrait les actions (`proposed`) ;
  - Max, qui écrit sans lire, voit la préparation refusée ; son extraction échoue, sans aucune requête vers
    l'assistant simulé.
- Le plafond du test « liste courte des méthodes toujours permises » passe de 25 à 30.

**Limites** : `isLiteralLoopback` sera remplacée par la règle de M après sa relance 3 (noté ci-dessus) ; Windows non
vérifié.


### 2026-09-28T15:37Z — LIV-20260928-1450-K reçu (relance 2 intégrée ; relance 3 de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`66f22b3` : K `285b918` intégré par `8c384fe`, puis relance 3 de M).
- Revue `2026-09-28-moment-C-mission2r2-K.md` : « intégrable avec réserves écrites ». À traiter : M2R2-K-2 (décision :
  aucune résolution de nom en clair), M2R2-K-5 (décision : règle unique `isLoopbackHost` de M), M2R2-K-3 (décision :
  crochet du module d'abord pour `recordings.*`), M2R2-K-1 (tests des mutations survivantes).

### 2026-09-28T15:48Z — Relance 3 de la mission 2 faite — commit `4724c48`

## Relance 3 de la mission 2 (LIV-20260928-1450-K) — compte rendu — 2026-09-28

**UC couverts** : UC-36 (permissions des enregistrements), UC-42 (point de synchronisation).

**Fait** :
1. **M2R2-K-2** (décision) : une liaison en clair n'utilise aucune résolution de nom. `localhost` est contacté par
   `127.0.0.1` (`plainLocalhostTarget`, `plainLocalhostFetch` du module `sync`, par `node:http` : le `fetch` du poste
   ne garde pas l'en-tête `Host`), en-tête `Host` inchangé ; l'échange reste borné par `boundedFetch` (M). Les autres
   adresses admises en clair sont des littéraux IP (aucune résolution). HTTPS inchangé.
2. **M2R2-K-5** (décision) : `isLiteralLoopback` retirée ; « ce poste » = `isLoopbackHost` de M, par `checkEndpoint`
   (`endpoint.ts` non modifié). `checkBoundAddress` inchangée (réutilisera `addresses.ts` de N plus tard).
3. **M2R2-K-3** (décision) : règle de cible `moduleEntity` (`core/access/targets.ts`) pour `recordings.transcript`,
   `previewSend`, `previewExtraction`, `sendAllowed`, `transcribe`, `extractActions` : crochet du module d'abord
   (réunion), avec le seul paramètre de la règle, puis l'historique. Fiche corrigée (compte rendu du complément, ADR-K2).
   *Correction (revue M2R3-K-1) : la préparation et l'extraction des actions restent refusées à un compte limité à la
   réunion (appels imbriqués `providers.preview` et `providers.run`, permission du projet) ; limite décidée par la
   coordination et écrite dans l'ADR-K2 (relance 4).*
4. **M2R2-K-1** : tests des survivantes.

**Vérifié** :
- `npm run verify` vert après fusion de `66f22b3` : vitest **1150 réussis**, 4 ignorés (110 fichiers) ; Playwright
  **59 réussis**.
- Tests ajoutés :
  - `tests/integration/sync-review-m2r2.test.ts` : W3 (résolveur simulé, tout nom vers l'adresse externe : aucun jeton
    hors du poste, `localhost` arrive sur la boucle avec `Host: localhost:<port>`), W10 (purge appelée :
    `[403, 403, 429, 200]`), W11 (`main.ts`, `localhost` résolu hors de la boucle : sortie 2) ;
  - `tests/unit/sync-point.test.ts` : `127.evil.exemple`, `127.0.0.1.nip.io` refusés ; cas de `plainLocalhostTarget` ;
  - `access-review-m2r1.test.ts` : compte limité au type « action » de Bêta : Bêta dans sa liste et nommé dans le refus ;
  - `access-recordings.test.ts` : transcription en mode équipe (Lou : 1 audio ; Rémi et Max : 0) ; W9 (Obé, Tya :
    permis ; permission sur une autre réunion : refus) ;
  - `tests/unit/access.test.ts` : `moduleEntity`, seul paramètre transmis au crochet.
- Mutations rejouées localement (puis annulées) : `localhost` par le `fetch` ordinaire, appel de la purge retiré, appel
  de `checkBoundAddress` retiré, `moduleEntity` remplacé par `entity`, visibilité sans `readsWithin` : **toutes
  détectées**. Le motif `127` non ancré est désormais dans `endpoint.ts` (M) ; les nouveaux cas de `sync-point`
  le couvrent pour le point.

**Limites** :
- Le serveur (`main.ts`) écoute encore sur l'hôte donné, résolu par le système ; `checkBoundAddress` refuse ensuite
  une adresse liée hors de la boucle (W11).
- Résolveur réel non essayé (simulé dans le processus) ; Windows et macOS non vérifiés.
- M2R2-K-4 (jeton d'accord au porteur) : signal pour M, rien chez K.

**Questions** : aucune nouvelle.

### 2026-09-28T17:06Z — LIV-20260928-1705-K reçu (relance 3 intégrée ; relance 4 de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`63a330c` : K `b67214d` intégré par `5d13d02` ; N intégré,
  `src/core/extensions/addresses.ts` disponible).
- Revue `2026-09-28-moment-C-mission2r3-K.md` : « intégrable avec réserves écrites ». À traiter : M2R3-K-1 (limite
  écrite, W9 étendu), M2R3-K-3 (écoute sur `127.0.0.1`), M2R3-K-2 (cible prudente), `checkBoundAddress` par
  `addresses.ts`, M2R3-K-4 (tests), M2R3-K-5 (import).

### 2026-09-28T17:16Z — Relance 4 de la mission 2 faite — commit `9cbe730`

## Relance 4 de la mission 2 (LIV-20260928-1705-K) — compte rendu — 2026-09-28

**UC couverts** : UC-36 (cibles des enregistrements), UC-42 (point de synchronisation).

**Fait** :
1. **M2R3-K-1** (décision) : limite écrite dans l'ADR-K2 ; fiche corrigée (compte rendu du complément et de la
   relance 3). Test W9 étendu : Obé (objet réunion) et Tya (type réunion) sont refusés pour
   `recordings.previewExtraction` (« providers.preview ») et `recordings.extractActions`, aucune requête vers
   l'assistant.
2. **M2R3-K-3** (décision) : `listenHost` (`sync-server/server.ts`) ; `main.ts` écoute sur `127.0.0.1` quand
   `POS_SYNC_HOST=localhost` sans TLS. Test : résolveur qui rend `192.0.2.2` pour `localhost`, le point démarre et
   répond sur `127.0.0.1`.
3. **M2R3-K-2** (décision) : `fromModule` (`core/access/targets.ts`) rend une cible prudente si l'objet rendu
   appartient à un autre projet. Tests : unitaire (X6 pur) et intégration (enregistrement rattaché à Bêta en base :
   Obé, Lou, Béa refusés ; seule une lecture sur tout l'espace passe).
4. `checkBoundAddress` : `classifyAddress(...) === 'loopback'` de `src/core/extensions/addresses.ts` (N, non modifié).
5. **M2R3-K-4** :
   - X2 repris (délai sur réponse muette et corps interrompu, taille, redirection non suivie, port fermé, hors du cas) ;
   - cas unitaire « module → projet inconnu » ;
   - W11 réécrit sans interface externe : `listen` détourné vers `0.0.0.0` par un module préchargé, sortie 2 (seul
     l'appel de `checkBoundAddress` peut refuser) ;
   - W3 marqué ignoré (`it.skipIf`, raison dans son titre) sans interface IPv4 externe.
6. **M2R3-K-5** : import `isLoopbackHost` retiré de `sync/service.ts`.

**Vérifié** :
- `npm run verify` vert après fusion de `63a330c` : vitest **1184 réussis**, 4 ignorés (112 fichiers) ; Playwright
  **60 réussis**, 1 ignoré.
- Mutations rejouées puis annulées, **toutes détectées** : `signal` non transmis (X2), `listenHost` retiré de
  `main.ts`, contrôle de contradiction retiré (2 tests).

**Limites** :
- Point écouté sur `[::1]` : à saisir en littéral (`http://[::1]:<port>`), `localhost` désigne toujours `127.0.0.1`.
- Windows et macOS non vérifiés ; résolveur réel non essayé (simulé).
- W3 n'est exécuté que sur une machine qui a une interface IPv4 externe (ignoré sinon, visible).

**Questions** : aucune nouvelle.

### 2026-09-28T18:45Z — LIV-20260928-1845-K reçu (relance 4 intégrée ; relance 5 de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`1d555e6` : K `5a3c5b2` intégré par `6b5b23c` ; EC-48).
- Revue `2026-09-28-moment-C-mission2r4-K.md` : « intégrable avec réserves écrites ». À traiter : M2R4-K-1 (tests de
  `checkBoundAddress`), M2R4-K-2 (hôte d'écoute sans TLS, erreur d'écoute), M2R4-K-4 (textes, facultatif, fait) ;
  M2R4-K-3 laissé tel quel (décision).

### 2026-09-28T18:53Z — Relance 5 de la mission 2 faite — commit `251f446`

## Relance 5 de la mission 2 (LIV-20260928-1845-K) — compte rendu — 2026-09-28

**UC couverts** : UC-42 (point de synchronisation), UC-36 (textes des refus et du catalogue).

**Fait** :
1. **M2R4-K-1** : `tests/unit/sync-point.test.ts` reprend l'essai Y2 : refus sans TLS de `10.0.0.1`, `192.168.1.10`,
   `8.8.8.8`, `fe80::1`, `fd00::1`, `169.254.169.254`, `100.64.0.1` ; équivalence
   `checkBoundAddress(x, false) === null` ⇔ `classifyAddress(x) === 'loopback'` sur 25 adresses, dont
   `0:0:0:0:0:0:0:1` et `::ffff:7f00:1`.
2. **M2R4-K-2** (`sync-server/server.ts`, `sync-server/main.ts` ; `endpoint.ts` et `addresses.ts` non modifiés) :
   - `listenHost` sans TLS ramène `[::1]` à `::1` ;
   - `checkServerOptions` sans TLS refuse tout hôte qui n'est ni `localhost` ni une adresse IP littérale
     (`net.isIP` après retrait des crochets), avant l'écoute, avec un message lisible (sortie 2) ;
   - `main.ts` : `server.on('error', …)` → « Écoute impossible sur « … » (code) … », sortie 2, sans pile d'appels.
   - Tests (`sync-review-m2r2.test.ts`, espion du résolveur qui ne compte que les noms) : `127.300.0.1` et
     `127.0.0.08` refusés sans aucune demande au résolveur ; `[::1]` écouté sur `::1` quand le poste a la boucle IPv6,
     sinon message lisible (`EAFNOSUPPORT`/`EADDRNOTAVAIL`, preuve que `::1` a été utilisé sans résolution) ; `::1`
     sans IPv6 : message lisible, sortie 2. Ce conteneur n'a pas la boucle IPv6 : c'est la seconde branche qui est
     exécutée ici ; l'écoute réelle sur `::1` n'est **pas vérifiée**.
3. **M2R4-K-3** : laissé tel quel (décision) ; le seul chemin est fermé par le point 2.
4. **M2R4-K-4** (facultatif, fait) : cible contradictoire marquée `incoherent` ; refus « … sur l'espace (données
   incohérentes : seule une permission sur tout l'espace s'applique) » ; texte de portée de `previewExtraction` et
   `extractActions` complété (`note` de la précision). Tests : unitaire, X6 sur l'application, catalogue.

**Vérifié** : `npm run verify` vert après fusion de `1d555e6` : vitest **1204 réussis**, 4 ignorés (112 fichiers) ;
Playwright **60 réussis**, 1 ignoré. Mutations rejouées puis annulées : refus avant l'écoute retiré, gestionnaire
`error` retiré : **détectées** (4 tests).

**Limites** : écoute réelle sur `::1` non vérifiée (pas d'IPv6 ici) ; Windows et macOS non vérifiés.

**Questions** : aucune nouvelle. Aucune migration nouvelle.

### 2026-09-28T19:46Z — LIV-20260928-1945-K reçu (relance 5 intégrée ; relance 6, dernière, de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`108b637` : K `d79a0fc` intégré par `1b36e99`).
- Revue `2026-09-28-moment-C-mission2r5-K.md` : « intégrable avec réserves écrites ». À traiter : M2R5-K-1 (test
  `EADDRINUSE`, cas `::1` sans IPv6 ignoré avec sa raison), M2R5-K-2 (facultatif, fait), bilan de la mission 2.

## Bilan de la mission 2 (UC-42, UC-36) — pour la clôture — 2026-09-28

**Décision confirmée** : périmètre et décisions D2-1 à D2-10 (moment A) ; décisions de la coordination prises aux revues
(M2-K-2, M2R1-K-1, M2R2-K-2, M2R2-K-3, M2R2-K-5, M2R3-K-1 à M2R3-K-3, M2R4-K-3), toutes réversibles.

**Fait et vérifié** (tests réels ; `npm run verify` vert à chaque relance, intégré sur l'assemblage de la coordination) :
- **UC-42 — conception** : ADR-K3 complétée, consignée dans l'ADR-0012 (acceptée en partie ; réplication C3 à C5 non
  faite) : capture des opérations (mesure : sessions et
  jeux de modifications `node:sqlite` disponibles dans Electron 44.4.5 et Node 22), application par le dispatcher ou les
  services du noyau, périmètre de C3, références hors ligne (ADR-K4), proposition pour EC-46, sécurité du point,
  promotion, états. Demande K-9 (contrat de capture) répondue.
- **UC-42 — logique pure** (`src/core/sync`) : horodatage logique hybride contrôlé (nœud, temps, compteur, local et
  distant), ordre des opérations, `SYNC_PROTOCOL` déclaré une seule fois ; aucun identifiant de poste.
- **UC-42 — point** (`src/backend/sync-server`, processus séparé lancé dans les tests) : jeton exigé (comparaison à
  temps constant), essais limités et limiteur purgé, corps borné, protocole seul exposé ; sans TLS, écoute seulement sur
  `localhost` (ramené à `127.0.0.1`) ou une adresse IP littérale de la boucle locale (`127.a.b.c`, `::1`, `[::1]`),
  adresse liée contrôlée par `addresses.ts` (N) ; hôte vide ou crochets mal formés refusés, avec ou sans TLS ;
  configuration refusée ou écoute impossible → message lisible, sortie 2.
- **UC-42 — module et écran « Point de synchronisation »** : rien pour un espace individuel ; adresse contrôlée par
  `checkEndpoint` (M) et la règle unique « ce poste » `isLoopbackHost` (M) ; HTTPS exigé hors du poste ; en clair, aucune
  résolution de nom (`localhost` contacté par `127.0.0.1`) ; jeton du poste dans le coffre, lié à l'adresse, absent de
  l'espace, de l'historique, de la sauvegarde et de l'export (test sur le fichier de l'espace) ; essai de connexion
  borné (`boundedFetch`) ; e2e dans l'application assemblée.
- **UC-36 — précisions** : 247 méthodes de l'assemblage, aucune sous la règle par défaut ; méthodes de M (fournisseurs,
  connecteurs, enregistrements : 47 méthodes, dont les 17 d'enregistrement) et de N ; fichiers sources contrôlés (`sources`) ; entités de module
  résolues d'abord par le module (`moduleEntity`), réponse contradictoire → cible prudente (« données incohérentes ») ;
  refus qui ne nomme un projet que s'il est dans la liste du compte ; essai E25 en mode équipe.
- Mode individuel strictement inchangé (suite existante sans modification) ; aucune migration nouvelle après
  `sync.0001_point` (figée) ; aucune dépendance nouvelle.

**Limites écrites** :
- Contrôle d'accès local : ce n'est pas une protection contre une personne qui a le fichier de l'espace ; choix du
  compte non authentifié sur le poste (ADR-K1).
- Point « conçu » : aucune donnée synchronisée ; seul un essai de connexion ; pas de TLS mutuel ; révocation d'un jeton
  = C3 ; limiteur partagé par des postes derrière une même adresse.
- Un compte limité à une réunion transcrit l'audio de cette réunion (envoi au moteur activé) mais n'en extrait pas les
  actions (permission d'assistant du projet, décision M2R3-K-1).
- Chemins de fichiers (R2-K-3, limite d'UC-36) : formes de chemin propres à Windows (`\\localhost\C$\…`, `\\?\C:\…`,
  lecteur substitué) vues hors de l'espace (essayées par `path.win32` en mission 3, non essayées sous Windows) ; sous
  macOS, la casse n'est pas ignorée par la règle commune (`src/backend/util/paths.ts`) : un chemin de l'espace écrit
  avec une autre casse est vu hors de l'espace (non essayé sous macOS). *Précisé en mission 3 (M2R7-K-2).*
- Non vérifié : Windows et macOS ; résolveur réel (simulé) ; écoute réelle sur `::1` (conteneur sans IPv6 ; W3 et le
  cas IPv6 sont ignorés avec leur raison selon le poste).

**Hors lot** (mission 3 et suivantes) : capture et réplication réelles (C3), créations concurrentes et références hors
ligne (C4, ADR-K4), promotion d'un espace (après C5), C5 à C7, chiffrement de la copie locale (ADR-K5), entrée de
lancement empaquetée du point.

**Points ouverts** :
- **EC-44** (coordination, puis K) : écritures des services au nom d'un connecteur, d'un import, d'une extension ou d'un
  assistant contrôlées objet par objet ; aujourd'hui contrôle à l'entrée seulement (limite écrite, K-5).
- **EC-46** (coordination ; proposition de K dans l'ADR-K3, complément point 4) : identité du poste et données propres
  au poste en mode équipe ; aucun identifiant de poste créé en attendant ; les accords d'extension valent pour tout
  l'espace (tous les postes) ; l'accord propre à un poste n'existe pas (D2-9, suite de R-29).
- Proposition EC-46 à décider ; ADR-0013 et ADR-0014 proposées.
- `access.denied` et l'écran « Membres et rôles » : les conséquences de la règle de liste (M2R2-K-6) et la limite de
  l'extraction ne sont pas encore affichées à l'écran. *Fait en mission 3 (point 5) : « Conséquences pour ce compte »
  avec l'aperçu, et deux règles générales.*

**Fermé hors de K** (déplacé hors des points ouverts en mission 3, M2R7-K-2) : M2R2-K-4 (jeton d'accord d'envoi au
porteur) : fait par M (relance 4 de sa mission 2, `fc8f922`), rien chez K.

### 2026-09-28T19:52Z — Relance 6 de la mission 2 faite — commit `87287c8`

## Relance 6 de la mission 2 (LIV-20260928-1945-K) — compte rendu — 2026-09-28

**Fait** :
1. **M2R5-K-1** : test « port déjà pris » (essai Y8, indépendant du poste) : message exact « Écoute impossible sur
   « 127.0.0.1 » (EADDRINUSE) : vérifiez l'adresse et le port du point. », sortie 2, sans pile ni résolution ; le cas
   `::1` sans IPv6 est marqué `it.skipIf(IPV6)` (ignoré, avec sa raison, sur un poste qui écoute en IPv6 ; exécuté ici,
   conteneur sans IPv6).
2. **M2R5-K-2** (facultatif, fait) : `listenHost` retire aussi les crochets sous TLS (`[::1]` → `::1`) ; `localhost`
   sous TLS reste un nom. Test unitaire.
3. Bilan de la mission 2 ci-dessus (fait, vérifié, limites, hors lot, points ouverts dont EC-44 et EC-46).

**Vérifié** : `npm run verify` vert après fusion de `108b637` : vitest **1209 réussis**, 4 ignorés (112 fichiers) ;
Playwright **61 réussis**, 1 ignoré.

**Limites** : écoute sous TLS avec un vrai certificat non essayée pour `[::1]` (niveau pur seulement) ; Windows et macOS
non vérifiés. Aucune migration nouvelle.

**Questions** : aucune nouvelle.

### 2026-09-28T20:45Z — LIV-20260928-2045-K reçu (relance 6 intégrée ; complément de clôture de la mission 2)

- Fusion de `origin/claude/cool-curie-c6snmd` (`a689ae5` : K `f948956` intégré par `b556182` ; mission 2 proposée à la
  clôture). À traiter : M2R6-K-1 (`[]` sous TLS), M2R6-K-2 (cinq textes du bilan, deux limites), M2R6-K-3 (facultatif).

### 2026-09-28T20:51Z — Complément de clôture fait — commit `d145d3a`

## Complément de clôture de la mission 2 (LIV-20260928-2045-K) — compte rendu — 2026-09-28

**Fait** :
1. **M2R6-K-1** : `listenHost` ne retire des crochets que si leur contenu est non vide ; `checkServerOptions` refuse,
   avec ou sans TLS, un hôte vide ou aux crochets mal formés après `listenHost` (« hôte vide ou crochets mal formés »,
   sortie 2, avant l'écoute). Tests : processus réel sous TLS (fichiers factices, le refus précède leur usage) pour
   `[]`, `[::1`, `::1]`, `[ ]` : sortie 2, message sur la sortie d'erreur, aucune écoute ni résolution ; unitaire
   avec et sans TLS.
2. **M2R6-K-2** : bilan corrigé : (a) M2R2-K-4 fait par M (`fc8f922`), retiré des points ouverts ; (b) accords
   d'extension valables pour tout l'espace en équipe, pas d'accord propre à un poste ; (c) ADR-K3 consignée dans
   l'ADR-0012 (acceptée en partie ; réplication C3 à C5 non faite) ; (d) 47 méthodes de M, dont 17 d'enregistrement ;
   (e) sans TLS, adresse IP littérale **de la boucle locale**. Limite ajoutée : R2-K-3 (chemins sous Windows, casse sous
   macOS) ; M2R6-K-1 corrigé, donc pas de limite.
3. **M2R6-K-3** (facultatif, fait) : `runMain` sépare la sortie d'erreur et la sortie standard (fin sur « close ») ;
   le test `EADDRINUSE` et celui de M2R6-K-1 vérifient que le message est sur la sortie d'erreur et que la sortie
   standard est vide.

**Vérifié** : `npm run verify` vert après fusion de `a689ae5` : vitest **1215 réussis**, 4 ignorés (112 fichiers) ;
Playwright **61 réussis**, 1 ignoré.

**Limites** : écoute sous TLS avec un vrai certificat non essayée ; Windows et macOS non vérifiés. Aucune migration
nouvelle.

**Questions** : aucune nouvelle.

### 2026-09-28T21:41Z — LIV-20260928-2140-K reçu (complément de clôture intégré ; mission 2 achevée)

- Fusion de `origin/claude/cool-curie-c6snmd` (`e70c6a8` : K `da04e70` intégré par `6b24e9e`). Revue
  `2026-09-28-moment-C-mission2r7-K.md` : « intégrable » ; mission 2 achevée, clôture proposée au propriétaire (sa
  décision).
- Aucune demande de code. Consigné pour une mission 3 éventuelle (après un moment A) : M2R7-K-1 (`[0]` sous TLS :
  écoute sur toutes les interfaces, comme `0`), M2R7-K-2 (deux formulations de la fiche), EC-44, EC-46, M2R2-K-6
  (affichage à l'écran « Membres et rôles »), R2-K-3.
- En attente.

### 2026-09-29 — coordination : section « Mission 3 » écrite (moment A), non lancée
- Mission 2 close le 2026-09-29 (décision du propriétaire R-32, périmètre de la mission seulement). Section « Mission 3 —
  prévue, non lancée » ajoutée par la coordination au moment A (P-6, P-7) avec les limites et suites conservées ; aucune
  action attendue avant la livraison du lancement.

### 2026-09-29T08:46Z — LIV-20260929-0850-K reçu (lancement de la mission 3, parties sans pré-câblage)

- Mission 2 close le 2026-09-29 (R-32, périmètre de la mission seulement). Mission 3 autorisée (R-33, développement
  seulement). Fusion de `origin/claude/cool-curie-c6snmd` (`adc8c5c`).
- À faire maintenant : point 5 (suites de la mission 2), point 6 (précisions d'accès des méthodes neuves), ADR
  préparatoire et demandes précises pour P3-1 et P3-2. Points 1 à 4 : après P3-1 et P3-2 revus.

### 2026-09-29T09:00Z — Mission 3, parties sans pré-câblage faites — commit `d796b4f`

## Mission 3, parties sans pré-câblage (LIV-20260929-0850-K) — compte rendu — 2026-09-29

**UC couverts** : UC-36 (suites d'affichage et de limites), UC-42 (point, préparation de C3). Aucune capture ni
réplication (après P3-1 et P3-2).

**A. Point 5 (suites de la mission 2)** :
- **M2R2-K-6** (fait) : `access.effective` rend `consequences` (contrat `access.ts`), propres au compte, sans nom de
  projet : aucun projet dans la liste (refus « (projet non visible) », y compris là où il a des droits) ; N projets où il
  a des droits sans les voir ; permissions limitées à un objet ou à un type → extraction des actions refusée ; compte
  désactivé. Écran « Membres et rôles » : bloc « Conséquences pour ce compte » au-dessus de l'aperçu ; deux règles
  générales ajoutées (liste des projets et refus ; enregistrements et extraction).
- **R2-K-3** : formes `\\localhost\C$\…`, `\\127.0.0.1\c$\…`, `\\?\C:\…`, lecteur substitué, `..` : essayées par
  `path.win32` (même calcul que `relativeWithin`, sans résolution des liens) puis par la résolution de cible de K :
  vues hors de l'espace → ouverture refusée (prudent), examen accordé par une lecture sur n'importe quelle portée
  (limite écrite) ; casse et `/` : dans l'espace. Casse sous macOS : **limite écrite** (non essayé).
- **M2R4-M-6** : **écrit comme limite** (ADR-K1) : même personne, même poste.
- **M2R7-K-1** : **refusé** : entre crochets, seule une adresse IPv6 littérale ; `[0]`, `[127.0.0.1]`,
  `[localhost]` refusés avant l'écoute (sortie 2) ; `[::]` sous TLS reste « toutes les interfaces IPv6 », comme `::`.
- **M2R7-K-2** : ligne M2R2-K-4 déplacée hors des « Points ouverts » ; limite macOS précisée.
- M2R7-K-3 (information) : sorties séparées aussi pour le refus de l'adresse liée et pour `LISTENING`.

**B. Point 6** : aucune méthode neuve dans l'assemblage `adc8c5c` (247 méthodes, 0 sous la règle par défaut ;
`packs` pré-câblé vide). `documents.exportView` (L) n'est pas encore au contrat : précision (lecture, portée
projet) à ajouter dès ses paramètres connus ; règle par défaut prudente en attendant.

**C. ADR-K6** (proposée) : état initial par l'archive de sauvegarde et backend embarqué dans le point ; coffre
illisible ; `sync.node` (toujours permise) ; exécution planifiée sous le compte qui a planifié ; demandes précises pour
P3-1 (`CapturedCall`, crochet dans la transaction de l'appel de premier niveau avec profondeur d'appel, déclarations par
module, rejeu, identifiants imposés, tests) et P3-2 (`authorizeWrite`, `dryRun`, décision simulable). Demande **K-11**.

**Vérifié** : `npm run verify` vert après fusion de `adc8c5c` : vitest **1498 réussis**, 4 ignorés (130 fichiers) ;
Playwright **63 réussis**, 1 ignoré, dont `access-consequences.spec.ts` (compte en écriture seule : conséquence
affichée). Tests ajoutés : `access-mission3.test.ts`, `access-paths-win32.test.ts`, `access-consequences.spec.ts` ;
`sync-point.test.ts` et `sync-review-m2r2.test.ts` étendus.

**Limites** : Windows et macOS non vérifiés (chemins essayés par `path.win32` seulement) ; aucune migration nouvelle ;
aucune dépendance nouvelle.

**Questions** : K-11 (en attente d'une réponse).

### 2026-09-29T09:16Z — LIV-20260929-0955-K reçu (réponse à K-11 ; précisions d'accès)

- Fusion de `origin/claude/cool-curie-c6snmd` (`2f919e8`). Réponse REP-20260929-0945-K-11 lue (et REP-20260929-0905-N-7
  pour le contexte de N).

### 2026-09-29T09:23Z — Suites de LIV-20260929-0955-K faites

## LIV-20260929-0955-K — compte rendu — 2026-09-29

- **K-11** : statut « répondue » ; ADR-K6 mise à jour : (a), (b), (c) retenues ; **point 4 corrigé** (règle de N :
  exécution planifiée seulement sous le compte actif du poste qui l'a planifiée, sinon report tracé ; aucune exécution
  sous un compte non actif) ; (e) : écart « plusieurs transactions par appel de premier niveau » consigné, avec la
  proposition de K pour un appel interrompu (gardé « interrompu », jamais envoyé ni rejoué en silence, présenté).
- **Point 6** : aucune des méthodes annoncées n'est encore sur `claude/cool-curie-c6snmd` (`documents.exportView`
  sur la branche de L, `packs.*` sur celle de G, `ui.panel` et capture à venir) : **propositions** écrites dans la
  fiche (tableau « Précisions d'accès proposées… »), **aucun code** avant leur intégration ; règle par défaut prudente
  en attendant. `packs.export` : lecture, portée espace (comme `studio.exportPack`).
- **Vérifié** : `npm run verify` vert après fusion de `2f919e8` : vitest **1502 réussis**, 4 ignorés (131 fichiers) ;
  Playwright **64 réussis**. Aucun code modifié dans cette livraison (fiche seulement).
- **Questions** : aucune nouvelle.

### 2026-09-29T11:20Z — LIV-20260929-1120-K reçu (P3-1 et P3-2 revus : points 1 à 4 débloqués)

- Fusion de `origin/claude/cool-curie-c6snmd` (`6d7cbc0`). Lus : `COLLABORATION.md` §5.1, revues du pré-câblage
  P3-1/P3-2 et de sa levée, revue P3-6. Travail en tranches : (1) décision d'accès et précisions ; (2) capture et
  journal local ; (3) inscription d'un poste ; (4) réplication.

### 2026-09-29T11:32Z — Tranche 1 faite — commit `51d3031`

## Mission 3, tranche 1 (LIV-20260929-1120-K) — compte rendu — 2026-09-29

**UC couverts** : UC-36 (écritures de service, rejeu, propositions, précisions), préparation d'UC-42.

**Fait** :
- **Point 4 (D3-3, EC-44)** : `src/core/access/service-writes.ts` (`decideServiceWrite`, logique pure) ; le module
  `access` installe la décision (`ctx.writes.setAuthorizer`) : mode individuel, tout permis ; mode équipe, décision
  pour le **compte de l'opération** (compte inconnu, absent ou désactivé : refus prudent), par la règle de la méthode
  équivalente, sur la cible résolue par le noyau (projet, type, objet, valeurs) ; message « Écriture refusée pendant
  l'import : … », projet masqué hors de la liste du compte de l'opération ; décision à blanc identique.
- **P31-5** : `callerAccount` : pendant un rejeu (`callInfo().replayed`), garde, trace du refus et filtre des
  résultats décident pour le compte auteur (`session.actor`) ; compte auteur inconnu : refus prudent.
- **P36-1** : `proposals.create` : `firstOf [item('itemId'), newItem(…)]` (modification, transition : objet courant).
- **P36-2 (tranché)** : « accepter » **ne vaut pas** « écrire » : accepter ou rejeter reste une capacité propre (rôle
  « Valideur », qui n'a pas `items.update`), mais évaluée sur **l'objet visé** (modification, transition) ou sur
  **l'objet à créer** (création : projet, type, valeurs proposées), règle `proposal` (`targets.ts`) ; un valideur limité
  au type « action » n'accepte que les propositions sur des actions. L'application par politique garde son contrôle
  d'écriture interne.
- **Précisions (point 6), méthodes intégrées** : `documents.exportView` (lecture, projet) ; `packs.list`, `get`,
  `resolveTemplates` (lecture, espace, toute portée) ; `packs.read` (idem, `sources: ['path']`) ; `packs.create`
  (écriture, espace) ; `packs.import` (écriture, espace, `sources: ['path']`) ; `packs.export` (**lecture**, espace, capacité
  propre, comme `studio.exportPack`). Nouveau groupe « Packs d'éléments ». 255 méthodes, aucune sous la règle par défaut.
  `extensions.panels`, `extensions.panelAction` (N-8), `recordings.setAutoRetention` (M-6) : pas encore intégrées ;
  propositions retenues telles quelles (lecture du projet ou de l'espace ; écriture comme `extensions.run`, portée du
  projet du panneau ; administration, espace) ; code après intégration.
- **Déclarations (choix de conception)** : `access` : tables répliquées `access_settings`, `access_accounts`,
  `access_roles`, `access_assignments` (mêmes droits sur tous les postes ; rejeu sous le compte auteur) ;
  `access_local_choices` propre au poste ; non captées : `access.selectAccount`, `leaveAccount`, `enableTeam`,
  `disableTeam`. Identifiants des comptes, rôles et attributions par `session.newEntityId()`. `sync` : `sync_point`
  propre au poste. **Limite écrite** : le passage en équipe et le retour au mode individuel ne sont pas répliqués (faits
  avant l'inscription ; le retour au mode individuel d'un poste inscrit sera refusé à la tranche 3).
- **LP36-4 (proposition, pas une obligation)** : l'audit d'équipe devrait nommer le **compte de l'opération** pour une
  écriture de service (aujourd'hui auteur = compte actif du poste ; le compte de l'opération est dans la décision et,
  pour une politique, dans `decidedBy`) : proposer à la coordination que `runServiceOperation` fasse de ce compte
  l'auteur des événements, ou l'ajoute aux données de chaque événement.
- **M2-G-12, P36-13 (information)** : pris en compte dans la conception : méthodes de pack à chemin local jamais
  captées (fichier par C5, puis appel capturable) ; `proposals.accept` sans `rev` : révision de base = celle de la
  proposition (C4).

**Vérifié** : `npm run verify` vert après fusion de `6d7cbc0` : vitest **1644 réussis**, 7 ignorés (143 fichiers) ;
Playwright **67 réussis**. Tests : `access-service-writes.test.ts` (3, avec la garde réelle et le rejeu réel du port
`sync`), `access-precisions-mission3.test.ts`. Mutations rejouées puis annulées : compte du poste au lieu du compte
auteur ; ancienne cible de `proposals.accept` ; décision non installée : **toutes détectées**.

**Suite** : tranche 2 (capture et journal local, P31-4, P31-6, P31-10, présentation « écrit localement, non
synchronisé »).

### 2026-09-29T11:56Z — Points 1 à 3 faits (capture et journal, inscription, réplication C3) — commit `8c26e26`

## Mission 3, points 1 à 3 (LIV-20260929-1120-K) — compte rendu — 2026-09-29

**UC couverts** : UC-42 (réplication C3, première partie ; état **« testé sur serveur simulé »**, jamais « vérifié » :
la recette sur deux PC Windows reste à faire, EC-01), UC-36 (rejeu sous le compte auteur).

**Fait** :
1. **Capture et journal local (point 1)** — crochet `ctx.capture.setHook` installé par `sync` ; journal dans des tables
   **propres au poste** (migration nouvelle `sync.0002_journal` : `sync_ops`, `sync_received`, `sync_state`,
   `sync_authority_log` ; `sync.0001_point` inchangée). Seulement pour un poste inscrit ; jamais un rejeu ni une écriture
   hors appel ; identifiants du journal = ceux de l'opération (jamais `newEntityId`). État décidé sur la **fin d'appel**
   (`finalState`, `src/core/sync/journal.ts`) : `pending` (une transaction, capturable) ; `local` (raison du contrat :
   module non déclaré, chemin local, externe, secret… ; ou **plusieurs transactions**, P31-6) ; `interrupted` (appel
   échoué après une transaction ; opération restée ouverte à la réouverture = poste arrêté, P31-6) ; méthodes du poste
   et choix du compte jamais présentés ; trace d'un refus hors opération (garde, et désormais délégation). Horodatage
   logique posé par `sync` (nœud du coffre). **P31-4** : aucune boucle ni minuterie ; synchronisation à la demande
   (`sync.syncNow`, bouton), donc rien n'est armé dans un appel.
2. **Inscription (point 2)** — `sync.register` : nœud attribué par le point, gardé dans le coffre (`sync/node-<espace>`,
   lié à l'adresse) ; `sync.node` (toujours permise, non captée) : `individual`, `unavailable`, `not-registered`,
   `unreadable`, `registered` ; **coffre illisible** : non inscrit, file conservée non envoyée, nouvelle écriture non
   journalisée ; réinscription = nouveau nœud, opérations en attente de l'ancien nœud passées « locales »
   (`old-node`), jamais renvoyées en silence ; `sync.forget` efface aussi le nœud, jamais la file. **Jeton par compte** :
   `sync.issueAccountToken`, `sync.revokeAccountToken` (premier administrateur, jeton d'amorçage du point, jamais conservé
   sur le poste) ; empreintes gardées **hors de l'espace** (fichier du point). `sync.join` : un poste rejoint l'espace par
   l'état du point (archive de sauvegarde, `backup.restore`), puis s'inscrit. Retour au mode individuel refusé tant que
   le poste est inscrit.
3. **Réplication (point 3)** — **autorité du point** (`src/backend/sync-server/authority.ts`) : même backend embarqué,
   état initial = archive de sauvegarde (`POS_SYNC_DATA`, `POS_SYNC_ARCHIVE`), rejeu par le même dispatcher sous le
   compte auteur (port `capture.replay` du module `sync`), une opération à la fois (ordre total = numéro du point),
   opération d'un autre compte que celui du jeton refusée, **idempotence** (P31-10 : identifiant déjà reçu → « doublon »
   avec le résultat d'origine, jamais rejouée). Protocole `project-os-sync/1` (`src/core/sync/protocol.ts`, formes
   validées des deux côtés). **Poste** : envoi des opérations en attente (compte du jeton), puis réception et rejeu
   (sous le compte auteur, heure d'origine) ; opérations déjà appliquées jamais rejouées ; refus du point conservé et
   présenté ; opération reçue non applicable ici présentée. `SyncOperation` dérivée de `CapturedCall` (A3-K-3).
4. **Écran** : « Inscription et synchronisation » (état du nœud, « Inscrire ce poste », « Synchroniser maintenant ») et
   « Journal de ce poste » (compteurs, opérations non synchronisées avec leur motif, opérations reçues non appliquées).
5. **Précisions d'accès** : `sync.register`, `issueAccountToken`, `revokeAccountToken` : administration ; toujours
   permises (motif écrit) : `sync.node`, `sync.join` (avant l'ouverture de l'espace), `sync.syncNow` (chaque opération
   est contrôlée pour son auteur), `sync.journal` (présente ses refus à une personne qui vient de perdre ses droits).
   **Liste des méthodes toujours permises : 30** (plafond du test : 30 ; K-11 (c) prévoyait 27 : `join`, `syncNow`,
   `journal` s'y ajoutent, motifs écrits).

**Vérifié** : `npm run verify` vert (commit `8c26e26`) : vitest **1650 réussis**, 7 ignorés (144 fichiers) ; Playwright
**67 réussis**. `tests/integration/sync-replication.test.ts` (4 tests, deux instances et un point) :
- inscription, poste qui rejoint, **modifications croisées** (mêmes objets et identifiants des deux côtés, historique au
  nom de l'auteur), **coupure réseau et reprise** (file gardée), **droit retiré pendant un travail hors ligne**
  (opération refusée par le point, conservée et présentée ; retrait reçu ensuite), **doublon** (jamais rejoué),
  opération d'un autre compte envoyée directement au point (refusée, rien d'appliqué), **révocation**, jetons absents
  des bases des trois espaces, nœud non déduit de l'espace après `sync.forget` ;
- journal : « écrite localement, non synchronisée » (`meetings.schedule`, module non déclaré), refus et choix du compte
  jamais journalisés, poste arrêté → interrompue, retour au mode individuel refusé ;
- point en **processus séparé** (`main.ts`, mode autorité) : archive exigée au premier démarrage (sortie 2), inscription,
  envoi ; le jeton d'amorçage n'envoie ni ne reçoit d'opérations ;
- coffre illisible après l'inscription.
Mutations rejouées puis annulées, **toutes détectées** : rejeu journalisé, doublon non détecté par le point, compte du
jeton non vérifié, plusieurs transactions rejouées. e2e `sync.spec.ts` : état, inscription impossible sans jeton ni
coffre (conteneur Linux sans trousseau : l'inscription n'est exercée que par les tests d'intégration).

**Limites écrites (C3)** :
- **Seuls le noyau et `access` déclarent leur réplication** : les opérations des autres modules (réunions, documents,
  risques, budget, connecteurs, imports, extensions, enregistrements…) restent « écrites localement, non
  synchronisées » tant que leur responsable ne les déclare pas (et ne prend pas ses identifiants par `newEntityId`).
- Méthodes à chemin local (25, §5.1), `workspace.rename`, passage en équipe et retour au mode individuel : non
  répliqués ; opérations à plusieurs transactions et interrompues : locales.
- Opération refusée par le point : **conservée localement** (présentée), jamais annulée ici (C4) ; modifications
  concurrentes d'un même objet et créations concurrentes (références, codes) : refusées par le rejeu (révision,
  unicité), présentées (C4, ADR-0013).
  *Annotation (relance LK3, revue LK3-6) : inexact pour les références. Une création concurrente d'objet est
  appliquée partout, chaque poste attribuant la référence suivante de son compteur ; les écarts de références sont
  détectés et présentés (M3-K-1), jamais corrigés en C3. Seuls un code de projet en double et une révision dépassée
  sont refusés. Voir ADR-K4 et ADR-K6 (limite corrigée).*
- Envoi seulement des opérations du compte dont le jeton est sur ce poste (une personne par poste en C3) ; seul le
  jeton d'amorçage émet et révoque les jetons ; synchronisation à la demande (pas de boucle de fond).
- Le point garde l'état initial en mémoire le temps de l'envoyer (archive entière) ; pas de TLS mutuel ; limiteur
  partagé derrière une même adresse.
- Horodatages : l'heure d'origine est transmise au rejeu (`at`) ; l'historique (`events`) est reproduit par le rejeu,
  jamais copié.
- Non vérifié : Windows, macOS, deux PC réels, résolveur réel, TLS avec un vrai certificat pour le point en mode
  autorité.

**Questions** : aucune nouvelle. Proposition LP36-4 (auteur des écritures de service) rappelée dans la tranche 1.

### 2026-09-29T12:57Z — LIV-20260929-1305-K reçu (mission 3 intégrée sous réserves ; relance)

- Fusion de `origin/claude/cool-curie-c6snmd` (`d1f6784`). Revue `2026-09-29-moment-C-mission3-K.md` lue : réserves
  M3-K-1 à M3-K-6, M3-K-8, M3-K-12 ; mineurs M3-K-7, M3-K-9 à M3-K-11, M3-K-15, M3-K-17 ; EC-52 (ADR audio) ; précisions
  des méthodes de capture de M.

### 2026-09-29T13:18Z — Relance de la mission 3 faite — commit `721729f`

## Relance de la mission 3 (LIV-20260929-1305-K) — compte rendu — 2026-09-29

**UC couverts** : UC-42 (C3 : sécurité du point, références, atomicité, présentation), UC-36 (précisions d'accès).

**Fait** :
- **M3-K-3** : compte désactivé refusé sur **toutes** les routes de compte du point (ops, état initial, inscription,
  envoi, santé) : « Compte désactivé : accès au point refusé. » ; état lu dans l'espace du point à chaque requête ;
  la réactivation rend l'accès. **Limite écrite** : la désactivation ne révoque pas le jeton (refus tant que le compte
  reste désactivé ; révocation explicite pour un retrait définitif).
- **M3-K-4** : nom de l'auteur imposé par le point (compte du jeton, lu dans `access_accounts`), aussi dans
  l'opération distribuée.
- **M3-K-11** : nœud de l'envoi attribué à ce compte par ce point ; horodatage lisible et du même nœud ; heure non future
  (5 min de marge). Heures anciennes admises (limite).
- **M3-K-1** : le point rend et distribue les **références qu'il attribue** ; chaque poste compare et enregistre l'écart
  (`sync_divergences`, migration nouvelle `sync.0003_references` ; `sync.0002_journal` inchangée), présenté dans le
  journal et à l'écran (« Références différentes du point »). **Limite exacte** : les références divergent encore
  (détectées et présentées, **jamais corrigées**) ; numérotation définitive par le point : C4 (ADR-K4).
- **M3-K-2** : ligne du journal du point écrite **dans la transaction du rejeu** (crochet du point) ; réception d'un poste
  de même ; sans journal, pas d'objet (test de panne).
- **M3-K-17** : envois découpés (4 Mio, 200 opérations) ; une opération trop volumineuse passe « locale »
  (`too-large`), présentée, sans bloquer la file.
- **M3-K-5** : `status` et `test` ne rejettent plus un coffre illisible (jeton « illisible », écran accessible) ;
  `sync.register` **toujours permise** (titulaire d'un jeton de compte ; motif écrit ; plafond du test relevé à **31**).
- **M3-K-6** : en équipe avec un point configuré, une écriture d'un poste non inscrit est journalisée « locale : poste non
  inscrit » (renvoyable après inscription) ; à l'inscription du poste d'origine, **concordance** avec le dernier
  événement de contenu du point : écritures faites après l'état initial → inscription refusée, écritures nommées.
- **M3-K-7** : renvoi **explicite** (`sync.syncNow({ resend })`, bouton « Renvoyer ») des opérations de l'ancien nœud ou
  du poste non inscrit.
- **M3-K-9** : rejoindre, émettre et révoquer un jeton : **par l'API et les tests seulement** (dit à l'écran et ici) ;
  message de `sync.register` corrigé ; `sync.join` vérifie le dossier cible **avant** de fermer l'espace ouvert (une
  restauration avant fermeture exigerait la permission de restauration du compte ouvert).
- **M3-K-10** : trois textes mis à jour (écritures indirectes, test de connexion, limite du contrôle local).
- **M3-K-8** : tests des gardes K5, K8, K9/K10 (compte désactivé), K12, K13, K14, K15, K16, K19, K20, K24.
- **M3-K-12 / EC-52** : ADR-K7 (options, recommandation (a)) ; limite présentée à l'écran ; demande **K-12**.
- **M3-K-13** (information) : « chaque poste reçoit une copie complète de l'espace », présenté à l'écran.
- **M3-K-15** : listes des fichiers ci-dessous (et pour la tranche 1 et les points 1 à 3) ; LP36-4 : reçue par la
  coordination, rien à faire.
- **Précisions (M intégré)** : `recordings.setAutoRetention` (administration, espace) ; `startCapture` (écriture,
  objet réunion) ; `appendCapture`, `pauseCapture`, `resumeCapture`, `stopCapture`, `abortCapture`, `recoverCapture`
  (écriture, cible par le crochet du module : `captureId` → réunion) ; `captures` (lecture, objet réunion). 271
  méthodes, aucune sous la règle par défaut. `extensions.panels`, `panelAction` : après l'intégration de N.

**Vérifié** : `npm run verify` vert (commit `721729f`, fusion de `d1f6784`) : vitest **1728 réussis**, 7 ignorés (148
fichiers) ; Playwright **68 réussis**, 1 ignoré. `tests/integration/sync-review-m3.test.ts` (12 tests). Mutations de la
revue rejouées puis annulées, **toutes détectées** : K3 (M3-K-3), K5, K8, K12, K13, K14, K15, K16, K19, K20, K24, **K26**
(nom imposé), journal du point hors transaction (M3-K-2), nœud non vérifié (M3-K-11).

**Fichiers modifiés** :
- relance (`721729f`) : `src/backend/modules/access/service.ts`, `src/backend/modules/sync/index.ts`,
  `src/backend/modules/sync/service.ts`, `src/backend/sync-server/authority.ts`, `src/backend/sync-server/server.ts`,
  `src/core/access/catalog.ts`, `src/core/contracts/api/sync.ts`, `src/core/sync/journal.ts`,
  `src/core/sync/protocol.ts`, `src/renderer/features/sync/SyncPage.tsx`, `tests/integration/sync-review-m3.test.ts`,
  `tests/unit/access-precisions-mission3.test.ts`, `tests/unit/access.test.ts`, `docs/chantiers/K-collaboration.md` ;
- tranche 1 (`51d3031`) : `src/backend/modules/access/index.ts`, `src/backend/modules/access/service.ts`,
  `src/backend/modules/sync/index.ts`, `src/core/access/catalog.ts`, `src/core/access/index.ts`,
  `src/core/access/service-writes.ts`, `src/core/access/targets.ts`, `tests/integration/access-service-writes.test.ts`,
  `tests/unit/access-precisions-mission3.test.ts` ;
- points 1 à 3 (`8c26e26`) : `src/backend/modules/access/index.ts`, `src/backend/modules/access/service.ts`,
  `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`, `src/backend/sync-server/authority.ts`,
  `src/backend/sync-server/main.ts`, `src/backend/sync-server/server.ts`, `src/core/access/catalog.ts`,
  `src/core/contracts/api/sync.ts`, `src/core/sync/index.ts`, `src/core/sync/journal.ts`,
  `src/core/sync/operations.ts`, `src/core/sync/protocol.ts`, `src/renderer/features/sync/SyncPage.tsx`,
  `tests/e2e/sync.spec.ts`, `tests/integration/sync-replication.test.ts`, `tests/integration/sync-review-m2r2.test.ts`,
  `tests/integration/sync.test.ts`, `tests/unit/sync.test.ts`.

**Limites** : références divergentes détectées, non corrigées (C4) ; désactivation sans révocation automatique ;
heures anciennes admises ; une personne par poste pour l'envoi ; Windows, macOS et deux PC réels non vérifiés.

**Questions** : **K-12** (en attente d'une réponse).

### 2026-09-29T16:11Z — LIV-20260929-1615-K reçu (relance intégrée, levée sous réserves ; réponse K-12)

- Fusion de `origin/claude/cool-curie-c6snmd` (`09e08ea`). Lus : vérification de levée `2026-09-29-levee-relance-mission3-K.md`
  (LK3-1 à LK3-10) et REP-20260929-1545-K-12 (option (a), valeur prudente réversible ; contrat `stationFileDirs`).

### 2026-09-29 — Relance LK3 (LIV-20260929-1615-K) : compte rendu

UC couverts : UC-30, UC-31 (droits de l'équipe), UC-42 (collaboration C3) ; EC-52. Nature : corrections de la revue de
levée (LK3-1 à LK3-10), application de la réponse K-12, précisions N-8.

1. **Données propres au poste (K-12, LK3-7)** — *fait, testé* : `src/backend/modules/sync/station.ts` retire, dans un
   espace restauré et pas encore ouvert, les tables `stationTables` et les dossiers `stationFileDirs` de **tous les
   modules** (aucune liste codée en dur ; `sync_divergences`, journal, choix du compte compris). Appelé au premier
   chargement de l'état initial par le point (`openPointWorkspace`) et par `sync.join` entre la restauration et
   l'ouverture ; `prepareJoined` ne vide plus rien lui-même. Clés étrangères contrôlées après le retrait (annulation
   et message exact si une table répliquée pointe vers une ligne retirée). Test : archive avec audio importé et
   transcription (moteur simulé) → aucune ligne des 7 tables d'enregistrement ni dossier `files/recordings` au point
   et sur le poste qui rejoint ; le poste d'origine garde tout. **Limite** : sur ma base, `recordings` ne déclare
   encore rien (déclaration de M sur sa branche, identique à celle du test, non intégrée) : l'audio n'est retiré dans
   le produit assemblé qu'après cette intégration.
2. **LK3-1** — *fait, testé* : le point borne `GET /v1/ops` à 8 Mio (au moins une opération ; `PULL_TARGET_BYTES`,
   réglable pour les essais) ; le poste redemande tant que son numéro avance et reste sous `last`, accepte 48 Mio par
   réponse ; message exact selon la cause (injoignable, délai, réponse trop volumineuse). Tests : E21 rejoué (90
   actions de 99 000 « é », plus de 16 Mio : A reçoit les 90) ; borne de 2 Kio (opération plus grande seule, 7 reçues
   en plusieurs réponses).
3. **LK3-2** — *fait, testé* : heure en avance de plus de 5 min → réponse transitoire `retry` (code `CLOCK`), **sans
   trace au point** ; les opérations suivantes du lot attendent aussi (ordre gardé) et les lots suivants ne partent
   pas ; l'opération reste « à envoyer » avec son motif ; décalage mesuré à chaque envoi (`pointTime`) et présenté
   (`SyncStatus.clockOffsetMs`, bandeau de l'écran, message de `syncNow`, compteur `waiting`). Horloge corrigée : une
   opération datée après l'heure actuelle du poste prend l'heure actuelle à l'envoi (motif gardé au journal). Test
   « horloge +10 min, création puis modification, puis horloge corrigée et renvoi » : 2 gardées, rien au point, puis
   2 appliquées dans l'ordre et reçues par A. Heure illisible : toujours refusée.
4. **LK3-3, LK3-4** — *fait, testé* : concordance du poste d'origine fondée sur les **tables répliquées** déclarées
   (empreinte SHA-256 du contenu de chaque table, indépendante de l'ordre des lignes ; `concordance.ts`, rendue par
   `/v1/register`) ; refus : tables différentes et écritures nommées. Un export des données après l'archive ne fait
   plus refuser (E24). À une inscription d'origine concordante, les écritures « poste non inscrit » sont closes
   (motif `in-point-state`, non renvoyables) (E19 rejoué avec nouvelle archive et nouveau point).
5. **LK3-8** — *fait, testé* : une erreur `INTERNAL` du rejeu n'est jamais journalisée au point ; réponse 500 « nouvel
   essai possible » ; l'opération reste « à envoyer » ; nouvel essai appliqué (panne simulée par un déclencheur SQL).
   **Limite** : une erreur interne persistante bloque l'envoi de ce poste à cette opération (message présenté).
6. **LK3-9** — *fait, testé* : réinscription d'un poste inscrit dont le nœud est lisible : refusée sans
   `confirm: true` (motif exact) ; toute inscription refusée si le compte choisi sur le poste n'est pas le titulaire
   du jeton (sans compte choisi, juste après `sync.join`, le jeton seul décide). Bouton « Réinscrire ce poste… » avec
   confirmation. Le choix du compte local reste non authentifié (`LIMIT_NOTICE`).
7. **LK3-5** — *fait* : tests L4 (nœud d'un autre compte), L5 (`hlc` d'un autre nœud), L8 (écart détecté à la
   réception), L11 (réception dans la transaction du rejeu : déclencheur qui fait échouer la trace → pas d'objet),
   L20 (205 opérations envoyées ; le point refuse un lot de plus de 200, `MAX_PUSH_OPS`), K9 (autorité appelée
   directement, compte désactivé). Mutations vérifiées à la main (8, toutes détectées) : retrait au point, retrait au
   `join`, borne de `pull`, boucle de réception, `INTERNAL`, concordance, clôture `in-point-state`, compte du jeton.
8. **LK3-6, LK3-10** — *fait* : ADR-K4 (collisions) et ADR-K6 (limite C3) corrigées ; ancien compte rendu annoté ;
   ADR-K7 corrigée (transcriptions en base ; réunions non synchronisées en C3 ; options (a′), (d), (e) ajoutées comme
   options du propriétaire) ; K-12 : répondue.
9. **N-8** — *fait, testé* : `extensions.panels` = lecture (groupe « projets », comme `projects.get`), portée du
   projet donné ou de l'espace ; `extensions.panelAction` = écriture (groupe « extensions », comme `extensions.run`),
   portée du projet du panneau ou de l'espace. Test en mode équipe (`tests/integration/access-panels.test.ts`).

**Contrats modifiés (K seul)** : `src/core/sync/protocol.ts` (`MAX_PUSH_OPS` 200, `PULL_TARGET_BYTES`, résultat
`retry`, `pointTime`, `replicated`), `src/core/contracts/api/sync.ts` (`SyncStatus.clockOffsetMs`,
`SyncRunResult.waiting`, `sync.register { confirm? }`), `src/core/sync/journal.ts` (motif `in-point-state`).
Aucune migration nouvelle ; migrations intégrées inchangées.

**Vérifié** : `npm run verify` vert : typecheck, `lint:boundaries`, `lint:overlaps` ; vitest **1821 réussis**, 7 ignorés
(156 fichiers) ; Playwright **71 réussis**. Essai d'intégration (copie de travail jetable, non poussée) : ma relance
fusionnée avec `origin/claude/chantier-m-fournisseurs`, test des données propres au poste lancé avec les **vraies**
déclarations de M (sans surcharge d'essai) : 12/12 réussis (audio et transcription absents du point et du poste qui
rejoint). **Non vérifié** : comportement sous Windows (chemins de `files/`, suppression des dossiers audio).
**Ouvert** : règle de partage des enregistrements (propriétaire : (a′), (b), (d), (e)) ; K-8 et entrée empaquetée du
point inchangés.

### 2026-09-29T23:42Z — LIV-20260929-2345-K reçu (relance LK3 intégrée, levée sous réserves ; décision R-35)

- Fusion de `origin/claude/cool-curie-c6snmd` (`95d065a`). À lire : `2026-09-29-levee-relance2-mission3-K.md`
  (LK4-1 à LK4-11) et REP-20260929-2215-R-35 (partage des enregistrements au choix de l'utilisateur ; ADR avant tout code).

### 2026-09-30 — Relance LK4 (LIV-20260929-2345-K) : compte rendu

UC couverts : UC-30, UC-31, UC-42 ; EC-52 ; conception de `UC42.partage-enregistrements` (R-35).

1. **LK4-1** (réserve) — *fait, testé* : `restoreWithoutStationData` (`station.ts`) restaure dans un dossier de
   préparation voisin, y retire les données propres au poste, puis renomme en cible (point au premier démarrage,
   `sync.join`) ; dossier de préparation d'un essai interrompu retiré au démarrage suivant ; suppressions et renommage
   avec reprises. Tests : arrêt simulé (restauration laissée en préparation, audio compris) → démarrage suivant sans
   audio (octets de l'audio absents de tout le dossier du point) ; échec du retrait (clé étrangère, M6) → aucun
   `espace`, aucune préparation, démarrage suivant réussi. `EBUSY` réel sous Windows : non vérifié.
2. **LK4-2** (réserve) — *fait, testé* : règle `optionalProject` avec `workspaceWhen` ; `extensions.panels` et
   `extensions.panelAction` visent l'espace quand `placement = 'workspace'`, projet fourni ou non. Tests E7 (deux
   combinaisons) : refusés.
3. **LK4-3** — `sync.join` inscrit avec confirmation ; test « rejoindre de nouveau le même espace ».
4. **LK4-4** — noms de premier niveau de `files/` comparés sans la casse ; test `files/Recordings`.
5. **LK4-5** — une reprise d'une requête idempotente (`GET`, envoi dédoublonné) sur `UND_ERR_SOCKET` ou
   `ECONNRESET` ; test par un relais qui coupe la première lecture ; serveurs des tests de K à 120 s de délai de
   connexion.
6. **LK4-6** — réception bornée (2000 réponses, 30 min) ; message « Réception interrompue après N réponse(s) du point :
   à reprendre » ; test avec un point défectueux.
7. **LK4-7** — heure d'origine gardée (nouvelle migration `sync.0004_origin_at`, colonne `origin_at`, présentée au
   journal même après application) ; heure ramenée au plus à celle de l'opération locale suivante. Test : V1 saisie à
   +10 min, V2 après correction : au point, V1 datée au plus tard comme V2 ; heure d'origine au journal.
8. **LK4-8** — le poste envoie le compte choisi (`expectedAccountId`) ; le point refuse avant d'attribuer un nœud ;
   test : deux refus, nombre de nœuds inchangé.
9. **LK4-9** — tests M6 (clé étrangère), M11 (E10 : lot « +10 min puis à l'heure » : deux `retry`, rien au point),
   M14 (205 opérations, une gardée dans le premier lot : aucun lot suivant envoyé), M16 (réponse 500), M23
   (`transportMessage`). Mutations vérifiées à la main : 14 détectées sur 14 effectives (une quinzième, sans effet sur
   le comportement, écartée).
10. **LK4-11** — limites écrites dans l'ADR-K7 (déclaration de M, `actors`, point créé avant cette version et sa purge
    manuelle, absence d'e2e de l'écran).
11. **R-35** — **ADR-K8 prête pour la revue** (qui choisit : trois possibilités sans trancher ; mécanisme (b1) ou (b2),
    (b2) recommandée ; LK4-10 : options (c1) à (c5) ; audio et C5 ; tests) ; question **K-13** à la coordination
    (relecture par M). **Aucun code de partage.**

**Contrats modifiés (K seul)** : `protocol.ts` (`registerRequestSchema`), `api/sync.ts`
(`SyncJournalEntry.originAt`), `access/targets.ts` (`workspaceWhen`). Nouvelle migration `sync.0004_origin_at`
(les quatre migrations intégrées inchangées).

**Vérifié** : `npm run verify` vert (commit `24c210d`) : typecheck, `lint:boundaries`, `lint:overlaps` ; vitest
**1851 réussis**, 7 ignorés (156 fichiers) ; Playwright **72 réussis**. Base : `95d065a` (déclaration de M intégrée).
**Non vérifié** : Windows (`EBUSY`, renommage sous antivirus). **Ouvert** : K-13 (ADR-K8, LK4-10, « qui choisit »).

### 2026-09-30T10:42Z — LIV-20260930-1040-K reçu (relance LK4 levée ; ADR-K8 à reprendre, réponse à K-13)

- Fusion de `origin/claude/cool-curie-c6snmd` (`561a63e`). À lire : `2026-09-30-levee-relance-LK4-K.md` (LK5-1 à LK5-4)
  et `2026-09-30-revue-ADR-K8.md` (ADK8-1 à ADK8-15, Q1 à Q7). Aucun code de partage avant la nouvelle revue.

### 2026-09-30T10:49Z — Relance LK5 (LIV-20260930-1040-K) : compte rendu

UC couverts : UC-30, UC-31, UC-42 ; EC-52 ; conception de `UC42.partage-enregistrements` (R-35).

1. **ADR-K8, révision 2** (réponse à K-13) — *documentation seulement, aucun code de partage* : (b1) écartée ; (b2)
   remplacée par (b3) (métadonnées captées dans `recordingShares.*`, texte hors du journal, servi par le point selon
   les droits de lecture au moment de la demande, supprimé à l'arrêt et à la purge) ; file durable des purges ; copie
   autonome rattachée au projet ; tableau des six chemins ; droits par option de Q1 sans trancher ; accords et
   destinataires ; contenu de la copie ; prérequis C5 ; limite des sauvegardes ; tests complétés ; **un seul ajout de
   contrat additif proposé** (`ReplicationDeclaration.sharedContent`). Question **K-14** (nouvelle revue) ; K-13
   répondue ; Q1 à Q5 au propriétaire par la coordination. EC-54 : aucune question de M reçue à cette heure.
2. **LK5-1** — *fait, testé (E9)* : opérations « à envoyer » d'un autre nœud que celui du coffre passées « ancien
   nœud », renvoyables (à la synchronisation et à la lecture du journal) ; limite écrite (ADR-K7).
3. **LK5-2** — *fait, testé* : échec du retrait sur fichier verrouillé : `UNSUPPORTED` « un fichier est verrouillé par
   un autre programme (antivirus ou indexation ?) … Rien n'a été créé ; réessayez » ; après un échec de `sync.join`,
   l'espace ouvert auparavant est rouvert ; limite LK5-5 écrite.
4. **LK5-3** — *fait* : essais repris dans les tests de K : E3b et E3c (verrou persistant, point ancien dont l'état
   contient l'audio), E5a à E5e (relais : envoi traité puis coupé, inscription et jeton jamais repris, deux coupures,
   `localhost`), verrou passager (suppression et renommage repris ; reprises désormais écrites en boucle explicite,
   `rmWithRetry`, `renameWithRetry`). Verrous simulés (`EBUSY`) ; **Windows réel non vérifié**.
5. **Mutations vérifiées à la main** (9 sur 9 détectées, fichiers restaurés) : Q4 (`sync.join` restauré directement
   puis retrait), Q6 (suppression sans reprise), Q7 (renommage sans reprise), Q10 (reprise de tout `POST`), Q11
   (plusieurs reprises), Q12b (`ECONNRESET` non repris), LK5-1 (opérations d'un autre nœud laissées en attente),
   LK5-2a (espace précédent non rouvert), LK5-2b (message brut). Rappel LK5-4 : les 14 mutations de la relance LK4
   étaient : retrait sans préparation, préparation non nettoyée, casse, contrôle des clés étrangères, cible de
   l'accueil, `sync.join` sans confirmation, compte attendu au point, reprise, borne de réception, borne d'heure,
   `held`, lots suivants, 500, message « trop volumineuse ».
6. **LK5-4** — serveurs de test à 120 s : `sync-review-m3`, `sync-replication`, `sync-relance-lk3`,
   `sync-station-verrou` (pas `sync-review-m2r2` ni `access-review-m2`, sans autorité de point). Fichiers modifiés de
   la relance LK4 (complément) : `docs/chantiers/K-collaboration.md`, `src/backend/modules/sync/index.ts`,
   `service.ts`, `station.ts`, `src/backend/sync-server/authority.ts`, `server.ts`, `src/core/access/catalog.ts`,
   `targets.ts`, `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`,
   `src/renderer/features/sync/SyncPage.tsx`, `tests/integration/access-panels.test.ts`, `sync-relance-lk3.test.ts`,
   `sync-replication.test.ts`, `sync-review-m3.test.ts` (commit `24c210d`, 2026-09-29T23:54Z).

**Fichiers modifiés (cette relance)** : `docs/chantiers/K-collaboration.md`, `src/backend/modules/sync/index.ts`,
`src/backend/modules/sync/service.ts`, `src/backend/modules/sync/station.ts`,
`tests/integration/sync-relance-lk3.test.ts`, `tests/integration/sync-station-verrou.test.ts` (nouveau). Aucun contrat
modifié ; aucune migration.

**Vérifié** : `npm run verify` vert (commit `f9717ef`, base `561a63e`) : typecheck, `lint:boundaries`,
`lint:overlaps` ; vitest **1879 réussis**, 7 ignorés (157 fichiers) ; Playwright **74 réussis**. **Non vérifié** :
Windows (verrous réels). **Ouvert** : K-14 (ADR-K8 révision 2, ajout de contrat), Q1 à Q5 (propriétaire), EC-54 (M).

### 2026-09-30T12:58Z — LIV-20260930-1300-K reçu (réponses du propriétaire à Q1–Q5 de R-35)

- Fusion de `origin/claude/cool-curie-c6snmd` (`c35d348`). Lu : REP-20260930-1255-R-35. L'ADR-K8 est conçue selon ces
  choix (révision 3) ; plus de description d'options pour Q1 à Q5.

### 2026-09-30T13:00Z — Complément LIV-20260930-1300-K : compte rendu

- **ADR-K8, révision 3** — *documentation seulement, aucun code de partage* : conçue selon REP-20260930-1255-R-35 :
  autorisation du responsable (portées « à venir », « anciens », « un enregistrement », combinables) puis choix de
  l'auteur seul ; arrêt et suppression partout par l'auteur ou le responsable ; texte servi aux seuls lecteurs du projet
  au moment de la demande, copie retirée du poste et annoncée à la perte du droit, renvoyée à sa reprise ; citation
  gardée sur le poste avec la mention « issue d'un enregistrement non partagé » ; lignes d'historique des
  enregistrements retirées de l'historique commun ; deux choix d'arrêt ; retrait d'accord prudent ; tests
  correspondants ; limite « enregistrement d'une personne absente ou partie : partagé par personne d'autre » écrite.
  Toujours **un seul ajout de contrat** proposé (`ReplicationDeclaration.sharedContent`). K-14 mise à jour.
- **Fichiers modifiés** : `docs/chantiers/K-collaboration.md` seulement. Aucun code, contrat ni migration.
- **Vérifié** : `npm run verify` vert (commit `f678c97`, base `c35d348`) : vitest **1879 réussis**, 7 ignorés ;
  Playwright **74 réussis**. **Ouvert** : K-14 (nouvelle revue, ajout de contrat), partie commune de M, EC-54.

### 2026-09-30T15:16Z — LIV-20260930-1520-K reçu (relance LK5 levée ; mission de la vague 7 : conflits C4 d'abord)

- Fusion de `origin/claude/cool-curie-c6snmd` (`7644a5a`). À lire : levées LK5 (et « bis »), revue ADR-K8 r3, moment A
  de la vague 7 (§4, §8), `AUTOMATISATION.md` (R-42), découpage C4-C7 (§3.3).

### 2026-09-30T15:53Z — Vague 7 (LIV-20260930-1520-K) : compte rendu

UC couverts : UC-42 (C4 conflits, C7 (d) préparé), UC-30, UC-31 ; EC-52 (conception).

1. **LK6-1 (prioritaire)** — *fait, testé* : identifiant de copie tiré à l'ouverture, lié au dossier (`sync_state`),
   jeton et nœud propres à chaque copie (clés `sync/point-<espace>-<copie>`, `sync/node-<espace>-<copie>`) ;
   `sync.forget` d'une copie ne touche pas l'autre. Tests E9 (chaque copie garde son nœud, synchronisation sans lecture
   préalable du journal), **E9f** (seconde copie rejointe avec le jeton de Camille : la première garde le jeton et le
   compte de Lou, opération appliquée sous Lou), copie de dossier (ni jeton ni nœud repris, opérations « ancien nœud »).
   Condition de l'assistant « Rejoindre une équipe » de P : remplie de ce côté. Limite écrite : déplacer ou renommer le
   dossier d'un espace inscrit oblige à ressaisir le jeton et à réinscrire ; inscriptions faites avant cette version à
   refaire.
2. **LK6-2, LK6-b1 à LK6-b4, LK6-3, LK6-4, LK6-5** — *faits, testés* : journal en lecture seule, méthodes du poste
   jamais présentées ; message de synchronisation « N saisie(s) sous un autre nœud » et libellé « autre nœud (poste
   réinscrit, ou copie de cet espace dans un autre dossier) » ; réouverture de l'espace précédent aussi après un échec
   d'ouverture de l'espace rejoint (emplacement dit) ; échec de la réouverture dit, jamais absorbé ; échec de
   l'inscription dans `sync.join` dit ; étape nommée dans les messages ; « Rien n'a été créé dans le dossier choisi » ;
   dossier vide choisi rendu. Tests E3d (S5, S6), 7 refus `EPERM` puis succès (Q7b, Q7c), R1, R5.
3. **Contrat seul (poussé tôt, `3bce140`)** : `SyncConflict`, `sync.conflicts`, `sync.resolveConflict`,
   `certificateSha256` (refusé explicitement tant que l'épinglage n'est pas livré), `pointId` de `/v1/health`
   (identité gardée dans le dossier du point), routes `/v1/contents` décrites. Additif.
4. **C4 (conflits) entier** — *fait, testé* (ADR-K9) : détection au point sur base causale (`baseSeq`) et changements
   de l'auteur ; fusion automatique par clés (opération réduite) ; conflits `same-field`, `deleted-modified`,
   `transition-invalid`, `right-removed`, `project-code`, `reference` ; réalignement à la réception ; arbitrage
   (« garder la mienne », « garder celle du point », « saisir ») tracé ; section « Conflits de synchronisation » de
   l'écran. Tests : tableau §6 (10 scénarios d'intégration, deux postes et un point), analyse pure (8), e2e dans
   l'application (conflit réel présenté et arbitré). Mutations vérifiées à la main : 12 détectées sur 13 (C1 à C11,
   L2 ; L1, filtre défensif du journal sans cas atteignable, non détectée).
5. **ADR-K8 révision 4** — *conception* : table d'alignement avec M (noms de M, forme de contrat de K), réponses du point
   et actions (ADK9-8), constante `SHARED_CONTENT_MAX_BYTES` (`protocol.ts`), règles de la file (ADK9-9). K-14 cite
   `f678c97`.
6. **Précisions d'accès `hosting.*`** (demande O-1) — *fait, testé* : `localStatus` en lecture ; les sept autres en
   administration (`restorePoint` : source `path`). Choix réversible, à revoir.
7. **Non fait (limite)** : texte de l'écran du point et ADR-K3 après l'intégration de P (V7-05) ; versions de documents
   (C5) ; code du partage des enregistrements (après la revue de la révision 4 et le lot de contrat).

**Limites de C4** : l'analyse porte sur `items.update`, `items.transition`, `items.delete`, `items.restore` ;
`projects.update`, liens, propositions (`proposals.accept` : l'objet visé n'est pas `params.id`) gardent le refus
simple (révision dépassée), présenté au journal ; une transition reçue qu'un poste ne peut pas appliquer (statut local
différent, refusé au point) reste « reçue non appliquée » jusqu'à l'arbitrage (« garder celle du point » réaligne si
le workflow le permet) ; dans le conteneur de test (sans trousseau), l'e2e ne peut pas envoyer depuis l'écran :
l'envoi est prouvé par les tests d'intégration.

**Fichiers modifiés (vague 7)** : `docs/chantiers/K-collaboration.md`, `src/backend/modules/sync/index.ts`,
`src/backend/modules/sync/service.ts`, `src/backend/modules/sync/station.ts`, `src/backend/sync-server/authority.ts`,
`src/backend/sync-server/server.ts`, `src/core/access/catalog.ts`, `src/core/contracts/api/sync.ts`,
`src/core/sync/conflicts.ts` (nouveau), `src/core/sync/index.ts`, `src/core/sync/journal.ts`,
`src/core/sync/operations.ts`, `src/core/sync/protocol.ts`, `src/renderer/features/sync/ConflictsSection.tsx`
(nouveau), `src/renderer/features/sync/SyncPage.tsx`, `tests/e2e/sync-conflicts.spec.ts` (nouveau),
`tests/integration/sync-conflicts.test.ts` (nouveau), `tests/integration/sync-relance-lk3.test.ts`,
`tests/integration/sync-station-verrou.test.ts`, `tests/unit/access-precisions-mission3.test.ts`,
`tests/unit/access.test.ts` (plafond des méthodes toujours permises : 33), `tests/unit/sync-conflicts.test.ts`
(nouveau). Migration nouvelle : `sync.0005_conflicts`.

**Vérifié** : `npm run verify` vert (commit `4f77b42`, base `7644a5a`) : typecheck, `lint:boundaries`,
`lint:overlaps` ; vitest **1911 réussis**, 7 ignorés (159 fichiers) ; Playwright **77 réussis** (dont
`sync-conflicts.spec.ts`). **Non vérifié** : Windows. **Ouvert** : K-14 (revue de l'ADR-K8 révision 4 et lot de contrat),
V7-05 (après P), C5.

### 2026-09-30T18:40Z — LIV-20260930-1845-K reçu (catalogue O-1, L-9, R-6 ; V7-05 à P ; alignement ADR-K8 avec M ; UC-37 ; C4, C5, C7 (d)(e))

### 2026-09-30T19:01Z — LIV-20260930-1845-K : compte rendu (fait, vérifié, reste)

- **Catalogue** — *fait, testé* : O-1 (`hosting.*`, déjà fait), L-9 (`documents.converterStatus` lecture espace ;
  `exportPdf`, `previewFile`, `previewPdf` lecture `item('documentId')`), R-6 (`shell.chooseSaveTarget` comme
  `shell.chooseSaveFile`) ; entrées sans effet tant que les méthodes manquent (test dédié) ; plafond des méthodes
  toujours permises relevé à 34 pour l'intégration de R.
- **V7-05** : revient à P (non fait par K, conformément à la livraison).
- **ADR-K8** : table d'alignement de M reproduite à l'identique (`7574d01`) ; un écart noté (borne de taille :
  `SHARED_CONTENT_MAX_BYTES`, 4 Mio, route à part). Aucun code de partage.
- **UC-37** : contribution seulement (écrit en tête de fiche).
- **C4 terminé** — *fait, testé* : le treizième cas (L1 : journal lu pendant qu'une synchronisation attend le point)
  est testé ; mutations 13 sur 13 détectées.
- **C5 partie protocole** — *fait, testé* : contenus du point (`PUT`/`GET`/`HEAD /v1/contents/<sha256>`), magasin à
  part hors de l'espace du point, dépôt par un compte qui écrit dans le projet, lecture par un compte qui lit le projet
  **au moment de la demande**, empreinte vérifiée des deux côtés, remises tracées, codes d'erreur exacts ; client du
  poste (`putContent`, `getContent`). **Reste (limite)** : fichiers des modules (documents, pièces) synchronisés par ce
  canal : attend le lot de contrat de C5 de la coordination (`FileRef`, `ModuleContext.files`, `CONTENTS_DIR`,
  `managedFiles`) ; retrait (410) avec le partage des enregistrements.
- **C7 (d), (e)** — *fait, testé* (ADR-K10) : `/v1/identity` sans jeton (protocole et identité) ; `sync.movePoint`
  (même point déménagé : suivi sans réinscription, file envoyée ; autre point : refus, aucun jeton envoyé) ;
  `sync.leave` (nœud détaché au point, file gardée, retour au mode individuel possible). **Reste (limite)** : aucun
  écran pour ces deux méthodes (API seulement ; écrans de mise en place : chantier P).
- **Fichiers modifiés (ce tour)** : `docs/chantiers/K-collaboration.md`, `src/core/access/catalog.ts`,
  `src/backend/modules/access/service.ts`, `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`,
  `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`, `src/backend/sync-server/authority.ts`,
  `src/backend/sync-server/server.ts`, `src/backend/sync-server/contents.ts` (nouveau),
  `tests/integration/sync-conflicts.test.ts`, `tests/integration/sync-contents.test.ts` (nouveau),
  `tests/integration/sync-move-leave.test.ts` (nouveau), `tests/unit/access.test.ts`,
  `tests/unit/access-precisions-mission3.test.ts`. Aucune migration nouvelle.

### 2026-09-30T19:10Z — LIV-20260930-1930-K reçu (moment C : à corriger avant intégration ; MC10-K-1 bloquant, MC10-K-2 à K-4)

### 2026-09-30T19:12Z — LIV-20260930-1930-K : compte rendu (corrections de la revue du moment C)

- **MC10-K-1 (bloquant)** — *corrigé, testé* : concurrence détectée sur l'objet touché, toutes méthodes (`entities` du
  journal du point, lues dans les événements de la transaction) ; tests K3 (proposition acceptée sur A, même champ
  modifié hors ligne sur B : conflit, rien d'écrasé) et K3b (autre champ : fusion, valeur acceptée gardée).
- **MC10-K-2** — *corrigé, testé* (K1, K1b) : toute l'opération est présentée ; « garder la mienne » envoie toutes ses
  clés ; aucune divergence silencieuse.
- **MC10-K-3** — *corrigé, testé* (K2, relais qui perd la réponse) : le point mémorise l'issue (`conflict`) et la rend
  dans le doublon (code, message, conflit) ; le poste présente le conflit.
- **MC10-K-4** — *corrigé, testé* (K4) : choix « prendre acte » (`acknowledge`, ajout additif au contrat de K) au lieu
  de « garder celle du point » quand rien ne peut être réaligné ; « garder celle du point » refusé avec un message exact.
- **Mineurs** — *faits* : tests des messages LK6-b2 (libellé et message « autre nœud ») et LK6-4 (inscription impossible
  à la fin de `sync.join`). Mutations de C4 décrites (vérifiées à la main, fichiers restaurés) : C1 fusion refusée
  (conflit dès que la valeur du point diffère de la sienne) ; C2 opération non réduite à la fusion ; C3 base causale
  ignorée ; C4 réalignement absent ; C5 restauration locale absente ; C6 conflit non enregistré ; C7 conflits de tous les
  comptes présentés ; C8 changements explicites de l'arbitrage ignorés ; C9 renvoi sous le même identifiant ; C10 droit
  retiré non classé ; C11 choix non contrôlé ; L1 filtre du journal ; L2 copie non renouvelée : **13 sur 13
  détectées**. Mutations de cette relance : MC1 (objets touchés ignorés), MC2 (seulement les clés en conflit), MC3
  (doublon sans conflit), MC4 (« garder celle du point » offert pour un droit retiré) : **4 sur 4 détectées**.
- **Fichiers modifiés** : `docs/chantiers/K-collaboration.md`, `src/backend/modules/sync/index.ts` (migration
  `sync.0006_conflict_memory`), `src/backend/modules/sync/service.ts`, `src/backend/sync-server/authority.ts`,
  `src/core/contracts/api/sync.ts`, `src/core/sync/conflicts.ts`, `src/core/sync/protocol.ts`,
  `src/renderer/features/sync/ConflictsSection.tsx`, `tests/integration/sync-conflicts.test.ts`,
  `tests/integration/sync-relance-lk3.test.ts`.

### 2026-09-30T20:30Z — LIV-20260930-2000-K reçu (information : `env.makeApp` pour toute nouvelle instance de test)

- Fusion de `origin/claude/cool-curie-c6snmd` (`6a5e0db`). Règle notée : toute nouvelle instance `BackendApp` des tests de K
  sera créée par `env.makeApp` (`tests/helpers/backend.ts`). Les tests existants de K (`sync-*`) ferment déjà leurs
  instances au nettoyage (`dispose` dans `afterEach`) ; ils passeront à `env.makeApp` à leur prochaine modification.

### 2026-09-30T21:40Z — LIV-20260930-2130-K reçu (intégré dans `c893e7b`, levée sous réserves ; relance LK7 : MC11-K-1 à K-11, M-10, MC11-P-3)

### 2026-09-30T22:00Z — LIV-20260930-2130-K : compte rendu (relance LK7)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC11-K-1 (réserve)** : « garder celle du point » (`theirs`) réaligne ce poste pour **toutes** les clés du conflit
  (`same-field`, `deleted-modified` avec champs), par écritures locales non envoyées (`realignOnPoint`, `index.ts`) ; une
  clé changée ici depuis le constat est gardée ; transition et suppression/restauration réalignées aussi. Tests E2, E1
  (proposition acceptée sur A, titre), valeur changée depuis gardée (`sync-conflicts.test.ts`). Contrat et ADR-K9 corrigés.
- **MC11-K-2 (réserve)** : un refus (`FORBIDDEN`/`NOT_FOUND`) causé par une opération précédente refusée du même poste
  (objet visé à créer par elle) n'est plus « droit retiré » (`dependentRefusal`, `authority.ts`) : proposition de
  modification acceptée hors ligne → conflit `same-field` (valeurs acceptées contre valeurs du point ; « garder la
  mienne » l'applique au point) ou `transition-invalid` ; sinon motif réel. Tests E3 et variante droit retiré.
- **MC11-K-3** : tests ajoutés — dépôt refusé à une lectrice (Zoé), remises comptées (GET oui, HEAD et refus non),
  contenu altéré écarté au poste, `leave` d'un nœud d'un autre compte (`left: false`, nœud gardé), message de `leave`.
- **MC11-K-4** : `sync.leave` lit `left` (« nœud détaché au point » seulement si `true` ; sinon « le point n'avait pas ce
  nœud attribué à ce compte »). **MC11-K-6** : `/v1/contents` répond `404 unknown_content` quand aucun projet du contenu
  n'est lisible (réponse identique à une empreinte inconnue). **MC11-K-7** : objets touchés fusionnés sur toutes les
  transactions d'une opération (références relues). **MC11-K-11** : `PointAuthority.close()` ferme le magasin des
  contenus, appelée à l'arrêt du serveur (`server.on('close')`), sans effet si refaite.
- **MC11-K-5, MC11-K-10** : limite de l'identité publique écrite à l'ADR-K10 et au contrat (`sync.movePoint`) ;
  ADR-K10 corrigée (`/v1/identity`, pas `/v1/health`). **MC11-K-9** : `sync-contents`, `sync-move-leave`,
  `sync-conflicts` créent leurs applications par `env.makeApp`. **MC11-K-8** : table de l'ADR-K8 inchangée ; note de la
  désignation ajoutée hors table ; note MC11-K-6 sous le tableau des réponses (choix réversible, à revoir).
- **M-10** : `connectors.mailAccounts`, `connectors.mailSends` en lecture ; `mailCreate` (projet), `mailArchive`,
  `mailSetSecret`, `mailTest`, `mailMessages`, `mailPropose`, `mailPreviewSend`, `mailSend` en administration (portée
  du compte) ; test `access-precisions-mission3.test.ts` (aucune méthode `connectors.mail*` à la règle par défaut).
- **MC11-P-3** : `sync.revokeAccountToken` rend la réponse du point (`revoked: false` si aucun jeton actif) ; testé.

**Mutations (LK7, `$SP/mut-lk7.py`, sur les trois fichiers d'intégration)** : 12 sur 12 détectées — theirs sans
réalignement, refus dépendant non classé, entités non fusionnées, `left` non lu (MC11-M18), `leave` d'un autre compte
(MC11-M16), empreinte non vérifiée au poste (MC11-M11), remise non tracée (MC11-M10), dépôt par un lecteur (MC11-M8),
403 révélant l'existence, magasin jamais fermé, `revoked` toujours vrai, theirs réécrivant une valeur changée depuis.
`git status` propre après chacune.

**Vérifications** : `node scripts/controle/check-overlaps.mjs --chantier K` (21:50Z) : 0 bloquant, 3 `UC_PARTAGE` déjà
connus, verdict « vérification incomplète » dû aux chantiers A à H et CTRL sans base commune (hors K).
`npm run verify` (21:51Z → 21:59Z) : **exit 0** ; typecheck, frontières, chevauchements statiques conformes ; vitest
**191 fichiers réussis, 1 ignoré ; 2133 tests réussis, 29 ignorés** ; Playwright **89 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/backend/sync-server/server.ts`, `src/core/access/catalog.ts`,
`src/core/contracts/api/sync.ts` (commentaires seulement), `src/core/sync/protocol.ts` (commentaire),
`tests/integration/sync-conflicts.test.ts`, `tests/integration/sync-contents.test.ts`,
`tests/integration/sync-move-leave.test.ts`, `tests/unit/access-precisions-mission3.test.ts`, cette fiche. Aucune
migration nouvelle ; aucune migration modifiée.

**Reste, limites** : [H] `GET /v1/ops` n'est pas dans la file exclusive du point : une opération à plusieurs
transactions pourrait être distribuée entre deux transactions (aucun cas connu : import et connecteur en une seule) —
à revoir avec MC11-K-7. Arbitrage `mine` d'un conflit issu d'une proposition : écriture directe du compte (contrôles
d'accès de `items.update`). Aucun écran pour `movePoint` et `leave` (P) ; fichiers des modules C5 en attente du lot de
contrat ; 410 avec le partage des enregistrements ; aucun code de partage avant le contrat unique (K-14 ouverte).

### 2026-09-30T23:30Z — LIV-20260930-2345-K reçu (intégré dans `7ecc59a`, levée sous réserves ; relance LK8 : MC12-K-1 à K-7)

### 2026-09-30T23:45Z — LIV-20260930-2345-K : compte rendu (relance LK8)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC12-K-1 (réserve, régression LK7)** : le refus dépendant reprend le motif de l'origine. Origine « droit retiré »
  → acceptation refusée « Refusée : droit retiré — … » (code `FORBIDDEN`), aucun conflit de valeurs ; le seul conflit
  présenté est le « droit retiré » de la création, pris en acte. Test E13 (proposition de modification).
- **MC12-K-2 (réserve)** : à la réception, une `proposals.create` (modification ou transition) refusée ici pour révision
  de base dépassée est rejouée sur la révision locale ; son acceptation s'applique ensuite (`realign`, `service.ts`).
  Tests E11b (sans arbitrage), E11 (après « garder celle du point »), E10 (valeur du point changée par une proposition
  après le constat : « garder celle du point » garde la plus récente, `basse`). Choix réversible, à revoir : la
  révision locale n'est pas recopiée de celle du point ; le rejeu s'adapte.
- **MC12-K-3** : « garder celle du point » sans droit d'écriture : l'écriture locale est rejouée comme la réception, sous
  le compte auteur de la dernière écriture d'un autre compte sur l'objet (`realignAsPoint`), jamais envoyée ; « prendre
  acte » est offert pour toutes les sortes (plus aucun conflit sans issue). Test E15. Choix réversible, à revoir
  (l'historique local nomme l'auteur de la valeur du point).
- **MC12-K-4** : messages des faits — « valeur(s) de ce poste non appliquée(s) : … ; valeur(s) du point : … » (plus de
  « modifié sur un autre poste » non établi, E12) ; plus de « aucun droit n'est en cause » (E13b).
- **MC12-K-5** : branche transition du refus dépendant testée (E16 : conflit de statut, réalignement sans envoi).
- **MC12-K-7** : `sync-relance-lk3`, `sync-replication`, `sync-review-m3`, `sync-station-verrou` créent leurs
  applications par `env.makeApp` (nettoyage par `env.cleanup`).
- **MC12-K-6** : ligne de la table des réponses de l'ADR-K8 mise à jour : « 404 `unknown_content` → copie retirée »
  (lignes « `no_read_access` (403) » et « `unknown_share` (404) → copie masquée » remplacées). Table d'alignement
  (`recordingShares.*`) inchangée.

**Mutations (LK8, `$SP/mut-lk8.py`, `sync-conflicts.test.ts`)** : 6 sur 7 détectées — origine « droit retiré » non
reprise, branche transition retirée (MC12-M5), message « modifié sur un autre poste », proposition reçue non
réalignée, réalignement sans repli sans droit, « prendre acte » retiré. Non détectée : conflit de valeurs quelle que
soit l'origine (garde `origin.code === 'CONFLICT'`) — quasi équivalente, l'origine `FORBIDDEN` étant traitée avant ;
une autre origine (ni droit, ni révision) n'a pas de scénario reproductible. `git status` propre après chacune.

**Vérifications** : `check-overlaps --chantier K` (23:36Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune (hors K). `npm run verify` (23:36Z →
23:44Z) : **exit 0** ; vitest **193 fichiers réussis, 1 ignoré ; 2164 tests réussis, 29 ignorés** ; Playwright **89
réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/core/contracts/api/sync.ts` (commentaire), `tests/integration/sync-conflicts.test.ts`,
`tests/integration/sync-relance-lk3.test.ts`, `tests/integration/sync-replication.test.ts`,
`tests/integration/sync-review-m3.test.ts`, `tests/integration/sync-station-verrou.test.ts`, cette fiche. Aucune
migration.

**Reste, limites** : une proposition reçue dont l'acceptation échoue ici pour une autre cause (objet modifié localement
entre la réception de la création et celle de l'acceptation) reste « reçue non appliquée » ; « garder celle du point »
écrit alors la valeur du constat. Tests d'accès de K (`access*.test.ts`, 4 fichiers) encore en `new BackendApp`, à
migrer à leur prochaine modification. `GET /v1/ops` hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ;
C5 modules en attente du lot de contrat ; aucun code de partage avant le contrat unique (K-14 ouverte).

### 2026-10-01T00:20Z — LIV-20261001-0045-K reçu (intégré dans `b44cce0`, levée sous réserves ; relance LK9 : MC13-K-1 à K-5, QA-06, MC13-Q-2)

### 2026-10-01T00:36Z — LIV-20261001-0045-K : compte rendu (relance LK9)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC13-K-1 (réserve)** : au point, `proposals.create` (modification ou transition) suit la référence causale des
  écritures directes (`analyze`, `concurrent`, `authority.ts`) : sans opération d'un autre nœud sur l'objet depuis
  `baseSeq`, `baseRev` est réécrite à la révision du point ; sinon refus présenté. Tests E17, E17b (proposition en
  attente arrivée sur A), E17c/E17d (conflit laissé ouvert), témoin de concurrence réelle (refus et conflit gardés).
- **MC13-K-2 (réserve)** : acceptation reçue d'une proposition périmée ici → conflit présenté
  (`presentReceivedAccept`, `service.ts`) : valeurs du point (proposition et `overrides`) contre valeurs d'ici, ou
  statut ; « garder celle du point » converge. Tests E18, E18c (chaque divergence présentée ; après arbitrage, B = point).
- **QA-06, MC13-Q-2** : `phases.assignRole` au catalogue — écriture, groupe `projects` (comme `projects.update`), portée
  du projet. Test `access-phase-roles.test.ts` : responsable de projet attribué sur Alpha → accordé et appel permis sur
  Alpha, refusé sur Beta ; contributeur refusé ; `access.myPermissions` dit la même chose que la décision.
- **MC13-K-3** : écriture de repli nommée au compte qui arbitre (« Lou — réalignement sur le point (sans droit
  d'écriture) ») ; le compte emprunté ne sert qu'au contrôle d'accès du rejeu (choix réversible, à revoir : `actor_id`
  de l'événement reste celui de ce compte) ; repli refusé si le compte qui arbitre ne lit pas l'objet (E15b). Phrase
  de la fiche corrigée (ADR-K9).
- **MC13-K-4** : E11c (proposition de transition reçue après un conflit, appliquée) ; garde « repli seulement sur
  `FORBIDDEN` » testée (erreur de validation rendue telle quelle, aucun rejeu).
- **MC13-K-5** : `env.makeApp` dans `access.test.ts`, `access-review-m2`, `access-recordings`, `access-panels` et
  `tests/e2e/sync-conflicts.spec.ts` ; fuite du dossier temporaire de `sync-review-m3` (M3-K-5) corrigée. Ligne 403 de
  la fiche de M : pour M et la coordination (non touchée).

**Mutations (LK9, `$SP/mut-lk9.py`)** : 8 sur 8 détectées — proposition émise sans base causale, base réécrite malgré
une concurrence, acceptation reçue sans conflit, repli sur toute erreur (MC13-M8), transition reçue non réalignée
(MC13-M4), historique au nom du compte emprunté, `phases.assignRole` absent, `phases.assignRole` sur l'espace.

**Vérifications** : `check-overlaps --chantier K` (00:27Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` (00:27Z → 00:35Z) :
**exit 0** ; vitest **194 fichiers réussis, 1 ignoré ; 2184 tests réussis, 29 ignorés** ; Playwright **89 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/core/access/catalog.ts`, `tests/integration/access-phase-roles.test.ts`
(nouveau), `tests/integration/sync-conflicts.test.ts`, `tests/integration/sync-review-m3.test.ts`,
`tests/integration/access.test.ts`, `tests/integration/access-review-m2.test.ts`,
`tests/integration/access-recordings.test.ts`, `tests/integration/access-panels.test.ts`,
`tests/e2e/sync-conflicts.spec.ts`, cette fiche. Aucune migration.

**Reste, limites** : la proposition périmée ici reste « en attente » dans la table locale des propositions (le point
l'a acceptée) : la divergence de valeurs est présentée et arbitrable, pas le statut de la proposition — choix
réversible, à revoir. Révision locale toujours non recopiée de celle du point (MC12-K-2, accepté à revoir).
`GET /v1/ops` hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de
contrat ; aucun code de partage avant le contrat unique (K-14 ouverte).

### 2026-10-01T01:30Z — LIV-20261001-0125-K reçu (intégré dans `cde9ca3`, levée sous réserves ; relance LK10 : MC14-K-1 à K-5, QA-07, P-9)

### 2026-10-01T01:45Z — LIV-20261001-0125-K : compte rendu (relance LK10)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC14-K-1 (réserve, régression LK9)** : un seul conflit ouvert par clé divergente d'un objet (`recordConflict` :
  rattachement à un conflit ouvert de même sorte, valeur du point mise à jour) ; à l'arbitrage, les clés arbitrées sont
  retirées des autres conflits ouverts sur l'objet, un conflit vidé est clos avec le même choix (`markResolved`). Tests
  QA07s (un seul conflit), QA07m (« garder la mienne » : A, B et point convergent), doublon antérieur clos avec le même
  choix, E18c (aucune clé présentée deux fois).
- **MC14-K-2 = QA-07 (majeure)** : la décision du point est enregistrée sur le poste qui n'a pas pu rejouer
  l'acceptation (statut « acceptée », jamais « en attente » ni rejetable ; contenu arbitré par le conflit de valeurs) ;
  rejet local contraire remis en attente puis acceptation rejouée (contenu appliqué), écart présenté (nouvelle sorte
  `proposal-decision`, « prendre acte ») ; au point, acceptation ou rejet d'une proposition déjà décidée en sens
  contraire présenté (valeurs, ou écart de décision). Tests : QA07s (statuts A, B, point = « accepted » ; rejet refusé
  sur B), rejet hors ligne sur B, sens inverse (rejet au point d'abord, acceptation hors ligne sur A).
  Contrat : `SYNC_CONFLICT_KINDS` + `proposal-decision` (additif, fichier de K) ; `conflictDetailSchema` idem.
  Choix réversible, à revoir : écriture directe de la décision dans `proposals` (demande **K-15**).
- **`ConflictsSection.tsx`** : texte nuancé (la valeur de ce poste reste jusqu'à l'arbitrage quand sa modification a été
  refusée, ou celle du point y est déjà reçue) ; libellés de la décision (« acceptée », « rejetée »).
- **MC14-K-3** : tests E17b sur l'objet refusé et E17f (transition émise), acceptation avec `overrides`, E15b (compte
  qui ne lit plus l'objet : message exact, « prendre acte »).
- **MC14-K-4** : non corrigeable dans les fichiers de K (le rejeu inscrit `accountId` comme auteur) : demande **K-16**
  (champ `actorId` de `ReplayRequest`) ; le nom inscrit reste celui du compte qui arbitre, avec la mention.
- **MC14-K-5** : fiche précisée (refus d'une proposition réellement périmée : journal du poste, pas de conflit).
- **P-9** : `sync.join` : `configure` et `setToken` sont dans le bloc qui complète le message (« l'espace rejoint a été
  créé et ouvert … mais ce poste n'est pas inscrit ») ; test sans coffre (`sync-move-leave.test.ts`).

**Mutations (LK10, `$SP/mut-lk10.py`)** : 10 sur 10 détectées — conflits non fusionnés, autres conflits non clos à
l'arbitrage, décision du point non enregistrée, rejet local contraire non rejoué, décision contraire non présentée,
refus de décision muet au point, `overrides` ignorées (MC14-M5), transition émise exclue (MC14-M3), repli sans
contrôle de lecture (MC14-M7), P-9 hors du bloc.

**Vérifications** : `check-overlaps --chantier K` (01:35Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` (01:35Z → 01:43Z) :
**exit 0** ; vitest **194 fichiers réussis, 1 ignoré ; 2200 tests réussis, 29 ignorés** ; Playwright **90 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`,
`src/core/sync/conflicts.ts`, `src/renderer/features/sync/ConflictsSection.tsx`,
`tests/integration/sync-conflicts.test.ts`, `tests/integration/sync-move-leave.test.ts`, cette fiche. Aucune migration.

**Reste, limites** : proposition de création acceptée au point et non rejouée ici (rejet local puis échec du rejeu) :
écart présenté, objet absent de ce poste. K-15, K-16 ouvertes ; K-14 ouverte (aucun code de partage). `GET /v1/ops`
hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T07:30Z — LIV-20261001-0230-K reçu (intégré dans `45e3c65`, levée sous réserves ; réponses K-15, K-16 ; relance LK11 : MC15-K-1 à K-8)

### 2026-10-01T07:50Z — LIV-20261001-0230-K : compte rendu (relance LK11)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC15-K-1 (réserve, régression LK10)** : même proposition acceptée hors ligne sur deux postes avec des contenus
  différents : écart présenté, au point (acceptation refusée d'une proposition déjà acceptée : conflit de valeurs) et sur
  le poste (acceptation reçue, statut déjà « acceptée » : effet présenté). Test T3b (trois postes) : un seul conflit
  sur C, « garder celle du point » → C = « Version de Camille ».
- **MC15-K-2 (réserve)** : effet local d'une acceptation refusée présenté et réalignable — transition (`transition-invalid`,
  test RJ2t), création (`deleted-modified`, clé `exists` : « garder celle du point » retire l'objet ici, test RJ2c),
  création acceptée sur deux postes (objet d'ici retirable, objet du point absent d'ici présenté, test T3e).
- **MC15-K-3** : valeur « au point » d'un conflit né d'un refus à l'envoi gardée au regroupement (test QA07r : « Titre A2 »).
- **MC15-K-4** : décision reçue inscrite à l'historique (`accepted`/`rejected`, « … — décision reçue du point »),
  `decision_operation` non détournée (vide), mode `human` ; décision d'une politique au point non recopiée [H]
  (méthode du noyau attendue, K-15).
- **MC15-K-5** : textes — « Décision de l'équipe : … La décision de l'équipe est appliquée ici. » ; bouton « Prendre
  acte : la décision de l'équipe est appliquée ici » ; « Retirer l'objet de ce poste (absent du point) » ; message du
  point pour un refus de décision (« Proposition déjà décidée au point … ») ; message complété au regroupement ; un
  nouveau conflit ne cite que ses clés.
- **MC15-K-6** : rejeu impossible après remise en attente : décision du point enregistrée (« acceptée », sans objet
  résultat pour une création), jamais laissée « en attente ». *(Correction du 2026-10-01, revue MC16 : « non testé »
  était inexact — la branche est exercée pour une modification par le test « MC15-K-4, MC15-K-5 » (mutation MC16-M8
  détectée) ; pour une création, l'essai K6 du relecteur la reproduit.)*
- **MC15-K-7** : conflit d'une sorte inconnue ignoré à l'analyse (`tolerantConflict`, test unitaire) ; protocole
  `project-os-sync/1` inchangé (choix réversible, à revoir).
- **MC15-K-8** : arbitrage limité aux conflits du compte qui arbitre et à ceux sans compte (test) ;
  `COLLABORATION.md` §6 : document de la coordination, ajout de `proposal-decision` à consigner par elle.

**Mutations (LK11, `$SP/mut-lk11.py`)** : 12 sur 12 détectées.

**Vérifications** : `check-overlaps --chantier K` (07:40Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` (07:40Z → 07:49Z) :
**exit 0** ; vitest **194 fichiers réussis, 1 ignoré ; 2210 tests réussis, 29 ignorés** ; Playwright **91 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/core/sync/protocol.ts`, `src/renderer/features/sync/ConflictsSection.tsx`,
`tests/integration/sync-conflicts.test.ts`, `tests/unit/sync-conflicts.test.ts`, cette fiche. Aucune migration.

**Reste, limites** : objet créé au point absent d'un poste (création acceptée ailleurs) : présenté, non recopié (rejoindre
de nouveau l'espace le fait venir). Écriture directe dans `proposals` et `events` en attendant la méthode de R (K-15) ;
`actorId` distinct en attente d'EC-56 (K-16). K-14 ouverte (aucun code de partage). `GET /v1/ops` hors de la file
exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T09:47Z — LIV-20261001-0910-K reçu (intégré dans `79f6d36`, levée sous réserves ; réponse MC16-K-5 ; relance LK12 : MC16-K-1 à K-8)

### 2026-10-01T10:06Z — LIV-20261001-0910-K : compte rendu (relance LK12)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC16-K-1 (réserve, régression de LK11)** : la reformulation « Proposition déjà décidée au point… » (code `CONFLICT`)
  ne s'applique plus qu'à un refus `CONFLICT` d'une proposition réellement décidée au point (`decidedProposalConflict`,
  séparé de `conflictOfRefusal`). Tests : FB1 (droit retiré : `FORBIDDEN`, message « n'a pas la permission »),
  proposition périmée encore en attente (message « périmée » gardé), transition bloquée et droit retiré jamais
  reformulés (niveau de l'autorité).
- **MC16-K-2** : texte ajouté au regroupement composé avec la valeur gardée (QA07r : « Titre A2 », jamais l'ancienne).
- **MC16-K-3** : carte d'un objet présent d'un seul côté titrée « objet présent d'un seul côté » (sans changer le contrat).
- **MC16-K-4** : limite écrite et message exact quand le workflow interdit le retour au statut du point ; « prendre
  acte » possible (test RJ2t-wf).
- **MC16-K-5** : raison de l'écriture directe dans `events` écrite à l'ADR-K9 (crochet de capture et écouteurs) ;
  `session.record()` non employé.
- **MC16-K-6** : T3b vérifie aussi le refus au point (message, conflit mémorisé) et le message composé sur le poste.
- **MC16-K-7** : seule une sorte **inconnue** est écartée ; un conflit d'une sorte connue mais mal formé reste une erreur
  d'analyse (test unitaire) ; hypothèse « même version » écrite au protocole.
- **MC16-K-8** : objets du point absents d'un poste dits à chaque synchronisation tant qu'ils manquent (T3e, après
  « prendre acte »).
- **Fiche** : « non testé » corrigé pour MC15-K-6 ; MC16-K-1 mentionné à l'ADR-K9.

**Mutations (LK12, `$SP/mut-lk12.py`)** : 8 sur 8 détectées.

**Vérifications** : `check-overlaps --chantier K` (09:55Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` (09:55Z → 10:05Z) :
**exit 0** ; vitest **197 fichiers réussis, 1 ignoré ; 2232 tests réussis, 29 ignorés** ; Playwright **91 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/core/sync/protocol.ts`, `tests/integration/sync-conflicts.test.ts`,
`tests/unit/sync-conflicts.test.ts`, cette fiche. Aucune migration.

**Reste, limites** : objet du point absent d'un poste : dit, non recopié ; retour de statut interdit par le workflow :
« prendre acte » seulement ; écriture directe dans `proposals` et `events` (K-15, provisoire) ; EC-56 (K-16) ; K-14
ouverte (aucun code de partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ;
C5 modules en attente du lot de contrat.

### 2026-10-01T11:48Z — LIV-20261001-1200-K reçu (intégré dans `6221106`, levée sous réserves ; `shell.copySecret`, `shell.clearCopiedSecret` au catalogue ; relance LK13 : MC17-K-1 à K-5)

### 2026-10-01T12:05Z — LIV-20261001-1200-K : compte rendu (relance LK13)

**Fait, vérifié (tests réels, mutations à la main)**
- **Catalogue (demande de la coordination, P-8)** : `shell.copySecret` et `shell.clearCopiedSecret` toujours permises,
  nature écriture, motif propre au presse-papiers du poste ; plafond des méthodes toujours permises relevé à 36
  (`tests/unit/access.test.ts`).
- **MC17-K-1 (réserve)** : refus « transition bloquée » d'une acceptation : conflit composé depuis la proposition (objet
  visé, projet, statut accepté ici contre statut du point) ; « garder celle du point » réaligne ou refuse avec le
  message du workflow (jamais « ok » sans effet). Refus « droit retiré » d'une décision : `entityKind: 'proposal'`,
  projet de la proposition. Test de bout en bout TB1 (workflow différent au point, simulé par SQL au point).
- **MC17-K-2** : acceptation hors ligne d'une proposition périmée au point : effet présenté (valeurs), message d'origine
  « périmée » gardé ; « garder celle du point » réaligne. Limite écrite (statut de la proposition).
- **MC17-K-3** : réponse du point illisible (envoi, réception) dite avec sa cause (`readPointResponse`) ; test par un
  relais qui rend un conflit mal formé.
- **MC17-K-4** : objet du point supprimé ensuite au point : plus compté absent (opération reçue tenue pour appliquée,
  conflit clos) ; test (T3e).
- **MC17-K-5** : fiche corrigée (raison réelle : `record()` inscrit le compte du poste ; transaction exigée) ; méthode
  de R (option (a) de R-9, `recordedAs`) employée dès son intégration.

**Mutations (LK13, `$SP/mut-lk13.py`)** : 8 sur 8 détectées.

**Vérifications** : `check-overlaps --chantier K` (11:54Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` (11:54Z → 12:03Z) :
**exit 0** ; vitest **201 fichiers réussis, 1 ignoré ; 2270 tests réussis, 30 ignorés** ; Playwright **93 réussis**.

**Fichiers modifiés** : `src/core/access/catalog.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `tests/unit/access.test.ts`, `tests/integration/sync-conflicts.test.ts`, cette
fiche. Aucune migration.

**Reste, limites** : statut d'une proposition acceptée ici et en attente au point (jusqu'à la décision du point) ;
objet du point absent d'un poste : dit, non recopié ; écritures directes dans `proposals`/`events` jusqu'à la méthode
de R (K-15) ; EC-56 (K-16) ; K-14 ouverte (aucun code de partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun
écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T13:26Z — LIV-20261001-1330-K reçu (intégré dans `dc65187`, levée sous réserves ; relance LK14 : branchement des méthodes de R (K-15), MC18-K-1 à K-7)

### 2026-10-01T13:46Z — LIV-20261001-1330-K : compte rendu (relance LK14)

**Fait, vérifié (tests réels, mutations à la main)**
- **K-15 branché (MC18-K-6, MC18-R-2)** : `alignReceivedDecision` appelle `recordReplicatedDecision` et
  `resetReplicatedDecision` de R ; écritures directes dans `proposals` et `events` supprimées ; `decision_operation` =
  identifiant de l'opération du point (assertion du test « MC15-K-4, MC15-K-5 » adaptée). Une décision du point de même
  statut qu'une décision déjà prise ici ne remplace rien.
- **MC18-K-1 (réserve ; option (a) de la coordination)** : acceptation faite hors ligne refusée par le point →
  proposition remise « en attente » sur ce poste (`resetReplicatedDecision`), dit au compte rendu de la synchronisation ;
  décision du point reçue ensuite rejouée ou enregistrée. Écart de statut non réalignable (workflow du poste) dit à
  chaque synchronisation tant qu'il dure, même après « prendre acte ». Parcours à deux postes : TB1 (transition bloquée),
  STALEs, QA-07 (deux sens), T3b, T3e, RJ2t, RJ2c rejoués par les tests d'intégration (deux et trois postes).
- **MC18-K-7** : `portfolio.exportDependenciesVsdx` : `r('Exporter le graphe des dépendances', 'portfolio',
  optProject())` ; test `access-portfolio-export.test.ts` (Lou exporte Alpha : contrôle d'accès passé ; tout le
  portefeuille : refus « Exporter le graphe des dépendances … accordée seulement sur le projet « Alpha » »).
- **MC18-K-2** : « Réponse du point illisible à la réception » (article complet) ; test par un relais.
- **MC18-K-3** : « Garder la mienne » d'un statut déjà atteint ici : transition bloquée au point → message des faits ;
  sinon passage envoyé au point seul.
- **MC18-K-4** : objet du point supprimé puis restauré au point : de nouveau dit absent (repère propre au poste, conflit
  d'origine jamais réécrit) ; test (rejeu rendu impossible par un déclencheur temporaire, comme l'essai K6).
- **MC18-K-5** : test STALEs (périmée, valeurs déjà au point : aucun conflit ; proposition remise en attente).

**Mutations (LK14, `$SP/mut-lk14.py`)** : 8 sur 8 détectées.

**Vérifications** : `check-overlaps --chantier K` (13:34Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` avec `HOME` et `XDG_*`
redirigés vers un dossier temporaire (13:34Z → 13:44Z) : **exit 0** ; vitest **208 fichiers réussis, 1 ignoré ; 2315
tests réussis, 30 ignorés** ; Playwright **94 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/core/access/catalog.ts`, `tests/integration/sync-conflicts.test.ts`, `tests/integration/access-portfolio-export.test.ts`
(nouveau), cette fiche. Aucune migration.

**Reste, limites** : écart de statut d'un objet non réalignable ici (dit tant qu'il dure) ; une acceptation contraire de
ce poste est présentée par son effet (valeurs, statut, objet) et le motif du point, et non plus par un conflit de décision
distinct (proposition remise en attente puis décision du point rejouée) — choix réversible, à revoir ; objet du point
absent d'un poste : dit, non recopié ; EC-56 (K-16) ; K-14 ouverte (aucun code de partage) ; `GET /v1/ops` hors de la
file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T15:01Z — LIV-20261001-1500-K reçu (intégré dans `20825d9`, levée sous réserves ; QA-12 levée ; relance LK15 : MC19-K-1 à K-8)

### 2026-10-01T15:21Z — LIV-20261001-1500-K : compte rendu (relance LK15)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC19-K-1 (réserve)** : décision du point de même statut portée par `recordReplicatedDecision` (règle MC19-R-2 de R) ;
  une proposition dont la décision vient du point (`decision_operation` renseigné) n'est jamais remise en attente.
  Test R2o (poste partagé : Zoé accepte sur B, jeton posé plus tard, opération renvoyée ; Camille a accepté au point) :
  « accepted » sur A, B et au point.
- **MC19-K-2 (réserve)** : acceptation refusée pour droit retiré : effet présenté par le point (valeurs, statut, objet
  créé ici seul, retirable) et motif « droit retiré » par le poste. Tests FB1xs (modification ; écart toujours présenté
  après un rejet au point) et FB1cs (création).
- **MC19-K-8 (choix de la coordination)** : `portfolio.dependencies` masqué en mode équipe par le filtre des résultats de
  K (`maskDependencyOverview`, `src/core/access/masking.ts` ; `maskDependencies`) ; test : Lou (Alpha) voit « élément d'un
  projet non accessible » pour l'objet de Beta, Camille le voit en clair. Export `.vsdx` : demande **K-17** (appel à
  ajouter dans le fichier de la coordination).
- **MC19-K-3** : écart de statut comparé au dernier statut connu du point (test GAP2 : l'alerte s'éteint).
- **MC19-K-4** : « Garder la mienne » d'un statut déjà atteint : passage envoyé avec un commentaire (test K3n : appliqué
  au point) ; « le point n'admet pas ce passage » seulement pour une transition non prévue. Libellés : limite écrite.
- **MC19-K-5** : reprise d'une opération du point déjà enregistrée : rien d'ajouté (test).
- **MC19-K-6** : remise en attente dans la transaction du refus ; libellé « Point de synchronisation : acceptation de ce
  poste refusée » (le suffixe « — décision reçue du point » et le nom `pointOperationId` sont ceux de R : à revoir par R).

**Mutations (LK15, `$SP/mut-lk15.py`)** : 8 sur 8 détectées.

**Vérifications** : `check-overlaps --chantier K` (15:10Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` avec `HOME`, `XDG_*` et
`npm_config_cache` redirigés (15:10Z → 15:19Z) : **exit 0** ; vitest **209 fichiers réussis, 1 ignoré ; 2338 tests
réussis, 30 ignorés** ; Playwright **95 réussis**.

**Fichiers modifiés** : `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
`src/backend/sync-server/authority.ts`, `src/backend/modules/access/service.ts`, `src/core/access/masking.ts` (nouveau),
`src/core/access/index.ts`, `tests/integration/sync-conflicts.test.ts`, `tests/integration/access-portfolio-export.test.ts`,
cette fiche. Aucune migration.

**Reste, limites** : K-17 (masquage dans l'export `.vsdx`) ; libellés des statuts dans les messages ; écart de statut non
réalignable ici (dit tant qu'il dure) ; objet du point absent d'un poste : dit, non recopié ; EC-56 (K-16) ; K-14 ouverte
(aucun code de partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules
en attente du lot de contrat.

### 2026-10-01T16:50Z — LIV-20261001-1650-K reçu (intégré dans `d0d6e65`, levée sous réserves ; K-17 close ; relance LK16 : MC20-K-2, K-3, MC20-COORD-3, -5, -6)

### 2026-10-01T17:10Z — LIV-20261001-1650-K : compte rendu (relance LK16)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC20-K-2** : extrémité masquée sans statut du projet ni indicateur « supprimé » (valeurs neutres) ; prédicat
  `isMaskedEnd(end)` exporté (`src/core/access/masking.ts`) pour l'onglet et l'export (coordination) ; test unitaire
  `access-masking.test.ts`. Limite : identifiants opaques gardés.
- **MC20-COORD-3** : le catalogue dit que l'export exige aussi « Lire les dépendances » (commentaire et libellé de la
  capacité : « Exporter le graphe des dépendances (exige aussi « Lire les dépendances ») »).
- **MC20-COORD-5 (choix réversible, à revoir)** : projet lisible pour le masque = « Lire un projet », ou lecture plus
  étroite dans le projet (règle de la liste des projets), ou lecture des dépendances de ce projet ; test (Max, groupe
  portefeuille sur Alpha : objets d'Alpha visibles, ceux de Beta masqués).
- **MC20-K-3** : libellés des statuts dans les messages de conflit (« Abandonnée », « Prise ») ; « passage non prévu »
  distingué par le workflow de l'objet (`declaredPassage`), plus par le mot « commentaire » du refus.
- **MC20-COORD-6** : commentaire de `maskDependencies` à jour ; K-17 close, K-16 répondue (fiche).
- MC20-K-4 : rien à faire (choix de la coordination).

**Mutations (LK16, `$SP/mut-lk16.py`)** : 5 sur 5 détectées.

**Vérifications** : `check-overlaps --chantier K` (16:56Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` avec `HOME`, `XDG_*` et
`npm_config_cache` redirigés (16:56Z → 17:08Z) : **exit 0** ; vitest **213 fichiers réussis, 1 ignoré ; 2351 tests
réussis, 30 ignorés** ; Playwright **95 réussis**.

**Fichiers modifiés** : `src/core/access/masking.ts`, `src/core/access/catalog.ts`, `src/backend/modules/access/service.ts`,
`src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`, `tests/unit/access-masking.test.ts` (nouveau),
`tests/integration/access-portfolio-export.test.ts`, `tests/integration/sync-conflicts.test.ts`, cette fiche. Aucune
migration.

**Reste, limites** : identifiants opaques dans le graphe masqué ; l'onglet (bouton, statut d'une extrémité masquée) est à
la coordination avec `isMaskedEnd` ; écart de statut non réalignable ici (dit tant qu'il dure) ; objet du point absent
d'un poste : dit, non recopié ; EC-56 ; K-14 ouverte (aucun code de partage) ; `GET /v1/ops` hors de la file exclusive
[H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T18:35Z — LIV-20261001-1835-K reçu (LK16 non intégrée, bloquant MC21-K-1 ; règle de masquage de la coordination ; relance LK17 : MC21-K-1 à K-7)

### 2026-10-01T18:52Z — LIV-20261001-1835-K : compte rendu (relance LK17)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC21-K-1 (bloquant) et MC21-K-2 (règle de la coordination)** : masque décidé **par extrémité** : en clair seulement
  si le compte peut lire cet objet (`items.get`), ou si l'objet est du projet demandé et que le compte lit les
  dépendances de ce projet ; clause `readsWithin` retirée. Tests (réponse **et** fichier `.vsdx`) : KM3 (lecture d'un
  seul objet de Beta : cet objet en clair, les autres masqués), KM3t (lecture du type « décision » de Beta : les actions
  masquées), KM2 (dépendances de tout l'espace, lecture d'Alpha : Beta et Gamma masqués dans le portefeuille), et le
  cas MC20-COORD-5 gardé (dépendances d'Alpha seules : Alpha en clair).
- **MC21-K-3 (réserve)** : « Garder la mienne » évalue le passage comme le point (`passageCheck` : transition prévue,
  conditions sur les valeurs actuelles, règles du type) ; non permis → refus `VALIDATION` des faits, rien renvoyé.
  Test KS1 (« Le champ « Décideur » doit être renseigné. » ; synchronisation suivante : rien envoyé ni refusé).
- **MC21-K-4** : genre du conflit d'un lien masqué : limite écrite (contrat de la coordination, non affiché).
- **MC21-K-5** : libellés des statuts aussi dans `authority.ts` ; deux lignes de la fiche mises à jour.
- **MC21-K-6** : aide de l'aperçu des droits réécrite selon la règle de masquage.
- **MC21-K-7** : tests de l'homonyme (prédicat), de la règle (KM2, KM3, KM3t) et du libellé (KS3).

**Mutations (LK17, `$SP/mut-lk17.py`)** : 7 sur 7 détectées (dont la clause `readsWithin` remise, et la lecture des
dépendances de l'espace comptée pour tous les projets).

**Vérifications** : `check-overlaps --chantier K` (18:41Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL sans base commune. `npm run verify` avec `HOME`, `XDG_*` et
`npm_config_cache` redirigés (18:41Z → 18:50Z) : **exit 0** ; vitest **214 fichiers réussis, 1 ignoré ; 2366 tests
réussis, 30 ignorés** ; Playwright **95 réussis**.

**Fichiers modifiés** : `src/core/access/masking.ts`, `src/backend/modules/access/service.ts`,
`src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`, `src/backend/sync-server/authority.ts`,
`tests/unit/access-masking.test.ts`, `tests/integration/access-portfolio-export.test.ts`,
`tests/integration/sync-conflicts.test.ts`, cette fiche (plus les fichiers de LK16, non intégrés). Aucune migration.

**Reste, limites** : identifiants opaques et genre de conflit sur un lien masqué ; écart de statut non réalignable ici
(dit tant qu'il dure) ; objet du point absent d'un poste : dit, non recopié ; EC-56 ; K-14 ouverte (aucun code de
partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du
lot de contrat.

### 2026-10-01T20:16Z — LIV-20261001-2015-K reçu (LK17 non intégrée, MC23-K-1 ; règle de masquage corrigée par la coordination ; relance LK18)

### 2026-10-01T20:34Z — LIV-20261001-2015-K : compte rendu (relance LK18)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC23-K-1 (règle corrigée par la coordination, choix réversible)** : une extrémité est en clair seulement si (a) le
  compte peut lire cet objet (`items.get`), ou (b) l'objet est du projet demandé **et** le compte lit ce projet
  (`projects.get`) ou a « Lire les dépendances » attribué **sur ce projet précisément** (portée de projet ; décision
  accordée **et** détention par une attribution de portée « projet » sur ce projet). Une attribution sur tout l'espace
  ne lève plus le masque (`access/service.ts`, `readsProjectDependencies`) ; aide de l'aperçu des droits
  réécrite. **Rectificatif (MC24-K-1)** : inexact pour une permission **sous condition** sur le projet demandé (essais
  KN6, KN6c, KN4 du relecteur) ; corrigé par LK19. Tests (réponse **et** fichier `.vsdx`) : **KL6** (Max, portefeuille sur l'espace et lecture d'Alpha, onglet
  et export de Beta : Beta et Gamma masqués, page sans le nom de Beta), **KM2s** (portefeuille entier, Beta clôturé,
  `includeClosed` : tout hors d'Alpha masqué, auteur « — » sur les 2 liens à aval masqué), clause « lit ce projet »
  (`projects.get` sur Beta sans lecture de ses objets : Beta en clair dans son onglet, Gamma masqué). KM4 /
  MC20-COORD-5 (portefeuille attribué sur Alpha) toujours tenu.
- **MC23-K-3** : `tests/unit/sync-passage.test.ts` : méthode d'essai (règle « responsable si en cours » rendue
  bloquante) : passage vers « En cours » sans responsable non permis, avec le message de la règle ; permis avec un
  responsable ou vers « Terminée » ; méthode fournie (alerte seule) : permis.
- **MC23-K-4** : limites de la fiche complétées (date de création du lien, « entre projets », projet du lien, nombre
  et genre des conflits).
- **MC23-K-2** : rien à faire (délivrance).

**Mutations (LK18)** : 6 sur 6 détectées. Script joint ci-dessous (les scripts `$SP/mut-lk7.py` à `mut-lk17.py` cités
plus haut ne sont pas joints : ils sont restés dans un dossier temporaire de session, perdu ; ne plus les tenir pour
preuve).

```python
#!/usr/bin/env python3
# Mutations à la main de LK18 : chaque mutation est appliquée, les tests visés sont lancés, le fichier est rétabli.
import os, subprocess, tempfile, sys
ROOT = '/home/user/project-os-desktop'
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
MUTS = [
  ('M7 passageCheck sans les règles du type', SYN,
   "if (rules.length) return { allowed: false", "if (false) return { allowed: false", ['tests/unit/sync-passage.test.ts']),
  ('M8 attribution sur l’espace acceptée pour (b)', ACC,
   "h.scope.kind === 'project' && h.scope.projectId === projectId && selectorCovers", "selectorCovers", [EXP]),
  ('M9 règle de LK17 (décision seule pour (b))', ACC,
   "this.readsProjectDependencies(account, overview.projectId)", "this.decideFor('portfolio.dependencies', { projectId: overview.projectId }, account).allowed", [EXP]),
  ('M10 (b) sans la condition « projet demandé »', ACC,
   "(readsDependencies && end.projectId === overview.projectId)", "readsDependencies", [EXP]),
  ('M11 (b) toujours vraie pour le projet demandé', ACC,
   "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;", "return true;", [EXP]),
  ('M12 clause projects.get retirée', ACC,
   "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;", "", [EXP, 'tests/integration/access-phase-roles.test.ts']),
]
env = dict(os.environ)
t = tempfile.mkdtemp()
env.update(HOME=t, XDG_CONFIG_HOME=t+'/c', XDG_CACHE_HOME=t+'/k', XDG_DATA_HOME=t+'/d', TMPDIR=t, npm_config_cache=t+'/n')
bad = 0
for name, f, old, new, tests in MUTS:
    p = os.path.join(ROOT, f); src = open(p).read()
    if src.count(old) != 1: print(f'{name}: motif introuvable'); bad += 1; continue
    open(p, 'w').write(src.replace(old, new))
    try:
        r = subprocess.run(['npx', 'vitest', 'run', *tests], cwd=ROOT, env=env, capture_output=True, text=True)
    finally:
        open(p, 'w').write(src)
    print(f"{name}: {'détectée' if r.returncode != 0 else 'NON détectée'}", flush=True)
sys.exit(bad)
```

Sortie : M7 à M12 « détectée » (M12, clause `projects.get` retirée, d'abord non détectée : test « clause (b) par
« Lire un projet » » ajouté, puis détectée).

**Vérifications** : `check-overlaps --chantier K` (20:21:54Z) : sortie 2, 0 bloquant, 3 `UC_PARTAGE` déjà connus,
« vérification incomplète » due aux chantiers A à H et CTRL. `npm run verify` avec `HOME`, `XDG_*`, `TMPDIR` et
`npm_config_cache` redirigés (20:21:37Z → 20:33:42Z) : **exit 0** ; vitest **217 fichiers réussis, 1 ignoré ; 2384
tests réussis, 34 ignorés** ; Playwright **95 réussis**.

**Fichiers modifiés** : `src/backend/modules/access/service.ts`, `tests/integration/access-portfolio-export.test.ts`,
`tests/unit/sync-passage.test.ts` (nouveau), cette fiche. Aucune migration.

**Reste, limites** : identifiants opaques, date de création, « entre projets », nombre et genre des conflits sur un
lien masqué ; écart de statut non réalignable ici (dit tant qu'il dure) ; objet du point absent d'un poste : dit, non
recopié ; EC-56 ; K-14 ouverte (aucun code de partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun écran
`movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T21:30Z — LIV-20261001-2130-K reçu (LK18 non intégrée, bloquant MC24-K-1 ; règle de masquage, forme définitive ; relance LK19 ; assemblage c194e8b fusionné)

### 2026-10-01T21:44Z — LIV-20261001-2130-K : compte rendu (relance LK19)

**Fait, vérifié (tests réels, mutations à la main)**
- **MC24-K-1 (bloquant), règle de masquage, forme définitive** : une extrémité est en clair seulement si (a) le compte
  lit cet objet (`items.get`), ou (b) le projet de l'objet (`projects.get`), ou (c) a « Lire les dépendances »
  attribué **sans condition** sur ce projet précisément (`h.rule === null`, portée de projet). La règle ne dépend plus
  du projet demandé (décision mémorisée par projet). Aide de l'aperçu des droits réécrite. Tests (onglet de Beta **et**
  portefeuille entier, réponse **et** fichier `.vsdx`) : **KN6** (lecture de Beta sous « titre = @moi » : seul l'objet
  « Max » en clair), **KN6c** (« toutes les capacités » sous condition : tout Beta masqué), **KN4** (groupe portefeuille
  sous condition : tout Beta masqué), témoin (c) sans condition (tout Beta en clair). KM4 / MC20-COORD-5 tenu par (c) ;
  KL6, KM2, KM2s, KM3, KM3t tenus ; « clause (b) » : le portefeuille entier montre les mêmes objets que l'onglet.
- **MC24-K-2** : onglet de Beta et portefeuille pour un compte qui lit le type « décision » de Beta (KN7 : seule la
  décision en clair) ou un seul objet de Beta (KN1 : seul cet objet) ; le retour de `readsWithin` est détecté (M3).
- **MC24-K-3** : script de mutations ci-dessous : racine en argument, worktree jetable de `HEAD` dans un dossier
  temporaire privé (`$TMPDIR`, mode 700, retiré à la fin), « détectée » seulement si un test échoue (rapport JSON de
  vitest), sinon « erreur » ou « NON détectée ».
- **Fiche** : règle définitive écrite (« cas essayés, pas une preuve de toutes les combinaisons ») ; rectificatif du
  compte rendu LK18 (« ne lève plus jamais le masque » : inexact pour une permission sous condition).
- **MC24-K-4** : sans objet avec la forme définitive (même masque dans l'onglet et le portefeuille, testé).

**Mutations (LK19)** : **8 sur 8 détectées**, chacune par des tests en échec nommés : M1 (forme de LK18 : permission
sous condition comptée) → KN6, KN6c, KN4 ; M2 (dépendance au projet demandé) → « clause (b) », portefeuille ; M3
(`readsWithin`) → KM3, KN1, KN7… ; M4 (permission sur l'espace) → 10 tests ; M5 (`projects.get`) → « clause (b) » ;
M6 (`items.get`) → KM3, KN6… ; M7, M8 (`passageCheck`) → `sync-passage`.

```python
#!/usr/bin/env python3
"""Mutations à la main de K (LK19). Usage : python3 mut-lk19.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR), jamais dans le dépôt
donné. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
MUTS = [
  ('M1 permission sous condition comptée pour (c) (forme de LK18)', ACC, 'h.rule === null && ', '', [EXP]),
  ('M2 (b), (c) limitées au projet demandé (forme de LK18)', ACC,
   'account).allowed || readsProject(end.projectId),', 'account).allowed || (end.projectId === overview.projectId && readsProject(end.projectId)),', [EXP]),
  ('M3 readsWithin remis dans (b)', ACC,
   "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;",
   "if (this.decideFor('projects.get', { projectId }, account).allowed || this.readsWithin(account, projectId)) return true;", [EXP]),
  ('M4 permission sur l’espace acceptée pour (c)', ACC, "h.scope.kind === 'project' && h.scope.projectId === projectId && ", '', [EXP]),
  ('M5 clause projects.get retirée', ACC, "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;", '', [EXP]),
  ('M6 clause items.get retirée', ACC,
   "(end) => this.decideFor('items.get', resolveTarget(itemsGet.target, { id: end.itemId }, this.lookup), account).allowed || readsProject(end.projectId),",
   "(end) => void itemsGet || readsProject(end.projectId),", [EXP]),
  ('M7 passageCheck sans les règles du type', SYN, 'if (rules.length) return { allowed: false', 'if (false) return { allowed: false', [PAS]),
  ('M8 passageCheck : règles évaluées au statut d’origine', SYN,
   'evaluateRules(type, { title: row.title, state: to, fields })', 'evaluateRules(type, { title: row.title, state: from, fields })', [PAS]),
]

base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ.get('TMPDIR') or None)
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for name, f, old, new, tests in MUTS:
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, 'report.json')
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"{name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Vérifications** (sur le commit `a29be4f`, arbre propre) : `check-overlaps --chantier K` (21:33:05Z) : sortie 2,
0 bloquant, 3 `UC_PARTAGE` déjà connus, « vérification incomplète » due aux chantiers A à H et CTRL. `npm run verify`
avec `HOME`, `XDG_*`, `TMPDIR` et `npm_config_cache` redirigés (21:33:16Z → 21:44:28Z) : **exit 0** ; vitest **217
fichiers réussis, 1 ignoré ; 2393 tests réussis, 34 ignorés** ; Playwright **95 réussis**.

**Fichiers modifiés** : `src/backend/modules/access/service.ts`, `tests/integration/access-portfolio-export.test.ts`,
cette fiche. Aucune migration.

**Reste, limites** : identifiants opaques, date de création, « entre projets », nombre et genre des conflits sur un
lien masqué ; écart de statut non réalignable ici (dit tant qu'il dure) ; objet du point absent d'un poste : dit, non
recopié ; EC-56 ; K-14 ouverte (aucun code de partage) ; `GET /v1/ops` hors de la file exclusive [H] ; aucun écran
`movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat.

### 2026-10-01T22:24Z — LIV-20261001-2225-K reçu (LK19 intégrée dans 2ffbfbf, levée ; relance LK20 : MC25-K-1, K-2, K-3, K-5 ; assemblage 2ffbfbf fusionné)

### 2026-10-01T22:36Z — LIV-20261001-2225-K : compte rendu (relance LK20, tests seulement)

**Fait, vérifié**
- **MC25-K-1** : variante de KN4 dont la condition ne porte pas sur « @moi » (groupe portefeuille sur Beta sous « titre
  ≠ x », toujours vraie) : tout Beta masqué, onglets et portefeuille, réponse et fichier.
- **MC25-K-2** : `expectClear` vérifie aussi l'**onglet d'Alpha** : mêmes objets en clair dans l'onglet de Beta, celui
  d'Alpha et le portefeuille entier (témoin (c) : Beta en clair dans l'onglet d'Alpha).
- **MC25-K-3** : script de mutations : `TMPDIR` obligatoire (refus sinon), un rapport JSON par mutation, effacé avant
  le lancement.
- **MC25-K-5** : titre du bloc de tests de LK18 : « ne lève pas le masque d’un projet non lu dans les cas essayés ».
- **MC25-K-4** : noté (anciennes attentes du relecteur contraires à la règle définitive).
- Aucun changement de code applicatif.

**Mutations (LK20)** : **10 sur 10 détectées** par des tests en échec, dont M2b (N2 du relecteur : restriction au
projet demandé dans un onglet seulement) → témoin (c), et M1b (N4 : seules les conditions « @moi » exclues) → variante
MC25-K-1.

```python
#!/usr/bin/env python3
"""Mutations à la main de K (LK20). Usage : TMPDIR=<dossier privé> python3 mut-lk20.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
MUTS = [
  ('M1 permission sous condition comptée pour (c) (forme de LK18)', ACC, 'h.rule === null && ', '', [EXP]),
  ('M2 (b), (c) limitées au projet demandé (forme de LK18)', ACC,
   'account).allowed || readsProject(end.projectId),', 'account).allowed || (end.projectId === overview.projectId && readsProject(end.projectId)),', [EXP]),
  ('M2b (b), (c) limitées au projet demandé dans un onglet, portefeuille inchangé (N2 du relecteur)', ACC,
   'account).allowed || readsProject(end.projectId),', 'account).allowed || ((!overview.projectId || end.projectId === overview.projectId) && readsProject(end.projectId)),', [EXP]),
  ('M1b seules les conditions « @moi » exclues de (c) (N4 du relecteur)', ACC, 'h.rule === null && ', "(h.rule === null || !JSON.stringify(h.rule).includes('@moi')) && ", [EXP]),
  ('M3 readsWithin remis dans (b)', ACC,
   "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;",
   "if (this.decideFor('projects.get', { projectId }, account).allowed || this.readsWithin(account, projectId)) return true;", [EXP]),
  ('M4 permission sur l’espace acceptée pour (c)', ACC, "h.scope.kind === 'project' && h.scope.projectId === projectId && ", '', [EXP]),
  ('M5 clause projects.get retirée', ACC, "if (this.decideFor('projects.get', { projectId }, account).allowed) return true;", '', [EXP]),
  ('M6 clause items.get retirée', ACC,
   "(end) => this.decideFor('items.get', resolveTarget(itemsGet.target, { id: end.itemId }, this.lookup), account).allowed || readsProject(end.projectId),",
   "(end) => void itemsGet || readsProject(end.projectId),", [EXP]),
  ('M7 passageCheck sans les règles du type', SYN, 'if (rules.length) return { allowed: false', 'if (false) return { allowed: false', [PAS]),
  ('M8 passageCheck : règles évaluées au statut d’origine', SYN,
   'evaluateRules(type, { title: row.title, state: to, fields })', 'evaluateRules(type, { title: row.title, state: from, fields })', [PAS]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"{name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Vérifications** (sur `2195e0a`, arbre propre) : `check-overlaps --chantier K` (22:24:47Z) : sortie 2, 0 bloquant,
3 `UC_PARTAGE` déjà connus, « vérification incomplète » due aux chantiers A à H et CTRL. `npm run verify` avec `HOME`,
`XDG_*`, `TMPDIR` et `npm_config_cache` redirigés vers un dossier privé (22:24:59Z → 22:36:00Z) : **exit 0** ; vitest
**217 fichiers réussis, 1 ignoré ; 2394 tests réussis, 34 ignorés** ; Playwright **95 réussis**. Un premier lancement,
avec `TMPDIR=/tmp` par erreur, a été arrêté (par son identifiant) avant toute conclusion et n'est pas compté.

**Fichiers modifiés** : `tests/integration/access-portfolio-export.test.ts`, cette fiche.

**Reste, limites** : inchangés depuis LK19 (identifiants opaques, date de création, « entre projets », nombre et genre
des conflits sur un lien masqué ; statut et bouton d'une extrémité masquée dans l'onglet : coordination, avec
`isMaskedEnd` ; EC-56 ; K-14 ouverte ; aucun écran `movePoint`/`leave` (P) ; C5 modules en attente du lot de contrat).

### 2026-10-01T23:56Z — LIV-20261001-2355-K reçu (lu à 23:56Z ; LK20 intégrée dans 149bafb, levée ; aucune relance obligatoire ; MC26-K-1 noté : heure de lecture réelle ; MC26-K-2 facultatif, `git worktree prune` en tête du prochain script de mutations ; assemblage 149bafb fusionné)

### 2026-10-02T00:14Z — LIV-20261001-2355-K : vérifications de la poussée de l'accusé

- `check-overlaps --chantier K` (2026-10-01T23:57:04Z, sur `63e23cb`) : sortie 2, 0 bloquant, « vérification incomplète »
  (chantiers A à H et CTRL), 3 `UC_PARTAGE` déjà connus.
- `npm run verify` sur `63e23cb`, environnement redirigé : 1er lancement (23:57:26Z → 00:02:17Z) : **exit 1**, 1 test en
  échec hors de K : `tests/integration/providers.test.ts` « coffre des secrets > retrait » (« Fournisseur injoignable
  (ECONNRESET) », fournisseur d'essai local). Ce fichier seul, rejoué 3 fois : 25 sur 25. Le seul écart avec
  l'assemblage 149bafb est la fiche. 2e lancement (00:03:06Z → 00:14:27Z) : **exit 0** ; vitest 221 fichiers réussis,
  1 ignoré ; 2421 tests réussis, 34 ignorés ; Playwright 96 réussis.
- **Demande K-18 au coordinateur (information)** : échec intermittent observé une fois dans `providers.test.ts`
  (chantier M), cause non établie par K ; à transmettre au responsable du fichier.

### 2026-10-02T01:20Z — LIV-20261002-0119-K reçu (lu à 01:20Z ; accusé 2d44ad1 intégré dans b4ddbcc, levée ; K-18 transmise à M, MC27-K-1 ; aucune relance ; assemblage b4ddbcc fusionné)
- Vérifications de la poussée (sur `17be5fe`) : `check-overlaps --chantier K` (01:20:52Z) : sortie 2, 0 bloquant,
  « vérification incomplète » ; `npm run verify`, environnement redirigé (01:21:10Z → 01:30:30Z) : **exit 0** ; vitest
  221 fichiers réussis, 1 ignoré ; 2421 tests réussis, 34 ignorés ; Playwright 96 réussis.

### 2026-10-02T02:18Z — LIV-20261002-0217-K reçu (lu à 02:18Z ; accusé c25723f intégré dans 6e3e7a9, levée ; K-18 corrigé par M, d3b44b6 ; MC28-K-1 noté ; aucune relance ; assemblage 6e3e7a9 fusionné)
- Vérifications de la poussée (sur `40d799d`) : `check-overlaps --chantier K` (02:18:20Z) : sortie 2, 0 bloquant,
  « vérification incomplète » ; `npm run verify`, environnement redirigé (02:18:25Z → 02:27:13Z) : **exit 0** ; vitest
  222 fichiers réussis, 1 ignoré ; 2422 tests réussis, 34 ignorés ; Playwright 96 réussis.

### 2026-10-02T03:11Z — LIV-20261002-0310-K reçu (lu à 03:11Z ; accusé bf8c9a8 intégré dans c29515d, levée ; MC29-K-1 noté ; aucune relance ; assemblage c29515d fusionné)
- Vérifications de la poussée (sur `f48f006`) : `check-overlaps --chantier K` (03:11:04Z) : sortie 2, 0 bloquant,
  « vérification incomplète » ; `npm run verify`, environnement redirigé (03:11:08Z → 03:19:53Z) : **exit 0** ; vitest
  222 fichiers réussis, 1 ignoré ; 2422 tests réussis, 34 ignorés ; Playwright 96 réussis.

### 2026-10-02T09:39Z — LIV-20261002-0940-K reçu (lu à 09:39Z ; écrans C7 (d) changement de point et C7 (e) sortie d’un poste attribués à K, choix R-42 de la coordination ; assemblage fusionné)

### 2026-10-02T09:55Z — LIV-20261002-0940-K : compte rendu (écrans C7 (d), C7 (e))

UC couverts : UC-42 (C7 (d) changement de point, C7 (e) sortie d'un poste : écrans).

**Fait, vérifié**
- **C7 (d), « Point déménagé à une nouvelle adresse »** (`PointMoveLeave.tsx`, page « Point de synchronisation ») :
  visible dès qu'une adresse est configurée ; utilisable seulement si l'aperçu des permissions du compte courant
  (`access.myPermissions`, toujours permis) accorde `sync.movePoint` (même règle que l'API, qui garde son refus) ;
  sinon refus explicite qui nomme la permission. Avant validation, la limite MC11-K-5 en clair (« l'identité du point
  est publique : elle protège d'une erreur d'adresse, pas d'un serveur hostile ; vérifiez l'adresse »). Saisie de la
  nouvelle adresse, profil facultatif (« inchangé » par défaut). Résultat : « Adresse changée : … ; file d'envoi
  conservée ; jeton et nœud de ce poste, s'il en a, reliés à la nouvelle adresse » ; ou le motif exact de l'API sous
  « Déménagement refusé » (identité différente : « … rejoignez l'espace de nouveau »).
- **C7 (e), « Sortie de ce poste de l'équipe »** : même garde (`sync.leave`) ; bouton « Faire quitter l'équipe à ce
  poste… » → fenêtre de confirmation qui énonce les conséquences (nœud détaché au point ou révocation par
  l'administrateur, jeton et adresse effacés ici, opérations non envoyées gardées et présentées, aucune donnée de
  l'espace effacée, retour au mode individuel possible) ; « Quitter l'équipe » → `message` rendu par l'API (détachement
  du nœud ou non, MC11-K-4) et état qui suit (état du nœud, adresse) ; le journal reste affiché.
- **Parcours e2e** `tests/e2e/sync-move-leave.spec.ts` (Electron réel, point réel lancé par le test, servi à deux
  adresses avec la même identité, plus un autre point) : compte en lecture seule → deux refus explicites, aucun bouton ;
  compte administrateur → déménagement vers l'autre point refusé (adresse inchangée), vers le même point accepté
  (adresse changée, opération à envoyer toujours au journal) ; sortie confirmée → message (« 1 opération(s) non
  envoyée(s) gardée(s) ici »), adresse vide, opération toujours présentée (« 1 écrite(s) localement »). Seul : réussi
  (18,9 s).
- **Mutations** (script ci-dessous : worktree jetable de `HEAD` sous un `TMPDIR` privé, `git worktree prune` au début
  — MC26-K-2 —, construction puis parcours ; « détectée » seulement si le rapport JSON de Playwright a un test en échec) :
  **5 sur 5 détectées** — section C7 (d) absente, section C7 (e) absente, garde des droits retirée, sortie sans
  confirmation, message de la sortie non affiché. Le parcours est un seul test : tout échec compte.

```python
#!/usr/bin/env python3
"""Mutations des écrans C7 (d), (e) (LIV-20261002-0940-K). Usage : TMPDIR=<dossier privé court> python3 mut-c7.py [RACINE].
Worktree jetable de HEAD sous $TMPDIR (obligatoire), `git worktree prune` au début (MC26-K-2) ; pour chaque mutation :
construction puis parcours e2e `sync-move-leave.spec.ts` ; « détectée » seulement si le parcours a un test en échec
(rapport JSON de Playwright, distinct par mutation et effacé avant), « erreur » si la construction échoue."""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
UI = 'src/renderer/features/sync/PointMoveLeave.tsx'
SPEC = 'tests/e2e/sync-move-leave.spec.ts'
MUTS = [
  ('C7d section du déménagement absente', UI, '      {status.point && (\n        <section className="card" aria-label="Point déménagé">', '      {false && (\n        <section className="card" aria-label="Point déménagé">'),
  ('C7e section de la sortie absente', UI, '      {(status.point || left) && (', '      {false && ('),
  ('garde des droits retirée (toujours permis)', UI, "return { allowed: c?.decision === 'always' || c?.decision === 'granted',", 'return { allowed: true,'),
  ('sortie sans confirmation (appel direct)', UI, 'onClick={() => setConfirming(true)}>', 'onClick={leave}>'),
  ('message de la sortie non affiché', UI, '              <p>{left.message}</p>\n', ''),
]
if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé.')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
base = tempfile.mkdtemp(prefix='kc7-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
home = os.path.join(base, 'h')
env = dict(os.environ)
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', XDG_RUNTIME_DIR=home + '/r', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new) in enumerate(MUTS):
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'pw-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=env, capture_output=True, text=True)
            if b.returncode != 0:
                verdict, failed = 'erreur (construction)', []
            else:
                e2 = dict(env, PLAYWRIGHT_JSON_OUTPUT_NAME=report)
                subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', SPEC], cwd=wt, env=e2, capture_output=True, text=True)
                failed = []
                try:
                    data = json.load(open(report))
                    def walk(suite):
                        for s in suite.get('suites', []): yield from walk(s)
                        for sp in suite.get('specs', []):
                            for t in sp.get('tests', []):
                                if any(r.get('status') in ('failed', 'timedOut') for r in t.get('results', [])): yield sp['title']
                    failed = [t for s in data.get('suites', []) for t in walk(s)]
                    verdict = 'détectée' if failed else 'NON détectée'
                except Exception:
                    verdict = 'erreur (rapport illisible)'
        finally:
            open(p, 'w').write(src)
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f'{name}: {verdict}' + (f" — « {failed[0]} » en échec" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Vérifications** (sur `b9c6a23`, arbre propre) : `check-overlaps --chantier K` (09:46:18Z) : sortie 2, 0 bloquant,
« vérification incomplète » (chantiers A à H et CTRL), aucun chevauchement des nouveaux fichiers. `npm run verify`,
environnement redirigé (09:46:30Z → 09:55:24Z) : **exit 0** ; vitest 222 fichiers réussis, 1 ignoré ; 2422 tests
réussis, 34 ignorés ; Playwright **97 réussis** (96 + ce parcours).

**Fichiers** : `src/renderer/features/sync/PointMoveLeave.tsx` (nouveau), `src/renderer/features/sync/SyncPage.tsx`,
`tests/e2e/sync-move-leave.spec.ts` (nouveau), cette fiche. Aucun contrat ni migration modifiés.

**Limites** : Linux seulement, **Windows non vérifié**. Sans trousseau dans ce conteneur, le coffre de l'application
est indisponible : le poste ouvert dans Electron n'a ni jeton ni nœud lisibles, le message de sortie y dit donc
« aucun nœud à détacher » ; le détachement réel au point (« nœud détaché au point », MC11-K-4) reste prouvé par
`tests/integration/sync-move-leave.test.ts`, pas par l'écran. La garde de l'écran lit l'aperçu des permissions à
l'ouverture de la page (changement de compte : la page est rechargée par la navigation).

**Reste** : K-14 (coordination, ADR-K8 révision 4) et EC-56 (coordination) : non anticipés, livraisons séparées
attendues ; C5 modules en attente du lot de contrat ; `GET /v1/ops` hors de la file exclusive [H] ; limites du masquage
inchangées. La limite « aucun écran `movePoint`/`leave` » des comptes rendus précédents est levée par cette tranche.

### 2026-10-02T11:33Z — LIV-20261002-1135-K reçu (lu à 11:33Z ; écrans C7 intégrés dans 270fede, levée sous réserves ; relance en quatre parties : suites MC30, EC-56, contrat K-14 seul puis code générique ; assemblage 270fede fusionné)

### 2026-10-02T11:49Z — LIV-20261002-1135-K : compte rendu, parties 1 (suites MC30) et 2 (EC-56)

UC couverts : UC-42 (C7 (d), (e) ; réalignement C4).

**Partie 1, suites MC30 — fait, vérifié**
- **MC30-K-1** : phrase « Limites » de `SyncPage.tsx` corrigée (« rejoindre une équipe : assistant « Rejoindre une
  équipe » de « Mise en place de l’équipe » ») ; sous le refus d'une identité différente, l'écran nomme l'assistant
  (« Pour rejoindre ce point : assistant « Rejoindre une équipe » (section « Mise en place de l’équipe », ou accueil sans
  espace ouvert). »), sans toucher au message de l'API ; vérifié dans le parcours.
- **MC30-K-2** : `sync.leave` avec coffre indisponible ou illisible : « nœud de ce poste illisible ici : non détaché au
  point s’il était inscrit ; son administrateur peut révoquer le jeton de ce compte » (jamais « aucun nœud à
  détacher ») ; test d'intégration (poste rouvert avec un coffre illisible : nœud toujours attribué au point) et parcours.
- **MC30-K-3** : libellé du motif `not-registered` : « poste non inscrit au point (à l’écriture, ou sorti de l’équipe
  avant l’envoi) » (code de motif inchangé, `src/core/sync/journal.ts`) ; test d'intégration et parcours.
- **MC30-K-4** : test d'intégration à quatre comptes (lecture seule ; toutes capacités sur Alpha seulement ; capacité
  `sync.movePoint` nommée ; administrateur) : décision de l'aperçu (`denied`/`partial`/`granted`) et code de l'API
  (`FORBIDDEN` avec « Alpha » pour la décision partielle, garde franchie sinon) ; parcours : compte « Noé » (tout sur
  Alpha seulement) → refus affiché, aucun bouton.
- **MC30-K-5** : focus donné au résultat de la sortie (`tabIndex=-1`, vérifié `toBeFocused`) ; zones `role="status"`
  montées avant le résultat ; « Vérification de l’adresse… (lecture de l’identité du point, jusqu’à 10 s) » pendant
  `sync.movePoint` ; aperçu des permissions en lecture ou illisible : dit (jamais une section muette).
- **MC30-K-7** : heures des mutations consignées ci-dessous (début → fin de chaque mutation).
- MC30-K-6 : information (parcours à trousseau : plus tard).

**Partie 2, EC-56 (K-16) — fait, vérifié**
- (a) `realignAsPoint` : `actorId: this.s.actor.id`, `actorName: « <arbitre> — réalignement sur le point (sans droit
  d’écriture) »` ; jamais repris d'une opération reçue. (c) `accountName` : texte actuel gardé.
- (b) **Compte emprunté** (revue EC56-1) : lu au journal de réception — nouvelle table `sync_received_entities`
  (migration `sync.0007_received_entities` : objets touchés par chaque opération reçue du point, et son compte), remplie
  dans la transaction du rejeu de réception, **propre au poste** (`stationTables` du module `sync`, comme
  `sync_received`) ; dernière opération reçue d'un autre compte sur l'objet. Un réalignement
  n'est jamais une opération reçue : il n'est donc jamais retenu ; aucune reconnaissance par `actor_name`.
- (d) Tests (`sync-conflicts.test.ts`) : E15 (`actor_id` = arbitre) ; **E15d** (deux arbitres sans droit, Zoé puis
  Max, même poste, même objet : les deux réalignent, chacun auteur) ; trace d'un refus pendant le réalignement
  (`access.denied` : `actor_id` = arbitre, `data.accountId` = compte emprunté).
- (e) Fiche : K-16 « option (a) livrée et employée », MC14-K-4 repris.
- **Limite** : un objet reçu avant la version qui tient ce journal n'a pas d'auteur connu : « garder celle du point »
  sans droit y est refusé (« prendre acte » offert), comme avant EC-56 en l'absence d'auteur. Choix réversible, à revoir.

**Vérifications des parties 1 et 2** (sur `23e476c`, arbre propre hors du test de contrat K-14 non suivi) :
`check-overlaps --chantier K` (11:51:50Z) : sortie 2, 0 bloquant, « vérification incomplète » ; `npm run verify`,
environnement redirigé (11:51:55Z → 12:02:19Z) : **exit 0** ; vitest 229 fichiers réussis, 1 ignoré ; 2490 tests
réussis, 34 ignorés ; Playwright 97 réussis. Un lancement précédent (sur `30fcb40`, sans `sync_received_entities`
dans `stationTables`) a été arrêté par son identifiant avant sa fin, pour cette correction ; non compté.

**Mutations, partie 1** (`TMPDIR` privé, worktree jetable de `HEAD`, `git worktree prune` au début ; « détectée »
seulement si un test échoue, rapport JSON Playwright ou vitest) : **10 sur 10 détectées**.

```text
[11:37:54Z → 11:38:22Z] C7d section du déménagement absente: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:38:22Z → 11:38:50Z] C7e section de la sortie absente: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:38:50Z → 11:39:18Z] garde des droits retirée (toujours permis): détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:39:18Z → 11:39:47Z] sortie sans confirmation (appel direct): détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:39:47Z → 11:40:19Z] message de la sortie non affiché: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:40:19Z → 11:40:47Z] M4 de MC30 : décision « partielle » acceptée: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:40:47Z → 11:41:15Z] MC30-K-1 : assistant « Rejoindre une équipe » non nommé: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:41:15Z → 11:41:45Z] MC30-K-5 : focus non donné au résultat: détectée — « point déménagé et sortie de ce poste, depuis l’écran » en échec
[11:41:45Z → 11:41:54Z] MC30-K-2 : coffre illisible dit « aucun nœud à détacher »: détectée — « MC30-K-2, MC30-K-3 : sortie d’un poste dont le coffre est illisible message exact : nœud non lu, non détaché au point ; le point le garde ; motif de l’opération gardée juste » en échec
[11:41:54Z → 11:42:03Z] MC30-K-3 : ancien libellé du motif: détectée — « MC30-K-2, MC30-K-3 : sortie d’un poste dont le coffre est illisible message exact : nœud non lu, non détaché au point ; le point le garde ; motif de l’opération gardée juste » en échec
{"detected": 10, "total": 10}
```

```python
#!/usr/bin/env python3
"""Mutations des écrans C7 (d), (e) et des suites MC30 (LIV-20261002-1135-K). Usage : TMPDIR=<dossier privé court> python3 mut-mc30.py [RACINE].
Worktree jetable de HEAD sous $TMPDIR (obligatoire), `git worktree prune` au début (MC26-K-2) ; pour chaque mutation :
construction puis parcours e2e `sync-move-leave.spec.ts` (ou tests vitest nommés) ; « détectée » seulement si un test
échoue (rapport JSON de Playwright ou de vitest, distinct par mutation et effacé avant), « erreur » si la construction
échoue. Heure (UTC) de début et de fin de chaque mutation imprimée (MC30-K-7)."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
UI = 'src/renderer/features/sync/PointMoveLeave.tsx'
SPEC = 'tests/e2e/sync-move-leave.spec.ts'
SVC = 'src/backend/modules/sync/service.ts'
JRN = 'src/core/sync/journal.ts'
VT = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('C7d section du déménagement absente', UI, '      {status.point && (\n        <section className="card" aria-label="Point déménagé">', '      {false && (\n        <section className="card" aria-label="Point déménagé">'),
  ('C7e section de la sortie absente', UI, '      {(status.point || left) && (', '      {false && ('),
  ('garde des droits retirée (toujours permis)', UI, "return { allowed: c?.decision === 'always' || c?.decision === 'granted',", 'return { allowed: true,'),
  ('sortie sans confirmation (appel direct)', UI, 'onClick={() => setConfirming(true)}>', 'onClick={leave}>'),
  ('message de la sortie non affiché', UI, '                <p>{left.message}</p>\n', ''),
  ('M4 de MC30 : décision « partielle » acceptée', UI, "c?.decision === 'always' || c?.decision === 'granted'", "c?.decision !== 'denied'"),
  ('MC30-K-1 : assistant « Rejoindre une équipe » non nommé', UI, '{moveError && /identité différente/.test(moveError.message) && (', '{false && ('),
  ('MC30-K-5 : focus non donné au résultat', UI, 'if (left) leftRef.current?.focus();', ''),
  ('MC30-K-2 : coffre illisible dit « aucun nœud à détacher »', SVC, "node.state === 'unavailable' || node.state === 'unreadable'\n        ?", "false\n        ?", VT),
  ('MC30-K-3 : ancien libellé du motif', JRN, "'poste non inscrit au point (à l’écriture, ou sorti de l’équipe avant l’envoi)'", "'poste non inscrit au point au moment de l’écriture'", VT),
]
if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé.')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
base = tempfile.mkdtemp(prefix='kc7-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
home = os.path.join(base, 'h')
env = dict(os.environ)
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', XDG_RUNTIME_DIR=home + '/r', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, *vt) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'pw-{i}.json')
        if os.path.exists(report): os.remove(report)
        if vt:
            try:
                subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', vt[0]], cwd=wt, env=env, capture_output=True, text=True)
            finally:
                open(p, 'w').write(src)
            try:
                data = json.load(open(report))
                failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
                verdict = 'détectée' if failed else 'NON détectée'
            except Exception:
                failed, verdict = [], 'erreur (rapport illisible)'
            t1 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
            results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
            print(f'[{t0} → {t1}] {name}: {verdict}' + (f" — « {failed[0]} » en échec" if failed else ''), flush=True)
            continue
        try:
            b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=env, capture_output=True, text=True)
            if b.returncode != 0:
                verdict, failed = 'erreur (construction)', []
            else:
                e2 = dict(env, PLAYWRIGHT_JSON_OUTPUT_NAME=report)
                subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', SPEC], cwd=wt, env=e2, capture_output=True, text=True)
                failed = []
                try:
                    data = json.load(open(report))
                    def walk(suite):
                        for s in suite.get('suites', []): yield from walk(s)
                        for sp in suite.get('specs', []):
                            for t in sp.get('tests', []):
                                if any(r.get('status') in ('failed', 'timedOut') for r in t.get('results', [])): yield sp['title']
                    failed = [t for s in data.get('suites', []) for t in walk(s)]
                    verdict = 'détectée' if failed else 'NON détectée'
                except Exception:
                    verdict = 'erreur (rapport illisible)'
        finally:
            open(p, 'w').write(src)
        t1 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f'[{t0} → {t1}] {name}: {verdict}' + (f" — « {failed[0]} » en échec" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Mutations, partie 2** : **4 sur 4 détectées** ; E1 (recherche de l'historique d'avant EC56-1, auteur distinct gardé)
détectée par E15d seul.

```text
[11:46:36Z → 11:47:10Z] E1 recherche du compte emprunté dans l’historique (avant EC56-1), auteur distinct gardé: détectée — 1 test(s) en échec, dont « EC-56 (K-16, revue EC56-1) : auteur distinct au réalignement, compte emprunté lu au journal de 
[11:47:10Z → 11:47:42Z] E2 sans auteur distinct (historique au compte emprunté): détectée — 3 test(s) en échec, dont « revue du moment C (MC12-K-1 à MC12-K-5) MC12-K-3 (E15) : compte passé en lecture seule après le constat : « garder celle du poin
[11:47:42Z → 11:48:15Z] E3 objets reçus non inscrits au journal de réception: détectée — 3 test(s) en échec, dont « revue du moment C (MC12-K-1 à MC12-K-5) MC12-K-3 (E15) : compte passé en lecture seule après le constat : « garder celle du point 
[11:48:15Z → 11:48:49Z] E4 compte emprunté = l’arbitre lui-même (filtre retiré): détectée — 3 test(s) en échec, dont « revue du moment C (MC12-K-1 à MC12-K-5) MC12-K-3 (E15) : compte passé en lecture seule après le constat : « garder celle du 
{"detected": 4, "total": 4}
```

```python
#!/usr/bin/env python3
"""Mutations EC-56 de K (LIV-20261002-1135-K). Usage : TMPDIR=<dossier privé> python3 mut-ec56.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
CF = 'tests/integration/sync-conflicts.test.ts'
MUTS = [
  ('E1 recherche du compte emprunté dans l’historique (avant EC56-1), auteur distinct gardé', SVC,
   """      'SELECT account_id FROM sync_received_entities WHERE entity_id = ? AND account_id <> ? ORDER BY seq DESC LIMIT 1',""",
   """      'SELECT actor_id AS account_id FROM events WHERE entity_id = ? AND actor_id IS NOT NULL AND actor_id <> ? ORDER BY seq DESC LIMIT 1',""", [CF]),
  ('E2 sans auteur distinct (historique au compte emprunté)', SVC, ', actorId: this.s.actor.id, actorName: mention });', ' });', [CF]),
  ('E3 objets reçus non inscrits au journal de réception', SVC,
   "      this.s.db.run('INSERT INTO sync_received_entities (op_id, entity_id, account_id) VALUES (?, ?, ?) ON CONFLICT (op_id, entity_id) DO NOTHING', tx.operationId, id, r.accountId);", '      void id;', [CF]),
  ('E4 compte emprunté = l’arbitre lui-même (filtre retiré)', SVC, "ORDER BY seq DESC LIMIT 1',\n      entityId,\n      this.s.actor.id,", "AND ? IS NOT NULL ORDER BY seq DESC LIMIT 1',\n      entityId,\n      this.s.actor.id,", [CF]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-02T12:05Z — LIV-20261002-1135-K : compte rendu, partie 3 (K-14), commit de contrat seul (§9.3 point 1)

UC couverts : UC-42 (partage des transcriptions, préalable ; aucun code de partage dans ce commit).

**Fait, vérifié**
- `src/core/contracts/api/sync.ts` : `SyncNode.tokenAccountId` (titulaire du jeton, `null` hors inscription ; champ
  ajouté, facultatif pour les appelants anciens, K14V-2), rempli par `sync.node` d'après le compte gardé à
  l'inscription ; `SyncStatus.pointIdKnown` (identité du point gardée sur ce poste, C7 (d)) ;
  `sync.contentDeliveries { sha256, projectId } → { deliveries: number | null, present }` (`HEAD` du couple au point :
  `200` présent ; `404`/`410` absent ; remises lues dans `x-pos-deliveries`, `null` tant que le point ne les dit pas).
- `src/core/contracts/api/access.ts` : `access.projectReaderCount { projectId } → { count }` (comptes actifs qui lisent
  le projet, même décision que `projects.get`, calcul local ; espace individuel : 0, choix réversible).
- `src/core/sync/protocol.ts` : `CONTENT_ERROR_CODES` (+ `share_stopped`, `share_purged`), `CONTENT_GONE_STATUS` (410)
  et `CONTENT_GONE_CODES` (d'après l'état de la ligne, §9.1 point 6), en-têtes `x-pos-error` (K14-2), `x-pos-reason`
  et motifs `token_refused` / `account_disabled` du code `forbidden` (inchangé), `x-pos-deliveries` et route
  `/deliveries`, `pointErrorBodySchema` (corps ancien toujours lu) ; ligne « 429 : inchangé, essai plus tard » et routes
  C5 décrites. Le point n'émet pas encore ces ajouts (code générique, étape suivante).
- `src/core/access/catalog.ts` : précisions des **16** méthodes `recordingShares.*` selon le §9.5 (administration de
  l'espace : `setAuthorization`, `decideGrant`, `stopAsManager`, `purgeAsManager` ; écriture sur le projet :
  `requestGrant`, `publish` par `projectId`, `stop`, `purge`, `flagConsentWithdrawn` par `shareId` résolu par le
  module ; `retire` : lecture du projet du partage, « file du poste seulement » ; lectures : `authorization`, `grants`
  (espace, toute portée), `list`, `received` (projet facultatif, toute portée, par ligne), `content` (par `shareId`) ;
  `preview` : écriture, par `recordingId`) ; `sync.contentDeliveries` et `access.projectReaderCount` : lecture du projet.
  Choix de K (réversible) pour les deux méthodes « file seulement » : `flagConsentWithdrawn` en écriture (auteur),
  `retire` en lecture (tout compte qui lit le projet).
- Table **reproduite** `sync_station_event_ranges` (migration `sync.0008_station_event_ranges`, déclarée dans
  `reproducedTables`, ni répliquée ni propre au poste ; K14L-2) et fonction de lecture exportée
  `retiredStationEventRanges` (`src/backend/modules/sync/station.ts`), pour `backup/audit.ts` (coordination). Écrite par
  le code générique (retrait des genres `stationEventKinds`).
- Tests : `tests/unit/access-recording-shares.test.ts` (fige le §9.5 : nature, forme de cible, groupe, statut
  `precise` des 16 méthodes ; méthodes ajoutées ; constantes du protocole ; table reproduite et sa lecture) ;
  `tests/integration/sync-k14-contrat.test.ts` (point réel : `tokenAccountId`, `pointIdKnown`, lecteurs, remises d'un
  contenu déposé ou absent). Test du dépôt `contrat-k14.test.ts` (règle par défaut) inchangé et réussi.
- Fiche : K-14 « révision 4, alignée, lot publié » ; (b) point 7 remplacé par un renvoi au §9.
- **Mutations** (worktree jetable de `HEAD`, `TMPDIR` privé, « détectée » seulement par un test en échec) : **5 sur 6
  détectées** ; C5 (comptes désactivés comptés comme lecteurs) **équivalente** : la décision d'accès refuse déjà un
  compte désactivé (filtre `active` redondant, gardé pour la lecture). Assertion « compte désactivé non compté, réactivé
  compté » ajoutée au test ; l'équivalence a été confirmée en rejouant C5 **dans l'arbre de travail** (fichier rétabli
  par `git checkout`, `git status` propre ensuite), et non dans un worktree : écart à la règle MC24-K-3, dit ici.

```text
[12:05:13Z → 12:05:15Z] C1 publish par projet facultatif (§9.5 changé): détectée — 2 test(s) en échec, dont « K-14 §9.5 : précisions d’accès des méthodes `recordingShares.*` les 16 méthodes du contrat sont précis
[12:05:15Z → 12:05:17Z] C2 decideGrant en écriture au lieu d’administration: détectée — 1 test(s) en échec, dont « K-14 §9.5 : précisions d’accès des méthodes `recordingShares.*` les 16 méthodes du contrat sont p
[12:05:17Z → 12:05:19Z] C3 retrait par consent_withdrawn mal codé: détectée — 1 test(s) en échec, dont « K-14 : protocole des contenus (§9.1 point 6, K14-2) 410 d’après l’état de la ligne : chaque état retiré a s
[12:05:19Z → 12:05:25Z] C4 tokenAccountId non rempli: détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point connue, lecteurs d’un projet, remises d’un cont
[12:05:25Z → 12:05:30Z] C5 lecteurs : comptes désactivés comptés: NON détectée
[12:05:30Z → 12:05:36Z] C6 remises : 404 traité comme présent: détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point connue, lecteurs d’un projet, remises 
{"detected": 5, "total": 6}
```

```python
#!/usr/bin/env python3
"""Mutations du contrat seul K-14 (LIV-20261002-1135-K). Usage : TMPDIR=<dossier privé> python3 mut-k14c.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
MUTS = [
  ('C1 publish par projet facultatif (§9.5 changé)', CAT, "'recordingShares.publish': w('Partager une transcription avec l’équipe', 'recordings', project()),", "'recordingShares.publish': w('Partager une transcription avec l’équipe', 'recordings', optProject()),", [U]),
  ('C2 decideGrant en écriture au lieu d’administration', CAT, "'recordingShares.decideGrant': a('Décider une demande de partage (responsable)', 'recordings'),", "'recordingShares.decideGrant': w('Décider une demande de partage (responsable)', 'recordings'),", [U]),
  ('C3 retrait par consent_withdrawn mal codé', PRO, "consent_withdrawn: 'share_stopped', purged", "consent_withdrawn: 'share_purged', purged", [U]),
  ('C4 tokenAccountId non rempli', SVC, ", tokenAccountId: this.tokenAccountId() }", ", tokenAccountId: null }", [I]),
  ('C5 lecteurs : comptes désactivés comptés', ACS, "(acc) => acc.active && this.decideFor(", "(acc) => this.decideFor(", [I]),
  ('C6 remises : 404 traité comme présent', SVC, "if (res.status === 404 || res.status === CONTENT_GONE_STATUS) return { deliveries: null, present: false };", "if (res.status === CONTENT_GONE_STATUS) return { deliveries: null, present: false };", [I]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Vérifications** (sur `5f5eaf4`, arbre propre) : `check-overlaps --chantier K` (12:06:11Z) : sortie 2, 0 bloquant,
« vérification incomplète » ; `npm run verify`, environnement redirigé (12:06:15Z → 12:16:17Z) : **exit 0** ; vitest
231 fichiers réussis, 1 ignoré ; 2499 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Fichiers** : `src/core/contracts/api/sync.ts`, `src/core/contracts/api/access.ts`, `src/core/sync/protocol.ts`,
`src/core/access/catalog.ts`, `src/backend/modules/sync/{index,service,station}.ts`,
`src/backend/modules/access/{index,service}.ts`, `tests/unit/access-recording-shares.test.ts` (nouveau),
`tests/integration/sync-k14-contrat.test.ts` (nouveau), `tests/integration/sync-replication.test.ts`, cette fiche.
Migrations nouvelles : `sync.0007_received_entities` (partie 2), `sync.0008_station_event_ranges` ; aucune migration
figée touchée.

**Reste (partie 3, code générique, §9.3 point 2)** : 410 au point, retrait par compte des références, `PRAGMA
user_version` du magasin, `source` des rejeux, dépôt, réception, `HEAD` par copie, exécution de la file,
`stationEventKinds` (retrait et relevé), refus de `CONTENTS_DIR`, magasin C5 et `FilesPort`, cinq chemins de K14-10,
`x-pos-error`/`reason`/remises émis par le point. Prochaine livraison de K.

### 2026-10-02T13:27Z — LIV-20261002-1330-K reçu (lu à 13:27Z ; MC31 : EC-56 fermé, contrat K-14 levé sous réserves ; R-46 « a » ; relance en trois parties : réserves du contrat seules, suites EC-56 et MC30, code générique ; assemblage 32639d5 fusionné)

### 2026-10-02T13:31Z — LIV-20261002-1330-K : compte rendu, partie 1 (réserves du contrat K-14, poussées seules)

**Fait, vérifié**
- **MC31-K14C-1** (choix de la coordination) : `sync.setToken` et `sync.clearToken` suspendent le titulaire connu
  (`token_holder_unconfirmed`) ; `tokenAccountId` vaut `null` jusqu'à la confirmation suivante par le point
  (inscription, ou jonction qui inscrit) ; le compte gardé à l'inscription sert toujours au tri des opérations envoyées
  (inchangé). Test : nouveau jeton de Lou sans réinscription → `null` ; inscription → Lou ; retour au jeton de Camille →
  `null`, puis Camille. **Limite** : « file gardée tant que `null` » sera tenu par l'exécution de la file (code
  générique, partie 3) : aucune file n'est encore exécutée.
- **MC31-K14C-2** : test où le compte choisi (Lou) n'est pas le titulaire (Camille) : `tokenAccountId` = Camille.
- **MC31-K14C-3** (choix de la coordination, R-46 B) : `flagConsentWithdrawn` en **lecture** du projet du partage, comme
  `retire` ; le gestionnaire de M garde « auteur de la ligne » et « file seulement ». Test (décision d'accès) : auteur
  réduit à la lecture du projet → accordé ; autre projet ou aucun droit → refusé.
- **MC31-K14C-4** : `sync.contentDeliveries` : `401`/`403` → `FORBIDDEN` « Le point refuse le jeton de ce poste (jeton
  révoqué, compte désactivé ou jeton d’un autre point) : remises inconnues, rien n’est déposé de nouveau. », jamais
  `present: false` ; test (jeton révoqué au point).
- **MC31-K14C-5** : `pointErrorBodySchema.reason` : texte borné ; motif inconnu accepté, lu comme un refus `forbidden`
  ordinaire ; test inversé.
- **MC31-K14C-9** : note de `sync.node` au catalogue (identifiant opaque du titulaire). **MC31-K14C-10** : `anyScope`
  figé par le test du §9.5. **MC31-K14C-11** : `retiredStationEventRanges` ne rend `[]` que si la table manque.
- MC31-K14C-6, -7, -8, -12 : informations, sans action de K (K14C-7 réglé par K14C-1 à l'exécution de la file).

**Mutations** (worktree jetable, `TMPDIR` privé, « détectée » seulement par un test en échec) : **8 sur 8**, dont X5 et
X6 du relecteur.

```text
[13:30:50Z → 13:30:59Z] R1 nouveau jeton : titulaire gardé (MC31-K14C-1): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point 
[13:30:59Z → 13:31:05Z] R2 titulaire jamais confirmé par l’inscription: détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point 
[13:31:05Z → 13:31:11Z] X6 titulaire = compte choisi (MC31-K14C-2): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point connue,
[13:31:11Z → 13:31:13Z] R3 retrait d’accord en écriture (MC31-K14C-3): détectée — 2 test(s) en échec, dont « K-14 §9.5 : précisions d’accès des méthodes `recordingShares.*` les 16 mé
[13:31:13Z → 13:31:19Z] X5 refus du jeton lu comme absent (MC31-K14C-4): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel titulaire du jeton, identité du point co
[13:31:19Z → 13:31:21Z] R4 motif inconnu refusé (MC31-K14C-5): détectée — 1 test(s) en échec, dont « K-14 : protocole des contenus (§9.1 point 6, K14-2) en-têtes et motifs du refus d’un j
[13:31:21Z → 13:31:24Z] R5 anyScope retiré de `grants` (MC31-K14C-10): détectée — 1 test(s) en échec, dont « K-14 §9.5 : précisions d’accès des méthodes `recordingShares.*` les 16 méth
[13:31:24Z → 13:31:26Z] R6 toute erreur rendue vide (MC31-K14C-11): détectée — 1 test(s) en échec, dont « K-14 : relevé des numéros d’historique retirés (§9.1 point 8, K14L-2) fonction d
{"detected": 8, "total": 8}
```

```python
#!/usr/bin/env python3
"""Mutations des réserves du contrat K-14 (LIV-20261002-1330-K). Usage : TMPDIR=<dossier privé> python3 mut-k14r.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
STA = 'src/backend/modules/sync/station.ts'
MUTS = [
  ('R1 nouveau jeton : titulaire gardé (MC31-K14C-1)', SVC, "      if (this.stateGet('token_holder_unconfirmed') !== null) return null;\n", '', [I]),
  ('R2 titulaire jamais confirmé par l’inscription', SVC, "      this.s.db.run(`DELETE FROM sync_state WHERE key = 'token_holder_unconfirmed'`);\n", '', [I]),
  ('X6 titulaire = compte choisi (MC31-K14C-2)', SVC, ", tokenAccountId: this.tokenAccountId() }", ", tokenAccountId: this.s.actor.id }", [I]),
  ('R3 retrait d’accord en écriture (MC31-K14C-3)', CAT, "'recordingShares.flagConsentWithdrawn': r(", "'recordingShares.flagConsentWithdrawn': w(", [U]),
  ('X5 refus du jeton lu comme absent (MC31-K14C-4)', SVC, "if (res.status === 404 || res.status === CONTENT_GONE_STATUS) return", "if (res.status === 404 || res.status === 403 || res.status === CONTENT_GONE_STATUS) return", [I]),
  ('R4 motif inconnu refusé (MC31-K14C-5)', PRO, "reason: z.string().max(40).optional() });", "reason: z.enum(FORBIDDEN_REASONS).optional() });", [U]),
  ('R5 anyScope retiré de `grants` (MC31-K14C-10)', CAT, "'recordingShares.grants': r('Voir les demandes de partage', 'recordings', WS, { anyScope: true,", "'recordingShares.grants': r('Voir les demandes de partage', 'recordings', WS, {", [U]),
  ('R6 toute erreur rendue vide (MC31-K14C-11)', STA, "    if (e instanceof Error && /no such table/i.test(e.message)) return [];\n    throw e;", "    void e;\n    return [];", [U]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Fichiers** : `src/backend/modules/sync/{service,station}.ts`, `src/core/access/catalog.ts`, `src/core/sync/protocol.ts`,
`tests/unit/access-recording-shares.test.ts`, `tests/integration/sync-k14-contrat.test.ts`, cette fiche.

**Vérifications** (sur `e8c186e`, arbre propre) : `check-overlaps --chantier K` (13:31:41Z) : sortie 2, 0 bloquant,
« vérification incomplète » ; `npm run verify`, environnement redirigé (13:31:56Z → 13:43:04Z) : **exit 0** ; vitest
232 fichiers réussis, 1 ignoré ; 2526 tests réussis, 34 ignorés ; Playwright 97 réussis.

### 2026-10-02T13:58Z — LIV-20261002-1330-K : compte rendu, partie 2 (suites MC31 d'EC-56 et de MC30)

**Fait, vérifié**
- **MC31-K-1** : test (`sync-conflicts.test.ts`) : poste B qui tient des lignes de `sync_received_entities` → archive
  de B → nouveau point → poste D qui le rejoint : 0 ligne au point et sur D (déclaration `stationTables` tenue).
- **MC31-K-2** (essai E3) : test : Camille puis Zoé écrivent l'objet au point ; Lou et Zoé perdent l'écriture, Camille
  la garde ; « garder celle du point » de Lou refusé en nommant « Zoé » (dernière opération reçue).
- **MC31-K-3** : `MoveProgress` et `RightsState` exportés de `PointMoveLeave.tsx` et employés par l'écran ; test de
  composant `tests/unit-web/sync-point-move-leave.test.ts` (rendu statique) : texte d'attente, erreur de l'aperçu des
  permissions, sections jamais muettes avant la lecture des permissions. **Limite** : l'appel lent ou en échec n'est
  pas simulé (environnement `node`, sans interaction) ; fichier hors des chemins attribués à K : demande **K-19**.
- **MC31-K-4** : décision ADR-K9 (« garder celle du point » sans droit) réécrite selon la règle en vigueur ; K-16 :
  « Bloqué : rien ».
- **MC31-K-7** : test renommé « E15f (revue EC56-1, essai E6) » ; `sent: 0` après les deux réalignements ; trace d'un
  refus : code `VALIDATION` et message « … Zoé … prenez acte ».
- **MC31-K-8** : parcours `tests/e2e/sync-move-leave.spec.ts` passé **après** le dernier commit qui touche l'écran
  (`bf8dbc4`, 13:45:01Z) :

```text
2026-10-02T13:46:38Z
build 0
  ✓  1 tests/e2e/sync-move-leave.spec.ts:35:5 › point déménagé et sortie de ce poste, depuis l’écran (3.2s)
  1 passed (12.7s)
2026-10-02T13:46:56Z
```

**Mutations** : **5 sur 5 détectées** (MK2, MK4, MK7, MK8 du relecteur, et MK9 ; lignes du journal tronquées).

```text
[13:45:13Z → 13:45:49Z] MK2 journal de réception retiré de stationTables (MC31-K-1): détectée — 1 test(s) en échec, dont « EC-56 (K-16, revue EC56-1) : auteur distinct au réalignement, comp
[13:45:49Z → 13:46:27Z] MK4 plus ancienne opération reçue au lieu de la dernière (MC31-K-2): détectée — 1 test(s) en échec, dont « EC-56 (K-16, revue EC56-1) : auteur distinct au réalignem
[13:46:27Z → 13:46:28Z] MK7 « Vérification de l’adresse… » jamais affiché (MC31-K-3): détectée — 1 test(s) en échec, dont « MC31-K-3 : indications des écrans C7 « Vérification de l
[13:46:28Z → 13:46:31Z] MK8 erreur de l’aperçu des permissions jamais affichée (MC31-K-3): détectée — 1 test(s) en échec, dont « MC31-K-3 : indications des écrans C7 aperçu des permissio
[13:46:31Z → 13:46:32Z] MK9 section muette pendant la lecture des permissions: détectée — 1 test(s) en échec, dont « MC31-K-3 : indications des écrans C7 section rendue avant la lecture des p
{"detected": 5, "total": 5}
```

```python
#!/usr/bin/env python3
"""Mutations des suites MC31 d'EC-56 et de MC30 (LIV-20261002-1330-K). Usage : TMPDIR=<dossier privé> python3 mut-mc31.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
IDX = 'src/backend/modules/sync/index.ts'
UI = 'src/renderer/features/sync/PointMoveLeave.tsx'
CF = 'tests/integration/sync-conflicts.test.ts'
UW = 'tests/unit-web/sync-point-move-leave.test.ts'
MUTS = [
  ('MK2 journal de réception retiré de stationTables (MC31-K-1)', IDX, "'sync_received', 'sync_received_entities', ", "'sync_received', ", [CF]),
  ('MK4 plus ancienne opération reçue au lieu de la dernière (MC31-K-2)', SVC, "WHERE entity_id = ? AND account_id <> ? ORDER BY seq DESC LIMIT 1", "WHERE entity_id = ? AND account_id <> ? ORDER BY seq ASC LIMIT 1", [CF]),
  ('MK7 « Vérification de l’adresse… » jamais affiché (MC31-K-3)', UI, "{busy ? 'Vérification de l’adresse… (lecture de l’identité du point, jusqu’à 10 s)' : ''}", "{busy ? '' : ''}", [UW]),
  ('MK8 erreur de l’aperçu des permissions jamais affichée (MC31-K-3)', UI, "  return error ? (\n    <ErrorBanner", "  return false ? (\n    <ErrorBanner", [UW]),
  ('MK9 section muette pendant la lecture des permissions', UI, "          {!rights.data ? (\n            rightsState\n          ) : !moveRight.allowed ? (", "          {!rights.data ? (\n            null\n          ) : !moveRight.allowed ? (", [UW]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Vérifications** (sur `bf8dbc4`, arbre propre) : `check-overlaps --chantier K` (13:47:19Z) : sortie 2, 0 bloquant,
« vérification incomplète » ; `npm run verify`, environnement redirigé (13:47:22Z → 13:57:52Z) : **exit 0** ; vitest
233 fichiers réussis, 1 ignoré ; 2531 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Fichiers** : `src/renderer/features/sync/PointMoveLeave.tsx`, `tests/integration/sync-conflicts.test.ts`,
`tests/unit-web/sync-point-move-leave.test.ts` (nouveau, K-19), cette fiche.

**Reste** : partie 3, code générique du lot K-14 (§9.3 point 2, §9.1 complété par R-46 « a ») : prochaine livraison de K.


### 2026-10-02T14:23Z — LIV-20261002-1430-K reçu (lu à 14:23Z ; MC32 : réserves du contrat K-14 levées sous réserves ; MC32-K-1 à K-5 ; partie 2 de LIV-20261002-1330-K déjà poussée après 4009008 ; assemblage db1c452 fusionné)

### 2026-10-02T14:26Z — LIV-20261002-1430-K : compte rendu, partie 1 (réserves MC32 du titulaire du jeton)

**Fait, vérifié**
- **MC32-K-1** (choix de la coordination) : le titulaire est gardé **avec le nœud dans le coffre** (`{ node, since,
  accountId, tokenSha }` écrit à l'inscription). `tokenAccountId` = `null` si une suspension est posée, ou si le jeton
  actuel du coffre n'est pas celui de l'inscription (empreinte gardée dans le coffre seulement, jamais dans l'espace,
  une sauvegarde ou l'historique ; ajout de K au choix de la coordination : une restauration qui ramène l'absence de
  suspension ne ramène jamais un titulaire périmé) ; sinon le compte du secret du nœud. Ancien secret de nœud sans
  titulaire : `null`. Test **E5** : inscription sous Lou après une archive faite sous Camille, puis restauration dans le
  même dossier → Lou (le coffre), jamais Camille ; variante sans réinscription (nouveau jeton puis restauration) → `null`.
- **MC32-K-2** : commentaire de `SyncNode.tokenAccountId` aligné (« `null` aussi après un nouveau jeton ou un jeton
  effacé, tant que le point ne l'a pas confirmé » ; compte attendu = compte choisi si inconnu ; exécution seulement si
  compte choisi = titulaire confirmé = compte attendu).
- **MC32-K-4** : tests de Y1 (`clearToken` juste après une inscription confirmée → `null`), Y3 (après `setToken`,
  `syncNow` et `test` ne confirment pas), Y6 (« no such column » remonte).
- **MC32-K-5** : la suspension est posée **avant** l'écriture du jeton dans le coffre.
- MC32-K-3 (confirmation sans nouveau nœud, écran du jeton) : partie 3, avec le code générique.

**Mutations** : **5 sur 5 détectées** (Y1, Y3, Y6 du relecteur ; E5 : titulaire relu dans `sync_state` ; titulaire du
nœud sans contrôle d'empreinte).

```text
[14:26:15Z → 14:26:22Z] Y1 clearToken sans suspension: détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel MC32-K-1, MC32-K-4 : titulaire gardé avec le nœud dans le coffre ; seule l’inscription le confirme ; restauration dans le même dossier »
[14:26:22Z → 14:26:27Z] Y1b suspension et empreinte ignorées (titulaire du nœud seul): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel MC32-K-1, MC32-K-4 : titulaire gardé avec le nœud dans le coffre ; seule l’inscription le confirme ; restauration dans le même dossier »
[14:26:27Z → 14:26:33Z] Y3 syncNow lève la suspension: détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel MC32-K-1, MC32-K-4 : titulaire gardé avec le nœud dans le coffre ; seule l’inscription le confirme ; restauration dans le même dossier »
[14:26:33Z → 14:26:35Z] Y6 motif « no such » élargi: détectée — 1 test(s) en échec, dont « K-14 : relevé des numéros d’historique retirés (§9.1 point 8, K14L-2) fonction de lecture exportée : plages dans l’ordre, sans contenu ; vide si la table manque »
[14:26:35Z → 14:26:41Z] E5 titulaire lu dans sync_state (avant MC32-K-1): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel MC32-K-1, MC32-K-4 : titulaire gardé avec le nœud dans le coffre ; seule l’inscription le confirme ; restauration dans le même dossier »
{"detected": 5, "total": 5}
```

```python
#!/usr/bin/env python3
"""Mutations des réserves MC32 (LIV-20261002-1430-K). Usage : TMPDIR=<dossier privé> python3 mut-mc32.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
STA = 'src/backend/modules/sync/station.ts'
MUTS = [
  ('Y1 clearToken sans suspension', SVC, "    this.secrets.delete(this.secretKey);\n    this.unconfirmHolder();", "    this.secrets.delete(this.secretKey);", [I]),
  ('Y1b suspension et empreinte ignorées (titulaire du nœud seul)', SVC, "      return bound.state === 'ok' && tokenDigest(bound.secret) === nodeSecret.tokenSha ? nodeSecret.accountId : null;", "      return bound.state === 'ok' ? nodeSecret.accountId : null;", [I]),
  ('Y3 syncNow lève la suspension', SVC, "    const tokenAccount = JSON.parse(this.stateGet('token_account') ?? 'null') as { id: string; name: string } | null;", "    this.s.tx(() => this.s.db.run(`DELETE FROM sync_state WHERE key = 'token_holder_unconfirmed'`));\n    this.nodeCache = null;\n    const tokenAccount = JSON.parse(this.stateGet('token_account') ?? 'null') as { id: string; name: string } | null;", [I]),
  ('Y6 motif « no such » élargi', STA, "/no such table/i.test(e.message)", "/no such/i.test(e.message)", [U]),
  ('E5 titulaire lu dans sync_state (avant MC32-K-1)', SVC, "                ? { state: 'registered', node: v.node, since: typeof v.since === 'string' ? v.since : null, tokenAccountId: this.holderOf(v) }", "                ? { state: 'registered', node: v.node, since: typeof v.since === 'string' ? v.since : null, tokenAccountId: this.stateGet('token_holder_unconfirmed') !== null ? null : ((JSON.parse(this.stateGet('token_account') ?? 'null') as { id?: string } | null)?.id ?? null) }", [I]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Fichiers** : `src/backend/modules/sync/service.ts`, `src/core/contracts/api/sync.ts`,
`tests/integration/sync-k14-contrat.test.ts`, `tests/unit/access-recording-shares.test.ts`, cette fiche.
- **Correction** : `check-overlaps --chantier K` (14:26:57Z, sur `152986d`) : **1 bloquant** `HORS_ATTRIBUTION`
  (`tests/unit-web/sync-point-move-leave.test.ts`, poussé avec la partie 2). Test déplacé sous
  `tests/unit/sync-point-move-leave.test.ts` (K-19, option (b)) ; lancement de `verify` sur `152986d` arrêté par son
  identifiant avant sa fin, non compté.
- `check-overlaps --chantier K` (14:27:25Z, sur `b9aaf28`) : sortie 2 ; **1 bloquant** `HORS_ATTRIBUTION` toujours
  compté : le contrôle lit les commits de la branche depuis la base de l'assemblage, fichier supprimé ensuite compris
  (`aggregateNameStatus` : statut `D`) ; il disparaît à l'intégration de `b9aaf28` (base déplacée). Le contenu de la
  branche ne contient plus ce fichier ; aucune réécriture d'historique (interdite). **Demande à la coordination**
  (K-19) : attribuer `tests/unit-web/sync*` à K (option (a)), ou constater le retrait à l'intégration.
- **Correction (suite)** : le déplacement sous `tests/unit` fait échouer `npm run typecheck` (`verify` sur `0d6e2b3`,
  14:27:55Z → 14:28:02Z, **exit 1** : types DOM absents de la configuration du nœud pour `PointMoveLeave.tsx` et
  `ui.tsx` importés par le test). Test remis sous `tests/unit-web/` ; K-19 : option (a) demandée (obstacle écrit).

- **Vérifications de la partie 1** (sur `5fe8b60`, arbre propre) : `check-overlaps --chantier K` (14:28:41Z) : sortie 2,
  **1 bloquant** `HORS_ATTRIBUTION` (`tests/unit-web/sync-point-move-leave.test.ts`, K-19, décision de la coordination
  attendue), « vérification incomplète » ; `npm run verify`, environnement redirigé (14:28:44Z → 14:39:12Z) :
  **exit 0** ; vitest 233 fichiers réussis, 1 ignoré ; 2534 tests réussis, 34 ignorés ; Playwright 97 réussis.
  Poussée malgré ce bloquant : il est dans l'historique déjà poussé (partie 2) et ne peut être levé que par la
  coordination (K-19) ; les corrections MC32 doivent lui parvenir.

### 2026-10-02T15:32Z — LIV-20261002-1530-K reçu (lu à 15:32Z ; MC33 levée, travail jusqu’à f8b627d intégré ; K-19 option (a) retenue ; relance : épinglage du certificat du point (O-3) avant le code générique K-14, mineurs MC33-K-1, K-2, K-4, puis code générique avec MC33-K-3 ; assemblage 1f3c2ca fusionné)

### 2026-10-02T15:48Z — LIV-20261002-1530-K : compte rendu, parties 1 (épinglage du certificat du point, O-3) et 2 (mineurs MC33)

UC couverts : UC-42 (ligne `UC42.epinglage-point` ; C7 (d)).

**Partie 1, épinglage — fait, vérifié**
- `sync.configure`, `sync.join` : `certificateSha256` accepté (refus `CERTIFICATE_PINNING_UNAVAILABLE` retiré) ;
  `sync.movePoint` : `certificateSha256` facultatif ajouté au contrat ; `SyncStatus.point.certificateSha256` (ajout,
  empreinte publique). Empreinte gardée **avec l'adresse** (migration `sync.0009_point_certificate`, colonne de
  `sync_point`) ; changement tracé à l'historique (empreinte publique, aucun secret).
- **Transport épinglé** (`pinnedFetch`, `sync/service.ts`) : connexion TLS ouverte d'abord ; le certificat feuille est
  accepté **si et seulement si** son empreinte SHA-256 égale l'empreinte épinglée (`timingSafeEqual`) ; la requête HTTP
  (jeton compris) n'est écrite qu'ensuite, **sur cette connexion** (aucun agent : un agent ouvrirait une seconde
  connexion non vérifiée — constaté pendant le travail, test et mutation P2). Avec une empreinte, **ni autorité ni nom
  d'hôte exigés** (certificat autosigné, adresse IP) : l'empreinte seule fait foi. Sans empreinte : validation habituelle
  inchangée.
- Refus clair (`FORBIDDEN`) : « Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce poste :
  certificat du point changé, ou point usurpé. Rien n’a été envoyé (ni jeton ni donnée). … configurez de nouveau
  l’adresse avec la nouvelle empreinte. » — à l'inscription, l'émission de jeton, l'envoi, l'essai, les contenus, la
  jonction et l'identité lue au déménagement.
- Règles (choix de K, R-42) : même adresse réenregistrée **sans** empreinte (l'écran) : l'épinglage est **gardé**
  (jamais retiré en silence) ; autre origine sans empreinte : aucun ; retrait : oublier l'adresse puis la configurer ;
  empreinte refusée pour une adresse sans HTTPS ; déménagement : empreinte donnée, sinon celle déjà épinglée (un autre
  certificat exige donc la nouvelle empreinte).
- Tests `tests/integration/sync-epinglage.test.ts` sur un **point HTTPS réel** à certificat autosigné produit par
  `deploy/point/generer-certificat.sh` (127.0.0.1) : bonne empreinte → jeton émis, inscription, essai, synchronisation ;
  mauvaise → refus, **aucune requête** reçue par le point ; sans empreinte → refus actuel (certificat non validé) ;
  autant de connexions TLS que de requêtes ; déménagement vers un autre certificat refusé sans la nouvelle empreinte,
  accepté avec ; jonction : mauvaise empreinte refusée sans requête, bonne gardée. Test de LK3 adapté (empreinte sur
  une adresse `http` : `VALIDATION`). Sautés si `sh`/OpenSSL manquent (dit au lancement) ; Linux seulement (Windows non
  vérifié). L'écran de l'adresse ne propose pas encore la saisie de l'empreinte (API et assistant de P).

**Partie 2, mineurs MC33 — fait, vérifié**
- **MC33-K-1** : test de composant `tests/unit-web/sync-point-move-leave-erreur.test.ts` (`useQuery` simulé en échec) :
  deux bannières « Permissions de ce compte illisibles » (Q7 détectée). **Limite écrite** (Q6) : le texte d'attente
  pendant `sync.movePoint` n'est pas simulé (aucun appel lent en rendu statique) ; son composant reste tenu.
- **MC33-K-2** : test (secret du nœud récrit à l'ancien format `{ node, since }`, espace rouvert) : `registered`, même
  nœud, `tokenAccountId` `null`, synchronisation possible ; phrase ajoutée au commentaire du contrat (Q4 détectée).
- **MC33-K-4** : `tokenAccountId` inchangé après `sync.movePoint` (Q5 détectée).
- MC33-K-3 (tri des envois par le titulaire du coffre) : partie 3 (exécuteur), avec MC32-K-3 et MC32-M-7.

**Mutations** : **9 sur 9 détectées**.

```text
[15:47:19Z → 15:47:28Z] P1 empreinte non comparée (tout certificat accepté): détectée — 2 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) bonne empreinte : jeton émis et poste inscrit ; mauvaise : refus sans aucune requête ; sans empreinte : refus actuel »
[15:47:28Z → 15:47:36Z] P2 seconde connexion non vérifiée (agent): détectée — 2 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) bonne empreinte : jeton émis et poste inscrit ; mauvaise : refus sans aucune requête ; sans empreinte : refus actuel »
[15:47:36Z → 15:47:44Z] P3 même adresse sans empreinte : épinglage retiré: détectée — 1 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) bonne empreinte : jeton émis et poste inscrit ; mauvaise : refus sans aucune requête ; sans empreinte : refus actuel »
[15:47:44Z → 15:47:52Z] P4 déménagement sans l’empreinte épinglée: détectée — 1 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) déménagement vers un autre certificat : refus sans la nouvelle empreinte, accepté avec ; jonction épinglée »
[15:47:52Z → 15:47:59Z] P5 jonction sans transport épinglé: détectée — 1 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) déménagement vers un autre certificat : refus sans la nouvelle empreinte, accepté avec ; jonction épinglée »
[15:47:59Z → 15:48:07Z] P6 empreinte non gardée à la jonction: détectée — 1 test(s) en échec, dont « O-3 : épinglage du certificat du point (point HTTPS réel, certificat autosigné) déménagement vers un autre certificat : refus sans la nouvelle empreinte, accepté avec ; jonction épinglée »
[15:48:07Z → 15:48:08Z] Q7 erreur de l’aperçu jamais affichée (MC33-K-1): détectée — 1 test(s) en échec, dont « MC33-K-1 : erreur de l’aperçu des permissions affichée par l’écran C7 deux bannières d’erreur, plus de « Lecture des permissions… », aucun bouton »
[15:48:08Z → 15:48:15Z] Q4 ancien format : repli sur token_account (MC33-K-2): détectée — 1 test(s) en échec, dont « K-14 : contrat seul, sur un point réel MC33-K-2 : nœud inscrit avant le titulaire gardé dans le coffre (ancien format `{ node, since }`) : inscrit, même nœud, titulaire `null` »
[15:48:15Z → 15:48:22Z] Q5 nœud relié sans titulaire au déménagement (MC33-K-4): détectée — 1 test(s) en échec, dont « C7 (d) : point déménagé identité lue sans jeton ; même point à une autre adresse : suivi sans réinscription, file conservée et envoyée »
{"detected": 9, "total": 9}
```

```python
#!/usr/bin/env python3
"""Mutations de l'épinglage et des mineurs MC33 (LIV-20261002-1530-K). Usage : TMPDIR=<dossier privé> python3 mut-pin.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
IDX = 'src/backend/modules/sync/index.ts'
UI = 'src/renderer/features/sync/PointMoveLeave.tsx'
P = 'tests/integration/sync-epinglage.test.ts'
ML = 'tests/integration/sync-move-leave.test.ts'
UW2 = 'tests/unit-web/sync-point-move-leave-erreur.test.ts'
MUTS = [
  ('P1 empreinte non comparée (tout certificat accepté)', SVC, "if (got.length !== want.length || !timingSafeEqual(got, want)) {", "if (false) {", [P]),
  ('P2 seconde connexion non vérifiée (agent)', SVC, "createConnection: () => socket },", "createConnection: () => socket, agent: false, rejectUnauthorized: false } as never,", [P]),
  ('P3 même adresse sans empreinte : épinglage retiré', SVC, "          ? before.certificate_sha256\n          : null", "          ? null\n          : null", [P]),
  ('P4 déménagement sans l’empreinte épinglée', SVC, "const pin = certificateSha256?.toLowerCase() ?? current.certificate_sha256;", "const pin = certificateSha256?.toLowerCase() ?? null;", [P]),
  ('P5 jonction sans transport épinglé', IDX, "const via = plainLocalhostTarget(url) ? plainLocalhostFetch : pin ? pinnedFetch(pin) : (fetch as never);", "const via = plainLocalhostTarget(url) ? plainLocalhostFetch : (fetch as never);", [P]),
  ('P6 empreinte non gardée à la jonction', IDX, "        s.configure(p.url, p.profile, pin);", "        s.configure(p.url, p.profile);", [P]),
  ('Q7 erreur de l’aperçu jamais affichée (MC33-K-1)', UI, "  const rightsState = <RightsState error={rights.error} />;", "  const rightsState = <RightsState error={null} />;", [UW2]),
  ('Q4 ancien format : repli sur token_account (MC33-K-2)', SVC, "      if (typeof nodeSecret.accountId !== 'string' || typeof nodeSecret.tokenSha !== 'string') return null;", "      if (typeof nodeSecret.accountId !== 'string' || typeof nodeSecret.tokenSha !== 'string') return ((JSON.parse(this.stateGet('token_account') ?? 'null') as { id?: string } | null)?.id ?? null);", [I]),
  ('Q5 nœud relié sans titulaire au déménagement (MC33-K-4)', SVC, "      if (bound.state === 'ok') this.secrets.set(key, bindSecret(bound.secret, newOrigin));", "      if (bound.state === 'ok') this.secrets.set(key, bindSecret(key === this.nodeKey ? JSON.stringify({ node: (JSON.parse(bound.secret) as { node: string }).node }) : bound.secret, newOrigin));", [ML]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Fichiers** : `src/backend/modules/sync/{index,service}.ts`, `src/core/contracts/api/sync.ts`,
`tests/integration/sync-epinglage.test.ts` (nouveau), `tests/integration/sync-k14-contrat.test.ts`,
`tests/integration/sync-move-leave.test.ts`, `tests/integration/sync-relance-lk3.test.ts`,
`tests/unit-web/sync-point-move-leave-erreur.test.ts` (nouveau), cette fiche. Migration nouvelle `sync.0009`.

**Vérifications** (sur `f9ddfbe`, arbre propre) : `check-overlaps --chantier K` (15:48:46Z) : sortie 2, **0 bloquant**
(K-19 réglée : `tests/unit-web/sync*` attribué), « vérification incomplète » ; `npm run verify`, environnement redirigé
(15:48:50Z → 15:59:03Z) : **exit 0** ; vitest 236 fichiers réussis, 1 ignoré ; 2542 tests réussis, 34 ignorés ;
Playwright 97 réussis.

**Reste** : partie 3 (code générique K-14, §9.3 point 2) avec MC32-K-3, MC32-M-7, la mention « (C4, C5) » de
`sync/service.ts` et MC33-K-3 : prochaine livraison de K.

### 2026-10-02T16:26Z — LIV-20261002-1700-K reçu (lu à 16:26Z ; MC34 : gestionnaires recordingShares de M intégrés ; règles nouvelles pour le code générique K-14 : source du rejeu, dépôt seulement pour un partage actif ; assemblage c90a02b fusionné)

### 2026-10-02T16:42Z — Compte rendu : source du rejeu et écart visible (MC34-M-3, règle 1 de LIV-20261002-1700-K)

**Fait** (commit `2dc20dd`) :
- `src/backend/sync-server/authority.ts` : rejeu au point de source `'point'` (contrôles de l'origine refaits au point).
- `src/backend/modules/sync/service.ts` : rejeux reçus (rejeu principal, réalignements, `realignAsPoint`) de source
  `'received'` (« le point fait foi » ; le mot « station » de la livraison correspond à `'received'` du contrat,
  `REPLAY_SOURCES`).
- Refus au rejeu reçu signalé : il était déjà consigné `failed`, compté au bilan (`receivedFailed`, « N reçue(s) non
  appliquée(s) ici ») et listé au journal ; il est maintenant aussi annoncé en tête du journal, avertissement « Écart
  avec le point » (`src/renderer/features/sync/ReceivedDivergence.tsx`, nouveau ; appelé par `SyncPage.tsx`), avec
  chaque opération, son compte, son numéro au point et le motif. Rien n'est corrigé ni renvoyé automatiquement.
- Fichiers attribués de cette fiche : ligne `tests/unit-web/sync*.test.ts` ajoutée (attribution de la coordination,
  réponse à K-19, ligne `UC42.changement-point-c7` du registre) ; le contrôle des chevauchements la signalait hors
  attribution.

**Vérifié** :
- `tests/integration/sync-source-rejeu.test.ts` (nouveau, deux postes et un point réels, module témoin qui enveloppe
  `items.create`) : origine `null`, point `'point'`, poste qui reçoit `'received'` ; refus témoin au rejeu reçu :
  consigné, compté, présenté au journal, jamais renvoyé, pas rejoué en silence au cycle suivant.
- `tests/unit-web/sync-divergence-recue.test.ts` (nouveau) : avertissement absent sans refus, présent avec chaque
  opération sinon.
- `tests/unit/contrat-k14-rejeu.test.ts` (garde-fou statique de la coordination) : réussi, sources posées seulement aux
  deux emplacements admis.
- Mutations (`mut-source.py`, worktree jetable de `2dc20dd` sous un TMPDIR privé, 16:31:01Z → 16:31:27Z) : **5/5
  détectées** — S1 rejeu au point sans source ; S2 rejeu reçu sans source ; S3 rejeu reçu de source `point` ; S4 refus
  reçu non consigné ; S5 écart jamais affiché.
- `check-overlaps --chantier K` (16:31:29Z) : un bloquant `HORS_ATTRIBUTION` sur `tests/unit-web/sync-point-move-leave-erreur.test.ts`
  (fiche lue sur la branche poussée, sans la ligne d'attribution) → ligne ajoutée ci-dessus ; à relire après la poussée.
- `npm run verify`, environnement redirigé (16:32:05Z → 16:42:04Z) : **exit 0** ; vitest 241 fichiers réussis, 1 ignoré ;
  2576 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Reste** : règle 2 (dépôt seulement pour une ligne `published` dont le partage est `active`) et le code générique
K-14 (§9.3 point 2), avec MC32-K-3, MC32-M-7, la mention « (C4, C5) » et MC33-K-3 : en cours, par tranches (d'abord le
point : `410`, retrait par compte des références, balayage limité, `PRAGMA user_version` du magasin).

### 2026-10-02T17:00Z — Compte rendu : code générique K-14, tranche A (côté point ; §9.3 point 2)

**Fait** (commit `7748f6b`) :
- `src/backend/sync-server/shared-contents.ts` (nouveau, dossier de K) : lecture générique de `sharedContent` et
  `managedFiles` de tous les modules ; couple (empreinte, projet) **référencé** par une ligne `active` d'un partage ou
  une ligne de fichier géré (sans `projectColumn` : tout projet) ; code du `410` d'après la ligne non active dont le
  changement d'état est le plus récent (choix réversible, à revoir ; état inconnu lu comme une purge) ; noms SQL des
  déclarations contrôlés avant toute requête.
- `authority.ts` : lecture `GET`/`HEAD` — décision de lecture d'abord (non-lecteur : `404`), puis `410`
  `share_stopped` / `share_purged` si aucune ligne active ni fichier géré ne désigne le couple (même un contenu encore au
  magasin n'est plus servi) ; retrait au rejeu **appliqué** d'une méthode `stop` ou `purge` déclarée, par compte des
  références ; balayage limité au démarrage du point (seuls les couples d'un partage non actif que plus rien ne
  désigne ; un contenu non déclaré n'est jamais touché) ; `x-pos-deliveries` sur `HEAD` pour le déposant ou un
  administrateur de l'espace seulement.
- `contents.ts` : `PRAGMA user_version` (= 1) posé ; magasin d'une version plus récente refusé sans rien modifier ;
  remises comptées par projet.
- `server.ts` : `x-pos-error` sur toute erreur des routes de contenus (`HEAD` compris, 401, 403, 405, 413, 429, 500) ;
  `reason` et `x-pos-reason` (`token_refused`, `account_disabled`) sur un jeton refusé, code `forbidden` inchangé.
- `access/service.ts` : `accountManagesWorkspace` ; `sync/service.ts` : `sync.contentDeliveries` dit le motif lu dans
  `x-pos-reason`.
- Route `GET /v1/contents/<sha256>/deliveries` **non codée** : le contrat dit « en-tête sur `HEAD` **ou** route » ; le
  poste lit l'en-tête (choix réversible, à revoir).

**Vérifié** :
- `tests/integration/sync-contenus-point.test.ts` (nouveau ; module de test `partages` qui déclare `sharedContent` et
  `managedFiles`, gestionnaires de test sous les noms du contrat `recordingShares.*`, ceux de M retirés de l'application
  d'essai) : deux partages de la même empreinte, retrait au second arrêt seulement ; `410` (lecteur, avec et sans
  projet) et `404` (non-lecteur) ; purge ensuite → `share_purged` ; nouveau partage du même texte → servi de nouveau ;
  fichier géré de même empreinte : jamais retiré à l'arrêt, retiré au balayage quand le fichier part ; contenu non
  déclaré jamais balayé ; contenu d'un partage arrêté redéposé : jamais servi, balayé ; remises (déposant oui, lecteur
  non, `sync.contentDeliveries`) ; `x-pos-error` ; motifs `token_refused` et `account_disabled` ; version du magasin.
- `tests/integration/sync-k14-contrat.test.ts` : remises du déposant désormais `0` au lieu de `null` (en-tête codé).
- Mutations (`mut-point.py`, worktree jetable de `7748f6b`, 16:48:35Z → 16:50:11Z) : **15/15 détectées** (A1 à A15 :
  ligne active non comptée, fichiers gérés ignorés, code d'état, `410` avant la lecture, contenu retiré servi, pas de
  retrait au rejeu, retrait sans compte des références, pas de balayage, balayage de tout le magasin, remises à tout
  lecteur, magasin plus récent ouvert, version jamais posée, `x-pos-error` absent, deux motifs absents).
- `check-overlaps --chantier K` (16:50:18Z) : **0 bloquant**.
- `npm run verify`, environnement redirigé (16:50:22Z → 17:00:15Z) : **exit 0** ; vitest 242 fichiers réussis, 1
  ignoré ; 2581 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : le test essaie le point avec un module de test, pas encore la déclaration réelle de M (assemblage) ; les
lignes de fichier géré sont écrites directement dans l'espace du point (aucune méthode de contrat pour un fichier géré
avant C5). **Reste** (tranches suivantes) : poste (dépôt des lignes `published` d'un partage `active` seulement —
règle 2 —, réception, `HEAD` par copie, exécuteur de file avec MC33-K-3), `stationEventKinds`, `CONTENTS_DIR`, magasin
C5 et `FilesPort`, cinq chemins de K14-10, annonces, MC32-K-3, MC32-M-7, mention « (C4, C5) ».

### 2026-10-02T17:17Z — Compte rendu : code générique K-14, tranche B (données propres au poste ; §9.1 points 3, 8, 9)

**Fait** (commits `46eafe6`, `16127c7`) :
- `src/backend/modules/sync/station.ts` : à la préparation d'une **copie** (état initial du point : contexte
  `initial-state` ; espace rejoint après `sync.join` : contexte `join`), lignes d'`events` des genres
  `stationEventKinds` de tous les modules retirées ; déclencheur `events_no_delete` levé puis recréé à l'identique
  dans la même transaction ; nombre et plages (suites de lignes retirées qu'aucune ligne gardée n'interrompt) écrits
  sans contenu dans `sync_station_event_ranges` (cumulative : le relevé du point part avec l'espace rejoint) ;
  historique du poste d'origine jamais modifié. `CONTENTS_DIR` refusé dans `stationFileDirs` (`isReservedFilesEntry` :
  sans la casse, alias de Windows) — le retrait n'a pas lieu, état initial non chargé. Magasin des contenus de la
  copie : seuls les fichiers nommés par une empreinte désignée par une ligne `managedFiles` restent ; tout autre
  élément est retiré de la copie (K14L-13). Organisation du magasin choisie par K (contenu à
  `files/.contents/<sha256>`, à plat ; choix réversible, à revoir avec le magasin C5).
- `isStationHistory` (actions propres au poste **et** genres déclarés), employé dans `sync/service.ts` (écritures
  après l'état du point, à l'inscription) et `sync-server/authority.ts` (dernier événement de contenu du point) (K14L-16).
- Effet sur l'assemblage : la déclaration réelle de M (`RECORDINGS_STATION_EVENT_KINDS`) est désormais appliquée à
  l'état initial et à la jonction.

**Vérifié** :
- `tests/integration/sync-historique-poste.test.ts` (nouveau, module de test `temoin`) : deux plages séparées par une
  ligne de contenu ; déclencheur recréé (suppression refusée `IMMUTABLE`) ; origine intacte ; inscription concordante
  avec une ligne de ce genre écrite après l'archive ; jonction : ligne du point retirée de la copie, relevé cumulé
  (`initial-state` puis `join`) ; inscription refusée : lignes de ce genre ni comptées ni prises pour le dernier
  événement du point ; aucune plage sans ligne ; `CONTENTS_DIR` sous quatre graphies refusé, aucun espace créé ;
  magasin de la copie nettoyé, origine intacte.
- Mutations (`mut-station.py`, worktree jetable de `16127c7`, 17:05:42Z → 17:06:48Z) : **10/10 détectées** (B9, non
  détectée au premier passage sur `46eafe6` à 17:05:04Z, a demandé le test de l'inscription refusée).
- `check-overlaps --chantier K` (17:06:54Z) : **0 bloquant**.
- `npm run verify`, environnement redirigé (17:06:58Z → 17:16:46Z) : **exit 0** ; vitest 243 fichiers réussis, 1
  ignoré ; 2586 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : l'appel par `src/backend/modules/backup/audit.ts` (coordination) de `retiredStationEventRanges` n'est pas
de K ; non vérifié ici. **Reste** : tranche C (poste : dépôt `published`+`active` seulement — règle 2 —, réception,
`HEAD` par copie, exécuteur de file avec MC33-K-3 et MC32-K-3), magasin C5 et `FilesPort`, cinq chemins de K14-10,
annonces, MC32-M-7, mention « (C4, C5) ».

### 2026-10-02T17:43Z — Compte rendu : MC32-K-3, MC32-M-7, libellé de l'état

**Fait** (commits `a25a86d` test MC32-M-7, `1806ae1` libellé, `8cbb36b` et `d5f6549` MC32-K-3, `e567b63` e2e) :
- **MC32-K-3** (confirmation sans nouveau nœud) : la réponse de `GET /v1/ops` porte le compte du jeton employé
  (`accountId`, ajout facultatif à `pullResponseSchema`, aucun autre schéma changé) ; le poste lève la suspension
  **seulement** si ce compte est celui de l'inscription du nœud (secret du nœud) et si le jeton employé est encore le
  jeton actuel du coffre ; le titulaire et l'empreinte du jeton sont alors réécrits dans le secret du nœud existant
  (coffre du poste seulement). Autre compte, ancien secret sans titulaire : rien n'est levé. Écran du jeton : « Titulaire
  du jeton non confirmé par le point : la file de ce poste n'est pas exécutée. Synchronisez … ; sinon, réinscription
  nécessaire pour exécuter la file. » (`HolderNotice`).
- **MC32-M-7** : l'historique d'un enregistrement (`recording` / `imported`, consentement) est retiré de la copie de
  l'état initial par la tranche B, avec la déclaration réelle de M ; test ajouté.
- Libellé de l'état : « … entités du noyau, droits de l'équipe et conflits (C3, C4) ; fichiers non synchronisés (C5) »
  (« (C4, C5) » retiré).

**Vérifié** :
- `tests/integration/sync-k14-contrat.test.ts` : Y3 réécrit (règle MC32-K-3) — `sync.test` ne confirme pas ;
  `syncNow` confirme sur le **même nœud** ; jeton d'un autre compte jamais confirmé ; rotation réelle (nouveau jeton du
  même compte, l'ancien révoqué) confirmée sur le même nœud ; libellé. `tests/unit-web/sync-titulaire.test.ts`
  (nouveau). `tests/integration/sync-historique-poste.test.ts` : MC32-M-7 sur l'application réelle.
  `tests/e2e/sync.spec.ts` : libellé aligné (le premier `verify` de 17:23:06Z → 17:33:10Z avait échoué sur ce seul
  test e2e, ancien libellé : exit 1, 2588 tests vitest réussis, Playwright 96 réussis, 1 en échec).
- Mutations (`mut-titulaire.py`, worktree jetable de `d5f6549`, 17:22:19Z → 17:22:57Z) : **7/7 détectées** (H4,
  empreinte non réécrite, non détectée au premier passage sur `8cbb36b` à 17:21:24Z, a demandé le test de rotation
  réelle).
- `check-overlaps --chantier K` (lancé juste avant le premier `verify`, vers 17:23Z ; heure exacte non consignée par la commande) : 0 bloquant ; relancé à 17:43:49Z : **0 bloquant**.
- `npm run verify` sur `e567b63`, environnement redirigé (17:33:36Z → 17:43:28Z) : **exit 0** ; vitest 244 fichiers
  réussis, 1 ignoré ; 2588 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Reste** : MC33-K-3 (tri des envois par le titulaire du coffre) et tranche C (dépôt `published` + `active` — règle 2
—, réception, `HEAD` par copie, exécuteur de file), magasin C5 et `FilesPort`, cinq chemins de K14-10, annonces.

### 2026-10-02T17:44Z — LIV-20261002-1800-K reçu (lu à 17:44Z ; MC35 : travail jusqu'à `8cc77d0` intégré, `sync.0009` figée, deux revues levées sous réserves ; relance MC35-K-E1, écran de l'empreinte et normalisation partagée, mineurs E2, E3, E4, E8, KR-1, KR-6, puis code générique K-14 avec KR-5 ; assemblage af86ecd fusionné). MC35-KR-6 : titres de 17:01Z et 17:44Z (postérieurs à leurs commits de 17:00:33Z et 17:43:56Z) ramenés à 17:00Z et 17:43Z ; règle tenue désormais (heure du titre lue avant l'écriture, jamais après le commit).

### 2026-10-02T18:02Z — Compte rendu : suites MC35 (LIV-20261002-1800-K, points 1 à 3)

**Fait** (commit `bdeed1b`) :
- **MC35-K-E1** (réserve) : `sync.test` rend le message de l'épinglage (« … n'a pas l'empreinte épinglée sur ce
  poste : certificat du point changé, ou point usurpé. Rien n'a été envoyé … »), jamais « Serveur injoignable ».
- **Écran de l'empreinte** (MC35-K-E6) : champ facultatif « Empreinte du certificat du point » dans « Adresse du point »
  (`SyncPage`) et « Point déménagé » (`PointMoveLeave`), composant `CertificateField.tsx` (nouveau) ; message exact sous
  le champ si la saisie est illisible, bouton désactivé ; empreinte épinglée affichée (groupée par deux-points) avec
  « Retirer l'empreinte » ; au déménagement, case « Aucune empreinte à la nouvelle adresse ».
- **Normalisation partagée** (MC35-K-E5) : `normalizeCertificateSha256`, `CERTIFICATE_SHA256_INVALID_MESSAGE`,
  `CERTIFICATE_SHA256_PATTERN` dans `src/core/sync/fingerprint.ts` (exportés par `src/core/sync`, sans dépendance :
  importables par P dans `JoinWizard` depuis `src/core/sync/fingerprint`) ; 64 hexadécimaux, majuscules, deux-points,
  espaces et fins de ligne, sortie d'OpenSSL (`sha256 Fingerprint=…`) admis ; contrat : chaîne bornée (300), le service
  normalise (`pinOf`) et refuse `VALIDATION` avec le message exact, jamais « Paramètres invalides ».
- **MC35-K-E8** (choix réversible, à revoir) : `null` admis dans `sync.configure` et `sync.movePoint` : épinglage
  retiré, adresse, jeton et nœud gardés ; changement d'empreinte = configuration de la même adresse avec la nouvelle
  empreinte (sans oublier l'adresse) ; message propre au cas de l'empreinte héritée vers une adresse sans HTTPS.
- **MC35-K-E3** : commentaire orphelin retiré (`sync/index.ts`) ; limite de `sync.movePoint` récrite au contrat (avec
  une empreinte, identité lue sur la connexion épinglée) et à l'écran.
- **MC35-K-E4** : contrat (`sync.configure`) : « ni autorité, ni nom d'hôte, ni dates de validité contrôlés » ;
  renouvellement du certificat = nouvelle empreinte à saisir sur chaque poste. Même phrase dans l'aide du champ.
- **MC35-K-E2** : tests « dernier octet seulement » et chaîne réelle racine → intermédiaire → feuille (`openssl`) :
  empreintes de l'intermédiaire et de la racine refusées sans aucune requête, celle de la feuille acceptée.
- **MC35-KR-1** : page entière rendue (`tests/unit-web/sync-page-empreinte.test.ts`, API simulée) : « Écart avec le
  point » affiché par `SyncPage`. **MC35-KR-3** (option prudente) : `realignAsPoint` réservé à `items.*`.
  **MC35-KR-6** : voir l'accusé (titres corrigés). MC35-KR-2 : information, sans changement.

**Vérifié** :
- Tests : `sync-epinglage.test.ts` (E1, E2, E5, E8 ; quatre tests sur point HTTPS réel), `tests/unit/sync-empreinte.test.ts`
  (nouveau), `tests/unit-web/sync-page-empreinte.test.ts` (nouveau), `sync-source-rejeu.test.ts` (KR-3).
- Mutations (`mut-mc35.py`, worktree jetable de `bdeed1b`, 17:50:04Z → 17:51:12Z) : **12/12 détectées**, dont R1
  (8 premiers octets) et R3 (empreinte de l'émetteur) du relecteur, E1, E5 (trois), E8 (deux), E6 (deux), KR-1, KR-3.
- `check-overlaps --chantier K` (17:51:18Z) : **0 bloquant**.
- `npm run verify`, environnement redirigé (17:51:22Z → 18:01:46Z) : **exit 0** ; vitest 246 fichiers réussis, 1
  ignoré ; 2603 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : écrans vérifiés par rendu statique (API simulée) ; aucun parcours e2e ne saisit encore l'empreinte (le
point des e2e est en http local). Ligne `UC42.epinglage-point` : utilisable depuis les écrans de K ; l'assistant de P
reste à brancher (sa relance). **Reste** : point 4, code générique K-14 (tranche C : dépôt `published` d'un partage
`active` lu dans la même transaction — MC35-KR-5 —, réception, `HEAD` par copie, exécuteur de file avec MC33-K-3),
magasin C5 et `FilesPort`, cinq chemins de K14-10, annonces.

### 2026-10-03T17:41Z — Compte rendu : code générique K-14, tranche C (côté poste ; LIV-20261002-1800-K point 4, MC35-KR-5, MC33-K-3)

**Fait** (commits `d02f4ff`, `5fcd35c`, `278a9c3`) :
- `src/backend/modules/sync/contents.ts` (nouveau) : **dépôt** des lignes `published` dont le partage est `active`
  (jointure lue en une requête : la condition et la ligne dans le même état de la base, MC35-KR-5 ; un partage arrêté
  ou purgé n'est jamais redéposé, même si sa ligne `published` reste) ; présence contrôlée par `HEAD`, `PUT` si absent
  (chemin (4) de K14-10 : l'origine redépose d'elle-même) ; état du dépôt dans `sync_content_deposits`. **Réception**
  pour le titulaire confirmé = compte choisi : copie `pending`, contenu reçu vérifié (empreinte et taille ; altéré :
  jamais gardé) ; lecture du projet décidée par le dispatcher (aperçu des permissions, `projects.list`, puis
  `projects.get` : aucun refus tracé). **État des copies** : ligne répliquée d'abord (arrêt, accord retiré : gardée et
  signalée ; purge, retrait : supprimée) ; `HEAD` par copie ; `404` pour un lecteur : « contenu absent du point »,
  copie gardée ; `404` pour un non-lecteur : retirée ; `pending` annoncée après 24 h (choix réversible, à revoir) ;
  jeton refusé : copies masquées, contrôles du cycle arrêtés ; `410` : rien (la ligne décidera). **Sortie** : copies
  reçues retirées (chemin (3)), dit avant la confirmation (écran C7 (e)) et dans le message.
- `sync/service.ts` : dépôt **avant** l'envoi ; une publication dont le contenu n'est pas au point attend, avec les
  opérations suivantes (ordre gardé) ; **MC33-K-3** : envois triés par le titulaire du coffre (compte de l'inscription,
  empreinte du jeton actuel), jamais `token_account` ; nouveau jeton non confirmé : le point est interrogé d'abord
  (confirmation MC32-K-3) ; **exécuteur de file** : appel de premier niveau (`session.outsideOperation`), seulement si
  compte attendu = compte choisi = titulaire confirmé, méthode dans `outboxMethods` ; dernier essai et dernier refus
  dans `sync_outbox_attempts`. Migration nouvelle **`sync.0010_shared_contents`** (trois tables propres au poste).
- Réception **non branchée dans le cycle** (K-20, choix réversible) : `SyncService.receiveContents`.

**Vérifié** :
- `tests/integration/sync-contenus-point.test.ts` : 14 tests (5 du point, 9 du poste : dépôt et règle 2 ; publication
  et suites gardées puis envoyées ; MC33-K-3 ; lecteur / non-lecteur sans refus tracé ; arrêt ; purge ; contenu absent
  du point puis redéposé ; attente annoncée ; jeton révoqué → masquée ; contenu altéré ; sortie ; file : exécuté,
  autre compte, méthode non admise, titulaire non confirmé). Module de test : ligne `published` écrite comme M.
- Essai : réception branchée → seul `recordings-shares.test.ts` (M) échoue (K-20) ; sans branchement, vert.
- Mutations (`mut-poste.py`, worktree jetable de `5fcd35c`, 18:14:28Z → 18:17:07Z) : 15/16 ; C6 (contenu reçu non
  vérifié) non détectée → test du contenu altéré (`278a9c3`) ; rejouée sur `278a9c3` (18:17:37Z → 18:17:47Z) :
  détectée. **16/16**.
- `check-overlaps --chantier K` (18:17:53Z) : **0 bloquant**.
- `npm run verify` sur `278a9c3`, environnement redirigé (18:17:56Z → 18:28:12Z) : **exit 0** ; vitest 246 fichiers
  réussis, 1 ignoré ; 2612 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : dépôt refusé pour droit d'écriture perdu non essayé (seul un compte qui écrit publie) ; écran de
présentation des dépôts refusés et des éléments de file gardés : à faire (données tenues, `depositProblems`) ; magasin C5
et `FilesPort` : à faire.

### 2026-10-03T17:41Z — LIV-20261003-1739-K reçu (lu à 17:41Z ; MC36 : travail jusqu'à `441a0d4` intégré dans `0cc98c4`, trois revues ; relance KS-1 en premier, KP-1/2/6/7/8, lecture d'un refus pour M, captures, mineurs, puis tranche C — déjà poussée ci-dessus, verify de la veille)

### 2026-10-03T18:07Z — Compte rendu : suites MC36 (LIV-20261003-1739-K, points 1 à 5 ; point 6 déjà poussé)

**Fait** (commits `0afe4e4`, `f420c93`, `cf61309`, `4e7e8ca`, `3c5c655`, `85c37ec`) :
- **MC36-KS-1** (réserve) : le compte du jeton sort du corps de `GET /v1/ops` ; le point le rend dans l'en-tête
  `x-pos-account` (`POS_ACCOUNT_HEADER`) ; le poste le lit pour confirmer le titulaire (MC32-K-3). Corps identique à
  0.8.0.
- **MC36-KP-2, KP-3** : magasin plus récent → `PosError` au message exact (version lue par une connexion en lecture
  seule avant toute ouverture en écriture : fichier inchangé) ; erreur du balayage consignée, le point démarre.
  **KP-6** : `projectId` exigé en `GET`/`HEAD` d'un contenu partagé (désigné par une ligne de partage ; un contenu non
  déclaré garde l'ancienne lecture). **KP-7** : après un `PUT`, couple retiré aussitôt si une ligne non active le
  désigne et que plus rien ne le référence. **KP-5** : route `/deliveries` dite non codée. **KP-8** (limite) : le
  « déposant » est le compte du **premier** dépôt du couple ; un auteur non administrateur dont le même contenu a
  d'abord été déposé par un autre écrivain ne voit pas le nombre de remises. KP-9 : gardé.
- **MC36-M-2** (pour M) : `sync.operationState { id } → { id, state, refusal }` (contrat `api/sync.ts`, catalogue :
  toujours permise, motif écrit ; plafond des méthodes toujours permises relevé à 37 dans `tests/unit/access.test.ts`) :
  état d'une opération locale et dernier refus du point ; `unknown` pour une opération reçue.
- **MC36-C-7** : `shot(…, { hideNotifications: true })` sur les quatre captures de `sync-move-leave.spec.ts`.
- Mineurs : **KS-2** (SQL des déclencheurs comparé ; erreur injectée entre la levée et la recréation : tout annulé,
  `events_no_delete` présent, relevé vide) ; **KS-3** (jeton du coffre changé : suspension gardée) ; **KS-4**
  (`SyncNode.legacyNode`, message « réinscription nécessaire » pour un nœud à l'ancien format) ; **KE-1** (`movePoint`
  avec `null` sur le même point en http local : empreinte retirée, même nœud ; paramètres de « Retirer l'empreinte » et
  du déménagement extraits en fonctions employées par les boutons, testées) ; **KE-4** (borne du schéma portée à 4000,
  message exact au-delà de 300 ; `join` avec `null` : message exact) ; **KE-7** (commentaires) ; **KP-10** (une
  assertion par motif) ; **MC36-P-6** (« d'écriture », « d'administration ») ; titres : 16:43Z → 16:42Z (KE-2),
  tranche C → heure réelle de rédaction (2026-10-03T17:41Z).

**Vérifié** :
- Tests nouveaux ou étendus : `sync-compat-080.test.ts` (schéma strict de `af86ecd` figé, réponse réelle du point
  acceptée, en-tête présent), `sync-point-magasin.test.ts` (processus réel du point : sortie 2, message exact, fichier
  inchangé ; balayage en erreur : point démarré), `sync-contenus-point.test.ts` (KP-1 : couple arrêté + actif, deux
  projets, état inconnu, nom SQL piégé, administrateur non déposant ; KP-6, KP-7, KP-10), `sync-source-rejeu.test.ts`
  (M-2), `sync-epinglage.test.ts` (KE-1, KE-4), `sync-historique-poste.test.ts` (KS-2), `sync-k14-contrat.test.ts`
  (KS-3, KS-4), `tests/unit-web/sync-page-empreinte.test.ts` et `sync-titulaire.test.ts` (KE-1, KS-4),
  `tests/unit/access.test.ts` (P-6).
- Mutations (`mut-mc36.py`, worktree jetable de `3c5c655`, 17:53:13Z → 17:55:43Z) : 19/21 ; M2 (refus sans message)
  et KS3 (jeton actuel non comparé) survivantes → assertions resserrées (`85c37ec`) ; rejouées sur `85c37ec`
  (17:56:11Z → 17:56:25Z) : détectées. **21/21**, dont les cinq survivantes du relecteur (KP-M2 à KP-M6), M2b et M3
  (KS-2), M8 (KS-3), M6 et M7 (KE-1).
- `check-overlaps --chantier K` (17:56:31Z) : **0 bloquant**.
- `npm run verify` sur `85c37ec`, environnement redirigé (17:56:49Z → 18:07:17Z) : **exit 0** ; vitest 250 fichiers
  réussis, 1 ignoré ; 2643 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : boutons « Retirer l'empreinte » et case du déménagement vérifiés par leurs fonctions de paramètres (aucune
bibliothèque de DOM dans le dépôt : en ajouter une demande une revue de licence) ; migration nouvelle `sync.0010`
(tranche C) à figer à l'intégration ; réception non branchée dans le cycle (K-20). **Reste** : magasin C5 et
`FilesPort`, écran des dépôts refusés et des éléments de file gardés, annonces du point.

### 2026-10-03T18:18Z — LIV-20261003-1825-K reçu (lu à 18:17Z ; MC37 : tranche C non intégrée, bloquants KD-1 et KF-1 ; K-20 répondue, option (a) ; assemblage a6ecf1d fusionné ; suites MC36 déjà poussées en `1f1d7a7`)

### 2026-10-03T18:47Z — Compte rendu : suites MC37 (LIV-20261003-1825-K)

**Fait** (commits `da26eb0`, `acc33f9`, `9b01664`) :
- **MC37-KD-1** (bloquant) : un `HEAD` en `410` ne mène à un dépôt que pour un partage dont la publication n'est **pas
  encore acceptée** par le point (opération de publication non `applied` dont `created_ids` contient le partage) ;
  sinon aucun `PUT`, aucun état écrit (le retrait vient d'ailleurs). Publications acceptées pendant le cycle : présence
  contrôlée aussitôt et dépôt refait (le point retire un dépôt fait avant l'acceptation d'un texte déjà retiré,
  MC36-KP-7).
- **MC37-KF-1** (bloquant pour la coordination) : nœud à l'ancien format : le point est interrogé, le titulaire écrit
  avec le nœud (`{ accountId, tokenSha }`) si le compte rendu est celui de l'inscription (`token_account`) ; test
  MC33-K-2 : `sent: 2`, titulaire confirmé, plus d'ancien format. Message de l'écran adapté.
- **MC37-KD-3 = KF-3** : seules les lignes `published` du titulaire du coffre (`sendingHolder()`) sont déposées ; rien
  si inconnu.
- **MC37-KD-2 = KF-2** : refus définitif du dépôt (`403 no_*`, `413`, `400` codé, contenu local absent ou altéré) :
  présenté (journal : `contents.deposits`, bandeau « Contenus partagés et file »), la publication part et le point
  décide ; `404 unknown_project` (projet créé hors ligne) : dépôt refait après l'envoi des opérations qui précèdent
  (deuxième passe du même cycle) ; `429`, `5xx`, transport : nouvel essai, la publication attend (KD-9).
- **MC37-KD-4, KD-5, KD-8** : état d'après la ligne répliquée pour **toutes** les copies reçues, même sans titulaire
  confirmé ; réception et contrôles au point seulement si compte choisi = titulaire ; copie sans contenu d'un partage
  devenu non actif retirée.
- **K-20 (a)** : réception **branchée dans le cycle** (`CONTENT_RECEPTION_IN_CYCLE = true`), test « lecteur » adapté.
- Exécuteur : comptes relus avant chaque appel, espace vérifié (KF-6) ; élément exécuté encore présent jamais refait,
  présenté (KF-7 ; le module de test retire l'élément dans la transaction de l'appel) ; dernier refus gardé à part,
  suivi retiré avec l'élément (KF-8). Contrôle de présence d'un partage accepté : au plus une fois par heure (KF-10).
- `sync.0010` (pas encore figée) : `CHECK` sur les valeurs closes (tables propres au poste : la règle « aucun CHECK »
  vise les tables répliquées), colonnes `refused_at`, `refusal` ; lignes sans objet retirées ; jointure complétée
  (KD-11) ; empreinte contrôlée avant toute requête (KD-12) ; double compte du message retiré (KD-10, KF-5) ; commentaire
  de `unconfirmHolder` corrigé (KF-5).

**Vérité (MC37-KD-7, KF-9)** : (1) l'essai cité à l'appui de K-20 était inexact (voir K-20) ; (2) le compte rendu de
la tranche C, d'abord titré à la veille, l'est à l'heure réelle d'écriture depuis `1f1d7a7` ; (3) la limite « seul un
compte qui écrit publie » était fausse hors ligne (publication hors ligne puis droit retiré : essai E3 du relecteur,
désormais un test) ; (4) script des mutations livré ci-dessous.

**Vérifié** :
- `tests/integration/sync-contenus-point.test.ts` : 31 tests (E1, E1b avec l'ordre « dépôt avant l'envoi », E2, ligne
  d'un autre compte, E3 droit d'écriture perdu, 5xx puis reprise, une seule requête après un `HEAD` refusé, E4, E10,
  copie jamais reçue d'un partage arrêté, masquage sans requête, file : comptes, titulaire inconnu, rotation, refus
  gardé, exécuté jamais refait, dernier refus gardé, suivi retiré). `sync-k14-contrat.test.ts` (KF-1),
  `tests/unit-web/sync-titulaire.test.ts`.
- Mutations (`mut-mc37.py`, worktree jetable de `acc33f9`, 18:29:41Z → 18:34:13Z) : 16/21 ; D2, D3, D4, KD-M2, KF-8
  non détectées → tests resserrés (`9b01664`) ; rejouées sur `9b01664` (18:35:05Z → 18:36:16Z) : 4/5, **D3
  équivalente** (sans titulaire, la requête ne lit aucune ligne). Bilan **20/21 détectées, 1 équivalente**, dont les
  mutations survivantes des relecteurs (KD-M2, KD-M4, KD-M5, KF M1, M2, M4, M5, M7 sous la forme D5, M8).
- `check-overlaps --chantier K` (18:36:24Z) : **0 bloquant**.
- `npm run verify` sur `9b01664`, environnement redirigé (18:36:28Z → 18:46:18Z) : **exit 0** ; vitest 250 fichiers
  réussis, 1 ignoré ; 2656 tests réussis, 34 ignorés ; Playwright 97 réussis.

**Limites** : la file des modules n'est remplie que par le module de test (dans le produit, `enqueueShareCall` de M n'a
pas d'appelant, information de MC37-KF-7 pour M) ; écrans vérifiés par rendu statique. **Reste** : magasin C5 et
`FilesPort`, annonces du point, gel de `sync.0010` à l'intégration.

Script des mutations (MC37-KF-9) — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC37 (dépôt, file, état des copies, réception dans le cycle). Usage : TMPDIR=<dossier privé> python3 mut-pin.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée » que si au moins un test **échoue** (rapport JSON de vitest) ; une erreur de
chargement ou d'environnement sans test en échec est dite « erreur », jamais « détectée »."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
ACC = 'src/backend/modules/access/service.ts'
SYN = 'src/backend/modules/sync/service.ts'
EXP = 'tests/integration/access-portfolio-export.test.ts'
PAS = 'tests/unit/sync-passage.test.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
SVC = 'src/backend/modules/sync/service.ts'
ACS = 'src/backend/modules/access/service.ts'
U = 'tests/unit/access-recording-shares.test.ts'
I = 'tests/integration/sync-k14-contrat.test.ts'
IDX = 'src/backend/modules/sync/index.ts'
UI = 'src/renderer/features/sync/PointMoveLeave.tsx'
P = 'tests/integration/sync-epinglage.test.ts'
ML = 'tests/integration/sync-move-leave.test.ts'
UW2 = 'tests/unit-web/sync-point-move-leave-erreur.test.ts'
MUTS = [
  ('D1 410 → dépôt (KD-1)', 'src/backend/modules/sync/contents.ts', '          if (head.status === CONTENT_GONE_STATUS && !pending) continue;', '', ['tests/integration/sync-contenus-point.test.ts']),
  ('D2 410 jamais déposé (E1b)', 'src/backend/modules/sync/contents.ts', '          if (head.status === CONTENT_GONE_STATUS && !pending) continue;', '          if (head.status === CONTENT_GONE_STATUS) continue;', ['tests/integration/sync-contenus-point.test.ts']),
  ('D3 dépôt sans titulaire (KD-3)', 'src/backend/modules/sync/contents.ts', '    if (!opts.holder) return;', '', ['tests/integration/sync-contenus-point.test.ts']),
  ('D4 lignes de tout compte (KD-3)', 'src/backend/modules/sync/contents.ts', "          WHERE c.direction = 'published' AND c.account_id = ? AND s.state = 'active' ORDER BY c.share_id`,", "          WHERE c.direction = 'published' AND (c.account_id = ? OR 1) AND s.state = 'active' ORDER BY c.share_id`,", ['tests/integration/sync-contenus-point.test.ts']),
  ('D5 refus définitif qui retient (KD-2)', 'src/backend/modules/sync/contents.ts', "            this.noteDeposit(r.share_id, 'refused', messageOf(put) ?? `Dépôt refusé par le point (HTTP ${put.status}).`);\n            cycle.depositRefused.add(r.share_id);", "            this.noteDeposit(r.share_id, 'refused', messageOf(put) ?? `Dépôt refusé par le point (HTTP ${put.status}).`);\n            cycle.depositRefused.add(r.share_id);\n            hold();", ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-M2 HEAD refusé du dépôt ignoré', 'src/backend/modules/sync/contents.ts', '          if (refused(head.status)) {\n            cycle.tokenRefused = true;\n            hold();\n            continue;\n          }', '', ['tests/integration/sync-contenus-point.test.ts']),
  ('D6 projet inconnu non refait', 'src/backend/modules/sync/contents.ts', '            cycle.retryAfterPush = true;', '', ['tests/integration/sync-contenus-point.test.ts']),
  ('D7 contrôle immédiat des acceptées retiré', 'src/backend/modules/sync/service.ts', '      if (flows && accepted.size) await flows.deposit(cycle, { holder: sender, unsent: accepted, only: accepted });', '', ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-M4 réception pour un autre compte', 'src/backend/modules/sync/contents.ts', '      if (!holder || holder !== chosen) continue;', '      if (!holder) continue;', ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-5 état des copies du seul titulaire', 'src/backend/modules/sync/contents.ts', "          WHERE c.direction = 'received'`,", "          WHERE c.direction = 'received' AND c.account_id = '-'`,", ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-8 copie sans contenu gardée', 'src/backend/modules/sync/contents.ts', "        if (effect.copies === 'deleted' || !c.held) {", "        if (effect.copies === 'deleted') {", ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-M5 HEAD poursuivis après un refus', 'src/backend/modules/sync/contents.ts', "        if (cycle.tokenRefused) {\n          if (c.state === 'held') this.setCopy(d, c.share_id, holder, { state: 'masked', notice: NOTICES.masked });\n          continue;\n        }\n        // Empreinte", '        // Empreinte', ['tests/integration/sync-contenus-point.test.ts']),
  ('KD-10 double compte', 'src/backend/modules/sync/service.ts', '    if (pendingOther - waiting - awaitingContent > 0)', '    if (pendingOther - waiting > 0)', ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-M1/M2 comptes non vérifiés', 'src/backend/modules/sync/service.ts', '        else if (r.account_id !== holder || r.account_id !== chosen) error =', '        else if (false) error =', ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-M4 tout envoyer si titulaire inconnu', 'src/backend/modules/sync/service.ts', '      const mine = rows.filter((r) => sender !== null && r.account_id === sender);', '      const mine = rows.filter((r) => sender === null || r.account_id === sender);', ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-M5 point non interrogé avant l’envoi', 'src/backend/modules/sync/service.ts', "    if (!sender && (this.stateGet('token_holder_unconfirmed') !== null || node.legacyNode)) {", '    if (false) {', ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-1 ancien nœud non confirmé', 'src/backend/modules/sync/service.ts', '    if (v.accountId === undefined) {\n      const registered', '    if (v.accountId === undefined) {\n      return;\n      const registered', ['tests/integration/sync-k14-contrat.test.ts']),
  ('KF-M8 refus noté fait', 'src/backend/modules/sync/service.ts', "            error = PosError.is(e) ? e.message : 'Erreur à l’exécution : élément gardé.';\n            refusal = error;", "            error = PosError.is(e) ? e.message : 'Erreur à l’exécution : élément gardé.';\n            refusal = error;\n            outcome = 'done';", ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-7 élément exécuté refait', 'src/backend/modules/sync/service.ts', "        if (prior?.outcome === 'done') {", '        if (false) {', ['tests/integration/sync-contenus-point.test.ts']),
  ('KF-8 dernier refus écrasé', 'src/backend/modules/sync/service.ts', '               refused_at = COALESCE(excluded.refused_at, sync_outbox_attempts.refused_at), refusal = COALESCE(excluded.refusal, sync_outbox_attempts.refusal)`,', '               refused_at = excluded.refused_at, refusal = excluded.refusal`,', ['tests/integration/sync-contenus-point.test.ts']),
  ('K20 réception hors du cycle', 'src/backend/modules/sync/contents.ts', 'export const CONTENT_RECEPTION_IN_CYCLE = true;', 'export const CONTENT_RECEPTION_IN_CYCLE = false;', ['tests/integration/sync-contenus-point.test.ts']),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'}); print(f'{name}: motif introuvable', flush=True); continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report): os.remove(report)
        try:
            subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
        finally:
            open(p, 'w').write(src)
        failed = []
        try:
            data = json.load(open(report))
            failed = [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed']
        except Exception:
            data = None
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if data is None or data.get('numFailedTestSuites') else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-03T19:35Z — LIV-20261003-1935-K reçu (lu à 19:35Z ; MC38 : travail jusqu'à `506f914` intégré dans `aacc224`, `sync.0010` figée, deux revues levées sous réserves ; relance K36-1, K37-1, K37-5, `sync.operationState` par identifiant créé, P-4, mineurs, puis C5 ; assemblage fusionné)

### 2026-10-03T20:05Z — Compte rendu MC38 (LIV-20261003-1935-K) : K36-1, K37-1, K37-5, `sync.operationState` par identifiant créé, P-4, mineurs ; mutations 16/16

**UC** : UC-42 (point, partage des transcriptions, épinglage). **Branche** : `claude/chantier-k-collaboration`.
Assemblage `5db53ba` fusionné (`d947bc1`, livraisons seulement).

**Fait** (décisions de la livraison appliquées ; choix réversibles R-42 signalés) :
- **MC38-K36-1** : au point, `GET`/`HEAD` d'un contenu : projets candidats, puis décision de lecture (aucun projet
  lisible → `404 unknown_content`), **puis** seulement `400 project_required` ; un non-lecteur reçoit la même réponse
  que pour une empreinte inconnue. Test « Zoé sans projet ».
- **MC38-K37-1** (choix R-42 de la coordination) : quand le point refuse une publication (`publishKeys` : `projectId` et
  chaque empreinte de premier niveau des paramètres d'une méthode `publish` déclarée), il retire le contenu déposé
  avant l'envoi si **aucune ligne `active` ni aucun fichier géré** ne le référence (compte des références, §9.1
  point 3). Correction après les mutations : la première version gardait aussi le contenu désigné par une ligne
  **arrêtée** du même couple (garde `designatedByShare`, retirée) ; un texte redéposé (E1b) puis refusé serait resté au
  magasin jusqu'au balayage suivant. Tests : X5b (aucun `GET` 200, jamais redéposé), ligne arrêtée du même couple
  (retiré, `410`), ligne active (gardé, servi).
- **MC38-K37-5** : jeton refusé par le point (`FORBIDDEN` hors empreinte différente) dans le cycle réel `sync.syncNow` :
  copies reçues `held` masquées sur ce poste (décision locale, sans réseau), message complété (« N copie(s) de
  contenus partagés masquée(s) jusqu’à un jeton valable. ») ; lisibles de nouveau à la synchronisation suivante sous
  un jeton valable. Test sur le chemin réel du cycle.
- **MC38-M-2** : `sync.operationState { createdId }` (contrat : union stricte `{ id } | { createdId }`) : dernière
  opération locale dont `created_ids` contient l'identifiant (`json_each`), sinon `unknown`. Test.
- **MC38-P-4** : certificat non reconnu (`DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`,
  `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`, `CERT_HAS_EXPIRED`,
  `ERR_TLS_CERT_ALTNAME_INVALID`) : « Certificat du point non reconnu (code) : … saisissez-la dans « Empreinte du
  certificat du point » », dans les envois, l'émission de jeton, la jonction et l'essai de connexion ; jamais
  « injoignable ». Tests : jonction sans empreinte vers un point autosigné (aucune requête), émission de jeton, essai
  de connexion.
- Mineurs :
  - **K37-2** : contrôle immédiat après l'envoi pour une publication **appliquée par cet envoi** seulement, jamais
    pour un doublon (test « accusé perdu » : un seul `HEAD`).
  - **K37-3** : publication refusée par le point : plus aucun dépôt (ensemble `publications('refused')`) ; message
    « N dépôt(s) de contenu partagé refusé(s) : motif au journal », compté une fois ; commentaire du test E3 corrigé.
  - **K37-4** : limite écrite au commentaire de `notDeposited`.
  - **K37-6** : commentaire de `confirmHolder` à jour (nœud ancien confirmé par `token_account`) ; nœud ancien sans
    `token_account` : **un seul sondage du point par ouverture** (champ `legacyProbed`), test.
  - **K37-7** : test de rendu de `ContentProblems` (dépôt refusé ou à refaire, élément gardé ou exécuté, dernier refus
    dit une fois). Libellé : identifiant du partage seulement (titre réservé aux lecteurs, R-46 D ; libellé de M plus
    tard).
  - **K36-2** : e2e (`tests/e2e/sync.spec.ts`) : adresse https et empreinte saisies à l'écran, « Retirer
    l’empreinte » : empreinte retirée, adresse et profil gardés (vérifiés après relance). Tue la mutation M7
    (`sync.forget` au lieu de `sync.configure`).
  - **K36-3** : commentaires de `SyncNode.legacyNode`, de `HolderNotice` et du catalogue (commentaire C4 remis avant
    `sync.conflicts` ; description de `sync.operationState` complétée).
  - **K36-4** (proposition reprise) : magasin du point verrouillé ou illisible à l'ouverture (lecture de la version ou
    ouverture en écriture) : `PosError` au message exact (« Magasin des contenus du point verrouillé ou illisible
    (chemin : cause) : point arrêté, rien n’est modifié. Arrêtez tout autre processus… ; s’il reste illisible,
    restaurez le dossier du point d’une sauvegarde. »), jamais « Espace du point illisible ». Tests : fichier illisible
    (inchangé), verrou exclusif, verrou d'écriture.
  - **K36-8** : essai KP-3 en mode WAL : magasin plus récent en WAL refusé, fichier et mode du journal inchangés.
  - **K36-5** (information, limite écrite ici) : le poste fait confiance à `x-pos-account` comme au reste de la réponse
    du point ; un point usurpé ou une adresse `http` interceptée peut lever la suspension du titulaire (MC32-K-3) et
    faire refuser une opération légitime (le point ne l'applique jamais sous un autre compte). Avec HTTPS validé ou une
    empreinte épinglée, la réponse ne peut pas être forgée ; même modèle de confiance que toute la synchronisation.

**Vérité du compte rendu MC37** :
- « **D3 équivalente** » était inexact : sans la garde `if (!opts.holder) return;`, la requête ne lit aucune ligne,
  mais le nettoyage (KD-11) retire alors **tout** le suivi des dépôts (refus présentés compris) quand le titulaire n'est
  pas confirmé. Mutation non équivalente : test ajouté (« titulaire non confirmé : suivi des dépôts gardé »), D3
  détectée. Bilan MC37 corrigé : 20/21 détectées, 1 **non détectée** (D3), aujourd'hui couverte.
- Script MC37 : sa docstring nommait `mut-pin.py` et il portait des constantes inutilisées (`ACC`, `SYN`, `EXP`,
  `PAS`, `CAT`, `PRO`, `ACS`, `U`, `IDX`, `UI`, `P`, `ML`, `UW2`, `I`) reprises d'un script antérieur, sans effet sur les
  verdicts ; le script MC38 ci-dessous porte son nom et ses seules constantes.

**Vérifié** :
- Mutations (`mut-mc38.py`, worktree jetable de `55c6f18`, TMPDIR privé, 19:47:25Z → 19:50:28Z) : **12/16** ; non
  détectées : garde `designatedByShare` (comportement corrigé, voir K37-1), K37-2 (doublon), P-4 dans l'essai de
  connexion, K36-4 à l'ouverture en écriture → tests ajoutés et garde retirée (`976d20e`) ; rejouées sur `976d20e`
  (19:51:33Z → 19:54:56Z) : **16/16 détectées** (mutation de la garde remplacée par « contenu retiré malgré une ligne
  active »). E2e compris (K36-2, dossier temporaire par défaut du système pour Electron).
- `check-overlaps --chantier K` (19:55:01Z) : **0 bloquant** ; 3 points « à examiner » (UC-36, UC-37, UC-42 partagés,
  déjà connus) ; « vérification incomplète » : branches A à F, H, CTRL sans base commune avec l'assemblage.
- `npm run verify` sur `976d20e`, environnement redirigé (19:55:20Z → 20:05:27Z) : **exit 0** ; vitest 250 fichiers
  réussis, 1 ignoré ; 2671 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Limites** : écrans vérifiés par rendu statique et e2e d'un poste ; la file des modules reste remplie par le module de
test (M). **Reste** : magasin C5 et `FilesPort` (suite de cette livraison), annonces du point.

**Fichiers** : `src/backend/sync-server/{authority,shared-contents,contents}.ts`,
`src/backend/modules/sync/{service,contents,index}.ts`, `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`,
`src/renderer/features/sync/ReceivedDivergence.tsx`, `tests/integration/sync-{contenus-point,source-rejeu,epinglage,k14-contrat,point-magasin}.test.ts`,
`tests/unit-web/sync-titulaire.test.ts`, `tests/e2e/sync.spec.ts`, cette fiche.

Script des mutations MC38 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC38 (point, dépôt, jeton refusé, état par identifiant créé, certificat, nœud ancien, magasin,
écran). Usage : TMPDIR=<dossier privé> python3 mut-mc38.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
AUT = 'src/backend/sync-server/authority.ts'
STO = 'src/backend/sync-server/contents.ts'
SVC = 'src/backend/modules/sync/service.ts'
CON = 'src/backend/modules/sync/contents.ts'
IDX = 'src/backend/modules/sync/index.ts'
DIV = 'src/renderer/features/sync/ReceivedDivergence.tsx'
PAGE = 'src/renderer/features/sync/SyncPage.tsx'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
T_SR = 'tests/integration/sync-source-rejeu.test.ts'
T_EP = 'tests/integration/sync-epinglage.test.ts'
T_K14 = 'tests/integration/sync-k14-contrat.test.ts'
T_MAG = 'tests/integration/sync-point-magasin.test.ts'
T_TIT = 'tests/unit-web/sync-titulaire.test.ts'
E2E = 'tests/e2e/sync.spec.ts'
MUTS = [
  ('K36-1 project_required avant la décision de lecture', AUT,
   "      const readable = candidates.filter((p) => access.accountReadsProject(account.accountId, p));",
   "      if (!projectId && shared.length) return reply(400, 'project_required', 'Projet exigé.');\n      const readable = candidates.filter((p) => access.accountReadsProject(account.accountId, p));", [T_CP]),
  ('K37-1 contenu d’une publication refusée gardé', AUT,
   "            if (!contentReferenced(this.db, this.app.modules, key)) this.contents.remove(key.sha256, key.projectId);",
   '', [T_CP]),
  ('K37-1 contenu retiré malgré une ligne active', AUT,
   "            if (!contentReferenced(this.db, this.app.modules, key)) this.contents.remove(key.sha256, key.projectId);",
   "            this.contents.remove(key.sha256, key.projectId);", [T_CP]),
  ('K37-2 acceptées : tout statut', SVC,
   "              if (r.status === 'applied' && publishMethods.has(op.method))",
   "              if (publishMethods.has(op.method))", [T_CP]),
  ('K37-3 publication refusée redéposée', CON,
   "        if (opts.refused?.has(r.share_id)) continue;", '', [T_CP]),
  ('K37-5 copies non masquées sur jeton refusé', SVC,
   "        const masked = this.contentFlows(token)?.maskHeld() ?? 0;", "        const masked = 0;", [T_CP]),
  ('M-2 état par identifiant créé ignoré', IDX,
   "('createdId' in p ? svc().operationStateByCreated(p.createdId) : svc().operationState(p.id))",
   "('createdId' in p ? svc().operationState(p.createdId) : svc().operationState(p.id))", [T_SR]),
  ('P-4 message « certificat non reconnu » retiré (synchronisation)', SVC,
   "  if (e.code && UNTRUSTED_CERT_CODES.has(e.code)) return untrustedCertificateMessage(e.code);", '', [T_EP]),
  ('P-4 message « certificat non reconnu » retiré (essai)', SVC,
   "      if (e instanceof TransportError && e.code && UNTRUSTED_CERT_CODES.has(e.code)) return { ok: false, message: untrustedCertificateMessage(e.code), protocol: null, clockOffsetMs: null };",
   '', [T_EP]),
  ('K37-6 nœud ancien sondé à chaque cycle', SVC,
   "    const legacyProbe = node.legacyNode && (this.stateGet('token_account') !== null || !this.legacyProbed);",
   "    const legacyProbe = node.legacyNode;", [T_K14]),
  ('K37-7 dernier refus répété', DIV,
   "{o.refusal && o.refusal !== o.error ?", "{o.refusal ?", [T_TIT]),
  ('K36-4 magasin illisible : erreur brute', STO,
   "      db?.close();\n      throw unreadableStore(file, e);", "      db?.close();\n      throw e;", [T_MAG]),
  ('K36-4 magasin illisible en lecture : erreur brute', STO,
   "      } catch (e) {\n        throw unreadableStore(file, e);", "      } catch (e) {\n        throw e;", [T_MAG]),
  ('K36-8 version lue après une ouverture en écriture (KP-3)', STO,
   "        const ro = new SqliteDb(file, { readOnly: true });", "        const ro = new SqliteDb(file);", [T_MAG]),
  ('D3 dépôt sans titulaire', CON, '    if (!opts.holder) return;', '', [T_CP]),
  ('K36-2 « Retirer l’empreinte » oublie l’adresse (M7)', PAGE,
   "onClick={() => run(() => call('sync.configure', removePinParams(s.point!)))}",
   "onClick={() => run(() => call('sync.forget'))}", ['e2e', E2E]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-03T21:22Z — LIV-20261003-2120-K reçu (lu à 21:22Z ; MC40 : relance MC38 levée, tête `d85ed88` retenue pour intégration commune K×P (`team-setup.spec.ts` de P, MC40-S-3 : échec connu sur cette branche, non corrigé par K) ; extraits de message gelés ; relance MC40-K-1 à K-3 ; assemblage `0789d89` fusionné)

### 2026-10-03T21:36Z — Compte rendu MC40 (LIV-20261003-2120-K) : MC40-K-1 à K-3 ; mutations 3/3

**UC** : UC-42. Assemblage `0789d89` fusionné (`41f4df2`). Extraits gelés (« Certificat du point non reconnu », « n’a pas
l’empreinte épinglée sur ce poste », « Rien n’a été envoyé (ni jeton ni donnée). ») : non touchés.

**Fait** :
- **MC40-K-1** : au point, un renvoi d'une opération déjà **refusée** (réponse perdue, branche `duplicate`) retire
  aussi le contenu redéposé avant le renvoi, d'après l'opération gardée au journal du point (`loggedOp`, jamais
  d'après les paramètres renvoyés), même règle que le refus traité maintenant (`removeRefusedPublication` :
  `publishKeys` + `contentReferenced`). Test Y3 : refus, opération remise « à envoyer », redépôt (`PUT`) puis doublon
  refusé → magasin `[]`, `GET` de Lou `404`.
- **MC40-K-2** : test du K37-5 complété : un cycle en échec `503` sur `/v1/ops` (pas un refus du jeton) laisse la copie
  `held`, sans avis ; tue la mutation M5 (`if (true)`).
- **MC40-K-3** (vérité) : la phrase du compte rendu MC38 « un texte redéposé (E1b) puis refusé serait resté au magasin
  jusqu'au balayage suivant » est **inexacte** : au dépôt, KP-7 retire aussitôt un couple qui n'a qu'une ligne non
  active (`goneCode`, `authority.ts`), avant que la publication n'atteigne le point ; la garde `designatedByShare`
  retirée par `976d20e` était donc équivalente en pratique (sans effet sur le comportement, `976d20e` reste conforme au
  §9.1 point 3). Le test « ligne arrêtée … retiré quand même », redondant avec KP-7, est **retiré**.
- MC40-K-4 à K-6 : informations lues, sans suite. MC40-K-7 : après l'intégration commune K×P seulement (non fait).

**Vérifié** :
- `sync-contenus-point.test.ts` : 37 tests réussis (21:23Z).
- Mutations (`mut-mc40.py`, worktree jetable de `4150ab7`, TMPDIR privé, 21:24:28Z → 21:25:13Z) : **3/3 détectées**
  (retrait au doublon refusé, retrait au refus traité maintenant, garde du masquage M5).
- `check-overlaps --chantier K` (21:26:05Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune,
  comme à MC38).
- `npm run verify` sur `4150ab7`, environnement redirigé (21:26:09Z → 21:36:15Z) : **sortie 1, échec connu seul** ;
  vitest 251 fichiers réussis, 1 ignoré ; 2674 tests réussis, 34 ignorés ; Playwright 96 réussis, 1 ignoré, **1 en échec** :
  `tests/e2e/team-setup.spec.ts:461` (P) attend « Point injoignable » et reçoit « Certificat du point non reconnu
  (DEPTH_ZERO_SELF_SIGNED_CERT) … » (MC40-S-3, consigné, non corrigé par K : alignement par P, intégration commune).

**Limites** : sur cette branche, `tests/e2e/team-setup.spec.ts` (P) échoue tant que P n'est pas intégré (MC40-S-3 :
attente « Point injoignable » ; connu, non corrigé par K). **Reste** : MC40-K-7 après l'intégration commune ; magasin
C5 et `FilesPort` (brouillon prêt, hors dépôt), annonces du point.

**Fichiers** : `src/backend/sync-server/authority.ts`, `tests/integration/sync-contenus-point.test.ts`, cette fiche.

Script des mutations MC40 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC40 (retrait au doublon refusé, garde du masquage). Usage : TMPDIR=<dossier privé>
python3 mut-mc40.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
AUT = 'src/backend/sync-server/authority.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
MUTS = [
  ('MC40-K-1 doublon refusé : contenu gardé', AUT,
   "            if (original) this.removeRefusedPublication(original.method, original.params);", '', [T_CP]),
  ('MC40-K-1 refus traité maintenant : contenu gardé', AUT,
   "        if (row.status === 'refused') this.removeRefusedPublication(op.method, op.params);", '', [T_CP]),
  ('MC40-K-2 (M5) masquage sur tout échec du cycle', SVC,
   "      if (PosError.is(e) && e.code === 'FORBIDDEN' && message !== PIN_MISMATCH_MESSAGE) {", '      if (true) {', [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Correction** : le commit `5f86162` de ce compte rendu avait tronqué cette fiche (script d'ajout fautif : fichier ouvert en écriture avant sa lecture) ; contenu antérieur rétabli à l'identique par le commit suivant, sans réécriture d'historique (`git diff 5f86162~1` : ajouts seuls).

### 2026-10-03T22:15Z — LIV-20261003-2220-K reçu (lu à 22:15Z ; MC41 : `4f8264a` intégré dans `73be456`, revue levée ; relance MC40-K-7 et MC41-K-2, MC41-K-1 facultatif ; extraits gardés à l’identique ; assemblage fusionné)

### 2026-10-03T22:29Z — Compte rendu MC41 (LIV-20261003-2220-K) : MC40-K-7, MC41-K-2, MC41-K-1 ; mutations 3/3

**UC** : UC-42. Assemblage `73be456` fusionné.

**Fait** :
- **MC40-K-7** : refus d'empreinte différente à la **jonction** (`sync.join`, formulaire « Rejoindre une équipe ») :
  message propre `PIN_MISMATCH_JOIN_MESSAGE`, dont la fin dit « Vérifiez l’empreinte auprès de la personne qui
  administre le point, puis saisissez-la dans « Empreinte du certificat du point » du formulaire « Rejoindre une
  équipe ». » ; les extraits « n’a pas l’empreinte épinglée sur ce poste » et « Rien n’a été envoyé (ni jeton ni
  donnée). » sont **identiques** (début du message inchangé). Sur un poste déjà configuré (synchronisation, essai,
  dépôt, déménagement), `PIN_MISMATCH_MESSAGE` est inchangé. Test (`sync-epinglage`) : extraits, fin propre à la
  jonction, plus de « configurez de nouveau l’adresse ».
- **MC41-K-2** : test sur un point HTTPS réel (même autorité, second accès TLS épinglé par le poste B) : copie reçue
  `held`, puis certificat remplacé au point (`setSecureContext`) → cycle refusé avec `PIN_MISMATCH_MESSAGE`, copie
  toujours `held`, sans avis. Sauté si `sh`/OpenSSL manquent (comme les essais d'épinglage).
- **MC41-K-1** (facultatif, fait) : essai Z2b en test : partage actif du même couple, refus puis réponse perdue et
  renvoi : contenu gardé, `GET` de Lou `200`.
- MC41-K-3 : information lue. (a) Les accusés sont commités dès la lecture de la livraison ; l'écart avec le commit de
  la livraison dans l'assemblage n'est pas de mon fait (heure de lecture exacte).

**Vérifié** :
- `tests/e2e/team-setup.spec.ts` (P) joué avant la poussée (22:17:41Z → 22:17:59Z) : **1 réussi**.
- `sync-contenus-point` et `sync-epinglage` : 44 tests réussis (22:17Z).
- Mutations (`mut-mc41.py`, worktree jetable de `b154b8f`, TMPDIR privé, 22:18:10Z → 22:18:52Z) : **3/3 détectées**
  (message de configuration à la jonction, masquage sur empreinte différente, retrait sans compte des références au
  doublon refusé — K41-M3 de la revue).
- `check-overlaps --chantier K` (22:18:59Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `b154b8f`, environnement redirigé (22:19:03Z → 22:29:02Z) : **exit 0** ; vitest 251 fichiers
  réussis, 1 ignoré ; 2676 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré (`team-setup` compris).

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point.

**Fichiers** : `src/backend/modules/sync/{service,index}.ts`,
`tests/integration/sync-{contenus-point,epinglage}.test.ts`, cette fiche.

Script des mutations MC41 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC41 (message de jonction, garde du masquage sur empreinte différente, compte des références au
doublon refusé). Usage : TMPDIR=<dossier privé> python3 mut-mc41.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
AUT = 'src/backend/sync-server/authority.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
IDX = 'src/backend/modules/sync/index.ts'
T_EP = 'tests/integration/sync-epinglage.test.ts'
MUTS = [
  ('MC40-K-7 message de configuration à la jonction', IDX,
   "        if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_JOIN_MESSAGE);", "        if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_MESSAGE);", [T_EP]),
  ('MC41-K-2 masquage sur empreinte différente', SVC,
   "      if (PosError.is(e) && e.code === 'FORBIDDEN' && message !== PIN_MISMATCH_MESSAGE) {", "      if (PosError.is(e) && e.code === 'FORBIDDEN') {", [T_CP]),
  ('MC41-K-1 doublon refusé : retrait sans compte des références', AUT,
   "            if (original) this.removeRefusedPublication(original.method, original.params);",
   "            if (original) for (const key of publishKeys(this.app.modules, original.method, original.params)) this.contents.remove(key.sha256, key.projectId);", [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-03T23:16Z — LIV-20261003-2320-K reçu (lu à 23:16Z ; MC42 : `edaa71d` intégré dans `8cab0fa`, revue levée ; relance MC42-S-3 (certificat non reconnu au déménagement), MC42-K-2 facultatif ; assemblage fusionné)

### 2026-10-03T23:28Z — Compte rendu MC42 (LIV-20261003-2320-K) : MC42-S-3, MC42-K-2 ; mutations 2/2

**UC** : UC-42. Assemblage `8cab0fa` fusionné.

**Fait** :
- **MC42-S-3** (choix réversible de la coordination, R-42 ; principe de MC38-P-4) : au **déménagement du point**
  (`sync.movePoint`, lecture de l'identité `identityAt`), un certificat non reconnu (codes de `UNTRUSTED_CERT_CODES`)
  reçoit `untrustedCertificateMessage(code)` (`UNSUPPORTED`), le même message qu'à la configuration et à la jonction,
  au lieu de « La nouvelle adresse ne répond pas comme un point de synchronisation Project OS… ». Rien n'est changé.
  Test sur un point HTTPS autosigné réel (`sync-epinglage`) : déménagement sans empreinte → « Certificat du point non
  reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) … Empreinte du certificat du point », adresse inchangée, aucune requête au
  point. Extraits attendus par P inchangés.
- **MC42-K-2** (facultatif, fait) : « Essayer la connexion » d'un poste configuré : message attendu **entier**
  (`PIN_MISMATCH_MESSAGE`, fin « configurez de nouveau l’adresse » comprise) ; tue K42-M3 de la revue.
- MC42-K-3 : information lue.

**Vérifié** :
- `tests/e2e/sync-move-leave.spec.ts` et `tests/e2e/team-setup.spec.ts` joués avant la poussée (23:17:24Z → 23:17:56Z) :
  **2 réussis**.
- `sync-epinglage.test.ts` : 5 tests réussis (23:17Z).
- Mutations (`mut-mc42.py`, worktree jetable de `442966c`, TMPDIR privé, 23:18:06Z → 23:18:28Z) : **2/2 détectées**.
- `check-overlaps --chantier K` (23:18:33Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `442966c`, environnement redirigé (23:18:41Z → 23:28:48Z) : **exit 0** ; vitest 251 fichiers
  réussis, 1 ignoré ; 2676 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point.

**Fichiers** : `src/backend/modules/sync/service.ts`, `tests/integration/sync-epinglage.test.ts`, cette fiche.

Script des mutations MC42 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC42 (certificat non reconnu au déménagement, message entier du poste configuré). Usage :
TMPDIR=<dossier privé> python3 mut-mc42.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
SVC = 'src/backend/modules/sync/service.ts'
T_EP = 'tests/integration/sync-epinglage.test.ts'
MUTS = [
  ('MC42-S-3 certificat non reconnu au déménagement : « ne répond pas »', SVC,
   "      if (e instanceof TransportError && e.code && UNTRUSTED_CERT_CODES.has(e.code)) throw new PosError('UNSUPPORTED', untrustedCertificateMessage(e.code));\n      return null;",
   "      return null;", [T_EP]),
  ('MC42-K-2 essai de connexion : fin de jonction (K42-M3)', SVC,
   "      if (isPinMismatch(e)) return { ok: false, message: PIN_MISMATCH_MESSAGE, protocol: null, clockOffsetMs: null };",
   "      if (isPinMismatch(e)) return { ok: false, message: PIN_MISMATCH_JOIN_MESSAGE, protocol: null, clockOffsetMs: null };", [T_EP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T00:17Z — LIV-20261004-0020-K reçu (lu à 00:17Z ; MC43 : `dbb065b` intégré dans `217ed52`, revue levée ; relance MC43-K-1, MC43-K-3, lecture groupée `sync.operationState { createdIds }` (MC43-M-1 (3), R-42) ; assemblage fusionné)

### 2026-10-04T00:38Z — Compte rendu MC43 (LIV-20261004-0020-K) : lecture groupée `sync.operationState { createdIds }`, MC43-K-1, MC43-K-3 ; mutations 6/6

**UC** : UC-42. Assemblage `217ed52` fusionné.

**Fait** :
- **MC43-M-1 (3)** (choix réversible de la coordination, R-42) : lecture groupée **additive**
  `sync.operationState({ createdIds: string[] })` (1 à `OPERATION_STATE_BATCH_MAX` = 1000 identifiants ; doublons admis) :
  **un seul parcours** de `sync_ops` (`json_each(created_ids)` joint à la liste, `ORDER BY local_seq DESC`, première
  ligne par identifiant), réponse par identifiant dans le champ nouveau facultatif `byCreatedId` ; même règle que
  `{ createdId }` (opération locale la plus récente qui l'a créé ; sinon `unknown` avec `id` égal à l'identifiant) ;
  dernier refus relu par la même fonction (`refusalOf`, partagée avec `{ id }`). Mêmes règles de lecture : catalogue
  `always`, description complétée (« un par un ou en liste »). **Choix de forme (R-42)** : le type de résultat de la
  méthode reste `SyncOperationState` (champ `byCreatedId` ajouté, facultatif) pour ne casser aucun appelant typé (M lit
  `.state` aujourd'hui) ; pour la lecture groupée, `id`, `state`, `refusal` de premier niveau sont sans objet (`''`,
  `unknown`, `null`). Alternative, réversible : méthode distincte `sync.operationStates` — à la coordination si elle la
  préfère.
- **Mesure** (fichier d'essai temporaire, non commité ; espace réel, 23 000 opérations dans `sync_ops`, 300 identifiants
  créés, 3 essais, 00:19:56Z → 00:20:04Z) : **un par un** (`{ createdId }` × 300) 908, 801, 901 ms ; **groupé**
  (`{ createdIds }`, 1 appel) 14, 10, 10 ms ; réponses identiques.
- **MC43-K-1** : déménagement vers un service HTTP qui n'est pas un point (`404`) et vers un port fermé : message exact
  « La nouvelle adresse ne répond pas comme un point de synchronisation Project OS : rien n’est changé. » attendu,
  adresse inchangée (`sync-epinglage`).
- **MC43-K-3** : « Essayer la connexion » du poste configuré : fin du **texte** attendue (« … Rien n’a été envoyé (ni
  jeton ni donnée). Vérifiez l’empreinte auprès de la personne qui administre le point, puis configurez de nouveau
  l’adresse avec la nouvelle empreinte. »), plus seulement la constante.
- MC43-K-2, K-4, K-5 : informations lues (MC43-K-2 facultatif non fait : autorité interne au déménagement).

**Ligne proposée pour le journal de `docs/CONTRACTS.md`** (la coordination l'écrit) :
| 2026-10-04 | `src/core/contracts/api/sync.ts` (K ; revue MC43-M-1 (3), choix R-42 de la coordination) | `sync.operationState` : troisième forme de paramètres `{ createdIds: string[] }` (1 à `OPERATION_STATE_BATCH_MAX` = 1000), champ facultatif `SyncOperationState.byCreatedId` (réponse par identifiant créé, même règle que `{ createdId }`) ; constante `OPERATION_STATE_BATCH_MAX` | Additif (forme et champ nouveaux, facultatifs ; `{ id }` et `{ createdId }` inchangés) ; catalogue inchangé (`always`, description complétée) ; protocole et migrations intacts |

**Vérifié** :
- `sync-source-rejeu` (4 tests) et `sync-epinglage` (5 tests) réussis (00:20Z, 00:22Z) ; `tests/unit/access.test.ts`
  réussi (catalogue).
- Mutations (`mut-mc43.py`, TMPDIR privé) : sur `2559e94` (00:20:49Z → 00:21:48Z) **5/6** (ordre « plus récente » de la
  lecture groupée non tenu) → test ajouté (`78fd1de`) ; rejouées sur `78fd1de` (00:22:06Z → 00:22:58Z) : **6/6
  détectées** (dont K43-M2, K43-M8, K43-M7 de la revue).
- `check-overlaps --chantier K` (00:23:11Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `78fd1de`, environnement redirigé : premier passage (00:23:25Z → 00:27:32Z) **sortie 1** :
  un seul échec, hors K, `tests/unit/xlsx-lignes-bornees.test.ts` (borne de durée « 1 536,9 ms < 1 500 ms » sous la
  charge du passage complet ; fichier non touché par K) ; rejoué seul (00:27:45Z → 00:27:52Z) : 9 réussis ; second
  passage complet (00:27:55Z → 00:37:53Z) : **exit 0** ; vitest 251 fichiers réussis, 1 ignoré ; 2677 tests réussis,
  34 ignorés ; Playwright 97 réussis, 1 ignoré. Information pour la coordination : borne de durée sensible à la charge.

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point.

**Fichiers** : `src/core/contracts/api/sync.ts`, `src/backend/modules/sync/{service,index}.ts`,
`src/core/access/catalog.ts`, `tests/integration/sync-{source-rejeu,epinglage}.test.ts`, cette fiche.

Script des mutations MC43 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC43 (« ne répond pas comme un point », fin du message d'empreinte, lecture groupée). Usage :
TMPDIR=<dossier privé> python3 mut-mc43.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
SVC = 'src/backend/modules/sync/service.ts'
T_EP = 'tests/integration/sync-epinglage.test.ts'
T_SR = 'tests/integration/sync-source-rejeu.test.ts'
MUTS = [
  ('MC43-K-1 (K43-M2) toute erreur codée lue comme certificat', SVC,
   "      if (e instanceof TransportError && e.code && UNTRUSTED_CERT_CODES.has(e.code)) throw new PosError('UNSUPPORTED', untrustedCertificateMessage(e.code));\n      return null;",
   "      if (e instanceof TransportError && e.code) throw new PosError('UNSUPPORTED', untrustedCertificateMessage(e.code));\n      return null;", [T_EP]),
  ('MC43-K-1 (K43-M8) message « ne répond pas » remplacé', SVC,
   "'La nouvelle adresse ne répond pas comme un point de synchronisation Project OS : rien n’est changé.'",
   "'Adresse sans point : rien n’est changé.'", [T_EP]),
  ('MC43-K-3 (K43-M7) fin du message tronquée', SVC,
   "puis configurez de nouveau l’adresse avec la nouvelle empreinte.';", "puis configurez de nouveau l’adresse.';", [T_EP]),
  ('MC43-M-1 (3) groupé : opération la plus ancienne', SVC,
   "        WHERE c.value IN (SELECT value FROM json_each(?)) ORDER BY o.local_seq DESC`,",
   "        WHERE c.value IN (SELECT value FROM json_each(?)) ORDER BY o.local_seq ASC`,", [T_SR]),
  ('MC43-M-1 (3) groupé : refus non relu', SVC,
   "byCreatedId[r.created] = { id: r.id, state: r.state, refusal: refusalOf(r.state, r.error) };",
   "byCreatedId[r.created] = { id: r.id, state: r.state, refusal: null };", [T_SR]),
  ('MC43-M-1 (3) groupé : inconnus omis', SVC,
   "    for (const c of createdIds) if (!(c in byCreatedId)) byCreatedId[c] = { id: c, state: 'unknown', refusal: null };\n", '', [T_SR]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T01:19Z — LIV-20261004-0120-K reçu (lu à 01:19Z ; MC44 : `c4bafa1` intégré dans `9db59ce`, revue levée ; relance MC44-K-3 (méthode distincte `sync.operationStates`), MC44-M-4 (a), MC44-K-1, MC44-K-2 ; assemblage fusionné)

### 2026-10-04T01:34Z — Compte rendu MC44 (LIV-20261004-0120-K) : `sync.operationStates` (MC44-K-3), MC44-M-4 (a), MC44-K-1, MC44-K-2 ; mutations 3/3

**UC** : UC-42. Assemblage `9db59ce` fusionné.

**Fait** (choix réversibles de la coordination, R-42) :
- **MC44-K-3** : lecture groupée en **méthode distincte** `sync.operationStates({ createdIds }) → { byCreatedId }`
  (type `SyncOperationStates`, 1 à `OPERATION_STATE_BATCH_MAX` = 1000 identifiants, doublons admis, un seul parcours de
  `sync_ops`, même règle que `{ createdId }`) ; `sync.operationState` rendu à ses deux formes `{ id }` et
  `{ createdId }` ; le champ « sans objet » `byCreatedId` de `SyncOperationState` (MC43) est **retiré** (aucun appelant :
  la forme MC43 n'avait été intégrée que le temps d'un moment). Catalogue : entrée `always` nouvelle
  `sync.operationStates` (nature lecture, motif écrit) ; plafond des méthodes toujours permises relevé de 37 à 38 dans
  `tests/unit/access.test.ts`, motif écrit.
- **MC44-K-2** : réponse par identifiant **sans prototype** (`Object.create(null)`, présence lue par `Object.hasOwn`) ;
  test : prototype `null`, identifiant `constructor` répondu (`unknown`) comme un autre.
- **MC44-K-1** : sonde sur `requireSession().db` (`all` et `get` enveloppés le temps de l'appel) : une liste de
  six identifiants ne lit `sync_ops` qu'**une fois** (`['all']`).
- **MC44-M-4 (a)** : étape 2 de la réception (`contents.ts`, partages `active` sans ligne `published`) : un partage créé
  par une opération locale **refusée** d'une méthode `publish` déclarée est exclu ; le poste auteur ne reçoit plus de
  copie de sa propre publication refusée. Test C2 : publication refusée, ligne `published` retirée (comme M), deux
  cycles : aucune copie `received`.

**Ligne proposée pour le journal de `docs/CONTRACTS.md`** (la coordination l'écrit ; elle remplace la ligne proposée à
MC43) :
| 2026-10-04 | `src/core/contracts/api/sync.ts` (K ; revues MC43-M-1 (3) et MC44-K-3, choix R-42 de la coordination) | Méthode nouvelle `sync.operationStates({ createdIds: string[] }) → SyncOperationStates { byCreatedId }` (1 à `OPERATION_STATE_BATCH_MAX` = 1000 ; même règle que `sync.operationState { createdId }` ; objet sans prototype) ; `sync.operationState` garde ses deux formes `{ id }`, `{ createdId }` (forme `{ createdIds }` et champ `byCreatedId` de MC43 retirés, sans appelant) | Additif par rapport à MC42 ; catalogue : `sync.operationStates` `always` (lecture) ; protocole et migrations intacts |

**Vérifié** :
- `sync-source-rejeu`, `sync-contenus-point` (40) et `tests/unit` : 1476 tests réussis, 5 ignorés (01:21Z).
- Mutations (`mut-mc44.py`, worktree jetable de `e5333de`, TMPDIR privé) : premier passage (01:23:06Z → 01:23:42Z)
  3/4 ; la mutation non détectée (`in` au lieu de `Object.hasOwn`) est **équivalente** sur un objet sans prototype
  (même résultat pour toute clé), retirée du script ; rejouées (01:23:51Z → 01:24:22Z) : **3/3 détectées** (K44-M1 de
  la revue : une lecture par identifiant ; réponse avec prototype ; copie reçue de sa publication refusée).
- `check-overlaps --chantier K` (01:24:26Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `e5333de`, environnement redirigé (01:24:34Z → 01:34:22Z) : **exit 0** ; vitest 252 fichiers
  réussis, 1 ignoré ; 2680 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point. MC44-M-4 (b) : M.

**Fichiers** : `src/core/contracts/api/sync.ts`, `src/backend/modules/sync/{service,index,contents}.ts`,
`src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `tests/integration/sync-{source-rejeu,contenus-point}.test.ts`,
cette fiche.

Script des mutations MC44 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC44 (lecture groupée distincte, réponse sans prototype, réception de sa publication refusée).
Usage : TMPDIR=<dossier privé> python3 mut-mc44.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
SVC = 'src/backend/modules/sync/service.ts'
CON = 'src/backend/modules/sync/contents.ts'
T_SR = 'tests/integration/sync-source-rejeu.test.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
MUTS = [
  ('MC44-K-1 (K44-M1) une lecture par identifiant', SVC,
   "  operationStatesByCreated(createdIds: readonly string[]): SyncOperationStates {\n",
   "  operationStatesByCreated(createdIds: readonly string[]): SyncOperationStates {\n    if (createdIds.length) return { byCreatedId: Object.assign(Object.create(null), Object.fromEntries(createdIds.map((c) => [c, this.operationStateByCreated(c)]))) };\n", [T_SR]),
  ('MC44-K-2 réponse avec prototype', SVC,
   "    const byCreatedId = Object.create(null) as Record<string, SyncOperationState>;",
   "    const byCreatedId = {} as Record<string, SyncOperationState>;", [T_SR]),
  ('MC44-M-4 (a) copie reçue de sa publication refusée', CON,
   "               WHERE o.state = 'refused' AND j.value = s.id AND o.method IN (SELECT value FROM json_each(?))",
   "               WHERE 0 AND o.state = 'refused' AND j.value = s.id AND o.method IN (SELECT value FROM json_each(?))", [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T02:22Z — LIV-20261004-0225-K reçu (lu à 02:22Z ; MC45 : `e5333de`, `377c668` intégrés dans `58c52f0`, revue levée sous réserves ; relance MC45-K-1 (exclusion non corrélée, coût borné), MC45-K-2 (filtre de méthode testé) ; assemblage fusionné)

### 2026-10-04T02:35Z — Compte rendu MC45 (LIV-20261004-0225-K) : MC45-K-1 (exclusion non corrélée), MC45-K-2 ; mutations 3/3

**UC** : UC-42. Assemblage `58c52f0` fusionné.

**Fait** :
- **MC45-K-1** (réserve) : l'exclusion de l'étape 2 de la réception (partages créés par une publication locale refusée,
  MC44-M-4 (a)) est une sous-requête **non corrélée** :
  `s.id NOT IN (SELECT j.value FROM sync_ops o, json_each(o.created_ids) j WHERE o.state = 'refused' AND o.method IN (…) AND j.value IS NOT NULL)`,
  évaluée une fois (forme proposée par la revue). Mêmes lignes. **Essai de coût borné, indépendant de la machine** :
  le test relève la requête réellement exécutée pendant le cycle (`sync.syncNow`) et relit son plan (`EXPLAIN QUERY
  PLAN`) : le parcours de `sync_ops` est une `LIST SUBQUERY` (évaluée une fois), jamais une `CORRELATED SCALAR
  SUBQUERY` ; la forme corrélée rétablie est détectée.
- **Mesure** (fichier d'essai temporaire, non commité ; base en mémoire, 300 partages candidats, 02:23:34Z →
  02:23:39Z) : 100 refusées : corrélée 19,3 ms, non corrélée 0,7 ms ; 1 000 : 76,3 ms / 0,9 ms ; 23 000 : 1 839 ms /
  16,6 ms ; mêmes 300 lignes dans chaque cas.
- **MC45-K-2** : même test : une opération **refusée d'une autre méthode** (`items.create`) qui porte l'identifiant d'un
  partage légitime n'empêche pas sa copie (copie `held` attendue) ; tue K45-M5 (filtre de méthode retiré).
- MC45-K-3 : information lue. MC45-K-4 : ligne au journal de `docs/CONTRACTS.md` écrite par la coordination.

**Vérifié** :
- `sync-contenus-point.test.ts` : 41 tests réussis (02:23Z).
- Mutations (`mut-mc45.py`, worktree jetable de `27d99c1`, TMPDIR privé, 02:23:51Z → 02:24:44Z) : **3/3 détectées**
  (forme corrélée rétablie, filtre de méthode retiré, exclusion retirée).
- `check-overlaps --chantier K` (02:24:48Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `27d99c1`, environnement redirigé (02:24:56Z → 02:35:06Z) : **exit 0** ; vitest 252 fichiers
  réussis, 1 ignoré ; 2682 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point.

**Fichiers** : `src/backend/modules/sync/contents.ts`, `tests/integration/sync-contenus-point.test.ts`, cette fiche.

Script des mutations MC45 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC45 (exclusion non corrélée, filtre de méthode, exclusion de sa publication refusée).
Usage : TMPDIR=<dossier privé> python3 mut-mc45.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
CON = 'src/backend/modules/sync/contents.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
MUTS = [
  ('MC45-K-1 forme corrélée rétablie', CON,
   "            AND s.id NOT IN (\n              SELECT j.value FROM sync_ops o, json_each(o.created_ids) j\n               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL\n            )`,",
   "            AND NOT EXISTS (\n              SELECT 1 FROM sync_ops o, json_each(o.created_ids) j\n               WHERE o.state = 'refused' AND j.value = s.id AND o.method IN (SELECT value FROM json_each(?))\n            )`,", [T_CP]),
  ('MC45-K-2 (K45-M5) filtre de méthode retiré', CON,
   "               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL",
   "               WHERE o.state = 'refused' AND (o.method IN (SELECT value FROM json_each(?)) OR 1) AND j.value IS NOT NULL", [T_CP]),
  ('MC44-M-4 (a) exclusion retirée', CON,
   "               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL",
   "               WHERE 0 AND o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL", [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T03:14Z — LIV-20261004-0320-K reçu (lu à 03:14Z ; MC46 : `27d99c1`, `1e0518a` intégrés dans `d52c9fd`, revue levée ; relance MC46-K-1 (plan : toute sous-requête corrélée refusée), MC46-K-2 (`IS NOT NULL` tenu) ; assemblage fusionné)

### 2026-10-04T03:26Z — Compte rendu MC46 (LIV-20261004-0320-K) : MC46-K-1, MC46-K-2 ; mutations 3/3

**UC** : UC-42. Assemblage `d52c9fd` fusionné. Aucun changement de code produit : tests seulement.

**Fait** :
- **MC46-K-1** : test du plan (`sync-contenus-point`, « MC45-K-1, K-2 ») : expression positive **ancrée**
  (`(^| \| )LIST SUBQUERY \d+ \| SEARCH o`, jamais `CORRELATED LIST SUBQUERY`) ; négative élargie à **toute** sous-requête
  corrélée sur `sync_ops` (`CORRELATED \w+ SUBQUERY \d+ \| SEARCH o`, proposition du relecteur). Tue K46-M2
  (`AND j.value = s.id` ajouté dans le `NOT IN`).
- **MC46-K-2** : même test : publication refusée dont `created_ids` vaut `[null]` ; la copie du partage légitime reste
  attendue. Tue K46-M3 (`IS NOT NULL` retiré : `NOT IN` ne rendait plus aucune ligne).
- MC46-K-3 : information lue.

**Vérifié** :
- Test ciblé réussi (03:14:54Z).
- Mutations (`mut-mc46.py`, worktree jetable de `d3399a0`, TMPDIR privé, 03:15:11Z → 03:16:03Z) : **3/3 détectées**
  (K46-M2, K46-M3, forme corrélée `NOT EXISTS` rétablie).
- `check-overlaps --chantier K` (03:16:07Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `d3399a0`, environnement redirigé (03:16:15Z → 03:26:17Z) : **exit 0** ; vitest 252 fichiers
  réussis, 1 ignoré ; 2682 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : magasin C5 et `FilesPort` (brouillon hors dépôt), annonces du point.

**Fichiers** : `tests/integration/sync-contenus-point.test.ts`, cette fiche.

Script des mutations MC46 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC46 (NOT IN corrélé, filtre IS NOT NULL, forme corrélée). Usage : TMPDIR=<dossier privé>
python3 mut-mc46.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
CON = 'src/backend/modules/sync/contents.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
MUTS = [
  ('MC46-K-1 (K46-M2) NOT IN corrélé', CON,
   "               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL",
   "               WHERE o.state = 'refused' AND j.value = s.id AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL", [T_CP]),
  ('MC46-K-2 (K46-M3) IS NOT NULL retiré', CON,
   "               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL",
   "               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?))", [T_CP]),
  ('MC45-K-1 forme corrélée (NOT EXISTS) rétablie', CON,
   "            AND s.id NOT IN (\n              SELECT j.value FROM sync_ops o, json_each(o.created_ids) j\n               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL\n            )`,",
   "            AND NOT EXISTS (\n              SELECT 1 FROM sync_ops o, json_each(o.created_ids) j\n               WHERE o.state = 'refused' AND j.value = s.id AND o.method IN (SELECT value FROM json_each(?))\n            )`,", [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T04:22Z — LIV-20261004-0425-K reçu (lu à 04:22Z ; MC47 : `d3399a0`, `a813d38` intégrés dans `79cee3d`, revue levée, aucune relance ; MC47-K-1, K-2 : informations ; assemblage fusionné ; suite : magasin C5 et `FilesPort` (LIV-20261003-1935-K, point 7))

### 2026-10-04T04:36Z — Compte rendu C5, première tranche : magasin des contenus de l'espace et `FilesPort` ; mutations 10/10

**UC** : UC-42 (ligne `UC42.fichiers-c5`). Suite du point 7 de LIV-20261003-1935-K, après MC47 (aucune relance).

**Fait** :
- `src/backend/content-store/store.ts` : `WorkspaceContentStore` (constructeur : dossier de l'espace, modules),
  implémentation de `FilesPort` (`src/backend/modules/types.ts`, contrat de la coordination) :
  - contenus rangés **à plat** sous `CONTENTS_DIR` (`files/.contents/<sha256>`, forme déjà lue par la préparation de
    l'état initial, `sync/station.ts`, K14L-13), en lecture seule, jamais modifiés ni déplacés ;
  - `stage(chemin, { maxBytes })` : fichier absent → `NOT_FOUND` ; au-delà de `maxBytes` → `VALIDATION` avant toute
    copie (et de nouveau pendant la copie, si le fichier grandit) ; empreinte calculée pendant la copie vers un fichier
    temporaire du magasin (même volume), renommage atomique ; sans effet si le contenu y est déjà ; nom affiché rendu
    portable (`portableFileName`), jamais un segment de chemin ;
  - `has`, `pathOf` : présence par empreinte **et** taille ; référence contrôlée par `fileRefSchema` avant tout accès
    au disque ;
  - `materialize(ref, chemin, { readOnly })` : chemin `files/…` à séparateurs `/`, segments portables
    (`isSafeFileRefName`), jamais sous `CONTENTS_DIR` ni ses alias (`isUnderContentsDir`, `isReservedFilesEntry`),
    jamais dans un dossier propre au poste (`stationFileDirs` des modules), jamais hors de `files/` par un lien (chemin
    réel contrôlé) ; copie vers un temporaire voisin, **empreinte et taille vérifiées**, renommage atomique ; fichier
    en lecture seule déjà présent remplacé ; contenu absent du magasin → `NOT_FOUND` ;
  - fichiers temporaires d'un arrêt brutal retirés à l'ouverture du magasin.
- Fiche : `src/backend/content-store/**` et `tests/integration/sync-magasin-espace.test.ts` inscrits dans « Fichiers
  attribués », d'après la ligne `UC42.fichiers-c5` du registre (« fichiers nouveaux à inscrire dans la fiche de K ») ;
  demande **K-21** à la coordination : confirmer l'attribution et brancher `ModuleContext.files` dans `backend-app.ts`.
- Aucune dépendance nouvelle (modules `node:` seulement).

**Vérifié** :
- `tests/integration/sync-magasin-espace.test.ts` : 5 tests réussis (04:23Z, 04:24Z) ; `typecheck`, `lint:boundaries`
  conformes.
- Mutations (`mut-c5.py`, TMPDIR privé) : sur `e17f83b` (04:23:55Z → 04:24:42Z) **9/10** ; refus avant copie au-delà de
  `maxBytes` non détecté (la vérification pendant la copie refusait aussi, autre message) → message exact attendu
  (`d9ae03b`) ; rejouées sur `d9ae03b` (04:24:56Z → 04:25:45Z) : **10/10 détectées**.
- `check-overlaps --chantier K` (04:25:49Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `d9ae03b`, environnement redirigé (04:25:57Z → 04:35:55Z) : **exit 0** ; vitest 253 fichiers
  réussis, 1 ignoré ; 2691 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Limites** : magasin local seulement ; `ModuleContext.files` non branché (coordination, K-21) ; aucun module
n'appelle `FilesPort` aujourd'hui. Essais faits sous Linux (root : la lecture seule est vérifiée par les bits de mode,
pas par un refus d'écriture) ; Windows non essayé (remplacement d'un fichier en lecture seule prévu dans le code).
**Reste (tranche suivante de K)** : présence des contenus au point avant l'envoi d'une opération qui porte un
`FileRef` et sur le poste avant son rejeu (`retry` sinon), par le canal `/v1/contents`.

**Fichiers** : `src/backend/content-store/store.ts` (nouveau), `tests/integration/sync-magasin-espace.test.ts`
(nouveau), cette fiche.

Script des mutations C5 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations du magasin des contenus de l'espace (C5, FilesPort). Usage : TMPDIR=<dossier privé> python3 mut-c5.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
MUTS = [
  ('C5 magasin des contenus non refusé', STO,
   "    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw",
   "    if (false) throw", [T_MS]),
  ('C5 dossier propre au poste admis', STO,
   "    if (this.stationDirs.has(parts[1]!.toLowerCase())) throw", "    if (false) throw", [T_MS]),
  ('C5 segment non portable admis', STO,
   "      if (!isSafeFileRefName(seg) || seg.length > 255) throw", "      if (seg.length > 255) throw", [T_MS]),
  ('C5 lien hors de files/ admis', STO,
   "    if (parentReal !== filesReal && !parentReal.startsWith(filesReal + sep)) throw", "    if (false) throw", [T_MS]),
  ('C5 empreinte non vérifiée à la copie', STO,
   "      if (got.sha256 !== r.sha256 || got.size !== r.size) throw", "      if (false) throw", [T_MS]),
  ('C5 lecture seule ignorée', STO,
   "      if (opts.readOnly) chmodSync(tmp, 0o444);", "      if (false) chmodSync(tmp, 0o444);", [T_MS]),
  ('C5 contenu rangé inscriptible', STO,
   "      chmodSync(tmp, 0o444);\n      try {", "      try {", [T_MS]),
  ('C5 au-delà de maxBytes copié', STO,
   "    if (limit !== null && st.size > limit) throw", "    if (false) throw", [T_MS]),
  ('C5 temporaires gardés à l’ouverture', STO,
   "      for (const name of readdirSync(this.root)) if (name.startsWith(TMP_PREFIX)) removeQuietly(join(this.root, name));", "", [T_MS]),
  ('C5 référence non validée', STO,
   "  const r = fileRefSchema.safeParse(ref);\n  if (!r.success) throw", "  const r = { success: true as const, data: ref };\n  if (!r.success) throw", [T_MS]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T05:16Z — LIV-20261004-0520-K reçu (lu à 05:16Z ; MC48 : C5 première tranche intégrée dans `e4eb614`, revue levée sous réserves ; K-21 répondue (a) ; relance MC48-K-1 à K-3, K-5 à K-12 et vérité du compte rendu ; assemblage fusionné)

### 2026-10-04T05:35Z — Compte rendu MC48 (LIV-20261004-0520-K) : magasin C5 durci (MC48-K-1 à K-3, K-5 à K-12, K-14) ; mutations 21/21

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `e4eb614` fusionné. K-21 répondue (a) : attribution confirmée ;
branchement de `ModuleContext.files` par la coordination après ces corrections et MC48-K-4 (règles d'alias, coordination).

**Fait** (`src/backend/content-store/store.ts`) :
- **MC48-K-1** : plus aucun `chmod` de la cible sous Linux et macOS (le renommage remplace un fichier en lecture seule
  sans droit sur lui) ; sous Windows seulement, cible ordinaire à lien unique (`nlink === 1`) rendue inscriptible juste
  avant. Test : cible liée physiquement à un fichier privé (`600`) : remplacée, le fichier privé garde mode et contenu ;
  cible lien symbolique vers un fichier privé : refusée, mode inchangé.
- **MC48-K-2** : parents contrôlés **un à un** (`lstat` : vrai dossier, jamais un lien) **avant** toute création, puis
  créés segment par segment et relus. Test : `files/lien/sous/profond/a.txt` → refus, `dehors` vide.
- **MC48-K-3** : chemin réel du parent comparé **exactement** à `realpath(files)/segments` juste avant **et** après le
  renommage ; après, si le parent est sorti de `files/`, le fichier écrit (même `dev`/`ino` que le temporaire) est retiré
  et l'appel refusé. Tests : dossier parent remplacé par un lien vers `dehors` pendant une copie de 8 Mo → refus exact
  avant le renommage, rien d'écrit dehors ; même course vers un voisin `files-x` → refus. **Limite écrite** (code et
  fiche) : Node n'a ni `openat` ni `renameat` ; un acteur local qui écrit dans `files/` et remplace un parent entre le
  dernier contrôle et le renommage peut faire écrire un instant hors de `files/` ; le contrôle d'après retire alors le
  fichier (chemin non essayé par un test : fenêtre non reproductible de façon sûre) ; les sauvegardes et l'état initial
  refusent les liens : rien de tel n'arrive d'un autre poste.
- **MC48-K-5** : nom affiché passé par la même classe de caractères que le contrat (`INVISIBLE_OR_CONTROL`, puis
  `portableFileName`, puis contrôle `isSafeFileRefName` final, `fichier` sinon) : toute référence rendue est conforme à
  `fileRefSchema` (test : U+202E, U+200B, U+2066, U+007F).
- **MC48-K-6** : le contenu rangé est **toujours** remplacé par la copie vérifiée ; test : rangé altéré à taille égale
  réparé par un nouveau `stage`, puis `materialize` réussi.
- **MC48-K-7** : temporaires de `materialize` ouverts dans le magasin (`files/.contents/.pos-tmp-…`, même volume),
  jamais sous `files/…` (test : aucun temporaire vu dans le dossier de destination pendant une copie) ; le constructeur
  ne touche plus au disque ; nettoyage par `cleanTemporaries()` explicite (fichiers et dossiers `.pos-tmp-…` du magasin
  seulement, jamais un contenu ; test : contenu réel gardé) — à appeler à l'ouverture (branchement de la coordination).
- **MC48-K-8** : erreurs du système de fichiers rendues au contrat (`fsError` : `EEXIST`, `ENOTDIR`, `EISDIR` →
  `VALIDATION` ; `ENOENT` → `NOT_FOUND` ; autres → `INTERNAL` avec le code, sans chemin) ; constructeur tolérant (test :
  `.contents` fichier : construction sans erreur, dépôt refusé `VALIDATION`).
- **MC48-K-9** : `stage` exige un chemin absolu. **MC48-K-11** : `fsync` du temporaire avant tout renommage.
- **MC48-K-12** : le refus montre le segment **reçu**, échappé (JSON) et borné (`"CON"`).
- **MC48-K-14** : `files/` et `files/.contents` doivent être de vrais dossiers (jamais des liens) ; test.
- **MC48-K-10** : tests ajoutés (contenu réel gardé au nettoyage, lien et dossier à la cible, voisin `files-x`, chemin
  au-delà de 1 024 caractères, `dehors` vide après refus, dépôts concurrents du même fichier).
- Contrôle de cible fait avant la copie retiré (redondant avec celui d'avant le renommage).

**Vérité du compte rendu C5 (première tranche)** : « jamais hors de `files/` par un lien » était faux (E5 : dossiers
créés dehors ; E7 : course) ; « temporaires … jamais transmis » ne valait que pour le magasin (temporaires de
`materialize` sous `files/…`) ; « nom affiché rendu portable » ne le rendait pas conforme au contrat (E2). Corrigés
ci-dessus ; limite de course écrite.

**Vérifié** :
- `tests/integration/sync-magasin-espace.test.ts` : 8 tests réussis (05:23Z) ; `typecheck`, `lint:boundaries`
  conformes.
- Mutations (`mut-mc48.py`, TMPDIR privé) : sur `b7643e8` (05:20:35Z → 05:22:23Z) **16/22** ; non détectées : `chmod`
  de la cible rétabli, cible lien admise avant la copie (redondant : contrôle retiré), contrôle avant renommage retiré
  (le contrôle d'après refusait aussi, autre message), préfixe sans séparateur, temporaire sous `files/`, erreurs Node
  brutes → tests resserrés (`e28d796`) ; rejouées sur `e28d796` (05:23:29Z → 05:25:15Z) : **21/21 détectées**.
- `check-overlaps --chantier K` (05:25:21Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `e28d796`, environnement redirigé (05:25:29Z → 05:35:27Z) : **exit 0** ; vitest 253 fichiers
  réussis, 1 ignoré ; 2695 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : MC48-K-4 (règles d'alias durcies par la coordination dans `layout.ts` et `capture.ts`, appliquées ensuite) ;
branchement de `ModuleContext.files` et appel de `cleanTemporaries()` à l'ouverture (coordination) ; présence des
contenus au point et avant le rejeu (tranche `sync` de K). MC48-K-13 (règle de frontière nominative) : coordination.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC48 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations du magasin des contenus de l'espace durci (C5, FilesPort, revue MC48). Usage : TMPDIR=<dossier privé>
python3 mut-mc48.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
MUTS = [
  ('magasin des contenus non refusé', STO,
   "    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw", "    if (false) throw", [T_MS]),
  ('dossier propre au poste admis', STO,
   "    if (this.stationDirs.has(parts[1]!.toLowerCase())) throw", "    if (false) throw", [T_MS]),
  ('segment non portable admis', STO,
   "      if (seg.length > 255 || !isSafeFileRefName(seg)) throw", "      if (seg.length > 255) throw", [T_MS]),
  ('empreinte non vérifiée à la copie', STO,
   "      if (got.sha256 !== r.sha256 || got.size !== r.size) throw", "      if (false) throw", [T_MS]),
  ('lecture seule ignorée', STO,
   "      chmodSync(tmp, opts.readOnly ? 0o444 : 0o644);", "      chmodSync(tmp, 0o644);", [T_MS]),
  ('rangé inscriptible', STO,
   "      chmodSync(tmp, 0o444);\n      // Toujours", "      // Toujours", [T_MS]),
  ('au-delà de maxBytes copié', STO,
   "    if (limit !== null && st.size > limit) throw", "    if (false) throw", [T_MS]),
  ('référence non validée', STO,
   "  const r = fileRefSchema.safeParse(ref);\n  if (!r.success) throw", "  const r = { success: true as const, data: ref };\n  if (!r.success) throw", [T_MS]),
  ('MC48-K-1 chmod de la cible rétabli', STO,
   "      if (now && process.platform === 'win32' && now.nlink === 1) chmodSync(target, 0o644);",
   "      if (lstatOrNull(target)) chmodSync(target, 0o644);", [T_MS]),
  ('MC48-K-2 dossiers créés avant contrôle', STO,
   "        if (!st) mkdirSync(cur);\n        requireRealDir(cur, `Le dossier ${shown(d)}`);",
   "        mkdirSync(join(this.files, ...dirs), { recursive: true });\n        requireRealDir(cur, `Le dossier ${shown(d)}`);", [T_MS]),
  ('MC48-K-3 contrôle avant renommage retiré', STO,
   "      if (!this.parentIsExpected(filesReal, dirs)) throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien : refusé.');",
   "", [T_MS]),
  ('MC48-K-3 / K-10 préfixe sans séparateur', STO,
   "      return realpathSync(join(this.files, ...dirs)) === join(filesReal, ...dirs);",
   "      return realpathSync(join(this.files, ...dirs)).startsWith(filesReal);", [T_MS]),
  ('MC48-K-5 nom non conforme rendu', STO,
   "  const cleaned = portableFileName(name.replace(INVISIBLE_OR_CONTROL, ''), 'fichier', 255);",
   "  const cleaned = portableFileName(name, 'fichier', 255);\n  return cleaned;", [T_MS]),
  ('MC48-K-6 rangé présent gardé', STO,
   "      renameSync(tmp, target);\n      tmp = null;\n      return",
   "      if (existing) removeQuietly(tmp); else renameSync(tmp, target);\n      tmp = null;\n      return", [T_MS]),
  ('MC48-K-7 temporaire de materialize sous files/', STO,
   "      // Temporaire dans le magasin (même volume, jamais transmis), empreinte et taille vérifiées.\n      tmp = this.tempPath();",
   "      tmp = join(this.files, ...dirs, `${TMP_PREFIX}x`);", [T_MS]),
  ('MC48-K-7 nettoyage d’un contenu réel', STO,
   "        if (!name.startsWith(TMP_PREFIX)) continue;", "", [T_MS]),
  ('MC48-K-8 erreur Node brute', STO,
   "  if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') return", "  if (false) return", [T_MS]),
  ('MC48-K-9 chemin relatif admis', STO,
   "    if (typeof absolutePath !== 'string' || !isAbsolute(absolutePath)) throw", "    if (false) throw", [T_MS]),
  ('MC48-K-10 longueur non contrôlée', STO,
   "relativePath.length > MATERIALIZE_PATH_MAX || ", "", [T_MS]),
  ('MC48-K-12 segment nettoyé montré', STO,
   "throw new PosError('VALIDATION', `Segment de chemin non portable : ${shown(seg)}.`);",
   "throw new PosError('VALIDATION', `Segment de chemin non portable : ${shown(portableFileName(seg, '?', 64))}.`);", [T_MS]),
  ('MC48-K-14 magasin lien admis', STO,
   "  if (st.isSymbolicLink()) throw", "  if (false) throw", [T_MS]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T06:18Z — LIV-20261004-0620-K reçu (lu à 06:18Z ; MC49 : corrections MC48 intégrées dans `0e54547`, revue levée sous réserves ; branchement K-21 conditionné ; relance MC49-K-1, K-2, C-1, K-3, K-5, C-5, C-10, K-7 ; assemblage fusionné)

### 2026-10-04T06:34Z — Compte rendu MC49 (LIV-20261004-0620-K) : magasin C5 (MC49-K-1, K-2, K-3, K-5, K-7, C-1, C-5, C-10) ; mutations 14/14

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `0e54547` fusionné (règles d'alias durcies de la coordination :
`resolvedFilesSegment`, `isShortNameAlias`, `isSafeFileRefName` plus strict). Branchement K-21 : conditionné à cette
relance (coordination).

**Fait** :
- **MC49-K-1** (`store.ts`) : le temporaire du magasin est créé (`wx`, `600`) et n'est plus touché **que par le
  descripteur** de son écriture : écriture, `fsync`, mode final (`fchmod`), identité (`fstat`) ; juste avant le
  renommage, `lstat` du temporaire : fichier ordinaire, même `dev`/`ino` que le descripteur, sinon refus « Fichier
  temporaire du magasin remplacé pendant la copie : refusé. » et retrait du lien (jamais de sa cible). Test : temporaire
  remplacé par un lien vers un fichier privé (`600`) pendant une copie de 16 Mo, au dépôt et à l'écriture dans `files/` :
  refus, mode et contenu du fichier privé intacts, aucun temporaire laissé.
- **MC49-K-2** (choix R-42 de la coordination) : sous POSIX, `materialize` refuse si `files/` ou un de ses parents (jusqu'à
  la racine) est un lien, n'appartient ni à l'utilisateur ni à l'administrateur (`uid` 0), ou est inscriptible par
  d'autres comptes (`mode & 0o022`) **sans bit collant** (exception choisie par K, R-42 : un dossier collant tel que
  `/tmp` n'admet ni renommage ni retrait de nos entrées par un autre compte). Sous Windows : limite écrite seulement.
  **Limite réécrite telle que constatée** (code et fiche) : écriture possible hors de `files/` par un acteur qui agit
  sous le même compte, y compris pour un appel accepté (E7b-2, E16, E17) ; retrait d'après renommage **par chemin**,
  qui peut viser un homonyme dehors si un nouveau remplacement survient entre la relecture et le retrait (E7b-3). Tests :
  dossier de l'espace `777` → refus ; `1777` → accepté ; `files/` `775` → refus ; `files/` d'un autre `uid` (essai
  sous root) → refus.
- **MC49-C-1** : dossiers propres au poste comparés par `resolvedFilesSegment` à la construction et au test, dans le
  magasin **et** dans `removeStationData` (`sync/station.ts`). Tests : `files/recordingſ/x`, `files/ｒｅｃｏｒｄｉｎｇｓ/x`,
  `files/recordıngs/x`, `files/recordings` + U+FE0F `/x`, `files/.contentſ/x`, `files/RECORD~1/x`, `files/CONTEN~1/x`
  refusés par `materialize` ; six dossiers d'alias retirés de la copie par `removeStationData`, un dossier ordinaire
  gardé.
- **MC49-C-5** : message propre aux noms courts 8.3 (« Nom court de Windows (forme 8.3, `~N`) refusé au premier niveau
  de files/ ») dans `materialize` et dans `stationDataOf`.
- **MC49-C-10** : segment borné aussi à 255 octets UTF-8 (`VALIDATION`, jamais `ENAMETOOLONG`).
- **MC49-K-3** : `files` ou `files/.contents` fichier : `has` faux, `pathOf` et `materialize` `NOT_FOUND`, `stage`
  `VALIDATION` ; jamais d'`ENOTDIR` brut.
- **MC49-K-7** : `shown()` échappe aussi la classe des caractères invisibles et de contrôle (`‮`).
- **MC49-K-5** : tests des garde-fous : `files/` remplacé par un lien (contenu lisible, écriture refusée, rien
  dehors) ; `cleanTemporaries` sur un magasin lien (refus, rien retiré dehors) ; lien rangé à l'empreinte (`has` faux,
  dépôt refusé, rien écrit dans sa cible) ; contrôle d'après le renommage par un crochet sur `renameSync` (parent
  déplacé dehors juste après : fichier retiré, refus exact).
- MC49-K-6 : information (choix laissé à K) : rien changé. À venir de la coordination (non fait par K) : fonction de
  nettoyage du nom affiché (MC49-C-2, `displayName` l'emploiera), C-3, C-4, `cleanTemporaries()` à l'ouverture.

**Vérifié** :
- `sync-magasin-espace` (12 tests) et `sync-historique-poste` (8 tests) réussis (06:21Z, 06:22Z) ; `typecheck`,
  `lint:boundaries` conformes.
- Mutations (`mut-mc49.py`, worktree jetable de `475269f`, TMPDIR privé, 06:22:25Z → 06:23:40Z) : **14/14 détectées**.
- `check-overlaps --chantier K` (06:23:45Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `475269f`, environnement redirigé (06:23:53Z → 06:33:55Z) : **exit 0** ; vitest 253 fichiers
  réussis, 1 ignoré ; 2701 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Limites** : essais sous Linux, en root (propriétaire contrôlé par `chown` d'essai) ; Windows non essayé (limite
écrite) ; la fenêtre entre le dernier contrôle et le renommage reste ouverte à un acteur du même compte (limite ci-dessus).

**Fichiers** : `src/backend/content-store/store.ts`, `src/backend/modules/sync/station.ts`,
`tests/integration/sync-magasin-espace.test.ts`, `tests/integration/sync-historique-poste.test.ts`, cette fiche.

Script des mutations MC49 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC49 du magasin C5 (descripteur du temporaire, parents de confiance, alias, octets, messages).
Usage : TMPDIR=<dossier privé> python3 mut-mc49.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC49-K-1 temporaire non relu au dépôt', STO,
   "      requireOurTemp(tmp, got);\n      // Toujours", "      // Toujours", [T_MS]),
  ('MC49-K-1 temporaire non relu à l’écriture', STO,
   "      requireOurTemp(tmp, got);\n      fs.renameSync(tmp, target);\n      tmp = null;\n      // Après", "      fs.renameSync(tmp, target);\n      tmp = null;\n      // Après", [T_MS]),
  ('MC49-K-1 mode posé par chemin', STO,
   "    fchmodSync(fd, finalMode);", "    chmodSync(to, finalMode);", [T_MS]),
  ('MC49-K-2 contrôle des parents retiré', STO,
   "      requireTrustedAncestry(this.files);\n", "", [T_MS]),
  ('MC49-K-2 bit collant ignoré', STO,
   "    if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) throw", "    if ((st.mode & 0o022) !== 0) throw", [T_MS]),
  ('MC49-K-2 propriétaire non contrôlé', STO,
   "    if (st.uid !== uid && st.uid !== 0) throw", "    if (false) throw", [T_MS]),
  ('MC49-K-5 contrôle d’après renommage retiré', STO,
   "      if (!this.parentIsExpected(filesReal, dirs)) {\n        const placed", "      if (false) {\n        const placed", [T_MS]),
  ('MC49-C-1 magasin : casse seule', STO,
   "if (this.stationDirs.has(resolvedFilesSegment(parts[1]!))) throw", "if (this.stationDirs.has(parts[1]!.toLowerCase())) throw", [T_MS]),
  ('MC49-C-1 station.ts : casse seule', STA,
   "    if (!wanted.has(resolvedFilesSegment(name))) continue;", "    if (!wanted.has(name.toLowerCase())) continue;", [T_HP]),
  ('MC49-C-5 message 8.3 (magasin)', STO,
   "    if (isShortNameAlias(parts[1]!)) throw", "    if (false) throw", [T_MS]),
  ('MC49-C-5 message 8.3 (station.ts)', STA,
   "      if (isShortNameAlias(d)) throw", "      if (false) throw", [T_HP]),
  ('MC49-C-10 octets non bornés', STO,
   " || Buffer.byteLength(seg, 'utf8') > 255", "", [T_MS]),
  ('MC49-K-3 ENOTDIR brut', STO,
   "    if (code === 'ENOENT' || code === 'ENOTDIR') return null;", "    if (code === 'ENOENT') return null;", [T_MS]),
  ('MC49-K-7 message non échappé', STO,
   "  const s = JSON.stringify(segment).replace(INVISIBLE_OR_CONTROL,", "  const s = JSON.stringify(segment).replace(/(?!)/g,", [T_MS]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T07:26Z — LIV-20261004-0730-K reçu (lu à 07:26Z ; MC50 : relance MC49 levée sous réserves, non intégrée (MC50-C-1) ; relance MC50-C-1, K-1, K-2, BR-1, K-3 à K-6, C-2, C-3, CO-3 ; assemblage fusionné)

### 2026-10-04T07:56Z — Compte rendu MC50 (LIV-20261004-0730-K) : C-1, K-1 à K-6, BR-1, C-2, C-3, CO-3 ; mutations 21/21

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `08e8783` (puis `10a9320`) fusionné : `withoutInvisibleChars`
(coordination), `resolvedFilesSegment` idempotente. Relance MC49 levée sous réserves mais non intégrée (MC50-C-1).

**Fait** (choix R-42 de la coordination appliqués tels qu'écrits ; mes choix signalés) :
- **MC50-C-1** (`sync/station.ts`) : **retrait étroit** dans `removeStationData` : `normalize('NFC')` puis
  `toUpperCase().toLowerCase()`, sans NFKC ni retrait d'ignorables, de points ou d'espaces ; le magasin, lui, **refuse**
  toujours largement (`resolvedFilesSegment`, inchangé). Test (`sync-historique-poste`) : `Recordings`, `recordingſ`,
  `recordıngs` retirés ; `ｒｅｃｏｒｄｉｎｇｓ`, `ℝecordings`, `rec` U+00AD `ordings`, `recordings` U+FE0F,
  ` recordings` (et un dossier ordinaire) **gardés** dans l'état initial.
- **MC50-C-2** : déclaration non ASCII (`enregistrés`) : `Enregistrés`, `ENREGISTRÉS`, forme décomposée NFD retirés ;
  `enregistrés.` et la forme pleine chasse gardés.
- **MC50-K-1** (`content-store/store.ts`) : contrôle des **dossiers sûrs** appliqué au magasin et à `files/` (et leurs
  parents) pour `stage`, `materialize` et `cleanTemporaries`, et à **chaque** dossier traversé ou créé par
  `materialize` ; dossiers créés en 755 et magasin en 700 **quel que soit l'umask**. Tests : sous-dossier traversé en
  777 → refus, rien d'écrit ; magasin en 777 → dépôt et écriture refusés ; sous-dossier d'un autre `uid` (essai sous
  root) → refus ; umask 000 → `files/u0`, `files/u0/v0` en 755, `files/` en 755, magasin en 700.
- **MC50-K-2** (choix R-42 révisé de la coordination, qui remplace MC49-K-2) : contrôle par le chemin donné **et** par le
  chemin réel ; **jamais** de refus parce qu'un parent est un lien (test : espace ouvert par un parent lien, écriture
  admise) ; refus seulement d'un dossier inscriptible **par tous** sans bit collant, ou d'un autre compte que
  l'utilisateur et root ; écriture par le **groupe admise** (test : `files/` en 2775 admis). Message : le dossier en
  cause, chemin entier ou sa **fin** (au-delà de 120 caractères), jamais coupé au milieu (test du message exact).
  **Limite écrite** (code et fiche) : un acteur du même compte ou un membre du groupe d'un dossier inscriptible par le
  groupe peut encore détourner une écriture entre deux contrôles ; le retrait d'après renommage se fait par chemin et
  peut viser un homonyme, y compris par **réemploi du numéro d'inode** (observé sous Linux pendant l'écriture d'un test) ;
  sous Windows, contrôles de propriété absents.
- **MC50-BR-1** : `has` et `pathOf` passent par le même contrôle du magasin que `stage` et `materialize` : `files/` ou
  `files/.contents` lien ou fichier → `VALIDATION`, jamais un chemin rendu hors de l'espace (tests).
- **MC50-K-3** : la cible est relue **après** le renommage (`stage` et `materialize`) : notre fichier (`dev`/`ino`), sinon
  un lien est retiré (jamais sa cible) et l'appel refusé (test par crochet sur `renameSync`) ; un **lien rangé à
  l'empreinte est remplacé** par le dépôt (le renommage remplace le lien, jamais sa cible), le contenu n'est plus bloqué.
- **MC50-K-4** : tests : temporaire remplacé par un **lien dur** vers un fichier privé (refus par `dev`/`ino`, fichier
  privé intact) ; homonyme dehors **jamais retiré** (crochet sur `renameSync`) ; dépôt sous un `files/` lien sans magasin
  préalable (refus, rien créé dehors).
- **MC50-K-5** : `shown()` échappe aussi `\p{Default_Ignorable_Code_Point}` (U+00AD, U+2060, U+E0041 en `\u{e0041}`) et
  **tronque avant d'échapper** (60 points de code ; jamais un échappement coupé).
- **MC50-K-6** (choix R-42 de la coordination) : contenu rangé en **400**, sortie en 644 ou 444 en lecture seule ;
  `stage` **ouvre** la source (sans blocage : `O_NONBLOCK`) puis la décrit par `fstat` du descripteur (une FIFO est
  refusée sans attendre ; test avec un écrivain tardif de 2 s) ; `materialize` ouvre le contenu rangé sans suivre de lien
  (`O_NOFOLLOW`) ; `dev`/`ino` en `bigint`.
- **MC50-C-3** : segment de 255 octets UTF-8 admis et écrit (test). **MC50-CO-3** : `displayName` emploie
  `withoutInvisibleChars` (fonction du contrat) avant `portableFileName` ; `rapport` U+FE0F `.txt` → `rapport.txt`,
  `coo` U+00AD `pération.pdf` → `coopération.pdf`.
- Fiche : **K-21 répondue** (MC48, option (a)).

**Vérifié** :
- `sync-magasin-espace` (15 tests) et `sync-historique-poste` (8 tests) réussis (07:31Z, 07:43Z) ; `typecheck`,
  `lint:boundaries` conformes.
- Mutations (`mut-mc50.py`, TMPDIR privé) : premier passage sur `81b6e86` (07:32:25Z → 07:43:00Z) **18/21** : deux
  motifs mal indentés dans le script (« motif introuvable ») ; la mutation « source FIFO bloquante » a **bloqué** le
  processus de test (ouverture bloquante sans écrivain) : arrêté par son numéro de processus à 07:42Z, verdict
  « erreur » → test de la FIFO tenu par un écrivain tardif (`583321f`) ; rejouées sur `583321f` (07:43:24Z → 07:45:31Z) :
  **21/21 détectées**.
- `check-overlaps --chantier K` (07:45:39Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `583321f`, environnement redirigé (07:45:49Z → 07:55:59Z) : **exit 0** ; vitest 253 fichiers
  réussis, 1 ignoré ; 2707 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Reste** : MC50-CO-1 et le branchement de `ModuleContext.files` (coordination, après la levée de cette relance) ;
présence des contenus au point et avant le rejeu (tranche `sync` de K).

**Fichiers** : `src/backend/content-store/store.ts`, `src/backend/modules/sync/station.ts`,
`tests/integration/sync-magasin-espace.test.ts`, `tests/integration/sync-historique-poste.test.ts`, cette fiche.

Script des mutations MC50 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC50 (retrait étroit, dossiers sûrs, lectures, cible relue, modes, messages, noms).
Usage : TMPDIR=<dossier privé> python3 mut-mc50.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC50-C-1 retrait large rétabli (station.ts)', STA,
   "  const narrow = (name: string) => name.normalize('NFC').toUpperCase().toLowerCase();",
   "  const narrow = (name: string) => name.normalize('NFKC').replace(/[\\p{Default_Ignorable_Code_Point}]/gu, '').replace(/[. ]+$/, '').trim().toUpperCase().toLowerCase();", [T_HP]),
  ('MC50-C-1 sans NFC (station.ts)', STA,
   "name.normalize('NFC').toUpperCase().toLowerCase();", "name.toUpperCase().toLowerCase();", [T_HP]),
  ('MC50-K-1 sous-dossier non contrôlé', STO,
   "        requireRealDir(cur, `Le dossier ${shown(d)}`);\n        requireTrustedDir(cur);", "        requireRealDir(cur, `Le dossier ${shown(d)}`);", [T_MS]),
  ('MC50-K-1 dépôt sans contrôle des dossiers', STO,
   "      this.requireRoot(true);\n      requireTrustedAncestry(this.root);\n      tmp = this.tempPath();", "      this.requireRoot(true);\n      tmp = this.tempPath();", [T_MS]),
  ('MC50-K-1 dossiers créés selon l’umask', STO,
   "        if (!st) mkdirSync(cur, { mode: 0o755 });", "        if (!st) mkdirSync(cur);", [T_MS]),
  ('MC50-K-1 magasin créé selon l’umask', STO,
   "    if (!lstatOrNull(this.root)) mkdirSync(this.root, { mode: 0o700 });", "    if (!lstatOrNull(this.root)) mkdirSync(this.root);", [T_MS]),
  ('MC50-K-2 groupe refusé', STO,
   "  if ((st.mode & 0o002) !== 0 && (st.mode & 0o1000) === 0) throw", "  if ((st.mode & 0o022) !== 0 && (st.mode & 0o1000) === 0) throw", [T_MS]),
  ('MC50-K-2 bit collant ignoré', STO,
   "  if ((st.mode & 0o002) !== 0 && (st.mode & 0o1000) === 0) throw", "  if ((st.mode & 0o002) !== 0) throw", [T_MS]),
  ('MC50-K-2 propriétaire non contrôlé', STO,
   "  if (st.uid !== process.getuid() && st.uid !== 0) throw", "  if (false) throw", [T_MS]),
  ('MC50-K-2 lien parent refusé', STO,
   "  for (const start of [resolve(dir), realpathSync(dir)]) {",
   "  if (resolve(dir) !== realpathSync(dir)) throw new PosError('VALIDATION', 'Chemin de l’espace par un lien : écriture refusée.');\n  for (const start of [resolve(dir), realpathSync(dir)]) {", [T_MS]),
  ('MC50-K-2 message coupé au milieu', STO,
   "  return cps.length > 120 ? `…${escaped(cps.slice(-119).join(''))}` : escaped(path);", "  return cps.length > 40 ? `${escaped(cps.slice(0, 40).join(''))}…` : escaped(path);", [T_MS]),
  ('MC50-BR-1 lecture sans contrôle du magasin', STO,
   "    const path = this.contentPath(r.sha256);\n    this.requireRoot(false);\n    return this.present(path, r.size);", "    const path = this.contentPath(r.sha256);\n    return this.present(path, r.size);", [T_MS]),
  ('MC50-K-3 cible non relue après renommage', STO,
   "      requireOurPlaced(target, got);\n    } catch (e) {\n      if (tmp) removeQuietly(tmp);\n      throw fsError", "    } catch (e) {\n      if (tmp) removeQuietly(tmp);\n      throw fsError", [T_MS]),
  ('MC50-K-3 lien rangé bloquant', STO,
   "      if (existing && !existing.isSymbolicLink() && !existing.isFile()) throw", "      if (existing && !existing.isFile()) throw", [T_MS]),
  ('MC50-K-4 dev/ino du temporaire ignorés', STO,
   "  return !!st && !st.isSymbolicLink() && st.isFile() && st.dev === written.dev && st.ino === written.ino;", "  return !!st && !st.isSymbolicLink() && st.isFile();", [T_MS]),
  ('MC50-K-5 ignorables non échappés', STO,
   "\\p{Default_Ignorable_Code_Point}", "", [T_MS]),
  ('MC50-K-5 tronqué après échappement', STO,
   "  return cps.length > 60 ? `${escaped(cps.slice(0, 60).join(''))}…` : escaped(segment);", "  const e = escaped(segment);\n  return e.length > 80 ? `${e.slice(0, 77)}…` : e;", [T_MS]),
  ('MC50-K-6 rangé en 444', STO, "export const STORED_MODE = 0o400;", "export const STORED_MODE = 0o444;", [T_MS]),
  ('MC50-K-6 source FIFO bloquante', STO,
   "const READ_NONBLOCK = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);", "const READ_NONBLOCK = constants.O_RDONLY;", [T_MS]),
  ('MC50-C-3 limite à 254 octets', STO, "Buffer.byteLength(seg, 'utf8') > 255", "Buffer.byteLength(seg, 'utf8') > 254", [T_MS]),
  ('MC50-CO-3 liste propre au lieu du contrat', STO,
   "portableFileName(withoutInvisibleChars(name), 'fichier', 255)", "portableFileName(name.replace(/[\\u200b-\\u200f\\u202a-\\u202e]/g, ''), 'fichier', 255)", [T_MS]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T09:26Z — LIV-20261004-0930-K reçu (lu à 09:26Z ; MC51 : relance MC50 intégrée dans `20eb940` avec le branchement de `ModuleContext.files` (K-21) ; revues levées sous réserves ; relance MC51-K-1 (lien du chemin donné d’un autre compte), K-2, K-3, K-4, K-6, K-7, K-8, C-1 ; assemblage fusionné)

### 2026-10-04T09:40Z — Compte rendu MC51 (LIV-20261004-0930-K) : MC51-K-1 à K-4, K-6 à K-8, C-1 ; mutations 11/11

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `20eb940` (et livraison `4f263b0`) fusionné : `ModuleContext.files`
branché par la coordination (K-21), aucun module ne l'appelle encore. Relance MC50 intégrée, revues levées sous réserves.

**Fait** (`src/backend/content-store/store.ts`, choix R-42 de la coordination appliqués tels qu'écrits) :
- **MC51-K-1** (réserve, condition du premier appelant de `ctx.files`) : un **lien** du chemin donné doit appartenir à
  l'utilisateur ou à l'administrateur ; sinon refus « Lien … d’un autre compte dans le chemin de l’espace ». Les liens
  système de macOS et de Fedora Atomic (root) restent admis. Test (sous root) : lien de l'uid 4321 dans un dossier
  collant `1777` → dépôt et lecture refusés ; même lien rendu à root → admis.
- **MC51-K-2** : `has` et `pathOf` appliquent aussi le contrôle des dossiers sûrs (test : magasin 777 → refus).
- **MC51-K-3** : tests des quatre garde-fous signalés : M1 (espace désigné par un lien posé dans un dossier 777 sans bit
  collant → refus), M2 (chemin donné sûr, chemin réel sous un dossier 777 → refus), M3 (lectures sur un magasin non sûr
  → refus), M6 (`cleanTemporaries` sur un magasin 777 → refus).
- **MC51-K-4** : `stage` et `materialize` contrôlent les dossiers sûrs **avant** de créer `files/` et le magasin, puis de
  nouveau (test : espace 777 sans `files/` → refus, rien de créé).
- **MC51-K-6** : `stage` vérifie que le magasin est resté le **même vrai dossier** (chemin réel, aucun lien) juste avant
  et après le renommage ; sinon refus (et retrait de notre fichier s'il est arrivé ailleurs). Test : magasin déplacé et
  remplacé par un lien pendant une copie de 16 Mo → refus « Magasin des contenus remplacé pendant le dépôt : refusé. »,
  aucun contenu nouveau arrivé dehors.
- **MC51-K-7** : limite écrite (code et fiche) : disques NTFS montés sous Linux sans gestion des droits et `/mnt/c` de
  WSL (tout en 777) : toutes les écritures du magasin y sont refusées ; l'ouverture reste possible.
- **MC51-K-8** : `O_NOCTTY` à l'ouverture de la source ; socket (`ENXIO`) → « n’est pas un fichier » (test).
- **MC51-C-1** : déclarations en majuscules et forme décomposée (`ENREGISTRE` + U+0301 + `S`) dans les tests de
  `station.ts` (retrait étroit : formes composées et majuscules retirées) et du magasin (refus de
  `files/enregistrés/x.txt`).
- Informations lues : MC51-K-5, K-9 (parcours non root : les cas « autre propriétaire » ne s'exécutent que sous root,
  limite de l'essai), C-2, C-3, C-4. MC51-K-10 et C-5 : coordination (non faits par K).

**Vérifié** :
- `sync-magasin-espace` (17 tests) et `sync-historique-poste` (8 tests) réussis (09:28Z) ; `typecheck`,
  `lint:boundaries` conformes.
- Mutations (`mut-mc51.py`, worktree jetable de `21e6f7a`, TMPDIR privé, 09:28:40Z → 09:29:47Z) : **11/11 détectées**
  (dont M1, M2, M3, M6 du relecteur et ses mutations C-1 M1, M2).
- `check-overlaps --chantier K` (09:29:53Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` sur `21e6f7a`, environnement redirigé (09:30:04Z → 09:40:26Z) : **exit 0** ; vitest 253 fichiers
  réussis, 1 ignoré ; 2711 tests réussis, 34 ignorés ; Playwright 97 réussis, 1 ignoré.

**Limites** : essais sous Linux, en root (cas « autre compte » par `chown`/`lchown`) ; `O_NOCTTY` sans test (aucun
terminal de contrôle dans l'essai) ; Windows non essayé.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`,
`tests/integration/sync-historique-poste.test.ts`, cette fiche.

Script des mutations MC51 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC51 (liens d'un autre compte, chaînes donnée et réelle, lectures, nettoyage, création, magasin,
socket, déclarations NFD). Usage : TMPDIR=<dossier privé> python3 mut-mc51.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC51-K-1 lien d’un autre compte admis', STO,
   "    if (l.isSymbolicLink() && l.uid !== uid && l.uid !== 0) throw", "    if (false) throw", [T_MS]),
  ('MC51-K-3 (M1) chaîne du chemin donné retirée', STO,
   "  const chains = new Set<string>(lexical);", "  const chains = new Set<string>();", [T_MS]),
  ('MC51-K-3 (M2) chaîne du chemin réel retirée', STO,
   "  for (let cur = realpathSync(existing); ; ) {\n    chains.add(cur);", "  for (let cur = realpathSync(existing); false; ) {\n    chains.add(cur);", [T_MS]),
  ('MC51-K-2 (M3) has sans dossiers sûrs', STO,
   "    // Lectures soumises au même contrôle des dossiers sûrs que les écritures (revue MC51-K-2).\n    requireTrustedAncestry(this.root);\n", "", [T_MS]),
  ('MC51-K-2 pathOf sans dossiers sûrs', STO,
   "    this.requireRoot(false);\n    requireTrustedAncestry(this.root);\n    if (!this.present(path, r.size))", "    this.requireRoot(false);\n    if (!this.present(path, r.size))", [T_MS]),
  ('MC51-K-3 (M6) nettoyage sans dossiers sûrs', STO,
   "      if (!lstatOrNull(this.root)) return 0;\n      requireTrustedAncestry(this.root);", "      if (!lstatOrNull(this.root)) return 0;", [T_MS]),
  ('MC51-K-4 création avant contrôle', STO,
   "      // Dossiers sûrs contrôlés **avant** toute création (revue MC51-K-4), puis de nouveau une fois créés.\n      requireTrustedAncestry(this.root);\n      this.requireRoot(true);",
   "      this.requireRoot(true);", [T_MS]),
  ('MC51-K-6 magasin non relu avant renommage', STO,
   "      if (!this.rootIsExpected(rootReal)) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant le dépôt : refusé.');", "", [T_MS]),
  ('MC51-K-8 socket introuvable', STO,
   "      if ((e as { code?: string }).code === 'ENXIO') throw", "      if (false) throw", [T_MS]),
  ('MC51-C-1 (M1) magasin : casse seule à la déclaration', STO,
   "map((d) => resolvedFilesSegment(d)));", "map((d) => d.toLowerCase()));", [T_MS]),
  ('MC51-C-1 (M2) station.ts : casse seule à la déclaration', STA,
   "  const wanted = new Set(fileDirs.map(narrow));", "  const wanted = new Set(fileDirs.map((d) => d.toLowerCase()));", [T_HP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T10:20Z — LIV-20261004-1020-K reçu (lu à 10:20Z ; MC52 : relance MC51 intégrée dans `3094d95`, revues levées sous réserves ; relance MC52-K-1 (lien d’un autre compte pendant la résolution), K-2, K-3, K-4, K-5, C-1, C-3 ; assemblage fusionné)

### 2026-10-04T10:45Z — Compte rendu MC52 (LIV-20261004-1020-K) : MC52-K-1 à K-5, C-1, C-3 ; mutations 11/11

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `3094d95` (livraison `e8c5d62`) fusionné : relance MC51 intégrée,
revues levées sous réserves ; `ModuleContext.files` branché, aucun module ne l'appelle encore.

**Fait** (`src/backend/content-store/store.ts`, choix R-42 de la coordination appliqués tels qu'écrits) :
- **MC52-K-1** (réserve, condition du premier appelant de `ctx.files`) : le chemin du magasin est **résolu pas à pas**
  (`lstat` puis `readlink` à chaque élément, cible absolue repartie de la racine, cible relative depuis le dossier du
  lien, `..` sur le chemin réel) ; le propriétaire de **chaque lien rencontré pendant la résolution** est contrôlé
  (utilisateur ou root), et chaque vrai dossier traversé passe le contrôle des dossiers sûrs (chemin donné **et** chemin
  réel couverts par la même marche) ; au-delà de 40 liens enchaînés : refus (boucle de liens : refus borné, test).
  Tests (sous root) : lien de l'uid 4321 dans un dossier collant, atteint directement, puis caché derrière un lien de
  root à cible **absolue**, à cible **relative** et par une **chaîne** (`chaine` → `relatif` → lien de l'autre compte) :
  dépôt, `has`, `pathOf` et `materialize` refusés, rien d'écrit ; même lien rendu à root : admis par les quatre chemins.
- **MC52-K-3** : un espace désigné par un **lien sans cible** : `has` faux, `pathOf` et `materialize` `NOT_FOUND`
  « Contenu absent du magasin de l’espace ("a.txt"). », `stage` `NOT_FOUND` « Dossier de l’espace introuvable (lien
  sans cible ?) : rien n’est écrit. » ; la cible absente n'est jamais créée ; `files/` lien sans cible → `VALIDATION`
  (lien). `materialize` cherche le contenu **dans** son bloc protégé ; les lectures rendent toute erreur au contrat
  (`fsError`) ; le chemin est contrôlé **avant** tout `lstat` du magasin (une boucle de liens rendait `ELOOP` brut).
- **MC52-K-5** : un refus de **lecture** (`has`, `pathOf`) dit « accès refusé (un autre compte pourrait substituer le
  contenu) », jamais « écriture refusée » (tests : magasin 777, lien d'un autre compte) ; `materialize` reste contrôlé
  comme une écriture.
- **MC52-K-2** (= C-2) : socket créé par un **processus enfant** sous un chemin **relatif** (`cwd` = dossier de la
  source) : l'essai ne dépend plus de la longueur de `TMPDIR` (il échouait avec le `TMPDIR` de ce poste, 107 octets
  dépassés) ; le cas MC51-C-1 (déclaration en majuscules et forme décomposée) a son propre `it`.
- **MC52-K-4** : tests des garde-fous dont les mutations survivaient : **M1** liens de root admis (cible relative et
  absolue) pour un utilisateur ordinaire, `getuid` simulé (4321) ; **M4** magasin déplacé et remplacé par un lien juste
  après le renommage (crochet sur `renameSync`) : refus « … contenu retiré, refusé. », contenu retiré du magasin déplacé,
  ancien contenu gardé ; **M5** `files/` (parent du magasin) remplacé par un lien pendant une copie de 16 Mo : le magasin
  reste un vrai dossier, seul son chemin réel change → refus, aucun contenu nouveau arrivé ; **M8** `files/` rendu
  inscriptible par tous juste après sa création (crochet sur `mkdirSync`, désormais appelé par `fs.mkdirSync`) : le
  second contrôle refuse, rien de rangé. **M7** (`O_NOCTTY`) : limite déclarée (code et fiche), sans test.
- **MC52-C-1** : `files/.contents` lien vers un magasin extérieur qui contient le contenu : `has` et `pathOf` refusés
  (`VALIDATION`, « est un lien »), jamais lu par le lien.
- **MC52-C-3** : les cas « autre compte » (MC49-K-2, MC50-K-1, MC51-K-1, MC52-K-1) et M1 sont dans des `it.skipIf` :
  **sautés** et comptés comme tels hors root, jamais réussis sans contrôle.
- MC52-K-6 : information lue.

**Vérifié** :
- `sync-magasin-espace` (27 tests) et `sync-historique-poste` (8 tests) réussis (10:26Z) ; `typecheck` conforme.
- Mutations (`mut-mc52.py`, worktree jetable de `2c5e55e`, TMPDIR privé, 10:27:12Z → 10:28:25Z) : **11/11 détectées**
  (dont M1, M4, M5, M8 du relecteur ; liens cachés résolus d'un coup par `realpath` ; lien sans cible en `ENOENT` brut ;
  « écriture refusée » pour une lecture). La boucle de liens n'est pas mutée (sans la borne, la marche ne s'arrête
  pas : le test bloquerait le processus).
- `check-overlaps --chantier K` (10:28:31Z, rejoué à 10:35:41Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (10:35:11Z → 10:45:21Z, sur `2c5e55e`) : réussi — vitest 253 fichiers réussis, 1 sauté ; 2 727 tests
  réussis, 34 sautés ; Playwright 97 réussis, 1 sauté. Un premier passage (10:28:36Z → 10:34:47Z) avec `TMPDIR` long
  (dossier de session) : vitest entièrement réussi, mais Electron n'a pas démarré (94 parcours en échec au lancement) ;
  rejoué sans `TMPDIR` imposé, `scripts/run-e2e.mjs` créant son propre dossier temporaire privé (comme aux passes
  précédentes).

**Limites** : essais sous Linux, en root (cas « autre compte » par `chown`/`lchown`, sautés hors root) ; `O_NOCTTY`
sans test ; Windows non essayé ; les limites de course écrites (même compte, groupe, réemploi d'inode) demeurent.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC52 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC52 (liens résolus pas à pas, liens de root, lien sans cible, accès refusé, magasin relu,
chemin réel, second contrôle, magasin lien). Usage : TMPDIR=<dossier privé> python3 mut-mc52.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC52-K-1 propriétaire des liens non contrôlé', STO,
   "      if (l.uid !== uid && l.uid !== 0) throw", "      if (false) throw", [T_MS]),
  ('MC52-K-1 liens cachés derrière un lien non contrôlés (realpath d’un coup)', STO,
   "      const target = readlinkSync(next);", "      const target = realpathSync(next);", [T_MS]),
  ('MC52-K-4 (M1) liens de root refusés', STO,
   "      if (l.uid !== uid && l.uid !== 0) throw", "      if (l.uid !== uid) throw", [T_MS]),
  ('MC52-K-3 lien sans cible : ENOENT brut à la résolution', STO,
   "    if (!l) return;", "    if (!l) {\n      realpathSync(next);\n      return;\n    }", [T_MS]),
  ('MC52-K-3 dossier de l’espace absent : message brut au dépôt', STO,
   "      if ((e as { code?: string }).code === 'ENOENT') throw", "      if (false) throw", [T_MS]),
  ('MC52-K-5 lecture refusée « écriture refusée »', STO,
   "    return this.located(validRef(ref), 'read') !== null;", "    return this.located(validRef(ref), 'write') !== null;", [T_MS]),
  ('MC52-K-4 (M4) magasin non relu après le renommage', STO,
   "      if (!this.rootIsExpected(rootReal)) {\n        if (isOurs(lstatBig(target), got)) unlinkSync(target);\n        throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.');\n      }\n", "", [T_MS]),
  ('MC52-K-4 (M5) chemin réel du magasin non comparé', STO,
   " && realpathSync(this.root) === rootReal;", ";", [T_MS]),
  ('MC52-K-4 (M8) second contrôle du dépôt retiré', STO,
   "      this.requireRoot(true);\n      requireTrustedAncestry(this.root);\n      const rootReal", "      this.requireRoot(true);\n      const rootReal", [T_MS]),
  ('MC52-C-1 lectures sans contrôle du magasin (lien admis)', STO,
   "      requireTrustedAncestry(this.root, purpose);\n      this.requireRoot(false);\n", "      requireTrustedAncestry(this.root, purpose);\n", [T_MS]),
  ('MC52-K-1 dossiers traversés non contrôlés', STO,
   "    real = next;\n    requireTrustedDir(real, purpose);", "    real = next;", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T11:22Z — LIV-20261004-1125-K reçu (lu à 11:22Z ; MC53 : relance MC52 intégrée dans `ee81618`, revues levées (sous réserves pour la marche) ; relance MC53-L-1, L-2 (réserves), K-1 à K-5, L-3, L-4, L-8, facultatifs K-6, L-7 ; assemblage fusionné)

### 2026-10-04T11:45Z — Compte rendu MC53 (LIV-20261004-1125-K) : MC53-L-1, L-2 (réserves), K-1 à K-6, L-3, L-4, L-7, L-8 ; mutations 13/13 en root et hors root

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `ee81618` fusionné (simple avance) : relance MC52 intégrée, revues
levées (`…-MC53-K.md`) et levée sous réserves (`…-MC53-K-liens.md`) ; `files/` restauré en 0o755 (MC52-CO-1,
coordination). Aucun module n'appelle encore `ctx.files`.

**Fait** (`src/backend/content-store/store.ts`, choix R-42 de la coordination appliqués tels qu'écrits) :
- **MC53-L-1** (réserve) : la marche **rend** son résultat (chemin réel atteint ; élément du chemin donné où elle s'est
  arrêtée ; arrêt dans la cible d'un lien ou non). Marche **incomplète** : aucune lecture par le chemin donné — `has`
  faux, `pathOf` et `materialize` `NOT_FOUND` ; `stage` rend `NOT_FOUND` si l'élément absent est le dossier de l'espace
  ou un parent, sinon crée `files/` (755) et `files/.contents` (700) **par le chemin réel** rendu par la marche, puis
  remarche (complète exigée). Le nettoyage rend 0 sur une marche incomplète. Tests : course (root) — le dossier d'un
  autre compte (uid 4321, contenu substitué) bascule par renommages dans un dossier collant à la place de l'espace
  absent, 1 000 `pathOf` + 1 000 `has` par le chemin direct et autant par un lien de l'utilisateur : **0 admis**
  (refus et absences tous deux observés) ; espace absent : rien lu ni créé ; espace atteint par un lien sans `files/` :
  `mkdirSync` appelé exactement sur `realpath(espace)/files` et `…/files/.contents` (crochet).
- **MC53-L-2** (réserve) : cible lue en octets (`readlinkSync(…, { encoding: 'buffer' })`) ; si le décodage UTF-8 ne
  rend pas les mêmes octets : `VALIDATION` « Lien … : nom de lien illisible (cible hors UTF-8), accès refusé » (ou
  « écriture refusée »). Test : lien vers `caf\xe9` → `has`, `pathOf`, `stage`, `materialize` refusés, rien écrit.
- **MC53-K-2** : hors Windows, `stage` prend le chemin réel du magasin **rendu par la marche**, `materialize` celui de
  `files/` (parent du magasin dans la marche), et les gardes (`rootIsExpected`, `parentIsExpected`) comparent
  `realpathSync.native` ; Windows inchangé (`realpathSync`). Test : `remonte` → `detour/../espace` (`detour` → la
  source ; leurre vide `mes/espace` au chemin logique) : `realpathSync.native` = l'espace, `has` vrai, dépôt et écriture
  admis dans le vrai espace, leurre intact, garde M5 toujours effective par ce chemin.
- **MC53-L-3, K-1** : test hors root (`getuid` simulé pour le **premier** appel, celui de la marche ; les dossiers
  restent comparés au vrai compte) : `/proc/self/root<espace>` admis, puis `/proc/self` (lien de root) admis et
  `/proc/<pid>/root` (lien du compte courant) refusé « d’un autre compte … accès refusé » ; chaîne de 40 liens
  admise, 41 refusée ; `..` physique (test K-2, partout) ; cas `remonte → detour/../espace` à travers le lien d'un
  autre compte ajouté au test root (refus des quatre opérations ; rendu à root : admis).
- **MC53-K-3** : message de `pathOf` refusé vérifié (« accès refusé », jamais « écriture »).
- **MC53-K-4** : composant de 300 octets : `PosError` pour `has`, `pathOf`, `materialize`, `stage`, nettoyage.
- **MC53-K-5** : « autre compte » retiré des titres des deux tests non sautés.
- **MC53-L-4** : `EACCES`/`EPERM` → `VALIDATION` « accès refusé par le système (droits d’un dossier du chemin) »,
  `ENAMETOOLONG` → « nom ou chemin trop long pour le système » (tests de `fsError`) ; libellé de `located` selon l'usage
  (« Écriture du fichier » pour `materialize`) ; « Dossier de l’espace introuvable (déplacé, retiré, ou lien sans
  cible) : rien n’est lu ni écrit. » quand l'espace entier manque (`pathOf`, `materialize`, `stage`).
- **MC53-L-8** : limites écrites complétées (en-tête du magasin) : CIFS `dir_mode=0777`, NFSv4 `nobody`, sous-dossier
  de groupe créé par un collègue, lien posé par un compte de service, [hypothèse] FAT/exFAT sous macOS ; lectures
  comprises.
- Facultatifs faits : **MC53-K-6** (nettoyage : marche avant `requireRoot`, boucle → `VALIDATION`, test), **MC53-L-7**
  (le `lstat` de la marche est passé à `requireTrustedDir` : un appel système de moins par dossier).
- Informations lues : MC53-K-7, K-8, L-5, L-6, L-9, L-10.

**Vérifié** :
- Root : `sync-magasin-espace` (33 tests : 32 réussis, 1 sauté — le test hors root), `sync-historique-poste` (8),
  `contrat-c5` : 57 réussis, 1 sauté (11:29:39Z) ; après l'ajout du test du crochet (`264767b`), fichier seul : 32
  réussis, 1 sauté (11:30Z) ; `typecheck`,
  `lint:boundaries` conformes.
- **Hors root** (uid 4321 sans privilège : `setpriv` dans un espace de montage privé, tmpfs `/mnt`, vitest
  `--no-cache --configLoader runner`, 11:29:12Z) : 37 réussis, **4 sautés** (les quatre tests « (root) »), 41.
- Mutations (`mut-mc53.py`, worktree jetable de `264767b`, TMPDIR privé) : root 11:31:22Z → 11:32:59Z **13/13
  détectées** ; **hors root** (`MUT_UID=4321`, même script, 11:33:06Z → 11:34:21Z) **13/13 détectées**, dont L-M2
  (`..` ignoré) et L-M3 (premier lien seulement), qui survivaient hors root, et L-M5 (refus dès 40 liens).
- `check-overlaps --chantier K` (11:34:26Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (11:34:34Z → 11:45:02Z, sur `264767b`, `TMPDIR` laissé à `scripts/run-e2e.mjs`, qui crée son
  dossier privé) : réussi — vitest 253 fichiers réussis, 1 sauté ; 2 733 tests réussis, 35 sautés (le test hors root
  compte parmi les sautés en root) ; Playwright 97 réussis, 1 sauté.

**Limites** : Linux seulement (Windows et macOS non essayés) ; la course L-1 est essayée en root (bascule par un
processus root d'un dossier qui appartient à l'uid 4321 : le dossier d'essai, privé, n'est pas accessible à un autre
compte) ; le test hors root du propriétaire des liens s'appuie sur `/proc/self/root` (Linux) ; `O_NOCTTY` sans test ;
limites de course du même compte et du groupe inchangées.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC53 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire (hors root : `unshare -m`,
tmpfs sur `/mnt`, `TMPDIR=/mnt/mt MUT_UID=4321`) :

```python
#!/usr/bin/env python3
"""Mutations des suites MC53 (marche incomplète, cible hors UTF-8, `..` physique, propriétaire de chaque lien, borne
des liens, chemin réel du noyau, messages). Usage : TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc53.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC53-L-1 marche incomplète : lecture par le chemin donné', STO,
   "      if (workspaceMissing(walk)) return { path: null, workspaceMissing: true, walk };\n      // `files/` ou le magasin : vrais dossiers (un lien sans cible y est refusé comme lien) ; marche incomplète : absent.\n      this.requireRoot(false);\n      if (walk && walk.stoppedAt !== null) return { path: null, workspaceMissing: false, walk };\n",
   "      this.requireRoot(false);\n", [T_MS]),
  ('MC53-L-1 files/ et magasin créés par le chemin donné', STO,
   "      this.requireRoot(true, before);", "      this.requireRoot(true);", [T_MS]),
  ('MC53-L-4 espace absent au dépôt : message du magasin disparu', STO,
   "      if (workspaceMissing(before)) throw", "      if (false) throw", [T_MS]),
  ('MC53-L-2 cible hors UTF-8 admise (décodage avec perte)', STO,
   "      if (!Buffer.from(target, 'utf8').equals(raw)) throw", "      if (false) throw", [T_MS]),
  ('MC53-L-3 (L-M2) `..` ignoré', STO,
   "    if (part === '..') {\n      real = dirname(real);\n      continue;\n    }", "    if (part === '..') continue;", [T_MS]),
  ('MC53-L-3 (L-M3) propriétaire du premier lien seulement', STO,
   "      if (l.uid !== uid && l.uid !== 0) throw", "      if (links === 0 && l.uid !== uid && l.uid !== 0) throw", [T_MS]),
  ('MC53-L-3 (L-M5) refus dès 40 liens', STO,
   "      if (links > MAX_LINKS) throw", "      if (links >= MAX_LINKS) throw", [T_MS]),
  ('MC53-K-2 realpathSync en version JS (`..` logique)', STO,
   "realpathSync(path) : realpathSync.native(path);", "realpathSync(path) : realpathSync(path);", [T_MS]),
  ('MC53-K-2 chemin réel du dépôt non pris de la marche', STO,
   "      const rootReal = after ? after.real : realPathOf(this.root);", "      const rootReal = realpathSync(this.root);", [T_MS]),
  ('MC53-K-3 (MH) pathOf contrôlé comme une écriture', STO,
   "    const found = this.located(r, 'read');", "    const found = this.located(r, 'write');", [T_MS]),
  ('MC53-K-4 (MG) lectures : erreur Node brute', STO,
   "      throw fsError(e, purpose === 'read' ? 'Lecture du magasin des contenus' : 'Écriture du fichier');", "      throw e;", [T_MS]),
  ('MC53-K-6 nettoyage : magasin relu avant la marche', STO,
   "      const walk = requireTrustedAncestry(this.root);\n      if (workspaceMissing(walk)) return 0;\n      this.requireRoot(false);",
   "      this.requireRoot(false);\n      const walk = requireTrustedAncestry(this.root);\n      if (workspaceMissing(walk)) return 0;", [T_MS]),
  ('MC53-L-4 EACCES brut', STO,
   "  if (code === 'EACCES' || code === 'EPERM') return", "  if (false) return", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T12:35Z — LIV-20261004-1235-K reçu (lu à 12:35Z ; MC54 : relance MC53 intégrée dans `b280110`, revues levées sous réserves ; relance MC54-L-1, K-1 = L-2 (réserves), L-3, L-4, L-5, L-8, facultatif K-2 ; assemblage fusionné)

### 2026-10-04T12:57Z — Compte rendu MC54 (LIV-20261004-1235-K) : MC54-L-1, K-1 = L-2 (réserves), L-3, L-4, L-5, L-8, K-2 ; mutations 11/11 en root, 10/11 hors root

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `b280110` fusionné (simple avance ; contrat de `FilesPort` précisé par la
coordination, `3bf773b`). Relance MC53 intégrée, revues levées sous réserves. Aucun module n'appelle encore `ctx.files`.

**Fait** (`src/backend/content-store/store.ts`, choix R-42 de la coordination appliqués tels qu'écrits) :
- **MC54-L-1** (réserve) : les gardes de `stage` et `materialize` comparent l'**identité** des dossiers (`dev`, `ino`
  en `bigint` et nature, par `lstat` sans suivi), jamais des chaînes de chemin : chaîne gardée du dépôt = dossier de
  l'espace (éventuellement un lien), `files/`, magasin ; de l'écriture = espace, `files/`, puis chaque parent de la cible
  relevé au moment où il est contrôlé ou créé ; relue juste avant et après le renommage. `realpathSync` n'est plus
  employé par le magasin. Tests : `realpathSync.native` simulé qui rend les noms du disque (casse changée, forme NFD) →
  dépôt et écriture dans `files/Réunions/…` admis ; nouveau cas que la comparaison de chaînes ne voyait pas : magasin
  remplacé par un **autre vrai dossier** au même chemin pendant une copie → refus « Magasin des contenus remplacé pendant
  le dépôt », rien dans le nouveau dossier. Gardes M4, M5, MC48 (parent remplacé par un lien), MC53-K-2 (`..` physique)
  toujours vérifiées.
- **MC54-K-1 = MC54-L-2** (réserve) : test de course root : espace en 1777 sans `files/`, `files/` de l'uid 4321
  (contenu substitué) basculé par renommages → 2 000 `pathOf` + 2 000 `has` : **0 admis** (refus et absences observés).
- **MC54-L-3** : la marche prend `uid` en paramètre (compte dont les liens sont admis ; `process.getuid()` par défaut,
  lu une fois ; dossiers toujours comparés au compte du processus) et est exportée pour l'essai. Test hors root par
  `uid` explicite (plus de `mockReturnValueOnce`), sauté si `/proc/self` n'est pas un lien de root (espace de noms
  utilisateur) ; variante root : lien de l'uid 4321 admis par une marche pour 4321, refusé par défaut.
- **MC54-L-4** : limite écrite (en-tête) étendue : groupe **ou ACL nommée** (Linux : masque dans les bits du groupe ;
  macOS : invisible dans le mode), écriture détournée **ou lecture substituée** (2 à 4 sur 2 000 mesurés par le relecteur).
- **MC54-L-5** : `EROFS` → « système de fichiers en lecture seule » ; `EPERM`/`EBUSY` → « opération refusée par le
  système (fichier ou dossier peut-être ouvert par un autre programme, ou droits insuffisants) », distinct d'`EACCES` ;
  fichier ordinaire à la place du dossier de l'espace → `VALIDATION` « Le chemin de l’espace mène à un fichier, pas à
  un dossier » (`pathOf`, `materialize`, `stage` ; `has` faux) ; sous Windows (marche éteinte), « Dossier de l’espace
  introuvable » par un `lstat` de l'espace [non essayé sous Windows].
- **MC54-L-8** : commentaires corrigés : dossiers créés « au plus » en 755 (`files/`, parents) et 700 (magasin), l'umask
  s'applique.
- **MC54-K-2** (facultatif) : chaîne dont le **deuxième** lien a une cible hors UTF-8 → refus nommant ce lien.
- MC54-K-4 : commentaire de `located` complété (deux `lstat` sans suivi, aucune lecture de contenu). Informations lues :
  MC54-K-3, K-5, K-6, K-7, L-6, L-7, L-9, L-10.

**Vérifié** :
- Root : `sync-magasin-espace` (38 tests : 37 réussis, 1 sauté — le test hors root), `sync-historique-poste` (8),
  `contrat-c5` : **62 réussis, 1 sauté** (12:42:59Z) ; `typecheck` conforme.
- Hors root (uid 4321 sans privilège, `setpriv`, espace de montage privé, 12:46Z) : **40 réussis, 6 sautés** (les six
  tests « (root) »), le test hors root MC53-L-3/MC54-L-3 exécuté et réussi.
- Mutations (`mut-mc54.py`, worktree jetable, TMPDIR privé) : root sur `de5b40c` (12:43:11Z → 12:44:41Z) **11/11
  détectées** — un premier passage sur `cba4cba` (12:41:04Z → 12:42:35Z) donnait 10/11 : « liens comparés au compte du
  processus » survivait en root (test hors root sauté) → test root du paramètre `uid` ajouté (`de5b40c`) ; hors root
  (`MUT_UID=4321`, 12:44:49Z → 12:45:57Z) **10/11** : « marche arrêtée à `files/` : lecture » **non détectée** hors
  root, son test de course exige un autre compte (root) ; détectée en root.
- `check-overlaps --chantier K` (12:46:11Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (12:46:19Z → 12:57:07Z, sur `de5b40c`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2 738 tests réussis, 35 sautés ; Playwright 97 réussis, 1 sauté.

**Limites** : Linux seulement ; macOS simulé (`realpathSync.native` remplacé), jamais exécuté ; Windows : identités par
`lstat` (numéro de fichier NTFS) non essayées, sur FAT l'identité peut être nulle (la garde ne voit alors que la nature
lien/dossier) ; courses L-1/L-2 essayées en root seulement ; limites de course du même compte, du groupe et des ACL
inchangées (écrites).

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC54 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire (hors root : `unshare -m`,
tmpfs sur `/mnt`, `TMPDIR=/mnt/mt MUT_UID=4321`) :

```python
#!/usr/bin/env python3
"""Mutations des suites MC54 (gardes par identité des dossiers, marche arrêtée à files/, uid de la marche, messages,
chaîne hors UTF-8). Usage : TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc54.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC54-L-1 garde du dépôt par chaîne de chemin (chemin réel du noyau contre la marche, état 3cb7bfe)', STO,
   "      const storeIds = this.identsOf(this.storeChain());",
   "      const storeIds = this.identsOf(this.storeChain());\n      if (after && fs.realpathSync.native(this.root) !== after.real) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant le dépôt : refusé.');", [T_MS]),
  ('MC54-L-1 identité ignorée (nature seule comparée)', STO,
   "      return !!now && now.dev === was.dev && now.ino === was.ino && now.dir === was.dir;", "      return !!now && now.dir === was.dir;", [T_MS]),
  ('MC54-L-1 parents de la cible hors de la chaîne gardée', STO,
   "        chain.push(cur);\n        ids.push(...this.identsOf([this.files, cur]).slice(1));\n", "", [T_MS]),
  ('MC54-K-1 = L-2 marche arrêtée à files/ : lecture par le chemin donné', STO,
   "      if (walk && walk.stoppedAt !== null) return { path: null, workspace: null };\n", "", [T_MS]),
  ('MC54-L-3 liens comparés au compte du processus, pas au paramètre', STO,
   "      if (l.uid !== uid && l.uid !== 0) throw", "      if (l.uid !== process.getuid!() && l.uid !== 0) throw", [T_MS]),
  ('MC54-L-5 fichier à la place de l’espace dit « introuvable »', STO,
   "  return w?.notDir ? new PosError('VALIDATION', WORKSPACE_NOT_DIR) :", "  return false ? new PosError('VALIDATION', WORKSPACE_NOT_DIR) :", [T_MS]),
  ('MC54-L-5 EROFS brut', STO,
   "  if (code === 'EROFS') return", "  if (false) return", [T_MS]),
  ('MC54-L-5 EPERM confondu avec EACCES', STO,
   "  if (code === 'EPERM' || code === 'EBUSY') return new PosError('VALIDATION', `${what} : opération refusée par le système (fichier ou dossier peut-être ouvert par un autre programme, ou droits insuffisants).`);",
   "  if (code === 'EPERM' || code === 'EBUSY') return new PosError('VALIDATION', `${what} : accès refusé par le système (droits d’un dossier du chemin).`);", [T_MS]),
  ('MC54-K-2 contrôle UTF-8 du premier lien seulement', STO,
   "      if (!Buffer.from(target, 'utf8').equals(raw)) throw", "      if (links === 1 && !Buffer.from(target, 'utf8').equals(raw)) throw", [T_MS]),
  ('MC53-L-3 (L-M3) propriétaire du premier lien seulement (rejouée)', STO,
   "      if (l.uid !== uid && l.uid !== 0) throw", "      if (links === 0 && l.uid !== uid && l.uid !== 0) throw", [T_MS]),
  ('MC53-L-1 marche incomplète au-dessus de files/ : lecture (rejouée)', STO,
   "      if (workspaceMissing(walk)) return { path: null, workspace: workspaceError(walk) };\n", "", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T13:31Z — LIV-20261004-1335-K reçu (lu à 13:31Z ; recette Windows du propriétaire sur `54f961c` : RW-K-1 (attente du parcours `sync-move-leave` selon le coffre, et justesse de « aucun nœud à détacher »), RW-K-2 (`EPERM` au nettoyage de `sync-relance-lk3` : ressource non fermée) ; MC54 déjà poussé (`f2b94f2`) ; assemblage fusionné)

### 2026-10-04T13:49Z — Compte rendu recette Windows (LIV-20261004-1335-K) : RW-K-1 (défaut du produit corrigé, attente selon le coffre), RW-K-2 (ressource non fermée trouvée et fermée) ; mutations 3/3

**UC** : synchronisation C7 (e) (sortie de ce poste), tests du point. Assemblage `83e6c36` fusionné (rapport et tri de
la recette Windows du propriétaire). Rien n'a pu être exécuté sous Windows ici : corrections faites d'après le constat et
la cause, non-régression prouvée sous Linux ; ce qui reste à vérifier sous Windows est listé plus bas.

**RW-K-1** (`tests/e2e/sync-move-leave.spec.ts:136`) :
- **Cause établie** : l'inscription du second poste B est faite par le test dans un coffre **en mémoire** ; l'application
  ouvre ensuite l'espace de B avec **son** coffre. Sous Linux sans trousseau, ce coffre est indisponible (état
  `unavailable`) ; sous Windows (DPAPI), il est **lisible mais ne contient pas** le nœud (état `not-registered`). La
  sortie disait alors « aucun nœud à détacher ».
- **Juste ou non** : **faux**. L'espace a été inscrit au point (`token_account`, écrit par `register`), le nœud de B
  existe au point et **n'est pas détaché** par cette sortie. C'est un **défaut du produit**, pas seulement une attente
  de test : il touche tout poste dont le coffre a perdu le nœud (coffre réinitialisé, espace copié dans le même dossier
  depuis un autre poste, réinstallation).
- **Correction** (`src/backend/modules/sync/service.ts`, `leave`) : coffre lisible sans nœud **et** espace inscrit →
  « nœud de ce poste absent du coffre de ce poste alors que l’espace a été inscrit au point : non détaché au point ; son
  administrateur peut révoquer le jeton de ce compte ». Le nœud n'est jamais déduit de l'espace (A3L-2) : seul le
  message en dépend. Espace jamais inscrit : « aucun nœud à détacher » (juste, inchangé).
- **Tests** : intégration (`sync-move-leave.test.ts`) — espace inscrit rouvert avec un coffre lisible et vide : état
  `not-registered`, message exact, nœud toujours au point ; espace d'équipe jamais inscrit : « aucun nœud à détacher ».
  e2e : l'état du nœud est lu par l'application (`sync.status`, son propre coffre) avant la sortie et choisit
  l'attente (`unavailable` : « illisible ici » ; `not-registered` : « absent du coffre … non détaché ») ; les deux
  branches refusent « aucun nœud à détacher ». Aucune attente affaiblie.

**RW-K-2** (`tests/integration/sync-relance-lk3.test.ts`, `EPERM` au retrait du dossier d'essai) :
- **Cause trouvée** : le test « contrat seul de la vague 7 » ouvrait une `PointAuthority` hors serveur (pour lire
  `pointId`) sans la fermer ; son magasin des contenus, la base SQLite `point/contenus-du-point.sqlite`, restait ouvert
  jusqu'à la fin du fichier (sous Windows, un fichier ouvert ne peut pas être retiré). Les autorités servies sont
  fermées par la fermeture de leur serveur (`server.on('close')`).
- **Correction** : autorité fermée dans un `finally`. **Preuve sous Linux** : contrôle ajouté au nettoyage du fichier
  (`afterEach`) — aucun descripteur du processus ne doit rester ouvert sous le dossier d'essai (`/proc/self/fd`) ;
  avant la correction il échoue exactement sur ce test (13:34:47Z), après il passe (13:35:27Z). Relevé ponctuel non
  versionné sur les **32** fichiers `tests/integration/sync*` et `access*` (même contrôle par un fichier de
  préparation) : aucun autre descripteur resté ouvert ; le relevé, rejoué sur un worktree de l'état d'avant, voit bien la
  fuite (`contenus-du-point.sqlite (deleted)`, encore ouverte pendant les tests suivants du fichier).

**Vérifié** :
- `sync-move-leave` (intégration, 11 tests) et `sync-relance-lk3` (34) : 45 réussis (13:35:27Z) ; e2e
  `sync-move-leave.spec.ts` réussi sous Linux, branche « coffre indisponible » (13:33:49Z → 13:34:05Z) ; `typecheck`
  conforme.
- Mutations (`mut-rw.py`, worktree jetable de `811f775`, TMPDIR privé, 13:38:08Z → 13:38:45Z) : **3/3 détectées**
  (message « aucun nœud » rétabli ; marque d'inscription ignorée ; autorité non fermée — par le contrôle des
  descripteurs).
- `check-overlaps --chantier K` (13:38:49Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (13:38:58Z → 13:49:19Z, sur `811f775`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2 740 tests réussis, 35 sautés ; Playwright 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (propriétaire) : `node scripts/run-e2e.mjs tests/e2e/sync-move-leave.spec.ts`
(branche « coffre lisible », attendu « absent du coffre … non détaché au point ») ; `npx vitest run
tests/integration/sync-relance-lk3.test.ts` (plus d'`EPERM` au nettoyage ; le contrôle des descripteurs ne s'exécute que
sous Linux). Les autres écarts de la recette (`point-package`, `save-dialog-export-target`, `extensions-*`) ne sont pas
attribués à K.

**Fichiers** : `src/backend/modules/sync/service.ts`, `tests/integration/sync-move-leave.test.ts`,
`tests/e2e/sync-move-leave.spec.ts`, `tests/integration/sync-relance-lk3.test.ts`, cette fiche.

Script des mutations — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations de la recette Windows (RW-K-1 : message de sortie selon le coffre et l'inscription ; RW-K-2 : autorité
fermée). Usage : TMPDIR=<dossier privé> python3 mut-rw.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
T_L3 = 'tests/integration/sync-relance-lk3.test.ts'
MUTS = [
  ('RW-K-1 nœud absent du coffre d’un espace inscrit dit « aucun nœud »', SVC,
   "    const registeredHere = node.state === 'not-registered' && this.stateGet('token_account') !== null;", "    const registeredHere = false;", [T_ML]),
  ('RW-K-1 inscription supposée sans marque (tout « non-registered » dit non détaché)', SVC,
   "    const registeredHere = node.state === 'not-registered' && this.stateGet('token_account') !== null;", "    const registeredHere = node.state === 'not-registered';", [T_ML]),
  ('RW-K-2 autorité ouverte hors serveur non fermée', T_L3,
   "      again.close();\n", "", [T_L3]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T14:23Z — LIV-20261004-1425-K reçu (lu à 14:23Z ; MC55 : MC54 intégré dans `8008ee9`, revue levée, plus aucune réserve sur `ctx.files` ; relance MC55-K-1, K-2 (mineurs), K-5 (limite) ; RW-K-1, RW-K-2 déjà poussés (`c4ce86b`) ; assemblage fusionné)

### 2026-10-04T14:39Z — Compte rendu MC55 (LIV-20261004-1425-K) : MC55-K-1, K-2, K-4, K-5, test K-3 ; mutations 5/7 (deux équivalentes hors course)

**UC** : UC-42 (`UC42.fichiers-c5`). Assemblage `8008ee9` fusionné. MC54 intégré, revue levée : plus aucune réserve ne
conditionne le premier module qui appellera `ctx.files`. RW-K-1 et RW-K-2 (recette Windows) déjà poussés (`c4ce86b`,
compte rendu ci-dessus), non repris ici.

**Fait** (`src/backend/content-store/store.ts`, choix R-42 de la coordination appliqués tels qu'écrits) :
- **MC55-K-1** : l'identité (`dev`, `ino`, nature) est relevée par le **même** `lstat` (`bigint`) que le contrôle :
  dans la marche, pour chaque élément du chemin donné (espace, `files/`, magasin : `stage` et `materialize` reprennent
  ces identités) ; dans `materialize`, un seul `lstat` par parent sert à refuser un lien ou un fichier, au contrôle des
  dossiers sûrs (`requireTrustedDir` sur ce `lstat`) et au relevé. Sous Windows (marche éteinte), relevé par `lstat`
  comme avant. **Pas de test** : la différence n'apparaît qu'au cours d'une course entre deux `lstat` internes, sans
  crochet possible ; les deux mutations « relevé distinct » sont **équivalentes hors course** et survivent (voir plus
  bas). Le résidu mesuré par le relecteur (0 à 3 sur 2 000) relève de la limite écrite (Node n'a pas `renameat`).
- **MC55-K-2** : messages exacts : « Dossier de destination remplacé **ou déplacé** » (avant et après renommage) ;
  « fichier retiré » / « contenu retiré » **seulement** si notre fichier a été retiré, sinon « fichier laissé dans le
  dossier déplacé » / « contenu laissé dans le magasin déplacé ». Test : `files/sous` puis le magasin remplacés par un
  **vrai** dossier juste après le renommage (crochet) : message exact, notre fichier intact dans le dossier déplacé,
  nouveau dossier vide.
- **MC55-K-4** : marche éteinte, fichier ordinaire à la place de l'espace : « Le chemin de l’espace mène à un fichier ».
- **MC55-K-3** (facultatif) : test de la marche éteinte (`process.getuid` retiré par `Object.defineProperty` le temps
  de l'essai) : espace absent (`pathOf`, `materialize` : « Dossier de l’espace introuvable »), fichier à sa place,
  dépôt, écriture et lecture ordinaires. MM4 (`dev` ignoré) : non testée (un seul système de fichiers dans l'essai).
- **MC55-K-5** : limites écrites (en-tête) : réemploi d'un numéro d'inode par un parent vide retiré puis recréé (même
  compte, groupe, ACL) ; faux refus théorique quand un numéro change entre deux `lstat` (FAT sous Linux, overlayfs
  `xino=off`, CIFS `noserverino`), sans écriture à tort.
- Informations lues : MC55-K-6.

**Vérifié** :
- Root : `sync-magasin-espace` (40 tests : 39 réussis, 1 sauté), `sync-historique-poste` (8), `contrat-c5` : **64
  réussis, 1 sauté** (14:26:06Z) ; `typecheck` conforme. Hors root (uid 4321, `setpriv`, 14:26:33Z) : **42 réussis,
  6 sautés** (les tests « (root) »).
- Mutations (`mut-mc55.py`, worktree jetable de `4db80da`, TMPDIR privé) : root (14:26:47Z → 14:27:47Z) et hors root
  (`MUT_UID=4321`, 14:27:48Z → 14:28:30Z) : **5/7 détectées** dans les deux modes ; non détectées : les deux mutations
  « identité relevée par un `lstat` distinct » (parent de `materialize` ; identités du dépôt hors de la marche),
  équivalentes hors course comme dit ci-dessus.
- `check-overlaps --chantier K` (14:28:45Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (14:28:54Z → 14:39:35Z, sur `4db80da`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2 742 tests réussis, 36 sautés ; Playwright 97 réussis, 1 sauté.

**Limites** : Linux seulement ; MC55-K-1 sans test (course) ; limites du même compte, du groupe et des ACL inchangées.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC55 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire (hors root : `unshare -m`,
tmpfs sur `/mnt`, `TMPDIR=/mnt/mt MUT_UID=4321`) :

```python
#!/usr/bin/env python3
"""Mutations des suites MC55 (identité relevée par le lstat du contrôle, messages exacts, marche éteinte). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc55.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
MUTS = [
  ('MC55-K-1 identité d’un parent relevée par un lstat distinct (équivalent hors course)', STO,
   "        ids.push(identOfStat(st));", "        ids.push(identOf(cur)!);", [T_MS]),
  ('MC55-K-2 « par un lien » et « retiré » rétablis (écriture)', STO,
   "        throw new PosError('VALIDATION', removed ? 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier retiré, refusé.' : 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier laissé dans le dossier déplacé, refusé.');",
   "        throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien pendant l’écriture : fichier retiré, refusé.');", [T_MS]),
  ('MC55-K-2 « contenu retiré » toujours dit (dépôt)', STO,
   "        throw new PosError('VALIDATION', removed ? 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.' :",
   "        throw new PosError('VALIDATION', true ? 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.' :", [T_MS]),
  ('MC55-K-2 avant renommage : « par un lien »', STO,
   "      if (!sameIdents(chain, ids)) throw new PosError('VALIDATION', 'Dossier de destination remplacé ou déplacé : refusé.');",
   "      if (!sameIdents(chain, ids)) throw new PosError('VALIDATION', 'Dossier de destination remplacé par un lien : refusé.');", [T_MS]),
  ('MC55-K-4 marche éteinte : fichier à la place de l’espace non dit', STO,
   "        if (!ws.isDirectory() && !ws.isSymbolicLink()) return", "        if (false) return", [T_MS]),
  ('MC55-K-3 (MM7) marche éteinte : branche de l’espace retirée', STO,
   "      if (!walk) {\n        const ws = lstatOrNull(dirname(this.files));", "      if (false) {\n        const ws = lstatOrNull(dirname(this.files));", [T_MS]),
  ('MC55-K-1 identités du dépôt relevées hors de la marche (équivalent hors course)', STO,
   "      const storeIds = after ? this.walkIdents(after, 3) : this.identsOf(this.storeChain());", "      const storeIds = this.identsOf(this.storeChain());", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T15:29Z — LIV-20261004-1530-K reçu (lu à 15:29Z ; MC56 : RW-K-1, RW-K-2 et MC55 intégrés dans `c1390ca`, revue levée ; relance MC56-K-1 (message de sortie après changement d'adresse), facultatif K-3 ; assemblage fusionné)

### 2026-10-04T15:45Z — Compte rendu MC56 (LIV-20261004-1530-K) : MC56-K-1, facultatifs K-3, K-4, K-5 ; mutations 4/5

**UC** : synchronisation C7 (e) (sortie de ce poste) et UC-42 (`UC42.fichiers-c5`). Assemblage `c1390ca` fusionné.
RW-K-1, RW-K-2 et MC55 intégrés, revue levée sans réserve.

**Fait** :
- **MC56-K-1** (`src/backend/modules/sync/service.ts`, `leave`) : nœud encore dans le coffre mais lié à une **autre
  adresse** de point (adresse changée vers un autre point par `sync.configure`, `readBoundSecret` → `other-address`) :
  « nœud de ce poste lié à une autre adresse de point : non détaché à cette adresse-là ; son administrateur peut
  révoquer le jeton de ce compte » (proposition du relecteur retenue, R-42 : message seulement, `sync.configure`
  inchangé). Test (`sync-move-leave.test.ts`) : poste inscrit au premier point, adresse changée vers un autre point,
  sortie : message exact, ni « absent du coffre » ni « aucun nœud à détacher », nœud toujours au premier point et jamais
  au second.
- **MC56-K-3** (facultatif, `sync-relance-lk3.test.ts`) : le contrôle des descripteurs compare au dossier d'essai
  **résolu** (`realpathSync`), relevé avant le retrait ; un essai sans dossier propre n'est pas relevé.
- **MC56-K-4** (facultatif, `src/backend/content-store/store.ts`) : marche éteinte (Windows) : `stage`, `pathOf`,
  `materialize` disent « Dossier de l’espace introuvable » ou « Le chemin de l’espace mène à un fichier », nature lue en
  **suivant** le lien (`statSync`) : fichier, lien vers un fichier ; espace atteint par un lien vers un dossier : admis
  (test, `process.getuid` retiré le temps de l'essai).
- **MC56-K-5** (facultatif, `tests/e2e/sync-move-leave.spec.ts`) : oracle indépendant : la disponibilité du
  chiffrement d'Electron (`safeStorage.isEncryptionAvailable()`, et sous Linux le stockage choisi, `basic_text` ou
  inconnu = indisponible) est lue dans le processus principal ; l'état rapporté par le produit doit y répondre
  (`unavailable` ou `not-registered`).
- MC56-K-2 (espace inscrit avant `token_account`) : non traité (rare, non essayé ; « aucun nœud à détacher » y reste
  possible) — information. MC56-K-6 : limite écrite (déjà au compte rendu MC55).

**Vérifié** :
- `sync-magasin-espace`, `sync-move-leave`, `sync-relance-lk3`, `sync-historique-poste`, `contrat-c5` : **110 réussis, 1
  sauté** (15:31:36Z) ; après l'ajout du lien vers un dossier (`f403a42`), `sync-magasin-espace` seul : 39 réussis, 1
  sauté (15:32:57Z) ; `typecheck`, `lint:boundaries` conformes. e2e `sync-move-leave.spec.ts` (construction rejouée)
  réussi sous Linux, branche « coffre indisponible » confirmée par l'oracle (15:32:06Z → 15:32:29Z).
- Mutations (`mut-mc56.py`, worktree jetable de `f403a42`, TMPDIR privé, 15:33:16Z → 15:34:16Z) : **4/5 détectées** ;
  non détectée : « dossier d'essai non résolu », **équivalente** ici (le `TMPDIR` de l'essai ne passe par aucun lien).
- `check-overlaps --chantier K` (15:34:20Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (15:34:29Z → 15:45:01Z, sur `f403a42`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2 743 tests réussis, 36 sautés ; Playwright 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (propriétaire) : `sync-move-leave` (e2e et intégration) et `sync-relance-lk3`,
comme au compte rendu de la recette Windows ; la marche éteinte n'y est essayée que par simulation.

**Fichiers** : `src/backend/modules/sync/service.ts`, `src/backend/content-store/store.ts`,
`tests/integration/sync-move-leave.test.ts`, `tests/integration/sync-relance-lk3.test.ts`,
`tests/integration/sync-magasin-espace.test.ts`, `tests/e2e/sync-move-leave.spec.ts`, cette fiche.

Script des mutations MC56 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC56 (nœud lié à une autre adresse, marche éteinte, dossier d'essai résolu). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc56.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
T_L3 = 'tests/integration/sync-relance-lk3.test.ts'
MUTS = [
  ('MC56-K-1 nœud lié à une autre adresse dit « absent du coffre »', SVC,
   "    const otherAddress = typeof storedNode === 'string' &&", "    const otherAddress = false &&", [T_ML]),
  ('MC56-K-4 marche éteinte : dépôt sans contrôle de l’espace', STO,
   "      const off = before ? null : workspaceOffError(dirname(this.files));\n      if (off) throw off;", "", [T_MS]),
  ('MC56-K-4 nature de l’espace lue sans suivre le lien', STO,
   "    return statSync(workspace).isDirectory() ? null :", "    return lstatSync(workspace).isDirectory() ? null :", [T_MS]),
  ('MC56-K-4 marche éteinte : lectures sans contrôle de l’espace', STO,
   "      const off = walk ? null : workspaceOffError(dirname(this.files));\n      if (off) return { path: null, workspace: off, walk };", "", [T_MS]),
  ('MC56-K-3 dossier d’essai non résolu (équivalent sans TMPDIR lien)', T_L3,
   "  const resolved = existsSync(env.root) ? realpathSync(env.root) : null;", "  const resolved = existsSync(env.root) ? env.root : null;", [T_L3]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T16:15Z — LIV-20261004-1615-K reçu (lu à 16:15Z ; MC57 : MC56 intégré dans `a020ce1`, revue levée, aucune relance obligatoire ; facultatifs MC57-K-2, K-3 traités, K-1 laissé (information) ; assemblage fusionné)

### 2026-10-04T16:27Z — Compte rendu MC57 (LIV-20261004-1615-K) : facultatifs MC57-K-2, K-3 ; mutations 2/2

**UC** : synchronisation C7 (e) et UC-42 (`UC42.fichiers-c5`). Assemblage `a020ce1` fusionné. MC56 intégré, revue
levée, aucune relance obligatoire.

**Fait** (informations facultatives de la revue) :
- **MC57-K-2** (`src/backend/modules/sync/service.ts`, `leave`) : secret du nœud **malformé** (valeur qui n'a pas la
  forme d'un secret lié à une adresse) : « nœud de ce poste illisible ici : non détaché au point s’il était inscrit »,
  jamais « lié à une autre adresse ». Test (`sync-move-leave.test.ts`) : coffre dont le secret du nœud devient malformé
  à la réouverture : message exact, nœud toujours au point.
- **MC57-K-3** (`src/backend/content-store/store.ts`, marche éteinte) : boucle de liens à la place de l'espace :
  `VALIDATION` « Chemin de l’espace : boucle de liens, refusé. » (`pathOf`, `stage`), jamais `INTERNAL (ELOOP)` ;
  test dans l'essai de la marche éteinte (`process.getuid` retiré). La marche éteinte reste exercée **seulement** par
  cet essai simulé sous Linux (Windows non essayé).
- **MC57-K-1** (nœud absent du coffre et adresse changée vers un autre point : « non détaché au point » ne dit pas
  lequel) : **laissé** (information) ; le message de RW-K-1, déjà vérifié par la coordination et par l'e2e, n'est pas
  réécrit.

**Vérifié** :
- `sync-magasin-espace`, `sync-move-leave`, `sync-relance-lk3` : **86 réussis, 1 sauté** (16:15:42Z) ; `typecheck`,
  `lint:boundaries` conformes.
- Mutations (`mut-mc57.py`, worktree jetable de `e5b0688`, TMPDIR privé, 16:16:18Z → 16:16:36Z) : **2/2 détectées**.
- `check-overlaps --chantier K` (16:16:36Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (16:16:45Z → 16:27:10Z, sur `e5b0688`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2744 tests réussis, 36 sautés ; Playwright 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (propriétaire) : `sync-move-leave` et `sync-relance-lk3`.

**Fichiers** : `src/backend/modules/sync/service.ts`, `src/backend/content-store/store.ts`,
`tests/integration/sync-move-leave.test.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC57 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC57 (secret du nœud malformé, boucle de liens sans marche). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc57.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('MC57-K-2 secret malformé dit « lié à une autre adresse »', SVC,
   "    const malformed = typeof storedNode === 'string' && !isBindingShape(storedNode);", "    const malformed = false;", [T_ML]),
  ('MC57-K-3 boucle de liens (marche éteinte) : erreur brute', STO,
   "    if (code === 'ELOOP') return", "    if (false) return", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T17:38Z — LIV-20261004-1745-K reçu (lu à 17:38Z ; MC58 : MC57 intégré dans `1dead8e`, revue levée, aucune relance obligatoire ; facultatifs MC58-K-1, K-2 traités ; assemblage fusionné)

### 2026-10-04T17:51Z — Compte rendu MC58 (LIV-20261004-1745-K) : facultatifs MC58-K-1, K-2 ; mutations 4/4

**UC** : synchronisation C7 (e) et UC-42 (`UC42.fichiers-c5`). Assemblage `1dead8e` fusionné. MC57 intégré, revue
levée, aucune relance obligatoire.

**Fait** (informations facultatives de la revue) :
- **MC58-K-1** (`tests/integration/sync-move-leave.test.ts`) : l'essai du secret du nœud malformé passe par **sept**
  formes : valeur non JSON ; version `v` 2 ; `v` absent ; `secret` absent ; `origin` absent ; `origin` d'un autre type ;
  `null`. Chacune : sortie « illisible », jamais « lié à une autre adresse », nœud toujours au point. Le retrait du
  contrôle de `v`, d'`origin` ou de `secret` dans `isBindingShape` fait désormais échouer l'essai.
- **MC58-K-2** (`src/backend/content-store/store.ts`, `cleanTemporaries`) : marche éteinte : boucle de liens à la
  place de l'espace → `VALIDATION` « Chemin de l’espace : boucle de liens, refusé. », jamais `INTERNAL (ELOOP)` ;
  espace absent ou fichier à sa place → 0 (rien à nettoyer). Test dans l'essai de la marche éteinte.

**Vérifié** :
- `sync-magasin-espace`, `sync-move-leave` : **58 réussis, 1 sauté** (17:39:32Z) ; `typecheck` conforme.
- Mutations (`mut-mc58.py`, worktree jetable de `1c6d0fe`, TMPDIR privé, 17:39:58Z → 17:40:38Z) : **4/4 détectées**.
- `check-overlaps --chantier K` (17:40:38Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (17:40:46Z → 17:51:21Z, sur `1c6d0fe`, `TMPDIR` laissé à `scripts/run-e2e.mjs`) : réussi — vitest
  253 fichiers réussis, 1 sauté ; 2750 tests réussis, 36 sautés ; Playwright 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (propriétaire) : `sync-move-leave`, `sync-relance-lk3`, boucle de liens réelle à la
place de l'espace.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`,
`tests/integration/sync-move-leave.test.ts`, cette fiche.

Script des mutations MC58 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC58 (formes du secret lié, nettoyage en marche éteinte). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc58.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('MC58-K-1 contrôle de la version `v` retiré', SVC,
   "    return !!b && b.v === 1 && typeof b.secret === 'string' && typeof b.origin === 'string';", "    return !!b && typeof b.secret === 'string' && typeof b.origin === 'string';", [T_ML]),
  ('MC58-K-1 contrôle d’`origin` retiré', SVC,
   "    return !!b && b.v === 1 && typeof b.secret === 'string' && typeof b.origin === 'string';", "    return !!b && b.v === 1 && typeof b.secret === 'string';", [T_ML]),
  ('MC58-K-1 contrôle de `secret` retiré', SVC,
   "    return !!b && b.v === 1 && typeof b.secret === 'string' && typeof b.origin === 'string';", "    return !!b && b.v === 1 && typeof b.origin === 'string';", [T_ML]),
  ('MC58-K-2 nettoyage en marche éteinte sans contrôle de l’espace', STO,
   "      const off = walk ? null : workspaceOffError(dirname(this.files));\n      if (off) {\n        if (off.code === 'NOT_FOUND' || off.message === WORKSPACE_NOT_DIR) return 0;\n        throw off;\n      }\n", "", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-04T19:11Z — LIV-20261004-1910-K reçu (lu à 19:11Z ; MC60 : MC58 intégré dans `f8bdd1e`, revue levée, aucune relance ; informations MC60-K-1, K-2 laissées en l'état (facultatives, choix R-42 de la coordination) ; restent à vérifier sous Windows par le propriétaire : `sync-move-leave`, `sync-relance-lk3`, boucle de liens réelle ; assemblage fusionné)

### 2026-10-04T23:52Z — LIV-20261004-2355-K reçu (lu à 23:52Z ; nouvelle mission : étude ADR-K9, réplication partielle par projet et réunions partagées (R-48), documentation seule, aucun code avant l'accord du propriétaire ; assemblage fusionné)

### 2026-10-04T23:58Z — ADR-K11 — Réplication partielle par projet et réunions partagées (R-48) (étude de conception, LIV-20261004-2355-K ; **non appliquée**, en attente de l'accord du propriétaire)

**Statut** : étude seule (aucun code, aucune migration). La coordination la fait relire par un relecteur indépendant, puis la
présente au propriétaire ; rien n'est construit avant son accord. Légende : **[V]** vérifié dans le code ou la
documentation à `62d43be` ; **[H]** hypothèse ; **[P]** proposition de K ; **R-42** choix technique réversible noté ;
**Q-n** question métier qui revient au propriétaire (non tranchée ici).

**Numérotation (R-42)** : la livraison demande « ADR-K9 » ; ce numéro est déjà pris dans cette fiche (ADR-K9, conflits C4,
appliquée ; ADR-K10, changement de point et sortie). L'étude est donc nommée **ADR-K11** ; à corriger dans la livraison et
le registre si la coordination l'accepte.

#### 0. Décision du propriétaire et faits vérifiés

- **R-48 confirmée** (`docs/coordination/reponses/REP-20261004-2330-R-48.md`, registre § R-48) : (1) une réunion d'un
  projet est vue par les comptes qui **lisent le projet** et par les **membres de l'équipe invités**, même sans accès au
  projet ; (2) **option (b)** : un poste ne reçoit que les projets que ses comptes peuvent lire ; une réunion n'est copiée
  que chez ses lecteurs et invités.
- [V] **Le point ne filtre rien aujourd'hui** :
  - le tirage `pull(after)` rend toutes les opérations appliquées, sans compte
    (`src/backend/sync-server/authority.ts`, `pull`, requête `SELECT … FROM sync_authority_log WHERE status = 'applied'
    AND seq > ?`) ;
  - l'état initial `snapshot()` est l'archive de sauvegarde **entière** de l'espace du point (`backup.create`).
- [V] Le point **sait déjà** quels objets chaque opération a touchés. La colonne `entities` de `sync_authority_log` est
  remplie au rejeu à partir des événements de sa transaction (`journalInReplay`, revue MC10-K-1). La table `events` porte
  un `project_id` (`core/migrations.ts`, index `events_project`). Le projet de chaque opération est donc calculable au
  point.
- [V] Contrôle « lit le projet » : `AccessService.accountReadsProject` (`access/service.ts:337`), déjà employé par le
  point pour les contenus (C5, `authority.ts`, route `content`). Portées des droits : `workspace | project | type |
  object` (`core/access/decision.ts`).
- [V] **Réunions** :
  - module `meetings`, responsable le chantier C, **clos** (registre, ligne C ; UC29–UC34) ;
  - une réunion est une ligne `items` du noyau (`meetings/service.ts:412`), complétée par ses tables propres :
    `meeting_details` (avec `project_id`), `meeting_agenda`, `meeting_participants` (`name TEXT NOT NULL`, **aucun
    compte**), `meeting_attachments` (fichiers sous `files/meetings/<id>/`), `meeting_proposals`,
    `meeting_minutes_drafts`, `meeting_minutes` (immuables par déclencheurs) ; une seule migration, `meetings.0001_init` ;
  - le module **ne déclare pas de réplication** : ses méthodes sont « non déclarées », jamais captées
    (`dispatcher.ts`, `types.ts`). Les réunions écrites après l'état initial ne vont donc vers aucun autre poste (limite
    K10 de la recette, `RECETTE_WINDOWS_AGENT.md`) ;
  - mais une réunion déjà présente dans l'archive d'état initial est copiée chez **tous** les postes qui rejoignent :
    la sauvegarde contient toutes les tables.
- [V] **Écart de documentation** : `CONTRACTS.md` §9.1 (1) (limite MC32-M-7) décrit l'objet réunion comme « copié comme
  tout objet de projet sur tous les postes ». C'est vrai par l'état initial seulement ; c'est faux pour les écritures
  suivantes. À corriger avec cette étude (coordination, responsable de `CONTRACTS.md`).
- [V] Réplication déclarée aujourd'hui :
  - **noyau** : `workspace_meta`, `method_versions`, `projects`, `ref_counters`, `items`, `links`, `proposals`,
    `project_migrations`, `project_phases`, `milestone_decisions`, `project_baselines` ;
  - **accès** : `access_settings`, `access_accounts`, `access_roles`, `access_assignments` ;
  - **enregistrements** (M) : `recording_shares`, `recording_share_authorizations`, `recording_share_grants`, plus le
    contenu partagé par le canal des contenus (R-46) ;
  - tous les autres modules ne sont pas déclarés.
- [V] La concordance (`sync/concordance.ts`) prend l'empreinte de **toutes** les lignes des tables répliquées, sans
  notion de projet.

#### (a) Modèle de réplication partielle

**Où filtrer** : **au point** (**[P]**, R-42).
- Un filtre au poste (tout recevoir, puis écarter) est exclu par R-48 : la donnée arriverait sur le disque du poste.
- Le point détient l'espace entier (il rejoue toutes les opérations sous leur auteur) et décide déjà pour le compte du
  jeton (contenus C5). Il reste la seule copie complète, avec ses sauvegardes : c'est la limite R-46 F, déjà dite.

**Portée de réplication** : chaque ligne répliquée et chaque opération appliquée reçoit une portée, calculée au point.
- **Espace** : lignes sans projet (`workspace_meta`, `method_versions`, `access_*`, compteurs de références sans
  projet…). Elles vont à tous les postes.
- **Projet P** : lignes rattachées à un projet (`projects` lui-même, `items`, `links`, `proposals`, phases, jalons,
  référentiels, partages R-46…). Elles vont aux postes dont le compte lit P.
- **Réunion R du projet P** : la ligne `items` de la réunion et ses tables `meeting_*`. Elles vont aux lecteurs de P
  **et** aux invités de R.
- **[P]** Déclaration au contrat (`ModuleReplication`, `types.ts`, responsable COORD) : pour chaque table répliquée,
  la façon de trouver sa portée. Par exemple : colonne `project_id` ; ou parent `items` par une colonne `item_id` ou
  `meeting_id` ; ou `workspace`. Une table sans déclaration de portée est refusée au démarrage (comme une table non
  déclarée aujourd'hui).

**Opérations** (journal du point) :
- [P] Au rejeu, le point note la portée de l'opération. Elle se déduit des projets des événements de sa transaction (et
  des réunions touchées). Nouvelle colonne `scopes` de `sync_authority_log`, migration `sync.0007` : une liste, car une
  opération peut toucher plusieurs projets.
- Tirage **par compte du jeton** : une opération est remise si sa portée est « espace », ou si le compte lit l'un de ses
  projets, ou s'il est invité de l'une de ses réunions. Le numéro d'ordre reste global : le poste avance son numéro sur
  les trous. Pour cela, le point rend `last` et le numéro de la dernière opération examinée.
- **Opération sur plusieurs projets** (déplacement d'un objet de A vers B, lien entre deux projets) : remise aux lecteurs
  de chacun. Un poste qui ne lit que A doit voir l'objet **sortir** de A, sans recevoir l'état de B. **[P]** Le point
  remet alors une **opération de retrait synthétique** (« l'objet X sort de votre portée ») à la place de l'opération
  d'origine, que ce poste ne pourrait pas rejouer : B lui manque. À l'inverse, un objet qui **entre** dans la portée
  arrive par un état partiel (voir plus bas).

**État initial (rejoindre)** : [P] le point construit une archive **réduite au compte** : copie de travail de l'espace,
retrait des projets non lus et des réunions non visibles, puis archive. C'est le même procédé que le retrait des données
propres au poste (`restoreWithoutStationData`, `station.ts`), appliqué côté point.

**Perte d'accès** (rôle retiré, affectation retirée, compte désactivé, invitation retirée) — **[P]**, sur le modèle de
R-46 C :
- L'opération de droits (`access.*`, ou participant retiré) est de portée « espace » : tous les postes la reçoivent.
- Chaque poste recalcule alors la portée de son compte et **retire** les projets et réunions sortis de sa portée :
  - les lignes répliquées et leur historique (`events` de ces projets) ;
  - les contenus reçus (C5, et les copies reçues R-46, déjà retirées par le chemin de sortie) ;
  - les conflits ouverts sur ces objets.
- Les opérations non envoyées sur ces projets sont **gardées et présentées** au journal, avec un nouveau motif « hors
  de votre portée (accès retiré) ». Elles ne sont jamais envoyées : le point les refuserait.
- Le point, lui, cesse aussitôt de remettre ces portées à ce compte.
- **Limite** : un poste hors ligne garde ses copies jusqu'à sa prochaine synchronisation ; rien ne peut les retirer à
  distance (**Q-5**).

**Gain d'accès** : [P] le poste demande au point un **état partiel du projet** (nouvelle route, par exemple `GET
/v1/snapshot?project=P`, décidée pour le compte du jeton). Il contient les lignes du projet au numéro n ; le poste
l'applique, puis reprend le tirage après n pour ce projet.

**Concordance et inscription** (LK3-3, LK3-4) : [P] empreintes **par portée**. Le poste et le point comparent l'espace
et chaque projet lu, jamais un projet hors portée. Un poste d'origine dont le compte ne lit pas tout l'espace retire, à
son inscription, les projets hors de sa portée (après avoir dit ce qui est retiré).

**Protocole** : [P] `project-os-sync/2`. Le sens du tirage, l'état initial et le retrait synthétique changent : un
poste ou un point de version 1 est refusé avec un message exact (§9.2 : même version supposée des deux côtés).

#### (b) Réunions synchronisées vers lecteurs et invités

- [P] Le module `meetings` déclare sa réplication :
  - **tables répliquées** : `meeting_details`, `meeting_agenda`, `meeting_participants`, `meeting_proposals`,
    `meeting_minutes` (immuables : le rejeu ne fait qu'insérer, à vérifier avec les déclencheurs) ;
  - `meeting_minutes_drafts` : brouillon personnel ou partagé, **Q-7** ;
  - **pièces jointes** : par les fichiers gérés C5 (`managedFiles`, contenu par empreinte au magasin du point), jamais
    par `files/meetings/` copié en clair.
- **Ce que voit un invité sans accès au projet** (proposition de la coordination [H], reprise par K **[P]**) : la
  réunion seule :
  - objet, date, type, participants, ordre du jour, notes, pièces jointes, compte rendu publié ;
  - un point d'ordre du jour relié à un objet du projet (`meeting_agenda.item_id`) montre son titre **noté dans le
    point d'ordre du jour**, jamais l'objet lui-même (« objet du projet, non accessible ») ;
  - les propositions et décisions de la réunion (`meeting_proposals` → `proposals`, objets du projet) sont à trancher
    (**Q-3**).
- **Droits de l'invité** [P] :
  - une permission **dérivée** de lecture, de portée `object` (la réunion), donnée par l'invitation : ni rôle ni
    affectation enregistrés ;
  - le moteur de décision (`decide`) la reçoit par un **port** que le module des réunions fournit (« comptes invités de
    cet objet »). Le contrat est à ajouter dans `types.ts` (COORD) ; `access` ne lit jamais les tables `meeting_*`
    lui-même ;
  - lecture seule, ou contribution (notes, ordre du jour, compte rendu) : **Q-2**.
- **Enregistrements et transcriptions** : inchangés (R-46, lecteurs du projet) tant que le propriétaire n'a pas dit que
  les invités les reçoivent aussi (**Q-1**). Le titre et la date de la réunion, aujourd'hui « aux seuls lecteurs du
  projet » (R-46 D), sont étendus aux invités (registre, suite de R-48).

#### (c) Participant relié à un compte de l'équipe

- [P] Migration `meetings.0002` : `meeting_participants.account_id TEXT NULL`. Le nom libre reste possible (personne
  extérieure, sans accès) et reste écrit à côté. En espace individuel, la colonne reste vide.
- Écran du participant : choisir un **membre de l'équipe** ou écrire un **nom libre**. Le nom affiché d'un membre est
  celui de son compte (renommage suivi). Un compte désactivé garde la ligne mais n'a plus aucun accès.
- **Invité = participant relié à un compte** (pas de liste d'invités distincte, [P]). Retirer le participant, ou délier
  le compte, retire l'invitation : c'est une perte d'accès, voir (a).

#### (d) Effets sur ce qui existe

| Partie | Effet | Responsable [V registre] |
|---|---|---|
| Journal d'opérations (`sync_ops`, `journal.ts`) | Motif nouveau « hors de votre portée (accès retiré) » ; trous de numéro admis au tirage ; retrait synthétique reçu | K |
| Conflits (C4, ADR-K9) | Conflit ouvert sur un objet sorti de la portée : retiré avec l'objet, sans arbitrage local ; au point, inchangé | K |
| Fichiers par empreinte (C5) | Rattachés à un projet par la ligne qui les désigne ; contenu d'un projet hors portée jamais demandé, retiré du magasin local à la perte d'accès (plus rien ne le désigne) | K (magasin), modules déclarants |
| Partage des enregistrements (R-46) | Règles inchangées (lecteurs du projet) ; titre et date étendus aux invités ; retrait déjà prévu (R-46 C), réemployé à la perte d'accès | M (module), K (flux) |
| Droits (UC-36) | Permission dérivée « invité » (portée `object`) ; écran « Membres et rôles » : invitations listées ; catalogue des capacités : méthodes de lecture des réunions pour l'invité | K |
| Point (O) | Le point reste complet ; tirage et état initial décidés par compte ; dossier et sauvegardes du point inchangés (limite R-46 F) ; `hosting.*` sans changement [H] | K (autorité), O (hébergement) |
| Migration des espaces d'équipe existants | Mise à niveau du poste : calcul de sa portée, **retrait** des projets et réunions hors portée (dit avant, présenté après) ; point : colonne `scopes` remplie depuis `entities` et `events` ; opérations anciennes sans portée sûre jamais remises à un poste qui rejoint (il part de l'état initial réduit) | K, COORD (noyau) |
| Contrat (`types.ts`, `CONTRACTS.md` §9) | Déclaration de portée par table ; port « invités d'un objet » ; protocole 2 ; écart §9.1 (1) corrigé | COORD |
| Sauvegarde d'un poste | Ne contient que sa portée ; restaurée ailleurs, c'est un espace partiel (à dire dans l'écran de sauvegarde en équipe) | module `backup` (A, registre `UC03.sauvegarde`) |
| Fuites résiduelles | Lignes de portée « espace » visibles de tous : noms des comptes et des rôles, identifiants de projets cités par une affectation de portée projet (UUID v7 datés, MC34-M-1), compteurs de références | **Q-6** |

#### (e) Découpage en lots

| Lot | Contenu | Fichiers (responsable) | Migrations | Tests | Risques |
|---|---|---|---|---|---|
| L0 Contrat | Déclaration de portée par table ; port « invités d'un objet » ; protocole 2 ; motif « hors portée » ; §9 réécrit | `src/backend/modules/types.ts`, `docs/CONTRACTS.md` (COORD) ; `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `journal.ts` (K) | aucune | contrat : déclaration complète de chaque table répliquée, refus d'une table sans portée | contrat touché par plusieurs chantiers : un seul responsable à la fois |
| L1 Point | Portée de chaque opération ; tirage par compte ; retrait synthétique ; état initial réduit ; état partiel d'un projet | `src/backend/sync-server/**`, `src/backend/modules/sync/**` (K) | `sync.0007` (`scopes`) | deux comptes aux projets disjoints : rien de B chez A, au tirage comme à l'état initial ; opération sur deux projets ; numéros sautés | coût du calcul de portée par opération ; ordre entre une opération de droits et une opération de projet |
| L2 Poste | Calcul de la portée locale ; retrait à la perte d'accès ; arrivée d'un projet ; concordance par portée ; journal « hors portée » | `src/backend/modules/sync/**`, `src/renderer/features/sync/**` (K) | `sync.0008` (projets présents et numéro d'arrivée) | perte d'accès : retrait complet (lignes, historique, contenus, conflits), opérations gardées ; gain d'accès ; poste hors ligne | retrait incomplet (une table oubliée) : test par empreinte de toutes les tables d'un projet retiré |
| L3 Droits | Permission dérivée d'invité ; décision et filtres ; écran des invitations | `src/core/access/**`, `src/backend/modules/access/**`, `src/renderer/features/access/**` (K) | aucune | table de décision : invité lit la réunion, jamais le projet ; invitation retirée | élargissement involontaire d'une permission `object` |
| L4 Réunions | Réplication déclarée ; participant relié à un compte ; vue de l'invité ; pièces jointes par C5 | `src/backend/modules/meetings/**`, `src/renderer/features/meetings/**` (**module du chantier C, clos : reprise à attribuer**, voir plus bas) | `meetings.0002` (`account_id`) | réunion créée sur A vue par un lecteur et un invité, jamais par un tiers ; compte rendu publié reçu ; pièce jointe | immuabilité du compte rendu au rejeu ; données existantes copiées par l'ancien état initial |
| L5 Mise à niveau et preuve | Migration des espaces d'équipe existants ; parcours e2e à deux postes ; vérification à deux instances | K ; Q (`UC42.verif-deux-instances`, registre) | aucune nouvelle | e2e : deux postes, deux comptes, une réunion avec invité ; mise à niveau d'un espace 0.8 | données déjà copiées partout : le retrait doit être dit et vérifié |

**Qui reprend le module des réunions** (C clos) — [P] **M**. M détient les enregistrements, qui sont liés aux réunions
(`recording_share_grants.meeting_id`, R-46) et connaît le module. K garde la réplication, le point et les droits.
Alternative : la coordination, qui entretient le module depuis la clôture de C. À décider par la coordination
(attribution au registre, contrôle des chevauchements).

#### (f) Chiffrage (ordre de grandeur [H])

- Référence mesurée dans cette fiche :
  - le partage R-46 / K-14 (contrat, point, poste, exécuteur) a pris une dizaine de moments C (MC28 à MC37) ;
  - le magasin C5 seul, une douzaine (MC47 à MC58).
- Estimation par lot, revues comprises :

| Lot | Moments C |
|---|---|
| L0 | 1–2 |
| L1 | 3–5 |
| L2 | 4–6 |
| L3 | 2–3 |
| L4 | 3–5 |
| L5 | 2–3 |
| **Total** | **≈ 15 à 24** |

- Ordre de grandeur : **deux à trois fois** le partage R-46. L1, L2 et L4 peuvent avancer en partie en parallèle une fois
  L0 figé ; le chemin critique est L0 → L1 → L2 → L5.
- Le délai sur la finalisation, déjà relevé par le propriétaire, est réel.

#### (g) Questions au propriétaire (non tranchées)

- **Q-1** Les invités reçoivent-ils aussi les **enregistrements et transcriptions** de la réunion ? Aujourd'hui : non,
  lecteurs du projet seulement (R-46).
- **Q-2** Un invité **lit-il seulement** la réunion, ou peut-il y **contribuer** (notes, ordre du jour, participants,
  compte rendu) ?
- **Q-3** L'invité voit-il les **propositions et décisions** prises pendant la réunion (objets du projet), et les titres
  des objets du projet cités à l'ordre du jour ?
- **Q-4** **Plusieurs comptes sur un même poste** (choix du compte non authentifié, limite écrite) : la portée du poste
  est-elle celle du **titulaire du jeton** ([P] : oui, seul compte authentifié), ou l'union des comptes employés sur le
  poste ?
- **Q-5** **Perte d'accès** : retrait **définitif** des copies du poste à sa prochaine synchronisation, travail non
  envoyé gardé au journal, sans envoi possible. Acceptez-vous qu'un poste **hors ligne** garde ses copies jusqu'à sa
  reconnexion ?
- **Q-6** **Métadonnées visibles de toute l'équipe** : noms des comptes et des rôles, identifiants des projets (dont la
  date de création se lit dans l'identifiant), compteurs de références. Acceptez-vous ce résidu, ou faut-il des
  identifiants opaques (changement plus lourd, non chiffré ici) ?
- **Q-7** Le **brouillon de compte rendu** est-il personnel (reste sur le poste) ou partagé entre lecteurs et invités ?
- **Q-8** Une **personne extérieure** à l'équipe reste un nom libre, sans accès : confirmez-vous ?
- **Q-9** **Priorité** : faut-il construire R-48 avant la finalisation et la refonte d'ergonomie (R-50), ou après ?
- **Coordination, pas propriétaire** : reprise du module des réunions (M proposé) ; numérotation ADR-K11 ; écart
  `CONTRACTS.md` §9.1 (1).

#### Choix réversibles notés (R-42)

1. Filtre **au point**, pour le compte du **jeton**.
2. Portée de chaque opération tirée des événements de sa transaction (colonne `scopes`).
3. Retrait synthétique pour une opération qui fait sortir un objet de la portée.
4. État partiel d'un projet à son arrivée.
5. Concordance par portée.
6. Protocole `project-os-sync/2`.
7. Permission dérivée d'invité, de portée `object`, fournie par un port du module des réunions.
8. Invité = participant relié à un compte.
9. Pièces jointes des réunions par C5.
10. Nom « ADR-K11 ».

**Vérifié pour cette étude** : lecture du code et des documents cités, à `62d43be` (assemblage `5b3ee88` fusionné). Aucun
essai exécuté : il n'y a ni code ni migration.

**Fichiers** : cette fiche seulement.

### 2026-10-05T01:02Z — LIV-20261005-0120-K reçu (lu à 01:02Z ; MC63 : étude ADR-K11 non recevable, non intégrée ; bloquants MC63-K-1, K-4 ; réserves K-2, K-3, K-5 à K-10 ; mineurs K-11 à K-14 ; étude à reprendre, documentation seule ; assemblage fusionné)

### 2026-10-05T01:06Z — ADR-K11, version 2 — Réplication partielle par projet et réunions partagées (R-48) (étude de conception reprise après la revue MC63, LIV-20261005-0120-K ; **non appliquée**, en attente de l'accord du propriétaire)

**Statut** : étude seule, sans code ni migration. Elle **remplace la version 1** (entrée « 2026-10-04T23:58Z » de ce
journal, `f2b515e`), jugée non recevable (revue `2026-10-05-moment-C-MC63-K-etude-R48.md`). La version 1 n'est pas
réécrite : elle reste au journal, pour la trace.

**Légende** :
- **[V]** vérifié dans le code ou la documentation à `bd4ce87` (assemblage `d62bc16` fusionné ; même code que `f485ab8`
  pour `src/`) ;
- **[H]** hypothèse ;
- **[P]** proposition de K ;
- **R-42** choix technique réversible noté ;
- **Q-n** question métier au propriétaire, non tranchée ;
- **C-n** point qui revient à la coordination.

**Ce que la revue juge solide est gardé** : la structure (a) à (g), le filtre au point, la portée de chaque opération
calculée au rejeu, l'état initial réduit, Q-1 à Q-9 (Q-3 est fusionnée dans Q-14, MC63-K-4), et la reprise du module
des réunions par M.

**Correspondance avec la revue** :

| Constat MC63 | Où il est traité |
|---|---|
| K-1 (bloquant) | §A |
| K-2 | §C |
| K-3 | §D |
| K-4 (bloquant) | §E |
| K-5, K-6 | §B |
| K-7 | §F |
| K-8 | §E.4 |
| K-9 | §(f) |
| K-10 | §G |
| K-11 | §H |
| K-12 | §0 et lots |
| K-13 | §I |
| K-14 | renvoi dans « ADR proposées » ; contrôle des chevauchements consigné en fin d'entrée |
| K-15 | §A.5 |

#### 0. Constat (corrigé, MC63-K-12)

- Le §0 de la version 1 est repris tel quel, sauf trois corrections.
- **Compteurs de références** : `ref_counters.project_id TEXT NOT NULL` (`core/migrations.ts:74-79`). Les compteurs sont
  donc de portée **projet**, jamais « espace ».
- **Réunions** : les méthodes `meetings.*` ne sont pas captées (module non déclaré). En revanche, les méthodes du noyau
  `items.create`, `items.update` et `items.delete` appliquées à l'objet d'une réunion déjà au point le sont : rien
  n'exclut le type réunion dans `core/items.ts`. Aujourd'hui, une réunion est donc **en partie** synchronisée : sa ligne
  `items` l'est, ses tables `meeting_*` non. L'écart de `CONTRACTS.md` §9.1 (1) n'est donc que partiel.
- **Écran de réunion** : `src/renderer/features/meetings/MeetingView.tsx` appartient à la **COORD** (registre,
  `UC30.ecran-reunion`), pas au chantier C.
- [V] Faits nouveaux, relevés par la revue et revérifiés ici :
  - le poste applique ce qu'il reçoit en **rejouant la méthode**, en mode « le point fait foi »
    (`sync/service.ts:1375`, `source: 'received'`). Le gestionnaire lit donc tout son contexte ;
  - `access.assign` refuse un projet absent (`access/service.ts:1017`), comme la validation des rôles (`:831`) ;
  - une **affectation** n'a que la portée espace ou projet (`api/access.ts:36`). Seule une **permission d'un rôle** peut
    avoir la portée `type` ou `object` ;
  - la règle (c) du masque des dépendances montre une extrémité dont le compte ne lit pas le projet (`:487-523`) ;
  - un lien `depends_on` vise un objet d'un autre projet par une clé étrangère (`core/migrations.ts:105`, `foreign_keys
    = ON`), et `foreign_key_check` refuse un état initial incohérent (`station.ts:125-129`) ;
  - le compte rendu contient titres et faits des décisions et actions acceptées (`core/meetings/minutes.ts:80-97`) ;
  - `meetings.get` rend objets produits et propositions (`meetings/service.ts:368-369`) ;
  - le retrait d'historique n'est admis que dans la copie d'état initial et l'espace rejoint, « et nulle part
    ailleurs » (`types.ts:248`).

#### A. Comment un poste partiel applique ce qu'il reçoit (MC63-K-1)

**Garantie offerte** [P] :
- **aucune donnée nouvelle n'est remise** à un poste hors de la portée de son compte ;
- le retrait de ce qui a déjà été remis est **coopératif** : un poste modifié, hors ligne ou restauré d'une sauvegarde
  ancienne garde ce qu'il avait (§B, Q-16).

**Portée d'un poste** : celle du compte titulaire du jeton (Q-4). Elle comprend :
- l'**espace** : lignes sans projet (`workspace_meta`, `method_versions`, `access_*`) ;
- les **projets entiers** : ceux que le compte lit (`projects.get` ; cas plus fins au §C) ;
- les **copies reçues** : réunions où il est invité (§E), et, selon Q-10, objets isolés lisibles.

**A.1 Deux modes de remise** [P, R-42] :

| Mode | Pour | Ce que remet le point | Comment le poste l'applique |
|---|---|---|---|
| **Projet entier** | lecteurs du projet ; portée espace | les **opérations**, comme aujourd'hui | **rejeu de la méthode** (inchangé) : le poste a tout le contexte du projet |
| **Copie reçue** | invités d'une réunion ; objets isolés si Q-10 (ii) | un **document d'état** de la réunion (ou de l'objet), construit par le point après chaque opération qui la touche, filtré selon les réponses à Q-14 | **remplacement entier** de la copie, gardée en **lecture seule** dans des tables de K propres au poste (comme les copies reçues de R-46 A), **jamais** dans `meeting_*`, `items` ou `projects` ; ni rejeu, ni clé étrangère vers le projet |

**A.2 Remise d'une opération en mode projet entier** : une opération est remise à un poste seulement si **toutes** ses
portées sont dans sa portée (espace ou projets entiers).
- **Portée d'une opération** : projets des événements de sa transaction, **plus** projets des lignes qu'elle désigne,
  dont les deux extrémités d'un lien (§D).
- Une opération qui touche aussi un projet hors portée n'est **pas** remise. Ce qui en est visible arrive par le §D
  (extrémités) ou par un nouvel état initial réduit (§B).

**A.3 Opérations de portée espace** (droits `access.*`) : elles sont remises à tous et rejouées partout, ce qui garde
`access_*` identique sur tous les postes (concordance de la portée espace).
- [P] **Rejeu reçu toléré** : en rejeu reçu (`replaySource === 'received'`), les gestionnaires d'accès (K) ne contrôlent
  plus l'existence locale d'un projet ou d'un objet cité. Le point l'a déjà fait, avec le même code.
- Les contrôles restent entiers à l'origine et au point. C'est la règle déjà employée ailleurs (« le point fait foi »,
  MC34-M-3).
- L'opération qui **donne** l'accès à un projet absent s'applique donc. Le poste découvre ensuite sa nouvelle portée et
  la prend par le §B.
- Test : opération de droits sur un projet absent ; `access.assign` qui donne l'accès, puis arrivée du projet.

**A.4 Réunions en mode copie reçue** :
- [V] Les méthodes des réunions lisent le projet et sa méthode (`meetings/service.ts:395-411`), et en écrivent des
  objets : `acceptProposal` crée une décision et un lien `decided_in` (`:817-824`).
- Elles ne sont **jamais** rejouées chez un invité. Le **module des réunions** fournit au point un **port**
  « document d'invité » (contrat COORD), que le point appelle après chaque opération qui touche la réunion.
- Chez un lecteur du projet (mode projet entier), elles sont rejouées comme toute méthode, après la **vérification
  méthode par méthode** que chacune donne le même résultat au rejeu (24 méthodes, lot L4).

**A.5 Opération sans événement** (MC63-K-15) [P] : portée « origine seule ». Le point l'applique et la garde ; il ne la
remet à aucun autre poste. C'est la portée par défaut prudente, à tester.

#### B. Changement de portée : nouvel état initial réduit (MC63-K-5, K-6)

[P, R-42] — la proposition de la revue, retenue :
- **tout** changement de la portée « projets entiers » (gain ou perte) passe par un **nouvel état initial réduit** ;
- il n'y a **ni retrait en place, ni curseur par projet**.

1. **Signal** : le point garde, pour chaque nœud, l'empreinte de la portée qu'il lui a servie. Le tirage rend
   `scopeChanged` dès qu'elle diffère de la portée calculée pour le compte du jeton. C'est le point qui en décide.
2. **Réalignement de portée** : le poste demande un état initial réduit au numéro n, cohérent puisque le point travaille
   en exclusion. Il le prépare dans un **dossier temporaire**, par le chemin de `sync.join` et
   `restoreWithoutStationData` (`sync/index.ts:335`), puis y reporte :
   - ses **données propres** (tables et dossiers déclarés par les modules), pour les projets encore en portée ; pour les
     projets sortis, voir Q-16 ;
   - ses **opérations non envoyées** : celles en portée repartent normalement ; celles hors portée sont gardées au
     journal avec un motif nouveau, « hors de votre portée (accès retiré) », et ne sont **jamais** envoyées ;
   - son **journal**.

   Le dossier est échangé à la réouverture (renommage), et **l'ancienne copie est supprimée entière**. Aucun historique
   n'est retiré d'un espace ouvert : le contrat de `types.ts:248` est tenu.
3. **Curseur** : un seul, global, repris à n. Les opérations à plusieurs portées entre l'ancien curseur et n sont
   comprises dans l'état réduit. L'ordre « opération de droits, puis état du projet » est garanti, puisque n est
   postérieur à l'opération qui a changé la portée.
4. **Copies reçues** (invitations) : leur changement **ne demande pas** de réalignement. Une invitation donnée amène un
   document d'état ; une invitation retirée amène un retrait de la copie, dans les tables de K propres au poste, comme
   le retrait R-46 C.
5. **Limites dites** :
   - les écritures locales en portée disparaissent un temps de l'écran, entre l'échange et leur retour du point ;
   - le réalignement retélécharge toute la portée (fréquence faible, coût réseau à dire) ;
   - les sauvegardes et exports déjà faits par le poste gardent les données (Q-16) ;
   - un poste hors ligne garde sa copie jusqu'à sa reconnexion (Q-5).

#### C. Droits plus fins que le projet (MC63-K-2)

[V] UC-36 accorde des lectures par type, par objet et sous condition. `readsWithin` (`access/service.ts:548-557`) fait
figurer dans la liste un projet dont le compte ne lit qu'un type ou un objet. Trois options, **à trancher par le
propriétaire (Q-10)** :

| Option | Effet | Coût |
|---|---|---|
| (i) projet entier dès qu'une lecture le touche | rien ne régresse dans UC-36 ; le compte reçoit **tout** le projet, contre l'esprit de R-48 | faible |
| (ii) objets lisibles seulement, en **copies reçues** (mode A.1) | le plus fidèle aux droits ; lecture seule de ces objets sur le poste | **élevé** (+3 à 5 moments C, §f) |
| (iii) projet entier seulement avec `projects.get` ; rien sinon | simple ; **régression** : les lectures par type ou objet ne servent plus d'un poste à l'autre | faible |

- **Règles sous condition** (« @moi ») dans un projet lu : les objets cachés par la règle restent copiés et sont
  masqués à l'écran (résidu, **Q-11**).
- **Règle (c) du masque des dépendances** (MC24-K-1) : l'extrémité d'un projet hors portée n'est pas sur le poste. Elle
  ne peut être montrée qu'en copie reçue d'extrémité (§D) ; sinon, la règle (c) ne montre plus rien en équipe
  (**Q-12**).

#### D. Objets entre projets (MC63-K-3)

[V] Le seul cas réel est le lien `depends_on`, avec une clé étrangère active vers l'objet de l'autre projet. Il n'existe
aucune méthode de déplacement d'un objet entre projets : le « déplacement » de la version 1 est retiré. Il touche
l'historique des dépendances entrantes (`history.ts:43-48`) et le graphe du portefeuille. Deux techniques, selon **Q-13**
(ce qu'un lecteur de A voit d'un objet de B) :
- **(T1) rien** : un lien vers un objet hors portée n'est pas remis. Le lecteur de A ne voit pas la dépendance, et
  l'état initial réduit retire ces liens, ce qui garde la cohérence des clés étrangères. Pas de migration du noyau.
- **(T2) une extrémité de remplacement** : copie reçue minimale de l'objet de B (identité, et selon Q-13 : existence
  seule, ou titre et état). Elle suppose de retirer la clé étrangère `links.to_id → items`, ou de la faire pointer vers
  une table d'extrémités : **migration du noyau (COORD)**, lot L5.

Dans les deux cas, l'historique « dépendances entrantes » et le portefeuille n'affichent que ce que le poste détient ;
la règle (c) suit Q-12.

#### E. Invités (MC63-K-4, K-8)

**E.1 Ce que reçoit un invité** : une **copie reçue** de la réunion (A.1). Aucune ligne `projects`, `items` du projet ou
`proposals` n'est posée sur son poste : il n'y a donc pas de clé étrangère à satisfaire. Le document est construit **au
point** par le port du module des réunions, filtré selon Q-14 :
- objet, date, type, participants ;
- ordre du jour : titre de chaque point, noté dans le point lui-même ; l'objet du projet relié (`item_id`) n'est jamais
  remis ;
- notes ;
- pièces jointes ;
- compte rendu **publié**. [V] Il contient déjà titres et faits des décisions et actions acceptées
  (`minutes.ts:80-97`) : le remettre, c'est remettre ce contenu du projet. **Q-14 fusionne donc Q-3 et le compte
  rendu** ;
- propositions et objets produits (rendus aujourd'hui par `meetings.get`) : seulement selon Q-14 ;
- nom du projet : selon **Q-15**.

**E.2 Écrans** : `meetings.list`, `meetings.get` et `meetings.preparation` montrent, chez l'invité, la copie reçue en
lecture seule. C'est un chemin de lecture du module, fourni par le responsable des réunions (M proposé) ; l'écran
`MeetingView.tsx` revient à la COORD. Si Q-2 permet à l'invité de **contribuer**, ses écritures sont envoyées au point,
qui les rejoue sous son compte avec sa permission d'invité. Elles reviennent par un nouveau document d'état : **en ligne
seulement**, sans application locale (**Q-19**).

**E.3 Pièces jointes et contenus** [P] :
- la route des contenus (`authority.ts:655`) sert aujourd'hui les seuls lecteurs du projet. Elle sert aussi l'invité
  d'une réunion qui désigne le contenu, par le port « invités d'un objet » (K) ;
- il faut une **colonne ou une règle de projet** pour `meeting_attachments` (migration du module des réunions) ;
- les réunions seraient le **premier** module à déclarer des `managedFiles`, ce qui dépend du **reste ouvert de C5**
  (registre `UC42.fichiers-c5` : présence au point avant l'envoi et le rejeu, K ; variantes `fileRef` des méthodes des
  modules, non attribuées).

**E.4 Qui invite** (MC63-K-8) — **à trancher par le propriétaire (Q-18)**. [V] Ajouter un participant est une capacité
d'écriture de la réunion (`catalog.ts:235`). Une permission de rôle de portée `object` existe déjà ; une affectation
n'a que la portée espace ou projet. Trois techniques :

| Technique | Fonctionnement | Effet |
|---|---|---|
| (I1) participant relié = invité | toute personne qui écrit la réunion donne l'accès | simple ; donner un accès devient une écriture ordinaire |
| (I2) capacité « Inviter à une réunion » (nouvelle règle UC-36, accordée par défaut aux administrateurs du projet) | le participant relié porte une marque « invité », posée seulement avec cette capacité ; permission dérivée de lecture, de portée `object` | droit d'inviter distinct, décidé par UC-36, tracé dans l'historique de la réunion |
| (I3) permission de rôle de portée `object` existante | un rôle par réunion invitée, affecté au compte | aucune notion nouvelle ; lourd à l'écran (un rôle par réunion), et l'invitation n'apparaît pas dans la réunion |

Préférence technique de K : **(I2)** (R-42). La décision métier (qui invite, et si participer donne l'accès) reste au
propriétaire.

#### F. Point hébergé sur un poste membre (MC63-K-7)

[V] « Point de synchronisation lancé sur ce poste » (`hosting/service.ts:2-3`, O). Ce poste détient **tout** l'espace
dans le dossier du point. L'application ne l'ouvre pas comme espace, mais les fichiers sont sur le disque de son
utilisateur. Pour lui, R-48 (b) ne tient pas.
- [P] Le dire à l'écran d'hébergement (O).
- **Q-17** : qui peut héberger le point — un compte qui lit tout l'espace, ou une machine ou un compte du système
  dédiés ?

#### G. Résilience (MC63-K-10)

Après R-48, **le point est la seule copie complète** de l'espace, souvent sur un poste (§F). Un projet qu'aucun poste ne
lit n'existe qu'au point. Sa sauvegarde (UC-03, O) devient essentielle. C'est une limite de **durabilité**, distincte de
R-46 F (confidentialité), que la version 1 citait à tort.
- [P] Sauvegarde du point planifiée et dite à l'écran d'hébergement (O).
- **Q-20** : le propriétaire en est informé et l'accepte.

#### H. Espaces d'équipe existants (MC63-K-11)

Choix réversible de la coordination, repris (R-42) : aucun espace réel n'est en équipe (R-46 E). Le protocole 2
**refuse** les espaces d'équipe antérieurs et fait **rejoindre** de nouveau (`sync.join`). Il n'y a pas de mise à
niveau sur place.
- Les réunions créées localement et jamais envoyées (journal : « module sans synchronisation déclarée »), et leurs
  risques de collision de références, sont ainsi hors sujet.
- Le message dit que l'ancien espace peut être gardé, ouvert en mode individuel.

#### I. Identifiants opaques (MC63-K-13)

`CONTRACTS.md:440-441` promet des identifiants du partage rendus opaques en cas de réplication partielle.
- [P] Avec R-48, les lignes de partage (`recording_shares`…) sont de portée **projet** : elles vont aux seuls lecteurs,
  à qui R-46 D donne déjà titre et date. **La mesure devient sans objet pour le partage**. C'est à écrire au contrat
  (COORD).
- Le résidu reste dans les lignes de portée **espace** qui citent un projet : affectations et permissions de portée
  projet, type ou objet, avec leur identifiant UUID v7 daté (MC34-M-1). **Q-6** demeure, précisée.

#### (e) Lots (refaits)

| Lot | Contenu | Fichiers (responsable au registre) | Migrations | Tests | Risques |
|---|---|---|---|---|---|
| L0 Contrat | Portée par table (dont lien à deux extrémités) ; port « document d'invité » ; port « invités d'un objet » ; règle du rejeu reçu toléré ; protocole 2 ; motif « hors portée » ; §9 réécrit (écart §9.1 (1), §I) | `src/backend/modules/types.ts`, `docs/CONTRACTS.md` (COORD) ; `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `journal.ts` (K) | — | contrat : chaque table répliquée a une portée ; refus d'une table sans portée | contrat partagé : un seul responsable à la fois |
| L1 Point | Portée par opération (événements et lignes désignées) ; tirage par compte ; signal `scopeChanged` ; état initial réduit, clés étrangères cohérentes ; documents d'état ; route des contenus étendue | `src/backend/sync-server/**`, `src/backend/modules/sync/**` (K) | `sync.0007` (portées par opération ; portée servie par nœud) | rien hors portée au tirage ni à l'état initial ; lien entre deux projets ; opération sans événement ; signal après `access.assign` | coût du calcul par opération ; cohérence des clés étrangères de l'état réduit |
| L2 Poste | Réalignement de portée (dossier temporaire, report des données propres et des opérations, échange) ; copies reçues (tables, retrait) ; journal « hors portée » ; concordance par portée ; refus des espaces du protocole 1 | `src/backend/modules/sync/**`, `src/renderer/features/sync/**` (K) | `sync.0008` (copies reçues) | perte puis gain d'accès ; opérations gardées ; ancienne copie supprimée ; invitation retirée | réalignement interrompu (reprise à la réouverture) ; disparition momentanée des écritures locales |
| L3 Droits | Rejeu reçu toléré ; capacité d'invitation (selon Q-18) ; décision de la route des contenus ; option de Q-10 | `src/core/access/**`, `src/backend/modules/access/**`, `src/renderer/features/access/**` (K) | — (permissions dans `access_roles`) | table de décision de l'invité ; rejeu de droits sur projet absent ; option de Q-10 | élargissement involontaire d'une permission `object` |
| L4 Réunions | Réplication déclarée (mode projet entier) ; vérification du rejeu méthode par méthode (24) ; port « document d'invité » ; participant relié à un compte ; lecture de la copie reçue ; pièces jointes par C5 | `src/backend/modules/meetings/**`, `src/core/meetings/**` (module du chantier C, clos : **M proposé**, C-1) ; `src/renderer/features/meetings/MeetingView.tsx` (**COORD**) | `meetings.0002` (`account_id`, marque d'invitation, colonne projet des pièces jointes) | réunion vue par lecteur et invité, jamais par un tiers ; `acceptProposal` vu de l'invité (document seul) ; compte rendu selon Q-14 ; pièce jointe servie à l'invité | **dépend du reste de C5** ; premier module à déclarer des `managedFiles` ; immuabilité du compte rendu au rejeu |
| L5 Noyau | Extrémités entre projets selon Q-13 (T1 ou T2) ; dépendances entrantes ; portefeuille ; portée des compteurs | `src/backend/modules/core/**`, `src/core/domain/**` (COORD ; fichiers transférés à R : CH-40) | `core.00xx` si T2 (clé étrangère de `links.to_id`) | état réduit sans lien orphelin ; extrémité de remplacement | migration du noyau sur un contrat très employé |
| L6 Hébergement et audit | Avertissement de l'hébergement (§F) ; sauvegarde du point (§G) ; contrôle d'intégrité du journal après réalignement | O (`src/backend/modules/hosting/**`) ; `src/backend/modules/backup/audit.ts` (A) | — | message d'hébergement ; intégrité après réalignement | — |
| L7 Preuve | e2e : deux postes, deux comptes, un invité ; vérification à deux instances ; documentation | K ; Q (`UC42.verif-deux-instances`) | — | parcours complets | — |
| Préalable C5 | Reste ouvert de `UC42.fichiers-c5` | K, et part non attribuée (C-2) | — | présence au point avant l'envoi et le rejeu | bloque la partie « pièces jointes » de L4 |

#### (f) Chiffrage (refait, MC63-K-9 ; ordre de grandeur [H])

- Références mesurées dans cette fiche : le partage R-46 / K-14 a pris une dizaine de moments C (MC28 à MC37) ; le
  magasin C5 seul, une douzaine (MC47 à MC58).
- Estimation par lot, revues comprises :

| Lot | Moments C |
|---|---|
| L0 | 2–3 |
| L1 | 5–8 |
| L2 | 5–8 |
| L3 | 2–4 |
| L4 | 6–10 |
| L5 (T1 : 1–2 ; T2 : 3–4) | 1–4 |
| L6 | 1–2 |
| L7 | 2–3 |
| Préalable C5 | 2–4 |
| **Total** | **≈ 26 à 46** |
| Supplément si Q-10 retient (ii) | +3 à 5 |

- **Fourchette d'incertitude large** : la borne haute tient compte des relances de revue observées (C5 : douze moments
  pour un seul fichier). La médiane plausible est d'environ **35 moments C**, soit **trois à quatre fois** le partage
  R-46.
- Chemin critique : L0 → L1 → L2 → L7, avec L4 après le préalable C5. L3, L5 et L6 peuvent avancer en parallèle une
  fois L0 figé.
- Ce chiffrage dépend des réponses Q-10, Q-13, Q-14 et Q-18.

#### (g) Questions au propriétaire (non tranchées)

**Gardées de la version 1** :
- **Q-1** Les invités reçoivent-ils aussi les **enregistrements et transcriptions** ? Aujourd'hui : non, lecteurs du
  projet seulement (R-46).
- **Q-2** Un invité **lit-il seulement**, ou peut-il **contribuer** (notes, ordre du jour, participants, compte rendu) ?
- **Q-3** Fusionnée dans Q-14 (MC63-K-4).
- **Q-4** **Plusieurs comptes sur un même poste** : la portée est-elle celle du **titulaire du jeton** ([P] : oui, seul
  compte authentifié), ou l'union des comptes employés sur le poste ?
- **Q-5** **Perte d'accès** : acceptez-vous qu'un poste **hors ligne** garde ses copies jusqu'à sa reconnexion ?
- **Q-6** **Métadonnées visibles de toute l'équipe** : noms des comptes et des rôles ; identifiants des projets cités
  par une affectation ou une permission (dont la date de création se lit dans l'identifiant). Acceptez-vous ce résidu,
  ou faut-il des identifiants opaques (non chiffré) ?
- **Q-7** Le **brouillon de compte rendu** est-il personnel (reste sur le poste) ou partagé entre lecteurs et invités ?
- **Q-8** Une **personne extérieure** à l'équipe reste un nom libre, sans accès : confirmez-vous ?
- **Q-9** **Priorité** : construire R-48 avant la finalisation et la refonte d'ergonomie (R-50), ou après ?

**Nouvelles** (MC63-K-2 à K-10) :
- **Q-10** (K-2) Un compte qui ne lit qu'**un type ou quelques objets** d'un projet reçoit-il le projet **entier**
  (i), ces **objets seulement**, en lecture seule (ii, plus coûteux), ou **rien** (iii, régression des droits par type
  ou objet en équipe) ?
- **Q-11** (K-2) Dans un projet lu, les objets **cachés par une règle** (« @moi ») restent-ils copiés sur le poste,
  masqués à l'écran seulement ?
- **Q-12** (K-2) **Dépendances** d'un projet non lu (« Lire les dépendances ») : que montrer — rien, ou l'extrémité
  seule (voir Q-13) ?
- **Q-13** (K-3) Que voit un lecteur de A d'un **objet de B dont A dépend** : rien ; son existence seule ; ou son titre
  et son état ?
- **Q-14** (K-4) **Ce que voit un invité** (hypothèse de la coordination, « à confirmer ») : objet, date, participants,
  ordre du jour (titres), notes, pièces jointes, **compte rendu publié** (qui contient les décisions et actions
  acceptées du projet) ; voit-il aussi les **propositions** et les **objets produits** par la réunion ?
- **Q-15** (K-4) L'invité voit-il le **nom du projet** ?
- **Q-16** (K-5) Les **sauvegardes et exports** déjà faits sur un poste ne peuvent pas être retirés : l'acceptez-vous ?
  Les **données propres** du poste (enregistrements personnels) liées à un projet dont l'accès est perdu sont-elles
  gardées ou retirées ?
- **Q-17** (K-7) Qui peut **héberger le point**, qui détient tout l'espace : un compte qui lit tout l'espace, ou une
  machine ou un compte du système dédiés ?
- **Q-18** (K-8) **Qui peut inviter** à une réunion ? Ajouter un membre comme participant lui donne-t-il l'accès
  automatiquement ?
- **Q-19** (E.2) Si l'invité peut contribuer (Q-2), acceptez-vous que ses contributions demandent d'être **en ligne** ?
- **Q-20** (K-10) Le point devient la **seule copie complète** : sa sauvegarde devient essentielle. Est-ce accepté ?

**À la coordination** :
- **C-1** reprise du module des réunions (M proposé ; la coordination en alternative) ;
- **C-2** attribution de la part non attribuée du reste de C5 ;
- **C-3** numérotation ADR-K11 ;
- **C-4** corrections de `CONTRACTS.md` §9.1 (1) et l. 440-441 ;
- **C-5** choix de MC63-K-11, repris au §H.

#### Choix réversibles notés (R-42)

**Gardés de la version 1** :
1. filtre au point, pour le compte du jeton ;
2. portée de chaque opération calculée au rejeu ;
3. état initial réduit ;
4. protocole 2 ;
5. nom ADR-K11.

**Nouveaux** :
6. deux modes de remise (projet entier par rejeu, copie reçue par document d'état) ;
7. rejeu reçu toléré pour les droits ;
8. tout changement de portée des projets passe par un nouvel état initial réduit (curseur global unique) ;
9. portée par défaut « origine seule » ;
10. préférence (I2) pour l'invitation ;
11. refus des espaces d'équipe antérieurs.

**Retirés** de la version 1 :
- le retrait synthétique ;
- le retrait en place avec suppression d'`events` ;
- l'état partiel d'un projet avec curseur par projet ;
- « invité = participant » tranché.

**Vérifié pour cette étude** : lecture du code et des documents cités, à `bd4ce87`. Aucun essai exécuté (documentation
seule, aucun code).

**Fichiers** : cette fiche seulement (entrée ajoutée au journal, et renvoi dans « ADR proposées »).

**Contrôle des chevauchements** (MC63-K-14) : `node scripts/controle/check-overlaps.mjs --chantier K` (01:06:04Z, avant ce commit) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).

### 2026-10-05T02:13Z — LIV-20261005-0215-K reçu (lu à 02:13Z ; MC64 : ADR-K11 version 2 recevable sous réserves, intégrée comme proposition dans `7bd9b46` ; à corriger avant présentation : MC64-K-2 à K-5, K-7 ; à écrire : K-1, K-6, K-8, K-9 ; texte consolidé (version 3), documentation seule ; assemblage fusionné)

### 2026-10-05T02:16Z — ADR-K11, version 3 (consolidée) — Réplication partielle par projet et réunions partagées (R-48) (étude de conception, LIV-20261005-0215-K ; **non appliquée**, en attente de l'accord du propriétaire)

**Statut** :
- étude seule : ni code, ni migration ;
- **texte autonome**, de §0 à (g) : il se lit sans les versions précédentes (MC64-K-5). Les versions 1 (« 2026-10-04T23:58Z ») et 2
  (« 2026-10-05T01:06Z ») restent au journal pour la trace, et **ce texte les remplace entièrement** ;
- une relecture indépendante des lignes corrigées suivra, puis la coordination présentera l'étude au propriétaire.

**Légende** :
- **[V]** vérifié dans le code ou la documentation à `b80e92e` (assemblage `7bd9b46` fusionné) ;
- **[H]** hypothèse ;
- **[P]** proposition de K ;
- **R-42** choix technique réversible noté ;
- **Q-n** question métier au propriétaire, non tranchée ;
- **C-n** point qui revient à la coordination.

**Constats des revues traités ici** :

| Constat | Section |
|---|---|
| MC63-K-1 | §A |
| MC63-K-2 | §C |
| MC63-K-3 | §D |
| MC63-K-4 | §E |
| MC63-K-5, MC63-K-6 | §B |
| MC63-K-7 | §F |
| MC63-K-8 | §E.4 |
| MC63-K-9 | §(f) |
| MC63-K-10 | §G |
| MC63-K-11 | §H |
| MC63-K-12 | §0 |
| MC63-K-13 | §I |
| MC63-K-15 | §A.5 |
| MC64-K-1 | §A.2 et §A.3 |
| MC64-K-2 | §E.1 et Q-3, Q-14 |
| MC64-K-3 | §B |
| MC64-K-4 | §I et Q-6, Q-15 |
| MC64-K-5 | ce texte autonome |
| MC64-K-6 | §A.6 |
| MC64-K-7 | §(f) |
| MC64-K-8 | §B.4, §E.2, §E.4, Q-2 |
| MC64-K-9 | §0 et §(e) |

#### 0. Décision du propriétaire et constat

**Décision R-48** (confirmée ; `docs/coordination/reponses/REP-20261004-2330-R-48.md`) :
1. une réunion d'un projet, dans un espace d'équipe, est vue par les comptes qui **lisent le projet** et par les
   **membres de l'équipe invités**, même sans accès au projet ;
2. **option (b)** : un poste ne reçoit que les projets que ses comptes peuvent lire ; une réunion n'est copiée que chez
   ses lecteurs et invités.

**Constat [V]** :

*Point et poste*
- **Le point ne filtre rien** : le tirage `pull(after)` rend toutes les opérations appliquées
  (`sync-server/authority.ts:612-623`) ; l'état initial est l'archive de sauvegarde **entière** (`backup.create`,
  `:194-204`).
- Le point note, pour chaque opération rejouée, les objets touchés (`entities`, `:562-587`). La table `events` porte un
  `project_id` (`core/migrations.ts:137`).
- **Le poste applique ce qu'il reçoit en rejouant la méthode** (`sync/service.ts:1375`, `source: 'received'`). Le rejeu
  passe par **les mêmes contrôles d'accès** qu'un appel direct (`api/dispatcher.ts:118-124`, `:242-251`). Une cible
  introuvable n'y accepte qu'une permission sur **tout l'espace** (`core/access/targets.ts:143`, `:152-159` ;
  `decision.ts:199`). La délégation d'un rôle se décide par les objets présents (`delegation.ts:39-46`).
- La réception **saute toute opération déjà connue** de `sync_ops` (`sync/service.ts:1367-1368`).
- Le retrait d'historique n'est admis que dans la copie d'état initial et l'espace rejoint, « et nulle part ailleurs »
  (`modules/types.ts:248`) ; il est relevé par le contrôle d'intégrité du journal.
- La concordance prend l'empreinte de **toutes** les lignes répliquées, sans notion de projet (`sync/concordance.ts`).
- Les migrations `sync.0001` à `sync.0010` existent ; les suivantes seront `sync.0011` et au-delà.

*Droits (UC-36)*
- Un **rôle** porte des permissions de portée `workspace | project | type | object`. Une **affectation** n'a que la
  portée espace ou projet (`api/access.ts:36`).
- `readsWithin` fait figurer un projet dont le compte ne lit qu'un type ou un objet (`access/service.ts:548-557`).
- La règle (c) du masque des dépendances montre une extrémité dont le compte ne lit pas le projet (`:487-523`,
  MC24-K-1).
- `access.assign` refuse un projet absent (`:1017`), comme la validation d'un rôle (`:831`). Ses événements portent
  `projectId: P` (`:998`, `:1043`).
- Les événements de **rôle** sont d'espace (`projectId: null`) mais **citent le nom des projets** (« le projet
  « *nom* » », `:861`, `:941-948`, `decision.ts:105-109`).

*Noyau*
- Le seul objet entre projets est le lien `depends_on`, avec une clé étrangère active vers l'objet de l'autre projet
  (`core/migrations.ts:105`, `foreign_keys = ON`). `foreign_key_check` refuse un état initial incohérent
  (`station.ts:125-129`).
- L'historique des dépendances entrantes (`modules/core/history.ts:43-48`, confié à R par CH-40) et le graphe du
  portefeuille utilisent les deux extrémités. Il n'existe aucune méthode de déplacement d'un objet entre projets.
- Les compteurs de références sont de portée **projet** (`ref_counters.project_id TEXT NOT NULL`).

*Réunions* (module du chantier C, **clos** ; registre UC29–UC34)
- Une réunion est une ligne `items` du noyau, plus des tables propres :
  - `meeting_details` (`project_id` → `projects`) ;
  - `meeting_agenda` (`item_id` → `items`) ;
  - `meeting_participants` (`name TEXT NOT NULL`, **aucun compte**) ;
  - `meeting_attachments` (sous `files/meetings/`, **sans colonne projet**) ;
  - `meeting_proposals` (`proposal_id` → `proposals`) ;
  - `meeting_minutes_drafts` ;
  - `meeting_minutes` (immuables).

  Une seule migration existe, `meetings.0001_init`.
- Le module **ne déclare pas de réplication**. Les **25** méthodes `meetings.*`, dont **18** écritures (catalogue), ne
  sont pas captées. Les méthodes du noyau `items.*` appliquées à l'objet d'une réunion déjà au point le sont : une
  réunion est donc **en partie** synchronisée, et l'écart de `CONTRACTS.md` §9.1 (1) n'est que partiel.
- L'état initial copie toutes les réunions à tous ceux qui rejoignent.
- Les méthodes lisent le projet et sa méthode (`meetings/service.ts:395-411`). `acceptProposal` crée une décision dans
  le projet et un lien `decided_in` (`:817-824`). `meetings.get` rend propositions et objets produits (`:368-369`).
- `meetings.list` exige un projet (`access/catalog.ts:225`).
- **Titre d'un point d'ordre du jour** : par défaut, « référence — titre » de l'objet du projet (`service.ts:497`).
- **Compte rendu publié** : selon le type de réunion, il contient les décisions et actions **validées**, les
  propositions **en attente avec leurs extraits** (type par défaut, `core/meetings/config.ts:62`, `minutes.ts:89-93`)
  et les propositions **écartées avec leur motif** (exemples, `examples.ts:22`).
- Fichiers et responsables : `src/core/meetings/config.ts` et `similarity.ts` sont confiés à R (CH-40) ; l'écran
  `src/renderer/features/meetings/MeetingView.tsx` appartient à la COORD (`UC30.ecran-reunion`).

*Enregistrements (M)*
- Tables répliquées de partage ; données propres au poste ; historique propre au poste (`stationEventKinds`,
  `recordings/index.ts:104`) ; `recordings.project_id REFERENCES projects` (`recordings/migrations.ts:43`).
- Partage en équipe par R-46 : contenu servi aux seuls lecteurs du projet ; retrait des copies reçues (R-46 C) ; titre
  et date aux seuls lecteurs (R-46 D), étendus aux invités par R-48.

*Hébergement (O)* : le point peut être lancé sur le poste d'un membre (`hosting/service.ts:2-3`).

**Numérotation (C-3)** : ADR-K9 (conflits C4) et ADR-K10 (changement de point, sortie) existent déjà ; cette étude est
donc ADR-K11.

#### A. Modèle : ce que reçoit un poste, et comment il l'applique

**Garantie offerte** [P] :
- **aucune donnée nouvelle n'est remise** à un poste hors de la portée de son compte, y compris entre un changement de
  portée et le réalignement (§A.6) ;
- le retrait de ce qui a déjà été remis est **coopératif** : un poste modifié, hors ligne ou restauré d'une ancienne
  sauvegarde garde ce qu'il avait (Q-5, Q-16).

**Portée d'un poste** : celle du compte **titulaire du jeton** (Q-4). Elle comprend :
- l'**espace** (lignes sans projet) ;
- les **projets entiers** (`projects.get` ; cas plus fins au §C) ;
- les **copies reçues** : réunions où le compte est invité (§E) et, selon Q-10, objets isolés lisibles.

**A.1 Deux modes de remise** [P, R-42] :

| Mode | Pour | Ce que remet le point | Application sur le poste |
|---|---|---|---|
| Projet entier | lecteurs du projet ; portée espace | les **opérations** | **rejeu de la méthode** ; le poste a tout le contexte du projet |
| Copie reçue | invités d'une réunion ; objets isolés si Q-10 (ii) | un **document d'état** construit par le point après chaque opération qui touche la réunion (ou les objets retenus par Q-14), filtré selon Q-3 et Q-14 | **remplacement entier** de la copie, gardée en **lecture seule** dans des tables de K propres au poste ; jamais dans `meeting_*`, `items` ou `projects` ; ni rejeu, ni clé étrangère vers le projet |

**A.2 Portée d'une opération** [P, R-42] :
- c'est la portée **des lignes répliquées qu'elle écrit**, selon la déclaration de portée de chaque table (L0) ;
- elle n'est jamais **élargie par ses événements** : `access.assign` écrit `access_assignments`, de portée espace, et
  reste donc de portée espace même si son événement porte `projectId: P` (MC64-K-1) ;
- un lien a la portée de ses **deux** extrémités (§D) ;
- les lignes écrites sont relevées **au point**, pendant le rejeu, par un journal de modifications de la transaction :
  - [H] l'extension « session » de SQLite par `node:sqlite`, si la version de Node embarquée l'offre ;
  - sinon des déclencheurs propres au point, posés seulement dans l'espace du point.

  À vérifier en tête du lot L1.
- Une opération est remise en mode projet entier seulement si **toutes** ses portées sont dans la portée du poste.
  Sinon, ce qui en est visible arrive par le §D ou par un réalignement (§B).

**A.3 Opérations de portée espace** (`access.*`) : remises à tous et rejouées partout, ce qui garde `access_*` identique
(concordance de la portée espace). [P] En rejeu **reçu** d'une opération de portée espace, le poste ne refait :
- **ni la décision d'accès** (contrôle `guardApi` du module d'accès, K) ;
- **ni la délégation** (`delegation.ts`) ;
- **ni les contrôles d'existence** d'un projet ou d'un objet cité (`access/service.ts:831`, `:1017`).

C'est la règle « le point fait foi » (MC34-M-3), étendue. Les contrôles restent entiers à l'origine et au point, avec le
même code. Tests :
- `access.assign` fait par un **administrateur de projet**, rejoué sur un poste sans P ;
- rôle avec une permission de portée `object`, rejoué sur un poste sans l'objet ;
- concordance de la portée espace ensuite ;
- opération qui **donne** l'accès à un projet absent, puis réalignement (§B).

**A.4 Réunions** :
- **Chez un invité**, les méthodes des réunions ne sont **jamais** rejouées. Le module des réunions fournit au point un
  port **« document d'invité »**, que le point appelle après chaque opération qui touche la réunion. Si Q-14 retient les
  objets produits, il l'appelle aussi après une opération sur ces objets : le point garde la relation « objet produit →
  réunion ».
- **Chez un lecteur du projet**, elles sont rejouées comme toute méthode, après une **vérification méthode par
  méthode** : les 18 écritures doivent donner le même résultat au rejeu (lot L4).

**A.5 Opération qui n'écrit aucune ligne répliquée** (MC63-K-15) : portée « origine seule ». Le point l'applique et la
garde ; il ne la remet à aucun autre poste.

**A.6 Entre le changement de portée et le réalignement** (MC64-K-6) [P] :
- dès que la portée calculée pour le compte diffère de celle qui a été servie au nœud, le point ne remet plus que les
  opérations dont la portée tient dans **l'intersection** des deux, avec le signal `scopeChanged` ;
- cela dure jusqu'au réalignement : rien de nouveau hors portée ne part.

Tests : perte d'accès (plus rien du projet perdu après le signal) ; gain d'accès (rien du projet gagné avant l'état
réduit).

#### B. Changement de portée : réalignement par un nouvel état initial réduit

[P, R-42] **Tout** changement de la portée « projets entiers » (gain ou perte) passe par un **nouvel état initial
réduit**. Il n'y a **ni retrait en place, ni curseur par projet** : aucun historique n'est retiré d'un espace ouvert, le
contrat (`types.ts:248`) est tenu, et un seul curseur global suffit.

**B.1 Ordre** (MC64-K-3) :
1. Signal `scopeChanged` reçu au tirage (§A.6).
2. Le poste **envoie d'abord** ses opérations non envoyées, ce qu'il peut.
3. Il demande l'état réduit au numéro **n**, qui suit les opérations acceptées. Cet état est cohérent : le point
   travaille en exclusion. Il le prépare dans un **dossier temporaire**, par le chemin de `sync.join` et
   `restoreWithoutStationData`.
4. Il y **reporte** :
   - **opérations encore en attente** (horloge, autre compte, ancien nœud, contenu à déposer) :
     - [P, R-42] **réapplication locale** sur l'état n (rejeu du poste lui-même), puisque la réception saute plus tard
       une opération connue (`sync/service.ts:1367`) ;
     - si elle échoue, l'opération est gardée avec la marque **« à appliquer au retour »** : elle est rejouée quand le
       point la renvoie, et la règle de saut l'excepte ;
     - les opérations **hors portée** sont gardées au journal avec le motif « hors de votre portée (accès retiré) » et
       ne sont **jamais** envoyées ;
   - **historique propre au poste** (`stationEventKinds`) : ajouté dans la copie préparée, avant son ouverture, avec
     sa plage relevée pour le contrôle d'intégrité du journal (extension du contrat `types.ts:248`, **C-6**, et de
     `backup/audit.ts`, A) ;
   - **conflits ouverts** sur des objets encore en portée. Ceux qui sont hors portée sont retirés, notés au journal ;
   - **données propres du poste** des projets encore en portée. Pour les projets sortis : Q-16 ;
   - **copies reçues** : gardées ; voir B.4.
5. Échange du dossier à la réouverture (renommage). **L'ancienne copie est supprimée entière**.

**B.2 Limites dites** :
- le réalignement retélécharge toute la portée (fréquence faible, coût réseau à dire) ;
- un réalignement interrompu reprend à la réouverture ;
- les sauvegardes et exports déjà faits gardent les données (Q-16) ;
- un poste hors ligne garde sa copie jusqu'à sa reconnexion (Q-5).

**B.3 Données propres d'un projet perdu** (Q-16) :
- **« retirées »** se fait sans migration ;
- **« gardées »** demande une **migration de M**, car `recordings.project_id REFERENCES projects` serait refusé par
  `foreign_key_check`. Elle est ajoutée au lot L4 et au chiffrage si le propriétaire la choisit.

**B.4 Copies reçues et changement de rôle** (MC64-K-8) :
- les copies reçues ne demandent pas de réalignement : une invitation donnée amène un document ; une invitation retirée
  amène le retrait de la copie, comme R-46 C ;
- au réalignement, elles sont **gardées** ;
- **invité → lecteur** : le projet arrive par le réalignement, et la copie reçue de la réunion est retirée ensuite : la
  réunion est désormais dans le projet ;
- **lecteur → invité** : le projet part par le réalignement, et le point remet le document d'invité.

#### C. Droits plus fins que le projet (Q-10 à Q-12)

Trois options, **à trancher par le propriétaire (Q-10)** :

| Option | Effet | Coût |
|---|---|---|
| (i) projet entier dès qu'une lecture le touche | rien ne régresse dans UC-36 ; le compte reçoit **tout** le projet, contre l'esprit de R-48 | faible |
| (ii) objets lisibles seulement, en **copies reçues** | le plus fidèle aux droits ; lecture seule de ces objets | **élevé** (§f) |
| (iii) projet entier seulement avec `projects.get` ; rien sinon | simple ; **régression** : les lectures par type ou objet ne servent plus d'un poste à l'autre | faible |

- **Règles sous condition** (« @moi ») dans un projet lu : les objets cachés par la règle restent copiés et sont
  masqués à l'écran (**Q-11**).
- **Règle (c)** du masque des dépendances : une extrémité hors portée n'est pas sur le poste. Elle n'est montrée qu'en
  extrémité de remplacement (§D) ; sinon la règle ne montre plus rien en équipe (**Q-12**).

#### D. Objets entre projets (Q-13)

Deux techniques, selon ce qu'un lecteur de A voit d'un objet de B dont A dépend :
- **(T1) rien** : un lien vers un objet hors portée n'est pas remis, et l'état réduit retire ces liens, ce qui garde la
  cohérence des clés étrangères. Pas de migration du noyau.
- **(T2) une extrémité de remplacement** : copie reçue minimale (identité ; existence seule, ou titre et état). Elle
  suppose de retirer ou de rediriger la clé étrangère `links.to_id → items` : **migration du noyau (COORD)**, lot L5.

L'historique des dépendances entrantes et le portefeuille n'affichent que ce que le poste détient.

#### E. Invités

**E.1 Contenu du document d'invité** (selon Q-3 et Q-14) :
- objet, date, type, participants, notes ;
- **ordre du jour** : son titre reprend par défaut « référence — titre » d'un objet du projet. Q-3 demande s'il est
  remis tel quel, remplacé par un intitulé neutre, ou laissé au choix de qui écrit l'ordre du jour. L'objet relié
  (`item_id`) n'est jamais remis ;
- **compte rendu publié** : selon le type de réunion, il contient les décisions et actions validées, les propositions
  **en attente avec leurs extraits**, et les propositions **écartées avec leur motif**. Q-14 propose trois options :
  compte rendu entier, compte rendu réduit pour l'invité (sections retenues), ou aucun compte rendu ;
- **propositions et objets produits** rendus par `meetings.get` : seulement si Q-14 les retient ; le document est alors
  recalculé après une opération sur ces objets (§A.4) ;
- **pièces jointes** : E.3 ;
- **nom du projet** : Q-15, en sachant que le nom d'un projet non lu est **déjà remis à toute l'équipe** par
  l'historique des rôles, sauf mesure du §I.

**E.2 Écrans et contrôle local** (MC64-K-8) :
- chez l'invité, la copie reçue est lue par un **chemin de lecture** que fournit le module des réunions ;
- la décision locale ne peut pas passer par la cible ordinaire, puisque le projet est introuvable sur le poste et
  qu'il ne resterait qu'une permission d'espace (`targets.ts:152-159`). Elle est rendue **par l'invitation**, décidée
  par le module d'accès (K, L3) ;
- un **point d'entrée** « Réunions où je suis invité » est nécessaire, car `meetings.list` exige un projet. Il est
  inscrit au lot L4 (écran de la COORD et du responsable des réunions).

**E.3 Pièces jointes et contenus** :
- la route des contenus du point (`authority.ts:655`) sert aussi l'invité d'une réunion qui désigne le contenu, par le
  port « invités d'un objet » (§e, L0) ;
- `meeting_attachments` reçoit une colonne ou une règle de projet (migration du module des réunions) ;
- les réunions seraient le **premier** module à déclarer des `managedFiles`, ce qui dépend du **reste ouvert de C5**
  (registre `UC42.fichiers-c5`).

**E.4 Qui invite** (Q-18) :

| Technique | Fonctionnement | Effet |
|---|---|---|
| (I1) participant relié = invité | toute personne qui écrit la réunion donne l'accès | simple ; si Q-2 permet à l'invité de modifier les participants, **un invité invite à son tour** |
| (I2) capacité « Inviter à une réunion » (nouvelle règle UC-36, accordée par défaut aux administrateurs du projet) | le participant relié porte une marque « invité », posée seulement avec cette capacité ; permission dérivée de lecture, de portée `object` | droit d'inviter distinct, décidé par UC-36, tracé |
| (I3) permission de rôle de portée `object` existante | un rôle par réunion invitée | aucune notion nouvelle ; lourd à l'écran ; invitation absente de la réunion |

Préférence technique de K : **(I2)**. La décision métier reste au propriétaire.

**E.5 Contribution d'un invité** (si Q-2 la permet) :
- écritures envoyées au point **sans application locale** : l'invité n'a pas le projet ;
- c'est un **chemin nouveau**, car il n'y a aucun identifiant créé à imposer (`dispatcher.ts:216`). Le point les
  exécute comme un appel direct, sous le compte de l'invité et avec sa permission d'invité ;
- le résultat revient par un nouveau document ; contribution **en ligne seulement** (Q-19) ;
- les écritures qui créent des objets du projet, comme `acceptProposal`, sont **exclues par défaut** : à trancher avec
  Q-2.

#### F. Point hébergé sur un poste membre (Q-17)

Ce poste détient **tout** l'espace dans le dossier du point, ce qui contredit R-48 (b) pour son utilisateur.
- [P] Le dire à l'écran d'hébergement (O).
- Q-17 : qui peut héberger le point ?

#### G. Résilience (Q-20)

Le point devient **la seule copie complète**. Un projet qu'aucun poste ne lit n'existe qu'au point, et sa sauvegarde
(UC-03, O) devient essentielle. C'est une limite de **durabilité**, distincte de R-46 F, qui est une limite de
confidentialité.
- [P] Sauvegarde du point planifiée et dite à l'écran d'hébergement (O).

#### H. Espaces d'équipe existants

Choix réversible de la coordination, repris (R-42) : aucun espace réel n'est en équipe (R-46 E).
- Le protocole 2 **refuse** les espaces d'équipe antérieurs et fait **rejoindre** de nouveau ; il n'y a pas de mise à
  niveau sur place.
- L'ancien espace peut être gardé, ouvert en mode individuel.
- Les réunions locales jamais envoyées sont ainsi hors sujet.

#### I. Métadonnées visibles de toute l'équipe (Q-6, Q-15)

- **Identifiants opaques** (`CONTRACTS.md:440-441`) : avec R-48, les lignes de partage des enregistrements sont de
  portée projet, remises aux seuls lecteurs. **La mesure devient sans objet pour le partage** (C-4).
- **Résidu des lignes de portée espace** : noms des comptes et des rôles ; identifiants de projet cités par les
  affectations et les permissions (UUID v7 datés, MC34-M-1) ; **noms des projets** cités dans les **textes des
  événements de rôle** (`access/service.ts:861`, `:941-948`). Ces événements sont d'espace : l'état initial réduit les
  garde.
- Mesures possibles pour les noms (MC64-K-4) [P] :
  - **(N1)** écrire désormais ces événements **sans nom** (identifiant seul), le nom étant composé à l'affichage pour
    qui lit le projet. Les événements déjà écrits gardent leurs noms ; l'historique est en ajout seul ;
  - **(N2)** accepter le résidu, et le dire.

  Réécrire les textes dans la copie réduite n'est pas proposé : ce serait une modification d'historique hors du retrait
  admis.
- Q-6 couvre les **noms** comme les identifiants. Q-15 le rappelle.
- Test (si N1) : un état réduit pour un compte qui ne lit pas P ne contient le nom de P dans aucun événement écrit
  après la mesure.

#### (b) Réunions synchronisées vers lecteurs et invités — synthèse

- **Déclaration de réplication du module des réunions** (L4) :
  - tables répliquées : `meeting_details`, `meeting_agenda`, `meeting_participants`, `meeting_proposals`,
    `meeting_minutes` (insertion seule au rejeu, à vérifier avec les déclencheurs) ;
  - `meeting_minutes_drafts` : Q-7 ;
  - pièces jointes par les fichiers gérés C5.
- **Lecteurs** : mode projet entier (§A).
- **Invités** : copie reçue (§A.1, §E).
- **Enregistrements et transcriptions** : inchangés (R-46, lecteurs du projet), sauf réponse contraire à **Q-1** ;
  titre et date étendus aux invités (registre, suite de R-48).

#### (c) Participant relié à un compte de l'équipe

- [P] `meeting_participants.account_id TEXT NULL`, et selon E.4 une marque « invité » (migration `meetings.0002`). Le
  **nom libre** reste possible pour une personne extérieure, sans accès (Q-8), et reste écrit à côté.
- L'écran permet de choisir un **membre de l'équipe** ou d'écrire un **nom libre**. Le nom affiché d'un membre est celui
  de son compte (renommage suivi). Un compte désactivé garde la ligne mais n'a plus aucun accès.
- Retirer le participant, ou délier le compte, retire l'invitation (§B.4).

#### (d) Effets sur ce qui existe

| Partie | Effet | Responsable au registre |
|---|---|---|
| Journal d'opérations | Motif « hors de votre portée (accès retiré) » ; marque « à appliquer au retour » (§B.1) ; numéros sautés admis au tirage | K |
| Conflits (C4, ADR-K9) | Conflits encore en portée reportés au réalignement ; les autres retirés et notés au journal ; inchangés au point | K |
| Fichiers par empreinte (C5) | Contenu d'un projet hors portée jamais demandé ; magasin local refait par l'état réduit ; pièces jointes des réunions servies aux invités | K ; modules déclarants |
| Partage des enregistrements (R-46) | Règles inchangées, sauf Q-1 ; titre et date étendus aux invités ; données propres d'un projet perdu selon Q-16 | M (module), K (flux) |
| Droits (UC-36) | Rejeu reçu « le point fait foi » pour la portée espace ; invitation (E.4) ; décision locale de la copie reçue ; option de Q-10 ; règle (c) selon Q-12 | K |
| Historique | Ajout seul tenu ; historique propre au poste reporté au réalignement (C-6) ; noms de projets dans les événements de rôle (§I) | K ; COORD (contrat) ; A (`backup/audit.ts`) |
| Point (O) | Seule copie complète (§G) ; avertissement d'hébergement (§F) ; tirage et état initial par compte ; protocole 2 | K (autorité), O (hébergement) |
| Espaces d'équipe existants | Refus et nouvelle jonction (§H) | K |
| Contrat | Portée par table ; ports « document d'invité » et « invités d'un objet » ; protocole 2 ; extension du retrait et de l'ajout d'historique (C-6) ; `CONTRACTS.md` §9.1 (1) et l. 440-441 (C-4) | COORD |
| Sauvegarde d'un poste | Ne contient que sa portée ; restaurée ailleurs, c'est un espace partiel (à dire) | A (`UC03.sauvegarde`) |

#### (e) Lots

**Port « invités d'un objet »** (un seul responsable par rôle) : **déclaré** au contrat (COORD, L0), **fourni** par le
module des réunions (L4), **consommé** par le module d'accès et par le point (K, L1 et L3).

| Lot | Contenu | Fichiers (responsable au registre) | Migrations | Tests | Risques |
|---|---|---|---|---|---|
| L0 Contrat | Portée par table (dont lien à deux extrémités) ; ports « document d'invité » et « invités d'un objet » ; règle du rejeu reçu de portée espace ; ajout d'historique propre au poste à la préparation (C-6) ; protocole 2 ; motifs du journal ; §9 réécrit | `src/backend/modules/types.ts`, `docs/CONTRACTS.md` (COORD) ; `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/core/sync/journal.ts` (K) ; déclarations de portée dans `src/backend/modules/core/index.ts` (COORD), `access/index.ts` (K), `recordings/index.ts` (**M**), `meetings/index.ts` (responsable des réunions) | — | chaque table répliquée a une portée ; refus d'une table sans portée | contrat partagé : un seul responsable à la fois |
| L1 Point | Relevé des lignes écrites au rejeu ; portée par opération ; tirage par compte et intersection (§A.6) ; signal ; état réduit cohérent (clés étrangères) ; documents d'invité ; route des contenus étendue | `src/backend/sync-server/**`, `src/backend/modules/sync/**` (K) | `sync.0011` (portées par opération ; portée servie par nœud) | rien hors portée, au tirage comme à l'état initial ; `access.assign` reste d'espace ; lien entre deux projets ; opération sans ligne répliquée ; intersection pendant le changement | disponibilité du relevé des modifications dans `node:sqlite` [H] ; coût par opération |
| L2 Poste | Réalignement (§B : envoi, état n, réapplication, marque « à appliquer au retour », report de l'historique propre, des conflits, des données propres et des copies reçues, échange) ; copies reçues ; journal ; concordance par portée ; refus des espaces du protocole 1 | `src/backend/modules/sync/**`, `src/renderer/features/sync/**` (K) ; `src/backend/modules/backup/audit.ts` (A) pour l'historique reporté | `sync.0012` (copies reçues ; marque des opérations) | perte puis gain ; opération en attente réappliquée ; échec de réapplication puis retour ; historique propre reporté et contrôle d'intégrité vert ; conflit reporté ; invité devenu lecteur et l'inverse | réalignement interrompu ; disparition momentanée d'écritures non réappliquées |
| L3 Droits | Rejeu reçu « le point fait foi » (décision, délégation, existence) ; invitation (E.4) ; décision locale de la copie reçue ; décision de la route des contenus ; option de Q-10 ; règle (c) selon Q-12 | `src/core/access/**`, `src/backend/modules/access/**`, `src/renderer/features/access/**` (K) | — | table de décision de l'invité ; rejeu d'`access.assign` d'un administrateur de projet sans P ; rôle de portée objet sans l'objet | élargissement involontaire d'une permission `object` |
| L4 Réunions | Réplication déclarée ; vérification du rejeu des 18 écritures ; port « document d'invité » ; port « invités d'un objet » ; participant relié à un compte ; lecture de la copie reçue ; « Réunions où je suis invité » ; pièces jointes par C5 ; contribution de l'invité si Q-2 | `src/backend/modules/meetings/**`, `src/core/meetings/**` **sauf** `config.ts` et `similarity.ts` (R, CH-40) — module du chantier C, clos : **M proposé** (C-1) ; `src/renderer/features/meetings/MeetingView.tsx` (**COORD**) ; `src/backend/modules/recordings/**` (M) si Q-16 « gardées » | `meetings.0002` (`account_id`, marque d'invitation, colonne projet des pièces jointes) ; migration de M si Q-16 « gardées » | réunion vue par lecteur et invité, jamais par un tiers ; document selon Q-3 et Q-14 ; recalcul après une opération sur un objet produit ; pièce jointe servie à l'invité | **dépend du reste de C5** ; premier module à déclarer des `managedFiles` ; immuabilité du compte rendu au rejeu |
| L5 Noyau | Extrémités entre projets (T1 ou T2) ; dépendances entrantes ; portefeuille ; événements de rôle sans nom si N1 | `src/backend/modules/core/**`, `src/core/domain/**` (COORD) ; `src/backend/modules/core/history.ts` (R, CH-40) ; `access/service.ts` pour N1 (K) | migration du noyau si T2 | état réduit sans lien orphelin ; extrémité de remplacement ; aucun nom de P non lu (N1) | migration du noyau sur un contrat très employé |
| L6 Hébergement | Avertissement ; sauvegarde du point | O (`src/backend/modules/hosting/**`) | — | message d'hébergement | — |
| L7 Preuve | e2e : deux postes, deux comptes, un invité ; vérification à deux instances ; documentation | K ; Q (`UC42.verif-deux-instances`) | — | parcours complets | — |
| Préalable C5 | Reste ouvert de `UC42.fichiers-c5` | K, et part non attribuée (C-2) | — | présence au point avant l'envoi et le rejeu | bloque les pièces jointes de L4 |

#### (f) Chiffrage (ordre de grandeur [H])

- Références de cette fiche : le partage R-46 / K-14 a pris une dizaine de moments C (MC28 à MC37) ; le magasin C5 seul,
  une douzaine (MC47 à MC58).

**Base** (réponses « minimales » : Q-1 non, Q-2 lecture seule, Q-10 (i) ou (iii), Q-13 T1, Q-14 sans objets produits,
Q-16 « retirées ») :

| Lot | Moments C |
|---|---|
| L0 | 2–3 |
| L1 | 5–8 |
| L2 | 6–9 (report de l'historique propre et réapplication compris) |
| L3 | 2–4 |
| L4 | 6–10 |
| L5 | 1–2 |
| L6 | 1–2 |
| L7 | 2–3 |
| Préalable C5 | 2–4 |
| **Total de base** | **≈ 27 à 45** |

**Suppléments selon les réponses** (MC64-K-7) :

| Réponse | Supplément (moments C) | Raison |
|---|---|---|
| Q-1 « oui » | +3 à 5 | les flux R-46 servent les invités (M et K) |
| Q-2 contribution (avec Q-19) | +3 à 5 | chemin nouveau d'écriture sans application locale, droits d'écriture de l'invité |
| Q-10 (ii) | +3 à 5 | copies reçues d'objets |
| Q-13 T2 | +2 | migration du noyau et extrémités |
| Q-14 avec objets produits | +1 à 2 | recalcul du document |
| Q-16 « gardées » | +1 à 2 | migration de M |
| §I mesure N1 | +1 | événements de rôle sans nom |

- **Fourchette** : de **27** (base basse) à **≈ 67** (base haute et toutes les options). La médiane plausible de la
  base est d'environ **35** moments C, soit trois à quatre fois le partage R-46. L'incertitude est large : relances de
  revue, relevé des modifications [H].
- **Chemin critique** : L0 → L1 → L2 → L7, avec L4 après le préalable C5. L3, L5 et L6 peuvent avancer en parallèle une
  fois L0 figé.

#### (g) Questions au propriétaire (non tranchées)

- **Q-1** Les invités reçoivent-ils aussi les **enregistrements et transcriptions** de la réunion ? Aujourd'hui : non,
  lecteurs du projet seulement (R-46).
- **Q-2** Un invité **lit-il seulement** la réunion, ou peut-il y **écrire** ? Si oui, lesquelles de ces écritures :
  notes, ordre du jour, participants (sous I1, modifier les participants revient à inviter : voir Q-18), compte rendu,
  examen des propositions (qui crée des objets du projet) ?
- **Q-3** **Titres de l'ordre du jour** : un point repris d'un objet du projet porte par défaut sa référence et son
  titre. Chez l'invité, ce titre est-il remis tel quel, remplacé par un intitulé neutre, ou laissé au choix de qui
  écrit l'ordre du jour ?
- **Q-4** **Plusieurs comptes sur un même poste** : la portée est-elle celle du **titulaire du jeton** ([P] : oui, seul
  compte authentifié), ou l'union des comptes employés sur le poste ?
- **Q-5** **Perte d'accès** : acceptez-vous qu'un poste **hors ligne** garde ses copies jusqu'à sa reconnexion ?
- **Q-6** **Métadonnées visibles de toute l'équipe** : noms des comptes et des rôles ; identifiants des projets cités
  par les affectations et permissions (dont la date de création se lit dans l'identifiant) ; **noms des projets** cités
  dans l'historique des rôles. Acceptez-vous ce résidu ? Pour les noms, préférez-vous des événements désormais écrits
  sans nom (N1, les anciens gardant le leur) ? Pour les identifiants, faut-il des identifiants opaques (non chiffré) ?
- **Q-7** Le **brouillon de compte rendu** est-il personnel (reste sur le poste) ou partagé entre lecteurs et invités ?
- **Q-8** Une **personne extérieure** à l'équipe reste un nom libre, sans accès : confirmez-vous ?
- **Q-9** **Priorité** : construire R-48 avant la finalisation et la refonte d'ergonomie (R-50), ou après ?
- **Q-10** Un compte qui ne lit qu'**un type ou quelques objets** d'un projet reçoit-il le projet **entier** (i), ces
  **objets seulement**, en lecture seule (ii, plus coûteux), ou **rien** (iii, régression des droits par type ou objet
  en équipe) ?
- **Q-11** Dans un projet lu, les objets **cachés par une règle** (« @moi ») restent-ils copiés sur le poste, masqués à
  l'écran seulement ?
- **Q-12** **Dépendances** d'un projet non lu (« Lire les dépendances ») : que montrer — rien, ou l'extrémité seule
  (selon Q-13) ?
- **Q-13** Que voit un lecteur de A d'un **objet de B dont A dépend** : rien ; son existence seule ; ou son titre et son
  état ?
- **Q-14** **Compte rendu publié chez l'invité** : selon le type de réunion, il contient les décisions et actions
  validées, les propositions **en attente avec leurs extraits**, et les propositions **écartées avec leur motif**.
  L'invité reçoit-il le compte rendu entier, un compte rendu réduit (quelles sections), ou aucun compte rendu ? Voit-il
  aussi les **propositions** et les **objets produits** par la réunion ?
- **Q-15** L'invité voit-il le **nom du projet** ? Sachez que, sans la mesure N1 (Q-6), toute l'équipe reçoit déjà les
  noms des projets par l'historique des rôles.
- **Q-16** Les **sauvegardes et exports** déjà faits sur un poste ne peuvent pas être retirés : l'acceptez-vous ? Les
  **données propres** du poste (enregistrements personnels) liées à un projet dont l'accès est perdu sont-elles
  **retirées**, ou **gardées** ? « Gardées » demande une migration du module des enregistrements (coût au §f).
- **Q-17** Qui peut **héberger le point**, qui détient tout l'espace : un compte qui lit tout l'espace, ou une machine ou
  un compte du système dédiés ?
- **Q-18** **Qui peut inviter** à une réunion ? Ajouter un membre comme participant lui donne-t-il l'accès
  automatiquement ?
- **Q-19** Si l'invité peut écrire (Q-2), acceptez-vous que ses écritures demandent d'être **en ligne** ?
- **Q-20** Le point devient la **seule copie complète** : sa sauvegarde devient essentielle. Est-ce accepté ?

**À la coordination** :
- **C-1** reprise du module des réunions (M proposé ; la coordination en alternative) ;
- **C-2** attribution de la part non attribuée du reste de C5 ;
- **C-3** numérotation ADR-K11 ;
- **C-4** `CONTRACTS.md` §9.1 (1) (synchronisation partielle des réunions) et l. 440-441 (mesure sans objet pour le
  partage) ;
- **C-5** refus des espaces d'équipe antérieurs (§H) ;
- **C-6** extension du contrat de l'historique propre au poste : **ajout** dans la copie préparée au réalignement, et
  son contrôle d'intégrité (A).

#### Choix réversibles notés (R-42)

1. Filtre au point, pour le compte du jeton.
2. Portée d'une opération = portée des **lignes répliquées écrites**, relevées au rejeu, jamais élargie par ses
   événements.
3. Deux modes de remise : projet entier par rejeu ; copie reçue par document d'état.
4. Rejeu reçu « le point fait foi » pour la portée espace : ni décision, ni délégation, ni contrôle d'existence.
5. Tout changement de portée des projets passe par un nouvel état initial réduit, avec un curseur global unique.
6. Intersection des portées entre le signal et le réalignement.
7. Réapplication locale des opérations en attente, sinon marque « à appliquer au retour ».
8. Historique propre au poste reporté dans la copie préparée.
9. Portée « origine seule » d'une opération sans ligne répliquée.
10. Préférence (I2) pour l'invitation.
11. Refus des espaces d'équipe antérieurs.
12. Événements de rôle sans nom (N1), proposé.
13. Protocole 2.
14. Nom ADR-K11.

**Vérifié pour cette étude** : lecture du code et des documents cités, à `b80e92e`. Aucun essai exécuté
(documentation seule).

**Fichiers** : cette fiche seulement (entrée ajoutée au journal ; renvoi mis à jour dans « ADR proposées »).

**Contrôle des chevauchements** : `node scripts/controle/check-overlaps.mjs --chantier K` (02:16:47Z, avant ce commit) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).

### 2026-10-05T03:10Z — LIV-20261005-0310-K reçu (lu à 03:10Z ; MC65 : ADR-K11 v3 recevable sous réserves, intégrée comme proposition dans `902f5ef` et présentée au propriétaire ; aucune relance : attente de ses réponses ; MC65-K-1 à K-6 à reprendre en tête des lots L0 à L2 après ses réponses ; C-3 accepté ; assemblage fusionné ; `check-overlaps --chantier K` 03:10:50Z : 0 bloquant)

### 2026-10-05T06:57Z — LIV-20261005-0700-K reçu (lu à 06:57Z ; recette Windows du 2026-10-05 sur `755e5bf3` : RW-K-1, RW-K-2 confirmés sous Windows ; neuf assertions des essais C5 en échec, RW2-K-1 à K-4 ; assemblage fusionné)

### 2026-10-05T07:13Z — Compte rendu LIV-20261005-0700-K : recette Windows RW2-K-1 à RW2-K-4 ; mutations 4/4

**UC** : synchronisation C7 (e) et UC-42 (`UC42.fichiers-c5`). Assemblage `f76fbd9` fusionné (`8658813`) *(corrigé, revue MC66-K-4 : `755e5bf3` était déjà dans la branche)*. Code et
essais : `8b257a4`.

**Fait** (choix R-42 de la coordination suivis ; un choix tranché pour RW2-K-4) :
- **RW2-K-1** (`tests/integration/sync-historique-poste.test.ts`) : les dossiers sont créés un à un ; chaque entrée
  réellement créée est rattachée au nom demandé qui l'a créée (`createEntries`), et chaque nom qui n'a rien créé est
  rattaché à l'entrée qu'il désigne (même inode). **Attente stricte et littérale inchangée** là où le dossier d'essai
  distingue tous les noms (Linux). Sinon (`expectNarrowRemoval`) : une **sonde de casse** du dossier d'essai doit
  confirmer qu'il est insensible à la casse (une fusion sous Linux fait échouer l'essai) ; chaque entrée réelle est
  jugée par le nom qui l'a créée ; aucun double retrait ; dossiers gardés présents ; un nom fondu dans une entrée doit
  appartenir à la même catégorie (retiré avec un retiré), sauf un nom à point final si le système le retire à la création
  (issue possible, non affirmée : revue MC66-KW-1). Le
  produit n'est pas modifié : `removeStationData` lit les noms réels (`readdirSync`) et compare par
  `NFC → majuscules → minuscules`.
- **RW2-K-2** (`sync-magasin-espace.test.ts`, `expectMode`) : hors Windows, mode POSIX exact (14 attentes, inchangées) ;
  sous win32, l'attribut que Windows garde : lecture seule (`0o444`) si le mode attendu n'a pas d'écriture, sinon
  `0o666`, comme RW-R-1.
- **RW2-K-3** (`trySwap`, MC51-K-6, MC52-K-4 M5, MC54-L-1) : l'échange du dossier pendant la copie est tenté ; s'il
  réussit (POSIX, ou Windows s'il le permet), **toutes les attentes d'origine** s'appliquent. Seul un refus du système
  sous win32 (`EPERM`, `EBUSY`, `EACCES`) mène à l'autre branche, qui prouve : copie intacte (empreinte des 16 Mio
  attendue, `has` vrai), rien écrit dehors. Toute autre erreur, ou un refus hors Windows, fait échouer l'essai. Aucune
  garde nouvelle : là où le système refuse, l'échange n'a pas lieu ; là où il l'accepte, les gardes existantes sont
  exercées par les attentes d'origine.
- **RW2-K-4** (`src/backend/content-store/store.ts`, `requireComponentLengths`) : **choix : le magasin borne lui-même**
  chaque composant du chemin de l'espace à **255 octets UTF-8** (même règle que les segments de `materialize`), au
  début de `located`, `stage` et `cleanTemporaries`. Même réponse sur tous les systèmes : `VALIDATION` « … : nom ou
  chemin trop long pour le système. » Raison : une réponse « absent » sous Windows et une erreur ailleurs pour le même
  chemin serait un comportement de produit différent selon le poste ; l'essai MC53-K-4 reste inchangé et strict.
  ~~Limite écrite : sous Windows, un nom non ASCII de 128 à 255 caractères…~~ *(inexacte, revue MC66-K-2 : le refus
  commençait dès 86 caractères de 3 octets et 64 emojis ; la règle exacte était « plus de 255 octets UTF-8 et au plus 255
  unités UTF-16 ». Limite levée par MC66-K-1 : borne selon le système, voir le compte rendu MC66.)*

**Essais qui tournent différemment sous win32** (aucun sauté, aucun affaibli sous POSIX) :
| Essai | Linux / POSIX | win32 |
|---|---|---|
| MC50-C-1, C-2, MC49-C-5 (`sync-historique-poste`) | attente stricte littérale (tous les noms distincts) | attente sur les entrées réelles après sonde de casse : `ENREGISTRÉS` fondu dans `Enregistrés` ; `enregistrés.` gardé à part ou fondu selon ce que fait Windows (non affirmé, MC66-KW-1) ; retirés `Enregistrés`, `Enregistrés` ; gardé `ｅｎｒｅｇｉｓｔｒéｓ` |
| 14 attentes de mode (`sync-magasin-espace`, `expectMode`) | mode exact (`0o600`, `0o400`, …) | `0o444` si lecture seule attendue, sinon `0o666` |
| MC51-K-6, MC52-K-4 (M5), MC54-L-1 (`trySwap`) | échange réalisé, attentes d'origine | si le système refuse l'échange : copie intacte, rien dehors ; sinon attentes d'origine |
| MC53-K-4 | inchangé | inchangé (même `VALIDATION`, par la borne du magasin) |

**Vérifié** (Linux seulement) :
- `typecheck` conforme ; `sync-magasin-espace`, `sync-historique-poste` : **47 réussis, 1 sauté** (root, 07:01:38Z) ;
  sous un compte sans privilège (uid 4321, `setpriv`) : **42 réussis, 6 sautés** (sauts existants « root » et
  « win32 », 07:03:28Z) ; `contrat-c5`, `sync-contents`, `sync-point-magasin` : **26 réussis**.
- Mutations (`mut-rw2.py`, worktree jetable de `8b257a4`, TMPDIR privé, 07:02:50Z → 07:03:18Z) : **4/4 détectées**.
- ~~Non observable sous Linux : le retrait de l'appel de `requireComponentLengths`~~ *(inexact, revue MC66-K-3 :
  observable avec un dossier parent absent avant le composant long ; essai ajouté au compte rendu MC66)* ; l'élargissement de `trySwap` à tout système (l'échange n'échoue pas sous
  Linux). La mutation 4 prouve seulement que la borne est branchée sur les trois entrées.
- `check-overlaps --chantier K` (07:03:35Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (07:03:48Z → 07:13:47Z, sur `8b257a4`) : **vert** — vitest 253 fichiers réussis, 1 sauté ; 2750 essais réussis, 36 sautés ; e2e 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (prochaine recette ; non affirmable d'ici) : les quatre lignes du tableau ; en
particulier que NTFS refuse bien l'échange dans les trois essais (sinon les attentes d'origine s'appliquent et
diront si une garde manque), et que la sonde de casse rend vrai.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`,
`tests/integration/sync-historique-poste.test.ts`, cette fiche.

Script des mutations RW2 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites RW2 (recette Windows du 2026-10-05 : sonde de casse, modes, borne des composants). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-rw2.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('RW2-K-1 sonde : fusion supposée partout (attente stricte jamais appliquée)', T_HP,
   "  const distinct = merged.length === 0 && [...creator].every(([entry, name]) => entry === name);", "  const distinct = false;", [T_HP]),
  ('RW2-K-1 produit : comparaison sans repli de casse', STA,
   "  const narrow = (name: string) => name.normalize('NFC').toUpperCase().toLowerCase();", "  const narrow = (name: string) => name.normalize('NFC');", [T_HP]),
  ('RW2-K-2 attente du mode : branche Windows appliquée hors Windows', T_MS,
   "  if (process.platform === 'win32') expect(mode, path).toBe(posixMode & 0o200 ? 0o666 : 0o444);", "  if (process.platform !== 'win32') expect(mode, path).toBe(posixMode & 0o200 ? 0o666 : 0o444);", [T_MS]),
  ('RW2-K-4 borne des composants portée à 20 octets (garde branchée sur les entrées)', STO,
   "  if (parts.some((c) => Buffer.byteLength(c, 'utf8') > 255))", "  if (parts.some((c) => Buffer.byteLength(c, 'utf8') > 20))", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-05T08:22Z — LIV-20261005-0830-K reçu (lu à 08:23Z ; MC66 : `9e9fa8d` intégré, levée sous réserves ; MC66-K-1 borne selon le système, K-2 à K-4 fiche, KW-1, KW-2, KW-6/K-7 ; assemblage `6730ecd` fusionné)

### 2026-10-05T08:36Z — Compte rendu LIV-20261005-0830-K (MC66) : borne des composants selon le système ; mutations 6/6

**UC** : synchronisation C7 (e) et UC-42 (`UC42.fichiers-c5`). Assemblage `6730ecd` fusionné (avance rapide). Code et
essais : `cbf87b3`.

**Fait** (choix R-42 de la coordination suivis) :
- **MC66-K-1** (`src/backend/content-store/store.ts`) : `componentTooLong(composant, plateforme)` exportée, fonction
  pure : sous `win32`, refus au-delà de **255 unités UTF-16** (`String.length`, règle de NTFS, FAT, exFAT) ; ailleurs,
  au-delà de **255 octets UTF-8** (inchangé). `requireComponentLengths` l'applique à chaque composant du chemin de
  l'espace, avant tout accès au disque, au début de `located` (`has`, `pathOf`, `materialize`), `stage` et
  `cleanTemporaries`. Même `VALIDATION` partout, exactement quand le système refuserait ; message qui nomme la règle et
  le remède : « … : un nom de dossier du chemin de l’espace dépasse la longueur admise par le système (255 caractères
  sous Windows, 255 octets ailleurs) ; raccourcissez ce nom. » (`COMPONENT_TOO_LONG_MESSAGE`). Le cas de 300 caractères
  de la recette reste refusé partout (MC53-K-4 inchangé). Un nom admis par le système fonctionne partout.
  **Limite écrite** (revue MC66-K-6, sans suite demandée) : un volume monté sous Linux ou macOS qui compte en UTF-16
  (vfat, exfat, ntfs3, CIFS, HFS+) peut admettre un nom de plus de 255 octets ; le magasin le refuse avec ce message.
- **MC66-K-3** (`sync-magasin-espace.test.ts`) : deux essais. (1) Règle pure pour `linux`, `darwin` et `win32` :
  255/256 « a », 127/128 « é », 85/86 « ’ », 64 emojis, 127 emojis + « a » (255 unités), 128 emojis, 256 « é ».
  (2) Borne épinglée sous Linux : dossier parent absent avant un composant de 300 « x » : `has`, `pathOf`,
  `cleanTemporaries`, `stage`, `materialize` rendent la `VALIDATION` exacte (code et message par opération) ; sans la
  borne, `has` rendrait faux et `cleanTemporaries` 0. Limite : 255 « x » admis (`has` faux, 0 nettoyé), 256 refusé ;
  128 « é » refusé hors Windows, admis (`has` faux) sous Windows. Rien n'est créé.
- **MC66-K-2, K-3, K-4, KW-1** (fiche) : compte rendu RW2 corrigé en place, passages inexacts barrés et renvoyés à la
  revue : assemblage réellement fusionné par `8658813` (`f76fbd9`) ; limite écrite inexacte, levée par K-1 ; borne
  observable sous Linux ; `enregistrés.` non affirmé.
- **MC66-KW-1** (`sync-historique-poste.test.ts`) : les commentaires n'annoncent plus que Windows retire le point final ;
  les deux issues restent admises, la prochaine recette dira laquelle a lieu.
- **MC66-KW-2** : `createEntries` compare l'identité par `statSync(…, { bigint: true })`, `dev` et `ino`.
- **MC66-KW-6, K-7** : `trySwap(pending, de, vers, ensuite)` : le renommage puis l'étape suivante (lien ou dossier).
  Seul un refus du **renommage** sous win32 mène à la branche « refusé par le système » ; toute autre erreur est
  relancée avec l'étape nommée (« Échange du dossier, étape « après le renommage » : … »), après attente de la copie
  en cours (plus de copie qui continue pendant le nettoyage).
- **MC66-KW-7** : indentation corrigée.
- **MC66-K-5** (information) : borne fixée par ce commit ; la coordination peut compléter le commentaire du contrat
  `FilesPort` (`src/backend/modules/types.ts`, hors de mes fichiers) : `has`, `pathOf`, `stage` et `materialize`
  rendent `VALIDATION` (`COMPONENT_TOO_LONG_MESSAGE`) pour un composant du chemin de l'espace au-delà de 255 unités
  UTF-16 sous Windows, 255 octets UTF-8 ailleurs, même si un dossier du chemin est absent.

**Essais qui tournent différemment sous win32** (complément du tableau RW2) :
| Essai | Linux / POSIX | win32 |
|---|---|---|
| MC66-K-1 (règle pure) | identique : les trois plateformes sont passées en paramètre | identique |
| MC66-K-3 | 128 « é » derrière un dossier absent : `VALIDATION` | 128 « é » : admis, `has` faux |
| `trySwap` | toute erreur relancée avec l'étape | refus du renommage seul admis ; erreur de l'étape suivante relancée |

**Vérifié** (Linux seulement) :
- `typecheck` conforme ; `sync-magasin-espace`, `sync-historique-poste`, `contrat-c5`, `sync-contents`,
  `sync-point-magasin` : **75 réussis, 1 sauté** (root, 08:25:09Z) ; les deux premiers sous le compte sans privilège
  (uid 4321) : **44 réussis, 6 sautés** (sauts existants « root » et « win32 », 08:25:18Z).
- Mutations (`mut-mc66.py`, worktree jetable de `cbf87b3`, TMPDIR privé, 08:25:38Z → 08:26:19Z) : **6/6 détectées**
  (borne éteinte ; `>=` hors Windows ; unités au lieu d'octets hors Windows ; octets au lieu d'unités sous Windows ;
  `>=` sous Windows ; message générique au lieu de la règle).
- Non mutable utilement sous Linux (dit, non compté) : la condition « étape = renommage » de `trySwap` (l'échange ne
  lève pas sous Linux).
- `check-overlaps --chantier K` (08:26:23Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune).
- `npm run verify` (08:26:27Z → 08:36:37Z, sur `cbf87b3`) : **vert** — vitest 255 fichiers réussis, 1 sauté ; 2762 essais réussis, 36 sautés ; e2e 97 réussis, 1 sauté.

**Reste à vérifier sous Windows** (prochaine recette ; non affirmable d'ici) : MC66-K-1 et K-3 sous win32 (128 « é »
admis), en plus de la liste RW2 et de MC66-KW-3 à KW-5.

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`,
`tests/integration/sync-historique-poste.test.ts`, cette fiche.

Script des mutations MC66 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations de la borne des composants selon le système (revue MC66-K-1, MC66-K-3). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc66.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('MC66-K-1 borne éteinte', STO,
   "  if (resolve(path).split(/[\\\\/]+/).some((c) => componentTooLong(c))) {", "  if (resolve(path).split(/[\\\\/]+/).some(() => false)) {", [T_MS]),
  ('MC66-K-1 borne hors Windows à 255 octets inclus (>=)', STO,
   "Buffer.byteLength(component, 'utf8') > 255;", "Buffer.byteLength(component, 'utf8') >= 255;", [T_MS]),
  ('MC66-K-1 hors Windows : unités UTF-16 au lieu d’octets', STO,
   "Buffer.byteLength(component, 'utf8') > 255;", "component.length > 255;", [T_MS]),
  ('MC66-K-1 sous Windows : octets UTF-8 au lieu d’unités', STO,
   "platform === 'win32' ? component.length > 255 :", "platform === 'win32' ? Buffer.byteLength(component, 'utf8') > 255 :", [T_MS]),
  ('MC66-K-1 sous Windows à 255 unités incluses (>=)', STO,
   "platform === 'win32' ? component.length > 255 :", "platform === 'win32' ? component.length >= 255 :", [T_MS]),
  ('MC66-K-1 message de la règle remplacé par le message générique', STO,
   "return new PosError('VALIDATION', `${what} : ${COMPONENT_TOO_LONG_MESSAGE}`);", "return new PosError('VALIDATION', `${what} : nom ou chemin trop long pour le système.`);", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-05T09:12Z — LIV-20261005-0915-K reçu (lu à 09:12Z ; MC67 : `b1ffdae` intégré, levée sans réserve, MC66-K-1 levée ; mineurs MC67-K-1, K-2 ; réponses du propriétaire à R-48 (Q-1 à Q-20) : ADR-K11 v4, cohérence Q-3/Q-14, Q-3/Q-13, Q-7, plan de lots ; assemblage `841b386` fusionné)

### 2026-10-05T09:19Z — ADR-K11, version 4 — Réplication partielle par projet et réunions partagées (R-48), limitée aux réponses du propriétaire (étude de conception, LIV-20261005-0915-K ; **non appliquée** : rien n'est construit avant le moment A)

**Statut** :
- étude seule : ni code, ni migration ;
- **texte autonome** : il remplace la version 3 (« 2026-10-05T02:16Z », présentée au propriétaire) en ne gardant que les
  **branches retenues** par ses réponses du 2026-10-05 vers 09:00Z (`docs/coordination/reponses/REP-20261005-0900-R-48-choix.md`) ;
  les versions 1 à 3 restent au journal pour la trace ;
- traite les réserves MC65-K-1 à K-7 et K-9, chiffre Q-3, Q-7 et Q-11, examine les trois points de cohérence de la
  coordination et propose un plan de lots pour le moment A.

**Légende** : **[V]** vérifié dans le code à `08eba24` (assemblage `841b386` fusionné) ; **[H]** hypothèse ; **[P]**
proposition de K ; **R-42** choix technique réversible ; **Q-n** question au propriétaire ; **C-n** point de la
coordination.

**Constats et demandes traités ici** :

| Constat ou demande | Section |
|---|---|
| MC65-K-1 (historique propre au poste complet au réalignement) | §B.1, §B.4, L2 |
| MC65-K-2 (quatre tables de M) | §B.3 |
| MC65-K-3 (historique de l'état réduit, relevé des lacunes, C-6) | §B.2, L1, C-6 |
| MC65-K-4 (« titre et date étendus aux invités ») | §E.2 |
| MC65-K-5 (termes simples) | Q-21 |
| MC65-K-6 (fourchette) | §H |
| MC65-K-7 (limites à dire) | §B.5 |
| MC65-K-9 (portée d'une opération reçue) | §A.3 |
| Chiffrer Q-3, Q-7, Q-11 | §H |
| Cohérence Q-3/Q-14, Q-3/Q-13, Q-7 | §F |
| Plan de lots, frontière avec l'ergonomie (R-50) | §G |

#### 0. Décisions et constat

**Décisions confirmées** : R-48 (`REP-20261004-2330-R-48.md`) : une réunion est vue par les lecteurs du projet et par les
membres de l'équipe **invités** ; un poste ne reçoit que ce que son compte peut lire (option b). Puis, sur l'étude :

| Question | Réponse retenue | Effet sur la conception |
|---|---|---|
| Q-18, Q-2, Q-19 | toute personne qui peut modifier la réunion invite, en ajoutant un membre comme participant ; l'invité **lit seulement** ; Q-19 sans objet | invitation = participant relié à un compte (§E.1) ; aucun chemin d'écriture de l'invité |
| Q-3 | point repris d'un élément : **intitulé neutre** chez l'invité | §E.2, §F.1 |
| Q-14 | **compte rendu entier**, plus les **décisions et actions créées par la réunion** | §E.2 |
| Q-7 | **brouillon partagé** avec les participants, invités compris | §E.3, §F.3 |
| Q-1 | ni enregistrements ni transcriptions aux invités | flux R-46 inchangés |
| Q-8 | personne extérieure = simple nom, sans accès | inchangé |
| Q-10 | accès partiel : **seulement sa partie, en lecture seule** | §C |
| Q-11 | éléments cachés par une règle : **non copiés** | §C |
| Q-13, Q-12 | dépendance vers un projet non lu : **titre et état** de l'élément | §D |
| Q-6, Q-15 | reste visible de toute l'équipe accepté ; l'invité voit le nom du projet | §E.2 ; aucune mesure « événements sans nom » |
| Q-5, Q-16, Q-20 | limites acceptées ; enregistrements personnels d'un projet perdu **effacés** du poste | §B.3, §B.5 |
| Q-4 | portée = ce que lit le compte qui synchronise | §A |
| Q-17 | point seulement sur une machine ou un compte **réservés** | §G, L6 |
| Q-9 | construction **en parallèle** de l'ergonomie (R-50) | §G (frontière) |

**Constat [V]** (repris de la v3 et revérifié à `08eba24`) :
- **Le point ne filtre rien aujourd'hui** : `pull(after)` rend toutes les opérations appliquées
  (`sync-server/authority.ts:612`) ; l'état initial est une sauvegarde entière (`backup.create`, `:200`). Le point relève
  les objets touchés par opération (`entities`, `:568-578`).
- **Le poste rejoue la méthode** reçue (`sync/service.ts:1375`, `source: 'received'`), avec les mêmes contrôles qu'un
  appel direct ; une cible introuvable n'admet qu'une permission sur tout l'espace (`core/access/targets.ts:143`). Le
  drapeau de rejeu reçu est lisible par les modules (`workspace/session.ts:68`, `:167` ; déjà employé par M,
  `recordings/index.ts:164`).
- **Historique** : `events` est **reproduit** par le rejeu, jamais copié (`modules/core/index.ts:11`, `:29`). Le retrait
  n'est admis que dans la copie d'état initial ou de jonction, « et nulle part ailleurs » (`modules/types.ts:248`). Le
  relevé des retraits n'admet que deux contextes (`sync/index.ts:176`, `CHECK (context IN ('initial-state', 'join'))`).
- **Historique propre au poste** = actions du poste **ou** genres déclarés (`isStationHistory`,
  `sync/station.ts:46-48`) ; actions du poste : `sync.*`, `backup.*`, `workspace.*`, `app.*`, `profile.*`, `shell.*`,
  `access.account_selected`, `access.account_left`, `access.denied` (`core/sync/journal.ts:85-90`).
- **Noyau** : `links.to_id … REFERENCES items` (`modules/core/migrations.ts:105`) ; `foreign_key_check` refuse un état
  incohérent (`sync/station.ts:125`).
- **Droits** : permission = sélecteur × portée (espace, projet, type, objet) × **règle facultative** sur l'objet visé
  (`@moi` = nom du compte) (`contracts/api/access.ts:10`, `:50-56`) ; une permission à règle n'accorde que les objets
  qui la vérifient (`core/access/decision.ts:225-233`) ; `readsWithin` fait figurer un projet lu par type ou objet
  seulement (`access/service.ts:548-557`).
- **Réunions** (module du chantier C, clos) :
  - un point d'ordre du jour ne peut viser qu'un élément **du même projet** (`meetings/service.ts:491`) ; son intitulé
    est un **texte enregistré**, par défaut « référence — titre » de l'élément au moment de l'ajout (`:497`) ;
  - le **brouillon** du compte rendu (une ligne par réunion, `meeting_minutes_drafts`, avec `rev`) est produit par
    `buildMinutes` (`:853-865`) ; ses sections « ordre du jour », « faits » et « points incertains » **recopient les
    intitulés** des points (`core/meetings/minutes.ts:70-78`, `:99-103`) ; la section « validé » cite la référence et
    le titre des objets créés (`:79-88`) ; « en attente » et « écarté » citent titres, extraits et motifs (`:89-98`) ;
  - l'enregistrement d'un brouillon refuse une révision dépassée (`CONFLICT`, `meetings/service.ts:909-910`) ;
  - la **publication** fige les sections du brouillon, avec une empreinte (`:938-966`, insertion `:956`, table `meeting_minutes`,
    déclencheurs d'immuabilité) ;
  - les objets créés par la réunion sont retrouvés par le lien `produced_by` (`:338-341`) ;
  - `meetings.list` exige un projet (`core/access/catalog.ts:225`) ; « modifier la réunion » = écritures `meetings.*`
    de portée `item('meetingId')` ou `entity()` (`:227-246`).
- **Enregistrements (M)** : quatre tables propres au poste portent `project_id … REFERENCES projects` :
  `recording_consents` (`recordings/migrations.ts:22`), `recordings` (`:43`), `recording_transcripts` (`:62`),
  `recording_captures` (`:112`) ; les tables répliquées du partage sont des « métadonnées seulement, sans texte ni
  titre » (`recordings/index.ts:67-68`).

#### A. Ce que reçoit un poste

**Garantie** [P] : aucune donnée nouvelle n'est remise hors de la portée du **compte qui synchronise** (Q-4), y compris
entre un changement de portée et le réalignement (§A.6). Le retrait de ce qui a déjà été remis est coopératif (Q-5, Q-16).

**A.1 Trois modes de remise** [P, R-42] :

| Mode | Pour | Ce que remet le point | Sur le poste |
|---|---|---|---|
| **Projet entier** | comptes qui lisent tout le projet (lecture sans règle, de portée espace ou projet) ; portée espace | les **opérations** | rejeu de la méthode |
| **Copie de réunion** | invités (§E) | un **document d'état** de la réunion, recalculé par le point après chaque opération qui la touche | remplacement entier, **lecture seule**, dans des tables de K propres au poste |
| **Copie partielle** | comptes qui ne lisent qu'une partie du projet : par type, par objet, ou sous règle (Q-10, Q-11) | un document d'état **par objet lisible**, recalculé après chaque opération sur l'objet | idem ; jamais dans `items` ou `projects` |

Un compte qui lit **tout** le projet sans règle est en mode projet entier, même s'il détient aussi des permissions à
règle (l'union des permissions accorde tout). [P] « Lisible » pour un objet = ce que décide `items.get` sur cet objet
pour ce compte, par le **même code de décision** au point (§C).

**A.2 Portée d'une opération** [P, R-42] (inchangé depuis la v3, levé par MC65) : portée des **lignes répliquées qu'elle
écrit**, selon la portée déclarée de chaque table (L0), jamais élargie par ses événements ; un lien a la portée de ses
deux extrémités ; relevé au point pendant le rejeu (`createSession` de `node:sqlite`, présent dans le Node d'Electron
selon MC65-K-8 [V par la revue] ; à confirmer en tête de L1 avec les déclencheurs). Remise en mode projet entier
seulement si **toutes** ses portées sont dans celle du poste.

**A.3 Opérations de portée espace** (`access.*`) : remises à tous et rejouées partout. En rejeu reçu d'une opération de
portée espace, le poste ne refait ni la décision d'accès, ni la délégation, ni les contrôles d'existence (« le point
fait foi »). **Comment le poste le sait** (MC65-K-9) [P] : le point transmet la portée de chaque opération dans le
protocole 2 (L0) ; le module d'accès lit `callInfo().replaySource === 'received'` et cette portée. Jamais déduit du seul
nom de la méthode.

**A.4 Réunions chez un lecteur du projet** : méthodes `meetings.*` captées et rejouées, après vérification méthode par
méthode du rejeu des 18 écritures (L4). **Chez un invité** : jamais de rejeu ; seulement la copie de réunion.

**A.5 Opération sans ligne répliquée** : portée « origine seule » ; gardée au point, remise à aucun autre poste.

**A.6 Entre le signal et le réalignement** : le point ne remet que les opérations dont la portée tient dans
l'**intersection** de l'ancienne et de la nouvelle portée, avec le signal `scopeChanged`.

#### B. Changement de portée : réalignement par un état initial réduit

[P, R-42] Tout gain ou perte d'un **projet entier** passe par un nouvel état initial réduit au numéro **n**, préparé dans
un dossier temporaire par le chemin de `sync.join`. Un seul curseur global. Les copies de réunion et les copies
partielles ne demandent pas de réalignement : elles arrivent et partent par document.

**B.1 Ordre** :
1. signal `scopeChanged` au tirage ;
2. le poste envoie d'abord ses opérations non envoyées ;
3. il demande l'état réduit au numéro n ;
4. il y **reporte** :
   - opérations encore en attente : réapplication locale sur l'état n ; en cas d'échec, marque « à appliquer au
     retour » (exception à la règle de saut, `sync/service.ts:1367`) ; opérations hors portée : gardées au journal
     avec le motif « hors de votre portée (accès retiré) », jamais envoyées ;
   - **tout l'historique propre au poste** (MC65-K-1) : chaque ligne `events` pour laquelle `isStationHistory` est
     vrai (actions du poste **et** genres déclarés), dans l'ordre, avec la plage relevée pour le contrôle
     d'intégrité. Les traces de synchronisation, de sauvegarde, de choix du compte et **de refus d'accès** survivent
     ainsi au réalignement ;
   - conflits ouverts sur des objets encore en portée ; les autres retirés, notés au journal ;
   - données propres au poste des projets encore en portée (§B.3 pour les autres) ;
   - copies de réunion et copies partielles : gardées ;
5. échange du dossier à la réouverture ; l'ancienne copie est supprimée entière.

**B.2 Historique de l'état réduit** (MC65-K-3) [P, R-42] :
- l'état réduit, construit **par le point**, garde les lignes `events` de portée espace (`project_id` nul) et celles des
  projets **en portée** ; il retire celles des projets hors portée ;
- le point relève ces retraits par **plages** (projet, nombre, premier et dernier numéro), dans une table nouvelle de la
  copie, comme l'historique propre au poste aujourd'hui ; contexte nouveau `scope` : le `CHECK` de `sync/index.ts:176`
  ne l'admet pas, d'où une migration (`sync.0011`, L1) ;
- le contrôle d'intégrité du journal (`backup/audit.ts`, A) lit ces plages comme des lacunes admises ;
- **C-6 aligné** : extension du contrat de l'historique (`types.ts:248`) à **deux** gestes : (1) **retrait** de
  l'historique des projets hors portée dans l'état réduit, relevé par plages ; (2) **ajout** de l'historique propre au
  poste dans la copie préparée ; contrôle d'intégrité des deux (A).

**B.3 Enregistrements personnels d'un projet perdu** (Q-16 « effacés », MC65-K-2) : les lignes des quatre tables de M
citées au §0 pour ce projet, les lignes qui en dépendent par clé étrangère, et leurs fichiers sous
`files/recordings`, **ne sont pas reportées** dans la copie préparée ; l'ancienne copie est supprimée entière. Aucune
migration de M. [H] La liste exacte des tables dépendantes (transcriptions, extractions, citations, captures, contenus
de partage) se lit sur les clés étrangères de `recordings/migrations.ts` ; à confirmer avec M en tête de L2. Effacement
**dit avant** la confirmation à l'écran de synchronisation, comme R-46 C.

**B.4 Invité devenu lecteur, et l'inverse** : invité → lecteur : le projet arrive par le réalignement, puis la copie de
réunion est retirée ; lecteur → invité : le projet part par le réalignement, puis le point remet la copie de réunion.
Même règle entre copie partielle et projet entier.

**B.5 Limites dites** (Q-5, Q-16, Q-20 acceptées ; MC65-K-7) :
- un poste hors ligne garde sa copie jusqu'à sa reconnexion ;
- sauvegardes et exports déjà faits gardent les données ;
- le réalignement retélécharge toute la portée ;
- **des écritures faites hors ligne sur un projet dont l'accès a été retiré ne sont jamais transmises** : elles restent
  au journal, avec leur motif ;
- **une écriture dont la réapplication échoue disparaît de l'écran** jusqu'à son retour du point ;
- le point est la seule copie complète ; sa sauvegarde est indispensable (Q-20, L6).

#### C. Accès partiel (Q-10 « seulement sa partie, en lecture seule » ; Q-11 « non copiés »)

- **Qui** : un compte qui lit un projet seulement par type, par objet ou sous règle (`readsWithin`, ou une lecture à
  règle de portée espace ou projet).
- **Ce qu'il reçoit** [P] : pour chaque objet que `items.get` lui accorde, un document d'état (champs, état, titre,
  référence), plus l'en-tête du projet (nom) et la part de méthode nécessaire à l'affichage (types et champs de ces
  objets). Rien d'autre du projet : ni historique, ni liens vers des objets non lisibles, ni réunions (sauf invitation).
- **Règles** (« @moi ») : le point évalue la règle de chaque objet **après chaque opération** qui le touche ; un objet
  qui cesse de la vérifier est **retiré** de la copie (document de retrait), un objet qui la vérifie arrive. C'est le
  sens de « non copiés » : un objet caché par la règle n'est jamais sur le poste.
- **Lecture seule** : aucune écriture locale sur une copie partielle ; une permission d'écriture que le compte détiendrait
  sur ces objets ne sert pas d'un poste à l'autre (limite dite à l'écran des droits, L3).
- **Coût et risque** : décision d'accès au point pour chaque objet touché × chaque compte partiel ; à mesurer en L1
  (risque de performance pour un grand projet et beaucoup de comptes partiels) [H].

#### D. Dépendances vers un projet non lu (Q-13 « titre et état » ; Q-12)

- Un lien `depends_on` de A vers un objet de B non lu arrive avec une **extrémité de remplacement** : référence, titre,
  état (champ d'état de la méthode de B), recalculée après chaque opération sur l'objet de B.
- Clé étrangère `links.to_id → items` (`modules/core/migrations.ts:105`) : l'objet de B n'est pas dans `items` du poste. Il faut
  donc une **migration du noyau (COORD)** qui permette à un lien de viser une extrémité de remplacement (L5).
- Q-12 : « Lire les dépendances » d'un projet non lu montre ces mêmes extrémités, rien de plus.
- L'historique des dépendances entrantes et le portefeuille n'affichent que ce que le poste détient, extrémités de
  remplacement comprises.

#### E. Invités

**E.1 Invitation** (Q-18, Q-2) [P] :
- `meeting_participants.account_id TEXT NULL` (migration `meetings.0002`) : un participant relié à un compte actif de
  l'équipe **est invité** ; un nom libre reste possible, sans accès (Q-8) ;
- inviter = `meetings.addParticipant` avec un compte, donc réservé à qui peut modifier la réunion ; retirer le
  participant, ou délier le compte, retire l'invitation (document de retrait) ;
- l'invité ne lit que sa copie : aucune écriture, aucune invitation par lui ;
- un participant relié qui lit déjà le projet n'a pas de copie : il a le projet ;
- nom affiché = nom du compte ; compte désactivé : ligne gardée, plus aucun accès.

**E.2 Contenu de la copie de réunion** :
- objet, **date**, type de réunion, participants, notes générales, nom du projet (Q-15) ;
- **ordre du jour** : un point qui vise un élément (`item_id` non nul) porte un **intitulé neutre** [P, R-42 :
  « Point n — élément du projet »], quel que soit le texte écrit ; l'élément visé n'est jamais remis ; un point sans
  élément garde son intitulé ;
- **compte rendu publié, entier** (toutes ses versions) : voir §F.1 pour les intitulés qu'il recopie ;
- **décisions et actions créées par la réunion** (supplément de Q-14) : référence, type, titre, état et dates clés de
  chaque objet relié par `produced_by`, recalculés après chaque opération sur l'un d'eux (le point garde la relation
  objet → réunion) ;
- **brouillon partagé** (Q-7) : §E.3 ;
- **pas d'enregistrement ni de transcription** (Q-1) ; aucune ligne de partage de M n'est remise à l'invité ;
- **MC65-K-4** : la règle R-46 D porte sur le **titre et la date de la réunion** (« le titre et la date de la réunion
  ne sont transmis qu'aux personnes qui peuvent lire le projet », `REP-20261002-1250-R-46.md:15`) ; son extension aux
  invités est réalisée par la copie de réunion elle-même (objet et date ci-dessus). Les tables de partage de M,
  « sans texte ni titre », ne sont pas concernées. Aucun mécanisme de M n'est nécessaire.
- **pièces jointes** : servies à l'invité par la route des contenus du point, qui consulte le port « invités d'un
  objet » ; dépend du reste ouvert de C5 (préalable, `UC42.fichiers-c5`).

**E.3 Brouillon partagé (Q-7)** :
- `meeting_minutes_drafts` devient une **table répliquée** de portée projet : les lecteurs du projet reçoivent le
  brouillon par rejeu de `generateMinutes` et `saveMinutesDraft` ;
- **concurrence** : deux postes qui enregistrent depuis la même révision : la seconde écriture est refusée au point par
  le contrôle existant (`CONFLICT`, `meetings/service.ts:909-910`) et revient en conflit au poste qui l'a faite (C4) ;
  [H] le traitement exact du refus au point suit ADR-K9, à vérifier en L4 ;
- **chez l'invité** : le brouillon (sections, révision, auteur et date de la dernière modification) fait partie de la
  copie de réunion, recalculée après chaque enregistrement ; lecture seule ;
- **ce que voient les lecteurs du projet** : le brouillon, comme aujourd'hui sur un poste (lecture de la réunion) ; ils
  le voient tous, participants ou non : le mode projet entier ne filtre pas une ligne par participant. Q-7 dit
  « partagé avec les autres participants, invités compris » ; elle ne demande pas de le cacher aux lecteurs non
  participants. Pas de conflit [P] ; si le propriétaire voulait le cacher aux lecteurs non participants, ce serait une
  autre conception (non chiffrée).

#### F. Points de cohérence demandés par la coordination

**F.1 Q-3 avec Q-14 — conflit réel** [V] :
- le compte rendu **recopie les intitulés de l'ordre du jour** dans trois sections (« ordre du jour », « faits »,
  « points incertains », `minutes.ts:70-78`, `:99-103`) ; un point repris d'un élément porte par défaut
  « référence — titre » (`service.ts:497`) ;
- la version publiée est **figée** avec son empreinte (`service.ts:938-966`) ;
- donc « intitulé neutre » (Q-3) et « compte rendu entier » (Q-14) se contredisent : l'invité lirait dans le compte
  rendu le titre que l'ordre du jour lui cache. Le brouillon partagé (Q-7) a le même effet ;
- deux issues techniques : (a) l'invité reçoit une **version adaptée** du compte rendu et du brouillon, où ces intitulés
  sont remplacés par l'intitulé neutre ; la version des membres reste inchangée et l'empreinte ne vaut que pour elle ;
  la copie de l'invité est signalée « version pour invité » ; (b) l'invité reçoit le compte rendu **tel que publié** ;
  l'intitulé neutre ne vaut que pour l'ordre du jour ;
- dans les deux cas, ce que les participants écrivent dans les **notes** n'est jamais réécrit : un titre cité dans
  une note reste lisible. À dire ;
- question au propriétaire : **Q-21** ci-dessous.

**F.2 Q-3 avec Q-13 — pas de contradiction** [V] :
- un point d'ordre du jour ne vise qu'un élément **du même projet** que la réunion (`service.ts:491`) ; l'invité ne lit
  pas ce projet ;
- Q-13 montre le titre et l'état d'un élément de B aux **lecteurs d'un projet A qui dépend** de cet élément ;
- deux publics différents. Une même personne peut appartenir aux deux (invitée à une réunion de B **et** lectrice de A
  qui dépend d'un élément de B) : elle lit alors le titre de cet élément par la dépendance, et un intitulé neutre dans
  l'ordre du jour, sans pouvoir relier les deux. Elle n'apprend rien de plus que ce que Q-13 lui accorde déjà. Rien ne
  se contredit ; à dire comme précision.

**F.3 Q-7 — copie chez les invités et lecteurs** : §E.3. Pas de conflit ; seule la question F.1 touche aussi le
brouillon.

#### G. Lots pour le moment A

**Frontière avec l'ergonomie (R-50, en parallèle)** [P] : **K** : backend, contrats d'API, synchronisation, droits ;
écrans de K (`src/renderer/features/sync/**`, `src/renderer/features/access/**`). **Ergonomie** : présentation de tous
les autres écrans. Quand R-48 demande un changement visible dans un écran qui n'est pas à K, K fournit la méthode
d'API et la donnée, et le fichier d'écran reste à un seul responsable désigné par la coordination (liste ci-dessous).

**Réserves MC65 en tête** : MC65-K-9 en L0 ; MC65-K-3 en L1 ; MC65-K-1, K-2, K-7 en L2 ; MC65-K-4 en L4 (aucun
mécanisme de M) ; MC65-K-5 et K-6 dans cette version.

**Contrats à figer d'abord (L0)**, un seul responsable à la fois :
1. `src/backend/modules/types.ts` (COORD) : portée déclarée par table répliquée (espace, projet, lien à deux
   extrémités) ; ports « document de réunion pour invité » et « invités d'un objet » ; extension C-6 (retrait par
   portée, ajout de l'historique propre au poste) ;
2. `docs/CONTRACTS.md` §9 (COORD) : réécrit (C-4) ;
3. `src/core/contracts/api/sync.ts`, `src/core/sync/protocol.ts`, `src/core/sync/journal.ts` (K) : protocole 2 (portée
   transmise par opération, signal, documents de copie, retrait), motifs du journal, méthodes de lecture des copies ;
4. `src/core/contracts/api/meetings.ts` (responsable des réunions, C-1) : participant relié à un compte, liste
   « réunions où je suis invité », lecture d'une copie de réunion ;
5. `src/core/contracts/api/access.ts` (K) : conséquences « projet entier / partie / invité » rendues par les droits.

| Lot | Contenu | Fichiers (responsable) | Migrations | Essais | Moments C [H] |
|---|---|---|---|---|---|
| **L0 Contrats** | les cinq contrats ci-dessus ; portée de chaque table répliquée (noyau, accès, M, réunions) | ci-dessus ; déclarations dans `modules/core/index.ts` (COORD), `access/index.ts` (K), `recordings/index.ts` (M), `meetings/index.ts` (C-1) | — | toute table répliquée a une portée ; table sans portée refusée ; portée transmise par opération | 2–3 |
| **L1 Point** | relevé des lignes écrites ; portée par opération ; tirage par compte et intersection ; état réduit (historique retiré par plages, MC65-K-3) ; copies de réunion, copies partielles avec évaluation des règles, extrémités de remplacement ; documents de retrait ; route des contenus pour invités | `src/backend/sync-server/**`, `src/backend/modules/sync/**` (K) | `sync.0011` (portées par opération ; portée servie par nœud ; plages `scope`) | rien hors portée, au tirage ni à l'état initial ; `access.assign` d'espace ; lien entre deux projets ; objet qui entre puis sort d'une règle ; intersection ; plages lues par le contrôle d'intégrité | 9–14 |
| **L2 Poste** | réalignement complet (§B), dont **tout** l'historique propre au poste (MC65-K-1) et l'effacement des enregistrements d'un projet perdu (MC65-K-2) ; tables des copies ; journal ; concordance par portée ; limites dites (MC65-K-7) ; refus des espaces du protocole 1 | `src/backend/modules/sync/**`, `src/renderer/features/sync/**` (K) ; `src/backend/modules/backup/audit.ts` (A) | `sync.0012` (copies ; marque des opérations) | perte puis gain ; réapplication et retour ; **refus d'accès tracé avant le réalignement encore présent après** ; enregistrement d'un projet perdu effacé, d'un projet gardé reporté ; contrôle d'intégrité vert | 6–9 |
| **L3 Droits** | rejeu reçu « le point fait foi » ; décision locale des copies (invitation, partie) ; décision de la route des contenus ; conséquences affichées (partie en lecture seule) | `src/core/access/**`, `src/backend/modules/access/**`, `src/renderer/features/access/**` (K) | — | table de décision de l'invité et du compte partiel ; rejeu d'`access.assign` d'un administrateur de projet sans le projet ; rôle de portée objet sans l'objet | 3–6 |
| **L4 Réunions** | réplication déclarée (dont le brouillon, Q-7) ; rejeu des 18 écritures vérifié ; participant relié et invitation ; document pour invité (intitulé neutre, compte rendu selon Q-21, objets produits, brouillon) ; liste des réunions où l'on est invité ; pièces jointes par C5 | `src/backend/modules/meetings/**`, `src/core/meetings/**` sauf `config.ts` et `similarity.ts` (R, CH-40, à confirmer), `src/core/contracts/api/meetings.ts` : **responsable à désigner (C-1)** | `meetings.0002` (`account_id` ; pièces jointes rattachées) | réunion vue par lecteur et invité, jamais par un tiers ; intitulé neutre ; recalcul après une opération sur un objet produit ; brouillon concurrent refusé puis rechargé ; pièce jointe servie à l'invité | 8–15 |
| **L5 Noyau** | extrémités de remplacement (Q-13) ; dépendances entrantes ; portefeuille | `src/backend/modules/core/**`, `src/core/domain/**` (COORD) ; `history.ts` (R, CH-40) ; `src/core/portfolio/dependencies.ts` (F) | migration du noyau (lien vers une extrémité de remplacement) | état réduit sans lien orphelin ; extrémité mise à jour ; dépendances d'un projet non lu | 3–4 |
| **L6 Hébergement** | point seulement sur machine ou compte réservés (Q-17) : confirmation explicite à l'écran, refus de lancer le point sous un compte du système qui a ouvert un espace d'équipe de la même équipe [P] ; sauvegarde du point planifiée et dite (Q-20) | `src/backend/modules/hosting/**`, `src/renderer/features/hosting/**` (O) | — | lancement refusé ou confirmé ; sauvegarde planifiée | 1–3 |
| **L7 Preuve** | e2e : deux postes, un lecteur, un invité, un compte partiel ; vérification à deux instances ; documentation | K ; Q (`UC42.verif-deux-instances`) | — | parcours complets | 2–3 |
| **Préalable C5** | reste ouvert de `UC42.fichiers-c5` | K, part non attribuée (C-2) | — | présence au point avant l'envoi et le rejeu | 2–4 |

**Fichiers d'écran que R-48 doit modifier hors des écrans de K** (pour un seul responsable par fichier, à fixer par la
coordination avec l'ergonomie) :

| Fichier | Responsable au registre | Changement demandé par R-48 | Donnée fournie par |
|---|---|---|---|
| `src/renderer/features/meetings/SessionPanel.tsx` | C (clos ; `UC30.tenue`) | ajout d'un participant : « membre de l'équipe » ou « nom libre » ; mention « invité (lecture) » | `meetings.addParticipant` (L4) |
| `src/renderer/features/meetings/MeetingView.tsx` | COORD (`UC30.ecran-reunion`) | vue en lecture seule d'une copie de réunion (invité) ; mention « version pour invité » si Q-21 (a) | méthode de lecture de la copie (L4) |
| `src/renderer/features/meetings/MeetingsTab.tsx` | C (clos) | entrée « Réunions où je suis invité » (la liste actuelle exige un projet) | liste des réunions invitées (L4) |
| `src/renderer/features/meetings/MinutesPanel.tsx` | C (clos ; `UC32.compte-rendu`) | mention « brouillon partagé avec les participants, invités compris » ; rechargement après un refus de révision | brouillon répliqué (L4) |
| `src/renderer/features/projects/ItemEditor.tsx` | COORD (`UC35`, `UC08`) | dépendance vers un objet non lu : extrémité de remplacement (titre, état), non ouvrable | lien et extrémité (L5) |
| `src/renderer/features/portfolio/DependenciesTab.tsx` | F (`UC21.dependances`) | idem dans l'onglet des dépendances | L5 |
| écrans de projet (`src/renderer/features/projects/**`) | COORD | projet en **copie partielle** : lecture seule, objets lisibles seulement | voir C-7 |
| écran « Mon travail » (R-50, à créer) | ergonomie | réunions de la semaine : inclure les réunions où l'on est invité | liste des réunions invitées (L4) |

#### H. Chiffrage (ordre de grandeur [H])

Base de l'étude (réponses minimales) : 27 à 45 moments C. Ajustements selon les réponses retenues :

| Réponse | Supplément | Raison |
|---|---|---|
| Q-14 objets produits | +1 à 2 | recalcul du document après une opération sur un objet produit |
| Q-10 (ii) partie en lecture seule | +3 à 5 | copies partielles, lecture des copies |
| Q-13 titre et état | +2 | migration du noyau, extrémités |
| **Q-3** intitulé neutre | **+0 à 1** | remplacement à la construction du document ; essais |
| **Q-7** brouillon partagé | **+1 à 2** | table répliquée, concurrence par révision, brouillon dans la copie de l'invité |
| **Q-11** non copiés | **+2 à 3** | évaluation des règles au point après chaque opération, arrivée et retrait d'objets, coût à mesurer |
| Q-17 hébergement réservé | +0 à 1 | confirmation et refus de lancement (O) |
| Q-16 « effacés », Q-1 non, Q-2 lecture, Q-6 accepté | 0 | aucune branche nouvelle (« événements sans nom » retiré) |
| **Q-21 (a)** si retenue | +1 à 2 | version du compte rendu et du brouillon pour l'invité |

- **Répartition par lot** : celle du tableau du §G (suppléments rangés dans leur lot : Q-14, Q-3, Q-7 en L4 ; Q-10
  en L1 et L3 ; Q-11 en L1 ; Q-13 en L5 ; Q-17 en L6) ; somme des lots : 36 à 61.
- **Total** : de **36** (27 + 1 + 3 + 2 + 0 + 1 + 2 + 0) à **61** (45 + 2 + 5 + 2 + 1 + 2 + 3 + 1) moments C, et **63**
  avec Q-21 (a). La coordination annonçait 33 à 54 sans Q-3, Q-7, Q-11 et Q-17.
- **Limites** (MC65-K-6) : la fourchette ne contient plus de branche non chiffrée ; restent [H] le relevé des
  modifications (L1), le coût des règles au point (Q-11) et le responsable du module des réunions (C-1).
- **Chemin critique** : L0 → L1 → L2 → L7 ; L4 après le préalable C5 ; L3, L5, L6 en parallèle une fois L0 figé.
  Contrainte d'ergonomie : les fichiers d'écran du §G se modifient après L4 (ou L5), par leur responsable unique.

#### I. Question au propriétaire

- **Q-21** Le compte rendu d'une réunion **recopie les intitulés de l'ordre du jour**, donc le titre des éléments du
  projet repris à l'ordre du jour. Vous avez choisi un intitulé neutre pour l'invité (Q-3) **et** le compte rendu
  entier (Q-14). Pour l'invité, faut-il :
  - **(a)** remplacer aussi ces titres par l'intitulé neutre dans le compte rendu et le brouillon qu'il reçoit (les
    membres du projet gardent le compte rendu publié ; l'invité reçoit une copie adaptée, signalée comme telle ;
    +1 à 2 moments C) ;
  - **(b)** lui remettre le compte rendu tel qu'il est publié, titres compris (l'intitulé neutre ne vaut que pour
    l'ordre du jour ; aucun coût) ?

  Dans les deux cas, un titre que quelqu'un écrit dans les **notes** reste lisible.

**À la coordination** :
- **C-1** responsable du module des réunions pour R-48 (backend, contrat d'API) : K peut le prendre, puisque
  l'ergonomie ne touche que la présentation ; ou M, ou la coordination. Les écrans des réunions restent à l'ergonomie
  ou à leur responsable actuel (§G) ;
- **C-2** part non attribuée du reste de C5 ;
- **C-4** `CONTRACTS.md` §9.1 (1) et l. 440-441 ;
- **C-5** refus des espaces d'équipe antérieurs (inchangé : aucun espace réel en équipe, R-46 E) ;
- **C-6** extension du contrat de l'historique, alignée (§B.2) : retrait par portée relevé par plages **et** ajout de
  l'historique propre au poste ; contrôle d'intégrité (A) ;
- **C-7** **lecture d'un projet en copie partielle** : (A) [P, préférence de K] les méthodes de lecture du noyau
  (`projects.get`, `items.get`, `items.list`) lisent les copies quand le projet est partiel, ce qui laisse les écrans de
  projet inchangés, boutons d'écriture refusés par les droits (fichiers du noyau, COORD) ; ou (B) un écran de lecture
  séparé (plus d'écran, ergonomie). À trancher avant L4 ;
- un seul responsable par fichier d'écran du §G.

#### Choix réversibles notés (R-42)

1. Filtre au point, pour le compte qui synchronise.
2. Portée d'une opération = portée des lignes répliquées écrites, jamais élargie par ses événements.
3. Trois modes : projet entier par rejeu ; copie de réunion ; copie partielle par objet.
4. « Lisible » = décision d'`items.get` au point, même code.
5. Rejeu reçu « le point fait foi » pour la portée espace, portée transmise par le point.
6. Tout changement de projets entiers par un état initial réduit, curseur global unique ; intersection entre le signal
   et le réalignement.
7. Réapplication locale des opérations en attente, sinon « à appliquer au retour ».
8. Report de **tout** l'historique propre au poste ; retrait de l'historique hors portée relevé par plages `scope`.
9. Intitulé neutre « Point n — élément du projet » pour tout point qui vise un élément.
10. Brouillon répliqué, concurrence par la révision existante.
11. Invitation = participant relié à un compte.
12. Refus des espaces d'équipe antérieurs ; protocole 2.

**Vérifié pour cette version** : relecture du code cité à `08eba24` (lignes du §0, de §E et de §F relues une à une).
Aucun essai exécuté (documentation seule).

**Fichiers** : cette fiche seulement (entrée au journal ; renvoi mis à jour dans « ADR proposées »).

### 2026-10-05T09:30Z — Compte rendu LIV-20261005-0915-K : MC67-K-1, K-2 (code) et ADR-K11 v4 (documentation) ; mutations 2/2

**UC** : UC-42 (`UC42.fichiers-c5`) pour MC67 ; R-48 pour l'étude. Assemblage `841b386` fusionné (avance rapide).

**Fait** :
- **MC67-K-1** (`src/backend/content-store/store.ts`, `08eba24`) : `pathComponentTooLong(chemin, plateforme)`, exportée :
  découpe par `path.win32` et `[\\/]` sous Windows, par `path.posix` et `/` seul ailleurs ; `\` est alors un caractère
  du nom, compté dans son composant. `requireComponentLengths` l'emploie.
- **MC67-K-2** (`sync-magasin-espace.test.ts`) : texte de `COMPONENT_TOO_LONG_MESSAGE` épinglé par une attente
  littérale. Essais ajoutés : règle pure de découpe (contre-oblique sous `linux` et `win32`, séparateurs mêlés, 255
  admis) ; sous Linux, composant `a×200 + \ + a×100` derrière un dossier absent : `VALIDATION` (sous Windows : deux
  composants, `has` faux).
- **ADR-K11 v4** (`24b4d3e`, entrée 09:19Z) : branches non retenues retirées ; MC65-K-1 à K-7 et K-9 traités ; Q-3, Q-7,
  Q-11 chiffrés ; cohérence : Q-3/Q-14 **conflit réel** (le compte rendu recopie les intitulés de l'ordre du jour,
  `minutes.ts:70-78`) → **Q-21** au propriétaire ; Q-3/Q-13 sans contradiction ; Q-7 sans conflit ; plan de lots avec
  frontière d'ergonomie et liste des fichiers d'écran ; C-7 nouveau (lecture d'un projet en copie partielle).

**Vérifié** :
- `typecheck` conforme ; `sync-magasin-espace`, `sync-historique-poste`, `contrat-c5` : **66 réussis, 1 sauté**
  (09:13:29Z).
- Mutations (`mut-mc67.py`, worktree jetable de `08eba24`, TMPDIR privé, 09:13:39Z → 09:13:56Z) : **2/2 détectées**
  (contre-oblique comptée comme séparateur hors Windows ; règles inversées dans le texte du message).
- `check-overlaps --chantier K` (09:19:56Z, après `24b4d3e`) : **0 bloquant** ; « vérification incomplète » (branches
  sans base commune).
- `npm run verify` (09:20:00Z → 09:30:32Z, sur `24b4d3e`) : **vert** — vitest 255 fichiers réussis, 1 sauté ; 2762 essais réussis, 36 sautés ; e2e 97 réussis, 1 sauté (attentes MC67 ajoutées dans des essais existants : nombre d'essais inchangé).
- Étude : relecture du code cité à `08eba24` ; aucun essai (documentation seule).

**Reste à vérifier sous Windows** (prochaine recette) : MC67-K-1 sous win32 (contre-oblique = séparateur).

**Fichiers** : `src/backend/content-store/store.ts`, `tests/integration/sync-magasin-espace.test.ts`, cette fiche.

Script des mutations MC67 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations MC67 (découpe du chemin selon le système, texte du message). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-mc67.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
MUTS = [
  ('MC67-K-1 contre-oblique comptée comme séparateur hors Windows', STO,
   ": posix.resolve(path).split('/');", ": posix.resolve(path).split(/[\\\\/]+/);", [T_MS]),
  ('MC67-K-2 texte du message : règles inversées', STO,
   "(255 caractères sous Windows, 255 octets ailleurs)", "(255 octets sous Windows, 255 caractères ailleurs)", [T_MS]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

### 2026-10-05T10:42Z — LIV-20261005-1015-K reçu (lu à 10:41Z ; MC68 : `2530af9` intégré, levée sous réserves, code levé sans réserve ; version 5 courte de l'étude à écrire : MC68-K-1 à K-4, K-6, K-7 ; chantier U lancé, frontière notée ; aucun lot avant le moment A ; assemblage fusionné)

### 2026-10-05T10:43Z — ADR-K11, version 5 (courte) — Réplication partielle par projet et réunions partagées (R-48), réponses du propriétaire reçues le 2026-10-05 (étude de conception, LIV-20261005-1015-K ; **non appliquée** : aucun lot avant le moment A de la construction)

**Statut** : documentation seule. Cette version **modifie** la version 4 (« 2026-10-05T09:19Z ») sur les seuls points
ci-dessous ; tout le reste de la v4 vaut tel quel. Constats traités : MC68-K-1 (§1), K-2 (§3), K-3 (§2), K-4 (§4), K-6
(§5), K-7 (§6) ; MC68-K-5 est présenté par la coordination. Légende de la v4 ; vérifié à `4b34514` (assemblage
fusionné).

#### 1. Q-21 : mécanisme de l'option (a) ; (b) vaut aussi pour le brouillon (MC68-K-1)

**Fait [V]** : le brouillon est un texte libre par section ; `saveMinutesDraft` remplace le texte de chaque section
(`meetings/service.ts:903-925`) ; à la génération, chaque point donne une **ligne d'en-tête** non indentée :
« `n. intitulé` » dans « ordre du jour » et « faits », « `- intitulé` » dans « points incertains » ; ses notes suivent,
**indentées** de trois espaces (`core/meetings/minutes.ts:70-78`, `:99-103`, fonction `indent`).

**Mécanisme de (a)** [P, R-42], appliqué par le point à la construction de la copie de l'invité, pour le brouillon et
pour chaque version publiée :
1. seules les sections de nature « ordre du jour », « faits » et « points incertains » sont lues ;
2. dans ces sections, seule une **ligne d'en-tête** (non indentée, de la forme générée) est remplacée par l'intitulé
   neutre, et seulement si son intitulé est :
   - l'intitulé **actuel** d'un point de cette réunion qui vise un élément, ou
   - commence par « `référence —` » d'un élément visé par un point de cette réunion (forme par défaut, `service.ts:497`,
     gardée si l'élément a été renommé depuis) ;
3. jamais les notes (lignes indentées), jamais une autre section, jamais le texte des membres du projet : leur compte
   rendu publié et son empreinte sont inchangés ; la copie de l'invité est signalée « version pour invité ».

**Limites de (a)** (à dire avec la question) :
- un intitulé **retapé ou modifié à la main** dans le brouillon n'est pas retrouvé : il reste lisible, comme un titre
  cité dans une note ;
- un point **retiré de l'ordre du jour après la publication** n'est plus relié à son élément : son en-tête reste lisible
  dans les versions déjà publiées ;
- une ligne de note écrite sans retrait et identique à un en-tête serait remplacée (cas rare, sans perte : la version
  des membres est intacte).

**Coût de (a) revu** : **+2 à 3 cycles** (au lieu de +1 à 2) : formes générées par nature de section, versions publiées
et brouillon, intitulés renommés, essais des limites ci-dessus.

**(b)** : l'invité reçoit le compte rendu publié **et** le brouillon tels quels, titres compris ; l'intitulé neutre ne
vaut que pour l'ordre du jour. Coût nul.

#### 2. Responsables des écrans et chemin critique (MC68-K-3)

Colonne du tableau « Fichiers d'écran » de la v4 (§G) remplacée par le registre actuel (CH-48, CH-40) :

| Fichier | Responsable au registre | Changement demandé par R-48 |
|---|---|---|
| `src/renderer/features/meetings/SessionPanel.tsx` | **U** (CH-48) | participant « membre de l'équipe » ou « nom libre » ; mention « invité (lecture) » |
| `src/renderer/features/meetings/MeetingView.tsx` | **U** (CH-48) | lecture seule d'une copie de réunion ; « version pour invité » si Q-21 (a) |
| `src/renderer/features/meetings/MeetingsTab.tsx` | **U** (CH-48) | « Réunions où je suis invité » |
| `src/renderer/features/meetings/MinutesPanel.tsx` | **U** (CH-48) | « brouillon partagé » ; rechargement après un refus de révision |
| `src/renderer/features/projects/ItemEditor.tsx` | **U** (CH-48) | extrémité de remplacement (titre, état), non ouvrable |
| `src/renderer/features/portfolio/DependenciesTab.tsx` | **U** (CH-48) | idem |
| écrans du projet listés dans la fiche de U | **U** (CH-48) ; **R** garde `ProjectHistory.tsx`, `BaselinesTab.tsx`, `PhasesTab.tsx` (CH-40) | projet en copie partielle (C-7) |
| écran « Mon travail » (à créer) | **U** | réunions où l'on est invité |

**Phrase commune** (reprise de la fiche de U) : « U vise à refaire les écrans des réunions avant L4 ; après L4 (L5 pour
`ItemEditor` et `DependenciesTab`), U réalise les changements du §G tant que CH-48 est actif ; si U tarde, la
coordination les confie à un autre responsable par un moment B ; L7 vient après ces changements. »

**Ce que K fournit** : la méthode d'API et la donnée (L4, L5, C-7) ; aucun fichier d'écran de U. **K n'attend pas U
pour L0 à L6.**

**Chemin critique corrigé** : L0 → L1 → L2 → (L4 après le préalable C5 ; L5) → **changements d'écran de U** → L7. L3,
L5 et L6 avancent en parallèle une fois L0 figé.

**Essais partagés avec U** (rappel de la livraison) : `tests/unit-web/portfolio-extremite-masquee.test.ts` passe à U et
lit `src/core/access/masking.ts` (K) : tout changement des libellés masqués en L5 (Q-13) est annoncé par la
coordination, U adapte l'essai dans le même cycle ; `tests/unit-web/sync-page-empreinte.test.ts` reste à K et doit
rester vert sans modification.

#### 3. Chiffrage complet (MC68-K-2)

**C-7, rangé et chiffré** [H] :
- option **(A)** (préférence de K) : les méthodes de lecture du noyau (`projects.get`, `items.get`, `items.list`)
  lisent les copies partielles ; fichiers du noyau (COORD) et port de lecture des copies (K) ; lot **L5** ; **+2 à 3
  cycles** ; écrans de projet inchangés, sauf la mention « lecture seule » (U) ;
- option **(B)** : écran de lecture séparé ; lot **L4** côté API (+1) ; l'écran est à U (hors chiffrage de K).

**Changements d'écran du §G** : **non comptés** dans le chiffrage de K ; ils sont au chiffrage de U. Ordre de grandeur
[H] pour U : 2 à 4 cycles une fois L4 et L5 livrés.

**Portée « par compte »** (§4) : +0 à 1 cycle en L0 et L1.

**Fourchette de K, entière** :

| Cas | Cycles |
|---|---|
| lots L0 à L7 et préalable C5 (v4) | 36 à 61 |
| + portée « par compte » | 36 à 62 |
| + C-7 option (A) | **38 à 65** |
| + Q-21 option (a) | **40 à 68** |

Sommes : 36 + 0 + 2 + 2 = 40 ; 61 + 1 + 3 + 3 = 68. Avec Q-21 (b) : 38 à 65. La v4 annonçait « 63 avec Q-21 (a) » ;
ce chiffre est remplacé : il ne comptait ni C-7, ni la portée par compte, et (a) était sous-estimée.

**Hors chiffrage, dit** : écrans de U (ci-dessus) ; relevé des modifications au point [H] ; coût des règles au point
pour les copies partielles [H] ; responsable du module des réunions (C-1).

#### 4. Portée « par compte » dans L0 (MC68-K-4)

Le chantier U attend une portée « par compte » pour les préférences d'interface (R-51 : la disposition d'une personne
la suit d'un poste à l'autre ; `U-ergonomie.md:63-66`). [P] **Ajoutée au contrat L0** comme quatrième portée de table
répliquée, avec les portées espace, projet et lien :
- **déclaration** : une table répliquée de portée « compte » nomme sa colonne de compte (identifiant du compte de
  l'espace) ;
- **remise** : une opération qui écrit une ligne de compte X n'est remise qu'aux postes dont le **compte qui
  synchronise** est X (Q-4), et toujours gardée au point ; l'état initial et l'état réduit ne contiennent que les lignes
  du compte du poste ;
- **poste partagé** (Q-4) : seules les préférences du compte qui synchronise arrivent ; un changement de ce compte sur le
  poste est un changement de portée (réalignement, §B de la v4) ;
- **droits** : les écritures de portée compte ne visent que le compte courant (contrôle du module `ui`, ADR-U1) ; un
  **modèle d'équipe** publié reste de portée espace ;
- **conflits entre deux postes** du même compte : règles de C4 (ADR-K9) ; leur forme exacte est à l'ADR-U1, relue par K
  avant toute déclaration de capture ou de réplication du module `ui` ;
- **essai L0/L1** : la ligne de préférence d'un compte n'est jamais remise au poste d'un autre compte, ni dans l'état
  initial.

#### 5. Q-17 : refus de lancement (MC68-K-6)

Ajouté aux **choix réversibles (R-42)**, n° 13 : « le point refuse de se lancer sous un compte du système qui a ouvert un
espace d'équipe de la même équipe ; sinon confirmation explicite que la machine ou le compte est réservé ». Alternative
présentée au moment A : une **simple mention** à l'écran d'hébergement (O), sans refus. Le choix revient au moment A ;
L6 coûte 1 à 3 cycles avec le refus, 1 à 2 sans.

#### 6. Termes et conditions (MC68-K-7)

- **Q-9** : la construction en parallèle vaut « si les chantiers ne se gênent pas, vérifié par la coordination »
  (réponse du propriétaire) ; la frontière du §2 et le contrôle des chevauchements du moment A en sont la vérification.
- **« cycles »** remplace « moments C » dans tout texte destiné au propriétaire, dont Q-21.
- **Titre de l'ADR** mis à jour dans « ADR proposées » : réponses reçues le 2026-10-05 ; seule Q-21 reste ouverte.

**Q-21, formulation pour le propriétaire** (termes simples) : « Le compte rendu d'une réunion recopie les intitulés de
l'ordre du jour, donc le titre des éléments du projet. Pour un invité, faut-il : (a) remplacer, dans le compte rendu et
le brouillon qu'il reçoit, les en-têtes des points repris d'un élément par l'intitulé neutre (un titre retapé ou
modifié à la main reste lisible, comme dans les notes ; les membres gardent le compte rendu publié ; 2 à 3 cycles) ;
ou (b) lui remettre le compte rendu et le brouillon tels quels, titres compris (aucun coût) ? »

**Vérifié pour cette version** : relecture de `meetings/service.ts:903-925`, `core/meetings/minutes.ts:70-78`,
`:99-103`, du registre (CH-48, CH-40) et de `docs/chantiers/U-ergonomie.md:60-70` à `4b34514`. Aucun essai
(documentation seule).

**Fichiers** : cette fiche seulement (entrée au journal ; renvoi et titre mis à jour dans « ADR proposées »).

**Contrôle des chevauchements (version 5)** : `node scripts/controle/check-overlaps.mjs --chantier K` (10:43:32Z, après `1fbc444`) : **0 bloquant** ; « vérification incomplète » (branches sans base commune). `npm run verify` non requis : seule cette fiche est modifiée.

### 2026-10-05T12:29Z — LIV-20261005-1230-K reçu (lu à 12:28Z ; MC69 : `11e790a` intégré, levée sous réserves ; MC69-K-2 à K-5, K-7 pour la prochaine version de l'étude ou le moment A ; MC69-UA-1, UA-2, UA-3, UA-5, UA-8 et K-6 au lot L0, au moment A ; Q-21 posée au propriétaire ; aucun lot avant le moment A ; assemblage `a5b43a0` fusionné ; `check-overlaps --chantier K` 12:28:59Z : 0 bloquant)

### 2026-10-05T14:20Z — LIV-20261005-1430-K reçu (lu à 14:18Z ; MC71 : ADR-U1 v2 relue avec ADR-K11 v5, recevable sous réserves ; liste fermée MC71-UC-2, UC-4, UC-6, UC-7, UC-9, UC-11, UC-15, UC-16 à traiter dans la prochaine version de l'étude ou au moment A ; déclaration de réplication du module `ui` en attente de mon accord écrit (UC-4) ; choix R-42 de la coordination noté (option A, `data.changed`) ; Q-21 toujours posée ; aucun lot avant le moment A ; assemblage `0c34137` fusionné ; `check-overlaps --chantier K` 14:19:18Z : 0 bloquant)

### 2026-10-05T15:15Z — LIV-20261005-1530-K reçu (lu à 15:15Z ; information : guide du ton `docs/ergonomie/TON.md`, glossaire `docs/ergonomie/GLOSSAIRE.md` et texte d'état de la synchronisation (`sync/service.ts:433`, badge court « Testé sur serveur simulé », détail dans l'Aide, « Non vérifié sous Windows » seulement là où c'est l'état) notés pour le lot L0 de R-48, au moment A ; rien construit d'ici là ; assemblage `0a52027` fusionné ; `check-overlaps --chantier K` 15:15:32Z : 0 bloquant)

### 2026-10-05T16:28Z — LIV-20261005-1630-K reçu (lu à 16:27Z ; MC73, information : accusé `fb61cbb` conforme ; lot U3 intégré, module `ui` sans réplication ; notés pour le moment A : MC73-UA-1 (U déclare seulement `stationTables` `ui_station_preferences`, `ui_meta` et `uncapturedMethods` `ui.*`) et MC73-UA-5 (précisions d'accès `ui.*` à inscrire dans `src/core/access/catalog.ts` avant la déclaration de réplication du module `ui`, avec MC71-UC-15) ; accord écrit sur l'ADR-U1 §4.1 à §5 toujours attendu (MC71-UC-4) ; aucun lot avant le moment A ; assemblage `1172911` fusionné ; `check-overlaps --chantier K` 16:27:26Z : 0 bloquant)

### 2026-10-05T17:26Z — LIV-20261005-1740-K reçu (lu à 17:25Z ; MC74, information : accusé `f7da7bc` conforme ; déclaration limitée du module `ui` intégrée, réplication toujours suspendue à mon accord écrit sur l'ADR-U1 §4.1 à §5 (MC71-UC-4), au moment A ; décision R-52 notée : estimations en heures ou en cycles seulement, recherche d'une bibliothèque éprouvée avant d'écrire une fonction et raison écrite dans cette fiche, aucune adoption avant la réponse à Q-23 ; relecture dès la poussée ; aucun lot avant le moment A ; assemblage `f82e8ab` fusionné ; `check-overlaps --chantier K` 17:26:00Z : 0 bloquant)

### 2026-10-06T14:50Z — LIV-20261006-1450-K reçu (lu à 14:49Z ; mission 4 lancée : construction de R-48, moment A du 2026-10-06 ; Q-21 (b) et Q-23 (`node-diff3` 3.2.1, ajouté par la coordination) notés ; C-1 à C-7 répondus (`REP-20261006-1400-K-R48.md`), module des réunions à K (CH-49), autorisation ponctuelle `types.ts` et `CONTRACTS.md` §9 pendant L0 ; je commence par L0 ; assemblage `bedb968` fusionné, `npm install` fait)

### 2026-10-06T15:12Z — Compte rendu R-48 lot L0 (LIV-20261006-1450-K) : contrats, portées, protocole 2, copie de réunion, `ui.*` ; étude courte ; mutations 11/11

**UC** : UC-42, UC-29 à UC-33, UC-36. Assemblage `bedb968` fusionné, `npm install` fait (`node-diff3` présent, non
employé en L0). Code et essais : `f4eaacd`, `19c57e5`. **Contrat seul** : rien n'est branché au point ni au poste ;
mode individuel et équipe actuels inchangés.

#### Fait

- **`src/backend/modules/types.ts`** (autorisation ponctuelle de L0 ; ajouts seulement, plus le seul commentaire de
  règle de `stationEventKinds`) :
  - `TableScope` : `workspace`, `project` (chemin `ProjectPath` vers le projet, étapes `via`), `link` (deux
    extrémités), `account` (colonne du compte ; `noAccountValues` jamais remises, MC71-UC-11) ; `TableScopes` ;
  - `BackendModule.tableScopes`, **distinct de `replication`** : n'active jamais la capture (MA48-1, MA48B-2) ;
  - `MeetingGuestPorts` (`guestsOf`, `guestDocument`) et `BackendModule.meetingGuests`, fournis en L4 ;
  - C-6 dans le commentaire de `stationEventKinds` : retrait par portée dans l'état réduit (plages, contexte
    `scope`) ; report de tout l'historique propre au poste (`isStationHistory`) au réalignement ; jamais dans un espace
    ouvert. Types et signatures existants inchangés.
- **`src/backend/modules/sync/scopes.ts`** (nouveau) : `checkTableScopes` (nom, table propre au poste, double
  déclaration, colonnes et chemins réels) ; liste des tables répliquées ou reproduites sans portée (refus en L2).
- **Portées déclarées des modules de K** : `access` (quatre tables, espace : MC64-K-1), `sync`
  (`sync_station_event_ranges`, espace), `meetings` (sept tables, projet, par la réunion). Le module des réunions **ne
  déclare pas sa réplication** (L4) : il reste non capté (essai).
- **`src/core/sync/protocol.ts`** : protocole 2 figé, non branché (`SYNC_PROTOCOL_V2`, `rowScopeSchema`,
  `pulledOperationV2Schema`, `servedScopeSchema`, `scopeChangedSchema`, documents de copie de réunion, d'objet et
  d'en-tête de projet, retrait, `pullResponseV2Schema` strict).
- **`src/core/contracts/api/meetings.ts`** (CH-49) : `GuestMeetingDocument` (Q-14 avec objets produits, Q-7, Q-15, Q-1,
  **Q-21 (b)** : compte rendu et brouillon tels quels) ; `meetingsR48Params` (`meetings.listInvited` filtrable par dates,
  pensée pour `listAcross`, MA48-13 ; `meetings.getGuestCopy`) et `accountId` de `addParticipant`, **figés, non
  branchés** (ajoutés à `meetingsParams` en L4 avec leurs gestionnaires). En-tête : responsable K pendant la mission 4.
- **`src/core/meetings/guest.ts`** (nouveau, nommé par C-1) : `neutralAgendaTitle`, `guestAgendaTitle`.
- **`src/core/contracts/api/access.ts`** : `ProjectReach` (`entire`, `partial`, `guest`, `none`), calculé en L3.
- **Catalogue** (`src/core/access/catalog.ts`, MC71-UC-15, MC73-UA-5) : groupe « Disposition de l'interface » ; six
  méthodes `ui.*` du compte courant ou du poste **toujours permises** (motif écrit) ; `ui.publishTeamTemplate` et
  `ui.retireTeamTemplate` de nature **administration**. Le plafond des méthodes toujours permises de
  `tests/unit/access.test.ts` passe de 38 à 44, avec la liste exacte des six et leur motif épinglés.
- **`docs/CONTRACTS.md` §9** (C-4) : §9.1 (1) « Limite générale » réécrit (R-46 D inchangée, moyen changé, MA48-12 ;
  identifiants opaques sans objet pour le partage ; résidu Q-6, Q-15) ; §9.7 nouveau (R-48).

#### Étude courte de L0

**1. Portées proposées des tables des autres modules** (à transmettre par la coordination ; texte à copier dans
chaque `index.ts`, champ `tableScopes`, jamais `replication`). « Poste » = à déclarer propre au poste
(`stationTables`) plutôt qu'avec une portée ; [?] = à confirmer par le responsable.

| Module (responsable) | Table | Portée proposée |
|---|---|---|
| core (COORD) | `workspace_meta`, `method_versions` | `{ kind: 'workspace' }` |
| core | `projects` | `{ kind: 'project', project: { column: 'id' } }` |
| core | `ref_counters`, `items`, `proposals`, `project_migrations`, `project_phases`, `milestone_decisions`, `project_baselines` | `{ kind: 'project', project: { column: 'project_id' } }` |
| core | `links` | `{ kind: 'link', ends: [{ column: 'project_id' }, { column: 'to_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] }] }` |
| core | `events` (reproduite) | `{ kind: 'project', project: { column: 'project_id' } }` (nul : espace ; sert au retrait par portée, C-6) |
| recordings (M) | `recording_shares`, `recording_share_grants` | `{ kind: 'project', project: { column: 'project_id' } }` |
| recordings | `recording_share_authorizations` | `{ kind: 'workspace' }` |
| documents (L) | `document_templates`, `document_template_versions` | `{ kind: 'workspace' }` |
| documents | `document_details` | `{ kind: 'project', project: { column: 'project_id' } }` |
| documents | `document_versions` | projet par `document_id` → `items.project_id` |
| packs (G) | `packs_versions` | `{ kind: 'workspace' }` |
| connectors (M) | `connector_connections`, `connector_syncs`, `connector_mail_accounts` [?] | projet par `project_id` |
| connectors | `connector_links` | projet par `connection_id` → `connector_connections.project_id` |
| connectors | `connector_mail_proposals`, `connector_mail_sends` | projet par `account_id` → `connector_mail_accounts.project_id` [?] |
| providers (M) | `provider_configs`, `provider_tests` | **poste** [?] (configuration d'un fournisseur et ses essais, propres à ce poste) ; sinon espace |
| providers | `provider_runs` | **poste** [?] (traces d'appels de ce poste) ; sinon projet par `project_id` |
| finance (COORD) | `finance_capacities` | projet par `project_id` |
| portfolio (COORD) | `portfolio_capacities` | `{ kind: 'workspace' }` |
| imports (COORD) | `import_batches` | projet par `project_id` |
| imports | `import_rows` | projet par `batch_id` → `import_batches.project_id` |
| ui (U) | `ui_preferences` | `{ kind: 'account', column: 'account_key', noAccountValues: ['local'] }` |
| ui | `ui_team_templates` | `{ kind: 'workspace' }` |
| extensions (N) | `extensions`, `extension_versions`, `extension_contributions`, `extension_policy` | `{ kind: 'workspace' }` |
| extensions | `extension_runs`, `extension_calls` | **poste** [?] (exécutions sur ce poste) |

Limite dite (MA48-14) : jusqu'aux déclarations et à L2, ces tables gardent le comportement actuel ; entre L1/L2 et
L5, les liens entre projets hors portée manquent de l'état réduit et une copie partielle n'est pas lisible par les
écrans.

**2. Accord écrit de K sur l'ADR-U1 §4.1 à §5** (MC71-UC-4) : **accordé**, aux conditions suivantes, vérifiées au
moment C de la déclaration répliquée du module `ui` :
- §4.1 : forme conforme à la v5 §4 et à `TableScope` (`account_key`, `noAccountValues: ['local']`) ;
- §4.2 : passage par la portée espace puis compte **confirmé** (MC69-UA-8) ; la déclaration de U se fait par
  `tableScopes` (U modifie `src/backend/modules/ui/index.ts` dans le même cycle que L1 ; MC71-UC-7 : ajouté à la liste
  des déclarations) ;
- §4.3 : garde de l'appel direct seulement, jamais au rejeu ; **`sync.node` suffit** (MC71-UC-9 : `state` et
  `tokenAccountId` confirmé par l'en-tête `x-pos-account`) ;
- §4.4 : option A (`data.changed`, aussi au rejeu reçu) ; **concordance par portée « compte »** avancée au **lot L1**
  (MC71-UC-6 : les empreintes du point et du poste ne comptent, pour une table de portée compte, que les lignes du
  compte du jeton ; +0 à 1 cycle, compté dans la portée « compte ») ;
- §5 : préférences personnelles « dernière écriture acceptée par le point gagne » : **admis**, à condition que
  `ui.setPreferences` ne contrôle **aucune révision au rejeu** (rejeu identique partout) et que le poste qui perd soit
  prévenu par la notification de l'option A ; modèles d'équipe : contrôle de révision (`CONFLICT`), présenté comme un
  conflit C4 (ADR-K9) à l'auteur.

**3. Liste fermée de MC71** :
- UC-2 : disposition gardée sur le poste (`ui_station_preferences`) : **reportée** au réalignement avec les données
  propres au poste (B.1) ; perdue à `sync.join` (nouvelle jonction) : **limite écrite**, comme toute table propre au
  poste.
- UC-11 : **confirmé** : `local` n'est remise à aucun poste et reste au point.
- UC-16 : **confirmé** : le retrait des copies devenues hors portée vient du réalignement (état réduit, L1, L2) et du
  refus des espaces du protocole 1 (C-5, L2).
- UC-6, UC-7, UC-9 : ci-dessus.

**4. Étude U-16 (a), garde par compte attendu** (`REP-20261006-0845-U.md`) : **retenue par K**, à construire en L3 :
- l'appel direct porte, **hors des paramètres** (jamais capté), le compte sous lequel l'écran a lu ses droits
  (`expectedAccountId`, contrat d'appel du pont : à ajouter par la coordination) ;
- la garde d'accès de K compare, **avant** la décision : compte courant différent → refus `CONFLICT`, détail
  `{ reason: 'account_changed' }`, message « Le compte de ce poste a changé : rechargez l'écran. », **sans** inscription
  au Journal (aucun appel n'a été fait au nom du nouveau compte) ; aucun code d'erreur nouveau ;
- au rejeu : champ absent, aucun contrôle ;
- coût : +0,5 à 1 cycle en L3, après l'ajout du champ par la coordination.

**5. Chiffrage en cycles** (règle 14) :
- reprise du module des réunions (C-1) : la part propre au module (déclaration, rejeu des écritures, invitation,
  document, liste, fusion) est déjà dans L4 (8 à 15) ; la prise en main du module et de ses essais s'y ajoute : **+1
  cycle** ;
- déclarations de portée des autres modules : texte fourni ci-dessus (fait en L0) ; leur intégration par chaque
  responsable : 0 cycle de K ; essais de L2 sur toutes les tables : compris dans L2 ;
- part lancée (L0 à L4 et C5) : **32 à 55 cycles** (31 à 54 + 1 pour C-1) ; L0 lui-même : 2 à 3, comme prévu.

**6. Bibliothèques (R-52, règle 15)** : rien de nouveau écrit qu'une bibliothèque fait déjà ; formes du protocole par
`zod` (déjà employé) ; `node-diff3` réservé à L4.

**7. Corrections demandées par MC69 (pour mémoire, dans cette version)** : limite 1 de Q-21 (a) et MC69-K-3 sans objet
(Q-21 (b) retenue) ; MC69-K-4 : la base L4 garde 8 à 15, `MeetingView.tsx` étant à U (double compte possible, dit) ;
MC69-K-5 : fourchette avec C-7 (B) sans objet (C-7 (A) retenue) ; MC69-K-7 : phrase commune tirée de
LIV-20261005-1015-K.

#### Vérifié

- `typecheck`, `lint:boundaries` conformes.
- Essais nouveaux : `tests/unit/sync-portees.test.ts`, `tests/integration/sync-portees-declarees.test.ts`,
  `tests/integration/access-ui-precisions.test.ts` ; suites accès, `ui`, réunions : 28 fichiers, 199 essais, 1 échec
  (plafond du nombre de méthodes toujours permises) corrigé comme dit ci-dessus.
- Mutations (`mut-l0.py`, worktree jetable de `19c57e5`, TMPDIR privé, 15:00:33Z → 15:01:37Z) : **11/11 détectées**.
- `npm run verify` (15:00:00Z → 15:12:16Z, code de `19c57e5`) : **vert** — vitest 278 fichiers réussis, 1 sauté ; 2928 essais réussis, 36 sautés (2921 de l'assemblage + 7 nouveaux) ; e2e 103 réussis, 1 sauté.
- `check-overlaps --chantier K` : **après la poussée**, consigné dans l'entrée qui suit.

**Fichiers** : `src/backend/modules/types.ts`, `src/backend/modules/sync/scopes.ts`, `src/backend/modules/access/index.ts`,
`src/backend/modules/sync/index.ts`, `src/backend/modules/meetings/index.ts`, `src/core/sync/protocol.ts`,
`src/core/contracts/api/meetings.ts`, `src/core/contracts/api/access.ts`, `src/core/meetings/guest.ts`,
`src/core/access/catalog.ts`, `docs/CONTRACTS.md` (§9 seulement), essais ci-dessus, `tests/unit/access.test.ts`, cette
fiche. La coordination n'a touché ni `types.ts` ni le §9 depuis `bedb968` (vérifié par `git log bedb968..HEAD`).

**Demandes à la coordination** :
- transmettre les portées du point 1 aux responsables (COORD, M, L, G, N, U) ;
- U-16 (a) : ajouter `expectedAccountId` au contrat d'appel du pont si la coordination retient la proposition ;
- prévenir U : accord ADR-U1 donné ; précisions `ui.*` inscrites.

Script des mutations L0 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations du lot L0 de R-48 (portées, protocole 2, copie de réunion, précisions ui.*). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-l0.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
SCO = 'src/backend/modules/sync/scopes.ts'
CAT = 'src/core/access/catalog.ts'
PRO = 'src/core/sync/protocol.ts'
GST = 'src/core/meetings/guest.ts'
MEE = 'src/backend/modules/meetings/index.ts'
T_SP = 'tests/unit/sync-portees.test.ts'
T_SD = 'tests/integration/sync-portees-declarees.test.ts'
T_UI = 'tests/integration/access-ui-precisions.test.ts'
T_AC = 'tests/unit/access.test.ts'
MUTS = [
  ('L0 table propre au poste admise avec une portée', SCO,
   "      if (station.has(table)) add('table propre au poste : jamais de portée');\n", "", [T_SP]),
  ('L0 double déclaration admise', SCO,
   "      if (other) add(`portée déjà déclarée par le module « ${other} »`);\n", "", [T_SP]),
  ('L0 colonnes des étapes du chemin non contrôlées', SCO,
   "      hasColumn(step.table, step.column, `${what}, colonne`);\n", "", [T_SP]),
  ('L0 tables reproduites oubliées dans les tables sans portée', SCO,
   "[...(m.replication?.replicatedTables ?? []), ...(m.replication?.reproducedTables ?? [])]", "[...(m.replication?.replicatedTables ?? [])]", [T_SP, T_SD]),
  ('L0 réunions : chemin du projet par une colonne inexistante', MEE,
   "    meeting_agenda: { kind: 'project', project: viaMeeting('meeting_id') },", "    meeting_agenda: { kind: 'project', project: viaMeeting('meeting') },", [T_SD]),
  ('L0 réunions : une table sans portée', MEE,
   "    meeting_minutes: { kind: 'project', project: viaMeeting('meeting_id') },\n", "", [T_SD]),
  ('L0 réunions : réplication déclarée (capture activée)', MEE,
   "  resolveAccessTarget: resolveMeetingsAccessTarget,\n", "  resolveAccessTarget: resolveMeetingsAccessTarget,\n  replication: {},\n", [T_SD]),
  ('L0 publication d’un modèle d’équipe sous la règle par défaut', CAT,
   "  'ui.publishTeamTemplate': a('Proposer ou modifier un modèle de disposition à l’équipe', 'interface'),\n", "", [T_UI]),
  ('L0 disposition du compte sous la règle par défaut', CAT,
   "  'ui.setPreferences': always('Enregistrer sa disposition de l’interface', 'interface', OWN_LAYOUT, 'write'),\n", "", [T_UI, T_AC]),
  ('L0 tirage du protocole 2 non strict', PRO,
   "export const pullResponseV2Schema = z.strictObject({", "export const pullResponseV2Schema = z.object({", [T_SP]),
  ('L0 intitulé neutre aussi pour un point libre', GST,
   "  return point.itemId ? neutralAgendaTitle(point.position) : point.title;", "  return neutralAgendaTitle(point.position);", [T_SP]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Contrôle des chevauchements du lot L0** : `node scripts/controle/check-overlaps.mjs --chantier K` (15:12:35Z, **après** la poussée de `902282b`) : **0 bloquant** ; 9 « à examiner » `UC_PARTAGE` (UC-21, UC-29 à UC-33, UC-36, UC-37, UC-42 : UC partagés sans découpage au registre, ligne UC de la mission 4) ; 6 informations `FICHIER_ATTRIBUE_AILLEURS · CH-49` (`types.ts`, autorisation ponctuelle de L0) ; « vérification incomplète » (branches sans base commune).

### 2026-10-06T16:08Z — LIV-20261006-1610-K reçu (lu à 16:08Z ; MC86 : lot L0 levé sous réserves et intégré ; autorisation ponctuelle de L0 close, sauf la phrase du §9 de MC86-K-6 pendant L1 ; portées transmises aux responsables ; U-16 (a) retenu ; suite : L1, puis L2, L3 possible ; assemblage `4c6488e` fusionné, `npm install` fait)

**En tête de L1 — règle corrigée des chemins vers le projet (MC86-K-1)**, à recopier par la coordination dans le
commentaire de `ProjectPath` (`types.ts`) :
- valeur **nulle dans la colonne propre** de la ligne (`column`, avant toute étape) : ligne de portée **espace**
  (par exemple un événement sans projet) ;
- **jonction absente** (aucune ligne de `table` dont `key` vaut la valeur courante) **ou valeur nulle à une étape
  `via`** : la ligne est de portée **« origine seule »** : gardée au point, remise à **aucun** autre poste, et relevée
  au journal du point comme anomalie (table, identifiant). Choix de K (R-42) : jamais l'espace (ce serait remettre à
  toute l'équipe une ligne dont le projet est inconnu) ; pas le refus de l'opération (les clés étrangères rendent ce
  cas anormal ; un refus bloquerait chez l'auteur une écriture légitime pour une incohérence de l'espace du point).
- **Essai de L1** : opération qui écrit une ligne dont l'étape `via` ne trouve pas sa jonction → portée vide, opération
  non remise au poste d'un autre compte, anomalie relevée au point ; ligne dont la colonne propre est nulle → portée
  espace, remise à tous.

**MC86-K-2, K-3, K-6, K-7** : dans L1. **U-16 (a)** : `expectedAccountId` nécessaire **au début de L3**, que je place
après L1 (L3 commence au plus tôt au moment C de L1).

**Contrôle des chevauchements** (accusé MC86) : `check-overlaps --chantier K` (16:08:46Z, après la poussée de `51c81b5`) : **0 bloquant** ; 9 « à examiner » `UC_PARTAGE` déjà connus ; « vérification incomplète » (branches sans base commune).

### 2026-10-06T17:02Z — LIV-20261006-1710-K reçu (lu à 17:02Z ; règle MC86-K-1 recopiée dans `types.ts` par la coordination, `8737633` ; portées du noyau, `finance`, `portfolio`, `imports` déclarées ; port `ModuleContext.print` noté, sans effet sur K ; MC87-A-3 et A-4 pour L1 ; assemblage `2d247d4` fusionné, `npm install` fait)

**En tête de L1 — combinaison des portées (MC87-A-3)** :
- **Lien à deux extrémités** : chaque extrémité est résolue par son `ProjectPath` ; la ligne a **deux** portées (une par
  extrémité), jamais leur union. Comme toute opération n'est remise qu'à un poste dont la portée contient **toutes** ses
  portées (ADR-K11 v4 §A.2), un lien entre A et B n'est remis qu'aux postes qui lisent **A et B** ; un lecteur de A seul
  le reçoit au lot L5 par l'extrémité de remplacement (Q-13). Une extrémité « origine seule » (jonction absente) rend la
  ligne entière « origine seule ».
- **« Origine seule » dans une opération** : c'est une portée qu'**aucun** poste ne contient. Une opération qui écrit
  au moins une ligne « origine seule » n'est donc remise à **aucun** autre poste, quelles que soient ses autres lignes ;
  elle est gardée au point, l'anomalie relevée (table, identifiant). Une opération sans aucune ligne répliquée reste
  « origine seule » (A.5).
- **Essais de L1** : lien entre A et B → remis au lecteur de A et B, pas au lecteur de A seul ; opération qui écrit une
  ligne de A et une ligne dont l'étape `via` ne trouve pas sa jonction → remise à personne, anomalie relevée ; ligne
  dont la colonne propre est nulle → portée espace.
- **MC87-A-4** (rappel de MC86-K-7) : `viaItem` réutilisé dans `meetings/index.ts` en L1.

**Contrôle des chevauchements** (accusé MC87) : `check-overlaps --chantier K` (17:02:27Z, après la poussée de `3dbfc16`) : **0 bloquant** ; 9 « à examiner » `UC_PARTAGE` déjà connus ; « vérification incomplète » (branches sans base commune).

### 2026-10-06T17:51Z — LIV-20261006-1800-K reçu (lu à 17:50Z ; MC88 : accusé `28c25ec` levé et intégré, phrase de MC87-A-3 recopiée par la coordination dans la portée `link` ; suites pour L1 et L2 ; assemblage `8146830` fusionné, `npm install` fait)

**Pour L1, décisions écrites** :
- **MC88-U-10, extrémité de portée espace** : une extrémité dont la colonne propre est nulle est de portée espace,
  **neutre** dans la combinaison (tout poste la contient) : la ligne a alors la portée de l'autre extrémité. Étape `via`
  à valeur nulle : « origine seule », par la règle de `ProjectPath` (MC86-K-1).
- **MC88-U-9, opération mêlant des lignes de A et une ligne « origine seule »** : remise à personne, comme écrit. Pour
  les lecteurs de A, le point **enregistre l'écart** (numéro, projet A, motif « anomalie : ligne sans projet ») et le
  signale au tirage suivant ; le poste le range en divergence visible et **demande un réalignement** (état réduit, qui
  contient les lignes de A et jamais la ligne « origine seule ») ; la concordance par portée est vérifiée après ce
  réalignement, jamais en excluant des lignes. Essai L1 (point : écart enregistré et signalé) et L2 (poste : réalignement,
  concordance verte).
- **MC88-N-1, N-2, M-1, retrait générique (`station.ts`)** : choix de K : le retrait des tables propres au poste, dans la
  **seule copie de préparation**, **lève puis recrée** dans la même transaction les déclencheurs `BEFORE DELETE` de
  chaque table retirée (lus dans `sqlite_master`, recréés avec leur texte exact), comme `events_no_delete` ;
  toute autre erreur est **nommée** (« Retrait des données propres au poste : table X refusée (cause) »), jamais un
  message brut. Construit en tête de L1, avec un essai sur une archive d'avant `extensions.0007`.

**Pour L2 (MC88-M-8), déclencheurs `BEFORE DELETE` des tables portées** (relevé sur un espace neuf de `8146830`) :
- portée projet : `events_no_delete` (noyau, reproduite), `milestone_decisions_no_delete`,
  `project_baselines_no_delete` (noyau), `document_versions_no_delete` (documents), `import_rows_no_delete`
  (imports), `meeting_minutes_no_delete` (réunions) ;
- portée espace (jamais retirées par portée) : `method_versions_no_delete_published`,
  `document_template_versions_no_delete`, `extensions_no_delete`, `extension_versions_no_delete`,
  `extension_contributions_no_delete` ;
- portée non déclarée à `8146830` (lot de M non intégré) : `connector_mail_sends_no_delete`, `connector_syncs_no_delete`.
Le retrait par portée de L2 se fait, comme le retrait générique, dans la copie de préparation avec la même levée et
recréation des déclencheurs ; aucun déclencheur n'est levé dans un espace ouvert.

**Contrôle des chevauchements** (accusé MC88) : `check-overlaps --chantier K` (17:51:28Z, après la poussée de `6432bae`) : **0 bloquant** ; 9 « à examiner » `UC_PARTAGE` déjà connus ; « vérification incomplète » (branches sans base commune).

### 2026-10-06T18:33Z — LIV-20261006-1830-K reçu et traité (lu à 18:20Z ; MC89 : accusé `fc22581` intégré ; L-18 (2) fait ; assemblage `26428f5` fusionné, `npm install` fait)

**L-18 (2)** (`REP-20261006-1820-L-18.md`, R-42) : `src/core/access/catalog.ts` : `documents.exportPlanningPdf` et
`documents.exportProjectXml` reçoivent la précision de `documents.exportPdf` (lecture, groupe `documents`, élément
`documentId`, donc lecture du projet de la pièce) ; libellé de `documents.exportView` : « Exporter une vue en classeur ou
en PDF ». Code : `08e5c64`.

**Vérifié** :
- essai `tests/integration/access-exports-l18.test.ts` : précision identique à `exportPdf` ; en équipe, un lecteur du
  projet exporte en XML de projet (2 tâches) ; un compte sans accès au projet est refusé (`FORBIDDEN`) pour les deux
  exports, rien d'écrit ;
- mutations (`mut-l18.py`, worktree jetable de `08e5c64`, TMPDIR privé, 18:21:31Z → 18:21:48Z) : **3/3 détectées**
  (chaque méthode rendue à la règle par défaut ; portée espace) ;
- `npm run verify` (18:21:53Z → 18:33:39Z, sur `08e5c64`) : **vert** — vitest 287 fichiers réussis, 1 sauté ; 2969 essais réussis, 36 sautés ; e2e 105 réussis, 1 sauté ;
- `check-overlaps --chantier K` : après la poussée, consigné ci-dessous.

Script des mutations L-18 :

```python
#!/usr/bin/env python3
"""Mutations des précisions d’accès L-18 (2). Usage :
TMPDIR=<dossier privé> [MUT_UID=<uid>] python3 mut-l18.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». `MUT_UID` (lancé en root, dans un
espace de montage privé) : vitest tourne sous ce compte sans privilège (`setpriv`), le dossier temporaire lui est
attribué. Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
STO = 'src/backend/content-store/store.ts'
STA = 'src/backend/modules/sync/station.ts'
T_MS = 'tests/integration/sync-magasin-espace.test.ts'
T_HP = 'tests/integration/sync-historique-poste.test.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_ML = 'tests/integration/sync-move-leave.test.ts'
CAT = 'src/core/access/catalog.ts'
T_EX = 'tests/integration/access-exports-l18.test.ts'
MUTS = [
  ('L-18 exportProjectXml sous la règle par défaut', CAT,
   "  'documents.exportProjectXml': r('Exporter un planning en XML de projet', 'documents', item('documentId')),\n", "", [T_EX]),
  ('L-18 exportPlanningPdf sous la règle par défaut', CAT,
   "  'documents.exportPlanningPdf': r('Exporter un planning en PDF', 'documents', item('documentId')),\n", "", [T_EX]),
  ('L-18 exportPlanningPdf de portée espace', CAT,
   "  'documents.exportPlanningPdf': r('Exporter un planning en PDF', 'documents', item('documentId')),", "  'documents.exportPlanningPdf': r('Exporter un planning en PDF', 'documents'),", [T_EX]),
]


if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


AS_USER = os.environ.get('MUT_UID')


def vitest_failed(report, tests):
    cmd = ['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests]
    if AS_USER:
        cmd = ['setpriv', f'--reuid={AS_USER}', f'--regid={AS_USER}', '--clear-groups', *cmd, '--no-cache', '--configLoader', 'runner']
    subprocess.run(cmd, cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    if AS_USER:
        subprocess.run(['chown', '-R', '-h', f'{AS_USER}:{AS_USER}', base], check=True)
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```

**Contrôle des chevauchements** (L-18) : `check-overlaps --chantier K` (18:33:56Z, après la poussée de `9be76f7`) : **0 bloquant** ; 9 « à examiner » `UC_PARTAGE` déjà connus ; « vérification incomplète » (branches sans base commune).

### 2026-10-07T19:03Z — K-L1a (reprise locale Devin) : retrait générique et déclencheurs BEFORE DELETE

**Tête de L1 de la mission 4** (choix consigné ci-dessus, MC88-N-1/N-2/M-1). Le reste de L1 n'est pas commencé.
Travail fait dans un worktree isolé (`project-os-wt/k-retrait`, branche `devin/k-retrait-declencheurs`, depuis
`devin/preparation-locale` à `b5e79d4c`) ; rien de fusionné ni poussé.

**Changement** — `src/backend/modules/sync/station.ts`, `removeStationData`, dans la transaction existante, pour chaque
table propre au poste présente : lecture des déclencheurs de la table
(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?`), rétention de ceux dont le `sql`
correspond à `/\bBEFORE\s+DELETE\b/i`, `DROP TRIGGER "<nom>"` de chacun, `DELETE FROM <table>`, recréation de chacun
par `db.exec(sql)` (texte exact), toujours dans la même transaction — comme `events_no_delete`. Les déclencheurs
non-DELETE (`*_no_update`, `AFTER …`) ne sont jamais levés. Toute erreur qui n'est pas déjà une `PosError` devient
`PosError('VALIDATION', 'Retrait des données propres au poste : table <t> refusée (<cause>).')` ; la transaction est
alors annulée, rien n'est retiré. Signature et type `StationRemoval` inchangés ; aucun autre fichier de `src` touché
(les migrations figées d'`extensions`/`connectors` ne sont pas modifiées).

**Essais** — `tests/integration/sync-retrait-declencheurs.test.ts` (motif attribué à K) :
- E1 « archive d'avant `extensions.0007` / `connectors.0004` » : espace avec une synchronisation de tableur tracée
  (lignes dans `connector_connections`, `connector_links`, `connector_syncs`), déclencheurs historiques
  `connector_syncs_no_delete` (connectors.0001) et `extension_runs_no_delete` (extensions.0002) recréés dans la base
  avec leur texte exact, `backup.create`, puis premier démarrage du point (`openPointWorkspace`) : **réussit** ;
  tables propres au poste vides sur le point ; les deux déclencheurs existent à nouveau dans la base du point avec un
  `sql` identique à celui de la base d'origine ; `connector_syncs_no_update` toujours présent.
- E2 : appel direct de `removeStationData` sur un espace restauré fermé (`backup.restore`) portant un déclencheur
  `AFTER DELETE` sur `connector_syncs` qui fait `RAISE(ABORT, 'refus simulé')` : `PosError` code `VALIDATION`, message
  contenant « table connector_syncs refusée » et « refus simulé » ; comptes de toutes les tables propres au poste
  inchangés dans la copie (transaction annulée), déclencheur toujours présent.

**Mutations** (à la main, annulées après coup, essai ciblé `sync-retrait-declencheurs.test.ts`) : **3/3 détectées** —
(a) levée des déclencheurs supprimée → E1 échoue (`PosError` : `table extension_runs refusée (trigger
extension_runs_no_delete already exists)`) ; (b) recréation supprimée → E1 échoue (assertion de présence :
`expected null to be 'CREATE TRIGGER connector_syncs_no_delete…'`) ; (c) encadrement d'erreur retiré → E2 échoue
(`PosError.is(err)` : `false`, erreur SQLite brute).

**Vérifié** (dans le worktree, `ELECTRON_RUN_AS_NODE` retiré de la session) :
- `npm.cmd run typecheck` : exit 0 ;
- `npm.cmd run lint:boundaries` : exit 0 (« Frontières d'architecture : conformes. ») ;
- `npm.cmd exec -- vitest run tests/integration/sync-retrait-declencheurs.test.ts tests/integration/connectors-station.test.ts tests/integration/extensions-station.test.ts tests/integration/sync-relance-lk3.test.ts tests/integration/sync-replication.test.ts tests/integration/sync-move-leave.test.ts` : **6 fichiers, 71 essais réussis, 0 échec** (35,6 s) ;
- `node scripts/controle/check-overlaps.mjs --chantier K` : « aucun chevauchement trouvé » (2 rappels CH-49 déjà connus
  sur `types.ts`, fichier non touché ; « vérification incomplète » : branches sans base commune).

`npm run verify` complet non exécuté ici (volontairement : à faire sur l'assemblage).

**Note (2026-10-07T19:18Z, reprise locale, chantier N)** : `tests/integration/sync-retrait-declencheurs.test.ts`
(fichier de K) adapté sur `devin/n-extensions-0008` — `CREATE TRIGGER` → `CREATE TRIGGER IF NOT EXISTS` dans
`HISTORIC_TRIGGERS` pour les deux déclencheurs, sinon « already exists » une fois `extensions.0008` / `connectors.0005`
appliquées (elles rétablissent les « aucune suppression » historiques ; annoncé dans
`docs/chantiers/N-extensions-code.md`). Rien d'autre dans ce fichier.

### 2026-10-07T21:15Z — K-L1b (reprise locale Devin) : état initial **réduit** à la portée du compte (un bloc de L1, pas un cas d'usage complet)

**Un bloc cohérent de L1** (inventaire borné dans `.git/devin-parallel/k-afef7f9ea98c/rapport-l1.txt`, tracé de
`devin/chantier-k-collaboration-local-afef7f9ea98c` depuis l'assemblage `afef7f9e`) : le point peut servir un
**état initial réduit** à la portée du compte du jeton. `sync.join` ne le demande pas encore : tirage par compte
(`pull`), portée par opération et réalignement réduit restent dans L1 ; ce n'est ni un cas d'usage complet ni la
fin de la mission 4 (R-48).

**Changement** — fichiers de K uniquement :

- `src/backend/modules/sync/index.ts` : migration additive `sync.0011_scope_ranges` — reconstruction de
  `sync_station_event_ranges` (SQLite ne modifie ni un CHECK ni n'ajoute une colonne à un CHECK) : contexte
  `'scope'` admis, colonne `project_id TEXT` (projet de chaque plage, sans contenu ; extension du contrat C-6).
  Aucune migration figée touchée.
- `src/backend/modules/sync/scopes.ts` : résolution d'une ligne (lot L1) — `resolveProjectPath` (colonne propre
  nulle → portée espace ; jonction absente ou valeur nulle à une étape `via` → « origine seule », règle MC86-K-1 ;
  sinon projet résolu, cache des jointures `ViaCache`), `rowVerdict` (`delivered` / `out-of-scope` / `origin-only` /
  `no-account` ; portée `link` : **deux** extrémités exigées, jamais leur union ; portée `account` : compte désigné
  et `noAccountValues`), `ScopeView`, `ScopeReader`.
- `src/backend/modules/sync/reduced.ts` (nouveau) : `reduceToScope(directory, modules, view)` sur une copie
  restaurée jamais ouverte — verdicts calculés **avant** tout retrait (portée jugée sur les données du point, pas
  sur la copie en cours de retrait) ; une seule transaction : `BEFORE DELETE` levés puis recréés à l'identique
  (même geste que K-L1a), retraits par `rowid`, plages `events` retirées relevées par projet
  (`sync_station_event_ranges`, contexte `'scope'`, contiguës), `PRAGMA foreign_key_check` obligatoire (T1 couvre
  `links`, le seul lien inter-projets réel ; toute autre casse refuse l'état), magasin des contenus repruné et
  fichiers `pathColumn` des lignes retirées supprimés de `files/` après validation ; compte rendu `ScopeRemoval`
  (tables, `eventRanges`, `originOnly`, `noAccount`, `contents`, `files`).
- `src/backend/modules/sync/station.ts` : `RetiredStationEventRange.context` étendu (`'scope'`), `projectId?`
  optionnel (absent avant `sync.0011`, lecture `SELECT *` tolérante) ; `pruneUndesignatedContents`,
  `designatedContents`, `rmWithRetry` exportés pour la réduction (le retrait propre au poste est inchangé).
- `src/backend/sync-server/authority.ts` : `snapshot(account, { reduced })` — défaut : archive complète,
  comportement antérieur inchangé ; `reduced` : sauvegarde restaurée dans un dossier temporaire de préparation,
  `removeStationData('initial-state')` (données du poste du point retirées, comme au premier démarrage),
  `reduceToScope` avec `readableProjects` déduit de `access.accountReadsProject` pour chaque projet du point,
  archive refaite par `createArchive` (mêmes contrôles que `backup.create`) ; le point garde toutes ses lignes ;
  « origine seule » relevée au journal du point (`console.error`), jamais remise.
- `src/backend/sync-server/server.ts` : `GET /v1/snapshot?reduced=1` (`1`, `true`, `oui` acceptés) ; sans le
  paramètre : état complet comme avant.

**Essai** — `tests/integration/sync-etat-reduit.test.ts` (2 essais) : deux projets, Lou lectrice d'Alpha
seulement — `?reduced=1` : copie restaurée sans Beta ni ses objets ni ses événements, lien `depends_on`
Alpha → Beta retiré (T1), plages `'scope'` projet Beta relevées, `access_local_choices` vide, droits d'équipe
entiers, `foreign_key_check` vide ; sans paramètre : état complet (comportement d'avant L1, limite connue) ; état
réduit de l'administratrice : les deux projets et le lien. Essai direct `reduceToScope` (module témoin) : portée
`account` (autre compte et valeur « aucun compte » retirés), « origine seule » (jonction absente) relevée, fichier
géré et contenu du magasin reprunés.

**Vérifié** (worktree, Node du projet) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` exit 0 ;
`node node_modules/vitest/vitest.mjs run tests/integration/sync` : **20 fichiers, 259 essais réussis, 24 ignorés,
0 échec** (1 fichier ignoré, `sync-compat-080`) ; tests unitaires `sync*` + `transition-scope` +
`access-recording-shares` + `migrations-frozen` + `controle-chevauchements-portee` + `migration-traits` :
**7+5 fichiers, 125 essais réussis, 0 échec** (forme de `retiredStationEventRanges` gardée compatible : `projectId`
optionnel) ; `node scripts/controle/check-overlaps.mjs --statique` : « aucun chevauchement trouvé » (rappels
registre préexistants, aucun sur les fichiers touchés). `npm run verify` complet non exécuté (à faire sur
l'assemblage). Une correction de forme : deux octets NUL littéraux (séparateur de clé de cache) remplacés par
l'échappement `\u0000` dans `scopes.ts` (le fichier passait pour binaire dans `git diff`).

**Limites et reste de L1** — état **complet** encore servi à tout compte sans `?reduced=1` (comportement
d'avant, à resserrer quand `sync.join` le demandera : tirage par compte `pull`, portée par opération) ; tables
répliquées **sans portée déclarée** (modules hors access/sync/meetings, complétées en L2) servies entières ;
réalignement réduit et relevé `'scope'` lu par le contrôle d'intégrité (libellé « lignes propres au poste » à
préciser côté coordination pour le nouveau contexte) : suites de L1 ; L2–L7 inchangés. Reprise : cette branche,
rapport `.git/devin-parallel/k-afef7f9ea98c/rapport-l1.txt` § état.

### 2026-10-08T09:05Z - K-L1c (reprise locale Devin) : jonction réduite — `sync.join` demande l'état réduit et enregistre la portée servie

Suite du lot L1 de la mission 4 (R-48, ADR-K11 §B.1), bloc « jonction réduite » : `sync.join` demande désormais
l'état initial **réduit** au point (`GET /v1/snapshot?reduced=1`), distingue un état réduit d'un état complet par
l'en-tête `x-pos-reduced` (jamais un corps strict — leçon MC36-KS-1 ; le corps est de toute façon l'archive
binaire) et enregistre la portée servie dans `sync_state`. Le bloc « état réduit servi » du lot précédent
(`reduceToScope`, `?reduced=1` côté point) n'est pas repris. Ce n'est ni un cas d'usage complet ni la fin de L1 :
tirage par compte (`pull` filtré), portée par opération et réalignement réduit restent à faire.

**Changement** — fichiers de K uniquement :

- `src/core/sync/protocol.ts` : `POS_REDUCED_HEADER` (`'x-pos-reduced'`) — en-tête de la réponse de
  `GET /v1/snapshot` demandée avec `?reduced=1` ; absent chez un point ancien (il ignore le paramètre et sert
  l'état complet), ce qu'un poste nouveau lit « état complet ». La portée servie n'est pas transportée : elle se
  déduit de la copie reçue (la table `projects` d'une copie réduite contient exactement les projets lus par le
  compte) ; le compte est celui confirmé par l'inscription.
- `src/backend/sync-server/authority.ts` : `snapshot` rend `reduced: true` quand l'état a effectivement été réduit
  (signature : `{ bytes, seq, reduced? }`) — posé en en-tête par le serveur, jamais dans le corps.
- `src/backend/sync-server/server.ts` : `x-pos-reduced: '1'` sur la réponse réduite seulement (inchangé sinon).
- `src/backend/modules/sync/index.ts` (`sync.join`) : demande `?reduced=1` ; **reprise sans le paramètre** quand
  l'état réduit n'est pas servi (réponse non 200 hors 401/403 — réduction refusée par le point, paramètre en
  échec ; « un échec ne sert rien (le demandeur peut reprendre l'état complet) », `PointAuthority.snapshot`) ;
  `x-pos-reduced` lu sur la réponse servie ; `s.noteServedScope(reduced)` après l'inscription confirmée.
- `src/backend/modules/sync/service.ts` : `noteServedScope(reduced)` écrit `sync_state.served_scope` =
  `{ accountId, projects, reduced }` (compte du jeton confirmé, projets gardés dans la copie reçue, vrai/faux) ;
  `served_scope` effacée partout où `token_account` l'est (rejonction d'une copie inscrite, désinscription
  `forget`). `sync_state` est la table clé-valeur propre au poste : **aucune migration** (empreintes figées
  inchangées, vérifié par `migrations-frozen`).

**Essai** — `tests/integration/sync-join-reduit.test.ts` (nouveau, 4 essais) : `?reduced=1` vérifié sur la requête
réelle et l'en-tête sur les réponses directes ; jonction de Lou (lectrice d'Alpha) : copie réduite à Alpha (objets,
événements, lien, lignes témoins à toutes les portées, fichier géré et contenu du magasin absents ; plages `scope`
reçues ; clés étrangères cohérentes), inscrite sous le compte du jeton, `served_scope = {Lou, [Alpha], true}` ;
administratrice : rien retiré, portée complète enregistrée ; point « ancien » (relais qui retire le paramètre) :
état complet, jonction réussie, `reduced` faux ; point qui refuse la réduction (500 sur `?reduced=1`) : reprise
sans le paramètre, jonction réussie, `reduced` faux. Dérive connue dite : `pull` non filtré — une opération reçue
sur un projet hors portée échoue au rejeu (`receivedFailed`) sans bloquer celles de la portée.
`tests/integration/sync-historique-poste.test.ts` : la jonction de l'essai passe par le relais « point ancien » —
l'état complet est servi et le retrait propre au poste reste fait à la jonction (contexte `join` couvert ; un état
réduit le fait au point, contexte `initial-state` déjà relevé). `sync-etat-reduit.test.ts` : commentaire d'en-tête
mis à jour (`sync.join` demande désormais l'état réduit).

**Vérifié** (worktree, Node du projet) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` exit 0 ;
`npm.cmd run lint:overlaps` (« aucun chevauchement trouvé », rappels registre préexistants) ; essais ciblés :
`sync-join-reduit` (4), `sync-etat-reduit` (2), `sync-historique-poste` (8), `sync-station-verrou` (8) — **22/22** ;
surface sync élargie : 18 fichiers d'intégration `sync*` + 8 fichiers unitaires (`sync*`, `controle-*`) —
**309 réussis, 24 ignorés** (skips préexistants, dont `sync-epinglage` : OpenSSL requis), 1 échec **flaky**
(`sync-relance-lk3` L20, dépassement 60 s sous charge parallèle : **34/34 au relancement isolé**) ;
`migrations-frozen` : 63/63 (pas de migration ajoutée). `npm run verify` complet non exécuté (réservé à
l'assemblage).

**Limites et reste de L1** — `pull` non filtré par compte (opérations hors portée reçues et refusées au rejeu,
couvert par l'essai) ; portée par opération non relevée/remise au point ; réalignement réduit (L2) non commencé ;
un `pull` post-jonction peut recevoir des opérations hors de la portée servie tant que le tirage par compte n'est
pas fait. `served_scope` n'est pas encore lu par la synchronisation : il sert de base au tirage filtré et au
réalignement réduit (suites de L1 et L2).

### 2026-10-08T11:10Z - K-L1d (reprise locale Devin) : tirage filtré par compte (pull) et portée des objets disparus

Suite du lot L1 de la mission 4 (R-48, ADR-K11 §B.1 ; protocole 2 §A : numéros sautés admis). `GET /v1/ops` ne sert
au poste que les opérations dans la portée du compte du jeton — la fin de la dérive relevée à la jonction réduite
(une opération sur un projet non lu était reçue puis refusée au rejeu, `receivedFailed`). Même calcul que l'état
réduit : portées déclarées des tables (`scopedTables` partagé), verdicts de `rowVerdict`, projets lus par
`accountReadsProject` au moment de la demande.

**Changement** — fichiers de K uniquement :

- `src/backend/sync-server/authority.ts` : `pull(account, after)` — l'interface `SyncAuthority` et le point reçoivent
  le compte du jeton. Chaque opération appliquée est filtrée par `opWithinScope` : les identifiants des objets
  touchés (colonne `entities` du journal), créés (`createdIds`), lus comme base (`baseRevs`) et les valeurs textuelles
  de premier niveau des paramètres sont sondés dans les tables à portée déclarée (clé `id` ou clé primaire simple) ;
  toute ligne non « remise » (projet non lu, « origine seule », autre compte, « sans compte ») retient l'opération
  entière. Balayage par curseur sur tout le journal (une suite hors portée n'empêche pas de rendre la suite), bornes
  inchangées (500 opérations servies, `pullTargetBytes`) ; `last` rend toujours le dernier numéro appliqué du point.
- `journalInReplay` écrit `sync_entity_scope` (nouvelle table, migration `sync.0012_entity_scope`, déclarée propre au
  point dans `stationTables`) : portée **résolue** de chaque objet touché, relevée dans la transaction du rejeu.
  Une ligne supprimée franchement avant le tirage (`links.delete`, suppression d'un point d'ordre du jour,
  désattribution…) ne répond plus aux sondes : sa dernière portée connue fait encore foi — la création d'un lien
  Alpha↔Beta puis sa suppression sont retenues toutes les deux pour un compte qui ne lit pas Beta, et servies à
  celui qui lit tout ; un lien Alpha↔Alpha créé puis retiré est servi entièrement. Un objet d'espace n'y laisse
  rien (sa portée est « servi à tous ») ; un objet antérieur au journal, non résolu partout, reste servi (limite
  dite ci-dessous).
- `src/backend/modules/sync/scopes.ts` : `scopedTables` exporté ; `reduced.ts` l'importe (un seul calcul de la
  liste des tables à portée, partagé entre l'état réduit et le tirage).
- `src/backend/sync-server/server.ts` : le compte authentifié du jeton est passé à `pull` (en-tête
  `x-pos-account` inchangé).
- `src/backend/modules/sync/service.ts` : réception — une réponse sans opération mais dont `last` dépasse le
  numéro local est adoptée (`last_seq` rejoint le dernier numéro du point : les numéros hors portée sont sautés,
  jamais redemandés) ; une réponse avec opérations boucle comme avant. Inscription — `served_scope` enregistrée
  sous un compte différent du compte confirmé est effacée (réinscription sous un autre compte : la portée décrivait
  la copie de l'ancien compte ; une réinscription sous le même compte la conserve).
- `src/backend/modules/sync/index.ts` : migration `sync.0012_entity_scope` ; `sync_entity_scope` ajoutée aux
  `stationTables` (jamais copiée dans un état initial ni une jonction, comme `sync_authority_log`).

**Essais** — `tests/integration/sync-pull-filtre.test.ts` (nouveau, 4 essais) : opérations d'un projet non lu
retenues au point et servies au compte qui lit tout ; lien inter-projets exigeant les deux extrémités ; portées
`account` et « origine seule » au tirage (lignes adressées dans le journal, module témoin — aucune méthode d'essai
n'écrit ces tables) ; `last_seq` rejoint le dernier numéro du point quand tout ce qui suit est hors portée ;
création puis suppression franche d'un lien avant le tirage (portée gardée par `sync_entity_scope`) ;
`served_scope` périmée à la réinscription sous un autre compte, gardée sous le même.
`sync-join-reduit.test.ts` : le bloc « dérive connue » vérifie désormais le tirage filtré (opération hors portée
jamais reçue, aucun `receivedFailed`). `sync-relance-lk3.test.ts`, `sync-k14-contrat.test.ts` : doubles de `pull`
passés à la signature `(account, after)` ; le double « point défectueux » de LK4-6 sert toujours son opération
fabriquée (il n'appelle pas le filtre). `sync-etat-reduit.test.ts` : en-tête mis à jour.

**Vérifié** (worktree, Node du projet) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` exit 0 ;
`npm.cmd run lint:overlaps` (« aucun chevauchement trouvé », rappels registre préexistants) ; les 22 fichiers
`tests/integration/sync-*.test.ts` : **264 essais réussis, 24 ignorés** (skips préexistants : gardes Windows, root ou OpenSSL ; sync-epinglage ignoré entier), 0 échec ; unitaires `capture-declarations`, `migrations-frozen`,
`sync-portees`, `controle-chevauchements-portee`, `migration-traits` : 80/80 (la nouvelle migration est une
**nouvelle** migration, règle 11 respectée — empreintes figées inchangées). `npm run verify` complet non exécuté
(réservé à l'assemblage).

**Limites et reste de L1** — la portée d'une opération est relevée par les objets qu'elle désigne : une opération
qui n'en désigne aucun (écriture d'espace pure : compte, rôle, réglage) est servie à tous — voulu (portée espace).
Un objet disparu **avant** que le journal n'en ait appris la portée (antérieur à `sync.0012`, ou touché par une
écriture sans transaction rejouée) redevient « rien ne répond » : servi — cas résiduel d'un objet de portée espace,
indistinguable ; la valeur du paramètre reste un identifiant. Une opération touchant des objets de portées
différentes est retenue entière pour le compte qui n'en lit pas tous (ex. une assignation sur un projet non lu
écrit aussi une ligne d'espace : elle est retenue ; la copie converge à la prochaine jonction) — compromis du
filtrage à l'opération, les paramètres peuvent porter les données du refusé. Le réalignement réduit (L2) reste à
faire ; `served_scope` sert désormais de témoin de la portée de la copie reçue, toujours pas relu par le tirage
(la portée est calculée au point, à la demande). `recordings-shares.test.ts` (chantier M) non modifié.

### 2026-10-08T12:48Z - K-L2a + K-L2b (reprise locale Devin) : protocole 2 exigé ; changement de portée détecté et consigné (jamais réaligné)

Lots L2-a et L2-b de la mission 4 (R-48, ADR-K11 §A, §B.1 ; arbitrage 2). La négociation se fait **par le protocole
annoncé** à la santé, jamais par la forme lue (règle symétrique de KS-1) : le point annonce `project-os-sync/2` à
`/v1/health` et `/v1/identity` ; le poste exige cette annonce et annonce `x-pos-protocol: project-os-sync/2` sur
chaque demande. Une demande sans l'en-tête reçoit toujours la forme 1 (compatibilité 0.8.0 conservée, couverte par
`sync-compat-080`).

**Changement** — fichiers de K uniquement :

- `src/core/sync/protocol.ts` : types `PulledOpV2` et `ScopeChanged` exportés (les schémas v2 étaient posés à
  L0) ; la documentation du protocole dit l'annonce `/2` exigée pour `sync.test`, `sync.register`,
  `sync.join` et `syncNow`.
- `src/core/sync/index.ts` : `SYNC_PROTOCOL` reste l'identifiant du protocole 1 — il sert à reconnaître un point
  ancien et à garder la forme 1 des réponses aux demandes non annoncées.
- `src/backend/sync-server/server.ts` : santé et identité annoncent `/2` ; le tirage reçoit `{ v2, node }` —
  `v2` quand le poste annonce `/2`, `node` lu dans `x-pos-node` ; l'état initial accepte `x-pos-node` pour
  le réalignement à venir (L2-c).
- `src/backend/sync-server/authority.ts` : `pull(account, after, { v2, node })`. Portée servie au nœud gardée
  dans `sync_state.served_scope:<nœud>` — écrite à l'inscription depuis la portée du dernier état initial servi au
  compte (`snap_scope:<compte>`, consommée à l'inscription : jamais réattribuée à un nœud sans nouvel état), ou la
  portée complète pour l'espace d'origine ; effacée au détachement (`leave`). Au tirage v2 avec nœud attribué :
  intersection « portée servie à ce nœud » ∩ « portée courante du compte » — un projet retiré n'est plus remis, un
  projet qui entre dans la copie par l'opération servie elle-même (`createdIds` : sa création) étend la portée
  servie, réécrite au point ; servie ≠ courante → `scopeChanged` rendu (idempotent, recalculé à chaque tirage).
  `opScopes` relève la portée servie de chaque opération (`rowScopesOf`, même résolution que `rowVerdict` ;
  portée gardée au journal `sync_entity_scope` pour une ligne disparue) ; « origine seule » / « sans compte »
  restent jamais remises.
- `src/backend/modules/sync/scopes.ts` : `rowScopesOf` — portées d'une ligne pour le fil, sans décider pour un
  compte ; `entityScopeOfRow` du point lui est déléguée (une seule résolution des chemins).
- `src/backend/modules/sync/service.ts` : `assertPointV2` — santé lue avant l'inscription et avant chaque
  `syncNow` ; `sync.test` refuse « /1 » (protocole annoncé rendu dans le résultat) ; `syncNow` refuse « /1 » —
  l'espace reste ouvert et utilisable (arbitrage 2). Au tirage : `pullResponseV2Schema` ; garde-fou
  `admitPulledOp` (chaque `scopes[]` dans la copie — `workspace` toujours, `account` = titulaire, `project`
  présent ou entrant par `createdIds`) — une opération hors copie est retenue et arrête le tirage (ordre gardé).
  `noteScopeChange` : signal du point faisant foi ; sans signal (nœud non suivi), comparaison locale entre la
  portée de la copie (projets présents + `served_scope` persistée) et la portée lue par le compte **choisi =
  titulaire** via le dispatcher (`access.myPermissions` + `projects.list`/`projects.get` — même décision que
  `ContentFlows` ; `null` = pas décidable ici, jamais de dérive inventée). Différence → `scope_changed`
  consigné (idempotent), `needs_realign` posé, `sync.scope_changed` à l'historique ; égalité retrouvée →
  `sync.scope_restored` et indicateur retiré. `needsRealign` rendu dans `sync.status` et `SyncRunResult`.
- `src/backend/modules/sync/index.ts` : `sync.join` lit `/v1/health` (gratuit, épinglé pareil) avant de
  demander `/v1/snapshot?reduced=1` — un point « /1 » est refusé avant tout transfert, `PosError` rendu tel quel.
- `src/core/contracts/api/sync.ts` : `SyncStatus.needsRealign?`, `SyncRunResult.needsRealign?`.

**Essais** — `tests/integration/sync-protocole-negocie.test.ts` (nouveau, 5 essais) : point « /1 » refusé à
`sync.test` (protocole rendu), à `sync.join` (rien créé ; la santé seule a été demandée — jamais l'archive) et à
`syncNow` sur un espace configuré qui **s'ouvre et se rouvre** normalement (arbitrage 2 : même adresse, jeton
encore valable). Perte au point (attribution retirée) : `scopeChanged` rendu → `needs_realign`, `scope_changed`
consigné `source: 'point'`, historique écrit, copie jamais retirée. Gain (attribution nouvelle + opération sur le
projet gagné poussée au point) : même signal ; l'opération reste retenue au point (intersection), la copie ne gagne
rien. Sans signal du point (`served_scope:<nœud>` effacée), la comparaison locale détecte la perte visible dans la
copie (`source: 'poste'`). Existants : littéraux `/1` → `/2` là où l'essai vérifie le point courant
(`sync.test`, `hosting`, `point-package`, `sync-replication`, `hosting.spec`) ; `sync-review-m2r2` garde
un point factice « /1 » (son objet est l'adresse, pas le protocole). Doubles de `pull` : `sync-k14-contrat` relaie
`opts` ; `sync-relance-lk3` (point défectueux) sert la forme v2. `sync-contenus-point` KD-6 : jeton révoqué
refusé **à la santé** — aucune requête de contenu (la garantie « aucun PUT après refus » tient, plus tôt) ; le
masquage des copies au refus du jeton est fait aussi depuis la porte de la santé (MC38-K37-5 vérifié).

**Vérifié** (worktree, Node du projet) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` exit 0 ;
les 23 fichiers `tests/integration/sync-*.test.ts` : **269 essais réussis, 24 ignorés** (skips préexistants), 0
échec — journal `vitest-sync-l2.log`. Aucune migration nouvelle (`sync_state` sert seul : `scope_changed`,
`needs_realign` poste ; `served_scope:<nœud>`, `snap_scope:<compte>` point) — empreintes figées inchangées.
`npm run verify` complet non exécuté (réservé à l'assemblage).

**Limites** — le réalignement est L2-c : `needs_realign` est le point d'extension persisté (avec le signal
consigné), rien n'est retiré ni refait. La comparaison locale ne voit que les projets présents dans la copie : le
gain d'un projet jamais servi n'est détecté que par le signal du point (qui fait foi quand le nœud est suivi). Un
poste inscrit avant L2 (sans `served_scope` au point) tire à la portée courante sans signal — comportement L1 —
jusqu'au premier réalignement. `scopeChanged` porte les identifiants de projets (pas de contenu) — même exposition
que la liste des comptes dans l'état initial.

### 2026-10-08T14:35Z - K-L2c (reprise locale Devin) : copie préparée côté point, report des données propres au poste, échange

Lot L2-c de la mission 4 (R-48, ADR-K11 v5 §B.1, extension du contrat C-6) : quand la dérive de portée est ouverte
(signal du point `scopeChanged` ou comparaison locale de L2-b), `syncNow` exécute le réalignement au même cycle,
après envoi et tirage — jamais en cours de route. `GET /v1/snapshot?reduced=1` (nœud annoncé par `x-pos-node` : le
point lie la portée servie à ce nœud) ; l'en-tête `x-pos-reduced: 1` est **exigé** — un état complet ou une archive
illisible refuse l'échange, la copie précédente est conservée et `needs_realign` reste posé. `sync.0013_realign_ranges`
admet le contexte `realign` (reconstruction idempotente, employée aussi dans la copie préparée — une archive du
point peut être antérieure à `sync.0011`/`sync.0013`).

**Changement** — fichiers de K uniquement :

- `src/backend/modules/sync/realign.ts` (nouveau) : `reportStationData` reporte dans la copie préparée (état réduit
  restauré, jamais ouverte) en une seule transaction — `sync_state` (`last_seq := n`, `served_scope` réécrite,
  `scope_changed` clos à `resolvedAt`, `needs_realign` retiré là seulement), `sync_point`, journal complet avec
  **nouveaux `local_seq`** (ordre préservé) ; `pending` dont **tous** les objets désignés sont d'une portée servie
  puis perdue → `local`/`out-of-scope` (« hors de votre portée (accès retiré) », jamais envoyé) ; réceptions,
  entités empruntées, contenus/file verbatim ; conflits et divergences des portées perdues retirés (comptés dans
  la trace) ; tables propres au poste de tous les modules filtrées par `project_id` encore en portée, dépendantes
  orphelines par clé étrangère retirées des tables propres seulement (une rupture ailleurs refuse) ; **tout**
  l'historique propre au poste ajouté en fin d'`events` (nouveaux numéros, ordre gardé, plage `realign` relevée) ;
  fichiers propres au poste copiés par entrée de premier niveau (projet résolu perdu → écarté, non résolu → gardé) ;
  contenus du magasin portés quand désignés par une ligne `managedFiles` locale ; `PRAGMA foreign_key_check` et
  audit « rien hors portée » (`rowVerdict` sur chaque ligne à portée déclarée — seule exception : la plage
  `realign` reportée) ; trace `sync.realigned`. `realignWorkspace` orchestre : fermeture, restauration dans le
  dossier voisin, échange par renommages sur le même volume (mise de côté → prise de place → suppression de
  l'ancienne ; repli si le second renommage échoue), réouverture (`copy_id`/nœud conservés), réapplication.
- `src/backend/modules/sync/service.ts` : `fetchReducedSnapshot` (réduit exigé) ; `reapplyAfterRealign` rejoue les
  opérations encore `pending` dans l'ordre du journal (déjà présentes par `createdIds` : rien à refaire ; échec →
  `reason = 'at-return'`, gardées à envoyer — l'effet s'applique à leur retour du point : exception `at-return` au
  saut du tirage, marque effacée au rejeu) ; `realigner` branché à la construction ; `SyncRunResult.realigned` ;
  `x-pos-node` annoncé aussi à `/v1/snapshot` ; gardes `isClosed` au journal (session remplacée pendant l'opération).
- `src/backend/modules/sync/station.ts` : `renameWithRetry` exportée ; `context: 'realign'` admis ;
  `upgradeStationRangesForRealign` partagée migration/copie préparée.
- `src/backend/modules/sync/index.ts` : migration `sync.0013` ; câblage du réaligneur.
- `src/core/sync/journal.ts` : raisons `out-of-scope` et `at-return` libellées.
- `src/core/contracts/api/sync.ts` : `SyncRunResult.realigned?`.

**Essais** — `tests/integration/sync-realign.test.ts` (nouveau, 5 essais) : perte de projet (report complet :
journal et nouveaux `local_seq`, `out-of-scope`, station tables/fichiers/historique, plage `realign`,
`sync.realigned`, `copy_id`/nœud gardés, `needs_realign` retiré, clés étrangères contrôlées) ; gain de projet ;
`at-return` rejouée à son retour malgré le journal ; refus sans `x-pos-reduced` et archive illisible — copie
conservée, espace rouvert, signal gardé. `tests/unit/realign-report.test.ts` (nouveau, 4 essais) : report dans la
copie préparée seule (tous les gestes ci-dessus vérifiables sans échange). Existants repris pour le comportement
L2-c : `sync-protocole-negocie` (L2-b : le signal est clos par le réalignement du même cycle — `resolvedAt`,
`sync.realigned`, projet retiré ou gagné) ; `sync-conflicts` ×4 et `sync-replication` (droit retiré = portée vide :
le conflit « droit retiré » part avec le projet perdu, les refus restent au journal — arbitrage introuvable).
Empreinte `sync.0013` figée dans `migrations-frozen`.

**Vérifié** (worktree) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` exit 0 ;
`npm.cmd run lint:overlaps` exit 0 (aucun chevauchement) ; les 25 fichiers `tests/integration/sync-*.test.ts` et les
unitaires sync (`sync`, `sync-point`, `sync-portees`, `sync-passage`, `sync-empreinte`, `sync-conflicts`,
`realign-report`, `migrations-frozen`) : **0 échec** — dont `sync-realign` 5, `realign-report` 4, `sync-conflicts`
68, `sync-replication` 9, `sync-protocole-negocie` 5, `migrations-frozen` 66+1 ignoré. `npm run verify` complet non
exécuté (réservé à l'assemblage).

**Limites** — le filtrage fin des copies partielles (table `sync_content_copies`) est L2-f ; l'échange suppose le
même volume pour les dossiers voisins ; un poste qui perd son dernier droit ne peut plus interroger `sync.status`
(comportement existant de la permission, vérifié). Restent L2-d (copies partielles en lecture seule), L2-e, L2-f et
L2-g.

### 2026-10-08T18:30Z - K-L2d+e+f (reprise locale Devin) : jamais de renvoi hors portée, intégrité verte, copies de contenus filtrées

Lots L2-d, L2-e et L2-f de la mission 4 (R-48, ADR-K11 §B.1, réponse `REP-20261008-1900-K-L2def.md`), sur la base
L2-c intégrée (MC102) : le réalignement de la copie ne laisse plus partir une écriture hors de la portée du compte,
l'audit de l'historique reste vert, et les copies reçues de contenus partagés suivent le sort de leur partage.

**Changement** — fichiers de K uniquement :

- `src/backend/modules/sync/service.ts` : garde-fou d'envoi (L2-d, arbitrage 1) — `absentProjects` lit les projets
  retirés dans les traces `sync.realigned` (borne : la copie courante, un projet regagné n'y est plus) ;
  `opBearsOnlyOnAbsent` juge une écriture sur les objets qu'elle désigne (créés, révisés, paramètres textuels, un
  niveau pour `scope.projectId` ; mêmes sources que la preuve du réalignement, `scopedLookup` partagé de
  `scopes.ts`) — tous « perdus » sans objet gardé prouvable → `local`/`out-of-scope` au journal, jamais envoyée.
  Appliquée aux deux chemins : renvoi explicite (`syncNow resend`, seuls `old-node`/`not-registered` réarmables ;
  une `out-of-scope` n'est jamais remise « à envoyer ») et envoi ordinaire des `pending` du titulaire. Une op déjà
  revenue du point (`sync_received`) est exemptée : livrée, sa retransmission est l'idempotence P31-10, jamais une
  écriture nouvelle hors portée. `resendWith` ne cible que les `refused` ; sa nouvelle opération passe le même
  garde à l'envoi. Documents de copie du protocole 2 (L2-f) : `applyCopyDocuments` applique `pull.copies` au
  tirage — `copyDocument` gardé ou remplacé entier par (genre, identifiant), `withdraw` retiré — comptés dans le
  message. Journal : `SyncJournal.realigned` (dernier `sync.realigned` : retirés/ajoutés/hors-portée).
- `src/backend/modules/sync/realign.ts` : locales encore renvoyables (`old-node`, `not-registered`) dont tous les
  objets sont d'une portée perdue marquées `local`/`out-of-scope` au report (jamais renvoyables ensuite) ;
  `params` sondés à un niveau d'objet (`scope.projectId`). Filtrage L2-f : `sync_content_copies` reportée seulement
  si la ligne de partage existe dans l'état réduit servi (`contentCopiesDropped` relevé) ; lignes `received` des
  `contentTable` déclarées reportées seulement si leur partage est servi — états (`masked`, `held`), notices et
  contenus des copies gardées préservés ; l'orpheline (partage jamais servi) est retirée de même.
- `src/backend/modules/sync/contents.ts` : copie reçue dont la ligne de partage est absente (`line === null`) :
  supprimée avec son suivi `sync_content_copies` au cycle (avant : gardée silencieusement), comptée « retirée(s) ».
- `src/backend/modules/sync/scopes.ts` : `scopedLookup` exporté (tables à portée déclarée → clé `id`/primaire),
  partagé entre `realign.ts` et le garde-fou d'envoi.
- `src/backend/modules/sync/index.ts` : migration `sync.0014_copy_documents` — `sync_copy_documents` (genre ∈
  meeting/item/project, identifiant, `seq` du point, document, reçue le) ; table propre au poste, lecture seule.
- `src/core/contracts/api/sync.ts` : `SyncJournal.realigned?` (facultatif).
- `src/renderer/features/sync/SyncPage.tsx` : ligne « Copie réalignée … » sous le comptage du journal (retirés,
  ajoutés, écritures hors de portée gardées) ; `reasonLabel` présente déjà `out-of-scope` (« hors de votre portée
  (accès retiré) ») et `at-return`, et « Renvoyer » n'est offert qu'aux locales renvoyables (`resendable`).

**Essais** — `tests/integration/sync-realign.test.ts` (2 essais ajoutés, 7 au total) : renvoi explicite d'une
`out-of-scope` refusé ; locale « old-node » sur projet retiré marquée hors de portée au renvoi ; `pending` sur
projet retiré jamais envoyée (marquée au cycle, message « hors de votre portée ») ; renvoyable du projet gardé
partie et appliquée au point ; `backup.auditIntegrity` vert après réalignement avec plage `realign` présente ;
copies reçues filtrées (gardée avec `masked`+notice, perdue et orpheline retirées, `sync_content_copies` de même) ;
documents de copie injectés au tirage : posés, remplacés, `withdraw` retiré, rejoués idempotents. `realign-report`
(unitaire) : `contentCopiesDropped`, `received` filtrées, orpheline, états préservés, locales `old-node` marquées.
`migrations-frozen` : empreinte `sync.0014`. `extensions-station` : liste des sites de retrait générique complétée
de `realign.ts` (geste encadré existant de L2-c, omis à l'intégration MC102).

**Vérifié** (worktree) : `npm.cmd run typecheck` exit 0 ; `lint:boundaries` conforme ; `lint:overlaps` aucun
chevauchement ; suite vitest complète : 2965 passés, 74 ignorés, 4 échecs tous expliqués — 3 environnementaux
(`openssl`/`unzip` absents du PATH ; vérifiés verts avec `D:\Git\usr\bin` : access-review-m2 U4/U7,
extensions-x3-securite M2-N-9) et 1 liste statique d'extensions-station préexistante à ce lot (corrigée ci-dessus ;
les 39 essais des trois fichiers passent). Dont : sync-realign 7, sync-replication 4, sync-contents ×72 cumulés,
realign-report 4, migrations-frozen 69+1 ignoré, unit-web sync ×10.

**Limites** — le point ne sert pas encore `copies` (`copies: []` côté `authority.ts`) : la réception est prête et
essayée par relais, l'émission reste côté point (pas de L2-g ici). Le garde-fou d'envoi borne par les traces
`sync.realigned` locales — un projet perdu avant la première copie réalignée n'est pas connu de ce garde (le point
décide, refus présenté). `audit.ts` (coordination) n'est pas modifié : le message exact des plages de retrait est
« Lignes propres au poste d’origine retirées de cette copie (R-35, Q3) : `${retired}` numéro(s) (`${spans}`),
gardés sans contenu ; ce n’est pas une lacune. » — une plage `realign` ne couvre que des numéros présents (les
lignes reportées sont renumérotées), elle n'explique donc jamais une absence ; si la coordination veut un libellé
dédié au contexte `realign`, c'est son fichier. Restent L2-g et la prise en compte des documents de copie par les
écrans.

### 2026-10-08T19:00Z — K-L4.4 + K-L4.5 (reprise locale Devin) : réplication des réunions déclarée, copies de réunion servies au tirage v2, lectures des copies reçues

Lots L4.4 et L4.5 de la mission 4 (R-48 ; arbitrage `REP-20261008-1945-K-L4-45.md`), sur la base MC103
(L4.1–4.3 : invitations par participants liés aux comptes, port `meetingGuests`, document invité déterministe)
et l'arbitrage `REP-20261008-1800-K-L4.md`. Le module des réunions déclare sa réplication, le point sert les
documents invités aux nœuds des comptes invités qui ne lisent pas le projet, et le poste lit les copies reçues
en lecture seule.

**Changement** — fichiers de K uniquement :

- `src/backend/modules/meetings/index.ts` : `replication` déclarée — sept tables `meeting_*` répliquées ;
  `meeting_attachments` en `managedFiles` (`relative_path`, `sha256`, `size`, colonnes en place depuis
  `meetings.0001`) pour la règle de retrait des contenus au point quand le canal des fichiers gérés la servira.
- `src/backend/modules/meetings/service.ts` : les cinq `newId()` des écritures captées passent à
  `session.newEntityId()` (identifiants imposés au rejeu par `createdIds`, rejeu idempotent) — agendas,
  participants, pièce jointe, version publiée. `meetings.addAttachment` garde `sourcePath` (paramètre chemin,
  motif « chemin local », jamais captée). L4.5 : `guestCopies()` relit `sync_copy_documents` (genre `meeting`),
  valide chaque document par `guestMeetingDocumentSchema` et sa clé — ligne illisible : `INTERNAL`, jamais une
  absence silencieuse ; `listInvited` rend les résumés (bornes `from`/`to` sur la date, sans date hors bornes,
  ordre date puis identifiant, `limit`) ; `getGuestCopy` rend le document ou `NOT_FOUND`.
- `src/backend/sync-server/authority.ts` : `meetingCopies(account, node, seq)` au `finish()` du tirage v2 —
  pour chaque réunion dont le compte du jeton est invité actif (`meetingGuests.guestsOf`, repli : requête
  équivalente) **sans lire le projet** (`accountReadsProject`, mêmes règles que l'API), le document invité est
  construit au point (`guestDocument`, heure du point) et remis **seulement si changé** (empreinte du document
  hors `computedAt`, mémoire durable `sync_state.meeting_copies:<nœud>` liée au compte — comme `served_scope`).
  Retraits : copie servie dont le compte n'est plus invité actif ou lit désormais le projet → `withdraw`
  (jamais pour une remise inconnue). Borne 1000 documents par réponse : non émis = non notés servis (réémis au
  tirage suivant). `leave` : la mémoire de remise du nœud est effacée avec `served_scope:<nœud>`.
- `src/backend/modules/sync/service.ts` : commentaires du point d'application des copies (réception L2-f déjà
  en place — `applyCopyDocuments` posait, remplaçait, retirait ; l'émission vient du point).
- `src/core/access/catalog.ts` : `meetings.listInvited` et `meetings.getGuestCopy` inscrites en `always` —
  copies propres au poste remplies pour le titulaire du jeton, lecture seule par construction (le filtrage du
  point fait foi même sans droit du compte choisi dans l'espace).

**Essais** — `tests/integration/meetings-copies.test.ts` (nouveau, 2 essais) : chaîne réelle poste → point →
poste — ops `meetings.*` captées (17+ méthodes), rejouées sur un second espace à horloge fixe : mêmes
identifiants imposés, sept tables et historiques identiques ; point : lignes rejouées identiques (hors heures
d'écriture, liées à l'horloge hybride des opérations), copie remise à l'invitée non lectrice seulement, mémoire
de remise écrite, jamais deux remises inchangées, remplacement entier au changement du document, retrait au
déliage du compte puis au retrait du participant, ré-invitation qui remet, transition invitée → lectrice qui
retire la copie (la réunion devient objet du projet distribué, réalignement) ; lecteur du projet : jamais de
copie. Poste : `listInvited` (bornes, ordre, limite), `getGuestCopy` (`NOT_FOUND`), `meetings.get`/`updateNotes`
restent `FORBIDDEN`. `sync-portees-declarees.test.ts` : sept tables + `managedFiles` déclarés, `schedule`
captée, `addAttachment` « chemin local ». `sync-replication.test.ts` : témoin « module non déclaré » déplacé
sur `portfolio.setCapacity`. `meetings-guests.test.ts` : liste vide et `NOT_FOUND` sans copie remise.

**Vérifié** (worktree) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` conforme ;
`node node_modules/vitest/vitest.mjs run` : `meetings-copies` 2/2, `meetings-guests` 7/7,
`sync-portees-declarees` 1/1, `sync-replication` 4/4 ; régressions : `sync-pull-filtre` 4, `sync-etat-reduit` 2,
`sync-join-reduit` 4, `sync-realign` 7, `sync-move-leave` 19, `sync-protocole-negocie` 5,
`capture-precablage` 32, `meetings-access` 2, `sync-retrait-declencheurs` 2, `access` 10, `sync` 3,
`sync-source-rejeu` 4, `access-reach` 2 — **0 échec**. `npm run verify` complet non exécuté (réservé à
l'assemblage).

**Limites** — la remise des fichiers gérés (`meeting_attachments`) n'est pas en place : déclaration seule
(canal C5/FileRef) ; les copies `item`/`project` du protocole 2 restent vides côté point (L2-g, autres lots) ;
`listInvited`/`getGuestCopy` lisent la table telle que servie — un poste qui perd son jeton garde les lignes
reçues (comportement des copies déjà décrit au lot L2-f ; le masquage des contenus partagés n'est pas étendu
aux documents de copie à ce lot) ; pas d'écran (ergonomie, chantier U).
### 2026-10-08T19:43Z - K-L2g (reprise locale Devin) : un seul cycle par espace, reprise après interruption, idempotence, concordance bornée

Lot L2-g de la mission 4 (R-48, ADR-K11 §B.1, arbitrages `REP-20261008-1930-K-L2g.md`, intégrant le défaut D1 de la
revue CTRL nº7) : un `syncNow` n'est jamais lancé deux fois sur le même espace, un réalignement interrompu ne laisse
jamais un espace à moitié échangé, le cycle suivant un réalignement est un no-op quand la portée n'a pas bougé, un
point qui avance pendant l'échange n'est pas masqué par `last_seq := n`, et la concordance d'un poste réduit est
bornée à la portée servie.

**Changement** — fichiers de K uniquement :

- `src/backend/modules/sync/service.ts` : sérialisation (arbitrage 1, D1) — `SyncService.syncNow` pose une garde en
  mémoire (`syncCycles`, ensemble de dossiers d'espace **partagé entre les instances** : la session est remplacée
  pendant l'échange, un second appel tombe sur la même garde) ; un appel pendant un cycle rend `syncBusyResult`
  (« synchronisation déjà en cours pour cet espace », `ok: false`, `SyncRunResult` complet), sans lancer de cycle ;
  la garde est levée en `finally`, jamais laissée après un rejet. `reapplyAfterRealign` : une marque `at-return`
  d'un passage précédent est effacée aussi sur le chemin « déjà présent » et après un rejeu réussi.
- `src/backend/modules/sync/index.ts` : le `Set` est créé dans `createSyncHandlers` et passé à chaque service
  (fabrique de session) ; le gestionnaire `sync.syncNow` rend le même refus propre quand la session est
  momentanément absente (fenêtre d'échange, `currentSession` nul + cycle en cours) au lieu de « pas d'espace ».
  Reprise des reliquats **sans toucher les gestionnaires du noyau** (un module n'installe rien sur l'app —
  `capture-declarations.test.ts`, port réservé P31-9) : balayage au démarrage (`createSyncHandlers`, exécuté au
  constructeur de l'app) du dernier espace et des récents, puis des dossiers parents de ces espaces et du dossier
  d'espaces par défaut, où les reliquats `.<nom>.preparation-pos`/`.<nom>.realign-ancien` sont retrouvés par leur
  nom même si l'espace est sorti des récents (la réouverture `reopenLast` n'emprunte aucun gestionnaire : le
  dernier espace est restauré avant toute ouverture) ; à chaque ouverture d'un espace présent, `onSessionOpen`
  retire les reliquats et consomme une marque `realign_prepared` restante.
- `src/backend/modules/sync/station.ts` : `retiredDirOf` (`.<nom>.realign-ancien`) extrait à côté de
  `preparationDirOf` ; `renameSyncWithRetry` synchrone pour la reprise.
- `src/backend/modules/sync/realign.ts` : `realignDirsInProgress` (ensemble exporté) — l'échange en cours dans ce
  processus n'est jamais touché par la reprise ; marque de complétude `REALIGN_PREPARED_KEY` posée dans la copie
  préparée **en dernier** (après les fichiers) — une préparation sans marque est incomplète, jamais promue.
  `recoverRealignResidues(directory)` (arbitrage 2 : la présence des dossiers voisins est le marqueur de
  progression) : espace présent → reliquats retirés ; espace absent + `.realign-ancien` → remise en place (la copie
  y garde `needs_realign` et le signal ouvert : le cycle suivant reprend) ; espace absent + préparation marquée
  complète → **promue** (opérations « à envoyer » passées `at-return` : la réapplication n'a pas tourné, la règle
  « connue » les sauterait sinon à leur remise) ; préparation non marquée → retirée ; dossier non espace → rien
  touché. Mesure (arbitrage 6) : `RealignOutcome.durationMs/archiveBytes/preparedBytes`, dite dans le bilan du
  cycle (« en 0,3 s (état reçu 34,8 Ko, copie préparée 1,1 Mo) » sur l'espace d'essai à deux projets).
- `src/backend/modules/sync/concordance.ts` : `replicatedFingerprintsInScope(db, modules, view)` (arbitrage 5) —
  pour chaque table répliquée à portée réductible, seules les lignes au verdict `delivered` (même `rowVerdict` que
  l'état réduit et l'audit du réalignement, cache `via` partagé) entrent dans l'empreinte ; les tables sans portée
  réductible (`workspace`, ou absente) sont hachées entières. La plein-tableau `replicatedFingerprints` ne joue
  qu'à l'inscription d'origine — vérifié : `assertConcordance` n'est appelée que si `last_seq === null`
  (`service.ts`), jamais réactivée après un réalignement.
- `src/backend/modules/sync/index.ts` (`onSessionOpen`) : une copie promue qui porte encore `realign_prepared`
  (réapplication jamais faite) passe ses `pending` à `at-return` puis consomme la marque — la réapplication d'un
  réalignement en cours les efface au rejeu.

**Essais** — `tests/integration/sync-realign.test.ts` (+8 essais, 15 au total) : deux `syncNow` en même temps →
un cycle et un refus propre, garde levée ; idem pendant le réalignement (un seul échange) ; idempotence (second
cycle sans réalignement : aucun second `/v1/snapshot`, `served_scope`/`scope_changed` inchangés, un seul
`sync.scope_changed` à l'historique) ; reprise : reliquats retirés à l'ouverture, échange interrompu entre les
renommages (copie mise de côté remise en place, `needs_realign` conservé), préparation complète seule promue avec
`pending` → `at-return` ; point qui avance pendant l'échange (relais : assignation rendue au point après le service
de l'état n) → le cycle suivant re-détecte la dérive et réaligne à n′ ; concordance bornée : copie réduite et point
concordent sur la portée servie alors que la plein-tableau diverge. `tests/unit/realign-reprise.test.ts` (+8) :
chaque cas de `recoverRealignResidues` (nettoyé, remise en place, promotion avec marquage, préparation incomplète
retirée, non-espace intact, échange en cours non touché). `tests/unit/sync-concordance-portee.test.ts` (+5) : pas de
fausse divergence copie réduite/point, différence en portée relevée, table espace hachée entière, « origine seule »
et « sans compte » ignorés, élargissement de la vue refait diverger.

**Vérifié** (worktree, base `15ed58c3`) : `npm.cmd run typecheck` exit 0 ; `vitest run
tests/integration/sync-realign.test.ts` 15/15 ; `vitest run` des fichiers unitaires sync (realign-report, sync,
empreinte, portees, point, passage, conflicts + les deux nouveaux) : 52/52 ; lots d'intégration voisins (sync.test,
join-reduit, pull-filtre, move-leave, relance-lk3, station-verrou, historique-poste) : 80/80. Mesure du
réalignement (espace d'essai : 2 projets, historique, fichier propre au poste, contenu) : ~0,3 s, archive 34,8 Ko,
copie préparée 1,1 Mo — à recouper sur un espace réel de plus grande taille (borne CTRL nº6 : un réalignement par
cycle si `readableProjects` diverge entre poste et point coûte un téléchargement de portée entière à chaque fois).

**Limites** — la sérialisation est en mémoire du processus (jamais un verrou fichier) : la reprise des reliquats
couvre l'arrêt en cours d'échange ; les appels `workspace.*` concurrents gardent le comportement existant (hors
périmètre, arbitrage 1). La promotion d'une préparation complète ne rejoue pas les opérations à l'ouverture (elles
passent `at-return`, rejouées à leur remise du point) — jamais de perte, effet différé. Un dossier présent sans
manifeste n'est pas touché par la reprise (l'ouverture refuse proprement). Un espace dont le dossier a disparu et
qui n'est joignable ni par les récents ni par un dossier parent connu ni par le dossier d'espaces par défaut n'est
pas restauré automatiquement : son ouverture est refusée proprement, jamais une copie à moitié servie. `unscoped`
à l'audit du réalignement et la parité `readableProjectsNow` restent les réserves CTRL nº7 ouvertes.

### 2026-10-08T23:16Z — K-L5-2 : extrémités de remplacement servies avec leur lien

Sous-lot L5-2 du chantier K (R-48, gel L5-0 §D1–D8, arbitrage `REP-20261008-2130-K-L5-2.md` point 4 ; défaut nº7 de
la revue CTRL : un lien `link` exigeait ses deux extrémités dans `items` — un état réduit pourtant valable avec la
ligne `link_ends` était rejeté par la réduction comme par l'audit du réalignement). Un lien dont la cible `to_id`
vit dans un projet hors de la portée servie n'est plus retiré : il est **remis si et seulement si** sa ligne
`link_ends` est présente — post-traitement borné à `links`, `rowVerdict` inchangé — en réduction posée comme dans
l'audit de portée du réalignement (complétude D1 : un lien gardé sans cible ni extrémité refuse l'état
lisiblement). Au tirage, les documents de copie `link-end` (ligne `links` complète + charge D8, `id` = `link_id`)
ne sont servis qu'aux nœuds annonçant la capacité `x-pos-caps: link-end` ; un poste qui ne l'annonce pas reste sur
la voie « invisible jusqu'au réalignement » (limite T1 assumée). `link_ends` reste hors `replicatedTables` : ses
lignes voyagent dans l'état réduit et les documents `link-end`, jamais par le journal des opérations.

**Changement** — fichiers de K uniquement :

- `src/backend/modules/sync/scopes.ts` : `linkServedWithEnd` (décision prise au point : première extrémité en vue,
  seconde résolue vers un projet hors vue — la charge D8 est calculable) et `linkEndStatus` (statut d'une ligne
  `links` dans une copie servie : `RowVerdict` + `with-end`/`incomplete` — cible non jointe **avec** extrémité
  posée, ou sans) ; `rowVerdict` et `rowScopesOf` inchangés, la règle est un post-traitement.
- `src/backend/modules/sync/link-ends.ts` (nouveau) : `linkEndCharge` (charge D8 calculée au point dans la session
  donnée : référence, titre, libellé et catégorie de l'état, suppression logique, `computedAt` — jamais de nom ni
  de statut de projet, de type ni de dates), `linkEndFingerprint` (empreinte du document servi, `computedAt`
  exclu — même calcul à la réduction et au tirage) et `linkEndOf` (port déclaré, repli équivalent ; une charge qui
  ne désigne pas l'objet demandé est rejetée — D4).
- `src/backend/modules/types.ts` : `LinkEndPorts` additif sur `BackendModule` (précédent `MeetingGuestPorts`) —
  port du point pour le calcul de la charge ; aucun module ne le déclare encore (le fichier du module noyau est
  attribué à COORD, écart borné consigné : `linkEndCharge` fait office, même session, même charge).
- `src/backend/modules/sync/reduced.ts` : `reduceToScope(directory, modules, view, linkEnd)` — un lien `links`
  refusé par `rowVerdict` mais servable avec extrémité est gardé ; les lignes `link_ends` orphelines sont d'abord
  enlevées (clés suspendues : CASCADE non jouée), l'extrémité est posée par écriture directe dans la même
  transaction, la complétude D1 est contrôlée avant le `foreign_key_check` (un lien gardé dont la cible est
  absente d'`items` sans `link_ends` → refus `VALIDATION`, copie intacte) ; le rapport `ScopeRemoval.linkEnds`
  rend les empreintes des documents servis pour la mémoire du point.
- `src/backend/modules/sync/realign.ts` : l'audit de portée du report (`reportStationData`) évalue les lignes
  `links` par `linkEndStatus` — `with-end` accepté, `incomplete` refusé lisiblement (« cible absente sans
  extrémité de remplacement »).
- `src/backend/modules/sync/concordance.ts` : `replicatedFingerprintsInScope` inclut une ligne `links` servie avec
  extrémité — au point (`linkServedWithEnd`) comme dans la copie (`linkEndStatus` = `with-end`) ; `link_ends`
  n'entre jamais dans les empreintes (non répliquée).
- `src/core/sync/protocol.ts` : en-tête `x-pos-caps` (`POS_CAPS_HEADER`, liste à virgules) et capacité
  `SYNC_CAP_LINK_END = 'link-end'` ; schémas `linkEndChargeSchema`, `linkRowDocumentSchema`,
  `linkEndDocumentSchema` ; genre `link-end` dans `copyDocumentSchema` et dans l'union `withdraw.copyKind` ;
  protocole toujours versionné `project-os-sync/2` (champ additif).
- `src/backend/sync-server/server.ts` : `capsOf` lit `x-pos-caps` (liste à virgules, bornée) et le passe à
  `authority.pull` (`opts.caps`).
- `src/backend/sync-server/authority.ts` : `snapshot`/`register` notent les extrémités posées dans l'état servi
  (`snap_scope:<compte>` étendu par `linkEnds` ; `noteServedSnapshot` écrit `link_ends_served:<nœud>` pour un nœud
  connu — réalignement) ; `reducedArchive` fournit la charge via `linkEndOf` ; `pull` sert `linkEndCopies` après
  les copies de réunion quand le nœud est suivi **et** annonce `link-end`, dans la borne 1000 partagée ;
  `linkEndCopies` : lien dont le projet est servi **et** lu et dont le projet de la cible n'est pas dans la copie
  du nœud → document `{link, end}` ; charge renouvelée → re-servi ; lien disparu ou non servable → `withdraw` pour
  les remises connues seulement ; borne : non émis non notés (réémis au tirage suivant) ; mémoire
  `link_ends_served:<nœud>` liée au compte, effacée au `leave`.
- `src/backend/modules/sync/service.ts` : le poste annonce `x-pos-caps: link-end` à chaque demande de tirage ;
  `applyCopyDocuments` route `link-end` vers la file durable `pending_link_ends` (jamais `sync_copy_documents` —
  la contrainte `sync.0014` n'admet pas ce genre) et `withdraw` `link-end` retire la ligne `links` (l'extrémité
  part par CASCADE) après avoir purgé la file ; `flushPendingLinkEnds` (fin du tirage, après le rejeu) pose les
  documents dont les clés étrangères tiennent (projet du lien et objet source présents — l'objet peut arriver par
  une opération du même tirage) par insertion directe **non captée**, idempotente (`ON CONFLICT` pose/remplace) ;
  un document non posable reste en file (tirage suivant ou réalignement), jamais de pose incomplète.

**Essais** — `tests/integration/link-ends-remise.test.ts` (nouveau, 4 essais) : réduction posée (lien + `link_ends`
dans la copie, empreinte rapportée, FK propres ; complétude : fournisseur nul → refus lisible, copie intacte) ;
audit du réalignement (lien cible absente accepté avec `link_ends`, refusé sans) ; réalignement réduit
(perte du projet cible → lien servi avec extrémité, `links.list` sert `toEnd`, FK propres ; gain → vrai objet,
extrémité partie) ; tirage v2 (sans capacité : rien de servi au même nœud ; avec : document servi — posé via la
file durable après le rejeu de l'opération créant l'objet source — idempotent au tirage suivant ; renommage de la
cible → re-servi, empreinte changée au point ; `links.delete` → `withdraw` : lien et extrémité partis, autre lien
intact, FK propres). `tests/integration/sync-etat-reduit.test.ts` et `sync-join-reduit.test.ts` mis à jour : le
lien Alpha→Beta n'est plus retiré mais remis avec son extrémité (T1 dépassé).

**Vérifié** (worktree `k-afef7f9ea98c`, base `06750a34`) : `npm.cmd run typecheck` exit 0 (node + web) ;
`npm.cmd run lint:boundaries` conforme ; `vitest run` : `link-ends-remise` 4/4, `link-ends` 4/4,
`sync-etat-reduit` 2/2, `sync-join-reduit` 4/4, `sync-realign` 15/15, `realign-reprise` 8/8,
`sync-concordance-portee` 5/5, `sync-portees-coordination` 1/1, `meetings-copies` 2/2, `migrations-frozen`
70+1 ignoré préexistant.

**Limites** — un poste qui n'annonce pas la capacité ne reçoit jamais les documents `link-end` (voie « invisible
jusqu'au réalignement », T1 assumée) ; un point ancien ignore l'en-tête et n'en sert jamais (le poste les applique
néanmoins s'ils arrivent). La mémoire du point marque « servi » à l'émission : un document émis puis perdu avant
application au poste n'est pas re-servi seul (même discipline que `meeting_copies` — le réalignement recouvre ;
la file `pending_link_ends` couvre l'échec d'application, pas la perte de la réponse). Le port `linkEnds` n'est
pas encore déclaré par un module noyau (fichier attribué à COORD) : le calcul équivalent `linkEndCharge` fait
office — la déclaration future du port devra produire la même charge (D8) pour ne pas changer les empreintes
mémorisées. Les liens dont la première extrémité est hors vue, ou dont la cible est « origine seule » (jonction
absente au point — anomalie relevée), gardent le comportement antérieur : jamais servis.

### 2026-10-09T09:35Z — K-L3.3 + K-L5-5 : rejeu reçu « le point fait foi » ; extrémités de remplacement jamais re-masquées

Deux sous-lots voisins du chantier K (arbitrage `REP-20261009-0940-K-L33-L55.md`, même responsable, mêmes fichiers).

**L3.3** — Le poste qui tire une opération décidée par le point ne la re-refuse plus quand la **portée transmise
par l'opération** couvre la cible : `check()` court-circuite décision, délégation et résolution d'existence (cas
cible : `access.assign` faite par un administrateur de projet sur un projet absent de la copie — les tables
`access_*` sont de portée espace, l'opération arrive donc avec `scopes` = espace). La portée vient de
`pulledOperationV2Schema.scopes` (L1), propagée au contexte de rejeu — **jamais déduite du nom de méthode**.
Couverture : `workspace` toute cible ; `project` la cible résolue du même projet (une cible non résolue — projet
ou objet absent — n'est couverte que par l'espace) ; `account` ne couvre rien. Rejeu local (`source` absente),
rejeu au point, portée non transmise ou non couvrante : tous les contrôles restent en place ; la forme du fil est
validée au dispatcher (`VALIDATION` sinon, rien d'écrit). `authorizeServiceWrite` inchangé : jamais atteint
pendant un rejeu (`service` nul dans le cadre de rejeu — retour anticipé de `session.authorizeServiceWrite`).

**L5-5** — `maskDependencies` ne re-masque **jamais** une extrémité de remplacement : son contenu est déjà la
charge D8 autorisée, livrée par le lien. Reconnaissance par la structure `link_ends` (`isReplacementEnd` : une
ligne désigne l'objet cible et `items` ne le détient pas — même condition que `replacementEnds`, le vrai objet
prime dès qu'il est présent, §D4). Un compte sans « Lire les dépendances » ni lecture du projet cible voit donc
l'extrémité dans le graphe comme dans `links.list`, qui reste **non filtré** par résultat (confirmé acceptable :
les extrémités sont déjà le minimum de la charge — verrouillé par test). Aucun additif à `core/access/masking.ts`
(la marque est une donnée, le noyau pur reçoit l'exemption par le prédicat du service) ni à `core/access/catalog.ts`
(les règles `links.list` et `portfolio.dependencies` existent déjà).

**Changement** — fichiers du lot, plus la surface du contrat de rejeu (consigné) :

- `src/backend/modules/access/service.ts` : `receivedReplayCovers(target)` (rejeu `received` + portée transmise
  couvrante) consulté dans `check()` après résolution de la cible, dans `assertDelegation`, dans le contrôle
  d'existence du projet de `assign()` et dans `validatePermissions` ; `isReplacementEnd` consulté avant tout
  masquage dans `maskDependencies`.
- `src/backend/workspace/call-context.ts` : `ReplayState.scopes` (fichier du contrat de rejeu, autorisé).
- `src/backend/modules/types.ts` : `ReplayRequest.scopes` — **additif borné, consigné** (autorisé par
  l'arbitrage « si la surface touche types.ts »).
- `src/backend/api/dispatcher.ts` : validation de la forme du fil (`rowScopeSchema`, borne 1000) puis propagation
  au `ReplayState` — surface du même contrat de rejeu, consignée.
- `src/backend/workspace/session.ts` : `SessionCallInfo.replayScopes` exposé par `callInfo()` — surface du même
  contrat, consignée.

**Essais** — `tests/integration/access-replay-scope.test.ts` (nouveau, 5) : `access.assign` d'un admin de projet
sur un projet absent du poste appliquée au rejeu reçu (identifiant imposé, aucun refus ajouté) ; même opération
en rejeu local refusée `FORBIDDEN` et tracée ; rejeu reçu sans portée couvrante (projet d'un autre projet, liste
vide, absente), au point ou sans portée maintenus ; portée malformée `VALIDATION` ; portée « projet » couvrant
une cible résolue appliquée (`items.create` d'un compte en lecture seule) ; `access.createRole` citant un projet
absent appliquée au rejeu reçu alors que le rejeu local garde `FORBIDDEN` (décision) et `VALIDATION`
(existence). `tests/integration/access-link-ends-mask.test.ts` (nouveau, 3) : `links.list` sert `toEnd` entier à
un compte sans droit de dépendance ni lecture du projet cible (verrou « non filtré ») ; `maskDependencies` laisse
l'extrémité de remplacement en clair et masque le témoin ordinaire, FK propres, aucun refus ajouté ; ligne
`link_ends` périmée (cible présente) : règle ordinaire.

**Vérifié** (branche `devin/k-l33-l55`, base `e50759cd`) : `npm.cmd run typecheck` exit 0 ; `npm.cmd run
lint:boundaries` conforme ; vitest — nouveaux essais 8/8 ; régressions `access*` (25 fichiers intégration +
unitaires, dont `access-review-m2` 7/7 avec les outils de Git for Windows au `PATH` — `unzip`/`openssl`
autrement absents : 2 échecs d'environnement sans eux, verts avec), `meetings-guests` 7/7, `meetings-access`
2/2, `connectors-access` 6/6, `documents-access` 1/1, `providers-access` 2/2, `link-ends` 4/4,
`link-ends-remise` 4/4, `links` 5/5, `sync-realign` 17/17, `sync-source-rejeu` 4/4, `sync-pull-filtre`,
`sync-portees-coordination`, `sync-portees-declarees`, `sync-etat-reduit`, `sync-join-reduit`,
`sync-k14-contrat` — tout vert.

**Limites / signaux** — **le chemin de tirage n'active pas encore le court-circuit** : `modules/sync/service.ts`
(fichier interdit pour ce lot, responsable K) appelle `replay({…, source: 'received'})` sans `scopes` (~l.2055,
et les rejeux de `realign.ts`) ; le contrat est livré et validé au port `capture.replay`, une ligne
`scopes: op.scopes` chez le responsable l'activera de bout en bout — sans elle, les contrôles actuels restent en
place (aucune régression). Portée `account` jamais couvrante (donnée propre au compte du poste, prudence).
`access.effective` et `access.projectReaderCount` gardent leur `NOT_FOUND` sur un projet absent (lectures, hors
de la « décision » du lot). Aucune incohérence relevée entre la clause (c) et Q-12/Q-13 : la charge D8 est
effectivement le minimum autorisé livré par le lien.
### 2026-10-09T09:50Z - K-L3.4 (reprise locale Devin) : conséquences et informations affichées avant synchronisation — réception par projet, badges « lecture seule », invitations listées

Lot L3.4 du chantier R-48 (arbitrage `REP-20261009-0950-U-L34`) : un compte voit, **avant synchronisation**, ce que
son poste recevra de chaque projet. Exigence reprise : « Reach affiché par projet ; "partie" et "invité" dits en
lecture seule ; invitations listées » et « conséquences en nombres seulement : jamais de nom de projet masqué à
l'écran ». Aucun changement de contrat ni de noyau : la donnée `EffectivePermissions.reach` et la méthode
`meetings.listInvited` (toujours permise) existaient déjà ; le renderer ne fait que les afficher.

#### Forme choisie

- **Réception par projet** (« Réception par projet », tableau dans l'aperçu des droits — « Mes permissions » et
  « Aperçu des permissions » de `Membres et rôles`) : une ligne par projet avec un libellé de réception —
  `Projet entier` / `Partie en lecture seule` / `Invité : lecture seule` / `Rien`. Le libellé invité dit
  désormais « lecture seule » (avant : « Invité (réunions seulement) »). Un projet qui ne livre rien au compte
  n'est pas listé ; un projet masqué qui livre quelque chose reste « (projet non visible) » — jamais de vrai nom.
- **Réunions où ce compte est invité** (nouveau bloc dans « Mes permissions » seulement) : liste les copies de
  réunion déjà remises à ce poste (`meetings.listInvited`) — titre, type, date, projet de la copie — suivies de
  la mention « en lecture seule ». Vide : « Aucune copie de réunion reçue sur ce poste. »
- **Badge borné sur la carte projet** (`Projets`) : un badge `Partie en lecture seule` / `Invité : lecture
  seule` / `Non reçu par ce poste` quand la réception n'est pas entière, même donnée `reach` relue via
  `access.myPermissions` (toujours permise — mode individuel ou aucun compte : `reach` vide, aucun badge).
  Aucun import entre features : les libellés sont locaux à `projects` (frontière `features` respectée).
- **Conséquences** : inchangées — phrases à compteurs produites par le noyau (`conséquences en nombres
  seulement`), affichées telles quelles avant le tableau de réception ; aucune clé de projet n'y figure.

#### Vérifié (worktree `u-l34`, base `e50759cd`)

- `npm.cmd run typecheck` : exit 0 (node + web).
- `npm.cmd run lint:boundaries` : conforme.
- `npm.cmd run test:e2e -- access-consequences-reach` (nouveau, 2 essais) : réception par projet affichée chez
  l'administratrice (2 lignes « Projet entier »), en aperçu et chez le compte — Max : Alpha « Partie en lecture
  seule », Beta absent ; Léa : « (projet non visible) » « Invité : lecture seule », ni « Beta » ni « Alpha »
  affichés ; badge « Partie en lecture seule » sur la carte d'Alpha ; second poste réel joint à un point réel
  (boucle locale, protocole 2) : la copie de réunion remise est listée chez Léa (titre, projet, lecture seule)
  et aucun projet n'y est listé — 2/2.
- `npm.cmd run test:e2e -- access` : 4/4 (inclut `access.spec.ts`, `access-consequences.spec.ts`).
- `npm.cmd run test:e2e -- project-form` : 1/1 (régression de l'écran Projets).

#### Limites et données manquantes côté contrat (signalées, pas contournées)

- `meetings.listInvited` ne décrit que les copies **reçues par ce poste pour le compte courant** : l'aperçu
  d'un autre compte (« Aperçu des permissions ») ne peut pas lister ses invitations — le bloc n'y est pas
  affiché (prop optionnelle). Idem pour une réception `Invité` dont aucune copie n'a encore été remise :
  la liste reste vide sans faux positif.
- La carte d'un projet affiche la réception du **compte courant** ; `projectId: null` (projet masqué) ne peut
  pas être rattaché à une carte — ligne ignorée, rien d'affiché (conforme : jamais de nom masqué).
- `GuestMeetingSummary` ne porte pas d'indication « non lu / nouveau » ; le bloc liste simplement les copies
  présentes (titre, type, date, projet), sans état de lecture.
### 2026-10-09T10:05Z — K-L4.6 : fusion du brouillon partagé au poste qui enregistre

Sous-lot L4.6 du chantier K (R-48, arbitrage `REP-20261009-0910-K-L46.md`). Deux postes qui enregistrent le
brouillon d'un compte rendu depuis la même révision ne perdent plus le second texte : `saveMinutesDraft` fusionne
à trois points **par section** (clé stable, corps éditable seul — clés, genres et titres viennent toujours du
brouillon courant) entre le texte mémorisé à la révision lue, les sections proposées et le brouillon courant.
Un seul côté modifié → son texte ; deux côtés sans recouvrement → `node-diff3` ligne à ligne ; recouvrement dans
une même section ou base introuvable → `CONFLICT` + rechargement, jamais d'écrasement silencieux. La fusion se
fait au poste qui **enregistre** ; l'opération porte le texte fusionné et le rejeu le pose tel quel, **jamais**
une nouvelle fusion.

**MA48-9 (forme des paramètres retenue)** — `meetings.saveMinutesDraft` reçoit en additif `baseRev` (révision lue
au début de l'édition ; `rev` à défaut) et `mergedSections` (sections `{key, body}` complètes — forme structurée
retenue plutôt qu'un `mergedText` opaque : le brouillon est structuré, le schéma valide chaque clé et borne les
corps). `mergedSections` n'est jamais envoyé par l'appelant : le service l'écrit dans les paramètres validés
**dans la transaction**, avant la capture de l'opération (même objet `parsed.data`, `dispatcher.ts:183,207`), et
quand une fusion a eu lieu `rev`/`baseRev` sont ré-ancrés (`rev` := révision fusionnée, `baseRev` := base lue) —
l'opération captée transporte alors le texte retenu et sa base ; les postes et le point à cette révision le posent
sans refusionner (l'analyse du point passe `meetings.*` telle quelle, `authority.ts:469`). Au rejeu (`replayed`),
le texte transporté se pose sur la révision concordante ; révision divergée : application seulement si le contenu
est déjà celui voulu, sinon `CONFLICT` — présenté, rattrapé par le réalignement C4, jamais de re-fusion ni
d'écrasement. Choix écarté : refaire la fusion à chaque rejeu (non retenu : « jamais de re-fusion » — et la
convergence est déjà tenue par le texte transporté plus le refus→réalignement existant).

**Changement** — fichiers du lot uniquement :

- `src/core/meetings/merge.ts` (nouveau, fonction pure) : `mergeMinutesSections(base, mine, theirs)` →
  `{ text } | { conflict: { section, mine, theirs } }` ; repérage par clé (jamais par position), ordre du
  résultat = celui du brouillon courant ; `merge` de `node-diff3` (`excludeFalseConflicts`) par section dont les
  deux côtés ont bougé différemment ; section absente d'une entrée (structure régénérée) → conflit sur sa clé.
- `src/core/contracts/api/meetings.ts` : params de `meetings.saveMinutesDraft` enrichis additivement (`baseRev`,
  `mergedSections` facultatifs) — appelants existants `{meetingId, rev, sections}` inchangés.
- `src/backend/modules/meetings/service.ts` : région `saveMinutesDraft`/rejeu seule — pose directe sur `rev`
  concordante ; fusion sur `rev` dépassée hors rejeu ; pose transportée/idempotente/`CONFLICT` au rejeu ;
  `mergedSections` + ré-ancrage écrits dans les params avant capture ; historique `minutes_edited` avec
  `{baseRev, mergedOntoRev}` quand une fusion a eu lieu ; mémoire des bases écrite aussi à la régénération.
- Mémoire des bases : `Map` en mémoire du service (rattaché à la session par `session.service`), bornée aux 8
  dernières révisions par réunion — aucune migration ni table ; à chaque texte posé (enregistrement,
  régénération, rejeu), chaque poste mémorise ce qu'il a appliqué. Limite assumée : réouverture ou réalignement
  → base oubliée → fusion demandée refusée `CONFLICT` puis rechargement (chemin prévu par l'arbitrage).

**Essais** — `tests/unit/meetings-merge.test.ts` (nouveau, 11 essais : un côté, deux sections, même section non
recouverte et texte identique dans les deux sens, recouvrement → conflit nommé, mêmes éditions sans faux
conflit, repérage par clé — entrées mélangées — et structure divergée → conflit) ;
`tests/integration/meetings-merge.test.ts` (nouveau, 8 essais : fusion par section avec rev incrémentée et trace
`{baseRev, mergedOntoRev}`, même section non recouverte, recouvrement → `CONFLICT` + rien d'écrit, base
introuvable ou perdue à la réouverture → `CONFLICT`, `baseRev` explicite, versions publiées immuables, params
captés portant `mergedSections` + `rev`/`baseRev` ré-ancrés, rejeu à l'identique sur un second espace et mémoire
reconstituée au rejeu, `CONFLICT` au rejeu sur révision divergée sans re-fusion, pose du texte transporté).
`tests/integration/meetings.test.ts` mis à jour : une écriture à révision dépassée **sans modification**
fusionne en no-op (n'était que `CONFLICT` avant — comportement voulu, rien n'est perdu).

**Vérifié** (worktree `k-afef7f9ea98c`, base `e50759cd`) : `npm.cmd run typecheck` exit 0 (node + web) ;
`npm.cmd run lint:boundaries` conforme ; `vitest run` : `meetings-merge` unitaire 11/11,
`meetings-merge` intégration 8/8, `meetings` 13/13, `meetings-edge` 10/10, `meetings-guests` 7/7,
`meetings-copies` 2/2, `meetings` unitaire 21/21, `capture-declarations` 5/5.

**Limites** — la mémoire des bases vit en mémoire de session (8 révisions/réunion) : hors session, la fusion
demandée refuse `CONFLICT` + rechargement (arbitrage) ; une régénération entre la lecture et l'enregistrement
donne presque toujours un conflit de structure ou de contenu (comportement sûr) ; un poste dont l'écriture locale
non retenue a fait diverger sa révision voit l'opération reçue refusée au rejeu — convergence par le refus au
point puis réalignement/re-enregistrement (machinerie C4 existante), pas par une fusion au point ; l'écran du
brouillon (`MinutesPanel.tsx`, responsable C) n'est pas touché par ce lot — il envoie `{rev, sections}` et
bénéficie de la fusion sans changement, le `mergedSections` reçu au rejeu ne le concerne pas.
### 2026-10-09T10:15Z — K-L5-3 : lecture des copies partielles et des extrémités par le noyau

Sous-lot L5-3 du chantier K (R-48, arbitrage `REP-20261009-0930-K-L53.md`, C-7 option A confirmée) : quand la
ligne réelle est absente de `projects`/`items` mais qu'une copie est détenue dans `sync_copy_documents` (remise
L2-f), les contrats `projects.get`/`projects.list`/`items.get`/`items.list` rendent la copie — **le réel prime
toujours** (D4). `links.list` expose inchangé les extrémités `link_ends` (L5-1/L5-2 : une cible détenue
seulement en copie reste « absente » — `toEnd` est servi) ; `history.list` n'a pas changé : les copies
n'écrivent aucun événement, le filtrage existant suffit (« jamais plus que la copie »). Aucune migration
(`sync.0014`/`core.0010` existent) ; aucun contrat externe modifié.

**Changement** — fichiers du périmètre du lot :

- `src/backend/modules/types.ts` : `StationCopiesPorts` additif sur `BackendModule` (`stationCopies?` —
  précédent `meetingGuests`/`linkEnds`, autorisation ponctuelle du REP point 2) : `projectCopy`/`projectCopies`
  et `itemCopy`/`itemCopies` — lectures seules des documents `project`/`item` détenus, typés
  `core/sync` (`PartialProjectDocument`/`PartialItemDocument`, exports ajoutés dans `protocol.ts`).
- `src/backend/modules/sync/copies.ts` (nouveau, ~80 lignes) : fournisseur du port — relit
  `sync_copy_documents`, valide chaque document par le schéma du protocole 2 **et** l'accord clé/document
  (`id`/`projectId`) ; ligne illisible ou incohérente → `INTERNAL` (fail-closed, règle `guestCopies`) ; sans la
  table (module `sync` non monté) : aucune copie. Aucune écriture.
- `src/backend/modules/sync/index.ts` : `stationCopies` déclaré sur `syncModule`.
- `src/backend/modules/core/items.ts` : `itemFromCopy` — l'`Item` rendu porte seulement ce que le document
  porte (id, projet, réf, type, titre, champs, `rev`, `updatedAt`) : `state`/`phase` `null`, provenance
  `manual`, horodatages et auteurs vides, jamais supprimé.
- `src/backend/modules/core/projects.ts` : `projectFromCopy`, `projectDetailFromCopy`, `projectSummaryFromCopy`
  — `methodPart` du document lu comme définition embarquée (validée) ou pointeur `{key, version?}` résolu au
  catalogue local (`method_versions`, portée espace) ; méthode non résolvable → définition synthétique minimale,
  le projet n'en est pas masqué ; `moduleData` vide ; `counts` des résumés = objets détenus en copie (catégorie
  `none`, aucun état servi).
- `src/backend/modules/core/handlers.ts` : le port est cherché une fois au montage
  (`ctx.app.modules` — aucun ordre requis) ; `projects.get`/`list` et `items.get`/`list` replient sur la copie
  seulement quand le service jette `NOT_FOUND` avec l'identifiant demandé ; `items.availableTransitions` rend
  `[]` sur une copie (pas de workflow calculable) plutôt qu'un `NOT_FOUND` qui contredirait `items.get`. La
  lecture seule est verrouillée : toute écriture (`items.create`/`update`/`transition`/`delete`/`restore`,
  `projects.update`/`close`/`reopen`/`archive`/`unarchive`/`migrate`/`revertMigration`, `phases.*`,
  `baselines.capture`, `links.create`/`delete`, `proposals.create`/`accept`/`reject`) qui échoue `NOT_FOUND` sur
  un identifiant détenu en copie est rejetée **`FORBIDDEN` « copie reçue, en lecture seule »** — rien n'est
  créé ni tracé ; une absence sans copie garde le `NOT_FOUND` antérieur.

**Essais** — `tests/integration/copies-lecture.test.ts` (nouveau, 20 essais) : `projects.get`/`list` et
`items.get`/`list` rendent la copie (identité du document, méthode résolue ou synthétique, filtres
`status`/`typeKeys`/`ids`, tri), objets copiés d'un projet jamais copié servis par `items.list` ; le réel prime
(copie du même identifiant masquée) ; écritures `FORBIDDEN` lecture seule sans création ni événement ;
`NOT_FOUND` conservé hors copie ; `links.list` sert la charge D8 d'une cible détenue seulement en copie et
`[]` sur un projet copié ; `history.list` inchangé ; ligne corrompue ou à clé incohérente → `INTERNAL` (listes
comprises, fail-closed) ; poste monté sans le port → comportement antérieur partout.

**Vérifié** (worktree `k-afef7f9ea98c`, base `e50759cd`) : `npm.cmd run typecheck` exit 0 (node + web) ;
`npm.cmd run lint:boundaries` conforme ; `vitest run` : `copies-lecture` 20/20 ; régressions rejouées —
`link-ends-remise` 4/4, `link-ends` 4/4, `sync-etat-reduit` 2/2, `sync-join-reduit` 4/4, `sync-realign` 17/17,
`sync-pull-filtre` 4/4, `meetings-copies` 2/2, `sync-portees-coordination` 1/1, `sync-portees` 4/4,
`migrations-frozen` 70/70 (+1 ignoré préexistant), `capture-declarations` 5/5.

**Limites et signalements** (REP §Signalements) — forme du port : propriété `stationCopies` de `BackendModule`,
quatre lectures par session ; montage sans ordre (le port est résolu sur `ctx.app.modules` à la création des
gestionnaires — `core/index.ts` n'impose rien). L5-4 consommera la même source pour `portfolio`/`history` ; le
port suffit tel quel (`history` n'a pas d'adaptation à faire : aucune ligne `events` ne vise une copie). Choix
d'implémentation consigné : l'écriture sur une copie est refusée `FORBIDDEN` (plus précis que `NOT_FOUND`, qui
resterait exact ; le message dit la lecture seule). Les autres lectures hors contrat du lot
(`projects.columnValues`, `phases.overview`, `baselines.list`, `projects.migrations`, `migrationPlan`…) gardent
`NOT_FOUND` ou leur liste vide habituelle sur une copie — pas d'extension au-delà du REP. Une ligne `links` ne
peut viser un projet en copie (clé étrangère `project_id` conservée) : `links.delete` sur une copie n'est
qu'une garde défensive. Une opération en file (`sync_ops`) qui viserait une ligne devenue copie est refusée au
rejeu comme une écriture (`FORBIDDEN`) — cohérent avec la lecture seule, à observer aux réalignements.

### 2026-10-09T11:40Z — K-L5-4 : historique, portefeuille et extrémités de remplacement

Sous-lot L5-4 du chantier K (R-48, arbitrage `REP-20261009-1030-K-L54.md`) : les extrémités de remplacement posées
par L5-1/L5-2 (`link_ends`, charge D8) entrent dans le portefeuille, l'historique et l'export `.vsdx`. Avant ce lot,
`buildEdges` ignorait un lien dont la cible était hors de la copie détenue : la dépendance disparaissait de l'onglet,
des conflits et du graphe exporté ; l'historique d'un lien posé se réduisait à « Création d'un lien ». Désormais
l'arête est construite sur la charge servie par le lien (`Link.toEnd` — ligne `link_ends` présente et objet absent
d'`items`, même condition structurelle que `isReplacementEnd`, MC108) et marquée par le champ additif
`DependencyEnd.nature` (`'real' | 'replacement' | 'masked'` ; absent = `real`). La charge est la seule donnée montrée
— référence, titre, état, « supprimé » — jamais de nom ni de statut de projet cible, de type ni de dates ; elle
n'est pas ouvrable et `portfolio.targets` ne la propose jamais (les cibles restent les objets d'`items`). L'historique
reste en ajout seul : `history.list` joint la charge à la lecture sous `data.toEnd` (rien de réécrit ; lien retiré
ou objet présent : rien de joint) ; les événements entrants (EC-14) passent par la même résolution. L'extrémité
masquée (MC19-K-8) garde son libellé neutre — `maskEnd` pose `nature: 'masked'`, `isMaskedEnd` la reconnaît — et
l'extrémité de remplacement n'est jamais re-masquée (L5-5, `access/service.ts` inchangé).

**Changement** — fichiers du lot uniquement :

- `src/core/contracts/api/portfolio.ts` : `DependencyEndNature` additif ; `DependencyEnd.nature?` documenté
  (compatibilité : absent = `real`).
- `src/core/portfolio/dependencies.ts` : `REPLACEMENT_END_LABEL` (« hors de la copie détenue ») ; `dependencyEnd`
  marque `nature: 'real'` ; `replacementEnd(LinkEnd)` borne la charge (`typeLabel: ''`, `start/due: null`,
  `projectName: 'projet non accessible'`, `projectStatus: 'active'`) ; `name()` suffixe la charge par la marque en
  place du projet ; `buildEdges` construit l'arête quand `to` est absent mais `l.toEnd` est servi ; règle ajoutée
  aux `DEPENDENCY_RULES`.
- `src/core/portfolio/dependency-graph.ts` : libellé d'une extrémité de remplacement = charge + marque, jamais le
  projet (même troncation longue qu'avant, « [supprimé] » conservé).
- `src/core/access/masking.ts` : `maskEnd` pose `nature: 'masked'` ; `isMaskedEnd` reconnaît la marque, le triplet
  neutre reste admis (compatibilité) — une charge porte une vraie référence et n'est jamais confondue.
- `src/backend/modules/core/history.ts` : `withEnd` joint `data.toEnd` à la lecture d'un événement `link` dont
  `data.toId` est absent d'`items` (ligne `link_ends` du lien) — ajout seul respecté, `LinkEndRow` recopiée
  (`links.ts` appartient à un autre lot en vol).
- `src/backend/modules/portfolio/service.ts` : `ReadCache.replacementEnd(itemId)` (même condition structurelle) ;
  `describeEvent` résout les deux extrémités d'un événement `link` — objet d'abord, charge ensuite marquée —
  pour la dernière activité du tableau (« Création d'un lien : A-1 « … » dépend de B-12 « … » (hors de la copie
  détenue) »).
- `src/renderer/features/portfolio/shared.tsx` : `EndCell` affiche la charge (référence, titre, état, « supprimé »,
  marque) sans bouton ni projet — branche distincte de l'extrémité masquée, `data-replacement-end` pour les essais.
- `src/renderer/features/projects/ProjectHistory.tsx` : `linkEventDetail` (exporté pour les essais) décrit les
  événements `link` du projet et entrants — cible résolue dans le projet, sinon par `data.toEnd` marquée ; seule
  la cible détenue reste cliquable.

**Essais** — `tests/integration/link-ends-portfolio.test.ts` (nouveau, 8 essais) : arête servie avec charge marquée
(aucune donnée du projet cible), vrai objet primant sur une ligne `link_ends` périmée, conflits bornés à la charge
(`upstream_cancelled`, `upstream_deleted`, conséquence comptée en nombre), `portfolio.targets` et `links.create`
refusant l'extrémité, export `.vsdx` relu (« B-12 — Fournir le réseau (hors de la copie détenue) », rien du projet
cible), `history.list` joignant `data.toEnd` sans réécrire l'événement stocké, historique entrant, dernière
activité bornée. `tests/unit-web/portfolio-extremite-remplacement.test.ts` (nouveau, 7 essais) : rendu de la
charge non ouvrable dans l'onglet et le portefeuille, distincte du masqué ; `linkEventDetail` (propre, suppression,
entrant, objet présent primant). `tests/unit/portfolio-dependency-graph.test.ts` : +1 essai (libellé de la charge,
« [supprimé] »). Le test partagé `portfolio-extremite-masquee.test.ts` n'a pas été adapté (labels inchangés).

**Vérifié** (worktree `u-l34`, branche `devin/k-l5-4`) : `npm.cmd run typecheck` exit 0 (node + web) ;
`npm.cmd run lint:boundaries` conforme ; `vitest run` : `link-ends-portfolio` 8/8,
`portfolio-extremite-remplacement` 7/7, `portfolio-dependency-graph` 5/5, `portfolio` 8/8 intégration + 8/8
unitaire, `portfolio-export-vsdx` 5/5, `portfolio-export-vsdx-droits` 3/3, `portfolio-capacity` 4/4,
`portfolio-bench` 2/2 (+2 ignorés préexistants), `portfolio-bench-regles` 3/3, `portfolio-extremite-masquee` 6/6,
`link-ends` 4/4, `link-ends-remise` 4/4, `access-link-ends-mask` 3/3, `access-masking` 2/2, `history-amont` 4/4,
`history-libelles` 6/6 (`portfolio-perf` : 3 ignorés, préexistants). e2e (build fait, `ELECTRON_RUN_AS_NODE`
retiré) : `portfolio` 1/1, `portfolio-export-vsdx` 1/1, `history-amont` 1/1.

**Limites** — un événement `link` `deleted` dont l'extrémité est partie en CASCADE (le lien est retiré) ne peut
plus résoudre la charge : le résumé retombe sur « Suppression d'un lien » (la donnée n'existe plus — l'événement
n'est jamais réécrit, arbitrage §7) ; la charge jointe à `data.toEnd` reflète l'état **au moment de la lecture**
(renouvelée au tirage), pas celui au moment de l'événement — accepté, `computedAt` le rappelle ; le port de
résolution d'objets partiels de L5-3 n'est pas requis par ce lot (décision §2 de l'arbitrage) : si un usage en
émerge, il reste à reporter ; `data.toEnd` n'est joint que pour l'événement dont `entityId` est le lien portant la
ligne `link_ends` ; l’encart « Dernières modifications » du tableau de bord garde le libellé générique
« link — création » pour un événement de lien : `history-text.ts` est un fichier de la coordination (libellés
de l’historique « par demande à la coordination », registre) — hors portée du lot, demande signalée.
### 2026-10-09T11:45Z — K-L4.7 (reprise locale Devin) : pièces jointes de réunion par empreinte (C5), servies aux invités actifs

Sous-lot L4.7 de la mission 4 (R-48 ; arbitrage `REP-20261009-0920-K-L47.md` point 1) : `meetings.addAttachment`
quitte la copie locale pour le modèle « fichier par empreinte » — le contenu est déposé dans le magasin de
l'espace (`files.stage`), la ligne `meeting_attachments` répliquée porte la référence stricte (empreinte
SHA-256, taille, **projet**), et la route `/v1/contents` du point sert les octets au lecteur du projet **et**
à l'invité actif de la réunion. Jamais de chemin local ni d'octets dans une opération captée.

**Changement** — fichiers de K uniquement :

- `src/core/contracts/api/meetings.ts` : `meetings.addAttachment` à deux formes — `sourcePath` (premier niveau
  seulement, motif « chemin local », jamais captée) ou `fileRef` + `projectId` (forme transportée, capturée).
- `src/backend/modules/meetings/migrations.ts` : `meetings.0003` — colonne `project_id` sur
  `meeting_attachments` (clé (empreinte, projet) du contenu), remplie depuis `meeting_details`/`items`, index
  sur `sha256` ; NULL pour une ligne héritée orpheline (jamais déposée ni servie).
- `src/backend/modules/meetings/service.ts` : `addAttachment` devient la façade — forme `sourcePath` :
  validations inchangées (introuvable, dossier, 100 Mio), dépôt au magasin (`files.stage`, jamais une
  opération), puis écriture demandée par un appel capturable de la même méthode en forme `fileRef`
  (`outsideOperation`, parcours écrit de `FilesPort`) ; forme `fileRef` : projet du chemin de la réunion
  contrôlé, ligne écrite avec `project_id`, fichier posé au chemin déclaré si le contenu est au magasin —
  au rejeu, une absence ou un échec de pose n'empêche jamais l'écriture (la passe de réception le posera).
  `attachDeps(files, call)` posé par le gestionnaire sur l'instance en cache (le port des invités peut
  l'avoir créée sans contexte de module). `removeAttachment` inchangé : ligne retirée et fichier posé
  enlevé ; le magasin n'est jamais touché (le point balaye ce que plus rien ne référence).
- `src/backend/modules/meetings/index.ts` : câblage `ctx.files` + `ctx.app.call` ; `managedFiles` gagne
  `projectColumn: 'project_id'`.
- `src/core/sync/protocol.ts` : `CONTENT_MAX_BYTES` (128 Mio) — borne de transport commune de
  `/v1/contents` ; les contenus partagés gardent leur borne de module (`SHARED_CONTENT_MAX_BYTES`, 4 Mio,
  refusée avant l'envoi), les fichiers gérés passent sous la borne commune (pièces jointes jusqu'à
  `MAX_ATTACHMENT_BYTES`, 100 Mio).
- `src/backend/modules/sync/contents.ts` : classe `ManagedFiles` — **dépôt** avant l'envoi des opérations :
  `HEAD` de présence au point puis `PUT` du contenu du magasin (reprise de l'existant : une ligne héritée
  dont le fichier est encore au chemin déclaré est déposée au magasin, empreinte confirmée — arbitrage
  point 2) ; chaque empreinte non confirmée rejoint `filesPending` et `blocksSend` retient l'opération qui
  la porte (ordre gardé, jamais un envoi sans son contenu) ; `unknown_project` au dépôt → `retryAfterPush`.
  **Réception** : `GET` sous le titulaire du jeton pour une ligne dont le contenu manque, empreinte et taille
  vérifiées, puis matérialisation de tout fichier géré dont le contenu est au magasin et le chemin déclaré
  absent (jonction par état initial, contenu reçu avant la ligne). `ensureForOp` : le contenu d'une référence
  captée est requis avant le rejeu — absent et non recevable → l'opération attend, le tirage s'arrête sur
  elle (transitoire, jamais ignorée).
- `src/backend/modules/sync/service.ts` + `index.ts` : `FilesPort` injecté dans `SyncService` (`ctx.files`),
  `managedFlows` (mêmes routes que les contenus partagés, borne `CONTENT_MAX_BYTES`) ; dépôt avant l'envoi,
  retenue des opérations en `filesPending`, `ensureForOp` avant chaque rejeu reçu, passe de réception en fin
  de cycle ; bilan du cycle étoffé (déposés, reçus, posés, opérations en attente de leur fichier).
- `src/backend/sync-server/shared-contents.ts` : `managedRowsOf` (lignes gérées désignant une empreinte,
  table absente sautée) ; `contentReferenced` considère déjà `managedFiles` — une ligne de pièce jointe
  garde le couple au point.
- `src/backend/sync-server/authority.ts` : borne de transport `CONTENT_MAX_BYTES` ; décision de lecture
  d'abord (un compte sans projet lisible reçoit `404`, jamais `410`) — puis, sans projet lisible, un
  **invité actif** d'une réunion dont une ligne gérée désigne l'empreinte lit le contenu sous le projet de
  la ligne (`meetingGuests.guestsOf` sur `meeting_attachments.id` : un compte retiré, délié ou désactivé
  n'y figure plus — `404`, existence non révélée).
- `src/backend/sync-server/server.ts` : limite de corps des routes `/v1/contents` portée à
  `CONTENT_MAX_BYTES`.

**Essais** — `tests/integration/meetings-attachments.test.ts` (nouveau, 2 essais) : forme `sourcePath` —
contenu au magasin, ligne portant la référence stricte et le projet, **une seule** fin d'appel captée
(`fileRef`, sans chemin ni octets), rejeu manuel : lignes identiques et fichier posé à l'arrivée du contenu
(passe de réception, `filesMaterialized`) ; forme transportée refusée sans contenu au magasin (`NOT_FOUND`)
ou sous un autre projet (`VALIDATION`). Chaîne réelle poste → point → poste : pièce jointe créée hors ligne
puis synchronisée — ligne au point avec sa référence, octets servis `200` au déposant, au lecteur du projet
et à l'invitée active non lectrice (`GET` et `HEAD`), `404` à un compte sans accès ni invitation et à une
empreinte inconnue ; la copie invitée porte les métadonnées de la pièce jointe ; poste B (lecteur) : opération
rejouée après réception du contenu, ligne identique, fichier posé au chemin déclaré ; retrait du participant
→ `404` (jamais `410`) pour l'invitée, `200` pour le lecteur. Mises à jour : `sync-portees-declarees`
(`projectColumn`, `fileRef` captée), `migrations-frozen` (empreinte `meetings.0003`), `sync-contents`
(413 sous la borne commune).

**Vérifié** (worktree `q-afef7f9ea98c`, base `e50759cd`) : `vitest run` — `meetings-attachments` 2/2,
`meetings` 28, `meetings-edge` 10, `meetings-access` 2, `meetings-guests` 7, `meetings-copies` 2,
`sync-portees-declarees` 1/1, `migrations-frozen` 72+1 ignoré, `sync-contents` 5/5,
`sync-magasin-espace` 25+17 ignorés préexistants, `sync-point-magasin` 4/4, `sync-k14-contrat` — **0 échec**.
`typecheck` et `lint:boundaries` relancés avant le dépôt.

**Limites** — le dépôt des pièces jointes volumineuses (jusqu'à 100 Mio) lit le contenu entier en mémoire
(`PUT` en un corps, borne de transport) — acceptable à ce lot ; une ligne héritée dont le fichier local a
disparu avant le dépôt reste `filesPending` tant que le contenu n'est ni local ni au point (nouvel essai à
chaque cycle, jamais d'écrasement) ; la copie invitée ne transporte que les métadonnées — l'invité tire les
octets à la demande par `/v1/contents` (son poste le fera à la passe de réception s'il détient la ligne par
la copie — non applicable : la copie n'écrit pas `meeting_attachments`, le `GET` reste la voie invité) ;
pas d'écran (chantier U).

### 2026-10-09T12:50Z — K-L7 : preuve bout à bout du parcours de collaboration R-48 (reprise locale Devin)

Lot L7 « Preuve » du chantier K (R-48, arbitrage `REP-20261009-1200-K-L7`) : **aucune fonction nouvelle** —
le lot assemble la preuve du parcours complet sur la chaîne réelle « poste ↔ point ↔ postes » (cinq
applications backend réelles — A auteure, point sur `127.0.0.1` port éphémère via `createSyncServer`, B
lecteur d'Alpha, C invitée non lectrice, D rédactrice d'Alpha, E compte tiers sans accès — espaces et
réglages isolés, requêtes brutes du point relevées à l'écouteur `request`).

**Essai** — `tests/integration/collaboration-l7-preuve.test.ts` (nouveau, 1 essai dense, ~80 assertions) :
jonctions réduites (`GET /v1/snapshot?reduced=1` relevé, `served_scope` exact par compte : Bob `[Alpha]`,
Lou `[]`, Dora `[Alpha]`, Mallory `[]`) ; réunion + pièce jointe créées hors ligne puis synchronisées —
`PUT /v1/contents` relevé ; B reçoit la réunion, la ligne `meeting_attachments` et les octets par le vrai
`GET /v1/contents` (fichier matérialisé au chemin déclaré) ; C reçoit la **copie** invitée (protocole 2,
`sync_copy_documents` — zéro opération servie), lit le document invité (métadonnées de la pièce jointe
comprises) et les octets `200` par la route HTTP réelle sous son jeton, sans jamais détenir le projet
(`FORBIDDEN` partout) ; E reçoit `404`/`unknown_content`, corps sans identifiant ni nom du projet (existence
non révélée), `copies` vides ; compte rendu publié distribué au lecteur et à la copie invitée
(`minutesVersion: 1`) ; écritures concurrentes du brouillon **fusionnées** au poste (sections distinctes,
texte transporté posé à l'identique — ligne du brouillon à l'octet identique entre B et le point), puis
collision de révision : `CONFLICT` lisible au journal de D (opération refusée **et** réception en échec,
rien d'écrasé) ; retrait de l'invitée : copie retirée (`withdraw`), contenu `404` **jamais `410`** pour
Lou, `200` pour le lecteur, en HTTP comme à `authority.content` ; extrémités de remplacement servies à
l'état initial **et** au tirage (`link_ends`, `toEnd` rendu par `links.list`), objet hors portée jamais
remis, copies en lecture seule (`items.create`/`meetings.updateNotes` → `FORBIDDEN`) ; convergence finale :
`replicatedFingerprintsInScope` identiques entre B et le point **et** entre C et le point (le plein tableau
diverge volontairement — Beta reste au point), lignes du poste d'origine identiques au point hors
horodatages d'écriture (`*_at`), `PRAGMA foreign_key_check` vide sur les copies.

**Vérifié** (worktree `q-afef7f9ea98c`, base `9adb03e2`) : `vitest run` — `collaboration-l7-preuve` 1/1
(3,8 s) ; régressions rejouées en une passe — 29 fichiers, **278 réussis, 18 ignorés, 0 échec** :
`meetings{,-access,-attachments,-copies,-edge,-guests,-merge}`, `link-ends{,-remise,-portfolio}`,
`access-reach`, `sync-join-reduit`, `sync-realign`, `sync-pull-filtre`, `sync-etat-reduit`,
`sync-contents`, `sync-contenus-point`, `sync-conflicts`, `sync-move-leave`, `sync-portees-coordination`,
`sync-portees-declarees`, `sync-protocole-negocie`, `sync-replication`, `sync-retrait-declencheurs`,
`sync-k14-contrat`, `sync-magasin-espace`, `sync-point-magasin`, `sync-source-rejeu`,
`collaboration-l7-preuve` ; `npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` conforme.
Aucun fichier `src/**` modifié — la preuve n'a découvert aucun défaut borné à corriger.

**Limites** — point en boucle locale HTTP (pas deux machines Windows réelles ni HTTPS, hors lot par
l'arbitrage) ; preuve des données/API, pas d'écran invité (chantier U) ; la revue indépendante du moment A
de la procédure de chevauchement n'a pas été re-lancée en session distincte — contrôle automatique exécuté
(`check-overlaps --chantier K` : 0 bloquant, 9 rappels `UC_PARTAGE` préexistants) et registre consulté
(`UC42.replication-partielle` attribuée à K) ; le poste D garde une divergence locale lisible après son
conflit (`Faits D` contre `Faits A2` au point) — comportement voulu du brouillon (CONFLICT + rechargement),
consigné tel quel.

### 2026-10-09T14:15Z — K-L5-3b : émetteur de copies partielles au point, accès lecture des copies, balayage des contenus gérés (reprise locale Devin)

Lot L5-3b (chantier K, arbitrage `REP-20261009-1330-K-L5-3B`, revue CTRL nº9 — écarts M111-1/M111-2 de MC111, cas
d’usage Q-10 (ii)) : le contrat `project`/`item` copy du protocole 2 était livré côté récepteur sans émetteur, et
`access.check` refusait `FORBIDDEN` avant tout repli copie — la fonction était inatteignable.

**Émetteur au point** (`src/backend/sync-server/authority.ts`, `PointAuthority.partialCopies`) : au tirage v2 d’un
nœud attribué, pour chaque projet dont `accountReach` vaut `partial` (lecture à règle « seulement mes éléments »,
portée type/objet) — hors `entire` (réel servi par les opérations), `guest` et `none` — le document `project`
(en-tête nom + part de méthode) part d’abord, puis les documents `item` des seuls objets lus par le compte
(`items.get` décidé objet par objet, règle évaluée sur les valeurs). Un projet en partie **sans objet lisible** ne
part pas : ni nom ni existence. Mémoire `sync_state.partial_copies:<nœud>` (empreinte du document entier, liée au
compte, effacée au `leave`) : l’inchangé n’est pas réémis ; la sortie de règle, la perte de `partial` et la
promotion `entire` émettent `withdraw`. Borne : après réunions et extrémités dans les 1000 copies ; non émis non
notés servis (réémis ensuite), retraits non émis gardés en mémoire. Arrivée : premier tirage après jonction ou
réalignement (l’état réduit ne les porte pas — règle B).

**Accès lecture des copies** (`access/reach.ts` `copyReadGranted` + `access/service.ts` `check`/`filterResult`) :
permission dérivée sur la liste positive `projects.get`, `projects.list`, `items.get`, `items.list`,
`items.availableTransitions`, `links.list`, `history.list` — cible **absente des tables réelles** (`unresolved`)
et détenue en copie (`stationCopies`, port du module `sync` ; jamais de lecture directe de `sync_copy_documents`).
Le réel prime (cible résolue jamais dérivée ; `copyProjectHeld`/`copyItemHeld` exigent l’absence réelle) ; jamais
une écriture ; une cible d’espace exige une copie détenue et le filtrage borne le rendu aux copies.

**Balayage des contenus gérés** (`sync-server/shared-contents.ts` `sweepCandidates` + `sweepContents`) : les couples
désignés par les lignes `managedFiles` entrent dans le domaine balayé, et les couples du magasin que l’appelant
soumet (orphelins de toute déclaration — dépôt suivi d’une op refusée, ligne gérée retirée). Un orphelin est
**marqué** à un passage (`sync_state.sweep_orphans`) et retiré au suivant — délai de grâce : le dépôt précède
l’opération qui le déclare ; une table `managedFiles` absente est sautée, jamais fautive.

**Essais** — `tests/integration/copies-partielles.test.ts` (nouveau, 2 essais, chaîne réelle poste → point → poste :
copies `project`+`item` des seuls objets de la règle `responsable = '@moi'`, lectures du poste accordées par la
copie, écritures `FORBIDDEN`, re-servi à mémoire d’un autre compte, remplacement et retraits à la sortie de règle,
promotion `entire` — copies retirées et réel distribué — , `guest`/`entire`/`none` sans copie, mémoire effacée au
`leave`, borne 1000 partagée) ; `tests/integration/acces-copies.test.ts` (nouveau, 6 essais : surface de lecture,
cibles inconnues/non détenues refusées, réel primant, écritures refusées, corrompu fail-closed, port absent —
comportement antérieur) ; `tests/integration/point-balayage.test.ts` (nouveau : géré gardé, orphelin marqué puis
retiré, redéclaration démarquée, marque morte jamais gardée).

**Vérifié** (worktree `k-retrait`, base `106959f6`) : `vitest run` — `copies-partielles` 2/2, `acces-copies` 6/6,
`point-balayage` 1/1 ; régressions : `copies-lecture`+`meetings-copies`+`link-ends-remise`+
`sync-retrait-declencheurs`+`sync-contenus-point` 68 réussis 1 ignoré ; `access`+`access-reach`+`sync-move-leave`+
`sync-pull-filtre`+`sync-portees-declarees`+`sync-portees-coordination` 37/37 ; `access-reach`+`sync-point`+
`access` (unit)+`sync`+`sync-replication`+`sync-realign`+`access-service-writes`+`sync-join-reduit` 67/67 ;
`migrations-frozen`+`sync-k14-contrat`+`sync-protocole-negocie`+`sync-etat-reduit` 82 réussis 1 ignoré.
`npm.cmd run typecheck` exit 0 ; `npm.cmd run lint:boundaries` conforme. **0 échec.**

**Limites** — point en boucle locale HTTP ; la copie partielle transporte les métadonnées d’objet, pas les contenus
de fichiers (les pièces jointes de la copie ne sont pas déposées au nom du compte restreint — à borner si le besoin
le demande) ; `history.list`/`links.list` n’ont rien à rendre d’une copie au-delà des lignes du poste (listes vides
tant que rien de réel n’y figure) ; le retrait d’une copie ne purge pas l’historique d’événements déjà reçu quand
le projet était lisible (même règle que le retrait ordinaire) ; pas d’écran (chantier U).

### 2026-10-09T19:55Z — K-L4.7b (reprise locale Devin) : canal des fichiers gérés sans blocage définitif de la synchronisation (D1–D3)

Arbitrage `docs/coordination/reponses/REP-20261009-1920-K-L4-7B.md` (moment B de L4.7, amende
`REP-20261009-0920` sur ce seul point) : l'attente « ordre gardé » n'est légitime que tant que le contenu
est **récupérable** ; définitivement absent (`404 unknown_content` ou `410` au point, rien au magasin ni au
chemin déclaré), il est **introuvable** — l'écriture est synchronisée sans son fichier, présentée, jamais
tenue.

**Reproduction d'abord** (code non corrigé, chaîne réelle poste → point → poste,
`tests/integration/sync-fichiers-introuvables.test.ts`, journal `l47b-repro-avant.log`) : les trois cas
se sont écartés exactement comme prévu —

```
T1 (D1) : bilan B « 1 opération(s) reçue(s) en attente de leur fichier (nouvel essai à la prochaine
          synchronisation). » à deux synchronisations de suite ; X jamais reçu (AssertionError : items vide).
T2 (D2) : orphelin marqué puis retiré au point (sweepContents : 0 puis 1, GET → 404) ; même bilan figé chez B.
T3 (D3) : bilan A « 0 opération(s) envoyée(s), …, 2 en attente du dépôt du contenu partagé » — rien n'est parti.
```

**Changement** (`src/backend/modules/sync/contents.ts`, `service.ts` — fichiers attribués, aucun autre `src` ;
contrats, protocole et point inchangés) :

- `ManagedFiles.deposit` couvre l'union : lignes gérées présentes **et** références des opérations en attente
  du titulaire (`opts.mine` = l'ensemble `mine` de la boucle d'envoi, passé par `service.ts`, pas de seconde
  requête ; projet = `params.projectId`, couples déjà arbitrés dédupliqués). Verdict par couple factorisé
  (`depositVerdict`) : `HEAD 200` → confirmé ; `404`/`410` + contenu local → `PUT` (traitement inchangé :
  `200` confirmé, `unknown_project` → `retryAfterPush` + en attente, refus → `tokenRefused` + en attente,
  autre → en attente) ; `404`/`410` **sans contenu local** → `cycle.filesMissing` (jamais `filesPending`) ;
  exception gardée : ligne héritée dont le fichier est présent au chemin déclaré d'empreinte différente → en
  attente (origine plausible, jamais écrasé).
- `blocksSend` : une référence de l'opération est dans `filesPending` — la condition `!this.has(ref)` est
  retirée (toute référence d'une opération en attente a désormais un verdict de `deposit`).
- `ensureForOp` : `GET` `404` avec l'en-tête `unknown_content`, ou `410` (`CONTENT_GONE_STATUS`) → la
  référence ne retient pas l'opération (`filesMissing`, rejeu tolérant : ligne écrite sans le fichier,
  `receive` la pose s'il arrive plus tard) ; jeton refusé, transport, `5xx`, autre statut ou corps non
  conforme → retenue inchangée (`filesPending`, ordre gardé).
- `ContentCycle` gagne `filesMissing: Set<string>` (`newContentCycle` l'initialise ; aucun contrat modifié) ;
  bilan du cycle, texte exact du REP : « `N` fichier(s) joint(s) introuvable(s) au point et sur ce poste :
  écriture(s) synchronisée(s) sans le fichier ».

**Essais** — `tests/integration/sync-fichiers-introuvables.test.ts` (T1–T3, nouveaux) et
`tests/unit/sync-fichiers-geres.test.ts` (T4, nouveau, `ManagedFiles` à requête simulée) ; littéral de cycle
de `meetings-attachments.test.ts` complété du champ `filesMissing` (aucune attente changée — aucun essai
existant n'exigeait l'ancien blocage).

```
Après correctif (l47b-apres.log, l47b-cibles.log, l47b-sync.log) :
T1 : B « 3 reçue(s) et appliquée(s), 1 fichier(s) joint(s) reçu(s). » — X reçu, aucune ligne de pièce jointe,
     aucun « en attente de leur fichier » ; contenu déposé au point (HEAD 200 pour (empreinte, Alpha)).
T2 : B « 3 reçue(s) et appliquée(s), 1 fichier(s) joint(s) introuvable(s) au point et sur ce poste :
     écriture(s) synchronisée(s) sans le fichier. » — rejeu tolérant, X reçu.
T3 : A « 2 opération(s) envoyée(s), …, 1 fichier(s) joint(s) introuvable(s)… » ; B même bilan, ligne sans
     fichier et X reçus.
T4 : ensureForOp 503/transport → retenue ; 404 unknown_content / 410 → filesMissing ; deposit HEAD 404 +
     local → PUT ; sans local → filesMissing ; 503 → filesPending ; héritée à empreinte différente →
     filesPending. 3/3.
```

**Vérifié** (worktree `k-retrait`, branche `devin/k-l4-7b`, base `e353539b`) : `npm.cmd run typecheck` exit 0 ;
`npm.cmd run lint:boundaries` conforme ; vitest ciblé — T1–T4 : 2 fichiers, 6/6 ; fichiers `sync-*` de
l'intégration (25) : 289 réussis, 24 ignorés, 0 échec ; `meetings*` (7), `collaboration-l7-preuve`,
`point-balayage`, `copies-partielles`, `copies-lecture`, `acces-copies`, `migrations-frozen` : 149 réussis,
1 ignoré, 0 échec ; `check-overlaps --chantier K` : **aucun chevauchement trouvé** (9 rappels `UC_PARTAGE`
et 6 informations `CH-49` préexistants). Pas de `verify` complet (assemblage, après fusion).

**Limites** — point en boucle locale HTTP ; référence d'opération sans `params.projectId` : non évaluée par
`deposit` (le point exige le couple), comportement d'envoi inchangé ; pas d'indicateur d'écran « pièce jointe
sans fichier » (limite consignée du REP → chantier U) ; `filesPending` n'est plus gardé par `!this.has(ref)` :
un contenu confirmé introuvable **après** le dépôt du cycle (retrait au point entre `deposit` et le tirage)
relève du `ensureForOp` des lecteurs, désormais non bloquant.

### 2026-10-09T22:20Z — K-L8a : délai de grâce du balayage en durée réelle (reprise locale Devin)

Lot L8a (chantier K, arbitrage `REP-20261009-2100-K-BALAYAGE-DUREE`) : le délai de grâce du balayage des
orphelins n'est plus « deux redémarrages » mais une **durée réelle** — un point qui tourne sans redémarrer
ne purgeait jamais, et deux redémarrages rapides purgeaient un dépôt de quelques secondes.

- **Marques horodatées** (`authority.ts`) : `sync_state.sweep_orphans` passe du tableau JSON de clés à
  `{"v":2,"orphans":{"<empreinte>\u0000<projet>":"<ISO 8601 UTC>"}}` — la valeur est la première observation.
  `sweepContents` retire un orphelin quand `maintenant − première observation ≥ délai` (expiration exacte
  retirée) ; les couples désignés par une ligne non active restent retirés sans délai (règle inchangée,
  `sweepCandidates`). Reprise de l'ancien format : chaque clé reçoit « maintenant » à la première lecture —
  le délai part de la migration. Valeur illisible : aucune marque, rien retiré. Une marque plus de cinq
  minutes dans le futur (horloge reculée) repart à maintenant : jamais de retrait prématuré. Un couple
  redevenu désigné est démarqué ; jamais de marque morte.
- **Délai** : 168 h par défaut ; `POS_SYNC_SWEEP_GRACE_HOURS` (entier 1–8760) lu au démarrage de l'autorité —
  valeur invalide : erreur lisible sur stderr, 168 h retenue, le point démarre (`readSweepGraceMs`).
- **Horloge et délai injectables** : 4ᵉ paramètre facultatif `{ now, graceMs }` de `PointAuthority` — les
  appels existants à deux ou trois arguments sont inchangés.
- **Passage horaire** (`main.ts`) : `setInterval(sweepContents, 3_600_000)` en mode autorité, `unref()` (la
  minuterie ne retient pas le processus), `clearInterval` à la fermeture du serveur ; une erreur est
  consignée, rien retiré.

**Essais** — `tests/integration/point-balayage-duree.test.ts` (nouveau, 9 essais : avant/à/après expiration,
plusieurs redémarrages avant expiration, passage périodique sans redémarrage, horloge reculée — délai
relancé, ancien format repris — gardé puis retiré après le délai, couple redevenu désigné démarqué, valeur
illisible sans retrait, `POS_SYNC_SWEEP_GRACE_HOURS` valide/absent/invalide, réglage invalide signalé sans
arrêter le point) ; `point-balayage.test.ts` et `sync-fichiers-introuvables.test.ts` adaptés à l'horloge et
au délai injectés (format de marques v2).

**Vérifié** (worktree `k-retrait`, branche `devin/k-limites`, base `f6574248`) : `npm.cmd run typecheck`
exit 0 ; `vitest run` `point-balayage` + `point-balayage-duree` + `sync-fichiers-introuvables` +
`sync-contenus-point` + `sync-point-magasin` : **57 réussis, 1 ignoré, 0 échec**.

**Limites** — le passage horaire n'est exercé qu'au travers de `sweepContents` (même méthode, même règle) ;
la minuterie elle-même n'a pas d'essai dédié (unref + clearInterval à la fermeture). Balayage et délai ne
concernent que les orphelins du magasin : le retrait immédiat des lignes non actives est inchangé.

### 2026-10-09T21:35Z — K-L8b : transport des fichiers gérés en flux et magasin du point v2 (reprise locale Devin)

Lot L8b (chantier K, arbitrage `REP-20261009-2100-K-TRANSPORT-FLUX`) : les contenus des fichiers gérés
(pièces jointes, `CONTENT_MAX_BYTES` = 128 Mio) ne sont plus jamais tenus entiers en mémoire, à aucun
maillon de la chaîne — ni au poste (envoi comme réception), ni au point (corps reçu, magasin, service).

- **Transport commun** (`core/providers/transport.ts`, ajout sans effet pour les appelants actuels) :
  `boundedFetch` accepte `bodyStream` (`ReadableStream<Uint8Array>` + `bodyLength` annoncé, `duplex:
  'half'` pour le `fetch` injecté) et une destination `sink` appelée morceau par morceau — borne
  `maxBytes` et délai inchangés, rien d'accumulé sur ces chemins ; sans `sink`, comportement d'avant.
- **Poste** (`modules/sync/service.ts`, `modules/sync/contents.ts`) : `deposit` envoie le fichier du
  magasin par `createReadStream` (longueur = taille de la référence) ; `writeRequestBody` écrit le flux
  au socket avec contre-pression dans les transports maison. Trois transports maison, jamais `fetch`
  pour un corps en flux (mesuré : le `fetch` du poste accumule un corps en flux **entier** avant
  l'envoi) — `plainLocalhostFetch` en clair (étendu aux littéraux de boucle `127.x`/`[::1]`, même règle
  `isLoopbackHost` que `checkPointEndpoint` ; `localhost` toujours par `127.0.0.1`), `pinnedFetch`
  https épinglé, `httpsFetch` https sans épinglage (validation TLS habituelle) — tous trois par
  `http`/`https.request`, corps écrit morceau par morceau avec contre-pression, réponse lue en flux.
  Réception (`ensureForOp`, `receive`) : la réponse est remise en flux à un `sink` qui écrit un
  temporaire en calculant empreinte et taille ; conforme ? `files.stage`, sinon temporaire retiré,
  rien rangé ; descripteur toujours fermé (succès, erreur, délai, abandon). Ni corps en flux ni
  réponse en flux ne sont rejoués : la reprise unique des requêtes idempotentes leur est refusée
  (`pointRequest`). Le corps `{ stream, size }` est reconnu structurellement ; un `Uint8Array`
  d'appel direct reste admis.
- **Serveur du point** (`sync-server/server.ts`) : `PUT /v1/contents/…` écrit le corps en flux dans un
  temporaire du dossier des contenus ; borne dépassée ? `413` (réponse écrite avant la destruction de la
  requête : le reste du corps est lu-ignoré puis la requête détruite — un `destroy` immédiat enverrait un
  RST qui perdrait le `413`) ; coupure ou erreur ? temporaire retiré, rien rangé. `GET` sert le fichier
  par flux avec `content-length` ; `HEAD` inchangé. Le code d'erreur reste en `x-pos-error`.
- **Autorité** (`sync-server/authority.ts`) : `content()` accepte `{ file, size }` (temporaire du serveur,
  suivi dès l'entrée — un refus précoce le retire aussi) ou `Uint8Array` d'appel direct (essais, rangé
  par temporaire) ; empreinte et taille calculées sur le fichier en flux (`ContentStore.fileDigest`).
  `ContentReply.file`/`size` : octets servis depuis le fichier ; `bytes` reste admis.
- **Magasin v2** (`sync-server/contents.ts`, `user_version` 2) : métadonnées seules en SQLite (table
  `contents` sans `data`) ; octets en fichiers nommés par l'empreinte validée dans
  `<dossier du point>/contenus-du-point/`, **hors de l'espace** — jamais dans l'état initial ni dans les
  sauvegardes. Rangé par temporaire exclusif (`wx`) puis renommage atomique ; dédoublonné entre projets ;
  dernier couple retiré : fichier réécrit de zéros puis supprimé (au mieux, comme `secure_delete`).
  Migration 1 → 2 à l'ouverture : chaque BLOB vers son fichier (un à la fois, temporaire + renommage),
  table reconstruite en transaction, `user_version = 2`, `VACUUM` ; reprise sûre (fichier déjà écrit et
  complet sauté, table basculée non reconstruite). Version plus récente : refusée inchangée. Temporaires
  `.tmp-*` laissés : retirés à l'ouverture.
- **Compatibilité transport** (`modules/extensions/network.ts`, annoncée à fichier hors périmètre du REP,
  nécessitée par l'élargissement du type `body` du transport partagé) : `content-length` n'est calculé
  que pour les corps `string`/`Uint8Array` ; un `ReadableStream` est écrit morceau par morceau à la
  requête HTTPS (contre-pression). Comportement inchangé pour les appelants existants.

**Essais** — nouveaux : `tests/integration/sync-flux.test.ts` (7 : envois successifs réels + GET en flux
avec `content-length` + dossier des contenus absent de l'état initial servi et d'une sauvegarde de
l'espace du point ; coupure pendant l'envoi réel — contenu en attente, renvoyé au cycle suivant, rien
laissé au point ; coupure brute du socket ; `413` borne réelle et taille annoncée ; `400 sha_mismatch` ;
erreur de lecture du flux poste ; réception altérée — rien rangé, aucun temporaire `pos-managed-*` ni
descripteur laissé) ; `sync-point-magasin.test.ts` +3 (nouvelle installation v2 sans `data`, dédoublonné
et effacé ; migration réelle v1 → v2 — octets à l'identique, deux projets dédoublonnés, remises gardées ;
reprise après interruption — fichiers sautés, table basculée reprise, temporaires retirés) ;
`sync-flux-memoire.test.ts` (harnais 1 Kio/10 Mio/99 Mio, borne `arrayBuffers` 64 Mio — échoue sur
l'ancien code : ~88 Mio à 10 Mio, ~400 Mio à 99 Mio). Modifiés : `meetings-attachments.test.ts` (corps
PUT en flux lu, réponse GET par `file`), `sync-fichiers-geres.test.ts` (taille du corps en flux),
`sync-contents.test.ts` et `sync-contenus-point.test.ts` (altération simulée via le fichier
`contenus-du-point/<empreinte>` — plus de colonne `data`), `sync-point-magasin.test.ts` (bornes de
version 2 → 3), `sync-point.test.ts` et `sync-review-m2r2.test.ts` (littéraux de boucle acceptés par
`plainLocalhostTarget`).

**Mesures mémoire** (harnais `sync-flux-memoire.test.ts`, chaîne réelle, point en processus enfant,
gc mineur forcé avant chaque relevé des trois mesures) : `arrayBuffers` au pic, avant → après —
envoi 99 Mio : ~396 → 10,7 Mio ; réception 99 Mio : ~410 → 53,6 Mio ; point 99 Mio : ~297 → 3,5 Mio
(1,6 Mio à 1 Kio, 2,4 Mio à 10 Mio : plat). La consommation ne croît plus avec la taille du fichier.
Correction du transport en cours de lot : `viaFor` n'envoie plus jamais un corps en flux au `fetch`
du poste (il l'accumulait entier — réception 99 Mio ~203 Mio, envoi ~99 Mio) — `httpsFetch` ajouté
et `plainLocalhostTarget` étendu aux littéraux de boucle ; le pic du point sans gc forcé affichait
~68 Mio de tampons morts non repris, d'où `--expose-gc` dans l'enveloppe.

**Limites** — une extrémité qui ne terminerait jamais son corps est lue-ignorée indéfiniment après le
`413` (la destruction n'intervient qu'une fois le corps lu entier, pour que le `413` arrive) ; reprise
partielle non prévue (protocole : renvoi entier après `HEAD`) ; les contenus partagés restent bornés en
mémoire (4 Mio, hors lot, consigné) ; effacement de fichier au mieux, non garanti (SSD, journalisé) ;
`httpsFetch` sans épinglage couvert par les essais uniquement via `viaFor` (les points réels des essais
sont en boucle locale ; le chemin épinglé est couvert sous Linux par `sync-epinglage`).
