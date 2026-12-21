# Chantiers de l'audit complet du 21/12/2026

Audit de la version 0.9.1 (construction e1751fd, fusion de la demande 144) : 183 constats retenus, aucun critique,
15 majeurs. Rapport complet : document « Audit complet de Project OS Desktop (version 0.9.1) »
(https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to).

Ce dossier porte les consignes versionnées des chantiers lancés par la coordination (D-292 : un chantier = une
conversation). Chaque chantier a sa consigne dans `consignes/<code>.md`, sa branche `claude/audit2112-<code>`, sa
conversation et sa demande de modification en brouillon. La coordination relit, intègre et vérifie ; elle ne code pas
les chantiers.

## Chantiers lancés le 21/12/2026

Tous partent de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`. Le modèle et l'effort suivent la grille de
`CLAUDE.md`.

| Code | Chantier | Vague | Modèle, effort | Pourquoi ce niveau |
|---|---|---|---|---|
| `chiffrement` | Chiffrement et secrets | 1 | Opus, élevé | Sécurité et données chiffrées (Opus plutôt que Fable pour la sécurité) |
| `fiabilite` | Fiabilité des données | 1 | Opus, élevé | Risque de perte ou d'écrasement de données |
| `fichiers-recus` | Fichiers et contenus reçus | 1 | Opus, élevé | Sécurité des fichiers venus de l'extérieur |
| `essais-fabrication` | Essais et fabrication | 1 | Opus, élevé | Intégrité de ce qui est livré |
| `premiers-pas` | Premiers pas et aide | 2 | Opus, moyen | Développement courant, sans risque pour les données |
| `navigation` | Navigation et organisation des écrans | 2 | Opus, moyen | Réorganisation d'écrans, sans risque pour les données |
| `studio-editeur` | Studio : éditeur de méthode (refonte) | 2 | **Fable, élevé (niveau 3, cas b : refonte de module)** | Refonte de l'éditeur de méthode |
| `studio-assistant` | Studio : assistant, galerie, modèles et méthodes fournies | 2 | Opus, élevé | Modifie les méthodes fournies, migrées dans les projets |
| `installation` | Installation, sauvegarde et exploitation | 2 | Opus, élevé | Conservation et effacement des copies de sécurité |
| `durcissement` | Durcissement de l'application | 3 | Opus, élevé | Sécurité (garde des chemins, débogage) |
| `donnees-personnelles` | Données personnelles et confidentialité | 3 | Opus, élevé | Données personnelles |
| `qualite-code-1` | Qualité du code, tranche 1 (barrière d'erreur, journal) | 3 | Opus, moyen | Comportement global, sans changement de données |

Durcissement, Données personnelles et la tranche 1 de Qualité du code sont de la vague 3 dans le rapport, mais leurs
fichiers ne croisent pas ceux des vagues 1 et 2 : ils avancent en même temps. Les trois gestes rapides de la vague 1
sont dedans : RCI-02 (`qualite-code-1`), SAP-04 (`durcissement`), la montée d'Electron de EFC-05
(`essais-fabrication`).

## Partage des fichiers et ordre

Chaque consigne liste ses fichiers attribués, partagés (zone limitée) et interdits. Les points de contact :

- **Fiche d'une action (`ItemEditor.tsx`)** : Fiabilité d'abord (RCI-01, RCI-03, tranche 1 livrée en premier), puis
  Navigation (disposition, boutons, notification de suppression).
- **Tableau de bord** : Fiabilité (affichage d'une lecture en échec, tranche 1), puis Navigation (ERG-11).
- **`backup/archive.ts`** : Chiffrement (zone de la clé), Fiabilité (déplacement de `renameWithRetrySync`),
  Durcissement (appel de `cleanStaleTemps`).
- **Page Sauvegarde** : Chiffrement (mot de passe de la copie), Installation (programmation, liste des copies).
- **`PackDialogs.tsx`** : Fichiers reçus (import), Studio assistant (case de signature de l'export).
- **`main.ts`** : Durcissement responsable ; changements courts de Fiabilité, Premiers pas, Qualité du code et
  Installation.
- **`docs/guide/NOUVEAUTES.md`** : chaque chantier ajoute ses lignes ; la coordination règle les conflits.

Constats déplacés par rapport au plan du rapport, pour éviter deux chantiers sur le même fichier : NOV-05 (Navigation →
Studio assistant), NOV-16 (Navigation → Premiers pas), FSE-13 (Installation → Qualité du code, tranche 1), FDP-15
(partagé : verrou → Fiabilité, « Votre nom » → Premiers pas), NOV-10 point 3 (→ Navigation), EFC-05 montée d'Electron
(Composants tiers → Essais et fabrication). RCI-13 est retiré : contredit par la contre-vérification (l'essai témoin
`tests/unit-web/ui-sombre-clair-identique.test.ts:113` échoue quand l'historique manque).

## Chantiers gardés pour plus tard

| Chantier | Raison |
|---|---|
| Mots et messages | Change des textes dans presque tous les écrans : à lancer après Navigation et les deux Studio |
| Accessibilité | Feuilles de style et composants communs touchés par Navigation et Studio |
| Apparence et cohérence visuelle | Même raison ; jetons de couleur et de taille communs |
| Composants tiers et mises à jour | Liste des composants livrés et scripts de fabrication proches de Essais et fabrication ; EFC-07 (LibreOffice) demande une décision |
| Qualité du code, suite | Code mort et analyseur (RCI-07, RCI-08) touchent beaucoup de fichiers : après intégration des autres |

Un audit ciblé des vagues 1 et 2 est prévu une fois leurs demandes intégrées, avant la vague 3 restante.

## Gestes et décisions réservés au propriétaire

- Réglages de GitHub : protéger `main` (statuts exigés, base à jour ou file de fusion, pas de poussée forcée) —
  EFC-03 ; activer les alertes Dependabot et le signalement privé des failles — EFC-05.
- Décisions ouvertes : mot de passe de la copie (NOV-03, D-371 et D-315) ; clé de secours (FDP-11) ; certificat de
  signature de l'installateur (FAB-02) ; outils RGPD (FDP-08 à FDP-10) ; parcours d'écran bloquants (EFC-02) ;
  verrouillage automatique de l'espace (FDP-04, D-316) ; format du fichier d'échange chiffré (FDP-01) ; chiffrement du
  magasin de fichiers (FDP-03, RCD-13, FSE-10).

Les chantiers posent ces questions dans leur conversation, avec une proposition courte ; ils ne les tranchent pas.

## Journal des lancements

Rempli au lancement : conversation, révision de la consigne, branche.

Lancés le 21/12/2026 vers 12 h 22 (heure universelle) par la conversation de la coordination
(session_01FeHsbkhsVWLNg2SX4A1jYb). Consigne lue à la révision `85ba25ad6264240aabf6a32b0ff6e24d63b1e5f0` de la
branche `claude/inspiring-gates-gb69ps` ; code parti de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`.

| Code | Conversation | Branche | Modèle, effort |
|---|---|---|---|
| `chiffrement` | session_01FeHsbjqNB1GwifWMC9WBrY | `claude/audit2112-chiffrement` | Opus, élevé |
| `fiabilite` | session_01FeHsbiS9e2mzRoZxbSwYiV | `claude/audit2112-fiabilite` | Opus, élevé |
| `fichiers-recus` | session_01FeHsbiLMtDjoPdmA4awfPY | `claude/audit2112-fichiers-recus` | Opus, élevé |
| `essais-fabrication` | session_01FeHsbjTgC4wWpommcAkTbB | `claude/audit2112-essais-fabrication` | Opus, élevé |
| `premiers-pas` | session_01FeHsbm7NrYMsGtrsHyEvUF | `claude/audit2112-premiers-pas` | Opus, moyen |
| `navigation` | session_01FeHsbh5fZYpgxZRy9W2Kaz | `claude/audit2112-navigation` | Opus, moyen |
| `studio-editeur` | session_01FeHsbkV1qQwwC4Tfamagrr | `claude/audit2112-studio-editeur` | Fable, élevé (niveau 3, cas b) |
| `studio-assistant` | session_01FeHsbji57pqT3N3NcMwDKA | `claude/audit2112-studio-assistant` | Opus, élevé |
| `installation` | session_01FeHsbhRebVrRHk87oA7BzE | `claude/audit2112-installation` | Opus, élevé |
| `durcissement` | session_01FeHsbmat5wJLsKhEhLe64o | `claude/audit2112-durcissement` | Opus, élevé |
| `donnees-personnelles` | session_01FeHsbhxawk41rWZKB5p7bg | `claude/audit2112-donnees-personnelles` | Opus, élevé |
| `qualite-code-1` | session_01FeHsbioH82karcYqD3K4ou | `claude/audit2112-qualite-code-1` | Opus, moyen |

Message de lancement (le même pour tous, au nom et au niveau près) : lire `CLAUDE.md` et la consigne à la révision
ci-dessus, partir de `main`, ne pas fusionner la branche de la coordination, pousser sur la branche du chantier, suivre
la consigne (constats, ordre, fichiers, décisions à ne pas trancher, essais, relecture par un sous-agent Opus distinct,
demande en brouillon, compte rendu), poser les questions de décision au propriétaire dans la conversation, en français
simple. Navigation : fiche d'une action et tableau de bord après la tranche 1 de Fiabilité. Fiabilité : livrer cette
tranche 1 en premier.

## Suivi de la coordination

Demandes en brouillon rendues (relecture de la coordination et intégration à faire) :

| Code | Demande | Remarques de la coordination |
|---|---|---|
| `chiffrement` | n° 150 | Deux questions au propriétaire (copie autonome, D-315 ; format du fichier d'échange) ; FDP-01 sera codé dans la même demande après réponse. Touche aussi la page Sauvegarde et le bandeau de rappel (zones distinctes de la n° 154). |
| `essais-fabrication` | n° 152 | 16 vérifications sur 16 vertes au dernier passage ; Electron 44.13.3. Cinq décisions posées au propriétaire (parcours bloquants, remise par GitHub, protection de `main`, audit programmé, étiquettes 0.4.0 à 0.9.0). |
| `qualite-code-1` | n° 151 | — |
| `fichiers-recus` | n° 153 | Nouvelle table propre au poste `documents.0007_marque_origine_modeles` (créée vide). Une question au propriétaire (ATQ-03 point 1) ; proposition de compléter D-377. |
| `installation` | n° 154 | Deux questions au propriétaire (conservation par défaut des sauvegardes programmées ; réglages imposés par la DSI). |
| `fiabilite` | n° 156 (tranche 1) | Navigation part du commit 796a0eb. Tranches 2 et 3 prêtes, en attente de l'accord du propriétaire pour une seconde branche. Trois questions (FDP-15 et A-6, RCD-19, arrondi des totaux). |
| `premiers-pas` | n° 157 | ERG-17 (message en double) et FSE-07 (confirmation du dossier synchronisé) ajoutés à la demande de la coordination. NOV-10 point 4 passé à Navigation. Question ouverte : « Votre nom » obligatoire ? |
| `studio-assistant` | n° 158 | Méthode simple 1.14.0 (1.13.0 figée). |
| `durcissement` | n° 155 | SAP-03 point 1 tranché par le propriétaire (refuser un dossier trop large). FDP-04 : le propriétaire a choisi le verrouillage, qui change D-316 ; non codé (touche la garde des saisies, le préchargement et les réglages), plan dans la demande. `scripts/build.mjs` touché aussi par les n° 153 et Essais et fabrication : à assembler avec soin. |
| `donnees-personnelles` | n° 159 | Nouvelle table propre au poste `meetings.0012_unsaved_copies`. Conflit attendu avec la n° 153 sur la même ligne de `backup/export.ts` (`STATION_ONLY_TABLES` : garder les deux tables) et dans `tests/unit/migrations-frozen.test.ts` (garder les deux empreintes). Propositions RGPD (FDP-08 à FDP-10) dans une nouvelle page RGPD du dossier d'exploitation, créée par la demande. |

Points ajoutés ou déplacés en cours de route par la coordination : ERG-17 (message en double de l'accueil) et FSE-07
(confirmation) → Premiers pas ; NOV-10 point 4 → Navigation ; signal « importée d'un fichier » de la n° 153 à garder
dans la liste des versions de MigrationPanel (NOV-18) → Navigation.

Réponses du propriétaire rapportées par les chantiers (données dans leur conversation, à reporter dans
`docs/DECISIONS.md` à l'intégration) :

- Premiers pas : onglet « État de vérification » retiré ; guide sans trace de conception ; « Votre nom » et « Restaurer
  une sauvegarde… » visibles sur l'accueil (écarts assumés à D-431).
- Durcissement : SAP-03, refuser l'accès au contenu d'un dossier trop large (racine du disque, dossier personnel) ; FDP-04, verrouiller l'espace (changement de D-316, à écrire dans une nouvelle décision).
- Données personnelles : mentions de santé masquées sans bloquer l'envoi ; lieu de traitement des IA affiché seul (pas de case « hors Union européenne », pas de réglage DSI) ; RGPD « tout ce qui est obligatoire » (lecture du chantier à confirmer : trames livrées, FDP-08 option A et FDP-09 option A comme chantier suivant).
- Studio assistant : NOV-05, garder toutes les rubriques de la Méthode simple (D-443 inchangée) ; STU-05, conversion
  au format 2 dans un prochain chantier ; RCD-10 plus tard.

Lots nouveaux à confier plus tard : contenu des pages de rubriques à rendre dynamique (suite de NOV-05 : pas de long
texte quand il n'y a aucune donnée) → Mots et messages ou Navigation ; conversion des méthodes au format 2 (STU-05) ;
NOV-01 point 5 (marqueur du noyau) ; lecture des OneNote, XLSB et de la transcription dans un cadre fermé (suite de
SAP-06) ; outils RGPD FDP-08 et FDP-09 (option A), si le propriétaire confirme. ; verrouillage de l'espace (FDP-04), après la tranche 2 de Fiabilité, qui pose la garde commune des saisies.

Défauts nouveaux relevés par les chantiers, à inscrire dans `docs/STATUS.md` à l'intégration : Points d'avancement,
« Fermer » le panneau du diaporama puis « Diffuser… » très vite peut afficher « modifié entre-temps » au lieu d'ouvrir la
fenêtre (enregistrement du diaporama lancé deux fois sur la même révision ; relevé par Essais et fabrication, n° 152).
Mesure de la couverture des essais : demande un composant de plus dans `package.json`, à confier au chantier Composants
tiers.
