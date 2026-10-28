# Plan global des chantiers — proposition à valider (2026-10-28)

**Nature** : redéfinition d'ensemble des chantiers, à valider par le propriétaire **avant tout lancement**. Aucun chantier n'est lancé, aucune boucle n'est armée. Sources : décisions D-59 (réponses du propriétaire), `docs/conception/RECENTRAGE_2026-10-27.md`, inventaire `docs/conception/FONCTIONS_ETAT_ET_MANQUES_2026-10-27.md` (détail : `docs/revue/INVENTAIRE_FONCTIONS_DETAIL_2026-10-27.md`). Légende : **[décidé]** par le propriétaire · **[proposition]** · **[hypothèse]** · **[ouvert]**. Les coûts sont les fourchettes du critique de l'inventaire, en dollars de session, **hypothèses non calibrées** ; une fonction « grande » peut dépasser sa fourchette.

## 1. Le critère qui guide tout

**[décidé]** Tout ce dont un chef de projet a besoin, ce qui lui fait gagner un temps considérable, dans un seul espace, simple et compréhensible. Pour chaque fonction : *qu'est-ce que ça fait gagner ?* et *tient-elle dans le même espace, sans outil à côté ?* Premier utilisateur : une personne seule ; le partage entre chefs de projet vient en plus, pour la reprise et le remplacement.

## 2. Sept axes

| Axe | Contenu | Décidé | Coût estimé (hypothèse) |
|---|---|---|---|
| **A. Simple et clair** | Menu « personne seule » (garde Méthodes, Enregistrements, Modèles, Sauvegarde ; range le reste), accueil sans équipe ni coffre tant qu'aucune équipe n'existe, mots simples à la place du jargon, méthodes fournies avec un type Document et un modèle d'exemple, bouton pour récupérer le fichier d'un modèle, corbeille visible, rappels | partiellement (vision « simple ») | ≈ 7 à 18 $ |
| **B. Documents** | Visionneuse **dans l'onglet Documents, tous formats** ; réglage des champs visible depuis l'espace des modèles ; **reprise des données d'un document à un autre** ; (éditeur de modèle : à décider) | visionneuse [décidé] ; le reste [proposition] | ≈ 12 à 31 $ (visionneuse 5 à 12 + aide LibreOffice 1 à 3, champs 2 à 6, reprise 4 à 10) |
| **C. Réunions** | Chemin court enregistrer → transcrire → compte rendu ; **compte rendu au choix de l'utilisateur** : transcription classée par point, résumé rédigé par une IA (facultatif), gabarit actuel | [décidé] | ≈ 7 à 18 $, +6 à 15 $ pour le résumé par IA ; **exige un essai avec un vrai enregistrement** |
| **D. Kanban** | **Deux modes** : colonnes libres si la méthode n'en définit pas, colonnes fixes modifiables si la méthode les prévoit ; ordre des cartes à la main, ajout rapide dans toute colonne, étiquettes, filtres, commentaires et pièces jointes | modes [décidé] ; le reste [proposition] | ≈ 17 à 43 $ (touche le modèle de données : autorisé) |
| **E. Méthodes guidées** | Création de méthode par questions simples au-dessus de l'éditeur actuel (qui devient le mode expert), mots simples, essai sur un projet d'essai avant publication | [proposition] | ≈ 9 à 18 $ |
| **F. Partage et reprise de projet** | Partager un projet entre chefs de projet, le **synchroniser**, reprise ou remplacement **temporaire** (voir §3) | besoin [décidé] ; forme à définir | **à chiffrer par la conception** : aucune base sérieuse aujourd'hui |
| **G. Preuve réelle** | Essai sur votre PC Windows avec un vrai PowerPoint, un de vos modèles Word, un enregistrement avec accord ; puis vérification complète de la tête | Windows après la redéfinition [décidé] | ≈ 2 à 8 $ + votre temps |

Total A à E : ≈ 52 à 128 $ (somme brute des fourchettes, **hypothèse**), hors F et G.

## 3. Axe F — partage et reprise de projet : ce qui existe, ce qui manque

**Déjà là** **[vérifié par lecture]** : comptes et rôles ; partage d'un projet en **Lecture** ou **Modification** (le guide appelle ce dernier niveau « le relais pendant une absence ») ; **changement de propriétaire** avec motif ; point de synchronisation avec copie locale complète sur chaque poste ; conflits présentés et arbitrés ; documents et modèles qui voyagent entre postes (prouvés sur postes simulés et, pour les conflits, sur deux instances de l'application).

**Manque ou à confirmer** : un parcours que comprend une personne non technicienne (aujourd'hui : comptes, jetons, point à héberger, empreinte de certificat…) ; le **remplacement temporaire** (une date de fin, un retour propre) ; une preuve **à deux PC réels** (jamais faite) ; la sécurité des opérations rejouées (un audit a trouvé un cas d'écriture hors du dossier prévu, **non corrigé**).

**Proposition de méthode** : **commencer par une conception courte** (lecture seule, une session) qui décrit les scénarios en langage simple (« je pars en congés, je donne mon projet à Marie pour deux semaines », « je reprends le projet de Paul »), le plus petit usage qui les couvre, ce qu'il faut du côté de l'hébergement, ce qu'on réutilise de l'existant et ce qu'on laisse gelé ; **vous la validez avant toute construction**.

## 4. Ordre proposé **[proposition, à réordonner]**

1. **Vague 1 — trois chantiers au plus** : **F0 conception du partage et de la reprise** (courte, lecture seule) ; **A simple et clair** ; **validation des identifiants reçus** (petit chantier de sécurité, parce que le mode équipe reste dans le produit).
2. **Vague 2** : **C réunions** (compte rendu au choix) ; **B documents** (visionneuse, champs, reprise des données) ; **F1 construction du partage** si la conception est validée.
3. **Vague 3** : **D Kanban à deux modes** ; **E méthodes guidées**.
4. **Vague 4** : **G essai réel sur Windows**, puis vérification complète.

À la fin de **chaque vague** : un arrêt, une vérification de la tête assemblée avec captures relues, et **votre revue** avant la suivante. **Pas de boucle automatique qui enchaîne seule.**

## 5. Ce qu'on ne fait pas

Aucune nouvelle couche de sécurité d'équipe (invitations, clé de récupération, reverrouillage restent gelés tant qu'ils ne servent pas le partage de projet) ; aucun nouveau fournisseur ni connecteur ; aucune extension ; pas de Gantt, de suivi du temps, de recherche globale ni de modèle de projet **tant que vous ne les avez pas retenus** (ils figurent dans l'inventaire comme manques possibles).

## 6. Réserves sur les chantiers déjà faits

Les chantiers fusionnés de la vague 46 (clé de récupération, modèles entre postes, lecteur OneNote portable, correctifs) restent **sur la tête** ; leur vérification complète (V14) n'a pas eu lieu. Le lecteur OneNote portable (WebAssembly) n'est exécuté que sous Linux et reste inactif sous Windows.

## 7. Questions ouvertes pour valider ce plan

1. Où les chefs de projet peuvent-ils partager des données : un PC ou serveur toujours allumé, un dossier réseau, ou seulement leurs PC portables ? (détermine le plus petit usage de l'axe F)
2. L'ordre des vagues vous convient-il, ou une fonction doit-elle passer avant ?
3. Fonctions absentes de l'inventaire que vous voulez retenir : rapport d'avancement automatique, réunions récurrentes, recherche globale, modèle ou duplication de projet, suivi du temps, Gantt, import de tableaux Trello.
4. Une IA, oui ou non, pour le résumé de compte rendu (compte en ligne ou sur votre PC) ?
5. Éditeur de modèle dans l'application, ou l'import de vos fichiers Word, Excel, PowerPoint suffit-il à condition de pouvoir les récupérer et les corriger ?
