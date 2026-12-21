# Consigne de chantier — Premiers pas et aide

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `premiers-pas` · vague 2
- Branche : `claude/audit2112-premiers-pas`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort moyen. Niveau 2, effort moyen. Nouvelle aide intégrée, recherche et premier lancement : plusieurs fichiers, pas de risque pour les données.
- But : Qu'une personne qui découvre l'outil trouve seule comment faire les tâches de base, dans ses mots à elle.

## Ordre de travail

1) NOV-02 et NOV-16 (aide et recherche). 2) NOV-10 et FDP-15 (création de l'espace). 3) Les autres.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/help/ (HelpPage.tsx, functions-help.tsx)
- la palette de recherche (Ctrl K) et son index
- src/renderer/shell/Welcome.tsx (tu en es le responsable)
- docs/guide/ (sauf NOUVEAUTES.md, partagé)
- electron-builder.yml : seulement l'ajout du guide aux ressources livrées

Partagés avec un autre chantier (zone limitée) :

- src/main/main.ts : seulement le nom proposé par défaut (l. 65 environ).
- src/renderer/features/projects/NewProjectWizard.tsx et les fenêtres de création : seulement les messages et champs cités.

À ne pas modifier (autre chantier) :

- src/renderer/features/projects/ItemEditor.tsx (Fiabilité puis Navigation)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### NOV-02 — L'aide intégrée ne traite aucune tâche de base, le guide n'est pas livré, « aide » ne trouve rien dans Ctrl K

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : TRV-14, PAR-T18
- Consigne : Le guide livré avec l'installateur passe par electron-builder.yml (ressources) : changement court, à signaler.
- Note de la contre-vérification : Contre-vérification : « budget, ajouter une tâche, note de cadrage ne donnent aucun résultat » ne vaut que hors projet ouvert. Un onglet « Comprendre les champs » existe. Gravité majeure maintenue.
- Constat : L’Aide compte 5 onglets. « Les fonctions principales » traite 8 sujets : Kanban, retrouver un projet, chercher, voir un document, compte rendu, transcription, modèles, méthodes. Rien sur : créer une action, une échéance, un budget, une note de cadrage, une copie de sécurité, le mot de passe. Le paragraphe Kanban fait environ 150 mots. L’onglet « État de vérification » montre UC-01…, « docs/STATUS.md », « vérifié (Linux) », « D-372 ». Le guide de 16 chapitres (docs/guide) n’est pas embarqué. La recherche « aide », « budget », « ajouter une tâche », « note de cadrage » ne donne aucun résultat.
- Preuve relevée : src/renderer/features/help/functions-help.tsx:20-70 (liste FUNCTION_TOPICS) ; src/renderer/features/help/HelpPage.tsx:10-11 (seuls etats.md et NOUVEAUTES.md importés) ; electron-builder.yml:9-12 (files : dist seulement) ; grep « Paragraphe du chantier » dans dist/renderer/assets : 0. Captures 44-aide.png, 46-aide-etat.png ; journal p6 (recherches sans résultat).
- Correction proposée par l'expert : 1) Ajouter un onglet « Comment faire… » avec 12 fiches courtes (5 à 8 lignes, une capture) : créer un projet, ajouter une tâche, préparer une réunion, faire le compte rendu, note de cadrage, budget, copie de sécurité, rouvrir, mot de passe oublié, corbeille, changer son nom, imprimer un état. 2) Indexer ces fiches dans la recherche Ctrl K (resultat « Aide : … »). 3) Déplacer « État de vérification » dans Paramètres › Journal ou le retirer de la version remise. 4) Ajouter un bouton « ? » en haut de chaque page qui ouvre la fiche correspondante.
- Référentiel : ISO 9241-110 (aptitude à l’apprentissage) ; Nielsen 10 (aide et documentation) ; Bastien et Scapin : guidage

### NOV-16 — Hors d'un projet ouvert, Ctrl K ne propose aucun geste ; « aide » ne trouve rien nulle part

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : TRV-01, TRV-03
- Consigne : Rattaché ici (au lieu de Navigation) : même recherche (Ctrl K) que NOV-02.
- Note de la contre-vérification : Contre-vérification : avec un projet ouvert, « ajouter une tâche », « budget » et « note de cadrage » proposent bien un geste. Le constat ne vaut que hors projet ouvert et pour le mot « aide ».
- Constat : Ctrl K : « aide », « budget », « ajouter une tâche », « note de cadrage » ne donnent aucun résultat. L’exemple sous le champ (« exporter vers MS Project ») s’adresse à un expert. Les options (archivés, corbeille, ordre) passent avant les résultats. En revanche « sauvegarde », « mot de passe » et « corbeille » proposent le bon écran.
- Preuve relevée : Journal p6 et p10 (texte complet des fenêtres de recherche) ; captures 41-recherche-vide.png, 42-recherche-etat-civil-sans-accent.png.
- Correction proposée par l'expert : Ajouter des synonymes aux gestes : tâche → action, aide → Aide, budget → Budget et achats, note de cadrage → Créer un livrable, compte rendu → réunion. Remplacer l’exemple par « ajouter une tâche ». Replier les options sous « Plus de critères ».
- Référentiel : Bastien et Scapin : compatibilité, flexibilité ; Nielsen 2 et 7

### NOV-09 — Choisir sa méthode demande de lire 381 mots avec numéros de version et jargon

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : GES-05, MOT-07
- Constat : La fenêtre « Nouveau projet — choisir une méthode » contient 381 mots. Chaque méthode affiche un numéro de version (v1.11.0, v1.13.0) et un pavé de jargon (RAID, check-list de bascule, période de garantie, références). Le bloc « Enseignements des projets clos » s’affiche vide au premier projet. Le choix par défaut (Méthode simple) sauve le novice qui clique « Continuer » sans lire.
- Preuve relevée : Capture 10-nouveau-projet.png ; journal p2 : « fenêtre nouveau projet : {mots: 381} » ; textes/10-nouveau-projet.txt.
- Correction proposée par l'expert : Pour chaque méthode, deux lignes : « Pour qui » et « Quand la choisir ». Retirer les numéros de version. Ranger Contenu, Vues et Étapes sous « Voir le détail ». Masquer « Enseignements » quand il est vide. Option : deux questions (« Votre projet a-t-il des étapes de validation ? ») qui recommandent une méthode.
- Référentiel : Bastien et Scapin : brièveté, signifiance des dénominations ; Nielsen 8

### NOV-10 — Créer une action : seul responsable proposé « root » (identifiant de session), « Votre nom » replié

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : PAR-03, PAR-12
- Consigne : Faire ici : points 1, 2 et 4 (nom à la création, « Moi » en tête de la liste, message sous « Créer » grisé). Le point 3 (ordre des champs de la fiche) revient à Navigation, qui retravaille la fiche d'une action.
- Constat : Sur un espace neuf, la liste « Responsable » contient « — », « root » et « Ajouter une personne… ». « root » est l’identifiant de session ; sous Windows ce serait l’identifiant de connexion (déduit). Le champ « Votre nom » est replié à la création de l’espace. Le formulaire place 8 boutons de mise en forme avant Responsable et Échéance. Les champs date affichent « dd/mm/yyyy » (Linux, malgré app.commandLine lang=fr). Le bouton « Créer » grisé ne dit pas pourquoi.
- Preuve relevée : Journal p4 : « options Responsable sur espace neuf : ["—","root","Ajouter une personne…"] » ; captures 15-action-sans-titre.png, 08-arrivee.png (« Vous êtes : root ») ; src/main/main.ts:65 ; src/renderer/shell/Welcome.tsx:78.
- Correction proposée par l'expert : 1) À la création de l’espace, afficher « Votre nom » déplié, prérempli avec le nom complet Windows (pas l’identifiant). 2) Dans la liste, écrire « Moi (Agnès Dupont) » en tête. 3) Placer Responsable et Échéance juste sous le Titre ; replier la barre de mise en forme. 4) Sous « Créer » grisé : « Donnez un titre ».
- Référentiel : ISO 9241-110 (conformité aux attentes) ; Bastien et Scapin : guidage (incitation), compatibilité

### FDP-15 — Le nom du compte Windows devient le nom d'auteur, recopié dans les fichiers échangés et dans le verrou

- Gravité : Mineure · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau (voisin de DON-06 et PAR-03)
- Consigne : Ici, seulement la partie « Votre nom » : champ visible à la création, prérempli et modifiable (même geste que NOV-10). La partie « verrou » revient à Fiabilité.
- Constat : Par défaut, « Votre nom » reprend le nom du compte du système (champ replié à la création). Ce nom est écrit dans le Journal (actorName), dans les pièces jointes (addedBy), dans le fichier de projet et le dossier exportés, et dans le verrou de l'espace, avec le nom du poste.
- Preuve relevée : Essai fdp01 : exportMinutes rend addedBy « root ». Essai fdp03 : actorName « root » dans le Journal ; verrou .project-os.lock/<id>.json = {"host":"vm","user":"root",…}. Capture 06 : « Vous êtes : root ».
- Correction proposée par l'expert : Demander « Votre nom » en clair à la création (champ visible, prérempli mais modifiable). Ne pas écrire user ni host dans le verrou : un identifiant aléatoire du poste suffit (src/backend/workspace/lock.ts:166).
- Référentiel : RGPD art. 5.1.c (minimisation)

### NOV-15 — Le guide « pour débutant » cite D-380, Linux, notes de chantier et des noms d'écran périmés

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : MOT-15
- Note de la contre-vérification : Chiffre corrigé : les notes de chantier du guide ne sont que dans les chapitres 06 (2) et 08 (6).
- Constat : Le guide se dit destiné à « une personne qui n’a jamais vu l’application ». Il commence par D-380, D-312, « test e2e », « vérifié sous Linux ». Chaque chapitre garde des notes de chantier : « Paragraphe du mandat D-288, tranche Doc-B1 … pas encore intégré au produit assemblé ». Le chapitre 1 cite PowerShell, SHA-256, BitLocker, VERIFICATION_WINDOWS.md (archivé). Il nomme l’écran « Créer un espace de travail » et le lien « Autres façons de commencer » ; l’écran affiche « Créer mon espace » et « J’ai déjà un espace ou une sauvegarde ».
- Preuve relevée : docs/guide/README.md:1-30 ; docs/guide/01-installer-demarrer.md:1-80 ; grep « Paragraphe d » : 2 à 6 par chapitre (01, 02, 04, 06, 07, 08) ; grep « vérifié sous Linux|non vérifié » : jusqu’à 16 par chapitre (06-risques-budget.md) ; capture 01-accueil.png.
- Correction proposée par l'expert : Séparer deux documents : un guide utilisateur (tâches, captures, sans aucune référence D-, UC-, e2e, chantier) et une annexe technique. Ajouter à verifier-guide.mjs un contrôle qui refuse ces motifs dans le guide utilisateur et vérifie les titres d’écran cités.
- Référentiel : Nielsen 10 ; ISO 9241-110 (aptitude à l’apprentissage)

### NOV-23 — Réouverture : pas de case « Afficher le mot de passe », rien sur l'oubli même après 5 échecs

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau

### ERG-08 — Nouveau projet : 17 champs d'un bloc à l'étape 2, 14 méthodes décrites en pavés de 115 mots à l'étape 1

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : GES-05, PAR-T06, MOT-07
- Note de la contre-vérification : Le responsable n'est pas pré-rempli (valeur « — ») ; « root » n'est qu'une option de la liste.
- Constat : L’étape 2 de « Nouveau projet » affiche en une seule colonne au moins 17 champs. On y trouve Description, Objectifs, Responsable, deux dates, Contexte, Besoin, Périmètre, Exclusions, Parties prenantes, Contraintes, Hypothèses, Jalons, Budget, Moyens et Organisation. Le responsable proposé est « root ». L’étape 1 propose 14 méthodes avec des descriptions de 115 mots.
- Preuve relevée : Sonde g-vides.spec.ts, vides.txt : textes des étapes 1 et 2, « Choix de méthode proposés : 14 ». Capture v03-premier-projet-etape2.png regardée.
- Correction proposée par l'expert : À l’étape 2, n’afficher que Nom, Responsable et Date de fin. Ajouter un lien « Compléter le cadrage plus tard » qui mène à la Fiche projet. À l’étape 1, ne montrer d’abord que les deux méthodes conseillées et ranger les autres sous « Autres méthodes ».
- Référentiel : Bastien et Scapin : charge de travail (brièveté) ; guidage (incitation) ; compatibilité

### FSE-15 — Sur un poste neuf, la restauration est repliée et le choix par défaut crée une copie renommée

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Sur l'accueil d'un poste neuf, le bouton « Restaurer une sauvegarde… » est replié sous « J'ai déjà un espace ou une sauvegarde ». Le choix proposé par défaut est « Comme copie », qui crée « Espace DSI (copie) ».
- Preuve relevée : Essai S1 : captures s1-03 (accueil) et s1-04 (restauration vérifiée).
- Correction proposée par l'expert : Sur un poste sans espace, afficher « Restaurer une sauvegarde » au même niveau que « Créer mon espace ». Si aucun espace du même nom n'existe, proposer par défaut « Remplacer » avec le nom d'origine.
- Référentiel : ISO/IEC 25010 — utilisabilité et capacité de récupération
