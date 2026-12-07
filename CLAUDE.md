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

