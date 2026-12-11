# Consignes communes — Project OS Desktop

Lis `README.md`, `docs/PRODUCT_VISION.md`, `docs/DECISIONS.md`, `docs/USE_CASES.md`, `docs/ARCHITECTURE_GUARDRAILS.md` et `docs/DELIVERY_PLAN.md` avant une décision d'architecture ou un développement.

## Vérité et traçabilité

- Ce dépôt est un référentiel de conception **sans code applicatif initial**. Inspecte l'état réel avant d'affirmer qu'une fonction existe.
- Sépare dans tes rapports : décision confirmée, hypothèse, proposition, résultat vérifié, point ouvert.
- Le catalogue UC-01 à UC-42 est le périmètre cible, pas la preuve que tout doit être construit dans une seule session.
- N'invente pas de règle métier Exempleville à partir d'une ancienne archive. La méthodologie Exempleville est un pack facultatif, jamais une règle codée dans le noyau.
- Consigne métier historique connue : `Expression_Besoin` a été retiré comme livrable autonome et son contenu utile a été absorbé par la Note de cadrage. Ne le réintroduis pas sans décision explicite.

## Construction

- Un chantier = une conversation (décision D-292 du propriétaire) : chaque chantier ou tranche qui produit du code est mené dans sa propre session, lancée par la coordination depuis une consigne versionnée ; la conversation de la coordination cadre, inscrit, relit, intègre et vérifie, sans implémenter elle-même les tranches.
- Favorise des tranches fonctionnelles exécutables, persistantes et testées.
- Stabilise les contrats partagés avant de déléguer des modules dépendants. Un seul responsable modifie un contrat à la fois.
- Chaque chantier parallèle possède des fichiers et interfaces attribués. Travaille sur une branche isolée et intègre régulièrement.
- Avant de lancer, d'élargir ou d'intégrer un chantier, applique la procédure de contrôle des chevauchements (`docs/chantiers/controle/PROCEDURE.md`) ; chaque fonction a un seul responsable, inscrit au registre (`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`) ; cherche aussi dans les branches non intégrées avant d'affirmer qu'une fonction manque. (Décision CTRL-5 du propriétaire, 2026-09-27.)
- Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle IA pour les fonctions essentielles.
- Évalue les composants open source et leurs licences avant adoption ; ne présume pas qu'un projet gratuit est librement redistribuable.
- N'exécute pas une validation officielle ou une décision métier à la place d'un humain.
- Exécute réellement les vérifications. Une maquette, un écran seul ou un test simulé ne clôt pas un cas d'usage.

## Restitution

Pour chaque tranche, indique les UC couverts, les fichiers modifiés, la commande ou le parcours de vérification exécuté, les résultats, les limites et les décisions encore ouvertes. Mets à jour la documentation si l'architecture ou le statut change. N'annonce jamais « terminé » sans preuve d'intégration sur le produit assemblé.



## Règle d'adaptation du modèle et de l'effort — toutes les sessions Claude Code

Principe : l'exigence de qualité est maximale sur toutes les tâches. La qualité vient d'abord des vérifications, ensuite du bon modèle au bon endroit. Plus une erreur est difficile à rattraper, plus le modèle et l'effort montent : réfléchir fort en amont, exécuter plus léger en aval.

Avant chaque tâche, choisir le niveau selon la grille ci-dessous, jamais « au jugé », et l'annoncer en une ligne avec sa justification.

### 1. Les quatre niveaux

NIVEAU 0 : MÉCANIQUE
- Modèle : Haiku, effort bas
- Pour : recherche dans le code, exploration, lecture de fichiers, inventaire, mise en forme automatique. Réservé aux sous-agents, jamais pour écrire du code métier.

NIVEAU 1 : ROUTINE
- Modèle : Sonnet, effort bas (moyen en cas de léger doute)
- Pour : une tâche courte, bien délimitée, facile à vérifier et à annuler. Changer un texte ou un libellé, ajuster la mise en page d'un écran, renommer, corriger une coquille, ajouter un champ simple sans effet sur le reste, écrire un test simple, mettre à jour la documentation.

NIVEAU 2 : PAR DÉFAUT
- Modèle : Opus, effort moyen
- Pour : toute tâche de développement qui ne relève clairement ni du niveau 1 ni du niveau 3. Nouvelle fonctionnalité, nouveau module, bogue qui demande de comprendre plusieurs fichiers, modification touchant des données ou des règles métier.

NIVEAU 3 : EXCEPTION (avec parcimonie, toujours signalé explicitement)
- Modèle : Fable, effort moyen à élevé
- Uniquement dans ces cas :
  a) un bogue qui a déjà résisté à deux tentatives au niveau 2 ;
  b) une refonte de module ou un changement de structure des données ;
  c) un choix d'architecture difficile à défaire ensuite.
- Exception : pour la sécurité, les droits d'accès, l'authentification et les données personnelles, utiliser Opus effort élevé plutôt que Fable (Fable porte des garde-fous renforcés en cybersécurité qui peuvent bloquer ou faire basculer la session sur un autre modèle).
- Si Fable n'est pas disponible : Opus effort élevé.

### 2. Comment décider

Pour chaque tâche, cinq questions :
1. Combien de fichiers ou de modules sont touchés ? (un seul → plutôt niveau 1)
2. L'erreur serait-elle facile à repérer et à annuler ? (oui → plutôt niveau 1)
3. La tâche demande-t-elle de comprendre des règles métier ou un enchaînement de plusieurs étapes ? (oui → niveau 2 au minimum)
4. Y a-t-il un risque pour les données, la sécurité ou la cohérence d'ensemble ? (oui → niveau 2 au minimum, effort élevé si le risque est sérieux)
5. Un premier essai a-t-il déjà échoué ? (oui → monter d'un niveau)

Règles :
- Doute entre deux niveaux : prendre le plus élevé si la tâche touche aux données ou à la sécurité, le plus bas pour tout le reste.
- Ne jamais passer au niveau 3 par réflexe ou par confort : il doit correspondre à l'un des cas a) à c).
- Si une tâche de niveau 1 échoue ou donne un résultat douteux, la refaire au niveau 2 sans insister.
- Tâche trop grosse pour un seul niveau : la découper. La partie délicate au niveau 2 ou 3, les parties mécaniques aux niveaux 0 ou 1.
- Ne jamais utiliser l'effort « max » sans demande explicite.

### 3. Appliquer le niveau

- Une session ne peut pas changer son propre modèle. Dans une session classique : déléguer les sous-tâches à des sous-agents en leur donnant le modèle du niveau ; si la tâche principale demande plus que le modèle ou l'effort de la session, le signaler et proposer `/model` ou `/effort` avant de continuer.
- Dans un projet : le coordinateur applique la grille à chaque nouvelle tâche et annonce le modèle et l'effort choisis au lancement.

### 4. Ultracode

Ne jamais activer ultracode de sa propre initiative. Si une tâche est large et se découpe en parties indépendantes (audit global du code, migration, refonte touchant plusieurs modules, revue complète avant livraison), le proposer en une ligne : raison, nombre de morceaux envisagés, coût attendu. N'agir qu'après accord explicite, pour cette tâche seulement, puis revenir au niveau normal.

### 5. Exigences de qualité, quel que soit le niveau

- Lire le code existant et les conventions du dépôt avant de modifier.
- Ajouter ou mettre à jour les tests, puis les lancer. Ne jamais déclarer terminé un travail dont les tests échouent.
- Lancer la vérification de style et de format du dépôt si elle existe.
- Aucun secret, mot de passe ou clé dans le code.
- Relire le différentiel complet avant de conclure.
- Niveaux 2 et 3 touchant aux données, à la sécurité ou à l'architecture : faire relire le travail par un sous-agent Opus distinct, qui n'a pas produit le code, avant de conclure.

### 6. Compte rendu de fin de tâche

Trois lignes : niveau retenu et pourquoi, modèle(s) et effort utilisés, vérifications faites et leur résultat. Tout passage au niveau 3 est signalé en tête.
