# Extensions qui exécutent du code — architecture et plan de vérification de sécurité (R-17)

Tenu par la coordination. Créé le 2026-09-27. Source : `docs/coordination/reponses/REP-20260927-2206-R-17.md`.
**Rien de ce document n'est implémenté.** La conception est une recommandation de la coordination ; les choix
techniques restent réversibles tant qu'ils ne sont pas consignés en ADR.

## 1. Besoin confirmé par le propriétaire

- L'application cible **autorise des extensions qui exécutent du code**, à condition **d'isoler l'exécution** et de
  **demander explicitement les permissions** nécessaires.
- **Aucune extension n'obtient silencieusement accès aux fichiers, au réseau ou aux données.**
- Préparer l'architecture et un **plan de vérification de sécurité**.
- **À préciser** : qui accorde une permission (chaque utilisateur, un administrateur de l'espace), et si une signature
  d'éditeur est exigée ou seulement affichée (R-29, lié aux rôles de R-21).

## 2. État actuel du code (vérifié le 2026-09-27)

- Extensions **déclaratives** seulement (UC-38, chantier I) : méthodes et modèles de documents, inspectés avant
  installation, versions immuables, désinstallation sans retrait de données.
- Le manifeste a un champ `permissions` ; **toute permission demandée est un constat bloquant** (« cette version du
  logiciel n'accorde aucune permission aux extensions »). Aucun code d'extension n'est exécuté.
- Contenu actif d'un modèle (macros, objets incorporés, liens externes) : jamais exécuté, détecté, import sur
  confirmation explicite (EC-31).
- Interface Electron durcie : isolation de contexte, bac à sable du moteur de rendu, pas d'intégration Node, origine
  contrôlée des appels (`docs/ARCHITECTURE.md`, section 7).

## 3. Architecture proposée

- **Processus isolé par extension** : le code s'exécute hors du processus principal et hors de l'interface, dans un
  processus dédié sans accès Node direct (par exemple un processus utilitaire en bac à sable ou un isolat JavaScript
  sans API système), démarré à la demande, arrêtable à tout moment, avec limites de mémoire et de durée.
- **Aucune API ambiante** : l'extension n'a ni système de fichiers, ni réseau, ni base de données, ni accès aux autres
  extensions. Tout passe par un **courtier de capacités** du processus principal, qui vérifie chaque appel contre les
  permissions accordées.
- **Permissions déclarées et accordées** : le manifeste déclare des permissions précises ; l'utilisateur (ou
  l'administrateur, selon R-29) les accorde explicitement à l'installation et peut les retirer. Une permission non
  accordée fait échouer l'appel, avec un message.
- **Catalogue proposé de permissions** (portées étroites, chaque accès tracé) :
  - lecture de données : un type d'objet d'un projet choisi, ou d'un espace ;
  - écriture de données : **uniquement par propositions** soumises à validation humaine (D-08, ADR-0005), jamais
    d'écriture directe dans l'état officiel ;
  - fichiers : un fichier ou un dossier choisi par l'utilisateur dans un dialogue, jamais un chemin libre ;
  - réseau : liste d'hôtes déclarés, affichée à l'utilisateur ;
  - interface : panneau, action de menu, encart de tableau de bord ;
  - planification : exécution périodique déclarée.
- **Traçabilité** : chaque appel au courtier est inscrit au journal (extension, permission, cible) ; un tableau
  « Activité des extensions » les présente.
- **Désactivation immédiate** : couper une extension arrête son processus et retire ses capacités ; aucune donnée
  n'est retirée.
- **Signature** : affichage de l'éditeur et de l'empreinte ; exigence d'une signature à préciser (R-29).

## 4. Plan de vérification de sécurité

| Vérification | Méthode | Critère |
|---|---|---|
| Aucune API ambiante | Extensions de test qui tentent : lecture d'un fichier, ouverture d'une connexion réseau, lecture de la base, `require` d'un module Node, accès à l'interface | Chaque tentative échoue ; aucune donnée ne sort ; tentative tracée |
| Permissions non accordées | Appels au courtier sans la permission, avec une permission retirée, avec une portée voisine (autre projet, autre hôte) | Refus explicite, rien d'exécuté |
| Écriture | Tentative d'écriture directe dans l'état officiel | Impossible ; seule une proposition est créée, à valider |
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
| X1 | ADR du bac à sable et du courtier ; catalogue de permissions ; format de manifeste étendu (additif) | Ce document |
| X2 | Processus isolé et courtier, lecture de données seulement, journal des appels | X1 |
| X3 | Propositions, fichiers choisis, réseau déclaré, interface | X2 ; R-29 pour l'octroi |
| X4 | Plan de vérification de sécurité exécuté, revue indépendante | X3 |

**Relance nécessaire** : un chantier « Extensions exécutables » (reprise du périmètre UC-38, chantier I clos). Aucun de
ces lots n'est commencé au 2026-09-27 ; la règle actuelle (toute permission bloquante) reste en vigueur jusqu'à X2.
