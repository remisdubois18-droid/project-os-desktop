# Collaboration d'équipe — comptes, rôles, partage, synchronisation, hors ligne, conflits (R-01, R-03)

Tenu par la coordination. Créé le 2026-09-27. **Rien de ce document n'est implémenté.** Il sépare le besoin confirmé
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
- **À préciser par le propriétaire** : la matrice exacte des rôles et des droits (R-21) ; qui exploite un hébergement
  cloud et quelles exigences s'appliquent aux données (R-22).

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

## 4. Comptes, rôles et droits (proposition, matrice à confirmer : R-21)

- **Mode individuel** : pas de compte ni d'annuaire (UC-36 : « le mode local individuel n'exige pas un annuaire »).
- **Espace d'équipe** : comptes gérés par l'espace (invitation par un administrateur de l'espace) ; authentification
  par le point de synchronisation (mot de passe, puis fournisseur d'identité externe en option, sans obligation).
- **Rôles proposés** (exemples génériques, modifiables) : administrateur de l'espace, responsable de méthode, chef de
  projet, contributeur, lecteur. Droits par opération (lire, créer, modifier, valider un jalon ou un document, publier
  une méthode, administrer, gérer les extensions) et par périmètre (espace, projet). Les rôles déclarés par une
  méthode (UC-09) se rattachent à des membres du projet.
- **Contrôle** : vérifié par le point de synchronisation (autorité) et localement (retour immédiat, travail hors
  ligne). Une opération faite hors ligne sans le droit requis est refusée à la synchronisation, conservée et présentée
  (jamais perdue en silence).
- **Hors ligne** : le poste garde une preuve d'appartenance et une copie des droits, valables jusqu'à la prochaine
  synchronisation ; un droit retiré s'applique à la reconnexion.
- **Journal** : chaque opération porte le compte et le poste ; l'historique reste en ajout seul.

## 5. Synchronisation et travail hors ligne (proposition)

- **Journal d'opérations** : chaque modification locale devient une opération (entité, champs changés, révision de
  base, compte, poste, horodatage logique hybride). L'historique actuel en est proche ; il serait formalisé comme
  journal de réplication.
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

**Du propriétaire** : R-21 (matrice exacte des rôles et des droits) ; R-22 (hébergement cloud : qui l'exploite,
exigences de localisation, de sécurité et de conservation des données ; conditions pour qu'il ne crée pas de
dépendance à un abonnement). R-29 (qui accorde les permissions d'une extension) dépend aussi des rôles.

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
| C2 — Droits appliqués | Contrôle des droits dans l'API interne pour un compte courant ; écrans de gestion des membres et des rôles ; journal par compte | C1 ; matrice R-21 (une matrice proposée, configurable, peut servir en attendant) | Un utilisateur n'accède qu'aux opérations autorisées (UC-36) ; tests d'intégration par rôle |
| C3 — Point de synchronisation | Serveur (même logiciel pour le local et le cloud), réplication, hors ligne, reprise | C1 | Deux instances de l'application et un serveur en test automatisé : modifications croisées, coupure réseau, reprise |
| C4 — Conflits | Détection, écran d'arbitrage, traçabilité | C3 | Scénarios du tableau de la section 6, testés |
| C5 — Fichiers | Documents et pièces synchronisés par empreinte | C3 | Document modifié sur un poste retrouvé sur l'autre, versions conservées |
| C6 — Hébergements | Point de synchronisation local installable ; déploiement cloud ; documentation d'exploitation, sauvegardes serveur | C3 ; R-22 pour le cloud | Recette réelle : deux PC Windows et un serveur local ; puis un déploiement cloud |
| C7 — Promotion et migration | Espace individuel promu espace d'équipe ; changement de point de synchronisation | C3, C6 | Aucune donnée perdue, historique conservé |

**Relance nécessaire** : un chantier « Collaboration » (C1 à C5), puis un chantier « Hébergements » (C6, C7) ; C1 peut
commencer sans attendre R-21 et R-22. Aucun de ces lots n'est commencé au 2026-09-27.
