# Collaboration d'équipe — comptes, rôles, partage, synchronisation, hors ligne, conflits (R-01, R-03)

Tenu par la coordination. Créé le 2026-09-27, mis à jour le 2026-09-28 (R-21, `reponses/REP-20260928-0615-R-21.md`). **Rien de ce document n'est implémenté.** Il sépare le besoin confirmé
par le propriétaire (section 1), l'état vérifié du code (section 2), la conception proposée (sections 3 à 6), les
décisions encore ouvertes (section 7) et le plan de livraison proposé (section 8). La conception est une
**recommandation de la coordination** : elle ne devient une décision que sur la réponse du propriétaire, et ses choix
techniques restent réversibles tant qu'ils ne sont pas consignés en ADR.

Sources : `docs/coordination/reponses/REP-20260927-2150-R-01.md`, `REP-20260927-2150-R-03.md`,
`REP-20260927-2200-R-03.md`, `REP-20260927-2203-R-03.md` ; registre `docs/coordination/REGISTRE_DECISIONS.md`.

## 1. Besoin confirmé par le propriétaire

- **Application finie avant diffusion, avec droits d'équipe** (R-01) : le pilote individuel n'est pas le périmètre
  cible.
- **Comptes et rôles** (R-03) ; droits d'équipe conçus **sans imposer un serveur par défaut**.
- **Même espace depuis plusieurs ordinateurs** : les membres d'une équipe travaillent sur le même espace depuis leurs
  postes. Le verrou actuel (un utilisateur par espace sur un poste) ne répond pas à la cible.
- **Choix de l'hébergement** : le produit offre le choix entre un **hébergement local de l'équipe** et un
  **hébergement cloud** ; **aucun des deux n'est obligatoire**.
- **Principes déjà exprimés, conservés sauf indication contraire du propriétaire** : autonomie hors ligne ; aucune
  dépendance obligatoire à un abonnement ; aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les
  fonctions essentielles (un usage individuel sans serveur reste possible).
- **Rôles et permissions (R-21, confirmé le 2026-09-28)** : « prévoir toutes les possibilités » — rôles et permissions
  personnalisables, **aucune liste fermée de rôles imposée** ; catalogue de toutes les capacités, portées espace,
  projet et objet, règles explicites ; préréglages modifiables (administrateur, responsable de projet, contributeur,
  valideur, observateur) proposés **seulement comme aide** ; un nouveau module ajoute ses permissions au catalogue ;
  **refus par défaut** ; contrôle effectif par l'autorité et localement ; audit ; aperçu des permissions effectives ;
  ce besoin ne signifie pas accorder tous les droits à chacun.
- **Précisé le 2026-09-28 (R-22)** : le choix de l'hébergement appartient à la personne ou à l'équipe utilisatrice :
  **local ou cloud** et, pour le cloud, son **exploitant** ; **aucun** fournisseur, **aucune** infrastructure payante ni
  **aucun** abonnement imposés pour les fonctions essentielles ; la configuration rend compréhensibles les conséquences
  du choix sur la **localisation**, la **sécurité** et la **conservation** des données ; architecture **extensible**,
  **sans promettre la compatibilité** avec un hébergeur qui n'a pas été testé.

## 2. État actuel du code (vérifié le 2026-09-27, version de travail 0.6.0)

- Un espace est un dossier local (base SQLite, fichiers, manifeste). Un verrou d'ouverture le réserve à un poste à la
  fois ; un verrou laissé par un autre poste se reprend sur confirmation explicite, inscrite au journal (EC-24) ; un
  dossier réseau est signalé, sans garantie de partage simultané.
- Identité : un nom saisi sur le poste, utilisé par l'historique. **Aucun compte, aucun rôle, aucun contrôle d'accès.**
- Éléments déjà utiles à la synchronisation : identifiants UUID v7 (ADR-0006), révision (`rev`) de chaque entité avec
  contrôle de concurrence (`CONFLICT` sur révision périmée), historique en ajout seul avec auteur, date et valeurs avant
  et après (ADR-0005), provenance des objets, versions de méthodes immuables, versions de documents en ajout seul.
- Aucun serveur, aucun protocole de synchronisation, aucune résolution de conflit entre postes.

## 3. Principe proposé : copie locale complète et point de synchronisation au choix

- **Chaque poste garde une copie complète de l'espace** (la base SQLite actuelle) et travaille **hors ligne** comme
  aujourd'hui.
- Un **espace d'équipe** se synchronise par un **point de synchronisation** : le même logiciel serveur, déployé soit
  **chez l'équipe** (poste dédié, serveur ou NAS du réseau local), soit **dans un cloud** (conteneur standard, sans
  fournisseur imposé). Même protocole, mêmes garanties ; le choix se fait à la création ou à la promotion de
  l'espace, et peut changer (migration d'un point à l'autre).
- **Un espace individuel reste sans serveur** : rien ne change pour un usage seul. Un espace individuel peut être
  **promu** espace d'équipe (envoi de sa copie au point de synchronisation).
- **Écarté** : partager le fichier SQLite sur un dossier réseau (verrouillage et corruption possibles ; déjà signalé
  par EC-24). Le dossier réseau reste utilisable par une personne à la fois.

### 3.1 Choix de l'hébergement (R-22 ; proposition réversible de la coordination)

- **Aucun service géré par l'éditeur n'est requis.** Le point de synchronisation est un logiciel que l'équipe installe
  où elle le décide : un poste, un serveur ou un NAS du réseau local, ou chez un exploitant cloud qu'elle choisit
  (conteneur ou programme standard, sans service propre à un fournisseur). Le mode individuel reste sans serveur.
- **Profils d'hébergement décrits par leurs faits**, présentés avant le choix et consultables ensuite : où sont les
  données (pays ou lieu déclaré par l'équipe) ; qui les exploite ; chiffrement en transit et au repos ; sauvegardes et
  conservation chez l'hébergeur ; ce qui se passe si l'hébergement disparaît (chaque poste garde une copie complète,
  l'espace reste lisible et peut être déplacé). L'application affiche ce qu'elle sait ; ce qui dépend de l'exploitant
  est présenté comme une information à vérifier par l'équipe, jamais comme une garantie.
- **États d'un hébergement**, comme pour les connecteurs (R-26) : « conçu » ; « testé » (test automatisé du dépôt, sur
  une installation locale ou simulée) ; « vérifié » (recette consignée). Un hébergeur ou un type d'installation non
  testé n'est jamais présenté comme compatible.
- **Passage explicite et réversible** : création ou promotion d'un espace d'équipe, puis changement de point de
  synchronisation (C7) sans perte de données ni d'historique.
- **Extensibilité** : le protocole et le logiciel serveur sont les mêmes partout ; un nouveau mode d'installation
  s'ajoute par sa documentation et ses tests, sans modifier le noyau.

## 4. Comptes, rôles et permissions (besoin confirmé R-21 ; modèle technique proposé, réversible)

- **Mode individuel** : pas de compte ni d'annuaire (UC-36 : « le mode local individuel n'exige pas un annuaire ») ;
  le propriétaire de l'espace a toutes les capacités de son espace.
- **Espace d'équipe** : comptes gérés par l'espace (invitation par un compte qui en a la capacité) ; authentification
  par le point de synchronisation (mot de passe, puis fournisseur d'identité externe en option, sans obligation).
- **Catalogue des capacités** (RC-03) : une capacité = une méthode d'API (ex. `items.create`, `items.transition`,
  `phases.decide`, `documents.validate`, `methods.publish`, `backup.create`, `extensions.install`, `connectors.sync`,
  `access.*`) ; le catalogue consultable est **déduit automatiquement** de toutes les méthodes de `API_PARAM_SCHEMAS`.
  Un nouveau module ajoute ainsi ses permissions au catalogue sans modifier le cœur ni déclarer quoi que ce soit
  ailleurs. Les **précisions** (libellé, nature, résolution de la portée, groupes, méthodes toujours permises) sont
  tenues en un seul endroit, `src/core/access/**` (chantier K). Une méthode sans précision relève de la **règle par
  défaut** : portée « espace », traitée comme une écriture, accordée seulement par une permission explicite ; jamais
  permise par défaut en mode équipe.
- **Permission** = capacité × **portée** (espace ; projet ; type d'objet ; objet) × **règle explicite** facultative
  (condition sur l'objet, par exemple « dont je suis responsable » ou « état = brouillon », exprimée avec le langage de
  conditions des méthodes).
- **Rôle** = ensemble nommé de permissions, **créé, modifié ou supprimé par l'utilisateur** ; aucun rôle n'est
  obligatoire. **Préréglages** (aide seulement, copiés puis modifiables) : administrateur, responsable de projet,
  contributeur, valideur, observateur. Les rôles déclarés par une méthode (UC-09) peuvent être associés à des rôles
  de l'espace.
- **Attribution** : un rôle est attribué à un compte pour une portée (espace ou projet). **Permissions effectives** =
  union des attributions ; **refus par défaut** ; aucune permission implicite ni héritée sans règle écrite ; un
  **aperçu des permissions effectives** d'un compte (et « pourquoi » : quelle attribution) est affiché.
- **Contrôle effectif** : dans l'API interne unique, avant toute écriture ou lecture protégée, **localement** (retour
  immédiat, hors ligne) et par l'**autorité** (point de synchronisation) à la réception ; les écritures d'un
  connecteur, d'une extension ou d'un import passent par les mêmes contrôles, avec le compte qui les a configurées.
- **Référence** : aide-mémoire OWASP sur l'autorisation (refus par défaut, moindre privilège, contrôle à chaque
  requête côté autorité, journalisation), cité dans le rapport R-21.
- **Contrôle** : vérifié par le point de synchronisation (autorité) et localement (retour immédiat, travail hors
  ligne). Une opération faite hors ligne sans le droit requis est refusée à la synchronisation, conservée et présentée
  (jamais perdue en silence).
- **Hors ligne** : le poste garde une preuve d'appartenance et une copie des droits, valables jusqu'à la prochaine
  synchronisation ; un droit retiré s'applique à la reconnexion.
- **Journal et audit** : chaque opération porte le compte et le poste ; l'historique reste en ajout seul ; chaque
  changement de rôle, de permission ou d'attribution est tracé ; les refus d'accès sont journalisés.

## 5. Synchronisation et travail hors ligne (proposition)

- **Journal d'opérations** : chaque modification locale devient une opération. **Forme retenue** (ADR-0012, réponse
  K-9, mise à jour du 2026-09-29) : l'**appel d'API validé** (méthode, paramètres validés, identifiants créés dans
  l'ordre, révision de base, compte, horodatage logique hybride), capté dans la transaction de `record()` par le
  contrat de capture pré-câblé par la coordination (D3-2 du moment A des missions 3), puis **rejoué par le dispatcher
  sous le compte auteur** sur le point et sur chaque poste (mêmes contrôles d'accès et conditions de workflow). La forme
  « entité et champs changés » (jeux de modifications SQLite) est écartée comme mécanisme d'échange : elle contourne les
  transitions et le contrôle d'accès.
- **Envoi et réception** : le poste envoie ses opérations dès qu'il est connecté et reçoit celles des autres ; le point
  de synchronisation les ordonne, contrôle les droits et conserve le journal de référence.
- **Fichiers** (documents, pièces) : synchronisés à part, par empreinte de contenu (SHA-256) ; une version de document
  reste en ajout seul.
- **Méthodes** : versions immuables ; la publication d'une version exige la connexion au point de synchronisation
  (sinon deux postes pourraient publier deux versions de même numéro).
- **Sauvegardes** : celles de chaque poste restent possibles ; le point de synchronisation a les siennes.

## 6. Conflits (proposition)

| Situation | Traitement proposé |
|---|---|
| Deux postes modifient des champs différents d'un même objet | Fusion automatique, tracée |
| Deux postes modifient le même champ | Conflit enregistré et présenté ; arbitrage humain (même principe que les connecteurs) ; les deux valeurs restent dans l'historique |
| Transition de workflow devenue invalide (autre transition entre-temps, condition non remplie) | Transition refusée à la synchronisation, présentée avec sa cause ; rien n'est perdu |
| Suppression d'un côté, modification de l'autre | Conflit présenté (suppression logique, restauration possible) |
| Références lisibles (A-12) créées hors ligne sur deux postes | Référence provisoire hors ligne, numéro définitif attribué à la synchronisation (décision technique ouverte) |
| Deux nouvelles versions d'un même document | Deux versions conservées, divergence signalée (UC-28) |
| Droit retiré pendant un travail hors ligne | Opérations refusées, conservées et présentées |

## 7. Décisions encore ouvertes

**Du propriétaire** : aucune. R-22 est répondue le 2026-09-28 (section 1 ; proposition de conception : section 3.1).
R-21 est répondue le 2026-09-28 (section 4) ; R-29 est décidée (délégation, `EXTENSIONS_CODE.md` §3.2) et s'appuie sur ces rôles.

**Techniques (coordination, réversibles, à consigner en ADR avant le lot concerné)** :
- protocole : journal d'opérations maison avec horodatage logique hybride, ou bibliothèque de réplication éprouvée
  (licences à évaluer avant adoption) ;
- technologie et stockage du point de synchronisation (même noyau TypeScript ; base SQLite ou serveur de base de
  données) ; transport (HTTPS, canal de notification) ;
- authentification et renouvellement des preuves d'appartenance hors ligne ;
- numérotation des références créées hors ligne ;
- chiffrement de la copie locale et des sauvegardes ;
- empaquetage du point de synchronisation local (service Windows, conteneur) et du déploiement cloud (conteneur
  standard, sans fournisseur imposé) ;
- promotion d'un espace individuel et migration d'un point de synchronisation à l'autre.

## 8. Plan de livraison proposé (ordre de dépendance, sans date)

| Lot | Contenu | Précondition | Vérification attendue |
|---|---|---|---|
| C1 — Contrats | Comptes, rôles, permissions, journal d'opérations, ADR de synchronisation | Ce document | Contrats relus ; tests unitaires des règles de droits |
| C2 — Droits appliqués | Contrôle des permissions dans l'API interne pour un compte courant (refus par défaut) ; écrans des membres, des rôles personnalisables, des préréglages et des permissions effectives ; audit | C1 (R-21 répondue) | Un utilisateur n'accède qu'aux opérations autorisées (UC-36) ; tests d'intégration : refus par défaut, portées, règles, rôle personnalisé, aperçu |
| C3 — Point de synchronisation | Serveur (même logiciel pour le local et le cloud), réplication, hors ligne, reprise | C1 | Deux instances de l'application et un serveur en test automatisé : modifications croisées, coupure réseau, reprise |
| C4 — Conflits | Détection, écran d'arbitrage, traçabilité | C3 | Scénarios du tableau de la section 6, testés |
| C5 — Fichiers | Documents et pièces synchronisés par empreinte | C3 | Document modifié sur un poste retrouvé sur l'autre, versions conservées |
| C6 — Hébergements | Point de synchronisation local installable ; installation chez un exploitant cloud choisi par l'équipe ; profils d'hébergement et écran des conséquences (section 3.1) ; documentation d'exploitation, sauvegardes serveur | C3 (R-22 répondue) | Recette réelle : deux PC Windows et un serveur local ; puis une installation cloud chez un exploitant choisi pour la recette ; un hébergeur n'est dit « vérifié » qu'après sa recette |
| C7 — Promotion et migration | Espace individuel promu espace d'équipe ; changement de point de synchronisation | C3, C6 | Aucune donnée perdue, historique conservé |

**Relance nécessaire** : un chantier « Collaboration » (C1 à C5), puis un chantier « Hébergements » (C6, C7 ;
hébergement et exploitant au choix de l'équipe, R-22). Aucun de ces lots n'est commencé au 2026-09-28.
