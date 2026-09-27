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

## Feuille de route révisée (2026-09-27, après les décisions du propriétaire)

Proposition de la coordination, **à valider (R-30)** ; sans date ni engagement de version. Elle distingue le besoin
confirmé (décisions `docs/coordination/REGISTRE_DECISIONS.md`) de l'implémentation future. Aucun des lots ci-dessous
n'est commencé au 2026-09-27, sauf mention.

### Jalon de sortie revu (R-01)

- **Version diffusable** (confirmé : application finie avant diffusion, avec droits d'équipe ; le pilote individuel
  n'est pas le périmètre cible) — définition proposée : les cas UC-01 à UC-42 vérifiés dans l'application assemblée
  selon la définition de « terminé » ci-dessus, dont :
  - travail d'équipe sur plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits, hébergement au
    choix local ou cloud (R-03) ;
  - formats des suites Microsoft et LibreOffice selon la matrice validée (R-02, R-20) ;
  - audio et transcription (R-04) ; connecteurs vers des outils (R-18) ; assistants facultatifs (R-19) ; extensions
    exécutant du code, isolées (R-17) ;
  - licence propriétaire et son texte juridique (R-09, R-25) ; nom final et signature (R-05, R-24) ;
  - recette Windows réussie, y compris l'ouverture réelle dans Word et Excel (R-10) — **non faite à ce jour** ;
  - revue de sécurité indépendante (extensions, synchronisation).
- **Versions de travail** (0.6.0 aujourd'hui) : versions de recette, non diffusées.

### Lots proposés

| Lot | Besoin confirmé | Implémentation future (conception) | Précondition | Relance |
|---|---|---|---|---|
| Écarts de décisions, indépendants | R-06, R-11, R-12, R-14, R-15 | EC-35 restaurer comme copie ; EC-36 capacité appliquée indiquée ; EC-37 modèles de workflow ; EC-38 date suggérée ; EC-39 packs à grain fin | aucune | coordination |
| Collaboration | R-01, R-03 | `docs/conception/COLLABORATION.md`, lots C1 à C5 | C1 sans attendre R-21 | chantier à lancer |
| Hébergements | R-03 | lots C6, C7 | C3 ; R-22 pour le cloud | chantier à lancer |
| Formats | R-02 | `docs/conception/FORMATS.md`, lots FMT-0 à FMT-6 | FMT-0 ; R-20 pour l'ordre | chantier à lancer |
| Fournisseurs | R-04, R-18, R-19 | `docs/conception/FOURNISSEURS.md`, lots P1 à P5 | P1 ; R-23, R-26, R-27 | chantier à lancer |
| Extensions exécutables | R-17 | `docs/conception/EXTENSIONS_CODE.md`, lots X1 à X4 | X1 ; R-29 pour X3 | chantier à lancer |
| Droits dans les modules existants | R-03 | contrôle des droits dans chaque module (documents, réunions, risques, budget, portefeuille, connecteurs, extensions) | Collaboration C2 | chantiers par module |
| Diffusion | R-05, R-09 | texte juridique, nom, signature, recette finale | R-24, R-25 | propriétaire, coordination |

### Ordre proposé

1. Écarts de décisions indépendants et contrats C1, FMT-0, P1, X1 (en parallèle, fichiers attribués distincts).
2. Collaboration C2 à C5, Formats FMT-1 à FMT-3, Extensions X2.
3. Hébergements C6, C7 ; Fournisseurs P2 à P5 selon les précisions reçues ; Formats FMT-4 à FMT-6 ; Extensions X3, X4.
4. Droits dans tous les modules, durcissement, revues de sécurité, recette Windows finale, diffusion.
