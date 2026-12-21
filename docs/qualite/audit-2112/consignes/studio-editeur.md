# Consigne de chantier — Studio : éditeur de méthode (refonte)

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `studio-editeur` · vague 2
- Branche : `claude/audit2112-studio-editeur`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Fable, effort élevé. NIVEAU 3 (exception), cas b) de `CLAUDE.md` : refonte d'un module (l'éditeur de méthode : double repli, dix onglets, pages de 9 à 17 hauteurs d'écran). Si Fable n'est pas disponible : Opus effort élevé. Les sous-tâches simples peuvent être confiées à des sous-agents Opus ou Sonnet selon la grille.
- But : Un éditeur de méthode où l'on trouve un réglage sans déplier deux niveaux ni faire défiler 17 écrans, sans rien perdre des possibilités actuelles.

## Ordre de travail

1) Note de conception courte (structure cible de l'éditeur, ce qui bouge, ce qui reste) dans la demande en brouillon. 2) Refonte ERG-01, STU-11, NOV-14, DSA-20. 3) Les points de détail (ERG-10, STU-03, STU-07, STU-09, STU-17, STU-18, ERG-20) et RCI-05 partie Studio.

## Fichiers

Attribués à ce chantier :

- src/renderer/features/studio/DraftEditor.tsx et les onglets de l'éditeur (étapes, champs, statuts, types, vues, règles : FieldsEditor.tsx, RulesEditor.tsx, StepPoints.tsx, etc.)
- src/core/studio/rule-editing.ts (STU-17)
- les essais du Studio (tests/e2e/studio*.spec.ts, stu-*.spec.ts) touchés par la refonte

Partagés avec un autre chantier (zone limitée) :

- src/renderer/components/leave-guard.ts : Fiabilité y ajoute le crochet commun ; toi, seulement le branchement du Studio.

À ne pas modifier (autre chantier) :

- l'assistant de création, la galerie, les modèles de documents et src/core/methods/ (chantier « Studio : assistant, galerie et modèles »)
- src/renderer/features/studio/PackDialogs.tsx (Fichiers reçus et Studio assistant)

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

### ERG-01 — Studio : réglages détaillés sous deux replis puis dix onglets ; l'onglet Étapes fait 17,3 hauteurs d'écran et 397 champs

- Gravité : Majeure · effort estimé : L · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Les champs, statuts, types, vues et règles ne s’affichent qu’après « Plus d’options » puis « Réglages détaillés ». Dix onglets apparaissent alors. L’onglet « Étapes » mesure 17,3 hauteurs d’écran, avec 397 champs et 2 898 mots. « Vues » compte 273 champs, et « Champs du projet » 152 champs sur 9,4 écrans. Le panneau simple de l’étape reste affiché au-dessus des onglets et répète Cadrage, Documents et Réunions.
- Preuve relevée : DraftEditor.tsx:706-714 (deux balises details imbriquées, puis Tabs). Sonde f-studio-expert.spec.ts, mesures dans studio.txt : Étapes {ecrans:17.3, champs:397, mots:2898}, Vues {6.8, 273}, Champs du projet {9.4, 152}, Types d’éléments {6.3, 97}. Captures s06-expert-3.png et s06-expert-6.png regardées.
- Correction proposée par l'expert : Remplacer le double repli par une entrée visible « Réglages avancés » en haut de l’éditeur. Découper chaque onglet en sous-pages avec une liste à gauche (par étape, par type, par statut) et une seule fiche ouverte à la fois. Replier le panneau simple quand un onglet avancé est ouvert. Objectif : moins de 2 hauteurs d’écran et 40 champs par vue.
- Référentiel : Bastien et Scapin : charge de travail (densité informationnelle), guidage (groupement par la localisation) ; Nielsen 8 (esthétique et dépouillement)

### STU-11 — Éditeur très dense : 10 onglets et 262 contrôles visibles dans « Champs du projet »

- Gravité : Moyenne · effort estimé : L · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T08
- Consigne : Doublon partiel d'ERG-01 : même refonte.
- Constat : L'éditeur compte 10 onglets. L'onglet « Champs du projet » affiche 262 commandes visibles, avec des réglages imbriqués « Plus d'options ▸ Réglages détaillés ». Deux blocs Réunions coexistent (voir STU-18).
- Preuve relevée : Capture s2-07-editeur.png ; comptage Playwright dans le journal s7 ; capture s7-03-champs-du-projet.png.
- Correction proposée par l'expert : Replier chaque champ en une ligne (libellé, type, obligatoire) avec ouverture à la demande. Regrouper les onglets en trois : « Contenu » (étapes, champs, statuts), « Règles », « Affichage ». Proposer un mode simple par défaut.
- Référentiel : Bastien et Scapin (charge de travail, densité informationnelle) ; ISO 9241-110 (adéquation à la tâche).

### NOV-14 — Studio : 26 versions listées pour copier, champs cachés sous « Réglages détaillés (mode expert) »

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T08, PAR-T21
- Constat : Karim veut ajouter un champ « Service demandeur » aux actions. « Copier » ouvre une fenêtre qui liste 26 versions de méthodes. Le brouillon s’ouvre sur « Aucune étape : ajoutez la première » (la Méthode simple n’a pas d’étape). Les champs sont sous « Plus d’options » puis « Réglages détaillés (mode expert) » puis un onglet. La page de lecture d’une méthode fait 9 746 px et montre les noms internes (chef_projet, date_debut, builtin.simple). « Modèles de documents » affiche « Aucun modèle de document » alors que 10 modèles sont fournis.
- Preuve relevée : Sonde p9 ; captures 62-studio-copier.png, 63-studio-brouillon.png, 64-modeles.png ; journal p9 (« hauteur : 9746 », liste des 26 versions) ; src/renderer/features/studio/DraftEditor.tsx:703-716.
- Correction proposée par l'expert : 1) Dans le brouillon, afficher une liste « Ce que vous pouvez adapter » : Étapes, Champs des tâches, Statuts, Documents, chacun avec un bouton. 2) Lister seulement la dernière version de chaque méthode dans « Partir de ». 3) Masquer les noms internes derrière « Détails techniques ». 4) Sur Modèles de documents vide, montrer d’emblée les 10 modèles fournis avec « Ajouter à mes modèles ».
- Référentiel : ISO 9241-110 (adéquation à la tâche, aptitude à l’apprentissage) ; Bastien et Scapin : guidage, adaptabilité

### DSA-20 — Studio : la page d'une méthode ouvre sur 12 versions et 4 boutons secondaires, sans résumé ni bouton principal

- Gravité : Mineure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T07, PAR-T08
- Constat : La page « Méthode simple v1.13.0 » commence par 4 boutons secondaires, sans bouton principal. Viennent ensuite 12 versions avec des boutons « Ouvrir » qui ne sont pas alignés. Les badges « Publiée » et « Fournie » et la clé « builtin.simple » (police à chasse fixe de 11,5 px) n'apparaissent qu'après « Voir le détail ». Un pavé d'environ 90 mots suit.
- Preuve relevée : Capture 13-studio-editeur.png regardée. Sonde 04 editeurStructure : h1 « Méthode simple v1.13.0 », h2 Versions, Ce qui change, Champs du projet, Types d'éléments… ; relevé TAILLES de l'éditeur : 12 tailles, dont 11,5 px (76 éléments).
- Correction proposée par l'expert : Mettre en tête un résumé (état, à quoi sert la méthode, nombre de projets) et un seul bouton principal (« Utiliser pour un projet » ou « Modifier une copie »). Ranger les versions dans un tableau replié « Versions (12) », avec une colonne Action alignée. Masquer la clé technique derrière « Détails techniques ».
- Référentiel : Hiérarchie visuelle ; règle interne « un seul bouton bleu par page »

### ERG-10 — Studio : le bandeau place « Essayer ma méthode » en haut à droite ; le bouton est à gauche et sort de l'écran

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : En mode expert, le bandeau renvoie au bouton « Essayer ma méthode » « en haut à droite ». Ce bouton est à x = 656 sur 1440, dans la moitié gauche. Quand on travaille dans les onglets, il est à y = -418, hors de vue, comme « Publier… ». La barre d’actions n’est pas fixée en haut.
- Preuve relevée : DraftEditor.tsx:713-714 (texte du bandeau). Sonde f-studio-expert.spec.ts, studio.txt : « essayer: Essayer ma méthode@x=656,y=-418, largeur: 1440 ». Captures s04-editeur.png et s06-expert-3.png regardées.
- Correction proposée par l'expert : Fixer la barre « Essayer, Publier, Retour » en haut de la zone de l’éditeur. Corriger le bandeau en « bouton Essayer ma méthode, dans la barre du haut ». Mieux, ne pas indiquer de position dans le texte.
- Référentiel : Bastien et Scapin : guidage (incitation) ; homogénéité ; Nielsen 1 (visibilité)

### STU-09 — Retrait de champ sans confirmation ; l'annulation ne couvre que les étapes

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le bouton rouge « Retirer » supprime un champ libre sans confirmation. Seule la suppression d'une étape peut s'annuler. Il n'existe pas d'annulation générale.
- Preuve relevée : Code FieldsEditor.tsx:113-114 (onRemove direct) ; DraftEditor.tsx:167 et 575-586 (undo limité aux étapes).
- Correction proposée par l'expert : Ajouter une pile « Annuler / Rétablir » dans DraftEditor (Ctrl+Z), ou au minimum une annulation de 10 secondes après chaque retrait (champ, statut, type, règle).
- Référentiel : ISO 9241-110 (tolérance aux erreurs, contrôlabilité) ; bonne pratique no-code : annulation.

### STU-03 — Le refus de retirer un champ lu par une règle s'affiche hors de l'écran : le clic semble sans effet

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Dans « Champs du projet », retirer un champ lu par une règle est refusé, à raison. Mais le message apparaît tout en bas de la liste, à 5 177 pixels, alors que le bouton est à 627 pixels dans une fenêtre de 900. Rien ne change à l'écran ; le champ reste.
- Preuve relevée : Capture s7-03b-apres-clic-retirer.png ; mesure Playwright dans le journal s7 ; code RulesEditor.tsx:117-135, message « role=alert » ligne 130 rendu après la liste.
- Correction proposée par l'expert : Afficher le refus à côté du champ concerné (sous sa ligne), ou dans une fenêtre qui nomme la règle fautive avec un lien « Aller à la règle ». Faire défiler et donner le focus au message.
- Référentiel : ISO 9241-110 (caractère autodescriptif) ; Bastien et Scapin (incitation, retour immédiat, groupement par proximité).

### STU-07 — Deux étapes de même nom ne sont pas signalées par la validation

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : J'ai renommé « 2. … » en « Cadrage », déjà utilisé par l'étape 1. Le contrôle affiche « Validation : aucune erreur bloquante. Simulation : aucune alerte. ». Un nom vide est bien bloqué.
- Preuve relevée : Capture s3-04-nom-etape-double.png ; capture s3-05-nom-etape-vide.png pour comparaison.
- Correction proposée par l'expert : Ajouter dans la validation de l'éditeur (règle « libellé en double ») un avertissement en direct, sous le champ, sur le modèle du libellé vide.
- Référentiel : Bastien et Scapin (protection contre les erreurs) ; bonne pratique no-code : validation pendant la saisie.

### STU-17 — Règle à valeur vide, ou qui lit et vise le même champ, acceptée sans alerte

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Une règle « … est « » » est acceptée ; le seul avertissement est « lue sans être obligatoire ». Une règle peut lire et cibler le même champ sans signal. La publication reste possible « malgré 3 points à vérifier ».
- Preuve relevée : Journaux s3 et s7 ; code rule-editing.ts:410-436 (possibleContradictions ne couvre pas ces cas).
- Correction proposée par l'expert : Ajouter deux contrôles dans rule-editing.ts : valeur de comparaison vide, et champ lu égal au champ visé. Les afficher sous la règle dès la saisie.
- Référentiel : Bastien et Scapin (protection contre les erreurs).

### STU-18 — Deux blocs « Réunions » aux messages différents dans le panneau d'étape

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le même panneau affiche « Réunions à tenir : Comité de pilotage » puis « Réunions — Aucune réunion de départ pour cette étape. ».
- Preuve relevée : Capture s2-07-editeur.png.
- Correction proposée par l'expert : Fusionner en un seul bloc « Réunions de l'étape », avec la réunion de départ comme option.
- Référentiel : Bastien et Scapin (homogénéité, cohérence).

### ERG-20 — Studio : « Couleur de l'étape » s'intercale dans les points de validation, avec un carré vide pris pour une case

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Dans le panneau d’une étape, « Couleur de l’étape » s’intercale entre la liste des points de validation et la phrase « Aucun autre point de validation dans cette étape ». Une case à cocher sans effet visible précède une liste déroulante pleine largeur.
- Preuve relevée : StepPoints.tsx:45-61 (couleur rendue avant le message des points). Capture s04-editeur.png regardée.
- Correction proposée par l'expert : Déplacer la couleur sous « Nom de l’étape », sur une même ligne, avec un menu déroulant de 200 points de large.
- Référentiel : Bastien et Scapin : guidage (groupement par la localisation)

### RCI-05 — Garde de sortie présente dans 15 fichiers seulement : un point d'avancement tapé se perd sans question

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Ici, seulement la partie Studio : faire passer l'éditeur par le registre commun (`registerDirtyGuard`) et retirer `setLeaveGuard`. Le crochet commun est livré par Fiabilité.
- Constat : La garde « modifications non enregistrées » est posée à la main, formulaire par formulaire. Elle existe dans 15 fichiers. Or 87 fichiers contiennent un <form> et 63 une zone de texte. Les points d'avancement, la feuille de temps, la préparation de réunion, les communications, les étapes et la clôture n'ont pas de garde. Le Studio a de plus son propre mécanisme, parallèle (setLeaveGuard, registerClosePresenter).
- Preuve relevée : Essai sondes/d-saisie-et-plantage.spec.ts : Points d'avancement › « Nouveau point », commentaire tapé (capture d1), clic sur « Tableau de bord » : aucune fenêtre de confirmation (compteur de dialogues = 0). Retour : formulaire fermé, texte perdu (capture d2). Code : reports/ReportsTab.tsx:380-400 et :955-965 (ReportForm sans garde) ; timesheets/TimesheetTab.tsx:73 (brouillon de la semaine) et :729 `<Grid key={`${shown.id}:${week.days[0]}`}` : « Semaine suivante » remonte la grille et efface les heures non enregistrées ; studio/DraftEditor.tsx:179-189 (mécanisme distinct). Décompte : grep useDirtyGuard (15 fichiers).
- Correction proposée par l'expert : Créer dans components/leave-guard.ts un crochet `useFormDraft(initial)` qui rend [valeur, setValeur, dirty] et appelle useDirtyGuard tout seul. L'employer dans ReportForm, la grille de TimesheetTab (et demander avant de changer de semaine), PreparationPanel, CommunicationsTab, PhasesTab et ClosurePanel. Faire passer le Studio par le même registre (registerDirtyGuard) et retirer setLeaveGuard. Ajouter un essai qui parcourt chaque formulaire, tape un texte, change de rubrique et attend la fenêtre de confirmation.
- Référentiel : ISO/IEC 25010, utilisabilité (protection contre les erreurs) et fiabilité ; Nielsen, heuristiques 3 et 5.
