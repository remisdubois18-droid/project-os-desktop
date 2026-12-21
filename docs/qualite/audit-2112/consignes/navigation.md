# Consigne de chantier — Navigation et organisation des écrans

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `navigation` · vague 2
- Branche : `claude/audit2112-navigation`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort moyen. Niveau 2, effort moyen. Réorganisation de plusieurs écrans, sans changement de données.
- But : Des écrans plus courts, une seule façon d'enregistrer, les gestes courants visibles sans chercher.

## Ordre de travail

1) Réunion (NOV-06, ERG-02, NOV-07), Budget (NOV-12), Planning, Risques, Portefeuille, Migration. 2) Une fois la tranche 1 de Fiabilité fusionnée ou intégrée : tableau de bord (ERG-11) puis fiche d'une action (NOV-17, ERG-03, ERG-07, NOV-19, ERG-05, NOV-10 point 3).

## Fichiers

Attribués à ce chantier :

- les écrans de réunion (préparation, déroulé, compte rendu) et src/core/meetings/minutes.ts
- src/renderer/features/finance/BudgetOutlookSection.tsx
- le portefeuille, le planning (GanttView.tsx, timeline-messages.ts), les risques (RAID), MigrationPanel.tsx
- le tableau de bord (après Fiabilité tranche 1)
- src/renderer/features/projects/ItemEditor.tsx : disposition, boutons, notification de suppression (après Fiabilité tranche 1)
- le composant de notification (toast.tsx) pour « Annuler »

Partagés avec un autre chantier (zone limitée) :

- src/renderer/features/meetings/MinutesPanel.tsx : Données personnelles y change la conservation du brouillon.
- src/renderer/shell/WorkspaceLayout.tsx : seulement le menu du projet (lien « Corbeille »).
- src/core/finance/budget.ts : seulement l'affichage.

À ne pas modifier (autre chantier) :

- src/core/methods/ (Studio, assistant et méthodes fournies)
- src/renderer/features/studio/
- la palette de recherche (Premiers pas)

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

### NOV-06 — Réunion neuve, onglet Préparation : 4 576 px de réglages d'enregistrement mêlés à l'ordre du jour

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : GES-01
- Note de la contre-vérification : Chiffre corrigé : l'onglet Préparation mesure 4 576 px (et non 3 180).
- Constat : Une réunion vierge, onglet Préparation : 3 180 px de haut (4,4 écrans en 1366 × 768). On y trouve micro, son d’essai, transcription (« Moteur de transcription non installé »), notice juridique, accord d’enregistrement, dossier de séance. L’onglet Compte rendu (2 547 px) garde déplié « Enregistrement, transcription, sondages et envois », même menus repliés.
- Preuve relevée : textes/24-reunion-ouverte.txt (HAUTEURS contenu 3180) ; textes/26-compte-rendu.txt (contenu 2547) ; captures 24-reunion-ouverte.png, 26-compte-rendu.png ; journal p4 : 14 boutons dans la zone Compte rendu.
- Correction proposée par l'expert : Dans l’onglet Préparation, ne garder que Participants, Ordre du jour et Horaire. Ranger micro, transcription, notice et dossier de séance sous un seul bloc replié « Enregistrer la réunion (facultatif) ». Replier aussi ce bloc dans l’onglet Compte rendu.
- Référentiel : Bastien et Scapin : charge de travail, groupement par la localisation ; Nielsen 8

### ERG-02 — Réunion ouverte, onglet Préparation : 5,5 hauteurs d'écran, 41 boutons et 15 champs

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : GES-01
- Consigne : Même page que NOV-06.
- Note de la contre-vérification : Gravité ramenée à moyenne (les champs essentiels sont visibles sans défiler à 1440 × 900).
- Constat : La page d’une réunion ouverte commence par les champs d’ajout de participant, puis l’ordre du jour et « Avant la séance ». À 1440×900, elle mesure 5,5 hauteurs d’écran. Elle compte 41 boutons et 15 champs de saisie.
- Preuve relevée : Sonde d-parcours.spec.ts, parcours.txt : « Réunion ouverte : {ecrans:5.5, boutons:41, champs:15} ». Capture p03-reunion-ouverte.png regardée.
- Correction proposée par l'expert : Garder en haut trois blocs repliables : participants, ordre du jour, compte rendu. Ranger horaire, contrôle des présences et réglages dans un panneau « Réglages de la réunion » fermé par défaut.
- Référentiel : Bastien et Scapin : charge de travail (densité) ; guidage (groupement)

### NOV-07 — Le brouillon de compte rendu ignore les points sans note et écrit « Aucun élément. » ; pas de zone de saisie avant

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : TRV-16, PAR-05
- Constat : Ordre du jour de 2 points, sans notes. « Générer le brouillon » remplit les 5 rubriques avec « Aucun élément. » ; les points de l’ordre du jour n’apparaissent pas. Pour écrire, il faut effacer ce texte. Il faut d’abord générer : aucune zone de saisie avant. Le bouton final s’appelle « Publier la version 1 ». La réunion reste « Planifiée » ; la clore se fait dans « Fiche et statut ».
- Preuve relevée : src/core/meetings/minutes.ts:242 (points sans notes filtrés), :27 et :308 (EMPTY_SECTION = « Aucun élément. ») ; captures 26-compte-rendu.png, 27b-cr-brouillon-plein.png ; textes/27-cr-brouillon.txt.
- Correction proposée par l'expert : 1) Reprendre chaque point de l’ordre du jour comme sous-titre de « Faits et échanges », même sans note. 2) Laisser les rubriques vides avec un texte d’exemple grisé (attribut placeholder), pas du texte réel. 3) Proposer d’emblée une zone de rédaction, la génération devenant « Préremplir ». 4) Renommer « Publier la version 1 » en « Valider le compte rendu » et proposer ensuite « Marquer la réunion comme tenue ».
- Référentiel : ISO 9241-110 (adéquation à la tâche) ; Bastien et Scapin : charge de travail (actions minimales) ; Nielsen 7 (souplesse)

### NOV-12 — Budget : une ligne produit 2 774 px et dix indicateurs, l'enveloppe n'est ni montrée ni reliée à sa saisie

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : TRV-11, PIL-13
- Consigne : Ne touche dans src/core/finance/budget.ts qu'à l'affichage (l. 294 environ) : Fiabilité y corrige l'arrondi.
- Constat : Après une ligne de 24 000 € prévus : 10 indicateurs, chacun avec « Comment c’est calculé » ; « Écart prévu − commandé », « Coût final estimé », « Reste à payer 0 € » alors que rien n’est payé. Graphique « Sans année ». Le tableau déborde à droite et laisse une large zone vide au-dessus de la ligne. La page parle de « l’enveloppe » sans la montrer ni dire où la saisir. Le bouton s’appelle « Nouvel élément : Ligne budgétaire », ailleurs « + Action ».
- Preuve relevée : Captures 36-budget.png, 39-budget-apres.png ; textes/39-budget-apres.txt (HAUTEURS contenu 2774 ; ligne 98 : « ni le prévu ni l’enveloppe ») ; src/core/finance/budget.ts:294 ; src/renderer/features/finance/BudgetOutlookSection.tsx:163,194.
- Correction proposée par l'expert : En tête, une phrase : « Enveloppe 30 000 € · Commandé 0 € · Payé 0 € · Reste disponible 30 000 € ». Lien « Saisir l’enveloppe » vers Fiche projet › Cadrage. Ranger les 10 indicateurs sous « Détail des calculs ». Libellé « + Dépense prévue ». Corriger la zone vide du tableau.
- Référentiel : Bastien et Scapin : densité informationnelle, lisibilité ; Nielsen 2 et 8

### NOV-13 — La partie Portefeuille s'ouvre sur « Projets », la synthèse porte le même nom « Portefeuille »

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T15
- Constat : Le clic sur la partie « Portefeuille » ouvre la rubrique « Projets » : cartes avec « Méthode simple v1.13.0 » et « 0 en cours ou à faire · 0 terminé ». La synthèse est la 3e entrée du menu, nommée aussi « Portefeuille ». Le clic sur « Projet » sans projet ouvert affiche une page « Choisir un projet », même avec un seul projet. La synthèse n’a ni couleur d’état ni dernier point d’étape.
- Preuve relevée : Captures 43-portefeuille.png, 53-portefeuille-vue.png ; journal p7 (« TdB : … Choisir un projet ») ; journal p8 (rubriques Portefeuille : Projets, Demandes, Portefeuille…).
- Correction proposée par l'expert : Ouvrir la partie Portefeuille sur la synthèse. Renommer la rubrique « Vue d’ensemble ». Ajouter une colonne « État » (vert, orange, rouge, tiré du dernier point d’étape) et la date du dernier point. Avec un seul projet actif, « Projet » ouvre ce projet.
- Référentiel : Bastien et Scapin : signifiance des dénominations, homogénéité ; Nielsen 4

### NOV-18 — La Fiche projet propose 11 « Examiner la migration vers » des versions plus anciennes

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : REG-06, MOT-17
- Constat : La Fiche projet d’un projet en Méthode simple 1.13.0 affiche 11 boutons « Examiner la migration vers 1.12.0 … 1.0.0 », soit des versions plus anciennes. La page fait 1 909 px.
- Preuve relevée : textes/tour-complet.txt lignes 798-828 ; journal p8 (« Fiche projet hauteur=1909 ») ; src/renderer/features/projects/MigrationPanel.tsx:548.
- Correction proposée par l'expert : N’afficher que les versions plus récentes que celle du projet. S’il n’y en a pas, une ligne : « Votre méthode est à jour ». Ranger le reste sous « Détails techniques ».
- Référentiel : Bastien et Scapin : prévention des erreurs, densité ; Nielsen 5 (prévention des erreurs)

### ERG-06 — Planning : aucun bouton de création ; l'état vide propose un export PDF et parle d'un tableau absent

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : La page Planning n’a aucun bouton de création, dans les trois projets mesurés. Sur un projet neuf, elle affiche « Aucun élément daté » et un gros bouton « Exporter la frise en PDF… ». La phrase « Ce projet n’a pas de tableau pour ces éléments » apparaît sous l’option Colonne. Le Gantt n’a aucune commande d’ajout non plus.
- Preuve relevée : mesures.jsonl : Planning boutonsPrimaires [] pour Refonte et Remplacement ; g-vides.spec.ts, vides.txt « Planning vide : prim [] ». timeline-messages.ts:23. GanttView.tsx : aucun geste d’ajout. Capture v05-vide-planning.png regardée.
- Correction proposée par l'expert : Ajouter « + Action » en haut de Planning, comme dans Actions. Remplacer l’état vide par « Ajoutez une action avec une date pour la voir ici » et un bouton. Masquer l’export tant qu’aucun élément n’est daté. Supprimer la phrase « pas de tableau » ou la remplacer par l’option grisée avec sa raison.
- Référentiel : Bastien et Scapin : guidage (incitation) ; compatibilité ; Nielsen 6 (reconnaître plutôt que se souvenir)

### ERG-12 — Risques : deux gestes clés par ligne restent hors cadre, même en 1280 × 720

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : REG-02
- Constat : Les boutons « Créer une action de traitement » et « Le risque s’est réalisé » sont à droite de la fenêtre pour chaque risque. Il faut défiler horizontalement. C’est le cas en 1280×720, en 1024×768 et au zoom de 150 %. La page mesure 3 à 4,6 hauteurs d’écran.
- Preuve relevée : Sonde c-tailles.spec.ts, tailles.txt : RAID horsCadre [« Créer une action de traitement », « Le risque s’est réalisé » ×2] dans les trois formats ; mainEcransDeHaut 3, 3.5, 4.6. mesures.jsonl : tablesQuiDebordent 1.
- Correction proposée par l'expert : Mettre ces deux gestes dans la fiche du risque et dans un menu « … » en début de ligne. Limiter le tableau à 5 colonnes visibles, et rendre les autres choisissables.
- Référentiel : Bastien et Scapin : guidage (lisibilité) ; adaptabilité

### ERG-11 — Tableau de bord de 2,5 à 4,9 hauteurs d'écran ; la carte Avancement répète trois fois le même chiffre

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : PIL-02, VIS-03
- Consigne : Après la tranche 1 de Fiabilité (RCI-03 touche les cartes du tableau de bord) : intègre `main` ou sa branche avant.
- Constat : Le tableau de bord du projet par phases mesure 2,5 hauteurs d’écran à 1440×900, 3,3 à 1280×720 et 4,9 au zoom de 150 %. La carte Avancement affiche « Actions 1 terminé sur 7 », puis « Total : 1 sur 8 terminés », puis « Actions : 1 sur 7 (14 %) ». « Prochaine action » montre l’action déjà listée « En retard ».
- Preuve relevée : mesures.jsonl et tailles.txt (ecransDeHaut 2.5, 3.3, 4.9). Capture c-refonte--tableau-de-bord-tableau-de-bord.png regardée.
- Correction proposée par l'expert : Garder une seule ligne par compteur dans Avancement. Ne pas répéter dans « Prochaine action » un élément déjà en retard. Viser un tableau de bord d’une hauteur d’écran à 1280×720, le reste derrière « Voir le détail ».
- Référentiel : Bastien et Scapin : charge de travail (densité) ; Nielsen 8

### NOV-17 — La fiche d'une action compte 30 boutons et deux façons d'enregistrer

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : GES-02, PAR-06
- Consigne : Fiche d'une action : après la tranche 1 de Fiabilité (RCI-01 réécrit l'enregistrement de la fiche).
- Constat : La fiche d’une action simple compte 30 boutons : 8 de mise en forme, 4 statuts, listes à cocher, « Copier l’élément », « Garder comme modèle de carte », « Ajouter un sous-élément », « Comment marche la répétition ? », « Publier », « Archiver », « Supprimer ». Le statut « s’enregistre aussitôt », les champs avec « Enregistrer ».
- Preuve relevée : Journal p3 (liste des 30 boutons de la fiche A-2) ; capture 20-fiche-action.png.
- Correction proposée par l'expert : Garder visibles Titre, Responsable, Échéance, Statut, Description. Ranger le reste sous « Plus d’options ». Enregistrer le statut avec le bouton « Enregistrer », comme les autres champs, ou l’écrire en clair à côté des boutons de statut.
- Référentiel : Bastien et Scapin : charge de travail, homogénéité ; Nielsen 8

### ERG-03 — Fiche d'une action : 31 boutons, dont 9 de mise en forme placés avant Responsable et Échéance

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : GES-02, GES-08, PAR-12
- Consigne : Même fiche que NOV-17.
- Note de la contre-vérification : Gravité ramenée à moyenne (même raison que ERG-02).
- Constat : La fiche ouverte depuis la liste compte 31 boutons. Neuf servent à la mise en forme de la description. Ils passent avant le responsable et l’échéance. La fenêtre de création en compte 13, dont les 9 mêmes.
- Preuve relevée : Sonde b-gestes.spec.ts, gestes.txt : liste des 31 boutons de la fiche et des 13 boutons de la création. Captures g02-creer-action.png et g07-fiche-action.png regardées.
- Correction proposée par l'expert : Placer Responsable et Échéance juste sous le Titre. Remplacer les 9 boutons par une barre de mise en forme qui n’apparaît qu’au focus dans la description. Ranger « Copier », « Garder comme modèle », « Répétition » et « Archiver » sous un seul menu « Plus ».
- Référentiel : Bastien et Scapin : charge de travail (actions minimales, densité) ; guidage (distinction par le format)

### ERG-07 — Fiche d'une action : statut enregistré aussitôt, champs au bouton ; « Toutes les modifications sont enregistrées » à côté d'un bouton actif

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : PAR-06
- Consigne : Même fiche que NOV-17.
- Note de la contre-vérification : Au Studio, « Enregistrer le brouillon » grisé est cohérent (DraftEditor.tsx:606-623). Seule la partie « fiche d'une action » reste.
- Constat : Dans la fiche d’une action, le statut s’enregistre aussitôt, mais les champs attendent « Enregistrer ». Le pied de page affiche pourtant « Toutes les modifications sont enregistrées » à côté du bouton bleu actif « Enregistrer ». Au Studio, la même phrase voisine un bouton « Enregistrer le brouillon » grisé.
- Preuve relevée : Captures g07-fiche-action.png (texte « Un changement de statut s’enregistre aussitôt ; les champs de la fiche, avec Enregistrer ») et s04-editeur.png regardées.
- Correction proposée par l'expert : Choisir un seul modèle par écran. Le plus simple : enregistrement automatique partout, avec l’indication « Enregistré à 10 h 42 ». Garder « Annuler les changements » au lieu de « Enregistrer ». Sinon, mettre le statut dans le même enregistrement que les champs.
- Référentiel : Bastien et Scapin : homogénéité ; contrôle explicite ; Nielsen 1 (visibilité de l’état du système)

### NOV-19 — Après une suppression, pas de bouton « Annuler » ; la notification cite la référence, pas le titre

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Même fiche que NOV-17.
- Constat : Après suppression, la notification dit « Suppression enregistrée : A-2 », sans bouton « Annuler » ni titre de la tâche. La corbeille est dans Fiche projet › Éléments supprimés. Les notifications de création citent aussi la référence (A-2) et non le titre.
- Preuve relevée : Capture 72-apres-suppression.png ; journal p10 ; src/renderer/features/projects/ItemEditor.tsx:480.
- Correction proposée par l'expert : Ajouter « Annuler » dans la notification pendant 10 secondes. Écrire « « Demander trois devis » est dans la corbeille ». Ajouter un lien « Corbeille » en bas du menu du projet.
- Référentiel : Nielsen 3 (contrôle et liberté) ; ISO 9241-110 (tolérance aux erreurs)

### ERG-05 — Après une suppression, le message n'offre ni « Annuler » ni lien vers « Éléments supprimés »

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Doublon de NOV-19.
- Constat : Après confirmation, seul le message « Suppression enregistrée : A-5 » apparaît. Il disparaît après environ 4 secondes. Ce message ne peut pas porter de bouton. Pour revenir en arrière, il faut ouvrir Fiche projet, puis Éléments supprimés, puis Restaurer, sans lien direct.
- Preuve relevée : toast.tsx:10-21 : un message n’a que tone, title et lines, sans action possible. Sonde b-gestes.spec.ts, gestes.txt : « Toasts après suppression : Suppression enregistrée : A-5 ». d-parcours.spec.ts : trois clics jusqu’à Restaurer. Capture g09-apres-suppression.png regardée.
- Correction proposée par l'expert : Ajouter une action facultative aux messages (bouton « Annuler » pendant 10 secondes, qui appelle la restauration). Ajouter un lien « Voir les éléments supprimés » dans le message. Mettre aussi « Éléments supprimés » dans le menu Plus de chaque liste.
- Référentiel : Bastien et Scapin : gestion des erreurs (correction des erreurs), contrôle explicite ; Nielsen 3 (contrôle et liberté)

### NOV-10 — Créer une action : seul responsable proposé « root » (identifiant de session), « Votre nom » replié

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : PAR-03, PAR-12
- Consigne : Ici, seulement le point 3 : Responsable et Échéance juste sous le Titre, barre de mise en forme repliée. Le reste revient à Premiers pas.
- Constat : Sur un espace neuf, la liste « Responsable » contient « — », « root » et « Ajouter une personne… ». « root » est l’identifiant de session ; sous Windows ce serait l’identifiant de connexion (déduit). Le champ « Votre nom » est replié à la création de l’espace. Le formulaire place 8 boutons de mise en forme avant Responsable et Échéance. Les champs date affichent « dd/mm/yyyy » (Linux, malgré app.commandLine lang=fr). Le bouton « Créer » grisé ne dit pas pourquoi.
- Preuve relevée : Journal p4 : « options Responsable sur espace neuf : ["—","root","Ajouter une personne…"] » ; captures 15-action-sans-titre.png, 08-arrivee.png (« Vous êtes : root ») ; src/main/main.ts:65 ; src/renderer/shell/Welcome.tsx:78.
- Correction proposée par l'expert : 1) À la création de l’espace, afficher « Votre nom » déplié, prérempli avec le nom complet Windows (pas l’identifiant). 2) Dans la liste, écrire « Moi (Agnès Dupont) » en tête. 3) Placer Responsable et Échéance juste sous le Titre ; replier la barre de mise en forme. 4) Sous « Créer » grisé : « Donnez un titre ».
- Référentiel : ISO 9241-110 (conformité aux attentes) ; Bastien et Scapin : guidage (incitation), compatibilité
