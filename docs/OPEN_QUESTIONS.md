# Questions ouvertes et hypothèses

Ne bloque pas tout le développement pour ces questions. Traite-les avant la tranche qu'elles influencent et note les hypothèses réversibles.

| Sujet | Statut | Moment de décision |
|---|---|---|
| Nom définitif du produit et identité visuelle | Ouvert | Avant diffusion publique |
| Systèmes d'exploitation officiellement supportés | PC Windows est le contexte principal ; autres OS ouverts | Avant choix de stack et packaging |
| Stack desktop et stockage local | À comparer et prototyper | Avant construction du noyau |
| Format des packs méthode, espace et extension | À définir par contrat | Avant export/SDK |
| Périmètre exact de la première version distribuable | À cadrer depuis une tranche de valeur complète | Avant plan de release |
| Modèle de licence du futur logiciel | Ouvert | Avant publication du code ou choix de composants à copyleft fort |
| Niveau de confidentialité et de conservation des enregistrements | À définir selon le contexte de déploiement | Avant UC-30/31 |
| Rôles, permissions et collaboration distante | À concevoir sans serveur obligatoire | Avant UC-36/42 |
| Mode de synchronisation avec les systèmes externes | À préciser par connecteur et type de donnée | Avant UC-39 |
| Stratégie de mise à jour et migration d'espace | À définir | Avant livraison aux utilisateurs |

Un agent peut instruire ces sujets avec preuves et recommandations. Il ne doit pas présenter un choix non validé comme une décision de l'utilisateur.


## Suivi au 2026-09-26

| Sujet | Avancement | Référence |
|---|---|---|
| Stack desktop et stockage local | Comparés et prototypés ; hypothèse H-01/H-02 en attente de confirmation | `ANALYSE.md` A1, ADR-0001/0002 |
| Format des packs méthode, espace et extension | Espace v1 et méthode v1 définis ; pack de méthode confié au chantier B ; extensions à venir | `CONTRACTS.md` |
| Systèmes d'exploitation | Windows visé ; Linux utilisé pour le développement et les tests ; vérification Windows sur votre poste | `VERIFICATION_WINDOWS.md` |
| Stratégie de mise à jour et migration d'espace | Migrations par module, refus des espaces plus récents, sauvegarde avant migration (chantier A) ; canal de mise à jour ouvert | ADR-0002, A8 |
| Rôles, permissions, collaboration | Non commencé ; un utilisateur à la fois par espace (verrou) | `ANALYSE.md` A5 |
| Confidentialité des enregistrements | Non commencé ; réunions sans enregistrement audio | `ANALYSE.md` A6 |
| Nouvelles questions | Licence (A3), formats documentaires (A4), source du pack Exempleville (A7), nom/signature/mise à jour (A8) | `ANALYSE.md` §5 |
