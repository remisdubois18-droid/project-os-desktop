# Analyse des exigences et des dépendances — vague 0

Date : 2026-09-26. Auteur : session de coordination Claude Code (Cloud).
Sources : `README.md`, `CLAUDE.md`, `docs/PRODUCT_VISION.md`, `docs/DECISIONS.md`, `docs/OPEN_QUESTIONS.md`,
`docs/USE_CASES.md`, `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/DELIVERY_PLAN.md`, `docs/CLAUDE_CLOUD.md`.

Légende des statuts utilisés dans ce document :
**[Confirmé]** décision de l'utilisateur (registre D-01 à D-11) · **[Proposition]** choix de la coordination, réversible,
à arbitrer · **[Vérifié]** constaté par exécution · **[Ouvert]** question non tranchée.

## 1. Cohérence du référentiel

| Constat | Statut | Conséquence |
|---|---|---|
| Les décisions D-01 à D-11 sont cohérentes entre elles et avec les garde-fous. | Vérifié (lecture) | Elles sont traduites en invariants techniques (voir `ARCHITECTURE.md` §6). |
| La stack, le stockage, le format des packs et la stratégie de mise à jour sont explicitement ouverts. | Ouvert | Hypothèse de travail documentée (ADR-0001 à ADR-0003), prototypée, à confirmer. |
| Le catalogue UC-01 à UC-42 est une cible, pas un engagement de version. | Confirmé | Réalisation par tranches ; statut suivi dans `STATUS.md`. |
| La méthodologie Exempleville est un pack facultatif, jamais codé dans le noyau (D-09). | Confirmé | Aucune règle Exempleville dans le code ; les méthodes fournies sont génériques. |
| `Expression_Besoin` ne doit pas être réintroduit. | Confirmé | Non utilisé ; à respecter lors de la construction d'un éventuel pack Exempleville. |
| Les statuts documentaires historiques (`Brouillon`, `À valider`…) ne sont pas universels. | Confirmé | Les statuts sont des états de workflow configurables ; seules 4 *catégories* d'état sont connues du noyau. |

## 2. Exigences transverses dérivées

Ces exigences découlent directement des décisions confirmées ; elles ne sont pas des choix nouveaux.

1. **Fonctionnement hors ligne complet** (D-01, D-02, D-07) : aucun appel réseau dans les parcours essentiels ; vérifié par les tests e2e exécutés sans service externe.
2. **Identité unique des objets** (D-04, garde-fou 2) : une action a un identifiant stable et une référence lisible (`A-12`) ; toutes les vues lisent le même enregistrement.
3. **Configuration métier sans code** (D-03, D-09) : types d'objets, champs, statuts, transitions, conditions et vues sont des données versionnées.
4. **Versions de méthode immuables** (garde-fou 3) : un projet reste sur sa version tant qu'une migration n'est pas acceptée (UC-14).
5. **Validation humaine des propositions** (D-08) : mécanisme générique de propositions, utilisé par les réunions, l'import et l'IA.
6. **Historique non modifiable** (UC-37) : journal en ajout seul, protégé au niveau de la base.
7. **Données exportables et restaurables avec contrôle d'intégrité** (D-02, UC-03).
8. **Extensions par capacités, sans contournement des droits** (D-05, garde-fou 6).

## 3. Dépendances entre cas d'usage

Lecture : « dépend de » = ne peut être vérifié sans ce prérequis. Les dépendances en *italique* sont partielles
(une version simplifiée est possible sans elles).

| UC | Dépend de | Commentaire |
|---|---|---|
| UC-01 Installer/lancer | — | Packaging Windows ; vérifiable seulement sur un poste ou un runner Windows. |
| UC-02 Espace local | UC-01 | Socle de persistance, verrou, réouverture. |
| UC-03 Sauvegarde/restauration | UC-02, *UC-23* | Doit inclure les fichiers gérés dès qu'ils existent (documents, pièces jointes). |
| UC-04 Choisir une méthode | UC-02, UC-13 (stockage versionné) | Méthodes fournies installées dans l'espace. |
| UC-05 Créer un projet guidé/expert | UC-04 | Champs projet définis par la méthode. |
| UC-06 Importer un projet | UC-07, UC-16, *UC-23*, contrat de provenance | Prévisualisation + provenance « import ». |
| UC-07 Objets, champs, relations | UC-02 | Métamodèle : fondation de tout le pilotage. |
| UC-08 Formulaires, vues, tableaux de bord | UC-07 | Les vues simples existent ; formulaires et tableaux de bord à composer. |
| UC-09 Phases, activités, livrables, jalons, rôles | UC-07, UC-10, UC-11 | Exécution des phases non encore réalisée. |
| UC-10 États et transitions | UC-07 | Moteur réalisé ; éditeur dans le Studio. |
| UC-11 Règles, calculs, dérogations | UC-07, UC-10 | Conditions réalisées ; calculs et dérogations à faire. |
| UC-12 Simuler une méthode | UC-09, UC-10, UC-11 | Analyse statique du graphe de workflow et des conditions. |
| UC-13 Publier, versionner, partager, importer | UC-07 à UC-11 | Publication et import sans remplacement silencieux réalisés côté noyau. |
| UC-14 Migration de méthode | UC-13, migrations de données | Correspondances de champs et d'états, retour arrière. |
| UC-15 Cockpit | UC-16, *UC-09/UC-20*, *UC-29/UC-33* | Réalisable dès maintenant sur actions, décisions, réunions ; jalons plus tard. |
| UC-16 Actions multi-vues | UC-07, UC-10 | Tranche 1. |
| UC-17 Risques | UC-07, UC-10, UC-11, UC-08 (matrice) | Cotation = calcul configurable. |
| UC-18 Budget, achats, ressources, charge | UC-07, UC-11, *UC-36* | « Ressources » suppose un modèle de personnes : ouvert. |
| UC-19 Changement majeur | UC-07, UC-10, instantanés de référence | Nouvelle référence approuvée sans écraser l'initiale. |
| UC-20 Valider un jalon | UC-09, UC-11, contrat de validation humaine | Réserve, refus, dérogation tracés. |
| UC-21 Portefeuille | UC-15, *UC-18*, liens inter-projets | Les liens actuels sont intra-projet : extension nécessaire. |
| UC-22 Clôturer et archiver | UC-11, *UC-09*, *UC-36* | Projet clôturé déjà en lecture seule dans le noyau. |
| UC-23 Modèles documentaires | stockage de fichiers, UC-13 | Format des modèles à arbitrer (DOCX, ODT…). |
| UC-24 Lier modèle et champs | UC-07, UC-23 | Détection des champs supprimés/renommés avant publication. |
| UC-25 Générer un document | UC-23, UC-24 | Valeur absente signalée, jamais inventée. |
| UC-26 Ouvrir avec un éditeur | UC-25, capacité shell | Ouverture restreinte aux fichiers de l'espace (réalisée). |
| UC-27 Statut, version, recherche, archivage | UC-10, UC-23 | Versions non écrasées. |
| UC-28 Divergence document/donnée | UC-24, UC-25 | Relecture des valeurs dans le document. |
| UC-29 Préparer une réunion | UC-16 (trait réunion) | Ordre du jour depuis les objets réels. |
| UC-30 Tenir une réunion | UC-29, *stockage de fichiers* | Enregistrement audio facultatif : ouvert (confidentialité). |
| UC-31 Transcrire | UC-30, UC-40, *politique de conservation* | Bloqué par une question ouverte (confidentialité). |
| UC-32 Compte rendu par type | UC-30, *UC-23*, *UC-41* | Manuel d'abord ; assisté plus tard. |
| UC-33 Examiner les propositions | contrat de propositions | Mécanisme noyau réalisé. |
| UC-34 Source, doublons, contradictions | UC-33 | Extrait source réalisé ; détection à faire. |
| UC-35 Intégrer les éléments validés | UC-33, UC-16 | Même identifiant dans toutes les vues (noyau réalisé). |
| UC-36 Comptes, rôles, droits | UC-02 | Modèle de permissions à arbitrer ; crochet noyau à prévoir. |
| UC-37 Historique | UC-02 | Journal en ajout seul réalisé ; écran d'audit à faire. |
| UC-38 Extensions | contrat de capacités, UC-36 | Isolement d'exécution à concevoir. |
| UC-39 Connecteurs | UC-38, contrat de propriété de donnée | Système maître explicite. |
| UC-40 Fournisseurs | UC-38 | Stockage, documents, transcription, IA. |
| UC-41 Assistants | UC-40, contrat de propositions | IA facultative, sources citées. |
| UC-42 Collaboration future | identifiants, historique, révisions | Préparée : UUID v7, journal d'événements, contrôle de révision. |

### Chemin critique

`UC-01/02` → `UC-07/10` (métamodèle + workflow) → `UC-04/05/16` (**tranche 1, réalisée**) → `UC-11` (règles/calculs)
→ `UC-09/20` (phases, jalons) → `UC-15/22` (cockpit complet, clôture). En parallèle : `UC-13/14` (versions/migrations),
stockage de fichiers → documents (`UC-23..28`) et pièces jointes de réunion ; contrat de capacités (`UC-38/40`) →
transcription et IA (`UC-31/41`) et connecteurs (`UC-39`).

## 4. Découpage en modules et vagues

| Module | UC principaux | Dépendances de contrat | Vague |
|---|---|---|---|
| Noyau (coordination) | UC-01, 02, 04, 05, 16, socles 10/13/33/35/37 | — | 1-2 (réalisé) |
| A — Résilience de l'espace | UC-03, UC-37 (écran d'audit) | espace, historique, crochet `beforeMigrate` | 3 (parallèle) |
| B — Studio de méthodes | UC-07, 09 (déclaratif), 10, 12, 13, UC-08 (vues) | contrat de méthode, API `methods.*` | 3 (parallèle) |
| C — Réunions et décisions | UC-29, 30 (sans enregistrement), 32 (manuel), 33, 34, 35 | objets, propositions, liens | 3 (parallèle) |
| Coordination | UC-15 cockpit, UC-11 règles/calculs/dérogations, UC-14 migration, packaging, intégration | tous | 3 |
| D — Documents | UC-23 à 28 | stockage de fichiers, contrat de modèles | 4 |
| E — Règles, risques, finances | UC-11, 17, 18 | extension du contrat de méthode (calculs) | 4 |
| F — Phases, jalons, changements, clôture | UC-09 (exécution), 19, 20, 22 | validation humaine, instantanés | 4 |
| G — Extensions, fournisseurs, IA, transcription | UC-38, 40, 41, 31 | contrat de capacités | 5 |
| H — Droits, portefeuille, import, connecteurs, collaboration | UC-36, 21, 06, 39, 42 | modèle de permissions | 5-6 |

Les lettres A à H de ce tableau désignent des modules de planification de la vague 0, pas les chantiers réels de
`docs/chantiers/` (par exemple, le chantier G réel est le Studio 2 et le chantier H réel l'import d'un projet) ;
responsables actuels : `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (annotation du 2026-09-27, réponse
CTRL-3).

## 5. Points nécessitant votre arbitrage

Classés par urgence. Aucun ne bloque la vague 3 ; chacun bloque la tranche indiquée.

| # | Question | Proposition de la coordination | Bloque |
|---|---|---|---|
| A1 | **Stack desktop** : confirmez-vous Electron + TypeScript + React + SQLite intégré ? | Oui (ADR-0001) : prototype fonctionnel, testable en Cloud et sous Windows, un seul langage. Alternatives examinées : Tauri, .NET. | Coût de changement croissant à chaque vague ; à trancher avant la vague 4. |
| A2 | **Vérification sur Windows** : pas de GitHub Actions (confirmé par vous le 2026-09-26). | L'installateur est construit dans le Cloud (Wine) ; la vérification d'exécution se fait sur votre PC : recette manuelle de 5 minutes ou script automatisé (`VERIFICATION_WINDOWS.md`). | Passage de UC-01 à « vérifié ». |
| A3 | **Modèle de licence du futur logiciel** | Rester sur des composants permissifs (MIT/Apache/BSD) tant que non décidé. | Choix d'un éditeur Office intégré (souvent AGPL), publication du code. |
| A4 | **Formats de modèles documentaires** (DOCX, ODT, Markdown…) | DOCX d'abord (usage bureautique courant), moteur permissif à évaluer. | Vague 4, module D. |
| A5 | **Rôles et droits en mode local ; partage d'un espace sur un lecteur réseau** | Un seul utilisateur à la fois par espace (verrou actuel) ; droits par rôle déclarés dans la méthode, appliqués localement. | UC-36, UC-42. |
| A6 | **Confidentialité et conservation des enregistrements de réunion** | Enregistrement désactivé par défaut ; aucune transcription sans consentement explicite enregistré. | UC-30 (audio), UC-31. |
| A7 | **Source du pack Exempleville** : modèles officiels à fournir, ou autre source validée par vous ? | Ne rien construire tant qu'une source officielle n'est pas désignée. | Pack Exempleville. |
| A8 | **Nom du produit, signature du code, canal de mise à jour** | « Project OS » provisoire ; installateur non signé ; mise à jour manuelle. | Diffusion. |
