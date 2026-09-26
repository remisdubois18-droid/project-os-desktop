# Stratégie de réalisation — version 0.1

## Définition de « terminé »

Un cas d'usage est terminé seulement si un parcours utilisateur réel fonctionne dans l'application assemblée, persiste ses données, traite les erreurs principales et a été vérifié par un test ou une démonstration reproductible. Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas.

Statuts autorisés dans le suivi : `non commencé`, `en conception`, `en développement`, `intégré`, `vérifié`, `bloqué`. Ne pas confondre `intégré` et `vérifié`.

## Ordre de dépendance proposé

| Vague | Résultat vérifiable | Précondition |
|---|---|---|
| 0 — diagnostic | Stack et architecture justifiées, contrats communs, choix réversibles documentés | Ce référentiel et inventaire du dépôt |
| 1 — socle | Application lançable, espace local, persistance, migrations, historique minimal | Vague 0 |
| 2 — tranche complète | Méthode simple → projet → action → plusieurs vues → réouverture | Vague 1 |
| 3 — Studio et pilotage | Données/configurations, workflow, règles, risques, finances, jalons | Contrats d'objets et de méthodes |
| 4 — documents et réunions | Modèles, versions, réunion manuelle, registres partagés | Identité/provenance des objets |
| 5 — extensions et IA | Contrats stables, fournisseurs, transcription et assistance facultatives | Noyau et consentement/validation |
| 6 — durcissement | Sauvegarde/restauration, packaging, accessibilité, sécurité, tests traversants | Fonctionnalités intégrées |

Ce phasage est une proposition, pas une date ni un engagement de version. Les détails peuvent évoluer après le diagnostic.

## Développement parallèle

- Le coordinateur garde la responsabilité des contrats, de la cohérence produit et de l'intégration finale.
- Commencer avec environ trois chantiers indépendants en parallèle. Un chantier = livrable délimité, pas un agent par UC.
- Chaque chantier reçoit les documents communs, UC concernés, propriétaire de fichiers, contrat d'entrée/sortie et critères de vérification.
- Branches séparées ; pas d'édition simultanée du même fichier ni de fusion automatique sans vérification.
- Faire une revue croisée ciblée des risques : modèle de données, migration, sécurité, accessibilité, licences.
- Intégrer régulièrement les branches et exécuter les tests sur l'ensemble. Une branche verte seule ne prouve pas le fonctionnement du produit.

## Livrables à maintenir

1. Un registre des décisions d'architecture daté.
2. Un tableau UC → tranche → responsable → état → preuve.
3. Une procédure de lancement, test et construction du logiciel.
4. Un inventaire des dépendances, licences et modèles IA éventuels.
5. Un compte rendu de chaque tranche : réalisé, vérifié, incomplet, risques et prochaine tranche.

