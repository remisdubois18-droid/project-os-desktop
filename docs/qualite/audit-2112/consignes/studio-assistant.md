# Consigne de chantier — Studio : assistant, galerie, modèles de documents et méthodes fournies

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `studio-assistant` · vague 2
- Branche : `claude/audit2112-studio-assistant`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Modifie les méthodes fournies (versionnées, migrées dans les projets existants) : risque pour la cohérence des données.
- But : Que la note de cadrage se produise par le bouton évident, que l'assistant ne perde rien, et que la Méthode simple reste simple et remplisse ses propres modèles.

## Ordre de travail

1) NOV-01 (majeur). 2) NOV-05 et STU-08 (une seule nouvelle version de la Méthode simple). 3) Assistant (STU-02, STU-16, STU-06), galerie (STU-10, STU-13, ERG-09, ERG-22), modèles (STU-14, ERG-16), STU-04, STU-05. 4) Proposition RCD-10.

## Fichiers

Attribués à ce chantier :

- l'assistant de création de méthode (CreateMethodWizard.tsx, WizardPages.tsx, DetailedWizard)
- la galerie des méthodes (MethodGallery.tsx, gallery.ts)
- les modèles de documents et la fenêtre « Générer un document » (src/renderer/features/documents/, mots-modeles.ts)
- src/core/methods/ (méthodes fournies, bibliothèque, migration.ts)
- src/renderer/features/studio/PackDialogs.tsx : seulement la case de signature de l'EXPORT (STU-05)

Partagés avec un autre chantier (zone limitée) :

- src/renderer/shell/WorkspaceLayout.tsx : seulement le menu du projet si NOV-05 demande « Afficher plus de rubriques ».

À ne pas modifier (autre chantier) :

- src/renderer/features/studio/DraftEditor.tsx et les onglets de l'éditeur (Studio : éditeur de méthode)
- la partie IMPORT de PackDialogs.tsx (Fichiers reçus)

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

### NOV-01 — Note de cadrage : le bouton bleu « Générer un document » mène à une fenêtre vide, le bon chemin est le 3e bouton

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-02, REG-13
- Constat : Dans Documents, le bouton bleu « Générer un document » ouvre une fenêtre vide : « Aucun modèle publié pour la méthode de ce projet », bouton « Générer » grisé. La note de cadrage s’obtient par le 3e bouton, « Créer un livrable… », puis « Créer ce livrable » (4 boutons bleus identiques dans la même fenêtre), puis une seconde fenêtre « Générer un document ». Le document obtenu contient 16 marques « [Valeur absente : …] » et « (à compléter) », même pour le responsable du projet. Rien n’invite à remplir d’abord la Fiche projet › Cadrage (replié).
- Preuve relevée : Sonde p5 ; captures 31-generer.png (impasse), 32-creer-livrable.png, 33-apres-generation.png, 34-documents-apres.png ; journal p5 : « 16 valeurs absentes signalées ». Texte : src/renderer/features/documents/mots-modeles.ts:67. La page compte ensuite 30 boutons (journal p5).
- Correction proposée par l'expert : 1) Sur un projet sans modèle publié, rendre « Créer un livrable… » bouton principal et le renommer « Préparer un document type (note de cadrage…) ». 2) Dans la fenêtre d’impasse, ajouter un bouton « Créer une note de cadrage » qui lance le même parcours. 3) Enchaîner « Créer ce livrable » et la génération sans seconde fenêtre. 4) Avant de générer, afficher « 12 rubriques de la fiche projet sont vides : les remplir maintenant ? » avec un lien vers Fiche projet › Cadrage déplié. 5) Remplacer « [Valeur absente : Projet — Contexte] » par « À compléter : contexte ».
- Référentiel : ISO 9241-110 (conformité aux attentes, aptitude à l’apprentissage) ; Bastien et Scapin : guidage (incitation), prévention des erreurs ; Nielsen 6 (reconnaître plutôt que se souvenir)

### NOV-05 — La Méthode simple affiche 21 rubriques, dont 6 pour experts ; Communications fait 1 145 px sans donnée

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : REG-01
- Consigne : Rattaché ici (au lieu de Navigation) : changement de la définition de la Méthode simple. Nouvelle version de la méthode fournie et migration des projets existants, avec essai.
- Constat : Un projet en Méthode simple montre 8 espaces et 21 rubriques : Points d’avancement, Kanban, Calendrier, Dépendances, RAID, Registre des décisions, Parties prenantes, Communications, Sondages, Schémas, Imports, Mises en production, Historique, Éléments supprimés… La rubrique « Communications » fait 268 mots et 1 145 px de haut sans aucune donnée.
- Preuve relevée : Sonde p8, journal p8 (liste des rubriques et mesures par écran : « Communications hauteur=1145 mots=268 ») ; captures tour-Refonte_de_l_intranet_*.png.
- Correction proposée par l'expert : Dans la définition de la Méthode simple (src/core/methods/library), masquer par défaut Dépendances, Schémas, Imports, Mises en production, Sondages et Communications. Ajouter en bas du menu du projet « Afficher plus de rubriques » (réglage par projet). Viser 10 rubriques au plus.
- Référentiel : Bastien et Scapin : charge de travail (densité informationnelle), adaptabilité ; Nielsen 8 (esthétique et dépouillement)

### STU-08 — La Méthode simple fournie remplit 2 rubriques sur 8 du PV de mise en production et 4 sur 16 du dossier d'exploitation

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Même méthode fournie que NOV-05 : une seule nouvelle version pour les deux.
- Constat : Avec la méthode fournie, le modèle fourni « PV de mise en production » ne remplit que 2 rubriques sur 8. Le « Dossier d'exploitation » en remplit 4 sur 16.
- Preuve relevée : Capture s7-01-methode-fournie-modeles-non-remplis.png.
- Correction proposée par l'expert : Ajouter dans la méthode fournie les champs attendus, ou relier les rubriques à « redaction.texte » avec un texte d'aide. Ajouter un essai automatique : chaque modèle fourni doit remplir au moins 80 % de ses rubriques avec chaque méthode fournie qui le propose.
- Référentiel : ISO 9241-110 (adéquation à la tâche) ; bonne pratique : les exemples fournis doivent être exemplaires.

### STU-02 — « Préciser davantage » perd les étapes, validations et documents saisis dans l'assistant, sans retour possible

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : À la page 4 de l'assistant, après étapes, validations et documents, le bouton « Préciser davantage » ouvre un autre assistant « Étape 1 sur 6 » aux questions différentes. Seul le nom est transmis. Les étapes, validations et documents saisis sont perdus, sans avertissement ni retour possible. Atteindre la page 4 m'a demandé 10 clics.
- Preuve relevée : Capture s2-04-preciser-davantage.png ; code WizardPages.tsx:312 « onDetail(answers.name) » ; CreateMethodWizard.tsx:632-633 (bascule vers DetailedWizard).
- Correction proposée par l'expert : Transmettre toutes les réponses (étapes, validations, documents, réunions) au DetailedWizard et les préremplir. À défaut, afficher une confirmation « Vos 4 étapes et 3 validations seront perdues. Continuer ? ». Mieux : faire de « Préciser davantage » une ouverture du brouillon dans l'éditeur, une fois le brouillon créé.
- Référentiel : ISO 9241-110 (tolérance aux erreurs, contrôlabilité) ; Bastien et Scapin (protection contre les erreurs, contrôle explicite).

### STU-16 — Page 7 de l'assistant : 4 modèles de règles sur 6 grisés

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : La page « Règles » montre 6 modèles, dont 4 marqués « Ce modèle lit une question de la fiche du projet que l'assistant ne crée pas ».
- Preuve relevée : Capture s2-05-assistant-p7-regles.png.
- Correction proposée par l'expert : Masquer les modèles indisponibles, ou proposer de créer la question manquante en un clic (« Ajouter la question « Budget » à la fiche »).
- Référentiel : Bastien et Scapin (charge de travail, guidage).

### STU-06 — Une méthode peut porter le nom d'une méthode fournie sans avertissement

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Une copie nommée « Méthode simple », comme la méthode fournie, est acceptée. Deux cartes « Méthode simple » apparaissent. « Nouveau projet » propose aussi les deux. Une imitation de « Méthode par phases » signée « Project OS » s'importe aussi.
- Preuve relevée : Captures s3-13-galerie-homonyme.png et s7-05-nouveau-projet-homonymes.png ; journal s5 (clé user.phases, auteur « Project OS », état « absent »). La décision D-386 ne traite que les projets homonymes.
- Correction proposée par l'expert : À la création, à la copie et à l'import : avertir si le nom existe déjà et proposer « Méthode simple (copie) ». Afficher l'origine (fournie, espace, importée) sur chaque carte et dans « Nouveau projet ».
- Référentiel : Bastien et Scapin (distinction par le format, signifiance) ; ISO 9241-110 (caractère autodescriptif).

### STU-10 — La carte annonce « Brouillon 1.1.0 en cours » sans bouton pour le reprendre

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Une méthode publiée avec un brouillon en cours n'offre pas « Ouvrir le brouillon » sur sa carte. Il faut ouvrir la page de version puis « Ouvrir le brouillon 1.1.0 ».
- Preuve relevée : Code gallery.ts:250-265 (actionKinds) ; journal s4 : page de version « Version actuelle 1.0.0 · Brouillon 1.1.0 ».
- Correction proposée par l'expert : Dans actionKinds, ajouter « Reprendre le brouillon 1.1.0 » sur la carte quand un brouillon existe, avec une pastille « Brouillon en cours ».
- Référentiel : Bastien et Scapin (guidage, incitation) ; ISO 9241-110 (caractère autodescriptif).

### STU-13 — « Adapter une méthode existante » liste 26 choix, dont 22 anciennes versions

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T07
- Constat : La liste mêle les versions actuelles et 22 versions anciennes des méthodes fournies. La page de « Méthode simple » liste 12 versions.
- Preuve relevée : Capture s3-01-adapter.png ; journal s7.
- Correction proposée par l'expert : N'afficher que la dernière version de chaque méthode. Placer les anciennes dans « Autres versions » replié.
- Référentiel : Bastien et Scapin (charge de travail, brièveté).

### ERG-09 — Studio, « Partir de » : 19 versions proposées, anciennes comprises, sans marquer la version à jour

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T07 (en partie)
- Consigne : Doublon de STU-13.
- Constat : La liste « Partir de » contient 19 entrées. Elles couvrent la Méthode par phases de 1.0.0 à 1.11.0 et la Méthode simple de 1.3.0 à 1.13.0. Rien ne signale la version à jour ni ne déconseille les anciennes.
- Preuve relevée : Sonde e-studio.spec.ts, studio.txt : « Adapter une méthode existante × Partir de * Choisir une méthode… Méthode par phases — version 1.11.0 … 1.0.0 … Méthode simple — version 1.13.0 … 1.3.0 ». Capture s02-premier-chemin.png.
- Correction proposée par l'expert : Ne proposer que la dernière version de chaque méthode. Ajouter une case « Afficher les anciennes versions », décochée par défaut. Retirer les numéros de version de l’intitulé principal.
- Référentiel : Bastien et Scapin : gestion des erreurs (protection contre les erreurs) ; charge de travail (concision)

### STU-14 — « Aucun modèle » malgré 11 exemples ; le modèle importé reste hors de vue

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T21
- Constat : La page affiche « Aucun modèle de document » alors que 11 exemples génériques sont proposés. Après import d'un modèle, l'écran reste sur le panneau d'exemples ; le modèle importé est sous la ligne de flottaison.
- Preuve relevée : Captures s6-01-modeles.png et s6-04-modele-importe.png.
- Correction proposée par l'expert : Remplacer le message par « Aucun modèle à vous pour l'instant — 11 exemples ci-dessous ». Après import, ouvrir la fiche du modèle importé ou faire défiler jusqu'à lui avec un message de succès.
- Référentiel : ISO 9241-110 (caractère autodescriptif) ; Bastien et Scapin (retour immédiat).

### ERG-16 — « Modèles de documents » se dit vide ; « Générer un document » renvoie au modèle d'exemple sans lien

- Gravité : Mineure · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : PAR-T21, PAR-02
- Consigne : Même page que STU-14.
- Note de la contre-vérification : Gravité ramenée à mineure : les 10 éléments fournis sont des méthodes ; un seul modèle d'exemple existe (ExampleModelCard.tsx).
- Constat : Sur un espace neuf, « Modèles de documents » affiche « Aucun modèle de document ». Dans un projet, « Générer un document » ouvre une fenêtre qui dit « Aucun modèle publié pour la méthode de ce projet ». Elle renvoie vers une autre rubrique sans lien.
- Preuve relevée : Sonde d-parcours.spec.ts, parcours.txt (texte de « Générer un document ») ; e-studio.spec.ts, studio.txt (« Aucun modèle de document. Commencez par Ajouter un modèle… »). Capture p05-generer-document.png.
- Correction proposée par l'expert : Montrer les 10 modèles fournis dans la page, sous « Fournis avec Project OS ». Dans la fenêtre « Générer », proposer d’emblée le modèle d’exemple, avec un bouton « Utiliser le modèle d’exemple ».
- Référentiel : Bastien et Scapin : guidage (incitation) ; gestion des erreurs (qualité des messages)

### ERG-22 — « Nouvelle méthode… » a l'air d'ouvrir une fenêtre mais déplie la page

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T08 (en partie)
- Constat : Le bouton bleu « Nouvelle méthode… » est un repli habillé en bouton. Les points de suspension annoncent une fenêtre. En réalité, il déplie quatre chemins dans la page, au-dessus du catalogue de 115 boutons.
- Preuve relevée : MethodGallery.tsx:166-168 (summary className btn btn-primary). Capture s01-nouvelle-methode-chemins.png.
- Correction proposée par l'expert : Ouvrir les quatre chemins dans une fenêtre « Créer une méthode ». Sinon, retirer les points de suspension et ajouter une flèche de dépliage.
- Référentiel : Bastien et Scapin : signifiance des codes ; compatibilité

### STU-04 — La migration présélectionne « Bloquée » pour remplacer « En cours » et affiche des clés techniques

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Quand le statut « En cours » disparaît, la migration présélectionne « Bloquée », premier statut de la même catégorie. Les valeurs perdues s'affichent avec la clé technique : « A-1 — cout : 10 » au lieu de « Coût estimé ».
- Preuve relevée : Capture s4-05-migration.png ; plan API dans le journal s4 : « fromLabel »:« En cours », « suggested »:« bloquee » ; code migration.ts:53 suggestState.
- Correction proposée par l'expert : Dans suggestState : ne rien présélectionner quand plusieurs statuts sont possibles, ou préférer un statut de même nom ou « ouvert, non bloquant ». Exiger un choix explicite. Dans la fenêtre de migration, afficher le libellé du champ (« Coût estimé ») et non sa clé.
- Référentiel : ISO 9241-110 (conformité aux attentes) ; Bastien et Scapin (protection contre les erreurs, compatibilité).

### STU-05 — La case « Signer » est proposée pour les méthodes au format 1, qui ne se signent pas

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Faire : désactiver la case de signature pour le format 1, avec la raison. « Convertir au format 2 » et « créer directement au format 2 » touchent le point ouvert D4 de D-212 : proposition seulement.
- Constat : Les méthodes fournies « simple » et « par phases », leurs copies et les méthodes de l'assistant sont au format 1. Ce format ne se signe pas. La case « Signer avec la clé de ce poste » est pourtant proposée et cochable ; l'export échoue ensuite.
- Preuve relevée : Capture s5-00-export-signe-refuse.png : « Cette méthode est au format 1 : ce format ne se signe pas. » ; code PackDialogs.tsx:95 ; guided.ts:636 (METHOD_FORMAT_VERSION = 1) ; décision D-212, point ouvert D4.
- Correction proposée par l'expert : Masquer ou désactiver la case pour le format 1, avec la raison. Offrir « Convertir au format 2 puis signer ». Faire créer les nouvelles méthodes (assistant, copie) directement au format 2.
- Référentiel : ISO 9241-110 (conformité aux attentes) ; Bastien et Scapin (protection contre les erreurs).

### RCD-10 — Chaque version d'une méthode fournie recopie tout le fichier (30 fichiers, 13 628 lignes)

- Gravité : Moyenne · effort estimé : M · traitement : **proposition seulement (ne pas coder sans accord du propriétaire)**
- Déjà relevé aux audits précédents : REG-06, MOT-17, PAR-T07
- Consigne : Changement de la façon de stocker les versions des méthodes fournies : proposition seulement.
- Constat : Les méthodes fournies occupent 30 fichiers et 13 628 lignes. La version 1.11.0 de la méthode par phases ne change que la description, mais recopie 1 254 lignes et crée une nouvelle version proposée en migration.
- Preuve relevée : src/core/methods/builtin/ : 30 fichiers, 13 628 lignes ; diff phases-1.10.0.ts phases-1.11.0.ts = 20 lignes différentes sur 1 254 ; en-tête de phases-1.11.0.ts:5-7 (« Aucun type, champ, état ni vue ne change ») ; src/backend/modules/core/methods.ts:222-247 (les 26 versions sont validées à chaque ouverture, 25 à 65 ms mesurées).
- Correction proposée par l'expert : Séparer les textes (description, libellés d'aide) de la structure versionnée : un changement de texte ne crée plus de version. Écrire chaque version comme un correctif de la précédente (fonction qui applique des changements nommés), l'empreinte figée restant contrôlée par builtin-frozen.test.ts. Masquer à l'écran les migrations vers une version plus ancienne.
- Référentiel : ISO/IEC 25010 maintenabilité (modifiabilité) ; principe « ne pas se répéter »
